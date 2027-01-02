// Dresses a finished set from what already stands in it: fittings and wear on bare walls,
// clutter in free corners and on bare tabletops, and detail that breaks up rooflines.
import { rng, hashStr } from '../../core/util.js';
import { MODELS } from './models.js';

// What each kind of place collects.
const KINDS = {
  machine: { floor: ['reelpile', 'cablecoil', 'box', 'paperstack', 'wastebin', 'toolbox', 'cards'], top: ['reelpile', 'binders', 'deskset'], wall: ['note', 'warn', 'scuff', 'grime'], ground: ['scuff', 'grime', 'scuff'], conduit: 1, vent: 1, density: 1 },
  office: { floor: ['wastebin', 'binders', 'box', 'coatrack', 'case', 'paperstack'], top: ['deskset', 'binders'], wall: ['note', 'scuff', 'stain'], ground: ['scuff', 'grime'], vent: 1, density: 0.8 },
  grand: { floor: ['wastebin', 'case'], top: ['deskset'], wall: [], ground: ['scuff'], vent: 1, density: 0.35 },
  home: { floor: ['binders', 'case', 'box', 'books'], top: ['condiment'], wall: ['stain', 'scuff', 'crack'], ground: ['grime', 'scuff'], density: 0.7 },
  works: { floor: ['toolbox', 'cablecoil', 'mcrate', 'tank', 'box', 'wastebin'], top: ['toolbox', 'deskset'], wall: ['drips', 'crack', 'grime', 'warn', 'rust', 'stain', 'scuff'], ground: ['oil', 'grime', 'crack', 'scuff'], conduit: 1, vent: 1, density: 1.1 },
  cafe: { floor: ['wastebin', 'box'], top: ['condiment', 'tray', 'tray'], wall: ['note', 'scuff', 'stain'], ground: ['scuff', 'grime', 'stain'], vent: 1, density: 0.8 },
};
const OF = { afd: 'machine', bureau: 'machine', venice: 'machine', lab: 'machine', gallery: 'office', office: 'office', pentagon: 'grand', chiefs: 'grand', flat: 'home', home: 'home', cafe: 'cafe', bunker: 'works', checkpoint: 'works', vault: 'works' };
const TOPS = { desk: 0.79, execdesk: 0.775, termdesk: 0.75, labbench: 0.925, files: 1.32 };
const C = 0.1;

// Bounding boxes of everything that stands in the room.
function boxes(k) {
  const out = [];
  for (const b of k.g.bufs.values()) {
    if (b.key === 'decal') continue;
    const P = b.p, I = b.i;
    for (let t = 0; t < I.length; t += 3) {
      const A = I[t] * 3, B = I[t + 1] * 3, D = I[t + 2] * 3;
      const y0 = Math.min(P[A + 1], P[B + 1], P[D + 1]), y1 = Math.max(P[A + 1], P[B + 1], P[D + 1]);
      if (y1 < 0.03 || y0 > k.h - 0.03) continue;
      out.push(Math.min(P[A], P[B], P[D]), y0, Math.min(P[A + 2], P[B + 2], P[D + 2]), Math.max(P[A], P[B], P[D]), y1, Math.max(P[A + 2], P[B + 2], P[D + 2]));
    }
  }
  return new Float32Array(out);
}

