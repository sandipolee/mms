import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function GET() {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const studentCounts = db.prepare(`
    SELECT
      COUNT(*) AS total_students,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active_students
    FROM students
  `).get();

  const revenueTotals = db.prepare(`
    SELECT
      COALESCE(SUM(total_amount), 0) AS total_collected,
      COUNT(*) AS total_receipts,
      COALESCE(SUM(CASE WHEN billing_month = ? THEN total_amount ELSE 0 END), 0) AS current_month_collected,
      SUM(CASE WHEN billing_month = ? THEN 1 ELSE 0 END) AS current_month_receipts
    FROM receipts
  `).get(currentMonth, currentMonth);

  const classBreakdown = db.prepare(`
    SELECT
      f.class_name,
      f.display_name,
      f.capacity,
      f.tuition_fee,
      COUNT(DISTINCT CASE WHEN s.status = 'Active' THEN s.id END) AS active_students,
      COALESCE(SUM(r.total_amount), 0) AS total_collected
    FROM fee_structures f
    LEFT JOIN students s ON s.class_name = f.class_name
    LEFT JOIN receipts r ON r.student_id = s.id
    GROUP BY f.class_name
    ORDER BY f.sort_order ASC
  `).all();

  const paidThisMonth = db.prepare(`
    SELECT COUNT(DISTINCT r.student_id) AS paid_count
    FROM receipts r
    JOIN students s ON s.id = r.student_id
    WHERE r.billing_month = ? AND s.status = 'Active'
  `).get(currentMonth);

  const recentReceipts = db.prepare(`
    SELECT r.*, s.full_name AS student_name, s.class_name, s.admission_no
    FROM receipts r
    JOIN students s ON s.id = r.student_id
    ORDER BY r.id DESC
    LIMIT 6
  `).all().map((r) => ({ ...r, items: JSON.parse(r.items_json) }));

  const monthlyTrend = db.prepare(`
    SELECT billing_month, SUM(total_amount) AS total, COUNT(*) AS count
    FROM receipts
    GROUP BY billing_month
    ORDER BY billing_month ASC
    LIMIT 6
  `).all();

  return NextResponse.json({
    currentMonth,
    totalStudents: studentCounts.total_students || 0,
    activeStudents: studentCounts.active_students || 0,
    paidThisMonth: paidThisMonth.paid_count || 0,
    pendingThisMonth: Math.max(0, (studentCounts.active_students || 0) - (paidThisMonth.paid_count || 0)),
    totalCollected: revenueTotals.total_collected || 0,
    totalReceipts: revenueTotals.total_receipts || 0,
    currentMonthCollected: revenueTotals.current_month_collected || 0,
    currentMonthReceipts: revenueTotals.current_month_receipts || 0,
    classBreakdown,
    recentReceipts,
    monthlyTrend,
  });
}
