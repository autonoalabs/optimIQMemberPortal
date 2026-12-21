import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { dbConfig } from './_env.mjs';

const data = JSON.parse(fs.readFileSync('db/seed-data/ctq.json', 'utf8'));
const conn = await mysql.createConnection(dbConfig());
const q = async (sql, p = []) => (await conn.execute(sql, p))[0];
const tierKey = { 'Must Have': 'must_have', 'Good to Have': 'good_to_have', Luxury: 'luxury' };

// ---------- RBAC roles ----------
const existingRoles = new Set((await q('SELECT code FROM roles')).map((r) => r.code));
const roles = [
  ['master_admin', 'Master Admin', 'Approves and publishes CTQ configuration', 1],
  ['super_admin', 'Super Admin', 'Full access incl. users, scores and master data', 1],
  ['staff_internal', 'OptimIQ Staff Internal', 'Internal staff with page-level permissions', 0],
  ['staff_external', 'OptimIQ Staff External', 'External staff with page-level permissions', 0],
  ['consultant', 'Consultant', 'Individual consultant', 0],
  ['firm', 'Consulting Firm', 'Consulting firm representative', 0],
  ['client', 'Client', 'Client user', 0],
];
for (const [code, name, d, full] of roles)
  await q(`INSERT INTO roles (code,name,description,is_full_access,is_system) VALUES (?,?,?,?,1)
           ON DUPLICATE KEY UPDATE name=VALUES(name), description=VALUES(description), is_full_access=VALUES(is_full_access)`, [code, name, d, full]);
const roleId = Object.fromEntries((await q('SELECT id,code FROM roles')).map((r) => [r.code, r.id]));

// ---------- Pages (display names are the only thing the UI shows) ----------
// [code, route, display_name, section, nav_order, show_in_nav, is_public, {role: 'r'|'rw'}]
const pages = [
  ['login', '/login', 'Sign in', 'public', 0, 0, 1, {}],
  ['consultant_terms', '/consultant/terms', 'Terms & Declarations', 'consultant', 10, 1, 0, { consultant: 'rw' }],
  ['consultant_ctq', '/consultant/ctq', 'Profile & CTQ', 'consultant', 20, 1, 0, { consultant: 'rw' }],
  ['consultant_role_fit', '/consultant/role-fit', 'Role Fit', 'consultant', 30, 1, 0, { consultant: 'rw' }],
  ['consultant_dashboard', '/consultant', 'My Workspace', 'consultant', 5, 0, 0, { consultant: 'r' }],
  ['firm_terms', '/firm/terms', 'Terms & Declarations', 'firm', 10, 1, 0, { firm: 'rw' }],
  ['firm_ctq', '/firm/ctq', 'Firm Profile & CTQ', 'firm', 20, 1, 0, { firm: 'rw' }],
  ['firm_dashboard', '/firm', 'Firm Workspace', 'firm', 5, 1, 0, { firm: 'r' }],
  ['client_terms', '/client/terms', 'Terms & Declarations', 'client', 10, 1, 0, { client: 'rw' }],
  ['client_ctq', '/client/ctq', 'Client Requirements', 'client', 20, 1, 0, { client: 'rw' }],
  ['client_dashboard', '/client', 'Client Workspace', 'client', 5, 1, 0, { client: 'r' }],
  ['member_profile', '/profile', 'My Profile', 'account', 0, 0, 0, { consultant: 'r', firm: 'r', client: 'r', staff_internal: 'r', staff_external: 'r' }],
  ['admin_dashboard', '/admin', 'Dashboard', 'admin', 5, 1, 0, { staff_internal: 'r', staff_external: 'r' }],
  ['admin_submissions', '/admin/submissions', 'CTQ Submissions & Scores', 'admin', 10, 1, 0, { staff_internal: 'r', staff_external: 'r' }],
  ['admin_users', '/admin/users', 'Users', 'admin', 20, 1, 0, {}],
  ['admin_weightage', '/admin/weightage', 'Weightage Manager', 'admin', 30, 1, 0, {}],
  ['admin_ratings', '/admin/ratings', 'Rating Options Manager', 'admin', 40, 1, 0, {}],
  ['admin_tiers', '/admin/tiers', 'Certification Tier Manager', 'admin', 50, 1, 0, {}],
  ['admin_composite', '/admin/composite', 'Composite Score Model', 'admin', 60, 1, 0, {}],
  ['admin_pages', '/admin/pages', 'Pages & Permissions', 'admin', 80, 1, 0, {}],
  ['admin_terms', '/admin/terms', 'Terms Documents', 'admin', 90, 1, 0, {}],
];
for (const [code, route, name, section, ord, nav, pub] of pages)
  await q(`INSERT INTO pages (code,route,display_name,section,nav_order,show_in_nav,is_public) VALUES (?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE route=VALUES(route), display_name=VALUES(display_name), section=VALUES(section), nav_order=VALUES(nav_order)`,
    [code, route, name, section, ord, nav, pub]);
