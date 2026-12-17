// Spoke Relief Caravans: a shared world expansion mirrored from the
// 3D game (src/spoke-caravans.js) — identical routes,
// schedules, positions, scoring and ledger contract in both games,
// so a day index means the same caravans everywhere.
//
// Relief caravans run the five Blueprint A spoke roads from the
// Centre to each spoke settlement (r2300), carrying ordinary
// supplies that help settlements endure. They stabilise daily life;
// they do not fix or reset the world, grant Sleeve power, or touch
// credits / any paid balance. Aid rewards are display-only titles
// in a device-local, corrupt/forged-safe ledger.
//
// Canon guards: four domains only (Wind, Water, Earth, Fire). The
// Dark spoke is a region route with domain null — never a fifth
// domain. Cipher is not a route, cargo, escort or selectable here.
// No combat is defined, so no telegraph rules are invented.
export const SPOKE_CARAVAN_KEY = 'five-sleeves.spoke-caravans.v1';
export const CARAVAN_DURATION_HOURS = 5;
export const CARAVAN_MIN_CRATES = 8;
export const CARAVAN_MAX_CRATES = 12;
export const CARAVAN_MAX_SCORE = CARAVAN_MAX_CRATES * 50;

export type CaravanSpoke = 'wind' | 'water' | 'earth' | 'fire' | 'dark';
export type CaravanDomain = 'wind' | 'water' | 'earth' | 'fire';
export type CaravanStatus = 'open-road' | 'escort-welcome' | 'shelter-hold';
export type CaravanState = 'scheduled' | 'en-route' | 'arrived' | 'held';
export interface CaravanRoute { spoke: CaravanSpoke; label: string; domain: CaravanDomain | null; bearingDeg: number; settlementId: string; roadId: string; cargo: string; cargoLabel: string; from: { x: number; z: number }; to: { x: number; z: number } }
export interface CaravanEntry { id: string; dayIndex: number; spoke: CaravanSpoke; domain: CaravanDomain | null; settlementId: string; roadId: string; cargo: string; cargoLabel: string; crates: number; departureHour: number; arrivalHour: number; durationHours: number; hazardSeverity: number; status: CaravanStatus; notice: string }
export interface CaravanAt extends CaravanEntry { state: CaravanState; progress: number; position: { x: number; z: number } }
export interface CaravanAidResult { dayIndex: number; spoke: CaravanSpoke; crates: number; cratesDelivered: number; cratesIntact: number; minutesLate: number; score: number; grade: string; label: string; reward: string }
export interface CaravanLedger { version: 1; deliveries: number; bestScore: number; bestBySpoke: Partial<Record<CaravanSpoke, number>>; lastDayBySpoke: Partial<Record<CaravanSpoke, number>> }
export type CaravanHazards = Partial<Record<CaravanSpoke, number>>;

export const CARAVAN_ROUTES: readonly CaravanRoute[] = Object.freeze([
  { spoke: 'wind', label: 'Wind', domain: 'wind', bearingDeg: 0, settlementId: 'wind-settlement', roadId: 'road-wind', cargo: 'sailcloth-and-seed', cargoLabel: 'Sailcloth & seed', from: { x: 0, z: 0 }, to: { x: 0, z: -2300 } },
  { spoke: 'water', label: 'Water', domain: 'water', bearingDeg: 72, settlementId: 'water-settlement', roadId: 'road-water', cargo: 'filters-and-salt', cargoLabel: 'Filters & salt', from: { x: 0, z: 0 }, to: { x: 2188, z: -711 } },
  { spoke: 'earth', label: 'Earth', domain: 'earth', bearingDeg: 144, settlementId: 'earth-settlement', roadId: 'road-earth', cargo: 'tools-and-timber', cargoLabel: 'Tools & timber', from: { x: 0, z: 0 }, to: { x: 1352, z: 1861 } },
  { spoke: 'fire', label: 'Fire', domain: 'fire', bearingDeg: 216, settlementId: 'fire-settlement', roadId: 'road-fire', cargo: 'coolant-and-cloth', cargoLabel: 'Coolant & cloth', from: { x: 0, z: 0 }, to: { x: -1352, z: 1861 } },
  { spoke: 'dark', label: 'Dark', domain: null, bearingDeg: 288, settlementId: 'dark-settlement', roadId: 'road-dark', cargo: 'lamps-and-blankets', cargoLabel: 'Lamps & blankets', from: { x: 0, z: 0 }, to: { x: -2188, z: -711 } }
].map((row) => Object.freeze({ ...row, from: Object.freeze(row.from), to: Object.freeze(row.to) })) as CaravanRoute[]);

const ROUTE_BY_SPOKE = new Map<string, CaravanRoute>(CARAVAN_ROUTES.map((row) => [row.spoke, row]));
export function caravanRoute(spoke: unknown): CaravanRoute | null { return typeof spoke === 'string' ? ROUTE_BY_SPOKE.get(spoke) ?? null : null; }

