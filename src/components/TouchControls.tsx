import React, { useCallback, useEffect, useRef, useState } from 'react';

// Touch controls for Three.js, taking ideas from the 3D game (floating
// stick, action pad, hold-to-run/guard, touch layout settings) with its
// own interactions:
//  - floating analogue joystick: the base lands where the thumb touches
//    in the stick zone, magnitude walks/runs, release recentres;
//  - in Fighting the stick is a fight stick: left/right moves, flick up
//    jumps, pull down blocks;
//  - big multi-touch action buttons with real hold semantics (RUN and
//    BLOCK stay held while the thumb is down, everything else taps);
//  - camera swipe anywhere on empty screen (story/customizer) plus
//    two-finger pinch zoom — the layer sits under the HUD, so panels and
//    buttons still get their own touches first.
// Menus stay native buttons (44px+, scrolling screens), so title, pause
// and every panel are already touch-first. Only rendered on coarse
// pointers / touch-capable devices (App decides); mouse users keep the
// existing docks and canvas drag.

export type TouchAction =
  | 'jump' | 'melee' | 'cast' | 'interact' | 'dash' | 'fish'
  | 'throw' | 'launcher' | 'super' | 'blaster';

interface TouchControlsProps {
  mode: 'story' | 'fighting' | 'customizer';
  scale: number;
  opacity: number;
  leftHanded: boolean;
  onMove: (x: number, z: number) => void;
  onHeld: (held: 'sprint' | 'block', down: boolean) => void;
  onAction: (action: TouchAction) => void;
  onCameraSwipe: (dx: number, dy: number) => void;
  onCameraZoom: (delta: number) => void;
}

const DEADZONE = 0.15;

