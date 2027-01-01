// The shape of the island: coastline, heights, colliders and landmarks.
// Pure data and maths, shared by the simulation and the renderer.
import { clamp, lerp, sstep, smooth, fbm, noise, wrap, rng, TAU } from './util.js';

// Angle 0 points south (+z), toward the home cove. Angle grows toward +x (east).
export const angOf = (x, z) => Math.atan2(x, z);

const bump = (a, c, w) => { const d = wrap(a - c) / w; return Math.exp(-d * d); };

// Distance from the island centre to the waterline.
export function shoreR(a) {
  let r = 32;
  r += 3.0 * Math.sin(a * 2 + 0.6) + 1.8 * Math.sin(a * 3 + 2.1) + 0.8 * Math.sin(a * 7 + 1);
  r -= 8.5 * bump(a, 0.05, 0.6); // home cove
  r += 9 * bump(a, -1.75, 0.28); // western point
  r += 6 * bump(a, 1.9, 0.4); // eastern spit
  r -= 4 * bump(a, 2.9, 0.35); // northern inlet
  return r;
}
// Metres beyond the waterline (negative inland).
export const offshore = (x, z) => Math.hypot(x, z) - shoreR(angOf(x, z));
export const polar = (a, off) => { const r = shoreR(a) + off; return [Math.sin(a) * r, Math.cos(a) * r]; };

// Fishing depth in "metres out". The bay around the pier stays shallow so the
// pier is a comfy seat rather than a shortcut.
export const PIER = { x: 9, z0: 19, z1: 36, w: 3.2, y: 1.15, headW: 7, headL: 5 };
export function depthAt(x, z) {
  const off = offshore(x, z);
  const a = angOf(x, z);
  const bay = 6 * bump(a, 0.3, 0.35) * sstep(0, 8, off);
  return Math.max(0, off - bay);
}

export const HILL = { x: -7, z: -13, r: 17, h: 9 };
export const LIGHTHOUSE = { x: -8, z: -14 };
export const SHOP = { x: -10, z: 11.5, rot: 0.85 };
export const SPAWN = { x: -1, z: 20.5, yaw: -0.05 }; // yaw: facing direction angle (0 = +z)
export const CAMP = { x: 15.5, z: 8 };
export const TROPHY = { x: 0, z: 8.5, rot: 0.05 };
export const RANGE = { x: 21, z: -3 }; // shooting range with bottles

// Local shop frame -> world.
export function shopPt(lx, lz) {
  const c = Math.cos(SHOP.rot), s = Math.sin(SHOP.rot);
  return [SHOP.x + lx * c + lz * s, SHOP.z - lx * s + lz * c];
}
export const KEEPER_AT = shopPt(0, 0.2);
export const COUNTER_AT = shopPt(0, 3.0);

const flat = (h, x, z, cx, cz, r, fall, y) => lerp(h, y, 1 - sstep(r, r + fall, Math.hypot(x - cx, z - cz)));

export function rawHeight(x, z) {
  const off = offshore(x, z);
  const a = angOf(x, z);
  if (off > 0) {
    // seabed: gentle shelf, then steps down through each band
    const d = depthAt(x, z);
    let h = -0.09 * off - 0.02 * d;
    h -= 1.2 * sstep(8, 13, d) + 3 * sstep(20, 26, d) + 5 * sstep(33, 40, d) + 8 * sstep(48, 56, d);
    h += (fbm(x * 0.08, z * 0.08, 3) - 0.5) * 1.2 * sstep(2, 12, off);
    return Math.max(h, -30);
  }
  const inl = -off;
  // beach
  let h = 1.25 * (1 - Math.exp(-inl / 6)) + inl * 0.012;
  h += (fbm(x * 0.07 + 3, z * 0.07, 3) - 0.5) * 1.6 * sstep(7, 16, inl);
  // rocky north and west get steeper shores
  const rocky = sstep(1.9, 2.5, Math.abs(a)) + 0.8 * bump(a, -1.75, 0.3);
  h += Math.min(1, rocky) * 1.6 * sstep(1.5, 9, inl) * (0.6 + 0.8 * noise(x * 0.15, z * 0.15));
  // hill
  const hd = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r;
  const hn = hd + (fbm(x * 0.12, z * 0.12, 3) - 0.5) * 0.35;
  h += HILL.h * smooth(1 - hn) * sstep(2, 12, inl);
  // a second knoll
  const kd = Math.hypot(x - 14, z + 14) / 10;
  h += 3.2 * smooth(1 - kd) * sstep(3, 10, inl);
  return h;
}

