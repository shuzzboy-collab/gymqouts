import { useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  Layers,
  Pencil,
  QrCode,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { downloadFeeReceiptPdf } from '../utils/pdfGenerator';
import type {
  FeeReceipt,
  Member,
  MemberFilterTab,
  MembershipPlan,
  MembershipPlanConfig,
  PaymentMethod,
  StaffMember,
} from '../types/gym';
import type { MemberFormPayload } from '../services/api';
import {
  filterMembers,
  formatCurrency,
  formatShortDate,
  generateNextMemberCode,
  getLocalTodayISO,
  isExpiringWithinDays,
} from '../utils/gymLogic';
import { StatusText } from '../components/StatusText';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { MembershipPlansModal } from '../components/members/MembershipPlansModal';
import { MemberFormModal } from '../components/members/MemberFormModal';
import { RecordPaymentModal } from '../components/members/RecordPaymentModal';
import { DeleteMemberModal } from '../components/members/DeleteMemberModal';

interface MembersFeesPageProps {
  members: Member[];
  plans: MembershipPlanConfig[];
  staff: StaffMember[];
  onCreatePlan: (payload: { name: string; durationDays: number; fee: number }) => Promise<void>;
  onUpdatePlan: (
    planId: string,
    payload: { name: string; durationDays: number; fee: number }
  ) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onAddMember: (payload: MemberFormPayload) => Promise<void>;
  onUpdateMember: (memberId: string, payload: MemberFormPayload) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
  onCollectFee: (
    memberId: string,
    payload: {
      amount: number;
      discount: number;
      paymentMethod: PaymentMethod;
      periodLabel: string;
      notes?: string;
    }
  ) => Promise<FeeReceipt>;
  onViewReceipt: (receipt: FeeReceipt) => void;
}

export function MembersFeesPage({
  members,
  plans,
  staff,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onCollectFee,
  onViewReceipt,
}: MembersFeesPageProps) {
  const today = getLocalTodayISO();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberFilterTab>('All');
  const [planFilter, setPlanFilter] = useState<'All' | MembershipPlan>('All');

  // Modals state
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [memberFormOpen, setMemberFormOpen] = useState(false);
  const [memberFormMode, setMemberFormMode] = useState<'create' | 'edit'>('create');
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  const [paymentMember, setPaymentMember] = useState<Member | null>(null);
  const [qrMember, setQrMember] = useState<Member | null>(null);

  const [deletingMember, setDeletingMember] = useState<Member | null>(null);
  const [deletingInProgress, setDeletingInProgress] = useState(false);

  const [lastIssuedReceipt, setLastIssuedReceipt] = useState<FeeReceipt | null>(null);

  const filtered = filterMembers(members, search, statusFilter, planFilter, today);

  const paidCount = members.filter((m) => m.feeStatus === 'Paid').length;
  const dueCount = members.filter((m) => m.feeStatus === 'Due').length;
  const overdueCount = members.filter((m) => m.feeStatus === 'Overdue').length;
  const expiringSoonCount = members.filter((m) =>
    isExpiringWithinDays(m.nextDueDate, today, 7)
  ).length;

  const memberCountByPlanId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of members) {
      counts[m.planId] = (counts[m.planId] ?? 0) + 1;
    }
    return counts;
  }, [members]);

  const nextMemberCode = useMemo(() => generateNextMemberCode(members), [members]);

  const openAddMemberModal = () => {
    setMemberFormMode('create');
    setEditingMember(null);
    setMemberFormOpen(true);
  };

  const openEditMemberModal = (member: Member) => {
    setMemberFormMode('edit');
    setEditingMember(member);
    setMemberFormOpen(true);
  };

  const handleMemberFormSubmit = async (payload: MemberFormPayload) => {
    if (memberFormMode === 'edit' && editingMember) {
      await onUpdateMember(editingMember.id, payload);
    } else {
      await onAddMember(payload);
    }
  };

  const handleRecordPayment = async (
    memberId: string,
    payload: {
      amount: number;
      discount: number;
      paymentMethod: PaymentMethod;
      periodLabel: string;
      notes?: string;
    }
  ) => {
    const receipt = await onCollectFee(memberId, payload);
    setLastIssuedReceipt(receipt);
  };

  const handleConfirmDelete = async () => {
    if (!deletingMember) return;
    setDeletingInProgress(true);
    try {
      await onDeleteMember(deletingMember.id);
      setDeletingMember(null);
    } finally {
      setDeletingInProgress(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Membership Plans (Fee Structure) Strip */}
      <section
        aria-label="Membership Plans Structure"
        className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-white">
              Membership Plans & Fee Structure
            </h2>
            <p className="text-xs text-zinc-400">
              Active tiers auto-fill standard fee and renewal cycle dates when enrolling or renewing members
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlansModalOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-zinc-100 hover:border-[#B8FF3B] hover:text-[#B8FF3B] transition-colors whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Membership Plans ({plans.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0B0E13] px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100 truncate">{plan.name}</p>
                <p className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                  {plan.durationDays} days · {memberCountByPlanId[plan.id] ?? 0} members
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#B8FF3B] tabular-nums shrink-0">
                {formatCurrency(plan.fee)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Latest Payment Confirmation Banner */}
      {lastIssuedReceipt && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs"
        >
          <div className="flex items-center gap-2.5 text-emerald-200">
            <Receipt className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              Payment recorded for <strong>{lastIssuedReceipt.memberName}</strong> (
              <span className="font-mono">{formatCurrency(lastIssuedReceipt.totalAmount)}</span> via{' '}
              {lastIssuedReceipt.paymentMethod}) — Receipt{' '}
              <span className="font-mono">{lastIssuedReceipt.receiptNo}</span> issued.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => downloadFeeReceiptPdf(lastIssuedReceipt, 'GymQuots Athletic Club', 'a4')}
              className="inline-flex items-center gap-1 font-medium text-emerald-200 hover:text-white whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => onViewReceipt(lastIssuedReceipt)}
              className="font-semibold text-[#B8FF3B] hover:underline whitespace-nowrap"
            >
              View Fee Slip
            </button>
            <button
              type="button"
              onClick={() => setLastIssuedReceipt(null)}
              aria-label="Dismiss payment notice"
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Toolbar: Quick Filter Tabs + Plan Filter + Search + Add Member */}
      <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Filter members by billing status"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.06]"
          >
            {(
              [
                { id: 'All', label: `All (${members.length})` },
                { id: 'Paid', label: `Paid (${paidCount})` },
                { id: 'Due', label: `Due (${dueCount})` },
                { id: 'Overdue', label: `Overdue (${overdueCount})` },
                { id: 'Expiring in 7 Days', label: `Expiring in 7 Days (${expiringSoonCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white/[0.14] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="member-plan-filter">
            Filter by plan
          </label>
          <select
            id="member-plan-filter"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value as 'All' | MembershipPlan)}
            className="h-9 rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-xs text-zinc-200 focus:border-[#B8FF3B] focus:outline-none"
          >
            <option value="All">All Plans</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.name}>
                {plan.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="members-search" className="sr-only">
              Search members
            </label>
            <input
              id="members-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, name, phone, PIN..."
              className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={openAddMemberModal}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* Members Profiles & Fees Table */}
      <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No members match your current filters.
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Clear your search query or enroll a new member to see profiles here.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('All');
                setPlanFilter('All');
              }}
              className="mt-4 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] text-zinc-400">
                  <th className="px-3.5 py-3 font-medium">Member</th>
                  <th className="px-2.5 py-3 font-medium">PIN</th>
                  <th className="px-2.5 py-3 font-medium">Assigned Plan</th>
                  <th className="px-2.5 py-3 font-medium">Join / Due Date</th>
                  <th className="px-2.5 py-3 font-medium text-right">Fee / Paid / Bal</th>
                  <th className="px-2.5 py-3 font-medium">Status</th>
                  <th className="px-3.5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((member) => (
                  <tr key={member.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="font-medium text-zinc-100">
                            {member.name}
                          </span>
                          {!member.active && (
                            <span className="text-[11px] text-zinc-500">· Paused</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-400 font-mono whitespace-nowrap">
                          <span className="font-semibold text-[#B8FF3B]">{member.memberCode}</span>
                          {' · '}
                          {member.phone}
                        </p>
                      </div>
                    </td>

                    <td className="px-2.5 py-3 whitespace-nowrap">
                      <span className="font-mono text-xs font-semibold tracking-wider text-zinc-200 tabular-nums">
                        {member.pin}
                      </span>
                    </td>

                    <td className="px-2.5 py-3">
                      <p className="text-xs font-medium text-zinc-200 whitespace-nowrap">
                        {member.plan}
                      </p>
                      <p className="text-[11px] text-zinc-400 whitespace-nowrap">
                        {member.trainerAssigned}
                      </p>
                    </td>

                    <td className="px-2.5 py-3 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      <p className="text-zinc-400">In: {formatShortDate(member.joinedDate)}</p>
                      <p className="text-zinc-200 mt-0.5">
                        Due: {formatShortDate(member.nextDueDate)}
                      </p>
                    </td>

                    <td className="px-2.5 py-3 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                      <p className="text-zinc-300">
                        {formatCurrency(member.amountPaid)} / {formatCurrency(member.totalFee)}
                      </p>
                      <p className="mt-0.5 font-semibold">
                        Bal:{' '}
                        <span
                          className={
                            member.dueAmount > 0 ? 'text-amber-400' : 'text-emerald-400'
                          }
                        >
                          {formatCurrency(member.dueAmount)}
                        </span>
                      </p>
                    </td>

                    <td className="px-2.5 py-3 whitespace-nowrap">
                      <StatusText status={member.feeStatus} />
                    </td>

                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPaymentMember(member)}
                          aria-label={`Mark Paid / Record Payment for ${member.name}`}
                          className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            member.dueAmount > 0 || member.feeStatus === 'Overdue'
                              ? 'bg-[#B8FF3B] text-[#090B0E] font-semibold hover:bg-[#c8ff66]'
                              : 'border border-white/[0.12] text-zinc-200 hover:border-[#B8FF3B] hover:text-[#B8FF3B]'
                          }`}
                        >
                          <CreditCard className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Mark Paid / Record Payment</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditMemberModal(member)}
                          aria-label={`Edit ${member.name}`}
                          title="Edit Member"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setQrMember(member)}
                          aria-label={`Show QR pass for ${member.name}`}
                          title="Member QR Pass"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                          <QrCode className="h-3 w-3" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingMember(member)}
                          aria-label={`Delete ${member.name}`}
                          title="Delete Member"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Membership Plans CRUD Modal */}
      <MembershipPlansModal
        open={plansModalOpen}
        onClose={() => setPlansModalOpen(false)}
        plans={plans}
        memberCountByPlanId={memberCountByPlanId}
        onCreatePlan={onCreatePlan}
        onUpdatePlan={onUpdatePlan}
        onDeletePlan={onDeletePlan}
      />

      {/* Add / Edit Member Modal */}
      <MemberFormModal
        open={memberFormOpen}
        mode={memberFormMode}
        initialMember={editingMember}
        nextMemberCode={nextMemberCode}
        plans={plans}
        staff={staff}
        onClose={() => setMemberFormOpen(false)}
        onSubmit={handleMemberFormSubmit}
      />

      {/* Mark Paid / Record Payment Modal */}
      <RecordPaymentModal
        member={paymentMember}
        plans={plans}
        onClose={() => setPaymentMember(null)}
        onSubmitPayment={handleRecordPayment}
      />

      {/* Delete Member Confirmation Modal */}
      <DeleteMemberModal
        member={deletingMember}
        deleting={deletingInProgress}
        onClose={() => setDeletingMember(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Individual Member QR Pass Modal */}
      {qrMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-qr-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between text-left">
              <div>
                <h2 id="member-qr-title" className="font-display text-lg font-semibold text-white">
                  {qrMember.name}
                </h2>
                <p className="text-xs text-zinc-400 font-mono">
                  {qrMember.memberCode} · PIN {qrMember.pin} · {qrMember.plan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrMember(null)}
                aria-label="Close member pass modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 flex justify-center rounded-xl border border-white/[0.06] bg-[#090B0E] p-5">
              <QrCodeCanvas
                value={JSON.stringify({
                  memberCode: qrMember.memberCode,
                  pin: qrMember.pin,
                  name: qrMember.name,
                  plan: qrMember.plan,
                })}
                size={188}
                label={`Member QR Pass for ${qrMember.name}`}
              />
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Scan at GymQuots turnstile or enter PIN <strong className="font-mono text-zinc-200">{qrMember.pin}</strong> at reception.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
