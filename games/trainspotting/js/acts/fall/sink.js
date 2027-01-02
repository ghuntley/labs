// The red carpet trench of `overdose`: a lining that sinks with the body, and the same walls carried along afterwards.
import { clamp } from './kit.js';
import { scrap, beforeDraw } from './fx.js';

// Half width, half length and depth of the trench in sets/trench.py.
export const TW = 0.56, TL = 1.2, TD = 2.3;
const TILE = 1.1, FRINGE = [0.66553, 0.16862, 0.98486, 0.32096];

// A mesh wearing one of the world's surfaces with its relief intact. Light comes from the room unless `bake` is filled in.
export function relief(kit, name, geo, { shadow = false } = {}) {
  const { THREE } = kit, n = geo.attributes.position.count;
  if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  if (!geo.attributes.bake) { const b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { b[i * 4] = 1; b[i * 4 + 3] = 0.45; } geo.setAttribute('bake', new THREE.BufferAttribute(b, 4)); }
  geo.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n * 4).fill(160), 4));
  const have = kit.view.world.children.find(o => o.isMesh && o.userData.m === name)?.material;
  const stand = have || new THREE.MeshBasicMaterial({ visible: false }), m = new THREE.Mesh(geo, stand);
  m.userData.m = name; m.receiveShadow = true; m.castShadow = shadow; m.frustumCulled = false;
  if (!have) import('../../gfx/materials.js').then(M => M.surface(name, { bake: true })).then(s => { m.material = s; stand.dispose(); }).catch(() => {});
  return m;
}

