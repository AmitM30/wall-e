import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = 'worker/migrations/';

/** As much of D1 as worker/src/db.ts uses, on the same engine. */
export function openDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS).sort()) sqlite.exec(readFileSync(MIGRATIONS + file, 'utf8'));
  return {
    prepare: (sql) => ({ bind: (...values) => ({ sql, values }) }),
    async batch(statements) {
      sqlite.exec('BEGIN');
      const results = statements.map(({ sql, values }) => ({ results: sqlite.prepare(sql).all(...values) }));
      sqlite.exec('COMMIT');
      return results;
    },
    rows: (sql) => sqlite.prepare(sql).all().map((row) => ({ ...row })),
    written: () => sqlite.prepare('SELECT total_changes() AS n').get().n,
  };
}
