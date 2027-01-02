// A long avenue for journeys by car. Each journey has its own quarter of the city:
// the quiet streets where the Murdochs live, the bright downtown the cab crosses,
// the corner by the automat where the inspector parks, and the works toward the edge.
import { rng, clamp, damp, wrap } from '../../core/util.js';
import { vehicleThing } from '../../sets/common.js';
import { scene } from './lib/scene.js';
import * as A from './lib/arch.js';
import { KERB, N, S as SOUTH, E, W, block, floor, dial, frame, row, fittings, host, walls } from './lib/plan.js';
import { palette, sheet, PANES, lampGlow, wear, wires, namepost, shopView } from './lib/street.js';
import { streetName } from './lib/paint.js';
import { veils } from './lib/air.js';
import { T } from './lib/tuning.js';
import { cabin } from './cabin.js';
import { pools } from './lib/light.js';
import { graded } from './lib/grade.js';
import * as F_ from './fronts.js';

const { PI, H } = A;
export const HALF = 7, FACE = 11, LANE = -3, KERBSIDE = -5.4;
const XH = 6, XW = 3.5, REACH = 110, Y = KERB, EL = 8.2;

const BASE = {
  fog: 0.013, fogH: 0.035, fogCol: [0.008, 0.010, 0.007], fogMax: 0.95, skyHor: [0.009, 0.012, 0.009], skyGlow: [0.016, 0.016, 0.007],
  sun: [42, 160], sunI: 0.1, sunCol: [0.6, 0.8, 0.62], amb: [0.024, 0.032, 0.025], gnd: [0.012, 0.013, 0.007], envI: 0.07,
  haze: 0.5, vol: 0.8, wet: 0.9, lamps: 1, lampCast: 0.7, lampCol: [1, 0.86, 0.45], coolCast: 0.4, coolCol: [0.75, 0.95, 0.82], tame: 0.2,
  shadow: [0.92, 1.08, 0.95], mid: [1.05, 1.09, 0.82], high: [1.03, 1.05, 0.92], lift: [0, 0, 0], toe: 0.02, con: 1.18, vig: 0.9,
  olive: 0.8, rim: [0.03, 0.04, 0.034], rimL: 0.5, fill: [0.012, 0.013, 0.012], meter: 0.008, exposure: 1.0,
};

const ENV = { shadowRange: 40, bake: false };

