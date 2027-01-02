// The Bellavista: blackjack at the origin, craps west, the cage north, escalators south.
import { Kit, PI, TAU, label, random } from '../../afternoon/view/kit.js';
import { KIT, FURN, bottles, blooms, SANS } from '../../afternoon/view/parts.js';
import { KIT2 } from './common.js';

const H = 5.6, E = 18;

function noiseFill(c, W, H, base, seed = 1) {
  c.fillStyle = base; c.fillRect(0, 0, W, H); const r = random(seed);
  for (let i = 0; i < 2500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; c.fillRect(r() * W, r() * H, 2, 2); }
}
function arcText(c, s, cx, cy, r, px, col, spread) {
  c.save(); c.translate(cx, cy); c.font = `700 ${px}px Georgia, serif`; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
  const n = s.length; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * spread; c.save(); c.rotate(-a); c.fillText(s[i], 0, r); c.restore(); } c.restore();
}
function felts(k) {
  const bj = k.sign('bjfelt', 2.4, 1.3, (c, W, H) => {
    const s = W / 2.4; noiseFill(c, W, H, '#b89870', 3);
    const ink = '#7a1420';
    c.strokeStyle = ink; c.lineWidth = 0.012 * s;
    for (const r of [0.62, 0.74]) { c.beginPath(); c.ellipse(W / 2, 0, r * s * 1.15, r * s, 0, 0.25, PI - 0.25); c.stroke(); }
    c.save(); c.translate(W / 2, 0); c.scale(1.15, 1); arcText(c, 'BLACKJACK PAYS 3 TO 2', 0, 0, 0.55 * s, 0.07 * s, ink, 1.9); arcText(c, 'INSURANCE PAYS 2 TO 1', 0, 0, 0.68 * s, 0.055 * s, ink, 1.7); c.restore();
    label(c, 'B', W / 2, 0.43 * s, 0.14 * s, ink, { weight: 'italic 700' });
    for (let i = 0; i < 5; i++) { const a = 0.55 + i * (PI - 1.1) / 4; c.lineWidth = 0.01 * s; c.beginPath(); c.arc(W / 2 + Math.cos(a) * 0.98 * s, Math.sin(a) * 1.04 * s, 0.07 * s, 0, 7); c.stroke(); }
  }, { px: 1024, rough: 0.95, kind: 'cloth' });
  const cr = k.sign('craps', 1.6, 3.8, (c, W, H) => {
    const s = W / 1.6; noiseFill(c, W, H, '#1c6a44', 5);
    c.strokeStyle = '#f0e8d0'; c.lineWidth = 0.012 * s;
    for (const f of [1, -1]) {
      c.save(); c.translate(W / 2, H / 2); if (f < 0) c.rotate(PI);
      c.beginPath(); c.roundRect ? c.roundRect(-0.68 * s, 0.55 * s, 1.36 * s, 1.2 * s, 0.25 * s) : c.rect(-0.68 * s, 0.55 * s, 1.36 * s, 1.2 * s); c.stroke();
      c.strokeRect(-0.5 * s, 0.6 * s, 1.0 * s, 0.95 * s); c.strokeRect(-0.5 * s, 0.6 * s, 1.0 * s, 0.22 * s); c.strokeRect(-0.5 * s, 1.15 * s, 1.0 * s, 0.4 * s);
      ['4', '5', 'SIX', '8', 'NINE', '10'].forEach((n, i) => { c.strokeRect((-0.5 + i / 6) * s, 0.6 * s, s / 6, 0.22 * s); label(c, n, (-0.5 + (i + 0.5) / 6) * s, 0.71 * s, 0.09 * s, '#f0d060', { max: 0.14 * s }); });
      label(c, 'COME', 0, 0.99 * s, 0.22 * s, '#e83a3a'); label(c, 'FIELD', 0, 1.35 * s, 0.16 * s, '#f0d060'); label(c, 'PASS LINE', 0, 1.65 * s, 0.1 * s, '#f0e8d0');
      c.restore();
    }
    for (let i = 0; i < 6; i++) { c.strokeStyle = '#e83a3a'; c.strokeRect((0.55 + (i % 2) * 0.3) * s, (1.5 + (i >> 1) * 0.27) * s, 0.28 * s, 0.25 * s); label(c, ['7', '11', '2', '12', '3', 'ANY'][i], (0.69 + (i % 2) * 0.3) * s, (1.63 + (i >> 1) * 0.27) * s, 0.1 * s, '#f0e8d0'); }
  }, { px: 1024, rough: 0.95, kind: 'cloth' });
  const ro = k.sign('roul', 2, 1.4, (c, W, H) => {
    const s = W / 2; noiseFill(c, W, H, '#1c6a44', 7); c.strokeStyle = '#f0e8d0'; c.lineWidth = 0.01 * s;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { const x = (0.3 + i * 0.12) * s, y = (0.3 + j * 0.2) * s; c.strokeRect(x, y, 0.12 * s, 0.2 * s); c.fillStyle = (i + j) % 2 ? '#c02020' : '#111'; c.beginPath(); c.ellipse(x + 0.06 * s, y + 0.1 * s, 0.045 * s, 0.07 * s, 0, 0, 7); c.fill(); label(c, String(i * 3 + j + 1), x + 0.06 * s, y + 0.1 * s, 0.06 * s, '#fff'); }
    for (let i = 0; i < 3; i++) { c.strokeRect((0.3 + i * 0.48) * s, 0.9 * s, 0.48 * s, 0.14 * s); label(c, ['1st 12', '2nd 12', '3rd 12'][i], (0.54 + i * 0.48) * s, 0.97 * s, 0.08 * s, '#f0e8d0'); }
  }, { px: 512, rough: 0.95, kind: 'cloth' });
  return { bjfelt: bj, craps: cr, roulfelt: ro };
}

