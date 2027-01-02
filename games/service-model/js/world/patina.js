// The last pass over a district, driven by what the edge survey found:
// decals on walls and ground, contact shade where things meet the floor,
// clutter drifted against walls, and small geometry that breaks up outlines.
// Purely visual, and it draws on its own random stream.
import { rng, strHash, fbm } from '../util.js';
import { MAT, scalec, put, bounds } from '../gfx/kit.js';
import { FINISH, FAM } from '../gfx/materials.js';
import { Decals } from '../gfx/decals.js';
import { CONVEX, CONCAVE } from '../gfx/relief.js';
import * as Nat from '../gfx/nature.js';

// wall, floor: [decal, weight]; k: density; bits: clutter; top: what crowns broken walls
const OUT = {
  kept: { k: 0.35, wall: [['leak', 3], ['crack', 1], ['moss', 1]], floor: [['leaves', 3], ['crack', 1], ['moss', 1]], bits: ['pebble'], cl: 0.25, grime: 0.35, top: null },
  country: { k: 0.6, wall: [['leak', 3], ['crack', 2], ['moss', 3], ['spall', 1]], floor: [['leaves', 3], ['crack2', 2], ['moss', 2], ['stain', 1]], bits: ['pebble', 'pebble', 'stone'], cl: 0.6, grime: 0.5, top: 'rubble' },
  works: { k: 0.8, wall: [['leak', 4], ['rustleak', 3], ['crack', 2], ['crack2', 1], ['keepclear', 0.6], ['bay', 0.6], ['poster2', 0.5], ['vent', 0.8], ['hazard', 0.5]], floor: [['oil', 3], ['crack', 2], ['craze', 1], ['stain', 2], ['tyre', 1.5], ['drain', 0.7], ['manhole', 0.5], ['litter', 1], ['arrow', 0.4]], bits: ['stone', 'scrap', 'can', 'bolt', 'paper'], cl: 0.7, grime: 0.6, top: 'rebar', big: ['cone', 'jerry', 'pallet'] },
  decay: { k: 1, wall: [['leak', 3], ['crack', 3], ['crack2', 2], ['spall', 2], ['moss', 2], ['tag', 0.6], ['tag2', 0.8], ['poster', 0.5], ['holes', 0.7], ['rustleak', 1]], floor: [['crack', 2], ['craze', 2], ['oil', 1], ['patch', 1.5], ['leaves', 2], ['litter', 1.5], ['moss', 1], ['manhole', 0.5]], bits: ['brick', 'stone', 'stone', 'plank', 'scrap', 'can', 'paper'], cl: 1, grime: 0.7, top: 'rubble', big: ['bag', 'kcrate'] },
  waste: { k: 0.9, wall: [['scorch', 2], ['holes', 3], ['crack', 2], ['rustleak', 3], ['leak', 1], ['noservice', 0.5]], floor: [['scorch', 2], ['craze', 2], ['oil', 2], ['tyre', 2], ['stain', 1]], bits: ['scrap', 'scrap', 'stone', 'bolt', 'pipe', 'casing'], cl: 1, grime: 0.6, top: 'rebar' },
  city: { k: 0.8, wall: [['leak', 3], ['poster', 1.2], ['poster2', 1.2], ['notices', 1], ['tag', 0.7], ['tag2', 0.7], ['vent', 1], ['crack', 1], ['noservice', 0.4]], floor: [['manhole', 1], ['drain', 1], ['litter', 2], ['oil', 1.5], ['crack', 1.5], ['patch', 0.5], ['stain', 1]], bits: ['paper', 'can', 'paper', 'scrap', 'box'], cl: 0.7, grime: 0.6, top: null, big: ['bag', 'cardboard'] },
};
const DISTRICT = { manor: 'kept', estates: 'country', library: 'country', services: 'works', highway: 'decay', crossing: 'decay', wastes: 'waste', kingdom: 'waste', city: 'city', farm: 'kept' };
const IN = {
  manor: { k: 0.12, wall: [['crack', 1]], floor: [['scuffs', 1]], bits: [], cl: 0, grime: 0, soft: 0.5 },
  service: { k: 0.4, wall: [['damp', 1], ['crack', 1], ['notices', 0.7], ['leak', 1]], floor: [['stain', 2], ['scuffs', 2], ['drain', 0.5]], bits: ['paper'], cl: 0.15, grime: 0.3, big: ['bucket', 'sacks'] },
  office: { k: 0.4, wall: [['notices', 2], ['poster2', 0.6], ['scuffs', 2], ['crack', 0.7], ['damp', 0.6]], floor: [['scuffs', 3], ['stain', 1], ['litter', 0.5]], bits: ['paper', 'paper', 'box'], cl: 0.3, grime: 0.25, big: ['cardboard', 'bin'], soft: 0.7 },
  clinic: { k: 0.15, wall: [['notices', 1], ['scuffs', 1]], floor: [['scuffs', 1]], bits: [], cl: 0, grime: 0.1, soft: 0.5 },
  works: { k: 0.9, wall: [['leak', 3], ['rustleak', 3], ['crack', 2], ['keepclear', 1], ['bay', 1], ['hazard', 1], ['poster', 0.6], ['vent', 1], ['scorch', 0.5]], floor: [['oil', 3], ['tyre', 2], ['crack', 2], ['stain', 2], ['drain', 1], ['arrow', 0.7], ['hazard', 0.8], ['scuffs', 1]], bits: ['bolt', 'scrap', 'can', 'pipe', 'paper'], cl: 0.8, grime: 0.6, big: ['jerry', 'pallet', 'cone', 'drum'] },
  hall: { k: 0.4, wall: [['crack', 2], ['damp', 1], ['leak', 1]], floor: [['crack', 1], ['litter', 1], ['stain', 0.5]], bits: ['paper', 'paper', 'book'], cl: 0.5, grime: 0.3, soft: 0.7 },
  crypt: { k: 1, wall: [['crack', 3], ['crack2', 2], ['moss', 2], ['leak', 2], ['damp', 1]], floor: [['crack', 2], ['craze', 1], ['moss', 1], ['stain', 1]], bits: ['stone', 'stone', 'pebble', 'brick'], cl: 1, grime: 0.7 },
  bunker: { k: 0.5, wall: [['crack', 2], ['leak', 2], ['notices', 1], ['vent', 1], ['rustleak', 1]], floor: [['stain', 1], ['scuffs', 2], ['crack', 1]], bits: ['paper', 'can', 'box', 'book'], cl: 0.4, grime: 0.4 },
};
const SIZE = { crack: [1.6, 2.2], crack2: [1.8, 2.2], craze: [2.4, 2.4], leak: [1.6, 2.6], rustleak: [1.0, 2.0], stain: [1.6, 1.6], oil: [1.8, 1.8], scorch: [2.6, 2.6], moss: [1.6, 1.4], spall: [1.8, 1.6],
  manhole: [0.9, 0.9], drain: [0.8, 0.8], hazard: [2.2, 2.2], arrow: [1.6, 1.6], keepclear: [1.8, 1.8], bay: [1.8, 1.8], noservice: [1.8, 1.8], poster: [1.3, 1.3], poster2: [1.3, 1.3], notices: [1.2, 1.2],
  litter: [1.6, 1.6], leaves: [2.2, 2.2], holes: [1.6, 1.6], tag: [2.0, 2.0], tag2: [1.8, 1.8], scuffs: [1.6, 1.6], tyre: [2.6, 5], patch: [2.6, 2.6], vent: [0.9, 0.9], damp: [2, 2] };
