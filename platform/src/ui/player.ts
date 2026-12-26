import { html, nb, page, svg, time, when, type Kid, type View } from './layout.ts';
import { crowd, emptyWire, flock, queue, sitters, squads } from './birds.ts';
import { act, band, body, card, copy, field, h2, h3, hero, info, line, link, list, more, nameWire, now, p, players, points, row, schedule, scoring, seatsWire, select, solo, stageName, steps, table, tag, text, tieNote, timer, title, two, statusName } from './parts.ts';
import { teamsN } from './cs2-parts.ts';
import { phase, type Stage } from '../rules.ts';
import { isJudge, type Entry, type Full, type Game, type Listed, type Mine } from '../store.ts';

const MIN = 60_000;
export const INSTAGRAM = 'https://www.instagram.com/shpak.ua';

/** Стан турніру CS2 у списку: чекіну в нього немає. */
const cs2Status = (v: View, t: Listed) => t.status !== 'open' ? statusName(v, t, t.status) : t.bracket_at ? v._('Сітка готова', 'Bracket ready') : t.settled_at ? v._('Команди зібрано', 'Teams are set') : !t.starts_at || !t.faceit_url ? v._('Незабаром', 'Soon') : t.taken >= t.places ? v._('Місць немає', 'No places left') : v._('Реєстрація', 'Registration');
export function listPage(v: View, all: Listed[], game: string) {
  const { _ } = v, chips = html`<nav class="chips" aria-label="${_('Гра', 'Game')}">${[['', _('Усі', 'All')], ['hs', 'Hearthstone'], ['cs2', 'CS2']].map(([k, t]) => html`<a href="/${k ? `?g=${k}` : ''}" ${k === game ? svg('aria-current="true"') : ''}>${t}</a>`)}</nav>`;
  const shown = game === 'cs2' || game === 'hs' ? all.filter((t) => t.game === game) : all;
  const next = shown.filter((t) => t.status === 'open' || t.status === 'live').sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1) || (a.starts_at ?? 9e15) - (b.starts_at ?? 9e15));
  const past = shown.filter((t) => t.status === 'finished' || t.status === 'cancelled');
  const first = next[0];
  const top = first
    ? html`<div class="hero list"><div class="hero-in"><div class="hero-t"><h1>${_('Турніри', 'Tournaments')}</h1></div>${chips}</div><div class="birds">${svg(first.game === 'cs2' ? squads(Array.from({ length: first.places }, (_x, i) => ({ id: `t${i}`, on: i < first.taken ? 5 : 0 })), { look: [300, 700], label: _(`Зібралося ${first.taken} з ${first.places} команд`, `${first.taken} of ${first.places} teams are in`) }) : seatsWire(v, first.taken, first.places, { look: [300, 700], height: 116, kit: undefined }))}</div></div>`
    : hero(_('Дати ще немає. Усі чекають.', 'No date yet. Everyone is waiting.'), { long: true, extra: chips, birds: crowd(false, 1040, -60), card: info(_('Дізнайтеся першими', 'Be the first to know'), p(game === 'cs2' ? _('Щойно клуб призначить турнір CS2, він з’явиться тут.', 'As soon as the club sets a CS2 tournament, it will appear here.') : _('Щойно клуб призначить турнір, він з’явиться тут.', 'As soon as the club sets a tournament, it will appear here.')), link(INSTAGRAM, _('Стежити в Instagram', 'Follow on Instagram'))) });
  const c = (t: Listed, on: boolean) => {
    const ph = phase(t, v.now), full = t.taken >= t.places, cs = t.game === 'cs2';
    return html`<article class="card ${on ? 'peach' : 'line'} tcard"><p class="meta"><span>${cs ? 'CS2' : 'Hearthstone'}</span>${tag(t.confirm_by || (cs && t.status === 'open' && t.prev_start) ? _('Нова дата', 'New date') : cs ? cs2Status(v, t) : statusName(v, t, ph), on)}</p><h3>${title(v, t)}</h3><p><b>${when(v, t.starts_at)}</b></p><p class="muted">${full ? _('Усі місця зайнято', 'All places are taken') : cs ? _(`${t.taken} з ${t.places} команд зареєстровано`, `${t.taken} of ${t.places} teams registered`) : _(`${t.taken} з ${t.places} місць зайнято`, `${t.taken} of ${t.places} places taken`)}</p>${link(`/t/${t.slug}`, _('Відкрити турнір', 'Open tournament'), on ? '' : 'o')}</article>`;
  };
  return page(v, _('Турніри', 'Tournaments'), 'list', [top, body(
    next.length ? [h2(_('Найближчі', 'Coming up')), html`<div class="tcards">${next.map((t, i) => c(t, i === 0))}</div>`] : '',
    past.length ? [h2(_('Завершені', 'Finished')), list(past.map((t) => row(title(v, t), `${t.game === 'cs2' ? 'CS2' : 'Hearthstone'}, ${t.status === 'cancelled' ? _('скасовано', 'cancelled') : t.game === 'cs2' ? teamsN(v, t.taken) : players(v, t.taken)}`, link(t.status === 'cancelled' ? `/t/${t.slug}` : `/t/${t.slug}/${t.game === 'cs2' ? 'bracket' : 'table'}`, t.status === 'cancelled' ? _('Відкрити', 'Open') : _('Результати', 'Results'), 'o', true))))] : '',
  )]);
}

