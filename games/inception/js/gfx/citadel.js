// Level three: the White Citadel. Also Limbo, the shore beneath everything.
import { Chunks, Mesh, MAT, mixc, scalec, mat, profile, kit, NEUTRAL, bakeLamps } from './kit.js';
import { foldPiece, plainGroup } from './city.js';
import { rng, clamp, smooth } from '../util.js';
import { citadelEnv, limboEnv } from './looks.js';
import { fbm, noise, field, range, lump, crag, fir, impostor, shard, iceFall } from './nature.js';
export { citadelEnv, limboEnv };

const SNOW = '#dfe6ee', CON = '#5a5c60', CON2 = '#4a4d52', STEEL = '#3a3e44';
const ICE = '#94a4b2', ICE2 = '#7a8c9e';
// ice pales toward its snowy crown
const iceCol = (y0, h) => (x, y, z) => mixc('#74889c', '#b8c4ce', clamp((y - y0) / h * 0.8 + (noise(x * 0.7 + z, y * 0.5) - 0.5) * 0.6, 0, 1));
const I4 = mat(0, 0, 0);

function boulder(m, K, r, x, y, z, s) {
  const k = 'rock', d = K.size(k), sc = s / Math.max(d[0], d[2]);
  if (!K.put(m, k, x, y + d[1] * sc * 0.2, z, { s: sc, ry: r() * 6.28, tint: [170, 175, 182] })) { m.set('#55595f', MAT.rock); lump(m, x, y, z, s / 2, s / 3, s / 2, x); }
}
function spruce(m, K, r, x, y, z, H, det, near) {
  if (near && det > 0) fir(m, K, r, x, y, z, H, det, [150, 158, 160]);
  else impostor(m, K, 'fir' + r.int(0, 2), x, y - 0.3, z, H / 12, scalec([160, 166, 170], r.range(0.85, 1.1)), r() < 0.5);
}
function crates(m, K, r, x, y, z, n = 3) {
  for (let i = 0; i < n; i++) K.put(m, i % 3 === 2 ? 'mcrate' : 'crate', x + (i % 2) * 1.4 + (r() - 0.5) * 0.2, y + (i > 1 ? 0.46 : 0), z + (r() - 0.5) * 0.3, { ry: (r() - 0.5) * 0.4 });
}
// rolling foothills
function foothills(m, x0, x1, z0, z1, y0, H, nx, nz, seed) {
  const h = (x, z) => { const t = (z - z0) / (z1 - z0); return y0 + H * Math.sin(t * Math.PI) * (0.3 + 1.2 * fbm(x / 160 + seed, z / 120, 4)) + 6 * fbm(x / 30, z / 30, 2); };
  m.set([128, 128, 128], MAT.terrain);
  field(m, range(x0, x1, nx), range(z0, z1, nz), h, (x, y, z) => { const v = clamp(0.72 + (fbm(x / 50, z / 50, 2) - 0.5) * 0.6, 0, 1) * 255; return [v, v, v]; });
  return h;
}

// Brutalist mass: cantilevered slabs that step outward as they rise, over
// battered undersides, with deep slit glazing and snow on every ledge.
function fortress(m, r, x, y, z, w, h, d, det, lit = 1) {
  const tiers = Math.max(2, Math.round(h / 7)), th = h / tiers;
  m.set(CON2, MAT.board); m.box(x + 3, y - 30, z - d + 2, x + w - 3, y + h - 1, z - 2, 'd', 0.5);
  for (let i = 0; i < tiers; i++) {
    const ty = y + i * th, o = i * 0.9 + r() * 1.0, sh = (r() - 0.5) * 2.5;
    const a = x - o + sh, b = x + w + o + sh, f = z + o * 0.8, k = z - d - o * 0.4;
    const slab = th * 0.5, top = ty + slab;
    m.set(scalec(CON, r.range(0.92, 1.06)), MAT.concrete);
    m.bevel(a, ty, k, b, top, f, 0.12, 'b');
    // battered underside
    const u = 2.6, v = 2.4, S = [0.45, 0.45, 0.8, 0.8];
    m.set(CON2, MAT.concrete);
    m.quad([a + u, ty - v, f - u], [b - u, ty - v, f - u], [b, ty, f], [a, ty, f], null, S);
    m.quad([a + u, ty - v, k], [a + u, ty - v, f - u], [a, ty, f], [a, ty, k], null, S);
    m.quad([b - u, ty - v, f - u], [b - u, ty - v, k], [b, ty, k], [b, ty, f], null, S);
    // parapet lip with snow lying on it
    m.set(scalec(CON, 1.08), MAT.concrete); m.box(a - 0.2, top - 0.5, f - 0.6, b + 0.2, top + 0.5, f + 0.25, 'b'); m.box(a - 0.2, top - 0.5, k, a + 0.6, top + 0.5, f, 'b'); m.box(b - 0.6, top - 0.5, k, b + 0.2, top + 0.5, f, 'b');
    m.set(SNOW, MAT.snow); m.box(a - 0.1, top + 0.5, f - 0.55, b + 0.1, top + 0.75, f + 0.15, 'db');
    if (det) { m.set('#2a2c30', MAT.matte); for (let q = a + 2; q < b - 3; q += 4.5) if (r() < 0.6) m.rect(q, ty + slab * 0.4, q + 2.6, ty + slab * 0.55, f + 0.03); }
    if (i === tiers - 1) { // roof plant and a drift
      m.set(CON2, MAT.board); m.box(a + w * 0.3, top, k + 4, a + w * 0.55, top + 3.5, f - 6, 'd');
      m.set(STEEL, MAT.iron); m.cyl(b - 6, top, f - 6, 0.2, 0.08, 9, 5); m.cyl(b - 9, top, f - 8, 0.15, 0.06, 6, 5);
      m.set(SNOW, MAT.snow); m.top(a + 0.5, k + 0.5, b - 0.5, f - 0.5, top + 0.2);
      break;
    }
    // recessed glazing band between piers
    const gy = top, gh = th - slab, ga = x + 1 - o * 0.5 + sh, gb = x + w - 1 + o * 0.5 + sh, gf = f - 2.8;
    m.set('#15181c', MAT.clear); m.box(ga, gy, k + 3, gb, gy + gh, gf, 'tdb');
    for (let q = ga; q < gb - 2.5; q += 3.2) {
      if (r() < 0.3 * lit) { m.set(r() < 0.6 ? '#ffd2a0' : '#cfe0ff', MAT.pane, 0.8 + r() * 1.0, r.int(0, 190)); m.paneF(q + 0.4, gy + 0.7, q + 2.9, gy + gh - 0.6, gf + 0.03); }
      if (det) { m.set(CON2, MAT.concrete); m.box(q - 0.3, gy, gf, q + 0.3, gy + gh, gf + 1.0, 'btd'); }
    }
    if (det) for (let q = k + 5; q < gf - 3; q += 4) if (r() < 0.3 * lit) { m.set('#ffd2a0', MAT.pane, 1.0, r.int(0, 190)); m.pane([ga - 0.03, gy + 0.7, q], [ga - 0.03, gy + 0.7, q + 2.6], [ga - 0.03, gy + gh - 0.6, q + 2.6], [ga - 0.03, gy + gh - 0.6, q], [-1, 0, 0]); }
  }
}
function watchtower(m, x, y, z, h, out) {
  m.set(CON2, MAT.board); m.prism([[x - 5.5, y - 30], [x + 5.5, y - 30], [x + 3.6, y + h], [x - 3.6, y + h]], z - 8, z);
  m.set(scalec(CON2, 0.85), MAT.board); m.prism([[x - 1.2, y - 30], [x + 1.2, y - 30], [x + 0.9, y + h], [x - 0.9, y + h]], z, z + 0.8, 'f');
  // flared head
  m.set(CON, MAT.concrete);
  const S = [0.5, 0.5, 0.85, 0.85], yb = y + h - 4, yt = y + h;
  m.quad([x - 3.6, yb, z], [x + 3.6, yb, z], [x + 6, yt, z + 2], [x - 6, yt, z + 2], null, S);
  m.quad([x - 3.6, yb, z - 8], [x - 3.6, yb, z], [x - 6, yt, z + 2], [x - 6, yt, z - 10], null, S);
  m.quad([x + 3.6, yb, z], [x + 3.6, yb, z - 8], [x + 6, yt, z - 10], [x + 6, yt, z + 2], null, S);
  m.bevel(x - 6, yt, z - 10, x + 6, yt + 2, z + 2, 0.15); m.bevel(x - 6.6, yt + 4.6, z - 10.6, x + 6.6, yt + 6.4, z + 2.6, 0.15);
  m.set(SNOW, MAT.snow); m.box(x - 6.3, yt + 6.4, z - 10.3, x + 6.3, yt + 6.8, z + 2.3, 'd');
  m.set('#15181c', MAT.clear); m.box(x - 5.2, yt + 2, z - 9.2, x + 5.2, yt + 4.6, z + 1.2, 'td');
  for (let i = 0; i < 4; i++) { m.set('#ffd2a0', MAT.pane, i === 2 ? 0 : 1.2, i * 17); m.paneF(x - 4.8 + i * 2.5, yt + 2.3, x - 2.7 + i * 2.5, yt + 4.3, z + 1.23); }
  m.set(CON2, MAT.concrete); for (let i = -5; i <= 5; i += 2.5) m.box(x + i - 0.25, yt + 2, z + 1.2, x + i + 0.25, yt + 4.6, z + 1.8);
  m.set('#15171a', MAT.matte); for (let q = y + 4; q < y + h - 6; q += 7) { m.rect(x - 2.6, q, x - 2.0, q + 2.4, z + 0.03); m.rect(x + 2.0, q + 3, x + 2.6, q + 5.4, z + 0.03); }
  m.set(STEEL, MAT.iron); m.cyl(x, yt + 6.4, z - 4, 0.3, 0.08, 12, 6);
  out.beacons.push([x, yt + 18.4, z - 4]);
}

