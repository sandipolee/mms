export const STAFF_ROLES = [
  'Administrator',
  'Principal',
  'Accountant',
  'Receptionist',
  'Coordinator',
  'Teacher',
  'Staff',
] as const;

export type UserRole = (typeof STAFF_ROLES)[number];

export type DiscountType = 'None' | 'Percentage' | 'Fixed';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  is_archived?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolSettings {
  id: string;
  school_name: string;
  school_logo_url: string | null;
  address: string;
  phone: string;
  email: string;
  website: string | null;
  current_session_id: string | null;
  calendar_preference: 'BS' | 'AD';
  currency_symbol: string;
  receipt_prefix: string;
  next_receipt_number: number;
  report_card_header: string | null;
  report_card_footer: string | null;
  principal_name: string | null;
}

export interface SchoolClass {
  id: string;
  name: string;
  short_code: string;
  sort_order: number;
  capacity: number;
  class_teacher_id: string | null;
  description: string | null;
  class_teacher?: { id: string; full_name: string } | null;
}

export interface ParentRecord {
  id: string;
  father_name: string | null;
  mother_name: string | null;
  guardian_name: string;
  contact_number: string;
  email: string | null;
  occupation: string | null;
  address: string | null;
}

export interface StudentRecord {
  id: string;
  student_code: string;
  full_name: string;
  photo_url: string | null;
  dob_ad: string;
  gender: 'Male' | 'Female' | 'Other';
  address: string;
  admission_date_ad: string;
  previous_school: string | null;
  status: 'Active' | 'Inactive' | 'Transferred' | 'Graduated';
  scholarship_name: string | null;
  discount_type: DiscountType;
  discount_value: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrollmentRecord {
  id: string;
  student_id: string;
  class_id: string;
  academic_session_id: string;
  roll_number: number | null;
  status: 'Enrolled' | 'Promoted' | 'Transferred' | 'Completed';
  enrolled_at: string;
}

export interface FeeStructure {
  id: string;
  class_id: string;
  academic_session_id: string;
  monthly_tuition_fee: number;
  admission_fee: number;
  examination_fee: number;
  other_charges: number;
}

export type FeeCategoryType = 'Monthly' | 'Annual' | 'Admission' | 'Examination' | 'Other';
export type FeeFrequency = 'Recurring' | 'One-Time';

export interface FeeCategory {
  id: string;
  name: string;
  code: string;
  fee_type: FeeCategoryType;
  frequency: FeeFrequency;
  is_discountable: boolean;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface ClassFeeRate {
  id: string;
  academic_session_id: string;
  class_id: string;
  fee_category_id: string;
  amount: number;
  is_enabled: boolean;
}

export interface InvoiceLineItem {
  category_id?: string | null;
  code?: string | null;
  name: string;
  fee_type?: FeeCategoryType;
  amount: number;
  remarks?: string | null;
}

export type FinancialRecordStatus = 'Active' | 'Reversed' | 'Corrected';
export type InvoiceRecordStatus = 'Active' | 'Voided' | 'Corrected';

export type ReconciliationCorrectionType =
  | 'payment_amount'
  | 'payment_date'
  | 'payment_method'
  | 'payment_allocation'
  | 'duplicate_reversal'
  | 'invoice_correction'
  | 'invoice_void';

export interface FeeInvoice {
  id: string;
  invoice_number: string;
  invoice_title: string | null;
  student_id: string;
  class_id: string;
  academic_session_id: string;
  billing_month_bs: number;
  billing_year_bs: number;
  due_date: string;
  tuition_amount: number;
  admission_amount: number;
  exam_amount: number;
  other_amount: number;
  custom_charge_label: string | null;
  custom_charge_amount: number;
  line_items?: InvoiceLineItem[];
  advance_applied: number;
  discount_amount: number;
  scholarship_label: string | null;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: 'Unpaid' | 'Partial' | 'Paid' | 'Overdue';
  record_status?: InvoiceRecordStatus;
  reconciliation_reason?: string | null;
  reconciled_at?: string | null;
  reconciled_by?: string | null;
  remarks: string | null;
}

export interface FeePayment {
  id: string;
  receipt_number: string;
  invoice_id: string | null;
  payment_type: 'Invoice' | 'Advance';
  student_id: string;
  payment_date: string;
  amount_paid: number;
  advance_used?: number;
  payment_method: 'Cash' | 'QR / Digital' | 'Bank Transfer' | 'Cheque';
  reference_number: string | null;
  remarks: string | null;
  idempotency_key?: string | null;
  record_status?: FinancialRecordStatus;
  reconciled_from_payment_id?: string | null;
  reconciled_by_payment_id?: string | null;
  reconciliation_reason?: string | null;
  reconciled_at?: string | null;
  reconciled_by?: string | null;
}

export interface FeePaymentAllocation {
  id: string;
  payment_id: string;
  invoice_id: string;
  allocated_amount: number;
  advance_allocated: number;
  created_at?: string;
}

export interface FinancialReconciliation {
  id: string;
  entity_type: 'payment' | 'invoice';
  original_entity_id: string;
  replacement_entity_id: string | null;
  correction_type: ReconciliationCorrectionType;
  reason: string;
  original_snapshot: Record<string, unknown>;
  corrected_snapshot: Record<string, unknown>;
  idempotency_key?: string | null;
  performed_by: string;
  created_at: string;
}
