// Уся робота з базою. Сторінки отримують готовий об'єкт Full і самі нічого не змінюють.
import { MIN_PLAYERS, gamesIn, phase, placesFrom, rank, split, type Group, type Phase, type Stage, type Standing, type Status } from './rules.ts';

export type User = { id: number; bnet_id: string; battletag: string; email: string; rotaract: string; is_admin: number; faceit_id: string | null; faceit_name: string };
export type Tournament = {
  id: number; slug: string; title: string; title_en: string; status: Status; starts_at: number | null; places: number; reserves: number;
  rules_ua: string; rules_en: string; prizes_ua: string; prizes_en: string; donate_url: string; reason: string;
  prev_start: number | null; confirm_by: number | null; settled_at: number | null; final_judge: number | null; created_at: number;
  game: 'hs' | 'cs2'; faceit_url: string; faceit_id: string | null; final_bo: number; bracket_at: number | null; sync_try: number | null; sync_at: number | null; sync_error: string;
};
export type EntryState = 'in' | 'reserve' | 'rejected' | 'withdrawn' | 'replaced';
export type Entry = {
  id: number; tournament_id: number; user_id: number; state: EntryState; queued_at: number; checked_at: number | null; confirmed_at: number | null;
  promoted_at: number | null; reject_reason: string; judge: Group | null; judge_at: number | null; ack_judge: number | null; grp: Group | null; finalist: number;
  battletag: string; email: string; name: string;
};
export type Game = {
  id: number; stage: Stage; no: number; status: 'wait' | 'lobby' | 'playing' | 'saved'; lobby_at: number | null; started_at: number | null;
  saved_at: number | null; saved_by: string; saved_admin: number; version: number; shot: number;
};
export type SeatRow = { game_id: number; entry_id: number; here: number; absent: number; help_at: number | null; place: number | null; place_to: number | null; points: number | null };
export type Dispute = { id: number; game_id: number; entry_id: number; claimed: number; note: string; state: 'open' | 'fixed' | 'kept'; created_at: number; answer: string };
export type LogRow = { game_id: number | null; actor: string; what_ua: string; what_en: string; at: number };

/** Помилка, яку бачить людина. */
export class Oops extends Error {
  ua: string; en: string; status: 400 | 403 | 404 | 409;
  constructor(ua: string, en: string, status: 400 | 403 | 404 | 409 = 400) { super(en); this.ua = ua; this.en = en; this.status = status; }
}
export const nameOf = (tag: string) => tag.split('#')[0]!;

export class Full {
  t: Tournament; entries: Entry[]; games: Game[]; seats: SeatRow[]; disputes: Dispute[]; log: LogRow[]; now: number; phase: Phase;
  constructor(t: Tournament, entries: Entry[], games: Game[], seats: SeatRow[], disputes: Dispute[], log: LogRow[], now: number) {
    this.t = t; this.entries = entries; this.games = games; this.seats = seats; this.disputes = disputes; this.log = log; this.now = now;
    this.phase = phase(t, now);
  }
  get in() { return this.entries.filter((e) => e.state === 'in'); }
  get queue() { return this.entries.filter((e) => e.state === 'reserve').sort((a, b) => a.queued_at - b.queued_at || a.id - b.id); }
  get free() { return Math.max(0, this.t.places - this.in.length); }
  get postponed() { return this.t.status === 'open' && this.t.confirm_by !== null; }
  get stages(): Group[] { return this.in.some((e) => e.grp === 'A') ? ['A', 'B'] : this.in.some((e) => e.grp === 'S') ? ['S'] : []; }
  entry(id: number) { return this.entries.find((e) => e.id === id); }
  of(user: User | null) { return user ? this.entries.find((e) => e.user_id === user.id) : undefined; }
  members(stage: Stage) { return stage === 'F' ? this.in.filter((e) => e.finalist) : this.in.filter((e) => e.grp === stage); }
  judge(stage: Stage) { return stage === 'F' ? this.in.find((e) => e.id === this.t.final_judge) : this.in.find((e) => e.judge === stage); }
  stageGames(stage: Stage) { return this.games.filter((g) => g.stage === stage).sort((a, b) => a.no - b.no); }
  /** Гра, яка зараз іде або на черзі. */
  current(stage: Stage) { return this.stageGames(stage).find((g) => g.status !== 'saved'); }
  done(stage: Stage) { const g = this.stageGames(stage); return g.length > 0 && g.every((x) => x.status === 'saved'); }
  seat(game: number, entry: number) { return this.seats.find((s) => s.game_id === game && s.entry_id === entry); }
  openDisputes() { return this.disputes.filter((d) => d.state === 'open'); }
  standings(stage: Stage): Standing[] {
    const gs = this.stageGames(stage), ids = this.members(stage).map((e) => e.id);
    const played = gs.filter((g) => g.status === 'saved').flatMap((g) => this.seats.filter((s) => s.game_id === g.id).map((s) => ({ entry: s.entry_id, no: g.no, place: s.place, points: s.points, absent: s.absent })));
    return rank(ids, played, gamesIn(stage));
  }
  /** Фінал, якщо гравець у ньому, інакше його група. */
  stageOf(e: Entry): Stage | null { return e.finalist && this.stageGames('F').length ? 'F' : e.grp; }
  editable(g: Game) {
    if (this.t.status !== 'live' || g.status === 'wait' || g.status === 'lobby') return false;
    if (g.stage !== 'F' && this.stageGames('F').length) return false;
    const next = this.stageGames(g.stage).find((x) => x.no === g.no + 1);
    return !next || next.status === 'wait' || next.status === 'lobby';
  }
}

