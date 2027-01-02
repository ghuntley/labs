// The light field of the set on stage: baked when the set is built (bake.js) and read by
// every lit surface through lighting.js.
import * as THREE from '../three.js';
import { Voxels, bake } from './bake.js';
import { LU } from '../lighting.js';
import { MATS } from '../manifest.js';
import { T } from '../../../core/tuning.js';

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// cells along the longest side, rays per probe, cells per probe, bounces
const BUDGET = { low: [64, 24, 4, 1], medium: [96, 40, 4, 2], high: [112, 56, 4, 2], ultra: [128, 72, 4, 2] };

const _m = new THREE.Matrix4(), _c = new THREE.Color(), v9 = new Float32Array(9);

function tintOf(m) {
  const S = m.userData.surf;
  if (S) { const a = MATS[S.name] || [0.2, 0.2, 0.2]; return [a[0] * m.color.r, a[1] * m.color.g, a[2] * m.color.b]; }
  if (m.map) return [0.2 * m.color.r, 0.17 * m.color.g, 0.14 * m.color.b];
  return m.vertexColors ? [1, 1, 1] : [m.color.r, m.color.g, m.color.b];
}

function fill(V, S) {
  const lo = V.lo, hi = [lo[0] + V.nx * V.c, lo[1] + V.ny * V.c, lo[2] + V.nz * V.c];
  const add = (G, e, tint, occ, stride, lift) => {
    const A = G.attributes.position, P = A.array, C = G.attributes.color?.array, cs = G.attributes.color?.itemSize || 3, I = G.index ? G.index.array : null, n = I ? I.length : A.count;
    if (A.isInterleavedBufferAttribute || A.itemSize !== 3) return;
    const every = n > 60000 ? 3 * Math.ceil(n / 60000) : 3;
    for (let t = 0; t < n; t += every) {
      const i0 = I ? I[t] : t;
      for (let q = 0; q < 3; q++) {
        const o = (I ? I[t + q] : t + q) * 3, x = P[o], y = P[o + 1], z = P[o + 2];
        if (e) { v9[q * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v9[q * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v9[q * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
        else { v9[q * 3] = x; v9[q * 3 + 1] = y; v9[q * 3 + 2] = z; }
      }
      if ((v9[0] < lo[0] && v9[3] < lo[0] && v9[6] < lo[0]) || (v9[0] > hi[0] && v9[3] > hi[0] && v9[6] > hi[0]) || (v9[2] < lo[2] && v9[5] < lo[2] && v9[8] < lo[2]) || (v9[2] > hi[2] && v9[5] > hi[2] && v9[8] > hi[2]) || (v9[1] < lo[1] && v9[4] < lo[1] && v9[7] < lo[1]) || (v9[1] > hi[1] && v9[4] > hi[1] && v9[7] > hi[1])) continue;
      let r = tint[0], g = tint[1], b = tint[2];
      if (C && occ === 255) { r *= C[i0 * cs]; g *= C[i0 * cs + 1]; b *= C[i0 * cs + 2]; }
      const y = (r + g + b) / 3; r = y + (r - y) * 0.7; g = y + (g - y) * 0.7; b = y + (b - y) * 0.7;
      V.tri(v9, Math.min(0.7, r * lift + 0.06), Math.min(0.7, g * lift + 0.06), Math.min(0.7, b * lift + 0.06), occ, stride);
    }
  };
  S.root.updateMatrixWorld(true);
  const lift = S.indoor ? 1.5 : 1.2;
  S.root.traverse(o => {
    if (!o.isMesh || !o.visible || o.userData.noField) return;
    const m = o.material, G = o.geometry; if (!m || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || G.attributes.splat) return;
    const leaf = !!G.attributes.sway || (m.alphaTest > 0 && !m.aoMap);
    if (!G.boundingSphere) G.computeBoundingSphere();
    const R = G.boundingSphere.radius;
    if (leaf && R < 1.2) return; // grass and low plants
    const tint = leaf ? [0.07, 0.11, 0.04] : tintOf(m), occ = leaf ? 70 : 255, stride = leaf ? 2 : 1;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _m); _m.premultiply(o.matrixWorld); const e = _m.elements, r = R * Math.hypot(e[0], e[1], e[2]);
        if (e[12] + r < lo[0] || e[12] - r > hi[0] || e[14] + r < lo[2] || e[14] - r > hi[2]) continue;
        add(G, e, tint, occ, stride, lift);
      }
    } else {
      const e = o.matrixWorld.elements, same = e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14];
      add(G, same ? null : e, tint, occ, stride, lift);
    }
  });
}

