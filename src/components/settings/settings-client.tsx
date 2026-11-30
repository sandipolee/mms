'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Save, Settings, ArrowRight, Sun, Moon, Monitor } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { schoolSettingsSchema } from '@/lib/validations';
import { adToBs } from '@/lib/nepali-date';
import { useTheme, type Theme } from '@/components/layout/theme-provider';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AdminManagementPanel,
  type AdminAuditLogRow,
} from '@/components/settings/admin-management-panel';
import type { AcademicSession, SchoolSettings, UserProfile } from '@/types/database';

export function SettingsClient({
  currentUser,
  initialSettings,
  sessions,
  initialStaff,
  serviceRoleConfigured,
  initialLastSignInMap,
  initialAdminAuditLogs,
}: {
  currentUser: UserProfile;
  initialSettings: SchoolSettings | null;
  sessions: AcademicSession[];
  initialStaff: UserProfile[];
  serviceRoleConfigured: boolean;
  initialLastSignInMap: Record<string, string | null>;
  initialAdminAuditLogs: AdminAuditLogRow[];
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#123778] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
          <Settings className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
      </div>

      {/* 4 Underline Tabs matching Bottom-Right Mockup */}
      <div className="flex flex-wrap gap-5 border-b border-[var(--border)]">
        {(
          [
            ['general', 'General'],
            ['fees', 'Fees'],
            ['academic', 'Academic'],
            ['users', 'Admin Management'],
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

      {/* TAB 4: ADMIN MANAGEMENT */}
      {activeTab === 'users' && (
        <AdminManagementPanel
          currentUser={currentUser}
          initialStaff={initialStaff}
          initialLastSignInMap={initialLastSignInMap}
          initialAuditLogs={initialAdminAuditLogs}
          serviceRoleConfigured={serviceRoleConfigured}
        />
      )}
    </div>
  );
}
