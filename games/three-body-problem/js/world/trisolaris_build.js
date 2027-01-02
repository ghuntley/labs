// Monumental building for the worlds of Three Body: pyramids of coursed stone, gateways, granaries for the dehydrated.
import * as THREE from '../gfx/three.js';
import { Geo, geos, M, uvk, shade, vn, fbm, occupy } from './trisolaris_kit.js';
import { rng, clamp, smooth } from '../util.js';

const PI = Math.PI;

// A carved band on a wall facing +z in the builder's frame. row: 0 fret, 1 masks, 2 trigrams, 3 dentils.
export function band(g, x0, x1, y0, h, z, row = 0, sh = 1) {
  const k = uvk('frieze'), L = (x1 - x0) / (h * 4), v0 = (row + 1) / 4 - 0.004, v1 = row / 4 + 0.004;
  g.quad([x0, y0, z], [x1, y0, z], [x1, y0 + h, z], [x0, y0 + h, z], [0, v0 * k, L * k, v0 * k, L * k, v1 * k, 0, v1 * k], sh);
}
// The same band wrapped round a square of half width `hw`.
export function bandRing(g, x, y, z, hw, h, row = 0, hd = hw) {
  for (let s = 0; s < 4; s++) g.at(x, y, z, s * PI / 2, () => { const a = s % 2 ? hd : hw, b = s % 2 ? hw : hd; band(g, -a, a, 0, h, b + 0.01, row); });
}

