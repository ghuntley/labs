// Dr. Schreber's rooms: a long waiting hall and, under a wheel of glass, the round maze.
import { define, N, S, E, W, motion } from './set.js';
import { room, PR, C, door, framed, panels, books, stack, archway, circle, rect, spandrel, reveal } from './arch.js';
import { ART, text, fill, vgrad, blob, age, paper, lines, hand, spiral, speckle } from './art.js';
import { deskLamp, cones, halos } from './pieces.js';
import { rng, wrap } from '../../core/util.js';

const WOOD = ['woodDark', { color: 0x4a2a1a }];
const DARK = ['woodDark', { color: 0x2a1c14 }];
const STONE = ['limestone', { color: 0x5c5648, grime: 1.2, seam: [0.9, 0.45] }];
const WALL = ['plaster', { color: 0x3c5044, grime: 1.2 }];
const GILT = ['brass', { color: 0x8a6c38 }];
const COLD = 0xb8d4e8, WARM = 0xffd09a;
const X = 3.6, Z0 = -5.5, Z1 = 4.5, H = 4.4, MZ = -1.0, TOP = 0.9, MR = 0.95;

export const OFFICE = { maze: [0, TOP, MZ], r: MR, doc: [0, MZ - 1.55], guest: [0.9, MZ + 1.75], near: [-1.55, MZ + 0.3], doc2: [-1.75, MZ - 0.95], door: 15.5, hall: [4.7, 14] };

const look = { amb: [0.05, 0.075, 0.07], gnd: [0.03, 0.04, 0.035], envI: 0.22, lampCast: 0.4, lampCol: [0.95, 0.92, 0.75], coolCast: 0.4, coolCol: [0.75, 0.92, 1], meter: 0.012, exp: 1.45, sat: 0.9, con: 1.16, olive: 0.5,
  shadow: [0.85, 1.08, 1.08], mid: [0.95, 1.07, 0.97], high: [0.98, 1.03, 1.02], haze: 1.1, vol: 1.4, fog: 0.014, fogCol: [0.01, 0.018, 0.018], rim: [0.08, 0.11, 0.12], fill: [0.07, 0.075, 0.075], vig: 0.95, bloom: 0.18 };

// The shaped pane of the doctor's doors.
const pane = (w, h, y) => { const a = w / 2; return [[-a, y + 0.12], [-a * 0.6, y + 0.12], [-a * 0.35, y + 0.26], [0, y + 0.32], [a * 0.35, y + 0.26], [a * 0.6, y + 0.12], [a, y + 0.12], [a, y + h - 0.3], [a * 0.75, y + h - 0.22], [a * 0.6, y + h - 0.06], [a * 0.3, y + h], [-a * 0.3, y + h], [-a * 0.6, y + h - 0.06], [-a * 0.75, y + h - 0.22], [-a, y + h - 0.3]]; };

