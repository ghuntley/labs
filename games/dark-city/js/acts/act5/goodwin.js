// Caldwell Street at midnight. The street crosses another by the barber's and ends before the Goodwins' house.
import { rng, clamp } from '../../core/util.js';
import { scene, seg, THREE } from './lib/scene.js';
import { has, put, pic, lit as glowing } from './lib/kit.js';
import * as A from './lib/arch.js';
import { KERB, N, S as SOUTH, E, W, block, span, floor, dial, frame, row, churn, fittings, host, walls, driven } from './lib/plan.js';
import { palette, sheet, PANES, card, lampGlow, on, lit, mark, body, gutter, wear, wires, namepost, shopfront, roomBox, barberPole, shopView, portal, portalHole, hands, clock, upheaval } from './lib/street.js';
import { arcType, type, fill, grad, dot, grime, board, streetName, dial as dialFace } from './lib/paint.js';
import { veils, mist } from './lib/air.js';
import { house, HOUSE } from './house.js';
import { pools } from './lib/light.js';
import { graded } from './lib/grade.js';
import { T as TUNE } from './lib/tuning.js';
import * as K from './lib/works.js';

const { PI, H, TAU, SEC } = A;
const HALF = 5, FACE = 8.5, XA = -40, XB = 14, XH = 5;      // the crossing and the T at the head of the street
const A0 = XA - XH - 3.5, A1 = XA + XH + 3.5, B0 = XB - XH - 3.5, B1 = XB + XH + 3.5;
const HZ = B1 + 5;                                          // front of the house
const Y = KERB;

// Frames of the fronts built by hand.
export const AT = {
  house: frame(0, HZ, N, Y),
  barber: frame(-FACE, A1 + 6, E, Y),
  clocks: frame(FACE, -8, W, Y),
  corner: frame(FACE, A0 - 6, W, Y),
  gate: frame(-15, B1 + 1.5, N, Y),
};
// Where the quarrel plays out before the mansion, in the world.
export const QUARREL = { doc: [5.6, Y, 22.9], john: [4.0, Y, 22.7], near: [4.4, Y, 22.75], thrown: [9.8, Y, 21.3], lamp: [10.25, 2.75, B1 + 0.02] };
// Inside the barber's, in its frame: u across, out toward the street.
const BW = [-4.6, 0.9], BD = 2.0, BDEPTH = 6.5;             // window span, door centre, depth of the room
const CHAIR = [-1.6, -3.0, 1.25];

const LOOK = {
  fog: 0.014, fogH: 0.04, fogCol: [0.008, 0.010, 0.006], fogMax: 0.95, skyHor: [0.009, 0.012, 0.008], skyGlow: [0.016, 0.016, 0.007],
  sun: [40, 200], sunI: 0.1, sunCol: [0.6, 0.8, 0.6], amb: [0.016, 0.022, 0.016], gnd: [0.009, 0.010, 0.005], envI: 0.06,
  haze: 0.7, vol: 0.8, wet: 0.9, lamps: 1, lampCast: 0.75, lampCol: [1, 0.88, 0.42], coolCast: 0.4, coolCol: [0.78, 0.95, 0.78], tame: 0.2, bounce: 0.8,
  shadow: [0.92, 1.08, 0.95], mid: [1.04, 1.1, 0.78], high: [1.03, 1.05, 0.9], lift: [0, 0, 0], toe: 0.02, con: 1.18, sat: 1.05, vig: 0.9,
  olive: 0.85, rim: [0.03, 0.04, 0.032], rimL: 0.5, fill: [0.012, 0.013, 0.011], meter: 0.008, exposure: 1.0,
};

const MOVERS = [
  ['mv0', [{ h: 27.2 }, { h: 17, twist: 0 }, { h: 23.8, morph: 1 }, { h: 17, morph: 0 }]],
  ['mv1', [{ h: 30.6, morph: 1 }, { h: 20.4, morph: 1 }, { h: 20.4, morph: 0 }]],
  ['mv2', [{ h: 13.6 }, { h: 27.2 }]],
  ['tw0', [{ h: 96, twist: 0.9 }, { h: 70, twist: 0 }]],
  ['tw1', [{ h: 60, twist: 0 }, { h: 88, twist: -0.8 }]],
  ['tw2', [{ h: 110 }, { h: 80, twist: 0.5 }]],
];

