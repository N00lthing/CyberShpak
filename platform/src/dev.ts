// Лише для перевірки на своєму комп'ютері: вхід без Battle.net, перемотування часу, вигадані гравці.
import { Hono, type Context } from 'hono';
import type { App } from './index.ts';
import * as db from './store.ts';
import { Oops, type User } from './store.ts';
import { loadCup } from './cup-store.ts';
import { demoStep, type DemoStep } from './cs2-demo.ts';

const NAMES = ['Вечірка', 'Крук', 'Мірра', 'Чубчик', 'Сойка', 'Лелека', 'Дрізд', 'Іволга', 'Бузьок', 'Сорока', 'Одуд', 'Горобчик', 'Синиця', 'Зяблик', 'Ремез', 'Кулик', 'Чайка', 'Яструб', 'Снігур', 'Вільшанка'];
export const dev = (signIn: (c: Context<App>, user: number) => Promise<unknown>, safeNext: (s: string | undefined) => string) => {
  const app = new Hono<App>();
  app.use(async (c, next) => { if (!c.get('v').dev) throw new Oops('Такої сторінки немає.', 'There is no such page.', 404); await next(); });
  const back = (c: Context<App>, b: Record<string, unknown>) => c.redirect(safeNext(String(b.next ?? '/')), 303);
  app.post('/login', async (c) => {
    const b = await c.req.parseBody();
    if (b.id) await signIn(c, Number(b.id)); else c.header('set-cookie', 'sid=; Path=/; Max-Age=0', { append: true });
    return back(c, b);
  });
  /** Турнір із адреси, з якої натиснули, інакше найближчий. */
  const slugOf = async (c: Context<App>, next: string) => {
    const s = next.match(/^\/(?:t|my|club|judge)\/([a-z0-9-]+)/)?.[1];
    if (s && (await c.env.DB.prepare('SELECT 1 FROM tournaments WHERE slug = ?').bind(s).first())) return s;
    const r = await c.env.DB.prepare("SELECT slug FROM tournaments WHERE status IN ('open','live') AND game = 'hs' ORDER BY starts_at LIMIT 1").first<{ slug: string }>();
    if (!r) throw new Oops('Немає відкритого турніру.', 'There is no open tournament.', 404);
    return r.slug;
  };
  app.post('/time', async (c) => {
    const b = await c.req.parseBody(), to = String(b.to), v = c.get('v');
    let add = 0;
    if (to === 'checkin' || to === 'closed') {
      const f = await db.load(c.env.DB, await slugOf(c, String(b.next)), v.now);
      add = (f.t.starts_at ?? v.now) - (to === 'checkin' ? 29 : 9) * 60_000 - v.now;
    } else if (to === 'soon' || to === 'begin') {
      const x = await loadCup(c.env.DB, await slugOf(c, String(b.next)), v.now);
      add = (x.t.starts_at ?? v.now) - (to === 'soon' ? 5 : 0) * 60_000 - v.now;
    } else if (to !== 'reset') add = Number(to) * 60_000;
    await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('clock', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(to === 'reset' ? '0' : String(v.now - Date.now() + add)).run();
    return back(c, b);
  });
  app.post('/fill', async (c) => {
    const b = await c.req.parseBody(), D = c.env.DB, now = c.get('v').now;
    if (String(b.what).startsWith('cs2:')) { await demoStep(D, await loadCup(D, await slugOf(c, String(b.next)), now), String(b.what).slice(4) as DemoStep); return back(c, b); }
    const f = await db.load(D, await slugOf(c, String(b.next)), now);
    if (b.what === 'join') {
      await D.batch(NAMES.map((n, i) => D.prepare('INSERT OR IGNORE INTO users (bnet_id, battletag, created_at) VALUES (?, ?, ?)').bind(`demo-${i + 1}`, `${n}#${2100 + i * 37}`, now)));
      const free = f.free, us = (await D.prepare("SELECT * FROM users WHERE bnet_id LIKE 'demo-%' AND is_admin = 0 AND id NOT IN (SELECT user_id FROM entries WHERE tournament_id = ?) ORDER BY id LIMIT ?").bind(f.t.id, free + Math.max(0, f.t.reserves - f.queue.length)).all<User>()).results;
      await D.batch(us.map((u, i) => D.prepare('INSERT INTO entries (tournament_id, user_id, state, queued_at, confirmed_at) VALUES (?, ?, ?, ?, ?)').bind(f.t.id, u.id, i < free ? 'in' : 'reserve', now + i, now)));
      if (!f.in.some((e) => e.judge)) await D.batch(['A', 'B'].map((g, i) => D.prepare("UPDATE entries SET judge = ?, judge_at = ? WHERE id = (SELECT id FROM entries WHERE tournament_id = ? AND state = 'in' AND user_id NOT IN (SELECT id FROM users WHERE bnet_id = 'demo-marko') ORDER BY id LIMIT 1 OFFSET ?)").bind(g, now, f.t.id, i)));
    } else if (b.what === 'check') {
      const skip = f.in.filter((e) => !e.judge).slice(-3).map((e) => e.id);
      await D.prepare("UPDATE entries SET checked_at = coalesce(checked_at, ?1) WHERE tournament_id = ?2 AND state IN ('in','reserve') AND id NOT IN (SELECT value FROM json_each(?3))").bind(now, f.t.id, JSON.stringify(skip)).run();
    } else if (b.what === 'play') {
      const boss = { id: 0, bnet_id: '', battletag: 'Клуб#0', email: '', rotaract: '', is_admin: 1, faceit_id: null, faceit_name: '' } satisfies User;
      for (const s of f.stageGames('F').length ? (['F'] as const) : f.stages) {
        const g = f.current(s);
        if (!g) continue;
        if (g.status === 'wait') await db.openLobby(D, f, boss, g.id);
        await D.prepare("UPDATE games SET status = 'playing', started_at = coalesce(started_at, ?) WHERE id = ?").bind(now, g.id).run();
        const f2 = await db.load(D, f.t.slug, now), order = f2.seats.filter((x) => x.game_id === g.id && !x.absent).map((x) => ({ id: x.entry_id, r: Math.random() })).sort((x, y) => x.r - y.r).map((x) => x.id);
        await db.savePlaces(D, f2, boss, g.id, order, [], g.version, null);
      }
    }
    return back(c, b);
  });
  return app;
};
