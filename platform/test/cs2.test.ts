// CS2: сітка, відповіді FACEIT і весь турнір через функції сховища та справжню (тимчасову) базу D1. Мережі немає, FACEIT підставний.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { getPlatformProxy } from 'wrangler';
import { faceitProfile, faceitUrl, linkBnet, pkce, upsertFaceit, upsertUser, userBySession, openSession, type Env } from '../src/auth.ts';
import { buildMatches, change, firstRound } from '../src/bracket.ts';
import { demoStep } from '../src/cs2-demo.ts';
import * as cs from '../src/cup-store.ts';
import type { Cup } from '../src/cup.ts';
import { FaceitError, championshipId, fetchChampionship, type FaceitMatch, type Fetcher, type Payload } from '../src/faceit.ts';
import { fromKyiv } from '../src/rules.ts';
import { Oops, cancel, createTournament, publish, type Draft, type User } from '../src/store.ts';

const MIN = 60_000, START = fromKyiv('2027-01-23', '18:00')!, NOW = START - 2 * 1440 * MIN, UUID = '0a1b2c3d-0000-4000-8000-00000000000';
let env: Env, stop: () => Promise<void>, boss: User, D: D1Database, n = 0;
const migrate = async (f: string) => { const sql = readFileSync(`${import.meta.dirname}/../migrations/${f}.sql`, 'utf8').replace(/--.*$/gm, ''); await D.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => D.prepare(s))); };
const person = async (id: number) => (await D.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>())!;

before(async () => {
  const p = await getPlatformProxy<Env>({ persist: false });
  env = { DB: p.env.DB, ADMIN_IDS: 'boss', FACEIT_CLIENT_ID: 'cid', FACEIT_CLIENT_SECRET: 'secret' }; D = env.DB; stop = p.dispose;
  await migrate('0001_init');
  // База, у якій уже є Hearthstone: міграція не має нічого зачепити.
  await D.batch(["INSERT INTO users (id, bnet_id, battletag, created_at) VALUES (500, 'old', 'Old#1', 1)", "INSERT INTO tournaments (id, slug, title, status, starts_at, places, created_at) VALUES (500, 'hs-old', 'HS', 'open', 5, 16, 1)", "INSERT INTO entries (tournament_id, user_id, state, queued_at) VALUES (500, 500, 'in', 1)"].map((s) => D.prepare(s)));
  await migrate('0002_cs2');
  boss = await person(await upsertUser(D, env, 'boss', 'Boss#1'));
});
after(() => stop());

const oops = (status: number, text?: RegExp) => (e: unknown) => e instanceof Oops && e.status === status && (!text || text.test(e.ua));
const draft = (o: Partial<Draft> = {}): Draft => ({ title: 'CS2', title_en: 'CS2', starts_at: START, places: 8, reserves: 0, rules_ua: 'а', rules_en: 'a', prizes_ua: 'а', prizes_en: 'a', donate_url: '', game: 'cs2', faceit_url: `https://www.faceit.com/uk/championship/${UUID}${n % 10}/x`, faceit_id: `${UUID}${n % 10}`, final_bo: 3, ...o });
async function open(o: Partial<Draft> = {}) {
  n++;
  const slug = await createTournament(D, draft(o), NOW), at = (now = NOW) => cs.loadCup(D, slug, now);
  await publish(D, await at());
  return { slug, at };
}
const squad = (i: number) => ({ id: `t${i}`, name: `Team ${i}`, url: '', players: Array.from({ length: 5 }, (_x, k) => ({ id: `t${i}p${k}`, nickname: `n${i}_${k}`, level: 5, captain: +(k === 0), sub: 0 })) });
const feed = (count: number, matches: FaceitMatch[] = []): Payload => ({ name: '', starts: null, locked: false, teams: Array.from({ length: count }, (_x, i) => squad(i + 1)), matches });
const game = (a: string, b: string, o: Partial<FaceitMatch> = {}): FaceitMatch => ({ id: `${a}-${b}`, url: '', round: 1, group: 1, best_of: 1, a, b, status: 'done', score: [13, 7], maps: [{ map: 'Nuke', a: 13, b: 7 }], winner: a, starts_at: null, started_at: START, finished_at: START + 40 * MIN, ...o });
const fid = (c: Cup, id: number | null) => c.team(id)!.faceit_id!;
const form = (m: { version: number }, o: Partial<cs.ScoreForm> = {}): cs.ScoreForm => ({ version: m.version, kind: 'score', a: 13, b: 5, maps: [], loser: null, why: 'перевірка', force: false, ...o });
/** Опублікована сітка, пари за порядком команд. */
async function ready(count = 8) {
  const o = await open();
  await cs.applyFaceit(D, await o.at(), feed(count));
  await cs.makeBracket(D, await o.at(), boss, 'random', { random: () => 0.999 });
  await cs.publishBracket(D, await o.at(), boss);
  return o;
}