let tex = null;
export const FIELD = { on: false, data: null, ms: 0, spare: new Set(), slot: new Map() };

export function clearField() {
  FIELD.on = false; FIELD.data = null; FIELD.spare.clear(); FIELD.slot.clear(); LU.uFieldK.value.x = 0;
  if (tex) { tex.dispose(); tex = null; LU.tField.value = LU.tField.none; }
}

const lampOf = l => { _c.set(l.color ?? 0xffc890); const p = l.power ?? 10; return { x: l.x, y: l.y, z: l.z, c: [_c.r * p, _c.g * p, _c.b * p], range: l.range ?? 12, src: l }; };

export function buildField(R, S) {
  clearField();
  const B = BUDGET[R.tier], L = R.look;
  if (!B || !S || L.under || S.swim || L.field === 0) return;
  const t0 = performance.now(), [cells, rays, step, bounces] = B, b = S.bounds, indoor = !!S.indoor;
  let lo, hi;
  if (indoor) {
    const sh = S.shellOf, hw = sh ? sh.w / 2 : 0, hd = sh ? sh.d / 2 : 0, pad = 0.7;
    lo = [Math.min(b.x0, -hw) - pad, -0.5, Math.min(b.z0, -hd) - pad]; hi = [Math.max(b.x1, hw) + pad, Math.min(S.ceil || 5, 14) + pad, Math.max(b.z1, hd) + pad];
  } else {
    const pad = 10, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = Math.min(45, Math.max(16, (b.x1 - b.x0) / 2 + pad)), hz = Math.min(45, Math.max(16, (b.z1 - b.z0) / 2 + pad));
    let y0 = 0, y1 = 0;
    if (S.land) { y0 = 1e9; y1 = -1e9; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const h = S.height(cx - hx + hx * i / 5, cz - hz + hz * j / 5); y0 = Math.min(y0, h); y1 = Math.max(y1, h); } }
    lo = [cx - hx, y0 - 1.5, cz - hz]; hi = [cx + hx, Math.min(y1, y0 + 20) + 16, cz + hz];
  }
  const span = Math.max(hi[0] - lo[0], hi[2] - lo[2]), cell = Math.max(indoor ? 0.18 : 0.5, span / cells);
  const V = new Voxels(lo, hi, cell);
  const g = L.ground;
  if (S.land) V.ground(S.height, g[0] * 1.2, g[1] * 1.2, g[2] * 1.2);
  fill(V, S);

  // what the authored ambient was, and what lies outside
  const sh = LU.uSH.value, k = L.light, rot = L.rot || 0, cr = Math.cos(rot), sr = Math.sin(rot);
  const hemi = R.hemi.intensity / Math.PI, H = R.hemi.color, G = R.hemi.groundColor;
  const amb = [sh[0].x * k + (H.r + G.r) * 0.5 * hemi, sh[0].y * k + (H.g + G.g) * 0.5 * hemi, sh[0].z * k + (H.b + G.b) * 0.5 * hemi], ambL = Math.max(lum(...amb), 1e-4);
  const d = R.sunDir, sunC = L.sunCol.map(v => v * L.sun);
  let sky;
  if (indoor) {
    const win = S.windows?.length > 0, out = _c.set(S.shellOf?.outside ?? 0xbfd4e8), dark = out.r + out.g + out.b < 0.4;
    const e = win ? (dark ? 0.25 : 2.2) * (S.shellOf?.glow ?? 2.2) / 2.2 : 0, m = Math.max(out.r, out.g, out.b, 1e-3);
    const col = [out.r / m, out.g / m, out.b / m].map(v => (0.4 + 0.6 * v) * e);
    sky = (x, y, z, o) => { const f = y > 0 ? 1 : 0.4; o[0] = col[0] * f; o[1] = col[1] * f; o[2] = col[2] * f; };
  } else {
    const gl = Math.max(0.02, (g[0] + g[1] + g[2]) / 3), gk = Math.min(2.5, Math.max(1, 0.2 / gl));
    const below = [0, 1, 2].map(i => (sunC[i] * Math.max(d.y, 0.15) / Math.PI + amb[i]) * g[i] * gk);
    sky = (x, y, z, o) => {
      const rx = cr * x - sr * z, rz = sr * x + cr * z;
      for (let i = 0; i < 3; i++) {
        const s = Math.max(0, sh[0].getComponent(i) + 1.5 * (sh[1].getComponent(i) * Math.max(y, 0) + sh[2].getComponent(i) * rz + sh[3].getComponent(i) * rx)) * k;
        const h = (G.getComponent ? [G.r, G.g, G.b][i] + ([H.r, H.g, H.b][i] - [G.r, G.g, G.b][i]) * (y * 0.5 + 0.5) : 0) * hemi;
        o[i] = (y >= 0 ? s : s + (below[i] - s) * Math.min(1, -y * 3) * 0.6) + h;
      }
    };
  }
  const lamps = S.lamps.filter(l => (l.range ?? 12) < 100).map(lampOf);
  // fittings overhead throw their light down; low lamps and fires spread it
  for (const l of lamps) {
    const up = l.y - S.height(l.x, l.z);
    const hiC = Math.max(...l.c), loC = Math.min(...l.c), vivid = hiC > 0 && loC / hiC < 0.15; // coloured glow and paper lanterns spill all round
    l.down = l.src.down ?? (l.src.flicker || vivid ? 0 : up > 1.9 ? (l.src.power >= 25 && indoor ? 0.45 : T.lampDownK) : up > 1.2 && (l.src.range ?? 12) <= 5 ? 0.6 : 0.15);
    l.gain = 1 + l.down * T.lampGainK;
    l.src.spread = l.down; l.src.gain = l.gain; l.src.reach = 1 - l.down * T.lampReachK; l.range *= l.src.reach; l.c = l.c.map(v => v * l.gain);
  }
  // indoors the strongest lamps stay live and the rest are baked in, shadows and all
  let spare = [], seen = [];
  const live = R.q.lights - (S.dark ? 1 : 0);
  if (indoor) {
    const order = lamps.slice().sort((a, b) => (b.src.power ?? 10) - (a.src.power ?? 10));
    seen = order.slice(0, Math.min(8, live)); spare = order.slice(seen.length);
    seen.forEach((l, i) => FIELD.slot.set(l.src, i)); for (const l of spare) FIELD.spare.add(l.src);
  }

  const F = bake(V, { sun: [d.x, d.y, d.z], sunC: indoor && !S.windows?.length ? [0, 0, 0] : sunC, sky, lamps, spare, seen, soft: rays > 30 ? 5 : 1, indoor, rays, step, bounces, reach: indoor ? 0 : 40 });
  const P = F.nx * F.ny * F.nz;

  // settle the result against the authored level
  const meanL = lum(...F.mean);
  let gain = 1, floor = 0;
  if (indoor) {
    floor = L.fieldFloor ?? T.fieldFloorK;
    gain = meanL > 1e-5 ? ambL * (T.fieldIndoorK - floor) / meanL : 0;
    if (!gain) floor = 1;
  }
  const slabs = F.seen ? 4 : 2, out = new Uint16Array(P * 4 * slabs), h = THREE.DataUtils.toHalfFloat;
  const put = (s, p, r, gg, bb, a) => { const o = (s * P + p) * 4; out[o] = h(r); out[o + 1] = h(gg); out[o + 2] = h(bb); out[o + 3] = h(a); };
  const res = new Float32Array(P * 3);
  for (let p = 0; p < P; p++) {
    let r = F.L0[p * 3] * gain, gg = F.L0[p * 3 + 1] * gain, bb = F.L0[p * 3 + 2] * gain, dx = F.D[p * 3], dy = F.D[p * 3 + 1], dz = F.D[p * 3 + 2];
    let l = lum(r, gg, bb);
    if (indoor) {
      // tame hot spots beside lamps and windows, and keep some of the authored tint
      { const s = Math.pow(Math.max(l, 1e-5) / (ambL * (T.fieldIndoorK - floor)), T.fieldContrast - 1); r *= s; gg *= s; bb *= s; l *= s; }
      const cap = ambL * 2.2, s = l > cap ? (cap + (l - cap) * 0.3) / l : 1; r *= s; gg *= s; bb *= s; l *= s;
      const tintK = 0.55; r += (amb[0] / ambL * l - r) * tintK; gg += (amb[1] / ambL * l - gg) * tintK; bb += (amb[2] / ambL * l - bb) * tintK;
      const sat = 0.7; r = l + (r - l) * sat; gg = l + (gg - l) * sat; bb = l + (bb - l) * sat;
      const fl = ambL * floor * (0.6 + 0.4 * Math.min(1.5, l / ambL + 0.3)), share = l / Math.max(l + fl, 1e-6);
      dx *= share; dy = dy * share + 0.25 * (1 - share); dz *= share;
      r += amb[0] * fl / ambL; gg += amb[1] * fl / ambL; bb += amb[2] * fl / ambL;
    } else {
      const min = ambL * T.fieldOutdoorMinK;
      if (l < min) { const s = min - l; r += amb[0] / ambL * s; gg += amb[1] / ambL * s; bb += amb[2] / ambL * s; }
      const mx = T.fieldMixK; r = amb[0] + (r - amb[0]) * mx; gg = amb[1] + (gg - amb[1]) * mx; bb = amb[2] + (bb - amb[2]) * mx;
    }
    if (F.extra) {
      let er = F.extra[p * 3] * 0.3, eg = F.extra[p * 3 + 1] * 0.3, eb = F.extra[p * 3 + 2] * 0.3, el = lum(er, eg, eb);
      { const lim = ambL * 0.6, s = 1 / (1 + el / lim); er *= s; eg *= s; eb *= s; el *= s; }
      const t = lum(r, gg, bb) + el + 1e-6, w = el / t;
      dx = dx * (1 - w) + F.extraD[p * 3] * 2 * w; dy = dy * (1 - w) + F.extraD[p * 3 + 1] * 2 * w; dz = dz * (1 - w) + F.extraD[p * 3 + 2] * 2 * w;
      r += er; gg += eg; bb += eb;
    }
    const dl = Math.hypot(dx, dy, dz), lim = 1.3; if (dl > lim) { dx *= lim / dl; dy *= lim / dl; dz *= lim / dl; }
    res[p * 3] = r; res[p * 3 + 1] = gg; res[p * 3 + 2] = bb;
    put(0, p, r, gg, bb, 1); put(1, p, dx, dy, dz, F.vis[p]);
    if (F.seen) { const s = F.seen, o = p * 8; put(2, p, s[o], s[o + 1], s[o + 2], s[o + 3]); put(3, p, s[o + 4], s[o + 5], s[o + 6], s[o + 7]); }
  }
  tex = new THREE.Data3DTexture(out, F.nx, F.ny, F.nz * slabs); LU.uFieldS.value.set(1 / slabs, slabs > 2 ? 1 : 0);
  tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  LU.tField.value = tex;
  LU.uFieldLo.value.set(...F.lo); LU.uFieldInv.value.set(1 / F.size[0], 1 / F.size[1], 1 / F.size[2]);
  LU.uFieldK.value.set(1, F.size[0] / F.nx * 0.6, 1 / ambL, indoor ? 1 : 0);
  LU.uFieldN.value.set(F.nx, F.ny, F.nz);
  Object.assign(FIELD, { on: true, data: F, res, ms: performance.now() - t0, amb, gain, indoor });
}

// Light arriving at a point, for things lit on the CPU.
export function fieldAt(x, y, z, out) {
  const F = FIELD.data; if (!F) return null;
  const i = Math.min(F.nx - 1, Math.max(0, ((x - F.lo[0]) / F.size[0] * F.nx) | 0)), j = Math.min(F.ny - 1, Math.max(0, ((y - F.lo[1]) / F.size[1] * F.ny) | 0)), k = Math.min(F.nz - 1, Math.max(0, ((z - F.lo[2]) / F.size[2] * F.nz) | 0));
  const p = ((k * F.ny + j) * F.nx + i) * 3; return out.setRGB(FIELD.res[p], FIELD.res[p + 1], FIELD.res[p + 2]);
}
