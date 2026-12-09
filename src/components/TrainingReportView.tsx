import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import { RecordedSet, SplitDisplayMode } from '../types/timing';
import {
  downloadReportCsv,
  formatClockTimestamp,
  formatCompactTime,
  formatIntervalSummary,
  formatTime,
} from '../utils/timing';

interface TrainingReportViewProps {
  recordedSets: RecordedSet[];
  liveDeckSet: RecordedSet | null;
  initialSelectedSetId: string | null;
  onClearInitialSetFilter: () => void;
  onSaveLiveDeck: () => void;
  onClearEntireSession: () => void;
  onGoToDeck: () => void;
  onNotify: (message: string) => void;
}

export function TrainingReportView({
  recordedSets,
  liveDeckSet,
  initialSelectedSetId,
  onClearInitialSetFilter,
  onSaveLiveDeck,
  onClearEntireSession,
  onGoToDeck,
  onNotify,
}: TrainingReportViewProps) {
  const [selectedSetId, setSelectedSetId] = useState<string>(
    initialSelectedSetId ?? 'all'
  );
  const [selectedStroke, setSelectedStroke] = useState<string>('all');
  const [selectedInterval, setSelectedInterval] = useState<string>('all');
  const [selectedSwimmer, setSelectedSwimmer] = useState<string>('all');
  const [displayMode, setDisplayMode] = useState<SplitDisplayMode>('lap');
  const [confirmClear, setConfirmClear] = useState(false);

  const allSets = useMemo<RecordedSet[]>(() => {
    const list: RecordedSet[] = [];
    if (liveDeckSet) {
      list.push(liveDeckSet);
    }
    list.push(...recordedSets);
    return list;
  }, [liveDeckSet, recordedSets]);

  const rawSetFilter = initialSelectedSetId ?? selectedSetId;
  const effectiveSetFilter =
    rawSetFilter !== 'all' && allSets.some((s) => s.id === rawSetFilter)
      ? rawSetFilter
      : 'all';

  const availableStrokes = useMemo(() => {
    const strokes = new Set<string>();
    for (const set of allSets) strokes.add(set.stroke);
    return Array.from(strokes).sort();
  }, [allSets]);

  const availableSwimmers = useMemo(() => {
    const names = new Set<string>();
    for (const set of allSets) {
      for (const r of set.results) names.add(r.swimmerName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allSets]);

  const hasInterval2Data = useMemo(
    () =>
      allSets.some(
        (set) =>
          Boolean(set.interval2) || set.results.some((r) => r.intervalId === 2)
      ),
    [allSets]
  );

  const filteredSets = useMemo<RecordedSet[]>(() => {
    return allSets
      .filter((set) => {
        if (effectiveSetFilter !== 'all' && set.id !== effectiveSetFilter) {
          return false;
        }
        if (selectedStroke !== 'all' && set.stroke !== selectedStroke) {
          return false;
        }
        return true;
      })
      .map((set) => {
        const results = set.results.filter((r) => {
          if (selectedSwimmer !== 'all' && r.swimmerName !== selectedSwimmer) {
            return false;
          }
          if (
            selectedInterval !== 'all' &&
            String(r.intervalId) !== selectedInterval
          ) {
            return false;
          }
          return true;
        });
        return { ...set, results };
      })
      .filter((set) => set.results.length > 0);
  }, [
    allSets,
    effectiveSetFilter,
    selectedStroke,
    selectedInterval,
    selectedSwimmer,
  ]);

  const summary = useMemo(() => {
    const uniqueSwimmers = new Set<string>();
    let totalReps = 0;
    let fastestRep: {
      ms: number;
      swimmer: string;
      setLabel: string;
      setIndex: number;
      distanceMeters: number;
    } | null = null;

    for (const set of filteredSets) {
      for (const r of set.results) {
        uniqueSwimmers.add(r.swimmerName);
        totalReps += r.splits.length;
        for (const s of r.splits) {
          if (!fastestRep || s.lapMs < fastestRep.ms) {
            fastestRep = {
              ms: s.lapMs,
              swimmer: r.swimmerName,
              setLabel: set.label,
              setIndex: s.index,
              distanceMeters: r.distanceMeters,
            };
          }
        }
      }
    }

    return {
      blockCount: filteredSets.length,
      swimmerCount: uniqueSwimmers.size,
      totalReps,
      fastestRep,
    };
  }, [filteredSets]);

  const handleSetFilterChange = (val: string) => {
    if (initialSelectedSetId) onClearInitialSetFilter();
    setSelectedSetId(val);
  };

  const handleDownloadCsv = () => {
    const ok = downloadReportCsv(filteredSets);
    if (ok) {
      onNotify('Interval training report CSV downloaded.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const reportDate = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if (allSets.length === 0) {
    return (
      <div className="rounded-xl border border-[#232D3D] bg-[#11161E] px-6 py-16 text-center">
        <h1 className="font-lane-display text-3xl font-bold text-[#F8FAFC]">
          Interval Training Report Ready
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#94A3B8]">
          Start timing swimmers on the Interval Deck to generate per-set rep breakdowns, earned rest times, average paces, fastest/slowest rep highlights, and CSV exports.
        </p>
        <button
          type="button"
          onClick={onGoToDeck}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-bold text-[#090C10] whitespace-nowrap transition-colors hover:bg-[#FFC929]"
        >
          <span>Go to Interval Deck</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Print-only report title banner */}
      <div className="print-only hidden border-b border-slate-300 pb-3">
        <div className="flex items-baseline justify-between">
          <h1 className="font-lane-display text-2xl font-bold text-slate-900">
            IntervalSession — Swim Interval Report
          </h1>
          <span className="text-xs font-medium text-slate-600">{reportDate}</span>
        </div>
      </div>

      {/* Screen Header & Primary Export Controls */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-lane-display text-3xl font-bold tracking-wide text-[#F8FAFC]">
            Training Report
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {reportDate}
            <span aria-hidden="true" className="mx-1.5 text-[#475569]">
              ·
            </span>
            Interval set breakdown, rest intervals, average pace, and drop-off spread
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filteredSets.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B700] px-4 py-2 text-sm font-bold text-[#090C10] whitespace-nowrap transition-colors hover:bg-[#FFC929] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={filteredSets.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2B374B] bg-[#171E29] px-4 py-2 text-sm font-semibold text-[#F8FAFC] whitespace-nowrap transition-colors hover:border-[#38BDF8]/60 hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearEntireSession();
                }}
                className="min-h-[44px] rounded-lg bg-[#EF4444] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap hover:bg-[#DC2626]"
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] rounded-lg border border-[#2B374B] bg-[#171E29] px-3 py-2 text-sm font-medium text-[#CBD5E1] hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#232D3D] bg-[#11161E] px-3.5 py-2 text-sm font-medium text-[#94A3B8] whitespace-nowrap transition-colors hover:border-[#EF4444]/50 hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Clear Session</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Metric Horizontal Summary Strip */}
      <section
        aria-label="Session summary metrics"
        className="print-surface grid grid-cols-2 divide-y divide-[#1E2736] rounded-xl border border-[#232D3D] bg-[#11161E] sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="px-5 py-4">
          <div className="print-muted text-xs font-medium text-[#94A3B8]">
            Interval Blocks
          </div>
          <div className="font-scoreboard print-strong mt-1 text-2xl font-bold text-[#F8FAFC]">
            {summary.blockCount}
          </div>
          <div className="print-muted mt-0.5 text-xs text-[#64748B]">
            {recordedSets.length} saved
            {liveDeckSet ? ' · 1 active deck' : ''}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="print-muted text-xs font-medium text-[#94A3B8]">
            Athletes Timed
          </div>
          <div className="font-scoreboard print-strong mt-1 text-2xl font-bold text-[#F8FAFC]">
            {summary.swimmerCount}
          </div>
          <div className="print-muted mt-0.5 text-xs text-[#64748B]">
            Unique swimmers in view
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="print-muted text-xs font-medium text-[#94A3B8]">
            Sets Completed
          </div>
          <div className="font-scoreboard print-strong mt-1 text-2xl font-bold text-[#F8FAFC]">
            {summary.totalReps}
          </div>
          <div className="print-muted mt-0.5 text-xs text-[#64748B]">
            Individual interval reps
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="print-muted text-xs font-medium text-[#94A3B8]">
            Fastest Single Set
          </div>
          <div className="font-scoreboard mt-1 text-2xl font-bold text-[#4ADE80] print:text-emerald-700">
            {summary.fastestRep ? formatCompactTime(summary.fastestRep.ms) : '—'}
          </div>
          <div className="print-muted mt-0.5 truncate text-xs text-[#64748B]">
            {summary.fastestRep
              ? `${summary.fastestRep.swimmer} · Set #${summary.fastestRep.setIndex} (${summary.fastestRep.distanceMeters}m)`
              : 'No sets yet'}
          </div>
        </div>
      </section>

      {/* Filter & Display Mode Controls */}
      <section
        aria-label="Report filters"
        className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232D3D] bg-[#11161E] px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#94A3B8]">Block</span>
            <select
              value={effectiveSetFilter}
              onChange={(e) => handleSetFilterChange(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-3 py-1.5 text-sm font-medium text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="all">All Blocks ({allSets.length})</option>
              {allSets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.isLiveDraft ? ' (Active Deck)' : ''}
                </option>
              ))}
            </select>
          </label>

          {hasInterval2Data && (
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#94A3B8]">Interval</span>
              <select
                value={selectedInterval}
                onChange={(e) => setSelectedInterval(e.target.value)}
                className="min-h-[40px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-3 py-1.5 text-sm font-medium text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="all">Both Intervals</option>
                <option value="1">Interval 1</option>
                <option value="2">Interval 2</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#94A3B8]">Stroke</span>
            <select
              value={selectedStroke}
              onChange={(e) => setSelectedStroke(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-3 py-1.5 text-sm font-medium text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="all">All Strokes</option>
              {availableStrokes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#94A3B8]">Swimmer</span>
            <select
              value={selectedSwimmer}
              onChange={(e) => setSelectedSwimmer(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-3 py-1.5 text-sm font-medium text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="all">All Swimmers</option>
              {availableSwimmers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Interactive segmented control for set cell display */}
        <div
          role="group"
          aria-label="Set time display mode"
          className="flex items-center gap-1 rounded-lg border border-[#232D3D] bg-[#0B0F15] p-1"
        >
          {(
            [
              { id: 'lap', label: 'Rep Times' },
              { id: 'both', label: 'Rep + Rest' },
              { id: 'cumulative', label: 'Cumulative' },
            ] as const
          ).map((mode) => {
            const active = displayMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setDisplayMode(mode.id)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1C2431] text-[#F5B700]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Filtered Interval Matrix Tables */}
      {filteredSets.length === 0 ? (
        <div className="rounded-xl border border-[#232D3D] bg-[#11161E] px-6 py-12 text-center">
          <p className="text-sm text-[#94A3B8]">
            No interval results match the current filter combination.
          </p>
          <button
            type="button"
            onClick={() => {
              handleSetFilterChange('all');
              setSelectedStroke('all');
              setSelectedInterval('all');
              setSelectedSwimmer('all');
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-[#2B374B] bg-[#171E29] px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#38BDF8]/60 hover:text-[#38BDF8]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredSets.map((set) => {
            const maxSplits = set.results.reduce(
              (max, r) => Math.max(max, r.splits.length),
              0
            );
            const fastestAvg = set.results.reduce<
              (typeof set.results)[0] | null
            >((best, curr) => {
              if (curr.avgLapMs === null) return best;
              if (!best || best.avgLapMs === null || curr.avgLapMs < best.avgLapMs) {
                return curr;
              }
              return best;
            }, null);

            return (
              <section
                key={set.id}
                className="print-surface overflow-hidden rounded-xl border border-[#232D3D] bg-[#11161E]"
              >
                {/* Block Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2736] px-5 py-4 print:border-slate-300">
                  <div>
                    <h2 className="font-lane-display print-strong text-2xl font-bold tracking-wide text-[#F8FAFC]">
                      {set.label}
                    </h2>
                    <div className="print-muted mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#94A3B8]">
                      <span>{set.stroke}</span>
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span className="font-scoreboard text-[#38BDF8] print:text-slate-800">
                        Int 1: {formatIntervalSummary(set.interval1)}
                      </span>
                      {set.interval2 && (
                        <>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span className="font-scoreboard text-[#FB923C] print:text-slate-800">
                            Int 2: {formatIntervalSummary(set.interval2)}
                          </span>
                        </>
                      )}
                      {set.sendOffDelaySec > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span>{set.sendOffDelaySec}s waves</span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span
                        className={
                          set.isLiveDraft ? 'font-semibold text-[#F5B700]' : ''
                        }
                      >
                        {set.isLiveDraft
                          ? 'Active Deck (Unsaved)'
                          : formatClockTimestamp(set.recordedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {fastestAvg && fastestAvg.avgLapMs !== null && (
                      <div className="text-right text-xs">
                        <span className="print-muted text-[#94A3B8]">
                          Fastest avg{' '}
                        </span>
                        <span className="font-scoreboard font-bold text-[#F5B700] print:text-slate-900">
                          {formatCompactTime(fastestAvg.avgLapMs)}
                        </span>
                        <span className="print-muted text-[#94A3B8]">
                          {' '}
                          · {fastestAvg.swimmerName}
                        </span>
                      </div>
                    )}

                    {set.isLiveDraft && (
                      <button
                        type="button"
                        onClick={onSaveLiveDeck}
                        className="no-print inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#22C55E]/50 bg-[#22C55E]/15 px-3 py-1.5 text-xs font-semibold text-[#86EFAC] whitespace-nowrap transition-colors hover:bg-[#22C55E]/25"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save Block</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* High-Density Set Matrix Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1E2736] bg-[#0D1219] text-xs font-semibold text-[#94A3B8] print:border-slate-300 print:bg-slate-50 print:text-slate-700">
                        <th className="px-4 py-3 whitespace-nowrap">Lane / Order</th>
                        <th className="px-4 py-3 whitespace-nowrap">Swimmer</th>
                        <th className="px-4 py-3 whitespace-nowrap">Interval</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          Avg Rep
                        </th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          Spread
                        </th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          Total Swim
                        </th>
                        {Array.from({ length: maxSplits }, (_, i) => (
                          <th
                            key={i + 1}
                            className="px-3.5 py-3 text-right whitespace-nowrap"
                          >
                            Set {i + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A2230] print:divide-slate-200">
                      {set.results.map((r) => (
                        <tr
                          key={`${set.id}-${r.laneNumber}-${r.position}-${r.id}`}
                          className="transition-colors hover:bg-[#161D28] print:hover:bg-transparent"
                        >
                          <td className="print-muted px-4 py-3 text-xs font-semibold text-[#94A3B8] whitespace-nowrap">
                            Lane {r.laneNumber} · #{r.position}
                          </td>
                          <td className="print-strong px-4 py-3 font-semibold text-[#F8FAFC] whitespace-nowrap">
                            {r.swimmerName}
                          </td>
                          <td className="font-scoreboard px-4 py-3 text-xs whitespace-nowrap">
                            <span
                              className={
                                r.intervalId === 2
                                  ? 'font-semibold text-[#FB923C] print:text-slate-900'
                                  : 'font-semibold text-[#38BDF8] print:text-slate-900'
                              }
                            >
                              Int {r.intervalId}
                            </span>
                            <span className="print-muted text-[#94A3B8]">
                              {' '}
                              · {r.intervalSummary}
                            </span>
                          </td>
                          <td className="font-scoreboard px-4 py-3 text-right font-bold text-[#F5B700] whitespace-nowrap print:text-slate-900">
                            {r.avgLapMs !== null
                              ? formatCompactTime(r.avgLapMs)
                              : '—'}
                          </td>
                          <td className="font-scoreboard print-muted px-4 py-3 text-right text-xs text-[#94A3B8] whitespace-nowrap">
                            {r.spreadMs !== null
                              ? `+${formatCompactTime(r.spreadMs)}`
                              : '—'}
                          </td>
                          <td className="font-scoreboard print-strong px-4 py-3 text-right text-[#E2E8F0] whitespace-nowrap">
                            {formatTime(r.totalMs)}
                          </td>

                          {Array.from({ length: maxSplits }, (_, i) => {
                            const split = r.splits[i];
                            if (!split) {
                              return (
                                <td
                                  key={i + 1}
                                  className="font-scoreboard px-3.5 py-3 text-right text-[#334155] print:text-slate-300"
                                >
                                  —
                                </td>
                              );
                            }

                            const isFastest = r.fastestSplitIndices.includes(
                              split.index
                            );
                            const isSlowest = r.slowestSplitIndices.includes(
                              split.index
                            );

                            const cellBg = isFastest
                              ? 'bg-[#22C55E]/12 print-fastest'
                              : isSlowest
                                ? 'bg-[#EF4444]/12 print-slowest'
                                : '';

                            const primaryValColor = isFastest
                              ? 'text-[#4ADE80] print:text-emerald-700 font-bold'
                              : isSlowest
                                ? 'text-[#FCA5A5] print:text-red-700 font-bold'
                                : 'text-[#E2E8F0] print:text-slate-900';

                            return (
                              <td
                                key={split.index}
                                className={`px-3.5 py-2.5 text-right align-top whitespace-nowrap ${cellBg}`}
                              >
                                <div
                                  className={`font-scoreboard text-sm ${primaryValColor}`}
                                >
                                  {displayMode === 'cumulative'
                                    ? formatTime(split.cumulativeMs)
                                    : formatCompactTime(split.lapMs)}
                                </div>

                                {displayMode === 'both' &&
                                  typeof split.restMs === 'number' && (
                                    <div className="font-scoreboard print-muted text-[11px] text-[#64748B]">
                                      +{formatCompactTime(split.restMs)} rest
                                    </div>
                                  )}

                                {isFastest && (
                                  <div className="mt-0.5 text-[10px] font-semibold text-[#4ADE80] print:text-emerald-700">
                                    Fastest
                                  </div>
                                )}

                                {isSlowest && (
                                  <div className="mt-0.5 text-[10px] font-semibold text-[#FCA5A5] print:text-red-700">
                                    Slowest
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Footnote legend */}
                <div className="print-muted border-t border-[#1E2736] bg-[#0D1219] px-5 py-2.5 text-xs text-[#64748B] print:border-slate-200 print:bg-white">
                  Fastest and Slowest highlights compare completed interval sets within each swimmer&apos;s row (2+ sets). Spread shows Slowest minus Fastest set.
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