const THEMES = [['#c01818', '#ffd040', '777'], ['#1840c0', '#60e0ff', 'GEMS'], ['#601890', '#ff70e0', 'LUCKY'], ['#0c6a40', '#ffe060', 'GOLD'], ['#c05010', '#fff0a0', 'PHARAOH'], ['#102848', '#ff5050', 'JACKPOT'], ['#901050', '#ffc0e0', 'CHERRY'], ['#204010', '#a0ff60', 'WILD']];
function screens(k) {
  return k.atlas('slots', 4, 4, 128, 128, (c, W, H, i) => {
    const [a, b, name] = THEMES[i % 8], r = random(i + 11);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, '#100810'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (i < 8) { // reels
      for (let x = 0; x < 5; x++) { c.fillStyle = '#b8a890'; c.fillRect(W * (0.06 + x * 0.18), H * 0.12, W * 0.16, H * 0.66);
        for (let y = 0; y < 3; y++) { const cx = W * (0.14 + x * 0.18), cy = H * (0.23 + y * 0.22), t = r.int(0, 3);
          if (t === 0) label(c, '7', cx, cy, H * 0.2, '#d01818', { font: SANS, weight: 900 });
          else if (t === 1) { c.fillStyle = a; c.beginPath(); c.arc(cx, cy, W * 0.055, 0, 7); c.fill(); }
          else if (t === 2) { c.fillStyle = '#e0a010'; c.beginPath(); c.moveTo(cx, cy - H * 0.08); c.lineTo(cx + W * 0.06, cy); c.lineTo(cx, cy + H * 0.08); c.lineTo(cx - W * 0.06, cy); c.fill(); }
          else { c.fillStyle = '#222'; c.fillRect(cx - W * 0.06, cy - H * 0.04, W * 0.12, H * 0.08); } } }
      c.fillStyle = b; c.fillRect(W * 0.06, H * 0.84, W * 0.88, H * 0.08);
    } else { // topper
      for (let j = 0; j < 16; j++) { c.fillStyle = j % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,0)'; c.beginPath(); c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, W, j * TAU / 16, (j + 1) * TAU / 16); c.fill(); }
      label(c, name, W / 2, H * 0.45, H * 0.42, b, { font: SANS, weight: 900, max: W * 0.9, stroke: '#300' });
      label(c, '$' + (r.int(10, 999)) + ',000', W / 2, H * 0.8, H * 0.2, '#fff', { font: SANS });
    }
  }, { glow: 1.1 });
}

