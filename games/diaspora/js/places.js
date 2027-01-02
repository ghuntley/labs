// Every place in the story. Pure layout data; gfx/scenery.js builds it.
import { Layout } from './world.js';
import { look, space, dream, inside, out } from './looks.js';
import { course, COURSE_LEN } from './engines.js';
import { CHALLENGES } from './challenges.js';
import { fbm, smooth, lerp, TAU } from './util.js';

const PI = Math.PI;
const face = (x, z, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
// Blender polar coordinates of the models, in world x and z.
const pol = (r, a) => [r * Math.cos(a), -r * Math.sin(a)];
const around = (n, r, f, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; f(Math.sin(a) * r, Math.cos(a) * r, a, i); } };
const sq = r => [-r, r, -r, r];
const outside = d => (x, z) => Math.hypot(x, z) < d;

// ------------------------------------------------------------------ shared pieces
function cosmos(L, o = {}) {
  L.env = space({ seed: (L.seed % 97) / 97, ...o });
  L.drift(o.r || 24); L.amb = 'cosmos';
  return L;
}
function abstract(L, c1, c2, o = {}) {
  const k = (c, s) => c.map(v => v * s);
  L.env = dream({ hor: k(c1, 0.05), zen: k(c2, 0.08), neb1: k(c1, 0.35), neb2: k(c2, 0.3), hemiC: o.hemiC ?? 0x8090c0, dimC: o.dimC, ...o });
  L.drift(o.r || 24); L.amb = 'mind';
  L.extra('dust', { n: 500, r: 60, color: o.dust ?? 0x8090ff });
  return L;
}
// A camera for scenes in which nobody has a body.
function vista(L, pos, at, o = {}) { L.vista = { pos, at, fov: o.fov || 55, orbit: o.orbit ?? 0.03 }; return L; }

// Rough radius of the models strewn along a course, so that none of them crowds it.
const BULK = { asteroid2: 13, cmesa: 16, chandelier: 11, paser: 17, gems2: 2, jelly: 4, coral: 4, coral2: 4, squid: 5, knot: 2.5, octa: 1.5, origami: 3, artifact2: 3 };
// Dressing along a flight course.
function flight(L, id, o = {}) {
  const path = CHALLENGES[id].path;
  L.flight = { id, path, rock: 'debris', rockS: 0.45, bar: 0xff5030, ...o };
  L.amb ||= 'cosmos';
  const was = L.inFlight; L.inFlight = true;
  const r = L.r, len = COURSE_LEN + 500;
  const along = (n, f) => { for (let i = 0; i < n; i++) { const d = -100 + (i + r()) / n * len; f(course(path, d), d, i); } };
  if (o.field) {
    const { m, n = 120, r0 = 45, r1 = 220, s0 = 1, s1 = 3, tint, y, flat, free } = o.field;
    along(n, c => {
      const a = r() * TAU, s = r.range(s0, s1), name = r.pick([].concat(m)), big = free || flat ? 0 : (BULK[name] || 3) * s;
      const d = Math.max(lerp(r0, r1, r() ** 1.5), free ? 0 : 42 + big);
      const t = Array.isArray(tint) && typeof tint[0] !== 'number' ? r.pick(tint) : tint;
      if (flat) { const side = r() < 0.5 ? -1 : 1; L.put(name, c.x + side * d, c.z, { y: y ?? L.height(c.x + side * d, c.z), s, ry: r() * TAU, many: true, tint: t, solid: false, shadow: false }); }
      else L.put(name, c.x + Math.cos(a) * d, c.z, { y: c.y + Math.sin(a) * d * 0.7, s, ry: r() * TAU, rx: r() * 3, many: true, tint: t, solid: false, shadow: false });
    });
  }
  if (o.rings) along(o.rings.n || 30, (c, d, i) => L.put(o.rings.m, c.x, c.z, { y: c.y - (o.rings.m === 'gate' ? 5 * (o.rings.s || 4) : 0), s: o.rings.s || 4, rz: o.rings.m === 'gate' ? 0 : i * 0.4, many: true, tint: o.rings.tint, solid: false, shadow: false, keep: true }));
  if (o.more) o.more(along, r);
  L.extra('dust', { n: 2500, r: 90, len, path, color: o.dust ?? 0xa0b0d0 });
  L.inFlight = was;
  return L;
}
// A set that exists only to be flown through.
function airway(L, id, env, o = {}) {
  L.env = env; L.drift(20); L.amb = o.amb || 'cosmos'; L.onlyFlight = true;
  const c = course(CHALLENGES[id].path, 0);
  L.meet(c.x, 0); L.height = () => c.y;
  vista(L, [c.x + 6, c.y + 4, 30], [c.x, c.y + (o.lookY ?? 2), -80], { orbit: 0.02 });
  return flight(L, id, o);
}
function lowland(L, tex, o = {}) {
  L.height = (x, z) => {
    const c = course('low', -z), off = Math.abs(x - c.x), k = smooth((off - 40) / 160);
    return (fbm(x * 0.01, z * 0.01, 3, 3) - 0.5) * (o.amp ?? 6) + k * (o.rise ?? 60) * (0.4 + fbm(x * 0.004, z * 0.004, 9, 4));
  };
  L.terrain = { cx: 0, cz: -1300, inner: 120, innerZ: 1500, n: 110, scale: 4, size: 3000, ...tex };
}

const planet = (L, x, y, z, r, o = {}) => L.extra('planet', { x, y, z, r, ...o });
const star = (L, x, y, z, r, color = 0xffc080, o = {}) => L.extra('star', { x, y, z, r, color, ...o });
const EARTH = { tex: 'earth', clouds: true, atmo: 0x4080ff };
const ORPHEUS = { tex: 'world', c1: 0x0a2a6a, c2: 0x1a5a9a, c3: 0x80c0e0, sea: 0.75, atmo: 0x60a0ff };
const SWIFT = { tex: 'world', c1: 0x5a1a0c, c2: 0xa04a20, c3: 0xd08a50, sea: 0.1, atmo: 0xff7040 };
const POINCARE = { tex: 'world', c1: 0xff5a10, c2: 0x301010, c3: 0x6a3020, sea: 0.5, lava: 1, atmo: 0xff6020 };

function crowd(L, models, n, [x0, x1, z0, z1], o = {}) {
  for (let i = 0, k = 0; i < n * 8 && k < n; i++) {
    const x = L.r.range(x0, x1), z = L.r.range(z0, z1);
    if (o.skip?.(x, z) || L.blocked(x, z, 0.5) || L.near(x, z, 3) || Math.hypot(x - L.stage.x, z - L.stage.z) < 5) continue;
    L.person(L.r.pick(models), x, z, o.face ? face(x, z, ...o.face) : L.r() * TAU, { talk: L.r() < 0.5, ...o.o }); k++;
  }
}
const CITS = ['cit2', 'cit3', 'cit4', 'cit5'], FOLK = ['folk', 'folk2'];

// ------------------------------------------------------------------ Konishi
function forum(L) {
  L.env = look('forum'); L.disc(25); L.surface = 'stone'; L.amb = 'forum';
  L.cyl('flag', 0, -1, 0, 34, 1, { tint: 0xd8c0a8, n: 64, tile: 4 });
  L.cyl('marble', 0, 0, 0, 9, 0.03, { tint: 0x8a6a58, n: 48 }); L.pad(0, 0, 0.03, 9);
  L.cyl('marble', 0, 0, 0, 18, 0.015, { tint: 0xb09880, n: 64 });
  L.extra('plain', { y: -0.5, color: 0x6a3a20 });
  L.put('fountain', 0, 0, { y: 0.03 }); L.extra('pigs', { x: 0, y: 4.4, z: 0, n: 22 });
  around(28, 27, (x, z, a, i) => { if (i % 7 === 0) { L.put('kleinarch', x, z, { ry: a + PI, s: 1.1 }); return; } L.put('cloister', x, z, { ry: a + PI, many: true, keep: true, solid: false }); });
  around(9, 160, (x, z, a, i) => L.put('spire', x * (1 + (i % 3) * 0.4), z * (1 + (i % 3) * 0.4), { y: -5, s: 1 + (i % 4) * 0.4, many: true, keep: true, shadow: false }), 0.3);
  around(8, 17, (x, z, a, i) => { if (i % 2) L.put('flowers', x, z, { ry: a }); else { L.put('statue', x, z, { ry: a + PI }); } }, 0.4);
  around(8, 12, (x, z, a) => L.put('bench', x, z, { ry: a + PI }), 0.8);
  L.meet(-4, 13, face(-4, 13, 0, 0));
  L.mark('group', 6, 9, [8, 9]); L.mark('group2', 8.4, 8, [7, 9.2]); L.mark('group3', 7.6, 10.8, [7, 9.2]);
  L.mark('cit', -11, 4, [-6, 10]);
  L.mark('mirror', 13, -4, [0, 0]);
  L.hops = [[14, 6], [6, -13], [-12, -10], [-16, 5], [2, 17]];
  L.focus = { x: 0, y: 4, z: 0 };
  crowd(L, CITS, 10, sq(22), { skip: (x, z) => Math.hypot(x, z) > 23 });
  L.clutter('town', 10, { at: r => { const a = r() * TAU, d = r.range(22, 25); return [Math.cos(a) * d, Math.sin(a) * d]; } });
  L.stains(['crack', 'stain', 'leaves'], 16, { y: 0.02, skip: outside(10) });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.8; L.light(Math.sin(a) * 26, 6, Math.cos(a) * 26, 0xffb060, 20, 16); }
}

function savanna(L, keeps) {
  L.env = look('golden', { az: -2.3 }); L.area(-30, 30, -30, 30); L.amb = 'savanna';
  L.land({ amp: 12, rim: 120, rimAt: 400, bumps: 0.4, tex: { a: 'dry', b: 'soil', tintA: 0xe0c890 }, grass: { color: 0x8a7030, tip: 0xd8b060, tall: 0.7, density: 0.8 } });
  L.meet(0, 8);
  if (keeps) {
    L.put('fountain', -10, -8, { dy: -0.1 }); L.extra('pigs', { x: -10, y: 4.3, z: -8, n: 14 }); L.mark('fountain', -6.5, -4, [-10, -8]);
    L.put('asteroid', 16, -10, { y: -5, s: 0.8, ry: 1, solid: 8 }); L.mark('rock', 9.5, -4.5, [16, -10]);
    L.extra('net', { x: 0, y: 2.6, z: -20, r: 1.6, color: 0x80ffc0 }); L.mark('net', 0, -17, [0, -20]); L.solid(0, -20, 1.2);
    L.light(0, 3, -20, 0x80ffc0, 8, 10);
  } else L.extra('torus', { x: 1.5, y: 2.2, z: 3, r: 0.9, color: 0x60e090 });
  L.scatter('acacia', 40, sq(160), { skip: outside(keeps ? 30 : 14), s0: 0.9, s1: 1.5 });
  L.put('acacia', -9, -2 - (keeps ? 22 : 0), 0.5);
  L.scatter('drytuft', 260, sq(50), { shadow: false });
  L.scatter(['boulder', 'redrock'], 14, sq(80), { skip: outside(26) });
  L.clutter('wild', 24);
}

// ------------------------------------------------------------------ Earth
function jungle(L, o = {}) {
  const len = o.len || 0;
  L.env = o.env || look('dawn', { dens: 0.007, fall: 0.03, vol: 1.2, weather: 'motes', fogK: 0.8 }); L.amb = 'jungle'; L.surface = 'grass';
  L.area(-14, 14, -len - 10, 12);
  const trail = z => Math.sin(z * 0.06) * 4 * smooth(-z / 15);
  const off = (x, z) => Math.abs(x - trail(z));
  L.land({ amp: 14, rim: 150, rimAt: 200, bumps: 0.6, tex: { a: 'forest', b: 'soil', rock: 'moss', mask: (x, z) => (len ? 1 - smooth((off(x, z) - 1.2) / 2) : -1) }, grass: { color: 0x2a4a18, tip: 0x6a8a30, tall: 0.5, density: 0.5, mask: (x, z) => (len ? smooth((off(x, z) - 1.5) / 2) : 1) } });
  L.meet(0, 4);
  if (len) L.path = { z0: -len - 8, z1: 10, x: trail, w: z => 7 + 5 * smooth((z + 5) / 10) };
  const box = [-70, 70, -len - 70, 70], clear = (x, z) => (len ? off(x, z) < 6 && z < 14 && z > -len - 14 : Math.hypot(x, z) < 8);
  L.scatter('jungle', len ? 46 : 34, box, { skip: (x, z) => clear(x, z) || (len ? off(x, z) < 11 : Math.hypot(x, z) < 13), s0: 0.8, s1: 1.3 });
  L.scatter(['palm', 'treefern', 'treefern'], 70, [-40, 40, -len - 40, 40], { skip: clear });
  L.scatter(['fern', 'fern', 'shrub', 'bush'], 420, [-30, 30, -len - 30, 30], { skip: (x, z) => (len ? off(x, z) < 2.2 : Math.hypot(x, z - 3) < 4.5), shadow: false, s0: 0.7, s1: 1.6 });
  L.scatter(['mossrock', 'mossrock2', 'log'], 16, [-25, 25, -len - 25, 25], { skip: clear });
  L.clutter('wood', len ? 40 : 22, { ds: 1.2 });
  for (let i = 0; i < (len ? 6 : 3); i++) { const z = -i * 16 - 4, x = trail(z) + (i % 2 ? 5 : -5); L.shaft(x - 8, 22, z - 6, x, 0, z, 1.6, 0xffd0a0, 0.07); }
  return trail;
}

