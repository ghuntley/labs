// The toy as the shop sold it, plus portraits for menus.
import { INK, TAU, ell, circ, fs, poly, rr, star, heart, sparkle, vgrad, label, glyph, canvas, easeBack, sat } from './paint.js';
import { drawPet } from './petart.js';
import { drawPerson } from './people.js';
import { drawIcon, drawPoop, drawGerm, drawOnigiri, drawCupcake, drawBolt } from './props.js';
import { ICONS } from './content.js';
import { shadeHex } from './set.js';

function eggPath(c, s = 1) {
  c.beginPath(); c.moveTo(0, -250 * s);
  c.bezierCurveTo(120 * s, -250 * s, 205 * s, -90 * s, 205 * s, 50 * s);
  c.bezierCurveTo(205 * s, 180 * s, 115 * s, 240 * s, 0, 240 * s);
  c.bezierCurveTo(-115 * s, 240 * s, -205 * s, 180 * s, -205 * s, 50 * s);
  c.bezierCurveTo(-205 * s, -90 * s, -120 * s, -250 * s, 0, -250 * s); c.closePath();
}

// A 12x10 pixel critter: what Duncan thinks lives in there.
const PIXPET = [
  ['.....##.....', '....#.......', '...######...', '..########..', '.##.####.##.', '.##########.', '.####..####.', '.##########.', '..########..', '..##....##..'],
  ['......##....', '.....#......', '............', '...######...', '..########..', '.##.####.##.', '.##########.', '.###....###.', '.##########.', '.##......##.'],
];
export function drawPixPet(c, x, y, p, f, col = '#2f4a3a') {
  c.fillStyle = col; c.beginPath();
  PIXPET[f % 2].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') c.rect(x + (i - 6) * p, y + (j - 10) * p, p * 0.9, p * 0.9); }));
  c.fill();
}

export function drawEgg(c, x, y, s, t, { color = '#ff6fab', rot = 0, screen, press = -1, lcd = '#cfe8b0' } = {}) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  // key ring and chain
  for (let i = 0; i < 6; i++) { circ(c, Math.sin(i * 0.8 + t * 2) * 3 * i * 0.4, -262 - i * 20, 10); fs(c, '#d8dcea', 5); }
  circ(c, 0, -410, 46); fs(c, null, 20); fs(c, null, 10, '#d8dcea');
  rr(c, -34, -272, 68, 50, 20); fs(c, shadeHex(color, -0.25), 8);
  c.save(); c.translate(10, 16); eggPath(c); fs(c, 'rgba(42,24,64,.3)', 0); c.restore();
  eggPath(c); fs(c, shadeHex(color, -0.3), 9);
  c.save(); eggPath(c); c.clip();
  c.save(); c.translate(-14, -16); eggPath(c); c.fillStyle = vgrad(c, -250, 240, shadeHex(color, 0.35), color, shadeHex(color, -0.12)); c.fill(); c.restore();
  // printed confetti
  const deco = [[-120, -120, 0], [110, -140, 1], [-160, 60, 2], [150, 90, 0], [-90, 190, 1], [70, 205, 2], [20, -205, 2], [165, -30, 1], [-150, -40, 0]];
  deco.forEach(([dx, dy, k], i) => { c.save(); c.translate(dx, dy); c.rotate(i); const col = ['#fff36b', '#fff', '#8ff5ff'][k]; c.globalAlpha = 0.85; if (k === 0) { star(c, 0, 0, 17); fs(c, col, 0); } else if (k === 1) { heart(c, 0, 0, 12); fs(c, col, 0); } else { circ(c, 0, 0, 8); fs(c, col, 0); } c.restore(); });
  ell(c, -95, -150, 26, 62, 0.6); fs(c, 'rgba(255,255,255,.5)', 0); circ(c, -140, -88, 11); fs(c, 'rgba(255,255,255,.5)', 0);
  c.restore();
  eggPath(c); fs(c, null, 9);
  label(c, 'BEEPO', 0, -158, 40, '#fff36b', { lw: 9, shadow: 3 });
  // bezel + screen
  rr(c, -138, -122, 276, 232, 62); fs(c, '#fff6e6', 8);
  rr(c, -108, -94, 216, 176, 22); fs(c, lcd, 7);
  c.save(); rr(c, -105, -91, 210, 170, 20); c.clip();
  if (screen) screen(c);
  else {
    c.fillStyle = 'rgba(40,80,50,.08)'; for (let i = -105; i < 105; i += 8) c.fillRect(i, -91, 1.5, 170); for (let j = -91; j < 80; j += 8) c.fillRect(-105, j, 210, 1.5);
    ICONS.forEach((ic, i) => { c.globalAlpha = Math.floor(t * 1.5) % 5 === i ? 1 : 0.25; glyph(c, ic.id, -76 + i * 38, -68, 26, '#2f4a3a'); }); c.globalAlpha = 1;
    const f = Math.floor(t * 2.5); drawPixPet(c, ((f >> 2) % 2 ? 1 : -1) * 20 + (f % 4) * 6 - 10, 62, 9, f);
  }
  c.fillStyle = 'rgba(42,24,64,.12)'; c.fillRect(-105, -91, 210, 12); c.fillRect(-105, -91, 10, 170);
  poly(c, [30, -91, 70, -91, 0, 80, -40, 80]); fs(c, 'rgba(255,255,255,.13)', 0);
  c.restore();
  [[-78, 150], [0, 172], [78, 150]].forEach(([bx, by], i) => {
    const d = press === i ? 5 : 0;
    circ(c, bx, by + 7, 25); fs(c, '#b8860b', 6); circ(c, bx, by + d, 25); fs(c, ['#ffd23f', '#8fe3ff', '#ffd23f'][i], 6); ell(c, bx - 8, by + d - 9, 8, 5, -0.5); fs(c, 'rgba(255,255,255,.8)', 0);
  });
  c.restore();
}

