// The backward dodge as the film holds it: hips high over bent legs, the back arched until the
// shoulders hang below the belt, and the coat falling away behind him. Laid over `matrix_dodge`.
import * as THREE from '../../../vendor/three.module.min.js';
import { overlay, rot } from './pose.js';
import { TUNE as T } from '../tuning.js';

// Shape of the held arch for a 1.8 m body. Figure frame: +X left, +Y up, +Z ahead.
export const ARCH = {
  hips: [0, 0.62, -0.1],
  // [lean back, twist toward his left, side bend] in degrees
  pelvis: [-56, 3, 0],
  spine: [[-22, 5, 0], [-26, 7, 0], [-24, 7, 0]],
  neck: [18, 12, 0], head: [18, 20, 0],
  // The chest and face open toward the circling camera: twist early on and at the end.
  open: [-1.4, 1.2], gaze: [-1.6, 1.1], chin: 10,
  footL: [0.3, 0.12, 0.2], footR: [-0.3, 0.15, 0.1],
  kneeL: [0.45, 1.2, 1], kneeR: [-0.5, 1.2, 1],
  toeL: [0.45, -0.15, 1], toeR: [-0.5, -0.4, 1],
  // Arms trade places as the camera crosses in front, so the raised one is always on the far side.
  // Given for the left arm: the raised wrist stays put between the rounds; the low one hangs from its shoulder.
  swap: [0.52, 0.74],
  high: [0.4, 1.02, -0.6], highElbow: [1, -0.3, -0.6], highPalm: [-0.4, 0, 1],
  low: [0.48, -0.06, -0.25], lowElbow: [0.2, -0.6, -1], lowPalm: [0.2, -0.5, 1],
  swing: [0.12, 0, 0.1],
};
const RAD = Math.PI / 180;
// Lean first, then twist about the spine.
const curl = (p, y, r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p * RAD, y * RAD, r * RAD, 'XZY'));

export function arch(P, u = 0, A = ARCH) {
  const k = P.k, s = v => v.map(c => c * k), sink = u * 0.02;
  const [hx, hy, hz] = s(A.hips);
  const e = smooth((u - A.swap[0]) / (A.swap[1] - A.swap[0])), tw = A.open[0] + (A.open[1] - A.open[0]) * e, gz = A.gaze[0] + (A.gaze[1] - A.gaze[0]) * e;
  P.hips([hx, hy - sink, hz], curl(A.pelvis[0] - u * 2, A.pelvis[1] * tw, A.pelvis[2]));
  ['spine', 'chest', 'upperChest'].forEach((n, i) => { const [p, y, r] = A.spine[i]; P.b[n].quaternion.copy(curl(p - u, y * tw, r)); });
  P.b.neck.quaternion.copy(curl(A.neck[0] + A.chin * (1 - e), A.neck[1] * gz, A.neck[2])); P.b.head.quaternion.copy(curl(A.head[0], A.head[1] * gz, A.head[2]));
  P.b.shoulderL.quaternion.copy(rot(0, 0, 12 * (1 - e))); P.b.shoulderR.quaternion.copy(rot(0, 0, -12 * e));
  for (const c of ['L', 'R']) {
    P.reach('leg' + c, s(A['foot' + c]), A['knee' + c]); P.foot(c, A['toe' + c]);
    P.b['toe' + c].quaternion.identity();
    const sg = c === 'L' ? 1 : -1, up = c === 'L' ? 1 - e : e, m = v => [v[0] * sg, v[1], v[2]];
    const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * up);
    const sh = P.at('upperArm' + c), o = s(m(A.low)), bow = Math.sin(up * Math.PI), sw = s(m(A.swing));
    const w = mix([sh.x + o[0], Math.max(0.2 * k, sh.y + o[1]), sh.z + o[2]], s(m(A.high))).map((v, i) => v + sw[i] * bow);
    P.reach('arm' + c, w, mix(m(A.lowElbow), m(A.highElbow)));
    const el = P.at('foreArm' + c), h = P.at('hand' + c);
    P.hand(c, [h.x - el.x, h.y - el.y, h.z - el.z], mix(m(A.lowPalm), m(A.highPalm)));
  }
}

