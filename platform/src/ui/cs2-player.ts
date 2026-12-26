// CS2: сторінки гостя й гравця. Реєстрація команд живе на FACEIT, тут склад, розклад, сітка й рахунки.
import { html, nb, page, svg, time, when, type Kid, type View } from './layout.ts';
import { crowd, emptyWire, sitters } from './birds.ts';
import { act, band, body, card, field, h2, h3, hero, info, link, list, more, now, p, row, select, steps, tag, text, title, two } from './parts.ts';
import { bracket, cs, cupLine, cupWire, finalScore, formatName, freshness, mapsList, matchName, offNote, out, roleName, rosterList, roundName, score, sideName, staleNote, stateText, teamsN, teamWire, tie, versus } from './cs2-parts.ts';
import { INSTAGRAM, donate, rules } from './player.ts';
import { ROLES, ROSTER, type Cup, type Match, type Seeker, type Team } from '../cup.ts';

const at = (c: Cup) => `/t/${c.t.slug}`;
const reasonOf = (v: View, c: Cup) => v._(`Причина від клубу: ${c.t.reason}`, `Reason from the club: ${c.t.reason}`);
const others = (v: View, kind: '' | 'o' = '') => link('/', v._('Інші турніри', 'Other tournaments'), kind);
const write = (v: View) => out(INSTAGRAM, v._('Написати клубу', 'Contact the club'), 'o');
const live = (c: Cup) => ['join', 'full', 'set', 'bracket', 'live'].includes(c.phase);
const matchBtn = (v: View, m: Match, kind: '' | 'o' = '') => (m.faceit_url && m.team_a && m.team_b ? out(m.faceit_url, v._('Матч на FACEIT', 'Match on FACEIT'), kind) : '');
/** Перший раунд, у якому ще є незіграні матчі. */
const openRound = (c: Cup) => { const i = c.rounds.findIndex((r) => r.some((m) => m.status !== 'done')); return i < 0 ? c.rounds.length : i + 1; };
/** Шукати команду можна, доки клуб не закрив набір. */
const seeking = (c: Cup) => ['soon', 'join', 'full'].includes(c.phase);
const ties = (v: View, c: Cup, ms: Match[], me?: Team) => html`<div class="ties-list">${ms.map((m) => tie(v, c, m, me))}</div>`;

const timetable = (v: View, c: Cup) => {
  const x: [string, string][] = c.t.bracket_at === null
    ? c.t.starts_at === null ? [] : [[time(c.t.starts_at), v._('Перші матчі', 'First matches')]]
    : c.rounds.map((r, i) => { const s = Math.min(...r.map((m) => m.starts_at ?? Infinity)); return [Number.isFinite(s) ? time(s) : v._('Згодом', 'Later'), roundName(v, c, i + 1)]; });
  if (!x.length) return p(v._('Час оголосимо разом із датою.', 'Times will be announced with the date.'));
  return html`<dl class="times">${x.map(([a, b]) => html`<div><dt class="${/\d/.test(a) ? '' : 'word'}">${a}</dt><dd>${nb(b)}</dd></div>`)}</dl>${c.t.bracket_at === null ? p(v._('Час решти матчів з’явиться разом із сіткою.', 'Times of the other matches will appear with the bracket.'), 'muted') : ''}`;
};
const teamRows = (v: View, c: Cup, me?: Team) => list(c.teams.map((t) => row(html`${t.name}${t.id === me?.id ? ` ${v._('(ви)', '(you)')}` : ''}`, c.short(t.id) ? v._(`У складі ${c.main(t.id).length} з ${ROSTER}`, `${c.main(t.id).length} of ${ROSTER} in the line-up`) : v._('Склад повний', 'Full line-up'), link(`${at(c)}/teams/${t.id}`, v._('Склад', 'Line-up'), 'o', true), t.id === me?.id)));
const about = (v: View, c: Cup, me?: Team) => two(html`${h2(v._('Як проходить', 'How it works'))}${p(v._(`Грають команди по п’ятеро, до ${c.t.places} команд. Одна поразка вибиває з турніру. Матч триває одну карту, ${c.t.final_bo === 3 ? 'а фінал іде до двох перемог' : 'фінал теж'}.`, `Teams of five, up to ${c.t.places} teams. One loss knocks a team out. A match is one map${c.t.final_bo === 3 ? ', the final is best of three' : ', and so is the final'}.`), 'lead')}
${h2(v._('Розклад', 'Schedule'))}${timetable(v, c)}
<dl class="facts"><div><dt>${v._('Хто проводить', 'Who runs it')}</dt><dd>${nb(v._('Клуб «Кібер-Шпак».', 'The Cyber Shpak club.'))}</dd></div><div><dt>${v._('Де грають', 'Where it is played')}</dt><dd>${nb(v._('На FACEIT. Там команда реєструється й заходить у матч. Акаунт на цьому сайті не потрібен.', 'On FACEIT. Teams register and join matches there. You do not need an account on this site.'))}</dd></div><div><dt>${v._('Призи', 'Prizes')}</dt><dd>${text(v.lang === 'en' ? c.t.prizes_en : c.t.prizes_ua)}</dd></div></dl>
${more(v._('Команди', 'Teams'), teamsN(v, c.teams.length), c.teams.length ? teamRows(v, c, me) : p(v._('Поки жодної.', 'None yet.')))}${rules(v, c)}`, donate(v, c), 'wide');
const howTo = (v: View) => [h2(v._('Як зібрати команду на FACEIT', 'How to build a team on FACEIT')), steps([
  { t: v._('Створіть команду', 'Create a team'), s: v._('Це робить капітан у своєму акаунті FACEIT.', 'The captain does this in their FACEIT account.') },
  { t: v._('Запросіть гравців', 'Invite players'), s: v._('Для матчу потрібно п’ятеро.', 'You need five for a match.') },
  { t: v._('Зареєструйте команду', 'Register the team'), s: v._('Команда з’явиться тут за кілька хвилин після реєстрації на FACEIT.', 'The team appears here a few minutes after it registers on FACEIT.') },
], true)];
const seekCard = (v: View, c: Cup) => (seeking(c) ? card('line', h3(v._('Немає команди?', 'No team?')), p(v._('Залиште заявку, і клуб спробує знайти вам команду. Акаунт для цього не потрібен.', 'Leave a request and the club will try to find you a team. No account needed.')), link(`${at(c)}/seek`, v._('Шукаю команду', 'Find me a team'), 'o')) : '');
const winnerTop = (v: View, c: Cup) => {
  const f = c.final!, w = c.winner!;
  return html`<div class="winner">${tag(v._('Завершено', 'Finished'), true)}<p><b>${v._('Переможець', 'Winner')}</b></p><h1>${w.name}</h1>${score(f) ? html`<h2>${v._('Фінал', 'Final')} ${finalScore(f)}</h2>` : ''}<p>${title(v, c.t)}, ${when(v, c.t.starts_at)}</p><div class="birds">${svg(crowd(true, 640, -260, 'cs2'))}</div></div>`;
};

