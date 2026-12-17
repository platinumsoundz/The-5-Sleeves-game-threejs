// Save export/import: one portable JSON bundle for every local save slot.
//
// Safety model: only an allowlist of known localStorage keys can ever be
// exported or written, every value must be valid JSON of the expected shape,
// the bundle carries a checksum so truncation/tampering is detected before
// anything is written, and import is all-or-nothing with rollback to the
// previous values if a write fails (quota/private mode).
import { DAILY_LOGIN_STORAGE_KEY, isDailyLoginSave } from './dailyLogin';
import { HOME_BASE_KEY, isHomeBaseSave } from './homeBase';
import { GUILD_SOCIAL_STORAGE_KEY, isGuildSocialSave } from './guildSocial';
import { MARKETPLACE_STORAGE_KEY, isMarketplaceSave } from './marketplace';
import { RAID_KEY, isRaidSave } from './raid';
import { MOUNTS_KEY, isMountSave } from './mounts';
import { MINIGAMES_KEY, isMinigamesSave } from './minigames';
import { BATTLE_PASS_KEY, isBattlePassSave } from './battlePass';
import { NPC_STORY_STORAGE_KEY, isNpcStorySave } from './npcStory';
import { SOCIAL_DAILY_KEY, isSocialDailySave } from './socialDaily';
import { ARMOURY_KEY, isArmourySave } from './armourAccessories';
import { SPOKE_CARAVAN_KEY } from './spokeCaravans';
import { TUTORIAL_STORAGE_KEY } from './tutorial';
import { CHAPTER1_STORAGE_KEY, isChapter1Save } from './book1Chapter1';
import { COURSE_TRIALS_KEY } from './courseTrials';
import { LANTERN_DRIFT_KEY } from './lanternDrift';
import { PULSE_BELL_KEY } from './pulseBell';
import { STONEPATH_KEY } from './stonepathSteps';
import { WAYLINE_WEAVE_KEY } from './waylineWeave';
import { EXPEDITION_KEY } from './expeditionStamps';
import { GHOST_ENABLED_KEY } from './replay';
import {
  UNIFIED_STORE_KEY, isUnifiedStoreDocument, unifiedStoreStatus,
  writeUnifiedSection,
} from './unifiedStore';

export const SAVE_BUNDLE_FORMAT = 'five-sleeves-save';
export const SAVE_BUNDLE_VERSION = 1;
export const MAX_SAVE_BUNDLE_BYTES = 1_000_000;

