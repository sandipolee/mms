import { requireRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/app-shell';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, schoolName, schoolLogoUrl, currency } = await requireRole();

  return (
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl} currency={currency}>
      {children}
    </AppShell>
  );
}
