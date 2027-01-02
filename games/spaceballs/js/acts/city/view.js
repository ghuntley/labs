// Views for act city: set builders, model factories, screens and activity dressing.
import { ALCOVES, CELLS, COVER } from './sets.js';
import { model, instance } from '../../gfx/kit.js';
import { THREE, baked, slider, lifter, text } from '../../app/kit.js';
const PI = Math.PI;
const door = (w = 0.8, h = 2.6) => slider('city/sdoor', w, h);
const grime = (B, n, area, kinds = ['scuff', 'grime', 'stain', 'oil', 'smear']) => B.grime(area, n, { kinds, min: 0.8, max: 2.2 });
const lamp = (B, x, y, z, i = 10, c = 0xd0e0ff, r = 12) => { B.model('city/lamp', x, y - 0.12, z, { shadow: false }); B.light(x, y - 0.6, z, c, i, r); B.pool(x, z, 3, c, 0.12); };
// a backlit wall panel with a frame and a wash of light around it
const glow = (B, x, y, z, yaw, w, h, c = [0.7, 0.85, 1.1], wash = 0x90b0ff) => B.at(x, y, z, yaw, () => { B.box('light', 0, 0, 0.02, w, h, 0.04, c, { mid: true, shadow: false }); B.border('gunmetal', 0, 0, 0, 0, w + 0.1, h + 0.1, 0.08, 0.1); B.card('wash', 0, 0, 0.12, 0, w * 1.6 + 0.6, h * 2 + 0.8, wash, 0.14); });

async function quarters(B) {
  B.room(8, 3.6, 8, { floor: 'carpet', wall: 'panel', ceil: 'paint', wt: 0x8a8c80, ct: 0x404040, ft: 0x4a4644, trim: { m: 'gunmetal', profile: 'tech', h: 0.25, depth: 0.08 } });
  B.panels('satin', -3.1, 0.3, 4, PI, 1.6, 3, { cols: 2, tint: 0x6a6c64 }); B.wallDecal('emblem', -3.1, 2.2, 3.95, PI, 1.1);
  B.lightStrip([-3.9, 3.3, 3.95], [0.9, 3.3, 3.95], { n: [0, 0, -1], color: 0xffc890, wash: 0.6 });
  B.fixture('dome', 0, 3.6, -1.5, { color: 0xffe0c0, r: 0.4, light: false }); B.fixture('sconce', 3.6, 2, 4, { yaw: PI, light: false });
  B.vent(-4, 2.4, -1.8, PI / 2, 1.4, 0.7); B.wallDecal('notice', -3.99, 1.5, -1.2, PI / 2, 0.5); B.stencil(['ABSOLUTELY', 'NO DOLLS'], 0.7, 1.7, 3.99, PI, 0.7, { style: 'tape' });
  B.model('city/desk', 0, 0, 0, { yaw: PI }); B.blob(0, 0, 1.6, 1);
  B.model('city/chair', 0, 0, 1.15, { yaw: PI });
  B.model('city/bunk', -3.3, 0, 1.5);
  for (let i = 0; i < 3; i++) B.model('city/rack', 3.6, 0, -2 + i, { yaw: -PI / 2 });
  B.model('city/rack', -1.5, 0, 3.6, { yaw: PI }); B.model('city/rack', -0.4, 0, 3.6, { yaw: PI });
  B.model('city/porthole', -3.95, 2, 1.5, { yaw: PI / 2 }); B.model('city/porthole', 0, 2, -3.95);
  B.sign(['EMPLOYEE OF THE MONTH', 'D. HELMET (AGAIN)'], 2.2, 1.9, -3.97, 1.6, 0.9, { bg: '#1a1a1a', fg: '#d0b060', border: '#d0b060', lit: true, font: 'royal' });
  B.sign(['PRIVATE', 'KNOCK FIRST'], 2, 2.95, 3.97, 1.4, 0.5, { yaw: PI, fg: '#ff6040', font: 'tech' });
  for (const s of [-1, 1]) B.pipes([[s * 3.85, 3.05, -3.95], [s * 3.85, 3.05, 3.95]], 2, { step: [0, 0.22, 0], r: 0.06, wall: [s * 0.15, 0, 0] });
  B.rug(0, -1.9, 3, 2.2, { m: 'carpet', tint: 0x5a1c1c });
  B.light(-1.2, 2.6, -1.4, 0xffd8a8, 3, 6); B.light(0, 3, -2, 0xc0c8e0, 6, 9); B.light(2, 3, 3, 0xffe0c0, 5, 6); B.light(3, 1.5, -1, 0x60ff90, 2, 4);
  grime(B, 6, [-3.5, -3.5, 3.5, 3.5], ['scuff', 'papers', 'stain']);
  return { props: { door: door() } };
}