function layout(k, o) {
  const r = rng(64), B = [], rich = !!o.rich;
  const still = { fixed: true }, common = { low: 11, high: 24, styles: ['tenement', 'victorian', 'brownstone', 'tenement', 'hotel'], lit: [0.08, 0.28], signs: 0.06, extra: { ...still, arch: { blade: false } }, width: [9, 15], depth: [14, 18] };
  const hosts = {};
  const H_ = (id, f, w, d, h, p) => (hosts[id] = host(B, id, f.x, f.z, f.yaw, w, d, h, p));
  H_('shop', AT.barber, 12, 16, 15.5, { style: 'victorian', seed: 211, G: 4.5, crown: 'turret', lit: 0.3, exposed: [true, true, false, false], arch: { col: 0x6a5444, quoins: true } });
  H_('clocks', AT.clocks, 10, 14, 15, { style: 'tenement', seed: 212, G: 4.5, crown: 'clutter', lit: 0.25, arch: { col: 0x5a4438 } });
  H_('corner', AT.corner, 12, 16, 19, { style: 'office', seed: 213, G: 5.2, crown: 'penthouse', lit: 0.2, exposed: [true, true, false, false], arch: { pal: 'grey', col: 0x6e6a60 } });
  H_('gatehouse', AT.gate, 8, 14, 13.5, { style: 'warehouse', seed: 214, G: 5.0, crown: 'tank', lit: 0.1, arch: { col: 0x4e3a32 } });

  // before the crossing
  row(B, r, { ...common, at: -FACE, face: 1, from: -110, to: A0, tag: 'a' });
  row(B, r, { ...common, at: FACE, face: -1, from: -110, to: A0 - 12, tag: 'b' });
  // between the crossing and the head
  row(B, r, { ...common, at: -FACE, face: 1, from: A1 + 12, to: B0, tag: 'c', lots: [
    [A1 + 12.3, -8, { id: 'mv0', style: 'tenement', style2: 'deco', h: 17, d: 15, max: 40, hero: true, arch: { planH: 27.2 }, arch2: { planH: 27.2 } }],
    [-7.7, B0, { id: 'neigh', style: 'victorian', h: 17, d: 16, crown: 'mansard', lit: 0.35, hero: true, exposed: [true, false, false, true], arch: { oriel: true } }],
  ] });
  row(B, r, { ...common, at: FACE, face: -1, from: A1, to: B0, tag: 'd', lots: [
    [A1, -13.3, { id: 'mv1', style: 'brownstone', style2: 'gothic', h: 20.4, d: 16, max: 40, hero: true, exposed: [true, false, false, true], arch: { planH: 30.6, base: 'shops' }, arch2: { planH: 30.6 }, sign: '' }],
    [-13.3, -3, null],
    [-2.8, B0, { id: 'mv2', style: 'tenement', h: 27.2, d: 14, max: 40, hero: true, exposed: [true, true, false, false], arch: { planH: 27.2, base: 'entry' } }],
  ] });
  // along the crossing
  for (const s of [-1, 1]) for (const [at, face] of [[A0, 1], [A1, -1]]) row(B, r, { ...common, along: 'x', at, face, from: s < 0 ? -100 : 25, to: s < 0 ? -25 : 100, low: 14, high: 34, tag: 'x', signs: 0.5, extra: still });
  // the head of the street
  for (const s of [-1, 1]) row(B, r, { ...common, along: 'x', at: B0, face: 1, from: s < 0 ? -100 : 25, to: s < 0 ? -25 : 100, tag: 'y' });
  row(B, r, { ...common, along: 'x', at: B1, face: -1, from: -100, to: -19, tag: 'z', high: 20, signs: 0.1 });
  row(B, r, { ...common, along: 'x', at: B1, face: -1, from: 11.5, to: 100, tag: 'z', high: 20, signs: 0.1, lots: [[11.5, 24, { id: 'next', style: 'brownstone', h: 13.6, d: 14, lit: 0.2 }]] });
  // the house itself is drawn by hand; this keeps its name for anyone asking after it
  B.push({ id: 'house', x: 0, z: HZ + 20, w: 18, d: 14, h: 0, yaw: N, style: rich ? 'mansion' : 'tenement', style2: 'mansion', fixed: true, solid: false });
  // towers beyond
  [['tw0', -38, 95, 22, 70, 'deco', 'deco'], ['tw1', 46, 80, 20, 88, 'gothic', 'gothic'], ['tw2', 8, 150, 28, 80, 'deco', 'spire'], ['tw3', -120, -20, 24, 70, 'office', 'clock'], ['tw4', 125, -50, 24, 80, 'spire', ''], ['tw5', 10, -150, 26, 90, 'deco', 'lantern']]
    .forEach(([id, x, z, w, h, style, crown], i) => B.push({ id, x, z, w, d: w, h, style, crown, yaw: Math.atan2(-x, -z), seed: 700 + i * 13, lit: 0.4, fixed: true, solid: false, max: 130, flood: 0.8, arch: { planH: 110, clock: 0.4 } }));
  for (let i = 0; i < 26; i++) {
    const x = r.range(-110, 110), z = r.range(-130, 110), w = r.range(16, 24);
    if (Math.abs(x) < 45 && z < 60) continue; if (Math.abs(z - XA) < 40 || Math.abs(z - XB) < 40) continue;
    B.push({ id: 'f' + i, x, z, w, d: w, h: Math.round(r.range(24, 60) / 3.4) * 3.4, yaw: r.int(0, 3) * H, style: r.pick(['deco', 'office', 'tenement', 'gothic', 'hotel']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  }
  for (let i = -1; i <= 1; i++) B.push({ id: 'end' + i, x: i * 24, z: -124, w: 23, d: 18, h: 28 + i * 6, yaw: 0, style: 'tenement', fixed: true, seed: 40 + i });
  return { B, hosts };
}

export default base => ({
  ...base, look: 'midnight', ...graded(LOOK, { center: [0, 0, -10], shadowRange: 40 }),
  mats: ['limestone', 'stone', 'woodPainted', 'iron', 'plaster', 'checker', 'tileWhite'],
  build(k, o) {
    const rich = !!o.rich, { B, hosts } = layout(k, o), F = fittings(k);

    // ---- ground
    const blocks = [[-110, -115, -HALF, XA - XH], [HALF, -115, 110, XA - XH], [-110, XA + XH, -HALF, XB - XH], [HALF, XA + XH, 110, XB - XH], [-110, XB + XH, 110, 70]];
    for (const [x0, z0, x1, z1] of blocks) floor(k, clamp(x0, -30, 30), Math.max(z0, -70), clamp(x1, -30, 30), Math.min(z1, 40));
    k.area(-24, -62, 24, HZ + 1);
    k.bounds = [-30, 0, -64, 30, 50, 45];
    // walls of the hand-built fronts
    for (const id in hosts) walls(k, hosts[id], id === 'shop' ? [-5.2, 3.9, BDEPTH + 0.2, 3.5] : id === 'gatehouse' ? [-1, 1, 7, 3.2] : null);
    const hs = rich ? HOUSE.rich : HOUSE.poor, hf = AT.house;
    hf.box(k, 0, -Y, -hs.d / 2, hs.w, hs.h, hs.d, { cam: true });
    if (rich) {
      hf.box(k, 0, -Y, hs.land / 2, 5.6, hs.sill + Y, hs.land, { cam: false });
      for (const s of [-1, 1]) { hf.box(k, s * 2.2, -Y, hs.land + hs.run / 2, 1.2, hs.sill + Y, hs.run, { cam: false }); hf.box(k, s * 1.95, hs.sill, 1.55, 0.7, 4, 0.7, { cam: false }); }
      const [x, z] = hf(0, hs.land + hs.run / 2); block(k, x, Y - 0.3, z, 3.2, hs.sill + 0.3, hs.run, { yaw: hf.yaw + PI, ramp: hs.sill, cam: false });
    } else {
      hf.box(k, hs.door, -Y, 0.3, 1.8, hs.sill + Y, 0.6, { cam: false }); hf.box(k, hs.door, -Y, 0.75, 1.8, hs.sill / 2 + Y, 0.3, { cam: false });
    }
    // fences closing the yards either side
    const yard = rich ? 9 : 5;
    span(k, -11, 0, HZ + 3, -yard, 2.4, HZ + 3.3); span(k, yard, 0, HZ + 3, 11.5, 2.4, HZ + 3.3);
    span(k, -11, 0, B1 + 1.5, -10.8, 6, HZ + 12);
    span(k, 9, 0, B1, 11.6, 6, HZ + 3.3, { cam: true });

    // ---- furniture
    const L = (x, z, yaw, p) => F.lamp(x, z, yaw, { variant: 0, ...p });
    // lamps near the action throw pools of their own
    const own = { baked: true, k: 0.6 };
    L(-5.5, -56, E, own); L(-5.5, A1 + 13, E, { variant: 1, ...own }); L(5.5, -20, W, own); L(-5.5, -6, E, own); L(5.5, 2, W, own);
    L(-6.5, XB + XH + 0.6, N, { ...own, i: 0.7 });
    if (!rich) L(6.8, XB + XH + 0.6, N, { ...own, i: 0.7 });
    for (const x of [-70, -45, -22, 22, 45, 70]) { L(x, XA + (x % 4 ? 1 : -1) * 5.5, x % 4 ? N : SOUTH, { solid: Math.abs(x) < 25 }); L(x * 1.1, XB - 5.5, SOUTH, { solid: Math.abs(x * 1.1) < 25 }); }
    for (const z of [-75, -95]) { L(-5.5, z, E, { solid: false }); L(5.5, z - 8, W, { solid: false }); }
    F('signal', 5.7, XA + XH + 0.7, 0, { node: [0, XA] }); F('signal', -5.7, XA + XH + 0.7, 0, { node: [0, XA] });
    F('hydrant', 5.6, -28); F('mailbox', -5.7, -47.5, E); F('trash', -5.6, -16); F('ashcan', -8, -14.5); F('ashcan', -8, -13.8, 1);
    F('bench', 7.9, -24, W); F('phoneBooth', -7.8, -3.5, E); F('newsstand', 7.4, -58, W); F('callbox', -5.6, 1, E);
    if (!rich) F('crates', 7.6, HZ + 2.2, N); F('barrel', -9.8, HZ + 2.3); F('clock', -5.8, -60, 0);

    // ---- traffic caught by the chime
    driven(k, 'cabSeat', 'cab', 13, XA - 2.2, W);
    driven(k, 'carSeat', 'sedan', -15, XA + 2.2, E, { variant: 'sedan30' });
    k.car('sedan', 3.8, -15, N, { variant: 'sedan50', color: 0x2a3038, lights: 0 });
    k.car('sedan', -3.8, -54, SOUTH, { lights: 0, variant: 'sedan30' });
    k.car('truck', -32, XA + 2.4, E, { lights: true, lod: 1, beam: false, solid: false });
    k.car('bus', 40, XA - 2.4, W, { lights: true, lod: 1, beam: false, solid: false });
    k.car('sedan', -30, XB + 3.6, W, { lights: 0, variant: 'sedan30', color: 0x101214 });
    if (rich) k.car('sedan', 13.5, XB + 3.7, W, { lights: 0, variant: 'sedan30', color: 0x0c0c10 });
    else k.car('sedan', -8.5, XB + 3.7, W, { lights: 0, variant: 'sedan30', color: 0x2a2a26 });

    const lamps = [
      { ...pt(AT.barber.p(-1.8, 2, 1.5)), color: 0xd8f0e0, k: 0.7, pool: 7, size: 2, glint: 1.4, baked: true },
      { ...pt(AT.clocks.p(-1, 2, 1.2)), color: 0xc8e0e0, k: 0.35, pool: 5, size: 1.5, baked: true },
      { ...pt(hf.p(0, 3, 4)), color: 0xffd8a0, k: rich ? 0.5 : 0.35, pool: rich ? 8 : 5, size: 2, baked: true },
    ];
    k.city({ seed: 64, buildings: B, view: {
      streets: { kerb: Y, roads: [{ axis: 'z', at: 0, from: -115, to: XB, width: 10, surface: 'asphalt' }, { axis: 'x', at: XA, from: -110, to: 110, width: 10, surface: 'rails' }, { axis: 'x', at: XB, from: -110, to: 110, width: 10, surface: 'cobble' }],
        blocks, props: { only: [], extra: F.list, lampColor: 0xffc070 } },
      traffic: false, lamps, gain: { window: 0.6, shop: 0.25, sign: 0.35, street: 0.5, fill: 0.5, flood: 0.6 }, skyline: { height: 0.9, fogK: 1.3 },
    } });

    // ---- things
    k.thing('pdoor', { at: AT.gate.p(0, 0, 0), yaw: N, show: false, lift: 1.2, size: 1 });
    k.thing('specs', { at: [9.0, Y + 0.01, 20.4], yaw: 0.6, show: false, lift: 0.05, size: 0.25 });
    k.thing('bag', { at: [10.9, Y + 0.01, 21.6], yaw: 2, show: false, lift: 0.15, size: 0.3 }, t => t.prop('doctorBag', 0, 0, 0, { y: 0, solid: false }));
    dial(k, 'grow', rich ? 1 : 0); dial(k, 'fdoor', 0); dial(k, 'rage', 0); dial(k, 'blast', 0);
    k.thing('works', { at: [0, -50, 0], v: 0, tick: churn(MOVERS, { busy: 2, dur: 9, rest: 5, stagger: 3 }) });

    // ---- marks
    k.mark('start', 6.6, -57, SOUTH, Y); k.mark('hide1', 7.7, A0 - 0.9, -0.5, Y);
    k.mark('d0', -1.2, -46, SOUTH); k.mark('d1', -2.6, -27, SOUTH); k.mark('d2', -0.5, -11, SOUTH); k.mark('d3', 0.6, 5, SOUTH);
    const du = rich ? 0 : hs.door;
    hf.mark(k, 'doorF', du, rich ? 1.0 : 0.35, PI, hs.sill); hf.mark(k, 'steps', du, rich ? 4.6 : 2.0, 0);
    hf.mark(k, 'indoors', du, -0.1, PI, hs.sill);
    k.mark('watchH', -4.5, 3, 0.3);
    const bf = AT.barber;
    bf.mark(k, 'shopF', -1.5, 1.4, PI); bf.mark(k, 'shopG', BD, 1.6, PI); k.mark('carry', -3.5, -30, W);
    bf.mark(k, 'chair', CHAIR[0], CHAIR[1], CHAIR[2], 0.08); bf.mark(k, 'chair2', CHAIR[0], CHAIR[1] - 2.2, CHAIR[2], 0.08);
    bf.mark(k, 'bIn', BD, -1.2, PI); bf.mark(k, 'bWork', CHAIR[0] - 0.9, CHAIR[1] - 0.6, 2.0); bf.mark(k, 'bWork2', CHAIR[0] + 0.5, CHAIR[1] - 1.0, 2.6);
    bf.mark(k, 'waiter', 3.3, -4.2, -H);
    k.mark('meet', QUARREL.doc[0], QUARREL.doc[2], -1.7, Y); k.mark('john', QUARREL.john[0], QUARREL.john[2], 1.45, Y);
    k.mark('thrown', QUARREL.thrown[0], QUARREL.thrown[2], -1.7, Y);
    AT.gate.mark(k, 'portal', 0, 1.2, 0); AT.gate.mark(k, 'portal2', 1.3, 2.2, 0.2); AT.gate.mark(k, 'within', 0, -4, 0);
    k.mark('away', 1.5, -52, N); k.mark('via1', 0.5, -12, N); k.mark('via2', 0, -30, N);
    AT.clocks.mark(k, 'clockF', -1, 2.5, PI);

    // ---- shots
    k.shot('house', [-3, 1.4, 4], [0, 7.5, HZ], { fov: 55, to: [-1.5, 2.2, 8], at2: [0, 6, HZ], dur: 7, ap: 0 });
    k.shot('main', [2.5, 2.2, -6], [0, 4, HZ], { fov: 50 });
    k.shot('barber', bf.p(-1.2, 1.6, 5.2), bf.p(-1.6, 1.5, -3), { fov: 42, to: bf.p(-1.4, 1.6, 4.2), dur: 6 });
    k.shot('clocks', AT.clocks.p(-0.6, 1.7, 2.6), AT.clocks.p(-1.2, 1.7, -0.6), { fov: 45, to: AT.clocks.p(-1.4, 1.7, 2.2), dur: 5 });
    k.shot('gate', AT.gate.p(-4.5, 1.1, 8.5), AT.gate.p(0, 1.7, 0), { fov: 45, to: AT.gate.p(-3.6, 1.2, 7), dur: 4, roll: 0.05 });

    k.extra.g = { F, hosts, rich };
    scene(k, draw, { seed: 64, playExp: TUNE.playExp });
  },
});
const pt = p => ({ x: p[0], y: p[1], z: p[2] });

// ---------------------------------------------------------------- drawing
async function draw(S, m) {
  const { F, hosts, rich } = S.k.extra.g, g = S.g;
  palette(S, { brick: ['scan:pressed', { color: 0x6a4c3e }], brickDark: ['scan:soot', { color: 0x4a3a32 }], ashlar: ['scan:dressed', { color: 0x6e6a60, grime: 1.3 }], fence: ['scan:boards', 0x4a4034],
    granite: ['scan:dressed', { color: 0x56544f, grime: 1.2 }] });
  const [, shop, sign] = await Promise.all([S.furnish(true), S.art('shop', { lit: 0.16, rough: 0.6, color: 0xb0b0b0 }), S.art('sign', { cut: 0.4, rough: 0.4, lit: 0.4, side: THREE.DoubleSide })]);
  const P = await sheet(S, {
    lit: { ...PANES, dial: [256, 256, dialFace()], dial2: [256, 256, dialFace({ arabic: true, face: '#e4ecec', face2: '#a8b8b8' })], dial3: [128, 128, dialFace({ face: '#f0e0b0', face2: '#b89a60' })],
      v1: [384, 192, shopView(1)], hall: [128, 192, (x, w, h) => { fill(x, grad(x, 0, 0, 0, h, '#6a5030', '#c8a068', '#4a3420'), 0, 0, w, h); fill(x, '#3a2818', w * 0.3, h * 0.25, w * 0.4, h * 0.6); fill(x, '#e8c890', w * 0.36, h * 0.3, w * 0.28, h * 0.5); for (let i = 0; i < 8; i++) fill(x, 'rgba(60,30,20,.7)', w * 0.36, h * (0.5 + i * 0.04), w * 0.28, 3); fill(x, '#5a1c18', w * 0.3, h * 0.8, w * 0.4, h * 0.2); dot(x, w / 2, h * 0.14, 9, '#fff4d8'); fill(x, 'rgba(255,240,200,.25)', 0, 0, w, h * 0.3); }], mirror: [192, 192, (x, w, h, r) => { fill(x, grad(x, 0, 0, 0, h, '#7a8478', '#56604f', '#8a9084', '#3a3c38'), 0, 0, w, h); fill(x, '#e8f0e8', w * 0.2, h * 0.12, w * 0.5, 6); fill(x, 'rgba(30,30,28,.6)', w * 0.6, h * 0.3, w * 0.25, h * 0.7); fill(x, 'rgba(140,30,30,.4)', w * 0.15, h * 0.35, 16, 60); grime(x, w, h, r, 14, '20,20,15', 0.3); }],
      transom: [512, 64, (x, w, h) => { fill(x, grad(x, 0, 0, 0, h, '#c8d8c0', '#8a9a80'), 0, 0, w, h); for (let i = 0; i < w; i += 16) fill(x, 'rgba(60,70,50,.25)', i, 0, 3, h); }] },
    flat: { clocks: [768, 110, board('CLOCKS & WATCHES', { bg: '#14201c', color: '#d8b868' })], caldwell: [384, 72, streetName('CALDWELL ST')], cross: [384, 72, streetName('MERCER AVE')],
      num: [96, 64, (x, w, h) => { fill(x, '#1a1a1a', 0, 0, w, h); type(x, '27', w / 2, h / 2, 34, { font: 'fat', color: '#d8c088' }); }],
      prices: [128, 192, (x, w, h, r) => { fill(x, '#e8e0c8', 0, 0, w, h); type(x, 'PRICES', w / 2, 22, 16, { font: 'fat', color: '#a01818' }); ['HAIRCUT 50', 'SHAVE 25', 'TONIC 15', 'TRIM 35', 'SHAMPOO 40'].forEach((s, i) => type(x, s, w / 2, 56 + i * 26, 12, { font: 'cond', color: '#222', max: w - 16 })); grime(x, w, h, r, 6); }],
      tonic: [128, 160, (x, w, h, r) => { fill(x, '#2a4a6a', 0, 0, w, h); dot(x, w / 2, 62, 34, '#e8d8b0'); fill(x, '#3a2a20', w / 2 - 34, 26, 68, 22); type(x, 'BAY RUM', w / 2, 124, 20, { font: 'fat', color: '#f0e0b0', max: w - 12 }); grime(x, w, h, r, 8); }],
      repair: [192, 96, (x, w, h) => { fill(x, '#e0d4b0', 0, 0, w, h); type(x, 'REPAIRS', w / 2, 32, 26, { font: 'slab', color: '#222' }); type(x, 'WHILE U WAIT', w / 2, 68, 16, { font: 'cond', color: '#8a1818' }); }] },
    cut: { barber: [1024, 400, (x, w, h) => {
      for (const [dx, c, e] of [[6, '#1a0404', 0.02], [0, '#c81a14', 0]]) { arcType(x, 'BARBER', w / 2 + dx, 1000 + dx, 900, 140, { font: 'fat', color: c, track: 0.1, edge: e }); type(x, 'SHOP', w / 2 + dx, 290 + dx, 120, { font: 'fat', color: c, track: 0.14, edge: e }); }
    }]},
  }, { k: 0.8, cutLit: 0.4, flatLit: 0.06, views: true, flatArt: shop, cutArt: sign });

  lampGlow(S, F, { color: 0xffc070, k: 0.16, halo: 2 });
  pools(S, F, { color: 0xffc070 });
  for (const s of [-1, 1]) { gutter(S, s * HALF, -62, XA - XH, -s); gutter(S, s * HALF, XA + XH, XB - XH, -s); wear(S, s * 5.5, -60, s * 8, 5, 8, ['stain', 'grime', 'crack', 'papers', 'newspaper'], Y + 0.01, [0.6, 1.6]); }
  wear(S, -4, -60, 4, 8, 18); wear(S, -20, XB - 4, 20, XB + 4, 12);
  S.decal('manhole', 1.5, 0.012, -22, 0.9); S.decal('manhole', -2, 0.012, XB - 1, 0.9);
  namepost(S, 5.5, XA - XH - 0.6, 0.2, P.flat('caldwell'), P.flat('cross'));
  wires(S, [-FACE, 9, -16], [FACE, 9.5, -18]); wires(S, [-FACE, 11, -60], [FACE, 10, -57], 2);

  barber(S, hosts.shop, P);
  clockShop(S, hosts.clocks, P);
  corner(S, hosts.corner, P);
  gate(S, hosts.gatehouse, P);
  yard(S, rich);
  house(S, AT.house, P.lit, { live: rich && g.scene?.id === 'confront' && S.val('grow') < 1 });
  portal(S, 'pdoor', { wall: 'brickDark', i: 14 });
  specs(S);
  rage(S);

  // fog lying down the streets
  veils(S, [[0, 0, 60, 120, 40, 0, [0.07, 0.075, 0.04], 1], [0, 0, -100, 80, 30, 0, [0.06, 0.07, 0.04], 1], [-60, 0, XA, 60, 30, H, [0.07, 0.07, 0.04], 1], [60, 0, XA, 60, 30, H, [0.07, 0.07, 0.04], 1],
    [-60, 0, XB, 60, 30, H, [0.07, 0.075, 0.04], 1], [60, 0, XB, 60, 30, H, [0.07, 0.075, 0.04], 1], [0, 0, 40, 50, 22, 0, [0.06, 0.065, 0.035], 0.8]], { scale: 0.02, near: 8, k: 0.4 });
  mist(S, { at: [0, -10], r: 70, y: [0.5, 1.4], k: 0.15, scale: 0.03, color: [0.012, 0.015, 0.01], near: 3, graze: 0.06, pools: [[0, 20, 10, [0.06, 0.05, 0.02]]] });
  if (!g.frozen) { S.emit('steam', 1.5, 0, -22, { size: 0.7, rate: 0.3, min: 1 }); }
  upheaval(S, { only: b => b.id.startsWith('mv'), range: 14, i: 120, indoors: c => c.x < -FACE && c.z > A1 && c.z < A1 + 12 });
  S.faceLight({ color: 0xffd890, edge: 0xd0dcc0, fill: 0xc0c8b0, lamps: [...F.lamps.map(l => [l.x, l.y, l.z, 40]), [...AT.barber.p(-1.8, 2, 0.5), 40], [...AT.house.p(0, 3.5, 1.5), 30]] });
}

// ---------------------------------------------------------------- the barber's
function barberChair(m, x, z, yaw) {
  if (m.S.found('chair', x, 0, z, yaw, { mat: 'inChair', hero: true })) return;
  m.at(x, 0, z, yaw, () => {
    m.use('inChrome').lathe(0, 0, 0, [[0.34, 0], [0.34, 0.04], [0.2, 0.1], [0.09, 0.16], [0.08, 0.36], [0.2, 0.38]], { n: 16 });
    m.m('inPaint', 0xd8d4c4).box(0, 0.34, 0, 0.56, 0.1, 0.56, { bev: 0.03 });
    m.m('inPaint', 0x6a1a16).box(0, 0.42, 0.02, 0.52, 0.1, 0.52, { bev: 0.04 });
    m.at(0, 0.48, -0.26, 0, () => { m.box(0, 0, 0, 0.52, 0.72, 0.12, { bev: 0.05 }); m.use('inChrome').box(0, 0.7, 0, 0.04, 0.16, 0.04); m.m('inPaint', 0x6a1a16).box(0, 0.84, 0.02, 0.26, 0.12, 0.1, { bev: 0.04 }); }, -0.22);
    for (const s of [-1, 1]) { m.m('inPaint', 0xd8d4c4).box(s * 0.3, 0.4, 0, 0.06, 0.26, 0.5, { bev: 0.02 }); m.m('inPaint', 0x6a1a16).box(s * 0.3, 0.66, 0.02, 0.1, 0.06, 0.46, { bev: 0.02 }); m.use('inChrome').rod([s * 0.2, 0.4, 0.25], [s * 0.2, 0.12, 0.62], 0.02); }
    m.use('inChrome').box(0, 0.1, 0.66, 0.46, 0.03, 0.22, { bev: 0 });
    m.rod([0.1, 0.2, 0], [0.42, 0.25, -0.1], 0.015);
  });
}
// Glass of the tonics on the shelves: amber, cobalt, milk, green, clear.
const TONICS = [[0x8a4a14, 0x1a1410], [0x1e3a8a, 0xc8c0b0], [0x5a7a60, 0x8a1c16], [0xc8c4b0, 0x2a3a6a]];
function bottle(m, x, y, z, c, s = 1, P) {
  if (has(m, 'bottle0')) {
    const n = Math.abs(Math.floor(x * 97.3 + y * 31.7 + z * 13.1)), i = n % 4, [g, cap] = TONICS[i];
    put(m, 'bottle' + i, x, y, z, ((n % 7) - 3) * 0.12, { glass: ['inGlass', g], cap: ['inPaint', cap], label: P?.flat.has?.('l0') ? pic(P.flat('l' + i), 0.8) : ['inPaint', 0xc8c0a8] }, { s });
    return;
  }
  m.m('inPaint', c).lathe(x, y, z, [[0.035 * s, 0], [0.035 * s, 0.13 * s], [0.014 * s, 0.17 * s], [0.014 * s, 0.22 * s], [0, 0.22 * s]], { fixed: 7 }); }

function barber(S, f, P) {
  const m = S.m, r = rng(5), top = f.top, hw = f.w / 2;
  const room = { room: 0xd8f4d8 };
  S.indoor('inWall', 'plaster', 0x8a9a80, 0.2, { ...room, grime: 0.15 }); S.indoor('inFloor', 'checker', 0x5a5a54, 0.08, { ...room, rough: 0.7 }); S.indoor('inTile', 'tileWhite', 0x98a094, 0.16, room);
  S.indoor('inPaint', 'painted', 0xffffff, 0.15, { ...room, seam: false, rough: 0.35 }); S.indoor('inChrome', 'metal', 0xb0b4b4, 0.08, { ...room, seam: false, rough: 0.25 });
  S.indoor('inWood', 'wood', 0x6a4a30, 0.16, room);
  if (has(m, 'bottle0')) {
    S.indoor('inGlass', 'enamel', 0xffffff, 0.3, { ...room, rough: 0.08, grime: 0, wear: 0 });
    S.indoor('inCloth', 'fabric', 0xffffff, 0.22, { ...room, side: 'double', grime: 0.2 });
    S.indoor('inChina', 'porcelain', 0xd8d8d0, 0.14, room);
  }
  if (S.props?.has('chair')) S.indoor('inChair', 'scan:chair', undefined, 0.4, { ...room, proj: 'uv', grime: 0.2 });
  const x0 = -5.2, x1 = 3.9, ceil = 3.5, sill = 0.6, head = 3.25, dw = 1.3;
  const wc = (BW[0] + BW[1]) / 2, ww = BW[1] - BW[0];
  on(m, f, () => {
    body(m, f, BDEPTH + 0.3);
    // masonry either side of the shop
    m.use('brick'); A.pierced(m, -hw, hw, -Y, top + 0.05, [[(x0 + x1) / 2, x1 - x0, 0, ceil + 0.1]], 0.3);
    m.wall(hw, 0, hw, -BDEPTH - 0.3, -Y, top + 0.05); m.wall(-hw, -BDEPTH - 0.3, -hw, 0, -Y, top + 0.05);
    // a side window onto the crossing, and the tenants' door
    m.at(hw, 0, -3.2, H, () => { m.m('paint', 0x1a1c1a).on(0, 0.6, 3.4, 2.6, 0.06); card(m, P.lit('v1'), 0, 1.9, 0.07, 3.1, 2.3, 0.25); m.m('paint', 0x1a1c1a); for (const x of [-0.52, 0.52]) m.on(x, 0.75, 0.06, 2.3, 0.1); });
    m.at(4.95, 0, 0, 0, () => { m.use('stone').on(0, 0, 1.5, 2.9, 0.08); A.door(m, 0, 0.1, 1.05, 2.3, { depth: -0.14, mat: 'paint', tint: 0x2a1c16 }); m.use('stone').box(0, 0, 0.25, 1.6, 0.1, 0.5); card(m, P.flat('num'), 0, 2.65, 0.09, 0.36, 0.24); });

    // the front: black joinery, one broad window, a glazed door
    const J = () => m.m('paint', 0x16181a);
    J(); const fc = (x0 + x1) / 2, fw = x1 - x0;
    m.box(fc, ceil - 0.25, 0.05, fw + 0.2, top - ceil + 0.3, 0.4); m.mould(SEC.ogee(1.2), x0 - 0.15, x1 + 0.15, top - 0.3, 0.2, { ret: 0.3 });
    for (const [a, b] of [[x0 - 0.1, BW[0]], [BW[1], BD - dw / 2], [BD + dw / 2, x1 + 0.1]]) { m.box((a + b) / 2, 0, 0, b - a, ceil, 0.36); m.box((a + b) / 2, 0, 0.03, b - a + 0.06, 0.35, 0.4); }
    m.box(wc, 0, 0, ww, sill, 0.3); m.box(wc, sill - 0.05, 0.04, ww + 0.1, 0.08, 0.42);
    for (let i = 0; i < 4; i++) m.on(BW[0] + (i + 0.5) * ww / 4, 0.12, ww / 4 - 0.2, sill - 0.28, 0.03, { z: 0.15 });
    m.box(wc, head, 0, ww, ceil - head, 0.3); m.box(BD, 2.55, 0, dw, ceil - 2.55, 0.3);
    m.box(wc, head - 0.4, 0, ww, 0.06, 0.1);
    for (const x of [BW[0] + 0.9, BW[1] - 0.9]) m.box(x, sill, 0, 0.06, head - sill, 0.12);
    if (P.lit.has?.('frost')) {
      const [mt, uv] = P.lit('frost'), n = 6;
      for (let i = 0; i < n; i++) card(m, [mt, [uv[0], uv[1] + (uv[3] - uv[1]) * 0.4, uv[2], uv[1] + (uv[3] - uv[1]) * 0.75, 0]], BW[0] + (i + 0.5) * ww / n, head - 0.18, -0.02, ww / n, 0.32, 0.3);
      J(); for (let i = 1; i < n; i++) m.box(BW[0] + i * ww / n, head - 0.36, 0, 0.04, 0.36, 0.08, { bev: 0 });
    } else card(m, P.lit('transom'), wc, head - 0.18, -0.02, ww, 0.32, 0.3);
    if (!S.bare) m.use('glass').face(wc, (sill + head - 0.4) / 2, 0, ww, head - 0.4 - sill);
    card(m, P.cut('barber'), wc + 0.25, head - 1.0, 0.012, 2.6, 1.02);
    // door standing open
    J(); m.at(BD + dw / 2, 0, -0.1, -1.75, () => {
      m.box(-dw / 2, 0, 0, dw, 0.8, 0.06); m.box(-dw / 2, 2.4, 0, dw, 0.15, 0.06); for (const x of [-0.08, -dw + 0.08]) m.box(x, 0.8, 0, 0.16, 1.6, 0.06);
      m.m('inPaint', 0xc8c8b0).box(-dw / 2, 0.8, -0.04, dw - 0.1, 0.05, 0.02, { bev: 0 });
      if (!S.bare) m.use('glass').face(-dw / 2, 1.6, 0, dw - 0.3, 1.6);
      m.use('brass').box(-dw + 0.1, 1.0, 0.06, 0.03, 0.35, 0.04);
    });
    m.use('granite').box(BD, -0.05, 0.15, dw + 0.2, 0.08, 0.5);
    // globe over the door
    m.use('iron').tube([[BD, 3.3, 0.2], [BD, 3.6, 0.5], [BD, 3.55, 0.9]], 0.025, { cuts: 6 });
    m.glow(0xfff0d8, 2).ball(BD, 3.35, 0.9, 0.16);

    // the room
    m.at(fc, 0, -0.15, 0, () => roomBox(m, fw, ceil, BDEPTH, { floor: 'inFloor', wall: 'inWall', ceil: 'inWall', ceilTint: 0x707070, dado: 'inTile', dadoH: 1.3 }));
    m.use('inWall');
    m.at(fc, 0, -0.16, PI, () => A.pierced(m, -fw / 2, fw / 2, 0, ceil, [[fc - wc, ww, sill, head], [fc - BD, dw, 0, 2.55]], 0));
    // display ledge dressed in red
    const kit = has(m, 'bottle0'), felt = kit ? 'inCloth' : 'inPaint';
    m.m(felt, 0x8a1410).box(wc, 0, -0.45, ww, sill + 0.12, 0.6);
    m.m(felt, 0xa01a14).box(wc, sill + 0.12, -0.5, ww * 0.5, 0.14, 0.3);
    const cols = [0x2a4a9a, 0x9a2a1a, 0xd8d0b0, 0x3a7a4a, 0xc89030, 0x6a8ab0];
    for (let i = 0; i < (S.lo ? 8 : 18); i++) { const x = BW[0] + 0.3 + r() * (ww - 0.6), up = Math.abs(x - wc) < ww * 0.24; bottle(m, x, sill + (up ? 0.26 : 0.12), up ? -0.5 : -0.3, r.pick(cols), r.range(0.8, 1.4), P); }
    if (kit) { for (const [dx, dz, s] of [[-0.62, -0.5, 2.6], [-0.36, -0.46, 2.0]]) put(m, 'bottle3', wc + dx, sill + 0.26, dz, 0.2, { glass: ['inGlass', 0x1e3a8a], cap: ['inPaint', 0xc8c0a0], label: P.flat.has?.('l1') ? pic(P.flat('l1'), 0.8) : null }, { s, hero: true }); }
    else { m.m('inPaint', 0x1c3a8a).cyl(wc - 0.6, sill + 0.26, -0.5, 0.12, 0.3, { n: 12 }); m.m('inPaint', 0xc8c0a0).cyl(wc - 0.6, sill + 0.56, -0.5, 0.125, 0.04, { n: 12 }); }
    // back bar with mirrors along the left wall
    m.at(x0, 0, -3.9, H, () => {
      m.use('inWood').box(0, 0, 0.28, 4.6, 0.9, 0.56); m.m('inPaint', 0xd8d8d0).box(0, 0.9, 0.3, 4.7, 0.05, 0.62);
      for (const x of [-1.1, 1.1]) {
        if (put(m, 'frame', x, 1.85, 0.01, 0, { main: 'inWood', glass: pic(P.lit('mirror'), 0.6) }, { s: [1.36 / 0.6, 1.26 / 0.75, 1.6] })) {
          put(m, 'basin', x, 0.94, 0.36, 0, { main: 'inChina', brass: 'inChrome' });
          continue;
        }
        m.use('inWood').on(x, 1.15, 1.5, 1.4, 0.05); card(m, P.lit('mirror'), x, 1.85, 0.056, 1.36, 1.26, 0.5);
        m.m('inPaint', 0xe8e8e0).cyl(x, 0.95, 0.32, 0.2, 0.06, { n: 14 });
        m.use('inChrome').tube([[x, 0.95, 0.1], [x, 1.12, 0.12], [x, 1.1, 0.25]], 0.012, { cuts: 4 });
      }
      m.use('inWood').on(0, 1.4, 0.6, 0.04, 0.25).on(0, 1.8, 0.6, 0.04, 0.25);
      for (let i = 0; i < (S.lo ? 6 : 16); i++) { const x = r.range(-2.2, 2.2), z = r.range(0.08, 0.2), c = r.pick(cols), s = r.range(0.7, 1.2); if (!kit || (Math.abs(Math.abs(x) - 1.1) > 0.3 && x < 1.75)) bottle(m, x, 0.95, z, c, s, P); }
      for (let i = 0; i < 6; i++) bottle(m, -0.2 + (i % 3) * 0.2, i < 3 ? 1.44 : 1.84, 0.14, r.pick(cols), 1, P);
      m.m(felt, 0xe0e0d8); for (let i = 0; i < 4; i++) m.box(2.0, 0.95 + i * 0.06, 0.3, 0.36, 0.055, 0.26, { bev: 0.01 });
    });
    barberChair(m, CHAIR[0], CHAIR[1], CHAIR[2]); barberChair(m, CHAIR[0], CHAIR[1] - 2.2, CHAIR[2]);
    // back wall: clock, a red cape on its hook, notices, a shelf
    const bz = -BDEPTH - 0.13;
    if (kit) {
      const art = !!P.flat.has?.('dial'), framed = (n, x, y, w, h) => put(m, 'frame', x, y, bz - 0.01, 0, { main: 'inWood', glass: pic(P.flat(n), 0.9) }, { s: [w / 0.6, h / 0.75, 1] });
      put(m, 'clock', -1.95, 2.2, bz - 0.01, 0, { main: ['inPaint', 0xc8c8bc], brass: 'inChrome', dark: 'dark', glass: pic(art ? P.flat('dial') : P.lit('dial2'), art ? 1.6 : 0.8) }, { s: 0.85, hero: true });
      put(m, 'hook', -1.0, 2.42, bz - 0.01, 0, { brass: 'inChrome' });
      put(m, 'cape', -1.0, 2.46, bz - 0.02, 0, { cloth: ['inCloth', 0xa02822] }, { hero: true, dark: 0.5, s: [1.0, 1.0, 1.2] });
      framed('prices', -3.9, 2.0, 0.42, 0.63); framed('tonic', 1.45, 1.85, 0.44, 0.55);
      if (art) framed('cert', -2.85, 1.85, 0.36, 0.27);
      m.use('inWood').box(-3.9, 1.3, bz + 0.15, 1.2, 0.04, 0.3); for (let i = 0; i < 7; i++) bottle(m, -4.4 + i * 0.16, 1.34, bz + 0.15, r.pick(cols), 1, P);
      for (const x of [-4.35, -3.45]) m.use('inWood').box(x, 1.12, bz + 0.1, 0.03, 0.18, 0.2, { bev: 0 });
      A.door(m, 2.5, 0, 1.0, 2.2, { depth: -(bz + 0.06), mat: 'inPaint', tint: 0xa8a898, brass: 'inChrome' });
      m.m('inPaint', 0x8a8a7c); for (const s of [-1, 1]) m.box(2.5 + s * 0.55, 0, bz + 0.03, 0.1, 2.3, 0.1); m.box(2.5, 2.2, bz + 0.03, 1.2, 0.1, 0.1);
      put(m, 'hook', 3.35, 1.9, bz - 0.01, 0, { brass: 'inChrome' }); put(m, 'towel', 3.35, 1.93, bz - 0.01, 0, { cloth: ['inCloth', 0xc8c8bc] }, { dark: 0.5 });
      // a dado rail and a cornice
      m.m('inPaint', 0x6a7468).box(fc, 1.28, bz, fw, 0.06, 0.05).box(fc, ceil - 0.12, bz + 0.03, fw, 0.12, 0.1);
    } else {
    const dial = P.lit('dial2');
    m.m('inPaint', 0xd0d0c8).cyl(-2.6, 2.55, bz + 0.03, 0.27, 0.06, { axis: 'z', n: 20 });
    m.use(dial[0]).grey(0.8).disc(-2.6, 2.55, bz + 0.065, 0.23, { uv: dial[1] });
    m.use('dark').box(-2.6, 2.55, bz + 0.07, 0.02, 0.19, 0.01, { bev: 0 }).box(-2.59, 2.55, bz + 0.075, 0.03, 0.12, 0.01, { bev: 0 });
    m.m('cloth', 0x8a1616).grid(16, 10, (u, v) => { const w = v > 0.85 ? 0.1 + (1 - v) / 0.15 * 0.4 : 0.5 + (0.85 - v) * 0.25; return [-1.2 + (u - 0.5) * w, 0.8 + v * 1.4 + (1 - v) * Math.sin(u * 9) * 0.05, bz + 0.1 + Math.sin(u * 22) * 0.035 * (1.2 - v) + Math.sin(u * PI) * 0.06]; });
    m.use('inChrome').ball(-1.2, 2.22, bz + 0.06, 0.03, { rows: 3 });
    card(m, P.flat('prices'), -3.9, 1.9, bz + 0.02, 0.45, 0.68, 1.6); card(m, P.flat('tonic'), 0.2, 1.95, bz + 0.02, 0.6, 0.75, 1.6);
    m.use('inWood').box(-3.9, 1.3, bz + 0.15, 1.2, 0.04, 0.3); for (let i = 0; i < 7; i++) bottle(m, -4.4 + i * 0.16, 1.34, bz + 0.15, r.pick(cols));
    m.m('inPaint', 0xb8b8a8).box(2.4, 0, bz + 0.05, 1.0, 2.2, 0.08); m.m('inPaint', 0x8a9a90).box(2.4, 1.2, bz + 0.1, 0.6, 0.8, 0.02, { bev: 0 });
    }
    // waiting bench
    m.at(x1 - 0.35, 0, -4.2, -H, () => { m.use('inWood').box(0, 0.4, 0, 2.4, 0.06, 0.45).box(0, 0.6, -0.22, 2.4, 0.35, 0.05); for (const x of [-1.1, 1.1]) m.box(x, 0, 0, 0.06, 0.4, 0.4); });
    // strip lights
    if (kit) {
      const fit = { main: ['inPaint', 0xd0d0c8], bulb: glowing(0xe8fff0, 2.2) };
      for (const [x, z] of [[-3.6, -3.9], [0.5, -3.5]]) { put(m, 'strip', x, 2.75, z, 0, fit); m.use('dark').rod([x, 2.83, z - 0.5], [x, ceil, z - 0.5], 0.008).rod([x, 2.83, z + 0.5], [x, ceil, z + 0.5], 0.008); }
      // one fixed to the back wall, tipped toward the room
      m.at(0.3, 2.05, bz + 0.06, 0, () => put(m, 'strip', 0, 0, 0, H, fit, { s: [1.7, 1.2, 1.2] }), -1.3);
    } else for (const [x, z, a] of [[-3.6, -3.9, 0], [0.5, -3.5, 0], [-1.5, -6.3, H]]) m.at(x, 2.75, z, a, () => { m.m('inPaint', 0xd8d8d0).box(0, 0.04, 0, 0.2, 0.06, 1.3, { bev: 0 }); m.glow(0xe8fff0, 2).box(0, 0, 0, 0.12, 0.05, 1.25); if (z > -6) { m.use('dark').rod([0, 0.1, -0.5], [0, 0.6, -0.5], 0.008).rod([0, 0.1, 0.5], [0, 0.6, 0.5], 0.008); } });
  });
  barberPole(S, ...f.p(BW[1] + 0.22, 1.3, 0.18), f.yaw);
  S.halo(...f.p(BD, 3.35, 0.9), 1.2, 0xfff0d8, 0.16);
  lit(S, f, -0.6, 3.2, -2.4, { target: f.p(-1.8, 0.8, -3.4), angle: 1.0, penumbra: 0.7, color: 0xe4f4e8, intensity: 20, range: 8, cast: false, priority: 3, shadow: true, haze: 0 });
  // few lamps reach one patch of wall on lighter tiers, so these must outrank the street's
  if (has(m, 'strip')) lit(S, f, 0.3, 2.0, -BDEPTH + 0.7, { color: 0xd8f4e0, intensity: 3, range: 6, cast: false, min: 1, haze: 0, priority: 200 });
  else lit(S, f, 1.5, 2.6, -4.5, { color: 0xe4f4e8, intensity: 3.5, range: 6, cast: false, min: 1, haze: 0 });
  // light off the mirrors onto the near side of the chair
  if (has(m, 'strip')) lit(S, f, -4.4, 2.5, -2.0, { target: f.p(-1.8, 1.1, -3.2), angle: 0.9, penumbra: 0.8, color: 0xe0f0e4, intensity: 8, range: 7, cast: false, min: 1, haze: 0, priority: 60 });
  lit(S, f, wc, 2.6, 0.4, { target: f.p(wc, 0, 4), angle: 0.9, penumbra: 0.7, color: 0xd8f0e4, intensity: 18, range: 9, cast: false, haze: 0.2, shadow: true });
  lit(S, f, BD, 3.0, 1.1, { target: f.p(BD, 0, 1.4), angle: 0.9, color: 0xfff0d8, intensity: 8, range: 6, cast: false, haze: 0.3 });
  S.prop('coatRack', ...f.p(3.4, 0, -1.6), 0, { min: 1 });
  S.prop('papers', ...f.p(3.5, 0.46, -3.4), 0.4, { variant: 'news', min: 1 });
  S.prop('radio', ...f.p(-4.9, 0.95, -1.9), H, { min: 2 });
}

// ---------------------------------------------------------------- the clockmaker's
function clockShop(S, f, P) {
  const m = S.m, r = rng(12), hw = f.w / 2, list = [];
  const room = { room: 0xc8e0f0 };
  S.indoor('cWall', 'paneling', 0x3a2c24, 0.35, room); S.indoor('cWood', 'woodDark', 0x4a3020, 0.4, room);
  on(m, f, () => {
    body(m, f, 2.6);
    m.use('brickDark'); A.pierced(m, -hw, hw, -Y, f.top + 0.05, [[0, 8.6, 0, f.top - 0.2]], 0.3);
    m.wall(hw, 0, hw, -2.6, -Y, f.top); m.wall(-hw, -2.6, -hw, 0, -Y, f.top);
    const s = shopfront(m, { w: 8.8, h: f.top - 0.15, tint: 0x1c3028, sign: P.flat('clocks'), aspect: 7, door: 3.2, sill: 0.6, bays: 2 });
    m.at(0, 0, -0.1, 0, () => roomBox(m, 8.6, s.top + 0.1, 2.4, { floor: 'cWood', wall: 'cWall' }));
    const [a, b] = s.spans[0], c = (a + b) / 2;
    // stepped shelves
    m.use('cWood').box(c, 0, -0.6, b - a, 0.62, 0.9).box(c, 0.62, -1.2, b - a, 0.5, 0.6);
    const faces = [P.lit('dial'), P.lit('dial2'), P.lit('dial3')];
    const put = (x, y, z, R, kind) => clock(m, x, y, z, R, kind, faces[Math.floor(r() * 3)], list, r.range(0.55, 0.85));
    [[0.6, 2.5, 0.4, 0], [1.5, 2.7, 0.24, 2], [2.3, 2.35, 0.3, 1], [3.2, 2.6, 0.36, 0], [4.05, 2.7, 0.22, 2], [4.85, 2.4, 0.32, 1], [5.7, 2.7, 0.22, 2], [0.5, 1.8, 0.18, 1], [3.2, 1.95, 0.15, 0]]
      .forEach(([u, y, R, kind]) => { if (a + u < b - R) put(a + u, y, -2.3, R, kind); });
    let x;
    for (x = a + 0.4; x < b - 0.3; x += r.range(0.55, 1.0)) { const R = r.range(0.12, 0.24); put(x, 1.12 + R * 1.45, -1.05 + r.range(-0.1, 0.1), R, 3); }
    for (x = a + 0.5; x < b - 0.3; x += r.range(0.6, 1.3)) { const R = r.range(0.09, 0.16); put(x, 0.62 + R * 1.45, -0.5, R, 3); }
    card(m, P.flat('repair'), b - 0.6, 0.85, -0.2, 0.5, 0.25, 1.5);
    m.glow(0xd8ecff, 2).box(c, s.top - 0.12, -0.5, b - a - 0.6, 0.04, 0.06);
    // a clock hung out over the pavement
    m.use('iron').rod([hw - 0.3, 3.6, 0], [hw - 0.3, 3.6, 1.3], 0.03).rod([hw - 0.3, 4.1, 0], [hw - 0.3, 3.6, 1.1], 0.02);
    m.at(hw - 0.3, 3.15, 1.0, H, () => { m.m('paint', 0x1c3028).cyl(0, 0, 0, 0.45, 0.2, { axis: 'z', n: 20 }); for (const q of [0, PI]) m.at(0, 0, 0, q, () => clock(m, 0, 0, 0.11, 0.38, 0, faces[0], list, 0.9)); });
  });
  hands(S, list);
  lit(S, f, -1, 2.6, -0.8, { color: 0xc8e0f0, intensity: 5, range: 5, cast: false, min: 1 });
  lit(S, f, -1, 2.6, 0.6, { target: f.p(-1, 0, 2.5), angle: 0.9, color: 0xc8e0f0, intensity: 10, range: 7, cast: false });
  S.prop('clockGrand', ...f.p(1.6, 0, -2.1), f.yaw, { min: 1, state: { t: 12 } });
}

// ---------------------------------------------------------------- the rusticated corner John hides behind
function corner(S, f, P) {
  const m = S.m, hw = f.w / 2, top = f.top;
  const face = (len, door) => {
    const holes = door ? [[1.5, 2.2, 0, 3.6], [-3, 1.8, 1.2, 3.6]] : [[-3, 1.8, 1.2, 3.6], [2.5, 1.8, 1.2, 3.6]];
    m.use('ashlar').grey(0.6); A.pierced(m, -len / 2, len / 2, -Y, top + 0.05, holes, 0.4);
    m.use('ashlar'); A.rusticate(m, -len / 2, len / 2, 0.6, top - 0.5, holes, 0.55, { len: 1.3, bev: 0.025 });
    m.use('granite').on(0, -Y, len, 0.74, 0.1);
    m.use('ashlar').mould(SEC.band(1.8), -len / 2, len / 2, top - 0.5, 0);
    for (const [x, w, y0, y1] of holes) {
      if (y0 > 0) { A.window_(m, x, y0, w, y1 - y0, { depth: 0.35, tint: 0x2a2620, view: P.lit('dark'), cols: 3, rows: 4, trim: 'ashlar', head: 'key', surround: false }); m.use('iron'); for (let i = 1; i < 8; i++) m.box(x - w / 2 + i * w / 8, y0, -0.1, 0.025, y1 - y0, 0.025, { bev: 0 }); }
      else { A.door(m, x, 0.15, w, 2.6, { depth: 0.38, double: true, mat: 'paint', tint: 0x1e2420 }); card(m, P.lit('room'), x, 3.18, -0.38, w, 0.8, 0.5); m.use('granite').box(x, 0, -0.1, w, 0.15, 0.6); m.use('ashlar').mould(SEC.ogee(1.6), x - w / 2 - 0.3, x + w / 2 + 0.3, y1 + 0.1, 0.04); }
    }
  };
  on(m, f, () => {
    m.use('ashlar').box(-0.25, -Y, -f.d / 2 - 0.25, f.w - 0.5, f.G, f.d - 0.5, { skip: 'b', bev: 0 });
    face(f.w, true);
    m.at(hw, 0, -f.d / 2, H, () => face(f.d, false));
    // a heavy pier at the angle
    m.use('ashlar');
    for (let i = 0, y = 0; y < top - 0.6; y += 0.55, i++) { const s = i % 2 ? 1.0 : 1.15; m.box(hw - 0.35, y + 0.02, -0.35, s, 0.51, s, { bev: 0.04 }); }
    m.use('granite').box(hw - 0.35, -Y, -0.35, 1.35, 0.8, 1.35, { bev: 0.04 });
    m.use('ashlar').box(hw - 0.35, top - 0.6, -0.35, 1.4, 0.5, 1.4);
  });
  mark(S, f, 'grime', -1, 0.8, 2.5, 0.06); mark(S, f, 'leak', 4, 3.5, 2, 0.06);
  // a sliver of light grazing the stonework
  lit(S, f, 0.5, 3.2, 0.9, { target: f.p(5, 1.8, 0), angle: 0.22, penumbra: 0.5, color: 0xe0d8a0, intensity: 30, range: 9, haze: 0, cast: false, min: 1 });
}

// ---------------------------------------------------------------- the blank wall where a door will open
function gate(S, f) {
  const m = S.m, hw = f.w / 2;
  on(m, f, () => {
    body(m, f, 7.5);
    m.use('brickDark'); A.pierced(m, -hw, hw, 0, f.top + 0.05, [portalHole(0)], 0.3);
    m.wall(-hw, 0, hw, 0, -Y, 0);
    m.wall(hw, 0, hw, -7.5, -Y, f.top + 0.05); m.wall(-hw, -7.5, -hw, 0, -Y, f.top + 0.05);
    for (const s of [-1, 1]) { m.use('brickDark').on(s * (hw - 0.4), -Y, 0.8, f.top + Y, 0.25); m.on(s * 2.1, -Y, 0.4, f.top + Y, 0.15); }
    m.use('granite').mould(SEC.band(1.4), -hw, hw, f.top - 0.45, 0.1);
    for (const s of [-1, 1]) m.on(s * 2.5, -Y, 3.0, 0.6, 0.06);
    // bricked-up arches either side hint at what the wall is for
    m.use('granite'); for (const s of [-1, 1]) A.archRing(m, s * 2.75, 2.4, 0.4, 0.16, 0.05, { n: 7 });
    m.use('iron'); A.downpipe(m, -hw + 0.95, 0, f.top - 0.4);
    // a shaded lamp
    if (has(m, 'neck')) K.neck(m, 2.75, 3.62, 0.8, 0.3, { color: 0xffc070, k: 1.8 });
    else {
      m.use('iron').tube([[2.75, 3.6, 0], [2.75, 3.9, 0.4], [2.75, 3.8, 0.8]], 0.025, { cuts: 6 });
      m.m('paint', 0x24302a).cyl(2.75, 3.65, 0.8, 0.3, 0.16, { top: 0.06, n: 12 });
      m.glow(0xffc070, 3).ball(2.75, 3.62, 0.8, 0.08);
    }
  });
  lit(S, f, 2.75, 3.5, 0.8, { target: f.p(2.2, 0, 1.2), angle: 1.0, penumbra: 0.6, color: 0xffc070, intensity: 26, range: 10, haze: 0.6 });
  S.halo(...f.p(2.75, 3.6, 0.8), 1.3, 0xffc070, 0.18);
  mark(S, f, 'poster', -2.75, 1.6, 0.8); mark(S, f, 'leak', 2.75, 2.0, [0.8, 2]); mark(S, f, 'grime', -2.7, 0.9, 1); mark(S, f, 'soot', 2.75, 4.1, 0.8);
}

// ---------------------------------------------------------------- yards beside the house
function yard(S, rich) {
  const m = S.m, e = rich ? 9 : 5, z = HZ + 3.1;
  lodge(S);
  for (const [a, b] of [[-11, -e], [e, 9]]) {
    if (rich) {
      m.use('granite').span(a, 0, z - 0.2, b, 0.8, z + 0.2); m.use('iron'); A.railing(m, [[a, 0.8, z], [b, 0.8, z]], 1.6, { spear: true });
    } else {
      m.use('fence'); for (let x = a; x < b; x += S.lo ? 0.4 : 0.2) m.box(x + 0.1, 0, z + ((x * 7) % 0.03), S.lo ? 0.39 : 0.19, 2.1 + Math.sin(x * 13) * 0.06, 0.04, { bev: 0 });
      m.box((a + b) / 2, 1.7, z - 0.05, b - a, 0.1, 0.05, { bev: 0 }).box((a + b) / 2, 0.5, z - 0.05, b - a, 0.1, 0.05, { bev: 0 });
    }
  }
  m.use('brickDark').span(-11.1, 0, B1 + 1.5, -10.8, 5, HZ + 12, { bev: 0 });
  // a lit passage behind the fence
  if (!rich) { m.use('brickDark').span(-11, 0, HZ + 10, 11.5, 6, HZ + 11, { bev: 0 }); m.glow(0xffc070, 0.8).at(-8, 0, HZ + 9.98, PI, () => m.face(0, 1.6, 0, 1.2, 2.4)); S.light(-8, 3, HZ + 8, { color: 0xffc070, intensity: 30, range: 12, min: 1 }); }
  else { m.use('brickDark').span(-11, 0, HZ + 13, 11.5, 8, HZ + 14, { bev: 0 }); }
  S.clutter('alley', [-10.5, HZ + 0.5, -e - 0.5, HZ + 2.8], { y: Y, density: 0.5 });
  if (!rich) {
    // a shed and a telegraph pole in the yards
    m.use('fence').box(8.6, 0, HZ + 7, 4, 3, 4); m.use('corrugated').box(8.6, 3.1, HZ + 7, 4.6, 0.08, 4.8, { rx: 0.15 });
    m.use('fence').cyl(-6.5, 0, HZ + 5, 0.16, 10, { top: 0.11, n: 8 }); m.box(-6.5, 9, HZ + 5, 2.4, 0.12, 0.12, { bev: 0 }).box(-6.5, 8.3, HZ + 5, 1.8, 0.12, 0.12, { bev: 0 });
    m.use('dark'); for (const x of [-1, -0.4, 0.4, 1]) { m.cable([-6.5 + x, 9.1, HZ + 5], [-30 + x, 9, HZ - 2], 0.015, 1); m.cable([-6.5 + x, 9.1, HZ + 5], [20 + x, 10, HZ + 4], 0.015, 1.2); }
    if (!S.found('barrel', -6.2, Y, HZ + 2.4, 0, { k: 0.8 })) S.prop('barrel', -6.2, Y, HZ + 2.4, 0, { min: 1 });
    if (!S.found('can2', 6, Y, HZ + 2.5, 1, { k: 0.8 })) S.prop('trash', 6, Y, HZ + 2.5, 1, { min: 1 });
    for (const [x, y, kd, s] of [[-3.1, 0.7, 'leak', 1.6], [1.2, 5.5, 'grime', 3], [-1, 6.6, 'soot', 2.5], [4, 3.2, 'crack', 1.5]]) mark(S, AT.house, kd, x, y, s);
  }
}

// A plain rendered outbuilding beside the mansion, with one shaded lamp over a stretch of bare wall.
function lodge(S) {
  const m = S.m, f = frame(QUARREL.lamp[0], B1, N, Y), hw = 1.3, h = 4.6;
  S.palette({ lodge: ['scan:render', { color: 0x6e6a58, grime: 1.5 }] });
  on(m, f, () => {
    const e = hw + 0.05;
    m.use('lodge').box(0, -Y, -4, e * 2, h + Y, 8, { skip: 'bf', bev: 0 });
    m.shade = K.mottle({ amp: 0.18, foot: 0.6, top: h + 1, seed: 3 }); K.face(m, -e, e, -Y, h, 0, { ou: 0.7 }); m.shade = null;
    m.use('granite').on(0, -Y, e * 2, 0.6, 0.03).mould(SEC.sill(0.5), -e, e, 0.6 - Y, 0, { ret: 0 });
    m.use('ashlar').grey(0.8).mould(SEC.band(1.2), -e, e, h - 0.4, 0, { ret: 0 });
    K.neck(m, 0, QUARREL.lamp[1] - Y, 0.6, 0.26, { k: 1.8, hero: true });
    m.use('iron'); A.downpipe(m, -hw + 0.2, 0, h - 0.4, { r: 0.06 });
    if (has(m, 'neck')) m.use('iron').rod([0.9, h - 0.4, 0.03], [0.9, 3.3, 0.03], 0.012, { fixed: 5 }).rod([0.9, 3.3, 0.03], [0, 3.3, 0.03], 0.012, { fixed: 5 }).rod([0, 3.3, 0.03], [0, 3.0, 0.03], 0.012, { fixed: 5 });
  });
  lit(S, f, 0, QUARREL.lamp[1] - Y - 0.1, 0.6, { target: f.p(0, 0, 1.1), angle: 1.1, penumbra: 0.6, color: 0xffc870, intensity: 24, range: 10, shadow: true, priority: 2, near: 0.3, haze: 0.7 });
  S.halo(...f.p(0, QUARREL.lamp[1] - Y, 0.6), 1.3, 0xffc870, 0.18);
  mark(S, f, 'leak', 0.8, 3.6, [0.8, 1.4]); mark(S, f, 'grime', -0.6, 1.0, 1.2);
}

// ---------------------------------------------------------------- the doctor's spectacles
function specs(S) {
  S.into('specs', m => {
    if (put(m, 'specs', 0, 0, 0, 0, { brass: ['gilt', 0xb0a890], glass: glowing(0xc8d8e0, 0.4) }, { hero: true })) return;
    m.m('gilt', 0x9a9080);
    for (const s of [-1, 1]) { m.torus(s * 0.034, 0.012, 0, 0.024, 0.003, { m: 4, n: 16 }); m.rod([s * 0.058, 0.012, 0], [s * 0.06, 0.03, -0.12], 0.0025); }
    m.rod([-0.01, 0.012, 0.005], [0.01, 0.012, 0.005], 0.003);
    m.glow(0xc8d8e0, 0.5); for (const s of [-1, 1]) m.disc(s * 0.034, 0.012, 0, 0.022, { flat: true, n: 12 });
  }, { shadow: false }).scale.setScalar(1.5);
  const gl = S.glows([[0, 0.05, 0, 0.25, 0xd8e8ff, 0.5]], { parent: S.node('specs') });
  S.on((dt, t) => { gl.k.value = 0.5 + 0.5 * Math.sin(t * 3) * S.flashK; });
}

// ---------------------------------------------------------------- John's anger
// Grit and litter lift off the road around him as it gathers, and are flung outward when it breaks.
function rage(S) {
  const th = S.thing('rage'), bl = S.thing('blast'); if (S.bare || !th) return;
  const n = S.tier(0, 30, 70, 100), r = rng(8);
  const bits = S.many(m => m.m('matte', 0x6a6458).cbox(0, 0, 0, 1, 0.5, 0.8, { bev: 0 }), n);
  const B = Array.from({ length: n }, () => ({ a: r() * TAU, d: r.range(0.8, 5), h: r.range(0.2, 2.2), s: r.range(0.02, 0.07), w: r.range(0.3, 1.2), p: r() }));
  const L = S.light(0, -20, 0, { color: 0xa8c8ff, intensity: 30, range: 10, dynamic: true, cast: false, priority: 3 }); L.k(0);
  let k = 0, c = [0, 0, 0];
  bits.show(false);
  S.on((dt, t) => {
    const me = S.g.me; if (me && th.v > 0 && bl.v === 0) c = me.p;
    k += (th.v - k) * Math.min(1, dt * 8 + (dt ? 0 : 1));
    const out = bl.v, vis = k > 0.02 && out < 1;
    bits.show(vis); L.k(vis ? k * (1 - out) : 0); if (!vis) return;
    L.obj.position.set(c[0], 1.6, c[2]);
    B.forEach((b, i) => {
      const q = seg(k, b.p * 0.6, b.p * 0.6 + 0.4), a = b.a + t * b.w * 0.5 * k, d = b.d * (1 - 0.3 * k) + out * 14;
      bits.put(i, c[0] + Math.sin(a) * d, 0.03 + b.h * q + Math.sin(t * 9 + i) * 0.03 * q, c[2] + Math.cos(a) * d, t * b.w, a, i, b.s * (1 - out) * Math.min(1, q * 4));
    });
    bits.done();
  });
}
