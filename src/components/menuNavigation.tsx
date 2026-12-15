import { useEffect } from 'react';
import {
  directionForMenuKey, gamepadMenuAction, pickSpatialIndex, type MenuDirection,
} from '../game/menuNavigation';

// Menu navigation for every dialog/menu root: arrows + WASD, controller
// D-pad (with repeat) + A/Cross confirm + B/Circle back. Touch and mouse
// use the same native buttons. Gameplay HUDs have no dialog/menu root,
// so WASD/D-pad stay with the game there.
const FOCUSABLE = [
  'button:not([disabled])', '[href]',
  'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(', ');
const TYPING = 'input, textarea, select, [contenteditable="true"], [role="textbox"]';

function visibleMenuRoot(): HTMLElement | null {
  const roots = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"], [data-menu-root]'),
  ).filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]'));
  return roots[roots.length - 1] ?? null;
}

function menuFocusables(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]'));
}

function focusElement(el: HTMLElement | undefined): boolean {
  if (!el) return false;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

function moveMenuFocus(direction: MenuDirection): boolean {
  const elements = menuFocusables(visibleMenuRoot());
  if (!elements.length) return false;
  const centres = elements.map((el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  const current = elements.indexOf(document.activeElement as HTMLElement);
  return focusElement(elements[pickSpatialIndex(centres, current, direction)]);
}

function confirmMenuFocus(): boolean {
  const root = visibleMenuRoot();
  const active = document.activeElement as HTMLElement | null;
  if (root && active && root.contains(active) && !active.matches(TYPING)) {
    active.click();
    return true;
  }
  return focusElement(menuFocusables(root)[0]);
}

function backMenu(): void {
  // Same path as the Escape key: focus traps and App handlers close/back.
  document.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
  }));
}

export function useMenuNavigation(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = directionForMenuKey(event.code);
      if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement | null)?.closest?.(TYPING)) return;
      if (!visibleMenuRoot()) return;
      if (moveMenuFocus(direction)) event.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);

    let raf = 0;
    let heldAction: string | null = null;
    let nextRepeat = 0;
    const poll = (now: number) => {
      raf = requestAnimationFrame(poll);
      const pad = Array.from(navigator.getGamepads?.() ?? [])
        .find((entry) => entry?.connected);
      if (!pad) { heldAction = null; return; }
      const root = visibleMenuRoot();
      const pressed = pad.buttons
        .map((button, index) => (button?.pressed || button?.value > 0.5 ? index : -1))
        .filter((index) => index >= 0);
      const action = gamepadMenuAction(pressed);
      if (!action) { heldAction = null; return; }
      const isDirection = ['up', 'down', 'left', 'right'].includes(action);
      if (action === heldAction && (!isDirection || now < nextRepeat)) return;
      nextRepeat = now + (action === heldAction ? 140 : 380);
      heldAction = action;
      if (action === 'home') {
        // Home/Guide: Quick Settings (App handles the synthetic Home key).
        document.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Home', code: 'Home', bubbles: true, cancelable: true,
        }));
        return;
      }
      if (!root) {
        // Gameplay has no menu root: Start/Menu opens pause (App treats
        // the synthetic Escape as pause there). D-pad/A/B stay with the game.
        if (action === 'pause') backMenu();
        return;
      }
      if (isDirection) moveMenuFocus(action as MenuDirection);
      else if (action === 'confirm') confirmMenuFocus();
      else if (action === 'pause' && root.id === 'sleeves-title') confirmMenuFocus();
      else backMenu();
    };
    raf = requestAnimationFrame(poll);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(raf);
    };
  }, []);
}
