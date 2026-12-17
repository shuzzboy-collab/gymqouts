export type NavPageId =
  | 'overview'
  | 'members'
  | 'attendance'
  | 'receipts'
  | 'staff'
  | 'inventory'
  | 'sheets';

export type MembershipPlan = string;

export interface MembershipPlanConfig {
  id: string;
  name: string;
  durationDays: number;
  fee: number;
}

export type FeeStatus = 'Paid' | 'Due' | 'Overdue' | 'Expiring Soon';

export type MemberFilterTab = 'All' | 'Paid' | 'Due' | 'Overdue' | 'Expiring in 7 Days';

export type PaymentMethod =
  | 'Cash'
  | 'Bank Transfer'
  | 'JazzCash'
  | 'EasyPaisa';

export interface Member {
  id: string;
  memberCode: string;
  name: string;
  email: string;
  phone: string;
  pin: string; // 4-digit check-in PIN
  planId: string;
  plan: MembershipPlan;
  monthlyFee: number; // Standard/Total fee for compatibility
  totalFee: number;
  amountPaid: number;
  dueAmount: number; // Balance Due
  feeStatus: FeeStatus;
  joinedDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  lastCheckIn: string | null;
  active: boolean;
  trainerAssigned: string;
}

export type CheckInMethod = 'QR Scan' | 'Front Desk' | 'Member Pass';

export interface AttendanceRecord {
  id: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  plan: MembershipPlan;
  planStatus: FeeStatus;
  notes: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
  method: CheckInMethod;
  gate: string;
}

export interface MemberCheckInProfile {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  plan: MembershipPlan;
  feeStatus: FeeStatus;
  dueAmount: number;
  nextDueDate: string;
  active: boolean;
}

export interface FeeReceipt {
  id: string;
  receiptNo: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  memberPhone: string;
  plan: MembershipPlan;
  coverageStart: string;
  coverageEnd: string;
  standardFee: number;
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
  periodLabel: string;
  issuedBy: string;
  notes?: string;
}

export type StaffRole =
  | 'Head Coach'
  | 'Strength Trainer'
  | 'Conditioning Coach'
  | 'Personal Trainer'
  | 'Front Desk Lead'
  | 'Operations Manager';

export interface StaffMember {
  id: string;
  staffCode: string;
  name: string;
  role: StaffRole;
  email: string;
  phone: string;
  baseSalary: number;
  sessionRate: number;
  sessionsCompleted: number;
  shift: string;
  active: boolean;
}

export type PayslipStatus = 'Paid' | 'Pending';

export interface Payslip {
  id: string;
  payslipNo: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  staffPhone: string;
  role: StaffRole;
  monthLabel: string;
  baseSalary: number;
  sessionsCompleted: number;
  sessionRate: number;
  sessionCommission: number;
  bonus: number;
  deductions: number;
  netPay: number;
  status: PayslipStatus;
  generatedAt: string;
  paidAt: string | null;
  notes?: string;
}

export type InventoryCategory =
  | 'Supplements'
  | 'Gear'
  | 'Drinks'
  | 'Maintenance';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  reorderThreshold: number;
  unit: string;
  unitCost: number;
  retailPrice: number;
  supplier: string;
  lastUpdated: string;
}

export type SyncFrequency = 'Real-Time' | 'Hourly' | 'Daily at Midnight' | 'Manual Only';

export interface SheetTabMapping {
  entity: 'members' | 'attendance' | 'receipts' | 'staff' | 'inventory';
  label: string;
  tabName: string;
  enabled: boolean;
  lastRowCount: number;
}

export interface SheetsSyncLog {
  id: string;
  timestamp: string;
  trigger: 'Manual' | 'Scheduled' | 'Auto' | 'Test';
  status: 'Success' | 'Warning' | 'Error';
  rowsSynced: number;
  durationMs: number;
  summary: string;
  errorDetail?: string;
}

export interface SheetsSyncConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetName: string;
  serviceAccountEmail: string;
  hasWebhookUrl: boolean;
  webhookMask: string;
  serviceAccountConfigured: boolean;
  autoSyncEnabled: boolean;
  frequency: SyncFrequency;
  lastSyncAt: string | null;
  lastError: string | null;
  connectionStatus: 'Connected' | 'Needs Verification' | 'Error';
  mappings: SheetTabMapping[];
}

export interface GymState {
  gymName: string;
  receptionCode: string;
  plans: MembershipPlanConfig[];
  members: Member[];
  attendance: AttendanceRecord[];
  receipts: FeeReceipt[];
  staff: StaffMember[];
  payslips: Payslip[];
  inventory: InventoryItem[];
  sheetsConfig: SheetsSyncConfig;
  syncLogs: SheetsSyncLog[];
}
