// Views for act maid: set builders, model factories, screens and activity dressing.
import { PEAK, STOOLS, TABLES } from './sets.js';
import { model, instance } from '../../gfx/kit.js';
import { THREE, baked, slider, lifter, text, prop } from '../../app/kit.js';
import { rng } from '../../core/util.js';
const PI = Math.PI;
const door = (w = 1, h = 2.8) => slider('maid/sdoor', w, h, 1, 2.8);
const grime = (B, n, area, kinds = ['scuff', 'grime', 'stain', 'oil']) => B.scatter(n, area, (x, y, z) => B.decal(B.rand.pick(kinds), x, z, B.rand.range(0.8, 2.2), { a: 0.6 }));

async function valley(B) {
  const R = rng(11);
  B.terrain({ a: 'grass', b: 'dirt', rock: 'cliff', size: 2400, inner: 200, cz: 200, tintA: [0.3, 0.75, 0.45], snow: 260, mask: (x, z) => (z > 300 ? 0.6 : 0.1) });
  for (let i = 0; i < 160; i++) { const x = R.range(-400, 400), z = R.range(120, 420); if (Math.abs(x) < 70 && z < 160) continue; B.model('maid/pine', x, B.def.terrain(x, z) - 0.5, z, { s: R.range(1.2, 2.2), yaw: R() * 6, many: true, shadow: false }); }
  for (let i = 0; i < 12; i++) { const x = R.range(-80, 80), z = R.range(10, 140); B.model('maid/boulder', x, B.def.terrain(x, z) - 1, z, { s: R.range(0.5, 1.5), yaw: R() * 6 }); }
  B.grass({ cx: 0, cz: 40, span: 160, density: 0.5 });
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
  B.cyl('metal', 0, 4, 20, 9.2, 200, [1.3, 1.3, 1.4], { rx: PI / 2, mid: true, open: true, inside: true, n: 40, shell: true });
  B.box('floor', 0, -0.4, 20, 17, 0.4, 200, 0x707070, { shell: true });
  for (let z = -70; z < 120; z += 6) if (Math.abs(z - 14) > 2) B.model('maid/ring', 0, 0, z, { many: true, shadow: false });
  for (const s of [-1, 1]) { B.box('steel', s * 6.8, 0, 20, 0.3, 0.2, 200, 0x505860); B.cyl('steel', s * 8, 6.5, 20, 0.3, 200, 0x606870, { rx: PI / 2, mid: true }); }
  B.box('gloss', 7.4, 0, 14, 2.2, 4.2, 5, 0x70767e); B.model('maid/frame', 6.3, 0, 14, { yaw: -PI / 2 });
  B.sign(['EMERGENCY EXIT', 'ALARM WILL SOUND'], 6.25, 3.9, 11, 1.6, 0.6, { yaw: -PI / 2, bg: '#eee', fg: '#b01010' });
  B.ball('glow', 6.3, 3.9, 14, 0.15, [0.8, 0.05, 0.05]);
  for (let z = -20; z <= 30; z += 10) B.light(0, 9, z, alarm ? 0xff5040 : 0xc0d0ff, 30, 22);
  B.light(4, 3, 14, 0xffd0a0, 8, 10);
  grime(B, 20, [-6, -20, 6, 24]);
  return { props: { door: door(1.1, 3.4) } };
}

