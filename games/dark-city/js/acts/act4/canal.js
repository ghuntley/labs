// The canal: a drowned street winding out of the city between sheer walls, broken bridges and fog.
import { rng, clamp, lerp } from '../../core/util.js';
import { model, part, THREE, TAU, PI, H, glow, light, burst, glows, stag, ease, ratchet, motion, mesh } from './build.js';
import { mistMat } from './shaders.js';
import * as A from './arch.js';
import { N, E, W, collide, lampAt } from './kit.js';

const C = [[0, 30], [0, -30], [8, -80], [8, -130], [-6, -180], [-6, -230], [4, -280], [4, -330], [4, -400]];
// Centre of the channel at depth z.
export const cx = z => { for (let i = 0; i < C.length - 1; i++) { const [x0, z0] = C[i], [x1, z1] = C[i + 1]; if (z <= z0 && z >= z1) return lerp(x0, x1, (z0 - z) / (z0 - z1)); } return z > 0 ? 0 : 4; };
// Half width of the water: wider basins where the talk lingers.
const half = z => 6.5 + 3 * Math.exp(-(((z + 34) / 14) ** 2)) + 3.5 * Math.exp(-(((z + 140) / 16) ** 2)) + 2.5 * Math.exp(-(((z + 190) / 10) ** 2)) + 2 * Math.exp(-(((z + 280) / 20) ** 2));
const GATES = [['gate1', 8, -106], ['gate2', -6, -206]];
const nearGate = z => GATES.some(g => Math.abs(z - g[2]) < 7);

const STONE = ['stone', { color: 0x5c5a50, wet: 0.6 }], TRIM = ['limestone', { color: 0x6e6a5c, wet: 0.5 }], BRICK = ['brickDark', { color: 0x4a4038, wet: 0.6 }], BRICK2 = ['brick', { color: 0x5a4a3c, wet: 0.6 }];
const CONC = ['concrete', { color: 0x55564e, wet: 0.7, seam: [4, 3, 0.01] }], IRON = ['iron', { color: 0x2e2e2a }], RUST = ['rust', { color: 0x4e3a2c }], WOOD = ['wood', { color: 0x3c3228, wet: 0.8 }];
const LAMP = 0xffd890;

// Lays out the frontage once, for collision and drawing alike.
function plan() {
  const r = rng(55), lots = [], lamps = [], piles = [], spouts = [];
  for (const s of [-1, 1]) {
    let z = 34;
    while (z > -400) {
      const len = r.range(11, 20), zm = z - len / 2, far = clamp(-zm / 300, 0, 1);
      let edge = 0; for (let t = 0; t <= 4; t++) { const zz = z - len * t / 4; edge = t ? (s > 0 ? Math.max(edge, cx(zz) + half(zz)) : Math.min(edge, cx(zz) - half(zz))) : cx(zz) + s * half(zz); }
      const kind = nearGate(zm) || nearGate(z) || nearGate(z - len) ? 'works' : r.pick(far < 0.4 ? ['arcade', 'house', 'warehouse', 'house', 'quay'] : far < 0.75 ? ['warehouse', 'works', 'arcade', 'quay', 'house'] : ['works', 'ruin', 'warehouse', 'ruin']);
      const back = kind === 'quay' ? 4 : r.range(0, 1.2);
      const lot = { s, z0: z, z1: z - len, zm, len, x: edge + s * back, edge, kind, h: kind === 'ruin' ? r.range(5, 9) : r.range(14, 30) * (1 - far * 0.35), seed: r.int(1, 1e6), far, lean: (r() - 0.5) * 0.03 };
      lots.push(lot);
      if (kind !== 'ruin' && (r() < 0.75 - far * 0.4)) lamps.push({ x: lot.x - s * 0.9, y: r.range(3.6, 5), z: zm + r.range(-len / 3, len / 3), lot, red: r() < 0.12 });
      if (r() < 0.6 && !nearGate(zm)) for (let i = 0; i < r.int(1, 3); i++) { const pz = zm + r.range(-len / 2, len / 2); piles.push([cx(pz) + s * (half(pz) - r.range(0.6, 1.6)), pz, r.range(2.5, 4.5)]); }
      if ((kind === 'works' || kind === 'warehouse') && r() < 0.5 && !nearGate(zm)) spouts.push([lot.x, r.range(2, 3.5), zm + r.range(-3, 3), s]);
      z -= len + (r() < 0.25 ? r.range(3, 6) : 0);
    }
  }
  return { lots, lamps, piles, spouts };
}

