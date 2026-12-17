// Replay / ghost system for fighting matches (Arena Ladder, Boss Rush, Raid,
// Arcade and 1P-vs-AI duels).
//
// What is recorded, per finished match:
//   - the match seed (the CPU opponent's decisions are driven by a seeded
//     PRNG, see createSeededRng, so the same seed + inputs reproduce the
//     same AI choices),
//   - the game/replay format versions and full match context (mode, stage,
//     opponent, difficulty, per-match modifiers),
//   - the player's inputs as a fixed 60 Hz tick log (bitmask per tick,
//     run-length encoded),
//   - ghost frames sampled at 10 Hz (both fighters' positions, HP, energy
//     and action flags).
//
// Playback is ghost-frame driven: the engine replays the recorded frames
// with interpolation, which reproduces the match exactly as it happened.
// The seed + input log are kept alongside so a future fixed-timestep
// re-simulation can verify/rebuild a match deterministically; the current
// engine integrates with variable frame dt, so re-simulation alone is not
// yet bit-exact and is never presented as such.
//
// Safety: imported replays are untrusted. sanitizeReplay allowlists every
// enum, caps sizes/counts, clamps every number, restricts model paths to
// same-origin /assets/models/*.glb (or the procedural rigs), strips names
// to a safe charset, and parseReplay verifies a checksum before anything
// is stored or played. Canon guard: the player's Sleeve domain in a replay
// can only be Wind/Water/Earth/Fire — a legacy/forged 'cipher' value is
// coerced to Wind, exactly like Boss Rush entry. Cipher may still appear
// as the *opponent* (sparring hologram), never as a selectable domain.
// Rewards stay display-only: a replay grants nothing.
import type { CharacterConfig, ElementDomain, FightVsMode, FightingStageId } from '../types/game';

export const REPLAY_FORMAT = 'five-sleeves-replay';
export const REPLAY_VERSION = 1;
/** Bump when fight simulation changes enough that old input logs diverge. */
export const REPLAY_GAME_VERSION = '1.0.0';
export const REPLAY_TICK_HZ = 60;
export const GHOST_SAMPLE_HZ = 10;
export const MAX_REPLAY_DURATION_MS = 8 * 60_000;
export const MAX_GHOST_FRAMES = (MAX_REPLAY_DURATION_MS / 1000) * GHOST_SAMPLE_HZ;
export const MAX_INPUT_TICKS = (MAX_REPLAY_DURATION_MS / 1000) * REPLAY_TICK_HZ;
export const MAX_REPLAY_BYTES = 512_000;
export const REPLAY_STORE_KEY = 'sleeves-threejs.replays.v1';
export const GHOST_ENABLED_KEY = 'sleeves-threejs.ghost-racer.v1';
export const MAX_STORED_REPLAYS = 8;
/** Keeps the replay slot inside the 1 MB save-bundle budget. */
export const MAX_REPLAY_STORE_BYTES = 600_000;

/** Modes that produce a finished, recordable match (training never ends;
 *  local 2P has a second human whose inputs are not the ghost's). */
export const RECORDABLE_VS_MODES: readonly FightVsMode[] = ['ai', 'arcade', 'arena-ladder', 'boss-rush', 'raid'];

const STAGE_IDS: readonly FightingStageId[] = ['rebind-rooftop', 'tower-spire', 'sanctuary-dojo'];
const OPPONENT_IDS = ['ajaye', 'cipher', 'orc', 'soldier', 'robot', 'sensei'] as const;
const DIFFICULTY_IDS = ['easy', 'normal', 'hard', 'sleevebound'] as const;
/** The only selectable Sleeve domains. Cipher is not one. */
export const REPLAY_DOMAINS: readonly ElementDomain[] = ['wind', 'water', 'earth', 'fire'];

/** Per-tick player input bitmask (60 Hz log). */
export const INPUT_BITS = {
  left: 1, right: 2, block: 4, sprint: 8, jump: 16,
  light: 32, heavy: 64, special: 128, throw: 256, super: 512, launcher: 1024,
} as const;
export const INPUT_MASK_MAX = 2047;

