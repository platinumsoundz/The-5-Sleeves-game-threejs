// Codex tracker: categories, search/filter, read/unread and progress
// over the existing CODEX catalogue in presentation.ts, ported from
// the 3D game's codex.js. The catalogue stays single-sourced in
// presentation.ts (imported here, never copied); callers may pass an
// entries list instead, e.g. if the catalogue later moves. This
// module invents no lore, grants nothing and never touches campaign
// saves — the only persisted state is which entries the player has
// opened, kept separately and corrupt/quota-safe.
//
// Canon guards (inherited from the catalogue copy): four domains
// (Wind/Water/Earth/Fire); Dark is the Darkness-spirit /
// Dark identity reserved for Kael only, not a fifth domain; Cipher is an allied
// ancient intelligence, never a domain or playable faction.
import { CODEX, type CodexEntry } from './presentation';

export type { CodexEntry };

export const CODEX_TRACKER_KEY = 'sleeves-threejs.codex.v1';

// Glyphs for the categories the current catalogue uses; unknown
// categories (future catalogue growth) fall back to a neutral glyph
// rather than being hidden.
const CATEGORY_GLYPHS: Record<string, string> = {
  people: '✦',
  cast: '✦',
  domains: '⬢',
  sleeves: '⬢',
  world: '✧',
  story: '❖',
  quests: '♜',
};

export interface CodexCategory {
  id: string;
  label: string;
  glyph: string;
  total: number;
  read: number;
  unread: number;
}

export interface CodexEntryView extends CodexEntry {
  kicker: string;
  read: boolean;
}

export interface CodexProgress {
  read: number;
  total: number;
  unread: number;
  percent: number;
}

// Cast/lore copy can carry authoring notes ("Never invent…", "do not
// spawn…"). Those are production instructions, not lore, so they
// never reach the page (donor cleanCanonText, unchanged).
const META_SENTENCE = /\b(must|never|do not|treat .{0,40} as|unconfirmed|placeholder|prototype|visual reference|reference sheet|supplied sheet)\b/i;

export function cleanCanonText(text: unknown): string {
  if (typeof text !== 'string') return '';
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !META_SENTENCE.test(sentence))
    .join(' ');
}

function cleanEntries(entries: readonly CodexEntry[] | undefined): CodexEntry[] {
  const source = Array.isArray(entries) ? entries : CODEX;
  const seen = new Set<string>();
  const rows: CodexEntry[] = [];
  for (const entry of source) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    rows.push({
      id: entry.id,
      category: typeof entry.category === 'string' && entry.category.trim()
        ? entry.category.trim() : 'World',
      title: typeof entry.title === 'string' && entry.title.trim()
        ? entry.title.trim() : entry.id,
      body: cleanCanonText(typeof entry.body === 'string' ? entry.body : ''),
    });
  }
  return rows;
}

/** Categories present in the catalogue, in first-appearance order. */
export function codexCategories(
  entries?: readonly CodexEntry[],
  state?: unknown,
): CodexCategory[] {
  const rows = cleanEntries(entries);
  const clean = sanitizeCodexState(state, rows);
  const order: string[] = [];
  for (const row of rows) {
    if (!order.includes(row.category)) order.push(row.category);
  }
  return order.map((category) => {
    const inCategory = rows.filter((row) => row.category === category);
    const read = inCategory.filter((row) => clean.read[row.id] !== undefined).length;
    return {
      id: category,
      label: category.toUpperCase(),
      glyph: CATEGORY_GLYPHS[category.toLowerCase()] ?? '❖',
      total: inCategory.length,
      read,
      unread: inCategory.length - read,
    };
  });
}

export function codexEntryById(
  id: unknown,
  entries?: readonly CodexEntry[],
): CodexEntry | null {
  if (typeof id !== 'string') return null;
  return cleanEntries(entries).find((row) => row.id === id) ?? null;
}

export interface CodexFilter {
  /** 'all' or a category id exactly as in the catalogue. */
  category?: string;
  /** Free text over title, category and body (case-insensitive). */
  query?: string;
  /** Only entries not yet opened (needs state). */
  unreadOnly?: boolean;
}

/**
 * Pure filter: category + free-text search + optional unread-only.
 * An unknown category matches nothing rather than everything, so a
 * stale UI tab can never silently show the whole codex.
 */
export function filterCodexEntries(
  filter: CodexFilter = {},
  entries?: readonly CodexEntry[],
  state?: unknown,
): CodexEntryView[] {
  const rows = cleanEntries(entries);
  const clean = sanitizeCodexState(state, rows);
  const category = filter.category ?? 'all';
  const needle = String(filter.query ?? '').trim().toLowerCase();
  return rows
    .filter((row) => {
      if (category !== 'all' && row.category !== category) return false;
      const read = clean.read[row.id] !== undefined;
      if (filter.unreadOnly === true && read) return false;
      if (!needle) return true;
      return `${row.title} ${row.category} ${row.body}`
        .toLowerCase().includes(needle);
    })
    .map((row) => ({
      ...row,
      kicker: row.category.toUpperCase(),
      read: clean.read[row.id] !== undefined,
    }));
}

