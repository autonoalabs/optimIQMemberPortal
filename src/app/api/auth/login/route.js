import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { route, z, HttpError } from '@/lib/api.js';
import { q } from '@/lib/db.js';
import { startSession, clientInfo } from '@/lib/auth/session.js';
import { homeFor } from '@/lib/rbac.js';

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1).max(200),
  audience: z.enum(['consultant', 'firm', 'client', 'staff']).optional(),
});

// Used to keep timing similar when the account does not exist.
const DUMMY = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO5yX8h5xq3q6o3Yb0bq7V2bq0zv9m2yK';
const MAX_FAILS = 5;
const LOCK_MIN = 15;

export const POST = route({ publicRoute: true, schema }, async ({ body }) => {
  const { ip } = await clientInfo();
  const [recent] = await q(
    `SELECT COUNT(*) i FROM login_attempts
      WHERE success = 0 AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? MINUTE) AND email = ? AND ip = ?`,
    [LOCK_MIN, body.email, ip]);
  const [emailFails] = await q(
    `SELECT COUNT(*) i FROM login_attempts
      WHERE success = 0 AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? MINUTE) AND email = ?`,
    [LOCK_MIN, body.email]);
  // Progressive backoff: lockout escalates with repeated failures from the same email+IP
  const failCount = Number(recent.i || 0);
  const lockMin = Math.min(LOCK_MIN * (1 + Math.floor(failCount / MAX_FAILS)), 60);
  if (failCount >= MAX_FAILS) {
    throw new HttpError(429, `Too many attempts. Please try again in ${lockMin} minutes.`);
  }
  if (Number(emailFails.i || 0) >= MAX_FAILS * 4) {
    throw new HttpError(429, 'Too many attempts against this account. Please try again later.');
  }

  const [user] = await q('SELECT id, password_hash, user_type, status, locked_until, must_change_password FROM users WHERE email = ?', [body.email]);
  const ok = await bcrypt.compare(body.password, user?.password_hash || DUMMY);
  const locked = user?.locked_until && new Date(user.locked_until) > new Date();

  if (!user || !ok || user.status !== 'active' || locked) {
    await q('INSERT INTO login_attempts (email, ip, success) VALUES (?,?,0)', [body.email, ip]);
    if (user && !ok) {
      const [fc] = await q(
        `SELECT COUNT(*) i FROM login_attempts
          WHERE success = 0 AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? MINUTE) AND email = ? AND ip = ?`,
        [LOCK_MIN, body.email, ip]);
      const failCount = Number(fc.i || 0);
      const lockMin = Math.min(LOCK_MIN * (1 + Math.floor(failCount / MAX_FAILS)), 60);
      await q(
        `UPDATE users SET failed_login_count = failed_login_count + 1,
           locked_until = IF(failCount >= ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE), locked_until) WHERE id = ?`,
        [MAX_FAILS, lockMin, user.id]);
    }
    throw new HttpError(401, 'Invalid email or password');
  }
  if (body.audience && body.audience !== user.user_type) {
    throw new HttpError(401, 'This account does not belong to the selected portal');
  }

  await q('INSERT INTO login_attempts (email, ip, success) VALUES (?,?,1)', [body.email, ip]);
  await q('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = UTC_TIMESTAMP() WHERE id = ?', [user.id]);
  const session = await startSession(user.id);
  return NextResponse.json({
    ok: true,
    redirect: user.must_change_password ? '/change-password' : await homeFor(session),
    mustChangePassword: !!user.must_change_password,
  });
});
