// CS2 у базі. Кожна зміна матчів іде одним UPDATE з перевіркою версій, тож клуб і FACEIT не затирають одне одного.
import { MAX_TEAMS, MIN_TEAMS, ROUND_GAP, buildMatches, change, firstRound, type Row, type Side } from './bracket.ts';
import { Cup, ROLES, ROSTER, type MapScore, type Match, type Member, type Seeker, type Team } from './cup.ts';
import { FaceitError, championshipId, fetchChampionship, type FaceitFail, type Fetcher, type Payload } from './faceit.ts';
import { fromKyiv, kyivParts } from './rules.ts';
import { Oops, nameOf, ready, say, updateFields, type Draft, type Tournament, type User } from './store.ts';

const MIN = 60_000, DAY = 1440 * MIN;

// ---------- читання
export const loadCup = async (db: D1Database, slug: string, now: number) => fill(db, await db.prepare("SELECT * FROM tournaments WHERE slug = ? AND game = 'cs2'").bind(slug).first<Tournament>(), now);
export const loadCupById = async (db: D1Database, id: number, now: number) => fill(db, await db.prepare("SELECT * FROM tournaments WHERE id = ? AND game = 'cs2'").bind(id).first<Tournament>(), now);
async function fill(db: D1Database, t: Tournament | null, now: number): Promise<Cup> {
  if (!t) throw new Oops('Такого турніру немає.', 'There is no such tournament.', 404);
  // Сітку опубліковано й час настав: турнір починається сам, окремий планувальник не потрібен.
  if (t.status === 'open' && t.bracket_at !== null && t.starts_at !== null && t.starts_at <= now) {
    await db.prepare("UPDATE tournaments SET status = 'live' WHERE id = ? AND status = 'open' AND bracket_at IS NOT NULL AND starts_at <= ?").bind(t.id, now).run();
    return loadCupById(db, t.id, now);
  }
  const [a, b, m, s, l] = await db.batch([
    db.prepare('SELECT * FROM teams WHERE tournament_id = ? ORDER BY id').bind(t.id),
    db.prepare('SELECT m.* FROM members m JOIN teams t ON t.id = m.team_id WHERE t.tournament_id = ? ORDER BY m.id').bind(t.id),
    db.prepare('SELECT * FROM matches WHERE tournament_id = ? ORDER BY round, slot').bind(t.id),
    db.prepare('SELECT * FROM seekers WHERE tournament_id = ? ORDER BY created_at, id').bind(t.id),
    db.prepare('SELECT * FROM log WHERE tournament_id = ? ORDER BY id DESC LIMIT 200').bind(t.id),
  ]);
  let seekers = s!.results as Seeker[];
  // Після турніру контакти більше не потрібні.
  if ((t.status === 'finished' || t.status === 'cancelled') && seekers.some((x) => x.contact)) {
    await db.prepare("UPDATE seekers SET contact = '' WHERE tournament_id = ?").bind(t.id).run();
    seekers = seekers.map((x) => ({ ...x, contact: '' }));
  }
  const matches = (m!.results as (Omit<Match, 'maps'> & { maps: string })[]).map((x) => ({ ...x, maps: JSON.parse(x.maps) as MapScore[] }));
  return new Cup(t, a!.results as Team[], b!.results as Member[], matches, seekers, l!.results as Cup['log'], now);
}

// ---------- запис матчів
const COLS = ['best_of', 'team_a', 'team_b', 'starts_at', 'started_at', 'finished_at', 'status', 'score_a', 'score_b', 'maps', 'winner', 'how', 'manual', 'saved_by', 'reason', 'faceit_id', 'faceit_url'] as const;
const flat = (m: Row) => ({ ...m, maps: JSON.stringify(m.maps) });
const pull = (from: string) => COLS.map((k) => `${from} ->> '${k}'`).join(', ');
const ACTIVE = "EXISTS (SELECT 1 FROM tournaments WHERE id = ? AND status IN ('open','live'))";
/** Усі змінені матчі або жодного: якщо хоч одна версія стара, не змінюється нічого. */
function writeMatches(db: D1Database, c: Cup, after: Match[]) {
  const rows = after.filter((m, i) => JSON.stringify(m) !== JSON.stringify(c.allMatches[i]));
  if (!rows.length) return null;
  const data = JSON.stringify(rows.map((m) => ({ ...flat(m), id: m.id, version: m.version })));
  return db.prepare(`UPDATE matches SET (${COLS.join(', ')}) = (SELECT ${pull('j.value')} FROM json_each(?1) j WHERE j.value ->> 'id' = matches.id), version = version + 1
    WHERE id IN (SELECT value ->> 'id' FROM json_each(?1)) AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?3 AND status IN ('open','live'))
      AND ?2 = (SELECT count(*) FROM json_each(?1) j JOIN matches x ON x.id = j.value ->> 'id' AND x.version = j.value ->> 'version')`).bind(data, rows.length, c.t.id);
}
const dropDraft = (db: D1Database, id: number) => db.prepare('DELETE FROM matches WHERE tournament_id = ?1 AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND bracket_at IS NULL)').bind(id);
const insertMatches = (db: D1Database, id: number, rows: Row[]) => db.prepare(`INSERT INTO matches (tournament_id, round, slot, ${COLS.join(', ')}) SELECT ?1, j.value ->> 'round', j.value ->> 'slot', ${pull('j.value')} FROM json_each(?2) j
  WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND bracket_at IS NULL AND status = 'open')`).bind(id, JSON.stringify(rows.map(flat)));

