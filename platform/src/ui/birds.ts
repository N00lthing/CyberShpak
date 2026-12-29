// Зграя. Один птах = одна людина, біле кільце = вільне або порожнє місце, порожній дріт = погана новина.
import { gear, type Gear, type Kit } from './gear.ts';
const DARK = '#14211D', WING = '#2B4238', PEACH = '#FBE3D8', PINK = '#D0005E';
const n = (x: number) => String(Math.round(x * 100) / 100);
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function hull(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number) {
  const d = Math.hypot(x2 - x1, y2 - y1), b = Math.atan2(y2 - y1, x2 - x1), g = Math.acos((r1 - r2) / d);
  const pt = (x: number, y: number, r: number, a: number) => `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`;
  return `M${pt(x1, y1, r1, b + g)}L${pt(x2, y2, r2, b + g)}A${r2} ${r2} 0 0 0 ${pt(x2, y2, r2, b - g)}L${pt(x1, y1, r1, b - g)}A${r1} ${r1} 0 1 0 ${pt(x1, y1, r1, b + g)}Z`;
}
function eye(cx: number, cy: number, r: number, px: number, py: number, lid: number, tilt = 0) {
  const k = r / 2 - 0.6, len = Math.hypot(px, py) || 1, m = Math.min(1, len);
  let s = `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="#fff"/><circle cx="${n(cx + (px / len) * m * k)}" cy="${n(cy + (py / len) * m * k)}" r="${n(r / 2)}" fill="${DARK}"/>`;
  if (lid > 0) {
    const rr = r + 0.9, h = -rr + 2 * rr * lid, w = Math.sqrt(Math.max(0, rr * rr - h * h)), t = rad(tilt);
    const ro = (x: number, y: number) => `${n(cx + x * Math.cos(t) - y * Math.sin(t))} ${n(cy + x * Math.sin(t) + y * Math.cos(t))}`;
    s += `<path d="M${ro(-w, h)}A${n(rr)} ${n(rr)} 0 ${lid > 0.5 ? 1 : 0} 1 ${ro(w, h)}Z" fill="${WING}"/><path d="M${ro(-w, h)}L${ro(w, h)}" stroke="${DARK}" stroke-width="3" stroke-linecap="round"/>`;
  }
  return s;
}
type Dot = [number, number, number];
const SIDE: Dot[] = [[22, -50, 3.4], [9, -38, 3], [37, -58, 3], [16, -64, 3], [24, -32, 2.8], [36, -42, 2.8], [9, -22, 2.6], [30, -72, 2.6], [42, -72, 2.4]];
const FRONT: Dot[] = [[-22, -58, 3.2], [-11, -48, 3.2], [0, -58, 3.2], [11, -48, 3.2], [22, -58, 3.2], [-22, -38, 3], [0, -38, 3], [22, -38, 3], [-11, -28, 2.8], [11, -28, 2.8]];
const SIDE_S: Dot[] = [[22, -46, 5], [10, -30, 4.4], [36, -62, 4.6], [32, -30, 4]];
const FRONT_S: Dot[] = [[-18, -54, 5], [0, -42, 5], [18, -54, 5], [-14, -28, 4.2], [14, -28, 4.2]];
const dots = (d: Dot[]) => d.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
const legs = (xs: number[]) => `<path d="${xs.map((x) => `M${x} -16V-1M${x - 5} -1H${x + 8}`).join('')}" fill="none" stroke="${PINK}" stroke-width="3.4" stroke-linecap="round"/>`;
const TUFT = `<path d="M-10 -31C-14 -43 -24 -49 -33 -47C-25 -42 -23 -36 -21 -28Z"/><path d="M1 -34C1 -48 -7 -58 -18 -61C-11 -53 -10 -43 -11 -32Z"/>`;
const TAIL = 'M-34 -50L-78 -21A6 6 0 0 0 -73 -10L-20 -22Z';
const SIDE_BODY = hull(0, -66, 55, 13, -107, 37), FRONT_BODY = hull(0, -66, 57, 0, -108, 38);

