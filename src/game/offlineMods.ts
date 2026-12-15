// Platinum offline personal mods loader. Declarative tweaks only, no code.
// HARD GATE: logged-in owner + offline mode only. Never online/ranked/multiplayer.
//
// Typed port of the original shell (same format, allowlist and checksum,
// so existing .platinum-mod.json files still validate). The host
// (hostLinks.ts / HostLinksPanel) maps the settings-level tweaks onto
// PresentationSettings and reports the rest as unapplied — a mod can
// never grant stats, currency, items or Sleeve power.
export interface OfflineModTweak {
  kind: string;
  key: string;
  value: unknown;
}

export interface OfflineMod {
  format: 'platinum-offline-mod';
  version?: number;
  id?: string;
  game?: string;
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
}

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

const modBody = (m: Partial<OfflineMod> | null | undefined): string =>
  JSON.stringify([m?.format, m?.version, m?.id, m?.game, m?.ownerAccountId, m?.scope, m?.tweaks]);

export function validateOfflineMod(m: unknown, game?: string): string[] {
  const mod = (m && typeof m === 'object' ? m : null) as Partial<OfflineMod> | null;
  const e: string[] = [];
  if (!mod || mod.format !== 'platinum-offline-mod') e.push('wrong format');
  if (mod?.scope !== 'offline-personal') e.push('scope');
  if (game && mod?.game !== game) e.push('wrong game');
  if (!mod?.ownerAccountId) e.push('owner required');
  if (mod?.tweaks !== undefined && !Array.isArray(mod.tweaks)) e.push('tweaks must be a list');
  for (const t of Array.isArray(mod?.tweaks) ? mod.tweaks : []) {
    if (!t || typeof t !== 'object' || !OFFLINE_MOD_ALLOWED[t.kind]?.includes(t.key)) {
      e.push(`tweak not allowed ${String(t?.kind)}.${String(t?.key)}`);
    }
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
  if (ctx.online || ctx.ranked || ctx.mode === 'online' || ctx.mode === 'multiplayer') {
    return { applied: false, reason: 'never online', tweaks: {} };
  }
  if (!['offline', 'story', 'arcade', 'training', 'local'].includes(ctx.mode)) {
    return { applied: false, reason: 'offline only', tweaks: {} };
  }
  if (!ctx.accountId || ctx.accountId !== mod.ownerAccountId) {
    return { applied: false, reason: 'owner login required', tweaks: {} };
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