export async function build(ctx) {
  const k = new Kit(ctx, 19); await k.load(KIT, KIT2);
  const flash = ctx.variant === 'flashback', r = k.rand;
  k.env({ ceiling: H, box: [-E, 0, -E, E, H, E], autoLight: false, probe: { pos: [0, 2, 4], box: [-E, 0, -E, E, H, E] },
    probes: [{ pos: [0, 2.5, 0], color: '#ffe0c0', power: 0.3, radius: 9 }, { pos: [-11, 2, 10], color: '#c0a0d0', power: 0.25, radius: 8 }, { pos: [11, 2, 10], color: '#a0b0d0', power: 0.25, radius: 8 }, { pos: [0, 2, -12], color: '#ffe0c0', power: 0.35, radius: 7 }],
    hdri: 'room_warm', haze: 0.005, ambient: 0.32, exposure: -0.05, tint: [0.93, 1.0, 1.08], ambientTint: [0.95, 1.0, 1.05], shadows: [-0.004, 0.002, 0.006], highlights: [0.012, 0.008, 0], contrast: 1.18, sat: 0.72,
    rim: { color: '#ffe0c0', power: 0.4 }, charFill: 0.12, shotLight: { preset: 'three', fill: 0.25, tint: 0.5 } });
  const F = felts(k), scr = screens(k);
  const cream = k.m('plaster', '#a09888'), dark = k.m('plaster', '#242222'), wallM = k.m('damask', { color: '#4a3c34', scale: 1.4 }), gold = k.m('gold'), bronze = k.m('lacquer', '#24140e');
  const cove = k.neon('#ff6a80', 1.4), cove2 = k.neon('#ffd8a0', 1.6), bulb = k.glow('#ffe0b0', 4);
  const spots = [];

  // ---- floor
  k.floor(k.m('carpet_casino', { tint: '#98a0a8' }), -E, -E, E, E);
  const inlay = k.m('marble_floor', { tint: '#d8d0c8' });
  k.floor(inlay, -2.2, 9, 2.2, E, 0.008);
  for (const s of [-1, 1]) k.box(gold, s * 2.2, 0, 13.5, 0.06, 0.014, 9, { b: 0 });
  const medal = k.sign('medal', 1, 1, (c, W) => {
    const m = W / 2; c.fillStyle = '#2a2220'; c.fillRect(0, 0, W, W); c.translate(m, m);
    for (const [q, col, lw] of [[0.97, '#b88a40', 0.02], [0.9, '#7a2a20', 0.08], [0.84, '#b88a40', 0.008], [0.5, '#7a2a20', 0.05], [0.46, '#b88a40', 0.008]]) { c.strokeStyle = col; c.lineWidth = lw * m; c.beginPath(); c.arc(0, 0, q * m, 0, 7); c.stroke(); }
    for (let i = 0; i < 24; i++) { c.save(); c.rotate(i * TAU / 24); c.fillStyle = i % 2 ? '#8a5a28' : '#6a1c24'; c.beginPath(); c.moveTo(0.54 * m, 0); c.quadraticCurveTo(0.68 * m, 0.1 * m, 0.82 * m, 0); c.quadraticCurveTo(0.68 * m, -0.1 * m, 0.54 * m, 0); c.fill(); c.fillStyle = '#c8a060'; c.beginPath(); c.arc(0.9 * m, 0, 0.015 * m, 0, 7); c.fill(); c.restore(); }
  }, { px: 1024, rough: 1, kind: 'carpet' });
  k.disc(medal, 0, 0.008, 0.3, 4.6, { fit: true, seg: 64 });

  // ---- ceiling: dark field, gilded coffers, coves
  k.floor(dark, -E, -E, E, E, H, { down: true });
  const soffit = (x0, z0, x1, z1, y = 4.6, glow = cove) => {
    k.span(cream, x0, y, z0, x1, H, z1, { b: 0 });
    k.span(glow, x0 - 0.03, y + 0.28, z0 - 0.03, x1 + 0.03, y + 0.4, z1 + 0.03, { b: 0 });
    k.span(gold, x0 - 0.06, y - 0.04, z0 - 0.06, x1 + 0.06, y + 0.08, z1 + 0.06, { b: 0 });
    k.span(cream, x0 - 0.25, y + 0.42, z0 - 0.25, x1 + 0.25, H, z1 + 0.25, { b: 0 });
  };
  soffit(-E, -E, E, -15.5); soffit(-E, 15.5, -4, E); soffit(4, 15.5, E, E); soffit(-E, -15.5, -15.5, 15.5); soffit(15.5, -15.5, E, 15.5);
  // beams on the column grid
  for (const x of [-12.5, -5, 5, 12.5]) k.span(cream, x - 0.5, 4.95, -15.5, x + 0.5, H, 15.5, { b: 0 });
  for (const z of [-11, 10.5]) k.span(cream, -15.5, 4.96, z - 0.5, 15.5, H, z + 0.5, { b: 0 });
  for (const x of [-12.5, -5, 5, 12.5]) for (const s of [-1, 1]) k.span(cove2, x + s * 0.5 - 0.02, 5.05, -15.5, x + s * 0.5 + 0.02, 5.12, 15.5, { b: 0 });
  for (const z of [-11, 10.5]) for (const s of [-1, 1]) k.span(cove, -15.5, 5.2, z + s * 0.5 - 0.02, 15.5, 5.28, z + s * 0.5 + 0.02, { b: 0 });
  // gilded coffers in the bays
  const coffer = k.sign('coffer', 1, 1, (c, W, H) => {
    c.fillStyle = '#3a2810'; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W * 0.6); g.addColorStop(0, '#c89850'); g.addColorStop(0.5, '#6a4a24'); g.addColorStop(1, '#2a1a0c');
    c.fillStyle = g; c.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8); c.strokeStyle = '#f0c060'; c.lineWidth = W * 0.03; c.strokeRect(W * 0.16, H * 0.16, W * 0.68, H * 0.68);
    c.beginPath(); c.arc(W / 2, H / 2, W * 0.18, 0, 7); c.stroke(); c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(W / 2, H / 2, W * 0.07, 0, 7); c.fill();
  }, { glow: 0.45, repeat: true, px: 128 });
  const bays = [[-4.5, -10.5, 4.5, 10], [-12, -10.5, -5.5, 10], [5.5, -10.5, 12, 10], [-12, -15.3, 12, -11.5], [-12, 11, 12, 15.3]];
  for (const [x0, z0, x1, z1] of bays) k.floor(coffer, x0, z0, x1, z1, H - 0.02, { down: true, uv: 1 / 2.25 });
  // rotunda over the main table
  k.lathe(cream, 0, 0, 0.3, [[4.9, H], [4.9, 4.7], [4.4, 4.7], [4.4, 5.0], [3.9, 5.0], [3.9, 5.3], [3.6, 5.3], [3.6, H]].reverse(), 48);
  k.cyl(cove, 0, 4.8, 0.3, 4.92, 0.1, { open: true, seg: 48 }); k.torus(gold, 0, 4.7, 0.3, 4.9, 0.05); k.torus(gold, 0, 5.0, 0.3, 4.4, 0.04);
  k.cyl(k.m('neon', { color: '#ffb050', glowK: 2.5, double: true }), 0, 5.3, 0.3, 3.58, 0.1, { open: true, seg: 48 });
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; k.ball(bulb, Math.cos(a) * 4.65, 4.69, 0.3 + Math.sin(a) * 4.65, 0.035, 1, 6); }
  k.model('grand', 0, H, 0.3, 0, [1.1, 0.8, 1.1]);

  // ---- walls
  const wallRun = (x, z, ry, len) => k.at(x, 0, z, ry, () => {
    k.box(wallM, 0, 0, -0.1, len, H, 0.2, { b: 0 });
    k.panel(bronze, 0, 0, 0, len, 1.1, { cols: Math.round(len / 1.2), style: 'flat' }); k.trim(gold, 0, 1.08, 0, len, 'rail', 0.07, 0.08);
    const n = Math.round(len / 4);
    for (let i = 0; i <= n; i++) { const u = -len / 2 + len * i / n; k.box(cream, u, 0, 0.08, 0.5, 4.6, 0.16); k.box(gold, u, 4.2, 0.1, 0.6, 0.2, 0.2); if (i < n && !k.lo) k.frame(gold, u + len / n / 2, 3.0, 0.01, len / n - 1.2, 2.2, 0.05, { prof: 'chamfer' }); }
  });
  wallRun(0, -E, 0, 2 * E); wallRun(-E, 0, PI / 2, 2 * E); wallRun(E, 0, -PI / 2, 2 * E); wallRun(-11, E, PI, 14); wallRun(11, E, PI, 14);

  // ---- escalator hall to the south
  k.floor(inlay, -4, E, 4, 32, 0);
  k.span(cream, -4, 4.6, E - 0.3, 4, H, E + 0.3);
  for (const s of [-1, 1]) { k.span(bronze, s * 4, 0, E, s * 4.3, 12, 32); k.box(gold, s * 4, 0, E, 0.4, 4.6, 0.7); }
  k.span(dark, -4, 0, 32, 4, 12, 32.3); k.floor(dark, -4, E, 4, 32, 12, { down: true });
  k.span(cream, -4, 5.6, 29, 4, 6, 32); k.box(gold, 0, 6, 29, 8, 1, 0.06);
  const stepM = k.m('brushed_metal', '#6a6a6a');
  for (const x of [-1.1, 1.1]) {
    const z0 = 19.5, z1 = 29, rise = 6;
    k.beam(stepM, [x, -0.2, z0], [x, rise - 0.2, z1], 1.3, 0.4);
    if (!k.min) for (let i = 0; i < 26; i++) { const t = i / 26; k.box(stepM, x, rise * t - 0.3, z0 + (z1 - z0) * t, 1.2, 0.3, 0.4, { b: 0 }); }
    for (const s of [-0.72, 0.72]) {
      k.beam('steel', [x + s, 0, z0 - 0.5], [x + s, rise, z1 - 0.5], 0.2, 0.7);
      k.beam('glass', [x + s, 0.6, z0 - 0.3], [x + s, rise + 0.6, z1 - 0.3], 0.03, 0.8);
      k.beam('rubber', [x + s, 1.05, z0 - 0.3], [x + s, rise + 1.05, z1 - 0.3], 0.09, 0.06);
      k.box('steel', x + s, 0, z0 - 1, 0.2, 0.3, 1.2); k.box('rubber', x + s, 1.0, z0 - 0.9, 0.09, 0.06, 1.2);
    }
  }
  k.quad(k.text('BELLAVISTA', 6, 1, { fg: '#ffd890', bg: '#1a100c', glow: 2, px: 512 }), 0, 8, 31.9, 6, 1, { ry: PI });
  k.model('tiered', 0, 11, 24, 0, 1.6);
  k.light([0, 6, 23], '#ffd8a0', 60, 16);
  // crystal fringe over the entrance
  k.box(gold, 0, 4.45, E - 0.4, 8, 0.15, 0.5);
  const fringe = k.glow('#ffd9a0', 1.6);
  if (!k.min) for (let i = 0; i < 80; i++) k.box(fringe, -3.95 + i * 0.1, 4.45 - 0.3 - (i % 3) * 0.08, E - 0.6 + (i % 2) * 0.3, 0.03, 0.3 + (i % 3) * 0.08, 0.03, { b: 0 });

  // ---- tables
  const over = (x, z, main) => {
    if (!main) { k.model('tiered', x, H, z, r() * 3, 1); }
    k.light([x, 3.4, z + 0.3], '#ffe2c0', main ? 26 : 20, 8, { at: [x, 0, z], angle: 0.75, pen: 0.8, shadow: !!main, priority: main ? 4 : 1, glow: 0.5 });
    if (main || !k.lo) k.shaft([x, 3.6, z], [x, 0.9, z], main ? 1.3 : 0.9, '#ffe2c0', main ? 0.25 : 0.15);
  };
  const stool = (x, z, ry, lo) => k.model(lo || k.lo ? 'stool_lo' : 'stool', x, 0, z, ry);
  const bj = (seats, busy) => {
    k.model('bjtable', 0, 0, 0, 0, 1, F);
    for (const [x, z] of seats) {
      const ry = Math.atan2(-x * 0.5, -z - 0.5); stool(x, z, ry);
      const cx = x * 0.75, cz = -0.7 + Math.sqrt(Math.max(0, 1.04 ** 2 - (cx / 0.94) ** 2));
      if (busy || r() < 0.5) { k.model('chipset', cx, 0.95, cz - 0.05, r() * 6); k.model('cards', cx * 0.85, 0.95, cz - 0.28, ry); }
      if (busy && r() < 0.7) { const p = k.world(x, 0, z), q = k.world(cx, 0, -0.5); spots.push([p[0], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), 'sit_table']); }
    }
    k.model('cards', 0, 0.95, -0.25, 0.1);
    if (busy) { const p = k.world(0, 0, -1.2), q = k.world(0, 0, 0); spots.push([p[0], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), 'deal']); }
  };
  const SEATS = [[-0.95, 1.05], [0, 1.25], [0.95, 1.05]];
  k.at(0, 0, 0.15, 0, () => bj([[-0.9, 1.15], [0, 1.25], [0.9, 1.15]], false));
  k.model('chipset', 0.12, 0.95, 0.55, 1); k.model('chipset', -0.1, 0.95, 0.58, 2);
  over(0, 0.3, true);
  k.at(8, 0, -3.85, 0, () => bj(SEATS, true)); over(8, -4);
  const craps = (busy) => {
    k.model('craps', 0, 0, 0, 0, 1, F);
    if (busy) for (const [x, z] of [[1.4, -1], [1.4, 0.6], [-1.4, 0.8], [-1.4, -1.2], [0, 2.5]]) { const p = k.world(x, 0, z), q = k.world(0, 0, z * 0.5); spots.push([p[0], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), r() < 0.3 ? 'cheer' : 'idle']); }
  };
  k.at(-8, 0, -4, 0, () => craps(!flash)); over(-8, -4, flash);
  if (flash) for (let i = 0; i < 6; i++) { const a = 3.3 + i * 0.4; spots.push([-8 + Math.sin(a) * 3.8, -4 + Math.cos(a) * 4.2, a + PI, i % 2 ? 'cheer' : 'clap']); }

  const glows = ['#ff4060', '#40a0ff', '#c060ff', '#ffc040'].map(c => k.neon(c, 1.8));
  const wheels = [];
  const bank = (w, d, both, seed) => {
    const n = Math.floor(w / 0.8), th = seed % 8, gl = glows[seed % 4];
    for (const side of both ? [1, -1] : [1]) k.at(0, 0, both ? side * 0.28 : 0, side > 0 ? 0 : PI, () => {
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * w / n, t = (th + (i >> 2)) % 8;
        k.model('slot', x, 0, 0, 0, 1, { glow: gl });
        k.quad(scr.mat, x, 1.02, 0.125, 0.56, 0.5, { cell: scr.cell(t), rx: -0.07 });
        k.quad(scr.mat, x, 1.63, 0.15, 0.6, 0.3, { cell: scr.cell(8 + t) });
        if (!k.min || i % 2) stool(x, 0.85, PI, true);
        if (r() < 0.3) { const p = k.world(x, 0, 0.85), q = k.world(x, 0, 0); spots.push([p[0], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), 'sit']); }
      }
      k.light([0, 2.2, 1.4], THEMES[th][1], 10, 7, { glow: 0.4 });
    });
    if (both) { // jackpot marquee
      k.box(bronze, 0, 2.1, 0, w * 0.6, 0.9, 0.3); k.box(gl, 0, 3.0, 0, w * 0.6 + 0.05, 0.05, 0.35, { b: 0 }); k.box(gl, 0, 2.06, 0, w * 0.6 + 0.05, 0.05, 0.35, { b: 0 });
      const jp = k.text('MEGA JACKPOT  $1,250,000', 8, 1.2, { fg: '#ffe060', bg: '#500818', glow: 1.4, font: SANS, weight: 900, px: 512 });
      for (const s of [1, -1]) k.quad(jp, 0, 2.2, s * 0.16, w * 0.56, 0.7, { ry: s > 0 ? 0 : PI });
    }
  };
  k.at(-10, 0, 8, 0, () => bank(8, 1.2, true, 0)); k.at(10, 0, 8, 0, () => bank(8, 1.2, true, 5));

  let seed = 2;
  k.dress({
    bjtable(k, w, h, d) { const p = k.world(0, 0, 0), near = Math.abs(p[0] - 8) < 0.1; if (near) k.at(0, 0, 0.15, 0, () => bj(SEATS, true)); else bj(SEATS, true); over(p[0], p[2]); },
    crapstable() { const p = k.world(0, 0, 0); craps(true); over(p[0], p[2]); },
    roulette() {
      const p = k.world(0, 0, 0); k.model('roulette', 0, 0, 0, 0, 1, F); over(p[0], p[2]);
      for (let i = 0; i < 4; i++) k.model('chipset', -0.1 + i * 0.4, 0.94, r.range(-0.3, 0.3), i);
      const wh = k.group(() => k.model('wheel')); wh.position.set(p[0] - 1, 0.98, p[2]); wheels.push(wh);
      for (const x of [0, 0.9]) stool(x, 1.3, PI);
      spots.push([p[0] + 0.9, p[2] + 1.3, PI, 'sit_table'], [p[0] - 0.3, p[2] - 1.25, 0, 'deal']);
    },
    podium() { k.model('podium'); },
    slots(k, w, h, d, o) { bank(w, d, o.both, seed += 3); },
    column() {
      k.model('column', 0, 0, 0, 0, [1, 1, 1]);
      k.cyl(cove, 0, 3.9, 0, 0.475, 0.08, { open: true }); k.cyl(gold, 0, 3.8, 0, 0.48, 0.06);
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; k.ball(bulb, Math.cos(a) * 0.48, 3.6, Math.sin(a) * 0.48, 0.03, 1, 6); }
    },
    barcounter(k, w, h, d, o) {
      FURN.barcounter(k, w, h, d, o);
      k.box(k.glow('#ff9a40', 0.9), 0, 1.2, -1.15, w, 2.2, 0.05, { b: 0 });
      for (let j = 0; j < 3; j++) { k.box('glass', 0, 1.5 + j * 0.55, -1.0, w, 0.03, 0.3, { b: 0 }); bottles(k, 0, 1.53 + j * 0.55, -1.0, w - 0.4, k.lo ? 14 : 30); }
      for (let i = 0; i < 6; i++) { stool(-2.5 + i, 1.0, PI); if (i % 2) { const p = k.world(-2.5 + i, 0, 1.0); spots.push([p[0], p[2], -PI / 2, 'sit']); } }
      k.light([0, 3, 1], '#ffc890', 14, 9);
    },
    cagewall(k, w, h, d) { k.box(bronze, 0, 0, 0, w + 0.1, 3.6, d); k.box(gold, 0, 3.5, 0, w + 0.2, 0.12, d); },
  });

  // ---- cashier's cage
  k.box(bronze, 0, 0, -14, 8.4, 1.12, 1.2); k.panel(k.m('wood_dark'), 0, 0.1, -13.4, 8.2, 0.95, { cols: 8 });
  k.box('marble_dark', 0, 1.12, -13.95, 8.6, 0.08, 1.4, { b: 0.02 });
  k.box(bronze, 0, 3.0, -14, 8.6, 1.0, 1.3); k.trim(gold, 0, 3.95, -13.35, 8.7, 'cornice', 0.2, 0.25); k.box(gold, 0, 2.95, -13.36, 8.6, 0.08, 0.06);
  k.quad(k.text('CASHIER', 5, 1, { fg: '#ffd070', bg: '#1c0e08', glow: 2, px: 512, border: '#c89040' }), 0, 3.15, -13.34, 3.6, 0.7);
  for (let i = 0; i <= 4; i++) k.box(bronze, -4 + i * 2, 1.2, -14.2, 0.18, 1.8, 0.3);
  for (let i = 0; i < 4; i++) {
    const x = -3 + i * 2;
    for (let j = -7; j <= 7; j++) { const bx = x + j * 0.12; if (Math.abs(j) < 3) k.cyl('brass', bx, 1.75, -14.2, 0.012, 1.25, { seg: 5 }); else k.cyl('brass', bx, 1.2, -14.2, 0.012, 1.8, { seg: 5 }); }
    k.box('brass', x, 1.75, -14.2, 1.8, 0.04, 0.04); k.box('brass', x, 2.5, -14.2, 1.8, 0.04, 0.04);
    k.box('brass', x, 1.2, -14.1, 0.5, 0.02, 0.4);
  }
  k.box(k.glow('#ffd8a0', 0.25), 0, 1.3, -17.9, 7.6, 1.8, 0.05, { b: 0 });
  for (let j = 0; j < 3; j++) { k.box(bronze, 0, 1.4 + j * 0.5, -17.7, 7.6, 0.04, 0.4); for (let i = 0; i < 24; i++) k.box(k.vc('plastic', ['#a82020', '#1e6a40', '#202024', '#e0b020', '#5a3a90'][(i + j) % 5]), -3.5 + i * 0.3, 1.44 + j * 0.5, -17.7, 0.24, 0.08 + ((i * 7) % 3) * 0.04, 0.25, { b: 0 }); }
  k.light([0, 2.8, -15.5], '#ffd8a0', 16, 8); k.light([0, 3.8, -12], '#ffe2c0', 24, 9, { at: [0, 1, -13.5], angle: 0.9 });
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.model('stanchion', s * 2.4, 0, -12.6 + i * 1.5); for (let i = 0; i < 2; i++) { const z = -12.6 + i * 1.5; k.tube(k.m('velvet'), [[s * 2.4, 0.92, z], [s * 2.4, 0.72, z + 0.75], [s * 2.4, 0.92, z + 1.5]], 0.025); } }

  // ---- wall features: glowing murals and floral urns
  const mural = k.sign('mural', 2, 1, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a3a8a'); g.addColorStop(0.6, '#c86080'); g.addColorStop(1, '#ffb060'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#ffe8b0'; c.beginPath(); c.arc(W / 2, H * 0.62, H * 0.25, 0, 7); c.fill();
    c.strokeStyle = '#2a1408'; c.lineWidth = W * 0.012;
    for (let i = 0; i <= 12; i++) { const a = PI + i * PI / 12; c.beginPath(); c.moveTo(W / 2, H); c.lineTo(W / 2 + Math.cos(a) * W, H + Math.sin(a) * W); c.stroke(); }
    for (const q of [0.3, 0.5, 0.7, 0.9]) { c.beginPath(); c.arc(W / 2, H, H * q, PI, 0); c.stroke(); }
  }, { glow: 0.7 });
  for (const [x, z, ry] of [[E - 0.02, -2, -PI / 2], [E - 0.02, -11, -PI / 2], [-E + 0.02, 0, PI / 2], [-11, E - 0.02, PI], [11, E - 0.02, PI], [-11, -E + 0.02, 0], [11, -E + 0.02, 0]])
    k.at(x, 0, z, ry, () => { k.box(gold, 0, 2.3, 0.03, 3.4, 1.9, 0.06); k.quad(mural, 0, 2.4, 0.07, 3.2, 1.7); });
  for (const s of [-1, 1]) { k.model('urn', s * 3.4, 0, 16.8, 0, 0.9, { stone: gold }); blooms(k, s * 3.4, 1.5, 16.8, 0.45, 30, ['#e87080']); }
  // security domes
  for (const [x, z] of [[2.5, -2.5], [-3, 3], [-8, -7], [8, -7], [3, -12]]) k.ball(k.m('lacquer', '#0a0a0a'), x, H - 0.05, z, 0.16, 1, 10);

  // fill over the aisles
  for (const [x, z] of [[0, 7], [0, 13], [-9, 4], [9, 5], [0, -6], [-13, -6], [14, -4]]) k.light([x, 4.4, z], '#ffe0c0', 14, 11, { at: [x, 0, z], angle: 1.2, pen: 1, glow: 0.2 });
  k.light([0, 3, 4], '#ffe4c8', 6, 8, { glow: 0, priority: 2 });

  k.clutter('casino', [-16, -16, 16, 16], { count: 50, only: ['ticket', 'chips', 'cards'], avoid: [[-5, -4, 6, 18], [-2.5, -14, 2.5, 0]] });
  for (let i = 0; i < 6; i++) spots.push([r.range(-15, -11) * (i % 2 ? 1 : -1), r.range(10, 12), r() * 6, i % 3 ? 'talk' : 'idle']);
  for (const [x, z, h] of [[-12.5, -7.5, 1.2], [-11.6, -7.0, -2], [10.5, -6.8, 0.8], [11.3, -6.2, -2.3], [15.5, -2.5, 0], [10, -13, 1.5], [-9, -14.5, 1.5]]) spots.push([x, z, h, 'talk']);
  // Dealers and players at the tables first, then the slots.
  const tables = spots.filter(s => s[3] === 'deal' || s[3] === 'sit_table'), rest = r.shuffle(spots.filter(s => !tables.includes(s)));
  k.crowd(34, { kind: 'casino' }, [...tables, ...rest]);

  // spinning wheels, flickering slots, and a red light while the pit boss watches
  let watch = 0;
  const eye = k.light([0, 3.4, -2.5], '#ff3020', 0.01, 8, { glow: 0, bake: false, priority: 3 });
  k.tick((dt, t) => { for (const w of wheels) w.rotation.y += dt * 1.5; scr.mat.emissiveIntensity = 1.1 + Math.sin(t * 3) * 0.1; });
  return k.done({ cues: { watch: on => { watch = on ? 1 : 0; eye.set({ power: watch ? 10 : 0.01 }); } } });
}
