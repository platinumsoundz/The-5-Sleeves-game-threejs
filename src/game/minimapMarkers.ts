import {
  atlasPointPercent, atlasToDiorama, resolveAtlasId,
  type AtlasDomainId, type AtlasId, type AtlasPoint,
} from './atlasMirror';
import type { MinimapSnapshot, MissionObjective } from '../types/game';

/**
 * Objective + companion map markers (world/map linked feature).
 *
 * Before this, the radar plotted enemies/pylons/settlements and the
 * route-planner pin, but the *active quest objective* had no marker
 * anywhere and companions (Korb/Oscar/Reegan) were indistinguishable
 * from generic friendly NPC dots — a downed companion looked exactly
 * like a standing shopkeeper. This module derives both markers from
 * data that already exists, for the radar, the Blueprint A disc
 * inset and the World Map, so every map surface agrees:
 *
 * - Objective: the active mission (same selection rule as
 *   questChain.summariseQuestChain: status 'active', else first
 *   incomplete) located by its existing `atlasId` on the locked
 *   Blueprint A atlas. A mission with no atlasId (old saves) or a
 *   forged one yields NO marker — a location is never invented.
 *   Display/guidance only: it grants nothing, unlocks no travel and
 *   completes nothing. Dark objectives carry `domain: null` (a
 *   Darkness-spirit region, never a selectable domain); Cipher has
 *   no atlas entry and can never be an objective marker.
 * - Companions: snapshot NPC rows the engine tags
 *   `activity: 'companion'`, deduped by id, finite coords only.
 *   Downed state comes from the engine's explicit `downed` flag
 *   (name-suffix fallback for older snapshots). Markers are
 *   shape + initial letter + label, never colour alone; a downed
 *   companion gets a cross glyph so revive urgency reads at a
 *   glance. Lex is panel/voice only and never appears here.
 */

export const OBJECTIVE_GLYPH = '✦';
export const COMPANION_GLYPH = '◎';
export const COMPANION_DOWNED_GLYPH = '✚';

export interface ObjectiveMarker {
  missionId: string;
  title: string;
  chapter: string | null;
  atlasId: AtlasId;
  /** Atlas entry label, e.g. "Wind Tower" / "Dark Settlement". */
  placeLabel: string;
  /** Elemental domain, or null for centre/Dark (never a domain). */
  domain: AtlasDomainId | null;
  glyph: typeof OBJECTIVE_GLYPH;
  /** Exact locked Blueprint A coordinates. */
  atlasPosition: AtlasPoint;
  /** Same point projected into playable diorama space (radar/tactical). */
  dioramaPosition: AtlasPoint;
  /** Disc-inset / atlas-tab percentages (0-100). */
  xPercent: number;
  yPercent: number;
  /** Shape + text label; never colour alone. */
  label: string;
  grants: false;
  unlocksTravel: false;
}

export function objectiveMarker(
  missions: readonly MissionObjective[] | null | undefined,
): ObjectiveMarker | null {
  if (!missions?.length) return null;
  const active = missions.find((mission) => mission.status === 'active')
    ?? missions.find((mission) => !mission.completed)
    ?? null;
  if (!active || active.completed) return null;
  const entry = resolveAtlasId(active.atlasId);
  if (!entry) return null;
  const percent = atlasPointPercent(entry.position);
  return {
    missionId: active.id,
    title: active.title,
    chapter: active.chapter ?? null,
    atlasId: entry.id,
    placeLabel: entry.label,
    domain: entry.domain,
    glyph: OBJECTIVE_GLYPH,
    atlasPosition: entry.position,
    dioramaPosition: atlasToDiorama(entry.position),
    xPercent: percent.xPercent,
    yPercent: percent.yPercent,
    label: `Objective ${OBJECTIVE_GLYPH} ${active.title} — ${entry.label}`,
    grants: false,
    unlocksTravel: false,
  };
}

export interface CompanionMarker {
  id: string;
  /** Display name without any "(down)" suffix. */
  name: string;
  /** First letter, drawn inside the ring (shape + letter, not colour). */
  initial: string;
  x: number;
  z: number;
  downed: boolean;
  glyph: typeof COMPANION_GLYPH | typeof COMPANION_DOWNED_GLYPH;
  /** e.g. "Korb (companion)" / "Oscar (companion, down — revive)". */
  label: string;
}

type SnapshotNpc = NonNullable<MinimapSnapshot['npcs']>[number];

export function companionMarkers(
  npcs: readonly SnapshotNpc[] | null | undefined,
): CompanionMarker[] {
  if (!npcs?.length) return [];
  const seen = new Set<string>();
  const markers: CompanionMarker[] = [];
  for (const npc of npcs) {
    if (npc.activity !== 'companion') continue;
    if (!Number.isFinite(npc.x) || !Number.isFinite(npc.z)) continue;
    const rawName = (npc.name ?? npc.id ?? 'Companion').trim();
    const downed = npc.downed === true || /\(down\)\s*$/i.test(rawName);
    const name = rawName.replace(/\s*\(down\)\s*$/i, '').trim() || 'Companion';
    const id = npc.id ?? name.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    markers.push({
      id,
      name,
      initial: name.charAt(0).toUpperCase(),
      x: npc.x,
      z: npc.z,
      downed,
      glyph: downed ? COMPANION_DOWNED_GLYPH : COMPANION_GLYPH,
      label: downed
        ? `${name} (companion, down — reach them to revive)`
        : `${name} (companion)`,
    });
  }
  return markers;
}

/** Generic friendly-NPC rows only (companions get their own marker). */
export function friendlyNpcRows(
  npcs: readonly SnapshotNpc[] | null | undefined,
): SnapshotNpc[] {
  return (npcs ?? []).filter((npc) => npc.activity !== 'companion');
}

/** One-line legend shared by radar, disc inset and World Map. */
export const MINIMAP_MARKER_LEGEND =
  `${OBJECTIVE_GLYPH} objective · ${COMPANION_GLYPH} companion (initial) · `
  + `${COMPANION_DOWNED_GLYPH} companion down`;
