// Persistent game state, rocket physics summary (CM/CP/TWR), and progression helpers
import { PARTS, PERKS, ALTITUDE_ZONES } from './data.js';

import { count, exact, read, storage } from '../../progress.js';

const localKey = 'toward_the_sky_local_v1';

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
      nose: ['cap'],
      body: ['soda500'],
      fins: ['cardboard'],
      fuel: ['water'],
      nozzle: ['cork'],
    },
    rocket: {
      nose: 'cap',
      body: 'soda500',
      fins: 'cardboard',
      finCount: 3,
      finPos: 0.16, // 0.08 (bottom) .. 0.45 (middle)
      fuel: 'water',
      nozzle: 'cork',
      paint: 'coke',
      decal: 'SKY',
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

// Only the workshop travels. Keep the allowlists beside the catalog so new
// simulation fields, camera frames and video titles can't leak into auto/1.
const categories = Object.keys(PARTS);
const motors = ['solid_s', 'solid_l', 'cryo', 'hyper'];
const modules = ['camera', 'ejection', 'wings', 'autostage'];
const events = ['flights', 'choresDone', 'mealsCooked', 'fuelCrafted', 'mytubeUploads'];
const fields = (keys, get) => Object.fromEntries(keys.map(key => [key, get(key)]));
const hundredths = value => Number.isFinite(value) ? Math.round(value * 100) : NaN;
export const decimetres = metres => Number.isFinite(metres) ? Math.round(metres * 10) : NaN;

export function workshopData(s) {
  return {
    cash: s.cash, energy: s.energy, knowledgeXp: s.knowledgeXp, bestDm: decimetres(s.bestAlt),
    ...fields(events, key => s[key]), subscribers: s.subscribers, totalViews: s.totalViews,
    ownedParts: fields(categories, key => s.ownedParts[key]),
    rocket: { ...fields(categories, key => s.rocket[key]), finCount: s.rocket.finCount, finPos: hundredths(s.rocket.finPos) },
    fuelQuality: fields(motors, key => hundredths(s.fuelQuality[key])),
    modules: fields(modules, key => s.modules[key]),
  };
}

export const workshopFormat = {
  initial: workshopData(defaultState()),
  valid: d => exact(d, 'cash', 'energy', 'knowledgeXp', 'bestDm', ...events, 'subscribers', 'totalViews',
    'ownedParts', 'rocket', 'fuelQuality', 'modules') &&
    count(d.cash, 1_000_000_000) && count(d.energy, 100) && count(d.knowledgeXp, 100_000_000) &&
    count(d.bestDm, 5_000_000) && events.every(key => count(d[key], 1_000_000)) && d.mytubeUploads <= d.flights &&
    count(d.subscribers, 100_000_000_000) && count(d.totalViews, 1_000_000_000_000) &&
    exact(d.fuelQuality, ...motors) && motors.every(id => count(d.fuelQuality[id], 135, 100)) &&
    exact(d.modules, ...modules) && modules.every(id => typeof d.modules[id] === 'boolean') &&
    exact(d.rocket, ...categories, 'finCount', 'finPos') && count(d.rocket.finCount, 4, 1) && count(d.rocket.finPos, 45, 8) &&
    exact(d.ownedParts, ...categories) && categories.every(key => {
      const ids = d.ownedParts[key], catalog = PARTS[key];
      return Array.isArray(ids) && ids.length <= catalog.length && new Set(ids).size === ids.length &&
        ids.includes(catalog[0].id) && ids.includes(d.rocket[key]) && ids.every(id => catalog.some(p => p.id === id));
    }),
  legacy() {
    const old = read('toward_the_sky_save_v1');
    if (!old || typeof old !== 'object' || Array.isArray(old)) return;
    const base = defaultState(), state = { ...base, ...old };
    for (const key of ['ownedParts', 'rocket', 'fuelQuality', 'modules', 'fcRules']) {
      state[key] = { ...base[key], ...old[key] };
    }
    const data = workshopData(state);
    if (this.valid(data) && !storage.get(localKey)) saveLocal(state);
    return data;
  },
};

export function saveLocal(s) {
  const { paint, decal } = s.rocket;
  const { fcRules, lastFlight, videos, flights, mytubeUploads } = s;
  storage.set(localKey, JSON.stringify({ paint, decal, fcRules, lastFlight, videos, flights, mytubeUploads }));
}

export function restoreWorkshop(data, local = read(localKey)) {
  const { bestDm, fuelQuality, rocket, ...progress } = structuredClone(data);
  const state = { ...defaultState(), ...progress, bestAlt: bestDm / 10 };
  Object.assign(state.rocket, rocket, { finPos: rocket.finPos / 100 });
  state.fuelQuality = fields(motors, id => fuelQuality[id] / 100);
  addKnowledge(state, 0); // derive level and perks from XP, never from legacy flags
  if (local) {
    state.rocket.paint = local.paint ?? state.rocket.paint;
    state.rocket.decal = local.decal ?? state.rocket.decal;
    Object.assign(state.fcRules, local.fcRules);
    if (Array.isArray(local.videos)) state.videos = local.videos;
    // A downloaded workshop is not a licence to resell unrelated footage.
    if (local.flights === state.flights && local.mytubeUploads === state.mytubeUploads) {
      state.lastFlight = local.lastFlight ?? null;
    }
  }
  return state;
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

// Use the same governor and drag in the workshop and in flight. The governor
// keeps very light experimental builds below escape velocity in this sim.
export function poweredAcceleration(force, mass, speed) {
  return Math.min(force / mass, Math.max(0, (2130 - speed) * 0.55));
}
export function gravityAt(height) {
  return 9.81 / (1 + height / 6371000) ** 2;
}
export function airDrag(speed, density, area, mass, dt) {
  // A chute can bring drag above speed/dt. Never reverse velocity in one step.
  return Math.min(speed / dt, (0.0085 * density * area * speed ** 2) / Math.max(0.15, mass));
}
function predictAltitude(dry, prop, drag, thrust, burn, staged) {
  let alt = 0,
    v = 0;
  for (let i = 0; i < (staged ? 2 : 1); i++) {
    const duration = burn * (i ? 0.72 : 1),
      steps = Math.ceil(duration * 60),
      dt = duration / steps;
    for (let j = 0; j < steps; j++) {
      const m = dry * (i ? 0.62 : 1) + (prop * (duration - (j + 1) * dt)) / burn;
      v +=
        dt *
        (poweredAcceleration(thrust * (i ? 1.45 : 1), m, v) -
          gravityAt(alt) -
          airDrag(v, Math.exp(-alt / 16000), drag, m, dt));
      alt += v * dt;
    }
  }
  while (v > 0) {
    const dt = v > 350 ? 0.15 : 0.03;
    v -= dt * (gravityAt(alt) + airDrag(v, Math.exp(-alt / 16000), drag, dry * (staged ? 0.62 : 1), dt));
    alt += dt * v;
  }
  return alt;
}

// Compute KSP-like mass, CM, CP, stability, thrust, burn time, and estimated apogee
export function computeRocketStats(state) {
  const r = state.rocket;
  const nose = getPart('nose', r.nose);
  const body = getPart('body', r.body);
  const fins = getPart('fins', r.fins);
  const fuel = getPart('fuel', r.fuel);
  const nozzle = getPart('nozzle', r.nozzle);

  const hasGlue = state.perks.includes('glue');
  const hasSand = state.perks.includes('sand');
  const hasPour = state.perks.includes('pour');

  const dryMult = hasGlue ? 0.9 : 1.0;
  const dragMult = hasSand ? 0.86 : 1.0;
  const fuelQual = (state.fuelQuality[fuel.id] || 1.0) * (hasPour ? 1.15 : 1.0);

  const finMass = fins.mass * r.finCount;
  const dryMass = (nose.mass + body.mass + finMass + nozzle.mass) * dryMult;
  const propMass = fuel.mass * Math.min(2.0, 0.7 + body.maxFuel * 0.22);
  const wetMass = dryMass + propMass;

  // Height normalized 0 (nozzle) .. 1 (nose tip)
  // CM weighted by component vertical positions
  const cmNum = nose.mass * 0.9 + body.mass * 0.5 + propMass * 0.42 + finMass * r.finPos + nozzle.mass * 0.06;
  const cmNorm = cmNum / (nose.mass + body.mass + propMass + finMass + nozzle.mass);

  // CP weighted by aerodynamic surfaces: nose pulls CP up, fins pull CP down!
  const finAero = fins.lift * (r.finCount === 1 ? 0.38 : r.finCount === 2 ? 0.85 : r.finCount === 3 ? 1.45 : 1.75);
  const bodyAero = 1.1;
  const noseAero = 0.75 + nose.cpOffset * 2.2;
  const cpNorm = (noseAero * 0.84 + bodyAero * 0.5 + finAero * r.finPos) / (noseAero + bodyAero + finAero);

  // Stability margin: CM above CP (cmNorm > cpNorm) is aerodynamically stable!
  const margin = cmNorm - cpNorm;
  const stability = margin >= 0.04 ? 'STABLE' : margin >= -0.02 ? 'TWITCHY' : 'UNSTABLE';

  const boosterMult = body.sideBoosters ? 1.9 : 1.0;
  const thrust = fuel.thrust * nozzle.eff * fuelQual * boosterMult;
  const burnTime = (fuel.burnTime + body.burnBonus * 0.55) * (body.hasStage ? 1.55 : 1.0);
  const dragCoeff = Math.max(0.03, (nose.drag + fins.drag * r.finCount * 0.35) * dragMult);
  const twr = thrust / (wetMass * 9.81);

  // Nominal fill/pressure, straight up, staging at burnout.
  const stabPen = stability === 'UNSTABLE' ? 0.35 : stability === 'TWITCHY' ? 0.78 : 1;
  const estAlt =
    twr > 1
      ? Math.round(predictAltitude(dryMass, propMass, dragCoeff, thrust, burnTime, body.hasStage) * stabPen)
      : 0;

  const maxCap = body.tier === 1 ? 2.5 : body.tier === 2 ? 8.0 : 35.0;

  return {
    nose,
    body,
    fins,
    fuel,
    nozzle,
    dryMass,
    propMass,
    wetMass,
    maxCap,
    cmNorm,
    cpNorm,
    margin,
    stability,
    thrust,
    burnTime,
    dragCoeff,
    twr,
    estAlt,
    hasChute: nozzle.hasChute,
    hasStage: !!body.hasStage,
    mode: fuel.mode,
  };
}
