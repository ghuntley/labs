// Views for act city: set builders, model factories, screens and activity dressing.
import { ALCOVES, CELLS, COVER } from './sets.js';
import { model, instance } from '../../gfx/kit.js';
import { THREE, baked, slider, lifter, text } from '../../app/kit.js';
const PI = Math.PI;
const door = (w = 0.8, h = 2.6) => slider('city/sdoor', w, h);
const grime = (B, n, area, kinds = ['scuff', 'grime', 'stain', 'oil']) => B.scatter(n, area, (x, y, z) => B.decal(B.rand.pick(kinds), x, z, B.rand.range(0.8, 2.2), { a: 0.6 }));
const lamp = (B, x, y, z, i = 10, c = 0xd0e0ff, r = 12) => { B.model('city/lamp', x, y - 0.12, z, { shadow: false }); B.light(x, y - 0.6, z, c, i, r); };

async function quarters(B) {
  B.room(8, 3.6, 8, { floor: 'floor', wall: 'metal', ceil: 'metal', wt: 0x8a8c80, ct: 0x404040, ft: 0x808080 });
  B.model('city/desk', 0, 0, 0, { yaw: PI }); B.blob(0, 0, 1.6, 1);
  B.model('city/chair', 0, 0, 1.15, { yaw: PI });
  B.model('city/bunk', -3.3, 0, 1.5);
  for (let i = 0; i < 3; i++) B.model('city/rack', 3.6, 0, -2 + i, { yaw: -PI / 2 });
  B.model('city/rack', -1.5, 0, 3.6, { yaw: PI }); B.model('city/rack', -0.4, 0, 3.6, { yaw: PI });
  B.model('city/porthole', -3.95, 2, 1.5, { yaw: PI / 2 }); B.model('city/porthole', 0, 2, -3.95);
  B.sign(['EMPLOYEE OF THE MONTH', 'D. HELMET (AGAIN)'], 2.2, 1.9, -3.97, 1.6, 0.9, { bg: '#1a1a1a', fg: '#d0b060', border: '#d0b060', lit: true });
  B.sign(['PRIVATE', 'KNOCK FIRST'], 2, 2.95, 3.97, 1.4, 0.5, { yaw: PI, fg: '#ff6040' });
  for (const x of [-3.9, 3.9]) B.cyl('steel', x, 3.2, 0, 0.08, 8, 0x707070, { rx: PI / 2, mid: true });
  B.cyl('cloth', 0, 0, -1.8, 1.3, 0.02, 0x502020, { shadow: false });
  B.light(-0.9, 2.2, -0.8, 0xffd8a8, 4, 6); B.light(0, 3, -2, 0xc0c8e0, 6, 9); B.light(2, 3, 3, 0xffe0c0, 5, 6); B.light(3, 1.5, -1, 0x60ff90, 2, 4);
  grime(B, 6, [-3.5, -3.5, 3.5, 3.5], ['scuff', 'papers', 'stain']);
  return { props: { door: door() } };
}