export function buildCitadel(L, det, seed) {
  const r = rng(seed + 303), C = new Chunks(40), K = kit('snow');
  const out = { chunks: C, lights: [], glows: [], dyn: [], env: citadelEnv(), backdrop: [], beacons: [], blobs: [], cones: [], mist: [], shafts: [], washes: [] };
  const ground = profile(L);
  const hallZones = L.zones.filter(z => ['hall', 'lab', 'core'].includes(z.k));
  const hx0 = Math.min(...hallZones.map(z => z.x0)), hx1 = Math.max(...hallZones.map(z => z.x1)), hy = hallZones[0].y0;
  const core = hallZones.find(z => z.k === 'core');
  const ZB = -7, ZF = 3.2;
  out.env.indoors = [hx0 - 0.5, hx1 + 2.5, hy + 15.5, ZF + 0.1]; out.env.insideY = hy;
  const floors = L.boxes.filter(b => b.grp === undefined && b.one === undefined && b.y0 < -20 && b.m !== 'edge');
  const joined = (b, s) => floors.some(q => q !== b && Math.abs((s > 0 ? q.x0 : q.x1) - (s > 0 ? b.x1 : b.x0)) < 0.1 && Math.abs(q.y1 - b.y1) < 0.1);
  const st = det > 1 ? 1 : det ? 2 : 4;
  const lamps = [];

  // height of the snowfield behind and in front of the path
  const drift = (x, z, cliff) => {
    const back = Math.max(0, -z - 3), front = Math.max(0, z - 2.5);
    let h = (fbm(x * 0.08, z * 0.12, 3) - 0.5) * 1.2 * smooth(Math.max(back, front) / 3);
    h += (noise(x * 0.5, z * 0.5) - 0.5) * 0.08 * smooth(Math.abs(z) / 1.5);
    if (cliff) h -= smooth((back - 3) / 14) * 12 + Math.max(0, back - 17);
    else h += back * 0.06 + smooth((back - 14) / 25) * (1 + 9 * fbm(x * 0.025, 4.4, 2)) - Math.max(0, back - 40) * 1.5;
    h -= smooth(front / 10) * 1.6 + Math.max(0, front - 10) * 0.5;
    return h;
  };
  const zs = []; for (let z = 24; z > -60; z -= (z < 6 && z > -10 ? st : st * 3)) zs.push(z);

  for (const b of L.boxes) {
    if (b.grp !== undefined) continue;
    const m = C.at((b.x0 + b.x1) / 2), cx = (b.x0 + b.x1) / 2;
    if (b.m === 'snow') {
      const cliff = b.x0 >= hx1 - 0.1, L0 = joined(b, -1), R0 = joined(b, 1);
      for (let x = b.x0; x < b.x1; x += 20) {
        const e = Math.min(b.x1, x + 20), mm = C.at(x + 1);
        mm.set(SNOW, MAT.snow);
        const H = (px, z) => {
          const edge = Math.min(L0 ? 99 : px - b.x0, R0 ? 99 : b.x1 - px);
          return b.y1 + drift(px, z, cliff) * (0.3 + 0.7 * smooth(edge / 4)) - (edge < 0.01 && Math.abs(z) < 30 ? 0.25 : 0);
        };
        field(mm, range(x, e, Math.ceil((e - x) / st)), cliff ? zs.filter(z => z > -30) : zs, H);
      }
      // crevasse walls
      for (const s of [-1, 1]) {
        if (s < 0 ? L0 : R0) continue;
        const ex = s < 0 ? b.x0 : b.x1, depth = 40, z0 = cliff ? -28 : -40, H0 = (px, z) => b.y1 + drift(px, z, cliff) * 0.3;
        m.set(cliff ? '#5a5e64' : ICE2, cliff ? MAT.rock2 : MAT.ice);
        if (s > 0) crag(m, [ex - 0.3, b.y1 - depth, 22], [0, 0, z0 - 22], depth - 0.2, [1, 0, 0], 0.8, st * 1.5, ex);
        else crag(m, [ex + 0.3, b.y1 - depth, z0], [0, 0, 22 - z0], depth - 0.2, [-1, 0, 0], 0.8, st * 1.5, ex);
        m.set(SNOW, MAT.snow); for (let z = -14; z < 12; z += 1.4) lump(m, ex - s * 0.3, H0(ex, z) - 0.3, z, 0.55, 0.32, 1.3, z + ex, 8, 5, 0.2, false);
      }
    } else if (b.m === 'concrete') {
      const isFloor = b.y0 < -20, inn = b.x0 >= hx0 - 0.1 && b.x1 <= hx1 + 2.1;
      if (inn) {
        const y0 = Math.max(b.y0, b.y1 - (isFloor ? 30 : 40)), y1 = isFloor ? b.y1 : Math.min(b.y1, b.y0 + 14);
        const inCore = core && b.x0 >= core.x0 - 0.1;
        if (isFloor) {
          m.set(inCore ? NEUTRAL : '#6c6e70', inCore ? MAT.vault : MAT.cfloor); m.patch([b.x0, y1, ZF], [b.x1 - b.x0, 0, 0], [0, 0, ZB - ZF], st);
          m.set(CON2, MAT.concrete); m.box(b.x0, y0, ZB, b.x1, y1, ZF, 'ftbd');
        } else {
          m.set(inCore ? NEUTRAL : '#74767a', inCore ? MAT.vault : MAT.board); m.box(b.x0, y0, ZB, b.x1, y1, ZF, 'fb');
        }
        m.set('#16181b', MAT.poche); m.rect(b.x0, y0, b.x1, y1, ZF);
        m.set('#5a5e64', MAT.metal); if (isFloor) m.rect(b.x0, y1 - 0.08, b.x1, y1, ZF + 0.01); else if (b.y1 - b.y0 > 20) m.rect(b.x0, y0, b.x1, y0 + 0.08, ZF + 0.01);
      } else if (isFloor) { // rampart
        m.set(CON, MAT.board); m.box(b.x0, -30, -12, b.x1, b.y1 - 0.6, 3.4, 'bdt', 0.5);
        m.set(scalec(CON, 1.05), MAT.concrete); m.bevel(b.x0 - 0.6, b.y1 - 0.8, -12, b.x1, b.y1, 4.0, 0.1);
        m.set('#8a8c8e', MAT.cfloor); m.top(b.x0, -3, b.x1, 2.5, b.y1 + 0.01);
        m.set(CON2, MAT.concrete);
        for (let x = b.x0 + 1; x < b.x1 - 2; x += 6.5) { m.prism([[x, -12], [x + 1.4, -12], [x + 1.4, b.y1 - 0.8], [x, b.y1 - 0.8]], 3.4, 4.4); }
        for (let x = b.x0 + 3; x < b.x1 - 3; x += 6.5) { m.set('#15171a', MAT.matte); m.rect(x, b.y1 - 3.2, x + 4, b.y1 - 2.5, 3.42); if (r() < 0.6) { m.set('#ffd8a8', MAT.glow, 1.0); m.rect(x + 0.2, b.y1 - 3.05, x + 3.8, b.y1 - 2.65, 3.44); } }
        // parapet
        m.set(CON, MAT.concrete); m.bevel(b.x0, b.y1, -12, b.x1, b.y1 + 1.1, -11.2, 0.08, 'd');
        for (let x = b.x0 + 4; x < b.x1 - 3; x += 9) {
          K.put(m, 'barrier', x, b.y1, -4.5, { ry: (r() - 0.5) * 0.3, tint: [150, 150, 155] }); K.put(m, 'barrier', x + 1.7, b.y1, -4.6, { tint: [150, 150, 155] });
          crates(m, K, r, x + 4, b.y1, -7, 3);
        }
        // floodlight mast
        const fx = b.x0 + 12; m.set(STEEL, MAT.iron); m.cyl(fx, b.y1, -9, 0.15, 0.1, 8, 8); m.box(fx - 1, b.y1 + 8, -9.2, fx + 1, b.y1 + 8.6, -8.8);
        m.set('#e8f0ff', MAT.glow, 4); for (const q of [-0.6, 0, 0.6]) m.rect(fx + q - 0.22, b.y1 + 8.1, fx + q + 0.22, b.y1 + 8.5, -8.78);
        out.lights.push([fx, b.y1 + 7, -6, 16, 1.6, 1.7, 1.9]); out.glows.push([fx, b.y1 + 8.3, -8.5, 3, 0.8, 0.9, 1, 0.5]);
      } else { // bunker shell
        m.set(CON2, MAT.board); m.bevel(b.x0, b.y0, -8, b.x1, b.y1, 3.0, 0.1);
        m.set(SNOW, MAT.snow); if (b.x1 - b.x0 > 3) for (let x = b.x0 + 1; x < b.x1 - 1; x += 2.5) lump(m, x, b.y1 - 0.05, -5 - r() * 2, 1.8, 0.5, 1.5, x, 8, 5, 0.3);
      }
    } else if (b.m === 'rock') {
      if (b.y1 - b.y0 < 3) {
        const w = (b.x1 - b.x0) / 2, hh = b.y1 - b.y0;
        m.set('#55595f', MAT.rock);
        shard(m, cx, b.y0 + hh * 0.45, -0.2, w * 1.05, hh * 0.6, 1.3, cx, { n: det ? 7 : 4, depth: 0.3, jit: 0.1, round: 0.35, smooth: 0.4, skip: ['0,-1,0'] });
        shard(m, cx + w * 0.8, b.y0 + 0.2, 0.6, 0.6, 0.5, 0.6, cx + 1, { n: 4, jit: 0.12, smooth: 0.4, skip: ['0,-1,0'] });
        m.set(SNOW, MAT.snow); lump(m, cx, b.y1 - 0.12, -0.2, w * 0.8, 0.2, 0.95, cx + 3, 10, 5, 0.25);
        out.blobs.push([cx, b.y0 + 0.03, 0, 2.2, 1.8, 0.4]);
      } else {
        // a rock arch: its crown spans the path and its far pier roots it in the slope
        m.set('#5a5d62', MAT.rock2);
        const N = det > 1 ? 14 : 6, O = { n: N, depth: 0.3, jit: 0.16, strata: 4, round: 0.55, smooth: 0.7 };
        shard(m, cx, b.y0 + 4, -5, 5.5, 4.5, 9.5, 3, O);
        shard(m, cx + 1, b.y0 + 9, -9, 7.5, 7, 8, 5, { ...O, taper: 0.5 });
        shard(m, cx, b.y0 - 5, -13.5, 8.5, 13, 5.5, 7, { ...O, taper: 0.15 });
        shard(m, cx - 8.5, b.y0 - 10, -15, 6.5, 8, 5, 9, { ...O, taper: 0.45 }); shard(m, cx + 8.5, b.y0 - 11, -15, 6.5, 7, 5, 11, { ...O, taper: 0.45 });
        shard(m, cx - 14, b.y0 - 13.5, -17, 5, 4, 4, 13, { ...O, n: 6, taper: 0.5 }); shard(m, cx + 14, b.y0 - 14, -17, 5, 3.5, 4, 15, { ...O, n: 6, taper: 0.5 });
        for (let i = 0; i < 6; i++) shard(m, cx + (r() - 0.5) * 12, b.y0 - 13 + i * 2.6, -9 - r(), r.range(2, 3.2), r.range(1.5, 2.6), 1.8, i * 5.1 + 2, { n: det > 1 ? 7 : 4, jit: 0.15, strata: 1.5, smooth: 0.7, round: 0.5, skip: ['0,0,-1'] });
        for (let i = 0; i < 8; i++) boulder(m, K, r, cx + (i % 2 ? 1 : -1) * r.range(4, 13), b.y0 - 14, -9 + r() * 2.5, r.range(1.5, 3.5));
        m.set('#a8c0d4', MAT.ice); if (det) for (let i = 0; i < 14; i++) { m.at(cx - 4 + r() * 8, b.y0 + 0.6 + r(), -6 + r() * 9, 0, 1, Math.PI); m.cyl(0, 0, 0, 0.12 + r() * 0.1, 0, 0.6 + r() * 1.6, 5, false); m.pop(); }
      }
    } else if (b.m === 'catwalk') {
      const inCore = core && b.x0 >= core.x0;
      m.set(inCore ? '#1a1c20' : '#4a4e54', inCore ? MAT.dark : MAT.plate); m.box(b.x0, b.y1 - 0.1, -2.6, b.x1, b.y1, 1.3);
      m.set(STEEL, MAT.iron); m.box(b.x0, b.y0, 1.2, b.x1, b.y1 - 0.1, 1.3); m.box(b.x0, b.y0, -2.6, b.x1, b.y1 - 0.1, -2.5);
      m.set(inCore ? '#e8f0ff' : '#a8842a', inCore ? MAT.glow : MAT.matte, inCore ? 1.5 : 0); m.box(b.x0, b.y1 - 0.12, 1.3, b.x1, b.y1 - 0.07, 1.32);
      m.set(STEEL, MAT.iron); m.box(b.x0, b.y1 + 1, -2.6, b.x1, b.y1 + 1.05, -2.55); m.box(b.x0, b.y1 + 0.5, -2.59, b.x1, b.y1 + 0.53, -2.56);
      for (let x = b.x0; x <= b.x1 + 0.01; x += (b.x1 - b.x0) / 4) m.box(x - 0.03, b.y1, -2.6, x + 0.03, b.y1 + 1, -2.54);
      const g = ground(b.x0 + 0.5) ?? b.y0 - 3;
      for (const x of [b.x0 + 0.3, b.x1 - 0.3]) { m.box(x - 0.08, g, -2.5, x + 0.08, b.y0, -2.34); m.beam([x, b.y0 - 1.2, -2.4], [x, b.y0, 1.0], 0.08); }
    } else if (b.m === 'edge') {
      m.set('#5a5e64', MAT.rock2);
      shard(m, b.x1 - 9, 6, -8, 9, 20, 14, 21, { n: 10, jit: 0.12, strata: 7, taper: 0.3, smooth: 0.35 }); shard(m, b.x1 - 5, 2, -3, 5, 6, 6, 22, { n: 7, jit: 0.12, strata: 3, smooth: 0.35 });
      for (let i = 0; i < 6; i++) boulder(m, K, r, b.x1 - r() * 3, 0, -10 + i * 3, r.range(2, 4));
      m.set(SNOW, MAT.snow); m.top(b.x1 - 60, -60, b.x1, 24, -0.2);
    }
  }

  // ---- outdoor dressing
  const bunker = L.zones.find(q => q.k === 'bunker');
  const arches = L.boxes.filter(b => b.m === 'rock' && b.y1 - b.y0 > 3);
  for (const z of L.zones) {
    if (z.k === 'slope' || z.k === 'cliff') {
      const cliff = z.k === 'cliff';
      const free = x => !(bunker && x > bunker.x0 - 6 && x < bunker.x1 + 3) && !arches.some(a => x > a.x0 - 12 && x < a.x1 + 12);
      // groves with clearings between, so the range shows through
      for (let x = z.x0 + 2; x < z.x1 - 2; x += r.range(2.5, 6) * (det ? 1 : 2)) {
        if (!free(x)) continue;
        const grove = fbm(x * 0.045, 7.7, 2), m = C.at(x);
        if (cliff) { if (r() < 0.4) { const zz = r.range(-9, -5); boulder(m, K, r, x, z.y0 + drift(x, zz, true), zz, r.range(1.5, 3.5)); } continue; }
        const zz = r.range(-16, -7);
        if (grove > 0.47) spruce(m, K, r, x, z.y0 + drift(x, zz) - 0.2, zz, r.range(7, 14), det, zz > -12);
        else if (r() < 0.3) boulder(m, K, r, x, z.y0 + drift(x, zz), zz, r.range(1.5, 4));
        if (!cliff && det) for (let k = 0; k < 2; k++) { const z2 = r.range(-50, -17), x2 = x + r() * 4; if (fbm(x2 * 0.03, z2 * 0.05, 2) > 0.42) spruce(C.at(x2, 1), K, r, x2, z.y0 + drift(x2, z2) - 0.5, z2, r.range(9, 16), det, false); }
      }
      // trail markers
      for (let x = z.x0 + 8; x < z.x1 - 2; x += 16) {
        if (!free(x)) continue;
        const m = C.at(x); m.set('#b8402a', MAT.matte); m.cyl(x, z.y0 - 0.2, -3.5, 0.04, 0.035, 2.8, 6); m.set('#1a1a1a', MAT.matte); m.cyl(x, z.y0 + 1.6, -3.5, 0.042, 0.04, 0.3, 6, false);
        m.set('#ffb060', MAT.glow, 3); m.cyl(x, z.y0 + 2.6, -3.5, 0.07, 0.07, 0.16, 8);
        out.glows.push([x, z.y0 + 2.7, -3.4, 1.0, 1, 0.55, 0.2, 0.4]);
      }
      for (let x = z.x0; x < z.x1; x += 25) { out.mist.push([x + 12, z.y0 + 0.8, -6, 18, 1.6, 0.22, [0.75, 0.8, 0.88]]); out.mist.push([x + 12, z.y0 + 6, -45, 30, 8, 0.25]); }
      if (!cliff && z.x1 - z.x0 > 25 && r() < 0.7) { const x = z.x0 + (z.x1 - z.x0) * 0.7; if (free(x)) { crates(C.at(x), K, r, x, z.y0 + drift(x, -5), -5, 3); K.put(C.at(x), 'barrel', x - 1.3, z.y0 + drift(x, -5.2) - 0.1, -5.2); } }
    }
    if (z.k === 'chasm') {
      const m = C.at(z.x0), cliff = z.x0 > hx1;
      if (!cliff) { // the crevasse closes behind
        m.set(ICE2, MAT.ice); crag(m, [z.x0 - 2, z.y1 - 40, -30], [z.x1 - z.x0 + 4, 0, 0], 41, [0, 0, 1], 2, st * 1.5, 3);
        out.glows.push([(z.x0 + z.x1) / 2, z.y1 - 10, -6, 10, 0.2, 0.45, 0.8, 0.3]);
        m.set(SNOW, MAT.snow); field(m, range(z.x0 - 1, z.x1 + 1, 8), range(-30, -60, 6), (x, zz) => z.y1 + 1.1 + Math.max(0, drift(x, zz)) * smooth((-30 - zz) / 15));
      }
      out.mist.push([(z.x0 + z.x1) / 2, z.y1 - 8, -4, (z.x1 - z.x0), 5, 0.4, [0.5, 0.6, 0.72]]);
    }
    if (z.k === 'bunker') {
      const m = C.at(z.x0); m.ao = 0.5; m.set('#5e6166', MAT.board); m.grid(z.x0 - 1, z.y0, z.x1, z.y1, -5, 2); m.ao = 1;
      K.put(m, 'shelf', z.x0 + 2, z.y0, -4.6); K.put(m, 'shelf', z.x0 + 3.3, z.y0, -4.6); crates(m, K, r, z.x0 + 5.5, z.y0, -4.3, 3); K.put(m, 'jerry', z.x0 + 8.5, z.y0, -4); K.put(m, 'barrel', z.x0 + 9.3, z.y0, -4.3);
      K.put(m, 'lamp', (z.x0 + z.x1) / 2, z.y1 + 0.6, -2, { glow: 4 });
      out.lights.push([(z.x0 + z.x1) / 2, z.y1 - 0.8, -0.5, 9, 1.8, 1.5, 1.1]);
      K.card(m, 'sign2', z.x0 + 1, z.y1 + 0.3, z.x0 + 4.8, z.y1 + 1.1, 3.02);
    }
  }

  // ---- interiors
  for (const z of hallZones) {
    const m = C.at((z.x0 + z.x1) / 2), h = z.y1 - z.y0, w = z.x1 - z.x0, box = [z.x0, z.y0, z.x1 + 2, z.y1];
    const lamp = (x, y, zz, R, p) => lamps.push([x, y, zz, R, p, box]);
    if (z.k === 'core') { buildCore(m, K, r, z, out, det, lamp, ZB, ZF); continue; }
    const lab = z.k === 'lab';
    m.aoFn = (x, y) => 0.45 + 0.55 * Math.min(1, Math.min(y - z.y0, z.y1 - y) / 3);
    m.set(lab ? '#8a8e92' : '#74767a', lab ? MAT.slab : MAT.board); m.grid(z.x0, z.y0, z.x1, z.y1, ZB, st); m.aoFn = null;
    const nb = Math.max(1, Math.round(w / 6)), bw = w / nb;
    for (let i = 0; i <= nb; i++) {
      const x = Math.min(z.x1 - 0.45, Math.max(z.x0 + 0.45, z.x0 + i * bw));
      m.set('#66696e', MAT.concrete); m.bevel(x - 0.45, z.y0, ZB, x + 0.45, z.y1, ZB + 0.9, 0.06, 'btd'); m.bevel(x - 0.45, z.y1 - 1.0, ZB, x + 0.45, z.y1, ZF, 0.06, 'tb');
      m.prism([[x - 0.45, z.y1 - 2.2], [x + 0.45, z.y1 - 2.2], [x + 0.45, z.y1 - 1], [x - 0.45, z.y1 - 1]], ZB + 0.9, ZB + 1.8);
    }
    // services along the ceiling
    m.set('#5a5e64', MAT.metal); for (const [y, rr, zz] of [[z.y1 - 1.4, 0.2, ZB + 2.2], [z.y1 - 1.9, 0.1, ZB + 2.1], [z.y1 - 1.3, 0.12, ZB + 2.8]]) m.tube([[z.x0, y, zz], [z.x1, y, zz]], rr, rr, 8);
    m.set('#7a7e84', MAT.corrugated); m.box(z.x0, z.y1 - 2.0, -3.6, z.x1, z.y1 - 1.2, -2.6);
    for (let i = 0; i < nb; i++) {
      const x = z.x0 + (i + 0.5) * bw, y = z.y0, kind = (i + (z.x0 | 0)) % 4;
      if (!lab) {
        if (kind === 1 || kind === 3) { // deep slit window onto the snow
          m.set([200, 206, 216], MAT.vista); m.rect(x - 2, y + 3.2, x + 2, y + 6.4, ZB + 0.02);
          m.set('#22262b', MAT.iron); for (let k = -2; k <= 2; k++) m.box(x + k - 0.05, y + 3.2, ZB, x + k + 0.05, y + 6.4, ZB + 0.15);
          m.box(x - 2, y + 5.3, ZB, x + 2, y + 5.38, ZB + 0.15);
          m.set('#66696e', MAT.concrete); m.bevel(x - 2.3, y + 2.9, ZB, x + 2.3, y + 3.2, ZB + 0.6, 0.04); m.bevel(x - 2.3, y + 6.4, ZB, x + 2.3, y + 6.7, ZB + 0.6, 0.04);
          out.shafts.push([x, y + 4.8, ZB, 4, 3.2]); lamp(x, y + 4.5, ZB + 2, 8, 1.6);
          if (kind === 1) { K.put(m, 'desk', x, y, ZB + 1.2); K.put(m, 'radio', x - 0.4, y + 0.79, ZB + 1.1, { s: 1.6 }); }
          else crates(m, K, r, x - 0.8, y, ZB + 1.0, 3);
        } else if (kind === 0) { // lockers
          for (let k = 0; k < 6; k++) { const lx = x - 2.1 + k * 0.7; m.set('#4e565c', MAT.metal); m.bevel(lx, y, ZB, lx + 0.66, y + 2.1, ZB + 0.55, 0.02, 'bd'); m.set('#15181a', MAT.matte); for (let v = 0; v < 4; v++) m.rect(lx + 0.15, y + 1.6 + v * 0.08, lx + 0.5, y + 1.63 + v * 0.08, ZB + 0.56); m.set('#999', MAT.chrome); m.box(lx + 0.52, y + 1.0, ZB + 0.55, lx + 0.56, y + 1.15, ZB + 0.58); }
          K.card(m, 'sign' + (i % 3), x - 1.9, y + 3.0, x + 1.9, y + 3.8, ZB + 0.03);
          m.set('#7a2e26', MAT.matte); m.rect(x - bw / 2, y + 2.5, x + bw / 2, y + 2.7, ZB + 0.02);
        } else { // blast door
          m.set('#2e3238', MAT.iron); m.bevel(x - 1.7, y, ZB, x + 1.7, y + 3.7, ZB + 0.35, 0.05, 'bd');
          m.set('#5a6068', MAT.plate); m.bevel(x - 1.35, y, ZB + 0.3, x - 0.03, y + 3.35, ZB + 0.45, 0.03, 'bd'); m.bevel(x + 0.03, y, ZB + 0.3, x + 1.35, y + 3.35, ZB + 0.45, 0.03, 'bd');
          m.set('#a8842a', MAT.matte); for (let k = 0; k < 6; k++) m.rect(x - 1.3 + k * 0.45, y + 0.3, x - 1.1 + k * 0.45, y + 0.6, ZB + 0.46);
          m.set('#ff4020', MAT.glow, 3); m.box(x - 0.25, y + 3.9, ZB, x + 0.25, y + 4.1, ZB + 0.2); out.glows.push([x, y + 4, ZB + 0.4, 1.2, 1.2, 0.2, 0.1, 0.5]);
          K.put(m, 'cart', x + 0.4, y, ZB + 1.8, { ry: 0.2 });
        }
      } else {
        // clinical bay: white cabinetry, monitors, a gurney
        m.set('#b8bcc0', MAT.lacquer); m.bevel(x - 2.3, y, ZB, x + 2.3, y + 0.95, ZB + 0.8, 0.02, 'bd'); m.bevel(x - 2.3, y + 2.6, ZB, x + 2.3, y + 3.6, ZB + 0.5, 0.02, 'b');
        m.set('#8a8e94', MAT.chrome); m.box(x - 2.35, y + 0.95, ZB, x + 2.35, y + 1.0, ZB + 0.85);
        m.set('#55595e', MAT.matte); for (let k = -2; k <= 2; k++) m.rect(x + k * 0.9 - 0.01, y + 0.1, x + k * 0.9 + 0.01, y + 0.9, ZB + 0.81);
        m.set('#dfeaff', MAT.glow, 1.5); m.box(x - 2.2, y + 2.56, ZB + 0.3, x + 2.2, y + 2.6, ZB + 0.4);
        for (const q of [-1.1, 0.6]) { m.set('#15171a', MAT.matte); m.bevel(x + q - 0.5, y + 1.3, ZB + 0.1, x + q + 0.5, y + 2.0, ZB + 0.18, 0.02); m.set('#7fb8d8', MAT.glow, 0.7); m.rect(x + q - 0.45, y + 1.35, x + q + 0.45, y + 1.95, ZB + 0.19); m.set('#d8f4ff', MAT.glow, 1.2); for (let v = 0; v < 4; v++) m.rect(x + q - 0.38, y + 1.45 + v * 0.12, x + q - 0.38 + r.range(0.2, 0.7), y + 1.48 + v * 0.12, ZB + 0.2); }
        lamp(x, y + 2.2, ZB + 1.2, 6, 1.4);
        if (i % 2) gurney(m, x, y, ZB + 2.6); else K.put(m, 'shelf', x + 1.5, y, ZB + 1.6, { tint: [220, 225, 230] });
        if (i === 1) K.card(m, 'sign3', x - 1.9, y + 4.6, x + 1.9, y + 5.4, ZB + 0.03);
        m.set([200, 206, 216], MAT.vista); m.rect(x - 2, y + 6.2, x + 2, y + 7.2, ZB + 0.02); m.set('#22262b', MAT.iron); for (let k = -2; k <= 2; k++) m.box(x + k - 0.05, y + 6.2, ZB, x + k + 0.05, y + 7.2, ZB + 0.12);
      }
      // hanging industrial lamp
      const ly = z.y1 - 3.2;
      m.set('#222', MAT.iron); m.cyl(x, ly, -1.5, 0.015, 0.015, 3.2, 4, false);
      if (!K.put(m, 'lamp', x, ly, -1.5, { s: 1.5, glow: 4 })) { m.set('#eee', MAT.glow, 3); m.box(x - 0.4, ly - 1.8, -1.7, x + 0.4, ly - 1.7, -1.3); }
      const lc = lab ? [1.5, 1.65, 1.8] : [1.9, 1.75, 1.55];
      if (i % 2 === 0 || nb < 3) out.lights.push([x, ly - 2.4, -0.8, 13, ...lc]);
      lamp(x, ly - 2.5, -2.5, 11, 2.6);
      out.glows.push([x, ly - 1.85, -1.3, 1.6, lc[0] * 0.5, lc[1] * 0.5, lc[2] * 0.5, 0.4]);
      out.cones.push([x, (y + ly - 1.8) / 2, -1.5, 3.2, (ly - 1.8 - y) / 2, lc[0] * 0.5, lc[1] * 0.5, lc[2] * 0.5, 0.08]);
      if (i % 2) K.put(m, 'wlamp', x + bw / 2 - 0.45 - 0.0, y + 3, ZB + 0.9, { s: 1.5, glow: 3 });
    }
  }
  bakeLamps(C.map.values(), lamps);

  // ---- the fortress mass above and behind the halls
  {
    const m = C.at(hx0 + 10, 1), y = hy;
    fortress(m, r, hx0 + 2, y + 13, -12, 34, 21, 26, det);
    fortress(m, r, hx0 + 10, y + 33, -14, 18, 14, 16, det);
    watchtower(m, hx0 - 14, y - 6, -30, 40, out);
    fortress(m, r, hx0 - 50, y + 2, -55, 26, 26, 22, det, 0.8);
    fortress(m, r, hx0 - 24, y - 4, -48, 16, 16, 16, det, 0.8);
    watchtower(m, hx0 - 62, y, -70, 50, out);
    // buttresses stepping down the flank of the keep
    m.set(CON2, MAT.board); m.box(hx0 - 5, y - 14, -34, hx0 + 1, y + 10, -12.4, 'd', 0.5);
    for (let q = 0; q < 5; q++) {
      const zz = -13 - q * 4.6;
      m.set(scalec(CON, 0.95), MAT.concrete); m.prism([[hx0 - 13, y - 14], [hx0 - 4, y - 14], [hx0 - 4, y + 11], [hx0 - 6, y + 11]], zz - 1.6, zz);
      m.set(SNOW, MAT.snow); m.box(hx0 - 6, y + 11, zz - 1.6, hx0 - 4, y + 11.3, zz, 'd');
      if (q < 4) for (let v = 0; v < 3; v++) {
        const lit = r() < 0.45; m.set(lit ? '#ffd2a0' : '#15181c', lit ? MAT.glow : MAT.matte, lit ? 0.9 : 0);
        m.quad([hx0 - 5.03, y + 1 + v * 3, zz - 4.2], [hx0 - 5.03, y + 1 + v * 3, zz - 2], [hx0 - 5.03, y + 2.6 + v * 3, zz - 2], [hx0 - 5.03, y + 2.6 + v * 3, zz - 4.2], [-1, 0, 0]);
      }
    }
    m.set(CON, MAT.concrete); m.bevel(hx0 - 5.6, y + 10, -34, hx0 + 1, y + 12, -12.2, 0.12);
    m.set('#15181c', MAT.clear); m.rect(hx0 - 4.2, y + 2, hx0 - 1, y + 8.5, -12.37);
    m.set(CON2, MAT.concrete); m.box(hx0 - 12, y + 24, -36, hx0 + 8, y + 27, -32); // sky bridge
    m.set('#15181c', MAT.clear); m.rect(hx0 - 10, y + 25, hx0 + 6, y + 26.2, -31.97);
    for (let x = hx0 + 38; x < hx1 - 10; x += 32) { const mm = C.at(x + 1, 1); fortress(mm, r, x, y + 17, -15 - r() * 8, 28, r.range(14, 28), 24, det ? 1 : 0); }
    watchtower(C.at(hx1, 1), hx1 - 10, y, -40, 55, out);
    m.set(CON2, MAT.board); m.box(hx0, y - 30, -40, hx1, y + 16, -11, 'd');
  }

  // ---- mountain backdrop
  const X0 = L.bounds.x0 - 900, X1 = L.bounds.x1 + 900, q = det > 1 ? 1 : det ? 0.6 : 0.35;
  const mid = new Mesh(20000);
  const mh = foothills(mid, L.bounds.x0 - 500, L.bounds.x1 + 500, -55, -420, -42, 55, Math.round(160 * q), Math.round(30 * q), 1.3);
  out.backdrop.push(mid);
  // forest on the lower slopes
  const wood = new Mesh(8000);
  for (let i = 0; i < 2200 * q; i++) {
    const x = r.range(L.bounds.x0 - 350, L.bounds.x1 + 350), z = r.range(-330, -75);
    if (fbm(x * 0.012, z * 0.012, 2) < 0.45) continue;
    const y = mh(x, z);
    impostor(wood, K, 'fir' + r.int(0, 2), x, y - 1, z, r.range(1.1, 1.9), scalec([150, 156, 162], r.range(0.8, 1.05)), r() < 0.5);
  }
  out.backdrop.push(wood);
  const floor = new Mesh(16); floor.set('#c8d0da', MAT.snow); floor.top(X0 - 1500, -2500, X1 + 1500, 200, -45); out.backdrop.push(floor);

  for (const g of L.groups) {
    const bs = L.boxes.filter(b => b.grp === g.id);
    if (g.kind === 'fold') out.dyn.push(foldPiece(g, bs, r, det, { stone: '#62666c', trim: '#74787e', mat: MAT.concrete, glow: '#ffb040', plain: true }));
    else if (g.kind === 'brittle') {
      const b = bs[0], m = new Mesh(1500), cx = (b.x0 + b.x1) / 2;
      // a frozen fall choking the passage: pipes of ice fused around a core
      const hh = b.y1 - b.y0, col = iceCol(b.y0, hh), ao = (x, y) => 0.55 + 0.45 * clamp(Math.abs(x - cx) / 1.8 + (y - b.y0) / 40, 0, 1);
      m.set(ICE, MAT.ice);
      const O = { seg: det > 1 ? 10 : 7, rows: det > 1 ? 16 : 8, col, ao };
      for (let i = 0; i < 5; i++) iceFall(m, cx, b.y0 - 0.5, 0.8 - i * 2.4, 1.3, hh + 2, i * 3.3 + 1, { ...O, tip: 0.05, ao: () => 0.55 });
      const n = det > 1 ? 34 : det ? 18 : 10;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, zz = 2.4 - r() * 11, front = i % 5 === 0;
        const px = front ? cx + (r() - 0.5) * 3 : cx + side * r.range(0.8, 1.3), pz = front ? r.range(1.5, 2.2) : zz;
        iceFall(m, px, b.y0 - 0.4, pz, r.range(0.3, 0.65), hh * (r() < 0.5 ? 1.1 : r.range(0.25, 0.9)), i * 1.91 + 7, { ...O, tip: 0.3 });
      }
      m.set(SNOW, MAT.snow); for (let i = 0; i < 6; i++) lump(m, cx + (i % 2 ? 1.9 : -1.9), b.y0 - 0.15, 2.4 - i * 1.9, 1.1, 0.45, 1.5, i, 8, 5, 0.3);
      out.dyn.push({ g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true, shatter: b });
    } else if (g.kind === 'shake') {
      const b = bs[0], m = new Mesh(1200), w = b.x1 - b.x0;
      // a fallen serac: flat walking surface on top, cleaved ice beneath
      m.set(ICE, MAT.ice);
      const N = det > 1 ? 6 : 4, segs = Math.max(3, Math.round(w / 3.5));
      m.box(0.1, -0.9, -2.2, w - 0.1, -0.1, 1.7, 't');
      for (let i = 0; i < segs; i++) {
        const u = (i + 0.5) / segs, th = 0.7 + Math.sin(u * Math.PI) * 0.8 + r() * 0.3;
        shard(m, u * w, -th - 0.15, -0.25, w / segs * 0.62, th, 2.2, i * 4.7 + 3, { n: N, depth: 0.3, jit: 0.1, round: 0.3, smooth: 0.45, col: (x, y, z) => mixc(ICE2, ICE, clamp(1 + y / 3 + (noise(x, z) - 0.5) * 0.5, 0, 1)) });
      }
      m.set(SNOW, MAT.snow);
      field(m, range(0, w, Math.ceil(w / 0.8)), range(2.1, -2.6, 8), (x, z) => 0.02 - Math.max(0, Math.abs(z + 0.25) - 1.7) * 0.7 - (x < 0.01 || x > w - 0.01 ? 0.2 : 0) + (noise(x, z) - 0.5) * 0.04);
      const M = new Float32Array(16);
      // stands upright on the far lip until the quake fells it
      out.dyn.push({ g: g.id, dur: 1.1, always: true, parts: [{ mesh: m, pose: t => { const e = t * t; const a = -Math.PI / 2 * (1 - e) * 0.92; const c = Math.cos(a), s = Math.sin(a); return mat(b.x1 - c * w, b.y1 - s * w, 0, a, 0, 0, 1, 1, 1, M); } }] });
    } else if (g.kind === 'postern' || g.kind === 'escape') {
      const b = bs[0], m = new Mesh(300);
      m.set('#4a5058', MAT.plate); m.bevel(b.x0, b.y0, -5, b.x1, b.y1, 2.6, 0.05); m.set(g.kind === 'escape' ? '#ff4030' : '#ffb030', MAT.glow, 2);
      for (let y = b.y0 + 0.5; y < b.y1; y += 1.2) { m.rect(b.x0 + 0.2, y, b.x1 - 0.2, y + 0.1, 2.62); m.box(b.x0 - 0.03, y, -3, b.x0, y + 0.1, 2); }
      out.dyn.push({ g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true, shatter: b });
    } else out.dyn.push(plainGroup(g, bs, { veil: '#6c7076', veilMat: MAT.concrete }));
  }
  return out;
}