test('міграція зберігає Hearthstone', async () => {
  const t = await D.prepare("SELECT t.game, t.status, t.places, e.state FROM tournaments t JOIN entries e ON e.tournament_id = t.id WHERE t.id = 500").first();
  assert.deepEqual(t, { game: 'hs', status: 'open', places: 16, state: 'in' });
  assert.equal((await person(500)).faceit_id, null);
  await assert.rejects(cs.loadCup(D, 'hs-old', NOW), oops(404));
});

test('сітка: вільні проходи, розмір, переможці', () => {
  for (let k = 4; k <= 16; k++) {
    const ids = Array.from({ length: k }, (_x, i) => i + 1), s = firstRound(ids, Math.random);
    assert.equal(Math.log2(s.length) % 1, 0);
    assert.deepEqual(s.filter((x) => x !== null).sort((a, b) => a - b), ids);
    for (let i = 0; i < s.length; i += 2) assert.notEqual(s[i], null);
  }
  assert.throws(() => firstRound([1, 2, 3])); assert.throws(() => firstRound([1, 1, 2, 3]));
  const m = buildMatches(firstRound([1, 2, 3, 4, 5, 6]), 3, START);
  assert.deepEqual(m.slice(0, 4).map((x) => [x.team_a, x.team_b, x.how]), [[1, null, 'bye'], [2, 3, ''], [4, null, 'bye'], [5, 6, '']]);
  assert.deepEqual(m.slice(4).map((x) => [x.team_a, x.team_b, x.best_of]), [[1, null, 1], [4, null, 1], [null, null, 3]]);
  const one = change(m, { ...m[1]!, status: 'done', winner: 2 });
  assert.equal(one.after[4]!.team_b, 2); assert.equal(one.lost.length, 0);
  const two = change(one.after, { ...one.after[4]!, status: 'done', winner: 2 });
  assert.equal(two.after[6]!.team_a, 2);
  const fix = change(two.after, { ...two.after[1]!, winner: 3 });
  assert.equal(fix.lost.length, 1); assert.deepEqual([fix.after[4]!.team_b, fix.after[4]!.status, fix.after[6]!.team_a], [3, 'wait', null]);
});

test('посилання на чемпіонат', () => {
  const id = `${UUID}1`;
  for (const u of [`https://www.faceit.com/uk/championship/${id}/Name`, `https://faceit.com/championship/${id}`, `https://www.faceit.com/en/championship/${id.toUpperCase()}?a=1`]) assert.equal(championshipId(u), id);
  for (const u of ['', 'x', `http://www.faceit.com/uk/championship/${id}`, `https://faceit.com.evil.org/uk/championship/${id}`, `https://a@faceit.com/championship/${id}`, `https://www.faceit.com/uk/players/${id}`, 'https://www.faceit.com/uk/championship/123', `javascript:https://faceit.com/championship/${id}`]) assert.equal(championshipId(u), null, u);
});

const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
const api = (o: { subs?: unknown[]; matches?: unknown[]; head?: unknown } = {}, seen: string[] = []): Fetcher => async (url, init) => {
  assert.equal(init.headers.authorization, 'Bearer KEY'); seen.push(url);
  const u = new URL(url), from = Number(u.searchParams.get('offset')), lim = Number(u.searchParams.get('limit'));
  return json(u.pathname.endsWith('/subscriptions') ? { items: (o.subs ?? []).slice(from, from + lim) } : u.pathname.endsWith('/matches') ? { items: (o.matches ?? []).slice(from, from + lim) } : o.head ?? { name: 'Cup' });
};
const sub = (i: number) => ({ leader: `t${i}p0`, roster: [0, 1, 2, 3, 4].map((k) => `t${i}p${k}`), substitutes: [`t${i}p5`], team: { team_id: `t${i}`, name: `Team ${i}`, faceit_url: `https://www.faceit.com/{lang}/teams/t${i}`, members: [{ user_id: `t${i}p0`, nickname: 'cap', skill_level: 9 }] } });

