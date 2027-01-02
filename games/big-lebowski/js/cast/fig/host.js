// Ties characters to the game's renderer: finds the camera and lights of the scene a figure stands in,
// and meters the light that reaches each face.
import * as THREE from '../../gfx/three.js';
import { G } from '../../gfx/materials.js';
import { actorLight } from '../shared.js';
import { TUNING as T } from './tuning.js';
import { EXPOSURE, setExposure } from './exposure.js';

const REF = 0.32;
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const faceW = c => { const t = clamp(c * 0.5 + 0.5, 0, 1); return 0.03 + 0.77 * t * t * (1.4 - 0.4 * t); };
const U = v => ({ value: v });
const v4 = () => U(new THREE.Vector4());

// Shared by every character material.
export const HOST_U = {
  uWear: G.uWear, uAmb: G.uAmb,
  uBounce: G.uBounce, uProbe: G.uProbe, uProbeLo: G.uProbeLo, uProbeHi: G.uProbeHi, uProbeE: G.uProbeE, uFillL: G.uFillL,
  uRim: actorLight.uRim, uFill: actorLight.uFill, uHostK: U(new THREE.Vector4(0.5, 1, 1, 1)), uHostRim: U(new THREE.Vector3(1, 1, 1)), uHostSun: G.uSunDir,
};

export const host = { scene: null, cam: null, sun: null, lamps: [], hemi: null, spots: [], frame: -1, indoor: false, night: false, env: [0.4, 0.45, 0.5], exposure: 1, override: null };

function find(root) {
  let s = root; while (s.parent) s = s.parent;
  if (!s.isScene) return null;
  if (host.scene !== s) {
    host.scene = s; host.cam = null; host.sun = null; host.lamps = []; host.spots = []; host.hemi = null;
    for (const o of s.children) {
      if (o.isPerspectiveCamera && !host.cam) host.cam = o;
      else if (o.isDirectionalLight && !host.sun) host.sun = o;
      else if (o.isPointLight) host.lamps.push(o);
      else if (o.isSpotLight) host.spots.push(o);
      else if (o.isHemisphereLight) host.hemi = o;
    }
  }
  return s;
}

/** The camera of the scene `root` stands in. */
export function cameraOf(root) { return find(root) ? host.cam : null; }

/** Once a frame: read the state of the scene's light. */
export function syncHost(root, cam) {
  const s = find(root); if (!s) return false;
  if (cam && cam.isPerspectiveCamera) host.cam = cam;
  const stamp = G.uTime.value;
  if (host.frame === stamp && host.seen === s && host.wear === G.uWear.value.y) return true;
  host.frame = stamp; host.seen = s; host.wear = G.uWear.value.y;
  const indoor = host.indoor = G.uWear.value.y > 0.5;
  const h = host.hemi;
  // outdoors the hemisphere light carries the sky's average colour
  const avg = h ? [h.color.r, h.color.g, h.color.b] : [0.4, 0.45, 0.5];
  host.night = !indoor && avg[2] > avg[0] * 1.8 && avg[0] <= 0.11;
  const ei = s.environmentIntensity ?? 1;
  let e, key;
  if (indoor) { e = 1.15; key = 0.12; }
  else {
    host.env = host.night ? [0.02 * ei, 0.027 * ei, 0.045 * ei] : avg.map(v => v * ei * 0.75);
    e = host.night ? 1.6 : G.uSunCol.value.r < 1.0 && avg[0] > 0.5 && avg[1] < avg[0] ? 1.5 : 1.0;
    key = host.night ? 0.07 : 0.16;
  }
  if (host.override) e = host.override;
  host.exposure = e; setExposure(e, key);
  HOST_U.uHostK.value.set(actorLight.uFillK.value * T.bakeGain, T.clothRim, T.clothFill, 1);
  const r = actorLight.uRim.value, rl = Math.max(0.2126 * r.r + 0.7152 * r.g + 0.0722 * r.b, 1e-4);
  HOST_U.uHostRim.value.set(r.r / rl, r.g / rl, r.b / rl).multiplyScalar(T.hostRim);
  return true;
}

