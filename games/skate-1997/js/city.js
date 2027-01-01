// Port Hunter, 1997: a harbour city laid out around one frame of news footage.
// This module owns layout, collision and points of interest. No rendering.
import { World } from './world.js';
import { rng, clamp, smooth, lerp } from './util.js';
import { KINDS } from './vehicles.js';

export const KERB = 0.14;
// Roads running north-south (along z). `z1` is where each one ends.
export const XROADS = [
  { x: -170, hw: 6, name: 'Steel St', z1: 84 },
  { x: -100, hw: 6, name: 'Union St', z1: 164 },
  { x: 30, hw: 6, name: 'Darby St', z1: 164 },
  { x: 110, hw: 6, name: 'Watt St', z1: 164 },
  { x: 172, hw: 6, name: 'Pacific St', z1: 84 },
];
// Roads running east-west (along x).
export const ZROADS = [
  { z: -92, hw: 6, name: 'Wharf Rd', x0: -170, x1: 172 },
  { z: 0, hw: 6.5, name: 'King St', x0: -170, x1: 172 },
  { z: 84, hw: 6, name: 'Church St', x0: -170, x1: 172 },
  { z: 164, hw: 6, name: 'Ridge Rd', x0: -100, x1: 110 },
];
export const BOUNDS = { x0: -196, x1: 214, z0: -138, z1: 204 };
export const SHORE_Z = -138, SEA_X = 222, WATER_Y = -1.6;

const HILL0 = 92, HILL1 = 156, HILLH = 10;
export function terrain(x, z) {
  let h = 0;
  if (z > HILL0) {
    const t = clamp((z - HILL0) / (HILL1 - HILL0), 0, 1), e = 0.22, k = 1 / (1 - e);
    const f = t < e ? ((t * t) / (2 * e)) * k : t > 1 - e ? 1 - (((1 - t) * (1 - t)) / (2 * e)) * k : (t - e / 2) * k;
    h = f * HILLH * (1 - 0.8 * smooth(125, 205, x));
  }
  if (x > 197) h -= (Math.min(x, 260) - 197) * 0.075 + smooth(197, 203, x) * 0.5;
  return h;
}

// The framing of the 1997 footage. Camera looks east along King St.
export const HERO = (() => {
  const f = 1150, W = 739, H = 415, vx = 505, vy = 233, h = 0.7;
  const cam = { x: -84, y: h, z: -1.2 };
  const o = {
    cam, f, W, H, vx, vy,
    fov: (2 * Math.atan(H / 2 / f) * 180) / Math.PI,
    yaw: Math.PI / 2 + Math.atan((vx - W / 2) / f), // turned left of due east
    pitch: Math.atan((vy - H / 2) / f),
    // world position for a depth along the road and a lateral offset (right +) at height y
    at: (d, lat, y = 0) => ({ x: cam.x + d, y, z: cam.z + lat }),
    ground: (px, py) => o.at((f * h) / (py - vy), ((px - vx) * h) / (py - vy)),
    // place something whose pixel scale is ppm pixels per metre
    scaled: (px, py, ppm) => o.at(f / ppm, (px - vx) / ppm, h + ((vy - py) / ppm)),
  };
  o.skater = o.ground(352, 386);
  o.wagon = o.at(13.2, -4.25);
  o.sedan = o.at(24, -4.2);
  o.sign = o.scaled(340, 60, 16.5);
  return o;
})();

// Signed distance outside the carriageway (negative on the road).
export function roadDist(x, z) {
  let d = 1e9;
  for (let i = 0; i < ZROADS.length; i++) {
    const r = ZROADS[i], q = Math.max(Math.abs(z - r.z) - r.hw, r.x0 - 6 - x, x - r.x1 - 6);
    if (q < d) d = q;
  }
  for (let i = 0; i < XROADS.length; i++) {
    const r = XROADS[i], q = Math.max(Math.abs(x - r.x) - r.hw, -98 - z, z - r.z1 - 6);
    if (q < d) d = q;
  }
  return d;
}
export function onRoad(x, z, pad = 0) {
  for (const r of ZROADS) if (Math.abs(z - r.z) < r.hw + pad && x > r.x0 - 6 - pad && x < r.x1 + 6 + pad) return r;
  for (const r of XROADS) if (Math.abs(x - r.x) < r.hw + pad && z > -98 - pad && z < r.z1 + 6 + pad) return r;
  return null;
}
export function kerbAt(x, z) {
  if (x > 197) return KERB * (1 - smooth(197, 199, x));
  const d = roadDist(x, z);
  return d <= 0 ? 0 : d >= 0.25 ? KERB : (d / 0.25) * KERB;
}

export const DISTRICTS = [
  { id: 'station', name: 'Studio Row', x0: -164, x1: -106, z0: -86, z1: -6.5 },
  { id: 'west', name: 'West End', x0: -94, x1: 24, z0: -86, z1: -6.5 },
  { id: 'mall', name: 'Hunter Mall', x0: 36, x1: 104, z0: -86, z1: -6.5 },
  { id: 'east', name: 'East End', x0: 116, x1: 166, z0: -86, z1: -6.5 },
  { id: 'yard', name: 'The Yard', x0: -164, x1: -106, z0: 6.5, z1: 78 },
  { id: 'park', name: 'Civic Park', x0: -94, x1: 24, z0: 6.5, z1: 78 },
  { id: 'civic', name: 'Town Hall', x0: 36, x1: 104, z0: 6.5, z1: 78 },
  { id: 'bowl', name: 'Pacific Bowl', x0: 116, x1: 166, z0: 6.5, z1: 78 },
];
export function districtAt(x, z) {
  if (z < -97) return 'The Foreshore';
  if (x > 177) return 'Southside Beach';
  if (z > 89) return z > 150 ? 'The Lookout' : 'The Hill';
  if (x < -175) return 'Rail Yards';
  for (const d of DISTRICTS) if (x >= d.x0 - 6.5 && x <= d.x1 + 6.5 && z >= d.z0 - 6.5 && z <= d.z1 + 6.5) return d.name;
  return 'Port Hunter';
}

let cached;
export function getCity() { return cached || (cached = buildCity()); }

