// The giants outside the glass. Each is drawn around the centre of the head,
// which is roughly 200 units across; shoulders run off the bottom.
import { INK, TAU, ell, circ, fs, line, curve, poly, rr, star, heart, sparkle } from './paint.js';

const LOOKS = {
  duncan: { skin: '#ffcfa3', shade: '#eda97e', hair: '#7a3f1d', hair2: '#a35a2a', shirt: '#2fbf9f', shirt2: '#1d8f86', cheek: '#ff8a7a' },
  tank: { skin: '#ffd7b5', shade: '#f0b08c', hair: '#e8a13a', hair2: '#ffc861', shirt: '#ffcf3f', shirt2: '#f09a1f', cheek: '#ff7f7f' },
  pruitt: { skin: '#e8b48f', shade: '#c98d6c', hair: '#8d8aa3', hair2: '#b9b6cc', shirt: '#8a4f9e', shirt2: '#663a78', cheek: '#e8807a' },
  dad: { skin: '#f2bd94', shade: '#d39470', hair: '#4a2c1c', hair2: '#6b4229', shirt: '#5b7fd6', shirt2: '#3f5aa8', cheek: '#e88a7a' },
  nan: { skin: '#ffd9c0', shade: '#e8ad92', hair: '#e9e6f5', hair2: '#ffffff', shirt: '#e86f9a', shirt2: '#b84a78', cheek: '#ff8fa3' },
};

/**
 * o: { x, y, s, t, mood, talk (0..1), lookX, lookY, back (0..1 turned away), rot, alpha }
 * moods: idle happy wow angry sus sleep sad smug shock love
 */