// Guide for the coat tails while he hangs in the arch: front panels slip off the thighs around the
// outside of each hip, and the whole skirt billows down and back beneath his torso.
function fall(cloth, p, out, w) {
  const D = p.drape, { R, C, r0 } = D, f = cloth.fig, e = f.root.matrixWorld.elements, k = f.scale || 1;
  const lx = e[0], lz = e[2], fx = e[8], fz = e[10];
  const gy = (cloth.gy > -1e8 ? cloth.gy : e[13]) + 0.025;
  const [L, Rt] = cloth.legs, cx = (L.hip[0] + Rt.hip[0]) / 2, cy = (L.hip[1] + Rt.hip[1]) / 2, cz = (L.hip[2] + Rt.hip[2]) / 2;
  const loc = (x, y, z) => { const dx = x - cx, dz = z - cz; return [dx * lx + dz * lz, y - cy, dx * fx + dz * fz]; };
  const ra = D.rest[0].r0, floor = gy - cy;
  for (let c = 0; c < C; c++) {
    const th = D.th[c], sg = th >= 0 ? 1 : -1, u = Math.min(1, Math.max(0, (Math.abs(th) - 0.25) / 2.8));   // 0 front edge .. 1 back
    const hip = Math.abs(loc(...(sg > 0 ? L : Rt).hip)[0]);
    const i0 = (r0 * C + c) * 3, [ax, ay, az] = loc(out[i0], out[i0 + 1], out[i0 + 2]);
    const front = Math.max(0, 1 - u / 0.5);
    // Path: out around the hip, down past the seat, then streaming back along the floor.
    const side = hip + ra + 0.06 * k;
    const fan = sg * (0.66 - 0.63 * u) * k;
    const path = [[ax, ay, az],
      [ax + (sg * (side + 0.02) - ax) * front + sg * 0.03 * (1 - front), ay - (0.06 + 0.08 * u) * k, az - (0.04 + 0.06 * u) * k],
      [sg * (side + 0.06 * k) * (1 - u * u) + ax * u * u, -0.2 * k - 0.04 * u, -0.16 * k - 0.1 * u],
      [fan * 0.9, floor * 0.75, -0.3 * k - 0.12 * u],
      [fan * 1.05, floor, -0.5 * k - 0.22 * u],
      [fan * 1.15, floor, -1.6 * k]];
    let j = 0, [x, y, z] = path[0], run = 0;
    for (let r = r0 + 1; r < R; r++) {
      const i = r * C + c; let rem = p.seg[i]; run += rem; const t = run / D.len[c];
      while (j < path.length - 1) {
        const [tx, ty, tz] = path[j + 1], d = Math.hypot(tx - x, ty - y, tz - z);
        if (d > rem) { const q = rem / d; x += (tx - x) * q; y += (ty - y) * q; z += (tz - z) * q; break; }
        rem -= d; x = tx; y = ty; z = tz; j++;
      }
      const fold = Math.sin(c * 1.7 + t * 2.5) * 0.05 * t * k, px = x + fold, py = Math.max(floor, y) + Math.max(0, fold) * 1.6;
      const X = cx + px * lx + z * fx, Y = cy + py, Z = cz + px * lz + z * fz, o = i * 3;
      out[o] += (X - out[o]) * w; out[o + 1] += (Y - out[o + 1]) * w; out[o + 2] += (Z - out[o + 2]) * w;
    }
  }
}

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// Lay the arch over one figure. state(actor, dt) -> { w, u } or null.
export function archOver(f, state) {
  let w = 0, u = 0;
  const shape = P => arch(P, u);
  shape.weight = (dt, a) => { const s = state(a, dt); w = s ? smooth(s.w) : 0; if (s) u = s.u || 0; return w; };
  const O = overlay(f, shape); if (!O) return null;
  const cloth = f.fig.cloth, p = cloth?.pieces?.find?.(q => q.drape && q.d?.opens && !q.d.closed);
  let undo = null;
  // Cast that parts coats by itself does this better, asked for with `coatPart`. The guide below is for older cast.
  const parted = !!(p?.drape.parter && p.drape.ctl);
  if (p && !parted && typeof cloth.targets === 'function' && cloth.legs?.[0]?.hip && p.drape.th && p.drape.rest && p.seg && p.x && p.o) {
    const targets = cloth.targets;
    cloth.targets = function () {
      targets.call(this);
      if (w <= 0) return;
      fall(this, p, p.g, w);
      // Time nearly stands still here, so carry the cloth along with its guide.
      if (!this.fresh) for (let i = 0; i < p.n * 3; i++) { const d = (p.g[i] - p.x[i]) * w * 0.85; p.x[i] += d; p.o[i] += d; }
    };
    undo = () => { delete cloth.targets; };
  }
  return { P: O.P, parted, off() { w = 0; O.off(); undo?.(); } };
}

// Follows the dodge that orbit.js marks on an actor, easing out when he drops to the floor.
export function archDriver(V) {
  const live = new Map();
  return (rdt, g) => {
    for (const [a, f] of V.figs || []) {
      if (!a.data?.arch || live.has(f)) continue;
      const st = { w: 0, u: 0 };
      const O = archOver(f, () => (st.w > 0 ? st : null));
      live.set(f, { a, f, st, O });
    }
    for (const [f, L] of live) {
      if (V.figs.get(L.a) !== f) { live.delete(f); continue; }
      const act = L.a.act, st = L.st;
      if (L.a.data.arch && act?.clip === 'matrix_dodge') {
        const t = act.t / act.dur;
        st.w = Math.min(1, Math.max(0, (t - 0.08) / 0.34)); st.u = L.a.data.arch.u || 0;
      } else st.w = Math.max(0, st.w - rdt / T.orbitReleaseSec);
    }
  };
}
