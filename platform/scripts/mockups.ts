// Макети: ті самі функції сторінок, що й на сайті, на вигаданих даних. node scripts/mockups.ts
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { screens as player } from './mock-player.ts';
import { screens as club } from './mock-club.ts';
import type { Screen } from './mock-data.ts';

const out = new URL('../docs/makety-cs2/', import.meta.url), at = (f: string) => new URL(f, out), pub = new URL('../public/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(at('style.css'), readFileSync(new URL('style.css', pub), 'utf8').replaceAll('url(/fonts/', 'url(../../public/fonts/'));
cpSync(new URL('logo.png', pub), at('logo.png'));
const save = async (s: Screen) => writeFileSync(at(`${s.id}.html`), String(await s.html).replaceAll('href="/style.css"', 'href="style.css"').replaceAll('"/logo.png"', '"logo.png"').replace(/<script[^>]*><\/script>|<link rel="preload"[^>]*>/g, ''));
const groups: [string, Screen[]][] = [['Гість і гравець', player], ['Клуб', club]];
for (const [, list] of groups) for (const s of list) await save(s);
writeFileSync(at('screens.json'), JSON.stringify(groups.map(([name, list]) => ({ name, list: list.map(({ id, name: n }) => ({ id, name: n })) })), null, 1));
writeFileSync(at('index.html'), `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Макети CS2</title><style>
body{margin:0;padding:32px;background:#EFECE8;color:#14211D;font:16px/24px system-ui,sans-serif}h1,h2,h3{margin:0 0 8px}h2{margin-top:40px}nav{columns:3 260px;margin:16px 0}nav a{display:block;color:inherit}
article{margin:28px 0;padding-top:12px;border-top:1px solid #C9C3BB}.pair{display:flex;gap:24px;align-items:flex-start;overflow-x:auto}figure{margin:0;flex:none}figcaption{font-size:14px}
.ph{width:293px;height:650px;overflow:hidden}.ph iframe{width:390px;height:866px;transform:scale(.75);transform-origin:0 0}.pc{width:960px;height:650px;overflow:hidden}.pc iframe{width:1280px;height:866px;transform:scale(.75);transform-origin:0 0}iframe{border:0;background:#fff}
</style></head><body><h1>Макети CS2, ${player.length + club.length} екранів</h1><p>Дані вигадані. Кожен екран можна гортати або відкрити окремо.</p>${groups.map(([name, list]) => `<h2>${name}</h2><nav>${list.map((s) => `<a href="#${s.id}">${s.id}. ${s.name}</a>`).join('')}</nav>`).join('')}
${groups.map(([, list]) => list.map((s) => `<article id="${s.id}"><h3>${s.id}. ${s.name}</h3><div class="pair"><figure class="ph"><iframe loading="lazy" src="${s.id}.html" title="${s.name}, телефон"></iframe></figure><figure class="pc"><iframe loading="lazy" src="${s.id}.html" title="${s.name}, комп'ютер"></iframe></figure></div><a href="${s.id}.html">Відкрити окремо</a></article>`).join('')).join('')}</body></html>`);
console.log(`${player.length + club.length} екранів`);
