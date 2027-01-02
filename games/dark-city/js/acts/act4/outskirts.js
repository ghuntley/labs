// The last streets: up from the canal along a crooked lane where the city gives up pretending,
// to a blind wall with one door in it.
import { rng, clamp, lerp, smooth } from '../../core/util.js';
import { model, part, THREE, TAU, PI, H, glow, light, burst, glows, mesh, card, paint, picMat, stag, ratchet, motion } from './build.js';
import { mistMat } from './shaders.js';
import * as A from './arch.js';
import * as K from './works.js';
import { N, collide, lampAt, spot, thingOf } from './kit.js';

const M = K.M, LAMP = K.LAMP, WATER = -1.6, QUAY = 20, DOOR = -84;
// Centre of the lane and its half width: [x, z, half].
const WAY = [[0, 14, 3.6], [0, 6, 3.0], [-7, -6, 2.8], [-7, -22, 3.0], [2, -34, 2.8], [4, -46, 5.5], [0, -58, 2.5], [0, -70, 2.6], [0, -76, 5.5], [0, DOOR, 5.5]];
export const wayX = z => { for (let i = 0; i < WAY.length - 1; i++) { const a = WAY[i], b = WAY[i + 1]; if (z <= a[1] && z >= b[1]) return lerp(a[0], b[0], (a[1] - z) / (a[1] - b[1])); } return 0; };
const wayH = z => { for (let i = 0; i < WAY.length - 1; i++) { const a = WAY[i], b = WAY[i + 1]; if (z <= a[1] && z >= b[1]) return lerp(a[2], b[2], (a[1] - z) / (a[1] - b[1])); } return 3; };
// Edge of the lane on side s (+1 east).
const edge = (i, s) => [WAY[i][0] + s * WAY[i][2], WAY[i][1]];
const KINDS = [['works', 'house'], ['house', 'works'], ['works', 'painted'], ['blind', 'blind'], ['yard', 'yard'], ['blind', 'flat'], ['blind', 'blind'], ['court', 'court'], ['court', 'court']];

// Each stretch of frontage: midpoint, length, and the yaw that faces the lane.
function stretches() {
  const out = [];
  for (let i = 0; i < WAY.length - 1; i++) for (const s of [-1, 1]) {
    const a = edge(i, s), b = edge(i + 1, s), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // travelling north, the west wall faces east
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = s < 0 ? -dz : dz, nz = s < 0 ? dx : -dx;
    out.push({ i, s, a, b, L, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(nx, nz), kind: KINDS[i][s < 0 ? 0 : 1], seed: 40 + i * 7 + s });
  }
  return out;
}
const ST = stretches();
const at = (st, x, y, z) => { const c = Math.cos(st.yaw), n = Math.sin(st.yaw); return [st.x + x * c + z * n, y, st.z - x * n + z * c]; };
// Lamps: [stretch index, x along it, height]
const LAMPS = [[0, 1, 3.8], [3, 2, 3.8], [5, 3.5, 4.2], [4, -4, 3.8]];
const POSTS = [[3.4, 16.5, -H], [8.6, -44, -H], [-4.4, -78, H], [wayX(-31) + 2.3, -31, -H], [-1.9, -60.5, H]];