test('FACEIT: розбір відповіді й сторінки', async () => {
  const seen: string[] = [], raw = { match_id: 'm1', round: 1, best_of: 1, status: 'FINISHED', faceit_url: 'https://www.faceit.com/{lang}/cs2/room/m1', scheduled_at: 1_800_000_000, started_at: 1_800_000_000_000,
    teams: { faction2: { faction_id: 't2', roster: [{ player_id: 't2p1', nickname: 'two', game_skill_level: 3 }] }, faction1: { faction_id: 't1' } }, results: { score: { faction1: 1, faction2: 0 }, winner: 'faction1' }, detailed_results: [{ factions: { faction1: { score: 13 }, faction2: { score: 9 } } }], voting: { map: { pick: ['de_mirage'] } } };
  const p = await fetchChampionship('KEY', 'id', api({ head: { name: 'Cup', championship_start: START, subscriptions_locked: true }, subs: Array.from({ length: 12 }, (_x, i) => sub(i + 1)), matches: [raw] }, seen));
  assert.equal(p.teams.length, 12); assert.equal(seen.filter((x) => x.includes('/subscriptions')).length, 2);
  assert.deepEqual([p.starts, p.locked], [START, true]);
  assert.deepEqual(p.teams[0]!.players[0], { id: 't1p0', nickname: 'cap', level: 9, captain: 1, sub: 0 });
  assert.equal(p.teams[0]!.players[5]!.sub, 1); assert.equal(p.teams[1]!.players[1]!.nickname, 'two');
  assert.equal(p.teams[0]!.url, 'https://www.faceit.com/uk/teams/t1');
  const m = p.matches[0]!;
  assert.deepEqual([m.a, m.b, m.status, m.score, m.winner, m.maps, m.starts_at, m.started_at], ['t1', 't2', 'done', [13, 9], 't1', [{ map: 'Mirage', a: 13, b: 9 }], 1_800_000_000_000, 1_800_000_000_000]);
});

test('FACEIT: дивні поля не ламають розбір', async () => {
  const p = await fetchChampionship('KEY', 'id', api({ head: {}, subs: [null, 5, { team: null }, { team: { team_id: 't1', name: 'x'.repeat(500), faceit_url: 'https://evil.org/x' }, roster: [1, null, 'p1', 'p1'] }], matches: [null, {}, { match_id: 'm', status: 'SOMETHING', teams: { red: { faction_id: 'r' }, blue: { faction_id: 'b' } }, results: { winner: 'blue', score: { red: 'x', blue: 1 } }, faceit_url: 'javascript:1' }, { match_id: 'k', status: 'FINISHED', teams: {} }, { match_id: 'c', status: 'CANCELLED' }] }));
  assert.equal(p.teams.length, 1); assert.equal(p.teams[0]!.name.length, 60); assert.equal(p.teams[0]!.url, ''); assert.deepEqual(p.teams[0]!.players.map((x) => x.nickname), ['#p1']);
  assert.deepEqual(p.matches.map((m) => [m.id, m.status, m.a, m.url]), [['m', 'wait', 'r', ''], ['k', 'await', null, ''], ['c', 'off', null, '']]);
});

test('FACEIT: помилки', async () => {
  const code = (c: string) => (e: unknown) => e instanceof FaceitError && e.code === c;
  for (const [s, c] of [[401, 'key'], [403, 'key'], [404, 'missing'], [429, 'busy'], [500, 'down'], [503, 'down']] as const) await assert.rejects(fetchChampionship('KEY', 'id', async () => json({}, s)), code(c));
  await assert.rejects(fetchChampionship('KEY', 'id', async () => { throw new DOMException('x', 'TimeoutError'); }), code('down'));
  await assert.rejects(fetchChampionship('KEY', 'id', async () => new Response('<html>')), code('down'));
  await assert.rejects(fetchChampionship('KEY', 'id', async () => json({ name: 'x' })), code('down'), 'без items не вважаємо, що команд немає');
});

