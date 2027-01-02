// The Limbo Room: a low stage in blue smoke, hard lamps behind the band, little globes on the tables.
import { define, N, S, E, W, motion, wob, rot } from './set.js';
import { room, PR, C, door, sconce, bottle, tumbler, framed, coat, hat, vent, crate, panels, globe } from './arch.js';
import { ART, text, fill, vgrad, hgrad, blob, age, spiral, paper, lines } from './art.js';
import { cones, halos } from './pieces.js';
import { soften, arc, circle } from './geo.js';
import { rng, damp } from '../../core/util.js';

const WOOD = ['woodDark', { color: 0x2c1c14 }];
const GILT = ['brass', { color: 0x8a6c38 }];
const VELVET = ['velvet', { color: 0x4a0a10, sheen: 0.3 }];
const PLASTER = ['plaster', { color: 0x3a403e }];
const CHROME = ['chrome', { color: 0xb0b4b8 }];
const IRON = ['iron', { color: 0x2a2a2a }];
const COOL = 0xc4d8ff, WARM = 0xffc48a;
const TABLES = [[-4, -1.5], [0, -1], [4, -1.5], [-4.5, 2.5], [-0.5, 3], [3.5, 2.8]];
const Y = 0.6, H = 4.6, X = 8.4;

// Where the band stands. The staging shares these.
export const CLUB = { y: Y, stage: [0.3, -5.4], bass: [-1.45, -6.5, 0.5], piano: [-2.7, -5.7, -1.9], drums: [1.3, -7.0, -0.1], guitar: [2.3, -6.0, -0.6], wing: [10.9, -7.5], waitress: [10.5, -6.2] };

const look = { amb: [0.035, 0.05, 0.055], gnd: [0.02, 0.024, 0.02], envI: 0.18, haze: 0.9, vol: 1.1, fog: 0.01, fogCol: [0.008, 0.014, 0.016], lampCast: 0.3, lampCol: [1, 0.84, 0.62], coolCast: 0.3, coolCol: [0.78, 0.9, 1], tame: 0.3,
  meter: 0.009, exp: 1.5, bloom: 0.24, sat: 0.95, con: 1.16, olive: 0.4, rim: [0.1, 0.14, 0.18], rimL: 0.6, fill: [0.06, 0.065, 0.07], shadow: [0.9, 1.06, 1.06], mid: [0.98, 1.05, 0.96], high: [1.0, 1.02, 1.0], vig: 1.0 };

