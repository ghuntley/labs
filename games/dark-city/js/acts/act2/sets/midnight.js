// The sleeping city at midnight, and its rebuilding.
import * as THREE from '../../../vendor/three.js';
import { scene, seg, lin, inOut, outCubic } from '../lib/scene.js';
import { T } from '../lib/tuning.js';
import { KERB, row, walk, lamp, streetPalette, pave, gutter, roadWear, el, marquee, marqueeText, shopfront, bladeSign, streetSign, nameSign, barberPole, car, fitting } from '../lib/street.js';
import { sheet, loadFonts, board, neon, clockFace, shopView, fill, text, lin as grad, rad, disc, ring, stripes, aged, blotches, spiral, streaks } from '../lib/paint.js';
import { SEC, girder, bar, blade, truss, q3, c3, cable, polar, gear, cog, circle, chunk, rubble, TAU, PI } from '../lib/parts.js';
import { N, S as SOUTH, E, W, vehicleThing } from '../../../sets/common.js';
import { rng, clamp, damp, lerp, smooth } from '../../../core/util.js';

const HALF = 7, FACE = 10.5, XZ = -8, XH = 6; // the cross street under the elevated line
const EL_H = 7.5;

export default base => ({
  ...base,
  lookOpts: { fog: 0.009, fogH: 0.025, fogCol: [0.02, 0.03, 0.022], skyGlow: [0.04, 0.045, 0.02], skyHor: [0.02, 0.028, 0.02], lampCast: 0.75, lampCol: [1, 0.86, 0.45], mid: [1.02, 1.12, 0.8], shadow: [0.88, 1.1, 0.95], olive: 0.9, exposure: 1.1 },
  env: { center: [0, 0, 0] },
  build(k, o) {
    const r = rng(99), B = [];
    const south = { from: -90, to: XZ - XH - 3.5 }, north = { from: XZ + XH + 3.5, to: 60 };
    // ---- the opening stretch: fixed, so that its fittings stay put
    const still = { fixed: true };
    row(B, r, { at: -FACE, face: 1, ...south, low: 17, high: 34, extra: still, tag: 'w', lots: [
      [-52, -40, { id: 'clocks', style: 'victorian', h: 17, d: 16, back: 0.6, crown: 'mansard' }],
      [-30, -17.5, { id: 'barber', style: 'brownstone', h: 13.6, d: 16, back: 0.6, fixed: false, keep: true, max: 40 }],
    ] });
    row(B, r, { at: FACE, face: -1, ...south, low: 17, high: 40, extra: still, tag: 'e', lots: [
      [-50, -32, { id: 'theatre', style: 'theatre', h: 20, d: 22, back: 0.6, hero: true }],
      [-32, -17.5, { id: 'hotel', style: 'hotel', h: 20.4, d: 16, sign: 'HOTEL', fixed: false, keep: true, max: 60, hero: true }],
    ] });
    // ---- the stretch that moves
    row(B, r, { at: -FACE, face: 1, ...north, low: 17, high: 40, tag: 'w', lots: [
      [2, 18, { id: 'gateA', style: 'tenement', h: 27.2, d: 16, hero: true }],
      [27, 45, { id: 'twister', style: 'deco', h: 34, d: 18, max: 90, crown: 'deco', hero: true }],
    ] });
    row(B, r, { at: FACE, face: -1, ...north, low: 17, high: 40, tag: 'e', lots: [
      [2, 18, { id: 'gateB', style: 'victorian', h: 23.8, d: 16, hero: true }],
      [19, 33, { id: 'sinker', style: 'brownstone', h: 17, d: 16, max: 50, hero: true }],
      [34, 50, { id: 'grower', style: 'office', h: 20.4, d: 16, sign: 'BANK', max: 60, hero: true }],
    ] });
    // ---- along the cross street
    for (const s of [-1, 1]) for (const f of [-1, 1]) {
      const a = s > 0 ? 34 : -110, b = s > 0 ? 110 : -34;
      row(B, r, { along: 'x', at: XZ + f * (XH + 3.5), face: -f, from: a, to: b, low: 14, high: 40, tag: 'x', extra: { solid: false } });
    }
    // ---- the way up
    B.push(
      { id: 'wallUp', x: 0, z: 52, w: 22, d: 6, h: 0, style: 'gothic', form: 'wall', fixed: true, max: 40, walk: true },
      { id: 'step1', x: -4, z: 66, w: 8, d: 8, h: 3, style: 'industrial', form: 'lift', fixed: true, walk: true, min: 0.5, max: 20 },
      { id: 'step2', x: -2, z: 76, w: 10, d: 12, h: 19, style: 'warehouse', form: 'lift', fixed: true, walk: true, min: 2, max: 24 },
      { id: 'ledge', x: 0, z: 92, w: 24, d: 20, h: 11, style: 'office', fixed: true, walk: true, yaw: 0 },
    );
    for (const s of [-1, 1]) row(B, r, { at: s * 16, face: -s, from: 60, to: 104, low: 10, high: 24, styles: ['warehouse', 'industrial', 'tenement'], tag: 'y', signs: 0.1 });
    // ---- Avenue M: three towers the machines mean to raise, and their lesser company
    B.push(
      { id: 'aveM1', x: -16, z: 140, w: 14, d: 14, h: 4, style: 'spire', fixed: true, max: 120, yaw: PI, hero: true },
      { id: 'aveM2', x: 4, z: 152, w: 16, d: 16, h: 6, style: 'gothic', fixed: true, max: 120, yaw: PI, hero: true, crown: 'gothic' },
      { id: 'aveM3', x: 22, z: 136, w: 12, d: 12, h: 3, style: 'deco', fixed: true, max: 120, yaw: PI, hero: true, crown: 'deco' },
    );
    [[-34, 160], [-12, 172], [10, 180], [30, 166], [42, 150], [-36, 136], [0, 200], [24, 196], [-26, 198]].forEach(([x, z], i) =>
      B.push({ id: 'm' + i, x, z, w: 12 + (i % 3) * 2, d: 12 + (i % 2) * 3, h: 2 + (i % 3), style: ['deco', 'office', 'gothic', 'spire', 'hotel'][i % 5], fixed: true, max: 70, yaw: PI, seed: 300 + i * 17, lit: 0.5 }));
    // ---- monuments on the skyline, choreographed
    const MON = [['mon0', -70, 120, 26, 'deco', 'deco'], ['mon1', 75, 95, 24, 'gothic', 'spire'], ['mon2', 60, 230, 30, 'deco', 'pyramid'], ['mon3', -75, 215, 26, 'office', 'clock'], ['mon4', -95, 30, 24, 'spire', ''], ['mon5', 100, 20, 26, 'deco', 'lantern'], ['mon6', 0, -130, 30, 'gothic', 'gothic'], ['mon7', 55, -80, 24, 'office', 'cupola']];
    MON.forEach(([id, x, z, w, style, crown], i) => B.push({ id, x, z, w, d: w, h: 50 + (i * 23) % 40, style, crown, yaw: Math.atan2(-x, 40 - z), fixed: true, max: 160, lit: 0.45, seed: 900 + i * 31 }));
    // infill between
    for (let i = 0; i < 36; i++) {
      const x = r.range(-150, 150), z = r.range(-150, 260), w = r.range(16, 26);
      if (Math.abs(x) < 52 && z < 110) continue; if (Math.abs(z - XZ) < 40 && Math.abs(x) < 125) continue; if (Math.abs(x) < 60 && z > 100) continue;
      if (B.some(b => Math.abs(b.x - x) < (b.w + w) / 2 + 6 && Math.abs(b.z - z) < (b.d + w) / 2 + 6)) continue;
      B.push({ id: 'f' + i, x, z, w, d: w, h: Math.round(r.range(20, 75) / 3.4) * 3.4, yaw: Math.atan2(-x, -z) > 0 ? 0 : PI / 2, style: r.pick(['deco', 'gothic', 'office', 'tenement', 'hotel', 'warehouse']), seed: r.int(1, 1e6), solid: false, lit: r.range(0.2, 0.45) });
    }
    for (let i = -1; i <= 1; i++) B.push({ id: 'end' + i, x: i * 26, z: -102, w: 24, d: 20, h: 30 + i * 8 + 8, yaw: 0, style: 'tenement', fixed: true, seed: 50 + i });

    // ---- ground
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-FACE - 1, -HALF] : [HALF, FACE + 1];
      walk(k, a, -92, b, XZ - XH); walk(k, a, XZ + XH, b, 60);
      walk(k, s < 0 ? -30 : FACE + 1, XZ - XH - 3.5, s < 0 ? -FACE - 1 : 30, XZ - XH); walk(k, s < 0 ? -30 : FACE + 1, XZ + XH, s < 0 ? -FACE - 1 : 30, XZ + XH + 3.5);
      for (const z of [-58, -42, -26, 22]) lamp(k, s * (HALF + 0.5), z + (s > 0 ? 6 : 0) * (z < 0 ? 1 : 0), s > 0 ? W : E, { variant: z > 0 ? 1 : 0 });
      k.block(s * 24, 0, XZ, 1, 5, 20);
    }
    for (const x of [-9, 9, -21, 21]) for (const s of [-1, 1]) k.block(x, 0, XZ + s * 3.1, 0.7, EL_H, 0.7);
    k.area(-24, -62, 24, 104);
    for (const s of [-1, 1]) { k.block(s * 18.5, 0, -40, 14, 30, 45); k.block(s * 18.5, 0, 31, 14, 30, 59); k.block(s * 18, 0, 82, 12, 11, 46); }
    k.bounds = [-40, 0, -70, 40, 80, 160];
    k.city({ seed: 99, buildings: B, view: { streets: false, traffic: false } });

    // ---- traffic caught by the chime
    vehicleThing(k, 'cabA', 'cab', 2.6, -36, N);
    vehicleThing(k, 'carB', 'sedan', -3, -27, 0.08);
    k.thing('bus', { at: [5.2, 0, -50], yaw: N, solid: [2.5, 3, 10], lift: 1.8, size: 5 }, t => t.car('bus', 0, 0, 0, { y: 0, clearGlass: true, color: 0x6a5a20 }));
    k.things.cabA.ops[0].clearGlass = true; Object.assign(k.things.carB.ops[0], { clearGlass: true, beam: false });
    k.car('cab', 5.8, -24, N, { lod: 1, lights: 0 });
    k.car('truck', 17, XZ + 1.6, W, { lights: true, lod: 1, beam: false });

    // ---- fittings
    k.street('newsstand', -9.6, -36, E, { y: KERB });
    k.street('hydrant', -7.5, -31, 0, { y: KERB }); k.street('mailbox', 7.6, -30, W, { y: KERB }); k.street('trash', 7.6, -54, 0, { y: KERB });
    k.street('phoneBooth', 9.8, -56, W, { y: KERB, w: 1, d: 1 }); k.street('bench', -9.8, 22, E, { y: KERB });
    k.street('signal', -7.5, XZ - XH - 0.6, SOUTH, { y: KERB, state: 'red' }); k.street('signal', 7.5, XZ + XH + 0.6, N, { y: KERB, state: 'red' });
    k.street('subwayEntrance', -8.9, -66, SOUTH, { y: KERB, solid: false });
    k.crowd(6, -10, -60, 10, -18, { paths: [[[-8.4, KERB, -60], [-8.4, KERB, -18]], [[8.4, KERB, -18], [8.4, KERB, -60]]], kind: 'night' });

    // ---- state the staging drives
    k.thing('train', { at: [0, EL_H, XZ], v: 0 });
    k.thing('works', { at: [0, 0, 0], v: 0 });   // how hard the machines drive the skyline
    k.thing('aveM', { at: [4, 0, 145], v: 0 });  // 0..1 rising, 2 fallen
    k.thing('portal', { at: [8.9, 0, 70], yaw: W, v: 0 }); k.block(10, 0, 70, 2, 6, 8);

    const y = KERB;
    k.mark('start', -1.5, -46, SOUTH); k.mark('vendor', -8.3, -36.5, E, y); k.mark('s1', -7.6, -36, W, y); k.mark('n1', -9.9, -36, E, y);
    k.mark('s2', 8.6, -38, 2.5, y); k.mark('s3', -8.5, -25, 0.4, y); k.mark('s4', -9.6, 22, E, y); k.mark('s5', 1.5, -14, 2.6);
    k.mark('byCab', 1.0, -36, E); k.mark('cross', 0, XZ, SOUTH); k.mark('gate', 0, 10, SOUTH); k.mark('past', 0, 24, SOUTH); k.mark('plaza', 0, 36, SOUTH); k.mark('foot', -4, 59, SOUTH);
    k.roof('onStep', 'step1'); k.roof('onStep2', 'step2'); k.roof('top', 'ledge', 0, 6, SOUTH); k.roof('topEdge', 'ledge', 0, -7, SOUTH);
    k.mark('docFrom', 8.4, 70, W); k.path('docWay', [[6.5, 0, 69], [5, 0, 58], [3, 0, 36]]); k.mark('barberF', -9.5, -24, W, y);
    k.mark('smoker', 9.6, -44, W, y);

    k.shot('freeze', [-5, 9.5, -62], [1, 1, -32], { to: [-3, 4, -54], at2: [1, 1.5, -30], dur: 7, fov: 55 });
    k.shot('rise', [3, 1.2, -13], [-14, 26, 36], { to: [1, 2.5, -6], at2: [-16, 45, 36], dur: 8, fov: 65 });
    k.shot('sky', [40, 75, -70], [0, 25, 50], { to: [-30, 85, -60], at2: [0, 30, 60], dur: 12, fov: 60 });
    k.shot('aveM', [-3, 13.5, 92], [4, 34, 145], { to: [-2, 14.5, 95], at2: [4, 40, 145], dur: 6, fov: 62 });

    k.thing('drive', { tick: drive });
    scene(k, draw);
  },
});

