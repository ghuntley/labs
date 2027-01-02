// How held props sit in the hand. Each prop is measured when it is picked up, so a remodelled prop still fits.
// kind decides the way it is carried:
//   cup    upright in the fist, thumb up          ball   cradled at the chest, follows the delivery
//   hang   hanging by its handle                  club   swung from the fist, long axis out of the thumb side
//   staff  held upright beside the body           sheet  held up to read
//   small  pinched or palmed                      phone  to the ear
//   gun    barrel along the fingers               box    carried in both arms
//   tray   flat on the palm                       back   over the shoulder
//   worn   on the head
import * as THREE from '../../gfx/three.js';

const K = (kind, o = {}) => ({ kind, ...o });
export const GRIPS = {
  drink: K('cup'), coffee: K('cup'), soda: K('cup'), beer: K('cup', { at: 0.4 }), sarsaparilla: K('cup', { at: 0.4 }), carton: K('cup', { at: 0.45 }),
  bottle_k: K('cup', { at: 0.62, over: null }), bottle_v: K('cup', { at: 0.62, over: null }), pin: K('cup', { at: 0.68, over: null }),
  ball: K('ball'),
  bag: K('hang'), case: K('hang'), ringer: K('hang'), carrier: K('hang'), boombox: K('hang'), briefcase: K('hang'),
  crowbar: K('club'), bat: K('club'), sword: K('club'), shears: K('club'), mallet: K('club'), club: K('club'), plank: K('club'),
  trident: K('staff'),
  brush: K('pen'), pencil: K('pen'),
  sheet: K('sheet'), envelope: K('sheet'), clipboard: K('sheet'), record: K('sheet'), menu: K('sheet'), photo: K('sheet'),
  cellphone: K('phone'), handset: K('phone'),
  beeper: K('small'), wallet: K('small'), cash: K('small'), tape: K('small'), remote: K('small', { over: 'hands' }), notepad: K('small', { over: 'hands' }),
  burger: K('food'),
  pistol: K('gun'),
  groceries: K('box'), parcel: K('box'), urn: K('box'), coffeecan: K('box'), marmot: K('box', { turn: Math.PI / 2 }),
  pancakes: K('tray'),
  rugroll: K('back'),
  shades: K('worn', { at: 'eye' }), phones: K('worn', { at: 'ear' }),
};
const DEFAULTS = {
  cup: { g: 'glass', over: 'drinkHold' }, ball: { g: 'ball', over: 'bowlHold' }, hang: { g: 'grip', over: null }, club: { g: 'grip', over: null },
  staff: { g: 'grip', over: 'staffHold' }, pen: { g: 'pinch', over: null }, sheet: { g: 'pinch', over: 'hands' }, phone: { g: 'phone', over: null },
  small: { g: 'pinch', over: null }, food: { g: 'cup', over: 'drinkHold' }, gun: { g: 'trigger', over: null }, box: { g: 'cup', over: 'boxHold' },
  tray: { g: 'flat', over: 'trayHold' }, back: { g: 'grip', over: 'backHold' }, worn: { g: null, over: null },
};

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
    const s = M ? M.size : [0.08, 0.1, 0.08], big = Math.max(...s), thin = Math.min(...s);
    G = K(big > 0.5 && thin < 0.12 ? 'club' : big > 0.3 ? 'box' : thin < 0.02 && big > 0.12 ? 'sheet' : big < 0.1 ? 'small' : 'cup');
  }
  return { ...DEFAULTS[G.kind], ...G, name };
}

/**
 * Places `obj` in the frame of the right hand (fingers toward -X, palm toward -Y, thumb toward +Z).
 * palm: grip centre in that frame. Returns the kind's measurements for the animator.
 */
