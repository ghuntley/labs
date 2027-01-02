// Sky lanes for the upcar. Each runs toward -z inside a corridor around a wandering centre line.
import { land, fbm } from './world.js';
import { SQUALL } from './looks.js';
import { smooth, clamp, rng, hashStr } from './util.js';

// w, h: half width and half height of the corridor. alt: height above the ground. climb: metres per metre.
export const COURSES = {
  suburbs: { w: 16, h: 9, wind: 50, swell: 14, alt: 160, traffic: 1.6, ads: 1, kind: 'pods' },
  sunset: { w: 18, h: 10, wind: 60, swell: 18, alt: 220, traffic: 0.8, ads: 0.6, kind: 'blimps', look: 'sunset' },
  rain: { w: 16, h: 9, wind: 40, swell: 8, alt: 80, climb: 0.22, traffic: 1.2, ads: 0.8, kind: 'clouds', clearAt: 0.5 },
  test: { w: 16, h: 9, wind: 70, swell: 22, alt: 90, traffic: 0.6, ads: 1.4, kind: 'test', gates: 0.8 },
  drop: { w: 14, h: 8, wind: 30, swell: 6, alt: 420, climb: -0.28, traffic: 0.8, ads: 0.6, kind: 'drop' },
  country: { w: 18, h: 9, wind: 70, swell: 12, alt: 45, traffic: 0.5, ads: 0.4, kind: 'country' },
  storm: { w: 15, h: 9, wind: 60, swell: 16, alt: 110, traffic: 1.4, ads: 0.5, kind: 'industry', gust: 1 },
  mountain: { w: 16, h: 9, wind: 60, swell: 10, alt: 50, climb: 0.16, traffic: 0.4, ads: 0.3, kind: 'mountain' },
  black: { w: 16, h: 9, wind: 40, swell: 8, alt: 40, traffic: 1.0, ads: 0.3, kind: 'ash' },
  rush: { w: 18, h: 10, wind: 60, swell: 18, alt: 160, traffic: 1.6, ads: 1.4, kind: 'pods' },
};

const far = { solid: false, many: true, shadow: false };

