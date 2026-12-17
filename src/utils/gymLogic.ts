import type {
  AttendanceRecord,
  FeeReceipt,
  FeeStatus,
  GymState,
  InventoryCategory,
  InventoryItem,
  Member,
  MemberFilterTab,
  MembershipPlan,
  PaymentMethod,
} from '../types/gym';

export type StockLevel = 'Optimal' | 'Low Stock' | 'Out of Stock';

export const INVENTORY_CATEGORIES: readonly InventoryCategory[] = [
  'Supplements',
  'Gear',
  'Drinks',
  'Maintenance',
];

export function isInventoryLowStock(
  item: Pick<InventoryItem, 'quantity' | 'reorderThreshold'>
): boolean {
  return item.quantity <= item.reorderThreshold;
}

export function getInventoryStockStatus(
  item: Pick<InventoryItem, 'quantity' | 'reorderThreshold'>
): StockLevel {
  if (item.quantity <= 0) {
    return 'Out of Stock';
  }
  if (item.quantity <= item.reorderThreshold) {
    return 'Low Stock';
  }
  return 'Optimal';
}

export interface InventorySummary {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalCostValue: number;
  potentialRetailValue: number;
}

export function computeInventorySummary(inventory: InventoryItem[]): InventorySummary {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalCostValue = 0;
  let potentialRetailValue = 0;

  for (const item of inventory) {
    totalUnits += item.quantity;
    if (isInventoryLowStock(item)) {
      lowStockCount += 1;
    }
    if (item.quantity <= 0) {
      outOfStockCount += 1;
    }
    totalCostValue += item.quantity * item.unitCost;
    potentialRetailValue += item.quantity * (item.retailPrice > 0 ? item.retailPrice : 0);
  }

  return {
    totalSkus: inventory.length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    totalCostValue: Math.round(totalCostValue * 100) / 100,
    potentialRetailValue: Math.round(potentialRetailValue * 100) / 100,
  };
}

export function filterInventoryItems(
  inventory: InventoryItem[],
  options: {
    category: 'All' | InventoryCategory;
    lowStockOnly: boolean;
    search: string;
  }
): InventoryItem[] {
  const q = options.search.trim().toLowerCase();
  return inventory.filter((item) => {
    if (options.category !== 'All' && item.category !== options.category) {
      return false;
    }
    if (options.lowStockOnly && !isInventoryLowStock(item)) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.supplier.toLowerCase().includes(q)
    );
  });
}

export function applyInventoryStockDelta(
  currentQuantity: number,
  delta: number
): { ok: true; nextQuantity: number } | { ok: false; error: string } {
  const safeDelta = Math.trunc(delta);
  if (!Number.isFinite(safeDelta) || safeDelta === 0) {
    return { ok: false, error: 'Enter a valid non-zero quantity.' };
  }
  const nextQuantity = currentQuantity + safeDelta;
  if (nextQuantity < 0) {
    return {
      ok: false,
      error: `Cannot deduct ${Math.abs(safeDelta)} units; only ${currentQuantity} currently in stock.`,
    };
  }
  return { ok: true, nextQuantity };
}

