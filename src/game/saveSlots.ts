// Port slice 6 (3D -> Three.js): manual save slots + campaign envelopes.
// Donor: The-5-Sleeves-3D src/save-slots.js, src/campaign-save.js,
// src/campaign-session.js.
//
// Already present and NOT duplicated: saveTransfer.ts (portable bundle of
// allowlisted localStorage keys — its SAVE_SLOTS are key definitions, not
// player save slots), cloudSaveBridge.ts (tiered-save contract, endpoint
// null) and operativeProfiles.ts (Next Era profile envelopes, opaque
// campaignQuests/game payloads). The genuine gaps: three manual slots
// with labels/metadata/revisions/deletion tombstones, a checksummed
// slot bundle with merge-newer import, and the Ajaye campaign envelope
// with one-time legacy migration + backup recovery.
//
// Tier-aware: every slot records which save tier wrote it
// (cloudSaveBridge SAVE_TIERS). Offline local is primary; email/cloud is
// secondary and never overwrites a newer local slot on merge; online is
// host-saved until a persistent server + email login exist. No endpoint
// is invented here. Credits in a save never convert to a paid balance.

import { SAVE_TIERS, type SaveTier } from './cloudSaveBridge';
import { CAMPAIGN_IDS, type CampaignId } from './operativeProfiles';
import {
  deriveCampaignQuestProgress, sanitizeCampaignQuestProgress,
  type CampaignQuestProgress,
} from './campaignQuests';
import { loadStorySave } from './unifiedStore';
import { autosaveChecksum, planAutosave, UNLOCK_PROFILE_DESCRIPTOR } from './unlockProfileContract';

export const MANUAL_SAVE_SLOT_COUNT = 3;
export const MANUAL_SAVE_SLOT_IDS = Object.freeze(
  Array.from({ length: MANUAL_SAVE_SLOT_COUNT }, (_, i) => `slot-${i + 1}`));
export type ManualSaveSlotId = typeof MANUAL_SAVE_SLOT_IDS[number];
export const SAVE_SLOTS_KEY = 'five-sleeves:ajaye-saga:local:manual-slots:v1';
export const SAVE_SLOTS_BACKUP_KEY = `${SAVE_SLOTS_KEY}.backup`;
export const SAVE_SLOTS_VERSION = 1;
export const SLOT_EXPORT_FORMAT = 'the-5-sleeves-threejs-save-slots';
export const SLOT_EXPORT_VERSION = 1;
export const MAX_SLOT_IMPORT_BYTES = 1_000_000;
/** Highest story-save schema this build can read; newer is rejected. */
export const MAX_READABLE_SAVE_VERSION = 3;

const PROFILE_ID = 'local';
const MAX_LABEL_LENGTH = 48;
const MAX_DEVICE_ID_LENGTH = 64;

export class SaveSlotError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SaveSlotError';
    this.code = code;
  }
}

export interface SaveSlotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Opaque story-save payload; deep sanitising stays with its own loader. */
export type SaveSlotState = Record<string, unknown>;

export interface SaveSlotSummary {
  level: number | null;
  /** In-game cash/credits only — never the unified paid balance. */
  cash: number | null;
  activeQuest: string | null;
  completedQuests: number;
  region: string | null;
  cipherAcquired: boolean;
  prestigeTier: number | null;
  savedAt: number;
}

export interface ManualSaveSlot {
  id: string;
  label: string;
  state: SaveSlotState | null;
  summary: SaveSlotSummary | null;
  createdAt: number;
  updatedAt: number;
  revision: number;
  deletedAt: number | null;
  deviceId: string | null;
  /** Which save tier wrote this slot (local primary by default). */
  tier: SaveTier;
}

export interface SaveSlotsDocument {
  version: number;
  campaignId: CampaignId;
  profileId: string;
  revision: number;
  updatedAt: number;
  slots: ManualSaveSlot[];
}