// ---------- налаштування
/** Перевіряє поля CS2 і дістає ID чемпіонату з посилання. */
export function withFaceit(d: Draft): Draft {
  const faceit_id = d.faceit_url ? championshipId(d.faceit_url) : null;
  if (d.faceit_url && !faceit_id) throw new Oops('Це не посилання на чемпіонат FACEIT. Відкрийте чемпіонат на faceit.com і скопіюйте адресу сторінки.', 'This is not a FACEIT championship link. Open the championship on faceit.com and copy the page address.');
  if (d.places !== 8 && d.places !== 16) throw new Oops('У турнірі може бути 8 або 16 команд.', 'A tournament can have 8 or 16 teams.');
  if (d.final_bo !== 1 && d.final_bo !== 3) throw new Oops('Оберіть формат фіналу.', 'Choose the format of the final.');
  return { ...d, game: 'cs2', faceit_id };
}
export async function saveCup(db: D1Database, c: Cup, draft: Draft) {
  const t = c.t, final = c.final, d = withFaceit(draft), v = t.status === 'draft' || t.starts_at === null ? d : { ...d, starts_at: t.starts_at };
  if (t.status === 'finished' || t.status === 'cancelled') throw new Oops('Турнір закрито, його вже не змінити.', 'The tournament is closed and cannot be changed.', 409);
  if (t.status !== 'draft' && !Object.values(ready(v)).every(Boolean)) throw new Oops('В опублікованому турнірі ці поля мають бути заповнені двома мовами.', 'A published tournament needs these fields in both languages.');
  if (t.status !== 'draft' && t.starts_at === null && v.starts_at !== null && v.starts_at <= c.now) throw new Oops('Дата турніру вже минула.', 'The tournament date is in the past.');
  if (v.places < c.teams.length) throw new Oops(`Уже є ${c.teams.length} команд, менше поставити не можна.`, `There are already ${c.teams.length} teams.`);
  const moved = v.faceit_id !== t.faceit_id;
  if (moved && t.bracket_at !== null) throw new Oops('Сітку вже опубліковано, тож посилання на FACEIT не змінити.', 'The bracket is published, so the FACEIT link cannot be changed.', 409);
  if (final && v.final_bo !== final.best_of && final.status !== 'wait') throw new Oops('Фінал уже почався, його формат не змінити.', 'The final has started, its format cannot be changed.', 409);
  await db.batch([
    updateFields(db, t.id, v),
    ...(moved ? [db.prepare("UPDATE tournaments SET sync_try = NULL, sync_at = NULL, sync_error = '' WHERE id = ?").bind(t.id)] : []),
    ...(final && v.final_bo !== final.best_of ? [db.prepare("UPDATE matches SET best_of = ?, version = version + 1 WHERE id = ? AND status = 'wait'").bind(v.final_bo, final.id)] : []),
  ]);
}
export async function postponeCup(db: D1Database, c: Cup, starts: number, reason: string, actor: User) {
  if (c.t.status !== 'open' || c.t.starts_at === null) throw new Oops('Перенести можна лише турнір із датою, який ще не почався.', 'Only a tournament that has a date and has not started can be moved.', 409);
  if (starts <= c.now) throw new Oops('Нова дата вже минула.', 'The new date is in the past.');
  if (!reason) throw new Oops('Напишіть причину, її побачать усі.', 'Write the reason, everyone will see it.');
  await db.batch([
    db.prepare("UPDATE tournaments SET prev_start = starts_at, starts_at = ?, reason = ? WHERE id = ? AND status = 'open'").bind(starts, reason, c.t.id),
    db.prepare('UPDATE matches SET starts_at = starts_at + ?, version = version + 1 WHERE tournament_id = ? AND starts_at IS NOT NULL').bind(starts - c.t.starts_at, c.t.id),
    say(db, c, nameOf(actor.battletag), `Переносить турнір: ${reason}`, `Moves the tournament: ${reason}`),
  ]);
}
export async function finishCup(db: D1Database, c: Cup, actor: User) {
  if (c.t.status !== 'live' || c.final?.status !== 'done') throw new Oops('Фінал ще не зіграно.', 'The final is not finished yet.', 409);
  await db.batch([db.prepare("UPDATE tournaments SET status = 'finished' WHERE id = ? AND status = 'live'").bind(c.t.id), say(db, c, nameOf(actor.battletag), 'Завершує турнір', 'Finishes the tournament')]);
}

