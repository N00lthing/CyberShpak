// Макети екранів клубу для CS2 (docs/cs2.md, розділи 9-15).
import { clubBracket, clubNight, clubSeekers, clubTeams, cupMovePage, scorePage } from '../src/ui/cs2-club.ts';
import { clubList, editPage } from '../src/ui/club.ts';
import type { Listed } from '../src/store.ts';
import { START, MIN, club, cup, matches, seekers, tournament, view, type CupOpts, type Screen } from './mock-data.ts';

const DAY = 1440 * MIN, v = view({ user: club }), en = view({ user: club, lang: 'en' });
const LONG = ['Товариство нічних снайперів з Холодної Гори', 'Непереможні черепахи Північної Салтівки', 'TheVeryLongTeamNameWithoutAnySpacesInside', 'Second Site', 'П’ять хвилин', 'Quiet Steps', 'Останній раунд', 'Eco Friends'];
const draft = tournament({ title: '', title_en: '', starts_at: null, faceit_url: '', faceit_id: null, rules_ua: '', rules_en: '', prizes_ua: '', prizes_en: '', donate_url: '' });
const set = { settled_at: START - 2 * DAY, sync_at: START - 2 * DAY }, live = { status: 'live' as const, sync_at: START + 39 * MIN }, night = START + 40 * MIN;
const manual = (o: CupOpts) => { const c = cup(o); c.allTeams[2]!.faceit_id = null; c.allTeams[2]!.faceit_url = ''; return c; };
const out = (o: CupOpts) => { const c = manual(o); c.allTeams[4]!.state = 'out'; return c; };
const pairs = (n: number, o: CupOpts = {}) => { const c = cup({ teams: n, stage: 0, ...o, t: { ...set, bracket_at: null, ...o.t } }); if (n === 6) { const [, , x, y] = c.allMatches; x!.team_b = null; y!.team_a = 6; y!.team_b = null; for (const m of [x!, y!]) { m.how = 'bye'; m.winner = m.team_a; m.status = 'done'; } } return c; };
const run = (stage: 0 | 1 | 2 | 3 | 4, now: number, o: CupOpts = {}) => cup({ teams: 8, stage, now, ...o, t: { ...set, ...live, sync_at: now - 2 * MIN, ...o.t } });
const log = [{ game_id: null, match_id: 1, actor: 'Клуб', what_ua: 'Виправляє рахунок 9 : 13 на 13 : 9: сторони переплутано', what_en: 'Corrects the score 9 : 13 to 13 : 9: sides were swapped', at: START + 52 * MIN }, { game_id: null, match_id: 1, actor: 'FACEIT', what_ua: 'Рахунок 9 : 13', what_en: 'Score 9 : 13', at: START + 46 * MIN }];
const list: Listed[] = [
  { ...tournament({ id: 3, slug: 'cs2-2', title: 'CS2 №2', starts_at: null, status: 'open' }), taken: 0 }, { ...tournament({ settled_at: 1 }), taken: 8 },
  { ...tournament({ id: 2, slug: 'battlegrounds-1', title: 'Battlegrounds №1', game: 'hs', places: 16 }), taken: 11 }, { ...tournament({ id: 4, slug: 'cs2-0', title: 'CS2, проба', starts_at: START - 60 * DAY, status: 'finished' }), taken: 8 },
].map((t) => ({ ...t, waiting: 0, no_judge: t.game === 'hs' ? 1 : 0, checked: 0 }));
const r1 = run(1, night), r2 = run(2, START + 100 * MIN), r3 = run(3, START + 200 * MIN), r4 = run(4, START + 300 * MIN);
const S = (id: string, name: string, html: unknown): Screen => ({ id, name, html });

