// Збирає прототип у prototype/dist: node prototype/build.ts
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const here = import.meta.dirname, root = `${here}/..`, out = `${here}/dist`, read = (f: string) => readFileSync(`${root}/${f}`, 'utf8');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
/** Кожна заміна має спрацювати: якщо app.js змінився, збирання зупиниться. */
const swap = (s: string, pairs: [string | RegExp, string][]) => pairs.reduce((x, [a, b]) => { const y = x.replaceAll(a, () => b); if (y === x) throw new Error(`Не знайдено: ${a}`); return y; }, s);

const page = swap(read('public/app.js'), [
  ["const en = document.documentElement.lang === 'en', T = (ua, eng) => (en ? eng : ua);", "const isEn = () => document.documentElement.lang === 'en', T = (ua, eng) => (isEn() ? eng : ua);"],
  [/\ben \? /g, 'isEn() ? '],
  ["fetch(location.href, { headers: { accept: 'text/html' } })", 'page.fetch()'],
  ['location.reload()', 'page.reload()'],
  [/addEventListener\('(offline|online)'.*\n/g, ''],
  [/const url = location\.href;\n.*\n.*\n/g, "toast(T('На справжньому сайті ця кнопка поділиться посиланням.', 'On the real site this button shares the link.'));\n"],
  ["raw = clean($('main').innerHTML);\nsetup();\n", "const seat = () => { if ($('.toast') && $('.hero')) $$('.hero [data-b]').filter((b) => b.querySelector('path[d^=\"M-10 -31C\"]')).forEach((b) => b.classList.add('land')); };\nconst page = { toast, ready() { sending = false; raw = clean($('main').innerHTML); setup(); seat(); } };\nwindow.page = page;\n"],
  [/\nif \(\$\('\.toast'\) && \$\('\.hero'\)\).*\n/g, '\n'],
]);
writeFileSync(`${out}/page.js`, `${page}\n${read('public/flock.js')}`);
// Шрифти вкладаємо в стилі: у рамці claude.ai сторінка не має свого походження, і браузер не дав би їх завантажити.
writeFileSync(`${out}/style.css`, read('public/style.css').replace(/url\(\/(fonts\/[\w-]+\.woff2)\)/g, (_x, f) => `url(data:font/woff2;base64,${readFileSync(`${root}/public/${f}`, 'base64')})`));
for (const [a, b] of [['public/logo.png', 'logo.png'], ['prototype/index.html', 'index.html'], ['node_modules/sql.js/dist/sql-asm.js', 'sql-asm.js']] as const) cpSync(`${root}/${a}`, `${out}/${b}`, { recursive: true });

const SCHEMA = read('migrations/0001_init.sql') + read('migrations/0002_cs2.sql'), DEMO = read('scripts/demo.sql');
await build({
  entryPoints: [`${here}/main.ts`], outfile: `${out}/app.js`, bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', logLevel: 'warning',
  alias: Object.fromEntries(['cookie', 'csrf', 'secure-headers', 'body-limit'].map((x) => [`hono/${x}`, `${here}/shims.ts`])),
  define: { SCHEMA: JSON.stringify(SCHEMA), DEMO: JSON.stringify(DEMO), BUILD: JSON.stringify(createHash('sha256').update(SCHEMA + DEMO + readFileSync(`${here}/scenes.ts`)).digest('hex').slice(0, 12)) },
});