test('синхронізація: один запит на всіх, помилка не стирає дані', async () => {
  const { at } = await open(), seen: string[] = [], f = api({ subs: [1, 2, 3, 4].map(sub) }, seen), c = await at();
  assert.equal(cs.syncDue(c), true); assert.equal(await cs.sync(D, undefined, c), false);
  const r = await Promise.all([cs.sync(D, 'KEY', c, { fetcher: f }), cs.sync(D, 'KEY', c, { fetcher: f })]);
  assert.deepEqual(r.sort(), [false, true]); assert.equal(seen.length, 3);
  let x = await at(); assert.equal(x.teams.length, 4); assert.equal(x.t.sync_at, NOW); assert.equal(cs.syncDue(x), false);
  assert.equal(await cs.sync(D, 'KEY', await at(NOW + 5000), { force: true, fetcher: f }), false, 'кнопку не можна тиснути щосекунди');
  assert.equal(cs.syncDue(await at(NOW + 5 * MIN)), true);
  assert.equal(await cs.sync(D, 'KEY', await at(NOW + MIN), { force: true, fetcher: async () => json({}, 429) }), false);
  x = await at(); assert.deepEqual([x.t.sync_error, x.t.sync_at, x.teams.length], ['busy', NOW, 4]);
  assert.equal(await cs.sync(D, 'KEY', await at(NOW + 3 * MIN), { force: true, fetcher: f }), true);
  assert.equal((await at()).t.sync_error, '');
});

test('команди: FACEIT і додані клубом', async () => {
  const { at } = await open();
  await cs.applyFaceit(D, await at(), feed(6));
  const own = await cs.saveTeam(D, await at(), boss, { id: null, name: 'Own', players: ['a', 'b', 'c'].map((nickname) => ({ nickname, level: null, captain: false, sub: false })) });
  let c = await at(); assert.equal(c.short(own), true); assert.equal(c.main(own)[0]!.captain, 1);
  await cs.dropTeam(D, c, boss, c.teams[0]!.id);
  await cs.applyFaceit(D, await at(), { ...feed(5), teams: feed(5).teams.map((t, i) => (i === 1 ? { ...t, name: 'New', players: [] } : t)) });
  c = await at();
  assert.deepEqual(c.teams.map((t) => t.name), ['New', 'Team 3', 'Team 4', 'Team 5', 'Own'], 'зняту не повернуто, шоста зникла');
  assert.equal(c.members(c.teams[0]!.id).length, 5, 'порожній склад не стирає старий');
  await cs.applyFaceit(D, c, feed(0)); assert.equal((await at()).teams.length, 5);
  await assert.rejects(cs.saveTeam(D, c, boss, { id: c.teams[0]!.id, name: 'x', players: [] }), oops(409));
  await assert.rejects(cs.saveTeam(D, c, boss, { id: own, name: 'Own', players: [{ nickname: 'a', level: 1, captain: true, sub: false }, { nickname: 'A', level: 1, captain: false, sub: false }] }), oops(400));
  await cs.backTeam(D, c, boss, c.allTeams.find((t) => t.state === 'out')!.id); assert.equal((await at()).teams.length, 6);
  await cs.closeTeams(D, await at(), boss); assert.equal((await at()).phase, 'set');
  await cs.openTeams(D, await at(), boss); assert.equal((await at()).phase, 'join');
});