// the part of each cell that actually carries paint, as a fraction of its height
const TALL = { hazard: 0.35, bay: 0.3, keepclear: 0.5, noservice: 0.5, vent: 0.6, scuffs: 0.5, tag: 0.6, tag2: 0.6 };
const HANG = new Set(['leak', 'rustleak']), LOW = new Set(['moss', 'scuffs', 'hazard']), EYE = new Set(['poster', 'poster2', 'notices', 'tag', 'tag2', 'keepclear', 'bay', 'noservice', 'holes']);
const ALIGNED = new Set(['manhole', 'drain', 'hazard', 'arrow', 'tyre', 'patch']);

function choose(r, L) { let t = 0; for (const e of L) t += e[1]; let x = r() * t; for (const e of L) if ((x -= e[1]) <= 0) return e[0]; return L[0][0]; }

// ------------------------------------------------------------ small things
const PAPER = ['#a8a396', '#9a9484', '#a39c84'], JUNK = ['#6a5a4e', '#5a5650', '#7a6a58', '#4e5458'];
const BITS = {
  pebble(m, r, s) { m.set(scalec('#7a746a', r.range(0.7, 1.1)), MAT.rock); Nat.lump(m, 0, 0, 0, 0.07 * s, 0.045 * s, 0.06 * s, r() * 50, 5, 3, 0.5); },
  stone(m, r, s) { m.set(scalec('#7c766c', r.range(0.7, 1.1)), MAT.concrete); m.at(0, 0.03 * s, 0, 0, 1, r.range(-0.4, 0.4), r.range(-0.4, 0.4)); m.box(-0.1 * s, -0.06 * s, -0.07 * s, 0.1 * s, 0.06 * s, 0.07 * s, 'd'); m.pop(); },
  brick(m, r, s) { m.set(scalec(r.pick(['#8a5a48', '#7a5040', '#94685a']), r.range(0.8, 1.1)), MAT.concrete); const l = r() < 0.4 ? 0.06 : 0.11; m.at(0, 0.035, 0, 0, 1, r.range(-0.15, 0.15), r.range(-0.15, 0.15)); m.box(-l, -0.035, -0.05, l, 0.035, 0.05, 'd'); m.pop(); },
  plank(m, r, s) { m.set(scalec('#6e5c48', r.range(0.7, 1.1)), MAT.planks); m.at(0, 0.02, 0, 0, 1, r.range(0, 0.12)); m.box(-0.5 * s, -0.02, -0.07, 0.5 * s, 0.02, 0.07, 'd'); m.pop(); },
  scrap(m, r, s) { m.set(scalec(r.pick(JUNK), r.range(0.8, 1.2)), r() < 0.6 ? MAT.rust : MAT.plate); const a = 0.2 * s, b = 0.14 * s, c = r.range(0.02, 0.09); m.quad([-a, 0.01, b * 0.8], [0, c, b], [a * 0.1, c, -b], [-a * 0.8, 0.01, -b * 0.7]); m.quad([0, c, b], [a, 0.01, b * 0.6], [a * 0.9, 0.01, -b * 0.9], [a * 0.1, c, -b]); },
  pipe(m, r, s) { m.set(scalec('#6a5e54', r.range(0.8, 1.2)), MAT.rust); m.tube([[-0.35 * s, 0.035, 0], [0.35 * s, 0.035, 0]], 0.035, 0.035, 6); },
  bolt(m, r) { m.set('#55524e', MAT.iron); for (let i = 0; i < 3; i++) { const x = r.range(-0.15, 0.15), z = r.range(-0.15, 0.15); m.cyl(x, 0, z, 0.02, 0.02, 0.025, 6); } },
  casing(m, r) { m.set('#a8843c', MAT.brass); for (let i = 0; i < 4; i++) { const x = r.range(-0.2, 0.2), z = r.range(-0.2, 0.2); m.box(x, 0, z, x + 0.06, 0.018, z + 0.018, 'd'); } },
  can(m, r) { m.set(r.pick(['#8a3a30', '#3a5a7a', '#8a8a84', '#4a6a40']), MAT.paint); m.at(0, 0.033, 0, 0, 1, Math.PI / 2); m.cyl(0, -0.06, 0, 0.033, 0.033, 0.12, 7, 2); m.pop(); },
  paper(m, r, s) { m.set(r.pick(PAPER), MAT.matte); for (let i = 0; i < 2; i++) { m.at(r.range(-0.2, 0.2), 0.012 + i * 0.004, r.range(-0.2, 0.2), r() * 3, s * r.range(0.6, 1)); const c = r.range(0, 0.03); m.quad([-0.1, 0, 0.14], [0.1, c, 0.14], [0.1, 0, -0.14], [-0.1, c * 0.5, -0.14], [0, 1, 0]); m.pop(); } },
  book(m, r) { m.set(r.pick(['#5a2420', '#2a4034', '#2a3048', '#6a5030']), MAT.leather); m.box(-0.09, 0, -0.12, 0.09, 0.04, 0.12, 'd'); m.set('#c8bca0', MAT.matte); m.box(-0.08, 0.006, -0.115, 0.093, 0.034, 0.115, 'td'); },
  box(m, r, s) { m.set(scalec('#8a6c4c', r.range(0.8, 1.1)), MAT.matte); const w = 0.16 * s, h = r() < 0.5 ? 0.03 : 0.22 * s; m.box(-w, 0, -w * 0.8, w, h, w * 0.8, 'd'); },
};

