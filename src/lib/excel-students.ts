import type { CellValue } from 'read-excel-file/browser';
import type { SheetData } from 'write-excel-file/browser';
import { adToBs, bsToAd, getTodayAD, getTodayBS } from './nepali-date';
import type { DiscountType, SchoolClass } from '@/types/database';

export interface ParsedStudentData {
  student_code: string;
  full_name: string;
  dob_ad: string;
  dob_bs_readable: string;
  gender: 'Male' | 'Female' | 'Other';
  address: string;
  admission_date_ad: string;
  class_id: string;
  class_name: string;
  roll_number: number | null;
  previous_school: string | null;
  father_name: string | null;
  mother_name: string | null;
  guardian_name: string;
  contact_number: string;
  parent_email: string | null;
  occupation: string | null;
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
  notes: string | null;
}

export interface ParsedStudentImportRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  rawName: string;
  rawClass: string;
  data: ParsedStudentData | null;
}

type Cell = CellValue | null | undefined;

function normalizeHeader(val: Cell): string {
  return String(val ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function cellToString(val: Cell): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).trim();
}

function parseFlexibleDateToAd(val: Cell, fallbackAd?: string): { ad: string | null; error?: string } {
  if (val === null || val === undefined || String(val).trim() === '') {
    return { ad: fallbackAd || null };
  }

  if (val instanceof Date) {
    const y = val.getUTCFullYear();
    const m = val.getUTCMonth() + 1;
    const d = val.getUTCDate();
    if (y >= 2060) {
      return { ad: bsToAd(y, m, d) };
    }
    return { ad: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
  }

  const raw = String(val).trim().replace(/\//g, '-').replace(/\./g, '-');
  const parts = raw.split('-').map((p) => parseInt(p, 10));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    let [p1, p2, p3] = parts;
    if (p1 <= 32 && p3 >= 1990) {
      const tmp = p1;
      p1 = p3;
      p3 = tmp;
    }
    const year = p1;
    const month = p2;
    const day = p3;

    if (month < 1 || month > 12 || day < 1 || day > 32) {
      return { ad: null, error: `Invalid date "${val}"` };
    }

    if (year >= 2060 && year <= 2100) {
      return { ad: bsToAd(year, month, day) };
    }

    if (year >= 1990 && year < 2060) {
      return {
        ad: `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, 31)).padStart(2, '0')}`,
      };
    }
  }

  return { ad: null, error: `Unrecognized date "${val}" (use YYYY-MM-DD in BS or AD)` };
}

function matchClass(rawClass: string, classes: SchoolClass[]): SchoolClass | undefined {
  const norm = rawClass.trim().toLowerCase();
  if (!norm) return undefined;

  const aliases: Record<string, string[]> = {
    pg: ['pg', 'playgroup', 'play group', 'play group (pg)'],
    nur: ['nur', 'nursery'],
    lkg: ['lkg', 'lower kg', 'lower kindergarten', 'lower kindergarten (lkg)'],
    ukg: ['ukg', 'upper kg', 'upper kindergarten', 'upper kindergarten (ukg)'],
    g1: ['g1', 'grade 1', 'grade one', 'class 1', 'class one', '1', 'one'],
  };

  for (const c of classes) {
    const codeLower = c.short_code.toLowerCase();
    const nameLower = c.name.toLowerCase();
    if (norm === codeLower || norm === nameLower) return c;
    const knownAliases = aliases[codeLower];
    if (knownAliases && knownAliases.includes(norm)) return c;
  }

  return classes.find(
    (c) => c.name.toLowerCase().includes(norm) || norm.includes(c.short_code.toLowerCase())
  );
}

function parseCsvText(text: string): Cell[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        if (ch === '\r') i++;
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else if (ch !== '\r') {
        currentCell += ch;
      }
    }
  }
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }
  return rows;
}