// Occupancy of a wall in its own plane: which cells have something in front of them.
function survey(k, e, depth, T) {
  const nx = Math.ceil(e.len / C), ny = Math.ceil(k.h / C), occ = new Uint8Array(nx * ny), c = Math.round(Math.cos(e.ry)), s = Math.round(Math.sin(e.ry));
  for (let t = 0; t < T.length; t += 6) {
    const ax = T[t] - e.x, az = T[t + 2] - e.z, bx = T[t + 3] - e.x, bz = T[t + 5] - e.z;
    const wa = ax * s + az * c, wb = bx * s + bz * c, w0 = Math.min(wa, wb), w1 = Math.max(wa, wb);
    if (w1 < 0.008 || w0 > depth) continue;
    const ua = ax * c - az * s + e.len / 2, ub = bx * c - bz * s + e.len / 2, u0 = Math.min(ua, ub), u1 = Math.max(ua, ub), v0 = T[t + 1], v1 = T[t + 4];
    if (u1 < 0 || u0 > e.len) continue;
    // skirting and cornices run the whole wall
    if (u1 - u0 > e.len * 0.8 && v1 - v0 < 0.2 && w1 < 0.1) continue;
    for (let j = Math.max(0, Math.floor(v0 / C)); j <= Math.min(ny - 1, Math.floor(v1 / C)); j++) for (let i = Math.max(0, Math.floor(u0 / C)); i <= Math.min(nx - 1, Math.floor(u1 / C)); i++) occ[j * nx + i] = 1;
  }
  const cells = (u, v, w, h, f) => { for (let j = Math.floor((v - h / 2) / C); j <= Math.floor((v + h / 2) / C); j++) for (let i = Math.floor((u - w / 2) / C); i <= Math.floor((u + w / 2) / C); i++) { if (i < 0 || j < 0 || i >= nx || j >= ny) { if (f(-1)) return true; continue; } if (f(j * nx + i)) return true; } return false; };
  return {
    free: (u, v, w, h) => !cells(u, v, w, h, i => i < 0 || occ[i]),
    take: (u, v, w, h) => cells(u, v, w, h, i => { if (i >= 0) occ[i] = 1; }),
    at: (u, w) => { const x = u - e.len / 2; return [e.x + x * c + w * s, e.z - x * s + w * c]; },
  };
}

function fittings(g, kind, r) {
  switch (kind) {
    case 'outlet': g.plain('#d8d0bc', 0.4).box(-0.04, -0.06, 0, 0.04, 0.06, 0.012, 'z'); g.plain('#1a1a1a').box(-0.012, 0.015, 0.012, 0.012, 0.035, 0.014, 'z').box(-0.012, -0.035, 0.012, 0.012, -0.015, 0.014, 'z'); break;
    case 'switch': g.plain('#d8d0bc', 0.4).box(-0.04, -0.06, 0, 0.04, 0.06, 0.012, 'z'); g.plain('#e8e0cc', 0.3).box(-0.008, -0.01, 0.012, 0.008, 0.02, 0.028, 'z'); break;
    case 'stat': g.plain('#c8b890', 0.4).box(-0.06, -0.05, 0, 0.06, 0.05, 0.035, 'z'); g.plain('#222', 0.2).box(-0.035, 0.0, 0.035, 0.035, 0.025, 0.038, 'z'); break;
    case 'vent': g.plain('#b8b8b0', 0.5, 0.4).box(-0.3, -0.15, 0, 0.3, 0.15, 0.02, 'z'); g.plain('#151515', 0.9).box(-0.27, -0.12, 0.02, 0.27, 0.12, 0.022, 'z');
      g.plain('#a8a8a0', 0.5, 0.4); for (let i = 0; i < 7; i++) { g.push(0, -0.1 + i * 0.033, 0.03, 0, 1, 0.6); g.box(-0.27, -0.014, -0.003, 0.27, 0.014, 0.003, '', { bev: 0 }); g.pop(); } break;
    case 'junction': g.plain('#7a7e80', 0.5, 0.6).box(-0.1, -0.12, 0, 0.1, 0.12, 0.08, 'z'); g.plain('#8a8e90', 0.5, 0.6).box(-0.085, -0.105, 0.08, 0.085, 0.105, 0.09, 'z'); g.plain('#b02a20', 0.4).box(0.03, -0.03, 0.09, 0.05, 0.03, 0.12, 'z'); break;
    case 'alarm': g.plain('#a82018', 0.4).box(-0.06, -0.08, 0, 0.06, 0.08, 0.05, 'z'); g.plain('#e8e8e0').box(-0.03, -0.02, 0.05, 0.03, 0.01, 0.065, 'z'); break;
    case 'shelf': {
      g.set('oak', '#c8a888').box(-0.45, -0.015, 0, 0.45, 0.015, 0.24, 'z'); g.plain('#333', 0.5, 0.6); for (const x of [-0.3, 0.3]) g.box(x - 0.01, -0.15, 0, x + 0.01, -0.015, 0.18, 'z');
      let x = -0.42; while (x < 0.3) { const t = r.range(0.03, 0.06), h = r.range(0.16, 0.26); if (r() < 0.15) { g.plain(r.pick(['#a85a3a', '#4a7a8a', '#d8d0c0']), 0.3).cyl(x + 0.06, 0.015, 0.12, 0.05, r.range(0.08, 0.18), 10); x += 0.14; continue; } g.plain(r.pick(['#6a2420', '#2a3440', '#8a6a40', '#34402c', '#a89a78', '#b06a2a']), 0.7).box(x, 0.015, 0.03, x + t - 0.004, 0.015 + h, 0.2, 'zy', { bev: 0 }); x += t; }
      break;
    }
  }
}

