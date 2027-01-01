// Level three: the White Citadel. Also Limbo, the shore beneath everything.
import { Chunks, Mesh, MAT, mixc, scalec, mat, norm, profile } from './kit.js';
import { foldPiece, plainGroup } from './city.js';
import { rng } from '../util.js';

export function citadelEnv() {
  return {
    skyTop: [0.05, 0.10, 0.20], skyMid: [0.20, 0.30, 0.46], skyHor: [0.62, 0.70, 0.80],
    sunDir: norm([-0.7, 0.42, 0.5]), sunCol: [2.3, 2.05, 1.85], sunGlow: [0.6, 0.55, 0.5], sunSize: 0.0005,
    ambSky: [0.20, 0.27, 0.40], ambGround: [0.16, 0.19, 0.26],
    fogCol: [0.42, 0.50, 0.62], fogSun: [0.35, 0.3, 0.25], fog: [0.0042, 0.002, 30, 0.88],
    cloud: 0.6, cloudCol: [0.42, 0.47, 0.56], below: [0.4, 0.47, 0.58],
    misc: [0, 0.3, 1, 1], envRefl: 0.7, shadowR: 26, fgDark: 0.35,
    post: { exposure: 1.0, bloom: 0.09, sat: 0.95, vig: 0.5, contrast: 0.35, lift: [0.0, 0.012, 0.03], gain: [0.98, 1.0, 1.04] },
  };
}

function pine(m, r, x, y, z, s, det) {
  m.set('#2e241e', MAT.wood); m.cyl(x, y - 0.5, z, 0.26 * s, 0.12 * s, 5 * s, 5, false);
  const col = mixc('#1a2622', '#26332c', r()), H = 9 * s, n = det > 1 ? 9 : det ? 6 : 4, seg = det > 1 ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const t = i / n, yy = y + H * (0.16 + t * 0.74), rad = (2.1 * (1 - t) + 0.35) * s * r.range(0.85, 1.1), th = (H / n) * 1.9 + 0.6 * s;
    const rot = r() * 3, ring = [];
    for (let k = 0; k < seg; k++) { const a = rot + (k / seg) * Math.PI * 2, rr = rad * (k % 2 ? 0.72 : 1.08) * r.range(0.9, 1.1); ring.push([x + Math.cos(a) * rr, yy - (k % 2 ? 0 : 0.35 * s) + r() * 0.2 * s, z - Math.sin(a) * rr]); }
    const tip = [x, yy + th, z];
    for (let k = 0; k < seg; k++) {
      const a = ring[k], b = ring[(k + 1) % seg];
      const mid = (p, f) => [p[0] + (tip[0] - p[0]) * f, p[1] + (tip[1] - p[1]) * f + 0.12 * s, p[2] + (tip[2] - p[2]) * f];
      const f = 0.3 + r() * 0.25, c = mid(a, f), d = mid(b, f);
      m.set(scalec(col, 0.8 + r() * 0.5), MAT.plain); m.ao = 0.6 + t * 0.4; m.quad(a, b, d, c);
      m.set('#dfe8f2', MAT.snow); m.ao = 0.8 + t * 0.2; m.tri(c, d, tip);
      if (det) { m.set(scalec(col, 0.5), MAT.plain); m.tri(b, a, [x, yy + 0.3 * s, z]); }
    }
  }
  m.ao = 1;
}

