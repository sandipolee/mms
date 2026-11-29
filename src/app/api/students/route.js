import { NextResponse } from 'next/server';
import db, { generateNextAdmissionNo } from '../../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const class_name = searchParams.get('class_name');
  const status = searchParams.get('status');
  const search = searchParams.get('search');

  const conditions = [];
  const params = [];

  if (class_name && class_name !== 'ALL') {
    conditions.push('s.class_name = ?');
    params.push(class_name);
  }
  if (status && status !== 'ALL') {
    conditions.push('s.status = ?');
    params.push(status);
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(s.full_name LIKE ? OR s.admission_no LIKE ? OR s.guardian_name LIKE ? OR s.phone LIKE ?)');
    params.push(q, q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const students = db.prepare(`
    SELECT s.*,
      f.sort_order,
      (SELECT COALESCE(SUM(r.total_amount), 0) FROM receipts r WHERE r.student_id = s.id) AS total_paid,
      (SELECT MAX(r.payment_date) FROM receipts r WHERE r.student_id = s.id) AS last_payment_date
    FROM students s
    LEFT JOIN fee_structures f ON f.class_name = s.class_name
    ${where}
    ORDER BY f.sort_order ASC, s.roll_no ASC, s.full_name ASC
  `).all(...params);

  return NextResponse.json(students);
}

export async function POST(request) {
  const body = await request.json();
  const {
    admission_no,
    full_name,
    class_name,
    section = 'A',
    roll_no,
    dob = '',
    gender = 'Female',
    guardian_name,
    phone,
    email = '',
    address = '',
    admission_date,
    monthly_fee,
    transport_opted = 0,
    status = 'Active',
    notes = '',
  } = body;

  if (!full_name || !class_name || !guardian_name || !phone) {
    return NextResponse.json(
      { error: 'Full name, class, guardian name, and phone are required.' },
      { status: 400 }
    );
  }

  const classRow = db.prepare('SELECT * FROM fee_structures WHERE class_name = ?').get(class_name);
  if (!classRow) {
    return NextResponse.json(
      { error: 'Invalid class. Must be PG, LKG, UKG, or Class 1.' },
      { status: 400 }
    );
  }

  const finalAdmissionNo = (admission_no && admission_no.trim()) || generateNextAdmissionNo();
  const finalMonthlyFee =
    monthly_fee !== undefined && monthly_fee !== '' ? Number(monthly_fee) : classRow.tuition_fee;
  const finalAdmissionDate = admission_date || new Date().toISOString().slice(0, 10);

  let finalRollNo = roll_no ? Number(roll_no) : null;
  if (!finalRollNo) {
    const { maxRoll } = db
      .prepare('SELECT COALESCE(MAX(roll_no), 0) AS maxRoll FROM students WHERE class_name = ?')
      .get(class_name);
    finalRollNo = maxRoll + 1;
  }

  try {
    const result = db.prepare(`
      INSERT INTO students
      (admission_no, full_name, class_name, section, roll_no, dob, gender, guardian_name, phone, email, address, admission_date, monthly_fee, transport_opted, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalAdmissionNo,
      full_name.trim(),
      class_name,
      section,
      finalRollNo,
      dob,
      gender,
      guardian_name.trim(),
      phone.trim(),
      email.trim(),
      address.trim(),
      finalAdmissionDate,
      finalMonthlyFee,
      transport_opted ? 1 : 0,
      status,
      notes.trim()
    );

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(result.lastInsertRowid);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return NextResponse.json({ error: 'Admission number already exists.' }, { status: 409 });
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
