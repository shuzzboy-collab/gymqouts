import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { AttendanceRecord, MemberCheckInProfile } from '../types/gym';
import { gymApi } from '../services/api';
import { formatCurrency, formatShortDate, formatTimeOnly } from '../utils/gymLogic';

const CHECKIN_STORAGE_KEY = 'gymquots_checkin_member_v1';

interface StoredMemberSession {
  memberId: string;
  memberCode: string;
  name: string;
}

type CheckInStep = 'loading' | 'verify' | 'confirm' | 'result' | 'duplicate';

function readStoredSession(): StoredMemberSession | null {
  try {
    const raw = localStorage.getItem(CHECKIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredMemberSession>;
    if (parsed && typeof parsed.memberId === 'string' && parsed.memberId) {
      return {
        memberId: parsed.memberId,
        memberCode: parsed.memberCode ?? '',
        name: parsed.name ?? '',
      };
    }
  } catch {
    // Ignore invalid storage entries
  }
  return null;
}

function saveStoredSession(profile: MemberCheckInProfile): void {
  const payload: StoredMemberSession = {
    memberId: profile.id,
    memberCode: profile.memberCode,
    name: profile.name,
  };
  localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(payload));
}

function clearStoredSession(): void {
  localStorage.removeItem(CHECKIN_STORAGE_KEY);
}

