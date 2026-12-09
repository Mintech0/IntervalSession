import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { RecordedSet } from '../types/timing';
import {
  formatClockTimestamp,
  formatCompactTime,
  formatIntervalSummary,
  formatTime,
} from '../utils/timing';

interface SessionLogViewProps {
  recordedSets: RecordedSet[];
  liveDeckSet: RecordedSet | null;
  onSaveLiveDeck: () => void;
  onRenameSet: (setId: string, label: string) => void;
  onDeleteSet: (setId: string) => void;
  onLoadRosterFromSet: (set: RecordedSet) => void;
  onInspectSetInReport: (setId: string) => void;
  onGoToDeck: () => void;
}

export function SessionLogView({
  recordedSets,
  liveDeckSet,
  onSaveLiveDeck,
  onRenameSet,
  onDeleteSet,
  onLoadRosterFromSet,
  onInspectSetInReport,
  onGoToDeck,
}: SessionLogViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    recordedSets[0]?.id ?? null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-lane-display text-3xl font-bold tracking-wide text-[#F8FAFC]">
            Session Log
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Review saved interval blocks from this training session, rename sets, or reload swimmer lineups and intervals onto the deck.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDeck}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2B374B] bg-[#171E29] px-4 py-2 text-sm font-medium text-[#E2E8F0] whitespace-nowrap transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700]"
        >
          <span>Back to Interval Deck</span>
        </button>
      </div>

      {/* Unsaved active deck notice */}
      {liveDeckSet && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F5B700]/40 bg-[#11161E] px-5 py-4">
          <div>
            <div className="text-sm font-semibold text-[#F8FAFC]">
              Unsaved interval data on deck: {liveDeckSet.label}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#94A3B8]">
              <span>{liveDeckSet.stroke}</span>
              <span aria-hidden="true" className="text-[#475569]">
                ·
              </span>
              <span className="font-scoreboard text-[#38BDF8]">
                Int 1: {formatIntervalSummary(liveDeckSet.interval1)}
              </span>
              {liveDeckSet.interval2 && (
                <>
                  <span aria-hidden="true" className="text-[#475569]">
                    ·
                  </span>
                  <span className="font-scoreboard text-[#FB923C]">
                    Int 2: {formatIntervalSummary(liveDeckSet.interval2)}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-[#475569]">
                ·
              </span>
              <span>
                {liveDeckSet.results.length}{' '}
                {liveDeckSet.results.length === 1 ? 'swimmer' : 'swimmers'} timed
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onSaveLiveDeck}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B700] px-4 py-2 text-sm font-bold text-[#090C10] whitespace-nowrap transition-colors hover:bg-[#FFC929]"
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Save Active Block</span>
          </button>
        </div>
      )}

      {/* Saved sets list */}
      {recordedSets.length === 0 ? (
        <div className="rounded-xl border border-[#232D3D] bg-[#11161E] px-6 py-14 text-center">
          <h2 className="font-lane-display text-2xl font-bold text-[#F8FAFC]">
            No interval blocks saved yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
            Run an interval block on the Interval Deck and click{' '}
            <strong className="font-semibold text-[#E2E8F0]">Save & Next</strong>{' '}
            to archive it here. You can also inspect unsaved deck times directly in the Training Report.
          </p>
          <button
            type="button"
            onClick={onGoToDeck}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2.5 text-sm font-bold text-[#090C10] whitespace-nowrap transition-colors hover:bg-[#FFC929]"
          >
            <span>Open Interval Deck</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {recordedSets.map((set) => {
            const isExpanded = expandedId === set.id;
            const totalReps = set.results.reduce(
              (sum, r) => sum + r.splits.length,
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
              <article
                key={set.id}
                className="overflow-hidden rounded-xl border border-[#232D3D] bg-[#11161E]"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-[220px] flex-1">
                    <input
                      type="text"
                      value={set.label}
                      onChange={(e) => onRenameSet(set.id, e.target.value)}
                      aria-label="Edit interval block label"
                      className="font-lane-display w-full max-w-md rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xl font-bold tracking-wide text-[#F8FAFC] transition-colors hover:border-[#232D3D] hover:bg-[#0B0F15] focus:border-[#38BDF8] focus:bg-[#0B0F15] focus:outline-none"
                    />
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1.5 text-xs text-[#94A3B8]">
                      <span>{set.stroke}</span>
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span className="font-scoreboard text-[#38BDF8]">
                        Int 1: {formatIntervalSummary(set.interval1)}
                      </span>
                      {set.interval2 && (
                        <>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span className="font-scoreboard text-[#FB923C]">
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
                      <span>
                        {set.results.length}{' '}
                        {set.results.length === 1 ? 'swimmer' : 'swimmers'}
                      </span>
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span>{totalReps} sets logged</span>
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                      <span>{formatClockTimestamp(set.recordedAt)}</span>
                      {fastestAvg && fastestAvg.avgLapMs !== null && (
                        <>
                          <span aria-hidden="true" className="text-[#475569]">
                            ·
                          </span>
                          <span>
                            Best avg{' '}
                            <strong className="font-scoreboard text-[#F5B700]">
                              {formatCompactTime(fastestAvg.avgLapMs)}
                            </strong>{' '}
                            ({fastestAvg.swimmerName})
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectSetInReport(set.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#171E29] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] whitespace-nowrap transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700]"
                    >
                      <span>View Report</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onLoadRosterFromSet(set)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#232D3D] bg-[#0B0F15] px-3 py-2 text-xs font-medium text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-[#38BDF8]/50 hover:text-[#38BDF8]"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Load Lineup</span>
                    </button>

                    {confirmDeleteId === set.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteSet(set.id);
                          }}
                          className="min-h-[40px] rounded-lg bg-[#EF4444] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#DC2626]"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] rounded-lg border border-[#2B374B] px-2.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(set.id)}
                        aria-label={`Delete ${set.label}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#232D3D] bg-[#0B0F15] text-[#94A3B8] transition-colors hover:border-[#EF4444]/50 hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : set.id)
                      }
                      aria-expanded={isExpanded}
                      aria-label={
                        isExpanded ? 'Collapse block details' : 'Expand block details'
                      }
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#232D3D] bg-[#0B0F15] text-[#CBD5E1] transition-colors hover:text-white"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="overflow-x-auto border-t border-[#1E2736] bg-[#0D1219]">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#1E2736] text-xs font-medium text-[#94A3B8]">
                          <th className="px-5 py-2.5">Lane / Order</th>
                          <th className="px-4 py-2.5">Swimmer</th>
                          <th className="px-4 py-2.5">Interval</th>
                          <th className="px-4 py-2.5 text-right">Sets</th>
                          <th className="px-4 py-2.5 text-right">Avg Rep</th>
                          <th className="px-5 py-2.5 text-right">Total Swim</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1A2230]">
                        {set.results.map((r) => (
                          <tr
                            key={`${set.id}-${r.laneNumber}-${r.position}-${r.id}`}
                            className="hover:bg-[#141B25]"
                          >
                            <td className="px-5 py-2.5 text-xs font-semibold text-[#94A3B8] whitespace-nowrap">
                              Lane {r.laneNumber} · #{r.position}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-[#F8FAFC] whitespace-nowrap">
                              {r.swimmerName}
                            </td>
                            <td className="font-scoreboard px-4 py-2.5 text-xs whitespace-nowrap">
                              <span
                                className={
                                  r.intervalId === 2
                                    ? 'font-semibold text-[#FB923C]'
                                    : 'font-semibold text-[#38BDF8]'
                                }
                              >
                                Int {r.intervalId}
                              </span>
                              <span className="text-[#94A3B8]">
                                {' '}
                                · {r.intervalSummary}
                              </span>
                            </td>
                            <td className="font-scoreboard px-4 py-2.5 text-right text-[#CBD5E1]">
                              {r.splits.length}/{r.targetSets}
                            </td>
                            <td className="font-scoreboard px-4 py-2.5 text-right font-semibold text-[#F5B700]">
                              {r.avgLapMs !== null
                                ? formatCompactTime(r.avgLapMs)
                                : '—'}
                            </td>
                            <td className="font-scoreboard px-5 py-2.5 text-right text-[#CBD5E1]">
                              {formatTime(r.totalMs)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
