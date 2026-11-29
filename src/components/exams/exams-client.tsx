'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, BookOpen, FileSpreadsheet, Printer, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { adToBs, getTodayAD } from '@/lib/nepali-date';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import type {
  AcademicSession,
  Examination,
  SchoolClass,
  SchoolSettings,
  Subject,
} from '@/types/database';

function computeGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C+';
  if (pct >= 40) return 'C';
  return 'NG';
}

export function ExamsClient({
  classes,
  currentSession,
  initialExams,
  initialSubjects,
  settings,
  userId,
}: {
  classes: SchoolClass[];
  currentSession: AcademicSession | null;
  initialExams: (Examination & { class_name: string })[];
  initialSubjects: Subject[];
  settings: SchoolSettings | null;
  userId: string;
}) {
  const supabase = createClient();
  const [tab, setTab] = useState<'exams' | 'subjects' | 'marks'>('exams');
  const [exams, setExams] = useState(initialExams);
  const [subjects, setSubjects] = useState(initialSubjects);

  // New Exam Modal
  const [examOpen, setExamOpen] = useState(false);
  const [examName, setExamName] = useState('');
  const [examType, setExamType] = useState('First Term');
  const [examClassId, setExamClassId] = useState(classes[0]?.id || '');
  const [startDate, setStartDate] = useState(getTodayAD());
  const [endDate, setEndDate] = useState(getTodayAD());
  const [gradingSystem, setGradingSystem] = useState<'Marks' | 'Grade' | 'Both'>('Both');

  // New Subject Modal
  const [subjOpen, setSubjOpen] = useState(false);
  const [subjClassId, setSubjClassId] = useState(classes[0]?.id || '');
  const [subjName, setSubjName] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [fullMarks, setFullMarks] = useState(100);
  const [passMarks, setPassMarks] = useState(40);

  // Marks entry
  const [selectedExamId, setSelectedExamId] = useState(initialExams[0]?.id || '');
  const [examStudents, setExamStudents] = useState<{ id: string; student_code: string; full_name: string }[]>([]);
  const [marksMap, setMarksMap] = useState<Record<string, { marks: string; grade: string }>>({});
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedExam = exams.find((e) => e.id === selectedExamId);
  const examSubjects = subjects.filter((s) => s.class_id === selectedExam?.class_id);

  async function reloadExams() {
    const { data } = await supabase
      .from('examinations')
      .select('*, classes(name)')
      .order('start_date', { ascending: false });
    setExams(
      (data || []).map((e) => ({
        ...e,
        class_name: (e.classes as unknown as { name: string } | null)?.name || '',
      }))
    );
  }

  async function reloadSubjects() {
    const { data } = await supabase.from('subjects').select('*').order('sort_order');
    setSubjects((data || []) as Subject[]);
  }

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSession) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('examinations').insert({
        name: examName,
        exam_type: examType,
        class_id: examClassId,
        academic_session_id: currentSession.id,
        start_date: startDate,
        end_date: endDate,
        grading_system: gradingSystem,
        is_published: false,
      });
      if (error) throw error;
      toast.success('Examination created');
      setExamOpen(false);
      setExamName('');
      await reloadExams();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create exam');
    } finally {
      setSaving(false);
    }
  }

  async function createSubject(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.from('subjects').insert({
        class_id: subjClassId,
        name: subjName,
        code: subjCode,
        full_marks: fullMarks,
        pass_marks: passMarks,
        sort_order: subjects.filter((s) => s.class_id === subjClassId).length + 1,
      });
      if (error) throw error;
      toast.success('Subject added');
      setSubjOpen(false);
      setSubjName('');
      setSubjCode('');
      await reloadSubjects();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add subject');
    } finally {
      setSaving(false);
    }
  }

  async function loadMarksSheet(exId: string) {
    setSelectedExamId(exId);
    const ex = exams.find((e) => e.id === exId);
    if (!ex || !currentSession) return;

    const [{ data: enrData }, { data: resData }] = await Promise.all([
      supabase
        .from('enrollments')
        .select('student_id, students(id, student_code, full_name)')
        .eq('class_id', ex.class_id)
        .eq('academic_session_id', currentSession.id)
        .eq('status', 'Enrolled'),
      supabase.from('student_results').select('*').eq('examination_id', exId),
    ]);

    const stList = (enrData || []).map((e) => {
      const st = e.students as unknown as { id: string; student_code: string; full_name: string };
      return { id: st.id, student_code: st.student_code, full_name: st.full_name };
    });
    setExamStudents(stList);

    const map: Record<string, { marks: string; grade: string }> = {};
    for (const r of resData || []) {
      map[`${r.student_id}_${r.subject_id}`] = {
        marks: r.marks_obtained !== null ? String(r.marks_obtained) : '',
        grade: r.grade || '',
      };
    }
    setMarksMap(map);
  }

  async function saveAllMarks() {
    if (!selectedExam) return;
    setSaving(true);
    try {
      const rows: {
        examination_id: string;
        student_id: string;
        subject_id: string;
        marks_obtained: number | null;
        grade: string | null;
        entered_by: string;
      }[] = [];

      for (const st of examStudents) {
        for (const sub of examSubjects) {
          const cell = marksMap[`${st.id}_${sub.id}`];
          if (cell && (cell.marks !== '' || cell.grade !== '')) {
            const numMarks = cell.marks !== '' ? Number(cell.marks) : null;
            const autoGrade =
              cell.grade || (numMarks !== null ? computeGrade((numMarks / sub.full_marks) * 100) : null);
            rows.push({
              examination_id: selectedExam.id,
              student_id: st.id,
              subject_id: sub.id,
              marks_obtained: numMarks,
              grade: autoGrade,
              entered_by: userId,
            });
          }
        }
      }

      if (rows.length > 0) {
        const { error } = await supabase
          .from('student_results')
          .upsert(rows, { onConflict: 'examination_id,student_id,subject_id' });
        if (error) throw error;
      }
      toast.success('Results saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save marks');
    } finally {
      setSaving(false);
    }
  }

  const reportStudent = examStudents.find((s) => s.id === reportStudentId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Examinations &amp; Results</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage exams, subjects, marks/grades, and printable student report cards
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <Button variant={tab === 'exams' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('exams')}>
              Exams
            </Button>
            <Button variant={tab === 'subjects' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('subjects')}>
              <BookOpen className="h-4 w-4" /> Subjects
            </Button>
            <Button
              variant={tab === 'marks' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => {
                setTab('marks');
                if (selectedExamId) loadMarksSheet(selectedExamId);
              }}
            >
              <FileSpreadsheet className="h-4 w-4" /> Marks &amp; Report Cards
            </Button>
          </div>
          <Button variant="outline" onClick={() => setSubjOpen(true)}>
            <Plus className="h-4 w-4" /> Subject
          </Button>
          <Button onClick={() => setExamOpen(true)}>
            <Plus className="h-4 w-4" /> Exam
          </Button>
        </div>
      </div>

      {tab === 'exams' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {exams.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-400 md:col-span-3">
              No examinations created yet. Click &quot;+ Exam&quot; to create one.
            </Card>
          ) : (
            exams.map((ex) => (
              <Card key={ex.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge>{ex.class_name}</Badge>
                    <Badge variant="secondary">{ex.grading_system}</Badge>
                  </div>
                  <CardTitle className="mt-2">{ex.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-slate-500">
                  <p>Type: {ex.exam_type}</p>
                  <p>
                    Dates: {adToBs(ex.start_date).readable} BS — {adToBs(ex.end_date).readable} BS
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setTab('marks');
                      loadMarksSheet(ex.id);
                    }}
                  >
                    Enter Marks / View Results
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'subjects' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Subject Name</th>
                  <th className="px-4 py-3 text-right">Full Marks</th>
                  <th className="px-4 py-3 text-right">Pass Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-4 py-3">{classes.find((c) => c.id === sub.class_id)?.name || '-'}</td>
                    <td className="px-4 py-3 font-semibold">{sub.code}</td>
                    <td className="px-4 py-3 font-bold">{sub.name}</td>
                    <td className="px-4 py-3 text-right">{sub.full_marks}</td>
                    <td className="px-4 py-3 text-right">{sub.pass_marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'marks' && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <Select
              value={selectedExamId}
              onChange={(e) => loadMarksSheet(e.target.value)}
              className="max-w-sm"
            >
              <option value="">-- Select Examination --</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.class_name})
                </option>
              ))}
            </Select>
            <Button onClick={saveAllMarks} disabled={saving || !selectedExam}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save All Results'}
            </Button>
          </Card>

          {selectedExam && (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                      <th className="px-4 py-3">Student</th>
                      {examSubjects.map((sub) => (
                        <th key={sub.id} className="px-3 py-3 text-center">
                          {sub.name} ({sub.full_marks})
                        </th>
                      ))}
                      <th className="px-4 py-3 text-right">Total %</th>
                      <th className="px-4 py-3 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {examStudents.map((st) => {
                      let obtained = 0;
                      let full = 0;
                      for (const sub of examSubjects) {
                        const cell = marksMap[`${st.id}_${sub.id}`];
                        if (cell?.marks) {
                          obtained += Number(cell.marks);
                          full += sub.full_marks;
                        }
                      }
                      const pct = full > 0 ? Math.round((obtained / full) * 100) : 0;
                      return (
                        <tr key={st.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold">{st.full_name}</div>
                            <div className="text-xs text-slate-500">{st.student_code}</div>
                          </td>
                          {examSubjects.map((sub) => {
                            const key = `${st.id}_${sub.id}`;
                            const cell = marksMap[key] || { marks: '', grade: '' };
                            return (
                              <td key={sub.id} className="px-3 py-2">
                                <div className="flex gap-1">
                                  <Input
                                    type="number"
                                    max={sub.full_marks}
                                    min={0}
                                    placeholder="Marks"
                                    value={cell.marks}
                                    onChange={(e) =>
                                      setMarksMap((prev) => ({
                                        ...prev,
                                        [key]: { ...cell, marks: e.target.value },
                                      }))
                                    }
                                    className="h-8 w-20 text-center text-xs"
                                  />
                                  <Input
                                    placeholder="Gr"
                                    value={cell.grade}
                                    onChange={(e) =>
                                      setMarksMap((prev) => ({
                                        ...prev,
                                        [key]: { ...cell, grade: e.target.value },
                                      }))
                                    }
                                    className="h-8 w-14 text-center text-xs"
                                  />
                                </div>
                              </td>
                            );
                          })}
                          <td className="px-4 py-3 text-right font-bold">
                            {pct}% ({computeGrade(pct)})
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="outline" size="sm" onClick={() => setReportStudentId(st.id)}>
                              <Printer className="h-3.5 w-3.5" /> Card
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* New Exam Modal */}
      <Dialog open={examOpen} onOpenChange={setExamOpen} title="Create Examination" maxWidthClass="max-w-md">
        <form onSubmit={createExam} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Exam Name *</label>
            <Input required value={examName} onChange={(e) => setExamName(e.target.value)} placeholder="First Terminal Examination" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Class</label>
              <Select value={examClassId} onChange={(e) => setExamClassId(e.target.value)}>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Grading System</label>
              <Select value={gradingSystem} onChange={(e) => setGradingSystem(e.target.value as typeof gradingSystem)}>
                <option value="Both">Marks &amp; Grade</option>
                <option value="Marks">Numerical Marks</option>
                <option value="Grade">Grade Only</option>
              </Select>
            </div>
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
            <Button type="button" variant="outline" onClick={() => setExamOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>Create Exam</Button>
          </div>
        </form>
      </Dialog>

      {/* New Subject Modal */}
      <Dialog open={subjOpen} onOpenChange={setSubjOpen} title="Add Subject" maxWidthClass="max-w-md">
        <form onSubmit={createSubject} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Class</label>
            <Select value={subjClassId} onChange={(e) => setSubjClassId(e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Subject Name *</label>
              <Input required value={subjName} onChange={(e) => setSubjName(e.target.value)} placeholder="English" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Code *</label>
              <Input required value={subjCode} onChange={(e) => setSubjCode(e.target.value)} placeholder="ENG-01" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Full Marks</label>
              <Input type="number" value={fullMarks} onChange={(e) => setFullMarks(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Pass Marks</label>
              <Input type="number" value={passMarks} onChange={(e) => setPassMarks(Number(e.target.value))} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSubjOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>Add Subject</Button>
          </div>
        </form>
      </Dialog>

      {/* Printable Report Card */}
      <Dialog
        open={Boolean(reportStudent)}
        onOpenChange={(o) => !o && setReportStudentId(null)}
        title="Student Report Card"
        maxWidthClass="max-w-2xl"
      >
        {reportStudent && selectedExam && (
          <div>
            <div className="no-print mb-4 flex justify-end">
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Report Card
              </Button>
            </div>
            <div id="printable-document" className="space-y-5 rounded-xl border border-slate-200 p-6 text-slate-900">
              <div className="border-b-2 border-slate-800 pb-4 text-center">
                <h2 className="text-xl font-extrabold">{settings?.school_name || 'Montessori School'}</h2>
                <p className="text-xs text-slate-500">{settings?.address} • {settings?.phone}</p>
                <p className="mt-2 text-sm font-bold uppercase tracking-wider text-indigo-700">
                  {settings?.report_card_header || 'Progress Report Card'} — {selectedExam.name}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-slate-500">Student:</span> <strong>{reportStudent.full_name}</strong></div>
                <div className="text-right"><span className="text-slate-500">ID:</span> <strong>{reportStudent.student_code}</strong></div>
                <div><span className="text-slate-500">Class:</span> <strong>{selectedExam.class_name}</strong></div>
                <div className="text-right"><span className="text-slate-500">Date (BS):</span> <strong>{adToBs(selectedExam.start_date).readable} BS</strong></div>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-left text-xs font-bold uppercase">
                    <th className="py-2 pl-2">Subject</th>
                    <th className="py-2 text-right">Full Marks</th>
                    <th className="py-2 text-right">Pass Marks</th>
                    <th className="py-2 text-right">Obtained</th>
                    <th className="py-2 pr-2 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {examSubjects.map((sub) => {
                    const cell = marksMap[`${reportStudent.id}_${sub.id}`];
                    const m = cell?.marks ? Number(cell.marks) : 0;
                    const gr = cell?.grade || (cell?.marks ? computeGrade((m / sub.full_marks) * 100) : '-');
                    return (
                      <tr key={sub.id}>
                        <td className="py-2 pl-2 font-medium">{sub.name}</td>
                        <td className="py-2 text-right">{sub.full_marks}</td>
                        <td className="py-2 text-right">{sub.pass_marks}</td>
                        <td className="py-2 text-right font-bold">{cell?.marks || '-'}</td>
                        <td className="py-2 pr-2 text-right font-bold">{gr}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-xs italic text-slate-500">
                {settings?.report_card_footer || 'Congratulations and best wishes for continued growth.'}
              </p>
              <div className="mt-8 flex justify-between pt-6 text-xs text-slate-500">
                <div className="w-36 border-t border-slate-400 pt-1 text-center">Class Teacher</div>
                <div className="w-36 border-t border-slate-400 pt-1 text-center">
                  {settings?.principal_name || 'Principal'}
                </div>
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
