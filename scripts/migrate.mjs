import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { dbConfig } from './_env.mjs';

const dir = path.resolve('db/migrations');
const conn = await mysql.createConnection(dbConfig());
await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
  name VARCHAR(150) NOT NULL PRIMARY KEY,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB`);
const [done] = await conn.query('SELECT name FROM schema_migrations');
const applied = new Set(done.map((r) => r.name));
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
  if (applied.has(f)) continue;
  console.log('Applying', f);
  await conn.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
}
console.log('Migrations up to date.');
await conn.end();