test('налаштування: дата, місця, посилання', async () => {
  const { at } = await open(); await cs.applyFaceit(D, await at(), feed(8));
  const c = await at(), same = draft();
  await cs.saveCup(D, c, { ...same, title: 'Нова', starts_at: START + 99 }); assert.deepEqual([(await at()).t.title, (await at()).t.starts_at], ['Нова', START]);
  await assert.rejects(cs.saveCup(D, c, { ...same, rules_en: '' }), oops(400));
  await assert.rejects(cs.saveCup(D, c, { ...same, faceit_url: 'https://evil.org' }), oops(400));
  await cs.saveCup(D, c, { ...same, faceit_url: `https://www.faceit.com/uk/championship/${UUID}a` });
  const x = await at(); assert.deepEqual([x.t.faceit_id, x.t.sync_at, x.t.sync_try], [`${UUID}a`, null, null]);
  const big = await open({ places: 16, starts_at: null }); assert.equal((await big.at()).phase, 'soon');
  await cs.applyFaceit(D, await big.at(), feed(9)); await assert.rejects(cs.saveCup(D, await big.at(), draft({ places: 8 })), oops(400));
  await cs.saveCup(D, await big.at(), draft({ places: 16 })); assert.equal((await big.at()).t.starts_at, START);
});

test('сітка: чернетка, пари, час, публікація, перенесення', async () => {
  const { at } = await open();
  await cs.applyFaceit(D, await at(), feed(3)); await assert.rejects(cs.makeBracket(D, await at(), boss, 'random'), oops(409));
  await cs.applyFaceit(D, await at(), feed(6));
  await assert.rejects(cs.makeBracket(D, await at(), boss, 'faceit'), oops(409, /не під’єднано/));
  await assert.rejects(cs.makeBracket(D, await at(), boss, 'faceit', { key: 'KEY', fetcher: api() }), oops(409, /немає повної сітки/));
  await assert.rejects(cs.makeBracket(D, await at(), boss, 'faceit', { key: 'KEY', fetcher: async () => json({}, 404) }), oops(409, /немає такого чемпіонату/));
  const raw = (a: number, b: number) => ({ match_id: `${a}${b}`, round: 1, status: 'SCHEDULED', teams: { faction1: { faction_id: `t${a}` }, faction2: { faction_id: `t${b}` } } });
  await cs.makeBracket(D, await at(), boss, 'faceit', { key: 'KEY', fetcher: api({ matches: [raw(1, 6), raw(2, 5)] }) });
  let c = await at(); assert.deepEqual(c.rounds[0]!.map((m) => [m.team_a, m.team_b].map((x) => x && fid(c, x))), [['t1', 't6'], ['t2', 't5'], ['t3', null], ['t4', null]]);
  assert.equal(c.phase, 'set');
  await cs.makeBracket(D, c, boss, 'random'); c = await at();
  const sides = c.rounds[0]!.flatMap((m) => [m.team_a, m.team_b]);
  await assert.rejects(cs.saveBracket(D, c, boss, sides.map(() => c.teams[0]!.id), {}), oops(400));
  await assert.rejects(cs.saveBracket(D, c, boss, sides, { '2-0': '25:00' }), oops(400));
  await cs.saveBracket(D, c, boss, [...sides].reverse(), { '2-0': '19:30', '3-0': '00:30' }); c = await at();
  assert.deepEqual(c.rounds[0]!.flatMap((m) => [m.team_a, m.team_b]).filter(Boolean), [...sides].reverse().filter(Boolean));
  assert.deepEqual([c.rounds[1]![0]!.starts_at, c.final!.starts_at], [START + 90 * MIN, START + 390 * MIN]);
  await cs.publishBracket(D, c, boss); assert.equal((await at()).phase, 'bracket');
  await assert.rejects(cs.dropTeam(D, await at(), boss, c.teams[0]!.id), oops(409));
  await assert.rejects(cs.setScore(D, c, boss, c.rounds[0]![1]!, form({ version: 0 })), oops(409), 'стара сторінка без опублікованої сітки');
  await cs.postponeCup(D, await at(), START + 1440 * MIN, 'світло', boss); c = await at();
  assert.deepEqual([c.t.prev_start, c.final!.starts_at], [START, START + 1830 * MIN]);
  await cs.hideBracket(D, c, boss); assert.equal((await at()).phase, 'set');
  await cs.publishBracket(D, await at(), boss);
  assert.equal((await at(START + 1440 * MIN)).phase, 'live', 'починається сам');
  assert.equal((await at()).t.status, 'live'); await assert.rejects(cs.hideBracket(D, await at(), boss), oops(409));
});

