import mysql from 'mysql2/promise';

const B = 'http://localhost:3100';
const pwd = process.env.SEED_ADMIN_PASSWORD;
const H = { 'Content-Type': 'application/json', Origin: B };
const db = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`);

async function login(email) {
  const res = await fetch(B + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email, password: pwd }) });
  const cookie = res.headers.getSetCookie().map((s) => s.split(';')[0]).join('; ');
  return (path, o = {}) => fetch(B + path, { redirect: 'manual', ...o, headers: { ...H, ...(o.headers || {}), Cookie: cookie } });
}
const home = async (f) => (await f('/home')).headers.get('location');

const [[u]] = await db.query("SELECT id FROM users WHERE email='consultant@demo.local'");
await db.query('DELETE FROM user_terms_acceptances WHERE user_id=?', [u.id]);
await db.query('DELETE FROM ctq_submissions WHERE user_id=?', [u.id]);
await db.query('DELETE FROM user_selected_roles WHERE user_id=?', [u.id]);

const c = await login('consultant@demo.local');
ok('fresh consultant -> terms', (await home(c)) === '/consultant/terms');
const [docs] = await db.query("SELECT id FROM terms_documents WHERE audience='consultant' AND is_current=1");
let r = await c('/api/terms/accept', { method: 'POST', body: JSON.stringify({ documentIds: docs.map((d) => d.id) }) });
const j = await r.json();
ok('accept terms', r.ok, JSON.stringify(j));
ok('after terms -> ctq', (await home(c)) === '/consultant/ctq');

const [fields] = await db.query('SELECT f.id FROM ctq_fields f WHERE f.is_active=1');
const [[ver0]] = await db.query('SELECT id, version_no FROM ctq_config_versions WHERE is_current=1');
const answers = {};
for (const f of fields) {
  const [o] = await db.query('SELECT id FROM ctq_field_options WHERE field_id=? AND is_active=1 ORDER BY rating DESC LIMIT 1', [f.id]);
  answers[f.id] = o[0].id;
}
r = await c('/api/ctq/draft', { method: 'POST', body: JSON.stringify({ step: 1, answers }) });
ok('save draft', r.ok, r.status);
r = await c('/api/ctq/submit', { method: 'POST', body: '{}' });
ok('submit', r.ok, `${r.status} ${JSON.stringify(await r.json())}`);
ok('after submit -> dashboard', (await home(c)) === '/consultant');
const [[sc]] = await db.query('SELECT s.config_version_id v, sc.ctq_score, sc.best_role_id FROM ctq_submissions s JOIN ctq_scores sc ON sc.submission_id=s.id WHERE s.user_id=?', [u.id]);
ok('score computed (all best answers ≈ 1)', Number(sc.ctq_score) > 0.99, String(sc.ctq_score));
ok('pinned to live version', sc.v === ver0.id);
r = await c('/consultant/role-fit'); ok('role-fit page', r.status === 200, r.status);
const html = await r.text();
ok('no numeric scores leaked to member', !/0\.9\d\d/.test(html.replace(/_next[^"]*/g, '')));

// admin changes config + publishes; old submission keeps its pinned version
const a = await login('admin@optimiq.local');
const [[t4]] = await db.query('SELECT id FROM cert_tiers WHERE short_code="TC4"');
r = await a('/api/admin/tiers', { method: 'PUT', body: JSON.stringify({ tiers: [{ id: t4.id, minScore: 0.9 }] }) });
ok('config save auto-publishes new version', r.ok, JSON.stringify(await r.json()));
const [[sc2]] = await db.query('SELECT config_version_id v FROM ctq_submissions WHERE user_id=?', [u.id]);
ok('old submission still pinned', sc2.v === sc.v);
const [[cur]] = await db.query('SELECT id FROM ctq_config_versions WHERE is_current=1');
ok('current version moved on', cur.id !== sc.v);
r = await a(`/admin/submissions`); ok('admin sees submissions', (await r.text()).includes('Jordan Davis'));

// cleanup
await db.query('DELETE FROM user_terms_acceptances WHERE user_id=?', [u.id]);
await db.query('DELETE FROM ctq_submissions WHERE user_id=?', [u.id]);
await db.end();