const ENTRY = 'SELECT e.*, u.battletag, u.email FROM entries e JOIN users u ON u.id = e.user_id';
export async function load(db: D1Database, slug: string, now: number): Promise<Full> {
  const t = await db.prepare("SELECT * FROM tournaments WHERE slug = ? AND game = 'hs'").bind(slug).first<Tournament>();
  if (!t) throw new Oops('Такого турніру немає.', 'There is no such tournament.', 404);
  if (await settle(db, t, now)) return load(db, slug, now);
  return fill(db, t, now);
}
async function fill(db: D1Database, t: Tournament, now: number) {
  const [e, g, s, d, l] = await db.batch([
    db.prepare(`${ENTRY} WHERE e.tournament_id = ? ORDER BY e.id`).bind(t.id),
    db.prepare('SELECT g.*, s.game_id IS NOT NULL AS shot FROM games g LEFT JOIN shots s ON s.game_id = g.id WHERE g.tournament_id = ? ORDER BY g.id').bind(t.id),
    db.prepare('SELECT s.* FROM seats s JOIN games g ON g.id = s.game_id WHERE g.tournament_id = ?').bind(t.id),
    db.prepare('SELECT d.* FROM disputes d JOIN games g ON g.id = d.game_id WHERE g.tournament_id = ? ORDER BY d.id').bind(t.id),
    db.prepare('SELECT * FROM log WHERE tournament_id = ? ORDER BY id DESC LIMIT 200').bind(t.id),
  ]);
  const entries = (e!.results as Entry[]).map((x) => ({ ...x, name: nameOf(x.battletag) }));
  return new Full(t, entries, g!.results as Game[], s!.results as SeatRow[], d!.results as Dispute[], l!.results as LogRow[], now);
}

/**
 * Те, що має статися за годинником, робимо під час першого ж запиту після потрібного часу,
 * тому платформі не потрібен окремий планувальник. Повертає true, якщо щось змінилося.
 */
async function settle(db: D1Database, t: Tournament, now: number): Promise<boolean> {
  if (t.status !== 'open') return false;
  if (t.confirm_by !== null && now >= t.confirm_by) {
    // Нову дату не підтвердили: місце звільняється.
    const r = await db.batch([
      db.prepare("UPDATE entries SET state = 'replaced' WHERE tournament_id = ?1 AND state = 'in' AND confirmed_at IS NULL AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND confirm_by = ?2)").bind(t.id, t.confirm_by),
      promote(db, t.id, now),
      db.prepare('UPDATE tournaments SET confirm_by = NULL WHERE id = ? AND confirm_by = ?').bind(t.id, t.confirm_by),
    ]);
    return r[2]!.meta.changes > 0;
  }
  if (phase(t, now) === 'closed' && t.settled_at === null) {
    // Чекін закрито: запасні, які відмітилися, стають на місця тих, хто не відмітився.
    const r = await db.batch([
      db.prepare(`UPDATE entries SET state = 'replaced', judge = NULL WHERE id IN (
          SELECT id FROM entries WHERE tournament_id = ?1 AND state = 'in' AND checked_at IS NULL ORDER BY id DESC
          LIMIT max(0, (SELECT count(*) FROM entries WHERE tournament_id = ?1 AND state = 'reserve' AND checked_at IS NOT NULL)
            - ((SELECT places FROM tournaments WHERE id = ?1) - (SELECT count(*) FROM entries WHERE tournament_id = ?1 AND state = 'in'))))
        AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND settled_at IS NULL)`).bind(t.id),
      promote(db, t.id, now, true),
      db.prepare('UPDATE tournaments SET settled_at = ? WHERE id = ? AND settled_at IS NULL').bind(now, t.id),
    ]);
    return r[2]!.meta.changes > 0;
  }
  return false;
}
/** Перші в черзі займають вільні місця. */
const promote = (db: D1Database, id: number, now: number, checkedOnly = false) =>
  db.prepare(`UPDATE entries SET state = 'in', promoted_at = ?2, confirmed_at = ?2 WHERE id IN (
      SELECT id FROM entries WHERE tournament_id = ?1 AND state = 'reserve' ${checkedOnly ? 'AND checked_at IS NOT NULL' : ''} ORDER BY queued_at, id
      LIMIT max(0, (SELECT places FROM tournaments WHERE id = ?1) - (SELECT count(*) FROM entries WHERE tournament_id = ?1 AND state = 'in')))`).bind(id, now);
const canPromote = (f: Full) => f.phase === 'registration' || f.phase === 'checkin' || f.phase === 'closed';
const refill = (db: D1Database, f: Full) => (canPromote(f) ? [promote(db, f.t.id, f.now, f.phase === 'closed')] : []);