// The quarters. `cross` lists the side streets; `el` the one carrying the elevated railway.
const QUARTERS = {
  home: {
    name: 'CALDER AVE', sides: ['WEXLER ST', 'ORCHARD ST', 'HALE ST', 'BRANDT ST', 'LINDEN ST', 'ASH ST'],
    cross: [-85, 10, 150, 285, 400], el: 150, surface: 'asphalt',
    styles: ['brownstone', 'tenement', 'victorian', 'warehouse', 'brownstone', 'office'], low: 14, high: 30, lit: [0.1, 0.3], signs: 0.12, arch: { blade: false },
    traffic: 0.8, parked: 0.35, crowd: 0.5, lamp: 0, lampGap: 26, gain: { window: 0.7, shop: 0.3, sign: 0.4, street: 0.7, fill: 0.7, flood: 0.7 },
    look: { fog: 0.014, fogCol: [0.007, 0.008, 0.005], lampCol: [1, 0.88, 0.45], olive: 0.9 },
    cabin: { key: 0xe8e0c8, sweep: 0xffc868, own: true, k: 1.3 },
    rig: { gain: 1.3, lock: 'camera', elevation: 12, elRange: [0, 25], color: [1.08, 1.0, 0.86], keep: 0.3 },
  },
  town: {
    name: 'MAIN ST', sides: ['CROSSTOWN', 'AVENUE C', 'FREMONT ST', 'AVENUE K', 'MERCER ST', 'AVENUE G', 'PELL ST'],
    cross: [-85, 20, 120, 215, 300, 400, 500], el: 120, surface: 'asphalt',
    styles: ['hotel', 'deco', 'tenement', 'office', 'victorian', 'hotel', 'tenement'], low: 20, high: 58, lit: [0.25, 0.5], signs: 0.7, arch: {},
    traffic: 1.4, parked: 0.3, crowd: 1, lamp: 2, lampGap: 24, gain: { window: 0.7, shop: 0.45, sign: 0.6, street: 0.6, fill: 0.6, flood: 0.6 },
    look: { fog: 0.012, lampCast: 0.5, coolCast: 0.3, tame: 0.15, olive: 0.7 },
    cabin: { key: 0xe8e4d0, sweep: 0xffb070, rim: 0x90b8c0, own: true, haze: { color: [0.06, 0.075, 0.062], k: 1.2 } },
    rig: { gain: 1.15, lock: 'camera', elevation: 14, elRange: [0, 28], color: [1.0, 1.02, 0.92], keep: 0.3 },
  },
  corner: {
    name: 'DOYLE AVE', sides: ['KESSLER ST', 'MARKET ST', 'VOSS ST', 'HALE ST', 'PELL ST', 'ASH ST'],
    cross: [-85, 52, 160, 270, 400, 500], el: 52, surface: 'asphalt',
    styles: ['tenement', 'warehouse', 'tenement', 'office', 'victorian'], low: 14, high: 34, lit: [0.15, 0.35], signs: 0.3, arch: {},
    traffic: 0.7, parked: 0.4, crowd: 0.8, lamp: 0, lampGap: 26, gain: { window: 0.65, shop: 0.35, sign: 0.5, street: 0.6, fill: 0.6, flood: 0.6 },
    look: { fog: 0.015 },
    cabin: { key: 0xffd8a8, sweep: 0xffc070 },
  },
  edge: {
    name: 'CANAL RD', sides: ['FOUNDRY ST', 'GASWORKS RD', 'WHARF ST', 'TANNER ST', 'MILL ST', 'KILN ST', 'SLAG RD'],
    cross: [-85, 30, 140, 250, 390, 500], el: 140, surface: 'asphalt',
    styles: ['warehouse', 'industrial', 'warehouse', 'tenement', 'industrial'], low: 12, high: 28, lit: [0.05, 0.2], signs: 0.08, arch: { blade: false, grime: 1.4 },
    traffic: 0.5, parked: 0.15, crowd: 0.2, lamp: 0, lampGap: 32, gain: { window: 0.6, shop: 0.25, sign: 0.35, street: 0.6, fill: 0.6, flood: 0.6 },
    look: { fog: 0.017, fogCol: [0.008, 0.011, 0.009], skyHor: [0.008, 0.012, 0.011], mid: [1.02, 1.1, 0.86], shadow: [0.9, 1.08, 1.0], lampCol: [1, 0.82, 0.45] },
    cabin: { key: 0xe8dcc0, sweep: 0xffb060, rim: 0x80c0b0 },
  },
};
const BY_SEED = { 78: 'town', 81: 'corner', 91: 'edge' };
export const quarterOf = o => QUARTERS[o.quarter] ? o.quarter : BY_SEED[o.seed] || (o.car === 'cab' ? 'town' : o.len && o.len <= 320 ? 'home' : 'corner');

// Where the Murdochs' door stands for a given length of avenue.
export const homeAt = (len = 300) => frame(-FACE - 0.6, len - 70, E, Y);
export const STOOP = F_.STOOP;
export const OPENING = 62; // the lamp the drive home opens on

function plan(o) {
  const len = o.len || 420, seed = o.seed || 77, id = quarterOf(o), Q = QUARTERS[id], r = rng(seed), drop = len - 70;
  const z0 = -200, z1 = len + (o.deadEnd ? 200 : 120);
  const heroes = Object.entries(o.hero || {}).map(([hid, h]) => ({ id: hid, side: h[0], z: h[1], w: h[2], p: h[3] || {} }));
  const cross = Q.cross.filter(z => z < z1 - 30 && Math.abs(z - drop) > 28 && !heroes.some(h => Math.abs(h.z - z) < h.w / 2 + 14));
  // stretches between side streets
  const spans = []; let a = z0;
  for (const z of cross) { spans.push([a, z - XH]); a = z + XH; }
  spans.push([a, z1]);
  return { len, seed, id, Q, r, drop, z0, z1, cross, spans, heroes, el: cross.includes(Q.el) ? Q.el : null };
}

