// Converts canonical motion into the channels of games/shrek-2/anim/motion.js.
import * as THREE from '../../../../games/shrek-2/vendor/three.module.min.js';
import { M, MA, MG, MA0, MAN, MG0, MGN, MSIZE, REF } from '../../../../games/shrek-2/anim/motion.js';
import { V, Q, yawQ } from './rig.mjs';

const E = new THREE.Euler();
// [pitch, yaw, roll] in the animator's convention.
export const eul = q => { E.setFromQuaternion(q, 'YXZ'); return [E.x, E.y, -E.z]; };
export const fromEul = (p, y, r) => Q().setFromEuler(E.set(p, y, -r, 'YXZ'));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const fwdOf = q => V(0, 0, 1).applyQuaternion(q);
export const headingOf = q => { const f = fwdOf(q), l = V(1, 0, 0).applyQuaternion(q); return Math.hypot(f.x, f.z) > 0.3 ? Math.atan2(f.x, f.z) : Math.atan2(-l.z, l.x); };
export const bodyHeading = F => { const a = headingOf(F.q.hips), b = headingOf(F.q.chest); return a + wrap(b - a) * 0.4; };

export function gauss(arr, sigma, loop = false) {
  const n = arr.length, out = new Float64Array(n); if (sigma <= 0) { out.set(arr); return out; }
  const r = Math.ceil(sigma * 3), k = []; for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let j = -r; j <= r; j++) { let m = i + j; m = loop ? ((m % n) + n) % n : clamp(m, 0, n - 1); s += arr[m] * k[j + r]; w += k[j + r]; } out[i] = s / w; }
  return out;
}
export const unwrap = a => { const o = Float64Array.from(a); for (let i = 1; i < o.length; i++) o[i] = o[i - 1] + wrap(o[i] - o[i - 1]); return o; };
export const meanAngle = a => Math.atan2(a.reduce((s, x) => s + Math.sin(x), 0), a.reduce((s, x) => s + Math.cos(x), 0));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };

// Height of the ankle when the foot is flat on the floor.
export function floorOf(mo, frames = mo.frames) {
  const ys = []; for (const F of frames) ys.push(Math.min(F.p.footL.y, F.p.footR.y));
  return pct(ys, 0.05);
}

