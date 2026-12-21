import AppShell from '@/components/AppShell/AppShell.js';

export const dynamic = 'force-dynamic';

export default function AppLayout({ children }) {
  return <AppShell>{children}</AppShell>;
}