// ---------- дані FACEIT
const gap = (c: Cup) => (c.t.status === 'live' ? MIN : 5 * MIN);
const syncs = (c: Cup) => !!c.t.faceit_id && c.t.status !== 'finished' && c.t.status !== 'cancelled';
export const syncDue = (c: Cup) => syncs(c) && (c.t.sync_try === null || c.now - c.t.sync_try >= gap(c) || c.t.sync_try > c.now);
/** Оновлює дані з FACEIT. Нічого не кидає: true, якщо дані оновлено. force: кнопка клубу, не частіше ніж раз на 10 секунд. */
export async function sync(db: D1Database, key: string | undefined, c: Cup, o: { force?: boolean; fetcher?: Fetcher } = {}): Promise<boolean> {
  if (!key || !syncs(c)) return false;
  try {
    // Хто першим записав спробу, той і питає FACEIT; решта відвідувачів просто читає базу.
    const mine = await db.prepare('UPDATE tournaments SET sync_try = ?1 WHERE id = ?2 AND (sync_try IS NULL OR sync_try <= ?3 OR sync_try > ?1)').bind(c.now, c.t.id, c.now - (o.force ? 10_000 : gap(c))).run();
    if (!mine.meta.changes) return false;
    const data = await fetchChampionship(key, c.t.faceit_id!, o.fetcher), fresh = await loadCupById(db, c.t.id, c.now);
    return fresh.t.faceit_id === c.t.faceit_id && (await applyFaceit(db, fresh, data));
  } catch (e) {
    if (!(e instanceof FaceitError)) console.error(e);
    await db.prepare('UPDATE tournaments SET sync_error = ? WHERE id = ?').bind(e instanceof FaceitError ? e.code : 'down', c.t.id).run().catch(() => {});
    return false;
  }
}
const RANK = { wait: 0, live: 1, await: 2, done: 3 };
/** Кладе відповідь FACEIT у базу. false: поки ми думали, матчі змінив клуб, спробуємо наступного разу. */
export async function applyFaceit(db: D1Database, c: Cup, data: Payload): Promise<boolean> {
  if (!syncs(c)) return false;
  const made = c.allMatches.length > 0, mine = new Map(c.allTeams.filter((t) => t.faceit_id).map((t) => [t.faceit_id!, t]));
  // Після появи сітки список команд не змінюється, лише назви й склади. Команду, яку зняв клуб (out), FACEIT не повертає.
  const teams = data.teams.filter((t) => !made || mine.has(t.id)), sig = (x: { faceit_id: string | null; nickname: string; level: number | null; captain: number; sub: number }[]) => JSON.stringify(x.map((m) => [m.faceit_id, m.nickname, m.level, m.captain, m.sub]).sort());
  const rosters = teams.filter((t) => t.players.length && sig(t.players.map((p) => ({ ...p, faceit_id: p.id }))) !== sig(mine.has(t.id) ? c.members(mine.get(t.id)!.id) : []));
  const ids = JSON.stringify(teams.map((t) => t.id)), R = JSON.stringify(rosters);
  const list = [
    db.prepare(`INSERT INTO teams (tournament_id, faceit_id, faceit_url, name, created_at) SELECT ?1, j.value ->> 'id', j.value ->> 'url', j.value ->> 'name', ?3 FROM json_each(?2) j WHERE true
      ON CONFLICT (tournament_id, faceit_id) DO UPDATE SET name = excluded.name, faceit_url = excluded.faceit_url`).bind(c.t.id, JSON.stringify(teams.map(({ id, url, name }) => ({ id, url, name }))), c.now),
    // Порожня відповідь радше означає збій, ніж те, що пішли всі.
    ...(!made && teams.length ? [db.prepare("DELETE FROM teams WHERE tournament_id = ?1 AND faceit_id IS NOT NULL AND state = 'in' AND faceit_id NOT IN (SELECT value FROM json_each(?2)) AND NOT EXISTS (SELECT 1 FROM matches WHERE tournament_id = ?1)").bind(c.t.id, ids)] : []),
    ...(rosters.length ? [
      db.prepare("DELETE FROM members WHERE team_id IN (SELECT t.id FROM teams t JOIN json_each(?2) j ON j.value ->> 'id' = t.faceit_id WHERE t.tournament_id = ?1)").bind(c.t.id, R),
      db.prepare(`INSERT INTO members (team_id, faceit_id, nickname, level, captain, sub) SELECT t.id, p.value ->> 'id', p.value ->> 'nickname', p.value ->> 'level', p.value ->> 'captain', p.value ->> 'sub'
        FROM json_each(?2) j JOIN teams t ON t.tournament_id = ?1 AND t.faceit_id = j.value ->> 'id' JOIN json_each(j.value, '$.players') p`).bind(c.t.id, R),
    ] : []),
  ];
  let all = c.allMatches, odd = false;
  const id = (x: string | null) => (x ? mine.get(x)?.id : undefined);
  if (made) for (const f of [...data.matches].sort((x, y) => x.round - y.round)) {
    const a = id(f.a), b = id(f.b);
    if (!a || !b || f.status === 'off') continue;
    // Двоє зустрічаються в сітці на вибування лише раз, тому пари досить і номер раунду FACEIT не потрібен.
    const m = all.find((x) => (x.team_a === a && x.team_b === b) || (x.team_a === b && x.team_b === a));
    if (!m) { odd ||= all.some((x) => x.status !== 'done' && x.team_a !== null && x.team_b !== null && [x.team_a, x.team_b].some((t) => t === a || t === b)); continue; }
    const turn = m.team_a !== a, link = { faceit_id: f.id, faceit_url: f.url || m.faceit_url };
    if (m.manual) { all = all.map((x) => (x === m ? { ...m, ...link } : x)); continue; }
    const next: Match = { ...m, ...link, best_of: f.best_of, starts_at: f.starts_at ?? m.starts_at };
    if (RANK[f.status] >= RANK[m.status]) {
      Object.assign(next, { status: f.status, started_at: f.started_at ?? m.started_at, finished_at: f.finished_at, maps: turn ? f.maps.map((x) => ({ map: x.map, a: x.b, b: x.a })) : f.maps, score_a: f.score?.[turn ? 1 : 0] ?? null, score_b: f.score?.[turn ? 0 : 1] ?? null, winner: id(f.winner) ?? null });
      if (f.status === 'done' && !next.winner) next.status = 'await';
    }
    const r = change(all, next);
    // Новий переможець скинув би вже зіграні матчі: таке вирішує лише клуб.
    if (r.lost.length) odd = true; else all = r.after;
  }
  const write = writeMatches(db, c, all), res = await db.batch(write ? [...list, write] : list);
  if (write && !res.at(-1)!.meta.changes) return false;
  await db.prepare('UPDATE tournaments SET sync_at = ?, sync_error = ? WHERE id = ?').bind(c.now, odd ? 'pairs' : '', c.t.id).run();
  return true;
}

