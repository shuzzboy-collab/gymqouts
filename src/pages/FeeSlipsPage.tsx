import { useState } from 'react';
import { Download, Eye, FileText, MessageCircle, Search } from 'lucide-react';
import type { FeeReceipt, PaymentMethod } from '../types/gym';
import {
  buildReceiptWhatsAppUrl,
  formatCurrency,
  formatShortDate,
  formatTimeOnly,
} from '../utils/gymLogic';
import { downloadFeeReceiptPdf } from '../utils/pdfGenerator';
import { FeeSlipModal } from '../components/receipts/FeeSlipModal';

interface FeeSlipsPageProps {
  gymName: string;
  receipts: FeeReceipt[];
  selectedReceipt: FeeReceipt | null;
  onSelectReceipt: (receipt: FeeReceipt | null) => void;
}

export function FeeSlipsPage({
  gymName,
  receipts,
  selectedReceipt,
  onSelectReceipt,
}: FeeSlipsPageProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'All' | PaymentMethod>('All');

  const filtered = receipts.filter((r) => {
    if (methodFilter !== 'All' && r.paymentMethod !== methodFilter) {
      return false;
    }
    if (!search.trim()) {
      return true;
    }
    const q = search.trim().toLowerCase();
    return (
      r.receiptNo.toLowerCase().includes(q) ||
      r.memberName.toLowerCase().includes(q) ||
      r.memberCode.toLowerCase().includes(q) ||
      r.memberPhone.toLowerCase().includes(q) ||
      r.plan.toLowerCase().includes(q)
    );
  });

  const totalCollected = filtered.reduce((sum, r) => sum + r.totalAmount, 0);
  const totalDiscounts = filtered.reduce((sum, r) => sum + r.discount, 0);

  const handleExportCsv = () => {
    const headers = [
      'Receipt No',
      'Member ID',
      'Member Name',
      'Phone',
      'Plan',
      'Coverage Start',
      'Coverage End',
      'Standard Fee',
      'Discount',
      'Amount Paid',
      'Balance Due',
      'Payment Method',
      'Paid At',
      'Issued By',
    ];
    const rows = filtered.map((r) => [
      r.receiptNo,
      r.memberCode,
      `"${r.memberName}"`,
      `"${r.memberPhone}"`,
      `"${r.plan}"`,
      r.coverageStart,
      r.coverageEnd,
      r.standardFee,
      r.discount,
      r.totalAmount,
      r.balanceDue,
      r.paymentMethod,
      r.paidAt,
      `"${r.issuedBy}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gymquots-fee-slips.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 no-print">
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Issued Fee Slips</span>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {filtered.length}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">Auto-numbered GQ-FEE receipts</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Total Collected</span>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {formatCurrency(totalCollected)}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">Across filtered payment methods</p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Discounts Granted</span>
          <p className="mt-2 font-display text-3xl font-bold text-zinc-100 tabular-nums">
            {formatCurrency(totalDiscounts)}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">Applied across issued slips</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4 lg:flex-row lg:items-center lg:justify-between no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.06]">
            {(['All', 'Cash', 'Bank Transfer', 'JazzCash', 'EasyPaisa'] as const).map((pm) => (
              <button
                key={pm}
                type="button"
                onClick={() => setMethodFilter(pm)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  methodFilter === pm
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {pm}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="receipt-search" className="sr-only">
              Search receipts
            </label>
            <input
              id="receipt-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt #, member, phone..."
              className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/[0.12] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Receipts Ledger */}
      <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden no-print">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No fee receipts match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMethodFilter('All');
              }}
              className="mt-3 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                  <th className="px-5 py-3.5 font-medium">Receipt #</th>
                  <th className="px-4 py-3.5 font-medium">Member</th>
                  <th className="px-4 py-3.5 font-medium">Plan & Coverage</th>
                  <th className="px-4 py-3.5 font-medium">Method</th>
                  <th className="px-4 py-3.5 font-medium text-right">Paid / Due</th>
                  <th className="px-4 py-3.5 font-medium">Issued</th>
                  <th className="px-5 py-3.5 font-medium text-right">Slip Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((receipt) => (
                  <tr key={receipt.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#B8FF3B] whitespace-nowrap">
                      {receipt.receiptNo}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-100 whitespace-nowrap">
                        {receipt.memberName}
                      </p>
                      <p className="text-xs text-zinc-400 font-mono whitespace-nowrap">
                        {receipt.memberCode}
                        {receipt.memberPhone ? ` · ${receipt.memberPhone}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-zinc-200 whitespace-nowrap">{receipt.plan}</p>
                      <p className="text-xs text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                        {formatShortDate(receipt.coverageStart)} – {formatShortDate(receipt.coverageEnd)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-300 whitespace-nowrap">
                      {receipt.paymentMethod}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="font-mono font-semibold text-emerald-400 tabular-nums">
                        {formatCurrency(receipt.totalAmount)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {receipt.discount > 0 ? `Disc ${formatCurrency(receipt.discount)} · ` : ''}
                        {receipt.balanceDue > 0 ? (
                          <span className="text-amber-400">
                            Bal {formatCurrency(receipt.balanceDue)}
                          </span>
                        ) : (
                          'Bal $0'
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                      {formatShortDate(receipt.paidAt)} · {formatTimeOnly(receipt.paidAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectReceipt(receipt)}
                          aria-label={`View receipt ${receipt.receiptNo}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadFeeReceiptPdf(receipt, gymName, 'a4')}
                          aria-label={`Download PDF ${receipt.receiptNo}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#B8FF3B]/15 border border-[#B8FF3B]/30 px-2.5 py-1.5 text-xs font-medium text-[#B8FF3B] hover:bg-[#B8FF3B]/25 whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                        <a
                          href={buildReceiptWhatsAppUrl(receipt, gymName)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Share ${receipt.receiptNo} on WhatsApp`}
                          className="inline-flex items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-300 hover:bg-emerald-500/20"
                          title="Share on WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable & Downloadable Fee Slip Modal */}
      {selectedReceipt && (
        <FeeSlipModal
          gymName={gymName}
          receipt={selectedReceipt}
          onClose={() => onSelectReceipt(null)}
        />
      )}
    </div>
  );
}
