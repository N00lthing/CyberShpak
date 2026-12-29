// Готові моменти турніру. Кожен складається тими самими діями, що й на сайті: реєстрація, чекін, групи, рахунки.
export type Role = 'guest' | 'player' | 'judge' | 'captain' | 'club';
export type Post = (path: string, body?: Record<string, string>, as?: Role) => Promise<unknown>;
export type Tools = { post: Post; sql: (q: string) => void; one: (q: string) => number };
export type Scene = { id: string; game: 'hs' | 'cs2'; name: string; about: string; role: Role; path: string; make: (t: Tools) => Promise<unknown> };

const HS = '/t/battlegrounds-1', CS = '/t/cs2-1', club = '/club/battlegrounds-1';
const fill = (t: Tools, what: string, next = HS) => t.post('/dev/fill', { what, next }, 'guest');
const time = (t: Tools, to: string, next = HS) => t.post('/dev/time', { to, next }, 'guest');
const join = (t: Tools) => t.post(`${HS}/register`, { region: 'on', rules: 'on', email: '' }, 'player');
const live = async (t: Tools) => {
  await join(t); await fill(t, 'join'); await time(t, 'checkin'); await t.post(`${HS}/checkin`, {}, 'player'); await fill(t, 'check'); await time(t, 'closed');
  await t.post(`${club}/groups`, { what: 'make' }, 'club'); await t.post(`${club}/groups`, { what: 'start' }, 'club'); await time(t, '10');
};
const play = async (t: Tools, n: number) => { for (let i = 0; i < n; i++) { await fill(t, 'play'); await time(t, '10'); } };
const lobby = async (t: Tools) => { const g = t.one("SELECT id FROM games WHERE stage = 'A' AND status = 'wait' ORDER BY no LIMIT 1"); if (g) await t.post(`/judge/battlegrounds-1/${g}/lobby`, {}, 'club'); };
const final = async (t: Tools) => {
  await live(t); await play(t, 3);
  const judge = t.one("SELECT e.id FROM entries e JOIN seats s ON s.entry_id = e.id WHERE e.grp = 'A' GROUP BY e.id ORDER BY sum(s.points) DESC LIMIT 1");
  await t.post(`${club}/final`, { judge: String(judge) }, 'club');
};
const bracket = async (t: Tools) => { await fill(t, 'cs2:teams', CS); await fill(t, 'cs2:bracket', CS); };
const cup = async (t: Tools) => { await bracket(t); await time(t, 'begin', CS); await fill(t, 'cs2:start', CS); };

export const SCENES: Scene[] = [
  { id: 'hs-open', game: 'hs', name: 'Реєстрація', about: 'Гість бачить турнір і вільні місця', role: 'guest', path: HS, make: async (t) => { await fill(t, 'join'); t.sql("DELETE FROM entries WHERE tournament_id = (SELECT id FROM tournaments WHERE slug = 'battlegrounds-1') AND (state = 'reserve' OR id IN (SELECT id FROM entries WHERE judge IS NULL AND tournament_id = (SELECT id FROM tournaments WHERE slug = 'battlegrounds-1') ORDER BY id DESC LIMIT 5) OR user_id = (SELECT id FROM users WHERE bnet_id = 'demo-marko'))"); } },
  { id: 'hs-checkin', game: 'hs', name: 'Чекін', about: 'Гравець відмічається перед початком', role: 'player', path: '/my/battlegrounds-1', make: async (t) => { await join(t); await fill(t, 'join'); await time(t, 'checkin'); } },
  { id: 'hs-player', game: 'hs', name: 'Група грає', about: 'Гравець бачить своє лобі й очки', role: 'player', path: '/my/battlegrounds-1', make: async (t) => { await live(t); await play(t, 1); await lobby(t); } },
  { id: 'hs-judge', game: 'hs', name: 'Лобі судді', about: 'Суддя збирає гравців і вносить місця', role: 'judge', path: '/judge/battlegrounds-1', make: async (t) => { await live(t); await play(t, 1); await lobby(t); } },
  { id: 'hs-final', game: 'hs', name: 'Фінал', about: 'Глядач стежить за таблицею', role: 'guest', path: `${HS}/table`, make: async (t) => { await final(t); await play(t, 1); } },
  { id: 'hs-end', game: 'hs', name: 'Підсумок', about: 'Переможець і всі місця', role: 'guest', path: `${HS}/table`, make: async (t) => { await final(t); await play(t, 3); await t.post(`${club}/finish`, {}, 'club'); } },
  { id: 'hs-club', game: 'hs', name: 'Клуб готує турнір', about: 'Заявки, запасні й судді', role: 'club', path: `${club}/entries`, make: async (t) => { await join(t); await fill(t, 'join'); } },
  { id: 'cs2-open', game: 'cs2', name: 'Набір команд', about: 'Гість бачить команди й вільні місця', role: 'guest', path: CS, make: async (t) => { await fill(t, 'cs2:short', CS); t.sql("DELETE FROM teams WHERE faceit_id IN ('demo-team-6', 'demo-team-7', 'demo-team-8') AND tournament_id = (SELECT id FROM tournaments WHERE slug = 'cs2-1')"); await fill(t, 'cs2:seekers', CS); } },
  { id: 'cs2-captain', game: 'cs2', name: 'Перед матчем', about: 'Капітан бачить суперника й час', role: 'captain', path: '/my/cs2-1', make: async (t) => { await bracket(t); await time(t, 'soon', CS); } },
  { id: 'cs2-live', game: 'cs2', name: 'Сітка наживо', about: 'Глядач стежить за матчами', role: 'guest', path: `${CS}/bracket`, make: async (t) => { await cup(t); await fill(t, 'cs2:play', CS); await time(t, '60', CS); await time(t, '10', CS); await fill(t, 'cs2:start', CS); } },
  { id: 'cs2-night', game: 'cs2', name: 'Клуб веде вечір', about: 'Один матч без рахунку, клуб вносить його сам', role: 'club', path: '/club/cs2-1/night', make: async (t) => { await cup(t); await time(t, '60', CS); await fill(t, 'cs2:await', CS); } },
  { id: 'cs2-end', game: 'cs2', name: 'Підсумок', about: 'Команда, що перемогла', role: 'guest', path: CS, make: async (t) => { await cup(t); for (let i = 0; i < 3; i++) { await fill(t, 'cs2:play', CS); await time(t, '60', CS); } await t.post('/club/cs2-1/finish', {}, 'club'); } },
];
