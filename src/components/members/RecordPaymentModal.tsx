import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { Member, MembershipPlanConfig, PaymentMethod } from '../../types/gym';
import {
  applyMemberPayment,
  formatCurrency,
  formatShortDate,
  getLocalTodayISO,
} from '../../utils/gymLogic';
import { StatusText } from '../StatusText';

interface RecordPaymentModalProps {
  member: Member | null;
  plans: MembershipPlanConfig[];
  onClose: () => void;
  onSubmitPayment: (
    memberId: string,
    payload: {
      amount: number;
      discount: number;
      paymentMethod: PaymentMethod;
      periodLabel: string;
      notes?: string;
    }
  ) => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank Transfer', 'JazzCash', 'EasyPaisa'];

export function RecordPaymentModal({
  member,
  plans,
  onClose,
  onSubmitPayment,
}: RecordPaymentModalProps) {
  const [amountPaid, setAmountPaid] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [periodLabel, setPeriodLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!member) return;
    const defaultCharge = member.dueAmount > 0 ? member.dueAmount : member.totalFee;
    setAmountPaid(String(defaultCharge));
    setDiscount('0');
    setPaymentMethod('Cash');
    setPeriodLabel(`${member.plan} Renewal`);
    setNotes('');
    setError(null);
  }, [member]);

  if (!member) {
    return null;
  }

  const today = getLocalTodayISO();
  const matchedPlan = plans.find((p) => p.id === member.planId);
  const durationDays = matchedPlan?.durationDays ?? 30;

  const numericAmount = Math.max(0, Number(amountPaid || 0));
  const numericDiscount = Math.max(0, Number(discount || 0));

  const preview = applyMemberPayment({
    member,
    amountPaidInput: numericAmount,
    discountInput: numericDiscount,
    durationDays,
    todayISO: today,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(numericAmount) || (numericAmount <= 0 && numericDiscount <= 0)) {
      setError('Enter a positive payment amount or discount.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitPayment(member.id, {
        amount: numericAmount,
        discount: numericDiscount,
        paymentMethod,
        periodLabel: periodLabel.trim() || `${member.plan} · ${durationDays} Days`,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="record-payment-title" className="font-display text-lg font-semibold text-white">
              Mark Paid / Record Payment
            </h2>
            <p className="text-xs text-zinc-400 font-mono">
              {member.name} · {member.memberCode} · {member.plan}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record payment modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="rp-amount" className="block text-xs font-medium text-zinc-300">
                Amount Paid ($)
              </label>
              <input
                id="rp-amount"
                type="number"
                min="0"
                step="0.01"
                required
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rp-discount" className="block text-xs font-medium text-zinc-300">
                Discount ($)
              </label>
              <input
                id="rp-discount"
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rp-method" className="block text-xs font-medium text-zinc-300">
              Payment Method
            </label>
            <select
              id="rp-method"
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

          <div>
            <label htmlFor="rp-period" className="block text-xs font-medium text-zinc-300">
              Receipt Period Label
            </label>
            <input
              id="rp-period"
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rp-notes" className="block text-xs font-medium text-zinc-300">
              Notes (Optional)
            </label>
            <input
              id="rp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified JazzCash Trx #8842"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          {/* Live Automatic Update Preview */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0B0E13] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">New Balance Due</span>
              <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                {formatCurrency(preview.dueAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Updated Next Due Date</span>
              <span className="font-mono text-zinc-100 tabular-nums">
                {formatShortDate(preview.nextDueDate)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Updated Status</span>
              <StatusText status={preview.feeStatus} />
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
              disabled={submitting}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Updating...' : 'Confirm & Update'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
