// Where the bridge was: a wet street between warehouses that runs straight off into black water.
import { rng, clamp } from '../../core/util.js';
import { model, THREE, PI, H, glow, light, glows, mesh } from './build.js';
import { mistMat } from './shaders.js';
import * as A from './arch.js';
import * as K from './works.js';
import { N, S, E, collide, lampAt, spot } from './kit.js';

const M = K.M, LAMP = K.LAMP;
const EDGE = 14, WATER = -1.8, FAR = 62, HALF = 6.5, BACK = -48;
// Frontage: [side, z0, z1, setback, height, kind]
const LOTS = [[-1, -60, -40, 0, 18, 'shed'], [-1, -40, -22, 0.6, 24, 'store'], [-1, -22, -6, 0, 16, 'shed'], [-1, -6, 11, 1.5, 20, 'store'],
  [1, -60, -44, 0.5, 22, 'store'], [1, -44, -26, 0, 15, 'shed'], [1, -26, -12, 1, 26, 'store'], [1, -12, 6, 0, 18, 'shed']];
const LAMPS = [[-1, -46], [1, -36], [-1, -27], [1, -17], [-1, -10], [1, -2]];
const faceX = (s, z) => { const l = LOTS.find(q => q[0] === s && z >= q[1] && z < q[2]); return s * (HALF + (l ? l[3] : 0)); };

