import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGymState } from '../data/seedData';
import {
  DEFAULT_GOOGLE_SHEET_ID,
  addDaysISO,
  applyInventoryStockDelta,
  applyMemberPayment,
  buildFeeReceipt,
  buildGoogleSheetUrl,
  buildReceiptWhatsAppUrl,
  calculatePayslipTotals,
  calculateReceiptTotals,
  computeAttendanceTrend,
  computeDashboardMetrics,
  computeInventorySummary,
  computeMemberFeeStatus,
  deriveAttendanceCheckInNote,
  extractGoogleSheetId,
  filterAttendanceRecords,
  filterInventoryItems,
  filterMembers,
  findRecentDuplicateCheckIn,
  formatAttendanceSheetRow,
  formatFeePaymentSheetRow,
  formatRemainingCooldown,
  generateNextInventorySku,
  generateNextMemberCode,
  generateNextPayslipNo,
  generateNextReceiptNo,
  generateNextStaffCode,
  getInventoryStockStatus,
  getLocalTodayISO,
  isExpiringWithinDays,
  isInventoryLowStock,
  isValidFourDigitPin,
  matchMemberForCheckIn,
  validateSafeWebhookUrl,
} from './gymLogic';

test('dashboard metrics compute active members, today check-ins, revenue, and low stock', () => {
  const fixedNow = new Date('2026-12-17T10:00:00');
  const state = createInitialGymState(fixedNow);
  const today = getLocalTodayISO(fixedNow);

  const metrics = computeDashboardMetrics(state, today);

  assert.equal(metrics.totalMembers, 12);
  assert.equal(metrics.activeMembers, 12);
  assert.equal(metrics.todayCheckIns, 9);
  assert.equal(metrics.paidRevenue, 920);
  assert.equal(metrics.dueRevenue, 400);
  assert.equal(metrics.lowStockCount, 3);
  assert.equal(metrics.pendingPayslipsCount, 1);
});

test('member fee status handles Paid, Due, Overdue, and Expiring Soon', () => {
  const today = '2026-12-17';
  assert.equal(computeMemberFeeStatus(65, 65, '2027-01-10', today), 'Paid');
  assert.equal(computeMemberFeeStatus(65, 65, '2026-12-20', today), 'Expiring Soon');
  assert.equal(computeMemberFeeStatus(65, 65, '2026-12-17', today), 'Expiring Soon');
  assert.equal(computeMemberFeeStatus(65, 20, '2026-12-25', today), 'Due');
  assert.equal(computeMemberFeeStatus(65, 0, '2026-12-12', today), 'Overdue');
  assert.equal(computeMemberFeeStatus(65, 65, '2026-12-10', today), 'Overdue');
});

test('isExpiringWithinDays detects 0..7 day window accurately', () => {
  const today = '2026-12-17';
  assert.equal(isExpiringWithinDays('2026-12-17', today, 7), true);
  assert.equal(isExpiringWithinDays('2026-12-24', today, 7), true);
  assert.equal(isExpiringWithinDays('2026-12-25', today, 7), false);
  assert.equal(isExpiringWithinDays('2026-12-16', today, 7), false);
});

test('member filtering matches All, Paid, Due, Overdue, Expiring in 7 Days, and search', () => {
  const fixedNow = new Date('2026-12-17T10:00:00');
  const state = createInitialGymState(fixedNow);
  const today = getLocalTodayISO(fixedNow);

  assert.equal(filterMembers(state.members, '', 'Paid', 'All', today).length, 5);
  assert.equal(filterMembers(state.members, '', 'Due', 'All', today).length, 3);
  assert.equal(filterMembers(state.members, '', 'Overdue', 'All', today).length, 2);
  assert.equal(filterMembers(state.members, '', 'Expiring in 7 Days', 'All', today).length, 3);

  const byPin = filterMembers(state.members, '7319', 'All', 'All', today);
  assert.equal(byPin.length, 1);
  assert.equal(byPin[0].memberCode, 'GQ-1002');
});