const PADS = [];
function pad(x, z, r, fall, y) { PADS.push([x, z, r, fall, y ?? rawHeight(x, z)]); }
pad(SHOP.x, SHOP.z, 5.5, 5, 1.35);
pad(CAMP.x, CAMP.z, 4.5, 4, 1.5);
pad(LIGHTHOUSE.x, LIGHTHOUSE.z, 4.5, 5, 9.6);
pad(TROPHY.x, TROPHY.z, 3.5, 3);
pad(PIER.x, PIER.z0, 3, 4, 1.0);
pad(5, -3, 4.5, 5, 2.6);

export function height(x, z) {
  let h = rawHeight(x, z);
  for (const p of PADS) h = flat(h, x, z, p[0], p[1], p[2], p[3], p[4]);
  return h;
}

// ---- walkable decks
export const DECKS = [
  { x0: PIER.x - PIER.w / 2, x1: PIER.x + PIER.w / 2, z0: PIER.z0, z1: PIER.z1, y: PIER.y },
  { x0: PIER.x - PIER.headW / 2, x1: PIER.x + PIER.headW / 2, z0: PIER.z1 - PIER.headL, z1: PIER.z1, y: PIER.y },
];
export function deckAt(x, z, m = 0) {
  for (const d of DECKS) if (x > d.x0 - m && x < d.x1 + m && z > d.z0 - m && z < d.z1 + m) return d;
  return null;
}
// Ground underfoot, including the pier.
export function ground(x, z) {
  const h = height(x, z), d = deckAt(x, z);
  return d ? Math.max(h, d.y) : h;
}
export function surface(x, z) {
  if (deckAt(x, z) && height(x, z) < PIER.y) return 'wood';
  const h = height(x, z);
  if (h < 0.02) return 'water';
  if (h > 2.2 || (offshore(x, z) < -13 && h > 1.3)) return 'grass';
  return 'sand';
}

// ---- colliders: circles {x,z,r,h} and oriented boxes {x,z,hw,hd,rot,h}
export const COLLIDERS = [];
const circ = (x, z, r, h = 3, tag = '') => { const c = { x, z, r, h, tag }; COLLIDERS.push(c); return c; };
const box = (x, z, hw, hd, rot, h = 3, tag = '') => { const c = { x, z, hw, hd, rot, c: Math.cos(rot), s: Math.sin(rot), h, tag, r: Math.hypot(hw, hd) }; COLLIDERS.push(c); return c; };

// ---- placed scenery, generated once from a fixed seed
export const PROPS = { palms: [], rocks: [], bushes: [], stacks: [], crates: [], barrels: [], torches: [], caches: [], targets: [] };

