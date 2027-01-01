// The fixed street plan of Kesarabad. Pure data and queries, no rendering.
import { rng, clamp, Grid } from './util.js';

export const XS = [-330, -222, -112, 0, 118, 226, 334];
export const ZS = [-318, -212, -104, 0, 108, 214, 322];
// Half widths of each north-south (column) and east-west (row) road.
const XW = [8.5, 6.5, 6, 9, 6, 7, 7.5];
const ZW = [7, 6.5, 6, 9, 6, 6.5, 7.5];
export const WALK = 4; // pavement width
export const SEA_X = -372;
export const BOUNDS = { x0: -366, x1: 392, z0: -376, z1: 380 };
export const CHOWK = { x: 0, z: 0, island: 11, ring: 27 };

export const DISTRICTS = {
  sea: { name: 'Sea Face', color: '#3fb6c9' },
  film: { name: 'Filmi Nagar', color: '#e0569b' },
  tech: { name: 'Cyber Chowk', color: '#6f8cff' },
  colony: { name: 'Gulmohar Colony', color: '#e88a4a' },
  bazaar: { name: 'Purana Bazaar', color: '#f2b632' },
  station: { name: 'Station Road', color: '#c9604a' },
  maidan: { name: 'Azad Maidan', color: '#6dbb5a' },
  transport: { name: 'Transport Nagar', color: '#b08a5a' },
};

const PLAN = [
  ['sea', 'film', 'film', 'tech', 'tech', 'tech'],
  ['sea', 'film', 'colony', 'tech', 'tech', 'colony'],
  ['sea', 'colony', 'bazaar', 'bazaar', 'station', 'station'],
  ['sea', 'maidan', 'bazaar', 'bazaar', 'station', 'station'],
  ['sea', 'colony', 'bazaar', 'colony', 'transport', 'transport'],
  ['fort', 'colony', 'colony', 'transport', 'transport', 'transport'],
];

// Hand-placed open or landmark blocks.
const SPECIAL = {
  '1,0': 'studio',
  '4,0': 'towers',
  '3,1': 'park',
  '1,3': 'maidan',
  '2,3': 'market',
  '4,2': 'station',
  '0,5': 'fort',
  '2,5': 'gaushala',
  '4,4': 'towyard',
  '5,5': 'dhaba',
  '3,3': 'haveli',
  '1,1': 'wedding',
  '5,1': 'works',
};

// Removed segments open up superblocks: ['v', i, j] joins (i,j)-(i,j+1); ['h', i, j] joins (i,j)-(i+1,j).
const REMOVED = new Set(['v5,2']);

export function districtAt(x, z) {
  let i = 0, j = 0;
  while (i < 5 && x > XS[i + 1]) i++;
  while (j < 5 && z > ZS[j + 1]) j++;
  const d = PLAN[j][i];
  return d === 'fort' ? 'sea' : d;
}