export default function canalEnd(k) {
  const r = rng(404);
  k.vary({ look: 'night', amb: 'river', mats: ['stone', 'brickDark', 'brick', 'concrete', 'iron', 'rust', 'wood', 'asphalt'],
    lookOpts: { fog: 0.024, fogH: 0.035, fogCol: [0.032, 0.038, 0.024], fogMax: 0.96, skyHor: [0.032, 0.038, 0.024], skyTop: [0.01, 0.012, 0.008], skyGlow: [0.05, 0.048, 0.02],
      amb: [0.055, 0.065, 0.045], gnd: [0.03, 0.032, 0.02], sunI: 0.3, sun: [50, 20], sunCol: [0.8, 0.88, 0.6], haze: 1.0, vol: 0.8, wet: 1,
      lampCast: 0.6, lampCol: [1, 0.88, 0.5], shadow: [0.9, 1.1, 0.92], mid: [1.0, 1.1, 0.8], high: [1.03, 1.06, 0.86], olive: 0.8, meter: 0.014, con: 1.16, rim: [0.09, 0.11, 0.08], fill: [0.065, 0.07, 0.055], neglect: 0.9 },
    env: { ground: 0 } });

  for (const [s, z0, z1, back, h] of LOTS) collide(k, s * (HALF + back + 5), 0, (z0 + z1) / 2, 10, h, z1 - z0, { cam: true });
  k.block(0, 0, EDGE - 0.6, 30, 2, 0.4); // the stanchions
  for (const s of [-1, 1]) k.floor(Math.min(s * 5.1, s * 9), -70, Math.max(s * 5.1, s * 9), s < 0 ? 11 : 6, null, { y: 0.12, cam: false });
  for (const s of [-1, 1]) { collide(k, s * 5.6, 0, EDGE - 0.5, 1.6, 5, 1.8, { cam: true }); k.block(s * 7.5, 0, 10, 0.4, 2, 9); }
  k.block(-5.6, 0, -30, 1.4, 1.5, 3); k.block(5.7, 0, -8, 1.2, 1.2, 2.4);

  const B = [];
  for (let i = 0; i < 14; i++) B.push({ x: -130 + i * 20, z: FAR + 16 + r() * 25, w: 18, d: 18, h: r.range(18, 55), yaw: N, style: r.pick(['industrial', 'warehouse', 'chimney', 'gothic', 'tenement']), solid: false, fixed: true, lit: 0.2, seed: r.int(1, 1e5) });
  for (let i = 0; i < 8; i++) B.push({ x: -70 + i * 20, z: -85 - r() * 30, w: 18, d: 18, h: r.range(25, 70), style: r.pick(['warehouse', 'tenement', 'deco', 'industrial', 'office']), solid: false, fixed: true, lit: 0.3, seed: r.int(1, 1e5) });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.push({ x: s * (40 + r() * 10), z: -50 + i * 22, w: 18, d: 18, h: r.range(25, 45), yaw: -s * H, style: r.pick(['industrial', 'warehouse', 'chimney']), solid: false, fixed: true, lit: 0.15, seed: r.int(1, 1e5) });
  k.city({ seed: 404, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: false } });
  k.world.ground = 0;
  k.water('canal', 0, WATER, (EDGE + FAR) / 2, 320, FAR - EDGE, { agitation: 0.35 });

  k.thing('car', { at: [-1.6, 0, 4], yaw: 0.12, solid: [1.9, 1.6, 4.8], lift: 1, size: 2.4 }, t => t.car('police', 0, 0, 0, { y: 0, beam: true, beacon: 0 }));
  k.thing('boat', { at: [12.5, WATER - 0.12, EDGE + 3.3], yaw: 1.5, bob: 0.04, lift: 0.4, size: 1.8 }, t => t.car('boat', 0, 0, 0, { y: 0, color: 0x4e1a14, color2: 0x7a5e40 }));
  k.car('truck', 4.6, -38, N, { variant: 'van', color: 0x2e3a30 });

  model(k, street, { seed: 21 });
  model(k, (m, c) => {
    const key = light(c, { pos: [0, 3, 0], color: 0xe8e0c0, intensity: 3.5, range: 8, haze: 0, priority: 2, cast: false });
    return { update() { const me = c.game.me; if (me) key.set({ pos: [me.p[0] + 1.5, 3.4, me.p[2] + 1.5] }); } };
  });

  LAMPS.forEach(([s, z], i) => lampAt(k, faceX(s, z) - s * 1.3, 4.0, z, 42, { range: 20, color: LAMP, haze: 1, flicker: i === 2 ? 0.25 : 0 }));
  lampAt(k, 5.6, 6.2, EDGE - 1.6, 60, { range: 24, color: LAMP, haze: 1.1 }); lampAt(k, -5.6, 6.2, EDGE - 1.6, 45, { range: 22, color: LAMP, haze: 1.1 });
  lampAt(k, 14, 1.2, EDGE + 2.5, 16, { range: 12, color: LAMP, haze: 0.8 });
  spot(k, [2, 12, -30], [0, 0, 8], 500, { range: 60, angle: 0.3, color: 0xd0d0a0, vol: 0.8, cast: false, shadow: true, priority: 2 });
  lampAt(k, 0, 8, FAR - 4, 200, { range: 50, color: 0xc8c890, haze: 1.3 });

  k.sign('BRIDGE OUT', -3.2, 1.25, EDGE - 1.32, N, { h: 0.4, w: 1.5, fg: '#1a1610', bg: '#b89a48' });
  k.emit('steam', -5.2, 0.1, -3, { size: 0.8, rate: 0.35 }); k.emit('steam', 5.4, 0.1, -24, { size: 0.8, rate: 0.35 });
  k.emit('mist', 0, WATER + 1, 36, { size: [50, 2, 30], rate: 0.6 });
  k.emit('pour', -14, -0.4, EDGE + 0.8, { size: 0.5, dir: [0, 0, 1] });
  for (let i = 0; i < 22; i++) k.decal(r.pick(['puddle', 'puddle', 'puddle', 'oil', 'crack', 'manhole', 'papers']), r.range(-5, 5), 0.01, r.range(BACK, 12), r.range(1.2, 3.2), { rot: r() * 6 });
  for (const [s, z0, z1, back] of LOTS) for (let j = 0; j < 3; j++) k.decal(r.pick(['leak', 'grime', 'poster', 'soot', 'scrawl']), s * (HALF + back - 0.03), r.range(1.5, 3.5), r.range(z0 + 2, z1 - 2), r.range(1.5, 2.6), { n: [-s, 0, 0] });
  k.clutter('alley', -6.4, -20, -5.4, -8, { density: 0.8, avoid: [] }); k.clutter('alley', 5.4, -34, 6.4, -27, { density: 0.8, seed: 3, avoid: [] }); k.clutter('derelict', 6.6, -24, 7.4, -14, { density: 0.6, seed: 5, avoid: [] });

  k.area(-8, BACK, 8, EDGE); k.bounds = [-30, -5, -60, 30, 40, 60];
  k.mark('start', -3.1, 4.6, S); k.mark('b1', -0.1, 4.2, S); k.mark('s1', 0.2, 2.6, S); k.mark('brink', 0.8, 12, S); k.mark('brink2', -0.8, 12.2, S);
  k.mark('run1', 2, -12, N); k.mark('run2', 1.5, -30, N); k.mark('catch', 1.5, -16, N); k.mark('dock', 6.5, 12, E);
  k.shot('main', [4.5, 0.9, EDGE + 13], [-0.8, 1.6, 6], { to: [3.4, 1.1, EDGE + 10], dur: 7, fov: 44 });
}

