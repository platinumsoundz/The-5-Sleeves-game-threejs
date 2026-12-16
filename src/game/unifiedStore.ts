// Unified versioned store (Slice B, 2026-12-15): morality, the story
// save and settings (presentation + bindings + FPS) live in ONE
// localStorage document instead of five separate keys:
//
//   five-sleeves.unified-store.v1
//   { kind, version: 1, revision, updatedAt,
//     sections: {
//       morality: { revision, updatedAt, data },
//       save:     { revision, updatedAt, data | null },  // null = tombstone
//       settings: { presentation: { revision, updatedAt, data },
//                   bindings:     { revision, updatedAt, data },
//                   fps:          { revision, updatedAt, data } } } }
//
// Rules, enforced here so no caller can bypass them:
//  - Migration: a section absent from the unified document is read from
//    its legacy key(s) once, written into the document by the domain
//    loader (sanitised first), and the legacy key is then removed.
//    Legacy data never overrides a unified section that already exists.
//  - Older never overwrites newer: every section carries a revision and
//    updatedAt. A write based on a stale revision (baseRevision behind
//    the stored revision) or carrying an older timestamp is refused and
//    the stored (newer) data is returned to the caller. The only
//    exception is an explicit user-intentional restore/import
//    (force: true), which still bumps the revision.
//  - Fail-closed: a corrupt document, a wrong-kind document, or a
//    document from a NEWER version of the game is never overwritten,
//    truncated or "repaired" in place. Reads report the status, domain
//    loaders fall back to defaults in memory, and writes refuse until
//    a build that understands the document runs again.
//  - Other sections are preserved verbatim on every write, including
//    sections this build does not know about.
//
// This module is deliberately domain-free (no imports) so morality,
// presentation, bindings, fpsSettings and the engine can all use it
// without import cycles. Deep sanitising stays with each domain loader.

export const UNIFIED_STORE_KEY = 'five-sleeves.unified-store.v1';
export const UNIFIED_STORE_KIND = 'five-sleeves-unified-store';
export const UNIFIED_STORE_VERSION = 1;

export type UnifiedSectionId =
  | 'morality'
  | 'save'
  | 'settings.presentation'
  | 'settings.bindings'
  | 'settings.fps';

export const UNIFIED_SECTION_IDS: readonly UnifiedSectionId[] = Object.freeze([
  'morality', 'save', 'settings.presentation', 'settings.bindings', 'settings.fps',
]);

/** Legacy keys each section migrates from (read once, then removed). */
export const UNIFIED_LEGACY_KEYS: Readonly<Record<UnifiedSectionId, readonly string[]>> = Object.freeze({
  morality: Object.freeze(['five-sleeves.morality.v1']),
  save: Object.freeze(['five_sleeves_story_save_v2']),
  'settings.presentation': Object.freeze(['sleeves-threejs.presentation.v1']),
  'settings.bindings': Object.freeze(['sleeves-threejs.bindings.v1']),
  'settings.fps': Object.freeze(['sleeves-threejs.fps.v1']),
});

export interface UnifiedStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

export type UnifiedStoreStatus =
  | 'ok'              // document present and readable (section may be absent)
  | 'empty'           // no document yet
  | 'corrupt'         // unparseable / wrong shape — fail-closed
  | 'future-version'  // written by a newer build — fail-closed
  | 'unavailable';    // no storage / storage threw on read

export interface UnifiedSectionEntry {
  revision: number;
  updatedAt: number;
  data: unknown;
}

export interface UnifiedReadResult {
  status: UnifiedStoreStatus;
  section: UnifiedSectionId;
  /** Section data (unified or legacy), or null when absent/tombstoned. */
  data: unknown;
  /** Stored section revision; 0 when the section does not exist yet. */
  revision: number;
  updatedAt: number;
  source: 'unified' | 'legacy' | 'none';
  /** Legacy key the data came from, when source === 'legacy'. */
  legacyKey: string | null;
}

export type UnifiedWriteReason =
  | 'corrupt-store'
  | 'future-version'
  | 'unavailable'
  | 'stale-revision'
  | 'older-timestamp'
  | 'unserializable';

export interface UnifiedWriteResult {
  ok: boolean;
  reason: UnifiedWriteReason | null;
  section: UnifiedSectionId;
  /** Winning stored data after the attempt (newer data on refusal). */
  data: unknown;
  revision: number;
  updatedAt: number;
}