export type Listed = Tournament & { taken: number; waiting: number; no_judge: number; checked: number };
export async function list(db: D1Database, all = false): Promise<Listed[]> {
  const r = await db.prepare(`SELECT t.*,
      iif(t.game = 'cs2', (SELECT count(*) FROM teams WHERE tournament_id = t.id AND state = 'in'), (SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'in')) taken,
      (SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'reserve') waiting,
      (SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'in' AND checked_at IS NOT NULL) checked,
      (SELECT count(*) = 0 FROM entries WHERE tournament_id = t.id AND state = 'in' AND judge IS NOT NULL) no_judge
    FROM tournaments t ${all ? '' : "WHERE status != 'draft'"} ORDER BY starts_at IS NULL, starts_at DESC, id DESC LIMIT 100`).all<Listed>();
  return r.results;
}
export type Mine = { game: 'hs' | 'cs2'; slug: string; title: string; title_en: string; status: Status; starts_at: number | null; state: EntryState };
export async function mine(db: D1Database, user: User): Promise<Mine[]> {
  const r = await db.prepare(`SELECT * FROM (SELECT t.game, t.slug, t.title, t.title_en, t.status, t.starts_at, e.state FROM entries e JOIN tournaments t ON t.id = e.tournament_id WHERE e.user_id = ?1
      UNION SELECT t.game, t.slug, t.title, t.title_en, t.status, t.starts_at, 'in' FROM members m JOIN teams x ON x.id = m.team_id AND x.state = 'in' JOIN tournaments t ON t.id = x.tournament_id WHERE m.faceit_id = ?2)
    WHERE status != 'draft' ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'open' THEN 1 ELSE 2 END, CASE WHEN state IN ('in','reserve') THEN 0 ELSE 1 END,
    CASE WHEN status = 'open' THEN starts_at ELSE -starts_at END LIMIT 50`).bind(user.id, user.faceit_id ?? '').all<Mine>();
  return r.results;
}

