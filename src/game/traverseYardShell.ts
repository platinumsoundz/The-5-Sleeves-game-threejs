// Traverse Yard universal tailoring: the one descriptor tying the three
// slices into the shared shell (Studioz startup -> 30s Logo 1 preview ->
// title -> main -> pause / Quick Settings / settings -> HUD), instead of
// a hub-only island. Pure: App/MinigamesHub/TraverseYard render from it.
//
// Canon: selectable domains are Wind/Water/Earth/Fire only. Dark is
// Kael's bonded Darkness spirit and Cipher is Ajaye's bonded ally —
// neither is a domain, palette pick, slot element or achievement gate.
// Music: menu context = Sakura Haze (PA-0397) via presentation BGM
// policy; Darkness Awaits is dark/Kael/preview only, never yard BGM.
// Guild host music still wins through guildBridge when embedded.
import { DOMAIN_LIST } from './canon';
import { sanitizeMinigameDomain } from './minigames';
import {
  sanitiseSlotsState, splitActive, activeGuests,
  type ControllerSlotsState, type PlayerSlot,
} from './splitscreen';
import type { ElementDomain } from '../types/game';

export type TraverseSlice = 'settlement' | 'bmx' | 'voxel';

export const TRAVERSE_YARD_SHELL = Object.freeze({
  id: 'traverse-yard',
  title: 'Traverse Yard',
  slices: Object.freeze([
    Object.freeze({ id: 'settlement' as TraverseSlice, label: 'Settlement', blurb: 'Perches, residents and daily routines.' }),
    Object.freeze({ id: 'bmx' as TraverseSlice, label: 'BMX & Pelican', blurb: 'Non-canon sport course; pelican scouts rings.' }),
    Object.freeze({ id: 'voxel' as TraverseSlice, label: 'Voxel Yard', blurb: 'Build the blueprint block by block.' }),
  ]),
  // Every universal surface that must reach (or frame) the yard.
  entryPoints: Object.freeze([
    'studioz-startup', 'logo1-preview-30s', 'logo', 'title', 'main-menu',
    'pause', 'quick-settings', 'settings', 'hud', 'minigames-hub',
  ]),
  domains: Object.freeze(DOMAIN_LIST.map((d) => d.id)),
  canonNote: 'Dark is Kael’s bonded spirit; Cipher is Ajaye’s bonded ally. Neither is a selectable domain.',
  music: Object.freeze({ context: 'menu', title: 'Sakura Haze', assetId: 'PA-0397', guildHostWins: true }),
  art: Object.freeze({ logo: 'assets/logo/the-5-sleeves-logo.png', background: 'backgrounds/title-menu-bg.jpg' }),
  guild: Object.freeze({ returnLabel: 'Return to Guild', screenState: 'playing', pausedState: 'paused' }),
  controllers: Object.freeze(['touch', 'keyboard-mouse', 'gamepad', 'guild-phone', 'keyboard-p2']),
  splitscreen: Object.freeze({ maxPlayers: 4, layouts: Object.freeze(['side-by-side', 'top-bottom', 'trio', 'quadrant']) }),
  save: Object.freeze({ store: 'minigamesBest', scope: 'local-device', displayOnly: true }),
  achievements: Object.freeze(['traverse-first', 'traverse-all', 'traverse-bmx', 'traverse-voxel']),
});

export interface TraverseProfile {
  heroName: string;
  attunement: ElementDomain;
  domainLabel: string;
  domainColour: string;
  slots: ControllerSlotsState;
  activePlayers: PlayerSlot[];
  splitscreen: boolean;
}

/** Forged-safe profile/slot view for the yard HUD. Dark/Cipher attunement
 *  or slot elements sanitise away (water / slot defaults). */
export function traverseProfile(input: {
  heroName?: unknown;
  attunement?: unknown;
  slots?: unknown;
} = {}): TraverseProfile {
  const attunement = sanitizeMinigameDomain(input.attunement);
  const domain = DOMAIN_LIST.find((d) => d.id === attunement) ?? DOMAIN_LIST[1];
  const slots = sanitiseSlotsState(input.slots);
  const name = typeof input.heroName === 'string'
    // eslint-disable-next-line no-control-regex -- strip control chars
    ? input.heroName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24) : '';
  return {
    heroName: name || 'Ajaye',
    attunement,
    domainLabel: domain.name,
    domainColour: domain.color,
    slots,
    activePlayers: [slots.slots[0], ...activeGuests(slots)],
    splitscreen: splitActive(slots),
  };
}

export const isTraverseSlice = (v: unknown): v is TraverseSlice =>
  v === 'settlement' || v === 'bmx' || v === 'voxel';