export default function outskirts(k) {
  const r = rng(66);
  k.vary({ look: 'night', amb: 'alley', mats: ['stone', 'brickDark', 'brick', 'concrete', 'iron', 'rust', 'wood', 'cobble'],
    lookOpts: { fog: 0.022, fogH: 0.04, fogCol: [0.028, 0.034, 0.02], fogMax: 0.96, skyHor: [0.03, 0.036, 0.022], skyTop: [0.008, 0.01, 0.007], skyGlow: [0.045, 0.045, 0.018],
      amb: [0.05, 0.06, 0.042], gnd: [0.028, 0.03, 0.018], sunI: 0.35, sun: [58, 170], sunCol: [0.75, 0.85, 0.6], haze: 0.9, vol: 0.8, wet: 0.85,
      lampCast: 0.6, lampCol: [1, 0.88, 0.5], shadow: [0.9, 1.1, 0.92], mid: [1.0, 1.1, 0.8], high: [1.03, 1.06, 0.86], olive: 0.8, meter: 0.013, con: 1.16, rim: [0.09, 0.11, 0.08], fill: [0.065, 0.07, 0.055], neglect: 0.95 },
    env: { ground: 0 } });

  // collision along both sides
  for (const st of ST) { const c = at(st, 0, 0, -2); collide(k, c[0], 0, c[2], st.L + 1.5, 12, 4, { yaw: st.yaw, cam: st.kind !== 'yard' }); }
  for (const s of [-1, 1]) collide(k, s * 6, 0, (14 + QUAY) / 2 + 1, 4, 6, QUAY - 14 + 2, { cam: false });
  k.block(0, 0, QUAY + 0.3, 10, 3, 0.5); collide(k, 0, 0, DOOR - 2, 16, 20, 4, { cam: true });
  for (const [x, z] of POSTS) k.block(x, 0, z, 0.4, 3, 0.4);
  // the buttresses that crowd the last stretch
  for (const [x, z] of [[-2.6, -63], [2.7, -67.5], [-4.6, -82.6], [4.6, -82.6]]) k.block(x, 0, z, 1.2, 4, 1.6);
  for (const s of [-1, 1]) k.block(s * 2.2, 0, DOOR + 0.8, 2.8, 4, 1.6);
  k.block(-0.8, 0, -45, 1.6, 1.2, 1.6); k.block(8.2, 0, -48.5, 1.8, 1.2, 1.8);

  // the city left behind
  const B = [];
  for (let i = 0; i < 16; i++) { const x = -150 + i * 20 + r() * 6, z = 70 + r() * 90; B.push({ x, z, y: 0, w: r.range(14, 24), d: 18, h: r.range(25, 90) * (0.6 + (z - 60) / 100), yaw: N, style: r.pick(['warehouse', 'industrial', 'tenement', 'gothic', 'deco', 'chimney', 'office']), lit: 0.3, solid: false, fixed: true, seed: r.int(1, 1e5) }); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = 10 - i * 14; B.push({ x: wayX(z) + s * (26 + r() * 10), z, w: 14, d: 14, h: r.range(16, 34) * (1 - i * 0.1), yaw: s > 0 ? -H : H, style: r.pick(['industrial', 'warehouse', 'chimney', 'industrial']), lit: 0.12, solid: false, fixed: true, seed: r.int(1, 1e5) }); }
  k.city({ seed: 66, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: false } });
  k.world.ground = 0;
  k.water('canal', 0, WATER, QUAY + 20, 300, 40, { agitation: 0.3 });
  k.thing('boat', { at: [1.2, WATER - 0.12, QUAY + 1.3], yaw: 1.45, bob: 0.03, lift: 0.4, size: 1.8 }, t => t.car('boat', 0, 0, 0, { y: 0, color: 0x4e1a14, color2: 0x7a5e40 }));

  model(k, lane, { seed: 12 });
  model(k, beyond, { seed: 13 });

  const T = thingOf(k, model);
  // slabs that grind back into the walls as the walkers come on
  T('shift', { at: [wayX(-28), 0, -28], yaw: Math.atan2(9, -12), lift: 2, size: 3 }, shifting);
  // the one door
  T('door', { at: [0, 0, DOOR + 0.5], lift: 1.2, size: 1 }, (m, c) => {
    const g = part(m, p => p.at(0.65, 0, 0, 0, () => { A.doorLeaf(p, ['woodDark', { color: 0x3a2c22, wear: 1.6 }], 1.3, 2.5, { plain: true }); for (const y of [0.5, 2.0]) p.box(M.iron, 1.2, 0.1, 0.03, 0, y, 0.04); }), -0.65, 0, 0);
    const L = light(c, { type: 'spot', pos: [0, 1.6, -3], target: [0, 0.5, 8], color: 0xd8e0c0, intensity: 0, range: 16, angle: 0.5, cast: false, vol: 1 });
    return { set(v) { g.rotation.y = -v * 1.6; L.set({ intensity: v * 40 }); } };
  });
  // a little light that keeps with the walkers
  model(k, (m, c) => {
    const key = light(c, { pos: [0, 3, 0], color: 0xe8e0c0, intensity: 3.5, range: 8, haze: 0, priority: 2, cast: false });
    return { update() { const me = c.game.me; if (me) key.set({ pos: [me.p[0] + 1.2, 3.4, me.p[2] - 1.8] }); } };
  });

  LAMPS.forEach(([i, x, y], n) => { const p = at(ST[i], x, y - 0.2, 1.1); lampAt(k, p[0], p[1], p[2], 34, { range: 18, color: LAMP, flicker: n === 3 ? 0.3 : 0, haze: 0.9 }); });
  for (const [x, z, yaw] of POSTS) lampAt(k, x + Math.sin(yaw) * 1.1, 3.8, z, 40, { range: 20, color: LAMP, haze: 0.9 });
  // cold light falling on the portal from somewhere above
  spot(k, [3, 16, -70], [0, 2, DOOR], 900, { range: 40, angle: 0.32, penumbra: 0.5, color: 0xd8d8a8, shadow: true, priority: 3, vol: 1.2, cast: false });
  lampAt(k, 0, 3.6, DOOR + 2.2, 10, { range: 9, color: LAMP, haze: 0.5 });
  spot(k, [-3, 14, -40], [4, 0, -46], 320, { range: 30, angle: 0.4, color: 0xc8d0a0, vol: 1, cast: false, shadow: true });
  lampAt(k, 0, 6, QUAY + 14, 60, { range: 30, color: 0xc8c890, haze: 1.2 });

  k.emit('mist', 0, WATER + 1, QUAY + 12, { size: [30, 2, 20], rate: 0.6 });
  k.emit('mist', 4, 0.8, -46, { size: [14, 1.5, 14], rate: 0.4 }); k.emit('mist', 0, 0.8, -78, { size: [10, 1.5, 10], rate: 0.3 });
  k.emit('steam', wayX(-1) + 2.4, 0.2, -1, { size: 1, rate: 0.4 }); k.emit('steam', 10, 0.5, -40, { size: 1.5, rate: 0.5 });
  k.emit('drips', 0, 4.5, 8, { size: [4, 0.5, 2], rate: 0.6 });
  k.emit('smoke', -40, 34, -30, { size: 6, rate: 0.6 });

  for (let z = 16; z > DOOR + 2; z -= 3.2) { const x = wayX(z) + r.range(-1.8, 1.8); k.decal(r.pick(['puddle', 'puddle', 'crack', 'stain', 'oil', 'papers', 'grime']), x, 0.01, z, r.range(1.2, 3), { rot: r() * 6 }); }
  for (const st of ST) if (st.kind !== 'yard' && st.kind !== 'painted') for (let j = 0; j < 3; j++) { const p = at(st, r.range(-st.L / 2.5, st.L / 2.5), r.range(1.2, 3.5), 0.03); k.decal(r.pick(st.i < 3 ? ['leak', 'poster', 'grime', 'scrawl', 'soot'] : ['leak', 'crack', 'stain', 'grime']), p[0], p[1], p[2], r.range(1.2, 2.4), { n: [Math.sin(st.yaw), 0, Math.cos(st.yaw)] }); }
  k.decal('spiral', wayX(-64) + 2.5, 2, -64, 1.4, { n: [-1, 0, 0] });
  for (const [z, s] of [[10, 1], [-10, -1], [-18, -1], [-44, -1], [-60, 1]]) { const x = wayX(z) + s * (wayH(z) - 0.5); k.clutter(z > -20 ? 'alley' : 'derelict', x - 0.6, z - 3, x + 0.6, z + 3, { density: 1.2, seed: z + 100, avoid: [] }); }

  k.area(-14, DOOR - 1, 14, QUAY + 1); k.bounds = [-20, -3, DOOR - 5, 20, 30, QUAY + 5];
  k.mark('start', 0, 16, N); k.mark('c1', 1.2, 17.5, N); k.mark('c2', -1.2, 18, N);
  k.mark('m1', wayX(-8), -8, N); k.mark('m1b', wayX(-21), -21, 2.5); k.mark('m2', wayX(-44), -44, N); k.mark('m2b', wayX(-58), -58, N); k.mark('m3', 0, -71, N); k.mark('doorF', 0, DOOR + 2.8, N);
  k.mark('false', wayX(-14) + 2, -14, H);
  k.shot('main', [0.6, 1.2, -64.5], [0, 3.0, DOOR], { to: [0.3, 1.5, -69], dur: 6, fov: 50 });
}

