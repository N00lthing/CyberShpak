import { html, nb, svg, time, when, type Kid, type View } from './layout.ts';
import { flock, type FlockOpts, type Perch } from './birds.ts';
import type { Entry, Full, Listed } from '../store.ts';
import type { Stage, Standing } from '../rules.ts';

export const title = (v: View, t: { title: string; title_en: string }) => (v.lang === 'en' && t.title_en) || t.title;
export const stageName = (v: View, s: Stage) => (s === 'F' ? v._('Фінал', 'Final') : s === 'S' ? v._('Лобі', 'Lobby') : v._(`Група ${s}`, `Group ${s}`));
export const pts = (n: number) => String(n).replace('.', ',');
/** 1 очко, 2 очки, 5 очок, 3,5 очка */
export const points = (v: View, n: number) => {
  if (v.lang === 'en') return `${n} ${n === 1 ? 'point' : 'points'}`;
  const k = Number.isInteger(n) ? new Intl.PluralRules('uk').select(n) : 'other';
  return `${pts(n)}\u00a0${k === 'one' ? 'очко' : k === 'few' ? 'очки' : k === 'other' ? 'очка' : 'очок'}`;
};
export const players = (v: View, n: number) => (v.lang === 'en' ? `${n} ${n === 1 ? 'player' : 'players'}` : `${n}\u00a0${{ one: 'гравець', few: 'гравці' }[new Intl.PluralRules('uk').select(n) as 'one'] ?? 'гравців'}`);

export const tag = (t: Kid, dark = false) => html`<span class="tag${dark ? ' dark' : ''}">${t}</span>`;
export const h2 = (t: string) => html`<h2>${nb(t)}</h2>`;
export const h3 = (t: string) => html`<h3>${nb(t)}</h3>`;
export const p = (t: string, cls = '') => html`<p class="${cls}">${nb(t)}</p>`;
export const link = (href: string, t: string, kind: '' | 'o' | 't' = '', mini = false) => html`<a class="btn ${kind} ${mini ? 'mini' : ''}" href="${href}">${t}</a>`;
/** Кнопка-форма: одна дія, одна кнопка. sure: перепитати; hold: ще й потримати кнопку, бо дію важко повернути. */
export const act = (action: string, t: string, kind: '' | 'o' | 't' = '', o: { mini?: boolean; data?: Record<string, string | number>; sure?: string; hold?: boolean; off?: boolean } = {}) =>
  html`<form method="post" action="${action}" ${o.sure ? svg(`data-sure="${o.sure.replace(/"/g, '&quot;')}"${o.hold ? ' data-hold' : ''}`) : ''}>${Object.entries(o.data ?? {}).map(([k, x]) => html`<input type="hidden" name="${k}" value="${x}">`)}<button class="btn ${kind} ${o.mini ? 'mini' : ''}" ${o.off ? svg('disabled') : ''}>${t}</button></form>`;
export const copy = (v: View, tagText: string) => html`<button type="button" class="btn o mini" data-copy="${tagText}" data-done="${v._('Скопійовано', 'Copied')}" aria-label="${v._('Копіювати', 'Copy')} ${tagText}">${v._('Копіювати', 'Copy')}</button>`;
export const row = (a: Kid, sub?: Kid, right?: Kid, me = false) => html`<li class="row${me ? ' me' : ''}"><div><b>${a}</b>${sub ? html`<small>${sub}</small>` : ''}</div>${right ? html`<div class="acts">${right}</div>` : ''}</li>`;
export const list = (...x: Kid[]) => html`<ul class="rows">${x}</ul>`;
export const more = (t: string, sub: string, body: Kid) => html`<details class="more"><summary><span><b>${t}</b><small>${sub}</small></span></summary><div>${body}</div></details>`;
export const timer = (label: string, until: number, now: number) => {
  const s = Math.max(0, Math.round((until - now) / 1000)), h = Math.floor(s / 3600), two = (x: number) => String(x).padStart(2, '0');
  return html`<div class="timer"><b>${label}</b><time role="timer" data-left="${s}">${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : two(Math.floor(s / 60))}:${two(s % 60)}</time></div>`;
};
export const steps = (x: { t: string; s?: Kid; done?: boolean }[], wide = false) => html`<ol class="steps${wide ? ' cols' : ''}">${x.map((i) => html`<li class="${i.done ? 'done' : ''}"><div><b>${nb(i.t)}</b>${i.s ? html`<small>${i.s}</small>` : ''}</div></li>`)}</ol>`;
export const card = (kind: 'peach' | 'line' | 'dark', ...x: Kid[]) => html`<section class="card ${kind}">${x}</section>`;
export const now = (v: View, t: string, ...x: Kid[]) => html`<section class="card now"><p class="kick">${v._('Що робити зараз', 'What to do now')}</p><h2>${nb(t)}</h2>${x}</section>`;
export const info = (t: string, ...x: Kid[]) => html`<section class="card now"><h2 class="small">${nb(t)}</h2>${x}</section>`;
export const field = (label: string, name: string, value: string | number, o: { hint?: string; type?: string; area?: number; attrs?: string } = {}) =>
  html`<label class="field"><span>${label}</span>${o.area ? html`<textarea name="${name}" rows="${o.area}" ${svg(o.attrs ?? '')}>${value}</textarea>` : html`<input name="${name}" type="${o.type ?? 'text'}" value="${value}" ${svg(o.attrs ?? '')}>`}${o.hint ? html`<small>${o.hint}</small>` : ''}</label>`;
