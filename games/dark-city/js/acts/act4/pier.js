// The pier on the first morning: white rails running out from the wall of the city into open sea.
import { rng, clamp, lerp, smooth } from '../../core/util.js';
import { model, part, THREE, G, TAU, PI, H, glow, many, noise2, light } from './build.js';
import * as A from './arch.js';
import { N, W, dial, collide } from './kit.js';
import { morning, MORNING, EVENING } from './morning.js';

const HW = 1.6, END = -92, EW = 3.6, EZ = -99, SEA = -3, WALLZ = 16;
const WHITE = ['woodPainted', { color: 0xe8e4da, wear: 0.8 }], DECK = ['wood', { color: 0x8a6e56, grime: 0.6, wet: 0.35 }], PILE = ['wood', { color: 0x5a4a3c, wet: 0.5 }];
const CONC = ['concrete', { color: 0x6e6a62, seam: [8, 5, 0.03], grime: 1.6, scale: 4 }];
// Where the wall stands at x: it bows away on either side.
const wallZ = x => WALLZ + (x * x) / 1400;

// Low warm sun out over the water, ahead and to the right; clear air and a firm print.
const DAY = { sun: [18, 140], sunCol: [1.0, 0.76, 0.52], sunI: 4.2, sky: 'none', skyTop: [0.07, 0.24, 1.35], skyHor: [0.36, 0.62, 0.95],
  envI: 0.62, envTint: [0.9, 0.97, 1.1], amb: [0.05, 0.08, 0.13], gnd: [0.1, 0.09, 0.08],
  fog: 0.0004, fogCol: [0.3, 0.5, 0.85], fogMax: 0.45, vol: 0.08, haze: 0.1, wet: 0, neglect: 0.3,
  fill: [0.09, 0.075, 0.06], rim: [0.16, 0.1, 0.06], lamps: 1,
  meter: 0, exp: 0.7, bloom: 0.1, sat: 0.95, con: 1.25, shadow: [0.92, 1.0, 1.1], mid: [1.02, 1.0, 0.98], high: [1.04, 1.0, 0.96], vig: 0.4 };
const LATE = { ...DAY, sun: [7, 112], sunCol: [1.0, 0.55, 0.28], sunI: 3.0, envI: 0.35, fogCol: [0.7, 0.42, 0.26], fog: 0.001, fogMax: 0.6, amb: [0.06, 0.06, 0.08], gnd: [0.05, 0.04, 0.03],
  tint: [1.06, 0.98, 0.92], high: [1.1, 1.0, 0.88], bloom: 0.2, fill: [0.02, 0.02, 0.02], rim: [0.1, 0.06, 0.03], skyTop: EVENING.top, skyHor: EVENING.hor };

export default function pier(k) {
  k.vary({ look: 'dawn', mats: ['woodPainted', 'wood', 'concrete', 'sand', 'rock', 'foliage'], lookOpts: DAY, env: { ground: SEA, shadowRange: 30, graded: true } }); // graded by hand for this morning
  k.world.ground = null;

  k.floor(-HW, END, HW, 12, null); k.floor(-EW, EZ, EW, END, null);
  for (const s of [-1, 1]) { k.block(s * (HW + 0.1), 0, (END + 12) / 2, 0.2, 2, 12 - END); k.block(s * (EW + 0.1), 0, (END + EZ) / 2, 0.2, 2, END - EZ); k.block(s * (HW + EW) / 2, 0, END + 0.1, EW - HW, 2, 0.2); }
  k.block(0, 0, EZ - 0.1, EW * 2, 2, 0.2); k.block(0, 0, 12.5, 4, 3, 0.5);
  collide(k, 0, -10, WALLZ + 5, 200, 80, 10, { cam: true });

  // the city over the wall
  const r = rng(8), B = [];
  for (let i = 0; i < 46; i++) { const x = r.range(-420, 420), z = wallZ(x) + r.range(30, 260); B.push({ x, z, y: 40, w: r.range(20, 40), d: r.range(20, 40), h: r.range(90, 240), yaw: -x / 700, style: r.pick(['deco', 'deco', 'gothic', 'office', 'spire', 'hotel']), seed: r.int(1, 1e5), solid: false, fixed: true, lit: 0 }); }
  k.city({ seed: 8, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: false, lights: false } });

  dial(k, 'late', 0);
  model(k, (m, c) => deck(m, c), { seed: 3, cell: 40 });
  model(k, (m, c) => shore(m, c), { seed: 6 });
  model(k, (m, c) => life(m, c), { seed: 9 });
  k.emit('seaSpray', 0, SEA + 0.5, EZ + 3, { size: 8, rate: 0.5 });

  k.bounds = [-10, -5, -100, 10, 20, 12];
  k.mark('start', 0, 8, N); k.mark('anna', 0.7, EZ + 0.75, N); k.mark('meet', -0.6, EZ + 1.2, N); k.mark('half', 0, -45, N); k.mark('walkoff', -1.5, EZ + 1.2, W);
  k.shot('main', [0.6, 2.2, -6], [0, 1.0, -60], { to: [0.3, 1.9, -12], dur: 8, fov: 50, ap: 0 });
  k.shot('end', [-30, 0.5, -70], [0, 2.5, -84], { to: [-36, 1.0, -72], at2: [0, 3.5, -84], dur: 14, fov: 42, ap: 0 });
  k.shot('back', [0, 2.4, -30], [0, 10, 20], { fov: 55, ap: 0 });
}

