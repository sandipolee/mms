import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function GET(_request, { params }) {
  const { id } = await params;
  const row = db.prepare(`
    SELECT r.*, s.full_name AS student_name, s.admission_no, s.class_name, s.section, s.roll_no, s.guardian_name, s.phone, s.address
    FROM receipts r
    JOIN students s ON s.id = r.student_id
    WHERE r.id = ?
  `).get(id);
  if (!row) return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  return NextResponse.json({ ...row, items: JSON.parse(row.items_json) });
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const result = db.prepare('DELETE FROM receipts WHERE id = ?').run(id);
  if (result.changes === 0) return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
