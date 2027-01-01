import { M, rgb, mulc } from './kit.js';
import { XROADS, ZROADS, terrain, kerbAt, roadDist, KERB, HERO } from '../city.js';
import { rng } from '../util.js';

export const ROAD_COL = '#6e6468';
const LOOK = {
  concrete: ['#b3aca4', 'concrete'], asphalt: ['#77707a', 'asphalt'], carpark: ['#7a737a', 'asphalt'], paving: ['#c2a48e', 'paving'], parkpath: ['#c4b49c', 'paving'],
  lane: ['#8f8784', 'concrete'], wharf: ['#a39a90', 'concrete'], promenade: ['#cfae94', 'paving'], skatepark: ['#c4c0bc', 'concrete'], hillside: ['#a8a49a', 'concrete'], gravel: ['#8a8078', 'gravel'],
};

function uniq(a) { a = [...a].sort((p, q) => p - q); return a.filter((v, i) => i === 0 || v - a[i - 1] > 0.01); }
const range = (a, b, s) => { const o = []; for (let v = a; v < b; v += s) o.push(v); o.push(b); return o; };

export const groundH = (x, z) => terrain(x, z) + (x > 197 ? kerbAt(x, z) : roadDist(x, z) < 0 ? 0 : KERB);

function subtract(rc, cuts) {
  let out = [rc];
  for (const c of cuts) {
    const nx = [];
    for (const a of out) {
      if (c[0] >= a[2] || c[2] <= a[0] || c[1] >= a[3] || c[3] <= a[1]) { nx.push(a); continue; }
      const m0 = Math.max(a[1], c[1]), m1 = Math.min(a[3], c[3]);
      if (c[1] > a[1]) nx.push([a[0], a[1], a[2], c[1]]);
      if (c[3] < a[3]) nx.push([a[0], c[3], a[2], a[3]]);
      if (c[0] > a[0]) nx.push([a[0], m0, c[0], m1]);
      if (c[2] < a[2]) nx.push([c[2], m0, a[2], m1]);
    }
    out = nx;
  }
  return out;
}