function rails(m, path) {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.4)), yaw = Math.atan2(bx - ax, bz - az);
    for (let j = 0; j <= n; j++) m.b(WHITE, 0.1, 0.96, 0.1, lerp(ax, bx, j / n), 0, lerp(az, bz, j / n));
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    m.box(WHITE, 0.16, 0.05, L + 0.1, mx, 0.98, mz, { ry: yaw });
    for (const y of [0.68, 0.4]) m.box(WHITE, 0.04, 0.1, L, mx, y, mz, { ry: yaw, bevel: 0 });
    m.box(WHITE, 0.06, 0.16, L, mx, -0.06, mz, { ry: yaw, bevel: 0 });
  }
}

function deck(m) {
  const r = m.r;
  const planks = (x0, x1, z0, z1) => {
    if (m.lo) { m.span(['floorboards', { color: 0x9a7a5c }], x0, -0.08, z0, x1, 0, z1, { bevel: 0 }); return; }
    for (let z = z0; z < z1 - 0.1; z += 0.2) { const v = 0.8 + r() * 0.35; m.box(DECK, x1 - x0 + (r() - 0.5) * 0.04, 0.06, 0.185, (x0 + x1) / 2, -0.03 + (r() - 0.5) * 0.006, z + 0.1, { col: [v, v * 0.98, v * 0.95], bevel: 0.006 }); }
  };
  for (let z = END; z < 12; z += 26) planks(-HW, HW, z, Math.min(12, z + 26));
  planks(-EW, EW, EZ, END);
  // stringers, bents and bracing
  for (const x of [-1.4, -0.5, 0.5, 1.4]) for (let z = END; z < 12; z += 26) m.span(PILE, x - 0.06, -0.36, z, x + 0.06, -0.06, Math.min(12, z + 26), { bevel: 0 });
  for (let x = -EW + 0.2; x <= EW; x += 1.2) m.span(PILE, x - 0.06, -0.36, EZ, x + 0.06, -0.06, END, { bevel: 0 });
  const bent = (z, w) => {
    m.box(PILE, w * 2 + 0.4, 0.3, 0.25, 0, -0.5, z, { bevel: 0 });
    const n = w > 2 ? 4 : 2;
    for (let i = 0; i < n; i++) { const x = lerp(-w + 0.15, w - 0.15, i / (n - 1)); m.cyl(PILE, 0.16, 8, x, -8.6, z, { seg: 10 }); m.cyl(['wood', { color: 0x2a2a22, wet: 1 }], 0.175, 1.2, x, SEA - 0.6, z, { seg: 10 }); }
    if (!m.min) { m.beam(PILE, [-w + 0.15, -0.7, z + 0.18], [w - 0.15, SEA + 0.3, z + 0.18], 0.06, 0.2, { bevel: 0 }); m.beam(PILE, [w - 0.15, -0.7, z - 0.18], [-w + 0.15, SEA + 0.3, z - 0.18], 0.06, 0.2, { bevel: 0 }); }
  };
  for (let z = END + 4; z < 12; z += 4) bent(z, HW);
  for (const z of [END - 0.2, (END + EZ) / 2, EZ + 0.2]) bent(z, EW);
  rails(m, [[-HW + 0.06, 12], [-HW + 0.06, END - 0.06], [-EW + 0.06, END - 0.06], [-EW + 0.06, EZ + 0.06], [EW - 0.06, EZ + 0.06], [EW - 0.06, END - 0.06], [HW - 0.06, END - 0.06], [HW - 0.06, 12]]);
  // a lifebuoy and a bench at the head
  m.at(EW - 0.02, 0.7, END - 2, H, () => { m.ring(['woodPainted', 0xd84a2a], 0.3, 0.07, 0, 0, 0.1, { seg: 20 }); for (let i = 0; i < 4; i++) m.ring(WHITE, 0.3, 0.075, 0, 0, 0.1, { arc: 0.4, rz: i * H, seg: 6 }); });
  m.at(-EW + 0.6, 0, END - 2.2, H, () => { for (let i = 0; i < 3; i++) m.box(WHITE, 1.8, 0.04, 0.12, 0, 0.45, -0.15 + i * 0.15); for (let i = 0; i < 2; i++) m.box(WHITE, 1.8, 0.1, 0.04, 0, 0.65 + i * 0.16, -0.25); for (const s of [-0.8, 0.8]) { m.b(WHITE, 0.06, 0.9, 0.06, s, 0, -0.25); m.b(WHITE, 0.06, 0.45, 0.06, s, 0, 0.18); } });
  // landing up to the door
  m.span(CONC, -3, -8, 12, 3, 0, WALLZ + 1);
}