function build() {
  const R = rng(20270101);
  // shop shell: back room and counter
  let [x, z] = shopPt(0, -1.2); box(x, z, 3.3, 1.6, SHOP.rot, 4, 'shop');
  [x, z] = shopPt(0, 1.25); box(x, z, 2.6, 0.45, SHOP.rot, 1.1, 'counter');
  [x, z] = shopPt(-3.9, 0.6); circ(x, z, 0.8, 1.5, 'goods');
  [x, z] = shopPt(3.9, 0.4); circ(x, z, 0.8, 1.5, 'goods');
  circ(LIGHTHOUSE.x, LIGHTHOUSE.z, 3.0, 16, 'lighthouse');
  circ(CAMP.x, CAMP.z, 0.9, 0.6, 'fire');
  box(TROPHY.x, TROPHY.z, 2.6, 0.35, TROPHY.rot, 2.6, 'trophy');

  const clear = (x, z, m) => {
    if (Math.hypot(x - SHOP.x, z - SHOP.z) < 9 + m) return false;
    if (Math.hypot(x - CAMP.x, z - CAMP.z) < 6 + m) return false;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 7 + m) return false;
    if (Math.hypot(x - TROPHY.x, z - TROPHY.z) < 5 + m) return false;
    if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 7 + m) return false;
    if (Math.hypot(x - RANGE.x, z - RANGE.z) < 7 + m) return false;
    if (Math.abs(x - PIER.x) < 4 + m && z > 12) return false;
    if (Math.abs(x - 2) < 6 && z > 8) return false; // path from spawn inland
    for (const c of COLLIDERS) if (Math.hypot(x - c.x, z - c.z) < c.r + m + 1.2) return false;
    return true;
  };

  // hand-placed hero palms framing the cove
  const hero = [[-17, 15, -0.6], [-5, 4, 2], [7, 5, 1], [20.5, 13.5, 0.9], [21, 3, 1.4], [-19, 5, -1.2], [14, 15.5, 0.5], [-14.5, 17.5, -0.5]];
  for (const [px, pz, lean] of hero) {
    PROPS.palms.push({ x: px, z: pz, h: R.range(6.5, 9), lean: R.range(1.2, 2.4), dir: lean, seed: R() * 100 });
    circ(px, pz, 0.35, 6, 'palm');
  }
  for (let i = 0, n = 0; i < 900 && n < 46; i++) {
    const a = R.range(-Math.PI, Math.PI), off = -R.range(7, 26);
    const [px, pz] = polar(a, off);
    if (height(px, pz) > 6.5 || !clear(px, pz, 1.6)) continue;
    if (Math.abs(wrap(a)) < 0.6 && off > -14) continue; // keep the home beach open
    PROPS.palms.push({ x: px, z: pz, h: R.range(5.5, 10), lean: R.range(0.6, 2.6), dir: a + R.range(-0.6, 0.6), seed: R() * 100 });
    circ(px, pz, 0.35, 6, 'palm'); n++;
  }
  // boulders
  for (let i = 0, n = 0; i < 900 && n < 34; i++) {
    const a = R.range(-Math.PI, Math.PI);
    const rocky = Math.abs(a) > 1.5;
    if (!rocky && R() < 0.75) continue;
    if (Math.abs(a) < 0.75) continue;
    const off = R.range(-16, 2.5), s = R.range(0.8, rocky ? 2.8 : 1.6);
    const [px, pz] = polar(a, off);
    if (!clear(px, pz, s + 1)) continue;
    PROPS.rocks.push({ x: px, z: pz, s, seed: R() * 100, rot: R() * TAU });
    circ(px, pz, s * 0.85, s * 1.2, 'rock'); n++;
  }
  // cove framing rocks
  for (const [a, off, s] of [[-0.72, 1, 2.4], [-0.8, -2, 1.6], [-0.66, 3.5, 1.2], [0.78, 0.5, 2.2], [0.86, -2.5, 1.5], [0.74, 4, 1.1]]) {
    const [px, pz] = polar(a, off);
    PROPS.rocks.push({ x: px, z: pz, s, seed: R() * 100, rot: R() * TAU });
    circ(px, pz, s * 0.85, s * 1.2, 'rock');
  }
  for (let i = 0, n = 0; i < 600 && n < 70; i++) {
    const a = R.range(-Math.PI, Math.PI), [px, pz] = polar(a, -R.range(10, 30));
    if (!clear(px, pz, 0.2) || Math.hypot(px - LIGHTHOUSE.x, pz - LIGHTHOUSE.z) < 6) continue;
    PROPS.bushes.push({ x: px, z: pz, s: R.range(0.6, 1.5), seed: R() * 100, kind: R.int(0, 2) }); n++;
  }
  // sea stacks out in the water, landmarks only
  for (const [a, off, s, h] of [[-1.3, 62, 8, 15], [-1.5, 74, 5, 9], [1.4, 70, 9, 18], [2.5, 60, 8, 14], [-2.6, 66, 10, 20], [0.85, 105, 12, 24], [-0.62, 120, 14, 28]]) {
    const [px, pz] = polar(a, off);
    PROPS.stacks.push({ x: px, z: pz, s, h, seed: R() * 100 });
  }
  // tiki torches along the path
  for (const [tx, tz] of [[-4.2, 17.2], [5.2, 14.5], [6.8, 18.6], [11.2, 18.6], [-3.6, 11.5], [3.8, 10.5]]) {
    PROPS.torches.push({ x: tx, z: tz }); circ(tx, tz, 0.15, 2, 'torch');
  }
  // crates and barrels
  const crate = (cx, cz, s, rot, lvl = 0) => { PROPS.crates.push({ x: cx, z: cz, s, rot, lvl }); if (!lvl) circ(cx, cz, s * 0.62, s, 'crate'); };
  const barrel = (cx, cz) => { PROPS.barrels.push({ x: cx, z: cz }); circ(cx, cz, 0.42, 1.1, 'barrel'); };
  crate(12.4, 17.4, 1, 0.3); crate(12.5, 17.4, 0.7, 0.8, 1); barrel(13.6, 17.2); barrel(6.0, 17.6);
  [x, z] = shopPt(-4.6, -1.6); crate(x, z, 1.1, SHOP.rot + 0.2);
  [x, z] = shopPt(4.7, -1.8); barrel(x, z);
  [x, z] = shopPt(5.3, -1.0); barrel(x, z);
  // landmarks with collision
  PROPS.boat = { x: -10.5, z: 21.5, rot: 1.1 }; box(-10.5, 21.5, 0.9, 2.2, 1.1, 1, 'boat');
  PROPS.hut = { x: 5, z: -3, rot: 0.4 }; box(5, -3, 2.6, 2.3, 0.4, 4, 'hut');
  const [wx, wz] = polar(1.75, -3); PROPS.wreck = { x: wx, z: wz, rot: 1.2 }; box(wx, wz, 2.2, 6, 1.2, 3, 'wreck');
  PROPS.rack = { x: 11, z: 4, rot: 0.5 }; box(11, 4, 1.4, 0.3, 0.5, 2, 'rack');
  PROPS.hammock = { x: 22.5, z: 9, rot: 0.2 };
  // remove palms that collide with late landmarks
  PROPS.palms = PROPS.palms.filter(p => {
    const bad = COLLIDERS.some(c => ['hut', 'wreck', 'boat', 'rack'].includes(c.tag) && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1.5);
    if (bad) COLLIDERS.splice(COLLIDERS.findIndex(c => c.tag === 'palm' && c.x === p.x && c.z === p.z), 1);
    return !bad;
  });
  PROPS.rocks = PROPS.rocks.filter(p => {
    const bad = COLLIDERS.some(c => ['hut', 'wreck', 'boat', 'rack'].includes(c.tag) && Math.hypot(p.x - c.x, p.z - c.z) < c.r + p.s + 1);
    if (bad) COLLIDERS.splice(COLLIDERS.findIndex(c => c.tag === 'rock' && c.x === p.x && c.z === p.z), 1);
    return !bad;
  });
  PROPS.bushes = PROPS.bushes.filter(p => !COLLIDERS.some(c => ['hut', 'wreck'].includes(c.tag) && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1));

  // hidden stashes for the curious
  const stash = (sx, sz, v, name) => PROPS.caches.push({ i: PROPS.caches.length, x: sx, z: sz, v, name });
  stash(LIGHTHOUSE.x - 1, LIGHTHOUSE.z - 4.6, 150, 'Keeper\'s nest egg');
  let q = polar(-1.75, -3); stash(q[0], q[1], 80, 'Smuggler\'s tin');
  q = polar(2.9, -5); stash(q[0], q[1], 200, 'Message in a bottle (with cash)');
  q = polar(1.75, -8); stash(q[0] + 3, q[1] + 4, 120, 'Castaway\'s savings');
  stash(3.5, -7.2, 60, 'Mae\'s rainy-day jar');
  q = polar(-2.5, -8); stash(q[0], q[1], 250, 'Buried doubloons');
  for (const c of PROPS.caches) { const f = freeSpot(c.x, c.z, 1); c.x = f[0]; c.z = f[1]; }

  // bottles on a fence at the range
  for (let i = 0; i < 6; i++) PROPS.targets.push({ i, x: RANGE.x + 3 + (i % 2) * 0.2, z: RANGE.z - 3 + i * 1.2, y: 0 });
  for (const t of PROPS.targets) t.y = height(t.x, t.z) + 1.25;
}
build();