export function buildGround(K, C) {
  const roadRects = [...ZROADS.map(r => [r.x0 - 6, r.z - r.hw, r.x1 + 6, r.z + r.hw]), ...XROADS.map(r => [r.x - r.hw, -98, r.x + r.hw, r.z1 + 6])];
  // Surface regions, later ones win.
  const regions = [];
  for (const q of C.zones) {
    if (q.look === 'concrete' || q.look === 'hillside') continue;
    let rc = [q.x0, q.z0, q.x1, q.z1];
    const block = q.z0 > -90 && q.z1 < 80 && q.x1 - q.x0 > 40 && q.z1 - q.z0 > 60;
    if (block) rc = q.look === 'parkpath' ? [q.x0 + 3, q.z0 + 3.5, q.x1 - 3, q.z1 - 3] : [q.x0 + 3.5, q.z0 + 4, q.x1 - 3.5, q.z1 - 4];
    regions.push({ rc, look: LOOK[q.look] });
  }
  for (const l of C.lawns) regions.push({ rc: l, look: ['#5f7038', 'grass'] });
  // painted timber boardwalk along the water
  regions.push({ rc: [-196, -138.5, 197, -131], look: ['#a08a74', 'planks'] });

  const pieces = [];
  const X0 = -200, X1 = 197.5, Z0 = -138.5, Z1 = 206;
  const clip = r => [Math.max(r[0], X0), Math.max(r[1], Z0), Math.min(r[2], X1), Math.min(r[3], Z1)];
  regions.forEach((g, i) => { for (const p of subtract(clip(g.rc), [...roadRects, ...regions.slice(i + 1).map(o => o.rc)])) pieces.push([p, g.look, 0]); });
  for (const p of subtract([X0, Z0, X1, Z1], [...roadRects, ...regions.map(o => o.rc)])) pieces.push([p, ['#aaa39c', 'concrete'], 0]);
  roadRects.forEach((r, i) => { for (const p of subtract(r, roadRects.slice(0, i))) pieces.push([p, [ROAD_COL, 'asphalt'], 1]); });

  const nrm = (x, z) => { if (z < 90 && x < 196) return [0, 1, 0]; const e = 1, dx = terrain(x + e, z) - terrain(x - e, z), dz = terrain(x, z + e) - terrain(x, z - e), l = Math.hypot(dx, 2 * e, dz); return [-dx / l, (2 * e) / l, -dz / l]; };
  const quad = (g, x0, z0, x1, z1, col, hf, colf) => {
    const s = 1 / g.uvs, i0 = g.count;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { const n = nrm(x, z); g.vert(x, hf(x, z), z, n[0], n[1], n[2], x * s, -z * s, colf ? colf(x, z) : col); }
    g.quadI(i0, i0 + 1, i0 + 2, i0 + 3);
  };
  // Shared tessellation lines keep neighbouring pieces crack-free on the hill.
  const zl = uniq([...range(90, 158, 4)]), xl = uniq(range(124, 206, 6));
  const cuts = (a, b, lines, maxStep) => { const o = [a]; for (const v of lines) if (v > a + 0.01 && v < b - 0.01) o.push(v); o.push(b); const f = [a]; for (let i = 1; i < o.length; i++) { const n = Math.ceil((o[i] - o[i - 1]) / maxStep); for (let k = 1; k <= n; k++) f.push(o[i - 1] + ((o[i] - o[i - 1]) * k) / n); } return f; };
  const up = (x, z) => terrain(x, z) + KERB;
  for (const [[x0, z0, x1, z1], [col, layer], isRoad] of pieces) {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
    const c = rgb(col), hill = z1 > 90;
    const cx = cuts(x0, x1, hill ? xl : [], 50), cz = cuts(z0, z1, hill ? zl : [], 50);
    for (let i = 0; i < cx.length - 1; i++) for (let j = 0; j < cz.length - 1; j++) {
      const g = K.ground((cx[i] + cx[i + 1]) / 2, (cz[j] + cz[j + 1]) / 2); M(g, c, layer);
      quad(g, cx[i], cz[j], cx[i + 1], cz[j + 1], c, isRoad ? terrain : up);
    }
  }
  // Kerb faces and a pale kerb stone along every road edge.
  const kc = rgb('#cfc8bd');
  const kerbEdge = (ax, az, bx, bz, nx, nz) => { // n points into the road
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const solid = t => roadDist(ax + ux * t - nx * 0.1, az + uz * t - nz * 0.1) >= 0;
    let t = 0;
    while (t < len) {
      if (!solid(t + 0.25)) { t += 0.5; continue; }
      let e = t + 0.5; const maxRun = Math.max(az, bz) > 90 ? 4 : 40;
      while (e < len && e - t < maxRun && solid(e + 0.25)) e += 0.5;
      e = Math.min(e, len);
      const px = ax + ux * t, pz = az + uz * t, qx = ax + ux * e, qz = az + uz * e, mx = (px + qx) / 2, mz = (pz + qz) / 2;
      t = e;
      const g = K.ground(mx, mz); M(g, kc, 'concrete');
      const h0 = terrain(px, pz), h1 = terrain(qx, qz);
      const A = [px, h0, pz], B = [qx, h1, qz], Cc = [qx, h1 + KERB, qz], D = [px, h0 + KERB, pz];
      // wind so the face looks along n
      const facing = (-(qz - pz)) * nx + (qx - px) * nz;
      facing > 0 ? g.quad(A, B, Cc, D) : g.quad(B, A, D, Cc);
      const o = 0.3, ep = 0.006;
      const P = [[px, h0 + KERB + ep, pz], [qx, h1 + KERB + ep, qz], [qx - nx * o, h1 + KERB + ep, qz - nz * o], [px - nx * o, h0 + KERB + ep, pz - nz * o]];
      const i0 = g.count; for (const p of P) g.vert(p[0], p[1], p[2], 0, 1, 0, p[0] * 0.2, p[2] * 0.2);
      const cy = (P[1][2] - P[0][2]) * (P[3][0] - P[0][0]) - (P[1][0] - P[0][0]) * (P[3][2] - P[0][2]);
      cy > 0 ? g.quadI(i0, i0 + 1, i0 + 2, i0 + 3) : g.quadI(i0, i0 + 3, i0 + 2, i0 + 1);
    }
  };
  for (const [x0, z0, x1, z1] of roadRects) { kerbEdge(x0, z0, x1, z0, 0, 1); kerbEdge(x0, z1, x1, z1, 0, -1); kerbEdge(x0, z0, x0, z1, 1, 0); kerbEdge(x1, z0, x1, z1, -1, 0); }

  // Beach
  const sand = rgb('#dcc49a');
  const bx = [197.5, 198.5, 199.5, 201, 203, 207, 212, 216, 222, 232, 245, 265], bz = uniq([...range(-150, 90, 30), ...range(90, 160, 6), ...range(160, 420, 40)]);
  for (let i = 0; i < bx.length - 1; i++) for (let j = 0; j < bz.length - 1; j++) {
    const g = K.ground(bx[i], bz[j]); M(g, sand, 'sand');
    quad(g, bx[i], bz[j], bx[i + 1], bz[j + 1], sand, (x, z) => terrain(x, z) + kerbAt(x, z) - (z < -138 ? (-138 - z) * 0.3 : 0), x => mulc(sand, x > 213 ? 0.7 : 1));
  }
  // Outskirts
  const far = rgb('#66744c'), out = (x, z) => terrain(x, z) + KERB + Math.max(0, -200 - x) * 0.1 + Math.max(0, z - 206) * 0.12;
  const outer = (x0, z0, x1, z1) => { const cx = range(x0, x1, (x1 - x0) / Math.ceil((x1 - x0) / 40)), cz = range(z0, z1, (z1 - z0) / Math.ceil((z1 - z0) / 30)); for (let i = 0; i < cx.length - 1; i++) for (let j = 0; j < cz.length - 1; j++) { const g = K.ground(cx[i], cz[j]); M(g, far, 'grass'); quad(g, cx[i], cz[j], cx[i + 1], cz[j + 1], far, out); } };
  outer(-600, -138.5, -200, 600); outer(-200, 206, 197.5, 600);
  // sea wall under the promenade edge and wharf face
  { const g = K.ground(0, -138); M(g, '#6a625a', 'sandstone'); g.boxMM(-600, -6, -139.5, 198, KERB, -138.5, 'Zb'); }

  buildMarkings(K, (g, x0, z0, x1, z1, col, lift) => quad(g, x0, z0, x1, z1, col, (x, z) => terrain(x, z) + lift));
}