function shore(m) {
  const r = m.r, n = noise2(4);
  // the beach under the wall
  m.grid(['sand', { color: 0xc8a878, scale: 2 }], m.lo ? 40 : 90, 10, (u, v) => { const x = (u - 0.5) * 1200, z0 = wallZ(x) - 30, z = z0 + (1 - v) * 34; const t = (z - (wallZ(x) - 14)); return [x, SEA + t * 0.1 + n(x * 0.05, z * 0.1) * 0.4 - 0.2, z]; }, { su: 1200, sv: 34 });
  // the wall of the world
  const segs = m.lo ? 30 : 60;
  for (let i = 0; i < segs; i++) {
    const x0 = -600 + i * 1200 / segs, x1 = x0 + 1200 / segs, xm = (x0 + x1) / 2, L = 1200 / segs + 0.5, yaw = PI - Math.atan(2 * xm / 1400);
    m.at(xm, -8, wallZ(xm), yaw, () => {
      m.ext(CONC, [[-12, 0], [0, 0], [-5, 70], [-12, 70]], L, 0, 0, 0, { ry: -H, col: Array(3).fill(0.8 + r() * 0.3) });
      m.ext(CONC, [[0, 0], [5, 0], [-3, 60], [-5, 60]], 3, 0, 0, 0, { ry: -H });
      m.box(CONC, L, 2, 9, 0, 71, -8, { bevel: 0 });
      if (Math.abs(xm) < 200) for (let y = 14; y < 66; y += 14) m.box(CONC, L, 0.6, 0.8, 0, y, -5 * y / 70 + 0.2, { bevel: 0 });
    });
  }
  // the one door
  m.at(0, 0, WALLZ - 0.6, PI, () => {
    m.b(CONC, 7, 9, 8, 0, -4, -3.5); m.quad(0x050505, 1.8, 2.9, 0, 1.45, 0.52);
    A.casing(m, ['woodDark', 0x3a2c22], 1.8, 2.9, { t: 0.16, d: 0.1 });
    m.at(0, 0, 0.5, 0, () => { A.casing(m, ['stone', 0x6e6a60], 1.8, 2.9, { t: 0.3, d: 0.2, grand: true }); m.at(-0.9, 0, 0.1, -1.9, () => m.b(['woodPainted', 0x3e5a66], 1.8, 2.9, 0.08, 0.9, 0, 0)); });
  });

  // the headland to the west, with its light
  const hx = -330, hz = -330;
  const land = (x, z) => {
    // a long spit reaching from the wall out to the point
    const t = clamp((z - hz) / (wallZ(-600) - hz + 60), 0, 1), sx = lerp(hx, -560, t * t), w = lerp(45, 220, t);
    const d = Math.abs(x - sx) / w, tip = z < hz ? (hz - z) / 50 : 0, q = Math.hypot(d, tip);
    const f = n.fbm(x * 0.012, z * 0.012, 4);
    return SEA - 8 + Math.max(0, 1 - q * q) ** 0.6 * (22 + t * 70) * (0.7 + f * 0.6) + (q < 1.3 ? f * 6 : 0);
  };
  const X0 = -800, X1 = -200, Z0 = hz - 80, Z1 = 300, res = m.lo ? 40 : 90;
  m.grid(['rock', { color: 0x8a8070, scale: 6, proj: 'world' }], res, res, (u, v) => { const x = lerp(X0, X1, u), z = lerp(Z1, Z0, v); return [x, land(x, z), z]; },
    { su: 600, sv: 700, color: (u, v, p) => { const g = smooth((p[1] - 12) / 14) * (0.6 + 0.4 * n(p[0] * 0.05, p[2] * 0.05)); const s = 1 - smooth((p[1] - SEA) / 4); return [lerp(1, 0.45, g) + s * 0.3, lerp(1, 0.75, g) + s * 0.25, lerp(1, 0.35, g) + s * 0.1]; } });
  // lighthouse
  const ly = land(hx, hz) - 2;
  m.at(hx, ly, hz, 0, () => {
    m.cyl(['stone', 0x8a8478], 7, 6, 0, 0, 0, { seg: 20 });
    m.lathe(['plaster', 0xf0ece2], [[5, 6], [4.6, 12], [3.4, 34], [4.4, 35], [4.4, 36], [0, 36]], 0, 0, 0, { seg: 24 });
    m.cyl(['plaster', 0xb03a2a], 4.25, 5, 0, 18, 0, { r2: 3.95, seg: 24 });
    m.cyl('iron', 4.4, 0.2, 0, 37.2, 0, { seg: 24, open: true });
    m.noShadow(() => m.cyl(glow(0xffe0a0, 4), 2.6, 4, 0, 36, 0, { seg: 16 }));
    for (let i = 0; i < 8; i++) m.b('iron', 0.2, 4, 0.2, Math.cos(i / 8 * TAU) * 2.7, 36, Math.sin(i / 8 * TAU) * 2.7, { bevel: 0 });
    m.cyl(['roof', 0x8a2a20], 3.4, 3.5, 0, 40, 0, { r2: 0.2, seg: 16 });
    m.b(['plaster', 0xf0ece2], 10, 6, 7, -10, 2, 4); m.ext(['roof', 0x8a2a20], [[-5.5, 8], [5.5, 8], [0, 11.5]], 8, -10, 0, 4);
  });
  // cottages along the shore of the point
  for (let i = 0; i < 16; i++) {
    const t = 0.25 + r() * 0.6, z = lerp(hz, 200, t), x = lerp(hx, -560, t * t) + lerp(45, 220, t) * r.range(0.45, 0.7), y = land(x, z);
    if (y < 2) continue;
    m.at(x, y - 1, z, r() * 3, () => { m.b(['woodPainted', r.pick([0xe8d8b0, 0xa8c4cc, 0xd8b0a0])], 9, 6, 7); m.ext(['roof', 0x7a4a3a], [[-5, 6], [5, 6], [0, 9.5]], 8); });
  }
  // far hills across the bay
  for (const [cx, cz, R, h] of [[1300, -500, 500, 70], [-1300, -900, 600, 90]])
    m.grid(['rock', { color: 0x6a7a80, scale: 10 }], 24, 12, (u, v) => { const a = u * TAU, q = 1 - v; const x = cx + Math.cos(a) * R * q, z = cz + Math.sin(a) * R * 0.5 * q; return [x, SEA - 10 + (1 - q * q) * h * (0.5 + n.fbm(x * 0.004, z * 0.004)), z]; }, { flip: true, su: 500, sv: 200 });
}

