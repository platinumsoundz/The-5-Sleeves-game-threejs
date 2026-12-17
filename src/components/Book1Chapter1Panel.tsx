import React from 'react';
import { BookOpen, X } from 'lucide-react';
import {
  CHAPTER1_ELEMENTS, CHAPTER1_QUEST, CHAPTER1_TUTORIAL_STEPS,
  applyChapter1Event, chapter1Tracker, exportChapter1ClaimPacket,
  importChapter1ClaimPacket, loadChapter1State, mergeChapter1States,
  saveChapter1State, type Chapter1Event, type Chapter1State,
} from '../game/book1Chapter1';
import { useFocusTrap } from './accessibility';

/**
 * Book 1 Chapter 1 — "Before the Fogline" vertical slice panel.
 * Drives the pure chain (creation -> Sensei tutorial -> Scout repair
 * quest -> Mother -> exactly-once claim) from real buttons; every
 * refusal surfaces as a hint, saves are local-first verified writes,
 * and a storage failure is reported session-only, never as saved.
 */
export const Book1Chapter1Panel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [state, setState] = React.useState<Chapter1State>(() => loadChapter1State().state);
  const [notice, setNotice] = React.useState(() => chapter1Tracker(state).next);
  const [saveStatus, setSaveStatus] = React.useState('Saved on this device first (local).');
  const [name, setName] = React.useState('');
  const [element, setElement] = React.useState<string>('wind');
  const [packetIn, setPacketIn] = React.useState('');
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const act = (event: Chapter1Event | { type: 'import-packet'; packet: string }) => {
    const result = event.type === 'import-packet'
      ? importChapter1ClaimPacket(state, (event as { packet: string }).packet)
      : applyChapter1Event(state, event as Chapter1Event);
    setNotice(result.notice);
    if (result.ok) {
      const merged = mergeChapter1States(result.state, loadChapter1State().state);
      setState(merged);
      setSaveStatus(saveChapter1State(merged).status === 'saved'
        ? 'Saved on this device first (local).'
        : 'Storage unavailable — progress is session-only, not saved. Free space and act again to retry.');
    }
  };

  const track = chapter1Tracker(state);
  const step = CHAPTER1_TUTORIAL_STEPS[state.tutorial.done.length];
  const packet = exportChapter1ClaimPacket(state);
  const btn = 'sleeves-mode-btn min-h-[44px] rounded-xl px-3.5 py-2 text-left text-sm font-bold sleeves-hud-text';

  return (
    <div className="sleeves-panel-backdrop" role="presentation">
      <div ref={dialogRef} className="sleeves-panel" role="dialog" aria-modal="true" aria-label={track.title}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
              <BookOpen aria-hidden="true" className="mr-1 inline h-4 w-4" />
              Book 1 · Chapter 1
            </div>
            <h2 className="sleeves-title text-xl font-black">Before the Fogline</h2>
            <p className="text-xs sleeves-hud-muted">
              {track.progress.done}/{track.progress.total} · Next: {track.next}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Chapter 1" className={btn}>
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2 h-2 overflow-hidden rounded" style={{ background: 'rgba(103,232,249,.18)' }} aria-hidden="true">
          <div className="h-full bg-amber-300" style={{ width: `${Math.round((track.progress.done / track.progress.total) * 100)}%` }} />
        </div>
        <p role="status" aria-live="polite" className="mt-3 text-sm sleeves-hud-text">{notice}</p>

        <div className="mt-3 flex flex-wrap gap-2">
          {state.stage === 'creation' && (
            <>
              <button type="button" className={btn} onClick={() => act({ type: 'create-character', mode: 'ajaye' })}>
                Play Ajaye (A-J, 16, blue Sleeve, left forearm)
              </button>
              <p className="w-full text-xs sleeves-hud-muted">
                …or create an operative — one element only. Dark is Kael-only, Cipher is
                Ajaye-only and appears after the first tower, Spirit is the fifth tower.
              </p>
              <input
                value={name} onChange={(e) => setName(e.target.value)}
                placeholder="Operative name" aria-label="Operative name"
                className="sleeves-select min-h-[44px] rounded-xl px-3"
              />
              {CHAPTER1_ELEMENTS.map((e) => (
                <button
                  key={e.id} type="button" className={btn} aria-pressed={element === e.id}
                  onClick={() => setElement(e.id)}
                >
                  {e.label} ({e.colour})
                </button>
              ))}
              <button
                type="button" className={btn}
                onClick={() => act({ type: 'create-character', mode: 'operative', name, element })}
              >
                Create operative
              </button>
            </>
          )}

          {state.stage === 'tutorial' && step && (
            <>
              <p className="w-full text-sm sleeves-hud-muted">{step.title} — {step.hint}</p>
              <button type="button" className={btn} onClick={() => act({ type: 'tutorial-step', step: step.id })}>
                {step.id === 'strike' ? `Clean touch (${state.tutorial.cleanTouches}/3)` : step.title}
              </button>
              <button type="button" className={btn} onClick={() => act({ type: 'tutorial-skip' })}>
                Skip training (replayable)
              </button>
            </>
          )}

          {state.stage === 'quest' && state.quest.status === 'not-accepted' && (
            <button type="button" className={btn} onClick={() => act({ type: 'accept-quest' })}>
              Talk to the Settlement Scout
            </button>
          )}
          {state.stage === 'quest' && state.quest.status === 'accepted' && !state.quest.repaired && (
            <>
              {CHAPTER1_QUEST.needs.map((need) => (
                <button key={need.id} type="button" className={btn} onClick={() => act({ type: 'gather', item: need.id })}>
                  {state.quest.items[need.id] ? '✓' : 'Gather'} {need.label}
                </button>
              ))}
              <button type="button" className={btn} onClick={() => act({ type: 'repair-filter' })}>
                Repair the filter (repair kit)
              </button>
            </>
          )}
          {state.stage === 'quest' && state.quest.repaired && !state.quest.moralityChoice && (
            <>
              <p className="w-full text-sm sleeves-hud-muted">{CHAPTER1_QUEST.morality.prompt}</p>
              {CHAPTER1_QUEST.morality.choices.map((c) => (
                <button key={c.id} type="button" className={btn} onClick={() => act({ type: 'morality-choice', choice: c.id })}>
                  {c.label}
                </button>
              ))}
            </>
          )}

          {state.stage === 'npc' && (
            <>
              <p className="w-full text-sm sleeves-hud-muted">
                Mother: “Well? Tell me properly, or rush it like always?”
              </p>
              <button type="button" className={btn} onClick={() => act({ type: 'talk-mother', choice: 'honest' })}>
                Tell her properly
              </button>
              <button type="button" className={btn} onClick={() => act({ type: 'talk-mother', choice: 'rushed' })}>
                Rush it
              </button>
            </>
          )}

          {state.stage === 'claim' && (
            <button type="button" className={btn} onClick={() => act({ type: 'claim-reward' })}>
              Claim Chapter 1 reward (25 in-game credits)
            </button>
          )}

          {state.stage === 'complete' && (
            <p className="w-full text-sm sleeves-hud-muted">
              Chapter 1 complete. Edge-Rock awaits — Cipher appears only after the first tower.
            </p>
          )}
        </div>

        {packet && (
          <label className="mt-3 block text-xs sleeves-hud-muted">
            Claim packet (import on another device, exactly once)
            <textarea readOnly value={packet} className="sleeves-select mt-1 w-full rounded-xl p-2" rows={2} />
          </label>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs sleeves-hud-muted">
            Import claim packet
            <textarea
              value={packetIn} onChange={(e) => setPacketIn(e.target.value)}
              className="sleeves-select mt-1 block rounded-xl p-2" rows={2}
              placeholder="Paste a claim packet"
            />
          </label>
          <button type="button" className={btn} onClick={() => act({ type: 'import-packet', packet: packetIn })}>
            Import
          </button>
          <button type="button" className={btn} onClick={() => act({ type: 'reset' })}>
            Reset chapter (claim ledger kept)
          </button>
        </div>
        <p className="mt-2 text-[11px] sleeves-hud-muted">{saveStatus}</p>
      </div>
    </div>
  );
};