// ---------- команди
const beforeBracket = (c: Cup) => { if ((c.t.status !== 'open' && c.t.status !== 'draft') || c.t.bracket_at !== null) throw new Oops('Сітку вже опубліковано, список команд не змінити.', 'The bracket is published, the list of teams cannot be changed.', 409); };
const enough = (c: Cup) => { const n = c.teams.length; if (n < MIN_TEAMS || n > MAX_TEAMS) throw new Oops(`Зараз команд: ${n}. Для сітки потрібно від ${MIN_TEAMS} до ${MAX_TEAMS}.`, `Teams now: ${n}. A bracket needs ${MIN_TEAMS} to ${MAX_TEAMS}.`, 409); };
export async function closeTeams(db: D1Database, c: Cup, actor: User) {
  beforeBracket(c); enough(c);
  if (c.t.status !== 'open') throw new Oops('Спершу опублікуйте турнір.', 'Publish the tournament first.', 409);
  await db.batch([db.prepare("UPDATE tournaments SET settled_at = coalesce(settled_at, ?) WHERE id = ? AND status = 'open'").bind(c.now, c.t.id), say(db, c, nameOf(actor.battletag), 'Закриває набір команд', 'Closes team registration')]);
}
/** Знову відкриває набір. Чернетка сітки більше не дійсна. */
export async function openTeams(db: D1Database, c: Cup, actor: User) {
  beforeBracket(c);
  await db.batch([dropDraft(db, c.t.id), db.prepare('UPDATE tournaments SET settled_at = NULL WHERE id = ? AND bracket_at IS NULL').bind(c.t.id), say(db, c, nameOf(actor.battletag), 'Знову відкриває набір команд', 'Opens team registration again')]);
}
const ours = (c: Cup, id: number) => { const t = c.team(id); if (!t) throw new Oops('Такої команди немає.', 'There is no such team.', 404); return t; };
const levelOk = (n: number | null) => n === null || (Number.isInteger(n) && n >= 1 && n <= 10);
export type TeamForm = { id: number | null; name: string; players: { nickname: string; level: number | null; captain: boolean; sub: boolean }[] };
export async function saveTeam(db: D1Database, c: Cup, actor: User, form: TeamForm): Promise<number> {
  const old = form.id === null ? null : ours(c, form.id), name = form.name.trim(), ps = form.players.map((p) => ({ ...p, nickname: p.nickname.trim() })).filter((p) => p.nickname);
  if (old?.faceit_id) throw new Oops('Склад цієї команди приходить із FACEIT, змініть його там.', 'This team comes from FACEIT, change it there.', 409);
  if (!old) { beforeBracket(c); if (!c.free) throw new Oops('Усі місця для команд зайнято.', 'All team places are taken.', 409); }
  else if (c.t.status === 'finished' || c.t.status === 'cancelled') throw new Oops('Турнір закрито, його вже не змінити.', 'The tournament is closed and cannot be changed.', 409);
  if (!name || name.length > 60) throw new Oops('Дайте команді назву до 60 символів.', 'Give the team a name of up to 60 characters.');
  if (!ps.length || ps.some((p) => p.nickname.length > 40)) throw new Oops('Впишіть ніки гравців, кожен до 40 символів.', 'Enter the player nicknames, up to 40 characters each.');
  if (ps.filter((p) => !p.sub).length > ROSTER || ps.length > ROSTER + 5) throw new Oops('В основі п’ятеро гравців, решту позначте запасними.', 'The line-up has five players, mark the others as substitutes.');
  if (new Set(ps.map((p) => p.nickname.toLowerCase())).size !== ps.length) throw new Oops('Один нік вписано двічі.', 'A nickname is entered twice.');
  if (!ps.every((p) => levelOk(p.level))) throw new Oops('Рівень FACEIT буває від 1 до 10.', 'FACEIT levels go from 1 to 10.');
  const cap = Math.max(0, ps.findIndex((p) => p.captain)), data = JSON.stringify(ps.map((p, i) => ({ ...p, captain: +(i === cap), sub: +p.sub })));
  const id = old?.id ?? (await db.prepare(`INSERT INTO teams (tournament_id, name, created_at) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM teams WHERE tournament_id = ?1 AND state = 'in') < (SELECT places FROM tournaments WHERE id = ?1) RETURNING id`).bind(c.t.id, name, c.now).first<{ id: number }>())?.id;
  if (!id) throw new Oops('Усі місця для команд зайнято.', 'All team places are taken.', 409);
  await db.batch([
    db.prepare('UPDATE teams SET name = ? WHERE id = ?').bind(name, id),
    db.prepare('DELETE FROM members WHERE team_id = ?').bind(id),
    db.prepare("INSERT INTO members (team_id, nickname, level, captain, sub) SELECT ?1, j.value ->> 'nickname', j.value ->> 'level', j.value ->> 'captain', j.value ->> 'sub' FROM json_each(?2) j").bind(id, data),
    ...(old ? [] : [dropDraft(db, c.t.id)]),
    say(db, c, nameOf(actor.battletag), `${old ? 'Змінює' : 'Додає'} команду ${name}`, `${old ? 'Changes' : 'Adds'} the team ${name}`),
  ]);
  return id;
}
const setTeam = async (db: D1Database, c: Cup, actor: User, id: number, state: Team['state']) => {
  beforeBracket(c);
  const t = ours(c, id);
  if (t.state === state) return;
  if (state === 'in' && !c.free) throw new Oops('Усі місця для команд зайнято.', 'All team places are taken.', 409);
  await db.batch([db.prepare('UPDATE teams SET state = ? WHERE id = ?').bind(state, id), dropDraft(db, c.t.id), say(db, c, nameOf(actor.battletag), `${state === 'in' ? 'Повертає' : 'Знімає'} команду ${t.name}`, `${state === 'in' ? 'Returns' : 'Removes'} the team ${t.name}`)]);
};
export const dropTeam = (db: D1Database, c: Cup, actor: User, id: number) => setTeam(db, c, actor, id, 'out');
export const backTeam = (db: D1Database, c: Cup, actor: User, id: number) => setTeam(db, c, actor, id, 'in');

