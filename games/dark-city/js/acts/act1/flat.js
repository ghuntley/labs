// Bumstead's apartment: long, dim and painfully tidy, with the case pinned up beside the arched window.
import { define, N, E, W } from './set.js';
import { room, PR, door, backdrop, blinds, sconce, radiator, framed, books, stack, cup, tumbler, bottle, coat, hat, archway, tableLamp, beams } from './arch.js';
import { ART, text, fill, age, paper, lines, spiral, speckle, cover } from './art.js';
import { deskLamp, halos } from './pieces.js';
import { arc } from './geo.js';

const H = 3.4, X = 3.0, Z0 = -5, Z1 = 4;
const WOOD = ['woodDark', { color: 0x33241a }];
const AMBER = 0xffb878, COLD = 0x9ab8d0;

export const FLAT = { play: [0, -2.6], board: [-X, 1.75, -1.6], phone: [X - 0.3, 0.95, 1.6], shelf: [X, -2.6], rest: [1.25, 0.45, -2.3] };

const look = { amb: [0.055, 0.07, 0.08], gnd: [0.035, 0.04, 0.042], envI: 0.2, lamps: 1, lampCast: 0.25, lampCol: [1, 0.82, 0.62], meter: 0.011, exp: 1.6, sat: 0.88, con: 1.16, olive: 0.35,
  shadow: [0.8, 1.03, 1.16], mid: [0.95, 1.04, 1.02], high: [1.03, 1.02, 0.98], haze: 0.5, vol: 0.8, fog: 0.006, fogCol: [0.01, 0.014, 0.018], rim: [0.08, 0.1, 0.13], fill: [0.07, 0.075, 0.08], vig: 1.0 };

const NAMES = ['I. Calloway', 'V. Lindell', 'D. Haskins', 'M. Ostrova', 'J. Tarrant'];

// A bookcase whose every spine is flush with the edge.
function bookcase(b, w = 1.6, h = 2.3) {
  b.use(WOOD); b.box(0, 0, 0.02, w, h, 0.04, { bev: 0, k: 0.6 }); for (const q of [-1, 1]) b.box(q * (w / 2 - 0.02), 0, 0.17, 0.04, h, 0.34);
  b.box(0, 0, 0.17, w, 0.12, 0.34); b.mould(PR.crown(0.1, 0.06), -w / 2, w / 2, h + 0.08, 0.32); b.box(0, h, 0.17, w + 0.04, 0.08, 0.36);
  const sets = [[0x4a1e1a, 0x521f1c], [0x1e3428, 0x22382c], [0x24304a, 0x28344e], [0x5a4428, 0x60482a], [0x3a2a20, 0x40302a], [0x2a2a2a, 0x303030]];
  for (let i = 0; i < 6; i++) {
    const y = 0.12 + i * 0.36; b.use(WOOD); if (i) b.box(0, y - 0.03, 0.17, w - 0.08, 0.03, 0.32, { bev: 0 });
    if (i === 3) { // mother's things
      b.at(-0.45, y, 0.18, 0.15, () => { b.at(0, 0, 0, 0, () => framed(b, 'mother', 0, 0.15, 0.2, 0.25, { mat: 'brass', gilt: true, fw: 0.025 }), -0.12); });
      b.at(0.05, y, 0.2, -0.1, () => b.at(0, 0, 0, 0, () => framed(b, 'keys', 0, 0.12, 0.24, 0.18, { mat: WOOD, fw: 0.02 }), -0.12));
      books(b, 0.3, w / 2 - 0.06, y, 0.2, { even: true, h: 0.27, cols: sets[i] });
    } else { books(b, -w / 2 + 0.05, -0.02, y, 0.2, { even: true, h: 0.26 + (i % 2) * 0.03, cols: sets[i] }); books(b, 0.02, w / 2 - 0.05, y, 0.2, { even: true, h: 0.26 + (i % 2) * 0.03, cols: sets[(i + 2) % 6] }); }
  }
}