// The machines' own programme for the skyline: waves of growth running outward, towers trading places.
function drive(th, dt, g) {
  const c = g.city, k = g.things.works.v; if (k <= 0.01) return;
  th.t = (th.t ?? 0) - dt; if (th.t > 0) return;
  th.t = T.churnEverySec / k; th.n = (th.n || 0) + 1;
  const r = g.rand;
  const pool = c.list.filter(b => !b.fixed && !b.keep && !b.tunable && !b.anim && !b.goal);
  if (th.n % 6 === 1) { // a wave
    const a = r() * TAU, ox = Math.sin(a) * 60, oz = 40 + Math.cos(a) * 60;
    for (const b of pool) { const d = Math.hypot(b.x - ox, b.z - oz); if (d < 70 && !b.solid) c.to(b, { h: clamp(b.home.h * (th.n % 12 === 1 ? 1.6 : 0.6), 8, 130), twist: r() < 0.3 ? r.range(-1, 1) : 0 }, 5, { ease: 'grind', delay: d / 25 }); }
    return;
  }
  if (th.n % 4 === 0) {
    const m = c.get('mon' + (th.n / 4) % 8);
    if (m && !m.anim) c.to(m, { h: r.range(70, 150), twist: r() < 0.6 ? r.range(-2.2, 2.2) : 0, yaw: m.yaw + (r() < 0.4 ? PI / 2 : 0) }, r.range(7, 11), { ease: 'grind' });
    return;
  }
  for (let i = 0; i < 2 && pool.length; i++) {
    const b = pool.splice(Math.floor(r() * pool.length), 1)[0], q = r(), to = { h: clamp(b.home.h * r.range(0.5, 1.9), 7, 120) };
    if (q < 0.25) to.twist = r.range(-1.4, 1.4);
    else if (q < 0.45) { to.style2 = b.style2 || r.pick(['deco', 'gothic', 'victorian', 'tenement', 'office']); to.morph = b.morph > 0.5 ? 0 : 1; }
    else if (q < 0.55 && !b.solid) to.yaw = b.yaw + PI / 2;
    else if (q < 0.65) { to.lean = b.lean ? 0 : r.range(0.05, 0.12); }
    else if (q < 0.75 && !b.solid) to.w = b.home.w * r.range(0.8, 1.2);
    c.to(b, to, r.range(4, 8), { ease: 'grind' });
  }
}

