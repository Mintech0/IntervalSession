import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LaneColumnCard } from './components/LaneColumnCard';
import { MasterControlBar } from './components/MasterControlBar';
import { SessionLogView } from './components/SessionLogView';
import { TopBar } from './components/TopBar';
import { TrainingReportView } from './components/TrainingReportView';
import {
  ActiveTab,
  AudioCueMode,
  DECK_ZOOM_ORDER,
  DEFAULT_LANES,
  DeckZoomLevel,
  IntervalConfig,
  IntervalId,
  LaneColumn,
  MAX_LANES,
  MAX_SWIMMERS_PER_LANE,
  MIN_LANES,
  MasterClockState,
  RecordedSet,
  SetConfig,
  SplitRecord,
  SwimmerTimer,
} from './types/timing';
import {
  playAudioReadyChirp,
  playCountdownBeep,
  playFinishChime,
  playStartBuzzer,
  playWaveGoBuzzer,
  unlockAudio,
} from './utils/audio';
import {
  buildRecordedSetFromDeck,
  clearSessionDraft,
  createDefaultLanes,
  createDefaultMasterClock,
  createDefaultSetConfig,
  createLaneColumn,
  createSwimmer,
  downloadReportCsv,
  getMasterClockElapsedMs,
  getSwimmerInterval,
  getSwimmerTotalSwimMs,
  loadSessionDraft,
  saveSessionDraft,
} from './utils/timing';

const GRID_AUTO_COLS_BY_ZOOM: Record<DeckZoomLevel, string> = {
  xs: 'auto-cols-[minmax(198px,1fr)]',
  sm: 'auto-cols-[minmax(224px,1fr)]',
  md: 'auto-cols-[minmax(258px,1fr)]',
  lg: 'auto-cols-[minmax(296px,1fr)]',
};

function stopSingleSwimmerAt(
  swimmer: SwimmerTimer,
  setConfig: SetConfig,
  nowPerf: number
): SwimmerTimer {
  if (swimmer.status === 'waiting') {
    return {
      ...swimmer,
      status: 'idle',
      currentSetIndex: 1,
      startedAtPerf: null,
      startedAtEpoch: null,
      setEndPerf: null,
      setEndEpoch: null,
      scheduledStartPerf: null,
      scheduledStartEpoch: null,
      currentRepSplits: [],
    };
  }

  if (swimmer.status === 'resting') {
    return {
      ...swimmer,
      status: 'finished',
      startedAtPerf: null,
      startedAtEpoch: null,
      setEndPerf: null,
      setEndEpoch: null,
      scheduledStartPerf: null,
      scheduledStartEpoch: null,
      currentRepSplits: [],
    };
  }

  if (swimmer.status !== 'running') return swimmer;

  const interval = getSwimmerInterval(swimmer, setConfig);
  const repMs =
    swimmer.startedAtPerf !== null
      ? Math.max(0, nowPerf - swimmer.startedAtPerf)
      : 0;
  const prevCum =
    swimmer.splits.length > 0
      ? swimmer.splits[swimmer.splits.length - 1].cumulativeMs
      : 0;

  let nextSplits = swimmer.splits;
  let nextAccumulated = prevCum;

  if (repMs >= 100 || swimmer.splits.length === 0) {
    const restMs =
      swimmer.setEndPerf !== null
        ? Math.max(0, swimmer.setEndPerf - nowPerf)
        : 0;
    const closingSplit: SplitRecord = {
      index: swimmer.currentSetIndex,
      cumulativeMs: prevCum + repMs,
      lapMs: repMs,
      restMs,
      intervalMs: interval.setDurationSec * 1000,
      midSplits:
        swimmer.currentRepSplits.length > 0
          ? [...swimmer.currentRepSplits]
          : undefined,
      isFinish: true,
    };
    nextSplits = [...swimmer.splits, closingSplit];
    nextAccumulated = prevCum + repMs;
  }

  return {
    ...swimmer,
    status: 'finished',
    startedAtPerf: null,
    startedAtEpoch: null,
    setEndPerf: null,
    setEndEpoch: null,
    scheduledStartPerf: null,
    scheduledStartEpoch: null,
    accumulatedMs: nextAccumulated,
    splits: nextSplits,
    currentRepSplits: [],
  };
}

/**
 * Advances a single swimmer through any due wave/rest/set countdown boundaries at framePerf.
 */
