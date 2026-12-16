// Legacy 3D donor save import (2026-12-16 parity audit): the donor
// exports `the-5-sleeves-3d-save-bundle` with nested v13 story state;
// Three.js previously rejected it, stranding donor progress at
// retirement. This pure converter accepts that bundle and maps the
// newest slot to Three's flat legacy story shape (which unifiedStore
// then migrates). Conservative by design: level/cash/quest counts and
// region carry over; nothing is granted that the donor save did not
// record, Dark/Cipher identities are never imported as selectable,
// and malformed/future bundles are rejected, never partially applied.
export const LEGACY_3D_BUNDLE_FORMAT = 'the-5-sleeves-3d-save-bundle';
export const LEGACY_3D_MAX_SAVE_VERSION = 13;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export interface Legacy3dConversion {
  ok: boolean;
  reason?: string;
  /** Flat legacy story save for `five_sleeves_story_save_v2`. */
  story?: Record<string, unknown>;
  slotId?: string;
  completedQuests?: number;
}

export function convertLegacy3dBundle(input: unknown): Legacy3dConversion {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    try { parsed = JSON.parse(input); } catch { return { ok: false, reason: 'invalid-json' }; }
  }
  if (!isRecord(parsed) || parsed.format !== LEGACY_3D_BUNDLE_FORMAT
    || parsed.game !== 'the-5-sleeves-3d') {
    return { ok: false, reason: 'wrong-format' };
  }
  if (whole(parsed.version) > 1) return { ok: false, reason: 'future-bundle-version' };
  const slots = Array.isArray(parsed.slots) ? parsed.slots.filter(isRecord) : [];
  const candidates = slots
    .filter((s) => isRecord(s.state) && !s.deletedAt)
    .sort((a, b) => whole(b.updatedAt) - whole(a.updatedAt));
  const slot = candidates[0];
  if (!slot) return { ok: false, reason: 'no-save-slots' };
  const state = slot.state as Record<string, unknown>;
  if (whole(state.version) > LEGACY_3D_MAX_SAVE_VERSION) {
    return { ok: false, reason: 'future-save-version' };
  }
  const progression = isRecord(state.progression) ? state.progression : {};
  const quests = isRecord(state.quests) ? state.quests : {};
  const location = isRecord(state.location) ? state.location : {};
  const completed = Array.isArray(quests.completed)
    ? quests.completed.filter((q) => typeof q === 'string').slice(0, 200) : [];
  const region = typeof location.region === 'string'
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(location.region)
    ? location.region : 'centre';
  return {
    ok: true,
    slotId: typeof slot.id === 'string' ? slot.id : undefined,
    completedQuests: completed.length,
    story: {
      level: Math.max(1, whole(progression.level)),
      coins: whole(progression.cash),
      xp: whole(progression.xp),
      zoneId: region,
      completedQuests: completed,
      importedFrom: 'the-5-sleeves-3d',
      savedAt: whole(state.savedAt) || whole(slot.updatedAt),
    },
  };
}
