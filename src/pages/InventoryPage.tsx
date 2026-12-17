import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { InventoryCategory, InventoryItem } from '../types/gym';
import type { InventoryFormPayload } from '../services/api';
import {
  INVENTORY_CATEGORIES,
  computeInventorySummary,
  filterInventoryItems,
  formatCurrency,
  formatShortDate,
  isInventoryLowStock,
} from '../utils/gymLogic';
import { InventoryFormModal } from '../components/inventory/InventoryFormModal';
import { StockActionModal } from '../components/inventory/StockActionModal';

interface InventoryPageProps {
  inventory: InventoryItem[];
  onAdjustStock: (itemId: string, delta: number) => Promise<void>;
  onAddItem: (payload: InventoryFormPayload) => Promise<void>;
  onUpdateItem: (itemId: string, payload: InventoryFormPayload) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

export function InventoryPage({
  inventory,
  onAdjustStock,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: InventoryPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [stockModalItem, setStockModalItem] = useState<InventoryItem | null>(null);
  const [stockModalMode, setStockModalMode] = useState<'restock' | 'sale' | null>(null);

  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const summary = computeInventorySummary(inventory);
  const filtered = filterInventoryItems(inventory, {
    category: categoryFilter,
    lowStockOnly,
    search,
  });

  const openCreateModal = () => {
    setFormMode('create');
    setEditingItem(null);
    setFormOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setFormMode('edit');
    setEditingItem(item);
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload: InventoryFormPayload) => {
    if (formMode === 'edit' && editingItem) {
      await onUpdateItem(editingItem.id, payload);
    } else {
      await onAddItem(payload);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeletingBusy(true);
    try {
      await onDeleteItem(deletingItem.id);
      setDeletingItem(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section aria-label="Inventory Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Tracked SKUs</span>
          <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            {summary.totalSkus}
          </p>
          <p className="mt-1 text-xs text-zinc-400 tabular-nums">
            {summary.totalUnits} total units on hand
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Low-Stock Alerts</span>
          <p
            className={`mt-2 font-display text-3xl font-bold tabular-nums ${
              summary.lowStockCount > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {summary.lowStockCount}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            At or below minimum alert threshold
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-5">
          <span className="text-xs font-medium text-zinc-400">Stock Cost Valuation</span>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalCostValue)}
          </p>
          <p className="mt-1 text-xs text-zinc-400 tabular-nums">
            Est. retail value {formatCurrency(summary.potentialRetailValue)}
          </p>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#090B0E] p-1 border border-white/[0.06]">
            {(['All', ...INVENTORY_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              lowStockOnly
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                : 'border-white/[0.1] bg-[#090B0E] text-zinc-300 hover:bg-white/[0.06]'
            }`}
          >
            Low Stock Only ({summary.lowStockCount})
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:w-60">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="inventory-search" className="sr-only">
              Search inventory
            </label>
            <input
              id="inventory-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, SKU, vendor..."
              className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#090B0E] pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B8FF3B] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66] transition-colors whitespace-nowrap shrink-0"
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-xl border border-white/[0.08] bg-[#11151C]/80 backdrop-blur-md overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-white">
              No inventory items match the current view
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Try clearing your search or category filter, or add a new SKU to stock tracking.
            </p>
            <div className="mt-4 flex items-center gap-3">
              {(categoryFilter !== 'All' || lowStockOnly || search.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('All');
                    setLowStockOnly(false);
                    setSearch('');
                  }}
                  className="h-9 rounded-lg border border-white/[0.12] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="h-9 rounded-lg bg-[#B8FF3B] px-4 text-xs font-semibold text-[#090B0E] hover:bg-[#c8ff66]"
              >
                Add Item
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-zinc-400">
                  <th className="px-3.5 py-3 font-medium">Item Name</th>
                  <th className="px-2 py-3 font-medium whitespace-nowrap">SKU / Code</th>
                  <th className="px-2 py-3 font-medium">Category</th>
                  <th className="px-2 py-3 font-medium whitespace-nowrap">Status</th>
                  <th className="px-2 py-3 font-medium text-right whitespace-nowrap">Stock Qty</th>
                  <th className="px-2 py-3 font-medium text-right whitespace-nowrap">Min</th>
                  <th className="px-2 py-3 font-medium text-right whitespace-nowrap">Cost / Price</th>
                  <th className="px-2 py-3 font-medium whitespace-nowrap">Updated</th>
                  <th className="px-3.5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((item) => {
                  const isLow = isInventoryLowStock(item);
                  return (
                    <tr
                      key={item.id}
                      className={
                        isLow
                          ? 'bg-rose-500/[0.05] hover:bg-rose-500/[0.08]'
                          : 'hover:bg-white/[0.02]'
                      }
                    >
                      <td className="px-3.5 py-3 max-w-[175px]">
                        <p className="font-medium text-zinc-100 leading-snug">{item.name}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{item.supplier}</p>
                      </td>

                      <td className="px-2 py-3 font-mono text-xs text-zinc-300 whitespace-nowrap">
                        {item.sku}
                      </td>

                      <td className="px-2 py-3 text-xs text-zinc-200 whitespace-nowrap">
                        {item.category}
                      </td>

                      <td className="px-2 py-3 whitespace-nowrap">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-300 whitespace-nowrap">
                            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Low Stock</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>In Stock</span>
                          </span>
                        )}
                      </td>

                      <td className="px-2 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            isLow ? 'text-rose-300' : 'text-white'
                          }`}
                        >
                          {item.quantity} {item.unit}
                        </span>
                      </td>

                      <td className="px-2 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {item.reorderThreshold}
                      </td>

                      <td className="px-2 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <p className="text-zinc-200">
                          {item.retailPrice > 0 ? formatCurrency(item.retailPrice) : 'Internal'}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Cost {formatCurrency(item.unitCost)}
                        </p>
                      </td>

                      <td className="px-2 py-3 font-mono text-xs text-zinc-400 whitespace-nowrap">
                        {formatShortDate(item.lastUpdated)}
                      </td>

                      <td className="px-3.5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setStockModalItem(item);
                              setStockModalMode('restock');
                            }}
                            aria-label={`Restock ${item.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#B8FF3B]/35 bg-[#B8FF3B]/10 px-2 text-xs font-semibold text-[#B8FF3B] hover:bg-[#B8FF3B]/20 transition-colors whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>Restock</span>
                          </button>

                          <button
                            type="button"
                            disabled={item.quantity === 0}
                            onClick={() => {
                              setStockModalItem(item);
                              setStockModalMode('sale');
                            }}
                            aria-label={`Record sale or used for ${item.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.12] px-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35 transition-colors whitespace-nowrap"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                            <span>Record Sale / Used</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 hover:bg-white/[0.06]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-colors"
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
        )}
      </div>

      {/* Add / Edit Item Modal */}
      <InventoryFormModal
        open={formOpen}
        mode={formMode}
        initialItem={editingItem}
        existingInventory={inventory}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
      />

      {/* Quick Restock / Record Sale Modal */}
      <StockActionModal
        item={stockModalItem}
        mode={stockModalMode}
        onClose={() => {
          setStockModalItem(null);
          setStockModalMode(null);
        }}
        onConfirm={onAdjustStock}
      />

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-inventory-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#11151C] p-6 shadow-2xl">
            <h2 id="delete-inventory-title" className="font-display text-lg font-semibold text-white">
              Delete Inventory Item?
            </h2>
            <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
              Remove <strong className="text-zinc-200">{deletingItem.name}</strong> ({deletingItem.sku}) from inventory tracking? This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="h-9 rounded-lg border border-white/[0.1] px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="h-9 rounded-lg bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {deletingBusy ? 'Deleting...' : 'Delete Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
