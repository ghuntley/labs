// The pet: a soft, scheming gumdrop drawn from its feet up.
import { INK, TAU, ell, circ, fs, line, curve, limb, poly, sparkle, rr } from './paint.js';
import { SKINS } from './content.js';

function bodyPath(c, w, h, lean = 0) {
  // Gumdrop: wide soft base, narrower crown.
  c.beginPath();
  c.moveTo(-w * 0.5, -h * 0.28);
  c.bezierCurveTo(-w * 0.56, -h * 0.72, -w * 0.3 + lean, -h, lean, -h);
  c.bezierCurveTo(w * 0.3 + lean, -h, w * 0.56, -h * 0.72, w * 0.5, -h * 0.28);
  c.bezierCurveTo(w * 0.47, -h * 0.02, w * 0.3, 0, 0, 0);
  c.bezierCurveTo(-w * 0.3, 0, -w * 0.47, -h * 0.02, -w * 0.5, -h * 0.28);
  c.closePath();
}

/**
 * o: { x, y, s, face, t, sx, sy, rot, skin, muts, mood, lookX, lookY, walk, air, talk, blink,
 *      lag, lagY, flash, alpha, stage, kick, armsUp }
 * mood: idle happy smug shock hurt sad sleep shout chew strain love dizzy angry
 */