// ---------- сітка
const FAIL: Record<FaceitFail, [string, string]> = {
  key: ['FACEIT не прийняв ключ сайту. Складіть пари жеребом.', 'FACEIT did not accept the site key. Draw the pairs here.'], missing: ['На FACEIT немає такого чемпіонату. Перевірте посилання.', 'FACEIT has no such championship. Check the link.'],
  busy: ['FACEIT просить зачекати. Спробуйте за хвилину.', 'FACEIT asks to wait. Try again in a minute.'], down: ['FACEIT зараз не відповідає. Спробуйте за хвилину.', 'FACEIT is not responding. Try again in a minute.'],
};
/** Чернетка сітки: пари з FACEIT (потрібен key) або жеребом. Набір команд при цьому закривається. */
export async function makeBracket(db: D1Database, c: Cup, actor: User, from: 'faceit' | 'random', o: { key?: string; fetcher?: Fetcher; random?: () => number } = {}) {
  beforeBracket(c);
  if (c.t.status !== 'open') throw new Oops('Спершу опублікуйте турнір.', 'Publish the tournament first.', 409);
  enough(c);
  if (from === 'random') return replaceBracket(db, c, actor, firstRound(c.teams.map((t) => t.id), o.random ?? Math.random));
  if (!o.key || !c.t.faceit_id) throw new Oops('Сайт ще не під’єднано до FACEIT. Складіть пари жеребом.', 'The site is not connected to FACEIT yet. Draw the pairs here.', 409);
  const data = await fetchChampionship(o.key, c.t.faceit_id, o.fetcher).catch((e: unknown) => { throw e instanceof FaceitError ? new Oops(...FAIL[e.code], 409) : e; });
  await replaceBracket(db, c, actor, faceitSides(c, data));
}
// shortcut: порядок пар береться з відповіді FACEIT, документація його не описує; клуб перевіряє сітку перед публікацією.
function faceitSides(c: Cup, data: Payload): Side[] {
  const id = (x: string | null) => c.teams.find((t) => t.faceit_id && t.faceit_id === x)?.id, live = data.matches.filter((m) => m.status !== 'off'), first = Math.min(...live.map((m) => m.round));
  const pairs = live.filter((m) => m.round === first).map((m) => [id(m.a), id(m.b)] as const).filter((x): x is readonly [number, number] => !!x[0] && !!x[1]);
  const used = new Set(pairs.flat()), alone = c.teams.filter((t) => !used.has(t.id)), n = pairs.length + alone.length;
  if (!pairs.length || used.size !== pairs.length * 2 || Math.log2(n) % 1) throw new Oops('На FACEIT ще немає повної сітки для цих команд. Складіть пари тут.', 'FACEIT has no complete bracket for these teams yet. Make the pairs here.', 409);
  return [...pairs.flat(), ...alone.flatMap((t) => [t.id, null])];
}
async function replaceBracket(db: D1Database, c: Cup, actor: User, sides: Side[], times?: Map<string, number | null>) {
  const rows = buildMatches(sides, c.t.final_bo, c.t.starts_at).map((m) => { const k = `${m.round}-${m.slot}`; return times?.has(k) && m.how !== 'bye' ? { ...m, starts_at: times.get(k)! } : m; });
  await db.batch([
    dropDraft(db, c.t.id), insertMatches(db, c.t.id, rows),
    db.prepare("UPDATE tournaments SET settled_at = coalesce(settled_at, ?) WHERE id = ? AND status = 'open'").bind(c.now, c.t.id),
    say(db, c, nameOf(actor.battletag), 'Складає сітку', 'Makes the bracket'),
  ]);
}
/** ГГ:ХХ за Києвом у день турніру; якщо це задовго до початку, то вже після півночі. */
export function matchTime(start: number, hhmm: string): number | null {
  const ms = fromKyiv(kyivParts(start).date, hhmm);
  return ms !== null && ms < start - 6 * 60 * MIN ? fromKyiv(kyivParts(start + DAY).date, hhmm) : ms;
}
/** Пари можна міняти до публікації, час матчу доти, доки він не почався. times: { '1-0': '18:00' }, ключ: раунд і слот. */
export async function saveBracket(db: D1Database, c: Cup, actor: User, sides: Side[], times: Record<string, string>) {
  if (!c.allMatches.length || (c.t.status !== 'open' && c.t.status !== 'live')) throw new Oops('Сітки ще немає.', 'There is no bracket yet.', 409);
  const at = new Map<string, number | null>(c.allMatches.map((m) => [`${m.round}-${m.slot}`, m.starts_at]));
  for (const [k, x] of Object.entries(times)) {
    if (!at.has(k) || !x) continue;
    const ms = c.t.starts_at === null ? null : matchTime(c.t.starts_at, x);
    if (ms === null) throw new Oops('Перевірте час матчів. Спершу турніру потрібна дата.', 'Check the match times. The tournament needs a date first.');
    at.set(k, ms);
  }
  if (c.t.bracket_at !== null) {
    const w = writeMatches(db, c, c.allMatches.map((m) => (m.status === 'wait' ? { ...m, starts_at: at.get(`${m.round}-${m.slot}`)! } : m)));
    if (w && !(await w.run()).meta.changes) throw new Oops('Матчі щойно змінилися. Перевірте час і збережіть ще раз.', 'The matches have just changed. Check the times and save again.', 409);
    return;
  }
  const ids = sides.filter((x) => x !== null), all = c.teams.map((t) => t.id);
  if (ids.length !== all.length || new Set(ids).size !== ids.length || !ids.every((x) => all.includes(x))) throw new Oops('Кожна команда має стояти в сітці рівно один раз.', 'Every team must be in the bracket exactly once.');
  if (sides.length !== c.rounds[0]!.length * 2 || sides.some((x, i) => i % 2 === 0 && x === null && sides[i + 1] === null)) throw new Oops('У кожній парі має бути хоча б одна команда.', 'Every pair needs at least one team.');
  await replaceBracket(db, c, actor, sides, at);
}
export async function publishBracket(db: D1Database, c: Cup, actor: User) {
  beforeBracket(c);
  if (!c.allMatches.length) throw new Oops('Спершу складіть сітку.', 'Make the bracket first.', 409);
  if (c.t.status !== 'open' || c.t.starts_at === null) throw new Oops('Спершу опублікуйте турнір і призначте дату.', 'Publish the tournament and set a date first.', 409);
  const inside = new Set(c.rounds[0]!.flatMap((m) => [m.team_a, m.team_b]).filter((x) => x !== null));
  if (inside.size !== c.teams.length || !c.teams.every((t) => inside.has(t.id))) throw new Oops('Список команд змінився. Складіть сітку ще раз.', 'The list of teams has changed. Make the bracket again.', 409);
  await db.batch([
    db.prepare('UPDATE tournaments SET bracket_at = ?1, settled_at = coalesce(settled_at, ?1) WHERE id = ?2 AND status = \'open\' AND EXISTS (SELECT 1 FROM matches WHERE tournament_id = ?2)').bind(c.now, c.t.id),
    // Якщо дату призначили вже після чернетки, матчам бракує часу.
    db.prepare("UPDATE matches SET starts_at = ?1 + (round - 1) * ?2, version = version + 1 WHERE tournament_id = ?3 AND starts_at IS NULL AND how != 'bye'").bind(c.t.starts_at, ROUND_GAP, c.t.id),
    say(db, c, nameOf(actor.battletag), 'Публікує сітку', 'Publishes the bracket'),
  ]);
}
/** Повертає сітку в чернетку, доки жоден матч не почався. */
export async function hideBracket(db: D1Database, c: Cup, actor: User) {
  const r = c.t.status === 'open' ? await db.prepare("UPDATE tournaments SET bracket_at = NULL WHERE id = ?1 AND status = 'open' AND NOT EXISTS (SELECT 1 FROM matches WHERE tournament_id = ?1 AND status != 'wait' AND how != 'bye')").bind(c.t.id).run() : null;
  if (!r?.meta.changes) throw new Oops('Матчі вже почалися, сітку не сховати.', 'Matches have started, the bracket cannot be hidden.', 409);
  await say(db, c, nameOf(actor.battletag), 'Ховає сітку', 'Hides the bracket').run();
}