function street(m, c) {
  const r = m.r, G = [];
  m.span(['asphalt', { color: 0x34342e, wet: 1 }], -80, -4, -90, 80, 0, EDGE, { bevel: 0 });
  // kerbs and pavement
  for (const s of [-1, 1]) { const z1 = s < 0 ? 11 : 6; m.span(['paving', { color: 0x55544a, wet: 0.9 }], s * 5.2, 0, -70, s * 9, 0.12, z1, { bevel: 0 }); m.span(M.stone, s * 5.1, 0, -70, s * 5.35, 0.13, z1, { bevel: 0.02 }); }
  // tram rails that run off the end
  for (const x of [-1.9, -0.5, 1.6, 3.0]) m.box(['steel', { color: 0x6a6a64, rough: 0.35 }], 0.07, 0.02, 80, x, 0.008, EDGE - 40, { bevel: 0 });
  for (const [x, d] of [[-1.9, 1.6], [-0.5, 0.9], [1.6, 2.2], [3.0, 1.2]]) m.beam(M.rust, [x, 0, EDGE], [x + 0.1, -0.5 - d * 0.2, EDGE + d], 0.07, 0.12, { bevel: 0 });

  for (const l of LOTS) lot(m, l, r);
  for (const [s, z] of LAMPS) { const x = faceX(s, z); m.wall(x, z, -s * H, () => K.gooseneck(m, 0, 4.2, 1.1, { r: 0.38 })); G.push([x - s * 1.1, 4.2, z, 2.8, LAMP, 0.45]); }
  // close the street behind
  m.b(M.brick, 40, 22, 10, 0, 0, -66, { bevel: 0 });
  m.at(0, 0, -61, 0, () => { A.archWall(m, M.stone, 16, 10, 8, 7, 2, { rise: 3, z: 1 }); m.quad(M.dark, 8, 7, 0, 3.5, 0.05); A.archRing(m, M.trim, 8, 7, 0.6, 0.4, { rise: 3, z: 2.1 }); });
  G.push([0, 6.5, -58.5, 3, LAMP, 0.5]);
  // a covered way across the street
  m.at(0, 9, -33, 0, () => { m.box(M.corr, 16, 3, 3, 0, 1.5, 0); m.ext(M.rust, [[-1.8, 3], [1.8, 3], [0, 4]], 16, 0, 0, 0, { ry: H }); for (const z of [-1.4, 1.4]) A.truss(m, M.iron, 15, 1.2, 0, -1.2, z); for (let x = -5; x <= 5; x += 2.5) m.noShadow(() => m.quad(x === 0 ? glow(0xd8a050, 0.6) : 0x0a0a0a, 1.4, 1.2, x, 1.6, 1.52)); });
  for (const z of [-44, -20, -4]) K.wires(m, [-7, 9, z], [7, 10, z + 3], 3, 1.1);
  // clutter by the walls
  A.crate(m, 1.1, -5.8, 0.12, -30.8, 0.2); A.crate(m, 1.0, -5.8, 0.12, -29.4, -0.1); A.crate(m, 0.8, -5.9, 1.22, -30.5, 0.5);
  for (let i = 0; i < 3; i++) A.drum(m, 5.9, 0.12, -8.8 + i * 0.7, i % 2 ? M.rust : M.paint);
  for (const [x, z] of [[-5.2, -3], [5.4, -24]]) { m.box(M.dark, 0.8, 0.02, 1.2, x, 0.13, z, { bevel: 0 }); for (let i = -3; i <= 3; i++) m.box(M.iron, 0.8, 0.03, 0.05, x, 0.14, z + i * 0.16, { bevel: 0 }); }

  // ---- the end of the road
  m.span(M.stone, -160, -5, EDGE - 0.8, 160, 0.06, EDGE + 0.15, { bevel: 0.03 });
  for (const s of [-1, 1]) {
    // abutments of the vanished bridge
    m.at(s * 5.6, 0, EDGE - 0.5, 0, () => {
      m.b(M.stone, 1.6, 1.2, 1.8); m.b(M.stone, 1.2, 3.4, 1.3, 0, 1.2, 0); m.b(M.trim, 1.5, 0.35, 1.6, 0, 4.6, 0); m.b(M.trim, 1.75, 0.2, 1.95, 0, 1.2, 0);
      m.b(M.stone, 0.8, 0.6, 0.8, 0, 4.95, 0); A.streetLamp(m, 0, 5.5, 0, 1.4, { col: LAMP });
      for (let y = 1.8; y < 4.4; y += 0.8) m.b(M.trim, 1.28, 0.12, 1.38, 0, y, 0, { bevel: 0 });
    });
    G.push([s * 5.6, 6.8, EDGE - 0.5, 3.2, LAMP, 0.5]);
    // the stub of an arch, sheared off
    m.at(s * 3.2, -5, EDGE, -H, () => A.brokenArch(m, M.stone, 30, 1.2, 3.4, 4.95, 3.2, s < 0 ? 0.16 : 0.1, { pier: 1, lean: 1.2 }));
    K.quayRail(m, [[s * 6.4, EDGE - 0.3], [s * 30, EDGE - 0.3]], 0.05);
    K.quayRail(m, [[s * 7.4, EDGE - 0.3], [s * 7.4, s < 0 ? 11 : 6]], 0);
    // torn girders
    for (let i = 0; i < 3; i++) m.beam(M.rust, [s * (1 + i * 1.5), -0.4, EDGE], [s * (1.2 + i * 1.6), -0.8 - r() * 1.2, EDGE + 2 + r() * 3], 0.25, 0.4, { bevel: 0 });
  }
  // stanchions and a striped bar
  for (let x = -4.5; x <= 4.5; x += 1.5) { A.bollard(m, x, 0, EDGE - 0.7, 1.15, M.iron); if (x < 4.5) m.cable(M.iron, [x, 0.8, EDGE - 0.7], [x + 1.5, 0.8, EDGE - 0.7], 0.25, 0.025, 6); }
  m.at(-3.2, 0, EDGE - 1.25, 0, () => { for (const s of [-0.9, 0.9]) { m.beam(M.wood, [s, 0, -0.35], [s, 1.1, 0], 0.07); m.beam(M.wood, [s, 0, 0.35], [s, 1.1, 0], 0.07); m.b(M.wood, 0.06, 0.5, 0.06, s * 0.7, 1.0, 0); } for (let i = 0; i < 8; i++) m.box(i % 2 ? 0x8a2a1c : 0xb8b0a0, 0.28, 0.25, 0.04, -0.98 + i * 0.28, 0.85, 0, { bevel: 0 }); m.box(M.wood, 1.6, 0.48, 0.05, 0, 1.25, -0.03); m.noShadow(() => m.ball(glow(0xff5020, 4), 0.08, 0.95, 1.2, 0, { seg: 8 })); });
  G.push([-2.25, 1.2, EDGE - 1.25, 1.2, 0xff5020, 0.5]);

  // landing and steps down to the boat
  for (let i = 0; i < 7; i++) m.span(M.stone, 7.4 + i * 0.45, -5, EDGE + 0.1, 7.85 + i * 0.45, -0.2 - i * 0.2, EDGE + 1.7, { bevel: 0 });
  m.span(M.wood, 10.5, WATER + 0.25, EDGE + 0.1, 15, WATER + 0.4, EDGE + 2.2);
  for (const x of [10.6, 12.8, 14.9]) A.piling(m, x, WATER - 2, EDGE + 2.2, 3.6, 0.16, M.wood);
  m.cable(0x5a4a34, [12.8, WATER + 1.3, EDGE + 2.2], [14.2, WATER + 0.4, EDGE + 3.3], 0.2, 0.02);
  for (let i = 0; i < 10; i++) { const x = (i < 5 ? -1 : 1) * (16 + (i % 5) * 5 + r() * 2); A.piling(m, x, WATER - 2, EDGE + 2 + r() * 5, 3 + r() * 2, 0.22, M.wood); }
  m.cyl(M.rust, 0.5, 1.2, -14, -0.3, EDGE + 0.4, { axis: 'z', seg: 14 });
  // warehouses along the quay either side
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (26 + i * 18), h = 12 + r() * 12; m.at(x, 0, EDGE - 4 - r() * 3, 0, () => { m.b(i % 2 ? M.brick : M.brick2, 17, h, 14, 0, 0, -7, { bevel: 0 }); m.mould(M.trim, A.PROF.cornice(0.8, 0.6), -8.5, 8.5, h, 0, { caps: false }); for (let f = 0; f * 4 + 6 < h; f++) for (let j = -2; j <= 2; j++) m.noShadow(() => m.quad(r() < 0.12 ? glow(0xd8a050, 0.6) : 0x0a0a0a, 1.6, 2.2, j * 3.2, 3 + f * 4, 0.03)); }); if (i < 2) G.push([x, 5, EDGE - 3, 3, LAMP, 0.4]); }
  G.push([14.9, WATER + 3.0, EDGE + 2.2, 2, LAMP, 0.4]); m.cyl(M.iron, 0.05, 3, 14.9, WATER + 0.4, EDGE + 2.0, { seg: 8 }); A.globe(m, 14.9, WATER + 3.3 - 0.4, EDGE + 2.0, 0.16, { col: LAMP });

  // what is left in midstream, and the far bank
  for (const [x, z, h] of [[-1, 34, 3.5], [1.5, 48, 5]]) {
    m.ext(M.stone, [[-5, -1.6], [5, -1.6], [6.5, 0], [5, 1.6], [-5, 1.6], [-6.5, 0]], h + 3, x, -5, z, { up: true });
    m.at(x, -5, z, H, () => { A.brokenArch(m, M.stone, 16, h + 0.5, 2.5, h + 4.5, 6, 0.25, { pier: 1 }); m.at(0, 0, 0, PI, () => A.brokenArch(m, M.stone, 16, h + 0.5, 2.5, h + 4.5, 6, 0.18, { pier: 1 })); });
    m.noShadow(() => m.ball(glow(0xff4020, 5), 0.2, x, h, z - 1.5)); G.push([x, h, z - 1.6, 2.5, 0xff4020, 0.5]);
  }
  A.rubble(m, M.stone, 3, WATER - 0.3, 22, 3, 12, 0.9);
  m.span(M.stone, -200, -5, FAR, 200, 1, FAR + 60, { bevel: 0 });
  for (const s of [-1, 1]) { m.at(s * 3.2, -5, FAR, H, () => A.brokenArch(m, M.stone, 30, 2, 3.4, 6, 3.2, 0.2, { pier: 1 })); m.b(M.stone, 2, 8, 2, s * 6, 1, FAR + 1); G.push([s * 6, 9.5, FAR, 4, LAMP, 0.5]); }
  for (let x = -120; x <= 120; x += 15) G.push([x + r() * 5, 6, FAR + 2, 3.5, LAMP, 0.35]);
  K.crane(m, -40, 1, FAR + 6, PI + 0.4, 1.1); K.gasometer(m, 55, 1, FAR + 30, 14, 22);
  glows(c, G, { fog: 0.014 });

  const mist = mistMat(c, new THREE.Color(0.055, 0.062, 0.042), 0.3, { scale: 0.025 });
  if (!m.min) for (let i = 0; i < (m.lo ? 1 : 2); i++) { const me = mesh(c, new THREE.PlaneGeometry(200, 50).rotateX(-H), mist, 0, WATER + 0.7 + i * 1.2, (EDGE + FAR) / 2); me.castShadow = me.receiveShadow = false; me.renderOrder = 4; }
  return { update(dt, t) { mist.uniforms.uT.value = t; } };
}

