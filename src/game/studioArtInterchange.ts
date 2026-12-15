/**
 * Studio art-interchange runtime consumer (Platinum Studio package v1).
 *
 * Mirrors the Fighting sprite consumer and the 3D environment consumer,
 * combined for this game (sprite + water/lava environment kinds).
 * Fail-closed: an entry is usable only when the embedded Studio package
 * entry is approvedFor this game, licence-verified (platinum-owned, or
 * free-verified with attribution), and exactly matches this game's
 * approved slot table (uri + sha256 + sizeBytes + kind). Remote URLs,
 * traversal, masters, placeholder hashes, unknown fields, unapproved
 * or slot-mismatched entries never resolve; any validation/slot error
 * poisons the whole package and every URI falls back to the existing
 * in-repo path unchanged, so scene/UI/input/FPS are unaffected.
 *
 * Actually used, not label-only: worldBuilder's sprite loader resolves
 * every billboard URI through `studioArtUri` before TextureLoader, so
 * the 17 approved slots load via the Studio plan and everything else
 * keeps its existing local path. Honest subset: 17 of the 42 billboard
 * URIs buildBlueprintWorld requests (villager/enemy sprites for all
 * five spokes, windmill/mountain/volcano/ruins, lake/river/lava-pool).
 * Tower sprites are NOT included: nothing loads them yet (they only
 * appear as quest-anchor data), and no Cipher art is included (Cipher
 * is post-first-tower and non-playable). Dark-spoke entries are
 * Darkness-spirit region art; Dark is never a domain (domain: null).
 * Credits/paid balance are untouched: this is presentation art only.
 *
 * The same package ships as a fixture at
 * examples/art-interchange/the-5-sleeves-game-threejs.json so the
 * Studio producer can validate/plan it cross-tree
 * (`art-interchange-pipeline.mjs validate <fixture> --root public`,
 * `plan <fixture> --game the-5-sleeves-game-threejs`). Studio has no
 * Three.js example package yet; adding one there is the remaining
 * producer-side step (this consumer does not edit Studio). Hashes are
 * pinned here and verified against disk in
 * scripts/check-studio-art-interchange.mjs; no per-load fetch/hash on
 * the render path.
 */
export const STUDIO_ART_GAME_ID = 'the-5-sleeves-game-threejs';

export type StudioArtKind = 'sprite' | 'terrain' | 'water' | 'lava' | 'interior';

export interface StudioArtSlot {
  uri: string;
  sha256: string;
  sizeBytes: number;
  kind: StudioArtKind;
}

