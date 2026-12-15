// Settlement service directory (mass-dev slice B, local only, not
// playtested): the world/map linked feature that was missing. All 50
// spoke-settlement buildings are enterable with grant-free stations
// (blueprintWorld BUILDING_ENTERABILITY_AUDIT 50/50) and the route
// planner can walk you to a settlement, but no surface answered
// "where is the nearest forge / infirmary / open shop, what does it
// actually do, and how do I get there?" — the minimap only plotted a
// generic £ at each settlement. This pure module derives the answer
// from data that already exists, so map surfaces agree:
//
// - Buildings: sharedWorldDesign WORLD_PLACEMENTS (the same locked
//   Blueprint A placements blueprintWorld builds in place), spoke
//   regions only. Centre-ring placements are NOT listed: they are not
//   in the 50 enterable buildings, so no centre service is claimed.
// - Settlements/domains: atlasMirror ATLAS_SETTLEMENTS. Dark entries
//   carry domain: null (Darkness-spirit identity, never a domain);
//   Cipher has no placement/settlement and can never appear.
// - Guidance: routePlanner.planSpokeRoute legs/ETAs to the owning
//   settlement. Display/guidance only: listing, filtering or pinning
//   grants nothing, unlocks no travel/discovery, buys/sells/heals
//   nothing. Shop prices stay in Shards, never credits/paid balance.
// - Glyphs mirror blueprintWorld BLUEPRINT_MARKER_LEGEND and shop
//   hours mirror WORLD_POLISH.shopHours; the check script asserts
//   parity so the directory cannot drift from the world markers.

import {
  ATLAS_SETTLEMENTS, type AtlasDomainId, type AtlasPoint,
} from './atlasMirror';
import { WORLD_PLACEMENTS } from './sharedWorldDesign';
import { guidanceTo } from './handoverSystems';
import { planSpokeRoute, type SpokeRoutePlan } from './routePlanner';

export type ServiceKind = 'shop' | 'inn' | 'forge' | 'infirmary'
  | 'archive' | 'lodge' | 'atelier' | 'stable' | 'house';

export const SERVICE_KIND_ORDER: readonly ServiceKind[] = Object.freeze([
  'shop', 'inn', 'forge', 'infirmary', 'archive', 'lodge',
  'atelier', 'stable', 'house',
]);

/** Mirrors blueprintWorld WORLD_POLISH.shopHours (parity-checked). */
export const SERVICE_SHOP_HOURS = Object.freeze({ opens: 7, closes: 21 });

/** Keeper names mirror blueprintWorld SHOP_KEEPERS (parity-checked). */
export const SERVICE_SHOP_KEEPERS: Readonly<Record<string, string>> =
  Object.freeze({
    wind: 'Wren the Wind Trader',
    water: 'Mara the Tide Trader',
    earth: 'Bram the Stone Trader',
    fire: 'Sable the Ember Trader',
    dark: 'Nocturne the Mist Trader',
  });

interface ServiceKindMeta {
  /** Same glyph as BLUEPRINT_MARKER_LEGEND for this kind. */
  glyph: string;
  label: string;
  /** What the in-world station fronts; it grants nothing itself. */
  station: string;
  detail: string;
}

