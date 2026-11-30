'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Edit2, Users, Calendar, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { classFormSchema } from '@/lib/validations';
import { adToBs } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import type { AcademicSession, SchoolClass, UserProfile, UserRole } from '@/types/database';

interface ClassWithCount extends SchoolClass {
  enrolled_count: number;
  students: { id: string; student_code: string; full_name: string; roll_number: number | null }[];
}

export function ClassesClient({
  initialClasses,
  initialSessions,
  teachers,
  userRole,
}: {
  initialClasses: ClassWithCount[];
  initialSessions: AcademicSession[];
  teachers: UserProfile[];
  userRole: UserRole;
}) {
  const supabase = createClient();
  const isAdmin = ['Administrator', 'Principal'].includes(userRole);

  const [classes, setClasses] = useState<ClassWithCount[]>(initialClasses);
  const [sessions, setSessions] = useState<AcademicSession[]>(initialSessions);

  const [classModal, setClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassWithCount | null>(null);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [capacity, setCapacity] = useState(30);
  const [teacherId, setTeacherId] = useState('');
  const [description, setDescription] = useState('');

  const [rosterClass, setRosterClass] = useState<ClassWithCount | null>(null);

  const [sessionModal, setSessionModal] = useState(false);
  const [sessionName, setSessionName] = useState('2084 BS');
  const [startDate, setStartDate] = useState('2027-04-14');
  const [endDate, setEndDate] = useState('2028-04-13');
  const [saving, setSaving] = useState(false);

  async function reloadData() {
    const [{ data: clsData }, { data: sesData }, { data: enrData }] = await Promise.all([
      supabase.from('classes').select('*, class_teacher:users(id, full_name)').order('sort_order'),
      supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
      supabase.from('enrollments').select('class_id, roll_number, students(id, student_code, full_name)').eq('status', 'Enrolled'),
    ]);

    const mapped: ClassWithCount[] = (clsData || []).map((c) => {
      const enrs = (enrData || []).filter((e) => e.class_id === c.id);
      return {
        ...c,
        enrolled_count: enrs.length,
        students: enrs.map((e) => {
          const st = e.students as unknown as { id: string; student_code: string; full_name: string };
          return {
            id: st?.id || '',
            student_code: st?.student_code || '',
            full_name: st?.full_name || '',
            roll_number: e.roll_number,
          };
        }),
      };
    });
    setClasses(mapped);
    setSessions((sesData || []) as AcademicSession[]);
  }

  function openNewClass() {
    setEditingClass(null);
    setName('');
    setShortCode('');
    setSortOrder(classes.length + 1);
    setCapacity(30);
    setTeacherId('');
    setDescription('');
    setClassModal(true);
  }

  function openEditClass(c: ClassWithCount) {
    setEditingClass(c);
    setName(c.name);
    setShortCode(c.short_code);
    setSortOrder(c.sort_order);
    setCapacity(c.capacity);
    setTeacherId(c.class_teacher_id || '');
    setDescription(c.description || '');
    setClassModal(true);
  }

  async function saveClass(e: React.FormEvent) {
    e.preventDefault();
    const parsed = classFormSchema.safeParse({
      name,
      short_code: shortCode,
      sort_order: sortOrder,
      capacity,
      class_teacher_id: teacherId,
      description,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Validation error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: parsed.data.name,
        short_code: parsed.data.short_code,
        sort_order: parsed.data.sort_order,
        capacity: parsed.data.capacity,
        class_teacher_id: parsed.data.class_teacher_id || null,
        description: parsed.data.description || null,
      };
      if (editingClass) {
        const { error } = await supabase.from('classes').update(payload).eq('id', editingClass.id);
        if (error) throw error;
        toast.success('Class updated');
      } else {
        const { error } = await supabase.from('classes').insert(payload);
        if (error) throw error;
        toast.success('Class created');
      }
      setClassModal(false);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save class');
    } finally {
      setSaving(false);
    }
  }

  async function createSession(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.from('academic_sessions').insert({
        name: sessionName,
        start_date: startDate,
        end_date: endDate,
        is_current: false,
      });
      if (error) throw error;
      toast.success('Academic session created');
      setSessionModal(false);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create session');
    } finally {
      setSaving(false);
    }
  }

  async function setCurrentSession(id: string) {
    setSaving(true);
    try {
      await supabase.from('academic_sessions').update({ is_current: false }).neq('id', id);
      const { error } = await supabase.from('academic_sessions').update({ is_current: true }).eq('id', id);
      if (error) throw error;
      await supabase.from('school_settings').update({ current_session_id: id }).neq('id', '00000000-0000-0000-0000-000000000000');
      toast.success('Current academic session updated');
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update session');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#18294a] text-[#fffdf8] dark:bg-[#233963]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
              Classes &amp; Academic Sessions
            </h1>
            <p className="text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
              Manage Montessori grades (PG, Nursery, LKG, UKG, Grade One), teachers, and capacities
            </p>
          </div>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setSessionModal(true)}>
              <Calendar className="h-4 w-4 text-[#b84a32]" />
              New Session
            </Button>
            <Button onClick={openNewClass}>
              <Plus className="h-4 w-4" />
              Add Class
            </Button>
          </div>
        )}
      </div>

      {/* Classes Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((c) => {
          const pct = Math.min(100, Math.round((c.enrolled_count / (c.capacity || 30)) * 100));
          return (
            <Card key={c.id} className="transition hover:shadow-md">
              <CardHeader className="flex-row items-start justify-between space-y-0 pb-3">
                <div>
                  <Badge>{c.short_code}</Badge>
                  <CardTitle className="mt-2 text-lg text-[#18294a] dark:text-[#f4efe4]">{c.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                    Teacher: {c.class_teacher?.full_name || 'Unassigned'}
                  </p>
                </div>
                {isAdmin && (
                  <Button variant="ghost" size="icon" onClick={() => openEditClass(c)}>
                    <Edit2 className="h-4 w-4 text-[#18294a] dark:text-[#e6dfd1]" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold text-[#18294a] dark:text-[#f4efe4]">
                    {c.enrolled_count} <span className="font-normal text-[#4e5a70] dark:text-[#a8b3c7]">/ {c.capacity} seats</span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[#b84a32]">{pct}% full</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#e6decb] dark:bg-[#223250]">
                  <div className="h-full rounded-full bg-[#18294a] dark:bg-[#c8563d]" style={{ width: `${pct}%` }} />
                </div>
                <Button variant="soft" size="sm" className="w-full" onClick={() => setRosterClass(c)}>
                  <Users className="h-4 w-4" />
                  View Students ({c.enrolled_count})
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Academic Sessions */}
      <Card>
        <CardHeader>
          <CardTitle>Academic Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-bold">{s.name}</p>
                  <p className="text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                    {adToBs(s.start_date).readable} BS — {adToBs(s.end_date).readable} BS
                  </p>
                </div>
                {s.is_current ? (
                  <Badge variant="success">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Current Session
                  </Badge>
                ) : (
                  isAdmin && (
                    <Button variant="outline" size="sm" onClick={() => setCurrentSession(s.id)} disabled={saving}>
                      Set as Current
                    </Button>
                  )
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Class Modal */}
      <Dialog
        open={classModal}
        onOpenChange={setClassModal}
        title={editingClass ? 'Edit Class' : 'Add New Class'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={saveClass} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Class Name *</label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nursery" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Code *</label>
              <Input required value={shortCode} onChange={(e) => setShortCode(e.target.value)} placeholder="NUR" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Order</label>
              <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Capacity</label>
              <Input type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Class Teacher</label>
            <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">-- Unassigned --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name} ({t.role})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setClassModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Class'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Class Roster Modal */}
      <Dialog
        open={Boolean(rosterClass)}
        onOpenChange={(o) => !o && setRosterClass(null)}
        title={rosterClass ? `${rosterClass.name} — Enrolled Students` : ''}
        maxWidthClass="max-w-lg"
      >
        {rosterClass && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rosterClass.students.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#4e5a70] dark:text-[#a8b3c7]">No students enrolled in this class.</p>
            ) : (
              rosterClass.students.map((st) => (
                <div key={st.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-[#18294a] dark:text-[#f4efe4]">{st.full_name}</p>
                    <p className="font-mono text-[11px] text-[#4e5a70] dark:text-[#a8b3c7]">{st.student_code}</p>
                  </div>
                  <Badge variant="secondary">Roll #{st.roll_number || '-'}</Badge>
                </div>
              ))
            )}
          </div>
        )}
      </Dialog>

      {/* New Session Modal */}
      <Dialog open={sessionModal} onOpenChange={setSessionModal} title="New Academic Session" maxWidthClass="max-w-md">
        <form onSubmit={createSession} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Session Name *</label>
            <Input required value={sessionName} onChange={(e) => setSessionName(e.target.value)} placeholder="2084 BS" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Start Date (BS)</label>
            <BSDatePicker value={startDate} onChange={setStartDate} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">End Date (BS)</label>
            <BSDatePicker value={endDate} onChange={setEndDate} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSessionModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Creating...' : 'Create Session'}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