interface UnifiedDocument {
  kind: typeof UNIFIED_STORE_KIND;
  version: number;
  revision: number;
  updatedAt: number;
  sections: Record<string, unknown>;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : -1;

function cloneJson(value: unknown): { ok: boolean; value: unknown } {
  if (value === undefined) return { ok: false, value: null };
  try {
    const text = JSON.stringify(value);
    if (text === undefined) return { ok: false, value: null };
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, value: null };
  }
}

function parseEntry(raw: unknown): UnifiedSectionEntry | null {
  if (!isRecord(raw)) return null;
  const revision = whole(raw.revision);
  const updatedAt = whole(raw.updatedAt);
  if (revision < 0 || updatedAt < 0 || !('data' in raw)) return null;
  return { revision, updatedAt, data: raw.data };
}

/** Settings sub-sections nest under sections.settings; the rest are top-level. */
function entryOf(doc: UnifiedDocument, section: UnifiedSectionId): UnifiedSectionEntry | null {
  if (section.startsWith('settings.')) {
    const settings = doc.sections.settings;
    if (!isRecord(settings)) return null;
    return parseEntry(settings[section.slice('settings.'.length)]);
  }
  return parseEntry(doc.sections[section]);
}

function withEntry(
  doc: UnifiedDocument,
  section: UnifiedSectionId,
  entry: UnifiedSectionEntry,
): UnifiedDocument {
  const sections: Record<string, unknown> = { ...doc.sections };
  if (section.startsWith('settings.')) {
    const settings = isRecord(sections.settings) ? { ...sections.settings } : {};
    settings[section.slice('settings.'.length)] = entry;
    sections.settings = settings;
  } else {
    sections[section] = entry;
  }
  return { ...doc, sections };
}

type DocumentRead =
  | { status: 'ok'; doc: UnifiedDocument }
  | { status: 'empty' | 'corrupt' | 'future-version' | 'unavailable'; doc: null };

function readDocument(storage: UnifiedStorage | null | undefined): DocumentRead {
  if (!storage || typeof storage.getItem !== 'function') {
    return { status: 'unavailable', doc: null };
  }
  let raw: string | null;
  try {
    raw = storage.getItem(UNIFIED_STORE_KEY);
  } catch {
    return { status: 'unavailable', doc: null };
  }
  if (raw === null) return { status: 'empty', doc: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', doc: null };
  }
  if (!isRecord(parsed) || parsed.kind !== UNIFIED_STORE_KIND) {
    return { status: 'corrupt', doc: null };
  }
  const version = whole(parsed.version);
  if (version < 0) return { status: 'corrupt', doc: null };
  if (version > UNIFIED_STORE_VERSION) return { status: 'future-version', doc: null };
  if (!isRecord(parsed.sections)) return { status: 'corrupt', doc: null };
  // A known section that is present but malformed means the document was
  // tampered with or truncated mid-write: fail closed rather than guess.
  const doc: UnifiedDocument = {
    kind: UNIFIED_STORE_KIND,
    version,
    revision: Math.max(0, whole(parsed.revision)),
    updatedAt: Math.max(0, whole(parsed.updatedAt)),
    sections: parsed.sections,
  };
  for (const section of UNIFIED_SECTION_IDS) {
    const present = section.startsWith('settings.')
      ? isRecord(doc.sections.settings)
        && section.slice('settings.'.length) in doc.sections.settings
      : section in doc.sections;
    if (present && !entryOf(doc, section)) return { status: 'corrupt', doc: null };
  }
  return { status: 'ok', doc };
}

/** Whole-document status, for diagnostics/UI. Never throws. */
export function unifiedStoreStatus(
  storage: UnifiedStorage | null | undefined,
): { status: UnifiedStoreStatus; revision: number; sections: UnifiedSectionId[] } {
  const read = readDocument(storage);
  if (!read.doc) return { status: read.status, revision: 0, sections: [] };
  return {
    status: 'ok',
    revision: read.doc.revision,
    sections: UNIFIED_SECTION_IDS.filter((s) => entryOf(read.doc, s) !== null),
  };
}

/** Shape check for save-bundle validation (saveTransfer.ts). */
export function isUnifiedStoreDocument(value: unknown): boolean {
  if (!isRecord(value) || value.kind !== UNIFIED_STORE_KIND) return false;
  const version = whole(value.version);
  if (version < 0 || version > UNIFIED_STORE_VERSION || !isRecord(value.sections)) return false;
  const doc: UnifiedDocument = {
    kind: UNIFIED_STORE_KIND, version,
    revision: 0, updatedAt: 0, sections: value.sections,
  };
  return UNIFIED_SECTION_IDS.every((section) => {
    const present = section.startsWith('settings.')
      ? isRecord(doc.sections.settings)
        && section.slice('settings.'.length) in doc.sections.settings
      : section in doc.sections;
    return !present || entryOf(doc, section) !== null;
  });
}