async function corridor(B) {
  B.room(6, 4.2, 32, { z: -2, floor: 'floor', wall: 'metal', ceil: 'metal', wt: [1.4, 1.4, 1.5] });
  for (let z = -16; z < 14; z += 4) {
    B.model('maid/frame', 0, 0, z, { s: [2.4, 1.05, 1] });
    for (const s of [-1, 1]) B.box('glow', s * 2.97, 2.4, z + 2, 0.04, 0.5, 1.4, [0.4, 0.45, 0.55], { shadow: false });
    if (z % 8 === 0) B.light(0, 3.6, z + 2, 0xd0dcf0, 10, 12);
  }
  B.model('maid/crate', -2.4, 0, -8); B.model('maid/crate', 2.4, 0, 0, { yaw: 0.2 });
  B.model('maid/frame', 0.6, 0, 13.9, { yaw: PI });
  B.sign(['SELF DESTRUCT', 'AUTHORIZED HANDS ONLY'], 0.6, 3.85, 13.95, 2.6, 0.5, { yaw: PI, fg: '#ff5040' });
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
  const W = [1.5, 1.5, 1.6];
  B.room(16, 6.2, 22, { z: 1, floor: 'floor', wall: 'metal', ceil: 'metal', wt: W, ft: 0x909090 });
  for (const s of [-1, 1]) {
    B.box('gloss', s * 5.5, 0, 10, 5, 6.2, 4, 0x6c727a, { shell: true });
    for (let z = -8; z <= 6; z += 3.5) { B.box('gloss', s * 7.9, 0, z, 0.3, 6.2, 0.5, 0x5a6068); for (const y of [0.6, 4.2]) B.box('glow', s * 7.97, y, z + 1.75, 0.04, 0.35, 2.2, [0.4, 0.45, 0.55], { shadow: false }); }
    for (let i = 0; i < 4; i++) B.cyl('glow', s * (3.8 + i * 1.1), 3.6, 7.98, 0.3, 0.05, [0.45, 0.5, 0.6], { rx: PI / 2, mid: true, shadow: false });
    B.box('gloss', s * 5.5, 0.5, 7.95, 4, 2.2, 0.1, 0x80868e);
  }
  B.model('maid/frame', 0, 0, 8.1, { s: [2.7, 1.3, 1.2], yaw: PI });
  B.model('maid/buttonwall', 0, 0, 11.75, { yaw: PI });
  B.sign(['DO NOT PRESS UNLESS', 'ABSOLUTELY, POSITIVELY', 'SERIOUS'], 0, 1.15, 11.56, 1.1, 0.4, { yaw: PI, bg: '#c01810', fg: '#fff', glow: 1.2 });
  B.box('gloss', 3.6, 1.1, 7.9, 0.4, 0.5, 0.1, 0x30343a); B.box('glow', 3.6, 1.4, 7.84, 0.2, 0.08, 0.02, [0.1, 0.8, 0.2]);
  B.model('maid/bench', -7.5, 0, -2, { yaw: PI / 2 });
  B.box('steel', 7.75, 1.35, -5, 0.5, 0.05, 1.4, 0x808890);
  B.model('maid/grate', 3, 0, 1);
  B.box('steel', -7.3, 3.3, 4, 1.4, 0.2, 4, 0x505860); B.box('steel', -6.65, 4.4, 4, 0.05, 0.05, 4, 0xc0a040);
  for (let z = 2; z <= 6; z += 1) B.box('steel', -6.65, 3.5, z, 0.05, 0.9, 0.05, 0xc0a040);
  B.model('maid/frame', 0, 0, -9.9, { s: [1.2, 1, 1] });
  for (let z = -8; z <= 6; z += 3.5) B.box('steel', 0, 5.8, z, 16, 0.4, 0.5, 0x404448);
  for (const [x, z] of [[-4, -5], [4, -5], [-4, 4], [4, 4]]) B.light(x, 5, z, 0xd8e0ff, 16, 14);
  B.light(0, 3.5, 10, 0xffd0c0, 8, 8);
  grime(B, 24, [-7, -9, 7, 7], ['scorch', 'scuff', 'grime', 'oil']);
  const bars = prop(K => { const g = K.group(); for (let i = 0; i < 9; i++) K.glow(0x30ff60, new THREE.CylinderGeometry(0.07, 0.07, 4.4, 10), -2.6 + i * 0.65, 2.2, 0, 3, { in: g }); return (dt, p) => { const k = 1 - (p.st.open ?? 1); g.visible = k > 0.02; g.scale.y = Math.max(0.01, k); g.position.y = 4.4 * (1 - k); }; });
  const button = prop(K => { const b = K.glow(0xff2010, new THREE.SphereGeometry(0.15, 20, 12), 0, 0.1, 0.4, 2); b.scale.z = 0.6; return (dt, p, V) => { b.position.z = p.st.on ? 0.34 : 0.4; b.material.color.setRGB(p.st.on ? 3 + Math.sin(V.time * 10) * 2 : 2, 0.1, 0.05); }; });
  const locker = async () => { const root = new THREE.Group(), m = instance(await model('maid/locker')); root.add(m); return { root, update: (dt, p) => { m.scale.z = p.st.dent ? 0.6 : 1; m.rotation.z = p.st.dent ? 0.05 : 0; } }; };
  return { props: { door: door(1.3, 3.4), bars, button, locker } };
}

