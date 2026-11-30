'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Save, Shield, Info, Settings, ArrowRight, Sun, Moon, Monitor } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { schoolSettingsSchema } from '@/lib/validations';
import { adToBs } from '@/lib/nepali-date';
import { useTheme, type Theme } from '@/components/layout/theme-provider';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { STAFF_ROLES, type AcademicSession, type SchoolSettings, type UserProfile, type UserRole } from '@/types/database';

const ROLE_GUIDE: Record<UserRole, string> = {
  Administrator: 'Full access to students, classes, billing/ledger, reports, settings, and staff roles.',
  Principal: 'Full executive access across students, classes, billing/ledger, reports, settings, and staff.',
  Accountant: 'Manage fee structures, generate bills, collect payments, record parent advances, and view ledgers & reports.',
  Receptionist: 'Register/edit/import students, manage classes, generate bills, collect fees, and print receipts.',
  Coordinator: 'Manage classes & sessions, view students, and view school reports.',
  Teacher: 'View students, classes & sessions, and school reports.',
  Staff: 'View student directory and school reports.',
};

export function SettingsClient({
  initialSettings,
  sessions,
  initialStaff,
}: {
  initialSettings: SchoolSettings | null;
  sessions: AcademicSession[];
  initialStaff: UserProfile[];
}) {
  const supabase = createClient();
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<'general' | 'fees' | 'academic' | 'users'>('general');
  const [form, setForm] = useState({
    school_name: initialSettings?.school_name || 'Bal Batika Montessori School',
    school_logo_url: initialSettings?.school_logo_url || '',
    address: initialSettings?.address || 'Tulsipur-6, Dang',
    phone: initialSettings?.phone || '',
    email: initialSettings?.email || '',
    website: initialSettings?.website || '',
    current_session_id: initialSettings?.current_session_id || sessions[0]?.id || '',
    calendar_preference: initialSettings?.calendar_preference || 'BS',
    currency_symbol: initialSettings?.currency_symbol || 'Rs.',
    receipt_prefix: initialSettings?.receipt_prefix || 'BMS-REC',
    next_receipt_number: initialSettings?.next_receipt_number || 1,
    report_card_header: initialSettings?.report_card_header || 'Progress Report Card',
    report_card_footer: initialSettings?.report_card_footer || '',
    principal_name: initialSettings?.principal_name || 'Principal',
  });
  const [staff, setStaff] = useState<UserProfile[]>(initialStaff);
  const [saving, setSaving] = useState(false);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schoolSettingsSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Invalid settings');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...parsed.data,
        school_logo_url: parsed.data.school_logo_url || null,
        website: parsed.data.website || null,
        current_session_id: parsed.data.current_session_id || null,
      };
      if (initialSettings?.id) {
        const { error } = await supabase
          .from('school_settings')
          .update(payload)
          .eq('id', initialSettings.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('school_settings').insert(payload);
        if (error) throw error;
      }
      toast.success('School settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  async function updateStaffMember(userId: string, updates: Partial<Pick<UserProfile, 'role' | 'full_name' | 'phone' | 'is_active'>>) {
    const { error } = await supabase.from('users').update(updates).eq('id', userId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, ...updates } : u)));
    toast.success('Staff profile updated');
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#123778] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
          <Settings className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Settings
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Configure school identity, fee &amp; receipt defaults, academic year, and staff role access
          </p>
        </div>
      </div>

      {/* 4 Underline Tabs matching Bottom-Right Mockup */}
      <div className="flex flex-wrap gap-5 border-b border-[var(--border)]">
        {(
          [
            ['general', 'General'],
            ['fees', 'Fees'],
            ['academic', 'Academic'],
            ['users', 'Users'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`border-b-2 pb-2.5 text-sm font-extrabold transition cursor-pointer ${
              activeTab === key
                ? 'border-[#2459C5] text-[#2459C5] dark:border-[#4F8CFF] dark:text-[#4F8CFF]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: GENERAL */}
      {activeTab === 'general' && (
        <form onSubmit={saveSettings} className="space-y-4">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Appearance &amp; Theme</CardTitle>
              <CardDescription>Choose Light (default), Charcoal Dark, or follow your operating system</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-3">
              {(
                [
                  ['light', 'Light', Sun, 'Clean light canvas'],
                  ['dark', 'Dark', Moon, 'Charcoal low-light'],
                  ['system', 'System', Monitor, 'Match device setting'],
                ] as Array<[Theme, string, React.ComponentType<{ className?: string }>, string]>
              ).map(([mode, label, Icon, hint]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`flex items-center gap-3 rounded-[10px] border p-3 text-left transition cursor-pointer ${
                    theme === mode
                      ? 'border-[#2459C5] bg-blue-50/60 dark:border-[#4F8CFF] dark:bg-blue-950/30'
                      : 'border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <Icon className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{hint}</p>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>School Profile &amp; Branding</CardTitle>
              <CardDescription>Displayed on the sidebar crest, official fee receipts, and printed reports</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold">School Name *</label>
                  <Input required value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Address *</label>
                  <Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Phone *</label>
                  <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Email *</label>
                  <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Principal Name</label>
                  <Input value={form.principal_name} onChange={(e) => setForm({ ...form, principal_name: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold">School Logo URL (Optional — overrides default crest)</label>
                  <Input value={form.school_logo_url} onChange={(e) => setForm({ ...form, school_logo_url: e.target.value })} placeholder="https://..." />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* TAB 2: FEES */}
      {activeTab === 'fees' && (
        <form onSubmit={saveSettings} className="space-y-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Currency &amp; Receipt Numbering</CardTitle>
              <CardDescription>Configure NPR formatting and official receipt prefixes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">Currency Symbol</label>
                  <Input value={form.currency_symbol} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Receipt Prefix</label>
                  <Input value={form.receipt_prefix} onChange={(e) => setForm({ ...form, receipt_prefix: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Calendar Preference</label>
                  <Select value={form.calendar_preference} onChange={(e) => setForm({ ...form, calendar_preference: e.target.value as 'BS' | 'AD' })}>
                    <option value="BS">Bikram Sambat (BS)</option>
                    <option value="AD">Gregorian (AD)</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Need to edit Fee Categories or per-class Monthly Fee, Admission, Annual, or Examination Fee rates?
                </span>
                <Link href="/fees?tab=structures" className="inline-flex items-center gap-1 font-semibold text-[#2459C5] hover:underline dark:text-[#4F8CFF]">
                  Open Fee Structures <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* TAB 3: ACADEMIC */}
      {activeTab === 'academic' && (
        <form onSubmit={saveSettings} className="space-y-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Academic Year Configuration</CardTitle>
              <CardDescription>Select the active Bikram Sambat academic year for new admissions and billing</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold">Active Academic Year</label>
                <Select value={form.current_session_id} onChange={(e) => setForm({ ...form, current_session_id: e.target.value })}>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({adToBs(s.start_date).readable} — {adToBs(s.end_date).readable} BS)
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Manage classes or create a new academic year session
                </span>
                <Link href="/classes" className="inline-flex items-center gap-1 font-semibold text-[#2459C5] hover:underline dark:text-[#4F8CFF]">
                  Classes &amp; Sessions <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* TAB 4: USERS & STAFF */}
      {activeTab === 'users' && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
                Staff Directory &amp; Role Permissions
              </CardTitle>
              <CardDescription>
                Assign roles across Administrator, Principal, Accountant, Receptionist, Coordinator, Teacher, and Staff
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    <th className="px-3 py-2.5">Full Name</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5">Phone</th>
                    <th className="px-3 py-2.5">Staff Role</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {staff.map((u) => (
                    <tr key={u.id}>
                      <td className="px-3 py-3">
                        <Input
                          value={u.full_name}
                          onChange={(e) =>
                            setStaff((prev) => prev.map((x) => (x.id === u.id ? { ...x, full_name: e.target.value } : x)))
                          }
                          onBlur={(e) => updateStaffMember(u.id, { full_name: e.target.value })}
                          className="h-8 text-xs font-semibold"
                        />
                      </td>
                      <td className="px-3 py-3 text-xs text-[var(--text-secondary)]">{u.email}</td>
                      <td className="px-3 py-3">
                        <Input
                          value={u.phone || ''}
                          placeholder="Phone"
                          onChange={(e) =>
                            setStaff((prev) => prev.map((x) => (x.id === u.id ? { ...x, phone: e.target.value } : x)))
                          }
                          onBlur={(e) => updateStaffMember(u.id, { phone: e.target.value || null })}
                          className="h-8 w-32 text-xs"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Select
                          value={u.role}
                          onChange={(e) => updateStaffMember(u.id, { role: e.target.value as UserRole })}
                          className="h-8 w-40 text-xs"
                        >
                          {STAFF_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={u.is_active ? 'success' : 'secondary'}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => updateStaffMember(u.id, { is_active: !u.is_active })}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
                Staff Role Capabilities Guide
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STAFF_ROLES.map((role) => (
                <div key={role} className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
                  <Badge className="mb-1">{role}</Badge>
                  <p className="text-[var(--text-secondary)]">{ROLE_GUIDE[role]}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