async function life(m, c) {
  const r = rng(21);
  const box = (hw, z0, z1) => `(1.0 - smoothstep(${(hw - 0.3).toFixed(2)}, ${(hw + 0.3).toFixed(2)}, abs(p.x))) * smoothstep(${(z0 - 0.3).toFixed(2)}, ${(z0 + 0.3).toFixed(2)}, p.y) * (1.0 - smoothstep(${(z1 - 0.3).toFixed(2)}, ${(z1 + 0.3).toFixed(2)}, p.y))`;
  const air = await morning(c, { level: SEA, sun: DAY.sun, shore: WALLZ - 14, bow: 1400, deck: `return max(${box(HW, END, 20)}, ${box(EW, EZ, END)});` });
  // gulls
  const n = m.n_(10, 0.4);
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.15, 0.45, 0.08, 0.12, 0.9, -0.02, -0.1, 0, 0, -0.15, 0.45, 0.08, -0.12], 3)); wing.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 4]); wing.computeVertexNormals();
  const gm = ['matte', { color: 0xf0f0ec, side: 'double' }];
  const L = many(c, wing, gm, n, { shadow: false }), R = many(c, wing, gm, n, { shadow: false }), Bd = many(c, G.sphere(0.12, { seg: 8 }), gm, n, { shadow: false });
  const birds = Array.from({ length: n }, () => ({ a: r() * TAU, R: r.range(15, 45), y: r.range(8, 22), s: r.range(0.12, 0.22) * (r() < 0.5 ? 1 : -1), cz: r.range(-110, -30), ph: r() * 6 }));
  // sails far out
  const boats = [[160, -420], [-90, -600], [320, -260]].map(([x, z], i) => part(m, p => { p.box(['woodPainted', 0xe8e4da], 2.4, 1.2, 8, 0, 0.3, 0); p.cyl('wood', 0.1, 11, 0, 0.5, 0.5); p.ext(['fabric', { color: 0xf4f0e6, side: 'double' }], [[0.4, 1.8], [0.4, 11], [-3.6, 1.8]], 0.05, 0, 0, 0, { ry: -H }); p.ext(['fabric', { color: 0xf4f0e6, side: 'double' }], [[0.8, 1.6], [0.8, 9], [3.8, 1.4]], 0.05, 0, 0, 0, { ry: -H }); }, x, SEA, z));
  boats.forEach((b, i) => { b.rotation.y = 1 + i; b.userData.dynamic = true; });
  // Warm light thrown back onto the faces from the landward side, where the sun cannot reach.
  const fill = light(c, { type: 'spot', pos: [-2.5, 2.4, EZ + 4.5], target: [0, 1.5, EZ + 1], angle: 0.6, penumbra: 0.8, color: 0xffd4a8, intensity: 0, range: 9, cast: false, haze: 0, bounce: false, dynamic: true });
  const late = c.game.things.late; let was = false;
  return { update(dt, t) {
    air.update(t);
    birds.forEach((b, i) => {
      const a = b.a + t * b.s, x = Math.cos(a) * b.R, z = b.cz + Math.sin(a) * b.R, y = b.y + Math.sin(t * 0.5 + b.ph) * 1.5;
      const yaw = Math.atan2(-Math.sin(a) * b.s, Math.cos(a) * b.s), fl = Math.sin(t * 0.7 + b.ph) > 0 ? Math.sin(t * 7 + b.ph) * 0.5 : 0.12;
      L.put(i, x, y, z, 0, yaw, fl); R.put(i, x, y, z, 0, yaw + PI, fl); Bd.put(i, x, y, z, 0, yaw, 0, 0.8, 0.8, 2.6);
    });
    L.done(); R.done(); Bd.done();
    boats.forEach((b, i) => { b.position.x += dt * 1.2; b.rotation.z = Math.sin(t * 0.8 + i) * 0.05; });
    // for the last image the sun sinks behind the pier
    const on = late.v > 0.5;
    const me = c.game.me; fill.set({ intensity: !on && me && me.p[2] < END + 5 ? 22 : 0 });
    if (on !== was) { was = on; c.R.setLook('dawn', on ? LATE : DAY, 0); air.set(on ? EVENING : MORNING, (on ? LATE : DAY).sun); }
  } };
}