function build() {
  const R = rng(1947);
  const nodes = [], edges = [], blocks = [], solids = [], props = [], ramps = [], galis = [], spots = {};
  const nodeAt = (i, j) => nodes[j * 7 + i];
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      const n = { id: nodes.length, i, j, x: XS[i], z: ZS[j], edges: [], rx: XW[i], rz: ZW[j], chowk: i === 3 && j === 3 };
      n.signal = !n.chowk && (XW[i] >= 7 || ZW[j] >= 7) && (i + j) % 2 === 1 && i > 0 && i < 6 && j > 0 && j < 6;
      n.phase = R() * 20;
      nodes.push(n);
    }
  const addEdge = (a, b, w, axis) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const e = { id: edges.length, a, b, w, len, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, axis };
    const trim = (n) => (n.chowk ? CHOWK.ring - 2 : (axis === 'x' ? n.rx : n.rz) + 1.5);
    e.t0 = trim(a); e.t1 = trim(b);
    e.mx = (a.x + b.x) / 2; e.mz = (a.z + b.z) / 2;
    e.district = districtAt(e.mx + (axis === 'z' ? 10 : 0), e.mz + (axis === 'x' ? 10 : 0));
    e.busy = { bazaar: 1.5, station: 1.4, tech: 1.15, sea: 1, colony: 0.9, film: 0.9, maidan: 1, transport: 1 }[e.district];
    edges.push(e); a.edges.push(e); b.edges.push(e);
    return e;
  };
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      if (i < 6 && !REMOVED.has(`h${i},${j}`)) addEdge(nodeAt(i, j), nodeAt(i + 1, j), ZW[j], 'x');
      if (j < 6 && !REMOVED.has(`v${i},${j}`)) addEdge(nodeAt(i, j), nodeAt(i, j + 1), XW[i], 'z');
    }

  const solid = (x0, z0, x1, z1, h, kind = 'building', extra) => {
    const s = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), h, kind, ...extra };
    s.x = (s.x0 + s.x1) / 2; s.z = (s.z0 + s.z1) / 2; s.w = s.x1 - s.x0; s.d = s.z1 - s.z0;
    solids.push(s);
    return s;
  };
  const prop = (kind, x, z, a = 0, extra) => { const p = { kind, x, z, a, seed: R(), ...extra }; props.push(p); return p; };
  const post = (x, z, r, h, kind) => solid(x - r, z - r, x + r, z + r, h, kind, { round: r });

  // ---- blocks
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 6; i++) {
      if (i === 5 && j === 2) continue;
      const merged = i === 4 && j === 2;
      const i1 = merged ? 6 : i + 1;
      const b = {
        i, j, district: PLAN[j][i] === 'fort' ? 'sea' : PLAN[j][i], special: SPECIAL[`${i},${j}`] || null,
        x0: XS[i] + XW[i], x1: XS[i1] - XW[i1], z0: ZS[j] + ZW[j], z1: ZS[j + 1] - ZW[j + 1],
      };
      // corner cut by the chowk
      b.cut = null;
      for (const [ci, cj] of [[i, j], [i1, j], [i, j + 1], [i1, j + 1]])
        if (ci === 3 && cj === 3) b.cut = { sx: ci === i ? 1 : -1, sz: cj === j ? 1 : -1 };
      b.ix0 = b.x0 + WALK; b.ix1 = b.x1 - WALK; b.iz0 = b.z0 + WALK; b.iz1 = b.z1 - WALK;
      b.x = (b.x0 + b.x1) / 2; b.z = (b.z0 + b.z1) / 2;
      blocks.push(b);
    }

  const nearChowk = (x0, z0, x1, z1, pad = 0) => {
    const cx = clamp(0, x0, x1), cz = clamp(0, z0, z1);
    return Math.hypot(cx, cz) < CHOWK.ring + WALK + pad;
  };

  const STYLE = {
    sea: { h: [12, 24], w: [14, 22], d: [14, 18], gap: 3 },
    film: { h: [9, 20], w: [12, 20], d: [12, 16], gap: 2 },
    tech: { h: [28, 70], w: [20, 30], d: [20, 26], gap: 6 },
    colony: { h: [10, 22], w: [11, 18], d: [12, 16], gap: 1.5 },
    bazaar: { h: [8, 15], w: [7, 12], d: [11, 15], gap: 0 },
    station: { h: [10, 20], w: [10, 16], d: [12, 16], gap: 0.5 },
    transport: { h: [6, 10], w: [16, 26], d: [14, 20], gap: 3 },
    maidan: { h: [8, 12], w: [10, 14], d: [10, 12], gap: 2 },
  };

  // Fill one frontage. side: 'n' faces -z, 's' faces +z, 'w' faces -x, 'e' faces +x.
  function frontage(b, side, from, to, depth, st, inset = 0) {
    const horiz = side === 'n' || side === 's';
    let p = from;
    while (p < to - 4) {
      let w = R.range(st.w[0], st.w[1]);
      if (to - (p + w) < st.w[0] * 0.7) w = to - p;
      const d = depth * R.range(0.82, 1);
      const h = R.range(st.h[0], st.h[1]);
      let x0, x1, z0, z1;
      if (horiz) {
        x0 = p; x1 = p + w;
        if (side === 'n') { z0 = b.iz0 + inset; z1 = z0 + d; } else { z1 = b.iz1 - inset; z0 = z1 - d; }
      } else {
        z0 = p; z1 = p + w;
        if (side === 'w') { x0 = b.ix0 + inset; x1 = x0 + d; } else { x1 = b.ix1 - inset; x0 = x1 - d; }
      }
      // Pull back from the roundabout.
      let guard = 0;
      while (nearChowk(x0, z0, x1, z1, 1) && guard++ < 40) {
        if (horiz) { if (Math.abs(x0) < Math.abs(x1)) x0 += 1; else x1 -= 1; }
        else if (Math.abs(z0) < Math.abs(z1)) z0 += 1; else z1 -= 1;
      }
      if (x1 - x0 > 4 && z1 - z0 > 4)
        solid(x0, z0, x1, z1, h, 'building', { style: b.district, face: side, seed: Math.floor(R() * 1e6), shop: b.district !== 'tech' && b.district !== 'transport' });
      p += w + st.gap * R.range(0.6, 1.4);
    }
  }

  function fillBlock(b) {
    const st = STYLE[b.district];
    const W = b.ix1 - b.ix0, D = b.iz1 - b.iz0;
    const depth = Math.min(st.d[1], D / 2 - 6, W / 2 - 6);
    // A gali slices each dense block so small vehicles have a way through.
    const dense = st.gap < 2.5;
    const gw = dense ? 2.6 : 4;
    const alongZ = (b.i + b.j) % 2 === 0;
    const g = alongZ ? b.x + R.range(-12, 12) : b.z + R.range(-12, 12);
    galis.push(alongZ ? { x0: g - gw, x1: g + gw, z0: b.z0, z1: b.z1, axis: 'z', open: !dense } : { x0: b.x0, x1: b.x1, z0: g - gw, z1: g + gw, axis: 'x', open: !dense });
    const split = (side, a, c, cut) => {
      if (cut) { frontage(b, side, a, g - gw, depth, st); frontage(b, side, g + gw, c, depth, st); }
      else frontage(b, side, a, c, depth, st);
    };
    split('n', b.ix0, b.ix1, alongZ);
    split('s', b.ix0, b.ix1, alongZ);
    split('w', b.iz0 + depth + 0.01, b.iz1 - depth - 0.01, !alongZ);
    split('e', b.iz0 + depth + 0.01, b.iz1 - depth - 0.01, !alongZ);
    // Courtyard life, leaving the gali clear.
    const cx0 = b.ix0 + depth + 3, cx1 = b.ix1 - depth - 3, cz0 = b.iz0 + depth + 3, cz1 = b.iz1 - depth - 3;
    for (let k = 0; k < 12; k++) {
      const x = R.range(cx0, cx1), z = R.range(cz0, cz1);
      if (Math.abs((alongZ ? x : z) - g) < gw + 4) continue;
      if (k < 6) {
        const s = R.range(6, 10);
        const bx0 = x - s, bx1 = x + s;
        if (bx0 < cx0 || bx1 > cx1 || z - s < cz0 || z + s > cz1) continue;
        if (alongZ ? (bx0 < g + 5 && bx1 > g - 5) : (z - s < g + 5 && z + s > g - 5)) continue;
        if (solids.some((o) => o.x0 < bx1 + 2 && o.x1 > bx0 - 2 && o.z0 < z + s + 2 && o.z1 > z - s - 2)) continue;
        solid(bx0, z - s, bx1, z + s, R.range(st.h[0], st.h[1] * 1.2), 'building', { style: b.district, face: 's', seed: Math.floor(R() * 1e6), shop: false });
      } else if (!solids.some((o) => x > o.x0 - 3 && x < o.x1 + 3 && z > o.z0 - 3 && z < o.z1 + 3)) {
        tree(x, z, b.district === 'sea' ? 'palm' : R.pick(['neem', 'gulmohar', 'neem']));
      }
    }
    b.yard = { x: alongZ ? g : b.x, z: alongZ ? b.z : g };
  }

  function tree(x, z, kind = 'neem', s = 1) {
    prop(kind, x, z, R() * 6.28, { s: s * R.range(0.85, 1.2) });
    post(x, z, 0.35, 6, 'tree');
  }
  const wall = (x0, z0, x1, z1, h = 2.4, kind = 'wall', extra) => solid(x0, z0, x1, z1, h, kind, extra);
  // Perimeter wall with gaps: gaps are [side, centre, halfWidth]
  function compound(b, gaps, h, kind, inset = 0) {
    const x0 = b.ix0 + inset, x1 = b.ix1 - inset, z0 = b.iz0 + inset, z1 = b.iz1 - inset, t = 0.5;
    b.gates = gaps.map(([side, m]) => side === 'n' ? { x: m, z: z0, nx: 0, nz: -1 } : side === 's' ? { x: m, z: z1, nx: 0, nz: 1 } : side === 'w' ? { x: x0, z: m, nx: -1, nz: 0 } : { x: x1, z: m, nx: 1, nz: 0 });
    b.yardBox = { x0, x1, z0, z1 };
    const run = (side, a, c, fixed) => {
      const cuts = gaps.filter((g) => g[0] === side).sort((p, q) => p[1] - q[1]);
      let p = a;
      const seg = (u, v) => {
        if (v - u < 0.5) return;
        if (side === 'n' || side === 's') wall(u, fixed - t / 2, v, fixed + t / 2, h, kind);
        else wall(fixed - t / 2, u, fixed + t / 2, v, h, kind);
      };
      for (const [, m, hw] of cuts) { seg(p, m - hw); p = m + hw; }
      seg(p, c);
    };
    run('n', x0, x1, z0); run('s', x0, x1, z1); run('w', z0, z1, x0); run('e', z0, z1, x1);
  }
  const ramp = (x, z, a, len = 7, w = 4.5, h = 1.7, name = '') => ramps.push({ id: ramps.length, x, z, a, len, w, h, name, fx: Math.sin(a), fz: Math.cos(a) });

  for (const b of blocks) {
    const { ix0, ix1, iz0, iz1, x, z } = b;
    switch (b.special) {
      case 'studio': {
        compound(b, [['s', x, 9], ['e', z + 12, 7], ['n', x, 9]], 3.2, 'studioWall');
        solid(ix0 + 4, iz0 + 6, ix0 + 32, iz0 + 30, 13, 'stage', { label: 'STAGE 1' });
        solid(ix1 - 32, iz0 + 6, ix1 - 6, iz0 + 26, 11, 'stage', { label: 'STAGE 2' });
        prop('studioGate', x, iz1, 0);
        post(x - 9.5, iz1, 1, 9, 'post'); post(x + 9.5, iz1, 1, 9, 'post');
        prop('lightTower', ix0 + 12, iz1 - 14); post(ix0 + 12, iz1 - 14, 0.6, 10, 'post');
        prop('lightTower', ix1 - 12, iz1 - 16); post(ix1 - 12, iz1 - 16, 0.6, 10, 'post');
        solid(ix0 + 8, z + 2, ix0 + 14, z + 16, 3.2, 'vanity');
        ramp(x, z + 4, Math.PI, 8, 5, 2, 'Studio Leap');
        for (let k = 0; k < 3; k++) tree(ix1 - 8 - k * 9, iz1 - 6, 'palm');
        spots.studio = { x: x - 16, z: z + 22 };
        spots.studioGate = { x, z: b.z1 + 3 };
        break;
      }
      case 'towers': {
        solid(ix0 + 8, iz0 + 8, ix0 + 36, iz0 + 36, 96, 'building', { style: 'tech', face: 's', seed: 11, hero: 1 });
        solid(ix1 - 34, iz0 + 10, ix1 - 8, iz0 + 38, 64, 'building', { style: 'tech', face: 's', seed: 12 });
        solid(ix1 - 36, iz1 - 32, ix1 - 10, iz1 - 8, 48, 'building', { style: 'tech', face: 's', seed: 13 });
        prop('fountain', ix0 + 24, iz1 - 22); post(ix0 + 24, iz1 - 22, 5, 1, 'fountain');
        for (let k = 0; k < 5; k++) tree(ix0 + 6 + k * 9, iz1 - 5, 'palm');
        spots.towers = { x: x + 2, z: z + 4 };
        break;
      }
      case 'park': {
        b.green = true;
        prop('gazebo', x, z); post(x, z, 4, 5, 'gazebo');
        for (let k = 0; k < 22; k++) {
          const a = (k / 22) * 6.283, r = k % 2 ? 36 : 27;
          const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
          if (Math.abs(tx - x) < 6 || Math.abs(tz - z) < 6) continue;
          tree(tx, tz, k % 3 ? 'gulmohar' : 'neem');
        }
        spots.park = { x, z: z + 12 };
        break;
      }
      case 'maidan': {
        b.green = true;
        prop('pitch', x, z, 0);
        solid(ix0 + 2, z - 16, ix0 + 10, z + 16, 6, 'pavilion');
        for (let k = 0; k < 6; k++) { tree(ix0 + 8 + k * 15, iz0 + 3, 'neem'); tree(ix0 + 8 + k * 15, iz1 - 3, 'gulmohar'); }
        for (let k = 0; k < 9; k++) prop('fielder', x + R.range(-26, 30), z + R.range(-30, 30), R() * 6.28);
        spots.maidan = { x: x + 14, z: z + 6 };
        break;
      }
      case 'market': {
        // Rows of stalls around a stepped well, lanes kept open in a cross.
        const st = STYLE.bazaar;
        frontage(b, 'n', ix0, x - 5, 10, st); frontage(b, 'n', x + 5, ix1, 10, st);
        frontage(b, 'w', iz0 + 10, z - 5, 10, st); frontage(b, 'w', z + 5, iz1, 10, st);
        solid(x - 7, z - 7, x + 7, z + 7, 1.0, 'kund');
        for (let u = -1; u <= 1; u += 2)
          for (let v = -1; v <= 1; v += 2)
            for (let k = 0; k < 6; k++) {
              const sx = x + u * (14 + (k % 3) * 8), sz = z + v * (14 + Math.floor(k / 3) * 11);
              if (sx < ix0 + 14 || sz < iz0 + 14 || sx > ix1 - 3 || sz > iz1 - 3) continue;
              solid(sx - 2.2, sz - 1.6, sx + 2.2, sz + 1.6, 2.8, 'stall', { seed: Math.floor(R() * 1e6), face: v });
            }
        galis.push({ x0: x - 5, x1: x + 5, z0: b.z0, z1: z - 8, axis: 'z', open: true });
        spots.market = { x: x + 10, z: z + 10 };
        spots.marketGate = { x, z: b.z1 - 6 };
        break;
      }
      case 'station': {
        // Terminus facing south onto the main avenue; tracks run off east behind it.
        solid(ix0 + 14, iz1 - 44, ix0 + 120, iz1 - 22, 20, 'station');
        solid(ix0 + 124, iz0 + 8, ix1 - 6, iz0 + 16, 7, 'platform');
        solid(ix0 + 20, iz0 + 8, ix0 + 118, iz0 + 16, 7, 'platform');
        prop('tracks', (ix0 + ix1) / 2, iz0 + 24, 0, { len: ix1 - ix0 });
        solid(ix0 + 30, iz0 + 21, ix0 + 110, iz0 + 24.4, 4, 'train');
        solid(ix1 - 50, iz1 - 40, ix1 - 16, iz1 - 20, 12, 'building', { style: 'station', face: 's', seed: 77, shop: true });
        for (let k = 0; k < 4; k++) tree(ix0 + 5, iz1 - 8 - k * 12, 'palm');
        spots.station = { x: ix0 + 67, z: iz1 - 10 };
        break;
      }
      case 'fort': {
        compound(b, [['e', z, 7], ['n', x, 7]], 6, 'fortWall', 6);
        for (const [cx, cz] of [[ix0 + 6, iz0 + 6], [ix1 - 6, iz0 + 6], [ix0 + 6, iz1 - 6], [ix1 - 6, iz1 - 6]]) {
          prop('bastion', cx, cz); post(cx, cz, 6, 9, 'bastion');
        }
        prop('lighthouse', x - 12, z + 10); post(x - 12, z + 10, 4, 34, 'lighthouse');
        tree(x + 14, z + 18, 'palm'); tree(x + 20, z - 20, 'palm'); tree(x - 20, z - 18, 'palm');
        spots.fort = { x: x + 10, z: z - 4 };
        break;
      }
      case 'gaushala': {
        b.green = true;
        compound(b, [['n', x, 8], ['e', z, 6]], 1.3, 'fence');
        solid(ix0 + 8, iz1 - 22, ix0 + 50, iz1 - 10, 5, 'shed');
        solid(ix1 - 24, iz1 - 24, ix1 - 10, iz1 - 10, 6, 'building', { style: 'colony', face: 'n', seed: 91, shop: false });
        tree(x - 14, z - 6, 'banyan', 1.5);
        for (let k = 0; k < 6; k++) prop('hay', ix0 + 12 + k * 7, iz1 - 27 - (k % 2) * 2, R() * 3);
        prop('trough', x + 12, z + 12); 
        spots.gaushala = { x: x + 4, z: z - 8 };
        break;
      }
      case 'towyard': {
        compound(b, [['w', z, 8], ['n', x + 10, 8]], 3, 'tinWall');
        solid(ix1 - 26, iz1 - 20, ix1 - 6, iz1 - 6, 8, 'office');
        solid(ix0 + 8, iz1 - 16, ix0 + 30, iz1 - 6, 6, 'building', { style: 'transport', face: 'n', seed: 55 });
        prop('towSign', ix0, z - 12, -Math.PI / 2);
        for (let k = 0; k < 5; k++) { const cx = ix0 + 10 + k * 6; prop('clamped', cx, iz0 + 10, 0.15 * (k % 3), { k }); solid(cx - 1, iz0 + 8, cx + 1, iz0 + 12, 1.5, 'clamped'); }
        spots.towyard = { x: x + 6, z: z + 8 };
        spots.towyardGate = { x: b.x0 - 3, z };
        break;
      }
      case 'dhaba': {
        solid(ix0 + 20, iz1 - 26, ix0 + 64, iz1 - 10, 6, 'dhaba');
        for (let k = 0; k < 8; k++) prop('charpai', ix0 + 22 + (k % 4) * 10, iz1 - 34 - Math.floor(k / 4) * 7, 0.1 * k);
        tree(ix1 - 14, iz1 - 16, 'banyan', 1.3);
        tree(ix0 + 8, iz0 + 10, 'neem');
        spots.dhaba = { x, z: z - 12 };
        break;
      }
      case 'haveli': {
        const st = STYLE.bazaar;
        solid(x - 20, z - 16, x + 22, z + 18, 17, 'haveli');
        frontage(b, 's', ix0, x - 5, 10, st); frontage(b, 's', x + 5, ix1, 10, st);
        frontage(b, 'e', iz0 + 4, z - 5, 10, st); frontage(b, 'e', z + 5, iz1 - 10, 10, st);
        tree(ix0 + 12, iz1 - 22, 'gulmohar'); tree(ix1 - 22, iz0 + 10, 'neem');
        spots.haveli = { x: x - 2, z: z - 24 };
        break;
      }
      case 'wedding': {
        b.green = true;
        compound(b, [['s', x, 8], ['w', z, 7]], 1.6, 'hedge');
        prop('mandap', x + 6, z - 10); 
        for (const [u, v] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) post(x + 6 + u, z - 10 + v, 0.4, 5, 'post');
        prop('weddingGate', x, iz1, 0);
        for (const u of [-28, -17, 17, 28]) for (const v of [10, 22]) prop('table', x + u, z + v);
        solid(ix0 + 6, iz0 + 6, ix0 + 30, iz0 + 14, 4, 'shamiana');
        for (let k = 0; k < 5; k++) tree(ix1 - 5, iz0 + 8 + k * 16, 'palm');
        spots.wedding = { x, z: z + 2 };
        break;
      }
      case 'works': {
        // Metro construction site: dirt, pillars and two big kickers.
        b.dirt = true;
        for (let k = 0; k < 4; k++) { prop('pillar', ix0 + 14 + k * 22, iz0 + 14); post(ix0 + 14 + k * 22, iz0 + 14, 1.6, 12, 'pillar'); }
        ramp(x - 18, z + 8, Math.PI / 2, 9, 6, 2.4, 'Metro Works Mega');
        ramp(x + 22, z + 26, -Math.PI / 2, 7, 5, 1.6, 'Gravel Hopper');
        solid(ix1 - 16, iz0 + 26, ix1 - 6, iz0 + 34, 3, 'cabin');
        for (let k = 0; k < 5; k++) prop('pipes', ix0 + 10 + k * 3, iz1 - 8, 0);
        prop('crane', ix1 - 14, z - 2); post(ix1 - 14, z - 2, 2.5, 40, 'crane');
        spots.works = { x: x - 30, z: z + 8 };
        break;
      }
      default:
        fillBlock(b);
    }
  }

  // ---- chowk island and clock tower
  post(0, 0, CHOWK.island, 1.2, 'island');
  post(0, 0, 3.6, 30, 'tower');

  // ---- outer ring: the city carries on past the last road
  const outer = (x0, z0, x1, z1, face, style) => {
    const b = { ix0: x0, ix1: x1, iz0: z0, iz1: z1, district: style };
    const st = { ...STYLE[style], gap: Math.max(STYLE[style].gap, 0.5) };
    if (face === 'n' || face === 's') frontage(b, face, x0, x1, 22, { ...st, h: [st.h[0], st.h[1] * 1.1] });
    else frontage(b, face, z0, z1, 22, st);
  };
  const zN = ZS[0] - ZW[0] - WALK, zS = ZS[6] + ZW[6] + WALK, xE = XS[6] + XW[6] + WALK;
  for (let i = 0; i < 6; i++) {
    outer(XS[i] + 2, zN - 30, XS[i + 1] - 2, zN, 's', PLAN[0][i]);
    outer(XS[i] + 2, zS, XS[i + 1] - 2, zS + 30, 'n', i === 0 ? 'colony' : PLAN[5][i]);
    outer(xE, ZS[i] + 2, xE + 30, ZS[i + 1] - 2, 'w', PLAN[i][5]);
  }
  // compound walls close the gaps between the outer buildings
  for (let x = SEA_X + 8; x < xE + 4; x += 40) { const x1 = Math.min(x + 40, xE + 4); wall(x, zN - 3, x1, zN - 2.4, 3.4); wall(x, zS + 2.4, x1, zS + 3, 3.4); }
  for (let z = zN - 3; z < zS + 3; z += 40) wall(xE + 2.4, z, xE + 3, Math.min(z + 40, zS + 3), 3.4);
  // invisible limits
  wall(xE + 3, -420, xE + 60, 420, 50, 'limit');
  wall(-420, zN - 60, 440, zN - 3, 50, 'limit');
  wall(-420, zS + 3, 440, zS + 60, 50, 'limit');
  wall(-420, -420, SEA_X + 8, 420, 50, 'limit');
  // sea wall
  wall(SEA_X + 8, -420, SEA_X + 9, 420, 1.1, 'seawall');

  // ---- promenade
  const px = XS[0] - XW[0];
  for (let z = -330; z <= 330; z += 16) {
    tree(px - 7 - (z / 16) % 2 * 3, z + R.range(-2, 2), 'palm', 1.15);
    if ((z / 16) % 3 === 0) prop('bench', SEA_X + 12, z + 8, Math.PI / 2);
  }
  for (const z of [-260, -150, -40, 60, 170, 270]) prop('cart', px - 4, z, Math.PI / 2, { food: 1 });

  // ---- street furniture along every block edge
  const breakable = (kind, x, z, a) => prop(kind, x, z, a, { smash: true });
  for (const b of blocks) {
    const sides = [
      ['n', b.x0, b.x1, b.z0, 1], ['s', b.x0, b.x1, b.z1, -1], ['w', b.z0, b.z1, b.x0, 1], ['e', b.z0, b.z1, b.x1, -1],
    ];
    for (const [side, a, c, f, inward] of sides) {
      const horiz = side === 'n' || side === 's';
      const face = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }[side];
      const at = (p, off) => (horiz ? [p, f + inward * off] : [f + inward * off, p]);
      const inGali = (x, z) => galis.some((g) => x > g.x0 - 2 && x < g.x1 + 2 && z > g.z0 - 2 && z < g.z1 + 2);
      for (let p = a + 10; p < c - 8; p += R.range(9, 16)) {
        const [x, z] = at(p, 1.0);
        if (Math.hypot(x, z) < CHOWK.ring + 8 || inGali(x, z)) continue;
        const r = R();
        const d = b.district;
        if (r < 0.2) { prop('pole', x, z, face); }
        else if (r < 0.42) {
          if (d === 'bazaar' || d === 'station') {
            const [cx, cz] = at(p, 2.6);
            if (R() < 0.5) prop('cart', cx, cz, face, { food: R.int(0, 3) });
            else breakable(R.pick(['crates', 'pots', 'sacks']), cx, cz, face);
          } else if (d === 'transport') breakable(R.pick(['barrel', 'tyres', 'crates']), x, z, face);
          else tree(x, z, d === 'sea' || d === 'tech' || d === 'film' ? 'palm' : R.pick(['neem', 'gulmohar', 'ashoka']), 0.9);
        } else if (r < 0.52) breakable(R.pick(['crates', 'pots', 'cones', 'chair']), ...at(p, 1.4), face);
        else if (r < 0.58 && d !== 'transport') prop('lamp', x, z, face);
      }
      // corner lamp
      const [lx, lz] = at(a + 3, 1.2);
      if (Math.hypot(lx, lz) > CHOWK.ring + 6 && (side === 'n' || side === 's')) prop('lamp', lx, lz, face);
    }
  }

  // ---- metro viaduct down the middle of the eastern avenue (x = 226) and along z = -212
  const metro = { x: XS[5], y: 11 };
  for (let z = -360; z <= 370; z += 27) {
    if (ZS.some((q, j) => Math.abs(q - z) < ZW[j] + 8)) continue;
    post(metro.x, z, 1.1, 10, 'metroPier');
  }

  // ---- road ramps: broken-road plates on quieter stretches, hugging one side
  const roadRamp = (x, z, a, name) => ramp(x, z, a, 7, 4, 1.5, name);
  roadRamp(XS[6] + 4.5, 160, 0, 'Ring Road Fling');
  roadRamp(-165, ZS[6] + 4.5, Math.PI / 2, 'Southern Spice Hop');
  roadRamp(170, ZS[0] - 4, -Math.PI / 2, 'Server Farm Jump');
  roadRamp(XS[1] - 3.6, -150, Math.PI, 'Filmi Flying Car');
  roadRamp(XS[4] + 3.4, 262, 0, 'Godown Gap');
  roadRamp(60, ZS[5] + 3.8, Math.PI / 2, 'Dhaba Delight');

  // ---- set dressing for the open lots, added last so the layout above stays put
  const D = rng(77);
  const lot = (name) => blocks.find((b) => b.special === name);
  const parked = (key, x, z, a, v = 0) => {
    const [w, l] = { truck: [2.6, 8.8], bus: [2.6, 10.6], auto: [1.5, 2.8], taxi: [1.7, 4.1], hatch: [1.7, 3.8], tempo: [1.7, 4], tow: [2.4, 6.5], classic: [1.9, 4.5] }[key];
    const side = Math.abs(Math.sin(a)) > 0.7, hx = (side ? l : w) / 2, hz = (side ? w : l) / 2;
    solid(x - hx, z - hz, x + hx, z + hz, key === 'truck' || key === 'bus' ? 3.4 : 1.6, 'parked', { key, a, v });
  };
  const crowd = (x, z, n, r, mood) => {
    for (let i = 0, k = 0; i < n && k < n * 6; k++) {
      const a = D() * 6.283, d = Math.sqrt(D()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (solids.some((s) => px > s.x0 - 0.8 && px < s.x1 + 0.8 && pz > s.z0 - 0.8 && pz < s.z1 + 0.8)) continue;
      prop('extra', px, pz, D() * 6.283, { mood }); i++;
    }
  };
  const smashAt = (kind, x, z) => prop(kind, x, z, D() * 6.28, { smash: true });
  {
    const b = lot('dhaba');
    for (let k = 0; k < 4; k++) parked('truck', b.ix1 - 8 - k * 7, b.iz0 + 12, 0, k);
    parked('truck', b.ix0 + 8, b.iz0 + 34, 0, 2); parked('bus', b.ix0 + 14, b.iz0 + 36, 0, 1);
    for (let k = 0; k < 6; k++) smashAt(k % 2 ? 'tyres' : 'barrel', b.ix1 - 6 - (k % 3) * 3, b.iz0 + 34 + Math.floor(k / 3) * 4);
    for (let k = 0; k < 5; k++) smashAt('chair', b.ix0 + 18 + k * 11, b.iz1 - 48);
    prop('cart', b.ix1 - 24, b.iz1 - 30, Math.PI, { food: 1 }); prop('cart', b.ix0 + 12, b.iz1 - 30, Math.PI, { food: 2 });
    crowd(b.ix0 + 42, b.iz1 - 37, 9, 14, 'idle');
  }
  {
    const b = lot('towyard');
    for (let k = 0; k < 6; k++) parked(['auto', 'hatch', 'taxi', 'auto', 'tempo', 'classic'][k], b.ix1 - 8 - (k % 2) * 0.5, b.iz0 + 10 + k * 6, -Math.PI / 2, k);
    for (let k = 0; k < 4; k++) parked(k % 2 ? 'auto' : 'hatch', b.ix1 - 30 + k * 4.5, b.iz0 + 9, 0, k + 1);
    parked('tow', b.ix0 + 12, b.iz1 - 26, Math.PI / 2);
    for (let k = 0; k < 8; k++) smashAt(k % 3 ? 'cones' : 'tyres', b.ix0 + 14 + k * 7, b.iz0 + 20 + (k % 2) * 2);
  }
  {
    const b = lot('studio');
    parked('classic', b.ix1 - 22, b.iz1 - 26, -Math.PI / 2, 3); parked('tempo', b.ix1 - 10, b.iz1 - 34, 0, 1);
    prop('greenscreen', b.ix1 - 24, b.iz0 + 32, 0); solid(b.ix1 - 32, b.iz0 + 31.6, b.ix1 - 16, b.iz0 + 32.4, 7, 'none');
    prop('camera', b.ix1 - 26, b.iz0 + 44, Math.PI); prop('camera', b.x - 15, b.z - 4, Math.PI / 2); prop('camera', b.x + 16, b.z + 8, -Math.PI / 2);
    for (let k = 0; k < 10; k++) smashAt(k % 2 ? 'crates' : 'cones', b.x + (k % 2 ? 12 : -12), b.z - 16 + Math.floor(k / 2) * 8);
    crowd(b.ix1 - 24, b.iz0 + 46, 6, 5, 'idle'); crowd(b.ix0 + 20, b.z + 9, 4, 3, 'idle');
  }
  {
    const b = lot('station');
    for (let k = 0; k < 5; k++) parked(k % 2 ? 'auto' : 'taxi', b.ix0 + 22 + k * 5, b.iz1 - 9, Math.PI, k);
    for (let k = 0; k < 4; k++) parked(k % 2 ? 'taxi' : 'auto', b.ix0 + 96 + k * 5, b.iz1 - 9, Math.PI, k);
    parked('bus', b.ix1 - 62, b.iz1 - 12, Math.PI / 2, 0);
    for (let k = 0; k < 6; k++) prop('cart', b.ix0 + 18 + k * 6 + (k > 2 ? 70 : 0), b.iz1 - 18, 0, { food: k % 4 });
    crowd(b.ix0 + 56, b.iz1 - 18, 8, 4, 'idle'); crowd(b.ix0 + 80, b.iz1 - 18, 8, 4, 'idle'); crowd(b.ix0 + 40, b.iz1 - 17, 6, 6, 'idle');
  }
  {
    const b = lot('market');
    for (let u = -1; u <= 1; u += 2) for (let k = 0; k < 3; k++) {
      const sx = b.x + u * (14 + k * 8), sz = b.z + 36;
      if (sx > b.ix0 + 14 && sz < b.iz1 - 2) solid(sx - 2.2, sz - 1.6, sx + 2.2, sz + 1.6, 2.8, 'stall', { seed: Math.floor(D() * 1e6), face: 1 });
    }
    for (let k = 0; k < 4; k++) { const sz = b.z - 28 + k * 16 + (k > 1 ? 8 : 0); solid(b.ix1 - 6, sz - 1.6, b.ix1 - 1.6, sz + 1.6, 2.8, 'stall', { seed: Math.floor(D() * 1e6), face: 1 }); }
    for (let k = 0; k < 8; k++) crowd(b.x + (k % 2 ? 22 : -20), b.z + [-20, -8, 19, 31][k >> 1], 4, 6, 'idle');
    for (let k = 0; k < 10; k++) smashAt(['pots', 'crates', 'sacks'][k % 3], b.x + (k % 2 ? 12 : -12) + (k % 2 ? 1 : -1) * (k >> 1) * 4, b.z + (k % 4 < 2 ? 9.5 : -9.5));
  }
  {
    const b = lot('wedding');
    crowd(b.x + 8, b.z + 1, 10, 5, 'dance'); crowd(b.x - 8, b.z - 10, 6, 5, 'idle'); crowd(b.x + 20, b.z - 12, 6, 5, 'dance');
    crowd(b.ix0 + 18, b.iz0 + 19, 6, 6, 'idle');
    for (const u of [-28, -17, 17, 28]) prop('table', b.x + u, b.z + 33);
    for (const u of [22, 32]) prop('table', b.x + u, b.z - 28);
  }
  {
    const b = lot('fort');
    for (let k = 0; k < 4; k++) { prop('cannon', b.ix0 + 14, b.iz0 + 22 + k * 14, -Math.PI / 2); post(b.ix0 + 14, b.iz0 + 22 + k * 14, 1, 1.4, 'post'); }
    solid(b.ix1 - 30, b.iz1 - 22, b.ix1 - 16, b.iz1 - 14, 5, 'ruin');
    prop('cart', b.x + 22, b.z - 12, -Math.PI / 2, { food: 2 }); prop('cart', b.x + 22, b.z + 12, -Math.PI / 2, { food: 1 });
    crowd(b.x + 4, b.z + 8, 7, 8, 'idle');
  }
  {
    const b = lot('park');
    crowd(b.x + 10, b.z + 8, 6, 8, 'idle'); crowd(b.x - 14, b.z - 10, 5, 6, 'idle');
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.39; prop('bench', b.x + Math.cos(a) * 12, b.z + Math.sin(a) * 12, -a - Math.PI / 2); }
  }
  {
    const b = lot('works');
    for (let k = 0; k < 12; k++) smashAt(k % 3 ? 'cones' : 'barrel', b.ix0 + 10 + k * 6, b.iz0 + 26 + (k % 2) * 3);
    parked('truck', b.ix0 + 30, b.iz1 - 8, Math.PI / 2, 3);
  }
  {
    const b = lot('towers');
    crowd(b.ix0 + 24, b.iz1 - 12, 6, 5, 'idle'); crowd(b.x + 4, b.z - 6, 5, 5, 'idle');
  }

  return { nodes, edges, blocks, solids, props, ramps, galis, spots, metro, nodeAt };
}

