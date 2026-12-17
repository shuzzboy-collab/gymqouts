import { useEffect, useState } from 'react';
import { AlertTriangle, Minus, Plus, X } from 'lucide-react';
import type { InventoryItem } from '../../types/gym';
import { applyInventoryStockDelta, formatCurrency } from '../../utils/gymLogic';

interface StockActionModalProps {
  item: InventoryItem | null;
  mode: 'restock' | 'sale' | null;
  onClose: () => void;
  onConfirm: (itemId: string, delta: number) => Promise<void>;
}

const RESTOCK_PRESETS = [1, 5, 10, 25];
const SALE_PRESETS = [1, 2, 3, 5];

export function StockActionModal({ item, mode, onClose, onConfirm }: StockActionModalProps) {
  const [amount, setAmount] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item || !mode) return;
    setAmount(mode === 'restock' ? '10' : '1');
    setError(null);
  }, [item, mode]);

  if (!item || !mode) return null;

  const isRestock = mode === 'restock';
  const parsedQty = Math.floor(Number(amount || 0));
  const delta = isRestock ? parsedQty : -parsedQty;
  const preview =
    parsedQty > 0
      ? applyInventoryStockDelta(item.quantity, delta)
      : { ok: false as const, error: 'Enter a quantity of at least 1.' };

  const nextQty = preview.ok ? preview.nextQuantity : item.quantity;
  const willBeLow = nextQty <= item.reorderThreshold;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview.ok) {
      setError(preview.error);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(item.id, delta);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update stock.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-action-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="stock-action-title" className="font-display text-lg font-semibold text-white">
              {isRestock ? 'Restock Inventory' : 'Record Sale / Internal Use'}
            </h2>
            <p className="text-xs text-zinc-400">
              {item.name} · <span className="font-mono">{item.sku}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stock adjustment modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#090B0E] px-4 py-3">
            <div>
              <span className="text-xs text-zinc-400">Current Stock</span>
              <p className="font-mono text-lg font-bold text-white tabular-nums">
                {item.quantity} {item.unit}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-zinc-400">Min Alert Threshold</span>
              <p className="font-mono text-sm font-medium text-zinc-200 tabular-nums">
                {item.reorderThreshold} {item.unit}
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="stock-adjust-qty" className="block text-xs font-medium text-zinc-300">
              {isRestock ? `Quantity to Add (${item.unit})` : `Quantity Sold / Used (${item.unit})`}
            </label>
            <input
              id="stock-adjust-qty"
              type="number"
              min="1"
              max={isRestock ? undefined : item.quantity}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-base font-semibold text-white focus:border-[#B8FF3B] focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(isRestock ? RESTOCK_PRESETS : SALE_PRESETS).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={!isRestock && preset > item.quantity}
                  onClick={() => setAmount(String(preset))}
                  className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors disabled:opacity-35 ${
                    Number(amount) === preset
                      ? 'border-[#B8FF3B] bg-[#B8FF3B]/15 text-[#B8FF3B]'
                      : 'border-white/[0.1] bg-[#090B0E] text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {isRestock ? `+${preset}` : `-${preset}`}
                </button>
              ))}
            </div>
          </div>

          {/* Live Stock & Revenue Preview */}
          <div className="rounded-xl border border-white/[0.08] bg-[#090B0E] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Updated Stock Level</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  willBeLow ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {preview.ok ? `${nextQty} ${item.unit}` : 'Invalid quantity'}
              </span>
            </div>
            {isRestock ? (
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Estimated Restock Cost</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {formatCurrency(Math.max(0, parsedQty) * item.unitCost)}
                </span>
              </div>
            ) : (
              item.retailPrice > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Estimated Retail Value</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {formatCurrency(Math.max(0, parsedQty) * item.retailPrice)}
                  </span>
                </div>
              )
            )}
            {preview.ok && willBeLow && (
              <p className="flex items-center gap-1.5 pt-1 text-xs text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Remaining stock will trigger the Low Stock alert.</span>
              </p>
            )}
          </div>

          {error && (
            <p className="text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !preview.ok}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                isRestock
                  ? 'bg-[#B8FF3B] text-[#090B0E] hover:bg-[#c8ff66]'
                  : 'bg-white text-[#090B0E] hover:bg-zinc-200'
              }`}
            >
              {isRestock ? (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Updating...'
                  : isRestock
                    ? 'Confirm Restock'
                    : 'Confirm Sale / Used'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
