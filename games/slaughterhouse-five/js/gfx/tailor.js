// Cuts clothes to fit each body: cloth is draped over a measured profile of the
// torso, or grown from the body's own surface, and skinned to the same bones.
import { THREE } from './assets.js';
import { patch, FILL, FILL_HEAD } from './materials.js';

const NA = 32, NY = 48;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function weights(g, i, out) {
  out.fill(0); const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  for (let k = 0; k < 4; k++) out[si.getComponent(i, k)] += sw.getComponent(i, k);
  return out;
}

/** Radial profile of the trunk and legs. */
export function measure(b, g, BI) {
  const J = b.joints, nb = J.length, p = g.attributes.position, I = g.index.array;
  const hip = J[0].y, neck = J[BI.neck].y, sh = J[BI.armL].y, shx = Math.abs(J[BI.armL].x), knee = J[BI.shinL].y;
  const zc = (J[BI.chest].z + J[0].z) / 2 + 0.01;
  const y0 = knee * 0.5, y1 = neck + 0.06, R = new Float32Array(NA * NY);
  const arm = new Set([BI.armL, BI.armR, BI.foreL, BI.foreR, BI.handL, BI.handR, BI.head, BI.jaw]);
  const keep = new Uint8Array(p.count), w = new Float32Array(nb);
  for (let i = 0; i < p.count; i++) { weights(g, i, w); let a = 0; for (const j of arm) a += w[j]; keep[i] = a < 0.45 ? 1 : 0; }
  const put = (x, y, z) => {
    const r = (y - y0) / (y1 - y0) * (NY - 1); if (r < 0 || r > NY - 1) return;
    const a = Math.atan2(x, z - zc), d = Math.hypot(x, z - zc), ia = ((Math.round(a / (Math.PI * 2) * NA) % NA) + NA) % NA, iy = Math.round(r);
    if (d > R[iy * NA + ia]) R[iy * NA + ia] = d;
  };
  for (let t = 0; t < I.length; t += 3) {
    const A = I[t], B = I[t + 1], C = I[t + 2]; if (!keep[A] || !keep[B] || !keep[C]) continue;
    const ax = p.getX(A), ay = p.getY(A), az = p.getZ(A);
    if (ay < y0 - 0.1 || ay > y1 + 0.1) continue;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4 - i; j++) {
      const u = i / 4, v = j / 4;
      put(ax + (p.getX(B) - ax) * u + (p.getX(C) - ax) * v, ay + (p.getY(B) - ay) * u + (p.getY(C) - ay) * v, az + (p.getZ(B) - az) * u + (p.getZ(C) - az) * v);
    }
  }
  // fill gaps and mirror, then take the hull across each row so cloth bridges hollows
  for (let r = 0; r < NY; r++) {
    const row = R.subarray(r * NA, r * NA + NA);
    for (let a = 1; a < NA / 2; a++) row[a] = row[NA - a] = Math.max(row[a], row[NA - a]);
    let mx = 0, mz = 0, mb = 0;
    for (let a = 0; a < NA; a++) { const t = a / NA * Math.PI * 2; mx = Math.max(mx, Math.abs(Math.sin(t)) * row[a]); const zz = Math.cos(t) * row[a]; mz = Math.max(mz, zz); mb = Math.max(mb, -zz); }
    for (let a = 0; a < NA; a++) { const t = a / NA * Math.PI * 2, s = Math.sin(t), c = Math.cos(t), rz = c > 0 ? mz : mb; const e = 1 / Math.sqrt((s / (mx || 0.1)) ** 2 + (c / (rz || 0.1)) ** 2); row[a] = Math.max(row[a], e * 0.93); }
  }
  const S = new Float32Array(R.length);
  for (let r = 0; r < NY; r++) for (let a = 0; a < NA; a++) {
    let s = 0, n = 0;
    for (let dr = -1; dr <= 1; dr++) for (let da = -1; da <= 1; da++) { const rr = clamp(r + dr, 0, NY - 1); s += R[rr * NA + (a + da + NA) % NA]; n++; }
    S[r * NA + a] = Math.max(s / n, R[r * NA + a] * 0.97);
  }
  const at = (y, a) => {
    const fr = clamp((y - y0) / (y1 - y0) * (NY - 1), 0, NY - 1.001), fa = (((a / (Math.PI * 2)) % 1) + 1) % 1 * NA;
    const r = fr | 0, i = (fa | 0) % NA, j = (i + 1) % NA, u = fa - (fa | 0), v = fr - r;
    return lerp(lerp(S[r * NA + i], S[r * NA + j], u), lerp(S[(r + 1) * NA + i], S[(r + 1) * NA + j], u), v);
  };
  return { at, hip, neck, sh, shx, knee, zc, k: neck / 1.52 };
}

