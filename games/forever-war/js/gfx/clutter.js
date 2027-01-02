// Render-only dressing generated for every place: wear, decals and clutter.
// Nothing here touches the simulation.
import { rng, hashStr } from '../util.js';
import { PROPS } from '../proptable.js';

const CLEAN = { sickbay: 0.25, ward: 0.2, archive: 0.2, office: 0.35, flat: 0.4, club: 0.45, skye: 0.15, threshold: 0.2, return: 0.4, bridge: 0.5, mall: 0.6 };
const ROUGH = { wreck: 1.6, slum: 1.5, hold: 1.3, corridor: 1.2, sadewar: 1.4, london: 1.2, range: 1.2 };
export const grimeOf = W => CLEAN[W.id] ?? ROUGH[W.id] ?? (W.indoor ? 0.8 : 1);

// Cells of decals.webp.
export const DECAL = { stain: 0, oil: 1, crack: 2, web: 3, scorch: 4, leak: 5, rust: 6, hazard: 7, number: 8, chevron: 9, warn: 10, grate: 11, manhole: 12, paper: 13, tyre: 14, moss: 15 };

const THEMES = {
  ship: { floor: ['stain', 'scuff', 'scuff', 'oil', 'grate'], wall: ['leak', 'rust', 'leak', 'warn', 'number'], bits: 'tech', marks: true },
  army: { floor: ['stain', 'scuff', 'scuff', 'crack', 'paper'], wall: ['leak', 'crack', 'leak', 'warn'], bits: 'army' },
  clean: { floor: ['scuff'], wall: [], bits: 'clean' },
  home: { floor: ['scuff', 'paper'], wall: [], bits: 'home' },
  bar: { floor: ['stain', 'stain', 'scuff', 'paper'], wall: ['leak'], bits: 'bar' },
  ruin: { floor: ['scorch', 'scorch', 'crack', 'web', 'oil', 'stain'], wall: ['scorch', 'web', 'leak', 'rust'], bits: 'ruin' },
  street: { floor: ['stain', 'oil', 'crack', 'web', 'manhole', 'grate', 'paper', 'tyre'], wall: ['leak', 'crack', 'moss', 'stain'], bits: 'street' },
  port: { floor: ['stain', 'oil', 'tyre', 'crack', 'manhole', 'grate'], wall: ['leak', 'warn'], bits: 'tech', marks: true },
  court: { floor: ['moss', 'crack', 'stain'], wall: ['moss', 'leak', 'crack'], bits: 'court' },
  base: { floor: ['stain', 'oil', 'tyre', 'scorch'], wall: [], bits: 'base' },
  war: { floor: ['scorch', 'scorch', 'scorch', 'oil'], wall: [], bits: 'war' },
  glass: { floor: ['web', 'crack'], wall: [], bits: 'war' },
  field: { floor: ['scuff', 'scorch'], wall: [], bits: 'war' },
  wild: { floor: [], wall: [], bits: 'wild' },
  farm: { floor: ['tyre', 'stain'], wall: [], bits: 'wild' },
  lounge: { floor: [], wall: [], bits: 'lounge' },
  mall: { floor: ['scuff', 'scuff', 'paper'], wall: [], bits: 'clean' },
  road: { floor: [], wall: [], bits: 'road' },
};
const THEME_OF = {
  classroom: 'army', barracks: 'army', range: 'army', hall: 'ship', armory: 'ship', mess: 'ship', bay: 'ship', corridor: 'ship', bridge: 'ship', hold: 'ship', wreck: 'ruin',
  sickbay: 'clean', ward: 'clean', archive: 'clean', office: 'clean', flat: 'home', club: 'bar', tavern: 'bar', mall: 'mall', 'course-trike': 'road',
  slum: 'street', london: 'street', port: 'port', return: 'port', courtyard: 'court',
  charon: 'base', course: 'base', darkside: 'base', stargate: 'base', sade: 'base', missouri: 'base', sadewar: 'war', tet: 'war', crater: 'glass', raid: 'war',
  freehold: 'farm', home: 'farm', simfield: 'farm', park: 'wild', beach: 'wild', jungle: 'wild', camp: 'wild', flower: 'wild', threshold: 'wild', pinnacle: 'wild', sea: 'wild', skye: 'lounge', stasis: 'field',
};
export const themeOf = W => THEME_OF[W.id] || null;

