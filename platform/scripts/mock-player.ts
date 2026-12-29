// Макети гостя й гравця: кожен стан із docs/cs2.md, розділи 1-8.
import * as cp from '../src/ui/cs2-player.ts';
import * as pl from '../src/ui/player.ts';
import type { Cup } from '../src/cup.ts';
import { Full, type Listed, type Mine } from '../src/store.ts';
import type { View } from '../src/ui/layout.ts';
import { cup, MIN, seekers, START, tournament, user, view, type CupOpts, type Screen } from './mock-data.ts';

const H = 60 * MIN, me = { user: user() }, en = { lang: 'en' as const };
const LONG = ['Команда з дуже довгою назвою, яка не вміщується', 'Supercalifragilisticexpialidocious', 'Нічна зміна студентського гуртожитку №14', 'A', 'П’ять хвилин', 'Quiet Steps', 'Останній раунд', 'Eco Friends'];
const live = (o: CupOpts & { stage: 1 | 2 | 3 }) => cup({ teams: 8, now: START + [0, 40, 100, 190][o.stage]! * MIN, ...o, t: { status: 'live', sync_at: START + [0, 39, 99, 189][o.stage]! * MIN, ...o.t } });
const end = (o: CupOpts = {}) => cup({ teams: 8, stage: 4, now: START + 30 * H, ...o, t: { status: 'finished', ...o.t } });
const pre = (o: CupOpts = {}) => cup({ teams: 8, stage: 0, ...o });
const listed = (o: Partial<Listed>): Listed => ({ ...tournament(), taken: 5, waiting: 0, no_judge: 0, checked: 0, ...o });
const hs = { game: 'hs' as const, faceit_url: '', faceit_id: null, places: 16, reserves: 2 };
const LIST = [listed({}), listed({ ...hs, id: 2, slug: 'battlegrounds-1', title: 'Battlegrounds №1', title_en: 'Battlegrounds #1', starts_at: START + 7 * 24 * H, taken: 11 }), listed({ id: 3, slug: 'cs2-0', title: 'CS2, пробний турнір', status: 'finished', taken: 8, starts_at: START - 60 * 24 * H })];
const mine = (game: 'hs' | 'cs2'): Mine => ({ game, slug: game, title: game === 'hs' ? 'Battlegrounds №1' : 'CS2 №1', title_en: '', status: 'open', starts_at: START, state: 'in' });

const at = (c: Cup, o: Partial<View> = {}) => view({ path: `/t/${c.t.slug}`, ...o });
const s = (id: string, name: string, html: unknown): Screen => ({ id, name, html });
const page = (id: string, name: string, c: Cup, o: Partial<View> = {}) => s(id, name, cp.cupPage(at(c, o), c));
const teams = (id: string, name: string, c: Cup) => s(id, name, cp.teamsPage(at(c), c));
const team = (id: string, name: string, c: Cup, n: number) => s(id, name, cp.teamPage(at(c, me), c, c.team(n)!));
const sitka = (id: string, name: string, c: Cup, o: Partial<View> = {}) => s(id, name, cp.bracketPage(at(c, o), c));
const match = (id: string, name: string, c: Cup, m: number) => s(id, name, cp.matchPage(at(c), c, c.match(m)!));
const my = (id: string, name: string, c: Cup, n: number | null, o: Partial<View> = {}) => s(id, name, cp.myCup(at(c, { user: user({ faceit_id: n ? `p${n}-1` : 'nobody' }), ...o }), c, c.team(n) ?? null));
const seek = (id: string, name: string, c: Cup, o: Parameters<typeof cp.seekPage>[2] = {}) => s(id, name, cp.seekPage(at(c), c, o));

const S = seekers(), moved = { prev_start: START - 7 * 24 * H, reason: 'Дві команди попросили інший день' }, off = { status: 'cancelled' as const, reason: 'Набралося замало команд' }, old = { sync_at: START + 12 * MIN };
/** Перша пара без суперника: команда 1 чекає на півфінал. */
const bye = pre();
Object.assign(bye.match(1)!, { team_b: null, how: 'bye', status: 'done', winner: 1 });
bye.match(5)!.team_a = 1;
const manual = end();
Object.assign(manual.match(1)!, { manual: 1, saved_by: 'Клуб', reason: 'FACEIT не передав рахунок' });
const left = cup({ teams: 5 });
left.allTeams[2]!.state = 'out';

