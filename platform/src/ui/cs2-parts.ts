// Спільні частини сторінок CS2: матч, сітка, склад, стан даних FACEIT.
import { html, nb, svg, time, when, type Kid, type View } from './layout.ts';
import { flock, squads, type FlockOpts } from './birds.ts';
import { card, h3, p, row, title } from './parts.ts';
import { ROSTER, type Cup, type Match, type Role, type Team } from '../cup.ts';

export const cs = (v: View) => v._('CS2, 5 на 5', 'CS2, 5 v 5');
export const cupLine = (v: View, c: Cup) => `${title(v, c.t)}, ${when(v, c.t.starts_at)}`;
export const teamsN = (v: View, n: number) => (v.lang === 'en' ? `${n} ${n === 1 ? 'team' : 'teams'}` : `${n}\u00a0${{ one: 'команда', few: 'команди' }[new Intl.PluralRules('uk').select(n) as 'one'] ?? 'команд'}`);
export const roundName = (v: View, c: Cup, round: number) => {
  const left = c.rounds.length - round;
  return left === 0 ? v._('Фінал', 'Final') : left === 1 ? v._('Півфінали', 'Semi-finals') : left === 2 ? v._('Чвертьфінали', 'Quarter-finals') : v._('1/8 фіналу', 'Round of 16');
};
export const matchName = (v: View, c: Cup, m: Match) => {
  const left = c.rounds.length - m.round, no = m.slot + 1;
  return left === 0 ? v._('Фінал', 'Final') : left === 1 ? v._(`Півфінал ${no}`, `Semi-final ${no}`) : left === 2 ? v._(`Чвертьфінал ${no}`, `Quarter-final ${no}`) : v._(`1/8 фіналу, матч ${no}`, `Round of 16, match ${no}`);
};
/** Назва сторони матчу; коли суперник ще невідомий, каже, звідки він прийде. */
export const sideName = (v: View, c: Cup, m: Match, side: 0 | 1) => {
  const t = c.team(side ? m.team_b : m.team_a);
  if (t) return t.name;
  if (m.how === 'bye') return v._('Без суперника', 'No opponent');
  const from = c.allMatches.find((x) => x.round === m.round - 1 && x.slot === m.slot * 2 + side);
  return from ? v._(`Переможець: ${matchName(v, c, from).toLowerCase()}`, `Winner of ${matchName(v, c, from).toLowerCase()}`) : v._('Ще невідомо', 'To be decided');
};
export const formatName = (v: View, m: Pick<Match, 'best_of'>) => (m.best_of === 1 ? v._('Одна карта', 'One map') : v._('До двох перемог', 'Best of three'));
export const stateText = (v: View, c: Cup, m: Match) => (c.t.status === 'cancelled' && m.status !== 'done' ? v._('Скасовано', 'Cancelled') : ({
  tbd: m.starts_at ? time(m.starts_at) : v._('Час згодом', 'Time to come'), time: m.starts_at ? time(m.starts_at) : v._('Час згодом', 'Time to come'),
  live: v._('Триває', 'Live'), await: v._('Очікуємо рахунок', 'Waiting for the score'), done: v._('Зіграно', 'Played'), walkover: v._('Технічна поразка', 'Walkover'), bye: v._('Далі без матчу', 'Through without a match'),
})[c.state(m)]);
/** Турнір скасовано: про це кажуть усі його сторінки, а не лише головна. */
export const offNote = (v: View, c: Cup) => (c.t.status === 'cancelled' ? card('dark', h3(v._('Турнір скасовано', 'The tournament is cancelled')), c.t.reason ? p(v._(`Причина: ${c.t.reason}`, `Reason: ${c.t.reason}`)) : '') : '');
/** Рахунок рядком «13 : 9» або порожньо. */
export const score = (m: Match) => (m.score_a === null || m.score_b === null ? '' : `${m.score_a} : ${m.score_b}`);

/** Рахунок фіналу з боку переможця: спершу його число. */
export const finalScore = (m: Match) => (score(m) && m.winner === m.team_b ? `${m.score_b} : ${m.score_a}` : score(m));

/** Один матч: дві команди, рахунок і стан словом. */
export function tie(v: View, c: Cup, m: Match, me?: Team) {
  const st = c.state(m), side = (i: 0 | 1) => {
    const id = i ? m.team_b : m.team_a, s = i ? m.score_b : m.score_a;
    return html`<span class="side-t${st === 'done' || st === 'walkover' || st === 'bye' ? (m.winner === id ? ' win' : ' out') : ''}${id === null ? ' tbd' : ''}${me && id === me.id ? ' mine' : ''}"><b>${sideName(v, c, m, i)}${me && id === me.id ? ` ${v._('(ви)', '(you)')}` : ''}</b>${s !== null ? html`<i>${s}</i>` : ''}</span>`;
  };
  return html`<a class="tie ${st}" href="/t/${c.t.slug}/match/${m.id}"><span class="tie-s"><span class="vh">${matchName(v, c, m)}. </span>${stateText(v, c, m)}</span>${side(0)}${side(1)}</a>`;
}
/** Уся сітка на комп'ютері; на телефоні один етап, обраний вкладкою. on: номер раунду. */
export const bracket = (v: View, c: Cup, on: number, base: string, me?: Team) => html`<nav class="tabs only-slim-f" aria-label="${v._('Етап', 'Stage')}">${c.rounds.map((_r, i) => html`<a href="${base}?r=${i + 1}" ${i + 1 === on ? svg('aria-current="true"') : ''}>${roundName(v, c, i + 1)}</a>`)}</nav>
<div class="bracket r${c.rounds.length}">${c.rounds.map((r, i) => html`<section class="round${i + 1 === on ? ' on' : ''}"><h2 class="small">${roundName(v, c, i + 1)}</h2><ol>${r.map((m) => html`<li>${tie(v, c, m, me)}</li>`)}</ol></section>`)}</div>`;