export function drawPet(c, o) {
  const sk = SKINS[o.skin] ?? SKINS[0];
  const m = o.muts ?? [];
  const has = k => m.includes(k);
  const t = o.t ?? 0, face = o.face ?? 1, mood = o.mood ?? 'idle';
  const stage = o.stage ?? Math.min(4, m.length);
  const grow = 1 + stage * 0.045;
  const s = (o.s ?? 1) * grow;
  const W = 70 * (has('cheeks') ? 1.1 : 1), H = 66;
  const lw = 4.2;
  const lag = o.lag ?? 0, lagY = o.lagY ?? 0;
  const breathe = Math.sin(t * 3.2) * 0.018;

  c.save();
  c.translate(o.x, o.y);
  if (o.alpha != null) c.globalAlpha *= o.alpha;
  c.scale(s * (o.sx ?? 1) * (1 - breathe), s * (o.sy ?? 1) * (1 + breathe));
  if (o.rot) { c.translate(0, -H / 2); c.rotate(o.rot); c.translate(0, H / 2); }
  c.scale(face, 1);
  const body = o.flash ? '#ffffff' : sk.body, shade = o.flash ? '#ffffff' : sk.shade, belly = o.flash ? '#ffffff' : sk.belly;
  const lift = 5;
  c.translate(0, -lift);

  // ---- behind the body ----
  if (has('tail')) {
    const sw = Math.sin(t * (o.kick ? 60 : 9)) * 8 + lagY * 0.5;
    limb(c, -W * 0.35, -16, -W * 0.85, -14 + sw, -W * 0.86, -40 + sw + lag * 0.3, 11, '#ff9d3f', lw);
    c.save(); c.translate(-W * 0.86, -42 + sw + lag * 0.3); c.rotate(t * (o.kick ? 40 : 8));
    for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); ell(c, 9, 0, 10, 5); fs(c, i ? '#ffe14d' : '#ff5d5d', 3); }
    circ(c, 0, 0, 4); fs(c, '#fff', 3); c.restore();
  } else {
    circ(c, -W * 0.5, -15 + lagY * 0.2, 8); fs(c, shade, lw);
  }
  if (has('fins')) {
    const fl = Math.sin(t * 8) * 3;
    c.beginPath(); c.moveTo(-W * 0.12, -H * 0.9); c.quadraticCurveTo(-W * 0.5, -H * 1.5 + fl, -W * 0.86, -H * 1.3 + fl);
    c.quadraticCurveTo(-W * 0.6, -H * 0.9, -W * 0.5, -H * 0.5); c.closePath(); fs(c, '#35c6e8', lw);
    curve(c, -W * 0.42, -H * 0.85, -W * 0.55, -H * 1.1, -W * 0.74, -H * 1.22 + fl, 2.5, '#1676b8');
  }
  if (has('spikes')) {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * (0.98 - i * 0.2), r0 = 0.86;
      const bx = Math.cos(a) * W * 0.5 * r0, by = -H * 0.42 + Math.sin(a) * H * 0.58 * r0;
      const nx = Math.cos(a), ny = Math.sin(a), L = 22 + (i % 2) * 6;
      poly(c, [bx - ny * 9, by + nx * 9, bx + nx * L - lag * 0.2, by + ny * L, bx + ny * 9, by - nx * 9]);
      fs(c, i % 2 ? '#ff4f6d' : '#c6f53d', lw);
    }
  }
  if (has('ears')) {
    for (const d of [-1, 1]) {
      c.save(); c.translate(d * 14, -H + 8);
      c.rotate(d * 0.28 - lag * 0.03 + Math.sin(t * 4 + d) * 0.05 + (mood === 'sad' ? d * 0.9 : 0));
      const L = 46 - Math.max(-8, Math.min(10, lagY * 0.4));
      c.beginPath(); c.moveTo(-9, 0); c.bezierCurveTo(-14, -L, 12, -L - 8, 9, 0); c.closePath(); fs(c, body, lw);
      c.beginPath(); c.moveTo(-4, -4); c.bezierCurveTo(-7, -L + 10, 6, -L + 6, 4, -4); c.closePath(); fs(c, '#ff9fbd', 0);
      c.restore();
    }
  }
  if (has('antenna')) {
    const sw = -lag * 0.8 + Math.sin(t * 5) * 3;
    const bx = has('ears') || has('crown') ? -24 : -8;
    c.beginPath(); c.moveTo(bx, -H + 10);
    for (let i = 1; i <= 6; i++) c.lineTo(bx + (i % 2 ? 6 : -6) + (sw * i) / 6 - i, -H + 10 - i * 6);
    c.lineWidth = 4; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    const on = Math.sin(t * 7) > 0;
    circ(c, bx + sw - 6, -H - 32, 8); fs(c, on ? '#5ff5ff' : '#2aa7d8', lw);
    circ(c, bx + sw - 8, -H - 35, 2.5); fs(c, '#fff', 0);
  }

  // ---- feet ----
  const walk = o.walk ?? 0, moving = o.moving ?? 0;
  for (const d of [-1, 1]) {
    const ph = walk + (d > 0 ? Math.PI : 0);
    let fx = d * 15 + Math.cos(ph) * 7 * moving, fy = 1 - Math.max(0, Math.sin(ph)) * 7 * moving;
    if (o.air) { fx = d * 17 + (d > 0 ? 3 : -2); fy = d > 0 ? -1 : 4; }
    if (o.kick && d > 0) { fx = 36; fy = -14; }
    ell(c, fx, fy, 12, 8); fs(c, has('fins') ? '#35c6e8' : shade, lw);
  }

  // ---- body ----
  const lean = 3;
  bodyPath(c, W, H, lean); c.fillStyle = shade; c.fill();
  c.save(); c.clip();
  c.save(); c.translate(5, -7); bodyPath(c, W * 0.97, H * 0.97, lean); c.fillStyle = body; c.fill(); c.restore();
  ell(c, 8, -13, 21, 15); c.fillStyle = belly; c.fill();
  if (has('chili')) {
    c.globalAlpha *= 0.8 + Math.sin(t * 6) * 0.15;
    c.beginPath(); c.moveTo(-8, 2);
    for (let i = 0; i <= 8; i++) c.lineTo(-6 + i * 3.6, i % 2 ? -20 - (i % 4) * 2 - Math.sin(t * 9 + i) * 3 : -8);
    c.lineTo(24, 2); c.closePath(); c.fillStyle = '#ff7a2a'; c.fill();
  }
  c.restore();
  ell(c, -15, -H + 15, 9, 5, -0.6); c.fillStyle = 'rgba(255,255,255,.75)'; c.fill();
  bodyPath(c, W, H, lean); fs(c, null, lw);

  if (!has('ears') && !has('crown') && !has('antenna') && !has('spikes') && !has('chili')) {
    // the factory sprout
    const sw = -lag * 0.5 + Math.sin(t * 3) * 2;
    curve(c, 3, -H + 1, 2 + sw * 0.3, -H - 10, 6 + sw, -H - 13, 4);
    c.save(); c.translate(6 + sw, -H - 13); c.rotate(-0.5 + Math.sin(t * 3) * 0.1);
    ell(c, 7, 0, 9, 5); fs(c, '#7ed957', 3.2); c.restore();
  }
  if (has('chili')) {
    const fx = has('crown') || has('ears') ? 20 : 4, fl = 1 + Math.sin(t * 17) * 0.12;
    c.save(); c.translate(fx, -H + 4); c.scale(fl, 2 - fl); c.rotate(-lag * 0.03);
    c.beginPath(); c.moveTo(-11, 2); c.bezierCurveTo(-14, -12, -2, -14, -3 - lag * 0.3, -28); c.bezierCurveTo(10, -18, 14, -8, 11, 2); c.closePath(); fs(c, '#ff6a2a', 3.5);
    c.beginPath(); c.moveTo(-5, 0); c.bezierCurveTo(-6, -7, 0, -8, 0, -15); c.bezierCurveTo(5, -9, 7, -5, 5, 0); c.closePath(); fs(c, '#ffd84d', 0);
    c.restore();
  }

  // ---- face ----
  const fx = 8, ey = -H * 0.56;
  const lx = (o.lookX ?? 0.4) * 2.5, ly = (o.lookY ?? 0) * 2.5;
  const big = has('eyes');
  const blink = o.blink ? 0.1 : 1;
  // cheeks
  for (const d of [-1, 1]) {
    if (has('cheeks')) { ell(c, fx + d * 24 - 1, ey + 13, 11, 9); fs(c, body, 3.2); ell(c, fx + d * 24 - 1, ey + 12, 7, 5); c.fillStyle = sk.cheek; c.globalAlpha *= 0.8; c.fill(); c.globalAlpha /= 0.8; }
    else { c.save(); c.globalAlpha *= 0.7; ell(c, fx + d * 22, ey + 10, 6.5, 4.2); c.fillStyle = sk.cheek; c.fill(); c.restore(); }
  }
  for (const d of [-1, 1]) drawEye(c, fx + d * (big ? 13 : 12), ey - (big ? 2 : 0), d, mood, big, blink, lx, ly, t);
  drawMouth(c, fx + 1, ey + 12, mood, o.talk ?? 0, t, has);

  // ---- arms ----
  const up = o.armsUp ?? (mood === 'happy' || mood === 'shout' || mood === 'love' ? 1 : 0);
  for (const d of [-1, 1]) {
    let ax = d * (W * 0.5) + 2, ay = -22 + Math.sin(walk + d) * 3 * moving;
    if (up) { ay = -36 + Math.sin(t * 20 + d) * 3; ax = d * (W * 0.54) + 2; }
    if (o.kick && d > 0) { ax = W * 0.62; ay = -28; }
    if (has('fins')) { c.save(); c.translate(ax, ay); c.rotate(d * (up ? -0.8 : 0.5)); ell(c, d * 4, 0, 11, 6); fs(c, '#35c6e8', 3.4); c.restore(); }
    else { ell(c, ax, ay, 7.5, 8.5, d * 0.4); fs(c, body, 3.6); }
  }

  // ---- on top ----
  if (has('horn')) {
    c.save(); c.translate(fx + 13, ey + 15); c.rotate(-0.12 + (mood === 'shout' ? Math.sin(t * 50) * 0.06 : 0.25));
    if (mood !== 'shout') c.scale(0.62, 0.62);
    poly(c, [0, -4, 24, -14, 24, 14, 0, 4]); fs(c, '#ffcf3f', 3.6);
    ell(c, 24, 0, 5, 14); fs(c, '#e0452f', 3.6);
    c.restore();
  }
  if (has('crown')) {
    c.save(); c.translate(3, -H + 3); c.rotate(-0.12 - lag * 0.015);
    poly(c, [-18, 4, -21, -18, -9, -8, 0, -24, 9, -8, 21, -18, 18, 4]); fs(c, '#ffd23f', lw);
    const cols = ['#ff4f9d', '#4fe0ff', '#8dff5a'];
    for (let i = 0; i < 3; i++) { circ(c, -10 + i * 10, -2, 3.6); fs(c, cols[(i + Math.floor(t * 5)) % 3], 2); }
    c.restore();
  }
  if (has('halo')) {
    const hy = -H - (has('ears') ? 58 : has('crown') || has('antenna') || has('spikes') ? 44 : 24) + Math.sin(t * 3) * 3;
    c.save(); c.globalAlpha *= o.haloOff ? 0.3 : 1;
    ell(c, 3 - lag * 0.4, hy, 22, 6.5); fs(c, null, 10); fs(c, null, 5, '#fff07a');
    c.restore();
  }
  c.restore();
}

