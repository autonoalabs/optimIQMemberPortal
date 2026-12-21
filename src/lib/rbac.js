import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { q } from './db.js';
import { getSessionUser } from './auth/session.js';

// Permission map comes entirely from the pages / role_page_permissions tables.
export const getPermMap = cache(async (user) => {
  if (!user) return {};
  if (user.fullAccess) {
    const rows = await q("SELECT code FROM pages WHERE is_active = 1 AND section NOT IN ('consultant','firm','client')");
    return Object.fromEntries(rows.map((r) => [r.code, { read: true, write: true }]));
  }
  if (!user.roleIds.length) return {};
  const marks = user.roleIds.map(() => '?').join(',');
  const rows = await q(
    `SELECT p.code, MAX(rpp.can_read) r, MAX(rpp.can_write) w
       FROM role_page_permissions rpp JOIN pages p ON p.id = rpp.page_id
      WHERE rpp.role_id IN (${marks}) AND p.is_active = 1 GROUP BY p.code`, user.roleIds);
  return Object.fromEntries(rows.map((r) => [r.code, { read: !!r.r || !!r.w, write: !!r.w }]));
});

export function can(perms, code, mode = 'read') {
  const p = perms[code];
  return !!p && (mode === 'write' ? p.write : p.read);
}

export async function hasAcceptedCurrentTerms(user, audience) {
  const [docs] = await q('SELECT COUNT(*) n FROM terms_documents WHERE audience = ? AND is_current = 1 AND is_visible = 1', [audience]);
  const [accepted] = await q(
    `SELECT COUNT(DISTINCT t.id) n FROM terms_documents t
       JOIN user_terms_acceptances a ON a.terms_document_id = t.id AND a.user_id = ?
      WHERE t.audience = ? AND t.is_current = 1 AND t.is_visible = 1`, [user.id, audience]);
  return Number(accepted.n) >= Number(docs.n);
}

export async function navFor(user) {
  const perms = await getPermMap(user);
  const pages = await q(
    'SELECT code, route, display_name, section FROM pages WHERE show_in_nav = 1 AND is_active = 1 AND is_public = 0 ORDER BY nav_order, id');
  let termsAccepted = false;
  if (user.user_type !== 'staff') termsAccepted = await hasAcceptedCurrentTerms(user, user.user_type);
  const gated = user.user_type !== 'staff' && !termsAccepted;
  return pages.filter((p) => can(perms, p.code)
    && (user.user_type !== 'staff' || p.section === 'admin'))
    .map((p) => ({ ...p, locked: gated && p.code !== `${user.user_type}_terms` && p.route !== `/${user.user_type}` }));
}

// Server-side page guard. Returns the user, the DB display name and write flag.
export async function requirePage(code, mode = 'read') {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const perms = await getPermMap(user);
  if (!can(perms, code, mode)) redirect('/forbidden');
  const [page] = await q('SELECT code, route, display_name FROM pages WHERE code = ?', [code]);
  return { user, page, canWrite: can(perms, code, 'write') };
}

const SEGMENT = { consultant: 'consultant', firm: 'firm', client: 'client' };

// Where a user lands right after sign-in.
export async function homeFor(user) {
  if (user.user_type === 'staff') return '/admin';
  const seg = SEGMENT[user.user_type];
  const [docs] = await q('SELECT COUNT(*) n FROM terms_documents WHERE audience = ? AND is_current = 1 AND is_visible = 1', [seg]);
  const [done] = await q(
    `SELECT COUNT(DISTINCT t.id) n FROM terms_documents t
       JOIN user_terms_acceptances a ON a.terms_document_id = t.id AND a.user_id = ?
      WHERE t.audience = ? AND t.is_current = 1 AND t.is_visible = 1`, [user.id, seg]);
  if (docs.n > done.n) return `/${seg}/terms`;
  const [form] = await q('SELECT id, is_required FROM ctq_forms WHERE code = ? AND is_active = 1', [`${seg}_ctq`]);
  if (form?.is_required) {
    const [s] = await q("SELECT COUNT(*) n FROM ctq_submissions WHERE user_id = ? AND form_id = ? AND status = 'submitted'", [user.id, form.id]);
    if (!s.n) return `/${seg}/ctq`;
  }
  return `/${seg}`;
}
