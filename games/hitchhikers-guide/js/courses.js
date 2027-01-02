// The long ways between places: flights, falls and races, each laid out along a course toward -z.
import { course } from './engines.js';
import { fbm, ridge, smooth } from './util.js';

const PI = Math.PI;

// Lay out a course and return a helper for placing things beside it.
function along(L, name, len, o = {}) {
  L.flight = { len, course: name, fixed: true, ...o }; L.area(-80, 80, -len, 60); L.float = true;
  L.mark('start', 0, 0, PI);
  const at = d => course(name, d, len);
  at.pts = (step = 20, a = -200, b = len + 500) => { const out = []; for (let d = a; d <= b; d += step) { const c = at(d); out.push([c.x, c.y, c.z]); } return out; };
  // scatter models in a shell around the course, clear of the flying lane
  at.beside = (models, n, near, far, opt = {}) => {
    const r = L.r, list = [].concat(models);
    for (let i = 0; i < n; i++) {
      const d = r.range(opt.d0 ?? -50, opt.d1 ?? len + 300), c = at(d), a = r() * 6.283, k = r.range(near, far), s = r.range(opt.s0 ?? 1, opt.s1 ?? 2);
      const x = c.x + Math.cos(a) * (k + s * (opt.pad || 5)), y = opt.y ?? c.y + Math.sin(a) * (k * 0.7 + s * (opt.pad || 5));
      L.put(r.pick(list), opt.y !== undefined ? c.x + (i % 2 ? 1 : -1) * (k + s * (opt.pad || 5)) : x, c.z, { y: opt.y !== undefined ? opt.y : y, s, ry: opt.ry ?? r() * 6.28, rx: opt.tumble ? r() * 6 : 0, rz: opt.tumble ? r() * 6 : 0, many: true, shadow: false, solid: false, tint: opt.tint, keep: opt.keep });
    }
  };
  return at;
}
const still = (L, pos, at, fov = 50, orbit = 0.3) => { L.area(-30, 30, -30, 30); L.float = true; L.vision = true; L.amb = 'cosmos'; L.mark('start', 0, 0, PI); L.view = { pos, at, fov, orbit }; };

