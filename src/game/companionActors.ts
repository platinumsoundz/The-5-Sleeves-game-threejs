// In-world story companion actors (2026-12-15 sector chapters).
//
// Canon debuts from characterProfiles.ts: Korb Book One Chapter 7 (already
// in-world post-Tower 01 in the engine), Lex Book Two Chapter 6, Oscar
// (Earth ally) Book Three Chapter 4, Reegan (Fire ally) Book Four
// Chapter 4. The sector chapters are sequential (Wind -> Water -> Earth ->
// Fire -> Dark region), so Oscar debuts in-world on physically reaching
// the Earth Settlement in Chapter VIII and Reegan on reaching the Fire
// Settlement in Chapter IX — never before their sector, never selectable,
// damage nonlethal (companionRuntime vitals). Lex stays panel/voice only
// in this slice: her Wayfinder voice reaches Ajaye by comms in the Dark
// region chapter (X) and her orders/vitals live in Field Systems, but no
// Lex actor rig is spawned until her own chapter is built. Dark is a
// Darkness-spirit identity/region (domain: null), never a domain; Cipher
// is non-playable and appears only after the first tower.

export type CompanionActorId = 'korb' | 'oscar' | 'reegan';

export interface CompanionActorDef {
  id: CompanionActorId;
  name: string;
  /** Elemental domain of the ally; Dark/Cipher never appear here. */
  domain: 'wind' | 'earth' | 'fire';
  /** Settlement whose physical discovery debuts the actor (null = tower). */
  debutSettlementId: string | null;
  chapter: string;
  /** Formation slot in companionRuntime (STORY_COMPANION_IDS order). */
  memberIndex: number;
  outfitColor: string;
  skinTone: string;
  boltColor: number;
  boltDamage: number;
  announce: string;
}

export const COMPANION_ACTORS: readonly CompanionActorDef[] = Object.freeze([
  Object.freeze({
    id: 'korb', name: 'Korb', domain: 'wind', debutSettlementId: null,
    chapter: 'VI · What Holding Means', memberIndex: 0,
    outfitColor: '#3f6212', skinTone: '#c68642',
    boltColor: 0x4ade80, boltDamage: 11,
    announce: 'Korb falls in beside you — Wind ally, orders in Field Systems (party tab). '
      + 'He is downed, never killed; revive him with [E].',
  }),
  Object.freeze({
    id: 'oscar', name: 'Oscar', domain: 'earth',
    debutSettlementId: 'settlement-earth',
    chapter: 'VIII · The Basalt Road', memberIndex: 2,
    outfitColor: '#57534e', skinTone: '#8d5524',
    boltColor: 0xf59e0b, boltDamage: 13,
    announce: 'Oscar falls in beside you — Earth ally of the Earth Settlement, '
      + 'orders in Field Systems (party tab). Downed, never killed; revive him with [E].',
  }),
  Object.freeze({
    id: 'reegan', name: 'Reegan', domain: 'fire',
    debutSettlementId: 'settlement-fire',
    chapter: 'IX · The Ember Road', memberIndex: 3,
    outfitColor: '#7c2d12', skinTone: '#c68642',
    boltColor: 0xf97316, boltDamage: 14,
    announce: 'Reegan falls in beside you — Fire ally of the Fire Settlement, '
      + 'orders in Field Systems (party tab). Downed, never killed; revive him with [E].',
  }),
]);

export function companionActorDef(id: string): CompanionActorDef | null {
  return COMPANION_ACTORS.find((a) => a.id === id) ?? null;
}

/**
 * Actor is live only in story mode after Tower 01 (Cipher/companion
 * canon gate) and, for Oscar/Reegan, after physically discovering their
 * debut settlement. Banked discovery from an earlier session counts.
 */
export function companionActorActive(
  def: CompanionActorDef,
  ctx: { towerStabilized: boolean; discoveredSettlementIds: readonly string[] },
): boolean {
  if (!ctx.towerStabilized) return false;
  if (def.debutSettlementId === null) return true;
  return ctx.discoveredSettlementIds.includes(def.debutSettlementId);
}

/** Lex: panel/voice only in this slice — explicitly no in-world actor. */
export const LEX_PRESENCE = Object.freeze({
  id: 'lex', name: 'Lex', actor: false, panelOnly: true,
  debut: 'Book Two · Chapter 6',
  statusLabel: 'Panel / voice only — Wayfinder comms, no in-world actor yet',
  darkRegionVoice:
    'Lex (Wayfinder comms): Dark road held, Ajaye. It is a region and a '
    + 'Darkness-spirit identity — not a fifth domain, and nothing here is '
    + 'yours to select. I will walk it with you when my chapter comes; '
    + 'until then, my voice and the panel are what you get.',
});

/** Panel status line per companion (Field Systems party tab). */
export function companionPresenceLabel(id: string): string {
  if (id === 'lex') return LEX_PRESENCE.statusLabel;
  const def = companionActorDef(id);
  if (!def) return 'Panel only';
  return def.debutSettlementId === null
    ? `In-world actor after Tower 01 · ${def.chapter}`
    : `In-world actor from the ${def.domain === 'earth' ? 'Earth' : 'Fire'} Settlement · ${def.chapter}`;
}
