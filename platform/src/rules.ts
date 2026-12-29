// Правила турніру без бази й без сторінок, щоб їх було легко перевірити тестами.
const MIN = 60_000;
export const CHECKIN_OPEN = 30 * MIN;
export const CHECKIN_CLOSE = 10 * MIN;
export const LOBBY_WAIT = 10 * MIN;
export const MIN_PLAYERS = 5;

export type Status = 'draft' | 'open' | 'live' | 'finished' | 'cancelled';
/** closed: чекін закінчився, клуб ділить гравців на групи. */
export type Phase = 'draft' | 'registration' | 'checkin' | 'closed' | 'live' | 'finished' | 'cancelled';
export type Group = 'A' | 'B' | 'S';
export type Stage = Group | 'F';

export function phase(t: { status: Status; starts_at: number | null }, now: number): Phase {
  if (t.status !== 'open') return t.status;
  if (t.starts_at === null || now < t.starts_at - CHECKIN_OPEN) return 'registration';
  return now < t.starts_at - CHECKIN_CLOSE ? 'checkin' : 'closed';
}

export const gamesIn = (stage: Stage) => (stage === 'S' ? 4 : 3);

export type Seat = { entry: number; place: number; place_to: number; points: number };

/**
 * order: гравці від першого місця до останнього.
 * ties: індекси рядків, спільних із наступним (0 означає, що 1 і 2 місце спільні).
 * Очки спільних місць діляться порівну.
 */
export function placesFrom(order: number[], ties: Iterable<number> = []): Seat[] {
  if (new Set(order).size !== order.length) throw new Error('duplicate player');
  if (order.length > 8) throw new Error('too many players');
  const tied = new Set(ties);
  const out: Seat[] = [];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && tied.has(j)) j++;
    let sum = 0;
    for (let k = i; k <= j; k++) sum += 8 - k;
    for (let k = i; k <= j; k++) out.push({ entry: order[k]!, place: i + 1, place_to: j + 1, points: sum / (j - i + 1) });
    i = j + 1;
  }
  return out;
}

export type Played = { entry: number; no: number; place: number | null; points: number | null; absent?: number | boolean };
export type Standing = { entry: number; games: (number | null)[]; total: number; firsts: number; last: number; top4: number };

/** Очки, далі перші місця, далі остання гра, далі потрапляння в топ-4. */
export function rank(entries: number[], played: Played[], games: number): Standing[] {
  const lastNo = Math.max(0, ...played.filter((p) => p.place !== null || p.absent).map((p) => p.no));
  const rows = entries.map((entry) => {
    const own = played.filter((p) => p.entry === entry);
    const row: Standing = { entry, games: Array(games).fill(null), total: 0, firsts: 0, last: 99, top4: 0 };
    for (const p of own) {
      if (p.place === null && !p.absent) continue;
      const points = p.absent ? 0 : (p.points ?? 0);
      row.games[p.no - 1] = points;
      row.total += points;
      if (p.absent || p.place === null) continue;
      if (p.place === 1) row.firsts++;
      if (p.place <= 4) row.top4++;
      if (p.no === lastNo) row.last = p.place;
    }
    return row;
  });
  return rows.sort((a, b) => b.total - a.total || b.firsts - a.firsts || a.last - b.last || b.top4 - a.top4 || a.entry - b.entry);
}

/** Поділ після чекіну: до 8 гравців одне лобі, від 9 дві групи. Судді лишаються у своїх групах. */
export function split(players: { id: number; judge: Group | null }[], random: () => number = Math.random) {
  if (players.length < MIN_PLAYERS || players.length > 16) throw new Error('5 to 16 players');
  if (players.length <= 8) return players.map((p) => ({ id: p.id, grp: 'S' as Group }));
  const half = Math.ceil(players.length / 2);
  const out = players.filter((p) => p.judge === 'A' || p.judge === 'B').map((p) => ({ id: p.id, grp: p.judge as Group }));
  const rest = players.filter((p) => p.judge !== 'A' && p.judge !== 'B').map((p) => p.id);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  let a = out.filter((p) => p.grp === 'A').length;
  for (const id of rest) out.push({ id, grp: a < half ? (a++, 'A') : 'B' });
  return out;
}

// ---------- час у Києві
const TZ = 'Europe/Kyiv';
const parts = (ms: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
export const kyivParts = parts;
/** Дата й час за Києвом у мілісекунди UTC, з урахуванням літнього часу. */
export function fromKyiv(date: string, time: string): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) return null;
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wall)) return null;
  for (const h of [2, 3]) {
    const ms = wall - h * 60 * MIN, p = parts(ms);
    if (p.date === date && p.time === time) return ms;
  }
  return null;
}
