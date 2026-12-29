// Увесь турнір від реєстрації до фіналу через справжні адреси й справжню (тимчасову) базу D1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import app, { safeNext } from '../src/index.ts';
import type { Env } from '../src/auth.ts';
import { openSession, upsertUser } from '../src/auth.ts';
import { load } from '../src/store.ts';
import { loadCup } from '../src/cup-store.ts';

const O = 'http://localhost', MIN = 60_000;
let env: Env, stop: () => Promise<void>;
type Who = { id: number; sid: string };
const people: Who[] = [];
let boss: Who;

before(async () => {
  const p = await getPlatformProxy<Env>({ persist: false });
  env = { DB: p.env.DB, DEV: '1', ADMIN_IDS: 'boss' };
  stop = p.dispose;
  for (const m of ['0001_init', '0002_cs2']) {
    const sql = readFileSync(import.meta.dirname + `/../migrations/${m}.sql`, 'utf8').replace(/--.*$/gm, '');
    await env.DB.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => env.DB.prepare(s)));
  }
  const make = async (id: string, tag: string): Promise<Who> => { const n = await upsertUser(env.DB, env, id, tag); return { id: n, sid: await openSession(env.DB, n) }; };
  boss = await make('boss', 'Boss#1');
  for (let i = 0; i < 20; i++) people.push(await make(`p${i}`, `Player${i}#${1000 + i}`));
});
after(() => stop());

const req = (path: string, who?: Who, body?: Record<string, string> | FormData, e: Env = env, headers: Record<string, string> = { origin: O }) =>
  app.request(O + path, { method: body ? 'POST' : 'GET', headers: { ...(who ? { cookie: `sid=${who.sid}` } : {}), ...(body ? headers : {}) }, ...(body ? { body: body instanceof FormData ? body : new URLSearchParams(body) } : {}) }, e);
