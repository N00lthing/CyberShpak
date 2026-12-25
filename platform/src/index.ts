// Адреси платформи. Сторінка = GET, дія = POST, після дії завжди переадресація.
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { csrf } from 'hono/csrf';
import { secureHeaders } from 'hono/secure-headers';
import * as auth from './auth.ts';
import * as db from './store.ts';
import { dev } from './dev.ts';
import { Oops, type Draft, type Full, type Shot, type User } from './store.ts';
import { fromKyiv, type Stage } from './rules.ts';
import type { View } from './ui/layout.ts';
import * as pl from './ui/player.ts';
import * as ju from './ui/judge.ts';
import * as cl from './ui/club.ts';

export type App = { Bindings: auth.Env; Variables: { v: View } };
type C = Context<App>;
const app = new Hono<App>();

/** Повідомлення після дії. У cookie лежить лише ключ, тож підставити свій текст не можна. */
const NOTES = {
  in: ['Ви в турнірі. Додайте суддів у друзі.', 'You are in. Add the judges as friends.'], reserve: ['Ви в черзі запасних.', 'You are in the reserve queue.'],
  here: ['Вас відмічено.', 'You are checked in.'], date: ['Нову дату підтверджено.', 'The new date is confirmed.'], ack: ['Чудово. Суддя прийме запит у Battle.net.', 'Great. The judge will accept the request in Battle.net.'],
  help: ['Суддя й клуб побачили ваше звернення.', 'The judge and the club can see your request.'], sent: ['Клуб отримав ваше оскарження.', 'The club has received your dispute.'],
  saved: ['Збережено.', 'Saved.'], places: ['Місця збережено, очки вже в таблиці.', 'Places are saved, points are in the table.'], published: ['Турнір опубліковано.', 'The tournament is published.'],
  moved: ['Турнір перенесено. Чекаємо на підтвердження гравців.', 'The tournament is moved. Waiting for players to confirm.'], off: ['Турнір скасовано.', 'The tournament is cancelled.'],
  groups: ['Групи складено. Перевірте склад і суддів.', 'Groups are made. Check the players and judges.'], started: ['Турнір почався. Судді збирають перші лобі.', 'The tournament has started. Judges are gathering the first lobbies.'],
  final: ['Фінал підтверджено.', 'The final is confirmed.'], finished: ['Турнір завершено. Результати остаточні.', 'The tournament is finished. Results are final.'], done: ['Готово.', 'Done.'],
} as const satisfies Record<string, readonly [string, string]>;
type Note = keyof typeof NOTES;
const go = (c: C, to: string, note?: Note) => {
  if (note) setCookie(c, 'note', note, { path: '/', httpOnly: true, sameSite: 'Lax', maxAge: 60 });
  return c.redirect(to, 303);
};
/** Лише шлях на цьому ж сайті: //evil.com і /\evil.com не пройдуть. */
export const safeNext = (s: string | undefined | null) => (s && /^\/(?![/\\])[^\\\s]*$/.test(s) ? s : '/');
const isLocal = (c: C) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(c.req.url).hostname);

