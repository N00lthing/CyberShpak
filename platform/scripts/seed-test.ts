// Вигадані дані для тестової адреси: node scripts/seed-test.ts seed.sql
// Два турніри, що відбулися тиждень тому, і два з відкритим набором. Складаються тими самими діями, що й на сайті. Сеансів входу у файлі немає.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import app from '../src/index.ts';
import { openSession, type Env } from '../src/auth.ts';
import { SCENES, type Role, type Tools } from '../prototype/scenes.ts';

const out = process.argv[2] ?? 'seed.sql', read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TABLES = ['users', 'tournaments', 'entries', 'games', 'seats', 'disputes', 'log', 'teams', 'members', 'matches', 'seekers'];
const p = await getPlatformProxy<Env>({ persist: false, configPath: fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)) });
const DB = p.env.DB, env = { DB, DEV: '1' };
/** Крапка з комою всередині рядка не ділить запит. */
const run = async (sql: string) => { for (const s of sql.replace(/--.*$/gm, '').match(/(?:'(?:[^']|'')*'|[^';])+/g) ?? []) if (s.trim()) await DB.prepare(s).run(); };
await run(read('migrations/0001_init.sql')); await run(read('migrations/0002_cs2.sql'));
const who = async (role: Role) => {
  const id = role === 'club' ? 'demo-club' : 'demo-marko', u = await DB.prepare('SELECT id FROM users WHERE bnet_id = ?').bind(id).first<{ id: number }>();
  return role === 'guest' ? '' : `sid=${await openSession(DB, u!.id)}`;
};
const O = 'http://localhost', queue: string[] = [];
const tools: Tools = {
  async post(path, body = {}, as = 'guest') {
    for (const q of queue.splice(0)) await DB.prepare(q).run();
    const r = await app.request(O + path, { method: 'POST', headers: { origin: O, cookie: await who(as) }, body: new URLSearchParams(body) }, env);
    if (r.status >= 400) throw new Error(`${path}: ${r.status} ${(await r.text()).match(/<h2[^>]*>([^<]*)/)?.[1]}`);
  },
  sql: (q) => void queue.push(q),
  one: () => { throw new Error('ця сцена читає базу напряму'); },
};
const scene = async (id: string, t = tools) => { await SCENES.find((s) => s.id === id)!.make(t); for (const q of queue.splice(0)) await DB.prepare(q).run(); };
const clock = async () => Number((await DB.prepare("SELECT value FROM settings WHERE key = 'clock'").first<{ value: string }>())?.value ?? 0);

await run(read('scripts/demo.sql'));
// one() у сценах синхронний, а тут база відповідає з затримкою: фінал призначаємо самі.
const judge = async () => String((await DB.prepare("SELECT e.id FROM entries e JOIN seats s ON s.entry_id = e.id WHERE e.grp = 'A' GROUP BY e.id ORDER BY sum(s.points) DESC LIMIT 1").first<{ id: number }>())!.id);
await scene('hs-end', { ...tools, one: () => 0, post: async (path, body, as) => tools.post(path, path.endsWith('/final') ? { judge: await judge() } : body, as) });
const hs = await clock();
await DB.prepare("DELETE FROM settings WHERE key = 'clock'").run();
await scene('cs2-end');
const back = Math.max(hs, await clock()) + 5 * 86_400_000;
for (const t of TABLES) {
  const { results } = await DB.prepare(`SELECT name FROM pragma_table_info('${t}')`).all<{ name: string }>();
  for (const { name } of results) await DB.prepare(`UPDATE ${t} SET "${name}" = "${name}" - ? WHERE typeof("${name}") = 'integer' AND "${name}" > 1000000000000`).bind(back).run();
}
await run(`UPDATE tournaments SET slug = 'battlegrounds-0', title = 'Battlegrounds, розминка', title_en = 'Battlegrounds, warm-up' WHERE slug = 'battlegrounds-1';
UPDATE tournaments SET slug = 'cs2-0', title = 'CS2, розминка', title_en = 'CS2, warm-up' WHERE slug = 'cs2-1'; DELETE FROM settings WHERE key = 'clock'`);
await run(read('scripts/demo.sql'));
await scene('hs-open'); await scene('cs2-open');

const q = (x: unknown) => (x === null ? 'NULL' : typeof x === 'number' ? String(x) : `'${String(x).replace(/'/g, "''")}'`);
let sql = '-- Вигадані дані для тестової адреси, див. scripts/seed-test.ts\n';
for (const t of TABLES) {
  const { results } = await DB.prepare(`SELECT * FROM ${t}`).all();
  for (const r of results) sql += `INSERT INTO ${t} (${Object.keys(r).map((k) => `"${k}"`).join(', ')}) VALUES (${Object.values(r).map(q).join(', ')});\n`;
}
writeFileSync(out, sql);
console.log(`${out}: ${sql.split('\n').length} рядків`, (await DB.prepare('SELECT slug, status FROM tournaments').all()).results);
await p.dispose();