export const city = build();

// ---------- spatial index of static solids
const solidGrid = new Grid(24);
for (const s of city.solids) { s.mark = 0; solidGrid.insertBox(s, s.x0, s.z0, s.x1, s.z1); }
let stamp = 1;
const tmp = [];
export function solidsNear(x, z, r, out = []) {
  solidGrid.query(x, z, r, tmp);
  out.length = 0; stamp++;
  for (const s of tmp) if (s.mark !== stamp) { s.mark = stamp; out.push(s); }
  return out;
}

/** Push a circle out of static geometry. Returns the summed push or null. */
const near = [];
export function pushCircle(x, z, r, y = 0) {
  let hit = null, px = x, pz = z;
  solidsNear(x, z, r + 1, near);
  for (const s of near) {
    if (y > s.h) continue;
    let nx, nz, pen;
    if (s.round) {
      const dx = px - s.x, dz = pz - s.z, d = Math.hypot(dx, dz), m = s.round + r;
      if (d >= m) continue;
      nx = d > 1e-5 ? dx / d : 1; nz = d > 1e-5 ? dz / d : 0; pen = m - d;
    } else {
      const cx = clamp(px, s.x0, s.x1), cz = clamp(pz, s.z0, s.z1);
      const dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
      else {
        const l = px - s.x0, rr = s.x1 - px, t = pz - s.z0, bt = s.z1 - pz, m = Math.min(l, rr, t, bt);
        nx = nz = 0;
        if (m === l) nx = -1; else if (m === rr) nx = 1; else if (m === t) nz = -1; else nz = 1;
        pen = m + r;
      }
    }
    px += nx * pen; pz += nz * pen;
    hit = hit || { x: 0, z: 0, nx: 0, nz: 0, s };
    hit.nx += nx; hit.nz += nz; hit.s = s;
  }
  if (hit) {
    const l = Math.hypot(hit.nx, hit.nz) || 1;
    hit.nx /= l; hit.nz /= l; hit.x = px; hit.z = pz;
  }
  return hit;
}