const ok = async (path: string, who?: Who, body?: Record<string, string> | FormData) => {
  const r = await req(path, who, body), t = (await r.text()).replace(/\u00a0/g, ' ').replace(/<details class="dev"[\s\S]*|<svg[\s\S]*?<\/svg>/g, '');
  assert.ok(r.status < 400, `${path}: ${r.status} ${t.match(/<h2 class="small">([^<]*)|role="alert">([^<]*)/)?.[0] ?? ''}`);
  return t;
};
const clock = async () => Number((await env.DB.prepare("SELECT value FROM settings WHERE key = 'clock'").first<{ value: string }>())?.value ?? 0);
const now = async () => Date.now() + (await clock());
const goTo = async (at: number) => env.DB.prepare("INSERT INTO settings VALUES ('clock', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(String(at - Date.now())).run();
const full = async (slug: string) => load(env.DB, slug, await now());
const kyiv = (ms: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const fields = { title_en: 'Test', rules_ua: 'Правила', rules_en: 'Rules', prizes_ua: 'Призи', prizes_en: 'Prizes', donate_url: '' };
async function tournament(title: string, places = 16, reserves = 2) {
  const r = await req('/club/new', boss, { ...fields, title, places: String(places), reserves: String(reserves), ...kyiv((await now()) + 86_400_000) });
  assert.equal(r.status, 303);
  const slug = r.headers.get('location')!.split('/').pop()!;
  assert.equal((await req(`/t/${slug}`)).status, 404, 'чернетку не видно гостю');
  await ok(`/club/${slug}/publish`, boss, {});
  return slug;
}
const join = (slug: string, who: Who, email = '') => req(`/t/${slug}/register`, who, { region: 'on', rules: 'on', email });
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const placesForm = (order: number[], version: number, ties: number[] = [], bytes: Uint8Array | null = JPG) => {
  const f = new FormData();
  order.forEach((id, i) => f.set(`p${i}`, String(id)));
  ties.forEach((t) => f.append('tie', String(t)));
  f.set('version', String(version));
  if (bytes) f.set('shot', new File([bytes as Uint8Array<ArrayBuffer>], 'x.jpg'));
  return f;
};
const byUser = (id: number) => people.find((p) => p.id === id)!;

test('два групові етапи, спільні місця, оскарження, фінал', async () => {
  const slug = await tournament('Великий турнір');
  // 20 охочих одночасно: рівно 16 місць і 2 запасні, жодного зайвого.
  const res = await Promise.all(people.map((p, i) => join(slug, p, i === 0 ? 'a@b.co' : '')));
  assert.equal(res.filter((r) => r.status === 303).length, 18);
  assert.equal(res.filter((r) => r.status === 409).length, 2);
  let f = await full(slug);
  assert.equal(f.in.length, 16); assert.equal(f.queue.length, 2);
  await ok(`/club/${slug}/entry`, boss, { id: String(f.in[0]!.id), what: 'judgeA' });
  await ok(`/club/${slug}/entry`, boss, { id: String(f.in[1]!.id), what: 'judgeB' });
  assert.equal((await req(`/t/${slug}/checkin`, byUser(f.in[0]!.user_id), {})).status, 409, 'чекін ще закрито');
  await goTo(f.t.starts_at! - 29 * MIN);
  // Двоє не відмітилися, один запасний відмітився і отримує місце.
  for (const e of [...f.in.slice(0, 14), f.queue[0]!]) await ok(`/t/${slug}/checkin`, byUser(e.user_id), {});
  await goTo(f.t.starts_at! - 9 * MIN);
  const reserve = f.queue[0]!.id;
  f = await full(slug);
  assert.equal(f.entry(reserve)!.state, 'in');
  assert.equal(f.in.filter((e) => e.checked_at).length, 15);
  await ok(`/club/${slug}/groups`, boss, { what: 'make' });
  f = await full(slug);
  assert.deepEqual([f.members('A').length, f.members('B').length].sort(), [7, 8]);
  assert.equal(f.judge('A')?.grp, 'A'); assert.equal(f.judge('B')?.grp, 'B');
  await ok(`/club/${slug}/groups`, boss, { what: 'start' });
  const jA = byUser((await full(slug)).judge('A')!.user_id), jB = byUser((await full(slug)).judge('B')!.user_id);

  const play = async (stage: 'A' | 'B' | 'F', who: Who, ties: number[] = []) => {
    let g = (await full(slug)).current(stage)!;
    if (g.status === 'wait') await ok(`/judge/${slug}/${g.id}/lobby`, who, {});
    await ok(`/judge/${slug}/${g.id}/start`, who, {});
    const x = await full(slug), order = x.members(stage).map((e) => e.id);
    g = x.current(stage)!;
    const r = await req(`/judge/${slug}/${g.id}/places`, who, placesForm(order, g.version, ties));
    assert.equal(r.status, 303, await r.text());
    return { g, order };
  };
  const outsider = people.find((p) => !f.in.some((e) => e.user_id === p.id))!; // Хто з двадцяти не встиг, щоразу інший.
  const g1 = (await full(slug)).current('A')!;
  assert.equal((await req(`/judge/${slug}/${g1.id}/start`, jB, {})).status, 403, 'суддя B не керує групою A');
  assert.equal((await req(`/judge/${slug}/${g1.id}/lobby`, outsider, {})).status, 403, 'людина не з турніру не керує');
  const player = byUser((await full(slug)).members('A').find((e) => !e.judge)!.user_id);
  await ok(`/t/${slug}/help`, player, {});
  assert.match(await ok(`/club/${slug}/groups`, boss), /не отримав запрошення/);

  const first = await play('A', jA, [2]); // 3-тє і 4-те місця спільні
  f = await full(slug);
  assert.equal(f.seat(first.g.id, first.order[2]!)!.points, 5.5);
  assert.equal(f.seat(first.g.id, first.order[3]!)!.points, 5.5);
  const v1 = f.games.find((g) => g.id === first.g.id)!.version;
  const stale = await req(`/judge/${slug}/${first.g.id}/places`, jA, placesForm(first.order, v1 - 1));
  assert.equal(stale.status, 409); assert.match((await stale.text()).replace(/\u00a0/g, ' '), /Ваші зміни не збережено/);
  const twice = await req(`/judge/${slug}/${first.g.id}/places`, jA, placesForm([first.order[0]!, first.order[0]!, ...first.order.slice(2)], v1));
  assert.equal(twice.status, 400);
  const fake = await req(`/judge/${slug}/${first.g.id}/places`, jA, placesForm(first.order, v1, [], new TextEncoder().encode('<svg onload=alert(1)>')));
  assert.equal(fake.status, 400, 'знімок перевіряємо за вмістом');
  // Знімок бачать лише учасники й клуб.
  assert.equal((await req(`/shot/${first.g.id}`, jB)).status, 200);
  assert.equal((await req(`/shot/${first.g.id}`, outsider)).status, 404);
  assert.equal((await req(`/shot/${first.g.id}`)).status, 403);

  for (let i = 0; i < 2; i++) await play('A', jA);
  for (let i = 0; i < 3; i++) await play('B', jB);
  // Останній у першій грі каже, що був першим; клуб погоджується, двоє міняються місцями.
  const last = first.order.at(-1)!, lastWho = byUser((await full(slug)).entry(last)!.user_id);
  await ok(`/t/${slug}/dispute/${first.g.id}`, lastWho, { place: '1', note: '<b>я</b>' });
  assert.match(await ok(`/t/${slug}/table?s=A`), /Оскаржено/);
  f = await full(slug);
  assert.equal((await req(`/club/${slug}/final`, boss, { judge: String(f.judge('A')!.id) })).status, 409, 'фінал чекає на оскарження');
  const page = await ok(`/club/${slug}/results`, boss);
  assert.match(page, /&lt;b&gt;я&lt;\/b&gt;/); assert.doesNotMatch(page, /<b>я<\/b>/);
  await ok(`/club/${slug}/dispute`, boss, { id: String(f.openDisputes()[0]!.id), place: '1', what: 'fix', why: 'За знімком' });
  f = await full(slug);
  assert.equal(f.seat(first.g.id, last)!.points, 8);
  assert.equal(f.seat(first.g.id, first.order[2]!)!.points, 5.5, 'спільні місця збереглися');

  const fin = f.stages.flatMap((s) => f.standings(s).slice(0, 4).map((r) => r.entry)), chief = fin[0]!;
  await ok(`/club/${slug}/final`, boss, { judge: String(chief) });
  f = await full(slug);
  assert.deepEqual(f.members('F').map((e) => e.id).sort(), [...fin].sort());
  assert.equal((await req(`/t/${slug}/dispute/${first.g.id}`, lastWho, { place: '3' })).status, 409, 'після фіналу групу не оскаржити');
  for (let i = 0; i < 3; i++) await play('F', byUser(f.entry(chief)!.user_id));
  await ok(`/club/${slug}/finish`, boss, {});
  const winner = (await full(slug)).standings('F')[0]!;
  assert.equal(winner.total, 24);
  assert.match(await ok(`/t/${slug}/table`), new RegExp(`<h1>${(await full(slug)).entry(winner.entry)!.name}</h1>`));
  const csv = await ok(`/club/${slug}/players.csv`, boss);
  assert.match(csv, /"a@b\.co"/);
  // Жодна сторінка не падає в жодній ролі й мові.
  for (const who of [undefined, people[0]!, people[19]!, boss]) for (const p of ['/', `/t/${slug}`, `/t/${slug}/table?s=A`, ...(who ? [`/my/${slug}`, '/profile'] : [])]) await ok(p, who);
  // В англійській версії не лишилося українських слів.
  for (const p of ['/', `/t/${slug}`, `/t/${slug}/table`, `/my/${slug}`, '/profile', '/club', `/club/${slug}/entries`, `/club/${slug}/groups`, `/club/${slug}/results`]) {
    const t = await (await app.request(O + p, { headers: { cookie: `lang=en; sid=${boss.sid}` } }, env)).text();
    const ua = t.replace(/<details class="dev"[\s\S]*/, '').replaceAll('Великий турнір', '').replace(/aria-label="Перейти на українську"/, '').match(/[а-яіїєґ][^<]{0,60}/i);
    assert.equal(ua?.[0], undefined, p);
  }
});

test('одне лобі: 4 гри, відсутній має 0, перенесення й скасування', async () => {
  const slug = await tournament('Малий турнір', 8, 0);
  for (const p of people.slice(0, 7)) assert.equal((await join(slug, p)).status, 303);
  // Перенесли: хто не підтвердив нову дату, втрачає місце.
  let f = await full(slug);
  const at = f.t.starts_at! + 86_400_000, k = kyiv(at), c = kyiv(at - 6 * 3_600_000);
  await ok(`/club/${slug}/move`, boss, { what: 'move', date: k.date, time: k.time, cdate: c.date, ctime: c.time, reason: 'Замало гравців' });
  assert.match(await ok(`/my/${slug}`, people[0]!), /Замало гравців/);
  for (const p of people.slice(0, 6)) await ok(`/t/${slug}/confirm`, p, {});
  await goTo(at - 29 * MIN);
  f = await full(slug);
  assert.equal(f.in.length, 6);
  for (const p of people.slice(0, 6)) await ok(`/t/${slug}/checkin`, p, {});
  await goTo(at - 9 * MIN);
  await ok(`/club/${slug}/groups`, boss, { what: 'make' });
  f = await full(slug);
  assert.deepEqual(f.stages, ['S']);
  assert.equal((await req(`/club/${slug}/groups`, boss, { what: 'start' })).status, 409, 'без судді не почати');
  await ok(`/club/${slug}/groups`, boss, { what: 'judge', stage: 'S', id: String(f.in[0]!.id) });
  await ok(`/club/${slug}/groups`, boss, { what: 'start' });
  f = await full(slug);
  const j = byUser(f.judge('S')!.user_id), away = f.in[5]!.id;
  assert.equal(f.stageGames('S').length, 4);
  for (let i = 0; i < 4; i++) {
    let g = (await full(slug)).current('S')!;
    if (g.status === 'wait') await ok(`/judge/${slug}/${g.id}/lobby`, j, {});
    if (i === 0) await ok(`/judge/${slug}/${g.id}/presence`, j, { entry: String(away), what: 'absent' });
    await ok(`/judge/${slug}/${g.id}/start`, j, {});
    f = await full(slug); g = f.current('S')!;
    assert.equal((await req(`/judge/${slug}/${g.id}/places`, j, placesForm(f.in.map((e) => e.id).filter((x) => i || x !== away), g.version, [], null))).status, 400, 'без знімка не зберегти');
    await ok(`/judge/${slug}/${g.id}/places`, j, placesForm(f.in.map((e) => e.id).filter((x) => i || x !== away), g.version));
  }
  f = await full(slug);
  assert.deepEqual(f.standings('S').find((r) => r.entry === away)!.games, [0, 3, 3, 3]);
  await ok(`/club/${slug}/finish`, boss, {});
  assert.equal((await full(slug)).t.status, 'finished');

  const other = await tournament('Скасований');
  await join(other, people[0]!);
  await ok(`/club/${other}/entry`, boss, { id: String((await full(other)).in[0]!.id), what: 'reject', reason: 'Перевірка' });
  assert.match(await ok(`/my/${other}`, people[0]!), /Заявку відхилено/);
  assert.equal((await join(other, people[0]!)).status, 403);
  await ok(`/club/${other}/move`, boss, { what: 'cancel', reason: 'Немає світла' });
  assert.match(await ok(`/t/${other}`), /Немає світла/);
});

test('чужі двері зачинено', async () => {
  for (const p of ['/club', '/club/new']) assert.equal((await req(p, people[0]!)).status, 403, p);
  assert.equal((await req('/club/new', people[0]!, { title: 'x' })).status, 403);
  assert.equal((await req('/logout', people[0]!, {}, env, { origin: 'https://evil.example' })).status, 403, 'чужий сайт не надішле форму');
  assert.equal((await req('/dev/login', undefined, { id: String(boss.id) }, { ...env, DEV: undefined })).status, 404, 'тестовий вхід вимкнено без DEV');
  const far = await app.request('https://cyber.example/dev/login', { method: 'POST', headers: { origin: 'https://cyber.example' }, body: new URLSearchParams({ id: String(boss.id) }) }, env);
  assert.equal(far.status, 404, 'тестовий вхід лише на localhost');
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '']) assert.equal(safeNext(bad), '/');
  assert.equal(safeNext('/t/x/register?a=1'), '/t/x/register?a=1');
  const cb = await req('/auth/bnet/callback?code=1&state=2');
  assert.equal(cb.status, 400, 'чужий state не приймаємо');
  assert.equal((await req('/club/new', boss, { ...fields, title: 'x', donate_url: 'javascript:alert(1)' })).status, 400);
});

