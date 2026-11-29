'use client';

import { useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  Edit2,
  Trash2,
  Receipt,
  Download,
  Eye,
  X,
  Phone,
  Bus,
} from 'lucide-react';
import { api, formatMoney, formatMonthLabel, exportToCsv, CLASS_BADGE_COLORS } from '../api';

const CLASSES = ['ALL', 'PG', 'LKG', 'UKG', 'Class 1'];

const EMPTY_FORM = {
  admission_no: '',
  full_name: '',
  class_name: 'PG',
  section: 'A',
  roll_no: '',
  dob: '',
  gender: 'Female',
  guardian_name: '',
  phone: '',
  email: '',
  address: '',
  admission_date: new Date().toISOString().slice(0, 10),
  monthly_fee: '',
  transport_opted: false,
  status: 'Active',
  notes: '',
};

export default function Students({
  settings,
  classes,
  initialOpenNew,
  onClearInitialFlag,
  onCollectFee,
  onPrintReceipt,
  notify,
}) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [profileStudent, setProfileStudent] = useState(null);

  const currency = settings?.currency || 'Rs.';

  async function loadStudents() {
    setLoading(true);
    try {
      const list = await api.getStudents({
        class_name: classFilter,
        status: statusFilter,
        search,
      });
      setStudents(list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStudents();
  }, [classFilter, statusFilter, search]);

  useEffect(() => {
    if (initialOpenNew) {
      openNewModal();
      onClearInitialFlag?.();
    }
  }, [initialOpenNew]);

  function getClassFee(className) {
    const found = classes.find((c) => c.class_name === className);
    return found ? found.tuition_fee : 2500;
  }

  async function openNewModal() {
    setEditingId(null);
    const { admission_no } = await api.getNextAdmissionNo();
    setForm({
      ...EMPTY_FORM,
      admission_no,
      class_name: classFilter !== 'ALL' ? classFilter : 'PG',
      monthly_fee: getClassFee(classFilter !== 'ALL' ? classFilter : 'PG'),
    });
    setFormOpen(true);
  }

  function openEditModal(student) {
    setEditingId(student.id);
    setForm({
      admission_no: student.admission_no,
      full_name: student.full_name,
      class_name: student.class_name,
      section: student.section || 'A',
      roll_no: student.roll_no || '',
      dob: student.dob || '',
      gender: student.gender || 'Female',
      guardian_name: student.guardian_name,
      phone: student.phone,
      email: student.email || '',
      address: student.address || '',
      admission_date: student.admission_date || '',
      monthly_fee: student.monthly_fee,
      transport_opted: Boolean(student.transport_opted),
      status: student.status || 'Active',
      notes: student.notes || '',
    });
    setFormOpen(true);
  }

  async function openProfile(id) {
    const detail = await api.getStudent(id);
    setProfileStudent(detail);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.updateStudent(editingId, form);
        notify('Student record updated');
      } else {
        await api.createStudent(form);
        notify('New student admitted successfully');
      }
      setFormOpen(false);
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(student) {
    if (!confirm(`Delete ${student.full_name} (${student.admission_no}) and all their receipts?`)) {
      return;
    }
    try {
      await api.deleteStudent(student.id);
      notify('Student deleted');
      loadStudents();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function handleExportCsv() {
    exportToCsv(
      `mms-students-${classFilter.toLowerCase()}.csv`,
      ['Admission No', 'Name', 'Class', 'Section', 'Roll No', 'Guardian', 'Phone', 'Monthly Fee', 'Transport', 'Status', 'Total Paid'],
      students.map((s) => [
        s.admission_no,
        s.full_name,
        s.class_name,
        s.section,
        s.roll_no,
        s.guardian_name,
        s.phone,
        s.monthly_fee,
        s.transport_opted ? 'Yes' : 'No',
        s.status,
        s.total_paid,
      ])
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Student Management</h2>
          <p className="text-sm text-slate-500">
            Manage admissions, class rosters (PG, LKG, UKG, Class 1), and fee profiles
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Add Student
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {CLASSES.map((c) => (
            <button
              key={c}
              onClick={() => setClassFilter(c)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                classFilter === c
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c === 'ALL' ? 'All Classes' : c}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, guardian, phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium outline-none focus:border-indigo-500"
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="ALL">All Status</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3.5">Adm. No</th>
                <th className="px-4 py-3.5">Student</th>
                <th className="px-4 py-3.5">Class</th>
                <th className="px-4 py-3.5">Guardian & Contact</th>
                <th className="px-4 py-3.5 text-right">Monthly Fee</th>
                <th className="px-4 py-3.5 text-right">Total Paid</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                    No students match your filters.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-semibold text-indigo-700">{s.admission_no}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{s.full_name}</div>
                      <div className="text-xs text-slate-500">
                        Roll #{s.roll_no || '-'} • Sec {s.section}
                        {s.transport_opted ? (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-amber-700">
                            <Bus className="h-3 w-3" /> Bus
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${
                          CLASS_BADGE_COLORS[s.class_name] || 'bg-slate-100'
                        }`}
                      >
                        {s.class_name}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{s.guardian_name}</div>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Phone className="h-3 w-3" /> {s.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatMoney(s.monthly_fee, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatMoney(s.total_paid, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          s.status === 'Active'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => onCollectFee(s)}
                          title="Generate Fee Receipt"
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Fee
                        </button>
                        <button
                          onClick={() => openProfile(s.id)}
                          title="View Profile & History"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openEditModal(s)}
                          title="Edit Student"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(s)}
                          title="Delete Student"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingId ? 'Edit Student Record' : 'New Student Admission'}
              </h3>
              <button
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Admission No *</label>
                  <input
                    required
                    value={form.admission_no}
                    onChange={(e) => setForm({ ...form, admission_no: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-600">Student Full Name *</label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Class *</label>
                  <select
                    value={form.class_name}
                    onChange={(e) => {
                      const nextClass = e.target.value;
                      setForm({
                        ...form,
                        class_name: nextClass,
                        monthly_fee: editingId ? form.monthly_fee : getClassFee(nextClass),
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="PG">PG (Play Group)</option>
                    <option value="LKG">LKG</option>
                    <option value="UKG">UKG</option>
                    <option value="Class 1">Class 1</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Section</label>
                  <select
                    value={form.section}
                    onChange={(e) => setForm({ ...form, section: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Roll No</label>
                  <input
                    type="number"
                    value={form.roll_no}
                    onChange={(e) => setForm({ ...form, roll_no: e.target.value })}
                    placeholder="Auto"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Guardian Name *</label>
                  <input
                    required
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Phone *</label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Monthly Tuition ({currency}) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={form.monthly_fee}
                    onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Admission Date</label>
                  <input
                    type="date"
                    value={form.admission_date}
                    onChange={(e) => setForm({ ...form, admission_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Address</label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Notes (Allergies, Discount, etc.)</label>
                  <input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.transport_opted}
                  onChange={(e) => setForm({ ...form, transport_opted: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Opted for School Bus / Transport
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Admit Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Profile & Payment History Modal */}
      {profileStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{profileStudent.full_name}</h3>
                <p className="text-xs text-slate-500">
                  {profileStudent.admission_no} • {profileStudent.class_name} ({profileStudent.section})
                </p>
              </div>
              <button
                onClick={() => setProfileStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500">Guardian</span>
                  <p className="font-semibold text-slate-900">{profileStudent.guardian_name}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Phone</span>
                  <p className="font-semibold text-slate-900">{profileStudent.phone}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Monthly Tuition</span>
                  <p className="font-semibold text-slate-900">
                    {formatMoney(profileStudent.monthly_fee, currency)}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">DOB</span>
                  <p className="font-semibold text-slate-900">{profileStudent.dob || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Address</span>
                  <p className="font-semibold text-slate-900">{profileStudent.address || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Notes</span>
                  <p className="font-semibold text-slate-900">{profileStudent.notes || 'None'}</p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">Fee Payment History</h4>
                  <button
                    onClick={() => {
                      const s = profileStudent;
                      setProfileStudent(null);
                      onCollectFee(s);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Collect Fee
                  </button>
                </div>

                {profileStudent.receipts?.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                    No receipts recorded for this student yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {profileStudent.receipts.map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                        <div>
                          <p className="font-bold text-indigo-700">
                            {r.receipt_no}{' '}
                            <span className="font-normal text-slate-500">
                              • {formatMonthLabel(r.billing_month)}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {r.payment_date} • {r.payment_method}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-900">
                            {formatMoney(r.total_amount, currency)}
                          </span>
                          <button
                            onClick={() => onPrintReceipt(r.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Print
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
