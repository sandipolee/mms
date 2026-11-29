import { NextResponse } from 'next/server';
import db from '../../../../lib/db';

export async function PUT(request, { params }) {
  const { className: rawName } = await params;
  const className = decodeURIComponent(rawName);
  const body = await request.json();

  const existing = db.prepare('SELECT * FROM fee_structures WHERE class_name = ?').get(className);
  if (!existing) {
    return NextResponse.json({ error: 'Class not found' }, { status: 404 });
  }

  db.prepare(`
    UPDATE fee_structures
    SET display_name = ?,
        tuition_fee = ?,
        admission_fee = ?,
        material_fee = ?,
        activity_fee = ?,
        transport_fee = ?,
        capacity = ?
    WHERE class_name = ?
  `).run(
    body.display_name ?? existing.display_name,
    Number(body.tuition_fee ?? existing.tuition_fee),
    Number(body.admission_fee ?? existing.admission_fee),
    Number(body.material_fee ?? existing.material_fee),
    Number(body.activity_fee ?? existing.activity_fee),
    Number(body.transport_fee ?? existing.transport_fee),
    Number(body.capacity ?? existing.capacity),
    className
  );

  const updated = db.prepare('SELECT * FROM fee_structures WHERE class_name = ?').get(className);
  return NextResponse.json(updated);
}