function atlanta(L, o = {}) {
  L.env = o.env || look('day', { az: 0.9, ground: [0.2, 0.25, 0.12] }); L.amb = o.night ? 'night' : 'town';
  L.area(-45, 45, -50, 40);
  const road = (x, z) => Math.min(Math.abs(x - Math.sin(z * 0.05) * 6), Math.abs(z + 10 - Math.sin(x * 0.07) * 5));
  const mask = (x, z) => (Math.hypot(x, z) > 90 ? 0 : 1 - smooth((road(x, z) - 1.5) / 1.5));
  L.land({ amp: 16, rim: 160, rimAt: 300, bumps: 0.3, tex: o.burnt ? { a: 'ash', b: 'debris', mask, tintA: 0xb0a0a0 } : { a: 'grass', b: 'flag', mask, tintA: 0xb0d090 },
    grass: o.burnt ? null : { color: 0x3a6a20, tip: 0x90b050, tall: 0.45, density: 0.8, mask: (x, z) => 1 - mask(x, z) } });
  L.meet(4, 30);
  const H = o.burnt ? ['ruin', 'house1', 'ruin', 'house3'] : ['house1', 'house2', 'house3', 'house4'];
  const tint = o.burnt ? [0.35, 0.3, 0.3] : undefined;
  L.put('orlhouse', 0, -46, { cam: true, tint: o.burnt ? [0.6, 0.55, 0.6] : undefined });
  const lots = [[-22, 14], [24, 12], [-24, -28], [26, -28], [-40, -2], [42, -24]];
  lots.forEach(([x, z], i) => { if (o.skipLot?.includes(i)) return; L.put(H[i % 4], x, z, { ry: face(x, z, 0, -8), cam: true, tint: H[i % 4] === 'ruin' ? undefined : tint }); if (o.burnt) { L.fire(x * 0.8, 0.2, z * 0.9, 2.5, 12); L.emit('smoke', x, 4, z, 2); } });
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + L.r() * 0.2, d = L.r.range(75, 150), x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 60 && Math.abs(x) < 60) continue; L.put(H[i % 4], x, z, { ry: face(x, z), many: true, keep: true, tint, solid: false }); }
  L.put('rotunda', 30, -120, { tint });
  L.scatter(o.burnt ? 'charred' : ['tree', 'tree', 'oak'], 60, sq(140), { skip: (x, z) => outside(52)(x, z) });
  L.scatter(o.burnt ? 'charred' : 'jungle', 30, [-150, 150, 60, 160]);
  if (!o.burnt) {
    L.scatter(['tree'], 10, sq(45), { skip: (x, z) => road(x, z) < 6 || o.skip?.(x, z) });
    L.scatter(['flowers', 'bush'], 26, sq(45), { skip: (x, z) => road(x, z) < 4 || o.skip?.(x, z), s0: 0.7, s1: 1 });
    for (let z = -30; z <= 30; z += 15) { const x = Math.sin(z * 0.05) * 6 + 3.2; L.put('lamp', x, z, PI); if (o.night) { L.light(x - 1, 3.2, z, 0xffb060, 14, 14); L.shaft(x - 1, 3.2, z, x - 1, 0, z, 1.2, 0xffb060, 0.05); } }
    L.put('solar', -60, 40, 0.4); L.put('solar', -62, 46, 0.4);
  }
}

function house(L, night) {
  L.env = night ? look('night', { shadowR: 10, exp: 1.7, hemi: 0.9, vol: 0 }) : look('day', { az: 2.6, minEl: 0.6, power: 3.5, shadowR: 10, exp: 1.0, hemi: 0.8, hemiC: 0xc0d0e8, bounce: 0x604030, vol: 1.2, volFall: 0, amb: 1 });
  L.inside(3.5, { cam: 3 }); L.disc(4.6); L.amb = 'room';
  L.put('interior', 0, 0, { room: true });
  L.extra('plain', { y: -0.25, color: night ? 0x101808 : 0x3a5a20 });
  L.scatter('tree', 14, sq(30), { skip: outside(14), y: [-0.3, -0.3] });
  L.meet(0.8, 1.8, PI + 0.3, 0.85);
  L.solid(3.2, 2.2, 0.6);
  L.light(0, 3, 0, night ? 0xffb070 : 0xffe0c0, night ? 5 : 5, 10);
  if (!night) for (let i = 0; i < 3; i++) L.shaft(-3 + i * 2.5, 3.6, -1.5, -1.5 + i * 2.5, 0, 0.5, 0.5, 0xffe0b0, 0.06);
  L.put('books', -2.5, 2.6, { s: 1.4 }); L.put('jars', 4.6, 0.5, 1); L.put('basket', -1.5, -4.2, 0);
  L.stains(['scuff', 'stain'], 5, { y: 0.03, a: 0.4 });
}

