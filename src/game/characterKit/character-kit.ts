// @ts-nocheck — portable JS kit, JSDoc-typed, shared across games
// The 5 Sleeves — reusable customizable character kit, schema v1.
// Framework-agnostic, zero dependencies. Written with JSDoc types and no
// TS-only syntax on purpose: this exact file is valid TypeScript AND valid
// ESM JavaScript, so no-build games can copy it as character-kit.mjs
// (the shipped .mjs is a byte-identical copy) and TS games import it as-is.
// Three.js is never imported here; applyToThreeObject() takes THREE as an
// optional peer argument (type-light, duck-typed).
//
// Canon guardrails baked in (platinum, 2026-12-17):
//  - Sleeve is on the LEFT arm. Locked. Right-side configs fail validation.
//  - Player/operative domains: Wind / Water / Earth / Fire.
//    Spirit is hero/NPC-only; Dark exists ONLY as the Kael variant flag
//    (non-canon / Dark Signal), never selectable in canon customizers.
//  - No Mage / magician body, label, wand or staff. KayKit "Mage" is
//    deliberately excluded from the manifest and the body enum.
//  - Body variants are rethemed: Knight=guardian, Rogue=operative,
//    Rogue_Hooded=scout, Barbarian=guardian (heavy). Fantasy labels are
//    asset filenames only, never player-facing text.

/**
 * @typedef {"knight"|"rogue"|"rogue-hooded"|"barbarian"} BodyVariant
 * @typedef {"wind"|"water"|"earth"|"fire"|"spirit"|"dark"} Domain
 * @typedef {Object} SleevesCharacterConfig
 * @property {1} schemaVersion
 * @property {string} id            Stable slug, e.g. "ajaye", "operative-wind"
 * @property {string} name          Display name
 * @property {boolean} selectable   Offered in a canon player customizer?
 * @property {boolean} nonCanon     True only for Kael/Dark variant material
 * @property {BodyVariant} body
 * @property {{height:number,build:number,headScale:number}} proportions  Multipliers, 0.8–1.25
 * @property {{skin:string,hair:string,eyes:string}} colours  #rrggbb
 * @property {string} hairStyle     Slot id: "none"|"short"|"long"|"bun"|"mohawk"|"hooded"|"helmet"
 * @property {{top:string,bottom:string,boots:string,gloves:string,hood:string,cape:string,
 *             showHood:boolean,showCape:boolean,showGloves:boolean}} clothing
 * @property {Domain} domain
 * @property {{side:"left",colour:string,altColour:(string|null),glow:number,
 *             moduleElement:(Domain|"cipher")}} sleeve
 * @property {{weapon:string,shield:string,backpack:string,hat:string}} accessories  Slot ids, "none" = empty
 * @property {string} facePreset    "neutral"|"determined"|"cheerful"|"stern"|"scarred"|"masked"
 * @property {string} voiceBarkSet  Bark-set id the audio layer resolves, e.g. "ajaye"
 * @property {Object<string,string>} animations  action -> preferred clip name
 */

export const SCHEMA_VERSION = 1;

export const BODY_VARIANTS = Object.freeze({
  knight:        { asset: "Knight",       role: "guardian",  label: "Guardian" },
  rogue:         { asset: "Rogue",        role: "operative", label: "Operative" },
  "rogue-hooded":{ asset: "Rogue_Hooded", role: "scout",     label: "Scout" },
  barbarian:     { asset: "Barbarian",    role: "guardian",  label: "Guardian (heavy)" },
});

export const DOMAINS = Object.freeze({
  wind:   { label: "Wind",   colour: "#3fae5a", operative: true },
  water:  { label: "Water",  colour: "#2f7fd0", operative: true },
  earth:  { label: "Earth",  colour: "#c08a3e", operative: true },
  fire:   { label: "Fire",   colour: "#d04a2f", operative: true },
  spirit: { label: "Spirit", colour: "#e8e4ff", operative: false },
  dark:   { label: "Dark",   colour: "#17121f", operative: false },
});
export const OPERATIVE_DOMAINS = Object.freeze(["wind", "water", "earth", "fire"]);

export const HAIR_STYLES = Object.freeze(["none", "short", "long", "curly", "bun", "mohawk", "hooded", "helmet"]);
export const FACE_PRESETS = Object.freeze(["neutral", "determined", "cheerful", "stern", "scarred", "masked"]);
export const WEAPONS = Object.freeze(["none", "sword-1h", "sword-2h", "axe-1h", "axe-2h", "dagger", "crossbow-1h", "crossbow-2h"]);
export const SHIELDS = Object.freeze(["none", "shield-badge", "shield-round", "shield-square", "shield-spikes"]);
export const BACKPACKS = Object.freeze(["none", "quiver", "pack-small", "pack-large", "lantern"]);
export const HATS = Object.freeze(["none", "hood", "helmet", "cap", "circlet"]);
export const ACTIONS = Object.freeze(["idle", "walk", "run", "sprint", "jump", "crouch", "attack", "hit", "death", "emote"]);

