import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { StaffMember, StaffRole } from '../../types/gym';

export interface StaffFormPayload {
  name: string;
  role: StaffRole;
  phone: string;
  email: string;
  baseSalary: number;
  sessionRate: number;
  sessionsCompleted: number;
  shift: string;
  active: boolean;
}

interface StaffFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialStaff: StaffMember | null;
  onClose: () => void;
  onSubmit: (payload: StaffFormPayload) => Promise<void>;
}

const STAFF_ROLES: StaffRole[] = [
  'Head Coach',
  'Strength Trainer',
  'Conditioning Coach',
  'Personal Trainer',
  'Front Desk Lead',
  'Operations Manager',
];

export function StaffFormModal({
  open,
  mode,
  initialStaff,
  onClose,
  onSubmit,
}: StaffFormModalProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>('Personal Trainer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [baseSalary, setBaseSalary] = useState('2200');
  const [sessionRate, setSessionRate] = useState('30');
  const [sessionsCompleted, setSessionsCompleted] = useState('0');
  const [shift, setShift] = useState('09:00 – 17:00');
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialStaff) {
      setName(initialStaff.name);
      setRole(initialStaff.role);
      setPhone(initialStaff.phone);
      setEmail(initialStaff.email);
      setBaseSalary(String(initialStaff.baseSalary));
      setSessionRate(String(initialStaff.sessionRate));
      setSessionsCompleted(String(initialStaff.sessionsCompleted));
      setShift(initialStaff.shift);
      setActive(initialStaff.active);
    } else {
      setName('');
      setRole('Personal Trainer');
      setPhone('');
      setEmail('');
      setBaseSalary('2200');
      setSessionRate('30');
      setSessionsCompleted('0');
      setShift('09:00 – 17:00');
      setActive(true);
    }
    setError(null);
  }, [open, mode, initialStaff]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSalary = Number(baseSalary);
    const parsedRate = Number(sessionRate);
    if (!name.trim() || !phone.trim()) {
      setError('Staff name and phone number are required.');
      return;
    }
    if (!Number.isFinite(parsedSalary) || parsedSalary < 0 || !Number.isFinite(parsedRate) || parsedRate < 0) {
      setError('Base salary and PT session commission must be valid non-negative numbers.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        role,
        phone: phone.trim(),
        email: email.trim(),
        baseSalary: parsedSalary,
        sessionRate: parsedRate,
        sessionsCompleted: Math.max(0, Math.floor(Number(sessionsCompleted || 0))),
        shift: shift.trim() || '09:00 – 17:00',
        active,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-form-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="staff-form-title" className="font-display text-lg font-semibold text-white">
              {mode === 'edit' ? `Edit Staff · ${initialStaff?.staffCode}` : 'Add Staff or Trainer'}
            </h2>
            <p className="text-xs text-zinc-400">
              Configure role, contact phone, base salary, and per-session PT commission rate
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close staff modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-name" className="block text-xs font-medium text-zinc-300">
                Full Name
              </label>
              <input
                id="staff-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Zara Malik"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="staff-role" className="block text-xs font-medium text-zinc-300">
                Role / Title
              </label>
              <select
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-phone" className="block text-xs font-medium text-zinc-300">
                Phone Number
              </label>
              <input
                id="staff-phone"
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 5550199"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="staff-email" className="block text-xs font-medium text-zinc-300">
                Email (Optional)
              </label>
              <input
                id="staff-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gymquots.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="staff-salary" className="block text-xs font-medium text-zinc-300">
                Base Salary ($)
              </label>
              <input
                id="staff-salary"
                type="number"
                min="0"
                step="0.01"
                required
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="staff-rate" className="block text-xs font-medium text-zinc-300">
                PT Commission ($/session)
              </label>
              <input
                id="staff-rate"
                type="number"
                min="0"
                step="0.01"
                required
                value={sessionRate}
                onChange={(e) => setSessionRate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="staff-shift" className="block text-xs font-medium text-zinc-300">
                Shift Hours
              </label>
              <input
                id="staff-shift"
                type="text"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                placeholder="09:00 – 17:00"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          {mode === 'edit' && (
            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-2.5">
              <span className="text-xs text-zinc-300">Active on Payroll & Trainer Roster</span>
              <button
                type="button"
                role="switch"
                aria-checked={active}
                onClick={() => setActive((prev) => !prev)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/[0.08] text-zinc-400 border border-white/[0.1]'
                }`}
              >
                {active ? 'Active' : 'Inactive'}
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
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
              {submitting ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Add Staff Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