export const rules = (v: View, f: Pick<Full, 't'>) => more(_r(v), v._('Повний регламент від клубу', 'Full rules from the club'), text(v.lang === 'en' ? f.t.rules_en : f.t.rules_ua));
const _r = (v: View) => v._('Правила', 'Rules');
const roster = (v: View, f: Full) => more(v._('Учасники', 'Players'), players(v, f.in.length), f.in.length ? list(f.in.map((e) => row(e.name))) : p(v._('Поки нікого. Будьте першими.', 'Nobody yet. Be the first.')));
const leaders = (v: View, f: Full, s: Stage) => html`<div>${h2(s === 'S' ? v._('Лідери', 'Leaders') : v._(`Лідери групи ${s}`, `Group ${s} leaders`))}<ol class="rows">${f.standings(s).slice(0, 4).map((r, i) => row(`${i + 1}. ${f.entry(r.entry)!.name}`, null, html`<b>${points(v, r.total)}</b>`))}</ol></div>`;
export const donate = (v: View, f: Pick<Full, 't'>) => (f.t.donate_url ? html`<aside class="aside">${h3(v._('Підтримати збір', 'Support the fundraiser'))}${p(v._('Донат за бажанням, на місце в турнірі не впливає.', 'Donation is optional and does not affect your place.'), 'muted')}<a class="btn o" href="${f.t.donate_url}" rel="noopener">${v._('Відкрити сторінку донату', 'Open the donation page')}</a></aside>` : '');
const reasonOf = (v: View, f: Full) => v._(`Причина від клубу: ${f.t.reason}`, `Reason from the club: ${f.t.reason}`);
const wasOn = (v: View, f: Full) => html`${v._('Було: ', 'Was: ')}${when(v, f.t.prev_start)}<br>${solo(v)}`;
export const liveTitle = (v: View, f: Full) => {
  const fin = f.stageGames('F').length > 0, st: Stage = fin ? 'F' : (f.stages.map((s) => ({ s, no: f.current(s)?.no ?? 9 })).sort((a, b) => a.no - b.no)[0]?.s ?? 'S'), gs = f.stageGames(st), g = f.current(st);
  if (!g) return st === 'F' || st === 'S' ? v._('Усі ігри зіграно', 'All games are played') : v._('Групи дограли', 'Groups are done');
  return fin ? v._(`Фінал: гра ${g.no} з ${gs.length}`, `Final: game ${g.no} of ${gs.length}`) : v._(`Триває: гра ${g.no} з ${gs.length}`, `Live: game ${g.no} of ${gs.length}`);
};

/** Сторінка турніру для всіх. Один блок «Що робити зараз», решта нижче. */
export function tournamentPage(v: View, f: Full) {
  const { _ } = v, t = f.t, me = f.of(v.user), mineOn = me && (me.state === 'in' || me.state === 'reserve'), url = `/t/${t.slug}`;
  const L = line(v, f), S = solo(v);
  const about = body(two(html`${h2(_('Як проходить', 'How it works'))}${p(_('До 8 гравців: одне лобі, 4 гри. Від 9: дві групи, з кожної четверо йдуть у фінал. Скільки буде груп, стане відомо після чекіну.', 'Up to 8 players: one lobby, 4 games. From 9: two groups, four from each go to the final. The number of groups is known after check-in.'), 'lead')}
${h2(_('Розклад', 'Schedule'))}${schedule(v, f)}
<dl class="facts"><div><dt>${_('Хто проводить', 'Who runs it')}</dt><dd>${nb(_('Клуб «Кібер-Шпак».', 'The Cyber Shpak club.'))}</dd></div><div><dt>${_('Що потрібно від вас', 'What you need to do')}</dt><dd>${nb(_('Додати двох суддів у друзі в Battle.net. Їхні BattleTag побачите після реєстрації.', 'Add two judges as friends in Battle.net. You will see their BattleTags after registration.'))}</dd></div><div><dt>${_('Призи', 'Prizes')}</dt><dd>${text(v.lang === 'en' ? t.prizes_en : t.prizes_ua)}</dd></div></dl>
${roster(v, f)}${rules(v, f)}`, donate(v, f), 'wide'));
  const show = (h: Kid, b: Kid = about, live = false) => page(v, title(v, t), 'list', [h, b], { live });
  if (f.phase === 'cancelled') return show(hero(_('Скасовано', 'Cancelled'), { line: L, sub: S, birds: emptyWire(), card: now(v, _('Оберіть інший турнір', 'Choose another tournament'), p(reasonOf(v, f)), link('/', _('Інші турніри', 'Other tournaments'))) }), '');
  if (f.phase === 'finished') return show(hero(_('Завершено', 'Finished'), { line: L, sub: S, birds: crowd(true, 640, -260, 'hs'), card: info(_('Турнір зіграно', 'The tournament is over'), link(`${url}/table`, _('Дивитися результати', 'See the results'))) }), body(roster(v, f), rules(v, f)));
  if (f.phase === 'live') {
    const cut = f.stages.length === 2;
    return show(hero(liveTitle(v, f), { line: L, sub: S, birds: seatsWire(v, f.in.length, f.in.length, { look: [640, 620], label: '' }), card: now(v, _('Дивіться таблицю', 'Watch the table'), cut ? p(_('Перші четверо з кожної групи грають фінал.', 'The top four of each group play the final.')) : '', link(`${url}/table`, _('Дивитися таблицю', 'Open the table'))) }), body(html`<div class="tcards">${f.stages.map((s) => leaders(v, f, s))}</div>`, roster(v, f), rules(v, f)), true);
  }
  if (f.postponed) return show(hero(_('Перенесено', 'Moved'), { line: title(v, t), sub: wasOn(v, f), birds: emptyWire(), extra: p(reasonOf(v, f)), card: now(v, _('Нова дата: ', 'New date: ') + when(v, t.starts_at), mineOn ? [p(_('Ви в цьому турнірі. Підтвердьте, чи підходить вам нова дата.', 'You are in this tournament. Tell us if the new date works.')), link(`/my/${t.slug}`, _('Відкрити мій турнір', 'Open my tournament'))] : f.free && !f.queue.length ? [p(_(`Вільно ${f.free} із ${t.places}.`, `${f.free} of ${t.places} places are free.`)), link(`${url}/register`, _('Взяти участь', 'Join'))] : [p(_('Місця поки тримаємо за тими, хто вже записався.', 'Places are held for those already registered.')), f.queue.length < t.reserves ? link(`${url}/register`, _('Стати запасним', 'Join as a reserve')) : link('/', _('Інші турніри', 'Other tournaments'))]) }));
  const mineCard = info(me?.state === 'reserve' ? _('Ви в черзі запасних', 'You are a reserve') : _('Ви в турнірі', 'You are in'), p(_('Кнопки, судді й час зібрані в «Моєму турнірі».', 'Buttons, judges and times are in “My tournament”.')), link(`/my/${t.slug}`, _('Відкрити мій турнір', 'Open my tournament')));
  if (f.phase === 'closed') return show(hero(title(v, t), { tag: _('Чекін закрито', 'Check-in closed'), line: when(v, t.starts_at), sub: S, birds: seatsWire(v, f.in.length, t.places), card: mineOn ? mineCard : info(_('Клуб складає групи', 'The club is making groups'), p(_('Таблиця з’явиться тут, щойно почнеться перша гра.', 'The table will appear here when the first game starts.')), link('/', _('Інші турніри', 'Other tournaments'), 'o')) }), about, true);
  const full = !f.free || f.queue.length > 0, shut = full && f.queue.length >= t.reserves, check = f.phase === 'checkin';
  if (check && mineOn && !me.checked_at) return show(checkinHero(v, f, me), about, true);
  const birds = check ? nameWire(v, f.in, (e) => !!e.checked_at, { me: mineOn ? me : undefined, judge: (e) => !!e.judge, height: 108 }) : seatsWire(v, f.in.length, t.places, { height: 134 });
  const c = mineOn ? mineCard : shut
    ? info(_('Усі місця зайнято', 'All places are taken'), p(_(`Зайнято всі ${t.places} місць і всі місця в запасі.`, `All ${t.places} places and all reserve places are taken.`)), link('/', _('Інші турніри', 'Other tournaments')))
    : now(v, full ? _('Станьте запасним', 'Join as a reserve') : _('Займіть місце', 'Take a place'), html`<p><b>${full ? _('Усі місця зайнято, є черга', 'All places are taken, there is a queue') : nb(_(`Вільно ${f.free} із ${t.places}`, `${f.free} of ${t.places} places are free`))}</b></p>`, p(_('Участь безкоштовна, грають усі охочі в регіоні Європа.', 'Free to join, open to everyone in the Europe region.')), link(`${url}/register`, full ? _('Стати запасним', 'Join as a reserve') : _('Взяти участь', 'Join')), v.user ? '' : p(_('Потрібен вхід через Battle.net', 'You sign in with Battle.net'), 'muted mid'));
  return show(hero(title(v, t), { tag: shut && !(check && mineOn) ? _('Реєстрація закрита', 'Registration closed') : check ? _('Чекін відкрито', 'Check-in open') : _('Реєстрація відкрита', 'Registration open'), line: when(v, t.starts_at), sub: S, birds, card: c }), about, check);
}

