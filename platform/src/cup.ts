// Модель турніру CS2. Сторінки отримують готовий об'єкт Cup і самі нічого не змінюють; запис у базу лежить у cup-store.ts.
import type { LogRow, Tournament, User } from './store.ts';

const MIN = 60_000;
export const ROSTER = 5;
export type Team = { id: number; tournament_id: number; faceit_id: string | null; faceit_url: string; name: string; state: 'in' | 'out'; created_at: number };
export type Member = { id: number; team_id: number; faceit_id: string | null; nickname: string; level: number | null; captain: number; sub: number };
export type MapScore = { map: string; a: number; b: number };
export type Match = {
  id: number; tournament_id: number; round: number; slot: number; best_of: number; team_a: number | null; team_b: number | null;
  starts_at: number | null; started_at: number | null; finished_at: number | null; status: 'wait' | 'live' | 'await' | 'done';
  score_a: number | null; score_b: number | null; maps: MapScore[]; winner: number | null; how: '' | 'walkover' | 'bye';
  manual: number; saved_by: string; reason: string; faceit_id: string | null; faceit_url: string; version: number;
};
export type Seeker = { id: number; tournament_id: number; hash: string; user_id: number | null; nickname: string; level: number | null; role: Role; contact: string; state: 'wait' | 'found' | 'gone'; team_id: number | null; note: string; created_at: number };
export const ROLES = ['any', 'entry', 'awp', 'support', 'lurk', 'igl'] as const;
export type Role = (typeof ROLES)[number];
/** soon: дати або посилання ще немає; full: усі місця зайнято; set: клуб закрив набір, сітки ще немає; bracket: сітку видно, матчі попереду. */
export type CupPhase = 'draft' | 'soon' | 'join' | 'full' | 'set' | 'bracket' | 'live' | 'finished' | 'cancelled';
/** tbd: суперник невідомий; await: час минув або FACEIT завершив матч, а рахунку немає. */
export type MatchState = 'tbd' | 'time' | 'live' | 'await' | 'done' | 'walkover' | 'bye';

export class Cup {
  t: Tournament; allTeams: Team[]; allMembers: Member[]; allMatches: Match[]; seekers: Seeker[]; log: (LogRow & { match_id: number | null })[]; now: number;
  constructor(t: Tournament, teams: Team[], members: Member[], matches: Match[], seekers: Seeker[], log: (LogRow & { match_id: number | null })[], now: number) {
    this.t = t; this.allTeams = teams; this.allMembers = members; this.allMatches = matches; this.seekers = seekers; this.log = log; this.now = now;
  }
  get teams() { return this.allTeams.filter((x) => x.state === 'in'); }
  get free() { return Math.max(0, this.t.places - this.teams.length); }
  get phase(): CupPhase {
    const t = this.t;
    if (t.status !== 'open') return t.status;
    if (t.bracket_at !== null) return 'bracket';
    if (t.settled_at !== null) return 'set';
    if (t.starts_at === null || !t.faceit_url) return 'soon';
    return this.free ? 'join' : 'full';
  }
  get postponed() { return this.t.status === 'open' && this.t.prev_start !== null; }
  team(id: number | null | undefined) { return this.allTeams.find((x) => x.id === id); }
  /** Спершу основа, капітан перший, запасні останні. */
  members(team: number) { return this.allMembers.filter((m) => m.team_id === team).sort((a, b) => a.sub - b.sub || b.captain - a.captain || a.id - b.id); }
  main(team: number) { return this.members(team).filter((m) => !m.sub); }
  short(team: number) { return this.main(team).length < ROSTER; }
  /** Команда людини, яка увійшла через FACEIT. */
  of(user: User | null) { const id = user?.faceit_id, m = id ? this.allMembers.find((x) => x.faceit_id === id && this.team(x.team_id)?.state === 'in') : undefined; return m && this.team(m.team_id); }
  match(id: number) { return this.allMatches.find((m) => m.id === id); }
  /** Раунди від першого до фіналу. */
  get rounds(): Match[][] {
    const n = Math.max(0, ...this.allMatches.map((m) => m.round));
    return Array.from({ length: n }, (_x, i) => this.allMatches.filter((m) => m.round === i + 1).sort((a, b) => a.slot - b.slot));
  }
  get final() { return this.rounds.at(-1)?.[0]; }
  get winner() { return this.team(this.final?.winner); }
  next(m: Match) { return this.allMatches.find((x) => x.round === m.round + 1 && x.slot === m.slot >> 1); }
  matchesOf(team: number) { return this.allMatches.filter((m) => m.team_a === team || m.team_b === team).sort((a, b) => a.round - b.round); }
  /** Матч, який команда грає або чекає. */
  nextOf(team: number) { return this.matchesOf(team).find((m) => m.status !== 'done'); }
  /** Команду вибито. */
  lost(team: number) { return this.matchesOf(team).find((m) => m.status === 'done' && m.winner !== team); }
  state(m: Match): MatchState {
    if (m.status === 'done') return m.how === 'walkover' ? 'walkover' : m.how === 'bye' ? 'bye' : 'done';
    if (m.team_a === null || m.team_b === null) return 'tbd';
    if (m.status === 'await') return 'await';
    const from = m.started_at ?? m.starts_at;
    if (from !== null && this.now > from + m.best_of * 75 * MIN) return 'await';
    return m.status === 'live' ? 'live' : 'time';
  }
  /** Дані FACEIT старі: пізніше за 10 хвилин під час гри або остання спроба не вдалася. */
  get stale() { return this.t.status === 'live' && !!this.t.faceit_id && this.t.sync_at !== null && this.now - this.t.sync_at > 10 * MIN; }
}