// Preferred KayKit clip per action (verified against the shipped GLBs:
// 76 clips each, same names on all four bodies). There is NO crouch clip in
// the pack — crouch maps to a low idle and games should blend/scale hips
// until a real crouch is authored in Blender (see README pipeline hooks).
export const DEFAULT_ANIMATIONS = Object.freeze({
  idle: "Idle", walk: "Walking_A", run: "Running_A", sprint: "Running_B",
  jump: "Jump_Full_Short", crouch: "Sit_Floor_Idle",
  attack: "1H_Melee_Attack_Slice_Horizontal", hit: "Hit_A",
  death: "Death_A", emote: "Cheer",
});
// Fallback chains when a body/pack lacks the preferred clip.
export const ANIMATION_FALLBACKS = Object.freeze({
  idle: ["Idle", "Unarmed_Idle", "2H_Melee_Idle"],
  walk: ["Walking_A", "Walking_B", "Walking_C"],
  run: ["Running_A", "Running_B"],
  sprint: ["Running_B", "Running_A"],
  jump: ["Jump_Full_Short", "Jump_Full_Long", "Jump_Start", "Jump_Idle"],
  crouch: ["Sit_Floor_Idle", "Sit_Chair_Idle", "Idle"],
  attack: ["1H_Melee_Attack_Slice_Horizontal", "1H_Melee_Attack_Chop",
           "Unarmed_Melee_Attack_Punch_A", "2H_Melee_Attack_Slice"],
  hit: ["Hit_A", "Hit_B", "Block_Hit"],
  death: ["Death_A", "Death_B"],
  emote: ["Cheer", "Interact", "Use_Item"],
});
/** Pick the first clip from the fallback chain that exists. Null = pose/static fallback. */
export function resolveAnimation(clipNames, action, preferred) {
  const have = new Set(clipNames || []);
  const chain = [preferred, ...(ANIMATION_FALLBACKS[action] || [])].filter(Boolean);
  for (const name of chain) if (have.has(name)) return name;
  return null;
}

// ---------------------------------------------------------------- manifest
// KayKit Adventurers Character Pack 1.0 (CC0), pinned commit, filenames
// verified against the jsDelivr flat listing + local GLB inspection
// 2026-12-17. NOTE: this repo snapshot contains NO Mage.glb — excluded by
// design anyway (no magicians in Sleeves). Character GLBs are ~3.6 MB each
// with 76 embedded clips; accessory .gltf files reference a sibling .bin,
// so load them by URL (relative resolution) or vendor both files together.
export const KAYKIT_COMMIT = "672074b73ba276876a19e8816ecdc5241817ab47";
const KAYKIT_BASE =
  "https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0@" +
  KAYKIT_COMMIT + "/addons/kaykit_character_pack_adventures";
export const KAYKIT_MANIFEST = Object.freeze({
  pack: "KayKit Adventurers Character Pack 1.0",
  author: "Kay Lousberg",
  licence: "CC0-1.0",
  commit: KAYKIT_COMMIT,
  baseUrl: KAYKIT_BASE,
  bodies: Object.freeze({
    knight:         KAYKIT_BASE + "/Characters/gltf/Knight.glb",
    rogue:          KAYKIT_BASE + "/Characters/gltf/Rogue.glb",
    "rogue-hooded": KAYKIT_BASE + "/Characters/gltf/Rogue_Hooded.glb",
    barbarian:      KAYKIT_BASE + "/Characters/gltf/Barbarian.glb",
  }),
  textures: Object.freeze({
    knight: KAYKIT_BASE + "/Characters/gltf/knight_texture.png",
    rogue: KAYKIT_BASE + "/Characters/gltf/rogue_texture.png",
    "rogue-hooded": KAYKIT_BASE + "/Characters/gltf/rogue_texture.png",
    barbarian: KAYKIT_BASE + "/Characters/gltf/barbarian_texture.png",
  }),
  accessories: Object.freeze({
    "sword-1h": "sword_1handed", "sword-2h": "sword_2handed",
    "axe-1h": "axe_1handed", "axe-2h": "axe_2handed",
    dagger: "dagger", "crossbow-1h": "crossbow_1handed", "crossbow-2h": "crossbow_2handed",
    "shield-badge": "shield_badge", "shield-round": "shield_round",
    "shield-square": "shield_square", "shield-spikes": "shield_spikes",
    quiver: "quiver",
  }),
  licenceUrl: KAYKIT_BASE + "/LICENSE.txt",
});
/** CDN URL for an accessory slot id, or null for "none"/unknown/procedural slots. */
export function accessoryUrl(slotId) {
  const file = KAYKIT_MANIFEST.accessories[slotId];
  return file ? KAYKIT_BASE + "/Assets/gltf/" + file + ".gltf" : null;
}
/**
 * Fallback rules every game must implement (in order):
 *  1. Body GLB fails -> retry "rogue" body -> procedural capsule + Sleeve band
 *     (never block gameplay on a character download).
 *  2. Accessory fails -> hide that slot, keep playing.
 *  3. Clip missing -> resolveAnimation() chain -> static pose.
 *  4. Offline/file:// -> same capsule fallback + palette colours still apply.
 * Vendoring the GLBs into a repo is allowed (CC0) but ~3.6 MB/body; prefer
 * CDN + cache, or one vendored body per game. Never commit a re-export
 * without recording its source commit in THIRD_PARTY_NOTICES.
 */
