import type { User } from './store.ts';

export type Env = {
  DB: D1Database;
  /** Ключі з develop.battle.net. Лежать лише в секретах, у репозиторій не потрапляють. */
  BNET_ID?: string; BNET_SECRET?: string;
  /** Хто бачить розділ «Клуб»: ID акаунтів Battle.net через кому. */
  ADMIN_IDS?: string;
  /** Серверний ключ FACEIT Data API. Без нього дані CS2 не оновлюються самі. */
  FACEIT_API_KEY?: string;
  /** Вхід через FACEIT, за бажанням. */
  FACEIT_CLIENT_ID?: string; FACEIT_CLIENT_SECRET?: string;
  /** '1' вмикає тестовий вхід і перемотування часу. Працює лише на localhost. */
  DEV?: string;
  /** '1' на тестовій адресі: смужка про вигадані дані й заборона пошуковикам. Входу без ключів не відкриває. */
  TEST?: string;
};
export const SESSION_DAYS = 30;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const hash = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export async function userBySession(db: D1Database, tok: string | undefined): Promise<User | null> {
  if (!tok) return null;
  return db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?').bind(await hash(tok), Date.now()).first<User>();
}
export async function openSession(db: D1Database, user: number) {
  const t = token();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    db.prepare('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await hash(t), user, Date.now() + SESSION_DAYS * 86_400_000),
  ]);
  return t;
}
export const closeSession = async (db: D1Database, tok: string) => db.prepare('DELETE FROM sessions WHERE hash = ?').bind(await hash(tok)).run();

export async function upsertUser(db: D1Database, env: Env, id: string, battletag: string) {
  const admin = (env.ADMIN_IDS ?? '').split(',').map((x) => x.trim()).includes(id) ? 1 : 0;
  const r = await db.prepare(`INSERT INTO users (bnet_id, battletag, is_admin, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (bnet_id) DO UPDATE SET battletag = excluded.battletag, is_admin = excluded.is_admin RETURNING id`).bind(id, battletag, admin, Date.now()).first<{ id: number }>();
  return r!.id;
}

const BNET = 'https://oauth.battle.net';
export const bnetUrl = (env: Env, redirect: string, state: string) =>
  `${BNET}/authorize?${new URLSearchParams({ client_id: env.BNET_ID!, redirect_uri: redirect, response_type: 'code', scope: 'openid', state })}`;
/** Обмінює код на профіль. null: Battle.net не підтвердив доступ. */
export async function bnetProfile(env: Env, code: string, redirect: string): Promise<{ id: string; battletag: string } | null> {
  const t = await fetch(`${BNET}/token`, {
    method: 'POST', headers: { authorization: `Basic ${btoa(`${env.BNET_ID}:${env.BNET_SECRET}`)}` },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect }),
  });
  if (!t.ok) return null;
  const { access_token } = (await t.json()) as { access_token?: string };
  if (!access_token) return null;
  const u = await fetch(`${BNET}/userinfo`, { headers: { authorization: `Bearer ${access_token}` } });
  if (!u.ok) return null;
  const p = (await u.json()) as { id?: number; sub?: string; battletag?: string };
  const id = p.id ?? p.sub;
  return id && p.battletag ? { id: String(id), battletag: p.battletag } : null;
}
/** Вхід через Battle.net. Людина, яка досі мала лише FACEIT, додає Battle.net до свого профілю. null: цей Battle.net уже належить іншому профілю. */
export async function linkBnet(db: D1Database, env: Env, current: User | null, id: string, battletag: string): Promise<number | null> {
  if (!current?.bnet_id.startsWith('faceit:')) return upsertUser(db, env, id, battletag);
  // Два профілі не зливаємо: інакше чужий вхід забрав би чужі турніри.
  const r = await db.prepare("UPDATE OR IGNORE users SET bnet_id = ? WHERE id = ? AND bnet_id LIKE 'faceit:%'").bind(id, current.id).run();
  return r.meta.changes ? upsertUser(db, env, id, battletag) : null;
}

// Адреси з https://api.faceit.com/auth/v1/openid_configuration. Не перевірено наживо: параметри запиту та поля guid і nickname у відповіді.
const FACEIT = 'https://api.faceit.com/auth/v1';
export async function pkce() {
  const verifier = token(), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge: btoa(String.fromCharCode(...sum)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
}
export const faceitUrl = (env: Env, redirect: string, state: string, challenge: string) =>
  `https://accounts.faceit.com/?${new URLSearchParams({ client_id: env.FACEIT_CLIENT_ID!, redirect_uri: redirect, response_type: 'code', scope: 'openid profile', state, code_challenge: challenge, code_challenge_method: 'S256' })}`;
/** Обмінює код на профіль. null: FACEIT не підтвердив доступ. */
export async function faceitProfile(env: Env, code: string, redirect: string, verifier: string, fetcher: typeof fetch = fetch): Promise<{ id: string; name: string } | null> {
  const signal = AbortSignal.timeout(8000);
  const t = await fetcher(`${FACEIT}/oauth/token`, {
    method: 'POST', signal, headers: { authorization: `Basic ${btoa(`${env.FACEIT_CLIENT_ID}:${env.FACEIT_CLIENT_SECRET}`)}` },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier }),
  });
  if (!t.ok) return null;
  const { access_token } = (await t.json()) as { access_token?: string };
  if (!access_token) return null;
  const u = await fetcher(`${FACEIT}/resources/userinfo`, { signal, headers: { authorization: `Bearer ${access_token}` } });
  if (!u.ok) return null;
  const p = (await u.json()) as { guid?: unknown; sub?: unknown; nickname?: unknown }, id = p.guid ?? p.sub;
  return typeof id === 'string' && id && typeof p.nickname === 'string' && p.nickname ? { id: id.slice(0, 80), name: p.nickname.slice(0, 40) } : null;
}
/** Вхід або під'єднання FACEIT. null: цей FACEIT уже належить іншому профілю. */
export async function upsertFaceit(db: D1Database, current: User | null, id: string, name: string): Promise<number | null> {
  // Профіль лише з FACEIT, а вхід з іншого FACEIT: це інша людина, а не заміна акаунта.
  if (current?.bnet_id.startsWith('faceit:') && current.faceit_id !== id) current = null;
  const owner = await db.prepare('SELECT id FROM users WHERE faceit_id = ?').bind(id).first<{ id: number }>(), me = current?.id ?? owner?.id;
  if (owner && me !== owner.id) return null;
  // Профіль без Battle.net показує нік FACEIT замість BattleTag.
  if (me) return (await db.prepare("UPDATE OR IGNORE users SET battletag = iif(bnet_id LIKE 'faceit:%', ?2, battletag), bnet_id = iif(bnet_id LIKE 'faceit:%', 'faceit:' || ?1, bnet_id), faceit_id = ?1, faceit_name = ?2 WHERE id = ?3").bind(id, name, me).run()).meta.changes ? me : null;
  return (await db.prepare("INSERT INTO users (bnet_id, battletag, faceit_id, faceit_name, created_at) VALUES ('faceit:' || ?1, ?2, ?1, ?2, ?3) ON CONFLICT (bnet_id) DO UPDATE SET battletag = excluded.battletag, faceit_id = excluded.faceit_id, faceit_name = excluded.faceit_name RETURNING id").bind(id, name, Date.now()).first<{ id: number }>())!.id;
}