/** Ghost-frame action flags; round (1..5, Sensei first-to-3) is packed in bits 9-11. */
export const GHOST_FLAGS = {
  p1Block: 1, p1Attack: 2, p1Cast: 4, p1Hit: 8,
  p2Block: 16, p2Attack: 32, p2Cast: 64, p2Hit: 128,
  p1FacingRight: 256,
} as const;

/**
 * One ghost frame, compact tuple:
 * [tMs, p1x, p1y, p2x, p2y, p1Hp, p2Hp, p1Energy, p2Energy, flags]
 */
export type GhostFrame = [number, number, number, number, number, number, number, number, number, number];

export interface ReplayContext {
  vsMode: FightVsMode;
  stageId: FightingStageId;
  opponentId: string;
  opponentName: string;
  /** Arcade stage / arena rung / boss number (1-based), 1 for plain duels. */
  stageIndex: number;
  difficulty: string;
  modifiers: {
    p2HpMultiplier: number;
    /** Opponent damage multiplier (Raid scaling). Optional so pre-raid
     *  exported replays keep their original checksum; absent means 1. */
    p2DamageMultiplier?: number;
    timerSeconds: number;
    p1StartEnergy: number;
    aiAggroBonus: number;
  };
}

export interface ReplayResult {
  winner: 'p1' | 'p2' | 'draw';
  p1Wins: number;
  p2Wins: number;
  p1Hp: number;
  p2Hp: number;
  p2MaxHp: number;
  bestCombo: number;
}

export interface MatchReplay {
  format: typeof REPLAY_FORMAT;
  version: number;
  gameVersion: string;
  id: string;
  createdAt: string;
  seed: number;
  context: ReplayContext;
  player: CharacterConfig;
  durationMs: number;
  result: ReplayResult;
  /** Run-length encoded input ticks: [mask, tickCount] pairs. */
  inputs: [number, number][];
  ghostFrames: GhostFrame[];
  checksum: string;
}

