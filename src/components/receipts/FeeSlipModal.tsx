import { useState } from 'react';
import { Download, MessageCircle, Printer, X } from 'lucide-react';
import type { FeeReceipt } from '../../types/gym';
import {
  buildReceiptWhatsAppUrl,
  formatCurrency,
  formatShortDate,
  formatTimeOnly,
} from '../../utils/gymLogic';
import { downloadFeeReceiptPdf, type ReceiptPrintFormat } from '../../utils/pdfGenerator';

interface FeeSlipModalProps {
  gymName: string;
  receipt: FeeReceipt;
  onClose: () => void;
}

export function FeeSlipModal({ gymName, receipt, onClose }: FeeSlipModalProps) {
  const [printFormat, setPrintFormat] = useState<ReceiptPrintFormat>('a4');

  const coverageText = `${formatShortDate(receipt.coverageStart)} – ${formatShortDate(receipt.coverageEnd)}`;
  const whatsAppUrl = buildReceiptWhatsAppUrl(receipt, gymName);

  const handleDownloadPdf = () => {
    downloadFeeReceiptPdf(receipt, gymName, printFormat);
  };

  const handlePrintSlip = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div
        className={`w-full rounded-2xl border border-white/[0.12] bg-[#11151C] shadow-2xl transition-all print:border-0 print:bg-white print:text-black print:shadow-none ${
          printFormat === 'thermal'
            ? 'max-w-[360px] print:max-w-[80mm] print:mx-auto'
            : 'max-w-2xl print:max-w-none'
        }`}
      >
        {/* Top Control Toolbar (Hidden on Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setPrintFormat('a4')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                printFormat === 'a4'
                  ? 'bg-[#B8FF3B] text-[#090B0E] font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              A4 Slip
            </button>
            <button
              type="button"
              onClick={() => setPrintFormat('thermal')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                printFormat === 'thermal'
                  ? 'bg-[#B8FF3B] text-[#090B0E] font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              80mm Thermal
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Printable Document Canvas */}
        <div className={printFormat === 'thermal' ? 'p-5 print:p-2' : 'p-6 sm:p-7 print:p-4'}>
          {/* GymQuots Brand Header */}
          <div
            className={`flex gap-4 border-b border-white/[0.1] pb-4 print:border-zinc-300 ${
              printFormat === 'thermal'
                ? 'flex-col items-center text-center'
                : 'flex-wrap items-start justify-between'
            }`}
          >
            <div className={`flex items-center gap-3 ${printFormat === 'thermal' ? 'flex-col' : ''}`}>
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
                  id="receipt-modal-title"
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

            <div className={printFormat === 'thermal' ? 'text-center' : 'text-right'}>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Official Fee Receipt
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#B8FF3B] print:text-black tabular-nums">
                {receipt.receiptNo}
              </p>
              <p className="mt-0.5 font-mono text-xs text-zinc-400 print:text-zinc-600 tabular-nums">
                {formatShortDate(receipt.paidAt)} · {formatTimeOnly(receipt.paidAt)}
              </p>
            </div>
          </div>

          {/* Member & Plan Details */}
          <div
            className={`mt-5 grid gap-4 text-xs ${
              printFormat === 'thermal' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Member Details
              </p>
              <p className="text-sm font-semibold text-white print:text-black">{receipt.memberName}</p>
              <p className="font-mono text-zinc-300 print:text-zinc-800">
                ID: {receipt.memberCode}
              </p>
              <p className="font-mono text-zinc-400 print:text-zinc-700">
                Phone: {receipt.memberPhone || 'Not on file'}
              </p>
            </div>

            <div className={`space-y-1 ${printFormat === 'thermal' ? '' : 'sm:text-right'}`}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 print:text-zinc-600">
                Plan & Coverage
              </p>
              <p className="text-sm font-semibold text-white print:text-black">{receipt.plan}</p>
              <p className="font-mono text-zinc-300 print:text-zinc-800 tabular-nums">
                {coverageText}
              </p>
              <p className="text-zinc-400 print:text-zinc-700">
                Method: <strong className="text-zinc-200 print:text-black">{receipt.paymentMethod}</strong>
              </p>
            </div>
          </div>

          {/* Financial Breakdown */}
          <div className="mt-5 border-t border-b border-dashed border-white/[0.15] py-4 space-y-2.5 text-sm print:border-zinc-400">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400 print:text-zinc-700">Standard Fee</span>
              <span className="font-mono text-zinc-200 print:text-black tabular-nums">
                {formatCurrency(receipt.standardFee)}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-zinc-400 print:text-zinc-700">Discount</span>
              <span className="font-mono text-emerald-400 print:text-zinc-900 tabular-nums">
                -{formatCurrency(receipt.discount)}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5 font-semibold print:border-zinc-300">
              <span className="text-white print:text-black">Amount Paid</span>
              <span className="font-mono text-lg text-[#B8FF3B] print:text-black tabular-nums">
                {formatCurrency(receipt.totalAmount)}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400 print:text-zinc-700">Balance Due</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  receipt.balanceDue > 0
                    ? 'text-amber-400 print:text-black'
                    : 'text-emerald-400 print:text-zinc-800'
                }`}
              >
                {formatCurrency(receipt.balanceDue)}
              </span>
            </div>
          </div>

          {receipt.notes && (
            <p className="mt-3 text-xs text-zinc-400 print:text-zinc-700">
              Note: {receipt.notes}
            </p>
          )}

          {/* Slip Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 print:text-zinc-600">
            <span>Issued by: {receipt.issuedBy}</span>
            <span>GymQuots — Powered by GoMet Digital Marketing Agency</span>
          </div>
        </div>

        {/* Bottom Action Buttons (Hidden on Print) */}
        <div className="no-print flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.08] px-5 py-4">
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handlePrintSlip}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Slip</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
