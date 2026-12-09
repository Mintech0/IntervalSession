import {
  AudioCueMode,
  DEFAULT_LANES,
  DeckZoomLevel,
  IntervalConfig,
  IntervalId,
  LaneColumn,
  MAX_LANES,
  MasterClockState,
  RecordedSet,
  SetConfig,
  SplitRecord,
  SwimmerSnapshot,
  SwimmerTimer,
} from '../types/timing';

const STORAGE_KEY = 'intervalsession_active_v3';

export interface PersistedSession {
  lanes: LaneColumn[];
  setConfig: SetConfig;
  masterClock: MasterClockState;
  setCounter: number;
  recordedSets: RecordedSet[];
  audioCueMode?: AudioCueMode;
  deckZoom?: DeckZoomLevel;
  splitsEnabled?: boolean;
  savedAtEpoch: number;
}

export function createDefaultInterval(id: IntervalId): IntervalConfig {
  if (id === 1) {
    return {
      id: 1,
      distanceMeters: 100,
      setsCount: 5,
      setDurationSec: 70, // 1:10
    };
  }
  return {
    id: 2,
    distanceMeters: 100,
    setsCount: 5,
    setDurationSec: 85, // 1:25
  };
}

export function createDefaultMasterClock(): MasterClockState {
  return {
    status: 'idle',
    startedAtPerf: null,
    startedAtEpoch: null,
    accumulatedMs: 0,
  };
}

export function createSwimmer(
  laneNumber: number,
  position: number,
  swimmerName?: string,
  intervalId: IntervalId = 1
): SwimmerTimer {
  return {
    id: `sw-${Date.now()}-${laneNumber}-${position}-${Math.random().toString(36).slice(2, 6)}`,
    position,
    swimmerName: swimmerName ?? `L${laneNumber} Swimmer ${position}`,
    intervalId,
    status: 'idle',
    currentSetIndex: 1,
    startedAtPerf: null,
    startedAtEpoch: null,
    setEndPerf: null,
    setEndEpoch: null,
    scheduledStartPerf: null,
    scheduledStartEpoch: null,
    accumulatedMs: 0,
    splits: [],
    currentRepSplits: [],
  };
}

export function createLaneColumn(
  laneNumber: number,
  swimmersInit?: Array<{ name: string; intervalId?: IntervalId }>
): LaneColumn {
  const entries =
    swimmersInit && swimmersInit.length > 0
      ? swimmersInit
      : [{ name: `L${laneNumber} Swimmer 1`, intervalId: 1 as IntervalId }];

  return {
    id: `lane-${Date.now()}-${laneNumber}-${Math.random().toString(36).slice(2, 6)}`,
    laneNumber,
    swimmers: entries.map((entry, idx) =>
      createSwimmer(laneNumber, idx + 1, entry.name, entry.intervalId ?? 1)
    ),
  };
}

export function createDefaultLanes(count = DEFAULT_LANES): LaneColumn[] {
  return Array.from({ length: count }, (_, i) => createLaneColumn(i + 1));
}

export function createDefaultSetConfig(setNumber = 1): SetConfig {
  return {
    label: `Interval Block ${setNumber}`,
    stroke: 'Freestyle',
    interval1: createDefaultInterval(1),
    interval2Enabled: false,
    interval2: createDefaultInterval(2),
    sendOffDelaySec: 5,
  };
}

/**
 * Resolves the active IntervalConfig for a swimmer (falling back to Interval 1 if Interval 2 is off).
 */
export function getSwimmerInterval(
  swimmer: SwimmerTimer,
  setConfig: SetConfig
): IntervalConfig {
  if (swimmer.intervalId === 2 && setConfig.interval2Enabled) {
    return setConfig.interval2;
  }
  return setConfig.interval1;
}

/**
 * Formats seconds as MM:SS (e.g. 70 -> "1:10", 45 -> "0:45").
 */