export function blocked(x, z, r = 0.5) { return !!pushCircle(x, z, r); }

/** Fraction along a->b of the first tall obstruction, or 1. */
export function rayCast(ax, az, bx, bz, minH = 3) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const steps = Math.ceil(len / 20);
  let best = 1;
  stamp++;
  const myStamp = stamp;
  for (let k = 0; k <= steps; k++) {
    const t = steps ? k / steps : 0;
    solidGrid.query(ax + dx * t, az + dz * t, 12, tmp);
    for (const s of tmp) {
      if (s.mark === myStamp) continue;
      s.mark = myStamp;
      if (s.h < minH || s.kind === 'tree' || s.kind === 'limit') continue;
      let x0 = s.x0, x1 = s.x1, z0 = s.z0, z1 = s.z1;
      if (s.round) { const q = s.round * 0.8; x0 = s.x - q; x1 = s.x + q; z0 = s.z - q; z1 = s.z + q; }
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-9) { if (ax < x0 || ax > x1) continue; }
      else { let u = (x0 - ax) / dx, v = (x1 - ax) / dx; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
      if (t0 > t1) continue;
      if (Math.abs(dz) < 1e-9) { if (az < z0 || az > z1) continue; }
      else { let u = (z0 - az) / dz, v = (z1 - az) / dz; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
      if (t0 <= t1 && t0 < best) best = t0;
    }
  }
  return best;
}
export const canSee = (a, b) => rayCast(a.x, a.z, b.x, b.z) >= 1;