// ---------- гравець
export async function register(db: D1Database, f: Full, user: User) {
  if (f.phase !== 'registration' && f.phase !== 'checkin') throw new Oops('Реєстрацію вже закрито.', 'Registration is closed.', 409);
  const old = f.of(user);
  if (old?.state === 'rejected') throw new Oops('Клуб відхилив вашу заявку на цей турнір.', 'The club has declined your entry.', 403);
  if (old && (old.state === 'in' || old.state === 'reserve')) return;
  // Одна команда INSERT ... SELECT рахує місця й займає їх, тож двоє не отримають те саме останнє місце.
  const r = await db.prepare(`INSERT INTO entries (tournament_id, user_id, state, queued_at, confirmed_at)
      SELECT t.id, ?2, CASE WHEN (SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'in') < t.places
        AND NOT EXISTS (SELECT 1 FROM entries WHERE tournament_id = t.id AND state = 'reserve') THEN 'in' ELSE 'reserve' END, ?3, ?3
      FROM tournaments t WHERE t.id = ?1 AND ((SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'in') < t.places
        OR (SELECT count(*) FROM entries WHERE tournament_id = t.id AND state = 'reserve') < t.reserves)
      ON CONFLICT (tournament_id, user_id) DO UPDATE SET state = excluded.state, queued_at = excluded.queued_at, confirmed_at = excluded.confirmed_at,
        checked_at = NULL, promoted_at = NULL, judge = NULL, judge_at = NULL`).bind(f.t.id, user.id, f.now).run();
  if (!r.meta.changes) throw new Oops('Останнє місце щойно зайняли.', 'The last place has just been taken.', 409);
}
const need = (f: Full, user: User) => { const e = f.of(user); if (!e) throw new Oops('Ви не берете участі в цьому турнірі.', 'You are not in this tournament.', 403); return e; };
export async function checkin(db: D1Database, f: Full, user: User) {
  const e = need(f, user);
  if (f.phase !== 'checkin') throw new Oops('Чекін зараз закрито.', 'Check-in is closed now.', 409);
  await db.prepare("UPDATE entries SET checked_at = coalesce(checked_at, ?), confirmed_at = coalesce(confirmed_at, ?) WHERE id = ? AND state IN ('in','reserve')").bind(f.now, f.now, e.id).run();
}
export async function withdraw(db: D1Database, f: Full, user: User) {
  const e = need(f, user);
  if (f.t.status !== 'open' || f.stages.length) throw new Oops('Групи вже складено. Напишіть клубу.', 'Groups are already set. Please contact the club.', 409);
  await db.batch([db.prepare("UPDATE entries SET state = 'withdrawn', judge = NULL WHERE id = ?").bind(e.id), ...refill(db, f)]);
}
export async function confirmDate(db: D1Database, f: Full, user: User) {
  await db.prepare("UPDATE entries SET confirmed_at = ? WHERE id = ? AND state IN ('in','reserve')").bind(f.now, need(f, user).id).run();
}
/** Місце передали, але гравець ще готовий зіграти. */
export async function requeue(db: D1Database, f: Full, user: User) {
  const e = need(f, user);
  if (e.state !== 'replaced' || f.t.status !== 'open' || f.stages.length) throw new Oops('У чергу вже не стати.', 'The queue is closed.', 409);
  await db.batch([db.prepare("UPDATE entries SET state = 'reserve', queued_at = ?1, checked_at = ?1 WHERE id = ?2").bind(f.now, e.id), ...refill(db, f)]);
}
export async function ackJudge(db: D1Database, f: Full, user: User) {
  const e = need(f, user), stage = f.stageOf(e), j = stage && f.judge(stage);
  if (j) await db.prepare('UPDATE entries SET ack_judge = ? WHERE id = ?').bind(j.id, e.id).run();
}
export async function askHelp(db: D1Database, f: Full, user: User) {
  const e = need(f, user), stage = f.stageOf(e), g = stage && f.current(stage);
  if (!g || g.status !== 'lobby') throw new Oops('Лобі зараз не збирають.', 'No lobby is being gathered now.', 409);
  await db.prepare('UPDATE seats SET help_at = ? WHERE game_id = ? AND entry_id = ? AND help_at IS NULL').bind(f.now, g.id, e.id).run();
}
export async function dispute(db: D1Database, f: Full, user: User, gameId: number, claimed: number, note: string) {
  const e = need(f, user), g = f.games.find((x) => x.id === gameId), s = g && f.seat(g.id, e.id);
  if (!g || g.status !== 'saved' || !s?.place) throw new Oops('У цій грі у вас немає місця.', 'You have no place in this game.', 404);
  if (f.t.status !== 'live') throw new Oops('Турнір завершено. Напишіть клубу.', 'The tournament is over. Please contact the club.', 409);
  if (g.stage !== 'F' && f.stageGames('F').length) throw new Oops('Фінал уже складено. Напишіть клубу.', 'The final is already set. Please contact the club.', 409);
  if (!(claimed >= 1 && claimed <= 8) || (claimed >= s.place && claimed <= s.place_to!)) throw new Oops('Оберіть інше місце, ніж у таблиці.', 'Choose a place that differs from the table.');
  await db.batch([
    db.prepare('INSERT INTO disputes (game_id, entry_id, claimed, note, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(g.id, e.id, claimed, note.slice(0, 500), f.now),
    say(db, f, e.name, 'Оскаржує місце', 'Disputes the place', g.id),
  ]);
}

// ---------- суддя
export const isJudge = (f: Full, user: User | null, stage: Stage) => { const j = f.judge(stage); return !!user && !!j && j.user_id === user.id; };
export const say = (db: D1Database, f: Any, actor: string, ua: string, en: string, game: number | null = null) =>
  db.prepare('INSERT INTO log (tournament_id, game_id, actor, what_ua, what_en, at) VALUES (?, ?, ?, ?, ?, ?)').bind(f.t.id, game, actor, ua, en, f.now);
function gameFor(f: Full, user: User, gameId: number) {
  const g = f.games.find((x) => x.id === gameId);
  if (!g) throw new Oops('Такої гри немає.', 'There is no such game.', 404);
  if (!user.is_admin && !isJudge(f, user, g.stage)) throw new Oops('Це може зробити лише суддя цієї групи або клуб.', 'Only the judge of this group or the club can do this.', 403);
  if (f.t.status !== 'live') throw new Oops('Турнір зараз не триває.', 'The tournament is not live.', 409);
  return g;
}
export async function presence(db: D1Database, f: Full, user: User, gameId: number, entry: number | 'all', what: 'here' | 'absent' | 'reset' | 'invited') {
  const g = gameFor(f, user, gameId);
  if (g.status !== 'lobby') throw new Oops('Лобі вже не збирають.', 'The lobby is already closed.', 409);
  const set = { here: 'here = 1, absent = 0, help_at = NULL', absent: 'here = 0, absent = 1, help_at = NULL', reset: 'here = 0, absent = 0', invited: 'help_at = NULL' }[what];
  await (entry === 'all'
    ? db.prepare(`UPDATE seats SET ${set} WHERE game_id = ? AND absent = 0`).bind(g.id)
    : db.prepare(`UPDATE seats SET ${set} WHERE game_id = ? AND entry_id = ?`).bind(g.id, entry)).run();
}
/** Наступна гра групи: відкрити лобі. */
export async function openLobby(db: D1Database, f: Full, user: User, gameId: number) {
  const g = gameFor(f, user, gameId);
  if (f.current(g.stage)?.id !== g.id) throw new Oops('Спершу внесіть місця попередньої гри.', 'Enter the places of the previous game first.', 409);
  await db.batch([
    db.prepare("UPDATE games SET status = 'lobby', lobby_at = ? WHERE id = ? AND status = 'wait'").bind(f.now, g.id),
    ...seatAll(db, f, g),
  ]);
}
const seatAll = (db: D1Database, f: Full, g: Game) => {
  const j = f.judge(g.stage);
  return [db.prepare('INSERT OR IGNORE INTO seats (game_id, entry_id, here) SELECT ?1, value, value = ?3 FROM json_each(?2)').bind(g.id, JSON.stringify(f.members(g.stage).map((e) => e.id)), j?.id ?? -1)];
};
export async function startGame(db: D1Database, f: Full, user: User, gameId: number) {
  const g = gameFor(f, user, gameId);
  // Кого не відмітили, вважаємо присутнім: суддя позначає лише тих, хто не з'явився.
  const playing = f.seats.filter((s) => s.game_id === g.id && !s.absent).length;
  if (playing < 2) throw new Oops('У лобі має бути щонайменше двоє.', 'A lobby needs at least two players.');
  await db.prepare("UPDATE games SET status = 'playing', started_at = ? WHERE id = ? AND status = 'lobby'").bind(f.now, g.id).run();
}
export type Shot = { mime: string; bytes: ArrayBuffer };
/** Знімок перевіряємо за вмістом файлу, а не за назвою. */
export function sniff(bytes: ArrayBuffer): string | null {
  const b = new Uint8Array(bytes.slice(0, 12)), is = (at: number, ...x: number[]) => x.every((v, i) => b[at + i] === v);
  if (is(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (is(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return null;
}
export async function savePlaces(db: D1Database, f: Full, user: User, gameId: number, order: number[], ties: number[], version: number, shot: Shot | null, why = '') {
  const g = gameFor(f, user, gameId);
  const admin = !!user.is_admin;
  if (!f.editable(g) && !(admin && g.status === 'saved' && (g.stage === 'F' || !f.stageGames('F').length))) throw new Oops('Ці місця вже не можна змінити.', 'These places can no longer be changed.', 409);
  const seats = f.seats.filter((s) => s.game_id === g.id && !s.absent).map((s) => s.entry_id);
  if (order.length !== seats.length || new Set(order).size !== order.length || !order.every((id) => seats.includes(id))) throw new Oops('Кожен гравець має стояти у списку рівно один раз.', 'Every player must be in the list exactly once.');
  if (!shot && !g.shot && !admin) throw new Oops('Додайте знімок екрана з місцями.', 'Add a screenshot with the places.');
  const rows = placesFrom(order, ties);
  if (version !== g.version) throw new Oops('conflict', 'conflict', 409);
  const guard = 'EXISTS (SELECT 1 FROM games WHERE id = ?1 AND version = ?2)';
  const res = await db.batch([
    ...(shot ? [db.prepare(`INSERT INTO shots (game_id, mime, bytes) SELECT ?1, ?3, ?4 WHERE ${guard} ON CONFLICT (game_id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes`).bind(g.id, version, shot.mime, shot.bytes)] : []),
    db.prepare(`UPDATE seats SET (place, place_to, points) = (SELECT value ->> 'place', value ->> 'place_to', value ->> 'points' FROM json_each(?3) WHERE value ->> 'entry' = seats.entry_id)
      WHERE game_id = ?1 AND absent = 0 AND ${guard}`).bind(g.id, version, JSON.stringify(rows)),
    db.prepare(`INSERT INTO log (tournament_id, game_id, actor, what_ua, what_en, at) SELECT ?3, ?1, ?4, ?5, ?6, ?7 WHERE ${guard}`)
      .bind(g.id, version, f.t.id, nameOf(user.battletag), (g.status === 'saved' ? 'Виправляє місця' : 'Зберігає місця') + (why ? `: ${why}` : ''), (g.status === 'saved' ? 'Corrects the places' : 'Saves the places') + (why ? `: ${why}` : '')
        , f.now),
    db.prepare("UPDATE games SET status = 'saved', version = version + 1, saved_at = ?3, saved_by = ?4, saved_admin = ?5 WHERE id = ?1 AND version = ?2").bind(g.id, version, f.now, nameOf(user.battletag), user.is_admin),
  ]);
  if (!res.at(-1)!.meta.changes) throw new Oops('conflict', 'conflict', 409);
}
export async function setFriend(db: D1Database, user: User, entry: number, on: boolean) {
  await db.prepare(on ? 'INSERT OR IGNORE INTO friends (judge_user, entry_id) VALUES (?, ?)' : 'DELETE FROM friends WHERE judge_user = ? AND entry_id = ?').bind(user.id, entry).run();
}
export const friends = async (db: D1Database, user: User) => new Set((await db.prepare('SELECT entry_id FROM friends WHERE judge_user = ?').bind(user.id).all<{ entry_id: number }>()).results.map((r) => r.entry_id));
export async function resignJudge(db: D1Database, f: Full, user: User) {
  const e = need(f, user);
  if (f.t.status !== 'open') throw new Oops('Турнір уже почався. Попросіть клуб передати права.', 'The tournament has started. Ask the club to hand over the rights.', 409);
  await db.prepare('UPDATE entries SET judge = NULL WHERE id = ?').bind(e.id).run();
}

// ---------- клуб
export type Draft = Pick<Tournament, 'title' | 'title_en' | 'starts_at' | 'places' | 'reserves' | 'rules_ua' | 'rules_en' | 'prizes_ua' | 'prizes_en' | 'donate_url' | 'game' | 'faceit_url' | 'faceit_id' | 'final_bo'>;
const FIELDS = ['title', 'title_en', 'starts_at', 'places', 'reserves', 'rules_ua', 'rules_en', 'prizes_ua', 'prizes_en', 'donate_url', 'game', 'faceit_url', 'faceit_id', 'final_bo'] as const;
const slugify = (s: string) => {
  const m: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', '’': '', "'": '' };
  return [...s.toLowerCase()].map((c) => m[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'turnir';
};
export async function createTournament(db: D1Database, d: Draft, now: number) {
  const base = slugify(d.title);
  const used = new Set((await db.prepare("SELECT slug FROM tournaments WHERE slug = ?1 OR slug LIKE ?1 || '-%'").bind(base).all<{ slug: string }>()).results.map((r) => r.slug));
  let slug = base;
  for (let i = 2; used.has(slug); i++) slug = `${base}-${i}`;
  await db.prepare(`INSERT INTO tournaments (slug, created_at, ${FIELDS.join(', ')}) VALUES (?, ?, ${FIELDS.map(() => '?').join(', ')})`).bind(slug, now, ...FIELDS.map((k) => d[k])).run();
  return slug;
}
export const ready = (t: Draft) => ({ basics: !!t.title && (t.game === 'cs2' || !!t.starts_at), ua: !!t.rules_ua, en: !!t.rules_en, prizes: !!t.prizes_ua && !!t.prizes_en });
/** Те, що є і в Hearthstone, і в CS2. */
export type Any = { t: Tournament; now: number };
export const updateFields = (db: D1Database, id: number, v: Draft) => db.prepare(`UPDATE tournaments SET ${FIELDS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...FIELDS.map((k) => v[k]), id);
export async function updateTournament(db: D1Database, f: Full, d: Draft) {
  if (f.t.status === 'finished' || f.t.status === 'cancelled') throw new Oops('Турнір закрито, його вже не змінити.', 'The tournament is closed and cannot be changed.', 409);
  // Після публікації дату змінює лише «Перенести», бо гравці мають її підтвердити.
  const v = f.t.status === 'draft' ? d : { ...d, starts_at: f.t.starts_at };
  if (f.t.status !== 'draft') {
    if (!Object.values(ready(v)).every(Boolean)) throw new Oops('В опублікованому турнірі ці поля мають бути заповнені двома мовами.', 'A published tournament needs these fields in both languages.');
    if (v.places < f.in.length) throw new Oops(`Уже зайнято ${f.in.length} місць, менше поставити не можна.`, `${f.in.length} places are already taken.`);
  }
  await db.batch([updateFields(db, f.t.id, v), ...refill(db, f)]);
}
export async function publish(db: D1Database, f: Any) {
  if (f.t.status !== 'draft') return;
  if (!Object.values(ready(f.t)).every(Boolean)) throw new Oops('Ще не все заповнено.', 'Something is still missing.');
  if (f.t.starts_at !== null && f.t.starts_at < f.now) throw new Oops('Дата турніру вже минула.', 'The tournament date is in the past.');
  await db.prepare("UPDATE tournaments SET status = 'open' WHERE id = ? AND status = 'draft'").bind(f.t.id).run();
}
export async function postpone(db: D1Database, f: Full, starts: number, confirmBy: number, reason: string, actor: User) {
  if (f.t.status !== 'open') throw new Oops('Перенести можна лише турнір, який ще не почався.', 'Only a tournament that has not started can be moved.', 409);
  if (starts <= f.now) throw new Oops('Нова дата вже минула.', 'The new date is in the past.');
  if (confirmBy <= f.now || confirmBy > starts - 30 * 60_000) throw new Oops('Підтвердження має закінчитися до початку чекіну.', 'The confirmation deadline must be before check-in opens.');
  await db.batch([
    db.prepare('UPDATE tournaments SET prev_start = starts_at, starts_at = ?, confirm_by = ?, reason = ?, settled_at = NULL WHERE id = ?').bind(starts, confirmBy, reason, f.t.id),
    db.prepare('UPDATE entries SET confirmed_at = NULL, checked_at = NULL, grp = NULL, promoted_at = NULL WHERE tournament_id = ?').bind(f.t.id),
    say(db, f, nameOf(actor.battletag), `Переносить турнір: ${reason}`, `Moves the tournament: ${reason}`),
  ]);
}
export async function cancel(db: D1Database, f: Any, reason: string, actor: User) {
  if (f.t.status !== 'open' && f.t.status !== 'live') throw new Oops('Цей турнір не можна скасувати.', 'This tournament cannot be cancelled.', 409);
  await db.batch([
    db.prepare("UPDATE tournaments SET status = 'cancelled', reason = ?, confirm_by = NULL WHERE id = ?").bind(reason, f.t.id),
    say(db, f, nameOf(actor.battletag), `Скасовує турнір: ${reason}`, `Cancels the tournament: ${reason}`),
  ]);
}
const pick = (f: Full, id: number) => { const e = f.entry(id); if (!e) throw new Oops('Такої заявки немає.', 'There is no such entry.', 404); return e; };
const before = (f: Full) => { if (f.t.status !== 'open' || f.stages.length) throw new Oops('Групи вже складено, заявки закрито.', 'Groups are set, entries are closed.', 409); };
export async function adminCheck(db: D1Database, f: Full, id: number) {
  before(f);
  if (f.phase === 'registration') throw new Oops('Чекін ще не почався.', 'Check-in has not started yet.', 409);
  await db.batch([db.prepare("UPDATE entries SET checked_at = ? WHERE id = ? AND state IN ('in','reserve')").bind(f.now, pick(f, id).id), ...(f.phase === 'closed' ? refill(db, f) : [])]);
}
export async function reject(db: D1Database, f: Full, id: number, reason: string) {
  before(f);
  if (!reason) throw new Oops('Напишіть причину, її побачить гравець.', 'Write a reason, the player will see it.');
  await db.batch([db.prepare("UPDATE entries SET state = 'rejected', judge = NULL, reject_reason = ? WHERE id = ?").bind(reason, pick(f, id).id), ...refill(db, f)]);
}
export async function swapReserve(db: D1Database, f: Full, id: number) {
  before(f);
  const e = pick(f, id), next = f.queue.find((r) => f.phase !== 'closed' || r.checked_at);
  if (e.state !== 'in') throw new Oops('Цей гравець не займає місця.', 'This player does not hold a place.', 409);
  if (!next) throw new Oops('Немає запасного, який може вийти на гру.', 'There is no reserve ready to play.', 409);
  await db.batch([
    db.prepare("UPDATE entries SET state = 'replaced', judge = NULL WHERE id = ?").bind(e.id),
    db.prepare("UPDATE entries SET state = 'in', promoted_at = ?1, confirmed_at = ?1 WHERE id = ?2").bind(f.now, next.id),
  ]);
}
/** Передати права судді: групи A/B, одне лобі S або фінал F. */
export async function setJudge(db: D1Database, f: Full, stage: Stage, id: number | null) {
  if (f.t.status !== 'open' && f.t.status !== 'live') throw new Oops('Турнір закрито.', 'The tournament is closed.', 409);
  const e = id === null ? null : pick(f, id);
  if (e && e.state !== 'in') throw new Oops('Суддею може бути лише гравець турніру.', 'Only a player of the tournament can be a judge.');
  if (e && f.stages.length && !f.members(stage).some((m) => m.id === e.id)) throw new Oops('Суддя має бути з цього ж лобі.', 'The judge must be from the same lobby.');
  if (!e && f.t.status === 'live') throw new Oops('Під час турніру лобі має суддю.', 'A lobby needs a judge during the tournament.', 409);
  if (stage === 'F') { await db.prepare('UPDATE tournaments SET final_judge = ? WHERE id = ?').bind(e?.id ?? null, f.t.id).run(); return; }
  await db.batch([
    db.prepare('UPDATE entries SET judge = NULL WHERE tournament_id = ? AND judge = ?').bind(f.t.id, stage),
    ...(e ? [db.prepare('UPDATE entries SET judge = ?, judge_at = ?, ack_judge = NULL WHERE id = ?').bind(stage, f.now, e.id)] : []),
  ]);
}
const assign = (db: D1Database, f: Full, rows: { id: number; grp: Group }[]) => {
  const single = rows[0]!.grp === 'S', keep = new Map<number, Group>(), byId = new Map(f.entries.map((e) => [e.id, e]));
  if (single) { const j = rows.map((r) => byId.get(r.id)!).filter((e) => e.judge).sort((a, b) => a.judge!.localeCompare(b.judge!))[0]; if (j) keep.set(j.id, 'S'); }
  else for (const r of rows) if (byId.get(r.id)!.judge === r.grp) keep.set(r.id, r.grp);
  const data = JSON.stringify(rows.map((r) => ({ ...r, judge: keep.get(r.id) ?? null })));
  return db.prepare("UPDATE entries SET (grp, judge) = (SELECT value ->> 'grp', value ->> 'judge' FROM json_each(?1) WHERE value ->> 'id' = entries.id) WHERE id IN (SELECT value ->> 'id' FROM json_each(?1))").bind(data);
};
export async function makeGroups(db: D1Database, f: Full, random?: () => number) {
  if (f.phase !== 'closed') throw new Oops('Групи складаємо після чекіну.', 'Groups are made after check-in.', 409);
  const here = f.in.filter((e) => e.checked_at);
  if (here.length < MIN_PLAYERS) throw new Oops(`Відмітилося ${here.length}, а потрібно щонайменше ${MIN_PLAYERS}. Перенесіть або скасуйте турнір.`, `${here.length} checked in, at least ${MIN_PLAYERS} are needed. Move or cancel the tournament.`, 409);
  await db.batch([
    db.prepare("UPDATE entries SET state = 'replaced', judge = NULL WHERE tournament_id = ? AND state = 'in' AND checked_at IS NULL").bind(f.t.id),
    assign(db, f, split(here, random)),
  ]);
}
export async function moveGroup(db: D1Database, f: Full, id: number) {
  const e = pick(f, id);
  if (f.t.status !== 'open' || (e.grp !== 'A' && e.grp !== 'B')) throw new Oops('Групи вже не змінити.', 'Groups can no longer be changed.', 409);
  const to = e.grp === 'A' ? 'B' : 'A';
  if (f.members(to).length >= 8) throw new Oops(`У групі ${to} вже 8 гравців. Спершу переведіть когось звідти.`, `Group ${to} already has 8 players. Move someone out first.`, 409);
  await db.prepare('UPDATE entries SET grp = ?, judge = NULL WHERE id = ?').bind(to, e.id).run();
}
export async function startTournament(db: D1Database, f: Full) {
  if (f.t.status !== 'open' || !f.stages.length) throw new Oops('Спершу складіть групи.', 'Make the groups first.', 409);
  for (const s of f.stages) {
    if (!f.judge(s)) throw new Oops('Призначте суддю в кожній групі.', 'Every group needs a judge.', 409);
    if (f.members(s).length < 2) throw new Oops('У групі замало гравців.', 'A group has too few players.', 409);
  }
  const rows = f.stages.flatMap((s) => Array.from({ length: gamesIn(s) }, (_, i) => ({ s, no: i + 1 })));
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO games (tournament_id, stage, no, status, lobby_at) SELECT ?1, value ->> 's', value ->> 'no', iif(value ->> 'no' = 1, 'lobby', 'wait'), iif(value ->> 'no' = 1, ?3, NULL) FROM json_each(?2)`).bind(f.t.id, JSON.stringify(rows), f.now),
    db.prepare(`INSERT OR IGNORE INTO seats (game_id, entry_id, here) SELECT g.id, e.id, e.judge IS NOT NULL FROM games g JOIN entries e ON e.tournament_id = g.tournament_id AND e.grp = g.stage AND e.state = 'in' WHERE g.tournament_id = ? AND g.no = 1`).bind(f.t.id),
    db.prepare("UPDATE tournaments SET status = 'live' WHERE id = ? AND status = 'open'").bind(f.t.id),
  ]);
}
export const finalReady = (f: Full) => f.t.status === 'live' && f.stages.length === 2 && f.stages.every((s) => f.done(s)) && !f.openDisputes().length && !f.stageGames('F').length;
export async function confirmFinal(db: D1Database, f: Full, judgeId: number) {
  if (!finalReady(f)) throw new Oops('Спершу зіграйте всі ігри груп і вирішіть оскарження.', 'Finish all group games and disputes first.', 409);
  const ids = f.stages.flatMap((s) => f.standings(s).slice(0, 4).map((r) => r.entry));
  if (!ids.includes(judgeId)) throw new Oops('Оберіть суддю з фіналістів.', 'Choose the judge from the finalists.');
  await db.batch([
    db.prepare('UPDATE entries SET finalist = id IN (SELECT value FROM json_each(?)) WHERE tournament_id = ?').bind(JSON.stringify(ids), f.t.id),
    db.prepare('UPDATE tournaments SET final_judge = ? WHERE id = ?').bind(judgeId, f.t.id),
    db.prepare("INSERT OR IGNORE INTO games (tournament_id, stage, no) SELECT ?, 'F', value FROM json_each('[1,2,3]')").bind(f.t.id),
  ]);
}
export async function resolveDispute(db: D1Database, f: Full, user: User, id: number, place: number | null, why: string) {
  const d = f.openDisputes().find((x) => x.id === id);
  if (!d) throw new Oops('Це оскарження вже вирішено.', 'This dispute is already resolved.', 409);
  const g = f.games.find((x) => x.id === d.game_id)!;
  const close = (state: 'fixed' | 'kept') => db.prepare('UPDATE disputes SET state = ?, answer = ? WHERE id = ?').bind(state, why, d.id);
  if (place === null) {
    await db.batch([close('kept'), say(db, f, nameOf(user.battletag), `Залишає місце як є${why ? `: ${why}` : ''}`, `Keeps the place${why ? `: ${why}` : ''}`, g.id)]);
    return;
  }
  // Гравець міняється місцем із тим, хто стоїть на правильному.
  const rows = f.seats.filter((s) => s.game_id === g.id && s.place !== null).sort((a, b) => a.place! - b.place! || a.entry_id - b.entry_id);
  const order = rows.map((s) => s.entry_id), ties = rows.flatMap((s, i) => (rows[i + 1]?.place === s.place ? [i] : []));
  const from = order.indexOf(d.entry_id), to = place - 1;
  if (!(to >= 0 && to < order.length)) throw new Oops('Такого місця в цій грі немає.', 'There is no such place in this game.');
  [order[from], order[to]] = [order[to]!, order[from]!];
  await savePlaces(db, f, user, g.id, order, ties, g.version, null, why);
  await close('fixed').run();
}
export async function finish(db: D1Database, f: Full) {
  const last: Stage = f.stages.length === 2 ? 'F' : 'S';
  if (f.t.status !== 'live' || !f.done(last)) throw new Oops('Ще не всі ігри зіграно.', 'Not all games are finished.', 409);
  if (f.openDisputes().length) throw new Oops('Спершу вирішіть оскарження.', 'Resolve the disputes first.', 409);
  await db.prepare("UPDATE tournaments SET status = 'finished' WHERE id = ?").bind(f.t.id).run();
}
export const saveProfile = async (db: D1Database, u: User) => db.prepare('UPDATE users SET email = ?, rotaract = ? WHERE id = ?').bind(u.email, u.rotaract, u.id).run();