export function generateNextInventorySku(
  inventory: Array<Pick<InventoryItem, 'sku'>>,
  category: InventoryCategory
): string {
  const prefixMap: Record<InventoryCategory, string> = {
    Supplements: 'SUP',
    Gear: 'GER',
    Drinks: 'DRK',
    Maintenance: 'MNT',
  };
  const prefix = prefixMap[category] ?? 'INV';
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(?:[A-Z]+-)?(\\d+)$`, 'i');
  for (const item of inventory) {
    const match = regex.exec(item.sku.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return dateISO;
  }
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysISO(targetISO: string, baseISO: string): number {
  const tParts = targetISO.split('-').map(Number);
  const bParts = baseISO.split('-').map(Number);
  if (
    tParts.length !== 3 ||
    bParts.length !== 3 ||
    tParts.some(Number.isNaN) ||
    bParts.some(Number.isNaN)
  ) {
    return 0;
  }
  const tUtc = Date.UTC(tParts[0], tParts[1] - 1, tParts[2]);
  const bUtc = Date.UTC(bParts[0], bParts[1] - 1, bParts[2]);
  return Math.round((tUtc - bUtc) / (1000 * 60 * 60 * 24));
}

export function isExpiringWithinDays(
  nextDueDate: string,
  todayISO: string,
  days = 7
): boolean {
  const diff = diffDaysISO(nextDueDate, todayISO);
  return diff >= 0 && diff <= days;
}

export function computeMemberFeeStatus(
  totalFee: number,
  amountPaid: number,
  nextDueDate: string,
  todayISO: string
): FeeStatus {
  const balanceDue = Math.max(0, totalFee - amountPaid);
  const daysLeft = diffDaysISO(nextDueDate, todayISO);

  if (balanceDue > 0) {
    return daysLeft < 0 ? 'Overdue' : 'Due';
  }
  if (daysLeft < 0) {
    return 'Overdue';
  }
  if (daysLeft <= 7) {
    return 'Expiring Soon';
  }
  return 'Paid';
}

export function generateNextMemberCode(members: Array<Pick<Member, 'memberCode'>>): string {
  let maxNum = 1000;
  for (const m of members) {
    const match = /^GQ-(\d+)$/i.exec(m.memberCode.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `GQ-${maxNum + 1}`;
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function generateFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export interface PaymentApplicationResult {
  totalFee: number;
  amountPaid: number;
  dueAmount: number;
  nextDueDate: string;
  feeStatus: FeeStatus;
  chargedCash: number;
  appliedDiscount: number;
}

export function applyMemberPayment(params: {
  member: Pick<Member, 'totalFee' | 'amountPaid' | 'dueAmount' | 'nextDueDate'>;
  amountPaidInput: number;
  discountInput: number;
  durationDays: number;
  todayISO: string;
}): PaymentApplicationResult {
  const { member, amountPaidInput, discountInput, durationDays, todayISO } = params;
  const chargedCash = Math.max(0, Math.round(amountPaidInput * 100) / 100);
  const appliedDiscount = Math.max(0, Math.round(discountInput * 100) / 100);
  const effectiveCredit = chargedCash + appliedDiscount;

  // If member has an outstanding balance, apply payment toward balance.
  // If member already has 0 balance (e.g. Paid / Expiring Soon renewal), reset cycle to new plan fee.
  let newTotalFee = Math.max(0, member.totalFee);
  let newAmountPaid = Math.max(0, member.amountPaid);
  let newDueAmount = Math.max(0, newTotalFee - newAmountPaid);
  let nextDueDate = member.nextDueDate;

  if (newDueAmount > 0) {
    newAmountPaid = Math.min(newTotalFee, Math.round((newAmountPaid + effectiveCredit) * 100) / 100);
    newDueAmount = Math.max(0, Math.round((newTotalFee - newAmountPaid) * 100) / 100);
    if (newDueAmount === 0) {
      const anchor = member.nextDueDate > todayISO ? member.nextDueDate : todayISO;
      nextDueDate = addDaysISO(anchor, Math.max(1, durationDays));
    }
  } else {
    // Renewal payment on an already-paid or expiring-soon membership
    newTotalFee = Math.max(newTotalFee, effectiveCredit);
    newAmountPaid = newTotalFee;
    newDueAmount = 0;
    const anchor = member.nextDueDate > todayISO ? member.nextDueDate : todayISO;
    nextDueDate = addDaysISO(anchor, Math.max(1, durationDays));
  }

  const feeStatus = computeMemberFeeStatus(newTotalFee, newAmountPaid, nextDueDate, todayISO);

  return {
    totalFee: newTotalFee,
    amountPaid: newAmountPaid,
    dueAmount: newDueAmount,
    nextDueDate,
    feeStatus,
    chargedCash,
    appliedDiscount,
  };
}

export interface DashboardMetrics {
  activeMembers: number;
  totalMembers: number;
  todayCheckIns: number;
  paidRevenue: number;
  dueRevenue: number;
  collectionRate: number;
  lowStockItems: InventoryItem[];
  lowStockCount: number;
  pendingPayslipsCount: number;
}

export function computeDashboardMetrics(state: GymState, todayDate: string): DashboardMetrics {
  const activeMembersList = state.members.filter((m) => m.active);
  const activeMembers = activeMembersList.length;
  const totalMembers = state.members.length;

  const todayCheckIns = state.attendance.filter((a) => a.date === todayDate).length;

  const paidRevenue = state.receipts.reduce((sum, r) => sum + r.totalAmount, 0);
  const dueRevenue = state.members
    .filter((m) => m.dueAmount > 0 || m.feeStatus === 'Due' || m.feeStatus === 'Overdue')
    .reduce((sum, m) => sum + m.dueAmount, 0);

  const totalExpected = paidRevenue + dueRevenue;
  const collectionRate = totalExpected > 0 ? Math.round((paidRevenue / totalExpected) * 100) : 100;

  const lowStockItems = state.inventory
    .filter((item) => getInventoryStockStatus(item) !== 'Optimal')
    .sort((a, b) => a.quantity - b.quantity);

  const pendingPayslipsCount = state.payslips.filter((p) => p.status === 'Pending').length;

  return {
    activeMembers,
    totalMembers,
    todayCheckIns,
    paidRevenue,
    dueRevenue,
    collectionRate,
    lowStockItems,
    lowStockCount: lowStockItems.length,
    pendingPayslipsCount,
  };
}

export interface DailyAttendancePoint {
  date: string;
  label: string;
  count: number;
}

export function computeAttendanceTrend(
  attendance: AttendanceRecord[],
  dates: Array<{ date: string; label: string }>
): DailyAttendancePoint[] {
  const counts = new Map<string, number>();
  for (const record of attendance) {
    counts.set(record.date, (counts.get(record.date) ?? 0) + 1);
  }
  return dates.map((d) => ({
    date: d.date,
    label: d.label,
    count: counts.get(d.date) ?? 0,
  }));
}

export const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

export function findRecentDuplicateCheckIn(
  attendance: Array<Pick<AttendanceRecord, 'id' | 'memberId' | 'timestamp' | 'date' | 'notes'>>,
  memberId: string,
  now = new Date(),
  windowMs = THREE_HOURS_MS
): Pick<AttendanceRecord, 'id' | 'memberId' | 'timestamp' | 'date' | 'notes'> | null {
  const nowMs = now.getTime();
  let newestMatch: Pick<AttendanceRecord, 'id' | 'memberId' | 'timestamp' | 'date' | 'notes'> | null =
    null;
  let newestMs = -Infinity;

  for (const rec of attendance) {
    if (rec.memberId !== memberId) continue;
    const recMs = new Date(rec.timestamp).getTime();
    if (Number.isNaN(recMs)) continue;
    const elapsedMs = nowMs - recMs;
    if (elapsedMs >= 0 && elapsedMs < windowMs && recMs > newestMs) {
      newestMs = recMs;
      newestMatch = rec;
    }
  }
  return newestMatch;
}

export function formatRemainingCooldown(
  lastTimestamp: string,
  now = new Date(),
  windowMs = THREE_HOURS_MS
): string {
  const recMs = new Date(lastTimestamp).getTime();
  if (Number.isNaN(recMs)) return '3h';
  const remainingMs = Math.max(0, windowMs - (now.getTime() - recMs));
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(1, minutes)}m`;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function matchMemberForCheckIn<
  T extends { memberCode: string; phone: string; pin: string },
>(members: T[], identifier: string, pin: string): T | null {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPin = pin.trim();
  if (!cleanId || !isValidFourDigitPin(cleanPin)) {
    return null;
  }

  const inputDigits = normalizePhoneDigits(cleanId);

  return (
    members.find((m) => {
      if (m.pin !== cleanPin) return false;
      if (m.memberCode.toLowerCase() === cleanId) return true;
      if (m.phone.trim().toLowerCase() === cleanId) return true;
      if (inputDigits.length >= 7) {
        const memberDigits = normalizePhoneDigits(m.phone);
        if (
          memberDigits === inputDigits ||
          (memberDigits.length >= 10 &&
            inputDigits.length >= 10 &&
            memberDigits.slice(-10) === inputDigits.slice(-10))
        ) {
          return true;
        }
      }
      return false;
    }) ?? null
  );
}

export function deriveAttendanceCheckInNote(
  feeStatus: FeeStatus,
  dueAmount: number,
  customNote?: string
): string {
  const trimmed = (customNote ?? '').trim();
  const hasFeeDue = dueAmount > 0 || feeStatus === 'Due' || feeStatus === 'Overdue';
  if (hasFeeDue) {
    return trimmed ? `Checked In (Fee Due) — ${trimmed}` : 'Checked In (Fee Due)';
  }
  return trimmed || 'Checked In';
}

export function filterAttendanceRecords<
  T extends {
    date: string;
    memberCode: string;
    memberName: string;
    plan: string;
    planStatus: FeeStatus;
    notes: string;
    gate: string;
  },
>(attendance: T[], dateFilter: string, search: string): T[] {
  const q = search.trim().toLowerCase();
  return attendance.filter((rec) => {
    if (dateFilter && dateFilter !== 'all' && rec.date !== dateFilter) {
      return false;
    }
    if (!q) return true;
    return (
      rec.memberName.toLowerCase().includes(q) ||
      rec.memberCode.toLowerCase().includes(q) ||
      rec.plan.toLowerCase().includes(q) ||
      rec.planStatus.toLowerCase().includes(q) ||
      rec.notes.toLowerCase().includes(q) ||
      rec.gate.toLowerCase().includes(q)
    );
  });
}

export function filterMembers<
  T extends {
    name: string;
    memberCode: string;
    email: string;
    phone: string;
    pin: string;
    feeStatus: FeeStatus;
    plan: MembershipPlan;
    nextDueDate: string;
  },
>(
  members: T[],
  search: string,
  statusFilter: MemberFilterTab,
  planFilter: 'All' | MembershipPlan,
  todayISO = getLocalTodayISO()
): T[] {
  const query = search.trim().toLowerCase();
  return members.filter((member) => {
    if (statusFilter === 'Expiring in 7 Days') {
      if (!isExpiringWithinDays(member.nextDueDate, todayISO, 7)) {
        return false;
      }
    } else if (statusFilter !== 'All' && member.feeStatus !== statusFilter) {
      return false;
    }

    if (planFilter !== 'All' && member.plan !== planFilter) {
      return false;
    }

    if (!query) {
      return true;
    }
    return (
      member.name.toLowerCase().includes(query) ||
      member.memberCode.toLowerCase().includes(query) ||
      member.phone.toLowerCase().includes(query) ||
      member.email.toLowerCase().includes(query) ||
      member.plan.toLowerCase().includes(query) ||
      member.pin.includes(query)
    );
  });
}

export interface PayslipCalculation {
  baseSalary: number;
  sessionCommission: number;
  bonus: number;
  deductions: number;
  netPay: number;
}

export function calculatePayslipTotals(
  baseSalary: number,
  sessionsCompleted: number,
  sessionRate: number,
  bonus = 0,
  deductions = 0
): PayslipCalculation {
  const safeBase = Math.max(0, Math.round(baseSalary * 100) / 100);
  const safeSessions = Math.max(0, Math.floor(sessionsCompleted));
  const safeRate = Math.max(0, Math.round(sessionRate * 100) / 100);
  const safeBonus = Math.max(0, Math.round(bonus * 100) / 100);
  const safeDeductions = Math.max(0, Math.round(deductions * 100) / 100);

  const sessionCommission = Math.round(safeSessions * safeRate * 100) / 100;
  const netPay = Math.max(
    0,
    Math.round((safeBase + sessionCommission + safeBonus - safeDeductions) * 100) / 100
  );

  return {
    baseSalary: safeBase,
    sessionCommission,
    bonus: safeBonus,
    deductions: safeDeductions,
    netPay,
  };
}

export function calculateReceiptTotals(
  subtotal: number,
  discount = 0,
  taxRate = 0
): {
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
} {
  const safeSub = Math.max(0, Math.round(subtotal * 100) / 100);
  const safeDiscount = Math.min(safeSub, Math.max(0, Math.round(discount * 100) / 100));
  const taxable = Math.max(0, safeSub - safeDiscount);
  const tax = Math.round(taxable * Math.max(0, taxRate) * 100) / 100;
  const totalAmount = Math.round((taxable + tax) * 100) / 100;
  return {
    subtotal: safeSub,
    discount: safeDiscount,
    tax,
    totalAmount,
  };
}

export function generateNextReceiptNo(
  receipts: Array<Pick<FeeReceipt, 'receiptNo'>>,
  year = new Date().getFullYear()
): string {
  let maxSeq = 0;
  const pattern = new RegExp(`^GQ-FEE-${year}-(\\d+)$`, 'i');
  for (const r of receipts) {
    const match = pattern.exec(r.receiptNo.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return `GQ-FEE-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateNextStaffCode(staffList: Array<{ staffCode: string }>): string {
  let maxNum = 0;
  for (const s of staffList) {
    const match = /^STF-(\d+)$/i.exec(s.staffCode.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `STF-${String(maxNum + 1).padStart(2, '0')}`;
}

export function generateNextPayslipNo(
  payslips: Array<{ payslipNo: string }>,
  year = new Date().getFullYear()
): string {
  let maxSeq = 1200;
  const pattern = new RegExp(`^GQ-PAY-${year}-(\\d+)$`, 'i');
  for (const p of payslips) {
    const match = pattern.exec(p.payslipNo.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return `GQ-PAY-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function buildFeeReceipt(params: {
  id: string;
  receiptNo: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  memberPhone?: string;
  plan: MembershipPlan;
  coverageStart?: string;
  coverageEnd?: string;
  standardFee?: number;
  amount: number;
  discount?: number;
  balanceDue?: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
  periodLabel: string;
  issuedBy: string;
  notes?: string;
}): FeeReceipt {
  const totals = calculateReceiptTotals(params.amount, params.discount ?? 0, 0);
  const paidDateISO = params.paidAt.slice(0, 10);
  return {
    id: params.id,
    receiptNo: params.receiptNo,
    memberId: params.memberId,
    memberName: params.memberName,
    memberCode: params.memberCode,
    memberPhone: params.memberPhone ?? '',
    plan: params.plan,
    coverageStart: params.coverageStart ?? paidDateISO,
    coverageEnd: params.coverageEnd ?? paidDateISO,
    standardFee: params.standardFee ?? totals.subtotal,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    totalAmount: totals.totalAmount,
    balanceDue: Math.max(0, Math.round((params.balanceDue ?? 0) * 100) / 100),
    paymentMethod: params.paymentMethod,
    paidAt: params.paidAt,
    periodLabel: params.periodLabel,
    issuedBy: params.issuedBy,
    notes: params.notes,
  };
}

export function buildReceiptWhatsAppUrl(receipt: FeeReceipt, gymName: string): string {
  const digits = normalizePhoneDigits(receipt.memberPhone || '');
  const coverage = `${formatShortDate(receipt.coverageStart)} - ${formatShortDate(receipt.coverageEnd)}`;
  const lines = [
    `*${gymName} — Official Fee Receipt*`,
    `Receipt No: ${receipt.receiptNo}`,
    `Member: ${receipt.memberName} (${receipt.memberCode})`,
    `Plan: ${receipt.plan}`,
    `Coverage: ${coverage}`,
    `Standard Fee: ${formatCurrency(receipt.standardFee)}`,
    `Discount: ${formatCurrency(receipt.discount)}`,
    `Amount Paid: ${formatCurrency(receipt.totalAmount)}`,
    `Balance Due: ${formatCurrency(receipt.balanceDue)}`,
    `Payment Method: ${receipt.paymentMethod}`,
    `Date: ${formatShortDate(receipt.paidAt)}`,
    ``,
    `GymQuots — Powered by GoMet Digital Marketing Agency`,
  ];
  const encodedText = encodeURIComponent(lines.join('\n'));
  return digits.length >= 7
    ? `https://wa.me/${digits}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatShortDate(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    return utcDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrDate;
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeOnly(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getLocalTodayISO(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRecentWeekDates(now = new Date()): Array<{ date: string; label: string }> {
  const result: Array<{ date: string; label: string }> = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const date = getLocalTodayISO(d);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    result.push({ date, label });
  }
  return result;
}

export const DEFAULT_GOOGLE_SHEET_ID = '1hdEzT423cCZojchx65K1urm_zAP6_ugWjb_fjw8vk3Q';
export const DEFAULT_GOOGLE_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1hdEzT423cCZojchx65K1urm_zAP6_ugWjb_fjw8vk3Q/edit';
export const ATTENDANCE_SHEET_TAB = 'Attendance';
export const FEE_PAYMENTS_SHEET_TAB = 'Fee_Structure_And_Payments';
export const PROTECTED_SHEET_TABS = ['Dashboard'] as const;

export const ATTENDANCE_SHEET_HEADERS = [
  'Date',
  'Time',
  'Member ID',
  'Member Name',
  'Membership Status',
  'Check-In Note',
] as const;

export const FEE_PAYMENTS_SHEET_HEADERS = [
  'Receipt #',
  'Member ID',
  'Member Name',
  'Phone',
  'Plan Name',
  'Join Date',
  'Valid Until (Due Date)',
  'Standard Fee',
  'Discount',
  'Amount Paid',
  'Balance Due',
  'Payment Status',
  'Membership Alert',
  'Payment Method',
  'Payment Date',
] as const;

export function extractGoogleSheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(trimmed);
  if (match) {
    return match[1];
  }
  return trimmed;
}

export function buildGoogleSheetUrl(sheetIdOrUrl: string): string {
  const id = extractGoogleSheetId(sheetIdOrUrl);
  if (!id) return '';
  return `https://docs.google.com/spreadsheets/d/${id}/edit`;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  // IPv4 literal private/link-local ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  // IPv6 ULA / link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function validateSafeWebhookUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL cannot be empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS webhook URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must use HTTPS.' };
  }
  if (isBlockedPrivateHost(parsed.hostname)) {
    return { ok: false, error: 'Localhost and private network webhook hosts are not permitted.' };
  }
  return { ok: true, url: parsed.toString() };
}

export function maskWebhookUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const tail = segments.length > 0 ? segments[segments.length - 1] : '';
    return `${parsed.hostname}/…/${tail}`;
  } catch {
    return 'Configured (hidden)';
  }
}

export function formatAttendanceSheetRow(
  record: Pick<
    AttendanceRecord,
    'date' | 'timestamp' | 'memberCode' | 'memberName' | 'planStatus' | 'notes'
  >
): [string, string, string, string, string, string] {
  return [
    record.date,
    formatTimeOnly(record.timestamp),
    record.memberCode,
    record.memberName,
    record.planStatus,
    record.notes || 'Checked In',
  ];
}

export interface FeePaymentSheetRowPayload {
  /** Columns A..J (1..10): raw input columns before formula columns K..M */
  leftValues: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    number,
    number,
    number,
  ];
  /** Columns N..O (14..15): raw input columns after formula columns K..M */
  rightValues: [string, string];
  /** Full 15-column array with `null` in formula columns K..M so sheet formulas are never overwritten */
  rowWithNullFormulas: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    number,
    number,
    number,
    null,
    null,
    null,
    string,
    string,
  ];
}