export function joystickVector(dx: number, dy: number, radius: number): { x: number; z: number; knobX: number; knobY: number } {
  const len = Math.hypot(dx, dy);
  const clamped = Math.min(len, radius);
  const ux = len > 0 ? dx / len : 0;
  const uy = len > 0 ? dy / len : 0;
  const mag = radius > 0 ? clamped / radius : 0;
  const shaped = mag <= DEADZONE ? 0 : (mag - DEADZONE) / (1 - DEADZONE);
  return {
    x: ux * shaped,
    z: -uy * shaped, // screen up = forward
    knobX: ux * clamped,
    knobY: uy * clamped,
  };
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  mode, scale, opacity, leftHanded, onMove, onHeld, onAction, onCameraSwipe, onCameraZoom,
}) => {
  const [stick, setStick] = useState<{ baseX: number; baseY: number; knobX: number; knobY: number } | null>(null);
  const [pressed, setPressed] = useState<ReadonlySet<string>>(new Set());
  const stickPointer = useRef<number | null>(null);
  const stickOrigin = useRef({ x: 0, y: 0 });
  const jumpLatched = useRef(false);
  const cameraPointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDistance = useRef<number | null>(null);
  const radius = 52 * scale;

  const endStick = useCallback(() => {
    stickPointer.current = null;
    jumpLatched.current = false;
    setStick(null);
    onMove(0, 0);
  }, [onMove]);

  // Never leave movement/held inputs stuck if the overlay unmounts
  // (pause opens, mode changes, panel opens over gameplay). Refs keep
  // this unmount-only even if the parent re-renders with new callbacks.
  const callbacksRef = useRef({ onMove, onHeld });
  callbacksRef.current = { onMove, onHeld };
  useEffect(() => () => {
    callbacksRef.current.onMove(0, 0);
    callbacksRef.current.onHeld('sprint', false);
    callbacksRef.current.onHeld('block', false);
  }, []);

  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return; // stick is for thumbs/pens
    if (stickPointer.current !== null) return;
    e.preventDefault();
    stickPointer.current = e.pointerId;
    stickOrigin.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setStick({ baseX: e.clientX, baseY: e.clientY, knobX: 0, knobY: 0 });
  };
  const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointer.current) return;
    e.preventDefault();
    const v = joystickVector(e.clientX - stickOrigin.current.x, e.clientY - stickOrigin.current.y, radius);
    setStick((s) => (s ? { ...s, knobX: v.knobX, knobY: v.knobY } : s));
    if (mode === 'fighting') {
      // Fight stick: horizontal move, flick up = jump (once per flick),
      // pull down = block while held down.
      onMove(Math.abs(v.x) < 0.3 ? 0 : v.x, 0);
      onHeld('block', v.z < -0.55);
      if (v.z > 0.65 && !jumpLatched.current) {
        jumpLatched.current = true;
        onAction('jump');
      } else if (v.z < 0.35) {
        jumpLatched.current = false;
      }
    } else {
      onMove(v.x, v.z);
    }
  };
  const onStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointer.current) return;
    onHeld('block', false);
    endStick();
  };

  const onCameraDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // The layer sits over the canvas, so mouse drag/right-click cast are
    // forwarded here instead of reaching the engine's canvas handlers.
    if (e.pointerType === 'mouse' && e.button === 2) {
      if (mode === 'story') onAction('cast');
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cameraPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (cameraPointers.current.size === 2) {
      const [a, b] = [...cameraPointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onCameraMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = cameraPointers.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    cameraPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (cameraPointers.current.size === 2) {
      const [a, b] = [...cameraPointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance.current !== null && dist > 0) {
        // Spread = zoom in (distance shrinks), pinch = zoom out.
        onCameraZoom((pinchDistance.current - dist) * 0.02);
      }
      pinchDistance.current = dist;
    } else {
      onCameraSwipe(dx, dy);
    }
  };
  const onCameraUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cameraPointers.current.delete(e.pointerId);
    if (cameraPointers.current.size < 2) pinchDistance.current = null;
  };

  const holdProps = (id: string, held: 'sprint' | 'block') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPressed((p) => new Set(p).add(id));
      onHeld(held, true);
    },
    onPointerUp: () => { setPressed((p) => { const n = new Set(p); n.delete(id); return n; }); onHeld(held, false); },
    onPointerCancel: () => { setPressed((p) => { const n = new Set(p); n.delete(id); return n; }); onHeld(held, false); },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const tapProps = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setPressed((p) => new Set(p).add(action));
      onAction(action);
    },
    onPointerUp: () => setPressed((p) => { const n = new Set(p); n.delete(action); return n; }),
    onPointerCancel: () => setPressed((p) => { const n = new Set(p); n.delete(action); return n; }),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const btn = (id: string, label: string, aria: string, props: object, extra = '') => (
    <button
      key={id}
      type="button"
      aria-label={aria}
      aria-pressed={pressed.has(id)}
      className={`sleeves-touch-btn ${extra}${pressed.has(id) ? ' sleeves-touch-btn-down' : ''}`}
      style={{ width: 60 * scale, height: 60 * scale, fontSize: 11 * scale }}
      {...props}
    >
      {label}
    </button>
  );

  const storyButtons = [
    btn('jump', 'JUMP', 'Jump', tapProps('jump'), 'sleeves-touch-btn-primary'),
    btn('melee', 'ATK', 'Attack', tapProps('melee')),
    btn('cast', 'SLEEVE', 'Use Sleeve ability', tapProps('cast')),
    btn('interact', 'USE', 'Use or interact', tapProps('interact')),
    // Fishing was keyboard-only ([0]) on touch devices; FISH casts at a
    // pond/spring exactly like [0] (engine.castFishingHere, via App).
    btn('fish', 'FISH', 'Fish at a pond or spring', tapProps('fish')),
    btn('dash', 'DASH', 'Phantom dash', tapProps('dash')),
    btn('sprint', 'RUN', 'Hold to run', holdProps('sprint', 'sprint')),
  ];
  const fightingButtons = [
    btn('jump', 'JUMP', 'Jump', tapProps('jump'), 'sleeves-touch-btn-primary'),
    btn('melee', 'LIGHT', 'Light attack', tapProps('melee')),
    btn('cast', 'HEAVY', 'Heavy attack', tapProps('cast')),
    btn('throw', 'THROW', 'Throw', tapProps('throw')),
    btn('super', 'SUPER', 'Super', tapProps('super')),
    btn('block', 'BLOCK', 'Hold to block', holdProps('block', 'block')),
  ];

  return (
    <div className="sleeves-touch" style={{ opacity }} role="group" aria-label="Touch controls">
      {mode !== 'fighting' && (
        <div
          className="sleeves-touch-camera"
          aria-hidden="true"
          onPointerDown={onCameraDown}
          onPointerMove={onCameraMove}
          onPointerUp={onCameraUp}
          onPointerCancel={onCameraUp}
        />
      )}
      {mode !== 'customizer' && (
        <>
          <div
            className={`sleeves-touch-stick-zone${leftHanded ? ' sleeves-touch-stick-zone-right' : ''}`}
            aria-hidden="true"
            onPointerDown={onStickDown}
            onPointerMove={onStickMove}
            onPointerUp={onStickUp}
            onPointerCancel={onStickUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            {!stick && (
              <div className="sleeves-touch-stick-rest" style={{ width: radius * 2, height: radius * 2 }}>
                <div className="sleeves-touch-knob" style={{ width: 52 * scale, height: 52 * scale }} />
              </div>
            )}
          </div>
          {stick && (
            <div
              className="sleeves-touch-stick-base"
              aria-hidden="true"
              style={{
                left: stick.baseX - radius, top: stick.baseY - radius,
                width: radius * 2, height: radius * 2,
              }}
            >
              <div
                className="sleeves-touch-knob sleeves-touch-knob-active"
                style={{
                  width: 52 * scale, height: 52 * scale,
                  transform: `translate(calc(-50% + ${stick.knobX}px), calc(-50% + ${stick.knobY}px))`,
                }}
              />
            </div>
          )}
          <div className={`sleeves-touch-pad${leftHanded ? ' sleeves-touch-pad-left' : ''}`}>
            {mode === 'story' ? storyButtons : fightingButtons}
          </div>
        </>
      )}
    </div>
  );
};