// Four walls round a rectangle, each a grid running from a rolled lip at the top down to the floor, and the floor itself.
// set(w, l, depth, lip, bulge, t) reshapes it. The opening lies in y=0 and the walls run down toward -y.
function shaft(kit, { seg = 12, rows = 14, floor = true, dark = 0.6, skirt = 0.08, fringe = 0.045, lit, side, tile = TILE } = {}) {
  const { THREE } = kit, grp = new THREE.Group(), LIP = 4, R = rows + LIP + 1;
  const pos = [], idx = [], sides = [];
  let n = 0;
  for (let s = 0; s < 4; s++) {
    const C = s % 2 ? seg * 2 : seg, o = n; sides.push({ s, C, o });
    for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) if (j < R - 1 && i < C) { const a = o + j * (C + 1) + i, b = a + C + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    n += R * (C + 1);
  }
  const fo = n, FX = 6, FZ = 12;
  if (floor) { for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) { const a = fo + j * (FX + 1) + i, b = a + FX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } n += (FX + 1) * (FZ + 1); }
  const geo = new THREE.BufferGeometry(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), Cc = new Float32Array(n * 3), B = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { B[i * 4] = 1; B[i * 4 + 3] = 0.45; if (lit) { B[i * 4 + 1] = lit[0]; B[i * 4 + 2] = lit[1]; } }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); geo.setAttribute('bake', new THREE.BufferAttribute(B, 4)); geo.setIndex(idx);
  grp.add(relief(kit, 's_pile', geo, { shadow: floor }));

  // tufts standing proud of the lip
  let fgeo = null, FP = null; const FN = 10;
  if (fringe && kit.q.mat) {
    const fu = [], fi = []; FP = new Float32Array(4 * FN * 4 * 3); const fn = new Float32Array(FP.length);
    for (let q = 0; q < 4 * FN; q++) {
      const [u0, v0, u1, v1] = FRINGE, f = q % 2 ? [u1, u0] : [u0, u1];
      fu.push(f[0], v0, f[1], v0, f[1], v1, f[0], v1); const a = q * 4; fi.push(a, a + 1, a + 2, a, a + 2, a + 3, a, a + 2, a + 1, a, a + 3, a + 2);
    }
    fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.BufferAttribute(FP, 3)); fgeo.setAttribute('normal', new THREE.BufferAttribute(fn, 3));
    fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fgeo.setIndex(fi);
    const fm = relief(kit, 's_marks', fgeo); fm.renderOrder = 1; grp.add(fm);
    if (lit) { const b = fgeo.attributes.bake.array; for (let i = 0; i < b.length; i += 4) { b[i + 1] = lit[0]; b[i + 2] = lit[1]; } }
  }
  // side s: outward normal and the direction along it
  const D = [[0, -1, 1, 0], [1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1]];
  const set = (w, l, depth, lip = 0.05, bulge = 0, t = 0, gain = 1) => {
    const r = Math.min(lip, depth * 0.5);
    for (const { s, C, o } of sides) {
      const [ox, oz, ax, az] = D[s], out = ox ? w : l, half = ox ? l : w;
      for (let j = 0; j < R; j++) {
        let d, y, ny, nn, run;
        if (j <= LIP) { const a = (j / LIP) * Math.PI / 2; d = r * (1 - Math.sin(a)) + (j === 0 ? skirt : 0); y = -r * (1 - Math.cos(a)) + (j === 0 ? 0.002 : 0); ny = Math.cos(a); nn = Math.sin(a); run = depth + (j === 0 ? skirt : 0) + r * (Math.PI / 2 - a) - r; }
        else { const u = (j - LIP) / rows; d = 0; y = -r - (depth - r) * u; ny = 0; nn = 1; run = depth + y; }
        const k = clamp(-y / Math.max(depth, 0.5), 0, 1);
        for (let i = 0; i <= C; i++) {
          const u = i / C * 2 - 1, e = (1 - u * u), v = j <= LIP ? 0 : Math.sin(Math.PI * (j - LIP) / rows);
          const wob = (Math.sin(u * 5 + s * 2 + y * 3) * 0.006 + Math.sin(u * 11 - y * 7 + s) * 0.003) * v - bulge * e * v * (0.7 + 0.3 * Math.sin(t * 5 + u * 2 + s));
          const along = u * (half + d), off = out + d + wob, q = o + j * (C + 1) + i;
          P[q * 3] = ox * off + ax * along; P[q * 3 + 1] = y; P[q * 3 + 2] = oz * off + az * along;
          N[q * 3] = -ox * nn; N[q * 3 + 1] = ny; N[q * 3 + 2] = -oz * nn;
          const T = tile; U[q * 2] = (along + s * 3.1) / T; U[q * 2 + 1] = run / T;
          const corner = 1 - 0.35 * Math.pow(Math.abs(u), 8) * (j > LIP ? 1 : 0), g = gain * (side ? side[s] : 1) * (1 - dark * k) * corner * (j === R - 1 ? 0.75 : 1);
          Cc[q * 3] = Cc[q * 3 + 1] = Cc[q * 3 + 2] = g; B[q * 4] = 0.55 + 0.45 * corner * (1 - k * 0.5);
        }
      }
      if (FP) for (let f = 0; f < FN; f++) {
        const a0 = (f / FN * 2 - 1) * half, a1 = ((f + 1) / FN * 2 - 1) * half, h = fringe * Math.min(1, depth * 4), q = (s * FN + f) * 12, fn = fgeo.attributes.normal.array;
        [[a0, 0], [a1, 0], [a1, 1], [a0, 1]].forEach(([al, up], c) => {
          const off = out + r * 0.3 - up * h * 0.7, y = -r * 0.7 + up * h * 0.7;
          FP[q + c * 3] = ox * off + ax * al; FP[q + c * 3 + 1] = y; FP[q + c * 3 + 2] = oz * off + az * al; fn[q + c * 3] = -ox; fn[q + c * 3 + 1] = 0.2; fn[q + c * 3 + 2] = -oz;
        });
      }
    }
    if (floor) for (let j = 0; j <= FZ; j++) for (let i = 0; i <= FX; i++) {
      const q = fo + j * (FX + 1) + i, x = (i / FX * 2 - 1) * w, z = (j / FZ * 2 - 1) * l, edge = Math.min(w - Math.abs(x), l - Math.abs(z));
      P[q * 3] = x; P[q * 3 + 1] = -depth + 0.004; P[q * 3 + 2] = z; N[q * 3] = 0; N[q * 3 + 1] = 1; N[q * 3 + 2] = 0; U[q * 2] = x / TILE; U[q * 2 + 1] = z / TILE;
      const g = gain * (1 - dark * clamp(depth / TD, 0, 1) * 0.7) * (0.7 + 0.3 * clamp(edge / 0.25, 0, 1) + (depth < 0.05 ? 0.3 * (1 - clamp(edge / 0.25, 0, 1)) : 0));
      Cc[q * 3] = Cc[q * 3 + 1] = Cc[q * 3 + 2] = g;
    }
    for (const a of ['position', 'normal', 'uv', 'color', 'bake']) geo.attributes[a].needsUpdate = true;
    if (fgeo) { fgeo.attributes.position.needsUpdate = fgeo.attributes.normal.needsUpdate = true; }
  };
  return { grp, set };
}

