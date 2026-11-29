import { NextResponse } from 'next/server';
import { generateNextReceiptNo } from '../../../../lib/db';

export async function GET() {
  return NextResponse.json({ receipt_no: generateNextReceiptNo() });
}