export async function parseStudentSpreadsheetFile(
  file: File,
  classes: SchoolClass[],
  existingCodes: Set<string>,
  startingMaxSeq: number
): Promise<ParsedStudentImportRow[]> {
  let rawRows: Cell[][] = [];

  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    rawRows = parseCsvText(text);
  } else {
    const { readSheet } = await import('read-excel-file/browser');
    rawRows = await readSheet(file);
  }

  if (!rawRows || rawRows.length < 2) {
    return [];
  }

  const headerRow = rawRows[0].map(normalizeHeader);
  const findCol = (candidates: string[]) => headerRow.findIndex((h) => candidates.includes(h));

  const idx = {
    code: findCol(['studentid', 'studentcode', 'admissionno', 'id', 'code']),
    name: findCol(['fullname', 'studentname', 'name', 'student']),
    cls: findCol(['class', 'classname', 'grade', 'level']),
    gender: findCol(['gender', 'sex']),
    dob: findCol(['dobbs', 'dob', 'dateofbirth', 'birthdate', 'dobad']),
    admission: findCol(['admissiondatebs', 'admissiondate', 'admissiondatead', 'enrolleddate']),
    address: findCol(['address', 'studentaddress', 'location']),
    roll: findCol(['rollnumber', 'rollno', 'roll']),
    prevSchool: findCol(['previousschool', 'lastschool']),
    father: findCol(['fathername', 'fathersname', 'father']),
    mother: findCol(['mothername', 'mothersname', 'mother']),
    guardian: findCol(['guardianname', 'guardian', 'parentname']),
    phone: findCol(['contactnumber', 'phone', 'phonenumber', 'mobile', 'contact']),
    email: findCol(['email', 'parentemail', 'guardianemail']),
    occupation: findCol(['occupation', 'profession']),
    scholarshipName: findCol(['scholarshipname', 'scholarship', 'concession', 'discountname']),
    discountType: findCol(['discounttype', 'scholarshiptype']),
    discountValue: findCol(['discountvalue', 'discountamount', 'discount', 'scholarshipvalue']),
    notes: findCol(['notes', 'remarks', 'note']),
  };

  const bsYear = getTodayBS().year;
  const todayAd = getTodayAD();
  const seenCodes = new Set(Array.from(existingCodes).map((c) => c.toUpperCase()));
  let nextSeq = startingMaxSeq + 1;

  const results: ParsedStudentImportRow[] = [];

  for (let r = 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.every((cell) => cell === null || cell === undefined || String(cell).trim() === '')) {
      continue;
    }

    const errors: string[] = [];
    const fullName = idx.name >= 0 ? cellToString(row[idx.name]) : '';
    const rawClass = idx.cls >= 0 ? cellToString(row[idx.cls]) : '';

    if (!fullName || fullName.length < 2) {
      errors.push('Full Name is required');
    }

    const matchedClass = matchClass(rawClass, classes);
    if (!matchedClass) {
      errors.push(
        rawClass
          ? `Unknown Class "${rawClass}" (use PG, NUR, LKG, UKG, or Grade One)`
          : 'Class is required'
      );
    }

    let studentCode = idx.code >= 0 ? cellToString(row[idx.code]) : '';
    if (!studentCode) {
      while (seenCodes.has(`MMS-${bsYear}-${String(nextSeq).padStart(4, '0')}`.toUpperCase())) {
        nextSeq++;
      }
      studentCode = `MMS-${bsYear}-${String(nextSeq).padStart(4, '0')}`;
      nextSeq++;
    } else if (seenCodes.has(studentCode.toUpperCase())) {
      errors.push(`Duplicate Student ID "${studentCode}"`);
    }
    seenCodes.add(studentCode.toUpperCase());

    const dobCell = idx.dob >= 0 ? row[idx.dob] : null;
    const dobParsed = parseFlexibleDateToAd(dobCell);
    if (dobParsed.error) {
      errors.push(`DOB: ${dobParsed.error}`);
    } else if (!dobParsed.ad) {
      errors.push('Date of Birth is required');
    }

    const admCell = idx.admission >= 0 ? row[idx.admission] : null;
    const admParsed = parseFlexibleDateToAd(admCell, todayAd);
    if (admParsed.error) {
      errors.push(`Admission Date: ${admParsed.error}`);
    }

    const rawGender = (idx.gender >= 0 ? cellToString(row[idx.gender]) : '').toLowerCase();
    let gender: 'Male' | 'Female' | 'Other' = 'Female';
    if (rawGender === 'm' || rawGender === 'male' || rawGender === 'boy') gender = 'Male';
    else if (rawGender === 'f' || rawGender === 'female' || rawGender === 'girl') gender = 'Female';
    else if (rawGender === 'other') gender = 'Other';

    const address = (idx.address >= 0 ? cellToString(row[idx.address]) : '') || 'Kathmandu, Nepal';

    const fatherName = idx.father >= 0 ? cellToString(row[idx.father]) : '';
    const motherName = idx.mother >= 0 ? cellToString(row[idx.mother]) : '';
    const guardianRaw = idx.guardian >= 0 ? cellToString(row[idx.guardian]) : '';
    const guardianName = guardianRaw || fatherName || motherName;
    if (!guardianName || guardianName.length < 2) {
      errors.push('Guardian (or Father/Mother) Name is required');
    }

    const contactNumber = idx.phone >= 0 ? cellToString(row[idx.phone]).replace(/\.0$/, '') : '';
    if (!contactNumber || contactNumber.length < 7) {
      errors.push('Valid Contact Number is required');
    }

    const rollStr = idx.roll >= 0 ? cellToString(row[idx.roll]) : '';
    const rollNum = rollStr && !Number.isNaN(parseInt(rollStr, 10)) ? parseInt(rollStr, 10) : null;

    // Scholarship / Discount parsing
    const scholarshipName = idx.scholarshipName >= 0 ? cellToString(row[idx.scholarshipName]) : '';
    const rawDiscType = (idx.discountType >= 0 ? cellToString(row[idx.discountType]) : '').toLowerCase();
    const rawDiscVal = idx.discountValue >= 0 ? cellToString(row[idx.discountValue]) : '';
    let discountValue = Number(rawDiscVal.replace(/[^0-9.]/g, '')) || 0;
    let discountType: DiscountType = 'None';

    if (rawDiscType.startsWith('p') || rawDiscVal.includes('%')) {
      discountType = discountValue > 0 ? 'Percentage' : 'None';
      if (discountValue > 100) discountValue = 100;
    } else if (rawDiscType.startsWith('f') || rawDiscType.startsWith('rs') || discountValue > 0) {
      discountType = discountValue > 0 ? 'Fixed' : 'None';
    }

    const prevSchool = idx.prevSchool >= 0 ? cellToString(row[idx.prevSchool]) : '';
    const email = idx.email >= 0 ? cellToString(row[idx.email]) : '';
    const occupation = idx.occupation >= 0 ? cellToString(row[idx.occupation]) : '';
    const notes = idx.notes >= 0 ? cellToString(row[idx.notes]) : '';

    const valid = errors.length === 0 && Boolean(matchedClass) && Boolean(dobParsed.ad);

    results.push({
      rowNumber: r + 1,
      valid,
      errors,
      rawName: fullName || `(Row ${r + 1})`,
      rawClass: matchedClass?.name || rawClass || '-',
      data: valid
        ? {
            student_code: studentCode,
            full_name: fullName,
            dob_ad: dobParsed.ad!,
            dob_bs_readable: adToBs(dobParsed.ad!).readable,
            gender,
            address,
            admission_date_ad: admParsed.ad || todayAd,
            class_id: matchedClass!.id,
            class_name: matchedClass!.name,
            roll_number: rollNum,
            previous_school: prevSchool || null,
            father_name: fatherName || null,
            mother_name: motherName || null,
            guardian_name: guardianName,
            contact_number: contactNumber,
            parent_email: email || null,
            occupation: occupation || null,
            scholarship_name: scholarshipName || null,
            discount_type: discountType,
            discount_value: discountValue,
            notes: notes || null,
          }
        : null,
    });
  }

  return results;
}