function wholeNumber(value: unknown): number {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function cleanLabel(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  // eslint-disable-next-line no-control-regex -- stripping control chars from untrusted labels
  const label = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return (label || fallback).slice(0, MAX_LABEL_LENGTH);
}

function cleanDeviceId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const deviceId = value.trim().slice(0, MAX_DEVICE_ID_LENGTH);
  return /^[a-zA-Z0-9:_-]+$/.test(deviceId) ? deviceId : null;
}

function cleanTier(value: unknown): SaveTier {
  return (SAVE_TIERS as readonly string[]).includes(value as string)
    ? value as SaveTier : 'local-primary';
}

function defaultLabel(slotId: string): string {
  return `Slot ${MANUAL_SAVE_SLOT_IDS.indexOf(slotId) + 1}`;
}

const asRecord = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const numOrNull = (v: unknown): number | null =>
  (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : null);
const strOrNull = (v: unknown): string | null =>
  (typeof v === 'string' && v ? v : null);

/** Best-effort metadata for the slot picker; never trusts forged fields. */
export function saveSlotSummary(state: SaveSlotState | null): SaveSlotSummary | null {
  if (!state) return null;
  const progression = asRecord(state.progression);
  const quests = asRecord(state.quests);
  const location = asRecord(state.location);
  const cipher = asRecord(state.cipher);
  const prestige = asRecord(state.prestige);
  return {
    level: numOrNull(state.level ?? progression.level),
    cash: numOrNull(state.cash ?? state.credits ?? progression.cash ?? progression.credits),
    activeQuest: strOrNull(quests.active ?? state.activeQuest),
    completedQuests: Array.isArray(quests.completed) ? quests.completed.length : 0,
    region: strOrNull(location.region ?? state.region ?? state.zoneId),
    cipherAcquired: cipher.acquired === true || state.cipherAcquired === true,
    prestigeTier: numOrNull(prestige.tier ?? state.prestigeTier),
    savedAt: wholeNumber(state.savedAt),
  };
}

function sanitizeSlot(raw: unknown, slotId: string): ManualSaveSlot {
  const source = asRecord(raw);
  const deletedAt = wholeNumber(source.deletedAt) || null;
  let state: SaveSlotState | null = null;
  if (!deletedAt && source.state && typeof source.state === 'object'
    && !Array.isArray(source.state)) {
    if (Number((source.state as SaveSlotState).version) > MAX_READABLE_SAVE_VERSION) {
      throw new SaveSlotError(
        'future-save-version',
        `Save ${defaultLabel(slotId)} was created by a newer version of the game.`);
    }
    state = source.state as SaveSlotState;
  }
  const updatedAt = wholeNumber(source.updatedAt)
    || wholeNumber(state?.savedAt) || deletedAt || 0;
  return {
    id: slotId,
    label: cleanLabel(source.label, defaultLabel(slotId)),
    state,
    summary: saveSlotSummary(state),
    createdAt: wholeNumber(source.createdAt) || updatedAt,
    updatedAt,
    revision: wholeNumber(source.revision),
    deletedAt,
    deviceId: cleanDeviceId(source.deviceId),
    tier: cleanTier(source.tier),
  };
}

export function emptySaveSlots(): SaveSlotsDocument {
  return {
    version: SAVE_SLOTS_VERSION,
    campaignId: CAMPAIGN_IDS.AJAYE_SAGA,
    profileId: PROFILE_ID,
    revision: 0,
    updatedAt: 0,
    slots: MANUAL_SAVE_SLOT_IDS.map((slotId) => sanitizeSlot(null, slotId)),
  };
}

