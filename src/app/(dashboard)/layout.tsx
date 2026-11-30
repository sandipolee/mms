import { requireRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/app-shell';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, schoolName, schoolLogoUrl } = await requireRole();

  return (
    <AppShell user={user!} schoolName={schoolName} schoolLogoUrl={schoolLogoUrl}>
      {children}
    </AppShell>
  );
}
