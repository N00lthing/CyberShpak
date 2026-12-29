// FACEIT Data API v4 (https://docs.faceit.com/docs/data-api/data). Усе, що приходить, перевіряємо й обрізаємо.
// Не підтверджено документацією й не перевірено наживо, бо ключа ще немає: префікс Bearer, назви faction1/faction2, значення статусів, секунди чи мілісекунди.
import type { MapScore } from './cup.ts';

const API = 'https://open.faceit.com/data/v4';
export type FaceitFail = 'key' | 'missing' | 'busy' | 'down';
export class FaceitError extends Error { code: FaceitFail; constructor(code: FaceitFail) { super(code); this.code = code; } }
export type FaceitPlayer = { id: string; nickname: string; level: number | null; captain: number; sub: number };
export type FaceitTeam = { id: string; name: string; url: string; players: FaceitPlayer[] };
/** a, b, winner: ID команд FACEIT. off: матч скасовано. */
export type FaceitMatch = {
  id: string; url: string; round: number; group: number; best_of: number; a: string | null; b: string | null; status: 'wait' | 'live' | 'await' | 'done' | 'off';
  score: [number, number] | null; maps: MapScore[]; winner: string | null; starts_at: number | null; started_at: number | null; finished_at: number | null;
};
export type Payload = { name: string; starts: number | null; locked: boolean; teams: FaceitTeam[]; matches: FaceitMatch[] };
export type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