test('applyMemberPayment updates balance, advances nextDueDate, and updates status', () => {
  const today = '2026-12-17';
  const partial = applyMemberPayment({
    member: { totalFee: 160, amountPaid: 60, dueAmount: 100, nextDueDate: '2027-01-01' },
    amountPaidInput: 40,
    discountInput: 0,
    durationDays: 30,
    todayISO: today,
  });
  assert.equal(partial.amountPaid, 100);
  assert.equal(partial.dueAmount, 60);
  assert.equal(partial.feeStatus, 'Due');
  assert.equal(partial.nextDueDate, '2027-01-01');

  const full = applyMemberPayment({
    member: { totalFee: 160, amountPaid: 60, dueAmount: 100, nextDueDate: '2026-12-10' },
    amountPaidInput: 80,
    discountInput: 20,
    durationDays: 30,
    todayISO: today,
  });
  assert.equal(full.amountPaid, 160);
  assert.equal(full.dueAmount, 0);
  assert.equal(full.nextDueDate, addDaysISO(today, 30));
  assert.equal(full.feeStatus, 'Paid');
});

test('member code generator and 4-digit PIN validator work reliably', () => {
  assert.equal(generateNextMemberCode([]), 'GQ-1001');
  assert.equal(generateNextMemberCode([{ memberCode: 'GQ-1012' }, { memberCode: 'GQ-1004' }]), 'GQ-1013');
  assert.equal(isValidFourDigitPin('0421'), true);
  assert.equal(isValidFourDigitPin('123'), false);
  assert.equal(isValidFourDigitPin('12ab'), false);
});

test('inventory stock status distinguishes optimal, low stock, and out of stock', () => {
  assert.equal(getInventoryStockStatus({ quantity: 0, reorderThreshold: 5 }), 'Out of Stock');
  assert.equal(getInventoryStockStatus({ quantity: 5, reorderThreshold: 5 }), 'Low Stock');
  assert.equal(getInventoryStockStatus({ quantity: 12, reorderThreshold: 8 }), 'Optimal');
});

test('payslip calculation and receipt builder compute totals accurately', () => {
  const result = calculatePayslipTotals(3200, 42, 35, 250, 100);
  assert.equal(result.sessionCommission, 1470);
  assert.equal(result.netPay, 4820);

  const totals = calculateReceiptTotals(175, 25, 0);
  assert.equal(totals.totalAmount, 150);

  const receipt = buildFeeReceipt({
    id: 'rec-test',
    receiptNo: 'GQ-FEE-2026-0009',
    memberId: 'mem-103',
    memberName: 'Liam O’Connor',
    memberCode: 'GQ-1003',
    memberPhone: '+92 333 8120934',
    plan: 'Personal Training',
    coverageStart: '2026-12-17',
    coverageEnd: '2027-01-16',
    standardFee: 160,
    amount: 160,
    discount: 10,
    balanceDue: 0,
    paymentMethod: 'JazzCash',
    paidAt: '2026-12-17T12:00:00Z',
    periodLabel: '30-Day Cycle',
    issuedBy: 'Kieran Vance',
  });
  assert.equal(receipt.totalAmount, 150);
  assert.equal(receipt.balanceDue, 0);
  assert.equal(receipt.memberPhone, '+92 333 8120934');
  assert.equal(receipt.paymentMethod, 'JazzCash');
});