export interface SaveSlotDef {
  key: string;
  label: string;
  /** Minimal shape check on the parsed value; deep sanitising still happens
   *  in each slot's own loader when the game reads it back. */
  validate: (value: unknown) => boolean;
  /** Stored value is not JSON (e.g. ghost toggle 'on'/'off'); validate
   *  receives the raw string instead of the parsed value. */
  raw?: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

export const SAVE_SLOTS: SaveSlotDef[] = [
  {
    // Morality + story save + settings in one versioned document
    // (unifiedStore.ts). Optional in old bundles: pre-unified exports
    // carry the legacy story/settings slots below instead, which are
    // converted into unified sections on import.
    key: UNIFIED_STORE_KEY,
    label: 'Morality, story save & settings (unified)',
    validate: isUnifiedStoreDocument,
  },
  {
    key: 'five_sleeves_story_save_v2',
    label: 'Story progress (legacy)',
    validate: (v) => isRecord(v) && isFiniteNumber(v.level) && v.level >= 1,
  },
  {
    key: 'five_sleeves_custom_char_v1',
    label: 'Custom character',
    validate: (v) => isRecord(v) && typeof v.name === 'string' && typeof v.bodyModel === 'string',
  },
  {
    key: 'sleeves-threejs.presentation.v1',
    label: 'Settings (legacy)',
    validate: isRecord,
  },
  {
    key: 'sleeves-threejs.bests.v1',
    label: 'Personal bests',
    validate: isRecord,
  },
  {
    key: 'five-sleeves.party.v1',
    label: 'Party commands',
    validate: (v) => isRecord(v) && isRecord(v.commands),
  },
  {
    key: 'sleeves-threejs.arena-ladder.v1',
    label: 'Arena ladder',
    validate: (v) => isRecord(v) && isFiniteNumber(v.highestCleared) && isFiniteNumber(v.points),
  },
  {
    key: 'sleeves-threejs.boss-rush.v1',
    label: 'Boss Rush records',
    validate: (v) => isRecord(v) && isFiniteNumber(v.runs) && isFiniteNumber(v.bestBossesCleared),
  },
  {
    // Optional in old bundles: pre-prestige exports simply omit this slot
    // and still import; the prestige loader sanitises the deep shape.
    key: 'sleeves-threejs.prestige.v1',
    label: 'New Game+ prestige',
    validate: (v) => isRecord(v) && isFiniteNumber(v.tier) && v.tier >= 0,
  },
  {
    // Optional in old bundles: pre-leaderboard exports omit this slot and
    // still import; the leaderboard loader sanitises the deep shape.
    key: 'sleeves-threejs.leaderboards.v1',
    label: 'Leaderboard history',
    // `raid` is optional: pre-raid bundles omit it and still import; the
    // leaderboard loader sanitises the deep shape on read-back.
    validate: (v) => isRecord(v) && Array.isArray(v.bossRush) && Array.isArray(v.arena)
      && (v.raid === undefined || Array.isArray(v.raid)),
  },
  {
    // Optional in old bundles: pre-raid exports omit this slot and still
    // import (raid records start fresh); the raid loader sanitises the
    // deep shape on read-back. Display-only records — grants nothing.
    key: RAID_KEY,
    label: 'Raid records',
    validate: isRaidSave,
  },
  {
    // Optional in old bundles. Stored as a JSON array of sanitised replays
    // (capped well inside the bundle budget); each replay is re-sanitised
    // and checksum-verified by the replay loader when read back.
    key: 'sleeves-threejs.replays.v1',
    label: 'Replays & ghosts',
    validate: (v) => Array.isArray(v) && v.length <= 8
      && v.every((r) => isRecord(r) && r.format === 'five-sleeves-replay'),
  },
  {
    key: 'sleeves-threejs.world-event-dismissed.v1',
    label: 'World event dismissal',
    validate: (v) => isRecord(v) && typeof v.eventId === 'string' && isFiniteNumber(v.slot),
  },
  {
    // Optional in old bundles: pre-wardrobe exports omit this slot and
    // still import (the wardrobe loader falls back to the default look);
    // the wardrobe loader sanitises the deep shape on read-back.
    key: 'sleeves-threejs.wardrobe.v1',
    label: 'Wardrobe cosmetics',
    validate: (v) => isRecord(v) && Array.isArray(v.unlockedIds) && isRecord(v.equipped),
  },
  {
    // Optional in old bundles. Seasonal badges are a wardrobe unlock
    // source, so they travel with the save; the seasonal loader
    // sanitises the deep shape on read-back.
    key: 'five-sleeves.seasonal.v1',
    label: 'Seasonal festival badges',
    validate: (v) => isRecord(v) && Array.isArray(v.badges),
  },
  {
    // Optional in old bundles: pre-daily-login exports omit this slot and
    // still import (the streak simply starts fresh on that device); the
    // daily-login loader sanitises the deep shape on read-back. The slot
    // is display-only streak/plaque state — it grants nothing on import.
    key: DAILY_LOGIN_STORAGE_KEY,
    label: 'Daily login streak',
    validate: isDailyLoginSave,
  },
  {
    // Optional in old bundles: pre-guild exports omit this slot and still
    // import (no guild/friends on that device); the guild-social loader
    // sanitises the deep shape on read-back. Display-only local shell —
    // it grants no rewards, currency or stats on import, and guild
    // level/contribution is derived from records, never stored here.
    key: GUILD_SOCIAL_STORAGE_KEY,
    label: 'Guild & friends (local shell)',
    validate: isGuildSocialSave,
  },
  {
    // Optional in old bundles: pre-social-daily exports omit this slot and
    // still import (empty party plan/drafts/gift queue, fresh daily quests).
    // Display-only local shell — drafts and queued gifts are unsent by
    // construction, grant nothing, and credits never convert on import.
    key: SOCIAL_DAILY_KEY,
    label: 'Party plan, drafts, gifts & daily quests (local shell)',
    validate: isSocialDailySave,
  },
  {
    // Optional in old bundles: pre-marketplace exports omit this slot and
    // still import (no drafts/watchlist on that device); the marketplace
    // loader sanitises the deep shape on read-back. Display-only local
    // shell — drafts/watchlist grant no items, currency or stats, carry
    // no price, and owned counts are always derived from story stats.
    key: MARKETPLACE_STORAGE_KEY,
    label: 'Marketplace drafts & watchlist (local shell)',
    validate: isMarketplaceSave,
  },
  {
    // Optional in old bundles: pre-home-base exports omit this slot and
    // still import (empty plot, starter pieces unlocked); the home-base
    // loader sanitises the deep shape on read-back. Display-only housing
    // shell — placements grant no stats, currency or rest bonus, and a
    // placement only survives sanitising for a banked unlock.
    key: HOME_BASE_KEY,
    label: 'Home Base plot (display-only)',
    validate: isHomeBaseSave,
  },
  {
    // Optional in old bundles: pre-mounts exports omit this slot and still
    // import (mount unlocks re-derive from achievements/arena/boss-rush/
    // prestige records); the mounts loader sanitises the deep shape on
    // read-back and a locked/unknown selection can never summon.
    key: MOUNTS_KEY,
    label: 'Mounts & vehicles',
    validate: isMountSave,
  },
  {
    // Optional in old bundles: pre-minigames exports omit this slot and
    // still import (fishing records start fresh); the minigames loader
    // sanitises the deep shape on read-back. Display-only records — a
    // forged best score is clamped to what the scoring rules can produce,
    // and a forged 'cipher' attunement sanitises to Water.
    key: MINIGAMES_KEY,
    label: 'Minigames records (display-only)',
    validate: isMinigamesSave,
  },
  {
    // Optional in old bundles: pre-season-pass exports omit this slot and
    // still import (no plaques claimed on that device); the battle-pass
    // loader sanitises the deep shape on read-back. Display-only claim
    // plaques — a forged claim for an unearned tier or the locked
    // preview track never displays as claimed and grants nothing.
    key: BATTLE_PASS_KEY,
    label: 'Season pass plaques (display-only)',
    validate: isBattlePassSave,
  },
  {
    // Optional in old bundles: pre-dialogue exports omit this slot and
    // still import (dialogue/chapter progress starts fresh); the
    // npc-story loader sanitises to known ids only. Display-only —
    // seen nodes/choices/chapters/commendations grant nothing.
    key: NPC_STORY_STORAGE_KEY,
    label: 'NPC dialogue & region chapters (display-only)',
    validate: isNpcStorySave,
  },
  {
    // Optional in old bundles: pre-armoury exports omit this slot and
    // still import (no pieces owned). The armoury loader sanitises to
    // known catalogue ids; worn bonuses are re-derived by the engine,
    // never stored, so import cannot inflate stats beyond the catalogue.
    key: ARMOURY_KEY,
    label: 'Armoury (armour & accessories)',
    validate: isArmourySave,
  },
  {
    key: TUTORIAL_STORAGE_KEY,
    label: 'Tutorial progress',
    validate: (v) => isRecord(v) && typeof v.seen === 'boolean',
  },
  {
    // Optional in old bundles; the Chapter 1 loader sanitises deep
    // shape and re-derives stage/credits on read-back.
    key: CHAPTER1_STORAGE_KEY,
    label: 'Book 1 Chapter 1 progress',
    validate: isChapter1Save,
  },
  {
    key: GHOST_ENABLED_KEY,
    label: 'Ghost racer toggle',
    raw: true,
    validate: (v) => v === 'on' || v === 'off',
  },
  // Minigame record sub-slots (display-only; each loader sanitises and
  // clamps to what its scoring rules can produce).
  { key: COURSE_TRIALS_KEY, label: 'Parkour course trials records', validate: isRecord },
  { key: LANTERN_DRIFT_KEY, label: 'Lantern Drift records', validate: isRecord },
  { key: PULSE_BELL_KEY, label: 'Pylon Pulse records', validate: isRecord },
  { key: STONEPATH_KEY, label: 'Basalt Breaker records', validate: isRecord },
  { key: WAYLINE_WEAVE_KEY, label: 'Wayline Weave records', validate: isRecord },
  { key: EXPEDITION_KEY, label: 'Expedition stamps', validate: isRecord },
  {
    // Relief-caravan aid ledger (display-only titles; the loader
    // sanitises). Aid rewards are granted live by the host, never by
    // importing this slot.
    key: SPOKE_CARAVAN_KEY,
    label: 'Spoke relief caravan ledger',
    validate: (v) => isRecord(v) && isFiniteNumber(v.deliveries),
  },
  {
    // Cross-game progression display record (cloudSaveBridge.ts via
    // hostLinks.ts). Monotonic merge, grants nothing by itself; no
    // currency/entitlement fields are ever accepted (see bridge guard).
    key: 'sleeves-threejs.cross-game-progression.v1',
    label: 'Cross-game progression (display-only)',
    validate: (v) => isRecord(v) && isFiniteNumber(v.level)
      && isRecord(v.achievements) && Array.isArray(v.completedQuests),
  },
];

const SLOT_BY_KEY = new Map(SAVE_SLOTS.map((s) => [s.key, s]));

export interface SaveBundle {
  format: typeof SAVE_BUNDLE_FORMAT;
  version: number;
  exportedAt: string;
  /** localStorage key -> raw stored string (kept verbatim so each slot's
   *  own loader/sanitiser sees exactly what it wrote). */
  entries: Record<string, string>;
  checksum: string;
}

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** FNV-1a 32-bit over the canonical entries payload. Detects truncation and
 *  accidental edits; it is an integrity check, not a signature. */
export function saveChecksum(entries: Record<string, string>): string {
  const canonical = Object.keys(entries)
    .sort()
    .map((k) => `${k}\u0000${entries[k]}`)
    .join('\u0001');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function collectSaveBundle(
  storage: SaveStorage,
  now: Date = new Date(),
): { bundle: SaveBundle; included: string[]; skippedInvalid: string[] } {
  const entries: Record<string, string> = {};
  const included: string[] = [];
  const skippedInvalid: string[] = [];
  for (const slot of SAVE_SLOTS) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(slot.key);
    } catch {
      raw = null;
    }
    if (raw === null) continue;
    try {
      if (!slot.validate(slot.raw ? raw : JSON.parse(raw))) throw new Error('shape');
    } catch {
      skippedInvalid.push(slot.label);
      continue;
    }
    entries[slot.key] = raw;
    included.push(slot.label);
  }
  const bundle: SaveBundle = {
    format: SAVE_BUNDLE_FORMAT,
    version: SAVE_BUNDLE_VERSION,
    exportedAt: now.toISOString(),
    entries,
    checksum: saveChecksum(entries),
  };
  return { bundle, included, skippedInvalid };
}

