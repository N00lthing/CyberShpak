import { html, raw } from 'hono/html';
import type { User } from '../store.ts';

export type Html = ReturnType<typeof html>;
export type Kid = Html | string | number | false | null | undefined | Kid[];
export type Lang = 'uk' | 'en';
/** Усе, що сторінка знає про запит. */
export type View = { lang: Lang; user: User | null; now: number; path: string; dev: boolean; test?: boolean; _: (ua: string, en: string) => string; users?: { id: number; battletag: string; is_admin: number }[]; notice?: string; cs2?: boolean };
export const svg = (s: string) => raw(s);
export { html };

const NB = '\u00a0';
/** Короткі слова й числа не відриваються від наступного слова. */
export const nb = (t: string) => t
  .replace(/(?<![\p{L}’])(в|у|з|і|й|о|до|на|не|за|по|та|чи|із|№|a|an|to|of|in|at) (?=\S)/giu, `$1${NB}`)
  .replace(/ (A|B|\d{1,2})(?![\p{L}\d:.,])/gu, `${NB}$1`)
  .replace(/(\d) (?=(з|із|of|місць|місця|очок|очка|очко)(?!\p{L}))/gu, `$1${NB}`);

/** Створити форматувальник дати дорожче, ніж уся інша сторінка, тому тримаємо готові. */
const formats = new Map<string, Intl.DateTimeFormat>();
const f = (lang: Lang, o: Intl.DateTimeFormatOptions) => {
  const key = lang + Object.values(o).join();
  let x = formats.get(key);
  if (!x) formats.set(key, x = new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', { timeZone: 'Europe/Kyiv', ...o }));
  return x;
};
export const time = (ms: number) => f('uk', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
export function day(v: View, ms: number) {
  const p = Object.fromEntries(f(v.lang, { weekday: 'short', day: 'numeric', month: 'long' }).formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.weekday}, ${p.day}${NB}${p.month}`;
}
export const when = (v: View, ms: number | null) => (ms === null ? v._('Дату оголосимо згодом', 'Date to be announced') : `${day(v, ms)},${NB}${time(ms)}`);

export function page(v: View, title: string, on: 'list' | 'my' | 'profile' | 'club' | '', body: Kid, o: { live?: boolean } = {}) {
  const { _, user } = v;
  const link = (key: string, href: string, text: string) => html`<a href="${href}" ${on === key ? raw('aria-current="page"') : ''}>${text}</a>`;
  const other = v.lang === 'uk' ? 'en' : 'uk';
  return html`<!doctype html>
<html lang="${v.lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · ${_('Кібер-Шпак', 'Cyber Shpak')}</title>
${v.test ? raw('<meta name="robots" content="noindex">') : ''}<meta name="theme-color" content="#FFFFFF"><link rel="icon" href="/logo.png">
<link rel="preload" href="/fonts/rubik-cyr.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css"><script src="/app.js" defer></script><script src="/flock.js" defer></script>
</head>
<body${o.live ? raw(' data-live') : ''}>
${v.test ? html`<p class="trial">${_('Тестова версія. Люди й результати вигадані.', 'Test version. People and results are made up.')}</p>` : ''}<a class="skip" href="#main">${_('До вмісту', 'Skip to content')}</a>
<header class="top">
  <a class="brand" href="/"><img src="/logo.png" alt="" width="54" height="45"><span>${_('Кібер-Шпак', 'Cyber Shpak')}</span></a>
  <nav aria-label="${_('Головне меню', 'Main menu')}">${link('list', '/', _('Турніри', 'Tournaments'))}${user ? [link('my', '/my', _('Мій турнір', 'My tournament')), link('profile', '/profile', _('Профіль', 'Profile'))] : ''}${user?.is_admin ? link('club', '/club', _('Клуб', 'Club')) : ''}</nav>
  <div class="side"><a href="/lang/${other}?next=${encodeURIComponent(v.path)}" hreflang="${other}" aria-label="${_('Switch to English', 'Перейти на українську')}">${raw(v.lang === 'uk' ? '<b>UA</b> / EN' : 'UA / <b>EN</b>')}</a>${user ? html`<a class="who" href="/profile">${user.battletag.split('#')[0]}</a>` : html`<a href="/login?next=${encodeURIComponent(v.path)}">${_('Увійти', 'Sign in')}</a>`}</div>
</header>
<main id="main">${v.notice ? html`<p class="toast" role="status">${v.notice}</p>` : ''}${body}</main>
${v.dev ? devBar(v) : ''}
</body></html>`;
}

/** Панель лише для перевірки на своєму комп'ютері. */
const devBar = (v: View) => html`<details class="dev"><summary>Тест: ${v.user?.battletag ?? 'гість'}, ${when(v, v.now)}</summary>
<div><form method="post" action="/dev/login"><input type="hidden" name="next" value="${v.path}"><select name="id" aria-label="Увійти як"><option value="">Гість</option>${(v.users ?? []).map((u) => html`<option value="${u.id}" ${u.id === v.user?.id ? raw('selected') : ''}>${u.battletag}${u.is_admin ? ' (клуб)' : ''}</option>`)}</select><button>Увійти</button></form>
<form method="post" action="/dev/time"><input type="hidden" name="next" value="${v.path}">${[['5', '+5 хв'], ['10', '+10 хв'], ['60', '+1 год'], ...(v.cs2 ? [['soon', 'за 5 хв до старту'], ['begin', 'початок']] : [['checkin', 'до чекіну'], ['closed', 'після чекіну']]), ['reset', 'справжній час']].map(([k, t]) => html`<button name="to" value="${k}">${t}</button>`)}</form>
<form method="post" action="/dev/fill"><input type="hidden" name="next" value="${v.path}">${(v.cs2 ? [['cs2:teams', 'Зібрати команди'], ['cs2:short', 'Неповний склад'], ['cs2:seekers', 'Гравці без команди'], ['cs2:bracket', 'Опублікувати сітку'], ['cs2:start', 'Почати матчі'], ['cs2:play', 'Дограти раунд'], ['cs2:await', 'Матч без рахунку'], ['cs2:stale', 'FACEIT мовчить']] : [['join', 'Заповнити місця'], ['check', 'Відмітити всіх, крім трьох'], ['play', 'Дограти поточні ігри']]).map(([k, t]) => html`<button name="what" value="${k}">${t}</button>`)}</form></div></details>`;