function layout(P, o) {
  const { Q, r, spans, z0, z1, drop } = P, B = [], hosts = {}, lots = { '-1': [], 1: [] };
  const still = { fixed: true };
  const common = { low: Q.low, high: Q.high, styles: Q.styles, lit: Q.lit, signs: Q.signs, width: [11, 20], depth: [14, 20], gap: 0.3, extra: { ...still, arch: Q.arch } };
  const free = (side, a, b) => !P.heroes.some(h => h.side === side && a < h.z + h.w / 2 && b > h.z - h.w / 2);
  const take = (side, a, b, p) => { if (free(side, a, b) && spans.some(([s0, s1]) => a >= s0 + XW - 0.01 && b <= s1 - XW + 0.01) && !lots[side].some(([c, d]) => a < d && b > c)) { lots[side].push([a, b, p]); return true; } return false; };
  for (const h of P.heroes) lots[h.side].push([h.z - h.w / 2, h.z + h.w / 2, { id: h.id, h: 24, d: 16, style: 'tenement', lit: 0.4, ...h.p }]);
  const H_ = (id, side, z, w, d, h, p, back = 0) => { if (!take(side, z - w / 2, z + w / 2, null)) return null; return (hosts[id] = host(B, id, side * (FACE + back), z, side > 0 ? W : E, w, d, h, p)); };
  const spanAt = z => spans.find(([a, b]) => z > a && z < b) || spans[0];

  // fronts built by hand
  if (P.id === 'home') {
    H_('home', -1, drop, 14, 16, 17, { style: 'brownstone', seed: 301, G: 5.4, crown: 'mansard', lit: 0.25, arch: { col: 0x6a5444, quoins: true } }, 0.6);
    H_('works', 1, 62, 30, 18, 20, { style: 'warehouse', seed: 302, G: 7, crown: 'tank', lit: 0.1, arch: { col: 0x5e5a50, surf: 'concrete' } });
    H_('mains', -1, OPENING + 6, 56, 18, 24, { style: 'warehouse', seed: 303, G: 8.4, crown: 'flat', lit: 0.1, arch: { col: 0x66625a, surf: 'concrete' } }, -1.6);
    H_('works3', 1, 112, 22, 18, 20, { style: 'industrial', seed: 304, G: 7, crown: 'works', lit: 0.1 });
    H_('opposite', 1, drop - 5, 16, 16, 17, { style: 'victorian', seed: 305, G: 5.2, crown: 'mansard', lit: 0.2, arch: { col: 0x6a6458 } });
  } else if (P.id === 'town') {
    H_('diner', -1, 70, 14, 14, 20.4, { style: 'tenement', seed: 311, G: 4.8, crown: 'roofsign', lit: 0.4, sign: 'HOTEL' });
    H_('bar', 1, 170, 12, 14, 24, { style: 'victorian', seed: 312, G: 4.8, crown: 'turret', lit: 0.4 });
    H_('diner2', 1, 255, 14, 14, 27, { style: 'office', seed: 313, G: 4.8, crown: 'billboard', lit: 0.4 });
    take(-1, 150, 172, { id: 'picture', style: 'theatre', h: 24, d: 20, sign: 'FREMONT', lit: 0.5, hero: true, arch: { neon: 0xffa040 } });
    take(1, 60, 80, { id: 'grand', style: 'hotel', h: 48, d: 20, sign: 'ROYAL', lit: 0.5, hero: true, crown: 'roofsign', flood: 0.8 });
    take(-1, 240, 262, { id: 'picture2', style: 'theatre', h: 22, d: 20, sign: 'PALACE', lit: 0.5, hero: true, arch: { neon: 0xff5a3a } });
  } else if (P.id === 'corner') {
    const [, e] = spanAt(20);
    H_('automat', -1, e - XW - 8, 16, 16, 17, { style: 'tenement', seed: 321, G: 5.2, crown: 'tank', lit: 0.25, exposed: [true, false, false, true] });
    H_('bar', 1, 18, 12, 14, 20, { style: 'victorian', seed: 322, G: 4.8, crown: 'clutter', lit: 0.3 });
    take(1, e - XW - 16, e - XW, { id: 'across', style: 'office', h: 24, d: 16, lit: 0.3, hero: true, sign: 'LOANS' });
  } else {
    H_('works', 1, 80, 24, 20, 20, { style: 'industrial', seed: 331, G: 7, crown: 'works', lit: 0.1 });
    H_('works2', -1, 190, 22, 20, 18, { style: 'warehouse', seed: 332, G: 7, crown: 'sawtooth', lit: 0.1 });
    H_('diner', -1, 100, 12, 14, 14, { style: 'warehouse', seed: 333, G: 4.8, crown: 'falsefront', lit: 0.1 });
  }

  spans.forEach(([s0, s1], i) => {
    const a = i ? s0 + XW : s0, b = i < spans.length - 1 ? s1 - XW : s1, far = b < -60 || a > P.len - 20;
    for (const side of [-1, 1]) {
      const L = lots[side].filter(([c, d]) => c >= a - 0.01 && d <= b + 0.01);
      const thin = P.id === 'edge' && a > 200 ? { low: 8, high: 18 } : {};
      row(B, r, { ...common, ...thin, at: side * FACE, face: -side, from: a, to: b, lots: L, tag: side > 0 ? 'e' : 'w', extra: far ? { ...still, solid: false, arch: Q.arch } : common.extra });
      // along the side streets
      const [x0, x1] = side < 0 ? [-REACH + 10, -FACE - 21] : [FACE + 21, REACH - 10];
      const back = { ...common, width: [14, 24], depth: [12, 16], extra: { ...still, solid: false, arch: Q.arch }, signs: Q.signs * 0.6 };
      if (i) row(B, r, { ...back, along: 'x', at: a, face: -1, from: x0, to: x1, tag: 'x' });
      if (i < spans.length - 1) row(B, r, { ...back, along: 'x', at: b, face: 1, from: x0, to: x1, tag: 'x' });
      // taller masses behind
      for (let z = a + 30; z < b - 25; z += 40) {
        const w = r.range(20, 28), h = Math.round(r.range(Q.high, Q.high * 2.2) / 3.4) * 3.4;
        const style = P.id === 'edge' ? r.pick(['chimney', 'industrial', 'warehouse']) : r.pick(['deco', 'gothic', 'office', 'spire', 'hotel']);
        B.push({ id: `f${B.length}`, x: side * r.range(52, 80), z, w: style === 'chimney' ? 10 : w, d: style === 'chimney' ? 10 : w, h: style === 'chimney' ? h * 1.3 : h, yaw: side > 0 ? W : E, style, seed: r.int(1, 1e6), solid: false, fixed: true, lit: 0.3, ...(r() < 0.25 ? { flood: 0.8 } : {}) });
      }
    }
  });
  for (const b of B) if (b.sign && (b.style === 'hotel' || b.style === 'deco') && !b.hero) b.sign = r.pick(['HOTEL', 'ROOMS', 'GRAND', 'MAJESTIC', 'BANK']);
  // what closes the view
  const end = (z, yaw, n) => {
    for (let i = -1; i <= 1; i++) B.push({ id: `end${n}${i + 1}`, x: i * 26, z, w: 25, d: 20, h: i ? r.range(24, 40) : 46, yaw, style: i ? r.pick(Q.styles) : P.id === 'edge' ? 'industrial' : 'deco', crown: i ? '' : P.id === 'edge' ? 'works' : 'clock', seed: 500 + n * 10 + i, lit: 0.35, fixed: true, solid: false, flood: i ? 0 : 1 });
    B.push({ id: `spire${n}`, x: 30 * (n ? 1 : -1), z: z + (n ? 60 : -60), w: 30, d: 30, h: 120, yaw, style: P.id === 'edge' ? 'industrial' : 'spire', seed: 600 + n, lit: 0.4, fixed: true, solid: false, max: 140, flood: 1.2 });
  };
  end(z0 - 14, SOUTH, 0);
  if (!o.deadEnd) end(z1 + 14, N, 1);
  for (const z of P.cross) for (const s of [-1, 1]) B.push({ id: `xe${B.length}`, x: s * (REACH + 12), z, w: 30, d: 20, h: r.range(24, 50), yaw: s > 0 ? W : E, style: r.pick(Q.styles), seed: r.int(1, 1e6), lit: 0.3, fixed: true, solid: false });
  return { B, hosts };
}

