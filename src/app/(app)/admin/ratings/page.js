import Link from 'next/link';
import { requirePage } from '@/lib/rbac.js';
import { loadMaster } from '@/lib/ctq/master.js';
import PageHead from '@/components/ui/PageHead.js';
import RatingsClient from './RatingsClient.js';

export const dynamic = 'force-dynamic';

const FORMS = [['consultant_ctq', 'Consultant CTQ'], ['client_ctq', 'Client CTQ'], ['firm_ctq', 'Firm CTQ']];

export default async function RatingsPage({ searchParams }) {
  const { page, canWrite } = await requirePage('admin_ratings');
  const sp = await searchParams;
  const formCode = FORMS.find(([c]) => c === sp?.form)?.[0] || 'consultant_ctq';
  const data = await loadMaster(formCode);
  return (
    <>
      <PageHead title={page.display_name} subtitle={formCode === 'client_ctq'
        ? 'Client CTQ form: categories, questions and dropdown options. The form is optional and unscored.'
        : formCode === 'firm_ctq' ? 'Firm CTQ form: steps, questions, dropdown options and Required/Recommended/Optional indicators. Required questions must be answered to submit.'
        : 'Categories, questions and dropdown options with their ratings (0–1). Changes apply to new submissions.'} readOnly={!canWrite} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {FORMS.map(([code, label]) => (
          <Link key={code} href={`/admin/ratings?form=${code}`} style={{ padding: '6px 14px', borderRadius: 999, border: '1px solid var(--line)', fontWeight: formCode === code ? 700 : 400 }}>{label}</Link>
        ))}
      </div>
      <RatingsClient key={formCode} initial={data} canWrite={canWrite} formCode={formCode} />
    </>
  );
}
