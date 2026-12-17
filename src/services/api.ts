import type {
  AttendanceRecord,
  CheckInMethod,
  FeeReceipt,
  GymState,
  InventoryCategory,
  MemberCheckInProfile,
  PaymentMethod,
  Payslip,
  SheetsSyncConfig,
  SheetsSyncLog,
} from '../types/gym';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface MemberFormPayload {
  name: string;
  email: string;
  phone: string;
  pin: string;
  planId: string;
  joinedDate: string;
  nextDueDate: string;
  totalFee: number;
  amountPaid: number;
  trainerAssigned: string;
  paymentMethod?: PaymentMethod;
  active?: boolean;
}

export interface InventoryFormPayload {
  sku: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  reorderThreshold: number;
  unit: string;
  unitCost: number;
  retailPrice: number;
  supplier: string;
}

export const gymApi = {
  getState: () => requestJson<GymState>('/api/gym/state'),

  resetDemoData: () => requestJson<GymState>('/api/gym/reset', { method: 'POST' }),

  createPlan: (payload: { name: string; durationDays: number; fee: number }) =>
    requestJson<GymState>('/api/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePlan: (planId: string, payload: { name: string; durationDays: number; fee: number }) =>
    requestJson<GymState>(`/api/plans/${planId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePlan: (planId: string) =>
    requestJson<GymState>(`/api/plans/${planId}`, {
      method: 'DELETE',
    }),

  addMember: (payload: MemberFormPayload) =>
    requestJson<GymState>('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMember: (memberId: string, payload: MemberFormPayload) =>
    requestJson<GymState>(`/api/members/${memberId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteMember: (memberId: string) =>
    requestJson<GymState>(`/api/members/${memberId}`, {
      method: 'DELETE',
    }),

  collectMemberFee: (
    memberId: string,
    payload: {
      amount: number;
      discount: number;
      paymentMethod: PaymentMethod;
      periodLabel: string;
      notes?: string;
    }
  ) =>
    requestJson<{ state: GymState; receipt: FeeReceipt }>(`/api/members/${memberId}/collect-fee`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleMemberActive: (memberId: string) =>
    requestJson<GymState>(`/api/members/${memberId}/toggle-active`, {
      method: 'PATCH',
    }),

  checkInMember: (payload: {
    memberId?: string;
    memberCode?: string;
    method: CheckInMethod;
    gate: string;
    notes?: string;
  }) =>
    requestJson<{
      state: GymState;
      record: AttendanceRecord;
      memberSummary: MemberCheckInProfile;
    }>('/api/attendance/checkin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyMemberCheckIn: (identifier: string, pin: string) =>
    requestJson<{
      member: MemberCheckInProfile;
      recentCheckIn: { timestamp: string; retryAfterText: string } | null;
    }>('/api/checkin/verify', {
      method: 'POST',
      body: JSON.stringify({ identifier, pin }),
    }),

  getMemberCheckInProfile: (memberId: string) =>
    requestJson<{
      member: MemberCheckInProfile;
      recentCheckIn: { timestamp: string; retryAfterText: string } | null;
    }>(`/api/checkin/member/${memberId}`),

  addStaff: (payload: {
    name: string;
    role: import('../types/gym').StaffRole;
    email: string;
    phone: string;
    baseSalary: number;
    sessionRate: number;
    sessionsCompleted?: number;
    shift: string;
    active?: boolean;
  }) =>
    requestJson<GymState>('/api/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStaff: (
    staffId: string,
    payload: {
      name: string;
      role: import('../types/gym').StaffRole;
      email: string;
      phone: string;
      baseSalary: number;
      sessionRate: number;
      sessionsCompleted?: number;
      shift: string;
      active?: boolean;
    }
  ) =>
    requestJson<GymState>(`/api/staff/${staffId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteStaff: (staffId: string) =>
    requestJson<GymState>(`/api/staff/${staffId}`, {
      method: 'DELETE',
    }),

  generatePayslip: (
    staffId: string,
    payload: {
      sessionsCompleted: number;
      bonus: number;
      deductions: number;
      monthLabel: string;
      notes?: string;
    }
  ) =>
    requestJson<{ state: GymState; payslip: Payslip }>(`/api/staff/${staffId}/payslip`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markPayslipPaid: (payslipId: string) =>
    requestJson<GymState>(`/api/staff/payslips/${payslipId}/pay`, {
      method: 'POST',
    }),

  addInventoryItem: (payload: InventoryFormPayload) =>
    requestJson<GymState>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInventoryItem: (itemId: string, payload: InventoryFormPayload) =>
    requestJson<GymState>(`/api/inventory/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteInventoryItem: (itemId: string) =>
    requestJson<GymState>(`/api/inventory/${itemId}`, {
      method: 'DELETE',
    }),

  adjustInventoryStock: (itemId: string, delta: number) =>
    requestJson<GymState>(`/api/inventory/${itemId}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta }),
    }),

  updateSheetsConfig: (
    config: Partial<SheetsSyncConfig> & { webhookUrl?: string; clearWebhook?: boolean }
  ) =>
    requestJson<GymState>('/api/sheets/config', {
      method: 'PUT',
      body: JSON.stringify(config),
    }),

  testSheetsConnection: () =>
    requestJson<{ ok: boolean; state: GymState; logEntry: SheetsSyncLog; message: string }>(
      '/api/sheets/test',
      { method: 'POST' }
    ),

  runSheetsSync: (trigger: 'Manual' | 'Scheduled' | 'Auto' = 'Manual') =>
    requestJson<{ ok: boolean; state: GymState; logEntry: SheetsSyncLog; error?: string }>(
      '/api/sheets/sync',
      {
        method: 'POST',
        body: JSON.stringify({ trigger }),
      }
    ),
};
