import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { q } from '../db.js';
import { ACCESS_COOKIE, REFRESH_COOKIE, ACCESS_TTL, REFRESH_TTL, signAccess, verifyAccess, cookieOpts } from './tokens.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function clientInfo() {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  return { ip: ip.slice(0, 64), ua: (h.get('user-agent') || '').slice(0, 255) };
}

async function loadUser(id) {
  const rows = await q(
    `SELECT u.id, u.email, u.full_name, u.user_type, u.organization_id, u.status, u.must_change_password
       FROM users u WHERE u.id = ? AND u.status = 'active'`, [id]);
  if (!rows[0]) return null;
  const roles = await q(
    `SELECT r.id, r.code, r.is_full_access FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?`, [id]);
  return {
    ...rows[0],
    roles: roles.map((r) => r.code),
    roleIds: roles.map((r) => r.id),
    fullAccess: roles.some((r) => r.is_full_access),
  };
}

export const getSessionUser = cache(async () => {
  const jar = await cookies();
  const t = jar.get(ACCESS_COOKIE)?.value;
  if (!t) return null;
  const claims = await verifyAccess(t);
  if (!claims) return null;
  return loadUser(claims.id);
});

export async function startSession(userId, familyId = randomUUID()) {
  const user = await loadUser(userId);
  if (!user) return null;
  const raw = randomBytes(48).toString('base64url');
  const { ip, ua } = await clientInfo();
  await q(
    `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at, ip, user_agent)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND), ?, ?)`,
    [userId, familyId, sha(raw), REFRESH_TTL, ip, ua]);
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, await signAccess(user), cookieOpts(ACCESS_TTL));
  jar.set(REFRESH_COOKIE, raw, cookieOpts(REFRESH_TTL));
  return user;
}

// Rotates the refresh token. A reused (already rotated) token revokes the whole family.
export async function rotateSession() {
  const jar = await cookies();
  const raw = jar.get(REFRESH_COOKIE)?.value;
  if (!raw) return null;
  const rows = await q('SELECT * FROM refresh_tokens WHERE token_hash = ?', [sha(raw)]);
  const t = rows[0];
  if (!t) return null;
  if (t.revoked_at) return null;
  if (new Date(t.expires_at) < new Date()) return null;
  if (t.used_at) {
    // Parallel requests from one browser can present the same token a moment apart; tolerate that briefly.
    const [{ age }] = await q('SELECT TIMESTAMPDIFF(SECOND, used_at, UTC_TIMESTAMP()) AS age FROM refresh_tokens WHERE id = ?', [t.id]);
    if (age > 30) {
      await q('UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE family_id = ? AND revoked_at IS NULL', [t.family_id]);
      return null;
    }
    return startSession(t.user_id, t.family_id);
  }
  const res = await q('UPDATE refresh_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL', [t.id]);
  if (!res.affectedRows) return startSession(t.user_id, t.family_id);
  return startSession(t.user_id, t.family_id);
}

export async function endSession() {
  const jar = await cookies();
  const raw = jar.get(REFRESH_COOKIE)?.value;
  if (raw) {
    const rows = await q('SELECT family_id FROM refresh_tokens WHERE token_hash = ?', [sha(raw)]);
    if (rows[0]) await q('UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE family_id = ? AND revoked_at IS NULL', [rows[0].family_id]);
  }
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}
