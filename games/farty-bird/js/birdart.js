// The bird, drawn from springs and moods. Faces right, origin at body centre,
// roughly 30u in radius.
import { INK, TAU, circle, ellipse, rrect, fillStroke, poly, line, star, mix } from './paint.js';

// pose: { t, sx, sy, rot, mood, wing, look:[x,y], bloat, jiggle, blink, crest, strain, fire, queasy, alpha }
export function drawBird(c, skin, hat, p) {
  const t = p.t ?? 0, mood = p.mood ?? 'idle';
  const bloat = p.bloat ?? 0, jig = p.jiggle ?? 0, strain = p.strain ?? 0;
  c.save();
  c.rotate(p.rot ?? 0);
  const s = p.scale ?? 1;
  c.scale(s * (p.sx ?? 1), s * (p.sy ?? 1));
  if (p.alpha !== undefined) c.globalAlpha *= p.alpha;

  let body = skin.body, shade = skin.shade;
  if (strain > 0.01) { body = mix(skin.body, '#ff4a3d', strain * 0.4); shade = mix(skin.shade, '#c81e3a', strain * 0.4); }
  if (p.queasy > 0.01) { body = mix(skin.body, '#9bd35a', p.queasy * 0.7); shade = mix(skin.shade, '#5e9a3a', p.queasy * 0.7); }
  if (p.flash > 0.01) { body = '#ffffff'; shade = '#fff3d6'; }

  const R = 25 + bloat * 2;
  const rumpR = 14 + bloat * 2.6 + jig * 1.5;
  const rx = -20 - bloat * 2 - jig * 1.5, ry = 9;

  // Tail feathers, swept up and back.
  c.save();
  c.translate(-15, -8);
  c.rotate(0.55 + (p.tail ?? 0) * 0.6);
  for (const [an, len, col] of [[0.42, 15, shade], [-0.36, 14, shade], [0.03, 18, skin.crest]]) {
    c.save(); c.rotate(an);
    c.beginPath(); c.moveTo(0, -5); c.quadraticCurveTo(-len - 6, -9, -len - 8, 0); c.quadraticCurveTo(-len - 6, 9, 0, 5); c.closePath();
    fillStroke(c, col, 3);
    c.restore();
  }
  c.restore();

  // Feet
  const dangle = Math.sin(t * 9) * 1.5 + (p.feet ?? 0);
  for (const fx of [0, 11]) {
    c.beginPath(); c.moveTo(fx, 20); c.lineTo(fx - 4 - dangle, 30); c.lineTo(fx + 3 - dangle, 31);
    c.moveTo(fx - 4 - dangle, 30); c.lineTo(fx - 1 - dangle, 34);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = 7; c.stroke();
    c.strokeStyle = '#ff9d2e'; c.lineWidth = 3.4; c.stroke();
  }

  // Body silhouette: one plump egg plus a proud two-cheeked rump.
  const L = [[3, -1, R + 1.5, R - 0.5], [rx - 1, ry - 5 + jig * 0.5, rumpR, rumpR * 0.92], [rx + 1, ry + 7 - jig * 0.3, rumpR * 1.04, rumpR * 0.9], [9, 9, R * 0.74 + bloat * 3, R * 0.66 + bloat * 3], [-8, 6, 18, 17]];
  c.fillStyle = INK;
  for (const [x, y, a, b] of L) { ellipse(c, x, y, a + 3.2, b + 3.2); c.fill(); }
  c.save();
  c.beginPath();
  for (const [x, y, a, b] of L) { c.moveTo(x + a, y); c.ellipse(x, y, a, b, 0, 0, TAU); }
  c.clip();
  c.fillStyle = shade; c.fillRect(-60, -50, 120, 100);
  c.fillStyle = body;
  ellipse(c, 6, -7, R + 2, R - 3); c.fill();
  ellipse(c, -8, 0, 20, 15); c.fill();
  ellipse(c, rx + 1, ry - 8, rumpR, rumpR * 0.85); c.fill();
  ellipse(c, rx + 3, ry + 3.5, rumpR, rumpR * 0.8); c.fill();
  ellipse(c, 14, 17, 19 + bloat * 4, 15.5 + bloat * 4, -0.25);
  c.fillStyle = p.flash > 0.01 ? '#fff' : skin.belly; c.fill();
  c.fillStyle = 'rgba(120,60,40,0.13)';
  ellipse(c, 8, 31, 34, 10); c.fill();
  if (skin.id === 'goldie') { const gx = ((t * 40) % 120) - 60; poly(c, [gx, -40, gx + 10, -40, gx - 10, 40, gx - 20, 40]); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill(); }
  ellipse(c, -3, -17, 10, 5, -0.35); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill();
  ellipse(c, rx - 5, ry - 11, 5, 2.8, -0.5); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
  c.restore();
  // The all-important crease.
  c.beginPath();
  c.moveTo(rx - rumpR + 1.5, ry + 2);
  c.quadraticCurveTo(rx - 6, ry + 2.5 + jig, rx - 1, ry + 0.5 + jig);
  c.strokeStyle = INK; c.lineWidth = 2.8; c.lineCap = 'round'; c.stroke();

  // Crest
  if (!hat || hat === 'none') crest(c, skin, p.crest ?? 0);

  face(c, skin, p, mood, t, strain);
  wing(c, 1, 9, (p.wing ?? 0) * 0.8 - 0.05, p.flash > 0.01 ? '#fff' : (p.queasy > 0.01 ? mix(skin.wing, '#6fae48', p.queasy * 0.7) : skin.wing), 0.95);
  if (hat && hat !== 'none') drawHat(c, hat, t, p.crest ?? 0);

  if (strain > 0.3) { // sweat
    const k = (t * 3) % 1;
    c.save(); c.globalAlpha *= 1 - k;
    drop(c, -6 - k * 14, -24 - k * 8 + k * k * 14, 3.5);
    c.restore();
  }
  c.restore();
}

