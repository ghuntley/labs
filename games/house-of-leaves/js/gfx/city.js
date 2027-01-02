// Street fronts built to fit each street, with facades drawn by the shader.
import { Mesh } from './mesh.js';
import { PROPS } from './props.js';
import { rng } from '../util.js';

const KINDS = {
  la: { walls: [['stucco', '#b8a890'], ['stucco', '#c0a898'], ['stucco', '#a8b0a8'], ['brick', '#a89890'], ['stucco', '#c8b8a0']], floors: [2, 4], shop: 0.8, style: 0, w: [10, 18] },
  nyc: { walls: [['brick', '#a08880'], ['brick', '#8a7068'], ['concrete', '#b0a898', 2.2], ['stucco', '#a09888'], ['brick', '#b0a090']], floors: [5, 11], shop: 0.7, style: 0, w: [10, 20] },
  town: { walls: [['brick', '#a89890'], ['siding', '#b0a898'], ['stucco', '#b8a890']], floors: [1, 3], shop: 0.8, style: 0, w: [10, 16] },
  euro: { walls: [['stucco', '#c8a878'], ['stucco', '#c09070'], ['plaster', '#d0b890', 1.3], ['stucco', '#b8a088'], ['ruin', '#c0b098', 1.6], ['stucco', '#c8b8a0']], floors: [3, 5], shop: 0.5, style: 2, w: [7, 13] },
};
export const hasCity = b => !!KINDS[b];

