// Host links: the wiring layer for three previously orphaned modules —
// cloudSaveBridge.ts (cross-game progression bundle), spokeCaravans.ts
// (relief caravan schedule/ledger) and offlineMods.ts (personal mods).
// Pure logic only; HostLinksPanel.tsx renders it and App owns settings.
//
// Honesty rules carried over from those modules:
// - Cloud: there is NO backend/endpoint/account. The bundle is a file the
//   player moves themselves; import merges monotonically into a
//   display-only record and grants no currency/items/stats.
// - Caravans: aid rewards are display-only titles in the ledger. Claiming
//   requires being in Story mode after the caravan has arrived, once per
//   spoke per UTC day; there is no world caravan entity to escort yet.
// - Mods: offline + owner-id match only, declarative settings tweaks.
//   There is no Sanctuary account wired into this build, so the owner id
//   is typed by the player and matched against the mod file — it is a
//   personal-file guard, not authentication. Tweaks with no settings
//   equivalent are reported unapplied, never silently dropped.
import {
  exportCrossGameBundle, importCrossGameBundle, mergeProgression,
  sanitizeProgression, type CrossGameProgression,
} from './cloudSaveBridge';
import {
  caravanAt, caravanSchedule, loadCaravanLedger, recordCaravanAid,
  saveCaravanLedger, type CaravanAt, type CaravanLedger, type CaravanSpoke,
} from './spokeCaravans';
import {
  applyOfflineMod, createOfflineMod, type OfflineModTweak,
} from './offlineMods';
import type { PresentationSettings } from './presentation';

export const CROSS_GAME_KEY = 'sleeves-threejs.cross-game-progression.v1';
export const OFFLINE_MOD_GAME_ID = 'the-5-sleeves-threejs';

export interface HostStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadCrossGameProgression(
  storage: HostStorage = localStorage,
): CrossGameProgression {
  try {
    const raw = storage.getItem(CROSS_GAME_KEY);
    return sanitizeProgression(raw === null ? null : JSON.parse(raw));
  } catch {
    return sanitizeProgression(null);
  }
}

export function saveCrossGameProgression(
  progression: CrossGameProgression,
  storage: HostStorage = localStorage,
): boolean {
  try {
    storage.setItem(CROSS_GAME_KEY, JSON.stringify(sanitizeProgression(progression)));
    return true;
  } catch {
    return false;
  }
}

/** Snapshot this device's real records into a progression record. */
export function progressionFromRecords(input: {
  level: number;
  experience: number;
  achievementIds: readonly string[];
  completedQuestIds?: readonly string[];
  unlockedAbilityIds?: readonly string[];
  counters?: Record<string, number>;
}): CrossGameProgression {
  const achievements: Record<string, number> = {};
  for (const id of input.achievementIds) achievements[id] = 0; // time unknown
  return sanitizeProgression({
    level: input.level,
    experience: input.experience,
    achievements,
    completedQuests: [...(input.completedQuestIds ?? [])],
    unlockedAbilities: [...(input.unlockedAbilityIds ?? [])],
    codexUnlocked: [],
    counters: input.counters ?? {},
  });
}

export function exportProgressionBundle(progression: CrossGameProgression): string {
  return exportCrossGameBundle(progression, 'threejs');
}

export type ProgressionImportResult =
  | { ok: true; progression: CrossGameProgression; sourceGame: string }
  | { ok: false; error: string };

/** Import + monotonic merge into the stored display record. */
export function importProgressionBundle(
  text: string,
  local: CrossGameProgression,
): ProgressionImportResult {
  const result = importCrossGameBundle(text);
  if (!result.ok) return { ok: false, error: result.error };
  return {
    ok: true,
    progression: mergeProgression(local, result.bundle.progression),
    sourceGame: result.bundle.sourceGame,
  };
}

// ---- Spoke relief caravans ---------------------------------------------
export function caravanDayIndex(now: Date = new Date()): number {
  return Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000);
}

export function caravanHourUtc(now: Date = new Date()): number {
  return now.getUTCHours() + now.getUTCMinutes() / 60;
}

export function todaysCaravans(now: Date = new Date()): CaravanAt[] {
  const day = caravanDayIndex(now);
  const hour = caravanHourUtc(now);
  return (caravanSchedule(day) ?? [])
    .map((entry) => caravanAt(day, entry.spoke, hour))
    .filter((entry): entry is CaravanAt => entry !== null);
}

export type CaravanClaimResult =
  | { ok: true; ledger: CaravanLedger; message: string }
  | { ok: false; message: string };

/**
 * Record today's aid for one spoke. Story mode only, after arrival,
 * once per spoke per day (ledger-enforced). Reward is the display-only
 * title from spokeCaravans.ts — no currency, items or stats.
 */
