import { Check, Download, Printer, X } from 'lucide-react';
import type { Payslip } from '../../types/gym';
import { formatCurrency, formatShortDate } from '../../utils/gymLogic';
import { downloadPayslipPdf } from '../../utils/pdfGenerator';
import { StatusText } from '../StatusText';

interface PayslipModalProps {
  gymName: string;
  payslip: Payslip;
  onClose: () => void;
  onMarkPaid: (payslipId: string) => Promise<void>;
}

export function PayslipModal({
  gymName,
  payslip,
  onClose,
  onMarkPaid,
}: PayslipModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="view-payslip-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-white/[0.12] bg-[#11151C] shadow-2xl print:max-w-none print:border-0 print:bg-white print:text-black print:shadow-none">
        {/* Top Modal Close Bar */}
        <div className="no-print flex items-center justify-between border-b border-white/[0.08] px-6 py-3.5">
          <span className="text-xs font-medium text-zinc-400">
            A4 Printable Salary Statement
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payslip view"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Printable Payslip Body */}
        <div className="p-6 sm:p-7 print:p-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.1] pb-4 print:border-zinc-300">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#B8FF3B] text-[#090B0E] print:border print:border-black">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" />
                </svg>
              </div>
              <div>
                <h2
                  id="view-payslip-title"
                  className="font-display text-xl font-bold text-white print:text-black"
                >
                  GymQuots
                </h2>
                <p className="text-xs font-medium text-[#B8FF3B] print:text-zinc-800">{gymName}</p>
                <p className="text-[11px] text-zinc-400 print:text-zinc-600">
                  Powered by GoMet Digital Marketing Agency
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Employee Payslip
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#B8FF3B] print:text-black tabular-nums">
                {payslip.payslipNo}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300 print:text-zinc-700">
                {payslip.monthLabel}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-start justify-between gap-4 text-xs">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Staff / Trainer
              </p>
              <p className="text-sm font-semibold text-white print:text-black">
                {payslip.staffName}
              </p>
              <p className="font-mono text-zinc-300 print:text-zinc-800">
                {payslip.staffCode || 'STF'} · {payslip.role}
              </p>
              {payslip.staffPhone && (
                <p className="font-mono text-zinc-400 print:text-zinc-700">
                  Phone: {payslip.staffPhone}
                </p>
              )}
            </div>

            <div className="text-right space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Payout Status
              </p>
              <div className="flex justify-end">
                <StatusText status={payslip.status} />
              </div>
              <p className="font-mono text-zinc-400 print:text-zinc-700 tabular-nums">
                Generated: {formatShortDate(payslip.generatedAt)}
              </p>
              {payslip.paidAt && (
                <p className="font-mono text-emerald-400 print:text-zinc-800 tabular-nums">
                  Paid: {formatShortDate(payslip.paidAt)}
                </p>
              )}
            </div>
          </div>

          {/* Salary Formula Table */}
          <div className="mt-5 border-t border-b border-white/[0.1] py-4 space-y-2.5 text-sm print:border-zinc-300">
            <div className="flex justify-between">
              <span className="text-zinc-400 print:text-zinc-700">Base Salary</span>
              <span className="font-mono text-zinc-200 print:text-black tabular-nums">
                {formatCurrency(payslip.baseSalary)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400 print:text-zinc-700">
                PT Commission ({payslip.sessionsCompleted} sessions
                {payslip.sessionRate > 0 ? ` × ${formatCurrency(payslip.sessionRate)}` : ''})
              </span>
              <span className="font-mono text-emerald-400 print:text-black tabular-nums">
                +{formatCurrency(payslip.sessionCommission)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400 print:text-zinc-700">Bonuses</span>
              <span className="font-mono text-emerald-400 print:text-black tabular-nums">
                +{formatCurrency(payslip.bonus)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400 print:text-zinc-700">Deductions / Advances</span>
              <span className="font-mono text-rose-400 print:text-black tabular-nums">
                -{formatCurrency(payslip.deductions)}
              </span>
            </div>

            <div className="flex justify-between border-t border-white/[0.08] pt-3 font-semibold print:border-zinc-300">
              <span className="text-white print:text-black">Net Pay</span>
              <span className="font-mono text-xl text-[#B8FF3B] print:text-black tabular-nums">
                {formatCurrency(payslip.netPay)}
              </span>
            </div>
          </div>

          {payslip.notes && (
            <p className="mt-3 text-xs text-zinc-400 print:text-zinc-700">
              Notes: {payslip.notes}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 print:text-zinc-600">
            <span>Base + Commissions + Bonuses − Deductions = Net Pay</span>
            <span>GymQuots — Powered by GoMet Digital Marketing Agency</span>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="no-print flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.08] px-6 py-4">
          {payslip.status === 'Pending' && (
            <button
              type="button"
              onClick={() => void onMarkPaid(payslip.id)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark Paid</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.06] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Payslip</span>
          </button>
          <button
            type="button"
            onClick={() => downloadPayslipPdf(payslip, gymName)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