export function sanitizeSaveSlots(raw: unknown): SaveSlotsDocument {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptySaveSlots();
  const source = raw as Record<string, unknown>;
  if (Number(source.version) > SAVE_SLOTS_VERSION) {
    throw new SaveSlotError('future-slots-version', 'These save slots were created by a newer version of the game.');
  }
  if (source.campaignId != null && source.campaignId !== CAMPAIGN_IDS.AJAYE_SAGA) {
    throw new SaveSlotError('wrong-campaign', 'This save bundle belongs to a different campaign.');
  }
  if (source.profileId != null && source.profileId !== PROFILE_ID) {
    throw new SaveSlotError('wrong-profile', 'This save bundle belongs to a different local profile.');
  }
  const byId = new Map(
    (Array.isArray(source.slots) ? source.slots : [])
      .filter((slot): slot is { id: string } =>
        !!slot && MANUAL_SAVE_SLOT_IDS.includes((slot as { id?: string }).id ?? ''))
      .map((slot) => [slot.id, slot]),
  );
  const slots = MANUAL_SAVE_SLOT_IDS.map((slotId) => sanitizeSlot(byId.get(slotId), slotId));
  return {
    version: SAVE_SLOTS_VERSION,
    campaignId: CAMPAIGN_IDS.AJAYE_SAGA,
    profileId: PROFILE_ID,
    revision: wholeNumber(source.revision),
    updatedAt: wholeNumber(source.updatedAt)
      || Math.max(0, ...slots.map((slot) => slot.updatedAt)),
    slots,
  };
}

function readSlotsKey(storage: SaveSlotStorage | null | undefined, key: string): SaveSlotsDocument | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    return sanitizeSaveSlots(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadSaveSlotsResult(storage?: SaveSlotStorage | null): {
  document: SaveSlotsDocument; source: 'primary' | 'backup' | null; recovered: boolean;
} {
  const primary = readSlotsKey(storage, SAVE_SLOTS_KEY);
  if (primary) return { document: primary, source: 'primary', recovered: false };
  const backup = readSlotsKey(storage, SAVE_SLOTS_BACKUP_KEY);
  if (backup) return { document: backup, source: 'backup', recovered: true };
  return { document: emptySaveSlots(), source: null, recovered: false };
}

export function loadSaveSlots(storage?: SaveSlotStorage | null): SaveSlotsDocument {
  return loadSaveSlotsResult(storage).document;
}

function persistSaveSlots(
  storage: SaveSlotStorage | null | undefined, document: SaveSlotsDocument,
): { document: SaveSlotsDocument; persisted: boolean } {
  const safe = sanitizeSaveSlots(document);
  if (!storage || typeof storage.setItem !== 'function') {
    return { document: safe, persisted: false };
  }
  try {
    const previous = readSlotsKey(storage, SAVE_SLOTS_KEY);
    if (previous) {
      try { storage.setItem(SAVE_SLOTS_BACKUP_KEY, JSON.stringify(previous)); }
      catch { /* keep older backup */ }
    }
    storage.setItem(SAVE_SLOTS_KEY, JSON.stringify(safe));
    return { document: safe, persisted: true };
  } catch {
    return { document: safe, persisted: false };
  }
}

function requireSlotId(slotId: string): string {
  if (!MANUAL_SAVE_SLOT_IDS.includes(slotId)) throw new TypeError('Unknown save slot.');
  return slotId;
}

export interface SaveSlotListRow {
  id: string; label: string; occupied: boolean;
  summary: SaveSlotSummary | null;
  createdAt: number; updatedAt: number; revision: number;
  deletedAt: number | null; tier: SaveTier;
}

export function listManualSaveSlots(
  storageOrDocument?: SaveSlotStorage | SaveSlotsDocument | null,
): SaveSlotListRow[] {
  const document = storageOrDocument
    && Array.isArray((storageOrDocument as SaveSlotsDocument).slots)
    ? sanitizeSaveSlots(storageOrDocument)
    : loadSaveSlots(storageOrDocument as SaveSlotStorage | null);
  return document.slots.map((slot) => ({
    id: slot.id,
    label: slot.label,
    occupied: Boolean(slot.state),
    summary: slot.summary ? { ...slot.summary } : null,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
    revision: slot.revision,
    deletedAt: slot.deletedAt,
    tier: slot.tier,
  }));
}

export function writeManualSaveSlot(
  storage: SaveSlotStorage | null | undefined,
  slotId: string,
  state: SaveSlotState,
  { label, now = Date.now(), deviceId = null, tier = 'local-primary' }: {
    label?: string; now?: number; deviceId?: string | null; tier?: SaveTier;
  } = {},
): { document: SaveSlotsDocument; persisted: boolean; slot: ManualSaveSlot } {
  requireSlotId(slotId);
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new TypeError('A save state is required.');
  }
  if (Number(state.version) > MAX_READABLE_SAVE_VERSION) {
    throw new SaveSlotError('future-save-version', 'This save was created by a newer version of the game.');
  }
  const timestamp = wholeNumber(now) || Date.now();
  const current = loadSaveSlots(storage);
  const previous = current.slots.find((slot) => slot.id === slotId)!;
  const slot = sanitizeSlot({
    id: slotId,
    label: label ?? previous.label,
    state: { ...state, savedAt: timestamp },
    createdAt: previous.state ? previous.createdAt : timestamp,
    updatedAt: timestamp,
    revision: previous.revision + 1,
    deletedAt: null,
    deviceId,
    tier: cleanTier(tier),
  }, slotId);
  const result = persistSaveSlots(storage, {
    ...current,
    revision: current.revision + 1,
    updatedAt: timestamp,
    slots: current.slots.map((entry) => (entry.id === slotId ? slot : entry)),
  });
  return { ...result, slot: result.document.slots.find((entry) => entry.id === slotId)! };
}

