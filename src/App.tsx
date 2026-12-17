/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import type {
  CheckInMethod,
  FeeReceipt,
  GymState,
  NavPageId,
  PaymentMethod,
  SheetsSyncConfig,
} from './types/gym';
import { gymApi, type InventoryFormPayload, type MemberFormPayload } from './services/api';
import type { StaffFormPayload } from './components/staff/StaffFormModal';
import { computeDashboardMetrics, getLocalTodayISO } from './utils/gymLogic';
import { Layout } from './components/Layout';
import { ReceptionQrModal } from './components/ReceptionQrModal';
import { DashboardOverview } from './pages/DashboardOverview';
import { MembersFeesPage } from './pages/MembersFeesPage';
import { AttendanceQrPage } from './pages/AttendanceQrPage';
import { FeeSlipsPage } from './pages/FeeSlipsPage';
import { StaffPayslipsPage } from './pages/StaffPayslipsPage';
import { InventoryPage } from './pages/InventoryPage';
import { SheetsSyncPage } from './pages/SheetsSyncPage';
import { MemberCheckInPage } from './pages/MemberCheckInPage';

export default function App() {
  const isMemberCheckInRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/checkin';

  if (isMemberCheckInRoute) {
    return <MemberCheckInPage />;
  }

  return <AdminDashboardApp />;
}