export function drawPerson(c, who, o) {
  const L = LOOKS[who] ?? LOOKS.duncan;
  const t = o.t ?? 0, mood = o.mood ?? 'idle', talk = o.talk ?? 0;
  const lw = 6;
  c.save();
  c.translate(o.x, o.y);
  c.scale(o.s ?? 1, o.s ?? 1);
  if (o.alpha != null) c.globalAlpha *= o.alpha;
  const bob = Math.sin(t * 2.2) * 3 + (mood === 'happy' || mood === 'wow' ? Math.sin(t * 14) * 3 : 0);
  c.rotate((o.rot ?? 0) + Math.sin(t * 1.3) * 0.015);

  // torso
  const wide = who === 'dad' ? 190 : who === 'tank' ? 130 : 160;
  c.beginPath(); c.moveTo(-wide, 420); c.lineTo(-wide, 230); c.bezierCurveTo(-wide, 130, -90, 112, 0, 112); c.bezierCurveTo(90, 112, wide, 130, wide, 230); c.lineTo(wide, 420); c.closePath();
  fs(c, L.shirt, lw);
  c.save(); c.clip();
  c.fillStyle = L.shirt2;
  if (who === 'duncan') { c.fillRect(-200, 190, 400, 34); c.fillStyle = '#ffcf3f'; c.fillRect(-200, 232, 400, 14); }
  if (who === 'dad') { c.fillStyle = 'rgba(255,255,255,.35)'; for (let i = -180; i < 200; i += 44) c.fillRect(i, 100, 14, 330); }
  if (who === 'tank') { circ(c, 0, 215, 34); fs(c, '#ff6f61', 5); star(c, 0, 215, 20); fs(c, '#fff', 0); ell(c, 70, 170, 22, 14); fs(c, 'rgba(214,60,60,.55)', 0); }
  if (who === 'pruitt') { poly(c, [-50, 110, 0, 200, 50, 110]); fs(c, '#fff6e0', 5); for (let i = 0; i < 3; i++) { circ(c, 0, 225 + i * 40, 8); fs(c, '#ffd23f', 4); } }
  if (who === 'nan') { c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 14; i++) { circ(c, -150 + (i % 7) * 50 + (i > 6 ? 25 : 0), 180 + Math.floor(i / 7) * 60, 9); c.fill(); } }
  c.fillStyle = 'rgba(42,24,64,.13)'; c.fillRect(wide * 0.45, 100, 200, 330);
  c.restore();
  if (who === 'duncan' || who === 'dad') { rr(c, -30, 80, 60, 60, 20); fs(c, L.shade, lw); curve(c, -44, 122, 0, 165, 44, 122, lw); }
  if (who === 'dad') { poly(c, [-40, 118, 0, 175, 40, 118]); fs(c, L.shade, lw); }
  if (who === 'nan') for (let i = -4; i <= 4; i++) { circ(c, i * 15, 135 + (16 - i * i) * 1.6, 9); fs(c, '#fffbe8', 3.5); }

  c.translate(0, bob);
  const back = o.back ?? 0;

  // hair behind
  if (who === 'pruitt') { circ(c, 0, -128, 52); fs(c, L.hair, lw); curve(c, -25, -150, 0, -165, 25, -145, 5, L.hair2); line(c, [-70, -150, 75, -112], 13); line(c, [-70, -150, 75, -112], 6, '#ffcf3f'); }
  if (who === 'nan') for (let i = 0; i < 11; i++) { const a = Math.PI * (0.85 + i * 0.13); circ(c, Math.cos(a) * 105, Math.sin(a) * 100 - 10, 40); fs(c, L.hair, lw); }

  const hw = who === 'tank' ? 118 : who === 'pruitt' ? 88 : who === 'dad' ? 100 : 104;
  const hh = who === 'tank' ? 104 : who === 'pruitt' ? 118 : who === 'dad' ? 120 : 110;

  // ears
  for (const d of [-1, 1]) { ell(c, d * hw, 12, 22, 28); fs(c, L.skin, lw); curve(c, d * (hw + 2), 0, d * (hw + 12), 12, d * (hw + 2), 24, 4, L.shade); }
  if (who === 'pruitt' || who === 'nan') for (const d of [-1, 1]) { circ(c, d * (hw + 6), 44, 9); fs(c, who === 'nan' ? '#fffbe8' : '#5fd0c0', 4); }

  const head = () => {
    c.beginPath();
    if (who === 'dad') { c.moveTo(-hw, -20); c.bezierCurveTo(-hw, -hh - 30, hw, -hh - 30, hw, -20); c.lineTo(hw - 6, 60); c.bezierCurveTo(hw - 14, hh + 14, -hw + 14, hh + 14, -hw + 6, 60); c.closePath(); }
    else if (who === 'tank') { c.moveTo(0, -hh); c.bezierCurveTo(hw * 0.9, -hh, hw * 1.12, -10, hw, 40); c.bezierCurveTo(hw * 0.9, hh + 10, -hw * 0.9, hh + 10, -hw, 40); c.bezierCurveTo(-hw * 1.12, -10, -hw * 0.9, -hh, 0, -hh); }
    else { c.moveTo(0, -hh); c.bezierCurveTo(hw * 0.75, -hh, hw, -hh * 0.55, hw, 0); c.bezierCurveTo(hw, hh * 0.7, hw * 0.55, hh, 0, hh); c.bezierCurveTo(-hw * 0.55, hh, -hw, hh * 0.7, -hw, 0); c.bezierCurveTo(-hw, -hh * 0.55, -hw * 0.75, -hh, 0, -hh); }
    c.closePath();
  };
  head(); c.fillStyle = L.shade; c.fill();
  c.save(); c.clip();
  c.save(); c.translate(-12, -10); head(); c.fillStyle = mood === 'angry' && who !== 'pruitt' ? '#ffb199' : L.skin; c.fill(); c.restore();
  if (who === 'dad') { c.fillStyle = 'rgba(90,60,60,.22)'; c.beginPath(); c.ellipse(0, 95, 110, 62, 0, 0, TAU); c.fill(); }
  if (back > 0.5) { c.fillStyle = L.hair; c.fillRect(-150, -150, 300, who === 'pruitt' ? 250 : 230); }
  c.restore();
  head(); fs(c, null, lw);

  if (back > 0.5) {
    for (let i = -2; i <= 2; i++) curve(c, i * 30, -90, i * 40, -20, i * 32, 60, 5, L.hair2);
    if (who === 'pruitt') { circ(c, 0, -70, 56); fs(c, L.hair, lw); c.beginPath(); for (let a = 0; a < 11; a += 0.4) c.lineTo(Math.cos(a) * a * 4, -70 + Math.sin(a) * a * 4); fs(c, null, 4, L.hair2); line(c, [-80, -100, 80, -50], 13); line(c, [-80, -100, 80, -50], 6, '#ffcf3f'); }
    c.restore(); return;
  }

  const lx = (o.lookX ?? 0) * 9, ly = (o.lookY ?? 0) * 7;
  const fx = lx * 0.8, fy = ly * 0.6 + (who === 'tank' ? 8 : 0);
  const gap = who === 'tank' ? 46 : who === 'pruitt' ? 36 : 40;

  // cheeks
  c.save(); c.globalAlpha *= who === 'tank' ? 0.6 : 0.4;
  for (const d of [-1, 1]) { ell(c, fx + d * (gap + 24), fy + 40, who === 'tank' ? 24 : 17, who === 'tank' ? 16 : 11); c.fillStyle = L.cheek; c.fill(); }
  c.restore();
  if (who === 'duncan') for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { circ(c, fx + d * (gap + 14 + i * 10), fy + 34 + (i % 2) * 9, 2.8); fs(c, '#c9784e', 0); }

  const blink = (t % 3.7) < 0.12 && mood !== 'wow' && mood !== 'shock';
  for (const d of [-1, 1]) eye(c, who, fx + d * gap, fy, d, mood, lx, ly, blink, t, L);

  // nose
  if (who === 'pruitt') { c.beginPath(); c.moveTo(fx - 4, fy + 4); c.quadraticCurveTo(fx + 26, fy + 44, fx - 2, fy + 46); fs(c, L.skin, 5); }
  else if (who === 'dad') { ell(c, fx, fy + 32, 20, 17); fs(c, '#f0a583', 5); }
  else { ell(c, fx, fy + 28, who === 'tank' ? 11 : 13, 10); fs(c, L.shade, 0); curve(c, fx - 9, fy + 32, fx, fy + 40, fx + 9, fy + 32, 4.5); }

  mouth(c, who, fx, fy + (who === 'dad' ? 76 : who === 'pruitt' ? 72 : 62), mood, talk, t);

  if (who === 'dad') { // moustache
    c.beginPath(); c.moveTo(fx, fy + 46); c.bezierCurveTo(fx + 30, fy + 40, fx + 52, fy + 56, fx + 50, fy + 70); c.bezierCurveTo(fx + 30, fy + 62, fx + 14, fy + 70, fx, fy + 60);
    c.bezierCurveTo(fx - 14, fy + 70, fx - 30, fy + 62, fx - 50, fy + 70); c.bezierCurveTo(fx - 52, fy + 56, fx - 30, fy + 40, fx, fy + 46); fs(c, L.hair, 5);
  }
  if (who === 'tank') { // jam smudge and a plaster
    ell(c, fx + 48, fy + 72, 15, 9, 0.4); fs(c, 'rgba(226,50,80,.6)', 0); circ(c, fx + 66, fy + 62, 5); fs(c, 'rgba(226,50,80,.6)', 0);
    c.save(); c.translate(-62, -48); c.rotate(-0.6); rr(c, -24, -9, 48, 18, 8); fs(c, '#f7e0b5', 4); rr(c, -8, -8, 16, 16, 2); fs(c, '#e9c48f', 0); c.restore();
  }
  if (who === 'duncan') { c.save(); c.translate(fx + 66, fy + 66); c.rotate(0.5); rr(c, -15, -6, 30, 12, 5); fs(c, '#fff0d8', 3.5); c.restore(); }

  hair(c, who, L, hw, hh, lw, t, o);

  // glasses
  if (who === 'pruitt') {
    for (const d of [-1, 1]) { poly(c, [fx + d * 8, fy - 16, fx + d * 70, fy - 28, fx + d * 62, fy + 18, fx + d * 14, fy + 20]); c.fillStyle = 'rgba(200,240,255,.25)'; c.fill(); fs(c, null, 7, '#c2185b'); }
    line(c, [fx - 10, fy - 8, fx + 10, fy - 8], 6, '#c2185b');
    c.setLineDash([3, 8]); curve(c, fx - 66, fy + 10, 0, 190, fx + 66, fy + 10, 4, '#ffd23f'); c.setLineDash([]);
  }
  if (who === 'nan') { for (const d of [-1, 1]) { circ(c, fx + d * gap, fy, 29); c.fillStyle = 'rgba(220,240,255,.25)'; c.fill(); fs(c, null, 5, '#7a4fd0'); } line(c, [fx - 11, fy, fx + 11, fy], 5, '#7a4fd0'); }

  if (mood === 'angry') { const p = 1 + Math.sin(t * 16) * 0.15; c.save(); c.translate(78, -70); c.scale(p, p); for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); curve(c, 6, -18, 6, -6, 18, -6, 7, '#ff2f4f'); } c.restore(); }
  if (mood === 'shock' || mood === 'sus' && who === 'duncan') { const dy = (t * 30) % 16; c.beginPath(); c.moveTo(hw + 4, -50 + dy); c.quadraticCurveTo(hw + 22, -22 + dy, hw + 4, -20 + dy); c.quadraticCurveTo(hw - 14, -22 + dy, hw + 4, -50 + dy); fs(c, '#8fdcff', 4); }
  c.restore();
}

