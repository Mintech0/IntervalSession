import { useState } from 'react';
import {
  Check,
  Flag,
  Keyboard,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Save,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AudioCueMode,
  DECK_ZOOM_LABELS,
  DECK_ZOOM_ORDER,
  DELAY_PRESETS_SEC,
  DISTANCE_OPTIONS_METERS,
  DeckZoomLevel,
  IntervalConfig,
  IntervalId,
  MAX_LANES,
  STROKE_OPTIONS,
  SetConfig,
  StrokeType,
} from '../types/timing';
import {
  formatCountdownClock,
  formatIntervalSummary,
  formatSecondsClock,
  formatTime,
  getMasterIntervalProgress,
} from '../utils/timing';

interface MasterControlBarProps {
  setConfig: SetConfig;
  onUpdateSetConfig: (patch: Partial<SetConfig>) => void;
  onUpdateInterval: (id: IntervalId, patch: Partial<IntervalConfig>) => void;
  onToggleInterval2: (enabled: boolean) => void;
  splitsEnabled: boolean;
  onToggleSplits: (enabled: boolean) => void;
  audioCueMode: AudioCueMode;
  onChangeAudioCueMode: (mode: AudioCueMode) => void;
  deckZoom: DeckZoomLevel;
  onZoomIn: () => void;
  onZoomOut: () => void;
  masterElapsedMs: number;
  isMasterIdle: boolean;
  laneCount: number;
  totalSwimmers: number;
  interval1SwimmerCount: number;
  interval2SwimmerCount: number;
  runningCount: number;
  waitingCount: number;
  restingCount: number;
  idleCount: number;
  finishedCount: number;
  hasAnyDeckTime: boolean;
  onStartAll: () => void;
  onStopAll: () => void;
  onSaveSetAndNext: () => void;
  onResetAll: () => void;
  onAddLane: () => void;
}

interface IntervalEditorProps {
  interval: IntervalConfig;
  accentTextClass: string;
  swimmerCount: number;
  disabled: boolean;
  removable?: boolean;
  onUpdate: (patch: Partial<IntervalConfig>) => void;
  onRemove?: () => void;
}