function sampleVol(tex, x, y, z, out) {
  const im = tex?.image; if (!im || !im.data) { out[0] = out[1] = out[2] = 0; return out; }
  const { width: nx, height: ny, depth: nz, data: D } = im, lo = G.uVolLo.value, k = G.uVolK.value;
  const fx = clamp((x - lo.x) * k.x * nx - 0.5, 0, nx - 1.001), fy = clamp((y - lo.y) * k.y * ny - 0.5, 0, ny - 1.001), fz = clamp((z - lo.z) * k.z * nz - 0.5, 0, nz - 1.001);
  if (nx < 2 || ny < 2 || nz < 2) { out[0] = D[0] / 255; out[1] = D[1] / 255; out[2] = D[2] / 255; return out; }
  const ix = fx | 0, iy = fy | 0, iz = fz | 0, u = fx - ix, v = fy - iy, w = fz - iz;
  out[0] = out[1] = out[2] = 0;
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, d = c >> 2, q = (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) / 255, o = (((iz + d) * ny + iy + b) * nx + ix + a) * 4;
    out[0] += D[o] * q; out[1] += D[o + 1] * q; out[2] += D[o + 2] * q;
  }
  return out;
}

/** Uniforms carrying the room light around one figure. */
export const roomUniforms = () => ({ uHE0: U(new THREE.Vector4(0, 0, 0, 0)), uHE1: U(new THREE.Vector4(0, 0, 0, 1)), uHL: U(new THREE.Vector3(0, 0.5, 0)) });

function roomAt(out, x, y, z) {
  sampleVol(G.tVol.value, x, y, z, acc);
  const a = G.uBake.value, b = G.uBake2.value, k = HOST_U.uHostK.value.x;
  out.set((a.r * acc[0] + b.r * acc[1]) * k, (a.g * acc[0] + b.g * acc[1]) * k, (a.b * acc[0] + b.b * acc[1]) * k, y);
}

/** Uniforms carrying one figure's metered light. */
export function meterUniforms(anchor, bone, tone, shape = 1) {
  return {
    uAnchor: U(new THREE.Vector4(anchor.x, anchor.y, anchor.z, bone)), uTone: U(new THREE.Vector4(tone.r, tone.g, tone.b, shape)),
    uLG0: v4(), uLG1: v4(), uLA: v4(), uLK: v4(), uLM: v4(), uLD: v4(), uLB: v4(), uLRaw: v4(),
  };
}

function level(x) {
  const g = EXPOSURE.uSkinG.value, r = Math.max(x, 1e-5) / g.x;
  return clamp(Math.pow(r, -(r > 1 ? g.y : T.skinLift)), 0.08, EXPOSURE.uEyeG.value.w);
}
function balance(c, out) {
  const l = lum(c); if (l < 1e-6) { out[0] = out[1] = out[2] = 1; return out; }
  const ch = [c[0] / l, c[1] / l, c[2] / l], cast = Math.max(...ch) - Math.min(...ch);
  const cool = sstep(0.85, 1.05, Math.max(ch[1], ch[2]) / Math.max(ch[0], 1e-3));
  const amt = Math.min(1, (EXPOSURE.uSkinG.value.w + (Math.max(T.skinCool, EXPOSURE.uSkinG.value.w) - EXPOSURE.uSkinG.value.w) * cool) * (0.6 + 0.4 * sstep(0.1, 1, cast)));
  for (let i = 0; i < 3; i++) out[i] = Math.pow(clamp(1 / Math.max(ch[i], 0.12), 0.35, 3.5), amt);
  const n = Math.max(lum([ch[0] * out[0], ch[1] * out[1], ch[2] * out[2]]), 1e-3);
  for (let i = 0; i < 3; i++) out[i] /= n;
  return out;
}
function lampK(c) {
  const g = EXPOSURE.uSkinG.value, x = lum(c) * 0.3183 * EXPOSURE.uExp.value.x / Math.max(g.x * T.skinLamp, 1e-3);
  if (x <= 1 || g.z <= 0) return 1;
  const e = x - 1; return 1 + ((1 + e / (1 + e * 0.8)) / x - 1) * g.z;
}