// ---------- рахунок
/** score: рахунок; walkover: команда loser не з'явилася; live: матч почався (або рахунок внесли помилково). */
export type ScoreForm = { version: number; kind: 'score' | 'walkover' | 'live'; a: number | null; b: number | null; maps: MapScore[]; loser: number | null; why: string; force: boolean };
const goals = (n: number | null): n is number => n !== null && Number.isInteger(n) && n >= 0 && n <= 99;
/** warn: зміниться пара в матчі, який уже почався або зіграний; повторіть із force, і той матч почнеться спочатку. */
export async function setScore(db: D1Database, c: Cup, actor: User, m: Match, s: ScoreForm): Promise<'ok' | 'warn'> {
  if ((c.t.status !== 'live' && c.t.status !== 'open') || c.t.bracket_at === null) throw new Oops('Рахунок можна змінити, лише коли сітку опубліковано, а турнір не завершено.', 'A score can be changed only while the bracket is published and the tournament is not finished.', 409);
  if (s.version !== m.version) throw new Oops('conflict', 'conflict', 409);
  if (m.team_a === null || m.team_b === null || m.how === 'bye') throw new Oops('У цьому матчі ще немає двох команд.', 'This match does not have two teams yet.', 409);
  const why = s.why.trim().slice(0, 200), who = nameOf(actor.battletag);
  if (!why && (s.kind !== 'live' || m.status === 'done')) throw new Oops('Напишіть причину, її побачать усі.', 'Write the reason, everyone will see it.');
  let next: Match, ua: string, en: string;
  if (s.kind === 'live') {
    next = { ...m, status: 'live', started_at: m.started_at ?? c.now, finished_at: null, score_a: null, score_b: null, maps: [], winner: null, how: '', manual: 0, saved_by: '', reason: '' };
    ua = 'Матч триває'; en = 'The match is on';
  } else if (s.kind === 'walkover') {
    if (s.loser !== m.team_a && s.loser !== m.team_b) throw new Oops('Оберіть команду, яка не грала.', 'Choose the team that did not play.');
    next = { ...m, status: 'done', finished_at: c.now, score_a: null, score_b: null, maps: [], winner: s.loser === m.team_a ? m.team_b : m.team_a, how: 'walkover', manual: 1, saved_by: who, reason: why };
    ua = `Технічна поразка: ${c.team(s.loser)!.name}`; en = `Walkover loss: ${c.team(s.loser)!.name}`;
  } else {
    const { a, b } = s, maps = s.maps.map((x) => ({ map: x.map.trim().slice(0, 30), a: x.a, b: x.b })), need = (m.best_of + 1) / 2;
    if (!goals(a) || !goals(b) || a === b) throw new Oops('Перевірте рахунок: нічиєї не буває.', 'Check the score: there are no draws.');
    if (m.best_of > 1 && (Math.max(a, b) !== need || Math.min(a, b) >= need)) throw new Oops(`Матч грають до ${need} виграних карт.`, `The match is played to ${need} won maps.`);
    if (maps.some((x) => !goals(x.a) || !goals(x.b) || x.a === x.b)) throw new Oops('Перевірте рахунок на картах: нічиєї не буває.', 'Check the map scores: there are no draws.');
    if (maps.length && (m.best_of === 1 ? maps.length > 1 || maps[0]!.a !== a || maps[0]!.b !== b : maps.filter((x) => x.a > x.b).length !== a || maps.filter((x) => x.b > x.a).length !== b)) throw new Oops('Рахунок на картах не збігається із загальним.', 'The map scores do not match the total.');
    next = { ...m, status: 'done', finished_at: m.finished_at ?? c.now, score_a: a, score_b: b, maps, winner: a > b ? m.team_a : m.team_b, how: '', manual: 1, saved_by: who, reason: why };
    ua = `${m.status === 'done' ? 'Виправляє' : 'Вносить'} рахунок ${a}:${b}`; en = `${m.status === 'done' ? 'Corrects' : 'Enters'} the score ${a}:${b}`;
  }
  const { after, lost } = change(c.allMatches, next);
  if (lost.length && !s.force) return 'warn';
  const tail = why ? `. ${why}` : '', write = writeMatches(db, c, after);
  if (!write) return 'ok';
  const r = await db.batch([
    db.prepare(`INSERT INTO log (tournament_id, match_id, actor, what_ua, what_en, at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM matches WHERE id = ? AND version = ?) AND ${ACTIVE}`).bind(c.t.id, m.id, who, ua + tail, en + tail, c.now, m.id, m.version, c.t.id),
    write,
  ]);
  if (!r[1]!.meta.changes) {
    // Основний матч міг бути свіжим, а сусідній ні: тоді запис в історії зайвий.
    if (r[0]!.meta.changes) await db.prepare('DELETE FROM log WHERE id = ?').bind(r[0]!.meta.last_row_id).run();
    throw new Oops('conflict', 'conflict', 409);
  }
  return 'ok';
}

