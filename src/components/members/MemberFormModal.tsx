import { useEffect, useState } from 'react';
import { RefreshCw, Save, X } from 'lucide-react';
import type { Member, MembershipPlanConfig, PaymentMethod, StaffMember } from '../../types/gym';
import type { MemberFormPayload } from '../../services/api';
import {
  addDaysISO,
  computeMemberFeeStatus,
  formatCurrency,
  generateFourDigitPin,
  getLocalTodayISO,
  isValidFourDigitPin,
} from '../../utils/gymLogic';
import { StatusText } from '../StatusText';

interface MemberFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialMember: Member | null;
  nextMemberCode: string;
  plans: MembershipPlanConfig[];
  staff: StaffMember[];
  onClose: () => void;
  onSubmit: (payload: MemberFormPayload) => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank Transfer', 'JazzCash', 'EasyPaisa'];

export function MemberFormModal({
  open,
  mode,
  initialMember,
  nextMemberCode,
  plans,
  staff,
  onClose,
  onSubmit,
}: MemberFormModalProps) {
  const today = getLocalTodayISO();
  const defaultPlan = plans[0];

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [planId, setPlanId] = useState('');
  const [joinedDate, setJoinedDate] = useState(today);
  const [nextDueDate, setNextDueDate] = useState(addDaysISO(today, defaultPlan?.durationDays ?? 30));
  const [totalFee, setTotalFee] = useState(String(defaultPlan?.fee ?? 45));
  const [amountPaid, setAmountPaid] = useState(String(defaultPlan?.fee ?? 45));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [trainerAssigned, setTrainerAssigned] = useState('Unassigned');
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialMember) {
      setName(initialMember.name);
      setPhone(initialMember.phone);
      setEmail(initialMember.email);
      setPin(initialMember.pin);
      setPlanId(initialMember.planId || defaultPlan?.id || '');
      setJoinedDate(initialMember.joinedDate);
      setNextDueDate(initialMember.nextDueDate);
      setTotalFee(String(initialMember.totalFee));
      setAmountPaid(String(initialMember.amountPaid));
      setTrainerAssigned(initialMember.trainerAssigned);
      setActive(initialMember.active);
    } else {
      const plan = plans[0];
      setName('');
      setPhone('');
      setEmail('');
      setPin(generateFourDigitPin());
      setPlanId(plan?.id ?? '');
      setJoinedDate(today);
      setNextDueDate(addDaysISO(today, plan?.durationDays ?? 30));
      setTotalFee(String(plan?.fee ?? 45));
      setAmountPaid(String(plan?.fee ?? 45));
      setPaymentMethod('Cash');
      setTrainerAssigned('Unassigned');
      setActive(true);
    }
    setError(null);
  }, [open, mode, initialMember, plans, defaultPlan?.id, defaultPlan?.durationDays, defaultPlan?.fee, today]);

  if (!open) {
    return null;
  }

  const trainers = staff.filter((s) => s.role.includes('Coach') || s.role.includes('Trainer'));

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const chosen = plans.find((p) => p.id === nextPlanId);
    if (chosen) {
      setTotalFee(String(chosen.fee));
      setNextDueDate(addDaysISO(joinedDate || today, chosen.durationDays));
      if (mode === 'create') {
        setAmountPaid(String(chosen.fee));
      }
    }
  };

  const handleJoinDateChange = (nextJoin: string) => {
    setJoinedDate(nextJoin);
    const chosen = plans.find((p) => p.id === planId);
    if (chosen && nextJoin) {
      setNextDueDate(addDaysISO(nextJoin, chosen.durationDays));
    }
  };

  const numericTotal = Math.max(0, Number(totalFee || 0));
  const numericPaid = Math.min(numericTotal, Math.max(0, Number(amountPaid || 0)));
  const balanceDue = Math.max(0, Math.round((numericTotal - numericPaid) * 100) / 100);
  const projectedStatus = computeMemberFeeStatus(numericTotal, numericPaid, nextDueDate, today);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setError('Full name and phone number are required.');
      return;
    }
    if (!isValidFourDigitPin(pin)) {
      setError('Check-In PIN must be exactly 4 numeric digits.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        pin: pin.trim(),
        planId,
        joinedDate,
        nextDueDate,
        totalFee: numericTotal,
        amountPaid: numericPaid,
        trainerAssigned,
        paymentMethod,
        active,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save member profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-form-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="member-form-title" className="font-display text-lg font-semibold text-white">
              {mode === 'edit' ? `Edit Member · ${initialMember?.memberCode}` : 'Add New Member'}
            </h2>
            <p className="text-xs text-zinc-400 font-mono">
              {mode === 'edit'
                ? `Updating profile for ${initialMember?.name}`
                : `Auto-assigned Member ID: ${nextMemberCode}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member form modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mf-name" className="block text-xs font-medium text-zinc-300">
                Full Name
              </label>
              <input
                id="mf-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bilal Ahmed"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mf-phone" className="block text-xs font-medium text-zinc-300">
                Phone Number
              </label>
              <input
                id="mf-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mf-pin" className="block text-xs font-medium text-zinc-300">
                4-Digit Check-In PIN
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="mf-pin"
                  type="text"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm tracking-widest text-[#B8FF3B] focus:border-[#B8FF3B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPin(generateFourDigitPin())}
                  aria-label="Generate random 4-digit PIN"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 hover:bg-white/[0.06]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="mf-email" className="block text-xs font-medium text-zinc-300">
                Email (Optional)
              </label>
              <input
                id="mf-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mf-trainer" className="block text-xs font-medium text-zinc-300">
                Assigned Coach
              </label>
              <select
                id="mf-trainer"
                value={trainerAssigned}
                onChange={(e) => setTrainerAssigned(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              >
                <option value="Unassigned">Unassigned</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mf-plan" className="block text-xs font-medium text-zinc-300">
                Assigned Plan
              </label>
              <select
                id="mf-plan"
                value={planId}
                onChange={(e) => handlePlanChange(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} ({plan.durationDays}d · {formatCurrency(plan.fee)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mf-join-date" className="block text-xs font-medium text-zinc-300">
                Join Date
              </label>
              <input
                id="mf-join-date"
                type="date"
                required
                value={joinedDate}
                onChange={(e) => handleJoinDateChange(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mf-due-date" className="block text-xs font-medium text-zinc-300">
                Next Due Date
              </label>
              <input
                id="mf-due-date"
                type="date"
                required
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-xs text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mf-total-fee" className="block text-xs font-medium text-zinc-300">
                Total Fee ($)
              </label>
              <input
                id="mf-total-fee"
                type="number"
                min="0"
                step="0.01"
                required
                value={totalFee}
                onChange={(e) => setTotalFee(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mf-amount-paid" className="block text-xs font-medium text-zinc-300">
                Amount Paid ($)
              </label>
              <input
                id="mf-amount-paid"
                type="number"
                min="0"
                step="0.01"
                required
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            {mode === 'create' ? (
              <div>
                <label htmlFor="mf-pay-method" className="block text-xs font-medium text-zinc-300">
                  Initial Payment Method
                </label>
                <select
                  id="mf-pay-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#090B0E] accent-[#B8FF3B]"
                  />
                  <span>Active Membership</span>
                </label>
              </div>
            )}
          </div>

          {/* Live Fee Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0B0E13] px-4 py-3 text-xs">
            <span className="text-zinc-300 font-mono tabular-nums">
              Balance Due:{' '}
              <strong className={balanceDue > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                {formatCurrency(balanceDue)}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Status Preview:</span>
              <StatusText status={projectedStatus} />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? 'Saving...'
                  : mode === 'edit'
                  ? 'Save Changes'
                  : 'Create Member'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