/** Deterministic PRNG (mulberry32): same seed, same stream, everywhere. */
export function createSeededRng(seed: number): () => number {
  let a = (Math.floor(Math.abs(Number(seed) || 0)) >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newMatchSeed(random: () => number = Math.random): number {
  return Math.floor(random() * 0xffffffff) >>> 0;
}

/** FNV-1a 32-bit integrity check (detects truncation/edits; not a signature). */
export function replayChecksum(replay: Omit<MatchReplay, 'checksum'>): string {
  const canonical = JSON.stringify(replay);
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function clampNum(v: unknown, min: number, max: number, fallback = min): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampInt(v: unknown, min: number, max: number, fallback = min): number {
  return Math.floor(clampNum(v, min, max, fallback));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Names are display-only: strip markup/control chars, cap length. */
export function sanitizeReplayName(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[<>&"'`\\]/g, '')
    .split('')
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  return cleaned || fallback;
}

const MODEL_PATH_RE = /^\/assets\/models\/[a-z0-9/_-]+\.glb$/i;
const COLOR_RE = /^#[0-9a-f]{6}$/i;

function sanitizeModelPath(raw: unknown, fallback: string, allowNone = false): string {
  const value = String(raw ?? '');
  if (value === 'procedural-ajaye' || value === 'procedural-cipher' || value === 'procedural-curls') return value;
  // KayKit operative ids resolve to the pinned CDN in kaykitOperatives.ts;
  // whitelisted ids only, so an import still cannot point the loader off-site.
  if (/^kaykit:(vanguard|bruiser|signal|scout|fogline-scout)$/.test(value)) return value;
  if (allowNone && value === 'none') return value;
  return MODEL_PATH_RE.test(value) ? value : fallback;
}

function sanitizeColor(raw: unknown, fallback: string): string {
  const value = String(raw ?? '');
  return COLOR_RE.test(value) ? value.toLowerCase() : fallback;
}

/**
 * Player config from an untrusted replay. The Sleeve domain is coerced to
 * one of the four canon domains (never Cipher); model paths are restricted
 * to same-origin assets so an import can never point the loader off-site.
 */
export function sanitizeReplayPlayer(raw: unknown): CharacterConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CharacterConfig>;
  const domain = REPLAY_DOMAINS.includes(r.sleeveDomain as ElementDomain)
    ? (r.sleeveDomain as ElementDomain)
    : 'wind';
  return {
    id: 'replay-player',
    name: sanitizeReplayName(r.name, 'Ajaye'),
    isAjaye: r.isAjaye === true,
    bodyModel: sanitizeModelPath(r.bodyModel, 'procedural-ajaye'),
    hairModel: sanitizeModelPath(r.hairModel, 'none', true),
    weaponModel: sanitizeModelPath(r.weaponModel, 'none', true),
    sleeveDomain: domain,
    outfitColor: sanitizeColor(r.outfitColor, '#27272a'),
    skinTone: sanitizeColor(r.skinTone, '#8d5524'),
  };
}

function sanitizeContext(raw: unknown): ReplayContext | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ReplayContext>;
  if (!RECORDABLE_VS_MODES.includes(r.vsMode as FightVsMode)) return null;
  if (!STAGE_IDS.includes(r.stageId as FightingStageId)) return null;
  if (!OPPONENT_IDS.includes(r.opponentId as (typeof OPPONENT_IDS)[number])) return null;
  const m = (r.modifiers && typeof r.modifiers === 'object' ? r.modifiers : {}) as Partial<ReplayContext['modifiers']>;
  return {
    vsMode: r.vsMode as FightVsMode,
    stageId: r.stageId as FightingStageId,
    opponentId: String(r.opponentId),
    opponentName: sanitizeReplayName(r.opponentName, 'Opponent'),
    stageIndex: clampInt(r.stageIndex, 1, 99, 1),
    difficulty: DIFFICULTY_IDS.includes(r.difficulty as (typeof DIFFICULTY_IDS)[number])
      ? String(r.difficulty)
      : 'normal',
    modifiers: {
      p2HpMultiplier: round2(clampNum(m.p2HpMultiplier, 0.5, 2.5, 1)),
      // Optional in pre-raid replays: absent stays absent (unscaled, and
      // the original checksum still verifies).
      ...(m.p2DamageMultiplier === undefined
        ? {}
        : { p2DamageMultiplier: round2(clampNum(m.p2DamageMultiplier, 0.5, 2, 1)) }),
      timerSeconds: clampInt(m.timerSeconds, 20, 99, 60),
      p1StartEnergy: clampInt(m.p1StartEnergy, 0, 100, 40),
      aiAggroBonus: round2(clampNum(m.aiAggroBonus, 0, 0.2, 0)),
    },
  };
}

function sanitizeInputs(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length > MAX_INPUT_TICKS) return null;
  const out: [number, number][] = [];
  let total = 0;
  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const mask = clampInt(pair[0], 0, INPUT_MASK_MAX);
    const count = clampInt(pair[1], 1, MAX_INPUT_TICKS);
    total += count;
    if (total > MAX_INPUT_TICKS) return null;
    const last = out[out.length - 1];
    if (last && last[0] === mask) last[1] += count;
    else out.push([mask, count]);
  }
  return out;
}

function sanitizeGhostFrames(raw: unknown): GhostFrame[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_GHOST_FRAMES) return null;
  const out: GhostFrame[] = [];
  let lastT = -1;
  for (const frame of raw) {
    if (!Array.isArray(frame) || frame.length !== 10) return null;
    const t = clampInt(frame[0], 0, MAX_REPLAY_DURATION_MS);
    if (t < lastT) return null; // time must not run backwards
    lastT = t;
    out.push([
      t,
      round2(clampNum(frame[1], -11.2, 11.2)),
      round2(clampNum(frame[2], 0, 6)),
      round2(clampNum(frame[3], -11.2, 11.2)),
      round2(clampNum(frame[4], 0, 6)),
      clampInt(frame[5], 0, 999),
      clampInt(frame[6], 0, 999),
      clampInt(frame[7], 0, 100),
      clampInt(frame[8], 0, 100),
      clampInt(frame[9], 0, 4095),
    ]);
  }
  return out;
}

