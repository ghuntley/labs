// Shared state and registries for the overhaul modules. See tests/blindsight/CONTRACT.md.
import { rng } from '../../util.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
// Budgets each module plans against. level: 0 min .. 4 ultra.
export const BUDGET = {
  min: { level: 0, tex: 256, texMB: 48, tris: 150e3, calls: 120 },
  low: { level: 1, tex: 512, texMB: 96, tris: 250e3, calls: 120 },
  medium: { level: 2, tex: 1024, texMB: 150, tris: 450e3, calls: 180 },
  high: { level: 3, tex: 2048, texMB: 512, tris: 2e6, calls: 400 },
  ultra: { level: 4, tex: 2048, texMB: 900, tris: 4e6, calls: 600 },
};

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const off = new Set((params.get('off') || '').split(',').filter(Boolean));

export const hub = {
  R: null,            // the Renderer: R.r (WebGLRenderer), R.scene, R.cam, R.post, R.q, R.env
  view: null,         // the View
  tier: 'high', level: 3, budget: BUDGET.high,
  time: 0,
  comfort: { shake: 1, flash: 1, motion: 1 },
  fixed: params.has('trailer'),   // deterministic capture: advance only with dt
  services: {},       // module name -> its API object
  params,
  // ?off=all or ?off=cast,ship turns modules off, for comparison.
  on: name => !off.has('all') && !off.has(name),
  rng,
};

export function setTier(tier) { hub.tier = tier; hub.budget = BUDGET[tier] || BUDGET.high; hub.level = hub.budget.level; }

// Registries filled by modules in install().
export const reg = {
  sets: [],           // { owner, match(L) -> bool, load(L, ctx) -> handle }
  models: {},         // legacy model name -> async (ctx) => model
  bodies: {},         // legacy body name -> { load(name, ctx) -> def, create(def, o) -> figure }
  extras: {},         // extra kind -> { needs(e, q), build(S, e, ctx) }
  materials: {},      // family -> async (desc, ctx) => Material
  systems: [],        // { update(dt, t), beforeRender(R, dt, focus), setTier(tier), event(g, e), setup(view, g), clear(), dispose() }
  looks: {},          // 'set' or 'set.look' -> partial look laid over looks.js
};

export const addSet = (owner, match, load) => reg.sets.push({ owner, match: typeof match === 'function' ? match : L => [].concat(match).some(m => m === L.id || m === `${L.id}.${L.lookName}`), load });
export const addSystem = s => { reg.systems.push(s); return s; };
export const setFor = L => reg.sets.find(s => hub.on(s.owner) && s.match(L));

// Runs a module hook without letting one failure take the frame down.
const failed = new Set();
export function guard(name, f, fallback) {
  try { return f(); } catch (e) { if (!failed.has(name)) { failed.add(name); console.error(`[${name}]`, e?.stack || e); } hub.errors = (hub.errors || 0) + 1; return fallback; }
}
