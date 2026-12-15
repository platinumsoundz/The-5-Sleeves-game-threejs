// Port slice 6 (3D -> Three.js): melee weapon catalogue, three-hit combo
// strings and procedural attack/idle poses.
// Donor: The-5-Sleeves-3D src/weapons.js, src/weapon-combos.js,
// src/weapon-poses.js (staff stats from donor src/config.js).
//
// Already present and NOT duplicated: the ranged WEAPONS_CATALOG in
// canon.ts (pulse-blaster etc.) and the engine's inline 4-step story combo
// multiplier. This module is the donor's authored melee set (staff /
// katana / bokken / nunchucks / unarmed) with per-move scaling and poses,
// which Three.js had no equivalent of. Combat stays nonlethal knockdown.
//
// Canon held: the 'cipher' entry is a TEST-ONLY Sleeve profile, excluded
// from every player-facing list — Cipher is non-playable and never a
// selectable weapon/domain.

export type MeleeWeaponId = 'staff' | 'katana' | 'bokken' | 'nunchucks' | 'unarmed';

export const WEAPON_ORDER: readonly MeleeWeaponId[] =
  Object.freeze(['staff', 'katana', 'bokken', 'nunchucks', 'unarmed']);
export const TEST_WEAPON_ORDER = Object.freeze(['cipher'] as const);

export interface UnarmedMove {
  id: string; label: string; damage: number; range: number;
  cooldown: number; anim: number; knockback: number; stagger?: number;
}

export const UNARMED_MOVES: readonly UnarmedMove[] = Object.freeze([
  Object.freeze({ id: 'punch', label: 'PUNCH', damage: 7, range: 1.55, cooldown: 0.34, anim: 0.22, knockback: 0.05 }),
  Object.freeze({ id: 'kick', label: 'KICK', damage: 10, range: 1.9, cooldown: 0.48, anim: 0.3, knockback: 0.12 }),
  Object.freeze({ id: 'grab', label: 'GRAB', damage: 4, range: 1.75, cooldown: 0.6, anim: 0.34, knockback: 0.05, stagger: 1.05 }),
]);

export interface MeleeWeaponProfile {
  id: string; name: string; short: string; kind: string; category: string;
  icon: string; testOnly?: boolean;
  damage: number; range: number; cooldown: number; anim: number; knockback: number;
}

// Staff numbers are the donor CONFIG values (damage 12, range 2.3,
// cooldown .65, anim .28, knockback .22); unarmed has no single profile
// in the donor (per-move table above), so its profile mirrors 'punch'.
const CATALOGUE: Record<string, MeleeWeaponProfile> = {
  staff: { id: 'staff', name: 'TRAINING STAFF', short: 'STAFF', kind: 'staff', category: 'long-weapon', icon: 'STAFF', damage: 12, range: 2.3, cooldown: 0.65, anim: 0.28, knockback: 0.22 },
  katana: { id: 'katana', name: 'KATANA', short: 'KATANA', kind: 'blade', category: 'sword', icon: 'KATANA', damage: 17, range: 2.5, cooldown: 0.5, anim: 0.24, knockback: 0.25 },
  bokken: { id: 'bokken', name: 'BOKKEN', short: 'BOKKEN', kind: 'training-blade', category: 'training-weapon', icon: 'BOKKEN', damage: 14, range: 2.25, cooldown: 0.46, anim: 0.25, knockback: 0.18 },
  nunchucks: { id: 'nunchucks', name: 'NUNCHUCKS', short: 'NUNCHUCKS', kind: 'chain-weapon', category: 'flexible-weapon', icon: 'NUNCHUCKS', damage: 15, range: 2.05, cooldown: 0.4, anim: 0.22, knockback: 0.16 },
  unarmed: { id: 'unarmed', name: 'UNARMED', short: 'UNARMED', kind: 'unarmed', category: 'unarmed', icon: 'FISTS', damage: 7, range: 1.55, cooldown: 0.34, anim: 0.22, knockback: 0.05 },
  cipher: { id: 'cipher', name: 'CIPHER SLEEVE · TEST', short: 'SLEEVE · TEST', kind: 'sleeve', category: 'relic', icon: 'TEST', testOnly: true, damage: 26, range: 3.1, cooldown: 0.9, anim: 0.34, knockback: 0.32 },
};

export function weaponById(id: unknown): MeleeWeaponProfile {
  const found = (typeof id === 'string' ? CATALOGUE[id] : undefined) ?? CATALOGUE.staff;
  return { ...found };
}

