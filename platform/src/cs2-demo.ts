// Панель «Тест» для CS2: вигадані відповіді FACEIT ідуть тим самим шляхом, що й справжні. Жодного запиту в мережу.
import { applyFaceit, addSeeker, loadCupById, makeBracket, publishBracket } from './cup-store.ts';
import { ROSTER, type Cup, type Match } from './cup.ts';
import type { FaceitMatch, FaceitTeam, Payload } from './faceit.ts';
import { Oops, type User } from './store.ts';

const TEAMS = ['Нічна зміна', 'Late Rotate', 'Сусіди знизу', 'Second Site', 'П’ять хвилин', 'Quiet Steps', 'Останній раунд', 'Eco Friends', 'Дев’ятий поверх', 'Smoke Break', 'Тихий двір', 'Spare Knife', 'Вечірній рейс', 'Half Buy', 'Ранкова кава', 'Last Bullet'];
const NICKS = ['vitrolom', 'marko_k', 'sonce7', 'tykhyi', 'dzvin', 'lanka', 'beznazvy', 'orbita', 'kava0k', 'zirka', 'pivnich', 'hroza', 'mriyka', 'yavir', 'krokus', 'nolik'];
const MAPS = ['Mirage', 'Nuke', 'Inferno'];
const BOSS: User = { id: 0, bnet_id: '', battletag: 'Клуб#0', email: '', rotaract: '', is_admin: 1, faceit_id: null, faceit_name: '' };
export const DEMO_STEPS = ['teams', 'short', 'bracket', 'start', 'play', 'await', 'stale', 'seekers'] as const;
export type DemoStep = (typeof DEMO_STEPS)[number];

const team = (i: number, size: number = ROSTER): FaceitTeam => ({ id: `demo-team-${i + 1}`, name: TEAMS[i]!, url: '', players: Array.from({ length: size === ROSTER && i % 3 === 0 ? 6 : size }, (_x, k) => ({ id: `demo-${i + 1}-${k + 1}`, nickname: `${NICKS[(i * 5 + k) % NICKS.length]}${i * 5 + k >= NICKS.length ? i : ''}`, level: ((i * 3 + k * 2) % 9) + 2, captain: +(k === 0), sub: +(k >= ROSTER) })) });
const same = (c: Cup): FaceitTeam[] => c.teams.filter((t) => t.faceit_id).map((t) => ({ id: t.faceit_id!, name: t.name, url: t.faceit_url, players: c.members(t.id).map((m) => ({ id: m.faceit_id ?? '', nickname: m.nickname, level: m.level, captain: m.captain, sub: m.sub })) }));
const payload = (teams: FaceitTeam[], matches: FaceitMatch[] = []): Payload => ({ name: 'Demo', starts: null, locked: false, teams, matches });
function game(c: Cup, m: Match, status: 'live' | 'await' | 'done'): FaceitMatch {
  const a = c.team(m.team_a)!.faceit_id, b = c.team(m.team_b)!.faceit_id, start = m.started_at ?? c.now, won = Math.random() < 0.5, small = () => Math.floor(Math.random() * 12);
  const one = (map: string, w: boolean) => (w ? { map, a: 13, b: small() } : { map, a: small(), b: 13 });
  const maps = status !== 'done' ? [] : m.best_of === 1 ? [one(MAPS[m.slot % 3]!, won)] : [one(MAPS[0]!, won), one(MAPS[1]!, !won), one(MAPS[2]!, won)];
  const score: [number, number] | null = !maps.length ? null : m.best_of === 1 ? [maps[0]!.a, maps[0]!.b] : won ? [2, 1] : [1, 2];
  return { id: `demo-match-${m.id}`, url: '', round: m.round, group: 1, best_of: m.best_of, a, b, status, score, maps, winner: status === 'done' ? (won ? a : b) : null, starts_at: m.starts_at, started_at: start, finished_at: status === 'live' ? null : c.now };
}
export async function demoStep(db: D1Database, c: Cup, step: DemoStep, now = c.now) {
  const again = () => loadCupById(db, c.t.id, c.now), next = () => c.allMatches.filter((m) => m.status !== 'done' && !m.manual && c.team(m.team_a)?.faceit_id && c.team(m.team_b)?.faceit_id);
  const round = () => { const list = next(), n = Math.min(...list.map((m) => m.round)); if (!list.length) throw new Oops('Немає матчів, які можна зіграти.', 'There are no matches to play.', 409); return list.filter((m) => m.round === n); };
  switch (step) {
    case 'teams': case 'short': {
      if (!c.t.faceit_id) throw new Oops('Спершу додайте посилання на FACEIT.', 'Add the FACEIT link first.', 409);
      // Місця, які зайняли додані вручну або зняті команди, не займаємо.
      const own = c.teams.filter((t) => !t.faceit_id).length, out = new Set(c.allTeams.filter((t) => t.state === 'out').map((t) => t.faceit_id));
      const list = TEAMS.map((_x, i) => team(i, step === 'short' && i === 2 ? 3 : ROSTER)).filter((t) => !out.has(t.id)).slice(0, c.t.places - own);
      await applyFaceit(db, c, payload(list)); return;
    }
    case 'bracket': await makeBracket(db, c, BOSS, 'random'); await publishBracket(db, await again(), BOSS); return;
    case 'start': {
      if (c.t.bracket_at === null) throw new Oops('Спершу опублікуйте сітку.', 'Publish the bracket first.', 409);
      await db.prepare("UPDATE tournaments SET status = 'live' WHERE id = ? AND status = 'open'").bind(c.t.id).run();
      await applyFaceit(db, c, payload(same(c), round().map((m) => game(c, m, 'live')))); return;
    }
    case 'play': await applyFaceit(db, c, payload(same(c), round().map((m) => game(c, m, 'done')))); return;
    case 'await': await applyFaceit(db, c, payload(same(c), [game(c, round()[0]!, 'await')])); return;
    case 'stale': await db.prepare("UPDATE tournaments SET sync_at = ?, sync_error = 'down' WHERE id = ?").bind(now - 25 * 60_000, c.t.id).run(); return;
    case 'seekers': for (const [i, [nickname, level, role]] of ([['pivdenyi', 7, 'awp'], ['olha_s', 4, 'any'], ['zorro', null, 'support']] as const).entries()) await addSeeker(db, c, { hash: `demo-${i}`, user: null, nickname, level, role, contact: `Discord: demo_${nickname}` });
  }
}