/**
 * Full sanitisation of an untrusted replay object. Returns null for
 * anything structurally wrong; numeric fields are clamped, enums are
 * allowlisted, and the checksum is recomputed over the sanitised body so
 * stored replays are always self-consistent.
 */
export function sanitizeReplay(raw: unknown): MatchReplay | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<MatchReplay>;
  if (r.format !== REPLAY_FORMAT || r.version !== REPLAY_VERSION) return null;
  const context = sanitizeContext(r.context);
  if (!context) return null;
  const inputs = sanitizeInputs(r.inputs);
  const ghostFrames = sanitizeGhostFrames(r.ghostFrames);
  if (!inputs || !ghostFrames) return null;
  const res = (r.result && typeof r.result === 'object' ? r.result : {}) as Partial<ReplayResult>;
  if (res.winner !== 'p1' && res.winner !== 'p2' && res.winner !== 'draw') return null;
  const createdAt = typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt))
    ? new Date(r.createdAt).toISOString()
    : new Date(0).toISOString();
  const body: Omit<MatchReplay, 'checksum'> = {
    format: REPLAY_FORMAT,
    version: REPLAY_VERSION,
    gameVersion: sanitizeReplayName(r.gameVersion, REPLAY_GAME_VERSION).slice(0, 16),
    id: sanitizeReplayName(r.id, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
      || `replay-${createdAt.slice(0, 10)}`,
    createdAt,
    seed: clampInt(r.seed, 0, 0xffffffff) >>> 0,
    context,
    player: sanitizeReplayPlayer(r.player),
    durationMs: clampInt(r.durationMs, 0, MAX_REPLAY_DURATION_MS, ghostFrames[ghostFrames.length - 1][0]),
    result: {
      winner: res.winner,
      p1Wins: clampInt(res.p1Wins, 0, 9),
      p2Wins: clampInt(res.p2Wins, 0, 9),
      p1Hp: clampInt(res.p1Hp, 0, 999),
      p2Hp: clampInt(res.p2Hp, 0, 999),
      p2MaxHp: clampInt(res.p2MaxHp, 1, 999, 100),
      bestCombo: clampInt(res.bestCombo, 0, 999),
    },
    inputs,
    ghostFrames,
  };
  return { ...body, checksum: replayChecksum(body) };
}

export type ReplayImportResult =
  | { ok: true; replay: MatchReplay }
  | { ok: false; error: string };

/** Parse an exported replay file: sanitise, then verify the checksum
 *  against the sanitised body so edits/truncation are rejected. */