// ---------------------------------------------------------------- the lane
function lane(m, c) {
  const r = m.r, G = [];
  // ground
  m.span(['cobble', { color: 0x4a4840, wet: 0.9, scale: 0.7 }], -60, -3, -36, 60, 0, QUAY, { bevel: 0 });
  m.span(['concrete', { color: 0x4a4a42, wet: 0.9, seam: [2.5, 2.5, 0.012], grime: 1.6 }], -80, -3, -130, 80, 0, -36, { bevel: 0 });
  // quay
  m.span(M.stone, -80, -4, QUAY - 0.6, 80, 0.12, QUAY + 0.1, { bevel: 0.03 });
  for (let x = -3; x <= 3; x += 6) A.bollard(m, x, 0.12, QUAY - 0.25, 0.9, M.iron);
  m.cable(0x5a4a34, [3, 0.6, QUAY - 0.25], [2.9, WATER + 0.4, QUAY + 1.4], 0.2, 0.02);
  for (const s of [-1, 1]) {
    // ruined piers standing in the water, as at the head of the canal
    m.b(M.stone, 3, 9, 3, s * 6.5, -3, QUAY + 5); m.b(M.trim, 3.4, 0.5, 3.4, s * 6.5, 6, QUAY + 5);
    m.at(s * 8, -3, QUAY + 5, s > 0 ? 0 : PI, () => A.brokenArch(m, M.stone, 14, 4, 4, 9.5, 2.6, 0.3, { pier: 0.5, trim: M.trim }));
    m.b(M.brick, 14, 14 + r() * 6, 8, s * 12, 0, QUAY - 5, { bevel: 0 });
    m.at(s * 5, 0, QUAY - 3, -s * H, () => { m.mould(M.stone, A.PROF.plinth(1, 0.3), -3, 3, 0, 0); });
    m.b(M.stone, 1.6, 5, 6, s * 4.8, 0, 17); m.b(M.trim, 1.9, 0.4, 6.3, s * 4.8, 5, 17);
    for (let i = 0; i < 4; i++) A.piling(m, s * (10 + i * 3 + r()), WATER - 1, QUAY + 3 + r() * 6, 2.5 + r() * 2, 0.22, M.wood);
  }
  m.span(M.stone, -120, -4, QUAY + 40, 120, 2, QUAY + 50, { bevel: 0 });
  for (let x = -60; x <= 60; x += 12) G.push([x, 6, QUAY + 41, 3, LAMP, 0.4]);
  A.crate(m, 1, -3.2, 0, 15.2, 0.3); A.crate(m, 0.8, -3.3, 1, 15.2, 0.9); A.drum(m, 3.3, 0, 14.6, M.rust);

  const painted = paintedWindows(c);
  for (const st of ST) m.wall(st.x, st.z, st.yaw, () => front(m, c, st, painted));
  for (const [i, x, y] of LAMPS) { const st = ST[i]; m.wall(st.x, st.z, st.yaw, () => K.gooseneck(m, x, y, 0.9)); G.push([...at(st, x, y, 0.9), 2.4, LAMP, 0.45]); }
  for (const [x, z, yaw] of POSTS) { K.postLamp(m, x, 0, z, yaw); G.push([x + Math.sin(yaw) * 1.1, 3.95, z, 2.6, LAMP, 0.45]); }

  // the arch over the way in
  m.at(0, 0, 9, 0, () => {
    A.archWall(m, M.brick, 12, 11, 5.4, 5.6, 2.4, { rise: 2.4 });
    for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, () => { A.archRing(m, M.stone, 5.4, 5.6, 0.5, 0.3, { rise: 2.4, z: 1.25 }); m.mould(M.stone, A.PROF.band(0.4, 0.25), -6, 6, 7, 1.2, { caps: false }); });
    m.b(M.stone, 12.4, 0.5, 2.8, 0, 11, 0);
  });
  // crossings overhead
  m.at(wayX(-17), 0, -17, 0, () => { for (const [y, z, rr] of [[7, 0, 0.4], [7.2, 1.1, 0.28], [8.1, 0.5, 0.45]]) m.cyl(rr > 0.42 ? M.rust : M.iron, rr, 12, 0, y, z, { axis: 'x', seg: 12 }); A.truss(m, M.iron, 10, 0.9, 0, 5.7, 0.5); });
  for (const z of [2, -10, -40, -50, -62]) K.wires(m, [wayX(z) - 6, 8 + r() * 2, z], [wayX(z) + 6, 8 + r() * 3, z - 3], 3, 1);
  m.at(wayX(-60), 0, -60, 0, () => { A.bridge(m, M.conc, 5, 4.2, 1.6, 7.2, 3, { pier: 4, trim: M.conc2 }); });

  // the yard
  brickYard(m, r);
  // buttresses crowding in
  K.buttress(m, M.conc, -2.9, 0, -63, H, 11, 1.6, 1.6, -0.1); K.buttress(m, M.conc2, 3.0, 0, -67.5, -H, 13, 1.6, 1.6, -0.12);
  for (const [x, z, h] of [[-3.2, -59, 9], [3.3, -62, 12], [-3.4, -69, 14], [3.4, -72, 10]]) K.buttress(m, M.conc, x, 0, z, x < 0 ? H : -H, h, 1.2, 1.8, -0.14);
  A.rubble(m, M.conc2, -1.8, 0, -66, 0.8, 14, 0.18); A.rubble(m, M.brick, 2, 0, -74, 1, 16, 0.16, { heap: 0.3 });

  portal(m, G);
  glows(c, G, { fog: 0.015 });
}