async function washroom(B) {
  B.room(6, 3.4, 6, { floor: 'tiles', wall: 'tiles', ceil: 'plaster', wt: [2.2, 2.3, 2.4], ft: [1.4, 1.45, 1.5] });
  for (let i = -2; i <= 2; i++) B.box('glow', i * 1.2, 2.75, 2.97, 1.1, 0.55, 0.04, [0.3, 0.34, 0.4], { shadow: false });
  B.box('glow', 2.97, 2.75, 0, 0.04, 0.55, 5.6, [0.3, 0.34, 0.4], { shadow: false });
  B.monitor('main', 0.3, 1.8, 2.96, 1.5, 1.5, { yaw: PI, idle: (c, w, h) => { c.fillStyle = '#8a9098'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6a7078'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); c.stroke(); } } });
  B.model('city/sink', -2.6, 0, 0, { yaw: PI / 2 });
  B.model('city/toilet', 0.2, 0, 2.5, { yaw: PI });
  B.box('gloss', 1.6, 0.15, 1.6, 0.08, 2.1, 2.8, 0x70767e); B.box('steel', 1.6, 2.25, 1.6, 0.1, 0.05, 2.8, 0xc0c0c0);
  B.model('city/roll', 1.5, 0.95, 1.2, { yaw: -PI / 2 });
  const lab = B.canvas(0.17, 0.36, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) { const y = h * (0.25 + i * 0.5); c.fillStyle = '#111'; c.beginPath(); c.arc(w / 2, y, w * 0.25, PI, 0); c.fill(); c.fillRect(w * 0.22, y, w * 0.56, w * 0.12); text(c, 'SPACEBALLS', w / 2, y + w * 0.3, w * 0.9, w * 0.16, '#111'); } }, { px: 256, lit: true });
  lab.position.set(1.345, 0.8, 1.2); lab.rotation.y = -PI / 2;
  B.box('gloss', 0.5, 0, -2.96, 1.4, 2.5, 0.08, 0x70767e);
  B.sign('EXECUTIVE WASHROOM', -1.6, 2.2, -2.97, 1.8, 0.4, { lit: true });
  B.light(0, 2.8, 0, 0xe8f0ff, 14, 9); B.light(0.5, 2.5, 2, 0xe8f0ff, 6, 6); B.light(-1.5, 2, 0, 0xc0d0ff, 4, 5);
  B.decal('puddle', -1.6, 0.5, 0.8, { a: 0.5 }); B.decal('papers', 1, 1, 0.5, { a: 0.5 });
}

async function yard(B) {
  const R = B.rand;
  B.box('concrete', 0, -0.5, 0, 900, 0.5, 900, 0x70747c, { tile: 12 });
  B.box('floor', 0, 0, -8, 60, 0.01, 60, 0x9098a0, { shadow: false });
  B.model('city/prisonball', 0, 0, 48);
  B.model('city/portal', 0, 0, 16);
  for (const s of [-1, 1]) {
    B.box('concrete', s * 17, 0, 16.5, 23, 5, 6, 0xa0a4ac);
    for (let i = 0; i < 5; i++) { B.box('glow', s * (8 + i * 4.4), 2.4, 13.48, 3.4, 1, 0.05, [0.5, 0.42, 0.3], { shadow: false }); B.box('steel', s * (8 + i * 4.4), 2.4, 13.45, 0.1, 1, 0.08, 0x303030); }
    for (let i = 0; i < 3; i++) B.model('city/curb', s * 9, 0, 2 + i * 4);
    B.light(s * 6, 5, 10, 0xffd8a0, 30, 22);
  }
  B.sign('PRISON BALL', 0, 13.5, 17.6, 16, 3, { yaw: PI, bg: null, fg: '#ffd890', glow: 1.4, px: 1024 });
  B.sign(['SPACEBALLS', 'PRISON COMPLEX'], -15, 4.2, 13.45, 8, 1.3, { yaw: PI, bg: '#30343a', fg: '#f0f0f0' });
  B.model('city/signpost', -4, 0, 11.5, { yaw: PI });
  const sg = B.canvas(1.1, 0.9, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c01818'; c.fillRect(0, 0, w, h * 0.4); text(c, 'NO PARKING', w / 2, h * 0.21, w * 0.9, h * 0.22, '#fff'); text(c, ['MIDNIGHT TO MIDNIGHT', 'MONDAY THRU SUNDAY', 'YES, EVEN YOU'], w / 2, h * 0.7, w * 0.9, h * 0.13, '#c01818'); }, { glow: 0.7 });
  sg.position.set(-4, 2.15, 11.42); sg.rotation.y = PI;
  for (let i = -3; i <= 3; i++) B.decal('hazard', i * 2, -2.5, 2, { h: 0.5, yaw: 0, y: 0.012 });
  // the rest of the city
  for (let i = 0; i < 70; i++) {
    const a = R() * PI * 2, d = R.range(90, 380), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.hypot(x, z - 48) < 50) continue;
    B.model('city/dome', x, 0, z, { s: R.range(1, 2.6), yaw: R() * 6, many: true, shadow: false });
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; B.box('glow', Math.sin(a) * 200, 0.02, Math.cos(a) * 200, 0.6, 0.05, 300, [0.5, 0.4, 0.25], { yaw: a, shadow: false }); }
  for (const [x, z] of [[-20, -20], [20, -20], [-20, 6], [20, 6]]) { B.cyl('steel', x, 0, z, 0.12, 7, 0x505860); B.box('glow', x, 7, z, 1.2, 0.2, 0.6, [0.8, 0.75, 0.6]); B.light(x, 6.5, z, 0xc8d8ff, 40, 30); }
  B.light(0, 4, 15, 0xffe0b0, 16, 12); B.light(0, 8, -4, 0xb0c0ff, 30, 26);
  for (const [x, z] of [[-22, 11], [-20.5, 11.5], [21, 11], [22, -10]]) B.model('city/barrier', x, 0, z, { yaw: R() * 3, s: 1.4 });
  B.scatter(30, [-22, -24, 22, 12], (x, y, z) => B.decal(R.pick(['oil', 'crack', 'stain', 'puddle', 'scorch']), x, z, R.range(1.5, 4), { y: 0.012 }));
  return { props: { door: slider('city/bigdoor', 2.6, 4.2, 2.6, 4.2) } };
}

async function fronthall(B) {
  const W = 0xb8bcc4;
  B.box('floor', 0, -0.3, 1, 10, 0.3, 56, 0x909090, { shell: true }); B.box('metal', 0, 3.7, 1, 10, 0.3, 56, 0x606060, { shell: true });
  for (const z of [-26.3, 28.3]) B.box('gloss', 0, 0, z, 10, 3.7, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('gloss', s * 4.5, 0, 1, 0.4, 3.7, 56, 0x80848c, { shell: true });
    let z = -26; const segs = [];
    for (const [side, a] of ALCOVES) if (side === s) { segs.push([z, a - 1.6]); z = a + 1.6; B.box('gloss', s * 3.4, 3.0, a, 1.8, 0.7, 3.2, W); B.model('city/locker', s * 4.25, 0, a, { yaw: -s * PI / 2, s: [1.2, 1, 0.3] }); B.light(s * 3.4, 2.8, a, 0x80a0ff, 3, 5); }
    segs.push([z, 28]);
    for (const [z0, z1] of segs) {
      B.box('gloss', s * 3.4, 0, (z0 + z1) / 2, 1.8, 3.7, z1 - z0, W, { shell: true });
      for (let q = z0 + 0.4; q < z1; q += 4) B.model('city/rib', s * 2.75, 0, q, { yaw: -s * PI / 2 });
      for (let q = z0 + 2.4; q < z1 - 1.5; q += 4) { B.model('city/wallpanel', s * 2.5, 0.1, q, { yaw: -s * PI / 2 }); B.box('glow', s * 2.48, 3.2, q, 0.04, 0.3, 2.4, [0.4, 0.45, 0.55], { shadow: false }); }
    }
  }
  [['A4', 1, -8], ['A5', -1, 0], ['A6', 1, 8], ['A7', -1, 16]].forEach(([t, s, z]) => B.sign(t, s * 2.36, 2.4, z, 1, 0.6, { yaw: -s * PI / 2, bg: null, fg: '#111', lit: true }));
  for (let z = -22; z < 28; z += 8) lamp(B, 0, 3.7, z, 9);
  B.sign('CELL BLOCKS', 0, 3.35, 28.05, 3, 0.5, { yaw: PI, fg: '#ffb040' });
  grime(B, 20, [-2.2, -25, 2.2, 27]);
  return { props: { door: door(1.5, 3) } };
}

async function cellblock(B) {
  const W = 0x8a8e96;
  B.box('floor', 0, -0.3, 2, 14, 0.3, 34, 0x808080, { shell: true }); B.box('metal', 0, 3.7, 2, 14, 0.3, 34, 0x505050, { shell: true });
  for (const z of [-14.3, 18.3]) B.box('metal', 0, 0, z, 14, 3.7, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('metal', s * 2.2, 0, -12, 0.4, 3.7, 4, W, { shell: true }); B.box('metal', s * 2.2, 0, 15, 0.4, 3.7, 6, W, { shell: true });
    for (const z of [-5, 1, 7]) B.box('metal', s * 2.2, 0, z, 0.4, 3.7, 2, W, { shell: true });
    for (const z of [-5, 1, 7, 13]) B.model('city/rib', s * 2.3, 0, z, { yaw: -s * PI / 2, s: 0.9 });
  }
  B.box('metal', 0, 2.8, -10.4, 4.2, 0.9, 0.4, W);
  B.sign(['ROYAL PRISONERS ONLY', 'MAXIMUM SECURITY'], 0, 3.22, -10.62, 3.4, 0.75, { yaw: PI, bg: '#101010', fg: '#ffb020', border: '#ffb020', glow: 1.3 });
  CELLS.forEach(([s, z], i) => {
    B.box('metal', s * 2.3, 0, z, 0.3, 3.7, 4, W, { shell: true });
    B.model('city/celldoor', s * 2.12, 0, z, { yaw: -s * PI / 2 });
    B.sign(`R-${i + 1}`, s * 2.1, 3.3, z, 0.8, 0.35, { yaw: -s * PI / 2, fg: '#ffd080' });
  });
  // the princess's cell
  for (const z of [8.5, 11.5]) B.box('metal', -2.1, 0, z, 0.3, 3.7, 1, W);
  B.box('metal', -2.1, 2.6, 10, 0.3, 1.1, 2, W);
  B.box('metal', -6.7, 0, 10, 0.3, 3.7, 4.4, 0xa0a0a0, { shell: true });
  for (const z of [7.9, 12.1]) B.box('metal', -4.4, 0, z, 4.6, 3.7, 0.2, 0xa0a0a0, { shell: true });
  for (let i = 0; i < 3; i++) { B.box('glow', -6.53, 0.8, 8.8 + i * 1.2, 0.04, 2.2, 0.7, [0.45, 0.5, 0.6], { shadow: false }); for (let k = 0; k < 11; k++) B.box('steel', -6.5, 0.9 + k * 0.2, 8.8 + i * 1.2, 0.03, 0.03, 0.7, 0x404040); }
  B.model('city/bench', -5.9, 0, 10, { yaw: PI / 2 });
  B.sign('R-8', -1.93, 3.1, 10, 0.8, 0.35, { yaw: PI / 2, fg: '#ffd080' });
  B.light(-4.5, 3, 10, 0xd8e4ff, 8, 7);
  for (let z = -11; z < 18; z += 6) lamp(B, 0, 3.7, z, 7, 0xffe0c0, 10);
  B.box('glow', 0, 1, 18.05, 3, 1.2, 0.05, [0.5, 0.5, 0.55], { shadow: false });
  grime(B, 14, [-1.8, -13, 1.8, 17]);
  return { props: { cell: lifter('city/cellleaf', 2, { side: true }) } };
}

async function innerhall(B, def) {
  const W = 0xa0a4ac, alarm = def.variant === 'alarm';
  B.box('floor', 0, -0.3, 37, 30, 0.3, 110, 0x808488, { shell: true }); B.box('metal', 0, 4.5, 37, 30, 0.3, 110, 0x505458, { shell: true });
  for (const w of def.walls) { const [x, z, a, d] = w.box; if (w.y1 > 2) B.box('gloss', x, 0, z, a, 4.5, d, W, { shell: true }); }
  for (const z of [-16.3, 90.3]) B.box('gloss', 0, 0, z, 8, 4.5, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('gloss', s * 14.3, 0, 0, 0.4, 4.5, 8, W, { shell: true });
    for (let x = 4.5; x < 10; x += 3) { B.model('city/wallpanel', s * x, 0.2, 11.95, { yaw: PI }); B.model('city/wallpanel', s * x, 0.2, -9.95); }
    for (const z of [-8, -4.5, 4.5, 8, 11]) B.model('city/rib', s * 10.2, 0, z, { yaw: -s * PI / 2, s: 1.2 });
    for (let x = 4.5; x < 10; x += 3) B.box('glow', s * x, 3.5, 11.97, 2.2, 0.6, 0.04, [0.35, 0.42, 0.55], { shadow: false });
    lamp(B, s * 12, 4.5, 0, 8);
  }
  for (const s of [-1, 1]) {
    for (const z of [-7, 7]) { B.box('gloss', s * 9.9, 0.2, z, 0.1, 3, 3, 0x80868e); B.model('city/locker', s * 9.8, 0, z + 0.2, { yaw: -s * PI / 2, s: [1, 1, 0.4] }); }
    for (const z of [-3.3, 3.3]) B.box('steel', s * 10, 0, z, 0.5, 4.5, 0.5, 0x505860);
    B.box('steel', s * 10, 3.6, 0, 0.5, 0.9, 7, 0x505860);
    for (let i = 0; i < 2; i++) B.cyl('steel', s * (3 + i * 0.4), 4.2, 1, 0.12, 22, 0x707880, { rx: PI / 2, mid: true });
    B.model('city/barrier', s * 9, 0, 11.3); B.model('city/barrier', s * 9, 0.7, 11.3, { s: 0.8, yaw: 0.3 });
  }
  for (let z = -8; z <= 10; z += 6) B.box('steel', 0, 4.1, z, 20, 0.4, 0.5, 0x505860);
  B.sign('A8', 6, 2.3, 11.8, 1.4, 0.9, { yaw: PI, bg: null, fg: '#111', lit: true }); B.sign('B2', -6, 2.3, 11.8, 1.4, 0.9, { yaw: PI, bg: null, fg: '#111', lit: true });
  for (const [x, z] of COVER) { B.model('city/cover', x, 0, z); B.blob(x, z, 1.5, 0.8); }
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 6], [5, 6], [0, -13]]) lamp(B, x, 4.5, z, 14, alarm ? 0xff8070 : 0xd0e0ff, 14);
  for (let z = 14; z < 90; z += 4) {
    if (Math.abs(z - 80) < 2.5) continue;
    B.model('city/hexrib', 0, 0, z, { many: true });
    for (const s of [-1, 1]) B.box('glow', s * 2.98, 2.2, z + 2, 0.04, 1.2, 2.6, alarm ? [0.5, 0.2, 0.15] : [0.3, 0.38, 0.5], { shadow: false });
    if (z % 12 === 2) B.light(0, 3.6, z, alarm ? 0xff6050 : 0xffd0c0, 12, 14);
  }
  for (const s of [-1, 1]) B.box('steel', s * 3, 0, 80, 0.5, 4.5, 0.8, 0x404448);
  B.box('steel', 0, 4.1, 80, 6.4, 0.4, 0.8, 0x404448);
  B.decal('hazard', 0, 79, 6, { h: 0.8, yaw: 0 });
  for (let i = 0; i < 3; i++) B.cyl('steel', 9.9, 0, -7.2 + i * 0.2, 0.07, 4.5, 0x9098a0);
  B.sign(['PLUMBING', 'DO NOT REMOVE'], 9.95, 2.3, -6, 1.4, 0.5, { yaw: -PI / 2, fg: '#ffd040' });
  grime(B, 30, [-9, -9, 9, 11], ['scorch', 'scuff', 'grime', 'oil']);
  return { props: { blast: lifter('city/blast', 4.2), pipes: baked('city/pipes') } };
}

