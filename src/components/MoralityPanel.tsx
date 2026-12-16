import React, { useEffect, useState } from 'react';
import {
  kaelTemptationOffer, loadMoralityState, moralityUiView, nextMoralityBeat,
  resolveKaelTemptation, resolveMoralityBeat, saveMoralityState,
  type MoralityState,
} from '../game/morality';
import {
  FINAL_OFFER_SCENE, resolveFinalEnding, type FinalChoice,
} from '../game/endingScenes';
import type { StoryScene as StorySceneDef } from '../game/storyScenes';
import { buttonPrompt, detectControllerFamily } from '../game/controllerGlyphs';

// Universal morality UI (identical rows/meter/choices in The-5-Sleeves-3D):
// deeds and choices, never a selectable Dark/Cipher identity. Dark is
// Kael's alone, Cipher Ajaye's alone — both spirits turned AI.
export const MoralityPanel: React.FC<{
  /** Finale is gated on Tower 01 stabilised (endingScenes.ts). */
  towerStabilized?: boolean;
  /** Play a finale/ending scene through the story-scene staging. */
  onPlayScene?: (scene: StorySceneDef) => void;
}> = ({ towerStabilized = false, onPlayScene }) => {
  const storage = typeof localStorage !== 'undefined' ? localStorage : null;
  const [state, setState] = useState<MoralityState>(() => loadMoralityState(storage));
  const [notice, setNotice] = useState('');
  const [journalOpen, setJournalOpen] = useState(false);
  const [region, setRegion] = useState('centre');
  const [padId, setPadId] = useState('');
  useEffect(() => {
    const refreshPad = () => {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
      setPadId(pad?.id ?? '');
    };
    refreshPad();
    window.addEventListener('gamepadconnected', refreshPad);
    window.addEventListener('gamepaddisconnected', refreshPad);
    return () => {
      window.removeEventListener('gamepadconnected', refreshPad);
      window.removeEventListener('gamepaddisconnected', refreshPad);
    };
  }, []);
  const view = moralityUiView(state, { region });
  const nextBeat = nextMoralityBeat(state);
  const nextChoice = nextBeat?.choice ?? null;
  const offer = kaelTemptationOffer(state, 'pause-offer');
  const journal = view.journal;
  // Menu confirm is standard-mapping button 0; glyph always + label.
  const confirmPrompt = buttonPrompt(detectControllerFamily(padId), 0);
  const confirmLabel = confirmPrompt.glyph === confirmPrompt.name
    ? `${confirmPrompt.name} — Select`
    : `${confirmPrompt.glyph} (${confirmPrompt.name}) — Select`;

  const commit = (next: MoralityState, message: string) => {
    setState(saveMoralityState(storage, next));
    setNotice(message);
    // Instant restore: a light deed/choice (or refusing Kael) that
    // restored spirit consent pays waiting quest spirit bonuses now,
    // exactly once; dark choices pay nothing. In-game credits only.
    // Dynamic import keeps the campaign/wiring code out of the main
    // chunk (this panel is statically loaded); the claim itself is
    // synchronous once the already-cached chunk resolves.
    void import('../game/portedWiring')
      .then(({ restoreWaitingQuestBonusesAfterDeed }) => {
        const restored = restoreWaitingQuestBonusesAfterDeed(storage);
        if (restored.notice) {
          setNotice((prev) => (prev ? `${prev} ${restored.notice}` : restored.notice!));
        }
      })
      .catch(() => { /* panel-open/next-advance backstop still claims */ });
  };

  const finale = (finalChoice: FinalChoice | null) => {
    const result = resolveFinalEnding(state, {
      finalChoice, towerStabilized, at: Date.now(),
    });
    if (!result.ok || !result.ending) {
      setNotice('The finale opens once Tower 01 is stabilised — deeds until then decide it.');
      return;
    }
    commit(result.state,
      `Ending recorded: ${result.ending.label}. ${result.ending.epilogue}`);
    if (result.scene && onPlayScene) onPlayScene(result.scene);
  };

  return (
    <section aria-labelledby="morality-title" className="space-y-3 text-xs sleeves-hud-text">
      <div>
        <p className="sleeves-kicker">{view.kicker}</p>
        <h3 id="morality-title" className="text-base font-bold sleeves-hud-text">{view.title}</h3>
        <p className="mt-1 text-[11px] sleeves-hud-muted">{view.canonLine}</p>
      </div>
      <div
        role="meter"
        aria-label={view.ariaLabel}
        aria-valuemin={view.meterMin}
        aria-valuemax={view.meterMax}
        aria-valuenow={view.score}
        aria-valuetext={`${view.bandLabel}, ${view.score}`}
        className="h-3 overflow-hidden rounded-full border border-cyan-400/40 sleeves-hud-inset"
      >
        <div
          className="h-full sleeves-hud-morality-gradient"
          style={{ width: `${view.meterPercent}%` }}
        />
      </div>
      <p className="text-[11px] sleeves-hud-muted">
        Dark deeds ← {view.bandLabel} ({view.score > 0 ? '+' : ''}{view.score}) → Light deeds
      </p>
      <dl className="space-y-1.5">
        {view.rows.map((row) => (
          <div key={row.id} className="flex flex-wrap justify-between gap-2 rounded-lg border sleeves-hud-border sleeves-hud-inset-soft px-2.5 py-1.5">
            <dt className="font-bold sleeves-hud-soft">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      {/* Blueprint A region reactions: preview how each settlement branch
          receives this band. Display only — selecting a region records
          no deed, moves no credits and travels nowhere. Native 44px
          buttons for touch/mouse/keyboard/controller confirm. */}
      <div className="rounded-xl border border-cyan-400/30 sleeves-hud-inset p-3" role="group" aria-label="Blueprint A region reactions">
        <p className="text-[11px] sleeves-hud-muted">
          Blueprint A settlements (r2300, centre 0,0) — how each region receives you.
          Preview only: no deed is recorded. Tap, click, Enter or {confirmLabel}.
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {view.regionReactions.map((row) => (
            <button
              key={row.region}
              type="button"
              className="sleeves-chip text-xs"
              style={{ minHeight: view.minTargetPx }}
              data-morality-region={row.region}
              aria-pressed={region === row.region}
              onClick={() => setRegion(row.region)}
            >
              {row.regionLabel} ({row.anchor.x}, {row.anchor.z})
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] sleeves-hud-soft" role="status" aria-live="polite">
          {view.standing.worldReaction} NPCs: {view.standing.npcDisposition}; they will
          still trade (settlement buy ×{view.standing.priceMultiplier}). Dark is a region,
          never a domain — its spirit-AI stays Kael-only; Cipher stays Ajaye-only.
        </p>
      </div>

      {/* Deed journal (parity with Fighting/Playfield): latest deeds
          label/delta/source/lean, exact counts, cap honesty. Native
          44px button toggle for touch/mouse/keyboard/controller. */}
      <div className="rounded-xl border border-amber-400/30 sleeves-hud-inset p-3">
        <button
          type="button"
          className="sleeves-chip w-full text-left text-xs"
          style={{ minHeight: view.minTargetPx }}
          data-morality-journal-summary
          aria-expanded={journalOpen}
          aria-controls="morality-journal-region"
          aria-label={`Deed journal, ${journal.lightDeeds} light deeds, ${journal.darkDeeds} dark deeds`}
          onClick={() => setJournalOpen((open) => !open)}
        >
          Deed journal · {journal.lightDeeds} light · {journal.darkDeeds} dark
          {journal.neutralDeeds ? ` · ${journal.neutralDeeds} neutral` : ''}
          {journal.lastActionLabel ? ` · last: ${journal.lastActionLabel}` : ''}
          {` — Tap, click, Enter or ${confirmLabel} to ${journalOpen ? 'close' : 'open'}`}
        </button>
        {journalOpen && (
          <div id="morality-journal-region" data-morality-journal role="region" aria-label="Deed journal">
            {journal.isEmpty ? (
              <p className="mt-2 text-[11px] sleeves-hud-muted">
                No deeds recorded yet — mercy, gifts, quests, choices and conduct
                will appear here with the reason the meter moved.
              </p>
            ) : (
              <>
                <ul className="mt-2 space-y-1" aria-label="Recent morality deeds, newest first">
                  {journal.entries.map((entry, index) => (
                    <li
                      key={`${entry.action}-${index}`}
                      data-morality-deed={entry.action}
                      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-amber-400/20 py-1.5"
                      style={{ minHeight: view.minTargetPx }}
                    >
                      <strong className="sleeves-hud-text">{entry.label}</strong>
                      <span className="font-bold text-amber-200">{entry.signedDelta} morality</span>
                      <small className="basis-full sleeves-hud-muted">
                        {entry.source} · {entry.category} · {entry.lean} lean ·
                        confirmed receipt, counted once
                      </small>
                    </li>
                  ))}
                </ul>
                {journal.breakdown.length > 0 && (
                  <p className="mt-2 text-[11px] sleeves-hud-muted">
                    {journal.breakdownRetainedOnly
                      ? 'In retained journal: '
                      : 'All recorded: '}
                    {journal.breakdown.map((row) => `${row.label} ×${row.count}`).join(' · ')}
                    {journal.breakdownRetainedOnly
                      ? ` · ${journal.archivedDeeds} older deeds are kept in totals only (breakdown not retained)`
                      : ''}
                  </p>
                )}
              </>
            )}
            <p className="mt-2 text-[11px] leading-relaxed sleeves-hud-muted">
              Showing latest {journal.shown} of {journal.totalDeeds} recorded deeds.
              The journal keeps the latest {journal.historyCap}; the exactly-once
              receipt ledger keeps up to {journal.seenCap} receipts, so a replayed
              receipt never counts twice. No receipt ids or timestamps are shown —
              newest first is recording order. Deeds move morality only: never
              credits or a paid balance, no power, and no Dark/Cipher holder state
              (Dark is Kael-only, Cipher is Ajaye-only).
            </p>
          </div>
        )}
      </div>
      {nextChoice && (
        <div className="rounded-xl border border-cyan-400/30 sleeves-hud-inset p-3">
          <div className="font-bold text-cyan-200">{nextBeat?.beat.title ?? nextChoice.title}</div>
          <p className="mt-0.5 text-[11px] italic sleeves-hud-muted">{nextBeat?.beat.setting}</p>
          <div className="mt-2 space-y-1.5" aria-label="Anime beat dialogue">
            {nextBeat?.beat.panels.map((panel, index) => (
              <p key={`${panel.speaker}-${index}`} className="rounded-lg border sleeves-hud-border sleeves-hud-inset px-2.5 py-1.5 text-[11px]">
                <span className="font-bold uppercase tracking-wider text-amber-200">{panel.shot}</span>
                {' · '}<strong className="sleeves-hud-text">{panel.speaker}:</strong> {panel.line}
              </p>
            ))}
          </div>
          <p className="mt-2 text-[11px] sleeves-hud-muted">{nextChoice.prompt}</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {nextChoice.options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="sleeves-chip text-left text-xs"
                style={{ minHeight: view.minTargetPx }}
                onClick={() => {
                  const result = nextBeat
                    ? resolveMoralityBeat(state, nextBeat.beat.id, option.id, { at: Date.now() })
                    : null;
                  if (result?.ok) commit(result.state, option.consequence);
                }}
              >
                {option.label} ({option.delta > 0 ? '+' : ''}{option.delta})
              </button>
            ))}
          </div>
        </div>
      )}
      {offer && (
        <div className="rounded-xl border border-rose-400/40 sleeves-hud-inset p-3" role="group" aria-label={offer.title}>
          <div className="font-bold text-rose-200">{offer.title}</div>
          <p className="mt-0.5 text-[11px] sleeves-hud-soft">{offer.line}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              className="sleeves-chip text-xs"
              style={{ minHeight: view.minTargetPx }}
              onClick={() => {
                const result = resolveKaelTemptation(state, offer.beatId, false, { at: Date.now() });
                if (result.ok) commit(result.state, 'You refuse Kael. Dark stays his; the road stays yours.');
              }}
            >
              Refuse Kael (+{offer.refuseDelta})
            </button>
            <button
              type="button"
              className="sleeves-chip text-xs"
              style={{ minHeight: view.minTargetPx }}
              onClick={() => {
                const result = resolveKaelTemptation(state, offer.beatId, true, { at: Date.now() });
                if (result.ok) commit(result.state, "Bargain accepted. Dark stays Kael's — the debt is yours.");
              }}
            >
              Accept the bargain ({offer.acceptDelta})
            </button>
          </div>
        </div>
      )}
      <div className="rounded-xl border border-amber-400/40 sleeves-hud-inset p-3" role="group" aria-label="Finale">
        <div className="font-bold text-amber-200">Finale — Kael’s final offer</div>
        <p className="mt-0.5 text-[11px] sleeves-hud-soft">
          {state.endingId
            ? 'Your ending is recorded and final. Replay its scene any time; later deeds do not rewrite it.'
            : towerStabilized
              ? 'Tower 01 is holding. Kael makes his last offer: accept the bargain, or refuse and let your deeds decide the ending. Dark stays Kael’s either way; Cipher stays Ajaye’s.'
              : 'Locked until Tower 01 is stabilised. Your deeds and choices until then decide which ending waits.'}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {onPlayScene && (
            <button
              type="button"
              className="sleeves-chip text-xs"
              style={{ minHeight: view.minTargetPx }}
              disabled={!towerStabilized}
              onClick={() => onPlayScene(FINAL_OFFER_SCENE)}
            >
              Watch Kael’s final offer
            </button>
          )}
          {state.endingId ? (
            <button
              type="button"
              className="sleeves-chip text-xs"
              style={{ minHeight: view.minTargetPx }}
              onClick={() => finale(null)}
            >
              Replay ending scene
            </button>
          ) : (
            <>
              <button
                type="button"
                className="sleeves-chip text-xs"
                style={{ minHeight: view.minTargetPx }}
                disabled={!towerStabilized}
                onClick={() => finale('refuse-kael')}
              >
                Refuse Kael — resolve ending
              </button>
              <button
                type="button"
                className="sleeves-chip text-xs"
                style={{ minHeight: view.minTargetPx }}
                disabled={!towerStabilized}
                onClick={() => finale('accept-kael')}
              >
                Accept Kael’s bargain — resolve ending
              </button>
            </>
          )}
        </div>
      </div>
      {notice && <p role="status" aria-live="polite" className="text-cyan-200">{notice}</p>}
      <p className="text-[11px] sleeves-hud-muted">{view.inputHints.join(' · ')}</p>
    </section>
  );
};