/** Сторінка турніру CS2 для всіх. */
export function cupPage(v: View, c: Cup) {
  const { _ } = v, t = c.t, me = c.of(v.user), url = at(c), S = cs(v), W = when(v, t.starts_at), L = cupLine(v, c);
  const ph = c.phase === 'draft' ? (t.starts_at === null || !t.faceit_url ? 'soon' : 'join') : c.phase;
  const show = (h: Kid, ...b: Kid[]) => page(v, title(v, t), 'list', [h, body(...b)], { live: live(c) });
  const mine = me && info(_('Ваша команда в турнірі', 'Your team is in'), p(_(`${me.name}. Склад і наступний матч зібрані в «Моєму турнірі».`, `${me.name}. Your line-up and next match are in “My tournament”.`)), link(`/my/${t.slug}`, _('Відкрити мій турнір', 'Open my tournament')));
  const wire = (look?: [number, number]) => cupWire(v, c, { me, look }), base = about(v, c, me);
  if (ph === 'cancelled') return page(v, title(v, t), 'list', hero(_('Скасовано', 'Cancelled'), { line: L, sub: S, birds: emptyWire(), card: now(v, _('Оберіть інший турнір', 'Choose another tournament'), p(reasonOf(v, c)), others(v)) }));
  if (ph === 'finished') return show(c.winner ? winnerTop(v, c) : hero(_('Завершено', 'Finished'), { line: L, sub: S, birds: crowd(true, 640, -260, 'cs2') }), html`<div class="acts">${link(`${url}/bracket`, _('Дивитися всю сітку', 'See the whole bracket'))}${link(`${url}/teams`, _('Команди', 'Teams'), 'o')}</div>`, c.final ? [h2(_('Фінал', 'Final')), ties(v, c, [c.final], me)] : '', rules(v, c));
  if (ph === 'live') {
    const r = openRound(c), on = c.allMatches.filter((m) => ['live', 'await'].includes(c.state(m))), next = c.allMatches.filter((m) => c.state(m) === 'time');
    return show(hero(c.rounds.length ? _(`Триває: ${roundName(v, c, r).toLowerCase()}`, `Live: ${roundName(v, c, r).toLowerCase()}`) : _('Турнір триває', 'The tournament is live'), { line: L, sub: S, birds: wire([640, 620]), card: mine ?? now(v, _('Дивіться сітку', 'Watch the bracket'), p(c.stale ? _('Там останні відомі рахунки.', 'It has the latest known scores.') : _('Рахунки оновлюються самі.', 'Scores update by themselves.')), link(`${url}/bracket`, _('Відкрити сітку', 'Open the bracket'))) }),
      staleNote(v, c), on.length ? [h2(_('Зараз', 'Now')), ties(v, c, on, me)] : '', next.length ? [h2(_('Далі', 'Next')), ties(v, c, next, me)] : '', mine ? html`<div class="acts">${link(`${url}/bracket`, _('Відкрити сітку', 'Open the bracket'), 'o')}</div>` : '', freshness(v, c), base);
  }
  if (ph === 'bracket') {
    return show(hero(c.postponed ? _('Перенесено', 'Moved') : title(v, t), { tag: _('Сітка готова', 'The bracket is ready'), line: c.postponed ? _(`Нова дата: ${W}`, `New date: ${W}`) : W, sub: S, extra: c.postponed ? p(reasonOf(v, c)) : '', birds: wire(), card: mine ?? now(v, _('Подивіться пари', 'See the pairs'), p(_('Команди вже знають перших суперників.', 'Teams already know their first opponents.')), link(`${url}/bracket`, _('Відкрити сітку', 'Open the bracket'))) }),
      h2(roundName(v, c, 1)), ties(v, c, c.rounds[0] ?? [], me), mine ? html`<div class="acts">${link(`${url}/bracket`, _('Відкрити сітку', 'Open the bracket'), 'o')}</div>` : '', base);
  }
  const join = [p(_('Команди реєструються на FACEIT. Участь безкоштовна.', 'Teams register on FACEIT. It is free to join.')), out(t.faceit_url, _('Зареєструвати команду', 'Register a team'))];
  const free = html`<p><b>${nb(_(`Вільно ${c.free} із ${t.places} місць`, `${c.free} of ${t.places} places are free`))}</b></p>`;
  if (c.postponed) return show(hero(_('Перенесено', 'Moved'), { line: title(v, t), sub: html`${_('Було: ', 'Was: ')}${when(v, t.prev_start)}<br>${S}`, extra: p(reasonOf(v, c)), birds: emptyWire(), card: mine ? info(_('Нова дата: ', 'New date: ') + W, p(_('Ваша команда лишається в турнірі. Скажіть клубу, якщо дата не підходить.', 'Your team stays in. Tell the club if the date does not work.')), link(`/my/${t.slug}`, _('Відкрити мій турнір', 'Open my tournament')), write(v)) : now(v, _('Нова дата: ', 'New date: ') + W, ph === 'join' ? [free, join] : [p(_('Команди, які вже записалися, лишаються в турнірі.', 'Teams that already registered stay in.')), link(`${url}/teams`, _('Дивитися команди', 'See the teams'))]) }), ph === 'join' ? howTo(v) : '', seekCard(v, c), base);
  if (ph === 'soon') {
    const noDate = t.starts_at === null;
    return show(hero(title(v, t), { tag: noDate ? _('Дати ще немає', 'No date yet') : _('Реєстрація згодом', 'Registration opens later'), line: W, sub: S, birds: crowd(false, 1040, -60, 'cs2'), card: mine ?? info(noDate ? _('Клуб ще обирає дату', 'The club is choosing a date') : _('Реєстрацію ще не відкрито', 'Registration is not open yet'), p(noDate ? _('Дата й реєстрація з’являться на цій сторінці. Команду можна збирати вже зараз.', 'The date and registration will appear on this page. You can start building a team now.') : _('Кнопка реєстрації з’явиться тут. Команду можна збирати вже зараз.', 'The registration button will appear here. You can start building a team now.')), out(INSTAGRAM, _('Стежити в Instagram', 'Follow on Instagram'))) }), seekCard(v, c), base);
  }
  if (ph === 'set') return show(hero(_('Команди зібрано', 'The teams are set'), { tag: _('Набір закрито', 'Registration closed'), line: L, sub: S, birds: wire(), card: mine ?? info(_('Клуб складає сітку', 'The club is making the bracket'), p(_('Пари й час матчів з’являться на цій сторінці.', 'Pairs and match times will appear on this page.')), link(`${url}/teams`, _('Дивитися команди', 'See the teams'))) }), base);
  if (ph === 'full') return show(hero(title(v, t), { tag: _('Місць немає', 'No places left'), line: W, sub: S, birds: wire(), card: mine ?? info(_('Усі місця зайнято', 'All places are taken'), p(_(`Уже зареєструвалися всі ${t.places} команд. Якщо місце звільниться, реєстрація знову з’явиться тут.`, `All ${t.places} teams have registered. If a place frees up, registration will appear here again.`)), link(`${url}/teams`, _('Дивитися команди', 'See the teams'))) }), seekCard(v, c), base);
  return show(hero(title(v, t), { tag: _('Реєстрація відкрита', 'Registration open'), line: W, sub: S, birds: wire(), card: mine ?? now(v, _('Зареєструйте команду', 'Register your team'), free, join, p(_('Акаунт на цьому сайті не потрібен', 'No account on this site needed'), 'muted mid')) }), mine ? '' : howTo(v), mine ? '' : seekCard(v, c), base);
}