app.use(secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'none'"], imgSrc: ["'self'", 'blob:', 'data:'], styleSrc: ["'self'"], scriptSrc: ["'self'"], fontSrc: ["'self'"], connectSrc: ["'self'"], formAction: ["'self'"], baseUri: ["'none'"], frameAncestors: ["'none'"] },
  referrerPolicy: 'same-origin',
}));
app.use(csrf());
app.use(bodyLimit({ maxSize: 4 * 1024 * 1024, onError: () => { throw new Oops('Файл завеликий.', 'The file is too large.'); } }));
app.use(async (c, next) => {
  const lang = getCookie(c, 'lang') === 'en' ? 'en' : 'uk', url = new URL(c.req.url), isDev = c.env.DEV === '1' && isLocal(c);
  const v: View = { lang, user: null, now: Date.now(), path: url.pathname + url.search, dev: isDev, _: (ua, en) => (lang === 'uk' ? ua : en) };
  c.set('v', v);
  v.user = await auth.userBySession(c.env.DB, getCookie(c, 'sid'));
  if (isDev) {
    v.now += Number((await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'clock'").first<{ value: string }>())?.value ?? 0);
    v.users = (await c.env.DB.prepare('SELECT id, battletag, is_admin FROM users ORDER BY is_admin DESC, id LIMIT 60').all<{ id: number; battletag: string; is_admin: number }>()).results;
  }
  const note = getCookie(c, 'note');
  if (note && c.req.method === 'GET') {
    if (note in NOTES) v.notice = v._(...(NOTES[note as Note] as unknown as [string, string]));
    deleteCookie(c, 'note', { path: '/' });
  }
  await next();
  c.header('cache-control', 'private, no-store');
});

app.onError((e, c) => {
  const v = c.get('v');
  if (e instanceof Oops) return c.html(pl.errorPage(v, e.status, v._(e.ua, e.en)), e.status);
  if ('getResponse' in e) return (e as { getResponse(): Response }).getResponse();
  console.error(e);
  return c.html(pl.errorPage(v, 500, v._('Щось зламалося в нас. Спробуйте ще раз за хвилину.', 'Something broke on our side. Try again in a minute.')), 500);
});
app.notFound((c) => c.html(pl.errorPage(c.get('v'), 404, c.get('v')._('Такої сторінки немає.', 'There is no such page.')), 404));

const full = async (c: C) => {
  const f = await db.load(c.env.DB, c.req.param('slug')!, c.get('v').now);
  if (f.t.status === 'draft' && !c.get('v').user?.is_admin) throw new Oops('Такого турніру немає.', 'There is no such tournament.', 404);
  return f;
};
const id = (s: string | undefined) => { const n = Number(s); if (!Number.isSafeInteger(n) || n < 1) throw new Oops('Такої сторінки немає.', 'There is no such page.', 404); return n; };
const need = (c: C): User => { const u = c.get('v').user; if (!u) throw new Oops('Спершу увійдіть.', 'Sign in first.', 403); return u; };
type Form = Record<string, string | File | (string | File)[]>;
const form = (c: C) => c.req.parseBody() as Promise<Form>;
const str = (b: Form, k: string, max = 500) => (typeof b[k] === 'string' ? (b[k] as string).replace(/\r\n/g, '\n').trim().slice(0, max) : '');
const mail = (s: string) => { if (s && !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(s)) throw new Oops('Перевірте адресу пошти.', 'Check the email address.'); return s; };

// ---------- вхід
app.get('/lang/:l', (c) => {
  setCookie(c, 'lang', c.req.param('l') === 'en' ? 'en' : 'uk', { path: '/', sameSite: 'Lax', maxAge: 31_536_000 });
  return c.redirect(safeNext(c.req.query('next')), 303);
});
const hasBnet = (c: C) => !!c.env.BNET_ID && !!c.env.BNET_SECRET;
app.get('/login', (c) => {
  const next = safeNext(c.req.query('next'));
  if (c.get('v').user) return c.redirect(next, 303);
  return c.html(pl.loginPage(c.get('v'), next, next.replace(/\/(register|checkin)$/, ''), hasBnet(c)));
});
const callback = (c: C) => `${new URL(c.req.url).origin}/auth/bnet/callback`;
const secure = (c: C) => new URL(c.req.url).protocol === 'https:';
app.get('/auth/bnet', (c) => {
  if (!hasBnet(c)) return go(c, '/login');
  const state = auth.token();
  setCookie(c, 'oauth', `${state}|${safeNext(c.req.query('next'))}`, { path: '/auth', httpOnly: true, sameSite: 'Lax', secure: secure(c), maxAge: 600 });
  return c.redirect(auth.bnetUrl(c.env, callback(c), state));
});
const signIn = async (c: C, user: number) => setCookie(c, 'sid', await auth.openSession(c.env.DB, user), { path: '/', httpOnly: true, sameSite: 'Lax', secure: secure(c), maxAge: auth.SESSION_DAYS * 86_400 });
app.get('/auth/bnet/callback', async (c) => {
  const [state, ...rest] = (getCookie(c, 'oauth') ?? '').split('|'), next = safeNext(rest.join('|')), code = c.req.query('code');
  deleteCookie(c, 'oauth', { path: '/auth' });
  const who = state && code && c.req.query('state') === state && hasBnet(c) ? await auth.bnetProfile(c.env, code, callback(c)).catch(() => null) : null;
  if (!who) return c.html(pl.loginFailed(c.get('v'), next), 400);
  await signIn(c, await auth.upsertUser(c.env.DB, c.env, who.id, who.battletag));
  return c.redirect(next, 303);
});
app.post('/logout', async (c) => {
  const sid = getCookie(c, 'sid');
  if (sid) await auth.closeSession(c.env.DB, sid);
  deleteCookie(c, 'sid', { path: '/' });
  return c.redirect('/', 303);
});

// ---------- гість і гравець
app.get('/', async (c) => c.html(pl.listPage(c.get('v'), await db.list(c.env.DB), c.req.query('g') ?? '')));
app.get('/t/:slug', async (c) => {
  const f = await full(c), v = c.get('v');
  if (f.t.status === 'draft') v.notice ??= v._('Чернетка: її бачить лише клуб.', 'Draft: only the club can see it.');
  return c.html(pl.tournamentPage(v, f));
});
app.get('/t/:slug/table', async (c) => c.html(pl.tablePage(c.get('v'), await full(c), c.req.query('s'))));
const canJoin = (f: Full) => {
  if (f.phase !== 'registration' && f.phase !== 'checkin') throw new Oops('Реєстрацію вже закрито.', 'Registration is closed.', 409);
  if ((!f.free || f.queue.length) && f.queue.length >= f.t.reserves) throw new Oops('Останнє місце щойно зайняли.', 'The last place has just been taken.', 409);
};
app.get('/t/:slug/register', async (c) => {
  const v = c.get('v'), f = await full(c), e = f.of(v.user);
  if (!v.user) return c.redirect(`/login?next=${encodeURIComponent(v.path)}`, 303);
  if (e && (e.state === 'in' || e.state === 'reserve')) return c.redirect(`/my/${f.t.slug}`, 303);
  canJoin(f);
  return c.html(pl.registerPage(v, f));
});
app.post('/t/:slug/register', async (c) => {
  const user = need(c), f = await full(c), b = await form(c), v = c.get('v');
  user.email = str(b, 'email', 200);
  try {
    mail(user.email);
    if (!b.region || !b.rules) throw new Oops('Поставте обидві позначки.', 'Tick both boxes.');
    canJoin(f);
    await db.register(c.env.DB, f, user);
  } catch (e) {
    if (e instanceof Oops) return c.html(pl.registerPage(v, f, v._(e.ua, e.en)), e.status);
    throw e;
  }
  await db.saveProfile(c.env.DB, user);
  const now = await full(c);
  return go(c, `/my/${f.t.slug}`, now.of(user)?.state === 'reserve' ? 'reserve' : 'in');
});
const step = (path: string, fn: (d: D1Database, f: Full, u: User) => Promise<unknown>, note?: Note) =>
  app.post(`/t/:slug/${path}`, async (c) => { const u = need(c), f = await full(c); await fn(c.env.DB, f, u); return go(c, `/my/${f.t.slug}`, note); });
step('checkin', db.checkin, 'here');
step('withdraw', db.withdraw);
step('confirm', db.confirmDate, 'date');
step('requeue', db.requeue, 'reserve');
step('ack', db.ackJudge, 'ack');
step('help', db.askHelp, 'help');
const mySeat = async (c: C) => {
  const u = need(c), f = await full(c), e = f.of(u), g = f.games.find((x) => x.id === id(c.req.param('game')));
  if (!e || !g || !f.seat(g.id, e.id)?.place) throw new Oops('У цій грі у вас немає місця.', 'You have no place in this game.', 404);
  return { u, f, e, g };
};
app.get('/t/:slug/dispute/:game', async (c) => { const { f, e, g } = await mySeat(c); return c.html(pl.disputePage(c.get('v'), f, g, e)); });
app.post('/t/:slug/dispute/:game', async (c) => {
  const { u, f, e, g } = await mySeat(c), b = await form(c), v = c.get('v');
  try { await db.dispute(c.env.DB, f, u, g.id, Number(b.place), str(b, 'note')); } catch (x) {
    if (x instanceof Oops) return c.html(pl.disputePage(v, f, g, e, v._(x.ua, x.en)), x.status);
    throw x;
  }
  return go(c, `/t/${f.t.slug}/dispute/${g.id}`, 'sent');
});
app.get('/t/:slug/calendar.ics', async (c) => {
  const f = await full(c), v = c.get('v'), s = f.t.starts_at;
  if (s === null) throw new Oops('Дати ще немає.', 'No date yet.', 404);
  const at = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''), esc = (x: string) => x.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), o = new URL(c.req.url).origin;
  const fold = (x: string) => { let out = '', n = 0; for (const ch of x) { const w = new TextEncoder().encode(ch).length; if (n + w > 74) { out += '\r\n '; n = 1; } out += ch; n += w; } return out; };
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cyber Shpak//Platform//UK', 'BEGIN:VEVENT', `UID:${f.t.slug}@cyber-shpak`, `DTSTAMP:${at(v.now)}`, `DTSTART:${at(s - 30 * 60_000)}`, `DTEND:${at(s + 3 * 3_600_000)}`,
    `SUMMARY:${esc(v.lang === 'en' && f.t.title_en ? f.t.title_en : f.t.title)}`, `DESCRIPTION:${esc(v._('Спершу чекін: він закривається за 10 хвилин до першої гри.', 'Check in first: it closes 10 minutes before the first game.'))}`, `URL:${o}/my/${f.t.slug}`, 'END:VEVENT', 'END:VCALENDAR'];
  return c.body(ics.map(fold).join('\r\n') + '\r\n', 200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${f.t.slug}.ics"` });
});
app.get('/my', async (c) => {
  const v = c.get('v');
  if (!v.user) return c.redirect('/login?next=/my', 303);
  const first = (await db.mine(c.env.DB, v.user))[0];
  return first ? c.redirect(`/my/${first.slug}`, 303) : c.html(pl.myPage(v, null));
});
app.get('/my/:slug', async (c) => {
  const v = c.get('v');
  return v.user ? c.html(pl.myPage(v, await full(c))) : c.redirect(`/login?next=${encodeURIComponent(v.path)}`, 303);
});
app.get('/profile', async (c) => { const v = c.get('v'); return v.user ? c.html(pl.profilePage(v, await db.mine(c.env.DB, v.user))) : c.redirect('/login?next=/profile', 303); });
app.post('/profile', async (c) => {
  const u = need(c), b = await form(c);
  await db.saveProfile(c.env.DB, { ...u, email: mail(str(b, 'email', 200)), rotaract: str(b, 'rotaract', 120) });
  return go(c, '/profile', 'saved');
});
app.get('/shot/:game', async (c) => {
  const u = need(c), r = await c.env.DB.prepare(`SELECT s.mime, s.bytes FROM shots s JOIN games g ON g.id = s.game_id
    WHERE s.game_id = ?1 AND (?3 = 1 OR EXISTS (SELECT 1 FROM entries e WHERE e.tournament_id = g.tournament_id AND e.user_id = ?2 AND e.state = 'in'))`).bind(id(c.req.param('game')), u.id, u.is_admin).first<{ mime: string; bytes: number[] }>();
  if (!r) throw new Oops('Такого знімка немає.', 'There is no such screenshot.', 404);
  return c.body(new Uint8Array(r.bytes), 200, { 'content-type': r.mime });
});

