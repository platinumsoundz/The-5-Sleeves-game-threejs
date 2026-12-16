import React, { useCallback, useEffect, useRef, useState } from 'react';

// Touch controls for Three.js, taking inspiration from The-5-Sleeves-3D
// (floating thumbstick, crisp radial/grid action pad, hold-to-run/guard,
// camera swipe & pinch zoom) and The-5-Sleeves-Fighting-Game (arcade
// 6-button strike cluster + throw/EX/super/dash/block):
//  - floating analogue joystick: base lands where thumb touches in the
//    stick zone; magnitude walks/runs; release recentres;
//  - in Fighting the stick acts as a fight stick (left/right, up=jump,
//    down=crouch/block);
//  - responsive button scaling ensures 44px+ hit targets fit cleanly inside
//    narrow phones (portrait & landscape) without colliding with the stick;
//  - when keyboard+mouse or a gamepad controller is active, App hides this
//    layer so HUD bars and quick-action strips expand into the bottom space.

export type TouchAction =
  | 'jump' | 'melee' | 'cast' | 'interact' | 'dash' | 'fish'
  | 'throw' | 'launcher' | 'super' | 'blaster'
  | 'lp' | 'mp' | 'hp' | 'lk' | 'mk' | 'hk' | 'slide' | 'overdrive';

