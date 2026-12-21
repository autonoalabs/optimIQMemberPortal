import Link from 'next/link';
import { requirePage, getPermMap, can, hasAcceptedCurrentTerms } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import PageHead from '@/components/ui/PageHead.js';
import ui from '@/components/ui/ui.module.css';

export default async function WorkspaceHome({ pageCode, segment }) {
  const { user, page } = await requirePage(pageCode);
  const perms = await getPermMap(user);
  const [form] = await q('SELECT id, title FROM ctq_forms WHERE code = ?', [`${segment}_ctq`]);
  const [sub] = form
    ? await q('SELECT status, submitted_at FROM ctq_submissions WHERE user_id = ? AND form_id = ? ORDER BY id DESC LIMIT 1', [user.id, form.id])
    : [];
  const selectedRoles = segment === 'consultant'
    ? await q(
      `SELECT r.name FROM user_selected_roles x
         JOIN ctq_scoring_roles r ON r.id = x.scoring_role_id
        WHERE x.user_id = ? AND x.origin = 'role_fit' ORDER BY r.sort_order`, [user.id])
    : [];
  const links = await q('SELECT code, route, display_name FROM pages WHERE section = ? AND code <> ? AND is_active = 1 AND show_in_nav = 1 ORDER BY nav_order', [segment, pageCode]);
  const termsAccepted = await hasAcceptedCurrentTerms(user, segment);
  return (
    <>
      <PageHead title={page.display_name} subtitle={`Welcome, ${user.full_name}`} />
      <div className={ui.grid}>
        <div className={ui.stat}>
          <span>{form?.title || 'Assessment'}</span>
          <b>{sub?.status === 'submitted' ? 'Submitted' : sub ? 'In progress' : 'Not started'}</b>
        </div>
        {selectedRoles.length > 0 && <div className={ui.stat}>
          <span>Selected role{selectedRoles.length === 1 ? '' : 's'}</span>
          <b>{selectedRoles.map((role) => role.name).join(', ')}</b>
        </div>}
      </div>
      <div className={ui.card}>
        {!termsAccepted && (
          <p><strong>Next step:</strong> please review and accept your Terms &amp; Declarations. The remaining steps unlock automatically once you have accepted them.</p>
        )}
        {termsAccepted && !sub && <p>Terms accepted — you can now continue to your assessment.</p>}
        {termsAccepted && sub?.status === 'submitted' && <p>Your submission is with the OptimIQ team. Scores and weights are managed by OptimIQ and are not shown here.</p>}
        <div className={ui.bar}>
          {links.filter((l) => can(perms, l.code) && !(termsAccepted && l.code === `${segment}_terms`) && (termsAccepted || l.code === `${segment}_terms`)).map((l) => (
            <Link key={l.code} href={l.route} className={ui.btnGhost}>{l.display_name}</Link>
          ))}
        </div>
      </div>
    </>
  );
}