export function claimCaravanAid(input: {
  spoke: CaravanSpoke;
  mode: string;
  now?: Date;
  storage?: HostStorage;
}): CaravanClaimResult {
  const now = input.now ?? new Date();
  const storage = input.storage ?? localStorage;
  if (input.mode !== 'story') {
    return { ok: false, message: 'Caravan aid is recorded in Story mode — head out on the spoke road first.' };
  }
  const day = caravanDayIndex(now);
  const at = caravanAt(day, input.spoke, caravanHourUtc(now));
  if (!at) return { ok: false, message: 'No caravan on that spoke today.' };
  if (at.state === 'held') return { ok: false, message: at.notice };
  if (at.state !== 'arrived') {
    return {
      ok: false,
      message: `${at.spoke[0].toUpperCase() + at.spoke.slice(1)} caravan ${at.state === 'scheduled' ? `departs ${String(at.departureHour).padStart(2, '0')}:00 UTC` : 'is still on the road'} — aid can be recorded after ${String(at.arrivalHour).padStart(2, '0')}:00 UTC.`,
    };
  }
  const ledger = loadCaravanLedger(storage);
  if (ledger.lastDayBySpoke[input.spoke] === day) {
    return { ok: false, message: `${at.spoke[0].toUpperCase() + at.spoke.slice(1)} caravan aid already recorded today.` };
  }
  const minutesLate = Math.min(720, Math.max(0,
    Math.round((caravanHourUtc(now) - at.arrivalHour) * 60)));
  const recorded = recordCaravanAid(ledger, {
    dayIndex: day,
    spoke: input.spoke,
    cratesDelivered: at.crates,
    cratesIntact: Math.max(0, at.crates - at.hazardSeverity),
    minutesLate,
  });
  if (!recorded) return { ok: false, message: 'That delivery could not be recorded.' };
  saveCaravanLedger(storage, recorded.state);
  return {
    ok: true,
    ledger: recorded.state,
    message: `${at.spoke[0].toUpperCase() + at.spoke.slice(1)} relief delivered: ${recorded.result.cratesIntact}/${at.crates} crates intact · grade ${recorded.result.grade} · ${recorded.result.reward}.`,
  };
}

// ---- Offline personal mods ---------------------------------------------
const clamp = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value)) : null;

export interface ModApplyResult {
  ok: boolean;
  message: string;
  settings: PresentationSettings;
  applied: string[];
  unapplied: string[];
}

/**
 * Validate + apply a mod file's settings-level tweaks. Everything else
 * (palette, weather, difficulty scales, camera…) has no settings field
 * in this build and is reported unapplied rather than faked.
 */
export function applyModToSettings(input: {
  modText: string;
  ownerAccountId: string;
  mode: string;
  settings: PresentationSettings;
}): ModApplyResult {
  const fail = (message: string): ModApplyResult => ({
    ok: false, message, settings: input.settings, applied: [], unapplied: [],
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.modText);
  } catch {
    return fail('That mod file is not valid JSON.');
  }
  const result = applyOfflineMod(parsed, {
    accountId: input.ownerAccountId.trim() || null,
    mode: input.mode === 'menu' ? 'offline' : input.mode,
    online: false,
    ranked: false,
  }, OFFLINE_MOD_GAME_ID);
  if (!result.applied) return fail(`Mod not applied: ${result.reason}.`);

  const next: PresentationSettings = { ...input.settings };
  const applied: string[] = [];
  const unapplied: string[] = [];
  for (const [key, value] of Object.entries(result.tweaks)) {
    switch (key) {
      case 'hud.scale': {
        const v = clamp(value, 0.8, 1.3);
        if (v === null) { unapplied.push(key); break; }
        next.touchScale = v; applied.push(key); break;
      }
      case 'hud.opacity': {
        const v = clamp(value, 0.4, 1);
        if (v === null) { unapplied.push(key); break; }
        next.touchOpacity = v; applied.push(key); break;
      }
      case 'bgm.volume': {
        const v = clamp(value, 0, 1);
        if (v === null) { unapplied.push(key); break; }
        next.musicVolume = v; applied.push(key); break;
      }
      case 'controls.sensitivity': {
        const v = clamp(value, 0.4, 2.2);
        if (v === null) { unapplied.push(key); break; }
        next.cameraSensitivity = v; applied.push(key); break;
      }
      case 'accessibility.highContrast':
        if (typeof value !== 'boolean') { unapplied.push(key); break; }
        next.highContrast = value; applied.push(key); break;
      case 'accessibility.reducedMotion':
        if (typeof value !== 'boolean') { unapplied.push(key); break; }
        next.reducedMotion = value ? 'on' : 'off'; applied.push(key); break;
      case 'accessibility.textScale': {
        const v = clamp(value, 0.5, 2);
        if (v === null) { unapplied.push(key); break; }
        next.textSize = v >= 1.4 ? 'extra-large' : v >= 1.15 ? 'large' : 'normal';
        applied.push(key); break;
      }
      default:
        unapplied.push(key);
    }
  }
  return {
    ok: true,
    message: `Offline mod applied (${applied.length} setting${applied.length === 1 ? '' : 's'}`
      + `${unapplied.length ? `; ${unapplied.length} tweak${unapplied.length === 1 ? '' : 's'} have no equivalent in this build: ${unapplied.join(', ')}` : ''}).`,
    settings: next,
    applied,
    unapplied,
  };
}

/** Export the current settings-level tweaks as a personal mod file. */
export function exportSettingsMod(input: {
  ownerAccountId: string;
  settings: PresentationSettings;
}): string {
  const tweaks: OfflineModTweak[] = [
    { kind: 'hud', key: 'scale', value: input.settings.touchScale },
    { kind: 'hud', key: 'opacity', value: input.settings.touchOpacity },
    { kind: 'bgm', key: 'volume', value: input.settings.musicVolume },
    { kind: 'controls', key: 'sensitivity', value: input.settings.cameraSensitivity },
    { kind: 'accessibility', key: 'highContrast', value: input.settings.highContrast },
    {
      kind: 'accessibility', key: 'reducedMotion',
      value: input.settings.reducedMotion === 'on',
    },
    {
      kind: 'accessibility', key: 'textScale',
      value: input.settings.textSize === 'extra-large' ? 1.5
        : input.settings.textSize === 'large' ? 1.25 : 1,
    },
  ];
  return JSON.stringify(createOfflineMod({
    id: 'my-settings',
    game: OFFLINE_MOD_GAME_ID,
    ownerAccountId: input.ownerAccountId.trim(),
    tweaks,
  }), null, 2);
}