export function MemberCheckInPage() {
  const [step, setStep] = useState<CheckInStep>('loading');
  const [profile, setProfile] = useState<MemberCheckInProfile | null>(null);
  const [recentCheckIn, setRecentCheckIn] = useState<{
    timestamp: string;
    retryAfterText: string;
  } | null>(null);

  // First-time verification inputs
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [submittingCheckIn, setSubmittingCheckIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Latest completed check-in result
  const [checkInRecord, setCheckInRecord] = useState<AttendanceRecord | null>(null);
  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);

  useEffect(() => {
    const saved = readStoredSession();
    if (!saved) {
      setStep('verify');
      return;
    }

    let cancelled = false;
    gymApi
      .getMemberCheckInProfile(saved.memberId)
      .then((res) => {
        if (cancelled) return;
        setProfile(res.member);
        setRecentCheckIn(res.recentCheckIn);
        saveStoredSession(res.member);
        setStep('confirm');
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredSession();
        setStep('verify');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !/^\d{4}$/.test(pin.trim())) {
      setError('Enter your Member ID or Phone Number and 4-digit PIN.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const res = await gymApi.verifyMemberCheckIn(identifier.trim(), pin.trim());
      saveStoredSession(res.member);
      setProfile(res.member);
      setRecentCheckIn(res.recentCheckIn);
      setStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmCheckIn = async () => {
    if (!profile) return;
    setSubmittingCheckIn(true);
    setError(null);
    try {
      const res = await gymApi.checkInMember({
        memberId: profile.id,
        method: 'QR Scan',
        gate: 'QR Mobile Portal',
      });
      setProfile(res.memberSummary);
      setCheckInRecord(res.record);
      setRecentCheckIn({
        timestamp: res.record.timestamp,
        retryAfterText: '3h',
      });
      setStep('result');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Check-in failed.';
      if (message.toLowerCase().includes('already checked in')) {
        setDuplicateMessage(message);
        setStep('duplicate');
      } else {
        setError(message);
      }
    } finally {
      setSubmittingCheckIn(false);
    }
  };

  const handleSwitchAccount = () => {
    clearStoredSession();
    setProfile(null);
    setRecentCheckIn(null);
    setCheckInRecord(null);
    setDuplicateMessage(null);
    setIdentifier('');
    setPin('');
    setError(null);
    setStep('verify');
  };

  const isFeeDue =
    profile !== null &&
    (profile.dueAmount > 0 || profile.feeStatus === 'Due' || profile.feeStatus === 'Overdue');

  return (
    <div className="min-h-screen bg-[#090B0E] text-zinc-100 flex flex-col justify-between">
      {/* Compact Mobile Top App Bar (<= 56px) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#090B0E]/90 backdrop-blur-md px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#B8FF3B] text-[#090B0E]">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" />
            </svg>
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            GymQuots
          </span>
        </div>

        <a
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Admin</span>
        </a>
      </header>

      {/* Main Mobile-First Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:px-6">
        <div className="w-full max-w-md md:max-w-lg">
          {step === 'loading' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#11151C] p-6 space-y-4">
              <div className="h-6 w-44 animate-pulse rounded bg-white/[0.08]" />
              <div className="h-4 w-64 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
            </div>
          )}

          {/* First-Time Visit: Member ID or Phone Number + 4-digit PIN */}
          {step === 'verify' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#11151C] p-6 sm:p-8 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#B8FF3B]/15 text-[#B8FF3B]">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-white">
                    Member QR Check-In
                  </h1>
                  <p className="text-xs text-zinc-400">
                    Sign in once on this phone to unlock one-tap entry
                  </p>
                </div>
              </div>

              <form onSubmit={handleVerifySubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="checkin-identifier"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Member ID or Phone Number
                  </label>
                  <input
                    id="checkin-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. GQ-1004 or +92 301 6437710"
                    className="mt-1.5 h-12 w-full rounded-xl border border-white/[0.12] bg-[#090B0E] px-4 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkin-pin"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    4-Digit Check-In PIN
                  </label>
                  <input
                    id="checkin-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="mt-1.5 h-12 w-full rounded-xl border border-white/[0.12] bg-[#090B0E] px-4 font-mono text-xl tracking-[0.4em] text-[#B8FF3B] placeholder:text-zinc-600 focus:border-[#B8FF3B] focus:outline-none"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#B8FF3B] px-5 text-sm font-bold text-[#090B0E] hover:bg-[#c8ff66] active:scale-[0.99] disabled:opacity-50 transition-all"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{verifying ? 'Verifying...' : 'Verify & Continue'}</span>
                </button>
              </form>
            </div>
          )}

          {/* Return Visit / Pre-Filled Confirm Check-In */}
          {step === 'confirm' && profile && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#11151C] p-6 sm:p-8 shadow-xl space-y-6">
              <div>
                <p className="text-xs font-medium text-[#B8FF3B]">
                  Saved Member Pass
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-white">
                  {profile.name}
                </h1>
                <p className="mt-1 font-mono text-sm text-zinc-300 tabular-nums">
                  {profile.memberCode} · {profile.plan}
                </p>
              </div>

              <div className="border-y border-white/[0.08] py-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Plan Renewal</span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {formatShortDate(profile.nextDueDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Account Status</span>
                  <span
                    className={`font-medium ${
                      isFeeDue ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {profile.feeStatus}
                    {profile.dueAmount > 0 ? ` (${formatCurrency(profile.dueAmount)} due)` : ''}
                  </span>
                </div>
              </div>

              {recentCheckIn && (
                <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.1] bg-[#090B0E] px-4 py-3 text-xs text-zinc-300">
                  <Clock className="h-4 w-4 text-[#B8FF3B] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Recent check-in logged at{' '}
                    <strong className="font-mono text-white">
                      {formatTimeOnly(recentCheckIn.timestamp)}
                    </strong>
                    . Next entry unlocks in{' '}
                    <strong className="font-mono text-[#B8FF3B]">
                      {recentCheckIn.retryAfterText}
                    </strong>
                    .
                  </span>
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                >
                  {error}
                </p>
              )}

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={submittingCheckIn}
                  onClick={() => void handleConfirmCheckIn()}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#B8FF3B] px-5 text-base font-bold text-[#090B0E] hover:bg-[#c8ff66] active:scale-[0.99] disabled:opacity-50 transition-all"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>{submittingCheckIn ? 'Checking In...' : 'Confirm Check-In'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Not you? Switch Account</span>
                </button>
              </div>
            </div>
          )}

          {/* Post Check-In Result: Full-Width Green (Paid) OR Amber/Red Warning (Fee Due/Overdue) */}
          {step === 'result' && profile && checkInRecord && (
            <div className="space-y-4">
              {!isFeeDue ? (
                /* PAID SUCCESS SCREEN (Full-Width Green) */
                <section
                  aria-label="Check-In Success"
                  className="w-full rounded-2xl border border-emerald-400/50 bg-emerald-600 p-6 sm:p-8 text-white shadow-2xl"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                      <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
                        Access Granted
                      </p>
                      <h1 className="font-display text-2xl font-bold text-white">
                        Checked In Successfully
                      </h1>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-white/25 pt-5 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-emerald-100">Member</span>
                      <span className="font-semibold text-white text-right">
                        {profile.name} ({profile.memberCode})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-emerald-100">Check-In Time</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {formatTimeOnly(checkInRecord.timestamp)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-emerald-100">Plan Expiry Date</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {formatShortDate(profile.nextDueDate)}
                      </span>
                    </div>
                  </div>

                  {profile.feeStatus === 'Expiring Soon' && (
                    <p className="mt-4 rounded-xl bg-black/20 px-4 py-2.5 text-xs text-emerald-50">
                      Reminder: Your {profile.plan} cycle expires soon on{' '}
                      <strong className="font-mono">{formatShortDate(profile.nextDueDate)}</strong>.
                    </p>
                  )}
                </section>
              ) : (
                /* FEE DUE / OVERDUE WARNING SCREEN (Full-Width Amber/Red) */
                <section
                  aria-label="Fee Due Check-In Warning"
                  className="w-full rounded-2xl border border-amber-400/60 bg-gradient-to-br from-amber-600 via-rose-700 to-rose-900 p-6 sm:p-8 text-white shadow-2xl"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/25 text-amber-300">
                      <AlertTriangle className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                        Checked In (Fee Due)
                      </p>
                      <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                        Fee Due — Please renew at reception
                      </h1>
                    </div>
                  </div>

                  <div className="mt-6 rounded-xl bg-black/30 p-4 flex items-center justify-between gap-4">
                    <span className="text-sm text-amber-100">Balance Owed</span>
                    <span className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                      {formatCurrency(profile.dueAmount)}
                    </span>
                  </div>

                  <div className="mt-5 border-t border-white/20 pt-4 space-y-2.5 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-amber-100">Member</span>
                      <span className="font-semibold text-white">
                        {profile.name} ({profile.memberCode})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-amber-100">Check-In Time</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {formatTimeOnly(checkInRecord.timestamp)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-amber-100">Attendance Note</span>
                      <span className="font-mono text-xs font-semibold text-amber-200">
                        {checkInRecord.notes}
                      </span>
                    </div>
                  </div>
                </section>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('confirm')}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-white/[0.12] bg-[#11151C] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#11151C] px-4 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Not you? Switch Account</span>
                </button>
              </div>
            </div>
          )}

          {/* 3-Hour Duplicate Check-In Guard Screen */}
          {step === 'duplicate' && profile && (
            <div className="rounded-2xl border border-amber-400/35 bg-[#11151C] p-6 sm:p-8 shadow-xl space-y-5">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400">
                  <Clock className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-white">
                    Already Checked In
                  </h1>
                  <p className="mt-1 text-xs text-zinc-300 leading-relaxed">
                    {duplicateMessage ||
                      `${profile.name} (${profile.memberCode}) already checked in within the last 3 hours.`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('confirm')}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] px-4 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Switch Account</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="px-4 py-4 text-center text-xs text-zinc-500 border-t border-white/[0.06]">
        GymQuots — Powered by GoMet Digital Marketing Agency
      </footer>
    </div>
  );
}
