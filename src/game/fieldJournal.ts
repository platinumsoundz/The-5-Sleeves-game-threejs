// Field Journal: one read model over the Expedition Stamp Card
// (expeditionStamps.ts) and the Spoke Relief Caravans ledger/schedule
// (spokeCaravans.ts), ported from the 3D game's field-journal.js so a
// Quests/journal panel can show both pastimes, their help text and
// their display-only reward loop without duplicating rules.
//
// Honesty boundary: the journal itself stamps nothing, records no
// caravan aid and grants nothing — visits stamp and aid records in
// the world systems that own them; this module only reads the stored
// card/ledger exactly as saved and tracks which journal entries the
// player has opened (its own small device-local store, sanitised).
// Rewards stay display-only titles: no XP, scrap credits, items or
// Sleeve power, and credits never convert to/from any paid balance.
//
// Canon: four domains (Wind/Water/Earth/Fire); Dark is a region /
// Darkness-spirit identity with domain null, never a fifth domain;
// Cipher is not a stamp, route, cargo or selectable here.
import {
  EXPEDITION_STAMPS, expeditionFeaturedStamp, expeditionStampedIds,
  expeditionTier, loadExpeditionStamps,
  type ExpeditionDomain, type ExpeditionStampKind,
} from './expeditionStamps';
import {
  caravanGrade, caravanSchedule, loadCaravanLedger, normalizeCaravanLedger,
  type CaravanDomain, type CaravanLedger, type CaravanSpoke, type CaravanStatus,
} from './spokeCaravans';
import { isUtcDateKey, utcDateKey } from './dailyLogin';

export const FIELD_JOURNAL_KEY = 'sleeves-threejs.field-journal.v1';

export const FIELD_JOURNAL_HELP = 'Field Journal — two exploration pastimes '
  + 'on the Blueprint A map. The Expedition Stamp Card stamps the Centre, '
  + 'the five spoke settlements (r2,300) and the five towers (r3,700); '
  + 'Spoke Relief Caravans carry ordinary supplies from the Centre to each '
  + 'settlement. Both reward display-only titles — no XP, scrap credits, '
  + 'items or Sleeve power, and credits never convert to a paid balance. '
  + 'Dark is a region, not a domain, and Cipher is never a stamp or a route.';

export type FieldJournalSection = 'help' | 'stamps' | 'caravans';

export interface FieldJournalEntry {
  id: string;
  section: FieldJournalSection;
  title: string;
  glyph: string;
  body: string;
  /** Stamp entries only. */
  stamped?: boolean;
  featured?: boolean;
  kind?: ExpeditionStampKind;
  domain?: ExpeditionDomain | CaravanDomain | null;
  points?: number;
  /** Caravan entries only (today's schedule row for that spoke). */
  spoke?: CaravanSpoke;
  status?: CaravanStatus;
  read: boolean;
}

/** Stable entry ids, so a hand-edited store can never fake progress. */
export const FIELD_JOURNAL_ENTRY_IDS: readonly string[] = Object.freeze([
  'help:field-journal',
  ...EXPEDITION_STAMPS.map((stamp) => `stamp:${stamp.id}`),
  'caravans:ledger',
  ...(['wind', 'water', 'earth', 'fire', 'dark'] as const)
    .map((spoke) => `caravan:${spoke}`),
]);
const KNOWN_ENTRY_IDS = new Set(FIELD_JOURNAL_ENTRY_IDS);

// Day index for the caravan schedule: whole UTC days since the epoch, so
// both games agree on "today" without a server clock.
export function caravanDayIndexForDate(date: Date | number = new Date()): number | null {
  const ms = date instanceof Date ? date.getTime() : Number(date);
  if (!Number.isFinite(ms)) return null;
  return Math.floor(ms / 86400000);
}

export function dateKeyUTCForDate(date: Date | number = new Date()): string | null {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const key = utcDateKey(d);
  return isUtcDateKey(key) ? key : null;
}

// ---- Persisted read-state (this journal's own store) ----------------

export interface FieldJournalState {
  version: 1;
  /** entryId -> epoch ms first opened. */
  read: Record<string, number>;
  lastOpenedEntryId: string | null;
}

export function emptyFieldJournalState(): FieldJournalState {
  return { version: 1, read: {}, lastOpenedEntryId: null };
}

/** Corrupt/foreign state normalises; unknown entry ids are dropped. */
export function sanitizeFieldJournalState(raw: unknown): FieldJournalState {
  const state = emptyFieldJournalState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const input = raw as Record<string, unknown>;
  const read = input.read;
  if (read && typeof read === 'object' && !Array.isArray(read)) {
    for (const [id, at] of Object.entries(read as Record<string, unknown>)) {
      if (KNOWN_ENTRY_IDS.has(id) && typeof at === 'number'
        && Number.isFinite(at) && at > 0) {
        state.read[id] = Math.floor(at);
      }
    }
  }
  if (typeof input.lastOpenedEntryId === 'string'
    && state.read[input.lastOpenedEntryId] !== undefined) {
    state.lastOpenedEntryId = input.lastOpenedEntryId;
  }
  return state;
}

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

