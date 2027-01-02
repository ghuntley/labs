// Views for act maid: set builders, model factories, screens and activity dressing.
import { PEAK, STOOLS, TABLES } from './sets.js';
import { model, instance } from '../../gfx/kit.js';
import { THREE, baked, slider, lifter, text, prop } from '../../app/kit.js';
import { rng } from '../../core/util.js';
const PI = Math.PI;
const door = (w = 1, h = 2.8) => slider('maid/sdoor', w, h, 1, 2.8);
const grime = (B, n, area, kinds = ['scuff', 'grime', 'stain', 'oil', 'smear']) => B.grime(area, n, { kinds, min: 0.8, max: 2.2 });
const glow = (B, x, y, z, yaw, w, h, c = [0.8, 0.9, 1.1], wash = 0x90b0ff) => B.at(x, y, z, yaw, () => { B.box('light', 0, 0, 0.02, w, h, 0.04, c, { mid: true, shadow: false }); B.border('gunmetal', 0, 0, 0, 0, w + 0.1, h + 0.1, 0.08, 0.1); B.card('wash', 0, 0, 0.12, 0, w * 1.6 + 0.6, h * 2 + 0.8, wash, 0.14); });

async function valley(B) {
  const R = rng(11);
  B.terrain({ a: 'grass', b: 'dirt', rock: 'cliff', size: 2400, inner: 200, cz: 200, tintA: [0.3, 0.75, 0.45], snow: 260, mask: (x, z) => (z > 300 ? 0.6 : 0.1) });
  for (let i = 0; i < 160; i++) { const x = R.range(-400, 400), z = R.range(120, 420); if (Math.abs(x) < 70 && z < 160) continue; B.model('maid/pine', x, B.def.terrain(x, z) - 0.5, z, { s: R.range(1.2, 2.2), yaw: R() * 6, many: true, shadow: false }); }
  for (let i = 0; i < 12; i++) { const x = R.range(-80, 80), z = R.range(10, 140); B.model('maid/boulder', x, B.def.terrain(x, z) - 1, z, { s: R.range(0.5, 1.5), yaw: R() * 6 }); }
  B.grass({ cx: 0, cz: 40, span: 160, density: 0.5 });
  B.rocks(60, [-150, 0, 150, 200], { min: 0.5, max: 3 }); B.scrub(160, [-120, 0, 120, 160], { min: 1, max: 3, kinds: ['bush', 'tuft'] });
  const woods = async () => {
    const md = await model('maid/pine'), root = new THREE.Group(), r = rng(5), T = [];
    for (let i = 0; i < (B.q.detail ? 40 : 20); i++) {
      const t = instance(md), x = r.range(-60, 60), z = r.range(-30, 70), y = B.def.terrain(x, z + 60);
      t.scale.setScalar(r.range(1, 1.6)); root.add(t); T.push({ t, x, y, z, d: r() * 0.4, sp: r.range(-3, 3), a: r() * 6 });
    }
    return { root, update: (dt, p) => { for (const q of T) { const k = Math.min(1, Math.max(0, ((p.st.lift || 0) - q.d) / 0.6)); q.t.position.set(q.x * (1 - k * 0.8) + Math.cos(q.a + k * 6) * 8 * k, q.y + k * k * 260, q.z * (1 - k * 0.8) + 10 * k); q.t.rotation.set(k * q.sp, q.a + k * 5, k * q.sp * 0.5); q.t.visible = k < 0.99; } } };
  };
  return { props: { woods } };
}

