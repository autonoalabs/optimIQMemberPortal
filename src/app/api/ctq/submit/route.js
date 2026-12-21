import { route, z } from '@/lib/api.js';
import { formByCode, latestSubmission, ensureDraft, versionById, submit } from '@/lib/ctq/service.js';
import { hasAcceptedCurrentTerms } from '@/lib/rbac.js';

export const POST = route({ schema: z.object({}) }, async ({ user, perms }) => {
  const seg = user.user_type;
  if (seg === 'staff' || !perms[`${seg}_ctq`]?.write) return Response.json({ error: 'Forbidden' }, { status: 403 });
  if (!(await hasAcceptedCurrentTerms(user, seg))) {
    return Response.json({ error: 'Accept the required agreements before accessing your CTQ form.' }, { status: 403 });
  }
  const form = await formByCode(`${seg}_ctq`);
  let sub = await latestSubmission(user.id, form.id);
  if (!sub) sub = await ensureDraft(user.id, form);
  if (sub.status !== 'draft') return Response.json({ error: 'Already submitted' }, { status: 409 });
  const ver = await versionById(sub.config_version_id);
  try {
    await submit(sub, ver.snapshot, !!form.is_scored, form);
  } catch (e) {
    if (e.status) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
  return { ok: true };
});