test('CS2: від чернетки до переможця через справжні адреси', async () => {
  const start = (await now()) + 3 * 86_400_000, link = 'https://www.faceit.com/en/championship/0a1b2c3d-0000-4000-8000-000000000001/x';
  const cs2 = { ...fields, title: 'CS2 тест', game: 'cs2', places: '8', final_bo: '3', ...kyiv(start) };
  assert.match(await ok('/club/new?game=cs2', boss), /name="game" value="cs2"/);
  assert.equal((await req('/club/new', boss, { ...cs2, faceit_url: 'https://evil.example/championship/1' })).status, 400, 'посилання лише на чемпіонат FACEIT');
  const made = await req('/club/new', boss, { ...cs2, faceit_url: link });
  assert.equal(made.status, 303);
  const slug = made.headers.get('location')!.split('/').pop()!, T = `/t/${slug}`, K = `/club/${slug}`;
  const cup = async () => loadCup(env.DB, slug, await now()), fill = (what: string) => ok('/dev/fill', undefined, { what: `cs2:${what}`, next: T });
  for (const p of ['', '/teams', '/bracket', '/seek']) assert.equal((await req(T + p)).status, 404, `чернетку не видно: ${p}`);
  await ok(`${K}/publish`, boss, {});

  // Гравець без команди: контакт бачить лише клуб.
  const seek = await req(`${T}/seek`, undefined, { nickname: 'samotnii', level: '6', role: 'awp', contact: 'Discord: tajemnyi' });
  assert.equal(seek.status, 303);
  assert.match(seek.headers.get('set-cookie')!, /seek=[^;]+;.*HttpOnly/i);
  assert.equal((await req(`${T}/seek`, undefined, { nickname: '', level: '6', role: 'awp', contact: 'x' })).status, 400);
  assert.match(await ok(`${K}/seekers`, boss), /tajemnyi/);
  for (const p of ['', '/teams', '/seek']) assert.doesNotMatch(await ok(T + p), /tajemnyi/);

  await fill('teams');
  let c = await cup();
  assert.equal(c.teams.length, 8);
  for (const p of ['', '/teams', '/bracket', `/teams/${c.teams[0]!.id}`]) await ok(T + p);
  for (const p of ['', '/teams', `/teams?id=${c.teams[0]!.id}`, '/teams?add=1', '/bracket', '/night', '/move']) await ok(K + p, boss);
  await ok(`${K}/teams`, boss, { what: 'close' });
  assert.equal((await req(`${T}/seek`, undefined, { nickname: 'piznii', level: '6', role: 'awp', contact: 'Discord: x' })).status, 409, 'набір закрито');
  assert.equal((await req(`${K}/bracket`, boss, { what: 'make', source: 'faceit' })).status, 409, 'без ключа пар із FACEIT немає');
  await ok(`${K}/bracket`, boss, { what: 'make', source: 'random' });

  // Неопубліковану сітку бачить лише клуб. «Опублікувати» разом зберігає пари з форми.
  c = await cup();
  const first = c.rounds[0]![0]!, ids = c.rounds[0]!.flatMap((m) => [m.team_a, m.team_b]).map(String);
  assert.equal((await req(`${T}/match/${first.id}`)).status, 404);
  [ids[0], ids[2]] = [ids[2]!, ids[0]!];
  const pairs = { ...Object.fromEntries(ids.map((x, i) => [`s${i}`, x])), ...Object.fromEntries(c.allMatches.map((m) => [`t${m.round}-${m.slot}`, kyiv(m.starts_at!).time])) };
  const twice = await req(`${K}/bracket`, boss, { ...pairs, s1: ids[0]!, 't3-0': '23:23', what: 'save' });
  assert.equal(twice.status, 400, 'команда не може стояти двічі');
  assert.match(await twice.text(), /name="t3-0" value="23:23"/, 'після помилки правки лишаються у формі');
  const past = await req(`${K}/move`, boss, { what: 'move', date: '2020-01-01', time: '18:00', reason: 'Немає світла' });
  assert.equal(past.status, 400);
  assert.match(await past.text(), /Немає світла/);
  await ok(`${K}/bracket`, boss, { ...pairs, what: 'publish' });
  c = await cup();
  assert.equal(String(c.rounds[0]![0]!.team_a), ids[0], 'опубліковано саме те, що було у формі');

  await goTo(c.t.starts_at! + MIN);
  await ok(T);
  c = await cup();
  assert.equal(c.t.status, 'live', 'турнір починається сам');
  const m = c.rounds[0]![0]!, at = `${K}/score/${m.id}`, sc = { kind: 'score', a: '13', b: '7', why: 'FACEIT мовчить' };
  assert.equal((await req(at, people[0]!, { ...sc, version: String(m.version) })).status, 403, 'рахунок вносить лише клуб');
  assert.equal((await req(at, boss, { ...sc, b: '13', version: String(m.version) })).status, 400, 'нічиєї немає');
  await ok(at, boss, { ...sc, version: String(m.version) });
  assert.equal((await req(at, boss, { ...sc, a: '7', b: '13', version: String(m.version) })).status, 409, 'стара версія не затирає рахунок');
  assert.match(await ok(`${T}/match/${m.id}`), /13/);

  await fill('stale');
  assert.match(await ok(T), /FACEIT зараз не відповідає/);
  await fill('play'); await fill('start');
  // Виправлення, яке скидає наступний матч: сервер перепитує, а кнопка з попередження справді зберігає.
  c = await cup();
  const fix = c.match(m.id)!, warn = await req(at, boss, { ...sc, a: '7', b: '13', version: String(fix.version) }), page = await warn.text();
  assert.equal(warn.status, 409);
  const again = page.match(/<form[^>]*>(?:(?!<\/form>)[\s\S])*name="force"[\s\S]*?<\/form>/)![0];
  await ok(at, boss, Object.fromEntries([...again.matchAll(/name="(\w+)" value="([^"]*)"/g)].map((x) => [x[1]!, x[2]!])));
  c = await cup();
  assert.equal(c.match(m.id)!.winner, m.team_b);
  assert.equal(c.next(m)!.status, 'wait', 'наступний матч починається спочатку');
  await fill('play'); await fill('play');
  c = await cup();
  assert.equal(c.match(m.id)!.winner, m.team_b, 'рахунок клубу FACEIT не перезаписує');
  assert.ok(c.winner);
  // Фінал до двох перемог: у формі лише карти, загальний рахунок рахує сервер.
  const f = c.final!, F = `${K}/score/${f.id}`, maps = { kind: 'score', a0: '5', b0: '13', a1: '13', b1: '7', a2: '9', b2: '13', why: 'Виправляємо фінал', version: String(f.version) };
  assert.equal((await req(F, boss, { ...maps, a2: '', b2: '' })).status, 400, '1:1 це ще не кінець');
  await ok(F, boss, maps);
  c = await cup();
  assert.deepEqual([c.final!.score_a, c.final!.score_b, c.winner!.id], [1, 2, f.team_b]);
  assert.match(await ok(`${K}/night`, boss), /Рахунок фіналу 2 : 1/);
  assert.doesNotMatch(await ok(`${T}/teams/${c.winner!.id}`), /\(ви\)/, 'гість не бачить чужу команду як свою');
  assert.match((await req(`/my/${slug}`)).headers.get('location')!, /with=faceit/);
  await ok(`${K}/finish`, boss, {});
  assert.match(await ok(T), new RegExp(c.winner!.name));
  assert.equal((await req(at, boss, { ...sc, version: '99' })).status, 409, 'завершений турнір не змінити');
  for (const p of ['/', `${T}/bracket`, `/my/${slug}`, `${T}/match/${c.final!.id}`]) await ok(p, people[0]!);
  assert.equal((await req(`${T}/register`, people[0]!, { region: 'on', rules: 'on' })).status, 404, 'реєстрація Hearthstone турніру CS2 не бачить');
});
