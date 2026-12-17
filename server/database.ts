import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createInitialGymState } from '../src/data/seedData.ts';
import type {
  AttendanceRecord,
  FeeReceipt,
  GymState,
  InventoryItem,
  Member,
  MembershipPlanConfig,
  Payslip,
  SheetTabMapping,
  SheetsSyncConfig,
  SheetsSyncLog,
  StaffMember,
} from '../src/types/gym.ts';
import {
  ATTENDANCE_SHEET_TAB,
  DEFAULT_GOOGLE_SHEET_ID,
  DEFAULT_GOOGLE_SHEET_URL,
  FEE_PAYMENTS_SHEET_TAB,
  INVENTORY_CATEGORIES,
  buildGoogleSheetUrl,
  maskWebhookUrl,
} from '../src/utils/gymLogic.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'gymquots.db');

let dbInstance: DatabaseSync | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDataDir();
  const db = new DatabaseSync(DB_FILE);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      fee REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      member_code TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      pin TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      plan TEXT NOT NULL,
      monthly_fee REAL NOT NULL,
      total_fee REAL NOT NULL,
      amount_paid REAL NOT NULL,
      due_amount REAL NOT NULL,
      fee_status TEXT NOT NULL,
      joined_date TEXT NOT NULL,
      next_due_date TEXT NOT NULL,
      last_check_in TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      trainer_assigned TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      member_code TEXT NOT NULL,
      member_name TEXT NOT NULL,
      plan TEXT NOT NULL,
      plan_status TEXT NOT NULL,
      notes TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      date TEXT NOT NULL,
      method TEXT NOT NULL,
      gate TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY,
      receipt_no TEXT NOT NULL,
      member_id TEXT NOT NULL,
      member_name TEXT NOT NULL,
      member_code TEXT NOT NULL,
      member_phone TEXT NOT NULL,
      plan TEXT NOT NULL,
      coverage_start TEXT NOT NULL,
      coverage_end TEXT NOT NULL,
      standard_fee REAL NOT NULL,
      subtotal REAL NOT NULL,
      discount REAL NOT NULL,
      tax REAL NOT NULL,
      total_amount REAL NOT NULL,
      balance_due REAL NOT NULL,
      payment_method TEXT NOT NULL,
      paid_at TEXT NOT NULL,
      period_label TEXT NOT NULL,
      issued_by TEXT NOT NULL,
      notes TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      staff_code TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      base_salary REAL NOT NULL,
      session_rate REAL NOT NULL,
      sessions_completed INTEGER NOT NULL,
      shift TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payslips (
      id TEXT PRIMARY KEY,
      payslip_no TEXT NOT NULL,
      staff_id TEXT NOT NULL,
      staff_code TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      staff_phone TEXT NOT NULL,
      role TEXT NOT NULL,
      month_label TEXT NOT NULL,
      base_salary REAL NOT NULL,
      sessions_completed INTEGER NOT NULL,
      session_rate REAL NOT NULL,
      session_commission REAL NOT NULL,
      bonus REAL NOT NULL,
      deductions REAL NOT NULL,
      net_pay REAL NOT NULL,
      status TEXT NOT NULL,
      generated_at TEXT NOT NULL,
      paid_at TEXT,
      notes TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      reorder_threshold INTEGER NOT NULL,
      unit TEXT NOT NULL,
      unit_cost REAL NOT NULL,
      retail_price REAL NOT NULL,
      supplier TEXT NOT NULL,
      last_updated TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sheets_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      spreadsheet_id TEXT NOT NULL,
      spreadsheet_url TEXT NOT NULL,
      spreadsheet_name TEXT NOT NULL,
      service_account_email TEXT NOT NULL,
      auto_sync_enabled INTEGER NOT NULL DEFAULT 1,
      frequency TEXT NOT NULL,
      last_sync_at TEXT,
      last_error TEXT,
      connection_status TEXT NOT NULL,
      mappings_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS server_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      trigger TEXT NOT NULL,
      status TEXT NOT NULL,
      rows_synced INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      summary TEXT NOT NULL,
      error_detail TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  dbInstance = db;
  return db;
}