function interior(k, K, r, share) {
  const g = k.g, L = k.L, marks = Object.values(L.marks), age = k.look.age?.[0] ?? 0.5;
  const clearOfMarks = (x, z, d) => marks.every(m => Math.hypot(m[0] - x, m[1] - z) > d) && !(L.arena && Math.hypot(L.arena[0] - x, L.arena[1] - z) < L.arena[2] + 0.5) && !(L.gates || []).some(z0 => Math.abs(z0 - z) < 1.2) && !(k.spots.wall && Math.hypot(k.spots.wall[0] - x, k.spots.wall[2] - z) < 2);
  const narrow = (x, z) => !L.areas.some(a => x > a[0] - 0.5 && x < a[2] + 0.5 && z > a[1] - 0.5 && z < a[3] + 0.5 && Math.min(a[2] - a[0], a[3] - a[1]) > 4.5);
  const walls = (k.walls || []).filter(e => e.len > 1.2 && !(k.skipWall && k.skipWall(e)));
  const T = boxes(k), S = walls.map(e => ({ e, near: survey(k, e, 0.25, T), deep: survey(k, e, 0.9, T) }));
  const wains = k.wains || 0;
  for (const { e, near, deep } of S) {
    const n = e.len * K.density * share;
    const spot = (sv, w, h, v0, v1, tries = 8) => { for (let i = 0; i < tries; i++) { const u = r.range(w / 2 + 0.2, Math.max(w / 2 + 0.21, e.len - w / 2 - 0.2)), v = r.range(v0, Math.max(v0, v1)); if (sv.free(u, v, w, h)) { near.take(u, v, w + 0.2, h + 0.2); sv.take(u, v, w + 0.3, h + 0.2); return [u, v]; } } return null; };
    const fit = (kind, w, h, v0, v1 = v0) => { const p = spot(near, w, h, v0, v1); if (!p) return null; const [x, z] = near.at(p[0], 0); g.push(x, p[1], z, e.ry); fittings(g, kind, r); g.pop(); return p; };
    const count = per => { const x = n * per; return Math.floor(x) + (r() < x % 1 ? 1 : 0); };
    for (let i = count(0.35); i--;) fit('outlet', 0.15, 0.2, 0.35);
    for (let i = count(0.12); i--;) fit(r.pick(['switch', 'stat', 'switch']), 0.2, 0.2, 1.3, 1.5);
    if (K.vent) for (let i = count(0.15); i--;) { const p = fit('vent', 0.7, 0.4, Math.min(k.h - 0.45, 2.5)); if (p) { const [x, z] = near.at(p[0], 0); k.mark('grime', x, p[1] + 0.05, z, 1.1, 0.8, e.ry, { a: 0.5 * age + 0.15 }); } }
    if (K.conduit) for (let i = count(0.14); i--;) {
      const p = spot(near, 0.3, k.h - 1.3, 1.1 + (k.h - 1.3) / 2, 1.1 + (k.h - 1.3) / 2);
      if (p) { const [x, z] = near.at(p[0], 0); g.push(x, 1.3, z, e.ry); fittings(g, r() < 0.7 ? 'junction' : 'alarm', r); g.plain('#8a8e90', 0.45, 0.7).rod([0, 0.1, 0.03], [0, k.h - 1.3, 0.03], 0.016, 6); for (let y = 0.5; y < k.h - 1.4; y += 0.8) g.box(-0.03, y, 0, 0.03, y + 0.03, 0.05, 'z', { bev: 0 }); g.pop(); }
    }
    if (K === KINDS.home || K === KINDS.office) for (let i = count(0.1); i--;) fit('shelf', 1.0, 0.5, 1.75, 1.9);
    // clutter on the floor
    for (let i = count(0.3); i--;) {
      const name = r.pick(K.floor), md = MODELS[name]; if (!md) continue;
      const w = Math.max(md.size[0], 0.3), d = Math.max(md.size[2], 0.3), h = Math.max(md.size[1], 0.3);
      const p = spot(deep, w + 0.1, h, h / 2 + 0.06, h / 2 + 0.06); if (!p) continue;
      const [x, z] = deep.at(p[0], d / 2 + 0.06);
      if (narrow(x, z) || !clearOfMarks(x, z, 1.1) || k.extras.some(q => Math.hypot(q.x - x, q.z - z) < 1)) continue;
      k.m(name, x, 0, z, e.ry + r.range(-0.3, 0.3));
      if (name === 'box' && r() < 0.5) k.m('box', x, md.size[1], z, e.ry + r.range(-0.5, 0.5), 0.8);
    }
    // wear on the wall
    if (K.wall.length) for (let i = count(0.5 * (0.5 + age)); i--;) {
      const name = r.pick(K.wall), small = name === 'note' || name === 'warn', low = name === 'scuff' || name === 'grime', hang = name === 'drips' || name === 'rust';
      const s = small ? r.range(0.18, 0.26) : r.range(0.7, 1.3), v = low ? 0.45 + s * 0.2 : hang ? k.h - s * 0.6 - 0.1 : small ? r.range(1.3, 1.7) : r.range(Math.max(1.0, wains + 0.5), k.h - 0.7);
      const p = spot(near, s * 0.7, Math.min(s * 0.7, 0.8), v, v, 5); if (!p) continue;
      const [x, z] = near.at(p[0], 0);
      k.mark(name, x, p[1], z, s, hang ? s * 1.2 : s, e.ry, { a: small ? 1 : Math.min(1, 0.35 + age * 0.6), spin: small ? r.range(-0.08, 0.08) : name === 'crack' || name === 'stain' ? r() * 6 : 0 });
    }
  }
  // floor and ceiling
  const area = L.areas.reduce((s, a) => s + (a[2] - a[0]) * (a[3] - a[1]), 0);
  const anywhere = () => { const a = r.pick(L.areas); return [r.range(a[0] + 0.3, a[2] - 0.3), r.range(a[1] + 0.3, a[3] - 0.3)]; };
  for (let i = Math.min(40, Math.round(area * 0.12 * K.density * share * (0.4 + age))); i--;) {
    const [x, z] = anywhere(), name = r.pick(K.ground); k.mark(name, x, 0.008, z, r.range(0.8, 1.8), undefined, null, { a: (name === 'oil' ? 0.4 : 0.2) + age * 0.3, spin: r() * 6, r: name === 'oil' ? 0.25 : 0.8 });
  }
  if (age > 0.45) for (let i = Math.round(area * 0.03 * share * age); i--;) { const [x, z] = anywhere(); k.mark('stain', x, k.h, z, r.range(0.8, 1.6), undefined, 'down', { a: 0.5 }); }
  // things left on tables and desks
  const tops = [...(k.tops || []), ...g.placed.filter(p => TOPS[p.name] && Math.abs(p.hi[1] - p.lo[1] - TOPS[p.name]) < 0.5).map(p => [p.lo[0] + 0.1, p.lo[2] + 0.1, p.hi[0] - 0.1, p.hi[2] - 0.1, p.lo[1] + TOPS[p.name], p.name])];
  for (const [x0, z0, x1, z1, y, name] of tops) {
    const list = name === 'files' ? ['binders', 'box', 'reelpile'].filter(q => K.floor.includes(q) || K.top.includes(q)) : name === 'labbench' ? ['toolbox', 'binders'] : K.top;
    if (!list.length) continue;
    const busy = [...g.placed, ...(k.busy || [])].filter(p => Math.abs(p.lo[1] - y) < 0.08);
    for (let i = name === 'files' ? (r() < 0.3 ? 1 : 0) : Math.max(1, Math.round((x1 - x0) * (z1 - z0) * 2.2 * share * K.density)); i--;) {
      const what = r.pick(list), md = MODELS[what]; if (!md) continue; const rad = Math.max(md.size[0], md.size[2]) / 2;
      for (let t = 0; t < 6; t++) {
        const x = r.range(x0 + rad * 0.7, Math.max(x0 + rad * 0.7, x1 - rad * 0.7)), z = r.range(z0 + rad * 0.7, Math.max(z0 + rad * 0.7, z1 - rad * 0.7));
        if (busy.some(p => x > p.lo[0] - rad && x < p.hi[0] + rad && z > p.lo[2] - rad && z < p.hi[2] + rad)) continue;
        k.m(what, x, y, z, (name === 'files' || what === 'binders' ? r.int(0, 3) * Math.PI / 2 + r.range(-0.2, 0.2) : r() * 6.28), what === 'box' ? 0.7 : 1); busy.push(g.placed[g.placed.length - 1]);
        if (r() < 0.5) k.mark('ring', x + rad + 0.05, y, z, 0.12, 0.12, null, { a: 0.6 });
        break;
      }
    }
  }
  // fittings overhead
  if (K.vent && k.h < 5) for (let i = Math.round(area / 14 * share); i--;) {
    const [x, z] = anywhere(); if (k.lamps.some(l => Math.hypot(l.x - x, l.z - z) < 1.1)) continue;
    if (r() < 0.5) { g.plain('#c8c8c0', 0.5, 0.3); for (let j = 0; j < 4; j++) { const s = 0.28 - j * 0.065; g.box(x - s, k.h - 0.012 - j * 0.012, z - s, x + s, k.h - j * 0.012, z + s, 'Y', { bev: 0 }); } g.plain('#222').box(x - 0.05, k.h - 0.052, z - 0.05, x + 0.05, k.h - 0.04, z + 0.05, 'Y', { bev: 0 }); }
    else { g.plain('#b08a48', 0.3, 1).cyl(x, k.h - 0.06, z, 0.012, 0.06, 6, 0.012, 2).cyl(x, k.h - 0.065, z, 0.03, 0.006, 8, 0.03, 2); }
  }
}