const pageId = Object.fromEntries((await q('SELECT id,code FROM pages')).map((r) => [r.code, r.id]));
for (const [code, , , , , , , perms] of pages)
  for (const [r, m] of Object.entries(perms)) {
    if (r.startsWith('staff_') && existingRoles.has(r)) continue;
    await q(`INSERT INTO role_page_permissions (role_id,page_id,can_read,can_write) VALUES (?,?,1,?)
             ON DUPLICATE KEY UPDATE can_read=1, can_write=VALUES(can_write)`,
      [roleId[r], pageId[code], m === 'rw' ? 1 : 0]);
  }

// ---------- Scoring master data ----------
const sroles = [['consultant', 'Consultant'], ['strategic_advisor', 'Strategic Advisor'], ['project_manager', 'Project Manager']];
for (const [i, [c, n]] of sroles.entries())
  await q('INSERT INTO ctq_scoring_roles (code,name,sort_order) VALUES (?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)', [c, n, i + 1]);
const srId = Object.fromEntries((await q('SELECT id,code FROM ctq_scoring_roles')).map((r) => [r.code, r.id]));

await q(`INSERT INTO ctq_forms (code,audience,title,is_scored,is_required) VALUES
  ('consultant_ctq','consultant','Consultant CTQ',1,1),
  ('firm_ctq','firm','Firm CTQ',0,1),
  ('client_ctq','client','Client CTQ',0,0)
  ON DUPLICATE KEY UPDATE title=VALUES(title)`);
const [form] = await q("SELECT id FROM ctq_forms WHERE code='consultant_ctq'");

let ci = 0;
for (const [code, name] of Object.entries(data.cats))
  await q('INSERT INTO ctq_categories (form_id,code,name,sort_order) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name)', [form.id, code, name, ++ci]);
const catId = Object.fromEntries((await q('SELECT id,code FROM ctq_categories WHERE form_id=?', [form.id])).map((r) => [r.code, r.id]));

let fi = 0;
for (const f of data.fields) {
  await q(`INSERT INTO ctq_fields (category_id,code,name,priority_tier,is_active,sort_order) VALUES (?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE name=VALUES(name), priority_tier=VALUES(priority_tier), is_active=VALUES(is_active)`,
    [catId[f.cat], f.id, f.name, tierKey[f.tier], f.active ? 1 : 0, ++fi]);
}
const fieldId = Object.fromEntries((await q('SELECT id,code FROM ctq_fields')).map((r) => [r.code, r.id]));
const roleOrder = ['consultant', 'strategic_advisor', 'project_manager'];
for (const f of data.fields)
  for (const [i, rc] of roleOrder.entries())
    await q(`INSERT INTO ctq_field_weights (field_id,scoring_role_id,weight_pct) VALUES (?,?,?)
             ON DUPLICATE KEY UPDATE weight_pct=VALUES(weight_pct)`, [fieldId[f.id], srId[rc], f.w[i]]);
for (const o of data.options)
  await q(`INSERT INTO ctq_field_options (field_id,code,label,rating,sort_order) VALUES (?,?,?,?,?)
           ON DUPLICATE KEY UPDATE label=VALUES(label), rating=VALUES(rating), sort_order=VALUES(sort_order)`,
    [fieldId[o.field], o.id, o.label, o.rating, o.order]);

for (const t of data.tiers)
  await q(`INSERT INTO cert_tiers (code,sort_order,min_score,short_code,name,badge,meaning,is_floor) VALUES (?,?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE min_score=VALUES(min_score), name=VALUES(name)`,
    [t.id, t.order, t.min, t.code, t.name, t.badge, t.meaning, t.order === 0 ? 1 : 0]);
const tierId = Object.fromEntries((await q('SELECT id,code FROM cert_tiers')).map((r) => [r.code, r.id]));