// value noise for ridgelines
function noise1(r) { const g = Array.from({ length: 512 }, r); return x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return g[i & 511] * (1 - u) + g[(i + 1) & 511] * u; }; }
function range(m, r, x0, x1, z, y0, H, depth, step, rockC) {
  // a heightfield ridge running along x
  const n1 = noise1(r), n2 = noise1(r), n3 = noise1(r), rows = 12;
  const ridge = x => { let h = 0, a = 1, f = 1 / (H * 2.4), tot = 0; for (let o = 0; o < 4; o++) { const v = 1 - Math.abs(n1(x * f + o * 31.7) * 2 - 1); h += v * v * a; tot += a; a *= 0.5; f *= 2.1; } return h / tot; };
  const cols = Math.ceil((x1 - x0) / step), P = [];
  for (let i = 0; i <= cols; i++) {
    const col = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, x = x0 + i * step + (j % 2) * step * 0.5;
      const prof = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) ** 1.6 * (t > 0.8 ? 1 - (t - 0.8) * 2 : 1);
      const gully = n2(x / (H * 0.35) + t * 1.5) * 0.6 + n3(x / (H * 0.13) + t * 3) * 0.25;
      col.push([x, y0 + H * (0.2 + ridge(x) * 1.6) * prof * (0.75 + gully * 0.5), z + depth * (1 - t) - depth * 0.3 + (gully - 0.4) * depth * 0.3]);
    }
    P.push(col);
  }
  // smooth normals, snow laid down per vertex by slope and height
  const rc = scalec(rockC, 1), sc = [228, 236, 246], base = m.n;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const p = P[i][j], a = P[Math.max(0, i - 1)][j], b = P[Math.min(cols, i + 1)][j], c = P[i][Math.max(0, j - 1)], d = P[i][Math.min(rows, j + 1)];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const s = Math.max(0, Math.min(1, (ny - 0.62) * 3.5 + ((p[1] - y0) / H - 0.45) * 1.8 + (n3(p[0] / 9 + j * 3.3) - 0.5) * 1.6));
    m.set(mixc(rc, sc, s), MAT.plain); m.v(p[0], p[1], p[2], nx, ny, nz);
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = base + i * (rows + 1) + j, b = a + rows + 1; m.idx.push(a, b, b + 1, a, b + 1, a + 1); }
}
function rock(m, r, x, y, z, sx, sy, sz, col = '#4a5058') {
  m.set(col, MAT.stone); m.at(x, y, z, r() * 3, 1, (r() - 0.5) * 0.4); m.ball(0, 0, 0, sx, sy, sz, 7, 4, true); m.ball(sx * 0.5, -sy * 0.2, sz * 0.3, sx * 0.6, sy * 0.7, sz * 0.7, 6, 4, true); m.pop();
}

