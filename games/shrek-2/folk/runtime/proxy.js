// Collision proxy of a dressed body: tapered capsules in the local space of shared rig bones.
// fitProxy measures them from assembled geometry (or estimates them from def.body); makeProxy attaches
// fig.proxy, fig.proxyWorld and fig.contact to a figure.
import * as THREE from '../../vendor/three.module.min.js';
import { tuckBones } from './motion.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => mul(a, 1 / (len(a) || 1)), mix = (a, b, t) => add(a, mul(sub(b, a), t));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pct = (v, p) => { if (!v.length) return 0; v.sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))]; };
const r3 = x => Math.round(x * 1000) / 1000;
const SOFT = new Set(['cape', 'braid', 'plume', 'tassel', 'mane', 'cloth', 'hair']);

// Which shared bone owns each skin index, or a marker for loose cloth and ignored pieces.
function owners(def) {
  const H = def.helpers || {}, par = {}, out = [];
  for (const [n, p] of def.bones) par[n] = p;
  const own = n => {
    const h = H[n];
    if (h) {
      if (h.k === 'half' && h.src) return own(h.src);
      if (h.k === 'wing' || SOFT.has(h.s) || h.ear) return null;
      if (h.s === 'skirt') return '#skirt';
      if (h.s === 'tail') return '#tail';
      return par[n] ? own(par[n]) : 'hips';
    }
    if (/^(jaw|eye)/.test(n)) return 'head';
    if (/^ear/.test(n)) return null;
    if (/^clavicle/.test(n)) return 'upperchest';
    const m = /^(thumb|index|fingers)\d(_[lr])$/.exec(n); if (m) return m[1] === 'thumb' ? null : 'hand' + m[2];
    const t = /^toe(_[lr])$/.exec(n); if (t) return 'foot' + t[1];
    if (/^tail/.test(n)) return '#tail';
    return n;
  };
  for (const [n] of def.bones) out.push(own(n));
  // stand-in leg bones follow the real ones
  for (const n of tuckBones(def) || []) out.push(own(n));
  return out;
}

function gather(def, groups) {
  const own = owners(def), pts = {}, k = def.k || 1;
  for (const g of groups) {
    if ((g.kind !== 'body' && g.kind !== 'face') || /cards$/.test(g.ex?.group || '')) continue;
    const P = g.pos, si = g.geo.attributes.skinIndex.array, sw = g.geo.attributes.skinWeight.array, n = P.length / 3, step = n > 6000 ? 2 : 1;
    for (let i = 0; i < n; i += step) {
      let j = i * 4; for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[j]) j = i * 4 + k;
      const o = own[si[j]]; if (!o) continue;
      (pts[o] ||= []).push([P[i * 3] * k, P[i * 3 + 1] * k, P[i * 3 + 2] * k]);
    }
  }
  return pts;
}

