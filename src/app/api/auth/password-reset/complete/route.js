import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { route, z, HttpError } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const schema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(10).max(100),
});
const hash = (value) => createHash('sha256').update(value).digest('hex');

export const POST = route({ publicRoute: true, schema }, async ({ body }) => {
  const tokenHash = hash(body.token);
  const [token] = await q(
    `SELECT id, user_id FROM password_reset_tokens
      WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
      LIMIT 1`,
    [tokenHash],
  );
  if (!token) throw new HttpError(400, 'This password reset link is invalid or expired.');

  const passwordHash = await bcrypt.hash(body.password, 12);
  await tx(async (conn) => {
    const [claimed] = await conn.execute(
      `UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP()
        WHERE id = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
      [token.id],
    );
    if (!claimed.affectedRows) throw new HttpError(400, 'This password reset link is invalid or expired.');
    await conn.execute(
      `UPDATE users SET password_hash = ?, must_change_password = 0,
         failed_login_count = 0, locked_until = NULL WHERE id = ? AND status = 'active'`,
      [passwordHash, token.user_id],
    );
    await conn.execute(
      'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL',
      [token.user_id],
    );
  });
  return { ok: true, message: 'Your password has been reset. You can now sign in.' };
});