export function teamsPage(v: View, c: Cup) {
  const { _ } = v, me = c.of(v.user), open = c.phase === 'join';
  if (!c.teams.length) return page(v, _('Команди', 'Teams'), 'list', hero(_('Команд ще немає', 'No teams yet'), { line: cupLine(v, c), sub: cs(v), birds: emptyWire(), card: info(open ? _('Ваша може бути першою', 'Yours can be the first') : _('Команди з’являться тут', 'Teams will appear here'), p(_('Команда з’являється за кілька хвилин після реєстрації на FACEIT.', 'A team appears a few minutes after it registers on FACEIT.')), open ? out(c.t.faceit_url, _('Зареєструвати команду', 'Register a team')) : link(at(c), _('До турніру', 'To the tournament'))) }));
  return page(v, _('Команди', 'Teams'), 'list', [band(_('Команди', 'Teams'), html`<p class="tags">${tag(_(`${c.teams.length} з ${c.t.places}`, `${c.teams.length} of ${c.t.places}`), true)}</p><p>${cupLine(v, c)}</p>`), body(offNote(v, c), two([teamRows(v, c, me), freshness(v, c)], [open ? card('line', h3(_(`Вільно місць: ${c.free}`, `Places left: ${c.free}`)), p(_('Нову команду реєструє капітан на FACEIT.', 'The captain registers a new team on FACEIT.')), out(c.t.faceit_url, _('Зареєструвати команду', 'Register a team'))) : '', link(at(c), _('До турніру', 'To the tournament'), 'o')], 'form'))]);
}