export async function downloadStudentExcelTemplate() {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const sheetData: SheetData = [
    [
      { value: 'Full Name', fontWeight: 'bold' },
      { value: 'Class', fontWeight: 'bold' },
      { value: 'Gender', fontWeight: 'bold' },
      { value: 'DOB (BS)', fontWeight: 'bold' },
      { value: 'Admission Date (BS)', fontWeight: 'bold' },
      { value: 'Roll Number', fontWeight: 'bold' },
      { value: 'Address', fontWeight: 'bold' },
      { value: 'Father Name', fontWeight: 'bold' },
      { value: 'Mother Name', fontWeight: 'bold' },
      { value: 'Guardian Name', fontWeight: 'bold' },
      { value: 'Contact Number', fontWeight: 'bold' },
      { value: 'Email', fontWeight: 'bold' },
      { value: 'Occupation', fontWeight: 'bold' },
      { value: 'Previous School', fontWeight: 'bold' },
      { value: 'Scholarship Name', fontWeight: 'bold' },
      { value: 'Discount Type', fontWeight: 'bold' },
      { value: 'Discount Value', fontWeight: 'bold' },
      { value: 'Student ID', fontWeight: 'bold' },
      { value: 'Notes', fontWeight: 'bold' },
    ],
    [
      { type: String, value: 'Aarav Sharma' },
      { type: String, value: 'PG' },
      { type: String, value: 'Male' },
      { type: String, value: '2080-01-15' },
      { type: String, value: '2083-01-05' },
      { type: Number, value: 1 },
      { type: String, value: 'Lalitpur-3, Nepal' },
      { type: String, value: 'Ramesh Sharma' },
      { type: String, value: 'Sita Sharma' },
      { type: String, value: 'Ramesh Sharma' },
      { type: String, value: '9841001122' },
      { type: String, value: 'ramesh@example.com' },
      { type: String, value: 'Engineer' },
      { type: String, value: '' },
      { type: String, value: 'Merit Scholarship' },
      { type: String, value: 'Percentage' },
      { type: Number, value: 25 },
      { type: String, value: '' },
      { type: String, value: '25% Monthly Fee scholarship' },
    ],
    [
      { type: String, value: 'Ananya Adhikari' },
      { type: String, value: 'LKG' },
      { type: String, value: 'Female' },
      { type: String, value: '2078-06-20' },
      { type: String, value: '2083-01-06' },
      { type: Number, value: 2 },
      { type: String, value: 'Kathmandu-10, Nepal' },
      { type: String, value: 'Suresh Adhikari' },
      { type: String, value: 'Mina Adhikari' },
      { type: String, value: 'Suresh Adhikari' },
      { type: String, value: '9841002233' },
      { type: String, value: '' },
      { type: String, value: 'Teacher' },
      { type: String, value: 'Little Angels Daycare' },
      { type: String, value: 'Sibling Discount' },
      { type: String, value: 'Fixed' },
      { type: Number, value: 500 },
      { type: String, value: '' },
      { type: String, value: 'Rs. 500 fixed monthly discount' },
    ],
  ];

  await writeXlsxFile(sheetData, {
    columns: [
      { width: 22 },
      { width: 12 },
      { width: 10 },
      { width: 14 },
      { width: 18 },
      { width: 12 },
      { width: 22 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 16 },
      { width: 22 },
      { width: 14 },
      { width: 20 },
      { width: 20 },
      { width: 14 },
      { width: 14 },
      { width: 16 },
      { width: 26 },
    ],
  }).toFile('mms-student-import-template.xlsx');
}

