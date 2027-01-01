import PageHead from '@/components/ui/PageHead.js';
import { q } from '@/lib/db.js';
import { requirePage } from '@/lib/rbac.js';
import styles from './profile.module.css';

export const metadata = { title: 'Profile | OptimIQ Consultus' };

const ACCOUNT_TYPES = {
  consultant: 'Consultant',
  firm: 'Consulting firm',
  client: 'Client',
  staff: 'OptimIQ staff',
};

export default async function ProfilePage() {
  const { user, page } = await requirePage('member_profile');
  const [profile] = await q(
    `SELECT u.full_name, u.email, u.phone, u.user_type, o.name AS organization_name
       FROM users u LEFT JOIN organizations o ON o.id = u.organization_id
      WHERE u.id = ?`,
    [user.id],
  );
  if (!profile) return null;

  const items = [
    ['Full name', profile.full_name],
    ['Email address', profile.email],
    ['Phone number', profile.phone || 'Not provided'],
    ['Account type', ACCOUNT_TYPES[profile.user_type] || 'Workspace user'],
    ...(profile.organization_name ? [['Organization', profile.organization_name]] : []),
  ];

  return (
    <>
      <PageHead title={page.display_name} subtitle="Your account information" />
      <dl className={styles.profile}>
        {items.map(([label, value]) => (
          <div className={styles.item} key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