export const screens: Screen[] = [
  S('09-klub-spysok', 'Турніри клубу, дві гри', clubList(v, list, '')),
  S('09-novyi-hs', 'Новий турнір, обрано Hearthstone', editPage(v, { ...draft, game: 'hs', places: 16, reserves: 2 }, null)),
  S('09-novyi', 'Новий турнір CS2', editPage(v, draft, null)),
  S('09-khybne-posylannia', 'Хибне посилання FACEIT', editPage(v, { ...tournament(), faceit_url: 'https://www.faceit.com/uk/players/demo' }, null, 'Це посилання не веде на чемпіонат FACEIT. Відкрийте сторінку чемпіонату й скопіюйте її адресу.')),
  S('09-bez-kliucha', 'Чернетка готова, ключа FACEIT немає', editPage(v, tournament(), cup({ t: { status: 'draft' } }), '', { key: false })),
  S('09-opublikovano', 'Налаштування опублікованого турніру', editPage(v, tournament(), cup({ teams: 5 }))),
  S('10-porozhno', 'Команд ще немає', clubTeams(v, cup(), {})),
  S('10-komandy', 'Набір триває, є неповний склад', clubTeams(v, cup({ teams: 6, short: [3], seekers: seekers(), t: { sync_at: START - 5 * DAY - 8 * MIN } }), { sel: 3 })),
  S('10-zibrano', 'Усі місця зайнято, можна закрити набір', clubTeams(v, cup({ teams: 8, t: { sync_at: START - 5 * DAY - 8 * MIN } }), {})),
  S('10-zakryto', 'Набір закрито, є команда від клубу', clubTeams(v, manual({ teams: 8, t: set }), { sel: 3 })),
  S('10-dodaty', 'Додати команду вручну', clubTeams(v, cup({ teams: 5 }), { add: true })),
  S('10-dodaty-pomylka', 'Помилка у складі команди', clubTeams(v, cup({ teams: 5 }), { add: true, error: 'Нік Marko_k уже є в команді «Нічна зміна».', form: { name: 'Нова п’ятірка', nick0: 'Marko_k', lvl0: '7' } })),
  S('10-zniato', 'Команду знято', clubTeams(v, out({ teams: 6 }), { sel: 5 })),
  S('10-bez-kliucha', 'Немає ключа FACEIT', clubTeams(v, manual({ teams: 3 }), { key: false })),
  S('10-nemaie-chempionatu', 'FACEIT не знає чемпіонату', clubTeams(v, cup({ t: { sync_error: 'missing' } }), {})),
  S('10-faceit-movchyt', 'FACEIT не відповідає', clubTeams(v, cup({ teams: 5, t: { sync_error: 'down', sync_at: START - 5 * DAY - 95 * MIN } }), {})),
  S('10-zabahato-zapytiv', 'FACEIT просить зачекати', clubTeams(v, cup({ teams: 5, t: { sync_error: 'busy', sync_at: START - 5 * DAY - 15 * MIN } }), {})),
  S('10-dovhi-nazvy', 'Довгі назви команд', clubTeams(v, cup({ teams: 8, short: [1], names: LONG }), { sel: 1 })),
  S('11-bez-komandy', 'Гравці без команди', clubSeekers(v, cup({ teams: 6, short: [3], seekers: seekers() }), {})),
  S('11-znaideno', 'Команду для гравця знайдено', clubSeekers(v, cup({ teams: 6, seekers: seekers() }), { sel: 3 })),
  S('11-porozhno', 'Записів ще немає', clubSeekers(v, cup({ teams: 4 }), {})),
  S('12-zamalo', 'Команд замало для сітки', clubBracket(v, cup({ teams: 3 }))),
  S('12-sklasty', 'Скласти пари', clubBracket(v, cup({ teams: 8, t: set }))),
  S('12-pary', 'Перевірка пар і часу', clubBracket(v, pairs(8))),
  S('12-pomylka', 'Команда стоїть двічі', clubBracket(v, pairs(8), 'Команда «Нічна зміна» стоїть у двох парах. Кожна команда має стояти один раз.')),
  S('12-bez-supernyka', 'Шість команд: дві без суперника', clubBracket(v, pairs(6))),
  S('12-inshi-pary', 'Пари на FACEIT інші', clubBracket(v, pairs(8, { t: { sync_error: 'pairs' } }))),
  S('12-opublikovano', 'Сітку опубліковано', clubBracket(v, cup({ teams: 8, stage: 0, t: set }))),
  S('13-do-pochatku', 'Вечір турніру до початку', clubNight(v, cup({ teams: 8, short: [3], stage: 0, now: START - 60 * MIN, t: { ...set, sync_at: START - 65 * MIN } }))),
  S('13-vechir', 'Вечір турніру: є матч без рахунку', clubNight(v, r1)),
  S('13-usi-hraiut', 'Усе йде за планом', clubNight(v, r2)),
  S('13-zastarilo', 'Дані FACEIT застаріли', clubNight(v, run(1, night, { t: { sync_at: START + 10 * MIN, sync_error: 'down' } }))),
  S('13-vechir-en', 'Вечір турніру англійською', clubNight(en, r1)),
  S('14-rakhunok', 'Внести рахунок вручну', scorePage(v, r1, r1.match(3)!)),
  S('14-final', 'Рахунок фіналу до двох перемог', scorePage(v, r3, r3.match(7)!)),
  S('14-vypravyty', 'Виправити рахунок, історія', scorePage(v, run(1, night, { log }), matches(1)[0]!)),
  S('14-poperedzhennia', 'Зміниться наступна пара', scorePage(v, r2, r2.match(1)!, { warn: true, form: { version: '0', kind: 'score', a: '9', b: '13', why: 'Сторони переплутано' } })),
  S('14-konflikt', 'Рахунок щойно змінив хтось інший', scorePage(v, r1, r1.match(1)!, { error: 'Рахунок щойно змінив хтось інший. Ваші зміни не збережено. Перевірте рахунок і збережіть ще раз.' })),
  S('14-dovhi-nazvy', 'Рахунок із довгими назвами', scorePage(v, run(1, night, { names: LONG }), matches(1)[0]!)),
  S('15-zavershyty', 'Усі матчі зіграно', clubNight(v, r4)),
  S('15-zaversheno', 'Турнір завершено', clubNight(v, run(4, START + 400 * MIN, { t: { status: 'finished' } }))),
  S('15-perenesty', 'Перенести або скасувати', cupMovePage(v, cup({ teams: 8, stage: 0 }))),
  S('15-perenesty-en', 'Перенести, англійською', cupMovePage(en, cup({ teams: 6 }))),
];