export async function exportStudentsToExcel(
  filename: string,
  rows: {
    student_code: string;
    full_name: string;
    class_name: string;
    session_name: string;
    gender: string;
    dob_bs: string;
    dob_ad: string;
    guardian_name: string;
    contact_number: string;
    address: string;
    scholarship_name: string;
    discount_type: string;
    discount_value: number;
    status: string;
  }[]
) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const sheetData: SheetData = [
    [
      { value: 'Student ID', fontWeight: 'bold' },
      { value: 'Full Name', fontWeight: 'bold' },
      { value: 'Class', fontWeight: 'bold' },
      { value: 'Session', fontWeight: 'bold' },
      { value: 'Gender', fontWeight: 'bold' },
      { value: 'DOB (BS)', fontWeight: 'bold' },
      { value: 'DOB (AD)', fontWeight: 'bold' },
      { value: 'Guardian', fontWeight: 'bold' },
      { value: 'Contact Number', fontWeight: 'bold' },
      { value: 'Address', fontWeight: 'bold' },
      { value: 'Scholarship', fontWeight: 'bold' },
      { value: 'Discount Type', fontWeight: 'bold' },
      { value: 'Discount Value', fontWeight: 'bold' },
      { value: 'Status', fontWeight: 'bold' },
    ],
    ...rows.map((r) => [
      { type: String, value: r.student_code },
      { type: String, value: r.full_name },
      { type: String, value: r.class_name },
      { type: String, value: r.session_name },
      { type: String, value: r.gender },
      { type: String, value: r.dob_bs },
      { type: String, value: r.dob_ad },
      { type: String, value: r.guardian_name },
      { type: String, value: r.contact_number },
      { type: String, value: r.address },
      { type: String, value: r.scholarship_name },
      { type: String, value: r.discount_type },
      { type: Number, value: r.discount_value },
      { type: String, value: r.status },
    ]),
  ];

  await writeXlsxFile(sheetData, {
    columns: [
      { width: 18 },
      { width: 22 },
      { width: 22 },
      { width: 14 },
      { width: 10 },
      { width: 16 },
      { width: 14 },
      { width: 20 },
      { width: 16 },
      { width: 22 },
      { width: 18 },
      { width: 14 },
      { width: 14 },
      { width: 12 },
    ],
  }).toFile(filename);
}
