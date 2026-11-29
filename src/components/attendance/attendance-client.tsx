'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCheck, Save, BarChart2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { adToBs, BS_MONTHS, getTodayAD, getTodayBS } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Select, Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import type { AcademicSession, AttendanceStatus, SchoolClass } from '@/types/database';

interface EnrolledStudent {
  student_id: string;
  student_code: string;
  full_name: string;
  roll_number: number | null;
}

export function AttendanceClient({
  classes,
  currentSession,
  userId,
}: {
  classes: SchoolClass[];
  currentSession: AcademicSession | null;
  userId: string;
}) {
  const supabase = createClient();
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily');
  const [classId, setClassId] = useState(classes[0]?.id || '');
  const [dateAd, setDateAd] = useState(getTodayAD());
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [records, setRecords] = useState<Record<string, { status: AttendanceStatus; remarks: string }>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Monthly report state
  const todayBs = getTodayBS();
  const [bsYear, setBsYear] = useState(todayBs.year);
  const [bsMonth, setBsMonth] = useState(todayBs.month);
  const [monthlyStats, setMonthlyStats] = useState<
    { student_code: string; full_name: string; present: number; absent: number; late: number; leave: number; total: number; pct: number }[]
  >([]);

  useEffect(() => {
    if (classId && currentSession) {
      loadDaily();
    }
  }, [classId, dateAd]);

  useEffect(() => {
    if (tab === 'monthly' && classId) {
      loadMonthly();
    }
  }, [tab, classId, bsYear, bsMonth]);

  async function loadDaily() {
    if (!currentSession) return;
    setLoading(true);
    try {
      const [{ data: enrData }, { data: attData }] = await Promise.all([
        supabase
          .from('enrollments')
          .select('student_id, roll_number, students(id, student_code, full_name)')
          .eq('class_id', classId)
          .eq('academic_session_id', currentSession.id)
          .eq('status', 'Enrolled')
          .order('roll_number', { ascending: true }),
        supabase
          .from('attendance')
          .select('*')
          .eq('class_id', classId)
          .eq('attendance_date', dateAd),
      ]);

      const list: EnrolledStudent[] = (enrData || []).map((e) => {
        const st = e.students as unknown as { id: string; student_code: string; full_name: string };
        return {
          student_id: e.student_id,
          student_code: st?.student_code || '',
          full_name: st?.full_name || '',
          roll_number: e.roll_number,
        };
      });
      setStudents(list);

      const map: Record<string, { status: AttendanceStatus; remarks: string }> = {};
      for (const st of list) {
        const existing = (attData || []).find((a) => a.student_id === st.student_id);
        map[st.student_id] = {
          status: (existing?.status as AttendanceStatus) || 'Present',
          remarks: existing?.remarks || '',
        };
      }
      setRecords(map);
    } finally {
      setLoading(false);
    }
  }

  async function loadMonthly() {
    if (!currentSession) return;
    const [{ data: enrData }, { data: attData }] = await Promise.all([
      supabase
        .from('enrollments')
        .select('student_id, students(student_code, full_name)')
        .eq('class_id', classId)
        .eq('academic_session_id', currentSession.id)
        .eq('status', 'Enrolled'),
      supabase.from('attendance').select('*').eq('class_id', classId),
    ]);

    const monthAtt = (attData || []).filter((a) => {
      const bs = adToBs(a.attendance_date);
      return bs.year === bsYear && bs.month === bsMonth;
    });

    const rows = (enrData || []).map((e) => {
      const st = e.students as unknown as { student_code: string; full_name: string };
      const stAtt = monthAtt.filter((a) => a.student_id === e.student_id);
      const present = stAtt.filter((a) => a.status === 'Present').length;
      const absent = stAtt.filter((a) => a.status === 'Absent').length;
      const late = stAtt.filter((a) => a.status === 'Late').length;
      const leave = stAtt.filter((a) => a.status === 'Leave').length;
      const total = stAtt.length;
      const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
      return {
        student_code: st?.student_code || '',
        full_name: st?.full_name || '',
        present,
        absent,
        late,
        leave,
        total,
        pct,
      };
    });
    setMonthlyStats(rows);
  }

  function markAllPresent() {
    const next = { ...records };
    for (const s of students) {
      next[s.student_id] = { status: 'Present', remarks: next[s.student_id]?.remarks || '' };
    }
    setRecords(next);
  }

  async function saveAttendance() {
    if (!currentSession || students.length === 0) return;
    setSaving(true);
    try {
      const payload = students.map((s) => ({
        student_id: s.student_id,
        class_id: classId,
        academic_session_id: currentSession.id,
        attendance_date: dateAd,
        status: records[s.student_id]?.status || 'Present',
        remarks: records[s.student_id]?.remarks || null,
        marked_by: userId,
      }));

      const { error } = await supabase
        .from('attendance')
        .upsert(payload, { onConflict: 'student_id,attendance_date' });

      if (error) throw error;
      toast.success(`Attendance saved for ${adToBs(dateAd).readable} BS`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Attendance Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Daily Bikram Sambat attendance marking &amp; monthly class percentage reports
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <Button variant={tab === 'daily' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('daily')}>
            Daily Attendance
          </Button>
          <Button variant={tab === 'monthly' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('monthly')}>
            <BarChart2 className="h-4 w-4" />
            Monthly Report
          </Button>
        </div>
      </div>

      {tab === 'daily' ? (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Select Class</label>
                <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Attendance Date (Bikram Sambat)</label>
                <BSDatePicker value={dateAd} onChange={setDateAd} />
              </div>
              <div className="flex items-end justify-end gap-2">
                <Button variant="outline" onClick={markAllPresent} disabled={students.length === 0}>
                  <CheckCheck className="h-4 w-4" />
                  Mark All Present
                </Button>
                <Button onClick={saveAttendance} disabled={saving || students.length === 0}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Attendance'}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    <th className="px-4 py-3">Roll</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading students...</td></tr>
                  ) : students.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No students enrolled in this class.</td></tr>
                  ) : (
                    students.map((s) => {
                      const st = records[s.student_id]?.status || 'Present';
                      return (
                        <tr key={s.student_id}>
                          <td className="px-4 py-3 font-semibold">{s.roll_number || '-'}</td>
                          <td className="px-4 py-3">
                            <div className="font-bold">{s.full_name}</div>
                            <div className="text-xs text-slate-500">{s.student_code}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(['Present', 'Absent', 'Late', 'Leave'] as AttendanceStatus[]).map((statusOpt) => (
                                <button
                                  key={statusOpt}
                                  type="button"
                                  onClick={() =>
                                    setRecords((prev) => ({
                                      ...prev,
                                      [s.student_id]: { ...prev[s.student_id], status: statusOpt },
                                    }))
                                  }
                                  className={`rounded-lg px-3 py-1 text-xs font-bold transition cursor-pointer ${
                                    st === statusOpt
                                      ? statusOpt === 'Present'
                                        ? 'bg-emerald-600 text-white'
                                        : statusOpt === 'Absent'
                                        ? 'bg-rose-600 text-white'
                                        : statusOpt === 'Late'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {statusOpt}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Input
                              value={records[s.student_id]?.remarks || ''}
                              onChange={(e) =>
                                setRecords((prev) => ({
                                  ...prev,
                                  [s.student_id]: { ...prev[s.student_id], remarks: e.target.value },
                                }))
                              }
                              placeholder="Optional note"
                              className="h-8 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle>Monthly Attendance Summary</CardTitle>
            <div className="flex gap-2">
              <Select value={classId} onChange={(e) => setClassId(e.target.value)} className="w-44">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select value={bsYear} onChange={(e) => setBsYear(Number(e.target.value))} className="w-28">
                {[2081, 2082, 2083, 2084, 2085].map((y) => <option key={y} value={y}>{y} BS</option>)}
              </Select>
              <Select value={bsMonth} onChange={(e) => setBsMonth(Number(e.target.value))} className="w-36">
                {BS_MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500 dark:border-slate-800">
                  <th className="py-2.5">Student</th>
                  <th className="py-2.5 text-center">Present</th>
                  <th className="py-2.5 text-center">Absent</th>
                  <th className="py-2.5 text-center">Late</th>
                  <th className="py-2.5 text-center">Leave</th>
                  <th className="py-2.5 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {monthlyStats.map((m) => (
                  <tr key={m.student_code}>
                    <td className="py-2.5">
                      <span className="font-bold">{m.full_name}</span>{' '}
                      <span className="text-xs text-slate-500">({m.student_code})</span>
                    </td>
                    <td className="py-2.5 text-center font-semibold text-emerald-600">{m.present}</td>
                    <td className="py-2.5 text-center font-semibold text-rose-600">{m.absent}</td>
                    <td className="py-2.5 text-center font-semibold text-amber-600">{m.late}</td>
                    <td className="py-2.5 text-center font-semibold text-indigo-600">{m.leave}</td>
                    <td className="py-2.5 text-right">
                      <Badge variant={m.pct >= 75 ? 'success' : 'warning'}>{m.pct}%</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