// A great pyramid. Each face is laid in courses of real blocks, with a stair, a gate and weathering.
// style: 'egypt' pointed, 'step' terraced with stairs, 'gothic' crowned with spires.
export function greatPyramid(S, x, y, z, w, h, { tiers: nt = 9, c = 0xb0a088, style = 'egypt', top = 0, courses = 60, wear = 0.5, gate = true, stair = style === 'step', seed = 1, a = 0, faces = [0, 1, 2, 3], cap = 0xc8a050, lit = 0, detail = 1 } = {}) {
  if (S.dry) return;
  const q = (S.R.q.look === 0 ? 0.35 : S.k.lo ? 0.55 : 1) * detail, R = rng(seed * 31 + 7);
  const G = geos(S), st = G(M.ashlar), fr = G(M.frieze), dk = G('matte'), au = G('metal');
  const N = Math.max(10, Math.round(courses * q)), hw0 = w / 2, hw1 = top / 2, ch = h / N;
  const half = t => hw0 + (hw1 - hw0) * t;
  // distant stone keeps blocks of a readable size
  const uvs = clamp(ch / 1.2, 1, 12); st.tile *= uvs;
  const tiers = style === 'step' ? nt : 0;
  const base = new THREE.Color(c), col = new THREE.Color();
  const tone = (t, u, f) => { const n = fbm(u * 3 + f * 10 + seed, t * 4, 3), streak = vn(u * 40 + f * 7, t * 1.5); return col.copy(base).multiplyScalar((0.78 + n * 0.45) * (1 - wear * 0.25 * smooth(0.55, 0.8, streak)) * (0.8 + 0.2 * smooth(0, 0.15, t))); };
  st.at(x, y, z, a, () => fr.at(x, y, z, a, () => dk.at(x, y, z, a, () => au.at(x, y, z, a, () => {
    for (const f of faces) {
      const ry = f * PI / 2;
      const each = fn => { const gs = [st, fr, dk, au]; const rec = i => i < 4 ? gs[i].at(0, 0, 0, ry, () => rec(i + 1)) : fn(); rec(0); };
      each(() => {
        const n = f === 0 ? N : Math.max(8, Math.round(N * 0.6)), dh = h / n;
        for (let i = 0; i < n; i++) {
          const t0 = i / n, t1 = (i + 1) / n; let r0 = half(t0), r1 = half(t1);
          let batter, next;
          if (tiers) {
            // steep terrace walls with a walk on each
            const per = n / tiers, k = Math.floor(i / per + 1e-6), u0 = i / per - k, u1 = (i + 1) / per - k, A = half(k / tiers), B = half((k + 1) / tiers), inset = (A - B) * 0.35;
            r0 = A - inset * u0; r1 = A - inset * Math.min(1, u1); batter = r1;
            next = (i + 1) / per >= k + 1 - 1e-6 ? B : r1;
          } else { batter = r0 + (r1 - r0) * 0.45; next = r1; }
          const y0 = i * dh, y1 = y0 + dh, segs = Math.max(1, Math.round(r0 * 2 / (dh * (f === 0 ? 5 : 12)) * Math.min(1, q + 0.2)));
          const capZone = style === 'egypt' && t0 > 0.86;
          if (capZone) { // smooth casing survives near the apex
            st.color(tone(t0, 0.5, f), 1.15);
            st.quad([-r0, y0, r0], [r0, y0, r0], [r1, y1, r1], [-r1, y1, r1]);
            continue;
          }
          let u = -1;
          for (let s = 0; s < segs; s++) {
            const u1 = s === segs - 1 ? 1 : Math.min(1, u + (2 / segs) * R.range(0.6, 1.4)); if (u >= 1) break;
            const edge = Math.abs((u + u1) / 2), lost = R() < wear * 0.12 * (0.4 + edge) ? dh * R.range(0.3, 0.9) : R() * dh * 0.12;
            const j = R.range(0.9, 1.08);
            st.color(tone(t0, (u + u1) / 2, f), j);
            const A0 = r0 - lost, A1 = batter - lost;
            const xa = u * A0, xb = u1 * A0, xc = u1 * A1, xd = u * A1;
            const T = st.tile, o = R();
            st.quad([xa, y0, A0], [xb, y0, A0], [xc, y1, A1], [xd, y1, A1], [o, 0, o + (xb - xa) / T, 0, o + (xb - xa) / T, -dh / T, o, -dh / T], [0.72, 0.72, 1.05, 1.05]);
            const nb = Math.min(next, A1);
            st.quad([xd, y1, A1], [xc, y1, A1], [u1 * nb, y1, nb], [u * nb, y1, nb], null, 1.1);
            if (lost > dh * 0.25 && f === 0) { st.quad([xa, y0, r0], [xa, y0, A0], [xd, y1, A1], [xd, y1, batter], null, 0.6); st.quad([xb, y0, A0], [xb, y0, r0], [xc, y1, batter], [xc, y1, A1], null, 0.6); }
            u = u1;
          }
          // close the corners
          st.color(tone(t0, 1, f), 0.9);
          if (tiers && next < r1 - 0.01) {
            st.quad([-r1, y1, r1], [r1, y1, r1], [next, y1, next], [-next, y1, next], null, 0.95);
            if (q > 0.5 || f === 0) { const bh = Math.min(dh * 1.2, h / tiers * 0.14), rr = r1 + (r0 - r1) * (bh / dh); fr.color(base, 1.05); const k = uvk('frieze'), L = r1 * 2 / (bh * 4), row = (Math.round(t1 * tiers) % 2) * 3; fr.quad([-rr, y1 - bh, rr + 0.05 * uvs], [rr, y1 - bh, rr + 0.05 * uvs], [r1, y1, r1 + 0.05 * uvs], [-r1, y1, r1 + 0.05 * uvs], [0, (row + 1) / 4 * k, L * k, (row + 1) / 4 * k, L * k, row / 4 * k, 0, row / 4 * k]); }
          }
        }
        // a dark core so that no gap shows sky
        st.color(base, 0.5); const inset = tiers ? (hw0 - hw1) / tiers : ch;
        st.quad([-hw0 + inset, 0, hw0 - inset], [hw0 - inset, 0, hw0 - inset], [Math.max(0, hw1 - inset * 0.2), h * 0.995, Math.max(0, hw1 - inset * 0.2)], [-Math.max(0, hw1 - inset * 0.2), h * 0.995, Math.max(0, hw1 - inset * 0.2)]);
        if (stair && (f === 0 || style === 'step' && stair === 4)) {
          const sw = w * 0.07, out = (tiers ? (hw0 - hw1) / tiers * 0.75 : ch * 1.5), steps = Math.round(90 * q) + 10, z0 = hw0 + out, z1 = hw1;
          for (let i = 0; i < steps; i++) {
            const t0 = i / steps, t1 = (i + 1) / steps, za = z0 + (z1 - z0) * t0, zb = z0 + (z1 - z0) * t1, ya = h * t0, yb = h * t1;
            st.color(base, 0.95 + R() * 0.15);
            st.quad([-sw / 2, ya, za], [sw / 2, ya, za], [sw / 2, yb, za], [-sw / 2, yb, za], null, 0.75);
            st.quad([-sw / 2, yb, za], [sw / 2, yb, za], [sw / 2, yb, zb], [-sw / 2, yb, zb], null, 1.1);
          }
          for (const s of [-1, 1]) { // balustrades
            const bw = sw * 0.14, xa = s * sw / 2, xb = s * (sw / 2 + bw), up = Math.min(h / steps * 1.5, top ? 0.5 : 99), [l, r] = s > 0 ? [xa, xb] : [xb, xa];
            st.color(base, 1.05);
            st.quad([l, up, z0], [r, up, z0], [r, h + up, z1], [l, h + up, z1]);
            st.quad([l, 0, z0], [r, 0, z0], [r, up, z0], [l, up, z0]);
            st.quad([r, 0, z0], [r, h - out * 2, z1 - out], [r, h + up, z1], [r, up, z0], null, 0.8);
            st.quad([l, h - out * 2, z1 - out], [l, 0, z0], [l, up, z0], [l, h + up, z1], null, 0.8);
          }
        }
        if (gate && f === 0 && !stair) portal(st, fr, dk, base, w * 0.035, h * 0.06, hw0, (hw0 - hw1) / h);
      });
    }
    if (top > 0) { st.color(base); st.quad([-hw1, h, hw1], [hw1, h, hw1], [hw1, h, -hw1], [-hw1, h, -hw1]); }
    if (style === 'egypt' && cap) { const t = 0.95, r = half(t) * 1.04; au.color(cap); for (let f = 0; f < 4; f++) au.at(0, 0, 0, f * PI / 2, () => au.quad([-r, h * t, r], [r, h * t, r], [0, h * 1.005, 0], [0, h * 1.005, 0])); }
    if (style === 'gothic') gothicCrown(st, G, base, hw1, h, w, q, x, y, z, a, lit);
  }))));
  G.done();
}

