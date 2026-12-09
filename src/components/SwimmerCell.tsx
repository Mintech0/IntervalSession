import { Check, Flag, Play, RotateCcw, Square, Undo2, X } from 'lucide-react';
import {
  DeckZoomLevel,
  IntervalId,
  SetConfig,
  SwimmerTimer,
} from '../types/timing';
import {
  formatCompactTime,
  formatCountdown,
  formatCountdownClock,
  formatIntervalSummary,
  formatSecondsClock,
  formatTime,
  getSwimmerCountdownMs,
  getSwimmerCurrentRepMs,
  getSwimmerInterval,
  getSwimmerTotalSwimMs,
} from '../utils/timing';

interface SwimmerCellProps {
  laneId: string;
  laneNumber: number;
  swimmer: SwimmerTimer;
  setConfig: SetConfig;
  splitsEnabled: boolean;
  deckZoom: DeckZoomLevel;
  nowPerf: number;
  canRemove: boolean;
  onRename: (laneId: string, swimmerId: string, name: string) => void;
  onChangeInterval: (
    laneId: string,
    swimmerId: string,
    intervalId: IntervalId
  ) => void;
  onStartSwimmer: (laneId: string, swimmerId: string) => void;
  onCancelWaiting: (laneId: string, swimmerId: string) => void;
  onTouchSet: (laneId: string, swimmerId: string) => void;
  onSplitSwimmer: (laneId: string, swimmerId: string) => void;
  onStopSwimmer: (laneId: string, swimmerId: string) => void;
  onUndoLastSet: (laneId: string, swimmerId: string) => void;
  onResetSwimmer: (laneId: string, swimmerId: string) => void;
  onRemoveSwimmer: (laneId: string, swimmerId: string) => void;
}

const ZOOM_STYLES: Record<
  DeckZoomLevel,
  {
    cellPad: string;
    nameText: string;
    orderText: string;
    clockText: string;
    intervalPickerBtn: string;
    primaryBtn: string;
    secondaryBtn: string;
    showSplitHistory: number;
  }
> = {
  xs: {
    cellPad: 'p-2 gap-1.5',
    nameText: 'text-sm',
    orderText: 'text-xs',
    clockText: 'text-[1.05rem]',
    intervalPickerBtn: 'min-h-[34px] text-xs px-2 py-1',
    primaryBtn: 'min-h-[34px] text-xs px-2 py-1',
    secondaryBtn: 'min-h-[32px] text-[11px] px-2 py-1',
    showSplitHistory: 0,
  },
  sm: {
    cellPad: 'p-2.5 gap-1.5',
    nameText: 'text-[15px] sm:text-base',
    orderText: 'text-sm',
    clockText: 'text-lg',
    intervalPickerBtn: 'min-h-[38px] text-xs sm:text-sm px-2.5 py-1.5',
    primaryBtn: 'min-h-[40px] text-xs sm:text-sm px-2.5 py-1.5',
    secondaryBtn: 'min-h-[36px] text-xs px-2.5 py-1',
    showSplitHistory: 0,
  },
  md: {
    cellPad: 'p-3 gap-2',
    nameText: 'text-base sm:text-lg',
    orderText: 'text-base',
    clockText: 'text-[1.35rem]',
    intervalPickerBtn: 'min-h-[42px] text-sm px-3 py-2',
    primaryBtn: 'min-h-[44px] text-sm px-3 py-2',
    secondaryBtn: 'min-h-[40px] text-xs px-3 py-1.5',
    showSplitHistory: 3,
  },
  lg: {
    cellPad: 'p-3.5 gap-2.5',
    nameText: 'text-lg sm:text-xl',
    orderText: 'text-lg',
    clockText: 'text-[1.6rem]',
    intervalPickerBtn: 'min-h-[46px] text-sm px-3.5 py-2',
    primaryBtn: 'min-h-[50px] text-base px-3.5 py-2.5',
    secondaryBtn: 'min-h-[44px] text-sm px-3 py-2',
    showSplitHistory: 4,
  },
};