function front(m, c, st, painted) {
  const r = rng(st.seed), L = st.L + 1.2, D = 10, lo = m.lo;
  const h = [16, 14, 13, 12, 0, 12, 14, 16, 18][st.i] + r() * 3;
  switch (st.kind) {
    case 'works': case 'house': {
      const mat = st.kind === 'works' ? M.brick2 : M.brick;
      m.span(mat, -L / 2, 0, -D, L / 2, h, 0, { bevel: 0 });
      m.mould(M.stone, A.PROF.plinth(0.8, 0.15), -L / 2, L / 2, 0, 0, { caps: false });
      m.mould(M.trim, A.PROF.band(0.3, 0.2), -L / 2, L / 2, 4.6, 0, { caps: false });
      m.mould(M.trim, A.PROF.cornice(0.8, 0.6), -L / 2, L / 2, h, 0, { caps: false });
      const n = Math.max(2, Math.round(L / 3.4)), bw = L / n;
      for (let i = 0; i <= n; i++) m.b(mat, 0.5, h, 0.2, clamp(-L / 2 + i * bw, -L / 2 + 0.3, L / 2 - 0.3), 0, 0.1, { bevel: 0 });
      for (let f = 0; f * 3.5 + 8 < h; f++) for (let i = 0; i < n; i++) {
        const x = -L / 2 + (i + 0.5) * bw, y = 5.6 + f * 3.5, ww = st.kind === 'works' ? bw * 0.6 : 1.2, on = r() < 0.12;
        if (r() < 0.25) { m.box(M.brick, ww, 2, 0.04, x, y + 1, 0.01, { bevel: 0, col: [0.6, 0.6, 0.6] }); } // bricked up
        else m.noShadow(() => m.quad(on ? glow(0xd8a050, 0.6) : 0x0a0b0a, ww, 2, x, y + 1, 0.02));
        m.box(M.trim, ww + 0.3, 0.14, 0.22, x, y - 0.07, 0.1, { bevel: 0 }); m.box(M.trim, ww + 0.2, 0.22, 0.12, x, y + 2.11, 0.06, { bevel: 0 });
        if (!lo) { m.box(M.iron, 0.05, 2, 0.05, x, y + 1, 0.05, { bevel: 0 }); m.box(M.iron, ww, 0.05, 0.05, x, y + 1.1, 0.05, { bevel: 0 }); }
      }
      if (st.kind === 'works') {
        m.quad(M.dark, 3, 3.4, -L / 5, 1.7, 0.03); m.box(M.corr, 3, 2.2, 0.08, -L / 5, 2.3, 0.08, { bevel: 0 }); m.box(M.iron, 3.4, 0.4, 0.4, -L / 5, 3.6, 0.2);
        m.pipe(M.rust, [[-L / 2, 4.2, 0.45], [L / 2, 4.2, 0.45]], 0.18, { flange: 3 });
        m.pipe(M.iron, [[L / 4, 0, 0.3], [L / 4, 4.2, 0.3]], 0.12, { flange: 2 }); A.valve(m, L / 4, 1.4, 0.55, 0.2);
        if (st.L > 12) K.ironStair(m, -L / 2 + 1.5, 5.2, 3.5, 0.9);
      } else {
        m.at(L / 6, 0, 0.02, 0, () => { A.wallDoor(m, 0, { mat: ['woodPainted', { color: 0x2e3a34, wear: 2 }], frame: M.stone, w: 1.2, h: 2.4 }); for (let i = 0; i < 3; i++) m.box(M.wood, 1.6, 0.18, 0.04, 0, 0.7 + i * 0.6, 0.14, { rz: (r() - 0.5) * 0.5 }); });
        m.cyl(M.iron, 0.07, h, -L / 3, 0, 0.3, { seg: 8 });
        A.windowFrame(m, 1.2, 1.6, 1.2, { x: -L / 6 + 0.6, mat: M.iron, bars: true, casing: false, cols: 1, rows: 2 });
      }
      break;
    }
    case 'painted': {
      // a smooth render on which somebody has painted the windows and a door, and stopped halfway
      m.span(['plasterWorn', { color: 0x6e6a5a, grime: 1.2 }], -L / 2, 0, -D, L / 2, h, 0, { bevel: 0 });
      m.mould(M.conc, A.PROF.band(0.4, 0.2), -L / 2, L / 2, h - 0.4, 0, { caps: false });
      const p = at(st, 0, 5.2, 0.02), me = mesh(c, card(14, 10), painted, ...p); me.rotation.y = st.yaw; me.castShadow = false;
      // the painter's trestle and pails
      m.at(-3.5, 0, 0.5, 0, () => { for (const s of [-0.8, 0.8]) { m.beam(M.wood, [s, 0, -0.3], [s, 1.2, 0], 0.06); m.beam(M.wood, [s, 0, 0.3], [s, 1.2, 0], 0.06); } m.box(M.wood, 2.4, 0.05, 0.3, 0, 1.22, 0); m.cyl(M.iron, 0.14, 0.3, 0.5, 1.25, 0, { seg: 10 }); });
      m.at(4, 0, 0, 0, () => m.at(0, 0, 0.9, 0, () => A.ladder(m, 0, 0, 5, 0, M.wood), -0.18));
      break;
    }
    case 'blind': {
      const n = Math.max(1, Math.round(L / 7)), w = L / n;
      for (let i = 0; i < n; i++) m.at(-L / 2 + (i + 0.5) * w, 0, -r() * 0.6, (r() - 0.5) * 0.08, () => K.mass(m, r() < 0.5 ? M.conc : M.conc2, w + 0.6, h * (0.7 + r() * 0.6), D, { batter: 0.4 + r() * 1.2, piers: r() < 0.5 ? 2 : 0, trim: M.conc2, tilt: (r() - 0.5) * 3, band: r() < 0.5 ? 3 + r() * 4 : 0, skew: (r() - 0.5) * 2 }));
      if (r() < 0.7) m.pipe(M.rust, [[-L / 2, 0.6, 0.25], [L / 2, 0.6, 0.25]], 0.2, { flange: 4 });
      break;
    }
    case 'flat': {
      m.at(0, 0, 0, 0, () => K.flat(m, M.brick2, L - 2, 9));
      const p = at(st, 0, 4.2, 0.02), me = mesh(c, card(L - 3, 7, [0, 0.2, 1, 0.8]), painted, ...p); me.rotation.y = st.yaw; me.castShadow = false;
      K.baulks(m, L / 4, 0, -5, 0.3);
      break;
    }
    case 'yard': {
      m.at(0, 0, -0.3, 0, () => K.hoarding(m, L * 0.45, 2.4));
      for (const x of [-L / 2 + 2, L / 2 - 2]) { K.heap(m, ['gravel', { color: 0x3a3832 }], x, 0, -3, 4, 2.2, st.seed + x); }
      break;
    }
    case 'court': {
      m.span(M.conc2, -L / 2, 0, -D, L / 2, h + 6, 0, { bevel: 0 });
      for (let x = -L / 2 + 1; x < L / 2; x += 3) m.ext(M.conc, [[-1, 0], [1.0, 0], [1.0, 1], [0.1, 12], [-1, 13]], 1.0, x, 0, 0, { ry: -H });
      break;
    }
  }
}

