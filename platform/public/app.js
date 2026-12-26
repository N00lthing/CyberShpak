// Без цього файлу платформа працює так само, лише без таймерів, копіювання й живого оновлення.
const en = document.documentElement.lang === 'en', T = (ua, eng) => (en ? eng : ua);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');

// Таймери: сервер каже, скільки лишилося, тож неправильний годинник на телефоні не заважає.
let timers = [];
const setTimers = () => { const t0 = performance.now(); timers = $$('time[data-left]').map((el) => ({ el, end: t0 + el.dataset.left * 1000, was: +el.dataset.left })); };
const tick = () => {
  for (const t of timers) {
    const s = Math.max(0, Math.round((t.end - performance.now()) / 1000)), h = Math.floor(s / 3600);
    if (s === t.was) continue;
    t.el.textContent = `${h ? `${h}:${pad(Math.floor(s / 60) % 60)}` : pad(Math.floor(s / 60))}:${pad(s % 60)}`;
    t.el.dataset.left = s;
    t.was = s;
    if (!s) setTimeout(refresh, 1500);
  }
};

function toast(text) {
  $('.toast')?.remove();
  const p = Object.assign(document.createElement('p'), { className: 'toast', textContent: text, role: 'status' });
  $('main').prepend(p);
  hideToast(p);
}
/** Смужка вгорі, доки немає мережі: сторінка показує останнє, що встигла отримати. */
let seen = new Date();
function offline(on) {
  const old = $('.offline');
  if (!on) { old?.remove(); return; }
  if (old) return;
  const at = `${pad(seen.getHours())}:${pad(seen.getMinutes())}`;
  document.body.prepend(Object.assign(document.createElement('p'), { className: 'offline', role: 'status', textContent: T(`Немає зв’язку. Дані станом на ${at}.`, `No connection. Data as of ${at}.`) }));
}
addEventListener('offline', () => offline(true));
addEventListener('online', () => { offline(false); refresh(); });
const hideToast = (p) => setTimeout(() => { p.classList.add('bye'); setTimeout(() => p.remove(), 250); }, 4500);

/** Вікно виростає з кнопки, яку натиснули. */
const from = (d, b) => { if (!b) return; const r = b.getBoundingClientRect(); d.style.transformOrigin = `${r.left + r.width / 2 - d.offsetLeft}px ${r.top + r.height / 2 - d.offsetTop}px`; };
/** Своє вікно підтвердження: його видно й у вбудованих браузерах, де звичайний confirm вимкнено. hold: згоду треба потримати. */
function sure(text, yes, by, hold) {
  const d = document.createElement('dialog'), p = document.createElement('p'), box = document.createElement('div');
  const btn = (t, cls) => Object.assign(document.createElement('button'), { type: 'button', className: `btn ${cls}`, textContent: t });
  const ok = btn(yes, ''), no = btn(T('Ні, повернутися', 'No, go back'), 'o');
  p.textContent = text; p.id = 'sure'; d.setAttribute('aria-labelledby', 'sure');
  box.append(ok, no); d.append(p, box); document.body.append(d);
  return new Promise((done) => {
    let r = false;
    const agree = () => { r = true; d.close(); };
    if (hold) holding(ok, agree); else ok.onclick = agree;
    no.onclick = () => d.close();
    d.onclick = (e) => { if (e.target === d) d.close(); };
    d.onclose = () => { done(r); setTimeout(() => d.remove(), 200); };
    d.showModal();
    from(d, by);
    no.focus();
  });
}

/** Утримання замість дотику. З клавіатури й екранного читача досить звичайного натискання, а кому важко тримати, той натискає вдруге. */
function holding(b, done) {
  const hint = Object.assign(document.createElement('small'), { textContent: T('Натисніть і потримайте секунду.', 'Press and hold for a second.'), role: 'status' });
  let t = 0, full = false, short = 0;
  const stop = () => { clearTimeout(t); b.classList.remove('holding'); };
  b.classList.add('hold');
  b.after(hint);
  b.addEventListener('pointerdown', (e) => { if (e.button) return; full = false; b.classList.add('holding'); t = setTimeout(() => { full = true; stop(); done(); }, 900); });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('click', (e) => {
    if (full) return;
    if (!e.detail || short++) { done(); return; }
    hint.textContent = T('Потримайте довше або натисніть ще раз.', 'Hold longer, or press once more.');
  });
}

