import { Trash2, X } from 'lucide-react';
import type { Member } from '../../types/gym';

interface DeleteMemberModalProps {
  member: Member | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteMemberModal({
  member,
  deleting,
  onClose,
  onConfirm,
}: DeleteMemberModalProps) {
  if (!member) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-member-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="delete-member-title" className="font-display text-lg font-semibold text-white">
              Delete Member Profile
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Remove <strong className="text-zinc-200">{member.name}</strong> ({member.memberCode}) from
              the active roster? Historical fee receipts will remain preserved.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delete confirmation"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void onConfirm()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{deleting ? 'Deleting...' : 'Delete Member'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