async function canal(B, def) {
  const alarm = def.variant === 'alarm';
  B.cyl('hull', 0, 4, 20, 9.2, 200, 0x90949c, { rx: PI / 2, mid: true, open: true, inside: true, n: 40, shell: true });
  B.box('deckplate', 0, -0.4, 20, 17, 0.4, 200, 0x606468, { shell: true });
  B.lighting({ box: false });
  const lampC = alarm ? 0xff4030 : 0x90b8ff;
  for (const s of [-1, 1]) {
    B.lightStrip([s * 6.6, 0.25, -60], [s * 6.6, 0.25, 100], { n: [-s, 0, 0], color: lampC, w: 0.12, wash: 0.3 });
    B.lightStrip([s * 5.5, 0.01, -40], [s * 5.5, 0.01, 60], { n: [0, 1, 0], color: lampC, w: 0.1, wash: 0.5 });
    B.pipes([[s * 7.6, 1.2, -40], [s * 7.6, 1.2, s > 0 ? 11 : 60]], 3, { step: [0, 0.45, 0], r: 0.16, every: 6 });
    for (let z = -25; z < 50; z += 12) if (!(s > 0 && Math.abs(z - 14) < 6)) B.greebles(s * 8.6, 3.8, z, -s * PI / 2, 4, 2.4, { depth: 0.3, scale: 2, lights: 0.15 });
  }
  B.decal('pad', 0, -8, 9, { a: 0.6 }); B.stencil('EAR CANAL 2', 0, 0.01, 4, 0, 6, { flat: true, tint: 0xe0b020 });
  for (let z = -70; z < 120; z += 6) if (Math.abs(z - 14) > 2) B.model('maid/ring', 0, 0, z, { many: true, shadow: false });
  for (const s of [-1, 1]) { B.box('gunmetal', s * 6.8, 0, 20, 0.3, 0.2, 200); B.pipe([[s * 8, 6.5, -60], [s * 8, 6.5, 100]], 0.3, { every: 6, tint: 0x606870 }); }
  B.box('panel', 7.4, 0, 14, 2.2, 4.2, 5, 0x70767e); B.hazard([5.6, 0, 12.5], [5.6, 0, 15.5], 0.4); B.model('maid/frame', 6.3, 0, 14, { yaw: -PI / 2 });
  B.sign(['EMERGENCY EXIT', 'ALARM WILL SOUND'], 6.25, 3.9, 12.4, 1.6, 0.6, { yaw: -PI / 2, bg: '#eee', fg: '#b01010', font: 'condensed' });
  B.ball('neon', 6.3, 3.9, 14, 0.15, [1, 0.08, 0.06]); B.halo(6.1, 3.9, 14, 0.9, 0xff2010, 0.4, { flicker: 'pulse' });
  for (let z = -20; z <= 30; z += 10) B.light(0, 9, z, alarm ? 0xff5040 : 0xc0d0ff, 30, 22);
  B.light(4, 3, 14, 0xffd0a0, 8, 10);
  grime(B, 20, [-6, -20, 6, 24]);
  return { props: { door: door(1.1, 3.4) } };
}

async function corridor(B) {
  B.room(6, 4.2, 32, { z: -2, floor: 'deckplate', wall: 'panel', ceil: 'paint', wt: 0x8a8e96, ct: 0x50545a, ft: 0x6a6e74, mirror: { k: 0.45, blur: 1.5 }, trim: { m: 'gunmetal', profile: 'tech', h: 0.25, depth: 0.08 } });
  for (const s of [-1, 1]) B.pipes([[s * 2.8, 3.5, -17.9], [s * 2.8, 3.5, 13.9]], 2, { step: [0, 0.25, 0], r: 0.07, every: 4, wall: [s * 0.2, 0, 0] });
  B.hazard([-0.6, 0, 13], [1.8, 0, 13], 0.4); B.wallDecal('danger', 2.4, 1.8, 13.99, PI, 0.6); B.junction(2.4, 1, 14, PI, { up: 0 });
  for (let z = -16; z < 14; z += 4) {
    B.model('maid/frame', 0, 0, z, { s: [2.4, 1.05, 1] });
    for (const s of [-1, 1]) { glow(B, s * 3, 2.65, z + 2, -s * PI / 2, 1.4, 0.45); if ((z / 4 + (s > 0 ? 1 : 0)) % 2) B.vent(s * 3, 1.2, z + 2, -s * PI / 2, 1.4, 0.8); else B.greebles(s * 3, 1.3, z + 2, -s * PI / 2, 2, 1.2, { depth: 0.1 }); }
    B.fixture('strip', 0, 4.2, z + 2, { w: 2, light: false, color: 0xd0dcf0 });
    if (z % 8 === 0) B.decal('chevrons', 0, z + 2, 1.4, { yaw: 0, a: 0.5 });
    if (z % 8 === 0) B.light(0, 3.6, z + 2, 0xd0dcf0, 10, 12);
  }
  B.model('maid/crate', -2.4, 0, -8); B.model('maid/crate', 2.4, 0, 0, { yaw: 0.2 });
  B.model('maid/frame', 0.6, 0, 13.9, { yaw: PI });
  B.sign(['SELF DESTRUCT', 'AUTHORIZED HANDS ONLY'], 0.6, 3.85, 13.95, 2.6, 0.5, { yaw: PI, fg: '#ff5040', font: 'tech' });
  B.light(0, 3, 11, 0xffe0c0, 8, 10);
  grime(B, 12, [-2.5, -17, 2.5, 13]);
  const panel = prop((K, p) => {
    K.box('gloss', 0x30343a, 0.6, 0.7, 0.08);
    const draw = ok => (c, w, h) => { c.fillStyle = ok ? '#0a3010' : '#300808'; c.fillRect(0, 0, w, h); c.fillStyle = ok ? '#40ff70' : '#ff3020'; c.beginPath(); c.ellipse(w / 2, h * 0.62, w * 0.2, h * 0.2, 0, 0, 7); c.fill(); for (let i = 0; i < 4; i++) c.fillRect(w * (0.31 + i * 0.1), h * (0.2 + Math.abs(i - 1.5) * 0.05), w * 0.08, h * 0.35); c.save(); c.translate(w * 0.3, h * 0.65); c.rotate(-0.8); c.fillRect(-w * 0.04, -h * 0.2, w * 0.09, h * 0.2); c.restore(); };
    const s = K.canvas(0.48, 0.58, draw(false), 0, 0, 0.045, { px: 128, glow: 1.5 }); let was = 0;
    return (dt, p) => { if (p.st.ok !== was) { was = p.st.ok; s.redraw(draw(was)); } };
  });
  return { props: { door: door(1.1, 3.4), panel } };
}

