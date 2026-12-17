import type { ReactNode } from 'react';
import {
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Package,
  QrCode,
  Receipt,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { NavPageId } from '../types/gym';

export interface NavItem {
  id: NavPageId;
  label: string;
  navLabel: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Dashboard Overview',
    navLabel: 'Dashboard Overview',
    subtitle: 'Club pulse, revenue & alerts',
    icon: LayoutDashboard,
  },
  {
    id: 'members',
    label: 'Members & Fees',
    navLabel: 'Members & Fees',
    subtitle: 'Active roster & fee collection',
    icon: Users,
  },
  {
    id: 'attendance',
    label: 'Attendance & QR Check-In',
    navLabel: 'Attendance & QR',
    subtitle: 'Live gate logs & desk scanner',
    icon: ClipboardCheck,
  },
  {
    id: 'receipts',
    label: 'Fee Slips (Receipts)',
    navLabel: 'Fee Slips (Receipts)',
    subtitle: 'Issued receipts & print ledger',
    icon: Receipt,
  },
  {
    id: 'staff',
    label: 'Staff & Payslips',
    navLabel: 'Staff & Payslips',
    subtitle: 'Trainers, sessions & payroll',
    icon: Wallet,
  },
  {
    id: 'inventory',
    label: 'Inventory',
    navLabel: 'Inventory',
    subtitle: 'Stock levels & reorder alerts',
    icon: Package,
  },
  {
    id: 'sheets',
    label: 'Google Sheets Sync Settings',
    navLabel: 'Google Sheets Sync',
    subtitle: 'Workbook mapping & sync logs',
    icon: FileSpreadsheet,
  },
];

interface LayoutProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: (open: boolean) => void;
  onOpenReceptionQr: () => void;
  lowStockCount: number;
  children: ReactNode;
}

export function Layout({
  activePage,
  onSelectPage,
  mobileMenuOpen,
  onToggleMobileMenu,
  onOpenReceptionQr,
  lowStockCount,
  children,
}: LayoutProps) {
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleNavClick = (id: NavPageId) => {
    onSelectPage(id);
    onToggleMobileMenu(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#0D1016] border-r border-white/[0.08]">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#B8FF3B] text-[#090B0E]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" />
              </svg>
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
              GymQuots
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleMobileMenu(false)}
            aria-label="Close navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main Navigation" className="px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  isActive
                    ? 'bg-white/[0.08] text-white font-medium'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive ? 'text-[#B8FF3B]' : 'text-zinc-500 group-hover:text-zinc-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.navLabel}</span>
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-rose-400 shrink-0">
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Required Agency Credit Footer */}
      <footer className="border-t border-white/[0.08] px-5 py-4">
        <p className="text-xs leading-relaxed text-zinc-400">
          GymQuots — Powered by GoMet Digital Marketing Agency
        </p>
      </footer>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090B0E] text-zinc-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[264px]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => onToggleMobileMenu(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[272px] max-w-[85vw]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-[264px] min-w-0">
        {/* Top Bar Contract: Breadcrumb/Title — Date Context — Single Primary Action */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#090B0E]/85 backdrop-blur-md px-4 py-3.5 sm:px-6 lg:px-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onToggleMobileMenu(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#11151C] text-zinc-200 hover:bg-white/[0.08] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-xl font-semibold text-white truncate">
                {currentNav.label}
              </h1>
              <p className="hidden sm:block text-xs text-zinc-400 truncate">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline-block text-xs text-zinc-400 font-mono tabular-nums whitespace-nowrap">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            <button
              type="button"
              onClick={onOpenReceptionQr}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B8FF3B] px-3 sm:px-4 text-xs sm:text-sm font-semibold text-[#090B0E] hover:bg-[#c8ff66] transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Show Reception QR</span>
              <span className="sm:hidden">Reception QR</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