// ---------- гравці без команди
export type SeekerForm = { hash: string; user: User | null; nickname: string; level: number | null; role: string; contact: string };
const canSeek = (c: Cup) => ['soon', 'join', 'full'].includes(c.phase);
export async function addSeeker(db: D1Database, c: Cup, s: SeekerForm) {
  const nickname = s.nickname.trim(), contact = s.contact.trim();
  if (!canSeek(c)) throw new Oops('Запис для гравців без команди вже закрито.', 'Sign-up for players without a team is closed.', 409);
  if (!nickname || nickname.length > 40) throw new Oops('Впишіть свій нік, до 40 символів.', 'Enter your nickname, up to 40 characters.');
  if (contact.length < 3 || contact.length > 120) throw new Oops('Впишіть контакт, за яким клуб вас знайде.', 'Enter a contact so the club can reach you.');
  if (!levelOk(s.level)) throw new Oops('Рівень FACEIT буває від 1 до 10.', 'FACEIT levels go from 1 to 10.');
  if (!ROLES.some((r) => r === s.role)) throw new Oops('Оберіть роль.', 'Choose a role.');
  // shortcut: 200 записів на турнір замість захисту від спаму, додати перевірку, якщо почнуть засмічувати.
  const r = await db.prepare(`INSERT INTO seekers (tournament_id, hash, user_id, nickname, level, role, contact, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
      WHERE (SELECT count(*) FROM seekers WHERE tournament_id = ?1) < 200 OR EXISTS (SELECT 1 FROM seekers WHERE tournament_id = ?1 AND hash = ?2)
    ON CONFLICT (tournament_id, hash) DO UPDATE SET user_id = excluded.user_id, nickname = excluded.nickname, level = excluded.level, role = excluded.role, contact = excluded.contact, created_at = excluded.created_at, state = 'wait', team_id = NULL, note = ''`)
    .bind(c.t.id, s.hash, s.user?.id ?? null, nickname, s.level, s.role, contact, c.now).run();
  if (!r.meta.changes) throw new Oops('Записів уже забагато. Напишіть клубу.', 'There are too many sign-ups. Please contact the club.', 409);
}
export const seekerBy = (c: Cup, hash: string | undefined) => (hash ? c.seekers.find((s) => s.hash === hash) : undefined);
export const cancelSeeker = (db: D1Database, c: Cup, hash: string) => db.prepare("UPDATE seekers SET state = 'gone', contact = '', note = '', team_id = NULL WHERE tournament_id = ? AND hash = ?").bind(c.t.id, hash).run();
export async function answerSeeker(db: D1Database, c: Cup, id: number, state: Seeker['state'], team: number | null, note: string) {
  if (!c.seekers.some((s) => s.id === id)) throw new Oops('Такого запису немає.', 'There is no such sign-up.', 404);
  if (state === 'found' && team !== null && ours(c, team).state !== 'in') throw new Oops('Ця команда вже не в турнірі.', 'This team is no longer in the tournament.', 409);
  // Хто скасував запис, того клуб не повертає: контакту вже немає.
  await db.prepare("UPDATE seekers SET state = ?1, team_id = ?2, note = ?3, contact = iif(?1 = 'gone', '', contact) WHERE id = ?4 AND state != 'gone'").bind(state, state === 'found' ? team : null, state === 'wait' ? '' : note.trim().slice(0, 300), id).run();
}