function brickYard(m, r) {
  K.brickStack(m, -0.8, 0, -45, 0.3, 7); K.brickStack(m, 8.2, 0, -48.5, -0.4, 5);
  K.pipeStack(m, -5, 0, -50, 0.5, 4, 0.35, 6); K.spool(m, 11, 0, -42, 0.6, 1.1); K.spool(m, 12.5, 0, -45, 1.4, 0.9);
  K.baulks(m, 12, 0, -51, 1.2, 5); K.skeleton(m, -14, 0, -44, 10, 12, 4, 0.15, r);
  for (let i = 0; i < 5; i++) A.drum(m, 10.5 + (i % 3) * 0.7, 0, -38 - Math.floor(i / 3) * 0.7 + (i % 2) * 0.2, i % 2 ? M.rust : M.paint);
  // a length of track that goes nowhere
  m.at(16, 0, -46, 0.2, () => { for (const s of [-0.72, 0.72]) m.box(M.rust, 0.08, 0.14, 40, s, 0.17, 0, { bevel: 0 }); for (let z = -20; z < 20; z += m.lo ? 1.6 : 0.8) m.box(M.wood, 2.4, 0.1, 0.25, 0, 0.05, z, { bevel: 0, ry: (r() - 0.5) * 0.1 });
    m.at(0, 0.3, -6, 0, () => { m.b(M.rust, 2.6, 0.4, 6); for (const s of [-1, 1]) { m.b(M.wood, 0.1, 1.6, 6, s * 1.25, 0.4, 0); m.b(M.wood, 2.6, 1.6, 0.1, 0, 0.4, s * 2.95); for (const t of [-2, 2]) m.cyl(M.iron, 0.45, 0.12, s * 0.75, 0.1, t, { axis: 'x', seg: 12 }); } K.heap(m, ['rock', { color: 0x1c1c1a }], 0, 1.6, 0, 1.4, 0.9, 3, { sz: 2 }); }); });
  K.pole(m, -2.5, 0, -52, 9, 0.4, 0.06); K.pole(m, 11, 0, -55, 9, -0.3, -0.08); K.wires(m, [-2.5, 8.4, -52], [11, 8.4, -55], 2, 1.2);
  A.rubble(m, M.brick2, 0.5, 0, -49, 1.5, 20, 0.14); A.rubble(m, M.conc, 7, 0, -41, 1.2, 14, 0.2);
}

