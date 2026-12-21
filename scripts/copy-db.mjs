// One-off: copies all data from the local DB (SRC_*) into the target DB (DB_*). Schemas must already match.
import mysql from 'mysql2/promise';

const src = await mysql.createConnection({
  host: process.env.SRC_HOST, port: 3306, user: process.env.SRC_USER,
  password: process.env.SRC_PASSWORD, database: process.env.SRC_DB, dateStrings: true, decimalNumbers: true,
});
const dst = await mysql.createConnection({
  host: process.env.DB_HOST, port: 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME, ssl: { rejectUnauthorized: false }, multipleStatements: true,
});

const [tabs] = await src.query("SELECT table_name n FROM information_schema.tables WHERE table_schema = ? AND table_type='BASE TABLE'", [process.env.SRC_DB]);
await dst.query('SET FOREIGN_KEY_CHECKS=0');
for (const { n } of tabs) {
  if (n === 'schema_migrations') continue;
  const [rows] = await src.query(`SELECT * FROM \`${n}\``);
  await dst.query(`TRUNCATE TABLE \`${n}\``);
  if (rows.length) {
    const cols = Object.keys(rows[0]);
    const sql = `INSERT INTO \`${n}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES ?`;
    for (let i = 0; i < rows.length; i += 200) {
      await dst.query(sql, [rows.slice(i, i + 200).map((r) => cols.map((c) => (r[c] !== null && typeof r[c] === 'object' && !Buffer.isBuffer(r[c]) ? JSON.stringify(r[c]) : r[c])))]);
    }
  }
  const [[c]] = await dst.query(`SELECT COUNT(*) c FROM \`${n}\``);
  console.log(n.padEnd(32), rows.length, '->', c.c);
}
await dst.query('SET FOREIGN_KEY_CHECKS=1');
process.exit(0);
