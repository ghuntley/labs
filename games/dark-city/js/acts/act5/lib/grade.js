// Who darkens the picture and who lights the faces on act 5's relit sets: this act, or the renderer.
// Both switches live in T.own in tuning.js. A set may override them with `env.ownGrade` and `env.ownFaceLight`
// in the env it hands graded(), and the address bar with ?a5=nograde,grade,noface,face.
// The renderer hears the outcome as `env.graded` and `env.ownFaceLight`, both plain booleans.
// Runs without a renderer.
import { T } from './tuning.js';

// Fields of a look that set its overall level and contrast. The rest (colour, fog depth, weather) stay with the set.
export const LEVELS = ['sunI', 'amb', 'gnd', 'envI', 'fogCol', 'skyHor', 'skyGlow', 'haze', 'bounce', 'lamps', 'rim', 'rimL', 'fill', 'meter', 'exposure', 'exp', 'lift', 'toe', 'con', 'vig', 'knee'];

const asked = (() => {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('a5') : null, o = {};
  for (const w of (q || '').split(',')) { if (w === 'nograde') o.grade = false; if (w === 'grade') o.grade = true; if (w === 'noface') o.faceLight = false; if (w === 'face') o.faceLight = true; }
  return o;
})();

export const ownGrade = env => !!(asked.grade ?? env?.ownGrade ?? env?.graded ?? T.own.grade);
const faceWish = env => asked.faceLight ?? env?.faceWish ?? env?.ownFaceLight ?? T.own.faceLight;
// Whether the renderer has a face rig of its own, switched on.
export const hasRig = R => !!R && typeof R.shotLight === 'function' && R.tune?.on?.rig !== false && (R.q?.level ?? 1) > 0;
// 'auto' leaves faces to the renderer wherever it has a rig of its own.
export function ownFace(R, env) {
  const w = faceWish(env);
  if (!T.on.faceLight) return false;
  return w === 'auto' ? !hasRig(R) : !!w;
}

// The look and env a relit set hands the renderer. `rig` is how the renderer's face rig should behave there.
export function graded(look, env = {}, rig = {}) {
  const own = ownGrade(env), face = faceWish(env);
  const lookOpts = { ...look };
  if (!own) for (const k of LEVELS) delete lookOpts[k];
  const e = { ...env, graded: own, ownFaceLight: face === true, faceWish: face };
  delete e.ownGrade;
  if (own) { e.autoFill = false; e.trim = false; } // these sets are relit; the renderer's corrections would double up
  else { delete e.autoFill; if (e.trim === false) delete e.trim; }
  e.shotLight = face === true ? false : { ...T.sharedRig, ...rig, ...(typeof env.shotLight === 'object' ? env.shotLight : {}) };
  return { lookOpts, env: e };
}

// Settles who lights faces on the set now drawn. Returns true when it is this act.
// While it is, shots say nothing to the renderer's rig, since a word from a shot would wake it again.
let quiet = null;
export function settle(R, env) {
  const own = ownFace(R, env);
  quiet = own;
  if (own && hasRig(R)) R.shotLight(false);
  return own;
}
export const unsettle = () => { quiet = null; };
export const speaks = () => (quiet === null ? faceWish() !== true : !quiet);

// A shot's cue in the words of the renderer's rig. `az` is radians off the lens, positive toward screen right.
// cue.k scales the key alone, so that the gain a set gives the whole rig still holds. cue.rig passes fields through.
export function shared(cue, o = {}) {
  if (cue === undefined || cue === null) return undefined;
  if (cue === false) return false;
  const D = 180 / Math.PI, l = { ...o };
  if (cue.az !== undefined) { const a = Math.abs(cue.az) * D; l.side = cue.az >= 0 ? 'right' : 'left'; l.angle = a; l.range = [Math.max(0, a - 8), a + 8]; }
  if (cue.el !== undefined) { const e = cue.el * D; l.elevation = e; l.elRange = [e - 6, e + 6]; }
  if (Array.isArray(cue.from)) { l.from = cue.from; l.range = [30, 120]; }
  if (cue.k !== undefined) l.key = cue.k;
  if (cue.edge !== undefined) l.rim = cue.edge;
  if (cue.edgeAz !== undefined) l.rimAngle = cue.edgeAz * D;
  if (cue.fill !== undefined) l.fill = 0.08 * cue.fill;
  if (cue.color !== undefined) l.color = cue.color;
  if (cue.edgeColor !== undefined) l.rimColor = cue.edgeColor;
  if (cue.other !== undefined) l.second = cue.other;
  if (cue.who) l.subject = cue.who;
  if (cue.spread) l.reach = cue.spread * 1.3;
  if (cue.shadow !== undefined) l.shadow = cue.shadow;
  return Object.assign(l, cue.rig); // even empty, it asks for the rig at any width
}