export function readManualSaveSlot(
  storage: SaveSlotStorage | null | undefined, slotId: string,
): ManualSaveSlot | null {
  requireSlotId(slotId);
  return loadSaveSlots(storage).slots.find((slot) => slot.id === slotId) ?? null;
}

export function deleteManualSaveSlot(
  storage: SaveSlotStorage | null | undefined,
  slotId: string,
  { now = Date.now(), deviceId = null }: { now?: number; deviceId?: string | null } = {},
): { document: SaveSlotsDocument; persisted: boolean; slot: ManualSaveSlot } {
  requireSlotId(slotId);
  const timestamp = wholeNumber(now) || Date.now();
  const current = loadSaveSlots(storage);
  const previous = current.slots.find((slot) => slot.id === slotId)!;
  // Tombstone, not forgetting: a future cloud merge must not resurrect a
  // save deleted on another device.
  const slot = sanitizeSlot({
    id: slotId,
    label: previous.label,
    state: null,
    createdAt: previous.createdAt,
    updatedAt: timestamp,
    revision: previous.revision + 1,
    deletedAt: timestamp,
    deviceId,
    tier: previous.tier,
  }, slotId);
  const result = persistSaveSlots(storage, {
    ...current,
    revision: current.revision + 1,
    updatedAt: timestamp,
    slots: current.slots.map((entry) => (entry.id === slotId ? slot : entry)),
  });
  return { ...result, slot: result.document.slots.find((entry) => entry.id === slotId)! };
}

// Stable JSON for checksums: key order in a file must not change validity.
export function canonicalSlotJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalSlotJson).join(',')}]`;
  return `{${Object.keys(value).sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalSlotJson((value as Record<string, unknown>)[key])}`)
    .join(',')}}`;
}

export function slotBundleChecksum(payload: unknown): string {
  // FNV-1a 64-bit: detects corruption/truncation, not a signature.
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of new TextEncoder().encode(canonicalSlotJson(payload))) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export interface SlotExportBundle {
  format: typeof SLOT_EXPORT_FORMAT;
  version: number;
  game: 'the-5-sleeves-threejs';
  campaignId: CampaignId;
  profileId: string;
  exportedAt: number;
  deviceId: string | null;
  sync: {
    ready: true;
    strategy: 'merge-newer-per-slot';
    tombstones: true;
    /** Local primary; cloud secondary never overwrites newer local. */
    primaryTier: 'local-primary';
    endpoint: null;
    documentRevision: number;
    documentUpdatedAt: number;
  };
  slots: ManualSaveSlot[];
  checksum: string;
}