export function buildCitadel(L, det, seed) {
  const r = rng(seed + 303), C = new Chunks(48), out = { chunks: C, lights: [], glows: [], dyn: [], env: citadelEnv(), backdrop: [], beacons: [] };
  const ground = profile(L);
  const inside = x => L.zones.some(z => (z.k === 'hall' || z.k === 'lab' || z.k === 'core') && x >= z.x0 && x < z.x1);
  const CON = '#7a7e84', DARK = '#1a1d22';
  const hallZones = L.zones.filter(z => ['hall', 'lab', 'core'].includes(z.k));
  const hx0 = Math.min(...hallZones.map(z => z.x0)), hx1 = Math.max(...hallZones.map(z => z.x1));

  for (const b of L.boxes) {
    if (b.grp !== undefined) continue;
    const m = C.at((b.x0 + b.x1) / 2);
    if (b.m === 'snow') {
      for (let x = b.x0; x < b.x1; x += 16) {
        const e = Math.min(b.x1, x + 16), mm = C.at(x + 1);
        mm.set('#e6edf5', MAT.snow); mm.top(x, -14, e, 4, b.y1);
        mm.quad([x, b.y1 - 1.2, 6], [e, b.y1 - 1.2, 6], [e, b.y1, 4], [x, b.y1, 4]);
        mm.set('#4e555e', MAT.stone); mm.quad([x, b.y1 - 40, 7], [e, b.y1 - 40, 7], [e, b.y1 - 1.2, 6], [x, b.y1 - 1.2, 6], [0, 0.1, 1], [0.4, 0.4, 1, 1]);
        if (det) for (let k = x + 2; k < e - 1; k += r.range(3, 7)) rock(mm, r, k, b.y1 - r.range(2, 6), 6.2, r.range(1.5, 3), r.range(1.5, 3), 1.2);
      }
      m.set('#4e555e', MAT.stone); m.box(b.x0, b.y0 - 20, -14, b.x1, b.y1 - 0.01, 4, 'tfbd', 0.4);
    } else if (b.m === 'concrete') {
      const isFloor = b.y0 < -20, inn = inside((b.x0 + b.x1) / 2) || (b.x0 >= hx0 - 0.1 && b.x1 <= hx1 + 2.1);
      if (inn) {
        const y0 = Math.max(b.y0, b.y1 - (isFloor ? 30 : 40)), y1 = isFloor ? b.y1 : Math.min(b.y1, b.y0 + 14);
        m.set(CON, MAT.concrete); m.box(b.x0, y0, -5, b.x1, y1, 2.6, 'fb');
        m.set(DARK, MAT.concrete); m.rect(b.x0, y0, b.x1, y1, 2.6);
        m.set('#8a7440', MAT.plain, 0.1); if (isFloor) m.rect(b.x0, y1 - 0.12, b.x1, y1, 2.61); else if (b.y1 - b.y0 > 20) m.rect(b.x0, y0, b.x1, y0 + 0.1, 2.61);
      } else {
        m.set(CON, MAT.concrete); m.box(b.x0, Math.max(b.y0, -30), -8, b.x1, b.y1, 3.2, 'bd', 0.6);
        if (isFloor && b.y1 > 5) { // rampart face details
          for (let x = b.x0 + 1; x < b.x1 - 1; x += 3) { m.set(scalec(CON, 0.9), MAT.concrete); m.box(x, b.y1, -8, x + 1.6, b.y1 + 1.2, -7.2, 'd'); }
          for (let x = b.x0 + 3; x < b.x1 - 3; x += 6) { m.set('#ffb060', MAT.glow, 1.5); m.rect(x, b.y1 - 3, x + 2.5, b.y1 - 2.6, 3.22); }
          m.set(scalec(CON, 0.8), MAT.concrete); for (let x = b.x0; x < b.x1; x += 6.5) m.box(x, -10, 3.2, x + 1, b.y1 - 0.5, 3.8, 'bd');
        }
      }
    } else if (b.m === 'rock') {
      if (b.y1 - b.y0 < 3) { rock(m, r, (b.x0 + b.x1) / 2, b.y0 + 0.5, -0.2, 1.7, 1.1, 1.5); m.set('#e6edf5', MAT.snow); m.ball((b.x0 + b.x1) / 2, b.y1 - 0.15, -0.2, 1.3, 0.3, 1.1, 7, 4); }
      else {
        // a rock arch: its crown spans the path and its far pier roots it in the slope
        m.set('#5c636c', MAT.stone); m.prism([[b.x0 - 1, b.y0 + 1], [b.x0 + 1, b.y0 - 0.3], [b.x1 - 0.5, b.y0], [b.x1 + 1.5, b.y0 + 2], [b.x1 + 3, b.y0 + 30], [b.x0 - 4, b.y0 + 30]], -14, 3);
        m.set('#4e555e', MAT.stone); m.prism([[b.x0 - 5, b.y0 - 15], [b.x1 + 5, b.y0 - 15], [b.x1 + 2.5, b.y0 - 4], [b.x1 + 2, b.y0 + 3], [b.x0 - 2, b.y0 + 3], [b.x0 - 2.5, b.y0 - 5]], -14, -6.5);
        for (let i = 0; i < 6; i++) { rock(m, r, b.x0 - 1 + r() * 7, b.y0 - 13 + i * 2.6, -6.8, 3.2, 2.2, 1.2); rock(m, r, b.x0 + r() * 5, b.y0 + 1.2 + i * 2.5, 2.6, 2.5, 1.8, 1.2, '#6a717a'); }
        m.set('#e6edf5', MAT.snow); for (let i = 0; i < 5; i++) m.ball(b.x0 - 2 + r() * 9, b.y0 - 11 + i * 3, -6.6, 2.2, 0.4, 1.1, 7, 4);
      }
    } else if (b.m === 'catwalk') {
      m.set('#3a4048', MAT.metal); m.box(b.x0, b.y0, -2.5, b.x1, b.y1, 1.3);
      m.set('#d8a020'); m.box(b.x0, b.y1 - 0.1, 1.3, b.x1, b.y1, 1.33);
      m.set('#3a4048', MAT.metal); m.box(b.x0, b.y1 + 1, -2.5, b.x1, b.y1 + 1.06, -2.44);
      for (let x = b.x0; x <= b.x1 + 0.01; x += (b.x1 - b.x0) / 4) m.box(x - 0.03, b.y1, -2.5, x + 0.03, b.y1 + 1, -2.44);
      const g = ground(b.x0 + 0.5) ?? b.y0 - 3;
      for (const x of [b.x0 + 0.3, b.x1 - 0.3]) m.box(x - 0.1, g, -2.4, x + 0.1, b.y0, -2.2);
    } else if (b.m === 'edge') {
      for (let i = 0; i < 8; i++) rock(m, r, b.x1 - 4 - r() * 6, i * 4 - 2, -4 + r() * 6, 6, 5, 6);
    }
  }

  // ---- outdoor dressing
  for (const z of L.zones) {
    if (z.k === 'slope' || z.k === 'cliff') {
      for (let x = z.x0 + 3; x < z.x1 - 3; x += r.range(3, 7) * (det ? 1 : 1.8) * (z.k === 'cliff' ? 1.8 : 1)) {
        if (L.zones.some(q => q.k === 'bunker' && x > q.x0 - 3 && x < q.x1 + 2)) continue;
        const m = C.at(x), zz = r.range(-13.5, -7.5);
        if (r() < 0.75) pine(m, r, x, z.y0, zz, r.range(0.7, 1.5), det); else rock(m, r, x, z.y0, zz, r.range(1, 2.5), r.range(0.8, 1.8), 1.5);
      }
      // marker poles with lamps along the path
      for (let x = z.x0 + 8; x < z.x1 - 2; x += 16) {
        const m = C.at(x); m.set('#c83a20'); m.cyl(x, z.y0, -3.5, 0.06, 0.05, 3, 5); m.set('#ffb060', MAT.glow, 4); m.ball(x, z.y0 + 3.1, -3.5, 0.14);
        out.glows.push([x, z.y0 + 3.1, -3.4, 1.6, 1, 0.55, 0.2, 0.5]);
      }
      // snow banks rising behind
      const m = C.at(z.x0, 1);
      m.set('#dfe7f0', MAT.snow);
      for (let x = z.x0; x < z.x1; x += 10) { const e = Math.min(z.x1, x + 10); m.quad([x, z.y0 - 0.1, -14], [e, z.y0 - 0.1, -14], [e, z.y0 + 5 + Math.sin(e * 0.11) * 3, -30], [x, z.y0 + 5 + Math.sin(x * 0.11) * 3, -30]); }
    }
    if (z.k === 'chasm') { const m = C.at(z.x0); m.set('#7ab0d8', MAT.ice); m.box(z.x0 - 0.1, z.y0 - 20, -14, z.x0 + 0.3, z.y1 - 0.5, 4); m.box(z.x1 - 0.3, z.y0 - 20, -14, z.x1 + 0.1, z.y1 - 2.5, 4); out.glows.push([(z.x0 + z.x1) / 2, z.y1 - 9, -2, 9, 0.2, 0.5, 0.9, 0.35]); }
    if (z.k === 'bunker') { const m = C.at(z.x0); m.set('#55595f', MAT.concrete); m.rect(z.x0 - 1, z.y0, z.x1, z.y1, -4); out.lights.push([(z.x0 + z.x1) / 2, z.y1 - 0.8, 0, 9, 1.8, 1.3, 0.8]); }
  }

  // ---- interiors
  for (const z of hallZones) {
    const m = C.at((z.x0 + z.x1) / 2), h = z.y1 - z.y0;
    m.aoFn = (x, y) => 0.35 + 0.65 * Math.min(1, Math.min(y - z.y0, z.y1 - y) / 3.5);
    m.set(z.k === 'lab' ? '#66707a' : z.k === 'core' ? '#4a4e56' : '#62666c', MAT.concrete); m.grid(z.x0, z.y0, z.x1 + (z.k === 'core' ? 2 : 0), z.y1, -5, det ? 2 : 5); m.aoFn = null;
    for (let x = z.x0 + 0.5; x < z.x1 - 1; x += 6) {
      m.set('#55595f', MAT.concrete); m.box(x, z.y0, -5, x + 0.9, z.y1, -4.3, 'btd'); m.box(x, z.y1 - 0.8, -5, x + 0.9, z.y1, 2.6, 'tb');
    }
    // pipes
    m.set('#3a3e44', MAT.plain); for (const [y, rr] of [[z.y1 - 1.6, 0.18], [z.y1 - 2.1, 0.1]]) { m.at(z.x0, y, -4.1, 0, 1, -Math.PI / 2); m.cyl(0, 0, 0, rr, rr, z.x1 - z.x0, 6, false); m.pop(); }
    for (let x = z.x0 + 3.9; x < z.x1 - 2; x += 6) {
      const i = Math.round((x - z.x0) / 6);
      if (z.k === 'hall') {
        if (i % 2) { m.set('#7c9cc4', MAT.glow, 0.8); m.rect(x - 1.8, z.y0 + 3.5, x + 1.8, z.y0 + 6.5, -4.97); m.set('#b0c4dc', MAT.glow, 0.8); m.tri([x - 1.8, z.y0 + 3.5, -4.96], [x + 0.6, z.y0 + 3.5, -4.96], [x - 0.7, z.y0 + 5.2, -4.96], [0, 0, 1]); m.tri([x - 0.4, z.y0 + 3.5, -4.955], [x + 1.8, z.y0 + 3.5, -4.955], [x + 1.0, z.y0 + 4.7, -4.955], [0, 0, 1]); m.set('#24282e', MAT.plain); for (let k = -1; k <= 1; k++) m.box(x + k * 1.2 - 0.06, z.y0 + 3.5, -5, x + k * 1.2 + 0.06, z.y0 + 6.5, -4.85); m.box(x - 1.9, z.y0 + 3.35, -5, x + 1.9, z.y0 + 3.5, -4.7); (out.shafts ||= []).push([x, z.y0 + 5, -5, 3.6, 3]); }
        else if (i % 4 === 0) { m.set('#39423e', MAT.plain); for (let k = 0; k < 4; k++) { m.box(x - 2 + k, z.y0, -4.9, x - 1.08 + k, z.y0 + 2.2, -4.3, 'bd'); } m.set('#15181a'); for (let k = 0; k < 4; k++) for (let v = 0; v < 3; v++) m.rect(x - 1.8 + k, z.y0 + 1.7 + v * 0.12, x - 1.3 + k, z.y0 + 1.75 + v * 0.12, -4.29);
          m.set('#5a2a24', MAT.plain); m.rect(x - 2.4, z.y0 + 2.9, x + 2.4, z.y0 + 3.15, -4.97); }
        else { // blast door and supply crates
          m.set('#2e3238', MAT.plain); m.box(x - 1.6, z.y0, -5, x + 1.6, z.y0 + 3.6, -4.7, 'bd'); m.set('#4c525a', MAT.plain); m.box(x - 1.3, z.y0, -4.7, x - 0.03, z.y0 + 3.3, -4.6, 'bd'); m.box(x + 0.03, z.y0, -4.7, x + 1.3, z.y0 + 3.3, -4.6, 'bd');
          m.set('#ff5020', MAT.glow, 3); m.box(x - 0.3, z.y0 + 3.8, -5, x + 0.3, z.y0 + 4.0, -4.8);
          m.set('#4e4a3a', MAT.wood); m.box(x + 1.5, z.y0, -4.4, x + 2.6, z.y0 + 1.1, -3.3, 'd'); m.box(x + 1.7, z.y0 + 1.1, -4.3, x + 2.5, z.y0 + 1.8, -3.5, 'd');
        }
      } else if (z.k === 'lab') {
        m.set('#70c8c0', MAT.glass, 0.9); m.cyl(x - 1, z.y0 + 0.4, -3.8, 0.6, 0.6, 2.6, 10); m.set('#30343a', MAT.metal); m.cyl(x - 1, z.y0, -3.8, 0.75, 0.75, 0.4, 10); m.cyl(x - 1, z.y0 + 3, -3.8, 0.75, 0.6, 0.4, 10);
        m.set('#d0d4d8', MAT.plain); m.box(x + 0.2, z.y0, -4.6, x + 2.2, z.y0 + 1, -3.6, 'd'); m.set('#60ffd0', MAT.glow, 2); m.rect(x + 0.6, z.y0 + 1.3, x + 1.8, z.y0 + 2.1, -4.5);
      }
      if (z.k !== 'core') {
        if (i % 2 === 0) { m.set(z.k === 'lab' ? '#c8fff4' : '#ffe8c8', MAT.glow, 3); m.box(x - 1, z.y1 - 0.95, -1.5, x + 1, z.y1 - 0.85, -1.1); }
        if (i % 2 === 0) out.lights.push(z.k === 'lab' ? [x, z.y1 - 3, -0.5, 13, 0.8, 1.5, 1.5] : [x, z.y1 - 3, -0.5, 13, 1.9, 1.45, 1.0]);
        else if (z.k === 'hall') out.lights.push([x, z.y0 + 4.5, -3, 9, 0.5, 0.75, 1.2]);
      }
    }
    if (z.k === 'core') {
      const cx = (z.x0 + z.x1) / 2, cy = z.y0 + 7.5;
      // a monumental round vault door behind the three reliquaries
      m.at(cx, cy, -5, 0, 1, 0, Math.PI / 2);
      m.set('#2c3036', MAT.concrete); m.cyl(0, 0, 0, 7.6, 7.3, 0.5, 40);
      m.set('#3c4048', MAT.metal); m.cyl(0, 0.5, 0, 6.6, 6.4, 0.35, 40);
      m.set('#33373e', MAT.metal); m.cyl(0, 0.85, 0, 5.6, 5.5, 0.2, 40);
      m.set('#44484f', MAT.plain); m.cyl(0, 1.05, 0, 4.6, 4.4, 0.15, 40);
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; m.set('#8a8f98', MAT.metal); m.cyl(Math.cos(a) * 6.0, 0.85, Math.sin(a) * 6.0, 0.22, 0.18, 0.2, 6); }
      m.set('#ffb860', MAT.glow, 2.2); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, b = a + 0.1; m.beam([Math.cos(a) * 6.95, 0.52, Math.sin(a) * 6.95], [Math.cos(b) * 6.95, 0.52, Math.sin(b) * 6.95], 0.12, 0.05); }
      m.pop();
      out.vaultWheel = { x: cx, y: cy, z: -3.75 };
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = cx + s * (11 + k * 4); m.set('#3e424a', MAT.concrete); m.box(x - 0.8, z.y0, -5, x + 0.8, z.y1, -3.6, 'btd'); m.set('#ff4030', MAT.glow, 1.8); m.rect(x - 0.05, z.y0 + 4.5, x + 0.05, z.y1 - 2, -3.58); }
      out.lights.push([cx, cy - 2, 1.5, 24, 2.0, 1.5, 1.0], [cx - 15, z.y0 + 6, -1, 14, 1.4, 0.35, 0.3], [cx + 15, z.y0 + 6, -1, 14, 1.4, 0.35, 0.3]);
    }
  }
  // the fortress mass above and behind the halls: this is the landmark seen from the approach
  {
    const m = C.at(hx0 + 10, 1), y = hallZones[0].y0;
    m.set('#7e838a', MAT.concrete);
    m.box(hx0 - 2, y + 10, -30, hx0 + 30, y + 34, -5, 'd'); m.prism([[hx0 - 8, y], [hx0, y], [hx0, y + 30], [hx0 - 8, y + 10]], -30, -8.5);
    m.box(hx0 + 6, y + 34, -26, hx0 + 22, y + 52, -10, 'd'); m.box(hx0 + 3, y + 52, -28, hx0 + 25, y + 58, -8);
    m.set('#ffb060', MAT.glow, 2.2); m.rect(hx0 + 4, y + 54, hx0 + 24, y + 56, -7.98);
    for (let i = 0; i < 4; i++) m.rect(hx0 + 2 + i * 7, y + 26, hx0 + 6 + i * 7, y + 27.2, -4.98);
    m.quad([hx0 + 2.98, y + 54, -26], [hx0 + 2.98, y + 54, -10], [hx0 + 2.98, y + 56, -10], [hx0 + 2.98, y + 56, -26]);
    m.set('#30343a', MAT.metal); m.cyl(hx0 + 14, y + 58, -18, 0.4, 0.1, 18, 5);
    out.beacons.push([hx0 + 14, y + 76, -18]);
    for (let x = hx0 + 30; x < hx1; x += 30) { const mm = C.at(x + 1, 1), hh = r.range(22, 40); mm.set(scalec('#7e838a', r.range(0.85, 1.05)), MAT.concrete); mm.box(x, y, -34, x + 30, y + hh, -6, 'd'); mm.set('#ffb060', MAT.glow, 1.6); for (let k = 0; k < 4; k++) if (r() < 0.6) mm.rect(x + 3 + k * 7, y + hh - 5, x + 7 + k * 7, y + hh - 4, -5.98); }
  }

  // ---- mountain backdrop
  const far = new Mesh(30000), X0 = L.bounds.x0 - 700, X1 = L.bounds.x1 + 700;
  range(far, r, X0 - 300, X1 + 300, -750, -80, 300, 300, det ? 16 : 36, '#59637a');
  range(far, r, X0, X1, -420, -60, 150, 180, det ? 10 : 24, '#4a5262');
  range(far, r, X0 + 300, X1 - 300, -230, -45, 60, 90, det ? 8 : 18, '#434a56');
  far.set('#cfd9e6', MAT.snow); far.top(X0 - 800, -2000, X1 + 800, -30, -28);
  out.backdrop.push(far);
  for (let x = L.bounds.x0 - 150; x < L.bounds.x1 + 150; x += det ? 5 : 10) {
    const m = C.at(x, 2), z = r.range(-110, -45), y = -28 + 0;
    const hill = Math.sin(x * 0.02) * 8 + 14;
    pine(m, r, x + r() * 4, y + hill * 0.9 - 2, z, r.range(1.6, 2.8), 0);
  }
  for (let x = L.bounds.x0 - 200; x < L.bounds.x1 + 200; x += 20) {
    const m = C.at(x, 2), f = v => -28 + (Math.sin(v * 0.02) * 8 + 14);
    m.set('#dfe7f0', MAT.snow);
    m.quad([x, -28, -30], [x + 20, -28, -30], [x + 20, f(x + 20), -60], [x, f(x), -60]);
    m.quad([x, f(x), -60], [x + 20, f(x + 20), -60], [x + 20, f(x + 20) - 2, -115], [x, f(x) - 2, -115]);
    m.quad([x, f(x) - 2, -115], [x + 20, f(x + 20) - 2, -115], [x + 20, -28, -160], [x, -28, -160]);
  }

  for (const g of L.groups) {
    const bs = L.boxes.filter(b => b.grp === g.id);
    if (g.kind === 'fold') out.dyn.push(foldPiece(g, bs, r, det, { stone: '#4c535c', trim: '#8a6c34', mat: MAT.concrete, glow: '#ffb040' }));
    else if (g.kind === 'brittle') {
      const b = bs[0], m = new Mesh(500);
      // a plug of faceted glacier ice, split by a glowing fault
      m.set('#3f7fae', MAT.ice); m.prism([[b.x0 - 0.2, b.y0], [b.x1 + 0.2, b.y0], [b.x1, b.y0 + 6], [b.x1 + 0.3, b.y1 + 0.5], [b.x0 - 0.2, b.y1 + 0.5], [b.x0 + 0.1, b.y0 + 8]], -6.2, 1.4);
      for (let i = 0; i < (det ? 16 : 8); i++) {
        const x = b.x0 - 0.3 + r() * 3.6, z = -5.5 + r() * 7.2, up = i % 3 !== 0, len = r.range(3, 8), rad = r.range(0.6, 1.3);
        m.set(mixc('#4a8fc0', '#a8d8f4', r()), MAT.ice);
        m.at(x, up ? b.y0 - 0.3 + (i > 9 ? r() * 6 : 0) : b.y1 + 0.4, z, r() * 3, 1, (up ? 0 : Math.PI) + (r() - 0.5) * 0.35);
        m.cyl(0, 0, 0, rad, rad * 0.7, len * 0.6, 5, false, true); m.cyl(0, len * 0.6, 0, rad * 0.7, 0, len * 0.4, 5, false, true); m.pop();
      }
      m.set('#ffe0a0', MAT.glow, 2); let px = b.x0 + 1.5, py = b.y0 + 1; for (let i = 0; i < 7; i++) { const nx = b.x0 + 0.6 + r() * 1.8, ny = py + 1.3; m.beam([px, py, 3.1], [nx, ny, 3.1], 0.08, 0.05); px = nx; py = ny; }
      out.dyn.push({ g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true, shatter: b });
    } else if (g.kind === 'shake') {
      const b = bs[0], m = new Mesh(400), w = b.x1 - b.x0;
      m.set('#9cccec', MAT.ice); m.prism([[0, -0.1], [1, -1.6], [w * 0.4, -2.6], [w * 0.7, -1.5], [w, -0.6], [w, 0], [0, 0]], -2.5, 2);
      m.set('#eef4fa', MAT.snow); m.box(0, -0.12, -2.55, w, 0.02, 2.05);
      const M = new Float32Array(16);
      // stands upright on the far lip until the quake fells it
      out.dyn.push({ g: g.id, dur: 1.1, always: true, parts: [{ mesh: m, pose: t => { const e = t * t; const a = -Math.PI / 2 * (1 - e) * 0.92; const c = Math.cos(a), s = Math.sin(a); return mat(b.x1 - c * w, b.y1 - s * w, 0, a, 0, 0, 1, 1, 1, M); } }] });
    } else if (g.kind === 'postern' || g.kind === 'escape') {
      const b = bs[0], m = new Mesh(100);
      m.set('#4a5058', MAT.metal); m.box(b.x0, b.y0, -4, b.x1, b.y1, 2.4); m.set(g.kind === 'escape' ? '#ff4030' : '#ffb030', MAT.glow, 2.5);
      for (let y = b.y0 + 0.5; y < b.y1; y += 1.2) { m.rect(b.x0 + 0.2, y, b.x1 - 0.2, y + 0.15, 2.42); m.box(b.x0 - 0.03, y, -3, b.x0, y + 0.15, 2); }
      out.dyn.push({ g: g.id, parts: [{ mesh: m, pose: t => (t > 0.5 ? I4 : null) }], dur: 0.01, toggle: true, shatter: b });
    } else out.dyn.push(plainGroup(g, bs, { veil: '#6c7076' }));
  }
  return out;
}
const I4 = mat(0, 0, 0);