function IntervalEditor({
  interval,
  accentTextClass,
  swimmerCount,
  disabled,
  removable,
  onUpdate,
  onRemove,
}: IntervalEditorProps) {
  const mins = Math.floor(interval.setDurationSec / 60);
  const secs = interval.setDurationSec % 60;
  const totalSec = interval.setsCount * interval.setDurationSec;

  const handleSetsChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onUpdate({ setsCount: Math.max(1, Math.min(50, parsed)) });
  };

  const handleMinutesChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const nextMin = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(30, parsed));
    const total = Math.max(5, nextMin * 60 + secs);
    onUpdate({ setDurationSec: total });
  };

  const handleSecondsChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const nextSec = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(59, parsed));
    const total = Math.max(5, mins * 60 + nextSec);
    onUpdate({ setDurationSec: total });
  };

  const nudgeDuration = (deltaSec: number) => {
    const next = Math.max(5, Math.min(1800, interval.setDurationSec + deltaSec));
    onUpdate({ setDurationSec: next });
  };

  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={`font-lane-display text-lg font-bold tracking-wide whitespace-nowrap ${accentTextClass}`}
          >
            Interval {interval.id}
          </span>
          <span className="font-scoreboard text-xs font-semibold text-[#E2E8F0] whitespace-nowrap">
            {formatIntervalSummary(interval)}
          </span>
          <span className="text-xs text-[#64748B] whitespace-nowrap">
            · Total {formatSecondsClock(totalSec)} · {swimmerCount}{' '}
            {swimmerCount === 1 ? 'swimmer' : 'swimmers'}
          </span>
        </div>

        {removable && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label="Remove Interval 2"
            title="Remove Interval 2"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#94A3B8] whitespace-nowrap transition-colors hover:bg-[#1C2431] hover:text-[#FCA5A5] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Remove</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Sets (number of splits/reps) */}
        <label className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap">
            Sets
          </span>
          <input
            type="number"
            min={1}
            max={50}
            step={1}
            disabled={disabled}
            value={interval.setsCount}
            onChange={(e) => handleSetsChange(e.target.value)}
            aria-label={`Interval ${interval.id} number of sets`}
            className="font-scoreboard min-h-[36px] w-16 rounded-lg border border-[#232D3D] bg-[#0B0F15] px-2.5 py-1 text-center text-sm font-semibold text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
        </label>

        <span aria-hidden="true" className="text-xs font-semibold text-[#475569]">
          ×
        </span>

        {/* Distance */}
        <label className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap">
            Distance
          </span>
          <select
            disabled={disabled}
            value={interval.distanceMeters}
            onChange={(e) =>
              onUpdate({ distanceMeters: Number.parseInt(e.target.value, 10) })
            }
            aria-label={`Interval ${interval.id} distance`}
            className="font-scoreboard min-h-[36px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-2.5 py-1 text-sm font-semibold text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {DISTANCE_OPTIONS_METERS.map((dist) => (
              <option key={dist} value={dist}>
                {dist}m
              </option>
            ))}
          </select>
        </label>

        {/* Time per set (MM:SS) */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap">
            Time / set
          </span>
          <div className="flex items-center rounded-lg border border-[#232D3D] bg-[#0B0F15] p-0.5">
            <button
              type="button"
              disabled={disabled || interval.setDurationSec <= 5}
              onClick={() => nudgeDuration(-5)}
              aria-label={`Decrease Interval ${interval.id} send-off by 5 seconds`}
              title="-5s"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-[#171E29] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <input
              type="number"
              min={0}
              max={30}
              disabled={disabled}
              value={mins}
              onChange={(e) => handleMinutesChange(e.target.value)}
              aria-label={`Interval ${interval.id} minutes per set`}
              className="font-scoreboard h-7 w-10 bg-transparent text-right text-sm font-semibold text-[#F8FAFC] focus:outline-none disabled:opacity-50"
            />
            <span className="font-scoreboard px-0.5 text-sm font-bold text-[#64748B]">
              :
            </span>
            <input
              type="number"
              min={0}
              max={59}
              disabled={disabled}
              value={String(secs).padStart(2, '0')}
              onChange={(e) => handleSecondsChange(e.target.value)}
              aria-label={`Interval ${interval.id} seconds per set`}
              className="font-scoreboard h-7 w-10 bg-transparent text-left text-sm font-semibold text-[#F8FAFC] focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              disabled={disabled || interval.setDurationSec >= 1800}
              onClick={() => nudgeDuration(5)}
              aria-label={`Increase Interval ${interval.id} send-off by 5 seconds`}
              title="+5s"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-[#171E29] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MasterControlBar({
  setConfig,
  onUpdateSetConfig,
  onUpdateInterval,
  onToggleInterval2,
  splitsEnabled,
  onToggleSplits,
  audioCueMode,
  onChangeAudioCueMode,
  deckZoom,
  onZoomIn,
  onZoomOut,
  masterElapsedMs,
  isMasterIdle,
  laneCount,
  totalSwimmers,
  interval1SwimmerCount,
  interval2SwimmerCount,
  runningCount,
  waitingCount,
  restingCount,
  idleCount,
  finishedCount,
  hasAnyDeckTime,
  onStartAll,
  onStopAll,
  onSaveSetAndNext,
  onResetAll,
  onAddLane,
}: MasterControlBarProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const isPresetDelay = (DELAY_PRESETS_SEC as readonly number[]).includes(
    setConfig.sendOffDelaySec
  );
  const [customDelayOpen, setCustomDelayOpen] = useState(!isPresetDelay);

  const zoomIndex = DECK_ZOOM_ORDER.indexOf(deckZoom);
  const canZoomOut = zoomIndex > 0;
  const canZoomIn = zoomIndex < DECK_ZOOM_ORDER.length - 1;

  const activeCount = runningCount + waitingCount + restingCount;
  const isLocked = activeCount > 0;

  const int1Progress = getMasterIntervalProgress(
    setConfig.interval1,
    masterElapsedMs,
    isMasterIdle
  );
  const int2Progress = setConfig.interval2Enabled
    ? getMasterIntervalProgress(
        setConfig.interval2,
        masterElapsedMs,
        isMasterIdle
      )
    : null;

  const stateParts: string[] = [];
  if (runningCount > 0) stateParts.push(`${runningCount} swimming`);
  if (restingCount > 0) stateParts.push(`${restingCount} resting`);
  if (waitingCount > 0) stateParts.push(`${waitingCount} queued`);
  if (stateParts.length === 0) {
    if (finishedCount > 0) stateParts.push(`${finishedCount} finished`);
    else stateParts.push('Ready');
  }
  const masterStateLabel = stateParts.join(' · ');

  const handleResetClick = () => {
    if (!hasAnyDeckTime && activeCount === 0) return;
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    setConfirmingReset(false);
    onResetAll();
  };

  const handleCustomDelayChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      onUpdateSetConfig({ sendOffDelaySec: 0 });
      return;
    }
    const clamped = Math.max(0, Math.min(120, parsed));
    onUpdateSetConfig({ sendOffDelaySec: clamped });
  };

  return (
    <section
      aria-label="Interval setup and master timing controls"
      className="rounded-xl border border-[#232D3D] bg-[#11161E]"
    >
      {/* Row 1: Interval 1 & Optional Interval 2 Configuration */}
      <div className="grid grid-cols-1 divide-y divide-[#1E2736] border-b border-[#1E2736] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <IntervalEditor
          interval={setConfig.interval1}
          accentTextClass="text-[#38BDF8]"
          swimmerCount={interval1SwimmerCount}
          disabled={isLocked}
          onUpdate={(patch) => onUpdateInterval(1, patch)}
        />

        {setConfig.interval2Enabled ? (
          <IntervalEditor
            interval={setConfig.interval2}
            accentTextClass="text-[#FB923C]"
            swimmerCount={interval2SwimmerCount}
            disabled={isLocked}
            removable
            onUpdate={(patch) => onUpdateInterval(2, patch)}
            onRemove={() => onToggleInterval2(false)}
          />
        ) : (
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="font-lane-display text-lg font-bold tracking-wide text-[#94A3B8]">
                Interval 2 (Optional)
              </div>
              <p className="text-xs text-[#64748B]">
                Add a second distance, set count, and send-off pace to run two groups together.
              </p>
            </div>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => onToggleInterval2(true)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#171E29] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] whitespace-nowrap transition-colors hover:border-[#FB923C]/70 hover:text-[#FB923C] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Add Interval 2</span>
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Compact session metadata & deck utilities */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1E2736] px-4 py-2">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <label className="flex min-w-[140px] max-w-[195px] flex-1 items-center gap-1.5">
            <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              Block
            </span>
            <input
              type="text"
              value={setConfig.label}
              onChange={(e) => onUpdateSetConfig({ label: e.target.value })}
              placeholder="e.g. Main Set 1"
              aria-label="Workout block label"
              className="min-h-[34px] w-full rounded-lg border border-[#232D3D] bg-[#0B0F15] px-2.5 py-1 text-xs font-medium text-[#F8FAFC] placeholder:text-[#64748B] transition-colors focus:border-[#38BDF8] focus:outline-none sm:text-sm"
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              Stroke
            </span>
            <select
              value={setConfig.stroke}
              onChange={(e) =>
                onUpdateSetConfig({ stroke: e.target.value as StrokeType })
              }
              aria-label="Stroke type"
              className="min-h-[34px] rounded-lg border border-[#232D3D] bg-[#0B0F15] px-2.5 py-1 text-xs font-medium text-[#F8FAFC] transition-colors focus:border-[#38BDF8] focus:outline-none sm:text-sm"
            >
              {STROKE_OPTIONS.map((stroke) => (
                <option key={stroke} value={stroke}>
                  {stroke}
                </option>
              ))}
            </select>
          </label>

          {/* Wave Send-Off Delay Control */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              <Timer className="h-3.5 w-3.5 text-[#F5B700]" aria-hidden="true" />
              <span>Wave</span>
            </span>
            <div
              role="group"
              aria-label="Send-off delay between swimmers in each lane"
              className="flex items-center gap-0.5 rounded-lg border border-[#232D3D] bg-[#0B0F15] p-0.5"
            >
              {DELAY_PRESETS_SEC.map((sec) => {
                const active =
                  !customDelayOpen && setConfig.sendOffDelaySec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      setCustomDelayOpen(false);
                      onUpdateSetConfig({ sendOffDelaySec: sec });
                    }}
                    className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                      active
                        ? 'bg-[#1C2431] text-[#F5B700]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {sec === 0 ? '0s' : `${sec}s`}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={isLocked}
                onClick={() => setCustomDelayOpen(true)}
                className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                  customDelayOpen
                    ? 'bg-[#1C2431] text-[#F5B700]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Custom
              </button>
            </div>

            {customDelayOpen && (
              <label className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={120}
                  step={1}
                  disabled={isLocked}
                  value={setConfig.sendOffDelaySec}
                  onChange={(e) => handleCustomDelayChange(e.target.value)}
                  aria-label="Custom wave delay in seconds"
                  className="font-scoreboard min-h-[32px] w-14 rounded-lg border border-[#38BDF8]/60 bg-[#0B0F15] px-2 py-0.5 text-right text-xs font-semibold text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none disabled:opacity-50"
                />
                <span className="text-xs font-medium text-[#94A3B8]">s</span>
              </label>
            )}
          </div>

          {/* Mid-rep lap splits toggle */}
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              <Flag
                className={`h-3.5 w-3.5 ${
                  splitsEnabled ? 'text-[#38BDF8]' : 'text-[#64748B]'
                }`}
                aria-hidden="true"
              />
              <span>Lap Splits</span>
            </span>
            <div
              role="group"
              aria-label="Enable or disable mid-rep lap split button"
              className="flex items-center gap-0.5 rounded-lg border border-[#232D3D] bg-[#0B0F15] p-0.5"
            >
              <button
                type="button"
                onClick={() => onToggleSplits(false)}
                className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  !splitsEnabled
                    ? 'bg-[#1C2431] text-[#CBD5E1]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Off
              </button>
              <button
                type="button"
                onClick={() => onToggleSplits(true)}
                className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  splitsEnabled
                    ? 'bg-[#1C2431] text-[#38BDF8]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                On
              </button>
            </div>
          </div>

          {/* Audio Cues */}
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0">
              {audioCueMode === 'off' ? (
                <VolumeX className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
              )}
              <span>Beeps</span>
            </span>
            <div
              role="group"
              aria-label="Audio cue mode"
              className="flex items-center gap-0.5 rounded-lg border border-[#232D3D] bg-[#0B0F15] p-0.5"
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'delay-only', label: '3-2-1' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((opt) => {
                const active = audioCueMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAudioCueMode(opt.id)}
                    title={
                      opt.id === 'off'
                        ? 'Silent mode'
                        : opt.id === 'delay-only'
                          ? '3-2-1 countdown beeps and set send-off buzzers'
                          : 'Start horn plus 3-2-1 countdown and set send-off buzzers'
                    }
                    className={`min-h-[28px] rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? opt.id === 'off'
                          ? 'bg-[#1C2431] text-[#CBD5E1]'
                          : 'bg-[#1C2431] text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right utility cluster */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Swimmer cell zoom"
            className="flex items-center rounded-lg border border-[#232D3D] bg-[#0B0F15] p-0.5"
          >
            <button
              type="button"
              onClick={onZoomOut}
              disabled={!canZoomOut}
              aria-label="Zoom out swimmer cards"
              title="Zoom out"
              className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md text-[#CBD5E1] transition-colors hover:bg-[#171E29] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="font-scoreboard px-1.5 text-[11px] font-semibold text-[#94A3B8] whitespace-nowrap">
              {DECK_ZOOM_LABELS[deckZoom]}
            </span>
            <button
              type="button"
              onClick={onZoomIn}
              disabled={!canZoomIn}
              aria-label="Zoom in swimmer cards"
              title="Zoom in"
              className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md text-[#CBD5E1] transition-colors hover:bg-[#171E29] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <span className="text-xs font-medium text-[#94A3B8] whitespace-nowrap">
            {laneCount}/{MAX_LANES} lanes · {totalSwimmers} sw
          </span>

          <button
            type="button"
            onClick={onAddLane}
            disabled={laneCount >= MAX_LANES}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#2B374B] bg-[#171E29] px-3 py-1 text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shrink-0 transition-colors hover:border-[#38BDF8]/60 hover:text-[#38BDF8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Add Lane</span>
          </button>

          <button
            type="button"
            onClick={() => setShowShortcuts((prev) => !prev)}
            aria-expanded={showShortcuts}
            className={`hidden min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors md:inline-flex ${
              showShortcuts
                ? 'border-[#38BDF8]/50 bg-[#38BDF8]/10 text-[#38BDF8]'
                : 'border-[#232D3D] bg-[#0B0F15] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Keys</span>
          </button>
        </div>
      </div>

      {/* Row 3: Master Clock + Live Set Countdowns + Race Controls */}
      <div className="flex flex-col justify-between gap-3 px-4 py-3 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-5">
          {/* Master Clock */}
          <div>
            <div className="text-[11px] font-medium text-[#94A3B8]">
              Master Clock
              <span aria-hidden="true" className="mx-1.5 text-[#475569]">
                ·
              </span>
              <span
                className={
                  runningCount > 0
                    ? 'text-[#22C55E]'
                    : restingCount > 0 || waitingCount > 0 || finishedCount > 0
                      ? 'text-[#F5B700]'
                      : 'text-[#94A3B8]'
                }
              >
                {masterStateLabel}
              </span>
            </div>
            <div
              className={`font-scoreboard text-2xl font-bold leading-tight tracking-tight sm:text-3xl ${
                activeCount > 0
                  ? 'text-[#F8FAFC]'
                  : hasAnyDeckTime
                    ? 'text-[#F5B700]'
                    : 'text-[#64748B]'
              }`}
            >
              {formatTime(masterElapsedMs)}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="hidden h-10 w-px bg-[#1E2736] sm:block"
          />

          {/* Interval 1 Live Set Countdown */}
          <div className="min-w-[148px]">
            <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium">
              <span className="font-semibold text-[#38BDF8]">
                Int 1 · Set {int1Progress.currentSet}/{int1Progress.totalSets}
              </span>
              <span className="text-[#64748B]">
                {int1Progress.isComplete ? 'Done' : 'Countdown'}
              </span>
            </div>
            <div
              className={`font-scoreboard text-xl font-bold leading-tight sm:text-2xl ${
                int1Progress.isComplete
                  ? 'text-[#4ADE80]'
                  : activeCount > 0 && int1Progress.remainingMs <= 5000
                    ? 'text-[#F5B700]'
                    : activeCount > 0
                      ? 'text-[#F8FAFC]'
                      : 'text-[#94A3B8]'
              }`}
            >
              {formatCountdownClock(int1Progress.remainingMs)}
            </div>
            <svg
              viewBox="0 0 100 4"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-[#1C2431]"
            >
              <rect
                x="0"
                y="0"
                height="4"
                width={Math.round(int1Progress.progressRatio * 1000) / 10}
                className={
                  int1Progress.isComplete
                    ? 'fill-[#22C55E]'
                    : activeCount > 0 && int1Progress.remainingMs <= 5000
                      ? 'fill-[#F5B700]'
                      : 'fill-[#38BDF8]'
                }
              />
            </svg>
          </div>

          {/* Optional Interval 2 Live Set Countdown */}
          {setConfig.interval2Enabled && int2Progress && (
            <>
              <div
                aria-hidden="true"
                className="hidden h-10 w-px bg-[#1E2736] sm:block"
              />
              <div className="min-w-[148px]">
                <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium">
                  <span className="font-semibold text-[#FB923C]">
                    Int 2 · Set {int2Progress.currentSet}/{int2Progress.totalSets}
                  </span>
                  <span className="text-[#64748B]">
                    {int2Progress.isComplete ? 'Done' : 'Countdown'}
                  </span>
                </div>
                <div
                  className={`font-scoreboard text-xl font-bold leading-tight sm:text-2xl ${
                    int2Progress.isComplete
                      ? 'text-[#4ADE80]'
                      : activeCount > 0 && int2Progress.remainingMs <= 5000
                        ? 'text-[#F5B700]'
                        : activeCount > 0
                          ? 'text-[#F8FAFC]'
                          : 'text-[#94A3B8]'
                  }`}
                >
                  {formatCountdownClock(int2Progress.remainingMs)}
                </div>
                <svg
                  viewBox="0 0 100 4"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-[#1C2431]"
                >
                  <rect
                    x="0"
                    y="0"
                    height="4"
                    width={Math.round(int2Progress.progressRatio * 1000) / 10}
                    className={
                      int2Progress.isComplete
                        ? 'fill-[#22C55E]'
                        : activeCount > 0 && int2Progress.remainingMs <= 5000
                          ? 'fill-[#F5B700]'
                          : 'fill-[#FB923C]'
                    }
                  />
                </svg>
              </div>
            </>
          )}
        </div>

        {/* Master Action Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              setConfirmingReset(false);
              onStartAll();
            }}
            disabled={idleCount === 0}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#F5B700] px-5 py-2 text-sm font-bold text-[#090C10] whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] hover:bg-[#FFC929] disabled:cursor-not-allowed disabled:bg-[#232D3D] disabled:text-[#64748B] sm:flex-none"
          >
            <Play className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
            <span>
              {activeCount > 0 && idleCount > 0
                ? `Start Remaining (${idleCount})`
                : setConfig.sendOffDelaySec > 0
                  ? `Start Intervals (${setConfig.sendOffDelaySec}s Waves)`
                  : 'Start Intervals'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmingReset(false);
              onStopAll();
            }}
            disabled={activeCount === 0}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 px-4 py-2 text-sm font-semibold text-[#FCA5A5] whitespace-nowrap shrink-0 transition-colors hover:bg-[#EF4444]/25 disabled:cursor-not-allowed disabled:border-[#232D3D] disabled:bg-[#171E29] disabled:text-[#475569]"
          >
            <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
            <span>Stop All</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmingReset(false);
              onSaveSetAndNext();
            }}
            disabled={!hasAnyDeckTime}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors disabled:cursor-not-allowed disabled:border-[#232D3D] disabled:bg-[#171E29] disabled:text-[#475569] ${
              hasAnyDeckTime && activeCount === 0
                ? 'border-[#22C55E]/50 bg-[#22C55E]/15 text-[#86EFAC] hover:bg-[#22C55E]/25'
                : 'border-[#2B374B] bg-[#171E29] text-[#E2E8F0] hover:border-[#38BDF8]/50 hover:text-[#38BDF8]'
            }`}
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Save & Next</span>
          </button>

          {confirmingReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetClick}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#EF4444] px-3.5 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#DC2626]"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Confirm Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="inline-flex min-h-[42px] items-center rounded-lg border border-[#2B374B] bg-[#171E29] px-3 py-2 text-sm font-medium text-[#CBD5E1] whitespace-nowrap shrink-0 hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleResetClick}
              disabled={!hasAnyDeckTime && activeCount === 0}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#171E29] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] whitespace-nowrap shrink-0 transition-colors hover:border-[#475569] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional desktop keyboard shortcut reference */}
      {showShortcuts && (
        <div className="hidden border-t border-[#1E2736] bg-[#0B0F15] px-4 py-2 text-xs text-[#94A3B8] md:flex md:items-center md:gap-5">
          <span>
            <strong className="font-semibold text-[#F8FAFC]">Space</strong> Start all idle swimmers on their interval
          </span>
          <span aria-hidden="true" className="text-[#334155]">
            ·
          </span>
          <span>
            <strong className="font-semibold text-[#F8FAFC]">1–8</strong> Touch / finish current set for lead swimming athlete in Lane 1–8
          </span>
          {splitsEnabled && (
            <>
              <span aria-hidden="true" className="text-[#334155]">
                ·
              </span>
              <span>
                <strong className="font-semibold text-[#F8FAFC]">Shift + 1–8</strong> Record mid-rep lap split
              </span>
            </>
          )}
        </div>
      )}
    </section>
  );
}