export default function canal(k) {
  const P = plan(), r = rng(9);
  k.vary({ look: 'night', amb: 'canal', reverb: 'tunnel', mats: ['stone', 'limestone', 'brickDark', 'brick', 'concrete', 'iron', 'rust', 'wood'],
    lookOpts: { fog: 0.02, fogH: 0.03, fogCol: [0.03, 0.036, 0.022], fogMax: 0.95, skyHor: [0.03, 0.036, 0.022], skyTop: [0.008, 0.01, 0.007], skyGlow: [0.04, 0.04, 0.016],
      amb: [0.045, 0.055, 0.04], gnd: [0.025, 0.028, 0.016], sunI: 0.3, sun: [55, 160], sunCol: [0.75, 0.85, 0.6], haze: 0.8, vol: 0.5, wet: 0.8,
      lampCast: 0.6, lampCol: [1, 0.88, 0.5], shadow: [0.9, 1.1, 0.92], mid: [1.0, 1.1, 0.8], high: [1.03, 1.06, 0.86], olive: 0.8, meter: 0.013, con: 1.18, rim: [0.08, 0.1, 0.08], fill: [0.06, 0.065, 0.05], neglect: 0.9 },
    env: { ground: 0, reflect: false } });
  k.world.ground = null;
  k.water('canal', 2, 0, -180, 70, 480, { agitation: 0.25 });
  k.path('route', C.slice(1).map(([x, z]) => [x, 0, z]));

  // collision along the banks
  for (let z = 30; z > -400; z -= 10) for (const s of [-1, 1]) { const zm = z - 5; collide(k, cx(zm) + s * (half(zm) + 3), -2, zm, 6, 8, 11, { cam: true }); }
  collide(k, 0, -2, 34, 30, 10, 4); collide(k, 4, -2, -404, 30, 10, 4);

  // the city behind the frontage
  const B = [];
  for (let z = 40; z > -420; z -= 26) for (const s of [-1, 1]) {
    const far = clamp(-z / 320, 0, 1);
    B.push({ x: cx(z) + s * (30 + r() * 6), z: z + r() * 6, y: 0, w: 22, d: 18, h: r.range(28, 60) * (1 - far * 0.5), yaw: s > 0 ? W : E, style: r.pick(far < 0.5 ? ['warehouse', 'tenement', 'gothic', 'victorian', 'office'] : ['industrial', 'warehouse', 'chimney', 'industrial']), lit: 0.35 * (1 - far * 0.8), solid: false, fixed: true, seed: r.int(1, 1e5) });
  }
  // the barriers are machinery of this set; their ids stay on record beneath the water
  for (const [id, x, z] of [['lock1', 8, -105], ['lock2', -6, -205], ['lock3', 4, -305]]) B.push({ id, x, z, y: -30, w: 12, d: 4, h: 0, style: 'industrial', fixed: true, lit: 0, solid: false });
  for (let i = 0; i < 4; i++) B.push({ id: 'far' + i, x: -45 + i * 32, z: -250 - (i % 2) * 25 - (i === 1 || i === 2 ? 60 : 0), y: 0, w: 20, d: 20, h: 40 + i * 8, style: ['deco', 'gothic', 'spire', 'deco'][i], solid: false, fixed: true, lit: 0.5, max: 160 });
  k.city({ seed: 55, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: false } });

  model(k, (m, c) => banks(m, c, P), { seed: 5, cell: 90, far: 150 });

  // crossings
  for (const [id, x, z] of GATES) k.thing(id, { at: [x, 0, z], lift: 3, size: 5 }, t => model(t, (m, c) => gate(m, c, id === 'gate2'), { seed: z * -1 }));

  k.thing('boat', { at: [0, -0.15, 10], yaw: N, lift: 0.4, size: 1.8, bob: 0.03 }, t => t.car('boat', 0, 0, 0, { y: 0, color: 0x4e1a14, color2: 0x7a5e40 }));
  // light that travels with the boat: a lantern amidships and a soft key from ahead
  k.thing('lantern', { at: [0, 0, 0] }, t => model(t, (m, c) => {
    const b = c.game.things.boat;
    const key = light(c, { pos: [0, 3, 0], color: 0xffe0b0, intensity: 5, range: 9, haze: 0.2, priority: 3, cast: false });
    const rim = light(c, { pos: [0, 3, 0], color: 0xc8d8b0, intensity: 7, range: 10, haze: 0.4, priority: 2, cast: false });
    const at = (x, y, z) => { const co = Math.cos(b.yaw), si = Math.sin(b.yaw); return [b.pos[0] + x * co + z * si, y, b.pos[2] - x * si + z * co]; };
    return { update() { key.set({ pos: at(1.6, 2.6, 0.6) }); rim.set({ pos: at(-1.8, 3.2, -1.2) }); } };
  }));

  P.lamps.forEach((l, i) => { if (l.z > -320) lampAt(k, l.x - l.lot.s * 0.6, l.y - 0.2, l.z, 38, { range: 22, color: l.red ? 0xff5030 : LAMP, flicker: i % 7 === 3 ? 0.25 : 0, haze: 0.8 }); });
  for (const [x, y, z, s] of P.spouts) if (z > -300 && z < -40 && (z | 0) % 2) { k.emit('pour', x - s * 0.9, y, z, { size: 0.4, dir: [-s, 0, 0] }); }
  for (let i = 0; i < 6; i++) { const z = -20 - i * 52; k.emit('mist', cx(z), 0.6, z, { size: [16, 2, 30], rate: 0.5 }); }
  for (const z of [-60, -160, -250]) k.emit('steam', cx(z) + half(z) - 0.5, 1, z, { size: 2.5, rate: 0.8 });
  for (const l of P.lots) if (l.zm > -300 && l.kind !== 'quay') { k.decal('leak', l.x - l.s * 0.02, 2.2, l.zm + r.range(-4, 4), 3, { n: [-l.s, 0, 0] }); if (r() < 0.5) k.decal(r.pick(['grime', 'stain', 'poster', 'scrawl']), l.x - l.s * 0.02, 2.6, l.zm + r.range(-4, 4), 2, { n: [-l.s, 0, 0] }); }

  k.bounds = [-40, -5, -420, 40, 40, 30];
  k.mark('start', 0, 10, N);
  // in the boat's frame: +z ahead. Schreber sits forward facing aft, Bumstead rows, John sits aft facing forward.
  k.shot('bow', [1.5, 1.5, 4.2], [0, 1.0, 0], { rel: 'boat', fov: 42, ap: 0.3 });
  k.shot('abeam', [4.2, 1.2, 0.3], [0, 1.0, 0], { rel: 'boat', fov: 45, ap: 0.3 });
  k.shot('above', [4, 8, -8], [0, 0, 6], { rel: 'boat', fov: 55 });
  k.shot('doc', [-0.62, 1.25, -0.25], [0, 1.1, 1.1], { rel: 'boat', to: [-0.55, 1.22, 0.0], dur: 8, fov: 34, ap: 0.7 });
  k.shot('doc2', [-1.0, 1.1, 0.35], [0, 1.1, 1.1], { rel: 'boat', to: [-0.85, 1.12, 0.5], dur: 8, fov: 38, ap: 0.7 });
  k.shot('john', [0.75, 1.3, 0.2], [0, 1.16, -1.1], { rel: 'boat', to: [0.65, 1.28, 0.0], dur: 8, fov: 36, ap: 0.7 });
  k.shot('pair', [1.5, 1.45, 2.2], [0, 1.15, -0.5], { rel: 'boat', to: [1.4, 1.45, 1.9], dur: 8, fov: 30, ap: 0.5 });
  k.shot('insp', [-0.8, 1.3, -0.9], [0, 1.18, 0.1], { rel: 'boat', fov: 38, ap: 0.6 });
  k.shot('stern', [0.9, 1.9, -4.5], [0, 1.6, 12], { rel: 'boat', fov: 50, ap: 0.15 });
  k.shot('low', [-2.6, 0.45, 5], [0, 1.3, 0], { rel: 'boat', to: [-2.2, 0.5, 4.2], dur: 8, fov: 48, ap: 0.2 });
  k.shot('over', [0.5, 14, -3], [0, 0, 1], { rel: 'boat', to: [0.5, 18, -5], dur: 10, fov: 55 });
}

