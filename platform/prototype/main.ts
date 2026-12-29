// Прототип: та сама платформа, але сервер і база працюють у вкладці браузера. Нічого не надсилає в мережу.
import app from '../src/index.ts';
import { openSession, type Env } from '../src/auth.ts';
import { d1, type Sqlite } from './d1.ts';
import { jar } from './shims.ts';
import { SCENES, type Role, type Tools } from './scenes.ts';

declare const SCHEMA: string, DEMO: string, BUILD: string;
declare const initSqlJs: () => Promise<{ Database: new (data?: Uint8Array) => Sqlite }>;
declare global { interface Window { page: { ready(): void; fetch(url: string): Promise<Answer>; reload(): void; toast(t: string): void } } }
type Answer = { ok: boolean; redirected: boolean; text(): Promise<string> };

const O = 'http://localhost', KEY = 'shpak-prototype';
let SQL: Awaited<ReturnType<typeof initSqlJs>>, base: Sqlite, env: Env, path = '/', scene = '';
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const mine = [...document.querySelectorAll<HTMLElement>('[data-proto]')], panel = $<HTMLDialogElement>('#panel');

function use(data?: Uint8Array) {
  base = new SQL.Database(data);
  if (!data) { base.run(SCHEMA); base.run(DEMO); }
  base.run('PRAGMA foreign_keys = ON');
  // Ключі несправжні: вони лише вмикають кнопки входу, а самі входи нижче підміняє демо.
  env = { DB: d1(base), DEV: '1', BNET_ID: 'demo', BNET_SECRET: 'demo', FACEIT_CLIENT_ID: 'demo', FACEIT_CLIENT_SECRET: 'demo' };
}
const one = (q: string) => Number(base.exec(q)[0]?.values[0]?.[0] ?? 0);
function save() {
  try {
    const data = base.export();
    base.run('PRAGMA foreign_keys = ON'); // export перевідкриває базу
    let s = '';
    for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192));
    localStorage.setItem(KEY, JSON.stringify({ build: BUILD, data: btoa(s), jar: [...jar], path, scene }));
  } catch { /* сховища немає або воно повне: прототип працює до перезавантаження */ }
}
function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s?.build !== BUILD) return false;
    use(Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0)));
    for (const [k, v] of s.jar) jar.set(k, v);
    path = s.path; scene = s.scene;
    return true;
  } catch { return false; }
}

const WHO: Record<Exclude<Role, 'guest'>, string> = {
  player: "SELECT id FROM users WHERE bnet_id = 'demo-marko'", captain: "SELECT id FROM users WHERE faceit_id = 'demo-1-1'", club: "SELECT id FROM users WHERE bnet_id = 'demo-club'",
  judge: "SELECT e.user_id FROM entries e JOIN tournaments t ON t.id = e.tournament_id WHERE t.slug = 'battlegrounds-1' AND e.judge = 'A'",
};
async function signIn(role: Role) {
  const id = role === 'guest' ? 0 : one(WHO[role]);
  if (id) jar.set('sid', await openSession(env.DB, id)); else jar.delete('sid');
}

const send = (url: string, body?: BodyInit) => app.fetch(new Request(O + url, { method: body ? 'POST' : 'GET', ...(body ? { body } : {}) }), env, { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext);
/** Іде за переадресаціями й повертає готову сторінку. */
async function visit(url: string, body?: BodyInit) {
  let r = await send(url, body), at = url, hops = 0;
  while (r.status >= 300 && r.status < 400 && hops++ < 5) {
    at = r.headers.get('location')!;
    if (await login(at)) { at = back(at); }
    r = await send(at);
  }
  return { html: await r.text(), at, ok: r.ok, redirected: hops > 0 };
}
const back = (url: string) => new URL(url, O).searchParams.get('next') ?? '/';
/** Справжнього входу тут немає: Battle.net робить вас Марком, а FACEIT капітаном. */
async function login(url: string) {
  const role = url.startsWith('/auth/bnet') ? 'player' : url.startsWith('/auth/faceit') ? 'captain' : null;
  if (role) await signIn(role);
  return !!role;
}

let busy = false;
async function go(url: string, o: { body?: BodyInit; push?: boolean; keep?: boolean } = {}) {
  if (busy) return;
  busy = true;
  try {
    let say = '';
    if (await login(url)) { say = url.startsWith('/auth/bnet') ? 'Показ: ви ввійшли як гравець Марко.' : 'Показ: ви ввійшли як капітан vitrolom.'; url = back(url); }
    const r = await visit(url, o.body), same = r.at.split('?')[0] === path.split('?')[0], top = scrollY;
    path = r.at;
    show(r.html);
    scrollTo(0, o.keep || (o.body && same) ? top : 0);
    if (o.push !== false) try { history.pushState({ path }, ''); } catch { /* рамка не дає історії */ }
    if (say) window.page.toast(say);
    if (o.body) save(); else remember();
  } finally { busy = false; }
}
/** Перехід змінює лише адресу, базу щоразу не перезаписуємо. */
function remember() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s) localStorage.setItem(KEY, JSON.stringify({ ...s, jar: [...jar], path, scene })); } catch { /* те саме */ } }