export function patina(W, S) {
  const D = W.decals = new Decals(), r = rng(strHash(W.id) + 77), fine = W.det > 1, dens = fine ? 1 : 0.5;
  const outT = OUT[DISTRICT[W.id] || 'country'];
  const roomAt = (x, y, z) => W.rooms.find(R => x > R.x0 - 0.05 && x < R.x1 + 0.05 && z > R.z0 - 0.05 && z < R.z1 + 0.05 && y > R.y - 0.5 && y < R.y + R.h + 0.5);
  const themeIn = R => (R.lamp === 'panelL' && R.dress === 'office' ? IN.clinic : IN[R.dress] || (R.floor?.[0] === 'marble' || R.wall?.[0] === 'damask' ? IN.manor : R.h > 7 ? IN.works : IN.bunker));
  const outside = (x, z) => !W.land ? W.paved.some(p => x > p[0] && x < p[2] && z > p[1] && z < p[3]) : x > W.land[0] && x < W.land[2] && z > W.land[1] && z < W.land[3];

  // keep clear of where people stand and things are used
  const keep = [...Object.values(W.spots).map(s => [s.x, s.z]), ...W.jobs.map(j => [j.x, j.z]), ...W.extras.map(e => [e.x, e.z])];
  const KG = new Map(), key = (x, z) => Math.floor(x / 4) * 8192 + Math.floor(z / 4);
  for (const p of keep) { const k = key(p[0], p[1]); let c = KG.get(k); if (!c) KG.set(k, c = []); c.push(p); }
  const busy = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of KG.get(key(x + i * 4, z + j * 4)) || []) if (Math.hypot(p[0] - x, p[1] - z) < d) return true; return false; };
  const HG = new Map();
  for (const h of W.hung) { const k = key(h[0], h[2]); let c = HG.get(k); if (!c) HG.set(k, c = []); c.push(h); }
  const hung = (x, y, z, w, h) => { const n = Math.ceil((w + 6) / 4); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of HG.get(key(x + i * 4, z + j * 4)) || []) if (Math.hypot(q[0] - x, q[2] - z) < (q[3] + w) / 2 + 0.2 && Math.abs(q[1] - y) < (q[4] + h) / 2 + 0.2) return true; return false; };
  const claim = (x, y, z, w, h) => { const k = key(x, z); let c = HG.get(k); if (!c) HG.set(k, c = []); c.push([x, y, z, w, h]); };

  // the visible ground: paving laid over terrain, roads lifted above it
  const ground = (x, z) => {
    let best = null;
    for (const p of W.paved) if (x > p[0] && x < p[2] && z > p[1] && z < p[3] && (!best || p[4] > best.y)) best = { y: p[4], hard: p[5], flat: true };
    const t = W.drawn ? W.drawn(x, z) : -1e4, rd = roadAt(x, z, t);
    if (rd && (!best || rd.y > best.y - 0.01)) best = rd;
    else if (!best || best.y < t - 0.3) {
      if (!W.drawn || W.hole?.(x, z)) return null;
      const g = W.G.fgrid.size ? floorAt(x, z) : null;
      if (g !== null && Math.abs(g - t) > 0.3) return null; // under a deck or a stair
      best = { y: t, hard: false };
    }
    for (const w of W.wet) if (x > w[0] && x < w[2] && z > w[1] && z < w[3] && w[4] > best.y - 0.2) return null;
    return best;
  };
  const floorAt = (x, z) => { const c = W.G.fgrid.get((Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096); if (c) for (let i = c.length - 1; i >= 0; i--) { const f = c[i]; if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f.y; } return null; };
  const RG = new Map();
  for (const [P, hw, lift, fy, hard] of W.roads) for (let i = 0; i + 1 < P.length; i++) {
    const s = [P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], hw, lift, fy, hard];
    for (let a = Math.floor((Math.min(s[0], s[2]) - hw) / 16); a <= Math.floor((Math.max(s[0], s[2]) + hw) / 16); a++) for (let b = Math.floor((Math.min(s[1], s[3]) - hw) / 16); b <= Math.floor((Math.max(s[1], s[3]) + hw) / 16); b++) { const k = a * 8192 + b; let c = RG.get(k); if (!c) RG.set(k, c = []); c.push(s); }
  }
  function roadAt(x, z, t0) {
    for (const [ax, az, bx, bz, hw, lift, fy, hard] of RG.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)) || []) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < hw) return { y: (fy ?? t0) + lift + (1 - d / hw) * 0.03, hard, flat: fy !== undefined, road: true };
    }
    return null;
  }
  const gy = (x, z, f) => ground(x, z)?.y ?? f;
  const blocked = (x, y, z) => !!S.solidAt(x, y + 0.15, z) || W.G.near(x, z, 0.3).some(o => o.top > y + 0.2 && !o.tag);

  let budget = fine ? 1800 : 500, marks = fine ? 900 : 350, shades = fine ? 1500 : 600;
  const faces = S.faces.filter(f => f.edges);
  // shuffle so a spent budget thins evenly
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }

  const bit = (T, x, y, z, s = 1) => {
    if (budget <= 0 || !T.bits.length) return; budget--;
    const m = W.m(x, z, 2); m.at(x, y, z, r() * 6.283); BITS[r.pick(T.bits)](m, r, s * r.range(0.7, 1.3)); m.pop();
  };

  for (const f of faces) {
    const F = FINISH[f.mat], { o, U, V, n, su, sv } = f;
    const at = (a, b, d = 0) => [o[0] + U[0] * a + V[0] * b + n[0] * d, o[1] + U[1] * a + V[1] * b + n[1] * d, o[2] + U[2] * a + V[2] * b + n[2] * d];
    const mid = at(su / 2, Math.min(sv / 2, Math.max(f.foot || 0, 0) + 1), 0.3);
    const R = roomAt(mid[0], mid[1], mid[2]);
    if (!R && !outside(mid[0], mid[2])) continue;
    const T = R ? themeIn(R) : outT, soft = T.soft ?? 1;

    if (Math.abs(n[1]) < 0.1 && V[1] > 0.99) { // ---------------- walls
      const foot = Math.max(0, f.foot ?? 0), grounded = (f.foot ?? -9) > -0.3 || f.edges[0][0] === CONCAVE, H = sv - foot;
      if (H < 0.5 || su < 0.6) continue;
      const base = at(su / 2, foot, 0.4);
      const G0 = R ? { y: R.y, flat: true, hard: true } : ground(base[0], base[2]);
      const onFloor = grounded && G0 && Math.abs(G0.y - base[1]) < 0.35;

      if (onFloor) {
        // contact shade on the floor along the foot
        const reach = Math.min(0.9, 0.3 + H * 0.15);
        for (let a = 0; a < su - 0.05 && shades > 0 && su > 1; a += 8) {
          const L = Math.min(8, su - a), c = at(a + L / 2, foot, reach / 2);
          if (S.solidAt(c[0], G0.y + 0.1, c[2])) continue;
          D.add('contact', [c[0], G0.y, c[2]], [-U[0] * (L / 2 + 0.1), 0, -U[2] * (L / 2 + 0.1)], [n[0] * reach / 2, 0, n[2] * reach / 2], { a: R ? 0.55 : 0.6, drape: G0.flat ? null : (x, z) => gy(x, z, G0.y), lift: G0.flat ? 0.01 : 0.04 });
          shades--;
          if (T.grime && su > 1.5 && F.fam !== FAM.paper && r() < 0.5 * dens + 0.1) {
            const h = Math.min(H, 0.9);
            D.add('grime', at(a + L / 2, foot + h / 2), [U[0] * L / 2, 0, U[2] * L / 2], [0, h / 2, 0], { a: T.grime * r.range(0.6, 1), flip: r() < 0.5 });
          }
        }
        // clutter drifted against the wall
        if (T.cl && H > 0.8) for (let a = r() * 3; a < su; a += r.range(2.5, 6) / (T.cl * dens + 0.2)) {
          if (r() > T.cl) continue;
          const cnt = r.int(2, fine ? 6 : 3);
          for (let i = 0; i < cnt; i++) {
            const p = at(Math.min(su, Math.max(0, a + r.range(-0.8, 0.8))), foot, 0.15 + r() ** 2 * 0.9), g = R ? G0 : ground(p[0], p[2]);
            if (!g || S.solidAt(p[0], g.y + 0.1, p[2]) || (R && busy(p[0], p[2], 0.8))) continue;
            bit(T, p[0], g.y, p[2]);
          }
          if (T.big && fine && r() < 0.12 * T.cl && H > 2) {
            const k = r.pick(T.big), b = bounds(k), rad = Math.max(b[3] - b[0], b[5] - b[2]) / 2, p = at(a, foot, rad + 0.1), g = R ? G0 : ground(p[0], p[2]);
            if (g && a > rad && a < su - rad && !busy(p[0], p[2], 2.2) && !blocked(p[0], g.y, p[2]) && !hung(p[0], g.y + 0.5, p[2], 1.5, 2) && !(R && nearDoor(R, p[0], p[2], 2))) {
              put(W.m(p[0], p[2], 2), k, p[0], g.y, p[2], { ry: Math.atan2(n[0], n[2]) + r.range(-0.4, 0.4), s: k === 'cardboard' ? 0.6 : 1, lod: true });
              claim(p[0], g.y + 0.5, p[2], 1.5, 1.5);
            }
          }
        }
      }

      // marks on the wall
      if (F.fam === FAM.paper || F.fam === FAM.cloth || F.fam === FAM.leaf || F.name === 'panelw' || f.mat >= MAT.facA && f.mat <= MAT.ruinB) continue;
      const area = su * Math.min(H, 8), want = area / 18 * T.k * dens;
      for (let i = Math.floor(want + r()); i > 0 && marks > 0; i--) {
        let kind = choose(r, T.wall);
        if (kind === 'spall' && F.fam !== FAM.render) kind = 'crack2';
        if ((F.fam === FAM.metal || F.name === 'corr') && !['rustleak', 'leak', 'scorch', 'keepclear', 'bay', 'hazard'].includes(kind)) kind = 'rustleak';
        if (F.fam === FAM.wood && !['leak', 'crack', 'moss', 'notices'].includes(kind)) continue;
        if (F.fam === FAM.gloss && kind !== 'notices' && kind !== 'scuffs' || F.soil < 0.5) continue;
        const sc = r.range(0.75, 1.35), [w0, h0] = SIZE[kind]; let w = w0 * sc, h = h0 * sc;
        const fit = Math.min(1, (su - 0.1) / w, (H - 0.05) / (h * (TALL[kind] || 1)));
        if (fit < 0.55) continue; w *= fit; h *= fit;
        const hh = h * (TALL[kind] || 1) / 2;
        const a = w / 2 + r() * Math.max(0, su - w);
        let b = HANG.has(kind) ? sv - hh - (H > 8 ? r.range(0, H - 6) : 0) : LOW.has(kind) ? foot + hh + r() * 0.2 : EYE.has(kind) ? foot + Math.max(hh, r.range(1.3, 1.9)) : foot + hh + r() * Math.max(0, Math.min(H, 7) - 2 * hh);
        if (!grounded && (LOW.has(kind) || EYE.has(kind))) continue;
        b = Math.max(foot + hh, Math.min(sv - hh, b));
        const c = at(a, b);
        if (hung(c[0], c[1], c[2], w, hh * 2)) continue;
        // nothing standing proud of the wall here
        let clear = true;
        for (const [p, q] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
          const e = at(a + p * w, b + q * hh * 2, 0.06), e2 = at(a + p * w, b + q * hh * 2, -0.01);
          if (S.solidAt(e[0], e[1], e[2], f.s) || S.sheet(e[0], e[1], e[2], e2[0], e2[1], e2[2], f)) { clear = false; break; }
        }
        if (!clear) continue;
        claim(c[0], c[1], c[2], w * 0.8, hh * 1.6); marks--;
        const text = EYE.has(kind) || kind === 'vent';
        D.add(kind, c, [U[0] * w / 2, 0, U[2] * w / 2], [0, h / 2, 0], { a: (text ? 0.9 : r.range(0.55, 0.9)) * soft, flip: !text && r() < 0.5 });
      }
    } else if (n[1] > 0.99 && !R && T.top && f.s) { // ---------------- broken crowns
      const thin = Math.min(su, sv), long = Math.max(su, sv), up = o[1] - (S.ground ? S.ground(mid[0], mid[2]) : 0);
      if (thin < 0.2 || thin > 0.9 || long < 0.8 || up < 0.7 || up > 12 || (F.fam !== FAM.stone && F.fam !== FAM.render)) continue;
      if (!f.edges.some(e => e[0] === CONVEX) || fbm(mid[0] * 0.15, mid[2] * 0.15, 2) < 0.42) continue;
      const q = f.v0 * 24, col = [f.m.u8[q + 16], f.m.u8[q + 17], f.m.u8[q + 18]], m = W.m(mid[0], mid[2], 2);
      const A = su > sv ? U : V, ry = Math.atan2(-A[2], A[0]), c = at(su / 2, sv / 2);
      const masonry = /brick|stone|ashlar|castle/.test(F.name);
      m.at(c[0], c[1], c[2], ry);
      if (masonry || T.top === 'rubble' && F.fam === FAM.render) {
        // courses left ragged where the wall came down
        const ch = masonry && /brick/.test(F.name) ? 0.08 : 0.16, bw = ch * 2.8, d = Math.min(thin, 0.5) / 2 - 0.01;
        let x = -long / 2 + r() * 0.3; const end = long / 2 - r() * long * 0.4;
        for (let row = 0; row < 3 && x < end; row++) {
          for (let p = x; p + bw < end; p += bw) { if (r() < 0.15) continue; m.set(scalec(col, r.range(0.85, 1.1)), f.mat); m.box(p, row * ch, -d, p + bw - 0.012, (row + 1) * ch - 0.008, d, 'd'); budget -= 0.5; }
          x += r.range(0.1, 0.5);
          if (r() < 0.4) break;
        }
      } else {
        // rebar and shards of the slab above
        const k = Math.min(6, Math.ceil(long / 0.6));
        for (let i = 0; i < k; i++) {
          const p = r.range(-long / 2, long / 2), z = r.range(-thin / 3, thin / 3), h = r.range(0.25, 0.9);
          m.set('#5a4034', MAT.rust); m.tube([[p, -0.05, z], [p, h * 0.6, z], [p + r.range(-0.25, 0.25), h, z + r.range(-0.2, 0.2)]], 0.012, 0.01, 3);
          if (i % 2 === 0) { m.set(scalec(col, 0.9), f.mat); const s = r.range(0.08, Math.min(0.25, thin / 2)); m.at(p, 0, 0, r(), 1, r.range(-0.3, 0.3)); m.box(-s, -0.05, -s, s, s, s, 'd'); m.pop(); }
          budget--;
        }
      }
      m.pop();
    }
  }

  // ---------------- floors indoors
  for (const R of W.rooms) {
    if (R.floor === null) continue;
    const T = themeIn(R), w = R.x1 - R.x0, d = R.z1 - R.z0, fam = FINISH[MAT[R.floor?.[0] || 'cfloor']]?.fam;
    if (fam === FAM.cloth) continue;
    const rugs = (W.rugs || []).filter(g => g[0] < R.x1 && g[2] > R.x0 && g[1] < R.z1 && g[3] > R.z0);
    for (let i = Math.floor(w * d / 22 * T.k * dens + r()); i > 0; i--) {
      const kind = choose(r, T.floor);
      if ((fam === FAM.wood || fam === FAM.gloss) && /crack|craze|moss/.test(kind)) continue;
      const sc = r.range(0.7, 1.3), [a, b] = SIZE[kind].map(v => v * sc), rad = Math.max(a, b) / 2;
      if (w < rad * 2 + 0.4 || d < rad * 2 + 0.4) continue;
      const x = r.range(R.x0 + rad, R.x1 - rad), z = r.range(R.z0 + rad, R.z1 - rad);
      if (rugs.some(g => x > g[0] - rad && x < g[2] + rad && z > g[1] - rad && z < g[3] + rad) || S.solidAt(x, R.y + 0.05, z) || Math.abs(W.G.height(x, z) - R.y) > 0.02) continue;
      D.floor(kind, x, R.y, z, a, b, ALIGNED.has(kind) ? (w > d ? Math.PI / 2 : 0) : r() * 6.283, { a: r.range(0.5, 0.85) * (T.soft ?? 1), lift: 0.008 });
    }
    if (R.ceil !== null && T.k > 0.35 && R.h < 8) for (let i = Math.floor(w * d / 60 * T.k + r()); i > 0; i--) {
      const s = r.range(0.8, 1.5); if (w < 4 || d < 4) break;
      D.add(r() < 0.6 ? 'damp' : 'crack', [r.range(R.x0 + 1.5, R.x1 - 1.5), R.y + R.h, r.range(R.z0 + 1.5, R.z1 - 1.5)], [s, 0, 0], [0, 0, s], { a: 0.6 * (T.soft ?? 1) });
    }
  }

  // ---------------- open ground
  const A = W.G.areas.filter(a => outside((a[0] + a[2]) / 2, (a[1] + a[3]) / 2));
  const total = A.reduce((s, a) => s + (a[2] - a[0]) * (a[3] - a[1]), 0);
  const tries = Math.min(fine ? 2500 : 900, total / 25);
  const SOFT = { kept: [['leaves', 1]], country: [['leaves', 2], ['stain', 0.5]], works: [['oil', 1], ['tyre', 1], ['litter', 1]], decay: [['leaves', 2], ['litter', 1], ['tyre', 1]], waste: [['scorch', 2], ['tyre', 2], ['oil', 1], ['craze', 1]], city: [['litter', 1]] }[DISTRICT[W.id] || 'country'];
  // favour the neighbourhood of places the story visits
  const anchors = Object.values(W.spots).filter(s => outside(s.x, s.z) && !roomAt(s.x, s.y, s.z));
  for (let i = 0; i < tries && A.length; i++) {
    let x, z;
    if (anchors.length && r() < 0.6) { const s = r.pick(anchors), t = r() * 6.283, d = 2 + r() * 22; x = s.x + Math.cos(t) * d; z = s.z + Math.sin(t) * d; }
    else { let pickA = r() * total, a = A[0]; for (const q of A) { pickA -= (q[2] - q[0]) * (q[3] - q[1]); if (pickA <= 0) { a = q; break; } } x = r.range(a[0], a[2]); z = r.range(a[1], a[3]); }
    const g = ground(x, z); if (!g || roomAt(x, g.y, z) || blocked(x, g.y, z)) continue;
    if (r() < (g.hard ? 0.55 : 0.22) * outT.k) {
      const kind = choose(r, g.hard ? outT.floor : SOFT), sc = r.range(0.8, 1.5), [a, b] = SIZE[kind].map(v => v * (kind === 'manhole' || kind === 'drain' ? 1 : sc));
      const rad = Math.max(a, b) / 2;
      const ok = [[rad, 0], [-rad, 0], [0, rad], [0, -rad]].every(([p, q]) => { const h = ground(x + p, z + q); return h && Math.abs(h.y - g.y) < (g.flat ? 0.01 : 0.5) && !!h.flat === !!g.flat; });
      if (ok) D.floor(kind, x, g.y, z, a, b, g.flat && ALIGNED.has(kind) ? r.int(0, 3) * Math.PI / 2 : r() * 6.283, { a: r.range(0.55, 0.9) * (g.hard ? 1 : 0.7), drape: g.flat ? null : (p, q) => gy(p, q, g.y), lift: g.flat ? 0.012 : 0.05 });
    } else if (!g.road && (!g.hard || r() < 0.3)) {
      if (r() > outT.cl * 0.5 || fbm(x * 0.08, z * 0.08, 2) < 0.45 || busy(x, z, 1.5)) continue;
      for (let k = r.int(2, 5); k > 0; k--) { const p = x + r.range(-1, 1), q = z + r.range(-1, 1), h = ground(p, q); if (h && !h.road) bit(outT, p, h.y, q, g.hard ? 0.7 : 1); }
    }
  }
  // along the roads
  for (const [P, hw, , , hard] of W.roads) if (hard) for (let i = 1; i < P.length - 1; i++) {
    if (r() > 0.12 * outT.k * dens) continue;
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, ry = Math.atan2(-(bx - ax), -(bz - az)), off = r.range(-0.7, 0.7) * hw;
    const x = ax - (bz - az) / L * off, z = az + (bx - ax) / L * off, g = ground(x, z); if (!g) continue;
    const kind = choose(r, outT.floor.filter(e => e[0] !== 'arrow' && e[0] !== 'drain')), [a, b] = SIZE[kind];
    if (Math.abs(off) + a / 2 > hw + 0.3) continue;
    D.floor(kind, x, g.y, z, a, b, ALIGNED.has(kind) ? ry : r() * 6.283, { a: r.range(0.5, 0.85), drape: (p, q) => gy(p, q, g.y), lift: 0.03 });
  }
  return D;
}

function nearDoor(R, x, z, d) {
  for (const [sd, L] of Object.entries(R.doors || {})) for (const [c, w] of L) {
    const px = sd === 'n' || sd === 's' ? c : sd === 'w' ? R.x0 : R.x1, pz = sd === 'n' ? R.z0 : sd === 's' ? R.z1 : c;
    if (Math.hypot(px - x, pz - z) < d + w / 2) return true;
  }
  return false;
}