export const SERVICE_KIND_META: Readonly<Record<ServiceKind, ServiceKindMeta>> =
  Object.freeze({
    shop: Object.freeze({
      glyph: '£', label: 'Shop',
      station: 'Keeper stall + counter',
      detail: 'Canon catalogue for Shards (never credits). '
        + `Keeper trades ${SERVICE_SHOP_HOURS.opens}:00–${SERVICE_SHOP_HOURS.closes}:00; `
        + 'the counter itself buys/sells nothing.',
    }),
    inn: Object.freeze({
      glyph: '⌂', label: 'Inn',
      station: 'Hearth cooking',
      detail: 'Cook carried raw fish (Field Cook Kit still required, '
        + 'ingredients still consumed). Shelter indoors.',
    }),
    forge: Object.freeze({
      glyph: '⚒', label: 'Forge',
      station: 'Workbench',
      detail: 'Reports which existing recipes your materials can make; '
        + 'crafting is chosen in the shop/workbench [B]. No free craft.',
    }),
    infirmary: Object.freeze({
      glyph: '✚', label: 'Infirmary',
      station: 'Treatment station',
      detail: 'Fronts carried treatment (med pack / trauma kit / '
        + 'antidote). No free heal — bring your own supplies.',
    }),
    archive: Object.freeze({
      glyph: '▤', label: 'Archive',
      station: 'Reading desk',
      detail: 'Reads the existing Codex in place. Unlocks nothing.',
    }),
    lodge: Object.freeze({
      glyph: '⚑', label: 'Guild Lodge',
      station: 'Notice board',
      detail: 'Bundled developer notices, read in place. '
        + 'Grants and sends nothing.',
    }),
    atelier: Object.freeze({
      glyph: '✂', label: 'Sleeve Atelier',
      station: 'Fitting stand',
      detail: 'Reports your owned/worn armour summary. '
        + 'Equips and buys nothing.',
    }),
    stable: Object.freeze({
      glyph: '♞', label: 'Stable',
      station: 'Tack rack',
      detail: 'Reports selected mount / first unlock requirement. '
        + 'Unlocks and summons nothing.',
    }),
    house: Object.freeze({
      glyph: '⌂', label: 'House',
      station: 'Household ledger',
      detail: 'Settlement dwelling ledger — not your claimed plot. '
        + 'Claims, builds and stores nothing.',
    }),
  });

export interface ServiceEntry {
  /** Shared-design placement id, e.g. "wind-forge-2". */
  placementId: string;
  kind: ServiceKind;
  glyph: string;
  /** e.g. "Wind Forge" / "Dark Shop" / "Wind House (ring 9)". */
  label: string;
  region: string;
  /** Elemental domain, or null for Dark (never a domain). */
  domain: AtlasDomainId | null;
  settlementId: string;
  settlementLabel: string;
  /** Locked Blueprint A placement coordinates. */
  position: AtlasPoint;
  station: string;
  detail: string;
  /** Shop keeper name; null for every other kind. */
  keeperName: string | null;
  /** Trading hours for shops; null = enterable shelter, no hours. */
  hours: { opens: number; closes: number } | null;
  enterable: true;
  grants: false;
}

const SPOKE_SETTLEMENTS = ATLAS_SETTLEMENTS.filter((s) => !s.isCentre);
const isServiceKind = (item: string): item is ServiceKind =>
  (SERVICE_KIND_ORDER as readonly string[]).includes(item);

const regionTitle = (region: string): string =>
  region.charAt(0).toUpperCase() + region.slice(1);

/** Every enterable spoke-settlement service building (50). */
export const SERVICE_ENTRIES: readonly ServiceEntry[] = Object.freeze(
  WORLD_PLACEMENTS
    .filter((p) => p.region !== 'centre' && isServiceKind(p.item))
    .flatMap((placement): ServiceEntry[] => {
      const settlement = SPOKE_SETTLEMENTS.find(
        (s) => s.affiliation === placement.region);
      if (!settlement || !isServiceKind(placement.item)) return [];
      const kind = placement.item;
      const meta = SERVICE_KIND_META[kind];
      const ring = placement.id.split('-').pop();
      return [Object.freeze({
        placementId: placement.id,
        kind,
        glyph: meta.glyph,
        label: kind === 'house'
          ? `${regionTitle(placement.region)} House (ring ${ring})`
          : `${regionTitle(placement.region)} ${meta.label}`,
        region: placement.region,
        domain: settlement.domain,
        settlementId: settlement.id,
        settlementLabel: settlement.label,
        position: Object.freeze({ x: placement.x, z: placement.z }),
        station: meta.station,
        detail: meta.detail,
        keeperName: kind === 'shop'
          ? SERVICE_SHOP_KEEPERS[placement.region] ?? null : null,
        hours: kind === 'shop' ? { ...SERVICE_SHOP_HOURS } : null,
        enterable: true as const,
        grants: false as const,
      })];
    })
    .sort((a, b) => a.settlementId.localeCompare(b.settlementId)
      || SERVICE_KIND_ORDER.indexOf(a.kind) - SERVICE_KIND_ORDER.indexOf(b.kind)
      || a.placementId.localeCompare(b.placementId)),
);

