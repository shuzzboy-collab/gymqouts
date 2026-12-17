import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { InventoryCategory, InventoryItem } from '../../types/gym';
import type { InventoryFormPayload } from '../../services/api';
import { INVENTORY_CATEGORIES, generateNextInventorySku } from '../../utils/gymLogic';

interface InventoryFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialItem: InventoryItem | null;
  existingInventory: InventoryItem[];
  onClose: () => void;
  onSubmit: (payload: InventoryFormPayload) => Promise<void>;
}

export function InventoryFormModal({
  open,
  mode,
  initialItem,
  existingInventory,
  onClose,
  onSubmit,
}: InventoryFormModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Supplements');
  const [quantity, setQuantity] = useState('12');
  const [reorderThreshold, setReorderThreshold] = useState('5');
  const [unit, setUnit] = useState('units');
  const [unitCost, setUnitCost] = useState('15');
  const [retailPrice, setRetailPrice] = useState('30');
  const [supplier, setSupplier] = useState('Apex Sports Nutrition');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialItem) {
      setName(initialItem.name);
      setSku(initialItem.sku);
      setCategory(initialItem.category);
      setQuantity(String(initialItem.quantity));
      setReorderThreshold(String(initialItem.reorderThreshold));
      setUnit(initialItem.unit);
      setUnitCost(String(initialItem.unitCost));
      setRetailPrice(String(initialItem.retailPrice));
      setSupplier(initialItem.supplier);
    } else {
      const defaultCategory: InventoryCategory = 'Supplements';
      setName('');
      setCategory(defaultCategory);
      setSku(generateNextInventorySku(existingInventory, defaultCategory));
      setQuantity('12');
      setReorderThreshold('5');
      setUnit('units');
      setUnitCost('15');
      setRetailPrice('30');
      setSupplier('Apex Sports Nutrition');
    }
    setError(null);
  }, [open, mode, initialItem, existingInventory]);

  if (!open) return null;

  const handleCategoryChange = (nextCategory: InventoryCategory) => {
    const prevSuggested = generateNextInventorySku(existingInventory, category);
    setCategory(nextCategory);
    if (mode === 'create' && (!sku.trim() || sku.trim() === prevSuggested)) {
      setSku(generateNextInventorySku(existingInventory, nextCategory));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedSku = sku.trim().toUpperCase();
    const parsedQty = Math.floor(Number(quantity));
    const parsedThreshold = Math.floor(Number(reorderThreshold));
    const parsedCost = Number(unitCost);
    const parsedPrice = Number(retailPrice);

    if (!trimmedName || !trimmedSku) {
      setError('Item Name and SKU/Code are required.');
      return;
    }
    if (
      !Number.isFinite(parsedQty) ||
      parsedQty < 0 ||
      !Number.isFinite(parsedThreshold) ||
      parsedThreshold < 0 ||
      !Number.isFinite(parsedCost) ||
      parsedCost < 0 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0
    ) {
      setError(
        'Stock Quantity, Minimum Threshold, Unit Cost, and Selling Price must be non-negative numbers.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        sku: trimmedSku,
        name: trimmedName,
        category,
        quantity: parsedQty,
        reorderThreshold: parsedThreshold,
        unit: unit.trim() || 'units',
        unitCost: parsedCost,
        retailPrice: parsedPrice,
        supplier: supplier.trim() || 'Primary Vendor',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save inventory item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inventory-form-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="inventory-form-title" className="font-display text-lg font-semibold text-white">
              {mode === 'edit' ? `Edit Item · ${initialItem?.sku}` : 'Add Inventory Item'}
            </h2>
            <p className="text-xs text-zinc-400">
              Track gym supplements, gear, drinks, and maintenance stock thresholds
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory form modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="inv-name" className="block text-xs font-medium text-zinc-300">
              Item Name
            </label>
            <input
              id="inv-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Micronized Creatine Monohydrate (500g)"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-sku" className="block text-xs font-medium text-zinc-300">
                SKU / Code
              </label>
              <input
                id="inv-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. SUP-003"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-category" className="block text-xs font-medium text-zinc-300">
                Category
              </label>
              <select
                id="inv-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as InventoryCategory)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              >
                {INVENTORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="inv-qty" className="block text-xs font-medium text-zinc-300">
                Stock Quantity
              </label>
              <input
                id="inv-qty"
                type="number"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-min" className="block text-xs font-medium text-zinc-300">
                Min Alert Threshold
              </label>
              <input
                id="inv-min"
                type="number"
                min="0"
                required
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-unit" className="block text-xs font-medium text-zinc-300">
                Unit Label
              </label>
              <input
                id="inv-unit"
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="units, tubs, cans"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="inv-cost" className="block text-xs font-medium text-zinc-300">
                Unit Cost ($)
              </label>
              <input
                id="inv-cost"
                type="number"
                min="0"
                step="0.01"
                required
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-retail" className="block text-xs font-medium text-zinc-300">
                Selling Price ($)
              </label>
              <input
                id="inv-retail"
                type="number"
                min="0"
                step="0.01"
                required
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 font-mono text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-supplier" className="block text-xs font-medium text-zinc-300">
                Supplier
              </label>
              <input
                id="inv-supplier"
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] px-3 text-sm text-zinc-100 focus:border-[#B8FF3B] focus:outline-none"
              />
            </div>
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
              disabled={saving}
              className="h-10 rounded-lg bg-[#B8FF3B] px-5 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] disabled:opacity-50"
            >
              {saving ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Save Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