async function washroom(B) {
  B.room(6, 3.4, 6, { floor: 'ivory', wall: 'subway', ceil: 'ceiling', wt: 0xd0d6dc, ct: 0xc0c4c8, ft: [0.8, 0.85, 0.9], mirror: { k: 0.6, blur: 1.2 }, trim: { m: 'chrome' } });
  for (let i = -2; i <= 2; i++) glow(B, i * 1.2, 3.02, 3, PI, 1.05, 0.45, [0.7, 0.8, 0.95]);
  glow(B, 3, 3.02, 0, -PI / 2, 5.4, 0.45, [0.7, 0.8, 0.95]);
  B.moulding('gold', 6, 6, 1.1, { profile: 'rail', h: 0.08, depth: 0.03 });
  B.stencil(['EMPLOYEES MUST', 'WASH HANDS'], -1.8, 1.9, 2.99, PI, 0.9, { style: 'brass' }); B.stencil('2 PLY MAXIMUM', 2.3, 1.7, 2.99, PI, 0.9, { style: 'label' });
  B.vent(3, 0.6, -1.5, -PI / 2, 0.8, 0.4); B.box('chrome', -2.9, 1.1, 2.2, 0.2, 0.5, 0.4); B.cyl('chrome', -2.6, 0, -2.4, 0.2, 0.6);
  B.monitor('main', 0.3, 1.8, 2.96, 1.5, 1.5, { yaw: PI, idle: (c, w, h) => { c.fillStyle = '#8a9098'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6a7078'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); c.stroke(); } } });
  B.model('city/sink', -2.6, 0, 0, { yaw: PI / 2 });
  B.model('city/toilet', 0.2, 0, 2.5, { yaw: PI });
  B.box('brushed', 1.6, 0.15, 1.6, 0.08, 2.1, 2.8, 0x90969e); B.box('chrome', 1.6, 2.25, 1.6, 0.1, 0.05, 2.8); B.cyl('chrome', 1.6, 0, 0.3, 0.03, 0.2);
  B.model('city/roll', 1.5, 0.95, 1.2, { yaw: -PI / 2 });
  const lab = B.canvas(0.17, 0.36, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) { const y = h * (0.25 + i * 0.5); c.fillStyle = '#111'; c.beginPath(); c.arc(w / 2, y, w * 0.25, PI, 0); c.fill(); c.fillRect(w * 0.22, y, w * 0.56, w * 0.12); text(c, 'SPACEBALLS', w / 2, y + w * 0.3, w * 0.9, w * 0.16, '#111'); } }, { px: 256, lit: true });
  lab.position.set(1.345, 0.8, 1.2); lab.rotation.y = -PI / 2;
  B.box('brushed', 0.5, 0, -2.96, 1.4, 2.5, 0.08, 0x90969e); B.border('chrome', 0.5, 1.25, -3, 0, 1.5, 2.55, 0.08, 0.12);
  B.sign('EXECUTIVE WASHROOM', -1.6, 2.2, -2.97, 1.8, 0.4, { lit: true, style: 'plaque' });
  B.light(0, 2.8, 0, 0xe8f0ff, 14, 9); B.light(0.5, 2.5, 2, 0xe8f0ff, 6, 6); B.light(-1.5, 2, 0, 0xc0d0ff, 4, 5);
  B.decal('puddle', -1.6, 0.5, 0.8, { a: 0.5 }); B.decal('papers', 1, 1, 0.5, { a: 0.5 });
}

async function yard(B) {
  const R = B.rand;
  B.box('asphalt', 0, -0.5, 0, 900, 0.5, 900, undefined, { tile: 12 });
  B.box('deckplate', 0, 0, -8, 60, 0.01, 60, 0x5a5e66, { shadow: false, tile: 4 });
  B.decal('pad', 0, -8, 14, { y: 0.015, a: 0.6 });
  B.model('city/prisonball', 0, 0, 48);
  B.model('city/portal', 0, 0, 16);
  for (const s of [-1, 1]) {
    B.box('panel', s * 17, 0, 16.5, 23, 5, 6, 0x8a8e96); B.box('gunmetal', s * 17, 5, 16.4, 23.4, 0.4, 6.4); B.box('gunmetal', s * 17, 0, 13.45, 23, 0.6, 0.2);
    for (let i = 0; i < 5; i++) { glow(B, s * (8 + i * 4.4), 2.9, 13.5, PI, 3.4, 1, [1.1, 0.9, 0.6], 0xffc080); for (let k = -1; k <= 1; k++) B.box('gunmetal', s * (8 + i * 4.4) + k, 2.4, 13.44, 0.08, 1, 0.08); B.vent(s * (8 + i * 4.4), 1.3, 13.5, PI, 2, 0.7); B.box('paint', s * (5.8 + i * 4.4), 0, 13.4, 0.5, 5, 0.4, 0x5a5e66); }
    for (let z = 0; z <= 12; z += 4) B.fixture('bollard', s * 9.8, 0, z, { light: false, color: 0xffc080 });
    B.lightStrip([s * 8.5, 0.03, 0], [s * 8.5, 0.03, 12], { n: [0, 1, 0], color: 0xffb060, w: 0.1, wash: 0.4 });
    for (let i = 0; i < 3; i++) B.model('city/curb', s * 9, 0, 2 + i * 4);
    B.light(s * 6, 5, 10, 0xffd8a0, 30, 22);
  }
  B.sign('PRISON BALL', 0, 13.5, 17.6, 16, 3, { yaw: PI, bg: null, fg: '#ffd890', glow: 1.4, px: 1024, font: 'tech' });
  B.sign(['SPACEBALLS', 'PRISON COMPLEX'], -15, 4.2, 13.45, 8, 1.3, { yaw: PI, bg: '#30343a', fg: '#f0f0f0', style: 'lightbox', font: 'tech' });
  B.stencil(['VISITORS WILL BE', 'DETAINED'], 15, 4.3, 13.45, PI, 6, { style: 'stencil', tint: 0xe0b020 });
  B.model('city/signpost', -4, 0, 11.5, { yaw: PI });
  const sg = B.canvas(1.1, 0.9, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c01818'; c.fillRect(0, 0, w, h * 0.4); text(c, 'NO PARKING', w / 2, h * 0.21, w * 0.9, h * 0.22, '#fff'); text(c, ['MIDNIGHT TO MIDNIGHT', 'MONDAY THRU SUNDAY', 'YES, EVEN YOU'], w / 2, h * 0.7, w * 0.9, h * 0.13, '#c01818'); }, { glow: 0.7 });
  sg.position.set(-4, 2.15, 11.42); sg.rotation.y = PI;
  B.hazard([-7, 0.015, -2.5], [7, 0.015, -2.5], 0.6); B.decal('chevrons', 0, 3, 3, { y: 0.015, yaw: 0 });
  // the rest of the city
  for (let i = 0; i < 70; i++) {
    const a = R() * PI * 2, d = R.range(90, 380), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.hypot(x, z - 48) < 50) continue;
    B.model('city/dome', x, 0, z, { s: R.range(1, 2.6), yaw: R() * 6, many: true, shadow: false });
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; B.box('light', Math.sin(a) * 200, 0.02, Math.cos(a) * 200, 0.8, 0.05, 300, [1, 0.8, 0.5], { yaw: a, shadow: false }); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2 + 0.2, d = R.range(160, 300), x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.hypot(x, z - 48) > 90) B.box('facade', x, 0, z, 16, R.range(30, 80), 16, 0x808898, { yaw: a, shadow: false }); }
  for (const [x, z] of [[-20, -20], [20, -20], [-20, 6], [20, 6]]) { B.cyl('gunmetal', x, 0, z, 0.12, 7); B.cyl('concrete', x, 0, z, 0.4, 0.6); B.box('gunmetal', x, 7.15, z, 1.4, 0.2, 0.8); B.box('light', x, 7, z, 1.2, 0.15, 0.6, [1.6, 1.5, 1.2]); B.halo(x, 6.9, z, 2.5, 0xc8d8ff, 0.3); B.pool(x, z, 9, 0xc8d8ff, 0.2, { y: 0.03 }); B.light(x, 6.5, z, 0xc8d8ff, 40, 30); }
  B.light(0, 4, 15, 0xffe0b0, 16, 12); B.light(0, 8, -4, 0xb0c0ff, 30, 26);
  for (const [x, z] of [[-22, 11], [-20.5, 11.5], [21, 11], [22, -10]]) B.model('city/barrier', x, 0, z, { yaw: R() * 3, s: 1.4 });
  B.clutter('cargo', [-28, 11.5, -24, 12.5], 2); B.clutter('hangar', [24, 11.5, 28, 12.5], 2);
  B.grime([-22, -24, 22, 12], 34, { kinds: ['oil', 'crack', 'stain', 'puddle', 'scorch', 'skid', 'tread'], min: 1.5, max: 4, y: 0.015 });
  return { props: { door: slider('city/bigdoor', 2.6, 4.2, 2.6, 4.2) } };
}