export function fit(obj, G, M, palm) {
  const { lo, hi, size: s, mid: c } = M || { lo: [-0.04, 0, -0.04], hi: [0.04, 0.1, 0.04], size: [0.08, 0.1, 0.08], mid: [0, 0.05, 0] };
  const long = s[0] > s[1] && s[0] > s[2] ? 0 : s[2] > s[1] ? 2 : 1, thin = s[0] < s[1] && s[0] < s[2] ? 0 : s[1] < s[2] ? 1 : 2;
  const ax = i => [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0];
  // pre: turns the prop so that its long axis is +Y (or its thin axis +Z)
  const pre = new THREE.Quaternion(); let L = s[1], W = s[0], D = s[2], at = [c[0], lo[1], c[2]], r = Math.min(s[0], s[2]) / 2;
  const along = (i, u) => { const p = c.slice(); p[i] = lo[i] + s[i] * u; return p; };
  const upLong = () => { if (long !== 1) pre.setFromUnitVectors(new THREE.Vector3(...ax(long)), new THREE.Vector3(0, 1, 0)); L = s[long]; r = Math.min(...s.filter((_, i) => i !== long)) / 2; };
  const faceThin = () => {
    if (thin === 1) { pre.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); L = s[2]; D = s[1]; }
    else if (thin === 0) { pre.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); W = s[2]; D = s[0]; }
  };
  const q = new THREE.Quaternion(); let off = [0, 0, 0];
  switch (G.kind) {
    case 'cup': case 'food': {
      const u = G.at ?? 0.5; at = along(1, u); r = Math.min(r, 0.06);
      orient(q, [0, 0, 1], [-1, 0, 0]); off = [0.0, -Math.max(0, r - 0.025), 0];
      break;
    }
    case 'hang': {
      at = [c[0], hi[1] - 0.02, c[2]];
      // the long side runs front to back, the prop hangs beyond the knuckles
      if (s[0] >= s[2]) orient(q, [1, 0, 0], [0, -1, 0]); else orient(q, [1, 0, 0], [0, 0, 1]);
      off = [-0.01, 0.005, 0];
      break;
    }
    case 'club': {
      upLong();
      // the handle is at the origin when the model has one there, else near the lower end
      const o = lo[long] < 0.02 && hi[long] > 0.2 && Math.abs(lo[long]) < s[long] * 0.3;
      at = o ? along(long, (0.03 - lo[long]) / s[long]) : along(long, Math.min(0.3, 0.08 / s[long]));
      if (o) for (let i = 0; i < 3; i++) if (i !== long) at[i] = 0;
      orient(q, [-0.35, 0, 1], [-1, 0, -0.35]);
      break;
    }
    case 'staff': upLong(); at = along(long, Math.min(0.6, 1.1 / L)); orient(q, [0, 0, 1], [-1, 0, 0]); break;
    case 'pen': upLong(); at = along(long, 0.3); orient(q, [-0.8, -0.5, -0.3], [0, 0, 1]); off = [-0.03, 0, 0.02]; break;
    case 'sheet': {
      faceThin();
      // held by its lower right edge, face toward the holder
      at = [c[0], c[1], c[2]];
      orient(q, [0, 0, 1], [0, -1, 0]);
      off = [-W * 0.45, -0.005, L * 0.12];
      break;
    }
    case 'phone': upLong(); at = along(long, 0.45); orient(q, [-0.6, 0, 0.8], [0, -1, 0]); break;
    case 'small': faceThin(); at = c.slice(); orient(q, [-1, 0, 0.3], [0, -1, 0]); off = [-0.02, 0, 0.01]; break;
    case 'gun': {
      // barrel along +Z, grip below the origin
      at = [0, lo[1] + s[1] * 0.4, lo[2] + s[2] * 0.18];
      orient(q, [0, 0, 1], [-1, 0, -0.1]);
      break;
    }
    default: at = c.slice();
  }
  q.multiply(pre);
  const v = new THREE.Vector3(...at).applyQuaternion(q);
  obj.quaternion.copy(q);
  obj.position.set(palm[0] + off[0] - v.x, palm[1] + off[1] - v.y, palm[2] + off[2] - v.z);
  return { L, W, D, r, top: G.kind === 'cup' || G.kind === 'food' ? s[1] * (1 - (G.at ?? 0.5)) : L / 2, size: s.slice(), mid: c.slice(), lo: lo.slice() };
}