const PEBBLES = ['rock1', 'rock3', 'rock4', 'rock5'];
// A few shared finishes, so that clutter costs few draw calls.
const FINISH = { satin: { rough: 0.5 }, matte: { rough: 0.85 }, gloss: { rough: 0.2 }, steel: { rough: 0.4, metal: 0.7 } };
// Outlines of turned things, [radius, height] in metres.
export const OUTLINES = {
  sack: [[0.2, 0], [0.3, 0.07], [0.33, 0.2], [0.3, 0.34], [0.22, 0.46], [0.1, 0.55], [0.035, 0.6], [0.08, 0.67], [0, 0.7]],
  bottle: [[0.036, 0], [0.038, 0.17], [0.03, 0.21], [0.014, 0.25], [0.014, 0.31], [0, 0.31]],
  tumbler: [[0.03, 0], [0.04, 0.1], [0.035, 0.1], [0.03, 0.075], [0, 0.075]],
  goblet: [[0.035, 0], [0.006, 0.012], [0.006, 0.09], [0.04, 0.13], [0.042, 0.17], [0.036, 0.19], [0, 0.16]],
  cask: [[0.21, 0], [0.25, 0.15], [0.27, 0.35], [0.25, 0.55], [0.21, 0.7], [0.19, 0.7], [0.19, 0.68], [0, 0.68]],
  urn: [[0.16, 0], [0.17, 0.05], [0.1, 0.1], [0.12, 0.16], [0.28, 0.3], [0.36, 0.46], [0.4, 0.5], [0.4, 0.56], [0.34, 0.56], [0.32, 0.5], [0, 0.5]],
  can: [[0.09, 0], [0.1, 0.015], [0.1, 0.4], [0.08, 0.46], [0.04, 0.49], [0, 0.49]],
  bin: [[0.13, 0], [0.16, 0.45], [0.15, 0.45], [0.13, 0.3], [0, 0.3]],
  pot: [[0.17, 0], [0.13, 0.3], [0.16, 0.34], [0.16, 0.42], [0, 0.42]],
};

