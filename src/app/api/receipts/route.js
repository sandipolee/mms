import { NextResponse } from 'next/server';
import db, { generateNextReceiptNo } from '../../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const class_name = searchParams.get('class_name');
  const student_id = searchParams.get('student_id');
  const billing_month = searchParams.get('billing_month');
  const payment_method = searchParams.get('payment_method');
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const search = searchParams.get('search');

  const conditions = [];
  const params = [];

  if (class_name && class_name !== 'ALL') {
    conditions.push('s.class_name = ?');
    params.push(class_name);
  }
  if (student_id) {
    conditions.push('r.student_id = ?');
    params.push(student_id);
  }
  if (billing_month) {
    conditions.push('r.billing_month = ?');
    params.push(billing_month);
  }
  if (payment_method && payment_method !== 'ALL') {
    conditions.push('r.payment_method = ?');
    params.push(payment_method);
  }
  if (from) {
    conditions.push('r.payment_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('r.payment_date <= ?');
    params.push(to);
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(r.receipt_no LIKE ? OR s.full_name LIKE ? OR s.admission_no LIKE ?)');
    params.push(q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT r.*, s.full_name AS student_name, s.admission_no, s.class_name, s.section, s.roll_no, s.guardian_name, s.phone
    FROM receipts r
    JOIN students s ON s.id = r.student_id
    ${where}
    ORDER BY r.payment_date DESC, r.id DESC
  `).all(...params);

  return NextResponse.json(rows.map((r) => ({ ...r, items: JSON.parse(r.items_json) })));
}

export async function POST(request) {
  const body = await request.json();
  const {
    receipt_no,
    student_id,
    billing_month,
    payment_date,
    payment_method = 'Cash',
    items = [],
    discount = 0,
    remarks = '',
  } = body;

  if (!student_id || !billing_month || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      { error: 'Student, billing month, and at least one fee item are required.' },
      { status: 400 }
    );
  }

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(student_id);
  if (!student) return NextResponse.json({ error: 'Student not found.' }, { status: 404 });

  const cleanItems = items
    .filter((i) => i.label && Number(i.amount) > 0)
    .map((i) => ({ label: String(i.label).trim(), amount: Number(i.amount) }));

  if (cleanItems.length === 0) {
    return NextResponse.json(
      { error: 'At least one fee item with amount > 0 is required.' },
      { status: 400 }
    );
  }

  const subtotal = cleanItems.reduce((sum, i) => sum + i.amount, 0);
  const disc = Math.max(0, Number(discount) || 0);
  const total_amount = Math.max(0, subtotal - disc);
  const finalReceiptNo = (receipt_no && receipt_no.trim()) || generateNextReceiptNo();
  const finalDate = payment_date || new Date().toISOString().slice(0, 10);

  try {
    const result = db.prepare(`
      INSERT INTO receipts
      (receipt_no, student_id, billing_month, payment_date, payment_method, items_json, subtotal, discount, total_amount, remarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalReceiptNo,
      student_id,
      billing_month,
      finalDate,
      payment_method,
      JSON.stringify(cleanItems),
      subtotal,
      disc,
      total_amount,
      remarks.trim()
    );

    const created = db.prepare(`
      SELECT r.*, s.full_name AS student_name, s.admission_no, s.class_name, s.section, s.roll_no, s.guardian_name, s.phone, s.address
      FROM receipts r
      JOIN students s ON s.id = r.student_id
      WHERE r.id = ?
    `).get(result.lastInsertRowid);

    return NextResponse.json({ ...created, items: JSON.parse(created.items_json) }, { status: 201 });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return NextResponse.json({ error: 'Receipt number already exists.' }, { status: 409 });
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