export function teamPage(v: View, c: Cup, team: Team) {
  const { _ } = v, me = c.of(v.user), ms = c.t.bracket_at === null ? [] : c.matchesOf(team.id), n = c.main(team.id).length, gone = team.state === 'out', lost = c.lost(team.id);
  const you = me?.id === team.id ? `m${c.allMembers.find((m) => m.faceit_id === v.user?.faceit_id && !m.sub)?.id}` : undefined;
  const st = gone ? _('Не бере участі', 'Not playing') : c.winner?.id === team.id ? _('Переможець турніру', 'Tournament winner') : lost ? _('Завершили виступ', 'Out of the tournament') : c.short(team.id) ? _(`У складі ${n} з ${ROSTER}`, `${n} of ${ROSTER} in the line-up`) : _('Склад повний', 'Full line-up');
  return page(v, team.name, 'list', [hero(team.name, { tag: st, line: title(v, c.t), sub: when(v, c.t.starts_at), long: true, birds: gone ? emptyWire() : teamWire(v, c, team, { you, star: you ?? null }) }), body(
    offNote(v, c), gone ? card('dark', h3(_('Команда вибула з турніру', 'The team has left the tournament')), p(_('Її реєстрацію знято. Для подробиць напишіть клубу.', 'Its registration was removed. Contact the club for details.'))) : c.short(team.id) && c.phase !== 'cancelled' ? card('dark', h3(_('У команді бракує гравців', 'The team is short of players')), p(_('Для матчу потрібно п’ятеро. Капітан додає гравців на FACEIT.', 'A match needs five. The captain adds players on FACEIT.'))) : '',
    two([h2(_('Склад', 'Line-up')), c.members(team.id).length ? rosterList(v, c, team, v.user?.faceit_id) : p(_('Складу ще немає.', 'No line-up yet.'), 'muted')], [h2(_('Матчі', 'Matches')), ms.length ? ties(v, c, ms, me) : p(gone ? _('Матчів немає.', 'No matches.') : _('Матчі з’являться разом із сіткою.', 'Matches will appear with the bracket.'), 'muted')]),
    html`<div class="acts">${link(`${at(c)}/teams`, _('Усі команди', 'All teams'), 'o')}${team.faceit_url ? out(team.faceit_url, _('Команда на FACEIT', 'Team on FACEIT'), 'o') : ''}</div>`)]);
}

export function bracketPage(v: View, c: Cup, round?: number) {
  const { _ } = v, me = c.of(v.user), done = c.t.status === 'finished';
  if (c.t.bracket_at === null || !c.rounds.length || c.phase === 'cancelled') return page(v, _('Сітка', 'Bracket'), 'list', hero(_('Сітки ще немає', 'No bracket yet'), { line: cupLine(v, c), sub: cs(v), birds: emptyWire(), card: info(c.phase === 'cancelled' ? _('Турнір скасовано', 'The tournament is cancelled') : _('Пари з’являться тут', 'Pairs will appear here'), p(c.phase === 'cancelled' ? reasonOf(v, c) : _('Клуб опублікує сітку, коли зберуться команди.', 'The club publishes the bracket once the teams are set.')), link(at(c), _('До турніру', 'To the tournament'))) }));
  const r = round && round >= 1 && round <= c.rounds.length ? round : openRound(c), base = `${at(c)}/bracket`;
  const top = done && c.winner ? winnerTop(v, c) : band(_('Сітка', 'Bracket'), html`<p class="tags">${tag(c.phase === 'live' ? _(`Триває: ${roundName(v, c, openRound(c)).toLowerCase()}`, `Live: ${roundName(v, c, openRound(c)).toLowerCase()}`) : done ? _('Завершено', 'Finished') : _('Матчі попереду', 'Matches ahead'), true)}</p><p>${cupLine(v, c)}</p>`);
  return page(v, _('Сітка', 'Bracket'), me ? 'my' : 'list', [top, body(staleNote(v, c), bracket(v, c, r, base, me), html`<div class="bar"><div>${freshness(v, c)}</div>${done ? html`<button class="btn" type="button" data-share="${title(v, c.t)}">${_('Поділитися результатом', 'Share the result')}</button>` : link(at(c), _('До турніру', 'To the tournament'), 'o')}</div>`)], { live: live(c) });
}

