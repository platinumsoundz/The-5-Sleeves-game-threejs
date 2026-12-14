import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';

// Shared accessibility primitives: one focus trap for every modal/overlay
// and one screen-reader announcer, instead of each panel hand-rolling (or
// forgetting) its own. See docs/ACCESSIBILITY.md.

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Stack of live traps: dialogs can nest (Records opens over the Arena
// Ladder), and only the topmost trap may steer focus/Escape — otherwise
// two traps would fight over focusin events.
const trapStack: symbol[] = [];

function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export interface FocusTrapOptions {
  /** Trap only while true (default true — most callers mount when open). */
  active?: boolean;
  /** Called on Escape. Omit when Escape is handled elsewhere. */
  onEscape?: () => void;
  /**
   * Element to focus on open. Defaults to [data-autofocus] inside the
   * container, then the first focusable element, then the container itself
   * (give it tabIndex={-1}).
   */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Modal focus management:
 * - moves focus into the dialog on open,
 * - keeps Tab / Shift+Tab cycling inside it,
 * - pulls focus back if it escapes (e.g. click on the backdrop, or the
 *   focused control unmounts),
 * - Escape closes via onEscape,
 * - restores focus to the opener on unmount/deactivate.
 */
export function useFocusTrap(
  containerRef: React.RefObject<HTMLElement | null>,
  { active = true, onEscape, initialFocusRef }: FocusTrapOptions = {},
): void {
  // Keep the latest callback without re-running the trap (re-running would
  // steal focus back to the first control on every parent re-render).
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const opener = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const token = Symbol('focus-trap');
    trapStack.push(token);
    const isTop = () => trapStack[trapStack.length - 1] === token;

    const initial = initialFocusRef?.current
      ?? container.querySelector<HTMLElement>('[data-autofocus]')
      ?? focusableWithin(container)[0]
      ?? container;
    initial.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop()) return;
      if (event.key === 'Escape' && escapeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = focusableWithin(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !container.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !container.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isTop()) return;
      if (event.target instanceof Node && !container.contains(event.target)) {
        (focusableWithin(container)[0] ?? container).focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      const index = trapStack.indexOf(token);
      if (index !== -1) trapStack.splice(index, 1);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn);
      // Restore only if focus is still inside (or nowhere): if the user
      // deliberately moved on, don't yank it back.
      const current = document.activeElement;
      if (opener && opener.isConnected
        && (!current || current === document.body || container.contains(current))) {
        opener.focus();
      }
    };
    // initialFocusRef is read once on activation by design.
  }, [active, containerRef]);
}

// --- Screen-reader announcements -------------------------------------------

export type AnnouncePriority = 'polite' | 'assertive';
export type Announce = (message: string, priority?: AnnouncePriority) => void;

const AnnouncerContext = createContext<Announce>(() => { /* no provider: no-op */ });

/**
 * Two visually-hidden live regions (polite + assertive). announce() clears
 * then sets the text on the next frame so repeating the same message is
 * still spoken. Use polite for screen/mode/language changes and results;
 * assertive sparingly (e.g. low-health warning), never per-frame.
 */
export const AnnouncerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const frameRef = useRef<number | null>(null);

  const announce = useCallback<Announce>((message, priority = 'polite') => {
    if (!message) return;
    const set = priority === 'assertive' ? setAssertive : setPolite;
    set('');
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => set(message));
  }, []);

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{polite}</div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </AnnouncerContext.Provider>
  );
};

export function useAnnounce(): Announce {
  return useContext(AnnouncerContext);
}
