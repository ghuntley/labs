// Police headquarters: the bullpen, Walenski's paper-choked office and Bumstead's ordered one.
import { define, N, S, E, W, motion } from './set.js';
import { room, PR, C, windowIn, framed, stack, cup, radiator, beams, column, batten, globe, litter, hat, partition, glassDoor, swingDoor } from './arch.js';
import { ART, text, fill, vgrad, hgrad, blob, age, paper, lines, spiral, cover, speckle } from './art.js';
import { deskLamp, swingBulb, place, ceilingFan } from './pieces.js';
import { rng } from '../../core/util.js';

const WOOD = ['woodDark', { color: 0x3a261a }];
const WALL = ['plaster', { color: 0x6e7260, grime: 1.3 }];
const DADO = ['plaster', { color: 0x3c4a40, grime: 1.3 }];
const STEEL = ['painted', { color: 0x4a5248, seam: false }];
const TUBE = 0xdce8d8, H = 3.5;

export const PRECINCT = { cab: [-2.55, -2.5], trap: [-3.14, 1.07, -2.5], map: [-5, 1.9, -5.98], wall: [-7.98, 1.8, -2.8], desk: [4.5, -3.6], list: [4.7, 0.775, -3.42], cup: [4.1, 0.76, -3.6] };

const look = { amb: [0.07, 0.09, 0.085], gnd: [0.04, 0.05, 0.045], envI: 0.25, lampCast: 0.5, lampCol: [0.95, 0.95, 0.8], meter: 0.013, exp: 1.35, sat: 0.88, con: 1.15, olive: 0.6,
  shadow: [0.88, 1.07, 1.05], mid: [0.98, 1.06, 0.94], high: [1.0, 1.02, 0.98], haze: 0.8, vol: 1.2, fog: 0.01, fogCol: [0.014, 0.018, 0.016], rim: [0.07, 0.09, 0.1], fill: [0.07, 0.072, 0.07], vig: 0.9 };

const NAMES = ['Irene Calloway', 'Vera Lindell', 'Dora Haskins', 'Mabel Ostrova', 'June Tarrant', 'Clara Wexley'];