// o: { heading: number | array, origin: [x,z] | array, floor, root: 'yaw'|'lean'|'full', lean, free, hands }
// Returns an array of Float32Array frames.
export function extract(mo, frames, o = {}) {
  const { m, cal } = mo, L = m.leg, A = m.arm, n = frames.length;
  const floor = o.floor ?? floorOf(mo, frames), stand = Math.min(cal.stand, L * 0.995);
  const out = [];
  let prevE = null;
  for (let i = 0; i < n; i++) {
    const F = frames[i], v = new Float32Array(MSIZE);
    const hd = typeof o.heading === 'number' ? o.heading : o.heading ? o.heading[i] : 0;
    const org = o.origin ? (typeof o.origin[0] === 'number' ? o.origin : o.origin[i]) : [0, 0];
    const W = yawQ(-hd), to = p => V(p.x - org[0], p.y - floor, p.z - org[1]).applyQuaternion(W), rq = q => q.clone().premultiply(W);
    const hip = to(F.p.mid), qh = rq(F.q.hips), qc = rq(F.q.chest), qd = rq(F.q.head);

    // whole-body rotation
    let root;
    if (o.roots) root = o.roots[i].clone();
    else if (o.root === 'full') {
      // Follow the pelvis, less its habitual offsets.
      root = qh.clone();
      if (o.rootMix) root.slerp(qc, o.rootMix);
    } else if (o.root === 'lean') {
      const e = eul(qh), k = o.lean ?? 0.6; root = fromEul(e[0] * k, e[1], e[2] * k);
    } else if (o.root === 'none') root = Q();
    else root = yawQ(headingOf(qh));
    let re = o.euls ? o.euls[i] : eul(root);
    if (prevE && !o.euls) {
      // Keep euler angles continuous.
      const alt = [re[0] + Math.PI, Math.PI - re[1], re[2] + Math.PI];
      const fix = e => e.map((x, k) => prevE[k] + wrap(x - prevE[k]));
      const a = fix(re), b = fix(alt), d = e => Math.abs(e[0] - prevE[0]) + Math.abs(e[1] - prevE[1]) + Math.abs(e[2] - prevE[2]);
      re = d(b) < d(a) ? b : a;
    }
    prevE = re;
    const rinv = root.clone().invert();
    v[M.hx] = hip.x / L; v[M.hy] = (hip.y - stand) / L; v[M.hz] = hip.z / L;
    v[M.pitch] = re[0]; v[M.yaw] = re[1]; v[M.roll] = re[2];
    const he = eul(rinv.clone().multiply(qh)), ce = eul(rinv.clone().multiply(qc));
    v[M.hipPitch] = he[0]; v[M.hipTwist] = he[1]; v[M.hipTilt] = he[2];
    v[M.bend] = ce[0]; v[M.twist] = ce[1]; v[M.lean] = ce[2];
    const cinv = qc.clone().invert(), de = eul(cinv.clone().multiply(qd));
    v[M.nod] = clamp(de[0], -1.1, 1.1); v[M.turn] = clamp(de[1], -1.5, 1.5); v[M.tilt] = clamp(de[2], -0.8, 0.8);

    for (let k = 0; k < 2; k++) {
      const s = k ? 'R' : 'L', sg = k ? -1 : 1, a = MA0 + k * MAN, g = MG0 + k * MGN;
      const inC = p => to(p).applyQuaternion(cinv), dirC = d => d.clone().applyQuaternion(W).applyQuaternion(cinv);
      // collarbone
      const cd = inC(F.p['arm' + s]).sub(inC(F.p['clav' + s])).normalize(), c0 = cal.clav[s];
      v[k ? M.shR : M.shL] = clamp(Math.asin(clamp(cd.y, -1, 1)) - Math.asin(clamp(c0.y, -1, 1)), -0.4, 0.6);
      v[k ? M.fwdR : M.fwdL] = clamp(Math.atan2(cd.z, cd.x * sg) - Math.atan2(c0.z, c0.x * sg), -0.5, 0.6);
      // arm
      const S = inC(F.p['arm' + s]), El = inC(F.p['fore' + s]), H = inC(F.p['hand' + s]);
      const rel = H.clone().sub(S).divideScalar(A);
      if (o.even) {
        // Some rigs end the forearm short of the wrist: rebuild the reach with ordinary proportions.
        const u = El.clone().sub(S).normalize(), l = H.clone().sub(El).normalize();
        rel.copy(u).multiplyScalar(0.53).addScaledVector(l, 0.47);
      }
      // Normalise the shoulder width so that hands meeting in the middle still meet.
      const shx = o.even ? Math.max(0.3, m.shx / A) : m.shx / A, inward = -rel.x * sg;
      if (inward > 0) rel.x = -sg * inward * (REF.shx / shx);
      // ... and the height of the head above the shoulders.
      const headUp = o.even ? REF.headY : (to(F.p.head).sub(to(F.p.sh)).length() + 0.08) / A;
      if (rel.y > 0) rel.y *= lerp(REF.headY / headUp, 1, clamp((rel.y - 0.6) / 0.4));
      v[a + MA.x] = rel.x; v[a + MA.y] = rel.y; v[a + MA.z] = rel.z;
      const pole = poleOf(S, El, H, F.hinge['arm' + s] && dirC(F.hinge['arm' + s]), V(sg * 0.3, 0, -1));
      v[a + MA.px] = pole.x; v[a + MA.py] = pole.y; v[a + MA.pz] = pole.z;
      const hd2 = F.hand[s]; let f = dirC(hd2.f), nn = dirC(hd2.n);
      const fore = H.clone().sub(El).normalize();
      if (o.hands === 'loose' || f.angleTo(fore) > 1.6) { f = fore.clone(); nn = V().crossVectors(fore, pole).multiplyScalar(sg); if (nn.lengthSq() < 1e-4) nn.set(-sg, 0, 0); nn.normalize(); }
      v[a + MA.fx] = f.x; v[a + MA.fy] = f.y; v[a + MA.fz] = f.z; v[a + MA.nx] = nn.x; v[a + MA.ny] = nn.y; v[a + MA.nz] = nn.z;
      const grip = o.grip ?? (hd2.curl < 0 ? 0.35 : hd2.curl);
      v[a + MA.curl] = grip; v[a + MA.idx] = o.grip ?? (hd2.idx < 0 ? 0.3 : hd2.idx);

      // leg
      const fr = o.free ? rinv : Q(), base = o.free ? hip : V(0, stand, 0);
      const inL = p => to(p).sub(base).applyQuaternion(fr);
      const T = inL(F.p['thigh' + s]), K = inL(F.p['shin' + s]), Ft = inL(F.p['foot' + s]);
      v[g + MG.x] = (Ft.x - sg * m.hipx) / L; v[g + MG.y] = (Ft.y + stand) / L; v[g + MG.z] = Ft.z / L;
      const kp = poleOf(T, K, Ft, F.hinge['thigh' + s] && F.hinge['thigh' + s].clone().applyQuaternion(W).applyQuaternion(fr), V(sg * 0.15, 0, 1));
      v[g + MG.kx] = kp.x; v[g + MG.ky] = kp.y; v[g + MG.kz] = kp.z;
      const fe = footEul(fr.clone().multiply(rq(F.q['foot' + s])));
      v[g + MG.pitch] = fe[0]; v[g + MG.yaw] = fe[1]; v[g + MG.roll] = clamp(fe[2] * sg, -0.6, 0.6);
    }
    out.push(v);
  }
  // Unwrap foot yaw.
  for (let k = 0; k < 2; k++) { const c = MG0 + k * MGN + MG.yaw; for (let i = 1; i < n; i++) out[i][c] = out[i - 1][c] + wrap(out[i][c] - out[i - 1][c]); }
  contacts(mo, frames, out, floor);
  return out;
}