// Returns { geo, props, decals, hide } for a world; `hide` holds shapes of the world that clutter replaces. `amount` scales the count (0..1.2).
// geo entries use the same shape records as World.geo; decals are
// { cell, x, y, z, w, h, r, wall, a } with y absolute.
export function clutter(W, amount = 1) {
  const out = { geo: [], props: [], decals: [], hide: new Set() }, name = themeOf(W);
  if (!name || amount <= 0) return out;
  const T = THEMES[name], R = rng(hashStr(W.id + '/clutter')), [x0, z0, x1, z1] = W.bounds, grime = grimeOf(W);
  const count = n => Math.round(n * amount);
  const anchors = Object.values(W.anchors);
  const ground = (x, z) => (W.indoor ? 0 : W.ground(x, z));
  const clearOf = (x, z, r) => !anchors.some(a => Math.hypot(a.x - x, a.z - z) < r);
  const flatAt = (x, z, r) => W.indoor || W.t.none || Math.max(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => Math.abs(W.ground(x + a, z + b) - W.ground(x, z)))) < r * 0.25;
  const dry = (x, z) => W.water === null || W.ground(x, z) > W.water + 0.2;
  const put = (k, mat, x, y, z, o) => { const { fin, ...rest } = o; out.geo.push({ k, mat, x, y, z, r: 0, clutter: true, ...(mat === 'plain' ? FINISH[fin || 'satin'] : null), ...rest }); };
  const box = (mat, x, y, z, w, h, d, o = {}) => put('box', mat, x, y, z, { w, h, d, ...o });
  const cyl = (mat, x, y, z, rad, h, o = {}) => put('cyl', mat, x, y, z, { rad, h, seg: 10, ...o });
  const turned = (mat, shape, x, y, z, s = 1, o = {}) => put('turned', mat, x, y, z, { pts: s === 1 ? OUTLINES[shape] : OUTLINES[shape].map(([r, h]) => [r * s, h * s]), seg: 10, ...o });

  // footprints of everything standing in the way, including shapes without colliders
  const taken = [];
  for (const g of W.geo) {
    if (W.indoor && g.k === 'box' && (g.y + g.h <= 0.005 || g.y >= W.ceil - 0.01 || g.x < x0 || g.x > x1 || g.z < z0 || g.z > z1
      || (Math.max(g.w, g.d) > 0.8 * Math.min(x1 - x0, z1 - z0) && Math.min(g.w, g.d) < 0.6))) continue; // the shell of the room and its trim
    if (g.k === 'box' || (g.k === 'bldg' && !g.round)) taken.push({ x: g.x, z: g.z, hw: g.w / 2, hd: g.d / 2, y0: g.y, y1: g.y + g.h, cs: Math.cos(g.r || 0), sn: Math.sin(g.r || 0), g });
    else if (g.k === 'cyl' || g.k === 'bldg') taken.push({ x: g.x, z: g.z, rad: g.rad ?? g.w / 2, y0: g.y, y1: g.y + g.h, g });
    else if (g.k === 'pane' || g.k === 'sign') taken.push({ x: g.x, z: g.z, hw: (g.w || 4) / 2 + 0.15, hd: 0.3, y0: g.y - (g.h || 1) / 2 - 0.15, y1: g.y + (g.h || 1) / 2 + 0.15, cs: Math.cos(g.r || 0), sn: Math.sin(g.r || 0), g });
  }
  for (const p of W.props) {
    const P = PROPS[p.m]; if (!P || p.deco) continue;
    const s = p.s || 1, cs = Math.cos(p.r || 0), sn = Math.sin(p.r || 0), ox = (P[1] + P[3]) / 2 * s, oz = (P[2] + P[4]) / 2 * s;
    taken.push({ x: p.x + ox * cs + oz * sn, z: p.z - ox * sn + oz * cs, hw: (P[3] - P[1]) / 2 * s, hd: (P[4] - P[2]) / 2 * s, y0: p.y || 0, y1: (p.y || 0) + P[5] * s, cs, sn, p });
  }
  const hits = (t, x, z, pad) => {
    const dx = x - t.x, dz = z - t.z;
    return t.rad !== undefined ? Math.hypot(dx, dz) < t.rad + pad : Math.abs(dx * t.cs - dz * t.sn) < t.hw + pad && Math.abs(dx * t.sn + dz * t.cs) < t.hd + pad;
  };
  const busy = (x, z, pad, y0 = -1, y1 = 2, skip) => taken.some(t => t !== skip && t.y1 > y0 && t.y0 < y1 && hits(t, x, z, pad));
  const claim = (x, z, rad, y0 = 0, y1 = 1) => taken.push({ x, z, rad, y0, y1 });

  // ------------------------------------------------------------ decals
  const area = (x1 - x0) * (z1 - z0);
  const floorDecal = (kind, x, z, r = R() * 6.283) => {
    const k = kind === 'scuff' ? 'stain' : kind;
    const size = { stain: [1.2, 3], oil: [0.8, 1.8], crack: [1.2, 2.2], web: [1, 1.8], scorch: W.indoor ? [2, 4] : [4, 9], hazard: [1.6, 2.2], chevron: [1, 1.4], grate: [0.7, 0.9], manhole: [1, 1.1], paper: [0.9, 1.4], tyre: [2.5, 4], moss: [1.5, 3] }[k];
    const s = R.range(...size) * (W.indoor || ['scorch', 'grate', 'manhole'].includes(k) ? 1 : 1.25);
    const square = ['hazard', 'chevron', 'grate', 'manhole'].includes(k);
    if (busy(x, z, s * 0.3, -0.5, 0.3) && !['stain', 'scorch'].includes(k)) return false;
    if (!dry(x, z) || !flatAt(x, z, s / 2)) return false;
    out.decals.push({ cell: DECAL[k], x, y: ground(x, z), z, w: s, h: s, r: square ? Math.round(r / 1.5708) * 1.5708 : r, a: kind === 'scuff' ? 0.35 : k === 'stain' ? 0.55 : k === 'scorch' ? (name === 'base' ? 0.5 : name === 'field' ? 0.35 : 0.75) : k === 'tyre' || k === 'oil' ? 0.7 : 0.85 });
    return true;
  };
  if (T.floor.length) {
    const n = count(Math.min(W.indoor ? 30 : 40, area / (W.indoor ? 16 : 200)) * Math.min(1.4, 0.4 + grime * 0.6));
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      let x = R.range(x0 + 1, x1 - 1), z = R.range(z0 + 1, z1 - 1);
      const kind = R.pick(T.floor);
      // battle scars gather around the fighting and the works
      if (!W.indoor && anchors.length && R() < 0.7) { const a = R.pick(anchors), d = R.range(3, 22), t = R() * 6.283; x = a.x + Math.cos(t) * d; z = a.z + Math.sin(t) * d; }
      if (name === 'farm' && W.paths.length && W.pathDist(x, z) > 1) continue;
      if (floorDecal(kind, x, z)) i++;
    }
    // painted markings belong at thresholds and beside machinery
    if (T.marks) for (const p of W.props) {
      if (p.tag || p.deco || (p.y || 0) > 0.5) continue;
      const P = PROPS[p.m]; if (!P) continue;
      const fx = Math.sin(p.r || 0), fz = Math.cos(p.r || 0), reach = P[4] * (p.s || 1);
      if (p.m === 'door') { const s = fx * ((x0 + x1) / 2 - p.x) + fz * ((z0 + z1) / 2 - p.z) < 0 ? -0.7 : 0.7; out.decals.push({ cell: DECAL.hazard, x: p.x + fx * s, y: ground(p.x, p.z), z: p.z + fz * s, w: 2.4, h: 1.1, r: p.r || 0, a: 0.7 }); }
      else if (['console', 'gen', 'lsu', 'oxybin', 'hatch', 'gtank', 'rack', 'server'].includes(p.m) && R() < 0.3) {
        const x = p.x + fx * (reach + 0.5), z = p.z + fz * (reach + 0.5);
        if (!busy(x, z, 0.3, -0.5, 0.3)) { const chev = R() < 0.25; out.decals.push({ cell: chev ? DECAL.chevron : DECAL.hazard, x, y: ground(x, z), z, w: chev ? 1 : 1.5, h: chev ? 1 : 0.8, r: p.r || 0, a: 0.65 }); }
      }
    }
    for (const e of W.emitters) if (e.kind === 'fire' && (e.y || 0) < 3) out.decals.push({ cell: DECAL.scorch, x: e.x, y: ground(e.x, e.z), z: e.z, w: 3 + (e.s || 1) * 3, h: 3 + (e.s || 1) * 3, r: R() * 6, a: 0.9 });
    for (const c of W.craters) if (name === 'war' && c.r < 14 && Math.abs(c.x) < x1 && c.z > z0 && c.z < z1) out.decals.push({ cell: DECAL.scorch, x: c.x, y: ground(c.x, c.z), z: c.z, w: c.r * 2.6, h: c.r * 2.6, r: R() * 6, a: 0.8 });
  }

  // Walls that face the playable floor: { x, z, nx, nz, len, h, t }
  const walls = [];
  if (W.indoor && W.roomDef) {
    const H = W.roomDef.h;
    walls.push({ x: 0, z: z1, nx: 0, nz: -1, len: x1 - x0, h: H }, { x: 0, z: z0, nx: 0, nz: 1, len: x1 - x0, h: H }, { x: x1, z: 0, nx: -1, nz: 0, len: z1 - z0, h: H }, { x: x0, z: 0, nx: 1, nz: 0, len: z1 - z0, h: H });
  } else for (const t of taken) {
    const g = t.g; if (!g || g.r || g.rx || g.rz || g.y > 0.5 || g.h < 2.2 || !(g.k === 'bldg' || (g.k === 'box' && !['glow', 'glass', 'plain'].includes(g.mat)))) continue;
    if (Math.max(x0 - g.x, g.x - x1, 0) > g.w / 2 + 12 || Math.max(z0 - g.z, g.z - z1, 0) > g.d / 2 + 12) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = g.x + nx * g.w / 2, z = g.z + nz * g.d / 2, len = nx ? g.d : g.w;
      if (len < 3 || x < x0 - 14 || x > x1 + 14 || z < z0 - 14 || z > z1 + 14) continue;
      // leave out faces hemmed in by the next block or wall
      if (taken.some(o => o !== t && o.g && o.y1 - o.y0 > 2 && [0.8, 1.8, 2.8].some(d => hits(o, x + nx * d, z + nz * d, 0)))) continue;
      walls.push({ x, z, nx, nz, len, h: g.h, t, g });
    }
  }
  const onWall = (w, u, off) => [w.x + w.nz * u + w.nx * off, w.z - w.nx * u + w.nz * off];
  const facing = w => Math.atan2(w.nx, w.nz);
  const low = W.indoor && W.roomDef?.trim ? 1.05 : 0.15, high = w => (W.indoor ? w.h - (W.roomDef.trim ? 0.45 : 0.1) : Math.min(w.h, 6));

  let numbers = 1;
  if (T.wall.length) for (const w of walls) {
    const n = count(w.len / (W.indoor ? 5 : 10) * Math.min(1.3, grime));
    for (let i = 0; i < n; i++) {
      let k = R.pick(T.wall); if (k === 'number' && numbers-- <= 0) k = 'leak';
      const s = { leak: [1.4, 2.4], rust: [1, 1.8], warn: [0.5, 0.7], number: [0.7, 1], hazard: [1.4, 2], crack: [1.2, 2], web: [1.2, 2], scorch: [1.8, 3], moss: [1.2, 2], stain: [1.5, 2.5] }[k];
      const size = Math.min(R.range(...s), high(w) - low); if (size < 0.4) continue;
      const y = k === 'leak' || k === 'rust' ? high(w) - size / 2 : k === 'moss' || k === 'hazard' ? low + size / 2 : k === 'warn' || k === 'number' ? Math.min(high(w) - size / 2, 1.7) : R.range(low + size / 2, Math.max(low + size / 2, Math.min(high(w), 3.5) - size / 2));
      const u = R.range(-w.len / 2 + size, w.len / 2 - size), [x, z] = onWall(w, u, 0.012);
      if (busy(x + w.nx * 0.2, z + w.nz * 0.2, size * 0.45, y - size / 2, y + size / 2, w.t)) continue;
      if (w.g?.k === 'bldg' && !['leak', 'moss', 'stain'].includes(k)) continue;
      claim(x, z, size * 0.5, y - size / 2, y + size / 2);
      out.decals.push({ cell: DECAL[k], x, y: ground(x, z) + y, z, w: size, h: size, r: facing(w), wall: true, spin: ['crack', 'web', 'scorch', 'stain'].includes(k) ? R() * 6 : 0, a: w.g?.k === 'bldg' ? 0.6 : 0.85 });
    }
  }

  // ------------------------------------------------------------ small things along the walls
  const along = (every, depth, f, pad = 0.4, most = 40) => {
    let left = Math.ceil(most * amount);
    const total = walls.reduce((s, w) => s + w.len, 0); every = Math.max(every, total * Math.max(0.3, amount) / left);
    for (const w of walls) for (let u = -w.len / 2 + 0.8 + R() * every; u < w.len / 2 - 0.8; u += every * R.range(0.6, 1.4) / Math.max(0.3, amount)) {
      const [x, z] = onWall(w, u, depth);
      if (busy(x, z, pad, 0.05, 1.2, w.t) || !clearOf(x, z, 1.6)) continue;
      if (!W.indoor && (x < x0 - 10 || x > x1 + 10 || z < z0 - 10 || z > z1 + 10)) continue;
      if (left-- <= 0) return;
      f(w, u, x, z, facing(w)); claim(x, z, pad + 0.3);
    }
  };
  // a fixture flat on the wall
  const fixture = (w, u, y, bw, bh, t, o) => { const [x, z] = onWall(w, u, t / 2 + (o.off || 0)); box(o.mat || 'plain', x, y, z, bw, bh, t, { r: facing(w), noshadow: true, ...o }); };
  const wallFree = (w, u, y, r) => { const [x, z] = onWall(w, u, 0.2); if (busy(x, z, r, y - r, y + r, w.t)) return false; claim(x, z, r, y - r, y + r); return true; };
  const cases = (x, z, r, cols) => {
    const n = R.int(1, 3);
    for (let i = 0; i < n; i++) {
      const w = R.range(0.35, 0.6), h = R.range(0.2, 0.4), d = R.range(0.3, 0.4), o = (i - (n - 1) / 2) * 0.62, cx = x + Math.cos(r) * o, cz = z - Math.sin(r) * o, c = R.pick(cols), rr = r + R.range(-0.2, 0.2);
      const part = (u, y, v, pw, ph, pd, o) => box('plain', cx + Math.cos(rr) * u + Math.sin(rr) * v, y, cz - Math.sin(rr) * u + Math.cos(rr) * v, pw, ph, pd, { r: rr, noshadow: true, sharp: true, ...o });
      box('plain', cx, 0, cz, w, h, d, { r: rr, c });
      part(0, h * 0.66, 0, w + 0.012, 0.02, d + 0.012, { c: 0x1c1c1c });
      for (const s of [-1, 1]) {
        part(s * w * 0.3, h * 0.56, d / 2, 0.05, 0.07, 0.02, { c: 0x8a8c8e, fin: 'steel' }); // latches
        part(s * (w / 2 - 0.02), -0.005, 0, 0.05, h + 0.012, d + 0.016, { c: 0x26282a }); // corner guards
      }
      part(0, h, 0, w * 0.3, 0.025, 0.04, { c: 0x1c1c1c });
      if (R() < 0.4) box('plain', cx, h + 0.01, cz, w * 0.7, h * 0.7, d * 0.8, { r: rr + 0.3, c: R.pick(cols) });
    }
  };
  // cardboard cartons, taped shut
  const cartons = (x, z, r) => {
    for (let i = R.int(1, 3), y = 0, o = -0.3; i > 0; i--) {
      const w = R.range(0.35, 0.55), h = R.range(0.25, 0.4), d = R.range(0.3, 0.42), rr = r + R.range(-0.25, 0.25), cx = x + Math.cos(r) * o, cz = z - Math.sin(r) * o;
      box('plain', cx, y, cz, w, h, d, { r: rr, c: R.pick([0x6e5236, 0x7a5e40, 0x5e4630]), fin: 'matte' });
      box('plain', cx, y + h - 0.002, cz, w + 0.006, 0.006, 0.06, { r: rr, c: 0x8a7a60, noshadow: true, sharp: true });
      if (y === 0 && R() < 0.5) y = h; else { y = 0; o += 0.6; }
    }
  };
  const cans = (x, z, cols, n = 3) => { for (let i = 0; i < n; i++) { const a = i * 2.1 + R(), d = i ? 0.24 : 0, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, k = R.range(0.7, 1.1); turned('plain', 'can', cx, 0, cz, 1, { pts: OUTLINES.can.map(([r, h]) => [r, h * k]), c: R.pick(cols) }); cyl('plain', cx, 0.47 * k, cz, 0.035, 0.06, { c: 0x888888, fin: 'steel', noshadow: true, seg: 6 }); } };
  const rubble = (x, z, n, spread, c, mat = 'concrete', s = 1) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * spread, k = R.range(0.06, 0.22) * s; box(mat, x + Math.cos(a) * d, -k * 0.2, z + Math.sin(a) * d, k * 1.3, k * 0.7, k, { r: R() * 3, rx: R.range(-0.4, 0.4), rz: R.range(-0.4, 0.4), c, noshadow: true, sharp: true, uv: 1 }); } };
  const stack = (x, z, r, y = 0) => { for (let i = R.int(2, 5); i > 0; i--) { const h = R.range(0.03, 0.06); box('plain', x, y, z, 0.24, h, 0.17, { r: r + R.range(-0.3, 0.3), c: R.pick([0x6a2a24, 0x2a3a5a, 0x3a4a30, 0x8a7a5a]), fin: 'matte', noshadow: true, sharp: true }); y += h; } };
  const sacks = (x, z, r, n) => {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 0.5, f = R.range(-0.08, 0.15), s = R.range(0.8, 1.15);
      turned('plain', 'sack', x + Math.cos(r) * o + Math.sin(r) * f, -0.02, z - Math.sin(r) * o + Math.cos(r) * f, s, { r: R() * 6.283, rx: R.range(-0.12, 0.12), rz: R.range(-0.12, 0.12), c: R.pick([0x1a1b1c, 0x1e2220, 0x22242a]), lump: R() * 100, seg: 12 });
    }
  };
  const bottle = (x, y, z, s = 1) => turned('plain', 'bottle', x, y, z, s, { c: R.pick([0x1e3a1c, 0x4a280c, 0x2a1a14]), fin: 'gloss', seg: 8, noshadow: true });
  // drinks left on the tables
  const drinks = (fine) => {
    for (const p of W.props) if ((p.m === 'rtable' || p.m === 'table') && !p.tag && R() < 0.85 * Math.min(1, amount + 0.3)) {
      const top = (p.y || 0) + PROPS[p.m][5] * (p.s || 1);
      for (let i = 0; i < Math.max(1, count(2)); i++) { const a = i * 2.6 + R() * 1.5; turned('plain', fine ? 'goblet' : 'tumbler', p.x + Math.cos(a) * 0.25, top, p.z + Math.sin(a) * 0.25, 1, { c: R.pick(fine ? [0x9a7a48, 0x5a1a24, 0x8a9098] : [0x8a5a20, 0x6a4a28, 0x707880]), fin: 'gloss', noshadow: true }); }
      if (R() < 0.6) bottle(p.x + 0.05, top, p.z - 0.04);
    }
  };

  switch (T.bits) {
    case 'tech': case 'army': {
      const cols = T.bits === 'army' ? [0x4a5038, 0x5a5a48, 0x3a3c34] : [0x50565c, 0x6e5a38, 0x3c4450, 0x666a6c];
      along(W.indoor ? 6 : 9, 0.3, (w, u, x, z, r) => (R() < 0.6 ? cases(x, z, r, cols) : cans(x, z, [0x7a2c20, 0x707880, 0x9a7a24])));
      if (W.indoor) for (const w of walls) for (let u = -w.len / 2 + 1.5; u < w.len / 2 - 1; u += R.range(3, 6) / amount) {
        const y = R.range(1.2, 1.6); if (!wallFree(w, u, y + 0.2, 0.45)) continue;
        if (R() < 0.55) { // junction box with a conduit up to the ceiling
          fixture(w, u, y, 0.4, 0.5, 0.14, { c: 0x6a7076 }); fixture(w, u, y + 0.3, 0.16, 0.08, 0.02, { off: 0.14, mat: 'glow', c: R.pick([0x40ff80, 0xffa030, 0x40a0ff]), k2: 2 });
          fixture(w, u + 0.1, y + 0.5, 0.05, high(w) - y - 0.5 + 0.2, 0.05, { c: 0x50555a, fin: 'steel', sharp: true });
          fixture(w, u - 0.1, y + 0.5, 0.03, high(w) - y - 0.5 + 0.2, 0.04, { c: 0x202020, sharp: true });
        } else { // extinguisher
          const [x, z] = onWall(w, u, 0.12); turned('plain', 'can', x, y - 0.3, z, 1, { pts: OUTLINES.can.map(([r, h]) => [r * 0.8, h]), c: 0xa01810 }); cyl('plain', x, y + 0.17, z, 0.025, 0.08, { c: 0x202020, noshadow: true, seg: 6 });
          fixture(w, u, y - 0.1, 0.2, 0.05, 0.21, { c: 0x303030, fin: 'steel', sharp: true });
        }
      }
      break;
    }
    case 'clean': along(9, 0.25, (w, u, x, z, r) => (R() < 0.5 ? cases(x, z, r, [0xc8ccd0, 0x90a8b8]) : turned('plain', 'bin', x, 0, z, 1, { c: 0xb0b8c0, fin: 'steel', seg: 14 }))); break;
    case 'home': along(4, 0.25, (w, u, x, z, r) => (R() < 0.6 ? stack(x, z, r) : cartons(x, z, r))); break;
    case 'bar': along(5, 0.28, (w, u, x, z, r) => {
      if (R() < 0.5) { turned('planks', 'cask', x, 0, z, 1, { c: 0x806040, seg: 14, uv: 1 }); for (const y of [0.12, 0.54]) cyl('plain', x, y, z, 0.258, 0.04, { c: 0x303030, fin: 'steel', seg: 14, noshadow: true, open: true }); }
      else { box('planks', x, 0, z, 0.5, 0.3, 0.36, { r, c: 0x907050, uv: 1 }); for (let i = 0; i < 6; i++) { const a = (i % 3 - 1) * 0.14, b = (i < 3 ? -1 : 1) * 0.08; bottle(x + Math.cos(r) * a + Math.sin(r) * b, 0.2, z - Math.sin(r) * a + Math.cos(r) * b); } }
    }); drinks(false); break;
    case 'ruin':
      for (let i = 0; i < count(26); i++) { const x = R.range(x0 + 0.5, x1 - 0.5), z = R.range(z0 + 0.5, z1 - 0.5); if (clearOf(x, z, 1.5)) rubble(x, z, R.int(3, 7), 1.2, 0x5a5450, R() < 0.5 ? 'plate' : 'concrete'); }
      along(5, 0.6, (w, u, x, z) => { rubble(x, z, 8, 0.8, 0x4a4440, 'concrete', 1.6); box('plate', x, 0.1, z, R.range(0.8, 1.6), 0.04, 0.6, { r: R() * 3, rx: R.range(0.2, 0.6), c: 0x504840 }); });
      break;
    case 'street': {
      const tidy = W.id === 'london';
      along(tidy ? 11 : 7, 0.5, (w, u, x, z, r) => {
        const k = R();
        if (tidy) { if (k < 0.45) turned('plain', 'bin', x, 0, z, 1.8, { c: 0x1c2a22, fin: 'steel', seg: 14 }); else if (k < 0.8) sacks(x, z, r, R.int(1, 2)); else cartons(x, z, r); }
        else if (k < 0.45) sacks(x, z, r, R.int(2, 4));
        else if (k < 0.7) cartons(x, z, r);
        else rubble(x, z, 7, 0.9, 0x806860, 'brick');
      }, 0.6, 36);
      for (const p of W.props) if (p.m === 'dumpster') sacks(p.x + Math.cos(p.r || 0) * 1.7, p.z - Math.sin(p.r || 0) * 1.7, p.r || 0, 2);
      // refuse the map marks out with plain blocks
      for (const g of W.geo) if (g.k === 'box' && g.mat === 'plain' && g.col === false && g.h <= 0.5 && g.w <= 0.8) {
        out.hide.add(g);
        if (R() < 0.6) sacks(g.x, g.z, g.r, R.int(1, 2)); else cartons(g.x, g.z, g.r);
      }
      if (!tidy) for (let i = 0; i < count(30); i++) { const x = R.range(x0, x1), z = R.range(z0, z1); if (!busy(x, z, 0.5) && clearOf(x, z, 2)) rubble(x, z, R.int(2, 5), 0.8, 0x6a6460, 'concrete', 0.6); }
      break;
    }
    case 'court': {
      const urn = (x, z) => { turned('ashlar', 'urn', x, 0, z, 1.1, { c: 0xc8b8a0, seg: 16, uv: 1.5 }); out.props.push({ m: 'bush', x, y: 0.42, z, r: R() * 6, s: 0.5, v: R.int(0, 2) }); claim(x, z, 0.6); };
      along(8, 0.6, (w, u, x, z) => urn(x, z), 0.4, 8);
      // urns beside the benches and loose setts around the planted rings
      for (const p of W.props) if (p.m === 'bench' && R() < 0.7 * amount) {
        const s = R() < 0.5 ? -1.6 : 1.6, x = p.x + Math.cos(p.r || 0) * s, z = p.z - Math.sin(p.r || 0) * s;
        if (!busy(x, z, 0.4) && clearOf(x, z, 1.5)) urn(x, z);
      }
      for (const g of W.geo) if (g.k === 'cyl' && g.rad > 1 && g.h < 1) for (let i = 0; i < count(3); i++) { const a = R() * 6.283; rubble(g.x + Math.cos(a) * (g.rad + 0.5), g.z + Math.sin(a) * (g.rad + 0.5), 3, 0.4, 0xa89880, 'stone', 0.6); }
      break;
    }
    case 'lounge': drinks(true); break;
    default: break;
  }

  // ------------------------------------------------------------ open ground
  if (!W.indoor && ['wild', 'base', 'war'].includes(T.bits)) {
    const rocks = W.props.filter(p => PROPS[p.m]?.[0] === 'rocks' && p.x > x0 - 10 && p.x < x1 + 10 && p.z > z0 - 10 && p.z < z1 + 10);
    const pebble = (x, z, s) => { if (dry(x, z) || W.id === 'sea') out.props.push({ m: R.pick(PEBBLES), x, y: -s * 0.15, z, r: R() * 6.283, s, small: true }); };
    // scree gathers at the foot of boulders
    const share = Math.min(1, 90 / Math.max(1, rocks.length));
    for (const p of rocks) for (let i = R() < share ? count(R.int(1, 3)) : 0; i > 0; i--) {
      const a = R() * 6.283, d = (p.s || 1) * R.range(0.9, 2.2); pebble(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, R.range(0.08, 0.28) * Math.min(2, 0.6 + (p.s || 1) * 0.4));
    }
    const stony = rocks.length > 0 || W.id === 'threshold';
    if (stony) for (let i = 0; i < count(Math.min(70, area / 250)); i++) {
      const cx = R.range(x0, x1), cz = R.range(z0, z1); if (!clearOf(cx, cz, 2.5) || busy(cx, cz, 1) || (W.decks.length && W.height(cx, cz) > W.ground(cx, cz) + 0.05)) continue;
      for (let k = R.int(1, 4); k > 0; k--) pebble(cx + R.range(-1.5, 1.5), cz + R.range(-1.5, 1.5), R.range(0.06, 0.2));
    }
    // fallen branches under trees
    if (name === 'farm' || W.id === 'park' || W.id === 'missouri') for (const p of W.props) if ((p.m === 'tree' || p.m === 'pine' || p.m === 'bare') && R() < 0.5 * amount && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const a = R() * 6.283, d = R.range(1.5, 4), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (clearOf(x, z, 2) && dry(x, z)) cyl('bark', x, 0.02, z, R.range(0.03, 0.06), R.range(0.6, 1.4), { rx: 1.5708, r: R() * 6.283, top: 0.02, seg: 7, uv: 1, c: 0x706050 });
    }
    if (T.bits !== 'wild') {
      const works = W.props.filter(p => PROPS[p.m]?.[0] === 'base' && !p.tag && PROPS[p.m][5] > 0.7 && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1);
      for (const p of works) {
        if (R() > 0.6 * amount) continue;
        const P = PROPS[p.m], rad = Math.max(P[3] - P[1], P[4] - P[2]) / 2 * (p.s || 1) + 0.8, a = R() * 6.283, x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
        if (busy(x, z, 0.5) || !clearOf(x, z, 2) || !flatAt(x, z, 0.6)) continue;
        claim(x, z, 0.8);
        if (T.bits === 'war') { rubble(x, z, 6, 1.4, 0x4a4644, 'plate', 1.5); box('plate', x, 0.05, z, 1.2, 0.05, 0.7, { r: a, rx: 0.3, c: 0x3a3634 }); }
        else if (R() < 0.5) cases(x, z, a, [0x6a6e70, 0x8a6a30, 0x4a5040]); else cans(x, z, [0x8a3020, 0x9098a0, 0xb08a20], 4);
      }
      if (T.bits === 'war') for (let i = 0; i < count(24); i++) {
        const an = anchors.length ? R.pick(anchors) : { x: 0, z: 0 }, a = R() * 6.283, d = R.range(5, 30), x = an.x + Math.cos(a) * d, z = an.z + Math.sin(a) * d;
        if (!busy(x, z, 1) && clearOf(x, z, 3) && dry(x, z)) rubble(x, z, R.int(3, 6), 1.5, 0x3c3836, 'plate', 1.2);
      }
    }
  }

  // ------------------------------------------------------------ rooflines
  // Plant, parapets, string courses and drainpipes break up the outline of nearby blocks.
  if (!W.indoor) for (const g of W.geo) {
    if (g.k !== 'bldg' || g.round || g.r || g.cap === false || g.y > 1 || g.h < 8) continue;
    const far = Math.max(x0 - g.x, g.x - x1, z0 - g.z, g.z - z1, 0);
    if (far > (amount < 0.7 ? 60 : 140)) continue;
    const top = g.y + g.h + 0.4, c = 0x6e6c68, near = far < 40, old = name === 'street' || name === 'road', trim = { c, noshadow: true, sharp: true };
    for (const s of [-1, 1]) { box('concrete', g.x + s * (g.w / 2), top, g.z, 0.3, 0.7, g.d, trim); box('concrete', g.x, top, g.z + s * (g.d / 2), g.w, 0.7, 0.3, trim); }
    for (let i = R.int(1, 3); i > 0; i--) {
      const x = g.x + R.range(-0.3, 0.3) * g.w, z = g.z + R.range(-0.3, 0.3) * g.d, k = R();
      if (old && k < 0.5) { const h = R.range(1.6, 2.6); box('brick', x, top, z, 1.6, h, 0.8, { c: 0x8a7060, sharp: true }); box('concrete', x, top + h, z, 1.8, 0.15, 1, trim); for (const o of [-0.45, 0, 0.45]) turned('plain', 'pot', x + o, top + h + 0.15, z, 1.2, { c: 0x7a4a34, fin: 'matte', seg: 8, noshadow: true }); }
      else if (k < 0.75 || old) { box('plain', x, top, z, R.range(1.5, 3), R.range(1, 1.8), R.range(1.2, 2), { c: 0x8a8c8c, fin: 'steel', sharp: true }); cyl('plain', x, top + 1, z, 0.5, 1, { c: 0x55585a, fin: 'steel' }); }
      else { const h = R.range(4, 9); cyl('plain', x, top, z, 0.06, h, { c: 0x404040, seg: 5, noshadow: true }); if (g.h > 30) box('glow', x, top + h, z, 0.3, 0.3, 0.3, { c: 0xff2010, k2: 4 }); }
    }
    if (!near) continue;
    const fl = g.fl || 3.4;
    box('concrete', g.x, g.y, g.z, g.w + 0.24, 0.6, g.d + 0.24, { c: 0x5e5a56, noshadow: true }); // plinth
    const signs = W.geo.filter(s => s.k === 'sign' && Math.abs(s.x - g.x) < g.w / 2 + 1 && Math.abs(s.z - g.z) < g.d / 2 + 1);
    for (let y = fl; y < Math.min(g.h - 1, old ? 30 : fl + 1); y += fl) if (!signs.some(s => Math.abs(s.y - (g.y + y + 0.2)) < (s.h || 1) / 2 + 0.3)) box('concrete', g.x, g.y + y + 0.1, g.z, g.w + 0.3, 0.22, g.d + 0.3, { ...trim, c: 0x8a847a });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('plain', g.x + sx * (g.w / 2 + 0.12), g.y, g.z + sz * (g.d / 2 - 0.5), 0.08, g.h, { c: 0x2c2c2e, fin: 'steel', seg: 6, noshadow: true });
  }
  return out;
}