export type Bird = {
  body?: -1 | 0 | 1; face?: -1 | 0 | 1; rot?: number; look?: [number, number]; lid?: number; turn?: number;
  sing?: boolean; tuft?: boolean; small?: boolean; halo?: string; id?: string; wear?: Gear;
};
export function bird(x: number, y: number, h: number, o: Bird = {}) {
  const { body = 1, face = 1, rot = 0, look = [1, 0], lid = 0.42, turn = 0, sing, tuft, small, halo, id, wear } = o;
  const k = h / 150, hx = body ? 13 : 0, hy = body ? -107 : -108, hr = body ? 37 : 38, er = small ? 17.5 : 15.5;
  let b = '';
  if (halo) {
    const z = `stroke="${halo}" stroke-width="${n(k < 0.6 ? 5 / k : 7)}" stroke-linejoin="round"`;
    b += body ? `<path d="${SIDE_BODY}${TAIL}" ${z}/>` : `<path d="${FRONT_BODY}" ${z}/>`;
  }
  if (wear?.back) b += wear.back;
  const vest = wear?.vest ?? '';
  if (body) b += `<path d="${TAIL}"/>${legs([-6, 14])}<path d="${SIDE_BODY}"/>${vest}<path d="M-14 -86C-38 -86 -51 -66 -51 -46C-51 -34 -58 -27 -68 -21C-38 -13 -4 -24 4 -52C8 -70 0 -86 -14 -86Z" fill="${WING}"/>${vest ? '' : `<g fill="${PEACH}">${dots(small ? SIDE_S : SIDE)}</g>`}`;
  else b += `${legs([-16, 10])}<path d="${FRONT_BODY}"/>${vest}<path d="M-46 -92C-66 -70 -66 -38 -44 -22C-36 -42 -36 -70 -46 -92ZM46 -92C66 -70 66 -38 44 -22C36 -42 36 -70 46 -92Z" fill="${WING}"/>${vest ? '' : `<g fill="${PEACH}">${dots(small ? FRONT_S : FRONT)}</g>`}`;
  if (body < 0) b = `<g transform="scale(-1 1)">${b}</g>`;
  // Перед грудьми, з того боку, куди дивиться птах.
  const item = wear?.item ? `<g${(body || face) < 0 ? ' transform="scale(-1 1)"' : ''}><g class="item">${wear.item}</g></g>` : '';
  let head = tuft ? TUFT : '';
  const hat = (art: string | undefined, tilt: number) => (art ? `<g transform="rotate(${tilt})">${art}</g>` : '');
  const skull = `<circle r="${hr}"/>`;
  if (face) {
    head += sing
      ? `<path d="M28 -14C40 -18 54 -23 68 -29C58 -14 46 -4 32 4ZM30 0C40 5 50 10 60 17C48 19 38 18 26 17Z" fill="${PINK}"/>`
      : `<path d="M30 -8C42 -6 58 0 72 7C56 10 42 12 30 12Z" fill="${PINK}"/>`;
    head += skull + eye(11, -5, er, look[0], look[1], lid, -rot * 0.6) + hat(wear?.hat, -9);
    head = `<g transform="translate(${hx * (body || 1)} ${hy}) scale(${face} 1) rotate(${n(rot)})">${head}</g>`;
  } else {
    head += skull + eye(-18, -5, er - 0.5, look[0], look[1], lid) + eye(18, -5, er - 0.5, look[0], look[1], lid);
    head += sing
      ? `<path d="M-10 8L${n(look[0] * 10)} -16L10 8ZM-10 9L0 25L10 9Z" fill="${PINK}"/><path d="M-6 7H6L0 16Z"/>`
      : look[1] < -0.3
        ? `<path d="M-8 13Q0 19 8 13L${n(look[0] * 14)} -17Z" fill="${PINK}"/>`
        : `<path d="M-8 5Q0 -2 8 5L${n(look[0] * 13)} ${n(28 + look[1] * 9)}Z" fill="${PINK}"/>`;
    head += hat(wear?.hatFront ?? wear?.hat, 0);
    head = `<g transform="translate(${hx * (body || 1)} ${hy}) rotate(${n(turn)})">${head}</g>`;
  }
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})"><g class="bird"${id ? ` data-b="${esc(id)}"` : ''}${wear?.act ? ` data-act="${wear.act}"` : ''} fill="${DARK}">${b}<g class="head">${head}</g>${item}</g></g>`;
}
/** Птах, що дивиться точно в точку (tx, ty). */
export function aim(x: number, y: number, h: number, tx: number, ty: number, o: Bird = {}) {
  const k = h / 150, dx = tx - x, dy = ty - (y - 108 * k);
  if (Math.abs(dx) < (dy > 0 ? 0.42 : 0.2) * Math.abs(dy)) {
    const d = Math.hypot(dx, dy), turn = (dy > 0 ? -1 : 1) * deg(Math.atan2(dx, Math.abs(dy)));
    return bird(x, y, h, { lid: dy < 0 ? 0.24 : 0.42, ...o, body: 0, face: 0, look: [dx / d, dy / d], turn: Math.max(-14, Math.min(14, turn)) });
  }
  const f = dx > 0 ? 1 : -1, a = deg(Math.atan2(dy, Math.abs(tx - (x + 13 * k * f)))), rot = Math.max(-58, Math.min(44, a)), q = rad(a - rot);
  return bird(x, y, h, { ...o, body: f, face: f, rot, look: [Math.cos(q), Math.sin(q)] });
}

