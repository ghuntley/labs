// Skycat core gameplay systems:
// Economy Sink, Loot Gradient, Variable Ratio Rewards, Pity Timer,
// Tony Hawk Combo Engine, Encumbrance, Oneshot Protection, AI Director (40s rule),
// Rubber Banding, and 27-System Live Telemetry.

export const STORAGE_KEY = "skycat_save_v1";

export const LOOT_TIERS = [
  { id: "common",    name: "Common",    color: 0xf4f7fb, css: "#f4f7fb", bucks: 45,   pts: 150,  weight: 0.35, prob: 0.46 },
  { id: "uncommon",  name: "Uncommon",  color: 0x4ef29e, css: "#4ef29e", bucks: 110,  pts: 320,  weight: 0.55, prob: 0.28 },
  { id: "rare",      name: "Rare",      color: 0x38b6ff, css: "#38b6ff", bucks: 240,  pts: 650,  weight: 0.85, prob: 0.16 },
  { id: "epic",      name: "Epic",      color: 0xc06bff, css: "#c06bff", bucks: 520,  pts: 1300, weight: 1.20, prob: 0.075 },
  { id: "legendary", name: "Legendary", color: 0xff9426, css: "#ff9426", bucks: 1150, pts: 2600, weight: 1.65, prob: 0.025 }
];

export const SHOP_ITEMS = [
  { id: "harness",  name: "Aero Harness",     desc: "+14% air-strafe carve & spin speed per level", max: 4, baseCost: 220, mult: 1.85, type: "upgrade" },
  { id: "canopy",   name: "Thermal Canopy",   desc: "+15% parachute lift & softer bullseye flare",  max: 4, baseCost: 260, mult: 1.9,  type: "upgrade" },
  { id: "magnet",   name: "Yarn-Bolt Magnet", desc: "+22% bullet magnetism & ring grab radius",     max: 4, baseCost: 240, mult: 1.85, type: "upgrade" },
  { id: "plush",    name: "Plush Ragdoll Coat",desc: "+25% shield & faster oneshot-protection recharge", max: 3, baseCost: 300, mult: 2.0, type: "upgrade" },
  { id: "catnip",   name: "Catnip Turbo (1 Drop)", desc: "Consumable: start next drop with 2× combo heat", max: 9, baseCost: 180, mult: 1.0, type: "consumable" },
  { id: "chuteCol", name: "Canopy Paint",     desc: "Cycle realistic skydiver canopy livery",       max: 99, baseCost: 120, mult: 1.0, type: "cosmetic" }
];

export const CANOPY_PALETTES = [
  { name: "Coast Sunset", a: "#ff5a36", b: "#ffbe3b", c: "#ffffff" },
  { name: "Bondi Azure",  a: "#0099ff", b: "#38e0ff", c: "#f4f7fb" },
  { name: "Royal Violet", a: "#9b4dff", b: "#ff5b9a", c: "#ffe9a8" },
  { name: "Stealth Gold", a: "#1d2638", b: "#ffbe3b", c: "#e5ecf6" }
];

export function loadSave() {
  const def = {
    bestScore: 0,
    bestCombo: 0,
    bucks: 200,
    runs: 0,
    pityCounter: 0,
    upgrades: { harness: 0, canopy: 0, magnet: 0, plush: 0 },
    consumables: { catnip: 0 },
    canopyIdx: 0
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      consumables: { ...def.consumables, ...(parsed.consumables || {}) }
    };
  } catch {
    return def;
  }
}

export function persistSave(save) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch {}
}

export function shopItemCost(item, save) {
  if (item.type === "upgrade") {
    const lvl = save.upgrades[item.id] || 0;
    return Math.round(item.baseCost * Math.pow(item.mult, lvl));
  }
  return item.baseCost;
}

export function buyShopItem(itemId, save) {
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return false;
  const cost = shopItemCost(item, save);
  if (save.bucks < cost) return false;
  if (item.type === "upgrade") {
    const lvl = save.upgrades[item.id] || 0;
    if (lvl >= item.max) return false;
    save.bucks -= cost;
    save.upgrades[item.id] = lvl + 1;
  } else if (item.type === "consumable") {
    if ((save.consumables[item.id] || 0) >= item.max) return false;
    save.bucks -= cost;
    save.consumables[item.id] = (save.consumables[item.id] || 0) + 1;
  } else if (item.type === "cosmetic") {
    save.bucks -= cost;
    save.canopyIdx = (save.canopyIdx + 1) % CANOPY_PALETTES.length;
  }
  persistSave(save);
  return true;
}