async function fronthall(B) {
  const W = 0xb8bcc4;
  B.mirror('lacquer', 0, 0, 1, 10, 56, 0x3a3e44, { k: 0.6, blur: 1.5, t: 0.3 }); B.box('panel', 0, 3.7, 1, 10, 0.3, 56, 0x606060, { shell: true });
  for (const s of [-1, 1]) { B.pipe([[s * 1.6, 3.55, -26], [s * 1.6, 3.55, 28]], 0.07, { every: 4 }); B.decal('line', s * 1.9, 1, 52, { h: 0.15, yaw: PI / 2, tint: 0xe0b020, a: 0.7 }); }
  for (const z of [-26.3, 28.3]) B.box('panel', 0, 0, z, 10, 3.7, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('panel', s * 4.5, 0, 1, 0.4, 3.7, 56, 0x80848c, { shell: true });
    let z = -26; const segs = [];
    for (const [side, a] of ALCOVES) if (side === s) { segs.push([z, a - 1.6]); z = a + 1.6; B.box('panel', s * 3.4, 3.0, a, 1.8, 0.7, 3.2, W); B.model('city/locker', s * 4.25, 0, a, { yaw: -s * PI / 2, s: [1.2, 1, 0.3] }); B.light(s * 3.4, 2.8, a, 0x80a0ff, 3, 5); B.pool(s * 3.3, a, 1.6, 0x80a0ff, 0.25); B.hazard([s * 2.45, 0, a - 1.5], [s * 2.45, 0, a + 1.5], 0.2); }
    segs.push([z, 28]);
    for (const [z0, z1] of segs) {
      B.box('panel', s * 3.4, 0, (z0 + z1) / 2, 1.8, 3.7, z1 - z0, W, { shell: true });
      for (let q = z0 + 0.4; q < z1; q += 4) B.model('city/rib', s * 2.75, 0, q, { yaw: -s * PI / 2 });
      for (let q = z0 + 2.4; q < z1 - 1.5; q += 4) { B.model('city/wallpanel', s * 2.5, 0.1, q, { yaw: -s * PI / 2 }); glow(B, s * 2.5, 3.35, q, -s * PI / 2, 2.4, 0.25); }
      if (z1 - z0 > 1) B.box('gunmetal', s * 2.47, 0, (z0 + z1) / 2, 0.08, 0.15, z1 - z0);
    }
  }
  [['A4', 1, -8], ['A5', -1, 0], ['A6', 1, 8], ['A7', -1, 16]].forEach(([t, s, z]) => B.stencil(t, s * 2.3, 2.4, z, -s * PI / 2, 1, { tint: 0x202428 }));
  for (let z = -22; z < 28; z += 8) lamp(B, 0, 3.7, z, 9);
  B.sign('CELL BLOCKS', 0, 3.35, 28.05, 3, 0.5, { yaw: PI, fg: '#ffb040', font: 'tech' });
  for (const z of [-18, -2, 14]) B.decal('chevrons', 0, z, 1.4, { yaw: 0, a: 0.6 });
  grime(B, 20, [-2.2, -25, 2.2, 27]);
  return { props: { door: door(1.5, 3) } };
}