export function normalizeCaravanDay(dayIndex: unknown): number | null {
  return typeof dayIndex === 'number' && Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex <= 36500 ? dayIndex : null;
}
function hazardSeverity(hazards: CaravanHazards, spoke: CaravanSpoke): number {
  const raw = hazards && typeof hazards === 'object' ? hazards[spoke] : null;
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(3, Math.floor(raw))) : 0;
}
// Deterministic per day+spoke: same inputs, same caravan, both games.
function dayHash(dayIndex: number, index: number, salt: number): number {
  let hash = (Math.imul(dayIndex + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b) ^ Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return (hash ^ (hash >>> 15)) >>> 0;
}

export function caravanSchedule(dayIndex: unknown, hazards: CaravanHazards = {}): readonly CaravanEntry[] | null {
  const day = normalizeCaravanDay(dayIndex);
  if (day === null) return null;
  return Object.freeze(CARAVAN_ROUTES.map((route, index) => {
    const departureHour = 6 + (dayHash(day, index, 3) % 5) * 2; // 06,08,10,12,14
    const crates = CARAVAN_MIN_CRATES + (dayHash(day, index, 11) % (CARAVAN_MAX_CRATES - CARAVAN_MIN_CRATES + 1));
    const severity = hazardSeverity(hazards, route.spoke);
    const status: CaravanStatus = severity >= 3 ? 'shelter-hold' : severity === 2 ? 'escort-welcome' : 'open-road';
    return Object.freeze({
      id: `caravan-${route.spoke}-${day}`, dayIndex: day, spoke: route.spoke,
      domain: route.domain, settlementId: route.settlementId, roadId: route.roadId,
      cargo: route.cargo, cargoLabel: route.cargoLabel, crates,
      departureHour, arrivalHour: departureHour + CARAVAN_DURATION_HOURS,
      durationHours: CARAVAN_DURATION_HOURS, hazardSeverity: severity, status,
      notice: status === 'shelter-hold'
        ? `${route.label} relief caravan held at the Centre — shelter until the road clears.`
        : `${route.label} relief caravan: ${route.cargoLabel.toLowerCase()} for the ${route.label} settlement.`
    });
  }));
}

// Position along the straight Blueprint A spoke road at an hour of
// the day (fractional hours allowed). Held caravans stay at Centre.
export function caravanAt(dayIndex: unknown, spoke: unknown, hour: unknown, hazards: CaravanHazards = {}): CaravanAt | null {
  const route = caravanRoute(spoke);
  const schedule = caravanSchedule(dayIndex, hazards);
  if (!route || !schedule || typeof hour !== 'number' || !Number.isFinite(hour)) return null;
  const entry = schedule.find((row) => row.spoke === spoke)!;
  const cleanHour = Math.max(0, Math.min(24, hour));
  let state: CaravanState; let progress: number;
  if (entry.status === 'shelter-hold') { state = 'held'; progress = 0; }
  else if (cleanHour < entry.departureHour) { state = 'scheduled'; progress = 0; }
  else if (cleanHour >= entry.arrivalHour) { state = 'arrived'; progress = 1; }
  else { state = 'en-route'; progress = (cleanHour - entry.departureHour) / entry.durationHours; }
  return Object.freeze({
    ...entry, state, progress: Math.round(progress * 10000) / 10000,
    position: Object.freeze({
      x: Math.round(route.from.x + (route.to.x - route.from.x) * progress),
      z: Math.round(route.from.z + (route.to.z - route.from.z) * progress)
    })
  });
}

const GRADE_LABELS: Record<string, string> = { S: 'ROADWARDEN', A: 'CARAVAN FRIEND', B: 'SUPPLY RUNNER', C: 'FIRST DELIVERY' };
export function caravanGrade(score: number): { grade: string; label: string; reward: string } {
  const clean = Number.isFinite(score) ? Math.max(0, Math.min(CARAVAN_MAX_SCORE, Math.round(score))) : 0;
  const grade = clean >= 500 ? 'S' : clean >= 380 ? 'A' : clean >= 220 ? 'B' : 'C';
  return Object.freeze({ grade, label: GRADE_LABELS[grade],
    reward: `Title · ${GRADE_LABELS[grade].toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase())} (display only)` });
}

// Forged-safe aid evaluation: crate count is recomputed from the
// schedule; claimed scores that disagree record nothing.
export function evaluateCaravanAid(payload: unknown): CaravanAidResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  const day = normalizeCaravanDay(p.dayIndex);
  const route = caravanRoute(p.spoke);
  if (day === null || !route) return null;
  const entry = caravanSchedule(day)!.find((row) => row.spoke === route.spoke)!;
  const { cratesDelivered, cratesIntact, minutesLate } = p as { cratesDelivered: number; cratesIntact: number; minutesLate: number };
  if (![cratesDelivered, cratesIntact, minutesLate].every(Number.isInteger)) return null;
  if (cratesDelivered < 1 || cratesDelivered > entry.crates) return null;
  if (cratesIntact < 0 || cratesIntact > cratesDelivered) return null;
  if (minutesLate < 0 || minutesLate > 720) return null;
  const latePenalty = Math.min(120, Math.floor(minutesLate / 10) * 5);
  const score = Math.max(0, cratesIntact * 50 + (cratesDelivered - cratesIntact) * 20 - latePenalty);
  if (p.score !== undefined && p.score !== score) return null;
  return Object.freeze({ dayIndex: day, spoke: route.spoke, crates: entry.crates,
    cratesDelivered, cratesIntact, minutesLate, score, ...caravanGrade(score) });
}

