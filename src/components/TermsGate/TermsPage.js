import { requirePage } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import TermsGate from './TermsGate.js';

// Shared server logic for the three audience-specific Terms & Declarations pages.
export default async function TermsPage({ pageCode, audience }) {
  const { user, page, canWrite } = await requirePage(pageCode);
  const docs = await q(
    `SELECT t.id, t.title, t.summary, t.body, t.version,
            (SELECT COUNT(*) FROM user_terms_acceptances a WHERE a.terms_document_id = t.id AND a.user_id = ?) accepted
       FROM terms_documents t WHERE t.audience = ? AND t.is_current = 1 AND t.is_visible = 1 ORDER BY t.sort_order`, [user.id, audience]);
  const history = await q(
    `SELECT t.id, t.title, t.summary, t.body, t.version, a.accepted_at
       FROM user_terms_acceptances a JOIN terms_documents t ON t.id = a.terms_document_id
      WHERE a.user_id = ? AND t.audience = ? AND (t.is_current = 0 OR t.is_visible = 0)
      ORDER BY a.accepted_at DESC, t.id DESC`, [user.id, audience]);
  const reviewOnly = docs.length > 0 && docs.every((d) => d.accepted);
  return <TermsGate title={page.display_name} docs={docs.map((d) => ({ ...d, accepted: !!d.accepted }))} history={history.map((d) => ({ ...d, accepted_at: new Date(d.accepted_at).toISOString().slice(0, 10) }))} canWrite={canWrite} reviewOnly={reviewOnly} />;
}