function gurney(m, x, y, z) {
  m.set('#9aa0a6', MAT.chrome); for (const a of [-0.9, 0.9]) for (const c of [-0.35, 0.35]) m.cyl(x + a, y, z + c, 0.025, 0.025, 0.8, 6);
  m.box(x - 1, y + 0.75, z - 0.4, x + 1, y + 0.8, z + 0.4);
  m.set('#d4d8dc', MAT.cloth); m.bevel(x - 1, y + 0.8, z - 0.4, x + 1, y + 0.98, z + 0.4, 0.06); m.ball(x - 0.7, y + 1.03, z, 0.22, 0.08, 0.28, 8, 5);
  m.set('#9aa0a6', MAT.chrome); m.cyl(x + 1.3, y, z - 0.3, 0.015, 0.015, 2, 5); m.set('#c8d8e0', MAT.clear); m.box(x + 1.25, y + 1.6, z - 0.33, x + 1.42, y + 1.9, z - 0.27);
}

// The strongroom: black glass ruled with a white grid.
function buildCore(m, K, r, z, out, det, lamp, ZB, ZF) {
  const cx = (z.x0 + z.x1) / 2, y = z.y0, back = ZB - 3;
  m.set(NEUTRAL, MAT.vault); m.grid(z.x0, y, z.x1 + 2, z.y1, back, 3);
  m.top(z.x0, back, z.x1, ZB, y); m.quad([z.x0, z.y1, back], [z.x1, z.y1, back], [z.x1, z.y1, ZB], [z.x0, z.y1, ZB], [0, -1, 0]);
  m.box(z.x0 - 1, y, back, z.x0, z.y1, ZB, 'fbtd'); m.box(z.x1, y, back, z.x1 + 1, z.y1, ZB, 'fbtd');
  // scattered light strips set into the walls
  for (let i = 0; i < (det ? 70 : 30); i++) {
    const sx = Math.round(r.range(z.x0 + 1, z.x1 - 4) / 1.5) * 1.5, sy = y + Math.round(r.range(1, 13) / 0.75) * 0.75, len = r.pick([1.5, 1.5, 3, 4.5]);
    if (Math.abs(sx + len / 2 - cx) < 9 && sy < y + 13) continue;
    m.set('#eef4ff', MAT.glow, r.range(1.2, 2.6)); m.rect(sx + 0.1, sy, sx + len - 0.1, sy + 0.07, back + 0.02);
  }
  for (let x = z.x0 + 4; x < z.x1 - 2; x += 6) { m.set('#eef4ff', MAT.glow, 1.6); m.box(x, z.y1 - 0.05, back + 1, x + 0.1, z.y1, ZF - 1); }
  // lit portals
  for (const s of [-1, 1]) for (const o of [13.5, 19.5]) {
    const x = cx + s * o; m.set('#eef4ff', MAT.glow, 2.2);
    m.rect(x - 1.5, y, x - 1.38, y + 4.5, back + 0.03); m.rect(x + 1.38, y, x + 1.5, y + 4.5, back + 0.03); m.rect(x - 1.5, y + 4.5, x + 1.5, y + 4.62, back + 0.03);
    m.rect(x - 0.7, y + 1.2, x - 0.62, y + 3.4, back + 0.03); m.rect(x - 0.7, y + 3.4, x + 0.7, y + 3.48, back + 0.03);
    out.glows.push([x, y + 2.3, back + 0.5, 3, 0.8, 0.9, 1, 0.12]);
  }
  // the great door
  const cy = y + 7.2;
  m.at(cx, cy, back, 0, 1, 0, Math.PI / 2);
  m.set('#1a1c20', MAT.dark); m.cyl(0, 0, 0, 7.4, 7.2, 0.6, 64);
  m.set('#4a4e55', MAT.metal); m.cyl(0, 0.6, 0, 6.6, 6.4, 0.4, 64);
  m.set('#2a2d32', MAT.metal); m.cyl(0, 1.0, 0, 5.6, 5.5, 0.25, 64);
  m.set('#3a3d43', MAT.plate); m.cyl(0, 1.25, 0, 4.6, 4.4, 0.15, 64);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; m.set('#9a9fa8', MAT.chrome); m.cyl(Math.cos(a) * 6.0, 1.0, Math.sin(a) * 6.0, 0.2, 0.17, 0.2, 8); }
  m.pop();
  m.set('#eef4ff', MAT.glow, 2.4); const ring = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; ring.push([cx + Math.cos(a) * 7.0, cy + Math.sin(a) * 7.0, back + 0.64]); } m.tube(ring, 0.06, 0.06, 5);
  out.vaultWheel = { x: cx, y: cy, z: back + 1.45 };
  K.card(m, 'sign4', z.x0 + 3, y + 8, z.x0 + 7.8, y + 9, back + 0.03, { em: 0.3 });
  // a sickbed kept at the heart of it
  gurney(m, cx + 4.5, y, back + 3); K.put(m, 'wheel', cx - 4.5, y, back + 3.2, { ry: 0.6 });
  m.set('#c8ccd0', MAT.lacquer); m.bevel(cx + 6.6, y, back + 2.6, cx + 7.3, y + 1.3, back + 3.2, 0.03); m.set('#8fd0ff', MAT.glow, 1.2); m.rect(cx + 6.7, y + 0.9, cx + 7.2, y + 1.2, back + 3.21);
  out.lights.push([cx, cy - 2, 1.0, 24, 1.7, 1.75, 1.9], [cx - 15, y + 6, -1, 15, 1.1, 1.2, 1.4], [cx + 15, y + 6, -1, 15, 1.1, 1.2, 1.4]);
  out.cones.push([cx, y + 7.5, -3, 9, 7.5, 0.8, 0.9, 1, 0.06]);
}

