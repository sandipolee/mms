'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Search,
  Plus,
  Edit2,
  Eye,
  Download,
  Printer,
  ArrowUpRight,
  ArrowLeft,
  UserX,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Upload,
  BookOpenCheck,
  Award,
  Users,
  Receipt,
  IdCard,
  User,
  Wallet,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { studentFormSchema, type StudentFormValues } from '@/lib/validations';
import { adToBs, getBSMonthName, getTodayAD, getTodayBS } from '@/lib/nepali-date';
import { formatNPR } from '@/lib/utils';
import { exportStudentsToExcel } from '@/lib/excel-students';
import { StudentExcelImportDialog } from './student-excel-import-dialog';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { BSDatePicker } from '@/components/ui/bs-date-picker';
import { SchoolCrest } from '@/components/ui/school-crest';
import {
  TableColumnToggle,
  useTableCustomization,
  type ColumnDef,
} from '@/components/ui/table-column-toggle';
import type { AcademicSession, DiscountType, SchoolClass, UserRole } from '@/types/database';

const STUDENT_TABLE_COLUMNS: ColumnDef[] = [
  { key: 'row_num', label: '#', defaultVisible: true },
  { key: 'student_code', label: 'Student ID', defaultVisible: false },
  { key: 'photo', label: 'Photo', defaultVisible: true },
  { key: 'student', label: 'Name', defaultVisible: true },
  { key: 'class', label: 'Class', defaultVisible: true },
  { key: 'roll', label: 'Roll No.', defaultVisible: true },
  { key: 'scholarship', label: 'Scholarship', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'guardian', label: 'Parent Contact', defaultVisible: true },
  { key: 'dob', label: 'DOB (BS)', defaultVisible: false },
  { key: 'address', label: 'Address', defaultVisible: false },
  { key: 'actions', label: 'Actions', defaultVisible: true },
];

export interface StudentRecentFee {
  id: string;
  title: string | null;
  billing_month_bs: number;
  billing_year_bs: number;
  total_amount: number;
  balance_amount: number;
  status: string;
}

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
  recent_fees?: StudentRecentFee[];
}

const SCHOLARSHIP_PRESETS = [
  { label: 'Merit 25%', name: 'Merit Scholarship', type: 'Percentage' as const, value: '25' },
  { label: 'Sibling Rs.500', name: 'Sibling Discount', type: 'Fixed' as const, value: '500' },
  { label: 'Staff Child 50%', name: 'Staff Child', type: 'Percentage' as const, value: '50' },
  { label: 'Financial Aid 50%', name: 'Financial Aid', type: 'Percentage' as const, value: '50' },
  { label: 'Full 100%', name: 'Full Scholarship', type: 'Percentage' as const, value: '100' },
];