// ---------- суддя
const STAGES: Stage[] = ['F', 'A', 'B', 'S'];
const judgeOf = (c: C, f: Full) => {
  const u = need(c), want = STAGES.find((s) => s === c.req.query('s'));
  if (want && (u.is_admin || db.isJudge(f, u, want))) return want;
  const s = STAGES.find((x) => db.isJudge(f, u, x) && (x !== 'F' || f.stageGames('F').length));
  if (s) return s;
  if (f.t.final_judge && f.t.final_judge === f.of(u)?.id) return 'F';
  throw new Oops('Ця сторінка лише для судді турніру.', 'This page is only for the tournament judge.', 403);
};
app.get('/judge/:slug', async (c) => {
  const v = c.get('v');
  if (!v.user) return c.redirect(`/login?next=${encodeURIComponent(v.path)}`, 303);
  const f = await full(c), stage = judgeOf(c, f), me = f.of(v.user);
  if (f.t.status !== 'open') return c.html(ju.lobbyPage(v, f, stage, me && f.members(stage).some((e) => e.id === me.id) ? me : undefined));
  if (!me) throw new Oops('Турнір ще не почався.', 'The tournament has not started yet.', 409);
  return c.html(ju.prepPage(v, f, me, await db.friends(c.env.DB, v.user)));
});
app.post('/judge/:slug/friend', async (c) => {
  const u = need(c), f = await full(c), b = await form(c), e = f.entry(id(str(b, 'entry')));
  judgeOf(c, f);
  if (e) await db.setFriend(c.env.DB, u, e.id, !!b.on);
  return go(c, `/judge/${f.t.slug}`);
});
app.post('/judge/:slug/resign', async (c) => { const u = need(c), f = await full(c); await db.resignJudge(c.env.DB, f, u); return go(c, `/my/${f.t.slug}`, 'done'); });
const lobbyAt = (f: Full, game: number) => `/judge/${f.t.slug}?s=${f.games.find((g) => g.id === game)?.stage ?? ''}`;
app.post('/judge/:slug/:game/lobby', async (c) => { const u = need(c), f = await full(c), g = id(c.req.param('game')); await db.openLobby(c.env.DB, f, u, g); return go(c, lobbyAt(f, g)); });
app.post('/judge/:slug/:game/start', async (c) => { const u = need(c), f = await full(c), g = id(c.req.param('game')); await db.startGame(c.env.DB, f, u, g); return go(c, lobbyAt(f, g)); });
app.post('/judge/:slug/:game/presence', async (c) => {
  const u = need(c), f = await full(c), g = id(c.req.param('game')), b = await form(c), what = (['here', 'absent', 'reset', 'invited'] as const).find((x) => x === b.what);
  if (!what) throw new Oops('Невідома дія.', 'Unknown action.');
  await db.presence(c.env.DB, f, u, g, b.entry === 'all' ? 'all' : id(str(b, 'entry')), what);
  return go(c, lobbyAt(f, g));
});
const MAX_SHOT = 1_800_000; // рядок у D1 не більший за 2 МБ
const readShot = async (x: unknown): Promise<Shot | null> => {
  if (!(x instanceof File) || !x.size) return null;
  if (x.size > MAX_SHOT) throw new Oops('Знімок завеликий, потрібно до 1,8 МБ.', 'The screenshot is too large, up to 1.8 MB.');
  const bytes = await x.arrayBuffer(), mime = db.sniff(bytes);
  if (!mime) throw new Oops('Знімок має бути у форматі JPG, PNG або WebP.', 'The screenshot must be JPG, PNG or WebP.');
  return { mime, bytes };
};
for (const club of [false, true]) {
  const path = club ? '/club/:slug/places/:game' : '/judge/:slug/:game/places';
  const open = async (c: C) => {
    const u = need(c), f = await full(c), g = f.games.find((x) => x.id === id(c.req.param('game')));
    if (!g) throw new Oops('Такої гри немає.', 'There is no such game.', 404);
    if (club ? !u.is_admin : !u.is_admin && !db.isJudge(f, u, g.stage)) throw new Oops('Це може зробити лише суддя цієї групи або клуб.', 'Only the judge of this group or the club can do this.', 403);
    return { u, f, g, back: club ? `/club/${f.t.slug}/results?s=${g.stage}` : lobbyAt(f, g.id) };
  };
  app.get(path, async (c) => {
    const { u, f, g, back } = await open(c);
    if (!f.editable(g) && !(u.is_admin && g.status === 'saved' && f.t.status === 'live')) throw new Oops('Ці місця зараз не можна змінити.', 'These places cannot be changed now.', 409);
    return c.html(ju.placesPage(c.get('v'), f, g, null, back, club ? 'club' : 'my'));
  });
  app.post(path, async (c) => {
    const { u, f, g, back } = await open(c), b = (await c.req.parseBody({ all: true })) as Form, v = c.get('v');
    const n = f.seats.filter((s) => s.game_id === g.id && !s.absent).length, order = Array.from({ length: n }, (_x, i) => Number(b[`p${i}`]) || null);
    const ties = ([] as unknown[]).concat(b.tie ?? []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < n - 1);
    try {
      if (order.some((x) => x === null)) throw new Oops('Розставте всіх гравців.', 'Place every player.');
      await db.savePlaces(c.env.DB, f, u, g.id, order as number[], ties, Number(b.version), await readShot(b.shot), str(b, 'why', 200));
    } catch (e) {
      if (!(e instanceof Oops)) throw e;
      if (e.ua === 'conflict') { const f2 = await full(c); return c.html(ju.conflictPage(v, f2, f2.games.find((x) => x.id === g.id)!, order, back), 409); }
      return c.html(ju.placesPage(v, f, g, { order, ties, error: v._(e.ua, e.en) }, back, club ? 'club' : 'my'), e.status);
    }
    return go(c, back, 'places');
  });
}

