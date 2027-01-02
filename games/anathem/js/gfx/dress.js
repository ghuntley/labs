// Geometry for the dressing planned in core/dress.js: decal sheets, bevelled
// blocks, mouldings that break up plain masses, and the map of contact shade.
import * as THREE from './three.js';
import { GRIME, Site, dress, contactMap } from '../../core/dress.js';

// One sheet for every decal of a place. Opacity rides in the alpha of the colour.
export function decalSheet(list, heightAt) {
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  for (const d of list) {
    const i = GRIME.indexOf(d.kind), u0 = (i % 4) / 4 + 0.003, v0 = 1 - ((i >> 2) + 1) / 4 + 0.003, S = 0.244;
    const n = d.drape ? 4 : 1, o = pos.length / 3, lift = d.drape ? 0.03 : 0.006;
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) {
      const s = k / n, t = j / n, a = (s - 0.5) * d.w, b = (t - 0.5) * d.h;
      const p = [0, 1, 2].map(c => d.c[c] + d.u[c] * a + d.v[c] * b + d.n[c] * lift);
      if (d.drape && heightAt) p[1] = heightAt(p[0], p[2]) + lift;
      pos.push(...p); nrm.push(...d.n); uv.push(u0 + s * S, v0 + t * S); col.push(1, 1, 1, d.a);
    }
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = o + j * (n + 1) + k, b = a + 1, c = a + n + 1, e = c + 1; idx.push(a, b, e, a, e, c); }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), col: new Float32Array(col), idx: new Uint32Array(idx) };
}