export const FALLBACK_BODY = "rogue";
export const THIRD_PARTY_CREDIT =
  "Character models: KayKit Adventurers Character Pack 1.0 by Kay Lousberg " +
  "(www.kaylousberg.com), CC0 1.0 — credit appreciated, not required. " +
  "Pinned source commit " + KAYKIT_COMMIT + ".";


// ------------------------------------------------- realistic design lock
// LOCKED by platinum 2026-12-17: realistic MakeHuman/MPFB2 design is the
// canonical character design across all 3D Sleeves games. KayKit bodies
// below are animated PLACEHOLDER/fallback bodies only, never the cast.
// Full lock: REALISTIC-DESIGN-LOCK.md + realistic-design-lock.json here.
export const REALISTIC_DESIGN_LOCK = Object.freeze({
  status: "locked", lockedOn: "2026-12-17",
  base: "MakeHuman via MPFB2 (Blender build-time only, GPL tool, no code copied)",
  assets: "MakeHuman system assets CC0 pack", assetsLicence: "CC0-1.0",
  rig: "game_engine", sleeve: "glowing bands, LEFT forearm, never mirrored",
  kaykitRole: "environment props + temporary animated placeholder bodies only",
  cast: Object.freeze({
    ajaye: Object.freeze({ heightM: 1.61, phenotype: Object.freeze({ gender: 0.92, age: 0.44, muscle: 0.42, weight: 0.40, height: 0.42 }), hair: "curly brown mop", outfit: "charcoal jacket/hoodie, dark jeans, white trainers", sleeveColour: "#2f7fd0" }),
    korb: Object.freeze({ heightM: 1.79, domain: "wind", phenotype: Object.freeze({ gender: 0.97, age: 0.50, muscle: 0.72, weight: 0.62, height: 0.55 }), hair: "short dark", outfit: "Wind-green jacket, dark trousers, trainers", sleeveColour: "#3fae5a" }),
    ella: Object.freeze({ heightM: 1.59, domain: "water", phenotype: Object.freeze({ gender: 0.06, age: 0.48, height: 0.48 }), hair: "long dark", outfit: "water-blue top, jeans, blue trainers", sleeveColour: "#2f7fd0", note: "proposed Water/Tide design, no approved artwork yet" }),
  }),
});

// ----------------------------------------------------------------- presets
// Starting palettes, NOT locked canon art: verify skin/hair/clothing against
// platinum's approved masters before presenting any preset as final.
// Settled points used here: Ajaye's Sleeve starts blue and shifts to Cipher
// white/purple (altColour + moduleElement "cipher"); domain colours Wind
// green / Water blue / Earth amber / Fire red; Sensei robe colour and the
// Spirit colour are flagged unresolved in memory, so Sensei ships white-robe
// with a note in README. Kael is Dark, non-canon, never selectable.
function preset(p) {
  return Object.freeze(deepMerge(defaultConfig(), p));
}
export function defaultConfig() {
  return {
    schemaVersion: 1, id: "operative", name: "Operative",
    selectable: true, nonCanon: false, body: "rogue",
    proportions: { height: 1, build: 1, headScale: 1 },
    colours: { skin: "#c98d64", hair: "#2b2118", eyes: "#3a2a1a" },
    hairStyle: "short",
    clothing: { top: "#44506b", bottom: "#2e3444", boots: "#4a3524", gloves: "#333333",
                hood: "#39445c", cape: "#2c3550", showHood: false, showCape: false, showGloves: true },
    domain: "wind",
    sleeve: { side: "left", colour: DOMAINS.wind.colour, altColour: null, glow: 0.7, moduleElement: "wind" },
    accessories: { weapon: "none", shield: "none", backpack: "none", hat: "none" },
    facePreset: "determined", voiceBarkSet: "operative-generic",
    animations: { ...DEFAULT_ANIMATIONS },
  };
}
function deepMerge(base, over) {
  if (!over || typeof over !== "object") return base;
  for (const k of Object.keys(over)) {
    if (over[k] === undefined) continue;
    if (over[k] && typeof over[k] === "object" && !Array.isArray(over[k]) &&
        base[k] && typeof base[k] === "object") deepMerge(base[k], over[k]);
    else base[k] = over[k];
  }
  return base;
}
const hero = (p) => preset({ selectable: false, ...p });