/** Приблизна ширина тексту в кеглях, щоб імена на дроті не налазили одне на одне. */
const wide = (s: string) => [...s].reduce((w, c) => w + (/[WMШЩЮЖФ\u1100-\uffff]/.test(c) ? 1 : /[wmшщюжфA-ZА-ЯІЇЄҐ]/.test(c) ? 0.76 : /[ (),.1ilіїjt]/.test(c) ? 0.33 : 0.58), 0);
const fit = (s: string, max: number) => { if (wide(s) <= max) return s; const x = [...s]; while (x.length > 1 && wide(x.join('')) + 0.8 > max) x.pop(); return `${x.join('')}…`; };

const SZ = [1, 0.92, 0.97, 1.04, 0.94, 1.02, 0.9, 0.98];
const svg = (w: number, h: number, label: string, cls: string, body: string) =>
  `<svg class="flock ${cls}" viewBox="0 0 ${w} ${n(h)}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${body}</svg>`;
const sagY = (x: number, base: number, w: number, s: number) => base + s * (1 - ((x - w / 2) / (w / 2)) ** 2);
const wire = (base: number, w: number, s: number, sw = 4) =>
  `<path class="wire" d="M-10 ${n(sagY(-10, base, w, s))}Q${w / 2} ${n(2 * (base + s) - sagY(-10, base, w, s))} ${w + 10} ${n(sagY(w + 10, base, w, s))}" fill="none" stroke="${DARK}" stroke-width="${sw}"/>`;