export function matchPage(v: View, c: Cup, m: Match) {
  const { _ } = v, st = c.state(m), me = c.of(v.user), A = c.team(m.team_a), B = c.team(m.team_b), w = c.team(m.winner), sc = score(m), played = st === 'done' || (st === 'live' && !!sc);
  const mid = played ? html`<span class="vs-mid">${sc}</span>` : st === 'walkover' || st === 'bye' || c.phase === 'cancelled' ? '–' : m.starts_at ? html`<span class="vs-mid t">${time(m.starts_at)}</span>` : '–';
  const off = c.phase === 'cancelled' && m.status !== 'done', note = off ? '' : ({
    tbd: _('Суперників визначать попередні матчі.', 'Earlier matches decide who plays here.'), time: '', live: sc ? '' : _('Рахунок з’явиться тут, щойно його передасть FACEIT.', 'The score will appear here once FACEIT sends it.'),
    await: _('Час матчу минув, а рахунку ще немає. Якщо FACEIT його не передасть, рахунок внесе клуб.', 'The match time has passed but there is no score yet. If FACEIT does not send it, the club will enter it.'),
    done: w ? _(`Перемога: ${w.name}`, `Winner: ${w.name}`) : '', walkover: w ? _(`Далі проходить ${w.name}`, `${w.name} goes through`) : '', bye: w ? _(`${w.name} проходить далі без матчу`, `${w.name} goes through without a match`) : '',
  })[st];
  const squad = (t: Team | undefined, i: 0 | 1) => [h2(sideName(v, c, m, i)), t ? [rosterList(v, c, t, me?.id === t.id ? v.user?.faceit_id : null), html`<div class="acts">${link(`${at(c)}/teams/${t.id}`, _('Сторінка команди', 'Team page'), 'o', true)}</div>`] : p(st === 'bye' ? _('Команда проходить далі, бо пари для неї немає.', 'The team goes through because there is no one to pair it with.') : _('Команда ще невідома.', 'The team is not known yet.'), 'muted')];
  return page(v, matchName(v, c, m), me ? 'my' : 'list', [html`<div class="match-top"><p class="tags">${tag(stateText(v, c, m).match(/^\d/) ? _('Попереду', 'Upcoming') : stateText(v, c, m), true)}${tag(matchName(v, c, m))}</p>${versus(v, c, m, mid)}${played ? html`<p class="vh">${_(`Рахунок ${sc}`, `Score ${sc}`)}</p>` : ''}${st === 'bye' || off ? '' : html`<div><p><b>${m.starts_at ? when(v, m.starts_at) : _('Час оголосимо згодом', 'Time to be announced')}</b></p><p class="muted">${formatName(v, m)}</p></div>`}${note ? p(note) : ''}${m.faceit_url && A && B && !off ? html`<div class="acts">${matchBtn(v, m, st === 'live' || st === 'time' ? '' : 'o')}</div>` : ''}</div>`, body(
    offNote(v, c), staleNote(v, c), m.manual ? card('line', h3(st === 'walkover' ? _('Рішення вніс клуб', 'Entered by the club') : _('Рахунок вніс клуб', 'Score entered by the club')), m.reason ? p(_(`Причина: ${m.reason}`, `Reason: ${m.reason}`)) : '') : '',
    m.best_of > 1 && m.maps.length ? html`<section class="stack narrow">${h2(_('Карти', 'Maps'))}${mapsList(v, m)}</section>` : played && m.maps[0]?.map ? p(_(`Карта: ${m.maps[0].map}`, `Map: ${m.maps[0].map}`)) : '',
    two(squad(A, 0), squad(B, 1)), html`<div class="bar"><div>${freshness(v, c)}</div>${link(`${at(c)}/bracket?r=${m.round}`, _('До сітки', 'To the bracket'), 'o')}</div>`)], { live: live(c) });
}