/** Player-facing list: test-only profiles (Cipher) are never included. */
export function listWeapons({ category }: { category?: string } = {}): MeleeWeaponProfile[] {
  return Object.values(CATALOGUE)
    .filter((item) => !item.testOnly && (!category || item.category === category))
    .map((item) => ({ ...item }));
}

export function cycleWeapon(
  current: string, direction = 1,
  available: readonly string[] = WEAPON_ORDER,
): string {
  const index = Math.max(0, available.indexOf(current));
  return available[(index + direction + available.length) % available.length];
}

// --- Three-hit strings (donor weapon-combos.js) ---------------------------
// The chain advances only when the next attack begins inside its grace
// window; a pause or weapon swap cleanly starts a fresh first hit.
export interface WeaponComboMove {
  move: string; damageScale: number; rangeScale: number;
  cooldownScale: number; animScale: number; knockbackScale: number;
}

const COMBOS: Record<string, readonly WeaponComboMove[]> = Object.freeze({
  staff: Object.freeze([
    Object.freeze({ move: 'staff-thrust', damageScale: 1, rangeScale: 1, cooldownScale: 1, animScale: 1, knockbackScale: 1 }),
    Object.freeze({ move: 'staff-sweep', damageScale: 1.12, rangeScale: 1.08, cooldownScale: 1.08, animScale: 1.08, knockbackScale: 1.2 }),
    Object.freeze({ move: 'staff-finisher', damageScale: 1.32, rangeScale: 1.12, cooldownScale: 1.2, animScale: 1.22, knockbackScale: 1.65 }),
  ]),
  bokken: Object.freeze([
    Object.freeze({ move: 'bokken-strike', damageScale: 0.96, rangeScale: 0.94, cooldownScale: 0.96, animScale: 1, knockbackScale: 0.9 }),
    Object.freeze({ move: 'bokken-crosscut', damageScale: 1.08, rangeScale: 1, cooldownScale: 1.04, animScale: 1.06, knockbackScale: 1.08 }),
    Object.freeze({ move: 'bokken-finisher', damageScale: 1.24, rangeScale: 1.04, cooldownScale: 1.14, animScale: 1.16, knockbackScale: 1.35 }),
  ]),
  nunchucks: Object.freeze([
    Object.freeze({ move: 'nunchucks-spin', damageScale: 0.92, rangeScale: 0.88, cooldownScale: 0.9, animScale: 0.92, knockbackScale: 0.82 }),
    Object.freeze({ move: 'nunchucks-crack', damageScale: 1.08, rangeScale: 0.96, cooldownScale: 0.98, animScale: 1, knockbackScale: 1.08 }),
    Object.freeze({ move: 'nunchucks-flurry', damageScale: 1.22, rangeScale: 1.02, cooldownScale: 1.12, animScale: 1.14, knockbackScale: 1.3 }),
  ]),
  katana: Object.freeze([
    Object.freeze({ move: 'katana-slash', damageScale: 1, rangeScale: 1, cooldownScale: 1, animScale: 1, knockbackScale: 1 }),
    Object.freeze({ move: 'katana-crosscut', damageScale: 1.1, rangeScale: 1.04, cooldownScale: 1.06, animScale: 1.08, knockbackScale: 1.18 }),
    Object.freeze({ move: 'katana-finisher', damageScale: 1.3, rangeScale: 1.1, cooldownScale: 1.18, animScale: 1.2, knockbackScale: 1.6 }),
  ]),
});

export const WEAPON_COMBO_WINDOW = 1.18;

export interface WeaponComboStep extends WeaponComboMove {
  step: number; length: number; window: number;
}

export function weaponComboMove(
  weapon: string, previousStep = -1, remainingWindow = 0,
): WeaponComboStep | null {
  const chain = COMBOS[weapon];
  if (!chain) return null;
  const continuing = Number.isInteger(previousStep)
    && previousStep >= 0 && previousStep < chain.length
    && Number.isFinite(remainingWindow) && remainingWindow > 0;
  const step = continuing ? (previousStep + 1) % chain.length : 0;
  return { ...chain[step], step, length: chain.length, window: WEAPON_COMBO_WINDOW };
}

/** Scaled combat numbers for one combo step against the base profile. */
export function comboStrikeStats(weapon: string, step: WeaponComboStep): {
  damage: number; range: number; cooldown: number; anim: number; knockback: number;
} {
  const profile = weaponById(weapon);
  return {
    damage: Math.max(1, Math.round(profile.damage * step.damageScale)),
    range: profile.range * step.rangeScale,
    cooldown: profile.cooldown * step.cooldownScale,
    anim: profile.anim * step.animScale,
    knockback: profile.knockback * step.knockbackScale,
  };
}

