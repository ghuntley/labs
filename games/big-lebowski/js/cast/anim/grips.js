// How held props sit in the hand. Each prop is measured when it is picked up, so a remodelled prop still fits.
// kind decides the way it is carried:
//   cup    upright in the fist, thumb up          ball   cradled at the chest, follows the delivery
//   hang   hanging by its handle                  club   swung from the fist, long axis out of the thumb side
//   staff  held upright beside the body           sheet  held up to read
//   small  pinched between thumb and fingers      phone  to the ear
//   gun    barrel along the fingers               box    carried in both arms
//   tray   flat on the palm                       back   over the shoulder
//   worn   on the head                            food   resting in the palm
//   pen    tip beyond the fingers                 wand   aimed along the fingers
import * as THREE from '../../gfx/three.js';
import { wrap, PAGE_TILT } from './holding.js';

const K = (kind, o = {}) => ({ kind, ...o });
// at: where along the prop the hand closes (0 bottom .. 1 top; metres above the origin for clubs). r: radius there.
// straw: where a straw ends, in the prop's frame. ear: height of a receiver's earpiece. stem: [x, y] of a short handle.
export const GRIPS = {
  drink: K('cup', { at: 0.4 }), coffee: K('cup', { mug: true }), late_mug: K('cup', { mug: true }), soda: K('cup', { at: 0.35, straw: [0.035, 0.19, 0.01] }),
  early_cocktail: K('cup', { at: 0.42, r: 0.036, straw: [0.03, 0.25, 0.005] }),
  beer: K('cup', { at: 0.36 }), sarsaparilla: K('cup', { at: 0.36 }), carton: K('cup', { at: 0.42 }),
  bottle_k: K('cup', { at: 0.42 }), bottle_v: K('cup', { at: 0.42 }), pin: K('cup', { at: 0.74, r: 0.024, over: null }),
  ball: K('ball'), late_ball: K('ball'),
  bag: K('hang'), case: K('hang'), ringer: K('hang'), carrier: K('hang'), boombox: K('hang'), briefcase: K('hang'),
  late_shopbag: K('hang', { drop: 0.04 }), late_shopbag2: K('hang', { drop: 0.04 }),
  crowbar: K('club', { at: 0.0 }), bat: K('club', { at: 0.1 }), sword: K('club', { at: 0.04 }), shears: K('club', { at: -0.12 }), mallet: K('club', { at: 0.0 }),
  club: K('club'), plank: K('club'), late_reflex: K('club', { at: 0.0, face: [1, 0, 0] }), late_spoon: K('club'),
  trident: K('staff'),
  brush: K('pen', { at: 0.55 }), pencil: K('pen', { at: 0.68 }),
  sheet: K('sheet'), envelope: K('sheet'), clipboard: K('sheet'), record: K('sheet'), late_record: K('sheet'), menu: K('sheet'), photo: K('sheet'), notepad: K('sheet'),
  cellphone: K('phone', { at: 0.28, ear: 0.18, back: 0 }), handset: K('phone', { at: 0.47, ear: 0.19, back: -0.02 }),
  beeper: K('small'), wallet: K('small'), cash: K('small'), tape: K('small'), late_card: K('small'), early_card: K('small'), early_cheque: K('small'),
  late_mirror: K('small', { over: 'showHold', stem: [0.03, -0.05] }),
  remote: K('wand'),
  burger: K('food'),
  pistol: K('gun'),
  groceries: K('box'), parcel: K('box'), urn: K('box'), coffeecan: K('box'), marmot: K('box', { turn: Math.PI / 2, over: 'cradleHold' }),
  pancakes: K('tray'),
  rugroll: K('back'),
  shades: K('worn', { at: 'eye' }), phones: K('worn', { at: 'ear' }),
};
const DEFAULTS = {
  cup: { g: 'glass', over: 'drinkHold' }, ball: { g: 'ball', over: 'bowlHold' }, hang: { g: 'grip', over: 'hangHold' }, club: { g: 'grip', over: null },
  staff: { g: 'grip', over: 'staffHold' }, pen: { g: 'nip', over: null }, sheet: { g: 'page', over: 'pageHold' }, phone: { g: 'phone', over: 'phoneHold' },
  small: { g: 'nip', over: null }, wand: { g: 'wand', over: 'wandHold' }, food: { g: 'cup', over: 'foodHold' }, gun: { g: 'trigger', over: null }, box: { g: 'cup', over: 'boxHold' },
  tray: { g: 'flat', over: 'trayHold' }, back: { g: 'cup', over: 'backHold' }, worn: { g: null, over: null },
};
const clampD = d => Math.min(0.06, Math.max(0.01, d));
/** Kinds placed in the body's frame each frame instead of being fixed to the hand. */
export const FREE = new Set(['ball', 'box', 'tray', 'back', 'staff', 'hang']);

