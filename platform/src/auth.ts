import type { User } from './store.ts';

export type Env = {
  DB: D1Database;
  /** Ключі з develop.battle.net. Лежать лише в секретах, у репозиторій не потрапляють. */
  BNET_ID?: string; BNET_SECRET?: string;
  /** Хто бачить розділ «Клуб»: ID акаунтів Battle.net через кому. */
  ADMIN_IDS?: string;
  /** '1' вмикає тестовий вхід і перемотування часу. Працює лише на localhost. */
  DEV?: string;
};
export const SESSION_DAYS = 30;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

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