async function draw(S) {
  const b = S.b, r = S.r, g = S.g;
  await loadFonts();
  streetPalette(S);
  S.palette({ green: ['painted', 0x1c3a30], cream: ['plaster', 0xb8ac90], tile: ['tile', 0x6a5a48] });

  const A = sheet(S, {
    marquee: [768, 160, marqueeText('THE HOLLOW HOUR', 'LATE SHOW MIDNIGHT', 'LOST WEEKEND')],
    side: [256, 160, (x, w, h) => { fill(x, '#f6e8c4', 0, 0, w, h); text(x, 'TONIGHT', w / 2, h * 0.3, 44, { font: 'sans', color: '#111' }); text(x, 'MIDNIGHT', w / 2, h * 0.68, 44, { font: 'sans', color: '#a01818', max: w - 20 }); }],
    clocks: [640, 80, board('CLOCKS & WATCHES', { bg: '#1a2420', fg: '#d8b868' })],
    barber: [640, 80, board('BARBER SHOP', { bg: '#5a1414', fg: '#f0e6cc' })],
    rialto: [96, 512, neon('PALACE', '#ffb040', { vertical: true, frame: '#ff4020' })],
    bar: [256, 96, neon('BAR', '#ff4030')],
    eat: [256, 96, neon('EAT', '#50e0c0')],
    aveM: [384, 96, nameSign('AVENUE M')],
    fifth: [384, 96, nameSign('CALLOWAY ST')],
    shop: [512, 256, (x, w, h, r) => shopView(x, w, h, r)],
    lobby: [512, 256, (x, w, h, r) => { fill(x, grad(x, 0, 0, 0, h, '#c89858', '#6a3a1c', '#2a140c'), 0, 0, w, h); for (let i = 0; i < 6; i++) { fill(x, '#2a1a10', i * w / 6, 0, 8, h); fill(x, 'rgba(255,230,170,.25)', i * w / 6 + 14, 20, w / 6 - 28, h * 0.6); } fill(x, rad(x, w / 2, 0, 0, w / 2, 'rgba(255,240,200,.7)', 'rgba(255,200,120,0)'), 0, 0, w, h); }],
    poster: [128, 192, (x, w, h, r) => { fill(x, grad(x, 0, 0, 0, h, '#1a2a3a', '#7a1a14'), 0, 0, w, h); x.strokeStyle = '#e8c070'; x.lineWidth = 5; spiral(x, w / 2, h * 0.42, 44, 4); text(x, 'THE HOLLOW', w / 2, h * 0.78, 20, { font: 'deco', color: '#f0d8a0', max: w - 12 }); text(x, 'HOUR', w / 2, h * 0.9, 26, { font: 'deco', color: '#f0d8a0' }); }],
    poster2: [128, 192, (x, w, h, r) => { fill(x, '#d8c8a0', 0, 0, w, h); disc(x, w / 2, h * 0.4, 40, '#222'); fill(x, '#222', w / 2 - 50, h * 0.55, 100, 50); text(x, 'NO TOMORROW', w / 2, h * 0.1, 18, { font: 'sans', color: '#8a1010', max: w - 10 }); blotches(x, w, h, r, 8, '80,50,20', 0.3); }],
    awn: [256, 64, (x, w, h, r) => { stripes(x, w, h, 12, '#7a1c1c', '#d8d0b8'); blotches(x, w, h, r, 10, '0,0,0', 0.3); }],
    dial: [256, 256, (x, w) => clockFace(x, w / 2, w / 2, w / 2 - 2, { hands: false, roman: true })],
    dial2: [256, 256, (x, w) => clockFace(x, w / 2, w / 2, w / 2 - 2, { hands: false, face: '#dfe8e0', edge: '#9fb0a8' })],
  });
  S.def('lit', S.glowMat(0xffffff, 0.8, { map: A.tex, vertexColors: true }));
  S.def('sign', S.paint(A.tex, { lit: 0.25, rough: 0.6 }));
  S.def('cloth', S.paint(A.tex, { side: THREE.DoubleSide, rough: 0.9, kind: 'cloth' }));
  const lit = (k, n = 1) => { b.use('lit'); b.grey(n); return A.uv(k); };

  // ---- ground
  for (const s of [-1, 1]) {
    const X = (a, c) => (s < 0 ? [-c, -a] : [a, c]), [a, c] = X(HALF, FACE + 1), [d, e] = X(FACE + 1, 120), kin = s < 0 ? 'e' : 'w';
    pave(b, a, -92, c, XZ - XH, kin + 's'); pave(b, a, XZ + XH, c, 60, kin + 'n');
    pave(b, d, XZ - XH - 3.5, e, XZ - XH, 's'); pave(b, d, XZ + XH, e, XZ + XH + 3.5, 'n');
    gutter(S, b, s * HALF, -62, XZ - XH, -s); gutter(S, b, s * HALF, XZ + XH, 48, -s);
  }
  roadWear(S, -6, -62, 6, 48, 26); roadWear(S, -30, XZ - 5, 30, XZ + 5, 10);
  // worn crossing stripes
  S.mat('line', 'concrete', { color: 0x8a8676, grime: 1.5 });
  b.use('line'); for (const z of [XZ - XH - 2, XZ + XH + 2]) for (let x = -6; x <= 6; x += 1.2) b.flat(x, 0.01, z, 0.6, 2.6);

  // ---- the elevated line
  b.push(0, 0, XZ); el(S, b, 240, { h: EL_H, cols: Array.from({ length: 20 }, (_, i) => (i < 10 ? -9 - i * 12 : 9 + (i - 10) * 12)) });
  for (const x of [-15, 0, 15]) { b.glow(0xffc070, 3); b.box(x, EL_H - 1.75, 0, 0.5, 0.12, 0.3, { bev: 0 }); }
  b.pop();
  for (const x of [-15, 0, 15]) { S.light(x, EL_H - 2.2, XZ, { color: 0xffb860, intensity: 45, range: 16 }); S.halo(x, EL_H - 1.8, XZ, 1.6, 0xffb860, 0.35); }
  // the train that stops on the stroke
  const train = S.group([0, EL_H + 0.06, XZ + 1.75]);
  const cars = await Promise.all([0, 1].slice(0, S.tier(1, 2)).map(i => car(S, 'train', -i * 16.6, 0, 0, E, { parent: train, lights: 1, color: 0x5a4a24, beam: i === 0, lod: i })));
  let tx = -40, tv = 12;
  if (g.frozen) { tx = 14; tv = 0; }
  S.on(dt => {
    if (g.frozen) tv = damp(tv, 0, 2.5, dt); else if (tx > -20) tv = damp(tv, 9, 1, dt);
    tx = Math.min(tx + tv * dt, 40); train.position.x = tx;
    for (const c of cars) c?.userData.update?.(dt, { speed: tv });
  });

  // ---- theatre
  b.at(FACE + 0.6, KERB, -41, W, () => {
    marquee(S, b, 'lit', A.uv('marquee'), { w: 10, d: 3.2, y: 3.5, h: 2, side: A.uv('side') });
    b.use('tile'); b.box(0, 0, 0.1, 12, 3.4, 0.2);
    b.face(0, 1.5, 0.21, 6, 2.8, { uv: lit('lobby', 0.8) }); b.grey(1);
    b.use('brass'); for (let i = 0; i <= 6; i++) b.box(-3 + i, 0.1, 0.24, 0.08, 2.8, 0.08);
    b.use('paint'); b.box(0, 0, 0.9, 1.3, 1.1, 1.1); b.box(0, 2.5, 0.9, 1.5, 0.3, 1.3); b.glow(0xffd8a0, 1.2); b.box(0, 1.1, 0.9, 1.1, 1.4, 0.9, { bev: 0 });
    for (const s of [-1, 1]) { b.use('brass'); b.box(s * 4.4, 0.7, 0.22, 1.3, 1.9, 0.08); b.face(s * 4.4, 1.65, 0.27, 1.1, 1.7, { uv: lit(s < 0 ? 'poster' : 'poster2', 0.7) }); b.grey(1); }
    bladeSign(b, 'lit', A.uv('rialto'), 7.5, 1.8, 9, 0.8);
  });
  S.light(FACE - 1.5, 3.0, -41, { color: 0xffd090, intensity: 90, range: 18, priority: 1 });
  S.light(FACE - 2, 12, -41, { color: 0xff8030, intensity: 80, range: 20, min: 2 });
  S.halo(FACE - 2.6, 4.6, -41, 6, 0xffc080, 0.12);

  // ---- clockmaker's window
  const hands = [];
  b.at(-FACE - 0.6, KERB, -46, E, () => {
    shopfront(S, b, 9, { mat: 'green', sign: ['sign', A.uv('clocks')], d: 1.0, door: 3.2, glass: true });
    b.use('green'); b.face(-0.8, 1.6, 0.05, 6.8, 2.2); b.glow(0x90c8c0, 0.5); b.box(-0.8, 2.5, 0.4, 6, 0.05, 0.08, { bev: 0 });
    const spots = [[-3.5, 1.6, 0.4], [-2.4, 1.2, 0.3], [-1.4, 1.55, 0.45], [-0.3, 1.15, 0.28], [0.6, 1.6, 0.36], [1.7, 1.3, 0.42], [-3.5, 0.9, 0.18], [2.0, 1.85, 0.16], [-2.4, 1.85, 0.18]];
    spots.forEach(([x, y, R], i) => {
      b.use(i % 2 ? 'wood' : 'brass'); b.rod([x, y, 0.1], [x, y, 0.3], R * 1.12, { n: 20 });
      if (i % 3 === 0) b.box(x, y - R * 2.4, 0.18, R * 0.9, R * 1.6, 0.14);
      const uv = lit(i % 2 ? 'dial2' : 'dial', 0.75), c0 = b.v(x, y, 0.31, 0, 0, 1, (uv[0] + uv[2]) / 2, (uv[1] + uv[3]) / 2);
      for (let j = 0; j <= 20; j++) { const a = j / 20 * TAU, cs = Math.cos(a), sn = Math.sin(a); b.v(x + cs * R, y + sn * R, 0.31, 0, 0, 1, uv[0] + (uv[2] - uv[0]) * (0.5 + cs / 2), uv[1] + (uv[3] - uv[1]) * (0.5 + sn / 2)); if (j) b.t(c0, c0 + j, c0 + j + 1); }
      b.grey(1);
      hands.push({ p: b.world(x, y, 0.33), R });
    });
  });
  clockHands(S, hands, E);
  S.light(-FACE + 0.6, 2.2, -46.8, { color: 0xc8e0d0, intensity: 25, range: 9 });

  // ---- barber: rides with its building
  const barber = follow(S, 'barber');
  S.part(q => {
    q.at(0, KERB, 8, 0, () => shopfront(S, q, 8, { mat: 'paint', sign: ['sign', A.uv('barber')], view: ['lit', A.uv('shop')], awning: ['cloth', A.uv('awn')], d: 0.6 }));
  }, { parent: barber });
  barberPole(S, [2.2, 1.3, 8.8], barber);
  S.light(0, 2.4, 10, { color: 0xffd8a0, intensity: 30, range: 10, parent: barber });

  // neon down the street
  for (const [x, z, yaw, key] of [[-FACE, -56, E, 'bar'], [FACE, -60, W, 'eat']]) {
    b.at(x, 0, z, yaw, () => bladeSign(b, 'lit', A.uv(key), 4.2, 2.2, 0.9));
    S.light(x * 0.85, 4.5, z, { color: key === 'bar' ? 0xff4030 : 0x50e0c0, intensity: 25, range: 10, min: 1 });
  }
  streetSign(b, 'sign', A.uv('fifth'), -7.4, KERB, XZ - XH - 1.6, 0.3);

  // ---- the broken ground and Avenue M
  b.use('stone'); S.mat('rubble', 'concrete', { color: 0x55524c });
  b.use('rubble');
  for (const [x, z] of [[10.5, 63], [10.5, 78], [-11, 64], [-11, 80], [6, 80]]) rubble(b, x, 0, z, 2, 14, r, 0.5);
  // the stump of a wall the doctor will step through
  S.mat('brick', 'brickDark'); b.use('brick');
  b.at(9, 0, 70, W, () => b.extrude([[-4, 0], [4, 0], [4, 3.5], [3, 4.2], [2.2, 4], [1.2, 5.6], [-0.5, 6], [-1.6, 5.2], [-2.4, 5.4], [-3.2, 3.8], [-4, 3.6]], 1.2, -1.2));
  b.use('rust'); for (let i = 0; i < 6; i++) { const x = (i % 2 ? 10.5 : -10.5) + r(), z = 62 + r() * 18; b.beam([x, 0, z], [x + r.range(-2, 2), r.range(1, 4), z + r.range(-2, 2)], 0.3, 0.4); }
  for (let i = 0; i < 10; i++) S.decal('crack', r.range(-10, 10), 0.012, r.range(56, 80), r.range(3, 6));
  S.light(4, 6, 60, { color: 0xffb060, intensity: 80, range: 22 }); S.light(5, 5, 70, { color: 0xffc080, intensity: 50, range: 14 });
  S.light(-2, 16, 92, { color: 0x9fc8c0, intensity: 60, range: 24, min: 1 });
  avenueM(S, A);

  // ---- smoke held in the air beside the theatre steps
  frozenSmoke(S, [9.25, 1.75, -44]);

  // ---- the door the doctor steps out of
  portal(S, 'portal');

  // steam from the gratings stops with everything else
  const steam = [S.emit('steam', -4.5, 0, -42, { size: 1.2, rate: 0.5 }), S.emit('steam', 3, 0, 28, { size: 2, rate: 0.7, min: 1 }), S.emit('steam', 12, 0, XZ + 3, { size: 1.4, rate: 0.6, min: 2 })];
  let was = null;
  S.on(() => { if (g.frozen !== was) { was = g.frozen; for (const s of steam) s.set({ rate: was ? 0 : 0.6 }); } });

  upheaval(S);
  S.faceLight({ i: 4, range: 6, color: 0xffd8a8 });
}

