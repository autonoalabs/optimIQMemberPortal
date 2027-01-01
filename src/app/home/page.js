import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session.js';
import { homeFor } from '@/lib/rbac.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Workspace | OptimIQ Consultus' };

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  redirect(await homeFor(user));
}
