import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Fish, Home, Lock, RotateCcw, Sparkles, Trophy, Waves } from 'lucide-react';
import { DOMAIN_LIST } from '../game/canon';
import type { ElementDomain } from '../types/game';
import {
  CAST_ZONE_LABEL, MINIGAME_SLOTS, REEL_HITS_NEEDED, REEL_MISSES_ALLOWED,
  castZoneForPower, catchGrade, fishById, judgeReel, pickFish,
  recordFishingOutcome, reelZoneWidth, resetMinigamesBest, rollFishKg,
  recordTraverseResult, sanitizeMinigameDomain, scoreCatch,
  type CastZone, type FishDef, type MinigamesBest, type MinigamesCommitStatus, type ReelJudgement,
} from '../game/minigames';
import {
  LANTERN_MAX_SCORE, LANTERN_PAIR_COUNT, commitLanternDrift, createLanternSession,
  loadLanternDrift, recordLanternSession,
  type LanternDriftState, type LanternSession, type LanternSnapshot,
} from '../game/lanternDrift';
import {
  PULSE_COUNT, PULSE_MAX_SCORE, commitPulseBell, createPulseSession,
  loadPulseBell, recordPulseSession,
  type PulseBellState, type PulseSession,
} from '../game/pulseBell';
import {
  STONEPATH_CROSSINGS, STONEPATH_MAX_SCORE, STONEPATH_STEP_COUNT,
  STONEPATH_STEPS_PER_CROSSING, STONEPATH_STONES, commitStonepath,
  createStonepathSession, loadStonepath, recordStonepathSession,
  type StonepathSession, type StonepathState,
} from '../game/stonepathSteps';
import {
  WAYLINE_MAX_SCORE, WAYLINE_WAYMARK_COUNT, commitWaylineWeave,
  createWaylineSession, loadWaylineWeave, recordWaylineSession,
  type WaylineSession, type WaylineSnapshot, type WaylineWeaveState,
} from '../game/waylineWeave';
import {
  COURSE_TRIALS, OBBY_STAGES, PARKOUR_TECHNIQUES, STACK_BLOCKS,
  STACK_MAX_DROP_MS, STACK_REDUCED_SWEEP_MS, STACK_SWEEP_MS,
  commitCourseTrials, createCardsSession, createObbySession,
  createParkourSession, createStackSession, loadCourseTrials, recordCourseTrial,
  type CardsSession, type CourseTrialsState, type ObbySession,
  type ParkourSession, type StackSession, type TrialGameId,
} from '../game/courseTrials';
import { UnityBackground } from './UnityBackground';
import { TraverseYard } from './TraverseYard';
import { ExpeditionStampCard } from './ExpeditionStampCard';
import { useFocusTrap } from './accessibility';

interface MinigamesHubProps {
  best: MinigamesBest;
  /** Transactional records commit; 'stale'/'write-failed' bank nothing. */
  onChange: (next: MinigamesBest) => MinigamesCommitStatus;
  /** Presentation reduced-motion setting: slower sweeps, longer bite window. */
  reducedMotion: boolean;
  /** Cipher Echo is only dealt after the first tower is stabilised. */
  firstTowerLinked?: boolean;
  onClose: () => void;
  /** App's Guild return path (bridge exit / canonical origin). */
  onReturnToGuild?: () => void;
  /** Universal shell: direct Traverse Yard entry (title/main/pause/QS). */
  initialPhase?: 'hub' | 'traverse';
  onPhaseChange?: (phase: 'hub' | 'traverse' | 'other') => void;
  heroName?: string;
  slotsState?: import('../game/splitscreen').ControllerSlotsState | null;
  guestInputRef?: React.MutableRefObject<Record<number, import('../game/phonePad').PadInput>>;
  muted?: boolean;
  shellPaused?: boolean;
  onOpenSettings?: () => void;
  onExitToTitle?: () => void;
}

type Phase = 'hub' | 'traverse' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'result' | 'lantern' | 'lantern-result' | 'pulse' | 'pulse-result' | 'stonepath' | 'stonepath-result' | 'wayline' | 'wayline-result' | 'trial' | 'trial-result';

interface CastResult {
  caught: boolean;
  fish: FishDef | null;
  kg: number;
  score: number;
  isNewBest: boolean;
  message: string;
}

const ACTIVE_PHASES: Phase[] = ['casting', 'waiting', 'bite', 'reeling'];

/**
 * Guild Minigames hub, in the shared Unity presentation style: a slot list
 * (all four original trials playable) and the
 * fishing timing game itself — cast power sweep, bite wait, three reel
 * hits. Original code written for this project; display-only rewards.
 *
 * Attunement choices come from DOMAIN_LIST (Wind, Water, Earth, Fire).
 * Cipher is a distinct ally, not a domain, and is never selectable here.
 */