// A group that keeps station with a building's base.
export function follow(S, id) {
  const B = S.g.city.get(id), grp = S.group([B.x, B.y, B.z], null, B.yaw);
  S.on(() => { grp.position.set(B.x, B.y, B.z); grp.rotation.y = B.yaw; grp.visible = B.h > 3; });
  return grp;
}

// Hands for a wall of clocks, all creeping up on twelve.
export function clockHands(S, list, yaw) {
  const geo = new THREE.BoxGeometry(0.07, 1, 0.02).translate(0, 0.4, 0), mat = new THREE.MeshBasicMaterial({ color: 0x0a0806 }); S.own.push(mat);
  const im = new THREE.InstancedMesh(geo, mat, list.length * 2); im.userData.own = true; im.frustumCulled = false; S.root.add(im);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), Z = new THREE.Vector3(0, 0, 1), P = new THREE.Vector3(), Sc = new THREE.Vector3();
  let t = 0, last = -1;
  S.on(dt => {
    if (!S.g.frozen) t += dt;
    const mins = S.g.frozen ? 60 : 57 + Math.min(2.9, Math.floor(t) * 0.25);
    if (mins === last) return; last = mins;
    list.forEach((h, i) => {
      const m = mins + (S.g.frozen ? 0 : (i % 3) * 0.3 - 0.3);
      [[-(m / 60) * TAU, 0.8], [-((11 + m / 60) / 12) * TAU, 0.52]].forEach(([a, L], j) => { Q.setFromAxisAngle(Z, a).premultiply(Qy); im.setMatrixAt(i * 2 + j, M.compose(P.set(...h.p), Q, Sc.set(h.R * (j ? 1.4 : 1), h.R * L, 1))); });
    });
    im.instanceMatrix.needsUpdate = true;
  });
}

