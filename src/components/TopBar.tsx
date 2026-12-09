import { Download } from 'lucide-react';
import { ActiveTab } from '../types/timing';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onExportCsv: () => void;
  canExport: boolean;
  savedSetsCount: number;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onExportCsv,
  canExport,
  savedSetsCount,
}: TopBarProps) {
  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'deck', label: 'Interval Deck' },
    {
      id: 'log',
      label: savedSetsCount > 0 ? `Session Log (${savedSetsCount})` : 'Session Log',
    },
    { id: 'report', label: 'Training Report' },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#1E2736] bg-[#090C10]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('deck')}
          className="font-lane-display text-2xl font-bold tracking-wide text-[#F8FAFC] whitespace-nowrap shrink-0 transition-colors hover:text-[#F5B700]"
        >
          IntervalSession
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-4 overflow-x-auto sm:gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex h-14 items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#F5B700]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={!canExport}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#171E29] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] border border-[#2B374B] whitespace-nowrap shrink-0 transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
}
