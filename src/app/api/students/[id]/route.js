import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function GET(_request, { params }) {
  const { id } = await params;
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });

  const receipts = db
    .prepare('SELECT * FROM receipts WHERE student_id = ? ORDER BY payment_date DESC, id DESC')
    .all(id)
    .map((r) => ({ ...r, items: JSON.parse(r.items_json) }));

  return NextResponse.json({ ...student, receipts });
}

export async function PUT(request, { params }) {
  const { id } = await params;
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) return NextResponse.json({ error: 'Student not found' }, { status: 404 });

  const b = await request.json();
  try {
    db.prepare(`
      UPDATE students
      SET admission_no = ?, full_name = ?, class_name = ?, section = ?, roll_no = ?,
          dob = ?, gender = ?, guardian_name = ?, phone = ?, email = ?, address = ?,
          admission_date = ?, monthly_fee = ?, transport_opted = ?, status = ?, notes = ?
      WHERE id = ?
    `).run(
      b.admission_no ?? existing.admission_no,
      b.full_name ?? existing.full_name,
      b.class_name ?? existing.class_name,
      b.section ?? existing.section,
      b.roll_no !== undefined ? Number(b.roll_no) : existing.roll_no,
      b.dob ?? existing.dob,
      b.gender ?? existing.gender,
      b.guardian_name ?? existing.guardian_name,
      b.phone ?? existing.phone,
      b.email ?? existing.email,
      b.address ?? existing.address,
      b.admission_date ?? existing.admission_date,
      b.monthly_fee !== undefined ? Number(b.monthly_fee) : existing.monthly_fee,
      b.transport_opted !== undefined ? (b.transport_opted ? 1 : 0) : existing.transport_opted,
      b.status ?? existing.status,
      b.notes ?? existing.notes,
      id
    );

    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const result = db.prepare('DELETE FROM students WHERE id = ?').run(id);
  if (result.changes === 0) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