export function wheelMesh() {
  const m = new Mesh(800);
  m.set('#2a2d33', MAT.metal);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39; m.beam([Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.1], [Math.cos(a) * 5.3, Math.sin(a) * 5.3, 0.1], 0.4, 0.25); }
  m.set('#9a7a44', MAT.metal);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2; m.beam([Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.45], [Math.cos(b) * 2.6, Math.sin(b) * 2.6, 0.45], 0.22); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; m.beam([0, 0, 0.45], [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0.45], 0.2); }
  m.at(0, 0, 0, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, 1.0, 0.8, 0.7, 20); m.set('#ffcf80', MAT.glow, 2); m.cyl(0, 0.7, 0, 0.35, 0.35, 0.03, 16); m.pop();
  return m;
}

// ------------------------------------------------------------------ limbo
export function limboEnv() {
  return {
    skyTop: [0.07, 0.11, 0.19], skyMid: [0.30, 0.32, 0.38], skyHor: [0.95, 0.62, 0.38],
    sunDir: norm([0.45, 0.22, -0.86]), sunCol: [2.6, 1.7, 1.05], sunGlow: [0.9, 0.48, 0.22], sunSize: 0.0012,
    ambSky: [0.24, 0.27, 0.34], ambGround: [0.16, 0.12, 0.10],
    fogCol: [0.42, 0.39, 0.40], fogSun: [0.7, 0.36, 0.14], fog: [0.0032, 0.003, 30, 0.88],
    cloud: 0.5, cloudCol: [0.36, 0.33, 0.36], below: [0.3, 0.28, 0.28],
    misc: [0.6, 0.05, 0, 1], envRefl: 1, shadowR: 26, fgDark: 0.4,
    post: { exposure: 1.05, bloom: 0.12, sat: 0.9, vig: 0.55, contrast: 0.4, lift: [0.015, 0.012, 0.015], gain: [1.04, 1.0, 0.95] },
  };
}
export function towerMesh(r, w, h, d) {
  const m = new Mesh(600), col = mixc('#b8b0a4', '#8a847c', r());
  // stacked, slightly slipped slabs like an eroding cliff of flats
  let y = 0;
  while (y < h) {
    const sh = Math.min(h - y, r.range(8, 22)), ox = (r() - 0.5) * 1.5, ww = w * (1 - (y / h) * 0.25);
    m.set(scalec(col, 0.9 + r() * 0.15), MAT.tower, 0, r.int(0, 255)); m.box(-ww / 2 + ox, y, -d / 2, ww / 2 + ox, y + sh, d / 2, 'd', 0.8);
    m.set(scalec(col, 0.8), MAT.concrete); m.box(-ww / 2 + ox - 0.4, y + sh - 0.6, -d / 2 - 0.4, ww / 2 + ox + 0.4, y + sh, d / 2 + 0.4);
    y += sh;
  }
  return m;
}
export function buildLimbo(L, det) {
  const r = rng(77), C = new Chunks(60), out = { chunks: C, lights: [], glows: [], dyn: [], env: limboEnv(), backdrop: [], towers: [] };
  for (const b of L.boxes) {
    const m = C.at(Math.max(0, (b.x0 + b.x1) / 2));
    if (b.m === 'sand') { m.set('#a89880', MAT.snow); m.top(-80, -12, b.x1, 8, 0); m.quad([-80, -6, -30], [b.x1, -6, -30], [b.x1, 0, -12], [-80, 0, -12]); m.set('#8a7c68', MAT.stone); m.box(-80, -30, -12, b.x1, -0.01, 8, 'tb'); }
    else if (b.m === 'ruin') {
      m.set('#a39c90', MAT.tower, 0, b.x0 | 0); m.box(b.x0, -30, -5, b.x1, b.y1 - 0.5, 3, 'td');
      m.set('#b5ad9f', MAT.concrete); m.box(b.x0 - 0.1, b.y1 - 0.5, -5.1, b.x1 + 0.1, b.y1, 3.1);
      for (let i = 0; i < 4; i++) { m.at(b.x0 + r() * (b.x1 - b.x0), b.y1, -3.5 - r(), r() * 3, 1, (r() - 0.5) * 0.5); m.set('#9a9286', MAT.concrete); m.cbox(0, 0.3, 0, r.range(0.8, 2), r.range(0.5, 1.5), 1); m.pop(); }
      m.set('#3a3430', MAT.metal); for (let i = 0; i < 5; i++) { const x = b.x0 + r() * (b.x1 - b.x0); m.beam([x, b.y1, -4.5], [x + (r() - 0.5), b.y1 + r.range(1, 3), -4.5], 0.05); }
    }
  }
  const sea = new Mesh(64); sea.set('#3a4a50', MAT.water); sea.top(-1500, -1500, 1500, 60, -5); out.backdrop.push(sea);
  for (let i = 0; i < (det ? 46 : 24); i++) {
    const z = -r.range(90, 520), x = 40 + r.range(-260, 300) * (0.6 + -z / 250), w = r.range(16, 34), h = r.range(60, 200) * (Math.abs(x - 40 - (-z) * 0.52) < 60 ? 0.45 : 1);
    out.towers.push({ mesh: towerMesh(r, w, h, w * r.range(0.6, 1.2)), x, y: -8, z, lean: (r() - 0.5) * 0.12, fall: i % 6 === 0 ? (r() < 0.5 ? -1 : 1) : 0, ph: r() * 10 });
  }
  out.towers.push({ mesh: towerMesh(r, 16, 60, 14), x: -22, y: -2, z: -8, lean: 0.03, fall: 0, ph: 0 });
  return out;
}