export const COURSES_SETS = {
  cosmos(L, look) {
    L.amb = 'cosmos'; const r = L.r;
    if (look === 'earth') {
      const at = along(L, 'cosmos', 2400), end = at(2400);
      L.extra('planet', { tex: 'earth', clouds: true, x: end.x + 60, y: end.y - 40, z: end.z - 700, r: 260, spin: 2.2, sun: [0.7, 0.3, 0.6] });
      L.extra('planet', { tex: 'moon', x: end.x - 330, y: end.y + 120, z: end.z - 900, r: 50, air: 0x404048, sun: [0.7, 0.3, 0.6] });
      L.extra('sun', { x: -900, y: 200, z: -420, r: 80, color: 0xffb040, a: 3.2 });
      L.extra('planet', { tex: 'mars', x: 420, y: -120, z: -900, r: 90, air: 0xff7040, sun: [0.5, 0.3, 0.8] });
      L.extra('planet', { tex: 'moon', x: -520, y: 140, z: -1500, r: 150, tint: [1.3, 1.0, 0.7], ring: 0xc8a878, air: 0xc89060, sun: [0.8, 0.3, 0.5] });
      at.beside('asteroid', 70, 60, 220, { s0: 0.8, s1: 4, tumble: true, d0: 300, d1: 1500 });
      L.extra('dust', { n: 1800, r: 140, len: 2600, color: 0xa0b8ff });
      L.view = { pos: [40, 10, 60], at: [-340, 70, -330], fov: 55, orbit: 0.15 };
    } else if (look === 'title') {
      // behind the menu: a scrap of England adrift, with a thumb out for a lift
      still(L, [0, 1.6, 9], [0, 1.4, 0], 50, 0.1); L.float = false; L.vision = false;
      L.cyl('grass', 0, -0.3, 0, 3.0, 0.3, { r2: 2.95, n: 40, tint: 0x90b878, tile: 2 });
      L.cyl('mud', 0, -1.2, 0, 2.6, 0.92, { r2: 3.02, n: 40, tile: 2 });
      L.ball('cragrock', 0, -2.1, 0, 2.5, { sy: 0.7, bump: 0.25, tint: 0x8a8078, tile: 3 });
      L.ball('cragrock', 0.3, -3.4, 0.2, 1.5, { sy: 1.3, bump: 0.4, tint: 0x807870, tile: 3 });
      for (let i = 0; i < 12; i++) { const a = i * 0.53 + 0.2; L.put('rock1', Math.sin(a) * 2.6, Math.cos(a) * 2.6, { y: -1.2 - (i % 3) * 0.2, s: 0.5 + (i % 2) * 0.15, ry: a, rx: 0.3, solid: false, tint: [0.8, 0.75, 0.7] }); }
      L.grass = { cx: 0, cz: 0, span: 8, color: 0x3e5a20, tip: 0x8a9a48, tall: 0.16, density: 0.35, radius: 15, mask: (x, z) => (Math.hypot(x, z) < 2.8 ? 1 : 0) };
      L.put('postbox', -2.0, -1.0, { ry: 0.5, solid: false }); L.put('cone', 2.2, 1.0, { ry: 1, solid: false }); L.put('fence', 0.3, -2.3, { ry: -0.1, s: 0.8, solid: false });
      L.put('bush', -1.0, -2.2, { s: 0.45, solid: false }); for (let i = 0; i < 7; i++) { const a = i * 0.9; L.put('flowers', Math.sin(a) * 2.4, Math.cos(a) * 2.4, { s: 0.7, ry: a, solid: false }); }
      L.mark('start', -0.75, 0.6, 0.4); L.mark('a', 0.55, 0.4, -0.1, { pose: 'thumb' }); L.mark('b', 1.6, -0.9, -0.55);
      L.extra('float', { m: 'towel', x: -2.3, y: 2.3, z: 0.8, s: 1.2, rx: 1.2, turn: 0.5, bob: 0.12, roll: 0.2 });
      L.extra('float', { m: 'petunias', x: 3.9, y: 0.6, z: -1.5, s: 1.3, turn: 0.3, bob: 0.2, roll: 0.3 });
      L.extra('float', { m: 'heart', x: 0, y: 16, z: -80, s: 0.7, ry: -1.1, rz: 0.1, bob: 0.8, sway: 0.08, roll: 0.03, shadow: false });
      L.extra('planet', { tex: 'earth', clouds: true, x: 110, y: -95, z: -320, r: 110, spin: 2.2, sun: [-0.6, 0.5, 0.6], gain: 1.1 });
      L.extra('planet', { tex: 'moon', x: -150, y: 75, z: -400, r: 20, air: 0x404048, sun: [-0.5, 0.5, 0.7] });
      L.light(-3, 4, 5, 0xfff0e0, 14, 16); L.light(4, 2, -3, 0x80a0ff, 10, 14);
      L.extra('dust', { n: 700, r: 60, color: 0xa0c0ff });
    } else if (look === 'guide') {
      still(L, [0, 0.4, 9], [0, 0, 0], 45, 0.5);
      L.extra('float', { m: 'guidebook', id: 'book', x: 0, y: 0, z: 0, s: 5, bob: 0.15, sway: 0.35, roll: 0.05 });
      L.extra('sign', { parent: 'book', text: "DON'T\nPANIC", x: 0, y: 0.14, z: 0.052, w: 0.46, h: 0.36, color: '#8dffa0', bg: '#06200e', k2: 1.6 });
      L.extra('glow', { x: 0, y: 0, z: -3, r: 5, color: 0x30c080, a: 0.25 });
      L.light(3, 3, 5, 0xc0ffe0, 20, 20); L.light(-4, -1, 3, 0x8080ff, 14, 20);
      L.extra('dust', { n: 900, r: 40, color: 0x80ffc0 });
      L.extra('planet', { tex: 'earth', clouds: true, x: -110, y: -50, z: -200, r: 40, gain: 1.3 });
    } else if (look === 'fleet') {
      still(L, [50, 30, 150], [0, 0, -40], 55, 0.35);
      L.extra('planet', { tex: 'earth', clouds: true, x: 0, y: -1500, z: -500, r: 1300, rate: 0.005, gain: 1.1 });
      for (let i = 0; i < 26; i++) {
        const row = Math.floor(i / 6), col = i % 6;
        L.extra('float', { m: 'vogonship', x: (col - 2.5) * 90 + (row % 2) * 45 + r.range(-10, 10), y: row * 14 + r.range(-8, 8), z: -row * 110 + r.range(-15, 15), s: r.range(1, 1.3), ry: 0.5 + r.range(-0.1, 0.1), bob: 2, sway: 0.03, roll: 0.01, shadow: false });
      }
    } else if (look === 'hyper') {
      const at = along(L, 'hyper', 2900); L.amb = 'warp';
      L.extra('hyper', { pts: at.pts(25), r: 75, color: 0x5020c0, color2: 0x1080a0, a: 0.6 });
      L.extra('dust', { n: 1500, r: 70, len: 3100, color: 0xffe080 });
      at.beside(['babelfish'], 60, 48, 60, { s0: 15, s1: 28, pad: 0, ry: PI, keep: true });
      L.view = { pos: [0, 0, 20], at: [0, 0, -100], fov: 65, orbit: 0.1 };
    } else if (look === 'legend') {
      still(L, [0, 14, 190], [0, 0, 0], 55, 0.4);
      L.extra('planet', { tex: 'moon', x: 0, y: 0, z: 0, r: 40, tint: [1.5, 1.0, 0.4], air: 0xffb040, ring: 0xc89848, rate: 0.08, gain: 1.1 });
      L.extra('lattice', { x: 0, y: 0, z: 0, r: 46, color: 0xffc060, a: 1 });
      L.extra('planet', { tex: 'earth', clouds: true, x: -110, y: 30, z: -90, r: 24, tint: [1.6, 0.6, 1.4], air: 0xff60c0 });
      L.extra('planet', { tex: 'mars', x: 105, y: -20, z: -70, r: 20, tint: [0.5, 1.6, 1.4], air: 0x40ffc0, ring: 0x80ffe0 });
      L.extra('planet', { tex: 'moon', x: 60, y: 60, z: -200, r: 30, tint: [0.7, 0.8, 1.8], air: 0x6080ff, build: 0.5 });
      L.extra('dust', { n: 1200, r: 160, color: 0xffd080 });
    } else if (look === 'raid') {
      const at = along(L, 'raid', 2300);
      // the megafreighter runs alongside the whole way
      for (let i = 0; i < 6; i++) { const d = 200 + i * 420, c = at(d); L.put('freighter', c.x + 190, c.z, { y: c.y - 20, s: 2.6, ry: PI, solid: false, shadow: false }); }
      at.beside(['asteroid', 'debris', 'asteroid'], 110, 75, 220, { s0: 1, s1: 3.5, tumble: true, pad: 7 });
      at.beside('warship2', 24, 75, 150, { s0: 1.2, s1: 1.8, ry: 0 });
      L.extra('battle', { near: 80, far: 200, c1: 0x60ff90, c2: 0xff6040, every: 0.3 });
      L.extra('planet', { tex: 'mars', x: -900, y: 200, z: -2600, r: 500, tint: [0.6, 1.3, 1.5], air: 0x40c0ff, ring: 0x90d0ff });
      L.extra('dust', { n: 1500, r: 140, len: 2500, color: 0xa0ffd0 });
    } else {
      const at = along(L, 'war', 1900), end = at(1900);
      L.extra('planet', { tex: 'earth', clouds: true, x: end.x, y: end.y - 60, z: end.z - 650, r: 300, sun: [-0.6, 0.4, 0.7] });
      at.beside(['warship1', 'warship2'], 160, 70, 260, { s0: 0.8, s1: 1.6, ry: PI });
      at.beside(['debris', 'asteroid'], 60, 80, 220, { s0: 1, s1: 3, tumble: true, pad: 7 });
      L.extra('battle', { near: 70, far: 260, c1: 0xff5080, c2: 0x50c0ff, every: 0.12, cease: true });
      L.extra('dust', { n: 1500, r: 140, len: 2100, color: 0xffc0d0 });
      L.extra('beast', { model: 'dog', x: end.x + 20, y: end.y - 110, z: end.z - 300, s: 240, ry: -0.9, when: 'end' });
    }
  },

  sea(L) {
    const len = 2800, at = along(L, 'sea', len); L.amb = 'sea';
    L.water = { y: 0, color: 0x06405a, shallow: 0x20b0b0, wave: 0.6, chop: 1.1 };
    const isles = [[0, -len - 520, 420, 70], [-700, -700, 300, 90], [800, -1500, 380, 120], [-900, -2200, 350, 80], [300, 700, 400, 60]];
    L.height = (x, z) => {
      let h = -30;
      for (const [ix, iz, R, top] of isles) { const k = 1 - Math.hypot(x - ix, z - iz) / R; if (k > -0.2) h = Math.max(h, -30 + (top + 30) * smooth((k + 0.2) / 0.9) * (0.6 + 0.8 * ridge(x * 0.006, z * 0.006, 3, 3))); }
      return h;
    };
    L.terrain = { a: 'sand', b: 'grass', rock: 'cragrock', tintA: [1.5, 1.4, 1.2], tintB: [0.5, 1.3, 0.6], tintR: [1.1, 0.9, 0.75], cx: 0, cz: -len / 2, inner: 1100, innerZ: len / 2 + 1000, size: 3500, n: 220, scale: 3, farAt: 3, mask: (x, z) => smooth((L.height(x, z) - 8) / 10) };
    at.beside('seastack', 46, 70, 260, { y: -2, s0: 1.2, s1: 3.5, pad: 9, tint: [1.15, 1.0, 0.85], keep: true });
    for (let d = 150; d < len; d += 180) { const c = at(d); for (const s of [-1, 1]) L.put('buoy', c.x + s * 48, c.z, { y: 0, s: 1.6, many: true, shadow: false, solid: false, keep: true }); }
    L.scatter('palm', 120, [-300, 300, -len - 800, -len - 250], { s0: 2.5, s1: 4, ghost: true, shadow: false, skip: (x, z) => L.height(x, z) < 3 });
    L.put('domehalf', 0, -len - 480, { y: L.height(0, -len - 480) - 4, s: 4, solid: false }); L.put('domehalf', 0, -len - 480, { y: L.height(0, -len - 480) - 4, s: 4, ry: PI, solid: false });
    L.extra('clouds', { n: 50, y: 350, rise: 150, z0: 300, z1: -len - 800, spread: 1800, s0: 120, s1: 260, a: 0.8 });
  },

  orbit(L) {
    const len = 2700, at = along(L, 'orbit', len); L.amb = 'drive';
    L.height = (x, z) => -120 + (fbm(x * 0.002, z * 0.002, 4, 4) - 0.4) * 160 + ridge(x * 0.0015, z * 0.0015, 9, 3) * 120 * smooth((Math.abs(x) - 200) / 600);
    L.terrain = { a: 'regolith', b: 'regolith2', rock: 'cragrock', far: 'aerialrock', tintA: [0.75, 0.68, 0.64], tintB: [0.6, 0.55, 0.52], tintR: [0.6, 0.52, 0.5], cx: 0, cz: -len / 2, inner: 900, innerZ: len / 2 + 600, size: 3500, n: 200, scale: 6, farAt: 4 };
    at.beside(['debris', 'asteroid'], 50, 80, 280, { s0: 1.5, s1: 4, tumble: true });
    at.beside('missile', 30, 70, 200, { s0: 2, s1: 3, ry: 0 });
    L.extra('dust', { n: 900, r: 200, len: 2900, color: 0xffc0a0 });
  },

  fall(L) {
    const len = 2100, at = along(L, 'fall', len); L.amb = 'flight';
    const floor = -930;
    L.height = (x, z) => floor + (fbm(x * 0.003, z * 0.003, 4, 4) - 0.5) * 60 * smooth((Math.hypot(x - at(len).x, z + len) - 80) / 400) + ridge(x * 0.0015, z * 0.0015, 2, 3) * 300 * smooth((Math.abs(x) - 700) / 900);
    L.terrain = { a: 'regolith', b: 'regolith2', rock: 'cragrock', far: 'aerialrock', tintA: [0.62, 0.58, 0.58], tintB: [0.55, 0.5, 0.5], tintR: [0.6, 0.55, 0.56], cx: 0, cz: -len * 0.7, inner: 900, innerZ: 1400, size: 4000, n: 200, scale: 14, farAt: 0.8 };
    L.extra('clouds', { n: 90, around: at, around0: 120, spread: 600, z0: -150, z1: -len + 500, s0: 50, s1: 130, a: 0.85 });
  },

  ocean(L) {
    const len = 1150, at = along(L, 'ocean', len); L.amb = 'sea';
    L.water = { y: 0, color: 0x053a58, shallow: 0x1a90b0, wave: 0.55, chop: 1 };
    L.height = (x, z) => { const k = smooth((x - 260) / 200) + smooth((-z - len - 250) / 250); return -25 + Math.min(1, k) * (40 + 160 * ridge(x * 0.004, z * 0.004, 5, 4) * Math.min(1, k)); };
    L.terrain = { a: 'sand', b: 'grass', rock: 'cragrock', tintB: [0.6, 1.2, 0.6], cx: 200, cz: -len / 2, inner: 600, innerZ: len / 2 + 600, size: 3000, n: 180, scale: 3, farAt: 3, mask: (x, z) => smooth((L.height(x, z) - 6) / 8) };
    at.beside('seastack', 14, 70, 200, { y: -2, s0: 1, s1: 2.5, pad: 9, keep: true });
    for (let d = 100; d < len; d += 140) { const c = at(d); L.put('buoy', c.x + (d % 280 < 140 ? 38 : -38), c.z, { y: 0, s: 1.2, many: true, shadow: false, solid: false, keep: true }); }
    for (const [x, d] of [[-120, 300], [130, 650], [-150, 950]]) L.put('boat', x, -d, { y: 0.5, s: 3, ry: d, solid: false });
    L.extra('clouds', { n: 40, y: 300, rise: 120, z0: 300, z1: -len - 800, spread: 1500, s0: 120, s1: 240, a: 0.8 });
  },

  tunnel(L, look) {
    const esc = look === 'escape', len = esc ? 4000 : 2700, at = along(L, 'tunnel', len); L.amb = 'drive';
    const R = 24, col = esc ? 0xffa040 : 0x80c0ff;
    L.extra('tube', { pts: at.pts(15, -100, len + 400), r: R, mat: esc ? 'hull2' : 'hull', tint: esc ? 0xd8c8b8 : 0x8894a8, tile: 16, n: 32, lights: col, gap: esc ? 40 : 30, a: 0.8, lit: true });
    for (let d = 0; d < len + 300; d += esc ? 60 : 45) { // ribs
      const c = at(d), n = at(d + 5);
      L.ring(esc ? 'steel' : 'gloss', c.x, c.y, c.z, R - 0.8, esc ? 1.2 : 0.8, { up: true, ry: Math.atan2(n.x - c.x, n.z - c.z), rx: -Math.atan2(n.y - c.y, 5), tint: esc ? 0x806858 : 0xa0a8b8 });
    }
    for (let d = 0; d < len + 200; d += 150) { const c = at(d); L.light(c.x, c.y + 14, c.z, col, esc ? 240 : 160, 120); }
    const end = at(len + 380); L.extra('portal', { x: end.x, y: end.y, z: end.z, r: R, color: col });
  },

  factory(L) {
    const len = 1900, at = along(L, 'factory', len), end = at(len), r = L.r; L.amb = 'hall';
    L.extra('planet', { tex: 'earth', clouds: true, x: end.x + 80, y: end.y + 40, z: end.z - 900, r: 420, build: 0.55, rate: 0.01, gain: 2.2, sun: [-0.6, 0.4, 0.7] });
    L.extra('lattice', { x: end.x + 80, y: end.y + 40, z: end.z - 900, r: 470, color: 0xffc070, a: 1.2 });
    const worlds = [[-420, 80, 400, 160, 'mars', [1, 1, 1], 0.45], [480, -60, 800, 200, 'moon', [0.8, 1.1, 1.6], 0.4], [-520, -100, 1250, 220, 'earth', [1.5, 0.8, 1.2], 0.5], [450, 160, 1550, 140, 'moon', [1.6, 1.3, 0.6], 0.5]];
    for (const [x, y, d, R, tex, tint, build] of worlds) {
      L.extra('planet', { tex, x, y, z: -d, r: R, tint, build, clouds: tex === 'earth', air: 0xc0a080, sun: [-Math.sign(x) * 0.7, 0.4, 0.6] });
      L.extra('lattice', { x, y, z: -d, r: R * 1.12, color: 0x80b0ff, a: 1 });
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + d; L.put('scaffold', x + Math.cos(a) * R * 1.3, -d + Math.sin(a) * R * 1.3, { y, s: R / 30, many: true, shadow: false, solid: false, keep: true }); }
    }
    at.beside('scaffold', 50, 120, 340, { s0: 1.5, s1: 4, pad: 8, keep: true, y: 0 });
    at.beside(['asteroid', 'debris'], 60, 100, 300, { s0: 2, s1: 6, tumble: true, pad: 7 });
    // the far wall of the hollow sphere, pricked with lights
    L.extra('dust', { n: 2500, r: 400, len: 2600, color: 0xffd8a0 });
    for (let i = 0; i < 12; i++) { const d = r.range(0, len), s = i % 2 ? 1 : -1; L.shaft(s * r.range(200, 500), 500, -d, s * r.range(100, 300), -400, -d - 100, 30, 0xffe0b0, 0.05); }
  },

  square(L) {
    const len = 960, at = along(L, 'square', len), r = L.r; L.amb = 'crowd';
    L.height = () => 0;
    L.terrain = { a: 'paving', b: 'cobble', rock: 'sandstone', tintA: [1.3, 1.2, 1.05], tintB: [1.3, 1.2, 1.05], cx: 0, cz: -len / 2, inner: 200, innerZ: len / 2 + 200, size: 1500, n: 80, scale: 2, farAt: 2 };
    const cols = [0xc03030, 0xe0a020, 0x3060c0, 0x30a060, 0xa040c0, 0xe07030, 0xf0f0e0];
    for (let d = -60; d < len + 60; d += 22) for (const s of [-1, 1]) {
      const c = at(d); L.put('arcade', c.x + s * 62, c.z, { y: 0, ry: -s * PI / 2, s: 1.05, many: true, solid: false, keep: true, tint: [1, r.range(0.85, 1), r.range(0.8, 1)] });
      if ((d / 22 | 0) % 2 === 0) L.put('banner', c.x + s * 44, c.z, { y: 0, s: 1.6, ry: s > 0 ? PI : 0, many: true, solid: false, tint: r.pick(cols), keep: true });
    }
    for (let i = 0; i < 70; i++) { const d = r.range(-200, len + 500), c = at(d), s = i % 2 ? 1 : -1; L.put('spire', c.x + s * r.range(110, 500), -d, { y: 0, s: r.range(1, 2.6), many: true, shadow: false, solid: false, keep: true }); }
    for (let i = 0; i < 2600; i++) { const d = r.range(-40, len + 60), c = at(d); L.put('bystander', c.x + r.range(-52, 52), -d, { y: 0, s: r.range(0.9, 1.15), ry: PI + r.range(-0.6, 0.6), many: true, shadow: false, solid: false, tint: r.pick(cols) }); }
    for (let d = 160; d < len - 100; d += 200) { const c = at(d); L.put('fountain', c.x + 30 * (d % 400 < 200 ? 1 : -1), c.z, { y: 0, s: 4, solid: false }); }
    // the great window at the end
    const Z = -len - 110;
    L.box('sandstone', 0, 0, Z - 20, 260, 90, 40, { tint: 0xe8d8c0, tile: 8 });
    L.box('gold', 0, 8, Z + 0.5, 64, 44, 2, { tint: 0xe8b848 });
    L.box('glow', 0, 11, Z + 1.6, 58, 38, 0.4, { tint: 0x806040 });
    for (let i = -3; i <= 3; i++) L.box('gold', i * 8, 11, Z + 2, 0.8, 38, 0.6, { tint: 0xe8b848 });
    for (const s of [-1, 1]) { L.put('spire', s * 70, Z, { y: 0, s: 2.4, solid: false }); for (let i = 0; i < 5; i++) L.cyl('marble', s * (40 + i * 18), 0, Z + 3, 2.5, 60, { n: 16 }); }
    L.box('marble', 0, 60, Z + 3, 250, 5, 10); L.greeble(0, 76, Z, 240, 18, 0, { mat: 'marble', tints: [0xe0d8c8, 0xc8b8a0], s: 8, n: 60 });
    L.extra('streamers', { n: 2200, sx: 70, y0: 4, y1: 60, z0: -len, z1: 20, colors: cols, s: 0.28 });
  },
};