export function normalizeCaravanLedger(raw: unknown): CaravanLedger {
  const ledger: CaravanLedger = { version: 1, deliveries: 0, bestScore: 0, bestBySpoke: {}, lastDayBySpoke: {} };
  if (!raw || typeof raw !== 'object') return ledger;
  const r = raw as { bestBySpoke?: Record<string, unknown>; lastDayBySpoke?: Record<string, unknown>; deliveries?: unknown };
  for (const route of CARAVAN_ROUTES) {
    const best = r.bestBySpoke?.[route.spoke];
    if (typeof best === 'number' && Number.isInteger(best) && best >= 0 && best <= CARAVAN_MAX_SCORE) ledger.bestBySpoke[route.spoke] = best;
    const last = normalizeCaravanDay(r.lastDayBySpoke?.[route.spoke]);
    if (last !== null) ledger.lastDayBySpoke[route.spoke] = last;
  }
  const bests = Object.values(ledger.bestBySpoke);
  ledger.bestScore = bests.length ? Math.max(...bests) : 0;
  ledger.deliveries = typeof r.deliveries === 'number' && Number.isInteger(r.deliveries)
    ? Math.max(0, Math.min(100000, r.deliveries)) : 0;
  if (ledger.deliveries === 0 && bests.length) ledger.deliveries = bests.length;
  return ledger;
}

// One recorded delivery per spoke per day; repeats/forgeries no-op.
export function recordCaravanAid(state: unknown, payload: unknown): { state: CaravanLedger; result: CaravanAidResult } | null {
  const result = evaluateCaravanAid(payload);
  if (!result) return null;
  const ledger = normalizeCaravanLedger(state);
  if (ledger.lastDayBySpoke[result.spoke] === result.dayIndex) return null;
  ledger.lastDayBySpoke[result.spoke] = result.dayIndex;
  ledger.deliveries += 1;
  ledger.bestBySpoke[result.spoke] = Math.max(ledger.bestBySpoke[result.spoke] || 0, result.score);
  ledger.bestScore = Math.max(ledger.bestScore, result.score);
  return Object.freeze({ state: ledger, result });
}
export function loadCaravanLedger(storage: Pick<Storage, 'getItem'> | null | undefined): CaravanLedger {
  try { return normalizeCaravanLedger(JSON.parse(storage?.getItem(SPOKE_CARAVAN_KEY) || 'null')); }
  catch { return normalizeCaravanLedger(null); }
}
export function saveCaravanLedger(storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined, state: unknown): boolean {
  try {
    if (!storage) return false;
    const text = JSON.stringify(normalizeCaravanLedger(state));
    storage.setItem(SPOKE_CARAVAN_KEY, text);
    return storage.getItem(SPOKE_CARAVAN_KEY) === text;
  } catch { return false; }
}

/** Ledger merge: per-spoke bests/last days keep the maximum,
 *  deliveries keep the higher count (never summed — the same
 *  delivery seen by two tabs must not double-count). */
export function mergeCaravanLedgers(a: CaravanLedger, b: CaravanLedger): CaravanLedger {
  const merged = normalizeCaravanLedger(a);
  const incoming = normalizeCaravanLedger(b);
  for (const route of CARAVAN_ROUTES) {
    const best = Math.max(merged.bestBySpoke[route.spoke] || 0,
      incoming.bestBySpoke[route.spoke] || 0);
    if (best) merged.bestBySpoke[route.spoke] = best;
    const last = Math.max(merged.lastDayBySpoke[route.spoke] ?? -1,
      incoming.lastDayBySpoke[route.spoke] ?? -1);
    if (last >= 0) merged.lastDayBySpoke[route.spoke] = last;
  }
  merged.deliveries = Math.max(merged.deliveries, incoming.deliveries);
  return normalizeCaravanLedger(merged);
}

export function commitCaravanLedgerChange({ base, next, storage }: {
  base: CaravanLedger;
  next: CaravanLedger;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined;
}): { status: 'saved' | 'write-failed'; state: CaravanLedger } {
  const stored = loadCaravanLedger(storage);
  const final = JSON.stringify(stored) === JSON.stringify(normalizeCaravanLedger(base))
    ? normalizeCaravanLedger(next)
    : mergeCaravanLedgers(stored, next);
  return saveCaravanLedger(storage, final)
    ? { status: 'saved', state: final }
    : { status: 'write-failed', state: final };
}
