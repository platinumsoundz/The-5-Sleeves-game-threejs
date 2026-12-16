import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';
import {
  CAMERA_SHOTS, SCENE_CONTROLS, SPEAKERS, advanceScene,
  type SceneLine, type SceneResult, type StoryCameraShot, type StoryScene as StorySceneDef,
} from '../game/storyScenes';

/**
 * Staged story/NPC dialogue: Unity background, letterbox, speaker plates
 * (active speaker labelled in words, never colour alone), camera-shot
 * label + engine camera move, typewriter, choices, backlog, autoplay and
 * a two-step skip. Presentation only — closing grants nothing.
 *
 * Accessible controls: Space/Enter/E advance (first press completes the
 * line), Arrow Left back, L log, 1/2 choices, Esc opens skip-confirm;
 * every action is also a >=48px button; gamepad A/B/Y/LB mirror them.
 * Reduced motion: instant full line, no plate slide, instant camera.
 * The full line is announced to screen readers once (aria-live), while
 * the typewriter text itself is aria-hidden to avoid per-character spam.
 */
export const StoryScene: React.FC<{
  scene: StorySceneDef;
  reducedMotion: boolean;
  onShotChange: (shot: StoryCameraShot) => void;
  onClose: (result: SceneResult) => void;
  /** Fired when a dialogue reply is chosen (finale resolution). */
  onChoice?: (choiceId: string) => void;
}> = ({ scene, reducedMotion, onShotChange, onClose, onChoice }) => {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const [auto, setAuto] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [response, setResponse] = useState<SceneLine | null>(null);
  const [seen, setSeen] = useState<SceneLine[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const continueRef = useRef<HTMLButtonElement | null>(null);
  const line: SceneLine = response ?? scene.lines[index];
  const speaker = SPEAKERS[line.speakerId] ?? SPEAKERS.narrator;
  const typing = !reducedMotion && typed < line.text.length;
  const isLast = !response && index >= scene.lines.length - 1;
  const awaitingChoice = Boolean(line.choices?.length) && !typing && !response;

  useFocusTrap(rootRef, { onEscape: () => (logOpen ? setLogOpen(false) : setSkipConfirm(true)) });

  // Camera follows the staged shot for every line (incl. choice response).
  useEffect(() => { onShotChange(CAMERA_SHOTS[line.shot]); }, [line.shot, onShotChange]);

  // Typewriter (instant under reduced motion).
  useEffect(() => {
    setTyped(reducedMotion ? line.text.length : 0);
    if (reducedMotion) return;
    const timer = window.setInterval(() => {
      setTyped((n) => {
        if (n >= line.text.length) { window.clearInterval(timer); return n; }
        return n + 2;
      });
    }, 24);
    return () => window.clearInterval(timer);
    // line identity changes per index/response; text drives the effect.
  }, [line, reducedMotion]);

  const recordSeen = useCallback((l: SceneLine) => {
    setSeen((prev) => (prev[prev.length - 1] === l ? prev : [...prev, l]));
  }, []);

  const advance = useCallback(() => {
    if (skipConfirm || logOpen) return;
    if (awaitingChoice) return; // a reply must be chosen (or skip the scene)
    const next = advanceScene(scene, { index, finished: null }, typing || Boolean(response && typed < line.text.length && !reducedMotion));
    if (next.completeTyping) { setTyped(line.text.length); return; }
    recordSeen(line);
    if (response) { setResponse(null); return; }
    if (next.finished === 'completed') { onClose('completed'); return; }
    setIndex(next.index);
  }, [awaitingChoice, index, line, logOpen, onClose, recordSeen, reducedMotion, response, scene, skipConfirm, typed, typing]);

  const back = useCallback(() => {
    if (response) { setResponse(null); return; }
    setIndex((i) => Math.max(0, i - 1));
  }, [response]);

  const choose = useCallback((choiceId: string) => {
    const choice = line.choices?.find((c) => c.id === choiceId);
    if (!choice) return;
    recordSeen(line);
    setResponse({ speakerId: choice.responseSpeakerId, text: choice.responseText, shot: 'close-up' });
    onChoice?.(choice.id);
  }, [line, onChoice, recordSeen]);

  // Autoplay: advance 2.4s after a line completes; never auto-chooses.
  useEffect(() => {
    if (!auto || typing || awaitingChoice || skipConfirm || logOpen) return;
    const timer = window.setTimeout(advance, 2400);
    return () => window.clearTimeout(timer);
  }, [advance, auto, awaitingChoice, logOpen, skipConfirm, typing]);

  // Keyboard (capture so game shortcuts never fire behind the scene).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return; // focus trap owns Tab
      const handled = () => { e.preventDefault(); e.stopPropagation(); };
      if (skipConfirm) {
        if (e.key === 'Escape') { handled(); setSkipConfirm(false); }
        return;
      }
      if (logOpen) {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'l') { handled(); setLogOpen(false); }
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'e') { handled(); if (!e.repeat) advance(); }
      else if (e.key === 'ArrowLeft') { handled(); back(); }
      else if (e.key.toLowerCase() === 'l') { handled(); setLogOpen(true); }
      else if (e.key === 'Escape') { handled(); setSkipConfirm(true); }
      else if ((e.key === '1' || e.key === '2') && awaitingChoice) {
        handled();
        const choice = line.choices?.[Number(e.key) - 1];
        if (choice) choose(choice.id);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [advance, awaitingChoice, back, choose, line.choices, logOpen, skipConfirm]);

  // Gamepad mirror: A advance, B skip-confirm, Y log, LB back (edge-detected).
  const padRef = useRef<boolean[]>([]);
  useEffect(() => {
    let frame = 0;
    const poll = () => {
      frame = requestAnimationFrame(poll);
      const pad = navigator.getGamepads?.().find(Boolean);
      if (!pad) return;
      const pressed = [0, 1, 3, 4].map((i) => Boolean(pad.buttons[i]?.pressed));
      const was = padRef.current;
      if (pressed[0] && !was[0]) advance();
      if (pressed[1] && !was[1]) setSkipConfirm(true);
      if (pressed[2] && !was[2]) setLogOpen((v) => !v);
      if (pressed[3] && !was[3]) back();
      padRef.current = pressed;
    };
    frame = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frame);
  }, [advance, back]);

  // Speaker plates: everyone staged in this scene, active one labelled.
  const staged = useMemo(() => {
    const ids: string[] = [];
    for (const l of scene.lines) if (!ids.includes(l.speakerId)) ids.push(l.speakerId);
    if (response && !ids.includes(response.speakerId)) ids.push(response.speakerId);
    return ids.map((id) => SPEAKERS[id]).filter(Boolean);
  }, [response, scene.lines]);

  return (
    <div ref={rootRef} className="sleeves-scene" role="dialog" aria-modal="true"
      aria-label={`${scene.chapter}: ${scene.title}. Dialogue scene, skippable.`}>
      <UnityBackground context={scene.background} />
      <div className="sleeves-scene-shade" aria-hidden="true" />
      <div className="sleeves-scene-bar sleeves-scene-bar-top" aria-hidden="true" />
      <div className="sleeves-scene-bar sleeves-scene-bar-bottom" aria-hidden="true" />

      <header className="sleeves-scene-head">
        <div>
          <p className="sleeves-scene-chapter">{scene.chapter}</p>
          <h2>{scene.title}</h2>
        </div>
        <p className="sleeves-scene-shot" aria-label={`Camera: ${CAMERA_SHOTS[line.shot].label}. Background: ${scene.backgroundLabel}.`}>
          ◉ {CAMERA_SHOTS[line.shot].label} · {scene.backgroundLabel}
        </p>
      </header>

      <div className="sleeves-scene-stage" aria-hidden="true">
        {staged.map((s) => (
          <div key={s.id}
            className={`sleeves-scene-plate sleeves-scene-plate-${s.side}${s.id === speaker.id ? ' sleeves-scene-plate-active' : ''}${reducedMotion ? ' sleeves-scene-plate-still' : ''}`}
            style={{ borderColor: s.accent }}>
            <span className="sleeves-scene-glyph" style={{ color: s.accent }}>{s.glyph}</span>
            <span className="sleeves-scene-plate-name">{s.name}</span>
            <span className="sleeves-scene-plate-role">{s.id === speaker.id ? '● Speaking' : s.roleLabel}</span>
          </div>
        ))}
      </div>

      <section className="sleeves-scene-box sleeves-glass sleeves-circuit">
        <p className="sleeves-scene-speaker" style={{ color: speaker.accent }}>
          {speaker.name} <span>· {speaker.roleLabel}</span>
        </p>
        <p className="sr-only" role="status" aria-live="polite">{speaker.name}: {line.text}</p>
        <p className="sleeves-scene-text" aria-hidden="true">
          {line.text.slice(0, typed)}{typing ? '▌' : ''}
        </p>
        <p className="sleeves-scene-progress" aria-label={`Line ${index + 1} of ${scene.lines.length}`}>
          Line {index + 1} / {scene.lines.length}{response ? ' · reply' : ''}
        </p>

        {awaitingChoice && (
          <div className="sleeves-scene-choices" role="group" aria-label="Choose a reply">
            {line.choices?.map((choice, i) => (
              <button key={choice.id} type="button" className="sleeves-chip sleeves-scene-btn"
                onClick={() => choose(choice.id)} aria-label={`Reply ${i + 1}: ${choice.label}`}>
                {i + 1}. {choice.label}
              </button>
            ))}
          </div>
        )}

        {skipConfirm ? (
          <div className="sleeves-scene-confirm" role="alertdialog" aria-label="Skip this scene?">
            <p>Skip this scene? The story objective stays exactly as it is — skipping grants and removes nothing.</p>
            <button type="button" className="sleeves-chip sleeves-scene-btn" data-autofocus onClick={() => onClose('skipped')}>Confirm skip</button>
            <button type="button" className="sleeves-chip sleeves-scene-btn" onClick={() => setSkipConfirm(false)}>Keep watching</button>
          </div>
        ) : logOpen ? (
          <div className="sleeves-scene-log" aria-label="Dialogue log">
            {seen.length === 0 && <p>No earlier lines yet.</p>}
            {seen.map((l, i) => (
              <p key={i}><strong>{SPEAKERS[l.speakerId]?.name ?? l.speakerId}:</strong> {l.text}</p>
            ))}
            <button type="button" className="sleeves-chip sleeves-scene-btn" data-autofocus onClick={() => setLogOpen(false)}>Close log (L)</button>
          </div>
        ) : (
          <div className="sleeves-scene-controls">
            <button type="button" className="sleeves-chip sleeves-scene-btn" onClick={back}
              disabled={index === 0 && !response} aria-label="Back one line (Arrow Left)">◂ Back</button>
            <button type="button" className="sleeves-chip sleeves-scene-btn" onClick={() => setLogOpen(true)}
              aria-label="Open dialogue log (L)">Log</button>
            <button type="button" className="sleeves-chip sleeves-scene-btn" aria-pressed={auto}
              onClick={() => setAuto((v) => !v)} aria-label={`Autoplay ${auto ? 'on' : 'off'}`}>
              Auto {auto ? '● On' : '○ Off'}
            </button>
            <button type="button" className="sleeves-chip sleeves-scene-btn" onClick={() => setSkipConfirm(true)}
              aria-label="Skip scene (Esc)">Skip scene ▸▸</button>
            <button ref={continueRef} type="button" data-autofocus
              className="sleeves-chip sleeves-scene-btn sleeves-scene-continue" onClick={advance}
              disabled={awaitingChoice}
              aria-label={awaitingChoice ? 'Choose a reply to continue' : typing ? 'Complete this line (Space)' : isLast && !response ? 'Finish scene (Space)' : 'Continue (Space)'}>
              {awaitingChoice ? 'Choose a reply' : typing ? 'Complete line ▸' : isLast && !response ? 'Finish ▸' : 'Continue ▸'}
            </button>
          </div>
        )}
        <p className="sleeves-scene-hints">
          {SCENE_CONTROLS.map((c) => `${c.action}: ${c.keyboard}`).join(' · ')}
        </p>
      </section>
    </div>
  );
};
