// Вигадані дані для макетів і тестів: одна функція дає турнір CS2 у потрібному стані.
import { Cup, type Match, type Member, type Seeker, type Team } from '../src/cup.ts';
import type { Tournament, User } from '../src/store.ts';
import type { View } from '../src/ui/layout.ts';

export const MIN = 60_000, START = Date.UTC(2027, 0, 23, 16, 0); // сб, 23 січня, 18:00 за Києвом
export const TEAMS = ['Нічна зміна', 'Late Rotate', 'Сусіди знизу', 'Second Site', 'П’ять хвилин', 'Quiet Steps', 'Останній раунд', 'Eco Friends'];
const NICKS = ['vitrolom', 'Marko_k', 'sonce7', 'tykhyi', 'dzvin', 'lanka', 'BezNazvy', 'rivne23', 'orbita', 'kava0k', 'Zirka', 'Dub', 'pivnich', 'Hroza', 'mriyka', 'step_ok', 'Yavir', 'lys', 'krokus', 'nolik'];
export const tournament = (o: Partial<Tournament> = {}): Tournament => ({
  id: 1, slug: 'cs2-1', title: 'CS2 №1', title_en: 'CS2 #1', status: 'open', starts_at: START, places: 8, reserves: 0,
  rules_ua: 'Граємо 5 на 5, одна поразка вибиває.\n\nМатчі до однієї перемоги, фінал до двох.', rules_en: 'We play 5 v 5, single elimination.\n\nOne map per match, the final is best of three.',
  prizes_ua: 'Призи оголосимо згодом.', prizes_en: 'Prizes will be announced later.', donate_url: 'https://example.org/donate', reason: '', prev_start: null, confirm_by: null, settled_at: null, final_judge: null, created_at: 0,
  game: 'cs2', faceit_url: 'https://www.faceit.com/uk/championship/00000000-0000-4000-8000-000000000001', faceit_id: '00000000-0000-4000-8000-000000000001', final_bo: 3, bracket_at: null, sync_try: null, sync_at: null, sync_error: '', ...o,
});
export const teams = (n: number): Team[] => TEAMS.slice(0, n).map((name, i) => ({ id: i + 1, tournament_id: 1, faceit_id: `team-${i + 1}`, faceit_url: 'https://www.faceit.com/uk/teams/demo', name, state: 'in', created_at: 0 }));
export const members = (n: number, short: number[] = []): Member[] => Array.from({ length: n }, (_x, t) => Array.from({ length: short.includes(t + 1) ? 3 : t % 3 === 0 ? 6 : 5 }, (_y, k) => ({
  id: t * 10 + k + 1, team_id: t + 1, faceit_id: `p${t + 1}-${k}`, nickname: t * 5 + k < NICKS.length ? NICKS[t * 5 + k]! : `${NICKS[(t * 5 + k) % NICKS.length]}${t}`, level: ((t * 3 + k * 2) % 9) + 2, captain: k === 0 ? 1 : 0, sub: k === 5 ? 1 : 0 }))).flat();