export default define({ look: 'office', lookOpts: look, env: { probe: [0, 1.7, 3] }, mats: ['plaster', 'woodDark', 'painted', 'linoleum', 'floorboards'] }, (s, k) => {
  // ---------------------------------------------------------------- pictures
  const ribbed = (words, mirror) => (g, w, h, r) => {
    vgrad(g, 0, 0, w, h, '#7c8a88', '#a8b4ae', '#6a7674');
    for (let x = 0; x < w; x += 6) hgrad(g, x, 0, 6, h, 'rgba(255,255,255,.25)', 'rgba(0,0,0,.22)');
    blob(g, w * 0.3, h * 0.7, w * 0.5, 'rgba(20,30,30,.35)'); blob(g, w * 0.8, h * 0.3, w * 0.4, 'rgba(255,250,230,.3)');
    if (words) { g.save(); if (mirror) { g.translate(w, 0); g.scale(-1, 1); } words.forEach((t, i) => text(g, t, w / 2, h * (0.36 + i * 0.12), i ? 20 : 30, { font: 'serif', color: '#b8963e', stroke: '#1a140a', lw: 4, max: w * 0.86 })); g.restore(); }
    age(g, w, h, r, 0.5);
  };
  s.pic('rib', 128, 256, ribbed(), 'glow');
  s.pic('dW', 256, 360, ribbed(['DET. E. WALENSKI', 'HOMICIDE']), 'glow'); s.pic('dWm', 256, 360, ribbed(['DET. E. WALENSKI', 'HOMICIDE'], true), 'glow');
  s.pic('dB', 256, 360, ribbed(['INSP. F. BUMSTEAD', 'HOMICIDE']), 'glow'); s.pic('dBm', 256, 360, ribbed(['INSP. F. BUMSTEAD', 'HOMICIDE'], true), 'glow');
  s.pic('dC', 256, 360, ribbed(['RECORDS']), 'glow');
  s.pic('view', 512, 384, ART.city({ density: 0.18 }), 'lit');
  s.photo('map', 'citymap', 700, 500, { over: (g, w, h, r) => {
    g.strokeStyle = 'rgba(170,20,15,.85)'; g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + r() * 0.4, d = 150 + r() * 60, x = w / 2 + Math.cos(a) * d * 1.3, y = h / 2 + Math.sin(a) * d; g.beginPath(); g.moveTo(w / 2, h / 2); g.quadraticCurveTo(w / 2 + Math.cos(a + 0.4) * d, h / 2 + Math.sin(a + 0.4) * d * 0.6, x, y); g.bezierCurveTo(x + 90, y - 60, x + 60, y + 90, x - 20, y + 20); g.stroke(); g.beginPath(); g.ellipse(x, y, 26, 22, r(), 0, 6.6); g.stroke(); }
    text(g, 'NO WAY OUT', w * 0.3, h * 0.16, 54, { font: 'scrawl', color: 'rgba(150,15,10,.9)' });
  } });
  s.photo('transit', 'transit', 400, 300, { over: (g, w, h) => { g.strokeStyle = 'rgba(170,20,15,.85)'; g.lineWidth = 5; spiral(g, w / 2, h / 2, 130, 4, { wob: 6 }); } });
  s.pic('scrawl', 1000, 640, (g, w, h, r) => {
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) { g.save(); g.translate(80 + r() * 700, 50 + i * 36 + r() * 20); g.rotate((r() - 0.5) * 0.25); text(g, r.pick(['THEY WATCH AT MIDNIGHT', 'they watch at midnight', '12:00', 'THEY WATCH', 'at midnight', 'REMEMBER']), 0, 0, 34 + r() * 40, { font: r.pick(['scrawl', 'hand']), align: 'left', color: r() < 0.25 ? 'rgba(130,20,15,.85)' : 'rgba(25,22,20,.8)' }); g.restore(); }
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(25,22,20,.7)'; g.lineWidth = 3 + r() * 3; spiral(g, 80 + r() * 840, 80 + r() * 480, 30 + r() * 60, 4 + r() * 3, { wob: 3, ph: r() * 6 }); }
    for (let i = 0; i < 4; i++) { const x = 100 + r() * 800, y = 100 + r() * 440, R = 40; g.beginPath(); g.arc(x, y, R, 0, 7); g.moveTo(x, y); g.lineTo(x, y - R * 0.8); g.moveTo(x + 4, y); g.lineTo(x + 5, y - R * 0.55); g.stroke(); }
    text(g, 'THEY WATCH AT MIDNIGHT', w / 2, h / 2, 92, { font: 'scrawl', color: 'rgba(120,15,10,.95)', max: w * 0.9 });
  }, 'clear');
  s.photo('scrawl2', 'scrawl1', 640, 386, { sheet: 'clear' });
  for (let i = 0; i < 4; i++) s.photo('news' + i, 'news' + i, 200, 250);
  [0, 1, 2, 4, 5].forEach((p, i) => s.photo('face' + i, 'portrait' + p, 120, 150));
  s.photo('print', 'print', 256, 341);
  s.photo('board', 'board', 640, 360);
  s.pic('doodle', 160, 200, (g, w, h, r) => { paper(g, w, h, r); g.strokeStyle = '#2a3a8a'; g.lineWidth = 2.5; spiral(g, w / 2, h / 2, 62, 7, { wob: 2 }); });
  s.pic('doodle2', 160, 200, (g, w, h, r) => { paper(g, w, h, r, '#d8cc90'); for (let i = 0; i < 6; i++) text(g, '12:00  12:00', w / 2, 24 + i * 30, 26, { font: 'hand', color: '#2a2a2a' }); });
  s.pic('form', 160, 200, ART.typed('REPORT')); s.pic('form2', 160, 200, ART.typed('EVIDENCE', { stamp: 'OPEN' }));
  s.pic('list', 384, 512, (g, w, h, r) => { paper(g, w, h, r, '#d8d4c4', 0.4); text(g, 'HOMICIDE DIVISION', w / 2, 60, 24, { font: 'type' }); NAMES.forEach((n, i) => text(g, n, 70, 140 + i * 48, 28, { font: 'type', align: 'left', color: '#1a1a1a' })); });
  s.pic('cases', 640, 400, (g, w, h, r) => {
    fill(g, w, h, '#1c2420'); speckle(g, w, h, r, 3000, 'rgba(255,255,255,.03)', 6);
    g.strokeStyle = 'rgba(230,230,220,.5)'; g.lineWidth = 2; for (const x of [200, 290, 540]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, h - 20); g.stroke(); }
    NAMES.forEach((n, i) => { const y = 50 + i * 60; g.beginPath(); g.moveTo(20, y + 30); g.lineTo(w - 20, y + 30); g.stroke(); const o = { font: 'hand', align: 'left', color: 'rgba(235,235,225,.85)' }; text(g, n.split(' ')[1].toUpperCase(), 30, y, 32, { ...o, max: 160 }); text(g, `OCT ${12 + i * 3}`, 210, y, 28, o); lines(g, 305, y - 12, 220, 26, r, { color: 'rgba(230,230,220,.5)', step: 12 }); text(g, `${137 + i * 4}`, 555, y, 30, o); });
  });
  s.pic('wanted', 512, 340, (g, w, h, r, ...ims) => { fill(g, w, h, '#7a5c3c'); speckle(g, w, h, r, 2500, 'rgba(40,25,10,.3)', 3); ims.forEach((im, i) => { g.save(); g.translate(70 + (i % 4) * 122, 90 + Math.floor(i / 4) * 160); g.rotate((r() - 0.5) * 0.15); cover(g, im, -52, -68, 104, 136); g.fillStyle = '#a01810'; g.beginPath(); g.arc(0, -62, 5, 0, 7); g.fill(); g.restore(); }); }, 'paper', ['letter2', 'portrait3', 'news1', 'letter0', 'portrait6', 'print', 'letter3', 'news3']);
  s.pic('coffee', 256, 256, (g, w) => { const c = w / 2; fill(g, w, w, '#2a160a'); blob(g, c, c, c, '#5a3a20', '#1e1008'); g.lineCap = 'round'; g.filter = 'blur(3px)'; for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(200,170,130,${0.16 - i * 0.012})`; g.lineWidth = 16 - i * 1.4; spiral(g, c + i * 0.6, c, c * (0.95 - i * 0.01), 5, { ph: i * 0.18, wob: 1.5 }); } g.filter = 'none'; blob(g, c, c, 30, 'rgba(220,190,150,.35)'); });
  s.pic('bureau', 512, 80, ART.label('DETECTIVE BUREAU', { bg: '#1e2a24', fg: '#c8b078', font: 'serif', border: '#c8b078' }));
  s.sheetOpts = { glow: { lit: 0.35 }, lit: { k: 1.2 } };

  // ---------------------------------------------------------------- shell
  const shell = { h: H, wall: WALL, ceil: ['plaster', { color: 0x6a6a5c, grime: 1.4 }], trim: WOOD, dado: { h: 1.15, mat: DADO }, crownH: 0.16 };
  const pen = room(s, -8, 0.05, 8, 8, { ...shell, floor: ['terrazzo', { color: 0x4a4a42, rough: 0.35 }], skip: 'n', gaps: { w: [{ at: 2.5, w: 1.8, h: 1.9, y: 0.9 }], s: [{ at: -4.5, w: 1.8, h: 1.9, y: 0.9 }, { at: 4.5, w: 1.8, h: 1.9, y: 0.9 }] } });
  const wr = room(s, -8, -6, -2.1, -0.05, { ...shell, wall: ['plasterWorn', { color: 0x6a6a58 }], floor: ['floorboards', { color: 0x4a3a2a }], skip: 's', dado: { h: 1.0, mat: DADO } });
  const br = room(s, 1.1, -6, 8, -0.05, { ...shell, wall: ['plaster', { color: 0x5e6a5c }], floor: ['floorboards', { color: 0x4a3626 }], skip: 's', dado: { h: 1.05, mat: ['paneling', { color: 0x3a261a }], panels: 0.8 }, gaps: { n: [{ at: 4.5, w: 2.2, h: 1.9, y: 0.95 }] } });
  s.slab(-8, -0.3, 8, 0.3);
  s.barrier(-8, 0, 8, 0, H, [[3, 1.2, 2.25], [12, 1.2, 2.25]], 0, 0.12);
  s.solid(-0.5, 0, -3, 3, H, 6);
  s.g(b => {
    b.use(WOOD); for (const x of [-5, 4]) b.box(x, 0, 0, 1.2, 0.012, 0.2, { bev: 0 });
    partition(b, -8, -2, H, [[-5, 1.2]], { mat: WOOD, top: WALL, pane: 'rib', k: 0.8 });
    partition(b, 1, 8, H, [[4, 1.2]], { mat: WOOD, top: WALL, pane: 'rib' });
    // the records room between
    b.use(WALL); b.span(-2, 0, -0.05, 1, H, 0.05, { bev: 0 }); b.use(DADO); b.face(-0.5, 0.575, 0.052, 3, 1.15);
    b.use(WOOD); b.mould(PR.rail(), -2, 1, 1.12, 0.05); b.mould(PR.skirt(), -2, 1, 0, 0.05);
    b.at(-0.5, 0, 0.08, 0, () => { glassDoor(b, 1.0, 2.22, { pane: 'dC', mat: WOOD }); b.use(WOOD); b.frame(PR.casing(0.1, 0.04), 0, 1.11, -0.02, 1.0, 2.22, { open: true }); });
    b.card('bureau', -0.5, 2.85, 0.06, 2.2, 0.34);
  });
  swingDoor(s, 'wDoor', -5.6, 0, 0, (b, w) => glassDoor(b, w, 2.23, { pane: 'dW', back: 'dWm', mat: WOOD }), { w: 1.18, v: 0.9, dir: 1 });
  swingDoor(s, 'bDoorLeaf', 3.4, 0, 0, (b, w) => glassDoor(b, w, 2.23, { pane: 'dB', back: 'dBm', mat: WOOD }), { w: 1.18, v: 0.95, dir: 1 });

  // ---------------------------------------------------------------- bullpen
  const desks = [[-5.5, 4.5, N], [-1.9, 4.5, S], [1.7, 4.5, N], [5.3, 4.5, S], [-5.5, 6.6, S], [5.3, 6.6, N]];
  desks.forEach(([x, z, yaw], i) => {
    const f = Math.cos(yaw);
    s.prop('desk', x, z, yaw, { variant: i % 3 ? 'plain' : 'metal' });
    s.prop(i % 2 ? 'deskChair' : 'chair', x, z + f * 0.72, yaw + Math.PI + (i % 3 - 1) * 0.2, { solid: false, variant: i % 2 ? 'plain' : 'metal' });
    s.puts([['typewriter', x, 0.76, z + f * 0.1, yaw], ['papers', x + 0.5, 0.76, z, i, i % 2 ? 'news' : 'plain'], ['phone', x - 0.55, 0.76, z - f * 0.15, yaw + 0.4]]);
    if (i % 2 === 0) s.put('lampDesk', x + 0.55, 0.76, z - f * 0.25, yaw);
    s.g(b => { cup(b, x - 0.4, 0.76, z + f * 0.2); stack(b, x - 0.15, 0.76, z - f * 0.28, 2 + (i % 3), { w: 0.3, d: 0.22, cols: [0xa88a58, 0x9a7c4c, 0x6a6a5a] }); });
    s.bit('wastebin', x + 1.0, 0, z + f * 0.2);
  });
  s.extras([[-1.9, 0, 5.22, N, 'sitTable'], [5.3, 0, 5.22, N, 'playPiano'], [-5.5, 0, 7.32, N, 'sitSlump'], [7.0, 0, 2.2, E, 'read']], ['cop', 'cop2', 'man', 'man3'], { seed: 4, max: 4 });
  s.g(b => {
    beams(b, -8, 0, 8, 8, H, 4, { alongX: false, mat: WALL, w: 0.3, d: 0.3 });
    for (const x of [-4, 4]) column(b, x, 2.6, H, 0.22, { square: true, mat: WALL });
    for (const [x, z] of [[-5.5, 5.5], [-1.9, 4.5], [1.7, 4.5], [5.3, 5.5], [-2, 1.8], [2, 1.8]]) batten(b, x, H, z, 1.3, { drop: 0.45, glow: TUBE, k: 2.6, dead: x === 2 });
    b.use('iron'); b.pipe([[-8, 3.1, 7.85], [8, 3.1, 7.85]], 0.04, { flange: 2.5 }); b.pipe([[7.85, 0, 7.85], [7.85, 3.1, 7.85]], 0.04);
  });
  for (const x of [-4, 4]) s.solid(x, 0, 2.6, 0.44, H, 0.44);
  [[-5.5, 5.5, 9], [-1.9, 4.5, 9], [1.7, 4.5, 9], [5.3, 5.5, 8], [-1.5, 1.8, 8], [1.5, 1.6, 5]].forEach(([x, z, i], n) => s.light(x, 2.8, z, i, TUBE, 8, { flicker: n === 3 ? 0.25 : 0 }));
  const win = (w, a, o = {}) => w.on(a, b => { windowIn(b, 1.8, 1.9, 0.9, { mat: ['woodPainted', { color: 0x4a5044 }], view: 'view', back: 2.5, blinds: 0.7, tilt: 0.6, rows: 1, ...o }); radiator(b, 0, 1.2, 0.65); });
  win(pen.w, 2.5); win(pen.s, -4.5); win(pen.s, 4.5, { blinds: 0.4 });
  pen.w.beam(2.5, 1.9, [1.8, 1.9], 'blinds', 260, 0xa8c0c8, { drop: 0.5, slant: 0.3, slats: 14, shadow: false, shaft: { length: 6, intensity: 0.5 } });
  pen.s.beam(4.5, 1.9, [1.8, 1.9], 'blinds', 200, 0xd8b080, { drop: 0.5, slant: -0.3, slats: 14, shadow: false });
  for (let i = 0; i < 6; i++) s.prop('filing', 7.65, 0.8 + i * 0.48, W, { variant: i % 3 ? 'plain' : 'poor', state: i === 2 ? { open: 0.4 } : undefined });
  s.puts([['files', 7.65, 1.35, 1.3, 1.4, 'box'], ['fan', 7.65, 1.35, 2.7, W - 0.4], ['files', 7.65, 1.35, 3.2, 1.7]]);
  pen.e.on(5.6, b => framed(b, 'wanted', 0, 1.75, 2.1, 1.4, { mat: WOOD, fw: 0.06 }));
  s.prop('bench', -7.6, 5.6, E, { variant: 'poor' });
  s.prop('clockWall', -7.99, 5.6, E, { y: 2.3, variant: 'station', s: 1.5, state: { t: 1.3 } });
  s.prop('coatRack', -7.5, 0.6, 0); s.prop('doorDouble', 0, 7.93, N, { variant: 'plain' });
  pen.s.on(0, b => { b.use(WOOD); b.frame(PR.casing(0.14, 0.1), 0, 1.22, 0, 1.84, 2.44, { open: true }); b.card('rib', 0, 2.85, 0.02, 1.8, 0.45); b.use(WOOD); b.frame(PR.casing(0.08, 0.04), 0, 2.85, 0, 1.8, 0.45); });
  // water cooler and coffee urn
  s.g(b => b.at(2.4, 0, 7.65, N, () => {
    b.use(STEEL); b.box(0, 0, 0, 0.4, 1.0, 0.4, { bev: 0.02 }); b.use('chrome'); b.rod([0, 0.85, 0.2], [0, 0.85, 0.27], 0.015);
    b.use(['glass', { color: 0x80a8b0, opacity: 0.5 }]); b.lathe(0, 1.0, 0, [[0.05, 0], [0.16, 0.1], [0.17, 0.4], [0.12, 0.46], [0, 0.46]], { seg: 16 });
    b.use(WOOD); b.box(0.9, 0, 0, 0.9, 0.9, 0.5); b.use('chrome'); b.lathe(0.75, 0.9, 0, [[0.1, 0], [0.13, 0.05], [0.13, 0.4], [0.08, 0.46], [0, 0.5]], { seg: 14 });
    for (let i = 0; i < 4; i++) cup(b, 1.05 + (i % 2) * 0.15, 0.9, -0.1 + (i >> 1) * 0.16);
  }));
  s.solid(2.8, 0, 7.65, 1.8, 1.2, 0.5, { cam: false });
  s.scatter('police', -7, 0.8, 7, 7.5, { count: 14, edges: 0.6 });
  pen.e.decal('leak', 4.2, 2.8, 1.4); pen.w.decal('stain', 4.2, 2.6, 1.5); s.decal('scuff', 0, 0.005, 6.5, 2.2); s.decal('grime', -3, 0.005, 2.5, 2.5);
  k.draw(place(0, H, 3.2, ceilingFan({ drop: 0.5, speed: 0.5 })));

  // ---------------------------------------------------------------- Walenski's office
  s.prop('desk', -5, -3.5, 0.15 + Math.PI, { variant: 'poor', state: { open: 0.5 } });
  s.prop('deskChair', -5.2, -4.35, 0.6, { variant: 'poor', solid: false });
  const [cx, cz] = PRECINCT.cab;
  k.thing('cabinet', { at: [cx, 0, cz], yaw: W, lift: 1.1, size: 0.6, solid: [0.45, 1.35, 0.65] }, t => t.draw(async c => {
    await s.piece(b => {
      b.use(STEEL); b.box(0, 0, 0, 0.46, 1.0, 0.64); b.box(0, 1.33, 0, 0.46, 0.03, 0.64); b.box(0, 1.0, -0.31, 0.46, 0.33, 0.02, { k: 0.4 }); for (const q of [-1, 1]) b.box(q * 0.22, 1.0, 0, 0.02, 0.33, 0.64);
      for (let i = 0; i < 3; i++) drawerFront(b, 0.04 + i * 0.32, 0.32);
      stack(b, 0, 1.36, -0.05, 6, { w: 0.3, d: 0.36 });
    })(c);
    let d; await s.piece(b => {
      drawerFront(b, 1.01, 0.32); b.use(STEEL); b.box(0, 1.02, 0.02, 0.4, 0.015, 0.58); for (const q of [-1, 1]) b.box(q * 0.195, 1.02, 0.02, 0.012, 0.2, 0.58, { bev: 0 });
      for (let i = 0; i < 8; i++) { C.paper(b, i % 2 ? 0xa88a58 : 0x9a7c4c); b.box(0, 1.035, -0.24 + i * 0.035, 0.36, 0.22, 0.02, { rx: -0.15, bev: 0 }); }
      C.paper(b, 0xb8a888); b.box(0, 1.035, 0.17, 0.36, 0.03, 0.22, { bev: 0 });
    }, { then: g => { d = g; } })(c);
    return { set: v => { d.position.z = v * 0.42; } };
  }));
  const [tx, ty, tz] = PRECINCT.trap;
  k.thing('trap', { at: [tx, ty - 0.005, tz], yaw: W + 0.5, lift: 0.03, size: 0.15, show: false }, t => t.draw(async c => {
    await s.piece(b => { b.use('wood', { color: 0x9a7a50 }); b.box(0, 0, 0, 0.2, 0.018, 0.1, { bev: 0.003 }); b.use('steel'); b.rod([0, 0.026, -0.045], [0, 0.026, 0.045], 0.008, { seg: 6 }); C.gloss(b, 0xa01810); b.box(-0.05, 0.018, 0, 0.04, 0.006, 0.03, { bev: 0 }); })(c);
    let bar; await s.piece(b => { b.use('steel'); b.tube([[0, 0, -0.04], [0.085, 0, -0.04], [0.085, 0, 0.04], [0, 0, 0.04]], 0.003, { hard: true, seg: 4 }); }, { at: [0, 0.026, 0], then: g => { bar = g; } })(c);
    return { set: v => { bar.rotation.z = v * 3.05; } };
  }));
  s.prop('filing', cx, cz - 0.55, W, { variant: 'poor', state: { open: 0.3 } }); s.prop('filing', cx, cz - 1.1, W, { variant: 'plain' });
  s.g(b => {
    const r = rng(31), sheets = ['form', 'form2', 'doodle', 'doodle2', 'news0', 'news1', 'news2', 'news3', 'doodle'];
    const pin = (n, x, y, w, h, z = 0.012) => { b.card(n, x, y, z, w, h, { rz: (r() - 0.5) * 0.3 + 1e-3 }); if (b.level > 1) { C.gloss(b, 0xa01810); b.ball(x, y + h * 0.42, z + 0.005, 0.01, { seg: 4 }); } };
    // north wall: the great map and its satellites
    b.at(-5, 0, -6, 0, () => {
      for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 5.4, y = 1.15 + r() * 1.9; if (Math.abs(x) < 1.2 && y > 1.2 && y < 2.6) continue; pin(r.pick(sheets), x, y, 0.24, 0.31, 0.006 + i * 0.0003); }
      b.card('map', 0, 1.9, 0.03, 2.3, 1.64, { rz: 0.015 }); b.card('transit', 1.95, 2.0, 0.035, 0.9, 0.68, { rz: -0.06 });
      for (let i = 0; i < 5; i++) pin('face' + i, -1.75 - (i % 2) * 0.4, 1.5 + i * 0.28, 0.24, 0.3, 0.04);
      C.matte(b, 0x9a1810); for (let i = 0; i < 5; i++) b.cable([-1.75 - (i % 2) * 0.4, 1.62 + i * 0.28, 0.05], [-0.6 + i * 0.3, 1.6 + ((i * 7) % 5) * 0.15, 0.05], 0.04, 0.003, 4);
    });
    b.at(-8, 0, -3, E, () => { b.card('scrawl2', 0.3, 2.0, 0.006, 4.6, 2.6); b.card('scrawl', -0.2, 1.95, 0.012, 3.4, 2.18); for (let i = 0; i < 8; i++) pin(r.pick(sheets), (i < 4 ? -2.3 : 2.0) + r() * 0.4, 1.2 + (i % 4) * 0.45, 0.26, 0.33); });
    b.at(-2.1, 0, -4.6, W, () => { for (let i = 0; i < 14; i++) pin(i < 6 ? 'news' + (i % 4) : r.pick(sheets), -1.2 + (i % 7) * 0.38, 1.75 + Math.floor(i / 7) * 0.55 + r() * 0.1, 0.32, 0.4, 0.01 + i * 0.001); });
    b.at(-5, 0, -0.06, N, () => { for (let i = 0; i < 30; i++) pin(r.pick(sheets), (i % 2 ? 1 : -1) * (1.0 + r() * 1.6), 1.3 + r() * 0.8, 0.22, 0.28, 0.012 + i * 0.0005); });
    // the desk under drifts of paper
    b.at(-5, 0.76, -3.5, 0.15, () => {
      for (let i = 0; i < 9; i++) stack(b, i < 6 ? -0.6 + r() * 0.55 : 0.6, 0, (r() - 0.5) * 0.5, 3 + Math.floor(r() * 9), { th: 0.025 });
      for (let i = 0; i < 14; i++) b.lie(r.pick(sheets), (r() - 0.5) * 1.3, 0.004 + i * 0.002, (r() - 0.5) * 0.6, 0.21, 0.28, r() * 6);
      for (let i = 0; i < 4; i++) cup(b, (r() - 0.5) * 1.2, 0, 0.3, 0xb8b0a0);
      for (let i = 0; i < 3; i++) { C.metal(b, 0x8a8a80); b.cyl(0.5 - i * 0.45, 0, -0.3, 0.04, 0.11, { seg: 10 }); C.gloss(b, [0x2a6a3a, 0x8a2a1a, 0x8a7a2a][i]); b.cyl(0.5 - i * 0.45, 0.02, -0.3, 0.041, 0.07, { seg: 10, open: true }); }
      b.at(-0.55, 0, -0.2, 0.8, () => deskLamp(b));
      // stopped watches
      for (let i = 0; i < 6; i++) { const x = 0.1 + r() * 0.35, z = 0.05 + r() * 0.2; b.use('brass'); b.cyl(x, 0.04, z, 0.025, 0.01, { seg: 10 }); C.gloss(b, 0xd8d0b8); b.disc(x, 0.051, z, 0.02, { up: true, seg: 10 }); C.leather(b, 0x3a2418); b.box(x, 0.04, z, 0.02, 0.005, 0.18, { yaw: i, bev: 0 }); }
    });
    // heaps on the floor
    litter(b, -7.8, -5.8, -2.3, -0.3, 320, 0, sheets);
    for (let i = 0; i < b.n(14); i++) { const x = -7.6 + r() * 5.2, z = r() < 0.6 ? -5.7 + r() * 0.8 : -5 + r() * 4.5; if (x > -4 && z > -4.2 && z < -0.8 || Math.abs(x + 5) < 1 && z > -4.6) continue; stack(b, x, 0, z, 3 + Math.floor(r() * 8), { th: 0.03, w: 0.28, d: 0.34 }); }
    for (const [x, z, n] of [[-7.5, -5.5, 22], [-7.0, -5.6, 14], [-6.2, -5.6, 10], [-3.2, -5.6, 18], [-2.6, -5.5, 12], [-7.6, -4.6, 16], [-7.6, -1.2, 12], [-6.3, -3.4, 9], [-3.8, -3.9, 12], [-2.5, -4.6, 8], [-6.6, -0.5, 10]]) stack(b, x, 0, z, b.level ? n : 4, { th: b.level ? 0.04 : 0.15, w: 0.3, d: 0.38 });
    if (b.level) for (let i = 0; i < b.n(40); i++) { C.paper(b, 0xc8bea4); b.ball(-7.7 + r() * 5.3, 0.04, -5.8 + r() * 5.4, 0.035 + r() * 0.02, { seg: 5, sy: 0.8 }); }
    // a drawer of watches by the west wall
    b.at(-7.75, 0, -0.75, E, () => { b.use(WOOD); b.box(0, 0, 0, 0.6, 0.8, 0.4); b.box(0, 0.6, 0.3, 0.5, 0.12, 0.3); for (let i = 0; i < 8; i++) { b.use('brass'); b.cyl(-0.18 + (i % 4) * 0.12, 0.72, 0.25 + (i >> 2) * 0.1, 0.025, 0.012, { seg: 8 }); } });
  });
  s.solid(-7.75, 0, -0.75, 0.4, 0.8, 0.6, { cam: false });
  s.prop('boxes', -3.0, -5.0, 0.3, { variant: 'open', s: 0.9 }); s.prop('boxes', -7.4, -4.0, 1.2, { variant: 'poor', s: 0.8 });
  s.bit('chairDown', -3.4, 0, -4.3, 0.7); s.bit('folders', -6.2, 0, -2.2, 0.4); s.bit('filebox', -4.2, 0, -5.5, 0.2); s.bit('filebox', -4.6, 0, -5.6, -0.3); s.bit('bottleDown', -4.0, 0, -2.9, 1);
  k.draw(place(-5, H, -3, swingBulb(0.9, { color: 0xffe0b0, i: 9, range: 8, amp: 0.4, shadow: false })));
  s.light(-5.4, 1.3, -3.5, 3, 0xffc890, 4);
  s.spot(-4.0, 3.2, -3.6, [-5, 1.8, -6], 14, 0xffe0b8, 0.6, { penumbra: 0.8 });
  s.spot(-5.5, 3.2, -2.4, [-8, 1.8, -2.9], 10, 0xd8e0d0, 0.7, { penumbra: 0.8 });
  s.light(-4.2, 2.2, -1.2, 3, 0xd0dcd8, 5); s.light(-3.4, 1.9, -2.6, 1.5, 0xffe0b8, 2.5, { haze: 0 });
  s.emit('motes', -5, 1.8, -3, [4, 2.5, 4]);
  wr.n.decal('leak', -3.0, 3.0, 1.2, { d: 0.004 });

  // ---------------------------------------------------------------- Bumstead's office
  const [dx, dz] = PRECINCT.desk;
  s.prop('desk', dx, dz, N, { variant: 'plain', color: 0x4a2a1c });
  s.prop('deskChair', 4.5, -4.42, S, { solid: false });
  s.prop('chair', 4.5, -2.58, N, { solid: false, variant: 'plain' });
  s.g(b => {
    C.leather(b, 0x1e2e26); b.box(dx, 0.76, dz, 0.9, 0.006, 0.5, { bev: 0 });
    b.at(dx + 0.58, 0.76, dz - 0.22, -0.9, () => deskLamp(b));
    stack(b, dx + 0.55, 0.76, dz + 0.18, 4, { neat: true, th: 0.02, cols: [0xa88a58, 0x9a7c4c] });
    stack(b, dx - 0.6, 0.76, dz + 0.2, 3, { neat: true, th: 0.02 });
    C.gloss(b, 0x2a3a30); b.cyl(dx - 0.3, 0.76, dz + 0.28, 0.035, 0.1, { seg: 10 }); for (let i = 0; i < 4; i++) { C.matte(b, 0xb89030); b.rod([dx - 0.3, 0.8, dz + 0.28], [dx - 0.32 + i * 0.014, 0.93, dz + 0.27 + (i % 2) * 0.02], 0.004, { seg: 4 }); }
    b.use(WOOD); b.box(dx, 0.76, dz + 0.34, 0.26, 0.05, 0.05); b.use('brass'); b.face(dx, 0.785, dz + 0.366, 0.22, 0.03);
  });
  s.put('phone', dx - 0.58, 0.76, dz - 0.22, N + 0.3, { lo: 0 });
  s.spot(dx + 0.45, 1.25, dz - 0.1, [dx, 0.76, dz], 5, 0xffe0b0, 1.0, { penumbra: 0.7, range: 3, near: 0.1 });
  s.light(dx + 0.4, 1.6, dz + 0.2, 3.5, 0xffd8a8, 5, { haze: 0.2 });
  // coffee with a turning spiral of cream
  const [ux, uy, uz] = PRECINCT.cup;
  k.thing('coffee', { at: [ux, uy + 0.006, uz], lift: 0.05, size: 0.1 }, t => t.draw(async c => {
    await s.piece(b => { b.use('porcelain', { color: 0xc8c4b4 }); b.lathe(0, 0, 0, [[0.04, 0], [0.075, 0.012], [0.073, 0.015], [0.04, 0.008], [0, 0.008]], { seg: 20 }); b.lathe(0, 0.008, 0, [[0.028, 0], [0.042, 0.03], [0.046, 0.07], [0.042, 0.07], [0.038, 0.04]], { seg: 20 }); b.ring(0.05, 0.045, 0, 0.018, 0.005, { seg: 12 }); })(c);
    let top; await s.piece(b => { const uv = b.pic('coffee'); b.disc(0, 0.066, 0, 0.041, { up: true, uv, seg: 24 }); }, { shadow: false, then: g => { top = g; } })(c);
    return { update(dt) { const q = c.game.task?.b.at === 'coffee' ? c.game.task.v || 0 : 0; top.rotation.y += dt * (0.15 + q * 2.5 + (c.game.post?.warp || 0) * 4) * (0.3 + 0.7 * motion(c)); } };
  }));
  const sheet = (name, pic, x, y, z, w, h, yaw, o = {}) => s.thing(name, { at: [x, y, z], yaw, lift: 0.05, size: Math.max(w, h), ...o, piece: { shadow: false } }, b => b.lie(pic, 0, 0.004, 0, w, h, 0, { k: 0.6 }));
  sheet('print', 'print', 4.4, 0.767, -3.75, 0.2, 0.26, Math.PI + 0.1);
  sheet('list', 'list', 4.7, 0.77, -3.42, 0.21, 0.28, 0.1, { show: false });
  k.item('accordion', 'accordion', 6.8, 0, -5.3, -0.5);

  br.n.on(4.5, b => windowIn(b, 2.2, 1.9, 0.95, { mat: WOOD, view: 'view', back: 3, blinds: 0.85, tilt: 0.75, cols: 3, rows: 1, vk: 0.5, blindMat: ['woodPainted', { color: 0x6a6454, pom: false }] }));
  br.n.beam(4.5, 1.9, [2.2, 1.9], 'blinds', 220, 0xb8c8c0, { drop: 0.5, slant: 0.35, slats: 16, priority: 3, vol: 0.6 });
  br.n.on(6.8, b => framed(b, 'cases', 0, 1.85, 1.7, 1.06, { mat: WOOD, fw: 0.06 }));
  br.e.on(-3, b => framed(b, 'board', 0, 1.8, 2.4, 1.35, { mat: WOOD, fw: 0.06 }));
  br.w.on(-2.6, b => { framed(b, 'form2', -0.3, 1.8, 0.4, 0.5, { mat: WOOD }); framed(b, 'form', 0.6, 1.8, 0.4, 0.5, { mat: WOOD }); });
  s.prop('filing', 1.5, -5.4, E); s.prop('filing', 1.5, -4.9, E); s.prop('filing', 1.5, -4.4, E, { lo: 1 });
  s.prop('bookshelf', 2.6, -5.8, S, { variant: 'plain' });
  s.prop('coatRack', 7.5, -0.6, 0);
  s.prop('clockWall', 1.11, -3.8, E, { y: 2.2, variant: 'station', s: 1.2 });
  s.put('radio', 1.5, 1.35, -4.9, E, { variant: 'plain' });
  s.g(b => { globe(b, 4.5, H, -2.6, 0.5, { school: true, r: 0.15, glow: 0xf0e8d0, k: 1.8 }); b.at(7.5, 0, -0.6, 0, () => hat(b, 0.05, 1.72, 0, 0x2a2622)); });
  s.light(4.5, 2.7, -2.6, 5, 0xe8e4d0, 7);
  s.light(3.6, 1.9, -3.4, 2.5, 0xd8e0e0, 4, { haze: 0 });
  s.bit('wastebin', 5.5, 0, -3.9);
  s.prop('sideboard', 1.4, -2.4, E, { variant: 'plain' }); s.puts([['files', 1.4, 0.95, -2.8, 1.57, 'tray'], ['books', 1.4, 0.95, -2.0, 1.4], ['typewriter', 1.4, 0.95, -2.4, 1.57]]);
  s.prop('chair', 2.2, -3.6, E + 0.3, { lo: 1 }); s.prop('rug', 4.5, -3.4, 0, { variant: 'plain', color: 0x4a3a30, s: 1.2 });
  br.e.on(-5.1, b => framed(b, 'transit', 0, 1.8, 0.8, 0.6, { mat: WOOD }));

  // ---------------------------------------------------------------- shots
  k.shot('wreck', [-3.0, 2.5, -0.4], [-6, 1.0, -4.6], { fov: 60, to: [-3.3, 2.3, -0.7], dur: 8 });
  k.shot('cup', [ux + 0.03, uy + 0.36, uz + 0.1], [ux, uy + 0.06, uz], { fov: 34, ap: 0.4, to: [ux + 0.02, uy + 0.28, uz + 0.07], dur: 6 });
  k.shot('wide', [7.2, 2.8, 7.5], [-3, 1.2, 1], { fov: 58, to: [6.6, 2.6, 7.2], dur: 8 });
  k.bounds = [-8, 0, -6, 8, H, 8];
  s.inherit();
});

function drawerFront(b, y, z) {
  b.use(STEEL); b.box(0, y, z, 0.42, 0.3, 0.02, { bev: 0.005 });
  b.use('chrome'); b.box(0, y + 0.12, z + 0.02, 0.12, 0.02, 0.025); b.box(0, y + 0.2, z + 0.012, 0.1, 0.05, 0.005, { bev: 0 });
  C.paper(b, 0xc8c0a8); b.face(0, y + 0.225, z + 0.016, 0.08, 0.035);
}
