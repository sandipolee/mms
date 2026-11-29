import { NextResponse } from 'next/server';
import { generateNextAdmissionNo } from '../../../../lib/db';

export async function GET() {
  return NextResponse.json({ admission_no: generateNextAdmissionNo() });
}