const tidy = (html: string) => { const d = new DOMParser().parseFromString(html, 'text/html'); d.querySelector('.dev')?.remove(); d.querySelectorAll<HTMLImageElement>('img[src="/logo.png"]').forEach((i) => i.setAttribute('src', 'logo.png')); return d; };
function show(html: string) {
  const d = tidy(html);
  document.documentElement.lang = d.documentElement.lang;
  if ('live' in d.body.dataset) document.body.dataset.live = ''; else delete document.body.dataset.live;
  document.querySelectorAll('body > dialog:not([data-proto])').forEach((x) => x.remove());
  [...document.body.children].forEach((x) => { if (!mine.includes(x as HTMLElement)) x.remove(); });
  mine[0]!.before(...d.body.children);
  shots();
  who();
  window.page.ready();
}
/** Знімки екрана лежать у базі, тож картинку дістаємо звідти. */
async function shots() {
  for (const el of document.querySelectorAll<HTMLElement>('img[src^="/shot/"],a[href^="/shot/"]')) {
    const link = el instanceof HTMLImageElement ? 'src' : 'href', r = await send(el.getAttribute(link)!);
    if (!r.ok) continue;
    const url = URL.createObjectURL(await r.blob());
    if (link === 'src') el.setAttribute('src', url); else el.dataset.shot = url;
  }
}

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (!a || mine.some((x) => x.contains(a))) return;
  const href = a.getAttribute('href') ?? '';
  if (href.startsWith('#')) return;
  if (a.dataset.shot) { e.preventDefault(); return; }
  if (/\/(calendar\.ics|players\.csv)$/.test(href)) { e.preventDefault(); window.page.toast('Файл завантажиться на справжньому сайті. У прототипі завантажень немає.'); return; }
  if (/^https?:/.test(href)) {
    if (/faceit\.com/.test(href)) { e.preventDefault(); window.page.toast('На справжньому сайті ця кнопка відкриє FACEIT.'); } else a.target = '_blank';
    return;
  }
  e.preventDefault();
  const u = new URL(href, O + path);
  void go(u.pathname + u.search);
});
/** Викликається після обробника форм із app.js: він питає підтвердження й блокує друге натискання. */
document.addEventListener('submit', (e) => {
  const f = e.target as HTMLFormElement;
  if (e.defaultPrevented || mine.some((x) => x.contains(f))) return;
  e.preventDefault();
  const data = new FormData(f, e.submitter), u = new URL(f.getAttribute('action') || path, O + path);
  if (f.method === 'get') { u.search = new URLSearchParams([...data].map(([k, v]) => [k, String(v)])).toString(); void go(u.pathname + u.search, { keep: true }); return; }
  void go(u.pathname + u.search, { body: data });
});
addEventListener('popstate', (e) => { if (e.state?.path) void go(e.state.path, { push: false }); });