// ------------------------------------------------------------------ Carter-Zimmerman
function pinatubo(L, o = {}) {
  L.env = space({ az: -0.6, el: 0.4, sun: 0xc8d8ff, seed: 0.3, shadowR: 20, ...o.env });
  L.disc(10.5); L.surface = 'metal'; L.amb = 'station';
  L.put('pinatubo', 0, 0, { room: true });
  if (o.world !== null) planet(L, -500, -420, -900, 520, o.world || ORPHEUS);
  L.meet(0, 4); L.focus = { x: -200, y: -60, z: -400 };
  L.light(0, 6, 0, 0x80a0ff, 10, 20);
  L.clutter('tech', 5, { at: r => { const a = r.range(0.6, 2.6) * (r() < 0.5 ? 1 : -1) + PI, d = r.range(9.5, 10.5); return [Math.sin(a) * d, Math.cos(a) * d]; } });
  L.stains(['scuff', 'stencil', 'grate'], 6, { a: 0.6 });
  L.decal('ring', 0, 0, 9, { a: 0.5 });
}
function island(L, o = {}) {
  L.env = space({ az: 2.2, el: 0.5, power: 1.6, sun: 0xa0b0ff, amb: 1.2, hemi: 0.8, hemiC: 0x6070b0, stars: 1.8, band: 2, exp: 1.3, fill: 0.28, shadowR: 26, seed: 0.7, ...o.env });
  L.disc(18.5); L.amb = 'night';
  L.put('isle', 0, 0, { room: true });
  L.put('cabin', -4, 8, { ry: PI, cam: true }); L.pad(-4, 3.8, 0.4, [3.7, 1.2]);
  L.light(-4, 2.6, 3.5, 0xffa050, 16, 14, true); L.env.lampGlow = 0.25; L.emit('chimney', -6.2, 6.3, 9.5, 0.8);
  L.meet(-2, 0.5);
  L.grass = { cx: 0, cz: 0, span: 44, color: 0x2a4a20, tip: 0x608040, tall: 0.35, density: 0.6, mask: (x, z) => (Math.hypot(x, z) < 18 && !(Math.abs(x + 4) < 4.5 && z > 2 && z < 12) ? 1 : 0) };
  L.put('oak', 10, 8, 1); L.put('tree', -14, -2, 2); L.put('tree', 12, -8, 3);
  L.scatter(['bush', 'fern', 'mossrock2'], 14, sq(17), { skip: (x, z) => Math.hypot(x, z) > 17 || Math.hypot(x, z) < 8 || (Math.abs(x + 4) < 6 && z > 0) });
  L.clutter('wood', 14, { at: r => { const a = r() * TAU, d = r.range(4, 17); return [Math.cos(a) * d, Math.sin(a) * d]; }, skip: (x, z) => Math.abs(x + 4) < 5 && z > 2 });
  L.put('sacks', 0.8, 5, 1.2); L.put('jars', -8.8, 5.5, 0.4);
}
function heart(L, o = {}) {
  L.env = inside({ ibl: 'hearth', fog: 0x1a0408, dens: 0.012, sun: 0xff8070, power: 1.2, hemiC: 0xc06070, bounce: 0x400810, hemi: 1.0, shadowR: 20, exp: 1.4, rim: 0.6, ...o });
  L.inside(16, { cam: 5, speed: 1, surface: 'soft' }); L.disc(12); L.amb = 'heart';
  L.put('heart', 0, 0, { room: true, anim: 'beat' });
  for (let i = 0; i < 5; i++) { const [x, z] = pol(9, i * 1.26 + 0.3); L.solid(x, z, 1.5); L.light(x, 2, z, i % 2 ? 0xff4060 : 0xc040ff, 14, 16); }
  L.meet(0, 3); L.focus = { x: 0, y: 4, z: -12 }; L.env.lampGlow = 0.4;
  L.extra('dust', { n: 300, r: 22, color: 0xff6080 });
  L.shaft(0, 18, 0, 0, 0, 0, 3, 0xff6070, 0.06);
}
function courtyard(L, vega) {
  L.env = vega ? look('day', { sun: 0xd0e0ff, tint: [0.85, 0.95, 1.15], bodies: [[-1.8, 0.35, 0.16, [0.2, 0.45, 1], 1]], shadowR: 24 }) : look('golden', { shadowR: 24, az: -2.2 });
  L.disc(10.8); L.surface = 'stone'; L.amb = 'garden';
  L.put('courtyard', 0, 0, { y: 0, room: true, tint: [3, 3, 3.2] });
  L.solid(0, 0, 4.9);
  L.land({ amp: 20, rim: 200, rimAt: 300, bumps: 0, fn: (x, z, h) => h - 0.6, tex: { a: 'grass', b: 'soil' }, grass: { color: 0x4a6a20, tip: 0xa0a050, tall: 0.4, density: 0.6, mask: (x, z) => smooth((Math.hypot(x, z) - 16) / 3) } });
  L.meet(1.5, 8.6, PI + 0.6);
  L.mark('near', 0.6, 2.3, [0, 10], { y: -0.06 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) L.put('vines', s * 6 + (i % 2) * 0.5, -20 - i * 4, { many: true, keep: true, solid: false, y: -0.6 });
  L.scatter(['tree', 'oak'], 40, sq(120), { skip: outside(45) });
  L.put('lizard', 7.2, 3.6, { s: 2.2, ry: 2, y: 0.01 });
  L.mark('lizard', 6.6, 4.2, [7.2, 3.6]); L.mark('vines', 0, -10, [0, -30]);
  L.put('jars', -8, 4, 0.3); L.put('basket', -7.4, 5.2, 0); L.put('jars', 8.5, -3, 2);
  L.stains(['leaves', 'crack'], 8, { y: 0.01, a: 0.5, skip: outside(6.5) });
  L.focus = { x: 0, y: 6, z: -60 };
}
function mines(L, id, warm) {
  const env = inside({ ibl: 'neon', fog: warm ? 0x0c0a18 : 0x040814, dens: 0.006, sun: 0x80a0ff, power: 1.4, hemi: 1.2, hemiC: 0x5070c0, bounce: 0x201040, exp: 1.4, noShadow: true, bloom: 0.1, rim: 0.8, glowK: 0.5 });
  airway(L, id, env, { amb: 'cave', rock: 'gems2', rockS: 0.9, rockTint: 0xff4060, dust: 0x60a0ff,
    field: { m: ['gems', 'gems2', 'gems2'], n: 420, r0: 27, r1: 31, s0: 1.5, s1: 3.5, free: true, tint: [[0.4, 0.7, 1.5], [0.6, 1.4, 1.0], [1.2, 0.6, 1.5], [1.5, 1.1, 0.5]] } });
  L.inFlight = true; L.extra('tunnel', { path: 'tunnel', r: 32, len: COURSE_LEN + 500, tint: 0x8090c0 }); L.inFlight = false;
  L.needs.push('gems2');
}

// ------------------------------------------------------------------ the places
const P = {
  title(L) {
    L.env = space({ az: -2.4, el: 0.25, sun: 0xffd0a0, neb1: [0.2, 0.15, 0.6], neb2: [0.6, 0.2, 0.3], band: 2, seed: 0.3, shadowR: 20 });
    L.disc(10); L.amb = 'cosmos';
    // the edge of a drifting island, looking out toward the gate
    L.put('isle', 1, 8, { room: true, tint: [0.6, 0.6, 0.7] });
    L.grass = { cx: 1, cz: 4, span: 30, color: 0x2a3a40, tip: 0x60708a, tall: 0.3, density: 0.6, mask: (x, z) => (Math.hypot(x - 1, z - 8) < 17 ? 1 : 0) };
    L.put('mossrock', 8, -3, { s: 1.2, tint: [0.6, 0.6, 0.7] }); L.put('mossrock2', -4, -7, { s: 0.8, tint: [0.6, 0.6, 0.7] });
    L.mark('a', 1.5, -6, [4, -40]); L.mark('b', 3.6, -5.2, [6, -40]);
    L.put('gate', 22, -120, { y: -6, s: 5, ry: -0.25 }); L.extra('portal', { x: 22, y: 19, z: -120, r: 20, ry: -0.25, color: 0x8090ff });
    L.put('artifact', 150, -260, { y: 40, s: 1.4, anim: 'spin', tint: [0.5, 0.6, 0.9] });
    L.scatter(['artifact2', 'marker'], 22, [-160, 180, -300, -150], { y: [-30, 80], s0: 1.5, s1: 3.5, tint: [0.4, 0.5, 0.8], skip: (x, z) => Math.abs(x - 30) < 50 });
    L.extra('trail', { pts: [[5, 0.5, -13], [11, 5, -60], [22, 19, -120]], color: 0xffd890 });
    L.extra('galaxy', { x: 500, y: 500, z: -1800, r: 700, tilt: 1.0, a: 0.5 });
    L.light(3, 3, 2, 0xa0b0ff, 8, 14);
  },
  starbow(L) {
    airway(L, 'pursuit', space({ sky: 'starbow', fwd: [0, 0, -1], gain: 1.6, stars: 2, power: 2, az: -1.4, el: 0.3, ibl: 'neon', iblGain: 0.6, rim: 0.9 }),
      { field: { m: ['artifact2', 'marker'], n: 90, r0: 50, r1: 160, s0: 1, s1: 3, tint: [0.5, 0.6, 0.9] }, dust: 0x90b0ff, companion: true });
  },
  seedmap(L) {
    lowland(L, { a: 'cracked', b: 'grass', rock: 'cragface', tintA: [1.5, 1.0, 0.5], tintB: [0.5, 1.3, 1.4], tintR: 0xa0a0a8, mask: (x, z) => smooth((Math.abs(x - course('low', -z).x) - 10) / 30 + (fbm(x * 0.02, z * 0.02, 5, 3) - 0.5) * 3) }, { amp: 14, rise: 90 });
    airway(L, 'seed', out({ sky: 'grad', hor: [0.5, 0.4, 0.5], zen: [0.08, 0.08, 0.2], ground: [0.2, 0.15, 0.1], cloud: 0.6, neb1: [0.8, 0.7, 0.8], neb2: [0.4, 0.4, 0.6], az: -2, el: 0.4, power: 2.6, fog: 0x6a5a78, dens: 0.0015, fall: 0.005, noShadow: true, hemi: 0.8 }),
      { amb: 'mind', rock: 'crust', rockS: 0.8, rockTint: [0.5, 0.5, 0.55], dust: 0xffd090, field: { m: 'mesa', n: 60, r0: 70, r1: 260, s0: 1, s1: 2.5, flat: true, tint: [0.6, 0.6, 0.7] } });
    L.inFlight = true; L.extra('grid', { y: 6, color: 0xffc060, len: 3200, cell: 20, a: 0.35 }); L.inFlight = false;
  },
  womb(L) {
    airway(L, 'womb', dream({ hor: [0.08, 0.02, 0.05], zen: [0.02, 0.01, 0.05], neb1: [0.4, 0.1, 0.25], neb2: [0.3, 0.15, 0.05], fog: 0x200818, dens: 0.002, fall: 0 }), { amb: 'mind', dust: 0xff90c0, bar: 0xffc060 });
    L.inFlight = true; L.extra('waves', { y: -10, color: 0xff70b0, c2: 0xffb060 }); L.inFlight = false;
  },
  library(L) {
    abstract(L, [0.3, 0.5, 1.2], [1.0, 0.6, 0.3], { r: 26, dust: 0xffd8a0 }); L.amb = 'library';
    L.meet(0, 10);
    const pics = { lion: [-8, -4, 0], circle: [9, -6, 1], person: [0, -16, 2], mars: [-18, 8, 3], uranus: [18, 8, 4], moon: [-14, -16, 5], chase: [14, -17, 6] };
    for (const [k, [x, z, i]] of Object.entries(pics)) {
      const a = face(x, z, 0, 8), fx = x - Math.sin(a) * 3, fz = z - Math.cos(a) * 3;
      L.put('frame', fx, fz, { y: 2, ry: a, s: 1.3 }); L.extra('picture', { x: fx, y: 2, z: fz, ry: a, i, w: 5.4, h: 3.85 }); L.mark(k, x, z, a + PI);
    }
    for (let i = 0; i < 46; i++) { const a = L.r() * TAU, d = L.r.range(34, 90), x = Math.sin(a) * d, z = Math.cos(a) * d, y = L.r.range(-25, 40); L.put('frame', x, z, { y, ry: a + PI, s: 1.5, many: true, keep: true, shadow: false }); L.extra('picture', { x, y, z, ry: a + PI, i: 7 + (i % 5), w: 6.2, h: 4.4, dim: 0.5 }); }
    L.extra('grid', { y: -6, color: 0x6080ff, r: 120, cell: 6, a: 0.3 });
    vista(L, [0, 3, 20], [0, 2, -10]);
    L.focus = { x: 0, y: 3, z: -16 };
  },
  forum,
  asteroid(L) {
    cosmos(L, { stars: 3, band: 2.5, neb1: [0.3, 0.2, 0.8], neb2: [0.8, 0.2, 0.4], gain: 1.5 });
    L.put('asteroid', 40, -160, { y: 10, s: 7, anim: 'spin' }); L.focus = { x: 40, y: 10, z: -160 };
    planet(L, -900, -300, -1500, 300, EARTH);
    flight(L, 'asteroid', { field: { m: ['debris', 'debris', 'asteroid2'], n: 160, r0: 45, r1: 250, s0: 0.5, s1: 1.8 }, more: () => { const c = course('drift', 3000); L.put('asteroid', c.x + 200, c.z - 400, { y: c.y, s: 30 }); planet(L, -1500, -500, -4500, 900, EARTH); } });
  },
  oak(L) {
    L.env = look('golden', { az: -2.2, minEl: 0.5, dens: 0.005, fall: 0.04, vol: 1.3, weather: 'motes', shadowR: 24, hemi: 1.1, exp: 1.35 }); L.amb = 'forest'; L.area(-12, 12, -12, 12);
    L.land({ amp: 10, bumps: 0.3, tex: { a: 'grass', b: 'forest', mask: (x, z) => smooth((Math.hypot(x, z) - 5) / 8) }, grass: { color: 0x3a5a18, tip: 0x90a040, tall: 0.4, density: 0.7, mask: (x, z) => 1 - smooth((Math.hypot(x, z) - 6) / 8) } });
    L.meet(0, 1.5, PI, 0.8);
    L.put('oak', -8, -11, 0.4); L.put('oak2', 12, -8, 2);
    L.scatter(['oak', 'oak2'], 50, sq(90), { skip: outside(14) });
    L.scatter(['fern', 'bush', 'mossrock'], 60, sq(40), { skip: outside(6) });
    L.clutter('wood', 20);
    L.shaft(-10, 16, -10, -1, 0, -2, 1.5, 0xffc080, 0.08); L.shaft(-4, 16, -16, 4, 0, -8, 1.2, 0xffc080, 0.07);
  },
  torus(L) {
    abstract(L, [0.2, 1.0, 0.6], [0.2, 0.5, 1.0], { dust: 0x80ffc0, noShadow: false });
    L.float = false; L.disc(10); L.surface = 'stone'; L.speed = 1;
    L.extra('torusfloor', { r: 60, color: 0x60e090 });
    L.meet(0, 3); L.board = { x: 0, y: 3.2, z: -6, s: 3 };
    L.person('yat', 0, -30, PI, { keep: true, y: 0 }); L.person('rad', -1.2, -32, PI, { keep: true });
    L.focus = { x: 0, y: 3, z: -30 };
  },
  mines: L => mines(L, 'mines'),
  mines2: L => mines(L, 'mines2', true),
  savanna: L => savanna(L, false),
  savanna2: L => savanna(L, true),
  art(L) {
    airway(L, 'art', out({ sky: 'grad', hor: [0.9, 0.4, 0.5], zen: [0.15, 0.05, 0.3], ground: [0.1, 0.05, 0.1], cloud: 0.6, neb1: [1, 0.6, 0.6], neb2: [0.5, 0.2, 0.5], az: -1.8, el: 0.2, power: 2.4, sun: 0xffb0a0, fog: 0x804060, dens: 0.002, fall: 0.004, fogY: -60, noShadow: true, hemi: 0.8 }),
      { amb: 'mind', dust: 0xffb0d0, pair: true, field: { m: ['tower', 'spire'], n: 160, r0: 50, r1: 260, s0: 1, s1: 2.2, flat: true, y: -70 } });
    L.inFlight = true; L.extra('plain', { y: -70, color: 0x2a1428, glow: 0xff6080 }); L.extra('dust', { n: 800, r: 60, len: 3000, path: 'drift', color: 0xffd0a0 }); L.inFlight = false;
  },
  jungle(L) { const t = jungle(L, { len: 60 }); L.mark('border', t(-58), -58, PI); L.extra('border', { x: t(-58), z: -63, w: 60 }); L.put('drone', t(-58) + 1.5, -61, { y: 2.2, s: 3, anim: 'bob' }); },
  jungle2(L) {
    const t = jungle(L, { len: 70, env: look('day', { az: -2.2, dens: 0.006, fall: 0.03, vol: 1.3, weather: 'motes' }) });
    L.put('can', 0.3, 2.6, { s: 2.5, ry: 1 }); L.mark('path', t(-68), -68, PI); L.lead = [[t(-20), -20], [t(-45), -45]];
  },
  jungle3(L) { jungle(L, { env: look('dawn', { gain: 0.7, dens: 0.008, fall: 0.03, vol: 1.3, weather: 'motes' }) }); L.extra('border', { x: 0, z: -12, w: 60 }); },
  jungle4(L, sc) {
    const env = look('overcast', { dens: 0.007, fall: 0.03, vol: 0.8, fogK: 0.9, tint: [0.9, 0.95, 1.05] });
    if (sc?.id === 'guards') { jungle(L, { env }); return; }
    const t = jungle(L, { len: 50, env }); L.mark('ape', t(-48) + 1, -48, 0);
    L.scatter('fern', 20, [t(-48) - 6, t(-48) + 6, -54, -49], { s0: 1.2, s1: 1.8, shadow: false });
  },
  atlanta(L) {
    atlanta(L, { skipLot: [1], skip: (x, z) => Math.hypot(x - 26, z - 14) < 12 });
    L.mark('house', 0, -40, PI);
    L.mark('kite', 26, 14, PI); L.extra('kites', { x: 26, z: 4, n: 7 });
    L.put('telescope', -14, -6, 0.6); L.mark('scope', -13, -4.5, [-14, -6]); L.put('sundial', 10, -16, 0);
    L.put('bench', -8, 6, 1.4);
    crowd(L, FOLK, 10, sq(40));
    L.clutter('town', 22);
    L.focus = { x: 0, y: 8, z: -60 };
  },
  house: L => house(L, false),
  house2: L => house(L, true),
  foundry(L) {
    L.env = look('day', { az: 1.2 }); L.amb = 'works'; L.area(-24, 24, -16, 18); L.surface = 'stone';
    L.land({ amp: 14, rim: 150, rimAt: 300, bumps: 0.1, tex: { a: 'grass', b: 'concrete', mask: (x, z) => 1 - smooth((Math.max(Math.abs(x) - 22, Math.abs(z) - 16)) / 3) }, grass: { density: 0.6, mask: (x, z) => smooth((Math.max(Math.abs(x) - 22, Math.abs(z) - 16)) / 3) } });
    L.meet(0, 14);
    L.put('foundry', 0, -28, { cam: true });
    for (let i = 0; i < 6; i++) { L.put('offal', -15 + i * 6, -12, { ry: i }); if (i % 2) L.light(-15 + i * 6, 2, -10.5, 0x60ffc0, 6, 8); }
    L.put('offal', -18, 0, 1); L.put('offal', 18, 2, 2);
    L.emit('steam', -4, 10, -31, 2); L.emit('steam', 4, 10, -31, 2);
    L.mark('q1', -12, -6, [0, 10]); L.mark('q2', 3, -8, [0, 10]); L.mark('q3', 14, -3, [0, 10]);
    crowd(L, FOLK, 5, [-20, 20, -10, 10]);
    L.scatter(['tree', 'house1', 'house2'], 20, sq(110), { skip: outside(50) });
    L.clutter('tech', 8); L.clutter('town', 8, { pad: 0 });
    L.stains(['stain', 'crack', 'grate'], 14);
    L.focus = { x: 0, y: 5, z: -20 };
  },
  atlanta2(L) {
    atlanta(L, { night: true, env: look('night', { stars: 2.5, weather: 'motes' }) });
    L.meet(2, -30, PI + 0.2); L.put('feast', 8, -33, { ry: 0.3 }); L.put('table', -5, -33, 0);
    L.fire(-3, 0, -36, 0.8, 10); L.light(3, 4, -30, 0xffc080, 5, 14);
    crowd(L, FOLK, 6, [-12, 14, -38, -24]);
    L.clutter('town', 12);
  },
  atlanta3(L) {
    atlanta(L, { env: look('overcast', { tint: [1.05, 0.95, 0.9], power: 1.6, sun: 0xffe0c0 }), skipLot: [0, 3], skip: (x, z) => Math.hypot(x - 24, z + 26) < 10 || Math.hypot(x + 20, z - 12) < 8 });
    L.meet(3, 28);
    L.mark('c1', -18, 12, [0, 20]); crowd(L, FOLK, 4, [-23, -15, 7, 11], { face: [-18, 12] });
    L.put('shade', 14, -8, 0.2); L.put('shade', 20, -6, -0.1); L.put('shade', -12, -14, 0.1);
    L.mark('c2', 13, -4.5, [0, 10]); crowd(L, FOLK, 3, [10, 22, -11, -9], { face: [14, -4] });
    L.put('swing', 24, -26, 0); L.put('swingseat', 23.4, -26, { y: 2.8, anim: 'swing' }); L.put('swingseat', 24.6, -26, { y: 2.8, anim: 'swing' });
    L.mark('swing', 24, -24, 0); L.put('oak', 32, -34, 0); L.put('bench', 19, -28, 0.8);
    crowd(L, FOLK, 6, sq(35));
    L.clutter('town', 26); L.scatter('sacks', 12, [8, 24, -14, -10]);
  },
  storm(L) {
    atlanta(L, { env: look('storm', { vol: 1.5 }), burnt: true });
    L.meet(4, 34); L.speed = 1.1;
    L.put('rubble', -8, 10, { ry: 0.5 }); L.mark('rubble', -6, 12, [0, 30], { pose: 'ground' });
    L.mark('defiant', 12, -14, [0, 20]);
    L.mark('home', 0, -39.5, PI);
    L.scatter('rubble', 10, sq(40), { skip: (x, z) => Math.abs(x) < 5 });
    L.clutter('ruin', 40, { ds: 1.6 });
    L.emit('embers', 0, 1, 0, 6); L.emit('embers', 5, 1, -25, 6);
    L.fire(-9, 3, -46, 2, 14); L.light(0, 4, -38, 0xff7030, 16, 16, true);
    L.focus = { x: 0, y: 10, z: -60 };
  },
  moon(L) {
    L.env = look('moon', { az: 0.6 }); L.amb = 'void'; L.surface = 'dust'; L.area(-40, 40, -45, 30); L.speed = 1.2;
    L.land({ amp: 8, freq: 0.02, bumps: 0.5, rim: 160, rimAt: 250, tex: { a: 'regolith', b: 'dust', rock: 'cragface', tintR: 0x909090 },
      fn: (x, z, h) => { let c = 0; for (const [cx, cz, r] of [[-60, 40, 25], [70, -20, 30], [20, 80, 20], [-80, -90, 40]]) { const d = Math.hypot(x - cx, z - cz) / r; c += d < 1 ? -(1 - d * d) * r * 0.25 : 0; c += Math.exp(-((d - 1) ** 2) * 12) * r * 0.08; } return h + c; } });
    L.meet(0, 20);
    L.put('shack', 6, -40, { solid: false, y: 0 }); L.solid(6, -42.6, [4.2, 0.6]); L.solid(2.2, -40, [0.6, 3]); L.solid(9.6, -40, [0.7, 3]); L.pad(6, -40, 0.2, [4, 3]);
    L.light(6, 3.2, -40, 0xcfe0ff, 14, 12); L.mark('shack', 6, -39, PI);
    L.put('laser', -44, -30, { ry: PI, solid: 3, y: 0 }); L.mark('laser', -36, -26, [-44, -30]);
    L.extra('beam', { a: [-44, 1, -35], b: [-44, 1, -180], color: 0xff4030, w: 0.15 }); L.extra('beam', { a: [-49, 1, -30], b: [-194, 1, -30], color: 0xff4030, w: 0.15 });
    planet(L, 900, 420, -1400, 110, EARTH); L.mark('earth', 28, 0, [900, -1400]);
    L.scatter(['moonrock', 'moonrock2'], 50, sq(120), { skip: (x, z) => Math.hypot(x - 6, z + 40) < 10 || Math.hypot(x, z - 20) < 8, s0: 0.5, s1: 1.8 });
    L.clutter('stone', 30, { tint: [0.8, 0.8, 0.85] });
    for (let i = 0; i < 16; i++) L.decal('prints', lerp(1, 6, i / 16) + Math.sin(i) * 0.5, lerp(14, -35, i / 16), 2.6, { a: 0.7 });
    L.put('crate', 12, -38, 0.3); L.put('canister', 12.5, -36.5, 0); L.put('crate', 0, -37, 1);
    L.focus = { x: 300, y: 120, z: -500 };
  },
  binary(L) { cosmos(L, { neb1: [0.1, 0.2, 0.6], neb2: [0.3, 0.1, 0.5], sun: 0xa0c0ff }); L.extra('binary', { x: 0, y: 0, z: -60, r: 14, rate: 0.8 }); vista(L, [0, 22, 0], [0, 0, -60]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  binary2(L) { cosmos(L, { neb1: [0.3, 0.1, 0.4], neb2: [0.5, 0.1, 0.2], sun: 0xc0c0ff }); L.extra('binary', { x: 0, y: 0, z: -60, r: 10, rate: 3, merge: 14 }); vista(L, [0, 14, -10], [0, 0, -60]); },
  mindweb(L) {
    abstract(L, [0.8, 0.4, 1.4], [0.2, 0.6, 1.2], { dust: 0xc090ff });
    L.extra('web', { x: 0, y: 10, z: -70, r: 40, n: 160, color: 0xb080ff }); L.focus = { x: 0, y: 10, z: -70 };
    flight(L, 'mindweb', { bar: 0xff60a0, dust: 0xc090ff, more: along => along(14, (c, d, i) => L.extra('web', { x: c.x + (i % 2 ? 110 : -110), y: c.y + (i % 3 - 1) * 40, z: c.z, r: 60, n: 70, color: i % 2 ? 0xb080ff : 0x60a0ff, seed: i })) });
  },
  mindweb2(L) { abstract(L, [1.2, 0.6, 0.3], [0.8, 0.2, 0.2], { dust: 0xffb080 }); L.extra('web', { x: 0, y: 0, z: -80, r: 50, n: 120, color: 0xff9050 }); vista(L, [0, 5, 10], [0, 0, -80]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  chain(L) { abstract(L, [0.3, 1.2, 0.7], [0.6, 0.3, 1.0], { dust: 0x80ffb0 }); L.extra('web', { x: 0, y: 0, z: -80, r: 50, n: 100, color: 0x60e0a0 }); vista(L, [0, 5, 10], [0, 0, -80]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  hall0(L) {
    L.env = look('overcast', { az: PI, el: 0.5, minEl: 0.5, power: 2.2, shadowR: 10, exp: 1.3, hemi: 0.9, vol: 1, volFall: 0, age: 1.4 });
    L.inside(3.5, { surface: 'stone' }); L.area(-5.5, 5.5, -4, 4); L.amb = 'room';
    L.put('waitroom', 0, 0, { room: true }); L.box('plaster', 0, 3.75, 0, 12.4, 0.2, 9.4, { cast: true });
    L.extra('plain', { y: -0.3, color: 0x3a4a28 }); L.scatter('tree', 8, [-30, -14, -15, 15], { y: [-0.3, -0.3] });
    L.solid(0, -1.2, [2.5, 1.2]);
    L.meet(-1.5, 2.6, 1.9, 0.9);
    L.light(0, 3, -1.2, 0xfff0d8, 10, 12);
    for (const z of [-2.6, 0, 2.6]) L.shaft(-6, 2.2, z, -1.5, 0, z, 0.8, 0xe0e8ff, 0.05);
    for (const x of [-4, 1, 4]) L.decal('drips', x, -4.33, 2.5, { y: 2.2, wall: true, a: 0.7 });
    L.decal('crack', 5.83, -1.5, 2.5, { y: 1.8, wall: true, ry: -PI / 2 }); L.decal('stain', 2, 4.33, 3, { y: 1.5, wall: true, ry: PI });
    L.stains(['stain', 'scuff', 'crack'], 8, { y: 0 });
    L.put('crate', -5, 3.5, 0.2); L.put('sacks', 4.8, -3.6, 0.3); L.put('cables', 4, 0.5, 2);
  },
  hall(L) {
    L.env = inside({ ibl: 'hall', power: 1.6, el: 1.3, hemi: 1.1, hemiC: 0xc0b0a0, exp: 1.5, dens: 0.004, shadowR: 14, amb: 1.2, vol: 0 });
    L.inside(20, { cam: 6, surface: 'wood' }); L.disc(5.8); L.amb = 'crowd';
    L.put('hall', 0, 0, { room: true });
    L.meet(0, 2, PI, 1.1);
    L.shaft(0, 20, 0, 0, 0, 0, 4, 0xfff0e0, 0.04); L.light(0, 8, 0, 0xffe8d0, 40, 30);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; L.light(Math.sin(a) * 18, 12, Math.cos(a) * 18, 0xc0a080, 60, 30); }
    L.stains(['scuff', 'stain'], 6, { y: 0.005, a: 0.5 });
  },
  station(L) {
    L.env = space({ az: 0.4, el: 0.3, sun: 0xffe0c0, shadowR: 20, seed: 0.5 }); L.disc(13); L.surface = 'metal'; L.amb = 'station';
    L.put('station', 0, 0, { room: true });
    planet(L, -300, -700, -1100, 700, { ...EARTH, rust: 1, atmo: 0xc06030 });
    L.extra('constellation', { x: 900, y: 500, z: 600, s: 300 });
    for (let i = 0; i < 6; i++) { const [x, z] = pol(10.5, 2 + i * 0.5); L.solid(x, z, 0.9); }
    L.meet(0, 4); L.mark('earth', -3, -11.5, [-300, -1100]); L.mark('lacerta', 9.5, 6.5, [900, 600]);
    L.focus = { x: -100, y: -40, z: -400 };
    L.light(0, 10, 0, 0xcfe0ff, 20, 24); L.shaft(0, 11.5, 0, 0, 0, 0, 2.5, 0xc0d0ff, 0.04);
    L.stains(['scuff', 'stain', 'grate'], 10, { y: 0.03 });
    L.put('crate', 11, -3, 0.4); L.put('crate', 11.3, -1.9, 1.2); L.put('console', 5, -11, -0.4);
    L.board = { x: 0, y: 3, z: -5, s: 2.6 };
    flight(L, 'leave', { env: space({ stars: 2, band: 2.5, neb1: [0.1, 0.15, 0.4], neb2: [0.25, 0.1, 0.3], gain: 1.4 }), field: { m: 'marker', n: 120, r0: 40, r1: 150, s0: 1.5, s1: 3 }, more: () => { planet(L, 0, -1500, -1500, 1300, { ...EARTH, rust: 1, atmo: 0xc06030 }); star(L, 300, 1400, -4500, 40, 0xc0d0ff); L.extra('universes', { path: 'climb', n: 16 }); } });
  },
  blueprints(L) {
    abstract(L, [0.2, 0.6, 1.4], [0.1, 0.9, 1.0], { dust: 0x60c0ff, r: 26 });
    L.meet(0, 12);
    L.extra('grid', { y: -4, color: 0x3080ff, r: 150, cell: 4, a: 0.5 });
    L.extra('design', { kind: 'weave', x: -14, y: 3, z: -4, s: 3 }); L.mark('weave', -10, -1, [-14, -4]);
    L.extra('design', { kind: 'twist', x: 14, y: 3, z: -4, s: 3 }); L.mark('twist', 10, -1, [14, -4]);
    L.extra('design', { kind: 'pair', x: 0, y: 3, z: -20, s: 3 }); L.mark('pair', 0, -15, [0, -20]);
    L.extra('web', { x: 0, y: 30, z: -90, r: 60, n: 140, color: 0x40a0ff, tree: true });
    L.scatter(['knot', 'octa'], 30, sq(80), { skip: outside(34), y: [-10, 30], s0: 1, s1: 2.5, tint: [0.4, 0.8, 1.4] });
    L.focus = { x: 0, y: 10, z: -60 };
  },
  splice(L) {
    airway(L, 'splice', dream({ hor: [0.01, 0.03, 0.06], zen: [0.01, 0.02, 0.05], neb1: [0.05, 0.3, 0.5], neb2: [0.1, 0.1, 0.4], fog: 0x04101c, dens: 0.002, fall: 0 }), { amb: 'works', dust: 0x60e0ff, bar: 0xff8040, oncoming: true });
    L.inFlight = true; L.extra('tube', { path: 'straight', r: 45, len: 3200, color: 0x30c0ff, kind: 0 }); L.inFlight = false;
  },
  crystals(L) {
    L.env = look('crystal', { vol: 1 }); L.amb = 'crystal'; L.surface = 'stone'; L.area(-26, 26, -30, 20);
    L.land({ amp: 20, rim: 200, rimAt: 150, bumps: 0.5, tex: { a: 'quartz', b: 'dust', rock: 'cragface', tintA: 0x6080e0, tintB: 0x4060c0, tintR: 0x30c090, gloss: 0.6 } });
    L.meet(0, 10); L.mark('wait', 4, -14, PI);
    L.scatter('cmesa', 22, sq(180), { skip: outside(55), s0: 1, s1: 2.5, tint: [0.3, 1.2, 0.8] });
    L.scatter('chandelier', 12, sq(100), { skip: outside(15), y: [30, 60], s0: 0.7, s1: 1.6, shadow: false });
    L.scatter(['gems', 'gems2'], 40, sq(50), { skip: outside(8), s0: 0.6, s1: 1.6, tint: [0.4, 0.7, 1.5] });
    L.scatter('snowdrift', 10, sq(60), { skip: outside(28) });
    L.scatter('origami', 8, sq(30), { y: [5, 12], s0: 0.4, s1: 0.8, anim: 'bob' });
    L.clutter('gem', 24, { tint: [0.4, 0.6, 1.4], dtint: 0x6080ff });
    for (let i = 0; i < 5; i++) L.light(L.r.range(-20, 20), 3, L.r.range(-25, 15), i % 2 ? 0x40ffc0 : 0x6080ff, 14, 18);
    L.focus = { x: 0, y: 20, z: -80 };
  },
  forge(L) {
    airway(L, 'forge', space({ neb1: [0.5, 0.25, 0.05], neb2: [0.1, 0.2, 0.5], sun: 0xffd0a0, az: -1.2 }), { amb: 'works', bar: 0xff5030, dust: 0xffc080, rings: { m: 'paser', n: 30, s: 4 },
      field: { m: 'paser', n: 80, r0: 160, r1: 400, s0: 1.5, s1: 3 }, more: () => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; L.extra('beam', { a: [Math.cos(a) * 60, Math.sin(a) * 60, 200], b: [0, 0, -3600], color: 0xffb050, w: 0.8 }); } star(L, 0, 0, -3800, 80, 0xffc080); } });
  },
  chamber(L) {
    L.env = space({ az: 1, el: 0.8, power: 1.6, sun: 0xa0b0ff, neb1: [0.2, 0.1, 0.5], neb2: [0.1, 0.2, 0.5], shadowR: 22, hemi: 0.8 }); L.disc(14); L.surface = 'metal'; L.amb = 'works';
    L.put('chamber', 0, 0, { room: true }); L.solid(0, 0, 3);
    for (let i = 0; i < 4; i++) { const [x, z] = pol(14, i / 4 * TAU + 0.78); L.solid(x, z, 0.8); }
    L.meet(2, 10, PI + 0.2); L.focus = { x: 0, y: 8.4, z: 0 };
    L.extra('core', { x: 0, y: 8.4, z: 0, r: 1.2, color: 0xa080ff }); L.light(0, 8, 0, 0xa080ff, 60, 30);
    L.extra('audience', { n: 500 });
    crowd(L, CITS, 8, sq(12), { face: [0, 0], skip: (x, z) => Math.hypot(x, z) > 12.5 || Math.hypot(x, z) < 8 });
    L.stains(['hazard', 'scuff', 'stencil'], 8, { y: 0.03, skip: outside(5) });
    L.put('console', -8, 8, 2.3); L.put('console', 10, 4, -1.9); L.put('canister', -11, 2, 0);
  },
  canyon(L) {
    L.env = look('crystal', { hor: [0.1, 0.4, 0.25], zen: [0.01, 0.06, 0.05], ground: [0.05, 0.3, 0.15], fog: 0x1a6040, dens: 0.006, fall: 0.01, fogY: -40, hemiC: 0x80ffb0, bounce: 0x208050, weather: 'spores', sun: 0xc0ffd0 });
    L.amb = 'crystal'; L.surface = 'stone'; L.area(-15, 15, -4, 20);
    L.land({ amp: 10, bumps: 0.3, fn: (x, z, h) => h - smooth((-z - 6) / 6) * 400 * (1 - smooth((-z - 160) / 20)), tex: { a: 'quartz', b: 'moss', rock: 'cragface', tintA: 0x60c0a0, tintB: 0x40a080, tintR: 0x30c080 } });
    L.meet(0, 0); L.focus = { x: 0, y: -20, z: -100 };
    L.scatter(['gems', 'gems2'], 20, [-30, 30, -2, 40], { tint: [0.4, 1.4, 0.8] });
    L.scatter('cmesa', 10, [-150, 150, -260, -190], { s0: 1.5, s1: 3, tint: [0.3, 1.2, 0.8] });
    L.scatter('chandelier', 6, [-80, 80, -140, -40], { y: [20, 60], shadow: false });
    L.clutter('gem', 12, { tint: [0.4, 1.3, 0.8], at: r => [r.range(-20, 20), r.range(-3, 25)] });
    L.emit('mist', 0, -20, -40, 8, 0x40c080);
    flight(L, 'canyon', { env: look('crystal', { hor: [0.12, 0.4, 0.3], zen: [0.03, 0.12, 0.2], ground: [0.02, 0.16, 0.1], cloud: 0.5, neb1: [0.3, 0.7, 0.5], neb2: [0.1, 0.3, 0.3], fog: 0x1c5a48, dens: 0.0022, fall: 0, fogMax: 0.9, fogSky: 500, white: 0.3, hemiC: 0x90e0c0, hemi: 1.4, el: 0.9, power: 3, noShadow: true, weather: null }), dust: 0x80ffa0, companion: true,
      more: (along, r) => {
        L.extra('gorge', { path: 'fall', w: 75, len: COURSE_LEN + 500, tint: 0x80c0a8 }); L.extra('mist', { path: 'fall', n: 160, color: 0x50d090, a: 0.08 }); L.extra('rays', { path: 'fall', n: 100, color: 0x90ffc0, w: 55 });
        along(260, (c, d, i) => { const s = i % 2 ? 1 : -1; L.put(i % 3 ? 'gems2' : 'gems', c.x + s * r.range(48, 70), c.z, { y: c.y + r.range(-90, 70), s: r.range(3, 8), rz: s * r.range(0.6, 1.4), ry: r() * 3, many: true, tint: r.pick([[0.3, 1.2, 0.8], [0.3, 0.9, 1.3]]), solid: false, shadow: false }); });
        along(40, (c, d, i) => L.put('chandelier', c.x + (i % 2 ? 1 : -1) * r.range(45, 65), c.z, { y: c.y + r.range(40, 110), s: r.range(0.8, 1.6), many: true, solid: false, shadow: false }));
      } });
  },
  hull(L) {
    L.env = space({ az: 0.8, el: 0.45, stars: 2, band: 2, seed: 0.15, shadowR: 40 }); L.amb = 'station'; L.surface = 'stone'; L.speed = 1.3; L.camDist = 5;
    L.path = { z0: -95, z1: 60, x: () => 0, w: z => (z > -40 ? 9 : lerp(9, 3, (-z - 40) / 55)) }; L.area(-9, 9, -95, 60);
    L.height = (x, z) => { const t = (-z + 80) / 200, w = 16 * (t < 0.6 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2)) * 0.98 + 0.02) * Math.min(1, 0.7 + t * 3), s = Math.sqrt(Math.max(0, 1 - (x / (w * 1.25)) ** 2)); return s * w * 0.12 - 1.9 * (w / 16) - (t < 0.6 ? 0 : (t - 0.6) * 10); };
    L.put('bighull', 0, 0, { room: true });
    for (const z of [50, 20, -10]) L.solid(0, z, 0.4);
    L.meet(4, 40); L.mark('nose', 0, -90, PI);
    L.roamTo = { mer: [-5, -20] };
    star(L, 0, 250, -3000, 30, 0xe0e8ff);
    L.focus = { x: 0, y: 60, z: -500 };
    for (let i = 0; i < 12; i++) { const x = i % 2 ? 3 : -3, z = 50 - i * 7; L.decal(r_(L, ['stencil', 'hazard', 'scuff', 'ring']), x, z, 2, { a: 0.5, y: L.height(x, z) + 0.06 }); }
  },
  glassplain(L) {
    L.env = look('glass'); L.amb = 'desert'; L.surface = 'stone'; L.area(-20, 20, -20, 20);
    L.land({ amp: 4, bumps: 0.05, tex: { a: 'cracked', b: 'quartz', tintA: [1.3, 1.2, 1.1], tintB: [1.8, 2, 2.3], gloss: 0.6, mask: (x, z) => 0.4 + 0.6 * smooth((fbm(x * 0.05, z * 0.05, 3, 3) - 0.4) * 4) } });
    L.meet(0, 4); L.board = { x: 0, y: 3.4, z: -7, s: 3, dim: 0.9 };
    L.scatter(['origami', 'knot', 'crust'], 70, sq(200), { skip: outside(22), s0: 1, s1: 4, y: [0, 6] });
    L.scatter('crust', 14, sq(40), { skip: (x, z) => outside(14)(x, z) || (Math.abs(x) < 14 && z < 0), s0: 0.4, s1: 0.9 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; L.extra('design', { kind: ['weave', 'twist', 'pair'][i % 3], x: Math.sin(a) * 30, y: 6, z: Math.cos(a) * 30, s: 3, dim: 0.5 }); }
    L.clutter('gem', 26); L.stains(['crack'], 12, { s0: 3, s1: 6, a: 0.4 });
  },
  macro(L) {
    airway(L, 'macro', dream({ hor: [0.03, 0.01, 0.06], zen: [0.01, 0.02, 0.06], neb1: [0.3, 0.1, 0.5], neb2: [0.1, 0.3, 0.5], stars: 1 }), { amb: 'mind', dust: 0xd0a0ff, shiftSky: true });
    L.inFlight = true; L.extra('tube', { path: 'drift', r: 70, len: 3200, color: 0xa070ff, kind: 1 }); L.extra('universes', { path: 'drift', n: 40 }); L.inFlight = false;
  },
  pool: (L, sc) => courtyard(L, sc?.id === 'chimes'),
  launch(L) {
    airway(L, 'launch', space({ az: 0.5, el: 0.3, stars: 2, band: 2 }), { dust: 0xa0d0ff, fleet: { m: 'starship', n: 40, s: 0.5 }, more: () => { planet(L, -500, -1100, -1800, 1000, EARTH); L.extra('fleetdust', { n: 1000 }); } });
  },
  pinatubo(L) { pinatubo(L); L.roamTo = { lie: [-7, -3], ele: [7, -2] }; L.mark('sun', 2, -9.5, [200, -1000]); star(L, 300, 200, -1500, 6, 0xffe080); },
  pinatubo2(L) { pinatubo(L); L.extra('beam', { a: [0, 2, -12], b: [600, 500, -2000], color: 0x60e0d0, w: 0.3 }); },
  pinatubo3(L) { pinatubo(L, { env: { stars: 4, band: 4, gain: 2, neb1: [0.5, 0.3, 0.6], neb2: [0.2, 0.5, 0.6], seed: 0.8 }, world: null }); L.extra('galaxy', { x: 0, y: 300, z: -1800, r: 900, tilt: 1.1 }); },
  pinatubo4(L) {
    pinatubo(L, { env: { sun: 0xffa080, neb1: [0.4, 0.1, 0.05], neb2: [0.2, 0.05, 0.2] }, world: { tex: 'world', c1: 0x100808, c2: 0x402820, c3: 0x806050, sea: 0.3, lava: 0.4, atmo: 0x804030 } });
    L.extra('portal', { x: -250, y: -180, z: -480, r: 40, ry: 0.4, color: 0x8060ff, dark: true });
    flight(L, 'gate2', { shiftSky: true, dust: 0xc0a0ff, rings: { m: 'gate', n: 16, s: 7 }, more: () => L.extra('tube', { path: 'straight', r: 60, len: 3200, color: 0x8060ff, kind: 1 }) });
  },
  pinatubo5(L) { pinatubo(L, { env: { stars: 0.3, band: 0.3, neb1: [0.05, 0.05, 0.1], neb2: [0.08, 0.05, 0.1], power: 1.5, exp: 1.3 }, world: null }); L.put('artifact', 200, -600, { y: 50, s: 4, anim: 'spin', tint: [0.4, 0.5, 0.8] }); },
  dodeca(L) {
    L.env = space({ az: 0.7, el: 0.6, power: 2.4, sun: 0xffe0c0, shadowR: 14, ibl: 'hall', iblGain: 0.8, hemi: 0.7, hemiC: 0xc0a080 }); L.disc(4.6); L.surface = 'wood'; L.amb = 'room'; L.camDist = 3.5;
    L.put('dodeca', 0, 0, { room: true }); planet(L, -300, 100, -700, 250, ORPHEUS);
    L.meet(0.5, 2, PI, 0.9); L.light(0, 6, 0, 0xffc890, 20, 20);
    L.put('table', -3, -1.5, 0); L.put('books', 3, -2, { s: 1.5 }); L.put('jars', -2.5, 3, 1);
    L.stains(['scuff'], 4, { y: 0.01 });
  },
  descent(L) {
    airway(L, 'descent', out({ sky: 'grad', hor: [0.03, 0.2, 0.36], zen: [0.2, 0.6, 0.8], ground: [0.0, 0.04, 0.1], az: -1, el: 1.2, power: 2.4, sun: 0x80c0ff, disc: 0, glow: 0.8, fog: 0x0c3a5c, dens: 0.005, fall: 0, fogMax: 0.95, fogSky: 120, white: 0.8, noShadow: true, hemi: 1.2, hemiC: 0x60a0ff, weather: 'bubbles', ibl: 'neon', iblGain: 0.5, exp: 1.2 }),
      { amb: 'sea', dust: 0x80e0ff, rock: 'moonrock2', rockTint: [0.4, 0.7, 1], fleet: { m: 'capsule', n: 14, s: 1.5 }, lookY: -40, field: { m: ['jelly', 'jelly', 'squid', 'helixworm'], n: 160, r0: 40, r1: 140, s0: 1.5, s1: 4, tint: [0.4, 0.8, 1.3] },
        more: () => { L.extra('rays', { path: 'fall', n: 160, color: 0x60b0ff }); L.extra('tube', { path: 'fall', r: 160, len: 3200, color: 0x40a0e0, kind: 1 }); L.extra('carpet', { y: -1750, z: -2900, size: 2400, color: 0x40ffc0, cell: 20 }); } });
  },
  heart(L) { heart(L); L.board = { x: 0, y: 5, z: -2, s: 2.6 }; },
  heart2(L) { heart(L, { sun: 0xc06080, hemiC: 0x8060a0, exp: 1.3 }); },
  garden(L) {
    L.env = look('sunset', { az: 0.8, minEl: 0.4, weather: 'motes', shadowR: 24, vol: 0.8, hemi: 1.1 }); L.amb = 'garden'; L.area(-14, 14, -14, 14);
    L.land({ amp: 14, rim: 150, rimAt: 300, bumps: 0.2, tex: { a: 'grass', b: 'flag', mask: (x, z) => 1 - smooth((Math.abs(x - Math.sin(z * 0.2) * 2) - 1) / 1) }, grass: { density: 0.7, tall: 0.35, mask: (x, z) => smooth((Math.abs(x - Math.sin(z * 0.2) * 2) - 1) / 1) } });
    L.meet(0, 3);
    L.put('orlhouse', -6, -20, { ry: 0.2 }); L.put('sundial', 5, -5, 0); L.put('bench', -4, -4, 0.8); L.put('oak', 12, -10, 1);
    around(9, 9, (x, z, a, i) => { if (i !== 0 && i !== 4) L.put(i % 2 ? 'flowers' : 'bush', x, z, { ry: a }); });
    L.scatter(['tree', 'oak'], 40, sq(100), { skip: outside(28) });
    L.clutter('town', 8, { pad: 2 }); L.clutter('wood', 10);
  },
  tiles(L) {
    airway(L, 'tiles', dream({ hor: [0.01, 0.06, 0.06], zen: [0.0, 0.02, 0.04], neb1: [0.05, 0.4, 0.3], neb2: [0.05, 0.2, 0.4], fog: 0x021410, dens: 0.002, fall: 0 }), { amb: 'mind', dust: 0x60ffc0, bar: 0xffa040, lookY: -12 });
    L.inFlight = true; L.extra('carpet', { y: 0, z: -1400, size: 3600, color: 0x40ffc0, grow: true, cell: 8 }); L.inFlight = false;
  },
  hyper(L) {
    abstract(L, [0.1, 0.9, 0.8], [0.8, 0.2, 0.7], { r: 28, dust: 0x60ffd0, dimC: 0x40ffc0, power: 2.2, lampGlow: 0 }); L.amb = 'sea';
    L.meet(0, 14);
    L.put('coral', -14, -6, { y: 2, s: 1.3, slice: 1, anim: 'bob' }); L.mark('coral', -10, -3, [-14, -6]);
    L.put('jelly', 15, -8, { y: 4, s: 1.3, slice: 2, anim: 'bob' }); L.mark('jelly', 11, -5, [15, -8]);
    L.put('squid', 0, -24, { y: 3, s: 1.4, slice: 0, anim: 'bob' }); L.mark('squid', 0, -19, [0, -24]);
    const sets = [['helixworm', 'squid'], ['coral', 'coral2', 'bloom'], ['jelly', 'knot', 'bloom']];
    sets.forEach((m, s) => { for (let i = 0; i < 22; i++) { const a = L.r() * TAU, d = L.r.range(12, 70), x = Math.sin(a) * d, z = Math.cos(a) * d; if (L.near(x, z, 6) || Math.hypot(x, z - 14) < 8) continue; L.put(L.r.pick(m), x, z, { y: d < 30 ? L.r.pick([-10, 12]) + L.r() * 4 : L.r.range(-20, 25), s: L.r.range(0.7, 2), ry: L.r() * TAU, slice: s, many: true, shadow: false }); } });
    L.extra('carpet', { y: -40, z: 0, size: 600, color: 0x30c0a0, a: 0.5, cell: 5 });
    L.light(-10, 5, -4, 0xff60a0, 30, 30); L.light(10, 5, -6, 0x60a0ff, 30, 30); L.light(0, 6, -18, 0xffa060, 30, 30);
    vista(L, [0, 4, 24], [0, 2, -20]);
  },
  island(L) {
    island(L); star(L, -300, 120, -2000, 14, 0xff4020);
    L.mark('edge', -3, -17, [-300, -2000]); L.mark('cabin', -4, 1.5, 0); L.focus = { x: -100, y: 30, z: -600 };
  },
  island2(L) {
    island(L, { env: { stars: 0.15, band: 0.1, neb1: [0.3, 0.05, 0.05], neb2: [0.1, 0.02, 0.15], sun: 0xff9070, seed: 0.9 } });
    L.extra('beacon', { x: 200, y: 150, z: 1500 }); L.board = { x: -2, y: 4, z: -10, s: 3, solo: true };
    L.extra('fivesky', {});
  },
  spectrum(L) { cosmos(L, { sun: 0xff8060, neb1: [0.4, 0.1, 0.05], neb2: [0.2, 0.05, 0.1] }); planet(L, -30, -5, -120, 30, SWIFT); star(L, 200, 60, -600, 50, 0xff4020); vista(L, [0, 5, 0], [0, 0, -120]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  swift(L) {
    lowland(L, { a: 'sand', b: 'cracked', rock: 'cliff', tintA: [2.2, 1.8, 1.6], tintB: [1.2, 0.8, 0.6], tintR: [1.8, 1.1, 0.9], ripple: 1 }, { amp: 6, rise: 80 });
    airway(L, 'swift', look('desert', { noShadow: true, dens: 0.0018, weather: null, az: -0.6, bodies: [[-1.9, 0.3, 0.05, [1, 0.5, 0.25], 2]] }), { amb: 'desert', rock: 'debris', rockTint: [1.6, 0.7, 0.5], dust: 0xffa070, companion: true,
      field: { m: 'mesa', n: 110, r0: 60, r1: 350, s0: 1, s1: 3, flat: true }, more: along => { along(90, c => { const x = c.x + (L.r() < 0.5 ? -1 : 1) * L.r.range(32, 90); L.put('redrock', x, c.z, { s: L.r.range(2, 5), ry: L.r() * 6, many: true, solid: false, shadow: false }); }); along(10, c => { const x = c.x + (L.r() < 0.5 ? -1 : 1) * 60; L.extra('membrane', { x, y: L.height(x, c.z) + 1, z: c.z, r: 18 }); }); } });
  },
  oasis(L) {
    L.env = out({ sky: 'grad', hor: [0.25, 0.12, 0.08], zen: [0.6, 0.3, 0.15], ground: [0.15, 0.06, 0.04], az: -1.5, el: 1.0, power: 2.4, sun: 0xffc090, disc: 0, glow: 0.6, fog: 0x3a2a20, dens: 0.014, fall: 0, fogMax: 0.95, fogSky: 60, white: 0.7, hemi: 1, hemiC: 0xc09070, bounce: 0x603020, weather: 'bubbles', vol: 1.2, volFall: 0, shadowR: 30, rim: 0.6 });
    L.disc(26); L.amb = 'sea'; L.speed = 1.4; L.camDist = 6; L.reach = 3.5; L.surface = 'none'; L.hover = 1.5;
    L.land({ amp: 3, bumps: 0.8, fn: (x, z, h) => h + smooth((Math.hypot(x, z) - 28) / 30) * 16, tex: { a: 'sand', b: 'gravel', tintA: 0xe0a070, size: 400, inner: 50, innerZ: 50 } });
    L.meet(0, 14);
    L.extra('membrane', { x: 0, y: 12, z: 0, r: 70, under: true });
    L.put('weed', -13, -4, { s: 1.3 }); L.mark('weed', -10, -2, [-13, -4]);
    L.put('spider', 13, -6, { y: 5, rx: PI, s: 1.4, anim: 'bob' }); L.mark('spider', 10, -4, [13, -6]);
    for (let i = 0; i < 4; i++) L.put('eel', i * 1.5 - 2, -20 - i, { y: 2 + i * 0.5, ry: i, anim: 'swim' }); L.mark('eel', 0, -16, [0, -20]);
    L.scatter('weed', 50, sq(34), { skip: outside(8), s0: 0.6, s1: 1.4 });
    L.scatter('redrock', 16, sq(36), { skip: outside(12) });
    for (let i = 0; i < 6; i++) L.put('eel', L.r.range(-20, 20), L.r.range(-20, 20), { y: L.r.range(4, 8), anim: 'swim', s: 0.7 });
    L.extra('swarm', { n: 300, r: 25 });
    L.clutter('stone', 20, { tint: [1.2, 0.8, 0.6] });
    for (let i = 0; i < 6; i++) { const x = L.r.range(-20, 20), z = L.r.range(-20, 20); L.shaft(x, 12, z - 3, x + 2, 0, z, 1.5, 0xffc090, 0.06); }
  },
  oasis2(L) {
    L.env = look('desert', { vol: 1.5 }); L.amb = 'desert'; L.surface = 'dust'; L.area(-15, 15, -6, 15);
    L.land({ amp: 10, rim: 150, rimAt: 300, bumps: 0.3, fn: (x, z, h) => h - (1 - smooth((Math.hypot(x, z + 22) - 10) / 6)) * 3, tex: { a: 'sand', b: 'cracked', rock: 'cliff', tintA: [2.2, 1.8, 1.6], tintB: [1.2, 0.8, 0.6], tintR: [1.8, 1.1, 0.9], ripple: 1, mask: (x, z) => 1 - smooth((Math.hypot(x, z + 22) - 12) / 4) } });
    L.meet(0, 0); L.focus = { x: 0, y: 4, z: -22 };
    L.extra('membrane', { x: 0, y: -1.2, z: -22, r: 13, torn: true });
    for (let i = 0; i < 8; i++) L.emit('steam', L.r.range(-8, 8), -1, -22 + L.r.range(-6, 6), 4, 0xe0c0b0);
    L.scatter('weed', 14, [-8, 8, -30, -14], { s0: 0.3, s1: 0.5, tint: [0.6, 0.5, 0.4], ghost: true });
    L.scatter('mesa', 16, sq(300), { skip: outside(90), s0: 1, s1: 3 }); L.scatter('redrock', 20, sq(60), { skip: (x, z) => Math.hypot(x, z + 22) < 18 || Math.hypot(x, z) < 8 });
    L.clutter('wild', 16, { tint: [1.3, 0.8, 0.6] });
  },
  lab(L) {
    L.env = look('desert', { weather: null, shadowR: 16, vol: 1.5, fill: 0.25 }); L.disc(7.6); L.surface = 'metal'; L.amb = 'works'; L.indoor = true; L.ceil = 6; L.camDist = 3.6;
    L.put('lab', 0, 0, { room: true }); L.solid(0, -4.5, [7.3, 0.8]);
    L.land({ amp: 0, bumps: 0, fn: (x, z, h) => -0.35 - smooth((Math.hypot(x, z) - 40) / 60) * 150 + smooth((Math.hypot(x, z) - 400) / 600) * 250 * fbm(x * 0.003, z * 0.003, 4), tex: { a: 'cracked', b: 'sand', rock: 'cliff', tintA: 0xd08060, tintB: 0xff9070, tintR: 0xd07050 } });
    L.meet(0, 2.5, PI, 0.9); L.focus = { x: 0, y: 1.7, z: -4.5 }; L.board = { x: 0, y: 3, z: -2.5, s: 1.6, dim: 0.9 };
    L.light(0, 3, -3.5, 0x80c0ff, 10, 12); L.light(0, 6, 3, 0xffe0c0, 10, 14);
    L.clutter('tech', 5, { at: r => [(r() < 0.5 ? -1 : 1) * r.range(5.5, 6.8), r.range(-3, 1)] });
    L.stains(['scuff', 'oil', 'hazard', 'stencil'], 7, { y: 0.01, a: 0.6 });
  },
  stair(L) {
    airway(L, 'stair', dream({ hor: [0.06, 0.03, 0.01], zen: [0.02, 0.01, 0.03], neb1: [0.5, 0.25, 0.05], neb2: [0.3, 0.1, 0.2], fog: 0x140a04, dens: 0.002, fall: 0 }), { amb: 'mind', dust: 0xffc070, bar: 0xff5030, field: { m: ['octa', 'knot'], n: 200, r0: 45, r1: 120, s0: 2, s1: 5, tint: [1.5, 0.9, 0.4] } });
    L.inFlight = true; L.extra('helix', { len: 3200, color: 0xffb050 }); L.inFlight = false;
  },
  starmap(L) { cosmos(L, { stars: 0.4, band: 0, neb1: [0.05, 0.05, 0.05], neb2: [0.05, 0.05, 0.05] }); L.extra('galaxy', { x: 0, y: -20, z: -80, r: 60, tilt: 0.5, mono: true, lance: true }); vista(L, [0, 30, 10], [0, -20, -80]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  layers(L) {
    L.env = dream({ sky: 'strata', hor: [0.3, 0.3, 0.4], gain: 0.35, power: 1.8, hemi: 0.9, fog: 0x403850, dens: 0.006, fall: 0, fogMax: 0.6 }); L.drift(28); L.amb = 'mind';
    L.meet(0, 10); L.board = { x: 0, y: 3, z: -2, s: 3, dim: 0.9 };
    for (let i = 0; i < 7; i++) L.extra('stratum', { y: -30 + i * 10, i, r: 200 });
    L.extra('core', { x: 8, y: 1.5, z: -20, r: 0.4, color: 0x3080ff, slice: 1 }); L.mark('speck', 7, -17, [8, -20]);
    for (let s = 0; s < 3; s++) L.scatter('octa', 40, sq(60), { y: [-15, 20], s0: 0.2, s1: 0.7, slice: s, tint: [[1.4, 0.6, 0.8], [0.5, 0.8, 1.5], [0.6, 1.4, 0.8]][s], shadow: false, skip: outside(6) });
    L.extra('dust', { n: 800, r: 60, color: 0xffe0ff });
  },
  exhibit(L) {
    L.env = look('day', { az: 0.5, minEl: 0.7, shadowR: 36, vol: 0.8, volFall: 0.02, weather: 'motes', exp: 0.8, fogK: 0.5 }); L.area(-11, 11, -28, 28); L.surface = 'stone'; L.amb = 'crowd'; L.indoor = true; L.ceil = 8; L.camDist = 4.5;
    L.put('exhibit', 0, 0, { room: true });
    L.land({ amp: 10, rim: 150, rimAt: 300, bumps: 0, fn: (x, z, h) => h - 0.4, tex: { a: 'grass', b: 'flag' } });
    L.scatter(['tree', 'spire'], 4, sq(250), { skip: outside(150) }); L.scatter('tree', 30, sq(90), { skip: (x, z) => Math.abs(x) < 20 && Math.abs(z) < 40 });
    L.meet(0, 22); L.board = { x: 0, y: 3.2, z: 10, s: 2.6, dim: 0.92 };
    const ex = (k, x, z, kind) => { L.put('plinth', x, z, 0); L.extra('exhibit', { kind, x, y: 2.4, z }); if (k) L.mark(k, x - Math.sign(x) * 3, z, [x, z]); };
    ex(null, -6.5, 14, 'well3'); ex(null, 6.5, 14, 'well5'); ex('stars', -6.5, 0, 'stars'); ex('hydron', 6.5, -8, 'hydron'); ex(null, -6.5, -14, 'well5'); ex(null, 6.5, 3, 'stars');
    L.put('sign', 0, -24, { s: 1.4 }); L.mark('dual', 0, -21, PI); L.put('plinth', -5, -24, 0); L.put('plinth', 5, -24, 0); L.extra('exhibit', { kind: 'dual', x: -5, y: 2.4, z: -24 }); L.extra('exhibit', { kind: 'dual2', x: 5, y: 2.4, z: -24 });
    crowd(L, CITS, 8, [-9, 9, -20, 20]);
    L.clutter('town', 10, { at: r => [(r() < 0.5 ? -1 : 1) * r.range(10, 11), r.range(-27, 27)] });
    L.stains(['scuff', 'stain', 'crack'], 16, { y: 0.012, a: 0.5 });
    for (let i = 0; i < 4; i++) L.shaft(10, 14, 18 - i * 12, 0, 0, 13 - i * 12, 2, 0xfff0d0, 0.04);
    L.focus = { x: 0, y: 4, z: -24 };
  },
  poincare(L) { cosmos(L, { stars: 0.2, band: 0, neb1: [0.3, 0.05, 0.02], neb2: [0.15, 0.02, 0.1], sun: 0xff7040 }); planet(L, 0, 0, -150, 60, POINCARE); vista(L, [0, 20, 20], [0, 0, -150]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  deck(L) {
    L.env = space({ stars: 0.2, band: 0, neb1: [0.3, 0.06, 0.04], neb2: [0.15, 0.05, 0.3], sun: 0xff9070, az: -1.2, el: 0.35, power: 2.4, shadowR: 18, ibl: 'works', iblGain: 0.7, hemi: 0.8 });
    L.area(-7.5, 7.5, -7.5, 7.5); L.surface = 'metal'; L.amb = 'station';
    L.put('deck', 0, 0, { room: true }); planet(L, 200, 80, -900, 300, POINCARE);
    L.meet(0, 2); L.focus = { x: 50, y: 20, z: -300 };
    L.light(0, 6, 0, 0x8090ff, 20, 20); L.light(-6, 3, 4, 0xc080ff, 10, 12);
    L.clutter('tech', 6, { at: r => [(r() < 0.5 ? -1 : 1) * r.range(10, 11), r.range(-6, 10)] });
    L.stains(['scuff', 'stencil', 'grate', 'oil'], 8, { y: 0.015, a: 0.6 });
  },
  janus(L) {
    L.env = look('janus', { vol: 0.8, dimC: 0xff8040 }); L.amb = 'alien'; L.surface = 'stone'; L.area(-30, 30, -40, 25);
    const shore = z => -34 + Math.sin(z * 0.05) * 5;
    L.land({ amp: 10, bumps: 0.5, rim: 120, rimAt: 300, fn: (x, z, h) => { const k = smooth((shore(z) - x) / 12); return lerp(h, -4, k); }, tex: { a: 'ash', b: 'gravel', rock: 'cragface', tintA: [1.9, 1.5, 1.4], tintB: [1.3, 1.0, 1.0], tintR: 0xa08080 } });
    L.extra('lava', { x: -600, y: -1.5, z: 0, w: 1140, d: 3000 });
    L.meet(0, 18);
    L.put('janus1', -24, 4, { ry: -PI / 2 }); L.mark('tree', -21, 5, [-24, 4]);
    L.put('glider', 14, -8, { y: 5, anim: 'circle', slice: 2, s: 1.3 }); L.mark('flyer', 12, -6, [14, -8]);
    L.put('burrow', 6, -36, { ry: 0 }); L.mark('burrow', 6, -30, [6, -36]);
    L.put('burrow', 22, -40, { ry: -0.5, s: 0.8 });
    const bands = [['janus1', -30, -18], ['janus2', -18, -4], ['janus3', -4, 12], ['janus4', 12, 40]];
    for (const [m, x0, x1] of bands) for (let i = 0; i < 26; i++) { const x = L.r.range(x0, x1), z = L.r.range(-90, 70); if (L.near(x, z, 5) || Math.hypot(x, z - 18) < 9 || L.blocked(x, z, 5) || x < shore(z) + 1) continue; L.put(m, x, z, { ry: -PI / 2 + L.r.range(-0.4, 0.4), s: L.r.range(0.8, 1.3), many: true, dy: -0.2 }); }
    L.scatter('crust', 16, [-70, -42, -80, 80], { y: [-2, -1], s0: 0.8, s1: 2, tint: [0.5, 0.3, 0.3] });
    for (let s = 0; s < 3; s++) L.scatter(s === 2 ? 'glider' : s ? 'gems2' : 'octa', 14, sq(35), { y: s === 1 ? [0, 0] : [4, 12], s0: 0.5, s1: 1, slice: s, tint: s === 2 ? undefined : [1.5, 0.6, 0.3], shadow: false, ghost: true });
    for (let z = -40; z <= 30; z += 18) L.light(-33, 2, z, 0xff6020, 60, 30, true);
    L.clutter('stone', 24, { tint: [0.8, 0.6, 0.6] }); L.stains(['scorch', 'crack'], 16, { s0: 2, s1: 5 });
    L.focus = { x: -60, y: 5, z: -20 };
  },
  cabin(L) {
    L.env = inside({ ibl: 'hearth', power: 0.5, hemi: 0.7, exp: 1.5, shadowR: 8, noShadow: true }); L.inside(3.3); L.area(-4.2, 4.2, -3.7, 3.7); L.amb = 'room';
    L.put('cabinroom', 0, 0, { room: true }); L.solid(-3, -2, [1, 1.5]); L.solid(2.5, -3.3, [1.2, 0.45]); L.solid(4.2, 1, [0.3, 1.25]);
    L.meet(0.6, 1.8, PI - 0.2, 0.85);
    L.light(3.0, 1.6, -3.0, 0xffa050, 8, 10, true); L.light(0, 2.8, 1, 0xffc090, 4, 9); L.light(0, 1.8, -3.4, 0x4060c0, 3, 5);
    L.put('books', 1.8, -3.3, { y: 0.81, ry: 0.3 }); L.put('books', -1.6, -3.3, { s: 1.6 }); L.put('jars', -3.6, 2.8, 0.5); L.put('sacks', 3.3, 3.2, 0.2);
    L.stains(['scuff', 'stain'], 6, { y: 0.025, a: 0.5 }); L.decal('drips', -2.5, 3.88, 2, { y: 2.3, wall: true, ry: PI, a: 0.5 });
  },
  facility(L) {
    L.env = inside({ ibl: 'works', power: 1.4, sun: 0xc0d0ff, hemi: 1, hemiC: 0x8090b0, exp: 1.4, fog: 0x080c14, dens: 0.01, shadowR: 18, noShadow: true, age: 1.3 });
    L.inside(14, { cam: 5, speed: 1, surface: 'metal' }); L.area(-9, 9, -9, 9); L.amb = 'works';
    L.put('facility', 0, 0, { room: true }); L.box('hull', 0, -1, 0, 34, 0.5, 34, { tint: 0x30343c });
    for (const [x, z, w, d] of [[0, -16, 34, 1], [0, 16, 34, 1], [-16, 0, 1, 34], [16, 0, 1, 34]]) L.box('plate', x, 0, z, w, 22, d, { tint: 0x505860 });
    L.box('plate', 0, 21, 0, 34, 1, 34, { tint: 0x404850 });
    L.put('gate', 0, -8, { y: -0.5, s: 0.9 }); L.extra('portal', { x: 0, y: 4, z: -8, r: 3.6, ry: 0, color: 0x8090ff });
    L.put('slab', -7, -6, { s: 0.45, ry: 0.6 });
    L.meet(0, 6); L.roamTo = { orl: [6, 1] }; L.mark('gate', 0, -5.5, PI); L.focus = { x: 0, y: 4, z: -8 };
    L.light(0, 4, -6, 0x8090ff, 40, 24); L.light(-7, 6, 5, 0xffa060, 20, 18); L.light(7, 6, 5, 0x40c0ff, 20, 18);
    L.shaft(-5, 16, 2, -3, 0, 3, 2, 0xa0c0ff, 0.06); L.shaft(6, 16, -2, 5, 0, 0, 1.5, 0xffc090, 0.05);
    L.emit('steam', -9, 0.5, 6, 1.5); L.emit('steam', 9, 0.5, -5, 1.5);
    L.clutter('tech', 10, { at: r => { const s = r() < 0.5 ? -1 : 1; return r() < 0.6 ? [s * r.range(8.6, 9.4), r.range(-4, 9)] : [r.range(-8, 8), r.range(8.6, 9.4)]; } });
    L.stains(['oil', 'scuff', 'grate', 'hazard', 'stencil'], 14, { y: 0.005 }); L.decal('ring', 0, -5, 7, { y: 0.005, a: 0.7 });
    crowd(L, CITS, 5, [-8, 8, -3, 8], { face: [0, -8] });
    flight(L, 'gate', { env: dream({ neb1: [0.2, 0.25, 0.6], neb2: [0.4, 0.2, 0.5], stars: 1 }), shiftSky: true, dust: 0xb0c0ff, rings: { m: 'gate', n: 16, s: 7 }, more: () => L.extra('tube', { path: 'straight', r: 60, len: 3200, color: 0x6080ff, kind: 1 }) });
  },
  levels(L) { abstract(L, [0.3, 0.7, 1.3], [0.6, 0.4, 1.2], { dust: 0x80e0ff }); L.extra('levels', { x: 0, y: 0, z: -80, n: 9, r: 40 }); vista(L, [40, 20, 20], [0, 0, -80]); L.board = { x: 0, y: 0, z: 0, s: 6, solo: true }; },
  levels2(L) {
    airway(L, 'core', space({ neb1: [0.6, 0.2, 0.1], neb2: [0.3, 0.1, 0.4], sun: 0xffa070, gain: 1.5 }), { dust: 0xff9060, rock: 'crust', rockS: 0.8, rockTint: [1.5, 0.6, 0.3],
      field: { m: 'debris', n: 120, r0: 50, r1: 220, s0: 1, s1: 4, tint: [1.4, 0.7, 0.5] }, more: () => { star(L, 0, 0, -4200, 300, 0xffb080); L.extra('galaxy', { x: 0, y: -700, z: -2500, r: 2500, tilt: 0.1, a: 0.3 }); } });
    L.extra('galaxy', { x: 0, y: -40, z: -200, r: 150, tilt: 0.3, a: 0.7 });
  },
  refuge(L) {
    cosmos(L, { r: 30, stars: 3, band: 3, gain: 1.6, neb1: [0.3, 0.3, 0.7], neb2: [0.6, 0.3, 0.4] });
    L.meet(0, 16); L.extra('galaxy', { x: 0, y: -90, z: -80, r: 260, tilt: 0.15, a: 0.45 });
    L.extra('striders', { x: -18, y: 4, z: -8 }); L.mark('striders', -13, -5, [-18, -8]);
    for (let i = 0; i < 8; i++) L.put('marker', 16 + i * 6, -10 - i * 14, { y: 2 + i * 3, s: 1 + i * 0.6, anim: i ? undefined : 'spin', many: !!i }); L.mark('trail', 13, -7, [16, -10]);
    L.put('gate', 0, -30, { y: -3, s: 1 }); L.extra('portal', { x: 0, y: 2, z: -30, r: 4, ry: 0, color: 0x80c0ff }); L.mark('home', 0, -24, [0, -30]);
    L.scatter('starship', 8, sq(200), { skip: outside(80), y: [-30, 60], s0: 0.3, s1: 0.7, shadow: false });
    vista(L, [0, 8, 30], [0, -10, -40]);
  },
  moonjungle(L) {
    jungle(L, { env: look('night', { power: 1.4, exp: 1.7, weather: 'spores', bodies: [[-1.9, 0.45, 0.18, [0.8, 0.85, 1], 0]], vol: 1, dens: 0.007, fall: 0.03, leaf: 0xa0c0ff, gain: 0.9 }) });
    L.amb = 'night'; L.light(0, 4, 2, 0x80a0ff, 10, 14);
    L.scatter('gems2', 12, sq(16), { skip: outside(6), s0: 0.3, s1: 0.6, tint: [0.4, 1.3, 1.1], ghost: true });
  },
  ruins(L) {
    lowland(L, { a: 'debris', b: 'ash', rock: 'cragface', tintA: 0xc0b0a0, tintR: 0xa09080 }, { amp: 10, rise: 120 });
    airway(L, 'ruins', out({ sky: 'grad', hor: [0.5, 0.35, 0.25], zen: [0.08, 0.06, 0.08], ground: [0.15, 0.1, 0.08], az: -1.3, el: 0.25, power: 2.8, sun: 0xffc090, disc: 0, glow: 0.5, bodies: [[-1.3, 0.25, 0.12, [1, 0.6, 0.3], 3]], fog: 0x6a5040, dens: 0.002, fall: 0.004, noShadow: true, hemi: 0.8, stars: 0.5 }),
      { amb: 'desert', rock: 'debris', rockTint: [1.2, 1.1, 1], dust: 0xd0b090, field: { m: ['rubble', 'ruin', 'tower'], n: 160, r0: 40, r1: 250, s0: 2, s1: 5, flat: true },
        more: (along, r) => { for (let d = 0; d < 3200; d += 80) for (const s of [-1, 1]) { if (r() < 0.2) continue; const c = course('low', d); L.put('causeway', c.x + s * 55, c.z, { y: 18 + Math.sin(d * 0.003 + s) * 8, many: true, keep: true, solid: false, shadow: false }); } } });
  },
  quartz(L) {
    cosmos(L, { r: 30, stars: 0.6, band: 0.4, neb1: [0.08, 0.1, 0.2], neb2: [0.1, 0.1, 0.15], sun: 0xd0e0ff, az: 0.3 });
    L.put('artifact', 0, -90, { y: 0, s: 1.6, anim: 'spin', tint: [0.4, 0.5, 0.75] }); L.extra('lattice', { x: 0, y: 0, z: -90, r: 19, h: 28, color: 0x80b0ff }); L.light(0, 10, -20, 0x80a0ff, 40, 80); L.env.lampGlow = 0; L.meet(0, 16);
    L.scatter('artifact2', 30, sq(120), { skip: outside(45), y: [-40, 40], s0: 0.5, s1: 2, tint: [0.4, 0.5, 0.75], shadow: false });
    L.mark('surface', -12, -24, [0, -75]); L.mark('deep', 14, -22, [0, -75]); L.mark('time', 0, -6, [0, -75]);
    for (const k of ['surface', 'deep', 'time']) L.extra('probe', { x: L.marks[k].x, y: 1.5, z: L.marks[k].z - 4 });
    vista(L, [10, 6, 30], [0, 0, -75]);
  },
  ascent(L) {
    airway(L, 'ascent', space({ stars: 1.5, band: 1.5, neb1: [0.2, 0.25, 0.6], neb2: [0.4, 0.2, 0.5] }), { shiftSky: true, dust: 0xd8e0ff, lookY: 20,
      field: { m: 'artifact2', n: 160, r0: 70, r1: 280, s0: 2, s1: 6, tint: [[0.5, 0.55, 0.9], [0.8, 0.5, 0.9], [0.4, 0.8, 0.9]] }, more: along => { along(12, (c, d, i) => L.put('artifact', c.x + (i % 2 ? 300 : -300), c.z, { y: c.y + 50, s: 3, many: true, keep: true, shadow: false, tint: [0.5, 0.6, 0.9] })); L.extra('universes', { path: 'climb', n: 30 }); } });
  },
  last(L) {
    cosmos(L, { stars: 1.2, band: 2.2, neb1: [0.04, 0.05, 0.1], neb2: [0.06, 0.05, 0.08], sun: 0xe0e8ff, power: 2.2 });
    L.meet(0, 0); L.board = { x: 0, y: 4, z: -14, s: 4 };
    L.put('transmuter', 0, -160, { y: -60, s: 12, tag: 'sculpture', tint: [0.6, 0.7, 1] }); L.tags = { sculpture: false };
    L.focus = { x: 0, y: 30, z: -160 };
  },
  expedition(L) {
    cosmos(L, { r: 70, stars: 2, band: 2, noShadow: true });
    L.extra('arena', { r: 66 });
    L.needs.push('marker', 'gate', 'artifact2', 'asteroid2', 'debris', 'gems2', 'coral', 'coral2', 'jelly', 'chandelier', 'origami', 'knot', 'octa', 'paser', 'crust', 'starship');
  },
};
const r_ = (L, a) => L.r.pick(a);

export const PLACES = Object.keys(P);
export function buildLayout(id, scene) {
  const L = new Layout(id, 'default');
  (P[id] || ((l) => cosmos(l)))(L, scene);
  if (!P[id]) L.unknown = true;
  L.finish();
  // people who wander off to be found
  for (const [who, [x, z]] of Object.entries(L.roamTo || {})) L.mark(who, x, z, [L.stage.x, L.stage.z]);
  if (L.hover) { const h = L.height; L.ground = (x, z) => h(x, z) + L.hover; }
  if (L.lead && scene?.lead) scene.lead.path = L.lead.map(([x, z], i) => { L.mark('lead' + i, x, z); return 'lead' + i; });
  return L;
}