// ---------------------------------------------------------------- frontage
function banks(m, c, P) {
  const G = [];
  for (const l of P.lots) {
    const r = rng(l.seed);
    // frame: x along the bank, z out over the water
    m.wall(l.x, l.zm, l.s > 0 ? -H : H, () => front(m, l, r));
    // fill behind so that no gap shows sky at water level
    m.b(BRICK, 14, 8 + r() * 10, l.len + 7, l.x + l.s * 17, -1, l.zm, { bevel: 0 });
  }
  for (const L of P.lamps) {
    m.wall(L.lot.x, L.z, L.lot.s > 0 ? -H : H, () => A.bracketLamp(m, 0, L.y, 0.9, { col: L.red ? 0xff4020 : LAMP }));
    G.push([L.x, L.y, L.z, L.red ? 1.6 : 2.6, L.red ? 0xff4020 : LAMP, 0.5]);
  }
  for (const [x, z, h] of P.piles) A.piling(m, x, -1.5, z, h, 0.18 + m.r() * 0.08, WOOD);
  for (const [x, y, z, s] of P.spouts) { m.cyl(RUST, 0.35, 1.4, x - s * 0.4, y + 0.2, z, { axis: 'x', seg: 14 }); m.cyl(IRON, 0.42, 0.12, x - s * 1.0, y + 0.2, z, { axis: 'x', seg: 14 }); m.cyl(0x050505, 0.3, 0.02, x - s * 1.11, y + 0.2, z, { axis: 'x', seg: 14 }); }

  // crossings: whole bridges, broken ones, gantries
  const cross = (z, fn) => m.at(cx(z), -1, z, 0, () => fn(half(z) * 2));
  cross(-12, w => A.bridge(m, STONE, w - 1, 3.2, 3.2, 8, 5, { trim: TRIM, pier: 6 }));
  cross(-52, w => { for (const s of [-1, 1]) m.at(s * (w / 2 - 0.5), 0, 0, s > 0 ? PI : 0, () => A.brokenArch(m, STONE, w - 1, 4, 4, 10, 4, s > 0 ? 0.42 : 0.25, { pier: 6, trim: TRIM })); });
  cross(-160, w => { for (const s of [-1, 1]) m.at(s * (w / 2 - 0.5), 0, 0, s > 0 ? PI : 0, () => A.brokenArch(m, BRICK2, w - 1, 5, 5, 12.5, 4, s > 0 ? 0.3 : 0.48, { pier: 6, trim: TRIM })); });
  cross(-240, w => gantry(m, w + 8, 9));
  cross(-262, w => { for (const [y, z, rr] of [[8, 0, 0.5], [8.2, 1.4, 0.35], [9.4, 0.6, 0.6]]) m.cyl(rr > 0.5 ? RUST : IRON, rr, w + 10, 0, y, z, { axis: 'x', seg: 14 }); A.truss(m, IRON, w + 8, 1.2, 0, 6.6, 0.6); });
  cross(-300, w => A.bridge(m, CONC, w - 1, 4, 3, 9, 6, { trim: CONC, pier: 8, rail: IRON }));
  cross(-125, w => { m.cable(IRON, [-w / 2 - 2, 12, 0], [w / 2 + 2, 13, 2], 2, 0.03); m.cable(IRON, [-w / 2 - 2, 13, -3], [w / 2 + 2, 11, -1], 2.5, 0.03); });
  for (const z of [-12, -300]) { G.push([cx(z), 6.2, z + 2.8, 2.2, LAMP, 0.5]); m.noShadow(() => m.ball(glow(LAMP, 5), 0.16, cx(z), 6.2, z + 2.8)); }
  // the tunnel mouth behind the start and the last stair
  m.at(0, -1, 34, PI, () => { A.archWall(m, STONE, 30, 16, 9, 8, 4, { rise: 4 }); A.archRing(m, TRIM, 9, 8, 0.8, 0.5, { rise: 4, z: 2.1 }); m.quad(0x030303, 10, 9, 0, 4, -1.5); for (let i = -4; i <= 4; i++) m.b(IRON, 0.08, 8, 0.08, i, 0, 0, { bevel: 0 }); });
  m.at(4, -1, -400, 0, () => { m.b(CONC, 40, 30, 6, 0, 0, -3); for (let i = 0; i < 10; i++) m.b(STONE, 5, 0.4 * (i + 1), 6 - i * 0.5, 0, 0, 3 - i * 0.25); m.quad(0x050505, 2, 3, 0, 5.5, 0.02); m.noShadow(() => m.ball(glow(LAMP, 5), 0.2, 0, 7.6, 0.4)); });
  G.push([4, 6.6, -399.5, 3, LAMP, 0.6]);
  // far lamps adrift in the fog
  const r = rng(3);
  for (let i = 0; i < 40; i++) { const z = r.range(-400, 20), s = r() < 0.5 ? -1 : 1; G.push([cx(z) + s * r.range(8, 22), r.range(6, 22), z, r.range(1.5, 3.5), r.pick([LAMP, LAMP, 0xd8e8c0, 0xff6030, 0x80c080]), 0.35]); }
  glows(c, G, { fog: 0.012 });

  // sheets of mist over the water
  const mist = mistMat(c, new THREE.Color(0.05, 0.058, 0.04), 0.35, { scale: 0.025 });
  if (!m.min) for (let i = 0; i < (m.lo ? 1 : 3); i++) { const me = mesh(c, new THREE.PlaneGeometry(60, 460).rotateX(-H), mist, 2, 0.5 + i * 0.9, -180); me.castShadow = me.receiveShadow = false; me.renderOrder = 4; }
  return { update(dt, t) { mist.uniforms.uT.value = t; } };
}