// Capsule along a limb from a to b.
function limb(P, a, b, guess, max = 1.6, off = 0.4) {
  const ax = sub(b, a), L = len(ax), d = norm(ax);
  if (!P || P.length < 12) return { a, b, r: guess, r2: guess * 0.85 };
  const u = norm(cross(d, Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), S = [[], []];
  for (const p of P) { const q = sub(p, a), t = dot(q, d) / L; if (t < 0.1 || t > 0.9) continue; S[t < 0.5 ? 0 : 1].push([dot(q, u), dot(q, v)]); }
  if (S[0].length < 4 || S[1].length < 4) return { a, b, r: guess, r2: guess * 0.85 };
  const [A, B] = S.map(Q => {
    const us = Q.map(q => q[0]), vs = Q.map(q => q[1]), u0 = pct(us, 0.08), u1 = pct(us, 0.92), v0 = pct(vs, 0.08), v1 = pct(vs, 0.92);
    let o = add(mul(u, (u0 + u1) / 2), mul(v, (v0 + v1) / 2)); const l = len(o); if (l > guess * off) o = mul(o, (guess * off) / l);
    return { o, r: Math.min(guess * max, Math.max(guess * 0.5, (u1 - u0 + v1 - v0) / 4 * 1.05)) };
  });
  return { a: add(a, A.o), b: add(b, B.o), r: Math.max(A.r, B.r * 0.7), r2: Math.max(B.r, A.r * 0.7) };
}

// Fills a slice of the torso with one to three capsules. u, v span the section; w runs along the spine.
function slab(c, u, v, w, hu, hv, hw) {
  if (hv > hu) { [u, v] = [v, u]; [hu, hv] = [hv, hu]; }
  // Slices are short along the spine, so smaller capsules side by side keep the top and bottom from bulging.
  const r = Math.max(1e-3, Math.min(hv, Math.max(hw * 1.25, hv * 0.62))), e = Math.max(0, hu - r), dv = Math.max(0, hv - r), ew = Math.max(0, hw - r * 0.8);
  if (e < r * 0.12) { const R = (hu + hv) / 2, f = Math.max(0, hw - R * 0.7); return [{ a: add(c, mul(w, -f)), b: add(c, mul(w, f)), r: R, r2: R }]; }
  if (dv < r * 0.15) {
    if (ew < r * 0.3) return [{ a: add(c, mul(u, -e)), b: add(c, mul(u, e)), r, r2: r }];
    const n = e > r * 0.6 ? 3 : 2; return Array.from({ length: n }, (_, i) => { const m = add(c, mul(u, e * (i / (n - 1) * 2 - 1))); return { a: add(m, mul(w, -ew)), b: add(m, mul(w, ew)), r, r2: r }; });
  }
  // an oval section: a wide bar through the middle and narrower ones before and behind it
  const bar = (o, h) => { const m = add(c, mul(v, o)); return { a: add(m, mul(u, -h)), b: add(m, mul(u, h)), r, r2: r }; };
  const side = Math.max(0, hu * Math.sqrt(Math.max(0, 1 - (dv / hv) ** 2)) * 1.08 - r);
  return dv > r * 0.7 ? [bar(0, e), bar(dv, side), bar(-dv, side)] : [bar(dv, Math.max(side, e * 0.8)), bar(-dv, Math.max(side, e * 0.8))];
}

function extent(P, ax, lo = 0.04, hi = 0.96) { const v = P.map(p => dot(p, ax)); return [pct(v, lo), pct(v, hi)]; }

// Elongated blob (head, hand, foot) fitted along a given direction.
function blob(P, dir, side, guessC, guessR, q = 0.05) {
  if (!P || P.length < 12) return { a: guessC, b: guessC, r: guessR, r2: guessR };
  const d = norm(dir), s = norm(sub(side, mul(d, dot(side, d)))), t = cross(d, s);
  const [d0, d1] = extent(P, d, q, 1 - q), [s0, s1] = extent(P, s, q, 1 - q), [t0, t1] = extent(P, t, q, 1 - q);
  const at = (x, y, z) => add(add(mul(d, x), mul(s, y)), mul(t, z));
  const half = (lo, hi) => { const Q = P.filter(p => { const x = dot(p, d); return x >= lo && x <= hi; }); if (Q.length < 6) return null; const [a0, a1] = extent(Q, s, 0.06, 0.94), [b0, b1] = extent(Q, t, 0.06, 0.94); return { c: [(a0 + a1) / 2, (b0 + b1) / 2], r: (a1 - a0 + b1 - b0) / 4 }; };
  const L = d1 - d0, A = half(d0 + L * 0.1, d0 + L * 0.5), B = half(d0 + L * 0.5, d1 - L * 0.1);
  const R = (s1 - s0 + t1 - t0) / 4;
  if (!A || !B) return { a: at((d0 + d1) / 2, (s0 + s1) / 2, (t0 + t1) / 2), b: at((d0 + d1) / 2, (s0 + s1) / 2, (t0 + t1) / 2), r: R, r2: R };
  let x0 = d0 + A.r, x1 = d1 - B.r; if (x1 < x0 + R * 0.3) { const m = at((d0 + d1) / 2, (s0 + s1) / 2, (t0 + t1) / 2), rr = (R * 2 + L / 2) / 3; return { a: m, b: m, r: rr, r2: rr }; }
  return { a: at(x0, ...A.c), b: at(x1, ...B.c), r: A.r, r2: B.r };
}

// def: { bones, helpers, body, rig, height, sockets }. groups: output of assemble(), or nothing for an estimate.
export function fitProxy(def, groups) {
  const W = {}, B = def.body || {}, H = def.height || 1.8, quad = def.rig === 'quad', k = H / (quad ? 1.45 : 1.8);
  for (const [n, , x, y, z] of def.bones) W[n] = [x, y, z];
  const pts = groups?.length ? gather(def, groups) : {}, out = [];
  const put = (name, part, bone, c) => {
    if (!W[bone] || !(c.r > 0)) return; const o = W[bone];
    out.push({ name, part, bone, a: sub(c.a, o).map(r3), b: sub(c.b, o).map(r3), r: r3(Math.max(0.004, c.r)), r2: r3(Math.max(0.004, c.r2 ?? c.r)) });
  };
  const putN = (name, part, bone, list) => list.forEach((c, i) => put(list.length > 1 ? `${name}${i}` : name, part, bone, c));
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const torso = ['hips', 'spine', 'chest', 'upperchest'].flatMap(n => pts[n] || []);
  const sock = n => { const s = def.sockets?.[n]; return s && W[s.bone] ? add(W[s.bone], s.pos) : null; };

  if (!quad) {
    const armR = B.armR || 0.05 * k, legR = B.legR || 0.08 * k, G = Array.isArray(B.girth) ? B.girth : [];
    const shY = W.upperarm_l?.[1] ?? H * 0.8, shX = Math.abs(W.upperarm_l?.[0] ?? 0.19 * k), hipY = W.hips[1];
    const topY = Math.max(shY + armR * 0.5, W.upperchest[1] + 0.05 * k), mid = (W.chest[1] + W.upperchest[1]) / 2;
    const bands = [['pelvis', 'hips', hipY - legR * 1.2, W.spine[1] + (W.chest[1] - W.spine[1]) * 0.3], ['belly', 'spine', W.spine[1] + (W.chest[1] - W.spine[1]) * 0.3, mid], ['chest', 'upperchest', mid, topY]];
    for (const [name, bone, y0, y1] of bands) {
      let P = torso.filter(p => p[1] >= y0 && p[1] <= y1 && Math.abs(p[0]) < Math.max(shX * 1.25, (G[2]?.[1] || 0) * 1.3));
      let hw, z0, z1;
      if (P.length > 20) { const [x0, x1] = extent(P, X, 0.03, 0.97); hw = (x1 - x0) / 2; [z0, z1] = extent(P, Z, 0.03, 0.97); }
      else {
        const sk = (pts['#skirt'] || []).filter(p => p[1] >= y0 && p[1] <= y1);
        if (sk.length > 20) { const [x0, x1] = extent(sk, X, 0.03, 0.97); hw = (x1 - x0) / 2; [z0, z1] = extent(sk, Z, 0.03, 0.97); }
        else if (G.length) { const m = (y0 + y1) / 2, g = G.reduce((a, b) => (Math.abs(b[0] - m) < Math.abs(a[0] - m) ? b : a)); [, hw, z1, z0] = g; }
        else { hw = shX * 0.85; z1 = 0.12 * k; z0 = -0.1 * k; }
      }
      putN(name, 'torso', bone, slab([0, (y0 + y1) / 2, (z0 + z1) / 2], X, Z, Y, hw, (z1 - z0) / 2, (y1 - y0) / 2));
    }
    put('neck', 'neck', 'neck', limb(pts.neck, W.neck, W.head, armR * 1.1, 1.4, 0.3));
    const top = sock('head') || add(W.head, [0, 0.2 * k, 0]), eye = W.eye_l || add(W.head, [0.03 * k, 0.08 * k, 0.08 * k]);
    const hr = (top[1] - W.head[1]) * 0.5;
    put('head', 'head', 'head', blob(pts.head, Y, X, [0, eye[1], eye[2] - hr * 0.8], hr, 0.04));
    for (const s of ['_l', '_r']) {
      const sx = s === '_l' ? 1 : -1, ua = W['upperarm' + s], fa = W['forearm' + s], ha = W['hand' + s], th = W['thigh' + s], sh = W['shin' + s], ft = W['foot' + s];
      put('upperarm' + s, 'arm', 'upperarm' + s, limb(pts['upperarm' + s], ua, fa, armR, 1.5, 0.3));
      put('forearm' + s, 'arm', 'forearm' + s, limb(pts['forearm' + s], fa, ha, armR * 0.85));
      const grip = sock('hand' + s) || add(ha, [0.08 * k * sx, -0.02 * k, 0]);
      const hc = blob(pts['hand' + s], [sx, 0, 0], Z, grip, armR * 0.6); hc.r = hc.r2 = Math.min(hc.r, armR * 0.75); put('hand' + s, 'hand', 'hand' + s, hc);
      put('thigh' + s, 'leg', 'thigh' + s, limb(pts['thigh' + s], th, sh, legR, 1.35, 0.3));
      put('shin' + s, 'leg', 'shin' + s, limb(pts['shin' + s], sh, ft, legR * 0.68));
      const toe = W['toe' + s] || add(ft, [0, -ft[1] * 0.7, 0.12 * k]);
      put('foot' + s, 'foot', 'foot' + s, blob(pts['foot' + s], Z, X, mix(ft, toe, 0.5), Math.max(0.02, ft[1] * 0.6)));
      // skirts and coat tails: one capsule per side, riding the thigh
      const S = (pts['#skirt'] || []).filter(p => p[0] * sx > -0.01);
      if (S.length > 30) {
        const [y0, y1] = extent(S, Y, 0.02, 0.98);
        if (y1 - y0 > 0.12 * k) {
          const ring = (lo, hi) => { const Q = S.filter(p => p[1] >= lo && p[1] <= hi); if (Q.length < 8) return null; const [x0, x1] = extent(Q, X), [z0, z1] = extent(Q, Z); const outer = Math.max(Math.abs(x0), Math.abs(x1)), r = Math.min(outer * 0.62, (z1 - z0) / 2); return { c: [sx * Math.max(0, outer - r), (lo + hi) / 2, (z0 + z1) / 2], r }; };
          const L = y1 - y0, A = ring(y1 - L * 0.35, y1 - L * 0.1), C = ring(y0 + L * 0.05, y0 + L * 0.3);
          if (A && C) { C.r = Math.min(C.r, A.r * 1.5); put('skirt' + s, 'skirt', 'thigh' + s, { a: A.c, b: C.c, r: A.r, r2: C.r }); }
        }
      }
    }
  } else {
    const g = typeof B.girth === 'number' ? B.girth : 0.25 * k;
    const hz = W.hips[2], cz = W.upperchest[2];
    const m1 = (W.spine[2] + W.chest[2]) / 2 - g * 0.3, m2 = (W.chest[2] + cz) / 2 - g * 0.3;
    const bands = [['rump', 'hips', hz - g * 0.9, m1], ['belly', 'spine', m1, m2], ['chest', 'chest', m2, cz + g * 0.6]];
    for (const [name, bone, z0, z1] of bands) {
      const P = torso.filter(p => p[2] >= z0 && p[2] <= z1 && p[1] < (B.backY || H) + 0.1 * k);
      let hw = g * 0.85, y0 = W[bone][1] - g * 1.2, y1 = B.backY || W[bone][1] + g * 0.7;
      if (P.length > 20) { const [x0, x1] = extent(P, X, 0.03, 0.97); hw = (x1 - x0) / 2; [y0, y1] = extent(P, Y, 0.03, 0.97); }
      putN(name, 'torso', bone, slab([0, (y0 + y1) / 2, (z0 + z1) / 2], Y, X, Z, (y1 - y0) / 2, hw, (z1 - z0) / 2));
    }
    const nk = W.neck2 ? 'neck2' : null;
    put('neck', 'neck', 'neck', limb(pts.neck, W.neck, nk ? W.neck2 : W.head, g * 0.5));
    if (nk) put('neck2', 'neck', 'neck2', limb(pts.neck2, W.neck2, W.head, g * 0.42));
    const mouth = sock('mouth') || add(W.head, [0, -0.12 * k, 0.3 * k]);
    put('head', 'head', 'head', blob(pts.head, sub(mouth, W.head), X, mix(W.head, mouth, 0.5), 0.13 * k, 0.04));
    for (const s of ['_l', '_r']) for (const f of ['f', 'b']) {
      const n = [1, 2, 3].map(i => `${f}leg${i}${s}`).concat(`${f}hoof${s}`);
      for (let i = 0; i < 3; i++) if (W[n[i]] && W[n[i + 1]]) put(n[i], 'leg', n[i], limb(pts[n[i]], W[n[i]], W[n[i + 1]], [0.1, 0.06, 0.04][i] * k, 1.5, i ? 0.4 : 0.25));
      if (W[n[3]]) put(n[3], 'foot', n[3], blob(pts[n[3]], Z, X, [W[n[3]][0], W[n[3]][1] * 0.5, W[n[3]][2]], 0.05 * k));
    }
  }
  const T = pts['#tail'];
  if (T?.length > 20 && W.tail1) {
    const ch = ['tail1', 'tail2', 'tail3'].filter(n => W[n]);
    ch.forEach((n, i) => {
      const a = W[n], b = W[ch[i + 1]] || add(a, sub(a, W[ch[i - 1]] || W.hips));
      const near = T.filter(p => { let best = 0, bd = 1e9; ch.forEach((m, j) => { const c = mix(W[m], W[ch[j + 1]] || b, 0.5), d = len(sub(p, c)); if (d < bd) { bd = d; best = j; } }); return best === i; });
      if (near.length > 10) put(n, 'tail', n, limb(near, a, b, 0.03 * k, 2.5, 1));
    });
  }
  return out;
}

// Compact storage: [name, part, bone, ax, ay, az, bx, by, bz, r, r2]
export const packProxy = list => list.map(c => [c.name, c.part, c.bone, ...c.a, ...c.b, c.r, c.r2]);
export const unpackProxy = rows => rows.map(([name, part, bone, ax, ay, az, bx, by, bz, r, r2]) => ({ name, part, bone, a: [ax, ay, az], b: [bx, by, bz], r, r2: r2 ?? r }));

const _p = new THREE.Vector3(), _ab = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();

export function makeProxy(fig, capsules) {
  fig.proxy = (capsules || []).filter(c => fig.bones[c.bone]).map(c => ({ ...c, r2: c.r2 ?? c.r }));
  const scratch = [];
  fig.proxyWorld = (out = []) => {
    fig.root.updateWorldMatrix(true, true);
    for (let i = 0; i < fig.proxy.length; i++) {
      const c = fig.proxy[i], b = fig.bones[c.bone];
      const e = b.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]);
      const o = (out[i] ||= { a: new THREE.Vector3(), b: new THREE.Vector3() });
      o.name = c.name; o.part = c.part; o.bone = c.bone; o.a.fromArray(c.a).applyMatrix4(b.matrixWorld); o.b.fromArray(c.b).applyMatrix4(b.matrixWorld); o.r = c.r * s; o.r2 = (c.r2 ?? c.r) * s;
    }
    out.length = fig.proxy.length; return out;
  };
  fig.contact = (point, radius = 0, filter) => {
    _p.set(point.x ?? point[0], point.y ?? point[1], point.z ?? point[2]);
    const L = fig.proxyWorld(scratch); let best = Infinity, hit = -1, br = 0; const bc = new THREE.Vector3();
    for (let i = 0; i < L.length; i++) {
      const c = L[i]; if (filter && !filter(fig.proxy[i])) continue;
      _ab.subVectors(c.b, c.a); const l2 = _ab.lengthSq(), t = l2 > 1e-12 ? Math.max(0, Math.min(1, _n.subVectors(_p, c.a).dot(_ab) / l2)) : 0;
      _c.copy(c.a).addScaledVector(_ab, t); const r = c.r + (c.r2 - c.r) * t, d = _p.distanceTo(_c) - r - radius;
      if (d < best) { best = d; hit = i; br = r; bc.copy(_c); }
    }
    if (hit < 0) return null;
    const normal = _p.clone().sub(bc); if (normal.lengthSq() < 1e-12) normal.set(0, 0, 1); normal.normalize();
    return { dist: best, point: bc.addScaledVector(normal, br), normal, capsule: fig.proxy[hit] };
  };
  return fig.proxy;
}
