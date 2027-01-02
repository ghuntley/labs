// Light for people. Reads the light that falls where the subject stands and sets a soft key
// from the side that light comes from, an edge light from behind, and how strongly the
// ambient light models each body, so that faces read clearly and still belong to the place.
import * as THREE from './three.js';
import { LIGHT, SUBJECTS } from './light.js';
import { march, through } from '../core/bake.js';

/** Per kind of place: `lit` is the light wanted on the lit side of a face against the ambient light there,
 * `fill` the share of ambient kept, `most` the strongest key. `shape` exaggerates the direction of ambient
 * light on bodies; `edge` and `edgePlay` scale the edge light; `off` is how far round from the face the key sits. */
export const RIG = {
  room: { lit: 1.7, fill: 0.5, most: 2.8 }, open: { lit: 1.9, fill: 0.9, most: 2.6 },
  shape: 1.6, edge: 0.3, edgePlay: 0.25, off: 1.0, lift: 0.55, adapt: 0.6, least: 0.7, play: 0.4, chroma: 0.75, reach: 3.5,
};

const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** The light arriving at a point: mean ambient colour, the direction and colour of its strongest part, and how much sun reaches. */
export function lightAt(g, W, x, y, z) {
  const out = { amb: [0, 0, 0], dir: [0, 1, 0], col: [1, 1, 1], side: 0, sun: 1, toward: () => 1 };
  const P = W?.probes, mode = LIGHT.uProbeN.value.w, L = g.lightDir || g.skyU.uSun.value;
  let dx = 0, dy = 0, dz = 0;
  const mean = g.scene.environment?.userData.mean, eI = g.scene.environmentIntensity;
  const hemi = [g.hemi.color.r, g.hemi.color.g, g.hemi.color.b].map(v => v * g.hemi.intensity);
  const open = [0, 1, 2].map(i => (mean ? (mean.up[i] * 0.65 + mean.down[i] * 0.35) * eI * Math.PI : 0.8) + hemi[i] * 0.6 + [LIGHT.uBounce.value.r, LIGHT.uBounce.value.g, LIGHT.uBounce.value.b][i] * 0.5 + [LIGHT.uFill.value.r, LIGHT.uFill.value.g, LIGHT.uFill.value.b][i] * 0.4);
  if (P && mode > 0.5) {
    const m = P.at(x, y, z), X = P.at(x, y, z, 1, 0, 0), Y = P.at(x, y, z, 0, 1, 0), Z = P.at(x, y, z, 0, 0, 1), lm = Math.max(lum(m), 1e-4);
    dx = (lum(X) - lm) / lm; dy = (lum(Y) - lm) / lm; dz = (lum(Z) - lm) / lm;
    const sx = dx, sy = dy, sz = dz; out.toward = (a, b, c) => Math.max(0.2, 1 + sx * a + sy * b + sz * c);
    if (mode < 1.5) out.amb = m.map(v => v * LIGHT.uBodyK.value);
    else { const ref = Math.max(lum(P.ref(0, 0, 0)), 1e-4), r = clamp((lm / ref) ** LIGHT.uProbeG.value.w, LIGHT.uProbeG.value.z, 1.6); out.amb = open.map(v => v * r); }
  } else { out.amb = open; dy = 0.5; }
  const a = Math.max(lum(out.amb), 1e-3);
  // gather every source into one weighted direction and colour
  let wx = dx * a, wy = dy * a, wz = dz * a, cr = out.amb[0], cg = out.amb[1], cb = out.amb[2];
  const G = W?.vox;
  if (g.sun.intensity > 0.01) {
    let v = W?.mask ? through(W.mask, x, y, z) : 1;
    if (v > 0 && G) {
      const c = G.cell, far = W.mask ? Math.max(0, ((W.mask.at - (W.mask.axis === 0 ? x : z)) / L.getComponent(W.mask.axis)) / c - 1.5) : 60 / c;
      if (march(G, (x - G.min[0]) / c, (y - G.min[1]) / c, (z - G.min[2]) / c, L.x, L.y, L.z, far) >= 0) v = 0;
    }
    out.sun = v;
    const s = [g.sun.color.r, g.sun.color.g, g.sun.color.b].map(q => q * g.sun.intensity * v), e = lum(s) * 0.5;
    wx += L.x * e; wy += L.y * e; wz += L.z * e; cr += s[0] * 0.5; cg += s[1] * 0.5; cb += s[2] * 0.5;
  } else out.sun = 0;
  out.lamps = 0;
  for (let i = 0; i < g.q.lights; i++) {
    const l = g.lights[i]; if (l.intensity <= 0) continue;
    const ox = l.position.x - x, oy = l.position.y - y, oz = l.position.z - z, d = Math.hypot(ox, oy, oz) || 1; if (d > l.distance) continue;
    const f = (l.intensity / Math.max(d ** 1.6, 0.5)) * (1 - (d / l.distance) ** 4) ** 2, s = [l.color.r * f, l.color.g * f, l.color.b * f], e = lum(s);
    out.lamps += e; wx += (ox / d) * e; wy += (oy / d) * e; wz += (oz / d) * e; cr += s[0]; cg += s[1]; cb += s[2];
  }
  const n = Math.hypot(wx, wy, wz);
  if (n > 1e-5) out.dir = [wx / n, wy / n, wz / n];
  out.side = clamp(Math.hypot(wx, wz) / (a + out.lamps + 1e-4), 0, 1);
  const cl = Math.max(lum([cr, cg, cb]), 1e-5); out.col = [cr / cl, cg / cl, cb / cl];
  return out;
}