export default base => ({
  ...base, look: 'night', ...graded(BASE, ENV),
  mats: ['iron', 'rust', 'corrugated'],
  build(k, o) {
    const P = plan(o), { Q, len, drop, cross, spans, z0, z1 } = P, { B, hosts } = layout(P, o), F = fittings(k), r = rng(P.seed + 5);
    k.vary(graded({ ...BASE, ...Q.look }, ENV, Q.rig || { lock: 'camera' }));

    // ---- ground
    const blocks = [];
    for (const [a, b] of spans) for (const s of [-1, 1]) {
      blocks.push(s < 0 ? [-REACH, a, -HALF, b] : [HALF, a, REACH, b]);
      const c0 = Math.max(a, -45), c1 = Math.min(b, len - 35);
      if (c1 > c0) floor(k, s * HALF, c0, s * (FACE + 6), c1);
    }
    k.area(-FACE - 0.5, -40, FACE + 0.5, len - 40);
    k.bounds = [-30, 0, -40, 30, 60, len - 40];
  
    // ---- the car
    const kind = o.car || 'sedan';
    // the inspector's car is all black
    const car = vehicleThing(k, 'car', kind, LANE, -30, SOUTH, { ghost: true, color: o.color ?? (P.id === 'home' ? 0x101214 : undefined), variant: o.variant, color2: o.color2 ?? (P.id === 'home' ? 0x14161a : undefined), beam: true, seed: 7 });
    car.ops[0].lod = 0; // cameras ride inside, so it needs its cabin at every tier
    k.path('route', [[-3, 0, 40], [-3, 0, 120], [-3, 0, 200], [-3, 0, 280], [-3, 0, len - 70]]);
    k.mark('start', LANE, -30, SOUTH); k.mark('drop', -8.5, drop, W, Y);

    for (const id in hosts) walls(k, hosts[id]);

    // ---- the Murdochs' stoop
    if (hosts.home) {
      const f = hosts.home, S = STOOP;
      f.box(k, 0, -Y, S.land / 2, S.w, S.sill + Y, S.land, { cam: false });
      const [x, z] = f(0, S.land + S.run / 2); block(k, x, Y - 0.3, z, S.w, S.sill + 0.3, S.run, { yaw: f.yaw + PI, ramp: S.sill, cam: false });
      f.mark(k, 'stoop', 0, S.land + S.run + 0.4, PI); f.mark(k, 'doorstep', 0, 0.5, PI, S.sill);
      k.mark('kerb', KERBSIDE, drop - 1.5, SOUTH); k.mark('alight', KERBSIDE - 1.9, drop - 1.4, W, Y);
      dial(k, 'fdoor', 0);
    }

    // ---- furniture
    const clear = [];  // kerbs kept free of parked cars
    const busy = (x, z) => Object.values(hosts).some(f => Math.sign(f.x) === Math.sign(x) && Math.abs(f.z - z) < (f === hosts.home ? 5 : f === hosts.opposite ? 6 : f === hosts.mains ? f.w / 2 + 1 : 0));
    spans.forEach(([a, b], i) => {
      for (const s of [-1, 1]) {
        const n = Math.max(1, Math.round((b - a) / Q.lampGap));
        for (let j = 0; j < n; j++) {
          let z = a + (j + (s > 0 ? 0.7 : 0.3)) * (b - a) / n;
          if (busy(s, z)) z += 7;
          F.lamp(s * (HALF + 0.55), z, s > 0 ? W : E, { variant: Q.lamp, solid: false, baked: true, k: 0.8, i: 1.3, angle: 1.1 });
        }
        if (i && b - a > 30) {
          // odds and ends, fewer where the quarter is poor
          const put = (kd, z, inset, yaw, p) => { if (!busy(s, z) && z > -70 && z < len) F(kd, s * (HALF + inset), z, yaw, { solid: false, ...p }); };
          const any = () => r.range(a + 8, b - 8), face = s > 0 ? W : E;
          put('hydrant', a + 5, 0.6, face);
          if (r() < 0.7) put('trash', b - 6, 0.65, r() * 6);
          if (P.id === 'edge') { for (let j = 0; j < 3; j++) put(r.pick(['crates', 'barrel', 'ashcan']), any(), 3.2, face); if (r() < 0.5) put('callbox', any(), 0.6, -face); continue; }
          if (r() < 0.6) put('mailbox', a + 9, 0.7, -face);
          if (r() < 0.5 * Q.crowd + 0.2) put('phoneBooth', any(), 3.2, face);
          if (r() < 0.6 * Q.crowd) put('newsstand', b - 12, 1.4, -face);
          if (r() < 0.5) put('bench', any(), 0.9, -face);
          if (r() < 0.4 * Q.crowd) put('cart', any(), 1.2, -face);
          if (P.id === 'town' && i % 2) put('subwayEntrance', (a + b) / 2 + 6, 1.7, 0);
          if (r() < 0.5) { const z = any(); put('ashcan', z, 3.4, 0); put('ashcan', z + 0.75, 3.4, 1); }
        }
      }
    });
    for (const z of cross) {
      for (const s of [-1, 1]) {
        F('signal', s * (HALF + 0.7), z + s * (XH + 0.7), 0, { node: [0, z], solid: false });
        for (const d of [30, 62, 94]) F.lamp(s * d, z + (d % 4 ? 1 : -1) * (XH + 0.55), d % 4 ? N : SOUTH, { variant: 0, solid: false });
      }
    }
    if (hosts.home) {
      clear.push([-8, drop - 22, 0, drop + 16], [0, drop - 24, 8, drop + 4]);
      const unlamp = (z0, z1) => { for (let i = F.lamps.length - 1; i >= 0; i--) { const l = F.lamps[i]; if (l.x < 0 && l.x > -10 && l.z > z0 && l.z < z1) { F.lamps.splice(i, 1); F.list.splice(F.list.indexOf(l.p), 1); } } };
      unlamp(drop - 14, drop + 10); unlamp(OPENING - 16, OPENING + 12);
      F.lamp(-(HALF + 0.55), drop - 7, E, { variant: 0, solid: false, baked: true, k: 0.6, i: 0.7 }); F.lamp(-(HALF + 0.55), OPENING, E, { variant: 0, solid: false, baked: true, k: 0.8, i: 1.2 });
    }
    if (P.id === 'corner') {
      clear.push([-8, -45, 0, 50], [0, 5, 8, 35]);
      F('newsstand', -(HALF + 1.4), 8, E, { solid: false }); F('phoneBooth', HALF + 3.2, 30, W, { solid: false });
    }
    if (P.id === 'home') clear.push([-8, 10, 0, drop]);

    // ---- traffic
    const escort = { x: LANE, z: -30, yaw: 0, v: 0, axis: 'z', dir: 1, share: P.id === 'home' ? 1 : 2 };
    const roads = [{ axis: 'z', at: 0, from: z0, to: z1, width: HALF * 2, surface: Q.surface, lane: 3 },
      ...cross.map((z, i) => ({ axis: 'x', at: z, from: -REACH, to: REACH, width: XH * 2, surface: i % 2 ? 'cobble' : 'asphalt', park: false }))];
    const lamps = Object.entries(hosts).map(([id, f]) => { const [x, y, z] = f.p(0, 2.5, 2); return { x, y, z, color: id.startsWith('works') ? 0xffb060 : id.startsWith('bar') ? 0xff7040 : 0xffc880, k: 0.6, pool: 8, size: 2, glint: 1.3, baked: true }; });
    if (P.el !== null) for (const x of [-5, 5]) lamps.push({ x, y: EL - 2, z: P.el, color: 0xffc070, k: 1.2, pool: 12, size: 1.5, glint: 1.5, baked: true });
    k.city({ seed: P.seed, buildings: B, view: {
      streets: { kerb: Y, roads, blocks, signalShare: 1, props: { only: [], extra: F.list, lampColor: 0xffc070 } },
      traffic: o.traffic === false ? false : { density: Q.traffic, parked: Q.parked, clear, escort, range: 150, seed: P.seed },
      lamps, gain: Q.gain, skyline: { height: P.id === 'edge' ? 0.7 : 1, fogK: 1.3 },
    } });

    // tells the traffic where the car is, and eases a driven car off the kerbs
    k.thing('road', { at: [0, -50, 0], v: 0, tick: (th, dt, g) => {
      const c = g.things.car, t = g.task;
      if (t?.b.k === 'travel' && t.th === c && dt > 0) {
        const lim = HALF - 1.3, over = Math.abs(c.pos[0]) - lim;
        if (over > 0) { c.pos[0] -= Math.sign(c.pos[0]) * over; }
        const edge = clamp((Math.abs(c.pos[0]) - (lim - 1.2)) / 1.2, 0, 1), out = Math.sin(c.yaw) * Math.sign(c.pos[0]);
        if (edge > 0 && out > 0) c.yaw -= Math.sign(c.pos[0]) * edge * T.laneKeep * dt * clamp(Math.abs(t.v) / 4, 0, 1);
        // nobody turns round on this errand
        const y = wrap(c.yaw); if (Math.abs(y) > 0.6) c.yaw = damp(y, Math.sign(y) * 0.6, 6, dt);
      }
      escort.x = c.pos[0]; escort.z = c.pos[2]; escort.yaw = c.yaw; escort.v = Math.max(0, c.speed || 0);
    } });

    // ---- shots carried with the car
    const rel = { rel: 'car' };
    k.shot('chase', [2.6, 1.15, 6.4], [0, 0.95, 0], { ...rel, fov: 42, ap: 0.15 });
    k.shot('hood', [0, 1.42, 2.6], [0, 1.25, 0], { ...rel, fov: 32, ap: 0.3 });
    k.shot('side', [2.7, 1.35, 0.35], [0, 1.2, 0], { ...rel, fov: 38, ap: 0.3 });
    k.shot('sideL', [-2.7, 1.35, 0.35], [0, 1.2, 0], { ...rel, fov: 38, ap: 0.3 });
    k.shot('rear', [0.9, 1.9, -6.2], [0, 1.2, 4], { ...rel, fov: 52, ap: 0.1 });
    k.shot('high', [6, 9, -10], [0, 0, 6], { ...rel, fov: 55, ap: 0, ...(P.el === null ? {} : { fn(g, t, rig) {
      // ducks beneath the railway
      const v = rig.authored(g, { pos: [6, 9, -10], at: [0, 0, 6], ...rel, fov: 55, ap: 0 }, t), d = Math.abs(v.pos[2] - P.el);
      v.pos[1] = Math.min(v.pos[1], EL - 2.6 + Math.max(0, d - 8) * 0.4); return v;
    } }) });
    k.shot('inside', [0, 1.36, 0.5], [0, 1.24, 0], { ...rel, fov: 68, ap: 0.3 });
    k.shot('backseat', [0, 1.4, -1.1], [0, 1.25, 3], { ...rel, fov: 58, ap: 0.2 });

    k.extra.ave = { P, F, hosts, escort };
    scene(k, draw, { seed: P.seed, playExp: T.driveExp });
  },
});

