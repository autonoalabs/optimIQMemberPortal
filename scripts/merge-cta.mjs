// Merges the step-1 (CTA) database into this database. The source is only ever read (SELECT / SHOW).
//   CTA_DB_HOST / CTA_DB_PORT / CTA_DB_NAME / CTA_DB_USER / CTA_DB_PASSWORD  -> source (read-only)
//   DB_* (.env.local or environment)                                          -> target
// Safe to re-run: existing users and non-empty target tables are left alone.
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { dbConfig } from './_env.mjs';

const need = ['CTA_DB_HOST', 'CTA_DB_NAME', 'CTA_DB_USER', 'CTA_DB_PASSWORD'];
for (const k of need) if (!process.env[k]) { console.error(`Missing ${k}`); process.exit(1); }

const src = await mysql.createConnection({
  host: process.env.CTA_DB_HOST,
  port: Number(process.env.CTA_DB_PORT || 3306),
  user: process.env.CTA_DB_USER,
  password: process.env.CTA_DB_PASSWORD,
  database: process.env.CTA_DB_NAME,
  charset: 'utf8mb4',
  dateStrings: true,
  connectTimeout: 20000,
});
await src.query('SET SESSION TRANSACTION READ ONLY');
const dst = await mysql.createConnection({ ...dbConfig(), dateStrings: true });

const q = async (c, sql, p) => (await c.query(sql, p))[0];
const report = { users: { consultant: 0, staff: 0, skipped: [] }, tables: {} };

// ---------- 1. users ----------
const [roleRows, scoringRoles] = [await q(dst, 'SELECT id, code FROM roles'), await q(dst, 'SELECT id, name FROM ctq_scoring_roles')];
const roleId = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));
const parse = (v) => { if (v == null) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch { return null; } };
const js = (v) => (v == null ? null : JSON.stringify(typeof v === 'string' ? parse(v) : v));