// ---- Read-state ------------------------------------------------------

export interface CodexState {
  version: 1;
  /** entryId -> epoch ms first opened. */
  read: Record<string, number>;
}

export function emptyCodexState(): CodexState {
  return { version: 1, read: {} };
}

/**
 * Corrupt/foreign state normalises safely; unknown ids are dropped
 * so a hand-edited store can never fake journal progress.
 */
export function sanitizeCodexState(
  raw: unknown,
  entries?: readonly CodexEntry[],
): CodexState {
  const state = emptyCodexState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const known = new Set(cleanEntries(entries).map((row) => row.id));
  const read = (raw as Record<string, unknown>).read;
  if (!read || typeof read !== 'object' || Array.isArray(read)) return state;
  for (const [id, at] of Object.entries(read as Record<string, unknown>)) {
    if (known.has(id) && typeof at === 'number' && Number.isFinite(at) && at > 0) {
      state.read[id] = Math.floor(at);
    }
  }
  return state;
}

export function codexProgress(
  state: unknown,
  entries?: readonly CodexEntry[],
): CodexProgress {
  const rows = cleanEntries(entries);
  const clean = sanitizeCodexState(state, rows);
  const read = Object.keys(clean.read).length;
  return {
    read,
    total: rows.length,
    unread: rows.length - read,
    percent: rows.length ? Math.round((read / rows.length) * 100) : 0,
  };
}

export function codexCategoryProgress(
  state: unknown,
  category: string,
  entries?: readonly CodexEntry[],
): CodexProgress {
  const rows = cleanEntries(entries).filter((row) => row.category === category);
  const clean = sanitizeCodexState(state, entries);
  const read = rows.filter((row) => clean.read[row.id] !== undefined).length;
  return {
    read,
    total: rows.length,
    unread: rows.length - read,
    percent: rows.length ? Math.round((read / rows.length) * 100) : 0,
  };
}

/**
 * Mark one known entry opened. Pure: returns the next state and
 * whether this was the first open; unknown ids change nothing.
 */
export function markCodexRead(
  state: unknown,
  entryId: unknown,
  entries?: readonly CodexEntry[],
  nowMs: number = Date.now(),
): { state: CodexState; newlyRead: boolean } {
  const rows = cleanEntries(entries);
  const clean = sanitizeCodexState(state, rows);
  if (typeof entryId !== 'string' || !rows.some((row) => row.id === entryId)) {
    return { state: clean, newlyRead: false };
  }
  const newlyRead = clean.read[entryId] === undefined;
  const at = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  return {
    state: {
      version: 1,
      read: { ...clean.read, [entryId]: newlyRead ? at : clean.read[entryId] },
    },
    newlyRead,
  };
}

export interface CodexTracker {
  readonly state: CodexState;
  readonly entries: readonly CodexEntry[];
  isRead: (id: string) => boolean;
  /** Returns true only the first time a known entry is opened. */
  markRead: (id: string, nowMs?: number) => boolean;
  progress: () => CodexProgress;
  categoryProgress: (category: string) => CodexProgress;
  categories: () => CodexCategory[];
  filter: (filter?: CodexFilter) => CodexEntryView[];
  unreadIds: () => string[];
}

/** Stateful convenience wrapper over the pure helpers above. */
export function createCodexTracker(
  initial?: unknown,
  entries?: readonly CodexEntry[],
): CodexTracker {
  const rows = cleanEntries(entries);
  let state = sanitizeCodexState(initial, rows);
  return {
    get state() { return state; },
    entries: Object.freeze(rows),
    isRead(id) { return state.read[id] !== undefined; },
    markRead(id, nowMs = Date.now()) {
      const result = markCodexRead(state, id, rows, nowMs);
      state = result.state;
      return result.newlyRead;
    },
    progress() { return codexProgress(state, rows); },
    categoryProgress(category) { return codexCategoryProgress(state, category, rows); },
    categories() { return codexCategories(rows, state); },
    filter(filter = {}) { return filterCodexEntries(filter, rows, state); },
    unreadIds() {
      return rows.filter((row) => state.read[row.id] === undefined).map((row) => row.id);
    },
  };
}

// ---- Persistence -----------------------------------------------------

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(
  storage: StorageLike | null | undefined,
): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadCodexState(
  storage?: StorageLike | null,
  entries?: readonly CodexEntry[],
): CodexState {
  try {
    const store = resolveStorage(storage);
    return sanitizeCodexState(
      JSON.parse(store?.getItem(CODEX_TRACKER_KEY) ?? 'null'),
      entries,
    );
  } catch {
    return emptyCodexState();
  }
}

export function saveCodexState(
  state: CodexState,
  storage?: StorageLike | null,
  entries?: readonly CodexEntry[],
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.setItem(
      CODEX_TRACKER_KEY,
      JSON.stringify(sanitizeCodexState(state, entries)),
    );
    return true;
  } catch {
    return false; // quota/private mode: read marks simply do not persist
  }
}

export function loadCodexTracker(
  storage?: StorageLike | null,
  entries?: readonly CodexEntry[],
): CodexTracker {
  return createCodexTracker(loadCodexState(storage, entries), entries);
}