export function loadFieldJournalState(
  storage?: StorageLike | null,
): FieldJournalState {
  try {
    const store = resolveStorage(storage);
    return sanitizeFieldJournalState(
      JSON.parse(store?.getItem(FIELD_JOURNAL_KEY) ?? 'null'),
    );
  } catch {
    return emptyFieldJournalState();
  }
}

export function saveFieldJournalState(
  state: FieldJournalState,
  storage?: StorageLike | null,
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.setItem(FIELD_JOURNAL_KEY, JSON.stringify(sanitizeFieldJournalState(state)));
    return true;
  } catch {
    return false; // quota/private mode: read marks simply do not persist
  }
}

/**
 * Mark one known entry opened. Pure: returns the next state plus
 * whether this was the first open; unknown ids change nothing.
 */
export function markFieldJournalEntryRead(
  state: FieldJournalState,
  entryId: unknown,
  nowMs: number = Date.now(),
): { state: FieldJournalState; newlyRead: boolean } {
  const clean = sanitizeFieldJournalState(state);
  if (typeof entryId !== 'string' || !KNOWN_ENTRY_IDS.has(entryId)) {
    return { state: clean, newlyRead: false };
  }
  const newlyRead = clean.read[entryId] === undefined;
  const at = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  return {
    state: {
      version: 1,
      read: { ...clean.read, [entryId]: newlyRead ? at : clean.read[entryId] },
      lastOpenedEntryId: entryId,
    },
    newlyRead,
  };
}

export interface FieldJournalProgress {
  read: number;
  total: number;
  unread: number;
  unreadEntryIds: string[];
}

export function fieldJournalProgress(
  state: FieldJournalState,
): FieldJournalProgress {
  const clean = sanitizeFieldJournalState(state);
  const unreadEntryIds = FIELD_JOURNAL_ENTRY_IDS
    .filter((id) => clean.read[id] === undefined);
  return {
    read: FIELD_JOURNAL_ENTRY_IDS.length - unreadEntryIds.length,
    total: FIELD_JOURNAL_ENTRY_IDS.length,
    unread: unreadEntryIds.length,
    unreadEntryIds,
  };
}

// ---- View model ------------------------------------------------------

export interface FieldJournalView {
  help: string;
  hostWired: boolean;
  hostNote: string;
  dateKey: string | null;
  entries: readonly FieldJournalEntry[];
  progress: FieldJournalProgress;
  stamps: {
    count: number; total: number; points: number; maxPoints: number;
    percent: number; label: string; reward: string;
    settlementsComplete: boolean; towersComplete: boolean; complete: boolean;
    featured: {
      id: string; label: string; glyph: string;
      alreadyStamped: boolean; note: string;
    } | null;
    rows: readonly {
      id: string; label: string; glyph: string; kind: ExpeditionStampKind;
      domain: ExpeditionDomain | null; points: number; stamped: boolean;
    }[];
  };
  caravans: {
    dayIndex: number | null;
    deliveries: number;
    bestScore: number;
    bestGrade: { grade: string; label: string; reward: string } | null;
    rows: readonly {
      id: string; spoke: CaravanSpoke; domain: CaravanDomain | null;
      cargoLabel: string; crates: number;
      departureHour: number; arrivalHour: number;
      status: CaravanStatus; notice: string;
    }[];
  };
  /** Display-only loop: this view can never pay anything out. */
  grants: false;
  displayOnly: true;
}

export interface FieldJournalInput {
  /** Stored stamped ids (sanitised here against the stamp catalogue). */
  stampedIds?: unknown;
  /** Stored caravan ledger (sanitised via normalizeCaravanLedger). */
  ledger?: unknown;
  /** This journal's read-state (sanitised here). */
  journalState?: unknown;
  date?: Date | number;
  /**
   * True only once the host confirms live stamping/aid recording is
   * wired to the same stores this journal reads. Defaults false so
   * the copy never overclaims.
   */
  hostWired?: boolean;
}