const P = new THREE.Vector3(), Q = new THREE.Vector3(), F = new THREE.Vector3(), C = new THREE.Vector3(), L = new THREE.Vector3(), HX = new THREE.Vector3(), HY = new THREE.Vector3(), HZ = new THREE.Vector3();
const K = new THREE.Vector3(), tmp = new THREE.Vector3(), inv = new THREE.Matrix4(), acc = [0, 0, 0], dom = [0, 0, 0], bal = [1, 1, 1];

function atten(d, cut, decay) {
  let a = 1 / Math.max(Math.pow(d, decay), 0.01);
  if (cut > 0) { const q = clamp(1 - (d / cut) ** 4, 0, 1); a *= q * q; }
  return a;
}

/** Meters the light on a figure's face. Call once per frame before drawing. */
export function meter(fig, cam) {
  const u = fig.lightU, head = fig.bones.head, A = u.uAnchor.value;
  const bi = fig.S.skel.boneInverses[A.w];
  P.set(A.x, A.y, A.z).applyMatrix4(bi).applyMatrix4(head.matrixWorld);
  const m = head.matrixWorld.elements;
  HX.set(m[0], m[1], m[2]).normalize(); HY.set(m[4], m[5], m[6]).normalize(); HZ.set(m[8], m[9], m[10]).normalize();
  C.setFromMatrixPosition(cam.matrixWorld).sub(P).normalize();
  F.copy(HZ).lerp(C, 0.5).addScaledVector(HZ, 0.01).normalize();
  Q.copy(P).addScaledVector(F, 0.08);
  const exp = EXPOSURE.uExp.value.x, sg = EXPOSURE.uSkinG.value;
  const R3 = fig.roomU;
  if (R3 && host.indoor && G.uWear.value.w > 0.5) {
    tmp.setFromMatrixPosition(fig.bones.hips.matrixWorld);
    const y0 = Math.min(tmp.y - 0.4, P.y - 0.3);
    roomAt(R3.uHE0.value, tmp.x, y0, tmp.z); roomAt(R3.uHE1.value, P.x, P.y, P.z);
    sampleVol(G.tDir.value, (tmp.x + P.x) / 2, (tmp.y + P.y) / 2, (tmp.z + P.z) / 2, acc);
    R3.uHL.value.set(acc[0] * 2 - 1, acc[1] * 2 - 1, acc[2] * 2 - 1);
  }

  // ambient, as radiance off a white surface
  const amb = [0, 0, 0]; dom[0] = dom[1] = dom[2] = 0;
  const fillC = actorLight.uFill.value;
  if (host.indoor) {
    let E = [fillC.r * Math.PI, fillC.g * Math.PI, fillC.b * Math.PI];
    if (G.uWear.value.w > 0.5) {
      sampleVol(G.tVol.value, Q.x, Q.y, Q.z, acc);
      const a = G.uBake.value, b = G.uBake2.value, k = HOST_U.uHostK.value.x;
      E = [E[0] + (a.r * acc[0] + b.r * acc[1]) * k, E[1] + (a.g * acc[0] + b.g * acc[1]) * k, E[2] + (a.b * acc[0] + b.b * acc[1]) * k];
      sampleVol(G.tDir.value, Q.x, Q.y, Q.z, acc);
      L.set(acc[0] * 2 - 1, acc[1] * 2 - 1, acc[2] * 2 - 1);
    } else L.set(0, 0.5, 0);
    const dl = L.length(); L.divideScalar(Math.max(dl, 1e-3));
    const facing = 1 + (0.45 + 1.1 * clamp(F.dot(L) * 0.6 + 0.4, 0, 1) - 1) * dl;
    const extra = G.uProbe.value.w > 0.5 ? [G.uFillL.value.x, G.uFillL.value.y, G.uFillL.value.z] : [G.uProbeE.value.x, G.uProbeE.value.y, G.uProbeE.value.z].map(v => v * Math.PI * G.uAmb.value);
    for (let i = 0; i < 3; i++) amb[i] = (E[i] * facing + extra[i]) / Math.PI;
    const el = lum(E) / Math.PI * dl; dom[0] = L.x * el; dom[1] = L.y * el; dom[2] = L.z * el;
  } else {
    const b = G.uBounce.value, bk = clamp(0.55 - 0.5 * F.y, 0, 1) / Math.PI;
    amb[0] = host.env[0] + b.r * bk + fillC.r * 0.6; amb[1] = host.env[1] + b.g * bk + fillC.g * 0.6; amb[2] = host.env[2] + b.b * bk + fillC.b * 0.6;
  }
  if (host.hemi && host.hemi.intensity > 0) { const h = host.hemi, k = h.intensity * 0.7 / Math.PI; amb[0] += h.color.r * k; amb[1] += h.color.g * k; amb[2] += h.color.b * k; }

  const mk = () => ({ dir: [0, 0, 0], dsum: new THREE.Vector3(), dtot: 0, bsum: new THREE.Vector3(), bL: 0 });
  const S0 = mk();
  const add = (S, c) => {
    const k = lampK(c) / Math.PI, w = faceW(L.dot(F)), l = lum(c) * k;
    for (let i = 0; i < 3; i++) S.dir[i] += c[i] * k * w;
    S.dsum.addScaledVector(L, l); S.dtot += l;
    const bw = 1 - sstep(-0.3, 0.5, L.dot(C)); S.bsum.addScaledVector(L, l * bw); S.bL += l * bw;
  };
  for (const l of host.lamps) {
    if (!(l.intensity > 0) || !l.visible) continue;
    L.setFromMatrixPosition(l.matrixWorld).sub(Q); const d = L.length(); if (l.distance > 0 && d > l.distance) continue;
    L.divideScalar(d || 1); const a = atten(d, l.distance, l.decay) * l.intensity;
    add(S0, [l.color.r * a, l.color.g * a, l.color.b * a]);
  }
  for (const l of host.spots) {
    if (!(l.intensity > 0) || !l.visible) continue;
    L.setFromMatrixPosition(l.matrixWorld); tmp.setFromMatrixPosition(l.target.matrixWorld).sub(L).normalize();
    L.sub(Q); const d = L.length(); L.divideScalar(d || 1);
    const a = atten(d, l.distance, l.decay) * l.intensity * sstep(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)), -L.dot(tmp));
    if (a > 0) add(S0, [l.color.r * a, l.color.g * a, l.color.b * a]);
  }
  const S1 = { dir: S0.dir.slice(), dsum: S0.dsum.clone(), dtot: S0.dtot, bsum: S0.bsum.clone(), bL: S0.bL };
  const sun = host.sun, lit = sun && sun.intensity > 0.01;
  if (lit) { L.copy(G.uSunDir.value); add(S1, [sun.color.r * sun.intensity, sun.color.g * sun.intensity, sun.color.b * sun.intensity]); }

  const aL = lum(amb), cx = C.dot(HX), tone = Math.max(lum([u.uTone.value.x, u.uTone.value.y, u.uTone.value.z]), 0.03);
  const even = clamp(Math.pow(REF / tone, T.skinEven), 0.9, 2.2);
  const solve = (S, out) => {
    const dL = lum(S.dir);
    const lvl = clamp((aL + dL) * Math.PI, T.fillFloor / exp, T.fillFloor * 6 / exp) / Math.PI;
    const fill = lvl * T.skinFill;
    const coh = S.dtot > 1e-6 ? S.dsum.length() / S.dtot : 0;
    const dm = S.dtot > 1e-6 ? S.dsum.clone().normalize() : F;
    const shaped = dL * sstep(0.3, 0.8, coh) * (1 - 0.6 * sstep(0.75, 0.97, dm.dot(C)));
    const flatK = 1 - shaped / Math.max(aL + dL + fill, 1e-6);
    const shapeK = T.skinShape * u.uTone.value.w * (T.skinShapeLit + (1 - T.skinShapeLit) * sstep(0.2, 0.75, flatK));
    const ref = [0, 1, 2].map(i => amb[i] + S.dir[i] + fill);
    balance(ref, bal);
    const lv = level(lum(ref) * REF * exp);
    out.g = bal.map(b => 1 + (b * lv * even - 1) * sg.z); out.shape = shapeK; out.here = lum(ref); out.lvl = lvl; out.fill = fill; out.lv = lv;
    return out;
  };
  const r0 = solve(S0, {}), r1 = lit ? solve(S1, {}) : r0;
  u.uLG0.value.set(r0.g[0], r0.g[1], r0.g[2], r0.shape); u.uLG1.value.set(r1.g[0], r1.g[1], r1.g[2], r1.shape);
  u.uLRaw.value.set(1 + (r0.lv - 1) * sg.z, 1 + (r1.lv - 1) * sg.z, 1 + (even - 1) * sg.z, r1.here);

  // the side the soft key comes from is chosen once, from the light most likely to be there
  const S = lit && !host.indoor ? S1 : S0, R = S === S1 ? r1 : r0;
  const own = tmp.copy(S.dsum).multiplyScalar(0.8); own.x += dom[0] * 0.8; own.y += dom[1] * 0.8; own.z += dom[2] * 0.8;
  const tot = aL + S.dtot + 1e-5;
  const st = fig.meterState ||= { side: 0, init: false };
  const want = clamp((2 * own.dot(HX) / tot - 1.2 * cx - 0.25) * 4, -1, 1);
  st.side = st.init ? st.side + (want - st.side) * 0.15 : want; st.init = true;
  const s = st.side, w0 = Math.max(s, 0), w1 = Math.max(-s, 0), w2 = 1 - Math.abs(s);
  K.set(0.75 * (w0 - w1), 0.65 * (w0 + w1) + 0.9 * w2, 0.62 * (w0 + w1) + 0.6 * w2).normalize();
  const kx = K.x, ky = K.y, kz = K.z;
  K.set(0, 0, 0).addScaledVector(HX, kx).addScaledVector(HY, ky).addScaledVector(HZ, kz).transformDirection(inv.copy(cam.matrixWorldInverse));
  const seen = w0 * (1.17 + 0.75 * cx) + w1 * (1.17 - 0.75 * cx) + w2 * (1.2 - 0.3 * cx * cx);
  u.uLA.value.set(amb[0], amb[1], amb[2], r0.here);
  u.uLK.value.set(K.x, K.y, K.z, R.lvl);
  u.uLM.value.set(w0, w1, 0, 1 / (1 + (seen - 1) * 0.8));
  const back = (S, r, o) => {
    const bk = S.bL > 1e-6 ? S.bL / (1 + S.bL / Math.max(r.here * 3, 1e-4)) : 0;
    if (!bk) return o.set(0, 0);
    const b = S.bsum.clone().normalize().transformDirection(inv), hz = Math.hypot(b.x, b.z), k = bk * (0.6 + 0.4 * sstep(0.1, 0.6, hz));
    return hz > 1e-3 ? o.set(b.x / hz * k, b.z / hz * k) : o.set(0, -k);
  };
  const b0 = back(S0, r0, new THREE.Vector2()), b1 = back(S1, r1, new THREE.Vector2());
  u.uLB.value.set(b0.x, b0.y, b1.x, b1.y);
  u.uLD.value.set(r0.fill, r1.fill, r0.lvl, r1.lvl);
}