export const APPROVED_ART_SLOTS: Readonly<Record<string, StudioArtSlot>> =
  Object.freeze({
 "lava-lava-pool": {
  "uri": "assets/sprites25d/lava-pool.png",
  "sha256": "f19fe9eb70f7650e2b0d655c06ca84c21c7837d2b440affa4206a0ad03c887ce",
  "sizeBytes": 6112,
  "kind": "lava"
 },
 "sprite-enemy-dark": {
  "uri": "assets/sprites25d/enemy-dark.png",
  "sha256": "b1ad43add11cbcb84215fc938caaf98164b62d3aee455b1980f322feb69c8e0c",
  "sizeBytes": 37152,
  "kind": "sprite"
 },
 "sprite-enemy-earth": {
  "uri": "assets/sprites25d/enemy-earth.png",
  "sha256": "75506d239dba4f4d193cc424384653248296b2fca2228d0bab6879ea0aa00f30",
  "sizeBytes": 34555,
  "kind": "sprite"
 },
 "sprite-enemy-fire": {
  "uri": "assets/sprites25d/enemy-fire.png",
  "sha256": "8d51e508a0bb8250dd93a197bbb946971a28f405e789f560267cd41f1d4ce492",
  "sizeBytes": 34567,
  "kind": "sprite"
 },
 "sprite-enemy-water": {
  "uri": "assets/sprites25d/enemy-water.png",
  "sha256": "ce0e2f0c75c3771bee34f6f843c099e4e5e25514880e8a7d7fff7454f596f99a",
  "sizeBytes": 33436,
  "kind": "sprite"
 },
 "sprite-enemy-wind": {
  "uri": "assets/sprites25d/enemy-wind.png",
  "sha256": "57f06672002a656561920b77434be508b64244d87e9fc1d2b1b30ae44db69680",
  "sizeBytes": 34434,
  "kind": "sprite"
 },
 "sprite-mountain": {
  "uri": "assets/sprites25d/mountain.png",
  "sha256": "bf70fa983bdcea83130bda076db3a1dc50a4f0bd12da668648a4e07c268e1eca",
  "sizeBytes": 4426,
  "kind": "sprite"
 },
 "sprite-npc-villager-dark": {
  "uri": "assets/sprites25d/npc-villager-dark.png",
  "sha256": "c1e54180519e19ab5ec0d136f8048d3e6cfc77d30ca5013c885bfbf45da09db9",
  "sizeBytes": 26312,
  "kind": "sprite"
 },
 "sprite-npc-villager-earth": {
  "uri": "assets/sprites25d/npc-villager-earth.png",
  "sha256": "e5624d87bc7fb301698099baf220605cf79c3f97ca60e56e1e396eb624efc346",
  "sizeBytes": 23225,
  "kind": "sprite"
 },
 "sprite-npc-villager-fire": {
  "uri": "assets/sprites25d/npc-villager-fire.png",
  "sha256": "5626597f984a782590107f7633a07d0a1ca2062d2fbce87d08ec4c79a49e2995",
  "sizeBytes": 25344,
  "kind": "sprite"
 },
 "sprite-npc-villager-water": {
  "uri": "assets/sprites25d/npc-villager-water.png",
  "sha256": "e72b837d9badc9720e196b610a6a8ee3b93d49836c7d16d236aa0522ca005670",
  "sizeBytes": 23027,
  "kind": "sprite"
 },
 "sprite-npc-villager-wind": {
  "uri": "assets/sprites25d/npc-villager-wind.png",
  "sha256": "5c631884b84efed4f2bfaf08a694ef82d8d406a7c6a611f8e2e21f7e6a9e996b",
  "sizeBytes": 26779,
  "kind": "sprite"
 },
 "sprite-ruins": {
  "uri": "assets/sprites25d/ruins.png",
  "sha256": "ee6da3d7130222d61b6ea52822bc435ecf108de1469227df66cc38dd9543506d",
  "sizeBytes": 1359,
  "kind": "sprite"
 },
 "sprite-volcano": {
  "uri": "assets/sprites25d/volcano.png",
  "sha256": "000175867e07b05e0693f03ecd238f380f3bf447802d8ccc6f0cf97895346c97",
  "sizeBytes": 5637,
  "kind": "sprite"
 },
 "sprite-windmill": {
  "uri": "assets/sprites25d/windmill.png",
  "sha256": "67c8da3462d0385e08c2c3b6039aa6269c452e876dfe5d43e4083fd1db43919f",
  "sizeBytes": 4974,
  "kind": "sprite"
 },
 "water-lake": {
  "uri": "assets/sprites25d/lake.png",
  "sha256": "5ddb40ead5e8892b9b1361017f89881a603bfb354f534af71fb65697cbc389c5",
  "sizeBytes": 5898,
  "kind": "water"
 },
 "water-river": {
  "uri": "assets/sprites25d/river.png",
  "sha256": "bfb2af12941568b0f9bf4c85d83a3d05e66522e30f30172d6f4fb324e934f33f",
  "sizeBytes": 2370,
  "kind": "water"
 }
});

export interface StudioArtEnvironment {
  collision: 'solid' | 'slope' | 'trigger' | 'none';
  tileable?: boolean;
  swimAllowed?: boolean;
  roomType?: string;
  walkable?: boolean;
  roofFade?: boolean;
  opacity?: number;
  hazardDamagePerSecond?: number;
}