function drop(c, x, y, r) {
  c.beginPath(); c.moveTo(x, y - r * 1.8);
  c.quadraticCurveTo(x + r * 1.3, y, x, y + r); c.quadraticCurveTo(x - r * 1.3, y, x, y - r * 1.8);
  fillStroke(c, '#9fe3ff', 1.6);
}

function wing(c, x, y, a, col, s) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  c.beginPath();
  c.moveTo(4, -5);
  c.bezierCurveTo(-8, -12, -22, -8, -21, -1);
  c.quadraticCurveTo(-22, 5, -15, 5);
  c.quadraticCurveTo(-14, 11, -7, 8);
  c.quadraticCurveTo(-1, 11, 4, 4);
  c.closePath();
  fillStroke(c, col, 2.8);
  c.beginPath(); c.moveTo(-14, 4); c.lineTo(-8, 1); c.moveTo(-7, 7); c.lineTo(-4, 3);
  c.lineWidth = 1.8; c.strokeStyle = 'rgba(43,26,46,0.45)'; c.stroke();
  c.restore();
}

function crest(c, skin, a) {
  c.save(); c.translate(4, -23); c.rotate(a);
  if (skin.id === 'nebu') {
    for (const d of [-1, 1]) { poly(c, [d * 6 - 6, 4, d * 15, -13, d * 6 + 7, 2]); fillStroke(c, skin.shade, 2.8); }
  } else if (skin.id === 'dot' || skin.id === 'goldie') {
    for (let i = 0; i < 3; i++) { circle(c, -7 + i * 7, -3 - (i === 1 ? 4 : 0), 5.5); fillStroke(c, skin.crest, 2.6); }
  } else {
    c.beginPath(); c.moveTo(-6, 3);
    c.quadraticCurveTo(-14, -12, -6, -14); c.quadraticCurveTo(-3, -8, -1, -6);
    c.quadraticCurveTo(0, -18, 8, -15); c.quadraticCurveTo(6, -8, 7, 3); c.closePath();
    fillStroke(c, skin.crest, 2.8);
  }
  c.restore();
}