async function vault(B, def) {
  const alarm = def.variant === 'alarm', C = alarm ? [1.1, 0.35, 0.25] : [0.8, 0.9, 1.1], Wc = alarm ? 0xff4030 : 0x90b0ff;
  B.room(16, 6.2, 22, { z: 1, floor: 'deckplate', wall: 'panel', ceil: 'hull', wt: 0x8a8e96, ct: 0x50545a, ft: 0x6a6e74, mirror: { k: 0.55, blur: 1.4 }, trim: { m: 'gunmetal', profile: 'tech', h: 0.3, depth: 0.1 } });
  for (const s of [-1, 1]) {
    B.box('panel', s * 5.5, 0, 10, 5, 6.2, 4, 0x7a8088, { shell: true });
    for (let z = -8; z <= 6; z += 3.5) { B.box('brushed', s * 7.9, 0, z, 0.3, 6.2, 0.5, 0x6a7078); for (const y of [0.6, 4.2]) glow(B, s * 8, y + 0.17, z + 1.75, -s * PI / 2, 2.2, 0.32, C, Wc); }
    for (let i = 0; i < 4; i++) { B.cyl('light', s * (3.8 + i * 1.1), 3.6, 7.97, 0.3, 0.05, C, { rx: PI / 2, mid: true, shadow: false }); B.torus('gunmetal', s * (3.8 + i * 1.1), 3.6, 7.95, 0.32, 0.05, undefined, { upright: true }); }
    B.card('wash', s * 5.5, 3.6, 7.95, PI, 5, 2, Wc, 0.15);
    B.panels('paint', s * 5.5, 0.5, 8, PI, 4, 2.2, { cols: 4, rows: 2, inset: 0.1, tint: 0x80868e });
    B.greebles(s * 5.5, 4.9, 8, PI, 4, 1.2, { depth: 0.15 });
    B.pipes([[s * 7.7, 5.1, -9.9], [s * 7.7, 5.1, 7.9]], 2, { step: [0, 0.3, 0], r: 0.1, every: 3.5, wall: [s * 0.3, 0, 0] });
    B.fixture('beacon', s * 3.3, 4.3, 8, { yaw: PI, light: false });
    glow(B, s * 5, 3, -10, 0, 0.4, 3, C, Wc); B.vent(s * 3.4, 1.2, -10, 0, 1.2, 0.8);
    B.lightStrip([s * 2.98, 0.3, 8.4], [s * 2.98, 0.3, 11.8], { n: [-s, 0, 0], color: 0xff4030, wash: 0.5 });
  }
  B.greebles(8, 2.6, -1, -PI / 2, 2.6, 2, { depth: 0.12 }); B.greebles(8, 2.6, 6, -PI / 2, 2.4, 2, { depth: 0.12 }); B.greebles(-8, 2.8, -6.2, PI / 2, 2.6, 2, { depth: 0.12 });
  B.console(-8, 0, 0.75, PI / 2, { kind: 'wall', w: 1.6, screen: 0x50ff90 });
  B.duct([[4, 5.5, -10], [4, 5.5, 8]]); B.cables([-4, 5.7, -8], [-4, 5.7, -4.5], 3, { sag: 0.5 });
  B.hazard([-3, 0, 7.4], [3, 0, 7.4], 0.4); B.stencil('SELF DESTRUCT', 0, 0.01, 6.6, 0, 4, { flat: true, tint: 0xc02820 });
  B.wallDecal('voltage', 7.99, 2.4, -5, -PI / 2, 0.6);
  B.model('maid/frame', 0, 0, 8.1, { s: [2.7, 1.3, 1.2], yaw: PI });
  B.model('maid/buttonwall', 0, 0, 11.75, { yaw: PI });
  B.sign(['DO NOT PRESS UNLESS', 'ABSOLUTELY, POSITIVELY', 'SERIOUS'], 0, 1.15, 11.56, 1.1, 0.4, { yaw: PI, bg: '#c01810', fg: '#fff', glow: 1.2, font: 'condensed' });
  B.box('gloss', 3.6, 1.1, 7.88, 0.4, 0.5, 0.14, 0x30343a); B.box('glow', 3.6, 1.4, 7.8, 0.2, 0.08, 0.02, [0.1, 0.8, 0.2]);
  B.model('maid/bench', -7.5, 0, -2, { yaw: PI / 2 });
  B.box('brushed', 7.75, 1.35, -5, 0.5, 0.05, 1.4, 0x808890); for (const z of [-5.5, -4.5]) B.beam('gunmetal', [8, 1, z], [7.6, 1.35, z], 0.02);
  B.model('maid/grate', 3, 0, 1);
  B.box('tread', -7.3, 3.3, 4, 1.4, 0.2, 4, 0x606870); B.railing([-6.65, 3.5, 2], [-6.65, 3.5, 6], { h: 0.95, every: 1, tint: 0xc0a040 });
  B.model('maid/frame', 0, 0, -9.9, { s: [1.2, 1, 1] });
  for (let z = -8; z <= 6; z += 3.5) B.box('gunmetal', 0, 5.8, z, 16, 0.4, 0.5);
  for (const [x, z] of [[-4, -5], [4, -5], [-4, 4], [4, 4]]) { B.light(x, 5, z, 0xd8e0ff, 16, 14); B.fixture('panel', x * 0.5, 6.2, z > 0 ? 4.25 : -6.25, { w: 2.4, d: 1, light: false, color: alarm ? 0xff5040 : 0xd8e0ff }); }
  B.light(0, 3.5, 10, 0xffd0c0, 8, 8);
  grime(B, 24, [-7, -9, 7, 7], ['scorch', 'scuff', 'grime', 'oil', 'blast', 'bolt']);
  const bars = prop(K => { const g = K.group(); for (let i = 0; i < 9; i++) K.glow(0x30ff60, new THREE.CylinderGeometry(0.07, 0.07, 4.4, 10), -2.6 + i * 0.65, 2.2, 0, 3, { in: g }); return (dt, p) => { const k = 1 - (p.st.open ?? 1); g.visible = k > 0.02; g.scale.y = Math.max(0.01, k); g.position.y = 4.4 * (1 - k); }; });
  const button = prop(K => { const b = K.glow(0xff2010, new THREE.SphereGeometry(0.15, 20, 12), 0, 0.1, 0.4, 2); b.scale.z = 0.6; return (dt, p, V) => { b.position.z = p.st.on ? 0.34 : 0.4; b.material.color.setRGB(p.st.on ? 3 + Math.sin(V.time * 10) * 2 : 2, 0.1, 0.05); }; });
  const locker = async () => { const root = new THREE.Group(), m = instance(await model('maid/locker')); root.add(m); return { root, update: (dt, p) => { m.scale.z = p.st.dent ? 0.6 : 1; m.rotation.z = p.st.dent ? 0.05 : 0; } }; };
  return { props: { door: door(1.3, 3.4), bars, button, locker } };
}