async function podbay(B) {
  B.room(24, 5.2, 12, { z: 1, floor: 'floor', wall: 'metal', ceil: 'metal', wt: [1.4, 1.3, 1.3] });
  const props = {};
  for (let i = 0; i < 4; i++) {
    const x = -7.5 + i * 5;
    B.model('maid/podframe', x, 0, 4.1, { yaw: PI, s: [1, 1.15, 1] });
    B.box('gloss', x, 0, 5.6, 3, 4, 0.2, 0x404448); B.cyl('glow', x, 2, 5.48, 0.6, 0.05, [0.1, 0.2, 0.6], { rx: PI / 2, mid: true });
    B.sign(`POD ${i + 1}`, x + 2.5, 3, 3.98, 1.2, 0.4, { yaw: PI, fg: '#ffd040' });
    B.box('gloss', x + 2.5, 0, 4.2, 1.9, 5.2, 0.4, 0x6c727a, { shell: true });
    B.light(x, 4, 1, i % 2 ? 0xff6040 : 0xffc0a0, 12, 10, i % 2 === 1);
    B.decal('hazard', x, 3.2, 2.4, { h: 0.4, yaw: 0 });
    props['hatch' + (i + 1)] = async () => { const root = new THREE.Group(), m = instance(await model('maid/poddoor')); m.scale.y = 1.15; root.add(m); return { root, update: (dt, p) => { m.position.y = (p.st.open || 0) * 3.6; } }; };
  }
  B.box('gloss', -11, 0, 4.2, 2.4, 5.2, 0.4, 0x6c727a, { shell: true }); B.box('gloss', 0, 4.6, 4.2, 24, 0.6, 0.4, 0x6c727a, { shell: true });
  B.sign('AREA 6 · EVACUATION', 0, 3.2, -4.95, 6, 0.9, { bg: '#601010', fg: '#fff' });
  for (let x = -10; x <= 10; x += 4) { B.box('glow', x, 4.4, -4.95, 1, 0.3, 0.05, [0.9, 0.1, 0.05]); B.box('steel', x, 0, -4.9, 0.4, 5.2, 0.2, 0x404448); }
  grime(B, 14, [-11, -4.5, 11, 3]);
  return { props };
}