// The lining of the trench in the floor. st: { depth, squeeze, pulse }
export function lining(g, st) {
  return g.gfx(kit => {
    const S = shaft(kit, kit.q.mat < 2 ? { seg: 6, rows: 8 } : {}); kit.add(S.grp);
    return {
      update: () => {
        const t = g.time, m = g.motion ?? 1, p = st.pulse || 0, br = (Math.sin(t * 1.3) * 0.012 + p * 0.06 * (0.6 + 0.4 * Math.sin(t * 7))) * m;
        S.set(TW * (1 - (st.squeeze || 0) - br), TL, Math.max(0.004, st.depth), 0.06, (0.02 + p * 0.08) * m, t, 0.8);
      },
      dispose: () => scrap(kit),
    };
  });
}

// The trench travels with him: real carpeted walls held round the lens. st: { k (0 hides it), s (how far the walls close in), jolt }
export function carried(g, st, { w = 0.24, l = 0.7, depth = 0.75, lit = [0.7, 0.6], gain = 1.5, off = 0.04, turn = 0.14, pitch = 0.06 } = {}) {
  return g.gfx(kit => {
    const S = shaft(kit, { seg: 6, rows: 8, floor: false, dark: 0.75, skirt: 0.3, fringe: 0.03, lit, side: [0.5, 0.35, 0.5, 1.6], tile: 0.7 }), hold = kit.add(new kit.THREE.Group());
    hold.add(S.grp); S.grp.rotation.order = 'YXZ'; S.grp.rotation.set(-Math.PI / 2 + pitch, turn, 0); S.grp.position.z = -depth + 0.15; // opening ahead of the lens, long side upright
    const place = () => {
      hold.visible = st.k > 0.01; if (!hold.visible) return;
      const c = kit.camera; hold.position.copy(c.position); hold.quaternion.copy(c.quaternion);
      const t = g.time, m = g.motion ?? 1, j = (st.jolt || 0) * m;
      S.grp.position.x = off + Math.sin(t * 1.1) * 0.006 * m; S.grp.position.y = j * 0.02;
      S.set(w * (1 - (st.s || 0) * 1.5) * (1 + (1 - st.k) * 2) + Math.sin(t * 1.5) * 0.004 * m, l, depth, 0.03, 0.01 * m, t, gain);
      hold.updateMatrixWorld(true);
    };
    // the lens moves after custom drawing is updated, so follow it as the frame is drawn
    const stop = beforeDraw(kit, place);
    return { dispose: () => { stop(); scrap(kit); } };
  });
}