async function guardroom(B) {
  B.room(12, 4, 12, { floor: 'floor', wall: 'gloss', ceil: 'metal', wt: 0x9aa0a8, ct: 0x606468 });
  for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) B.model('city/console', s * 5.4, 0, z, { yaw: -s * PI / 2 });
  for (let i = -2; i <= 2; i++) { B.box('glow', i * 2.2, 2.6, -5.97, 1.9, 0.9, 0.04, [0.35, 0.42, 0.55], { shadow: false }); if (i) B.box('glow', i * 2.4, 2.6, 5.97, 1.9, 0.9, 0.04, [0.35, 0.42, 0.55], { shadow: false }); }
  B.model('city/hexrib', 0, 0, -5.8, { s: [1.1, 0.92, 1] });
  B.model('city/blast', 0, 0, -5.95, { s: [1, 0.9, 0.3] });
  B.model('city/locker', -4, 0, 5.6, { yaw: PI }); B.model('city/locker', 4, 0, 5.6, { yaw: PI });
  B.sign(['DAYS WITHOUT ESCAPE: 0'], 0, 3.5, 5.95, 3, 0.45, { yaw: PI, fg: '#ff6040' });
  for (const [x, z] of [[-2.5, -2], [2.5, -2], [0, 3]]) lamp(B, x, 4, z, 10);
  for (const s of [-1, 1]) { for (const z of [-4.5, 4.5]) B.model('city/rack', s * 5.6, 0, z, { yaw: -s * PI / 2 }); B.model('city/wallpanel', s * 4.4, 0, -5.9, { s: 0.8 }); }
  B.decal('hazard', 0, -5, 6, { h: 0.6, yaw: 0 });
  grime(B, 10, [-5, -5, 5, 5]);
  return { props: { door: door(1.2, 3) } };
}

const slab = async () => {
  const [b, t] = await Promise.all([model('city/slabbase'), model('city/slab')]);
  const root = new THREE.Group(), piv = new THREE.Group(); piv.position.y = 1.05; piv.add(instance(t)); root.add(instance(b), piv);
  return { root, update: (dt, p) => { piv.rotation.x = -((p.st.tilt || 0) * 1.45 + 0.12); } };
};

export const sets = { quarters, washroom, yard, fronthall, cellblock, innerhall, guardroom };
export const models = { slab };
export const screens = {};
export const plays = {};