async function cellblock(B) {
  const W = 0x8a8e96;
  B.box('tread', 0, -0.3, 2, 14, 0.3, 34, 0x707478, { shell: true });
  for (const s of [-1, 1]) B.pipes([[s * 1.5, 3.55, -14], [s * 1.5, 3.55, 18]], 2, { step: [s * 0.2, 0, 0], r: 0.06 }); B.box('panel', 0, 3.7, 2, 14, 0.3, 34, 0x505050, { shell: true });
  for (const z of [-14.3, 18.3]) B.box('panel', 0, 0, z, 14, 3.7, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('panel', s * 2.2, 0, -12, 0.4, 3.7, 4, W, { shell: true }); B.box('panel', s * 2.2, 0, 15, 0.4, 3.7, 6, W, { shell: true });
    for (const z of [-5, 1, 7]) B.box('panel', s * 2.2, 0, z, 0.4, 3.7, 2, W, { shell: true });
    for (const z of [-5, 1, 7, 13]) B.model('city/rib', s * 2.3, 0, z, { yaw: -s * PI / 2, s: 0.9 });
  }
  B.box('panel', 0, 2.8, -10.4, 4.2, 0.9, 0.4, W);
  B.sign(['ROYAL PRISONERS ONLY', 'MAXIMUM SECURITY'], 0, 3.22, -10.62, 3.4, 0.75, { yaw: PI, bg: '#101010', fg: '#ffb020', border: '#ffb020', glow: 1.3, font: 'royal' });
  CELLS.forEach(([s, z], i) => {
    B.box('panel', s * 2.3, 0, z, 0.3, 3.7, 4, W, { shell: true });
    B.model('city/celldoor', s * 2.12, 0, z, { yaw: -s * PI / 2 });
    B.stencil(`R-${i + 1}`, s * 2.1, 3.3, z, -s * PI / 2, 0.8, { style: 'lit', tint: 0xffd080 });
    B.decal('box', s * 1.5, z, 0.8, { h: 2, yaw: 0, tint: 0xe0b020, a: 0.5 });
  });
  // the princess's cell
  for (const z of [8.5, 11.5]) B.box('panel', -2.1, 0, z, 0.3, 3.7, 1, W);
  B.box('panel', -2.1, 2.6, 10, 0.3, 1.1, 2, W);
  B.box('panel', -6.7, 0, 10, 0.3, 3.7, 4.4, 0xa0a0a0, { shell: true });
  for (const z of [7.9, 12.1]) B.box('panel', -4.4, 0, z, 4.6, 3.7, 0.2, 0xa0a0a0, { shell: true });
  for (let i = 0; i < 3; i++) { B.box('glow', -6.53, 0.8, 8.8 + i * 1.2, 0.04, 2.2, 0.7, [0.45, 0.5, 0.6], { shadow: false }); for (let k = 0; k < 11; k++) B.box('brushed', -6.5, 0.9 + k * 0.2, 8.8 + i * 1.2, 0.03, 0.03, 0.7, 0x404040); }
  B.model('city/bench', -5.9, 0, 10, { yaw: PI / 2 });
  B.stencil('R-8', -1.93, 3.1, 10, PI / 2, 0.8, { style: 'lit', tint: 0xffd080 });
  B.rug(-4.2, 10, 1.6, 2.2, { m: 'velvet', tint: 0x7a1830 }); B.vent(-4.4, 2.8, 12, PI, 1, 0.5); B.wallDecal('warranty', -3.4, 1.8, 8.01, 0, 0.5); B.fixture('cage', -4.5, 3.7, 10, { light: false, color: 0xd8e4ff });
  B.light(-4.5, 3, 10, 0xd8e4ff, 8, 7);
  for (let z = -11; z < 18; z += 6) lamp(B, 0, 3.7, z, 7, 0xffe0c0, 10);
  glow(B, 0, 1.6, 18.1, PI, 3, 1.2, [1, 1, 1.1]);
  grime(B, 14, [-1.8, -13, 1.8, 17]);
  return { props: { cell: lifter('city/cellleaf', 2, { side: true }) } };
}