function eye(c, who, x, y, d, mood, lx, ly, blink, t, L) {
  const big = who === 'tank' ? 1.25 : who === 'pruitt' ? 0.8 : 1;
  const browC = who === 'nan' ? '#a9a4c0' : who === 'pruitt' ? '#5d5a73' : L.hair;
  let by = y - 36 * big, tilt = 0;
  if (mood === 'happy') { curve(c, x - 17, y + 6, x, y - 20, x + 17, y + 6, 7); by -= 6; }
  else if (mood === 'love') { const p = 20 * (1 + Math.sin(t * 10) * 0.1); heart(c, x, y, p); fs(c, '#ff3f7a', 5); by -= 10; }
  else if (mood === 'sleep' || blink || (mood === 'sleepy' && d < 0)) { curve(c, x - 17, y, x, y + 12, x + 17, y, 6); by += 8; }
  else {
    const wide = mood === 'wow' || mood === 'shock';
    const rx = (wide ? 23 : 19) * big, ry = (wide ? 28 : 23) * big;
    ell(c, x, y, rx, ry); fs(c, '#fff', 5);
    c.save(); c.clip();
    const pr = (mood === 'shock' ? 6 : mood === 'wow' ? 14 : 11.5) * big;
    const px = x + lx, py = y + ly + 2;
    circ(c, px, py, pr); fs(c, INK, 0);
    if (mood === 'wow') sparkle(c, px + 2, py - 2, 11 + Math.sin(t * 12) * 2, '#fff');
    else { circ(c, px + pr * 0.35, py - pr * 0.4, pr * 0.36); fs(c, '#fff', 0); }
    let lid = 0, sl = 0;
    if (mood === 'angry') { lid = 0.42; sl = 16; tilt = 14; }
    if (mood === 'sus') { lid = d > 0 ? 0.5 : 0.25; sl = 5; tilt = d > 0 ? 10 : -6; }
    if (mood === 'smug') { lid = 0.4; tilt = -4; }
    if (mood === 'sleepy' || mood === 'tired') { lid = 0.52; by += 8; }
    if (mood === 'sad') { lid = 0.3; sl = -14; tilt = -12; }
    if (lid) { const yy = y - ry + ry * 2 * lid; poly(c, [x - 40, y - 50, x + 40, y - 50, x + 40, yy - d * sl * 0.9, x - 40, yy + d * sl * 0.9]); c.fillStyle = L.shade; c.fill(); line(c, [x - 40, yy + d * sl * 0.9, x + 40, yy - d * sl * 0.9], 6); }
    c.restore();
    ell(c, x, y, rx, ry); fs(c, null, 5);
    if (wide) by -= 12;
  }
  if (who === 'dad' || mood === 'sleepy' || mood === 'tired') curve(c, x - 14, y + 30, x, y + 38, x + 14, y + 30, 4, 'rgba(120,70,120,.55)');
  if (who === 'tank' && mood !== 'angry') return;
  curve(c, x + d * 18, by - tilt * 0.6 + 2, x, by - 8, x - d * 16, by + tilt, who === 'dad' ? 12 : 9, browC);
}