export default define({ look: 'club', lookOpts: look, env: { probe: [0, 1.8, 0] }, mats: ['velvet', 'woodDark', 'brass', 'parquet', 'plaster'] }, (s, k) => {
  // ---------------------------------------------------------------- pictures
  s.pic('sign', 1000, 220, ART.neon('Limbo Room', '#ff5a6e', { font: 'serif', style: 'italic', weight: 'bold', k: 0.66 }), 'add');
  s.pic('drum', 256, 256, (g, w, h, r) => { paper(g, w, h, r, '#a89e88', 0.6); g.fillStyle = '#1c2a3a'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.4, h * 0.22, -0.15, 0, 7); g.fill(); g.save(); g.translate(w / 2, h / 2); g.rotate(-0.15); text(g, 'Limbo', 0, -10, 52, { font: 'serif', style: 'italic', weight: 'bold', color: '#d8c898' }); text(g, 'FIVE', 0, 28, 22, { font: 'geo', weight: '600', color: '#d8c898' }); g.restore(); age(g, w, h, r, 1); });
  [['JAZZ', 'NIGHTLY AT ELEVEN', '#1e3448', '#cfc4a4', 1], ['SUPPER', 'DANCING TILL LATE', '#6a1a20', '#d0bca0', 3], ['TONIGHT', 'SONGS FOR THE LONELY', '#24403a', '#c8c0a8', 0], ['MAMBO', 'THE LIMBO FIVE', '#7a4a14', '#d4c4a0', 2]].forEach((a, i) => s.pic('ad' + i, 192, 288, ART.poster(...a)));
  s.pic('private', 256, 64, (g, w, h) => text(g, 'PRIVATE', w / 2, h / 2 + 2, 46, { font: 'serif', weight: 'bold', color: '#b89a58', max: 240 }), 'cut');
  s.pic('exit', 192, 72, ART.label('EXIT', { bg: '#200808', fg: '#ff5040', glow: '#ff3020', age: 0 }), 'glow');
  s.pic('notes', 256, 180, (g, w, h, r) => { paper(g, w, h, r, '#c8c0a8', 0.5); g.fillStyle = '#2a2a2a'; for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) g.fillRect(14, 20 + i * 32 + j * 4, w - 28, 1); for (let n = 0; n < 12; n++) { g.beginPath(); g.arc(24 + n * 18, 20 + i * 32 + r() * 16, 3, 0, 7); g.fill(); } } });
  s.pic('mural', 512, 320, mural);
  s.pic('backbar', 512, 192, (g, w, h, r) => {
    vgrad(g, 0, 0, w, h, '#18242a', '#5a7078', '#18242a');
    for (let j = 0; j < 3; j++) {
      const y = 60 + j * 60; vgrad(g, 0, y - 56, w, 56, 'rgba(10,16,20,.8)', 'rgba(190,220,230,.55)');
      for (let x = 6; x < w - 10; x += 11 + r() * 6) { const bh = 26 + r() * 18, c = r.pick(['#10181a', '#1e2a18', '#2a1c10', '#182028']); g.fillStyle = c; g.fillRect(x, y - bh * 0.65, 9, bh * 0.65); g.fillRect(x + 3, y - bh, 3, bh * 0.4); g.fillStyle = 'rgba(220,240,255,.35)'; g.fillRect(x + 1, y - bh * 0.6, 1.5, bh * 0.5); }
      g.fillStyle = '#d8ecf4'; g.fillRect(0, y, w, 3);
    }
  }, 'glow');
  s.pic('card', 512, 300, (g, w, h, r) => { paper(g, w, h, r, '#cfc8b4', 0.5); text(g, 'Daniel P. Schreber, M.D.', w / 2, 110, 40, { font: 'serif', color: '#1e1c1a', max: 440 }); text(g, 'PSYCHIATRIST', w / 2, 160, 22, { font: 'geo', color: '#2a2824' }); text(g, '1106 South-East Drive', w / 2, 240, 18, { font: 'geo', color: '#2a2824' }); });
  s.pic('menu', 128, 180, (g, w, h, r) => { fill(g, w, h, '#3a1014'); g.strokeStyle = '#b89a58'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); text(g, 'Cocktails', w / 2, 60, 24, { style: 'italic', color: '#c8aa68' }); spiral(g, w / 2, 115, 26, 3); });
  s.pic('setlist', 160, 220, ART.note('1. Slow burn\n2. Mambo\n3. The eyes\n4. Last call'));
  s.sheetOpts = { add: { k: 2.0 }, glow: { lit: 0.9 } };

  // ---------------------------------------------------------------- shell
  const R = room(s, -X, -8, X, 8, { h: H, wall: ['damask', { color: 0x24343a, scale: 1.4 }], floor: ['parquet', { color: 0x3a2a20, rough: 0.28 }], ceil: ['plaster', { color: 0x2c3232 }], trim: WOOD,
    dado: { h: 1.25, mat: ['paneling', { color: 0x2a1c16 }], railMat: GILT }, crownMat: PLASTER, crownProf: PR.step(0.4, 0.35), n: { dado: null, wall: ['plaster', { color: 0x1c2020 }] },
    gaps: { e: [{ at: -4.0, w: 1.3, h: 2.5, pass: true, casing: GILT, cw: 0.14 }] } });
  const glowPts = [];
  s.g(b => {
    // a stepped well in the ceiling, edged with hidden light
    const cz = 1.6;
    b.use(PLASTER);
    for (let i = 0; i < 3; i++) {
      const rx = 6.2 - i * 0.8, rz = 4.6 - i * 0.7, y = H - 0.6 + i * 0.2, o = 0.8;
      b.span(-rx - o, y, cz - rz - o, rx + o, H, cz - rz, { skip: 't', k: 0.8 + i * 0.1 }); b.span(-rx - o, y, cz + rz, rx + o, H, cz + rz + o, { skip: 't', k: 0.8 + i * 0.1 });
      b.span(-rx - o, y, cz - rz, -rx, H, cz + rz, { skip: 'tfb', k: 0.8 + i * 0.1 }); b.span(rx, y, cz - rz, rx + o, H, cz + rz, { skip: 'tfb', k: 0.8 + i * 0.1 });
    }
    b.span(-X, H - 0.6, -3.8, -7, H, 8, { skip: 't' }); b.span(7, H - 0.6, -3.8, X, H, 8, { skip: 't' }); b.span(-7, H - 0.6, 7, 7, H, 8, { skip: 'tlr' });
    b.glow(0x7aa8c0, 0.35);
    b.box(0, H - 0.63, cz - 4.55, 12.3, 0.03, 0.04); b.box(0, H - 0.63, cz + 4.55, 12.3, 0.03, 0.04); b.box(-6.15, H - 0.63, cz, 0.04, 0.03, 9.1); b.box(6.15, H - 0.63, cz, 0.04, 0.03, 9.1);
    // a deco sunburst in the well
    b.use(GILT); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; b.box(Math.cos(a) * 1.6, H - 0.03, cz + Math.sin(a) * 1.6, 0.04, 0.03, i % 2 ? 1.2 : 2, { yaw: -a + Math.PI / 2 + 1e-3, bev: 0 }); }
    b.ring(0, H - 0.03, cz, 0.6, 0.04, { up: true });
    // the dance floor
    b.use('marble', { color: 0x1e2426, rough: 0.18, seam: false }); b.disc(0, 0.004, 1.0, 2.6, { up: true, seg: 56 });
    b.use(GILT); b.ring(0, 0.0, 1.0, 2.6, 0.025, { up: true, seg: 72, m: 4 }); b.ring(0, 0.0, 1.0, 2.45, 0.012, { up: true, seg: 72, m: 4 });
  });

  // ---------------------------------------------------------------- stage
  s.solid(0, 0, -6.1, 8.4, Y, 3.8, { cam: false });
  k.stairs(4.8, 0, -3.1, 1.2, 1.3, Y, N, null); s.solid(4.8, 0, -5.3, 1.2, Y, 1.8, { cam: false });
  const lip = arc(0, -4.3, 4.2, 0, Math.PI, 24, 0.5);
  s.g(b => {
    b.use('woodDark', { color: 0x2a1c14, rough: 0.3 });
    b.prism([[-4.2, -8], [4.2, -8], ...lip], Y, 0);
    b.box(4.8, 0, -5.3, 1.2, Y, 1.8);
    for (let i = 0; i < 3; i++) b.box(4.8, 0, -3.1 - (i + 0.5) * 1.3 / 3, 1.2, (i + 0.6) * Y / 3, 1.3 / 3);
    b.use(GILT); b.tube(lip.map(p => [p[0], Y - 0.03, p[1]]), 0.025, { n: 28 }); b.tube(lip.map(p => [p[0], 0.12, p[1]]), 0.015, { n: 28 });
    b.use(VELVET); b.grid(b.level > 1 ? 120 : 48, 1, (u, v) => { const a = u * Math.PI, f = Math.sin(u * 260); return [Math.cos(a) * (4.22 + f * 0.015), 0.14 + v * 0.4, -4.3 + Math.sin(a) * (0.52 + f * 0.015), 0.7 + f * 0.3]; }, { flip: true });
    // footlights
    for (let i = -5; i <= 5; i++) { const a = Math.PI / 2 + i * 0.24, x = Math.cos(a) * 4.05, z = -4.3 + Math.sin(a) * 0.42; b.use(IRON); b.ball(x, Y, z, 0.08, { lo: 0, seg: 8 }); b.glow(WARM, 2.5); b.ball(x, Y + 0.035, z - 0.06, 0.035, { seg: 6 }); }

    // proscenium of stepped deco fins
    b.use(PLASTER);
    for (const q of [-1, 1]) {
      const z = q > 0 ? -6.7 : -4.4;
      for (let i = 0; i < 4; i++) b.box(q * (4.3 + i * 0.2), 0, z - 0.1 + i * 0.06, 0.2, H, 0.5, { k: 0.7 + i * 0.1, skip: 'td' });
      b.with(GILT, () => { for (let i = 0; i < 3; i++) b.box(q * (4.3 + i * 0.2), 0.8, z + 0.16 + i * 0.06, 0.025, 2.8, 0.02, { bev: 0 }); });
    }
    b.box(-6.7, 0, -4.6, 3.4, H, 0.3, { skip: 'td' });
    b.box(6.7, 0, -6.9, 3.4, H, 0.3, { skip: 'td' });
    for (let i = 0; i < 3; i++) b.box(0, 3.95 + i * 0.18, -4.5 + i * 0.1, 8.8 + i * 0.4, H - 3.95 - i * 0.18, 0.3, { k: 0.7 + i * 0.12, skip: 't' });
    b.use(GILT); b.box(0, 4.0, -4.34, 8.6, 0.03, 0.03, { bev: 0 });
    // red velvet: the back cloth, tied legs and a swagged valance
    b.use(VELVET);
    b.drape(0, Y, -7.85, 8.6, H - Y, { folds: 34, depth: 0.09, nv: 4 });
    for (const q of [-1, 1]) {
      const z = q > 0 ? -6.3 : -4.75;
      b.drape(q * 3.75, Y, z, 0.95, q > 0 ? H - Y : 3.4, { side: q, tie: 0.38, depth: 0.07, folds: 7, nv: 10, two: true });
      b.at(q * 4.25, 0, q > 0 ? -7.2 : -6.3, -q * Math.PI / 2, () => b.drape(0, Y, 0, q > 0 ? 1.4 : 3.2, 3.6, { folds: q > 0 ? 6 : 14, depth: 0.07, nv: 2 }));
      b.with(GILT, () => b.ring(q * 4.0, Y + (q > 0 ? H - Y : 3.4) * 0.38, z + 0.03, 0.2, 0.025, { up: true, seg: 14 }));
    }
    for (let i = 0; i < 5; i++) {
      const cx = (i - 2) * 1.7;
      b.grid(b.level > 1 ? 16 : 8, b.level > 1 ? 10 : 4, (u, v) => { const sag = Math.sin(u * Math.PI), f = Math.sin(v * 18); return [cx + (u - 0.5) * 1.75, 4.0 - (1 - v) * (0.25 + sag * 0.4), -4.62 + f * 0.025 * sag + sag * 0.05, 0.65 + 0.35 * (f * 0.5 + 0.5)]; });
      b.with(GILT, () => { b.tube(Array.from({ length: 9 }, (_, j) => { const u = j / 8, sag = Math.sin(u * Math.PI); return [cx + (u - 0.5) * 1.75, 3.75 - sag * 0.4, -4.6 + sag * 0.05]; }), 0.018, { n: 12, seg: 4 }); b.cyl(cx + 0.85, 3.5, -4.58, 0.03, 0.14, { r2: 0.012, seg: 6 }); });
    }
    // murals either side of the stage
    b.at(-6.7, 0, -4.45, 0, () => { framed(b, 'mural', 0, 2.3, 2.6, 1.62, { mat: GILT, gilt: true, fw: 0.08 }); sconce(b, 0, 3.5, { kind: 'half', glow: WARM, k: 1.8 }); });
    b.at(6.75, 0, -6.75, 0, () => { for (let i = 0; i < 3; i++) framed(b, 'ad' + i, (i - 1) * 0.95, 1.9, 0.6, 0.9, { mat: GILT, fw: 0.03 }); });
  });
  s.solid(-6.6, 0, -6.2, 3.8, H, 3.7); s.solid(6.4, 0, -7.3, 4.2, H, 1.5); s.solid(4.6, 0, -6.7, 0.9, H, 0.6);
  s.light(-6.7, 3.6, -4.0, 3, WARM, 5);

  // ---------------------------------------------------------------- the band
  const [sx, sz] = CLUB.stage, [bx, bz, byaw] = CLUB.bass, [px, pz, pyaw] = CLUB.piano, [dx, dz, dyaw] = CLUB.drums, [gx, gz, gyaw] = CLUB.guitar;
  k.mark('stage', sx, sz, S, Y); k.mark('start', sx, sz, S, Y); k.mark('bass', bx, bz, byaw, Y); k.mark('piano', px, pz, pyaw, Y); k.mark('drums', dx, dz, dyaw, Y + 0.2); k.mark('guitar', gx, gz, gyaw, Y);
  s.g(b => {
    b.at(sx + 0.08, Y, sz + 0.3, 0, () => microphone(b));
    b.at(bx, Y, bz, byaw, () => b.at(0.45, 0, 0.55, 0.2, () => doubleBass(b), -0.14, 0.14, 0.95));
    b.at(px, Y, pz, pyaw, () => { b.at(0, 0, 0.72, Math.PI, () => upright(b)); b.use(WOOD); b.box(0, 0.4, -0.02, 0.7, 0.06, 0.36, { bev: 0.015 }); for (const q of [-0.3, 0.3]) for (const r of [-0.15, 0.12]) b.box(q, 0, r, 0.04, 0.4, 0.04); });
    b.at(dx, Y, dz, dyaw, () => { b.use(WOOD); b.box(0, 0, 0.2, 2.0, 0.2, 1.7); b.use(GILT); b.box(0, 0.17, 1.055, 2.0, 0.03, 0.02, { bev: 0 }); b.at(0, 0.2, 0, 0, () => drumKit(b)); });
    b.at(gx, Y, gz, gyaw, () => { b.at(0.0, 1.12, 0.36, 0.1, () => guitar(b), -0.15, -1.2); b.at(0.75, 0, -0.5, -0.3, () => amplifier(b)); });
    for (const [x, z, a] of [[-3.5, -4.9, 2.4], [3.3, -5.4, -2.4]]) b.at(x, Y, z, a, () => musicStand(b));
    b.use('rubber'); b.tube([[sx + 0.08, Y + 0.01, sz + 0.3], [0.6, Y + 0.01, -5.6], [0.2, Y + 0.01, -6.6], [-0.2, Y + 0.01, -7.7]], 0.008); b.tube([[gx + 0.3, Y + 0.01, gz + 0.2], [2.9, Y + 0.01, -5.6], [3.2, Y + 0.01, -6.2]], 0.008);
    b.lie('notes', -0.4, Y + 0.005, -7.3, 0.3, 0.22, 0.5);
  });
  s.solid(dx, Y, dz + 0.2, 2.0, 0.2, 1.7, { cam: false });
  { const [ox, oz] = rot(0, 0.75, pyaw); s.solid(px + ox, Y, pz + oz, 1.5, 1.2, 0.6, { yaw: pyaw, cam: false }); }

  // ---------------------------------------------------------------- stage light
  const cans = [[[-2.9, 3.5, -7.5], [-0.6, 0.8, -4.2]], [[-0.9, 3.7, -7.6], [-0.2, 0.6, -4.6]], [[1.9, 3.7, -7.6], [0.6, 0.8, -4.4]], [[3.5, 3.4, -7.3], [1.6, 0.7, -4.6]]];
  s.g(b => {
    b.use(IRON); b.rod([-4.2, 3.95, -7.5], [4.2, 3.95, -7.5], 0.03);
    for (const [a, t] of cans) {
      b.use(IRON); b.rod([a[0], 3.95, -7.5], a, 0.012);
      b.along(a, t, () => { b.use(IRON); b.lathe(0, -0.2, 0, [[0, 0], [0.1, 0], [0.13, 0.1], [0.14, 0.3], [0.15, 0.32], [0.12, 0.32]], { seg: 12 }); b.glow(COOL, 9); b.disc(0, 0.1, 0, 0.12, { up: true, seg: 14 }); });
    }
    // the front lamp on its bar
    b.use(IRON); b.rod([-2, H - 0.62, -2.1], [2.5, H - 0.62, -2.1], 0.03);
    b.along([1.6, 3.8, -2.2], [sx, 1.9, sz], () => { b.lathe(0, -0.2, 0, [[0, 0], [0.12, 0], [0.15, 0.3], [0.13, 0.32]], { seg: 12 }); b.glow(0xffe8d0, 5); b.disc(0, 0.11, 0, 0.13, { up: true }); });
  });
  const fwd = ([a, t], d) => { const v = t.map((c, i) => c - a[i]), l = Math.hypot(...v); return a.map((c, i) => c + v[i] / l * d); };
  s.spot(1.6, 3.75, -2.3, [sx, 1.9, sz], 45, 0xffe4cc, 0.26, { shadow: true, priority: 3, penumbra: 0.6, haze: 0.2, vol: 0.3, range: 10 });
  s.spot(...fwd(cans[1], 0.3), [sx, 1.8, sz], 40, COOL, 0.4, { priority: 2, haze: 0.4, penumbra: 0.5, cast: false, range: 10 });
  s.spot(...fwd(cans[2], 0.3), [sx + 0.3, 1.6, sz], 32, COOL, 0.45, { priority: 1, haze: 0.4, penumbra: 0.5, cast: false, range: 10 });
  s.spot(-3.6, 3.2, -3.2, [bx, 1.6, bz], 34, 0xe8d8c8, 0.35, { penumbra: 0.7, haze: 0.2 });
  s.spot(3.8, 3.2, -3.0, [gx - 0.4, 1.6, gz - 0.3], 30, 0xd8e0f0, 0.4, { penumbra: 0.7, haze: 0.2 });
  // a low wash up the velvet
  for (const x of [-2.4, 2.4]) s.spot(x, 0.9, -7.0, [x * 0.8, 3.5, -7.9], 9, 0xff4030, 0.7, { penumbra: 0.8, cast: false, haze: 0.2, range: 6 });
  s.shaft(fwd(cans[0], 0.15), cans[0][1], { radius: 1.0, radius0: 0.12, color: COOL, intensity: 0.9 });
  s.shaft(fwd(cans[3], 0.15), cans[3][1], { radius: 1.0, radius0: 0.12, color: COOL, intensity: 0.9 });
  s.hook(c => {
    const m = cones(c, [...cans.map((q, i) => [fwd(q, 0.12), fwd(q, 6.5), 0.12, 1.1, COOL, i === 0 || i === 3 ? 0.7 : 1.2])], { k: 0.045 });
    return m;
  }, 1);
  for (const q of cans) glowPts.push([...fwd(q, 0.15), 0.9, COOL, 1.6]);
  s.emit('haze', 0, 2.2, -5, [8, 3, 4], { rate: 0.5 });

  // ---------------------------------------------------------------- tables
  const seatsOf = [];
  TABLES.forEach(([x, z], i) => {
    s.solid(x, 0, z, 0.7, 0.76, 0.7, { cam: false });
    // seats stay where other scenes expect them
    for (let j = 0; j < 2; j++) {
      const a = i + j * Math.PI, cx = x + Math.sin(a) * 0.75, cz = z + Math.cos(a) * 0.75, yaw = a + Math.PI;
      k.mark(`t${i}_${j}`, cx, cz, yaw); seatsOf.push([cx, 0, cz, yaw]);
      s.prop('chair', cx, cz, yaw, { variant: 'bentwood', solid: false, color: 0x2a1a14 });
    }
    s.g(b => b.at(x, 0, z, i * 1.3, () => clubTable(b, i)));
    s.light(x, 1.25, z, 2.2, WARM, 3.6, { haze: 0.4 });
    glowPts.push([x, 0.98, z, 0.45, WARM, 0.8]);
    if (i === 0 || i === 3) s.emit('cigarette', x + 0.15, 0.8, z + 0.1, 0.1, { rate: 0.8 });
  });

  // banquettes along the west wall, under lit pilasters
  const bays = [-2.6, 0.6, 3.8];
  s.g(b => {
    for (const z of bays) b.at(-X, 0, z, E, () => {
      banquette(b, 2.6);
      b.at(0, 0, 1.15, 0.4, () => clubTable(b, 7 + Math.round(z)));
      b.use(VELVET); b.drape(0, 1.3, 0.06, 2.5, 1.9, { folds: 14, depth: 0.04, nv: 1 });
      b.use(GILT); b.frame(PR.deco(0.12, 0.08), 0, 2.25, 0, 2.5, 1.9, { open: true });
      sconce(b, 0, 3.55, { kind: 'half', glow: WARM, k: 2 });
    });
    for (const z of [-1.0, 2.2, 5.4]) b.at(-X, 0, z, E, () => pilaster(b));
    for (const z of [-1.8, 0.6]) b.at(X, 0, z, W, () => pilaster(b));
    b.at(X, 0, -0.6, W, () => framed(b, 'ad3', 0, 2.1, 0.7, 1.05, { mat: GILT, gilt: true }));
  });
  for (const z of bays) { s.solid(-X + 0.35, 0, z, 0.7, 1.1, 2.6, { cam: false }); s.solid(-X + 1.15, 0, z, 0.7, 0.76, 0.7, { cam: false }); glowPts.push([-X + 1.15, 0.98, z, 0.45, WARM, 0.8], [-X + 0.15, 3.65, z, 0.8, WARM, 0.5]); }
  s.light(-X + 1.2, 1.3, -1, 3, WARM, 5); s.light(-X + 1.2, 1.3, 3, 3, WARM, 5);
  s.prop('plant', -7.7, -3.95, 0, { variant: 'grand', s: 1.4 }); s.prop('plant', 7.8, 0.9, 0, { variant: 'grand', s: 1.3, lo: 1 });

  // ---------------------------------------------------------------- the bar
  // Its top stays where the inspector spreads his files.
  s.solid(7.2, 0, 4.2, 0.7, 1.1, 4.6, { cam: false }); s.solid(7.9, 0, 4.2, 1.0, 3, 4.8);
  const stools = [2.5, 3.6, 4.6, 5.7];
  s.g(b => {
    b.at(7.2, 0, 4.2, W, () => barCounter(b, 4.6));
    b.at(X, 0, 4.2, W, () => backBar(b, 4.4));
    for (const z of stools) b.at(6.4, 0, z, 0, () => barStool(b, 0.72));
    b.at(X - 0.3, 0, 4.2, W, () => { if (b.level) b.card('sign', 0, 3.45, 0, 3.2, 0.7); });
    for (const z of [2.8, 4.2, 5.6]) globe(b, 7.1, H - 0.6, z, 1.5, { r: 0.13, glow: WARM, k: 2.2 });
    tumbler(b, 7.15, 1.1, 2.6); tumbler(b, 7.1, 1.1, 5.5, 0x6a1a10); bottle(b, 7.3, 1.1, 5.9, 0x2a4a2a); bottle(b, 7.35, 1.1, 2.2, 0x6a3a14, 1, 1);
    // the second, farther bar seen from the stage
    b.at(-4.3, 0, 8, N, () => {
      b.use(WOOD); b.box(0, 0, 1.3, 4.6, 1.05, 0.6); b.use(GILT); b.box(0, 1.05, 1.3, 4.7, 0.05, 0.7);
      b.use(WOOD); b.box(0, 0, 0.2, 4.6, 1.1, 0.4); b.frame(PR.deco(0.2, 0.15), 0, 2.05, 0, 4.2, 1.6);
      b.card('backbar', 0, 2.05, 0.05, 4.2, 1.6);
      for (let i = 0; i < 5; i++) b.at(-1.8 + i * 0.9, 0, 2.1, 0, () => barStool(b, 0.7));
      for (const q of [-1, 1]) { b.at(q * 3.0, 0, 0, 0, () => pilaster(b)); }
    });
  });
  s.solid(-4.3, 0, 7.2, 4.8, 1.1, 1.7, { cam: false });
  // whoever sits at the bar is drawn up on the tall stool
  s.hook(c => ({ update() { for (const r of c.stage?.figs?.values() || []) { const a = r.a; if (r.fig && /^sit/.test(a.pose || '') && Math.abs(a.p[0] - 6.4) < 0.3 && stools.some(z => Math.abs(a.p[2] - z) < 0.3)) r.fig.root.position.y = a.p[1] + 0.27; } } }));
  s.light(6.6, 2.4, 3.4, 7, WARM, 7, { priority: 1 }); s.light(6.8, 2.4, 5.4, 5, WARM, 6);
  s.light(7.6, 2.2, 4.2, 4, 0xa8c8e0, 4, { cast: false }); s.light(7.6, 3.4, 4.2, 3, 0xff4058, 5, { cast: false });
  s.light(-4.3, 2.2, 7.0, 10, 0xa8c8e0, 7, { cast: false });
  for (const z of [2.8, 4.2, 5.6]) glowPts.push([7.1, H - 0.6 - 1.68, z, 0.6, WARM, 0.7]);
  s.puts([['ashtray', 7.2, 1.1, 4.7], ['cup', 7.15, 1.1, 4.4, 0, 'wine'], ['cup', 7.2, 1.1, 3.0, 0, 'glass']]);
  // the inspector's papers appear on the bar only when he is there
  k.draw(async c => {
    if (!c.game.actors?.has('emma')) return;
    await s.piece(b => { C.paper(b, 0xa88a58); b.box(7.05, 1.1, 3.65, 0.26, 0.03, 0.34, { yaw: 0.2 }); C.paper(b, 0xc8c0a8); b.box(7.04, 1.13, 3.62, 0.2, 0.005, 0.27, { yaw: -0.1, bev: 0 }); })(c);
  });

  // ---------------------------------------------------------------- the way out
  R.s.on(0, b => {
    b.use(WOOD); b.frame(PR.deco(0.25, 0.12), 0, 1.3, 0, 1.9, 2.6, { open: true });
    for (const q of [-1, 1]) {
      b.use('leather', { color: 0x4a1418 }); b.box(q * 0.475, 0, 0.03, 0.94, 2.6, 0.06, { bev: 0.01 });
      b.use(GILT); b.ring(q * 0.475, 1.65, 0.065, 0.17, 0.025); b.box(q * 0.475, 0.02, 0.065, 0.9, 0.25, 0.01, { bev: 0 }); b.box(q * 0.12, 1.0, 0.07, 0.08, 0.3, 0.02);
      b.glow(0xc8a060, 0.8); b.disc(q * 0.475, 1.65, 0.065, 0.16);
      b.use(VELVET); b.drape(q * 1.45, 0.02, 0.16, 0.7, 3.1, { side: q, tie: 0.4, folds: 6, depth: 0.06, nv: 8, two: true });
    }
    b.use(GILT); b.rod([-1.9, 3.15, 0.16], [1.9, 3.15, 0.16], 0.02);
    b.use(IRON); b.box(0, 3.3, 0.05, 0.56, 0.24, 0.1); b.card('exit', 0, 3.42, 0.105, 0.5, 0.19);
    for (const q of [-1, 1]) b.at(q * 2.4, 0, 0, 0, () => { sconce(b, 0, 2.4, { kind: 'tube', glow: WARM, k: 2 }); });
  });
  s.light(0, 2.6, 7.2, 4, WARM, 6);
  // cloakroom
  R.s.on(4.2, b => {
    b.use(WOOD); b.box(0, 0, 0.5, 2.0, 1.05, 0.5); b.frame(PR.deco(0.15, 0.1), 0, 1.75, 0, 2.0, 1.4, { open: true });
    b.use('rubber'); b.face(0, 1.75, 0.01, 2.0, 1.4);
    if (b.level) for (let i = 0; i < 6; i++) { coat(b, -0.8 + i * 0.32, 2.2, 0.02, [0x3a3028, 0x22262a, 0x4a2a24, 0x2c342c][i % 4], 0.95); if (i % 2) hat(b, -0.7 + i * 0.3, 1.05, 0.5, 0x2a2622); }
  });
  s.solid(4.2, 0, 7.5, 2.0, 1.05, 0.5, { cam: false });

  // ---------------------------------------------------------------- the passage behind the stage
  const hall = room(s, X + 0.2, -9.4, 11.6, -3.0, { h: 2.9, wall: ['plaster', { color: 0x5e7a74, grime: 1.4 }], floor: ['floorboards', { color: 0x3a3028 }], ceil: ['plaster', { color: 0x4a5a58 }], trim: ['woodPainted', { color: 0x1e2e2c }],
    dado: { h: 1.1, mat: ['woodPainted', { color: 0x22383a }], boards: 0.12 }, crown: false, gaps: { w: [{ at: -4.0, w: 1.3, h: 2.5, pass: true, bare: true }] } });
  k.ceil = H;
  hall.w.on(null, b => { b.use(['woodPainted', { color: 0x1e2e2c }]); b.frame(PR.casing(0.1, 0.03), hall.w.l(-4.0), 1.25, 0, 1.3, 2.5, { open: true }); });
  hall.e.on(-8.25, b => payphone(b));
  hall.e.on(-5.6, b => { b.card('ad0', 0, 1.75, 0.01, 0.5, 0.75, { rz: 0.03 }); b.card('ad2', 0.65, 1.7, 0.01, 0.45, 0.68, { rz: -0.05 }); });
  hall.n.on(10.1, b => { door(b, { mat: ['woodPainted', { color: 0x2a3a34 }], transom: 0.3, glow: 0xd8c090, k: 0.4 }); b.card('private', 0, 1.62, 0.062, 0.6, 0.15); });
  hall.s.on(10.1, b => { door(b, { mat: ['woodPainted', { color: 0x2a3a38 }], head: false }); vent(b, 0, 2.6, 0.5, 0.2); });
  hall.w.on(-6.6, b => {
    b.use('wood'); b.frame(PR.plain(0.05, 0.03), 0, 1.65, 0, 0.9, 0.7); b.with(['fabric', { color: 0x6a5030 }], () => b.face(0, 1.65, 0.01, 0.9, 0.7));
    b.card('setlist', -0.2, 1.7, 0.02, 0.24, 0.33, { rz: 0.05 }); b.card('notes', 0.18, 1.6, 0.02, 0.36, 0.26, { rz: -0.08 });
    b.use('iron'); b.pipe([[-2.6, 2.7, 0.1], [1.8, 2.7, 0.1], [1.8, 0, 0.1]], 0.03, { flange: 1.5 });
  });
  s.g(b => {
    b.at(10.4, 0, -6.9, 0, () => { b.use('rubber'); b.cyl(0, 2.6, 0, 0.006, 0.3); b.use(['enamel', { color: 0x2c4034 }]); b.lathe(0, 2.5, 0, [[0.18, 0], [0.05, 0.1], [0.02, 0.14]], { seg: 14 }); b.glow(0xd8f0e0, 5); b.ball(0, 2.52, 0, 0.04); });
    crate(b, 11.2, 0, -3.5, 0.6, 0.5, 0.5, 0.2); crate(b, 11.2, 0.5, -3.5, 0.5, 0.4, 0.4, -0.2);
    // a heavy curtain half drawn across the opening
    b.at(X + 0.1, 0, -4.0, W, () => { b.use(VELVET); b.drape(-0.5, 0.02, 0, 0.35, 2.48, { folds: 4, depth: 0.05, two: true }); });
  });
  s.solid(11.2, 0, -3.5, 0.6, 0.9, 0.6, { cam: false });
  s.spot(10.4, 2.5, -6.9, [10.6, 0, -7.0], 30, 0xc8e8dc, 1.0, { penumbra: 0.8, range: 7, priority: 1, cast: false });
  s.light(9.8, 1.8, -6.0, 3, 0xa0c8c8, 5, { cast: false }); s.light(10.2, 1.9, -8.6, 3, 0xa0c8c8, 4, { cast: false });
  hall.e.decal('leak', -8.8, 2.2, 1.2); hall.w.decal('stain', -8.2, 2.0, 1.2);
  s.bit('bottlecrate', 9.0, 0, -9.0, 0.3); s.bit('keg', 9.0, 0, -5.4); s.bit('cardboard', 11.2, 0, -4.3, 0.4);
  // the doctor's card, held up to be read
  s.thing('card', { at: [10.75, 1.2, -6.95], yaw: Math.PI - 0.3, show: false, size: 0.1, piece: { shadow: false } }, b => { b.push(0, 0, 0, 0, -0.9); b.use(['paper', { color: 0x8a8474 }]); b.box(0, -0.03, -0.001, 0.1, 0.06, 0.001, { bev: 0 }); b.card('card', 0, 0, 0.0002, 0.1, 0.0586, { k: 0.6 });
    // the fingers that hold it
    C.wax(b, 0x8a6450); b.ball(0.03, -0.028, 0.004, 0.008, { sy: 1.5, sz: 0.7 }); b.ball(0.036, -0.05, -0.012, 0.022, { sy: 1.6, sz: 0.6 }); C.cloth(b, 0x3a3a30); b.cyl(0.04, -0.3, -0.02, 0.035, 0.22, { r2: 0.028 }); b.pop(); });

  // ---------------------------------------------------------------- people in the dark
  s.extras([[dx, Y + 0.2, dz, dyaw, 'playPiano'], [gx, Y, gz, gyaw, 'playAccordion']], ['musician', 'man', 'man2'], { seed: 3 });
  const free = [1, 2, 4, 5, 7, 8, 10, 11].map(i => seatsOf[i]);
  s.extras([...free.slice(0, 5).map((p, i) => [...p, i % 2 ? 'sit' : 'sitTable']), [-X + 0.45, 0, -2.9, E, 'sit'], [-X + 0.45, 0, 0.9, E, 'sitTable'], [6.4, 0.27, 5.7, E + 0.6, 'sit'], [-4.3, 0.25, 5.9, S, 'sit'], [-X + 0.45, 0, 3.5, E, 'sit']], 'club', { seed: 11 });
  s.hook(c => { halos(c, glowPts, { k: 0.1 }); }, 1);

  for (const [x, z] of [[1.5, 5.5], [-2, 0.5], [5.5, 3]]) s.decal('scuff', x, 0.006, z, 1.6);
  s.scatter('bar', 5.6, 1.5, 6.8, 7, { count: 4, items: [['butts', 3, 0.2], ['scraps', 1, 0.2]] });

  // ---------------------------------------------------------------- marks and shots
  s.marks([['wing', CLUB.wing[0], CLUB.wing[1], -0.3], ['waitress', CLUB.waitress[0], CLUB.waitress[1], N - 0.3], ['bar', 6.4, 3.6, W], ['barstool', 6.4, 4.6, W], ['exit', 0, 7, S], ['floor', 1.8, 0.8, N]]);
  k.shot('wide', [3.2, 2.3, 6.6], [0.2, 1.9, -5.5], { fov: 40, to: [1.8, 1.9, 4.2], dur: 10, ap: 0.2 });
  k.shot('singer', [1.1, 2.05, -2.7], [sx + 0.05, 1.95, sz], { fov: 36, to: [-0.5, 2.1, -3.0], dur: 12, ap: 0.5 });
  k.shot('frombar', [7.0, 1.95, 4.6], [sx, 1.9, sz], { fov: 24, to: [6.9, 1.9, 4.3], fov2: 20, dur: 8, ap: 0.4 });
  k.bounds = [-X, 0, -9.4, 11.6, H, 8];
  s.inherit();
});

