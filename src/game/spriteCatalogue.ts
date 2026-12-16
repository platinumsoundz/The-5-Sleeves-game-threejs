// NPC/enemy sprite catalogue (data only, mirrored across Sleeves games).
// Sprites ship in assets/sprites25d; runtimeEligible
// false, so renderers use the monogram/palette fallback and make zero
// requests. Dark is a Darkness-spirit identity, never a fifth domain;
// the four domains are Wind, Water, Earth and Fire only.
export type SpriteKind = 'npc' | 'enemy' | 'boss';
export type SpriteDomain = 'wind' | 'water' | 'earth' | 'fire';
export interface SpriteCatalogueEntry {
  id: string; aliases: readonly string[]; kind: SpriteKind; name: string;
  role: string; domain: SpriteDomain | null;
  affinity: 'darkness-spirit' | null; monogram: string; palette: string;
  spriteUri: string | null; runtimeEligible: boolean;
}
export const SPRITE_CATALOGUE: readonly SpriteCatalogueEntry[] = [
  { id: 'npc-ajaye', aliases: [], kind: 'npc', name: 'Ajaye', role: 'hero', domain: null, affinity: null, monogram: 'A', palette: '#2563eb', spriteUri: 'assets/sprites25d/npc-ajaye.png', runtimeEligible: true },
  { id: 'npc-sensei', aliases: ['sensei'], kind: 'npc', name: 'Sensei', role: 'mentor', domain: null, affinity: null, monogram: 'S', palette: '#e8c66f', spriteUri: 'assets/sprites25d/npc-sensei.png', runtimeEligible: true },
  { id: 'npc-merchant', aliases: ['merchant'], kind: 'npc', name: 'Merchant', role: 'merchant', domain: null, affinity: null, monogram: 'M', palette: '#f59e0b', spriteUri: 'assets/sprites25d/npc-merchant.png', runtimeEligible: true },
  { id: 'npc-villager-wind', aliases: ['villager-wind'], kind: 'npc', name: 'Wind Villager', role: 'villager', domain: 'wind', affinity: null, monogram: 'W', palette: '#4ade80', spriteUri: 'assets/sprites25d/npc-villager-wind.png', runtimeEligible: true },
  { id: 'npc-villager-water', aliases: ['villager-water'], kind: 'npc', name: 'Water Villager', role: 'villager', domain: 'water', affinity: null, monogram: 'W', palette: '#38bdf8', spriteUri: 'assets/sprites25d/npc-villager-water.png', runtimeEligible: true },
  { id: 'npc-villager-earth', aliases: ['villager-earth'], kind: 'npc', name: 'Earth Villager', role: 'villager', domain: 'earth', affinity: null, monogram: 'E', palette: '#f59e0b', spriteUri: 'assets/sprites25d/npc-villager-earth.png', runtimeEligible: true },
  { id: 'npc-villager-fire', aliases: ['villager-fire'], kind: 'npc', name: 'Fire Villager', role: 'villager', domain: 'fire', affinity: null, monogram: 'F', palette: '#fb7185', spriteUri: 'assets/sprites25d/npc-villager-fire.png', runtimeEligible: true },
  { id: 'npc-villager-dark', aliases: ['villager-dark'], kind: 'npc', name: 'Dark Villager', role: 'villager', domain: null, affinity: 'darkness-spirit', monogram: 'D', palette: '#a78bfa', spriteUri: 'assets/sprites25d/npc-villager-dark.png', runtimeEligible: true },
  { id: 'enemy-wind', aliases: [], kind: 'enemy', name: 'Wind Enemy', role: 'hostile', domain: 'wind', affinity: null, monogram: 'W', palette: '#4ade80', spriteUri: 'assets/sprites25d/enemy-wind.png', runtimeEligible: true },
  { id: 'enemy-water', aliases: [], kind: 'enemy', name: 'Water Enemy', role: 'hostile', domain: 'water', affinity: null, monogram: 'W', palette: '#38bdf8', spriteUri: 'assets/sprites25d/enemy-water.png', runtimeEligible: true },
  { id: 'enemy-earth', aliases: [], kind: 'enemy', name: 'Earth Enemy', role: 'hostile', domain: 'earth', affinity: null, monogram: 'E', palette: '#f59e0b', spriteUri: 'assets/sprites25d/enemy-earth.png', runtimeEligible: true },
  { id: 'enemy-fire', aliases: [], kind: 'enemy', name: 'Fire Enemy', role: 'hostile', domain: 'fire', affinity: null, monogram: 'F', palette: '#fb7185', spriteUri: 'assets/sprites25d/enemy-fire.png', runtimeEligible: true },
  { id: 'enemy-dark', aliases: [], kind: 'enemy', name: 'Dark Enemy', role: 'hostile', domain: null, affinity: 'darkness-spirit', monogram: 'D', palette: '#a78bfa', spriteUri: 'assets/sprites25d/enemy-dark.png', runtimeEligible: true },
  { id: 'enemy-drone', aliases: ['drone'], kind: 'enemy', name: 'Drone', role: 'hostile', domain: null, affinity: null, monogram: 'D', palette: '#67e8f9', spriteUri: 'assets/sprites25d/enemy-drone.png', runtimeEligible: true },
  { id: 'boss-rust-warden', aliases: [], kind: 'boss', name: 'Rust Warden', role: 'boss', domain: null, affinity: null, monogram: 'R', palette: '#fb923c', spriteUri: 'assets/sprites25d/boss-rust-warden.png', runtimeEligible: true },
  { id: 'boss-sensei-unheld', aliases: [], kind: 'boss', name: 'Sensei Unheld', role: 'boss', domain: null, affinity: null, monogram: 'U', palette: '#e8c66f', spriteUri: 'assets/sprites25d/boss-sensei-unheld.png', runtimeEligible: true },
  { id: 'boss-gatekeeper', aliases: [], kind: 'boss', name: 'Gatekeeper', role: 'boss', domain: null, affinity: null, monogram: 'G', palette: '#67e8f9', spriteUri: 'assets/sprites25d/boss-gatekeeper.png', runtimeEligible: true },
];
export const SPRITE_BY_ID: Readonly<Record<string, SpriteCatalogueEntry>> = Object.fromEntries(
  SPRITE_CATALOGUE.flatMap((entry) => [[entry.id, entry], ...entry.aliases.map((alias) => [alias, entry])]),
);
export function spriteFor(id: string): SpriteCatalogueEntry | null {
  return SPRITE_BY_ID[String(id || '').toLowerCase()] ?? null;
}
export function spritesByKind(kind: SpriteKind): SpriteCatalogueEntry[] {
  return SPRITE_CATALOGUE.filter((entry) => entry.kind === kind);
}