function buildMarkings(K, cellQuad) {
  const white = rgb('#d8d4cc'), r = rng(8);
  const strip = (x0, z0, x1, z1, col = white) => {
    const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0;
    const n = z1 > 90 ? Math.ceil(len / 3) : 1;
    for (let i = 0; i < n; i++) {
      const a = alongX ? [x0 + (len * i) / n, z0, x0 + (len * (i + 1)) / n, z1] : [x0, z0 + (len * i) / n, x1, z0 + (len * (i + 1)) / n];
      const g = K.ground((a[0] + a[2]) / 2, (a[1] + a[3]) / 2); M(g, col, 'plain');
      cellQuad(g, a[0], a[1], a[2], a[3], mulc(col, 0.85 + r() * 0.15), 0.015);
    }
  };
  const w = 0.07;
  for (const q of ZROADS) {
    const cross = XROADS.filter(x => x.x >= q.x0 && x.x <= q.x1 && x.z1 >= q.z);
    for (let i = 0; i < cross.length - 1; i++) {
      const a = cross[i].x + cross[i].hw + 5, b = cross[i + 1].x - cross[i + 1].hw - 5;
      for (let x = a; x < b - 3; x += 9) strip(x, q.z - w, x + 3, q.z + w);
      if (q.z === 0) { const e = HERO.cam.z - 2.24; strip(a, e - w, b, e + w); strip(a, -e - w + 0.6, b, -e + w + 0.6); }
      // stop bars and zebras
      for (const [x, s] of [[a - 1, 1], [b + 1, -1]]) {
        if (s < 0) strip(x, q.z - q.hw + 0.3, x + 0.4, q.z); else strip(x - 0.4, q.z, x, q.z + q.hw - 0.3);
      }
      if (q.z < 100) for (const x of [a - 4.2, b + 1.8]) for (let z = q.z - q.hw + 0.6; z < q.z + q.hw - 0.6; z += 1.2) strip(x, z, x + 2.4, z + 0.6);
    }
  }
  for (const p of XROADS) {
    const cross = ZROADS.filter(q => q.z <= p.z1 && p.x >= q.x0 && p.x <= q.x1);
    for (let i = 0; i < cross.length - 1; i++) {
      const a = cross[i].z + cross[i].hw + 5, b = cross[i + 1].z - cross[i + 1].hw - 5;
      if (a > 80) { strip(p.x - 0.2, a, p.x - 0.08, b); strip(p.x + 0.08, a, p.x + 0.2, b); }
      else for (let z = a; z < b - 3; z += 9) strip(p.x - w, z, p.x + w, z + 3);
      if (cross[i].z < 100) for (const z of [a - 4.2, b + 1.8]) for (let x = p.x - p.hw + 0.6; x < p.x + p.hw - 0.6; x += 1.2) strip(x, z, x + 0.6, z + 2.4);
    }
  }
  // gutters, patches and oil stains for texture at speed
  for (let i = 0; i < 160; i++) {
    const q = r.pick(ZROADS.slice(0, 3)), x = r.range(q.x0, q.x1), z = q.z + r.range(-q.hw + 1, q.hw - 1), sx = r.range(0.8, 4), sz = r.range(0.5, 1.6);
    const g = K.ground(x, z); const c = mulc(ROAD_COL, r.range(0.86, 0.95)); M(g, c, 'asphalt');
    cellQuad(g, x, z, x + sx, z + sz, c, 0.008);
  }
  // car park bays
  const bays = (x0, x1, z, d) => { for (let x = x0; x <= x1; x += 3) { const g = K.ground(x, z); M(g, white); g.boxMM(x - 0.05, KERB, z, x + 0.05, KERB + 0.025, z + d, 'xXzZb'); } };
  bays(120, 162, -57.5, 5.5);
  for (let z = -42; z <= -24; z += 3) { const g = K.ground(-19, z); M(g, white); g.boxMM(-21.5, KERB, z - 0.05, -16.5, KERB + 0.025, z + 0.05, 'xXzZb'); }
}