// ---------------------------------------------------------------- instruments
// Half outline of a stringed body, bottom to top: [y, half width]
const body = (P, d, b, o = {}) => {
  const half = soften(P.map(p => [p[1], p[0]]), 2, false), out = [...half, ...half.slice(1, -1).reverse().map(p => [-p[0], p[1]])];
  b.extrude(out, d, 0, 0, -d / 2, { ks: 0.7 });
  // an arched belly
  if (b.level) b.loft(half.filter((_, i) => i % 2 === 0 || i === half.length - 1).map(([w, y]) => [y, Math.max(0.004, w * 0.97), d / 2 + (o.arch || 0.03) * Math.min(1, w * 5), 0, 0, 1]), { sq: 0.6, seg: 16 });
};
function doubleBass(b) {
  b.use('wood', { color: 0x9a4a1c, rough: 0.25, coat: 0.8, grime: 0.2, wear: 0.2 });
  body([[0.14, 0.02], [0.16, 0.16], [0.26, 0.3], [0.45, 0.33], [0.62, 0.27], [0.68, 0.2], [0.8, 0.19], [0.86, 0.25], [1.0, 0.25], [1.12, 0.17], [1.24, 0.05]], 0.16, b, { arch: 0.04 });
  b.beam([0, 1.15, 0.02], [0, 1.72, 0.1], 0.06, 0.06);
  b.box(0, 1.7, 0.08, 0.06, 0.16, 0.08, { rx: -0.2 }); b.at(0, 1.88, 0.05, Math.PI / 2, () => b.cyl(0, -0.035, 0, 0.045, 0.07, { seg: 10 }));
  b.use('rubber');
  b.beam([0, 0.95, 0.16], [0, 1.72, 0.14], 0.07, 0.015); b.beam([0, 0.25, 0.12], [0, 0.55, 0.16], 0.08, 0.015);
  for (const q of [-1, 1]) b.tube([[q * 0.1, 0.82, 0.115], [q * 0.13, 0.74, 0.115], [q * 0.12, 0.64, 0.118], [q * 0.16, 0.56, 0.115]], 0.008, { n: 8 });
  b.use('wood', { color: 0xb89a70 }); b.box(0, 0.68, 0.16, 0.14, 0.015, 0.12);
  b.use(CHROME); b.cyl(0, -0.02, 0, 0.008, 0.18, { seg: 6 });
  if (b.level) for (let i = 0; i < 4; i++) { const o = (i - 1.5); b.tube([[o * 0.022, 0.55, 0.17], [o * 0.026, 0.69, 0.225], [o * 0.012, 1.72, 0.155]], 0.0025, { hard: true, seg: 3 }); for (const q of [-1, 1]) if (i < 2) b.rod([q * 0.03, 1.75 + i * 0.07, 0.07], [q * 0.08, 1.75 + i * 0.07, 0.07], 0.01, { seg: 5 }); }
}
function guitar(b) {
  b.use('wood', { color: 0x8a4a1a, rough: 0.25, coat: 0.8, grime: 0.2, wear: 0.2 });
  b.push(0, -0.22, 0);
  body([[0, 0.02], [0.02, 0.12], [0.12, 0.2], [0.24, 0.17], [0.3, 0.12], [0.4, 0.15], [0.48, 0.1], [0.5, 0.03]], 0.07, b, { arch: 0.015 });
  b.box(0, 0.48, 0.02, 0.05, 0.42, 0.025);
  b.use('rubber'); b.box(0, 0.4, 0.045, 0.05, 0.5, 0.01, { bev: 0 }); b.box(0, 0.9, 0.02, 0.08, 0.16, 0.02, { rx: -0.15 }); b.box(0, 0.04, 0.05, 0.05, 0.12, 0.01, { bev: 0 });
  for (const q of [-1, 1]) b.box(q * 0.08, 0.16, 0.05, 0.012, 0.12, 0.01, { rz: q * 0.2, bev: 0 });
  b.use(CHROME); if (b.level > 1) for (let i = 0; i < 4; i++) b.rod([(i - 1.5) * 0.012, 0.14, 0.065], [(i - 1.5) * 0.009, 0.9, 0.055], 0.0015, { seg: 3 });
  b.pop();
}
function upright(b) {
  const lac = ['woodDark', { color: 0x1e1410, rough: 0.3 }];
  b.use(lac);
  b.box(0, 0, -0.12, 1.5, 1.25, 0.36); b.box(0, 1.25, -0.11, 1.56, 0.04, 0.42); b.box(0, 0.6, 0.2, 1.46, 0.1, 0.3);
  for (const q of [-1, 1]) { b.box(q * 0.7, 0.6, 0.2, 0.08, 0.18, 0.32); b.box(q * 0.68, 0, 0.28, 0.06, 0.6, 0.06); b.box(q * 0.68, 0, 0.18, 0.08, 0.06, 0.3); }
  b.at(0, 0, 0.06, 0, () => { panels(b, -0.6, 0.6, 0.85, 1.2, 0.6); panels(b, -0.6, 0.6, 0.12, 0.55, 1.2); });
  C.gloss(b, 0xc8c0a8); b.box(0, 0.7, 0.26, 1.3, 0.025, 0.15, { bev: 0 });
  b.use('rubber'); if (b.level) for (let i = 0; i < 36; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) b.box(-0.62 + i * 0.035, 0.725, 0.23, 0.014, 0.012, 0.09, { bev: 0 });
  b.card('notes', 0, 1.02, 0.1, 0.5, 0.32, { rx: -0.15 });
  b.use(GILT); for (const q of [-0.08, 0, 0.08]) b.box(q, 0.06, 0.12, 0.03, 0.015, 0.1);
  tumbler(b, 0.5, 1.29, -0.1); bottle(b, 0.62, 1.29, -0.15, 0x5a3010, 0.9, 1);
}
function drumKit(b) {
  const shell = ['enamel', { color: 0x5a5650, grime: 0.5 }];
  const drum = (r, h, face) => {
    b.use(shell); b.cyl(0, 0, 0, r, h, { open: true, seg: b.seg(20, 10) });
    b.use(CHROME); b.ring(0, 0, 0, r, 0.01, { up: true, seg: 20, m: 4 }); b.ring(0, h, 0, r, 0.01, { up: true, seg: 20, m: 4 });
    if (b.level > 1) for (let i = 0; i < 6; i++) { const a = i * 1.047; b.box(Math.cos(a) * (r + 0.01), h * 0.3, Math.sin(a) * (r + 0.01), 0.02, h * 0.4, 0.02, { bev: 0 }); }
    C.matte(b, 0x8a8478); b.disc(0, 0.005, 0, r, { up: true, back: true, seg: 18 });
    if (face) { const uv = b.pic('drum'); b.disc(0, h - 0.005, 0, r, { up: true, uv, seg: 24 }); } else b.disc(0, h - 0.005, 0, r, { up: true, seg: 18 });
  };
  b.at(0, 0.29, 0.5, 0, () => drum(0.28, 0.36, true), Math.PI / 2);
  b.at(0.22, 0.58, 0.42, 0, () => drum(0.16, 0.13), -0.2);
  b.at(-0.15, 0.6, 0.6, 0, () => drum(0.15, 0.2), -0.35);
  b.at(-0.45, 0.15, 0.3, 0, () => drum(0.2, 0.38));
  b.use(CHROME); b.cyl(0.22, 0, 0.42, 0.01, 0.58, { seg: 5 }); for (let i = 0; i < 3; i++) b.rod([-0.45, 0.3, 0.3], [-0.45 + Math.cos(i * 2.1) * 0.25, 0, 0.3 + Math.sin(i * 2.1) * 0.25], 0.008, { seg: 4 });
  for (const [x, y, z, r] of [[-0.55, 1.05, 0.65, 0.25], [0.5, 0.9, 0.45, 0.17], [0.45, 1.15, 0.85, 0.22]]) {
    b.use(CHROME); b.cyl(x, 0, z, 0.01, y, { seg: 5 }); for (let i = 0; i < 3; i++) b.rod([x, 0.25, z], [x + Math.cos(i * 2.1) * 0.2, 0, z + Math.sin(i * 2.1) * 0.2], 0.007, { seg: 4 });
    b.use('brass', { color: 0xa88a48 }); b.at(x, y, z, 0, () => b.lathe(0, 0, 0, [[r, 0], [r * 0.3, 0.025], [0.05, 0.03], [0.03, 0.05], [0, 0.05]].concat([]), { seg: 20 }), -0.2);
    b.at(x, y, z, 0, () => b.disc(0, 0, 0, r, { up: true, back: true, seg: 20 }), -0.2);
  }
  b.use('rubber'); b.cyl(0, 0.4, -0.02, 0.17, 0.06, { seg: 12 }); b.use(CHROME); b.cyl(0, 0, -0.02, 0.015, 0.4, { seg: 6 });
}
function amplifier(b) {
  C.cloth(b, 0x6a5a40); b.box(0, 0, 0, 0.55, 0.5, 0.28, { bev: 0.02 }); C.cloth(b, 0x2a2018); b.face(0, 0.22, 0.142, 0.45, 0.34);
  b.use(CHROME); b.box(0, 0.42, 0.142, 0.45, 0.05, 0.01); b.glow(0xff3020, 3); b.ball(0.18, 0.445, 0.15, 0.01, { seg: 6 });
}
function musicStand(b) {
  b.use(IRON); b.cyl(0, 0, 0, 0.01, 1.0, { seg: 5 }); for (let i = 0; i < 3; i++) b.rod([0, 0.25, 0], [Math.cos(i * 2.1) * 0.22, 0, Math.sin(i * 2.1) * 0.22], 0.008, { seg: 4 });
  b.at(0, 1.1, 0, 0, () => { b.box(0, -0.16, 0, 0.48, 0.32, 0.012, { bev: 0 }); b.card('notes', 0, 0, 0.01, 0.42, 0.28); }, -0.4);
}
function microphone(b) {
  b.use(IRON); b.lathe(0, 0, 0, [[0.15, 0], [0.15, 0.015], [0.05, 0.05], [0.015, 0.07]], { seg: 16 });
  b.use(CHROME); b.cyl(0, 0.05, 0, 0.011, 1.29, { seg: 8 }); b.cyl(0, 0.95, 0, 0.018, 0.05, { seg: 8 });
  b.at(0, 1.4, 0, 0, () => {
    b.use(CHROME); b.ball(0, 0, 0, 0.042, { sy: 1.35, sz: 0.85, seg: 16 }); b.ring(0, -0.01, 0, 0.062, 0.006, { a0: Math.PI, arc: Math.PI, seg: 20 });
    b.use('rubber'); for (let i = -3; i <= 3; i++) { const w = 0.042 * Math.sqrt(1 - (i / 4.2) ** 2); b.push(0, i * 0.014, 0, 0, 0, 0, [1, 1, 0.85]); b.cyl(0, -0.003, 0, w + 0.001, 0.006, { seg: 14, open: true }); b.pop(); }
  }, 0.2);
}