// ---------------------------------------------------------------- drawing
async function draw(S, m) {
  const { P, F, hosts, escort } = S.k.extra.ave, Q = P.Q, r = rng(P.seed + 9), c = S.thing('car');
  palette(S, { brick: ['scan:pressed', { color: 0x6e5040 }], brickDark: ['scan:soot', { color: 0x4a3a32 }], ashlar: ['scan:dressed', { color: 0x6e6a5c, grime: 1.2 }], conc: ['scan:poured', { color: 0x66645a, grime: 1.5 }],
    stone: ['scan:dressed', { color: 0x8c8676, grime: 1.1 }], granite: ['scan:dressed', { color: 0x5c5a56, grime: 1.2 }], girder: ['painted', { color: 0x3c463a, seam: false, wear: 1.5 }] });
  const lit = { ...PANES, v0: [384, 192, shopView(0)], v1: [384, 192, shopView(1)], v2: [384, 192, shopView(2)], v3: [384, 192, shopView(3)], ...F_.pictures(P.id) };
  const flat = { ave: [384, 72, streetName(Q.name)], ...F_.boards(P.id) };
  P.cross.forEach((z, i) => { flat['x' + i] = [384, 72, streetName(Q.sides[i % Q.sides.length])]; });
  const [, art] = await Promise.all([S.furnish(), S.art('cab', { mat: false })]);
  const A_ = await sheet(S, { lit, flat }, { k: 1.0, flatLit: 0.07, views: true });

  escort.x = c.pos[0]; escort.z = c.pos[2];
  lampGlow(S, F, { color: 0xffc070, k: 0.16, halo: 2.2 });
  pools(S, F, { color: 0xffc070, max: S.tier(2, 4, 6, 10), shadows: 0 });
  S.haloOpts = { fog: 0.008 };
  // shafts under the few lamps nearest the car
  const near = F.lamps.filter(l => Math.abs(l.x) < 10);
  if (S.hi) {
    const pool = [0, 1, 2, 3].map(() => S.shaft([0, -20, 0], { dir: [0, -1, 0], length: 4.3, radius: 2.8, radius0: 0.25, color: 0xffc070, intensity: 0.2 }));
    S.on(() => { const L = near.filter(l => Math.abs(l.z - c.pos[2]) < 50).sort((a, b) => Math.abs(a.z - c.pos[2]) - Math.abs(b.z - c.pos[2])); pool.forEach((h, i) => { const l = L[i]; if (l) h.set({ pos: [l.x, l.y - 0.15, l.z] }); h.k(l ? 1 : 0); }); });
  }

  // wear on the road and the pavements
  for (const [a, b] of P.spans) {
    const a0 = Math.max(a, -60), b0 = Math.min(b, P.len);
    if (b0 <= a0) continue;
    for (const s of [-1, 1]) { wear(S, s * 6, a0, s * 6.8, b0, Math.round((b0 - a0) / 20), ['grime', 'papers', 'leaves'], 0.012, [0.8, 1.6]); wear(S, s * 7.5, a0, s * 10.5, b0, Math.round((b0 - a0) / 16), ['stain', 'crack', 'papers', 'newspaper'], Y + 0.01, [0.6, 1.4]); }
    wear(S, -6, a0, 6, b0, Math.round((b0 - a0) / 18), ['crack', 'oil', 'manhole', 'stain'], 0.012, [0.9, 2]);
    if (P.id !== 'town') for (let z = a0 + 20; z < b0 - 10; z += r.range(35, 60)) wires(S, [-FACE, r.range(9, 12), z], [FACE, r.range(9, 12), z + r.range(-4, 4)], 2);
  }
  P.cross.forEach((z, i) => { if (z > -60 && z < P.len) namepost(S, -(HALF + 0.6), z - XH - 1.8, 0.3, A_.flat('ave'), A_.flat('x' + i)); });

  for (const id in hosts) (F_[id.replace(/\d$/, '')] || (() => {}))(S, hosts[id], A_, id);
  if (P.el !== null) F_.railway(S, P.el, { reach: REACH, half: HALF, y: EL });
  F_.extras(S, P, A_);

  // steam from the gratings
  const vents = P.spans.filter(([a, b]) => b > 0 && a < P.len - 60).slice(0, S.tier(0, 1, 3, 4));
  vents.forEach(([a, b], i) => { const z = clamp((a + b) / 2 + 13, 0, P.len - 60), x = i % 2 ? 1.2 : 5.5; S.decal('manhole', x, 0.012, z, 1); S.emit('steam', x, 0, z, { size: 0.8, rate: 0.3 }); });

  // haze down the side streets and at the ends
  const hz = P.id === 'edge' ? [0.05, 0.065, 0.05] : [0.07, 0.07, 0.04], V = [[0, 0, P.z1 - 10, 90, 50, 0, hz, 1.2], [0, 0, P.z0 + 10, 90, 50, 0, hz, 1.2]];
  for (const z of P.cross) for (const s of [-1, 1]) V.push([s * 70, 0, z, 60, 30, H, hz, 1]);
  veils(S, V, { scale: 0.02, near: 10, k: 0.45 });

  // once the car has drawn up at the door, the road falls quiet
  if (hosts.home) {
    let quiet = false;
    S.on(() => {
      const tr = S.view?.traffic, q = Math.abs(c.pos[0] - KERBSIDE) < 0.05 && Math.abs(c.pos[2] - (P.drop - 1.5)) < 0.05;
      if (!tr || q === quiet) return;
      quiet = q; tr.set({ density: q ? 0 : Q.traffic });
    });
  }

  passersby(S, P);
  cabin(S, { kind: S.o.car || 'sedan', lamps: near, art, ...Q.cabin });
}

