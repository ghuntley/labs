// The Bellavista: blackjack at the origin, craps west, the cage north, escalators south.
import { Kit, THREE, PI, TAU, label, random, cellOf } from '../../afternoon/view/kit.js';
import { KIT, FURN, bottles, blooms, SANS } from '../../afternoon/view/parts.js';
import { KIT2 } from './common.js';
import { pieces, liveTable } from './table.js';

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
    const s = W / 2.4; noiseFill(c, W, H, '#c4a880', 3);
    const ink = '#7a1420';
    c.strokeStyle = ink; c.lineWidth = 0.012 * s;
    for (const r of [0.62, 0.74]) { c.beginPath(); c.ellipse(W / 2, 0, r * s * 1.15, r * s, 0, 0.25, PI - 0.25); c.stroke(); }
    c.save(); c.translate(W / 2, 0); c.scale(1.15, 1); arcText(c, 'BLACKJACK PAYS 3 TO 2', 0, 0, 0.55 * s, 0.07 * s, ink, 1.9); arcText(c, 'INSURANCE PAYS 2 TO 1', 0, 0, 0.68 * s, 0.055 * s, ink, 1.7); c.restore();
    label(c, 'B', W / 2, 0.43 * s, 0.14 * s, ink, { weight: 'italic 700' });
    for (let i = 0; i < 5; i++) { const a = 0.55 + i * (PI - 1.1) / 4; c.lineWidth = 0.01 * s; c.beginPath(); c.arc(W / 2 + Math.cos(a) * 0.98 * s, Math.sin(a) * 1.04 * s, 0.07 * s, 0, 7); c.stroke(); }
  }, { px: 1024, rough: 0.95, kind: 'cloth' });
  const cr = k.sign('craps', 1.6, 3.8, (c, W, H) => {
    const s = W / 1.6; noiseFill(c, W, H, '#2a5a48', 5);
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
    const s = W / 2; noiseFill(c, W, H, '#2a5a48', 7); c.strokeStyle = '#f0e8d0'; c.lineWidth = 0.01 * s;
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

const ART = 'assets/homecoming/casino/';
const slotCell = i => cellOf(1024, 1024, (i % 4) * 256, (i >> 2) * 256, 256, 256, 2);
const signCell = (x, y, w, h) => cellOf(1024, 1024, x, y, w, h, 2);
const LIGHTS = ['#ff6a50', '#6a90ff', '#d070ff', '#60e0a0', '#ffa050', '#60c8ff', '#ff70a0', '#ffc860'];

export async function build(ctx) {
  const k = new Kit(ctx, 19); await k.load(KIT, KIT2);
  const flash = ctx.variant === 'flashback', r = k.rand;
  const rich = await k.pack('assets/homecoming/casino.glb');
  k.env({ ceiling: H, box: [-E, 0, -E, E, H, E], autoLight: false, probe: { pos: [0, 2, 4], box: [-E, 0, -E, E, H, E] },
    probes: [{ pos: [0, 2.5, 0], color: '#ffe0c0', power: 0.3, radius: 9 }, { pos: [-11, 2, 10], color: '#c0a0d0', power: 0.3, radius: 8 }, { pos: [11, 2, 10], color: '#a0b0d0', power: 0.3, radius: 8 }, { pos: [0, 2, -12], color: '#ffe0c0', power: 0.35, radius: 7 }, { pos: [0, 2, 13], color: '#ffd8c0', power: 0.3, radius: 6 }],
    hdri: 'room_warm', haze: 0.005, ambient: 0.34, exposure: 0.15, tint: [0.92, 1.0, 1.08], ambientTint: [1.0, 1.0, 1.0], shadows: [-0.004, 0.002, 0.006], highlights: [0.014, 0.008, -0.002], contrast: 1.18, sat: 0.76, bloom: 0.14,
    rim: { color: '#ffe0c0', power: 0.45 }, charFill: 0.12, shotLight: { preset: 'three', fill: 0.25, tint: 0.5 } });
  const F = felts(k);
  let scr, signs, fringeM, T, carpet, coffer, far, mezz, bar, flowers;
  if (rich) {
    [scr, signs, fringeM, T, carpet, coffer, F.bjfelt, far, mezz, bar, flowers] = await Promise.all([
      k.pic(ART + 'slots.webp', { glow: 1.4, rough: 0.2, max: 1536 }), k.pic(ART + 'signs.webp', { glow: 1.4, max: 1024 }),
      k.pic(ART + 'fringe.webp', { glow: 2.4, cut: 0.4, repeat: true, lit: 0.2 }), pieces(k),
      k.pbr(ART + 'carpet', { tile: 3.2, kind: 'carpet', wear: 0, dirt: 0.2, fallback: 'carpet_casino' }),
      k.pbr(ART + 'coffer', { tile: 2.25, kind: 'plaster', wear: 0, dirt: 0.1 }),
      k.pic(ART + 'felt.webp', { rough: 0.95, kind: 'cloth', max: 2048, treat: { dirt: 0.05, imperfections: 0.3 } }),
      k.backdrop(ART + 'far.webp', 1.5), k.backdrop(ART + 'mezz.webp', 1.8), k.backdrop(ART + 'bar.webp', 1.3),
      k.leaves('assets/homecoming/flowers.webp', { color: '#d8d0c4', treat: { scatterColor: '#ffe8d0', scatter: 0.4, trans: 0.3 } }),
    ]);
    if (!k.lo) { const n = (await k.tex(ART + 'felt_n.webp', { srgb: false }))?.clone(); if (n) { n.repeat.set(10, 5.4); n.needsUpdate = true; F.bjfelt.normalMap = n; F.bjfelt.normalScale.set(0.6, 0.6); k.own.push(n); } }
    fringeM.userData.noShadow = true; scr.userData.noShadow = true; signs.userData.noShadow = true;
    coffer.emissive = new THREE.Color(0xffe0c0); coffer.emissiveMap = coffer.map; coffer.emissiveIntensity = 0.35;
  } else scr = screens(k);
  const scrMat = rich ? scr : scr.mat, cell = i => (rich ? slotCell(i) : scr.cell(i));
  const cream = k.m('plaster', '#8a8074'), dark = k.m('plaster', '#1c1a1c'), wallM = k.m('damask', { color: '#3e3430', scale: 1.4 }), gold = k.m('gold'), bronze = k.m('lacquer', '#1e1816');
  const cove = k.neon('#ff5a90', 1.6), cove2 = k.neon('#ffd8a0', 1.8), bulb = k.glow('#ffd090', 5);
  const bloom = (i, x, y, z, w, h = w) => k.cluster(flowers, cellOf(1024, 1024, (i % 2) * 512, (i >> 1) * 512, 512, 512, 2), x, y, z, w, h, k.lo ? 2 : 3);
  const spots = [], near = [];

  // ---- floor
  k.floor(carpet || k.m('carpet_casino', { tint: '#98a0a8' }), -E, -E, E, E);
  const inlay = k.m('marble_floor', { tint: '#cfc8c0' });
  k.floor(inlay, -2.4, 9, 2.4, E, 0.008);
  for (const s of [-1, 1]) { k.box(gold, s * 2.4, 0, 13.5, 0.06, 0.014, 9, { b: 0 }); k.floor(k.m('marble_dark'), s > 0 ? 2.0 : -2.3, 9, s > 0 ? 2.3 : -2.0, E, 0.012); }
  if (!rich) k.disc(gold, 0, 0.01, 0.3, 4.7, { inner: 4.62, seg: 64 });

  // ---- ceiling: dark field, gilded coffers, coves
  k.floor(dark, -E, -E, E, E, H, { down: true });
  const soffit = (x0, z0, x1, z1, y = 4.6, glow = cove) => {
    k.span(cream, x0, y, z0, x1, H, z1, { b: 0 });
    k.span(glow, x0 - 0.03, y + 0.28, z0 - 0.03, x1 + 0.03, y + 0.38, z1 + 0.03, { b: 0 });
    k.span(gold, x0 - 0.06, y - 0.04, z0 - 0.06, x1 + 0.06, y + 0.08, z1 + 0.06, { b: 0 });
    k.span(cream, x0 - 0.25, y + 0.42, z0 - 0.25, x1 + 0.25, H, z1 + 0.25, { b: 0 });
  };
  soffit(-E, -E, E, -15.5); soffit(-E, 15.5, -4, E); soffit(4, 15.5, E, E); soffit(-E, -15.5, -15.5, 15.5); soffit(15.5, -15.5, E, 15.5);
  for (const x of [-12.5, -5, 5, 12.5]) k.span(cream, x - 0.5, 4.95, -15.5, x + 0.5, H, 15.5, { b: 0 });
  for (const z of [-11, 10.5]) k.span(cream, -15.5, 4.96, z - 0.5, 15.5, H, z + 0.5, { b: 0 });
  for (const x of [-12.5, -5, 5, 12.5]) for (const s of [-1, 1]) k.span(cove2, x + s * 0.5 - 0.02, 5.05, -15.5, x + s * 0.5 + 0.02, 5.12, 15.5, { b: 0 });
  for (const z of [-11, 10.5]) for (const s of [-1, 1]) k.span(cove, -15.5, 5.2, z + s * 0.5 - 0.02, 15.5, 5.28, z + s * 0.5 + 0.02, { b: 0 });
  coffer ||= k.sign('coffer', 1, 1, (c, W, H) => {
    c.fillStyle = '#3a3028'; c.fillRect(0, 0, W, H); const g = c.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W * 0.6); g.addColorStop(0, '#b8a080'); g.addColorStop(0.5, '#5a4c40'); g.addColorStop(1, '#241e1a');
    c.fillStyle = g; c.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8); c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(W / 2, H / 2, W * 0.07, 0, 7); c.fill();
  }, { glow: 0.45, repeat: true, px: 128 });
  const bays = [[-4.5, -10.5, 4.5, 10], [-12, -10.5, -5.5, 10], [5.5, -10.5, 12, 10], [-12, -15.3, 12, -11.5], [-12, 11, 12, 15.3]];
  for (const [x0, z0, x1, z1] of bays) {
    k.floor(coffer, x0, z0, x1, z1, H - 0.02, { down: true, uv: rich ? 1 : 1 / 2.25 });
    // downlights in every coffer
    if (rich && !k.lo) k.flat(() => { for (let x = Math.ceil(x0 / 2.25 - 0.5); (x + 0.5) * 2.25 < x1; x++) for (let z = Math.ceil(z0 / 2.25 - 0.5); (z + 0.5) * 2.25 < z1; z++) k.disc(bulb, (x + 0.5) * 2.25, H - 0.04, (z + 0.5) * 2.25, 0.09, { down: true, seg: 8 }); });
  }
  // strings of bulbs under the beams
  if (rich && k.detail >= 3) k.flat(() => { for (const x of [-5, 5]) for (let z = -15; z < 15; z += 0.5) k.ball(bulb, x, 4.93, z, 0.035, 1, 4); });
  // rotunda over the main table
  k.lathe(cream, 0, 0, 0.3, [[4.9, H], [4.9, 4.7], [4.4, 4.7], [4.4, 5.0], [3.9, 5.0], [3.9, 5.3], [3.6, 5.3], [3.6, H]].reverse(), 48);
  k.cyl(cove, 0, 4.8, 0.3, 4.92, 0.1, { open: true, seg: 48 }); k.torus(gold, 0, 4.7, 0.3, 4.9, 0.05); k.torus(gold, 0, 5.0, 0.3, 4.4, 0.04);
  k.cyl(k.m('neon', { color: '#ffd8a0', glowK: 2.5, double: true }), 0, 5.3, 0.3, 3.58, 0.1, { open: true, seg: 48 });
  for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; k.ball(bulb, Math.cos(a) * 4.65, 4.69, 0.3 + Math.sin(a) * 4.65, 0.035, 1, 6); }
  const lustre = (big, x, y, z, s = 1) => (rich ? k.flat(() => k.model(big ? 'lustre' : k.pick('lustre_s', k.detail < 3 || Math.hypot(x, z) > 12), x, y, z, x + z, s, { fringe: fringeM, bulb })) : k.model(big ? 'grand' : 'tiered', x, y, z, 0, big ? [1.1, 0.8, 1.1] : s));
  lustre(true, 0, H, 0.3, [1.05, 0.95, 1.05]);

  // A band of hanging crystal on a gilded rail.
  const valance = (x0, z0, x1, z1, y, h = 0.6) => {
    if (!rich) return;
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
    k.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
      k.box(gold, 0, 0, 0, L, 0.12, 0.3, { b: 0 }); k.box(bulb, 0, -0.02, 0, L - 0.1, 0.02, 0.16, { b: 0 });
      k.flat(() => { for (const s of [-0.14, 0.14]) k.quad(fringeM, 0, -h, s, L, h, { su: L / (h * 2) }); });
      for (const s of [-0.4, 0.4]) k.rod(gold, [s * L, 0.1, 0], [s * L, H - y, 0], 0.012, 4);
    });
  };
  for (const z of [10.5, 14.5]) valance(-2.6, z, 2.6, z, 3.6, 0.5);
  valance(-3.5, 6.2, 3.5, 6.2, 3.8, 0.5); valance(-4, -5.6, 4, -5.6, 3.9, 0.5);
  for (const s of [-1, 1]) valance(s * 6, 6.6, s * 14, 6.6, 3.9, 0.45);

  // ---- walls, with openings onto a painted distance of more floor
  const wallRun = (x, z, ry, len, open = []) => k.at(x, 0, z, ry, () => {
    const n = Math.round(len / 4), w = len / n;
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + w * i; k.box(cream, u, 0, 0.08, 0.5, 4.6, 0.16); k.box(gold, u, 4.2, 0.1, 0.6, 0.2, 0.2);
      if (i === n) break;
      const c = u + w / 2;
      if (far && open.includes(i)) {
        // a short passage onto a photograph of the rest of the floor
        k.box(wallM, c, 3.9, -0.1, w, H - 3.9, 0.2, { b: 0 }); k.box(gold, c, 3.85, 0.02, w - 0.5, 0.1, 0.1, { b: 0 });
        for (const s of [-1, 1]) k.box(bronze, c + s * (w / 2 - 0.2), 0, -1, 0.1, 4, 2, { b: 0 });
        k.floor(dark, c - w / 2, -2, c + w / 2, 0, 3.95, { down: true }); k.floor(carpet, c - w / 2, -2, c + w / 2, 0, 0);
        const o = (i * 0.29) % 0.5; k.quad(far, c, -0.5, -1.9, w, 4.5, { cell: [o, 0, o + 0.5, 1] });
        k.quad(signs, c, 4.02, 0.03, 1.6, 0.5, { cell: signCell((i % 3) * 256, 800, 256, 80) });
        continue;
      }
      k.box(wallM, c, 0, -0.1, w, H, 0.2, { b: 0 });
      k.panel(bronze, c, 0, 0, w, 1.1, { cols: 3, style: 'flat' }); k.trim(gold, c, 1.08, 0, w, 'rail', 0.07, 0.08);
      if (!k.lo) k.frame(gold, c, 3.2, 0.01, w - 1.2, 1.8, 0.05, { prof: 'chamfer' });
      if (rich && i % 2 === 0) { k.box(gold, c, 2.5, 0.03, 2.6, 1.5, 0.06, { b: 0 }); k.quad(scrMat, c - 0.62, 2.6, 0.07, 1.2, 1.3, { cell: cell(8 + (i + Math.round(x + z + 40)) % 8) }); k.quad(scrMat, c + 0.62, 2.6, 0.07, 1.2, 1.3, { cell: cell(8 + (i + 3 + Math.round(x + z + 40)) % 8) }); }
    }
  });
  wallRun(0, -E, 0, 2 * E, [0, 8]); wallRun(-E, 0, PI / 2, 2 * E, [3, 4, 8]); wallRun(E, 0, -PI / 2, 2 * E, [1, 4, 8]); wallRun(-11, E, PI, 14); wallRun(11, E, PI, 14);

  // ---- escalator hall to the south
  k.floor(inlay, -4, E, 4, 34, 0);
  k.span(cream, -4, 4.6, E - 0.3, 4, H, E + 0.3);
  if (rich) {
    const panelM = k.m('wood_panel', { color: '#3a2a20' }), stoneM = k.m('marble_dark');
    for (const s of [-1, 1]) {
      k.span(panelM, s * 4, 0, E, s * 4.3, 13, 36); k.box(stoneM, s * 4, 0, E, 0.5, 4.6, 0.8); k.box(gold, s * 4, 4.3, E, 0.56, 0.2, 0.86);
      for (let z = 20; z < 34; z += 3) {
        k.box(stoneM, s * 3.9, 0, z, 0.25, 13, 0.6); k.box(gold, s * 3.77, 0, z, 0.03, 13, 0.08, { b: 0 });
        // lit niches between the pilasters
        const y = z < 21 ? 1.2 : 1.2 + (z - 21) * 0.58;
        k.box(gold, s * 3.97, y, z + 1.5, 0.06, 2.6, 1.5, { b: 0 }); k.quad(scrMat, s * 3.93, y + 0.08, z + 1.5, 1.34, 2.44, { ry: -s * PI / 2, cell: cell(8 + ((z / 3 | 0) + (s > 0 ? 3 : 0)) % 8) });
      }
      k.beam(cove2, [s * 3.95, 4.4, 21], [s * 3.95, 10.4, 31.4], 0.05, 0.08);
    }
    k.floor(coffer, -4, E, 4, 36, 13, { down: true });
    for (let z = 20; z < 34; z += 3) k.box(cream, 0, 12.5, z, 8, 0.5, 0.5, { b: 0 });
    for (const x of [-1.15, 1.15]) k.model('escalator', x, 0, 21, PI, 1, { glow: null });
    k.span(bronze, -0.2, 0, 19.4, 0.2, 0.3, 21.2);
    k.span(cream, -4, 5.4, 31.2, 4, 6, 36); k.box(gold, 0, 5.4, 31.2, 8, 0.12, 0.1, { b: 0 });
    for (const s of [-1, 1]) { k.box(gold, s * 3.1, 7.0, 31.4, 1.8, 0.06, 0.08, { b: 0 }); k.box('glass', s * 3.1, 6, 31.4, 1.8, 1, 0.03, { b: 0 }); k.span(bronze, s * 2.2, 0, 21.5, s * 4, 0.9, 22); bloom(1, s * 3.1, 1.4, 21.7, 1.4); }
    k.quad(mezz, 0, 5.6, 35.9, 12, 6.75, { ry: PI });
    k.box(bronze, 0, 11.3, 35.6, 5.2, 0.9, 0.1, { b: 0 }); k.quad(signs, 0, 11.35, 35.54, 5.1, 0.8, { ry: PI, cell: signCell(0, 640, 1024, 160) });
    lustre(false, 0, 12.4, 27, 1.8);
    k.light([0, 7, 25], '#ffe0c0', 40, 16, { glow: 0.3 }); k.light([0, 9, 33], '#ffd8b0', 40, 12, { glow: 0.2 });
    // riders
    for (const [x, z, h] of [[1.2, 24, 0], [-1.1, 27, PI], [1.1, 29, 0], [-1.2, 23, PI]]) near.push([x, z, h, 'idle', (z - 21) / 10.4 * 6 + 0.2]);
  } else {
    for (const s of [-1, 1]) { k.span(bronze, s * 4, 0, E, s * 4.3, 12, 32); k.box(gold, s * 4, 0, E, 0.4, 4.6, 0.7); for (let z = 20; z < 31; z += 2.5) k.box(cove2, s * 3.97, 1, z, 0.04, 9, 0.12, { b: 0 }); }
    k.span(dark, -4, 0, 32, 4, 12, 32.3); k.floor(dark, -4, E, 4, 32, 12, { down: true });
    k.span(cream, -4, 5.6, 29, 4, 6, 32); k.box(gold, 0, 6, 29, 8, 1, 0.06);
    const stepM = k.m('brushed_metal', '#6a6a6a');
    for (const x of [-1.1, 1.1]) {
      const z0 = 19.5, z1 = 29, rise = 6;
      k.beam(stepM, [x, -0.2, z0], [x, rise - 0.2, z1], 1.3, 0.4);
      for (const s of [-0.72, 0.72]) {
        k.beam('steel', [x + s, 0, z0 - 0.5], [x + s, rise, z1 - 0.5], 0.2, 0.7);
        k.beam('glass', [x + s, 0.6, z0 - 0.3], [x + s, rise + 0.6, z1 - 0.3], 0.03, 0.8);
        k.beam('rubber', [x + s, 1.05, z0 - 0.3], [x + s, rise + 1.05, z1 - 0.3], 0.09, 0.06);
      }
    }
    k.quad(k.text('BELLAVISTA', 6, 1, { fg: '#ffe0b0', bg: '#1a1410', glow: 2, px: 512 }), 0, 6.05, 28.95, 5, 0.85, { ry: PI });
    lustre(false, 0, 11, 24, 1.6);
    k.light([0, 6, 23], '#ffe0c0', 60, 16);
  }
  // crystal fringe over the entrance
  k.box(gold, 0, 4.45, E - 0.4, 8, 0.15, 0.5);
  if (rich) { k.flat(() => { for (const z of [E - 0.62, E - 0.3]) k.quad(fringeM, 0, 3.7, z, 8, 0.75, { su: 5.3 }); for (let i = 0; i < 40; i += k.lo ? 2 : 1) k.ball(bulb, -3.9 + i * 0.2, 4.4, E - 0.46, 0.045, 1, 6); }); }
  else { const fringe = k.glow('#ffd9a0', 1.6); for (let i = 0; i < 40; i++) k.box(fringe, -3.9 + i * 0.2, 4.1, E - 0.6, 0.04, 0.35, 0.04, { b: 0 }); }

  // ---- tables
  const over = (x, z, main) => {
    if (!main) { k.rod(gold, [x, 4.6, z], [x, H, z], 0.02, 4); lustre(false, x, rich ? 4.7 : H, z, rich ? 1.15 : 1); }
    k.light([x, 3.4, z + 0.3], '#ffead4', main ? 24 : 22, 8, { at: [x, 0, z], angle: 0.75, pen: 0.8, shadow: !!main, priority: main ? 4 : 1, glow: 0.4 });
    if (main) k.shaft([x, 3.6, z], [x, 0.9, z], 1.3, '#ffe2c0', 0.2);
  };
  const stool = (x, z, ry, lo, alt) => (rich ? k.model(lo || k.lo ? 'chair_lo' : alt ? 'chair2' : 'chair', x, 0, z, ry) : k.model(lo || k.lo ? 'stool_lo' : 'stool', x, 0, z, ry));
  const spot = (x, z, tx, tz, clip, list = spots) => { const p = k.world(x, 0, z), q = k.world(tx, 0, tz); list.push([p[0], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), clip]); };
  const chips = (x, z, n = 4) => (T ? T.pile(x, 0.95, z, k.detail < 3 ? 1 : n) : k.model('chipset', x, 0.95, z, r() * 6));
  const cards = (x, z, ry) => (T ? T.hand(x, 0.95, z, ry, r.int(2, 3)) : k.model('cards', x, 0.95, z, ry));
  const bj = (seats, busy, main) => {
    if (rich) {
      k.model(main || k.detail >= 3 ? 'table' : 'table_lo', 0, 0, 0, 0, 1, F);
      for (let i = 0; i < 14; i += main ? 1 : k.detail < 3 ? 3 : 2) T.row(-0.3575 + i * 0.055, 0.955, -0.64, main ? r.int(40, 72) : 64, [0, 0, 1, 1, 2, 2, 2, 4, 4, 3, 3, 6, 7, 5][i], 0.021, !main);
      if (main || k.detail >= 2) { k.model('shoe', 0.72, 0.95, -0.42, -0.6); k.model('discard', -0.7, 0.95, -0.42, 0.5); }
      if (main || !k.lo) k.model('limitsign', -1.0, 0.95, -0.5, 0.5, 1, { limit: [signs, signCell(320, 512, 128, 128)] });
    } else k.model('bjtable', 0, 0, 0, 0, 1, F);
    for (const [x, z] of seats) {
      const ry = Math.atan2(-x * 0.5, -z - 0.5); stool(x, z, ry, !main && k.detail < 3, true);
      const cx = x * 0.75, cz = -0.7 + Math.sqrt(Math.max(0, 1.04 ** 2 - (cx / 0.94) ** 2));
      if (busy || (!main && r() < 0.5) || (main && !T)) { chips(cx, cz - 0.02, 3); cards(cx * 0.85, cz - 0.25, ry); }
      if (rich && (main ? x > 0.5 : busy && k.detail >= 3)) k.model(r() < 0.5 ? 'tumbler' : 'flute', cx + 0.2, 0.95, cz - 0.12);
      if (busy && r() < 0.85) spot(x, z, cx, -0.5, 'sit_table');
    }
    if (main && T) { chips(0.72, 0.3, 3); cards(0.6, 0.12, -0.4); }
    if (!main) cards(0, -0.1, 0);
    if (busy) { spot(0, -1.2, 0, 0, 'deal'); if (r() < 0.7) spot(r.range(-1, 1), 2.1, 0, 0, r.pick(['idle', 'arms_crossed', 'talk'])); }
  };
  const SEATS = [[-0.95, 1.05], [0, 1.25], [0.95, 1.05]];
  k.at(0, 0, 0.15, 0, () => bj([[-0.9, 1.15], [0, 1.25], [0.9, 1.15]], false, true));
  if (T) liveTable(k, T, { y: 0.952, shoe: [0.66, 1.0, -0.18] });
  else { k.model('chipset', 0.12, 0.95, 0.55, 1); k.model('chipset', -0.1, 0.95, 0.58, 2); }
  if (rich) k.at(-0.78, 0.95, 0.12, 0.6, () => { k.model('rack', 0, 0, 0, 0, 0.8); for (let i = 0; i < 5; i++) T.row(-0.08 + i * 0.04, 0.01, -0.11, 56 - (i % 2) * 16, [2, 4, 3, 1, 6][i], 0.018); });
  over(0, 0.3, true);
  k.at(8, 0, -3.85, 0, () => bj(SEATS, true)); over(8, -4);
  const craps = (busy) => {
    k.model('craps', 0, 0, 0, 0, 1, F);
    if (busy) for (const [x, z] of [[1.4, -1], [1.4, 0.6], [-1.4, 0.8], [-1.4, -1.2], [0, 2.5], [0.3, -2.5], [1.45, 1.5], [-1.45, -0.2]]) spot(x, z, 0, z * 0.5, r() < 0.3 ? 'cheer' : r.pick(['idle', 'clap', 'talk']));
  };
  k.at(-8, 0, -4, 0, () => craps(!flash)); over(-8, -4, flash);
  if (flash) for (let i = 0; i < 8; i++) { const a = 3.3 + i * 0.36; spots.push([-8 + Math.sin(a) * 3.8, -4 + Math.cos(a) * 4.2, a + PI, i % 2 ? 'cheer' : 'clap']); }

  // ---- machines
  const glows = LIGHTS.map(c => k.neon(c, 2.2));
  const wheels = [];
  const machine = (x, t, hero, kind) => {
    if (!rich) {
      k.model('slot', x, 0, 0, 0, 1, { glow: glows[t] });
      k.quad(scrMat, x, 1.02, 0.125, 0.56, 0.5, { cell: cell(t), rx: -0.07 }); k.quad(scrMat, x, 1.63, 0.15, 0.6, 0.3, { cell: cell(8 + t) });
      return;
    }
    const name = k.pick(kind, !(hero ? k.detail >= 3 : k.detail >= 4));
    k.model(name, x, 0, 0, 0, 1, { glow: glows[t], scr: [scrMat, cell(t)], top: [scrMat, cell(8 + t)], belly: [signs, signCell(t * 128, 384, 128, 128)], deck: [signs, signCell(0, 512, 256, 64)] });
  };
  const bank = (w, d, both, seed, hero) => {
    const n = Math.floor(w / 0.8), th = seed % 8, kind = seed % 3 === 1 ? 'stepper' : 'vslot';
    for (const side of both ? [1, -1] : [1]) k.at(0, 0, both ? side * 0.3 : 0, side > 0 ? 0 : PI, () => {
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * w / n, t = (th + (i >> 2) * 3 + (side < 0 ? 5 : 0)) % 8;
        machine(x, t, hero, kind);
        if (!k.min || i % 2) stool(x, 0.9, PI + r.range(-0.2, 0.2), !(hero && k.detail >= 3));
        if (r() < (hero ? 0.6 : 0.4)) spot(x, 0.9, x, 0, 'sit', hero ? near : spots);
      }
      k.light([0, 2.0, 1.5], LIGHTS[th], hero ? 9 : 8, 7, { glow: 0.3, priority: hero ? 1 : 0, motivate: false });
    });
    if (both) {
      if (rich) { const s = Math.min(1, w / 4.6); k.model('marquee', 0, 1.95, 0, 0, [s, 1, 1], { board: [signs, signCell(0, (seed % 4) * 96, 1024, 96)], bulb }); }
      else {
        k.box(bronze, 0, 2.1, 0, w * 0.6, 0.9, 0.3);
        const jp = k.text('MEGA JACKPOT  $1,250,000', 8, 1.2, { fg: '#ffe060', bg: '#401018', glow: 1.4, font: SANS, weight: 900, px: 512 });
        for (const s of [1, -1]) k.quad(jp, 0, 2.2, s * 0.16, w * 0.56, 0.7, { ry: s > 0 ? 0 : PI });
      }
    }
  };
  k.at(-10, 0, 8, 0, () => bank(8, 1.2, true, 0, true)); k.at(10, 0, 8, 0, () => bank(8, 1.2, true, 5, true));

  let seed = 2;
  k.dress({
    bjtable(k, w, h, d) { const p = k.world(0, 0, 0), close = Math.abs(p[0] - 8) < 0.1; if (close) k.at(0, 0, 0.15, 0, () => bj(SEATS, true)); else bj(SEATS, true); over(p[0], p[2]); },
    crapstable() { const p = k.world(0, 0, 0); craps(true); over(p[0], p[2]); },
    roulette() {
      const p = k.world(0, 0, 0); k.model('roulette', 0, 0, 0, 0, 1, F); over(p[0], p[2]);
      for (let i = 0; i < 6; i++) { const x = -0.1 + (i % 4) * 0.36, z = r.range(-0.3, 0.3); if (T) T.stack(x, 0.94, z, r.int(3, 10)); else if (i < 4) k.model('chipset', x, 0.94, z, i); }
      const wh = k.group(() => k.model('wheel')); wh.position.set(p[0] - 1, 0.98, p[2]); wheels.push(wh);
      if (rich) { k.cyl(gold, -1.5, 0.9, -0.6, 0.02, 0.9, { seg: 6 }); k.box(bronze, -1.5, 1.7, -0.6, 0.3, 0.6, 0.06); for (const s of [1, -1]) k.quad(signs, -1.5, 1.72, -0.6 + s * 0.035, 0.27, 0.56, { ry: s > 0 ? 0 : PI, cell: signCell(256, 512, 64, 128) }); }
      for (const x of [-0.6, 0.2, 1.0]) { stool(x, 1.3, PI, true); if (x !== -0.6 || r() < 0.5) spots.push([p[0] + x, p[2] + 1.3, PI, 'sit_table']); }
      spots.push([p[0] - 0.3, p[2] - 1.25, 0, 'deal']);
    },
    podium() { k.model('podium'); },
    slots(k, w, h, d, o) { bank(w, d, o.both, seed += 3, o.hero); },
    bigwheel() { if (rich) { k.model('bigwheel', 0, 0, 0, 0, 1, { bulb }); spot(0.4, 1.2, 0, 0, 'cheer'); spot(-0.6, 1.4, 0, 0, 'idle'); } else k.box(bronze, 0, 0, 0, 1.6, 2.5, 0.6); },
    kiosk() { if (rich) k.model('kiosk', 0, 0, 0, 0, 1, { scr: [scrMat, cell(3)], top: [signs, signCell(0, 576, 256, 64)], glow: glows[3] }); else k.box(bronze, 0, 0, 0, 0.7, 1.9, 0.6); },
    column() {
      if (rich) { k.model('pillar', 0, 0, 0, 0, [1, 1.08, 1], { bulb }); k.cyl(cove, 0, 3.75, 0, 0.5, 0.06, { open: true }); return; }
      k.model('column', 0, 0, 0, 0, [1, 1, 1]);
      k.cyl(cove, 0, 3.9, 0, 0.475, 0.08, { open: true }); k.cyl(gold, 0, 3.8, 0, 0.48, 0.06);
    },
    barcounter(k, w, h, d, o) {
      if (rich) {
        const wood = k.m('wood_dark');
        k.box(wood, 0, 0, 0, w, h - 0.06, d - 0.1); k.box('marble_dark', 0, h - 0.06, 0.03, w + 0.1, 0.06, d + 0.1, { b: 0.02 });
        k.panel(wood, 0, 0.12, d / 2 - 0.06, w - 0.1, h - 0.3, { cols: Math.round(w / 0.8) }); k.rod('brass', [-w / 2, 0.2, d / 2 + 0.1], [w / 2, 0.2, d / 2 + 0.1], 0.025);
        k.box(k.glow('#ffb060', 1.8), 0, h - 0.1, d / 2 - 0.04, w, 0.03, 0.03, { b: 0 });
        k.box(wood, 0, 0, -1.05, w, 1.1, 0.25); k.box(wood, 0, 3.1, -1.05, w + 0.2, 0.3, 0.3);
        for (const s of [-1, 0, 1]) k.box(wood, s * w / 2, 1.1, -1.05, 0.16, 2, 0.25);
        for (const s of [-1, 1]) k.quad(bar, s * w / 4, 1.1, -1.15, w / 2 - 0.16, 2.0, { cell: s < 0 ? [0, 0, 1, 1] : [1, 0, 0, 1] });
        for (let i = 0; i < 5; i++) k.model(i % 2 ? 'flute' : 'tumbler', -1.5 + i * 0.7, h, 0.2);
      } else {
        FURN.barcounter(k, w, h, d, o);
        k.box(k.glow('#ffc890', 0.9), 0, 1.2, -1.15, w, 2.2, 0.05, { b: 0 });
        for (let j = 0; j < 3; j++) { k.box('glass', 0, 1.5 + j * 0.55, -1.0, w, 0.03, 0.3, { b: 0 }); bottles(k, 0, 1.53 + j * 0.55, -1.0, w - 0.4, k.lo ? 14 : 30); }
      }
      for (let i = 0; i < 6; i++) { stool(-2.5 + i, 1.0, PI, true); if (i % 3 !== 1) spot(-2.5 + i, 1.0, -2.5 + i, 0, 'sit'); }
      spot(0.5, -0.75, 0.5, 1, 'idle');
      k.light([0, 3, 1], '#ffc890', 14, 9);
    },
    cagewall(k, w, h, d) { k.box(bronze, 0, 0, 0, w + 0.1, 3.6, d); k.box(gold, 0, 3.5, 0, w + 0.2, 0.12, d); },
  });

  // ---- cashier's cage
  k.box(bronze, 0, 0, -14, 8.4, 1.12, 1.2); k.panel(k.m('wood_dark'), 0, 0.1, -13.4, 8.2, 0.95, { cols: 8 });
  k.box('marble_dark', 0, 1.12, -13.95, 8.6, 0.08, 1.4, { b: 0.02 });
  k.box(bronze, 0, 3.0, -14, 8.6, 1.0, 1.3); k.trim(gold, 0, 3.95, -13.35, 8.7, 'cornice', 0.2, 0.25); k.box(gold, 0, 2.95, -13.36, 8.6, 0.08, 0.06);
  if (rich) k.quad(signs, 0, 3.12, -13.34, 3.4, 0.76, { cell: signCell(448, 512, 576, 128) });
  else k.quad(k.text('CASHIER', 5, 1, { fg: '#ffd070', bg: '#1c0e08', glow: 2, px: 512, border: '#c89040' }), 0, 3.15, -13.34, 3.6, 0.7);
  for (let i = 0; i <= 4; i++) k.box(bronze, -4 + i * 2, 1.2, -14.2, 0.18, 1.8, 0.3);
  for (let i = 0; i < 4; i++) {
    const x = -3 + i * 2;
    for (let j = -7; j <= 7; j++) { const bx = x + j * 0.12; if (Math.abs(j) < 3) k.cyl('brass', bx, 1.75, -14.2, 0.012, 1.25, { seg: 5 }); else k.cyl('brass', bx, 1.2, -14.2, 0.012, 1.8, { seg: 5 }); }
    k.box('brass', x, 1.75, -14.2, 1.8, 0.04, 0.04); k.box('brass', x, 2.5, -14.2, 1.8, 0.04, 0.04);
    k.box('brass', x, 1.2, -14.1, 0.5, 0.02, 0.4);
    if (i !== 2) spots.push([x, -15.0, 0, 'idle']);
  }
  k.box(k.glow('#ffe0b8', 0.3), 0, 1.3, -17.9, 7.6, 1.8, 0.05, { b: 0 });
  for (let j = 0; j < 3; j++) { k.box(bronze, 0, 1.4 + j * 0.5, -17.7, 7.6, 0.04, 0.4); for (let i = 0; i < 24; i++) k.box(k.vc('plastic', ['#a82020', '#1e6a40', '#202024', '#e0b020', '#5a3a90'][(i + j) % 5]), -3.5 + i * 0.3, 1.44 + j * 0.5, -17.7, 0.24, 0.08 + ((i * 7) % 3) * 0.04, 0.25, { b: 0 }); }
  k.light([0, 2.8, -15.5], '#ffe0c0', 16, 8); k.light([0, 3.8, -12], '#ffe2c0', 24, 9, { at: [0, 1, -13.5], angle: 0.9 });
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.model('stanchion', s * 2.4, 0, -12.6 + i * 1.5); for (let i = 0; i < 2; i++) { const z = -12.6 + i * 1.5; k.tube(k.m('velvet'), [[s * 2.4, 0.92, z], [s * 2.4, 0.72, z + 0.75], [s * 2.4, 0.92, z + 1.5]], 0.025); } }

  for (const s of [-1, 1]) { if (rich) { k.model('urn2', s * 3.4, 0, 16.8); bloom(2, s * 3.4, 1.7, 16.8, 1.5); bloom(0, s * 3.4, 1.35, 16.8, 1.0); } else { k.model('urn', s * 3.4, 0, 16.8, 0, 0.9, { stone: gold }); blooms(k, s * 3.4, 1.5, 16.8, 0.45, 30, ['#f0d8c8']); } }
  for (const [x, z] of [[2.5, -2.5], [-3, 3], [-8, -7], [8, -7], [3, -12]]) k.ball(k.m('lacquer', '#0a0a0a'), x, H - 0.05, z, 0.16, 1, 10);

  // light over the aisles
  for (const [x, z] of [[0, 7], [0, 13], [-9, 5.5], [9, 5], [0, -6], [-11, -7], [11, -4]]) k.light([x, 4.4, z], '#ffe0c0', 14, 11, { at: [x, 0, z], angle: 1.2, pen: 1, glow: 0.2 });
  k.light([1.5, 2.8, 3.5], '#ffe4c8', 7, 8, { at: [0, 1.3, 1.2], angle: 0.8, glow: 0, priority: 2 });
  k.light([-1.8, 2.6, -1.5], '#ffe4c8', 8, 6, { at: [0, 1.4, 1.3], angle: 0.7, glow: 0, priority: 2 });

  k.clutter('casino', [-16, -16, 16, 16], { count: 40, only: ['ticket', 'chips', 'cards'], avoid: [[-5, -4, 6, 18], [-2.5, -14, 2.5, 0]] });
  // knots of people talking between the games
  const knot = (x, z, n, list = spots) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + x; list.push([x + Math.sin(a) * 0.55, z + Math.cos(a) * 0.55, a + PI, ['talk', 'listen', 'laugh_loop', 'idle'][(i + n) % 4]]); } };
  for (const [x, z, n] of [[-3.0, 10.6, 2], [3.0, 11.2, 3], [-3.1, 16.0, 2], [2.9, 9.0, 2], [-6.2, 10.8, 3], [7.5, 10.8, 2], [-2.6, 7.8, 2]]) knot(x, z, n, near);
  for (const [x, z, n] of [[-12, -7.5, 2], [12.5, -11.2, 3], [15.5, -6, 2], [-11, 0, 2], [-5.5, 1.0, 2], [6.2, -0.6, 2], [-11.5, 10.8, 3], [12, 10.8, 3], [-14.5, -12, 2], [3.5, -10.8, 2], [-1.5, -11.5, 2]]) knot(x, z, n);
  // Dealers and players at the tables first, then whoever is nearest the action.
  const tables = spots.filter(s => s[3] === 'deal' || s[3] === 'sit_table'), rest = spots.filter(s => !tables.includes(s)).sort((a, b) => Math.hypot(a[0], a[1] - 4) - Math.hypot(b[0], b[1] - 4) + r.range(-3, 3));
  const order = []; const A1 = r.shuffle(near), B1 = r.shuffle(tables);
  while (A1.length || B1.length || rest.length) { if (B1.length) order.push(B1.pop()); if (A1.length) order.push(A1.pop()); if (rest.length) order.push(rest.shift()); }
  k.crowd(rich ? 84 : 34, { kind: 'casino', dodge: true, share: [0, 0.2, 0.36, 1, 1.3] }, order);

  // spinning wheels, flickering slots, and a red light while the pit boss watches
  const eye = k.light([0, 3.4, -2.5], '#ff3020', 0.01, 8, { glow: 0, bake: false, priority: 3 });
  const g0 = scrMat.emissiveIntensity;
  k.tick((dt, t) => { for (const w of wheels) w.rotation.y += dt * 1.5; scrMat.emissiveIntensity = g0 * (1 + Math.sin(t * 3) * 0.08); });
  return k.done({ cues: { watch: on => eye.set({ power: on ? 10 : 0.01 }) } });
}