// The last door, set in a stepped and battered portal at the foot of a wall without end.
function portal(m, G) {
  m.at(0, 0, DOOR, 0, () => {
    const P = ['limestone', { color: 0x8a8470, grime: 1.4 }];
    // the wall behind, with its doorway
    m.span(M.conc2, -30, 0, -12, -0.8, 30, -6, { bevel: 0 }); m.span(M.conc2, 0.8, 0, -12, 30, 30, -6, { bevel: 0 });
    m.span(M.conc2, -0.8, 3, -12, 0.8, 30, -6, { bevel: 0 }); m.span(M.conc2, -0.8, 0, -12, 0.8, 3, -11, { bevel: 0 });
    for (const s of [-1, 1]) { m.span(M.conc2, s * 0.8, 0, -6, s * 8, 30, 0, { bevel: 0 }); m.span(M.brick, s * 0.8, 0, -6, s * 1.0, 3, 0, { bevel: 0 }); }
    m.span(M.conc2, -0.8, 3, -6, 0.8, 30, 0, { bevel: 0 });
    m.noShadow(() => m.quad(glow(0xc8d0b0, 0.5), 1.6, 3, 0, 1.5, -10.9));
    // steps
    m.b(P, 5, 0.04, 2.4, 0, 0, 1.2, { col: [0.6, 0.6, 0.6] });
    // splayed cheeks
    for (const s of [-1, 1]) {
      const q = pts => pts.map(([x, y]) => [x * s, y]);
      m.ext(P, q([[0.75, 0], [3.6, 0], [1.7, 4.2], [0.75, 4.2]]), 1.3, 0, 0, 0.65);
      m.ext(P, q([[0.75, 0], [2.7, 0], [1.35, 3.5], [0.75, 3.5]]), 0.5, 0, 0, 1.5, { col: [0.85, 0.85, 0.85] });
      m.ext(P, q([[0.7, 0], [1.1, 0], [1.0, 3.0], [0.7, 3.0]]), 0.4, 0, 0, 0.7, { col: [0.7, 0.7, 0.7] });
      m.b(P, 1.0, 0.35, 1.9, s * 1.5, 3.5, 0.95);
      K.buttress(m, M.conc, s * 4.8, 0, 1.2, s * 0.5, 16, 1.6, 2, -0.08);
    }
    m.b(P, 3.8, 0.5, 1.6, 0, 4.2, 0.8); m.b(P, 2.2, 1.2, 1.4, 0, 2.9, 0.75, { col: [0.8, 0.8, 0.8] });
    m.b(P, 1.6, 0.2, 1.5, 0, 2.8, 0.7);
    m.ext(P, [[-1.2, 4.7], [1.2, 4.7], [0.8, 6.2], [-0.8, 6.2]], 1.2, 0, 0, 0.6);
    m.cyl(P, 1.0, 1.0, 0, 6.4, 0.6, { axis: 'z', seg: 20 }); m.cyl(M.conc2, 0.6, 1.05, 0, 6.4, 0.6, { axis: 'z', seg: 16 });
    // a great recess rising above
    m.quad(M.dark, 2.4, 16, 0, 15, 0.02);
    for (const s of [-1, 1]) m.ext(M.conc, [[s * 1.2, 6], [s * 2.6, 6], [s * 2.2, 26], [s * 1.2, 26]], 1.0, 0, 0, 0.5);
    m.at(0, 0, 1.45, 0, () => A.bulkhead(m, 0, 3.5, { col: LAMP, k: 4 }));
  });
  G.push([0, 3.5, DOOR + 1.6, 1.8, LAMP, 0.4]);
}