test('турнір до переможця: FACEIT, вільний прохід, рахунок клубу', async () => {
  const { at } = await ready(6); let c = await at(START);
  const [, m2, , m4] = c.rounds[0]!;
  await cs.applyFaceit(D, c, feed(6, [game(fid(c, m2!.team_b), fid(c, m2!.team_a)), game(fid(c, m4!.team_a), fid(c, m4!.team_b), { status: 'live', score: null, maps: [], winner: null })]));
  c = await at(START); let m = c.match(m2!.id)!;
  assert.deepEqual([m.score_a, m.score_b, m.winner, m.maps[0]!.a], [7, 13, m.team_b, 7], 'сторони FACEIT навпаки');
  assert.equal(c.next(m)!.team_b, m.team_b); assert.equal(c.match(m4!.id)!.status, 'live');
  await cs.applyFaceit(D, c, feed(6, [game(fid(c, m4!.team_a), fid(c, m4!.team_b), { status: 'await', score: null, maps: [], winner: null }), game(fid(c, m.team_a), fid(c, m.team_b), { status: 'live', score: null, winner: null })]));
  c = await at(START); assert.equal(c.state(c.match(m4!.id)!), 'await'); assert.equal(c.match(m2!.id)!.status, 'done', 'старіша відповідь не відкочує результат');
  assert.equal(await cs.setScore(D, c, boss, c.match(m4!.id)!, form(c.match(m4!.id)!, { kind: 'walkover', loser: m4!.team_a })), 'ok');
  c = await at(START); assert.equal(c.state(c.match(m4!.id)!), 'walkover'); assert.equal(c.log[0]!.match_id, m4!.id);
  await cs.applyFaceit(D, c, feed(6, [game(fid(c, m4!.team_a), fid(c, m4!.team_b))]));
  c = await at(START); assert.equal(c.match(m4!.id)!.winner, m4!.team_b, 'ручний рахунок головніший');
  await cs.applyFaceit(D, c, feed(6, c.rounds[1]!.map((x) => game(fid(c, x.team_a), fid(c, x.team_b), { round: 2 }))));
  c = await at(START); const f = c.final!; assert.ok(f.team_a && f.team_b);
  await assert.rejects(cs.finishCup(D, c, boss), oops(409));
  for (const bad of [{ a: 1, b: 1 }, { a: 13, b: 5 }, { a: 1, b: 0 }, { a: null, b: 2 }, { a: 2, b: 1, why: ' ' }, { a: 2, b: 0, maps: [{ map: 'Nuke', a: 5, b: 13 }] }]) await assert.rejects(cs.setScore(D, c, boss, f, form(f, bad)), oops(400));
  await cs.setScore(D, c, boss, f, form(f, { a: 2, b: 1, maps: [{ map: 'Nuke', a: 13, b: 5 }, { map: 'Mirage', a: 5, b: 13 }, { map: 'Inferno', a: 16, b: 14 }] }));
  await cs.finishCup(D, await at(START), boss); c = await at(START);
  assert.deepEqual([c.phase, c.winner!.id], ['finished', f.team_a]); assert.equal(cs.syncDue(c), false);
  await assert.rejects(cs.setScore(D, c, boss, c.final!, form(c.final!, { a: 0, b: 2 })), oops(409));
});

test('виправлення рахунку: попередження, скидання, стара версія', async () => {
  const { at } = await ready(4); let c = await at(START); const [q1, q2] = c.rounds[0]!;
  for (const q of [q1!, q2!]) { c = await at(START); await cs.setScore(D, c, boss, c.match(q.id)!, form(c.match(q.id)!)); }
  c = await at(START); const old = c; await cs.setScore(D, c, boss, c.final!, form(c.final!, { a: 2, b: 0 }));
  await assert.rejects(cs.setScore(D, old, boss, old.final!, form(old.final!, { a: 0, b: 2 })), oops(409, /conflict/));
  assert.equal((await at(START)).log.length, old.log.length + 1, 'невдала спроба не лишає запису');
  c = await at(START); let m = c.match(q1!.id)!;
  assert.equal(await cs.setScore(D, c, boss, m, form(m, { a: 13, b: 11 })), 'ok', 'переможець той самий');
  c = await at(START); m = c.match(q1!.id)!; assert.equal(c.final!.status, 'done');
  assert.equal(await cs.setScore(D, c, boss, m, form(m, { a: 5, b: 13 })), 'warn'); assert.equal((await at(START)).match(m.id)!.score_a, 13);
  // FACEIT з іншим переможцем теж не скидає фінал сам.
  assert.equal(await cs.setScore(D, c, boss, m, form(m, { a: 5, b: 13, force: true })), 'ok');
  c = await at(START); assert.deepEqual([c.final!.status, c.final!.team_a, c.final!.score_a], ['wait', q1!.team_b, null]);
});