function frozenSmoke(S, at) {
  if (!S.lv) return;
  const tex = S.tex(128, 256, (x, w, h, r) => {
    x.filter = 'blur(5px)';
    for (let i = 0; i < 5; i++) { x.strokeStyle = `rgba(255,255,255,${0.25 - i * 0.03})`; x.lineWidth = 10 - i; x.beginPath(); for (let j = 0; j <= 40; j++) { const t = j / 40; x.lineTo(w / 2 + Math.sin(t * 9 + i) * t * 40 + Math.sin(t * 23 + i * 2) * 5, h - t * h); } x.stroke(); }
  });
  const m = S.glowMat(0xb8c0b8, 0.5, { map: tex, add: true, side: THREE.DoubleSide });
  const grp = S.group(at);
  for (let i = 0; i < 3; i++) { const p = S.mesh(new THREE.PlaneGeometry(0.5, 1).translate(0, 0.5, 0), m, [0, 0, 0], grp); p.rotation.y = i * 1.05; }
  S.on((dt, t) => { grp.visible = !!S.g.frozen; });
}

// A seam of cold light that opens in a wall.
export function portal(S, name, o = {}) {
  const th = S.thing(name); if (!th) return;
  const node = S.node(name), w = o.w || 1.5, h = o.h || 2.7;
  const u = { uOpen: { value: 0 }, uC: { value: new THREE.Color(o.color ?? 0x70d8ff) } };
  const mat = new THREE.ShaderMaterial({ uniforms: { ...u, uT: S.uT ||= { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uOpen, uT; uniform vec3 uC; varying vec2 vU;
      void main(){ vec2 p = (vU - 0.5) * 2.0; float o = uOpen;
        vec2 q = vec2(p.x / max(0.02, o * 0.62), (p.y + 0.1) / max(0.05, min(1.0, o * 2.5) * 0.8));
        float top = max(q.y - 0.45, 0.0) * 1.8; float d = length(vec2(q.x, top)); d = q.y < -1.0 ? 2.0 : d;
        float inside = smoothstep(1.0, 0.92, d), edge = exp(-abs(d - 1.0) * 9.0) * step(0.001, o);
        vec2 c = vec2(p.x, p.y * 1.6); float a = atan(c.y, c.x), r = length(c);
        float sw = 0.5 + 0.5 * sin(a * 3.0 + r * 14.0 - uT * 3.0);
        vec3 col = uC * (inside * (0.25 + 0.9 * sw * sw) * (1.2 - r * 0.6) + edge * 2.5);
        float halo = exp(-max(d - 1.0, 0.0) * 3.0) * 0.35 * o * (1.0 - inside);
        gl_FragColor = vec4(col + uC * halo, clamp(inside + edge + halo, 0.0, 1.0) * min(1.0, o * 4.0)); }` });
  mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  S.own.push(mat);
  const m = S.mesh(new THREE.PlaneGeometry(w * 1.7, h * 1.3), mat, [0, h * 0.5 + h * 0.02, 0.05], node); m.renderOrder = 4;
  const L = S.light(0, 1.4, 1.2, { color: o.color ?? 0x70d8ff, intensity: o.i ?? 40, range: 14, parent: node, cast: false });
  S.bind(name, v => { u.uOpen.value = v; m.visible = v > 0.001; L.k(v); });
  return m;
}

// The groundworks of Avenue M: a lit plan on the earth, rings of force climbing the towers.
function avenueM(S, A) {
  const g = S.g, c = g.city;
  const plan = S.tex(1024, 1024, (x, w, h, r) => {
    x.strokeStyle = '#fff'; x.lineWidth = 5;
    for (let i = 1; i < 8; i++) ring(x, w / 2, h / 2, i * 62, `rgba(255,255,255,${0.8 - i * 0.08})`, i % 3 ? 3 : 8);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; x.lineWidth = i % 6 ? 2 : 6; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 60); x.lineTo(w / 2 + Math.cos(a) * 480, h / 2 + Math.sin(a) * 480); x.stroke(); }
    x.lineWidth = 10; spiral(x, w / 2, h / 2, 300, 3);
  });
  const ground = S.spill(4, 0.15, 160, 130, 130, 0x60d8d0, 0.5, { map: plan });
  const L = S.light(4, 12, 128, { color: 0x70d8e0, intensity: 2500, range: 90, cast: false });
  const L2 = S.light(4, 60, 175, { color: 0xffb060, intensity: 4000, range: 120, min: 1 });
  // collars of light that travel up each rising tower
  const band = S.tex(16, 64, (x, w, h) => fill(x, grad(x, 0, 0, 0, h, 'rgba(255,255,255,0)', 'rgba(255,255,255,.5)', '#fff', 'rgba(255,255,255,0)'), 0, 0, w, h), { linear: true });
  const ringMat = S.glowMat(0x80e8e0, 0.35, { map: band, add: true, side: THREE.DoubleSide });
  const ids = ['aveM1', 'aveM2', 'aveM3'];
  const collars = ids.map(id => { const B = c.get(id), m = S.mesh(new THREE.CylinderGeometry(1, 1.05, 5, 4, 1, true).rotateY(PI / 4), ringMat); m.visible = false; return { B, m, ph: ids.indexOf(id) }; });
  const sign = S.part(q => streetSign(q, 'sign', A.uv('aveM'), 0, 0, 0, 0), { at: [-7, 11, 99], yaw: PI - 0.4 });
  sign.scale.setScalar(1.2);
  let k = 0;
  S.on((dt, t) => {
    const v = g.things.aveM.v, want = v > 1.5 ? 0.1 : v;
    k = dt ? damp(k, want, 1.5, dt) : want;
    if (ground) { ground.visible = k > 0.01; ground.material.color.setRGB(0.12 * k, 0.6 * k, 0.55 * k); ground.rotation.z = t * 0.03; }
    L.k(k); L2.k(0.3 + 0.7 * k);
    for (const q of collars) {
      const on = k > 0.3 && q.B.h > 8 && S.lv > 0; q.m.visible = on; if (!on) continue;
      const u = (t * 0.35 + q.ph * 0.33) % 1, s = q.B.w * 0.72 + 0.3;
      q.m.position.set(q.B.x, q.B.y + u * q.B.h, q.B.z); q.m.scale.set(s, 1.5 - u, s); q.m.rotation.y = q.B.yaw + q.B.twist * u;
    }
  });
  S.cross('aveM', 1.5, () => {
    for (const id of ids) { const B = c.get(id); S.burst('crumble', [B.x, 20, B.z], { scale: 8 }); S.burst('riseDust', [B.x, 0, B.z], { scale: 10 }); S.fx.debris({ pos: [B.x, 25, B.z - 8], count: 20, kind: 'stone', size: 1.5, spread: 8 }); }
  });
}

// Extra weight for every building on the move near the player: falling grit, dust rolling off the
// footings, and light from below leaking through the seams.
function upheaval(S) {
  if (!S.lv) return;
  const g = S.g, c = g.city, near = c.list.filter(b => b.solid && Math.abs(b.x) < 40 && b.z < 110);
  const seam = S.tex(128, 64, (x, w, h, r) => {
    for (let i = 0; i < w; i += 2) { const k = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.11) * Math.sin(i * 0.037 + 1)) * (0.7 + r() * 0.3); fill(x, grad(x, 0, h * (1 - k), 0, h, 'rgba(255,255,255,0)', 'rgba(255,255,255,0)', `rgba(255,255,255,${0.12 * k})`, `rgba(255,255,255,${k})`), i, 0, 2, h); }
  }, { linear: true });
  const pool = [];
  for (let i = 0; i < S.tier(0, 3, 6); i++) {
    const m = S.glowMat(0xffa850, 0, { map: seam, add: true });
    const me = S.mesh(new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(PI / 4).translate(0, 0.5, 0), m); me.visible = false; me.renderOrder = 3;
    pool.push({ me, m, b: null, k: 0 });
  }
  const glowL = S.light(0, -20, 0, { color: 0xffa050, intensity: T.seamLight, range: T.seamLightRangeM, dynamic: true, bounce: false, haze: 0.2 }); glowL.k(0);
  // The nearest point of a building's foot to (x, z), pushed `out` metres clear of the wall.
  const foot = (b, x, z, out = 0, slide = 0) => {
    const [lx, lz] = b.local(x, z), hw = b.w / 2, hd = b.d / 2;
    let px = clamp(lx, -hw, hw), pz = clamp(lz, -hd, hd);
    const d = Math.hypot(lx - px, lz - pz);
    if (Math.abs(lx) - hw > Math.abs(lz) - hd) { px = (Math.sign(lx) || 1) * (hw + out); pz = clamp(pz + slide, -hd, hd); }
    else { pz = (Math.sign(lz) || 1) * (hd + out); px = clamp(px + slide, -hw, hw); }
    const [wx, wz] = b.world(px, pz); return [wx, wz, d];
  };
  let acc = 0, lk = 0, lit = null;
  S.on((dt, t) => {
    if (!dt) return;
    const cam = S.R.camera.position, me = g.me?.p || [cam.x, cam.y, cam.z]; let best = null, bk = 0;
    for (const b of near) {
      const mv = Math.max(b.moving, b.strain * 0.6);
      if (mv < 0.15 || b.h < 0.5) continue;
      let s = pool.find(p => p.b === b) || pool.find(p => !p.b);
      if (s) { s.b = b; s.want = mv; }
      const d = Math.hypot(b.x - cam.x, b.z - cam.z), sc = mv / (1 + d * 0.05); if (sc > bk) { bk = sc; best = b; }
    }
    for (const s of pool) {
      if (!s.b) continue;
      const b = s.b, mv = Math.max(b.moving, b.strain * 0.6);
      s.k = damp(s.k, mv > 0.1 ? Math.min(1, mv) : 0, 3, dt);
      if (s.k < 0.02 && mv < 0.1) { s.b = null; s.me.visible = false; continue; }
      // close to the lens the glow thins to a line at the foot of the wall
      const far = seg(foot(b, cam.x, cam.z)[2], T.seamNearM, T.seamFarM);
      s.me.visible = true; s.me.position.set(b.x, b.y, b.z); s.me.rotation.y = b.yaw; s.me.scale.set(b.w + 0.5, lerp(0.8, T.seamHeightM, far) * (0.6 + 0.4 * s.k), b.d + 0.5);
      const f = s.k * T.seamGlow * lerp(T.seamNearK, 1, far) * (0.85 + 0.15 * Math.sin(t * 7 + b.i) * S.flashK); s.m.color.setRGB(f, f * 0.55, f * 0.22);
    }
    // The light hugs the wall and slides along it, away from whoever stands near.
    if (best !== lit && lk < 0.05) lit = best;
    let want = 0;
    if (lit) {
      const [lx, lz] = lit.local(me[0], me[2]), side = (Math.abs(lx) - lit.w / 2 > Math.abs(lz) - lit.d / 2 ? lz : lx) > 0 ? -1 : 1;
      let [x, z] = foot(lit, me[0], me[2], 1.2);
      const gap = Math.hypot(x - me[0], z - me[2]);
      if (gap < T.seamClearM) [x, z] = foot(lit, me[0], me[2], 1.2, side * Math.sqrt(T.seamClearM ** 2 - gap ** 2));
      const clear = Math.min(Math.hypot(x - me[0], z - me[2]), Math.hypot(x - cam.x, z - cam.z));
      glowL.obj.position.set(x, lit.y + 0.8, z);
      if (lit === best) want = Math.min(1, bk * 1.5) * seg(clear, T.seamClearM * 0.5, T.seamClearM);
    }
    lk = damp(lk, want, 3, dt); glowL.k(lk);
    acc += dt;
    if (acc > 0.5 && best && S.hi) {
      acc = 0; const b = best, [lx, lz] = b.local(cam.x, cam.z);
      const ex = Math.abs(lx) / b.w > Math.abs(lz) / b.d, px = ex ? Math.sign(lx) * b.w / 2 : (Math.random() - 0.5) * b.w, pz = ex ? (Math.random() - 0.5) * b.d : Math.sign(lz) * b.d / 2;
      const [x, z] = b.world(px, pz), y = Math.min(b.top, 6 + Math.random() * 14);
      if (Math.random() < 0.5) S.fx.debris({ pos: [x, y, z], count: 3, kind: Math.random() < 0.5 ? 'brick' : 'stone', size: 0.18, spread: 1, vel: 2 });
      else S.burst('grit', [x, y, z], { scale: 3 });
      if (Math.abs(b.vel[0]) + Math.abs(b.vel[2]) > 0.3) S.burst('dust', [x, 0.3, z], { scale: 4 });
    }
  });
}