let sending = false;
document.addEventListener('submit', async (e) => {
  const f = e.target, b = e.submitter;
  const ask = b?.dataset.sure ?? f.dataset.sure;
  if (ask && !f.dataset.ok) {
    e.preventDefault();
    if (await sure(ask, b?.textContent.trim() || T('Так', 'Yes'), b, 'hold' in f.dataset || 'hold' in (b?.dataset ?? {}))) { f.dataset.ok = '1'; f.requestSubmit(b ?? undefined); }
    return;
  }
  if (f.dataset.sent) { e.preventDefault(); return; } // друге натискання нічого не надсилає
  f.dataset.sent = '1';
  sending = true;
  b?.setAttribute('aria-busy', 'true');
});
// Повернення кнопкою «Назад» знову вмикає форми.
addEventListener('pageshow', () => { sending = false; for (const f of document.forms) { delete f.dataset.sent; delete f.dataset.ok; } for (const b of $$('[aria-busy]')) b.removeAttribute('aria-busy'); });

const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy],[data-share]');
  if (!b) return;
  if (b.dataset.copy) {
    if (!(await copyText(b.dataset.copy))) { toast(b.dataset.copy); return; }
    const was = b.dataset.was ??= b.textContent;
    b.style.minWidth = `${b.offsetWidth}px`;
    b.textContent = b.dataset.done;
    clearTimeout(b.t);
    b.t = setTimeout(() => { b.textContent = was; }, 1800);
  } else {
    const url = location.href;
    if (navigator.share) { navigator.share({ title: b.dataset.share, url }).catch(() => {}); return; }
    toast((await copyText(url)) ? T('Посилання скопійовано.', 'Link copied.') : url);
  }
});

// Внесення місць
function places(f) {
  const sel = $$('select[name^=p]', f), lis = sel.map((s) => s.closest('li')), ties = $$('input[name=tie]', f), left = $('.left', f), spots = $$('.spot', f);
  const names = new Map([...sel[0].options].filter((o) => o.value).map((o) => [o.value, o.textContent]));
  let was = sel.map((s) => s.value);
  const word = (n) => en ? (n === 1 ? 'point' : 'points') : !Number.isInteger(n) ? 'очка' : n === 1 ? 'очко' : n < 5 ? 'очки' : 'очок';
  const draw = () => {
    const used = new Set(sel.map((s) => s.value)), miss = [...names].filter(([k]) => !used.has(k)).map(([, n]) => n);
    left.textContent = miss.length ? left.dataset.leftLabel + miss.join(', ') : '';
    for (let i = 0; i < sel.length;) {
      let j = i;
      while (ties[j]?.checked) j++;
      const p = 8 - (i + j) / 2;
      for (let k = i; k <= j; k++) {
        $('.no', lis[k]).textContent = i === j ? i + 1 : `${i + 1}–${j + 1}`;
        $('.pt', lis[k]).textContent = `${en ? p : String(p).replace('.', ',')} ${word(p)}`;
        lis[k].classList.toggle('tied', i !== j);
      }
      i = j + 1;
    }
    const n = sel.filter((s) => s.value).length;
    spots.forEach((g, i) => g.classList.toggle('on', i < n));
  };
  // Кожен гравець стоїть один раз: якщо обрати вже розставленого, двоє міняються місцями.
  sel.forEach((s, i) => s.addEventListener('change', () => {
    const j = s.value ? was.findIndex((x, k) => k !== i && x === s.value) : -1;
    if (j >= 0) sel[j].value = was[i];
    was = sel.map((x) => x.value);
    draw();
  }));
  ties.forEach((t) => t.addEventListener('change', draw));
  $('input[type=file]', f).addEventListener('change', (e) => shrink(e.target));
  draw();
}
/** Пари сітки: команда, яку вже поставили деінде, міняється місцями з тією, що була тут. */
function swaps(f) {
  const sel = $$('select', f);
  let was = sel.map((s) => s.value);
  sel.forEach((s, i) => s.addEventListener('change', () => {
    const j = s.value ? was.findIndex((x, k) => k !== i && x === s.value) : -1;
    if (j >= 0) sel[j].value = was[i];
    was = sel.map((x) => x.value);
  }));
}
/** Знімок зменшуємо на місці: так він проходить і з мобільного інтернету. */
async function shrink(input) {
  const file = input.files[0], box = input.closest('.drop'), txt = $('span', box);
  if (!file) return;
  let out = file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (blob && (blob.size < file.size || file.size > 1.7e6)) {
      out = new File([blob], 'shot.jpg', { type: 'image/jpeg' });
      const dt = new DataTransfer(); dt.items.add(out); input.files = dt.files;
    }
  } catch { input.value = ''; txt.textContent = T('Цей файл не відкрився. Оберіть знімок JPG або PNG.', 'This file did not open. Choose a JPG or PNG.'); return; }
  let img = $('img', box);
  if (!img) { img = Object.assign(document.createElement('img'), { className: 'shot', alt: '' }); txt.before(img); }
  img.src = URL.createObjectURL(out);
  txt.textContent = T('Замінити знімок', 'Replace the screenshot');
}