export default define({ look: 'office', lookOpts: look, env: { probe: [0, 1.7, 1] }, mats: ['plaster', 'woodDark', 'stone', 'brass'] }, (s, k) => {
  // ---------------------------------------------------------------- pictures
  const frost = (words) => (g, w, h, r) => {
    fill(g, w, h, '#8aa0a8'); blob(g, w / 2, h * 0.4, h * 0.7, 'rgba(230,245,255,.7)', 'rgba(20,30,40,.5)');
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 18) for (let x = (y / 18) % 2 * 9; x < w; x += 18) { g.beginPath(); g.arc(x, y, 7, 0, 3.14); g.stroke(); }
    speckle(g, w, h, r, 2500, 'rgba(0,0,0,.08)', 2);
    if (words) { text(g, 'Dr. Daniel P. Schreber', w / 2, h * 0.42, 40, { font: 'serif', color: '#15120e', max: w * 0.86 }); text(g, 'PSYCHIATRIST', w / 2, h * 0.52, 20, { font: 'geo', weight: '600', color: '#15120e' }); }
  };
  s.pic('name', 400, 560, frost(true), 'glow'); s.pic('frost', 200, 300, frost(false), 'glow');
  s.pic('sky', 256, 256, (g, w, h) => { fill(g, w, h, '#20303a'); blob(g, w / 2, h / 2, w / 2, '#c8dcea', 'rgba(40,60,80,0)'); }, 'glow');
  s.pic('chart', 384, 512, (g, w, h, r) => { paper(g, w, h, r, '#c8bea0'); text(g, 'PHRENOLOGICAL CHART', w / 2, 40, 26, { font: 'serif', max: 340 }); g.strokeStyle = '#3a3028'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, 230, 120, 140, 0, 0, 7); g.stroke(); g.lineWidth = 1.2; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w / 2, 260, 120 - i * 12, 110 - i * 10, 0, 3.14, 6.28); g.stroke(); } for (let i = 0; i <= 10; i++) { const a = 3.14 + i / 10 * 3.14; g.beginPath(); g.moveTo(w / 2, 260); g.lineTo(w / 2 + Math.cos(a) * 120, 260 + Math.sin(a) * 170); g.stroke(); } for (let i = 0; i < 24; i++) text(g, String(i + 1), w / 2 + (r() - 0.5) * 180, 130 + r() * 130, 13, {}); lines(g, 50, 400, w - 100, 80, r); });
  s.pic('plan', 384, 384, (g, w, h, r) => { fill(g, w, h, '#1e3448'); g.strokeStyle = 'rgba(200,220,240,.7)'; g.lineWidth = 2; spiral(g, w / 2, h / 2, 150, 6); for (let i = 0; i < 20; i++) { const a = r() * 6.28, d = 30 + r() * 110; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d); g.lineTo(w / 2 + Math.cos(a) * (d + 25), h / 2 + Math.sin(a) * (d + 25)); g.stroke(); } g.strokeRect(12, 12, w - 24, h - 24); text(g, 'FIG. VII', 70, h - 36, 20, { font: 'serif', color: '#c8dcf0' }); age(g, w, h, r, 0.8); });
  s.pic('blot', 256, 320, (g, w, h, r) => { paper(g, w, h, r, '#d0c8b4'); g.fillStyle = 'rgba(20,18,16,.85)'; for (let i = 0; i < 26; i++) { const x = r() * 70, y = 70 + r() * 180, q = 6 + r() * 22; for (const sg of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sg * x, y, q, q * 0.7, sg * i, 0, 7); g.fill(); } } });
  s.pic('notes', 256, 320, (g, w, h, r) => { paper(g, w, h, r); text(g, 'Trial 41', 20, 30, 28, { font: 'hand', align: 'left', color: '#27305a' }); for (let i = 0; i < 9; i++) hand(g, 20, 70 + i * 22, 150 + r() * 60, r); g.strokeStyle = '#27305a'; spiral(g, 190, 270, 34, 4); });
  s.pic('cert', 256, 200, ART.typed('CERTIFICATE', { stamp: 'SEALED' }));
  s.pic('gauge', 128, 128, (g, w) => { g.fillStyle = '#cfc6aa'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = 2.4 + i * 0.46; g.beginPath(); g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); g.stroke(); } g.strokeStyle = '#a02010'; g.beginPath(); g.moveTo(64, 64); g.lineTo(96, 36); g.stroke(); });
  s.pic('beyond', 256, 384, (g, w, h) => { vgrad(g, 0, 0, w, h, '#0c1214', '#2a3a40', '#10181a'); blob(g, w / 2, h * 0.3, 120, 'rgba(180,210,230,.8)'); g.fillStyle = 'rgba(5,8,10,.7)'; for (let i = 0; i < 6; i++) g.fillRect(i * 46, 0, 8, h); }, 'glow');
  s.sheetOpts = { glow: { lit: 0.8 } };

  // ---------------------------------------------------------------- the consulting room
  const R = room(s, -X, Z0, X, Z1, { h: H, wall: WALL, floor: ['parquet', { color: 0x3a2c22, rough: 0.35 }], ceil: null, trim: DARK, dado: { h: 1.1, mat: ['paneling', { color: 0x2e2018 }], panels: 0.8 }, crown: false,
    gaps: { s: [{ at: 0, w: 1.9, h: 2.7, pass: true, cw: 0.18 }], n: [{ at: 0, w: 1.5, h: 2.9, bare: true }] } });
  s.lid(-X, Z0, X, Z1, H + 0.8);
  const glowPts = [];
  s.g(b => {
    // ceiling around an octagonal lantern
    const oct = (r, n = 8) => circle(r, n, 0, MZ).map(p => { const a = Math.atan2(p[1] - MZ, p[0]) + Math.PI / 8; return [Math.cos(a) * r, MZ + Math.sin(a) * r]; });
    const O = oct(2.3), I = oct(1.5);
    b.use(['plaster', { color: 0x4a544c }]); b.prism(rect(X * 2, Z1 - Z0, 0, (Z0 + Z1) / 2), 0.1, H, { holes: [O] });
    for (let i = 0; i < 8; i++) {
      const a = O[i], c = O[(i + 1) % 8], d = I[(i + 1) % 8], e = I[i];
      b.use(DARK); b.grid(1, 1, (u, v) => { const p = u ? c : a, q = u ? d : e; return [p[0] + (q[0] - p[0]) * v, H + v * 0.6, p[1] + (q[1] - p[1]) * v, 0.7]; }, { two: true });
      b.use(GILT); b.beam([a[0], H, a[1]], [e[0], H + 0.6, e[1]], 0.06); b.beam([a[0], H - 0.02, a[1]], [c[0], H - 0.02, c[1]], 0.1);
      b.use(DARK); b.beam([e[0], H + 0.6, e[1]], [e[0] * 0.25, H + 0.75, MZ + (e[1] - MZ) * 0.25], 0.05);
      const m = [(e[0] + d[0]) / 2, (e[1] + d[1]) / 2]; b.beam([m[0], H + 0.6, m[1]], [m[0] * 0.25, H + 0.75, MZ + (m[1] - MZ) * 0.25], 0.035);
      b.beam([e[0], H + 0.6, e[1]], [d[0], H + 0.6, d[1]], 0.07);
    }
    b.use(DARK); b.ring(0, H + 0.68, MZ, 0.9, 0.03, { up: true, seg: 32 }); b.cyl(0, H + 0.7, MZ, 0.4, 0.08, { seg: 16 });
    const uv = b.pic('sky'); b.disc(0, H + 0.85, MZ, 1.9, { up: true, back: true, uv, seg: 24 });
    // beams fanning from the lantern
    b.use(DARK); for (const p of O) { const dx = p[0], dz = p[1] - MZ, t = Math.min(X / Math.abs(dx), (dz > 0 ? Z1 - MZ : MZ - Z0) / Math.abs(dz)); b.beam([p[0], H - 0.08, p[1]], [dx * t, H - 0.08, MZ + dz * t], 0.16, 0.16); }
    // battered piers
    for (const [x, z] of PIERS) {
      const yaw = Math.atan2(-x, MZ - z);
      b.at(x, 0, z, yaw, () => {
        b.use(STONE);
        b.at(0, 0, 0, -Math.PI / 2, () => b.extrude([[-0.9, 0], [0.5, 0], [0.5, 0.5], [0.1, 1.3], [0.0, 1.5], [-0.15, H], [-0.9, H]], 0.9, 0, 0, -0.45));
        b.box(0, 1.5, 0.0, 1.0, 0.14, 0.5); b.box(0, 3.3, -0.1, 1.05, 0.2, 0.5); b.box(0, H - 0.4, 0.0, 1.2, 0.4, 0.7);
        if (b.level) for (let i = 0; i < 3; i++) if (i !== 1) b.box((i - 1) * 0.3, 1.7, -0.03, 0.08, 1.5, 0.1, { rx: -0.05 });
        b.use(GILT); b.turn(0, 2.75, -0.08, [[0.14, 0], [0.14, 0.08], [0.11, 0.1]], { seg: 16 });
        b.glow(WARM, 2.6); b.ball(0, 2.75, -0.01, 0.11, { sz: 0.6, seg: 12 });
      });
    }
    // inlay around the table
    b.use('marble', { color: 0x1c2422, rough: 0.25, seam: false }); b.disc(0, 0.004, MZ, 2.0, { up: true, seg: 48 });
    b.use(GILT); b.ring(0, 0, MZ, 2.0, 0.02, { up: true, seg: 64, m: 4 }); b.ring(0, 0, MZ, 1.5, 0.012, { up: true, seg: 48, m: 4 });
  });
  for (const [x, z] of PIERS) {
    s.solid(x, 0, z, 1.0, H, 1.0, { yaw: Math.atan2(-x, MZ - z) });
    const yaw = Math.atan2(-x, MZ - z), p = [x + Math.sin(yaw) * 0.1, 2.75, z + Math.cos(yaw) * 0.1];
    glowPts.push([...p, 0.6, WARM, 0.6]); s.light(x + Math.sin(yaw) * 0.5, 2.7, z + Math.cos(yaw) * 0.5, 2.6, WARM, 5);
  }

  // the far archway and the dim room beyond
  R.n.on(0, b => {
    b.use(STONE); spandrel(b, 0, 1.45, 1.5, 2.9, archway(1.498, 2.898, 0.4, 12, 0, 0.001), 0.3);
    for (let i = 0; i < 3; i++) b.extrude(archway(1.8 + i * 0.4, 3.05 + i * 0.2, 0.5 + i * 0.1, 12), 0.3 - i * 0.1, 0, 0, 0, { holes: [archway(1.5 + i * 0.4 - (i ? 0.1 : 0), 2.9 + i * 0.2 - (i ? 0.05 : 0), 0.4 + i * 0.1, 12, 0, 0.002)], k: 1 - i * 0.12 });
    b.use(['plaster', { color: 0x1a2224 }]); b.at(0, 0, -0.3, 0, () => reveal(b, 0, 0, 3, 3.4, 3));
    b.card('beyond', 0, 1.7, -3.25, 2.6, 3.4, { k: 0.7 });
    for (const q of [-1, 1]) { b.use(GILT); b.box(q * 1.45, 1.5, 0.05, 0.12, 0.7, 0.1); b.glow(WARM, 2); b.box(q * 1.45, 1.58, 0.1, 0.06, 0.54, 0.03); }
  });
  s.light(0, 2.4, Z0 - 1.5, 8, COLD, 6);

  // ---------------------------------------------------------------- the maze
  s.solid(0, 0, MZ, 1.8, TOP, 1.8, { cam: false }); s.solid(0, 0, MZ, 1.8, TOP, 1.8, { cam: false, yaw: Math.PI / 4 });
  s.g(b => b.at(0, 0, MZ, 0, () => {
    b.use(DARK);
    b.lathe(0, 0, 0, [[1.0, 0], [1.0, 0.08], [0.94, 0.12], [0.96, 0.3], [1.04, TOP - 0.12], [1.1, TOP - 0.08], [1.12, TOP], [1.1, TOP + 0.1], [1.0, TOP + 0.1], [0.98, TOP + 0.08], [0.98, TOP - 0.02], [0, TOP - 0.02]], { seg: b.seg(64, 24) });
    b.use(GILT); b.ring(0, TOP + 0.1, 0, 1.05, 0.015, { up: true, seg: 64, m: 4 }); b.ring(0, 0.3, 0, 0.965, 0.015, { up: true, seg: 48, m: 4 }); b.ring(0, TOP - 0.14, 0, 1.04, 0.015, { up: true, seg: 48, m: 4 });
    if (b.level) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.at(Math.sin(a) * 1.0, 0.3, Math.cos(a) * 1.0, a, () => { b.use(DARK); b.box(0, 0, -0.01, 0.05, 0.46, 0.06, { rx: 0.17 }); if (i % 2) { b.use(GILT); b.ball(0, 0.25, 0.07, 0.025, { seg: 8 }); } }); }
    b.shadeAt(0, 0, 0, 3, 3);
  }));
  k.thing('maze', { at: [0, TOP - 0.02, MZ], lift: 0.1, size: 0.9 }, t => t.draw(maze(s, MR, 5)));
  s.spot(0.3, H + 0.5, MZ + 0.3, [0, TOP, MZ - 0.2], 70, COLD, 0.36, { shadow: true, priority: 3, penumbra: 0.5, vol: 0.5, haze: 0.4 });
  s.hook(c => { const m = cones(c, [[[0, H + 0.6, MZ], [0, 0, MZ], 1.1, 1.7, COLD, 1]], { k: 0.03 }); let v = 1; return { update(dt, t) { m.update(dt, t); v += ((c.game.task?.b.k === 'maze' ? 0 : 1) - v) * Math.min(1, dt * 4); m.set(v); } }; }, 1);
  // soft light for the two faces
  s.light(1.2, 2.4, MZ - 0.2, 6, 0xd8e4e8, 5.5, { haze: 0.1 }); s.light(-0.8, 2.3, MZ + 0.6, 5, 0xe8dcc8, 5.5, { haze: 0.1 });
  s.emit('motes', 0, 2.4, MZ, [2.5, 3, 2.5], { rate: 1 });

  // ---------------------------------------------------------------- workbench and cages
  s.solid(X - 0.45, 0, -0.6, 0.8, 0.9, 2.6, { cam: false });
  s.g(b => b.at(X - 0.45, 0, -0.6, W, () => {
    b.use(['steel', { color: 0x6a6e6c }]); b.box(0, 0.86, 0, 2.6, 0.04, 0.8);
    for (const i of [-1.25, 1.25]) for (const j of [-0.35, 0.35]) b.box(i, 0, j, 0.04, 0.86, 0.04);
    b.box(0, 0.25, 0, 2.5, 0.02, 0.7);
    // an instrument in a wooden case
    b.at(-0.7, 0.9, -0.1, 0.2, () => {
      b.use(WOOD); b.at(0, 0, 0, Math.PI / 2, () => b.extrude([[-0.2, 0], [0.2, 0], [0.2, 0.12], [-0.05, 0.32], [-0.2, 0.32]], 0.5, 0, 0, -0.25));
      b.at(0, 0.225, 0.075, 0, () => { for (const q of [-0.12, 0.12]) { b.use(GILT); b.ring(q, 0.03, 0.005, 0.07, 0.01); const uv = b.pic('gauge'); b.disc(q, 0.03, 0.006, 0.068, { uv }); } b.use('rubber'); for (let i = 0; i < 4; i++) b.turn(-0.15 + i * 0.1, -0.1, 0, [[0.02, 0], [0.018, 0.03], [0, 0.03]], { seg: 8 }); b.glow(0xff8030, 3); b.ball(0, 0.03, 0.01, 0.012, { seg: 6 }); }, -0.9);
    });
    b.at(0.1, 0.9, -0.25, 0.3, () => b.at(0, 0, 0, 0, () => deskLamp(b, { mat: ['steel', { color: 0x8a8e8c }], glow: 0xe8f0ff }), 0, 0, 1.3));
    b.lie('notes', 0.2, 0.903, 0.12, 0.24, 0.3, 0.2); b.lie('notes', 0.45, 0.905, 0.05, 0.24, 0.3, -0.3); stack(b, 0.55, 0.9, -0.2, 4);
    // rack of tubes
    b.use(WOOD); b.box(1.0, 0.9, 0.15, 0.3, 0.02, 0.08); b.box(1.0, 1.0, 0.15, 0.3, 0.015, 0.08); for (const q of [-0.14, 0.14]) b.box(1.0 + q, 0.9, 0.15, 0.015, 0.12, 0.08);
    for (let i = 0; i < 6; i++) { b.glow(i % 3 ? 0xc8a040 : 0x60c0a0, 0.6); b.cyl(0.9 + i * 0.04, 0.92, 0.15, 0.011, 0.08 + (i % 3) * 0.02, { seg: 6 }); }
    b.use('rubber'); b.tube([[-0.7, 1.0, -0.3], [-0.5, 0.91, -0.38], [0.3, 0.91, -0.38], [0.8, 0.5, -0.42], [0.9, 0.01, -0.4]], 0.008);
    for (let i = 0; i < 3; i++) { C.matte(b, 0x5a5040); b.box(-0.8 + i * 0.7, 0.27, 0, 0.5, 0.25, 0.4); }
    // shelves of jars and files above
    for (let j = 0; j < 3; j++) {
      const y = 1.75 + j * 0.45; b.use(DARK); b.box(0, y - 0.03, -0.28, 2.6, 0.03, 0.3);
      books(b, -1.25, -0.1 + j * 0.3, y, -0.28, { h: 0.32, cols: [0x6a5a40, 0x4a3a2a, 0x7a6a50, 0x3a3a34] });
      for (let x = 0.1 + j * 0.3; x < 1.2; x += 0.2) { if (b.level) { C.gloss(b, [0x5a6a40, 0x6a5020, 0x3a5050][Math.round(x * 10) % 3]); b.cyl(x, y, -0.28, 0.06, 0.18, { seg: 10 }); b.use(GILT); b.cyl(x, y + 0.18, -0.28, 0.062, 0.025, { seg: 10 }); } }
    }
  }));
  s.spot(X - 0.6, 1.6, -0.4, [X - 0.4, 0.9, -0.3], 6, 0xe0ecff, 0.8, { penumbra: 0.6, range: 4 });
  s.light(X - 1.3, 2.0, -0.6, 2.5, 0xc8dce8, 4);
  s.put('glassware', X - 0.45, 0.9, 0.35, W, { variant: 'poor', s: 0.6 });

  // cages of rats
  s.solid(-X + 0.4, 0, 2.6, 0.7, 1.5, 1.8, { cam: false });
  s.g(b => b.at(-X + 0.4, 0, 2.6, E, () => {
    b.use(DARK); b.box(0, 0, 0, 1.8, 0.8, 0.65); b.at(0, 0, 0.325, 0, () => panels(b, -0.9, 0.9, 0.1, 0.75, 0.6));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.at((i - 1) * 0.58, 0.8 + j * 0.4, 0, 0, () => cage(b, i * 2 + j));
  }));
  s.light(-X + 1.2, 2.0, 2.6, 2.5, WARM, 4);

  // bookcases and desk on the west side
  for (const z of [-1.6, -0.5, 0.6]) s.prop('bookshelf', -X + 0.2, z, E, { variant: 'grand', sc: [1.08, 1.3, 1] });
  s.solid(-X + 0.2, 0, -0.5, 0.4, 2.6, 3.4);
  R.w.on(-0.5, b => { b.use(DARK); b.box(0, 2.6, 0.2, 3.5, 0.12, 0.42); b.mould(PR.crown(0.14, 0.1), -1.75, 1.75, 2.86, 0.41); b.use(GILT); b.rod([-1.7, 2.45, 0.45], [1.7, 2.45, 0.45], 0.015); });
  s.g(b => b.at(-X + 0.75, 0, 0.3, E, () => { b.use(WOOD); for (const q of [-0.2, 0.2]) b.beam([q, 0, 0.15], [q, 2.5, -0.3], 0.04); for (let i = 1; i < 9; i++) b.rod([-0.2, i * 0.28, 0.15 - i * 0.28 * 0.18], [0.2, i * 0.28, 0.15 - i * 0.28 * 0.18], 0.014, { seg: 6 }); }));
  // the analyst's couch
  s.solid(X - 0.6, 0, 2.7, 0.9, 0.8, 2.0, { cam: false });
  s.g(b => b.at(X - 0.6, 0, 2.7, 0, () => couch(b)));
  s.prop('armchair', X - 1.7, 3.7, -2.2, { variant: 'grand', color: 0x2e3a30 });
  s.prop('lampFloor', X - 0.4, 4.1, 0, { variant: 'grand' }); s.light(X - 0.7, 1.6, 3.8, 4, WARM, 5);
  s.prop('rug', X - 1.3, 2.7, E, { variant: 'grand', color: 0x4a3a2a });
  R.e.on(2.7, b => { framed(b, 'chart', -0.4, 2.1, 0.7, 0.93, { mat: DARK }); framed(b, 'blot', 0.5, 2.2, 0.45, 0.56, { mat: DARK }); framed(b, 'cert', 0.5, 1.6, 0.4, 0.31, { mat: GILT, gilt: true, fw: 0.03 }); });
  R.w.on(2.6, b => framed(b, 'plan', 0, 2.4, 0.9, 0.9, { mat: DARK }));
  for (const q of [-1, 1]) { s.prop('filing', q * 2.0, Z0 + 0.35, S, { variant: 'grand' }); s.prop('cabinet', q * 2.4, Z1 - 0.25, N, { variant: 'grand' }); }
  s.puts([['files', 2.0, 1.35, Z0 + 0.35, 0.2], ['books', -2.0, 1.35, Z0 + 0.35, 0.4, 'grand'], ['vase', 2.6, 1.8, Z1 - 0.25, 0, 'empty']]);
  s.bit('bookpile', -X + 0.7, 0, -1.9, 0.3); s.bit('folders', 1.5, 0, Z0 + 0.4, 0.2); s.bit('filebox', -1.5, 0, Z0 + 0.4);

  // ---------------------------------------------------------------- the waiting hall
  const [h0, h1] = OFFICE.hall, HX = 1.7, HH = 3.4;
  const hall = room(s, -HX, h0, HX, h1, { h: HH, wall: ['plaster', { color: 0x4a5a50, grime: 1.2 }], floor: ['terrazzo', { color: 0x4e4a40, rough: 0.25 }], ceil: ['plaster', { color: 0x5a5e54 }], trim: WOOD,
    dado: { h: 1.2, mat: ['paneling', { color: 0x3a2418 }], panels: 0.7 }, gaps: { n: [{ at: 0, w: 1.9, h: 2.7, pass: true, bare: true }], s: [{ at: 0, w: 1.1, h: 2.4, pass: true, cw: 0.16 }] } });
  hall.n.on(0, b => { b.use(WOOD); b.frame(PR.casing(0.18, 0.05), 0, 1.35, 0, 1.9, 2.7, { open: true }); b.mould(PR.crown(0.15, 0.12), -1.2, 1.2, 3.05); });
  room(s, -4, h1 + 0.2, 4, h1 + 3.4, { h: HH, wall: ['plaster', { color: 0x2e4440, grime: 1.3 }], floor: ['terrazzo', { color: 0x3a3c38, rough: 0.3 }], ceil: ['plaster', { color: 0x3a4440 }], trim: WOOD, dado: { h: 1.2, mat: ['plaster', { color: 0x22302e }] }, gaps: { n: [{ at: 0, w: 1.1, h: 2.4, pass: true, cw: 0.18 }] } });
  k.ceil = H;
  s.g(b => {
    b.use(WOOD); b.box(0, 0, Z1 + 0.1, 1.9, 0.015, 0.24, { bev: 0 }); b.box(0, 0, h1 + 0.1, 1.1, 0.015, 0.24, { bev: 0 });
    // coffers down the hall
    b.use(['plaster', { color: 0x565a50 }]); for (let z = h0 + 0.8; z < h1; z += 1.2) b.box(0, HH - 0.12, z, HX * 2, 0.12, 0.14, { skip: 'tlr' }); for (const q of [-0.6, 0.6]) b.box(q, HH - 0.1, (h0 + h1) / 2, 0.12, 0.1, h1 - h0, { skip: 't' });
    b.use('marble', { color: 0x24282a, rough: 0.2, seam: false }); for (const q of [-1, 1]) b.flat(q * (HX - 0.2), 0.003, (h0 + h1) / 2, 0.4, h1 - h0);
    for (let z = h0 + 1.4; z < h1 - 0.5; z += 2.2) for (const q of [-1, 1]) b.at(q * HX, 0, z, -q * Math.PI / 2, () => fan(b, 2.2));
    b.at(0, 0, h1 + 0.2, 0, () => { for (const q of [-1.5, 1.5]) b.at(q, 0, 0, 0, () => fan(b, 2.2, 1.5)); });
    b.at(0, 0, h1 + 3.4, N, () => { for (const q of [-2.5, 2.5]) b.at(q, 0, 0, 0, () => door(b, { mat: DARK })); });
  });
  for (let z = h0 + 1.4; z < h1 - 0.5; z += 2.2) { s.light(0, 2.5, z, 3.4, 0xe8dcc0, 5.5); for (const q of [-1, 1]) glowPts.push([q * (HX - 0.12), 2.35, z, 0.5, 0xe8e0c8, 0.5]); }
  for (const q of [-1.5, 1.5]) { s.light(q, 2.4, h1 + 0.7, 3, 0xc8dce8, 5); glowPts.push([q, 2.4, h1 + 0.4, 0.7, 0xc8dce8, 0.5]); }
  for (const z of [7.2, 11.6]) for (const q of [-1, 1]) for (const d of [-0.5, 0.5]) s.prop('armchair', q * (HX - 0.45), z + d, -q * Math.PI / 2, { variant: 'plain', color: 0x2e2420, s: 0.9, lo: z > 10 && q > 0 ? 1 : 0 });
  hall.w.on(9.4, b => framed(b, 'cert', 0, 1.8, 0.5, 0.39, { mat: GILT, gilt: true }));
  hall.e.on(9.4, b => framed(b, 'chart', 0, 1.85, 0.5, 0.66, { mat: WOOD }));
  s.prop('coatRack', HX - 0.35, h1 - 0.5, 0, { variant: 'grand' }); s.prop('plant', -HX + 0.4, h0 + 0.5, 0, { variant: 'plain' });

  // doors
  const glazed = (b, w, h, pic, hand) => {
    const P = pane(w - 0.26, 1.15, 1.0);
    b.use(WOOD); b.extrude(rect(w, h, 0, h / 2), 0.05, 0, 0, -0.025, { holes: [P] });
    for (const sg of [1, -1]) b.at(0, 0, 0, sg > 0 ? 0 : Math.PI, () => {
      b.use(WOOD); b.tube([...P, P[0]].map(p => [p[0], p[1], 0.03]), 0.02, { hard: true, seg: 5 });
      for (const q of [-1, 1]) b.box(q * w * 0.2, 0.2, 0.03, w * 0.28, 0.65, 0.015, { bev: 0.01 });
      b.use(GILT); b.ball(sg * hand * (w / 2 - 0.07), 1.0, 0.06, 0.03, { seg: 8 });
      const uv = b.pic(pic); b.extrude(P, 0.002, 0, 0, 0.004, { uv, noback: true });
    });
  };
  k.thing('entry', { at: [-0.54, 0, h1 + 0.1], size: 0.8, lift: 1.2 }, t => t.draw(s.piece(b => b.at(0.54, 0, 0, 0, () => glazed(b, 1.08, 2.38, 'name', 1)), { then: (g, c) => { let v = 0, auto = 0; return { set: x => { v = x; }, update(dt) { const p = c.game.me?.p; if (p && p[2] < h1 + 1.5) { if (!auto && !c.game.fast) c.game.sfx?.('creak', [0, 1, h1], 0.6); auto = Math.min(1, auto + dt * 1.2); } const u = Math.max(v, auto * auto * (3 - 2 * auto)); g.rotation.y = u * 1.6; } }; } })));
  k.thing('doors', { at: [0, 0, Z1 + 0.1], v: 0.25, size: 1, lift: 1.3 }, t => t.draw(async c => {
    const G = [];
    for (const q of [-1, 1]) await s.piece(b => b.at(-q * 0.47, 0, 0, 0, () => glazed(b, 0.94, 2.68, 'frost', -q)), { at: [q * 0.94, 0, 0], then: g => { G.push([g, q]); } })(c);
    return { set: v => { for (const [g, q] of G) g.rotation.y = -q * v * 1.5; } };
  }));
  s.hook(c => { halos(c, glowPts, { k: 0.1 }); }, 1);
  for (const [x, z] of [[0.3, 9], [-0.4, 12]]) s.decal('scuff', x, 0.006, z, 1.5);
  hall.e.decal('leak', 10.5, 2.8, 1.2); R.n.decal('stain', -2.4, 3.4, 1.6);

  // ---------------------------------------------------------------- marks and shots
  s.marks([['start', 0.1, OFFICE.door + 0.5, N], ['enter', 0, 3.4, N], ['doc', ...OFFICE.doc, S], ['guest', ...OFFICE.guest, N + 0.45], ['near', ...OFFICE.near, N + 0.15], ['desk', X - 1.3, -0.6, E], ['shelf', -X + 1.1, -1.2, W], ['couch', X - 0.6, 2.7, N]]);
  k.shot('maze', [0, TOP + 2.5, MZ + 0.75], [0, TOP, MZ], { fov: 46, ap: 0.1 });
  k.shot('wide', [2.6, 2.6, 3.6], [-0.3, 1.2, MZ - 1], { fov: 55, to: [2.3, 2.4, 3.2], dur: 8 });
  k.bounds = [-4, 0, Z0, 4, H, h1 + 3.4];
  s.inherit();
});
const PIERS = [[-3.3, -3.6], [3.3, -3.6], [-3.3, 1.55], [3.3, 1.3]];

