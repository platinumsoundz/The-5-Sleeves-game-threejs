import React from 'react';
import { ChevronLeft, ChevronRight, GraduationCap, X } from 'lucide-react';
import { TUTORIAL_STEPS } from '../game/tutorial';
import { UnityBackground } from './UnityBackground';
import { useFocusTrap } from './accessibility';

interface TutorialProps {
  /** Step to start on (resume point for returning players). */
  initialStep: number;
  /** Called with the furthest step reached when closed without finishing. */
  onClose: (furthestStep: number) => void;
  /** Called when the player reads through the final step. */
  onComplete: () => void;
}

/**
 * First-run onboarding dialog in the shared Unity presentation style
 * (deep purple/blue glass, cyan circuit frame, gold kicker, serif title).
 * Keyboard: ←/→ navigate, Esc skips. Focus lands on the dialog on open and
 * returns to the opener on close; step changes are announced politely.
 */
export const Tutorial: React.FC<TutorialProps> = ({ initialStep, onClose, onComplete }) => {
  const [step, setStep] = React.useState(() =>
    Math.min(Math.max(initialStep, 0), TUTORIAL_STEPS.length - 1),
  );
  const furthestRef = React.useRef(step);
  const dialogRef = React.useRef<HTMLDivElement | null>(null);

  const current = TUTORIAL_STEPS[step];
  const isLast = step === TUTORIAL_STEPS.length - 1;

  const goTo = React.useCallback((next: number) => {
    const clamped = Math.min(Math.max(next, 0), TUTORIAL_STEPS.length - 1);
    furthestRef.current = Math.max(furthestRef.current, clamped);
    setStep(clamped);
  }, []);

  const finish = React.useCallback(() => {
    if (isLast) onComplete();
    else onClose(furthestRef.current);
  }, [isLast, onClose, onComplete]);

  const skip = React.useCallback(() => onClose(furthestRef.current), [onClose]);

  useFocusTrap(dialogRef);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLast) onComplete();
        else goTo(step + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(step - 1);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [goTo, isLast, onComplete, skip, step]);

  return (
    <div className="sleeves-panel-backdrop sleeves-tutorial-backdrop" onClick={skip}>
      <UnityBackground context="splash" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sleeves-tutorial-title"
        aria-describedby="sleeves-tutorial-body"
        tabIndex={-1}
        className="sleeves-panel sleeves-tutorial relative z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="sleeves-kicker inline-flex items-center gap-2">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              {current.kicker}
            </div>
            <h2 id="sleeves-tutorial-title" className="sleeves-heading mt-1">
              {current.title}
            </h2>
          </div>
          <button type="button" onClick={skip} className="sleeves-chip inline-flex items-center gap-1" aria-label="Skip tutorial">
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Skip
          </button>
        </div>

        <div aria-live="polite">
          <p id="sleeves-tutorial-body" className="mt-3 text-sm leading-relaxed text-zinc-200">
            {current.body}
          </p>
          {current.controls && (
            <ul className="sleeves-tutorial-controls" aria-label="Controls for this step">
              {current.controls.map((control) => (
                <li key={control}>{control}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="sleeves-tutorial-progress" aria-hidden="true">
          <span style={{ width: `${((step + 1) / TUTORIAL_STEPS.length) * 100}%` }} />
        </div>
        <p className="sr-only" role="status">
          Step {step + 1} of {TUTORIAL_STEPS.length}: {current.title}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5" role="tablist" aria-label="Tutorial steps">
            {TUTORIAL_STEPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={`Step ${i + 1}: ${s.title}`}
                onClick={() => goTo(i)}
                className={`sleeves-tutorial-dot${i === step ? ' sleeves-tutorial-dot-active' : ''}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              className="sleeves-chip inline-flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Back
            </button>
            <button type="button" onClick={finish} className="sleeves-chip sleeves-chip-active inline-flex items-center gap-1">
              {isLast ? 'Start playing' : 'Next'}
              {!isLast && <ChevronRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