// A deep doorway framed by battered jambs and a carved lintel, on a face at depth z that leans back by `lean` per metre.
function portal(st, fr, dk, base, dw, dh, z, lean) {
  const D = dh * lean + dw * 0.5, W = dw * 2.6, H = dh * 1.7;
  st.color(base, 1.05);
  for (const s of [-1, 1]) st.box(s * (dw / 2 + (W - dw) / 4), 0, z - D / 2 + dw * 0.3, (W - dw) / 2, H, D + dw * 0.6, { tx: dw * 0.08, tz: 0 });
  st.box(0, dh, z - D / 2 + dw * 0.3, W * 1.02, H - dh, D + dw * 0.7, { skip: '' });
  st.box(0, H, z - D / 2 + dw * 0.3, W * 1.12, dh * 0.12, D + dw * 0.9, { skip: '', tx: -dh * 0.05 });
  fr.color(base, 1.1); band(fr, -W / 2, W / 2, dh * 1.15, dh * 0.4, z + dw * 0.66, 1);
  dk.color(0x050404); dk.quad([-dw / 2, 0, z + 0.05], [dw / 2, 0, z + 0.05], [dw / 2, dh, z + 0.05], [-dw / 2, dh, z + 0.05]);
}

function gothicCrown(st, G, base, hw, h, w, q, x, y, z, a, lit) {
  const r = Math.max(hw, w * 0.06), H = h * 0.9;
  st.color(base, 1.05);
  spire(st, 0, h - 2, 0, r, H, q);
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) spire(st, i * r * 1.25, h - r * 0.8, j * r * 1.25, r * 0.28, H * 0.5, q * 0.6);
  // pinnacles climbing the four edges
  for (let k = 1; k < 6; k++) { const t = k / 6.5, e = w / 2 + (hw - w / 2) * t; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) spire(st, i * e * 0.97, h * t - r * 0.3, j * e * 0.97, r * 0.16, H * (0.16 + t * 0.1), 0.4); }
  const gl = G(lit ? 1.6 : 'matte'); gl.color(lit || 0x080808);
  gl.at(x, y, z, a, () => { for (let f = 0; f < 8; f++) gl.at(0, h, 0, f * PI / 4 + PI / 8, () => lancet(gl, 0, H * 0.08, r * 0.93, r * 0.3, H * 0.3)); });
}
// Flat pointed opening in the xy plane.
export function lancet(g, x, y, z, w, h, n = 5) { g.prism(lancetPts(x, y, w, h, n), z - 0.01, z); }
export function lancetPts(x, y, w, h, n = 6) {
  const s = h - w * 0.87, P = [[x - w / 2, y], [x + w / 2, y]];
  for (let i = 0; i <= n; i++) { const a = i / n * PI / 3; P.push([x - w / 2 + Math.cos(a) * w, y + s + Math.sin(a) * w]); }
  for (let i = n - 1; i >= 0; i--) { const a = i / n * PI / 3; P.push([x + w / 2 - Math.cos(a) * w, y + s + Math.sin(a) * w]); }
  return P;
}
// An octagonal tower rising to a needle, ringed with gables.
export function spire(g, x, y, z, r, h, q = 1) {
  const n = 8, o = { x, y, z, flat: true, a0: PI / 8, a1: PI / 8 + PI * 2 };
  g.lathe([[r * 1.08, 0, 0.8], [r, h * 0.04], [r, h * 0.4], [r * 1.12, h * 0.42], [r * 1.12, h * 0.45], [r * 0.85, h * 0.46], [r * 0.5, h * 0.68], [r * 0.56, h * 0.69], [r * 0.42, h * 0.71], [0.01, h]], n, o);
  if (q > 0.5) for (let i = 0; i < 8; i += q > 0.8 ? 1 : 2) {
    const a = i / 8 * PI * 2 + PI / 8;
    g.lathe([[r * 0.13, 0], [r * 0.11, h * 0.47], [r * 0.15, h * 0.48], [0.01, h * 0.6]], 4, { x: x + Math.sin(a) * r, y, z: z + Math.cos(a) * r, flat: true });
  }
}

