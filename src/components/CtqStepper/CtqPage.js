import { redirect } from 'next/navigation';
import { hasAcceptedCurrentTerms, requirePage } from '@/lib/rbac.js';
import { formByCode, latestSubmission, ensureDraft, currentVersion, versionById, loadAnswers, liveFields } from '@/lib/ctq/service.js';
import CtqStepper from './CtqStepper.js';

// Shared server logic for the consultant / firm / client CTQ pages.
export default async function CtqPage({ pageCode, formCode, segment }) {
  const { user, page, canWrite } = await requirePage(pageCode);
  if (!(await hasAcceptedCurrentTerms(user, segment))) redirect(`/${segment}/terms`);
  const form = await formByCode(formCode);
  if (!form) redirect(`/${segment}`);
  let sub = await latestSubmission(user.id, form.id);
  const submitted = sub?.status === 'submitted';
  if (!sub && canWrite) sub = await ensureDraft(user.id, form);

  const ver = sub ? await versionById(sub.config_version_id) : await currentVersion();
  let steps = [];
  if (form.is_scored) {
    const byCat = new Map();
    for (const f of ver.snapshot.fields.filter((x) => x.active)) {
      if (!byCat.has(f.cat)) byCat.set(f.cat, { code: f.cat, name: f.catName, about: f.catDesc, questions: [] });
      // Ratings are deliberately not sent to the browser: scores stay hidden from members.
      byCat.get(f.cat).questions.push({ id: f.id, code: f.code, text: f.name, tier: f.tier, options: f.options.map((o) => ({ id: o.id, label: o.label })) });
    }
    steps = [...byCat.values()];
  } else {
    const byCat = new Map();
    for (const f of await liveFields(form.id)) {
      if (!byCat.has(f.cat)) byCat.set(f.cat, { code: f.cat, name: f.catName, about: f.catDesc, questions: [] });
      byCat.get(f.cat).questions.push({ id: f.id, code: f.code,       text: f.name, tier: f.tier, options: f.options.map((o) => ({ id: o.id, label: o.label })) });
    }
    steps = [...byCat.values()];
  }
  const answers = sub ? await loadAnswers(sub.id) : {};
  return (
    <CtqStepper title={page.display_name} formTitle={form.title} scored={!!form.is_scored} optional={!form.is_required} steps={steps}
      initialAnswers={answers} initialStep={sub?.current_step || 1} canWrite={canWrite && !submitted}
      submitted={submitted} segment={segment} />
  );
}