// Foot angles that stay well behaved when the toes point straight down.
function footEul(q) {
  const f = V(0, 0, 1).applyQuaternion(q), u = V(0, 1, 0).applyQuaternion(q), l = V(1, 0, 0).applyQuaternion(q);
  const yaw = Math.atan2(-l.z, l.x), inv = yawQ(-yaw); f.applyQuaternion(inv); u.applyQuaternion(inv);
  const pitch = Math.atan2(-f.y, f.z), roll = Math.atan2(u.x, Math.hypot(u.y, u.z));
  return [pitch, yaw, roll];
}

// Direction the middle joint bends toward.
function poleOf(S, El, H, hinge, fallback) {
  const d = H.clone().sub(S), len = d.length(); d.divideScalar(len || 1);
  const e = El.clone().sub(S), p = e.clone().addScaledVector(d, -e.dot(d)), mag = p.length() / (e.length() || 1);
  let alt = hinge ? V().crossVectors(d, hinge) : fallback.clone();
  alt.addScaledVector(d, -alt.dot(d)); if (alt.lengthSq() < 1e-6) alt.copy(fallback); alt.normalize();
  if (mag < 1e-4) return alt;
  p.normalize();
  const w = clamp((mag - 0.08) / 0.2);
  return alt.lerp(p, w).normalize();
}

// Mark planted feet from world motion.
function contacts(mo, frames, out, floor) {
  const L = mo.m.leg, n = frames.length;
  for (let k = 0; k < 2; k++) {
    const s = k ? 'R' : 'L', g = MG0 + k * MGN;
    const toeLow = pct(frames.map(F => F.p['toe' + s].y), 0.05);
    const raw = frames.map((F, i) => {
      const a = frames[Math.max(0, i - 1)], b = frames[Math.min(n - 1, i + 1)], dt = (Math.min(n - 1, i + 1) - Math.max(0, i - 1)) / mo.fps || 1;
      const sp = j => Math.hypot(b.p[j + s].x - a.p[j + s].x, b.p[j + s].z - a.p[j + s].z) / dt / L;
      const low = Math.min(F.p['foot' + s].y - floor, F.p['toe' + s].y - Math.min(toeLow, floor)) / L;
      return low < 0.06 && Math.min(sp('foot'), sp('toe')) < 0.6 ? 1 : 0;
    });
    const sm = gauss(raw, 1.2);
    for (let i = 0; i < n; i++) out[i][g + MG.down] = sm[i];
  }
}