function face(c, skin, p, mood, t, strain) {
  const [lx, ly] = p.look ?? [1, 0];
  const ex = 13, ey = -7;
  // blush
  ellipse(c, 9, 7, 6.5, 4.2);
  c.fillStyle = skin.cheek; c.globalAlpha *= 0.75; c.fill(); c.globalAlpha /= 0.75;

  const eyes = [[ex - 5, ey, 8.2], [ex + 9, ey - 1, 7]];
  // back eye first
  for (let i = 1; i >= 0; i--) {
    const [x, y, r] = eyes[i];
    if (mood === 'dead') {
      circle(c, x, y, r); fillStroke(c, '#fff', 2.6);
      const k = r * 0.45;
      line(c, x - k, y - k, x + k, y + k, 2.8, INK); line(c, x + k, y - k, x - k, y + k, 2.8, INK);
    } else if (mood === 'rip' || mood === 'squeeze') {
      const d = i ? -1 : 1;
      c.beginPath(); c.moveTo(x - 5 * d, y - 5); c.lineTo(x + 4 * d, y); c.lineTo(x - 5 * d, y + 5);
      c.strokeStyle = INK; c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
    } else if (mood === 'happy' || mood === 'relief') {
      c.beginPath(); c.arc(x, y + 2, r * 0.7, Math.PI * 1.1, Math.PI * 1.9);
      c.strokeStyle = INK; c.lineWidth = 3.4; c.lineCap = 'round'; c.stroke();
    } else if (mood === 'queasy') {
      circle(c, x, y, r); fillStroke(c, '#f4ffd9', 2.6);
      c.beginPath();
      for (let a = 0; a < 12; a += 0.5) c.lineTo(x + Math.cos(a + t * 12) * a * 0.5, y + Math.sin(a + t * 12) * a * 0.5);
      c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke();
    } else {
      const wide = mood === 'shock' || mood === 'fire' ? 1.22 : 1;
      const rr = r * wide;
      circle(c, x, y, rr); fillStroke(c, '#fff', 2.6);
      const pr = mood === 'shock' ? r * 0.3 : mood === 'fire' ? r * 0.42 : r * 0.52;
      const px = x + lx * (rr - pr - 1.2), py = y + ly * (rr - pr - 1.2);
      circle(c, px, py, pr); c.fillStyle = mood === 'fire' ? '#e8261c' : INK; c.fill();
      circle(c, px + pr * 0.35, py - pr * 0.4, pr * 0.36); c.fillStyle = '#fff'; c.fill();
      const lid = mood === 'smug' ? 0.5 : (p.blink ?? 0);
      if (lid > 0.02) {
        c.save(); circle(c, x, y, rr); c.clip();
        c.fillStyle = skin.shade; c.fillRect(x - rr, y - rr, rr * 2, rr * 2 * lid);
        c.restore();
        const yy = y - rr + rr * 2 * lid, hw = Math.sqrt(Math.max(0, rr * rr - (yy - y) ** 2));
        line(c, x - hw, yy, x + hw, yy, 2.4, INK);
        circle(c, x, y, rr); fillStroke(c, null, 2.6);
      }
    }
  }
  // brows
  const brow = (x, y, tilt) => line(c, x - 6, y - tilt, x + 6, y + tilt, 3.4, INK);
  if (mood === 'fire' || mood === 'rip') { brow(ex - 5, ey - 12, 3.5); brow(ex + 10, ey - 12, -3.5); }
  else if (mood === 'worry' || mood === 'queasy') { brow(ex - 5, ey - 12, -3); brow(ex + 10, ey - 12, 3); }
  else if (mood === 'shock') { brow(ex - 5, ey - 15, -1); brow(ex + 10, ey - 15, 1); }

  // beak
  const open = p.beak ?? (mood === 'shock' || mood === 'fire' || mood === 'rip' ? 1 : mood === 'happy' ? 0.7 : 0);
  const bx = 24, by = 5;
  if (strain > 0.2 || mood === 'rip') { // puffed cheek
    circle(c, 15, 8, 7 + strain * 3); fillStroke(c, mix(skin.cheek, '#ff5a4d', 0.5), 0);
    circle(c, 13, 6, 2.4); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
  }
  if (open > 0.1) {
    const o = 4 + open * 7;
    poly(c, [bx - 2, by - 2, bx + 13, by - 3, bx + 11, by + o, bx - 2, by + 4]); fillStroke(c, '#8c1c3a', 2.4);
    ellipse(c, bx + 5, by + o * 0.6, 4, 2.5); c.fillStyle = '#ff7d8f'; c.fill();
    c.beginPath(); c.moveTo(bx - 2, by + 2); c.lineTo(bx + 12, by + o); c.quadraticCurveTo(bx + 4, by + o + 5, bx - 3, by + 6); c.closePath();
    fillStroke(c, '#f08c00', 2.5);
    c.beginPath(); c.moveTo(bx - 3, by - 6); c.quadraticCurveTo(bx + 12, by - 8, bx + 17, by - 1); c.lineTo(bx - 2, by + 1); c.closePath();
    fillStroke(c, '#ffc233', 2.5);
  } else {
    c.beginPath(); c.moveTo(bx - 3, by - 6); c.quadraticCurveTo(bx + 12, by - 7, bx + 16, by + 1);
    c.quadraticCurveTo(bx + 8, by + 8, bx - 3, by + 6); c.closePath();
    fillStroke(c, '#ffc233', 2.6);
    c.beginPath(); c.moveTo(bx - 2, by + 1.5);
    if (mood === 'worry' || mood === 'queasy') { c.lineTo(bx + 3, by); c.lineTo(bx + 7, by + 3); c.lineTo(bx + 13, by + 1); }
    else c.quadraticCurveTo(bx + 6, by + (mood === 'smug' || mood === 'relief' ? 5 : 3), bx + 14, by + 1);
    c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
  }
}