export const MinigamesHub: React.FC<MinigamesHubProps> = ({
  best, onChange, reducedMotion, firstTowerLinked = false, onClose, onReturnToGuild,
  initialPhase = 'hub', onPhaseChange, heroName, slotsState, guestInputRef,
  muted, shellPaused, onOpenSettings, onExitToTitle,
}) => {
  const [phase, setPhaseState] = useState<Phase>(initialPhase);
  const setPhase = (next: Phase) => {
    setPhaseState(next);
    onPhaseChange?.(next === 'hub' || next === 'traverse' ? next : 'other');
  };
  const [attunement, setAttunement] = useState<ElementDomain>(
    () => sanitizeMinigameDomain(best.attunement),
  );
  const [feedback, setFeedback] = useState('');
  const [hubNotice, setHubNotice] = useState('');
  const [result, setResult] = useState<CastResult | null>(null);
  const [zone, setZone] = useState<CastZone>('shallows');
  const [reelCentre, setReelCentre] = useState(50);
  const [reelWidth, setReelWidth] = useState(30);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  // Lantern Drift Pairs (lanternDrift.ts): same seeded deck/scoring as
  // the 3D game; its record lives in its own local store.
  const [lanternRecord, setLanternRecord] = useState<LanternDriftState>(
    () => loadLanternDrift(window.localStorage),
  );
  const [lanternSnap, setLanternSnap] = useState<LanternSnapshot | null>(null);
  const [lanternFeedback, setLanternFeedback] = useState('');
  const [lanternResult, setLanternResult] = useState<string | null>(null);
  const lanternSessionRef = useRef<LanternSession | null>(null);
  // Pylon Pulse Rhythm (pulseBell.ts): same seeded plan/judging as the
  // 3D game's Ember Bell; its record lives in its own local store.
  const [pulseRecord, setPulseRecord] = useState<PulseBellState>(
    () => loadPulseBell(window.localStorage),
  );
  const [pulseFeedback, setPulseFeedback] = useState('');
  const [pulseLit, setPulseLit] = useState(false);
  const [pulseResult, setPulseResult] = useState<string | null>(null);
  const pulseSessionRef = useRef<PulseSession | null>(null);
  const pulseStartedAtRef = useRef(0);
  // Basalt Breaker Trials (stonepathSteps.ts): same seeded path/judging
  // as the 3D game's Stonepath Steps, same record contract.
  const [stonepathRecord, setStonepathRecord] = useState<StonepathState>(
    () => loadStonepath(window.localStorage),
  );
  const [stonepathFeedback, setStonepathFeedback] = useState('');
  const [stonepathPreviewing, setStonepathPreviewing] = useState(false);
  const [stonepathLit, setStonepathLit] = useState<number | null>(null);
  const [stonepathCracked, setStonepathCracked] = useState<number | null>(null);
  const [stonepathResult, setStonepathResult] = useState<string | null>(null);
  const stonepathSessionRef = useRef<StonepathSession | null>(null);
  // Wayline Weave (waylineWeave.ts): a Guild survey pastime beside the
  // four domain-tagged slots — no domain tag, same seeded board and
  // record contract as the 3D game.
  const [waylineRecord, setWaylineRecord] = useState<WaylineWeaveState>(
    () => loadWaylineWeave(window.localStorage),
  );
  const [waylineSnap, setWaylineSnap] = useState<WaylineSnapshot | null>(null);
  const [waylineFeedback, setWaylineFeedback] = useState('');
  const [waylineResult, setWaylineResult] = useState<string | null>(null);
  const waylineSessionRef = useRef<WaylineSession | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const actionRef = useRef<HTMLButtonElement | null>(null);
  const markerRef = useRef<HTMLDivElement | null>(null);
  const bestRef = useRef(best);
  bestRef.current = best;
  const phaseRef = useRef<Phase>('hub');
  phaseRef.current = phase;
  const markerPos = useRef(0);
  const markerDir = useRef(1);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const fishRef = useRef<{ fish: FishDef; kg: number } | null>(null);
  const judgementsRef = useRef<ReelJudgement[]>([]);
  const recordedRef = useRef(false);

  useEffect(() => { setAttunement(sanitizeMinigameDomain(best.attunement)); }, [best.attunement]);

  // A finished trial whose record commit refuses keeps its score text
  // but drops any personal-best claim and says plainly it was not banked.
  const unbankedNote = (status: MinigamesCommitStatus): string => (status === 'saved'
    ? ''
    : ` This result was not banked: ${status === 'stale'
      ? 'another tab or window updated your records, which have been refreshed instead of overwritten'
      : 'storage is unavailable, so the record could not be saved on this device'}.`);


  useFocusTrap(panelRef, { onEscape: onClose });

  const stopSweep = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => { stopSweep(); clearTimers(); }, [stopSweep, clearTimers]);

  // Keep keyboard play on the action button through every phase change.
  useEffect(() => {
    if (ACTIVE_PHASES.includes(phase)) actionRef.current?.focus();
  }, [phase]);

  const startSweep = useCallback((speedPerSecond: number) => {
    stopSweep();
    markerPos.current = 0;
    markerDir.current = 1;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      markerPos.current += markerDir.current * speedPerSecond * dt;
      if (markerPos.current >= 100) { markerPos.current = 100; markerDir.current = -1; }
      if (markerPos.current <= 0) { markerPos.current = 0; markerDir.current = 1; }
      if (markerRef.current) markerRef.current.style.left = `${markerPos.current}%`;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopSweep]);

  const finishCast = useCallback((cast: CastResult) => {
    stopSweep();
    clearTimers();
    if (!recordedRef.current) {
      recordedRef.current = true;
      const recorded = recordFishingOutcome(bestRef.current, {
        caught: cast.caught,
        score: cast.score,
        fishId: cast.fish?.id ?? null,
        kg: cast.kg,
        attunement,
      });
      const status = onChange(recorded.best);
      cast = status === 'saved'
        ? { ...cast, isNewBest: recorded.isNewBest }
        : {
          ...cast,
          isNewBest: false,
          message: `${cast.message} This cast was not banked: ${status === 'stale'
            ? 'another tab or window updated your records, which have been refreshed instead of overwritten'
            : 'storage is unavailable, so the record could not be saved on this device'}.`,
        };
    }
    setResult(cast);
    setPhase('result');
  }, [attunement, clearTimers, onChange, stopSweep]);

  const startCast = useCallback(() => {
    clearTimers();
    recordedRef.current = false;
    fishRef.current = null;
    judgementsRef.current = [];
    setResult(null);
    setHits(0);
    setMisses(0);
    setFeedback('Lock the cast power — further casts reach rarer fish.');
    setPhase('casting');
    startSweep(reducedMotion ? 42 : 85);
  }, [clearTimers, reducedMotion, startSweep]);

  const beginReel = useCallback(() => {
    const current = fishRef.current;
    if (!current) return;
    judgementsRef.current = [];
    setHits(0);
    setMisses(0);
    setReelCentre(20 + Math.random() * 60);
    setReelWidth(reelZoneWidth(0, current.fish.rarity));
    setFeedback(`Hooked! Land ${REEL_HITS_NEEDED} reel hits in the glowing zone.`);
    setPhase('reeling');
    const raritySpeed = { common: 0, uncommon: 12, rare: 24, legendary: 36 }[current.fish.rarity];
    startSweep(reducedMotion ? 55 : 105 + raritySpeed);
  }, [reducedMotion, startSweep]);

  const handleAction = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'casting') {
      stopSweep();
      const castZone = castZoneForPower(markerPos.current);
      const fish = pickFish(castZone, Math.random());
      fishRef.current = { fish, kg: rollFishKg(fish, Math.random()) };
      setZone(castZone);
      setFeedback(`Cast into the ${CAST_ZONE_LABEL[castZone]}… wait for the bite. Do not press early.`);
      setPhase('waiting');
      const biteDelay = 1200 + Math.random() * 2200;
      timersRef.current.push(window.setTimeout(() => {
        if (phaseRef.current !== 'waiting') return;
        setFeedback('BITE! Press now to hook it!');
        setPhase('bite');
        timersRef.current.push(window.setTimeout(() => {
          if (phaseRef.current !== 'bite') return;
          finishCast({
            caught: false, fish: fishRef.current?.fish ?? null, kg: 0, score: 0,
            isNewBest: false, message: 'Too slow — it took the bait and vanished into the mist.',
          });
        }, reducedMotion ? 1700 : 1000));
      }, biteDelay));
    } else if (current === 'waiting') {
      finishCast({
        caught: false, fish: fishRef.current?.fish ?? null, kg: 0, score: 0,
        isNewBest: false, message: 'You struck too early and scared it off.',
      });
    } else if (current === 'bite') {
      clearTimers();
      beginReel();
    } else if (current === 'reeling') {
      const currentFish = fishRef.current;
      if (!currentFish) return;
      const judgement = judgeReel(markerPos.current, reelCentre, reelWidth);
      if (judgement === 'miss') {
        const nextMisses = misses + 1;
        setMisses(nextMisses);
        if (nextMisses > REEL_MISSES_ALLOWED) {
          finishCast({
            caught: false, fish: currentFish.fish, kg: 0, score: 0, isNewBest: false,
            message: `The ${currentFish.fish.name} slipped the line at the last moment.`,
          });
        } else {
          setFeedback('Missed the zone — the line strains! One more miss loses it.');
          setReelCentre(20 + Math.random() * 60);
        }
        return;
      }
      judgementsRef.current = [...judgementsRef.current, judgement];
      const nextHits = hits + 1;
      setHits(nextHits);
      if (nextHits >= REEL_HITS_NEEDED) {
        const score = scoreCatch(
          currentFish.fish, currentFish.kg, judgementsRef.current, attunement,
        );
        finishCast({
          caught: true, fish: currentFish.fish, kg: currentFish.kg, score,
          isNewBest: false,
          message: currentFish.fish.flavour,
        });
      } else {
        setFeedback(judgement === 'perfect' ? 'Perfect reel!' : 'Good reel — keep going.');
        setReelCentre(20 + Math.random() * 60);
        setReelWidth(reelZoneWidth(nextHits, currentFish.fish.rarity));
      }
    }
  }, [
    attunement, beginReel, clearTimers, finishCast, hits, misses,
    reducedMotion, reelCentre, reelWidth, stopSweep,
  ]);

  const startLantern = useCallback(() => {
    const session = createLanternSession(Math.floor(Math.random() * 0x100000000));
    lanternSessionRef.current = session;
    setLanternSnap(session ? session.snapshot() : null);
    setLanternResult(null);
    setLanternFeedback('Twelve lanterns drift face-down. Flip two at a time to light all six pairs.');
    setPhase('lantern');
  }, []);

  const flipLantern = useCallback((index: number) => {
    const session = lanternSessionRef.current;
    if (!session) return;
    const flip = session.flip(index);
    if (!flip) return;
    if (flip.complete) {
      const recorded = recordLanternSession(lanternRecord, session.payload());
      if (recorded) {
        const commit = commitLanternDrift({
          base: lanternRecord, next: recorded.state, storage: window.localStorage,
        });
        setLanternRecord(commit.state);
        setLanternResult(
          `All ${LANTERN_PAIR_COUNT} pairs lit with ${recorded.result.mismatches} mismatches `
          + `for ${recorded.result.score} of ${LANTERN_MAX_SCORE} points · grade `
          + `${recorded.result.grade} — ${recorded.result.label}. ${recorded.result.reward}.`
          + (commit.status === 'saved' && recorded.result.personalBest ? ' New personal best!' : '')
          + unbankedNote(commit.status),
        );
      }
      lanternSessionRef.current = null;
      setLanternSnap(null);
      setPhase('lantern-result');
      return;
    }
    setLanternSnap(session.snapshot());
    setLanternFeedback(flip.state === 'match'
      ? `${flip.name} pair lit! ${flip.matchedPairs} of ${LANTERN_PAIR_COUNT} pairs · score ${flip.score}.`
      : flip.state === 'mismatch'
        ? `${flip.name} does not match — both lanterns dim. Memorise them, then flip again. Score ${flip.score}.`
        : `${flip.name} glows. Find its pair.`);
  }, [lanternRecord]);

  const startPulse = useCallback(() => {
    clearTimers();
    const session = createPulseSession(Math.floor(Math.random() * 0x100000000));
    pulseSessionRef.current = session;
    setPulseResult(null);
    setPulseLit(false);
    setPulseFeedback(`Pulse 1 of ${PULSE_COUNT} is coming — strike as the bell flashes.`);
    setPhase('pulse');
    if (!session) return;
    pulseStartedAtRef.current = performance.now();
    const flashMs = reducedMotion ? 420 : 220;
    session.plan().forEach((targetMs, index) => {
      timersRef.current.push(window.setTimeout(() => {
        if (pulseSessionRef.current !== session) return;
        setPulseLit(true);
        if (session.pulseIndex === index) {
          setPulseFeedback(`Pulse ${index + 1} of ${PULSE_COUNT} — strike now! Score ${session.score}.`);
        }
        timersRef.current.push(window.setTimeout(() => setPulseLit(false), flashMs));
      }, targetMs));
    });
  }, [clearTimers, reducedMotion]);

  const strikePulse = useCallback(() => {
    const session = pulseSessionRef.current;
    if (!session) return;
    const strike = session.strike(performance.now() - pulseStartedAtRef.current);
    if (!strike) {
      setPulseFeedback('Too soon — wait for the next pulse to land, then strike.');
      return;
    }
    if (strike.complete) {
      clearTimers();
      const recorded = recordPulseSession(pulseRecord, session.payload());
      if (recorded) {
        const commit = commitPulseBell({
          base: pulseRecord, next: recorded.state, storage: window.localStorage,
        });
        setPulseRecord(commit.state);
        setPulseResult(
          `${recorded.result.perfects} of ${PULSE_COUNT} pulses perfect for `
          + `${recorded.result.score} of ${PULSE_MAX_SCORE} points · grade `
          + `${recorded.result.grade} — ${recorded.result.label}. ${recorded.result.reward}.`
          + (commit.status === 'saved' && recorded.result.personalBest ? ' New personal best!' : '')
          + unbankedNote(commit.status),
        );
      }
      pulseSessionRef.current = null;
      setPulseLit(false);
      setPhase('pulse-result');
      return;
    }
    const earlyLate = strike.offsetMs === 0 ? 'dead on'
      : strike.offsetMs < 0 ? `${-strike.offsetMs}ms early` : `${strike.offsetMs}ms late`;
    setPulseFeedback(
      `Pulse ${strike.pulse}: ${strike.tier} (${earlyLate}) +${strike.points}. Score ${strike.score}. Next pulse coming…`,
    );
  }, [clearTimers, pulseRecord]);

  const previewStonepathCrossing = useCallback((session: StonepathSession) => {
    clearTimers();
    setStonepathPreviewing(true);
    setStonepathCracked(null);
    setStonepathLit(null);
    const crossing = session.crossingIndex;
    const steps = session.previewSteps() ?? [];
    const names = steps.map((id) => STONEPATH_STONES[id].name).join(', then ');
    setStonepathFeedback(
      `Crossing ${crossing + 1} of ${STONEPATH_CROSSINGS}: watch the stones — ${names}. Score ${session.score}.`,
    );
    // Reduced motion lengthens each preview flash; scoring never changes.
    const flashMs = reducedMotion ? 1100 : 700;
    steps.forEach((stoneId, index) => {
      timersRef.current.push(window.setTimeout(() => {
        if (stonepathSessionRef.current !== session) return;
        setStonepathLit(stoneId);
      }, index * flashMs));
    });
    timersRef.current.push(window.setTimeout(() => {
      if (stonepathSessionRef.current !== session) return;
      setStonepathLit(null);
      setStonepathPreviewing(false);
      setStonepathFeedback(
        `Crossing ${crossing + 1} of ${STONEPATH_CROSSINGS}: the path dims — retrace the `
        + `${STONEPATH_STEPS_PER_CROSSING} stones from memory. Step ${session.stepIndex + 1} of ${STONEPATH_STEP_COUNT}.`,
      );
    }, steps.length * flashMs + 250));
  }, [clearTimers, reducedMotion]);

  const startStonepath = useCallback(() => {
    const session = createStonepathSession(Math.floor(Math.random() * 0x100000000));
    stonepathSessionRef.current = session;
    setStonepathResult(null);
    setPhase('stonepath');
    if (session) previewStonepathCrossing(session);
  }, [previewStonepathCrossing]);

  const stepStonepath = useCallback((stoneId: number) => {
    const session = stonepathSessionRef.current;
    if (!session || stonepathPreviewing) return;
    const result = session.step(stoneId);
    if (!result) return;
    if (result.complete) {
      clearTimers();
      const recorded = recordStonepathSession(stonepathRecord, session.payload());
      if (recorded) {
        const commit = commitStonepath({
          base: stonepathRecord, next: recorded.state, storage: window.localStorage,
        });
        setStonepathRecord(commit.state);
        setStonepathResult(
          `${recorded.result.cracks} crack${recorded.result.cracks === 1 ? '' : 's'} for `
          + `${recorded.result.score} of ${STONEPATH_MAX_SCORE} points · grade `
          + `${recorded.result.grade} — ${recorded.result.label}. ${recorded.result.reward}.`
          + (commit.status === 'saved' && recorded.result.personalBest ? ' New personal best!' : '')
          + unbankedNote(commit.status),
        );
      }
      stonepathSessionRef.current = null;
      setPhase('stonepath-result');
      return;
    }
    if (!result.hit) {
      setStonepathCracked(stoneId);
      setStonepathFeedback(
        `The ${STONEPATH_STONES[stoneId].name} stone cracks (−25) — that step waits. `
        + `${result.cracks} crack${result.cracks === 1 ? '' : 's'} so far · score ${result.score}. `
        + `Step ${session.stepIndex + 1} of ${STONEPATH_STEP_COUNT}: try another stone.`,
      );
      return;
    }
    setStonepathCracked(null);
    if (result.crossingComplete) {
      previewStonepathCrossing(session);
      return;
    }
    setStonepathFeedback(
      `True step on ${STONEPATH_STONES[stoneId].name} +75. Score ${result.score} · `
      + `step ${session.stepIndex + 1} of ${STONEPATH_STEP_COUNT}.`,
    );
  }, [clearTimers, previewStonepathCrossing, stonepathPreviewing, stonepathRecord]);

  const startWayline = useCallback(() => {
    const session = createWaylineSession(Math.floor(Math.random() * 0x100000000));
    waylineSessionRef.current = session;
    setWaylineSnap(session ? session.snapshot() : null);
    setWaylineResult(null);
    setWaylineFeedback(
      'Walk the survey stones from start to gate. Gather all three waymarks, '
      + 'never cross an ash seam, and keep the route short.',
    );
    setPhase('wayline');
  }, []);

  const stepWayline = useCallback((index: number) => {
    const session = waylineSessionRef.current;
    if (!session) return;
    const step = session.move(index);
    if (!step) return;
    if (step.complete) {
      const recorded = recordWaylineSession(waylineRecord, session.payload());
      if (recorded) {
        const commit = commitWaylineWeave({
          base: waylineRecord, next: recorded.state, storage: window.localStorage,
        });
        setWaylineRecord(commit.state);
        setWaylineResult(
          `All ${WAYLINE_WAYMARK_COUNT} waymarks gathered in ${recorded.result.steps} steps `
          + `(shortest ${recorded.result.optimalSteps}) for ${recorded.result.score} of `
          + `${WAYLINE_MAX_SCORE} points · grade ${recorded.result.grade} — `
          + `${recorded.result.label}. ${recorded.result.reward}.`
          + (commit.status === 'saved' && recorded.result.personalBest ? ' New personal best!' : '')
          + unbankedNote(commit.status),
        );
      }
      waylineSessionRef.current = null;
      setWaylineSnap(null);
      setPhase('wayline-result');
      return;
    }
    setWaylineSnap(session.snapshot());
    setWaylineFeedback(step.kind === 'waymark'
      ? `Waymark gathered! ${step.waymarksFound} of ${WAYLINE_WAYMARK_COUNT} · ${step.steps} steps · shortest true route ${step.optimalSteps}.`
      : step.kind === 'gate'
        ? `The gate stone — but ${WAYLINE_WAYMARK_COUNT - step.waymarksFound} waymark${WAYLINE_WAYMARK_COUNT - step.waymarksFound === 1 ? '' : 's'} still ungathered. The weave is not finished yet.`
        : `${step.steps} steps taken · ${step.waymarksFound} of ${WAYLINE_WAYMARK_COUNT} waymarks · shortest true route ${step.optimalSteps} · score ${step.score}.`);
  }, [waylineRecord]);


  // Course Trials (courseTrials.ts): parkour course, obby obstacle
  // course, Tower Sigils card game and Pylon Stack, beside the hub
  // slots with no domain tag — same seeded courses/hands and record
  // contract as the 3D game. The Cipher Echo card is dealt only when
  // the first tower is already stabilised.
  const [trialRecord, setTrialRecord] = useState<CourseTrialsState>(
    () => loadCourseTrials(window.localStorage),
  );
  const [activeTrial, setActiveTrial] = useState<TrialGameId | null>(null);
  const [trialFeedback, setTrialFeedback] = useState('');
  const [trialResult, setTrialResult] = useState<string | null>(null);
  const [parkourSnap, setParkourSnap] = useState<ReturnType<ParkourSession['snapshot']> | null>(null);
  const [obbySnap, setObbySnap] = useState<ReturnType<ObbySession['snapshot']> | null>(null);
  const [cardsSnap, setCardsSnap] = useState<ReturnType<CardsSession['snapshot']> | null>(null);
  const [stackSnap, setStackSnap] = useState<ReturnType<StackSession['snapshot']> | null>(null);
  const parkourSessionRef = useRef<ParkourSession | null>(null);
  const obbySessionRef = useRef<ObbySession | null>(null);
  const cardsSessionRef = useRef<CardsSession | null>(null);
  const stackSessionRef = useRef<StackSession | null>(null);
  const stackStartedAtRef = useRef(0);

  const finishTrial = useCallback((id: TrialGameId, payload: unknown) => {
    const recorded = recordCourseTrial(trialRecord, id, payload);
    if (recorded) {
      const commit = commitCourseTrials({
        base: trialRecord, next: recorded.state, storage: window.localStorage,
      });
      setTrialRecord(commit.state);
      setTrialResult(
        `${recorded.result.detail} for ${recorded.result.score} of `
        + `${recorded.result.maxScore} points · grade ${recorded.result.grade} — `
        + `${recorded.result.label}. ${recorded.result.reward}.`
        + (commit.status === 'saved' && recorded.result.personalBest ? ' New personal best!' : '')
        + unbankedNote(commit.status),
      );
    }
    stopSweep();
    setPhase('trial-result');
  }, [stopSweep, trialRecord]);

  const startStackDrop = useCallback((session: StackSession) => {
    const plan = session.plan();
    if (!plan) return;
    setStackSnap(session.snapshot());
    setTrialFeedback(
      `Block ${plan.block} of ${STACK_BLOCKS} · press Drop inside the target zone `
      + `— the heart is perfect. Score so far ${session.score}.`,
    );
    stackStartedAtRef.current = performance.now();
    // Reduced motion slows the sweep; scoring is by position only.
    startSweep(100 / ((reducedMotion ? STACK_REDUCED_SWEEP_MS : STACK_SWEEP_MS) / 1000));
  }, [reducedMotion, startSweep]);

  const startTrial = useCallback((id: TrialGameId) => {
    clearTimers();
    stopSweep();
    const seed = Math.floor(Math.random() * 0x100000000);
    setActiveTrial(id);
    setTrialResult(null);
    setPhase('trial');
    if (id === 'parkour') {
      const session = createParkourSession(seed);
      parkourSessionRef.current = session;
      setParkourSnap(session ? session.snapshot() : null);
      setTrialFeedback(session
        ? `Checkpoint 1 of ${session.snapshot().checkpoints} · ${session.current()?.site} · `
          + `${session.current()?.name}: ${session.current()?.cue}`
        : '');
    } else if (id === 'obby') {
      const session = createObbySession(seed);
      obbySessionRef.current = session;
      setObbySnap(session ? session.snapshot() : null);
      setTrialFeedback(session
        ? `Stage 1 of ${OBBY_STAGES} over the ${session.current()?.hazard}. `
          + `Checkpoint clues: ${session.current()?.clues.join(' ')}`
        : '');
    } else if (id === 'cards') {
      const session = createCardsSession(seed, { firstTowerLinked });
      cardsSessionRef.current = session;
      setCardsSnap(session ? session.snapshot() : null);
      const snap = session?.snapshot();
      setTrialFeedback(snap
        ? `Trick 1 of ${snap.tricks} · ${snap.trumpLabel} · house leads `
          + `${snap.lead?.glyph} ${snap.lead?.suitLabel} ${snap.lead?.rank}. Play a card.`
          + (firstTowerLinked ? '' : ' The Cipher Echo is only dealt after the first tower is stabilised.')
        : '');
    } else {
      const session = createStackSession(seed);
      stackSessionRef.current = session;
      if (session) startStackDrop(session);
    }
  }, [clearTimers, firstTowerLinked, startStackDrop, stopSweep]);

  const chooseParkour = useCallback((techniqueId: string) => {
    const session = parkourSessionRef.current;
    if (!session) return;
    const result = session.choose(techniqueId);
    if (!result) return;
    if (result.complete) { finishTrial('parkour', session.payload()); return; }
    const snap = session.snapshot();
    setParkourSnap(snap);
    setTrialFeedback(
      (result.tier === 'clean'
        ? `Clean line! +${result.points}, flow streak ${snap.streak}. `
        : result.tier === 'flow'
          ? `Across, but the flow breaks. +${result.points}. `
          : `Stumble — you recover and run on. +${result.points}. `)
      + `Checkpoint ${snap.checkpointIndex + 1} of ${snap.checkpoints} · `
      + `${snap.current?.name}: ${snap.current?.cue} Score ${snap.score}.`,
    );
  }, [finishTrial]);

  const chooseObby = useCallback((platformIndex: number) => {
    const session = obbySessionRef.current;
    if (!session) return;
    const result = session.choose(platformIndex);
    if (!result) return;
    if (result.complete) { finishTrial('obby', session.payload()); return; }
    const snap = session.snapshot();
    setObbySnap(snap);
    setTrialFeedback(result.safe
      ? `True platform! Stage ${snap.stageIndex + 1} of ${snap.stages} over the `
        + `${snap.current?.hazard}. Clues: ${snap.current?.clues.join(' ')} Score ${snap.score}.`
      : `That platform gives way — back to the checkpoint. Falls ${snap.falls} · `
        + `score ${snap.score}. Clues: ${snap.current?.clues.join(' ')}`);
  }, [finishTrial]);

  const playCard = useCallback((cardId: string) => {
    const session = cardsSessionRef.current;
    if (!session) return;
    const result = session.play(cardId);
    if (!result) return;
    if (result.complete) { finishTrial('cards', session.payload()); return; }
    const snap = session.snapshot();
    setCardsSnap(snap);
    setTrialFeedback(
      (result.won ? `Trick won! +${result.points}. ` : 'The house holds that trick. ')
      + `Trick ${snap.trickIndex + 1} of ${snap.tricks} · ${snap.trumpLabel} · house leads `
      + `${snap.lead?.glyph} ${snap.lead?.suitLabel} ${snap.lead?.rank}. `
      + `Tricks won ${snap.tricksWon} · score ${snap.score}.`,
    );
  }, [finishTrial]);

  const dropStack = useCallback(() => {
    const session = stackSessionRef.current;
    if (!session) return;
    const dropMs = performance.now() - stackStartedAtRef.current;
    if (dropMs > STACK_MAX_DROP_MS) {
      startStackDrop(session);
      setTrialFeedback('The block sat unattended — same block, fresh sweep. Press Drop inside the target.');
      return;
    }
    const plan = session.plan();
    const result = session.drop(markerPos.current / 100, dropMs);
    if (!result) {
      setTrialFeedback('Too soon — let the marker travel, then press Drop.');
      return;
    }
    stopSweep();
    if (result.complete) { finishTrial('stack', session.payload()); return; }
    startStackDrop(session);
    setTrialFeedback(
      `Block ${plan?.block}: ${result.tier} +${result.points}. Score ${session.score}. `
      + `Block ${session.blockIndex + 1} of ${STACK_BLOCKS} coming — press Drop inside the target.`,
    );
  }, [finishTrial, startStackDrop, stopSweep]);

  const abandonTrial = useCallback(() => {
    stopSweep();
    clearTimers();
    parkourSessionRef.current = null;
    obbySessionRef.current = null;
    cardsSessionRef.current = null;
    stackSessionRef.current = null;
    setPhase('hub');
  }, [clearTimers, stopSweep]);

  const recordsRefusal = (status: MinigamesCommitStatus): string => (status === 'stale'
    ? 'Another tab or window updated your records, so that was not applied and nothing was overwritten. Records have been refreshed — please try again.'
    : 'Storage unavailable, so that change was not saved or applied. Free up space or leave private mode, then try again.');

  const chooseAttunement = (domain: ElementDomain) => {
    const safe = sanitizeMinigameDomain(domain);
    const status = onChange({ ...bestRef.current, attunement: safe });
    if (status === 'saved') { setAttunement(safe); setHubNotice(''); }
    else setHubNotice(recordsRefusal(status));
  };

  const handleReset = () => {
    if (window.confirm('Reset minigame records? Casts, catches and your best catch on this device will be cleared.')) {
      const status = onChange(resetMinigamesBest());
      if (status === 'saved') { setAttunement('water'); setHubNotice('Minigame records reset on this device.'); }
      else setHubNotice(recordsRefusal(status));
    }
  };

  const bestFish = fishById(best.bestFishId);
  const inGame = ACTIVE_PHASES.includes(phase);
  const actionLabel = phase === 'casting' ? 'Cast!'
    : phase === 'waiting' ? 'Wait for the bite…'
      : phase === 'bite' ? 'Hook it!'
        : 'Reel!';

  return (
    <div className="sleeves-panel-backdrop sleeves-arena-backdrop">
      <UnityBackground context="menu" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sleeves-panel sleeves-arena relative z-10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="minigames-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker">Guild Minigames • Display-Only Trials</div>
            <h2 id="minigames-title" className="sleeves-heading mt-1">
              {phase === 'hub' ? 'Minigames Hub' : phase === 'traverse' ? 'Traverse Yard' : phase.startsWith('lantern') ? 'Lantern Drift Pairs' : phase.startsWith('pulse') ? 'Pylon Pulse Rhythm' : phase.startsWith('stonepath') ? 'Basalt Breaker Trials' : phase.startsWith('wayline') ? 'Wayline Weave' : phase.startsWith('trial') && activeTrial ? (COURSE_TRIALS.find((trial) => trial.id === activeTrial)?.title ?? 'Course Trials') : 'Sleeve Fishing'}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed sleeves-hud-soft">
              {phase === 'hub'
                ? 'Four playable trials, the Wayline Weave survey pastime, the Course Trials, and the Traverse Yard: a living settlement, a BMX & pelican sport course and a voxel build yard. Records stay on this device.'
                : phase === 'traverse'
                  ? 'Three original slices: procedural settlement with perch points and resident routines, a non-canon BMX sport course with a pelican companion, and a voxel blueprint builder. Display-only scores.'
                  : phase.startsWith('lantern')
                  ? 'Flip two lanterns at a time and light all six pairs. Leaving mid-board abandons it.'
                  : phase.startsWith('pulse')
                    ? 'Strike as each of the eight pulses lands. Leaving mid-session abandons it.'
                    : phase.startsWith('stonepath')
                      ? 'Watch each crossing preview, then retrace it from memory. Leaving mid-crossing abandons it.'
                      : phase.startsWith('wayline')
                        ? 'Gather all three waymarks and reach the gate in as few steps as you can. Leaving mid-weave abandons it.'
                        : phase.startsWith('trial')
                          ? 'Course Trials carry no domain tag and reward display-only titles. Leaving mid-trial abandons it.'
                  : 'Time the cast, wait for the bite, then land three reel hits. Leaving mid-cast abandons it.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="sleeves-chip inline-flex items-center gap-1.5">
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Menu
          </button>
        </div>

        <div className="sleeves-arena-summary" role="status" aria-label="Your minigame records">
          <span>
            <Trophy className="h-4 w-4" aria-hidden="true" />{' '}
            {bestFish && best.bestScore > 0
              ? `Best catch: ${bestFish.name} • ${best.bestScore} display pts`
              : 'No catch banked yet'}
          </span>
          <span><Fish className="h-4 w-4" aria-hidden="true" /> {best.catches}/{best.casts} landed</span>
          {bestFish && best.bestScore > 0 && <span>Heaviest best: {best.bestFishKg.toFixed(1)} kg</span>}
        </div>

        {phase === 'hub' && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose your Sleeve attunement">
              <span className="text-xs sleeves-hud-muted">Attunement:</span>
              {DOMAIN_LIST.map((domain) => (
                <button
                  key={domain.id}
                  type="button"
                  aria-pressed={attunement === domain.id}
                  onClick={() => chooseAttunement(domain.id)}
                  className={`sleeves-chip inline-flex items-center gap-1.5 ${attunement === domain.id ? 'sleeves-chip-active' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="sleeves-market-dot"
                    style={{ background: domain.color, color: domain.color }}
                  />
                  {domain.name}
                </button>
              ))}
              <span className="flex-1" />
              <button type="button" onClick={handleReset} className="sleeves-chip inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset records
              </button>
            </div>
            {hubNotice && (
              <p className="mt-2 text-xs leading-relaxed text-amber-200" role="status" aria-live="polite">
                {hubNotice}
              </p>
            )}
            <p className="mt-2 text-[11px] leading-relaxed sleeves-hud-muted">
              Matching a fish&apos;s affinity earns a small display-point bonus. The four Sleeve
              domains are Wind, Water, Earth and Fire — Cipher is a distinct ally, not a domain,
              so she is never selectable here.
            </p>

            <ul className="sleeves-arena-rungs">
              {MINIGAME_SLOTS.map((slot) => (
                <li
                  key={slot.id}
                  className={`sleeves-row sleeves-arena-rung ${slot.status === 'locked' ? 'sleeves-arena-locked' : 'sleeves-arena-current'}`}
                >
                  <span className="sleeves-arena-rung-no" aria-hidden="true">
                    {slot.status === 'playable'
                      ? (slot.id === 'lantern-drift-pairs'
                        ? <Sparkles className="mx-auto h-6 w-6" />
                        : <Fish className="mx-auto h-6 w-6" />)
                      : <Lock className="mx-auto h-6 w-6" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold sleeves-hud-text">{slot.title}</span>
                    <span className="block text-xs sleeves-hud-soft">{slot.blurb}</span>
                    {slot.status === 'locked' && (
                      <span className="block text-xs text-cyan-200">{slot.lockHint}</span>
                    )}
                  </span>
                  {slot.status === 'playable' ? (
                    <button
                      type="button"
                      onClick={slot.id === 'lantern-drift-pairs' ? startLantern : slot.id === 'pylon-pulse-rhythm' ? startPulse : slot.id === 'basalt-breaker-trials' ? startStonepath : startCast}
                      className="sleeves-chip sleeves-chip-active sleeves-arena-challenge inline-flex items-center gap-1.5"
                    >
                      <Waves className="h-3.5 w-3.5" aria-hidden="true" /> Play
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="sleeves-chip sleeves-arena-challenge inline-flex items-center gap-1.5"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Locked
                    </button>
                  )}
                </li>
              ))}
              <li className="sleeves-row sleeves-arena-rung sleeves-arena-current">
                <span className="sleeves-arena-rung-no" aria-hidden="true">
                  <Sparkles className="mx-auto h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    Wayline Weave · Guild Survey
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    Walk the survey stones from start to gate, gather all three waymarks,
                    never cross an ash seam, and keep the route short. No domain tag —
                    a Guild pastime. Display-only titles.
                    {waylineRecord.bestScore !== null
                      ? ` Personal best ${waylineRecord.bestScore} of ${WAYLINE_MAX_SCORE}.`
                      : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={startWayline}
                  className="sleeves-chip sleeves-chip-active sleeves-arena-challenge inline-flex items-center gap-1.5"
                >
                  <Waves className="h-3.5 w-3.5" aria-hidden="true" /> Play
                </button>
              </li>

              {COURSE_TRIALS.map((trial) => (
                <li
                  key={trial.id}
                  className="sleeves-row sleeves-arena-rung sleeves-arena-current"
                >
                  <span className="sleeves-arena-rung-no" aria-hidden="true">
                    <Sparkles className="mx-auto h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold sleeves-hud-text">
                      {trial.title} · {trial.subtitle}
                    </span>
                    <span className="block text-xs sleeves-hud-soft">
                      {trial.desc}
                      {trialRecord[trial.id].bestScore !== null
                        ? ` Personal best ${trialRecord[trial.id].bestScore} of ${trial.maxScore}.`
                        : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => startTrial(trial.id)}
                    className="sleeves-chip sleeves-chip-active sleeves-arena-challenge inline-flex items-center gap-1.5"
                  >
                    <Waves className="h-3.5 w-3.5" aria-hidden="true" /> Play
                  </button>
                </li>
              ))}
              <li className="sleeves-row sleeves-arena-rung sleeves-arena-current">
                <span className="sleeves-arena-rung-no" aria-hidden="true">
                  <Sparkles className="mx-auto h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold sleeves-hud-text">
                    Traverse Yard · Settlement, BMX &amp; Voxel
                  </span>
                  <span className="block text-xs sleeves-hud-soft">
                    Walk a procedural settlement where residents keep daily routines and
                    birds claim roof perches, ride a non-canon BMX sport course while a
                    pelican scouts your rings, then build voxel blueprints block by block.
                    Touch, keyboard and controller. Display-only scores.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPhase('traverse')}
                  className="sleeves-chip sleeves-chip-active sleeves-arena-challenge inline-flex items-center gap-1.5"
                >
                  <Waves className="h-3.5 w-3.5" aria-hidden="true" /> Play
                </button>
              </li>
            </ul>
            <ExpeditionStampCard />
          </>
        )}

        {phase === 'traverse' && (
          <TraverseYard
            reducedMotion={reducedMotion}
            onClose={() => setPhase('hub')}
            onReturnToGuild={onReturnToGuild}
            heroName={heroName}
            attunement={attunement}
            slotsState={slotsState}
            guestInputRef={guestInputRef}
            muted={muted}
            shellPaused={shellPaused}
            sharedBest={{ bmx: best.traverseBmxBest, voxel: best.traverseVoxelBest, slices: best.traverseSlices }}
            onResult={(slice, score, completed) => {
              const next = recordTraverseResult(bestRef.current, { slice, score, completed });
              if (JSON.stringify(next) !== JSON.stringify(bestRef.current)) onChange(next);
            }}
            onOpenSettings={onOpenSettings}
            onExitToTitle={onExitToTitle}
          />
        )}

        {inGame && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {feedback}
            </p>
            {(phase === 'casting' || phase === 'reeling') && (
              <div
                className="sleeves-minigames-bar"
                role="img"
                aria-label={phase === 'casting'
                  ? 'Cast power meter sweeping back and forth. Press Cast to lock the power.'
                  : `Reel meter. Press Reel when the marker crosses the glowing zone. ${hits} of ${REEL_HITS_NEEDED} hits landed.`}
              >
                {phase === 'casting' && (
                  <>
                    <span className="sleeves-minigames-zone sleeves-minigames-zone-current" style={{ left: '40%', width: '35%' }} />
                    <span className="sleeves-minigames-zone sleeves-minigames-zone-deep" style={{ left: '75%', width: '25%' }} />
                  </>
                )}
                {phase === 'reeling' && (
                  <span
                    className="sleeves-minigames-zone sleeves-minigames-zone-reel"
                    style={{ left: `${reelCentre - reelWidth / 2}%`, width: `${reelWidth}%` }}
                  />
                )}
                <div ref={markerRef} className="sleeves-minigames-marker" style={{ left: '0%' }} />
              </div>
            )}
            {phase === 'casting' && (
              <div className="sleeves-minigames-scale" aria-hidden="true">
                <span>Shallows</span><span>Sleeve Current</span><span>Deep Mist</span>
              </div>
            )}
            {phase === 'reeling' && (
              <p className="sleeves-minigames-pips" aria-hidden="true">
                {'●'.repeat(hits)}{'○'.repeat(Math.max(0, REEL_HITS_NEEDED - hits))}
                {misses > 0 && <span className="sleeves-minigames-strain"> line straining!</span>}
              </p>
            )}
            {(phase === 'waiting' || phase === 'bite') && (
              <div className={`sleeves-minigames-water ${phase === 'bite' ? 'sleeves-minigames-bite' : ''}`} aria-hidden="true">
                <Waves className="h-8 w-8" />
                <span>{phase === 'bite' ? '!' : `Fishing the ${CAST_ZONE_LABEL[zone]}…`}</span>
              </div>
            )}
            <button
              ref={actionRef}
              type="button"
              onPointerDown={(e) => { e.preventDefault(); handleAction(); }}
              onKeyDown={(e) => {
                if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  handleAction();
                }
              }}
              className="sleeves-chip sleeves-chip-active sleeves-minigames-action"
            >
              {actionLabel}
            </button>
            <p className="text-[11px] sleeves-hud-muted">
              Press Space, Enter, or tap the button. Timing is everything.
            </p>
          </div>
        )}

        {phase === 'lantern' && lanternSnap && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {lanternFeedback}
            </p>
            <p className="text-[11px] sleeves-hud-muted" role="status">
              {lanternSnap.matchedPairs} of {LANTERN_PAIR_COUNT} pairs lit ·{' '}
              {lanternSnap.mismatches} mismatches · score {lanternSnap.score} of {LANTERN_MAX_SCORE}
              {lanternRecord.bestScore !== null
                ? ` · personal best ${lanternRecord.bestScore}` : ''}
            </p>
            <div className="sleeves-lantern-grid" role="group" aria-label="Lantern Drift board: twelve lanterns">
              {lanternSnap.cards.map((card) => (
                <button
                  key={card.index}
                  type="button"
                  disabled={card.state === 'matched'}
                  aria-pressed={card.state !== 'face-down'}
                  aria-label={card.state === 'face-down'
                    ? `Lantern ${card.index + 1} of 12, face down. Flip it.`
                    : `Lantern ${card.index + 1} of 12, ${card.name}, ${card.state === 'matched' ? 'pair lit' : 'face up'}.`}
                  onClick={() => flipLantern(card.index)}
                  className={`sleeves-lantern-card sleeves-lantern-${card.state}`}
                >
                  {card.glyph ?? '✧'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startLantern} className="sleeves-chip inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart board
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Abandon board
              </button>
            </div>
          </div>
        )}

        {phase === 'lantern-result' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status">{lanternResult}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startLantern} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Drift again
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Back to hub
              </button>
            </div>
          </div>
        )}

        {phase === 'pulse' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {pulseFeedback}
            </p>
            <div
              className={`sleeves-pulse-flash ${pulseLit ? 'sleeves-pulse-lit' : ''}`}
              aria-hidden="true"
            >
              ◉
            </div>
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); strikePulse(); }}
              onKeyDown={(e) => {
                if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  strikePulse();
                }
              }}
              className="sleeves-chip sleeves-chip-active sleeves-minigames-action"
            >
              Strike!
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { pulseSessionRef.current = null; clearTimers(); setPhase('hub'); }}
                className="sleeves-chip inline-flex items-center gap-1.5"
              >
                Abandon session
              </button>
              {pulseRecord.bestScore !== null && (
                <span className="text-[11px] sleeves-hud-muted">
                  Personal best {pulseRecord.bestScore} of {PULSE_MAX_SCORE}
                </span>
              )}
            </div>
          </div>
        )}

        {phase === 'pulse-result' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status">{pulseResult}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startPulse} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Ring again
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Back to hub
              </button>
            </div>
          </div>
        )}

        {phase === 'stonepath' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {stonepathFeedback}
            </p>
            <div className="sleeves-stonepath-grid" role="group" aria-label="Basalt Breaker Trials stones: Basalt, Slate, Quartz and Flint">
              {STONEPATH_STONES.map((stone) => (
                <button
                  key={stone.id}
                  type="button"
                  disabled={stonepathPreviewing}
                  aria-label={stonepathPreviewing
                    ? `${stone.name} stone`
                    : `Step on the ${stone.name} stone`}
                  onClick={() => stepStonepath(stone.id)}
                  className={`sleeves-stonepath-stone${stonepathLit === stone.id ? ' sleeves-stonepath-preview' : ''}${stonepathCracked === stone.id ? ' sleeves-stonepath-cracked' : ''}`}
                >
                  {stone.glyph} {stone.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startStonepath} className="sleeves-chip inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart path
              </button>
              <button
                type="button"
                onClick={() => { stonepathSessionRef.current = null; clearTimers(); setPhase('hub'); }}
                className="sleeves-chip inline-flex items-center gap-1.5"
              >
                Abandon crossing
              </button>
              {stonepathRecord.bestScore !== null && (
                <span className="text-[11px] sleeves-hud-muted">
                  Personal best {stonepathRecord.bestScore} of {STONEPATH_MAX_SCORE}
                </span>
              )}
            </div>
          </div>
        )}

        {phase === 'stonepath-result' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status">{stonepathResult}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startStonepath} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Cross again
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Back to hub
              </button>
            </div>
          </div>
        )}

        {phase === 'wayline' && waylineSnap && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {waylineFeedback}
            </p>
            <p className="text-[11px] sleeves-hud-muted" role="status">
              {waylineSnap.waymarksFound} of {WAYLINE_WAYMARK_COUNT} waymarks gathered ·{' '}
              {waylineSnap.steps} steps · shortest true route {waylineSnap.optimalSteps} ·{' '}
              score {waylineSnap.score} of {WAYLINE_MAX_SCORE}
              {waylineRecord.bestScore !== null
                ? ` · personal best ${waylineRecord.bestScore}` : ''}
            </p>
            <div
              className="sleeves-wayline-grid"
              role="group"
              aria-label="Wayline Weave survey board: twenty stones, three waymarks, four ash seams"
            >
              {waylineSnap.cells.map((cell) => {
                const glyph = cell.current ? '◆'
                  : cell.kind === 'start' ? '◎'
                    : cell.kind === 'gate' ? '⌂'
                      : cell.kind === 'seam' ? '✕'
                        : cell.kind === 'waymark' ? '✦'
                          : cell.kind === 'waymark-found' ? '✧' : '·';
                const label = cell.kind === 'start' ? 'start stone'
                  : cell.kind === 'gate' ? 'gate stone'
                    : cell.kind === 'seam' ? 'ash seam, cannot cross'
                      : cell.kind === 'waymark' ? 'waymark, gather it'
                        : cell.kind === 'waymark-found' ? 'waymark gathered' : 'survey stone';
                return (
                  <button
                    key={cell.index}
                    type="button"
                    disabled={!cell.reachable}
                    aria-label={`Stone ${cell.index + 1} of 20, ${label}${cell.current ? ', you are here' : ''}${cell.reachable ? '. Step here.' : '.'}`}
                    onClick={() => stepWayline(cell.index)}
                    className={`sleeves-wayline-cell sleeves-wayline-${cell.kind}${cell.current ? ' sleeves-wayline-current' : ''}${cell.visited ? ' sleeves-wayline-visited' : ''}${cell.reachable ? ' sleeves-wayline-reachable' : ''}`}
                  >
                    {glyph}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startWayline} className="sleeves-chip inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart weave
              </button>
              <button
                type="button"
                onClick={() => { waylineSessionRef.current = null; setWaylineSnap(null); setPhase('hub'); }}
                className="sleeves-chip inline-flex items-center gap-1.5"
              >
                Abandon weave
              </button>
            </div>
          </div>
        )}

        {phase === 'wayline-result' && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status">{waylineResult}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={startWayline} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Weave again
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Back to hub
              </button>
            </div>
          </div>
        )}


        {phase === 'trial' && activeTrial && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status" aria-live="polite">
              {trialFeedback}
            </p>
            {activeTrial === 'parkour' && parkourSnap && (
              <>
                <p className="text-[11px] sleeves-hud-muted" role="status">
                  Checkpoint {parkourSnap.checkpointIndex + 1} of {parkourSnap.checkpoints} ·{' '}
                  {parkourSnap.current?.site} · score {parkourSnap.score} · flow streak {parkourSnap.streak}
                  {trialRecord.parkour.bestScore !== null
                    ? ` · personal best ${trialRecord.parkour.bestScore}` : ''}
                </p>
                <div className="sleeves-trial-grid" role="group" aria-label="Parkour techniques: Vault, Mantle, Wall-Run and Slide">
                  {PARKOUR_TECHNIQUES.map((technique) => (
                    <button
                      key={technique.id}
                      type="button"
                      aria-label={`${technique.label} past the ${parkourSnap.current?.name}`}
                      onClick={() => chooseParkour(technique.id)}
                      className="sleeves-trial-choice"
                    >
                      {technique.glyph} {technique.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {activeTrial === 'obby' && obbySnap && (
              <>
                <p className="text-[11px] sleeves-hud-muted" role="status">
                  Stage {obbySnap.stageIndex + 1} of {obbySnap.stages} · falls {obbySnap.falls} ·{' '}
                  score {obbySnap.score}
                  {trialRecord.obby.bestScore !== null
                    ? ` · personal best ${trialRecord.obby.bestScore}` : ''}
                </p>
                <div className="sleeves-trial-grid" role="group" aria-label="Mistfall Obby platforms">
                  {obbySnap.current?.platforms.map((platform) => (
                    <button
                      key={platform.index}
                      type="button"
                      aria-label={`Platform ${platform.index + 1}: ${platform.materialLabel} with ${platform.runes} rune${platform.runes === 1 ? '' : 's'}. Step here.`}
                      onClick={() => chooseObby(platform.index)}
                      className="sleeves-trial-choice"
                    >
                      {platform.materialLabel} · {'✦'.repeat(platform.runes)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {activeTrial === 'cards' && cardsSnap && (
              <>
                <p className="text-[11px] sleeves-hud-muted" role="status">
                  Trick {cardsSnap.trickIndex + 1} of {cardsSnap.tricks} · {cardsSnap.trumpLabel} ·{' '}
                  tricks won {cardsSnap.tricksWon} · score {cardsSnap.score}
                  {trialRecord.cards.bestScore !== null
                    ? ` · personal best ${trialRecord.cards.bestScore}` : ''}
                </p>
                <div className="sleeves-trial-grid" role="group" aria-label="Your Tower Sigils hand">
                  {cardsSnap.hand.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      aria-label={card.cipher
                        ? 'Play the Cipher Echo, wild trump rank 8'
                        : `Play ${card.suitLabel} ${card.rank}`}
                      onClick={() => playCard(card.id)}
                      className="sleeves-trial-choice"
                    >
                      {card.glyph} {card.suitLabel} {card.rank}
                    </button>
                  ))}
                </div>
              </>
            )}
            {activeTrial === 'stack' && stackSnap && (
              <>
                <div
                  className="sleeves-minigames-bar"
                  role="img"
                  aria-label={`Pylon Stack target. Press Drop when the marker crosses the glowing zone. Block ${stackSnap.blockIndex + 1} of ${stackSnap.blocks}.`}
                >
                  {stackSnap.plan && (
                    <span
                      className="sleeves-minigames-zone sleeves-minigames-zone-reel"
                      style={{
                        left: `${(stackSnap.plan.center - stackSnap.plan.width / 2) * 100}%`,
                        width: `${stackSnap.plan.width * 100}%`,
                      }}
                    />
                  )}
                  <div ref={markerRef} className="sleeves-minigames-marker" style={{ left: '0%' }} />
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => { e.preventDefault(); dropStack(); }}
                  onKeyDown={(e) => {
                    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
                      e.preventDefault();
                      dropStack();
                    }
                  }}
                  className="sleeves-chip sleeves-chip-active sleeves-minigames-action"
                >
                  Drop!
                </button>
              </>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => startTrial(activeTrial)} className="sleeves-chip inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart trial
              </button>
              <button type="button" onClick={abandonTrial} className="sleeves-chip inline-flex items-center gap-1.5">
                Abandon trial
              </button>
            </div>
          </div>
        )}

        {phase === 'trial-result' && activeTrial && (
          <div className="sleeves-minigames-stage">
            <p className="sleeves-minigames-feedback" role="status">{trialResult}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => startTrial(activeTrial)} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Trial again
              </button>
              <button type="button" onClick={() => setPhase('hub')} className="sleeves-chip inline-flex items-center gap-1.5">
                Back to hub
              </button>
            </div>
          </div>
        )}

        {phase === 'result' && result && (
          <div className="sleeves-minigames-stage">
            <div className="sleeves-bossrush-results" role="status" aria-label="Cast result">
              {result.caught && result.fish ? (
                <>
                  <span className="sleeves-bossrush-rank" aria-label={`Grade ${catchGrade(result.score)}`}>
                    {catchGrade(result.score)}
                  </span>
                  <span>
                    <Fish className="h-4 w-4" aria-hidden="true" /> {result.fish.name}
                    {' '}• {result.kg.toFixed(1)} kg • {result.fish.rarity}
                  </span>
                  <span>{result.score} display pts</span>
                  {result.isNewBest && (
                    <span><strong className="sleeves-bossrush-pb">New best catch!</strong></span>
                  )}
                </>
              ) : (
                <span>{result.fish ? `The ${result.fish.name} got away.` : 'No catch this cast.'}</span>
              )}
            </div>
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed sleeves-hud-soft">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              {result.message}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={startCast}
                className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1.5"
              >
                <Waves className="h-3.5 w-3.5" aria-hidden="true" /> Cast again
              </button>
              <button
                type="button"
                onClick={() => setPhase('hub')}
                className="sleeves-chip inline-flex items-center gap-1.5"
              >
                Back to hub
              </button>
            </div>
          </div>
        )}

        <p className="mt-3 text-[11px] leading-relaxed sleeves-hud-muted">
          Display points and catch records are kept on this device only — they grant nothing and
          never convert to credits or any paid balance.
        </p>
      </div>
    </div>
  );
};
