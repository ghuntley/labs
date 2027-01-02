// Held props: grip frames, sockets and per-kind behaviour.
import * as THREE from '../three.js';
import { B } from './skeleton.js';
import { qbasis } from './math.js';

// Grip frames for the right hand, in its canonical frame (fingers -x, palm -y, thumb +z).
// y, z: where the prop's +y and +z point. at: grip centre as fractions of palm length.
const tilt = 0.45, st = Math.sin(tilt), ct = Math.cos(tilt);
export const GRIPS = {
  blade: { y: [-st, 0, ct], z: [-ct, 0, -st], at: [-0.85, -0.35, 0.04] },
  handle: { y: [-0.17, 0, 0.985], z: [-0.985, 0, -0.17], at: [-0.85, -0.36, 0.02] },
  cup: { y: [0, 0, 1], z: [-1, 0, 0], at: [-0.8, -0.55, 0.05] },
  gun: { y: [0, 0, 1], z: [-1, 0, 0], at: [-0.72, -0.33, -0.05] },
  flat: { y: [-1, 0, 0], z: [0, -1, 0], at: [-0.85, -0.25, 0] },
  shield: { y: [0, 0, 1], z: [0, 1, 0], at: [-0.3, 0.45, 0] },
  hang: { y: [0, 0, -1], z: [-1, 0, 0], at: [-0.95, -0.3, 0] },
  palm: { y: [0, -1, 0], z: [-1, 0, 0], at: [-0.7, -0.3, 0] },
  // a book or sheet held by its edge: +y up the page, +z out of the reading face, origin at its centre
  book: { y: [-0.8, 0, 0.6], z: [0, -1, 0], at: [-1.9, -0.3, -0.75] },
  edge: { y: [-0.8, 0, 0.6], z: [0, -1, 0], at: [-1.18, -0.3, 0.21] },
  under: { y: [-1, 0, 0], z: [0, 0, 1], at: [-0.75, -0.4, 0] },
};

// kind -> grip frame, finger pose, stance (gait set), two-handed support point, carry layer.
export const KINDS = {
  sword: { grip: 'blade', hand: 'grip', stance: 'sword', tip: [0, 0.9, 0] },
  dagger: { grip: 'blade', hand: 'grip', stance: 'sword', tip: [0, 0.3, 0] },
  axe: { grip: 'blade', hand: 'grip', stance: 'sword', tip: [0, 0.6, 0] },
  hammer: { grip: 'blade', hand: 'grip', tip: [0, 0.35, 0] },
  club: { grip: 'blade', hand: 'grip', stance: 'sword', tip: [0, 0.6, 0] },
  tool: { grip: 'blade', hand: 'grip' },
  greatsword: { grip: 'blade', hand: 'grip', stance: 'greatsword', support: [0, -0.11, 0], two: true, tip: [0, 1.2, 0] },
  spear: { grip: 'blade', hand: 'grip', stance: 'spear', support: [0, 0.45, 0], two: true, tip: [0, 1.3, 0] },
  staff: { grip: 'handle', hand: 'grip', tip: [0, 0.8, 0] },
  shield: { grip: 'shield', hand: 'grip', side: 'L' },
  bow: { grip: 'handle', hand: 'grip', side: 'L', stance: 'bow' },
  pistol: { grip: 'gun', hand: 'trigger', stance: 'pistol', tip: [0, 0.07, 0.16] },
  rifle: { grip: 'gun', hand: 'trigger', stance: 'rifle', support: [0, 0.05, 0.3], supportGrip: 'under', two: true, tip: [0, 0.09, 0.65] },
  torch: { grip: 'handle', hand: 'grip', carry: 'carry_torch' },
  cup: { grip: 'cup', hand: 'glass', carry: 'drink_idle' },
  bottle: { grip: 'cup', hand: 'glass', carry: 'drink_idle' },
  book: { grip: 'book', hand: 'paper', support: [-0.12, 0, 0], supportGrip: 'edge', two: true },
  paper: { grip: 'book', hand: 'paper', support: [-0.1, 0, 0], supportGrip: 'edge', two: true },
  phone: { grip: 'flat', hand: 'paper' },
  box: { grip: 'palm', hand: 'flat', stance: 'carry', support: [0, 0.3, 0], supportGrip: 'palm', two: true },
  lantern: { grip: 'hang', hand: 'hook' },
  generic: { grip: 'handle', hand: 'grip' },
};

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

// Rotation and offset taking prop space into the canonical hand frame of `side` (0 L, 1 R).
export function gripFrame(name, side, palm) {
  const g = GRIPS[name] || GRIPS.handle, s = side ? 1 : -1;
  const y = unit([g.y[0] * s, g.y[1], g.y[2]]);
  let z = [g.z[0] * s, g.z[1], g.z[2]];
  const x = unit(cross(y, z)); z = cross(x, y);
  const q = Array.from(qbasis(new Float64Array(4), 0, ...x, ...y, ...z));
  return { q, at: [g.at[0] * s * palm, g.at[1] * palm, g.at[2] * palm] };
}

export function socketsOf(obj) { return obj?.userData?.sockets || obj?.userData?.kit?.sockets || {}; }
export function socketPoint(obj, name) {
  const s = socketsOf(obj)[name];
  if (!s) return null;
  if (Array.isArray(s)) return s; if (s.isVector3 || s.x !== undefined) return [s.x, s.y, s.z];
  if (s.pos) return s.pos; if (s.position) return [s.position.x, s.position.y, s.position.z];
  return null;
}

const BODY_SOCKETS = { back: ['chest2', [0, 0.05, -0.16]], chest: ['chest2', [0, 0.02, 0.14]], head: ['head', [0, 0.2, 0.02]], hipL: ['hips', [0.19, -0.02, 0]], hipR: ['hips', [-0.19, -0.02, 0]], hips: ['hips', [0, 0, 0]] };

// An Object3D on the figure to parent things to. Hand sockets use the grip convention.
export function socket(figure, skel, name, grip = 'handle') {
  const key = name + ':' + grip;
  const cache = (figure._animSockets ||= {});
  if (cache[key]) return cache[key];
  const o = new THREE.Object3D(); o.name = 'socket_' + name;
  if (name === 'handL' || name === 'handR') {
    const side = name === 'handR' ? 1 : 0, f = gripFrame(grip, side, skel.palm), b = B[name];
    // canonical hand frame -> figure hand frame
    const A = skel.A.subarray(b * 4, b * 4 + 4), inv = new THREE.Quaternion(-A[0], -A[1], -A[2], A[3]);
    o.position.fromArray(f.at).applyQuaternion(inv);
    o.quaternion.fromArray(f.q).premultiply(inv);
    figure.bone(name).add(o);
  } else {
    const cast = figure.socket?.(name);
    if (cast && cast !== figure.bone(name)) return (cache[key] = cast);
    const d = BODY_SOCKETS[name];
    if (d) { o.position.fromArray(d[1]).multiplyScalar(skel.scale); figure.bone(d[0]).add(o); }
    else (figure.bone(name) || figure.root).add(o);
  }
  return (cache[key] = o);
}