// Push a circle out of colliders. Mutates o.{x,z}. Returns true on contact.
export function collide(o, r, y = -1e9) {
  let hit = false;
  for (const c of COLLIDERS) {
    const dx = o.x - c.x, dz = o.z - c.z, lim = c.r + r;
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
    if (c.hw === undefined) {
      const d = Math.hypot(dx, dz);
      if (d < lim) { const k = d > 1e-5 ? (lim - d) / d : 0; if (d > 1e-5) { o.x += dx * k; o.z += dz * k; } else o.x += lim; hit = true; }
    } else {
      // into box space
      let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd);
      let ex = lx - qx, ez = lz - qz; const d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d > 1e-5) { lx = qx + (ex / d) * r; lz = qz + (ez / d) * r; }
      else {
        const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
        if (px < pz) lx = Math.sign(lx || 1) * (c.hw + r); else lz = Math.sign(lz || 1) * (c.hd + r);
      }
      o.x = c.x + lx * c.c + lz * c.s; o.z = c.z - lx * c.s + lz * c.c; hit = true;
    }
  }
  return hit;
}
export function blocked(x, z, r) {
  const o = { x, z }; return collide(o, r);
}
export function freeSpot(x, z, r = 0.6) {
  for (let i = 0; i < 80; i++) {
    const a = i * 2.4, d = i * 0.25, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (!blocked(px, pz, r) && ground(px, pz) > 0.15) return [px, pz];
  }
  return [x, z];
}

