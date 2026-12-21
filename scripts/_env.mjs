import fs from 'node:fs';
import path from 'node:path';

export function loadEnv() {
  for (const f of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  }
}

export function dbConfig(withDb = true) {
  loadEnv();
  const e = process.env;
  return {
    host: e.DB_HOST,
    port: Number(e.DB_PORT || 3306),
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    ...(withDb ? { database: e.DB_NAME } : {}),
    multipleStatements: true,
    charset: 'utf8mb4',
    ssl: e.DB_SSL === '1' ? { rejectUnauthorized: false } : undefined,
  };
}
