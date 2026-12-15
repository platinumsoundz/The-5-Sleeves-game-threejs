// Platinum offline personal mods loader. Declarative tweaks only, no code.
// HARD GATE: logged-in owner + offline mode only. Never online/ranked/multiplayer.
//
// Typed port of the original shell (same format, allowlist and checksum,
// so existing .platinum-mod.json files still validate). The host
// (hostLinks.ts / HostLinksPanel) maps the settings-level tweaks onto
// PresentationSettings as a TRANSIENT overlay (snapshot-restored when
// the gate closes, stripped before settings are persisted — see
// presentation.ts persistableSettings) and reports the rest as
// unapplied — a mod can never grant stats, currency, items or Sleeve
// power. Studio exports game:'threejs'; this host's own id is
// 'the-5-sleeves-threejs' — both name this game, every other game id
// is refused. Value rules mirror Studio KEY_RULES exactly.
export interface OfflineModTweak {
  kind: string;
  key: string;
  value: unknown;
}

export interface OfflineMod {
  format: 'platinum-offline-mod';
  version?: number;
  id?: string;
  name?: string;
  game?: string;
  createdAt?: string;
  ownerAccountId?: string;
  scope?: string;
  tweaks?: OfflineModTweak[];
  checksum?: string;
}

export interface OfflineModContext {
  accountId?: string | null;
  mode: string;
  online?: boolean;
  ranked?: boolean;
  multiplayer?: boolean;
}

export const STUDIO_MOD_GAME_ID = 'threejs';
export const HOST_MOD_GAME_ID = 'the-5-sleeves-threejs';
const GAME_ID_ALIASES: Readonly<Record<string, readonly string[]>> = {
  [HOST_MOD_GAME_ID]: [HOST_MOD_GAME_ID, STUDIO_MOD_GAME_ID],
  [STUDIO_MOD_GAME_ID]: [HOST_MOD_GAME_ID, STUDIO_MOD_GAME_ID],
};

export function modChecksum(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0');
}

export const OFFLINE_MOD_ALLOWED: Readonly<Record<string, readonly string[]>> = Object.freeze({
  palette: ['accent', 'hudTint', 'skyTint'],
  hud: ['scale', 'opacity'],
  bgm: ['menuTrack', 'gameplayTrack', 'volume'],
  difficulty: ['enemyHealthScale', 'enemyDamageScale', 'playerDamageScale'],
  weather: ['preferred', 'disastersEnabled'],
  cosmetic: ['outfitTint', 'trail', 'title'],
  controls: ['sensitivity', 'deadzone'],
  camera: ['fov', 'distance'],
  accessibility: ['highContrast', 'reducedMotion', 'textScale'],
});

type ValueRule =
  | { type: 'color' } | { type: 'slug' } | { type: 'boolean' }
  | { type: 'text'; maxLength: number }
  | { type: 'number'; min: number; max: number };
// Mirror of Platinum Studio KEY_RULES (src/engine/offlineMods.ts).
export const OFFLINE_MOD_VALUE_RULES: Readonly<Record<string, Readonly<Record<string, ValueRule>>>> = Object.freeze({
  palette: { accent: { type: 'color' }, hudTint: { type: 'color' }, skyTint: { type: 'color' } },
  hud: { scale: { type: 'number', min: 0.5, max: 1.5 }, opacity: { type: 'number', min: 0, max: 1 } },
  bgm: { menuTrack: { type: 'slug' }, gameplayTrack: { type: 'slug' }, volume: { type: 'number', min: 0, max: 1 } },
  difficulty: {
    enemyHealthScale: { type: 'number', min: 0.25, max: 3 },
    enemyDamageScale: { type: 'number', min: 0.25, max: 3 },
    playerDamageScale: { type: 'number', min: 0.25, max: 3 },
  },
  weather: { preferred: { type: 'slug' }, disastersEnabled: { type: 'boolean' } },
  cosmetic: { outfitTint: { type: 'color' }, trail: { type: 'slug' }, title: { type: 'text', maxLength: 40 } },
  controls: { sensitivity: { type: 'number', min: 0.1, max: 3 }, deadzone: { type: 'number', min: 0, max: 0.5 } },
  camera: { fov: { type: 'number', min: 30, max: 120 }, distance: { type: 'number', min: 1, max: 60 } },
  accessibility: {
    highContrast: { type: 'boolean' }, reducedMotion: { type: 'boolean' },
    textScale: { type: 'number', min: 0.75, max: 1.5 },
  },
});
const COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const FORBIDDEN = /script|eval|function|https?:|url|token|password|rank|online|multiplayer|currency|credits|unlock|achievement|inventory/i;
const MOD_FIELDS = ['format', 'version', 'id', 'name', 'game', 'ownerAccountId', 'scope', 'createdAt', 'tweaks', 'checksum'];