// ------------------------------------------------------------ how he lies. Whole poses for shape.js: the head toward -Z, +X his left.
const H = Math.PI / 2, S = Math.sin, L_ = (a, b, k) => a + (b - a) * k, mixv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const SIDES = [['L', 1], ['R', -1]];
export const LIE = {
  // tipping over backward from sitting, knees up. k: 0 half sitting, 1 flat out.
  topple(K, p, t, k) {
    const a = L_(1.05, H, k), br = S(t * 0.9) * 0.01;
    K.whole(0, L_(0.05, 0.11, k), 0, a);
    K.curl(0.18 * (1 - k) + br); K.head(L_(-0.35, 0.05, k), 0.1 * k);
    for (const [s, g] of SIDES) {
      const far = s === 'L' ? 0.06 : 0;
      K.foot(s, [g * L_(0.16, 0.2, k), L_(0.09, 0.09, k), L_(0.55 + far, 0.74 + far, k)], [g * 0.25, 1, 0.2], [L_(-0.15, -1.0, k), g * 0.3, 0]);
      const sh = K.at('upperArm' + s);
      const up = [sh.x + g * 0.04, sh.y + 0.12, sh.z + 0.42], down = s === 'L' ? [0.36, 0.04, 0.08] : [-0.04, 0.27, -0.1];
      K.hand(s, mixv(up, down, k), { palm: mixv([-g, 0, 0.2], s === 'L' ? [0.2, 1, 0] : [0, -1, 0], k), fingers: mixv([0, 0.5, 1], s === 'L' ? [0.2, 0, 1] : [1, 0, 0.2], k), elbow: [g, -0.6, -0.3], curl: 0.6 });
    }
    K.coat();
  },
  // gone under: one hand on the chest, the other arm trailing, head lolled
  under(K, p, t) {
    K.whole(0, 0.12, 0, H, 0.1);
    K.curl(0.06 + S(t * 0.7) * 0.01, -0.1); K.head(0.15, -0.3, -0.1);
    K.foot('L', [0.2, 0.09, 0.8], [0.6, 1, 0], [-1.05, 0.45, 0]); K.foot('R', [-0.2, 0.1, 0.66], [-0.8, 1, 0], [-0.8, -0.5, 0]);
    K.hand('L', K.on('chest', -0.02, 0.06, 0.16), { palm: [0, -1, 0], fingers: [-1, 0, -0.35], elbow: [1, -0.4, 0.4], curl: 0.45 });
    K.hand('R', [-0.4, 0.04, 0.06], { palm: [0.3, 1, 0], fingers: [-0.2, 0.05, 1], elbow: [-1, 0.1, -0.2], curl: 0.65 });
    K.coat();
  },
  // flat on the tarmac, chin up, one arm flung out
  laid(K, p, t) {
    K.whole(0, 0.12, 0, H);
    K.curl(S(t * 0.7) * 0.008); K.head(-0.35, 0.3);
    K.foot('L', [0.2, 0.09, 0.82], [0.5, 1, 0], [-1.1, 0.5, 0]); K.foot('R', [-0.22, 0.09, 0.8], [-0.5, 1, 0], [-1.1, -0.5, 0]);
    K.hand('L', [0.5, 0.04, 0.02], { palm: [0, 1, 0], fingers: [0.5, 0, 1], elbow: [1, 0, -0.3], curl: 0.55 });
    K.hand('R', [-0.42, 0.04, 0.08], { palm: [0.2, 1, 0], fingers: [-0.3, 0, 1], elbow: [-1, 0, -0.2], curl: 0.6 });
    K.coat();
  },
};

// The same, cheated for a lens on the ground beside the head: the body falls away out of frame.
LIE.sunk = (K, p, t) => { LIE.laid(K, p, t); K.tip(0.4, K.at('head')); K.head(0.1, 0.2); };

// Kneeling at an edge `edge` metres ahead and leaning out over it to look down.
export const peerOver = (edge = 0.3) => (K, p, t) => {
  K.whole(0, 0.4, 0.05, -1.15);
  K.curl(0.55 + S(t * 1.1) * 0.02); K.head(0.0, S(t * 0.6) * 0.12);
  for (const [s, g] of SIDES) {
    K.foot(s, [g * 0.17, 0.1, -0.4], [g * 0.2, -0.6, 1], [2.4, 0, 0]);
    K.hand(s, [g * 0.24, 0.03, edge - 0.06], { palm: [0, -1, 0], fingers: [-g * 0.2, -0.1, 1], elbow: [g, 0.2, -0.6], curl: 0.7 });
  }
  K.coat();
};