const HOSTS = ['faceit.com', 'www.faceit.com'];
const web = (s: unknown): URL | null => { try { const u = new URL(String(s)); return u.protocol === 'https:' && HOSTS.includes(u.hostname) && !u.port && !u.username ? u : null; } catch { return null; } };
/** ID з посилання на кшталт https://www.faceit.com/uk/championship/<uuid>/назва. Форму посилання взято з відомих адрес, не з документації. */
export const championshipId = (url: string) => web(url)?.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?championships?\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/|$)/i)?.[1]!.toLowerCase() ?? null;

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : {});
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const str = (x: unknown, max = 80) => (typeof x === 'string' ? x.replace(/\p{Cc}/gu, '').trim().slice(0, max) : '');
const int = (x: unknown, lo: number, hi: number) => { const n = typeof x === 'number' || (typeof x === 'string' && x.trim()) ? Number(x) : NaN; return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
/** Секунди чи мілісекунди: документація каже лише int64. */
const ms = (x: unknown) => { const n = int(x, 1, 1e14); return n === null ? null : n < 1e11 ? n * 1000 : n; };
const link = (x: unknown) => web(str(x, 300).replace('{lang}', 'uk'))?.href ?? '';
const mapName = (x: unknown) => { const s = str(x, 30).replace(/^de_/, ''); return s && s[0]!.toUpperCase() + s.slice(1); };

function match(raw: unknown): FaceitMatch | null {
  const m = obj(raw), id = str(m.match_id), teams = obj(m.teams), keys = 'faction1' in teams && 'faction2' in teams ? ['faction1', 'faction2'] : Object.keys(teams).slice(0, 2);
  if (!id) return null;
  const side = (i: number) => str(obj(teams[keys[i] ?? '']).faction_id) || null, a = side(0), b = side(1);
  const pair = (x: unknown): [number, number] | null => { const o = obj(x), p = int(o[keys[0]!], 0, 99), q = int(o[keys[1]!], 0, 99); return p === null || q === null ? null : [p, q]; };
  const res = obj(m.results), picks = arr(obj(obj(m.voting).map).pick), sum = pair(res.score);
  const maps = arr(m.detailed_results).slice(0, 5).flatMap((x, i) => { const f = obj(obj(x).factions), s = pair({ [keys[0]!]: obj(f[keys[0]!]).score, [keys[1]!]: obj(f[keys[1]!]).score }); return s ? [{ map: mapName(picks[i]), a: s[0], b: s[1] }] : []; });
  const best_of = [1, 3, 5].find((n) => n === int(m.best_of, 1, 5)) ?? 1, score: [number, number] | null = best_of === 1 && maps[0] ? [maps[0].a, maps[0].b] : sum;
  const won = str(res.winner), winner = won && won === keys[0] ? a : won && won === keys[1] ? b : won && (won === a || won === b) ? won : null;
  const st = str(m.status).toUpperCase(), over = st === 'FINISHED' || st === 'MANUAL_RESULT' || (ms(m.finished_at) !== null && !!winner);
  const status = /^(CANCELL?ED|ABORTED)$/.test(st) ? 'off' : over ? (winner && score && score[0] !== score[1] ? 'done' : 'await') : st === 'ONGOING' || st === 'PAUSED' ? 'live' : 'wait';
  return { id, url: link(m.faceit_url), round: int(m.round, 1, 20) ?? 1, group: int(m.group, 1, 99) ?? 1, best_of, a, b, status, score, maps, winner: status === 'done' ? winner : null, starts_at: ms(m.scheduled_at), started_at: ms(m.started_at), finished_at: ms(m.finished_at) };
}

export async function fetchChampionship(key: string, id: string, fetcher: Fetcher = (u, i) => fetch(u, i)): Promise<Payload> {
  const signal = AbortSignal.timeout(8000);
  const get = async (path: string) => {
    let r: Response;
    try { r = await fetcher(`${API}/championships/${encodeURIComponent(id)}${path}`, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' }, signal }); } catch { throw new FaceitError('down'); }
    if (!r.ok) { await r.body?.cancel(); throw new FaceitError(r.status === 401 || r.status === 403 ? 'key' : r.status === 404 ? 'missing' : r.status === 429 ? 'busy' : 'down'); }
    try { return obj(await r.json()); } catch { throw new FaceitError('down'); }
  };
  /** shortcut: до 100 команд і 300 матчів, більше потребує черги запитів. */
  const pages = async (path: string, limit: number, max: number) => {
    const out: unknown[] = [];
    for (let i = 0; i < max; i++) { const x = await get(`${path}${path.includes('?') ? '&' : '?'}offset=${i * limit}&limit=${limit}`); if (!Array.isArray(x.items)) throw new FaceitError('down'); out.push(...x.items); if (x.items.length < limit) break; }
    return out;
  };
  const [head, subs, games] = await Promise.all([get(''), pages('/subscriptions', 10, 10), pages('/matches?type=all', 100, 3)]);
  // У заявці лежать лише ID гравців: імена й рівні беремо зі складу команди та матчів.
  const known = new Map<string, { name: string; level: number | null }>();
  const learn = (pid: string, name: string, level: number | null) => { if (pid) known.set(pid, { name: name || known.get(pid)?.name || '', level: level ?? known.get(pid)?.level ?? null }); };
  for (const s of subs) for (const x of arr(obj(obj(s).team).members)) { const u = obj(x); learn(str(u.user_id), str(u.nickname, 40), int(u.skill_level, 1, 10)); }
  for (const g of games) for (const t of Object.values(obj(obj(g).teams))) for (const x of [...arr(obj(t).roster), ...arr(obj(t).substitutes)]) { const u = obj(x); learn(str(u.player_id), str(u.nickname, 40), int(u.game_skill_level, 1, 10)); }
  const teams = new Map<string, FaceitTeam>();
  for (const s of subs) {
    const o = obj(s), t = obj(o.team), tid = str(t.team_id), leads = [str(o.leader), str(t.leader)].filter(Boolean), seen = new Set<string>();
    if (!tid) continue;
    const list = (x: unknown, sub: number, max: number) => arr(x).map((y) => str(y)).filter((p) => p && !seen.has(p) && seen.add(p)).slice(0, max).map((p) => { const k = known.get(p); return { id: p, nickname: k?.name || `#${p.slice(0, 6)}`, level: k?.level ?? null, captain: 0, sub }; });
    const players = [...list(o.roster, 0, 7), ...list(o.substitutes, 1, 5)], cap = leads.map((l) => players.find((p) => p.id === l || p.nickname === l)).find(Boolean);
    if (cap) cap.captain = 1;
    teams.set(tid, { id: tid, name: str(t.name, 60) || str(t.nickname, 60) || `#${tid.slice(0, 6)}`, url: link(t.faceit_url), players });
  }
  return { name: str(head.name), starts: ms(head.championship_start), locked: head.subscriptions_locked === true, teams: [...teams.values()], matches: games.map(match).filter((m) => m !== null).sort((x, y) => x.group - y.group || x.round - y.round) };
}