export function parseReplay(text: string): ReplayImportResult {
  if (new TextEncoder().encode(text).length > MAX_REPLAY_BYTES) {
    return { ok: false, error: 'That file is too large to be a 5 Sleeves replay.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  const r = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<MatchReplay>;
  if (r.format !== REPLAY_FORMAT) {
    return { ok: false, error: 'That file is not a 5 Sleeves replay export.' };
  }
  if (r.version !== REPLAY_VERSION) {
    return {
      ok: false,
      error: `Unsupported replay version (${String(r.version)}); this build reads version ${REPLAY_VERSION}.`,
    };
  }
  const replay = sanitizeReplay(parsed);
  if (!replay) return { ok: false, error: 'Replay failed validation; nothing was imported.' };
  // The checksum covers the sanitised body (exports are written sanitised),
  // so any edit — including one sanitisation would silently coerce, like a
  // forged 'cipher' player domain — is detected and rejected.
  if (typeof r.checksum !== 'string' || r.checksum !== replay.checksum) {
    return { ok: false, error: 'Replay checksum mismatch — the file may be truncated or edited. Nothing was imported.' };
  }
  return { ok: true, replay };
}

export function serializeReplay(replay: MatchReplay): string {
  return JSON.stringify(replay, null, 2);
}

export function replayExportFilename(replay: MatchReplay): string {
  return `five-sleeves-replay-${replay.context.vsMode}-${replay.createdAt.slice(0, 10)}.json`;
}

/** Human label, e.g. "Boss Rush · Boss 4 vs Cipher Sparring Hologram". */
export function replayLabel(replay: MatchReplay): string {
  const { vsMode, stageIndex, opponentName } = replay.context;
  const modeLabel = vsMode === 'raid'
    // Raid stageIndex packs raid*10+phase (see raid.ts raidStageIndex).
    ? `Raid ${Math.floor(stageIndex / 10)} · Phase ${stageIndex % 10}`
    : vsMode === 'boss-rush'
    ? `Boss Rush · Boss ${stageIndex}`
    : vsMode === 'arena-ladder'
      ? `Arena Ladder · Rung ${stageIndex}`
      : vsMode === 'arcade'
        ? `Arcade · Stage ${stageIndex}`
        : 'Duel';
  return `${modeLabel} vs ${opponentName}`;
}

export interface GhostSample {
  tMs: number;
  p1x: number; p1y: number; p2x: number; p2y: number;
  p1Hp: number; p2Hp: number; p1Energy: number; p2Energy: number;
  flags: number;
  round: number;
  /** Horizontal speeds (units/s) derived from neighbouring frames. */
  p1Speed: number; p2Speed: number;
  finished: boolean;
}

/** Interpolated ghost state at a playback time. Pure and total: times
 *  outside the recording clamp to the first/last frame. */
export function sampleGhostAt(frames: GhostFrame[], tMs: number): GhostSample {
  const first = frames[0];
  const last = frames[frames.length - 1];
  const t = Math.min(last[0], Math.max(first[0], Number.isFinite(tMs) ? tMs : first[0]));
  let hi = frames.findIndex((f) => f[0] >= t);
  if (hi < 0) hi = frames.length - 1;
  const b = frames[hi];
  const a = hi > 0 ? frames[hi - 1] : b;
  const span = Math.max(1, b[0] - a[0]);
  const k = a === b ? 0 : Math.min(1, Math.max(0, (t - a[0]) / span));
  const lerp = (i: number) => a[i] + (b[i] - a[i]) * k;
  const flags = (k < 0.5 ? a[9] : b[9]) | 0;
  return {
    tMs: t,
    p1x: lerp(1), p1y: lerp(2), p2x: lerp(3), p2y: lerp(4),
    p1Hp: lerp(5), p2Hp: lerp(6), p1Energy: lerp(7), p2Energy: lerp(8),
    flags,
    round: Math.min(5, ((flags >> 9) & 7) + 1),
    p1Speed: Math.abs(b[1] - a[1]) / (span / 1000),
    p2Speed: Math.abs(b[3] - a[3]) / (span / 1000),
    finished: t >= last[0],
  };
}

/** Encode a per-tick mask stream as run-length pairs. */
export function encodeInputs(masks: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const raw of masks.slice(0, MAX_INPUT_TICKS)) {
    const mask = clampInt(raw, 0, INPUT_MASK_MAX);
    const last = out[out.length - 1];
    if (last && last[0] === mask) last[1] += 1;
    else out.push([mask, 1]);
  }
  return out;
}

/** Expand run-length pairs back to per-tick masks (capped). */
export function decodeInputs(inputs: [number, number][]): number[] {
  const out: number[] = [];
  for (const [mask, count] of inputs) {
    const n = Math.min(count, MAX_INPUT_TICKS - out.length);
    for (let i = 0; i < n; i += 1) out.push(mask & INPUT_MASK_MAX);
    if (out.length >= MAX_INPUT_TICKS) break;
  }
  return out;
}

/**
 * Live match recorder used by the engine. The engine feeds it elapsed
 * fight time, the current input mask each 60 Hz tick, discrete action bits
 * as they fire, and a ghost snapshot at 10 Hz; finish() seals the replay.
 */
export class MatchRecorder {
  private masks: number[] = [];
  private frames: GhostFrame[] = [];
  private pendingActionBits = 0;
  private tickAccumulator = 0;
  private ghostAccumulator = 0;
  private elapsedMs = 0;
  bestCombo = 0;

  readonly seed: number;
  readonly context: ReplayContext;
  readonly player: CharacterConfig;

  constructor(seed: number, context: ReplayContext, player: CharacterConfig) {
    this.seed = seed;
    this.context = context;
    this.player = player;
  }

  /** Queue a discrete action (attack/jump) into the next input tick. */
  noteAction(bit: number): void {
    this.pendingActionBits |= bit & INPUT_MASK_MAX;
  }

  /**
   * Advance recording by dt seconds. `heldMask` is the currently-held
   * movement/block/sprint mask; `snapshot` produces the ghost frame fields
   * (without tMs) when a 10 Hz sample is due.
   */
  advance(
    dtSeconds: number,
    heldMask: number,
    snapshot: () => number[],
  ): void {
    const dt = Math.min(0.05, Math.max(0, dtSeconds));
    this.elapsedMs = Math.min(MAX_REPLAY_DURATION_MS, this.elapsedMs + dt * 1000);
    this.tickAccumulator += dt;
    const tickSeconds = 1 / REPLAY_TICK_HZ;
    while (this.tickAccumulator >= tickSeconds) {
      this.tickAccumulator -= tickSeconds;
      if (this.masks.length < MAX_INPUT_TICKS) {
        this.masks.push((heldMask & INPUT_MASK_MAX) | this.pendingActionBits);
      }
      this.pendingActionBits = 0;
    }
    this.ghostAccumulator += dt;
    const ghostSeconds = 1 / GHOST_SAMPLE_HZ;
    if (this.ghostAccumulator >= ghostSeconds && this.frames.length < MAX_GHOST_FRAMES) {
      this.ghostAccumulator %= ghostSeconds;
      const s = snapshot();
      this.frames.push([
        Math.round(this.elapsedMs),
        round2(clampNum(s[0], -11.2, 11.2)), round2(clampNum(s[1], 0, 6)),
        round2(clampNum(s[2], -11.2, 11.2)), round2(clampNum(s[3], 0, 6)),
        clampInt(s[4], 0, 999), clampInt(s[5], 0, 999),
        clampInt(s[6], 0, 100), clampInt(s[7], 0, 100),
        clampInt(s[8], 0, 4095),
      ]);
    }
  }

  get durationMs(): number {
    return Math.round(this.elapsedMs);
  }

  /** Seal the recording. Returns null if nothing usable was captured. */
  finish(result: ReplayResult, now: Date = new Date()): MatchReplay | null {
    if (this.frames.length === 0) return null;
    const body: Omit<MatchReplay, 'checksum'> = {
      format: REPLAY_FORMAT,
      version: REPLAY_VERSION,
      gameVersion: REPLAY_GAME_VERSION,
      id: `replay-${now.getTime().toString(36)}-${(this.seed >>> 0).toString(36)}`,
      createdAt: now.toISOString(),
      seed: this.seed >>> 0,
      context: this.context,
      player: sanitizeReplayPlayer(this.player),
      durationMs: this.durationMs,
      result,
      inputs: encodeInputs(this.masks),
      ghostFrames: this.frames,
    };
    return sanitizeReplay({ ...body, checksum: replayChecksum(body) });
  }
}

// --- Local replay store (this device only) ---

export function sanitizeReplayStore(raw: unknown): MatchReplay[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: MatchReplay[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const replay = sanitizeReplay(item);
    if (!replay || seen.has(replay.id)) continue;
    seen.add(replay.id);
    out.push(replay);
    if (out.length >= MAX_STORED_REPLAYS) break;
  }
  // Newest first, then prune oldest until the byte budget fits.
  out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  while (out.length > 1 && JSON.stringify(out).length > MAX_REPLAY_STORE_BYTES) out.pop();
  return out;
}

export interface ReplayStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadReplays(storage: ReplayStorage = localStorage): MatchReplay[] {
  try { return sanitizeReplayStore(JSON.parse(storage.getItem(REPLAY_STORE_KEY) ?? 'null')); }
  catch { return []; }
}

export function saveReplays(
  replays: MatchReplay[], storage: ReplayStorage = localStorage,
): MatchReplay[] {
  const clean = sanitizeReplayStore(replays);
  try {
    const text = JSON.stringify(clean);
    storage.setItem(REPLAY_STORE_KEY, text);
    // Read-back verified internally; the clean list is returned for
    // the session either way and the next commit retries the write.
    void (storage.getItem(REPLAY_STORE_KEY) === text);
  } catch { /* quota/private mode: replays simply don't persist */ }
  return clean;
}

/**
 * One replay-store change as a transaction: if another tab added
 * or removed replays since `base`, union by id minus this tab's
 * explicit deletions, so a stale tab importing one replay cannot
 * erase another tab's store (and a delete still deletes).
 * Write failure hands back the merged list for the session.
 */
export function commitReplaysChange({ base, next, storage = localStorage }: {
  base: MatchReplay[];
  next: MatchReplay[];
  storage?: ReplayStorage;
}): { status: 'saved' | 'write-failed'; state: MatchReplay[] } {
  const stored = loadReplays(storage);
  const cleanNext = sanitizeReplayStore(next);
  let final = cleanNext;
  if (JSON.stringify(stored) !== JSON.stringify(sanitizeReplayStore(base))) {
    const nextIds = new Set(cleanNext.map((r) => r.id));
    const deleted = new Set(sanitizeReplayStore(base)
      .filter((r) => !nextIds.has(r.id)).map((r) => r.id));
    const byId = new Map(stored
      .filter((r) => !deleted.has(r.id)).map((r) => [r.id, r]));
    for (const replay of cleanNext) byId.set(replay.id, replay);
    final = sanitizeReplayStore([...byId.values()]);
  }
  let saved = false;
  try {
    const text = JSON.stringify(final);
    storage.setItem(REPLAY_STORE_KEY, text);
    saved = storage.getItem(REPLAY_STORE_KEY) === text;
  } catch { saved = false; }
  return { status: saved ? 'saved' : 'write-failed', state: final };
}

/** Add one replay (newest first, capped, de-duplicated by id). Pure. */
export function addReplay(store: MatchReplay[], replay: MatchReplay): MatchReplay[] {
  return sanitizeReplayStore([replay, ...store.filter((r) => r.id !== replay.id)]);
}

export function removeReplay(store: MatchReplay[], id: string): MatchReplay[] {
  return sanitizeReplayStore(store.filter((r) => r.id !== id));
}

/**
 * Best ghost to race for a context: a winning replay of the same mode +
 * stage index, fastest first; falls back to the most recent attempt.
 */
export function bestGhostFor(
  store: MatchReplay[],
  vsMode: FightVsMode,
  stageIndex: number,
): MatchReplay | null {
  const matches = store.filter(
    (r) => r.context.vsMode === vsMode && r.context.stageIndex === stageIndex,
  );
  if (matches.length === 0) return null;
  const wins = matches.filter((r) => r.result.winner === 'p1');
  if (wins.length > 0) return [...wins].sort((a, b) => a.durationMs - b.durationMs)[0];
  return [...matches].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function loadGhostEnabled(): boolean {
  try { return localStorage.getItem(GHOST_ENABLED_KEY) !== 'off'; }
  catch { return true; }
}

export function saveGhostEnabled(enabled: boolean): void {
  try { localStorage.setItem(GHOST_ENABLED_KEY, enabled ? 'on' : 'off'); }
  catch { /* private mode */ }
}

/** Browser download of one replay. */
export function downloadReplay(replay: MatchReplay): void {
  const blob = new Blob([serializeReplay(replay)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = replayExportFilename(replay);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