const base = (id: number, round: number, slot: number, a: number | null, b: number | null): Match => ({ id, tournament_id: 1, round, slot, best_of: round === 3 ? 3 : 1, team_a: a, team_b: b, starts_at: START + (round - 1) * 75 * MIN, started_at: null, finished_at: null, status: 'wait', score_a: null, score_b: null, maps: [], winner: null, how: '', manual: 0, saved_by: '', reason: '', faceit_id: `1-m${id}`, faceit_url: 'https://www.faceit.com/uk/cs2/room/demo', version: 0 });
const done = (m: Match, a: number, b: number, o: Partial<Match> = {}): Match => ({ ...m, status: 'done', score_a: a, score_b: b, winner: a > b ? m.team_a : m.team_b, maps: m.best_of === 1 ? [{ map: 'Mirage', a, b }] : m.maps, started_at: m.starts_at, finished_at: m.starts_at! + 45 * MIN, ...o });
/** 0: лише пари; 1: чвертьфінали йдуть; 2: півфінали; 3: фінал іде; 4: усе зіграно. */
export function matches(stage: 0 | 1 | 2 | 3 | 4): Match[] {
  const q = [base(1, 1, 0, 1, 2), base(2, 1, 1, 3, 4), base(3, 1, 2, 5, 6), base(4, 1, 3, 7, 8)], s = [base(5, 2, 0, null, null), base(6, 2, 1, null, null)], f = base(7, 3, 0, null, null);
  if (stage === 0) return [...q, ...s, f];
  if (stage === 1) return [done(q[0]!, 13, 9), { ...q[1]!, status: 'live', started_at: START }, { ...q[2]!, status: 'await', started_at: START }, done(q[3]!, 0, 1, { how: 'walkover', maps: [], score_a: null, score_b: null, winner: 8, manual: 1, saved_by: 'Клуб', reason: 'Команда не з’явилася' }), { ...s[0]!, team_a: 1 }, { ...s[1]!, team_b: 8 }, f];
  const Q = [done(q[0]!, 13, 9), done(q[1]!, 11, 13), done(q[2]!, 13, 4), done(q[3]!, 0, 1, { how: 'walkover', maps: [], score_a: null, score_b: null, winner: 8, manual: 1, saved_by: 'Клуб', reason: 'Команда не з’явилася' })];
  const S = [{ ...s[0]!, team_a: 1, team_b: 4 }, { ...s[1]!, team_a: 5, team_b: 8 }];
  if (stage === 2) return [...Q, { ...S[0]!, status: 'live', started_at: S[0]!.starts_at }, S[1]!, f];
  const S2 = [done(S[0]!, 13, 7), done(S[1]!, 10, 13)], F = { ...f, team_a: 1, team_b: 8 };
  if (stage === 3) return [...Q, ...S2, { ...F, status: 'live', started_at: F.starts_at, score_a: 1, score_b: 0, maps: [{ map: 'Mirage', a: 13, b: 10 }] }];
  return [...Q, ...S2, done(F, 2, 1, { maps: [{ map: 'Mirage', a: 13, b: 10 }, { map: 'Nuke', a: 8, b: 13 }, { map: 'Inferno', a: 13, b: 11 }] })];
}
export const seekers = (): Seeker[] => ([['pivdenyi', 7, 'awp', 'Telegram: @demo_awp', 'wait', null], ['Olha_s', 4, 'any', 'Discord: olha.demo', 'wait', null], ['kapitoshka', 9, 'igl', 'Discord: kapitoshka.demo', 'found', 5], ['zorro', null, 'support', 'Telegram: @demo_zorro', 'wait', null]] as const).map(([nickname, level, role, contact, state, team_id], i) => ({ id: i + 1, tournament_id: 1, hash: `h${i}`, user_id: null, nickname, level, role, contact, state, team_id, note: state === 'found' ? 'Капітан напише вам сьогодні.' : '', created_at: START - (4 - i) * 1440 * MIN }));
export type CupOpts = { t?: Partial<Tournament>; teams?: number; short?: number[]; stage?: 0 | 1 | 2 | 3 | 4; seekers?: Seeker[]; now?: number; log?: Cup['log']; names?: string[] };
/** cup({ teams: 5, short: [3] }); cup({ teams: 8, stage: 1, t: { status: 'live' }, now: START + 40 * MIN }) */
export function cup(o: CupOpts = {}) {
  const n = o.teams ?? 0, ts = teams(n).map((t, i) => ({ ...t, name: o.names?.[i] ?? t.name }));
  return new Cup(tournament({ ...(o.stage !== undefined ? { bracket_at: START - 1440 * MIN } : {}), ...o.t }), ts, members(n, o.short), o.stage === undefined ? [] : matches(o.stage), o.seekers ?? [], o.log ?? [], o.now ?? START - 5 * 1440 * MIN);
}
export const user = (o: Partial<User> = {}): User => ({ id: 1, bnet_id: 'faceit:p1-1', battletag: 'Marko_k', email: '', rotaract: '', is_admin: 0, faceit_id: 'p1-1', faceit_name: 'Marko_k', ...o });
export const club = user({ id: 9, bnet_id: 'demo-club', battletag: 'Клуб#1000', is_admin: 1, faceit_id: null, faceit_name: '' });
export const view = (o: Partial<View> = {}): View => { const lang = o.lang ?? 'uk'; return { lang, user: null, now: START - 5 * 1440 * MIN, path: '/', dev: false, _: (ua, en) => (lang === 'uk' ? ua : en), ...o }; };
/** Один макет: код за списком docs/cs2.md, назва українською, готова сторінка. */
export type Screen = { id: string; name: string; html: unknown };