// Title backdrop: a loud sunburst, the egg, Duncan looming and the real pet lounging in front.
export function drawTitle(c, w, h, t, o) {
  const P = h > w * 1.05;
  const cx = P ? w / 2 : w * 0.71, cy = P ? h * (o.cy ?? 0.47) : h * 0.52, R = Math.hypot(w, h);
  const g = c.createRadialGradient(cx, cy, 10, cx, cy, R * 0.7); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ffc2d9'); g.addColorStop(1, '#ff8fc0');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.save(); c.translate(cx, cy); c.rotate(t * 0.05 * (o.motion ?? 1)); c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; c.moveTo(0, 0); c.arc(0, 0, R, a, a + TAU / 32); c.closePath(); } c.fill(); c.restore();
  // drifting doodles
  for (let i = 0; i < 18; i++) {
    const x = ((i * 0.6180339) % 1) * w, y = (((i * 0.381966 + 1 - ((t * 0.012 * (1 + (i % 3) * 0.4)) % 1)) % 1)) * (h + 80) - 40, s = (0.5 + (i % 4) * 0.18) * Math.min(1.4, Math.max(0.7, Math.min(w, h) / 700));
    c.save(); c.globalAlpha = 0.5; c.translate(x + Math.sin(t + i) * 10, y); c.rotate(Math.sin(t * 0.7 + i) * 0.5); c.scale(s, s);
    if (i % 3 === 0) glyph(c, 'heart', 0, 0, 36, '#fff'); else if (i % 3 === 1) { star(c, 0, 0, 20); fs(c, '#fff', 0); } else glyph(c, ICONS[i % 5].id, 0, 0, 36, '#ff5fa2');
    c.restore();
  }
  const S = P ? Math.min(w / 620, (h * (o.room ?? 0.3)) / 520) : Math.min((w * 0.5) / 760, h / 760);
  c.save(); c.translate(cx, cy); c.scale(S, S);
  // Duncan behind, delighted and oblivious
  const per = (t % 8) / 8, wink = per > 0.55 && per < 0.8;
  c.save();
  if (P) { // Duncan peeks out of a round window
    circ(c, 150, -40, 190); fs(c, '#8fe3ff', 0); c.save(); c.clip();
  }
  drawPerson(c, 'duncan', { x: P ? 165 : 200, y: P ? -50 : -130, s: P ? 1.05 : 1.5, t, mood: wink ? 'idle' : (t % 8) > 6.4 ? 'wow' : 'happy', rot: 0.1, lookX: -1, lookY: 0.8 });
  if (P) { c.restore(); circ(c, 150, -40, 190); fs(c, null, 9); }
  c.restore();
  const es = P ? 0.92 : 1.08, ex = P ? -70 : -60, ey = (P ? 30 : 50) + Math.sin(t * 1.8) * 8;
  const glitch = per > 0.5 && per < 0.85;
  drawEgg(c, ex, ey, es, t, { rot: -0.1 + Math.sin(t * 1.8) * 0.03, press: Math.floor(t * 3) % 7 === 0 ? 1 : -1,
    screen: glitch ? g2 => {
      g2.fillStyle = '#3a2a6a'; g2.fillRect(-110, -95, 220, 180);
      g2.fillStyle = 'rgba(95,245,255,.25)'; for (let i = 0; i < 6; i++) g2.fillRect(-110, ((i * 37 + t * 300) % 180) - 95, 220, 4);
      drawPet(g2, { x: 0, y: 78, s: 1.75, t, skin: o.skin, muts: [], mood: wink ? 'smug' : 'shout', lookX: 0.5, face: 1 });
      if (per < 0.56 || per > 0.82) { g2.fillStyle = '#5ff5ff'; for (let i = 0; i < 12; i++) g2.fillRect(((i * 71 + Math.floor(t * 20) * 13) % 200) - 110, ((i * 53) % 170) - 90, 40, 10); }
    } : null });
  // the real resident, out front pulling strings
  const hop = Math.max(0, Math.sin(t * 3.2)) ** 3, px = P ? 150 : 190, py = P ? 250 : 320;
  ell(c, px, py, 80 - hop * 20, 16); fs(c, 'rgba(42,24,64,.25)', 0);
  const boop = sat(1 - (t - (o.boop ?? -9)) / 0.5);
  drawPet(c, { x: px, y: py - hop * 26 - boop * 60, s: P ? 2.3 : 2.9, t, face: -1, skin: o.skin, muts: o.muts ?? [], stage: 0, mood: boop > 0 ? 'happy' : wink ? 'smug' : (t % 8) < 1 ? 'shout' : 'idle', lookX: 0.6, lookY: -0.5, sy: 1 + hop * 0.08 - (hop === 0 ? 0.03 : 0), sx: 1 - hop * 0.05, blink: (t % 3.3) < 0.12, air: hop > 0.3 });
  // speech
  const say = (t % 8) < 1.6 ? 'BEEP!' : wink ? 'my human.' : null;
  if (say) {
    const k = easeBack(sat(((t % 8) < 1.6 ? t % 8 : (per - 0.55) * 8) / 0.25));
    c.save(); c.translate(px + (P ? 60 : 60), py - (P ? 215 : 300)); c.scale(k * (P ? 1.2 : 1), k * (P ? 1.2 : 1)); c.rotate(0.06);
    if (say === 'BEEP!') { c.save(); c.scale(1.25, 0.8); star(c, 0, 0, 80, 12, 0.74, 0.2); fs(c, '#fff36b', 7); c.restore(); label(c, say, 0, 4, 50, '#ff4f9a', { lw: 10 }); }
    else { rr(c, -105, -36, 210, 72, 36); fs(c, '#fff', 7); poly(c, [-30, 30, 0, 30, -34, 62]); fs(c, '#fff', 7); c.fillStyle = '#fff'; c.fillRect(-34, 26, 40, 12); label(c, say, 0, 3, 36, INK, { lw: 0 }); }
    c.restore();
  }
  for (let i = 0; i < 4; i++) { const a = t * 0.8 + i * 1.7; sparkle(c, ex + Math.cos(a * 0.3 + i * 2) * 260, ey + Math.sin(i * 2.4) * 220, 14 + Math.sin(t * 4 + i) * 8, '#fff'); }
  c.restore();
  o.hit = { x: cx + px * S, y: cy + (py - 90) * S, r: 130 * S };
}

