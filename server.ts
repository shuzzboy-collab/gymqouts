import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createInitialGymState } from './src/data/seedData.ts';
import type {
  CheckInMethod,
  GymState,
  InventoryCategory,
  PaymentMethod,
  SheetsSyncConfig,
  StaffRole,
} from './src/types/gym.ts';
import {
  INVENTORY_CATEGORIES,
  PROTECTED_SHEET_TABS,
  addDaysISO,
  applyInventoryStockDelta,
  applyMemberPayment,
  buildFeeReceipt,
  buildGoogleSheetUrl,
  calculatePayslipTotals,
  computeMemberFeeStatus,
  deriveAttendanceCheckInNote,
  extractGoogleSheetId,
  findRecentDuplicateCheckIn,
  formatRemainingCooldown,
  formatShortDate,
  generateFourDigitPin,
  generateNextMemberCode,
  generateNextPayslipNo,
  generateNextReceiptNo,
  generateNextStaffCode,
  getLocalTodayISO,
  isValidFourDigitPin,
  matchMemberForCheckIn,
  validateSafeWebhookUrl,
} from './src/utils/gymLogic.ts';
import {
  loadGymStateFromDb,
  refreshComputedSheetsState,
  saveGymStateToDb,
  setServerWebhookUrl,
} from './server/database.ts';
import {
  buildSyncLogEntry,
  runManualGoogleSheetsSync,
  syncAttendanceEventToSheet,
  syncFeePaymentEventToSheet,
  testGoogleSheetsConnection,
  type SyncExecutionResult,
} from './server/googleSheetsSync.ts';

function loadState(): GymState {
  return loadGymStateFromDb();
}