// One building. (x,z) is the middle of its front; yaw turns local +z toward the street.
function building(m, K, R, x, z, yaw, w, d, floors, o = {}) {
  const [mat, col, gain] = R.pick(K.walls), shop = !o.plain && R() < K.shop, euro = K.style === 2;
  const style = o.tower ? 4 : K.style + (shop ? 1 : 0), fh = o.tower ? 3.4 : euro ? 3.5 : 3.2, h = floors * fh + 0.9, seed = R.int(0, 255);
  const cw = o.tower ? 1.8 : euro ? 3.0 : 2.7;
  m.at(x, 0, z, yaw);
  const hw = w / 2;
  // centre the bays on each face
  const face = (ax, az, bx, bz, nx, nz, st) => {
    const len = Math.hypot(bx - ax, bz - az), bays = Math.max(1, Math.floor(len / cw)), u0 = -(len - bays * cw) / 2;
    m.facade(mat, col, st, seed + (nx + nz * 3 + 8), gain || 1);
    const a = m.v(ax, 0, az, nx, 0, nz, u0, 0), b = m.v(bx, 0, bz, nx, 0, nz, u0 + len, 0), c = m.v(bx, h, bz, nx, 0, nz, u0 + len, h), e = m.v(ax, h, az, nx, 0, nz, u0, h);
    m.quadI(a, b, c, e);
    m.rim4(a, len, h, 3, 4, false);
    return u0;
  };
  const side = o.tower ? 4 : K.style;
  const u0 = face(-hw, 0, hw, 0, 0, 1, style); face(hw, 0, hw, -d, 1, 0, side); face(-hw, -d, -hw, 0, -1, 0, side); face(hw, -d, -hw, -d, 0, -1, side);
  m.set('concrete', '#6a6a6a'); m.quad([-hw, h, 0], [w, 0, 0], [0, 0, -d]);
  if (!o.far) {
    const trim = euro ? '#d8ccb4' : R.pick(['#8a847a', '#5a5650', '#a8a296']);
    m.set(null, trim, { rough: 0.7 });
    m.box(-hw - 0.05, h - 0.1, -d, hw + 0.05, h + 0.35, 0.35, 0); m.box(-hw, h - 0.35, 0, hw, h - 0.1, 0.18, 16);
    m.set(null, '#4a4642', { rough: 0.8 }); m.box(-hw, 0, 0, hw, 0.45, 0.06, 20);
    if (shop) {
      m.set(null, trim, { rough: 0.7 }); m.box(-hw, 3.9, 0, hw, 4.05, 0.15, 16);
      const n = Math.floor(w / 4.5);
      for (let i = 0; i < n; i++) {
        if (R() < 0.45) continue;
        const c = -hw + (i + 0.5) * 4.5 - (w - Math.floor(w / cw) * cw) / 2; if (c - 1.8 < -hw || c + 1.8 > hw) continue;
        m.set('cloth', R.pick(['#7a2a24', '#2a4a3a', '#2a3a5a', '#8a6a30', '#3a3a3a']), { gain: 1.2 });
        m.face([c - 1.8, 2.75, 1.4], [c + 1.8, 2.75, 1.4], [c + 1.8, 3.35, 0.02], [c - 1.8, 3.35, 0.02], [0, 1, 0.4]);
        m.face([c - 1.8, 2.5, 1.4], [c + 1.8, 2.5, 1.4], [c + 1.8, 2.75, 1.4], [c - 1.8, 2.75, 1.4], [0, 0, 1]);
      }
    } else {
      m.set('wood', '#5a4030'); m.box(-0.6, 0, 0, 0.6, 2.4, 0.08, 20); m.set(null, trim); m.box(-0.8, 2.4, 0, 0.8, 2.6, 0.25, 16);
    }
    if (euro) {
      // tiled roof and iron balconies
      m.set('roof', '#c07a58', { gain: 1.3 });
      m.face([-hw - 0.3, h + 0.3, 0.5], [hw + 0.3, h + 0.3, 0.5], [hw + 0.3, h + 2.4, -d / 2], [-hw - 0.3, h + 2.4, -d / 2], [0, 1, 0.4]);
      m.face([-hw - 0.3, h + 0.3, -d - 0.5], [hw + 0.3, h + 0.3, -d - 0.5], [hw + 0.3, h + 2.4, -d / 2], [-hw - 0.3, h + 2.4, -d / 2], [0, 1, -0.4]);
      m.set(mat, col, { gain: gain || 1 }); for (const s of [-1, 1]) m.face3([s * hw, h, 0], [s * hw, h, -d], [s * hw, h + 2.3, -d / 2], [s, 0, 0]);
      if (R() < 0.6) {
        const y = 0.4 + fh * R.int(1, Math.max(1, floors - 1)) + 0.6, bw = Math.min(hw - 0.5, 3);
        m.set(null, trim); m.box(-bw, y - 0.15, 0, bw, y, 0.8, 16);
        m.set(null, '#1a1a1a', { metal: 0.6, rough: 0.5 }); m.box(-bw, y + 0.9, 0.74, bw, y + 0.95, 0.8, 0);
        for (let u = -bw; u <= bw; u += 0.15) m.box(u, y, 0.76, u + 0.02, y + 0.9, 0.78, 12);
      }
    } else {
      m.set('concrete', '#707070'); m.box(-hw * 0.5, h, -d * 0.7, -hw * 0.5 + 3, h + 2.2, -d * 0.7 + 3);
      if (K === KINDS.nyc && R() < 0.5) { // fire escape
        m.set(null, '#1c1c1e', { metal: 0.5, rough: 0.6 }); const c = R.range(-hw + 3, hw - 3);
        for (let f = 1; f < Math.min(floors, 7); f++) { const y = 0.4 + f * fh + 0.6; m.box(c - 2.2, y, 0, c + 2.2, y + 0.06, 1.1, 0); m.box(c - 2.2, y + 1, 1.06, c + 2.2, y + 1.05, 1.1, 0); for (let u = -2.2; u <= 2.2; u += 0.4) m.box(c + u, y, 1.07, c + u + 0.03, y + 1, 1.1, 12); m.tube([[c - 1.5, y, 0.6], [c + 1.5, y + fh, 0.6]], 0.05, 4); }
      }
      if (K === KINDS.nyc && R() < 0.3) { m.set('planks'); m.cyl(hw * 0.4, h + 2, -d / 2, 1.6, 1.6, 3, 12); m.set(null, '#333333'); m.cyl(hw * 0.4, h + 5, -d / 2, 1.7, 0, 1.2, 12); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(hw * 0.4 + a - 0.08, h, -d / 2 + b - 0.08, hw * 0.4 + a + 0.08, h + 2, -d / 2 + b + 0.08); }
    }
    if (o.detail) fittings(m, o.detail, rng(seed * 31 + 7 + Math.round(z)), { hw, h, d, fh, cw, floors, u0, euro, shop, trim });
  }
  m.pop();
}