export function buildCity() {
  const R = rng(1997);
  const C = { items: [], spots: {}, gaps: [], tapes: [], cans: [], parked: [], trees: [], lamps: [], signals: [], smash: [], zones: [], walks: [], lawns: [] };
  const lawns = C.lawns;
  const surfAt = (x, z) => {
    if (x > 198) return 'sand';
    for (let i = 0; i < lawns.length; i++) { const l = lawns[i]; if (x > l[0] && x < l[2] && z > l[1] && z < l[3]) return 'grass'; }
    return roadDist(x, z) < 0 ? 'road' : 'concrete';
  };
  const base = (x, z) => terrain(x, z) + kerbAt(x, z);
  const W = (C.world = new World(base, surfAt));
  W.bounds = { ...BOUNDS };
  const add = (type, o) => { o.type = type; C.items.push(o); return o; };
  const gy = base;

  // ---------- builders ----------
  const bldg = (x0, z0, x1, z1, h, style, o = {}) => {
    const cs = [gy(x0, z0), gy(x1, z1), gy(x0, z1), gy(x1, z0)];
    const g0 = o.y ?? Math.min(...cs), g1 = o.y ?? (o.low ? (g0 + Math.max(...cs)) / 2 : Math.max(...cs));
    const s = W.box(x0, z0, x1, z1, g1 + h, { y0: g0 - 2, surf: 'roof', bldg: true });
    return add('bldg', { x0, z0, x1, z1, y0: g0, yg: g1, h, top: g1 + h, style, seed: R.int(1, 1e6), solid: s, ...o });
  };
  const link = (a, b) => { a.next = b; b.prev = a; return b; };
  const rail = (pts, o = {}) => {
    let prev = null; const out = [];
    for (let i = 0; i < pts.length - 1; i++) { const r = W.rail(pts[i], pts[i + 1], { kind: 'rail', ...o }); if (prev) link(prev, r); prev = r; out.push(r); }
    if (!o.hidden) add('rail', { pts, kind: o.look || 'pipe', posts: o.posts !== false });
    return out;
  };
  const flatRail = (x0, z0, x1, z1, h = 0.55, o = {}) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6)), pts = [];
    const y0 = o.y;
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); pts.push([x, (y0 ?? gy(x, z)) + h, z]); }
    if (Math.abs(pts[0][1] - pts[n][1]) < 0.01 && Math.abs(pts[n >> 1][1] - pts[0][1]) < 0.01) return rail([pts[0], pts[n]], o);
    return rail(pts, o);
  };
  // A ledge: solid box with grindable long edges.
  const ledge = (x0, z0, x1, z1, h, o = {}) => {
    const g = o.y ?? Math.min(gy(x0, z0), gy(x1, z1));
    const gt = o.y ?? Math.max(gy(x0, z0), gy(x1, z1), gy(x0, z1), gy(x1, z0));
    const top = gt + h;
    const s = W.box(x0, z0, x1, z1, top, { y0: g - 1, surf: o.surf || 'concrete', cam: h > 1.2 });
    add('ledge', { x0, z0, x1, z1, y0: g - 0.3, top, look: o.look || 'concrete', col: o.col });
    if (o.grind !== false) {
      const alongX = x1 - x0 >= z1 - z0, e = o.edges || 'both';
      const mk = (a, b) => W.rail(a, b, { kind: o.metal ? 'rail' : 'ledge', ledge: s });
      if (alongX || e === 'all') { if (e !== 's') mk([x0, top, z0], [x1, top, z0]); if (e !== 'n') mk([x0, top, z1], [x1, top, z1]); }
      if (!alongX || e === 'all') { if (e !== 'e') mk([x0, top, z0], [x0, top, z1]); if (e !== 'w') mk([x1, top, z0], [x1, top, z1]); }
    }
    return s;
  };
  const slab = (x0, z0, x1, z1, top, o = {}) => {
    const s = W.box(x0, z0, x1, z1, top, { y0: o.y0 ?? -5, surf: o.surf || 'concrete', cam: o.cam ?? top > 2.5, safe: true });
    add('slab', { x0, z0, x1, z1, top, y0: o.y0 ?? Math.min(gy(x0, z0), gy(x1, z1), gy(x0, z1), gy(x1, z0)) - 0.5, look: o.look || 'concrete', col: o.col });
    return s;
  };
  const ramp = (x0, z0, x1, z1, lo, hi, dir, o = {}) => {
    const s = W.ramp(x0, z0, x1, z1, lo, hi, dir, { shape: o.shape || 'ramp', surf: o.surf || 'concrete', cam: false, launch: o.launch, power: o.power, minVy: o.minVy, y0: o.y0 ?? lo - 1.5, name: o.name });
    add('ramp', { x0, z0, x1, z1, lo, hi, dir, shape: s.shape, look: o.look || 'concrete', solid: s, base: o.y0 ?? lo - 0.4 });
    return s;
  };
  const kicker = (x, z, dir, o = {}) => {
    const w = (o.w || 2.6) / 2, l = (o.l || 3) / 2, h = o.h || 0.9, y = o.y ?? gy(x, z);
    const ns = dir === 'n' || dir === 's';
    return ramp(x - (ns ? w : l), z - (ns ? l : w), x + (ns ? w : l), z + (ns ? l : w), y, y + h, dir, { shape: 'kicker', look: o.look || 'wood', surf: 'wood', power: o.power, minVy: o.minVy, name: o.name });
  };
  // Stairs hanging off a high edge. (ex, ez) centre of the top edge; dir is the uphill direction.
  const stairsFrom = (ex, ez, width, hi, dir, o = {}) => {
    const v = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] }[dir]; // downhill
    let len = 2, lo = 0;
    for (let i = 0; i < 4; i++) { lo = o.lo ?? gy(ex + v[0] * len, ez + v[1] * len); len = Math.max(1.2, (hi - lo) / (o.grade || 0.5)); }
    lo = o.lo ?? gy(ex + v[0] * len, ez + v[1] * len);
    const fx = ex + v[0] * len, fz = ez + v[1] * len, hw = width / 2;
    return v[0] ? stairs(Math.min(ex, fx), ez - hw, Math.max(ex, fx), ez + hw, lo, hi, dir, o) : stairs(ex - hw, Math.min(ez, fz), ex + hw, Math.max(ez, fz), lo, hi, dir, o);
  };
  const stairs = (x0, z0, x1, z1, lo, hi, dir, o = {}) => {
    const s = W.ramp(x0, z0, x1, z1, lo, hi, dir, { surf: 'stairs', cam: false, stairs: true });
    const n = Math.max(2, Math.round((hi - lo) / 0.17));
    add('stairs', { x0, z0, x1, z1, lo, hi, dir, n, look: o.look || 'concrete' });
    // handrails
    const alongX = dir === 'e' || dir === 'w';
    for (const f of o.rails || [0.5]) {
      let a, b;
      if (alongX) { const z = lerp(z0, z1, f); a = [dir === 'e' ? x1 : x0, hi, z]; b = [dir === 'e' ? x0 : x1, lo, z]; }
      else { const x = lerp(x0, x1, f); a = [x, hi, dir === 's' ? z1 : z0]; b = [x, lo, dir === 's' ? z0 : z1]; }
      const dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[2] - a[2]);
      rail([[a[0] - dx * 1.2, hi + 0.85, a[2] - dz * 1.2], [a[0], hi + 0.85, a[2]], [b[0], lo + 0.85, b[2]], [b[0] + dx * 0.8, lo + 0.85, b[2] + dz * 0.8]], { look: 'hand' });
    }
    return s;
  };
  const funbox = (x, z, alongX, o = {}) => {
    const y = o.y ?? gy(x, z), L = o.l || 5, Wd = o.w || 2, h = o.h || 0.7;
    const s = W.add({ shape: 'table', x, z, hx: Wd, hz: L, inset: o.inset || 2.4, rot: alongX ? Math.PI / 2 : 0, lo: y, y1: y + h, y0: y - 1, cam: false, surf: o.surf || 'concrete' });
    add('funbox', { x, z, y, hx: Wd, hz: L, h, inset: s.inset, rot: s.rot, look: o.look || 'concrete' });
    const half = L - s.inset + 1.2;
    if (o.rail !== false) rail(alongX ? [[x - half, y + h + 0.4, z], [x + half, y + h + 0.4, z]] : [[x, y + h + 0.4, z - half], [x, y + h + 0.4, z + half]], { look: 'flat' });
    return s;
  };
  const pyramid = (x, z, hx, hz, h, inset, o = {}) => {
    const y = o.y ?? gy(x, z);
    const s = W.add({ shape: 'hip', x, z, hx, hz, inset, lo: y, y1: y + h, y0: y - 1, cam: false });
    add('hip', { x, z, y, hx, hz, h, inset, look: o.look || 'concrete' });
    return s;
  };
  const quarter = (x0, z0, x1, z1, h, dir, o = {}) => {
    const y = o.y ?? gy((x0 + x1) / 2, (z0 + z1) / 2);
    const s = ramp(x0, z0, x1, z1, y, y + h, dir, { shape: 'quarter', look: o.look || 'wood', surf: o.look === 'concrete' ? 'concrete' : 'wood', power: o.power });
    // deck behind the lip
    const d = o.deck ?? 1.5;
    const r = { n: [x0, z0 - d, x1, z0], s: [x0, z1, x1, z1 + d], e: [x1, z0, x1 + d, z1], w: [x0 - d, z0, x0, z1] }[dir];
    const lip = { n: [[x0, y + h, z0], [x1, y + h, z0]], s: [[x0, y + h, z1], [x1, y + h, z1]], e: [[x1, y + h, z0], [x1, y + h, z1]], w: [[x0, y + h, z0], [x0, y + h, z1]] }[dir];
    add('coping', { a: lip[0], b: lip[1] });
    if (d > 0) { W.box(r[0], r[1], r[2], r[3], y + h, { y0: y - 1, cam: false, surf: 'wood' }); add('slab', { x0: r[0], z0: r[1], x1: r[2], z1: r[3], top: y + h, y0: y - 0.3, look: o.look || 'wood' }); }
    return s;
  };
  const tree = (x, z, kind = 'plane', s = 1) => {
    const y = W.height(x, z);
    const t = add('tree', { x, y, z, kind, s, seed: R.int(1, 1e6) });
    W.post(x, z, (kind === 'fig' ? 0.9 : kind === 'pine' ? 0.4 : 0.28) * s, y + 6);
    C.trees.push(t); return t;
  };
  const lamp = (x, z, rot, o = {}) => { const y = gy(x, z); W.post(x, z, 0.15, y + 8); const l = add('lamp', { x, y, z, rot, ...o }); C.lamps.push(l); return l; };
  const prop = (kind, x, z, rot = 0, o = {}) => {
    const y = o.y ?? W.height(x, z);
    if (o.r) W.post(x, z, o.r, y + (o.h || 2));
    if (o.box) W.add({ x, z, hx: o.box[0], hz: o.box[1], rot, y0: y - 1, y1: y + o.box[2], cam: o.box[2] > 1.8, surf: 'metal' });
    return add('prop', { kind, x, y, z, rot, ...o });
  };
  const bench = (x, z, alongX) => {
    const y = W.height(x, z), a = alongX ? [1.1, 0.28] : [0.28, 1.1];
    const s = W.box(x - a[0], z - a[1], x + a[0], z + a[1], y + 0.46, { y0: y - 1, cam: false, surf: 'wood' });
    W.rail(alongX ? [x - 1.1, y + 0.46, z] : [x, y + 0.46, z - 1.1], alongX ? [x + 1.1, y + 0.46, z] : [x, y + 0.46, z + 1.1], { kind: 'ledge', ledge: s });
    add('prop', { kind: 'bench', x, y, z, rot: alongX ? 0 : Math.PI / 2 });
  };
  const park = (x, z, yaw, kind, o = {}) => {
    const c = { x, z, y: gy(x, z), yaw, kind, ...o }, k = KINDS[kind];
    c.solid = W.add({ x, z, hx: k.hw - 0.05, hz: k.hl - 0.1, rot: yaw, y0: c.y - 1, y1: c.y + k.h - 0.08, cam: kind === 'bus', surf: 'metal', car: c });
    C.parked.push(c); return c;
  };
  const gap = (name, pts, a, b, o = {}) => C.gaps.push({ id: C.gaps.length, name, pts, a, b, ...o });
  const tape = (x, y, z, hint) => C.tapes.push({ id: C.tapes.length, x, y, z, hint });
  const can = (x, z, y) => C.cans.push({ x, y: (y ?? W.height(x, z)) + 0.8, z });
  const canLine = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) can(lerp(x0, x1, i / (n - 1)), lerp(z0, z1, i / (n - 1))); };
  const spot = (id, x, z, yaw = 0, o = {}) => (C.spots[id] = { id, x, z, y: W.height(x, z), yaw, ...o });
  const smash = (kind, x, z, rot = 0) => C.smash.push({ id: C.smash.length, kind, x, y: W.height(x, z), z, rot });
  const zone = (x0, z0, x1, z1, look) => C.zones.push({ x0, z0, x1, z1, look });

  const edge = (x0, z0, x1, z1, y, s) => W.rail([x0, y, z0], [x1, y, z1], { kind: 'ledge', ledge: s });
  const cont = (x, z, alongX, lvl = 0, col = 0) => {
    const a = alongX ? [6, 1.25] : [1.25, 6], g = gy(x, z) + lvl * 2.6;
    const s = W.box(x - a[0], z - a[1], x + a[0], z + a[1], g + 2.6, { y0: g - (lvl ? 0 : 1), surf: 'metal' });
    add('container', { x, y: g, z, alongX, col }); return s;
  };
  const lawn = (a, b, c, d) => lawns.push([a, b, c, d]);

  const E = Math.PI / 2, Wd = -Math.PI / 2, N = Math.PI, S = 0, Y = KERB;

  // ============ WEST END: the block in the footage ============
  {
    zone(-94, -86, 24, -6.5, 'concrete');
    const sg = HERO.sign;
    // Burger joint behind its pylon sign.
    zone(-24, -44, 24, -10, 'carpark');
    bldg(-8, -38, 10, -24, 4.8, 'burger', { face: 's', face2: 'w', name: "MACKA'S" });
    add('pylon', { x: sg.x, y: Y, z: sg.z, cy: sg.y, size: 62 / 16.5 });
    W.post(sg.x, sg.z, 0.4, 60);
    spot('burger', 1, -19, Wd, { label: "Macka's Drive-Thru" });
    ledge(11.2, -36, 11.8, -25, 0.35, { look: 'kerb' });
    prop('menu', 17.6, -39, Wd, { box: [0.2, 1.2, 2.2] });
    park(14.5, -29, S, 'hatch', { col: 3 });
    park(-19, -27, E, 'sedan', { col: 5 }); park(-19, -33, E, 'wagon', { col: 2 }); park(-19, -39, E, 'ute', { col: 7 });
    prop('lowsign', 4, -15.5, Wd + 0.35, { r: 0.5, h: 3 });
    ledge(8, -13.2, 18, -12.6, 0.45, { look: 'brick' });

    const names = ['REEL DEAL VIDEO', 'GOLDEN CRUST', 'NONNAS PIZZA', 'THE BOTTLE-O', '', 'WOK THIS WAY', 'LUCKY TAB'];
    const widths = [12, 10, 11, 10, 7, 9, 8];
    let x = -91; const fronts = [];
    widths.forEach((w, i) => {
      if (i === 4) { C.lane = { x0: x, x1: x + w }; zone(x, -34, x + w, -11, 'lane'); x += w; return; }
      const h = [8, 11, 7.5, 8.5, 0, 9, 7.5][i], front = i < 4 ? -13.5 : -16.5;
      fronts.push(bldg(x, -32, x + w, front, h, 'shop', { face: 's', face2: i === 0 ? 'w' : i === 6 ? 'e' : undefined, name: names[i], awning: i < 2 }));
      x += w;
    });
    const shop = fronts[1]; shop.name = 'GRIP KING SKATES'; shop.special = 'skateshop';
    spot('shop', (shop.x0 + shop.x1) / 2, -9.6, N, { label: 'Grip King Skates' });

    // Back lot.
    zone(-92, -60, -24, -32, 'asphalt'); zone(-24, -60, 22, -44, 'asphalt');
    const lx = (C.lane.x0 + C.lane.x1) / 2;
    const dock = slab(lx - 3.5, -42, lx + 3.5, -35, Y + 1.0);
    ramp(lx - 3.5, -35, lx + 3.5, -30, Y, Y + 1, 'n');
    stairsFrom(lx, -42, 7, Y + 1, 's', { rails: [0.5] });
    edge(lx - 3.5, -42, lx - 3.5, -35, Y + 1, dock); edge(lx + 3.5, -42, lx + 3.5, -35, Y + 1, dock);
    gap('Laneway Drop', 400, [lx - 4, -42.5, lx + 4, -34], [lx - 8, -60, lx + 8, -44.5]);
    const d2 = slab(-88, -39, -66, -32, Y + 1.2);
    ramp(-66, -39, -59, -32, Y, Y + 1.2, 'w');
    edge(-88, -39, -66, -39, Y + 1.2, d2);
    stairsFrom(-84, -39, 5, Y + 1.2, 's', { rails: [0.5] });
    for (const bx of [-58, -36, -29]) prop('skip', bx, -33.6, 0, { box: [1.6, 0.9, 1.3] });
    flatRail(-78, -50, -62, -50, 0.5);
    funbox(-32, -50, true, { l: 6, w: 2.2 });
    ledge(-24, -58, -12, -57.3, 0.5, { look: 'jersey' });
    kicker(-14, -49, 'e', { w: 3, l: 3.4, h: 1.1, power: 1.3 });
    prop('skip', -6.5, -49.8, E, { box: [1.6, 0.9, 1.3] }); prop('skip', -6.5, -48.2, E, { box: [1.6, 0.9, 1.3] });
    gap('Skip Bin Clearance', 600, [-17, -52, -11, -46], [-4, -54, 10, -44]);
    tape(-6.5, 4.6, -49, 'Over the skip bins behind the shops');
    quarter(17, -58, 20.5, -46, 2.6, 'e', { deck: 1.5 });
    // Wharf Rd side.
    bldg(-91, -83, -62, -63, 9, 'warehouse', { face: 'n', face2: 'w', name: 'BONDED STORES' });
    bldg(-58, -83, -38, -64, 15, 'office', { face: 'n', name: 'MUTUAL LIFE' });
    bldg(-33, -83, -10, -65, 8, 'warehouse', { face: 'n', name: 'BASS & CO' });
    zone(-6, -86, 24, -60, 'carpark');
    add('canopy', { x0: 0, x1: 18, z0: -81, z1: -71, h: 5, name: 'SOUTHERN FUEL' });
    for (const px of [5, 13]) { ledge(px - 0.6, -78.5, px + 0.6, -73.5, 0.22, { look: 'kerb', grind: false }); prop('pump', px, -76, 0, { box: [0.4, 0.9, 1.8] }); W.post(px, -80, 0.25); W.post(px, -72, 0.25); }
    bldg(2, -67, 16, -61, 4, 'shop', { face: 'n', name: 'SERVO 24HR' });
    spot('servo', 9, -76, N, { label: 'Southern Fuel' });
  }

  // ============ CIVIC PARK ============
  {
    zone(-94, 6.5, 24, 78, 'parkpath');
    // Trees that frame the right of the footage.
    tree(HERO.cam.x + 27, 13.5, 'fig', 1.15);
    tree(HERO.cam.x + 45, 13, 'fig', 1.25);
    tree(HERO.cam.x + 66, 12, 'camphor', 1.45);
    tree(HERO.cam.x + 90, 14, 'fig', 1.4);
    tree(HERO.cam.x + 104, 12.5, 'camphor', 1.5);
    lawn(-90, 11, -53, 26); lawn(-47, 11, -9, 26); lawn(-3, 11, 20, 26);
    lawn(-90, 32, -53, 74); lawn(-3, 32, 20, 74);
    for (const [x, z] of [[54, 20], [86, 21], [138.5, 10.5]]) tree(x, z, 'camphor', 1.2);
    for (const [x, z, k, s] of [[-82, 19, 'camphor', 1.2], [-68, 22, 'plane', 1], [-28, 22, 'plane', 1.1], [14, 22, 'plane', 1],
      [-80, 42, 'fig', 1.4], [-63, 50, 'camphor', 1.2], [-82, 64, 'gum', 1.2], [-64, 67, 'fig', 1.2], [8, 42, 'fig', 1.4], [12, 64, 'camphor', 1.3], [3, 56, 'gum', 1]]) tree(x, z, k, s);
    // Sunken-look fountain court, raised three steps.
    const fx = -28, fz = 44, py = Y + 0.85;
    const court = slab(-42, 34, -14, 56, py, { look: 'paving' });
    stairsFrom(fx, 34, 10, py, 's', { rails: [0.2, 0.8] });
    ramp(-42, 29.5, -36, 34, Y, py, 's'); ramp(-20, 29.5, -14, 34, Y, py, 's');
    ramp(-46.5, 40, -42, 48, Y, py, 'e'); ramp(-14, 40, -9.5, 48, Y, py, 'w');
    stairsFrom(fx, 56, 12, py, 'n', { rails: [0.5] });
    edge(-36, 34, -33, 34, py, court); edge(-23, 34, -20, 34, py, court);
    edge(-42, 34, -42, 40, py, court); edge(-42, 48, -42, 56, py, court); edge(-14, 34, -14, 40, py, court); edge(-14, 48, -14, 56, py, court);
    edge(-42, 56, -34, 56, py, court); edge(-22, 56, -14, 56, py, court);
    add('fountain', { x: fx, y: py, z: fz + 1, r: 3.6 });
    W.post(fx, fz + 1, 3.5, py + 0.55);
    W.post(fx, fz + 1, 0.8, py + 4);
    const rim = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; rim.push([fx + Math.cos(a) * 3.75, py + 0.55, fz + 1 + Math.sin(a) * 3.75]); }
    const rr = rail(rim, { hidden: true, kind: 'ledge' }); link(rr[rr.length - 1], rr[0]);
    ledge(-39.5, 50, -38.9, 54.5, 0.45, { y: py, look: 'sandstone' }); ledge(-17.1, 50, -16.5, 54.5, 0.45, { y: py, look: 'sandstone' });
    ledge(-39.5, 35.5, -38.9, 39, 0.45, { y: py, look: 'sandstone' }); ledge(-17.1, 35.5, -16.5, 39, 0.45, { y: py, look: 'sandstone' });
    // rotunda
    const rx = -28, rz = 68;
    const rot = slab(rx - 6, rz - 5, rx + 6, rz + 5, Y + 0.7, { look: 'sandstone' });
    stairsFrom(rx, rz - 5, 5, Y + 0.7, 's', { rails: [] });
    ramp(rx + 6, rz - 3, rx + 10, rz + 3, Y, Y + 0.7, 'w'); ramp(rx - 10, rz - 3, rx - 6, rz + 3, Y, Y + 0.7, 'e');
    edge(rx - 6, rz - 5, rx - 2.5, rz - 5, Y + 0.7, rot); edge(rx + 2.5, rz - 5, rx + 6, rz - 5, Y + 0.7, rot); edge(rx - 6, rz + 5, rx + 6, rz + 5, Y + 0.7, rot);
    add('rotunda', { x: rx, y: Y + 0.7, z: rz, r: 4 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; W.post(rx + Math.cos(a) * 3.7, rz + Math.sin(a) * 3.7, 0.2, 6); }
    tape(rx, Y + 1.9, rz, 'Inside the rotunda');
    tape(fx, py + 4.9, fz + 1, 'On top of the fountain. Try the kicker.');
    kicker(fx + 9.5, fz + 1, 'w', { y: py, w: 2.4, l: 2.6, h: 0.8, power: 1.5 });
    gap('Fountain Leap', 900, [fx + 6, fz - 2, fx + 12, fz + 4], [fx - 16, fz - 6, fx - 3.5, fz + 8]);
    // path furniture
    for (const x of [-84, -70, -40, -14, 6]) bench(x, 26.4, true);
    flatRail(-86, 30.5, -68, 30.5, 0.5);
    ledge(-64, 31, -56, 31.7, 0.5, { look: 'sandstone' });
    ledge(0, 31, 16, 31.7, 0.5, { look: 'sandstone' });
    flatRail(-50, 52, -50, 72, 0.55); flatRail(-6, 52, -6, 72, 0.55);
    flatRail(-50, 12, -50, 24, 0.5);
    funbox(-6, 18, false, { l: 5, w: 1.8, h: 0.6, rail: true });
    prop('obelisk', -72, 56, 0, { box: [1.4, 1.4, 8] });
    spot('park', -58, 28.5, E, { label: 'Civic Park' });
    canLine(-88, 28.5, -72, 28.5, 4);
  }

  // ============ THE YARD ============
  {
    zone(-164, 6.5, -106, 78, 'asphalt');
    bldg(-162, 46, -142, 75, 8, 'warehouse', { face: 'e', face2: 'n', name: 'ICE WORKS' });
    add('mural', { x: -141.9, y: Y + 1.2, z: 60.5, w: 24, h: 5.5, rot: E, art: 0 });
    quarter(-160, 13, -156.5, 33, 3, 'w', { deck: 2 });
    quarter(-143.5, 13, -140, 33, 3, 'e', { deck: 2 });
    tape(-142.5, 6.6, 23, 'High over the half pipe in The Yard');
    gap('Half Pipe Huck', 500, [-161, 13, -139, 33], [-161, 13, -139, 33], { minAir: 1.3 });
    funbox(-124, 24, false, { l: 6.5, w: 2.6, h: 0.8, look: 'wood', surf: 'wood' });
    flatRail(-132, 14, -132, 30, 0.5, { look: 'flat' });
    flatRail(-114, 16, -114, 32, 0.7);
    pyramid(-124, 44, 5.5, 5.5, 1.1, 2.8);
    ledge(-156, 40, -144, 40.7, 0.5, { look: 'jersey' });
    const dy = Y + 1.5, deck = slab(-136, 60, -116, 74, dy);
    ramp(-128, 52.5, -122, 60, Y, dy, 's', { look: 'wood', surf: 'wood' });
    stairsFrom(-132.5, 60, 6, dy, 's', { rails: [0.5] });
    edge(-122, 60, -116, 60, dy, deck); edge(-116, 60, -116, 74, dy, deck); edge(-136, 60, -136, 74, dy, deck);
    gap('Yard Stairs', 500, [-137, 60, -128, 66], [-140, 44, -126, 56.5]);
    quarter(-134, 70.5, -118, 73.5, 2.2, 's', { deck: 0.5, y: dy });
    cont(-111, 62, false, 0, 1); cont(-111, 62, false, 1, 3); cont(-111, 48, false, 0, 4);
    prop('couch', -139.5, 50, E, { box: [1, 0.45, 0.8] }); prop('couch', -139.5, 54, E - 0.3, { box: [1, 0.45, 0.8], col: 1 });
    prop('boombox', -139.8, 52, E);
    W.box(-164, 36, -163.7, 46, 2.4, { cam: false }); add('fence', { x0: -163.85, z0: 36, x1: -163.85, z1: 46 });
    spot('yard', -132, 38, N, { label: 'The Yard' });
    canLine(-124, 12, -124, 16, 2);
  }

  // ============ STUDIO ROW ============
  {
    zone(-164, -86, -106, -6.5, 'concrete');
    bldg(-158, -68, -126, -38, 12, 'studio', { face: 's', face2: 'e', name: 'CHANNEL 3' });
    add('tower', { x: -150, y: Y + 12, z: -60, h: 48 });
    add('dish', { x: -134, y: Y + 12, z: -46 });
    const fy = Y + 1.2, fc = slab(-158, -38, -126, -28, fy, { look: 'paving' });
    stairsFrom(-142, -28, 12, fy, 'n', { rails: [0.2, 0.5, 0.8] });
    ramp(-158, -28, -152, -21, Y, fy, 'n'); ramp(-132, -28, -126, -21, Y, fy, 'n');
    edge(-152, -28, -148, -28, fy, fc); edge(-136, -28, -132, -28, fy, fc); edge(-126, -38, -126, -28, fy, fc);
    gap('Studio Steps', 600, [-149, -34, -135, -27.5], [-150, -25, -134, -8]);
    ledge(-160, -14, -151, -13.3, 0.5, { look: 'granite' }); ledge(-134, -14, -126, -13.3, 0.5, { look: 'granite' });
    spot('studio', -142, -19, N, { label: 'Channel 3 Studios' });
    bldg(-122, -84, -109, -64, 8, 'office', { face: 'e', face2: 'n', name: 'ZK-FM 97.7' });
    add('antenna', { x: -115, y: Y + 8, z: -74, h: 14 });
    bldg(-160, -84, -128, -73, 6, 'warehouse', { face: 'n', name: 'MERCURY PRINT' });
    zone(-124, -62, -107, -8, 'asphalt');
    park(-121, -56, S, 'news');
    const mega = kicker(-115, -40, 's', { w: 4.4, l: 6, h: 2, power: 1.25, minVy: 10, name: 'mega' });
    mega.mega = true;
    park(-115, -27, E, 'bus', { col: 1 }); park(-115, -23.6, Wd, 'bus', { col: 2 });
    gap('Bus Jump', 1500, [-119, -45, -111, -36], [-122, -21, -106, 6]);
    tape(-115, 6.6, -27, 'Over the buses beside Channel 3');
    flatRail(-161, -64, -161, -42, 0.6);
    spot('mega', -115, -58, S, { label: 'Bus Jump' });
  }

  // ============ HUNTER MALL ============
  {
    zone(36, -86, 104, -6.5, 'paving');
    bldg(39, -40, 62, -11, 10, 'shop', { face: 's', face2: 'e', name: 'CRAZY CLINTS', awning: true });
    bldg(78, -36, 101, -11, 8, 'shop', { face: 's', face2: 'w', name: 'GALAXY ARCADE', awning: true, special: 'arcade' });
    bldg(39, -83, 62, -50, 14, 'deco', { face: 'e', face2: 'n', name: 'REGAL CINEMA', special: 'cinema' });
    bldg(78, -83, 101, -60, 9, 'shop', { face: 'w', face2: 'n', name: 'SPIN RECORDS', awning: true });
    bldg(82, -56, 101, -40, 7.5, 'shop', { face: 'w', face2: 'e', name: 'SWELL SURF CO', awning: true });
    add('towerbldg', { x0: 43, x1: 57, z0: -78, z1: -64, y0: Y + 14, h: 26 });
    const mx = 70, my = Y + 0.9, court = slab(64, -64, 76, -52, my, { look: 'paving' });
    stairsFrom(68, -52, 8, my, 'n', { rails: [0.5] });
    ramp(72, -52, 76, -47, Y, my, 'n');
    ramp(64, -69, 69, -64, Y, my, 's');
    stairsFrom(72.5, -64, 7, my, 's', { rails: [0.5] });
    edge(64, -64, 64, -52, my, court); edge(76, -64, 76, -52, my, court);
    flatRail(70, -62, 70, -54, 0.45, { y: my, look: 'flat' });
    gap('Mall Five-Oh', 450, [63, -64, 77, -51.5], [62, -49.5, 78, -36]);
    for (const z of [-24, -38, -77]) { ledge(mx - 1, z - 2.5, mx + 1, z + 2.5, 0.5, { look: 'brick', edges: 'all' }); tree(mx, z, 'palm', 1); }
    flatRail(65.5, -44, 65.5, -32, 0.55); flatRail(74.5, -30, 74.5, -17, 0.55);
    bench(79.5, -50, false); bench(79.5, -44, false);
    funbox(50, -45, true, { l: 5.5, w: 1.8, h: 0.6 });
    prop('phone', 64, -14, E, { r: 0.5, h: 2.3 }); prop('phone', 64, -12.6, E, { r: 0.5, h: 2.3 });
    spot('mall', 70, -14, N, { label: 'Hunter Mall' });
    spot('arcade', 75.5, -34, E, { label: 'Galaxy Arcade' });
    tape(41, Y + 1.2, -45, 'Down the lane off the mall');
    canLine(67, -16, 67, -28, 4);
  }

  // ============ EAST END ============
  {
    zone(116, -86, 166, -6.5, 'concrete');
    bldg(119, -30, 139, -11, 12, 'pub', { face: 's', face2: 'w', name: 'GREAT SOUTHERN' });
    bldg(145, -32, 163, -11, 17, 'deco', { face: 's', face2: 'e', name: 'HOTEL PACIFIC' });
    bldg(119, -83, 137, -60, 10, 'terrace', { face: 'w', face2: 'n' });
    bldg(146, -83, 163, -62, 24, 'tower', { face: 'e', face2: 'n', name: 'HARBOUR TOWER' });
    zone(118, -58, 164, -34, 'carpark');
    for (let i = 0; i < 7; i++) if (i % 3 !== 1) park(123 + i * 6, -54.5, N, ['sedan', 'wagon', 'hatch', 'ute'][i % 4], { col: (i * 3) % 10 });
    funbox(141, -44, true, { l: 7, w: 2.2, h: 0.8 });
    ledge(152, -37, 161, -36.4, 0.5, { look: 'jersey' });
    flatRail(122, -38, 132, -38, 0.5);
    flatRail(142, -28, 142, -14, 0.5);
    tape(141.5, Y + 1.2, -72, 'Squeezed behind Harbour Tower');
    tape(9, Y + 1.2, -69, 'Behind the servo');
    spot('eastend', 130, -48, E, { label: 'East End Car Park' });
  }

  // ============ TOWN HALL ============
  {
    zone(36, 6.5, 104, 78, 'paving');
    const ty = Y + 2.6;
    const ter = slab(42, 30, 98, 72, ty, { look: 'sandstone' });
    bldg(54, 50, 86, 68, 13, 'hall', { face: 'n', name: 'TOWN HALL', y: ty });
    W.box(66, 49, 74, 57, ty + 42, { y0: ty, bldg: true });
    add('clocktower', { x: 70, y: ty, z: 53, h: 42 });
    stairs(60, 24, 80, 30, Y, ty, 's', { rails: [0.25, 0.75], look: 'sandstone' });
    ramp(42, 16, 49, 30, Y, ty, 's', { look: 'sandstone' }); ramp(91, 16, 98, 30, Y, ty, 's', { look: 'sandstone' });
    ramp(98, 60, 103.5, 72, Y, ty, 'n');
    edge(49, 30, 59.5, 30, ty, ter); edge(80.5, 30, 91, 30, ty, ter);
    edge(42, 30, 42, 72, ty, ter); edge(98, 30, 98, 60, ty, ter); edge(42, 72, 98, 72, ty, ter);
    for (const x of [59.6, 80.4]) {
      rail([[x, ty + 0.45, 32], [x, ty + 0.45, 30], [x, Y + 0.45, 24]], { hidden: true, kind: 'ledge' });
      add('hubba', { x, z0: 24, z1: 30, z2: 32, lo: Y, hi: ty, h: 0.45 });
      W.ramp(x - 0.4, 24, x + 0.4, 30, Y + 0.45, ty + 0.45, 's', { cam: false }); W.box(x - 0.4, 30, x + 0.4, 32, ty + 0.45, { cam: false });
    }
    gap('Town Hall Fifteen', 1000, [58, 29.5, 82, 38], [56, 4, 84, 23.5]);
    ledge(48, 37, 58, 37.8, 0.5, { y: ty, look: 'granite' }); ledge(82, 37, 92, 37.8, 0.5, { y: ty, look: 'granite' });
    ledge(47, 46, 47.8, 64, 0.5, { y: ty, look: 'granite' }); ledge(92.2, 46, 93, 64, 0.5, { y: ty, look: 'granite' });
    flatRail(62, 43, 78, 43, 0.5, { y: ty, look: 'flat' });
    for (const x of [52, 88]) prop('planter', x, 44, 0, { box: [1.2, 1.2, 0.7], y: ty });
    prop('statue', 70, 14, N, { box: [1.3, 1.3, 5] });
    ledge(53, 13, 62, 13.7, 0.45, { look: 'granite' }); ledge(78, 13, 87, 13.7, 0.45, { look: 'granite' });
    for (const x of [54, 86]) prop('flag', x, 27, 0, { r: 0.15, h: 9 });
    spot('civic', 64, 19, S, { label: 'Town Hall Steps' });
    tape(70, ty + 1.2, 70, 'Behind Town Hall');
  }

  // ============ PACIFIC BOWL ============
  {
    zone(116, 6.5, 166, 78, 'concrete');
    bldg(119, 12, 135, 36, 19, 'flats', { face: 'n', face2: 'w', name: 'SEABREEZE' });
    bldg(119, 46, 135, 75, 9, 'terrace', { face: 'w', face2: 's' });
    zone(138, 9, 165, 77, 'skatepark');
    quarter(142, 13, 162, 16.5, 2.6, 'n', { look: 'concrete', deck: 1.5 });
    quarter(142, 70, 162, 73.5, 2.6, 's', { look: 'concrete', deck: 1.5 });
    funbox(152, 30, false, { l: 6.5, w: 3, h: 0.9 });
    pyramid(152, 52, 6.5, 6.5, 1.2, 3.2);
    flatRail(142.5, 24, 142.5, 40, 0.5); flatRail(161.5, 24, 161.5, 40, 0.6);
    ledge(143, 60, 143.7, 66, 0.5); ledge(160.3, 60, 161, 66, 0.5);
    tape(152, 6.2, 18.5, 'Above the Pacific Bowl quarter');
    spot('bowl', 152, 41, N, { label: 'Pacific Bowl' });
    kicker(127, 41, 'e', { w: 3, l: 3.2, h: 1 });
  }

  // ============ FORESHORE ============
  {
    zone(-196, -138, 197, -98, 'wharf');
    for (let x = -186; x < 170; x += 52) flatRail(x, -136.8, x + 44, -136.8, 0.95, { look: 'wharf' });
    bldg(-176, -126, -140, -107, 8, 'shed', { face: 's', name: 'WHARF No.3' });
    bldg(-62, -124, -34, -107, 7, 'shed', { face: 's', name: 'FISH CO-OP' });
    bldg(64, -122, 86, -107, 6, 'shed', { face: 's', name: 'FERRY WHARF' });
    cont(-112, -113, true, 0, 0); cont(-112, -115.5, true, 0, 2); cont(-112, -115.5, true, 1, 4);
    ramp(-130, -114.25, -118, -111.75, Y, Y + 2.6, 'e', { look: 'wood', surf: 'wood' });
    cont(-96, -113, true, 0, 5); cont(-96, -115.5, true, 0, 1);
    ramp(-90, -116.75, -78, -111.75, Y, Y + 2.6, 'w', { look: 'wood', surf: 'wood' });
    gap('Container Hop', 700, [-118, -117, -106, -111.5], [-102, -117, -90, -111.5], { minY: 2 });
    tape(-96, Y + 3.8, -114, 'On the containers at the wharf');
    cont(-120, -128, true, 0, 3); cont(-120, -128, true, 1, 0); cont(-104, -129, true, 0, 2);
    for (const cx of [12, 132]) { add('crane', { x: cx, y: Y, z: -127 }); for (const [a, b] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) W.post(cx + a, -127 + b, 0.5); }
    flatRail(-26, -110, 0, -110, 0.4, { look: 'track' }); flatRail(24, -110, 50, -110, 0.4, { look: 'track' });
    funbox(-12, -122, true, { l: 7, w: 2.5, h: 0.9 });
    kicker(28, -124, 'e', { w: 3.5, l: 4, h: 1.3, power: 1.25 });
    for (let i = 0; i < 3; i++) prop('crates', 37, -125.6 + i * 1.6, i, { box: [0.75, 0.75, 1.5] });
    gap('Cargo Clearance', 700, [25, -127, 31, -121], [39, -131, 60, -117]);
    for (let x = 96; x < 122; x += 10) bench(x, -133, true);
    ledge(146, -114, 164, -113.2, 0.5, { look: 'sandstone' });
    ledge(150, -126, 150.8, -118, 0.5, { look: 'sandstone' });
    funbox(170, -122, false, { l: 6, w: 2.4, h: 0.8 });
    for (let x = -138; x <= 180; x += 52) prop('bollard', x, -137, 0, { r: 0.25, h: 0.6 });
    for (let x = 94; x < 176; x += 13) tree(x, -102.5, 'palm', 1.1);
    for (const x of [-70, -26, 56, -134]) tree(x, -103, 'palm', 1.1);
    prop('anchor', 108, -118, 0.5, { box: [1.2, 1.2, 3] });
    spot('wharf', 6, -104, E, { label: 'The Foreshore' });
    spot('ferry', 75, -128, N, { label: 'Ferry Wharf' });
    canLine(-180, -134.5, -150, -134.5, 5);
    add('ship', { x: -70, y: WATER_Y, z: -168 });
    add('ferry', { x: 75, y: WATER_Y, z: -150 });
  }

  // ============ BEACH ============
  {
    zone(178, -98, 197.5, 204, 'promenade');
    for (let z = -96; z < 60; z += 46) ledge(196.8, z, 197.6, z + 32, 0.55, { look: 'seawall' });
    for (let z = -88; z < 190; z += 17) if (Math.abs(z) > 8 && Math.abs(z - 84) > 8) tree(180.5, z, 'pine', R.range(0.95, 1.25));
    bldg(186, -66, 194, -48, 5.5, 'kiosk', { face: 'w', face2: 'e', name: 'SURF CLUB' });
    bldg(187, 34, 193, 42, 3.6, 'kiosk', { face: 'w', face2: 'e', name: 'SOFT SERVE' });
    funbox(189, -22, false, { l: 7, w: 2.4, h: 0.8 });
    flatRail(188, 52, 188, 76, 0.5);
    flatRail(189, -94, 189, -74, 0.5);
    flatRail(189, 110, 189, 140, 0.55);
    kicker(189, 96, 's', { w: 3, l: 3.5, h: 1.1, y: gy(189, 94) });
    add('baths', { x0: 204, x1: 240, z0: -132, z1: -108 });
    add('lifeguard', { x: 207, y: terrain(207, 4), z: 4 });
    W.post(207, 4, 1.3);
    tape(208, terrain(208, 60) + 1.2, 60, 'Down on the sand');
    for (const [x, z] of [[204, -30], [209, -18], [203, 22], [210, 40], [205, 75], [206, -70]]) prop('umbrella', x, z, R.range(0, 6), { col: R.int(0, 4) });
    spot('beach', 189, 6, N, { label: 'Southside Beach' });
    tape(200, terrain(200, -120) + 1.2, -120, 'By the ocean baths');
    canLine(192, 50, 192, 80, 5);
    add('headland', { x: 300, y: 0, z: -330 });
  }

  // ============ THE HILL ============
  {
    zone(-196, 90, 178, 204, 'hillside');
    // Brown St: a steep pedestrian stair street between Union and Darby.
    const bx = -35;
    zone(bx - 5, 90, bx + 5, 158, 'lane');
    zone(66, 90, 74, 158, 'lane');
    const rows = [[-160, -110], [-90, -42], [-28, 20], [40, 64], [76, 100], [120, 160]];
    for (const [a, b] of rows) for (let x = a; x < b - 8;) {
      const w = Math.min(R.range(11, 17), b - x);
      bldg(x, 96, x + w - 1.5, 108, R.range(6.5, 9), 'terrace', { face: 'n', low: true });
      x += w;
    }
    // houses stepping up the hill streets, side-on
    for (const [x0, x1, f] of [[-124, -110, 'e'], [-90, -77, 'w'], [7, 20, 'e'], [40, 53, 'w'], [87, 100, 'e'], [120, 133, 'w']])
      for (let z = 114; z < 150; z += 12) bldg(x0, z, x1, z + 10, R.range(5.5, 8), 'house', { face: f, low: true });
    lawn(-76, 112, -42, 154); lawn(-28, 112, 5, 154); lawn(55, 112, 64, 154); lawn(76, 112, 85, 154);
    lawn(-196, 112, -126, 204); lawn(136, 112, 176, 204);
    for (let i = 0; i < 26; i++) {
      const pick = [[-74, -44], [-26, 3], [-190, -130], [140, 172]][i % 4];
      tree(R.range(pick[0], pick[1]), R.range(116, i % 4 > 1 ? 196 : 150), R.pick(['gum', 'camphor', 'gum', 'plane']), R.range(0.9, 1.3));
    }
    // Brown St handrail run with landings
    flatRail(bx, 100, bx, 124, 0.7, { look: 'hand' }); flatRail(bx, 130, bx, 152, 0.7, { look: 'hand' });
    flatRail(70, 104, 70, 146, 0.6);
    gap('Brown St Bomb', 700, [bx - 6, 140, bx + 6, 175], [bx - 8, 60, bx + 8, 96], { ride: true, minSpeed: 12 });
    gap('Darby St Downhill', 500, [24, 150, 36, 175], [24, 40, 36, 92], { ride: true, minSpeed: 12.5 });
    canLine(30, 150, 30, 100, 7); canLine(-100, 150, -100, 100, 7); canLine(bx - 2.5, 150, bx - 2.5, 100, 6);

    // The Lookout
    zone(-124, 170, 134, 204, 'paving');
    const ly = HILLH + KERB;
    bldg(-84, 182, -52, 200, 15, 'cathedral', { face: 'n', name: 'ST BRENDANS' });
    W.box(-72, 178, -64, 186, ly + 40, { bldg: true });
    add('spire', { x: -68, y: ly, z: 182, h: 40 });
    const dy = ly + 1.5, deck = slab(-14, 182, 22, 198, dy, { look: 'sandstone' });
    ramp(22, 186, 31, 194, ly, dy, 'w'); ramp(-23, 186, -14, 194, ly, dy, 'e');
    stairsFrom(4, 182, 12, dy, 's', { rails: [0.25, 0.75] });
    edge(-14, 182, -2, 182, dy, deck); edge(10, 182, 22, 182, dy, deck);
    gap('Lookout Leap', 600, [-4, 181.5, 12, 190], [-6, 160, 14, 178.5]);
    prop('cannon', -8, 192, N, { box: [0.8, 1.4, 1.3], y: dy }); prop('cannon', 16, 192, N, { box: [0.8, 1.4, 1.3], y: dy });
    prop('obelisk', 70, 190, 0, { box: [1.6, 1.6, 12], tall: true });
    pyramid(70, 190, 6, 6, 1, 2.5, { look: 'sandstone' });
    tape(4, dy + 1.2, 195, 'Top of the Lookout');
    for (const x of [40, 52, 88, 100]) bench(x, 178, true);
    flatRail(38, 186, 56, 186, 0.5);
    funbox(100, 190, true, { l: 6.5, w: 2.2, h: 0.8 });
    for (const x of [-110, -96, -40, -30, 116, 126]) tree(x, 196 - (x % 3), 'gum', 1.2);
    bldg(-122, 176, -108, 188, 5, 'kiosk', { face: 'e', name: 'HILLTOP KIOSK' });
    spot('lookout', 4, 175, N, { label: 'The Lookout' });
  }

  // ============ RAIL YARDS ============
  {
    zone(-196, -98, -176, 90, 'gravel');
    add('railwall', { x: -196, z0: -140, z1: 210 });
    for (let z = -84; z < 76; z += 15) if (z < -14 || z > 8) { W.box(-192.5, z, -189.5, z + 13, Y + 4, { surf: 'metal' }); add('wagon', { x: -191, y: Y, z: z + 6.5, col: R.int(0, 3) }); }
    flatRail(-183, -72, -183, -36, 0.45, { look: 'track' });
    flatRail(-183, 24, -183, 64, 0.45, { look: 'track' });
    tape(-187, Y + 1.2, 0, 'Where King St hits the buffers');
    prop('buffer', -186, -3, E, { box: [1, 0.4, 1.2] });
  }

  // ============ streets ============
  park(HERO.wagon.x, HERO.wagon.z, E + 0.12, 'promo', { hero: true });
  park(HERO.sedan.x, HERO.sedan.z, E + 0.06, 'sedan80', { hero: true, col: 0 });
  const heroBlock = x => x > -96 && x < 26;
  for (const [d, z, s] of [[14, -9.8, 1.2], [25, -11, 1.1], [50, -14, 0.95]]) tree(HERO.cam.x + d, z, 'plane', s);
  const kinds = ['sedan', 'wagon', 'hatch', 'ute', 'sedan80', 'sedan', 'van', 'wagon', 'hatch'];
  for (let i = 0; i < 4; i++) {
    const a = XROADS[i].x + 18, b = XROADS[i + 1].x - 18;
    for (let x = a; x < b; x += R.range(8, 15)) {
      if (!heroBlock(x) && R.chance(0.55) && !(x > -125 && x < -105)) park(x, -5.3, E, R.pick(kinds), { col: R.int(0, 9) });
      if (R.chance(0.4) && !(x > -96 && x < 0)) park(x + 2, 5.3, Wd, R.pick(kinds), { col: R.int(0, 9) });
    }
    for (let x = a; x < b; x += R.range(12, 24)) {
      if (R.chance(0.5) && Math.abs(x + 55) > 25) park(x, -96.8, E, R.pick(kinds), { col: R.int(0, 9) });
      if (R.chance(0.4)) park(x, 88.8, Wd, R.pick(kinds), { col: R.int(0, 9) });
    }
  }
  const nearCross = (x, m = 9) => XROADS.some(r => Math.abs(x - r.x) < r.hw + m);
  const free = (x, z, m = 2) => !W.blocked(x, gy(x, z) + 1, z, m * 0.5) && !C.trees.some(t => Math.hypot(t.x - x, t.z - z) < m + 1) && !C.lamps.some(t => Math.hypot(t.x - x, t.z - z) < m) && !Object.values(C.spots).some(t => Math.hypot(t.x - x, t.z - z) < 4);
  for (let x = -160; x <= 170; x += 30) {
    for (const [lx, lz, rot] of [[x, -7.2, S], [x + 15, 7.2, N], [x + 6, -85.3, N], [x + 20, -98.7, S], [x, 77.3, S], [x + 15, 90.7, N]])
      if (!nearCross(lx, 3) && free(lx, lz, 1.5)) lamp(lx, lz, rot);
  }
  for (const r of XROADS) for (let z = -70; z < r.z1 - 10; z += 28) {
    if (ZROADS.some(q => Math.abs(z - q.z) < 14)) continue;
    const sx = (Math.round(z / 28) % 2) ? 1 : -1, lx = r.x + sx * (r.hw + 0.7);
    if (free(lx, z, 1.5)) lamp(lx, z, sx > 0 ? Wd : E);
  }
  for (const r of XROADS.slice(1, 4)) for (const q of ZROADS.slice(0, 3)) for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
    const x = r.x + sx * (r.hw + 0.8), z = q.z + sz * (q.hw + 0.8);
    C.signals.push(add('signal', { x, y: gy(x, z), z, sx, sz, nx: r.x, nz: q.z })); W.post(x, z, 0.15, 6);
  }
  // telegraph poles marching down the south side, as in the footage
  for (let x = -88; x < 24; x += 27) { if (free(x, 7.4, 1)) { add('pole', { x, y: Y, z: 7.4 }); W.post(x, 7.4, 0.18, 10); } }
  prop('busstop', 52, -8.4, S, { box: [2.2, 0.7, 2.6] });
  prop('busstop', 128, 8.6, N, { box: [2.2, 0.7, 2.6] });
  prop('busstop', -150, 75.6, S, { box: [2.2, 0.7, 2.6] });
  for (let x = -158; x < 165; x += 19) {
    if (nearCross(x, 6)) continue;
    if (!heroBlock(x) && free(x, -7.9, 3) && !(x > -125 && x < -105)) tree(x, -7.9, 'plane', R.range(0.85, 1.05));
    if (free(x + 7, -84.6, 3)) tree(x + 7, -84.6, 'plane', R.range(0.8, 1));
    if (!heroBlock(x) && free(x + 4, 76.6, 3) && x > -100) tree(x + 4, 76.6, 'plane', R.range(0.8, 1));
  }
  const clutter = ['bin', 'phone', 'postbox', 'newsbox', 'hydrant', 'bin', 'meter', 'meter'];
  for (let i = 0; i < 90; i++) {
    const x = R.range(-165, 168), q = R.pick(ZROADS.slice(0, 3)), side = R.chance(0.5) ? 1 : -1, z = q.z + side * (q.hw + 1.0);
    if (nearCross(x, 8) || (q.z === 0 && x > -96 && x < 26) || !free(x, z, 2.5)) continue;
    if (C.items.some(t => t.type === 'prop' && Math.hypot(t.x - x, t.z - z) < 6)) continue;
    const k = R.pick(clutter);
    prop(k, x, z, side < 0 ? S : N, { r: k === 'phone' ? 0.5 : k === 'meter' || k === 'hydrant' ? 0 : 0.3, h: k === 'phone' ? 2.3 : 1.2 });
  }

  // Roadworks on Wharf Rd.
  kicker(-64, -92, 'e', { w: 3.2, l: 3.8, h: 1.15, power: 1.2, y: 0 });
  add('roadworks', { x0: -60, x1: -52, z0: -94, z1: -90 });
  gap('Roadworks Gap', 650, [-67, -95, -61, -89], [-52, -98, -34, -86]);
  for (const [x, z] of [[-61, -94.6], [-61, -89.4], [-51, -94.6], [-51, -89.4], [-56, -94.8], [-56, -89.2]]) smash('cone', x, z);

  // Council "NO SKATING" signs and wheelie bins to plough through.
  const signs = [[-60, -9.6], [-30, -9.8], [44, -9.6], [92, -9.6], [128, -9.6], [-150, -10.5], [-66, 9.4], [-24, 9.6], [12, 9.6], [67, -46], [73, -72], [-50, 36], [-6, 36], [58, 20], [82, 20], [147, 41], [186, -36], [192, 22], [186, 84], [-20, -104], [44, -104], [100, -108], [-118, -10], [-40, -56], [70, 98], [-38, 97], [60, 176], [-20, 176]];
  signs.forEach(([x, z], i) => { if (!W.blocked(x, W.height(x, z) + 1, z, 0.6)) smash('sign', x, z, i * 1.3); });
  for (const [x, z] of [[-86, -44], [-44, -58], [10, -58], [-108, 36], [150, -40], [126, -46], [-180, -20], [-180, 14], [56, -45], [160, -104], [-70, -130], [24, 176]])
    if (!W.blocked(x, W.height(x, z) + 1, z, 0.6)) smash('bin', x, z, x);

  for (const d of DISTRICTS) if (d.id !== 'yard') C.walks.push({ x0: d.x0 + 2.4, z0: d.z0 + 2.6, x1: d.x1 - 2.4, z1: d.z1 - 2.4, n: d.id === 'civic' || d.id === 'bowl' ? 3 : 5, id: d.id });
  C.walks.push({ line: [[-130, -133.5], [170, -133.5]], n: 7 }, { line: [[183.5, -90], [183.5, 150]], n: 7 }, { line: [[72.5, -84], [72.5, -70]], n: 1 }, { line: [[67.5, -46], [67.5, -12]], n: 2 },
    { line: [[-90, 28], [-56, 28]], n: 2 }, { line: [[-8, 29], [20, 29]], n: 1 }, { line: [[-100, 174], [-30, 174]], n: 2 }, { line: [[36, 175], [110, 175]], n: 2 });

  spot('start', HERO.skater.x, HERO.skater.z, Wd, { label: 'King St' });
  return C;
}
