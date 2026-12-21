import mysql from 'mysql2/promise';

const c = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
});
const [[r]] = await c.query('SELECT DATABASE() db, VERSION() v');
const [t] = await c.query('SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema = DATABASE()');
console.log(`Connected to ${r.db} (MySQL ${r.v}), ${t[0].n} tables`);
await c.end();