async function diner(B) {
  B.room(18, 4.2, 14, { z: -1, floor: 'tiles', wall: 'plaster', ceil: 'plaster', wt: [1.6, 1.4, 1.2], ft: [1.5, 1.5, 1.5] });
  // checker floor
  const chk = B.canvas(18, 14, (c, w, h) => { const n = 36, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 28; j++) { c.fillStyle = (i + j) % 2 ? '#1c1c1e' : '#d8d4c8'; c.fillRect(i * s, j * s, s + 1, s + 1); } }, { px: 1024, lit: true });
  chk.rotation.x = -PI / 2; chk.position.set(0, 0.005, -1); chk.receiveShadow = true;
  for (const [x, z, w, d] of [[0, 5.97, 18, 0.05], [0, -7.97, 18, 0.05], [-8.97, -1, 0.05, 14], [8.97, -1, 0.05, 14]]) { B.box('glow', x, 3.6, z, w, 0.08, d, [0.9, 0.08, 0.06], { shadow: false }); B.box('gloss', x, 0, z, w * 1.001 + 0.02, 1.1, d + 0.02, 0x8a2020); }
  B.model('maid/counter', 0, 0, 2, { yaw: PI });
  STOOLS.forEach((x, i) => { B.model('maid/stool', x, 0, 1.05); B.model('maid/setting', x, 0.85, 1.8, { yaw: PI }); if (i % 2) B.model('maid/caddy', x - 0.6, 0.85, 2.3, { yaw: PI }); });
  for (const x of [-6, -2, 2, 6]) B.model('maid/kitchen', x, 0, 5.5, { yaw: PI });
  B.sign(['SPACE SOUP ........ 3', 'SPACE SPECIAL ..... 5', 'MOONFISH .......... 6'], 0, 2.9, 5.95, 5, 1.1, { yaw: PI, bg: '#181818', fg: '#ffe8b0', border: '#c02020' });
  for (const [x, z] of TABLES) {
    B.model('maid/table', x, 0, z); B.blob(x, z, 1.2);
    for (const a of [1.2, -1.1, 2.8]) B.model('maid/chair', x - Math.sin(a) * 1.05, 0, z - Math.cos(a) * 1.05, { yaw: a });
    B.model('maid/pendant', x, 2.9, z); B.light(x, 2.6, z, 0xffd0a0, 8, 8);
  }
  for (const x of [-5, -0.6, 4.8]) { B.model('maid/pendant', x, 2.9, 2); B.light(x, 2.6, 1.6, 0xffe0c0, 10, 9); }
  // windows onto the stars
  for (let i = -3; i <= 3; i++) {
    const w = B.canvas(2, 1.5, (c, W, H) => { c.fillStyle = '#04060e'; c.fillRect(0, 0, W, H); const r = rng(i + 20); for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(255,255,255,${r()})`; c.fillRect(r() * W, r() * H, 1.5, 1.5); } if (i === 1) { c.fillStyle = '#c08050'; c.beginPath(); c.arc(W * 0.6, H * 0.5, H * 0.25, 0, 7); c.fill(); } }, { px: 128 });
    w.position.set(i * 2.5, 2.2, -7.95); B.box('steel', i * 2.5, 1.4, -7.93, 2.1, 0.06, 0.06, 0xc0c0c0); B.box('steel', i * 2.5, 2.95, -7.93, 2.1, 0.06, 0.06, 0xc0c0c0);
  }
  B.model('maid/jukebox', 8.6, 0, -1, { yaw: -PI / 2 }); B.light(8, 1.5, -1, 0xff8040, 4, 5);
  B.box('gloss', -8.95, 0, -1.5, 0.1, 2.4, 1.4, 0x8a2020); B.box('glass', -8.89, 1.2, -1.5, 0.02, 0.9, 0.9, 0x8090a0);
  B.sign('EAT', 8.95, 2.6, 2, 2, 0.9, { yaw: -PI / 2, bg: null, fg: '#40c0ff', glow: 2 });
  B.sign('OPEN 24 PARSECS', -8.95, 3, 2, 3, 0.6, { yaw: PI / 2, bg: null, fg: '#ff60a0', glow: 2 });
  B.model('maid/flapbox', -7.6, 0.85, 2, { yaw: PI / 2 }); B.box('gloss', -7.9, 0, 2, 0.8, 0.85, 1, 0xe8dcc0);
  B.scatter(8, [-8, -7, 8, 0], (x, y, z) => B.decal(B.rand.pick(['stain', 'scuff']), x, z, 1, { a: 0.3, y: 0.008 }));
  return { props: { flap: slider('maid/flap', 0.3, 0.68, 0.3, 0.68) } };
}

async function beach(B, def) {
  const R = B.rand;
  B.terrain({ a: 'sand', b: 'sand', rock: 'cliff', size: 2400, inner: 220, cz: 40, tintA: [1.5, 1.4, 1.25], tintB: [1.1, 1.05, 1], mask: x => Math.max(0, Math.min(1, (-x - 18) / 8)) });
  B.water({ y: 0, color: 0x0c3448, shallow: 0x2a7a88, wave: 0.35 });
  for (let i = 0; i < 40; i++) { const x = R.range(40, 75), z = R.range(-200, 300); B.model('maid/boulder', x, def.terrain(x, z) - 1, z, { s: R.range(1, 4), yaw: R() * 6, many: true }); }
  for (let i = 0; i < 10; i++) { const x = R.range(-45, -32), z = R.range(-150, 250); B.model('maid/boulder', x, -1.5, z, { s: R.range(1, 2.5), yaw: R() * 6, many: true }); }
  B.scatter(16, [-10, -100, 40, 150], (x, y, z) => { if (Math.abs(x - 14) < 6) return false; B.model('maid/driftwood', x, y, z, { yaw: R() * 6, s: R.range(0.6, 1.4) }); });
  B.scatter(30, [-15, -80, 40, 100], (x, y, z) => B.decal(R.pick(['prints', 'chips', 'leaves']), x, z, R.range(1, 3), { a: 0.5 }));
}

const bigswitch = async () => {
  const [a, b] = await Promise.all([model('maid/switchplate'), model('maid/knob')]);
  const root = new THREE.Group(), k = instance(b); root.add(instance(a), k);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); k.add(halo);
  const label = (t, y) => { const c = document.createElement('canvas'); c.width = 256; c.height = 70; const x = c.getContext('2d'); text(x, t, 128, 37, 230, 54, '#fff'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.1), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); m.position.set(0, y, 0.9); root.add(m); return m; };
  const L = [label('SUCK', 8.6), label('BLOW', -8.6)];
  return { root, update: (dt, p) => { k.position.y = 4 - (p.st.sw || 0) * 8; halo.material.opacity = (p.st.glow || 0) * 0.12; }, dispose: () => { for (const m of [halo, ...L]) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } } };
};

const farewell = prop(K => {
  const s = K.canvas(120, 40, (c, w, h) => { c.shadowColor = '#ffb020'; c.shadowBlur = 20; text(c, ['MAY THE SCHWARTZ', 'BE WITH YOU'], w / 2, h / 2, w * 0.92, h * 0.3, '#ffd060'); }, 0, 0, 0, { px: 1024, alpha: true, glow: 2 });
  return (dt, p) => { s.material.opacity = p.st.k || 0; };
});

export const sets = { valley, canal, corridor, vault, podbay, diner, beach };
export const models = { bigswitch, truckstop: baked('maid/truckstop'), farewell };
export const screens = {};
export const plays = {};