// ---------------------------------------------------------------- editing
export const col = (fr, c) => Float64Array.from(fr, v => v[c]);
export const setCol = (fr, c, a) => { fr.forEach((v, i) => (v[c] = a[i])); };
export const meanCol = (fr, c) => fr.reduce((s, v) => s + v[c], 0) / fr.length;
export function smoothAll(fr, sigma, loop = false, chans) {
  for (const c of chans || [...Array(MSIZE).keys()]) setCol(fr, c, gauss(col(fr, c), sigma, loop));
  return fr;
}
export function lerpF(a, b, t) { const o = new Float32Array(MSIZE); for (let i = 0; i < MSIZE; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; }
export function sampleF(fr, f, loop = false) {
  const n = fr.length;
  if (loop) { f = ((f % n) + n) % n; const i = Math.floor(f); return lerpF(fr[i], fr[(i + 1) % n], f - i); }
  f = clamp(f, 0, n - 1); const i = Math.min(n - 2, Math.floor(f)); return lerpF(fr[i], fr[i + 1], f - i);
}
export const resample = (fr, n, loop = false) => Array.from({ length: n }, (_, i) => sampleF(fr, loop ? (i / n) * fr.length : (i / (n - 1)) * (fr.length - 1), loop));

// Make fr[0..n] loop over n frames by spreading the mismatch.
export function closeLoop(fr) {
  const n = fr.length - 1, out = fr.slice(0, n).map(v => v.slice());
  for (let c = 0; c < MSIZE; c++) { const d = fr[n][c] - fr[0][c]; for (let i = 0; i < n; i++) out[i][c] -= (d * i) / n; }
  return out;
}
// Cross-fade the tail into the head.
export function fadeLoop(fr, k) {
  const n = fr.length - k, out = fr.slice(0, n).map(v => v.slice());
  for (let i = 0; i < k; i++) { const w = i / k, e = w * w * (3 - 2 * w); out[i] = lerpF(fr[n + i], fr[i], e); }
  return out;
}
export function mirrorF(v) {
  const o = v.slice();
  for (const n of ['hx', 'yaw', 'roll', 'hipTwist', 'hipTilt', 'twist', 'lean', 'turn', 'tilt']) o[M[n]] = -v[M[n]];
  o[M.shL] = v[M.shR]; o[M.shR] = v[M.shL]; o[M.fwdL] = v[M.fwdR]; o[M.fwdR] = v[M.fwdL];
  for (let k = 0; k < 2; k++) {
    const a = MA0 + k * MAN, b = MA0 + (1 - k) * MAN, g = MG0 + k * MGN, h = MG0 + (1 - k) * MGN;
    for (let i = 0; i < MAN; i++) o[a + i] = v[b + i];
    for (const i of [MA.x, MA.px, MA.fx, MA.nx]) o[a + i] = -o[a + i];
    for (let i = 0; i < MGN; i++) o[g + i] = v[h + i];
    for (const i of [MG.x, MG.kx, MG.yaw]) o[g + i] = -o[g + i];
  }
  return o;
}
// Scale motion about each channel's mean (or a given centre).
export function amplify(fr, chans, k, centre) {
  for (const c of chans) { const m = centre ?? meanCol(fr, c); for (const v of fr) v[c] = m + (v[c] - m) * k; }
  return fr;
}
export const armCh = (names, k = -1) => (k < 0 ? [0, 1] : [k]).flatMap(s => names.map(n => MA0 + s * MAN + MA[n]));
export const legCh = (names, k = -1) => (k < 0 ? [0, 1] : [k]).flatMap(s => names.map(n => MG0 + s * MGN + MG[n]));
export const bodyCh = names => names.map(n => M[n]);