export interface StudioArtEntry {
  id: string;
  kind: StudioArtKind;
  file: string;
  sha256: string;
  sizeBytes: number;
  version: string;
  licence: { status: string; attribution?: string; note?: string };
  approvedFor: string[];
  transparent?: boolean;
  robloxAssetId?: string | number | null;
  environment?: StudioArtEnvironment;
}

export interface StudioArtPackage {
  schemaVersion: string;
  package: string;
  createdBy: string;
  notes?: string;
  entries: StudioArtEntry[];
}

export const STUDIO_ART_PACKAGE: StudioArtPackage = {
 "schemaVersion": "1.0.0",
 "package": "platinum-art-interchange",
 "createdBy": "Platinum Studio",
 "notes": "Three.js consumer fixture: honest subset (17 of 42 billboard URIs buildBlueprintWorld requests); the rest keep existing in-repo paths as fallback. Dark entries are Darkness-spirit region art, domain:null; no Cipher art (Cipher is post-first-tower, non-playable). Studio has no threejs example package yet \u2014 producer is generic (--game the-5-sleeves-game-threejs); add examples/art-interchange/the-5-sleeves-game-threejs.json in Studio to close the loop.",
 "entries": [
  {
   "id": "lava-lava-pool",
   "kind": "lava",
   "file": "assets/sprites25d/lava-pool.png",
   "sha256": "f19fe9eb70f7650e2b0d655c06ca84c21c7837d2b440affa4206a0ad03c887ce",
   "sizeBytes": 6112,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null,
   "environment": {
    "collision": "trigger",
    "swimAllowed": false,
    "hazardDamagePerSecond": 12
   }
  },
  {
   "id": "sprite-enemy-dark",
   "kind": "sprite",
   "file": "assets/sprites25d/enemy-dark.png",
   "sha256": "b1ad43add11cbcb84215fc938caaf98164b62d3aee455b1980f322feb69c8e0c",
   "sizeBytes": 37152,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-enemy-earth",
   "kind": "sprite",
   "file": "assets/sprites25d/enemy-earth.png",
   "sha256": "75506d239dba4f4d193cc424384653248296b2fca2228d0bab6879ea0aa00f30",
   "sizeBytes": 34555,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-enemy-fire",
   "kind": "sprite",
   "file": "assets/sprites25d/enemy-fire.png",
   "sha256": "8d51e508a0bb8250dd93a197bbb946971a28f405e789f560267cd41f1d4ce492",
   "sizeBytes": 34567,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-enemy-water",
   "kind": "sprite",
   "file": "assets/sprites25d/enemy-water.png",
   "sha256": "ce0e2f0c75c3771bee34f6f843c099e4e5e25514880e8a7d7fff7454f596f99a",
   "sizeBytes": 33436,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-enemy-wind",
   "kind": "sprite",
   "file": "assets/sprites25d/enemy-wind.png",
   "sha256": "57f06672002a656561920b77434be508b64244d87e9fc1d2b1b30ae44db69680",
   "sizeBytes": 34434,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-mountain",
   "kind": "sprite",
   "file": "assets/sprites25d/mountain.png",
   "sha256": "bf70fa983bdcea83130bda076db3a1dc50a4f0bd12da668648a4e07c268e1eca",
   "sizeBytes": 4426,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-npc-villager-dark",
   "kind": "sprite",
   "file": "assets/sprites25d/npc-villager-dark.png",
   "sha256": "c1e54180519e19ab5ec0d136f8048d3e6cfc77d30ca5013c885bfbf45da09db9",
   "sizeBytes": 26312,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-npc-villager-earth",
   "kind": "sprite",
   "file": "assets/sprites25d/npc-villager-earth.png",
   "sha256": "e5624d87bc7fb301698099baf220605cf79c3f97ca60e56e1e396eb624efc346",
   "sizeBytes": 23225,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-npc-villager-fire",
   "kind": "sprite",
   "file": "assets/sprites25d/npc-villager-fire.png",
   "sha256": "5626597f984a782590107f7633a07d0a1ca2062d2fbce87d08ec4c79a49e2995",
   "sizeBytes": 25344,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-npc-villager-water",
   "kind": "sprite",
   "file": "assets/sprites25d/npc-villager-water.png",
   "sha256": "e72b837d9badc9720e196b610a6a8ee3b93d49836c7d16d236aa0522ca005670",
   "sizeBytes": 23027,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-npc-villager-wind",
   "kind": "sprite",
   "file": "assets/sprites25d/npc-villager-wind.png",
   "sha256": "5c631884b84efed4f2bfaf08a694ef82d8d406a7c6a611f8e2e21f7e6a9e996b",
   "sizeBytes": 26779,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-ruins",
   "kind": "sprite",
   "file": "assets/sprites25d/ruins.png",
   "sha256": "ee6da3d7130222d61b6ea52822bc435ecf108de1469227df66cc38dd9543506d",
   "sizeBytes": 1359,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-volcano",
   "kind": "sprite",
   "file": "assets/sprites25d/volcano.png",
   "sha256": "000175867e07b05e0693f03ecd238f380f3bf447802d8ccc6f0cf97895346c97",
   "sizeBytes": 5637,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "sprite-windmill",
   "kind": "sprite",
   "file": "assets/sprites25d/windmill.png",
   "sha256": "67c8da3462d0385e08c2c3b6039aa6269c452e876dfe5d43e4083fd1db43919f",
   "sizeBytes": 4974,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null
  },
  {
   "id": "water-lake",
   "kind": "water",
   "file": "assets/sprites25d/lake.png",
   "sha256": "5ddb40ead5e8892b9b1361017f89881a603bfb354f534af71fb65697cbc389c5",
   "sizeBytes": 5898,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null,
   "environment": {
    "collision": "trigger",
    "swimAllowed": true,
    "opacity": 0.85,
    "hazardDamagePerSecond": 0
   }
  },
  {
   "id": "water-river",
   "kind": "water",
   "file": "assets/sprites25d/river.png",
   "sha256": "bfb2af12941568b0f9bf4c85d83a3d05e66522e30f30172d6f4fb324e934f33f",
   "sizeBytes": 2370,
   "version": "1.0.0",
   "licence": {
    "status": "platinum-owned",
    "note": "Code-generated transparent PNG already shipped in-repo (public/assets/sprites25d); masters never ship."
   },
   "approvedFor": [
    "the-5-sleeves-game-threejs"
   ],
   "transparent": true,
   "robloxAssetId": null,
   "environment": {
    "collision": "trigger",
    "swimAllowed": true,
    "opacity": 0.85,
    "hazardDamagePerSecond": 0
   }
  }
 ]
};

