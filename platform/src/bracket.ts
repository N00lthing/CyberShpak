// Сітка на вибування без бази: перші пари, розклад за замовчуванням, хід переможців далі.
import type { Match } from './cup.ts';

export const MIN_TEAMS = 4, MAX_TEAMS = 16, ROUND_GAP = 75 * 60_000;
export type Side = number | null;

/** Сторони першого раунду: [a, b, a, b, ...]. Якщо команд не ступінь двійки, хтось іде далі без матчу, і такі пари рознесено по сітці. */
export function firstRound(teams: number[], random?: () => number): Side[] {
  if (teams.length < MIN_TEAMS || teams.length > MAX_TEAMS || new Set(teams).size !== teams.length) throw new Error('4 to 16 different teams');
  const ids = [...teams];
  if (random) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [ids[i], ids[j]] = [ids[j]!, ids[i]!]; }
  const pairs = 2 ** Math.ceil(Math.log2(ids.length)) / 2, byes = pairs * 2 - ids.length;
  const alone = new Set(Array.from({ length: byes }, (_x, i) => Math.floor((i * pairs) / byes)));
  return Array.from({ length: pairs }, (_x, i) => [ids.shift()!, alone.has(i) ? null : ids.shift()!]).flat();
}

export type Row = Omit<Match, 'id' | 'tournament_id' | 'version'>;
/** Усі матчі від першого раунду до фіналу. */
export function buildMatches(sides: Side[], finalBo: number, start: number | null): Row[] {
  const rounds = Math.log2(sides.length), rows: Row[] = [];
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error('sides must be a power of two');
  for (let round = 1; round <= rounds; round++) for (let slot = 0; slot < sides.length / 2 ** round; slot++) {
    const a = round === 1 ? sides[slot * 2]! : null, b = round === 1 ? sides[slot * 2 + 1]! : null, bye = round === 1 && (a === null || b === null);
    rows.push({
      round, slot, best_of: round === rounds ? finalBo : 1, team_a: a ?? (bye ? b : null), team_b: bye ? null : b, starts_at: start === null || bye ? null : start + (round - 1) * ROUND_GAP,
      started_at: null, finished_at: null, status: bye ? 'done' : 'wait', score_a: null, score_b: null, maps: [], winner: bye ? a ?? b : null, how: bye ? 'bye' : '', manual: 0, saved_by: '', reason: '', faceit_id: null, faceit_url: '',
    });
  }
  return propagate(rows);
}

const CLEAR = { status: 'wait', started_at: null, finished_at: null, score_a: null, score_b: null, maps: [], winner: null, how: '', manual: 0, saved_by: '', reason: '', faceit_id: null, faceit_url: '' } as const;
/** Ставить переможців у наступні раунди. Якщо пара змінилася, старий результат матчу більше не дійсний. */
export function propagate<T extends Row>(matches: T[]): T[] {
  const out = new Map(matches.map((m) => [`${m.round}-${m.slot}`, m]));
  for (const m of [...matches].sort((x, y) => x.round - y.round)) {
    if (m.round === 1) continue;
    const from = (side: number) => out.get(`${m.round - 1}-${m.slot * 2 + side}`)?.winner ?? null, team_a = from(0), team_b = from(1);
    if (team_a !== m.team_a || team_b !== m.team_b) out.set(`${m.round}-${m.slot}`, { ...m, ...CLEAR, maps: [], team_a, team_b });
  }
  return matches.map((m) => out.get(`${m.round}-${m.slot}`)!);
}
/** Замінює один матч і веде переможця далі. lost: пізніші матчі, які вже почалися або зіграні й тепер скинуті. */
export function change<T extends Row>(matches: T[], next: T) {
  const after = propagate(matches.map((m) => (m.round === next.round && m.slot === next.slot ? next : m)));
  return { after, lost: matches.filter((m, i) => m.round > next.round && m.status !== 'wait' && after[i]!.status === 'wait') };
}