function advanceSwimmerAtFrame(
  swimmer: SwimmerTimer,
  setConfig: SetConfig,
  framePerf: number,
  frameEpoch: number
): {
  next: SwimmerTimer;
  changed: boolean;
  triggeredGo: boolean;
  triggeredFinish: boolean;
} {
  const interval = getSwimmerInterval(swimmer, setConfig);
  const setDurMs = Math.max(1000, interval.setDurationSec * 1000);

  let current = swimmer;
  let changed = false;
  let triggeredGo = false;
  let triggeredFinish = false;

  // Guard loop to safely handle tab-sleep catchup across multiple sets
  let iterations = 0;
  while (iterations < 60) {
    iterations += 1;

    if (
      current.status === 'waiting' &&
      current.scheduledStartPerf !== null &&
      framePerf >= current.scheduledStartPerf
    ) {
      const startPerf = current.scheduledStartPerf;
      const startEpoch =
        current.scheduledStartEpoch ?? frameEpoch - (framePerf - startPerf);
      current = {
        ...current,
        status: 'running',
        currentSetIndex: 1,
        startedAtPerf: startPerf,
        startedAtEpoch: startEpoch,
        setEndPerf: startPerf + setDurMs,
        setEndEpoch: startEpoch + setDurMs,
        scheduledStartPerf: null,
        scheduledStartEpoch: null,
        currentRepSplits: [],
        lastFlashAt: framePerf,
      };
      changed = true;
      triggeredGo = true;
      continue;
    }

    if (
      current.status === 'resting' &&
      current.scheduledStartPerf !== null &&
      framePerf >= current.scheduledStartPerf
    ) {
      const nextSetIdx = current.currentSetIndex + 1;
      if (nextSetIdx > interval.setsCount) {
        current = {
          ...current,
          status: 'finished',
          startedAtPerf: null,
          startedAtEpoch: null,
          setEndPerf: null,
          setEndEpoch: null,
          scheduledStartPerf: null,
          scheduledStartEpoch: null,
          currentRepSplits: [],
        };
        changed = true;
        triggeredFinish = true;
        break;
      }

      const startPerf = current.scheduledStartPerf;
      const startEpoch =
        current.scheduledStartEpoch ?? frameEpoch - (framePerf - startPerf);
      current = {
        ...current,
        status: 'running',
        currentSetIndex: nextSetIdx,
        startedAtPerf: startPerf,
        startedAtEpoch: startEpoch,
        setEndPerf: startPerf + setDurMs,
        setEndEpoch: startEpoch + setDurMs,
        scheduledStartPerf: null,
        scheduledStartEpoch: null,
        currentRepSplits: [],
        lastFlashAt: framePerf,
      };
      changed = true;
      triggeredGo = true;
      continue;
    }

    if (
      current.status === 'running' &&
      current.setEndPerf !== null &&
      framePerf >= current.setEndPerf
    ) {
      const endPerf = current.setEndPerf;
      const endEpoch =
        current.setEndEpoch ?? frameEpoch - (framePerf - endPerf);
      const prevCum =
        current.splits.length > 0
          ? current.splits[current.splits.length - 1].cumulativeMs
          : 0;
      const repMs =
        current.startedAtPerf !== null
          ? Math.max(0, endPerf - current.startedAtPerf)
          : setDurMs;

      const isFinalSet = current.currentSetIndex >= interval.setsCount;
      const autoSplit: SplitRecord = {
        index: current.currentSetIndex,
        cumulativeMs: prevCum + repMs,
        lapMs: repMs,
        restMs: 0,
        intervalMs: setDurMs,
        midSplits:
          current.currentRepSplits.length > 0
            ? [...current.currentRepSplits]
            : undefined,
        autoCompleted: true,
        isFinish: isFinalSet,
      };
      const nextSplits = [...current.splits, autoSplit];

      if (isFinalSet) {
        current = {
          ...current,
          status: 'finished',
          startedAtPerf: null,
          startedAtEpoch: null,
          setEndPerf: null,
          setEndEpoch: null,
          scheduledStartPerf: null,
          scheduledStartEpoch: null,
          accumulatedMs: prevCum + repMs,
          splits: nextSplits,
          currentRepSplits: [],
          lastFlashAt: framePerf,
        };
        changed = true;
        triggeredFinish = true;
        break;
      }

      current = {
        ...current,
        status: 'running',
        currentSetIndex: current.currentSetIndex + 1,
        startedAtPerf: endPerf,
        startedAtEpoch: endEpoch,
        setEndPerf: endPerf + setDurMs,
        setEndEpoch: endEpoch + setDurMs,
        scheduledStartPerf: null,
        scheduledStartEpoch: null,
        accumulatedMs: prevCum + repMs,
        splits: nextSplits,
        currentRepSplits: [],
        lastFlashAt: framePerf,
      };
      changed = true;
      triggeredGo = true;
      continue;
    }

    break;
  }

  return { next: current, changed, triggeredGo, triggeredFinish };
}