// What lies beyond the lane: works, frames, and the wall of the world.
function beyond(m, c) {
  const r = m.r, G = [];
  K.gasometer(m, 42, 0, -40, 14, 20); K.crane(m, -30, 0, 12, 0.6, 1.2); K.crane(m, 34, 0, 14, -0.5, 1);
  A.stack(m, M.brick2, -40, 0, -30, 2.4, 34, { trim: M.conc }); A.stack(m, M.brick2, -48, 0, -44, 2, 28, { trim: M.conc }); A.stack(m, M.brick2, 30, 0, -70, 2.2, 30, { trim: M.conc });
  K.tank(m, 26, 0, -62, 6, 9); K.tank(m, -28, 0, -64, 5, 7, M.corr); K.tank(m, -22, 0, 4, 4, 8);
  K.skeleton(m, 24, 0, -18, 12, 12, 5, 0.3, r); K.skeleton(m, -24, 0, -84, 12, 10, 3, -0.2, r);
  for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, z = r.range(-95, 0), x = wayX(z) + s * r.range(16, 40); if (Math.abs(z + 46) < 10 && Math.abs(x) < 26) continue; m.at(x, 0, z, r() * 3, () => K.mass(m, r() < 0.5 ? M.conc : M.conc2, r.range(6, 12), r.range(10, 26), 10, { batter: r() * 2, tilt: r() * 4 })); }
  // fill close behind the frontage
  for (const st of ST) if (st.kind !== 'yard' && st.kind !== 'flat') m.at(st.x, 0, st.z, st.yaw, () => m.b(M.conc2, st.L + 8, 8 + r() * 6, 10, 0, 0, -14, { bevel: 0 }));
  // the wall
  const W = ['concrete', { color: 0x4a4a42, seam: [8, 6, 0.04], scale: 4, grime: 1.5 }];
  for (let i = -8; i <= 8; i++) { const x = i * 24, z = -112 + (x * x) / 900; m.at(x, 0, z, -Math.atan(2 * x / 900), () => { m.ext(W, [[-14, 0], [0, 0], [-6, 70], [-14, 70]], 25, 0, 0, 0, { ry: -H }); m.ext(W, [[0, 0], [6, 0], [-4, 55], [-6, 55]], 4, 0, 0, 0, { ry: -H }); }); }
  for (let i = 0; i < 24; i++) { const s = r() < 0.5 ? -1 : 1; G.push([s * r.range(18, 60), r.range(5, 25), r.range(-80, 20), r.range(2, 4), r.pick([LAMP, LAMP, 0xff6030, 0xc8d8b0]), 0.3]); }
  glows(c, G, { fog: 0.015 });
  const mist = mistMat(c, new THREE.Color(0.05, 0.058, 0.04), 0.22, { scale: 0.03 });
  if (!m.min) { const a = mesh(c, new THREE.PlaneGeometry(120, 40).rotateX(-H), mist, 0, WATER + 0.8, QUAY + 20); a.castShadow = a.receiveShadow = false; a.renderOrder = 4;
    if (!m.lo) { const b = mesh(c, new THREE.PlaneGeometry(40, 30).rotateX(-H), mist, 4, 0.6, -46); b.castShadow = b.receiveShadow = false; b.renderOrder = 4; } }
  return { update(dt, t) { mist.uniforms.uT.value = t; } };
}