function readLegacy(
  storage: UnifiedStorage,
  section: UnifiedSectionId,
): { data: unknown; legacyKey: string } | null {
  for (const key of UNIFIED_LEGACY_KEYS[section]) {
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      return null;
    }
    if (raw === null) continue;
    try {
      return { data: JSON.parse(raw) as unknown, legacyKey: key };
    } catch {
      // Corrupt legacy value: treated as absent (the domain loader's
      // defaults apply); it is left in place, never migrated as-is.
      return null;
    }
  }
  return null;
}

/**
 * Read one section. Falls back to the legacy key only when the unified
 * document has no such section yet (migration source). A corrupt or
 * future-version document reports its status and returns no data —
 * legacy keys are NOT consulted then, because the unified document is
 * newer than any legacy key and must win (fail-closed).
 */
export function readUnifiedSection(
  storage: UnifiedStorage | null | undefined,
  section: UnifiedSectionId,
): UnifiedReadResult {
  const base = { section, data: null, revision: 0, updatedAt: 0, legacyKey: null } as const;
  const read = readDocument(storage);
  if (read.status === 'corrupt' || read.status === 'future-version'
    || read.status === 'unavailable') {
    return { ...base, status: read.status, source: 'none' };
  }
  if (read.doc) {
    const entry = entryOf(read.doc, section);
    if (entry) {
      return {
        status: 'ok', section, data: entry.data,
        revision: entry.revision, updatedAt: entry.updatedAt,
        source: 'unified', legacyKey: null,
      };
    }
  }
  const legacy = storage ? readLegacy(storage, section) : null;
  if (legacy) {
    return {
      status: read.status, section, data: legacy.data,
      revision: 0, updatedAt: 0, source: 'legacy', legacyKey: legacy.legacyKey,
    };
  }
  return { ...base, status: read.status, source: 'none' };
}

export interface UnifiedWriteOptions {
  /** Revision the writer based its data on. Behind stored = stale, refused. */
  baseRevision?: number;
  /** Writer's timestamp; older than the stored section = refused. */
  updatedAt?: number;
  /** Explicit user-intentional restore/import: bypass stale/older guards
   *  (never bypasses corrupt/future-version fail-closed). */
  force?: boolean;
  /** Remove this section's legacy keys after a successful write. */
  removeLegacyKeys?: boolean;
}

/**
 * Write one section, preserving every other section. Refusals return the
 * winning (newer) stored data so callers can re-sync instead of
 * clobbering it. Successful writes bump the section and document
 * revisions and remove migrated legacy keys (best effort).
 */
export function writeUnifiedSection(
  storage: UnifiedStorage | null | undefined,
  section: UnifiedSectionId,
  data: unknown,
  options: UnifiedWriteOptions = {},
): UnifiedWriteResult {
  const refused = (
    reason: UnifiedWriteReason,
    entry: UnifiedSectionEntry | null,
  ): UnifiedWriteResult => ({
    ok: false, reason, section,
    data: entry ? entry.data : null,
    revision: entry ? entry.revision : 0,
    updatedAt: entry ? entry.updatedAt : 0,
  });
  if (!storage || typeof storage.setItem !== 'function') {
    return refused('unavailable', null);
  }
  const cloned = cloneJson(data);
  if (!cloned.ok) return refused('unserializable', null);
  const read = readDocument(storage);
  if (read.status === 'corrupt') return refused('corrupt-store', null);
  if (read.status === 'future-version') return refused('future-version', null);
  if (read.status === 'unavailable') return refused('unavailable', null);
  const doc: UnifiedDocument = read.doc ?? {
    kind: UNIFIED_STORE_KIND, version: UNIFIED_STORE_VERSION,
    revision: 0, updatedAt: 0, sections: {},
  };
  const existing = entryOf(doc, section);
  if (!options.force && existing) {
    if (options.baseRevision !== undefined
      && existing.revision > options.baseRevision) {
      return refused('stale-revision', existing);
    }
    if (options.updatedAt !== undefined
      && existing.updatedAt > options.updatedAt) {
      return refused('older-timestamp', existing);
    }
  }
  const now = options.updatedAt !== undefined && whole(options.updatedAt) >= 0
    ? options.updatedAt
    : Date.now();
  const entry: UnifiedSectionEntry = {
    revision: (existing?.revision ?? 0) + 1,
    // updatedAt never moves backwards, even on a forced restore.
    updatedAt: Math.max(now, existing?.updatedAt ?? 0),
    data: cloned.value,
  };
  const next: UnifiedDocument = {
    ...withEntry(doc, section, entry),
    revision: doc.revision + 1,
    updatedAt: Math.max(now, doc.updatedAt),
  };
  try {
    storage.setItem(UNIFIED_STORE_KEY, JSON.stringify(next));
  } catch {
    return refused('unavailable', existing);
  }
  if (options.removeLegacyKeys !== false && typeof storage.removeItem === 'function') {
    for (const key of UNIFIED_LEGACY_KEYS[section]) {
      try { storage.removeItem(key); } catch { /* legacy copy is inert once unified exists */ }
    }
  }
  return {
    ok: true, reason: null, section,
    data: entry.data, revision: entry.revision, updatedAt: entry.updatedAt,
  };
}