/** Позначка вкладки переїжджає зі старого місця на нове, навіть коли сторінка завантажилася заново. */
const pills = {};
function glide(nav) {
  const a = $('[aria-current]', nav), key = $$('a', nav).map((x) => x.getAttribute('href')).join(' ');
  if (!a || !a.offsetWidth) return;
  const now = [a.offsetLeft, a.offsetWidth, a.getAttribute('href')];
  let was = pills[key];
  try { was ??= JSON.parse(sessionStorage.getItem('pill') ?? '{}')[key]; } catch { /* сховища немає: просто не рухаємо */ }
  pills[key] = now;
  try { sessionStorage.setItem('pill', JSON.stringify(pills)); } catch { /* те саме */ }
  if (!was || was[2] === now[2] || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const g = document.createElement('i'), px = (l, w) => ({ left: `${l}px`, width: `${w}px` }), l = Math.min(was[0], now[0]), end = Math.max(was[0] + was[1], now[0] + now[1]);
  g.className = 'glide'; g.style.top = `${a.offsetTop}px`; g.style.height = `${a.offsetHeight}px`;
  nav.classList.add('gliding'); nav.prepend(g);
  const stop = () => { g.remove(); nav.classList.remove('gliding'); };
  g.animate([px(was[0], was[1]), { ...px(l, end - l), offset: 0.45 }, px(now[0], now[1])], { duration: 280, easing: 'cubic-bezier(.77,0,.175,1)' }).finished.then(stop, stop);
}
// Головна кнопка ледь тягнеться до курсора. Лише для миші.
if (matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) {
  let pull = null;
  addEventListener('pointermove', (e) => {
    const b = $('.card.now .btn:not(.o,.t,:disabled)'), r = b?.getBoundingClientRect();
    const dx = r ? e.clientX - r.left - r.width / 2 : 0, dy = r ? e.clientY - r.top - r.height / 2 : 0, on = r && Math.abs(dx) < r.width / 2 + 36 && Math.abs(dy) < r.height / 2 + 36;
    if (pull && (pull !== b || !on)) { pull.style.translate = ''; pull = null; }
    if (on) { pull = b; b.classList.add('pull'); b.style.translate = `${(dx / (r.width / 2 + 36)) * 7}px ${(dy / (r.height / 2 + 36)) * 6}px`; }
  }, { passive: true });
}

function setup() {
  // Обрана вкладка завжди на видноті, навіть коли всі не вміщуються.
  $$('.tabs,.top nav').forEach((n) => { const a = $('[aria-current]', n); if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; });
  $$('.top nav,.tabs').forEach(glide);
  setTimers();
  $$('form[data-auto]').forEach((f) => f.addEventListener('change', () => f.requestSubmit()));
  $$('form[data-places]').forEach(places);
  $$('form[data-swap]').forEach(swaps);
  $$('.toast').forEach(hideToast);
}

// Живе оновлення: замінюємо вміст, лише коли на сервері справді щось змінилося.
const clean = (s) => s.replace(/<time[^>]*>[^<]*<\/time>|<p class="toast".*?<\/p>/g, '').replace(/ (open|style|data-was|data-sent|class)="[^"]*"/g, '').replace(/>\s+</g, '><');
let raw = null, busy = false;
const editing = () => { const a = document.activeElement; return sending || $('dialog[open]') || (a && a.matches('main input,main select,main textarea')) || $$('main input:not([type=hidden]),main textarea,main select').some((x) => (x.type === 'checkbox' ? x.checked !== x.defaultChecked : x.tagName === 'SELECT' ? ![...x.options].some((o) => o.defaultSelected) ? x.selectedIndex > 0 : !x.selectedOptions[0]?.defaultSelected : x.value !== x.defaultValue)); };
async function refresh() {
  if (busy || document.hidden || !('live' in document.body.dataset) || editing()) return;
  busy = true;
  try {
    const r = await fetch(location.href, { headers: { accept: 'text/html' } }).catch(() => null);
    if (!r) { offline(true); return; }
    offline(false); seen = new Date();
    if (!r.ok || r.redirected) { if (r.redirected) location.reload(); return; }
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html'), next = $('main', doc), html = clean(next.innerHTML);
    if (editing()) return;
    if (html === raw) { const a = $$('main time[data-left]'), b = $$('time[data-left]', next); a.forEach((el, i) => { if (b[i]) el.dataset.left = b[i].dataset.left; }); setTimers(); return; }
    raw = html;
    const old = $('main'), had = new Set($$('[data-b]', old).map((x) => x.dataset.b)), open = new Set($$('details[open] summary', old).map((x) => x.textContent)), at = document.activeElement?.closest?.('main') ? [...$$('a,button,summary', old)].indexOf(document.activeElement) : -1, say = $('.toast', old);
    old.replaceWith(next);
    if (say) next.prepend(say);
    if (!('live' in doc.body.dataset)) delete document.body.dataset.live;
    $$('details', next).forEach((d) => { if (open.has($('summary', d).textContent)) d.open = true; });
    if (at >= 0) $$('a,button,summary', next)[at]?.focus({ preventScroll: true });
    const fresh = $('.flock', old) ? [...new Set($$('[data-b]', next).map((x) => x.dataset.b))].filter((b) => !had.has(b)) : [];
    const ties = new Map($$('a.tie', old).map((x) => [x.pathname, x.textContent]));
    $$('a.tie', next).forEach((x) => x.classList.toggle('fresh', ties.has(x.pathname) && ties.get(x.pathname) !== x.textContent));
    fresh.slice(0, 6).forEach((b, i) => $$(`[data-b="${CSS.escape(b)}"]`, next).forEach((el) => { el.style.animationDelay = `${i * 60}ms`; el.classList.add('land'); }));
    setup();
  } catch { /* відповідь обірвалася: спробуємо наступного разу */ } finally { busy = false; }
}

raw = clean($('main').innerHTML);
setup();
setInterval(tick, 250);
setInterval(refresh, 12_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
// Щойно людина зайняла місце або відмітилася, її птах сідає на дріт.
if ($('.toast') && $('.hero')) $$('.hero [data-b]').filter((b) => b.querySelector('path[d^="M-10 -31C"]')).forEach((b) => b.classList.add('land'));
