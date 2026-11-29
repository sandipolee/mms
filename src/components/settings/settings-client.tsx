'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Save, Shield } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { schoolSettingsSchema } from '@/lib/validations';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { AcademicSession, SchoolSettings, UserProfile, UserRole } from '@/types/database';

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
  const [form, setForm] = useState({
    school_name: initialSettings?.school_name || 'Montessori School',
    school_logo_url: initialSettings?.school_logo_url || '',
    address: initialSettings?.address || '',
    phone: initialSettings?.phone || '',
    email: initialSettings?.email || '',
    website: initialSettings?.website || '',
    current_session_id: initialSettings?.current_session_id || sessions[0]?.id || '',
    calendar_preference: initialSettings?.calendar_preference || 'BS',
    currency_symbol: initialSettings?.currency_symbol || 'Rs.',
    receipt_prefix: initialSettings?.receipt_prefix || 'MMS-REC',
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

  async function updateRole(userId: string, role: UserRole) {
    const { error } = await supabase.from('users').update({ role }).eq('id', userId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
    toast.success('Role updated');
  }

  async function toggleActive(userId: string, is_active: boolean) {
    const { error } = await supabase.from('users').update({ is_active }).eq('id', userId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, is_active } : u)));
    toast.success(is_active ? 'User activated' : 'User deactivated');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">School Settings &amp; Staff Access</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure school identity, Bikram Sambat preferences, receipt numbering, and staff permissions
        </p>
      </div>

      <form onSubmit={saveSettings}>
        <Card>
          <CardHeader>
            <CardTitle>School Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">School Name *</label>
                <Input required value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">School Logo URL</label>
                <Input value={form.school_logo_url} onChange={(e) => setForm({ ...form, school_logo_url: e.target.value })} />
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
                <label className="mb-1 block text-xs font-bold">Current Academic Session</label>
                <Select value={form.current_session_id} onChange={(e) => setForm({ ...form, current_session_id: e.target.value })}>
                  {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Calendar Preference</label>
                <Select value={form.calendar_preference} onChange={(e) => setForm({ ...form, calendar_preference: e.target.value as 'BS' | 'AD' })}>
                  <option value="BS">Bikram Sambat (BS)</option>
                  <option value="AD">Gregorian (AD)</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Currency Symbol</label>
                <Input value={form.currency_symbol} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Receipt Prefix</label>
                <Input value={form.receipt_prefix} onChange={(e) => setForm({ ...form, receipt_prefix: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Principal Name</label>
                <Input value={form.principal_name} onChange={(e) => setForm({ ...form, principal_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Report Card Header</label>
                <Input value={form.report_card_header} onChange={(e) => setForm({ ...form, report_card_header: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Report Card Footer</label>
                <Input value={form.report_card_footer} onChange={(e) => setForm({ ...form, report_card_footer: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save School Settings'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-600" />
            Staff Access &amp; Roles
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500 dark:border-slate-800">
                <th className="py-2.5">Staff Member</th>
                <th className="py-2.5">Email</th>
                <th className="py-2.5">Role</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 font-bold">{u.full_name}</td>
                  <td className="py-3 text-slate-500">{u.email}</td>
                  <td className="py-3">
                    <Select
                      value={u.role}
                      onChange={(e) => updateRole(u.id, e.target.value as UserRole)}
                      className="h-8 w-40 text-xs"
                    >
                      <option value="Administrator">Administrator</option>
                      <option value="Teacher">Teacher</option>
                      <option value="Accountant">Accountant</option>
                    </Select>
                  </td>
                  <td className="py-3">
                    <Badge variant={u.is_active ? 'success' : 'secondary'}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleActive(u.id, !u.is_active)}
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
    </div>
  );
}