/**
 * Azimuth of the key for someone facing `facing`, seen from `toCam`. The key sits off to one side of
 * the face, on the side the light comes from, and never so far round that the lens sees only shadow.
 */
export function keyAzimuth(toCam, facing, light, side, held = 0) {
  const turn = clamp(wrap(facing - toCam), -1.6, 1.6), face = toCam + turn;
  const fromLight = wrap(light - face);
  let s;
  // seen in profile, light from between the face and the lens
  if (Math.abs(turn) > 0.9) s = -Math.sign(turn);
  else if (side > 0.15 && Math.abs(fromLight) > 0.25 && Math.abs(fromLight) < 2.9) s = Math.sign(fromLight);
  else if (held) s = held;
  // otherwise the far side of the face, which slims and models it
  else s = Math.abs(turn) > 0.12 ? Math.sign(turn) : 1;
  let off = RIG.off; if (side > 0.15 && Math.sign(fromLight) === s) off = clamp(Math.abs(fromLight), RIG.off * 0.8, RIG.off * 1.25);
  const rel = clamp(turn + s * off, -1.75, 1.75);
  // straight down the lens flattens everything
  const r2 = Math.abs(rel) < 0.5 ? (Math.sign(rel) || s) * 0.5 : rel;
  return { az: toCam + r2, s };
}

const v = new THREE.Vector3(), fwd = new THREE.Vector3(), at = new THREE.Vector3(), tmpC = new THREE.Color(), dirOf = (az, el) => v.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

export class Rig {
  constructor() { this.k = 0; this.slots = new Map(); this.list = []; this.col = new THREE.Color(1, 1, 1); }

  /** The figures in the shot, the one it is about first. */
  subjects(g, given) {
    const L = this.list; L.length = 0;
    const root = g.hideForCapture?.[0]; if (!root) return L;
    at.copy(g.cam.position).addScaledVector(fwd, g.dof.focus);
    for (const o of root.children) {
      const b = o.userData.body; if (!b?.fig || b.small || !o.visible || !b.fig.root.visible) continue;
      v.setFromMatrixPosition(b.fig.bones[5].matrixWorld); const d = v.distanceTo(at);
      if (b !== given && d > 4) continue;
      L.push({ b, d: b === given ? -1 : d, x: v.x, y: v.y, z: v.z });
    }
    L.sort((a, b) => a.d - b.d); L.length = Math.min(L.length, SUBJECTS);
    return L;
  }