async function innerhall(B, def) {
  const W = 0xa0a4ac, alarm = def.variant === 'alarm';
  B.mirror('deckplate', 0, 0, 37, 30, 110, 0x707478, { k: 0.45, blur: 1.6, t: 0.3 }); B.box('panel', 0, 4.5, 37, 30, 0.3, 110, 0x505458, { shell: true });
  for (const w of def.walls) { const [x, z, a, d] = w.box; if (w.y1 > 2) B.box('panel', x, 0, z, a, 4.5, d, W, { shell: true }); }
  for (const z of [-16.3, 90.3]) B.box('panel', 0, 0, z, 8, 4.5, 0.4, W, { shell: true });
  for (const s of [-1, 1]) {
    B.box('panel', s * 14.3, 0, 0, 0.4, 4.5, 8, W, { shell: true });
    for (let x = 4.5; x < 10; x += 3) { B.model('city/wallpanel', s * x, 0.2, 11.95, { yaw: PI }); B.model('city/wallpanel', s * x, 0.2, -9.95); }
    for (const z of [-8, -4.5, 4.5, 8, 11]) B.model('city/rib', s * 10.2, 0, z, { yaw: -s * PI / 2, s: 1.2 });
    for (let x = 4.5; x < 10; x += 3) glow(B, s * x, 3.8, 12, PI, 2.2, 0.6);
    lamp(B, s * 12, 4.5, 0, 8);
  }
  for (const s of [-1, 1]) {
    for (const z of [-7, 7]) { B.box('rivet', s * 9.9, 0.2, z, 0.1, 3, 3, 0x80868e); B.model('city/locker', s * 9.8, 0, z + 0.2, { yaw: -s * PI / 2, s: [1, 1, 0.4] }); }
    for (const z of [-3.3, 3.3]) B.box('brushed', s * 10, 0, z, 0.5, 4.5, 0.5, 0x505860);
    B.box('brushed', s * 10, 3.6, 0, 0.5, 0.9, 7, 0x505860);
    B.pipes([[s * 3, 3.95, -10], [s * 3, 3.95, 12]], 3, { step: [s * 0.3, 0, 0], r: 0.1, every: 4 }); B.duct([[s * 7.5, 3.85, -10], [s * 7.5, 3.85, 12]]);
    B.fixture('beacon', s * 3.4, 3.6, 12, { yaw: PI, light: false }); B.greebles(s * 10, 1.8, 10, -s * PI / 2, 1.6, 2.4); B.wallDecal(s > 0 ? 'voltage' : 'caution', s * 9.99, 2.6, 5, -s * PI / 2, 0.6);
    B.cables([s * 9.6, 3.9, -8], [s * 9.6, 3.9, -4], 3, { sag: 0.4 });
    B.model('city/barrier', s * 9, 0, 11.3); B.model('city/barrier', s * 9, 0.7, 11.3, { s: 0.8, yaw: 0.3 });
  }
  for (let z = -8; z <= 10; z += 6) B.box('brushed', 0, 4.1, z, 20, 0.4, 0.5, 0x505860);
  B.stencil('A8', 6, 2.3, 11.75, PI, 1.4, { tint: 0x202428 }); B.stencil('B2', -6, 2.3, 11.75, PI, 1.4, { tint: 0x202428 });
  for (const [x, z] of COVER) { B.model('city/cover', x, 0, z); B.blob(x, z, 1.5, 0.8); }
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 6], [5, 6], [0, -13]]) lamp(B, x, 4.5, z, 14, alarm ? 0xff8070 : 0xd0e0ff, 14);
  for (let z = 14; z < 90; z += 4) {
    if (Math.abs(z - 80) < 2.5) continue;
    B.model('city/hexrib', 0, 0, z, { many: true });
    for (const s of [-1, 1]) glow(B, s * 3, 2.8, z + 2, -s * PI / 2, 2.6, 1.1, alarm ? [1.1, 0.4, 0.3] : [0.6, 0.78, 1.05], alarm ? 0xff4030 : 0x90b0ff);
    if (z % 12 === 6) B.decal('chevrons', 0, z + 2, 1.6, { yaw: 0, a: 0.6 });
    if (z % 12 === 2) B.light(0, 3.6, z, alarm ? 0xff6050 : 0xffd0c0, 12, 14);
  }
  for (const s of [-1, 1]) B.box('brushed', s * 3, 0, 80, 0.5, 4.5, 0.8, 0x404448);
  B.box('brushed', 0, 4.1, 80, 6.4, 0.4, 0.8, 0x404448);
  B.hazard([-3, 0, 79], [3, 0, 79], 0.8); B.stencil('KEEP CLEAR', 0, 0.01, 77.6, 0, 3, { flat: true, tint: 0xe0b020 });
  for (let i = 0; i < 3; i++) B.cyl('steel', 9.9, 0, -7.2 + i * 0.2, 0.07, 4.5, 0x9098a0);
  B.sign(['PLUMBING', 'DO NOT REMOVE'], 9.95, 2.3, -6, 1.4, 0.5, { yaw: -PI / 2, fg: '#ffd040', font: 'condensed' });
  grime(B, 30, [-9, -9, 9, 11], ['scorch', 'scuff', 'grime', 'oil', 'blast', 'soot']); grime(B, 16, [-2.5, 14, 2.5, 88]);
  return { props: { blast: lifter('city/blast', 4.2), pipes: baked('city/pipes') } };
}