function drawEye(c, x, y, d, mood, big, blink, lx, ly, t) {
  const k = big ? 1.45 : 1;
  if (mood === 'happy' || mood === 'chew') { curve(c, x - 6 * k, y + 3, x, y - 8 * k, x + 6 * k, y + 3, 4.2); return; }
  if (mood === 'sleep') { curve(c, x - 6 * k, y, x, y + 6, x + 6 * k, y, 4); return; }
  if (mood === 'hurt' || mood === 'strain') { line(c, [x + d * 5, y - 6, x - d * 5, y, x + d * 5, y + 6], 4.2); return; }
  if (mood === 'love') {
    c.save(); c.translate(x, y); const p = 7 * k * (1 + Math.sin(t * 12) * 0.12);
    c.beginPath(); c.moveTo(0, p * 0.9); c.bezierCurveTo(-p * 1.6, -p * 0.1, -p * 0.8, -p * 1.4, 0, -p * 0.4); c.bezierCurveTo(p * 0.8, -p * 1.4, p * 1.6, -p * 0.1, 0, p * 0.9);
    fs(c, '#ff3f7a', 3); c.restore(); return;
  }
  if (mood === 'dizzy') {
    c.beginPath(); for (let a = 0; a < 12; a += 0.5) { const r = a * 0.65 * k; c.lineTo(x + Math.cos(a + t * 10) * r, y + Math.sin(a + t * 10) * r); }
    c.lineWidth = 2.8; c.strokeStyle = INK; c.stroke(); return;
  }
  if (mood === 'shock') {
    ell(c, x, y - 1, 8.5 * k, 10.5 * k); fs(c, '#fff', 3.4); circ(c, x + lx * 0.6, y + ly * 0.6, 3.2); fs(c, INK, 0); return;
  }
  const rx = 6.4 * k * (big ? 1.15 : 1), ry = 8.6 * k * (big ? 1.05 : 1) * blink;
  if (big && blink > 0.5) {
    ell(c, x, y, rx + 2, ry + 2); fs(c, '#fff', 3.2);
    ell(c, x + lx * 0.7, y + ly * 0.7 + 1, rx * 0.86, ry * 0.86); fs(c, INK, 0);
    ell(c, x + lx * 0.7, y + 5, rx * 0.55, ry * 0.3); fs(c, '#7a4fd0', 0);
    circ(c, x + lx * 0.7 + 3, y + ly - 4, 4.6); fs(c, '#fff', 0);
    circ(c, x + lx * 0.7 - 4, y + ly + 4, 2.2); fs(c, '#fff', 0);
    sparkle(c, x + 5, y + 3, 3 + Math.sin(t * 8 + d), '#fff');
  } else {
    ell(c, x + lx * 0.6, y + ly * 0.6, rx, ry); fs(c, INK, 0);
    if (blink > 0.5) { circ(c, x + lx * 0.6 + 2, y + ly * 0.6 - 3.4, 2.9); fs(c, '#fff', 0); circ(c, x + lx * 0.6 - 2.2, y + ly * 0.6 + 3.4, 1.4); fs(c, '#fff', 0); }
  }
  if (mood === 'smug' || mood === 'angry' || mood === 'shout') {
    // scheming lids
    const inner = mood === 'smug' ? 1 : 5, outer = mood === 'smug' ? -3 : -6;
    if (mood === 'smug') { line(c, [x - 8 * k, y - ry - 1 + (d > 0 ? -3 : 2), x + 8 * k, y - ry - 1 + (d > 0 ? -5 : 3)], 3.6); }
    else line(c, [x + d * 8 * k, y - ry + outer + 2, x - d * 7 * k, y - ry + inner + 2], 4.4);
  } else if (mood === 'sad') {
    line(c, [x + d * 7 * k, y - ry + 1, x - d * 6 * k, y - ry - 5], 3.6);
    if (d > 0) { const ty = y + 10 + ((t * 20) % 10); ell(c, x + 6, ty, 3, 4.5); fs(c, '#6fd0ff', 2); }
  }
}

