// Places off the ground: orbits, star charts, weightless cabins and the battlefield.
import { fbm, ridge, smooth } from './util.js';

const PI = Math.PI;
const has = (o, p) => !!o.props?.includes(p);
// A point seen from the origin: bearing (0 ahead, positive to the right) and elevation in degrees.
const dir = (az, el, d = 1000) => { const a = az * PI / 180, e = el * PI / 180; return [Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, -Math.cos(a) * Math.cos(e) * d]; };
const space = (L, amb = 'space') => { L.space = true; L.float = true; L.amb = amb; L.eye = [0, 0, 0]; L.fov = 60; L.area(-5000, 5000, -5000, 5000); };
const see = (L, id, az, el, o = {}, d = 1000) => L.at(id, ...dir(az, el, d), o);
const earth = (L, x, y, z, r, o) => L.extra('planet', { tex: 'earth', clouds: true, x, y, z, r, face: 0.8, ...o });
const jupiter = (L, x, y, z, r, o) => L.extra('planet', { tex: 'jupiter', x, y, z, r, halo: 0xd8a070, gain: 0.8, ...o });

// The review formation: ranks of warships facing -z.
export const FORM = { cols: 100, rows: 20, dx: 150, dz: 190 };

export const SPACE_SETS = {
  stone(L) {
    // The face of the tombstone at an ant's scale. The ant climbs in the plane z = 0.
    L.amb = 'dusk'; L.surface = 'stone'; L.noHero = true;
    L.box('cragrock', 0, -4, -8.2, 60, 80, 16, { tint: [0.12, 0.12, 0.14], tile: 30 });
    L.box('soil', 0, -6, 40, 500, 4, 400, { tile: 24, flat: true, tint: [0.8, 0.7, 0.6] });
    for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1; L.put('blade', s * L.r.range(19, 80), L.r.range(1, 50), { y: -2, s: L.r.range(1.2, 3.5), ry: L.r() * 6, many: true, solid: false }); }
    for (let i = 0; i < 40; i++) { const x = (i % 2 ? 1 : -1) * L.r.range(9, 24); L.put('blade', x, L.r.range(1, 5), { y: -2.5, s: L.r.range(0.2, 0.4), ry: L.r() * 6, many: true, solid: false }); }
    for (let i = 0; i < 30; i++) L.put(i % 2 ? 'rock1' : 'rock3', L.r.range(-50, 50), L.r.range(4, 40), { y: -2, s: L.r.range(0.8, 2.5), ry: i, many: true, solid: false });
    L.light(-20, 40, 25, 0xffb080, 250, 100); L.light(18, 12, 22, 0x90a0ff, 120, 80);
  },

  sky(L) {
    space(L, 'jet'); L.space = false;
    L.extra('cloudsea', { y: -260 }); L.extra('clouds', { n: 40, ring: [500, 2500], y: -240, rise: 80, s0: 120, s1: 260, a: 0.8 });
    L.extra('wing', {});
    see(L, 'clouds', -25, -18); see(L, 'escort', 30, 4, { zoom: 40 }, 260);
    L.extra('escorts', { at: dir(30, 4, 260) });
  },

  orrery(L, o) {
    space(L, 'hum'); L.fov = 60;
    const k = o.look || o.kind;
    L.extra('orrery', { kind: k, x: 0, y: k === 'spiral' || k === 'snow' ? 0 : -20, z: k === 'spiral' || k === 'snow' ? 0 : -160 });
    L.noHero = true;
    if (k === 'radar') {
      see(L, 'world', -40, 18, { star: 0x80c0ff, big: 2, ring: true }); see(L, 'ark', 35, 22, {}, 300); L.extra('ark', { at: dir(35, 22, 300) });
      see(L, 'refuge', 20, -22, { star: 0xffb070, big: 1.5, ring: true }, 400);
    } else if (k === 'truescale') {
      L.at('sun', 0, -20, -160); see(L, 'void', 50, 15); see(L, 'kuiper', -60, -8, { star: 0x90c0ff, ring: true });
    } else L.cam('rig', [0, 95, 110], [0, 0, 0], 50);
  },

  stars(L, o) {
    space(L); L.noHero = true;
    const k = o.look || o.kind;
    if (k === 'scope') { earth(L, -600, -1500, -900, 1300); L.extra('scope', {}); L.cam('rig', [26, 10, 30], [0, 0, -4], 50); see(L, 'aim', -10, 12, { star: 0xffe0b0, big: 2, triple: true }); }
    else if (k === 'brush' || k === 'probes') {
      L.fov = 55; const c = dir(15, 8, 1000);
      L.extra('brush', { at: c, probes: k === 'probes' });
      see(L, 'smudge', 15, 8, { zoom: 30 }); see(L, 'count', 15, 8, { zoom: 14, hold: 2 });
      see(L, 'fleet', 15, 8, { zoom: 30 }); see(L, 'probes', 21, 9, { zoom: 16, hold: 1.6 });
    } else if (k === 'pick') {
      see(L, 'near', -35, 10, { star: 0x90c8ff, big: 2.5, ring: true }); see(L, 'mid', 30, 25, { star: 0xfff0d0, big: 1.8, ring: true }); see(L, 'target', 10, -12, { star: 0xff9060, big: 1.4, ring: true, zoom: 30 });
      L.extra('chart', {});
    } else if (k === 'spell') { L.extra('spell', {}); L.cam('rig', [0, 0, 60], [0, 0, 0], 50); }
    else if (k === 'voyage') {
      see(L, 'home', -70, -5, { star: 0xffd8a0, big: 3 }); see(L, 'decoy', 40, 20, { star: 0x90ffc0, big: 1.6, ring: true }); see(L, 'cygnus', 5, 5, { star: 0xc0d8ff, big: 1.6, ring: true, zoom: 35 });
      [[-60, -30, -200], [90, 20, -320], [-150, 40, -420], [40, -60, -500]].forEach(([x, y, z], i) => L.extra('ship', { m: 1 + (i % 3), x, y, z, s: 1.5, yaw: PI + 0.1, lit: 0.5 }));
      L.extra('chart', {});
    }
  },

  sun(L) {
    space(L); L.noHero = true;
    L.extra('sun', { x: 0, y: 0, z: -1500, r: 500 }); earth(L, 260, -120, 300, 60);
    L.extra('broadcast', { from: [230, -105, 260], to: [0, 0, -1500] });
    L.cam('rig', [420, 40, 520], [0, 0, -1200], 55);
  },

  mercury(L) {
    L.amb = 'space'; L.noHero = true; L.area(-50, 50, -50, 50);
    L.height = (x, z) => { const d = Math.hypot(x, z + 400); let h = (fbm(x * 0.01, z * 0.01, 5, 4) - 0.5) * 30 + ridge(x * 0.004, z * 0.004, 2, 3) * 40 * smooth((d - 150) / 300); return h * smooth((d - 40) / 80); };
    L.terrain = { a: 'regolith', b: 'cracked', rock: 'cragrock', far: 'aerialrock', tintA: [0.6, 0.55, 0.5], tintB: [0.55, 0.5, 0.45], tintR: [0.45, 0.42, 0.4], cx: 0, cz: -300, inner: 300, n: 200, scale: 4, size: 2500, farAt: 4 };
    L.extra('blast', { x: 0, y: 0, z: -400 });
    L.put('pylon', 0, -400, { s: 4, y: 0, solid: false }); for (let i = 0; i < 6; i++) L.put('pylon', Math.sin(i) * 60, -400 + Math.cos(i) * 60, { s: 1.5, solid: false });
    L.scatter(['rock1', 'rock2', 'rock4'], 60, [-300, 300, -600, -100], { s0: 2, s1: 7, ghost: true, tint: [0.7, 0.7, 0.7] });
    L.cam('rig', [120, 70, 0], [0, 40, -400], 55);
  },

  orbit(L) { space(L); earth(L, -800, -2500, -2600, 2400); },
  ascent(L) {
    space(L, 'jet'); L.extra('cloudsea', { y: -150 }); L.extra('clouds', { n: 70, y: -100, rise: 350, z0: 200, z1: -1800, spread: 1200, s0: 100, s1: 240, a: 0.85 });
    earth(L, 0, -4200, -3000, 3600); L.extras.at(-1).tag = 'orbit';
  },
  elevator(L) {
    space(L, 'hum'); L.noHero = true;
    L.extra('cloudsea', { y: -200 }); L.extra('clouds', { n: 40, ring: [100, 1500], y: -150, rise: 500, s0: 80, s1: 200, a: 0.85 });
    earth(L, 0, -4300, -600, 3600); L.extras.at(-1).tag = 'orbit';
    L.extra('lift', {}); L.cam('rig', [22, 4, 26], [0, 2, 0], 55);
  },
  station(L) {
    space(L); L.eva = { r: 160, k: 2.2 };
    earth(L, -300, -2300, -1600, 2200, { face: 0.5 });
    L.extra('spin', { m: 'station', x: -60, y: 0, z: -60, s: 1.5, rx: 0.5, rz: 0.3, rate: 0.05 }); L.balls = [{ x: -60, y: 0, z: -60, r: 40 }];
    L.put('cargo', 6, 14, { y: -2, s: 4, solid: false }); L.put('greeble', 6, 14, { y: 2, s: 2, solid: false });
    L.start(0, 0, [-60, -60], 0);
    L.at('vantage', 50, 15, -50, { reach: 8, auto: true });
    L.at('group', 40, 12, -170, { aim: true }); L.extra('group', { x: 40, y: 12, z: -170 });
    L.at('home', 4, 0, 4, { reach: 8, auto: true });
  },
  mind(L) {
    space(L, 'mind'); L.eva = { r: 90, k: 1.6 }; L.extra('neurons', { r: 80 });
    L.start(0, 60, [0, 0], 0); L.at('neurons', -20, 8, 10, { reach: 8, auto: true }); L.at('spark', 25, -5, -40, { reach: 8 });
  },

  jupiter(L, o) {
    space(L);
    if (o.kind === 'escape') jupiter(L, -2600, -1500, -2400, 2200, { face: 0.3, storms: 1 });
    else if (o.kind === 'launch') jupiter(L, 1500, 1300, -4500, 1500, { face: 0.2 });
    else jupiter(L, -1700, -900, -3800, 1600, { side: -1, gain: 0.75, face: 0.25, storms: 0.6 });
  },
  neptune(L) { space(L); L.extra('planet', { tex: 'neptune', x: 2200, y: -600, z: -3500, r: 1300, halo: 0x4070ff }); L.extra('nebula', { color: 0x6080c0, n: 60, z0: -800, z1: -4800, spread: 700, a: 0.12 }); },

  deep(L, o) {
    space(L); L.noHero = true;
    if (o.look === 'insight') { L.extra('insight', {}); L.cam('rig', [0, 0, 0], [0, 10, -100], 60); }
    else if (has(o, 'lenses')) { L.extra('lenses', {}); for (let i = 0; i < 30; i++) L.put(i % 2 ? 'asteroid' : 'asteroid2', L.r.range(-500, 500), L.r.range(-900, 100), { y: L.r.range(-200, 200), s: L.r.range(3, 14), ry: i, many: true, solid: false, shadow: false }); L.cam('rig', [90, 40, 120], [0, 0, -150], 55); }
    else if (has(o, 'five')) { L.extra('five', { lock: o.look === 'targets' }); L.cam('rig', [60, 50, 230], [0, 0, -300], 55); }
  },

  fleet(L, o, b) {
    space(L, 'battle'); L.noHero = true;
    const n = b.ch?.n || 0;
    if (n < 24 && b.ci >= 0) L.amb = 'space';
    jupiter(L, 2600, 500, 5000, 450);
    if (o.look === 'claw') { L.cam('rig', [9, 3, 7], [0, 0, 0], 45); }
    else if (o.look === 'vectors') { L.cam('rig', [300, 420, 150], [0, 0, -650], 55); }
    else if (o.kind === 'track1') {
      L.eye = [-330, 110, 60]; L.fov = 60;
      L.at('frag', -900, 200, -1500, { move: [[-1100, 260, -1700], [-500, 180, -900]], hold: 1.6, drop: true });
      L.at('turn', -500, 180, -900, { move: [[-500, 180, -900], [-500, 60, -300], [-300, 0, -300]], hold: 1.6, drop: true });
      L.at('hit', -150, 0, -300, { hold: 1.2 });
    } else if (o.kind === 'aftermath') {
      L.eye = [0, 0, 0]; L.fov = 60;
      see(L, 'cloud', 0, 0, {}, 1500); see(L, 'away', -75, 12, { star: 0x90c0ff, big: 2, twin: true, zoom: 30 });
      see(L, 'sunward', 20, 5, { move: [dir(20, 5, 1200), dir(60, 10, 1200)], drop: true, hold: 1.4 });
    }
  },
  title(L) { space(L); L.noHero = true; jupiter(L, 700, -300, -3400, 1500, { side: -1, face: 0.35, gain: 0.6 }); },

  sphere(L, o, b) {
    const big = has(o, 'assembly'), R = big ? 40 : 11, open = has(o, 'stars'), dim = has(o, 'dim');
    L.float = true; L.indoor = true; L.amb = 'hum'; L.eva = { r: R - 1.2, k: big ? 2 : 0.8 }; L.area(-R, R, -R, R); L.shellR = R;
    L.extra('cabin', { r: R, open, dim, glass: has(o, 'glass') });
    if (!big && b.ch?.n < 26) { jupiter(L, -1500, -500, -2400, 700); L.extras.at(-1).tag = open ? undefined : 'dissolve'; }
    const c = dim ? 0x7080c0 : 0xd8e8ff;
    L.light(0, R * 0.5, 0, c, big ? 900 : 30, R * 2.5); L.light(R * 0.4, -R * 0.3, R * 0.4, 0x80b0ff, big ? 400 : 12, R * 2);
    L.start(0, big ? 30 : 7, [0, 0], 0);
    const P = (id, x, y, z, kind, color = 0x60b0ff) => { L.extra('panel', { x, y, z, w: 2.6, h: 1.6, ry: Math.atan2(-x, -z), color, kind, id }); L.at(id, x, y, z, { reach: 4 }); };
    if (big) {
      L.extra('assembly', { r: R }); L.at('hall', 0, 0, 8, { reach: 6, auto: true }); L.at('captains', 0, 0, -6, { reach: 7 });
      L.spot('dongfang', 0, -10, [0, 0], { y: -1 }); L.spot('captain', -3, -10.5, [0, 0], { y: -0.5 }); L.spot('levine', 3, -10.5, [0, 0], { y: -0.8 });
      L.extraCast = ['commander', 'colonel']; L.spot('commander', -6, -9.5, [0, 0], { y: 0, ghost: 0.6 }); L.spot('colonel', 6, -9.5, [0, 0], { y: 0.2, ghost: 0.6 });
      return;
    }
    if (b.mode === 'eva') {
      if (has(o, 'holo')) {
        L.extra('mirror', { shape: 'drop', x: 0, y: 0.5, z: -2, r: 1.75, holo: true, id: 'drop' }); L.at('holo', 0, 0.5, -2, { reach: 5 });
        L.spot('xizi', -3.4, 0.5, [0, -2], { y: -1.4 }); L.spot('captain', 5, 2, [0, 0], { y: 0 });
      } else if (dim) {
        L.spot('lanxi', -4, 2, [0, 6], { y: -1 }); L.spot('dongfang', 1.5, 5.5, [0, 0], { y: -1.2, follow: true });
        P('shadow', 6, 3, -5, 0, 0xa060c0); P('call', -5, -2, -6, 3, 0xc08060);
      } else if (has(o, 'glass')) {
        L.start(0, 9, [0, 0], 0); L.at('door', 0, 0, -1, { reach: 3.5, auto: true }); L.spot('beihai', 0, -5, [0, 0], { y: -1.2 });
        L.extra('panel', { x: 0, y: 0.2, z: -4, w: 1.2, h: 0.7, ry: PI, color: 0xff4030, kind: 4 });
      } else {
        P('chart', -6, 1, -3, 1); P('helm', 6, 0, -3, 4, 0xffa050); P('stars', 0, 4, -6, 2, 0xc0d0ff);
        L.put('notebook', 2.5, 3, { y: -1.5, s: 2, rx: 0.6, ry: 0.5, tag: 'sway', solid: false }); L.at('notebook', 2.5, -1.5, 3, { reach: 3 });
        L.spot('dongfang', -2, 2.5, [0, 7], { y: -1.2, follow: true });
      }
    } else if (b.mode === 'rig') {
      L.extra('panel', { x: 0, y: 0.3, z: -3, w: 3.4, h: 2, ry: 0, color: 0x60b0ff, kind: 4, id: 'helm' }); L.extra('panel', { x: -3, y: 0.5, z: -2, w: 2, h: 1.4, ry: 0.7, color: 0x60b0ff, kind: 1 });
      L.spot('hero', 1.2, -1.4, [0, -3], { y: -1.3 }); L.extraCast = ['dongfang']; L.spot('dongfang', 2.8, 0.2, [1.2, -1.4], { y: -1.2 }); L.cam('rig', [-2.2, 1.0, 3.2], [1.0, 0.2, -2], 55);
    } else {
      const g = has(o, 'glass');
      L.spot('hero', g ? 0 : -1.1, g ? -4.4 : 0, g ? [0, 0] : [1.1, 0], { y: -1.2 }); L.spot('dongfang', g ? 0.8 : 1.1, g ? -1.4 : 0, g ? [0, -5] : [-1.1, 0], { y: -1.2 });
      L.spot('levine', 0.3, 1.8, [-1.1, 0], { y: -1.3 });
      if (b.ch.n === 21) { L.extraCast = ['commander']; L.spot('commander', 0, -2.4, [0, 0], { y: -1, ghost: 0.75 }); }
    }
  },

  mantis(L, o, b) {
    const w = 12, h = 9, d = 14;
    L.float = true; L.indoor = true; L.amb = 'hum'; L.eva = { box: [w / 2 - 0.8, h / 2 - 0.8, d / 2 - 0.8], k: 0.6 }; L.area(-w / 2, w / 2, -d / 2, d / 2);
    L.box('hull', 0, -h / 2, 0, w, h, d, { open: true, tint: 0x8a8478, tile: 2.5 });
    for (let z = -6; z <= 6; z += 3) { for (const s of [-1, 1]) { L.box('metal', s * (w / 2 - 0.2), -h / 2, z, 0.4, h, 0.4, { tint: 0xb08a30 }); L.box('metal', 0, s * (h / 2 - 0.2) - 0.2, z, w, 0.4, 0.4, { tint: 0xb08a30 }); } }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) L.put('pipes', s * (w / 2 - 0.05), -4 + i * 4, { y: 2.5 - (i % 2) * 5, ry: -s * PI / 2, solid: false });
      L.box('glow', s * (w / 2 - 0.45), 3.6, 0, 0.1, 0.1, 12, { tint: [0.8, 0.7, 0.5] });
      L.put('greeble', s * 4.5, -5.5, { y: -4.5, solid: false }); L.put('cargo', s * 4.8, 5.5, { y: -4.5, solid: false }); L.put('wallbox', s * 5.95, 1.5, { y: 0, ry: -s * PI / 2, solid: false });
      L.decal('hazard', s * 5.98, -1, -1.5, 2, -s * PI / 2, { a: 0.7 }); L.decal('warning', s * 5.98, 1, 4.5, 1, -s * PI / 2); L.decal('grime', s * 5.98, 0, -4, 3, -s * PI / 2, { a: 0.6 });
      L.light(s * 4, 3, 2, 0xffe0c0, 16, 14);
    }
    L.light(0, -3, -3, 0x80a0ff, 16, 14); L.light(0, 3, -5, 0xffe0c0, 16, 14);
    L.put('claw', 0, has(o, 'late') ? -5.2 : -3.6, { y: 0, solid: false });
    L.extra('mirror', { shape: 'drop', x: 0, y: 0, z: -1, r: 1.75, id: 'drop', yaw: 0.9 }); L.balls = [{ x: 0, y: 0, z: -1, r: 1.5 }];
    L.start(-1.5, 5.5, [0, -1], 0.5);
    L.at('touch', 1.0, 0, -0.2, { reach: 4, work: 1 }); L.at('claw', -1.2, 0.5, -3.6, { reach: 4 }); L.at('pick', 0.5, 0.3, -0.6, { reach: 4, work: 0.8 });
    L.spot('xizi', -2.8, 0.6, [0, -1], { y: -1.2 }); L.spot('colonel', 3.0, -1.2, [0, -1], { y: -1 }); L.spot('officer3', 2.6, 2.6, [0, -1], { y: -1.8 });
    L.spot('hero', -1.6, 2.4, [0, -1], { y: -1.3 });
    if (b.mode === 'rig') { L.noHero = true; L.extraCast = ['xizi', 'colonel']; L.cam('rig', [-0.5, 1.2, 5.2], [0, 0, -1], 50); }
  },
};