function mouth(c, who, x, y, mood, talk, t) {
  const open = talk > 0 ? 0.35 + Math.abs(Math.sin(t * 17)) * 0.65 * talk + Math.sin(t * 7) * 0.1 : 0;
  const dark = '#7a1636';
  const hole = (w, h, yy = y, smile = 0) => {
    c.beginPath(); c.moveTo(x - w, yy - smile); c.quadraticCurveTo(x, yy + (smile ? 4 : -h * 0.5), x + w, yy - smile);
    c.quadraticCurveTo(x + w * 0.8, yy + h, x, yy + h); c.quadraticCurveTo(x - w * 0.8, yy + h, x - w, yy - smile); c.closePath();
    fs(c, dark, 0); c.save(); c.clip();
    ell(c, x, yy + h, w * 0.7, h * 0.45); fs(c, '#ff7a8a', 0);
    if (who === 'duncan') { c.fillStyle = '#fff'; c.fillRect(x - 13, yy - 12, 12, 24); c.fillRect(x + 2, yy - 12, 12, 22); }
    else if (who === 'tank') { c.fillStyle = '#fff'; c.fillRect(x - 6, yy - 12, 11, 22); }
    else if (smile) { c.fillStyle = '#fff'; c.fillRect(x - w, yy - 14, w * 2, 20); }
    c.restore(); fs(c, null, 5.5);
  };
  if (mood === 'wow' || mood === 'happy' || mood === 'love') return hole(mood === 'wow' ? 38 : 32, (mood === 'wow' ? 46 : 32) + open * 10, y - 6, 8);
  if (mood === 'shock') { ell(c, x, y + 8, 17, 23 + open * 5); fs(c, dark, 5.5); return; }
  if (mood === 'angry') {
    if (open || who === 'dad' || who === 'tank') { rr(c, x - 32, y - 8, 64, 26 + open * 14, 12); fs(c, dark, 5.5); c.fillStyle = '#fff'; c.fillRect(x - 24, y - 5, 48, 8); return; }
    curve(c, x - 26, y + 10, x, y - 10, x + 26, y + 10, 6); return;
  }
  if (mood === 'sleep') { ell(c, x + 6, y + 6, 10, 8 + Math.sin(t * 2) * 4); fs(c, dark, 5); const dl = (t * 8) % 20; ell(c, x + 18, y + 18 + dl, 5, 8); fs(c, '#aee6ff', 3); return; }
  if (open) return hole(22, 12 + open * 22, y);
  if (mood === 'sad' || mood === 'tired') { curve(c, x - 20, y + 10, x, y - 4, x + 20, y + 10, 6); return; }
  if (mood === 'sus' || mood === 'sleepy') { line(c, [x - 18, y + 6, x + 18, y + 2], 6); return; }
  if (mood === 'smug') { curve(c, x - 18, y + 4, x + 8, y + 14, x + 26, y - 6, 6); return; }
  if (who === 'pruitt') { curve(c, x - 20, y + 6, x, y, x + 20, y + 6, 6); return; }
  if (who === 'duncan') { rr(c, x - 10, y + 6, 10, 13, 2); fs(c, '#fff', 3.5); rr(c, x + 1, y + 6, 10, 12, 2); fs(c, '#fff', 3.5); }
  if (who === 'tank') { ell(c, x + 8, y + 16, 9, 11); fs(c, '#ff7a8a', 4.5); }
  curve(c, x - 26, y - 2, x, y + 22, x + 26, y - 2, 6);
}

