import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Fish, Home, Lock, RotateCcw, Sparkles, Trophy, Waves } from 'lucide-react';
import { DOMAIN_LIST } from '../game/canon';
import type { ElementDomain } from '../types/game';
import {
  CAST_ZONE_LABEL, MINIGAME_SLOTS, REEL_HITS_NEEDED, REEL_MISSES_ALLOWED,
  castZoneForPower, catchGrade, fishById, judgeReel, pickFish,
  recordFishingOutcome, reelZoneWidth, resetMinigamesBest, rollFishKg,
  sanitizeMinigameDomain, scoreCatch,
  type CastZone, type FishDef, type MinigamesBest, type ReelJudgement,
} from '../game/minigames';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface MinigamesHubProps {
  best: MinigamesBest;
  /** Persist the next records state (App owns setState + localStorage). */
  onChange: (next: MinigamesBest) => void;
  /** Presentation reduced-motion setting: slower sweeps, longer bite window. */
  reducedMotion: boolean;
  onClose: () => void;
}

type Phase = 'hub' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'result';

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
 * (Sleeve Fishing playable, the rest original locked shell slots) and the
 * fishing timing game itself — cast power sweep, bite wait, three reel
 * hits. Original code written for this project; display-only rewards.
 *
 * Attunement choices come from DOMAIN_LIST (Wind, Water, Earth, Fire).
 * Cipher is a distinct ally, not a domain, and is never selectable here.
 */
export const MinigamesHub: React.FC<MinigamesHubProps> = ({
  best, onChange, reducedMotion, onClose,
}) => {
  const [phase, setPhase] = useState<Phase>('hub');
  const [attunement, setAttunement] = useState<ElementDomain>(
    () => sanitizeMinigameDomain(best.attunement),
  );
  const [feedback, setFeedback] = useState('');
  const [result, setResult] = useState<CastResult | null>(null);
  const [zone, setZone] = useState<CastZone>('shallows');
  const [reelCentre, setReelCentre] = useState(50);
  const [reelWidth, setReelWidth] = useState(30);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);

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
      onChange(recorded.best);
      cast = { ...cast, isNewBest: recorded.isNewBest };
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

  const chooseAttunement = (domain: ElementDomain) => {
    const safe = sanitizeMinigameDomain(domain);
    setAttunement(safe);
    onChange({ ...bestRef.current, attunement: safe });
  };

  const handleReset = () => {
    if (window.confirm('Reset minigame records? Casts, catches and your best catch on this device will be cleared.')) {
      onChange(resetMinigamesBest());
      setAttunement('water');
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
              {phase === 'hub' ? 'Minigames Hub' : 'Sleeve Fishing'}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-300">
              {phase === 'hub'
                ? 'One playable trial and locked shell slots for trials still to come. Records stay on this device.'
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
              <span className="text-xs text-zinc-400">Attunement:</span>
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
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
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
                      ? <Fish className="mx-auto h-6 w-6" />
                      : <Lock className="mx-auto h-6 w-6" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-white">{slot.title}</span>
                    <span className="block text-xs text-zinc-300">{slot.blurb}</span>
                    {slot.status === 'locked' && (
                      <span className="block text-xs text-cyan-200">{slot.lockHint}</span>
                    )}
                  </span>
                  {slot.status === 'playable' ? (
                    <button
                      type="button"
                      onClick={startCast}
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
            </ul>
          </>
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
            <p className="text-[11px] text-zinc-400">
              Press Space, Enter, or tap the button. Timing is everything.
            </p>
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
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-zinc-300">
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

        <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">
          Display points and catch records are kept on this device only — they grant nothing and
          never convert to credits or any paid balance.
        </p>
      </div>
    </div>
  );
};