// A block standing on y=0 with chamfered edges.
export function bevelBox(w, h, d, b = 0.02) {
  b = Math.min(b, w / 4, h / 4, d / 4);
  const H = [w / 2, h / 2, d / 2], pos = [], nrm = [];
  const tri = (A, B, C) => {
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) < 0) { [B, C] = [C, B]; n = n.map(x => -x); }
    const l = Math.hypot(...n) || 1;
    for (const P of [A, B, C]) { pos.push(P[0], P[1] + h / 2, P[2]); nrm.push(n[0] / l, n[1] / l, n[2] / l); }
  };
  const quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
  // the corner of face `ax` at signs s
  const at = (ax, s) => [0, 1, 2].map(k => s[k] * (k === ax ? H[k] : H[k] - b));
  for (let ax = 0; ax < 3; ax++) {
    const i = (ax + 1) % 3, j = (ax + 2) % 3, S = (a, p, q) => { const s = [0, 0, 0]; s[ax] = a; s[i] = p; s[j] = q; return s; };
    for (const a of [-1, 1]) {
      quad(at(ax, S(a, -1, -1)), at(ax, S(a, 1, -1)), at(ax, S(a, 1, 1)), at(ax, S(a, -1, 1)));
      for (const p of [-1, 1]) quad(at(ax, S(a, p, -1)), at(ax, S(a, p, 1)), at(i, S(a, p, 1)), at(i, S(a, p, -1)));
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// Mouldings, plinths and bands for the plain blocks and drums of a layout.
export function mouldings(L) {
  const out = [], box = (it, y, grow, h, o = {}) => out.push({ k: '#box', mat: it.mat, x: it.x, y, z: it.z, w: it.w + grow, h, d: it.d + grow, ry: it.ry || 0, tint: it.tint, ...o });
  const ring = (it, y, grow, h, o = {}) => out.push({ k: '#cyl', mat: it.mat, x: it.x, y, z: it.z, r: it.r + grow, h, n: it.n, tint: it.tint, ...o });
  for (const it of L.items) {
    if (it.rx || it.rz || it.floor || it.roof || it.swapless) continue;
    if (it.k === '#box') {
      if (it.mat === 'marble' && it.y > 5) { // entablature
        box(it, it.y + it.h, 0.4, 0.25); box(it, it.y + it.h - 0.12, 0.18, 0.12); box(it, it.y, 0.12, 0.14);
        const cs = Math.cos(it.ry), sn = Math.sin(it.ry), n = Math.floor(it.w / 0.9);
        for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.9; out.push({ k: '#box', mat: it.mat, x: it.x + cs * o, y: it.y + it.h - 0.3, z: it.z - sn * o, w: 0.28, h: 0.18, d: it.d + 0.16, ry: it.ry, plain: true }); }
      } else if (it.mat === 'block' && it.h > 3 && !L.indoor) {
        box(it, it.y + it.h, 0.4, 0.3, { mat: 'ashlar' }); box(it, it.y + it.h - 0.25, 0.16, 0.25, { mat: 'ashlar' }); box(it, it.y, 0.2, 0.5, { mat: 'ashlar' });
      } else if (it.mat === 'ashlar' && it.h > 5 && it.w > 5) box(it, it.y + it.h, 0.3, 0.25);
      else if (it.mat === 'brick' && it.h > 8) { box(it, 0, 0.16, 1.1, { mat: 'concrete' }); box(it, 1.1, 0.24, 0.1, { mat: 'concrete' }); box(it, 5.1, 0.14, 0.3, { mat: 'concrete' }); }
      else if (it.mat === 'marble' && it.h < 0.5 && it.w > 4) box(it, 0, 0.3, 0.08);
      else if (it.mat === 'wood' && it.y > 2 && it.w < 1) for (const s of [-1, 1]) out.push({ k: '#box', mat: 'metal', x: it.x, y: it.y - 0.03, z: it.z + s * 3, w: it.w + 0.06, h: it.h + 0.06, d: 0.1, tint: 0x444444 });
    } else if (it.k === '#cyl' && !it.ring) {
      if (it.mat === 'metal' && it.h > 6) {
        ring(it, 0, 0.25, 0.5); ring(it, 0.5, 0.12, 0.3); ring(it, it.h - 0.8, 0.25, 0.8); ring(it, it.h - 1.1, 0.12, 0.3);
        for (const y of [5.5, 8]) ring(it, y, 0.08, 0.25);
        for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; out.push({ k: '#cyl', mat: 'metal', x: it.x + Math.sin(a) * (it.r + 0.02), y: 0.8, z: it.z + Math.cos(a) * (it.r + 0.02), r: 0.07, h: it.h - 1.9, n: 6, tint: 0x555a60 }); }
      } else if ((it.mat === 'marble' || it.mat === 'concrete' || it.mat === 'ashlar') && it.h >= 0.3 && it.h < 3 && it.r < 4) {
        ring(it, it.y, 0.12, Math.min(0.15, it.h * 0.3));
        if (it.h > 1) ring(it, it.y + it.h - 0.15, 0.1, 0.15);
      } else if (it.mat === 'glow' && it.h <= 0.1 && it.r < 1 && it.y > 5) { // a shade over a hanging lamp
        out.push({ k: '#cyl', mat: 'metal', x: it.x, y: it.y + 0.06, z: it.z, r: it.r + 0.12, h: 0.08, n: 12, tint: 0x3a4a44 });
        out.push({ k: '#cyl', mat: 'metal', x: it.x, y: it.y + 0.14, z: it.z, r: it.r * 0.6, h: 0.18, n: 12, tint: 0x3a4a44 });
        out.push({ k: '#cyl', mat: 'metal', x: it.x, y: it.y + 0.32, z: it.z, r: 0.1, h: 0.2, n: 8, tint: 0x3a4a44 });
      }
    }
  }
  return out;
}

// Plans the dressing of a built place. chunks: [{pos, idx, mat}].
export function plan(L, look, q, chunks, items, T) {
  const b = L.bounds, land = T && !L.high, base = land ? L.ground.y || 0 : 0;
  const ground = land ? (x, z) => {
    const y = T.height(x, z), m = T.mix(x, z, y, 0), g = L.ground, paved = g.b === 'flag' || g.b === 'cobble';
    return { y, mat: m > 0.5 ? g.b : g.a, path: !!g.path && m > 0.5 && (paved || Math.abs(x) < 6) };
  } : null;
  const site = new Site({ ground, base, reach: (b.r || Math.max(b.w, b.d)) + (L.indoor ? 4 : 18) });
  for (const c of chunks) site.add(c.pos, c.idx, c.mat);
  return dress(L, site, { amount: q.dress ?? 1, snow: look.snow || 0, age: look.age ?? 1, moss: look.moss || 0, items });
}

export function contactTexture(L, chunks) {
  const b = L.bounds, half = Math.min(40, (b.r || Math.max(b.w, b.d)) + 6), base = L.ground && !L.high ? L.ground.y || 0 : 0;
  const M = contactMap(chunks, { half, n: 256, base });
  const t = new THREE.DataTexture(M.data, M.n, M.n, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, half, base };
}