export function seekPage(v: View, c: Cup, o: { mine?: Seeker; form?: Record<string, string>; error?: string } = {}) {
  const { _ } = v, m = o.mine, name = _('Шукаю команду', 'Find me a team'), L = cupLine(v, c), S = cs(v), back = link(at(c), _('До турніру', 'To the tournament'), 'o'), cancel = `${at(c)}/seek/cancel`;
  const show = (h: Kid, ...b: Kid[]) => page(v, name, 'list', [h, b.length ? body(...b) : '']);
  if (m?.state === 'found') {
    const t = c.team(m.team_id);
    return show(hero(_('Команду знайдено', 'We found you a team'), { line: L, sub: S, birds: t ? teamWire(v, c, t) : crowd(false, 640, -260, 'cs2'), card: info(t ? t.name : _('Клуб знайшов вам команду', 'The club found you a team'), m.note ? p(m.note) : '', p(_('Щоб зіграти, прийміть запрошення команди на FACEIT.', 'To play, accept the team’s invite on FACEIT.')), t ? link(`${at(c)}/teams/${t.id}`, _('Дивитися склад', 'See the line-up')) : link(at(c), _('До турніру', 'To the tournament'))) }));
  }
  if (!seeking(c)) return show(hero(_('Пошук команди закрито', 'Team search is closed'), { line: L, sub: S, long: true, birds: emptyWire(), card: info(c.phase === 'cancelled' ? _('Турнір скасовано', 'The tournament is cancelled') : _('Склади вже зібрано', 'The line-ups are set'), p(_('Подивіться, чи є інший турнір.', 'See if there is another tournament.')), others(v)) }));
  if (m?.state === 'wait') return show(hero(_('Ви шукаєте команду', 'You are looking for a team'), { line: L, sub: S, long: true, birds: emptyWire(), card: info(_('Заявка в клубу', 'The club has your request'), p(_('Коли клуб знайде команду, відповідь з’явиться на цій сторінці. Клуб також може написати вам.', 'When the club finds a team, the answer will appear on this page. The club may also message you.')), act(cancel, _('Скасувати заявку', 'Cancel the request'), 'o', { hold: true, sure: _('Скасувати заявку? Клуб перестане шукати вам команду.', 'Cancel the request? The club will stop looking for a team.') })) }),
    html`<section class="stack narrow">${h2(_('Що ви написали', 'What you wrote'))}<dl class="kv"><div><dt>${_('Нікнейм', 'Nickname')}</dt><dd>${m.nickname}</dd></div><div><dt>${_('Рівень', 'Level')}</dt><dd>${m.level ?? _('Не вказано', 'Not given')}</dd></div><div><dt>${_('Роль', 'Role')}</dt><dd>${roleName(v, m.role)}</dd></div><div><dt>${_('Контакт', 'Contact')}</dt><dd>${m.contact}</dd></div></dl>${p(_('Контакт бачить лише клуб. Скасувати заявку можна тільки в цьому браузері.', 'Only the club sees your contact. You can cancel only in this browser.'), 'muted')}<div class="acts">${back}</div></section>`);
  const f = o.form ?? {};
  return page(v, name, 'list', body(html`<form method="post" action="${at(c)}/seek" class="two form"><div><h1>${name}</h1>${m?.state === 'gone' ? card('line', h3(_('Заявку скасовано', 'Your request is cancelled')), p(_('Якщо передумали, надішліть нову.', 'If you change your mind, send a new one.'))) : ''}${o.error ? html`<p class="error" role="alert">${o.error}</p>` : ''}
${field(_('Нікнейм на FACEIT', 'FACEIT nickname'), 'nickname', f.nickname ?? v.user?.faceit_name ?? '', { attrs: 'required maxlength="40" autocomplete="off"' })}
<div class="cols2">${select(_('Рівень FACEIT', 'FACEIT level'), 'level', Array.from({ length: 10 }, (_x, i) => [i + 1, String(i + 1)]), f.level ?? null, { empty: _('Не знаю', 'I do not know') })}${select(_('Роль', 'Role'), 'role', ROLES.map((r) => [r, roleName(v, r)]), f.role ?? 'any')}</div>
${field(_('Як з вами зв’язатися', 'How to reach you'), 'contact', f.contact ?? '', { hint: _('Наприклад, Discord або Telegram. Контакт бачить лише клуб.', 'For example, Discord or Telegram. Only the club sees it.'), attrs: 'required maxlength="120"' })}</div>
<div class="perched"><div class="birds">${svg(sitters([true, true, false, true, true], { kit: 'cs2' }))}</div><section class="card peach"><h2>${title(v, c.t)}</h2><p><b>${when(v, c.t.starts_at)}</b></p>${p(_('Клуб передивиться заявки й запропонує вас командам, яким бракує гравців. Знайти команду ми не обіцяємо.', 'The club will look through the requests and suggest you to teams that are short of players. We cannot promise a team.'))}<button class="btn">${_('Надіслати заявку', 'Send the request')}</button>${p(_('Скасувати її можна буде тільки в цьому браузері.', 'You will be able to cancel it only in this browser.'), 'muted')}</section></div></form>`));
}