const KINDS: readonly string[] = ['sprite', 'terrain', 'water', 'lava', 'interior'];
const LICENCES: readonly string[] = ['platinum-owned', 'free-verified', 'unverified'];
const COLLISIONS: readonly string[] = ['solid', 'slope', 'trigger', 'none'];
const ENTRY_KEYS: readonly string[] = [
  'id', 'kind', 'file', 'sha256', 'sizeBytes', 'version', 'licence',
  'approvedFor', 'transparent', 'robloxAssetId', 'environment',
];
const safeRel = (p: unknown): p is string => typeof p === 'string'
  && p.length > 0 && p.length <= 512 && !p.startsWith('/')
  && !/^[a-z][a-z0-9+.-]*:/i.test(p) && !p.includes('\\')
  && !p.split('/').includes('..') && !p.split('/').includes('');

/** Structural validation mirroring the Studio producer (v1). */
export function validateStudioArtPackage(pkg: unknown): string[] {
  const errors: string[] = [];
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return ['package must be an object'];
  }
  const p = pkg as Record<string, unknown>;
  for (const k of Object.keys(p)) {
    if (!['schemaVersion', 'package', 'createdBy', 'notes', 'entries'].includes(k)) {
      errors.push(`unknown field package.${k}`);
    }
  }
  if (p.schemaVersion !== '1.0.0') errors.push('schemaVersion must be "1.0.0"');
  if (p.package !== 'platinum-art-interchange') {
    errors.push('package must be platinum-art-interchange');
  }
  if (p.createdBy !== 'Platinum Studio') errors.push('createdBy must be "Platinum Studio"');
  if (!Array.isArray(p.entries) || !p.entries.length) {
    errors.push('entries[] missing/empty');
    return errors;
  }
  if (p.entries.length > 10000) errors.push('entries[] exceeds 10000');
  const ids = new Set<string>();
  const files = new Set<string>();
  for (const raw of p.entries as unknown[]) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const tag = typeof e.id === 'string' ? e.id : '(unnamed)';
    for (const k of Object.keys(e)) {
      if (!ENTRY_KEYS.includes(k)) errors.push(`unknown field entries[${tag}].${k}`);
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(String(e.id ?? ''))) {
      errors.push(`bad id: ${tag}`);
    }
    if (ids.has(tag)) errors.push(`duplicate id: ${tag}`);
    ids.add(tag);
    if (!KINDS.includes(String(e.kind))) errors.push(`bad kind: ${tag}`);
    if (!safeRel(e.file)) {
      errors.push(`unsafe file path (build-relative only, never a URL): ${tag}`);
    } else {
      if (files.has(e.file)) errors.push(`duplicate file: ${e.file}`);
      files.add(e.file);
      if (/(^|\/)masters?(\/|$)|(^|\/)master[-.]|-master\./i.test(e.file)) {
        errors.push(`master must never ship, use a rendition: ${tag}`);
      }
      if (!/\.(png|jpg|jpeg|webp)$/i.test(e.file)) {
        errors.push(`art file must be png/jpg/webp: ${tag}`);
      }
    }
    if (!/^[a-f0-9]{64}$/.test(String(e.sha256 ?? ''))
      || /^([a-f0-9])\1{63}$/.test(String(e.sha256 ?? ''))) {
      errors.push(`bad/placeholder sha256: ${tag}`);
    }
    if (!Number.isInteger(e.sizeBytes) || !(Number(e.sizeBytes) > 0)) {
      errors.push(`sizeBytes must be > 0: ${tag}`);
    }
    if (!e.version || typeof e.version !== 'string' || e.version.length > 40) {
      errors.push(`bad version: ${tag}`);
    }
    const licence = (e.licence ?? {}) as Record<string, unknown>;
    if (!LICENCES.includes(String(licence.status))) {
      errors.push(`bad licence.status: ${tag}`);
    }
    if (licence.status === 'free-verified' && !licence.attribution) {
      errors.push(`free-verified needs attribution: ${tag}`);
    }
    if (!Array.isArray(e.approvedFor)
      || e.approvedFor.some((g) => !/^[a-z0-9][a-z0-9._-]{2,63}$/.test(String(g ?? '')))
      || new Set(e.approvedFor).size !== e.approvedFor.length) {
      errors.push(`approvedFor must be unique game ids: ${tag}`);
    }
    if (Array.isArray(e.approvedFor) && e.approvedFor.length
      && licence.status === 'unverified') {
      errors.push(`unverified licence cannot be approved for a game: ${tag}`);
    }
    if (e.kind === 'sprite' && e.transparent !== true) {
      errors.push(`sprite must declare transparent:true: ${tag}`);
    }
    if (e.robloxAssetId !== null && e.robloxAssetId !== undefined
      && !/^[1-9]\d*$/.test(String(e.robloxAssetId))) {
      errors.push(`robloxAssetId must be null or positive numeric, never invented: ${tag}`);
    }
    if (e.kind && e.kind !== 'sprite') {
      const env = e.environment as Record<string, unknown> | undefined;
      if (!env || typeof env !== 'object') {
        errors.push(`environment{} missing: ${tag}`);
        continue;
      }
      if (!COLLISIONS.includes(String(env.collision))) {
        errors.push(`environment.collision bad: ${tag}`);
      }
      const dmg = Number(env.hazardDamagePerSecond ?? 0);
      if (!Number.isFinite(dmg) || dmg < 0 || dmg > 10000) {
        errors.push(`bad hazardDamagePerSecond: ${tag}`);
      }
      if (e.kind === 'terrain' && typeof env.tileable !== 'boolean') {
        errors.push(`terrain needs tileable boolean: ${tag}`);
      }
      if (e.kind === 'water' && (typeof env.swimAllowed !== 'boolean'
        || ['solid', 'slope'].includes(String(env.collision)))) {
        errors.push(`water needs swimAllowed + trigger|none collision: ${tag}`);
      }
      if (e.kind === 'lava' && (!(dmg > 0) || env.swimAllowed
        || ['solid', 'slope'].includes(String(env.collision)))) {
        errors.push(`lava needs hazard > 0, never swimAllowed: ${tag}`);
      }
      if (e.kind === 'interior' && (!env.roomType
        || typeof env.walkable !== 'boolean' || typeof env.roofFade !== 'boolean')) {
        errors.push(`interior needs roomType + walkable + roofFade: ${tag}`);
      }
    }
  }
  return errors;
}