function saveState(state: GymState): GymState {
  saveGymStateToDb(state);
  return refreshComputedSheetsState(state);
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  let state = loadState();

  function applySyncOutcome(
    trigger: 'Auto' | 'Manual' | 'Scheduled' | 'Test',
    result: SyncExecutionResult
  ) {
    const logEntry = buildSyncLogEntry(trigger, result);
    state.syncLogs.unshift(logEntry);
    if (state.syncLogs.length > 100) {
      state.syncLogs.length = 100;
    }
    if (result.ok && result.status === 'Success') {
      state.sheetsConfig.lastSyncAt = logEntry.timestamp;
      state.sheetsConfig.lastError = null;
      state.sheetsConfig.connectionStatus = 'Connected';
      state.sheetsConfig.mappings = state.sheetsConfig.mappings.map((m) => {
        if (m.entity === 'attendance') return { ...m, lastRowCount: state.attendance.length };
        if (m.entity === 'receipts') return { ...m, lastRowCount: state.receipts.length };
        return m;
      });
    } else if (result.status === 'Error') {
      state.sheetsConfig.lastError = result.errorDetail || result.summary;
      state.sheetsConfig.connectionStatus = 'Error';
    } else if (trigger === 'Test' && !result.ok) {
      state.sheetsConfig.lastError = result.errorDetail || result.summary;
      state.sheetsConfig.connectionStatus = 'Needs Verification';
    }
    return logEntry;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'GymQuots', persistence: 'sqlite' });
  });

  app.get('/api/gym/state', (_req, res) => {
    state = refreshComputedSheetsState(state);
    res.json(state);
  });

  app.post('/api/gym/reset', (_req, res) => {
    state = saveState(createInitialGymState());
    res.json(state);
  });

  // Membership Plans CRUD
  app.post('/api/plans', (req, res) => {
    const { name, durationDays, fee } = req.body as {
      name?: string;
      durationDays?: number;
      fee?: number;
    };

    const trimmedName = (name ?? '').trim();
    const numericDuration = Math.floor(Number(durationDays));
    const numericFee = Number(fee);

    if (
      !trimmedName ||
      !Number.isFinite(numericDuration) ||
      numericDuration < 1 ||
      !Number.isFinite(numericFee) ||
      numericFee < 0
    ) {
      res.status(400).json({ error: 'Plan name, positive duration in days, and valid fee are required.' });
      return;
    }

    if (state.plans.some((p) => p.name.toLowerCase() === trimmedName.toLowerCase())) {
      res.status(400).json({ error: `A plan named "${trimmedName}" already exists.` });
      return;
    }

    const newPlan = {
      id: generateId('plan'),
      name: trimmedName,
      durationDays: numericDuration,
      fee: Math.round(numericFee * 100) / 100,
    };

    state.plans.push(newPlan);
    saveState(state);
    res.status(201).json(state);
  });

  app.put('/api/plans/:id', (req, res) => {
    const plan = state.plans.find((p) => p.id === req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Membership plan not found.' });
      return;
    }

    const { name, durationDays, fee } = req.body as {
      name?: string;
      durationDays?: number;
      fee?: number;
    };

    const trimmedName = (name ?? '').trim();
    const numericDuration = Math.floor(Number(durationDays));
    const numericFee = Number(fee);

    if (
      !trimmedName ||
      !Number.isFinite(numericDuration) ||
      numericDuration < 1 ||
      !Number.isFinite(numericFee) ||
      numericFee < 0
    ) {
      res.status(400).json({ error: 'Plan name, positive duration in days, and valid fee are required.' });
      return;
    }

    const duplicate = state.plans.find(
      (p) => p.id !== plan.id && p.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      res.status(400).json({ error: `Another plan named "${trimmedName}" already exists.` });
      return;
    }

    plan.name = trimmedName;
    plan.durationDays = numericDuration;
    plan.fee = Math.round(numericFee * 100) / 100;

    // Keep assigned members' plan label synced
    for (const member of state.members) {
      if (member.planId === plan.id) {
        member.plan = plan.name;
      }
    }

    saveState(state);
    res.json(state);
  });

  app.delete('/api/plans/:id', (req, res) => {
    const idx = state.plans.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Membership plan not found.' });
      return;
    }
    if (state.plans.length <= 1) {
      res.status(400).json({ error: 'At least one membership plan must remain configured.' });
      return;
    }
    const plan = state.plans[idx];
    const assignedCount = state.members.filter((m) => m.planId === plan.id).length;
    if (assignedCount > 0) {
      res.status(400).json({
        error: `Cannot delete "${plan.name}" while ${assignedCount} member(s) are assigned to it.`,
      });
      return;
    }
    state.plans.splice(idx, 1);
    saveState(state);
    res.json(state);
  });

  // Add Member
  app.post('/api/members', async (req, res) => {
    const {
      name,
      email,
      phone,
      pin,
      planId,
      joinedDate,
      nextDueDate,
      totalFee,
      amountPaid,
      trainerAssigned,
      paymentMethod,
    } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      pin?: string;
      planId?: string;
      joinedDate?: string;
      nextDueDate?: string;
      totalFee?: number;
      amountPaid?: number;
      trainerAssigned?: string;
      paymentMethod?: PaymentMethod;
    };

    const plan = state.plans.find((p) => p.id === planId) ?? state.plans[0];
    if (!name || !name.trim() || !phone || !phone.trim() || !plan) {
      res.status(400).json({ error: 'Full name, phone number, and membership plan are required.' });
      return;
    }

    const chosenPin = (pin ?? '').trim() || generateFourDigitPin();
    if (!isValidFourDigitPin(chosenPin)) {
      res.status(400).json({ error: 'Check-In PIN must be exactly 4 digits.' });
      return;
    }

    const now = new Date();
    const today = getLocalTodayISO(now);
    const joinISO = (joinedDate ?? '').trim() || today;
    const dueISO = (nextDueDate ?? '').trim() || addDaysISO(joinISO, plan.durationDays);

    const parsedTotalFee = Number(totalFee ?? plan.fee);
    const safeTotalFee = Number.isFinite(parsedTotalFee) && parsedTotalFee >= 0 ? parsedTotalFee : plan.fee;
    const parsedPaid = Number(amountPaid ?? 0);
    const safePaid =
      Number.isFinite(parsedPaid) && parsedPaid >= 0 ? Math.min(safeTotalFee, parsedPaid) : 0;
    const dueAmount = Math.max(0, Math.round((safeTotalFee - safePaid) * 100) / 100);
    const feeStatus = computeMemberFeeStatus(safeTotalFee, safePaid, dueISO, today);

    const memberId = generateId('mem');
    const memberCode = generateNextMemberCode(state.members);

    const newMember = {
      id: memberId,
      memberCode,
      name: name.trim(),
      email: (email ?? '').trim() || `${memberCode.toLowerCase()}@gymquots.local`,
      phone: phone.trim(),
      pin: chosenPin,
      planId: plan.id,
      plan: plan.name,
      monthlyFee: safeTotalFee,
      totalFee: safeTotalFee,
      amountPaid: safePaid,
      dueAmount,
      feeStatus,
      joinedDate: joinISO,
      nextDueDate: dueISO,
      lastCheckIn: null,
      active: true,
      trainerAssigned: (trainerAssigned ?? '').trim() || 'Unassigned',
    };

    state.members.unshift(newMember);

    if (safePaid > 0) {
      const receiptNo = generateNextReceiptNo(state.receipts, now.getFullYear());
      const receipt = buildFeeReceipt({
        id: generateId('rec'),
        receiptNo,
        memberId: newMember.id,
        memberName: newMember.name,
        memberCode: newMember.memberCode,
        memberPhone: newMember.phone,
        plan: newMember.plan,
        coverageStart: joinISO,
        coverageEnd: dueISO,
        standardFee: newMember.totalFee,
        amount: safePaid,
        discount: 0,
        balanceDue: newMember.dueAmount,
        paymentMethod: paymentMethod ?? 'Cash',
        paidAt: now.toISOString(),
        periodLabel: `${plan.name} · ${formatShortDate(joinISO)} – ${formatShortDate(dueISO)}`,
        issuedBy: 'Kieran Vance',
      });
      state.receipts.unshift(receipt);
      const syncResult = await syncFeePaymentEventToSheet(state, receipt);
      applySyncOutcome('Auto', syncResult);
    }

    state = saveState(state);
    res.status(201).json(state);
  });

  // Edit Member
  app.put('/api/members/:id', (req, res) => {
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const {
      name,
      email,
      phone,
      pin,
      planId,
      joinedDate,
      nextDueDate,
      totalFee,
      amountPaid,
      trainerAssigned,
      active,
    } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      pin?: string;
      planId?: string;
      joinedDate?: string;
      nextDueDate?: string;
      totalFee?: number;
      amountPaid?: number;
      trainerAssigned?: string;
      active?: boolean;
    };

    if (!name || !name.trim() || !phone || !phone.trim()) {
      res.status(400).json({ error: 'Full name and phone number are required.' });
      return;
    }

    const chosenPin = (pin ?? member.pin).trim();
    if (!isValidFourDigitPin(chosenPin)) {
      res.status(400).json({ error: 'Check-In PIN must be exactly 4 digits.' });
      return;
    }

    const plan = state.plans.find((p) => p.id === planId) ?? state.plans.find((p) => p.id === member.planId);
    const today = getLocalTodayISO();

    const safeTotalFee = Math.max(0, Number(totalFee ?? member.totalFee));
    const safePaid = Math.min(safeTotalFee, Math.max(0, Number(amountPaid ?? member.amountPaid)));
    const safeJoin = (joinedDate ?? member.joinedDate).trim();
    const safeDue = (nextDueDate ?? member.nextDueDate).trim();

    member.name = name.trim();
    member.email = (email ?? member.email).trim();
    member.phone = phone.trim();
    member.pin = chosenPin;
    if (plan) {
      member.planId = plan.id;
      member.plan = plan.name;
    }
    member.joinedDate = safeJoin;
    member.nextDueDate = safeDue;
    member.totalFee = safeTotalFee;
    member.monthlyFee = safeTotalFee;
    member.amountPaid = safePaid;
    member.dueAmount = Math.max(0, Math.round((safeTotalFee - safePaid) * 100) / 100);
    member.feeStatus = computeMemberFeeStatus(safeTotalFee, safePaid, safeDue, today);
    member.trainerAssigned = (trainerAssigned ?? member.trainerAssigned).trim() || 'Unassigned';
    if (typeof active === 'boolean') {
      member.active = active;
    }

    saveState(state);
    res.json(state);
  });

  // Delete Member
  app.delete('/api/members/:id', (req, res) => {
    const idx = state.members.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    state.members.splice(idx, 1);
    saveState(state);
    res.json(state);
  });

  // Collect Fee / Record Payment for Member
  app.post('/api/members/:id/collect-fee', async (req, res) => {
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const { amount, discount, paymentMethod, periodLabel, notes } = req.body as {
      amount?: number;
      discount?: number;
      paymentMethod?: PaymentMethod;
      periodLabel?: string;
      notes?: string;
    };

    const chargeAmount = Number(amount ?? (member.dueAmount > 0 ? member.dueAmount : member.totalFee));
    const discountAmount = Math.max(0, Number(discount ?? 0));

    if (!Number.isFinite(chargeAmount) || (chargeAmount <= 0 && discountAmount <= 0)) {
      res.status(400).json({ error: 'Valid positive payment amount or discount is required.' });
      return;
    }

    const now = new Date();
    const today = getLocalTodayISO(now);
    const plan = state.plans.find((p) => p.id === member.planId);
    const durationDays = plan?.durationDays ?? 30;

    const prevDueDate = member.nextDueDate;
    const result = applyMemberPayment({
      member,
      amountPaidInput: chargeAmount,
      discountInput: discountAmount,
      durationDays,
      todayISO: today,
    });

    member.totalFee = result.totalFee;
    member.monthlyFee = result.totalFee;
    member.amountPaid = result.amountPaid;
    member.dueAmount = result.dueAmount;
    member.nextDueDate = result.nextDueDate;
    member.feeStatus = result.feeStatus;

    const prevAnchor = prevDueDate > today ? prevDueDate : today;
    const coverageStart =
      result.nextDueDate !== prevDueDate ? prevAnchor : member.joinedDate || today;
    const coverageEnd = result.nextDueDate;

    const receiptNo = generateNextReceiptNo(state.receipts, now.getFullYear());
    const receipt = buildFeeReceipt({
      id: generateId('rec'),
      receiptNo,
      memberId: member.id,
      memberName: member.name,
      memberCode: member.memberCode,
      memberPhone: member.phone,
      plan: member.plan,
      coverageStart,
      coverageEnd,
      standardFee: result.totalFee,
      amount: chargeAmount + discountAmount,
      discount: discountAmount,
      balanceDue: result.dueAmount,
      paymentMethod: paymentMethod ?? 'Cash',
      paidAt: now.toISOString(),
      periodLabel:
        (periodLabel ?? '').trim() ||
        `${member.plan} · ${formatShortDate(coverageStart)} – ${formatShortDate(coverageEnd)}`,
      issuedBy: 'Kieran Vance',
      notes: (notes ?? '').trim() || undefined,
    });

    state.receipts.unshift(receipt);
    const syncResult = await syncFeePaymentEventToSheet(state, receipt);
    applySyncOutcome('Auto', syncResult);
    state = saveState(state);
    res.json({ state, receipt });
  });

  // Toggle member active state
  app.patch('/api/members/:id/toggle-active', (req, res) => {
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    member.active = !member.active;
    saveState(state);
    res.json(state);
  });

  function toCheckInProfile(member: GymState['members'][number], todayISO: string) {
    const liveStatus = computeMemberFeeStatus(
      member.totalFee,
      member.amountPaid,
      member.nextDueDate,
      todayISO
    );
    return {
      id: member.id,
      memberCode: member.memberCode,
      name: member.name,
      phone: member.phone,
      plan: member.plan,
      feeStatus: liveStatus,
      dueAmount: member.dueAmount,
      nextDueDate: member.nextDueDate,
      active: member.active,
    };
  }

  // Mobile /checkin Verification (Member ID or Phone Number + 4-digit PIN)
  app.post('/api/checkin/verify', (req, res) => {
    const { identifier, pin } = req.body as { identifier?: string; pin?: string };
    const matched = matchMemberForCheckIn(state.members, identifier ?? '', pin ?? '');
    if (!matched) {
      res.status(401).json({ error: 'Invalid Member ID / Phone Number or 4-digit PIN.' });
      return;
    }
    if (!matched.active) {
      res.status(403).json({
        error: `Membership for ${matched.name} (${matched.memberCode}) is currently paused. Please speak with reception.`,
      });
      return;
    }

    const now = new Date();
    const today = getLocalTodayISO(now);
    const duplicate = findRecentDuplicateCheckIn(state.attendance, matched.id, now);
    res.json({
      member: toCheckInProfile(matched, today),
      recentCheckIn: duplicate
        ? {
            timestamp: duplicate.timestamp,
            retryAfterText: formatRemainingCooldown(duplicate.timestamp, now),
          }
        : null,
    });
  });

  // Mobile /checkin Return-Visit Profile Refresh
  app.get('/api/checkin/member/:id', (req, res) => {
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member profile no longer exists.' });
      return;
    }
    const now = new Date();
    const today = getLocalTodayISO(now);
    const duplicate = findRecentDuplicateCheckIn(state.attendance, member.id, now);
    res.json({
      member: toCheckInProfile(member, today),
      recentCheckIn: duplicate
        ? {
            timestamp: duplicate.timestamp,
            retryAfterText: formatRemainingCooldown(duplicate.timestamp, now),
          }
        : null,
    });
  });

  // Attendance Check-In (by memberId, memberCode, or 4-digit PIN) with 3-hour duplicate guard
  app.post('/api/attendance/checkin', async (req, res) => {
    const { memberId, memberCode, method, gate, notes } = req.body as {
      memberId?: string;
      memberCode?: string;
      method?: CheckInMethod;
      gate?: string;
      notes?: string;
    };

    const normalizedCode = (memberCode ?? '').trim().toLowerCase();
    const member = state.members.find(
      (m) =>
        (memberId && m.id === memberId) ||
        (normalizedCode &&
          (m.memberCode.toLowerCase() === normalizedCode || m.pin === normalizedCode))
    );

    if (!member) {
      res.status(404).json({ error: 'Member not found for check-in.' });
      return;
    }

    if (!member.active) {
      res.status(403).json({
        error: `Membership for ${member.name} (${member.memberCode}) is paused. Please check with reception.`,
      });
      return;
    }

    const now = new Date();
    const recentDuplicate = findRecentDuplicateCheckIn(state.attendance, member.id, now);
    if (recentDuplicate) {
      const waitTime = formatRemainingCooldown(recentDuplicate.timestamp, now);
      res.status(409).json({
        error: `${member.name} (${member.memberCode}) already checked in within the last 3 hours. Next check-in available in ${waitTime}.`,
        duplicateRecord: recentDuplicate,
        retryAfterText: waitTime,
      });
      return;
    }

    const today = getLocalTodayISO(now);
    const timestamp = now.toISOString();
    const liveStatus = computeMemberFeeStatus(
      member.totalFee,
      member.amountPaid,
      member.nextDueDate,
      today
    );
    member.feeStatus = liveStatus;

    const record = {
      id: generateId('att'),
      memberId: member.id,
      memberCode: member.memberCode,
      memberName: member.name,
      plan: member.plan,
      planStatus: liveStatus,
      notes: deriveAttendanceCheckInNote(liveStatus, member.dueAmount, notes),
      timestamp,
      date: today,
      method: method ?? 'QR Scan',
      gate: gate ?? 'Main Turnstile',
    };

    member.lastCheckIn = timestamp;
    state.attendance.unshift(record);
    const syncResult = await syncAttendanceEventToSheet(state, record);
    applySyncOutcome('Auto', syncResult);
    state = saveState(state);
    res.status(201).json({
      state,
      record,
      memberSummary: toCheckInProfile(member, today),
    });
  });

  // Add Staff / Trainer
  app.post('/api/staff', (req, res) => {
    const {
      name,
      role,
      email,
      phone,
      baseSalary,
      sessionRate,
      sessionsCompleted,
      shift,
      active,
    } = req.body as {
      name?: string;
      role?: StaffRole;
      email?: string;
      phone?: string;
      baseSalary?: number;
      sessionRate?: number;
      sessionsCompleted?: number;
      shift?: string;
      active?: boolean;
    };

    const trimmedName = (name ?? '').trim();
    const trimmedPhone = (phone ?? '').trim();
    const parsedSalary = Number(baseSalary ?? 0);
    const parsedRate = Number(sessionRate ?? 0);

    if (
      !trimmedName ||
      !trimmedPhone ||
      !Number.isFinite(parsedSalary) ||
      parsedSalary < 0 ||
      !Number.isFinite(parsedRate) ||
      parsedRate < 0
    ) {
      res.status(400).json({
        error: 'Staff name, phone number, non-negative base salary, and PT commission rate are required.',
      });
      return;
    }

    const staffCode = generateNextStaffCode(state.staff);
    const newStaff = {
      id: generateId('stf'),
      staffCode,
      name: trimmedName,
      role: role ?? 'Personal Trainer',
      email: (email ?? '').trim() || `${staffCode.toLowerCase()}@gymquots.com`,
      phone: trimmedPhone,
      baseSalary: Math.round(parsedSalary * 100) / 100,
      sessionRate: Math.round(parsedRate * 100) / 100,
      sessionsCompleted: Math.max(0, Math.floor(Number(sessionsCompleted ?? 0))),
      shift: (shift ?? '').trim() || '09:00 – 17:00',
      active: typeof active === 'boolean' ? active : true,
    };

    state.staff.unshift(newStaff);
    saveState(state);
    res.status(201).json(state);
  });

  // Edit Staff / Trainer
  app.put('/api/staff/:id', (req, res) => {
    const staff = state.staff.find((s) => s.id === req.params.id);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }

    const {
      name,
      role,
      email,
      phone,
      baseSalary,
      sessionRate,
      sessionsCompleted,
      shift,
      active,
    } = req.body as {
      name?: string;
      role?: StaffRole;
      email?: string;
      phone?: string;
      baseSalary?: number;
      sessionRate?: number;
      sessionsCompleted?: number;
      shift?: string;
      active?: boolean;
    };

    const trimmedName = (name ?? '').trim();
    const trimmedPhone = (phone ?? '').trim();
    const parsedSalary = Number(baseSalary ?? staff.baseSalary);
    const parsedRate = Number(sessionRate ?? staff.sessionRate);

    if (
      !trimmedName ||
      !trimmedPhone ||
      !Number.isFinite(parsedSalary) ||
      parsedSalary < 0 ||
      !Number.isFinite(parsedRate) ||
      parsedRate < 0
    ) {
      res.status(400).json({
        error: 'Staff name, phone number, non-negative base salary, and PT commission rate are required.',
      });
      return;
    }

    staff.name = trimmedName;
    staff.role = role ?? staff.role;
    staff.phone = trimmedPhone;
    staff.email = (email ?? staff.email).trim() || staff.email;
    staff.baseSalary = Math.round(parsedSalary * 100) / 100;
    staff.sessionRate = Math.round(parsedRate * 100) / 100;
    if (sessionsCompleted !== undefined) {
      staff.sessionsCompleted = Math.max(0, Math.floor(Number(sessionsCompleted)));
    }
    staff.shift = (shift ?? staff.shift).trim() || staff.shift;
    if (typeof active === 'boolean') {
      staff.active = active;
    }

    saveState(state);
    res.json(state);
  });

  // Delete Staff / Trainer
  app.delete('/api/staff/:id', (req, res) => {
    const idx = state.staff.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    state.staff.splice(idx, 1);
    saveState(state);
    res.json(state);
  });

  // Generate Payslip for Staff
  app.post('/api/staff/:id/payslip', (req, res) => {
    const staff = state.staff.find((s) => s.id === req.params.id);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }

    const { sessionsCompleted, bonus, deductions, monthLabel, notes } = req.body as {
      sessionsCompleted?: number;
      bonus?: number;
      deductions?: number;
      monthLabel?: string;
      notes?: string;
    };

    const sessions = Math.max(0, Math.floor(Number(sessionsCompleted ?? staff.sessionsCompleted)));
    const calc = calculatePayslipTotals(
      staff.baseSalary,
      sessions,
      staff.sessionRate,
      Number(bonus ?? 0),
      Number(deductions ?? 0)
    );

    const now = new Date();
    const payslipNo = generateNextPayslipNo(state.payslips, now.getFullYear());
    const newPayslip = {
      id: generateId('pay'),
      payslipNo,
      staffId: staff.id,
      staffCode: staff.staffCode,
      staffName: staff.name,
      staffPhone: staff.phone,
      role: staff.role,
      monthLabel: (monthLabel ?? '').trim() || 'December 2026',
      baseSalary: calc.baseSalary,
      sessionsCompleted: sessions,
      sessionRate: staff.sessionRate,
      sessionCommission: calc.sessionCommission,
      bonus: calc.bonus,
      deductions: calc.deductions,
      netPay: calc.netPay,
      status: 'Pending' as const,
      generatedAt: now.toISOString(),
      paidAt: null,
      notes: (notes ?? '').trim() || undefined,
    };

    staff.sessionsCompleted = sessions;
    state.payslips.unshift(newPayslip);
    saveState(state);
    res.status(201).json({ state, payslip: newPayslip });
  });

  // Mark Payslip as Paid
  app.post('/api/staff/payslips/:payslipId/pay', (req, res) => {
    const payslip = state.payslips.find((p) => p.id === req.params.payslipId);
    if (!payslip) {
      res.status(404).json({ error: 'Payslip not found.' });
      return;
    }
    payslip.status = 'Paid';
    payslip.paidAt = new Date().toISOString();
    saveState(state);
    res.json(state);
  });

  // Add Inventory Item
  app.post('/api/inventory', (req, res) => {
    const { sku, name, category, quantity, reorderThreshold, unit, unitCost, retailPrice, supplier } =
      req.body as {
        sku?: string;
        name?: string;
        category?: InventoryCategory;
        quantity?: number;
        reorderThreshold?: number;
        unit?: string;
        unitCost?: number;
        retailPrice?: number;
        supplier?: string;
      };

    const trimmedName = (name ?? '').trim();
    const normalizedSku = (sku ?? '').trim().toUpperCase();
    const numericQty = Math.floor(Number(quantity ?? 0));
    const numericMin = Math.floor(Number(reorderThreshold ?? 5));
    const numericCost = Number(unitCost ?? 0);
    const numericPrice = Number(retailPrice ?? 0);

    if (!trimmedName || !normalizedSku) {
      res.status(400).json({ error: 'Item name and SKU/Code are required.' });
      return;
    }
    if (
      !Number.isFinite(numericQty) ||
      numericQty < 0 ||
      !Number.isFinite(numericMin) ||
      numericMin < 0 ||
      !Number.isFinite(numericCost) ||
      numericCost < 0 ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      res.status(400).json({
        error: 'Quantity, threshold, unit cost, and selling price must be valid non-negative numbers.',
      });
      return;
    }
    if (state.inventory.some((i) => i.sku.toLowerCase() === normalizedSku.toLowerCase())) {
      res.status(400).json({ error: `An item with SKU "${normalizedSku}" already exists.` });
      return;
    }

    const safeCategory: InventoryCategory =
      category && INVENTORY_CATEGORIES.includes(category) ? category : 'Supplements';

    const newItem = {
      id: generateId('inv'),
      sku: normalizedSku,
      name: trimmedName,
      category: safeCategory,
      quantity: numericQty,
      reorderThreshold: numericMin,
      unit: (unit ?? '').trim() || 'units',
      unitCost: Math.round(numericCost * 100) / 100,
      retailPrice: Math.round(numericPrice * 100) / 100,
      supplier: (supplier ?? '').trim() || 'Primary Vendor',
      lastUpdated: getLocalTodayISO(),
    };

    state.inventory.unshift(newItem);
    saveState(state);
    res.status(201).json(state);
  });

  // Edit Inventory Item
  app.put('/api/inventory/:id', (req, res) => {
    const item = state.inventory.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }

    const { sku, name, category, quantity, reorderThreshold, unit, unitCost, retailPrice, supplier } =
      req.body as {
        sku?: string;
        name?: string;
        category?: InventoryCategory;
        quantity?: number;
        reorderThreshold?: number;
        unit?: string;
        unitCost?: number;
        retailPrice?: number;
        supplier?: string;
      };

    const trimmedName = (name ?? '').trim();
    const normalizedSku = (sku ?? '').trim().toUpperCase();
    const numericQty = Math.floor(Number(quantity ?? item.quantity));
    const numericMin = Math.floor(Number(reorderThreshold ?? item.reorderThreshold));
    const numericCost = Number(unitCost ?? item.unitCost);
    const numericPrice = Number(retailPrice ?? item.retailPrice);

    if (!trimmedName || !normalizedSku) {
      res.status(400).json({ error: 'Item name and SKU/Code are required.' });
      return;
    }
    if (
      !Number.isFinite(numericQty) ||
      numericQty < 0 ||
      !Number.isFinite(numericMin) ||
      numericMin < 0 ||
      !Number.isFinite(numericCost) ||
      numericCost < 0 ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      res.status(400).json({
        error: 'Quantity, threshold, unit cost, and selling price must be valid non-negative numbers.',
      });
      return;
    }
    if (
      state.inventory.some(
        (i) => i.id !== item.id && i.sku.toLowerCase() === normalizedSku.toLowerCase()
      )
    ) {
      res.status(400).json({ error: `Another item already uses SKU "${normalizedSku}".` });
      return;
    }

    item.sku = normalizedSku;
    item.name = trimmedName;
    if (category && INVENTORY_CATEGORIES.includes(category)) {
      item.category = category;
    }
    item.quantity = numericQty;
    item.reorderThreshold = numericMin;
    item.unit = (unit ?? item.unit).trim() || 'units';
    item.unitCost = Math.round(numericCost * 100) / 100;
    item.retailPrice = Math.round(numericPrice * 100) / 100;
    item.supplier = (supplier ?? item.supplier).trim() || 'Primary Vendor';
    item.lastUpdated = getLocalTodayISO();

    saveState(state);
    res.json(state);
  });

  // Delete Inventory Item
  app.delete('/api/inventory/:id', (req, res) => {
    const idx = state.inventory.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }
    state.inventory.splice(idx, 1);
    saveState(state);
    res.json(state);
  });

  // Adjust Inventory Stock (+ Restock or - Record Sale / Used)
  app.post('/api/inventory/:id/adjust', (req, res) => {
    const item = state.inventory.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }

    const { delta } = req.body as { delta?: number };
    const result = applyInventoryStockDelta(item.quantity, Number(delta ?? 0));
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    item.quantity = result.nextQuantity;
    item.lastUpdated = getLocalTodayISO();
    saveState(state);
    res.json(state);
  });

  // Update Google Sheets Sync Config (webhookUrl stored server-side only)
  app.put('/api/sheets/config', (req, res) => {
    const updates = req.body as Partial<SheetsSyncConfig> & {
      webhookUrl?: string;
      clearWebhook?: boolean;
    };

    if (updates.clearWebhook === true) {
      setServerWebhookUrl('');
    } else if (typeof updates.webhookUrl === 'string' && updates.webhookUrl.trim()) {
      const check = validateSafeWebhookUrl(updates.webhookUrl);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      setServerWebhookUrl(check.url);
    }

    const rawIdOrUrl = (updates.spreadsheetUrl ?? updates.spreadsheetId ?? state.sheetsConfig.spreadsheetId).trim();
    const extractedId = extractGoogleSheetId(rawIdOrUrl);
    if (!extractedId) {
      res.status(400).json({ error: 'A valid Google Sheet ID or URL is required.' });
      return;
    }

    const nextUrl =
      typeof updates.spreadsheetUrl === 'string' && updates.spreadsheetUrl.includes('/spreadsheets/d/')
        ? updates.spreadsheetUrl.trim()
        : buildGoogleSheetUrl(extractedId);

    let nextMappings = state.sheetsConfig.mappings;
    if (Array.isArray(updates.mappings)) {
      const usesProtectedTab = updates.mappings.some((m) =>
        PROTECTED_SHEET_TABS.some(
          (p) => p.toLowerCase() === (m.tabName ?? '').trim().toLowerCase()
        )
      );
      if (usesProtectedTab) {
        res.status(400).json({
          error: 'The "Dashboard" tab calculates KPIs via formulas and cannot be overwritten.',
        });
        return;
      }
      nextMappings = updates.mappings;
    }

    state.sheetsConfig = {
      ...state.sheetsConfig,
      spreadsheetId: extractedId,
      spreadsheetUrl: nextUrl,
      spreadsheetName:
        typeof updates.spreadsheetName === 'string'
          ? updates.spreadsheetName.trim() || state.sheetsConfig.spreadsheetName
          : state.sheetsConfig.spreadsheetName,
      serviceAccountEmail:
        typeof updates.serviceAccountEmail === 'string'
          ? updates.serviceAccountEmail.trim()
          : state.sheetsConfig.serviceAccountEmail,
      autoSyncEnabled:
        typeof updates.autoSyncEnabled === 'boolean'
          ? updates.autoSyncEnabled
          : state.sheetsConfig.autoSyncEnabled,
      frequency: updates.frequency ?? state.sheetsConfig.frequency,
      mappings: nextMappings,
    };

    state = saveState(state);
    res.json(state);
  });

  // Test Google Sheets Connection
  app.post('/api/sheets/test', async (_req, res) => {
    const result = await testGoogleSheetsConnection(state);
    const logEntry = applySyncOutcome('Test', result);
    state = saveState(state);
    res.json({
      ok: result.ok,
      state,
      logEntry,
      message: result.errorDetail || result.summary,
    });
  });

  // Run Manual Google Sheets Sync
  app.post('/api/sheets/sync', async (req, res) => {
    const { trigger } = req.body as { trigger?: 'Manual' | 'Scheduled' | 'Auto' };
    const result = await runManualGoogleSheetsSync(state);
    const logEntry = applySyncOutcome(trigger ?? 'Manual', result);
    state = saveState(state);
    res.json({
      ok: result.ok,
      state,
      logEntry,
      error: result.errorDetail,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GymQuots server running at http://localhost:${PORT}`);
  });
}

startServer();