const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3(), m4 = new THREE.Matrix4();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

/** Measures a prop. Returns { lo, hi, size, mid } in its own frame, or null while it has no geometry. */
export function measureProp(obj) {
  box.makeEmpty();
  obj.traverse(c => { if (c.geometry) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); box.union(c.geometry.boundingBox); } });
  if (box.isEmpty()) return null;
  box.getSize(size); box.getCenter(mid);
  return { lo: box.min.toArray(), hi: box.max.toArray(), size: size.toArray(), mid: mid.toArray() };
}

// Rotation taking the prop's axes so that its +Y lies along `up` and its +Z along `fwd`.
function orient(q, up, fwd) {
  Y.set(...up).normalize(); Z.set(...fwd); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
  return q.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
}

export function gripFor(name, M) {
  let G = GRIPS[name];
  if (!G) {
    const s = M ? M.size : [0.08, 0.1, 0.08], big = Math.max(...s), thin = Math.min(...s), n = String(name);
    const byName = /ball$/.test(n) && big > 0.15 ? 'ball' : /mug|cup$|glass|bottle|beer|cocktail|cream|milk/.test(n) ? 'cup' : /card$|cheque|ticket/.test(n) ? 'small'
      : /bag\d?$|case$/.test(n) ? 'hang' : /news|record$|paper|book$|menu|photo/.test(n) ? 'sheet' : /phone$/.test(n) ? 'phone' : null;
    G = K(byName || (big > 0.5 && thin < 0.12 ? 'club' : big > 0.3 ? (thin < 0.03 ? 'sheet' : 'box') : thin < 0.02 && big > 0.12 ? 'sheet' : big < 0.12 ? 'small' : 'cup'));
  }
  return { ...DEFAULTS[G.kind], ...G, name };
}

/**
 * Places `obj` in the frame of the right hand (fingers toward -X, palm toward -Y, thumb toward +Z).
 * palm: grip centre in that frame. Returns the measurements the animator needs, among them the prop's
 * hold point `c` (from the grip centre) and its axes `up` and `fwd`, all in the hand's frame.
 */
