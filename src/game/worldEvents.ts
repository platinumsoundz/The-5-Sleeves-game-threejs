// World events: deterministic, state-driven world-state notices.
//
// Events are derived only from real game state (weather, zone, pylons,
// boss/tower progress, contamination, wanted level). They grant nothing,
// spawn nothing and send nothing — they surface what the world is already
// doing so the player can react. Canon: four domains only (Cipher is not a
// domain), Rebind stabilises — it does not fix.
import type { BossStatus, PlayerStats } from '../types/game';

export type WorldEventSeverity = 'calm' | 'notice' | 'warning' | 'critical';

export interface WorldEvent {
  id: string;
  severity: WorldEventSeverity;
  kicker: string;
  title: string;
  detail: string;
  hint: string;
  /** 0..1 progress where the event tracks a real counter, else null. */
  progress: number | null;
  progressLabel: string | null;
}

export interface WorldEventInput {
  stats: Pick<
    PlayerStats,
    | 'weather' | 'zoneId' | 'pylonsActivated' | 'defeatedCount' | 'bossDefeated'
    | 'towerStabilized' | 'contamination' | 'wantedLevel' | 'hp' | 'maxHp' | 'disease'
  >;
  boss: Pick<BossStatus, 'active' | 'name' | 'hp' | 'maxHp'>;
}

const SEVERITY_RANK: Record<WorldEventSeverity, number> = {
  critical: 0, warning: 1, notice: 2, calm: 3,
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const count = (v: number): number => Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));

/** All currently-true world events, most severe first. Pure. */
export function activeWorldEvents(input: WorldEventInput): WorldEvent[] {
  const s = input.stats;
  const events: WorldEvent[] = [];
  const pylons = Math.min(4, new Set(s.pylonsActivated).size);

  if (input.boss.active && !s.bossDefeated) {
    const frac = input.boss.maxHp > 0 ? clamp01(input.boss.hp / input.boss.maxHp) : 1;
    events.push({
      id: 'warden-engaged', severity: 'critical', kicker: 'World event · Tower sector',
      title: `${input.boss.name || 'Tower Warden'} engaged`,
      detail: 'The Warden holds the tower approach. Its heavy attacks are telegraphed — bait, dash, punish.',
      hint: 'Keep a dash in reserve; do not trade blows.',
      progress: 1 - frac, progressLabel: `Warden ${Math.round(frac * 100)}% integrity`,
    });
  }
  if (s.towerStabilized) {
    events.push({
      id: 'tower-holding', severity: 'calm', kicker: 'World event · Rebind',
      title: 'Tower 01 is holding',
      detail: 'Sector harmonics are stable for now. Rebind stabilises the world; it does not fix it.',
      hint: 'Patrols can push the corridor again. Explore, restock, or take the arena.',
      progress: 1, progressLabel: 'Stabilised',
    });
  } else if (s.bossDefeated) {
    events.push({
      id: 'beacon-open', severity: 'notice', kicker: 'World event · Tower sector',
      title: 'Beacon route open',
      detail: 'The Warden is down and the north beacon is reachable while the route stays clear.',
      hint: 'Reach the beacon and press [E] to stabilise Tower 01.',
      progress: null, progressLabel: null,
    });
  }
  if (pylons > 0 && pylons < 4) {
    events.push({
      id: 'pylons-aligning', severity: 'notice', kicker: 'World event · Four domains',
      title: 'Pylons aligning',
      detail: `${pylons} of 4 elemental pylons are aligned. Wind, Water, Earth, Fire — Cipher is not a fifth domain.`,
      hint: 'Follow the coloured markers and press [E] at each remaining pylon.',
      progress: pylons / 4, progressLabel: `${pylons}/4 pylons`,
    });
  } else if (pylons === 4 && !s.towerStabilized) {
    events.push({
      id: 'domains-aligned', severity: 'notice', kicker: 'World event · Four domains',
      title: 'All four domains aligned',
      detail: 'The settlement pylons hum in phase. The tower push is ready when you are.',
      hint: 'Clear threats, stock up in the Supply Shop [B], then head north.',
      progress: 1, progressLabel: '4/4 pylons',
    });
  }
  if (s.weather === 'ash-storm') {
    events.push({
      id: 'ash-storm', severity: 'warning', kicker: 'World event · Weather',
      title: 'Ash storm rolling through',
      detail: 'Visibility is dropping and contamination climbs faster outdoors.',
      hint: 'Shelter near the settlement, or push on with an antidote ready [7].',
      progress: null, progressLabel: null,
    });
  } else if (s.weather === 'rain') {
    events.push({
      id: 'rain-front', severity: 'calm', kicker: 'World event · Weather',
      title: 'Rain front over the settlement',
      detail: 'Ash is washing out of the air. The hydro-basin routes run slick but clear.',
      hint: 'A good window to gather materials or align pylons.',
      progress: null, progressLabel: null,
    });
  } else if (s.weather === 'snow') {
    events.push({
      id: 'snowfall', severity: 'notice', kicker: 'World event · Weather',
      title: 'Snowfall settling',
      detail: 'Cold is biting at exposed routes. Watch for chill-fever symptoms.',
      hint: 'Keep moving, and carry a Trauma Kit [6] on long pushes.',
      progress: null, progressLabel: null,
    });
  }
  if (count(s.contamination) >= 60 || s.disease !== 'none') {
    events.push({
      id: 'contamination-spike', severity: 'warning', kicker: 'World event · Health',
      title: s.disease !== 'none' ? 'Illness taking hold' : 'Contamination spiking',
      detail: `Contamination at ${count(s.contamination)}%. Dr. Sera would call this a plan, not a casualty — yet.`,
      hint: 'Use an antidote [7] or return to the settlement medic.',
      progress: clamp01(count(s.contamination) / 100),
      progressLabel: `${count(s.contamination)}% contamination`,
    });
  }
  if (count(s.wantedLevel) >= 2) {
    events.push({
      id: 'perimeter-alert', severity: 'warning', kicker: 'World event · Settlement',
      title: 'Perimeter alert raised',
      detail: `Sentries are tracking hostile activity (alert level ${count(s.wantedLevel)}).`,
      hint: 'Break line of sight and let the alert cool before re-entering the plaza.',
      progress: null, progressLabel: null,
    });
  }
  if (s.zoneId === 'ashlands' && !s.towerStabilized) {
    events.push({
      id: 'ashlands-push', severity: 'notice', kicker: 'World event · Ashlands',
      title: 'Deep in the ashlands',
      detail: 'Corrupted threats nest thicker out here, and Shards are worth the risk.',
      hint: 'Clear threats for the Supply Shop [B]; retreat before contamination peaks.',
      progress: Math.min(1, count(s.defeatedCount) / 3),
      progressLabel: `${Math.min(3, count(s.defeatedCount))}/3 threats cleared`,
    });
  }
  if (events.length === 0) {
    events.push({
      id: 'settlement-calm', severity: 'calm', kicker: 'World event · Settlement',
      title: 'Settlement holding steady',
      detail: 'No alerts on Cipher’s board. The corridor, pylons and tower route await.',
      hint: 'Follow the active quest marker, or open the map [M].',
      progress: null, progressLabel: null,
    });
  }
  return events.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}