// ---------- клуб
app.use('/club/*', async (c, next) => {
  const v = c.get('v');
  if (!v.user && c.req.method === 'GET') return c.redirect(`/login?next=${encodeURIComponent(v.path)}`, 303);
  if (!v.user?.is_admin) throw new Oops('Цей розділ лише для клубу.', 'This section is for the club only.', 403);
  await next();
});
app.get('/club', async (c) => c.html(cl.clubList(c.get('v'), await db.list(c.env.DB, true), c.req.query('f') ?? '')));
const EMPTY: Draft = { title: '', title_en: '', starts_at: null, places: 16, reserves: 2, rules_ua: '', rules_en: '', prizes_ua: '', prizes_en: '', donate_url: '' };
const int = (b: Form, k: string, lo: number, hi: number, d: number) => { const n = Math.round(Number(b[k])); return Number.isFinite(n) && b[k] !== '' ? Math.min(hi, Math.max(lo, n)) : d; };
const draft = (b: Form): Draft => ({
  title: str(b, 'title', 80), title_en: str(b, 'title_en', 80), starts_at: fromKyiv(str(b, 'date'), str(b, 'time')), places: int(b, 'places', 5, 16, 16), reserves: int(b, 'reserves', 0, 16, 2),
  rules_ua: str(b, 'rules_ua', 20_000), rules_en: str(b, 'rules_en', 20_000), prizes_ua: str(b, 'prizes_ua', 4000), prizes_en: str(b, 'prizes_en', 4000), donate_url: str(b, 'donate_url'),
});
const checkDraft = (d: Draft) => {
  if (!d.title) throw new Oops('Дайте турніру назву.', 'Give the tournament a name.');
  if (d.donate_url && !/^https:\/\/[^\s"'<>]+$/.test(d.donate_url)) throw new Oops('Посилання на донат має починатися з https://', 'The donation link must start with https://');
};
app.get('/club/new', (c) => c.html(cl.editPage(c.get('v'), EMPTY, null)));
app.post('/club/new', async (c) => {
  const v = c.get('v'), d = draft(await form(c));
  try { checkDraft(d); } catch (e) { if (e instanceof Oops) return c.html(cl.editPage(v, d, null, v._(e.ua, e.en)), 400); throw e; }
  return go(c, `/club/${await db.createTournament(c.env.DB, d, v.now)}`, 'saved');
});
app.get('/club/:slug', async (c) => { const f = await full(c); return c.html(cl.editPage(c.get('v'), f.t, f)); });
app.post('/club/:slug', async (c) => {
  const v = c.get('v'), f = await full(c), d = draft(await form(c));
  if (f.t.status !== 'draft') d.starts_at = f.t.starts_at;
  try { checkDraft(d); await db.updateTournament(c.env.DB, f, d); } catch (e) { if (e instanceof Oops) return c.html(cl.editPage(v, d, f, v._(e.ua, e.en)), e.status); throw e; }
  return go(c, `/club/${f.t.slug}`, 'saved');
});
app.post('/club/:slug/publish', async (c) => { const f = await full(c); await db.publish(c.env.DB, f); return go(c, `/club/${f.t.slug}/entries`, 'published'); });
app.get('/club/:slug/move', async (c) => c.html(cl.movePage(c.get('v'), await full(c))));
app.post('/club/:slug/move', async (c) => {
  const v = c.get('v'), f = await full(c), b = await form(c), reason = str(b, 'reason', 300);
  try {
    if (!reason) throw new Oops('Напишіть причину, її побачать усі.', 'Write the reason, everyone will see it.');
    if (b.what === 'cancel') { await db.cancel(c.env.DB, f, reason, v.user!); return go(c, `/club/${f.t.slug}/results`, 'off'); }
    const s = fromKyiv(str(b, 'date'), str(b, 'time')), by = fromKyiv(str(b, 'cdate'), str(b, 'ctime'));
    if (!s || !by) throw new Oops('Перевірте дату й час.', 'Check the date and time.');
    await db.postpone(c.env.DB, f, s, by, reason, v.user!);
    return go(c, `/club/${f.t.slug}/entries`, 'moved');
  } catch (e) { if (e instanceof Oops) return c.html(cl.movePage(v, f, v._(e.ua, e.en)), e.status); throw e; }
});
app.get('/club/:slug/entries', async (c) => c.html(cl.entriesPage(c.get('v'), await full(c), c.req.query('f') ?? '', Number(c.req.query('id')) || null)));
app.post('/club/:slug/entry', async (c) => {
  const f = await full(c), b = await form(c), n = id(str(b, 'id')), D = c.env.DB;
  switch (b.what) {
    case 'check': await db.adminCheck(D, f, n); break;
    case 'judgeA': await db.setJudge(D, f, 'A', n); break;
    case 'judgeB': await db.setJudge(D, f, 'B', n); break;
    case 'nojudge': { const j = f.entry(n)?.judge; if (j) await db.setJudge(D, f, j, null); break; }
    case 'swap': await db.swapReserve(D, f, n); break;
    case 'reject': await db.reject(D, f, n, str(b, 'reason', 300)); break;
    default: throw new Oops('Невідома дія.', 'Unknown action.');
  }
  return go(c, `/club/${f.t.slug}/entries${b.what === 'check' ? '' : `?f=all&id=${n}`}`, 'done');
});
app.get('/club/:slug/groups', async (c) => c.html(cl.groupsPage(c.get('v'), await full(c))));
app.post('/club/:slug/groups', async (c) => {
  const f = await full(c), b = await form(c), D = c.env.DB, to = `/club/${f.t.slug}/groups`;
  switch (b.what) {
    case 'make': await db.makeGroups(D, f); return go(c, to, 'groups');
    case 'move': await db.moveGroup(D, f, id(str(b, 'id'))); return go(c, to);
    case 'judge': { const s = STAGES.find((x) => x === b.stage); if (!s) throw new Oops('Невідома група.', 'Unknown group.'); await db.setJudge(D, f, s, id(str(b, 'id'))); return go(c, to, 'saved'); }
    case 'start': await db.startTournament(D, f); return go(c, to, 'started');
    default: throw new Oops('Невідома дія.', 'Unknown action.');
  }
});
app.get('/club/:slug/results', async (c) => c.html(cl.resultsPage(c.get('v'), await full(c), Number(c.req.query('d')) || null, c.req.query('s'))));
app.post('/club/:slug/dispute', async (c) => {
  const v = c.get('v'), f = await full(c), b = await form(c);
  try { await db.resolveDispute(c.env.DB, f, v.user!, id(str(b, 'id')), b.what === 'fix' ? id(str(b, 'place')) : null, str(b, 'why', 200)); } catch (e) {
    if (e instanceof Oops && e.ua === 'conflict') throw new Oops('Місця щойно змінив хтось інший. Відкрийте оскарження ще раз.', 'Someone has just changed the places. Open the dispute again.', 409);
    throw e;
  }
  return go(c, `/club/${f.t.slug}/results`, 'done');
});
app.post('/club/:slug/final', async (c) => { const f = await full(c); await db.confirmFinal(c.env.DB, f, id(str(await form(c), 'judge'))); return go(c, `/club/${f.t.slug}/groups`, 'final'); });
app.post('/club/:slug/finish', async (c) => { const f = await full(c); await db.finish(c.env.DB, f); return go(c, `/club/${f.t.slug}/results`, 'finished'); });
app.get('/club/:slug/players.csv', async (c) => {
  const f = await full(c), v = c.get('v');
  // Значення, що починається з = + - @, таблиця виконала б як формулу.
  const cell = (x: string) => `"${(/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""')}"`;
  const place = new Map<number, string>();
  for (const s of [...f.stages, 'F' as const]) f.standings(s).forEach((r, i) => { if (f.stageGames(s).some((g) => g.status === 'saved')) place.set(r.entry, `${s === 'F' ? v._('Фінал', 'Final') : s === 'S' ? v._('Лобі', 'Lobby') : v._(`Група ${s}`, `Group ${s}`)}: ${i + 1}`); });
  const rows = [['BattleTag', v._('Пошта', 'Email'), v._('Стан', 'State'), v._('Група', 'Group'), v._('Місце', 'Place')], ...f.entries.map((e) => [e.battletag, e.email, e.state, e.grp ?? '', place.get(e.id) ?? ''])];
  return c.body('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${f.t.slug}.csv"` });
});

app.route('/dev', dev(signIn, safeNext));
export default app;