// Teeth of concrete that close the lane and withdraw one by one.
function shifting(m, c) {
  const n = 4, teeth = [];
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, h = 5 + (i % 3) * 1.5;
    const g = part(m, p => { p.b(M.conc, 3.4, h, 1.1, 0, 0, 0); p.b(M.iron, 3.5, 0.3, 1.2, 0, 0.6, 0); p.b(M.iron, 3.5, 0.3, 1.2, 0, h - 1.2, 0); p.b(M.iron, 0.2, h, 1.25, -s * 1.65, 0, 0); for (let y = 1.6; y < h - 1.5; y += 1.2) p.b(M.conc2, 2.6, 0.5, 1.2, 0, y, 0, { bevel: 0 }); }, 0, 0, -3 + i * 2);
    teeth.push({ g, s });
  }
  let last = -1, puff = 0; const wp = new THREE.Vector3();
  const apply = (v, t) => teeth.forEach(({ g, s }, i) => { const q = ratchet(stag(v, i, n, 0.5), 4); g.position.x = s * (1.3 + q * 3.6) + (q > 0 && q < 1 ? Math.sin(t * 40 + i) * 0.02 * motion(c) : 0); g.position.y = -smooth((q - 0.7) / 0.3) * 0.5; });
  apply(c.thing.v, 0);
  return { update(dt, t) {
    const v = c.thing.v;
    if (v !== last) { apply(v, t); if (last >= 0 && v > 0 && v < 1 && (puff -= dt) < 0) { puff = 0.3; teeth[(t * 10 | 0) % n].g.getWorldPosition(wp); burst(c, 'dust', { pos: [wp.x, 0.5, wp.z], scale: 1.5 }); } last = v; }
  } };
}

// Windows and a door daubed on bare render; the last few are only chalked outlines.
function paintedWindows(c) {
  const tex = paint(c, 1024, 732, (x, w, h, r) => {
    x.clearRect(0, 0, w, h);
    const wob = (pts, close = true) => { x.beginPath(); pts.forEach(([a, b], i) => { const j = () => (r() - 0.5) * 5; i ? x.lineTo(a + j(), b + j()) : x.moveTo(a + j(), b + j()); }); if (close) x.closePath(); };
    const rect = (a, b, c2, d) => [[a, b], [a + c2, b + 3], [a + c2 - 4, b + d], [a + 2, b + d - 2]];
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (let row = 0; row < 3; row++) for (let col = 0; col < 6; col++) {
      const px = 50 + col * 165, py = 40 + row * 230, done = col + row * 0.5 < 4.2;
      if (row === 2 && col === 2) { // a door
        x.fillStyle = 'rgba(40,52,48,.9)'; wob(rect(px - 10, py - 20, 120, 250)); x.fill();
        x.strokeStyle = 'rgba(150,140,115,.8)'; x.lineWidth = 9; x.stroke(); x.lineWidth = 4; wob(rect(px + 10, py + 10, 80, 80)); x.stroke(); wob(rect(px + 10, py + 120, 80, 80)); x.stroke();
        x.fillStyle = 'rgba(170,140,70,.9)'; x.beginPath(); x.arc(px + 95, py + 110, 7, 0, TAU); x.fill(); continue;
      }
      if (done) {
        x.fillStyle = (row + col) % 4 === 1 ? 'rgba(150,120,60,.75)' : 'rgba(18,20,20,.88)'; wob(rect(px, py, 100, 150)); x.fill();
        x.strokeStyle = 'rgba(160,150,125,.75)'; x.lineWidth = 10; wob(rect(px, py, 100, 150)); x.stroke();
        x.lineWidth = 5; wob([[px + 50, py], [px + 50, py + 150]], false); x.stroke(); wob([[px, py + 70], [px + 100, py + 72]], false); x.stroke();
        x.lineWidth = 14; wob([[px - 14, py + 160], [px + 114, py + 160]], false); x.stroke();
        x.strokeStyle = 'rgba(20,20,20,.5)'; x.lineWidth = 3; for (let i = 0; i < 4; i++) { const dx = px + r() * 100; wob([[dx, py + 150], [dx, py + 170 + r() * 40]], false); x.stroke(); }
      } else if (col < 5 || row === 0) {
        x.strokeStyle = 'rgba(200,195,180,.55)'; x.lineWidth = 3; x.setLineDash([18, 8]); wob(rect(px, py, 100, 150)); x.stroke(); x.setLineDash([]);
        if (col === 4) { x.fillStyle = 'rgba(18,20,20,.8)'; wob([[px, py], [px + 100, py], [px + 90, py + 50], [px + 50, py + 80], [px + 10, py + 60]]); x.fill(); }
      }
    }
  });
  return picMat(c, tex, { clear: true, rough: 0.9 });
}