/** «Мій турнір» гравця CS2. */
export function myCup(v: View, c: Cup, team: Team | null) {
  const { _ } = v, t = c.t, L = cupLine(v, c), S = cs(v), toBracket = (kind: '' | 'o' = 'o') => link(`${at(c)}/bracket`, _('Відкрити сітку', 'Open the bracket'), kind);
  const show = (h: Kid, ...b: Kid[]) => page(v, _('Мій турнір', 'My tournament'), 'my', [h, b.length ? body(...b) : ''], { live: live(c) });
  if (c.phase === 'cancelled') return show(hero(_('Скасовано', 'Cancelled'), { line: L, sub: S, birds: emptyWire(), card: info(_('Причина від клубу', 'Reason from the club'), p(t.reason), others(v)) }));
  if (!team) {
    const linked = !!v.user?.faceit_id;
    return show(hero(linked ? _('Вашої команди тут немає', 'Your team is not here') : _('Під’єднайте FACEIT', 'Connect FACEIT'), { line: L, sub: S, long: true, birds: emptyWire(), card: linked
      ? info(_('Акаунта немає в жодній команді', 'This account is in no team'), p(_(`Ми шукали ${v.user!.faceit_name} у складах цього турніру. Якщо капітан щойно додав вас на FACEIT, зачекайте кілька хвилин.`, `We looked for ${v.user!.faceit_name} in the line-ups. If the captain has just added you on FACEIT, wait a few minutes.`)), seeking(c) ? link(`${at(c)}/seek`, _('Шукаю команду', 'Find me a team')) : link(at(c), _('До турніру', 'To the tournament')), link(`${at(c)}/teams`, _('Дивитися команди', 'See the teams'), 'o'))
      : info(_('Так ми знайдемо вашу команду', 'This is how we find your team'), p(_('Це за бажанням: зіграти можна й без цього.', 'This is optional: you can play without it.')), link(`/auth/faceit?next=${encodeURIComponent(`/my/${t.slug}`)}`, _('Під’єднати FACEIT', 'Connect FACEIT')), link(at(c), _('До турніру', 'To the tournament'), 'o')) }));
  }
  const meId = v.user?.faceit_id, my = c.members(team.id).find((x) => x.faceit_id === meId), you = my && !my.sub ? `m${my.id}` : undefined, birds = teamWire(v, c, team, { you, star: you ?? null });
  const lineup = html`<div>${h2(_('Ваш склад', 'Your line-up'))}${rosterList(v, c, team, meId)}</div>`;
  const ms = t.bracket_at === null ? [] : c.matchesOf(team.id), rest = (now?: Match) => ms.filter((m) => m !== now);
  const foot = (cur?: Match) => two(lineup, rest(cur).length ? [h2(_('Ваші матчі', 'Your matches')), ties(v, c, rest(cur), team)] : [h2(_('Турнір', 'Tournament')), html`<div class="acts">${link(at(c), _('До турніру', 'To the tournament'), 'o')}</div>`]);
  const short = c.short(team.id) && t.status === 'open' ? card('dark', h3(_(`У складі ${c.main(team.id).length} з ${ROSTER}`, `${c.main(team.id).length} of ${ROSTER} in the line-up`)), p(_('Для матчу потрібно п’ятеро. Капітан додає гравців на FACEIT, і тут вони з’являться за кілька хвилин.', 'A match needs five. The captain adds players on FACEIT and they appear here in a few minutes.'))) : '';
  const lost = c.lost(team.id);
  if (t.bracket_at !== null && c.winner?.id === team.id) return show(hero(_('Ви перемогли!', 'You won!'), { line: team.name, sub: title(v, t), birds: crowd(true, 640, -260, 'cs2'), card: info(t.status === 'finished' ? _('Турнір завершено', 'The tournament is over') : _('Фінал зіграно', 'The final is played'), p(_('Вітаємо всю команду.', 'Congratulations to the whole team.')), toBracket('')) }), foot());
  if (t.bracket_at !== null && lost) {
    const fin = lost.round === c.rounds.length;
    return show(hero(fin ? _('Друге місце', 'Second place') : _('Турнір для вас завершено', 'Your tournament is over'), { line: team.name, sub: title(v, t), long: true, birds, card: info(_('Дякуємо за гру', 'Thank you for playing'), p(fin ? _('Ви дійшли до фіналу.', 'You reached the final.') : _(`Ваш останній матч: ${matchName(v, c, lost).toLowerCase()}.`, `Your last match: ${matchName(v, c, lost).toLowerCase()}.`)), t.status === 'finished' ? toBracket('') : link(`${at(c)}/bracket`, _('Дивитися далі', 'Keep watching')), others(v, 'o')) }), foot());
  }
  if (t.status === 'finished') return show(hero(_('Завершено', 'Finished'), { line: team.name, sub: title(v, t), birds, card: info(_('Турнір зіграно', 'The tournament is over'), toBracket('')) }), foot());
  if (c.postponed && t.bracket_at === null) return show(hero(_('Перенесено', 'Moved'), { line: team.name, sub: html`${_('Було: ', 'Was: ')}${when(v, t.prev_start)}`, extra: p(reasonOf(v, c)), birds: emptyWire(), card: info(_('Нова дата: ', 'New date: ') + when(v, t.starts_at), p(_('Ваша команда лишається в турнірі. Якщо дата не підходить, напишіть клубу.', 'Your team stays in. If the date does not work, contact the club.')), write(v)) }), short, foot());
  const m = t.bracket_at === null ? undefined : c.nextOf(team.id);
  if (!m) return show(hero(short ? _('Доберіть склад', 'Complete your line-up') : _('Ваша команда в турнірі', 'Your team is in'), { line: team.name, sub: L, long: true, birds, card: short
    ? info(_(`Бракує гравців: ${ROSTER - c.main(team.id).length}`, `Players missing: ${ROSTER - c.main(team.id).length}`), p(_('Для матчу потрібно п’ятеро. Капітан додає гравців на FACEIT, і тут вони з’являться за кілька хвилин.', 'A match needs five. The captain adds players on FACEIT and they appear here in a few minutes.')), t.faceit_url ? out(team.faceit_url || t.faceit_url, _('Відкрити FACEIT', 'Open FACEIT')) : '')
    : info(_('Чекаємо на сітку', 'Waiting for the bracket'), p(_('Суперник і час матчу з’являться тут, коли клуб опублікує сітку.', 'Your opponent and match time will appear here when the club publishes the bracket.')), t.starts_at ? link(`${at(c)}/calendar.ics`, _('Додати в календар', 'Add to calendar'), 'o') : '') }), foot());
  const st = c.state(m), other = m.team_a === team.id ? 1 : 0, foe = sideName(v, c, m, other), mn = matchName(v, c, m), bye = ms.some((x) => x.how === 'bye') && m.round === 2 && st === 'tbd';
  const details = link(`${at(c)}/match/${m.id}`, _('Сторінка матчу', 'Match page'), m.faceit_url ? 'o' : ''), start = m.starts_at ? when(v, m.starts_at) : _('Час оголосимо згодом', 'Time to be announced');
  const [h, k]: [string, Kid] = st === 'live' ? [_('Ваш матч триває', 'Your match is on'), info(_(`Суперник: ${foe}`, `Opponent: ${foe}`), p(score(m) ? _(`Рахунок ${score(m)}. Успіхів!`, `Score ${score(m)}. Good luck!`) : _('Успіхів! Рахунок з’явиться після матчу.', 'Good luck! The score appears after the match.')), matchBtn(v, m), details)]
    : st === 'await' ? [_('Очікуємо рахунок', 'Waiting for the score'), info(_(`Суперник: ${foe}`, `Opponent: ${foe}`), p(_('FACEIT ще не передав рахунок. Якщо він не надійде, рахунок внесе клуб.', 'FACEIT has not sent the score yet. If it does not arrive, the club will enter it.')), details, write(v))]
      : st === 'tbd' ? [bye ? _('Ви проходите далі', 'You are through') : ms.length > 1 ? _('Ви далі!', 'You are through!') : _('Суперник ще невідомий', 'Opponent not known yet'), info(mn, html`<p><b>${start}</b></p>`, p(bye ? _('У першому раунді для вас немає суперника. Наступного визначать інші матчі.', 'You have no opponent in the first round. Other matches decide who is next.') : _('Суперника визначить інший матч.', 'Another match decides your opponent.')), toBracket(''))]
        : [_(`Далі ${foe}`, `Next: ${foe}`), now(v, m.starts_at ? _(`Зайдіть у матч до ${time(m.starts_at)}`, `Join the match by ${time(m.starts_at)}`) : _('Чекайте на час матчу', 'Wait for the match time'), html`<p><b>${mn}. ${start}</b></p>`, p(m.faceit_url ? _('Матч відбудеться на FACEIT.', 'The match is played on FACEIT.') : _('Посилання на матч з’явиться тут.', 'The match link will appear here.')), matchBtn(v, m), details)];
  return show(hero(h, { line: team.name, sub: title(v, t), long: true, extra: c.postponed ? p(_(`Турнір перенесено. ${reasonOf(v, c)}`, `The tournament was moved. ${reasonOf(v, c)}`)) : '', birds, card: k }), staleNote(v, c), short, foot(m), freshness(v, c));
}