export const screens: Screen[] = [
  s('01-spysok', 'Список турнірів', pl.listPage(view(), LIST, '')),
  s('01-spysok-cs2', 'Список, фільтр CS2', pl.listPage(view({ path: '/?g=cs2' }), LIST, 'cs2')),
  s('01-porozhno-cs2', 'Турнірів CS2 немає', pl.listPage(view({ path: '/?g=cs2' }), [LIST[1]!], 'cs2')),
  page('02-daty-nemaie', 'Турнір: дати ще немає', cup({ t: { starts_at: null, faceit_url: '', faceit_id: null } })),
  page('02-bez-posylannia', 'Турнір: дата є, реєстрацію ще не відкрито', cup({ t: { faceit_url: '', faceit_id: null } })),
  page('02-reiestratsiia', 'Турнір: реєстрація відкрита', cup({ teams: 5, short: [3] })),
  page('02-reiestratsiia-persha', 'Турнір: команд ще немає', cup()),
  page('02-reiestratsiia-moia', 'Турнір: ваша команда вже тут', cup({ teams: 5 }), me),
  page('02-reiestratsiia-en', 'Турнір: реєстрація, англійською', cup({ teams: 5, short: [3] }), en),
  page('02-mists-nemaie', 'Турнір: місць немає', cup({ teams: 8, short: [6] })),
  page('02-komandy-zibrano', 'Турнір: команди зібрано, сітки ще немає', cup({ teams: 8, t: { settled_at: 1 } })),
  page('02-sitka-hotova', 'Турнір: сітка готова', pre()),
  page('02-tryvaie', 'Турнір триває', live({ stage: 1 })),
  page('02-zaversheno', 'Турнір завершено', end()),
  page('02-pereneseno', 'Турнір перенесено', cup({ teams: 5, t: moved })),
  page('02-skasovano', 'Турнір скасовано', cup({ teams: 5, t: off })),
  teams('03-komandy', 'Команди', cup({ teams: 5, short: [3] })),
  teams('03-komand-nemaie', 'Команд ще немає', cup()),
  team('03-komanda', 'Команда: склад і матчі', live({ stage: 2 }), 1),
  team('03-nepovnyi-sklad', 'Команда: неповний склад', cup({ teams: 5, short: [3] }), 3),
  team('03-komanda-vybula', 'Команду знято з турніру', left, 3),
  team('03-dovha-nazva', 'Команда з дуже довгою назвою', pre({ names: LONG }), 1),
  sitka('04-sitky-nemaie', 'Сітки ще немає', cup({ teams: 8 })),
  sitka('04-sitka-pochatok', 'Сітка до початку', pre()),
  sitka('04-sitka-chvertfinaly', 'Сітка: йдуть чвертьфінали', live({ stage: 1 }), me),
  sitka('04-sitka-final', 'Сітка: йде фінал', live({ stage: 3 })),
  sitka('04-sitka-kinets', 'Сітка: турнір завершено', end()),
  sitka('04-sitka-dovhi-nazvy', 'Сітка з дуже довгими назвами', live({ stage: 1, names: LONG })),
  sitka('04-sitka-en', 'Сітка англійською', live({ stage: 2 }), en),
  match('05-match-chas', 'Матч: час відомий', pre(), 1),
  match('05-match-nevidomyi', 'Матч: суперники ще невідомі', pre(), 5),
  match('05-match-tryvaie', 'Матч триває', live({ stage: 2 }), 5),
  match('05-match-ochikuiemo', 'Матч: очікуємо рахунок', live({ stage: 1 }), 3),
  match('05-match-zihrano', 'Матч зіграно', live({ stage: 1 }), 1),
  match('05-match-vypravleno', 'Матч: рахунок вніс клуб', manual, 1),
  match('05-match-tekhnichna', 'Матч: технічна поразка', live({ stage: 1 }), 4),
  match('05-match-bez-supernyka', 'Матч: без суперника', bye, 1),
  match('05-final-tryvaie', 'Фінал триває', live({ stage: 3 }), 7),
  match('05-final', 'Фінал зіграно, рахунок за картами', end(), 7),
  match('05-match-dovhi-nazvy', 'Матч із дуже довгими назвами', live({ stage: 1, names: LONG }), 1),
  page('06-dani-zastarily', 'Дані FACEIT застаріли: турнір', live({ stage: 1, t: old })),
  sitka('06-sitka-zastarila', 'Дані FACEIT застаріли: сітка', live({ stage: 1, t: old })),
  s('07-vkhid', 'Вхід', pl.loginPage(view(), '/', '/', true)),
  s('07-vkhid-faceit', 'Вхід через FACEIT', cp.faceitLogin(view(), '/my/cs2-1', '/t/cs2-1', true)),
  s('07-pomylka', 'Вхід не завершено', cp.faceitFailed(view(), '/', 'denied')),
  s('07-akaunt-zainiatyi', 'Акаунт FACEIT уже під’єднано', cp.faceitFailed(view(me), '/', 'taken')),
  my('07-nemaie-komandy', 'Мій турнір: акаунта немає в жодній команді', cup({ teams: 5 }), null),
  my('07-bez-faceit', 'Мій турнір: FACEIT не під’єднано', cup({ teams: 5 }), null, { user: user({ bnet_id: '1', battletag: 'Марко#2481', faceit_id: null, faceit_name: '' }) }),
  my('07-nepovnyi-sklad', 'Мій турнір: неповний склад', cup({ teams: 5, short: [3] }), 3),
  my('07-chekaiemo-sitku', 'Мій турнір: чекаємо на сітку', cup({ teams: 8 }), 1),
  my('07-nastupnyi-match', 'Мій турнір: наступний матч', pre(), 1),
  my('07-match-tryvaie', 'Мій турнір: матч триває', live({ stage: 2 }), 1),
  my('07-ochikuiemo-rakhunok', 'Мій турнір: очікуємо рахунок', live({ stage: 1 }), 5),
  my('07-supernyk-nevidomyi', 'Мій турнір: суперник ще невідомий', live({ stage: 1 }), 1),
  my('07-bez-supernyka', 'Мій турнір: перший раунд без суперника', bye, 1),
  my('07-vybuly', 'Мій турнір: команда вибула', live({ stage: 1 }), 2),
  my('07-druhe-mistse', 'Мій турнір: друге місце', end(), 8),
  my('07-peremoha', 'Мій турнір: перемога', end(), 1),
  my('07-pereneseno', 'Мій турнір: перенесено', cup({ teams: 5, t: moved }), 1),
  my('07-skasovano', 'Мій турнір: скасовано', cup({ teams: 5, t: off }), 1),
  s('07-profil', 'Профіль: два акаунти', pl.profilePage(view({ user: user({ bnet_id: '1', battletag: 'Марко#2481' }), path: '/profile' }), [mine('cs2'), mine('hs')])),
  s('07-profil-faceit', 'Профіль: лише FACEIT', pl.profilePage(view({ ...me, path: '/profile' }), [])),
  seek('08-zapys', 'Шукаю команду: запис', cup({ teams: 5 })),
  seek('08-pomylka', 'Шукаю команду: помилка у формі', cup({ teams: 5 }), { form: { nickname: 'pivdenyi', level: '7', role: 'awp', contact: '' }, error: 'Напишіть, як з вами зв’язатися.' }),
  seek('08-ochikuvannia', 'Шукаю команду: заявка чекає', cup({ teams: 5 }), { mine: S[0]! }),
  seek('08-znaideno', 'Шукаю команду: клуб знайшов', cup({ teams: 5 }), { mine: S[2]! }),
  seek('08-skasovano', 'Шукаю команду: заявку скасовано', cup({ teams: 5 }), { mine: { ...S[0]!, state: 'gone' } }),
  seek('08-zakryto', 'Шукаю команду: пошук закрито', pre()),
  s('09-hs-potriben-bnet', 'Hearthstone: реєстрація потребує Battle.net', pl.registerPage(view(me), new Full(tournament({ ...hs, title: 'Battlegrounds №1', slug: 'battlegrounds-1' }), [], [], [], [], [], view().now))),
  s('09-porozhnii-spysok', 'Турнірів ще немає', pl.listPage(view(), [], '')),
];