async function guardroom(B) {
  B.room(12, 4, 12, { floor: 'deckplate', wall: 'panel', ceil: 'paint', wt: 0x9aa0a8, ct: 0x606468, ft: 0x6a6e74, mirror: { k: 0.45, blur: 1.5 }, trim: { m: 'gunmetal', profile: 'tech', h: 0.25, depth: 0.08 } });
  for (const s of [-1, 1]) { B.box('screen', s * 5.98, 1.6, 0, 0.04, 1.1, 4, 0x60b0ff, { shadow: false }); B.border('gunmetal', s * 6, 2.15, 0, -s * PI / 2, 4.1, 1.2, 0.1, 0.1); B.card('wash', s * 5.9, 2.1, 0, -s * PI / 2, 6, 3, 0x60a0ff, 0.2); B.pipes([[s * 5.8, 3.4, -5.9], [s * 5.8, 3.4, 5.9]], 2, { r: 0.06, step: [0, 0.2, 0] }); }
  B.stencil('SUSPECTS STAND HERE', 0, 0.01, -2.6, 0, 3.5, { flat: true, tint: 0xe0b020 });
  for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) B.model('city/console', s * 5.4, 0, z, { yaw: -s * PI / 2 });
  for (let i = -2; i <= 2; i++) { glow(B, i * 2.2, 3.05, -6, 0, 1.8, 0.8); if (i) glow(B, i * 2.4, 3.05, 6, PI, 1.8, 0.8); }
  B.model('city/hexrib', 0, 0, -5.8, { s: [1.1, 0.92, 1] });
  B.model('city/blast', 0, 0, -5.95, { s: [1, 0.9, 0.3] });
  B.model('city/locker', -4, 0, 5.6, { yaw: PI }); B.model('city/locker', 4, 0, 5.6, { yaw: PI });
  B.sign(['DAYS WITHOUT ESCAPE: 0'], 0, 3.5, 5.95, 3, 0.45, { yaw: PI, fg: '#ff6040', font: 'terminal' });
  for (const [x, z] of [[-2.5, -2], [2.5, -2], [0, 3]]) lamp(B, x, 4, z, 10);
  for (const s of [-1, 1]) { for (const z of [-4.5, 4.5]) B.model('city/rack', s * 5.6, 0, z, { yaw: -s * PI / 2 }); B.model('city/wallpanel', s * 4.4, 0, -5.9, { s: 0.8 }); }
  B.hazard([-3, 0, -5], [3, 0, -5], 0.6);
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
