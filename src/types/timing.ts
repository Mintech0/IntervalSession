export type StrokeType =
  | 'Freestyle'
  | 'Backstroke'
  | 'Breaststroke'
  | 'Butterfly'
  | 'IM'
  | 'Kick'
  | 'Pull'
  | 'Choice';

export type IntervalId = 1 | 2;

export type SwimmerStatus =
  | 'idle'
  | 'waiting'
  | 'running'
  | 'resting'
  | 'finished';

export type ActiveTab = 'deck' | 'log' | 'report';

export type SplitDisplayMode = 'lap' | 'cumulative' | 'both';

export type AudioCueMode = 'off' | 'delay-only' | 'all';

export type DeckZoomLevel = 'xs' | 'sm' | 'md' | 'lg';

export const DECK_ZOOM_ORDER: DeckZoomLevel[] = ['xs', 'sm', 'md', 'lg'];

export const DECK_ZOOM_LABELS: Record<DeckZoomLevel, string> = {
  xs: '75%',
  sm: '100%',
  md: '120%',
  lg: '140%',
};

export interface IntervalConfig {
  id: IntervalId;
  /** Distance per set/rep in meters (e.g. 100) */
  distanceMeters: number;
  /** Number of sets/reps in this interval (e.g. 5) */
  setsCount: number;
  /** Send-off time per set in seconds (e.g. 70 = 1:10) */
  setDurationSec: number;
}

export interface LapSplit {
  index: number;
  cumulativeMs: number;
  lapMs: number;
}

export interface SplitRecord {
  /** 1-based set/rep index within the interval */
  index: number;
  /** Cumulative swim time across completed sets */
  cumulativeMs: number;
  /** Swim time for this set/rep in ms */
  lapMs: number;
  /** Rest time earned before next set send-off (ms) */
  restMs?: number;
  /** Target send-off duration for this set (ms) */
  intervalMs?: number;
  /** Optional mid-rep lap splits captured during this set */
  midSplits?: LapSplit[];
  /** True if set rolled over automatically when the interval countdown reached 0 */
  autoCompleted?: boolean;
  /** True if this was the final set or manual stop */
  isFinish?: boolean;
}

export interface MasterClockState {
  status: 'idle' | 'running' | 'stopped';
  startedAtPerf: number | null;
  startedAtEpoch: number | null;
  accumulatedMs: number;
}

export interface SwimmerTimer {
  id: string;
  position: number; // 1-based push-off order inside the lane (#1, #2, #3...)
  swimmerName: string;
  /** Which configured interval this swimmer is swimming (1 or optional 2) */
  intervalId: IntervalId;
  status: SwimmerStatus;
  /** 1-based set index currently swimming, waiting to start, or just finished before resting */
  currentSetIndex: number;
  /** High-resolution performance.now() timestamp when current running set started */
  startedAtPerf: number | null;
  /** Epoch ms wall-clock timestamp when current running set started (for refresh recovery) */
  startedAtEpoch: number | null;
  /** High-resolution performance.now() timestamp when current set's interval countdown ends (next send-off) */
  setEndPerf: number | null;
  /** Epoch ms wall-clock timestamp when current set's interval countdown ends */
  setEndEpoch: number | null;
  /** High-resolution performance.now() timestamp when waiting/resting swimmer auto-launches next set */
  scheduledStartPerf: number | null;
  /** Epoch ms wall-clock timestamp when waiting/resting swimmer auto-launches next set */
  scheduledStartEpoch: number | null;
  /** Total swim ms accumulated across completed sets (or current stopped time) */
  accumulatedMs: number;
  /** Recorded set/rep results for this interval workout */
  splits: SplitRecord[];
  /** Optional mid-rep lap splits taken during the currently active set */
  currentRepSplits: LapSplit[];
  /** Timestamp for subtle visual feedback flash on set touch or wave launch */
  lastFlashAt?: number;
}

export interface LaneColumn {
  id: string;
  laneNumber: number; // 1..8
  swimmers: SwimmerTimer[];
}

export interface SetConfig {
  label: string;
  stroke: StrokeType;
  /** Primary interval (always active), e.g., 5 x 100m @ 1:10 */
  interval1: IntervalConfig;
  /** Whether optional second interval is enabled */
  interval2Enabled: boolean;
  /** Optional second interval, e.g., 5 x 100m @ 1:25 */
  interval2: IntervalConfig;
  /** Seconds between swimmer #1, #2, #3... within each lane (0 = simultaneous) */
  sendOffDelaySec: number;
}

export interface SwimmerSnapshot {
  id: string;
  laneNumber: number;
  position: number;
  swimmerName: string;
  intervalId: IntervalId;
  intervalSummary: string;
  distanceMeters: number;
  targetSets: number;
  setDurationSec: number;
  totalMs: number;
  splits: SplitRecord[];
  avgLapMs: number | null;
  fastestSplitIndices: number[]; // 1-based split.index values
  slowestSplitIndices: number[]; // 1-based split.index values
  spreadMs: number | null; // slowest - fastest
}

export interface RecordedSet {
  id: string;
  recordedAt: string; // ISO string
  label: string;
  stroke: StrokeType;
  interval1: IntervalConfig;
  interval2: IntervalConfig | null;
  sendOffDelaySec: number;
  results: SwimmerSnapshot[];
  isLiveDraft?: boolean;
}

export const DEFAULT_LANES = 6;
export const MIN_LANES = 1;
export const MAX_LANES = 8;
export const MAX_SWIMMERS_PER_LANE = 8;

export const DELAY_PRESETS_SEC = [0, 5, 10] as const;

export const DISTANCE_OPTIONS_METERS = [
  25, 50, 75, 100, 150, 200, 300, 400, 500, 800, 1000,
] as const;

export const STROKE_OPTIONS: StrokeType[] = [
  'Freestyle',
  'Backstroke',
  'Breaststroke',
  'Butterfly',
  'IM',
  'Kick',
  'Pull',
  'Choice',
];