export function hasServiceAccountSecretsConfigured(): boolean {
  const jsonEnv = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '').trim();
  if (jsonEnv) {
    try {
      const parsed = JSON.parse(jsonEnv) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) return true;
    } catch {
      // Ignore invalid JSON
    }
  }
  const email = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '').trim();
  const key = (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '').trim();
  return Boolean(email && key);
}

export function getServerWebhookUrl(): string {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('google_sheets_webhook_url') as { value?: string } | undefined;
  if (row?.value && row.value.trim()) {
    return row.value.trim();
  }
  return (process.env.GOOGLE_SHEETS_WEBHOOK_URL ?? '').trim();
}

export function setServerWebhookUrl(url: string): void {
  const db = getDb();
  const trimmed = url.trim();
  if (!trimmed) {
    db.prepare('DELETE FROM server_secrets WHERE key = ?').run('google_sheets_webhook_url');
    return;
  }
  db.prepare(
    `INSERT INTO server_secrets (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run('google_sheets_webhook_url', trimmed);
}

function enrichSheetsConfig(raw: Omit<SheetsSyncConfig, 'hasWebhookUrl' | 'webhookMask' | 'serviceAccountConfigured'>): SheetsSyncConfig {
  const webhookUrl = getServerWebhookUrl();
  return {
    ...raw,
    hasWebhookUrl: Boolean(webhookUrl),
    webhookMask: webhookUrl ? maskWebhookUrl(webhookUrl) : '',
    serviceAccountConfigured: hasServiceAccountSecretsConfigured(),
  };
}

export function saveGymStateToDb(state: GymState): void {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run('gym_name', state.gymName);
    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run('reception_code', state.receptionCode);
    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run('schema_version', '2');

    db.exec(`
      DELETE FROM plans;
      DELETE FROM members;
      DELETE FROM attendance;
      DELETE FROM receipts;
      DELETE FROM staff;
      DELETE FROM payslips;
      DELETE FROM inventory;
      DELETE FROM sync_logs;
    `);

    const insertPlan = db.prepare(
      `INSERT INTO plans (id, name, duration_days, fee, sort_order) VALUES (?, ?, ?, ?, ?)`
    );
    state.plans.forEach((p, idx) => {
      insertPlan.run(p.id, p.name, p.durationDays, p.fee, idx);
    });

    const insertMember = db.prepare(
      `INSERT INTO members (
        id, member_code, name, email, phone, pin, plan_id, plan, monthly_fee, total_fee,
        amount_paid, due_amount, fee_status, joined_date, next_due_date, last_check_in,
        active, trainer_assigned, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.members.forEach((m, idx) => {
      insertMember.run(
        m.id,
        m.memberCode,
        m.name,
        m.email,
        m.phone,
        m.pin,
        m.planId,
        m.plan,
        m.monthlyFee,
        m.totalFee,
        m.amountPaid,
        m.dueAmount,
        m.feeStatus,
        m.joinedDate,
        m.nextDueDate,
        m.lastCheckIn ?? null,
        m.active ? 1 : 0,
        m.trainerAssigned,
        idx
      );
    });

    const insertAttendance = db.prepare(
      `INSERT INTO attendance (
        id, member_id, member_code, member_name, plan, plan_status, notes,
        timestamp, date, method, gate, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.attendance.forEach((a, idx) => {
      insertAttendance.run(
        a.id,
        a.memberId,
        a.memberCode,
        a.memberName,
        a.plan,
        a.planStatus,
        a.notes,
        a.timestamp,
        a.date,
        a.method,
        a.gate,
        idx
      );
    });

    const insertReceipt = db.prepare(
      `INSERT INTO receipts (
        id, receipt_no, member_id, member_name, member_code, member_phone, plan,
        coverage_start, coverage_end, standard_fee, subtotal, discount, tax,
        total_amount, balance_due, payment_method, paid_at, period_label, issued_by,
        notes, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.receipts.forEach((r, idx) => {
      insertReceipt.run(
        r.id,
        r.receiptNo,
        r.memberId,
        r.memberName,
        r.memberCode,
        r.memberPhone,
        r.plan,
        r.coverageStart,
        r.coverageEnd,
        r.standardFee,
        r.subtotal,
        r.discount,
        r.tax,
        r.totalAmount,
        r.balanceDue,
        r.paymentMethod,
        r.paidAt,
        r.periodLabel,
        r.issuedBy,
        r.notes ?? null,
        idx
      );
    });

    const insertStaff = db.prepare(
      `INSERT INTO staff (
        id, staff_code, name, role, email, phone, base_salary, session_rate,
        sessions_completed, shift, active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.staff.forEach((s, idx) => {
      insertStaff.run(
        s.id,
        s.staffCode,
        s.name,
        s.role,
        s.email,
        s.phone,
        s.baseSalary,
        s.sessionRate,
        s.sessionsCompleted,
        s.shift,
        s.active ? 1 : 0,
        idx
      );
    });

    const insertPayslip = db.prepare(
      `INSERT INTO payslips (
        id, payslip_no, staff_id, staff_code, staff_name, staff_phone, role,
        month_label, base_salary, sessions_completed, session_rate, session_commission,
        bonus, deductions, net_pay, status, generated_at, paid_at, notes, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.payslips.forEach((p, idx) => {
      insertPayslip.run(
        p.id,
        p.payslipNo,
        p.staffId,
        p.staffCode,
        p.staffName,
        p.staffPhone,
        p.role,
        p.monthLabel,
        p.baseSalary,
        p.sessionsCompleted,
        p.sessionRate,
        p.sessionCommission,
        p.bonus,
        p.deductions,
        p.netPay,
        p.status,
        p.generatedAt,
        p.paidAt ?? null,
        p.notes ?? null,
        idx
      );
    });

    const insertInventory = db.prepare(
      `INSERT INTO inventory (
        id, sku, name, category, quantity, reorder_threshold, unit,
        unit_cost, retail_price, supplier, last_updated, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.inventory.forEach((item, idx) => {
      insertInventory.run(
        item.id,
        item.sku,
        item.name,
        item.category,
        item.quantity,
        item.reorderThreshold,
        item.unit,
        item.unitCost,
        item.retailPrice,
        item.supplier,
        item.lastUpdated,
        idx
      );
    });

    db.prepare(
      `INSERT INTO sheets_config (
        id, spreadsheet_id, spreadsheet_url, spreadsheet_name, service_account_email,
        auto_sync_enabled, frequency, last_sync_at, last_error, connection_status, mappings_json
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        spreadsheet_id = excluded.spreadsheet_id,
        spreadsheet_url = excluded.spreadsheet_url,
        spreadsheet_name = excluded.spreadsheet_name,
        service_account_email = excluded.service_account_email,
        auto_sync_enabled = excluded.auto_sync_enabled,
        frequency = excluded.frequency,
        last_sync_at = excluded.last_sync_at,
        last_error = excluded.last_error,
        connection_status = excluded.connection_status,
        mappings_json = excluded.mappings_json`
    ).run(
      state.sheetsConfig.spreadsheetId,
      state.sheetsConfig.spreadsheetUrl,
      state.sheetsConfig.spreadsheetName,
      state.sheetsConfig.serviceAccountEmail,
      state.sheetsConfig.autoSyncEnabled ? 1 : 0,
      state.sheetsConfig.frequency,
      state.sheetsConfig.lastSyncAt ?? null,
      state.sheetsConfig.lastError ?? null,
      state.sheetsConfig.connectionStatus,
      JSON.stringify(state.sheetsConfig.mappings)
    );

    const insertSyncLog = db.prepare(
      `INSERT INTO sync_logs (
        id, timestamp, trigger, status, rows_synced, duration_ms, summary, error_detail, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    state.syncLogs.slice(0, 100).forEach((log, idx) => {
      insertSyncLog.run(
        log.id,
        log.timestamp,
        log.trigger,
        log.status,
        log.rowsSynced,
        log.durationMs,
        log.summary,
        log.errorDetail ?? null,
        idx
      );
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function loadGymStateFromDb(): GymState {
  const db = getDb();
  const metaRows = db.prepare('SELECT key, value FROM app_meta').all() as Array<{
    key: string;
    value: string;
  }>;
  const meta = new Map(metaRows.map((r) => [r.key, r.value]));

  const planRows = db.prepare('SELECT * FROM plans ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;
  const invRows = db.prepare('SELECT * FROM inventory ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;
  const sheetsRow = db.prepare('SELECT * FROM sheets_config WHERE id = 1').get() as Record<string, unknown> | undefined;

  const isSeededAndValid =
    meta.get('schema_version') === '2' &&
    planRows.length > 0 &&
    Boolean(sheetsRow) &&
    (invRows.length === 0 ||
      INVENTORY_CATEGORIES.includes(invRows[0].category as InventoryItem['category']));

  if (!isSeededAndValid) {
    const initial = createInitialGymState();
    saveGymStateToDb(initial);
    return refreshComputedSheetsState(initial);
  }

  const plans: MembershipPlanConfig[] = planRows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    durationDays: Number(r.duration_days),
    fee: Number(r.fee),
  }));

  const members: Member[] = (
    db.prepare('SELECT * FROM members ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    memberCode: String(r.member_code),
    name: String(r.name),
    email: String(r.email),
    phone: String(r.phone),
    pin: String(r.pin),
    planId: String(r.plan_id),
    plan: String(r.plan),
    monthlyFee: Number(r.monthly_fee),
    totalFee: Number(r.total_fee),
    amountPaid: Number(r.amount_paid),
    dueAmount: Number(r.due_amount),
    feeStatus: String(r.fee_status) as Member['feeStatus'],
    joinedDate: String(r.joined_date),
    nextDueDate: String(r.next_due_date),
    lastCheckIn: r.last_check_in ? String(r.last_check_in) : null,
    active: Number(r.active) === 1,
    trainerAssigned: String(r.trainer_assigned),
  }));

  const attendance: AttendanceRecord[] = (
    db.prepare('SELECT * FROM attendance ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    memberId: String(r.member_id),
    memberCode: String(r.member_code),
    memberName: String(r.member_name),
    plan: String(r.plan),
    planStatus: String(r.plan_status) as AttendanceRecord['planStatus'],
    notes: String(r.notes),
    timestamp: String(r.timestamp),
    date: String(r.date),
    method: String(r.method) as AttendanceRecord['method'],
    gate: String(r.gate),
  }));

  const receipts: FeeReceipt[] = (
    db.prepare('SELECT * FROM receipts ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    receiptNo: String(r.receipt_no),
    memberId: String(r.member_id),
    memberName: String(r.member_name),
    memberCode: String(r.member_code),
    memberPhone: String(r.member_phone),
    plan: String(r.plan),
    coverageStart: String(r.coverage_start),
    coverageEnd: String(r.coverage_end),
    standardFee: Number(r.standard_fee),
    subtotal: Number(r.subtotal),
    discount: Number(r.discount),
    tax: Number(r.tax),
    totalAmount: Number(r.total_amount),
    balanceDue: Number(r.balance_due),
    paymentMethod: String(r.payment_method) as FeeReceipt['paymentMethod'],
    paidAt: String(r.paid_at),
    periodLabel: String(r.period_label),
    issuedBy: String(r.issued_by),
    notes: r.notes ? String(r.notes) : undefined,
  }));

  const staff: StaffMember[] = (
    db.prepare('SELECT * FROM staff ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    staffCode: String(r.staff_code),
    name: String(r.name),
    role: String(r.role) as StaffMember['role'],
    email: String(r.email),
    phone: String(r.phone),
    baseSalary: Number(r.base_salary),
    sessionRate: Number(r.session_rate),
    sessionsCompleted: Number(r.sessions_completed),
    shift: String(r.shift),
    active: Number(r.active) === 1,
  }));

  const payslips: Payslip[] = (
    db.prepare('SELECT * FROM payslips ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    payslipNo: String(r.payslip_no),
    staffId: String(r.staff_id),
    staffCode: String(r.staff_code),
    staffName: String(r.staff_name),
    staffPhone: String(r.staff_phone),
    role: String(r.role) as Payslip['role'],
    monthLabel: String(r.month_label),
    baseSalary: Number(r.base_salary),
    sessionsCompleted: Number(r.sessions_completed),
    sessionRate: Number(r.session_rate),
    sessionCommission: Number(r.session_commission),
    bonus: Number(r.bonus),
    deductions: Number(r.deductions),
    netPay: Number(r.net_pay),
    status: String(r.status) as Payslip['status'],
    generatedAt: String(r.generated_at),
    paidAt: r.paid_at ? String(r.paid_at) : null,
    notes: r.notes ? String(r.notes) : undefined,
  }));

  const inventory: InventoryItem[] = invRows.map((r) => ({
    id: String(r.id),
    sku: String(r.sku),
    name: String(r.name),
    category: String(r.category) as InventoryItem['category'],
    quantity: Number(r.quantity),
    reorderThreshold: Number(r.reorder_threshold),
    unit: String(r.unit),
    unitCost: Number(r.unit_cost),
    retailPrice: Number(r.retail_price),
    supplier: String(r.supplier),
    lastUpdated: String(r.last_updated),
  }));

  let mappings: SheetTabMapping[] = [
    {
      entity: 'attendance',
      label: 'Attendance Check-Ins',
      tabName: ATTENDANCE_SHEET_TAB,
      enabled: true,
      lastRowCount: attendance.length,
    },
    {
      entity: 'receipts',
      label: 'Fee Structure & Payments',
      tabName: FEE_PAYMENTS_SHEET_TAB,
      enabled: true,
      lastRowCount: receipts.length,
    },
  ];
  try {
    const parsedMappings = JSON.parse(String(sheetsRow?.mappings_json ?? '[]')) as SheetTabMapping[];
    if (Array.isArray(parsedMappings) && parsedMappings.length > 0) {
      mappings = parsedMappings;
    }
  } catch {
    // fallback to default mappings
  }

  const spreadsheetId = String(sheetsRow?.spreadsheet_id || DEFAULT_GOOGLE_SHEET_ID);
  const spreadsheetUrl =
    String(sheetsRow?.spreadsheet_url || '') || buildGoogleSheetUrl(spreadsheetId) || DEFAULT_GOOGLE_SHEET_URL;

  const sheetsConfig = enrichSheetsConfig({
    spreadsheetId,
    spreadsheetUrl,
    spreadsheetName: String(sheetsRow?.spreadsheet_name || 'GymQuots'),
    serviceAccountEmail: String(sheetsRow?.service_account_email || ''),
    autoSyncEnabled: Number(sheetsRow?.auto_sync_enabled ?? 1) === 1,
    frequency: String(sheetsRow?.frequency || 'Real-Time') as SheetsSyncConfig['frequency'],
    lastSyncAt: sheetsRow?.last_sync_at ? String(sheetsRow.last_sync_at) : null,
    lastError: sheetsRow?.last_error ? String(sheetsRow.last_error) : null,
    connectionStatus: String(
      sheetsRow?.connection_status || 'Needs Verification'
    ) as SheetsSyncConfig['connectionStatus'],
    mappings,
  });

  const syncLogs: SheetsSyncLog[] = (
    db.prepare('SELECT * FROM sync_logs ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    timestamp: String(r.timestamp),
    trigger: String(r.trigger) as SheetsSyncLog['trigger'],
    status: String(r.status) as SheetsSyncLog['status'],
    rowsSynced: Number(r.rows_synced),
    durationMs: Number(r.duration_ms),
    summary: String(r.summary),
    errorDetail: r.error_detail ? String(r.error_detail) : undefined,
  }));

  return {
    gymName: meta.get('gym_name') || 'GymQuots Athletic Club',
    receptionCode: meta.get('reception_code') || 'GQ-RECEPTION-MAIN-01',
    plans,
    members,
    attendance,
    receipts,
    staff,
    payslips,
    inventory,
    sheetsConfig,
    syncLogs,
  };
}

export function refreshComputedSheetsState(state: GymState): GymState {
  return {
    ...state,
    sheetsConfig: enrichSheetsConfig({
      spreadsheetId: state.sheetsConfig.spreadsheetId,
      spreadsheetUrl: state.sheetsConfig.spreadsheetUrl,
      spreadsheetName: state.sheetsConfig.spreadsheetName,
      serviceAccountEmail: state.sheetsConfig.serviceAccountEmail,
      autoSyncEnabled: state.sheetsConfig.autoSyncEnabled,
      frequency: state.sheetsConfig.frequency,
      lastSyncAt: state.sheetsConfig.lastSyncAt,
      lastError: state.sheetsConfig.lastError,
      connectionStatus: state.sheetsConfig.connectionStatus,
      mappings: state.sheetsConfig.mappings,
    }),
  };
}
