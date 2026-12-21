import { route, z } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const schema = z.object({
  id: z.number().int().positive(),
  title: z.string().trim().min(1).max(255),
  summary: z.string().trim().max(500).optional(),
  body: z.string().trim().min(1).max(20000),
});

export const PUT = route({ page: 'admin_terms', mode: 'write', schema }, async ({ user, body }) => {
  const [d] = await q('SELECT * FROM terms_documents WHERE id = ? AND is_current = 1', [body.id]);
  if (!d) return Response.json({ error: 'Document not found or already superseded' }, { status: 404 });
  const newId = await tx(async (c) => {
    await c.execute('UPDATE terms_documents SET is_current = 0 WHERE id = ?', [d.id]);
    const [r] = await c.execute(
      'INSERT INTO terms_documents (audience, code, title, summary, body, version, sort_order, is_current, is_visible) VALUES (?,?,?,?,?,?,?,1,?)',
            [d.audience, d.code, body.title, body.summary || null, body.body, nextVersion(d.version), d.sort_order, d.is_visible]);
    return r.insertId;
  });
  return { ok: true };
});

const visSchema = z.object({ id: z.number().int().positive(), isVisible: z.boolean() });

export const PATCH = route({ page: 'admin_terms', mode: 'write', schema: visSchema }, async ({ user, body }) => {
  const [d] = await q('SELECT id, code FROM terms_documents WHERE id = ? AND is_current = 1', [body.id]);
  if (!d) return Response.json({ error: 'Document not found or already superseded' }, { status: 404 });
  await q('UPDATE terms_documents SET is_visible = ? WHERE id = ?', [body.isVisible ? 1 : 0, d.id]);
  return { ok: true };
});

function nextVersion(v) { return Math.floor(parseFloat(v) || 0) + 1 + '.0'; }
