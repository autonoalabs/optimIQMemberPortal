import Image from 'next/image';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session.js';
import { navFor } from '@/lib/rbac.js';
import { q } from '@/lib/db.js';
import NavLinks from './NavLinks.js';
import AccountMenu from './AccountMenu.js';
import ShellFrame from './ShellFrame.js';
import styles from './AppShell.module.css';

const WORKSPACE = { consultant: 'Expert workspace', firm: 'Firm workspace', client: 'Client workspace', staff: 'OptimIQ staff workspace' };

export default async function AppShell({ children }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.must_change_password) redirect('/change-password');
  const nav = await navFor(user);
  const sections = [...new Set(nav.map((n) => n.section))];
  const initials = user.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const roleFit = nav.find((item) => item.code === 'consultant_role_fit' && !item.locked);
  const selectedRoles = user.user_type === 'consultant'
    ? await q("SELECT r.name FROM user_selected_roles s JOIN ctq_scoring_roles r ON r.id = s.scoring_role_id WHERE s.user_id = ? AND s.origin = 'role_fit' ORDER BY r.sort_order, r.id", [user.id])
    : [];
  const rail = (
    <>
      <div className={styles.brand}>
        <Image src="/mark.png" alt="" width={56} height={56} className={styles.mark} unoptimized priority />
        <span className={styles.wordmark}><b>OptimIQ</b><small>Consultus</small></span>
      </div>
      <div className={styles.workspace}>{WORKSPACE[user.user_type] || 'Workspace'}</div>
      <NavLinks nav={nav} sections={sections} member={user.user_type !== 'staff'} />
      <div className={styles.sideNote}>Scores and weights are managed by OptimIQ. Updates that may affect scores follow review and authorised approval.</div>
    </>
  );
  const accountMenu = (
    <AccountMenu
      name={user.full_name}
      email={user.email}
      initials={initials}
      selectedRoles={selectedRoles.map((role) => role.name)}
      dashboardHref={user.user_type === 'staff' ? '/admin' : `/${user.user_type}`}
      roleAction={roleFit ? { href: roleFit.route, label: roleFit.display_name } : null}
    />
  );
  return <ShellFrame rail={rail} userChip={accountMenu}>{children}</ShellFrame>;
}