// What stands proud of a front: sills and lintels, a downpipe, coolers, a hanging sign, clutter on the roof.
// Positions follow the bays the facade shader draws.
function fittings(m, detail, R, { hw, h, d, fh, cw, floors, u0, euro, shop, trim }) {
  const lo = euro ? [0.3, 0.18] : [0.24, 0.25], hi = euro ? [0.7, 0.85] : [0.76, 0.8], bays = Math.floor(hw * 2 / cw), full = detail > 0.6;
  const top = Math.min(floors, full ? 4 : 2);
  for (let f = shop ? 1 : 0; f < top; f++) for (let b = 0; b < bays; b++) {
    const x0 = b * cw + lo[0] * cw - u0 - hw, x1 = b * cw + hi[0] * cw - u0 - hw, y0 = 0.4 + (f + lo[1]) * fh, y1 = 0.4 + (f + hi[1]) * fh;
    if (!shop && f === 0 && x1 > -1 && x0 < 1) continue;
    m.set(null, trim, { rough: 0.75 });
    m.box(x0 - 0.12, y0 - 0.12, 0, x1 + 0.12, y0 - 0.02, 0.14, f ? 16 : 24);
    if ((full || euro) && f < 3) m.box(x0 - 0.16, y1 + 0.1, 0, x1 + 0.16, y1 + 0.26, euro ? 0.14 : 0.08, 24);
    if (!euro && f > 0 && R() < 0.12) { const c = (x0 + x1) / 2; m.set(null, '#9a9890', { rough: 0.5, metal: 0.3 }); m.box(c - 0.32, y0, 0, c + 0.32, y0 + 0.4, 0.45, 16); m.set(null, '#2a2a2a'); m.box(c - 0.26, y0 + 0.06, 0.45, c + 0.26, y0 + 0.34, 0.46, 16); }
    if (euro && full && f > 0 && R() < 0.25) { m.set(null, '#6a3a28'); m.box(x0, y0 - 0.02, 0.02, x1, y0 + 0.16, 0.24, 16); m.set(null, R.pick(['#3a5a2a', '#7a2a3a', '#4a6a2a']), { rough: 0.9 }); m.box(x0 + 0.04, y0 + 0.16, 0.05, x1 - 0.04, y0 + 0.3, 0.21, 20); }
  }
  if (euro || R() < 0.5) for (let f = 1; f < Math.min(floors, 5); f++) if (!(shop && f === 1)) { m.set(null, trim, { rough: 0.75 }); m.box(-hw, 0.4 + f * fh - 0.06, 0, hw, 0.4 + f * fh + 0.08, 0.07, 27); } // string courses
  // downpipe
  const px = (R() < 0.5 ? -1 : 1) * (hw - 0.18); m.set(null, '#4a4a48', { rough: 0.5, metal: 0.5 }); m.cyl(px, 0, 0.1, 0.05, 0.05, h - 0.3, 6, 0);
  for (let y = 1; y < Math.min(h, 7); y += 3) m.box(px - 0.07, y, 0, px + 0.07, y + 0.04, 0.16, 16);
  // a sign hung out over the pavement
  if (shop && R() < 0.55) {
    const x = (R() < 0.5 ? -1 : 1) * (hw - 1.2), y = 4.4;
    m.set(null, '#1c1c1c', { metal: 0.6, rough: 0.5 }); m.box(x - 0.02, y + 0.9, 0, x + 0.02, y + 0.94, 1.2, 16);
    for (const z of [0.4, 1.0]) m.box(x - 0.01, y + 0.75, z, x + 0.01, y + 0.9, z + 0.02, 12);
    m.set(null, R.pick(['#6a2420', '#24443a', '#24344e', '#7a5a24', '#2a2a2a']), { rough: 0.5 }); m.box(x - 0.05, y, 0.3, x + 0.05, y + 0.75, 1.15, 0);
    m.set(null, '#c8b890', { rough: 0.5 }); for (const s of [-1, 1]) m.box(x + s * 0.05 - 0.005, y + 0.3, 0.42, x + s * 0.05 + 0.005, y + 0.45, 1.03, 0);
  }
  // on the roof
  if (euro) { m.set('brick', '#8a7068'); const x = R.range(-hw + 1, hw - 1); m.box(x - 0.4, h + 1.5, -d / 2 - 0.4, x + 0.4, h + 3.4, -d / 2 + 0.4); m.set(null, trim); m.box(x - 0.48, h + 3.4, -d / 2 - 0.48, x + 0.48, h + 3.52, -d / 2 + 0.48, 0); }
  else {
    m.set(null, '#8a8c8c', { rough: 0.5, metal: 0.5 });
    for (let i = R.int(1, 3); i > 0; i--) { const x = R.range(-hw + 1.5, hw - 1.5), z = R.range(-d + 3, -3); m.box(x - 0.8, h, z - 0.6, x + 0.8, h + 1.1, z + 0.6); m.cyl(x, h + 1.1, z, 0.4, 0.4, 0.15, 10); }
    for (let i = 0; i < 3; i++) m.cyl(R.range(-hw + 1, hw - 1), h, R.range(-d + 2, -2), 0.1, 0.1, R.range(0.8, 1.8), 6);
    if (R() < 0.4) { const x = R.range(-hw + 1, hw - 1); m.set(null, '#333333', { metal: 0.6 }); m.cyl(x, h, -5, 0.04, 0.02, 5, 5); for (let k = 0; k < 3; k++) m.box(x - 0.6 + k * 0.15, h + 3.5 + k * 0.5, -5.01, x + 0.6 - k * 0.15, h + 3.53 + k * 0.5, -4.99, 0); }
    m.set(null, trim, { rough: 0.75 }); for (const s of [-1, 1]) m.box(s * hw - 0.12, h, -d, s * hw + 0.12, h + 0.5, 0); // parapets
    if (full && h < 16) for (let x = -hw + 0.3; x < hw - 0.2; x += 0.9) m.box(x - 0.1, h - 0.6, 0, x + 0.1, h - 0.35, 0.14, 16 | 8); // corbels
  }
}