export function formatFeePaymentSheetRow(
  receipt: Pick<
    FeeReceipt,
    | 'receiptNo'
    | 'memberCode'
    | 'memberName'
    | 'memberPhone'
    | 'plan'
    | 'coverageStart'
    | 'coverageEnd'
    | 'standardFee'
    | 'discount'
    | 'totalAmount'
    | 'paymentMethod'
    | 'paidAt'
  >,
  member?: Pick<Member, 'joinedDate' | 'nextDueDate' | 'phone'>
): FeePaymentSheetRowPayload {
  const joinDate = member?.joinedDate || receipt.coverageStart || receipt.paidAt.slice(0, 10);
  const validUntil = member?.nextDueDate || receipt.coverageEnd || receipt.paidAt.slice(0, 10);
  const phone = receipt.memberPhone || member?.phone || '';
  const paymentDate = receipt.paidAt.slice(0, 10);

  const leftValues: FeePaymentSheetRowPayload['leftValues'] = [
    receipt.receiptNo,
    receipt.memberCode,
    receipt.memberName,
    phone,
    receipt.plan,
    joinDate,
    validUntil,
    receipt.standardFee,
    receipt.discount,
    receipt.totalAmount,
  ];
  const rightValues: FeePaymentSheetRowPayload['rightValues'] = [
    receipt.paymentMethod,
    paymentDate,
  ];

  return {
    leftValues,
    rightValues,
    rowWithNullFormulas: [
      ...leftValues,
      null,
      null,
      null,
      ...rightValues,
    ],
  };
}