// ---------- панель показу
const ROLES: [Role, string][] = [['guest', 'Гість'], ['player', 'Гравець HS'], ['judge', 'Суддя HS'], ['captain', 'Капітан CS2'], ['club', 'Клуб']];
const btn = (text: string, on: () => unknown, sub = '') => { const b = document.createElement('button'); b.type = 'button'; b.append(Object.assign(document.createElement('b'), { textContent: text })); if (sub) b.append(Object.assign(document.createElement('span'), { textContent: sub })); b.onclick = on; return b; };
const roleNow = (): Role => {
  const id = jar.has('sid') ? Number($<HTMLElement>('#panel').dataset.user ?? 0) : 0;
  return id ? (ROLES.map(([r]) => r).find((r) => r !== 'guest' && one(WHO[r]) === id) ?? 'guest') : 'guest';
};
async function who() {
  const t = jar.get('sid'), u = t ? await env.DB.prepare('SELECT user_id FROM sessions ORDER BY rowid DESC LIMIT 1').first<{ user_id: number }>() : null;
  panel.dataset.user = String(u?.user_id ?? 0);
  const now = roleNow();
  $('#who').replaceChildren(...ROLES.map(([r, name]) => { const b = btn(name, async () => { panel.close(); await signIn(r); await go(home(r)); save(); }); b.setAttribute('aria-pressed', String(r === now)); b.disabled = r === 'judge' && !one(WHO.judge); return b; }));
  $('#open').textContent = `Показ: ${ROLES.find(([r]) => r === now)![1]}`;
  document.querySelectorAll<HTMLElement>('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === scene)));
}
/** Де людині цієї ролі є що робити. */
const home = (r: Role) => { const cs = path.includes('/cs2-1'); return r === 'club' ? (cs ? '/club/cs2-1/teams' : '/club') : r === 'judge' ? '/judge/battlegrounds-1' : r === 'captain' ? '/my/cs2-1' : r === 'player' ? '/my' : cs ? '/t/cs2-1' : '/t/battlegrounds-1'; };

const tools: Tools = {
  one, sql: (q) => base.run(q),
  async post(url, body = {}, as = 'club') {
    await signIn(as);
    const r = await send(url, new URLSearchParams(body));
    if (r.status >= 400) throw new Error(`${url}: ${r.status} ${tidy(await r.text()).querySelector('main')?.textContent?.trim().slice(0, 200)}`);
  },
};
async function stage(id: string) {
  const s = SCENES.find((x) => x.id === id)!;
  jar.delete('sid'); jar.delete('note');
  use();
  if (s.game === 'cs2') base.run("UPDATE tournaments SET starts_at = starts_at - 5 * 86400000 WHERE slug = 'cs2-1'"); // щоб показ CS2 не перескочив турнір Hearthstone
  await s.make(tools);
  jar.delete('note');
  await signIn(s.role);
  scene = id;
  await go(s.path);
  save();
}
for (const g of ['hs', 'cs2'] as const) $(`#${g}`).replaceChildren(...SCENES.filter((s) => s.game === g).map((s) => { const b = btn(s.name, () => { panel.close(); void stage(s.id); }, s.about); b.dataset.scene = s.id; return b; }));
$('#open').onclick = () => panel.showModal();
$('#close').onclick = () => panel.close();
panel.onclick = (e) => { if (e.target === panel) panel.close(); };
$('#later').onclick = async () => { panel.close(); await signInKeep(() => tools.post('/dev/time', { to: '10', next: path }, 'guest')); await go(path, { push: false, keep: true }); save(); };
/** Допоміжна дія не змінює того, ким ви дивитеся. */
async function signInKeep(f: () => Promise<unknown>) { const sid = jar.get('sid'); await f(); if (sid) jar.set('sid', sid); else jar.delete('sid'); }

Object.assign(window.page, {
  async fetch(): Promise<Answer> { const r = await visit(path), d = tidy(r.html); return { ok: r.ok, redirected: r.redirected, text: async () => `<!doctype html>${d.documentElement.outerHTML}` }; },
  reload: () => void go(path, { push: false }),
});
if (location.hostname === 'localhost') Object.assign(window, { proto: { stage, go, tools, SCENES } }); // для перевірок
void (async () => {
  SQL = await initSqlJs();
  if (restore()) await go(path); else { await stage('hs-open'); panel.showModal(); }
  document.body.dataset.up = '';
})();
