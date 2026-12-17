import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { MembershipPlanConfig } from '../../types/gym';
import { formatCurrency } from '../../utils/gymLogic';

interface MembershipPlansModalProps {
  open: boolean;
  onClose: () => void;
  plans: MembershipPlanConfig[];
  memberCountByPlanId: Record<string, number>;
  onCreatePlan: (payload: { name: string; durationDays: number; fee: number }) => Promise<void>;
  onUpdatePlan: (
    planId: string,
    payload: { name: string; durationDays: number; fee: number }
  ) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
}

export function MembershipPlansModal({
  open,
  onClose,
  plans,
  memberCountByPlanId,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
}: MembershipPlansModalProps) {
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [fee, setFee] = useState('50');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const resetForm = () => {
    setEditingPlanId(null);
    setName('');
    setDurationDays('30');
    setFee('50');
    setError(null);
  };

  const startEdit = (plan: MembershipPlanConfig) => {
    setEditingPlanId(plan.id);
    setName(plan.name);
    setDurationDays(String(plan.durationDays));
    setFee(String(plan.fee));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericDays = Math.floor(Number(durationDays));
    const numericFee = Number(fee);
    if (!name.trim() || !Number.isFinite(numericDays) || numericDays < 1 || numericFee < 0) {
      setError('Enter a plan name, duration of at least 1 day, and a valid fee.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingPlanId) {
        await onUpdatePlan(editingPlanId, {
          name: name.trim(),
          durationDays: numericDays,
          fee: numericFee,
        });
      } else {
        await onCreatePlan({
          name: name.trim(),
          durationDays: numericDays,
          fee: numericFee,
        });
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (planId: string) => {
    setError(null);
    try {
      await onDeletePlan(planId);
      if (editingPlanId === planId) {
        resetForm();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete plan.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plans-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="plans-modal-title" className="font-display text-lg font-semibold text-white">
              Membership Plans & Fee Structure
            </h2>
            <p className="text-xs text-zinc-400">
              Create or edit membership tiers with cycle duration in days and standard fee
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            aria-label="Close membership plans modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Existing Plans Table */}
        <div className="mt-4 overflow-x-auto border border-white/[0.08] rounded-xl">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                <th className="px-4 py-2.5 font-medium">Plan Name</th>
                <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                <th className="px-4 py-2.5 font-medium text-right">Standard Fee</th>
                <th className="px-4 py-2.5 font-medium text-right">Members</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {plans.map((plan) => {
                const count = memberCountByPlanId[plan.id] ?? 0;
                return (
                  <tr key={plan.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-medium text-zinc-100">{plan.name}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                      {plan.durationDays} days
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-[#B8FF3B] tabular-nums">
                      {formatCurrency(plan.fee)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums">
                      {count}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(plan)}
                          aria-label={`Edit plan ${plan.name}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-zinc-200 hover:bg-white/[0.06]"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(plan.id)}
                          aria-label={`Delete plan ${plan.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Create / Edit Plan Form */}
        <form onSubmit={handleSubmit} className="mt-5 border-t border-white/[0.08] pt-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {editingPlanId ? 'Edit Selected Plan' : 'Create New Plan'}
            </h3>
            {editingPlanId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="plan-form-name" className="block text-xs font-medium text-zinc-300">
                Plan Name
              </label>
              <input
                id="plan-form-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Annual VIP"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="plan-form-duration" className="block text-xs font-medium text-zinc-300">
                Duration (Days)
              </label>
              <input
                id="plan-form-duration"
                type="number"
                min="1"
                required
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="plan-form-fee" className="block text-xs font-medium text-zinc-300">
                Standard Fee ($)
              </label>
              <input
                id="plan-form-fee"
                type="number"
                min="0"
                step="0.01"
                required
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : editingPlanId ? 'Update Plan' : 'Add Plan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