export function createSlotExportBundle(
  storageOrDocument?: SaveSlotStorage | SaveSlotsDocument | null,
  { exportedAt = Date.now(), deviceId = null }: {
    exportedAt?: number; deviceId?: string | null;
  } = {},
): SlotExportBundle {
  const document = storageOrDocument
    && Array.isArray((storageOrDocument as SaveSlotsDocument).slots)
    ? sanitizeSaveSlots(storageOrDocument)
    : loadSaveSlots(storageOrDocument as SaveSlotStorage | null);
  const payload = {
    format: SLOT_EXPORT_FORMAT as typeof SLOT_EXPORT_FORMAT,
    version: SLOT_EXPORT_VERSION,
    game: 'the-5-sleeves-threejs' as const,
    campaignId: document.campaignId,
    profileId: document.profileId,
    exportedAt: wholeNumber(exportedAt) || Date.now(),
    deviceId: cleanDeviceId(deviceId),
    sync: {
      ready: true as const,
      strategy: 'merge-newer-per-slot' as const,
      tombstones: true as const,
      primaryTier: 'local-primary' as const,
      endpoint: null,
      documentRevision: document.revision,
      documentUpdatedAt: document.updatedAt,
    },
    slots: document.slots,
  };
  return { ...payload, checksum: slotBundleChecksum(payload) };
}

export function serializeSlotExportBundle(
  storageOrDocument?: SaveSlotStorage | SaveSlotsDocument | null,
  options?: { exportedAt?: number; deviceId?: string | null },
): string {
  return `${JSON.stringify(createSlotExportBundle(storageOrDocument, options), null, 2)}\n`;
}

export function slotExportFilename(exportedAt: number = Date.now()): string {
  const date = new Date(wholeNumber(exportedAt) || Date.now());
  const stamp = Number.isNaN(date.getTime()) ? 'export' : date.toISOString().slice(0, 10);
  return `the-5-sleeves-threejs-saves-${stamp}.json`;
}

const byteLength = (text: string): number => new TextEncoder().encode(text).length;

export function parseSlotExportBundle(input: string | unknown): SlotExportBundle & {
  document: SaveSlotsDocument;
} {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    if (byteLength(input) > MAX_SLOT_IMPORT_BYTES) {
      throw new SaveSlotError('too-large', 'This save file is too large to import safely.');
    }
    try { parsed = JSON.parse(input); } catch {
      throw new SaveSlotError('invalid-json', 'This file is not a valid save export.');
    }
  } else if (input && typeof input === 'object') {
    if (byteLength(canonicalSlotJson(input)) > MAX_SLOT_IMPORT_BYTES) {
      throw new SaveSlotError('too-large', 'This save file is too large to import safely.');
    }
  }
  const bundle = asRecord(parsed);
  if (bundle.format !== SLOT_EXPORT_FORMAT) {
    throw new SaveSlotError('wrong-format', 'This file is not a The 5 Sleeves save-slot export.');
  }
  if (Number(bundle.version) > SLOT_EXPORT_VERSION) {
    throw new SaveSlotError('future-bundle-version', 'This save export was created by a newer version of the game.');
  }
  if (bundle.version !== SLOT_EXPORT_VERSION || bundle.game !== 'the-5-sleeves-threejs') {
    throw new SaveSlotError('wrong-format', 'This file is not a supported save export.');
  }
  const { checksum, ...payload } = bundle;
  if (typeof checksum !== 'string' || checksum !== slotBundleChecksum(payload)) {
    throw new SaveSlotError('checksum-mismatch', 'This save export is damaged or incomplete, so nothing was imported.');
  }
  const sync = asRecord(bundle.sync);
  const document = sanitizeSaveSlots({
    version: SAVE_SLOTS_VERSION,
    campaignId: bundle.campaignId,
    profileId: bundle.profileId,
    revision: sync.documentRevision,
    updatedAt: sync.documentUpdatedAt,
    slots: bundle.slots,
  });
  return {
    ...(bundle as unknown as SlotExportBundle),
    exportedAt: wholeNumber(bundle.exportedAt),
    deviceId: cleanDeviceId(bundle.deviceId),
    document,
  };
}