export function wheelMesh() {
  const m = new Mesh(1500);
  m.set('#2a2d33', MAT.metal);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2; m.beam([Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.1], [Math.cos(a) * 5.3, Math.sin(a) * 5.3, 0.1], 0.3, 0.22); }
  m.set('#a8acb4', MAT.chrome);
  const ring = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; ring.push([Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.5]); } m.tube(ring, 0.12, 0.12, 8);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; m.tube([[0, 0, 0.5], [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.5]], 0.1, 0.1, 8); m.ball(Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.5, 0.18); }
  m.at(0, 0, 0, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, 1.0, 0.8, 0.7, 32); m.set('#ffcf80', MAT.glow, 2); m.cyl(0, 0.7, 0, 0.35, 0.35, 0.03, 24); m.pop();
  return m;
}

// ------------------------------------------------------------------ limbo
// A slab tower. `ruin` eats bites out of its seaward face.
export function towerMesh(r, w, h, d, ruin = 0, det = 1) {
  const m = new Mesh(800), fm = ruin ? (r() < 0.5 ? MAT.facade : MAT.facB) : r.pick([MAT.facC, MAT.facD, MAT.tower, MAT.far, MAT.facC]);
  const cell = ruin ? 20 / 6 : fm === MAT.facC || fm === MAT.far ? 10 : 8.5;
  const tint = scalec(mixc(NEUTRAL, r.pick(['#c8b8a8', '#a8b0bc', '#b8b0a8']), r() * 0.6), r.range(0.7, 1.0)), con = scalec('#857e74', r.range(0.85, 1.05));
  const fl = cell;
  if (!ruin) {
    const parts = r() < 0.6 ? 1 : 2; let y = 0, ww = w, dd = d;
    for (let i = 0; i < parts; i++) {
      const sh = i === parts - 1 ? h - y : h * r.range(0.3, 0.6) / parts * 1.5;
      m.set(tint, fm, 0, r.int(0, 255)); m.walls(-ww / 2, y, -dd / 2, ww / 2, y + sh, dd / 2, cell, 40, r.int(0, 3), 'b', i ? 0.9 : 0.6);
      m.set(con, MAT.concrete); m.box(-ww / 2 - 0.3, y + sh - 1, -dd / 2 - 0.3, ww / 2 + 0.3, y + sh, dd / 2 + 0.3, 'b');
      y += sh; ww *= 0.75; dd *= 0.8;
    }
    m.set(con, MAT.concrete); m.box(-ww * 0.3, y, -dd * 0.3, ww * 0.3, y + 5, dd * 0.3, 'd');
    return m;
  }
  // The seaward face (+z) has sheared away, baring floor slabs and rooms.
  // Each bay keeps its skin up to a ragged line; above or beside it the slabs stand open.
  const n = Math.max(3, Math.round(w / fl)), bw = w / n, rows = Math.round(h / fl), F = d / 2;
  const tops = []; let cut = Math.round(rows * r.range(0.85, 1));
  for (let i = 0; i < n; i++) { tops.push(cut); cut = clamp(cut + r.int(-1, 1) - (r() < 0.3 ? 1 : 0), Math.round(rows * 0.6), rows); }
  const seed = r() * 50, core = F - fl * 1.6;
  const slabC = scalec(con, 1.15), inner = '#5a544c';
  // intact rear mass
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + i * bw, x1 = x0 + bw, top = tops[i] * fl;
    m.set(tint, fm, 0, i); m.walls(x0, 0, -d / 2, x1, top, core, fl, 20, i, 'fb' + (i && tops[i - 1] >= tops[i] ? 'l' : '') + (i < n - 1 && tops[i + 1] >= tops[i] ? 'r' : ''), 0.6);
    m.set(con, MAT.cracked); m.top(x0, -d / 2, x1, core, top);
  }
  const bite = r.range(0.66, 0.76);
  const isOpen = (i, j) => i < 0 || i >= n || j >= tops[i] || (j > 1 && fbm(i * 0.22 + seed, j * 0.13 + seed, 2) + (j / rows) * 0.22 + (i / n) * 0.15 > bite);
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + i * bw, x1 = x0 + bw;
    for (let j = 0; j < tops[i]; j++) {
      const y = j * fl, open = isOpen(i, j);
      const lo = 0.55 + 0.45 * Math.min(1, j / 8);
      if (!open) {
        m.set(tint, fm, 0, i);
        m.face([x0, y, F], [x1, y, F], [x1, y + fl, F], [x0, y + fl, F], i * fl, j * fl, (i + 1) * fl, (j + 1) * fl, [0, 0, 1], [lo, lo, lo, lo]);
        if (i === 0) m.face([x0, y, core], [x0, y, F], [x0, y + fl, F], [x0, y + fl, core], 0, j * fl, fl * 1.6, (j + 1) * fl, [-1, 0, 0], [lo, lo, lo, lo]);
        if (i === n - 1) m.face([x1, y, F], [x1, y, core], [x1, y + fl, core], [x1, y + fl, F], 0, j * fl, fl * 1.6, (j + 1) * fl, [1, 0, 0], [lo, lo, lo, lo]);
        m.set('#5e5850', MAT.ruin);
        if (i > 0 && isOpen(i - 1, j)) m.quad([x0, y, core], [x0, y, F], [x0, y + fl, F], [x0, y + fl, core], [-1, 0, 0], [0.4, 0.9, 0.9, 0.4]);
        if (i < n - 1 && isOpen(i + 1, j)) m.quad([x1, y, F], [x1, y, core], [x1, y + fl, core], [x1, y + fl, F], [1, 0, 0], [0.9, 0.4, 0.4, 0.9]);
        if (j > 0 && isOpen(i, j - 1)) m.quad([x0, y, core], [x1, y, core], [x1, y, F], [x0, y, F], [0, -1, 0], [0.3, 0.3, 0.6, 0.6]);
        if (isOpen(i, j + 1)) { m.set(con, MAT.cracked); m.top(x0, core, x1, F, y + fl); }
        continue;
      }
      // an open storey
      const reach = F - 0.3 - 3.0 * fbm(i * 0.4 + seed, j * 0.3, 2) * (0.5 + j / rows), droop = r() < 0.07 ? r.range(0.3, 1.0) : 0, t = 0.45;
      m.set(scalec(inner, r.range(0.7, 1.3)), MAT.ruin); m.rect(x0, y, x1, y + fl, core, [0.8, 0.8, 0.45, 0.45]);
      m.set(slabC, MAT.cracked);
      const yb = y + fl - t, yf = yb - droop;
      m.quad([x0, yf, reach], [x1, yf - droop * 0.4, reach], [x1, yf + t - droop * 0.4, reach], [x0, yf + t, reach], [0, 0, 1]);
      m.quad([x0, yf + t, reach], [x1, yf + t - droop * 0.4, reach], [x1, yb + t, core], [x0, yb + t, core], [0, 1, 0]);
      m.quad([x0, yb, core], [x1, yb, core], [x1, yf - droop * 0.4, reach], [x0, yf, reach], [0, -1, 0], [0.3, 0.3, 0.6, 0.6]);
      m.quad([x0, yb, core], [x0, yf, reach], [x0, yf + t, reach], [x0, yb + t, core], [-1, 0, 0]);
      m.quad([x1, yf - droop * 0.4, reach], [x1, yb, core], [x1, yb + t, core], [x1, yf + t - droop * 0.4, reach], [1, 0, 0]);
      if (det) {
        const q = r();
        if (q < 0.4) { m.set(scalec('#8a8074', r.range(0.6, 1)), MAT.ruin); const e = reach - r.range(0.5, 2.5); m.box(x0, y, core, x0 + 0.25, yb, e, 'tdb'); }
        else if (q < 0.6) { m.set(con, MAT.cracked); m.box(x1 - 0.5, y, reach - 0.7, x1, yb, reach - 0.2, 'tdb'); }
        else if (q < 0.75) { m.set(tint, fm, 0, i); const hh = fl * r.range(0.3, 0.6); m.face([x0, y, reach - 0.1], [x1, y, reach - 0.1], [x1, y + hh * 0.6, reach - 0.1], [x0, y + hh, reach - 0.1], i * fl, j * fl, (i + 1) * fl, j * fl + hh, [0, 0, 1]); }
        if (r() < 0.03) { // a slab hanging off the edge
          m.set(slabC, MAT.cracked); m.at(x0 + bw / 2, y, reach, 0, 1, (r() - 0.5) * 0.5, r.range(0.6, 1.2)); m.box(-bw * 0.4, -0.3, 0, bw * 0.4, 0, fl * 0.9); m.pop();
        }
      }
    }
  }
  return m;
}

