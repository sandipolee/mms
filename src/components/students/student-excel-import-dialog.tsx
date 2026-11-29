'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  downloadStudentExcelTemplate,
  parseStudentSpreadsheetFile,
  type ParsedStudentImportRow,
} from '@/lib/excel-students';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { AcademicSession, SchoolClass } from '@/types/database';

interface StudentExcelImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: SchoolClass[];
  sessions: AcademicSession[];
  existingCodes: string[];
  onImported: () => Promise<void>;
}

export function StudentExcelImportDialog({
  open,
  onOpenChange,
  classes,
  sessions,
  existingCodes,
  onImported,
}: StudentExcelImportDialogProps) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentSession = sessions.find((s) => s.is_current) || sessions[0];

  const [sessionId, setSessionId] = useState(currentSession?.id || '');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedStudentImportRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  function getStartingMaxSeq(): number {
    let maxSeq = 0;
    for (const code of existingCodes) {
      const m = code.match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    return maxSeq;
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setParsing(true);
    try {
      const parsed = await parseStudentSpreadsheetFile(
        file,
        classes,
        new Set(existingCodes),
        getStartingMaxSeq()
      );
      if (parsed.length === 0) {
        toast.error('No student rows found in the uploaded file.');
      }
      setRows(parsed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to parse Excel file. Ensure it is a valid .xlsx or .csv file.'
      );
      setRows([]);
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  const validRows = rows.filter((r) => r.valid && r.data);
  const invalidRows = rows.filter((r) => !r.valid);

  async function handleImport() {
    if (!sessionId) {
      toast.error('Please select an Academic Session');
      return;
    }
    if (validRows.length === 0) {
      toast.error('No valid rows to import');
      return;
    }

    setImporting(true);
    setProgress({ current: 0, total: validRows.length });

    let successCount = 0;
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < validRows.length; i++) {
        const item = validRows[i].data!;
        setProgress({ current: i + 1, total: validRows.length });

        const { data: newStudent, error: stErr } = await supabase
          .from('students')
          .insert({
            student_code: item.student_code,
            full_name: item.full_name,
            dob_ad: item.dob_ad,
            gender: item.gender,
            address: item.address,
            admission_date_ad: item.admission_date_ad,
            previous_school: item.previous_school,
            scholarship_name: item.scholarship_name,
            discount_type: item.discount_type,
            discount_value: item.discount_value,
            status: 'Active',
            notes: item.notes,
          })
          .select('id')
          .single();

        if (stErr || !newStudent) {
          failedMessages.push(`Row ${validRows[i].rowNumber} (${item.full_name}): ${stErr?.message || 'Insert failed'}`);
          continue;
        }

        const { data: newParent, error: pErr } = await supabase
          .from('parents')
          .insert({
            father_name: item.father_name,
            mother_name: item.mother_name,
            guardian_name: item.guardian_name,
            contact_number: item.contact_number,
            email: item.parent_email,
            occupation: item.occupation,
            address: item.address,
          })
          .select('id')
          .single();

        if (pErr || !newParent) {
          failedMessages.push(`Row ${validRows[i].rowNumber} (${item.full_name} parent): ${pErr?.message || 'Failed'}`);
          continue;
        }

        await supabase.from('student_parents').insert({
          student_id: newStudent.id,
          parent_id: newParent.id,
          relationship: 'Parent/Guardian',
          is_primary: true,
        });

        const { error: eErr } = await supabase.from('enrollments').insert({
          student_id: newStudent.id,
          class_id: item.class_id,
          academic_session_id: sessionId,
          roll_number: item.roll_number,
          status: 'Enrolled',
        });

        if (eErr) {
          failedMessages.push(`Row ${validRows[i].rowNumber} (${item.full_name} enrollment): ${eErr.message}`);
          continue;
        }

        successCount++;
      }

      if (successCount > 0) {
        toast.success(`Successfully imported ${successCount} student(s) from Excel!`);
        await onImported();
      }
      if (failedMessages.length > 0) {
        toast.error(`${failedMessages.length} row(s) failed: ${failedMessages[0]}`);
      }
      if (successCount > 0 && failedMessages.length === 0) {
        setRows([]);
        setFileName('');
        onOpenChange(false);
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!importing) {
          onOpenChange(next);
        }
      }}
      title="Import Students from Excel (.xlsx / .csv)"
      description="Bulk upload student admissions, class enrollments, and parent records from an Excel spreadsheet."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-5">
        {/* Step 1: Template & Session */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Need the Excel format?
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports Bikram Sambat (e.g. <code>2080-01-15</code>) or AD dates, and class codes (<code>PG</code>, <code>NUR</code>, <code>LKG</code>, <code>UKG</code>, <code>G1</code>).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadStudentExcelTemplate()}
          >
            <Download className="h-4 w-4" />
            Download .xlsx Template
          </Button>
        </div>

        {/* Step 2: Academic Session & File Picker */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold">Target Academic Session *</label>
            <Select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.is_current ? '(Current)' : ''}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold">Select Excel / CSV File *</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start"
              disabled={parsing || importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4 text-indigo-600" />
              <span className="truncate">
                {parsing ? 'Reading spreadsheet...' : fileName || 'Choose .xlsx or .csv file...'}
              </span>
            </Button>
          </div>
        </div>

        {/* Step 3: Preview Table */}
        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="success">
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  {validRows.length} Ready to Import
                </Badge>
                {invalidRows.length > 0 && (
                  <Badge variant="destructive">
                    <AlertCircle className="mr-1 h-3.5 w-3.5" />
                    {invalidRows.length} With Errors (Skipped)
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setRows([]);
                  setFileName('');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Clear file
              </button>
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5">Row</th>
                    <th className="px-3 py-2.5">Student ID</th>
                    <th className="px-3 py-2.5">Full Name</th>
                    <th className="px-3 py-2.5">Class</th>
                    <th className="px-3 py-2.5">DOB (BS)</th>
                    <th className="px-3 py-2.5">Scholarship</th>
                    <th className="px-3 py-2.5">Guardian &amp; Contact</th>
                    <th className="px-3 py-2.5">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((r) => (
                    <tr
                      key={r.rowNumber}
                      className={r.valid ? '' : 'bg-rose-50/50 dark:bg-rose-950/20'}
                    >
                      <td className="px-3 py-2 text-slate-500">#{r.rowNumber}</td>
                      <td className="px-3 py-2 font-semibold text-indigo-600 dark:text-indigo-400">
                        {r.data?.student_code || '-'}
                      </td>
                      <td className="px-3 py-2 font-bold">{r.rawName}</td>
                      <td className="px-3 py-2">{r.rawClass}</td>
                      <td className="px-3 py-2">
                        {r.data ? `${r.data.dob_bs_readable} BS` : '-'}
                      </td>
                      <td className="px-3 py-2">
                        {r.data && r.data.discount_type !== 'None' && r.data.discount_value > 0
                          ? `${r.data.discount_type === 'Percentage' ? `${r.data.discount_value}%` : `Rs. ${r.data.discount_value}`} (${r.data.scholarship_name || 'Discount'})`
                          : '-'}
                      </td>
                      <td className="px-3 py-2">
                        {r.data ? `${r.data.guardian_name} (${r.data.contact_number})` : '-'}
                      </td>
                      <td className="px-3 py-2">
                        {r.valid ? (
                          <span className="font-bold text-emerald-600">Ready</span>
                        ) : (
                          <span className="font-semibold text-rose-600">
                            {r.errors.join('; ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs text-slate-500">
            {importing && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Importing {progress.current} of {progress.total}...
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={importing}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={handleImport}
            >
              <FileSpreadsheet className="h-4 w-4" />
              {importing
                ? `Importing (${progress.current}/${progress.total})...`
                : `Import ${validRows.length} Student${validRows.length === 1 ? '' : 's'}`}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