export interface SettlementServices {
  settlementId: string;
  settlementLabel: string;
  region: string;
  domain: AtlasDomainId | null;
  position: AtlasPoint;
  services: ServiceEntry[];
  /** Straight-line metres from the player, when a position is given. */
  distance: number | null;
  cardinal: string | null;
}

/**
 * Directory grouped by settlement, nearest first when the player
 * position (Atlas space) is known, else locked spoke order.
 */
export function settlementServiceDirectory(
  playerAtlas?: AtlasPoint | null,
): SettlementServices[] {
  const hasPlayer = Boolean(playerAtlas
    && Number.isFinite(playerAtlas.x) && Number.isFinite(playerAtlas.z));
  const groups = SPOKE_SETTLEMENTS.map((settlement) => {
    const guidance = hasPlayer && playerAtlas
      ? guidanceTo(playerAtlas, settlement.position) : null;
    return {
      settlementId: settlement.id,
      settlementLabel: settlement.label,
      region: settlement.affiliation,
      domain: settlement.domain,
      position: settlement.position,
      services: SERVICE_ENTRIES.filter(
        (entry) => entry.settlementId === settlement.id),
      distance: guidance ? Math.round(guidance.distance) : null,
      cardinal: guidance?.cardinal ?? null,
    };
  });
  return hasPlayer
    ? groups.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
    : groups;
}

/** Forged/unknown kinds fail closed to null, never a guessed service. */
export function sanitizeServiceKind(raw: unknown): ServiceKind | null {
  return typeof raw === 'string' && isServiceKind(raw) ? raw : null;
}

/** Is this entry usable at `hour`? Non-shops have no trading hours. */
export function serviceOpenAt(entry: ServiceEntry, hour: unknown): boolean {
  if (!entry.hours) return true;
  if (typeof hour !== 'number' || !Number.isFinite(hour)) return false;
  const h = ((hour % 24) + 24) % 24;
  const { opens, closes } = entry.hours;
  return opens <= closes ? h >= opens && h < closes : h >= opens || h < closes;
}

/** A shut shop this close to opening reads "opening soon". */
export const SERVICE_OPENING_SOON_MINUTES = 60;

export type ServiceOpenStatus =
  | 'open' | 'opening-soon' | 'closed' | 'shelter' | 'unknown';

export interface ServiceOpenState {
  status: ServiceOpenStatus;
  /** True/false only when a real hour is known; null = no claim. */
  openNow: boolean | null;
  /** Glyph + word label, never colour alone. */
  label: string;
  minutesUntilOpen: number | null;
  minutesUntilClose: number | null;
}

const hourText = (hour: number): string =>
  `${String(Math.floor(((hour % 24) + 24) % 24)).padStart(2, '0')}:00`;

/**
 * Truthful open state at the engine's in-game `hour`
 * (atmospherePlan.hour, the same hour the shop keeper judges
 * trading by). No finite hour = 'unknown': trading hours may be
 * shown, but no open/closed/opening-soon claim is made and no
 * clock is invented. Non-shops are enterable shelter, no hours.
 */
