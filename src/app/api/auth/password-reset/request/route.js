import { createHash, randomBytes } from 'node:crypto';
import { route, z } from '@/lib/api.js';
import { q } from '@/lib/db.js';
import { clientInfo } from '@/lib/auth/session.js';
import { assertPasswordResetConfig, sendPasswordResetEmail } from '@/lib/auth/password-reset.js';
import { redirectUrl } from '@/lib/auth/origin.js';

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(255) });
const hash = (value) => createHash('sha256').update(value).digest('hex');
const genericResponse = {
  ok: true,
  message: 'If an account exists for that email, recovery instructions will be sent.',
};

const requestReset = route({ publicRoute: true, schema }, async ({ body }) => {
  assertPasswordResetConfig();
  const { ip } = await clientInfo();
  const emailHash = hash(body.email);
  await q('DELETE FROM password_reset_tokens WHERE expires_at < UTC_TIMESTAMP() OR used_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await q('DELETE FROM password_reset_requests WHERE created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await q('INSERT INTO password_reset_requests (email_hash, request_ip) VALUES (?, ?)', [emailHash, ip]);
  const [limits] = await q(
    `SELECT
       SUM(email_hash = ?) AS email_count,
       SUM(request_ip = ?) AS ip_count
       FROM password_reset_requests
      WHERE created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR)`,
    [emailHash, ip],
  );
  if (Number(limits.email_count || 0) > 5 || Number(limits.ip_count || 0) > 20) return genericResponse;

  const [user] = await q('SELECT id, email FROM users WHERE email = ? AND status = ? LIMIT 1', [body.email, 'active']);
  if (!user) return genericResponse;

  await q(
    'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL',
    [user.id],
  );
  const token = randomBytes(32).toString('base64url');
  await q(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))',
    [user.id, hash(token)],
  );
  try {
    await sendPasswordResetEmail({ email: user.email, token });
  } catch (error) {
    await q('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE token_hash = ?', [hash(token)]);
    console.error('Password reset email delivery failed', error);
  }
  return genericResponse;
});

export async function POST(req) {
  const isForm = req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded');
  if (!isForm) return requestReset(req);
  const form = await req.formData();
  const headers = new Headers(req.headers);
  headers.set('content-type', 'application/json');
  headers.delete('content-length');
  const request = new Request(req.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: form.get('email') }),
  });
  const result = await requestReset(request);
  const target = redirectUrl(req, '/forgot-password');
  target.searchParams.set(result.ok ? 'sent' : 'error', '1');
  return Response.redirect(target, 303);
}