const checkinHero = (v: View, f: Full, me: Entry) => {
  const { _ } = v, here = f.in.filter((e) => e.checked_at).length, close = f.t.starts_at! - 10 * MIN;
  return hero(_('Чекін відкрито', 'Check-in is open'), {
    line: line(v, f), sub: solo(v), extra: html`<h2>${nb(_(`Відмітилися ${here} з ${f.in.length}`, `${here} of ${f.in.length} checked in`))}</h2>${p(_('Птах на дроті вже тут. Білі кільця ще чекають.', 'A bird on the wire is here. White rings are still awaited.'), 'only-wide')}`,
    birds: nameWire(v, f.in, (e) => !!e.checked_at, { me: me.state === 'in' ? me : undefined, judge: (e) => !!e.judge, height: 108 }),
    card: now(v, _(`Відмітьтеся до ${time(close)}`, `Check in before ${time(close)}`), p(me.state === 'reserve' ? _('Місце отримує лише той запасний, хто відмітився.', 'Only a reserve who checked in can get a place.') : _('Потім місце отримає запасний.', 'After that a reserve takes your place.')), timer(_('Лишилося', 'Time left'), close, f.now), act(`/t/${f.t.slug}/checkin`, _('Я тут', 'I am here'))),
  });
};

export function loginPage(v: View, next: string, back: string, configured: boolean) {
  const { _ } = v;
  return page(v, _('Вхід', 'Sign in'), '', html`<div class="login"><div class="login-a"><h1>${nb(_('Увійдіть, щоб зіграти', 'Sign in to play'))}</h1>${p(_('Після входу повернетеся на ту саму сторінку.', 'You will return to the same page.'))}
<div class="stack">${configured ? link(`/auth/bnet?next=${encodeURIComponent(next)}`, _('Увійти через Battle.net', 'Sign in with Battle.net')) : html`<button class="btn" disabled>${_('Увійти через Battle.net', 'Sign in with Battle.net')}</button>${p(_('Вхід через Battle.net ще не під’єднано. Для перевірки скористайтеся панеллю «Тест» унизу.', 'Battle.net sign-in is not connected yet. For testing use the “Тест” panel below.'), 'muted')}`}${link(`/login?with=faceit&next=${encodeURIComponent(next)}`, _('Граю в CS2: увійти через FACEIT', 'I play CS2: sign in with FACEIT'), 'o')}${link(back, _('Лише дивитися турнір', 'Just watch the tournament'), 't')}</div></div>
<div class="login-b"><div>${h3(_('Що ми отримаємо від Battle.net', 'What we receive from Battle.net'))}${p(_('Ваш ID та BattleTag.', 'Your ID and BattleTag.'))}${h3(_('Чого не побачимо', 'What we never see'))}${p(_('Пароль і пошту.', 'Your password and email.'))}</div><div class="birds">${svg(crowd(false, -300, 120))}</div></div></div>`);
}
export const loginFailed = (v: View, next: string) => page(v, v._('Вхід не завершено', 'Sign-in not completed'), '', hero(v._('Вхід не завершено', 'Sign-in not completed'), { line: v._('Місце в турнірі ще не зайняте', 'You do not have a place yet'), birds: emptyWire(), card: info(v._('Battle.net не підтвердив доступ', 'Battle.net did not confirm access'), p(v._('Можливо, ви закрили вікно або скасували вхід.', 'You may have closed the window or cancelled.')), link(`/login?next=${encodeURIComponent(next)}`, v._('Спробувати ще раз', 'Try again')), link('/', v._('До турнірів', 'To tournaments'), 'o')) }));