// A fan of frosted glass on the wall.
function fan(b, y, sc = 1) {
  b.at(0, y, 0, 0, () => {
    b.use(GILT); b.box(0, -0.04, 0.04, 0.08, 0.06, 0.08);
    b.glow(0xe4e4d4, 1.8); b.grid(b.level > 1 ? 12 : 6, 2, (u, v) => { const a = (u - 0.5) * 2.6, r = 0.03 + v * 0.13, f = Math.round(u * 12) % 2; return [Math.sin(a) * r, v * 0.3 + (v > 0.9 ? -Math.abs(u - 0.5) * 0.08 : 0), 0.02 + Math.cos(a) * r, f ? 0.8 : 1]; }, { two: true });
  }, 0, 0, sc);
}
function cage(b, i) {
  const r = rng(90 + i);
  b.use(['steel', { color: 0x6a6e6c }]); b.box(0, 0, 0, 0.52, 0.06, 0.45);
  const n = b.level > 1 ? 12 : 6;
  for (let j = 0; j <= n; j++) { const x = -0.25 + j / n * 0.5; b.box(x, 0.06, 0.21, 0.006, 0.28, 0.006, { bev: 0 }); b.box(x, 0.34, 0, 0.006, 0.006, 0.42, { bev: 0 }); if (j % 2 === 0) b.box(x, 0.06, -0.21, 0.006, 0.28, 0.006, { bev: 0 }); }
  for (const q of [-0.25, 0.25]) { b.box(q, 0.34, 0, 0.01, 0.01, 0.43, { bev: 0 }); for (let j = 1; j < 6; j++) b.box(q, 0.06, -0.21 + j * 0.07, 0.006, 0.28, 0.006, { bev: 0 }); }
  C.matte(b, 0x8a7a50); b.box(0, 0.06, 0, 0.48, 0.015, 0.4, { bev: 0 });
  if (i !== 3) b.at((r() - 0.5) * 0.2, 0.075, (r() - 0.5) * 0.15, r() * 6, () => rat(b), 0, 0, 1.2);
}
function rat(b) {
  b.use('fabric', { color: 0x6a5040 });
  b.push(0, 0.022, 0, 0, Math.PI / 2);
  b.lathe(0, 0, 0, [[0.004, -0.05], [0.018, -0.04], [0.024, -0.015], [0.022, 0.01], [0.016, 0.03], [0.012, 0.045], [0.004, 0.062], [0, 0.064]], { seg: 10 });
  b.pop();
  C.wax(b, 0xb08078);
  for (const q of [-1, 1]) b.ball(q * 0.012, 0.04, 0.03, 0.008, { sz: 0.4, seg: 6 });
  b.tube([[0, 0.015, -0.048], [0.01, 0.006, -0.09], [-0.01, 0.004, -0.13], [0.005, 0.004, -0.16]], 0.004, { r1: 0.001, n: 8, seg: 4 });
  b.use('rubber'); for (const q of [-1, 1]) b.ball(q * 0.01, 0.03, 0.045, 0.003, { seg: 4 });
}
function couch(b) {
  b.use(DARK); b.box(0, 0.2, 0, 0.8, 0.1, 1.95); for (const i of [-0.35, 0.35]) for (const j of [-0.9, 0.9]) b.lathe(i, 0, j, [[0.02, 0], [0.04, 0.1], [0.03, 0.2]], { seg: 8 });
  b.use('leather', { color: 0x3a2418 });
  b.box(0, 0.3, 0.15, 0.78, 0.16, 1.6, { bev: 0.05 });
  b.at(0, 0.36, -0.6, 0, () => { b.box(0, 0, -0.25, 0.78, 0.16, 0.6, { bev: 0.05 }); b.rod([-0.4, 0.2, -0.5], [0.4, 0.2, -0.5], 0.11, { seg: 12 }); }, 0.6);
  b.box(0.36, 0.3, -0.2, 0.1, 0.45, 1.3, { bev: 0.04 });
  C.cloth(b, 0x5a4a30); b.box(0, 0.46, 0.6, 0.82, 0.03, 0.5, { bev: 0.01 });
  b.shadeAt(0, 0, 0, 1.3, 2.5);
}