// Loot Gradient + Pity Timer + Variable Ratio Rewards
export function rollLoot(save, bonusRarity = 0) {
  const PITY_LIMIT = 6;
  let tierIdx = 0;
  let pityTriggered = false;

  if (save.pityCounter >= PITY_LIMIT) {
    tierIdx = Math.random() < 0.35 ? 4 : 3; // Guaranteed Epic or Legendary
    save.pityCounter = 0;
    pityTriggered = true;
  } else {
    let r = Math.random() - bonusRarity * 0.12;
    let acc = 0;
    for (let i = 0; i < LOOT_TIERS.length; i++) {
      acc += LOOT_TIERS[i].prob;
      if (r <= acc) { tierIdx = i; break; }
      tierIdx = i;
    }
    if (tierIdx >= 3) save.pityCounter = 0;
    else save.pityCounter++;
  }

  // Variable ratio reward: surprise jackpot burst (~14% chance)
  const jackpot = Math.random() < 0.14 ? (Math.random() < 0.3 ? 3 : 2) : 1;
  const tier = LOOT_TIERS[tierIdx];
  return {
    tier,
    tierIdx,
    pityTriggered,
    jackpot,
    bucks: tier.bucks * jackpot,
    pts: tier.pts * jackpot,
    weight: tier.weight
  };
}

// Tony Hawk-style Combo Engine with stale-trick diminishing returns
export class ComboEngine {
  constructor() {
    this.reset();
  }
  reset() {
    this.active = false;
    this.basePts = 0;
    this.mult = 0;
    this.supercharge = 1;
    this.superTimer = 0;
    this.timer = 0;
    this.maxTimer = 3.6;
    this.chain = [];
    this.staleMap = new Map();
    this.bestRunCombo = 0;
    this.totalBanked = 0;
    this.bankedCount = 0;
  }
  add(name, pts, extendSec = 3.4) {
    const uses = this.staleMap.get(name) || 0;
    this.staleMap.set(name, uses + 1);
    const staleFactor = uses === 0 ? 1 : uses === 1 ? 0.72 : uses === 2 ? 0.45 : 0.25;
    const gained = Math.round(pts * staleFactor * this.supercharge);
    this.active = true;
    this.basePts += gained;
    this.mult += 1;
    this.timer = Math.min(4.8, Math.max(this.timer, extendSec));
    this.maxTimer = 4.2;
    this.chain.push(staleFactor < 0.6 ? `${name} (stale)` : name);
    if (this.chain.length > 5) this.chain.shift();
    return { gained, stale: staleFactor < 0.6, total: this.currentTotal() };
  }
  extend(sec = 1.6) {
    if (!this.active) return;
    this.timer = Math.min(4.8, this.timer + sec);
  }
  triggerSupercharge(sec = 6.5) {
    this.supercharge = 2;
    this.superTimer = sec;
  }
  currentTotal() {
    return this.basePts * Math.max(1, this.mult);
  }
  update(dt) {
    if (this.superTimer > 0) {
      this.superTimer -= dt;
      if (this.superTimer <= 0) this.supercharge = 1;
    }
    if (!this.active) return null;
    this.timer -= dt;
    if (this.timer <= 0) {
      return this.bank();
    }
    return null;
  }
  bank() {
    if (!this.active) return 0;
    const total = this.currentTotal();
    if (total > this.bestRunCombo) this.bestRunCombo = total;
    this.totalBanked += total;
    this.bankedCount++;
    this.active = false;
    this.basePts = 0;
    this.mult = 0;
    this.chain.length = 0;
    this.staleMap.clear();
    return total;
  }
  bail() {
    const lost = this.currentTotal();
    this.active = false;
    this.basePts = 0;
    this.mult = 0;
    this.chain.length = 0;
    this.staleMap.clear();
    return lost;
  }
}