async function ensureUser({ ref, email, hash, fullName, type, role, phone, origin, residence, status }) {
  const [bySrc] = await q(dst, "SELECT id FROM users WHERE source_system = 'cta' AND source_ref = ?", [ref]);
  if (bySrc) return { id: bySrc.id, created: false };
  const [byMail] = await q(dst, 'SELECT id FROM users WHERE email = ?', [email]);
  if (byMail) { report.users.skipped.push(`${ref}: email already used by another user`); return { id: null, created: false }; }
  const [r] = await dst.execute(
    `INSERT INTO users (public_id, email, password_hash, full_name, phone, country_of_origin, country_of_residence,
                        user_type, source_system, source_ref, status, must_change_password)
     VALUES (?,?,?,?,?,?,?,?,'cta',?,?,0)`,
    [randomUUID(), email, hash, fullName, phone ?? null, origin ?? null, residence ?? null, type, ref, status]);
  await dst.execute('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [r.insertId, roleId[role]]);
  await dst.execute("INSERT IGNORE INTO external_identities (entity_type, entity_id, source_system, external_id) VALUES ('user',?,'cta',?)", [r.insertId, ref]);
  return { id: r.insertId, created: true };
}

const accountMap = new Map();
for (const a of await q(src, 'SELECT * FROM candidate_accounts ORDER BY id')) {
  if (a.contact_type !== 'Email') { report.users.skipped.push(`account:${a.id}: mobile-only contact (no email to sign in with)`); continue; }
  const draft = parse(a.wizard_draft)?.identity || {};
  const email = String(a.contact_value).trim().toLowerCase();
  const { id, created } = await ensureUser({
    ref: `account:${a.id}`, email, hash: a.password_hash,
    fullName: draft.fullName || email.split('@')[0], type: 'consultant', role: 'consultant',
    origin: draft.nationality, residence: draft.countryOfResidence, status: 'active',
  });
  if (!id) continue;
  accountMap.set(a.id, id);
  if (!created) continue;
  report.users.consultant++;
  const names = [].concat(parse(a.roles) || []).map((x) => String(x).toLowerCase());
  await dst.execute(
    `INSERT IGNORE INTO cta_account_profiles
       (user_id, contact_type, contact_verified, registration_status, wizard_draft, completed_steps, cta_roles, notification_preferences, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [id, a.contact_type, a.contact_verified, a.registration_status, js(a.wizard_draft), js(a.completed_steps), js(a.roles), js(a.notification_preferences), a.created_at]);
  for (const sr of scoringRoles.filter((x) => names.includes(x.name.toLowerCase()))) {
    await dst.execute("INSERT IGNORE INTO user_selected_roles (user_id, scoring_role_id, origin) VALUES (?,?,'cta')", [id, sr.id]);
  }
}

const adminRole = { 'Super Admin': 'super_admin', Admin: 'staff_internal', Staff: 'staff_internal' };
const adminMap = new Map();
for (const a of await q(src, 'SELECT id, full_name, email, password, role, status FROM admins ORDER BY id')) {
  if (!String(a.password || '').startsWith('$2')) { report.users.skipped.push(`admin:${a.id}: password is not a bcrypt hash`); continue; }
  const { id, created } = await ensureUser({
    ref: `admin:${a.id}`, email: String(a.email).trim().toLowerCase(), hash: a.password, fullName: a.full_name,
    type: 'staff', role: adminRole[a.role] || 'staff_internal', status: a.status === 'Active' ? 'active' : 'disabled',
  });
  if (!id) continue;
  adminMap.set(a.id, id);
  if (created) report.users.staff++;
}

// ---------- 2. reference + lead tables (prefixed cta_) ----------
const COPY = [
  'taxonomy_sectors', 'taxonomy_countries', 'taxonomy_domains', 'taxonomy_sub_domains', 'taxonomy_certifications',
  'ctq_tiers', 'ctq_categories', 'ctq_fields', 'ctq_field_options', 'ctq_weightages',
  'modules', 'roles', 'role_permissions', 'settings',
  'candidates', 'consulting_firms', 'client_leads', 'home_page_leads', 'contact_messages',
  'candidate_documents', 'candidate_stage_history', 'consulting_firm_stage_history', 'candidate_notifications',
];
const USER_REFS = { admins: adminMap, candidate_accounts: accountMap };
const post = [];
const userCols = {};

for (const name of COPY) {
  const [row] = await q(src, `SHOW CREATE TABLE \`${name}\``);
  let ddl = row['Create Table'];
  const fks = [];
  ddl = ddl.replace(/,?\s*CONSTRAINT `([^`]+)` FOREIGN KEY \(([^)]+)\) REFERENCES `([^`]+)` \(([^)]+)\)([^,\n]*)/g,
    (m, cn, cols, ref, rcols, rest) => { fks.push({ cn, cols: cols.replace(/`/g, ''), ref, rcols, rest: rest.trim() }); return ''; });
  ddl = ddl.replace(/,?\s*CONSTRAINT `[^`]+` CHECK \([^\n]*?\)(?=,?\n)/g, '');
  ddl = ddl.replace(/`(\w+)` longtext[^,\n]*?CHECK \(json_valid\(`\1`\)\)/g, (m, c) => `\`${c}\` JSON${/NOT NULL/.test(m) ? ' NOT NULL' : ' NULL'}`);
  ddl = ddl.replace(/COLLATE[= ]\s*\w+/g, 'COLLATE utf8mb4_unicode_ci').replace(/\) ENGINE=.*$/s, ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
  ddl = ddl.replace(/CREATE TABLE `[^`]+`/, `CREATE TABLE IF NOT EXISTS \`cta_${name}\``);

  userCols[name] = {};
  for (const fk of fks) {
    if (fk.ref in USER_REFS) {
      userCols[name][fk.cols] = USER_REFS[fk.ref];
      ddl = ddl.replace(new RegExp(`\`${fk.cols}\` int\\(\\d+\\) unsigned`), `\`${fk.cols}\` bigint unsigned`);
      post.push({ table: name, sql: `ALTER TABLE \`cta_${name}\` ADD CONSTRAINT \`cta_${fk.cn}\` FOREIGN KEY (\`${fk.cols}\`) REFERENCES \`users\` (\`id\`) ${/SET NULL/i.test(fk.rest) ? 'ON DELETE SET NULL' : 'ON DELETE CASCADE'}` });
    } else if (COPY.includes(fk.ref)) {
      post.push({ table: name, sql: `ALTER TABLE \`cta_${name}\` ADD CONSTRAINT \`cta_${fk.cn}\` FOREIGN KEY (\`${fk.cols}\`) REFERENCES \`cta_${fk.ref}\` (${fk.rcols}) ${fk.rest}` });
    }
  }
  await dst.query('SET FOREIGN_KEY_CHECKS = 0');
  await dst.query(ddl);

  const [{ n }] = await q(dst, `SELECT COUNT(*) n FROM \`cta_${name}\``);
  const rows = await q(src, `SELECT * FROM \`${name}\``);
  report.tables[name] = { source: rows.length, copied: 0 };
  if (Number(n) > 0 || !rows.length) continue;
  const cols = Object.keys(rows[0]);
  const values = rows.map((r) => cols.map((c) => {
    let v = r[c];
    if (userCols[name][c]) v = v == null ? null : userCols[name][c].get(v) ?? null;
    else if (v && typeof v === 'object' && !Buffer.isBuffer(v)) v = JSON.stringify(v);
    return v;
  }));
  await dst.query(`INSERT INTO \`cta_${name}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES ?`, [values]);
  report.tables[name].copied = rows.length;
}

for (const p of post) {
  try { await dst.query(p.sql); } catch (e) {
    if (![1826, 1061, 1005].includes(e.errno)) throw new Error(`${p.table}: ${e.message}`);
  }
}
await dst.query('SET FOREIGN_KEY_CHECKS = 1');

console.log(JSON.stringify(report, null, 1));
await src.end();
await dst.end();
