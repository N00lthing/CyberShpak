// Бере вбрання шпаків із файла FigCraft: node scripts/shpaky.ts <shpaky.figcraft> [шлях до figcraft-cli]
// Малюнки правимо у FigCraft (сторінка «Речі»), src/ui/gear-art.ts руками не чіпаємо.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HATS = {
  helmet: 'Каска', striped: 'Каска зі смугою', headset: 'Навушники збоку', headsetFront: 'Навушники спереду', beret: 'Берет', bandana: 'Бандана', cap: 'Кепка назад',
  pirate: 'Піратський капелюх', wizard: 'Капелюх чарівника', goggles: 'Шапка з окулярами', dragon: 'Дракончик', crown: 'Корона', antlers: 'Роги лісовика', horns: 'Ріжки бешкетника', cook: 'Кухарський ковпак',
};
const ITEMS = {
  rifle: 'Автомат', sniper: 'Снайперська гвинтівка', pistol: 'Пістолет', knife: 'Ніж', smoke: 'Димова граната', bomb: 'Бомба',
  sword: 'Меч', staff: 'Посох', wrench: 'Гайковий ключ', egg: 'Драконяче яйце', shield: 'Щит', leaf: 'Листок', trident: 'Тризубець', mug: 'Кухоль',
};
/** Компонент має 240 на 240, його центр це центр голови (шапки) або точка між лапками (речі). */
const MID = 120;

/** Згортає матриці в координати і зливає заливку з обведенням того самого контуру. */
export function flatten(svg: string, name: string) {
  const out: { d: string; attrs: Record<string, string> }[] = [];
  const known = /^(transform|d|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin)$/;
  const body = svg.replace(/<defs>.*?<\/defs>/gs, '').replace(/<svg[^>]*>|<\/svg>/g, '');
  const odd = body.replace(/<path [^>]*\/>/g, '').replace(/<g(?: clip-path="[^"]*")?>|<\/g>/g, '').trim();
  if (odd) throw new Error(`${name}: не вмію перенести ${odd.slice(0, 120)}`);
  for (const [, raw] of body.matchAll(/<path ([^>]*)\/>/g)) {
    const a = Object.fromEntries([...raw!.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]));
    for (const k in a) if (!known.test(k)) throw new Error(`${name}: не вмію перенести ${k}="${a[k]}"`);
    const m = a.transform ? a.transform.match(/^matrix\(([^)]*)\)$/)?.[1]?.split(/[ ,]+/).map(Number) : [1, 0, 0, 1, 0, 0];
    if (m?.length !== 6) throw new Error(`${name}: transform ${a.transform}`);
    if (/[^MLCQZ\d\s.,-]/.test(a.d!)) throw new Error(`${name}: контур ${a.d!.slice(0, 80)}`);
    const n = (x: number) => String(Math.round(x * 10) / 10 || 0);
    const d = a.d!.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_s, x, y) => `${n(m[0]! * x + m[2]! * y + m[4]! - MID)} ${n(m[1]! * x + m[3]! * y + m[5]! - MID)}`);
    const { transform: _t, d: _d, ...attrs } = a, last = out.at(-1);
    if (attrs.fill === 'none' && !attrs.stroke) continue;
    if (last && last.d === d && !last.attrs.stroke && attrs.fill === 'none') last.attrs = { ...attrs, fill: last.attrs.fill! };
    else out.push({ d, attrs });
  }
  if (!out.length) throw new Error(`${name}: порожній малюнок`);
  return out.map((p) => `<path d="${p.d}" ${Object.entries(p.attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
}

if (import.meta.main) {
  const [file, cli = 'figcraft-cli'] = process.argv.slice(2);
  if (!file) throw new Error('Вкажіть файл shpaky.figcraft');
  const dir = mkdtempSync(join(tmpdir(), 'shpaky-'));
  const pull = (set: Record<string, string>, folder: string) => Object.entries(set).map(([key, name]) => {
    const to = join(dir, `${key}.svg`), node = `${folder} / ${name}`;
    execFileSync(cli, ['export', file, '-o', to, '--node', node], { stdio: ['ignore', 'ignore', 'inherit'] });
    return `  ${key}: '${flatten(readFileSync(to, 'utf8'), node)}',`;
  }).join('\n');
  try {
    writeFileSync(new URL('../src/ui/gear-art.ts', import.meta.url), `// Згенеровано з файла FigCraft командою node scripts/shpaky.ts. Руками не правити.\nexport const HATS = {\n${pull(HATS, 'Шапка')}\n};\nexport const ITEMS = {\n${pull(ITEMS, 'Річ')}\n};\n`);
  } finally { rmSync(dir, { recursive: true }); }
}