async function podbay(B) {
  B.room(24, 5.2, 12, { z: 1, floor: 'deckplate', wall: 'panel', ceil: 'hull', wt: 0x8a8484, ct: 0x504c4c, ft: 0x6a6666, mirror: { k: 0.5, blur: 1.5 } });
  const props = {};
  for (let i = 0; i < 4; i++) {
    const x = -7.5 + i * 5;
    B.model('maid/podframe', x, 0, 4.1, { yaw: PI, s: [1, 1.15, 1] });
    B.box('rivet', x, 0, 5.6, 3.2, 5.2, 0.2, 0x50545a); B.cyl('light', x, 2, 5.48, 0.6, 0.05, [0.2, 0.4, 1.2], { rx: PI / 2, mid: true }); B.torus('gunmetal', x, 2, 5.46, 0.62, 0.07, undefined, { upright: true });
    B.stencil(`POD ${i + 1}`, x + 2.5, 3, 3.98, PI, 1.3, { style: 'lit', tint: 0xffd040 });
    B.box('panel', x + 2.5, 0, 4.2, 1.9, 5.2, 0.4, 0x7a8088, { shell: true });
    B.wallDecal('rescue', x + 2.5, 2.2, 3.99, PI, 0.8); B.box('console', x + 2.5, 1, 3.97, 0.8, 0.5, 0.06); B.fixture('beacon', x + 2.5, 4, 4, { yaw: PI, light: false });
    B.card('wash', x, 2, 3.9, PI, 5, 5, 0xff3020, 0.12, { flicker: 'pulse' });
    B.light(x, 4, 1, i % 2 ? 0xff6040 : 0xffc0a0, 12, 10, i % 2 === 1);
    B.hazard([x - 1.3, 0, 3.2], [x + 1.3, 0, 3.2], 0.4); B.decal('arrow', x, 1.8, 1, { yaw: 0, a: 0.6 });
    props['hatch' + (i + 1)] = async () => { const root = new THREE.Group(), m = instance(await model('maid/poddoor')); m.scale.y = 1.15; root.add(m); return { root, update: (dt, p) => { m.position.y = (p.st.open || 0) * 3.6; } }; };
  }
  B.box('panel', -11, 0, 4.2, 2.4, 5.2, 0.4, 0x7a8088, { shell: true }); B.box('panel', 0, 4.6, 4.2, 24, 0.6, 0.4, 0x7a8088, { shell: true }); B.box('panel', 11.5, 0, 4.2, 1.2, 5.2, 0.4, 0x7a8088, { shell: true });
  B.sign('AREA 6 · EVACUATION', 0, 3.2, -4.75, 3.5, 0.7, { bg: '#601010', fg: '#fff', font: 'tech' });
  for (let x = -10; x <= 10; x += 4) { glow(B, x + 2, 4.55, -5, 0, 1.2, 0.3, [1.4, 0.15, 0.08], 0xff3020); B.box('gunmetal', x, 0, -4.9, 0.4, 5.2, 0.2); if (x < 10) B.greebles(x + 2, 1.4, -5, 0, 3, 1.8, { depth: 0.12 }); }
  B.pipes([[-11.9, 4.9, 3.6], [11.9, 4.9, 3.6]], 2, { step: [0, 0, -0.3], r: 0.1, every: 4 });
  B.lightStrip([-11.5, 0.2, -4.98], [11.5, 0.2, -4.98], { n: [0, 0, 1], color: 0xff3020, w: 0.08, wash: 0.4 });
  for (const s of [-1, 1]) { B.vent(s * 12, 2, -0.5, -s * PI / 2, 3, 1.6, { glow: [1, 0.2, 0.1] }); B.stencil(s > 0 ? 'THIS WAY OUT' : 'NO RE-ENTRY', s * 11.98, 3.6, -0.5, -s * PI / 2, 3, { style: 'lit', tint: 0x60ff90 }); }
  grime(B, 14, [-11, -4.5, 11, 3]);
  return { props };
}

