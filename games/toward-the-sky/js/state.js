// Persistent game state, rocket physics summary (CM/CP/TWR), and progression helpers
import { PARTS, PERKS, ALTITUDE_ZONES } from "./data.js";

const SAVE_KEY = "toward_the_sky_save_v1";

export function defaultState() {
  return {
    cash: 15,
    energy: 100,
    maxEnergy: 100,
    knowledgeXp: 0,
    level: 1,
    bestAlt: 0,
    flights: 0,
    choresDone: 0,
    mealsCooked: 0,
    fuelCrafted: 0,
    mytubeUploads: 0,
    subscribers: 12,
    totalViews: 0,
    ownedParts: {
      nose: ["cap"],
      body: ["soda500"],
      fins: ["cardboard"],
      fuel: ["water"],
      nozzle: ["cork"],
    },
    rocket: {
      nose: "cap",
      body: "soda500",
      fins: "cardboard",
      finCount: 3,
      finPos: 0.16, // 0.08 (bottom) .. 0.45 (middle)
      fuel: "water",
      nozzle: "cork",
      paint: "coke",
      decal: "SKY",
    },
    fuelQuality: {
      solid_s: 1.0,
      solid_l: 1.0,
      cryo: 1.0,
      hyper: 1.0,
    },
    modules: {
      camera: false,
      ejection: false,
      wings: false,
      autostage: false,
    },
    fcRules: {
      autoChute: true,
      autoStage: true,
      activeStab: true,
    },
    perks: [],
    lastFlight: null,
    videos: [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      ownedParts: { ...base.ownedParts, ...(parsed.ownedParts || {}) },
      rocket: { ...base.rocket, ...(parsed.rocket || {}) },
      fuelQuality: { ...base.fuelQuality, ...(parsed.fuelQuality || {}) },
      modules: { ...base.modules, ...(parsed.modules || {}) },
      fcRules: { ...base.fcRules, ...(parsed.fcRules || {}) },
    };
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {}
}

export function resetSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  return defaultState();
}

export function getPart(cat, id) {
  return PARTS[cat].find((p) => p.id === id) || PARTS[cat][0];
}

export function addKnowledge(state, xp) {
  state.knowledgeXp += xp;
  const newLvl = 1 + Math.floor(state.knowledgeXp / 30);
  if (newLvl > state.level) {
    state.level = newLvl;
    for (const perk of PERKS) {
      if (state.level >= perk.reqLevel && !state.perks.includes(perk.id)) {
        state.perks.push(perk.id);
      }
    }
    return true;
  }
  return false;
}

export function getZoneForAlt(alt) {
  let z = ALTITUDE_ZONES[0];
  for (const item of ALTITUDE_ZONES) {
    if (alt >= item.min) z = item;
  }
  return z;
}

// Compute KSP-like mass, CM, CP, stability, thrust, burn time, and estimated apogee
export function computeRocketStats(state) {
  const r = state.rocket;
  const nose = getPart("nose", r.nose);
  const body = getPart("body", r.body);
  const fins = getPart("fins", r.fins);
  const fuel = getPart("fuel", r.fuel);
  const nozzle = getPart("nozzle", r.nozzle);

  const hasGlue = state.perks.includes("glue");
  const hasSand = state.perks.includes("sand");
  const hasPour = state.perks.includes("pour");

  const dryMult = hasGlue ? 0.90 : 1.0;
  const dragMult = hasSand ? 0.86 : 1.0;
  const fuelQual = (state.fuelQuality[fuel.id] || 1.0) * (hasPour ? 1.15 : 1.0);

  const finMass = fins.mass * r.finCount;
  const dryMass = (nose.mass + body.mass + finMass + nozzle.mass) * dryMult;
  const propMass = fuel.mass * Math.min(2.0, 0.7 + body.maxFuel * 0.22);
  const wetMass = dryMass + propMass;

  // Height normalized 0 (nozzle) .. 1 (nose tip)
  // CM weighted by component vertical positions
  const cmNum =
    nose.mass * 0.90 +
    body.mass * 0.50 +
    propMass * 0.42 +
    finMass * r.finPos +
    nozzle.mass * 0.06;
  const cmNorm = cmNum / (nose.mass + body.mass + propMass + finMass + nozzle.mass);

  // CP weighted by aerodynamic surfaces: nose pulls CP up, fins pull CP down!
  const finAero = fins.lift * (r.finCount === 1 ? 0.38 : r.finCount === 2 ? 0.85 : r.finCount === 3 ? 1.45 : 1.75);
  const bodyAero = 1.1;
  const noseAero = 0.75 + nose.cpOffset * 2.2;
  const cpNorm = (noseAero * 0.84 + bodyAero * 0.50 + finAero * r.finPos) / (noseAero + bodyAero + finAero);

  // Stability margin: CM above CP (cmNorm > cpNorm) is aerodynamically stable!
  const margin = cmNorm - cpNorm;
  const stability = margin >= 0.04 ? "STABLE" : margin >= -0.02 ? "TWITCHY" : "UNSTABLE";

  const boosterMult = body.sideBoosters ? 1.9 : 1.0;
  const thrust = fuel.thrust * nozzle.eff * fuelQual * boosterMult;
  const burnTime = (fuel.burnTime + body.burnBonus * 0.55) * (body.hasStage ? 1.55 : 1.0);
  const dragCoeff = Math.max(0.03, (nose.drag + fins.drag * r.finCount * 0.35) * dragMult);
  const twr = thrust / (wetMass * 9.81);

  // Quick analytic estimate for workshop display
  let estAlt = 0;
  if (twr > 1.05) {
    const avgMass = dryMass + propMass * 0.45;
    const netAcc = Math.max(0.5, thrust / avgMass - 9.81);
    const burnV = netAcc * burnTime * (1 / (1 + dragCoeff * 0.9));
    const burnH = 0.5 * netAcc * burnTime * burnTime * 0.65;
    const coastH = (burnV * burnV) / (2 * 9.81 * (1 + dragCoeff * 1.4));
    const stabPen = stability === "UNSTABLE" ? 0.35 : stability === "TWITCHY" ? 0.78 : 1.0;
    estAlt = Math.round((burnH + coastH) * stabPen);
  }

  const maxCap = body.tier === 1 ? 2.5 : body.tier === 2 ? 8.0 : 35.0;

  return {
    nose, body, fins, fuel, nozzle,
    dryMass, propMass, wetMass, maxCap,
    cmNorm, cpNorm, margin, stability,
    thrust, burnTime, dragCoeff, twr, estAlt,
    hasChute: nozzle.hasChute,
    hasStage: !!body.hasStage,
    mode: fuel.mode,
  };
}