export const select = (label: string, name: string, opts: [string | number, string][], value: string | number | null, o: { attrs?: string; hide?: boolean; empty?: string } = {}) =>
  html`<label class="field"><span class="${o.hide ? 'vh' : ''}">${label}</span><select name="${name}" ${svg(o.attrs ?? '')}>${o.empty !== undefined ? html`<option value="">${o.empty}</option>` : ''}${opts.map(([k, t]) => html`<option value="${k}" ${String(k) === String(value) ? svg('selected') : ''}>${t}</option>`)}</select></label>`;

/** Верх сторінки: стан великими літерами, дія в картці, внизу зграя. */
export const hero = (t: string, o: { tag?: Kid; line?: Kid; sub?: Kid; extra?: Kid; card?: Kid; birds?: string; long?: boolean }) =>
  html`<div class="hero"><div class="hero-in"><div class="hero-t">${o.tag ? tag(o.tag, true) : ''}<h1 class="${o.long || t.length > 24 ? 'long' : ''}">${nb(t)}</h1>${o.line ? html`<p class="line">${o.line}</p>` : ''}${o.sub ? html`<p class="sub">${o.sub}</p>` : ''}${o.extra ?? ''}</div>${o.card ?? ''}</div>${o.birds ? html`<div class="birds">${svg(o.birds)}</div>` : ''}</div>`;
export const band = (t: string, sub: Kid, birds = '') => html`<div class="band"><div><h1>${nb(t)}</h1>${sub}</div>${birds ? html`<div class="birds">${svg(birds)}</div>` : ''}</div>`;
export const body = (...x: Kid[]) => html`<div class="body">${x}</div>`;
export const two = (a: Kid, b: Kid, cls = '') => html`<div class="two ${cls}"><div>${a}</div><div>${b}</div></div>`;

export const line = (v: View, f: Full) => `${title(v, f.t)}, ${when(v, f.t.starts_at)}`;
export const solo = (v: View) => v._('Hearthstone, соло', 'Hearthstone, solo');

/** Місця турніру на дроті: зайняті птахами, вільні кільцями. */
export const seatsWire = (v: View, taken: number, places: number, o: FlockOpts & { me?: boolean } = {}) =>
  flock(spread(taken, places).map((on, i) => ({ id: `p${i}`, on })), { label: v._(`Зайнято ${taken} з ${places} місць`, `${taken} of ${places} places taken`), kit: 'hs', ...o });
/** Розкидає вільні місця рівномірно, щоб дріт виглядав живим. */
export function spread(taken: number, places: number): boolean[] {
  return Array.from({ length: places }, (_, i) => Math.floor(((i + 1) * taken) / places) > Math.floor((i * taken) / places));
}
export const nameWire = (v: View, es: Entry[], here: (e: Entry) => boolean, o: FlockOpts & { me?: Entry; judge?: (e: Entry) => boolean } = {}) => {
  const miss = es.filter((e) => !here(e)).map((e) => e.name);
  const birds: Perch[] = es.map((e) => ({ id: `e${e.id}`, name: e.name, on: here(e), note: o.judge?.(e) ? v._('Суддя', 'Judge') : undefined }));
  return flock(birds, { kit: 'hs', ...o, you: o.me && `e${o.me.id}`, star: o.star ?? (o.me ? undefined : null), you_label: v._('(ви)', '(you)'), label: o.label ?? (miss.length ? v._(`Ще немає: ${miss.join(', ')}`, `Not here yet: ${miss.join(', ')}`) : v._('Усі на місці', 'Everyone is here')) });
};