class Cloth {
  constructor() { this.p = []; this.c = []; this.si = []; this.sw = []; this.i = []; this.n = 0; }
  v(x, y, z, c, ws) {
    this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]);
    ws = ws.filter(w => w[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const t = ws.reduce((s, w) => s + w[1], 0) || 1;
    for (let k = 0; k < 4; k++) { this.si.push(ws[k] ? ws[k][0] : 0); this.sw.push(ws[k] ? ws[k][1] / t : 0); }
    return this.n++;
  }
  grid(nu, nv, fn, closed = false) {
    const o = this.n, W = closed ? nu : nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) fn(i / nu, j / nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = o + j * W + i, b = o + j * W + (i + 1) % W, c = a + W, d = b + W; this.i.push(a, c, b, b, c, d);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
}

const rgb = (c, k = 1) => { const t = new THREE.Color(c); return [t.r * k, t.g * k, t.b * k]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Grow a shell from part of the body surface. */
function shell(C, g, b, BI, pick, lift, color) {
  const p = g.attributes.position, n = g.attributes.normal, I = g.index.array, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const nb = b.joints.length, w = new Float32Array(nb), map = new Int32Array(p.count).fill(-1);
  // weld normals across seams so the shell stays closed
  const key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`, acc = new Map();
  for (let i = 0; i < p.count; i++) { const k = key(i); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const s = pick(x, y, z, weights(g, i, w)); if (!s) continue;
    const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1, d = typeof lift === 'function' ? lift(x, y, z, s) : lift;
    map[i] = C.v(x + a[0] / l * d, y + a[1] / l * d, z + a[2] / l * d, color(x, y, z, s), [0, 1, 2, 3].map(k => [si.getComponent(i, k), sw.getComponent(i, k)]));
  }
  for (let t = 0; t < I.length; t += 3) { const A = map[I[t]], B = map[I[t + 1]], D = map[I[t + 2]]; if (A >= 0 && B >= 0 && D >= 0) C.i.push(A, B, D); }
}

export const TAILORED = new Set(['coat', 'robe', 'skirt', 'toga', 'vest', 'apron', 'boots', 'sling', 'tunic', 'beard']);

export function tailor(b, g, BI, kind, tint, lod) {
  const M = measure(b, g, BI), { at, hip, neck, sh, shx, knee, zc, k } = M, J = b.joints, C = new Cloth();
  const NU = lod ? 20 : 40, NV = lod ? 8 : 18;
  const spine = [BI.hips, BI.spine, BI.chest, BI.upper];
  const bind = (x, y, z, follow = 0.75) => {
    if (y >= J[BI.spine].y - 0.04 * k) {
      let i = 0; while (i < 2 && y > J[spine[i + 1]].y) i++;
      const t = clamp((y - J[spine[i]].y) / (J[spine[i + 1]].y - J[spine[i]].y), 0, 1);
      const cl = sm((Math.abs(x) - 0.08 * k) / (0.12 * k)) * sm((y - (sh - 0.12 * k)) / (0.12 * k)) * 0.6;
      return [[spine[i], (1 - t) * (1 - cl)], [spine[i + 1], t * (1 - cl)], [x > 0 ? BI.clavL : BI.clavR, cl]];
    }
    const t = sm((hip + 0.06 * k - y) / (0.32 * k)) * follow, side = sm(x / (0.13 * k) * 0.5 + 0.5);
    const shin = sm((knee + 0.08 * k - y) / (0.2 * k)) * 0.6;
    return [[BI.hips, 1 - t], [BI.thighL, t * side * (1 - shin)], [BI.thighR, t * (1 - side) * (1 - shin)], [side > 0.5 ? BI.shinL : BI.shinR, t * shin]];
  };
  /** A tube of cloth from top(a) down to hem(a). Below `hang` it falls straight and flares. */
  const drape = ({ top, hem, ease = 0.015, hang = hip, flare = 0.05, folds = 9, amp = 0.012, a0 = 0, a1 = Math.PI * 2, gap = null, color, follow, nv = NV, twist = 0, cinch = null, keep = 0.97 }) => {
    const closed = !gap && a1 - a0 > 6.28, cols = closed ? NU : NU + 1, prev = new Float32Array(cols);
    C.grid(NU, nv, (u, v) => {
      const ci = Math.round(u * NU), gp = gap ? gap(v) : 0, a = closed ? u * Math.PI * 2 : lerp(a0, a1, u) + (gap ? lerp(gp, -gp, u) : 0);
      const y = lerp(top(a), hem(a), v);
      let r = at(y, a) + ease * k;
      if (y < hang) r = Math.max(r, prev[ci] * keep ** (18 / nv) + flare * k * (top(a) - hem(a)) / nv / 0.5);
      prev[ci] = r;
      if (cinch) r -= cinch(y) * k;
      const fall = sm((hang + 0.1 - y) / 0.5), f = Math.sin(a * folds + twist * v * 6) * 0.7 + Math.sin(a * folds * 1.7 + 1.3 + twist * v * 3) * 0.3;
      r += f * amp * k * (0.25 + fall) + amp * k * (0.3 + 0.8 * fall);
      const x = Math.sin(a) * r, z = zc + Math.cos(a) * r;
      C.v(x, y, z, color(a, v, y, f * (0.25 + fall), u), bind(x, y, z, follow));
    }, closed);
  };
  const band = (y, hgt, ease, c) => C.grid(NU, 1, (u, v) => { const a = u * Math.PI * 2, yy = y + (0.5 - v) * hgt * k, r = at(yy, a) + ease * k, x = Math.sin(a) * r, z = zc + Math.cos(a) * r; C.v(x, yy, z, c, bind(x, yy, z)); }, true);
  const ring = (y, rad, tube, c, lift = 0) => C.grid(lod ? 12 : 20, lod ? 4 : 8, (u, v) => {
    const a = u * Math.PI * 2, t = v * Math.PI * 2, r0 = Math.max(at(y, a), rad * k) + tube * k * 0.6, r = r0 + Math.cos(t) * tube * k;
    const x = Math.sin(a) * r, z = zc + Math.cos(a) * r, yy = y + Math.sin(t) * tube * k + lift * (1 - Math.cos(a)) * 0.5;
    C.v(x, yy, z, mul(c, 0.8 + 0.2 * Math.sin(t)), [[BI.upper, 0.8], [BI.neck, 0.2]]);
  }, true);
  const sleeves = (c, len = 0.95, lift = 0.012) => {
    for (const s of 'LR') {
      const A = J[BI['arm' + s]], H = J[BI['hand' + s]], d = H.clone().sub(A), L = d.length(); d.normalize();
      shell(C, g, b, BI, (x, y, z, w) => { if (w[BI['arm' + s]] + w[BI['fore' + s]] + w[BI['clav' + s]] * 0.6 < 0.5) return 0; const t = ((x - A.x) * d.x + (y - A.y) * d.y + (z - A.z) * d.z) / L; return t < len && t > -0.05 ? t + 0.1 : 0; },
        (x, y, z, t) => (lift + 0.012 * t) * k, (x, y, z, t) => mul(c, t > len - 0.02 ? 0.75 : 0.92 + 0.08 * Math.sin(t * 40)));
    }
  };

  if (kind === 'coat' || kind === 'robe' || kind === 'tunic') {
    const c = rgb(tint || '#555544'), robe = kind !== 'coat', hemY = kind === 'tunic' ? 0.12 * k : knee - (robe ? 0.12 : 0.06) * k;
    drape({ top: () => J[BI.spine].y + 0.06 * k, hem: () => hemY, ease: 0.022, hang: robe ? hip : hip - 0.02, flare: robe ? 0.07 : 0.05, keep: robe ? 0.99 : 0.975, folds: 8, amp: 0.012, a0: 0, a1: Math.PI * 2, gap: kind === 'tunic' ? null : v => 0.02 + v * v * 0.16,
      color: (a, v, y, f, u) => mul(c, (0.9 + f * 0.14) * (v > 0.93 ? 0.82 : 1) * (!robe && (u < 0.04 || u > 0.96) ? 0.8 : 1)), follow: kind === 'tunic' ? 0.6 : 0.8 });
    if (kind !== 'coat') {
      drape({ top: a => neck - 0.01 - 0.05 * k * Math.max(0, Math.cos(a)) ** 4, hem: () => J[BI.spine].y + 0.02 * k, ease: 0.02, nv: lod ? 5 : 10, amp: 0.004, color: (a, v) => mul(c, Math.abs(Math.sin(a)) < 0.12 && Math.cos(a) > 0 ? 0.75 : 0.95) });
      sleeves(c);
    }
    band(J[BI.spine].y + 0.04 * k, 0.045, 0.032, robe ? mul(c, 0.7) : rgb('#2a2018'));
  } else if (kind === 'skirt') {
    const c = rgb(tint || '#444444');
    drape({ top: () => J[BI.spine].y + 0.02 * k, hem: () => knee - 0.04 * k, ease: 0.014, hang: hip + 0.04 * k, flare: 0.11, folds: 12, amp: 0.014, color: (a, v, y, f) => mul(c, (0.9 + f * 0.15) * (v < 0.08 ? 0.75 : 1)), follow: 0.7 });
  } else if (kind === 'toga') {
    // an azure curtain wrapped about the body, thrown over the left shoulder and belted with cord
    const c = rgb(tint || '#4f7290');
    const top = a => { const s = Math.sin(a) + (Math.cos(a) < 0 ? 0.35 * -Math.cos(a) : 0); return lerp(sh - 0.16 * k, neck - 0.015, sm((s + 0.7) / 1.3)); };
    const hem = a => knee - 0.06 * k + Math.sin(a + 0.8) * 0.07 * k + Math.sin(a * 5) * 0.012;
    drape({ top, hem, ease: 0.034, hang: hip + 0.08, flare: 0.04, keep: 1, folds: 11, amp: 0.016, twist: 0.5, nv: lod ? 10 : 26,
      color: (a, v, y, f) => { const diag = Math.sin(a * 4 + y * 16) * 0.5; return mul(c, (0.84 + f * 0.2 + diag * 0.08) * (v < 0.05 || v > 0.95 ? 0.72 : 1)); }, follow: 0.75 });
    // the loose end hanging down the back and a swag across the chest
    drape({ top: a => lerp(sh - 0.3 * k, neck - 0.02, sm((Math.sin(a) + 0.8) / 1.5)), hem: a => lerp(hip - 0.05, hip + 0.12, sm((Math.sin(a) + 1) / 2)) - (Math.cos(a) < 0 ? 0.25 * k * sm(-Math.cos(a)) : 0),
      ease: 0.058, hang: hip + 0.1, flare: 0.06, keep: 1, folds: 9, amp: 0.014, twist: 1.2, a0: -1.2, a1: 4.2, nv: lod ? 5 : 12, color: (a, v, y, f) => mul(c, (1.0 + f * 0.18) * (v > 0.9 ? 0.75 : 1)), follow: 0.4 });
    // the fold over the shoulder
    C.grid(lod ? 6 : 12, 3, (u, v) => {
      const t = lerp(-1, 1, u), x = shx * (0.45 + v * 0.4), zf = at(sh - 0.02, 0.6) * 0.75, y = sh + 0.075 * k - t * t * 0.09 * k - v * 0.02, z = zc + t * zf;
      C.v(x, y, z, mul(c, 0.9 + 0.1 * Math.sin(v * 9)), [[BI.upper, 0.5], [BI.clavL, 0.5]]);
    });
    band(J[BI.spine].y, 0.03, 0.07, rgb('#7a6a4c'));
  } else if (kind === 'vest') {
    // the impresario's little coat with its fur collar
    const c = rgb(tint || '#26232a');
    drape({ top: () => neck - 0.02, hem: () => J[BI.chest].y + 0.02, ease: 0.03, flare: 0, amp: 0.006, nv: lod ? 5 : 10, gap: v => 0.12 + v * 0.25, color: (a, v, y, f, u) => mul(c, u < 0.08 || u > 0.92 ? 1.8 : 1 + f * 0.2) });
    sleeves(c, 0.62, 0.016);
    ring(neck - 0.035, 0.075, 0.04, rgb('#5a4634'), 0.03);
  } else if (kind === 'apron') {
    const c = rgb(tint || '#d8d2c4');
    drape({ top: () => J[BI.upper].y + 0.02, hem: () => knee + 0.02, ease: 0.03, hang: hip + 0.08, flare: 0.05, amp: 0.008, a0: -1.25, a1: 1.25, nv: lod ? 8 : 16,
      color: (a, v, y, f) => mul(c, 0.92 + f * 0.1), follow: 0.6 });
    // narrow the bib
    for (let i = 0; i < C.n; i++) { const y = C.p[i * 3 + 1], t = sm((y - J[BI.spine].y) / (0.12 * k)); if (t > 0) { const x = C.p[i * 3] * lerp(1, 0.5, t); C.p[i * 3] = x; const a = Math.atan2(x, C.p[i * 3 + 2] - zc); C.p[i * 3 + 2] = zc + Math.cos(a) * (at(y, a) + 0.025 * k); } }
    band(J[BI.spine].y, 0.03, 0.036, mul(c, 0.85));
  } else if (kind === 'boots') {
    const c = rgb(tint || '#151515');
    for (const s of 'LR') {
      const K = J[BI['shin' + s]], F = J[BI['foot' + s]];
      shell(C, g, b, BI, (x, y, z, w) => (w[BI['shin' + s]] + w[BI['foot' + s]] + w[BI['toe' + s]] > 0.6 && y < K.y - 0.07 * k ? 1 : 0), (x, y) => (y < F.y ? 0.005 : 0.007 + 0.006 * sm((y - F.y) / (K.y - F.y))) * k,
        (x, y) => mul(c, y < 0.025 * k ? 0.3 : y > K.y - 0.13 * k ? 1.15 : 1));
    }
  } else if (kind === 'beard') {
    const c = rgb(tint || '#cccccc'), e = b.meta.eye;
    shell(C, g, b, BI, (x, y, z, w) => {
      if (w[BI.head] + w[BI.jaw] < 0.5 || z < e[2] - 0.1) return 0;
      const dy = y - e[1], ax = Math.abs(x), line = -0.085 + Math.min(1, ax / 0.07) * 0.06;
      return dy < line && dy > -0.15 ? 1 : 0;
    }, (x, y) => 0.008 + 0.03 * sm((e[1] - 0.09 - y) / 0.05), (x, y, z) => mul(c, 0.8 + 0.2 * Math.sin(x * 300 + y * 90)));
  } else if (kind === 'sling') {
    // the right forearm rests across the chest in a cloth cradle
    const c = rgb('#e4e0d6'), y = J[BI.chest].y - 0.02, zf = zc + at(y, 0) + 0.07 * k;
    const ws = [[BI.chest, 0.6], [BI.upper, 0.4]];
    C.grid(lod ? 6 : 12, lod ? 6 : 10, (u, v) => {
      const t = v * Math.PI * 2, x = lerp(-0.2, 0.12, u) * k, r = (0.055 + 0.01 * Math.sin(u * 3.14)) * k * (u > 0.95 || u < 0.05 ? 0.6 : 1);
      const sag = Math.sin(t) < 0 ? 1.5 : 1;
      C.v(x, y + (u - 0.5) * 0.08 * k + Math.sin(t) * r * sag, zf + Math.cos(t) * r - Math.abs(u - 0.4) * 0.06 * k, mul(c, 0.85 + 0.15 * Math.sin(t)), ws);
    });
    for (const s of [-1, 1]) C.grid(8, 1, (u, v) => { const x = lerp(s * 0.1, s * 0.07, u) * k + (v - 0.5) * 0.04 * k, yy = lerp(y + 0.04, neck, u), a = Math.atan2(x, 0.12); C.v(x, yy, lerp(zf, zc + at(yy, a) + 0.015, sm(u * 1.5)), mul(c, 0.9), [[BI.upper, 1]]); });
  }
  return C.build();
}

export function clothMaterial(fill, kind) {
  const shiny = kind === 'boots';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: shiny ? 0.3 : 0.92, metalness: shiny ? 0.25 : 0, side: THREE.DoubleSide });
  return patch(m, {
    key: 'cloth' + (shiny ? 's' : ''), uniforms: fill, light: FILL, rim: true, sheen: !shiny, vhead: 'varying vec3 vRest;', vmain: 'vRest = position;', fhead: FILL_HEAD + 'varying vec3 vRest; float gWv;',
    albedo: `float wv = texture2D(uNoise, vRest.xy * 9.0 + vRest.z * 5.0).b, st = texture2D(uNoise, vRest.xy * 1.3 + vRest.z).r; gWv = wv * 0.4 + st;
      diffuseColor.rgb *= (0.9 + 0.2 * wv) * (0.85 + 0.3 * st); ${shiny ? '' : 'gSheen = 0.9;'}`,
    normal: `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
      vec3 bn = abs(det) * normal - sign(det) * (dFdx(gWv) * r1 + dFdy(gWv) * r2) * 0.006; if (dot(bn, bn) > 1e-24) normal = normalize(bn); }`,
  });
}