export interface StudioArtPlanEntry {
  kind: StudioArtKind;
  uri: string;
  sha256: string;
  sizeBytes: number;
  environment?: StudioArtEnvironment;
}

export interface StudioArtPlan {
  ok: boolean;
  errors: string[];
  usable: Readonly<Record<string, StudioArtPlanEntry>>;
  excluded: readonly { id: string; reason: string }[];
}

/**
 * Consume a Studio package against this game's approved slots.
 * Any validation or slot error poisons the whole package (usable = {}),
 * so callers fall back to existing in-repo art. Entries approved only
 * for other games, or with an unverified licence, are excluded with a
 * reason rather than poisoning the package (producer plan semantics).
 */
export function consumeStudioArtPackage(
  pkg: unknown = STUDIO_ART_PACKAGE,
  slots: Readonly<Record<string, StudioArtSlot>> = APPROVED_ART_SLOTS,
): StudioArtPlan {
  const errors = validateStudioArtPackage(pkg);
  const usable: Record<string, StudioArtPlanEntry> = {};
  const excluded: { id: string; reason: string }[] = [];
  if (!errors.length) {
    for (const e of (pkg as StudioArtPackage).entries) {
      if (!e.approvedFor.includes(STUDIO_ART_GAME_ID)) {
        excluded.push({ id: e.id, reason: 'not-approved-for-this-game' });
        continue;
      }
      if (!['platinum-owned', 'free-verified'].includes(e.licence.status)) {
        excluded.push({ id: e.id, reason: 'licence-not-verified' });
        continue;
      }
      const slot = slots[e.id];
      if (!slot || slot.uri !== e.file || slot.sha256 !== e.sha256
        || slot.sizeBytes !== e.sizeBytes || slot.kind !== e.kind) {
        errors.push(`entry is not an approved runtime slot: ${e.id}`);
        continue;
      }
      usable[e.id] = Object.freeze({
        kind: e.kind, uri: e.file, sha256: e.sha256, sizeBytes: e.sizeBytes,
        ...(e.environment
          ? { environment: Object.freeze({ ...e.environment }) } : {}),
      });
    }
  }
  return Object.freeze({
    ok: errors.length === 0,
    errors,
    usable: errors.length ? {} : Object.freeze(usable),
    excluded: Object.freeze(excluded),
  });
}

export const STUDIO_ART_PLAN: StudioArtPlan = consumeStudioArtPackage();

const usableByUri: ReadonlyMap<string, StudioArtPlanEntry> = new Map(
  Object.values(STUDIO_ART_PLAN.usable).map((entry) => [entry.uri, entry]),
);

/**
 * Resolve a billboard/environment URI through the Studio plan. Approved
 * slots return the plan URI (the hash-pinned local rendition); anything
 * else — unapproved, excluded, or a poisoned package — returns the
 * caller's existing in-repo path unchanged (fallback art).
 */
export function studioArtUri(uri: string, fallback: string = uri): string {
  return usableByUri.get(uri)?.uri ?? fallback;
}

/** Approved plan entry for a slot id, or null (fallback art applies). */
export function studioArtEntry(id: string): StudioArtPlanEntry | null {
  return STUDIO_ART_PLAN.usable[id] ?? null;
}