// A dehydratory: a thick, windowless granary of stone for those who wait out the chaos.
export function granary(G, x, y, z, s, ry, { c = 0xa89880, kind = 0, R = Math.random, q = 1, glow } = {}) {
  const st = G(M.ashlar), fr = G(M.frieze), dk = G('matte');
  const all = fn => st.at(x, y, z, ry, () => fr.at(x, y, z, ry, () => dk.at(x, y, z, ry, fn, s), s), s);
  all(() => {
    st.color(c, 0.9 + R() * 0.2); fr.color(c, 1.05); dk.color(0x0a0806);
    if (kind === 0) { // round silo with a corbelled dome
      const n = q > 0.6 ? 20 : 10;
      st.lathe([[6.4, -1, 0.7], [6, 1], [5.4, 9], [5.9, 9.3], [5.9, 10.2], [5.2, 10.4], [4.6, 12], [3.4, 13.6], [1.6, 14.6], [1.4, 15.6], [0.01, 16.4]], n);
      for (let i = 0; i < 8; i++) st.at(0, 0, 0, i / 8 * PI * 2 + 0.39, () => st.box(0, -1, 5.9, 1.3, 9, 1.8, { tz: 0.7, oz: -0.5, tx: 0.2 }));
      st.box(0, -1, 6.4, 4.4, 6, 2.4, { tx: 0.3 }); dk.quad([-1.2, 0, 7.62], [1.2, 0, 7.62], [1.2, 3.6, 7.62], [-1.2, 3.6, 7.62]);
      band(fr, -2, 2, 3.9, 0.9, 7.63, 0);
    } else if (kind === 1) { // long vaulted store
      st.box(0, -1, 0, 12, 8, 20, { tx: 0.8, tz: 0.8 });
      st.grid(q > 0.6 ? 10 : 6, 1, (u, v, o) => { const a = u * PI; o[0] = Math.cos(a) * 5.2; o[1] = 7 + Math.sin(a) * 4; o[2] = 9.2 - v * 18.4; o[4] = u * 3; o[5] = v * 4; });
      for (const e of [1, -1]) st.at(0, 0, 0, e > 0 ? 0 : PI, () => st.prism(Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * PI) * 5.2, 7 + Math.sin(i / 8 * PI) * 4]), 9, 9.2));
      for (let i = -2; i <= 2; i++) for (const e of [-1, 1]) st.box(e * 6, -1, i * 4.2, 1.6, 7.5, 1.4, { tx: 0.6, ox: -e * 0.5 });
      dk.quad([-1.6, 0, 10.05], [1.6, 0, 10.05], [1.3, 4.4, 9.56], [-1.3, 4.4, 9.56]);
      st.box(0, 4.6, 9.7, 5, 1, 1, { skip: '' }); band(fr, -2.5, 2.5, 4.7, 0.8, 10.21, 2);
    } else if (kind === 2) { // stepped tower
      let yy = -1; for (let i = 0; i < 4; i++) { const w = 12 - i * 2.6, hh = 6 - i * 0.6; st.box(0, yy, 0, w, hh, w, { tx: 0.7 }); st.box(0, yy + hh, 0, w - 0.8, 0.6, w - 0.8, { skip: '' }); if (q > 0.6 && i < 2) bandRing(fr, 0, yy + hh - 1.2, 0, w / 2 - 0.7 * (1 - 0.6 / hh) + 0.02, 1, i ? 3 : 0); yy += hh; }
      dk.quad([-1.3, 0, 5.95], [1.3, 0, 5.95], [1.3, 3.4, 5.55], [-1.3, 3.4, 5.55]);
    } else { // gothic needle
      st.box(0, -1, 0, 8, 12, 8, { tx: 0.4 });
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { st.box(i * 4, -1, j * 4, 1.8, 13, 1.8, { tx: 0.3 }); spire(st, i * 4, 12, j * 4, 0.8, 7, 0.3); }
      spire(st, 0, 11, 0, 3.6, 24, q);
      lancet(dk, 0, 0, 4.02, 2.6, 5);
      if (!glow) for (let f = 0; f < 4; f++) dk.at(0, 0, 0, f * PI / 2, () => lancet(dk, 0, 6.5, 3.85, 1.4, 3.6, 3));
    }
  });
  if (glow && kind === 3) { const gl = G(2.2); gl.color(glow); gl.at(x, y, z, ry, () => { for (let f = 0; f < 4; f++) gl.at(0, 0, 0, f * PI / 2, () => { lancet(gl, 0, 6.5, 3.9, 1.4, 3.6, 3); if (f) lancet(gl, 0, 0.5, 4.05, 2.2, 4.5, 3); }); }, s); }
}