function AdminDashboardApp() {
  const [state, setState] = useState<GymState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receptionQrOpen, setReceptionQrOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<FeeReceipt | null>(null);

  const loadGymState = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await gymApi.getState();
      setState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load gym dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGymState();
  }, []);

  if (loading && !state) {
    return (
      <div className="min-h-screen bg-[#090B0E] text-zinc-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.08] bg-[#11151C] p-6">
          <div className="h-6 w-40 animate-pulse rounded bg-white/[0.08]" />
          <div className="h-4 w-64 animate-pulse rounded bg-white/[0.06]" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="h-20 animate-pulse rounded-xl bg-white/[0.06]" />
            <div className="h-20 animate-pulse rounded-xl bg-white/[0.06]" />
          </div>
        </div>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="min-h-screen bg-[#090B0E] text-zinc-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#11151C] p-6 text-center">
          <h1 className="font-display text-lg font-semibold text-white">
            Unable to Connect to GymQuots Server
          </h1>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={() => void loadGymState()}
            className="mt-5 h-10 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66]"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return null;
  }

  const metrics = computeDashboardMetrics(state, getLocalTodayISO());

  const handleCreatePlan = async (payload: {
    name: string;
    durationDays: number;
    fee: number;
  }) => {
    const updated = await gymApi.createPlan(payload);
    setState(updated);
  };

  const handleUpdatePlan = async (
    planId: string,
    payload: { name: string; durationDays: number; fee: number }
  ) => {
    const updated = await gymApi.updatePlan(planId, payload);
    setState(updated);
  };

  const handleDeletePlan = async (planId: string) => {
    const updated = await gymApi.deletePlan(planId);
    setState(updated);
  };

  const handleAddMember = async (payload: MemberFormPayload) => {
    const updated = await gymApi.addMember(payload);
    setState(updated);
  };

  const handleUpdateMember = async (memberId: string, payload: MemberFormPayload) => {
    const updated = await gymApi.updateMember(memberId, payload);
    setState(updated);
  };

  const handleDeleteMember = async (memberId: string) => {
    const updated = await gymApi.deleteMember(memberId);
    setState(updated);
  };

  const handleCollectFee = async (
    memberId: string,
    payload: {
      amount: number;
      discount: number;
      paymentMethod: PaymentMethod;
      periodLabel: string;
      notes?: string;
    }
  ): Promise<FeeReceipt> => {
    const res = await gymApi.collectMemberFee(memberId, payload);
    setState(res.state);
    return res.receipt;
  };

  const handleCheckIn = async (payload: {
    memberId?: string;
    memberCode?: string;
    method: CheckInMethod;
    gate: string;
    notes?: string;
  }) => {
    const res = await gymApi.checkInMember(payload);
    setState(res.state);
  };

  const handleSimulateReceptionScan = async (memberId: string) => {
    const res = await gymApi.checkInMember({
      memberId,
      method: 'QR Scan',
      gate: 'Main Turnstile',
    });
    setState(res.state);
  };

  const handleAddStaff = async (payload: StaffFormPayload) => {
    const updated = await gymApi.addStaff(payload);
    setState(updated);
  };

  const handleUpdateStaff = async (staffId: string, payload: StaffFormPayload) => {
    const updated = await gymApi.updateStaff(staffId, payload);
    setState(updated);
  };

  const handleDeleteStaff = async (staffId: string) => {
    const updated = await gymApi.deleteStaff(staffId);
    setState(updated);
  };

  const handleGeneratePayslip = async (
    staffId: string,
    payload: {
      sessionsCompleted: number;
      bonus: number;
      deductions: number;
      monthLabel: string;
      notes?: string;
    }
  ) => {
    const res = await gymApi.generatePayslip(staffId, payload);
    setState(res.state);
    return res.payslip;
  };

  const handleMarkPayslipPaid = async (payslipId: string) => {
    const updated = await gymApi.markPayslipPaid(payslipId);
    setState(updated);
  };

  const handleAdjustInventory = async (itemId: string, delta: number) => {
    const updated = await gymApi.adjustInventoryStock(itemId, delta);
    setState(updated);
  };

  const handleAddInventoryItem = async (payload: InventoryFormPayload) => {
    const updated = await gymApi.addInventoryItem(payload);
    setState(updated);
  };

  const handleUpdateInventoryItem = async (itemId: string, payload: InventoryFormPayload) => {
    const updated = await gymApi.updateInventoryItem(itemId, payload);
    setState(updated);
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    const updated = await gymApi.deleteInventoryItem(itemId);
    setState(updated);
  };

  const handleSaveSheetsConfig = async (
    config: Partial<SheetsSyncConfig> & { webhookUrl?: string; clearWebhook?: boolean }
  ) => {
    const updated = await gymApi.updateSheetsConfig(config);
    setState(updated);
  };

  const handleTestSheetsConnection = async () => {
    const res = await gymApi.testSheetsConnection();
    setState(res.state);
    return { ok: res.ok, message: res.message };
  };

  const handleRunSheetsSync = async () => {
    const res = await gymApi.runSheetsSync('Manual');
    setState(res.state);
    return { ok: res.ok, message: res.error || res.logEntry.summary };
  };

  const handleViewReceiptFromMembers = (receipt: FeeReceipt) => {
    setSelectedReceipt(receipt);
    setActivePage('receipts');
  };

  return (
    <>
      <Layout
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={setMobileMenuOpen}
        onOpenReceptionQr={() => setReceptionQrOpen(true)}
        lowStockCount={metrics.lowStockCount}
      >
        {activePage === 'overview' && (
          <DashboardOverview
            state={state}
            onNavigate={setActivePage}
            onOpenReceptionQr={() => setReceptionQrOpen(true)}
            onQuickRestock={(itemId) => handleAdjustInventory(itemId, 10)}
          />
        )}

        {activePage === 'members' && (
          <MembersFeesPage
            members={state.members}
            plans={state.plans}
            staff={state.staff}
            onCreatePlan={handleCreatePlan}
            onUpdatePlan={handleUpdatePlan}
            onDeletePlan={handleDeletePlan}
            onAddMember={handleAddMember}
            onUpdateMember={handleUpdateMember}
            onDeleteMember={handleDeleteMember}
            onCollectFee={handleCollectFee}
            onViewReceipt={handleViewReceiptFromMembers}
          />
        )}

        {activePage === 'attendance' && (
          <AttendanceQrPage
            gymName={state.gymName}
            members={state.members}
            attendance={state.attendance}
            onCheckIn={handleCheckIn}
            onOpenReceptionQr={() => setReceptionQrOpen(true)}
          />
        )}

        {activePage === 'receipts' && (
          <FeeSlipsPage
            gymName={state.gymName}
            receipts={state.receipts}
            selectedReceipt={selectedReceipt}
            onSelectReceipt={setSelectedReceipt}
          />
        )}

        {activePage === 'staff' && (
          <StaffPayslipsPage
            gymName={state.gymName}
            staff={state.staff}
            payslips={state.payslips}
            onAddStaff={handleAddStaff}
            onUpdateStaff={handleUpdateStaff}
            onDeleteStaff={handleDeleteStaff}
            onGeneratePayslip={handleGeneratePayslip}
            onMarkPayslipPaid={handleMarkPayslipPaid}
          />
        )}

        {activePage === 'inventory' && (
          <InventoryPage
            inventory={state.inventory}
            onAdjustStock={handleAdjustInventory}
            onAddItem={handleAddInventoryItem}
            onUpdateItem={handleUpdateInventoryItem}
            onDeleteItem={handleDeleteInventoryItem}
          />
        )}

        {activePage === 'sheets' && (
          <SheetsSyncPage
            config={state.sheetsConfig}
            logs={state.syncLogs}
            onSaveConfig={handleSaveSheetsConfig}
            onTestConnection={handleTestSheetsConnection}
            onRunSync={handleRunSheetsSync}
          />
        )}
      </Layout>

      <ReceptionQrModal
        open={receptionQrOpen}
        onClose={() => setReceptionQrOpen(false)}
        gymName={state.gymName}
        receptionCode={state.receptionCode}
        members={state.members}
        onSimulateCheckIn={handleSimulateReceptionScan}
      />
    </>
  );
}
