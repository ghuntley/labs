// The cast as the stage sees it.
import * as A from './actor.js';
import * as Old from './standin.js';
import { BUILT } from './manifest.js';
import { ROLES, MODELS, ANIMALS } from '../core/roster.js';
import { MOVES, ONCE, GAITS } from '../core/moves.js';
import { propMesh } from '../gfx/view.js';
import { known, moveFor } from './anim/animator.js';
import { sitTalk } from './anim/moods.js';

export { sitTalk };
export const POSES = A.POSES;
const built = new Set(BUILT);
export const loadRig = () => Promise.all([A.loadRig(), Old.loadRig()]);
export const trimActors = (keep, max) => [...A.trimActors(keep, max), ...Old.trimActors(keep, max)];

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
export const load = model => { const f = fileOf(model); return f[0] === '_' ? Old.loadActor(f) : A.loadActor(f); };
export function make(asset, model) {
  const animal = ANIMALS.includes(model), f = animal ? new Old.Animal(asset, model) : asset.d ? new Old.Actor(asset, model) : new A.Actor(asset, model);
  if (animal) f.body.scale.setScalar(model === 'dog' ? 0.6 : 0.4);
  f.animal = animal; f.model = model; return f;
}
// The clip or pose to play for a move name.
export function resolve(name) {
  for (let i = 0, n = name; i < 6 && n; i++) { if (known(n)) return n; if (MOVES[n] === n) break; n = MOVES[n]; }
  return moveFor(name) ? name : 'idle';
}
export const isOnce = name => ONCE.has(name);
// The upper-body overlay for a gesture made while seated.
export const seated = name => resolve(name);

const H = Math.PI / 2;
export function grip(f, name) {
  if (f.carry) return f.carry(name, name ? propMesh(name, { shadow: false }) : null);
  f.hold('h', null); f.clasp = 0; f.gripOver = null;
  if (!name || f.animal) return null;
  const m = propMesh(name, { shadow: false });
  f.hold('h', m, 'handR', [-0.09, -0.05, 0.02], [0, 0, H]); f.clasp = 0.9; f.gripOver = 'drinkHold'; return m;
}
export const gait = name => (GAITS.includes(name) ? name : 'walk');
