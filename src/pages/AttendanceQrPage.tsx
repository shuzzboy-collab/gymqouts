import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  QrCode,
  Search,
  UserCheck,
} from 'lucide-react';
import type { AttendanceRecord, CheckInMethod, Member } from '../types/gym';
import {
  filterAttendanceRecords,
  formatShortDate,
  formatTimeOnly,
  getLocalTodayISO,
} from '../utils/gymLogic';
import { QrStandeeCard } from '../components/QrStandeeCard';
import { StatusText } from '../components/StatusText';

interface AttendanceQrPageProps {
  gymName: string;
  members: Member[];
  attendance: AttendanceRecord[];
  onCheckIn: (payload: {
    memberId?: string;
    memberCode?: string;
    method: CheckInMethod;
    gate: string;
    notes?: string;
  }) => Promise<void>;
  onOpenReceptionQr: () => void;
}

export function AttendanceQrPage({
  gymName,
  members,
  attendance,
  onCheckIn,
  onOpenReceptionQr,
}: AttendanceQrPageProps) {
  const today = getLocalTodayISO();
  const checkInUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/checkin` : 'http://localhost:3000/checkin';

  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id ?? '');
  const [codeInput, setCodeInput] = useState('');
  const [method, setMethod] = useState<CheckInMethod>('QR Scan');
  const [gate, setGate] = useState('Main Turnstile');
  const [notesInput, setNotesInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  const [dateFilter, setDateFilter] = useState<string>(today);
  const [search, setSearch] = useState('');

  const todayLogs = attendance.filter((a) => a.date === today);
  const todayCount = todayLogs.length;
  const qrCount = todayLogs.filter((a) => a.method === 'QR Scan').length;
  const feeDueCount = todayLogs.filter(
    (a) => a.notes.includes('Fee Due') || a.planStatus === 'Due' || a.planStatus === 'Overdue'
  ).length;

  const filteredLogs = filterAttendanceRecords(attendance, dateFilter, search);

  const handleDeskCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const targetId = codeInput.trim() ? undefined : selectedMemberId || members[0]?.id;
      const targetCode = codeInput.trim() || undefined;
      if (!targetId && !targetCode) {
        throw new Error('Select a member or enter a Member ID / 4-digit PIN.');
      }

      await onCheckIn({
        memberId: targetId,
        memberCode: targetCode,
        method,
        gate,
        notes: notesInput.trim() || undefined,
      });

      const matched = targetCode
        ? members.find(
            (m) =>
              m.memberCode.toLowerCase() === targetCode.toLowerCase() || m.pin === targetCode
          )
        : members.find((m) => m.id === targetId);

      const hasFeeDue =
        matched &&
        (matched.dueAmount > 0 || matched.feeStatus === 'Due' || matched.feeStatus === 'Overdue');

      setStatusMessage({
        type: hasFeeDue ? 'warn' : 'ok',
        text: hasFeeDue
          ? `${matched?.name} checked in — flagged as Checked In (Fee Due).`
          : `${matched?.name ?? 'Member'} checked in via ${method}.`,
      });
      setCodeInput('');
      setNotesInput('');
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to record check-in.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Row: Printable QR Standee Card + Instant Desk Check-In & Floor Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col">
          <QrStandeeCard gymName={gymName} checkInUrl={checkInUrl} />
        </div>

        <div className="no-print lg:col-span-7 flex flex-col justify-between gap-6">
          {/* Desk Check-In Form */}
          <form
            onSubmit={handleDeskCheckIn}
            className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Front Desk & Manual Check-In
                </h2>
                <p className="text-xs text-zinc-400">
                  Enforces 3-hour duplicate check-in protection and flags unpaid dues automatically
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenReceptionQr}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#B8FF3B] hover:text-[#B8FF3B] transition-colors whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quick Modal QR</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="checkin-member-select"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Select Member
                </label>
                <select
                  id="checkin-member-select"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
                >
                  {members
                    .filter((m) => m.active)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.memberCode}) — {m.feeStatus}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="checkin-code-input"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Or Enter Member ID / 4-Digit PIN
                </label>
                <input
                  id="checkin-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="e.g. GQ-1004 or 6582"
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="checkin-method" className="block text-xs font-medium text-zinc-300">
                  Entry Method
                </label>
                <select
                  id="checkin-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as CheckInMethod)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
                >
                  <option value="QR Scan">QR Scan</option>
                  <option value="Front Desk">Front Desk</option>
                  <option value="Member Pass">Member Pass</option>
                </select>
              </div>

              <div>
                <label htmlFor="checkin-gate" className="block text-xs font-medium text-zinc-300">
                  Access Gate
                </label>
                <select
                  id="checkin-gate"
                  value={gate}
                  onChange={(e) => setGate(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
                >
                  <option value="Main Turnstile">Main Turnstile</option>
                  <option value="Reception Desk">Reception Desk</option>
                  <option value="Strength Floor">Strength Floor</option>
                </select>
              </div>

              <div>
                <label htmlFor="checkin-notes" className="block text-xs font-medium text-zinc-300">
                  Notes (Optional)
                </label>
                <input
                  id="checkin-notes"
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Guest pass, locker #..."
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex-1 min-w-[200px]">
                {statusMessage && (
                  <p
                    role="status"
                    className={`flex items-center gap-1.5 text-xs ${
                      statusMessage.type === 'ok'
                        ? 'text-emerald-400'
                        : statusMessage.type === 'warn'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {statusMessage.type === 'ok' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{statusMessage.text}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Logging...' : 'Check In Member'}</span>
              </button>
            </div>
          </form>

          {/* Daily Floor Metrics Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4">
              <span className="text-xs font-medium text-zinc-400">Today’s Check-Ins</span>
              <p className="mt-2 font-display text-2xl font-bold text-white tabular-nums">
                {todayCount}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">3h duplicate guard active</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4">
              <span className="text-xs font-medium text-zinc-400">QR Self Check-Ins</span>
              <p className="mt-2 font-display text-2xl font-bold text-[#B8FF3B] tabular-nums">
                {qrCount}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">Scanned via /checkin gate</p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4">
              <span className="text-xs font-medium text-zinc-400">Fee Due Alerts Today</span>
              <p className="mt-2 font-display text-2xl font-bold text-amber-400 tabular-nums">
                {feeDueCount}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">Flagged for reception renewal</p>
            </div>
          </div>
        </div>
      </div>

      {/* Daily Attendance Log Table */}
      <div className="no-print rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-base font-semibold text-white mr-2">
              Daily Attendance Log
            </h2>

            <div className="inline-flex items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setDateFilter(today)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  dateFilter === today
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Today ({todayCount})
              </button>
              <button
                type="button"
                onClick={() => setDateFilter('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  dateFilter === 'all'
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All History ({attendance.length})
              </button>
            </div>

            <div className="relative flex items-center">
              <Calendar
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="attendance-date-filter" className="sr-only">
                Filter by specific date
              </label>
              <input
                id="attendance-date-filter"
                type="date"
                value={dateFilter === 'all' ? '' : dateFilter}
                onChange={(e) => setDateFilter(e.target.value || 'all')}
                className="h-9 rounded-lg border border-white/[0.1] bg-[#090B0E] pl-8 pr-2.5 font-mono text-xs text-zinc-200 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="relative sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="attendance-search" className="sr-only">
              Search attendance logs
            </label>
            <input
              id="attendance-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Member ID, name, notes..."
              className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No attendance entries match the selected date or search filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setDateFilter('all');
                setSearch('');
              }}
              className="mt-3 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
            >
              Show All Attendance Logs
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Member ID</th>
                  <th className="px-4 py-3 font-medium">Member Name</th>
                  <th className="px-4 py-3 font-medium">Plan Status</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredLogs.slice(0, 50).map((rec) => {
                  const isFeeDueNote = rec.notes.includes('Fee Due');
                  return (
                    <tr key={rec.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatShortDate(rec.date)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-200 tabular-nums whitespace-nowrap">
                        {formatTimeOnly(rec.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#B8FF3B] tabular-nums whitespace-nowrap">
                        {rec.memberCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-100 whitespace-nowrap">
                          {rec.memberName}
                        </p>
                        <p className="text-[11px] text-zinc-400 whitespace-nowrap">
                          {rec.plan} · {rec.method}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText status={rec.planStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            isFeeDueNote
                              ? 'font-medium text-amber-400'
                              : 'text-zinc-300'
                          }
                        >
                          {rec.notes}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
