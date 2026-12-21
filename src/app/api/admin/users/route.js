import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { route, z } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const schema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.string().trim().toLowerCase().email().max(255),
  userType: z.enum(['staff', 'consultant', 'firm', 'client']),
  roleId: z.number().int().positive().optional(),
  password: z.string().min(12).max(100),
});

export const POST = route({ page: 'admin_users', mode: 'write', schema }, async ({ user, body }) => {
  // Members get the role matching their user type; only staff pick an access role.
  const [role] = body.userType === 'staff'
    ? await q('SELECT id, code, is_full_access FROM roles WHERE id = ?', [body.roleId ?? 0])
    : await q('SELECT id, code, is_full_access FROM roles WHERE code = ?', [body.userType]);
  if (!role) return Response.json({ error: 'Unknown role' }, { status: 400 });
  if (body.userType === 'staff' && ['consultant', 'firm', 'client'].includes(role.code)) {
    return Response.json({ error: 'Invalid access role for staff' }, { status: 400 });
  }
  // Only full-access admins may hand out full-access roles.
  if (role.is_full_access && !user.fullAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const [dup] = await q('SELECT id FROM users WHERE email = ?', [body.email]);
  if (dup) return Response.json({ error: 'A user with that email already exists' }, { status: 409 });
  const hash = await bcrypt.hash(body.password, 12);
  const id = await tx(async (c) => {
    const [r] = await c.execute(
      'INSERT INTO users (public_id,email,password_hash,full_name,user_type,must_change_password,created_by) VALUES (?,?,?,?,?,1,?)',
      [randomUUID(), body.email, hash, body.fullName, body.userType, user.id]);
    await c.execute('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [r.insertId, role.id]);
    return r.insertId;
  });
  return { ok: true, id };
});