interface TouchControlsProps {
  mode: 'story' | 'fighting' | 'customizer';
  scale: number;
  opacity: number;
  leftHanded: boolean;
  /** True when user explicitly forced touch UI ON (lets mouse drag test stick). */
  allowMouseTest?: boolean;
  /** Active Sleeve signature short label for the cast button (glyph+label). */
  signatureLabel?: string;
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
  mode, scale, opacity, leftHanded, allowMouseTest = false, signatureLabel = 'SLEEVE',
  onMove, onHeld, onAction, onCameraSwipe, onCameraZoom,
}) => {
  const [stick, setStick] = useState<{ baseX: number; baseY: number; knobX: number; knobY: number } | null>(null);
  const [pressed, setPressed] = useState<ReadonlySet<string>>(new Set());
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const stickPointer = useRef<number | null>(null);
  const stickOrigin = useRef({ x: 0, y: 0 });
  const jumpLatched = useRef(false);
  const cameraPointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDistance = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const compactPhone = viewport.w <= 480 || viewport.h <= 520;
  const effScale = Math.max(0.75, scale * (compactPhone ? 0.84 : 1));
  const radius = Math.round(48 * effScale);
  const btnPx = Math.max(44, Math.round(54 * effScale));
  const compactBtnPx = Math.max(44, Math.round(46 * effScale));

  const endStick = useCallback(() => {
    stickPointer.current = null;
    jumpLatched.current = false;
    setStick(null);
    onMove(0, 0);
  }, [onMove]);

  const callbacksRef = useRef({ onMove, onHeld });
  callbacksRef.current = { onMove, onHeld };
  useEffect(() => () => {
    callbacksRef.current.onMove(0, 0);
    callbacksRef.current.onHeld('sprint', false);
    callbacksRef.current.onHeld('block', false);
  }, []);

  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !allowMouseTest) return;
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
      onMove(Math.abs(v.x) < 0.28 ? 0 : v.x, 0);
      onHeld('block', v.z < -0.52);
      if (v.z > 0.62 && !jumpLatched.current) {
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
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    onHeld('block', false);
    endStick();
  };

  const onCameraDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
        onCameraZoom((pinchDistance.current - dist) * 0.02);
      }
      pinchDistance.current = dist;
    } else {
      onCameraSwipe(dx, dy);
    }
  };
  const onCameraUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cameraPointers.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (cameraPointers.current.size < 2) pinchDistance.current = null;
  };

  const releasePressed = (id: string) => {
    setPressed((p) => {
      if (!p.has(id)) return p;
      const n = new Set(p);
      n.delete(id);
      return n;
    });
  };

  const holdProps = (id: string, held: 'sprint' | 'block') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPressed((p) => new Set(p).add(id));
      onHeld(held, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      releasePressed(id);
      onHeld(held, false);
    },
    onPointerCancel: () => { releasePressed(id); onHeld(held, false); },
    onLostPointerCapture: () => { releasePressed(id); onHeld(held, false); },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const tapProps = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPressed((p) => new Set(p).add(action));
      onAction(action);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      releasePressed(action);
    },
    onPointerCancel: () => releasePressed(action),
    onLostPointerCapture: () => releasePressed(action),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const btn = (id: string, label: string, aria: string, props: object, extra = '', px = btnPx) => (
    <button
      key={id}
      type="button"
      aria-label={aria}
      aria-pressed={pressed.has(id)}
      className={`sleeves-touch-btn ${extra}${pressed.has(id) ? ' sleeves-touch-btn-down' : ''}`}
      style={{ width: px, height: px, fontSize: Math.max(10, Math.round(10.5 * effScale)) }}
      {...props}
    >
      {label}
    </button>
  );

  // Story pad: crisp 3x3 tactile cluster modeled after The-5-Sleeves-3D.
  const storyButtons = [
    btn('melee', 'ATK', 'Melee combo attack', tapProps('melee'), 'sleeves-touch-btn-crimson'),
    btn('blaster', 'FIRE', 'Fire equipped blaster', tapProps('blaster'), 'sleeves-touch-btn-cyan'),
    btn('cast', signatureLabel.toUpperCase().slice(0, 7), `Cast Sleeve signature ${signatureLabel}`, tapProps('cast'), 'sleeves-touch-btn-primary'),
    btn('jump', 'JUMP', 'Jump or mantle', tapProps('jump'), 'sleeves-touch-btn-primary'),
    btn('dash', 'DASH', 'Phantom dash', tapProps('dash')),
    btn('sprint', 'RUN', 'Hold to run or boost mount', holdProps('sprint', 'sprint')),
    btn('interact', 'USE', 'Use, talk, loot or drive', tapProps('interact'), 'sleeves-touch-btn-teal'),
    // Required by check-field-chain.mjs: exact FISH tap button mapped to castFishingHere.
    btn('fish', 'FISH', 'Fish at a pond or spring', tapProps('fish'), 'sleeves-touch-btn-teal'),
    btn('slide', 'SLIDE', 'Power slide or drop', tapProps('slide')),
  ];

  // Fighting 6-button arcade layout inspired by The-5-Sleeves-Fighting-Game:
  // Top row: LP / MP / HP | Bottom row: LK / MK / HK + utility row above.
  const fightingUtility = [
    btn('jump', 'JUMP', 'Jump', tapProps('jump'), 'sleeves-touch-btn-primary', compactBtnPx),
    btn('block', 'BLK', 'Hold to block', holdProps('block', 'block'), 'sleeves-touch-btn-cyan', compactBtnPx),
    btn('throw', 'THRW', 'Close throw', tapProps('throw'), 'sleeves-touch-btn-crimson', compactBtnPx),
    btn('launcher', 'SLAM', 'Anti-guard launcher', tapProps('launcher'), 'sleeves-touch-btn-crimson', compactBtnPx),
    btn('blaster', 'EX', 'EX Sleeve special', tapProps('blaster'), 'sleeves-touch-btn-cyan', compactBtnPx),
    btn('super', 'SUPR', '5-Sleeves Super Art', tapProps('super'), 'sleeves-touch-btn-primary', compactBtnPx),
  ];
  const fightingSixBtn = [
    btn('lp', 'LP', 'Light Punch', tapProps('lp'), 'sleeves-touch-btn-cyan', compactBtnPx),
    btn('mp', 'MP', 'Medium Punch', tapProps('mp'), 'sleeves-touch-btn-primary', compactBtnPx),
    btn('hp', 'HP', 'Heavy Punch', tapProps('hp'), 'sleeves-touch-btn-crimson', compactBtnPx),
    btn('lk', 'LK', 'Light Kick', tapProps('lk'), 'sleeves-touch-btn-cyan', compactBtnPx),
    btn('mk', 'MK', 'Medium Kick', tapProps('mk'), 'sleeves-touch-btn-primary', compactBtnPx),
    btn('hk', 'HK', 'Heavy Kick', tapProps('hk'), 'sleeves-touch-btn-crimson', compactBtnPx),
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
                <div className="sleeves-touch-knob" style={{ width: Math.round(46 * effScale), height: Math.round(46 * effScale) }} />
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
                  width: Math.round(46 * effScale), height: Math.round(46 * effScale),
                  transform: `translate(calc(-50% + ${stick.knobX}px), calc(-50% + ${stick.knobY}px))`,
                }}
              />
            </div>
          )}

          {mode === 'story' ? (
            <div className={`sleeves-touch-pad sleeves-touch-pad-story${leftHanded ? ' sleeves-touch-pad-left' : ''}`}>
              {storyButtons}
            </div>
          ) : (
            <div className={`sleeves-touch-pad-fight${leftHanded ? ' sleeves-touch-pad-left' : ''}`}>
              <div className="sleeves-touch-fight-row" role="group" aria-label="Guard and special actions">
                {fightingUtility}
              </div>
              <div className="sleeves-touch-fight-grid" role="group" aria-label="Six-button arcade strikes">
                {fightingSixBtn}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