test('пари FACEIT не збігаються з сіткою', async () => {
  const { at } = await ready(4), c = await at(START), [q1, q2] = c.rounds[0]!;
  await cs.applyFaceit(D, c, feed(4, [game(fid(c, q1!.team_a), fid(c, q2!.team_a))]));
  const x = await at(START); assert.equal(x.t.sync_error, 'pairs'); assert.ok(x.allMatches.every((m) => m.status === 'wait'));
  // Поки відповідь ішла, клуб уже змінив матч: увесь пакет матчів відкладено.
  await cs.setScore(D, x, boss, x.match(q1!.id)!, form(x.match(q1!.id)!, { a: 3, b: 13 }));
  assert.equal(await cs.applyFaceit(D, x, feed(4, [game(fid(c, q1!.team_a), fid(c, q1!.team_b)), game(fid(c, q2!.team_a), fid(c, q2!.team_b))])), false);
  assert.equal((await at(START)).match(q1!.id)!.winner, q1!.team_b); assert.equal((await at(START)).match(q2!.id)!.status, 'wait');
});

test('гравці без команди: запис, відповідь, приватність', async () => {
  const { at } = await open(); await cs.applyFaceit(D, await at(), feed(4));
  const s: cs.SeekerForm = { hash: 'h1', user: null, nickname: 'solo', level: 4, role: 'awp', contact: '@solo' };
  await cs.addSeeker(D, await at(), s); await cs.addSeeker(D, await at(), { ...s, nickname: 'solo2' }); await cs.addSeeker(D, await at(), { ...s, hash: 'h2' });
  let c = await at(); assert.equal(c.seekers.length, 2); assert.equal(cs.seekerBy(c, 'h1')!.nickname, 'solo2'); assert.equal(cs.seekerBy(c, 'zzz'), undefined);
  for (const bad of [{ nickname: ' ' }, { contact: '' }, { role: 'x' }, { level: 11 }]) await assert.rejects(cs.addSeeker(D, c, { ...s, ...bad }), oops(400));
  await cs.answerSeeker(D, c, cs.seekerBy(c, 'h2')!.id, 'found', c.teams[0]!.id, 'Пишіть капітану'); c = await at();
  assert.deepEqual([cs.seekerBy(c, 'h2')!.state, cs.seekerBy(c, 'h2')!.team_id], ['found', c.teams[0]!.id]);
  await cs.cancelSeeker(D, c, 'h1'); c = await at(); assert.deepEqual([cs.seekerBy(c, 'h1')!.state, cs.seekerBy(c, 'h1')!.contact], ['gone', '']);
  await cs.answerSeeker(D, c, cs.seekerBy(c, 'h1')!.id, 'wait', null, ''); assert.equal(cs.seekerBy(await at(), 'h1')!.state, 'gone');
  await cancel(D, await at(), 'причина', boss); c = await at(); assert.ok(c.seekers.every((x) => !x.contact));
  assert.equal(await D.prepare("SELECT count(*) AS n FROM seekers WHERE tournament_id = ? AND contact != ''").bind(c.t.id).first('n'), 0);
  await assert.rejects(cs.addSeeker(D, c, s), oops(409));
  const full = await open(), x = await full.at();
  await D.prepare("WITH RECURSIVE k(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM k WHERE i < 200) INSERT INTO seekers (tournament_id, hash, nickname, role, contact, created_at) SELECT ?, 'x' || i, 'x', 'any', 'xxx', 1 FROM k").bind(x.t.id).run();
  await assert.rejects(cs.addSeeker(D, x, s), oops(409)); await cs.addSeeker(D, x, { ...s, hash: 'x5' });
});