// ---------- road queries
export function onRoad(x, z, pad = 0) {
  const dc = Math.hypot(x - CHOWK.x, z - CHOWK.z);
  if (dc < CHOWK.ring + pad) return dc > CHOWK.island - pad;
  for (const e of city.edges) {
    if (e.axis === 'x') { if (Math.abs(z - e.a.z) < e.w + pad && x > e.a.x - e.a.rx - pad && x < e.b.x + e.b.rx + pad) return true; }
    else if (Math.abs(x - e.a.x) < e.w + pad && z > e.a.z - e.a.rz - pad && z < e.b.z + e.b.rz + pad) return true;
  }
  return false;
}

export function nearestEdge(x, z) {
  let best = null, bd = Infinity, bs = 0;
  for (const e of city.edges) {
    const s = clamp((x - e.a.x) * e.dx + (z - e.a.z) * e.dz, 0, e.len);
    const d = Math.hypot(e.a.x + e.dx * s - x, e.a.z + e.dz * s - z) - e.w;
    if (d < bd) { bd = d; best = e; bs = s; }
  }
  return { e: best, s: bs, d: bd, x: best.a.x + best.dx * bs, z: best.a.z + best.dz * bs };
}

export function nearestNode(x, z) {
  let best = null, bd = Infinity;
  for (const n of city.nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}

/** Ground height: pavements are a kerb up, ramps add their wedge. */
export const KERB = 0.15;
export function rampHeight(r, x, z) {
  const dx = x - r.x, dz = z - r.z;
  const f = dx * r.fx + dz * r.fz, l = dx * r.fz - dz * r.fx;
  if (Math.abs(l) > r.w / 2 || Math.abs(f) > r.len / 2) return 0;
  return ((f + r.len / 2) / r.len) * r.h;
}
export function groundAt(x, z) {
  let h = 0;
  for (const r of city.ramps) if (Math.abs(x - r.x) < 8 && Math.abs(z - r.z) < 8) h = Math.max(h, rampHeight(r, x, z));
  return h;
}
export function kerbAt(x, z) {
  if (x < XS[0] - XW[0]) return KERB;
  for (const b of city.blocks) {
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) {
      if (b.cut && Math.hypot(x, z) < CHOWK.ring) return 0;
      const inner = x > b.ix0 && x < b.ix1 && z > b.iz0 && z < b.iz1;
      return inner ? 0.05 : KERB;
    }
  }
  return 0;
}

