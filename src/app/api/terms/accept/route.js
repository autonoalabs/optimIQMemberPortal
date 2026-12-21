import { route, z } from '@/lib/api.js';
import { headers } from 'next/headers';
import { q } from '@/lib/db.js';
import { homeFor } from '@/lib/rbac.js';

const AUD = { consultant: 'consultant_terms', firm: 'firm_terms', client: 'client_terms' };
const schema = z.object({ documentIds: z.array(z.number().int().positive()).max(50) });

// Terms acceptance is keyed to the caller's own audience, so the page permission is checked inside.
export const POST = route({ schema }, async ({ user, body, perms }) => {
  if (user.user_type === 'staff' || !perms[AUD[user.user_type]]?.write) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const docs = await q('SELECT id, version FROM terms_documents WHERE audience = ? AND is_current = 1 AND is_visible = 1', [user.user_type]);
  const want = new Set(docs.map((d) => d.id));
  const got = new Set(body.documentIds);
  if (want.size !== got.size || [...want].some((id) => !got.has(id))) return Response.json({ error: 'All documents must be accepted' }, { status: 400 });
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 64) || null;
  const ua = (h.get('user-agent') || '').slice(0, 255) || null;
  if (docs.length) {
    await q(
      "INSERT IGNORE INTO user_terms_acceptances (user_id, terms_document_id, document_version, ip, user_agent) VALUES " + docs.map(() => '(?,?,?,?,?)').join(','),
      docs.flatMap((d) => [user.id, d.id, d.version, ip, ua]));
  }
  return { ok: true, redirect: await homeFor(user) };
});
