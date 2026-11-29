import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const class_name = searchParams.get('class_name');
  const payment_method = searchParams.get('payment_method');

  const conditions = [];
  const params = [];

  if (from) {
    conditions.push('r.payment_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('r.payment_date <= ?');
    params.push(to);
  }
  if (class_name && class_name !== 'ALL') {
    conditions.push('s.class_name = ?');
    params.push(class_name);
  }
  if (payment_method && payment_method !== 'ALL') {
    conditions.push('r.payment_method = ?');
    params.push(payment_method);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const receipts = db.prepare(`
    SELECT r.*, s.full_name AS student_name, s.class_name, s.admission_no
    FROM receipts r
    JOIN students s ON s.id = r.student_id
    ${where}
    ORDER BY r.payment_date DESC, r.id DESC
  `).all(...params).map((r) => ({ ...r, items: JSON.parse(r.items_json) }));

  let totalAmount = 0;
  let totalDiscount = 0;
  const byMethod = {};
  const byClass = {};
  const byCategory = {};

  for (const r of receipts) {
    totalAmount += r.total_amount;
    totalDiscount += r.discount;
    byMethod[r.payment_method] = (byMethod[r.payment_method] || 0) + r.total_amount;
    byClass[r.class_name] = (byClass[r.class_name] || 0) + r.total_amount;
    for (const item of r.items) {
      byCategory[item.label] = (byCategory[item.label] || 0) + item.amount;
    }
  }

  return NextResponse.json({
    count: receipts.length,
    totalAmount,
    totalDiscount,
    byMethod,
    byClass,
    byCategory,
    receipts,
  });
}