  /** `on` is true while a conversation is framed. */
  update(g, W, dt, on, given, focus, scale = 1) {
    const K = RIG, indoor = !!W.style.indoor, P = indoor ? K.room : K.open;
    g.cam.getWorldDirection(fwd);
    const fresh = g.cut || W !== this.W || this.probes !== W.probes || on !== this.on;
    if (fresh) { this.slots.clear(); this.W = W; this.probes = W.probes; this.on = on; }
    this.k += ((on ? 1 : 0) - this.k) * (g.cut ? 1 : 1 - Math.exp(-dt * 6));
    let L = on ? this.subjects(g, given) : [];
    if (!L.length) {
      if (on) at.copy(g.cam.position).addScaledVector(fwd, g.dof.focus); else at.set(focus.x, (focus.y || 0) + 1.5, focus.z);
      L = [{ b: null, x: at.x, y: at.y, z: at.z }];
    }
    const Ld = g.lightDir || g.skyU.uSun.value, sun0 = lum([g.sun.color.r, g.sun.color.g, g.sun.color.b]) * g.sun.intensity;
    const amount = (K.play + (1 - K.play) * this.k);
    let edge = 0;
    for (let i = 0; i < SUBJECTS; i++) {
      const q = L[i]; if (!q) { LIGHT.uSubj.value[i].w = 0; continue; }
      let S = this.slots.get(q.b); const snap = !S;
      if (!S) this.slots.set(q.b, (S = { t: 0, held: 0, dir: new THREE.Vector3(), edge: new THREE.Vector3(), key: 0, fill: 1 }));
      if ((S.t -= dt) <= 0) { S.L = lightAt(g, W, q.x, q.y, q.z); S.t = 0.3 + i * 0.07; }
      const A = S.L, ease = snap ? 1 : 1 - Math.exp(-dt * 4);
      const toCam = Math.atan2(g.cam.position.x - q.x, g.cam.position.z - q.z), facing = q.b ? q.b.root.rotation.y : toCam;
      const { az, s } = keyAzimuth(toCam, facing, Math.atan2(A.dir[0], A.dir[2]), A.side, S.held); S.held = s;
      S.dir.lerp(dirOf(az, clamp(Math.asin(clamp(A.dir[1], -1, 1)), K.lift * 0.7, K.lift * 1.3)), ease).normalize();
      // the edge light comes from behind, across from the key
      const rel = wrap(az - toCam); S.edge.lerp(dirOf(toCam - (Math.sign(rel) || 1) * 2.2, 0.5), ease).normalize();

      // the part of the face the lens sees
      const seen = dirOf(toCam + clamp(wrap(facing - toCam), -1.6, 1.6) * 0.5, 0.1), amb = Math.max(lum(A.amb), 0.02);
      const e0 = amb * (indoor ? Math.max(0.3, 1 + (A.toward(seen.x, seen.y, seen.z) - 1) * K.shape) : 1);
      const direct = sun0 * A.sun * clamp(seen.dot(Ld) * 0.8 + 0.2, 0, 1) + A.lamps * 0.4;
      // bring dim faces part of the way up to the light the place was exposed for
      let base = amb;
      if (indoor) { const want = W.probes?.target ? W.probes.target * LIGHT.uBodyK.value : amb; base = amb * clamp((want / amb) ** K.adapt, 0.85, 1.6); }
      else base = Math.max(amb, K.least / Math.max(g.grade.exposure, 0.5));
      const want = base * P.lit, have = clamp(direct / want, 0, 1);
      const fill = 1 + (P.fill - 1) * this.k * (1 - have * 0.7);
      const cos = clamp(seen.dot(S.dir) * 0.85 + 0.15, 0.5, 1);
      const key = clamp((want - e0 * fill - direct) / cos, 0, base * P.most) * amount * scale;
      S.key += (key - S.key) * ease; S.fill += (fill - S.fill) * ease;
      LIGHT.uSubj.value[i].set(q.x, q.y - 0.5, q.z, q.b ? K.reach : K.reach * 2);
      LIGHT.uKeyD.value[i].set(S.dir.x, S.dir.y, S.dir.z, S.key);
      LIGHT.uEdgeD.value[i].set(S.edge.x, S.edge.y, S.edge.z, 1);
      LIGHT.uFillK.value[i] = S.fill;
      if (i === 0) {
        // keep the colour of the source, a little tamed
        tmpC.setRGB(...A.col.map(c => clamp(1 + (c - 1) * (indoor ? 0.9 : 0.7), 0.5, 1.7))); this.col.lerp(tmpC, snap ? 1 : ease);
        edge = (base + sun0 * A.sun * 0.1) * (K.edgePlay + (K.edge - K.edgePlay) * this.k);
      }
    }
    if (this.slots.size > 12) for (const b of this.slots.keys()) if (!L.some(q => q.b === b)) this.slots.delete(b);
    // uKeyC also feeds the catchlight in the eyes, so it stays near a quarter
    LIGHT.uKeyC.value.copy(this.col).multiplyScalar(0.25);
    LIGHT.uRig.value.set(K.shape, 1, K.chroma, this.k);
    LIGHT.uRimC.value.copy(this.col).lerp(g.sun.color, indoor ? 0.2 : 0.5).multiplyScalar(edge);
  }
}