export default function App() {
  const initialDraft = useMemo(() => loadSessionDraft(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('deck');
  const [lanes, setLanes] = useState<LaneColumn[]>(
    () => initialDraft?.lanes ?? createDefaultLanes(DEFAULT_LANES)
  );
  const [setConfig, setSetConfig] = useState<SetConfig>(
    () => initialDraft?.setConfig ?? createDefaultSetConfig(1)
  );
  const [masterClock, setMasterClock] = useState<MasterClockState>(
    () => initialDraft?.masterClock ?? createDefaultMasterClock()
  );
  const [setCounter, setSetCounter] = useState<number>(
    () => initialDraft?.setCounter ?? 1
  );
  const [recordedSets, setRecordedSets] = useState<RecordedSet[]>(
    () => initialDraft?.recordedSets ?? []
  );
  const [audioCueMode, setAudioCueMode] = useState<AudioCueMode>(
    () => initialDraft?.audioCueMode ?? 'all'
  );
  const [deckZoom, setDeckZoom] = useState<DeckZoomLevel>(
    () => initialDraft?.deckZoom ?? 'sm'
  );
  const [splitsEnabled, setSplitsEnabled] = useState<boolean>(
    () => initialDraft?.splitsEnabled ?? false
  );
  const [reportInitialSetId, setReportInitialSetId] = useState<string | null>(
    null
  );
  const [nowPerf, setNowPerf] = useState<number>(() => performance.now());
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const lanesRef = useRef(lanes);
  lanesRef.current = lanes;
  const setConfigRef = useRef(setConfig);
  setConfigRef.current = setConfig;
  const audioCueModeRef = useRef(audioCueMode);
  audioCueModeRef.current = audioCueMode;
  const announcedCountdownKeysRef = useRef<Set<string>>(new Set());

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const counts = useMemo(() => {
    let totalSwimmers = 0;
    let interval1SwimmerCount = 0;
    let interval2SwimmerCount = 0;
    let runningCount = 0;
    let waitingCount = 0;
    let restingCount = 0;
    let idleCount = 0;
    let finishedCount = 0;

    for (const lane of lanes) {
      for (const sw of lane.swimmers) {
        totalSwimmers += 1;
        if (sw.intervalId === 2 && setConfig.interval2Enabled) {
          interval2SwimmerCount += 1;
        } else {
          interval1SwimmerCount += 1;
        }

        if (sw.status === 'running') runningCount += 1;
        else if (sw.status === 'waiting') waitingCount += 1;
        else if (sw.status === 'resting') restingCount += 1;
        else if (sw.status === 'idle') idleCount += 1;
        else if (sw.status === 'finished') finishedCount += 1;
      }
    }

    return {
      totalSwimmers,
      interval1SwimmerCount,
      interval2SwimmerCount,
      runningCount,
      waitingCount,
      restingCount,
      idleCount,
      finishedCount,
    };
  }, [lanes, setConfig.interval2Enabled]);

  const {
    totalSwimmers,
    interval1SwimmerCount,
    interval2SwimmerCount,
    runningCount,
    waitingCount,
    restingCount,
    idleCount,
    finishedCount,
  } = counts;

  const hasActiveSwimmers =
    runningCount > 0 || waitingCount > 0 || restingCount > 0;
  const hasClockActivity =
    hasActiveSwimmers || masterClock.status === 'running';

  // Auto-stop master clock cleanly when the last active swimmer completes their final set
  useEffect(() => {
    if (masterClock.status === 'running' && !hasActiveSwimmers) {
      const stopPerf = performance.now();
      setMasterClock((prev) => {
        if (prev.status !== 'running') return prev;
        return {
          status: 'stopped',
          startedAtPerf: null,
          startedAtEpoch: null,
          accumulatedMs: getMasterClockElapsedMs(prev, stopPerf),
        };
      });
    }
  }, [masterClock.status, hasActiveSwimmers]);

  // High-precision 60fps loop active while any swimmer is running, waiting, or resting.
  // Drives live countdowns, deduplicated 3-2-1 audio pips before EVERY set, and zero-drift set launches.
  useEffect(() => {
    if (!hasClockActivity) return;

    let rafId = 0;
    const tick = () => {
      const framePerf = performance.now();
      const frameEpoch = Date.now();
      setNowPerf(framePerf);

      const currentLanes = lanesRef.current;
      const currentConfig = setConfigRef.current;
      const currentAudioMode = audioCueModeRef.current;

      let needsLaneUpdate = false;
      let beepSecondToPlay: number | null = null;

      for (const lane of currentLanes) {
        for (const sw of lane.swimmers) {
          let targetPerf: number | null = null;
          if (
            (sw.status === 'waiting' || sw.status === 'resting') &&
            sw.scheduledStartPerf !== null
          ) {
            targetPerf = sw.scheduledStartPerf;
          } else if (sw.status === 'running' && sw.setEndPerf !== null) {
            targetPerf = sw.setEndPerf;
          }

          if (targetPerf !== null) {
            const remainingMs = targetPerf - framePerf;
            if (remainingMs <= 0) {
              needsLaneUpdate = true;
            } else if (remainingMs <= 3000) {
              const secLeft = Math.ceil(remainingMs / 1000);
              if (secLeft >= 1 && secLeft <= 3) {
                const bucket = Math.round(targetPerf / 50);
                const key = `${bucket}-${secLeft}`;
                if (!announcedCountdownKeysRef.current.has(key)) {
                  announcedCountdownKeysRef.current.add(key);
                  beepSecondToPlay = secLeft;
                }
              }
            }
          }
        }
      }

      if (beepSecondToPlay !== null && currentAudioMode !== 'off') {
        playCountdownBeep(beepSecondToPlay);
      }

      if (needsLaneUpdate) {
        let playGo = false;
        let playFinish = false;

        setLanes((prev) =>
          prev.map((lane) => {
            let laneChanged = false;
            const nextSwimmers = lane.swimmers.map((sw) => {
              const res = advanceSwimmerAtFrame(
                sw,
                currentConfig,
                framePerf,
                frameEpoch
              );
              if (res.changed) laneChanged = true;
              if (res.triggeredGo) playGo = true;
              if (res.triggeredFinish) playFinish = true;
              return res.next;
            });
            return laneChanged ? { ...lane, swimmers: nextSwimmers } : lane;
          })
        );

        if (currentAudioMode !== 'off') {
          if (playGo) playWaveGoBuzzer();
          else if (playFinish) playFinishChime();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasClockActivity]);

  // Persist active session draft and UI preferences to localStorage
  useEffect(() => {
    saveSessionDraft({
      lanes,
      setConfig,
      masterClock,
      setCounter,
      recordedSets,
      audioCueMode,
      deckZoom,
      splitsEnabled,
      savedAtEpoch: Date.now(),
    });
  }, [
    lanes,
    setConfig,
    masterClock,
    setCounter,
    recordedSets,
    audioCueMode,
    deckZoom,
    splitsEnabled,
  ]);

  const masterElapsedMs = useMemo(
    () => getMasterClockElapsedMs(masterClock, nowPerf),
    [masterClock, nowPerf]
  );

  const hasAnyDeckTime = useMemo(() => {
    if (masterElapsedMs > 0) return true;
    for (const lane of lanes) {
      for (const sw of lane.swimmers) {
        if (sw.splits.length > 0 || getSwimmerTotalSwimMs(sw, nowPerf) > 0) {
          return true;
        }
      }
    }
    return false;
  }, [lanes, masterElapsedMs, nowPerf]);

  const liveDeckSet = useMemo(() => {
    if (!hasAnyDeckTime) return null;
    return buildRecordedSetFromDeck(lanes, setConfig, nowPerf, true);
  }, [hasAnyDeckTime, lanes, setConfig, nowPerf]);

  // Audio cue mode & zoom controls
  const handleChangeAudioCueMode = useCallback((mode: AudioCueMode) => {
    setAudioCueMode(mode);
    if (mode !== 'off') {
      unlockAudio();
      playAudioReadyChirp();
    }
  }, []);

  const handleZoomIn = useCallback(() => {
    setDeckZoom((prev) => {
      const idx = DECK_ZOOM_ORDER.indexOf(prev);
      return idx < DECK_ZOOM_ORDER.length - 1 ? DECK_ZOOM_ORDER[idx + 1] : prev;
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setDeckZoom((prev) => {
      const idx = DECK_ZOOM_ORDER.indexOf(prev);
      return idx > 0 ? DECK_ZOOM_ORDER[idx - 1] : prev;
    });
  }, []);

  // Interval & Set Config handlers
  const handleUpdateSetConfig = useCallback((patch: Partial<SetConfig>) => {
    setSetConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateInterval = useCallback(
    (id: IntervalId, patch: Partial<IntervalConfig>) => {
      setSetConfig((prev) => {
        if (id === 1) {
          return { ...prev, interval1: { ...prev.interval1, ...patch, id: 1 } };
        }
        return { ...prev, interval2: { ...prev.interval2, ...patch, id: 2 } };
      });
    },
    []
  );

  const handleToggleInterval2 = useCallback((enabled: boolean) => {
    setSetConfig((prev) => ({ ...prev, interval2Enabled: enabled }));
    if (!enabled) {
      setLanes((prev) =>
        prev.map((lane) => ({
          ...lane,
          swimmers: lane.swimmers.map((sw) =>
            sw.intervalId === 2 ? { ...sw, intervalId: 1 } : sw
          ),
        }))
      );
    }
  }, []);

  const handleChangeSwimmerInterval = useCallback(
    (laneId: string, swimmerId: string, intervalId: IntervalId) => {
      setLanes((prev) =>
        prev.map((lane) => {
          if (lane.id !== laneId) return lane;
          return {
            ...lane,
            swimmers: lane.swimmers.map((sw) =>
              sw.id === swimmerId ? { ...sw, intervalId } : sw
            ),
          };
        })
      );
    },
    []
  );

  const handleSetLaneInterval = useCallback(
    (laneId: string, intervalId: IntervalId) => {
      setLanes((prev) =>
        prev.map((lane) => {
          if (lane.id !== laneId) return lane;
          return {
            ...lane,
            swimmers: lane.swimmers.map((sw) =>
              sw.status === 'idle' || sw.status === 'finished'
                ? { ...sw, intervalId }
                : sw
            ),
          };
        })
      );
    },
    []
  );

  const ensureMasterClockRunning = useCallback(
    (basePerf: number, baseEpoch: number) => {
      setMasterClock((prev) => {
        if (prev.status === 'running') return prev;
        return {
          status: 'running',
          startedAtPerf: basePerf,
          startedAtEpoch: baseEpoch,
          accumulatedMs: prev.accumulatedMs,
        };
      });
    },
    []
  );

  const handleStartAll = useCallback(() => {
    const basePerf = performance.now();
    const baseEpoch = Date.now();
    const currentConfig = setConfigRef.current;
    const delayMsPerWave = Math.max(0, currentConfig.sendOffDelaySec) * 1000;
    setNowPerf(basePerf);

    if (audioCueModeRef.current !== 'off') {
      unlockAudio();
    }

    let anyImmediateStart = false;
    for (const lane of lanesRef.current) {
      for (const sw of lane.swimmers) {
        if (sw.status === 'idle' && (sw.position - 1) * delayMsPerWave === 0) {
          anyImmediateStart = true;
          break;
        }
      }
      if (anyImmediateStart) break;
    }

    if (anyImmediateStart && audioCueModeRef.current === 'all') {
      playStartBuzzer();
    }

    ensureMasterClockRunning(basePerf, baseEpoch);

    setLanes((prev) =>
      prev.map((lane) => ({
        ...lane,
        swimmers: lane.swimmers.map((sw) => {
          if (sw.status !== 'idle') return sw;

          const interval = getSwimmerInterval(sw, currentConfig);
          const setDurMs = Math.max(1000, interval.setDurationSec * 1000);
          const delayMs = (sw.position - 1) * delayMsPerWave;

          if (delayMs === 0) {
            return {
              ...sw,
              status: 'running',
              currentSetIndex: 1,
              startedAtPerf: basePerf,
              startedAtEpoch: baseEpoch,
              setEndPerf: basePerf + setDurMs,
              setEndEpoch: baseEpoch + setDurMs,
              scheduledStartPerf: null,
              scheduledStartEpoch: null,
              currentRepSplits: [],
              lastFlashAt: basePerf,
            };
          }

          return {
            ...sw,
            status: 'waiting',
            currentSetIndex: 1,
            startedAtPerf: null,
            startedAtEpoch: null,
            setEndPerf: null,
            setEndEpoch: null,
            scheduledStartPerf: basePerf + delayMs,
            scheduledStartEpoch: baseEpoch + delayMs,
            currentRepSplits: [],
          };
        }),
      }))
    );
  }, [ensureMasterClockRunning]);

  const handleStopAll = useCallback(() => {
    const stopPerf = performance.now();
    const currentConfig = setConfigRef.current;
    setNowPerf(stopPerf);
    announcedCountdownKeysRef.current.clear();

    setMasterClock((prev) => ({
      status: 'stopped',
      startedAtPerf: null,
      startedAtEpoch: null,
      accumulatedMs: getMasterClockElapsedMs(prev, stopPerf),
    }));

    setLanes((prev) =>
      prev.map((lane) => ({
        ...lane,
        swimmers: lane.swimmers.map((sw) =>
          stopSingleSwimmerAt(sw, currentConfig, stopPerf)
        ),
      }))
    );
  }, []);

  const handleStartSwimmer = useCallback(
    (laneId: string, swimmerId: string) => {
      const startPerf = performance.now();
      const startEpoch = Date.now();
      const currentConfig = setConfigRef.current;
      setNowPerf(startPerf);

      const targetLane = lanesRef.current.find((l) => l.id === laneId);
      const targetSwimmer = targetLane?.swimmers.find(
        (s) => s.id === swimmerId
      );
      if (!targetSwimmer || targetSwimmer.status === 'running') return;

      if (audioCueModeRef.current === 'all') {
        unlockAudio();
        if (
          targetSwimmer.status === 'waiting' ||
          targetSwimmer.status === 'resting'
        ) {
          playWaveGoBuzzer();
        } else {
          playStartBuzzer();
        }
      } else if (
        audioCueModeRef.current === 'delay-only' &&
        (targetSwimmer.status === 'waiting' ||
          targetSwimmer.status === 'resting')
      ) {
        unlockAudio();
        playWaveGoBuzzer();
      }

      ensureMasterClockRunning(startPerf, startEpoch);

      setLanes((prev) =>
        prev.map((lane) => {
          if (lane.id !== laneId) return lane;
          return {
            ...lane,
            swimmers: lane.swimmers.map((sw) => {
              if (sw.id !== swimmerId || sw.status === 'running') return sw;

              const interval = getSwimmerInterval(sw, currentConfig);
              const setDurMs = Math.max(1000, interval.setDurationSec * 1000);
              let nextSetIdx = 1;
              if (sw.status === 'resting') {
                nextSetIdx = Math.min(
                  interval.setsCount,
                  sw.currentSetIndex + 1
                );
              } else if (sw.status === 'finished') {
                nextSetIdx = Math.min(
                  interval.setsCount,
                  sw.splits.length + 1
                );
              }

              return {
                ...sw,
                status: 'running',
                currentSetIndex: nextSetIdx,
                startedAtPerf: startPerf,
                startedAtEpoch: startEpoch,
                setEndPerf: startPerf + setDurMs,
                setEndEpoch: startEpoch + setDurMs,
                scheduledStartPerf: null,
                scheduledStartEpoch: null,
                currentRepSplits: [],
                lastFlashAt: startPerf,
              };
            }),
          };
        })
      );
    },
    [ensureMasterClockRunning]
  );

  const handleCancelWaiting = useCallback((laneId: string, swimmerId: string) => {
    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) => {
            if (sw.id !== swimmerId || sw.status !== 'waiting') return sw;
            return {
              ...sw,
              status: 'idle',
              currentSetIndex: 1,
              scheduledStartPerf: null,
              scheduledStartEpoch: null,
            };
          }),
        };
      })
    );
  }, []);

  const handleTouchSet = useCallback((laneId: string, swimmerId: string) => {
    const tapPerf = performance.now();
    const tapEpoch = Date.now();
    const currentConfig = setConfigRef.current;
    setNowPerf(tapPerf);

    let finishedInterval = false;

    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) => {
            if (
              sw.id !== swimmerId ||
              sw.status !== 'running' ||
              sw.startedAtPerf === null
            ) {
              return sw;
            }

            const interval = getSwimmerInterval(sw, currentConfig);
            const setDurMs = Math.max(1000, interval.setDurationSec * 1000);
            const repMs = Math.max(0, tapPerf - sw.startedAtPerf);
            const prevCum =
              sw.splits.length > 0
                ? sw.splits[sw.splits.length - 1].cumulativeMs
                : 0;
            const setEndPerf = sw.setEndPerf ?? sw.startedAtPerf + setDurMs;
            const setEndEpoch =
              sw.setEndEpoch ??
              (sw.startedAtEpoch ?? tapEpoch) + setDurMs;
            const restMs = Math.max(0, setEndPerf - tapPerf);
            const isFinalSet = sw.currentSetIndex >= interval.setsCount;

            const completedSet: SplitRecord = {
              index: sw.currentSetIndex,
              cumulativeMs: prevCum + repMs,
              lapMs: repMs,
              restMs,
              intervalMs: setDurMs,
              midSplits:
                sw.currentRepSplits.length > 0
                  ? [...sw.currentRepSplits]
                  : undefined,
              isFinish: isFinalSet,
            };

            const nextSplits = [...sw.splits, completedSet];

            if (isFinalSet) {
              finishedInterval = true;
              return {
                ...sw,
                status: 'finished',
                startedAtPerf: null,
                startedAtEpoch: null,
                setEndPerf: null,
                setEndEpoch: null,
                scheduledStartPerf: null,
                scheduledStartEpoch: null,
                accumulatedMs: prevCum + repMs,
                splits: nextSplits,
                currentRepSplits: [],
                lastFlashAt: tapPerf,
              };
            }

            if (tapPerf >= setEndPerf) {
              return {
                ...sw,
                status: 'running',
                currentSetIndex: sw.currentSetIndex + 1,
                startedAtPerf: tapPerf,
                startedAtEpoch: tapEpoch,
                setEndPerf: tapPerf + setDurMs,
                setEndEpoch: tapEpoch + setDurMs,
                scheduledStartPerf: null,
                scheduledStartEpoch: null,
                accumulatedMs: prevCum + repMs,
                splits: nextSplits,
                currentRepSplits: [],
                lastFlashAt: tapPerf,
              };
            }

            return {
              ...sw,
              status: 'resting',
              startedAtPerf: null,
              startedAtEpoch: null,
              setEndPerf: null,
              setEndEpoch: null,
              scheduledStartPerf: setEndPerf,
              scheduledStartEpoch: setEndEpoch,
              accumulatedMs: prevCum + repMs,
              splits: nextSplits,
              currentRepSplits: [],
              lastFlashAt: tapPerf,
            };
          }),
        };
      })
    );

    if (finishedInterval && audioCueModeRef.current !== 'off') {
      playFinishChime();
    }
  }, []);

  const handleSplitSwimmer = useCallback((laneId: string, swimmerId: string) => {
    const tapPerf = performance.now();
    setNowPerf(tapPerf);

    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) => {
            if (
              sw.id !== swimmerId ||
              sw.status !== 'running' ||
              sw.startedAtPerf === null
            ) {
              return sw;
            }
            const cumulativeMs = Math.max(0, tapPerf - sw.startedAtPerf);
            const prevCum =
              sw.currentRepSplits.length > 0
                ? sw.currentRepSplits[sw.currentRepSplits.length - 1]
                    .cumulativeMs
                : 0;
            const lapMs = Math.max(0, cumulativeMs - prevCum);

            return {
              ...sw,
              currentRepSplits: [
                ...sw.currentRepSplits,
                {
                  index: sw.currentRepSplits.length + 1,
                  cumulativeMs,
                  lapMs,
                },
              ],
              lastFlashAt: tapPerf,
            };
          }),
        };
      })
    );
  }, []);

  const handleStopSwimmer = useCallback((laneId: string, swimmerId: string) => {
    const stopPerf = performance.now();
    const currentConfig = setConfigRef.current;
    setNowPerf(stopPerf);

    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) =>
            sw.id === swimmerId
              ? stopSingleSwimmerAt(sw, currentConfig, stopPerf)
              : sw
          ),
        };
      })
    );
  }, []);

  const handleUndoLastSet = useCallback((laneId: string, swimmerId: string) => {
    const undoPerf = performance.now();
    const currentConfig = setConfigRef.current;
    setNowPerf(undoPerf);

    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) => {
            if (sw.id !== swimmerId || sw.splits.length === 0) return sw;

            const interval = getSwimmerInterval(sw, currentConfig);
            const setDurMs = Math.max(1000, interval.setDurationSec * 1000);
            const remainingSplits = sw.splits.slice(0, -1);
            const prevCum =
              remainingSplits.length > 0
                ? remainingSplits[remainingSplits.length - 1].cumulativeMs
                : 0;

            if (
              sw.status === 'resting' &&
              sw.scheduledStartPerf !== null &&
              undoPerf < sw.scheduledStartPerf
            ) {
              const restoredStartPerf = sw.scheduledStartPerf - setDurMs;
              const restoredStartEpoch =
                sw.scheduledStartEpoch !== null
                  ? sw.scheduledStartEpoch - setDurMs
                  : Date.now() - Math.max(0, undoPerf - restoredStartPerf);
              return {
                ...sw,
                status: 'running',
                startedAtPerf: restoredStartPerf,
                startedAtEpoch: restoredStartEpoch,
                setEndPerf: sw.scheduledStartPerf,
                setEndEpoch: sw.scheduledStartEpoch,
                scheduledStartPerf: null,
                scheduledStartEpoch: null,
                accumulatedMs: prevCum,
                splits: remainingSplits,
              };
            }

            return {
              ...sw,
              accumulatedMs: prevCum,
              splits: remainingSplits,
              status: remainingSplits.length === 0 ? 'idle' : sw.status,
              currentSetIndex: Math.max(1, remainingSplits.length + 1),
            };
          }),
        };
      })
    );
  }, []);

  const handleResetSwimmer = useCallback((laneId: string, swimmerId: string) => {
    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        return {
          ...lane,
          swimmers: lane.swimmers.map((sw) => {
            if (sw.id !== swimmerId) return sw;
            return {
              ...sw,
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
              lastFlashAt: undefined,
            };
          }),
        };
      })
    );
  }, []);

  const handleRenameSwimmer = useCallback(
    (laneId: string, swimmerId: string, name: string) => {
      setLanes((prev) =>
        prev.map((lane) => {
          if (lane.id !== laneId) return lane;
          return {
            ...lane,
            swimmers: lane.swimmers.map((sw) =>
              sw.id === swimmerId ? { ...sw, swimmerName: name } : sw
            ),
          };
        })
      );
    },
    []
  );

  const handleAddSwimmer = useCallback((laneId: string) => {
    setLanes((prev) =>
      prev.map((lane) => {
        if (lane.id !== laneId) return lane;
        if (lane.swimmers.length >= MAX_SWIMMERS_PER_LANE) return lane;
        const nextPos = lane.swimmers.length + 1;
        const lastSwimmerInterval =
          lane.swimmers[lane.swimmers.length - 1]?.intervalId ?? 1;
        return {
          ...lane,
          swimmers: [
            ...lane.swimmers,
            createSwimmer(
              lane.laneNumber,
              nextPos,
              undefined,
              lastSwimmerInterval
            ),
          ],
        };
      })
    );
  }, []);

  const handleRemoveSwimmer = useCallback(
    (laneId: string, swimmerId: string) => {
      setLanes((prev) =>
        prev.map((lane) => {
          if (lane.id !== laneId || lane.swimmers.length <= 1) return lane;
          const filtered = lane.swimmers.filter((sw) => sw.id !== swimmerId);
          return {
            ...lane,
            swimmers: filtered.map((sw, idx) => {
              const nextPos = idx + 1;
              const wasDefaultName = /^L\d+ Swimmer \d+$/.test(
                sw.swimmerName.trim()
              );
              return {
                ...sw,
                position: nextPos,
                swimmerName: wasDefaultName
                  ? `L${lane.laneNumber} Swimmer ${nextPos}`
                  : sw.swimmerName,
              };
            }),
          };
        })
      );
    },
    []
  );

  const handleAddLane = useCallback(() => {
    setLanes((prev) => {
      if (prev.length >= MAX_LANES) return prev;
      return [...prev, createLaneColumn(prev.length + 1)];
    });
  }, []);

  const handleRemoveLane = useCallback((laneId: string) => {
    setLanes((prev) => {
      if (prev.length <= MIN_LANES) return prev;
      const filtered = prev.filter((lane) => lane.id !== laneId);
      return filtered.map((lane, idx) => {
        const nextLaneNum = idx + 1;
        return {
          ...lane,
          laneNumber: nextLaneNum,
          swimmers: lane.swimmers.map((sw) => {
            const wasDefaultName = /^L\d+ Swimmer \d+$/.test(
              sw.swimmerName.trim()
            );
            return {
              ...sw,
              swimmerName: wasDefaultName
                ? `L${nextLaneNum} Swimmer ${sw.position}`
                : sw.swimmerName,
            };
          }),
        };
      });
    });
  }, []);

  const handleResetAll = useCallback(() => {
    announcedCountdownKeysRef.current.clear();
    setMasterClock(createDefaultMasterClock());
    setLanes((prev) =>
      prev.map((lane) => ({
        ...lane,
        swimmers: lane.swimmers.map((sw) => ({
          ...sw,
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
          lastFlashAt: undefined,
        })),
      }))
    );
    notify('Interval timers and master clock reset.');
  }, [notify]);

  const handleSaveSetAndNext = useCallback(() => {
    const snapPerf = performance.now();
    const currentConfig = setConfigRef.current;
    setNowPerf(snapPerf);
    announcedCountdownKeysRef.current.clear();

    const finalizedLanes: LaneColumn[] = lanes.map((lane) => ({
      ...lane,
      swimmers: lane.swimmers.map((sw) =>
        sw.status === 'running' ||
        sw.status === 'waiting' ||
        sw.status === 'resting'
          ? stopSingleSwimmerAt(sw, currentConfig, snapPerf)
          : sw
      ),
    }));

    const newSet = buildRecordedSetFromDeck(
      finalizedLanes,
      currentConfig,
      snapPerf,
      false
    );

    if (!newSet) {
      notify('No recorded interval sets on deck to save.');
      return;
    }

    setRecordedSets((prev) => [newSet, ...prev]);

    const nextNum = setCounter + 1;
    setSetCounter(nextNum);

    setSetConfig((prev) => {
      const isAutoLabel = /^(Interval Block|Set) \d+$/i.test(prev.label.trim());
      return {
        ...prev,
        label: isAutoLabel
          ? `Interval Block ${nextNum}`
          : `${prev.label} (#${nextNum})`,
      };
    });

    setMasterClock(createDefaultMasterClock());

    setLanes((prev) =>
      prev.map((lane) => ({
        ...lane,
        swimmers: lane.swimmers.map((sw) => ({
          ...sw,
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
          lastFlashAt: undefined,
        })),
      }))
    );

    notify(`Saved "${newSet.label}" to Session Log. Ready for next block.`);
  }, [lanes, setCounter, notify]);

  const handleRenameRecordedSet = useCallback((setId: string, label: string) => {
    setRecordedSets((prev) =>
      prev.map((s) => (s.id === setId ? { ...s, label } : s))
    );
  }, []);

  const handleDeleteRecordedSet = useCallback(
    (setId: string) => {
      setRecordedSets((prev) => prev.filter((s) => s.id !== setId));
      notify('Interval block removed from Session Log.');
    },
    [notify]
  );

  const handleLoadRosterFromSet = useCallback(
    (set: RecordedSet) => {
      if (hasActiveSwimmers) {
        notify('Stop active timers before loading a swimmer lineup.');
        return;
      }

      const grouped = new Map<
        number,
        Array<{ name: string; intervalId: IntervalId }>
      >();
      const sorted = [...set.results].sort((a, b) =>
        a.laneNumber !== b.laneNumber
          ? a.laneNumber - b.laneNumber
          : a.position - b.position
      );

      for (const item of sorted) {
        const list = grouped.get(item.laneNumber) ?? [];
        list.push({
          name: item.swimmerName,
          intervalId: item.intervalId === 2 && set.interval2 ? 2 : 1,
        });
        grouped.set(item.laneNumber, list);
      }

      const laneNumbers = Array.from(grouped.keys())
        .sort((a, b) => a - b)
        .slice(0, MAX_LANES);

      const nextLanes =
        laneNumbers.length > 0
          ? laneNumbers.map((laneNum, idx) =>
              createLaneColumn(idx + 1, grouped.get(laneNum))
            )
          : createDefaultLanes(DEFAULT_LANES);

      setMasterClock(createDefaultMasterClock());
      setLanes(nextLanes);
      setSetConfig((prev) => ({
        ...prev,
        stroke: set.stroke,
        interval1: { ...set.interval1, id: 1 },
        interval2Enabled: Boolean(set.interval2),
        interval2: set.interval2
          ? { ...set.interval2, id: 2 }
          : prev.interval2,
        sendOffDelaySec:
          typeof set.sendOffDelaySec === 'number'
            ? set.sendOffDelaySec
            : prev.sendOffDelaySec,
      }));
      setActiveTab('deck');
      notify(`Loaded lineup and intervals from "${set.label}".`);
    },
    [hasActiveSwimmers, notify]
  );

  const handleInspectSetInReport = useCallback((setId: string) => {
    setReportInitialSetId(setId);
    setActiveTab('report');
  }, []);

  const handleClearEntireSession = useCallback(() => {
    announcedCountdownKeysRef.current.clear();
    clearSessionDraft();
    setRecordedSets([]);
    setSetCounter(1);
    setSetConfig(createDefaultSetConfig(1));
    setMasterClock(createDefaultMasterClock());
    setLanes(createDefaultLanes(DEFAULT_LANES));
    setReportInitialSetId(null);
    setActiveTab('deck');
    notify('Session cleared. Ready for a new practice.');
  }, [notify]);

  const handleExportAllCsv = useCallback(() => {
    const allSets: RecordedSet[] = [];
    if (liveDeckSet) allSets.push(liveDeckSet);
    allSets.push(...recordedSets);

    if (allSets.length === 0) {
      notify('Record at least one swimmer set before exporting.');
      return;
    }
    downloadReportCsv(allSets);
    notify('Interval training report CSV downloaded.');
  }, [liveDeckSet, recordedSets, notify]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    if (activeTab !== 'deck') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'Space') {
        event.preventDefault();
        if (idleCount > 0) {
          handleStartAll();
        }
        return;
      }

      const match = /^Digit([1-8])$/.exec(event.code);
      if (match) {
        const laneIndex = Number(match[1]) - 1;
        const targetLane = lanes[laneIndex];
        if (!targetLane) return;

        const leadRunning = targetLane.swimmers.find(
          (sw) => sw.status === 'running'
        );
        if (!leadRunning) return;

        event.preventDefault();
        if (splitsEnabled && event.shiftKey) {
          handleSplitSwimmer(targetLane.id, leadRunning.id);
        } else {
          handleTouchSet(targetLane.id, leadRunning.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTab,
    idleCount,
    lanes,
    splitsEnabled,
    handleStartAll,
    handleSplitSwimmer,
    handleTouchSet,
  ]);

  const canExport = recordedSets.length > 0 || hasAnyDeckTime;

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F8FAFC]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportCsv={handleExportAllCsv}
        canExport={canExport}
        savedSetsCount={recordedSets.length}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-3.5 sm:px-6 sm:py-4">
        {activeTab === 'deck' && (
          <div className="space-y-3">
            <MasterControlBar
              setConfig={setConfig}
              onUpdateSetConfig={handleUpdateSetConfig}
              onUpdateInterval={handleUpdateInterval}
              onToggleInterval2={handleToggleInterval2}
              splitsEnabled={splitsEnabled}
              onToggleSplits={setSplitsEnabled}
              audioCueMode={audioCueMode}
              onChangeAudioCueMode={handleChangeAudioCueMode}
              deckZoom={deckZoom}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              masterElapsedMs={masterElapsedMs}
              isMasterIdle={masterClock.status === 'idle'}
              laneCount={lanes.length}
              totalSwimmers={totalSwimmers}
              interval1SwimmerCount={interval1SwimmerCount}
              interval2SwimmerCount={interval2SwimmerCount}
              runningCount={runningCount}
              waitingCount={waitingCount}
              restingCount={restingCount}
              idleCount={idleCount}
              finishedCount={finishedCount}
              hasAnyDeckTime={hasAnyDeckTime}
              onStartAll={handleStartAll}
              onStopAll={handleStopAll}
              onSaveSetAndNext={handleSaveSetAndNext}
              onResetAll={handleResetAll}
              onAddLane={handleAddLane}
            />

            {/* Lanes as vertical side-by-side columns */}
            <div className="overflow-x-auto pb-2">
              <div
                aria-label="Lane columns"
                className={`grid grid-flow-col items-start gap-2.5 ${GRID_AUTO_COLS_BY_ZOOM[deckZoom]}`}
              >
                {lanes.map((lane) => (
                  <LaneColumnCard
                    key={lane.id}
                    lane={lane}
                    setConfig={setConfig}
                    splitsEnabled={splitsEnabled}
                    deckZoom={deckZoom}
                    nowPerf={nowPerf}
                    canRemoveLane={lanes.length > MIN_LANES}
                    onAddSwimmer={handleAddSwimmer}
                    onRemoveLane={handleRemoveLane}
                    onSetLaneInterval={handleSetLaneInterval}
                    onRenameSwimmer={handleRenameSwimmer}
                    onChangeSwimmerInterval={handleChangeSwimmerInterval}
                    onStartSwimmer={handleStartSwimmer}
                    onCancelWaiting={handleCancelWaiting}
                    onTouchSet={handleTouchSet}
                    onSplitSwimmer={handleSplitSwimmer}
                    onStopSwimmer={handleStopSwimmer}
                    onUndoLastSet={handleUndoLastSet}
                    onResetSwimmer={handleResetSwimmer}
                    onRemoveSwimmer={handleRemoveSwimmer}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'log' && (
          <SessionLogView
            recordedSets={recordedSets}
            liveDeckSet={liveDeckSet}
            onSaveLiveDeck={handleSaveSetAndNext}
            onRenameSet={handleRenameRecordedSet}
            onDeleteSet={handleDeleteRecordedSet}
            onLoadRosterFromSet={handleLoadRosterFromSet}
            onInspectSetInReport={handleInspectSetInReport}
            onGoToDeck={() => setActiveTab('deck')}
          />
        )}

        {activeTab === 'report' && (
          <TrainingReportView
            recordedSets={recordedSets}
            liveDeckSet={liveDeckSet}
            initialSelectedSetId={reportInitialSetId}
            onClearInitialSetFilter={() => setReportInitialSetId(null)}
            onSaveLiveDeck={handleSaveSetAndNext}
            onClearEntireSession={handleClearEntireSession}
            onGoToDeck={() => setActiveTab('deck')}
            onNotify={notify}
          />
        )}
      </main>

      {/* Subtle completion toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 rounded-lg border border-[#2B374B] bg-[#171E29] px-4 py-3 text-sm font-medium text-[#F8FAFC] shadow-xl sm:right-6 sm:bottom-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
