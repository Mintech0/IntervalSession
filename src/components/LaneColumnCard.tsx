import { Plus, X } from 'lucide-react';
import {
  DeckZoomLevel,
  IntervalId,
  LaneColumn,
  MAX_SWIMMERS_PER_LANE,
  SetConfig,
} from '../types/timing';
import { SwimmerCell } from './SwimmerCell';

interface LaneColumnCardProps {
  lane: LaneColumn;
  setConfig: SetConfig;
  splitsEnabled: boolean;
  deckZoom: DeckZoomLevel;
  nowPerf: number;
  canRemoveLane: boolean;
  onAddSwimmer: (laneId: string) => void;
  onRemoveLane: (laneId: string) => void;
  onSetLaneInterval: (laneId: string, intervalId: IntervalId) => void;
  onRenameSwimmer: (laneId: string, swimmerId: string, name: string) => void;
  onChangeSwimmerInterval: (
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

const COLUMN_MIN_WIDTH: Record<DeckZoomLevel, string> = {
  xs: 'min-w-[198px]',
  sm: 'min-w-[224px]',
  md: 'min-w-[258px]',
  lg: 'min-w-[296px]',
};

export function LaneColumnCard({
  lane,
  setConfig,
  splitsEnabled,
  deckZoom,
  nowPerf,
  canRemoveLane,
  onAddSwimmer,
  onRemoveLane,
  onSetLaneInterval,
  onRenameSwimmer,
  onChangeSwimmerInterval,
  onStartSwimmer,
  onCancelWaiting,
  onTouchSet,
  onSplitSwimmer,
  onStopSwimmer,
  onUndoLastSet,
  onResetSwimmer,
  onRemoveSwimmer,
}: LaneColumnCardProps) {
  const runningInLane = lane.swimmers.filter((s) => s.status === 'running').length;
  const restingInLane = lane.swimmers.filter((s) => s.status === 'resting').length;
  const waitingInLane = lane.swimmers.filter((s) => s.status === 'waiting').length;
  const hasActiveSwimmer =
    runningInLane > 0 || restingInLane > 0 || waitingInLane > 0;

  const allInt1 =
    lane.swimmers.length > 0 && lane.swimmers.every((s) => s.intervalId === 1);
  const allInt2 =
    setConfig.interval2Enabled &&
    lane.swimmers.length > 0 &&
    lane.swimmers.every((s) => s.intervalId === 2);

  const columnBorderClass =
    runningInLane > 0
      ? 'border-[#22C55E]/50'
      : restingInLane > 0 || waitingInLane > 0
        ? 'border-[#F5B700]/45'
        : 'border-[#232D3D]';

  const isCompact = deckZoom === 'xs' || deckZoom === 'sm';

  return (
    <section
      aria-label={`Lane ${lane.laneNumber}`}
      className={`flex flex-col overflow-hidden rounded-xl border bg-[#11161E] transition-colors ${COLUMN_MIN_WIDTH[deckZoom]} ${columnBorderClass}`}
    >
      {/* Compact Lane Column Header with optional Lane-wide Interval 1/2 toggle */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-[#1E2736] bg-[#0D1219] ${
          isCompact ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <h2
              className={`font-lane-display font-bold tracking-wide text-[#F8FAFC] leading-none whitespace-nowrap ${
                isCompact ? 'text-lg' : 'text-xl'
              }`}
            >
              Lane {lane.laneNumber}
            </h2>
            <span className="truncate text-[11px] font-medium text-[#94A3B8]">
              {lane.swimmers.length}
              {runningInLane > 0 && (
                <span className="text-[#22C55E]"> · {runningInLane} swim</span>
              )}
              {restingInLane > 0 && (
                <span className="text-[#F5B700]"> · {restingInLane} rest</span>
              )}
              {waitingInLane > 0 && (
                <span className="text-[#F5B700]"> · {waitingInLane} wait</span>
              )}
            </span>
          </div>

          {setConfig.interval2Enabled && (
            <div
              role="group"
              aria-label={`Apply interval to all swimmers in Lane ${lane.laneNumber}`}
              title={`Apply Interval 1 or 2 to all swimmers in Lane ${lane.laneNumber}`}
              className="flex shrink-0 items-center gap-0.5 rounded-md border border-[#232D3D] bg-[#0B0F15] p-0.5"
            >
              <button
                type="button"
                disabled={hasActiveSwimmer}
                onClick={() => onSetLaneInterval(lane.id, 1)}
                className={`min-h-[24px] rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  allInt1
                    ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                    : 'text-[#64748B] hover:text-[#38BDF8]'
                }`}
              >
                Int 1
              </button>
              <button
                type="button"
                disabled={hasActiveSwimmer}
                onClick={() => onSetLaneInterval(lane.id, 2)}
                className={`min-h-[24px] rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  allInt2
                    ? 'bg-[#FB923C]/20 text-[#FB923C]'
                    : 'text-[#64748B] hover:text-[#FB923C]'
                }`}
              >
                Int 2
              </button>
            </div>
          )}
        </div>

        {canRemoveLane && !hasActiveSwimmer && (
          <button
            type="button"
            onClick={() => onRemoveLane(lane.id)}
            aria-label={`Remove Lane ${lane.laneNumber}`}
            title={`Remove Lane ${lane.laneNumber}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-[#1C2431] hover:text-[#F8FAFC]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Vertical Stack of Swimmer Cells separated by hairline dividers */}
      <div className="flex flex-1 flex-col divide-y divide-[#1E2736]">
        {lane.swimmers.map((swimmer) => (
          <SwimmerCell
            key={swimmer.id}
            laneId={lane.id}
            laneNumber={lane.laneNumber}
            swimmer={swimmer}
            setConfig={setConfig}
            splitsEnabled={splitsEnabled}
            deckZoom={deckZoom}
            nowPerf={nowPerf}
            canRemove={lane.swimmers.length > 1}
            onRename={onRenameSwimmer}
            onChangeInterval={onChangeSwimmerInterval}
            onStartSwimmer={onStartSwimmer}
            onCancelWaiting={onCancelWaiting}
            onTouchSet={onTouchSet}
            onSplitSwimmer={onSplitSwimmer}
            onStopSwimmer={onStopSwimmer}
            onUndoLastSet={onUndoLastSet}
            onResetSwimmer={onResetSwimmer}
            onRemoveSwimmer={onRemoveSwimmer}
          />
        ))}
      </div>

      {/* Add Swimmer to this Lane Column */}
      <div
        className={`border-t border-[#1E2736] bg-[#0D1219] ${
          isCompact ? 'p-1.5' : 'p-2'
        }`}
      >
        <button
          type="button"
          onClick={() => onAddSwimmer(lane.id)}
          disabled={lane.swimmers.length >= MAX_SWIMMERS_PER_LANE}
          className={`inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[#2B374B] bg-transparent px-2.5 text-xs font-semibold text-[#94A3B8] whitespace-nowrap transition-colors hover:border-[#38BDF8]/60 hover:bg-[#171E29] hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40 ${
            isCompact ? 'min-h-[32px] py-1' : 'min-h-[38px] py-1.5'
          }`}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Add Swimmer</span>
        </button>
      </div>
    </section>
  );
}
