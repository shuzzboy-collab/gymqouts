import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { StaffMember } from '../../types/gym';
import { calculatePayslipTotals, formatCurrency } from '../../utils/gymLogic';

interface GeneratePayslipModalProps {
  staffMember: StaffMember | null;
  onClose: () => void;
  onSubmit: (
    staffId: string,
    payload: {
      sessionsCompleted: number;
      bonus: number;
      deductions: number;
      monthLabel: string;
      notes?: string;
    }
  ) => Promise<void>;
}

export function GeneratePayslipModal({
  staffMember,
  onClose,
  onSubmit,
}: GeneratePayslipModalProps) {
  const [monthLabel, setMonthLabel] = useState('December 2026');
  const [sessions, setSessions] = useState('0');
  const [bonus, setBonus] = useState('0');
  const [deductions, setDeductions] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!staffMember) return;
    setSessions(String(staffMember.sessionsCompleted));
    setBonus('0');
    setDeductions('0');
    setNotes('');
    setMonthLabel('December 2026');
    setError(null);
  }, [staffMember]);

  if (!staffMember) return null;

  const previewCalc = calculatePayslipTotals(
    staffMember.baseSalary,
    Number(sessions || 0),
    staffMember.sessionRate,
    Number(bonus || 0),
    Number(deductions || 0)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(staffMember.id, {
        sessionsCompleted: Math.max(0, Math.floor(Number(sessions || 0))),
        bonus: Math.max(0, Number(bonus || 0)),
        deductions: Math.max(0, Number(deductions || 0)),
        monthLabel: monthLabel.trim() || 'December 2026',
        notes: notes.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate payslip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="generate-payslip-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="generate-payslip-title" className="font-display text-lg font-semibold text-white">
              Monthly Payslip Generator
            </h2>
            <p className="text-xs text-zinc-400">
              {staffMember.name} ({staffMember.staffCode}) · {staffMember.role}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close generate payslip modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="payslip-month" className="block text-xs font-medium text-zinc-300">
              Pay Period
            </label>
            <input
              id="payslip-month"
              type="text"
              required
              value={monthLabel}
              onChange={(e) => setMonthLabel(e.target.value)}
              placeholder="e.g. December 2026"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="payslip-sessions" className="block text-xs font-medium text-zinc-300">
                PT Sessions
              </label>
              <input
                id="payslip-sessions"
                type="number"
                min="0"
                value={sessions}
                onChange={(e) => setSessions(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="payslip-bonus" className="block text-xs font-medium text-zinc-300">
                Bonuses ($)
              </label>
              <input
                id="payslip-bonus"
                type="number"
                min="0"
                step="0.01"
                value={bonus}
                onChange={(e) => setBonus(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="payslip-deductions" className="block text-xs font-medium text-zinc-300">
                Deductions ($)
              </label>
              <input
                id="payslip-deductions"
                type="number"
                min="0"
                step="0.01"
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="payslip-notes" className="block text-xs font-medium text-zinc-300">
              Notes / Advances Details (Optional)
            </label>
            <input
              id="payslip-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Salary advance deduction or retention bonus"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <div className="border-t border-b border-white/[0.08] py-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>Base Salary</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {formatCurrency(previewCalc.baseSalary)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>
                PT Commission ({Math.max(0, Math.floor(Number(sessions || 0)))} ×{' '}
                {formatCurrency(staffMember.sessionRate)})
              </span>
              <span className="font-mono text-emerald-400 tabular-nums">
                +{formatCurrency(previewCalc.sessionCommission)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Bonuses</span>
              <span className="font-mono text-emerald-400 tabular-nums">
                +{formatCurrency(previewCalc.bonus)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Deductions / Advances</span>
              <span className="font-mono text-rose-400 tabular-nums">
                -{formatCurrency(previewCalc.deductions)}
              </span>
            </div>
            <div className="flex justify-between border-t border-white/[0.06] pt-2 text-sm font-semibold text-white">
              <span>Net Pay</span>
              <span className="font-mono text-base text-[#B8FF3B] tabular-nums">
                {formatCurrency(previewCalc.netPay)}
              </span>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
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
              className="h-10 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              {submitting ? 'Generating...' : 'Generate Payslip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
