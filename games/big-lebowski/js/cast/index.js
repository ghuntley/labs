// The cast as the stage sees it.
import { loadRig, loadActor, trimActors, Actor, Animal, POSES } from './actor.js';
import { BUILT } from './manifest.js';
import { ROLES, MODELS, ANIMALS } from '../core/roster.js';
import { MOVES, ONCE } from '../core/moves.js';
import { propMesh } from '../gfx/view.js';
import { BUILT_MOVES, GRIPS } from './moves.js';

export { loadRig, trimActors, POSES };
const built = new Set(BUILT);
const STANDIN = { dude: '_theo', walter: '_gascoigne', donny: '_omegam', lebowski: '_xan', brandt: '_cathcart', maude: '_serena', stranger: '_george', cop: '_ssp', cop2: '_ssp', lotcop: '_ssp', chief: '_ssp' };
const M = ['_henry', '_theo', '_omegam', '_cathcart', '_george'], F = ['_julian', '_woman2', '_serena'];
// The file that holds a model's body.
export function fileOf(model) {
  if (built.has(model)) return model;
  if (ANIMALS.includes(model)) return '_dog';
  const role = MODELS[model] || model;
  if (built.has(role)) return role;
  if (STANDIN[role]) return STANDIN[role];
  const L = ROLES[role]?.sex === 'f' ? F : M; let h = 0; for (const c of model) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return L[h % L.length];
}
export const load = model => loadActor(fileOf(model));
export function make(asset, model) {
  const animal = ANIMALS.includes(model), f = animal ? new Animal(asset, model) : new Actor(asset, model);
  if (animal && !built.has(model)) f.body.scale.setScalar(model === 'dog' ? 0.6 : 0.4);
  f.animal = animal; f.model = model; return f;
}
// The clip or pose to play for a move name.
export const resolve = name => (POSES[name] || BUILT_MOVES.has(name) ? name : MOVES[name] || name);
export const isOnce = name => ONCE.has(name);
// The upper-body overlay for a gesture made while seated.
const SEATED_ACT = { shrug: 'shrugS', wave: 'raise', yes: 'nodS', nod: 'nodS', no: 'noS', headshake: 'noS', hit: 'flinchS', flinch: 'flinchS', recoil: 'flinchS', duck: 'bow', eat: 'drink', sniff: 'drink', cough: 'bow', slam: 'point', fist: 'raise', toast: 'raise', clap: 'hands', offerUp: 'offer', tip: 'facepalm', cheerOnce: 'raise', laughOnce: 'flinchS', doubletake: 'flinchS', pick: 'feel', throw: 'throw', toss: 'throw', beckon: 'offer', salute: 'facepalm' };
export const seated = name => { const r = resolve(name); return POSES[r + 'S'] ? r + 'S' : POSES[r]?.reach || POSES[r]?.over ? r : SEATED_ACT[name] || 'offer'; };

const H = Math.PI / 2;
// In the T-pose the right hand points along -X with the thumb toward +Z.
const DEFAULT_GRIP = { bone: 'handR', off: [-0.09, -0.05, 0.02], rot: [0, 0, H], clasp: 0.9, over: 'drinkHold' };
export function grip(f, name) {
  f.hold('h', null); f.clasp = 0; f.gripOver = null;
  if (!name || f.animal) return null;
  const G = { ...DEFAULT_GRIP, ...(GRIPS[name] || {}) }, m = propMesh(name, { shadow: false });
  f.hold('h', m, G.bone, G.off, G.rot.slice(0, 3)); if (G.rot[3]) m.rotation.set(...G.rot); if (G.s) m.scale.setScalar(G.s);
  f.clasp = G.clasp || 0; f.gripOver = G.over || null; return m;
}
export const gait = name => ((name === 'swagger' || name === 'stagger') && !BUILT_MOVES.has(name) ? 'walk' : name);