export function registerPage(v: View, f: Full, error = '', form: Record<string, string> = {}) {
  const { _ } = v, full = !f.free || f.queue.length > 0;
  if (v.user!.bnet_id.startsWith('faceit:')) return page(v, _('Реєстрація', 'Registration'), 'list', hero(_('Потрібен Battle.net', 'Battle.net is needed'), { line: line(v, f), sub: solo(v), birds: emptyWire(), card: info(_('Ви ввійшли через FACEIT', 'You signed in with FACEIT'), p(_('Суддя запрошує в лобі за BattleTag. Під’єднайте Battle.net, і повернетеся до реєстрації.', 'The judge invites players by BattleTag. Connect Battle.net and you will return to registration.')), link(`/auth/bnet?next=${encodeURIComponent(`/t/${f.t.slug}/register`)}`, _('Під’єднати Battle.net', 'Connect Battle.net')), link(`/t/${f.t.slug}`, _('До турніру', 'To the tournament'), 'o')) }));
  return page(v, _('Реєстрація', 'Registration'), 'list', body(html`<form method="post" class="two form"><div><h1>${_('Реєстрація', 'Registration')}</h1>${error ? html`<p class="error" role="alert">${error}</p>` : ''}
<div class="field"><span>${_('Ваш BattleTag', 'Your BattleTag')}</span><output>${v.user!.battletag}</output><small>${_('Узяли з Battle.net. Повністю його бачать клуб і гравці вашої групи, решта лише ім’я.', 'Taken from Battle.net. Only the club and your group see it in full, others see the name.')}</small></div>
${field(_('Пошта, за бажанням', 'Email, optional'), 'email', v.user!.email, { type: 'email', hint: _('Щоб клуб міг зв’язатися з вами, якщо зміниться час. Її бачить лише клуб.', 'So the club can reach you if the time changes. Only the club sees it.'), attrs: 'autocomplete="email" maxlength="200"' })}</div>
<div class="perched"><div class="birds">${svg(sitters([true, true, true, true, true], { star: 2, kit: 'hs' }))}</div><section class="card peach"><h2>${title(v, f.t)}</h2><p><b>${when(v, f.t.starts_at)}</b></p>${p(full ? _('Місця зайнято, ви станете в чергу запасних.', 'Places are taken, you will join the reserves.') : _(`Вільно ${f.free} із ${f.t.places} місць`, `${f.free} of ${f.t.places} places are free`), 'muted')}
<label class="check"><input type="checkbox" name="region" required ${form.region ? svg('checked') : ''}><span>${_('Граю в регіоні Європа', 'I play in the Europe region')}</span></label><label class="check"><input type="checkbox" name="rules" required ${form.rules ? svg('checked') : ''}><span>${_('Погоджуюся з регламентом', 'I accept the rules')}</span></label><details class="inline"><summary>${_('Відкрити регламент', 'Open the rules')}</summary>${text(v.lang === 'en' ? f.t.rules_en : f.t.rules_ua)}</details>
<button class="btn">${full ? _('Стати запасним', 'Join as a reserve') : _('Зареєструватися', 'Register')}</button></section></div></form>`));
}

const judgeRow = (v: View, e: Entry, s: string) => row(e.battletag, s, copy(v, e.battletag));
export const judgesList = (v: View, f: Full) => {
  const js = (['A', 'B', 'S'] as const).flatMap((s) => { const j = f.judge(s); return j ? [judgeRow(v, j, s === 'S' ? v._('Суддя', 'Judge') : v._(`Суддя групи ${s}`, `Judge of group ${s}`))] : []; });
  return js.length ? list(js) : p(v._('Суддів призначимо згодом, вони з’являться тут.', 'Judges will be named later and appear here.'), 'muted');
};
const nothing = (v: View) => page(v, v._('Мій турнір', 'My tournament'), 'my', hero(v._('Ви ще не в турнірі', 'You are not in a tournament yet'), { long: true, birds: emptyWire(), card: info(v._('Оберіть турнір', 'Choose a tournament'), p(v._('Тут будуть ваші кнопки, судді й час.', 'Your buttons, judges and times will be here.')), link('/', v._('Відкрити турніри', 'Open tournaments'))) }));