function checkTweakValue(kind: string, key: string, value: unknown, e: string[]): void {
  const rule = OFFLINE_MOD_VALUE_RULES[kind]?.[key];
  if (!rule) return; // allowlist error already recorded
  const label = `${kind}.${key}`;
  if (typeof value === 'string' && FORBIDDEN.test(value)) e.push(`forbidden content in tweak ${label}`);
  switch (rule.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) e.push(`${label} must be a finite number`);
      else if (value < rule.min || value > rule.max) e.push(`${label} out of range ${rule.min}-${rule.max}`);
      break;
    case 'boolean':
      if (typeof value !== 'boolean') e.push(`${label} must be true or false`);
      break;
    case 'color':
      if (typeof value !== 'string' || !COLOR.test(value)) e.push(`${label} must be a hex colour`);
      break;
    case 'slug':
      if (typeof value !== 'string' || !SLUG.test(value)) e.push(`${label} must be a simple id`);
      break;
    case 'text':
      if (typeof value !== 'string' || value.length > rule.maxLength) e.push(`${label} must be text up to ${rule.maxLength} characters`);
      break;
  }
}

const modBody = (m: Partial<OfflineMod> | null | undefined): string =>
  JSON.stringify([m?.format, m?.version, m?.id, m?.game, m?.ownerAccountId, m?.scope, m?.tweaks]);

export function validateOfflineMod(m: unknown, game?: string): string[] {
  const mod = (m && typeof m === 'object' ? m : null) as Partial<OfflineMod> | null;
  const e: string[] = [];
  if (!mod || mod.format !== 'platinum-offline-mod') e.push('wrong format');
  if (mod) {
    for (const field of Object.keys(mod)) {
      if (!MOD_FIELDS.includes(field)) e.push(`unknown field ${field}`);
    }
  }
  if (mod?.scope !== 'offline-personal') e.push('scope');
  if (game && !(GAME_ID_ALIASES[game] ?? [game]).includes(mod?.game ?? '')) e.push('wrong game');
  if (!mod?.ownerAccountId) e.push('owner required');
  if (mod?.tweaks !== undefined && !Array.isArray(mod.tweaks)) e.push('tweaks must be a list');
  const seen = new Set<string>();
  for (const t of Array.isArray(mod?.tweaks) ? mod.tweaks : []) {
    if (!t || typeof t !== 'object' || !OFFLINE_MOD_ALLOWED[t.kind]?.includes(t.key)) {
      e.push(`tweak not allowed ${String(t?.kind)}.${String(t?.key)}`);
      continue;
    }
    const label = `${t.kind}.${t.key}`;
    if (seen.has(label)) e.push(`duplicate tweak ${label}`);
    seen.add(label);
    checkTweakValue(t.kind, t.key, t.value, e);
  }
  if (mod?.checksum !== modChecksum(modBody(mod))) e.push('checksum');
  return e;
}

export function applyOfflineMod(
  m: unknown,
  ctx: OfflineModContext,
  game?: string,
): { applied: boolean; reason: string; tweaks: Record<string, unknown> } {
  const errs = validateOfflineMod(m, game);
  if (errs.length) return { applied: false, reason: errs[0], tweaks: {} };
  const mod = m as OfflineMod;
  if (ctx.online || ctx.ranked || ctx.multiplayer
    || ctx.mode === 'online' || ctx.mode === 'multiplayer' || ctx.mode === 'ranked') {
    return { applied: false, reason: 'never online/ranked/multiplayer', tweaks: {} };
  }
  if (!['offline', 'story', 'arcade', 'training', 'local'].includes(ctx.mode)) {
    return { applied: false, reason: 'offline only', tweaks: {} };
  }
  if (!ctx.accountId || ctx.accountId === 'guest') {
    return { applied: false, reason: 'guest cannot apply mods; owner login required', tweaks: {} };
  }
  if (ctx.accountId !== mod.ownerAccountId) {
    return { applied: false, reason: 'mod belongs to another account', tweaks: {} };
  }
  const tweaks: Record<string, unknown> = {};
  for (const t of mod.tweaks ?? []) tweaks[`${t.kind}.${t.key}`] = t.value;
  return { applied: true, reason: 'offline personal mod', tweaks };
}

/** Build a valid mod file for this game (owner exports their own tweaks). */
export function createOfflineMod(input: {
  id: string;
  game: string;
  ownerAccountId: string;
  tweaks: OfflineModTweak[];
  version?: number;
}): OfflineMod {
  const mod: OfflineMod = {
    format: 'platinum-offline-mod',
    version: input.version ?? 1,
    id: input.id,
    game: input.game,
    ownerAccountId: input.ownerAccountId,
    scope: 'offline-personal',
    tweaks: input.tweaks,
  };
  mod.checksum = modChecksum(modBody(mod));
  return mod;
}