const AVATAR_TONES = [
  'bg-[#e8edf6] text-[#18294a]',
  'bg-[#e4f3ec] text-[#185c45]',
  'bg-[#f9efd8] text-[#8a4f06]',
  'bg-[#fae6e1] text-[#942e1b]',
  'bg-[#e1f3f1] text-[#0d5d56]',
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
  currency = 'Rs.',
  initialAction = '',
}: {
  initialStudents: EnrichedStudent[];
  classes: SchoolClass[];
  sessions: AcademicSession[];
  userRole: UserRole;
  schoolName: string;
  currency?: string;
  initialAction?: string;
}) {
  const supabase = createClient();
  const canEdit = ['Administrator', 'Principal', 'Receptionist'].includes(userRole);
  const canAccessLedger = ['Administrator', 'Principal', 'Accountant', 'Receptionist'].includes(userRole);
  const currentSession = sessions.find((s) => s.is_current) || sessions[0];

  const [students, setStudents] = useState<EnrichedStudent[]>(initialStudents);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const studentTable = useTableCustomization('mms_cols_students_v2', STUDENT_TABLE_COLUMNS);

  const [formOpen, setFormOpen] = useState(false);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<EnrichedStudent | null>(null);
  const [profileStudent, setProfileStudent] = useState<EnrichedStudent | null>(null);
  const [profileTab, setProfileTab] = useState<'overview' | 'fees' | 'guardian'>('overview');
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

  function handleExportExcel() {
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
    );
  }

  useEffect(() => {
    if (initialAction === 'new' && canEdit) {
      openNew();
    } else if (initialAction === 'import' && canEdit) {
      setExcelImportOpen(true);
    } else if (initialAction === 'export') {
      handleExportExcel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction]);

  async function refreshStudents() {
    const { data, error } = await supabase
      .from('students')
      .select(`
        *,
        enrollments(id, class_id, academic_session_id, roll_number, status, classes(name), academic_sessions(name)),
        student_parents(parent_id, parents(*)),
        fee_invoices(id, invoice_title, billing_month_bs, billing_year_bs, total_amount, balance_amount, status, created_at)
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
      const invs = Array.isArray(row.fee_invoices)
        ? (row.fee_invoices as Array<{
            id: string;
            invoice_title: string | null;
            billing_month_bs: number;
            billing_year_bs: number;
            total_amount: number;
            balance_amount: number;
            status: string;
            created_at: string;
          }>)
            .slice()
            .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            .slice(0, 4)
        : [];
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
        recent_fees: invs.map((i) => ({
          id: i.id,
          title: i.invoice_title,
          billing_month_bs: i.billing_month_bs,
          billing_year_bs: i.billing_year_bs,
          total_amount: Number(i.total_amount || 0),
          balance_amount: Number(i.balance_amount || 0),
          status: i.status,
        })),
      };
    });
    setStudents(mapped);
    if (profileStudent) {
      const updated = mapped.find((m) => m.id === profileStudent.id) || null;
      setProfileStudent(updated);
    }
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
    return students.filter((s) => {
      if (classFilter !== 'ALL' && s.class_id !== classFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const rollStr = s.roll_number ? String(s.roll_number).padStart(3, '0') : '';
        const hit =
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q) ||
          rollStr.includes(q) ||
          s.guardian_name.toLowerCase().includes(q) ||
          s.contact_number.toLowerCase().includes(q) ||
          (s.scholarship_name || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [students, search, classFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginated = filtered.slice(startIdx, startIdx + pageSize);
  const watchDiscountType = form.watch('discount_type');

  // Page numbers for numbered pagination
  const pageNumbers = useMemo(() => {
    const nums: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i++) nums.push(i);
    return nums;
  }, [safePage, totalPages]);

  return (
    <div className="space-y-5">
      {/* INLINE 3-COLUMN STUDENT PROFILE VIEW (Matches Middle-Left Mockup Panel) */}
      {profileStudent ? (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => setProfileStudent(null)}>
                <ArrowLeft className="h-4 w-4" />
                Back to Students
              </Button>
              <h1 className="font-display text-xl font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
                Student Profile
              </h1>
            </div>
            {canEdit && (
              <Button variant="secondary" size="sm" onClick={() => openEdit(profileStudent)}>
                <Edit2 className="h-3.5 w-3.5" />
                Edit Student
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Portrait & Profile Sub-Nav Card */}
            <Card className="no-print flex flex-col items-center p-6 text-center lg:col-span-3">
              {profileStudent.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profileStudent.photo_url}
                  alt={profileStudent.full_name}
                  className="h-24 w-24 rounded-full border-2 border-[#c99a3b] object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#c99a3b] bg-[#18294a] text-2xl font-bold text-[#fffdf8] shadow-sm">
                  {profileStudent.full_name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}

              <h2 className="font-display mt-3 text-lg font-semibold text-[#18294a] dark:text-[#f4efe4]">
                {profileStudent.full_name}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-[#4e5a70] dark:text-[#a8b3c7]">
                Roll No: {profileStudent.roll_number ? String(profileStudent.roll_number).padStart(3, '0') : '—'} • Class:{' '}
                {profileStudent.class_name}
              </p>
              <Badge variant={profileStudent.status === 'Active' ? 'success' : 'secondary'} className="mt-2">
                {profileStudent.status}
              </Badge>

              <div className="mt-5 w-full space-y-1 border-t border-[#ddd4c2] pt-4 text-left dark:border-[#2a3a59]">
                {(
                  [
                    ['overview', 'Overview', User],
                    ['fees', 'Fees & Ledger', Wallet],
                    ['guardian', 'Guardian Details', Users],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setProfileTab(key)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      profileTab === key
                        ? 'bg-[#b84a32] text-[#fffdf8]'
                        : 'text-[#4e5a70] hover:bg-[#efe9db] hover:text-[#18294a] dark:text-[#a8b3c7] dark:hover:bg-[#1c2a45] dark:hover:text-[#f4efe4]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
            </Card>

            {/* Center Student Information + Recent Fees Card */}
            <div className="space-y-5 lg:col-span-6">
              <Card className="p-6">
                <h3 className="font-display border-b border-[#ddd4c2] pb-3 text-sm font-semibold text-[#18294a] dark:border-[#2a3a59] dark:text-[#f4efe4]">
                  {profileTab === 'guardian' ? 'Parent & Guardian Information' : 'Student Information'}
                </h3>

                {profileTab === 'guardian' ? (
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Primary Guardian</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.guardian_name || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Father&apos;s Name</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.father_name || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Mother&apos;s Name</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.mother_name || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Contact Number</dt>
                      <dd className="col-span-2 font-bold text-[#18294a] dark:text-[#f4efe4]">: {profileStudent.contact_number}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Email</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.parent_email || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Occupation</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.occupation || '—'}</dd>
                    </div>
                  </dl>
                ) : (
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Date of Birth</dt>
                      <dd className="col-span-2 font-semibold">
                        : {adToBs(profileStudent.dob_ad).readable} BS ({profileStudent.dob_ad})
                      </dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Gender</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.gender}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Address</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.address}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Parent Name</dt>
                      <dd className="col-span-2 font-semibold">: {profileStudent.guardian_name}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-[#4e5a70] dark:text-[#a8b3c7]">Contact</dt>
                      <dd className="col-span-2 font-bold text-[#18294a] dark:text-[#f4efe4]">: {profileStudent.contact_number}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <dt className="text-slate-500">Scholarship</dt>
                      <dd className="col-span-2 font-semibold">
                        : {formatDiscountLabel(profileStudent) || 'Standard Fee (None)'}
                      </dd>
                    </div>
                  </dl>
                )}
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between border-b border-[#ddd4c2] pb-3 dark:border-[#2a3a59]">
                  <h3 className="font-display text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">Recent Fees</h3>
                  {canAccessLedger && (
                    <Link
                      href={`/fees?tab=ledger&studentId=${profileStudent.id}`}
                      className="text-xs font-bold text-[#b84a32] hover:underline dark:text-[#fca5a5]"
                    >
                      Open Full Ledger →
                    </Link>
                  )}
                </div>

                {!profileStudent.recent_fees || profileStudent.recent_fees.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#4e5a70] dark:text-[#a8b3c7]">
                    No fee invoices generated for this student yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#ddd4c2] dark:divide-[#2a3a59]">
                    {profileStudent.recent_fees.map((fee) => (
                      <div key={fee.id} className="flex items-center justify-between py-2.5 text-sm">
                        <div>
                          <p className="font-semibold text-[#18294a] dark:text-[#f4efe4]">
                            {fee.title || `${getBSMonthName(fee.billing_month_bs)} ${fee.billing_year_bs} BS`}
                          </p>
                          <p className="text-[11px] text-[#4e5a70] dark:text-[#a8b3c7]">
                            {getBSMonthName(fee.billing_month_bs)} {fee.billing_year_bs} BS
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold tabular-nums">{formatNPR(fee.total_amount, currency)}</span>
                          <Badge
                            variant={
                              fee.status === 'Paid' ? 'success' : fee.status === 'Partial' ? 'warning' : 'destructive'
                            }
                          >
                            {fee.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Hidden/Printable Official Student ID & Profile Sheet */}
              <div id="printable-document" className="hidden print:block rounded-xl border border-slate-300 bg-white p-6 text-slate-900">
                <div className="flex items-center gap-4 border-b-2 border-slate-800 pb-4">
                  <SchoolCrest size="md" />
                  <div>
                    <h2 className="text-xl font-extrabold">{schoolName}</h2>
                    <p className="text-xs text-slate-500">Official Student Profile &amp; Identity Record</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><strong>Full Name:</strong> {profileStudent.full_name}</div>
                  <div><strong>Class:</strong> {profileStudent.class_name}</div>
                  <div><strong>Roll No:</strong> {profileStudent.roll_number || '—'}</div>
                  <div><strong>Student Code:</strong> {profileStudent.student_code}</div>
                  <div><strong>DOB (BS):</strong> {adToBs(profileStudent.dob_ad).readable} BS</div>
                  <div><strong>Gender:</strong> {profileStudent.gender}</div>
                  <div><strong>Guardian:</strong> {profileStudent.guardian_name}</div>
                  <div><strong>Contact:</strong> {profileStudent.contact_number}</div>
                  <div className="col-span-2"><strong>Address:</strong> {profileStudent.address}</div>
                  <div className="col-span-2"><strong>Scholarship:</strong> {formatDiscountLabel(profileStudent) || 'None'}</div>
                </div>
              </div>
            </div>

            {/* Right Quick Actions Card */}
            <Card className="no-print h-fit space-y-3 p-5 lg:col-span-3">
              <h3 className="font-display text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">Quick Actions</h3>
              {canAccessLedger && (
                <>
                  <Link
                    href={`/fees?tab=generate&mode=single&studentId=${profileStudent.id}`}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#c5b9a2] bg-[#fffdf8] px-4 text-xs font-bold text-[#18294a] transition hover:border-[#b84a32] hover:bg-[#fbf8f1] hover:text-[#b84a32] dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4]"
                  >
                    <Receipt className="h-4 w-4 text-[#b84a32]" />
                    Generate Bill
                  </Link>
                  <Link
                    href={`/fees?tab=ledger&studentId=${profileStudent.id}`}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#c5b9a2] bg-[#fffdf8] px-4 text-xs font-bold text-[#18294a] transition hover:border-[#b84a32] hover:bg-[#fbf8f1] hover:text-[#b84a32] dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4]"
                  >
                    <BookOpenCheck className="h-4 w-4 text-[#18294a] dark:text-[#e6dfd1]" />
                    View Ledger
                  </Link>
                </>
              )}
              <Button variant="secondary" className="w-full text-xs" onClick={() => window.print()}>
                <IdCard className="h-4 w-4" />
                Print ID / Profile
              </Button>
            </Card>
          </div>
        </div>
      ) : (
        <>
          {/* STUDENTS LIST HEADER */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#18294a] text-[#fffdf8] dark:bg-[#233963]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
                  Students
                </h1>
                <p className="text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
                  Manage student records, scholarships, and guardian contacts
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {canEdit && selectedIds.length > 0 && (
                <Button variant="secondary" onClick={() => setPromoteOpen(true)}>
                  <ArrowUpRight className="h-4 w-4" />
                  Promote ({selectedIds.length})
                </Button>
              )}
              <Button variant="outline" onClick={handleExportExcel}>
                <Download className="h-4 w-4 text-[#1f7a5c]" />
                Export Excel
              </Button>
              {canEdit && (
                <>
                  <Button variant="outline" onClick={() => setExcelImportOpen(true)}>
                    <Upload className="h-4 w-4 text-[#18294a] dark:text-[#e6dfd1]" />
                    Import from Excel
                  </Button>
                  <Button onClick={openNew}>
                    <Plus className="h-4 w-4" />
                    Add Student
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* SINGLE-ROW FILTER & COLUMNS BAR */}
          <Card className="p-3.5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name, roll no. or class..."
                  className="pl-10"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-40"
                >
                  <option value="ALL">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>

                <Select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-36"
                >
                  <option value="ALL">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Transferred">Transferred</option>
                  <option value="Graduated">Graduated</option>
                </Select>

                <TableColumnToggle {...studentTable} />
              </div>
            </div>
          </Card>

          {/* STUDENTS DATA TABLE */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#ddd4c2] bg-[#efe9db] text-xs font-bold uppercase text-[#18294a] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]">
                    {canEdit && <th className={`w-9 ${studentTable.cellPadClass}`}></th>}
                    {studentTable.isVisible('row_num') && <th className={`w-12 ${studentTable.cellPadClass}`}>#</th>}
                    {studentTable.isVisible('student_code') && <th className={studentTable.cellPadClass}>Student ID</th>}
                    {studentTable.isVisible('photo') && <th className={studentTable.cellPadClass}>Photo</th>}
                    {studentTable.isVisible('student') && <th className={studentTable.cellPadClass}>Name</th>}
                    {studentTable.isVisible('class') && <th className={studentTable.cellPadClass}>Class</th>}
                    {studentTable.isVisible('roll') && <th className={studentTable.cellPadClass}>Roll No.</th>}
                    {studentTable.isVisible('scholarship') && <th className={studentTable.cellPadClass}>Scholarship</th>}
                    {studentTable.isVisible('status') && <th className={studentTable.cellPadClass}>Status</th>}
                    {studentTable.isVisible('guardian') && <th className={studentTable.cellPadClass}>Parent Contact</th>}
                    {studentTable.isVisible('dob') && <th className={studentTable.cellPadClass}>DOB (BS)</th>}
                    {studentTable.isVisible('address') && <th className={studentTable.cellPadClass}>Address</th>}
                    {studentTable.isVisible('actions') && <th className={`${studentTable.cellPadClass} text-right`}>Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginated.length === 0 ? (
                    <tr>
                      <td
                        colSpan={(canEdit ? 1 : 0) + Math.max(1, studentTable.visibleCount)}
                        className="px-4 py-12 text-center text-slate-400"
                      >
                        No students match your filters.
                      </td>
                    </tr>
                  ) : (
                    paginated.map((s, idx) => {
                      const discLabel = formatDiscountLabel(s);
                      const rowNum = startIdx + idx + 1;
                      const avatarTone = AVATAR_TONES[rowNum % AVATAR_TONES.length];
                      const initials = s.full_name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <tr key={s.id} className="transition hover:bg-[#fbf8f1] dark:hover:bg-[#1c2a45]/50">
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
                                className="h-4 w-4 rounded border-[#c5b9a2] accent-[#b84a32]"
                              />
                            </td>
                          )}
                          {studentTable.isVisible('row_num') && (
                            <td className={`${studentTable.cellPadClass} font-semibold text-[#4e5a70] dark:text-[#a8b3c7]`}>{rowNum}</td>
                          )}
                          {studentTable.isVisible('student_code') && (
                            <td className={`${studentTable.cellPadClass} font-mono text-[11px] text-[#5b677e] dark:text-[#a8b3c7]`}>
                              {s.student_code}
                            </td>
                          )}
                          {studentTable.isVisible('photo') && (
                            <td className={studentTable.cellPadClass}>
                              {s.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={s.photo_url}
                                  alt={s.full_name}
                                  className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold ${avatarTone}`}>
                                  {initials}
                                </div>
                              )}
                            </td>
                          )}
                          {studentTable.isVisible('student') && (
                            <td className={studentTable.cellPadClass}>
                              <button
                                type="button"
                                onClick={() => {
                                  setProfileTab('overview');
                                  setProfileStudent(s);
                                }}
                                className="text-left font-bold text-[#18294a] hover:text-[#b84a32] hover:underline dark:text-[#f4efe4] cursor-pointer"
                              >
                                {s.full_name}
                              </button>
                            </td>
                          )}
                          {studentTable.isVisible('class') && (
                            <td className={`${studentTable.cellPadClass} font-medium text-slate-700 dark:text-slate-200`}>
                              {s.class_name}
                            </td>
                          )}
                          {studentTable.isVisible('roll') && (
                            <td className={`${studentTable.cellPadClass} font-semibold text-slate-600 dark:text-slate-300`}>
                              {s.roll_number ? String(s.roll_number).padStart(3, '0') : String(rowNum).padStart(3, '0')}
                            </td>
                          )}
                          {studentTable.isVisible('scholarship') && (
                            <td className={studentTable.cellPadClass}>
                              {discLabel ? (
                                <Badge variant="warning" className="text-[11px]">
                                  <Award className="mr-1 h-3 w-3" />
                                  {discLabel}
                                </Badge>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          )}
                          {studentTable.isVisible('status') && (
                            <td className={studentTable.cellPadClass}>
                              <Badge variant={s.status === 'Active' ? 'success' : 'secondary'}>{s.status}</Badge>
                            </td>
                          )}
                          {studentTable.isVisible('guardian') && (
                            <td className={studentTable.cellPadClass}>
                              <div className="font-semibold text-slate-800 dark:text-slate-200">{s.contact_number}</div>
                              <div className="text-[11px] text-slate-400">{s.guardian_name}</div>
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
                          {studentTable.isVisible('actions') && (
                            <td className={`${studentTable.cellPadClass} text-right`}>
                              <div className="flex items-center justify-end gap-1.5">
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => openEdit(s)}
                                    title="Edit Student"
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ddd4c2] bg-[#fbf8f1] text-[#18294a] transition hover:border-[#b84a32] hover:text-[#b84a32] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#f4efe4] cursor-pointer"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProfileTab('overview');
                                    setProfileStudent(s);
                                  }}
                                  title="View Student Profile"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ddd4c2] bg-[#fbf8f1] text-[#18294a] transition hover:border-[#b84a32] hover:text-[#b84a32] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#f4efe4] cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                {canAccessLedger && (
                                  <Link
                                    href={`/fees?tab=ledger&studentId=${s.id}`}
                                    title="Open Student Ledger"
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ddd4c2] bg-[#efe9db] text-[#18294a] transition hover:border-[#b84a32] hover:text-[#b84a32] dark:border-[#2a3a59] dark:bg-[#1c2a45] dark:text-[#e6dfd1]"
                                  >
                                    <BookOpenCheck className="h-3.5 w-3.5" />
                                  </Link>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(s, 'Transferred')}
                                    title="Mark Transferred"
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e8beb5] bg-[#fae6e1] text-[#942e1b] transition hover:bg-[#f4d1c9] dark:border-[#6e291d] dark:bg-[#3b1812] dark:text-[#fca5a5] cursor-pointer"
                                  >
                                    <UserX className="h-3.5 w-3.5" />
                                  </button>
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

            {/* Numbered Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ddd4c2] px-4 py-3 text-xs text-[#4e5a70] dark:border-[#2a3a59] dark:text-[#a8b3c7]">
              <span>
                Showing {filtered.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filtered.length)} of{' '}
                {filtered.length} students
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] hover:bg-[#efe9db] disabled:opacity-40 dark:border-[#2a3a59] dark:bg-[#101a2e] dark:text-[#f4efe4] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {pageNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-bold transition cursor-pointer ${
                      n === safePage
                        ? 'bg-[#b84a32] text-[#fffdf8] shadow-xs'
                        : 'border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] hover:bg-[#efe9db] dark:border-[#2a3a59] dark:bg-[#101a2e] dark:text-[#e6dfd1]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] hover:bg-[#efe9db] disabled:opacity-40 dark:border-[#2a3a59] dark:bg-[#101a2e] dark:text-[#f4efe4] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Card>
        </>
      )}

      {/* Register / Edit Student Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingStudent ? 'Edit Student Information' : 'Add New Student'}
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
              <Input {...form.register('address')} placeholder="Tulsipur-6, Dang" />
              {form.formState.errors.address && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.address.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Photo URL (Optional)</label>
              <Input {...form.register('photo_url')} placeholder="https://..." />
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

          <div className="border-t border-[#ddd4c2] pt-4 dark:border-[#2a3a59]">
            <h4 className="font-display mb-3 text-sm font-semibold text-[#18294a] dark:text-[#f4efe4]">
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
              {saving ? 'Saving...' : editingStudent ? 'Update Student' : 'Add Student'}
            </Button>
          </div>
        </form>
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

      {/* Drag & Drop Excel Import Modal */}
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
