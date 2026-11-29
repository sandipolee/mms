import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function initDb() {
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'mms.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fee_structures (
      class_name TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      tuition_fee REAL NOT NULL DEFAULT 0,
      admission_fee REAL NOT NULL DEFAULT 0,
      material_fee REAL NOT NULL DEFAULT 0,
      activity_fee REAL NOT NULL DEFAULT 0,
      transport_fee REAL NOT NULL DEFAULT 0,
      capacity INTEGER NOT NULL DEFAULT 30
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admission_no TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      section TEXT NOT NULL DEFAULT 'A',
      roll_no INTEGER,
      dob TEXT,
      gender TEXT DEFAULT 'Female',
      guardian_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      address TEXT,
      admission_date TEXT NOT NULL,
      monthly_fee REAL NOT NULL,
      transport_opted INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (class_name) REFERENCES fee_structures(class_name)
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT UNIQUE NOT NULL,
      student_id INTEGER NOT NULL,
      billing_month TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      remarks TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );
  `);

  const defaultSettings = {
    school_name: 'Little Sprouts Montessori School',
    tagline: 'Nurturing Curious Minds • PG to Class 1',
    school_address: '124 Blossom Lane, Montessori Park',
    school_phone: '+977-01-5550192',
    school_email: 'office@littlesprouts.edu',
    academic_year: '2026-2027',
    currency: 'Rs.',
    receipt_prefix: 'MMS-REC',
  };

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const defaultClasses = [
    ['PG', 'Play Group (PG)', 1, 2500, 5000, 1200, 500, 1000, 25],
    ['LKG', 'Lower KG (LKG)', 2, 3000, 6000, 1500, 600, 1000, 30],
    ['UKG', 'Upper KG (UKG)', 3, 3500, 6500, 1800, 700, 1000, 30],
    ['Class 1', 'Class One (1)', 4, 4200, 7500, 2200, 800, 1200, 35],
  ];

  const insertClass = db.prepare(`
    INSERT OR IGNORE INTO fee_structures
    (class_name, display_name, sort_order, tuition_fee, admission_fee, material_fee, activity_fee, transport_fee, capacity)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const row of defaultClasses) {
    insertClass.run(...row);
  }

  const { count } = db.prepare('SELECT COUNT(*) as count FROM students').get();
  if (count === 0) {
    const sampleStudents = [
      ['MMS-2026-001', 'Aarav Sharma', 'PG', 'A', 1, '2023-04-12', 'Male', 'Ramesh Sharma', '9841001122', 'ramesh@example.com', 'Lalitpur-3', '2026-04-05', 2500, 1, 'Active', 'Allergic to peanuts'],
      ['MMS-2026-002', 'Saanvi Thapa', 'PG', 'A', 2, '2023-06-20', 'Female', 'Anita Thapa', '9841002233', 'anita@example.com', 'Kathmandu-10', '2026-04-06', 2500, 0, 'Active', ''],
      ['MMS-2026-003', 'Vivaan Gurung', 'PG', 'A', 3, '2023-02-14', 'Male', 'Bikash Gurung', '9841003344', '', 'Bhaktapur-4', '2026-04-10', 2500, 1, 'Active', ''],
      ['MMS-2026-004', 'Ananya Adhikari', 'LKG', 'A', 1, '2022-05-08', 'Female', 'Suresh Adhikari', '9841004455', 'suresh@example.com', 'Lalitpur-5', '2026-04-02', 3000, 0, 'Active', ''],
      ['MMS-2026-005', 'Reyansh Karki', 'LKG', 'A', 2, '2022-08-19', 'Male', 'Meena Karki', '9841005566', '', 'Kathmandu-14', '2026-04-03', 3000, 1, 'Active', ''],
      ['MMS-2026-006', 'Diya Shrestha', 'LKG', 'B', 3, '2022-01-30', 'Female', 'Prakash Shrestha', '9841006677', 'prakash@example.com', 'Patan-2', '2026-04-12', 2700, 0, 'Active', '10% sibling discount'],
      ['MMS-2026-007', 'Kabir Basnet', 'UKG', 'A', 1, '2021-03-11', 'Male', 'Dipak Basnet', '9841007788', '', 'Kathmandu-4', '2026-04-01', 3500, 1, 'Active', ''],
      ['MMS-2026-008', 'Myra Joshi', 'UKG', 'A', 2, '2021-07-25', 'Female', 'Nisha Joshi', '9841008899', 'nisha@example.com', 'Lalitpur-1', '2026-04-04', 3500, 0, 'Active', ''],
      ['MMS-2026-009', 'Atharva Poudel', 'UKG', 'B', 3, '2021-11-02', 'Male', 'Kiran Poudel', '9841009900', '', 'Kathmandu-32', '2026-04-08', 3500, 0, 'Active', ''],
      ['MMS-2026-010', 'Ira Maharjan', 'Class 1', 'A', 1, '2020-04-17', 'Female', 'Sanjay Maharjan', '9841010011', 'sanjay@example.com', 'Kirtipur-2', '2026-04-01', 4200, 1, 'Active', ''],
      ['MMS-2026-011', 'Vihaan Rai', 'Class 1', 'A', 2, '2020-09-09', 'Male', 'Pemba Rai', '9841011122', '', 'Kathmandu-6', '2026-04-05', 4200, 0, 'Active', ''],
      ['MMS-2026-012', 'Kiara Tamang', 'Class 1', 'B', 3, '2020-02-22', 'Female', 'Dorje Tamang', '9841012233', '', 'Lalitpur-15', '2026-04-09', 4000, 1, 'Active', 'Scholarship Rs. 200'],
    ];

    const insertStudent = db.prepare(`
      INSERT INTO students
      (admission_no, full_name, class_name, section, roll_no, dob, gender, guardian_name, phone, email, address, admission_date, monthly_fee, transport_opted, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of sampleStudents) {
      insertStudent.run(...s);
    }

    const currentMonth = new Date().toISOString().slice(0, 7);
    const prevDate = new Date();
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonth = prevDate.toISOString().slice(0, 7);
    const today = new Date().toISOString().slice(0, 10);

    const sampleReceipts = [
      ['MMS-REC-0001', 1, prevMonth, `${prevMonth}-08`, 'Cash', JSON.stringify([{ label: 'Monthly Tuition (PG)', amount: 2500 }, { label: 'Transport Fee', amount: 1000 }]), 3500, 0, 3500, 'Paid on time'],
      ['MMS-REC-0002', 2, prevMonth, `${prevMonth}-10`, 'QR / Digital', JSON.stringify([{ label: 'Monthly Tuition (PG)', amount: 2500 }, { label: 'Montessori Material Fee', amount: 1200 }]), 3700, 0, 3700, ''],
      ['MMS-REC-0003', 4, prevMonth, `${prevMonth}-07`, 'Bank Transfer', JSON.stringify([{ label: 'Monthly Tuition (LKG)', amount: 3000 }]), 3000, 0, 3000, ''],
      ['MMS-REC-0004', 7, prevMonth, `${prevMonth}-09`, 'Cash', JSON.stringify([{ label: 'Monthly Tuition (UKG)', amount: 3500 }, { label: 'Transport Fee', amount: 1000 }]), 4500, 0, 4500, ''],
      ['MMS-REC-0005', 10, prevMonth, `${prevMonth}-05`, 'QR / Digital', JSON.stringify([{ label: 'Monthly Tuition (Class 1)', amount: 4200 }, { label: 'Transport Fee', amount: 1200 }]), 5400, 0, 5400, ''],
      ['MMS-REC-0006', 1, currentMonth, today, 'QR / Digital', JSON.stringify([{ label: 'Monthly Tuition (PG)', amount: 2500 }, { label: 'Transport Fee', amount: 1000 }]), 3500, 0, 3500, ''],
      ['MMS-REC-0007', 4, currentMonth, today, 'Cash', JSON.stringify([{ label: 'Monthly Tuition (LKG)', amount: 3000 }, { label: 'Activity Fee', amount: 600 }]), 3600, 0, 3600, ''],
      ['MMS-REC-0008', 8, currentMonth, today, 'Bank Transfer', JSON.stringify([{ label: 'Monthly Tuition (UKG)', amount: 3500 }]), 3500, 0, 3500, ''],
      ['MMS-REC-0009', 10, currentMonth, today, 'QR / Digital', JSON.stringify([{ label: 'Monthly Tuition (Class 1)', amount: 4200 }, { label: 'Transport Fee', amount: 1200 }]), 5400, 200, 5200, 'Early bird discount'],
    ];

    const insertReceipt = db.prepare(`
      INSERT INTO receipts
      (receipt_no, student_id, billing_month, payment_date, payment_method, items_json, subtotal, discount, total_amount, remarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of sampleReceipts) {
      insertReceipt.run(...r);
    }
  }

  return db;
}

function getDb() {
  if (!globalThis.__mmsDb) {
    globalThis.__mmsDb = initDb();
  }
  return globalThis.__mmsDb;
}

const db = new Proxy(
  {},
  {
    get(_target, prop) {
      const instance = getDb();
      const value = instance[prop];
      return typeof value === 'function' ? value.bind(instance) : value;
    },
  }
);

export function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function generateNextAdmissionNo() {
  const year = new Date().getFullYear();
  const rows = db.prepare('SELECT admission_no FROM students ORDER BY id DESC LIMIT 50').all();
  let maxNum = 0;
  for (const r of rows) {
    const match = r.admission_no.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `MMS-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextReceiptNo() {
  const settings = getSettingsMap();
  const prefix = settings.receipt_prefix || 'MMS-REC';
  const rows = db.prepare('SELECT receipt_no FROM receipts ORDER BY id DESC LIMIT 50').all();
  let maxNum = 0;
  for (const r of rows) {
    const match = r.receipt_no.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

export default db;