function importedSlotWins(local: ManualSaveSlot, imported: ManualSaveSlot): boolean {
  // Tier rule: an older cloud/host copy never overwrites newer local.
  if (imported.updatedAt !== local.updatedAt) return imported.updatedAt > local.updatedAt;
  if (imported.revision !== local.revision) return imported.revision > local.revision;
  return false;
}

export function importSlotExportBundle(
  storage: SaveSlotStorage | null | undefined,
  input: string | unknown,
  { strategy = 'merge-newer', now = Date.now() }: {
    strategy?: 'merge-newer' | 'replace'; now?: number;
  } = {},
): {
  document: SaveSlotsDocument; persisted: boolean;
  strategy: string; imported: number; skipped: number; deleted: number;
  exportedAt: number; slots: SaveSlotListRow[];
} {
  if (!['merge-newer', 'replace'].includes(strategy)) {
    throw new TypeError('Unknown save import strategy.');
  }
  // Parse/sanitise fully before touching storage: no partial overwrite.
  const bundle = parseSlotExportBundle(input);
  const local = loadSaveSlots(storage);
  let imported = 0;
  let skipped = 0;
  let deleted = 0;
  const slots = local.slots.map((localSlot) => {
    const incoming = bundle.document.slots.find((slot) => slot.id === localSlot.id)!;
    const wins = strategy === 'replace' || importedSlotWins(localSlot, incoming);
    if (!wins) { skipped += 1; return localSlot; }
    imported += 1;
    if (incoming.deletedAt && localSlot.state) deleted += 1;
    return incoming;
  });
  const timestamp = wholeNumber(now) || Date.now();
  const document: SaveSlotsDocument = {
    ...local,
    revision: Math.max(local.revision, bundle.document.revision) + (imported ? 1 : 0),
    updatedAt: imported ? timestamp : local.updatedAt,
    slots,
  };
  const result = imported
    ? persistSaveSlots(storage, document)
    : { document: local, persisted: true };
  return {
    ...result,
    strategy, imported, skipped, deleted,
    exportedAt: bundle.exportedAt,
    slots: listManualSaveSlots(result.document),
  };
}

// --- Campaign envelopes (donor campaign-save.js / campaign-session.js) ----
// Ajaye and Next Era never share a storage key. Next Era operative
// envelopes already live in operativeProfiles.ts; this adds the Ajaye
// envelope (v3, v1/v2 migrate) plus quest-progress derivation for an
// operative payload, with last-known-good backup recovery.
export const CAMPAIGN_SAVE_VERSION = 3;
const SUPPORTED_CAMPAIGN_SAVE_VERSIONS = new Set([1, 2, CAMPAIGN_SAVE_VERSION]);
export const AJAYE_PROFILE_ID = 'local';
// (Legacy prototype key 'five_sleeves_story_save_v2' migrates via unifiedStore.)

export function campaignSaveKey(campaignId: CampaignId, profileId = 'local'): string {
  if (!Object.values(CAMPAIGN_IDS).includes(campaignId)) {
    throw new TypeError('Unknown campaign id.');
  }
  if (!/^[a-zA-Z0-9:_-]{1,64}$/.test(profileId)) throw new TypeError('Invalid profile id.');
  return `five-sleeves:${campaignId}:${profileId}:save`;
}

export function campaignSaveBackupKey(campaignId: CampaignId, profileId = 'local'): string {
  return `${campaignSaveKey(campaignId, profileId)}.backup`;
}

export interface CampaignSaveEnvelope {
  schemaVersion: number;
  migratedFrom: number | null;
  campaignId: CampaignId;
  profileId: string;
  savedAt: number;
  revision: number;
  checksum: string;
  state: SaveSlotState;
}