export function portrait(cv, o = {}) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  const tall = (o.muts ?? []).some(m => ['ears', 'halo', 'antenna'].includes(m));
  const s = (h / (tall ? 150 : 118)) * (o.zoom ?? 1) / (1 + Math.min(4, (o.muts ?? []).length) * 0.045);
  if (o.silhouette) {
    const tmp = canvas(w, h), g = tmp.getContext('2d');
    drawPet(g, { x: w / 2, y: h * 0.9, s, t: 1, ...o });
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#cdbbe0'; g.fillRect(0, 0, w, h); c.drawImage(tmp, 0, 0);
    label(c, '?', w / 2, h * 0.62, h * 0.3, '#fff', { lw: 0 });
    return;
  }
  ell(c, w / 2, h * 0.9, w * 0.26, h * 0.045); fs(c, 'rgba(42,24,64,.18)', 0);
  drawPet(c, { x: w / 2, y: h * 0.9, s, t: 1, lookX: 0.3, ...o });
}

const CARDS = {
  bedroom: { bg: ['#ffd7a0', '#ffb38a'], cast: [['duncan', 'happy', 0.68]], pet: 'smug' },
  class: { bg: ['#bfe0c8', '#7fb8a8'], cast: [['pruitt', 'sus', 0.78], ['duncan', 'shock', 0.5]], pet: 'shock' },
  tank: { bg: ['#ffc7a0', '#ff9d8a'], cast: [['tank', 'wow', 0.68]], pet: 'shock' },
  night: { bg: ['#232a66', '#4a4f9a'], cast: [['dad', 'tired', 0.82], ['duncan', 'sleep', 0.52]], pet: 'angry' },
  show: { bg: ['#fff0a0', '#ffb0c8'], cast: [['duncan', 'wow', 0.7]], pet: 'happy' },
};
export function drawCard(cv, day, skin, muts, t = 1) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, C = CARDS[day.id] ?? CARDS.bedroom;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = vgrad(c, 0, h, ...C.bg); c.fillRect(0, 0, w, h);
  c.save(); c.translate(w * 0.68, h * 0.5); c.rotate(t * 0.1); c.fillStyle = 'rgba(255,255,255,.14)'; for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [0, 0, 600, -70, 600, 70]); c.fill(); } c.restore();
  C.cast.forEach(([who, mood, x], i) => { const two = C.cast.length > 1; drawPerson(c, who, { x: w * x + (two ? 20 : 0), y: h * (two && i === 0 ? 0.42 : 0.52), s: (h / 400) * (two && i === 0 ? 0.85 : 1.05), t: t + i, mood, lookX: -0.8, lookY: 0.5, bed: day.id === 'night' }); });
  c.fillStyle = day.id === 'night' ? '#6a78c8' : '#d8f0b8'; rr(c, -20, h * 0.84, w + 40, 80, 30); fs(c, c.fillStyle, 5);
  if (day.id === 'night') { c.save(); c.translate(w * 0.36, h * 0.93); drawGerm(c, t, { s: 1.3, face: -1 }); c.restore(); }
  if (day.id === 'show') for (let i = 0; i < 26; i++) { c.save(); c.translate((i * 97.3) % w, ((i * 57.7 + t * 60) % h)); c.rotate(i + t); c.fillStyle = ICONS[i % 5].color; c.fillRect(-6, -4, 12, 8); c.restore(); }
  if (day.id === 'bedroom') { c.save(); c.translate(w * 0.4, h * 0.86); drawOnigiri(c, 1.3); c.restore(); }
  const tall = muts.some(m => m === 'ears' || m === 'halo');
  drawPet(c, { x: w * 0.2, y: h * 0.95, s: (h / 175) * (tall ? 0.85 : 1), t, skin, muts, mood: C.pet, lookX: 1, lookY: -0.4 });
}
export function drawEnding(cv, { skin, muts, won, t }) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  c.save(); c.beginPath(); c.arc(w / 2, h / 2, h / 2 - 6, 0, TAU); c.fillStyle = won ? '#ffe680' : '#d8d0ec'; c.fill(); c.clip();
  c.translate(w / 2, h / 2); c.rotate(t * 0.3); c.fillStyle = won ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.3)';
  for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [0, 0, 400, -50, 400, 50]); c.fill(); }
  c.restore();
  circ(c, w / 2, h / 2, h / 2 - 6); fs(c, null, 6);
  const tall = muts.some(m => ['ears', 'halo', 'antenna'].includes(m)), hop = won ? Math.abs(Math.sin(t * 4)) * 16 : 0;
  const s = (h / (tall ? 190 : 150)) / (1 + muts.length * 0.045);
  ell(c, w / 2, h * 0.86, 80, 14); fs(c, 'rgba(42,24,64,.2)', 0);
  drawPet(c, { x: w / 2, y: h * 0.86 - hop, s, t, skin, muts, mood: won ? (Math.floor(t / 1.5) % 2 ? 'happy' : 'love') : 'sleep', air: hop > 6, lookX: 0.2 });
  if (won) for (let i = 0; i < 5; i++) sparkle(c, w / 2 + Math.cos(i * 1.3 + 0.4) * 165, h / 2 + Math.sin(i * 2.1) * 120, 12 + Math.sin(t * 5 + i) * 7, i % 2 ? '#ff5fa2' : '#fff');
  else for (let i = 0; i < 3; i++) { const q = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - q; label(c, 'z', w / 2 + 60 + q * 50, h * 0.45 - q * 80, 30 + q * 20, '#fff'); c.globalAlpha = 1; }
}
export function drawFaint(cv, skin, muts) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  ell(c, w / 2, h - 22, 110, 14); fs(c, 'rgba(42,24,64,.18)', 0);
  const tall = muts.some(m => ['ears', 'halo', 'antenna'].includes(m));
  drawPet(c, { x: w / 2 - 20, y: h - 22, s: (tall ? 1.25 : 1.6) / (1 + muts.length * 0.045), sx: 1.3, sy: 0.72, rot: -0.12, skin, muts, mood: 'dizzy', t: 1 });
  for (let i = 0; i < 3; i++) { star(c, w / 2 - 80 + i * 60, 40 + (i % 2) * -14 + (tall ? -6 : 20), 13); fs(c, '#ffd23f', 4); }
  // flat battery
  c.save(); c.translate(w - 62, h - 70); c.rotate(0.2); rr(c, -34, -20, 68, 40, 8); fs(c, '#fff', 5); rr(c, 36, -9, 8, 18, 3); fs(c, INK, 0); rr(c, -27, -13, 12, 26, 3); fs(c, '#ff4f5e', 0); c.restore();
}
export function iconCanvas(id, size = 96) {
  const cv = canvas(size, size), c = cv.getContext('2d'), I = ICONS.find(i => i.id === id);
  c.fillStyle = I ? I.color : '#efe6ff'; c.fillRect(0, 0, size, size); c.translate(size / 2, size / 2); c.scale(size / 64, size / 64);
  if (I) { circ(c, 0, 0, 27); fs(c, 'rgba(255,255,255,.85)', 0); drawIcon(c, id, 0.95); }
  else if (id === 'zap') drawBolt(c, 1.3); else if (id === 'poop') drawPoop(c, 1.2); else if (id === 'germ') { c.translate(0, 22); drawGerm(c, 0.3); } else drawCupcake(c, 1);
  return cv;
}