export const PRESETS = Object.freeze({
  ajaye: hero({ id: "ajaye", name: "Ajaye", body: "rogue", domain: "spirit",
    proportions: { height: 0.95, build: 0.88, headScale: 1 },
    colours: { skin: "#8a5a3b", hair: "#3a2415", eyes: "#2a4a7a" }, hairStyle: "curly",
    clothing: { top: "#2b2f36", bottom: "#232a36", boots: "#f2f2f2", hood: "#2b2f36", showCape: false, showGloves: false },
    // Blue Sleeve -> Cipher white/purple when Cipher is active.
    sleeve: { colour: "#2f7fd0", altColour: "#b9a7ff", glow: 1, moduleElement: "cipher" },
    accessories: { weapon: "sword-1h", backpack: "lantern" },
    facePreset: "determined", voiceBarkSet: "ajaye" }),
  korb: hero({ id: "korb", name: "Korb", body: "barbarian", domain: "wind",
    proportions: { height: 1.05, build: 1.15, headScale: 0.98 },
    colours: { skin: "#a06a42", hair: "#1c1410", eyes: "#241708" }, hairStyle: "short",
    clothing: { top: "#2f6b45", bottom: "#2a2e33", boots: "#e8e8e8", showCape: false, showGloves: false },
    sleeve: { colour: "#3fae5a", glow: 0.85, moduleElement: "wind" },
    accessories: { weapon: "axe-1h", shield: "shield-round" },
    facePreset: "stern", voiceBarkSet: "korb" }),
  ella: hero({ id: "ella", name: "Ella", body: "rogue", domain: "water",
    proportions: { height: 0.94, build: 0.92, headScale: 1 },
    colours: { skin: "#e0b08c", hair: "#1c1410", eyes: "#2e4a6b" }, hairStyle: "long",
    clothing: { top: "#2f6fb0", bottom: "#2e4a6b", boots: "#3a7bd0", showHood: false, showCape: false, showGloves: false },
    sleeve: { colour: "#2f7fd0", glow: 0.85, moduleElement: "water" },
    accessories: { weapon: "dagger", backpack: "quiver" },
    facePreset: "cheerful", voiceBarkSet: "ella" }),
  oscar: hero({ id: "oscar", name: "Oscar", body: "knight", domain: "fire",
    proportions: { height: 1.03, build: 1.06, headScale: 1 },
    colours: { skin: "#d9a878", hair: "#3a2415", eyes: "#4a2c14" }, hairStyle: "short",
    clothing: { top: "#8f3524", bottom: "#3c3230", boots: "#33241c", cape: "#d04a2f", showCape: true },
    sleeve: { colour: "#d04a2f", glow: 0.85, moduleElement: "fire" },
    accessories: { weapon: "sword-1h", shield: "shield-badge" },
    facePreset: "determined", voiceBarkSet: "oscar" }),
  reegan: hero({ id: "reegan", name: "Reegan", body: "rogue-hooded", domain: "water",
    proportions: { height: 1, build: 0.95, headScale: 1 },
    colours: { skin: "#b57a52", hair: "#101418", eyes: "#1e3a5a" }, hairStyle: "hooded",
    clothing: { top: "#24507e", bottom: "#26303e", boots: "#2c2622", hood: "#1d4268", showHood: true },
    sleeve: { colour: "#2f7fd0", glow: 0.85, moduleElement: "water" },
    accessories: { weapon: "crossbow-1h", backpack: "quiver" },
    facePreset: "neutral", voiceBarkSet: "reegan" }),
  sensei: hero({ id: "sensei", name: "Sensei", body: "knight", domain: "spirit",
    proportions: { height: 1.02, build: 0.98, headScale: 1 },
    colours: { skin: "#c99a72", hair: "#d8d4cc", eyes: "#3a3a3a" }, hairStyle: "bun",
    // White-robe chosen; brown-gear alternative flagged unresolved — README.
    clothing: { top: "#f0ece2", bottom: "#ddd6c6", boots: "#6b5a44", cape: "#e8e4ff", showCape: true },
    sleeve: { colour: "#e8e4ff", altColour: "#b9a7ff", glow: 0.6, moduleElement: "spirit" },
    accessories: { weapon: "none" },
    facePreset: "stern", voiceBarkSet: "sensei" }),
  lex: hero({ id: "lex", name: "Lex", body: "rogue", domain: "wind",
    proportions: { height: 1.01, build: 0.94, headScale: 1.01 },
    colours: { skin: "#e8c39c", hair: "#c8a24a", eyes: "#3a5a7a" }, hairStyle: "short",
    clothing: { top: "#3a5a4a", bottom: "#2e3a34", boots: "#3a2e22" },
    sleeve: { colour: "#3fae5a", glow: 0.75, moduleElement: "wind" },
    accessories: { weapon: "dagger", backpack: "pack-small" },
    facePreset: "cheerful", voiceBarkSet: "lex" }),
  // Kael: Dark variant ONLY. nonCanon, never selectable in canon games;
  // Dark Signal / multiverse shards may surface him as an antagonist.
  kael: hero({ id: "kael", name: "Kael", body: "rogue-hooded", domain: "dark", nonCanon: true,
    proportions: { height: 1.05, build: 1, headScale: 0.98 },
    colours: { skin: "#9a7a68", hair: "#0c0a10", eyes: "#7a1e2e" }, hairStyle: "hooded",
    clothing: { top: "#17121f", bottom: "#120e18", boots: "#0e0b12", hood: "#1e1628", cape: "#241a33",
                showHood: true, showCape: true },
    sleeve: { colour: "#3a1e5a", altColour: "#7a1e2e", glow: 1, moduleElement: "dark" },
    accessories: { weapon: "sword-1h" },
    facePreset: "masked", voiceBarkSet: "kael" }),
  "operative-wind":  preset({ id: "operative-wind",  name: "Wind Operative",  domain: "wind",
    sleeve: { colour: DOMAINS.wind.colour, moduleElement: "wind" },
    clothing: { top: "#2f6b45", hood: "#27573a" } }),
  "operative-water": preset({ id: "operative-water", name: "Water Operative", domain: "water",
    sleeve: { colour: DOMAINS.water.colour, moduleElement: "water" },
    clothing: { top: "#24507e", hood: "#1d4268" } }),
  "operative-earth": preset({ id: "operative-earth", name: "Earth Operative", domain: "earth",
    sleeve: { colour: DOMAINS.earth.colour, moduleElement: "earth" },
    clothing: { top: "#7a5a30", hood: "#644a28" } }),
  "operative-fire":  preset({ id: "operative-fire",  name: "Fire Operative",  domain: "fire",
    sleeve: { colour: DOMAINS.fire.colour, moduleElement: "fire" },
    clothing: { top: "#8f3524", hood: "#74301f" } }),
});
/** Fresh mutable copy of a preset (presets themselves are frozen). */
export function getPreset(id) {
  const p = PRESETS[id];
  return p ? JSON.parse(JSON.stringify(p)) : null;
}
export const SELECTABLE_PRESET_IDS = Object.freeze(
  Object.values(PRESETS).filter((p) => p.selectable).map((p) => p.id));

