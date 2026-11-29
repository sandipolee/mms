import { NextResponse } from 'next/server';
import db from '../../../lib/db';

export async function GET() {
  const classes = db.prepare(`
    SELECT f.*,
      (SELECT COUNT(*) FROM students s WHERE s.class_name = f.class_name AND s.status = 'Active') AS active_students,
      (SELECT COUNT(*) FROM students s WHERE s.class_name = f.class_name) AS total_students
    FROM fee_structures f
    ORDER BY f.sort_order ASC
  `).all();
  return NextResponse.json(classes);
}
