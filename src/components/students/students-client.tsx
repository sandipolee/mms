'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Search,
  UserPlus,
  Edit2,
  Eye,
  Download,
  Printer,
  ArrowUpRight,
  UserX,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Upload,
  BookOpenCheck,
  Award,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { studentFormSchema, type StudentFormValues } from '@/lib/validations';
import { adToBs, getTodayAD, getTodayBS } from '@/lib/nepali-date';
import { exportToCsv } from '@/lib/utils';
import { exportStudentsToExcel } from '@/lib/excel-students';
import { StudentExcelImportDialog } from './student-excel-import-dialog';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type { AcademicSession, DiscountType, SchoolClass, UserRole } from '@/types/database';

const STUDENT_TABLE_COLUMNS: ColumnDef[] = [
  { key: 'student_code', label: 'Student ID', defaultVisible: false },
  { key: 'student', label: 'Student Name', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'scholarship', label: 'Scholarship / Discount', defaultVisible: true },
  { key: 'guardian', label: 'Guardian & Contact', defaultVisible: true },
  { key: 'dob', label: 'DOB (BS)', defaultVisible: false },
  { key: 'address', label: 'Address', defaultVisible: false },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

export interface EnrichedStudent {
  id: string;
  student_code: string;
  full_name: string;
  photo_url: string | null;
  dob_ad: string;
  gender: 'Male' | 'Female' | 'Other';
  address: string;
  admission_date_ad: string;
  previous_school: string | null;
  status: 'Active' | 'Inactive' | 'Transferred' | 'Graduated';
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
  notes: string | null;
  enrollment_id: string | null;
  class_id: string | null;
  class_name: string;
  academic_session_id: string | null;
  session_name: string;
  roll_number: number | null;
  parent_id: string | null;
  father_name: string | null;
  mother_name: string | null;
  guardian_name: string;
  contact_number: string;
  parent_email: string | null;
  occupation: string | null;
  parent_address: string | null;
}

const SCHOLARSHIP_PRESETS = [
  { label: 'Merit 25%', name: 'Merit Scholarship', type: 'Percentage' as const, value: '25' },
  { label: 'Sibling Rs.500', name: 'Sibling Discount', type: 'Fixed' as const, value: '500' },
  { label: 'Staff Child 50%', name: 'Staff Child', type: 'Percentage' as const, value: '50' },
  { label: 'Financial Aid 50%', name: 'Financial Aid', type: 'Percentage' as const, value: '50' },
  { label: 'Full 100%', name: 'Full Scholarship', type: 'Percentage' as const, value: '100' },
];

export function formatDiscountLabel(s: Pick<EnrichedStudent, 'discount_type' | 'discount_value' | 'scholarship_name'>) {
  if (s.discount_type === 'None' || !s.discount_value) return null;
  const val = s.discount_type === 'Percentage' ? `${s.discount_value}%` : `Rs. ${s.discount_value}`;
  return s.scholarship_name ? `${val} • ${s.scholarship_name}` : `${val} Off`;
}

export function StudentsClient({
  initialStudents,
  classes,
  sessions,
  userRole,
  schoolName,
}: {
  initialStudents: EnrichedStudent[];
  classes: SchoolClass[];
  sessions: AcademicSession[];
  userRole: UserRole;
  schoolName: string;
}) {
  const supabase = createClient();
  const canEdit = ['Administrator', 'Principal', 'Receptionist'].includes(userRole);
  const canAccessLedger = ['Administrator', 'Principal', 'Accountant', 'Receptionist'].includes(userRole);
  const currentSession = sessions.find((s) => s.is_current) || sessions[0];

  const [students, setStudents] = useState<EnrichedStudent[]>(initialStudents);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sessionFilter, setSessionFilter] = useState(currentSession?.id || 'ALL');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'date'>('code');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const studentTable = useTableCustomization('mms_cols_students', STUDENT_TABLE_COLUMNS);

  const [formOpen, setFormOpen] = useState(false);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<EnrichedStudent | null>(null);
  const [profileStudent, setProfileStudent] = useState<EnrichedStudent | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [promoteClassId, setPromoteClassId] = useState(classes[0]?.id || '');
  const [promoteSessionId, setPromoteSessionId] = useState(currentSession?.id || '');
  const [saving, setSaving] = useState(false);

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      student_code: '',
      full_name: '',
      photo_url: '',
      dob_ad: '2022-01-01',
      gender: 'Female',
      address: '',
      admission_date_ad: getTodayAD(),
      class_id: classes[0]?.id || '',
      academic_session_id: currentSession?.id || '',
      roll_number: '',
      previous_school: '',
      status: 'Active',
      scholarship_name: '',
      discount_type: 'None',
      discount_value: '0',
      notes: '',
      father_name: '',
      mother_name: '',
      guardian_name: '',
      contact_number: '',
      parent_email: '',
      occupation: '',
      parent_address: '',
    },
  });

  function generateNextCode(): string {
    const bsYear = getTodayBS().year;
    let maxSeq = 0;
    for (const s of students) {
      const m = s.student_code.match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    return `MMS-${bsYear}-${String(maxSeq + 1).padStart(4, '0')}`;
  }

  async function refreshStudents() {
    const { data, error } = await supabase
      .from('students')
      .select(`
        *,
        enrollments(id, class_id, academic_session_id, roll_number, status, classes(name), academic_sessions(name)),
        student_parents(parent_id, parents(*))
      `)
      .order('student_code', { ascending: true });

    if (error) {
      toast.error(error.message);
      return;
    }

    const mapped: EnrichedStudent[] = (data || []).map((row) => {
      const enr = Array.isArray(row.enrollments) ? row.enrollments[0] : null;
      const sp = Array.isArray(row.student_parents) ? row.student_parents[0] : null;
      const parent = sp?.parents || null;
      return {
        id: row.id,
        student_code: row.student_code,
        full_name: row.full_name,
        photo_url: row.photo_url,
        dob_ad: row.dob_ad,
        gender: row.gender,
        address: row.address,
        admission_date_ad: row.admission_date_ad,
        previous_school: row.previous_school,
        status: row.status,
        scholarship_name: row.scholarship_name || null,
        discount_type: (row.discount_type || 'None') as DiscountType,
        discount_value: Number(row.discount_value || 0),
        notes: row.notes,
        enrollment_id: enr?.id || null,
        class_id: enr?.class_id || null,
        class_name: enr?.classes?.name || 'Unassigned',
        academic_session_id: enr?.academic_session_id || null,
        session_name: enr?.academic_sessions?.name || '',
        roll_number: enr?.roll_number || null,
        parent_id: parent?.id || null,
        father_name: parent?.father_name || null,
        mother_name: parent?.mother_name || null,
        guardian_name: parent?.guardian_name || '',
        contact_number: parent?.contact_number || '',
        parent_email: parent?.email || null,
        occupation: parent?.occupation || null,
        parent_address: parent?.address || null,
      };
    });
    setStudents(mapped);
  }

  function openNew() {
    setEditingStudent(null);
    form.reset({
      student_code: generateNextCode(),
      full_name: '',
      photo_url: '',
      dob_ad: '2022-04-14',
      gender: 'Female',
      address: '',
      admission_date_ad: getTodayAD(),
      class_id: classes[0]?.id || '',
      academic_session_id: currentSession?.id || '',
      roll_number: '',
      previous_school: '',
      status: 'Active',
      scholarship_name: '',
      discount_type: 'None',
      discount_value: '0',
      notes: '',
      father_name: '',
      mother_name: '',
      guardian_name: '',
      contact_number: '',
      parent_email: '',
      occupation: '',
      parent_address: '',
    });
    setFormOpen(true);
  }

  function openEdit(s: EnrichedStudent) {
    setEditingStudent(s);
    form.reset({
      student_code: s.student_code,
      full_name: s.full_name,
      photo_url: s.photo_url || '',
      dob_ad: s.dob_ad,
      gender: s.gender,
      address: s.address,
      admission_date_ad: s.admission_date_ad,
      class_id: s.class_id || classes[0]?.id || '',
      academic_session_id: s.academic_session_id || currentSession?.id || '',
      roll_number: s.roll_number ? String(s.roll_number) : '',
      previous_school: s.previous_school || '',
      status: s.status,
      scholarship_name: s.scholarship_name || '',
      discount_type: s.discount_type || 'None',
      discount_value: String(s.discount_value || 0),
      notes: s.notes || '',
      father_name: s.father_name || '',
      mother_name: s.mother_name || '',
      guardian_name: s.guardian_name,
      contact_number: s.contact_number,
      parent_email: s.parent_email || '',
      occupation: s.occupation || '',
      parent_address: s.parent_address || '',
    });
    setFormOpen(true);
  }

  async function onSubmit(values: StudentFormValues) {
    setSaving(true);
    try {
      const discVal =
        values.discount_type === 'None'
          ? 0
          : Math.max(
              0,
              values.discount_type === 'Percentage'
                ? Math.min(100, Number(values.discount_value || 0))
                : Number(values.discount_value || 0)
            );
      const discName = values.discount_type === 'None' ? null : values.scholarship_name || null;

      if (editingStudent) {
        const { error: stErr } = await supabase
          .from('students')
          .update({
            student_code: values.student_code,
            full_name: values.full_name,
            photo_url: values.photo_url || null,
            dob_ad: values.dob_ad,
            gender: values.gender,
            address: values.address,
            admission_date_ad: values.admission_date_ad,
            previous_school: values.previous_school || null,
            status: values.status,
            scholarship_name: discName,
            discount_type: values.discount_type,
            discount_value: discVal,
            notes: values.notes || null,
          })
          .eq('id', editingStudent.id);
        if (stErr) throw stErr;

        if (editingStudent.parent_id) {
          const { error: pErr } = await supabase
            .from('parents')
            .update({
              father_name: values.father_name || null,
              mother_name: values.mother_name || null,
              guardian_name: values.guardian_name,
              contact_number: values.contact_number,
              email: values.parent_email || null,
              occupation: values.occupation || null,
              address: values.parent_address || values.address,
            })
            .eq('id', editingStudent.parent_id);
          if (pErr) throw pErr;
        }

        if (editingStudent.enrollment_id) {
          const { error: eErr } = await supabase
            .from('enrollments')
            .update({
              class_id: values.class_id,
              academic_session_id: values.academic_session_id,
              roll_number: values.roll_number ? Number(values.roll_number) : null,
            })
            .eq('id', editingStudent.enrollment_id);
          if (eErr) throw eErr;
        }
        toast.success('Student record updated');
      } else {
        const { data: newStudent, error: stErr } = await supabase
          .from('students')
          .insert({
            student_code: values.student_code,
            full_name: values.full_name,
            photo_url: values.photo_url || null,
            dob_ad: values.dob_ad,
            gender: values.gender,
            address: values.address,
            admission_date_ad: values.admission_date_ad,
            previous_school: values.previous_school || null,
            status: values.status,
            scholarship_name: discName,
            discount_type: values.discount_type,
            discount_value: discVal,
            notes: values.notes || null,
          })
          .select()
          .single();
        if (stErr) throw stErr;

        const { data: newParent, error: pErr } = await supabase
          .from('parents')
          .insert({
            father_name: values.father_name || null,
            mother_name: values.mother_name || null,
            guardian_name: values.guardian_name,
            contact_number: values.contact_number,
            email: values.parent_email || null,
            occupation: values.occupation || null,
            address: values.parent_address || values.address,
          })
          .select()
          .single();
        if (pErr) throw pErr;

        await supabase.from('student_parents').insert({
          student_id: newStudent.id,
          parent_id: newParent.id,
          relationship: 'Parent/Guardian',
          is_primary: true,
        });

        const { error: eErr } = await supabase.from('enrollments').insert({
          student_id: newStudent.id,
          class_id: values.class_id,
          academic_session_id: values.academic_session_id,
          roll_number: values.roll_number ? Number(values.roll_number) : null,
          status: 'Enrolled',
        });
        if (eErr) throw eErr;

        toast.success('Student registered successfully');
      }

      setFormOpen(false);
      await refreshStudents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save student');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(s: EnrichedStudent, nextStatus: 'Inactive' | 'Transferred') {
    if (!confirm(`Mark ${s.full_name} as ${nextStatus}?`)) return;
    const { error } = await supabase.from('students').update({ status: nextStatus }).eq('id', s.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Student marked as ${nextStatus}`);
    await refreshStudents();
  }

  async function handlePromote() {
    if (selectedIds.length === 0 || !promoteClassId || !promoteSessionId) {
      toast.error('Select students, target class, and session');
      return;
    }
    setSaving(true);
    try {
      for (const studentId of selectedIds) {
        const { error } = await supabase.from('enrollments').upsert(
          {
            student_id: studentId,
            class_id: promoteClassId,
            academic_session_id: promoteSessionId,
            status: 'Enrolled',
          },
          { onConflict: 'student_id,academic_session_id' }
        );
        if (error) throw error;
      }
      toast.success(`Promoted ${selectedIds.length} student(s)`);
      setSelectedIds([]);
      setPromoteOpen(false);
      await refreshStudents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Promotion failed');
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && s.class_id !== classFilter) return false;
        if (sessionFilter !== 'ALL' && s.academic_session_id !== sessionFilter) return false;
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (q) {
          const hit =
            s.full_name.toLowerCase().includes(q) ||
            s.student_code.toLowerCase().includes(q) ||
            s.guardian_name.toLowerCase().includes(q) ||
            s.contact_number.toLowerCase().includes(q) ||
            (s.scholarship_name || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.full_name.localeCompare(b.full_name);
        if (sortBy === 'date') return b.admission_date_ad.localeCompare(a.admission_date_ad);
        return a.student_code.localeCompare(b.student_code);
      });
  }, [students, search, classFilter, sessionFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);
  const watchDiscountType = form.watch('discount_type');

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Student Directory</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Admissions, scholarships &amp; fee discounts, parent records, and direct ledger access
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canEdit && selectedIds.length > 0 && (
            <Button variant="secondary" onClick={() => setPromoteOpen(true)}>
              <ArrowUpRight className="h-4 w-4" />
              Promote ({selectedIds.length})
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() =>
              exportStudentsToExcel(
                'students.xlsx',
                filtered.map((s) => ({
                  student_code: s.student_code,
                  full_name: s.full_name,
                  class_name: s.class_name,
                  session_name: s.session_name,
                  gender: s.gender,
                  dob_bs: adToBs(s.dob_ad).formatted,
                  dob_ad: s.dob_ad,
                  guardian_name: s.guardian_name,
                  contact_number: s.contact_number,
                  address: s.address,
                  scholarship_name: s.scholarship_name || '',
                  discount_type: s.discount_type,
                  discount_value: s.discount_value,
                  status: s.status,
                }))
              )
            }
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Excel
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv(
                'students.csv',
                ['Student ID', 'Full Name', 'Class', 'Session', 'DOB (BS)', 'Guardian', 'Phone', 'Scholarship', 'Discount Type', 'Discount Value', 'Status'],
                filtered.map((s) => [
                  s.student_code,
                  s.full_name,
                  s.class_name,
                  s.session_name,
                  adToBs(s.dob_ad).formatted,
                  s.guardian_name,
                  s.contact_number,
                  s.scholarship_name || '',
                  s.discount_type,
                  s.discount_value,
                  s.status,
                ])
              )
            }
          >
            <Download className="h-4 w-4" />
            CSV
          </Button>
          {canEdit && (
            <>
              <Button variant="secondary" onClick={() => setExcelImportOpen(true)}>
                <Upload className="h-4 w-4 text-indigo-600" />
                Import Excel
              </Button>
              <Button onClick={openNew}>
                <UserPlus className="h-4 w-4" />
                Register Student
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, guardian, scholarship..."
              className="pl-9"
            />
          </div>
          <Select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Sessions</option>
            {sessions.map((ses) => (
              <option key={ses.id} value={ses.id}>
                {ses.name}
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Transferred">Transferred</option>
              <option value="ALL">All Status</option>
            </Select>
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'name' | 'code' | 'date')}>
              <option value="code">Sort: ID</option>
              <option value="name">Sort: Name</option>
              <option value="date">Sort: Recent</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <span className="text-xs font-semibold text-slate-500">
            {filtered.length} student{filtered.length === 1 ? '' : 's'}
          </span>
          <TableColumnToggle {...studentTable} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                {canEdit && <th className={`w-10 ${studentTable.cellPadClass}`}></th>}
                {studentTable.isVisible('student_code') && <th className={studentTable.cellPadClass}>Student ID</th>}
                {studentTable.isVisible('student') && <th className={studentTable.cellPadClass}>Student</th>}
                {studentTable.isVisible('class') && <th className={studentTable.cellPadClass}>Class</th>}
                {studentTable.isVisible('scholarship') && <th className={studentTable.cellPadClass}>Scholarship / Discount</th>}
                {studentTable.isVisible('guardian') && <th className={studentTable.cellPadClass}>Guardian &amp; Contact</th>}
                {studentTable.isVisible('dob') && <th className={studentTable.cellPadClass}>DOB (BS)</th>}
                {studentTable.isVisible('address') && <th className={studentTable.cellPadClass}>Address</th>}
                {studentTable.isVisible('status') && <th className={studentTable.cellPadClass}>Status</th>}
                {studentTable.isVisible('actions') && <th className={`${studentTable.cellPadClass} text-right`}>Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={(canEdit ? 1 : 0) + Math.max(1, studentTable.visibleCount)}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    No students found.
                  </td>
                </tr>
              ) : (
                paginated.map((s) => {
                  const discLabel = formatDiscountLabel(s);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      {canEdit && (
                        <td className={studentTable.cellPadClass}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300"
                          />
                        </td>
                      )}
                      {studentTable.isVisible('student_code') && (
                        <td className={`${studentTable.cellPadClass} font-mono text-[11px] text-slate-400`}>
                          {s.student_code}
                        </td>
                      )}
                      {studentTable.isVisible('student') && (
                        <td className={studentTable.cellPadClass}>
                          <div className="font-bold">{s.full_name}</div>
                          <div className="text-xs text-slate-500">
                            {s.gender} {s.roll_number ? `• Roll #${s.roll_number}` : ''} • DOB {adToBs(s.dob_ad).readable} BS
                          </div>
                        </td>
                      )}
                      {studentTable.isVisible('class') && (
                        <td className={studentTable.cellPadClass}>
                          <Badge>{s.class_name}</Badge>
                        </td>
                      )}
                      {studentTable.isVisible('scholarship') && (
                        <td className={studentTable.cellPadClass}>
                          {discLabel ? (
                            <Badge variant="warning">
                              <Award className="mr-1 h-3 w-3" />
                              {discLabel}
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">Standard Fee</span>
                          )}
                        </td>
                      )}
                      {studentTable.isVisible('guardian') && (
                        <td className={studentTable.cellPadClass}>
                          <div className="font-medium">{s.guardian_name}</div>
                          <div className="text-xs text-slate-500">{s.contact_number}</div>
                        </td>
                      )}
                      {studentTable.isVisible('dob') && (
                        <td className={`${studentTable.cellPadClass} text-xs text-slate-600 dark:text-slate-300`}>
                          {adToBs(s.dob_ad).readable} BS
                        </td>
                      )}
                      {studentTable.isVisible('address') && (
                        <td className={`${studentTable.cellPadClass} text-xs text-slate-600 dark:text-slate-300`}>
                          {s.address}
                        </td>
                      )}
                      {studentTable.isVisible('status') && (
                        <td className={studentTable.cellPadClass}>
                          <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>{s.status}</Badge>
                        </td>
                      )}
                      {studentTable.isVisible('actions') && (
                        <td className={`${studentTable.cellPadClass} text-right`}>
                          <div className="flex items-center justify-end gap-1">
                            {canAccessLedger && (
                              <Link
                                href={`/fees?tab=ledger&studentId=${s.id}`}
                                title="Open Student Ledger"
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                              >
                                <BookOpenCheck className="h-3.5 w-3.5" />
                                Ledger
                              </Link>
                            )}
                            <Button variant="ghost" size="icon" onClick={() => setProfileStudent(s)} title="View / Print Profile">
                              <Eye className="h-4 w-4" />
                            </Button>
                            {canEdit && (
                              <>
                                <Button variant="ghost" size="icon" onClick={() => openEdit(s)} title="Edit Student">
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleStatusChange(s, 'Transferred')}
                                  title="Transfer / Deactivate"
                                >
                                  <UserX className="h-4 w-4 text-rose-500" />
                                </Button>
                              </>
                            )}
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

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
          <span>
            Showing {paginated.length} of {filtered.length} students
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Register / Edit Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingStudent ? 'Edit Student Information' : 'Register New Student'}
        description="Configure student profile, parent details, and any scholarship or fee discount."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Student ID *</label>
              <Input {...form.register('student_code')} />
              {form.formState.errors.student_code && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.student_code.message}</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold">Full Name *</label>
              <Input {...form.register('full_name')} placeholder="Student full name" />
              {form.formState.errors.full_name && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.full_name.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">Date of Birth (Bikram Sambat) *</label>
              <BSDatePicker
                value={form.watch('dob_ad')}
                onChange={(ad) => form.setValue('dob_ad', ad)}
                minBsYear={2068}
                maxBsYear={2085}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Admission Date (Bikram Sambat) *</label>
              <BSDatePicker
                value={form.watch('admission_date_ad')}
                onChange={(ad) => form.setValue('admission_date_ad', ad)}
                minBsYear={2075}
                maxBsYear={2090}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold">Class *</label>
              <Select {...form.register('class_id')}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Academic Session *</label>
              <Select {...form.register('academic_session_id')}>
                {sessions.map((ses) => (
                  <option key={ses.id} value={ses.id}>
                    {ses.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Gender</label>
              <Select {...form.register('gender')}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Roll No</label>
              <Input type="number" {...form.register('roll_number')} placeholder="Auto/Manual" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold">Address *</label>
              <Input {...form.register('address')} placeholder="Kathmandu, Nepal" />
              {form.formState.errors.address && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.address.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Previous School</label>
              <Input {...form.register('previous_school')} placeholder="Optional" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Status</label>
              <Select {...form.register('status')}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Transferred">Transferred</option>
                <option value="Graduated">Graduated</option>
              </Select>
            </div>
          </div>

          {/* Scholarship & Discount Section */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <Award className="h-4 w-4" />
                Scholarship &amp; Fee Discount
              </h4>
              <div className="flex flex-wrap gap-1">
                {SCHOLARSHIP_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      form.setValue('scholarship_name', p.name);
                      form.setValue('discount_type', p.type);
                      form.setValue('discount_value', p.value);
                    }}
                    className="rounded-lg border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300 cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Discount Type</label>
                <Select {...form.register('discount_type')}>
                  <option value="None">None (Full Fee)</option>
                  <option value="Percentage">Percentage (% of Tuition)</option>
                  <option value="Fixed">Fixed Amount (Rs. Off)</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {watchDiscountType === 'Percentage' ? 'Discount (%)' : 'Discount Amount (Rs.)'}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={watchDiscountType === 'Percentage' ? 100 : undefined}
                  step="0.01"
                  disabled={watchDiscountType === 'None'}
                  {...form.register('discount_value')}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Scholarship / Category Name</label>
                <Input
                  disabled={watchDiscountType === 'None'}
                  {...form.register('scholarship_name')}
                  placeholder="e.g. Merit Scholarship"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h4 className="mb-3 text-sm font-bold text-indigo-600 dark:text-indigo-400">
              Parent / Guardian Information
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Father&apos;s Name</label>
                <Input {...form.register('father_name')} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Mother&apos;s Name</label>
                <Input {...form.register('mother_name')} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Guardian Name *</label>
                <Input {...form.register('guardian_name')} />
                {form.formState.errors.guardian_name && (
                  <p className="mt-1 text-xs text-rose-600">{form.formState.errors.guardian_name.message}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Contact Number *</label>
                <Input {...form.register('contact_number')} placeholder="98XXXXXXXX" />
                {form.formState.errors.contact_number && (
                  <p className="mt-1 text-xs text-rose-600">{form.formState.errors.contact_number.message}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Email</label>
                <Input type="email" {...form.register('parent_email')} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Occupation</label>
                <Input {...form.register('occupation')} />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingStudent ? 'Update Student' : 'Register Student'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Printable Student Profile Modal */}
      <Dialog
        open={Boolean(profileStudent)}
        onOpenChange={(o) => !o && setProfileStudent(null)}
        title="Student Profile"
        maxWidthClass="max-w-2xl"
      >
        {profileStudent && (
          <div>
            <div className="no-print mb-4 flex justify-end gap-2">
              {canAccessLedger && (
                <Link
                  href={`/fees?tab=ledger&studentId=${profileStudent.id}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50"
                >
                  <BookOpenCheck className="h-4 w-4 text-indigo-600" />
                  Open Ledger
                </Link>
              )}
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print Student Profile
              </Button>
            </div>
            <div id="printable-document" className="space-y-4 rounded-xl border border-slate-200 p-6">
              <div className="flex items-center justify-between border-b border-slate-300 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold">{schoolName}</h2>
                  <p className="text-xs text-slate-500">Official Student Profile Record</p>
                </div>
                <Badge>{profileStudent.student_code}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-slate-500">Full Name:</span> <strong>{profileStudent.full_name}</strong></div>
                <div><span className="text-slate-500">Class:</span> <strong>{profileStudent.class_name}</strong></div>
                <div><span className="text-slate-500">DOB (BS):</span> <strong>{adToBs(profileStudent.dob_ad).readable} BS</strong></div>
                <div><span className="text-slate-500">DOB (AD):</span> <strong>{profileStudent.dob_ad}</strong></div>
                <div><span className="text-slate-500">Gender:</span> <strong>{profileStudent.gender}</strong></div>
                <div><span className="text-slate-500">Admission (BS):</span> <strong>{adToBs(profileStudent.admission_date_ad).readable} BS</strong></div>
                <div><span className="text-slate-500">Address:</span> <strong>{profileStudent.address}</strong></div>
                <div><span className="text-slate-500">Status:</span> <strong>{profileStudent.status}</strong></div>
                <div>
                  <span className="text-slate-500">Scholarship:</span>{' '}
                  <strong>{formatDiscountLabel(profileStudent) || 'None (Standard Fee)'}</strong>
                </div>
                <div><span className="text-slate-500">Guardian:</span> <strong>{profileStudent.guardian_name}</strong></div>
                <div><span className="text-slate-500">Father:</span> <strong>{profileStudent.father_name || '-'}</strong></div>
                <div><span className="text-slate-500">Mother:</span> <strong>{profileStudent.mother_name || '-'}</strong></div>
                <div><span className="text-slate-500">Contact:</span> <strong>{profileStudent.contact_number}</strong></div>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Promote Modal */}
      <Dialog
        open={promoteOpen}
        onOpenChange={setPromoteOpen}
        title="Promote Selected Students"
        description={`Promoting ${selectedIds.length} student(s) to next class and academic session`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">Target Class</label>
            <Select value={promoteClassId} onChange={(e) => setPromoteClassId(e.target.value)}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Target Academic Session</label>
            <Select value={promoteSessionId} onChange={(e) => setPromoteSessionId(e.target.value)}>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPromoteOpen(false)}>Cancel</Button>
            <Button onClick={handlePromote} disabled={saving}>
              {saving ? 'Promoting...' : 'Confirm Promotion'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Excel Import Modal */}
      <StudentExcelImportDialog
        open={excelImportOpen}
        onOpenChange={setExcelImportOpen}
        classes={classes}
        sessions={sessions}
        existingCodes={students.map((s) => s.student_code)}
        onImported={refreshStudents}
      />
    </div>
  );
}