export function formatSecondsClock(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats an interval configuration cleanly as e.g. "5 × 100m @ 1:10".
 */
export function formatIntervalSummary(interval: IntervalConfig): string {
  return `${interval.setsCount} × ${interval.distanceMeters}m @ ${formatSecondsClock(
    interval.setDurationSec
  )}`;
}

/**
 * Computes master clock elapsed milliseconds.
 */
export function getMasterClockElapsedMs(
  masterClock: MasterClockState,
  nowPerf: number
): number {
  if (masterClock.status === 'running' && masterClock.startedAtPerf !== null) {
    return Math.max(
      0,
      masterClock.accumulatedMs + (nowPerf - masterClock.startedAtPerf)
    );
  }
  return Math.max(0, masterClock.accumulatedMs);
}

/**
 * Computes master-level set countdown info for Interval 1 or Interval 2 based on master elapsed time.
 */
export function getMasterIntervalProgress(
  interval: IntervalConfig,
  masterElapsedMs: number,
  isMasterIdle: boolean
): {
  currentSet: number;
  totalSets: number;
  remainingMs: number;
  progressRatio: number;
  isComplete: boolean;
} {
  const setDurationMs = Math.max(1000, interval.setDurationSec * 1000);
  const totalSets = Math.max(1, interval.setsCount);
  const totalDurationMs = setDurationMs * totalSets;

  if (isMasterIdle && masterElapsedMs === 0) {
    return {
      currentSet: 1,
      totalSets,
      remainingMs: setDurationMs,
      progressRatio: 0,
      isComplete: false,
    };
  }

  if (masterElapsedMs >= totalDurationMs) {
    return {
      currentSet: totalSets,
      totalSets,
      remainingMs: 0,
      progressRatio: 1,
      isComplete: true,
    };
  }

  const currentSet = Math.min(
    totalSets,
    Math.floor(masterElapsedMs / setDurationMs) + 1
  );
  const elapsedInSet = masterElapsedMs - (currentSet - 1) * setDurationMs;
  const remainingMs = Math.max(0, setDurationMs - elapsedInSet);
  const progressRatio = Math.min(1, Math.max(0, elapsedInSet / setDurationMs));

  return {
    currentSet,
    totalSets,
    remainingMs,
    progressRatio,
    isComplete: false,
  };
}

/**
 * Computes elapsed milliseconds for the swimmer's CURRENT rep while running.
 */
export function getSwimmerCurrentRepMs(
  swimmer: SwimmerTimer,
  nowPerf: number
): number {
  if (swimmer.status === 'running' && swimmer.startedAtPerf !== null) {
    return Math.max(0, nowPerf - swimmer.startedAtPerf);
  }
  return 0;
}

/**
 * Computes total recorded swim milliseconds across completed sets plus any active running rep.
 */
export function getSwimmerTotalSwimMs(
  swimmer: SwimmerTimer,
  nowPerf: number
): number {
  const recorded = swimmer.splits.reduce((sum, s) => sum + s.lapMs, 0);
  if (swimmer.status === 'running' && swimmer.startedAtPerf !== null) {
    return recorded + Math.max(0, nowPerf - swimmer.startedAtPerf);
  }
  return Math.max(recorded, swimmer.accumulatedMs);
}

/**
 * Computes remaining countdown milliseconds for the swimmer's current phase:
 * - waiting: time until Set 1 push-off
 * - running: time remaining in current set's interval window
 * - resting: rest time remaining until next set push-off
 */
export function getSwimmerCountdownMs(
  swimmer: SwimmerTimer,
  nowPerf: number
): number {
  if (
    (swimmer.status === 'waiting' || swimmer.status === 'resting') &&
    swimmer.scheduledStartPerf !== null
  ) {
    return Math.max(0, swimmer.scheduledStartPerf - nowPerf);
  }
  if (swimmer.status === 'running' && swimmer.setEndPerf !== null) {
    return Math.max(0, swimmer.setEndPerf - nowPerf);
  }
  return 0;
}

/**
 * Formats milliseconds into classic scoreboard MM:SS.cc (or H:MM:SS.cc if >= 1 hour).
 */
export function formatTime(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalCentiseconds = Math.floor(safeMs / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const csStr = String(centiseconds).padStart(2, '0');
  const secStr = String(seconds).padStart(2, '0');
  const minStr = String(minutes).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${minStr}:${secStr}.${csStr}`;
  }
  return `${minStr}:${secStr}.${csStr}`;
}

/**
 * Formats compact split/rep times like 28.42 or 1:02.15 for dense tables and cells.
 */
export function formatCompactTime(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalCentiseconds = Math.floor(safeMs / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);

  const csStr = String(centiseconds).padStart(2, '0');
  if (totalMinutes > 0) {
    return `${totalMinutes}:${String(seconds).padStart(2, '0')}.${csStr}`;
  }
  return `${seconds}.${csStr}`;
}

/**
 * Formats remaining countdown cleanly as M:SS.t (e.g. 1:04.2) or SS.t (e.g. 9.4s).
 */
export function formatCountdownClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalTenths = Math.ceil(clamped / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);

  if (minutes > 0) {
    return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }
  return `${String(seconds).padStart(2, '0')}.${tenths}`;
}

/**
 * Formats short wave delay countdown cleanly as e.g. 4.8s or 10.0s.
 */
export function formatCountdown(ms: number): string {
  const tenths = Math.ceil(Math.max(0, ms) / 100) / 10;
  return `${tenths.toFixed(1)}s`;
}

export function formatClockTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Builds an immutable statistical snapshot for a swimmer cell, computing average rep,
 * fastest set(s), slowest set(s), and variance spread.
 */
export function buildSwimmerSnapshot(
  laneNumber: number,
  swimmer: SwimmerTimer,
  setConfig: SetConfig,
  nowPerf: number
): SwimmerSnapshot {
  const interval = getSwimmerInterval(swimmer, setConfig);
  const totalMs = getSwimmerTotalSwimMs(swimmer, nowPerf);

  let splits: SplitRecord[] = swimmer.splits.map((s) => ({
    ...s,
    midSplits: s.midSplits ? s.midSplits.map((m) => ({ ...m })) : undefined,
  }));

  if (swimmer.status === 'running' && swimmer.startedAtPerf !== null) {
    const liveRepMs = Math.max(0, nowPerf - swimmer.startedAtPerf);
    if (liveRepMs >= 100) {
      const prevCum =
        splits.length > 0 ? splits[splits.length - 1].cumulativeMs : 0;
      splits = [
        ...splits,
        {
          index: swimmer.currentSetIndex,
          cumulativeMs: prevCum + liveRepMs,
          lapMs: liveRepMs,
          intervalMs: interval.setDurationSec * 1000,
          midSplits:
            swimmer.currentRepSplits.length > 0
              ? swimmer.currentRepSplits.map((m) => ({ ...m }))
              : undefined,
          isFinish: true,
        },
      ];
    }
  }

  let avgLapMs: number | null = null;
  let fastestSplitIndices: number[] = [];
  let slowestSplitIndices: number[] = [];
  let spreadMs: number | null = null;

  if (splits.length > 0) {
    const sum = splits.reduce((acc, s) => acc + s.lapMs, 0);
    avgLapMs = sum / splits.length;
  }

  if (splits.length >= 2) {
    let minLap = Infinity;
    let maxLap = -Infinity;

    for (const s of splits) {
      if (s.lapMs < minLap) minLap = s.lapMs;
      if (s.lapMs > maxLap) maxLap = s.lapMs;
    }

    if (maxLap - minLap >= 10) {
      fastestSplitIndices = splits
        .filter((s) => Math.abs(s.lapMs - minLap) < 10)
        .map((s) => s.index);
      slowestSplitIndices = splits
        .filter((s) => Math.abs(s.lapMs - maxLap) < 10)
        .map((s) => s.index);
      spreadMs = maxLap - minLap;
    } else {
      spreadMs = 0;
    }
  }

  return {
    id: swimmer.id,
    laneNumber,
    position: swimmer.position,
    swimmerName:
      swimmer.swimmerName.trim() || `L${laneNumber} Swimmer ${swimmer.position}`,
    intervalId: interval.id,
    intervalSummary: formatIntervalSummary(interval),
    distanceMeters: interval.distanceMeters,
    targetSets: interval.setsCount,
    setDurationSec: interval.setDurationSec,
    totalMs,
    splits,
    avgLapMs,
    fastestSplitIndices,
    slowestSplitIndices,
    spreadMs,
  };
}

export function buildRecordedSetFromDeck(
  lanes: LaneColumn[],
  setConfig: SetConfig,
  nowPerf: number,
  isLiveDraft = false
): RecordedSet | null {
  const activeResults: SwimmerSnapshot[] = [];

  for (const lane of lanes) {
    for (const swimmer of lane.swimmers) {
      const snap = buildSwimmerSnapshot(
        lane.laneNumber,
        swimmer,
        setConfig,
        nowPerf
      );
      if (snap.splits.length > 0 || snap.totalMs > 0) {
        activeResults.push(snap);
      }
    }
  }

  if (activeResults.length === 0) return null;

  return {
    id: isLiveDraft
      ? 'live-deck-draft'
      : `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    recordedAt: new Date().toISOString(),
    label:
      setConfig.label.trim() ||
      formatIntervalSummary(setConfig.interval1),
    stroke: setConfig.stroke,
    interval1: { ...setConfig.interval1 },
    interval2: setConfig.interval2Enabled ? { ...setConfig.interval2 } : null,
    sendOffDelaySec: setConfig.sendOffDelaySec,
    results: activeResults,
    isLiveDraft,
  };
}

function csvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadReportCsv(sets: RecordedSet[]): boolean {
  if (sets.length === 0) return false;

  const maxSplits = sets.reduce((max, set) => {
    for (const r of set.results) {
      if (r.splits.length > max) max = r.splits.length;
    }
    return max;
  }, 0);

  const headers = [
    'Workout Label',
    'Recorded Time',
    'Stroke',
    'Wave Delay (s)',
    'Lane',
    'Order',
    'Swimmer',
    'Interval',
    'Distance (m)',
    'Target Sets',
    'Send-Off',
    'Sets Completed',
    'Total Swim Time',
    'Avg Rep',
    'Fastest Rep',
    'Slowest Rep',
    'Drop-Off Spread',
    ...Array.from({ length: maxSplits }, (_, i) => `Set ${i + 1} (Swim)`),
    ...Array.from({ length: maxSplits }, (_, i) => `Set ${i + 1} (Rest)`),
  ];

  const rows: string[] = [headers.map(csvCell).join(',')];

  for (const set of sets) {
    const timeLabel = set.isLiveDraft
      ? 'Active Deck'
      : formatClockTimestamp(set.recordedAt);

    for (const r of set.results) {
      const fastestLap =
        r.fastestSplitIndices.length > 0
          ? r.splits.find((s) => s.index === r.fastestSplitIndices[0])?.lapMs ??
            null
          : null;
      const slowestLap =
        r.slowestSplitIndices.length > 0
          ? r.splits.find((s) => s.index === r.slowestSplitIndices[0])?.lapMs ??
            null
          : null;

      const swimCells = Array.from({ length: maxSplits }, (_, i) => {
        const s = r.splits[i];
        return s ? formatCompactTime(s.lapMs) : '';
      });

      const restCells = Array.from({ length: maxSplits }, (_, i) => {
        const s = r.splits[i];
        return s && typeof s.restMs === 'number'
          ? formatCompactTime(s.restMs)
          : '';
      });

      const row = [
        set.label,
        timeLabel,
        set.stroke,
        set.sendOffDelaySec ?? 0,
        `Lane ${r.laneNumber}`,
        `#${r.position}`,
        r.swimmerName,
        `Int ${r.intervalId} (${r.intervalSummary})`,
        r.distanceMeters,
        r.targetSets,
        formatSecondsClock(r.setDurationSec),
        r.splits.length,
        formatTime(r.totalMs),
        r.avgLapMs !== null ? formatCompactTime(r.avgLapMs) : '',
        fastestLap !== null ? formatCompactTime(fastestLap) : '',
        slowestLap !== null ? formatCompactTime(slowestLap) : '',
        r.spreadMs !== null ? `+${formatCompactTime(r.spreadMs)}` : '',
        ...swimCells,
        ...restCells,
      ];

      rows.push(row.map(csvCell).join(','));
    }
  }

  const csvContent = '\uFEFF' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const datePart = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `intervalsession-report-${datePart}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

export function saveSessionDraft(draft: PersistedSession): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function loadSessionDraft(): PersistedSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed || !Array.isArray(parsed.lanes) || parsed.lanes.length === 0) {
      return null;
    }

    const nowPerf = performance.now();
    const nowEpoch = Date.now();

    const defaultConfig = createDefaultSetConfig(1);
    const recoveredConfig: SetConfig = {
      ...defaultConfig,
      ...(parsed.setConfig ?? {}),
      interval1: {
        ...defaultConfig.interval1,
        ...(parsed.setConfig?.interval1 ?? {}),
        id: 1,
      },
      interval2Enabled: Boolean(parsed.setConfig?.interval2Enabled),
      interval2: {
        ...defaultConfig.interval2,
        ...(parsed.setConfig?.interval2 ?? {}),
        id: 2,
      },
      sendOffDelaySec:
        typeof parsed.setConfig?.sendOffDelaySec === 'number'
          ? parsed.setConfig.sendOffDelaySec
          : 5,
    };

    const rawMaster = parsed.masterClock ?? createDefaultMasterClock();
    const recoveredMaster: MasterClockState =
      rawMaster.status === 'running' &&
      typeof rawMaster.startedAtEpoch === 'number'
        ? {
            status: 'running',
            startedAtPerf: nowPerf - Math.max(0, nowEpoch - rawMaster.startedAtEpoch),
            startedAtEpoch: rawMaster.startedAtEpoch,
            accumulatedMs: rawMaster.accumulatedMs ?? 0,
          }
        : {
            status: rawMaster.status === 'stopped' ? 'stopped' : 'idle',
            startedAtPerf: null,
            startedAtEpoch: null,
            accumulatedMs: rawMaster.accumulatedMs ?? 0,
          };

    const recoveredLanes: LaneColumn[] = parsed.lanes
      .slice(0, MAX_LANES)
      .map((lane, laneIdx) => {
        const laneNum = laneIdx + 1;
        const rawSwimmers = Array.isArray(lane.swimmers) ? lane.swimmers : [];
        const recoveredSwimmers: SwimmerTimer[] =
          rawSwimmers.length > 0
            ? rawSwimmers.map((sw, posIdx) => {
                const pos = posIdx + 1;
                const intervalId: IntervalId =
                  sw.intervalId === 2 && recoveredConfig.interval2Enabled
                    ? 2
                    : 1;
                const interval =
                  intervalId === 2
                    ? recoveredConfig.interval2
                    : recoveredConfig.interval1;
                const setDurMs = Math.max(1000, interval.setDurationSec * 1000);

                if (
                  sw.status === 'running' &&
                  typeof sw.startedAtEpoch === 'number'
                ) {
                  const elapsedSinceStart = Math.max(
                    0,
                    nowEpoch - sw.startedAtEpoch
                  );
                  const setEndEpoch =
                    typeof sw.setEndEpoch === 'number'
                      ? sw.setEndEpoch
                      : sw.startedAtEpoch + setDurMs;
                  return {
                    ...sw,
                    position: pos,
                    intervalId,
                    currentSetIndex: sw.currentSetIndex || 1,
                    startedAtPerf: nowPerf - elapsedSinceStart,
                    setEndPerf: nowPerf + (setEndEpoch - nowEpoch),
                    setEndEpoch,
                    scheduledStartPerf: null,
                    scheduledStartEpoch: null,
                    currentRepSplits: Array.isArray(sw.currentRepSplits)
                      ? sw.currentRepSplits
                      : [],
                  };
                }

                if (
                  (sw.status === 'waiting' || sw.status === 'resting') &&
                  typeof sw.scheduledStartEpoch === 'number'
                ) {
                  const deltaMs = sw.scheduledStartEpoch - nowEpoch;
                  return {
                    ...sw,
                    position: pos,
                    intervalId,
                    currentSetIndex: sw.currentSetIndex || 1,
                    startedAtPerf: null,
                    startedAtEpoch: null,
                    setEndPerf: null,
                    setEndEpoch: null,
                    scheduledStartPerf: nowPerf + deltaMs,
                    currentRepSplits: [],
                  };
                }

                return {
                  ...sw,
                  position: pos,
                  intervalId,
                  currentSetIndex: sw.currentSetIndex || 1,
                  startedAtPerf: null,
                  startedAtEpoch: null,
                  setEndPerf: null,
                  setEndEpoch: null,
                  scheduledStartPerf: null,
                  scheduledStartEpoch: null,
                  currentRepSplits: [],
                };
              })
            : [createSwimmer(laneNum, 1)];

        return {
          ...lane,
          laneNumber: laneNum,
          swimmers: recoveredSwimmers,
        };
      });

    return {
      lanes: recoveredLanes,
      setConfig: recoveredConfig,
      masterClock: recoveredMaster,
      setCounter: typeof parsed.setCounter === 'number' ? parsed.setCounter : 1,
      recordedSets: Array.isArray(parsed.recordedSets)
        ? parsed.recordedSets
        : [],
      audioCueMode: parsed.audioCueMode,
      deckZoom: parsed.deckZoom,
      splitsEnabled: parsed.splitsEnabled,
      savedAtEpoch: parsed.savedAtEpoch ?? nowEpoch,
    };
  } catch {
    return null;
  }
}

export function clearSessionDraft(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