const comps = [
  ['A', 'CTQ Score', 0.25, 'CTQ Assessment - best-fit CTQ score'],
  ['B1', 'Domain/Functional Competency', 0.15, 'MCQ 60% + AI Interview 40%'],
  ['B2', 'Behavioral Competency', 0.10, 'MCQ (SJT) 60% + AI Interview 40%'],
  ['C', 'Work Quality Score', 0.20, 'Work Quality rubric'],
  ['D', 'Case Studies & Client Impact Score', 0.15, 'OCCP Addendum H - case study rubric'],
  ['E', 'Client Testimonials / References Score', 0.15, 'OCCP Addendum H - client reference script'],
];
for (const [i, c] of comps.entries())
  await q('INSERT INTO composite_components (code,name,weight,source_note,sort_order) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name), weight=VALUES(weight)', [...c, i + 1]);

const rates = {
  strategic_advisor: [[1000, 1600], [1600, 2200], [2200, 3200], [3200, 4200]],
  consultant: [[650, 950], [950, 1350], [1350, 1900], [1900, 2600]],
  project_manager: [[550, 800], [800, 1200], [1200, 1750], [1750, 2300]],
};
for (const [rc, arr] of Object.entries(rates))
  for (const [i, [mn, mx]] of arr.entries())
    await q(`INSERT INTO rate_card (scoring_role_id,cert_tier_id,min_usd_day,max_usd_day) VALUES (?,?,?,?)
             ON DUPLICATE KEY UPDATE min_usd_day=VALUES(min_usd_day), max_usd_day=VALUES(max_usd_day)`, [srId[rc], tierId['TC' + (i + 1)], mn, mx]);

// ---------- Terms documents (placeholders until legal wording is approved) ----------
const docs = [
  ['platform_terms', 'OptimIQ platform terms', 'Terms for using the OptimIQ Consultus platform'],
  ['nda', 'Non-disclosure agreement (NDA)', 'Confidentiality obligations for information accessed through the platform'],
  ['non_circumvention', 'Non-circumvention', 'Rules relating to introductions and opportunities through OptimIQ'],
  ['conflict_of_interest', 'Conflict of interest declaration', 'Declare any actual or potential conflicts that may be relevant'],
  ['code_of_conduct', 'Code of conduct', 'Professional conduct expected when participating in OptimIQ'],
];
for (const aud of ['consultant', 'firm', 'client'])
  for (const [i, [c, t, s]] of docs.entries())
    await q(`INSERT INTO terms_documents (audience,code,title,summary,body,version,sort_order) VALUES (?,?,?,?,?,'1.0',?)
             ON DUPLICATE KEY UPDATE title=VALUES(title)`, [aud, c, t, s, 'Approved wording will be presented here for review.', i + 1]);

// ---------- Config version 1 + admin ----------
const [{ n }] = await q('SELECT COUNT(*) n FROM ctq_config_versions');
if (!n) {
  const { buildSnapshot } = await import('../src/lib/ctq/snapshot.mjs');
  const snap = await buildSnapshot(conn);
  await q(`INSERT INTO ctq_config_versions (version_no,snapshot,notes,is_current) VALUES (1,?,?,1)`, [JSON.stringify(snap), 'Initial import from CTQ workbook']);
}

const email = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase();
const pwd = process.env.SEED_ADMIN_PASSWORD;
async function upsertUser(em, name, type, roleCode, pw) {
  const [u] = await q('SELECT id FROM users WHERE email=?', [em]);
  if (u) return u.id;
  const r = await conn.execute(
    'INSERT INTO users (public_id,email,password_hash,full_name,user_type,must_change_password) VALUES (?,?,?,?,?,?)',
    [crypto.randomUUID(), em, await bcrypt.hash(pw, 12), name, type, type === 'staff' ? 1 : 0]);
  const id = r[0].insertId;
  await q('INSERT INTO user_roles (user_id,role_id) VALUES (?,?)', [id, roleId[roleCode]]);
  return id;
}
if (email && pwd) {
  await upsertUser(email, 'Super Admin', 'staff', 'super_admin', pwd);
  await upsertUser('master.' + email, 'Master Admin', 'staff', 'master_admin', pwd);
  if (process.env.SEED_DEMO === '1') {
    await upsertUser('consultant@demo.local', 'Jordan Davis', 'consultant', 'consultant', pwd);
    await upsertUser('firm@demo.local', 'Firm Representative', 'firm', 'firm', pwd);
    await upsertUser('client@demo.local', 'Client Contact', 'client', 'client', pwd);
  }
}
console.log('Seed complete.');
await conn.end();