function hair(c, who, L, hw, hh, lw, t, o) {
  if (who === 'duncan') {
    if (o.cap !== false && !o.bed) {
      // mop under a backwards cap
      c.beginPath(); c.moveTo(-hw - 8, 6); c.bezierCurveTo(-hw - 20, -hh - 40, hw + 20, -hh - 40, hw + 8, 6);
      c.lineTo(hw - 12, -30); c.lineTo(70, -52); c.lineTo(52, -34); c.lineTo(30, -58); c.lineTo(6, -38); c.lineTo(-14, -60); c.lineTo(-40, -38); c.lineTo(-58, -58); c.lineTo(-hw + 12, -28); c.closePath();
      fs(c, L.hair, lw);
      // cap
      c.save(); c.rotate(-0.08);
      c.beginPath(); c.moveTo(-60, -92); c.quadraticCurveTo(-150, -120, -168, -84); c.quadraticCurveTo(-130, -70, -70, -70); fs(c, '#c92f45', lw);
      c.beginPath(); c.moveTo(-hw - 6, -52); c.bezierCurveTo(-hw, -hh - 78, hw, -hh - 78, hw + 6, -52); c.quadraticCurveTo(0, -84, -hw - 6, -52); fs(c, '#ff4f5e', lw);
      c.beginPath(); c.moveTo(-34, -70); c.quadraticCurveTo(0, -118, 34, -70); c.closePath(); fs(c, L.hair, 5);
      line(c, [-30, -74, 30, -74], 8, '#ffcf3f');
      curve(c, 40, -128, 70, -110, 80, -76, 5, '#ff8a8a');
      circ(c, 0, -146, 9); fs(c, '#c92f45', 5);
      c.restore();
    } else {
      c.beginPath(); c.moveTo(-hw - 8, 10);
      const n = 9; for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; const r = i % 2 ? 1.12 : 1.38; c.lineTo(Math.cos(a) * hw * r, Math.sin(a) * hh * r - 6); }
      c.lineTo(hw + 8, 10); c.lineTo(hw - 14, -34);
      for (let i = 0; i <= 6; i++) c.lineTo(70 - i * 23, i % 2 ? -66 : -40);
      c.lineTo(-hw + 14, -30); c.closePath(); fs(c, L.hair, lw);
      curve(c, -40, -100, -10, -118, 20, -104, 6, L.hair2);
    }
  } else if (who === 'tank') {
    const sw = Math.sin(t * 6) * 6;
    c.beginPath(); c.moveTo(-6, -hh + 4); c.bezierCurveTo(-20, -hh - 60, 50 + sw, -hh - 60, 40 + sw, -hh - 22); c.bezierCurveTo(34 + sw, -hh - 6, 14, -hh - 18, 24, -hh - 30);
    fs(c, null, 17); fs(c, null, 8, L.hair);
    curve(c, -30, -hh + 8, -44, -hh - 14, -30, -hh - 22, 8, L.hair);
  } else if (who === 'pruitt') {
    c.beginPath(); c.moveTo(-hw - 6, 0); c.bezierCurveTo(-hw - 24, -hh - 50, hw + 24, -hh - 50, hw + 6, 0);
    c.bezierCurveTo(hw - 10, -60, 30, -70, 0, -92); c.bezierCurveTo(-30, -70, -hw + 10, -60, -hw - 6, 0); fs(c, L.hair, lw);
    for (const d of [-1, 1]) { curve(c, d * 14, -100, d * 60, -96, d * 80, -50, 5, L.hair2); }
  } else if (who === 'dad') {
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * (hw + 4), 0); c.quadraticCurveTo(d * (hw + 22), -70, d * (hw - 30), -92); c.quadraticCurveTo(d * (hw - 16), -50, d * (hw - 8), -6); c.closePath(); fs(c, L.hair, lw); }
    for (let i = 0; i < 3; i++) curve(c, -50 + i * 6, -100 + i * 2, 0, -150 + i * 12, 56, -98 + i * 4, 5, L.hair);
    ell(c, -36, -84, 18, 8, -0.4); fs(c, 'rgba(255,255,255,.5)', 0);
  } else if (who === 'nan') {
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.08 + i * 0.14); circ(c, Math.cos(a) * 92, Math.sin(a) * 92 - 8, 30); fs(c, L.hair, lw); }
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.08 + i * 0.14); circ(c, Math.cos(a) * 96, Math.sin(a) * 100 - 12, 27); fs(c, L.hair, 0); }
  }
}

