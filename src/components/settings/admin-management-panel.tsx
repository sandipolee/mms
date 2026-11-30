'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Info,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { STAFF_ROLES, type UserProfile, type UserRole } from '@/types/database';

export interface AdminAuditLogRow {
  id: string;
  entity_type: string;
  entity_id: string | null;
  action: string;
  actor_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface ManagedUserRow extends UserProfile {
  last_sign_in_at?: string | null;
}

const ROLE_DISPLAY: Record<UserRole, string> = {
  Administrator: 'Super Admin (Administrator)',
  Principal: 'Admin (Principal)',
  Accountant: 'Accountant',
  Receptionist: 'Receptionist',
  Coordinator: 'Coordinator',
  Teacher: 'Teacher',
  Staff: 'Staff',
};

const ROLE_GUIDE: Record<UserRole, string> = {
  Administrator:
    'Super Admin: Full authority over financial reconciliation, billing, reports, settings, and creating/editing/resetting administrators.',
  Principal:
    'Admin: Executive access across students, classes, billing, reconciliation, reports, and general settings (cannot create or promote admins).',
  Accountant:
    'Manage fee structures, generate bills, collect payments, record parent advances, and view ledgers & reports.',
  Receptionist:
    'Register/edit/import students, manage classes, generate bills, collect fees, and print receipts.',
  Coordinator: 'Manage classes & sessions, view students, and view school reports.',
  Teacher: 'View students, classes & sessions, and school reports.',
  Staff: 'View student directory and school reports.',
};

function formatRoleLabel(role: UserRole): string {
  return ROLE_DISPLAY[role] || role;
}

function getRoleBadgeVariant(
  role: UserRole
): 'default' | 'success' | 'warning' | 'secondary' | 'info' {
  if (role === 'Administrator') return 'default';
  if (role === 'Principal') return 'success';
  if (role === 'Accountant' || role === 'Receptionist') return 'warning';
  return 'secondary';
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function formatAuditAction(action: string): string {
  switch (action) {
    case 'admin_created':
      return 'Account Created';
    case 'admin_updated':
      return 'Account Updated';
    case 'password_reset_email_sent':
      return 'Reset Email Sent';
    case 'temporary_password_set':
      return 'Temp Password Set';
    case 'own_password_changed':
      return 'Password Changed';
    default:
      return action;
  }
}

export function AdminManagementPanel({
  currentUser,
  initialStaff,
  initialLastSignInMap,
  initialAuditLogs,
  serviceRoleConfigured: initialServiceRoleConfigured,
}: {
  currentUser: UserProfile;
  initialStaff: UserProfile[];
  initialLastSignInMap: Record<string, string | null>;
  initialAuditLogs: AdminAuditLogRow[];
  serviceRoleConfigured: boolean;
}) {
  const supabase = createClient();
  const isSuperAdmin = currentUser.role === 'Administrator';

  const [users, setUsers] = useState<ManagedUserRow[]>(() =>
    initialStaff.map((u) => ({
      ...u,
      last_sign_in_at: initialLastSignInMap[u.id] ?? null,
    }))
  );
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>(initialAuditLogs);
  const [serviceRoleConfigured, setServiceRoleConfigured] = useState(
    initialServiceRoleConfigured
  );
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Add Admin Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role: 'Principal' as UserRole,
    mode: 'password' as 'password' | 'invite',
    password: '',
  });
  const [addLoading, setAddLoading] = useState(false);