export function fit(obj, G, M, palm) {
  const { lo, hi, size: s, mid: c } = M || { lo: [-0.04, 0, -0.04], hi: [0.04, 0.1, 0.04], size: [0.08, 0.1, 0.08], mid: [0, 0.05, 0] };
  const long = s[0] > s[1] && s[0] > s[2] ? 0 : s[2] > s[1] ? 2 : 1, thin = s[0] < s[1] && s[0] < s[2] ? 0 : s[1] < s[2] ? 1 : 2;
  const ax = i => [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0];
  const k = -palm[0] / 0.0772;                       // this hand against the one the fits were measured on
  const H = (x, y, z) => [x * k - palm[0], y * k - palm[1], z * k - palm[2]];
  // pre: turns the prop so that its long axis is +Y (or its thin axis +Z)
  const pre = new THREE.Quaternion(); let L = s[1], W = s[0], D = s[2], at = [c[0], lo[1], c[2]], r = Math.min(s[0], s[2]) / 2;
  const along = (i, u) => { const p = c.slice(); p[i] = lo[i] + s[i] * u; return p; };
  const upLong = () => { if (long !== 1) pre.setFromUnitVectors(new THREE.Vector3(...ax(long)), new THREE.Vector3(0, 1, 0)); L = s[long]; r = Math.min(...s.filter((_, i) => i !== long)) / 2; };
  // a page lying flat reads with its top toward -Z
  const faceThin = () => {
    if (thin === 1) { pre.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); L = s[2]; D = s[1]; }
    else if (thin === 0) { pre.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2); W = s[2]; D = s[0]; }
  };
  // modelled about the vertical through the origin
  const centred = Math.abs(c[0]) < s[0] * 0.3 && Math.abs(c[2]) < s[2] * 0.4 && lo[0] < 0 && hi[0] > 0 && lo[2] < 0 && hi[2] > 0;
  let up = [0, 0, 1], fwd = [-1, 0, 0], off = [0, 0, 0], g = G.g, top = L / 2, lip = null, ear = 0.08;
  const hold = rad => { const w = wrap(rad / k); g = w.g; off = H(w.x, w.y, 0); };
  // the middle of a page whose lower right corner sits at p0
  const corner = (p0, inset, below) => {
    const n = Math.hypot(...up), u = up.map(v => v / n), R = [u[2], 0, -u[0]], dx = W / 2 - inset;
    return [p0[0] - R[0] * dx + u[0] * below, p0[1], p0[2] - R[2] * dx + u[2] * below];
  };
  switch (G.kind) {
    case 'cup': {
      at = along(1, G.at ?? 0.5);
      if (centred) { at[0] = 0; at[2] = 0; r = Math.min(-lo[0], hi[0], -lo[2], hi[2]); }
      r = Math.min(G.r ?? r, 0.06);
      // a mug's handle (+X) points away from the palm
      if (G.mug) fwd = [-0.9, 0.45, 0];
      hold(r); top = hi[1] - at[1];
      if (G.straw) lip = [G.straw[0] - at[0], G.straw[1] - at[1], G.straw[2] - at[2]];
      break;
    }
    case 'food': {
      // resting in the cupped palm
      at = along(1, 0.12); r = Math.min(r, 0.07); up = [0, -1, 0]; fwd = [-1, 0, 0];
      off = H(-0.105, -0.02, 0); top = s[1] * 0.88;
      break;
    }
    case 'hang': {
      top = G.drop ?? 0.015; at = [c[0], hi[1] - top, c[2]];
      if (s[2] > s[0]) { pre.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); W = s[2]; D = s[0]; }
      hold(0.014);
      break;
    }
    case 'club': {
      upLong();
      const o = lo[long] < 0.02 && hi[long] > 0.1 && Math.abs(lo[long]) < s[long] * 0.3;
      at = o ? along(long, ((G.at ?? 0.03) - lo[long]) / s[long]) : along(long, Math.min(0.3, 0.08 / s[long]));
      if (o) for (let i = 0; i < 3; i++) if (i !== long) at[i] = 0;
      if (G.face) pre.setFromUnitVectors(new THREE.Vector3(...G.face), new THREE.Vector3(0, 0, 1));
      hold(0.016); up = [-0.3, 0, 1]; fwd = [-1, 0, -0.3]; top = hi[long] - at[long];
      break;
    }
    case 'staff': upLong(); at = along(long, 0); if (centred && long === 1) { at[0] = 0; at[2] = 0; } hold(0.016); top = L; break;
    case 'pen': {
      upLong(); at = along(long, G.at ?? 0.75);
      up = [-0.7, -0.6, -0.4]; fwd = [0, 0, 1]; off = H(-0.12, -0.062, 0.03); top = hi[long] - at[long];
      break;
    }
    case 'sheet': {
      // held by its right edge, the fingers running up and inward behind it
      faceThin(); at = c.slice();
      up = [-Math.sin(PAGE_TILT), 0, Math.cos(PAGE_TILT)]; fwd = [0, -1, 0];
      off = corner(H(-0.12, -0.028 - D / 2, 0), Math.min(0.025, W * 0.25), L * 0.15); top = L / 2;
      break;
    }
    case 'phone': {
      upLong(); at = along(long, G.at ?? 0.45); if (centred) { at[0] = 0; at[2] = G.back ?? 0; }
      ear = (G.ear ?? lo[long] + L * 0.85) - at[long];
      hold(0.016); up = [-0.25, 0, 1]; fwd = [0, -1, 0]; top = L / 2;
      break;
    }
    case 'small': {
      if (G.stem) { at = [G.stem[0], G.stem[1], c[2]]; hold(0.015); fwd = [1, -0.3, 0]; top = hi[1] - at[1]; break; }
      // pinched at its lower corner, standing out beyond the fingers
      faceThin(); at = c.slice(); up = [-0.8, 0, 0.6]; fwd = [0, -1, 0];
      off = corner(H(-0.118, -0.058, 0.022), 0.012, L / 2 - 0.012); top = L / 2;
      break;
    }
    case 'wand': {
      // the emitter of a remote is at -Z and its buttons face +Y
      faceThin(); at = [c[0], c[1], c[2] + s[2] * 0.15];
      up = [-1, -0.1, 0.35]; fwd = [0, -1, 0]; off = H(-0.1, -0.04, 0.005); top = L * 0.65;
      break;
    }
    case 'gun': {
      // barrel along +Z, grip below and behind the origin
      at = [c[0], lo[1] + s[1] * 0.3, lo[2] + s[2] * 0.18];
      up = [0.1, 0, 1]; fwd = [-1, 0, 0.1]; off = H(-0.09, -0.036, 0);
      break;
    }
    default: at = c.slice();
  }
  const q = orient(new THREE.Quaternion(), up, fwd), U = Y.toArray(), F = Z.toArray();
  q.multiply(pre);
  const v = new THREE.Vector3(...at).applyQuaternion(q);
  obj.quaternion.copy(q);
  obj.position.set(palm[0] + off[0] - v.x, palm[1] + off[1] - v.y, palm[2] + off[2] - v.z);
  return { L, W, D, r, top, lip, ear, depth: G.kind === 'phone' ? clampD(hi[2] - at[2]) : 0, g, c: off, up: U, fwd: F, size: s.slice(), mid: c.slice(), lo: lo.slice(), at, pre: pre.toArray() };
}