// -------------------------------------------------------------- validation
const HEX = /^#[0-9a-fA-F]{6}$/;
const BANNED_LABEL = /\b(mage|magician|wizard|witch|warlock|vampire|werewolf)\b/i;
/**
 * Validate a config. Returns { ok, errors, warnings } — never throws.
 * Errors = must fix (canon/schema). Warnings = allowed but check intent.
 */
export function validateConfig(c) {
  const errors = [], warnings = [];
  if (!c || typeof c !== "object") return { ok: false, errors: ["config is not an object"], warnings };
  if (c.schemaVersion !== SCHEMA_VERSION) errors.push("schemaVersion must be " + SCHEMA_VERSION);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(c.id || "")) errors.push("id must be a lowercase slug");
  if (!c.name || typeof c.name !== "string") errors.push("name is required");
  if (BANNED_LABEL.test(c.name || "") || BANNED_LABEL.test(c.id || ""))
    errors.push("banned label in id/name (no mage/magician/etc. in Sleeves)");
  if (!BODY_VARIANTS[c.body]) errors.push("body must be one of " + Object.keys(BODY_VARIANTS).join("/"));
  if (!DOMAINS[c.domain]) errors.push("domain must be one of " + Object.keys(DOMAINS).join("/"));
  if (c.domain === "dark" && !(c.nonCanon === true && c.id === "kael"))
    errors.push("Dark domain is Kael-variant only (id 'kael', nonCanon true)");
  if (c.domain === "dark" && c.selectable) errors.push("Dark/Kael must never be selectable");
  if (c.domain === "spirit" && c.selectable)
    warnings.push("Spirit is hero/NPC-only; selectable Spirit needs platinum sign-off");
  if (c.selectable && !OPERATIVE_DOMAINS.includes(c.domain))
    errors.push("selectable operatives use Wind/Water/Earth/Fire only");
  const p = c.proportions || {};
  for (const k of ["height", "build", "headScale"])
    if (!(p[k] >= 0.8 && p[k] <= 1.25)) errors.push("proportions." + k + " must be 0.8–1.25");
  const colourFields = [
    ["colours.skin", c.colours?.skin], ["colours.hair", c.colours?.hair], ["colours.eyes", c.colours?.eyes],
    ["clothing.top", c.clothing?.top], ["clothing.bottom", c.clothing?.bottom],
    ["clothing.boots", c.clothing?.boots], ["clothing.gloves", c.clothing?.gloves],
    ["clothing.hood", c.clothing?.hood], ["clothing.cape", c.clothing?.cape],
    ["sleeve.colour", c.sleeve?.colour],
  ];
  for (const [field, v] of colourFields) if (!HEX.test(v || "")) errors.push(field + " must be #rrggbb");
  if (c.sleeve?.altColour != null && !HEX.test(c.sleeve.altColour))
    errors.push("sleeve.altColour must be #rrggbb or null");
  if (!c.sleeve || c.sleeve.side !== "left")
    errors.push("sleeve.side is locked to 'left' (canon)");
  if (!(c.sleeve?.glow >= 0 && c.sleeve?.glow <= 1)) errors.push("sleeve.glow must be 0–1");
  if (![...Object.keys(DOMAINS), "cipher"].includes(c.sleeve?.moduleElement))
    errors.push("sleeve.moduleElement must be a domain or 'cipher'");
  if (c.sleeve?.moduleElement === "dark" && c.id !== "kael")
    errors.push("Dark Sleeve module is Kael-variant only");
  if (!HAIR_STYLES.includes(c.hairStyle)) errors.push("hairStyle not in slot list");
  if (!FACE_PRESETS.includes(c.facePreset)) errors.push("facePreset not in slot list");
  const a = c.accessories || {};
  if (!WEAPONS.includes(a.weapon)) errors.push("accessories.weapon not in slot list (no wand/staff)");
  if (!SHIELDS.includes(a.shield)) errors.push("accessories.shield not in slot list");
  if (!BACKPACKS.includes(a.backpack)) errors.push("accessories.backpack not in slot list");
  if (!HATS.includes(a.hat)) errors.push("accessories.hat not in slot list");
  if (!c.voiceBarkSet) warnings.push("voiceBarkSet empty — audio layer will use generic barks");
  for (const action of ACTIONS)
    if (!c.animations?.[action]) warnings.push("animations." + action + " missing — fallback chain applies");
  return { ok: errors.length === 0, errors, warnings };
}