export function serializeSaveBundle(bundle: SaveBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export type SaveImportResult =
  | { ok: true; bundle: SaveBundle; labels: string[] }
  | { ok: false; error: string };

export function parseSaveBundle(text: string): SaveImportResult {
  if (new TextEncoder().encode(text).length > MAX_SAVE_BUNDLE_BYTES) {
    return { ok: false, error: 'That file is too large to be a 5 Sleeves save.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isRecord(parsed) || parsed.format !== SAVE_BUNDLE_FORMAT) {
    return { ok: false, error: 'That file is not a 5 Sleeves save export.' };
  }
  if (parsed.version !== SAVE_BUNDLE_VERSION) {
    return {
      ok: false,
      error: `Unsupported save version (${String(parsed.version)}); this build reads version ${SAVE_BUNDLE_VERSION}.`,
    };
  }
  if (!isRecord(parsed.entries)) {
    return { ok: false, error: 'Save file has no entries.' };
  }
  const entries: Record<string, string> = {};
  const labels: string[] = [];
  for (const [key, value] of Object.entries(parsed.entries)) {
    const slot = SLOT_BY_KEY.get(key);
    if (!slot) return { ok: false, error: `Save file contains an unknown slot (${key}); nothing was imported.` };
    if (typeof value !== 'string') {
      return { ok: false, error: `Save slot "${slot.label}" is malformed; nothing was imported.` };
    }
    try {
      if (!slot.validate(slot.raw ? value : JSON.parse(value))) throw new Error('shape');
    } catch {
      return { ok: false, error: `Save slot "${slot.label}" failed validation; nothing was imported.` };
    }
    entries[key] = value;
    labels.push(slot.label);
  }
  if (labels.length === 0) return { ok: false, error: 'Save file contains no save data.' };
  if (parsed.checksum !== saveChecksum(entries)) {
    return { ok: false, error: 'Save file checksum mismatch — the file may be truncated or edited. Nothing was imported.' };
  }
  return {
    ok: true,
    labels,
    bundle: {
      format: SAVE_BUNDLE_FORMAT,
      version: SAVE_BUNDLE_VERSION,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
      entries,
      checksum: parsed.checksum,
    },
  };
}

/** Legacy bundle entries that now live as unified-store sections. */
const LEGACY_SECTION_BY_KEY: Record<string, 'save' | 'settings.presentation'> = {
  five_sleeves_story_save_v2: 'save',
  'sleeves-threejs.presentation.v1': 'settings.presentation',
};

/**
 * All-or-nothing write: on any failure the previous values are restored.
 * Unified-store entries (and legacy story/settings entries from old
 * bundles) are applied through unifiedStore's guards: an import is an
 * explicit user-intentional restore (force), but a corrupt or
 * future-version unified document already on the device is fail-closed
 * and refuses the whole import rather than being overwritten.
 */
export function applySaveBundle(
  storage: SaveStorage,
  bundle: SaveBundle,
): { ok: true; labels: string[] } | { ok: false; error: string } {
  const touchesUnified = Object.keys(bundle.entries).some(
    (key) => key === UNIFIED_STORE_KEY || key in LEGACY_SECTION_BY_KEY);
  if (touchesUnified) {
    const status = unifiedStoreStatus(storage).status;
    if (status === 'corrupt' || status === 'future-version') {
      return {
        ok: false,
        error: 'The stored morality/save/settings document is unreadable or from a newer version; nothing was imported and it was kept untouched.',
      };
    }
  }
  const previous = new Map<string, string | null>();
  try {
    for (const key of Object.keys(bundle.entries)) previous.set(key, storage.getItem(key));
    previous.set(UNIFIED_STORE_KEY, storage.getItem(UNIFIED_STORE_KEY));
    for (const [key, value] of Object.entries(bundle.entries)) {
      if (key === UNIFIED_STORE_KEY) {
        // Apply section by section (force = intentional import) so
        // sections absent from the bundle keep their stored values.
        const doc = JSON.parse(value) as { sections?: Record<string, unknown> };
        const sections = doc.sections ?? {};
        const settings = (sections.settings ?? {}) as Record<string, unknown>;
        const incoming: [Parameters<typeof writeUnifiedSection>[1], unknown][] = [
          ['morality', sections.morality],
          ['save', sections.save],
          ['settings.presentation', settings.presentation],
          ['settings.bindings', settings.bindings],
          ['settings.fps', settings.fps],
        ];
        for (const [section, entry] of incoming) {
          if (!entry || typeof entry !== 'object') continue;
          const data = (entry as { data?: unknown }).data;
          if (data === undefined) continue;
          const written = writeUnifiedSection(storage, section, data, { force: true });
          if (!written.ok) throw new Error(`unified section ${section} refused`);
        }
      } else if (key in LEGACY_SECTION_BY_KEY) {
        const written = writeUnifiedSection(
          storage, LEGACY_SECTION_BY_KEY[key], JSON.parse(value), { force: true });
        if (!written.ok) throw new Error(`legacy section ${key} refused`);
      } else {
        storage.setItem(key, value);
      }
    }
  } catch {
    for (const [key, value] of previous) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        /* best-effort rollback */
      }
    }
    return { ok: false, error: 'Could not write the save (storage full or private mode). Your existing save was kept.' };
  }
  return {
    ok: true,
    labels: Object.keys(bundle.entries).map((k) => SLOT_BY_KEY.get(k)?.label ?? k),
  };
}

export function saveExportFilename(now: Date = new Date()): string {
  return `five-sleeves-save-${now.toISOString().slice(0, 10)}.json`;
}

/** Browser download of the current save bundle. Returns slot labels. */
export function downloadSaveExport(storage: SaveStorage = localStorage): {
  included: string[];
  skippedInvalid: string[];
} {
  const { bundle, included, skippedInvalid } = collectSaveBundle(storage);
  const blob = new Blob([serializeSaveBundle(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = saveExportFilename();
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { included, skippedInvalid };
}