// AI Director + 40-Second Rule Pacing
export class AIDirector {
  constructor() {
    this.reset();
  }
  reset() {
    this.intensity = 0.5;
    this.sinceEvent = 0;
    this.misses = 0;
    this.hits = 0;
    this.band = "RAMP";
    this.lastAction = "Ready at 14,000 ft";
  }
  update(dt, altFt, comboMult, shieldFrac) {
    this.sinceEvent += dt;
    // 40-second rule: altitude bands ensure a fresh set-piece every ~20-35s
    if (altFt > 11800) this.band = "HIGH SLALOM";
    else if (altFt > 8600) this.band = "CLOUD DECK";
    else if (altFt > 5400) this.band = "BALLOON FEST";
    else if (altFt > 2600) this.band = "STORM CORRIDOR";
    else this.band = "COASTAL FINAL";

    const target = Math.min(1, Math.max(0.25,
      0.38 + comboMult * 0.08 + (shieldFrac < 0.4 ? -0.18 : 0.08) - this.misses * 0.04
    ));
    this.intensity += (target - this.intensity) * Math.min(1, dt * 0.9);
  }
  noteEvent(label) {
    this.sinceEvent = 0;
    this.lastAction = label;
  }
  noteHit() { this.hits++; this.misses = Math.max(0, this.misses - 1); }
  noteMiss() { this.misses++; }
}

// Encumbrance helper
export function encumbranceStats(haulWeight) {
  const w = Math.min(12, haulWeight);
  const ratio = w / 12; // 0..1
  return {
    weight: w,
    ratio,
    label: ratio < 0.2 ? "LIGHT" : ratio < 0.55 ? "LOADED" : ratio < 0.85 ? "HEAVY" : "OVERLOADED",
    fallMult: 1 + ratio * 0.26,     // heavier = faster terminal velocity
    liftMult: 1 - ratio * 0.22,     // heavier = less glide lift
    diveBonus: 1 + ratio * 0.25     // heavier = extra trick momentum bonus
  };
}

// 27-System Live Telemetry builder for the optional Pause/Menu inspector
export function buildTelemetry(s) {
  return [
    ["1. Favor Shooter",    `+${Math.round(s.favorBonus * 100)}% win`],
    ["2. Bullet Magnet",    `${s.magnetPulls} locks`],
    ["3. Hit Confirm",      `${s.hitConfirms} hits`],
    ["4. Sound Occlusion",  `${Math.round(s.occlusionHz)} Hz`],
    ["5. Audio Priority",   `${s.activeVoices}/10 vx`],
    ["6. Silhouette Rim",   `${s.rimStrength.toFixed(1)}× rim`],
    ["7. Air Strafing",     `${s.strafeSpeed.toFixed(0)} m/s`],
    ["8. Momentum Keep",    `${Math.round(s.momentum * 100)}%`],
    ["9. Coyote Time",      `${s.coyoteSaves} saves`],
    ["10. Input Buffer",    `${s.bufferedExecs} chained`],
    ["11. 40s Rule",        `${s.sinceEvent.toFixed(0)}s · ${s.band}`],
    ["12. Visual Weenies",  "5 landmarks"],
    ["13. Sightlines",      `${s.nextRingDist}m spline`],
    ["14. Weight Transfer", `${Math.round(s.bankDeg)}° bank`],
    ["15. Drift Forgive",   "assist ON"],
    ["16. Active Ragdoll",  `${s.ragdollMode}`],
    ["17. Systemic FX",     `${s.systemicTriggers} procs`],
    ["18. Diegetic UI",     `collar ${s.collarState}`],
    ["19. Audio Ducking",   `-${s.duckDb.toFixed(1)} dB`],
    ["20. Loot Gradient",   `${s.bestTier}`],
    ["21. Var Ratio",       `${s.jackpots} jackpots`],
    ["22. Pity Timer",      `${s.pity}/6`],
    ["23. Economy Sink",    `${s.bucks} 🐟`],
    ["24. Encumbrance",     `${s.weightLabel}`],
    ["25. Rubber Band",     `${s.rivalGap >= 0 ? "+" : ""}${s.rivalGap}m`],
    ["26. Oneshot Prot",    s.ospReady ? "ARMED" : "COOLDOWN"],
    ["27. AI Director",     `${Math.round(s.directorIntensity * 100)}% heat`]
  ];
}
