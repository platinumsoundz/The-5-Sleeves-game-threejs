// Shared economy design for the two Three.js Sleeves games (this game and
// The-5-Sleeves-3D, src/economy.js). The constants and helpers below are
// mirrored verbatim in both so a level, a skill point, a stamina bar and
// a price tier mean the same thing in either game.
//
// Design anchor: one standard encounter pays ~60 XP and ~1 Shard here
// (~45 scrap there). For design comparison only, ~30 scrap ≈ 1 Shard of
// time-to-afford — the currencies NEVER convert to each other, to credits,
// to real money or to any paid/unified balance, and neither can be bought.
// Canon is untouched: four domains (Wind/Water/Earth/Fire), Dark is a
// Darkness-spirit identity, Cipher is not a domain, Rebind stabilises and
// does not fix, power still costs finite energy + host stamina/fatigue.
//
// Targets (checked by scripts/check-economy.mjs and the simulation in
// scripts/economy-simulation.mjs):
// - First level inside ~2 encounters; a level every ~2-6 encounters while
//   authored content lasts, stretching later with no hard grind wall:
//   every skill/module sink is affordable by about level 10.
// - Consumable ≈ 1-5 encounters, uncommon upgrade ≈ 6, rare ≈ 9,
//   epic ≈ 12, legendary ≈ 18 — one-time exploration income (~62 Shards)
//   covers the whole 60-Shard upgrade catalogue if nothing else is
//   bought, so nobody must farm to progress.
// - Stamina: ~7s sprint, 8 dodges/dashes, 16 light actions or 6
//   signatures per full bar, refilling in ~4.5s after the regen delay.
export const ECONOMY = {
  maxLevel: 20,
  xpBase: 90,
  xpGrowth: 1.18,
  skillPointsPerLevel: 2,
  startingSkillPoints: 1,
  // Host stamina (fatigue) pool and costs, identical in both games.
  stamina: {
    baseMax: 100,
    maxPerLevel: 4,
    regenPerSecond: 22,
    airRegenPerSecond: 11,
    regenDelaySeconds: 0.6,
    sanctuaryRegenMultiplier: 1.25,
    sprintPerSecond: 14,
    glidePerSecond: 7,
    dodgeCost: 12,
    jumpCost: 6,
    lightActionCost: 6,
    signatureCost: 15,
    ultimateCost: 20,
  },
  // Payout anchors per standard encounter / quest / milestone.
  payouts: {
    encounterXp: 60,
    encounterScrap: 45,
    encounterShards: 1,
    questXp: 200,
    questScrap: 110,
    milestoneXp: 300,
    bossXp: 240,
  },
  // Shop pricing multipliers (the 3D game's gear shop; mirrored here so
  // the shared design stays in one shape). Shard prices are set directly
  // in canon.ts at the same time-to-afford tiers.
  buyMultiplier: 1.5,
  sellMultiplier: 0.6,
} as const;

export function xpForNextLevel(level = 1): number {
  const safe = Math.max(1, Math.min(ECONOMY.maxLevel, Math.floor(level) || 1));
  return Math.round(ECONOMY.xpBase * ECONOMY.xpGrowth ** (safe - 1));
}

// Total skill points a character of this level may have earned from
// levelling (bonus points from pylons/bosses/crates are on top here).
export function skillPointBudget(level = 1): number {
  const safe = Math.max(1, Math.min(ECONOMY.maxLevel, Math.floor(level) || 1));
  return ECONOMY.startingSkillPoints + (safe - 1) * ECONOMY.skillPointsPerLevel;
}

export function cumulativeXpForLevel(level = 1): number {
  const safe = Math.max(1, Math.min(ECONOMY.maxLevel, Math.floor(level) || 1));
  let total = 0;
  for (let current = 1; current < safe; current += 1) total += xpForNextLevel(current);
  return total;
}

export function levelForCumulativeXp(totalXp = 0): {
  level: number; xpIntoLevel: number; xpToNext: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
  while (level < ECONOMY.maxLevel && remaining >= xpForNextLevel(level)) {
    remaining -= xpForNextLevel(level);
    level += 1;
  }
  return {
    level,
    xpIntoLevel: remaining,
    xpToNext: level >= ECONOMY.maxLevel ? 0 : xpForNextLevel(level),
  };
}

// Encounters of standard payout needed to afford a price (time-to-afford).
export function encountersToAfford(price: number, payoutPerEncounter: number): number {
  const cost = Math.max(0, Number(price) || 0);
  const payout = Math.max(1, Number(payoutPerEncounter) || 1);
  return cost / payout;
}

export function staminaBudget(maxStamina: number = ECONOMY.stamina.baseMax) {
  const pool = Math.max(1, Number(maxStamina) || ECONOMY.stamina.baseMax);
  const costs = ECONOMY.stamina;
  return {
    sprintSeconds: pool / costs.sprintPerSecond,
    glideSeconds: pool / costs.glidePerSecond,
    dodges: pool / costs.dodgeCost,
    jumps: pool / costs.jumpCost,
    signatures: pool / costs.signatureCost,
    refillSeconds: costs.regenDelaySeconds + pool / costs.regenPerSecond,
  };
}

// Pure simulation used by scripts/economy-simulation.mjs and the balance
// checks: feed one-time authored income plus price lists, get back the
// level reached, skill points earned and time-to-afford per price.
export function simulateEconomy({
  oneTimeXp = 0,
  oneTimeCurrency = 0,
  encounterCurrency = ECONOMY.payouts.encounterShards,
  bonusSkillPoints = 0,
  prices = [] as number[],
} = {}) {
  const progress = levelForCumulativeXp(oneTimeXp);
  return {
    levelReached: progress.level,
    xpIntoLevel: progress.xpIntoLevel,
    xpToNext: progress.xpToNext,
    skillPointsEarned: ECONOMY.startingSkillPoints
      + bonusSkillPoints
      + (progress.level - 1) * ECONOMY.skillPointsPerLevel,
    oneTimeCurrency,
    timeToAfford: prices.map((price) => ({
      price,
      encounters: encountersToAfford(price, encounterCurrency),
      affordableFromOneTimeIncome: price <= oneTimeCurrency,
    })),
    stamina: staminaBudget(
      ECONOMY.stamina.baseMax + (progress.level - 1) * ECONOMY.stamina.maxPerLevel),
  };
}