export function buildLimbo(L, det) {
  const r = rng(77), C = new Chunks(60), K = kit('limbo'), out = { chunks: C, lights: [], glows: [], dyn: [], env: limboEnv(), backdrop: [], towers: [], mist: [], blobs: [], movers: [] };
  const SEA = -3.2, SAND = '#7d756b';
  const st = det > 1 ? 1 : 2.5;
  for (const b of L.boxes) {
    const m = C.at(Math.max(0, (b.x0 + b.x1) / 2));
    if (b.m === 'sand') {
      const H = (x, z) => {
        const back = Math.max(0, -z - 4), front = Math.max(0, z - 3), end = Math.max(0, x - b.x1 + 0.5);
        return (fbm(x * 0.1, z * 0.1, 3) - 0.5) * 0.5 * smooth(Math.max(back, front) / 4) - back * 0.28 - front * 0.12 - end * 1.2 + Math.max(0, -x - 8) * 0.15;
      };
      const zs = range(30, -30, Math.round(60 / st));
      m.set(SAND, MAT.sand); field(m, range(-90, b.x1 + 6, Math.round((b.x1 + 96) / st)), zs.filter(z => z >= -10), H);
      m.set('#5c564f', MAT.wetsand); field(m, range(-90, b.x1 + 6, Math.round((b.x1 + 96) / st)), zs.filter(z => z <= -9), (x, z) => H(x, z) + 0.01);
      // debris on the beach
      for (let i = 0; i < (det ? 26 : 10); i++) {
        const x = r.range(-30, b.x1 - 1), z = r() < 0.8 ? r.range(-14, -4) : r.range(4, 8), s = r.range(0.3, 1.4);
        if (r() < 0.5) { m.set(scalec('#8a847a', r.range(0.8, 1.1)), MAT.rubble); m.at(x, H(x, z), z, r() * 3, 1, (r() - 0.5) * 0.8, (r() - 0.5) * 0.6); shard(m, 0, 0, 0, s, s * 0.3, s * 0.6, i + 1, { n: 3, depth: 0.4, round: 0.1 }); m.pop(); }
        else if (!K.put(m, 'rock', x, H(x, z), z, { s: s * 0.8, ry: r() * 6 })) { m.set('#77706a', MAT.rubble); lump(m, x, H(x, z), z, s, s * 0.6, s, i); }
      }
      // fallen slabs
      for (const [x, z, a] of [[-2, -13, 0.3], [15, -15, -0.5]]) { m.set('#7a746a', MAT.rubble); m.at(x, H(x, z) + 0.2, z, a, 1, 0.12, 0.2); shard(m, 0, 0, 0, 3, 0.3, 2, x + 9, { n: 5, depth: 0.4, round: 0.05, jit: 0.05 }); m.pop(); }
    } else if (b.m === 'ruin') {
      const w = b.x1 - b.x0, y = b.y1;
      m.set(scalec(NEUTRAL, 0.95), MAT.facade, 0, b.x0 | 0);
      const fl = 20 / 6, W = Math.round(w / fl) * fl;
      m.face([b.x0, y - 0.5 - fl * 6, 3], [b.x1, y - 0.5 - fl * 6, 3], [b.x1, y - 0.5, 3], [b.x0, y - 0.5, 3], 0, 0, W, fl * 6, null, [0.5, 0.5, 1, 1]);
      m.walls(b.x0, y - 0.5 - fl * 6, -7, b.x1, y - 0.5, 3, fl, 20, 1, 'f', 0.5);
      m.set('#8e877c', MAT.cracked); m.bevel(b.x0 - 0.15, y - 0.55, -7.1, b.x1 + 0.15, y, 3.15, 0.06);
      m.set('#6e685f', MAT.rubble); m.top(b.x0 + 0.5, -6.5, b.x1 - 0.5, -2.5, y + 0.01);
      // broken parapet, stubs of columns, rebar
      for (let x = b.x0 + 0.2; x < b.x1 - 1.5;) {
        const L2 = Math.min(r.range(1.5, 4), b.x1 - x - 0.2), h1 = r.range(0.3, 1.6), h2 = r.range(0.2, 1.4);
        m.set('#847d73', MAT.ruin);
        m.prism([[x, y], [x + L2, y], [x + L2, y + h2], [x + L2 * 0.6, y + (h1 + h2) * 0.45], [x + L2 * 0.3, y + h1 * 1.1], [x, y + h1]], -7, -6.7);
        x += L2 + r.range(0.3, 2.5);
      }
      for (let i = 0; i < 2; i++) { const x = b.x0 + 1 + r() * (w - 2), hh = r.range(1.5, 4); m.set('#857e74', MAT.cracked); m.bevel(x - 0.3, y, -5.3, x + 0.3, y + hh, -4.7, 0.04, 'd'); m.set('#3a2c24', MAT.iron); for (let k = 0; k < 4; k++) m.tube([[x - 0.2 + (k % 2) * 0.4, y + hh, -5.2 + (k >> 1) * 0.4], [x - 0.2 + (k % 2) * 0.4, y + hh + 0.6, -5.2 + (k >> 1) * 0.4], [x + (r() - 0.5), y + hh + 1.2, -5 + (r() - 0.5)]], 0.02, 0.02, 4); }
      for (let i = 0; i < 6; i++) { m.at(b.x0 + 0.5 + r() * (w - 1), y, -3 - r() * 3, r() * 3, 1, (r() - 0.5) * 0.5); m.set('#857e74', MAT.rubble); shard(m, 0, 0.15, 0, r.range(0.4, 0.7), r.range(0.2, 0.4), 0.4, i + b.x0, { n: 3, depth: 0.4 }); m.pop(); }
      // rubble skirt at the waterline
      m.set('#625c55', MAT.rubble); for (let i = 0; i < 5; i++) lump(m, b.x0 + r() * w, SEA - 0.2, r() < 0.5 ? 3.5 : -7.5, r.range(1.5, 3), r.range(0.8, 1.4), 1.5, i + b.x0, 10, 6, 0.6);
    }
  }
  const sea = new Mesh(64); sea.set('#5a646c', MAT.sea); sea.top(-2000, -2000, 2000, 100, SEA); out.backdrop.push(sea);

  // the calving cliff of flats running off along the shore
  const cliff = [];
  for (let i = 0; i < 6; i++) cliff.push(towerMesh(r, r.range(18, 28), r.range(40, 70), r.range(14, 20), 2, det));
  const along = i => [-70 + i * 13 + i * i * 0.6, -40 - i * 17 - i * i * 1.2];
  for (let i = 0; i < (det > 1 ? 18 : det ? 13 : 10); i++) {
    const [x, z] = along(i);
    out.towers.push({ mesh: cliff[i % 6], x: x + r() * 5, y: SEA - 5, z: z - r() * 6, lean: (r() - 0.5) * 0.07, fall: i % 6 === 4 ? 1 : 0, ph: r() * 10, ry: 0.7 + (r() - 0.5) * 0.3 });
    if (i % 2 === 0 && i < 12) out.towers.push({ mesh: cliff[(i + 3) % 6], x: x - 30, y: SEA - 5, z: z - 10, lean: 0, fall: 0, ph: 0, ry: 0.7, s: 1.3 });
    if (i < 10) out.mist.push([x + 12, SEA + 2.5, z + 10, 14, 5, 0.4, [0.7, 0.72, 0.76]]);
  }
  out.towers.push({ mesh: cliff[0], x: -26, y: -2, z: -8, lean: 0.02, fall: 0, ph: 0, ry: 0.6 });
  const rubble = C.at(-20, 1);
  for (let i = 0; i < 20; i += det > 1 ? 1 : 2) {
    const [x, z] = along(i * 0.6);
    rubble.set('#5e5852', MAT.rubble); lump(rubble, x + 8 + r() * 6, SEA - 0.8, z + 7 + r() * 4, r.range(6, 10), r.range(2, 3.5), r.range(5, 8), i * 1.7, 12, 7, 0.6);
    for (let k = 0; k < (det > 1 ? 6 : 3); k++) { rubble.set(scalec('#7a746a', r.range(0.7, 1.05)), MAT.rubble); rubble.at(x + 8 + r() * 12, SEA + r() * 2.2, z + 6 + r() * 10, r() * 3, 1, (r() - 0.5) * 1.4, (r() - 0.5) * 1.2); shard(rubble, 0, 0, 0, r.range(1.5, 3.5), r.range(0.3, 1.0), r.range(1, 2.5), i * 7 + k, { n: 3, depth: 0.45, round: 0.1 }); rubble.pop(); }
  }
  // chunks calving off the face
  if (det) for (let i = 0; i < 10; i++) {
    const M = new Mesh(400); M.set('#7a746a', MAT.rubble); const s = r.range(0.8, 2.0); shard(M, 0, 0, 0, s, s * 0.4, s * 0.7, i + 40, { n: 3, depth: 0.45, round: 0.1 });
    const [ax, az] = along(2 + r() * 6), x = ax + 9, z = az + 9, y0 = r.range(20, 40), ph = r() * 20, per = r.range(7, 14), Mx = new Float32Array(16);
    out.movers.push({ mesh: M, x, range: 160, o: { cast: false }, pose: t => { const u = (t + ph) % per, yy = y0 - 4.9 * u * u; return yy < SEA - 3 ? null : mat(x + u * 2, yy, z + u * 1.5, u * 0.8, u * 0.5, 0, 1, 1, 1, Mx); } });
  }
  // the dense skyline across the water
  const kinds = [];
  for (let i = 0; i < 12; i++) kinds.push(towerMesh(r, r.range(22, 50), r.range(90, 230), r.range(20, 36), 0, det));
  for (let i = 0; i < (det > 1 ? 170 : det ? 100 : 60); i++) {
    const z = -r.range(380, 1000), x = 60 + r.range(-0.6, 1.2) * (-z) * 1.2;
    const gap = Math.abs((x - 40) / -z - 0.45) < 0.1;
    out.towers.push({ mesh: kinds[r.int(0, 11)], x, y: SEA - 6, z, lean: (r() - 0.5) * 0.03, fall: 0, ph: 0, ry: r.range(-0.3, 0.3), s: gap ? 0.35 : r.range(0.7, 1.3) });
  }
  for (let i = 0; i < 5; i++) out.towers.push({ mesh: cliff[i], x: 190 + i * 60 + r() * 20, y: SEA - 8, z: -220 - r() * 100, lean: (r() - 0.5) * 0.25, fall: i % 2 ? (r() < 0.5 ? -1 : 1) : 0, ph: r() * 10, ry: r() });
  out.extraMeshes = out.movers.map(q => q.mesh);
  out.floorAt = () => SEA;
  return out;
}