export type Perch = { id: string; name?: string; on: boolean; note?: string };
export type FlockOpts = { you?: string; star?: string | null; look?: [number, number]; sing?: boolean; halo?: string; label?: string; you_label?: string; height?: number; kit?: Kit };
/** Хто ближче до того, на що всі дивляться, той позаду: так річ у крилі не ховається за сусідом. */
const stack = (all: [number, string][]) => all.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('');
/** Дріт із птахами. На телефоні ті самі птахи без імен, у рядах по вісім. */
export function flock(list: Perch[], o: FlockOpts = {}) {
  const on = list.filter((p) => p.on);
  const star = o.star === null ? undefined : (o.star ?? (o.you && on.some((p) => p.id === o.you) ? o.you : o.you ? undefined : on[Math.floor(on.length * 0.35)]?.id));
  const label = o.label ?? '', halo = o.halo ?? PEACH;
  const draw = (ps: Perch[], w: number, base: number, sag: number, hb: number, x0: number, small: boolean, names: boolean, look: [number, number]) => {
    const step = ps.length > 1 ? (w - 2 * x0) / (ps.length - 1) : 0;
    let s = wire(base, w, sag, hb > 70 ? 4 : 3), late = '', text = '';
    const crew: [number, string][] = [];
    ps.forEach((p, i) => {
      const x = ps.length > 1 ? x0 + i * step : w / 2, y = sagY(x, base, w, sag);
      if (!p.on) late += `<circle class="ring" cx="${n(x)}" cy="${n(y)}" r="${p.id === o.you ? 12 : hb > 70 ? 9 : 6}" fill="#fff" stroke="${PINK}" stroke-width="${p.id === o.you ? 4 : 3}"/>`;
      else if (p.id === star) late = bird(x, y, hb * 1.08, { body: o.sing ? 0 : 1, face: 0, look: o.sing ? [0, -0.7] : [0.1, -0.2], tuft: true, lid: 0, small, halo, sing: o.sing, id: p.id, wear: gear(o.kit, i, true) }) + late;
      else crew.push([Math.abs(x - look[0]), aim(x, y, hb * SZ[i % 8]!, look[0], look[1], { small, halo, sing: o.sing && i % 2 === 0, id: p.id, wear: gear(o.kit, list.indexOf(p)) })]);
      if (names && p.name) {
        const mine = p.id === o.you, size = ps.length <= 9 ? 17 : 15, you = mine && o.you_label ? ` ${o.you_label}` : '';
        const nm = fit(p.name, step / size + (you ? 0.4 : 0) - wide(you));
        text += `<text x="${n(x)}" y="${n(y + 32)}" font-size="${size}" font-weight="${mine || !p.on ? 700 : 500}">${esc(nm + you)}</text>`;
        if (p.note) text += `<text x="${n(x)}" y="${n(y + 53)}" font-size="15" fill="#46574F">${esc(p.note)}</text>`;
      }
    });
    return s + stack(crew) + late + text;
  };
  const names = list.some((p) => p.name), notes = list.some((p) => p.note), W = 1280, c = Math.max(1, list.length);
  const step = W / c, hb = Math.min(o.height ?? 140, step * 1.5), base = on.length ? hb * 1.32 + 4 : 34;
  const x0 = c > 9 && names ? 62 : step / 2;
  const big = svg(W, base + 24 + (names ? (notes ? 62 : 44) : 26), label, 'wide', draw(list, W, base, 24, hb, x0, hb < 92, names, o.look ?? [1010, -160]));
  const rows: Perch[][] = [];
  for (let i = 0; i < list.length; i += 8) rows.push(list.slice(i, i + 8));
  const ph = rows.length > 1 ? 64 : list.length > 5 ? 72 : 92, high = ph * 1.38, ends = rows.map((_r, i) => rows.slice(0, i + 1).reduce((s, r) => s + (r.some((p) => p.on) ? high : 40), 0));
  const phone = svg(390, (ends.at(-1) ?? 0) + 20, label, 'slim', rows.map((r, i) => {
    const pad = r.length > 1 ? 25 + (8 - Math.max(r.length, 5)) * 6 : 0;
    return draw(r, 390, ends[i]! - 2, 7, ph, pad, ph < 80, false, [195, -200]);
  }).join(''));
  return big + phone;
}
export const emptyWire = () => svg(1280, 92, '', 'wide', wire(40, 1280, 24)) + svg(390, 50, '', 'slim', wire(18, 390, 9, 3));
/** Велика зграя: 16 птахів, усі дивляться в одну точку. */
export function crowd(sing = false, tx = 640, ty = -260, kit?: Kit) {
  const h = 250, o = (i: number): Bird => ({ halo: PEACH, sing: sing && i % 2 === 0, wear: gear(kit, i) });
  const back = [80, 240, 415, 790, 905, 1055, 1205].map((x, i) => aim(x, h + 8, 192 * SZ[i]!, tx, ty, o(i)));
  const front = ([[-10, 184], [150, 170], [330, 186], [505, 168], [800, 176], [975, 190], [1130, 172], [1275, 186]] as const).map(([x, z], i) => aim(x, h + 26, z, tx, ty, { ...o(i + 1), wear: gear(kit, i + 3) }));
  const lead = (x: number, y: number, z: number) => bird(x, y, z, { body: 0, face: 0, look: sing ? [0, -0.8] : [0.5, -0.3], lid: 0, tuft: true, sing, halo: PEACH, wear: gear(kit, 0, true) });
  const slim = [[24, 158, 122], [98, 146, 112], [284, 146, 114], [362, 160, 124], [-10, 268, 168], [66, 276, 152], [386, 268, 172], [312, 276, 156]].map(([x, y, z], i) => aim(x!, y!, z!, 195, -260, o(i)));
  return svg(1280, h, '', 'wide', back.join('') + front.join('') + lead(655, h + 24, 206)) + svg(390, 256, '', 'slim', slim.join('') + lead(195, 290, 200));
}
/** Черга: дріт повний, один чекає збоку. */
export function queue(kit?: Kit) {
  const far = Array.from({ length: 16 }, (_, i) => { const x = 330 + i * 62; return aim(x, 130 + 22 * (1 - ((x - 800) / 500) ** 2), 88 * SZ[i % 8]!, 120, 260, { halo: PEACH, small: true, wear: gear(kit, i) }); });
  const near = [150, 198, 246, 294, 342, 386].map((x, i) => aim(x, sagY(x, 68, 390, 7), [62, 58, 64, 60, 62, 58][i]!, 40, 300, { halo: '#fff', small: true, wear: gear(kit, i) }));
  const wait = (x: number, y: number, z: number, halo: string) => bird(x, y, z, { rot: -30, look: [0.9, -0.4], lid: 0, tuft: true, halo, wear: gear(kit, 0, true) });
  return svg(1280, 242, '', 'wide', `<path d="M296 246V96" stroke="${DARK}" stroke-width="8" stroke-linecap="round"/><path d="M296 130Q800 174 1300 130" fill="none" stroke="${DARK}" stroke-width="4"/>${far.join('')}${wait(130, 246, 196, PEACH)}`)
    + svg(390, 224, '', 'slim', `<g transform="translate(0 14)"><path d="M118 70Q260 84 395 70" fill="none" stroke="${DARK}" stroke-width="3"/>${near.join('')}${wait(64, 206, 118, '#fff')}</g>`);
}
/** Кілька птахів на верхньому краю картки. false = кільце. */
export function sitters(who: boolean[], o: { star?: number; pair?: boolean; both?: boolean; kit?: Kit } = {}) {
  const w = 340, h = 118;
  if (o.pair) return svg(w, h + 24, '', 'sit', [bird(86, h + 18, 104, { rot: 6, look: [0.9, 0.1], lid: 0.35, halo: '#fff', wear: gear(o.kit, 1) }), bird(254, h + 18, 104, { body: -1, face: -1, rot: 6, look: [0.9, 0.1], lid: 0, tuft: true, halo: '#fff', wear: gear(o.kit, 0, true) })].join(''));
  const c = who.length, z = c > 5 ? 56 : 80, pad = c > 5 ? 26 : 42, step = (w - pad * 2) / Math.max(1, c - 1), hh = z * 1.4 + 6;
  return svg(w, hh, '', 'sit', who.map((on, i) => {
    const x = pad + i * step, y = hh - 6;
    const ring = () => `<circle class="ring" cx="${n(x)}" cy="${n(y)}" r="${c > 5 ? 6 : 8}" fill="#fff" stroke="${PINK}" stroke-width="3"/>`;
    const one = () => i === o.star ? bird(x, y, z * 1.06, { body: 0, face: 0, look: [0.1, 0.5], lid: 0, tuft: true, halo: '#fff', small: c > 5, wear: gear(o.kit, i, true) }) : aim(x, y, z * SZ[i % 8]!, w / 2, 420, { halo: '#fff', small: c > 5, wear: gear(o.kit, i) });
    // both: малюємо і птаха, і кільце, а показує потрібне клас. Так птах сідає без запиту до сервера.
    return o.both ? `<g class="spot${on ? ' on' : ''}">${ring()}${one()}</g>` : on ? one() : ring();
  }).join(''));
}
/** CS2: команда = зграйка з п'ятьох. on: скільки гравців уже є, решта місць кільцями; mine: у вашій зграйці перший птах чубатий. */
export type Squad = { id: string; on: number; name?: string; mine?: boolean };
export function squads(list: Squad[], o: { look?: [number, number]; label?: string; sing?: boolean; kit?: Kit } = {}) {
  const label = o.label ?? '', named = list.some((s) => s.name);
  const draw = (w: number, per: number, names: boolean, look: [number, number]) => {
    const rows = Math.ceil(list.length / per), cell = w / per, step = Math.min(cell / 6.4, 46), hb = step * 1.5, gap = hb * 1.36 + (names ? 40 : 18), sag = w > 500 ? 14 : 5;
    let s = '', late = '';
    const crew: [number, string][] = [];
    for (let r = 0; r < rows; r++) {
      const base = r * gap + hb * 1.36 + 4;
      s += wire(base, w, sag, w > 500 ? 3.5 : 2.5);
      list.slice(r * per, r * per + per).forEach((q, i) => {
        const mid = cell * (i + 0.5);
        for (let k = 0; k < 5; k++) {
          const x = mid + (k - 2) * step, y = sagY(x, base, w, sag), id = `${q.id}-${k}`;
          if (k >= q.on) late += `<circle class="ring" cx="${n(x)}" cy="${n(y)}" r="${hb > 50 ? 7 : hb > 30 ? 5 : 3.5}" fill="#fff" stroke="${PINK}" stroke-width="${hb > 30 ? 2.6 : 2}"/>`;
          else if (q.mine && k === 0) late += bird(x, y, hb * 1.1, { body: 0, face: 0, look: [0.1, -0.2], tuft: true, lid: 0, small: true, halo: PEACH, id, wear: gear(o.kit, 0, true) });
          else crew.push([Math.abs(x - look[0]), aim(x, y, hb * SZ[(k + i * 3) % 8]!, look[0], look[1], { small: true, halo: PEACH, sing: o.sing && k % 2 === 0, id, wear: gear(o.kit, (r * per + i) * 5 + k) })]);
        }
        if (names && q.name) late += `<text x="${n(mid)}" y="${n(sagY(mid, base, w, sag) + 27)}" font-size="${per > 4 ? 15 : 17}" font-weight="${q.mine ? 700 : 500}">${esc(fit(q.name, (cell - 12) / (per > 4 ? 15 : 17)))}</text>`;
      });
    }
    return [s + stack(crew) + late, rows * gap + sag + 4] as const;
  };
  const [big, bh] = draw(1280, list.length > 8 ? 8 : 4, named, o.look ?? [1010, -160]), [small, sh] = draw(390, list.length > 8 ? 4 : 2, false, [195, -200]);
  return svg(1280, bh, label, 'wide', big) + svg(390, sh, label, 'slim', small);
}
