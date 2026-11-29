import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const billingMonth = searchParams.get('billing_month') || new Date().toISOString().slice(0, 7);
  const className = searchParams.get('class_name');

  const conditions = ["s.status = 'Active'"];
  const params = [];
  if (className && className !== 'ALL') {
    conditions.push('s.class_name = ?');
    params.push(className);
  }

  const students = db.prepare(`
    SELECT s.*, f.transport_fee AS class_transport_fee, f.sort_order
    FROM students s
    JOIN fee_structures f ON f.class_name = s.class_name
    WHERE ${conditions.join(' AND ')}
    ORDER BY f.sort_order ASC, s.roll_no ASC, s.full_name ASC
  `).all(...params);

  const receipts = db.prepare(`
    SELECT student_id, SUM(total_amount) AS paid_amount, COUNT(*) AS receipt_count, MAX(receipt_no) AS latest_receipt_no, MAX(payment_date) AS payment_date
    FROM receipts
    WHERE billing_month = ?
    GROUP BY student_id
  `).all(billingMonth);

  const paidMap = new Map(receipts.map((r) => [r.student_id, r]));

  const rows = students.map((s) => {
    const expectedFee = Number(s.monthly_fee) + (s.transport_opted ? Number(s.class_transport_fee) : 0);
    const paid = paidMap.get(s.id);
    const paidAmount = paid ? Number(paid.paid_amount) : 0;
    return {
      id: s.id,
      admission_no: s.admission_no,
      full_name: s.full_name,
      class_name: s.class_name,
      section: s.section,
      roll_no: s.roll_no,
      guardian_name: s.guardian_name,
      phone: s.phone,
      expected_fee: expectedFee,
      paid_amount: paidAmount,
      balance: Math.max(0, expectedFee - paidAmount),
      status: paidAmount >= expectedFee ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid',
      latest_receipt_no: paid?.latest_receipt_no || null,
      payment_date: paid?.payment_date || null,
    };
  });

  return NextResponse.json({ billingMonth, rows });
}
