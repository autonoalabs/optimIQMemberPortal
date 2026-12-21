import bcrypt from 'bcryptjs';
import { route, z, HttpError } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';
import { endSession } from '@/lib/auth/session.js';

const schema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: z.string().min(12).max(100),
});

export const POST = route({ schema }, async ({ user, body }) => {
  const [record] = await q(
    'SELECT password_hash, must_change_password FROM users WHERE id = ? AND status = ?',
    [user.id, 'active'],
  );
  if (!record) throw new HttpError(401, 'Your session has expired. Sign in again.');
  if (!record.must_change_password) throw new HttpError(409, 'A temporary password is not pending for this account.');
  if (!(await bcrypt.compare(body.currentPassword, record.password_hash))) {
    throw new HttpError(400, 'The temporary password is incorrect.');
  }
  if (await bcrypt.compare(body.newPassword, record.password_hash)) {
    throw new HttpError(400, 'Choose a password different from your temporary password.');
  }

  const passwordHash = await bcrypt.hash(body.newPassword, 12);
  await tx(async (conn) => {
    const [updated] = await conn.execute(
      'UPDATE users SET password_hash = ?, must_change_password = 0, failed_login_count = 0, locked_until = NULL WHERE id = ? AND must_change_password = 1',
      [passwordHash, user.id],
    );
    if (!updated.affectedRows) throw new HttpError(409, 'The temporary password has already been replaced.');
    await conn.execute(
      'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL',
      [user.id],
    );
  });
  await endSession();
  return { ok: true, message: 'Your password has been updated. Sign in with your new password.' };
});
