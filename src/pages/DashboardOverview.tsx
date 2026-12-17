import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  DollarSign,
  Package,
  QrCode,
  Users,
} from 'lucide-react';
import type { GymState, NavPageId } from '../types/gym';
import {
  computeAttendanceTrend,
  computeDashboardMetrics,
  formatCurrency,
  formatTimeOnly,
  getLocalTodayISO,
  getRecentWeekDates,
} from '../utils/gymLogic';
import { StatusText } from '../components/StatusText';

interface DashboardOverviewProps {
  state: GymState;
  onNavigate: (page: NavPageId) => void;
  onOpenReceptionQr: () => void;
  onQuickRestock: (itemId: string) => Promise<void>;
}

export function DashboardOverview({
  state,
  onNavigate,
  onOpenReceptionQr,
  onQuickRestock,
}: DashboardOverviewProps) {
  const today = getLocalTodayISO();
  const metrics = computeDashboardMetrics(state, today);
  const weekDates = getRecentWeekDates();
  const trend = computeAttendanceTrend(state.attendance, weekDates);
  const maxAttendance = Math.max(1, ...trend.map((t) => t.count));

  const recentCheckIns = state.attendance.slice(0, 6);
  const totalRevenuePool = metrics.paidRevenue + metrics.dueRevenue;
  const paidPercent =
    totalRevenuePool > 0 ? Math.round((metrics.paidRevenue / totalRevenuePool) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section aria-label="Key Performance Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Active Members */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Active Members</span>
            <Users className="h-4 w-4 text-[#B8FF3B]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-white tabular-nums">
            {metrics.activeMembers}
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            {metrics.totalMembers} total enrolled · {metrics.totalMembers - metrics.activeMembers} paused
          </p>
        </div>

        {/* Today's Check-Ins */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Today’s Check-Ins</span>
            <ClipboardCheck className="h-4 w-4 text-[#B8FF3B]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-white tabular-nums">
            {metrics.todayCheckIns}
          </p>
          <p className="mt-1.5 text-xs text-zinc-400">
            QR turnstile & front desk entries
          </p>
        </div>

        {/* Paid Revenue */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Paid Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {formatCurrency(metrics.paidRevenue)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
            {metrics.collectionRate}% collection rate · {state.receipts.length} receipts
          </p>
        </div>

        {/* Due Revenue & Low Stock Alert */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Due & Overdue Fees</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-amber-400 tabular-nums">
            {formatCurrency(metrics.dueRevenue)}
          </p>
          <p className="mt-1.5 text-xs tabular-nums">
            <span className={metrics.lowStockCount > 0 ? 'text-rose-400 font-medium' : 'text-zinc-400'}>
              {metrics.lowStockCount} low-stock inventory {metrics.lowStockCount === 1 ? 'alert' : 'alerts'}
            </span>
          </p>
        </div>
      </section>

      {/* Main Analytics + Quick Reception QR Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Paid vs. Due Revenue & 7-Day Attendance */}
        <div className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Paid vs. Due Revenue & Weekly Check-Ins
              </h2>
              <p className="text-xs text-zinc-400">
                Billing collection split and 7-day member floor traffic
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B8FF3B] hover:underline whitespace-nowrap"
            >
              <span>Manage Fees</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Paid vs Due Revenue Bar */}
          <div className="mt-5 border-b border-white/[0.08] pb-5">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-zinc-300 tabular-nums">
                Collected: <strong className="text-emerald-400 font-mono">{formatCurrency(metrics.paidRevenue)}</strong> ({paidPercent}%)
              </span>
              <span className="text-zinc-300 tabular-nums">
                Outstanding: <strong className="text-amber-400 font-mono">{formatCurrency(metrics.dueRevenue)}</strong> ({100 - paidPercent}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] flex">
              <div
                style={{ width: `${paidPercent}%` }}
                className="h-full bg-emerald-400 transition-all duration-300"
              />
              <div
                style={{ width: `${100 - paidPercent}%` }}
                className="h-full bg-amber-400 transition-all duration-300"
              />
            </div>
          </div>

          {/* 7-Day Attendance Bar Chart */}
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-4">
              <span>7-Day Check-In Volume</span>
              <span className="font-mono tabular-nums">
                Peak: {maxAttendance} visits/day
              </span>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-36">
              {trend.map((day) => {
                const heightPct = Math.max(12, Math.round((day.count / maxAttendance) * 100));
                const isToday = day.date === today;
                return (
                  <div key={day.date} className="flex flex-col items-center justify-end h-full gap-2">
                    <span className="font-mono text-xs tabular-nums text-zinc-300">
                      {day.count}
                    </span>
                    <div className="w-full flex items-end justify-center h-24">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[36px] rounded-t-md transition-all ${
                          isToday ? 'bg-[#B8FF3B]' : 'bg-white/[0.16] hover:bg-white/[0.26]'
                        }`}
                        title={`${day.label} (${day.date}): ${day.count} check-ins`}
                      />
                    </div>
                    <span className={`text-xs ${isToday ? 'text-[#B8FF3B] font-semibold' : 'text-zinc-400'}`}>
                      {isToday ? 'Today' : day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Low-Stock Inventory Alerts & Quick Reception Card */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Package
                  className={`h-4 w-4 shrink-0 ${
                    metrics.lowStockCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                  aria-hidden="true"
                />
                <h2 className="font-display text-lg font-semibold text-white whitespace-nowrap">
                  Low-Stock Alerts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-[#B8FF3B] hover:underline whitespace-nowrap shrink-0"
              >
                View All
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                data-testid="overview-low-stock-count"
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                  metrics.lowStockCount > 0
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {metrics.lowStockCount} Low Stock
              </span>
              <span className="text-xs text-zinc-400">
                At or below minimum threshold
              </span>
            </div>

            {metrics.lowStockItems.length === 0 ? (
              <div className="mt-6 border-t border-white/[0.08] pt-5 text-sm text-zinc-400">
                All inventory SKUs are above minimum thresholds.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {metrics.lowStockItems.map((item) => (
                  <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-100 truncate">{item.name}</p>
                      <p className="text-xs text-rose-300 font-mono tabular-nums mt-0.5">
                        {item.quantity} {item.unit} left · Min {item.reorderThreshold}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickRestock(item.id)}
                      aria-label={`Restock 10 ${item.name}`}
                      className="rounded-lg border border-white/[0.12] px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:border-[#B8FF3B] hover:text-[#B8FF3B] transition-colors whitespace-nowrap shrink-0"
                    >
                      +10 Restock
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6 border-t border-white/[0.08] pt-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-200">Front Desk Gate</p>
              <p className="text-xs text-zinc-400 font-mono whitespace-nowrap truncate">
                {state.receptionCode}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenReceptionQr}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] px-3 py-2 text-xs font-medium text-zinc-100 hover:border-[#B8FF3B] hover:text-[#B8FF3B] transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open QR</span>
            </button>
          </div>
        </div>
      </section>

      {/* Recent Check-Ins & Pending Member Fees */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Check-Ins */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Recent Check-Ins
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#B8FF3B] hover:underline"
            >
              <span>Attendance Desk</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                  <th className="pb-2.5 font-medium">Member</th>
                  <th className="pb-2.5 font-medium">Method</th>
                  <th className="pb-2.5 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {recentCheckIns.map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-zinc-100">{rec.memberName}</p>
                      <p className="text-xs text-zinc-400 font-mono">
                        {rec.memberCode} · {rec.plan}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-zinc-300">
                      {rec.method}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                      {formatTimeOnly(rec.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Members with Due / Overdue Fees */}
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Outstanding Member Balances
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#B8FF3B] hover:underline"
            >
              <span>Fee Slips</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                  <th className="pb-2.5 font-medium">Member</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {state.members
                  .filter((m) => m.dueAmount > 0)
                  .slice(0, 6)
                  .map((member) => (
                    <tr key={member.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-zinc-100">{member.name}</p>
                        <p className="text-xs text-zinc-400 font-mono">
                          {member.memberCode} · {member.plan}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusText status={member.feeStatus} />
                      </td>
                      <td className="py-2.5 text-right font-mono text-sm font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
                        {formatCurrency(member.dueAmount)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