  // Edit Admin Modal state
  const [editTarget, setEditTarget] = useState<ManagedUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    role: 'Principal' as UserRole,
    is_active: true,
  });
  const [editLoading, setEditLoading] = useState(false);

  // Reset Password Modal state
  const [resetTarget, setResetTarget] = useState<ManagedUserRow | null>(null);
  const [resetMode, setResetMode] = useState<'email' | 'temporary_password'>('email');
  const [resetTempPassword, setResetTempPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Change Own Password Card state
  const [ownPwForm, setOwnPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [ownPwLoading, setOwnPwLoading] = useState(false);

  const activeSuperAdminCount = useMemo(
    () => users.filter((u) => u.role === 'Administrator' && u.is_active).length,
    [users]
  );

  const stats = useMemo(() => {
    const total = users.length;
    const superAdmins = users.filter((u) => u.role === 'Administrator' && u.is_active).length;
    const admins = users.filter((u) => u.role === 'Principal' && u.is_active).length;
    const active = users.filter((u) => u.is_active).length;
    return { total, superAdmins, admins, active };
  }, [users]);

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.id, `${u.full_name} (${u.email})`);
    }
    return map;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.is_active) return false;
      if (statusFilter === 'INACTIVE' && u.is_active) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        formatRoleLabel(u.role).toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  async function refreshDirectory() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to refresh directory');
      }
      setUsers(data.users || []);
      setAuditLogs(data.auditLogs || []);
      setServiceRoleConfigured(Boolean(data.serviceRoleConfigured));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load administrators');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (addForm.mode === 'password' && addForm.password.length < 8) {
      toast.error('Initial password must be at least 8 characters.');
      return;
    }

    setAddLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to create account');
      }

      toast.success(
        addForm.mode === 'invite'
          ? `Invitation sent to ${addForm.email}`
          : `Account created for ${addForm.full_name}`
      );
      setAddOpen(false);
      setAddForm({
        full_name: '',
        email: '',
        phone: '',
        role: 'Principal',
        mode: 'password',
        password: '',
      });
      await refreshDirectory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create administrator');
    } finally {
      setAddLoading(false);
    }
  }

  function openEditDialog(user: ManagedUserRow) {
    setEditTarget(user);
    setEditForm({
      full_name: user.full_name,
      phone: user.phone || '',
      role: user.role,
      is_active: user.is_active,
    });
  }

  const editLocksLastSuperAdmin = Boolean(
    editTarget &&
      editTarget.role === 'Administrator' &&
      editTarget.is_active &&
      activeSuperAdminCount <= 1
  );

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget || !isSuperAdmin) return;

    setEditLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: editForm.full_name,
          phone: editForm.phone.trim() || null,
          role: editForm.role,
          is_active: editForm.is_active,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update account');
      }
      toast.success(`Updated account for ${editForm.full_name}`);
      setEditTarget(null);
      await refreshDirectory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account');
    } finally {
      setEditLoading(false);
    }
  }

  function openResetDialog(user: ManagedUserRow) {
    setResetTarget(user);
    setResetMode('email');
    setResetTempPassword('');
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || !isSuperAdmin) return;

    if (resetMode === 'temporary_password' && resetTempPassword.length < 8) {
      toast.error('Temporary password must be at least 8 characters.');
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: resetMode,
          password: resetMode === 'temporary_password' ? resetTempPassword : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Password reset failed');
      }
      toast.success(data?.message || 'Password reset completed');
      setResetTarget(null);
      setResetTempPassword('');
      await refreshDirectory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!ownPwForm.currentPassword) {
      toast.error('Please enter your current password.');
      return;
    }
    if (ownPwForm.newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    if (ownPwForm.newPassword !== ownPwForm.confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setOwnPwLoading(true);
    try {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: currentUser.email,
        password: ownPwForm.currentPassword,
      });
      if (verifyErr) {
        throw new Error('Current password is incorrect.');
      }

      const { error: updateErr } = await supabase.auth.updateUser({
        password: ownPwForm.newPassword,
      });
      if (updateErr) {
        throw new Error(updateErr.message);
      }

      await supabase.from('financial_audit_logs').insert({
        entity_type: 'admin_user',
        entity_id: currentUser.id,
        action: 'own_password_changed',
        actor_id: currentUser.id,
        details: { email: currentUser.email },
      });

      toast.success('Your password has been updated.');
      setOwnPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await refreshDirectory();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setOwnPwLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Compact Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            Total Accounts
          </p>
          <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">{stats.total}</p>
        </div>
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            Active Super Admins
          </p>
          <p className="mt-1 text-xl font-bold text-[#123778] dark:text-[#4F8CFF]">
            {stats.superAdmins}
          </p>
        </div>
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            Active Admins (Principal)
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {stats.admins}
          </p>
        </div>
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            Active Accounts
          </p>
          <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">{stats.active}</p>
        </div>
      </div>

      {/* Role & Service Key Notices */}
      {!isSuperAdmin && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Read-Only Administrator View</p>
            <p className="mt-0.5">
              You are signed in as <strong>{formatRoleLabel(currentUser.role)}</strong>. Only an
              active <strong>Super Admin (Administrator)</strong> can create accounts, change roles,
              deactivate users, or reset another administrator&apos;s password. You can still update
              your own password below.
            </p>
          </div>
        </div>
      )}

      {isSuperAdmin && !serviceRoleConfigured && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Server Admin Provisioning Key Not Configured</p>
            <p className="mt-0.5">
              Add server-only <code className="rounded bg-blue-100 px-1 py-0.5 dark:bg-blue-900/50">SUPABASE_SERVICE_ROLE_KEY</code> in{' '}
              <code>.env.local</code> (or Vercel Environment Variables) to create new accounts, view
              last login timestamps, and assign temporary passwords directly. Role updates, account
              activation toggles, email password resets, and changing your own password work immediately.
            </p>
          </div>
        </div>
      )}

      {/* Admin & Staff Directory */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
              Administrator &amp; Staff Directory
            </CardTitle>
            <CardDescription>
              Manage Super Admin, Admin (Principal), and school staff access with server-enforced
              role &amp; last-Super-Admin safeguards
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshDirectory}
              disabled={refreshing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {isSuperAdmin && (
              <Button
                type="button"
                size="sm"
                onClick={() => setAddOpen(true)}
                disabled={!serviceRoleConfigured}
                title={
                  !serviceRoleConfigured
                    ? 'Configure SUPABASE_SERVICE_ROLE_KEY on the server to create accounts'
                    : 'Create a new administrator or staff account'
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Administrator
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Search & Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, phone, or role..."
                className="pl-9 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
                className="text-xs"
              >
                <option value="ALL">All Roles</option>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')
                }
                className="text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  <th className="px-3.5 py-2.5">Account</th>
                  <th className="px-3.5 py-2.5">Role</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Created</th>
                  <th className="px-3.5 py-2.5">Last Login</th>
                  {isSuperAdmin && <th className="px-3.5 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isSuperAdmin ? 6 : 5}
                      className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]"
                    >
                      No administrator or staff accounts match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isLastSuper =
                      u.role === 'Administrator' && u.is_active && activeSuperAdminCount <= 1;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--surface-muted)]/50">
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {u.full_name}
                            </span>
                            {isSelf && (
                              <Badge variant="info" className="text-[10px]">
                                You
                              </Badge>
                            )}
                            {isLastSuper && (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                                title="At least one active Super Admin must remain active"
                              >
                                Protected
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)]">{u.email}</p>
                          {u.phone && (
                            <p className="text-[11px] text-[var(--text-muted)]">{u.phone}</p>
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <Badge variant={getRoleBadgeVariant(u.role)}>
                            {formatRoleLabel(u.role)}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-3">
                          {u.is_active ? (
                            <Badge variant="success" className="gap-1">
                              <UserCheck className="h-3 w-3" />
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="gap-1">
                              <UserX className="h-3 w-3" />
                              Inactive
                            </Badge>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-[var(--text-secondary)]">
                          {formatDateOnly(u.created_at)}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-[var(--text-secondary)]">
                          {formatDateTime(u.last_sign_in_at)}
                        </td>
                        {isSuperAdmin && (
                          <td className="px-3.5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEditDialog(u)}
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openResetDialog(u)}
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset PW
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Change My Password + Role Permissions Guide */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
              Change My Password
            </CardTitle>
            <CardDescription>
              Signed in as <strong>{currentUser.email}</strong>. Current password verification is
              required before changing your password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangeOwnPassword} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Current Password
                </label>
                <Input
                  type="password"
                  value={ownPwForm.currentPassword}
                  onChange={(e) =>
                    setOwnPwForm((f) => ({ ...f, currentPassword: e.target.value }))
                  }
                  autoComplete="current-password"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  New Password
                </label>
                <Input
                  type="password"
                  value={ownPwForm.newPassword}
                  onChange={(e) => setOwnPwForm((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Confirm New Password
                </label>
                <Input
                  type="password"
                  value={ownPwForm.confirmPassword}
                  onChange={(e) =>
                    setOwnPwForm((f) => ({ ...f, confirmPassword: e.target.value }))
                  }
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </div>
              <Button type="submit" disabled={ownPwLoading} className="w-full">
                <CheckCircle2 className="h-4 w-4" />
                {ownPwLoading ? 'Updating...' : 'Update My Password'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Info className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
              Role Permissions &amp; Security Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STAFF_ROLES.map((role) => (
              <div
                key={role}
                className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs"
              >
                <Badge variant={getRoleBadgeVariant(role)} className="mb-1">
                  {formatRoleLabel(role)}
                </Badge>
                <p className="text-[var(--text-secondary)]">{ROLE_GUIDE[role]}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent Admin Activity Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
            Admin Activity Audit Trail
          </CardTitle>
          <CardDescription>
            Server-recorded history of administrator creations, role/status updates, and password
            actions
          </CardDescription>
        </CardHeader>
        <CardContent>
          {auditLogs.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
              No administrator management events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Performed By</th>
                    <th className="px-3 py-2">Target Account</th>
                    <th className="px-3 py-2">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {auditLogs.map((log) => {
                    const details = log.details || {};
                    const email =
                      typeof details.email === 'string'
                        ? details.email
                        : typeof details.target_email === 'string'
                        ? details.target_email
                        : '';
                    const targetLabel =
                      (log.entity_id ? userNameMap.get(log.entity_id) : null) ||
                      email ||
                      log.entity_id ||
                      '—';
                    const actorLabel =
                      (log.actor_id ? userNameMap.get(log.actor_id) : null) ||
                      log.actor_id ||
                      'System';
                    const afterObj =
                      details.after && typeof details.after === 'object'
                        ? (details.after as Record<string, unknown>)
                        : null;
                    const summary = afterObj
                      ? `Role: ${afterObj.role || '—'}, Status: ${
                          afterObj.is_active ? 'Active' : 'Inactive'
                        }`
                      : typeof details.role === 'string'
                      ? `Role: ${details.role} (${details.mode || 'password'})`
                      : typeof details.mode === 'string'
                      ? `Mode: ${details.mode}`
                      : 'Completed';

                    return (
                      <tr key={log.id}>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="info">{formatAuditAction(log.action)}</Badge>
                        </td>
                        <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                          {actorLabel}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">{targetLabel}</td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">{summary}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ADD ADMINISTRATOR DIALOG */}
      <Dialog
        open={addOpen}
        onOpenChange={(open) => !addLoading && setAddOpen(open)}
        title="Add Administrator / Staff Account"
        description="Provision an authenticated Supabase user and school role profile."
      >
        <form onSubmit={handleCreateAdmin} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              Full Name *
            </label>
            <Input
              value={addForm.full_name}
              onChange={(e) => setAddForm((f) => ({ ...f, full_name: e.target.value }))}
              placeholder="e.g., Sita Sharma"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              Email Address *
            </label>
            <Input
              type="email"
              value={addForm.email}
              onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="name@school.edu.np"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Phone Number
              </label>
              <Input
                value={addForm.phone}
                onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="98XXXXXXXX"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Assigned Role *
              </label>
              <Select
                value={addForm.role}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, role: e.target.value as UserRole }))
                }
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-primary)]">
              Account Provisioning Method
            </label>
            <Select
              value={addForm.mode}
              onChange={(e) =>
                setAddForm((f) => ({
                  ...f,
                  mode: e.target.value === 'invite' ? 'invite' : 'password',
                }))
              }
            >
              <option value="password">Set Initial Password Immediately</option>
              <option value="invite">Send Email Invite Link</option>
            </Select>
          </div>

          {addForm.mode === 'password' ? (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Initial Password *
              </label>
              <Input
                type="password"
                value={addForm.password}
                onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Minimum 8 characters"
                minLength={8}
                required
              />
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
              <Mail className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                An email invitation will be sent allowing the user to set their own password at{' '}
                <code>/reset-password</code>.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddOpen(false)}
              disabled={addLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={addLoading}>
              {addLoading ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* EDIT ACCOUNT DIALOG */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => !editLoading && !open && setEditTarget(null)}
        title="Edit Administrator / Staff Account"
        description={editTarget ? `Updating permissions for ${editTarget.email}` : undefined}
      >
        {editTarget && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Full Name *
              </label>
              <Input
                value={editForm.full_name}
                onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Phone
              </label>
              <Input
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Optional contact phone"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Role *
              </label>
              <Select
                value={editForm.role}
                disabled={editLocksLastSuperAdmin}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, role: e.target.value as UserRole }))
                }
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">Account Status</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Inactive users are blocked from accessing the system.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editForm.is_active}
                  disabled={editLocksLastSuperAdmin || editTarget.id === currentUser.id}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, is_active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#2459C5]"
                />
                <span>{editForm.is_active ? 'Active' : 'Inactive'}</span>
              </label>
            </div>

            {editLocksLastSuperAdmin && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This is the last active Super Admin account. Its role and active status cannot be
                  downgraded or deactivated until another active Super Admin exists.
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                disabled={editLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={editLoading}>
                {editLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* RESET PASSWORD DIALOG */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !resetLoading && !open && setResetTarget(null)}
        title="Reset Account Password"
        description={
          resetTarget
            ? `Reset credentials for ${resetTarget.full_name} (${resetTarget.email})`
            : undefined
        }
      >
        {resetTarget && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Reset Method
              </label>
              <Select
                value={resetMode}
                onChange={(e) =>
                  setResetMode(
                    e.target.value === 'temporary_password' ? 'temporary_password' : 'email'
                  )
                }
              >
                <option value="email">Send Password Reset Email Link</option>
                <option value="temporary_password" disabled={!serviceRoleConfigured}>
                  Set Temporary Password Directly
                  {!serviceRoleConfigured ? ' (Requires SUPABASE_SERVICE_ROLE_KEY)' : ''}
                </option>
              </Select>
            </div>

            {resetMode === 'email' ? (
              <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Supabase will email a secure recovery link to{' '}
                  <strong>{resetTarget.email}</strong> redirecting to{' '}
                  <code>/reset-password</code>.
                </span>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  New Temporary Password *
                </label>
                <Input
                  type="password"
                  value={resetTempPassword}
                  onChange={(e) => setResetTempPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
                disabled={resetLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={resetLoading}>
                {resetLoading
                  ? 'Processing...'
                  : resetMode === 'email'
                  ? 'Send Reset Email'
                  : 'Set Temporary Password'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