export default define({ look: 'dim', lookOpts: look, env: { probe: [0, 1.6, -0.5], map: 'dim' }, mats: ['woodDark', 'plaster', 'carpet', 'paneling'] }, (s, k) => {
  s.file('stripewall', { surf: true, kind: 'paper', grime: 0.5, flat: 0x5a5a48, or: 'wallpaper', color: 0xa0a8a0 });
  s.pic('view', 512, 512, ART.city({ density: 0.22, top: '#060a10', mid: '#101a22', low: '#2a3030' }), 'lit');
  s.photo('mother', 'portrait7', 160, 200, { fy: 0.3, over: (g, w, h) => { g.fillStyle = 'rgba(120,80,30,.25)'; g.fillRect(0, 0, w, h); } });
  s.photo('mother2', 'couple', 160, 200, { fy: 0.3 });
  s.pic('keys', 192, 144, (g, w, h, r) => { fill(g, w, h, '#3a342c'); g.save(); g.translate(w / 2, h / 2); g.rotate(-0.3); for (let i = -8; i < 8; i++) { g.fillStyle = '#c8c0b0'; g.fillRect(i * 14, -30, 12, 70); if (i % 7 !== 2 && i % 7 !== 6) { g.fillStyle = '#151515'; g.fillRect(i * 14 + 9, -30, 8, 42); } } g.fillStyle = '#6a5a4a'; g.beginPath(); g.ellipse(10, -20, 40, 26, 0.3, 0, 7); g.fill(); g.restore(); age(g, w, h, r, 1); });
  s.pic('board', 1024, 600, (g, w, h, r, map, ...faces) => {
    fill(g, w, h, '#6a5038'); speckle(g, w, h, r, 6000, 'rgba(30,20,10,.35)', 3); speckle(g, w, h, r, 2000, 'rgba(200,170,120,.15)', 2);
    cover(g, map, 330, 250, 364, 260);
    const pins = [];
    faces.forEach((im, i) => {
      const x = 40 + i * 196, y = 30;
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 5, y + 6, 160, 200); g.fillStyle = '#d8d4c8'; g.fillRect(x, y, 160, 200); cover(g, im, x + 10, y + 10, 140, 160);
      text(g, NAMES[i], x + 80, y + 185, 17, { font: 'type', color: '#222' });
      pins.push([x + 80, y + 8]);
    });
    const spots = [[420, 320], [560, 300], [610, 420], [450, 440], [520, 380]];
    g.strokeStyle = 'rgba(170,25,20,.9)'; g.lineWidth = 2.5;
    pins.forEach(([x, y], i) => { g.beginPath(); g.moveTo(x, y + 190); g.lineTo(...spots[i]); g.stroke(); });
    for (const [x, y] of [...pins, ...spots]) { g.fillStyle = '#c02018'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    for (const [x, y, t] of [[50, 270, 'REPORT'], [190, 290, 'AUTOPSY'], [730, 270, 'EVIDENCE'], [870, 300, 'WITNESS']]) { g.fillStyle = '#cfc8b4'; g.fillRect(x, y, 120, 160); text(g, t, x + 60, y + 18, 14, { font: 'type' }); lines(g, x + 12, y + 36, 96, 110, r, { step: 9 }); }
    for (const [i, x] of [70, 200, 740, 870].entries()) { const y = 475; g.fillStyle = '#d8d0b8'; g.fillRect(x, y, 100, 100); g.strokeStyle = '#5a1410'; g.lineWidth = 4; spiral(g, x + 50, y + 50, 40, 4, { ph: i }); }
  }, 'paper', ['citymap', 'portrait0', 'portrait1', 'portrait2', 'portrait4', 'portrait5']);
  s.pic('form', 160, 200, ART.typed('CASE FILE'));
  s.photo('art', 'painting1', 300, 220); s.photo('art2', 'painting2', 320, 180);
  s.pic('cert', 200, 150, (g, w, h, r) => { paper(g, w, h, r); g.strokeStyle = '#5a4a2a'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); text(g, 'Commendation', w / 2, 45, 22, { font: 'serif' }); lines(g, 40, 70, 120, 40, r); g.fillStyle = '#a08030'; g.beginPath(); g.arc(150, 118, 14, 0, 7); g.fill(); });
  s.pic('rug', 512, 700, (g, w, h, r) => { fill(g, w, h, '#3a3a34'); g.strokeStyle = '#6a5a40'; g.lineWidth = 10; g.strokeRect(30, 30, w - 60, h - 60); g.lineWidth = 3; g.strokeRect(52, 52, w - 104, h - 104); g.strokeStyle = 'rgba(120,100,70,.5)'; for (let y = 110; y < h - 90; y += 80) for (let x = 116; x < w - 90; x += 70) { g.beginPath(); g.moveTo(x, y - 25); g.lineTo(x + 20, y); g.lineTo(x, y + 25); g.lineTo(x - 20, y); g.closePath(); g.stroke(); } speckle(g, w, h, r, 5000, 'rgba(0,0,0,.15)', 2); });
  s.pic('music', 200, 260, (g, w, h, r) => { paper(g, w, h, r); g.fillStyle = '#333'; for (let j = 0; j < 7; j++) { for (let i = 0; i < 5; i++) g.fillRect(15, 30 + j * 32 + i * 4, w - 30, 1); for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(28 + i * 18, 32 + j * 32 + r() * 14, 3, 0, 7); g.fill(); } } });

  // ---------------------------------------------------------------- shell
  const WW = 2.2, WH = 2.5, WY = 0.5;
  const R = room(s, -X, Z0, X, Z1, { h: H, wall: b => b.img('stripewall'), tile: 0.55, floor: ['floorboards', { color: 0x3e2e22 }], ceil: ['plaster', { color: 0x66665e, grime: 1.3 }], trim: WOOD,
    dado: { h: 0.95, mat: ['paneling', { color: 0x33241a }], panels: 0.7 }, crownH: 0.24, crownD: 0.2, revealMat: ['plaster', { color: 0x5a5a50 }],
    gaps: { n: [{ at: 0, w: WW, h: WH, y: WY, bare: true, depth: 0.3 }] } });
  s.g(b => {
    b.lie('rug', 0, 0.006, -0.6, 3.4, 4.6, 0, { k: 0.9 });
    // the plastic runner that keeps the carpet clean
    if (b.level) b.with(['glass', { opacity: 0.25, color: 0x8090a0 }], () => b.flat(0, 0.014, 0.9, 0.8, 5.6));
    beams(b, -X, Z0, X, Z1, H, 3, { alongX: true, mat: ['plaster', { color: 0x60605a }], w: 0.3, d: 0.2 });
  });

  // ---------------------------------------------------------------- the arched window
  R.n.on(0, b => {
    const shape = archway(WW, WH, WW / 2, 20, 0, WY), spring = WY + WH - WW / 2;
    b.use(['plaster', { color: 0x55584c }]);
    for (const q of [-1, 1]) b.extrude([...arc(0, spring, WW / 2, q > 0 ? 0 : Math.PI, Math.PI / 2 - q * 0.01, 10), [q * 0.011, WY + WH + 0.01], [q * (WW / 2 + 0.01), WY + WH + 0.01]], 0.3, 0, 0, -0.3);
    b.use(WOOD);
    b.tube([...shape, shape[0]].map(p => [p[0], p[1], 0.02]), 0.05, { hard: true, seg: 6 });
    b.tube([...shape, shape[0]].map(p => [p[0] * 0.97, p[1], -0.15]), 0.04, { hard: true, seg: 5 });
    for (const q of [-1, 1]) b.box(q * (WW / 2 + 0.02), WY, -0.15, 0.04, spring - WY, 0.3, { bev: 0 });
    b.box(0, WY - 0.06, -0.1, WW + 0.3, 0.07, 0.45);
    for (const x of [-0.37, 0.37]) b.box(x, WY, -0.18, 0.04, WH - 0.08, 0.05, { bev: 0 });
    b.box(0, spring, -0.18, WW, 0.05, 0.05, { bev: 0 });
    for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI; b.beam([0, spring, -0.18], [Math.cos(a) * WW / 2, spring + Math.sin(a) * WW / 2, -0.18], 0.03, 0.04, { bev: 0 }); }
    blinds(b, WW - 0.1, spring - WY - 0.1, spring - 0.02, -0.08, { tilt: 0.75, blindMat: ['woodPainted', { color: 0x6a6a64, pom: false }] });
    backdrop(b, 0, WY + WH / 2, WW, WH, { view: 'view', back: 3, th: 0.3 });
    b.use(['velvet', { color: 0x2e3438 }]); for (const q of [-1, 1]) b.drape(q * (WW / 2 + 0.3), 0.03, 0.14, 0.55, 3.1, { depth: 0.05, two: true });
    b.use('brass'); b.rod([-WW / 2 - 0.65, 3.14, 0.14], [WW / 2 + 0.65, 3.14, 0.14], 0.015);
    for (const q of [-1, 1]) sconce(b, q * 2.3, 2.1, { kind: 'half', glow: AMBER, k: 2 });
  });
  R.n.beam(0, 1.6, [2.0, 2.0], 'blinds', 150, COLD, { drop: 0.5, slant: 0.25, slats: 16, priority: 3, vol: 0.5, haze: 0.4, cast: false });
  const glows = [];
  for (const q of [-1, 1]) { R.n.light(q * 2.3, 2.3, 0.35, 3.5, AMBER, 6); glows.push([q * 2.3, 2.2, Z0 + 0.1, 0.5, AMBER, 1]); }
  for (const [w, z] of [[R.w, 1.2], [R.e, -0.6]]) { w.on(z, b => sconce(b, 0, 2.1, { kind: 'half', glow: AMBER, k: 2 })); w.light(z, 2.3, 0.35, 3, AMBER, 6); glows.push([...w.p(z, 2.2, 0.1), 0.5, AMBER, 1]); }

  // ---------------------------------------------------------------- where he plays
  const [px, pz] = FLAT.play;
  s.prop('chair', px + 0.75, pz - 0.75, -0.5, { variant: 'plain', solid: false });
  s.g(b => b.at(px - 1.0, 0, pz + 0.2, 1.8, () => { // music stand
    b.use('iron'); b.cyl(0, 0, 0, 0.012, 1.05, { seg: 5 }); for (let i = 0; i < 3; i++) b.rod([0, 0.25, 0], [Math.cos(i * 2.1) * 0.25, 0, Math.sin(i * 2.1) * 0.25], 0.01, { seg: 4 });
    b.at(0, 1.15, 0, 0, () => { b.box(0, -0.15, 0, 0.5, 0.32, 0.01, { bev: 0 }); b.card('music', -0.11, 0.01, 0.008, 0.21, 0.28); b.card('music', 0.11, 0.01, 0.008, 0.21, 0.28); }, -0.35);
  }));
  s.spot(px + 1.6, 2.8, pz + 2.2, [px, 1.3, pz], 16, 0xffd0a0, 0.4, { penumbra: 0.8, priority: 2 });
  const [ax, ay, az] = FLAT.rest;
  s.prop('coffeeTable', ax + 0.2, az, E, { variant: 'plain', s: 0.9 });
  k.item('accordion', 'accordion', ax + 0.2, ay * 0.9, az, -1.2);

  // ---------------------------------------------------------------- the case
  const bz = FLAT.board[2];
  R.w.on(bz, b => { b.use(WOOD); b.frame(PR.casing(0.05, 0.035), 0, 1.8, 0, 2.2, 1.29); b.card('board', 0, 1.8, 0.012, 2.2, 1.29, { k: 0.75 }); b.use('brass'); b.rod([0, 2.55, 0], [0, 2.62, 0.2], 0.012); b.at(0, 2.62, 0.22, 0, () => b.cyl(0, -0.3, 0, 0.04, 0.6, { seg: 8 }), 0, Math.PI / 2); b.glow(AMBER, 3); b.box(0, 2.575, 0.22, 0.55, 0.01, 0.04); });
  s.spot(-X + 0.9, 2.9, bz, [-X, 1.7, bz], 8, 0xffd8b0, 0.75, { penumbra: 0.7, priority: 1 });
  s.prop('desk', -X + 0.45, bz, E, { variant: 'plain' });
  s.prop('deskChair', -X + 1.15, bz + 0.75, W - 0.5, { variant: 'plain', solid: false });
  s.puts([['files', -X + 0.35, 0.76, bz - 0.5, E, 'tray'], ['typewriter', -X + 0.45, 0.76, bz + 0.1, E]]);
  s.g(b => {
    b.at(-X + 0.3, 0.76, bz + 0.6, E + 0.4, () => deskLamp(b));
    stack(b, -X + 0.6, 0.76, bz - 0.5, 4, { neat: true, yaw: E, th: 0.015 });
    b.lie('form', -X + 0.62, 0.765, bz + 0.52, 0.21, 0.27, E, { k: 0.8 });
    cup(b, -X + 0.7, 0.76, bz - 0.2);
  });
  s.light(-X + 0.7, 1.2, bz + 0.5, 3, AMBER, 4);
  s.prop('filing', -X + 0.35, bz - 1.6, E, { variant: 'plain' });

  // ---------------------------------------------------------------- shelves and sitting
  R.e.on(FLAT.shelf[1], b => bookcase(b));
  s.solid(X - 0.18, 0, FLAT.shelf[1], 0.36, 2.3, 1.6);
  s.light(X - 0.9, 1.8, FLAT.shelf[1] - 0.3, 5, AMBER, 4.5);
  s.prop('sofa', -X + 0.5, 1.9, E, { variant: 'plain', color: 0x4a5048 });
  R.w.on(1.9, b => framed(b, 'art2', 0, 1.6, 1.1, 0.62, { mat: WOOD, fw: 0.05 }));
  s.prop('armchair', 1.7, -0.4, -1.9, { variant: 'wing', color: 0x4a3a30 });
  s.prop('tableRound', 2.45, 0.35, 0, { variant: 'plain', s: 0.7 });
  s.g(b => { tableLamp(b, 2.5, 0.532, 0.3, { glow: AMBER, k: 1.3, s: 1.5 }); tumbler(b, 2.35, 0.532, 0.48); });
  s.put('books', 2.5, 0.532, 0.5, 0.3, { s: 0.7 });
  s.light(2.4, 1.05, 0.3, 5, AMBER, 6, { priority: 1 }); glows.push([2.5, 0.9, 0.3, 0.5, AMBER, 1]);

  // sideboard with the telephone
  const [tx, ty, tz] = FLAT.phone;
  s.prop('sideboard', X - 0.3, tz + 0.3, W, { variant: 'plain' });
  k.item('phone', 'phone', tx, ty, tz, W + 0.2);
  s.g(b => {
    b.at(tx + 0.08, ty, tz + 0.55, W - 0.3, () => b.at(0, 0, 0, 0, () => framed(b, 'mother2', 0, 0.14, 0.18, 0.22, { mat: 'chrome', fw: 0.02 }), -0.15));
    b.at(tx + 0.1, ty, tz + 0.85, W - 0.1, () => b.at(0, 0, 0, 0, () => framed(b, 'mother', 0, 0.17, 0.22, 0.28, { mat: WOOD, fw: 0.025 }), -0.12));
    bottle(b, tx, ty, tz + 0.25, 0x6a3a14, 0.9, 1);
  });
  R.e.on(tz + 0.3, b => { framed(b, 'art', 0, 1.85, 0.9, 0.66, { mat: WOOD, fw: 0.05 }); framed(b, 'cert', -0.85, 1.7, 0.3, 0.22, { mat: WOOD, fw: 0.02 }); });
  s.light(tx - 1.4, 1.9, tz - 1.2, 3, 0xffd0a0, 5);
  s.prop('clockGrand', X - 0.25, 3.4, W, { variant: 'plain', state: { t: 0.4 } });

  // door, coat and hat
  R.s.on(0, b => { door(b, { mat: WOOD, w: 1.0, h: 2.25 }); b.use(WOOD); b.box(1.3, 1.75, 0.015, 0.7, 0.1, 0.03); coat(b, 1.15, 1.78, 0.03, 0x6a5a44, 1.15); b.at(1.5, 1.85, 0.08, 0, () => hat(b, 0, 0, 0, 0x3a322a), 1.3); });
  R.s.on(-2, b => radiator(b, 0, 1.0, 0.65));
  s.put('shoes', -1.0, 0, Z1 - 0.25, N); s.rest('umbrella', -0.75, 0, Z1 - 0.1, 0, { frame: 'axis', rx: -1.4 });
  s.light(0, 2.6, 1.5, 2.5, 0xc0c8d0, 8);
  s.emit('motes', 0.3, 1.5, -3, [2.5, 2.5, 3]);
  s.hook(c => { halos(c, glows, { k: 0.09 }); }, 1);

  s.marks([['chair', px, pz, 0.25], ['start', px, pz, 0.25], ['photos', -X + 1.35, bz - 0.1, W], ['shelf', X - 0.95, FLAT.shelf[1], E], ['byphone', tx - 0.75, tz, E]]);
  k.shot('wide', [0.6, 1.5, 3.2], [0, 1.4, -3.5], { fov: 42, to: [0.4, 1.45, 1.8], dur: 12 });
  k.shot('photos', [-X + 0.95, 2.12, bz + 0.75], [-X, 2.12, bz + 0.7], { to: [-X + 0.95, 2.12, bz - 0.75], at2: [-X, 2.12, bz - 0.7], dur: 6, fov: 40, ap: 0.3 });
  s.inherit();
});