/** Склад команди на дроті: п'ять місць, порожні кільцями. */
export const teamWire = (v: View, c: Cup, t: Team, o: FlockOpts & { you?: string } = {}) => {
  const main = c.main(t.id);
  return flock(Array.from({ length: Math.max(ROSTER, main.length) }, (_x, i) => ({ id: `m${main[i]?.id ?? `x${i}`}`, name: main[i]?.nickname ?? ' ', on: !!main[i], note: main[i]?.captain ? v._('Капітан', 'Captain') : undefined })), { kit: 'cs2', star: null, height: 132, label: v._(`У складі ${main.length} з ${ROSTER}`, `${main.length} of ${ROSTER} in the line-up`), you_label: v._('(ви)', '(you)'), ...o });
};
/** Усі команди турніру: вільні місця кільцями. */
export const cupWire = (v: View, c: Cup, o: { me?: Team; look?: [number, number]; sing?: boolean } = {}) =>
  squads([...c.teams.map((t) => ({ id: `t${t.id}`, on: Math.min(ROSTER, c.main(t.id).length), name: t.name, mine: t.id === o.me?.id })), ...(c.t.status === 'open' && c.t.bracket_at === null && c.t.settled_at === null ? Array.from({ length: c.free }, (_x, i) => ({ id: `f${i}`, on: 0 })) : [])],
    { kit: 'cs2', look: o.look, sing: o.sing, label: v._(`Зібралося ${c.teams.length} з ${c.t.places} команд`, `${c.teams.length} of ${c.t.places} teams are in`) });
export const level = (v: View, n: number | null) => (n === null ? v._('рівень невідомий', 'level unknown') : v._(`рівень FACEIT ${n}`, `FACEIT level ${n}`));
export const rosterList = (v: View, c: Cup, t: Team, meId?: string | null) => html`<ul class="rows">${c.members(t.id).map((m) => row(`${m.nickname}${meId && m.faceit_id === meId ? ` ${v._('(ви)', '(you)')}` : ''}`, [m.captain ? v._('Капітан', 'Captain') : m.sub ? v._('Запасний', 'Substitute') : '', level(v, m.level)].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()), null, !!meId && m.faceit_id === meId))}</ul>`;
export const roleName = (v: View, r: Role) => ({ any: v._('Будь-яка роль', 'Any role'), entry: v._('Заходжу першим', 'Entry'), awp: v._('Снайпер (AWP)', 'AWP'), support: v._('Підтримка', 'Support'), lurk: v._('Обхід (lurk)', 'Lurker'), igl: v._('Веду гру (IGL)', 'In-game leader') })[r];
/** Дані старі: кажемо це прямо й показуємо, станом на коли. */
export const staleNote = (v: View, c: Cup) => (c.stale ? card('dark', h3(v._('FACEIT зараз не відповідає', 'FACEIT is not responding')), p(v._(`Показуємо рахунки станом на ${time(c.t.sync_at!)}. Оновимо, щойно зв’язок повернеться.`, `Scores are as of ${time(c.t.sync_at!)}. We will update them once the connection is back.`))) : '');
export const freshness = (v: View, c: Cup) => (c.t.sync_at && !c.stale ? html`<p class="muted">${v._(`Дані FACEIT, оновлено о ${time(c.t.sync_at)}`, `FACEIT data, updated at ${time(c.t.sync_at)}`)}</p>` : '');
export const out = (href: string, t: string, kind: '' | 'o' | 't' = '') => html`<a class="btn ${kind}" href="${href}" rel="noopener">${t}</a>`;
export const mapsList = (v: View, m: Match) => (m.maps.length ? html`<table class="plain maps"><thead><tr><th>${v._('Карта', 'Map')}</th><th class="num">${v._('Рахунок', 'Score')}</th></tr></thead><tbody>${m.maps.map((x, i) => html`<tr><td><b>${x.map || v._(`Карта ${i + 1}`, `Map ${i + 1}`)}</b></td><td class="num">${x.a} : ${x.b}</td></tr>`)}</tbody></table>` : '');
/** Верх матчу: дві команди й велике число посередині. */
export const versus = (v: View, c: Cup, m: Match, mid: Kid) => html`<div class="versus"><h1 class="${Math.max(sideName(v, c, m, 0).length, sideName(v, c, m, 1).length) > 14 ? 'long' : ''}"><span>${nb(sideName(v, c, m, 0))}</span><span class="vh"> ${v._('проти', 'versus')} </span><span class="vs-mid" aria-hidden="true">${mid}</span><span>${nb(sideName(v, c, m, 1))}</span></h1></div>`;
