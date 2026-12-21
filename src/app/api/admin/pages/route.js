import { route, z } from '@/lib/api.js';
import { tx } from '@/lib/db.js';

const schema = z.object({
  pages: z.array(z.object({ id: z.number().int().positive(), displayName: z.string().trim().min(1).max(100), showInNav: z.boolean(), active: z.boolean() })).max(500),
  perms: z.array(z.object({ roleId: z.number().int().positive(), pageId: z.number().int().positive(), level: z.enum(['', 'r', 'w']) })).max(20000),
});

export const PUT = route({ page: 'admin_pages', mode: 'write', schema }, async ({ user, body }) => {
  await tx(async (c) => {
    for (const p of body.pages) {
      await c.execute('UPDATE pages SET display_name = ?, show_in_nav = ?, is_active = ? WHERE id = ? AND is_public = 0', [p.displayName, p.showInNav ? 1 : 0, p.active ? 1 : 0, p.id]);
    }
    for (const x of body.perms) {
      if (!x.level) await c.execute('DELETE FROM role_page_permissions WHERE role_id = ? AND page_id = ?', [x.roleId, x.pageId]);
      else await c.execute(
        `INSERT INTO role_page_permissions (role_id, page_id, can_read, can_write) VALUES (?,?,1,?)
         ON DUPLICATE KEY UPDATE can_read = 1, can_write = VALUES(can_write)`, [x.roleId, x.pageId, x.level === 'w' ? 1 : 0]);
    }
  });
  return { ok: true };
});