// Parapets, vents, aerials and downpipes that break the outline of a flat-roofed building.
export function roofline(k, x0, z0, x1, z1, y, { mat = 'concrete', c = '#a8a49c', n = 4, r = k.r } = {}) {
  const g = k.g, t = 0.3;
  g.set(mat, c).box(x0, y, z0, x1, y + 0.7, z0 + t, 'y').box(x0, y, z1 - t, x1, y + 0.7, z1, 'y').box(x0, y, z0 + t, x0 + t, y + 0.7, z1 - t, 'yzZ').box(x1 - t, y, z0 + t, x1, y + 0.7, z1 - t, 'yzZ');
  if (!k.d) return;
  for (let i = 0; i < n; i++) k.m(i % 3 === 2 ? 'ac' : 'roofvent', r.range(x0 + 3, x1 - 3), y, r.range(z0 + 2, z1 - 2), r.int(0, 3) * Math.PI / 2, i % 3 === 2 ? 2.2 : r.range(0.9, 1.5));
  const ax = r.range(x0 + 2, x1 - 2), az = r.range(z0 + 2, z1 - 2), h = r.range(4, 8);
  g.plain('#6a6c70', 0.5, 0.7).rod([ax, y, az], [ax, y + h, az], 0.05, 5);
  for (let i = 0; i < 4; i++) g.rod([ax - 0.8 + i * 0.12, y + h - 1.5 + i * 0.35, az], [ax + 0.8 - i * 0.12, y + h - 1.5 + i * 0.35, az], 0.02, 4);
  g.set(mat, c).box(x0 + (x1 - x0) * 0.6, y, z0 + 2, x0 + (x1 - x0) * 0.6 + 4, y + 3, z0 + 6, 'y');
  g.plain('#5a5c60', 0.5, 0.6);
  for (const x of [x0 + 0.4, x1 - 0.4]) { g.rod([x, 0.2, z1 + 0.1], [x, y, z1 + 0.1], 0.07, 6); k.mark('rust', x + 0.3, y - 1.5, z1, 1.2, 2.6, 0, { a: 0.6 }); }
}

export function dress(k) {
  const kind = k.dressAs || OF[k.id]; if (!kind || !k.walls) return;
  const r = rng(hashStr(k.id + ':' + k.v) + 7);
  interior(k, KINDS[kind], r, k.q.dress ?? 1);
}