// --- Procedural poses (donor weapon-poses.js) -----------------------------
// Pure values so combat presentation can be regression-tested without a
// renderer. Angles in radians, matching the donor rig conventions.
const clamp01 = (value: number): number => Math.max(0, Math.min(1, Number(value) || 0));

export interface WeaponAttackPose {
  rightShoulder: number; rightElbow: number;
  leftShoulder: number; leftElbow: number;
  weaponRotationZ: number; torsoTwist: number;
}

export function weaponAttackPose(
  weapon: string, progress = 0, swing = 0, move = '',
): WeaponAttackPose {
  const arc = Math.sin(clamp01(progress) * Math.PI);
  const motion = Number.isFinite(swing) ? swing : 0;

  if (weapon === 'katana' || weapon === 'bokken') {
    const bokken = weapon === 'bokken';
    const variant = move === 'katana-finisher' || move === 'bokken-finisher'
      ? { arm: 1.28, blade: 1.85, twist: 0.38 }
      : move === 'katana-crosscut' || move === 'bokken-crosscut'
        ? { arm: 1.08, blade: 1.55, twist: 0.3 }
        : { arm: 1, blade: 1.3, twist: 0.24 };
    return {
      rightShoulder: -1.5 + arc * 0.38 * variant.arm,
      rightElbow: -0.5 - arc * 0.62 * variant.arm,
      leftShoulder: -0.12 + arc * 0.34 * variant.arm,
      leftElbow: -0.12 - arc * 0.24 * variant.arm,
      weaponRotationZ: motion * variant.blade * (bokken ? 0.92 : 1),
      torsoTwist: motion * variant.twist,
    };
  }

  if (weapon === 'nunchucks') {
    return {
      rightShoulder: -1.42 + arc * 0.62,
      rightElbow: -0.34 - arc * 0.72,
      leftShoulder: -0.28 + arc * 0.42,
      leftElbow: -0.2 - arc * 0.34,
      weaponRotationZ: motion * 2.15 + arc * 0.35,
      torsoTwist: motion * 0.32,
    };
  }

  if (weapon === 'staff') {
    const variant = move === 'staff-finisher'
      ? { arm: 1.22, shaft: 0.72, twist: 0.24 }
      : move === 'staff-sweep'
        ? { arm: 0.9, shaft: 0.52, twist: 0.18 }
        : { arm: 1, shaft: 0.28, twist: 0.12 };
    return {
      rightShoulder: -1.5 - arc * 0.48 * variant.arm,
      rightElbow: -0.5 + arc * 0.18 * variant.arm,
      leftShoulder: -0.12 + arc * 0.28 * variant.arm,
      leftElbow: -0.12 - arc * 0.16 * variant.arm,
      weaponRotationZ: motion === 0 ? 0 : -motion * variant.shaft,
      torsoTwist: -motion * variant.twist,
    };
  }

  return {
    rightShoulder: -0.16, rightElbow: -0.28,
    leftShoulder: -0.12, leftElbow: -0.12,
    weaponRotationZ: 0, torsoTwist: 0,
  };
}

// Pure idle-life motion: breathing lift, torso sway, head tilt and
// weapon-arm drift. Amplitude fades out while walking/crouching/attacking.
export function idleMotion({
  time = 0, walk = 0, crouch = 0, attackProgress = 0, guard = false,
}: {
  time?: number; walk?: number; crouch?: number;
  attackProgress?: number; guard?: boolean;
} = {}): {
  lift: number; torsoSway: number; headTilt: number;
  shoulderDrift: number; weaponSway: number;
} {
  const t = Number.isFinite(time) ? time : 0;
  const activity = Math.max(0, Math.min(1, Math.abs(walk) * 0.8 + crouch * 0.7
    + Math.sin(Math.max(0, Math.min(1, attackProgress)) * Math.PI)));
  const amp = (1 - activity) * (guard ? 0.45 : 1);
  const breath = Math.sin(t * 1.7);
  return {
    lift: breath * 0.012 * amp,
    torsoSway: Math.sin(t * 0.85) * 0.018 * amp,
    headTilt: Math.sin(t * 0.85 + 0.6) * 0.03 * amp,
    shoulderDrift: breath * 0.035 * amp,
    weaponSway: Math.sin(t * 1.15 + 1.2) * 0.045 * amp,
  };
}