/** «Мій турнір»: стан гравця просто зараз. */
export function myPage(v: View, f: Full | null) {
  const e = f?.of(v.user);
  if (!f || !e) return nothing(v);
  const { _ } = v, t = f.t, base = `/t/${t.slug}`, L = line(v, f), S = solo(v), others = link('/', _('Інші турніри', 'Other tournaments'));
  const show = (h: Kid, b: Kid = '', live = true) => page(v, _('Мій турнір', 'My tournament'), 'my', [h, b], { live });
  const write = html`<a class="btn o" href="${INSTAGRAM}" rel="noopener">${_('Написати клубу', 'Contact the club')}</a>`;
  if (f.phase === 'cancelled') return show(hero(_('Скасовано', 'Cancelled'), { line: L, sub: S, birds: emptyWire(), card: info(_('Причина від клубу', 'Reason from the club'), p(t.reason), others) }), '', false);
  if (e.state === 'rejected') return show(hero(_('Заявку відхилено', 'Entry declined'), { line: L, sub: S, birds: emptyWire(), card: info(_('Причина від клубу', 'Reason from the club'), p(e.reject_reason), others, write) }), '', false);
  if (e.state === 'withdrawn') return show(hero(_('Ви скасували участь', 'You have withdrawn'), { long: true, line: L, sub: S, birds: emptyWire(), card: info(_('Передумали?', 'Changed your mind?'), f.phase === 'registration' || f.phase === 'checkin' ? link(`${base}/register`, _('Зареєструватися знову', 'Register again')) : others) }), '', false);
  if (e.state === 'replaced') {
    const again = f.t.status === 'open' && !f.stages.length;
    return show(hero(_('Місце передано запасному', 'Your place went to a reserve'), { long: true, line: L, sub: S, birds: emptyWire(), extra: p(_('Ви не відмітилися або не підтвердили участь вчасно.', 'You did not check in or confirm in time.')), card: again ? info(_('Ще можна зіграти', 'You can still play'), p(_('Станьте в кінець черги. Якщо звільниться місце, воно ваше.', 'Join the end of the queue. If a place frees up, it is yours.')), act(`${base}/requeue`, _('Стати в чергу', 'Join the queue')), write) : info(_('Турнір триває', 'The tournament goes on'), link(`${base}/table`, _('Дивитися таблицю', 'Open the table')), write) }));
  }
  if (e.state === 'reserve' && (t.status !== 'open' || f.stages.length)) return show(hero(_('Цього разу всі місця зайняті', 'All places are taken this time'), { long: true, line: L, sub: S, birds: emptyWire(), card: info(_('Усі гравці відмітилися', 'Everyone checked in'), p(_('Дякуємо, що були напоготові.', 'Thank you for standing by.')), link(`${base}/table`, _('Дивитися таблицю', 'Open the table')), link('/', _('Інші турніри', 'Other tournaments'), 'o')) }));
  if (f.postponed && !e.confirmed_at) return show(hero(_('Перенесено', 'Moved'), { line: title(v, t), sub: wasOn(v, f), birds: emptyWire(), extra: p(reasonOf(v, f)), card: now(v, _('Нова дата: ', 'New date: ') + when(v, t.starts_at), p(_(`Підтвердьте до ${when(v, t.confirm_by)}. Інакше місце отримає запасний.`, `Confirm before ${when(v, t.confirm_by)}, otherwise a reserve takes your place.`)), act(`${base}/confirm`, _('Підтвердити нову дату', 'Confirm the new date')), act(`${base}/withdraw`, _('Відмовитися від участі', 'Withdraw'), 'o', { hold: true, sure: _('Точно відмовитися від участі?', 'Withdraw for sure?') })) }));
  if (f.phase === 'checkin' && !e.checked_at) return show(checkinHero(v, f, e), body(two([h2(_('Судді турніру', 'Judges')), judgesList(v, f)], rules(v, f))));
  if (t.status === 'live' || t.status === 'finished') return playing(v, f, e);

  const isJ = !!e.judge, judgeCard = isJ ? card('peach', h3(_('Ви суддя турніру', 'You are a judge')), p(_('Додайте гравців у друзі до старту.', 'Add the players as friends before the start.')), link(`/judge/${t.slug}`, _('Відкрити сторінку судді', 'Open the judge page'))) : '';
  if (f.stages.length) return grouped(v, f, e);
  if (e.checked_at) return show(hero(_('Вас відмічено', 'You are checked in'), { line: L, sub: S, birds: nameWire(v, f.in, (x) => !!x.checked_at, { me: e.state === 'in' ? e : undefined, judge: (x) => !!x.judge, height: 108 }), card: info(e.state === 'reserve' ? _('Ви запасний', 'You are a reserve') : _('Чекайте на групи', 'Wait for the groups'), p(e.state === 'reserve' ? _('Якщо хтось не вийде на гру, ви отримаєте місце.', 'If someone does not show up, you get the place.') : _('Щойно клуб складе групи, тут з’являться ваша група й суддя.', 'As soon as the club makes groups, yours will appear here.')), f.phase === 'checkin' ? timer(_('До закриття чекіну', 'Until check-in closes'), t.starts_at! - 10 * MIN, f.now) : '') }), body(judgeCard, two([h2(_('Поки чекаєте', 'While you wait')), steps([{ t: _('Відкрийте Hearthstone', 'Open Hearthstone'), s: _('Регіон Європа', 'Europe region') }, { t: _('Перевірте, чи обидва судді у друзях', 'Check that both judges are your friends') }])], [h2(_('Судді турніру', 'Judges')), judgesList(v, f)])));
  if (f.phase === 'closed') return show(hero(_('Ви не відмітилися', 'You did not check in'), { long: true, line: L, sub: S, birds: emptyWire(), card: info(_('Напишіть клубу просто зараз', 'Contact the club right now'), p(_('Запасного на ваше місце немає. Клуб ще може відмітити вас вручну.', 'No reserve took your place. The club can still check you in.')), write) }));
  const s = t.starts_at, checkAt = s === null ? '' : _(`Відмітитися з ${time(s - 30 * MIN)} до ${time(s - 10 * MIN)}`, `Check in from ${time(s - 30 * MIN)} to ${time(s - 10 * MIN)}`);
  const foot = html`<div class="acts">${s ? link(`${base}/calendar.ics`, _('Додати в календар', 'Add to calendar'), 'o') : ''}${act(`${base}/withdraw`, e.state === 'reserve' ? _('Вийти з черги', 'Leave the queue') : _('Скасувати участь', 'Withdraw'), 't', { hold: true, sure: _('Точно? Ваше місце отримає інший гравець.', 'Are you sure? Another player will get your place.') })}</div>`;
  if (e.state === 'reserve') {
    const no = f.queue.findIndex((x) => x.id === e.id) + 1;
    return show(hero(_(`Запасний, номер у черзі ${no}`, `Reserve, number ${no} in the queue`), { long: true, line: L, sub: S, birds: queue('hs'), card: info(_('Що це означає', 'What it means'), p(_('Усі місця зайнято. Якщо хтось скасує участь або не відмітиться, місце отримає перший у черзі.', 'All places are taken. If someone withdraws or does not check in, the first in the queue gets the place.'))) }), body(two([h2(_('Що зробити до старту', 'Before the start')), steps([{ t: _('Додати суддів у друзі', 'Add the judges as friends') }, { t: checkAt, s: _('Місце отримує лише той, хто відмітився', 'Only those who checked in get a place') }])], [h2(_('Судді турніру', 'Judges')), judgesList(v, f)]), foot));
  }
  const at = f.in.findIndex((x) => x.id === e.id);
  const wire = flock(Array.from({ length: t.places }, (_x, i) => ({ id: `p${i}`, on: i < f.in.length })), { kit: 'hs', star: `p${at}`, height: 112, label: _(`Зайнято ${f.in.length} з ${t.places} місць`, `${f.in.length} of ${t.places} places taken`) });
  return show(hero(e.promoted_at ? _('Ви граєте!', 'You are playing!') : _('Ви в турнірі', 'You are in'), { line: L, sub: S, birds: wire, card: info(_('Судді турніру', 'Judges'), p(_('Додайте обох у друзі, інакше вас не запросять у лобі.', 'Add both as friends, otherwise you cannot be invited to the lobby.')), judgesList(v, f)) }), body(judgeCard, h2(_('Що зробити до старту', 'Before the start')), steps([{ t: _('Зареєструватися', 'Register'), s: _('Готово', 'Done'), done: true }, { t: _('Додати суддів у друзі', 'Add the judges as friends'), s: _('Без цього вас не запросять у лобі', 'Otherwise you cannot be invited') }, { t: checkAt, s: _('Кнопка з’явиться тут і на сторінці турніру', 'The button will appear here and on the tournament page') }], true), foot));
}

