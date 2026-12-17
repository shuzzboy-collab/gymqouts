import { useState } from 'react';
import { Check, Copy, QrCode, UserCheck, X } from 'lucide-react';
import type { Member } from '../types/gym';
import { QrCodeCanvas } from './QrCodeCanvas';

interface ReceptionQrModalProps {
  open: boolean;
  onClose: () => void;
  gymName: string;
  receptionCode: string;
  members: Member[];
  onSimulateCheckIn: (memberId: string) => Promise<void>;
}

export function ReceptionQrModal({
  open,
  onClose,
  gymName,
  receptionCode,
  members,
  onSimulateCheckIn,
}: ReceptionQrModalProps) {
  const [copied, setCopied] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const qrPayload =
    typeof window !== 'undefined'
      ? `${window.location.origin}/checkin`
      : 'http://localhost:3000/checkin';

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSimulateScan = async () => {
    const targetId = selectedMemberId || members[0]?.id;
    if (!targetId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSimulateCheckIn(targetId);
      const member = members.find((m) => m.id === targetId);
      setFeedback(`Checked in ${member?.name ?? 'member'} via Reception QR.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reception-qr-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B8FF3B]/15 text-[#B8FF3B]">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="reception-qr-title" className="text-lg font-semibold text-white">
                Reception Check-In QR
              </h2>
              <p className="text-xs text-zinc-400">{gymName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reception QR modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center rounded-xl border border-white/[0.06] bg-[#0B0E13] p-6">
          <QrCodeCanvas value={qrPayload} size={208} label="Gym Reception Check-In QR Code" />
          <div className="mt-4 flex items-center gap-2 max-w-full">
            <span className="font-mono text-xs text-zinc-300 truncate max-w-[230px]">
              {qrPayload}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Copy check-in URL"
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] px-2 py-1 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[#B8FF3B]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-zinc-400">
            Scan with phone camera to open the{' '}
            <a href="/checkin" className="text-[#B8FF3B] hover:underline font-medium">
              /checkin
            </a>{' '}
            portal ({receptionCode}).
          </p>
        </div>

        <div className="mt-5 border-t border-white/[0.08] pt-4">
          <label htmlFor="quick-scan-member" className="block text-xs font-medium text-zinc-300">
            Test Member Scan Check-In
          </label>
          <div className="mt-2 flex items-center gap-2">
            <select
              id="quick-scan-member"
              value={selectedMemberId || members[0]?.id || ''}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="h-10 flex-1 rounded-lg border border-white/[0.1] bg-[#0B0E13] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
            >
              {members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberCode})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={submitting || members.length === 0}
              onClick={handleSimulateScan}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Checking...' : 'Simulate Scan'}</span>
            </button>
          </div>
          {feedback && (
            <p className="mt-2.5 text-xs text-[#B8FF3B]" role="status">
              {feedback}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
