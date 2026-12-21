import { route, z } from '@/lib/api.js';
import { formByCode, ensureDraft, versionById, saveAnswers, liveFields, latestSubmission } from '@/lib/ctq/service.js';
import { hasAcceptedCurrentTerms } from '@/lib/rbac.js';

const schema = z.object({
  step: z.number().int().min(1).max(50),
  answers: z.record(z.string().regex(/^\d+$/), z.number().int().positive()),
});

export const POST = route({ schema }, async ({ user, body, perms }) => {
  const seg = user.user_type;
  if (seg === 'staff' || !perms[`${seg}_ctq`]?.write) return Response.json({ error: 'Forbidden' }, { status: 403 });
  if (!(await hasAcceptedCurrentTerms(user, seg))) {
    return Response.json({ error: 'Accept the required agreements before accessing your CTQ form.' }, { status: 403 });
  }
  const form = await formByCode(`${seg}_ctq`);
  const latest = await latestSubmission(user.id, form.id);
  if (latest?.status === 'submitted') return Response.json({ error: 'Already submitted' }, { status: 409 });
  const sub = await ensureDraft(user.id, form);
  if (sub.status !== 'draft') return Response.json({ error: 'Already submitted' }, { status: 409 });
  const snap = form.is_scored ? (await versionById(sub.config_version_id)).snapshot : { fields: await liveFields(form.id) };
  await saveAnswers(sub, snap, body.answers, body.step);
  return { ok: true };
});