export function buildCourse(L, id, o) {
  const C = COURSES[id], len = o.len || 1400, seed = hashStr(id + (o.title || '')) % 997, r = rng(seed + 1), ph = r() * 6;
  L.r = r;
  const ease = d => smooth(d / 150);
  const cx = d => ((Math.sin(d * 0.004 + ph) - Math.sin(ph)) * C.wind + (Math.sin(d * 0.0093 + ph * 2) - Math.sin(ph * 2)) * C.wind * 0.3) * ease(d);
  const grade = d => (C.climb || 0) * clamp(d, 0, len);
  const cy = d => C.alt + grade(d) + (Math.sin(d * 0.006 + ph * 3) - Math.sin(ph * 3)) * C.swell * ease(d);
  const K = L.course = { id, C, len, w: C.w, h: C.h, cx, cy, gates: [], obs: [], ads: [], at: (d, ox = 0, oy = 0) => ({ x: cx(d) + ox, y: cy(d) + oy, z: -d }) };

  // ---- gates, traffic and sponsored detours
  const gap = 110 * (C.gates || 1); let ox = 0, oy = 0, i = 0;
  for (let d = 120; d < len - 40; d += gap * r.range(0.85, 1.15), i++) {
    ox = clamp(ox + r.range(-11, 11), -C.w * 0.7, C.w * 0.7); oy = clamp(oy + r.range(-6, 6), -C.h * 0.7, C.h * 0.7);
    K.gates.push({ i, d, ox, oy, ...K.at(d, ox, oy) });
    if (r() < C.ads * 0.6) {
      const ax = clamp(ox + (ox > 0 ? -1 : 1) * r.range(8, 12), -C.w * 0.85, C.w * 0.85), ay = clamp(oy + r.range(-5, 5), -C.h * 0.8, C.h * 0.8);
      K.ads.push({ i: K.ads.length, d: d + gap * 0.5, ox: ax, oy: ay, kind: r.int(0, 5), ...K.at(d + gap * 0.5, ax, ay) });
    }
    for (let k = 0; k < Math.round(C.traffic * r.range(0.5, 1.5)); k++) {
      const tx = r.range(-C.w * 0.9, C.w * 0.9), ty = r.range(-C.h * 0.9, C.h * 0.9), td = d + gap * r.range(0.3, 0.7);
      K.obs.push({ i: K.obs.length, d: td, ox: tx, oy: ty, v: r.range(8, 16), m: r() < 0.3 ? 'drone' : 'trafficCar', tint: r.pick([0xffffff, 0xff7060, 0x70a0ff, 0xffd060, 0x80e0a0, 0xc090ff]) });
    }
  }

  // ---- ground
  const side = (x, z) => Math.abs(x - cx(clamp(-z, 0, len)));
  const along = z => Math.max(0, z - 100, -z - len - 200);
  const G = { inner: 200, innerZ: len / 2 + 200, cz: -len / 2, size: 6000, n: 150, scale: 3 };
  const kind = C.kind;
  if (kind === 'mountain') {
    const base = land({ amp: 8, freq: 0.01, seed, mtn: 600, range: 'alps', from: 300, to: 1500, hills: 120, dist: (x, z) => Math.max(side(x, z), along(z)) });
    L.height = (x, z) => { const d = clamp(-z, 0, len), s = side(x, z); return grade(d) + base(x, z) * (0.3 + smooth(s / 150)) + smooth((s - 40) / 300) * 160 + smooth((-z - len - 300) / 800) * 300; };
    L.ground = { ...G, a: 'forest', b: 'needles', cap: 260, scale: 2 };
  } else if (kind === 'country') {
    L.height = land({ amp: 6, freq: 0.006, seed, hills: 60, from: 400, mtn: 300, dist: (x, z) => Math.max(side(x, z), along(z)) });
    L.ground = { ...G, a: 'grass', b: 'stubble', scale: 3, mask: (x, z) => ((Math.floor(x / 160) + Math.floor(z / 220) * 3) % 3 === 0 ? 1 : 0) };
  } else if (kind === 'industry' || kind === 'ash') {
    L.height = land({ amp: 4, freq: 0.005, seed, hills: 40, from: 500, dist: (x, z) => Math.max(side(x, z), along(z)) });
    L.ground = { ...G, a: 'mud', b: 'asphalt', tintA: 0x807870, tintB: 0x909090, scale: 3 };
  } else if (kind === 'test') {
    L.height = land({ amp: 3, freq: 0.006, seed, hills: 50, from: 400, mtn: 400, dist: (x, z) => Math.max(side(x, z), along(z)) });
    L.ground = { ...G, a: 'grass', b: 'lawn', scale: 3 };
  } else {
    L.height = (x, z) => (fbm(x * 0.002, z * 0.002, seed, 3) - 0.5) * 20;
    L.ground = { ...G, a: 'asphalt', b: 'grass', scale: 4, mask: (x, z) => smooth((fbm(x * 0.004, z * 0.004, seed + 2, 2) - 0.5) * 6) };
  }
  const gy = (x, z) => L.height(x, z);
  // a spot beside the corridor
  const beside = (d, near, spread) => { const s = r() < 0.5 ? -1 : 1; return cx(d) + s * (C.w + near + r() * spread); };
  const each = (step, f, extra = 500) => { for (let d = -150; d < len + extra; d += step) f(d + r() * step * 0.5); };
  const pods = (step, near = 25, spread = 250, dy = 80) => each(step, d => {
    const x = beside(d, near, spread), y = cy(d) + r.range(-dy, dy * 0.7), close = Math.abs(x - cx(d)) < 90;
    L.put(close ? r.pick(['pod1', 'pod2']) : r.pick(['podFar', 'podFar2']), x, -d, { ...far, y: Math.max(20, y), ry: r() * 6, s: r.range(0.9, 1.3) });
    if (close) L.extras.push({ k: 'bubble', x, y: Math.max(20, y), z: -d, r: 16 * L.items[L.items.length - 1].s });
  });
  const boards = (step) => each(step, d => {
    const s = r() < 0.5 ? -1 : 1, x = cx(d) + s * (C.w + r.range(22, 50)), it = L.put('billboard', x, -d, { ...far, y: cy(d) + r.range(-5, 20), ry: -s * 0.5 });
    L.front(it, 0.9, 0, 32, 16);
  });
  const sprawl = () => { for (let d = -300; d < len + 1500; d += 320) for (const x of [-700, -350, 0, 350, 700]) L.put('sprawl', x + r.range(-50, 50), -d, { ...far, y: gy(x, -d) - 2, ry: r() * 6 }); };
  const towers = (step, near = 200) => each(step, d => { const x = beside(d, near, 600); L.put(r.pick(['tower1', 'tower2', 'tower3']), x, -d, { ...far, y: gy(x, -d) - 5, s: r.range(1, 2.2), ry: r() * 6 }); }, 1200);
  const lanes = n => { for (let k = 0; k < n; k++) { const d = r.range(0, len); L.mover('farCar', cx(d), cy(d) + r.range(-40, 50), -d, { k: 'lane', vx: (k % 2 ? 1 : -1) * r.range(25, 50), span: 500, ry: k % 2 ? Math.PI / 2 : -Math.PI / 2, cx: cx(d) }); } };

  if (kind === 'pods' || kind === 'clouds' || kind === 'drop') {
    pods(kind === 'clouds' ? 30 : 16, 25, 300, kind === 'drop' ? 120 : 80);
    each(350, d => { const x = beside(d, 110, 250); L.put('estate', x, -d, { ...far, y: Math.max(60, cy(d) + r.range(-90, 40)), ry: r() * 6 }); });
    each(400, d => L.put('pylon', beside(d, 60, 200), -d, { ...far, y: cy(d) + 40 }));
    each(500, d => L.put('skyBridge', cx(d + 250), -(d + 250), { ...far, y: cy(d + 250) + (r() < 0.5 ? 35 : -45), ry: r.range(-0.3, 0.3) }), 0);
    boards(160); sprawl(); towers(120); lanes(30);
    if (kind === 'clouds') { L.clouds = { y: cy(len * C.clearAt), len }; }
    if (kind === 'drop') { for (let d = 60; d < len; d += 70) L.extras.push({ k: 'tube', x: cx(d), y: cy(d), z: -d, pitch: Math.atan(C.climb) }); L.put('ranch', cx(len), -len - 120, { ...far, s: 2 }); }
    if (kind === 'pods') L.put('estate', cx(len), -len - 160, { ...far, y: cy(len) - 30 });
  } else if (kind === 'blimps') {
    L.put('domeMall', cx(0) + 40, 160, { ...far, y: 0, s: 1.5 });
    each(70, d => L.mover('blimp', beside(d, 40, 350), cy(d) + r.range(-60, 80), -d, { k: 'drift', ry: r.range(-0.6, 0.6) + Math.PI, s: r.range(0.8, 1.4), rate: r.range(1, 3) }), 800);
    pods(60, 60, 400, 100); boards(260); sprawl(); towers(200, 400); lanes(14);
    L.put('estate', cx(len), -len - 160, { ...far, y: cy(len) - 30 });
    L.clouds = { y: 120, len, thin: 1 };
  } else if (kind === 'test') {
    L.put('showroom', 0, 60, { ...far, ry: Math.PI, s: 1.5 });
    boards(110); pods(70, 60, 300); towers(150, 400); lanes(10);
    each(12, d => { const x = beside(d, 0, 400) + r.range(-30, 30); L.put('farTree', x, -d, { ...far, s: r.range(1.5, 3) }); });
    each(200, d => L.put('domeMall', beside(d, 150, 300), -d, { ...far, s: 0.8 }));
  } else if (kind === 'country') {
    each(5, d => { const x = beside(d, -10, 500); if (fbm(x * 0.005, d * 0.005, seed) > 0.47) L.put('farTree', x, -d, { ...far, s: r.range(1.5, 2.8) }); });
    each(160, d => { const x = beside(d, 40, 200); L.put('barn', x, -d, { ...far, ry: r() * 6, s: 1.3 }); });
    each(250, d => L.put('airFactory', beside(d, 300, 300), -d, { ...far, ry: r() * 6 }));
    for (let k = 0; k < 80; k++) { const d = len - 200 + (k >> 2) * 14, x = cx(len) + ((k % 4) - 1.5) * 60; L.put('meatRow', x, -d, { ...far, s: 1.3 }); }
    each(300, d => L.mover('blimp', beside(d, 100, 300), cy(d) + r.range(60, 120), -d, { k: 'drift', ry: Math.PI, rate: 2 }));
    boards(400); lanes(6);
  } else if (kind === 'industry') {
    each(45, d => { const x = beside(d, 30, 300), m = r() < 0.75 ? 'stack' : 'cooler', s = r.range(1, 1.8); L.put(m, x, -d, { ...far, s }); if (Math.abs(x - cx(d)) < 160 && r() < 0.6) L.emit('stack', x, gy(x, -d) + (m === 'stack' ? 120 : 95) * s, -d, 2.5 * s, 0x6a6e74); });
    each(220, d => L.put('airFactory', beside(d, 100, 200), -d, { ...far, ry: r() * 6 }));
    each(90, d => L.put('shanty', beside(d, -20, 300), -d, { ...far, ry: r() * 6, s: 1.2 }));
    each(260, d => L.put('freighter', beside(d, 60, 200), -d, { ...far, y: cy(d) + r.range(-20, 60), ry: r.range(-0.8, 0.8) + Math.PI }));
    boards(300); lanes(12);
  } else if (kind === 'mountain') {
    each(2.2, d => { const x = beside(d, -14, 350); L.put(Math.abs(x - cx(d)) < 80 ? r.pick(['pine', 'pine2']) : 'farPine', x, -d, { ...far, s: r.range(1.2, 2.2), ry: r() * 6 }); });
    each(300, d => L.put('pylonLift', beside(d, 60, 80), -d, { ...far, s: 2, ry: 0.2 }));
    each(120, d => L.put('rock2', beside(d, 10, 100), -d, { ...far, s: r.range(3, 7), ry: r() * 6 }));
    for (let k = 0; k < 6; k++) L.put(k ? 'cabinOut' : 'motel', cx(len) + (k - 2.5) * 25, -len - 60 - (k % 2) * 30, { ...far, s: 1.5 });
    L.put('lights', 0, 700, { ...far, y: 12 });
    boards(500);
  } else if (kind === 'ash') {
    sprawl(); towers(80, 150);
    each(60, d => { const x = beside(d, 20, 300); L.put(r.pick(['shanty', 'stack', 'tower2']), x, -d, { ...far, ry: r() * 6 }); if (r() < 0.5) L.emit('smoke', x, gy(x, -d) + 10, -d, 8, 0x151515); });
    each(200, d => L.put(r() < 0.5 ? 'pyramid' : 'domeMall', beside(d, 80, 200), -d, { ...far, s: 0.8 }));
    each(25, d => L.put(r() < 0.5 ? 'ranch' : 'ranch2', beside(d, 0, 150), -d, { ...far, ry: r() * 6 }));
    boards(250); lanes(20);
  }
  L.grade = { shadowR: 60, dens: kind === 'industry' || kind === 'ash' ? 0.0013 : kind === 'clouds' ? 0.0014 : 0.0006, fall: 0.001, fogSky: 4000 };
  if (kind === 'blimps' || kind === 'mountain') L.grade.az = -1.9;
  if (kind === 'industry') L.grades = { storm: SQUALL };
  if (kind === 'pods') {
    // fill in the city under the pods, on its own stream so the sky above stays as laid out
    const q = rng(seed + 77);
    for (let d = -140; d < len + 900; d += 320) for (const x of [-525, -175, 175, 525]) { const px = x + q.range(-60, 60), pz = -d + q.range(-60, 60); L.put('sprawl', px, pz, { ...far, y: gy(px, pz) - 3, ry: q() * 6, s: q.range(0.6, 0.85), tint: 0xc8c8d0 }).fill = true; }
  }
  if (C.look) L.lookAs = C.look;
  L.area(-C.w, C.w, -len, 0);
  L.mark('a', cx(0), 0, Math.PI, cy(0)); L.mark('b', cx(0) + 1, 0, Math.PI, cy(0)); L.cx = cx(0); L.cz = 0;
  L.look(cx(len), cy(len), -len);
}