function sanitizeCampaignState(
  campaignId: CampaignId, profileId: string, state: unknown,
): SaveSlotState {
  const source = asRecord(state);
  if (campaignId === CAMPAIGN_IDS.AJAYE_SAGA) return { ...source };
  if (campaignId === CAMPAIGN_IDS.NEXT_ERA) {
    const operative = asRecord(source.operative);
    if (operative.id !== profileId || operative.identityType !== 'player-operative') {
      throw new TypeError('Next Era save requires a valid operative matching the profile id.');
    }
    const campaignQuests: CampaignQuestProgress = source.campaignQuests
      ? sanitizeCampaignQuestProgress(source.campaignQuests)
      : deriveCampaignQuestProgress(
        { sleeveAwarded: operative.sleeveAwarded === true }, null);
    return {
      operative: { ...operative, progression: { ...asRecord(operative.progression) } },
      campaignQuests,
      game: source.game == null ? null : asRecord(source.game),
    };
  }
  throw new TypeError('Unknown campaign id.');
}

function parseCampaignEnvelope(
  raw: string | null | undefined, campaignId: CampaignId, profileId: string,
): CampaignSaveEnvelope | null {
  if (!raw) return null;
  const envelope = JSON.parse(raw) as Record<string, unknown>;
  if (!SUPPORTED_CAMPAIGN_SAVE_VERSIONS.has(envelope?.schemaVersion as number)
    || envelope.campaignId !== campaignId
    || envelope.profileId !== profileId
    || !Number.isSafeInteger(envelope.savedAt)
    || (envelope.savedAt as number) < 0) return null;
  const state = sanitizeCampaignState(campaignId, profileId, envelope.state);
  return {
    schemaVersion: CAMPAIGN_SAVE_VERSION,
    migratedFrom: envelope.schemaVersion === CAMPAIGN_SAVE_VERSION
      ? null : envelope.schemaVersion as number,
    campaignId,
    profileId,
    savedAt: envelope.savedAt as number,
    revision: Number.isSafeInteger(envelope.revision) && (envelope.revision as number) > 0
      ? envelope.revision as number : 0,
    checksum: typeof envelope.checksum === 'string' && envelope.checksum
      ? envelope.checksum : autosaveChecksum(JSON.stringify(state)),
    state,
  };
}

function readCampaignSlot(
  storage: SaveSlotStorage | null | undefined, key: string,
  campaignId: CampaignId, profileId: string,
): CampaignSaveEnvelope | null {
  try { return parseCampaignEnvelope(storage?.getItem(key), campaignId, profileId); }
  catch { return null; }
}

const knownCampaignSaves = new Map<string, { revision: number; checksum: string }>();

export function writeCampaignSave(
  storage: SaveSlotStorage | null | undefined,
  campaignId: CampaignId,
  profileId = 'local',
  state: SaveSlotState = {},
): CampaignSaveEnvelope & { persisted: boolean; duplicate?: boolean; conflict?: boolean; action?: string; plan?: unknown } {
  const key = campaignSaveKey(campaignId, profileId);
  const cleanState = sanitizeCampaignState(campaignId, profileId, state);
  const checksum = autosaveChecksum(JSON.stringify(cleanState));
  const primary = storage ? readCampaignSlot(storage, key, campaignId, profileId) : null;
  const previous = primary
    || (storage ? readCampaignSlot(storage, campaignSaveBackupKey(campaignId, profileId), campaignId, profileId) : null);
  if (previous && previous.checksum === checksum) {
    knownCampaignSaves.set(key, { revision: previous.revision, checksum });
    return { ...previous, persisted: true, duplicate: true };
  }
  const known = knownCampaignSaves.get(key);
  if (previous && known && previous.revision > known.revision && previous.checksum !== known.checksum) {
    const plan = planAutosave({ gameId: UNLOCK_PROFILE_DESCRIPTOR.gameId,
      revision: known.revision + 1, checksum,
      currentRevision: previous.revision, currentChecksum: previous.checksum });
    return { ...previous, persisted: false, conflict: true, action: 'conflict-needs-choice', plan };
  }
  const revision = (previous?.revision || 0) + 1;
  const plan = planAutosave({ gameId: UNLOCK_PROFILE_DESCRIPTOR.gameId,
    revision, checksum, currentRevision: previous?.revision || 0,
    currentChecksum: previous?.checksum ?? null });
  const envelope: CampaignSaveEnvelope = {
    schemaVersion: CAMPAIGN_SAVE_VERSION,
    migratedFrom: null,
    campaignId,
    profileId,
    savedAt: Date.now(),
    revision,
    checksum,
    state: cleanState,
  };
  let persisted = false;
  try {
    if (storage && typeof storage.setItem === 'function' && plan.action === 'write') {
      try {
        if (primary) {
          storage.setItem(campaignSaveBackupKey(campaignId, profileId), JSON.stringify(primary));
        }
      } catch { /* keep existing backup */ }
      storage.setItem(key, JSON.stringify(envelope));
      persisted = true;
      knownCampaignSaves.set(key, { revision, checksum });
    }
  } catch {
    // Snapshot stays usable in-session; never claim it reached storage.
  }
  return { ...envelope, persisted, plan };
}