// Gripping fingertips curled over the bezel.
export function drawGrip(c, who, x, y, s, side, t = 0) {
  const L = LOOKS[who] ?? LOOKS.duncan;
  c.save(); c.translate(x, y); c.scale(s * side, s);
  for (let i = 0; i < 3; i++) {
    const yy = i * 62, ln = 70 - Math.abs(i - 1) * 12 + Math.sin(t * 3 + i) * 2;
    rr(c, -60, yy, 60 + ln, 60, 30); fs(c, L.skin, 6);
    curve(c, ln - 40, yy + 46, ln - 20, yy + 50, ln - 10, yy + 40, 5, L.shade);
    rr(c, ln - 34, yy + 14, 26, 32, 12); fs(c, '#ffe9e0', 4);
  }
  c.restore();
}

// A cartoon hand jabbing one finger down at the glass. Fingertip at (x, y).
export function drawPoke(c, who, x, y, s = 1) {
  const L = LOOKS[who] ?? LOOKS.duncan, lw = 8;
  c.save(); c.translate(x, y); c.scale(s, Math.abs(s)); c.rotate(0.1);
  rr(c, -30, -1500, 120, 1200, 40); fs(c, L.shade, lw);
  rr(c, -58, -1500, 176, 1130, 30); fs(c, L.shirt, lw);
  rr(c, -64, -420, 188, 56, 24); fs(c, L.shirt2, lw);
  // back of the hand
  c.beginPath(); c.moveTo(-44, -370); c.lineTo(100, -370); c.bezierCurveTo(150, -320, 160, -250, 140, -200); c.lineTo(-50, -190); c.bezierCurveTo(-70, -260, -64, -330, -44, -370); c.closePath(); fs(c, L.skin, lw);
  // curled fingers
  for (let i = 2; i >= 0; i--) { rr(c, 34 + i * 36, -250 + i * -8, 46, 96 - i * 10, 23); fs(c, i % 2 ? L.shade : L.skin, lw); }
  // thumb
  c.save(); c.translate(120, -290); c.rotate(0.9); rr(c, -26, -20, 52, 110, 26); fs(c, L.skin, lw); c.restore();
  // the pointer
  c.beginPath(); c.moveTo(-48, -270); c.lineTo(-46, -46); c.arc(0, -46, 46, Math.PI, 0, true); c.lineTo(48, -250);
  c.fillStyle = L.skin; c.fill(); fs(c, null, lw);
  c.fillStyle = L.skin; c.fillRect(-43, -300, 86, 50);
  c.beginPath(); c.moveTo(26, -240); c.lineTo(26, -60); fs(c, null, 12, L.shade);
  rr(c, -27, -84, 54, 66, 24); fs(c, '#ffe9e0', 6);
  curve(c, -13, -66, -15, -52, -12, -40, 6, '#fff');
  curve(c, -20, -150, 0, -142, 20, -150, 5, L.shade); curve(c, -14, -166, 0, -160, 14, -166, 5, L.shade);
  if (who === 'tank') { ell(c, -8, -205, 24, 16, 0.3); fs(c, 'rgba(226,50,80,.6)', 0); circ(c, 18, -186, 7); fs(c, 'rgba(226,50,80,.6)', 0); }
  c.restore();
}