/** 15-minute deterministic slot so every client features the same event. */
export const WORLD_EVENT_SLOT_MS = 15 * 60 * 1000;

export function worldEventSlot(now = Date.now()): number {
  return Math.floor(Math.max(0, now) / WORLD_EVENT_SLOT_MS);
}

export function msUntilNextSlot(now = Date.now()): number {
  return WORLD_EVENT_SLOT_MS - (Math.max(0, now) % WORLD_EVENT_SLOT_MS);
}

/**
 * Featured event for the current slot. Critical/warning events always win
 * over the rotation; otherwise the slot hash rotates calm/notice events so
 * the board changes through the day without inventing state.
 */
export function featuredWorldEvent(events: readonly WorldEvent[], now = Date.now()): WorldEvent | null {
  if (events.length === 0) return null;
  const urgent = events.find((e) => e.severity === 'critical' || e.severity === 'warning');
  if (urgent) return urgent;
  let hash = worldEventSlot(now) >>> 0;
  hash = (hash * 2654435761) >>> 0;
  return events[hash % events.length];
}

// --- Dismissal: per-slot, this device only. Dismissing hides the banner
// until the next slot or a different event becomes featured. ---
const DISMISS_KEY = 'sleeves-threejs.world-event-dismissed.v1';

export interface DismissedEvent { eventId: string; slot: number }

export function sanitizeDismissed(raw: unknown): DismissedEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<DismissedEvent>;
  if (typeof r.eventId !== 'string' || !r.eventId || !Number.isFinite(r.slot)) return null;
  return { eventId: r.eventId.slice(0, 64), slot: Math.floor(r.slot as number) };
}

export function loadDismissed(): DismissedEvent | null {
  try { return sanitizeDismissed(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? 'null')); }
  catch { return null; }
}

export function saveDismissed(d: DismissedEvent | null): void {
  try {
    if (d) localStorage.setItem(DISMISS_KEY, JSON.stringify(sanitizeDismissed(d)));
    else localStorage.removeItem(DISMISS_KEY);
  } catch { /* quota/private */ }
}

export function isDismissed(d: DismissedEvent | null, event: WorldEvent | null, now = Date.now()): boolean {
  return Boolean(d && event && d.eventId === event.id && d.slot === worldEventSlot(now));
}