function lot(m, [s, z0, z1, back, h, kind], r) {
  const L = z1 - z0, D = 14, lo = m.lo, store = kind === 'store', mat = store ? M.stone : r() < 0.5 ? M.brick : M.brick2;
  m.wall(s * (HALF + back), (z0 + z1) / 2, -s * H, () => {
    m.span(mat, -L / 2, 0, -D, L / 2, h, 0, { bevel: 0 });
    m.mould(M.stone, A.PROF.plinth(1.0, 0.2), -L / 2, L / 2, 0, 0, { caps: false });
    m.mould(M.trim, A.PROF.band(0.45, 0.3), -L / 2, L / 2, 5.2, 0, { caps: false });
    m.mould(M.trim, A.PROF.cornice(1.0, 0.8), -L / 2, L / 2, h, 0, { caps: false });
    m.span(mat, -L / 2, h, -0.5, L / 2, h + 0.9, 0, { bevel: 0 });
    const n = Math.max(2, Math.round(L / 4.5)), bw = L / n;
    for (let i = 0; i <= n; i++) m.b(store ? M.trim : mat, 0.7, h, 0.3, clamp(-L / 2 + i * bw, -L / 2 + 0.35, L / 2 - 0.35), 0, 0.15, { bevel: 0 });
    for (let f = 0; f * 4 + 10 < h; f++) for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * bw, y = 6.6 + f * 4, ww = bw * 0.55, on = r() < 0.14;
      m.noShadow(() => m.quad(on ? glow(0xd8a050, 0.6) : 0x0a0b0a, ww, 2.4, x, y + 1.2, 0.02));
      m.box(M.trim, ww + 0.4, 0.16, 0.28, x, y - 0.08, 0.14, { bevel: 0 }); m.box(M.trim, ww + 0.3, 0.3, 0.16, x, y + 2.55, 0.08, { bevel: 0 });
      if (!lo) { for (const q of [-1, 0, 1]) m.box(M.iron, 0.05, 2.4, 0.05, x + q * ww / 4, y + 1.2, 0.05, { bevel: 0 }); for (const q of [0.8, 1.6]) m.box(M.iron, ww, 0.05, 0.05, x, y + q, 0.05, { bevel: 0 }); }
    }
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * bw, pick = r();
      if (pick < 0.4) { m.quad(M.dark, bw - 1.4, 4, x, 2, 0.03); m.box(M.corr, bw - 1.4, 2.6 + r(), 0.08, x, 2.6, 0.08, { bevel: 0 }); m.box(M.iron, bw - 1.1, 0.45, 0.45, x, 4.2, 0.22); }
      else if (pick < 0.7) m.at(x, 0.1, 0.02, 0, () => A.wallDoor(m, 0, { mat: ['painted', { color: 0x2c3a34, seam: false, wear: 1.8 }], frame: M.stone, w: 1.3, h: 2.6, plain: true }));
      else A.windowFrame(m, bw - 1.8, 2, 1.5, { x, mat: M.iron, bars: !lo, casing: false, cols: 3, rows: 2, pane: r() < 0.3 ? glow(0xc8a060, 0.4) : undefined });
    }
    if (!store) { m.box(M.wood, 0.35, 0.35, 2.6, 0, h - 1.4, 1.3); m.rod(M.iron, [0, h - 1.4, 2.4], [0, 8, 2.4], 0.03); m.box(M.iron, 0.3, 0.4, 0.3, 0, 8, 2.4); }
    else if (r() < 0.7) A.waterTank(m, (r() - 0.5) * 6, h, -6, 1);
    m.cyl(M.iron, 0.08, h, L / 2 - 1, 0, 0.4, { seg: 8 });
  });
}