function drawMouth(c, x, y, mood, talk, t, has) {
  const tongue = has('tongue');
  switch (mood) {
    case 'shout': {
      const r = 9 + Math.sin(t * 40) * 1.5;
      ell(c, x, y + 4, 10, r); fs(c, '#8a1840', 3.6);
      ell(c, x, y + 4 + r * 0.5, 6, r * 0.35); fs(c, '#ff7a9a', 0);
      return;
    }
    case 'happy': case 'love':
      c.beginPath(); c.moveTo(x - 9, y - 1); c.quadraticCurveTo(x, y + 1, x + 9, y - 1); c.quadraticCurveTo(x + 8, y + 13, x, y + 13); c.quadraticCurveTo(x - 8, y + 13, x - 9, y - 1);
      fs(c, '#8a1840', 3.4); ell(c, x, y + 9, 5, 3); fs(c, '#ff7a9a', 0);
      if (tongue) lick(c, x, y + 8, t, 16);
      return;
    case 'chew': { const r = 2 + Math.abs(Math.sin(t * 22)) * 5; ell(c, x, y + 3, 6, r); fs(c, '#8a1840', 3.2); return; }
    case 'shock': ell(c, x, y + 5, 5, 6.5); fs(c, '#8a1840', 3.2); return;
    case 'hurt': case 'dizzy': case 'strain':
      c.beginPath(); c.moveTo(x - 9, y + 4); for (let i = 1; i <= 6; i++) c.lineTo(x - 9 + i * 3, y + 4 + (i % 2 ? -3 : 2));
      fs(c, null, 3.2); return;
    case 'sad': curve(c, x - 7, y + 7, x, y - 1, x + 7, y + 7, 3.6); return;
    case 'sleep': ell(c, x, y + 4, 3, 2.5 + Math.sin(t * 2)); fs(c, INK, 0); return;
    case 'angry': rr(c, x - 9, y, 18, 8, 3); fs(c, '#fff', 3.2); line(c, [x - 8, y + 4, x + 8, y + 4], 2); return;
    case 'smug':
      curve(c, x - 7, y + 3, x + 3, y + 9, x + 10, y - 1, 3.6);
      poly(c, [x + 2, y + 5, x + 5, y + 11, x + 7, y + 3]); fs(c, '#fff', 2);
      if (tongue) lick(c, x - 2, y + 5, t, 10);
      return;
  }
  if (talk > 0) { ell(c, x, y + 4, 6, 2 + talk * 5); fs(c, '#8a1840', 3); return; }
  if (tongue) lick(c, x + 2, y + 3, t, 11);
  // cat-like :3 with one fang
  poly(c, [x + 2.5, y + 3, x + 4.5, y + 9.5, x + 7, y + 2]); fs(c, '#fff', 2);
  c.beginPath(); c.moveTo(x - 8, y); c.quadraticCurveTo(x - 4, y + 7, x, y + 1); c.quadraticCurveTo(x + 4, y + 7, x + 8, y);
  fs(c, null, 3.4);
}
function lick(c, x, y, t, L) {
  const w = Math.sin(t * 7) * 3;
  c.beginPath(); c.moveTo(x - 4, y); c.quadraticCurveTo(x - 5 + w, y + L + 6, x + 1 + w, y + L + 4); c.quadraticCurveTo(x + 7 + w, y + L + 4, x + 5, y); c.closePath();
  fs(c, '#ff6f91', 3);
}

export function drawShadow(c, x, y, w, a = 0.25) {
  ell(c, x, y, w, w * 0.22); c.fillStyle = `rgba(42,24,64,${a})`; c.fill();
}