export function serviceOpenState(
  entry: ServiceEntry, hour: unknown,
): ServiceOpenState {
  if (!entry.hours) {
    return {
      status: 'shelter', openNow: true, label: '⌂ Enterable shelter',
      minutesUntilOpen: null, minutesUntilClose: null,
    };
  }
  if (typeof hour !== 'number' || !Number.isFinite(hour)) {
    return {
      status: 'unknown', openNow: null,
      label: '○ Hours only — world clock unavailable',
      minutesUntilOpen: null, minutesUntilClose: null,
    };
  }
  const h = ((hour % 24) + 24) % 24;
  const { opens, closes } = entry.hours;
  if (serviceOpenAt(entry, h)) {
    const span = opens <= closes ? closes - h : (closes + 24 - h) % 24;
    return {
      status: 'open', openNow: true,
      label: `● Open now · closes ${hourText(closes)}`,
      minutesUntilOpen: null,
      minutesUntilClose: Math.round(span * 60),
    };
  }
  const untilOpen = ((opens - h) % 24 + 24) % 24;
  const minutesUntilOpen = Math.ceil(untilOpen * 60);
  if (minutesUntilOpen <= SERVICE_OPENING_SOON_MINUTES) {
    return {
      status: 'opening-soon', openNow: false,
      label: `◐ Opening soon · opens ${hourText(opens)}`
        + ` (in ${minutesUntilOpen}m)`,
      minutesUntilOpen, minutesUntilClose: null,
    };
  }
  return {
    status: 'closed', openNow: false,
    label: `○ Closed · opens ${hourText(opens)}`,
    minutesUntilOpen, minutesUntilClose: null,
  };
}

export interface NearestService {
  entry: ServiceEntry;
  /** Straight-line metres to the building placement. */
  distance: number;
  cardinal: string;
  /** Spoke-road route legs/ETAs to the owning settlement. */
  route: SpokeRoutePlan | null;
  /** Only meaningful for shops when an hour is supplied. */
  openNow: boolean | null;
  /** Full open/opening-soon/closed/shelter/unknown state. */
  openState: ServiceOpenState;
}

/**
 * Nearest service of a kind from an Atlas-space position. With
 * `openOnly` + a finite hour, shut shops are skipped (the next
 * settlement's keeper may still be trading); without an hour no
 * open/closed claim is made (`openNow: null` for shops).
 */
export function nearestService(
  kind: unknown,
  playerAtlas: AtlasPoint | null | undefined,
  opts: { hour?: number | null; openOnly?: boolean } = {},
): NearestService | null {
  const safeKind = sanitizeServiceKind(kind);
  if (!safeKind || !playerAtlas
    || !Number.isFinite(playerAtlas.x) || !Number.isFinite(playerAtlas.z)) {
    return null;
  }
  const hasHour = typeof opts.hour === 'number' && Number.isFinite(opts.hour);
  const candidates = SERVICE_ENTRIES
    .filter((entry) => entry.kind === safeKind)
    .filter((entry) => !(opts.openOnly && hasHour)
      || serviceOpenAt(entry, opts.hour))
    .map((entry) => ({ entry, guidance: guidanceTo(playerAtlas, entry.position) }))
    .sort((a, b) => a.guidance.distance - b.guidance.distance);
  const best = candidates[0];
  if (!best) return null;
  return {
    entry: best.entry,
    distance: Math.round(best.guidance.distance),
    cardinal: best.guidance.cardinal,
    route: planSpokeRoute(playerAtlas, best.entry.settlementId),
    openNow: best.entry.hours
      ? (hasHour ? serviceOpenAt(best.entry, opts.hour) : null)
      : true,
    openState: serviceOpenState(best.entry, hasHour ? opts.hour : null),
  };
}

/** Case-insensitive text/kind filter for the directory search box. */
export function filterServiceEntries(
  query: unknown,
  kind?: unknown,
): ServiceEntry[] {
  const safeKind = kind === undefined || kind === 'all'
    ? null : sanitizeServiceKind(kind);
  if (kind !== undefined && kind !== 'all' && !safeKind) return [];
  const text = typeof query === 'string'
    ? query.trim().toLowerCase().slice(0, 64) : '';
  return SERVICE_ENTRIES.filter((entry) => {
    if (safeKind && entry.kind !== safeKind) return false;
    if (!text) return true;
    const haystack = (`${entry.label} ${entry.settlementLabel} ${entry.kind} `
      + `${entry.station} ${entry.keeperName ?? ''}`).toLowerCase();
    return text.split(/\s+/).every((word) => haystack.includes(word));
  });
}

/** One-line legend shared by the directory (glyph + word, not colour). */
export const SERVICE_DIRECTORY_LEGEND = SERVICE_KIND_ORDER
  .map((kind) => `${SERVICE_KIND_META[kind].glyph} ${SERVICE_KIND_META[kind].label}`)
  .join(' · ');