test('вхід: Battle.net і FACEIT не забирають чужі профілі', async () => {
  const f = (await upsertFaceit(D, null, 'fa', 'Alice'))!, b = await upsertUser(D, env, 'bb', 'Bob#1');
  assert.equal(await upsertFaceit(D, null, 'fa', 'Alice2'), f); assert.equal((await person(f)).battletag, 'Alice2');
  assert.equal(await upsertFaceit(D, await person(b), 'fa', 'Alice'), null, 'FACEIT уже чужий');
  assert.equal((await person(b)).faceit_id, null);
  assert.equal(await linkBnet(D, env, await person(f), 'bb', 'Bob#1'), null, 'Battle.net уже чужий'); assert.equal((await person(f)).bnet_id, 'faceit:fa');
  assert.equal(await upsertFaceit(D, await person(b), 'fb', 'BobF'), b); assert.equal((await person(b)).battletag, 'Bob#1');
  assert.equal(await linkBnet(D, env, await person(f), 'aa', 'Alice#7'), f);
  assert.deepEqual([(await person(f)).bnet_id, (await person(f)).battletag, (await person(f)).faceit_id], ['aa', 'Alice#7', 'fa']);
  assert.equal(await upsertUser(D, env, 'aa', 'Alice#7'), f); assert.equal(await upsertFaceit(D, null, 'fa', 'Alice'), f);
  const g = (await upsertFaceit(D, null, 'fc', 'Cara'))!, h = await upsertFaceit(D, await person(g), 'fd', 'Dan');
  assert.notEqual(h, g); assert.equal((await person(g)).faceit_id, 'fc');
  assert.equal((await userBySession(D, await openSession(D, g)))!.faceit_name, 'Cara');
});

test('вхід FACEIT: PKCE і профіль', async () => {
  const { verifier, challenge } = await pkce(); assert.ok(verifier.length >= 43 && verifier.length <= 128, 'довжина за RFC 7636'); assert.match(challenge, /^[\w-]{43}$/);
  const u = new URL(faceitUrl(env, 'http://localhost/cb', 'st', challenge)); assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.ok(!u.href.includes('secret'));
  const fake = (profile: unknown) => (async (url: string, init: RequestInit) => {
    if (url.endsWith('/token')) { assert.equal(new Headers(init.headers).get('authorization'), `Basic ${btoa('cid:secret')}`); assert.equal((init.body as URLSearchParams).get('code_verifier'), verifier); return json({ access_token: 'T' }); }
    return json(profile);
  }) as unknown as typeof fetch;
  assert.deepEqual(await faceitProfile(env, 'c', 'r', verifier, fake({ guid: 'g', nickname: 'N' })), { id: 'g', name: 'N' });
  assert.deepEqual(await faceitProfile(env, 'c', 'r', verifier, fake({ sub: 's', nickname: 'N' })), { id: 's', name: 'N' });
  assert.equal(await faceitProfile(env, 'c', 'r', verifier, fake({ nickname: 'N' })), null);
  assert.equal(await faceitProfile(env, 'c', 'r', verifier, (async () => json({}, 400)) as unknown as typeof fetch), null);
});

test('панель «Тест» доводить вигаданий турнір до фіналу', async () => {
  const { at } = await open(), step = async (s: Parameters<typeof demoStep>[2]) => { await demoStep(D, await at(), s); return at(); };
  let c = await step('short'); assert.equal(c.teams.length, 8); assert.equal(c.teams.filter((t) => c.short(t.id)).length, 1);
  c = await step('teams'); assert.ok(c.teams.every((t) => !c.short(t.id))); c = await step('seekers'); assert.equal(c.seekers.length, 3);
  c = await step('bracket'); assert.equal(c.phase, 'bracket'); c = await step('start'); assert.equal(c.phase, 'live'); assert.equal(c.rounds[0]!.filter((m) => m.status === 'live').length, 4);
  c = await step('await'); assert.equal(c.rounds[0]!.filter((m) => m.status === 'await').length, 1);
  for (let i = 0; i < 3; i++) c = await step('play');
  assert.ok(c.winner); assert.equal(c.t.sync_error, ''); assert.equal((await step('stale')).stale, true);
  await assert.rejects(step('play'), oops(409)); await cs.finishCup(D, await at(), boss); assert.equal((await at()).phase, 'finished');
});
