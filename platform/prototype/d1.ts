// Та частина D1, якою користується платформа, поверх SQLite у браузері (sql.js).
type Value = number | string | Uint8Array | null;
export type Sqlite = { run(sql: string): void; exec(sql: string): { values: Value[][] }[]; prepare(sql: string): { bind(v: Value[]): boolean; step(): boolean; getAsObject(): Record<string, Value>; free(): void }; getRowsModified(): number; export(): Uint8Array };
const value = (x: unknown): Value => {
  if (x === undefined) throw new Error('D1 не приймає undefined');
  return typeof x === 'boolean' ? +x : x instanceof ArrayBuffer ? new Uint8Array(x) : (x as Value);
};
export function d1(db: Sqlite) {
  const run = (sql: string, args: Value[]) => {
    const s = db.prepare(sql), results: Record<string, Value>[] = [];
    try { s.bind(args); while (s.step()) results.push(s.getAsObject()); } finally { s.free(); }
    const writes = /^\s*(insert|update|delete)/i.test(sql);
    return { results, success: true, meta: { changes: writes ? db.getRowsModified() : 0, last_row_id: Number(db.exec('SELECT last_insert_rowid()')[0]!.values[0]![0]) } };
  };
  const prepare = (sql: string, args: Value[] = []) => ({
    now: () => run(sql, args), bind: (...x: unknown[]) => prepare(sql, x.map(value)),
    all: async () => run(sql, args), run: async () => run(sql, args), first: async () => run(sql, args).results[0] ?? null,
  });
  return {
    prepare: (sql: string) => prepare(sql),
    async batch(list: ReturnType<typeof prepare>[]) {
      db.run('BEGIN');
      try { const out = list.map((s) => s.now()); db.run('COMMIT'); return out; } catch (e) { db.run('ROLLBACK'); throw e; }
    },
  } as unknown as D1Database;
}