/** Суддю призначили вже після відкриття чекіну, а гравець ще не позначив, що надіслав запит. */
const newJudge = (f: Full, e: Entry, stage: Stage) => { const j = f.judge(stage); return j && j.id !== e.id && e.ack_judge !== j.id && (stage === 'F' || (j.judge_at !== null && f.t.starts_at !== null && j.judge_at > f.t.starts_at - 30 * MIN)) ? j : undefined; };
const ackCard = (v: View, f: Full, j: Entry, stage: Stage, ...x: Kid[]) => now(v, v._('Додайте суддю в друзі', 'Add the judge as a friend'), p(v._(`${j.name} збирає лобі. Без цього вас не запросять.`, `${j.name} gathers the lobby. Without this you cannot be invited.`)), list(judgeRow(v, j, stageName(v, stage))), x, act(`/t/${f.t.slug}/ack`, v._('Позначити, що запит надіслано', 'Mark the request as sent')));
const groupList = (v: View, es: Entry[], e: Entry, j?: Entry) => html`<div class="only-slim">${h2(v._('Ваша група', 'Your group'))}${list(es.map((x) => row(x.name + (x.id === e.id ? ` ${v._('(ви)', '(you)')}` : ''), null, x.id === j?.id ? html`<small>${v._('Суддя', 'Judge')}</small>` : '', x.id === e.id)))}</div>`;

function grouped(v: View, f: Full, e: Entry) {
  const { _ } = v, g = e.grp!, es = f.members(g), j = f.judge(g), fresh = newJudge(f, e, g), mine = j?.id === e.id;
  const c = mine ? info(_('Ви збираєте лобі', 'You gather the lobby'), p(_('Запросіть гравців своєї групи й зіграйте разом з ними.', 'Invite the players of your group and play with them.')), link(`/judge/${f.t.slug}`, _('Відкрити лобі судді', 'Open the judge page')))
    : fresh ? ackCard(v, f, fresh, g, timer(_('До першої гри', 'Until the first game'), f.t.starts_at!, f.now))
      : info(_('Клуб ось-ось почне турнір', 'The club is about to start'), p(_('Відкрийте Hearthstone, регіон Європа.', 'Open Hearthstone, Europe region.')), j ? list(judgeRow(v, j, _('Збирає лобі', 'Gathers the lobby'))) : p(_('Суддю ще призначають.', 'The judge is being named.'), 'muted'));
  return page(v, _('Мій турнір', 'My tournament'), 'my', [hero(mine ? (g === 'S' ? _('Ви суддя лобі', 'You judge the lobby') : _(`Ви суддя групи ${g}`, `You judge group ${g}`)) : _(`Ви граєте! ${stageName(v, g)}`, `You are playing! ${stageName(v, g)}`), { line: line(v, f), sub: solo(v), long: true, card: c, birds: nameWire(v, es, () => true, { me: e, judge: (x) => x.id === j?.id, look: [400, 20] }) }), body(groupList(v, es, e, j))], { live: true });
}

function playing(v: View, f: Full, e: Entry) {
  const { _ } = v, t = f.t, base = `/t/${t.slug}`, toTable = (o: '' | 'o' = 'o', s?: Stage) => link(`${base}/table${s ? `?s=${s}` : ''}`, _('До таблиці', 'To the table'), o);
  const show = (h: Kid, b: Kid = '') => page(v, _('Мій турнір', 'My tournament'), 'my', [h, b], { live: t.status === 'live' });
  const inFinal = !!e.finalist, stage: Stage = inFinal ? 'F' : e.grp!, es = f.members(stage), j = f.judge(stage), g = f.current(stage), mine = isJudge(f, v.user, stage);
  const place = (s: Stage) => f.standings(s).findIndex((r) => r.entry === e.id) + 1;
  const last: Stage = f.stages.length === 2 ? 'F' : 'S';
  if (t.status === 'finished' || (last === 'S' && !g)) {
    const pl = place(inFinal ? 'F' : e.grp!), won = pl === 1 && stage === last, done = t.status === 'finished';
    return show(hero(won ? _('Ви перемогли!', 'You won!') : inFinal || last === 'S' ? _(`${pl} місце`, `Place ${pl}`) : _(`${pl} місце у групі ${e.grp}`, `Place ${pl} in group ${e.grp}`), { line: line(v, f), sub: solo(v), birds: won ? crowd(true, 640, -260, 'hs') : flock(es.map((x) => ({ id: `e${x.id}`, on: true })), { kit: 'hs', star: `e${e.id}`, look: [640, -300] }), card: info(done ? _('Турнір завершено', 'The tournament is over') : _('Результати попередні', 'Results are preliminary'), p(done ? _('Дякуємо, що зіграли.', 'Thank you for playing.') : _('Клуб перевіряє підсумок.', 'The club is checking the result.')), link(`${base}/table`, _('Дивитися результати', 'See the results'))) }));
  }
  const wire = nameWire(v, es, (x) => { const s = g && f.seat(g.id, x.id); return g?.status !== 'lobby' || !s || !s.absent; }, { me: e, judge: (x) => x.id === j?.id, look: [238, 60], sing: inFinal && !g?.started_at && g?.no === 1, label: '' });
  if (!g) {
    // Група дограла, фіналу ще немає або гравець у нього не пройшов.
    const pl = place(e.grp!), both = f.stages.every((s) => f.done(s)), fin = f.stageGames('F').length > 0;
    if (pl <= 4 && !fin) return show(hero(_(`${pl} місце у групі ${e.grp}`, `Place ${pl} in group ${e.grp}`), { line: line(v, f), sub: solo(v), birds: wire, card: info(_('Ви у четвірці, що йде у фінал', 'You are in the top four'), p(both ? _('Клуб підтверджує склад фіналу.', 'The club is confirming the final.') : _('Чекаємо, доки дограє друга група.', 'Waiting for the other group to finish.')), toTable('')) }));
    return show(hero(_(`${pl} місце у групі ${e.grp}`, `Place ${pl} in group ${e.grp}`), { line: line(v, f), sub: solo(v), birds: wire, card: info(fin ? _('Фінал уже почався', 'The final has started') : _('Далі фінал', 'The final is next'), p(_('У фінал ідуть перші четверо. Дякуємо за гру.', 'The top four go to the final. Thank you for playing.')), link(`${base}/table?s=${fin ? 'F' : e.grp}`, fin ? _('Дивитися фінал', 'Watch the final') : _('До таблиці', 'To the table'))) }));
  }
  const head = _(`${stageName(v, stage)}, гра ${g.no} з ${f.stageGames(stage).length}`, `${stageName(v, stage)}, game ${g.no} of ${f.stageGames(stage).length}`);
  const fresh = newJudge(f, e, stage), seat = f.seat(g.id, e.id);
  let c: Kid;
  if (mine) c = info(_('Ви збираєте лобі', 'You gather the lobby'), p(g.status === 'playing' ? _('Після гри внесіть місця всіх, і своє теж.', 'After the game enter everyone’s places, yours too.') : _('Запросіть гравців і зіграйте разом з ними.', 'Invite the players and play with them.')), link(`/judge/${t.slug}`, _('Відкрити лобі судді', 'Open the judge page')), toTable('o', stage));
  else if (fresh) c = ackCard(v, f, fresh, stage);
  else if (g.status === 'lobby') c = info(_('Прийміть запрошення в грі', 'Accept the invite in the game'), p(_('Запрошення надішле суддя вашої групи.', 'The judge of your group will send it.')), j ? list(judgeRow(v, j, _('Збирає лобі', 'Gathers the lobby'))) : '', timer(_('Лобі чекає ще', 'The lobby waits for'), g.lobby_at! + 10 * MIN, f.now), seat?.here ? p(_('Суддя бачить вас у лобі.', 'The judge sees you in the lobby.')) : seat?.help_at ? p(_(`Звернення надіслано о ${time(seat.help_at)}. Його бачать суддя й клуб.`, `Request sent at ${time(seat.help_at)}. The judge and the club see it.`)) : act(`${base}/help`, _('Не отримав запрошення', 'I got no invite'), 'o'));
  else if (g.status === 'playing') c = info(_('Гра триває', 'The game is on'), p(_('Успіхів! Місця з’являться в таблиці, щойно суддя їх внесе.', 'Good luck! Places appear in the table once the judge enters them.')), toTable('o', stage));
  else c = info(_('Невелика перерва', 'A short break'), p(_(`Суддя скоро збере гру ${g.no}. Лишайтеся в Hearthstone.`, `The judge will soon gather game ${g.no}. Stay in Hearthstone.`)), toTable('o', stage));
  return show(hero(inFinal && g.no === 1 && g.status === 'wait' ? _('Ви у фіналі', 'You are in the final') : head, { line: line(v, f), sub: inFinal ? _('Три гри, очки з нуля', 'Three games, points start from zero') : solo(v), birds: wire, card: c }), body(groupList(v, es, e, j)));
}