test('receipt, staff, and payslip code generators and WhatsApp URL builder work cleanly', () => {
  assert.equal(generateNextReceiptNo([], 2026), 'GQ-FEE-2026-0001');
  const state = createInitialGymState(new Date('2026-12-17T10:00:00'));
  assert.equal(generateNextReceiptNo(state.receipts, 2026), 'GQ-FEE-2026-0009');
  assert.equal(generateNextStaffCode(state.staff), 'STF-06');
  assert.equal(generateNextPayslipNo(state.payslips, 2026), 'GQ-PAY-2026-1204');

  const waUrl = buildReceiptWhatsAppUrl(state.receipts[0], state.gymName);
  assert.ok(waUrl.startsWith('https://wa.me/923004128812?text='));
  const decoded = decodeURIComponent(waUrl.split('?text=')[1]);
  assert.ok(decoded.includes('GQ-FEE-2026-0001'));
  assert.ok(decoded.includes('Marcus Mercer'));
  assert.ok(decoded.includes('Powered by GoMet Digital Marketing Agency'));
});

test('attendance trend counts check-ins per day accurately', () => {
  const fixedNow = new Date('2026-12-17T10:00:00');
  const state = createInitialGymState(fixedNow);
  const trend = computeAttendanceTrend(state.attendance, [
    { date: '2026-12-17', label: 'Thu' },
    { date: '2026-12-16', label: 'Wed' },
    { date: '2026-12-15', label: 'Tue' },
  ]);
  assert.deepEqual(
    trend.map((p) => p.count),
    [9, 8, 11]
  );
});

test('3-hour duplicate check-in guard blocks within 3h and allows after 3h', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const logs = [
    {
      id: 'att-a',
      memberId: 'mem-104',
      timestamp: '2026-12-17T09:45:00Z',
      date: '2026-12-17',
      notes: 'Checked In',
    },
    {
      id: 'att-b',
      memberId: 'mem-101',
      timestamp: '2026-12-17T08:30:00Z',
      date: '2026-12-17',
      notes: 'Checked In',
    },
  ];

  const blocked = findRecentDuplicateCheckIn(logs, 'mem-104', now);
  assert.ok(blocked);
  assert.equal(blocked.id, 'att-a');
  assert.equal(formatRemainingCooldown(blocked.timestamp, now), '45m');

  const allowed = findRecentDuplicateCheckIn(logs, 'mem-101', now);
  assert.equal(allowed, null);
});

test('matchMemberForCheckIn verifies Member ID or Phone Number + 4-digit PIN', () => {
  const state = createInitialGymState(new Date('2026-12-17T10:00:00'));

  const byCode = matchMemberForCheckIn(state.members, 'gq-1004', '6582');
  assert.equal(byCode?.name, 'Priya Nair');

  const byPhoneFormatted = matchMemberForCheckIn(state.members, '+92 301 6437710', '6582');
  assert.equal(byPhoneFormatted?.memberCode, 'GQ-1004');

  const byPhoneDigits = matchMemberForCheckIn(state.members, '3016437710', '6582');
  assert.equal(byPhoneDigits?.memberCode, 'GQ-1004');

  const wrongPin = matchMemberForCheckIn(state.members, 'GQ-1004', '0000');
  assert.equal(wrongPin, null);
});

test('deriveAttendanceCheckInNote flags Due/Overdue and filterAttendanceRecords searches logs', () => {
  assert.equal(deriveAttendanceCheckInNote('Paid', 0), 'Checked In');
  assert.equal(deriveAttendanceCheckInNote('Due', 65), 'Checked In (Fee Due)');
  assert.equal(deriveAttendanceCheckInNote('Overdue', 160), 'Checked In (Fee Due)');
  assert.equal(
    deriveAttendanceCheckInNote('Due', 40, 'Front gate'),
    'Checked In (Fee Due) — Front gate'
  );

  const state = createInitialGymState(new Date('2026-12-17T10:00:00'));
  const todayStr = getLocalTodayISO(new Date('2026-12-17T10:00:00'));
  const feeDueToday = filterAttendanceRecords(state.attendance, todayStr, 'Fee Due');
  assert.equal(feeDueToday.length, 2);
});

