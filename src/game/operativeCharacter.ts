import type { CharacterConfig } from '../types/game';
import {
  buildCharacterFromConfig, type ArticulatedCharacter,
} from './characterBuilder';
import {
  OPERATIVE_DOMAIN_HEX, operativeBodyModel, parseOperativeConfig,
  type KaykitAnimState, type OperativeCharacterConfig,
} from './kaykitOperatives';

/**
 * Reusable operative character API — the one entry point other Sleeves
 * games (and this game's studio/NPC/fighter paths) build characters
 * through. A plain JSON OperativeCharacterConfig (kaykitOperatives.ts)
 * fully describes the character: body variant, domain, skin/hair/
 * clothing/Sleeve colours, Sleeve side, height/bulk proportions,
 * accessory toggles and initial animation state. The same config JSON
 * is portable across games; each game only needs kaykitOperatives.ts,
 * assetLoader.ts and a rig builder honouring OperativeBuildOptions.
 *
 * Rendering: KayKit CC0 bodies load animated from the pinned CDN;
 * any failure (offline, timeout) transparently returns the procedural
 * rig in the same colours/domain, so callers never branch on network.
 */

export type {
  KaykitAnimState, OperativeCharacterConfig,
} from './kaykitOperatives';
export {
  OPERATIVE_PRESETS, defaultOperativeConfig, parseOperativeConfig,
  serializeOperativeConfig,
} from './kaykitOperatives';

function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16) || 0xffffff;
}

/** Map a portable operative config onto this game's CharacterConfig. */
export function operativeToCharacterConfig(
  raw: OperativeCharacterConfig, id = 'operative',
): CharacterConfig {
  const config = parseOperativeConfig(raw);
  return {
    id,
    name: config.name,
    isAjaye: false,
    bodyModel: operativeBodyModel(config),
    hairModel: 'none',
    weaponModel: 'none',
    sleeveDomain: config.domain,
    outfitColor: config.colours.clothing,
    skinTone: config.colours.skin,
  };
}

/** Build a ready-to-animate operative rig from a portable config.
 *  Drive it per frame with animateCharacterRig (full game input) or
 *  setOperativeAnimation below (simple state + speed, for other games
 *  and previews). */
export async function buildOperativeCharacter(
  raw: OperativeCharacterConfig, id = 'operative',
  overrides: { weaponModel?: string } = {},
): Promise<ArticulatedCharacter> {
  const config = parseOperativeConfig(raw);
  const character = operativeToCharacterConfig(config, id);
  if (overrides.weaponModel) character.weaponModel = overrides.weaponModel;
  return buildCharacterFromConfig(character, {
    sleeveSide: config.sleeve.side,
    sleeveColorHex: config.colours.sleeve
      ? hexToInt(config.colours.sleeve)
      : hexToInt(OPERATIVE_DOMAIN_HEX[config.domain]),
    sleeveGlow: config.sleeve.glow,
    heightM: config.proportions.heightM,
    bulk: config.proportions.bulk,
    accessories: config.accessories,
    clothingColorHex: hexToInt(config.colours.clothing),
    tintStrength: config.animation.tintStrength,
    initialAnimState: config.animation.initialState,
  });
}

/** Minimal animation driver for previews/other games: set the state,
 *  advance with dt + ground speed. No-op on procedural fallback rigs
 *  (pose those with animateCharacterRig instead). */
export function setOperativeAnimation(
  rig: ArticulatedCharacter, state: KaykitAnimState,
  dt: number, speed = 0,
): void {
  if (!rig.kaykitAnimator) return;
  rig.kaykitAnimator.setState(state);
  rig.kaykitAnimator.update(dt, speed);
}