export function loadCampaignSaveResult(
  storage: SaveSlotStorage | null | undefined,
  campaignId: CampaignId,
  profileId = 'local',
): { save: CampaignSaveEnvelope | null; source: 'primary' | 'backup' | null; recovered: boolean } {
  let key: string;
  try { key = campaignSaveKey(campaignId, profileId); }
  catch { return { save: null, source: null, recovered: false }; }
  const primary = readCampaignSlot(storage, key, campaignId, profileId);
  if (primary) {
    knownCampaignSaves.set(key, { revision: primary.revision, checksum: primary.checksum });
    return { save: primary, source: 'primary', recovered: false };
  }
  const backup = readCampaignSlot(
    storage, campaignSaveBackupKey(campaignId, profileId), campaignId, profileId);
  if (backup) {
    knownCampaignSaves.set(key, { revision: backup.revision, checksum: backup.checksum });
    return { save: backup, source: 'backup', recovered: true };
  }
  return { save: null, source: null, recovered: false };
}

export function loadCampaignSave(
  storage: SaveSlotStorage | null | undefined,
  campaignId: CampaignId,
  profileId = 'local',
): CampaignSaveEnvelope | null {
  return loadCampaignSaveResult(storage, campaignId, profileId).save;
}

export function deleteCampaignSave(
  storage: SaveSlotStorage | null | undefined,
  campaignId: CampaignId,
  profileId = 'local',
): boolean {
  try { knownCampaignSaves.delete(campaignSaveKey(campaignId, profileId)); } catch { /* unknown id */ }
  let cleared = true;
  for (const key of [campaignSaveKey(campaignId, profileId),
    campaignSaveBackupKey(campaignId, profileId)]) {
    try { storage?.removeItem(key); } catch { cleared = false; }
  }
  return cleared;
}

/**
 * Ajaye session entry point: campaign envelope is authoritative once
 * present; the unified-store story save (migrated from the legacy
 * prototype slot) is the one-time migration source.
 */
export function loadAjayeCampaignState(
  storage: SaveSlotStorage | null | undefined,
): SaveSlotState | null {
  const campaign = loadCampaignSave(storage, CAMPAIGN_IDS.AJAYE_SAGA, AJAYE_PROFILE_ID);
  if (campaign) return campaign.state;
  // The prototype slot is the unified store's save section now
  // (loadStorySave migrates the legacy key once, then removes it).
  const legacy = loadStorySave(storage) as SaveSlotState | null;
  if (!legacy) return null;
  writeCampaignSave(storage, CAMPAIGN_IDS.AJAYE_SAGA, AJAYE_PROFILE_ID, legacy);
  return legacy;
}

export function writeAjayeCampaignState(
  storage: SaveSlotStorage | null | undefined, state: SaveSlotState,
): CampaignSaveEnvelope & { persisted: boolean } {
  return writeCampaignSave(storage, CAMPAIGN_IDS.AJAYE_SAGA, AJAYE_PROFILE_ID, state);
}

export function deleteAjayeCampaignState(
  storage: SaveSlotStorage | null | undefined,
): boolean {
  return deleteCampaignSave(storage, CAMPAIGN_IDS.AJAYE_SAGA, AJAYE_PROFILE_ID);
}