async function diner(B) {
  B.room(18, 4.2, 14, { z: -1, floor: 'checker', wall: 'subway', ceil: 'ceiling', wt: 0xd8c8b0, ct: 0xb0a898, open: ['s'], mirror: { k: 0.35, blur: 1.6 } });
  B.lighting({ box: [-9, 0, -8, 9, 4.2, 6] });
  // a wall of real windows onto the stars
  B.box('subway', 0, 0, -8.15, 18.6, 1.4, 0.3, 0xd8c8b0, { shell: true }); B.box('subway', 0, 3, -8.15, 18.6, 1.2, 0.3, 0xd8c8b0, { shell: true });
  for (let i = -3; i <= 4; i++) B.box('enamel', i * 2.5 - 1.25, 1.4, -8.1, 0.4, 1.6, 0.3, 0x8a2020, { shell: true });
  for (const s of [-1, 1]) B.box('subway', s * 9.05, 1.4, -8.15, 0.6, 1.6, 0.3, 0xd8c8b0, { shell: true });
  B.moulding('chrome', 18, 14, 1.1, { z: -1, profile: 'round', h: 0.08, depth: 0.08 });
  B.moulding('chrome', 18, 14, 0, { z: -1, h: 0.12, depth: 0.08 });
  for (const [x, z, w, d] of [[0, 5.97, 18, 0.05], [0, -7.97, 18, 0.05], [-8.97, -1, 0.05, 14], [8.97, -1, 0.05, 14]]) { B.box('enamel', x, 0, z, w * 1.001 + 0.02, 1.1, d + 0.02, 0x8a2020); }
  for (const [a, b, n] of [[[-9, 3.64, 5.97], [9, 3.64, 5.97], [0, 0, -1]], [[-9, 3.64, -7.97], [9, 3.64, -7.97], [0, 0, 1]], [[-8.97, 3.64, -8], [-8.97, 3.64, 6], [1, 0, 0]], [[8.97, 3.64, -8], [8.97, 3.64, 6], [-1, 0, 0]]]) B.lightStrip(a, b, { n, color: 0xff2010, m: 'neon', w: 0.07, wash: 0.5 });
  B.model('maid/counter', 0, 0, 2, { yaw: PI });
  STOOLS.forEach((x, i) => { B.model('maid/stool', x, 0, 1.05); B.model('maid/setting', x, 0.85, 1.8, { yaw: PI }); if (i % 2) B.model('maid/caddy', x - 0.6, 0.85, 2.3, { yaw: PI }); });
  for (const x of [-6, -2, 2, 6]) B.model('maid/kitchen', x, 0, 5.5, { yaw: PI });
  B.sign(['SPACE SOUP ........ 3', 'SPACE SPECIAL ..... 5', 'MOONFISH .......... 6'], 0, 2.9, 5.95, 5, 1.1, { yaw: PI, bg: '#181818', fg: '#ffe8b0', border: '#c02020', font: 'retro' });
  B.stencil(['NO CREDIT', 'IN ANY GALAXY'], -5.5, 2.9, 5.99, PI, 1.6, { style: 'label' }); B.stencil(['TRY OUR', 'COMET PIE'], 5.5, 2.9, 5.99, PI, 1.4, { style: 'danger', font: 'retro' });
  for (const [x, z] of TABLES) {
    B.model('maid/table', x, 0, z); B.blob(x, z, 1.2);
    for (const a of [1.2, -1.1, 2.8]) B.model('maid/chair', x - Math.sin(a) * 1.05, 0, z - Math.cos(a) * 1.05, { yaw: a });
    B.model('maid/pendant', x, 2.9, z); B.light(x, 2.6, z, 0xffd0a0, 8, 8); B.pool(x, z, 2.6, 0xffc890, 0.18);
  }
  for (const x of [-5, -0.6, 4.8]) { B.model('maid/pendant', x, 2.9, 2); B.light(x, 2.6, 1.6, 0xffe0c0, 10, 9); B.pool(x, 1, 3, 0xffd0a0, 0.15); }
  for (let i = -3; i <= 3; i++) { B.border('chrome', i * 2.5, 2.2, -8.05, 0, 2.15, 1.65, 0.07, 0.12); B.box('chrome', i * 2.5, 1.38, -7.95, 2.2, 0.05, 0.25); }
  B.model('maid/jukebox', 8.6, 0, -1, { yaw: -PI / 2 }); B.light(8, 1.5, -1, 0xff8040, 4, 5); B.pool(7.8, -1, 1.8, 0xff8040, 0.25);
  B.box('enamel', -8.93, 0, -1.5, 0.12, 2.4, 1.4, 0x8a2020); B.border('chrome', -9, 1.22, -1.5, PI / 2, 1.55, 2.48, 0.08, 0.16); B.stencil('EXIT', -8.98, 2.8, -1.5, PI / 2, 0.8, { style: 'lit', tint: 0xff3020 }); B.box('glass', -8.86, 1.2, -1.5, 0.02, 0.9, 0.9, 0x8090a0);
  B.sign('EAT', 8.95, 2.6, 2, 2, 0.9, { yaw: -PI / 2, bg: null, fg: '#40c0ff', glow: 2, style: 'neon' });
  B.sign('OPEN 24 PARSECS', -8.95, 3, 2, 3, 0.6, { yaw: PI / 2, bg: null, fg: '#ff60a0', glow: 2, style: 'neon' });
  B.model('maid/flapbox', -7.6, 0.85, 2, { yaw: PI / 2 }); B.box('enamel', -7.9, 0, 2, 0.8, 0.85, 1, 0xd8ccb0);
  B.grime([-8, -7, 8, 0], 8, { kinds: ['stain', 'scuff', 'coffee'], min: 0.6, max: 1.2, a: 0.3 });
  return { props: { flap: slider('maid/flap', 0.3, 0.68, 0.3, 0.68) } };
}