/** Fill defaults + clamp, returning a clean v1 config. Throws only on non-object input. */
export function normalizeConfig(input) {
  if (!input || typeof input !== "object") throw new TypeError("config must be an object");
  const c = deepMerge(defaultConfig(), JSON.parse(JSON.stringify(input)));
  c.schemaVersion = SCHEMA_VERSION;
  c.sleeve.side = "left"; // canon lock, silently repaired
  for (const k of ["height", "build", "headScale"])
    c.proportions[k] = Math.min(1.25, Math.max(0.8, Number(c.proportions[k]) || 1));
  c.sleeve.glow = Math.min(1, Math.max(0, Number(c.sleeve.glow) || 0));
  return c;
}

/**
 * Migrate older shapes to v1. Supported: v0 flat
 * { name, color/colour, element, body } (early prototypes) and v1 passthrough.
 * Unknown future versions throw — never silently downgrade a newer save.
 */
export function migrateConfig(raw) {
  if (!raw || typeof raw !== "object") throw new TypeError("cannot migrate non-object");
  if (raw.schemaVersion === SCHEMA_VERSION) return normalizeConfig(raw);
  if (raw.schemaVersion > SCHEMA_VERSION)
    throw new Error("config schemaVersion " + raw.schemaVersion + " is newer than kit v" + SCHEMA_VERSION);
  // v0 / unversioned flat shape
  const domain = String(raw.element || raw.domain || "wind").toLowerCase();
  const bodyMap = { knight: "knight", rogue: "rogue", rogue_hooded: "rogue-hooded",
                    "rogue-hooded": "rogue-hooded", barbarian: "barbarian" };
  const name = raw.name || "Operative";
  return normalizeConfig({
    id: slugify(raw.id || name), name,
    body: bodyMap[String(raw.body || "rogue").toLowerCase()] || "rogue",
    domain: OPERATIVE_DOMAINS.includes(domain) ? domain : "wind",
    sleeve: { colour: raw.color || raw.colour || DOMAINS[domain]?.colour || DOMAINS.wind.colour,
              moduleElement: OPERATIVE_DOMAINS.includes(domain) ? domain : "wind" },
    clothing: { top: raw.topColor || raw.topColour || undefined },
  });
}
export function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "operative";
}

