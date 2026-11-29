import { z } from 'zod';

export const studentFormSchema = z.object({
  student_code: z.string().min(3, 'Student ID is required'),
  full_name: z.string().min(2, 'Full name is required'),
  photo_url: z.string().optional().or(z.literal('')),
  dob_ad: z.string().min(10, 'Date of birth is required'),
  gender: z.enum(['Male', 'Female', 'Other']),
  address: z.string().min(2, 'Address is required'),
  admission_date_ad: z.string().min(10, 'Admission date is required'),
  class_id: z.string().uuid('Select a class'),
  academic_session_id: z.string().uuid('Select an academic session'),
  roll_number: z.string().optional().or(z.literal('')),
  previous_school: z.string().optional().or(z.literal('')),
  status: z.enum(['Active', 'Inactive', 'Transferred', 'Graduated']),
  notes: z.string().optional().or(z.literal('')),
  // Parent / Guardian
  father_name: z.string().optional().or(z.literal('')),
  mother_name: z.string().optional().or(z.literal('')),
  guardian_name: z.string().min(2, 'Guardian name is required'),
  contact_number: z.string().min(7, 'Valid contact number is required'),
  parent_email: z.string().email('Invalid email').optional().or(z.literal('')),
  occupation: z.string().optional().or(z.literal('')),
  parent_address: z.string().optional().or(z.literal('')),
});

export type StudentFormValues = z.infer<typeof studentFormSchema>;

export const classFormSchema = z.object({
  name: z.string().min(2, 'Class name is required'),
  short_code: z.string().min(1, 'Short code is required').max(10),
  sort_order: z.coerce.number().int().min(1),
  capacity: z.coerce.number().int().min(1).max(200),
  class_teacher_id: z.string().optional().or(z.literal('')),
  description: z.string().optional().or(z.literal('')),
});

export const feeStructureSchema = z.object({
  class_id: z.string().uuid(),
  academic_session_id: z.string().uuid(),
  monthly_tuition_fee: z.coerce.number().min(0),
  admission_fee: z.coerce.number().min(0),
  examination_fee: z.coerce.number().min(0),
  other_charges: z.coerce.number().min(0),
});

export const paymentSchema = z.object({
  invoice_id: z.string().uuid(),
  amount_paid: z.coerce.number().positive('Amount must be greater than 0'),
  payment_date: z.string().min(10),
  payment_method: z.enum(['Cash', 'QR / Digital', 'Bank Transfer', 'Cheque']),
  reference_number: z.string().optional().or(z.literal('')),
  remarks: z.string().optional().or(z.literal('')),
});

export const examSchema = z.object({
  name: z.string().min(2, 'Exam name is required'),
  exam_type: z.string().min(2),
  class_id: z.string().uuid('Select a class'),
  academic_session_id: z.string().uuid('Select a session'),
  start_date: z.string().min(10),
  end_date: z.string().min(10),
  grading_system: z.enum(['Marks', 'Grade', 'Both']),
  is_published: z.boolean().default(false),
});

export const subjectSchema = z.object({
  class_id: z.string().uuid('Select a class'),
  name: z.string().min(2, 'Subject name is required'),
  code: z.string().min(1, 'Subject code is required'),
  full_marks: z.coerce.number().positive(),
  pass_marks: z.coerce.number().min(0),
  sort_order: z.coerce.number().int().min(1),
});

export const schoolSettingsSchema = z.object({
  school_name: z.string().min(2),
  school_logo_url: z.string().optional().or(z.literal('')),
  address: z.string().min(2),
  phone: z.string().min(5),
  email: z.string().email(),
  website: z.string().optional().or(z.literal('')),
  current_session_id: z.string().optional().or(z.literal('')),
  calendar_preference: z.enum(['BS', 'AD']),
  currency_symbol: z.string().min(1),
  receipt_prefix: z.string().min(1),
  next_receipt_number: z.coerce.number().int().min(1),
  report_card_header: z.string().optional().or(z.literal('')),
  report_card_footer: z.string().optional().or(z.literal('')),
  principal_name: z.string().optional().or(z.literal('')),
});
