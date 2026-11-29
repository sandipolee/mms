import { NextResponse } from 'next/server';
import db, { getSettingsMap } from '../../../lib/db';

export async function GET() {
  return NextResponse.json(getSettingsMap());
}

export async function PUT(request) {
  const updates = (await request.json().catch(() => ({}))) || {};
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && v !== null) {
      upsert.run(k, String(v));
    }
  }
  return NextResponse.json(getSettingsMap());
}
