// Shared menu navigation: touch/mouse use native buttons; arrow keys,
// WASD and controller D-pad move visible focus spatially; confirm is
// Enter/Space or A/Cross, back is Escape or B/Circle.
export type MenuDirection = 'up' | 'down' | 'left' | 'right';
export type MenuAction = MenuDirection | 'confirm' | 'back' | 'pause' | 'home';

const KEY_DIRECTIONS: Record<string, MenuDirection> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

export function directionForMenuKey(code: string): MenuDirection | null {
  return KEY_DIRECTIONS[code] ?? null;
}

// Standard-mapping gamepad: D-pad 12-15, confirm 0 (A/Cross), back 1
// (B/Circle), pause 9 (Start/Menu — opens pause in gameplay, resumes in
// pause, press-start on the title screen), home/guide 16 (opens Quick
// Settings where the platform exposes it; many OS/browser combos
// reserve the guide button, so this is best-effort, never the only path).
export function gamepadMenuAction(pressedButtons: readonly number[]): MenuAction | null {
  const has = (index: number) => pressedButtons.includes(index);
  if (has(12)) return 'up';
  if (has(13)) return 'down';
  if (has(14)) return 'left';
  if (has(15)) return 'right';
  if (has(0)) return 'confirm';
  if (has(1)) return 'back';
  if (has(9)) return 'pause';
  if (has(16)) return 'home';
  return null;
}

// Spatial pick: nearest candidate centre in the pressed direction,
// falling back to sequential wrap when nothing lies that way (edges).
export function pickSpatialIndex(
  centres: readonly { x: number; y: number }[],
  current: number,
  direction: MenuDirection,
): number {
  const total = centres.length;
  if (!total) return -1;
  if (current < 0 || current >= total) {
    return direction === 'up' || direction === 'left' ? total - 1 : 0;
  }
  const from = centres[current];
  const axis = direction === 'left' || direction === 'right' ? 'x' : 'y';
  const other = axis === 'x' ? 'y' : 'x';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  let best = -1;
  let bestScore = Infinity;
  centres.forEach((centre, index) => {
    if (index === current) return;
    const along = (centre[axis] - from[axis]) * sign;
    if (along <= 4) return;
    const score = along + Math.abs(centre[other] - from[other]) * 2;
    if (score < bestScore) { bestScore = score; best = index; }
  });
  return best >= 0 ? best : (current + sign + total) % total;
}