export function table(v: View, f: Full, stage: Stage, me?: Entry) {
  const rows = f.standings(stage), gs = f.stageGames(stage), games = rows[0]?.games.length ?? 3, cut = stage === 'A' || stage === 'B';
  const open = new Set(f.openDisputes().filter((d) => gs.some((g) => g.id === d.game_id)).map((d) => d.entry_id));
  return html`<table class="score g${games}"><caption class="vh">${stageName(v, stage)}</caption><thead><tr><th scope="col">№</th><th scope="col" class="nm">${v._('Гравець', 'Player')}</th>${Array.from({ length: games }, (_, i) => html`<th scope="col"><span class="wd">${v._('Гра', 'Game')} </span><span class="sl">${v._('Г', 'G')}</span>${i + 1}</th>`)}<th scope="col">${v._('Сума', 'Total')}</th></tr></thead>
<tbody>${rows.map((r, i) => {
    const e = f.entry(r.entry)!;
    return html`<tr class="${e.id === me?.id || (!me && !cut && i === 0 && r.total > 0) ? 'me' : ''}"><td class="pos">${i + 1}</td><td class="nm">${e.name}${e.id === me?.id ? ` ${v._('(ви)', '(you)')}` : ''}${open.has(e.id) ? html` ${tag(v._('Оскаржено', 'Disputed'), true)}` : ''}</td>${r.games.map((g) => html`<td>${g === null ? '–' : pts(g)}</td>`)}<td class="sum">${pts(r.total)}</td></tr>${cut && i === 3 && rows.length > 4 ? html`<tr class="cut"><td colspan="${games + 3}">${v._('Перші чотири йдуть у фінал', 'The top four go to the final')}</td></tr>` : ''}`;
  })}</tbody></table>`;
}
export const tieNote = (v: View, f: Full, stage: Stage, rows: Standing[]) => {
  const [a, b] = rows;
  if (!a || !b || a.total !== b.total || !a.total) return '';
  const A = f.entry(a.entry)!.name, B = f.entry(b.entry)!.name;
  const why = a.firsts !== b.firsts ? v._('частіше був першим', 'more first places') : a.last !== b.last ? v._('краще зіграв останню гру', 'a better last game') : v._('частіше потрапляв у першу четвірку', 'more top-4 finishes');
  return p(v._(`${A} і ${B} мають однаково: ${points(v, a.total)}. ${A} вище, бо ${why}.`, `${A} and ${B} both have ${points(v, a.total)}. ${A} is higher: ${why}.`), 'muted');
};
export const scoring = (v: View) => p(v._('За місце: 1 дає 8 очок, 8 дає 1 очко. Хто вилетів разом, ділить очки порівну. За рівних очок вищий той, хто частіше був першим, далі той, хто краще зіграв останню гру.', 'Points per place: 1st gives 8, 8th gives 1. Players knocked out together split the points equally. On equal points the higher one has more first places, then a better last game.'), 'muted');
export const schedule = (v: View, f: Full) => {
  const s = f.t.starts_at;
  if (s === null) return p(v._('Час оголосимо разом із датою.', 'Times will be announced with the date.'));
  const m = 60_000, x: [string, string][] = [
    [time(s - 30 * m), v._('Чекін відкрито', 'Check-in opens')],
    [time(s - 10 * m), v._('Чекін закрито, вільні місця отримують запасні', 'Check-in closes, reserves take free places')],
    [time(s), v._('Перша гра', 'First game')],
    [v._('Наприкінці', 'At the end'), v._('Фінал із 3 ігор, якщо було дві групи', 'A 3-game final if there were two groups')],
  ];
  return html`<dl class="times">${x.map(([a, b]) => html`<div><dt class="${/\d/.test(a) ? '' : 'word'}">${a}</dt><dd>${nb(b)}</dd></div>`)}</dl>`;
};
export const text = (s: string) => html`<div class="prose">${s.split(/\n{2,}/).map((x) => html`<p>${x}</p>`)}</div>`;
export const statusName = (v: View, t: Pick<Listed, 'status' | 'starts_at'>, ph: string) => ({
  draft: v._('Чернетка', 'Draft'), registration: v._('Реєстрація', 'Registration'), checkin: v._('Чекін', 'Check-in'), closed: v._('Чекін закрито', 'Check-in closed'),
  live: v._('Триває', 'Live'), finished: v._('Завершено', 'Finished'), cancelled: v._('Скасовано', 'Cancelled'),
}[ph] ?? t.status);