// A few people on the pavements, moved on ahead whenever the car leaves them behind.
function passersby(S, P) {
  const n = Math.round(S.tier(0, 3, 8, 12) * P.Q.crowd); if (!n || !S.c.cast?.crowd) return;
  const c = S.thing('car'), r = rng(P.seed + 3);
  // nobody wanders through the view from the parked car
  const walkable = z => P.spans.some(([a, b]) => z > a + 2 && z < b - 2) && !(P.id === 'home' && (Math.abs(z - P.drop + 5) < 14 || Math.abs(z - OPENING - 6) < 30));
  S.wait(Promise.resolve(S.c.cast.crowd(n, { area: [-10, 0, 10, 10], seed: P.seed, kind: P.id === 'edge' ? 'work' : 'night', still: 0.3 })).then(cr => {
    if (!cr) return;
    const folk = cr.figures.map((f, i) => ({ f, i, s: { speed: 0, pose: null }, v: r() < 0.3 ? 0 : r.range(1, 1.5), dir: r() < 0.5 ? 1 : -1, x: 0, z: 0, yaw: 0 }));
    const put = (q, z) => {
      let t = 0; while (!walkable(z) && t++ < 20) z += 3;
      if (!walkable(z)) z = P.drop + 12;
      const s = q.i % 2 ? 1 : -1; q.x = s * r.range(HALF + 1.6, FACE - 1.2); q.z = z;
      q.yaw = q.v ? (q.dir > 0 ? 0 : PI) : (s > 0 ? W : E) + r.range(-1, 1);
      q.s.pose = q.v ? null : r.pick(['smoke', 'idle2', 'armsCrossed', 'read']);
      q.f.root.position.set(q.x, Y, q.z); q.f.root.rotation.y = q.yaw; q.f.teleport?.();
    };
    const spread = P.id === 'corner' ? 30 : 90;
    folk.forEach((q, i) => put(q, c.pos[2] - 10 + (i + r()) / folk.length * spread));
    S.root.add(cr.root);
    S.on(dt => {
      const cz = c.pos[2];
      for (const q of folk) {
        if (!S.g.frozen) { q.z += q.v * q.dir * dt; if (!walkable(q.z)) { q.dir = -q.dir; q.yaw += PI; q.z += q.dir * 0.2; } }
        if (q.z < cz - 45) put(q, cz + spread + r() * 20); else if (q.z > cz + spread + 60) put(q, cz + r() * spread);
        q.f.root.position.set(q.x, Y, q.z); q.f.root.rotation.y = q.yaw;
        q.s.speed = S.g.frozen ? 0 : q.v; q.s.asleep = !!S.g.frozen; q.f.update(dt, q.s);
      }
    });
    S.end(() => cr.dispose());
  }));
}