// ---------- routing (Dijkstra over 49 nodes, cached per target)
const routeCache = new Map();
function costsTo(target) {
  let c = routeCache.get(target.id);
  if (c) return c;
  c = new Float64Array(city.nodes.length).fill(Infinity);
  const done = new Uint8Array(city.nodes.length);
  c[target.id] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < c.length; i++) if (!done[i] && c[i] < best) { best = c[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    for (const e of city.nodes[u].edges) {
      const v = e.a.id === u ? e.b : e.a;
      if (c[u] + e.len < c[v.id]) c[v.id] = c[u] + e.len;
    }
  }
  routeCache.set(target.id, c);
  return c;
}

const walled = city.blocks.filter((b) => b.gates);
const yardAt = (x, z) => walled.find((b) => x > b.yardBox.x0 && x < b.yardBox.x1 && z > b.yardBox.z0 && z < b.yardBox.z1);
function gateFor(b, x, z, ox, oz) {
  let best = null, bd = Infinity;
  for (const g of b.gates) { const d = Math.hypot(g.x - x, g.z - z) + Math.hypot(g.x - ox, g.z - oz) * 0.7; if (d < bd) { bd = d; best = g; } }
  return [{ x: best.x - best.nx * 7, z: best.z - best.nz * 7 }, { x: best.x + best.nx * 9, z: best.z + best.nz * 9 }];
}
/** Waypoints from a to b along the roads, through compound gates where needed. */
export function route(ax, az, bx, bz) {
  const A = yardAt(ax, az), B = yardAt(bx, bz);
  if (A === B) return roadRoute(ax, az, bx, bz);
  const pre = A ? gateFor(A, ax, az, bx, bz) : [], post = B ? gateFor(B, bx, bz, ax, az).reverse() : [];
  const s = pre[1] || { x: ax, z: az }, e = post[0] || { x: bx, z: bz };
  const mid = roadRoute(s.x, s.z, e.x, e.z);
  if (B) { mid.pop(); return [...pre, ...mid, ...post, { x: bx, z: bz }]; }
  return [...pre, ...mid];
}
export const inYard = (x, z) => !!yardAt(x, z);
export const sameYard = (a, b) => yardAt(a.x, a.z) === yardAt(b.x, b.z);
function roadRoute(ax, az, bx, bz) {
  const A = nearestEdge(ax, az), B = nearestEdge(bx, bz);
  const pts = [];
  if (A.d > 2) pts.push({ x: A.x, z: A.z });
  if (A.e !== B.e) {
    const ca = costsTo(B.e.a), cb = costsTo(B.e.b);
    const viaB = (n) => Math.min(ca[n.id] + B.s, cb[n.id] + B.e.len - B.s);
    let n = A.s + viaB(A.e.a) <= A.e.len - A.s + viaB(A.e.b) ? A.e.a : A.e.b;
    const useA = ca[n.id] + B.s <= cb[n.id] + B.e.len - B.s;
    const c = useA ? ca : cb;
    let guard = 0;
    while (guard++ < 60) {
      pts.push({ x: n.x, z: n.z, node: n });
      if (c[n.id] === 0) break;
      let next = null;
      for (const e of n.edges) {
        const m = e.a === n ? e.b : e.a;
        if (Math.abs(c[m.id] + e.len - c[n.id]) < 1e-6) { next = m; break; }
      }
      if (!next) break;
      n = next;
    }
  }
  if (B.d > 2) pts.push({ x: B.x, z: B.z });
  pts.push({ x: bx, z: bz });
  // bend around the chowk island, keeping left (clockwise seen from above)
  const out = [];
  let prev = { x: ax, z: az };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.node?.chowk && i < pts.length - 1) {
      const q = pts[i + 1];
      const a0 = Math.atan2(prev.z, prev.x), a1 = Math.atan2(q.z, q.x);
      let sweep = a1 - a0;
      while (sweep < 0) sweep += Math.PI * 2;
      // shortest way is kinder for a GPS line
      if (sweep > Math.PI) sweep -= Math.PI * 2;
      const n = Math.max(1, Math.ceil(Math.abs(sweep) / 0.6));
      for (let k = 0; k <= n; k++) {
        const a = a0 + (sweep * k) / n;
        out.push({ x: Math.cos(a) * 19, z: Math.sin(a) * 19 });
      }
    } else out.push(p);
    prev = p;
  }
  return out;
}
export function routeLength(x, z, pts) {
  let L = 0;
  for (const p of pts) { L += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; }
  return L;
}

export function signalGreen(n, axis, t) {
  if (!n.signal) return true;
  const c = (t + n.phase) % 24;
  return axis === 'x' ? c < 11 : c >= 12 && c < 23;
}