// ---------------------------------------------------------------- furniture
function clubTable(b, i) {
  const r = rng(40 + i);
  b.use(IRON); b.lathe(0, 0, 0, [[0.22, 0], [0.2, 0.03], [0.04, 0.08], [0.03, 0.7]], { seg: 12 });
  b.use('fabric', { color: 0x5e584c });
  const n = b.level > 1 ? 36 : 14;
  b.grid(n, 3, (u, v) => { const a = u * 6.2832, f = Math.sin(a * 9) * 0.02 * (1 - v), rr = v > 0.9 ? 0.37 : 0.39 + f + (1 - v) * 0.04; return [Math.cos(a) * rr, 0.42 + v * 0.34 + (v < 0.1 ? Math.sin(a * 4) * 0.04 : 0), -Math.sin(a) * rr, 0.6 + 0.4 * v]; });
  b.disc(0, 0.76, 0, 0.375, { up: true, seg: 24 });
  b.use(GILT); b.lathe(0, 0.76, 0, [[0.05, 0], [0.05, 0.01], [0.012, 0.03], [0.01, 0.13], [0.03, 0.15]], { seg: 8 });
  b.glow(0xffd0a0, 2.4); b.ball(0, 0.98, 0, 0.085, { seg: 12 });
  tumbler(b, 0.2, 0.76, 0.08); if (r() < 0.7) tumbler(b, -0.18, 0.76, -0.1, 0x5a1810);
  if (r() < 0.6) bottle(b, 0.05, 0.76, -0.24, r.pick([0x1e3a22, 0x4a2a10, 0x2a2a2a]), 1, 0);
  if (b.level) { C.gloss(b, 0x2a3a3a); b.cyl(0.15, 0.76, 0.1 + 0.1, 0.06, 0.02, { seg: 10 }); if (r() < 0.5) b.card('menu', -0.15, 0.84, 0.18, 0.1, 0.15, { rx: -0.2, yaw: 1 }); }
  b.shadeAt(0, 0, 0, 1.3, 1.3);
}
function banquette(b, L) {
  b.use(WOOD); b.box(0, 0, 0.3, L, 0.3, 0.6);
  b.use('leather', { color: 0x4a1418 }); b.box(0, 0.3, 0.33, L, 0.16, 0.6, { bev: 0.04 });
  const n = Math.round(L / 0.2);
  if (b.level) for (let i = 0; i < n; i++) b.cyl(-L / 2 + (i + 0.5) * L / n, 0.45, 0.1, L / n / 2, 0.75, { seg: 8, k: 0.9 + (i % 2) * 0.1 }); else b.box(0, 0.45, 0.1, L, 0.75, 0.18);
  b.use(WOOD); b.box(0, 1.2, 0.12, L + 0.1, 0.06, 0.26); for (const q of [-1, 1]) b.box(q * (L / 2 + 0.04), 0, 0.33, 0.08, 0.75, 0.66);
}
function pilaster(b) {
  b.use(PLASTER); b.box(0, 0, 0.12, 0.5, H, 0.24, { skip: 'btd' }); b.box(0, 0, 0.26, 0.3, H, 0.06, { skip: 'btd' });
  b.mould(PR.step(0.4, 0.2), -0.25, 0.25, H - 0.6, 0.24, { m0: -1, m1: -1 });
  b.use(GILT); for (const q of [-0.1, 0.1]) b.box(q, 1.4, 0.3, 0.02, 2.2, 0.02, { bev: 0 });
  b.glow(WARM, 1.6); b.box(0, 2.0, 0.31, 0.08, 0.9, 0.04);
}
function barCounter(b, L) {
  b.use(WOOD); b.box(0, 0.1, 0, L, 0.95, 0.56); b.box(0, 1.05, 0.03, L + 0.1, 0.05, 0.72, { bev: 0.015 });
  b.use('rubber'); b.box(0, 0, -0.03, L, 0.1, 0.5);
  b.at(0, 0, 0.28, 0, () => { b.use('leather', { color: 0x3a1418 }); const n = Math.round(L / 0.23); for (let i = 0; i < n; i++) b.box(-L / 2 + (i + 0.5) * L / n, 0.25, 0.015, L / n - 0.02, 0.7, 0.03, { bev: b.level > 1 ? 0.012 : 0, skip: 'b' }); });
  b.use(GILT); b.rod([-L / 2, 0.2, 0.42], [L / 2, 0.2, 0.42], 0.025); for (let x = -L / 2 + 0.3; x < L / 2; x += 1.3) b.rod([x, 0.2, 0.28], [x, 0.2, 0.42], 0.015);
  b.box(0, 1.0, 0.3, L, 0.03, 0.03, { bev: 0 });
}
function backBar(b, L) {
  const r = rng(77);
  b.use(WOOD); b.box(0, 0, 0.25, L, 1.0, 0.5); b.at(0, 0, 0.5, 0, () => panels(b, -L / 2, L / 2, 0.1, 0.95, 0.7));
  for (const q of [-1, 1]) { b.box(q * (L / 2 + 0.1), 0, 0.2, 0.2, 3.0, 0.4); b.box(q * (L / 2 + 0.25), 0, 0.15, 0.12, 2.7, 0.3); }
  b.box(0, 2.9, 0.2, L + 0.4, 0.15, 0.42);
  b.glow(0x6a8494, 0.35); b.face(0, 1.95, 0.02, L, 1.9, { k: 0.5, kb: 1.2 });
  for (let j = 0; j < 3; j++) {
    const y = 1.25 + j * 0.5;
    b.use(WOOD); b.box(0, y - 0.04, 0.15, L, 0.04, 0.3);
    b.glow(0xc8e0f0, 2.2); b.box(0, y - 0.06, 0.28, L, 0.02, 0.02);
    const step = b.level > 1 ? 0.13 : 0.26;
    for (let x = -L / 2 + 0.12; x < L / 2 - 0.1; x += step * (0.8 + r() * 0.6)) bottle(b, x, y, 0.14 + r() * 0.06, r.pick([0x1e3a22, 0x5a3410, 0x3a1410, 0x6a7070, 0x2a3a4a, 0x7a5a20]), 0.85 + r() * 0.3, Math.floor(r() * 3));
  }
}
function barStool(b, h) {
  b.use('leather', { color: 0x4a1418 }); b.lathe(0, h - 0.08, 0, [[0.17, 0], [0.19, 0.03], [0.18, 0.07], [0.12, 0.09], [0, 0.09]], { seg: 14 });
  b.use(CHROME); b.cyl(0, 0, 0, 0.025, h - 0.08, { seg: 8 }); b.lathe(0, 0, 0, [[0.2, 0], [0.18, 0.02], [0.03, 0.06]], { seg: 14 }); b.ring(0, h * 0.4, 0, 0.15, 0.01, { up: true, seg: 14, m: 4 });
}
// A coin telephone on the wall.
function payphone(b) {
  b.use(WOOD); b.box(0, 1.0, 0.015, 0.5, 0.9, 0.03); b.box(0, 1.0, 0.12, 0.5, 0.03, 0.24);
  C.gloss(b, 0x141414); b.box(0, 1.15, 0.1, 0.24, 0.56, 0.14, { bev: 0.015 }); b.box(0, 1.15, 0.18, 0.22, 0.2, 0.06, { bev: 0.01 });
  b.use(CHROME); b.turn(0, 1.5, 0.17, [[0.06, 0], [0.06, 0.015], [0.02, 0.02], [0, 0.02]], { seg: 16 }); b.box(0, 1.62, 0.175, 0.14, 0.05, 0.01);
  for (let i = 0; i < 3; i++) b.box(-0.06 + i * 0.06, 1.71, 0.1, 0.03, 0.03, 0.05);
  C.gloss(b, 0x141414); b.rod([-0.17, 1.38, 0.12], [-0.17, 1.58, 0.12], 0.018); b.ball(-0.17, 1.6, 0.12, 0.035); b.ball(-0.17, 1.36, 0.12, 0.035);
  b.use('rubber'); b.tube([[-0.17, 1.33, 0.12], [-0.2, 1.1, 0.14], [-0.14, 1.08, 0.12], [-0.1, 1.2, 0.1]], 0.007, { n: 10 });
  C.paper(b, 0x8a8070); b.box(0.05, 1.03, 0.14, 0.22, 0.06, 0.16, { yaw: 0.2 });
}
function mural(g, w, h, r) {
  vgrad(g, 0, 0, w, h, '#1a2a30', '#3a4a48', '#6a5a40');
  g.fillStyle = 'rgba(200,170,110,.35)'; for (let i = 0; i < 16; i++) { const a = Math.PI + i / 16 * Math.PI; g.beginPath(); g.moveTo(w / 2, h * 0.8); g.arc(w / 2, h * 0.8, w, a, a + 0.09); g.fill(); }
  g.fillStyle = '#b89a60'; g.beginPath(); g.arc(w / 2, h * 0.8, 90, Math.PI, 0); g.fill();
  for (let l = 0; l < 2; l++) for (let x = 0; x < w; x += 30 + r() * 20) { const bh = 40 + r() * 120 * (1 - l * 0.4); g.fillStyle = l ? '#10181a' : '#24343a'; g.fillRect(x, h - bh - 30, 34, bh + 30); g.fillRect(x + 8, h - bh - 50, 18, 20); g.fillRect(x + 15, h - bh - 70, 4, 20); }
  g.strokeStyle = '#b89a60'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, h - 10 - i * 9); g.lineTo(w, h - 10 - i * 9); g.stroke(); }
  age(g, w, h, r, 1.5);
}