function gantry(m, w, y) {
  for (const z of [-1.2, 1.2]) A.truss(m, IRON, w, 2, 0, y, z, { bay: 2.4 });
  m.box(WOOD, w, 0.15, 2.6, 0, y, 0);
  m.b(RUST, 2.4, 2.2, 2.4, w * 0.15, y - 2.2, 0); m.rod(IRON, [w * 0.15, y - 2.2, 0], [w * 0.15, y - 4.5, 0], 0.03); m.box(IRON, 0.5, 0.5, 0.5, w * 0.15, y - 4.6, 0);
}

// One building front standing in the water.
function front(m, l, r) {
  const { len: L, h, kind } = l, D = 12, lo = m.lo;
  const mat = kind === 'works' ? CONC : kind === 'warehouse' ? BRICK2 : kind === 'arcade' ? STONE : r() < 0.5 ? BRICK : STONE;
  const y0 = -1.5;
  if (kind === 'quay') {
    // a landing with steps down into the water, the house set back
    m.span(STONE, -L / 2, y0, 0, L / 2, 1.2, 4);
    m.mould(TRIM, A.PROF.band(0.3, 0.15), -L / 2, L / 2, 0.95, 4, { caps: false });
    for (let i = 0; i < 3; i++) m.span(STONE, L / 2 - 3, y0, 4, L / 2 - 0.5, 0.9 - i * 0.35, 4.4 + i * 0.4);
    for (let x = -L / 2 + 1.5; x < L / 2; x += 4) A.bollard(m, x, 1.2, 3.5, 1, IRON);
    if (!lo) { A.crate(m, 1, -L / 4, 1.2, 1.2, 0.3); A.crate(m, 0.8, -L / 4 + 1.1, 1.2, 1.0, -0.2); A.crate(m, 0.7, -L / 4, 2.2, 1.2, 0.8); A.drum(m, L / 5, 1.2, 1, RUST); A.drum(m, L / 5 + 0.7, 1.2, 1.3, RUST); }
    A.railing(m, IRON, [[-L / 2, 3.8], [-L / 2 + 5, 3.8]], 1.2, 1, { round: true });
  }
  if (kind === 'ruin') {
    const pts = [[-L / 2, y0], [L / 2, y0]]; for (let i = 8; i >= 0; i--) pts.push([-L / 2 + L * i / 8, h * (0.5 + r() * 0.6)]);
    m.ext(BRICK, pts, 1.2, 0, 0, -0.6, { holes: [A.archPts(3, 4.5).map(p => [p[0] - L / 5, p[1] + 0.5])] });
    for (let i = 0; i < 4; i++) A.girder(m, RUST, [-L / 2 + 2 + i * 3, 0, -3 - r() * 3], [-L / 2 + 2 + i * 3 + (r() - 0.5) * 2, h + 3 + r() * 5, -3 - r() * 3], 0.4, 0.3);
    m.span(BRICK, -L / 2, y0, -D, L / 2, 3, -1.2, { bevel: 0 });
    return;
  }
  // battered plinth at the waterline
  m.sweep(STONE, [[0.9, 0], [0.9, 1.6], [0.3, 2.6], [0, 2.7]], [[-L / 2, 0], [L / 2, 0]], y0);
  m.at(0, 0, 0, 0, () => {
    const base = kind === 'arcade' ? 6.5 : 0;
    if (kind === 'arcade') {
      const n = Math.max(2, Math.round(L / 5)), bw = L / n;
      for (let i = 0; i < n; i++) m.at(-L / 2 + (i + 0.5) * bw, y0, -0.6, 0, () => { A.archWall(m, STONE, bw, base - y0, bw - 1.4, base - y0 - 1, 1.2, { rise: (bw - 1.4) / 2 }); if (!lo) A.archRing(m, TRIM, bw - 1.4, base - y0 - 1, 0.4, 0.3, { rise: (bw - 1.4) / 2, z: 0.65, jambs: false }); });
      m.span(BRICK, -L / 2, y0, -D, L / 2, base, -4, { bevel: 0 }); m.span(STONE, -L / 2, base - 0.3, -4, L / 2, base, -1, { bevel: 0 });
      for (const s of [-1, 1]) m.span(STONE, s * L / 2, y0, -4, s * (L / 2 - 0.5), base, -1, { bevel: 0 });
      if (r() < 0.5) m.noShadow(() => m.quad(glow(0xd8a050, 0.7), 1.6, 2.6, (r() - 0.5) * L * 0.5, 2.2, -3.95));
    }
    const yb = kind === 'arcade' ? base : y0;
    m.span(mat, -L / 2, yb, -D, L / 2, h, 0, { bevel: 0 });
    // string courses and cornice
    m.mould(TRIM, A.PROF.band(0.4, 0.25), -L / 2, L / 2, Math.max(base, 5.5), 0, { caps: false });
    m.mould(kind === 'works' ? CONC : TRIM, A.PROF.cornice(1.0, 0.8), -L / 2 - 0.2, L / 2 + 0.2, h, 0, { caps: false });
    m.span(mat, -L / 2, h, -0.5, L / 2, h + 0.8, 0, { bevel: 0 });
    // piers between bays
    const n = Math.max(2, Math.round(L / (kind === 'works' ? 6 : 3.6))), bw = L / n;
    for (let i = 0; i <= n; i++) { const x = -L / 2 + i * bw; m.b(mat, kind === 'house' ? 0.5 : 0.8, h - Math.max(yb, 0), 0.35, clamp(x, -L / 2 + 0.4, L / 2 - 0.4), Math.max(yb, 0), 0.17, { bevel: 0 }); }
    // windows
    const floors = Math.floor((h - 7) / 3.6), litP = 0.16 * (1 - l.far * 0.8);
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * bw, y = 7.2 + f * 3.6, ww = kind === 'works' || kind === 'warehouse' ? bw * 0.6 : 1.3, wh = 2.1, on = r() < litP;
      m.noShadow(() => m.quad(on ? r() < 0.7 ? glow(0xd8a050, 0.7) : glow(0xa8b080, 0.6) : 0x0b0c0b, ww, wh, x, y + wh / 2, 0.02));
      if (lo && f > 1) continue;
      m.box(TRIM, ww + 0.4, 0.15, 0.25, x, y - 0.07, 0.12, { bevel: 0 }); m.box(TRIM, ww + 0.3, 0.25, 0.15, x, y + wh + 0.12, 0.07, { bevel: 0 });
      if (!lo) { m.box(IRON, 0.06, wh, 0.06, x, y + wh / 2, 0.05, { bevel: 0 }); m.box(IRON, ww, 0.06, 0.06, x, y + wh * 0.55, 0.05, { bevel: 0 }); if (ww > 2) for (const s of [-1, 1]) m.box(IRON, 0.05, wh, 0.05, x + s * ww / 4, y + wh / 2, 0.05, { bevel: 0 }); }
    }
    // at the water
    if (kind === 'warehouse') {
      const x = (r() - 0.5) * L * 0.4;
      m.quad(0x080808, 3.2, 3.6, x, 2.6, 0.03); m.box(RUST, 3.2, 1.6, 0.08, x, 3.6, 0.08, { bevel: 0 });
      m.box(WOOD, 4, 0.25, 1.6, x, 0.8, 0.8);
      m.box(WOOD, 0.3, 0.3, 2.4, x, h - 1, 1.2); m.rod(IRON, [x, h - 1, 2.2], [x, h * 0.5, 2.2], 0.025); // hoist
      for (let f = 0; f < floors; f += 2) m.box(WOOD, 1.8, 2.6, 0.12, x, 8.3 + f * 3.6, 0.2, { bevel: 0 });
    } else if (kind === 'works') {
      m.pipe(RUST, [[-L / 2, 4.2, 0.8], [L / 2, 4.2, 0.8]], 0.35, { flange: 4, seg: 12 });
      const x = (r() - 0.5) * L * 0.6; m.pipe(IRON, [[x, 4.2, 0.8], [x, h + 1, 0.8]], 0.25, { flange: 5 });
      A.ladder(m, -x * 0.8 + 1, 0, h, 0.5);
      if (r() < 0.6) A.stack(m, BRICK2, (r() - 0.5) * L * 0.5, h, -6, 1.6, 14 + r() * 12, { trim: CONC });
      m.cyl(IRON, 1.3, 0.3, L / 4, 2.2, 0.5, { axis: 'z', seg: 20 }); m.cyl(0x050505, 1.05, 0.05, L / 4, 2.2, 0.66, { axis: 'z', seg: 20 });
      for (let i = -2; i <= 2; i++) m.box(IRON, 0.06, 2, 0.06, L / 4 + i * 0.4, 2.2, 0.7, { bevel: 0 });
    } else if (kind === 'house') {
      const x = (r() - 0.5) * L * 0.5;
      m.at(x, 0.9, 0, 0, () => { m.ext(0x0a0908, A.archPts(1.8, 3.2), 0.05, 0, 0, 0.03); A.archRing(m, TRIM, 1.8, 3.2, 0.3, 0.4, { z: 0.15 }); });
      for (let i = 0; i < 4; i++) m.span(STONE, x - 1.4, y0, 0, x + 1.4, 0.9 - i * 0.3, 0.9 + i * 0.4);
      if (r() < 0.6) { const bx = -x; m.box(TRIM, 3.4, 0.2, 1.2, bx, 7.1, 0.6); A.railing(m, IRON, [[bx - 1.6, 0.1], [bx - 1.6, 1.15], [bx + 1.6, 1.15], [bx + 1.6, 0.1]], 7.2, 1, { gap: 1.1, balusters: 0.2 }); }
      if (r() < 0.4) m.cyl(IRON, 0.08, h, L / 2 - 1, 0, 0.5, { seg: 8 });
    }
    if (kind !== 'works' && r() < 0.3) A.waterTank(m, (r() - 0.5) * L * 0.4, h, -5, 1);
    else if (r() < 0.5) for (let i = 0; i < 2; i++) m.b(BRICK, 1.2, 2.5 + r() * 2, 1, (r() - 0.5) * L * 0.8, h, -2 - r() * 4, { bevel: 0 });
  }, 0, l.lean);
}