export const walkable = (x, z) => ground(x, z) > -0.75;

// Ray against tall scenery, for blocking shots. Returns distance or Infinity.
export function rayScenery(ox, oy, oz, dx, dy, dz, max) {
  let best = max;
  for (const c of COLLIDERS) {
    if (c.h < 1.4 || c.tag === 'torch') continue;
    const r = c.hw === undefined ? c.r : Math.min(c.hw, c.hd) + 0.3;
    const fx = c.x - ox, fz = c.z - oz, l2 = dx * dx + dz * dz;
    if (l2 < 1e-8) continue;
    const t = (fx * dx + fz * dz) / l2;
    if (t < 0 || t > best) continue;
    const px = ox + dx * t - c.x, pz = oz + dz * t - c.z, d2 = px * px + pz * pz;
    if (d2 > r * r) continue;
    const th = t - Math.sqrt((r * r - d2) / l2), y = oy + dy * th, g = c.g ?? (c.g = height(c.x, c.z));
    if (y < g + c.h && th > 0) best = th;
  }
  return best;
}

// Where along a ray the terrain or sea is hit.
export function rayGround(ox, oy, oz, dx, dy, dz, max) {
  let t = 0.5, prev = 0;
  while (t < max) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    const g = Math.max(0, ground(x, z));
    if (y < g) {
      let a = prev, b = t;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (oy + dy * m < Math.max(0, ground(ox + dx * m, oz + dz * m))) b = m; else a = m; }
      return b;
    }
    prev = t; t += Math.max(0.4, (y - g) * 0.6);
  }
  return Infinity;
}

// Good fishing spots for computer anglers, around the home cove and beyond.
export const SPOTS = [-0.62, 0.62, -0.22, 1.15, -1.1, 1.5].map(a => { const [x, z] = polar(a, -2.2); const f = freeSpot(x, z, 0.8); return { x: f[0], z: f[1], a }; });