export function faceitLogin(v: View, next: string, back: string, configured: boolean) {
  const { _ } = v;
  return page(v, _('Вхід через FACEIT', 'Sign in with FACEIT'), '', html`<div class="login"><div class="login-a"><h1>${nb(_('Знайдіть свою команду', 'Find your team'))}</h1>${p(_('Після входу покажемо вашу команду й наступний матч. Щоб зіграти або дивитися турнір, входити не потрібно.', 'After you sign in we show your team and next match. You do not need to sign in to play or watch.'))}
<div class="stack">${configured ? link(`/auth/faceit?next=${encodeURIComponent(next)}`, _('Увійти через FACEIT', 'Sign in with FACEIT')) : html`<button class="btn" disabled>${_('Увійти через FACEIT', 'Sign in with FACEIT')}</button>${p(_('Вхід через FACEIT ще не під’єднано.', 'FACEIT sign-in is not connected yet.'), 'muted')}`}${link(back, _('Дивитися без входу', 'Watch without signing in'), 't')}</div></div>
<div class="login-b"><div>${h3(_('Що ми отримаємо', 'What we receive'))}${p(_('Ваш ID та нікнейм на FACEIT.', 'Your FACEIT ID and nickname.'))}${h3(_('Чого не побачимо', 'What we never see'))}${p(_('Пароль від FACEIT.', 'Your FACEIT password.'))}</div><div class="birds">${svg(crowd(false, -300, 120))}</div></div></div>`);
}
export const faceitFailed = (v: View, next: string, why: 'denied' | 'taken') => page(v, v._('Вхід не завершено', 'Sign-in not completed'), '', hero(why === 'taken' ? v._('Цей акаунт уже під’єднано', 'This account is already connected') : v._('Вхід не завершено', 'Sign-in not completed'), { long: why === 'taken', line: v._('На участь команди це не впливає', 'This does not affect your team’s place'), birds: emptyWire(), card: why === 'taken'
  ? info(v._('Акаунт FACEIT належить іншому профілю', 'The FACEIT account belongs to another profile'), p(v._('Вийдіть із цього профілю й увійдіть через FACEIT. Якщо це помилка, напишіть клубу.', 'Sign out of this profile and sign in with FACEIT. If this is a mistake, contact the club.')), link('/profile', v._('Відкрити профіль', 'Open the profile')), write(v))
  : info(v._('FACEIT не підтвердив доступ', 'FACEIT did not confirm access'), p(v._('Можливо, ви закрили вікно або скасували вхід.', 'You may have closed the window or cancelled.')), link(`/auth/faceit?next=${encodeURIComponent(next)}`, v._('Спробувати ще раз', 'Try again')), link('/', v._('До турнірів', 'To tournaments'), 'o')) }));
