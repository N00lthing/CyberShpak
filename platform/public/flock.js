// Дрібні дії птахів у турнірах: хтось раз на кілька секунд стріляє в курсор, кидає димову, чаклує чи відпиває з кухля.
// Ефекти лежать під текстом і кнопками, натискань не перехоплюють і вимикаються разом з анімаціями в системі.
{
  const HOSTS = '.hero,.band,.club-top,.winner', NS = 'http://www.w3.org/2000/svg';
  const DARK = '#14211D', PINK = '#D0005E', ORANGE = '#F08A4B', LIME = '#B9CC5A', TEAL = '#2F9C8C', LILAC = '#A892DC', WHITE = '#fff', SMOKE = '#8E9A94';
  const OUT = 'cubic-bezier(.23,1,.32,1)', IN_OUT = 'cubic-bezier(.77,0,.175,1)', REST = -20, PIVOT = [20, -40];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pick = (a) => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const busy = new WeakSet();
  let mouse = null, active = performance.now(), last = null;

  /** Шар ефектів усередині блока з птахами. Після живого оновлення сторінки з'являється заново. */
  const layer = (host) => {
    let s = host.querySelector(':scope>.fx');
    if (!s) { s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'fx'); s.setAttribute('aria-hidden', 'true'); host.append(s); }
    return s;
  };
  const shape = (fx, tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); fx.append(e); return e; };
  /** Показати, порухати, прибрати за собою. */
  const fly = (e, frames, duration, easing = OUT, delay = 0) => { const a = e.animate(frames, { duration, easing, delay, fill: 'both' }); const end = () => e.remove(); a.finished.then(end, end); return a.finished.catch(() => {}); };
  const move = (e, frames, duration, easing = OUT) => e.animate(frames, { duration, easing }).finished.catch(() => {});
  const at = (x, y, more = '') => `translate(${x}px,${y}px) ${more}`;

  /** Точка на птахові (у його власних координатах) в точках блока. */
  const place = (el, x, y, box) => { const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM()); return [p.x - box.left, p.y - box.top]; };
  const turn = (deg, back = 0, up = 0) => `translate(${PIVOT[0]}px,${PIVOT[1] - up}px) rotate(${deg}deg) translate(${-back}px,0) translate(${-PIVOT[0]}px,${-PIVOT[1]}px)`;
  /** Кут від крила до цілі; null, якщо туди птах не дотягнеться. */
  const angle = (b, target, box) => {
    const m = b.querySelector('.item')?.parentNode.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(target[0] + box.left, target[1] + box.top).matrixTransform(m.inverse()), dx = p.x - PIVOT[0], dy = p.y - PIVOT[1], a = (Math.atan2(dy, dx) * 180) / Math.PI;
    return Math.hypot(dx, dy) > 90 && a > -82 && a < 30 ? a : null;
  };

  const splat = (fx, x, y, color, n = 5, size = 7) => {
    fly(shape(fx, 'circle', { r: size, fill: color }), [{ transform: at(x, y, 'scale(.3)'), opacity: 1 }, { transform: at(x, y, 'scale(1)'), opacity: 1, offset: 0.2 }, { transform: at(x, y + 5, 'scale(1)'), opacity: 0 }], 900);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd(0, 0.8), d = rnd(1.8, 3.4) * size; fly(shape(fx, 'circle', { r: rnd(0.25, 0.5) * size, fill: color }), [{ transform: at(x, y), opacity: 1 }, { transform: at(x + Math.cos(a) * d, y + Math.sin(a) * d), opacity: 1, offset: 0.5 }, { transform: at(x + Math.cos(a) * d, y + Math.sin(a) * d + 8), opacity: 0 }], 700); }
  };
  const hop = (b, high = 16) => move(b, [{ transform: 'none' }, { transform: 'scale(1.05,.94)', offset: 0.2 }, { transform: `translateY(${-high}px) scale(.98,1.03)`, offset: 0.55 }, { transform: 'scale(1.03,.97)', offset: 0.85 }, { transform: 'none' }], 420, 'ease-in-out');
  /** Сусіди підстрибують від того, що сталося поруч. */
  const startle = (b, host, x, y) => {
    const box = host.getBoundingClientRect();
    birds(host).filter((o) => o !== b && !busy.has(o)).map((o) => { const r = o.getBoundingClientRect(); return [o, Math.hypot(r.left + r.width / 2 - box.left - x, r.top + r.height / 2 - box.top - y), r.width]; }).filter(([, d, w]) => d < w * 1.7).sort((p, q) => p[1] - q[1]).slice(0, 3).forEach(([o], i) => setTimeout(() => hop(o, 12), i * 50));
  };
  /** Кинути щось дугою. */
  const lob = async (fx, from, to, el, ms = 620) => {
    const top = Math.min(from[1], to[1]) - Math.max(30, Math.abs(to[0] - from[0]) * 0.18), N = 14, frames = [];
    for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t, cy = 2 * top - (from[1] + to[1]) / 2; frames.push({ transform: at(u * from[0] + t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1], `rotate(${t * 540}deg)`) }); }
    await fly(el, frames, ms, 'linear');
  };
  const puff = (fx, x, y, k) => { for (let i = 0; i < 7; i++) fly(shape(fx, 'circle', { r: rnd(13, 24) * k, fill: i % 3 ? '#CBD2CD' : SMOKE }), [{ transform: at(x, y, 'scale(.2)'), opacity: 0.95 }, { transform: at(x + rnd(-34, 34) * k, y - rnd(4, 34) * k, 'scale(1)'), opacity: 0.8, offset: 0.4 }, { transform: at(x + rnd(-44, 44) * k, y - rnd(34, 62) * k, 'scale(1.15)'), opacity: 0 }], 1700, OUT, i * 45); };
  const FLAME = 'M0 0C-9 -2 -10 -12 -4 -18C-4 -13 -1 -13 0 -24C8 -17 11 -4 0 0Z';
  const blaze = (fx, x, y, k) => { for (let i = 0; i < 6; i++) { const dx = (i - 2.5) * 11 * k; fly(shape(fx, 'path', { d: FLAME, fill: i % 2 ? PINK : ORANGE }), [{ transform: at(x, y, 'scale(.1)'), opacity: 1 }, { transform: at(x + dx, y, `scale(${k},${k * 1.2})`), opacity: 1, offset: 0.25 }, { transform: at(x + dx, y, `scale(${k * 0.9},${k * 0.8})`), opacity: 1, offset: 0.5 }, { transform: at(x + dx, y, `scale(${k},${k * 1.15})`), opacity: 1, offset: 0.75 }, { transform: at(x + dx, y, 'scale(.1)'), opacity: 0 }], 1300, 'ease-in-out', i * 40); } };
  const NOTE = 'M-3 6A5 4 0 1 1 -5 1L-5 -14L7 -17V-10L-2 -8V4Z', STAR = 'M0 -9L2.4 -2.4L9 0L2.4 2.4L0 9L-2.4 2.4L-9 0L-2.4 -2.4Z';

  /** Що вміють птахи. s: item річ, fx шар, box блок, tip кінчик речі, k розмір, aim кут, to ціль. */
  const gun = (shots, gap, spread = 0) => async (b, s) => {
    const back = shots > 1 ? 5 : 11, color = pick([PINK, ORANGE, LIME]), a = s.aim - REST;
    await move(s.item, [{ transform: 'none' }, { transform: turn(a) }], 220);
    const hold = s.item.animate([{ transform: turn(a) }, { transform: turn(a) }], { duration: 1e5 });
    const [x, y] = s.tip();
    for (let i = 0; i < shots; i++) {
      move(s.item, [{ transform: turn(a) }, { transform: turn(a - 3, back), offset: 0.25 }, { transform: turn(a) }], Math.min(gap, 240));
      for (let j = 0; j < (spread || 1); j++) {
        const off = spread ? (j - (spread - 1) / 2) * 16 : 0, tx = s.to[0] + off + (shots > 1 ? rnd(-9, 9) : 0), ty = s.to[1] + (spread ? rnd(-12, 12) : shots > 1 ? rnd(-9, 9) : 0), deg = (Math.atan2(ty - y, tx - x) * 180) / Math.PI, ms = 90 + Math.hypot(tx - x, ty - y) * 0.28;
        fly(shape(s.fx, 'rect', { x: -9, y: -2, width: 18, height: 4, rx: 2, fill: color }), [{ transform: at(x, y, `rotate(${deg}deg)`) }, { transform: at(tx, ty, `rotate(${deg}deg)`) }], ms, 'linear').then(() => splat(s.fx, tx, ty, color, spread ? 2 : 4, spread ? 4 : shots > 1 ? 5 : 8));
      }
      fly(shape(s.fx, 'path', { d: STAR, fill: '#FFD59A' }), [{ transform: at(x, y, `scale(${s.k * 1.8})`), opacity: 1 }, { transform: at(x, y, `scale(${s.k * 0.6}) rotate(40deg)`), opacity: 0 }], 130);
      await wait(gap);
    }
    await wait(140);
    hold.cancel();
    await move(s.item, [{ transform: turn(a) }, { transform: 'none' }], 260);
  };
  const thrower = (make, land) => async (b, s) => {
    await move(s.item, [{ transform: 'none' }, { transform: turn(-34, 6, 10) }], 260);
    const el = shape(s.fx, ...make(s.k)), from = place(s.item, 40, -60, s.box);
    const gone = s.item.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1e5 });
    hop(b, 8);
    await lob(s.fx, from, s.to, el);
    land(b, s);
    await wait(500);
    gone.cancel();
    move(s.item, [{ transform: turn(0, 0, -14), opacity: 0 }, { transform: 'none', opacity: 1 }], 260);
  };
  const can = (fill) => (k) => ['rect', { x: -6 * k, y: -10 * k, width: 12 * k, height: 20 * k, rx: 3 * k, fill, stroke: DARK, 'stroke-width': 2.5 * k }];
  const DO = {
    shoot: gun(1, 240), burst: gun(3, 120), pellets: gun(1, 260, 5),
    smoke: thrower(can(SMOKE), (_b, s) => puff(s.fx, s.to[0], s.to[1], Math.max(0.6, s.k))),
    fire: thrower(can(TEAL), (_b, s) => blaze(s.fx, s.to[0], s.to[1], Math.max(1, s.k * 1.2))),
    toss: thrower((k) => ['ellipse', { rx: 11 * k, ry: 14 * k, fill: WHITE, stroke: DARK, 'stroke-width': 3 * k }], (b, s) => { splat(s.fx, s.to[0], s.to[1], '#E8C8B8', 6, 5); startle(b, s.host, s.to[0], s.to[1]); }),
    async boom(b, s) {
      for (let i = 0; i < 3; i++) await move(s.item, [{ transform: 'none' }, { transform: 'translate(-2px,0) rotate(-1.5deg)', offset: 0.3 }, { transform: 'translate(2px,0) rotate(1.5deg)', offset: 0.7 }, { transform: 'none' }], 260 - i * 60, 'linear');
      const [x, y] = place(s.item, 34, -50, s.box), k = Math.max(0.6, s.k);
      for (let i = 0; i < 16; i++) { const a = rnd(-2.9, -0.25), d = rnd(50, 130) * k, dx = Math.cos(a) * d, dy = Math.sin(a) * d; fly(shape(s.fx, 'rect', { x: -4, y: -3, width: 8, height: 6, rx: 1.5, fill: pick([PINK, ORANGE, LIME, TEAL, WHITE]) }), [{ transform: at(x, y), opacity: 1, easing: OUT }, { transform: at(x + dx, y + dy, `rotate(${rnd(-200, 200)}deg)`), opacity: 1, offset: 0.45, easing: 'ease-in' }, { transform: at(x + dx * 1.15, y + dy + 90 * k, `rotate(${rnd(-500, 500)}deg)`), opacity: 0 }], rnd(1000, 1400), 'linear'); }
      startle(b, s.host, x, y);
      await hop(b, 24);
    },
    async slash(_b, s) {
      const [x, y] = place(s.item, PIVOT[0], PIVOT[1], s.box), r = 62 * s.k, f = s.flip;
      move(s.item, [{ transform: 'none' }, { transform: turn(-50), offset: 0.35, easing: 'ease-in' }, { transform: turn(42), offset: 0.6 }, { transform: 'none' }], 640);
      await wait(230);
      fly(shape(s.fx, 'path', { d: `M${-0.3 * r * f} ${-r}Q${1.25 * r * f} ${-0.95 * r} ${0.95 * r * f} ${0.45 * r}Q${0.85 * r * f} ${-0.6 * r} ${-0.3 * r * f} ${-r}Z`, fill: WHITE, stroke: DARK, 'stroke-width': 2 }), [{ transform: at(x, y, 'scale(.8)'), opacity: 0 }, { transform: at(x, y), opacity: 1, offset: 0.35 }, { transform: at(x, y, 'scale(1.08)'), opacity: 0 }], 320);
      await wait(420);
    },
    async cast(_b, s) {
      const color = pick([TEAL, LILAC, LIME, ORANGE]), lift = turn(-8, 0, 12);
      await move(s.item, [{ transform: 'none' }, { transform: lift }], 280);
      const hold = s.item.animate([{ transform: lift }, { transform: lift }], { duration: 1e5 }), [x, y] = s.tip(), [tx, ty] = s.to, bend = rnd(-50, 50);
      await Promise.all([0, 1, 2, 3, 4].map((i) => fly(shape(s.fx, 'path', { d: STAR, fill: i % 2 ? WHITE : color, stroke: DARK, 'stroke-width': i ? 0 : 1.5 }), [{ transform: at(x, y, 'scale(.2)'), opacity: 1 }, { transform: at((x + tx) / 2 + bend, (y + ty) / 2 - 24, `scale(${1.2 - i * 0.15}) rotate(120deg)`), opacity: 1, offset: 0.5 }, { transform: at(tx, ty, `scale(${1.4 - i * 0.2}) rotate(260deg)`), opacity: 1 }], 620, IN_OUT, i * 45)));
      splat(s.fx, tx, ty, color, 7, 6);
      hold.cancel();
      await move(s.item, [{ transform: lift }, { transform: 'none' }], 240);
    },
    async drink(b, s) {
      const sip = 'translate(16px,-26px) rotate(-22deg)';
      move(b.querySelector('.head'), [{ transform: 'none' }, { transform: `rotate(${-9 * s.flip}deg)`, offset: 0.3 }, { transform: `rotate(${-9 * s.flip}deg)`, offset: 0.75 }, { transform: 'none' }], 1300, 'ease-in-out');
      await move(s.item, [{ transform: 'none' }, { transform: sip, offset: 0.3 }, { transform: sip, offset: 0.75 }, { transform: 'none' }], 1300, 'ease-in-out');
      const [x, y] = place(b, 60 * s.flip, -112, s.box);
      for (let i = 0; i < 3; i++) fly(shape(s.fx, 'circle', { r: 3 + i, fill: WHITE, stroke: DARK, 'stroke-width': 1.5 }), [{ transform: at(x, y, 'scale(.3)'), opacity: 1 }, { transform: at(x + (8 + i * 7) * s.flip, y - 24 - i * 9), opacity: 0 }], 900, OUT, i * 110);
    },
    async song(b, s) {
      const [x, y] = place(b, 40 * s.flip, -90, s.box);
      for (let i = 0; i < 4; i++) fly(shape(s.fx, 'path', { d: NOTE, fill: i % 2 ? PINK : DARK }), [{ transform: at(x, y, 'scale(.4)'), opacity: 0 }, { transform: at(x + (12 + i * 8) * s.flip, y - 26, `scale(${0.7 + s.k * 0.3}) rotate(-8deg)`), opacity: 1, offset: 0.3 }, { transform: at(x + (22 + i * 16) * s.flip, y - 78 - i * 8, `scale(${0.7 + s.k * 0.3}) rotate(10deg)`), opacity: 0 }], 1500, 'ease-out', i * 220);
      for (let i = 0; i < 3; i++) await move(s.item, [{ transform: 'none' }, { transform: turn(-9) }, { transform: turn(7) }, { transform: 'none' }], 420, 'ease-in-out');
    },
    async work(_b, s) {
      const [x, y] = s.tip();
      for (let i = 0; i < 2; i++) { splat(s.fx, x, y, pick([ORANGE, TEAL, LIME]), 4, 3); await move(s.item, [{ transform: 'none' }, { transform: turn(-14, 0, 4) }, { transform: turn(8) }, { transform: 'none' }], 460, 'ease-in-out'); }
    },
  };
  const AIMED = new Set(['shoot', 'burst', 'pellets', 'smoke', 'fire', 'toss', 'cast']);

  const birds = (host) => [...host.querySelectorAll('.bird[data-act]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.top > 0 && r.bottom < innerHeight + r.height / 2 && r.left > -r.width / 2 && r.right < innerWidth + r.width / 2; });
  const inside = (p, r, pad = 0) => p[0] > r.left + pad && p[0] < r.right - pad && p[1] > r.top + pad && p[1] < r.bottom - pad;

  /** Птах робить свою дію. target: куди (у точках блока), якщо люди вказали. */
  async function act(b, host, target) {
    const item = b.querySelector('.item'), box = host.getBoundingClientRect(), k = Math.abs(b.getScreenCTM().a);
    if (!item || busy.has(b)) return;
    busy.add(b);
    const m = item.parentNode.getScreenCTM(), flip = m.a < 0 ? -1 : 1, mine = item.getBBox();
    let to = target, aim = to && angle(b, to, box);
    // Без вказаної цілі птах обирає вільне місце над собою.
    for (let i = 0; aim == null && i < 14; i++) { const [x, y] = place(b, 0, -40, box), a = rnd(-74, -6) * (Math.PI / 180), d = rnd(120, 300) * Math.max(0.7, k); to = [Math.max(14, Math.min(box.width - 14, x + Math.cos(a) * d * flip)), Math.max(14, y + Math.sin(a) * d)]; aim = angle(b, to, box); }
    const what = AIMED.has(b.dataset.act) && aim == null ? null : DO[b.dataset.act];
    try { if (what) await what(b, { item, host, box, k, flip, aim, to, fx: layer(host), tip: () => place(item, mine.x + mine.width - 2, mine.y + 4, box) }); else await hop(b); } finally { busy.delete(b); }
  }

  const calm = () => still.matches || document.hidden || document.querySelector('dialog[open]') || document.activeElement?.matches('input,select,textarea') || performance.now() - active > 60_000;
  /** Раз на кілька секунд хтось один щось робить. Коли сторінку не чіпають хвилину, зграя відпочиває. */
  function round() {
    if (calm()) return;
    const hosts = [...document.querySelectorAll(HOSTS)].filter((h) => birds(h).length);
    if (!hosts.length) return;
    const host = pick(hosts), all = birds(host).filter((b) => b !== last && !busy.has(b)), box = host.getBoundingClientRect();
    if (!all.length) return;
    const aimed = mouse && inside(mouse, box, 6) ? [mouse[0] - box.left, mouse[1] - box.top] : null;
    const ready = aimed ? all.filter((b) => AIMED.has(b.dataset.act) && angle(b, aimed, box) != null) : [];
    const b = ready.length && Math.random() < 0.7 ? pick(ready) : pick(all);
    last = b;
    act(b, host, ready.includes(b) ? aimed : undefined);
  }
  const next = () => setTimeout(() => { round(); next(); }, rnd(3800, 7500));
  setTimeout(() => { round(); next(); }, 2200);

  const wake = () => { active = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'scroll', 'keydown']) addEventListener(e, wake, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
  // Дотик або клік по вільному місцю: найближчий птах, який туди дістає, відповідає одразу.
  let down = null;
  addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }, { passive: true });
  addEventListener('pointerup', (e) => {
    const host = e.target.closest?.(HOSTS);
    if (!host || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10 || e.target.closest('a,button,input,select,textarea,label,summary,form,.card,time') || still.matches || document.querySelector('dialog[open]') || !getSelection().isCollapsed) return;
    const box = host.getBoundingClientRect(), p = [e.clientX - box.left, e.clientY - box.top];
    const near = birds(host).filter((b) => !busy.has(b)).map((b) => { const r = b.getBoundingClientRect(); return { b, on: inside([e.clientX, e.clientY], r), d: Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY), hit: AIMED.has(b.dataset.act) && angle(b, p, box) != null }; }).sort((x, y) => x.d - y.d);
    const one = near.find((x) => x.on) ?? near.find((x) => x.hit) ?? near[0];
    if (one) act(one.b, host, one.hit ? p : undefined);
  }, { passive: true });
  window.flock = { act, birds };
}