// ------------------------------------------------------- serialize / slots
export function serializeConfig(c) {
  const v = validateConfig(c);
  if (!v.ok) throw new Error("cannot serialize invalid config: " + v.errors.join("; "));
  return JSON.stringify(c);
}
/** Parse + migrate + validate. Throws with joined errors on invalid data. */
export function deserializeConfig(json) {
  const raw = typeof json === "string" ? JSON.parse(json) : json;
  const c = migrateConfig(raw);
  const v = validateConfig(c);
  if (!v.ok) throw new Error("invalid character config: " + v.errors.join("; "));
  return c;
}
const SLOT_PREFIX = "sleeves-character-kit:v1:slot:";
function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== "undefined" ? localStorage : null; }
  catch { return null; } // file:// / privacy mode / SSR — all guarded
}
/** Save to a named slot. Returns true/false, never throws (quota/private mode). */
export function saveSlot(slot, config, storage) {
  const store = safeStorage(storage);
  if (!store) return false;
  try { store.setItem(SLOT_PREFIX + slot, serializeConfig(normalizeConfig(config))); return true; }
  catch { return false; }
}
/** Load a slot -> config or null (missing/corrupt/unavailable). Never throws. */
export function loadSlot(slot, storage) {
  const store = safeStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(SLOT_PREFIX + slot);
    return raw ? deserializeConfig(raw) : null;
  } catch { return null; }
}
export function clearSlot(slot, storage) {
  const store = safeStorage(storage);
  if (!store) return false;
  try { store.removeItem(SLOT_PREFIX + slot); return true; } catch { return false; }
}
export function listSlots(storage) {
  const store = safeStorage(storage);
  if (!store || typeof store.length !== "number" || !store.key) return [];
  const out = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith(SLOT_PREFIX)) out.push(k.slice(SLOT_PREFIX.length));
    }
  } catch { return []; }
  return out.sort();
}