export function tablePage(v: View, f: Full, want: string | undefined) {
  const { _ } = v, t = f.t, base = `/t/${t.slug}`, me = f.of(v.user), fin = f.stageGames('F').length > 0, all: Stage[] = f.stages.length === 2 ? ['A', 'B', 'F'] : f.stages;
  if (!f.games.length) return page(v, _('Таблиця', 'Table'), 'list', hero(_('Таблиці ще немає', 'No table yet'), { line: line(v, f), sub: solo(v), birds: emptyWire(), card: info(_('Чекаємо на першу гру', 'Waiting for the first game'), link(base, _('До турніру', 'To the tournament'))) }));
  const s = all.find((x) => x === want) ?? (fin ? 'F' : (me?.grp ?? all[0]!)), done = t.status === 'finished', rows = f.standings(s), last = all.at(-1)!, win = rows[0] && f.entry(rows[0].entry);
  const tabs = all.length > 1 ? html`<nav class="tabs" aria-label="${_('Етап', 'Stage')}">${all.map((x) => html`<a href="${base}/table?s=${x}" ${x === s ? svg('aria-current="true"') : ''}>${stageName(v, x)}</a>`)}</nav>` : '';
  const top = done && s === last && win
    ? html`<div class="winner">${tag(_('Завершено', 'Finished'), true)}<p><b>${_('Переможець', 'Winner')}</b></p><h1>${win.name}</h1><h2>${nb(points(v, rows[0]!.total))}</h2><p>${_('Тепер сюди дивляться всі.', 'Now everyone is looking this way.')}</p><div class="birds">${svg(crowd(true, 640, -260, 'hs'))}</div></div>`
    : band(me ? _('Таблиця', 'Table') : title(v, t), html`<p class="tags">${tag(done ? _('Завершено', 'Finished') : liveTitle(v, f), true)}${done ? '' : tag(_('Попередні результати', 'Preliminary results'))}</p>`, flock(rows.map((r) => ({ id: `e${r.entry}`, on: true })), { kit: 'hs', star: me && rows.some((r) => r.entry === me.id) ? `e${me.id}` : null, look: [-500, 60], label: '' }));
  const lastSaved = Math.max(0, ...f.games.map((g) => g.saved_at ?? 0));
  const mineSaved = me ? f.stageGames(s).filter((g) => g.status === 'saved' && f.seat(g.id, me.id)?.place) : [], can = t.status === 'live' && (s === 'F' || !fin);
  return page(v, _('Таблиця', 'Table'), me ? 'my' : 'list', [top, body(
    html`<div class="bar">${tabs}${done ? html`<button class="btn" type="button" data-share="${title(v, t)}">${_('Поділитися результатом', 'Share the result')}</button>` : lastSaved ? html`<span class="muted">${_(`Оновлено о ${time(lastSaved)}`, `Updated at ${time(lastSaved)}`)}</span>` : ''}</div>`,
    s === 'F' && !fin ? p(_('Фінал складемо, щойно дограють обидві групи.', 'The final is set once both groups finish.')) : table(v, f, s, me),
    done ? tieNote(v, f, s, rows) : '', s === 'S' ? p(_('Одне лобі, фіналу немає: рахуємо всі 4 гри.', 'One lobby, no final: all 4 games count.'), 'muted') : '',
    html`<div class="two foot"><div>${scoring(v)}</div>${can && mineSaved.length ? html`<details class="pick"><summary class="btn o">${_('Моє місце хибне', 'My place is wrong')}</summary>${mineSaved.map((g) => link(`${base}/dispute/${g.id}`, _(`Гра ${g.no}`, `Game ${g.no}`), 'o', true))}</details>` : html`<div></div>`}</div>`,
  )], { live: t.status === 'live' });
}

