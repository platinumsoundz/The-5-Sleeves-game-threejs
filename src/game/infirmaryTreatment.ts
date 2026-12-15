// Infirmary-treatment prompt — the in-world front end for the
// existing carried-treatment systems, not a second healing system
// and not a free heal.
//
// End to end: buy/craft treatment in the shop/workbench [B]
// (med pack, trauma kit, antidote) -> step inside an enterable
// infirmary, near its treatment bed -> [E] uses one carried med
// pack through the engine's existing useConsumable('med') (+55 HP,
// item consumed, exactly as pressing [H]) when hurt; otherwise it
// guides to the carried trauma kit [6] / antidote [N] or back to
// [B]. The infirmary grants nothing, waives no item cost, and never
// touches credits/paid balance (Shards are in-game only).
//
// The prompt only fires inside the building (local-footprint test),
// so standing behind the back wall outside never triggers it through
// the wall, and only within the station's interact radius.

import type { EnterableBuildingHandle } from './blueprintWorld';
import { isInsideEnterableBuilding } from './hearthCooking';

/** Carried-treatment snapshot the prompt reads (engine stats). */
export interface TreatmentVitals {
  hp: number;
  maxHp: number;
  medPacks: number;
  traumaKits: number;
  antidotes: number;
  contamination: number;
  disease: string;
}

const count = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/**
 * The treatment station the player can use right now: inside its
 * infirmary and within the station radius of the bed. Null outside,
 * behind a wall, too far away, or for inns/forges (no station).
 */
export function usableTreatmentStation(
  buildings: readonly EnterableBuildingHandle[], x: number, z: number,
): EnterableBuildingHandle | null {
  for (const building of buildings) {
    const station = building.treatmentStation;
    if (!station) continue;
    if (!isInsideEnterableBuilding(building, x, z)) continue;
    if (Math.hypot(x - station.position.x, z - station.position.z)
      <= station.interactRadius) return building;
  }
  return null;
}

export type TreatmentAction = 'use-med-pack' | 'guidance';

export interface TreatmentView {
  action: TreatmentAction;
  /** Nearby-prompt label. */
  label: string;
  hurt: boolean;
  medPacks: number;
  traumaKits: number;
  antidotes: number;
  grants: false;
}

export function treatmentView(
  building: EnterableBuildingHandle, vitals: TreatmentVitals,
): TreatmentView {
  const station = building.treatmentStation?.label ?? 'Treatment Bed';
  const maxHp = Number.isFinite(vitals.maxHp) && vitals.maxHp > 0
    ? vitals.maxHp : 100;
  const hp = Number.isFinite(vitals.hp)
    ? Math.min(maxHp, Math.max(0, vitals.hp)) : maxHp;
  const medPacks = count(vitals.medPacks);
  const traumaKits = count(vitals.traumaKits);
  const antidotes = count(vitals.antidotes);
  const hurt = hp < maxHp || count(vitals.contamination) > 0;
  const base = { hurt, medPacks, traumaKits, antidotes, grants: false as const };
  if (hurt && medPacks > 0) {
    return {
      ...base, action: 'use-med-pack',
      label: `[E] ${station} — use a carried med pack (+55 HP, `
        + `${medPacks} carried; same as [H])`,
    };
  }
  if (hurt && traumaKits > 0) {
    return {
      ...base, action: 'guidance',
      label: `[E] ${station} — no med pack carried; trauma kit [6] `
        + `(${traumaKits} carried) fully heals, or stock up in the shop [B]`,
    };
  }
  if (hurt) {
    return {
      ...base, action: 'guidance',
      label: `[E] ${station} — no treatment carried; buy/craft a med `
        + 'pack or trauma kit in the shop/workbench [B]',
    };
  }
  return {
    ...base, action: 'guidance',
    label: `[E] ${station} — you are at full health; carried: `
      + `${medPacks} med pack(s) [H], ${traumaKits} trauma kit(s) [6], `
      + `${antidotes} antidote(s) [N]`,
  };
}

export interface TreatmentResult {
  /** True only when the engine should consume a carried med pack. */
  ok: boolean;
  action: TreatmentAction;
  message: string;
  grants: false;
}

/**
 * Use the treatment bed once. Pure decision only: when it returns
 * ok, the engine executes its existing useConsumable('med'), which
 * consumes one carried med pack and applies the usual +55 HP /
 * contamination reduction. Guidance changes no inventory or stats.
 */
export function useTreatment(
  building: EnterableBuildingHandle, vitals: TreatmentVitals,
): TreatmentResult {
  const view = treatmentView(building, vitals);
  if (view.action === 'use-med-pack') {
    return {
      ok: true, action: view.action, grants: false,
      message: `${building.label}: using one carried med pack at the `
        + 'treatment bed (+55 HP, item consumed — no free heal).',
    };
  }
  return {
    ok: false, action: 'guidance', grants: false,
    message: `${building.label}: ${view.label.replace(/^\[E\] [^—]+— /, '')}`,
  };
}