// ------------------------------------------------------------ hauling a limp body
// Shapes for shape.js. `by` hauls `who`. For 'feet' the hauler backs away facing the body; for 'arms' the hauler backs away behind its head.
// `ground(x, z)` gives the height of the floor in the world under the body being hauled.
export function haul(by, who, mode = 'feet', o = {}) {
  const st = { pull: 0, lift: o.lift ?? 0.75, ahead: o.ahead ?? 0.4, gap: o.gap ?? 0.14, ...o };
  const floor = (K, x, z) => { if (!st.ground) return 0; const w = K.out([x, 0, z]); w.y = st.ground(w.x, w.z); return K.world(w).y; };
  if (mode === 'feet') {
    by.shape = (K, p, t) => {
      K.hips(0, -(st.dip ?? 0.16) - st.pull * 0.03, -0.12); K.lean((st.lean ?? 0.5) - st.pull * 0.12); K.head(st.head ?? 0.1);
      for (const [s, g] of SIDES) {
        const sh = K.at('upperArm' + s), to = K.V(g * st.gap, st.lift + st.pull * 0.05, st.ahead - st.pull * 0.06), d = to.clone().sub(sh), R = K.reach(s) * 0.98;
        if (d.length() > R) to.copy(sh).addScaledVector(d.normalize(), R);
        K.hand(s, to, { palm: [-g, -0.4, 0], fingers: [0, -0.6, 0.8], elbow: [g * 0.7, -0.5, -0.6], curl: 1.2 });
      }
    };
    who.shape = (K, p, t) => {
      K.whole(0, 0.13, 0, H - 0.12);
      K.curl(0.12); K.head(0.35 + st.pull * 0.1, 0.35);
      for (const [s, g] of SIDES) {
        const to = K.of(by, 'palm' + (s === 'L' ? 'R' : 'L'));
        if (to) { to.x -= g * 0.04; to.y -= 0.02; K.foot(s, to, [g * 0.6, 1, 0], [-1.3, g * 0.3, 0]); }
        const sh = K.at('upperArm' + s), x = sh.x + g * (s === 'L' ? 0.24 : 0.18), z = sh.z - (s === 'L' ? 0.4 : 0.28);
        K.hand(s, [x, floor(K, x, z) + 0.05, z], { palm: [0, 1, 0], fingers: [g * 0.4, 0, -1], elbow: [g, 0.3, 0.3], curl: 0.6 });
      }
      K.coat();
    };
  } else {
    // held up under the arms against the hauler's chest, heels dragging
    who.shape = (K, p, t) => {
      K.whole(0, st.seat ?? 0.72, 0, 0.15);
      K.curl(0.25); K.head(0.55 + S(t * 3) * 0.05, 0.3, 0.25); K.shrug(1);
      for (const [s, g] of SIDES) {
        const x = g * 0.15, z = s === 'L' ? 0.45 : 0.32;
        K.foot(s, [x, floor(K, x, z) + 0.1, z], [g * 0.4, 1, 0.5], [-0.9, g * 0.4, 0]);
        const sh = K.at('upperArm' + s); K.hand(s, [sh.x + g * 0.2, sh.y - 0.38, sh.z + 0.25], { palm: [-g * 0.5, -0.5, -0.5], fingers: [g * 0.2, -1, 0.4], elbow: [g, 0.6, -0.2], curl: 0.5 });
      }
      K.coat();
    };
    by.shape = (K, p, t) => {
      K.hips(0, -0.12, -0.08); K.lean(0.12 - st.pull * 0.08); K.head(0.2);
      const c = K.of(who, 'chest'); if (!c) return;
      for (const [s, g] of SIDES) K.hand(s, [c.x + g * 0.04, c.y + (s === 'L' ? 0.08 : 0.03), c.z + 0.16], { palm: [0, 0.2, -1], fingers: [-g, -0.2, 0], elbow: [g, -0.2, -0.3], curl: 0.9 });
    };
  }
  st.end = () => { by.shape = null; who.shape = null; };
  return st;
}