// Rings of pale wall that turn on hidden gears, and the rat that runs them.
const maze = (s, R, rings) => async c => {
  const step = R / (rings + 1), wh = 0.085, th = 0.014, gap = 0.42;
  const wall = ['plaster', { color: 0x9aa898, grime: 0.2 }], edge = ['woodDark', { color: 0x1e1a16 }];
  const band = (b, r, a0, a1) => {
    const n = Math.max(4, Math.ceil((a1 - a0) / 6.283 * (b.level > 1 ? 72 : 36))), P = (a, rr) => [Math.sin(a) * rr, Math.cos(a) * rr];
    const out = [], inn = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push(P(a, r + th / 2)); inn.push(P(a, r - th / 2)); }
    b.use(wall); b.prism([...out, ...inn.reverse()], wh, 0, { ks: 0.85 });
    b.use(edge); b.prism([...out, ...inn], 0.008, wh);
  };
  const post = (b, r, a, len) => b.at(Math.sin(a) * r, 0, Math.cos(a) * r, a, () => { b.use(wall); b.box(0, 0, len / 2, th, wh, len, { bev: 0 }); b.use(edge); b.box(0, wh, len / 2, th, 0.008, len, { bev: 0 }); });
  await s.piece(b => {
    b.use(['plaster', { color: 0x6e8070, grime: 0.2 }]); b.disc(0, 0.004, 0, R + 0.03, { up: true, seg: 64 });
    band(b, R, 0, 6.2832);
    b.use('rubber'); b.disc(0, 0.008, 0, step * 0.55, { up: true, seg: 20 });
    b.use(GILT); b.ring(0, 0.01, 0, step * 0.57, 0.008, { up: true, seg: 24 });
  }, { shadow: false })(c);
  const W8 = [], r = rng(5);
  for (let i = 0; i < rings; i++) {
    const rad = R - (i + 1) * step;
    await s.piece(b => {
      band(b, rad, gap / 2, 6.2832 - gap / 2);
      // blind turnings that stop short of the next wall
      for (let j = 0; j < 4 - (i >> 1); j++) post(b, rad, 0.9 + j * 1.3 + r() * 0.5, step * 0.4);
      b.use(GILT); for (const q of [-1, 1]) b.cyl(Math.sin(q * gap / 2) * rad, 0, Math.cos(q * gap / 2) * rad, 0.013, wh + 0.02, { seg: 6 });
    }, { then: g => { g.rotation.y = i * 2.2 + 0.6; W8[i] = g; } })(c);
  }
  let mouse; await s.piece(rat, { shadow: false, then: g => { mouse = g; g.scale.setScalar(1.7); } })(c);
  let glow; await s.piece(b => { b.glow(0x9fe0a0, 2.5); b.ring(0, 0.012, 0, 0.05, 0.006, { up: true, seg: 16, m: 4 }); }, { then: g => { glow = g; g.visible = false; } })(c);
  let a = 0.5, dir = 1, idle = 0;
  return { update(dt, t) {
    const m = c.thing?.maze;
    let ring, ang;
    if (m) {
      m.gaps.forEach((g, i) => { if (W8[i]) W8[i].rotation.y = g.a; });
      const d = wrap(m.a - a); if (Math.abs(d) > 1e-4) dir = Math.sign(d);
      a = m.a; ang = a; ring = m.rad;
      const g = m.gaps[m.ring]; glow.visible = !!g && !!m.open;
      if (g) { const rr = R - (m.ring + 1) * step; glow.position.set(Math.sin(g.a) * rr, 0, Math.cos(g.a) * rr); }
    } else {
      idle += dt * (0.4 + 0.6 * motion(c)); ang = 0.5 + Math.sin(idle * 0.5) * 1.6 + idle * 0.2; dir = Math.cos(idle * 0.5) * 0.8 + 0.2 > 0 ? 1 : -1; ring = 1;
      W8.forEach((g, i) => { if (i % 2) g.rotation.y += dt * 0.05 * (i === 1 ? 1 : -1); });
    }
    const rr = Math.max(0, R - (ring + 0.5) * step) * (ring > rings - 1 ? Math.max(0, rings - ring) : 1);
    mouse.visible = ring < rings - 0.15;
    mouse.position.set(Math.sin(ang) * rr, 0.006 + Math.abs(Math.sin(t * 18)) * 0.003, Math.cos(ang) * rr);
    const want = ang + dir * Math.PI / 2 + (m && Math.abs(m.rad - m.ring) > 0.1 ? dir * 1.4 : 0);
    mouse.rotation.y += wrap(want - mouse.rotation.y) * Math.min(1, dt * 12);
  } };
};