export function drawHat(c, hat, t, a = 0) {
  c.save(); c.translate(5, -22); c.rotate(a * 0.5 - 0.08);
  switch (hat) {
    case 'party':
      poly(c, [-11, 3, 11, 3, 1, -27]); fillStroke(c, '#4cc9f0', 2.8);
      c.save(); poly(c, [-11, 3, 11, 3, 1, -27]); c.clip();
      for (let i = 0; i < 4; i++) line(c, -14, 4 - i * 9, 14, -6 - i * 9, 4, '#ff5fa2');
      c.restore(); poly(c, [-11, 3, 11, 3, 1, -27]); fillStroke(c, null, 2.8);
      circle(c, 1, -28, 5); fillStroke(c, '#ffe14d', 2.5);
      break;
    case 'propeller': {
      c.beginPath(); c.arc(0, 3, 14, Math.PI, 0); c.closePath(); fillStroke(c, '#ff4d6d', 2.8);
      c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(-8, -4, -6, 3); c.lineTo(6, 3); c.quadraticCurveTo(8, -4, 0, -11); fillStroke(c, '#ffd23f', 2);
      ellipse(c, 14, 2, 9, 3); fillStroke(c, '#3a86ff', 2.5);
      line(c, 0, -11, 0, -18, 3, INK);
      const w = Math.cos(t * 30) * 15;
      ellipse(c, 0, -19, Math.abs(w) + 2, 3); fillStroke(c, '#80ed99', 2.2);
      break;
    }
    case 'top':
      rrect(c, -11, -26, 22, 28, 3); fillStroke(c, '#3d3550', 2.8);
      c.fillStyle = '#e63946'; c.fillRect(-9.5, -8, 19, 6);
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-7, -23, 4, 13);
      rrect(c, -18, 0, 36, 6, 3); fillStroke(c, '#3d3550', 2.8);
      break;
    case 'chef':
      for (const [x, y, r] of [[-9, -18, 9], [9, -18, 9], [0, -24, 11]]) { circle(c, x, y, r); fillStroke(c, '#fff', 2.8); }
      c.fillStyle = '#fff'; c.fillRect(-11, -20, 22, 14);
      for (const [x, y, r] of [[-9, -18, 7.6], [9, -18, 7.6], [0, -24, 9.6]]) { circle(c, x, y, r); c.fill(); }
      rrect(c, -12, -10, 24, 13, 3); fillStroke(c, '#f1f1f6', 2.8);
      break;
    case 'viking':
      for (const d of [-1, 1]) {
        c.beginPath(); c.moveTo(d * 10, -6); c.quadraticCurveTo(d * 26, -8, d * 22, -26); c.quadraticCurveTo(d * 18, -14, d * 8, -13); c.closePath();
        fillStroke(c, '#fff3d6', 2.6);
      }
      c.beginPath(); c.arc(0, 2, 15, Math.PI, 0); c.closePath(); fillStroke(c, '#a8b4c4', 2.8);
      rrect(c, -16, -2, 32, 7, 3); fillStroke(c, '#c98b3c', 2.5);
      break;
    case 'crown':
      poly(c, [-14, 4, -16, -18, -7, -9, 0, -23, 7, -9, 16, -18, 14, 4]); fillStroke(c, '#ffcf33', 2.8);
      circle(c, 0, -4, 3.6); fillStroke(c, '#e63946', 1.8);
      circle(c, -9, -3, 2.4); c.fillStyle = '#3a86ff'; c.fill();
      circle(c, 9, -3, 2.4); c.fill();
      break;
    case 'plunger':
      c.rotate(0.15);
      rrect(c, -3, -38, 6, 30, 2); fillStroke(c, '#d9a066', 2.5);
      c.beginPath(); c.moveTo(-15, 5); c.quadraticCurveTo(-14, -13, 0, -13); c.quadraticCurveTo(14, -13, 15, 5); c.closePath();
      fillStroke(c, '#e5383b', 2.8);
      rrect(c, -17, 2, 34, 6, 3); fillStroke(c, '#b5172a', 2.5);
      break;
  }
  c.restore();
}

export function dizzy(c, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (i * TAU) / 3;
    star(c, x + Math.cos(a) * 20, y + Math.sin(a) * 6, 3, 7, 5, a);
    fillStroke(c, '#ffe14d', 2);
  }
}