// ---------------------------------------------------------------- the barriers
// v 0 shut .. 1 sunk. A rank of iron-bound piers that grind down one after another while great wheels turn.
function gate(m, c, second) {
  const W2 = 7.5, n = 7, w = W2 * 2 / n, cols = [];
  // fixed towers either side
  for (const s of [-1, 1]) {
    m.b(STONE, 3.5, 16, 5, s * (W2 + 1.6), -2, 0); m.b(TRIM, 4, 0.8, 5.5, s * (W2 + 1.6), 14, 0); m.b(STONE, 2.4, 3, 3.4, s * (W2 + 1.6), 14.8, 0);
    m.cyl(IRON, 1.2, 4, s * (W2 + 1.6), 17.8, 0, { r2: 0.1, seg: 4, ry: PI / 4 });
    m.b(IRON, 0.4, 14, 1.2, s * (W2 + 0.05), -2, 0);
    m.noShadow(() => m.ball(glow(0xff4020, 5), 0.25, s * (W2 + 1.6), 12, 2.6));
  }
  A.truss(m, IRON, W2 * 2 + 1, 1.6, 0, 11.5, 0, { bay: 2 });
  const wheels = [-1, 1].map(s => part(m, p => A.gear(p, RUST, 2.2, 0, 0, 0, { teeth: 20, t: 0.4 }), s * (W2 + 1.6), 8, 2.8));
  const small = [-1, 1].map(s => part(m, p => A.gear(p, 'brass', 1.1, 0, 0, 0, { teeth: 12, t: 0.3 }), s * (W2 + 0.9), 5.1, 2.9));
  for (let i = 0; i < n; i++) {
    const hgt = (second ? 9 : 7.5) + (1 - Math.abs(i - 3) / 3) * 2.5;
    cols.push(part(m, p => {
      p.b(second ? CONC : BRICK2, w - 0.08, hgt + 4, 1.6, 0, -4, 0);
      for (let y = 0.8; y < hgt; y += 2.2) p.box(IRON, w, 0.35, 1.8, 0, y, 0, { bevel: 0 });
      for (const s of [-1, 1]) p.b(IRON, 0.2, hgt + 4, 1.75, s * (w / 2 - 0.15), -4, 0, { bevel: 0 });
      p.b(TRIM, w + 0.05, 0.5, 2, 0, hgt, 0);
      for (let j = -1; j <= 1; j++) p.cyl(IRON, 0.18, 1.3, j * 0.6, hgt + 0.5, 0, { r2: 0.02, seg: 6 });
      if (!p.lo) for (let y = 0.8; y < hgt; y += 2.2) for (let j = -2; j <= 2; j++) p.ball(IRON, 0.06, j * 0.38, y, 0.91, { seg: 6 });
      p.noShadow(() => p.box(glow(0x60c0b0, 1.5), 0.08, hgt - 2, 0.05, 0, hgt / 2 + 0.5, 0.82));
    }, -W2 + (i + 0.5) * w, 0, 0));
    cols[i].userData.h = hgt + 6;
  }
  // a locking bar across the face
  const bars = [-1, 1].map(s => part(m, p => { p.box(IRON, W2, 0.7, 0.5, -s * W2 / 2, 0, 0); p.box('brass', 0.8, 1.1, 0.7, -s * (W2 - 0.4), 0, 0); }, s * W2, 3.6, 1.2));
  const seal = part(m, p => { p.cyl('brass', 1.3, 0.4, 0, 0, 0, { axis: 'z', seg: 24 }); const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 3; pts.push([Math.cos(a) * t * 1.1, Math.sin(a) * t * 1.1, 0.22]); } p.noShadow(() => p.tube(glow(0x70d0c0, 3), pts, 0.05, { seg: 5 })); }, 0, 3.6, 1.6);
  const L = light(c, { pos: [0, 5, 6], color: 0x80c8b8, intensity: 40, range: 22, cast: false });
  const warn = light(c, { pos: [0, 10, 5], color: 0xff5030, intensity: 30, range: 20, cast: false });
  const wp = c.thing.pos; let last = -1, puff = 0, v = 0, shown = 0;
  const apply = (u, t) => {
    const un = ease(u / 0.25);
    seal.rotation.z = un * 4; seal.position.y = 3.6 - ease((u - 0.2) / 0.3) * 7; seal.visible = u < 0.5;
    bars.forEach((b, i) => { b.position.x = (i ? 1 : -1) * (W2 + un * W2); });
    cols.forEach((g, i) => {
      const order = second ? Math.abs(i - 3) * 2 + (i > 3 ? 1 : 0) : [0, 6, 1, 5, 2, 4, 3].indexOf(i);
      const q = ratchet(stag((u - 0.2) / 0.8, order, n, 0.55), 5);
      g.position.y = -q * g.userData.h; g.position.x = -W2 + (i + 0.5) * w + (q > 0 && q < 1 ? Math.sin(t * 50 + i) * 0.03 * motion(c) : 0); g.visible = q < 1;
    });
    wheels.forEach((g, i) => { g.rotation.z = u * 9 * (i ? 1 : -1); }); small.forEach((g, i) => { g.rotation.z = -u * 18 * (i ? 1 : -1); });
  };
  apply(c.thing.v, 0); shown = v = c.thing.v;
  return {
    set(x) { v = x; },
    update(dt, t) {
      if (Math.abs(v - shown) > 0.3) shown = v; else shown += (v - shown) * Math.min(1, dt * 6);
      if (Math.abs(shown - last) > 1e-4) {
        apply(shown, t);
        if (last >= 0 && shown > 0.2 && shown < 0.98 && (puff -= dt) < 0) { puff = 0.25; const x = wp[0] + (Math.sin(t * 12.9) * W2); burst(c, 'splash', { pos: [x, 0, wp[2] + 1], scale: 2.5 }); burst(c, 'dust', { pos: [x, 3, wp[2] + 1], scale: 2 }); }
        last = shown;
      }
      L.set({ intensity: 40 * (1 - shown * 0.8) }); warn.set({ intensity: 30 * (1 - shown) * (0.6 + 0.4 * Math.sin(t * 5)) });
    },
  };
}