export function buildCity(L, biome, q) {
  const K = KINDS[biome], S = L.street, R = rng(L.h * 17 + biome.length), near = [], far = new Mesh(4096);
  const chunks = new Map(), at = z => { const k = Math.floor(z / 40); if (!chunks.has(k)) chunks.set(k, q.surf ? new Mesh(4096).shaped(0.6, true) : new Mesh(4096)); return chunks.get(k); };
  const placed = L.props.filter(p => p.placed).map(p => ({ p, P: PROPS[p.name] })).filter(o => o.P && o.P.hi[1] * o.p.s > 5 && o.p.y < 5);
  const blocked = (x, z, r) => placed.some(({ p, P }) => Math.hypot(p.x - x, p.z - z) < r + Math.max(P.hi[0] - P.lo[0], P.hi[2] - P.lo[2]) * p.s / 2);
  const fl = () => R.int(K.floors[0], K.floors[1]), front = S.half + 0.6, zEnd0 = 2, zEnd1 = L.h - 2;
  for (const s of [-1, 1]) {
    const cuts = S.cross.filter(c => c.s === s).map(c => [c.z - 4.5, c.z + 4.5]).sort((a, b) => a[0] - b[0]);
    let z = zEnd0 - 14;
    for (const [c0, c1] of [...cuts, [zEnd1 + 14, 1e9]]) {
      const span = c0 - z, n = Math.max(1, Math.round(span / ((K.w[0] + K.w[1]) / 2)));
      for (let i = 0; i < n; i++) {
        const w = span / n, zc = z + (i + 0.5) * w, x = S.cx + s * front;
        if (span > 3 && !blocked(x + s * 6, zc, w / 2 - 2)) building(at(zc), K, R, x, zc, -s * Math.PI / 2, w, 16, fl(), { detail: q.detail });
      }
      if (c1 < 1e8) building(at(c0), K, R, S.cx + s * (S.half + 16.5), (c0 + c1) / 2, -s * Math.PI / 2, 30, 12, fl() + 1, { plain: true, detail: q.detail }); // end of the side street
      z = c1;
    }
  }
  // close both ends
  for (const [z, yaw] of [[zEnd0, 0], [zEnd1, Math.PI]]) {
    if (placed.some(({ p }) => Math.abs(p.x - S.cx) < 20 && (yaw ? p.z > L.h - 20 : p.z < 20))) continue;
    building(at(z), K, R, S.cx, z, yaw, front * 2 + 2, 14, fl() + 1, { detail: q.detail });
  }
  // the skyline behind
  const n = q.lite ? 16 : 30;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, tall = biome === 'nyc' || (biome === 'la' && R() < 0.4), z = R.range(-80, L.h + 80), x = S.cx + s * R.range(45, 110);
    if (placed.some(({ p }) => Math.abs(p.z - z) < 30 && Math.sign(p.x - S.cx) === s && Math.abs(p.x - S.cx) > 25)) continue;
    building(far, K, R, x, z, -s * Math.PI / 2, R.range(16, 28), 20, tall ? R.int(10, 22) : fl() + R.int(0, 3), { far: true, tower: tall, plain: true });
  }
  for (let i = 0; i < 8; i++) { const e = i % 2 ? 1 : -1, z = e > 0 ? L.h + R.range(50, 110) : -R.range(50, 110), x = S.cx + R.range(-50, 50); if (placed.some(({ p }) => (e > 0 ? p.z > L.h : p.z < 0))) continue; building(far, K, R, x, z, e > 0 ? Math.PI : 0, 24, 20, biome === 'nyc' ? R.int(10, 20) : fl() + 3, { far: true, tower: biome === 'nyc', plain: true }); }
  for (const m of chunks.values()) near.push({ m });
  near.push({ m: far, o: { noShadow: true } });
  return near;
}