// Fallen and stacked blocks.
export function rubble(G, x, y, z, r, n, s, c, seed = 1, ground) {
  const R = rng(seed), st = G(M.ashlar);
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, d = r * Math.sqrt(R()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = s * R.range(0.4, 1.2), py = ground ? ground(px, pz) : y;
    st.color(c, R.range(0.75, 1.1));
    st.at(px, py - k * 0.15, pz, R() * 6, () => st.box(0, 0, 0, k * 1.5, k * 0.8, k, { ch: k * 0.08, tx: k * R.range(0, 0.15) }), 1, R.range(-0.3, 0.3), R.range(-0.3, 0.3));
  }
}
export { Geo, geos, shade, occupy };

// A walled town seen from far above: quarters of flat-roofed houses and courtyards along avenues, with granaries among them.
export function town(G, y, r0, r1, { c = 0xa89880, seed = 9, q = 1, arc = [-PI, PI] } = {}) {
  const R = rng(seed), st = G(M.ashlar), dk = G('matte'), aw = G('matte');
  const tones = [0xa89880, 0x9a8468, 0xb0a490, 0x8c7a66, 0xa08a78], cloths = [0x6a2a20, 0x8a6a3a, 0x3a4a5a, 0xb0a088];
  const house = (x, z, w, d, h) => {
    st.color(R.pick(tones), R.range(0.8, 1.1)); st.box(x, -1, z, w, h + 1, d, { tx: 0.3, sh: [0.7, 0.7, 1, 1] });
    if (q > 0.6) { st.color(c, 1.1); st.box(x, h, z, w + 0.3, 0.5, d + 0.3); }
    const k = R();
    if (k < 0.3) st.box(x + w * 0.15, h, z, w * 0.5, h * 0.6, d * 0.6, { tx: 0.2 });
    else if (k < 0.45) st.lathe([[w * 0.35, h], [w * 0.3, h + w * 0.2], [0.01, h + w * 0.32]], 8, { x, z });
    else if (k < 0.6 && q > 0.6) aw.color(R.pick(cloths)).quad([x - w * 0.4, h + 2, z + d / 2 + 4], [x + w * 0.4, h + 2, z + d / 2 + 4], [x + w * 0.4, h + 3, z + d / 2], [x - w * 0.4, h + 3, z + d / 2]);
    dk.color(0x120e0a).quad([x - 0.8, 0, z + d / 2 + 0.05], [x + 0.8, 0, z + d / 2 + 0.05], [x + 0.8, 2.4, z + d / 2 - 0.1], [x - 0.8, 2.4, z + d / 2 - 0.1]);
  };
  const spokes = 10;
  for (let s = 0; s < spokes; s++) {
    const a = arc[0] + (s + 0.5) / spokes * (arc[1] - arc[0]), span = (arc[1] - arc[0]) / spokes;
    for (let r = r0, ring = 0; r < r1; r += 110, ring++) {
      if (R() < 0.05 + ring * 0.08) continue;
      const W = (r * span - 30) / 1.6, cx = Math.sin(a) * (r + 50), cz = Math.cos(a) * (r + 50);
      const both = f => st.at(cx, y, cz, a, () => dk.at(cx, y, cz, a, f, 1.6), 1.6);
      if (R() < 0.3) { granary(G, cx, y, cz, R.range(2, 3), a + PI, { kind: R.int(0, 2), R, q: 0.4, c }); continue; }
      both(() => {
        // courtyard wall
        st.color(c, 0.85); for (const e of [-1, 1]) { st.box(0, -1, e * 28, W, 4, 1.2); st.box(e * W / 2, -1, 0, 1.2, 4, 56); }
        const n = Math.max(2, Math.floor(W / (q > 0.6 ? 15 : 24)));
        for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
          if (R() < 0.2) continue;
          const cw = (W - 8) / n; house(-W / 2 + 4 + (i + 0.5) * cw, -18 + j * 17, cw * R.range(0.6, 0.85), R.range(8, 12), R.range(4, 9));
        }
      });
    }
  }
  // the outer wall with towers
  const n = 48;
  for (let i = 0; i < n; i++) {
    const a = arc[0] + (i + 0.5) / n * (arc[1] - arc[0]), L = (r1 + 20) * (arc[1] - arc[0]) / n;
    st.at(Math.sin(a) * (r1 + 20), y, Math.cos(a) * (r1 + 20), a, () => { st.color(c, 0.9); st.box(0, -2, 0, L + 1, 20, 9, { tz: 1.5 }); if (i % 4 === 0) { st.box(0, -2, 0, 20, 34, 20, { tx: 2 }); st.box(0, 32, 0, 18, 3, 18); } });
  }
}
