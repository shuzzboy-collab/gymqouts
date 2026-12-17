import { useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileText,
  Pencil,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { Payslip, PayslipStatus, StaffMember } from '../types/gym';
import { calculatePayslipTotals, formatCurrency } from '../utils/gymLogic';
import { downloadPayslipPdf } from '../utils/pdfGenerator';
import { StatusText } from '../components/StatusText';
import { StaffFormModal, type StaffFormPayload } from '../components/staff/StaffFormModal';
import { GeneratePayslipModal } from '../components/staff/GeneratePayslipModal';
import { PayslipModal } from '../components/staff/PayslipModal';

interface StaffPayslipsPageProps {
  gymName: string;
  staff: StaffMember[];
  payslips: Payslip[];
  onAddStaff: (payload: StaffFormPayload) => Promise<void>;
  onUpdateStaff: (staffId: string, payload: StaffFormPayload) => Promise<void>;
  onDeleteStaff: (staffId: string) => Promise<void>;
  onGeneratePayslip: (
    staffId: string,
    payload: {
      sessionsCompleted: number;
      bonus: number;
      deductions: number;
      monthLabel: string;
      notes?: string;
    }
  ) => Promise<Payslip>;
  onMarkPayslipPaid: (payslipId: string) => Promise<void>;
}

export function StaffPayslipsPage({
  gymName,
  staff,
  payslips,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onGeneratePayslip,
  onMarkPayslipPaid,
}: StaffPayslipsPageProps) {
  const [staffSearch, setStaffSearch] = useState('');
  const [payslipSearch, setPayslipSearch] = useState('');
  const [payslipStatusFilter, setPayslipStatusFilter] = useState<'All' | PayslipStatus>('All');

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffModalMode, setStaffModalMode] = useState<'create' | 'edit'>('create');
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);

  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [generatorStaff, setGeneratorStaff] = useState<StaffMember | null>(null);
  const [viewingPayslip, setViewingPayslip] = useState<Payslip | null>(null);

  const activeViewingPayslip = viewingPayslip
    ? payslips.find((p) => p.id === viewingPayslip.id) ?? viewingPayslip
    : null;

  const totalPayrollPaid = payslips
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + p.netPay, 0);
  const totalPayrollPending = payslips
    .filter((p) => p.status === 'Pending')
    .reduce((sum, p) => sum + p.netPay, 0);

  const filteredStaff = staff.filter((member) => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      member.name.toLowerCase().includes(q) ||
      member.staffCode.toLowerCase().includes(q) ||
      member.role.toLowerCase().includes(q) ||
      member.phone.toLowerCase().includes(q)
    );
  });

  const filteredPayslips = payslips.filter((slip) => {
    if (payslipStatusFilter !== 'All' && slip.status !== payslipStatusFilter) {
      return false;
    }
    const q = payslipSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      slip.payslipNo.toLowerCase().includes(q) ||
      slip.staffName.toLowerCase().includes(q) ||
      slip.role.toLowerCase().includes(q) ||
      slip.monthLabel.toLowerCase().includes(q)
    );
  });

  const openAddStaff = () => {
    setStaffModalMode('create');
    setEditingStaff(null);
    setStaffModalOpen(true);
  };

  const openEditStaff = (member: StaffMember) => {
    setStaffModalMode('edit');
    setEditingStaff(member);
    setStaffModalOpen(true);
  };

  const handleStaffSubmit = async (payload: StaffFormPayload) => {
    if (staffModalMode === 'edit' && editingStaff) {
      await onUpdateStaff(editingStaff.id, payload);
    } else {
      await onAddStaff(payload);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deletingStaff) return;
    setDeletingBusy(true);
    try {
      await onDeleteStaff(deletingStaff.id);
      setDeletingStaff(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleGenerateSubmit = async (
    staffId: string,
    payload: {
      sessionsCompleted: number;
      bonus: number;
      deductions: number;
      monthLabel: string;
      notes?: string;
    }
  ) => {
    const created = await onGeneratePayslip(staffId, payload);
    setGeneratorStaff(null);
    setViewingPayslip(created);
  };

  return (
    <div className="space-y-6">
      {/* Payroll Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 no-print">
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Active Coaches & Staff</span>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {staff.filter((s) => s.active).length}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">{staff.length} total team profiles</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Disbursed Payroll</span>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {formatCurrency(totalPayrollPaid)}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">Marked paid in issued history</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Pending Payslips</span>
          <p className="mt-2 font-display text-3xl font-bold text-amber-400 tabular-nums">
            {formatCurrency(totalPayrollPending)}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {payslips.filter((p) => p.status === 'Pending').length} awaiting payout
          </p>
        </div>
      </div>

      {/* Staff & Trainer Roster */}
      <section className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden no-print">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Staff & Trainer Roster</h2>
            <p className="text-xs text-zinc-400">
              Manage coaches and staff, base salary, and per-session PT commissions
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="staff-search" className="sr-only">
                Search staff roster
              </label>
              <input
                id="staff-search"
                type="search"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search name, role, phone..."
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={openAddStaff}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add Staff / Trainer</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                <th className="px-5 py-3 font-medium">Staff Member</th>
                <th className="px-4 py-3 font-medium">Role & Shift</th>
                <th className="px-4 py-3 font-medium text-right">Base Salary</th>
                <th className="px-4 py-3 font-medium text-right">PT Rate & Sessions</th>
                <th className="px-4 py-3 font-medium text-right">Est. Total</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredStaff.map((member) => {
                const est = calculatePayslipTotals(
                  member.baseSalary,
                  member.sessionsCompleted,
                  member.sessionRate
                );
                return (
                  <tr key={member.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-zinc-100 whitespace-nowrap">{member.name}</p>
                        {!member.active && (
                          <span className="text-[11px] text-zinc-500">· Inactive</span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 font-mono whitespace-nowrap">
                        {member.staffCode} · {member.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-zinc-200 whitespace-nowrap">{member.role}</p>
                      <p className="text-xs text-zinc-400 font-mono whitespace-nowrap">
                        {member.shift}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-zinc-200 tabular-nums whitespace-nowrap">
                      {formatCurrency(member.baseSalary)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-zinc-300 tabular-nums whitespace-nowrap">
                      {formatCurrency(member.sessionRate)}/session · {member.sessionsCompleted}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(est.netPay)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditStaff(member)}
                          aria-label={`Edit ${member.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStaff(member)}
                          aria-label={`Delete ${member.name}`}
                          className="inline-flex items-center justify-center rounded-lg border border-white/[0.1] p-1.5 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setGeneratorStaff(member)}
                          aria-label={`Generate payslip for ${member.name}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-3 py-1.5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Generate Payslip</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Generated Payslips History */}
      <section className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden no-print">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Issued Payslips History</h2>
            <p className="text-xs text-zinc-400">
              Monthly salary statements with downloadable PDFs and payout tracking
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.06]">
              {(['All', 'Paid', 'Pending'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPayslipStatusFilter(status)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    payslipStatusFilter === status
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="relative sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="payslip-history-search" className="sr-only">
                Search issued payslips
              </label>
              <input
                id="payslip-history-search"
                type="search"
                value={payslipSearch}
                onChange={(e) => setPayslipSearch(e.target.value)}
                placeholder="Search payslip #, staff, period..."
                className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                <th className="px-5 py-3 font-medium">Payslip #</th>
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Period</th>
                <th className="px-4 py-3 font-medium">Breakdown</th>
                <th className="px-4 py-3 font-medium text-right">Net Pay</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filteredPayslips.map((slip) => (
                <tr key={slip.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#B8FF3B] whitespace-nowrap">
                    {slip.payslipNo}
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-zinc-100 whitespace-nowrap">{slip.staffName}</p>
                    <p className="text-xs text-zinc-400 whitespace-nowrap">
                      {slip.staffCode || 'STF'} · {slip.role}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-zinc-300 whitespace-nowrap">
                    {slip.monthLabel}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                    Base {formatCurrency(slip.baseSalary)} + Comm{' '}
                    {formatCurrency(slip.sessionCommission)}
                    {slip.bonus > 0 ? ` + Bonus ${formatCurrency(slip.bonus)}` : ''}
                    {slip.deductions > 0 ? ` − Ded ${formatCurrency(slip.deductions)}` : ''}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap">
                    {formatCurrency(slip.netPay)}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <StatusText status={slip.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {slip.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => void onMarkPayslipPaid(slip.id)}
                          aria-label={`Mark payslip ${slip.payslipNo} paid`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mark Paid</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewingPayslip(slip)}
                        aria-label={`View payslip ${slip.payslipNo}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06] whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPayslipPdf(slip, gymName)}
                        aria-label={`Download PDF ${slip.payslipNo}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#B8FF3B]/15 border border-[#B8FF3B]/30 px-2.5 py-1.5 text-xs font-medium text-[#B8FF3B] hover:bg-[#B8FF3B]/25 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Staff Modal */}
      <StaffFormModal
        open={staffModalOpen}
        mode={staffModalMode}
        initialStaff={editingStaff}
        onClose={() => setStaffModalOpen(false)}
        onSubmit={handleStaffSubmit}
      />

      {/* Delete Staff Confirmation Modal */}
      {deletingStaff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-staff-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
            <h2 id="delete-staff-title" className="font-display text-lg font-semibold text-white">
              Remove Staff Member?
            </h2>
            <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
              Remove <strong className="text-zinc-200">{deletingStaff.name}</strong> ({deletingStaff.staffCode}) from the active roster? Issued payslips will remain preserved in payroll history.
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="h-9 rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDeleteStaff()}
                className="h-9 rounded-lg bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {deletingBusy ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Payslip Generator Modal */}
      <GeneratePayslipModal
        staffMember={generatorStaff}
        onClose={() => setGeneratorStaff(null)}
        onSubmit={handleGenerateSubmit}
      />

      {/* Printable & Downloadable Payslip Modal */}
      {activeViewingPayslip && (
        <PayslipModal
          gymName={gymName}
          payslip={activeViewingPayslip}
          onClose={() => setViewingPayslip(null)}
          onMarkPaid={onMarkPayslipPaid}
        />
      )}
    </div>
  );
}