/**
 * Clear a section as a tombstone (data: null, revision bumped) so an
 * older copy/import cannot resurrect it. Same guards as a write.
 */
export function clearUnifiedSection(
  storage: UnifiedStorage | null | undefined,
  section: UnifiedSectionId,
  options: UnifiedWriteOptions = {},
): UnifiedWriteResult {
  return writeUnifiedSection(storage, section, null, options);
}

// --- Story-save section helpers -------------------------------------------
// The story checkpoint is an opaque record here; the engine sanitises
// fields on load. savedAt/version ride inside the record so slot
// summaries and the future-version guard keep working.

export const STORY_SAVE_LEGACY_KEY = UNIFIED_LEGACY_KEYS.save[0];
/** Highest story-save schema this build reads; newer is fail-closed. */
export const MAX_READABLE_STORY_SAVE_VERSION = 3;

export function storySaveVersion(data: unknown): number {
  if (!isRecord(data)) return 0;
  const v = Number(data.version);
  return Number.isSafeInteger(v) && v > 0 ? v : 0;
}

/** Read (and migrate) the story save. Null when absent/tombstoned. */
export function loadStorySave(
  storage: UnifiedStorage | null | undefined,
): Record<string, unknown> | null {
  const read = readUnifiedSection(storage, 'save');
  if (!isRecord(read.data)) return null;
  if (read.source === 'legacy') {
    // One-time migration into the unified document (sanitising stays
    // with the engine; the record is preserved verbatim).
    writeUnifiedSection(storage, 'save', read.data, {
      baseRevision: 0,
      updatedAt: whole(read.data.savedAt) >= 0 ? (read.data.savedAt as number) : undefined,
    });
  }
  return read.data;
}

export function hasStorySave(storage: UnifiedStorage | null | undefined): boolean {
  return loadStorySave(storage) !== null;
}

export interface StorySaveWriteResult extends UnifiedWriteResult {
  /** True when a newer-schema save already stored refused the overwrite. */
  futureSave: boolean;
}

/**
 * Write the story save. Older checkpoints (savedAt behind the stored
 * save) never overwrite newer ones unless force (slot restore/import).
 * A stored save from a newer schema refuses non-forced writes.
 */
export function writeStorySave(
  storage: UnifiedStorage | null | undefined,
  save: Record<string, unknown>,
  options: UnifiedWriteOptions = {},
): StorySaveWriteResult {
  const existing = readUnifiedSection(storage, 'save');
  if (!options.force && isRecord(existing.data)
    && storySaveVersion(existing.data) > MAX_READABLE_STORY_SAVE_VERSION) {
    return {
      ok: false, reason: 'future-version', section: 'save',
      data: existing.data, revision: existing.revision,
      updatedAt: existing.updatedAt, futureSave: true,
    };
  }
  const savedAt = whole(save.savedAt) >= 0 ? (save.savedAt as number) : Date.now();
  const result = writeUnifiedSection(
    storage, 'save', { ...save, savedAt },
    { updatedAt: savedAt, ...options },
  );
  return { ...result, futureSave: false };
}

/** Reset the story save (tombstone). Explicit user action: forced. */
export function clearStorySave(
  storage: UnifiedStorage | null | undefined,
): UnifiedWriteResult {
  return clearUnifiedSection(storage, 'save', { force: true });
}