// ------------------------------------------------------------ random / NPC
// Deterministic seeded RNG (mulberry32 over a string hash) so crowds,
// daily NPCs and tests reproduce exactly from a seed on every platform.
export function hashSeed(seed) {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRng(seed) {
  let a = hashSeed(seed);
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SKIN_TONES = ["#f0c8a0", "#e0b08c", "#c98d64", "#a06a42", "#7a4a2e", "#5a3620"];
const HAIR_COLOURS = ["#14100c", "#2b2118", "#5a3a22", "#7a3b1e", "#c8a24a", "#d8d4cc", "#8a8a8a"];
const CLOTH = ["#44506b", "#5a4632", "#3a5a4a", "#6b3a3a", "#4a4a55", "#71563a", "#33475e", "#5e5340"];
/**
 * Random operative/NPC from a seed. Same seed -> identical config, always.
 * Options: { domain, id, name, selectable } — domain defaults to a seeded
 * operative domain; Spirit/Dark are never randomly assigned.
 */
export function randomize(seed, options = {}) {
  const rng = seededRng(seed);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const domain = OPERATIVE_DOMAINS.includes(options.domain) ? options.domain : pick(OPERATIVE_DOMAINS);
  const body = pick(Object.keys(BODY_VARIANTS));
  const top = pick(CLOTH);
  return normalizeConfig({
    id: options.id || "npc-" + hashSeed(seed).toString(36),
    name: options.name || "Operative",
    selectable: options.selectable === true,
    body, domain,
    proportions: { height: 0.92 + rng() * 0.16, build: 0.9 + rng() * 0.25, headScale: 0.95 + rng() * 0.1 },
    colours: { skin: pick(SKIN_TONES), hair: pick(HAIR_COLOURS), eyes: pick(["#2a1c10", "#3a2a1a", "#2e5a34", "#1e3a5a"]) },
    hairStyle: body === "rogue-hooded" ? "hooded" : pick(HAIR_STYLES.filter((h) => h !== "hooded")),
    clothing: { top, bottom: pick(CLOTH), boots: "#4a3524", gloves: "#333333",
                hood: top, cape: DOMAINS[domain].colour,
                showHood: body === "rogue-hooded", showCape: rng() < 0.3, showGloves: rng() < 0.7 },
    sleeve: { colour: DOMAINS[domain].colour, glow: 0.4 + rng() * 0.5, moduleElement: domain },
    accessories: { weapon: pick(["none", "none", "sword-1h", "dagger", "axe-1h", "crossbow-1h"]),
                   shield: pick(["none", "none", "shield-round", "shield-square"]),
                   backpack: pick(["none", "none", "pack-small", "quiver", "lantern"]),
                   hat: body === "rogue-hooded" ? "hood" : pick(["none", "none", "cap"]) },
    facePreset: pick(FACE_PRESETS.filter((f) => f !== "masked")),
    voiceBarkSet: "npc-" + domain,
  });
}
/** Seeded crowd: generateCrowd("wind-settlement", 40, { domain:"wind" }). */
export function generateCrowd(seed, count, options = {}) {
  const out = [];
  for (let i = 0; i < count; i++)
    out.push(randomize(String(seed) + ":" + i, { ...options, id: "npc-" + slugify(seed) + "-" + i }));
  return out;
}

// ------------------------------------------------------------ export views
/** 2D sprite palette: flat hex map + CSS variables for the 2D game / UI. */
export function exportSpritePalette(c) {
  const cfg = normalizeConfig(c);
  const palette = {
    skin: cfg.colours.skin, hair: cfg.colours.hair, eyes: cfg.colours.eyes,
    top: cfg.clothing.top, bottom: cfg.clothing.bottom, boots: cfg.clothing.boots,
    gloves: cfg.clothing.gloves, hood: cfg.clothing.hood, cape: cfg.clothing.cape,
    sleeve: cfg.sleeve.colour, sleeveAlt: cfg.sleeve.altColour,
    domain: DOMAINS[cfg.domain].colour,
  };
  const cssVariables = {};
  for (const [k, v] of Object.entries(palette))
    if (v) cssVariables["--sleeves-" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())] = v;
  return { id: cfg.id, body: cfg.body, domain: cfg.domain, sleeveSide: "left", palette, cssVariables };
}
/**
 * Descriptor for engines that cannot import this file (Roblox Luau, Unity C#).
 * Applied=false is deliberate: it is a data contract to implement against,
 * NOT proof anything was applied in that engine. Flip only in that engine's
 * own code after its character actually renders from the descriptor.
 */
export function exportEngineDescriptor(c, engine) {
  const cfg = normalizeConfig(c);
  return {
    descriptorVersion: 1, engine: engine || "unknown", Applied: false,
    id: cfg.id, name: cfg.name, body: cfg.body, bodyAsset: BODY_VARIANTS[cfg.body].asset,
    role: BODY_VARIANTS[cfg.body].role, domain: cfg.domain, nonCanon: cfg.nonCanon,
    proportions: cfg.proportions, colours: cfg.colours, hairStyle: cfg.hairStyle,
    clothing: cfg.clothing,
    sleeve: { side: "left", colour: cfg.sleeve.colour, altColour: cfg.sleeve.altColour,
              glow: cfg.sleeve.glow, moduleElement: cfg.sleeve.moduleElement },
    accessories: cfg.accessories, facePreset: cfg.facePreset,
    voiceBarkSet: cfg.voiceBarkSet, animations: cfg.animations,
    assetUrl: KAYKIT_MANIFEST.bodies[cfg.body], licence: "CC0-1.0",
  };
}

// ------------------------------------------------------------- three.js peer
/**
 * Apply a config to a loaded KayKit GLB root. Duck-typed: pass your THREE
 * module as the third argument to get the procedural Sleeve band; without it
 * only scale + node toggles apply. Honest limit: KayKit bodies use ONE
 * texture/material, so per-layer clothing colours cannot tint separately
 * until the Blender pipeline splits materials (README). What applies today:
 * proportions, cape/hood/helmet/weapon/shield node visibility by name, and
 * an emissive left-forearm Sleeve band. Returns a small report.
 */
export function applyToThreeObject(root, config, THREE) {
  const cfg = normalizeConfig(config);
  const report = { scaled: false, toggled: [], sleeveBand: false, tintNote: "single-texture body: layer tints pending Blender material split" };
  if (!root) return report;
  root.scale?.set?.(cfg.proportions.build, cfg.proportions.height, cfg.proportions.build);
  report.scaled = true;
  const want = [
    [/cape/i, cfg.clothing.showCape],
    [/hood/i, cfg.clothing.showHood || cfg.accessories.hat === "hood"],
    [/helmet|_hat/i, cfg.accessories.hat === "helmet"],
    [/sword|axe|dagger|crossbow/i, cfg.accessories.weapon !== "none"],
    [/shield/i, cfg.accessories.shield !== "none"],
  ];
  root.traverse?.((node) => {
    for (const [re, visible] of want)
      if (node.isMesh && re.test(node.name || "")) { node.visible = visible; report.toggled.push(node.name); }
    if (/^head$/i.test(node.name || ""))
      node.scale?.setScalar?.(cfg.proportions.headScale);
  });
  if (THREE) {
    const arm = root.getObjectByName?.("lowerarm.l");
    if (arm && !arm.getObjectByName?.("sleeves-band")) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, 0.34, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: cfg.sleeve.colour,
          emissive: cfg.sleeve.colour, emissiveIntensity: cfg.sleeve.glow * 0.9,
          roughness: 0.4, side: THREE.DoubleSide }));
      band.name = "sleeves-band";
      band.position.y = 0.12;
      arm.add(band);
      report.sleeveBand = true;
    } else if (arm) {
      const band = arm.getObjectByName("sleeves-band");
      band.material.color.set(cfg.sleeve.colour);
      band.material.emissive.set(cfg.sleeve.colour);
      band.material.emissiveIntensity = cfg.sleeve.glow * 0.9;
      report.sleeveBand = true;
    }
  }
  return report;
}