async function beach(B, def) {
  const R = B.rand;
  B.terrain({ a: 'beachsand', b: 'beachsand', rock: 'cliff', size: 2400, inner: 220, cz: 40, tintA: [1.5, 1.4, 1.25], tintB: [1.1, 1.05, 1], mask: x => Math.max(0, Math.min(1, (-x - 18) / 8)) });
  B.water({ y: 0, color: 0x0c3448, shallow: 0x2a7a88, wave: 0.35 });
  for (let i = 0; i < 40; i++) { const x = R.range(40, 75), z = R.range(-200, 300); B.model('maid/boulder', x, def.terrain(x, z) - 1, z, { s: R.range(1, 4), yaw: R() * 6, many: true }); }
  for (let i = 0; i < 10; i++) { const x = R.range(-45, -32), z = R.range(-150, 250); B.model('maid/boulder', x, -1.5, z, { s: R.range(1, 2.5), yaw: R() * 6, many: true }); }
  B.scatter(16, [-10, -100, 40, 150], (x, y, z) => { if (Math.abs(x - 14) < 6) return false; B.model('maid/driftwood', x, y, z, { yaw: R() * 6, s: R.range(0.6, 1.4) }); });
  B.scatter(30, [-15, -80, 40, 100], (x, y, z) => B.decal(R.pick(['prints', 'chips', 'leaves']), x, z, R.range(1, 3), { a: 0.5 }));
  B.rocks(70, [-20, -120, 50, 180], { min: 0.15, max: 1.2, avoid: x => Math.abs(x - 14) < 7 });
  B.scrub(120, [28, -120, 55, 180], { kinds: ['dry', 'tuft', 'tuft'], min: 0.6, max: 1.5 });
}

const farewell = prop(K => {
  const s = K.canvas(120, 40, (c, w, h) => { c.shadowColor = '#ffb020'; c.shadowBlur = 20; text(c, ['MAY THE SCHWARTZ', 'BE WITH YOU'], w / 2, h / 2, w * 0.92, h * 0.3, '#ffd060'); }, 0, 0, 0, { px: 1024, alpha: true, glow: 2 });
  return (dt, p) => { s.material.opacity = p.st.k || 0; };
});

export const sets = { valley, canal, corridor, vault, podbay, diner, beach };
export const models = { truckstop: baked('maid/truckstop'), farewell };
export const screens = {};
export const plays = {};
