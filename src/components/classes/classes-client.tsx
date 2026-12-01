'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Plus,
  Edit2,
  Users,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
  Archive,
  ArchiveRestore,
  GraduationCap,
  Wallet,
  BookOpenCheck,
  User,
  ArrowRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { classFormSchema } from '@/lib/validations';
import { adToBs } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import { ContextMenu, useContextMenu, type ContextMenuItem } from '@/components/ui/context-menu';
import type { AcademicSession, SchoolClass, UserProfile, UserRole } from '@/types/database';

interface ClassWithCount extends SchoolClass {
  enrolled_count: number;
  students: { id: string; student_code: string; full_name: string; roll_number: number | null }[];
}

export interface SessionEnrollmentItem {
  class_id: string;
  academic_session_id: string;
  roll_number: number | null;
  student_id: string;
  student_code: string;
  full_name: string;
}

export function ClassesClient({
  initialClasses,
  initialSessions,
  initialEnrollments = [],
  teachers,
  userRole,
}: {
  initialClasses: ClassWithCount[];
  initialSessions: AcademicSession[];
  initialEnrollments?: SessionEnrollmentItem[];
  teachers: UserProfile[];
  userRole: UserRole;
}) {
  const router = useRouter();
  const supabase = createClient();
  const isAdmin = ['Administrator', 'Principal'].includes(userRole);
  const canAccessFees = ['Administrator', 'Principal', 'Accountant', 'Receptionist'].includes(userRole);

  const [classes, setClasses] = useState<ClassWithCount[]>(initialClasses);
  const [sessions, setSessions] = useState<AcademicSession[]>(initialSessions);
  const [enrollments, setEnrollments] = useState<SessionEnrollmentItem[]>(initialEnrollments);

  // Class CRUD modal
  const [classModal, setClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassWithCount | null>(null);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [capacity, setCapacity] = useState(30);
  const [teacherId, setTeacherId] = useState('');
  const [description, setDescription] = useState('');

  // Roster modal
  const [rosterClass, setRosterClass] = useState<ClassWithCount | null>(null);

  // Session Create/Edit modal + Archive toggle
  const [sessionModal, setSessionModal] = useState(false);
  const [editingSession, setEditingSession] = useState<AcademicSession | null>(null);
  const [sessionName, setSessionName] = useState('2084 BS');
  const [startDate, setStartDate] = useState('2027-04-14');
  const [endDate, setEndDate] = useState('2028-04-12');
  const [showArchivedSessions, setShowArchivedSessions] = useState(false);

  // Bulk Promotion Wizard state
  const [promoteModal, setPromoteModal] = useState(false);
  const [promoteStep, setPromoteStep] = useState<1 | 2>(1);
  const [srcSessionId, setSrcSessionId] = useState('');
  const [srcClassId, setSrcClassId] = useState('');
  const [tgtSessionId, setTgtSessionId] = useState('');
  const [tgtClassId, setTgtClassId] = useState('');
  const [promoteGraduate, setPromoteGraduate] = useState(false);
  const [autoRollNumbers, setAutoRollNumbers] = useState(true);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);

  // Context menus
  const classCardMenu = useContextMenu<ClassWithCount>();
  const rosterStudentMenu = useContextMenu<{ id: string; student_code: string; full_name: string; roll_number: number | null }>();

  async function reloadData() {
    const [{ data: clsData }, { data: sesData }, { data: enrData }] = await Promise.all([
      supabase.from('classes').select('*, class_teacher:users(id, full_name)').order('sort_order'),
      supabase.from('academic_sessions').select('*').order('start_date', { ascending: false }),
      supabase
        .from('enrollments')
        .select('class_id, academic_session_id, roll_number, status, students(id, student_code, full_name)')
        .eq('status', 'Enrolled'),
    ]);

    const nextSessions = (sesData || []) as AcademicSession[];
    const currentSesId = nextSessions.find((s) => s.is_current)?.id || nextSessions[0]?.id || null;

    const flatEnrollments: SessionEnrollmentItem[] = (enrData || [])
      .map((e) => {
        const st = (Array.isArray(e.students) ? e.students[0] : e.students) as {
          id: string;
          student_code: string;
          full_name: string;
        } | null;
        return {
          class_id: e.class_id,
          academic_session_id: e.academic_session_id,
          roll_number: e.roll_number,
          student_id: st?.id || '',
          student_code: st?.student_code || '',
          full_name: st?.full_name || '',
        };
      })
      .filter((e) => e.student_id)
      .sort(
        (a, b) =>
          (a.roll_number ?? 999999) - (b.roll_number ?? 999999) ||
          a.full_name.localeCompare(b.full_name)
      );

    const mapped: ClassWithCount[] = (clsData || []).map((c) => {
      const enrs = flatEnrollments.filter(
        (e) => e.class_id === c.id && (!currentSesId || e.academic_session_id === currentSesId)
      );
      const sortedStudents = enrs.map((e) => ({
        id: e.student_id,
        student_code: e.student_code,
        full_name: e.full_name,
        roll_number: e.roll_number,
      }));
      return {
        ...c,
        short_code: (c.short_code || '').trim(),
        enrolled_count: sortedStudents.length,
        students: sortedStudents,
      };
    });

    setClasses(mapped);
    setSessions(nextSessions);
    setEnrollments(flatEnrollments);
    if (rosterClass) {
      setRosterClass(mapped.find((m) => m.id === rosterClass.id) || null);
    }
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

    const normalizedCode = parsed.data.short_code.trim().toUpperCase();
    const duplicateCode = classes.some(
      (c) => c.id !== editingClass?.id && c.short_code.trim().toUpperCase() === normalizedCode
    );
    if (duplicateCode) {
      toast.error(`Class code "${normalizedCode}" is already used by another class.`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: parsed.data.name,
        short_code: parsed.data.short_code.trim(),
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

  function openNewSessionModal() {
    setEditingSession(null);
    setSessionName('2085 BS');
    setStartDate('2028-04-13');
    setEndDate('2029-04-13');
    setSessionModal(true);
  }

  function openEditSessionModal(s: AcademicSession) {
    setEditingSession(s);
    setSessionName(s.name);
    setStartDate(s.start_date);
    setEndDate(s.end_date);
    setSessionModal(true);
  }

  async function saveSession(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionName.trim()) {
      toast.error('Session name is required');
      return;
    }
    if (endDate < startDate) {
      toast.error('End date must be on or after start date');
      return;
    }

    setSaving(true);
    try {
      if (editingSession) {
        const { error } = await supabase
          .from('academic_sessions')
          .update({
            name: sessionName.trim(),
            start_date: startDate,
            end_date: endDate,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingSession.id);
        if (error) throw error;
        toast.success('Academic session updated');
      } else {
        const { error } = await supabase.from('academic_sessions').insert({
          name: sessionName.trim(),
          start_date: startDate,
          end_date: endDate,
          is_current: false,
          is_archived: false,
        });
        if (error) throw error;
        toast.success('Academic session created');
      }
      setSessionModal(false);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save session');
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchiveSession(s: AcademicSession) {
    if (s.is_current && !s.is_archived) {
      toast.error('Cannot archive the current active session. Switch current session first.');
      return;
    }
    setSaving(true);
    try {
      const nextArchived = !Boolean(s.is_archived);
      const { error } = await supabase
        .from('academic_sessions')
        .update({ is_archived: nextArchived, updated_at: new Date().toISOString() })
        .eq('id', s.id);
      if (error) throw error;
      toast.success(
        nextArchived
          ? `Session "${s.name}" archived (historical records preserved).`
          : `Session "${s.name}" restored.`
      );
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update session status');
    } finally {
      setSaving(false);
    }
  }

  async function setCurrentSession(id: string) {
    setSaving(true);
    try {
      await supabase.from('academic_sessions').update({ is_current: false }).neq('id', id);
      const { error } = await supabase
        .from('academic_sessions')
        .update({ is_current: true, is_archived: false })
        .eq('id', id);
      if (error) throw error;
      await supabase
        .from('school_settings')
        .update({ current_session_id: id })
        .neq('id', '00000000-0000-0000-0000-000000000000');
      toast.success('Current academic session updated');
      await reloadData();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update session');
    } finally {
      setSaving(false);
    }
  }

  // Promotion helpers
  const sortedClassesAsc = useMemo(
    () => classes.slice().sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [classes]
  );
  const nonArchivedSessions = useMemo(
    () => sessions.filter((s) => !s.is_archived),
    [sessions]
  );

  function suggestTargetForClass(classId: string) {
    const idx = sortedClassesAsc.findIndex((c) => c.id === classId);
    if (idx >= 0 && idx < sortedClassesAsc.length - 1) {
      setPromoteGraduate(false);
      setTgtClassId(sortedClassesAsc[idx + 1].id);
    } else {
      setPromoteGraduate(true);
      setTgtClassId('');
    }
  }

  function openPromoteWizard(presetClass?: ClassWithCount) {
    const currSes = sessions.find((s) => s.is_current) || nonArchivedSessions[0] || sessions[0];
    const sourceSesId = currSes?.id || '';
    const nextFutureSession =
      nonArchivedSessions
        .slice()
        .sort((a, b) => a.start_date.localeCompare(b.start_date))
        .find((s) => s.id !== sourceSesId && (!currSes || s.start_date >= currSes.start_date))?.id ||
      nonArchivedSessions.find((s) => s.id !== sourceSesId)?.id ||
      sourceSesId;

    const initialClass = presetClass || sortedClassesAsc[0];
    const sourceClassId = initialClass?.id || '';

    setSrcSessionId(sourceSesId);
    setSrcClassId(sourceClassId);
    setTgtSessionId(nextFutureSession);
    suggestTargetForClass(sourceClassId);
    setAutoRollNumbers(true);

    const matchingStudents = enrollments
      .filter((e) => e.academic_session_id === sourceSesId && e.class_id === sourceClassId)
      .map((e) => e.student_id);
    setSelectedStudentIds(matchingStudents);
    setPromoteStep(1);
    setPromoteModal(true);
  }

  const promoteRoster = useMemo(
    () =>
      enrollments.filter(
        (e) => e.academic_session_id === srcSessionId && e.class_id === srcClassId
      ),
    [enrollments, srcSessionId, srcClassId]
  );

  function handleSourceSelectionChange(nextSesId: string, nextClassId: string) {
    setSrcSessionId(nextSesId);
    setSrcClassId(nextClassId);
    const matchingIds = enrollments
      .filter((e) => e.academic_session_id === nextSesId && e.class_id === nextClassId)
      .map((e) => e.student_id);
    setSelectedStudentIds(matchingIds);
    suggestTargetForClass(nextClassId);
  }

  async function executeBulkPromotion() {
    if (selectedStudentIds.length === 0) {
      toast.error('Select at least one student to promote.');
      return;
    }
    if (!promoteGraduate && (!tgtSessionId || !tgtClassId)) {
      toast.error('Select a target session and target class.');
      return;
    }
    if (!promoteGraduate && tgtSessionId === srcSessionId && tgtClassId === srcClassId) {
      toast.error('Target session and class must differ from the source.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.rpc('promote_class_students', {
        p_source_session_id: srcSessionId,
        p_source_class_id: srcClassId,
        p_target_session_id: promoteGraduate ? null : tgtSessionId,
        p_target_class_id: promoteGraduate ? null : tgtClassId,
        p_student_ids: selectedStudentIds,
        p_graduate: promoteGraduate,
        p_auto_roll_numbers: autoRollNumbers,
      });
      if (error) throw new Error(error.message || 'Promotion failed');

      toast.success(
        promoteGraduate
          ? `${selectedStudentIds.length} student(s) marked as Graduated / Alumni.`
          : `${selectedStudentIds.length} student(s) promoted successfully!`
      );
      setPromoteModal(false);
      await reloadData();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to promote students');
    } finally {
      setSaving(false);
    }
  }

  const visibleSessions = useMemo(
    () => (showArchivedSessions ? sessions : sessions.filter((s) => !s.is_archived)),
    [sessions, showArchivedSessions]
  );
  const archivedCount = sessions.filter((s) => s.is_archived).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#123778] text-white dark:bg-[#4F8CFF] dark:text-[#0F172A]">
            <Users className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Classes &amp; Academic Sessions
          </h1>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => openPromoteWizard()}>
              <GraduationCap className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
              Promote Students
            </Button>
            <Button variant="outline" onClick={openNewSessionModal}>
              <Calendar className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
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
            <Card
              key={c.id}
              onContextMenu={(e) => classCardMenu.openMenu(e, c)}
              className="transition hover:shadow-md"
            >
              <CardHeader className="flex-row items-start justify-between space-y-0 pb-3">
                <div>
                  <Badge>{c.short_code}</Badge>
                  <CardTitle className="mt-2 text-lg text-[var(--text-primary)]">{c.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Teacher: {c.class_teacher?.full_name || 'Unassigned'}
                  </p>
                </div>
                {isAdmin && (
                  <Button variant="ghost" size="icon" onClick={() => openEditClass(c)} title="Edit Class">
                    <Edit2 className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {c.enrolled_count}{' '}
                    <span className="font-normal text-[var(--text-secondary)]">/ {c.capacity} seats</span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[#2459C5] dark:text-[#4F8CFF]">
                    {pct}% full
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[#2459C5] dark:bg-[#4F8CFF]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="soft" size="sm" className="flex-1" onClick={() => setRosterClass(c)}>
                    <Users className="h-4 w-4" />
                    View Students ({c.enrolled_count})
                  </Button>
                  {isAdmin && c.enrolled_count > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openPromoteWizard(c)}
                      title={`Promote ${c.name} students`}
                    >
                      <GraduationCap className="h-4 w-4 text-[#2459C5] dark:text-[#4F8CFF]" />
                      Promote
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Academic Sessions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Academic Sessions</CardTitle>
          {archivedCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowArchivedSessions((v) => !v)}
            >
              {showArchivedSessions
                ? 'Hide Archived'
                : `Show Archived (${archivedCount})`}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleSessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold">{s.name}</p>
                    {s.is_archived && <Badge variant="secondary">Archived</Badge>}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {adToBs(s.start_date).readable} BS — {adToBs(s.end_date).readable} BS
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditSessionModal(s)}
                      disabled={saving}
                      title="Edit Session"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  )}
                  {isAdmin && !s.is_current && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleArchiveSession(s)}
                      disabled={saving}
                      title={s.is_archived ? 'Restore archived session' : 'Archive inactive session'}
                    >
                      {s.is_archived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </>
                      )}
                    </Button>
                  )}
                  {s.is_current ? (
                    <Badge variant="success">
                      <CheckCircle2 className="mr-1 h-3 w-3" /> Current Session
                    </Badge>
                  ) : (
                    isAdmin &&
                    !s.is_archived && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentSession(s.id)}
                        disabled={saving}
                      >
                        Set as Current
                      </Button>
                    )
                  )}
                </div>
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
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nursery"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Code *</label>
              <Input
                required
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="NUR"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Order</label>
              <Input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Capacity</label>
              <Input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
              />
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
            <Button type="button" variant="outline" onClick={() => setClassModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Class'}
            </Button>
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
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                No students enrolled in this class for the current session.
              </p>
            ) : (
              rosterClass.students.map((st) => (
                <Link
                  key={st.id}
                  href={`/students?studentId=${st.id}`}
                  onContextMenu={(e) => rosterStudentMenu.openMenu(e, st)}
                  className="flex items-center justify-between rounded-lg px-2 py-2.5 text-sm transition hover:bg-[var(--surface-hover)]"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{st.full_name}</p>
                    <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {st.student_code}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Roll #{st.roll_number || '-'}</Badge>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </Dialog>

      {/* Create / Edit Academic Session Modal */}
      <Dialog
        open={sessionModal}
        onOpenChange={setSessionModal}
        title={editingSession ? `Edit Session — ${editingSession.name}` : 'New Academic Session'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={saveSession} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Session Name *</label>
            <Input
              required
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="2084 BS"
            />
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
            <Button type="button" variant="outline" onClick={() => setSessionModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingSession ? 'Save Session' : 'Create Session'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Year-End Bulk Class Promotion Modal */}
      <Dialog
        open={promoteModal}
        onOpenChange={(o) => !saving && setPromoteModal(o)}
        title="Year-End Bulk Class Promotion"
        description="Promote students across academic sessions while preserving historical session enrollments and student-centric fee ledgers."
        maxWidthClass="max-w-2xl"
      >
        {promoteStep === 1 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">Source Session</label>
                <Select
                  value={srcSessionId}
                  onChange={(e) => handleSourceSelectionChange(e.target.value, srcClassId)}
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.is_current ? ' (Current)' : ''}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Source Class</label>
                <Select
                  value={srcClassId}
                  onChange={(e) => handleSourceSelectionChange(srcSessionId, e.target.value)}
                >
                  {sortedClassesAsc.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.short_code})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Target Destination
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={promoteGraduate}
                    onChange={(e) => setPromoteGraduate(e.target.checked)}
                    className="h-4 w-4 accent-[#2459C5]"
                  />
                  Mark as Graduated / Alumni (School Completion)
                </label>
              </div>

              {!promoteGraduate && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Target Session</label>
                    <Select
                      value={tgtSessionId}
                      onChange={(e) => setTgtSessionId(e.target.value)}
                    >
                      {nonArchivedSessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                          {s.is_current ? ' (Current)' : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Target Class</label>
                    <Select
                      value={tgtClassId}
                      onChange={(e) => setTgtClassId(e.target.value)}
                    >
                      {sortedClassesAsc.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.short_code})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              )}

              {!promoteGraduate && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={autoRollNumbers}
                    onChange={(e) => setAutoRollNumbers(e.target.checked)}
                    className="h-4 w-4 accent-[#2459C5]"
                  />
                  Auto-assign sequential roll numbers in target class (preserving current order)
                </label>
              )}
            </div>

            {/* Enrolled Roster Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Students to {promoteGraduate ? 'Graduate' : 'Promote'} (
                  {selectedStudentIds.length} / {promoteRoster.length})
                </span>
                {promoteRoster.length > 0 && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds(promoteRoster.map((r) => r.student_id))}
                      className="text-[11px] font-semibold text-[#2459C5] hover:underline dark:text-[#4F8CFF] cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds([])}
                      className="text-[11px] font-semibold text-[var(--text-secondary)] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--border)] divide-y divide-[var(--border)]">
                {promoteRoster.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
                    No active enrolled students found in this source session &amp; class.
                  </p>
                ) : (
                  promoteRoster.map((st) => {
                    const checked = selectedStudentIds.includes(st.student_id);
                    return (
                      <label
                        key={st.student_id}
                        className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs hover:bg-[var(--surface-hover)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedStudentIds((prev) =>
                                e.target.checked
                                  ? [...prev, st.student_id]
                                  : prev.filter((id) => id !== st.student_id)
                              )
                            }
                            className="h-4 w-4 accent-[#2459C5]"
                          />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {st.full_name}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {st.student_code}
                          </span>
                        </span>
                        <Badge variant="secondary">Roll #{st.roll_number || '—'}</Badge>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
              <Button type="button" variant="outline" onClick={() => setPromoteModal(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={selectedStudentIds.length === 0}
                onClick={() => setPromoteStep(2)}
              >
                Preview Summary
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-xs space-y-2">
              <p className="font-bold text-sm text-[var(--text-primary)]">
                Promotion Preview Summary
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[var(--text-secondary)]">From:</span>{' '}
                  <strong>
                    {classes.find((c) => c.id === srcClassId)?.name} (
                    {sessions.find((s) => s.id === srcSessionId)?.name})
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">To:</span>{' '}
                  <strong>
                    {promoteGraduate
                      ? 'Graduated / Alumni'
                      : `${classes.find((c) => c.id === tgtClassId)?.name} (${
                          sessions.find((s) => s.id === tgtSessionId)?.name
                        })`}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">Selected:</span>{' '}
                  <strong className="text-emerald-600 dark:text-[#4ADE80]">
                    {selectedStudentIds.length}{' '}
                    {selectedStudentIds.length === 1 ? 'student' : 'students'}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">Retained / Excluded:</span>{' '}
                  <strong>{Math.max(0, promoteRoster.length - selectedStudentIds.length)}</strong>
                </div>
              </div>
              <p className="pt-1 text-[11px] text-[var(--text-secondary)]">
                Student IDs, past session enrollment history, and existing fee invoices/payment
                ledgers remain intact and untouched.
              </p>
            </div>

            <div className="flex justify-between gap-2 border-t border-[var(--border)] pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPromoteStep(1)}
                disabled={saving}
              >
                Back to Selection
              </Button>
              <Button type="button" onClick={executeBulkPromotion} disabled={saving}>
                {saving
                  ? 'Processing...'
                  : promoteGraduate
                  ? `Confirm Graduation (${selectedStudentIds.length})`
                  : `Confirm Promotion (${selectedStudentIds.length})`}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Contextual Right-Click Menu for Class Cards */}
      <ContextMenu
        open={Boolean(classCardMenu.menuState)}
        x={classCardMenu.menuState?.x || 0}
        y={classCardMenu.menuState?.y || 0}
        onClose={classCardMenu.closeMenu}
        items={
          classCardMenu.menuState
            ? (() => {
                const c = classCardMenu.menuState.data;
                const items: ContextMenuItem[] = [
                  {
                    id: 'view-students',
                    label: `View Students (${c.enrolled_count})`,
                    icon: Users,
                    onSelect: () => setRosterClass(c),
                  },
                ];
                if (isAdmin) {
                  items.push(
                    {
                      id: 'promote-class',
                      label: 'Promote Class',
                      icon: GraduationCap,
                      onSelect: () => openPromoteWizard(c),
                    },
                    {
                      id: 'edit-class',
                      label: 'Edit Class',
                      icon: Edit2,
                      onSelect: () => openEditClass(c),
                    }
                  );
                }
                if (canAccessFees) {
                  items.push({
                    id: 'edit-fee-structure',
                    label: 'Edit Fee Structure',
                    icon: Wallet,
                    dividerBefore: true,
                    onSelect: () => router.push('/fees?tab=structures'),
                  });
                }
                return items;
              })()
            : []
        }
      />

      {/* Contextual Right-Click Menu for Roster Student Rows */}
      <ContextMenu
        open={Boolean(rosterStudentMenu.menuState)}
        x={rosterStudentMenu.menuState?.x || 0}
        y={rosterStudentMenu.menuState?.y || 0}
        onClose={rosterStudentMenu.closeMenu}
        items={
          rosterStudentMenu.menuState
            ? (() => {
                const st = rosterStudentMenu.menuState.data;
                const items: ContextMenuItem[] = [
                  {
                    id: 'open-profile',
                    label: 'Open Profile',
                    icon: User,
                    onSelect: () => {
                      setRosterClass(null);
                      router.push(`/students?studentId=${st.id}`);
                    },
                  },
                ];
                if (canAccessFees) {
                  items.push({
                    id: 'open-ledger',
                    label: 'Open Fee Ledger',
                    icon: BookOpenCheck,
                    onSelect: () => {
                      setRosterClass(null);
                      router.push(`/fees?tab=ledger&studentId=${st.id}`);
                    },
                  });
                }
                return items;
              })()
            : []
        }
      />
    </div>
  );
}