export function SwimmerCell({
  laneId,
  laneNumber,
  swimmer,
  setConfig,
  splitsEnabled,
  deckZoom,
  nowPerf,
  canRemove,
  onRename,
  onChangeInterval,
  onStartSwimmer,
  onCancelWaiting,
  onTouchSet,
  onSplitSwimmer,
  onStopSwimmer,
  onUndoLastSet,
  onResetSwimmer,
  onRemoveSwimmer,
}: SwimmerCellProps) {
  const z = ZOOM_STYLES[deckZoom];
  const interval = getSwimmerInterval(swimmer, setConfig);
  const setDurationMs = Math.max(1000, interval.setDurationSec * 1000);
  const repElapsedMs = getSwimmerCurrentRepMs(swimmer, nowPerf);
  const totalSwimMs = getSwimmerTotalSwimMs(swimmer, nowPerf);
  const countdownMs = getSwimmerCountdownMs(swimmer, nowPerf);
  const scheduledOffsetSec = (swimmer.position - 1) * setConfig.sendOffDelaySec;

  const isInt2 = interval.id === 2;
  const intervalAccentText = isInt2 ? 'text-[#FB923C]' : 'text-[#38BDF8]';
  const intervalAccentFill = isInt2 ? 'fill-[#FB923C]' : 'fill-[#38BDF8]';

  const lastSplit =
    swimmer.splits.length > 0
      ? swimmer.splits[swimmer.splits.length - 1]
      : null;
  const avgLapMs =
    swimmer.splits.length > 0
      ? swimmer.splits.reduce((acc, s) => acc + s.lapMs, 0) /
        swimmer.splits.length
      : null;
  const recentSplits =
    z.showSplitHistory > 0
      ? swimmer.splits.slice(-z.showSplitHistory).reverse()
      : [];

  const isLocked =
    swimmer.status === 'running' ||
    swimmer.status === 'waiting' ||
    swimmer.status === 'resting';
  const isCompactMode = deckZoom === 'xs' || deckZoom === 'sm';

  const setRatio =
    swimmer.status === 'running' || swimmer.status === 'resting'
      ? Math.min(1, Math.max(0, 1 - countdownMs / setDurationMs))
      : 0;

  // Pre-highlight cell + name at 5s–3s before next set; full bright 3-2-1 highlight at 3s–0s
  const hasUpcomingSet =
    swimmer.status === 'waiting' ||
    swimmer.status === 'resting' ||
    (swimmer.status === 'running' &&
      swimmer.currentSetIndex < interval.setsCount);

  const isThreeTwoOne =
    hasUpcomingSet && countdownMs > 0 && countdownMs <= 3000;
  const isPreHighlight =
    hasUpcomingSet && countdownMs > 3000 && countdownMs <= 5000;
  const countdownWholeSec = isThreeTwoOne ? Math.ceil(countdownMs / 1000) : null;

  const isImminent =
    (swimmer.status === 'running' ||
      swimmer.status === 'resting' ||
      swimmer.status === 'waiting') &&
    countdownMs > 0 &&
    countdownMs <= 5000;

  const completedAllSets =
    swimmer.status === 'finished' &&
    swimmer.splits.length >= interval.setsCount;

  const statusLabel = isThreeTwoOne
    ? `Go in ${countdownWholeSec}`
    : swimmer.status === 'running'
      ? `Set ${swimmer.currentSetIndex}/${interval.setsCount}`
      : swimmer.status === 'resting'
        ? `Rest → #${swimmer.currentSetIndex + 1}/${interval.setsCount}`
        : swimmer.status === 'waiting'
          ? `Start ${formatCountdown(countdownMs)}`
          : swimmer.status === 'finished'
            ? `Done ${swimmer.splits.length}/${interval.setsCount}`
            : scheduledOffsetSec > 0
              ? `+${scheduledOffsetSec}s`
              : `0/${interval.setsCount}`;

  const statusColorClass = isThreeTwoOne
    ? 'text-[#090C10] bg-[#F5B700] rounded px-1.5 py-0.5 font-extrabold'
    : isPreHighlight
      ? 'text-[#F5B700] font-bold'
      : swimmer.status === 'running'
        ? 'text-[#22C55E]'
        : swimmer.status === 'resting' || swimmer.status === 'waiting'
          ? 'text-[#F5B700]'
          : swimmer.status === 'finished'
            ? completedAllSets
              ? 'text-[#4ADE80]'
              : 'text-[#F5B700]'
            : 'text-[#64748B]';

  const cellSurfaceClass = isThreeTwoOne
    ? 'bg-[#2B220B] ring-2 ring-inset ring-[#F5B700]'
    : isPreHighlight
      ? 'bg-[#1F1A0E] ring-1 ring-inset ring-[#F5B700]/60'
      : swimmer.status === 'running'
        ? 'bg-[#131C22]'
        : swimmer.status === 'resting'
          ? 'bg-[#151A24]'
          : swimmer.status === 'waiting'
            ? 'bg-[#191710]'
            : 'bg-[#11161E]';

  const nameHighlightClass = isThreeTwoOne
    ? 'bg-[#F5B700]/20 text-[#FFFBEB] ring-1 ring-[#F5B700]/70'
    : isPreHighlight
      ? 'bg-[#F5B700]/12 text-[#FEF3C7] ring-1 ring-[#F5B700]/40'
      : `${intervalAccentText} bg-transparent`;

  const digitColorClass = isThreeTwoOne
    ? 'text-[#F5B700]'
    : swimmer.status === 'running'
      ? 'text-[#F8FAFC]'
      : swimmer.status === 'resting' || swimmer.status === 'waiting'
        ? 'text-[#F5B700]'
        : swimmer.status === 'finished'
          ? completedAllSets
            ? 'text-[#4ADE80]'
            : 'text-[#F5B700]'
          : 'text-[#64748B]';

  const primaryClockDisplay =
    swimmer.status === 'waiting'
      ? `-${formatCountdown(countdownMs)}`
      : swimmer.status === 'resting'
        ? `-${formatCountdownClock(countdownMs)}`
        : swimmer.status === 'running'
          ? formatTime(repElapsedMs)
          : swimmer.status === 'finished'
            ? avgLapMs !== null
              ? formatTime(avgLapMs)
              : formatTime(totalSwimMs)
            : formatTime(0);

  return (
    <div
      className={`relative flex flex-col transition-colors ${z.cellPad} ${cellSurfaceClass}`}
    >
      {/* Subtle compositor-only flash overlay on set touch or send-off launch */}
      {swimmer.lastFlashAt && (
        <div
          key={swimmer.lastFlashAt}
          aria-hidden="true"
          className="animate-split-flash pointer-events-none absolute inset-0 bg-[#38BDF8]/25"
        />
      )}

      {/* Row 1: Order # + larger interval-colored swimmer name + status + remove */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <span
            className={`font-lane-display font-bold whitespace-nowrap shrink-0 ${
              isThreeTwoOne ? 'text-[#F5B700]' : 'text-[#94A3B8]'
            } ${z.orderText}`}
          >
            #{swimmer.position}
          </span>
          <input
            type="text"
            value={swimmer.swimmerName}
            onChange={(e) => onRename(laneId, swimmer.id, e.target.value)}
            aria-label={`Lane ${laneNumber} swimmer ${swimmer.position} name`}
            placeholder={`L${laneNumber} Swimmer ${swimmer.position}`}
            className={`min-w-0 flex-1 truncate rounded border border-transparent px-1 py-0.5 font-bold placeholder:text-[#64748B] transition-colors hover:border-[#232D3D] hover:bg-[#0B0F15] focus:border-[#38BDF8] focus:bg-[#0B0F15] focus:outline-none ${nameHighlightClass} ${z.nameText}`}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`text-[11px] font-semibold whitespace-nowrap ${statusColorClass}`}
          >
            {statusLabel}
          </span>
          {canRemove && !isLocked && (
            <button
              type="button"
              onClick={() => onRemoveSwimmer(laneId, swimmer.id)}
              aria-label={`Remove ${swimmer.swimmerName} from Lane ${laneNumber}`}
              title="Remove swimmer"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#64748B] transition-colors hover:bg-[#1C2431] hover:text-[#F8FAFC]"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Row 1b: Bigger interval selector BEFORE timer starts; compact once started */}
      {swimmer.status === 'idle' && setConfig.interval2Enabled ? (
        <div
          role="group"
          aria-label={`Select interval for ${swimmer.swimmerName}`}
          className="grid grid-cols-2 gap-1.5"
        >
          <button
            type="button"
            onClick={() => onChangeInterval(laneId, swimmer.id, 1)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border font-bold whitespace-nowrap transition-colors ${z.intervalPickerBtn} ${
              interval.id === 1
                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                : 'border-[#232D3D] bg-[#0B0F15] text-[#94A3B8] hover:border-[#38BDF8]/50 hover:text-[#E2E8F0]'
            }`}
          >
            <span>Int 1</span>
            <span className="font-scoreboard text-[11px] opacity-80">
              {formatSecondsClock(setConfig.interval1.setDurationSec)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onChangeInterval(laneId, swimmer.id, 2)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border font-bold whitespace-nowrap transition-colors ${z.intervalPickerBtn} ${
              interval.id === 2
                ? 'border-[#FB923C] bg-[#FB923C]/15 text-[#FB923C]'
                : 'border-[#232D3D] bg-[#0B0F15] text-[#94A3B8] hover:border-[#FB923C]/50 hover:text-[#E2E8F0]'
            }`}
          >
            <span>Int 2</span>
            <span className="font-scoreboard text-[11px] opacity-80">
              {formatSecondsClock(setConfig.interval2.setDurationSec)}
            </span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1.5 text-[11px]">
          <span
            className={`font-semibold whitespace-nowrap ${intervalAccentText}`}
          >
            Int {interval.id}
          </span>
          <span
            className={`font-scoreboard truncate ${
              isThreeTwoOne ? 'text-[#FDE68A]' : 'text-[#94A3B8]'
            }`}
          >
            {formatIntervalSummary(interval)}
          </span>
        </div>
      )}

      {/* Row 2: Scoreboard Clock (scaled slightly smaller in favor of swimmer name) + compact rep summary */}
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <div
            className={`font-scoreboard font-bold leading-none tracking-tight ${z.clockText} ${digitColorClass}`}
          >
            {primaryClockDisplay}
          </div>
          {swimmer.status === 'finished' && avgLapMs !== null && (
            <span className="text-[10px] font-medium text-[#94A3B8] whitespace-nowrap">
              avg
            </span>
          )}
        </div>

        {lastSplit && isCompactMode && (
          <div className="flex items-center gap-1 text-[11px] text-[#94A3B8] shrink-0">
            <span className="font-scoreboard font-semibold text-[#38BDF8]">
              {formatCompactTime(lastSplit.lapMs)}
            </span>
            <span className="text-[#64748B]">(#{lastSplit.index})</span>
            {(swimmer.status === 'resting' || swimmer.status === 'finished') && (
              <button
                type="button"
                onClick={() => onUndoLastSet(laneId, swimmer.id)}
                title="Undo last set touch"
                aria-label={`Undo last set for ${swimmer.swimmerName}`}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#1C2431] hover:text-[#F8FAFC]"
              >
                <Undo2 className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Row 2b: Per-Set Interval Countdown Bar (always visible when running or resting) */}
      {(swimmer.status === 'running' || swimmer.status === 'resting') && (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-1 text-[11px]">
            <span
              className={`truncate ${
                isThreeTwoOne
                  ? 'font-semibold text-[#FDE68A]'
                  : 'text-[#94A3B8]'
              }`}
            >
              {swimmer.status === 'resting'
                ? `Next set #${swimmer.currentSetIndex + 1} in`
                : swimmer.currentSetIndex >= interval.setsCount
                  ? 'Final interval left'
                  : `Next set #${swimmer.currentSetIndex + 1} in`}
            </span>
            <span
              className={`font-scoreboard font-bold whitespace-nowrap ${
                isThreeTwoOne
                  ? 'text-[#F5B700]'
                  : isImminent
                    ? 'text-[#F5B700]'
                    : 'text-[#CBD5E1]'
              }`}
            >
              {formatCountdownClock(countdownMs)}
            </span>
          </div>
          <svg
            viewBox="0 0 100 4"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="block h-1 w-full overflow-hidden rounded-full bg-[#1C2431]"
          >
            <rect
              x="0"
              y="0"
              height="4"
              width={Math.round(setRatio * 1000) / 10}
              className={isImminent ? 'fill-[#F5B700]' : intervalAccentFill}
            />
          </svg>
        </div>
      )}

      {/* Mid-rep lap indicator if splits enabled during running rep */}
      {swimmer.status === 'running' &&
        splitsEnabled &&
        swimmer.currentRepSplits.length > 0 && (
          <div className="flex items-baseline justify-between text-[11px] text-[#94A3B8]">
            <span>Mid-lap #{swimmer.currentRepSplits.length}</span>
            <span className="font-scoreboard font-semibold text-[#38BDF8]">
              {formatCompactTime(
                swimmer.currentRepSplits[swimmer.currentRepSplits.length - 1]
                  .lapMs
              )}
            </span>
          </div>
        )}

      {/* Idle preview of per-set countdown */}
      {swimmer.status === 'idle' && !isCompactMode && (
        <div className="flex items-baseline justify-between text-[11px] text-[#64748B]">
          <span>Send-off countdown</span>
          <span className="font-scoreboard text-[#94A3B8]">
            {formatSecondsClock(interval.setDurationSec)} / set
          </span>
        </div>
      )}

      {/* Expanded Completed Sets History when zoomed in (md / lg) */}
      {lastSplit && !isCompactMode && (
        <div className="space-y-1 border-t border-[#1E2736] pt-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-1 text-[#94A3B8]">
            <span className="truncate">
              Last{' '}
              <strong className="font-scoreboard text-[#38BDF8]">
                {formatCompactTime(lastSplit.lapMs)}
              </strong>
              {' · '}
              Avg{' '}
              <strong className="font-scoreboard text-[#E2E8F0]">
                {avgLapMs !== null ? formatCompactTime(avgLapMs) : '—'}
              </strong>
            </span>
            {(swimmer.status === 'resting' || swimmer.status === 'finished') && (
              <button
                type="button"
                onClick={() => onUndoLastSet(laneId, swimmer.id)}
                title="Undo last set touch"
                className="inline-flex shrink-0 items-center gap-0.5 text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
              >
                <Undo2 className="h-3 w-3" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}
          </div>
          {recentSplits.length > 0 && (
            <div className="space-y-0.5">
              {recentSplits.map((sp) => (
                <div
                  key={sp.index}
                  className="flex items-baseline justify-between text-[11px]"
                >
                  <span className="text-[#64748B]">
                    Set #{sp.index}
                    {sp.autoCompleted ? ' Auto' : ''}
                  </span>
                  <span className="font-scoreboard text-[#CBD5E1]">
                    {formatCompactTime(sp.lapMs)}
                    {typeof sp.restMs === 'number' && sp.restMs > 0 && (
                      <span className="text-[#64748B]">
                        {' '}
                        · +{Math.round(sp.restMs / 1000)}s rest
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Row 3: Action Controls */}
      <div>
        {swimmer.status === 'running' && (
          <div className="flex items-center gap-1.5">
            {splitsEnabled && (
              <button
                type="button"
                onClick={() => onSplitSwimmer(laneId, swimmer.id)}
                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#38BDF8] font-bold text-[#090C10] whitespace-nowrap transition-transform active:scale-[0.97] hover:bg-[#7DD3FC] ${z.primaryBtn}`}
              >
                <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Lap</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onTouchSet(laneId, swimmer.id)}
              className={`inline-flex flex-[1.4] items-center justify-center gap-1 rounded-lg bg-[#22C55E] font-bold text-[#090C10] whitespace-nowrap transition-transform active:scale-[0.97] hover:bg-[#4ADE80] ${z.primaryBtn}`}
            >
              <Check
                className="h-3.5 w-3.5 shrink-0 stroke-[2.5]"
                aria-hidden="true"
              />
              <span>
                {swimmer.currentSetIndex >= interval.setsCount
                  ? `Finish #${swimmer.currentSetIndex}`
                  : `Touch #${swimmer.currentSetIndex}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onStopSwimmer(laneId, swimmer.id)}
              aria-label={`Stop ${swimmer.swimmerName}`}
              title="Stop swimmer early"
              className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/25 ${z.primaryBtn}`}
            >
              <Square
                className="h-3 w-3 fill-current shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>
        )}

        {swimmer.status === 'resting' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStartSwimmer(laneId, swimmer.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#F5B700]/50 bg-[#F5B700]/15 font-bold text-[#F5B700] whitespace-nowrap transition-colors hover:bg-[#F5B700]/25 ${z.secondaryBtn}`}
            >
              <Play
                className="h-3 w-3 fill-current shrink-0"
                aria-hidden="true"
              />
              <span>Go #{swimmer.currentSetIndex + 1} Now</span>
            </button>
            <button
              type="button"
              onClick={() => onStopSwimmer(laneId, swimmer.id)}
              aria-label={`End interval for ${swimmer.swimmerName}`}
              title="End interval"
              className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/25 ${z.secondaryBtn}`}
            >
              <Square
                className="h-3 w-3 fill-current shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>
        )}

        {swimmer.status === 'waiting' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStartSwimmer(laneId, swimmer.id)}
              className={`inline-flex flex-[1.2] items-center justify-center gap-1 rounded-lg border border-[#F5B700]/50 bg-[#F5B700]/15 font-bold text-[#F5B700] whitespace-nowrap transition-colors hover:bg-[#F5B700]/25 ${z.secondaryBtn}`}
            >
              <Play
                className="h-3 w-3 fill-current shrink-0"
                aria-hidden="true"
              />
              <span>Start Now</span>
            </button>
            <button
              type="button"
              onClick={() => onCancelWaiting(laneId, swimmer.id)}
              className={`inline-flex flex-1 items-center justify-center rounded-lg border border-[#2B374B] bg-[#171E29] font-semibold text-[#CBD5E1] whitespace-nowrap transition-colors hover:text-white ${z.secondaryBtn}`}
            >
              Cancel
            </button>
          </div>
        )}

        {swimmer.status === 'idle' && (
          <button
            type="button"
            onClick={() => onStartSwimmer(laneId, swimmer.id)}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#171E29] font-semibold text-[#E2E8F0] whitespace-nowrap transition-colors hover:border-[#22C55E]/60 hover:text-[#22C55E] ${z.secondaryBtn}`}
          >
            <Play
              className="h-3 w-3 fill-current shrink-0"
              aria-hidden="true"
            />
            <span>Start Set 1</span>
          </button>
        )}

        {swimmer.status === 'finished' && (
          <div className="flex items-center gap-1.5">
            {swimmer.splits.length < interval.setsCount && (
              <button
                type="button"
                onClick={() => onStartSwimmer(laneId, swimmer.id)}
                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#2B374B] bg-[#171E29] font-semibold text-[#E2E8F0] whitespace-nowrap transition-colors hover:border-[#22C55E]/60 hover:text-[#22C55E] ${z.secondaryBtn}`}
              >
                <Play
                  className="h-3 w-3 fill-current shrink-0"
                  aria-hidden="true"
                />
                <span>Next #{swimmer.splits.length + 1}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onResetSwimmer(laneId, swimmer.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#2B374B] bg-[#171E29] font-semibold text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-[#475569] hover:text-white ${z.secondaryBtn}`}
            >
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
