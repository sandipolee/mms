'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  FileSpreadsheet,
  UploadCloud,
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
  const [dragging, setDragging] = useState(false);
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

  async function processSelectedFile(file: File) {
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

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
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
      title="Import Students from Excel"
      description="Drag & drop an Excel (.xlsx) or CSV spreadsheet to bulk register students and guardians."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Dropzone + Template Column */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition md:col-span-7 ${
              dragging
                ? 'border-[#1d4ed8] bg-blue-50/80 dark:bg-blue-950/40'
                : 'border-[#93c5fd] bg-[#f8fbff] hover:border-[#1d4ed8] hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-[#1d4ed8] dark:bg-blue-950 dark:text-blue-300">
              {parsing ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
            </div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Drag &amp; drop your Excel file here
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              or <span className="font-bold text-[#1d4ed8] underline">click to browse</span>
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              {fileName ? `Selected: ${fileName}` : 'Supported: .xlsx, .csv'}
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#dde7f5] bg-[#f8faff] p-4 dark:border-slate-800 dark:bg-slate-800/40 md:col-span-5">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Academic Session
                </label>
                <Select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="h-9 text-xs">
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.is_current ? '(Active)' : ''}
                    </option>
                  ))}
                </Select>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Supports Bikram Sambat dates (e.g. <code>2080-01-15</code>) and class codes (<code>PG</code>, <code>NUR</code>, <code>LKG</code>, <code>UKG</code>, <code>G1</code>).
              </p>
            </div>

            <Button
              type="button"
              variant="soft"
              size="sm"
              className="mt-4 w-full"
              onClick={() => downloadStudentExcelTemplate()}
            >
              <Download className="h-4 w-4" />
              Download Template
            </Button>
          </div>
        </div>

        {/* Parsed Preview */}
        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <span className="font-bold">{rows.length} rows detected</span>
                <Badge variant="success">{validRows.length} Ready</Badge>
                {invalidRows.length > 0 && <Badge variant="destructive">{invalidRows.length} Invalid</Badge>}
              </div>
            </div>

            <div className="max-h-56 overflow-auto rounded-xl border border-[#dde7f5] dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#f4f8ff] font-bold uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Student Name</th>
                    <th className="px-3 py-2">Class</th>
                    <th className="px-3 py-2">Guardian &amp; Phone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 text-slate-400">{r.rowNumber}</td>
                      <td className="px-3 py-2">
                        {r.valid ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                            <AlertCircle className="h-3.5 w-3.5" /> {r.errors[0]}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-semibold">{r.data?.full_name || '-'}</td>
                      <td className="px-3 py-2">{r.data?.class_name || '-'}</td>
                      <td className="px-3 py-2">
                        {r.data ? `${r.data.guardian_name} (${r.data.contact_number})` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="text-xs text-slate-500">
            {importing && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1d4ed8]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Importing {progress.current} / {progress.total}...
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={importing} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={importing || validRows.length === 0} onClick={handleImport}>
              {importing ? 'Importing...' : `Import${validRows.length > 0 ? ` (${validRows.length})` : ''}`}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