/** Pure view model over the stored stamp card + caravan ledger. */
export function fieldJournalView(input: FieldJournalInput = {}): FieldJournalView {
  const date = input.date ?? new Date();
  const tier = expeditionTier(input.stampedIds);
  const stamped = new Set(
    Array.isArray(input.stampedIds)
      ? input.stampedIds.filter(
        (id): id is string => typeof id === 'string'
          && EXPEDITION_STAMPS.some((stamp) => stamp.id === id),
      )
      : [],
  );
  const dateKey = dateKeyUTCForDate(date);
  const featured = dateKey ? expeditionFeaturedStamp(dateKey) : null;
  const dayIndex = caravanDayIndexForDate(date);
  const schedule = dayIndex === null ? [] : (caravanSchedule(dayIndex) ?? []);
  const ledger: CaravanLedger = normalizeCaravanLedger(input.ledger);
  const journal = sanitizeFieldJournalState(input.journalState);
  const hostWired = input.hostWired === true;

  const entries: FieldJournalEntry[] = [
    {
      id: 'help:field-journal', section: 'help', glyph: '❖',
      title: 'How the Field Journal works', body: FIELD_JOURNAL_HELP,
      read: journal.read['help:field-journal'] !== undefined,
    },
    ...EXPEDITION_STAMPS.map((stamp): FieldJournalEntry => ({
      id: `stamp:${stamp.id}`,
      section: 'stamps',
      title: stamp.label,
      glyph: stamp.glyph,
      kind: stamp.kind,
      domain: stamp.domain,
      points: stamp.points,
      stamped: stamped.has(stamp.id),
      featured: featured?.id === stamp.id,
      body: stamped.has(stamp.id)
        ? `Stamped. ${stamp.points} display points on the card — titles only, no power.`
        : featured?.id === stamp.id
          ? 'Featured today — a suggested walk, no bonus. Visit in the world to stamp it.'
          : 'Not stamped yet. Visit in the world to stamp it; the journal cannot stamp for you.',
      read: journal.read[`stamp:${stamp.id}`] !== undefined,
    })),
    {
      id: 'caravans:ledger', section: 'caravans', glyph: '♜',
      title: 'Relief caravan ledger',
      body: ledger.deliveries > 0
        ? `${ledger.deliveries} recorded ${ledger.deliveries === 1 ? 'delivery' : 'deliveries'}`
          + ` · best score ${ledger.bestScore}`
          + (ledger.bestScore > 0 ? ` (${caravanGrade(ledger.bestScore).label})` : '')
          + '. Display-only titles; aid records in the world, never from this page.'
        : 'No caravan aid recorded yet. Aid records in the world beside a caravan; '
          + 'this page only reads the ledger. Display-only titles, no credits or power.',
      read: journal.read['caravans:ledger'] !== undefined,
    },
    ...schedule.map((entry): FieldJournalEntry => ({
      id: `caravan:${entry.spoke}`,
      section: 'caravans',
      title: `${entry.spoke.charAt(0).toUpperCase()}${entry.spoke.slice(1)} relief caravan`,
      glyph: '➤',
      spoke: entry.spoke,
      domain: entry.domain,
      status: entry.status,
      body: `${entry.notice} ${entry.crates} crates · departs ${String(entry.departureHour).padStart(2, '0')}:00 UTC`
        + ` · arrives ${String(entry.arrivalHour).padStart(2, '0')}:00 UTC · ${entry.status}.`,
      read: journal.read[`caravan:${entry.spoke}`] !== undefined,
    })),
  ];

  return Object.freeze({
    help: FIELD_JOURNAL_HELP,
    hostWired,
    hostNote: hostWired
      ? 'Visits stamp and caravan aid records as you travel; this journal '
        + 'reads the same stored card and ledger and grants nothing itself.'
      : 'Preview: this journal reads your stored stamp card and caravan '
        + 'ledger exactly as saved on this device. It cannot stamp a visit '
        + 'or record caravan aid from this page, and it grants nothing.',
    dateKey,
    entries: Object.freeze(entries.map((entry) => Object.freeze(entry))),
    progress: fieldJournalProgress(journal),
    stamps: Object.freeze({
      count: tier.count, total: tier.total, points: tier.points,
      maxPoints: tier.maxPoints, percent: tier.percent,
      label: tier.label, reward: tier.reward,
      settlementsComplete: tier.settlementsComplete,
      towersComplete: tier.towersComplete, complete: tier.complete,
      featured: featured ? Object.freeze({
        id: featured.id, label: featured.label, glyph: featured.glyph,
        alreadyStamped: stamped.has(featured.id),
        note: 'Featured today — a suggested walk, no bonus.',
      }) : null,
      rows: Object.freeze(EXPEDITION_STAMPS.map((stamp) => Object.freeze({
        id: stamp.id, label: stamp.label, glyph: stamp.glyph,
        kind: stamp.kind, domain: stamp.domain, points: stamp.points,
        stamped: stamped.has(stamp.id),
      }))),
    }),
    caravans: Object.freeze({
      dayIndex,
      deliveries: ledger.deliveries,
      bestScore: ledger.bestScore,
      bestGrade: ledger.bestScore > 0 ? caravanGrade(ledger.bestScore) : null,
      rows: Object.freeze(schedule.map((entry) => Object.freeze({
        id: entry.id, spoke: entry.spoke, domain: entry.domain,
        cargoLabel: entry.cargoLabel, crates: entry.crates,
        departureHour: entry.departureHour, arrivalHour: entry.arrivalHour,
        status: entry.status, notice: entry.notice,
      }))),
    }),
    grants: false as const,
    displayOnly: true as const,
  });
}

/** Load the stored card, ledger and read-state and build the view. */
export function loadFieldJournal(
  storage?: StorageLike | null,
  options: { date?: Date | number; hostWired?: boolean } = {},
): FieldJournalView {
  const store = resolveStorage(storage);
  return fieldJournalView({
    stampedIds: expeditionStampedIds(loadExpeditionStamps(store)),
    ledger: loadCaravanLedger(store),
    journalState: loadFieldJournalState(store),
    date: options.date,
    hostWired: options.hostWired,
  });
}