test('inventory filtering, summary, stock delta validation, and SKU helper work accurately', () => {
  const state = createInitialGymState(new Date('2026-12-17T10:00:00'));
  const summary = computeInventorySummary(state.inventory);
  assert.equal(summary.totalSkus, 8);
  assert.equal(summary.lowStockCount, 3);
  assert.equal(summary.outOfStockCount, 0);
  assert.ok(summary.totalCostValue > 0);
  assert.ok(summary.potentialRetailValue > summary.totalCostValue);

  assert.equal(isInventoryLowStock({ quantity: 8, reorderThreshold: 8 }), true);
  assert.equal(isInventoryLowStock({ quantity: 9, reorderThreshold: 8 }), false);

  const drinks = filterInventoryItems(state.inventory, {
    category: 'Drinks',
    lowStockOnly: false,
    search: '',
  });
  assert.equal(drinks.length, 2);

  const lowDrinks = filterInventoryItems(state.inventory, {
    category: 'Drinks',
    lowStockOnly: true,
    search: '',
  });
  assert.equal(lowDrinks.length, 1);
  assert.equal(lowDrinks[0].sku, 'DRK-ELEC-03');

  const okRestock = applyInventoryStockDelta(4, 10);
  assert.deepEqual(okRestock, { ok: true, nextQuantity: 14 });

  const badSale = applyInventoryStockDelta(4, -5);
  assert.equal(badSale.ok, false);

  assert.equal(generateNextInventorySku(state.inventory, 'Drinks'), 'DRK-005');
  assert.equal(generateNextInventorySku(state.inventory, 'Gear'), 'GER-003');
});

test('Google Sheets helpers extract IDs, validate safe webhook URLs, and preserve formula columns', () => {
  assert.equal(
    extractGoogleSheetId(
      'https://docs.google.com/spreadsheets/d/1hdEzT423cCZojchx65K1urm_zAP6_ugWjb_fjw8vk3Q/edit#gid=0'
    ),
    DEFAULT_GOOGLE_SHEET_ID
  );
  assert.equal(
    buildGoogleSheetUrl(DEFAULT_GOOGLE_SHEET_ID),
    `https://docs.google.com/spreadsheets/d/${DEFAULT_GOOGLE_SHEET_ID}/edit`
  );

  assert.equal(validateSafeWebhookUrl('https://script.google.com/macros/s/abc/exec').ok, true);
  assert.equal(validateSafeWebhookUrl('http://script.google.com/macros/s/abc/exec').ok, false);
  assert.equal(validateSafeWebhookUrl('https://127.0.0.1/hook').ok, false);
  assert.equal(validateSafeWebhookUrl('https://169.254.169.254/latest').ok, false);
  assert.equal(validateSafeWebhookUrl('https://localhost/hook').ok, false);

  const state = createInitialGymState(new Date('2026-12-17T10:00:00'));
  const attRow = formatAttendanceSheetRow(state.attendance[0]);
  assert.equal(attRow.length, 6);
  assert.equal(attRow[2], 'GQ-1011');
  assert.equal(attRow[3], 'Noah Patel');
  assert.equal(attRow[4], 'Paid');
  assert.equal(attRow[5], 'Checked In');

  const feeRow = formatFeePaymentSheetRow(state.receipts[0], state.members[0]);
  assert.equal(feeRow.leftValues.length, 10);
  assert.equal(feeRow.rightValues.length, 2);
  assert.equal(feeRow.rowWithNullFormulas.length, 15);
  assert.equal(feeRow.rowWithNullFormulas[0], 'GQ-FEE-2026-0001');
  assert.equal(feeRow.rowWithNullFormulas[10], null); // Balance Due formula preserved
  assert.equal(feeRow.rowWithNullFormulas[11], null); // Payment Status formula preserved
  assert.equal(feeRow.rowWithNullFormulas[12], null); // Membership Alert formula preserved
  assert.equal(feeRow.rowWithNullFormulas[13], 'Bank Transfer');
});