export const placeText = (v: View, s: { place: number | null; place_to: number | null; points: number | null } | undefined) => !s?.place ? '–' : `${v._(s.place === s.place_to ? `${s.place} місце` : `${s.place}–${s.place_to} місце`, s.place === s.place_to ? `Place ${s.place}` : `Places ${s.place}–${s.place_to}`)}, ${points(v, s.points!)}`;
export function disputePage(v: View, f: Full, g: Game, e: Entry, error = '') {
  const { _ } = v, s = f.seat(g.id, e.id), n = f.seats.filter((x) => x.game_id === g.id && x.place).length, open = f.openDisputes().find((d) => d.game_id === g.id && d.entry_id === e.id);
  const shot = html`<div class="perched"><div class="birds">${svg(sitters([], { pair: true, kit: 'hs' }))}</div>${card('line', h3(_('Знімок від судді', 'Judge’s screenshot')), g.shot ? html`<a href="/shot/${g.id}"><img class="shot" src="/shot/${g.id}" alt="${_(`Знімок екрана гри ${g.no}`, `Screenshot of game ${g.no}`)}"></a>` : p(_('Знімка немає.', 'No screenshot.'), 'muted'))}</div>`;
  const facts = html`<dl class="kv"><div><dt>${_('Гра', 'Game')}</dt><dd>${stageName(v, g.stage)}, ${_('гра', 'game')} ${g.no}</dd></div><div><dt>${_('У таблиці', 'In the table')}</dt><dd>${placeText(v, s)}</dd></div></dl>`;
  if (open) return page(v, _('Оскарження', 'Dispute'), 'my', body(two([html`<h1>${_('Надіслано клубу', 'Sent to the club')}</h1>`, facts, p(_(`Ви назвали ${open.claimed} місце. Доки клуб не вирішить, у таблиці буде позначка «Оскаржено».`, `You claimed place ${open.claimed}. The table shows “Disputed” until the club decides.`)), link(`/t/${f.t.slug}/table?s=${g.stage}`, _('До таблиці', 'To the table'))], shot)), { live: true });
  return page(v, _('Оскарження', 'Dispute'), 'my', body(two(html`<form method="post"><h1>${nb(_('Яке місце правильне?', 'Which place is right?'))}</h1>${error ? html`<p class="error" role="alert">${error}</p>` : ''}${facts}${select(_('Правильне місце', 'Right place'), 'place', Array.from({ length: n }, (_x, i) => [i + 1, _(`${i + 1} місце`, `Place ${i + 1}`)]), null, { attrs: 'required', empty: _('Оберіть місце', 'Choose a place') })}${field(_('Що сталося, за бажанням', 'What happened, optional'), 'note', '', { area: 3, attrs: 'maxlength="500"' })}${p(_('Доки клуб не вирішить, у таблиці буде позначка «Оскаржено».', 'The table shows “Disputed” until the club decides.'))}<div class="acts"><button class="btn">${_('Надіслати клубу', 'Send to the club')}</button>${link(`/t/${f.t.slug}/table?s=${g.stage}`, _('Закрити', 'Close'), 'o')}</div></form>`, shot)));
}

export function profilePage(v: View, items: Mine[]) {
  const { _ } = v, u = v.user!, bnet = !u.bnet_id.startsWith('faceit:'), on = tag(_('Під’єднано', 'Connected')), add = (to: string, t: string) => html`<a class="btn o mini" href="/auth/${to}?next=/profile" aria-label="${_('Під’єднати', 'Connect')} ${t}">${_('Під’єднати', 'Connect')}</a>`;
  const state = (m: Mine) => (m.status === 'cancelled' ? _('Скасовано', 'Cancelled') : m.state === 'reserve' ? _('Запасний', 'Reserve') : m.state === 'in' ? when(v, m.starts_at) : _('Без участі', 'Not playing'));
  return page(v, _('Профіль', 'Profile'), 'profile', [band(u.battletag.split('#')[0]!, p(bnet ? u.battletag : 'FACEIT'), flock([{ id: 'l', on: true }, { id: 'me', on: true }, { id: 'r', on: true }], { star: 'me', look: [-500, -20], label: '' })), body(two([
    h2(_('Мої турніри', 'My tournaments')), items.length ? list(items.map((m) => row(title(v, m), `${m.game === 'cs2' ? 'CS2' : 'Hearthstone'}, ${state(m)}`, link(`/my/${m.slug}`, _('Відкрити', 'Open'), 'o', true)))) : p(_('Ще жодного. Оберіть перший.', 'None yet. Choose your first one.')),
    html`<form method="post">${field(_('Пошта, за бажанням', 'Email, optional'), 'email', u.email, { type: 'email', attrs: 'autocomplete="email" maxlength="200"', hint: _('Її бачить лише клуб.', 'Only the club sees it.') })}${field(_('Клуб Ротаракту, за бажанням', 'Rotaract club, optional'), 'rotaract', u.rotaract, { attrs: 'maxlength="120"' })}<div class="acts"><button class="btn o">${_('Зберегти', 'Save')}</button></div></form>`,
  ], [h2(_('Акаунти', 'Accounts')), list(row('Battle.net', bnet ? u.battletag : _('Потрібен для Hearthstone', 'Needed for Hearthstone'), bnet ? on : add('bnet', 'Battle.net')), row('FACEIT', u.faceit_id ? u.faceit_name : _('За бажанням: покаже вашу команду CS2', 'Optional: shows your CS2 team'), u.faceit_id ? on : add('faceit', 'FACEIT')), row('Discord', _('Нагадування, за бажанням', 'Reminders, optional'), tag(_('Згодом', 'Later')))), act('/logout', _('Вийти', 'Sign out'), 't')]))]);
}
export const errorPage = (v: View, status: number, t: string) => page(v, t, '', hero(status === 404 ? v._('Тут порожньо', 'Nothing here') : status === 403 ? v._('Сюди не можна', 'Not allowed') : v._('Не вийшло', 'That did not work'), { birds: emptyWire(), card: info(t, link(v.path.startsWith('/club') ? '/club' : '/', v._('До турнірів', 'To tournaments'))) }));
