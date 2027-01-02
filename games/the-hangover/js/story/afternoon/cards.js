// Painted evidence for close inspection. Browser only; each draws in a 480 x 320 frame.
const SERIF = 'Georgia, serif', SANS = 'Helvetica, Arial, sans-serif', MONO = '"Courier New", monospace', HAND = '"Marker Felt", "Comic Sans MS", cursive';
const paint = fn => (c, w, h) => { c.save(); c.scale(w / 480, h / 320); fn(c); c.restore(); };
const fill = (c, col, x = 0, y = 0, w = 480, h = 320) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const dot = (c, col, x, y, r) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const oval = (c, col, x, y, rx, ry, a = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const box = (c, col, x, y, w, h, r = 8) => { c.fillStyle = col; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
const line = (c, col, w, ...p) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const poly = (c, col, ...p) => { c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const txt = (c, s, x, y, px, col = '#222', f = SANS, wt = 700, a = 'center') => { c.font = `${wt} ${px}px ${f}`; c.fillStyle = col; c.textAlign = a; c.textBaseline = 'middle'; c.fillText(s, x, y); };
const grad = (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, a); g.addColorStop(1, b); fill(c, g); };
const sheet = (c, col, x, y, w, h, r = 0, fn) => { c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(r); fill(c, 'rgba(0,0,0,.3)', -w / 2 + 6, -h / 2 + 7, w, h); fill(c, col, -w / 2, -h / 2, w, h); c.translate(-w / 2, -h / 2); fn?.(); c.restore(); };

export const ring = paint(c => {
  grad(c, '#3d6f78', '#1f3d45');
  for (let i = 0; i < 4; i++) box(c, '#e2b394', 150 + i * 46, 40 + (i % 3) * 14, 42, 190, 21);
  box(c, '#e2b394', 150, 170, 180, 170, 30);
  box(c, '#d9b24a', 238, 150, 50, 16, 5); fill(c, '#fff1b8', 240, 153, 46, 3);
  poly(c, '#eaf6ff', 263, 112, 286, 132, 263, 160, 240, 132); poly(c, '#b9d8ee', 263, 132, 286, 132, 263, 160); poly(c, '#fff', 263, 112, 272, 132, 254, 132);
  line(c, '#fff', 3, 300, 100, 300, 124); line(c, '#fff', 3, 288, 112, 312, 112);
  sheet(c, '#f3e6c8', 30, 200, 110, 80, -0.12, () => { txt(c, 'Grandma R.', 55, 28, 16, '#5a3b22', HAND); txt(c, 'est. 1931', 55, 54, 14, '#5a3b22', HAND, 400); });
  line(c, '#ff8a7a', 3, 380, 190, 400, 170, 392, 200, 414, 182); txt(c, 'scratch!', 400, 230, 18, '#ffd0c8', HAND);
});
export const poster = paint(c => {
  grad(c, '#3a0f3f', '#12061c');
  for (let i = 0; i < 24; i++) { dot(c, '#ffd36a', 20 + i * 19, 16, 5); dot(c, '#ffd36a', 20 + i * 19, 304, 5); }
  txt(c, 'THE MIDNIGHT', 240, 70, 40, '#ff5fa8', SERIF, 800); txt(c, 'REVUE', 240, 125, 64, '#ffd36a', SERIF, 800);
  txt(c, 'starring JADE', 240, 185, 28, '#fff', SERIF, 400);
  txt(c, 'Shows nightly 10 PM – 4 AM', 240, 235, 20, '#e8c8ff', SANS, 600); txt(c, 'Tap · Swing · Glitter', 240, 270, 16, '#ff9fcb', HAND, 400);
});
export const note = paint(c => {
  grad(c, '#5b4636', '#3a2c22');
  for (let i = 0; i < 4; i++) sheet(c, '#a9c4a0', 300 + i * 8, 60 + i * 40, 150, 66, 0.2 - i * 0.12, () => { c.strokeStyle = '#3f6b45'; c.lineWidth = 3; c.strokeRect(6, 6, 138, 54); oval(c, '#7fa27c', 75, 33, 16, 20); txt(c, '1', 20, 18, 16, '#2f5a36', SERIF); });
  sheet(c, '#fbf6e6', 40, 30, 270, 260, -0.06, () => {
    txt(c, 'THE PALACE', 135, 30, 20, '#9a7a2a', SERIF);
    for (let i = 0; i < 6; i++) fill(c, 'rgba(80,120,200,.25)', 15, 80 + i * 30, 240, 2);
    txt(c, 'No meter anywhere.', 135, 95, 22, '#1d3b8a', HAND, 400); txt(c, 'Here is $4.', 135, 130, 26, '#1d3b8a', HAND); txt(c, 'Sorry!!', 135, 165, 22, '#1d3b8a', HAND, 400);
    txt(c, '— Dr. S. Price', 150, 215, 22, '#1d3b8a', HAND, 400);
  });
});
export const cigar = paint(c => {
  grad(c, '#6b4a34', '#3b281c');
  c.save(); c.translate(240, 160); c.rotate(-0.25);
  box(c, '#7a4a26', -190, -30, 330, 60, 26); for (let i = 0; i < 12; i++) line(c, 'rgba(40,20,10,.35)', 2, -170 + i * 26, -28, -150 + i * 26, 28);
  box(c, '#9a958e', 120, -28, 60, 56, 10); box(c, '#5d5955', 165, -24, 20, 48, 8);
  box(c, '#d8a93a', -110, -33, 70, 66, 4); fill(c, '#8c1c24', -104, -22, 58, 44); txt(c, 'L.C.', -75, 2, 24, '#ffd970', SERIF, 800);
  c.restore();
});
export const shoes = paint(c => {
  grad(c, '#8a7a66', '#5a4c3e');
  for (const [x, y, r] of [[170, 130, -0.2], [300, 200, 0.15]]) {
    c.save(); c.translate(x, y); c.rotate(r);
    oval(c, '#111', 0, 22, 110, 26); oval(c, '#1d1d24', 0, 0, 108, 40); oval(c, '#3a2a20', -50, -6, 46, 22);
    fill(c, '#e0b84a', 10, -24, 16, 48); oval(c, 'rgba(255,255,255,.25)', 60, -14, 30, 8);
    txt(c, '6', -55, -6, 22, '#e0b84a', SERIF); c.restore();
  }
});
export const jacket = paint(c => {
  grad(c, '#cfc6b8', '#a59a8a');
  poly(c, '#262a36', 150, 30, 330, 30, 420, 90, 450, 290, 390, 290, 360, 150, 360, 310, 120, 310, 120, 150, 90, 290, 30, 290, 60, 90);
  poly(c, '#3a4050', 200, 30, 240, 170, 280, 30); poly(c, '#171a22', 200, 30, 240, 170, 190, 110); poly(c, '#171a22', 280, 30, 240, 170, 290, 110);
  sheet(c, '#f4ecd8', 270, 150, 70, 46, 0.15, () => { fill(c, '#b08a2a', 0, 8, 70, 10); txt(c, 'VILLA', 35, 32, 13, '#6a5020', SERIF); });
  sheet(c, '#6a3f22', 140, 200, 70, 50, -0.1, () => { fill(c, '#dfe8f0', 10, -14, 50, 20); txt(c, 'DOUG B.', 35, -4, 10, '#223'); });
  for (let i = 0; i < 9; i++) line(c, i % 2 ? '#e8892a' : '#222', 3, 370 + (i % 3) * 12, 200 + i * 8, 384 + (i % 3) * 12, 214 + i * 8);
  oval(c, 'rgba(120,160,220,.5)', 90, 150, 22, 30);
});
export const vetkit = paint(c => {
  grad(c, '#4a3a30', '#2a201a');
  box(c, '#c8322a', 90, 70, 300, 200, 18); box(c, '#8a1c18', 190, 40, 100, 40, 10); fill(c, '#3a2c24', 210, 54, 60, 20);
  fill(c, '#fff', 220, 100, 40, 110); fill(c, '#fff', 185, 135, 110, 40);
  txt(c, 'BIG CAT EMERGENCY KIT', 240, 240, 20, '#fff', SANS, 800);
  dot(c, '#f2a33a', 340, 120, 18); for (let i = 0; i < 4; i++) dot(c, '#f2a33a', 322 + i * 12, 96 - (i % 3 ? 6 : 0), 6);
});
export const satchel = paint(c => {
  grad(c, '#2a3040', '#141820');
  c.strokeStyle = '#5a3a20'; c.lineWidth = 14; c.beginPath(); c.arc(240, 150, 130, Math.PI, 0); c.stroke();
  box(c, '#8a5a30', 110, 120, 260, 170, 20); box(c, '#a06a3a', 110, 110, 260, 90, 20); box(c, '#d8b04a', 225, 180, 30, 34, 5);
  const cols = ['#ff4a5a', '#5ad06a', '#ffb02a', '#5ab0ff'];
  cols.forEach((k, i) => { c.strokeStyle = k; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); const x = 150 + i * 55; c.moveTo(x, 130); c.bezierCurveTo(x - 30, 90, x + 30, 80, x, 50); c.stroke(); });
  txt(c, 'A.G.', 320, 250, 22, '#e8c890', SERIF);
});
export const book = paint(c => {
  grad(c, '#3a2a22', '#1e1612');
  sheet(c, '#1f6a48', 140, 20, 200, 280, -0.05, () => {
    fill(c, '#e8c050', 0, 0, 16, 280); txt(c, 'COUNT', 108, 60, 40, '#ffe08a', SERIF, 800); txt(c, 'YOUR WAY', 108, 105, 26, '#fff', SERIF); txt(c, 'TO RICHES', 108, 140, 28, '#ffe08a', SERIF, 800);
    sheet(c, '#fff', 60, 170, 50, 70, -0.2, () => txt(c, 'A♠', 25, 35, 20, '#111')); sheet(c, '#fff', 105, 172, 50, 70, 0.2, () => txt(c, 'K♥', 25, 35, 20, '#c22'));
  });
});
export const chips = paint(c => {
  grad(c, '#6a8aa8', '#c8b088');
  const cols = ['#6b2fa0', '#d8a020', '#1a1a1a', '#b8202a', '#1f7a50'];
  for (let s = 0; s < 5; s++) for (let i = 0; i < 6 + (s % 3) * 2; i++) { const x = 90 + s * 75, y = 260 - i * 14; oval(c, '#000', x, y + 5, 34, 13); oval(c, cols[s], x, y, 34, 13); for (let k = 0; k < 5; k++) fill(c, '#fff', x - 28 + k * 13, y + 8, 6, 5); }
  oval(c, '#6b2fa0', 240, 90, 60, 60); c.strokeStyle = '#fff'; c.lineWidth = 8; c.setLineDash([14, 12]); c.beginPath(); c.arc(240, 90, 52, 0, 7); c.stroke(); c.setLineDash([]);
  dot(c, '#f4ecd8', 240, 90, 38); txt(c, '$5,000', 240, 86, 20, '#4a1a70', SERIF, 800); txt(c, 'BELLAVISTA', 240, 108, 9, '#4a1a70');
});
export const flights = paint(c => {
  fill(c, '#10141c'); txt(c, 'DEPARTURES', 240, 32, 28, '#ffcc33', MONO, 800);
  ['LOS ANGELES', 'BURBANK', 'ONTARIO', 'LONG BEACH', 'SANTA ANA'].forEach((d, i) => { const y = 80 + i * 48; fill(c, '#1c2230', 20, y - 20, 440, 40); txt(c, d, 36, y, 22, '#f0f0f0', MONO, 700, 'left'); txt(c, 'SOLD OUT', 444, y, 22, '#ff5a4a', MONO, 800, 'right'); });
});
export const roofmap = paint(c => {
  grad(c, '#1d3a5a', '#14283e');
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1; for (let i = 0; i < 480; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 320); c.stroke(); } for (let i = 0; i < 320; i += 24) { c.beginPath(); c.moveTo(0, i); c.lineTo(480, i); c.stroke(); }
  c.strokeStyle = '#cfe6ff'; c.lineWidth = 3; c.strokeRect(150, 60, 160, 240); fill(c, '#cfe6ff', 140, 54, 180, 8);
  for (let r = 0; r < 8; r++) for (let k = 0; k < 5; k++) c.strokeRect(165 + k * 28, 80 + r * 26, 16, 16);
  txt(c, 'SEALED', 230, 190, 22, '#ff8a7a', SANS, 800);
  c.setLineDash([8, 8]); c.strokeStyle = '#ffd36a'; c.beginPath(); c.moveTo(310, 50); c.quadraticCurveTo(400, 40, 400, 230); c.stroke(); c.setLineDash([]);
  sheet(c, '#f4f0e6', 375, 225, 60, 18, 0.5); poly(c, '#cfe6ff', 395, 300, 415, 300, 410, 250, 400, 250); dot(c, '#cfe6ff', 405, 244, 8);
  dot(c, '#ff8a7a', 230, 40, 9); txt(c, '?', 230, 18, 24, '#ff8a7a');
});
export const phone = (who, sub = 'Calling…') => paint(c => {
  grad(c, '#2a2e36', '#15171c'); box(c, '#0c0c0e', 160, 10, 160, 300, 22); box(c, '#2f5f8a', 172, 40, 136, 220, 8);
  dot(c, '#e8b0c0', 240, 110, 34); txt(c, who[0], 240, 112, 34, '#fff'); txt(c, who, 240, 175, 24, '#fff'); txt(c, sub, 240, 208, 15, '#cfe0f0', SANS, 400);
});
export const cash = paint(c => {
  grad(c, '#4a3428', '#2a1c16');
  for (let i = 0; i < 8; i++) { const x = 50 + (i % 4) * 98, y = 70 + (i >> 2) * 100; for (let k = 4; k >= 0; k--) box(c, k ? '#7f9a78' : '#b8ccb0', x, y + k * 6, 88, 50, 3); fill(c, '#e0b040', x + 36, y, 16, 50); txt(c, '100', x + 18, y + 25, 13, '#2f5a36', SERIF); }
  txt(c, '$82,400', 240, 36, 34, '#ffd36a', SERIF, 800);
});
export const camera = paint(c => {
  grad(c, '#2a3050', '#141828');
  box(c, '#b8bcc4', 90, 70, 300, 190, 24); box(c, '#8a8e98', 130, 56, 60, 20, 6); box(c, '#111', 110, 95, 190, 140, 8);
  fill(c, '#3a5a8a', 118, 103, 174, 124); txt(c, 'DELETE ALL?', 205, 150, 20, '#fff'); txt(c, 'YES   NO', 205, 190, 18, '#ffd36a');
  dot(c, '#555a64', 345, 165, 28); dot(c, '#c8ccd4', 345, 165, 12);
});
export const tooth = paint(c => {
  grad(c, '#5a7a6a', '#34503f');
  sheet(c, '#fff8e0', 110, 40, 260, 240, 0.05, () => {
    txt(c, 'I.O.U. / BET', 130, 40, 28, '#222', HAND); txt(c, 'Alan bets Stu', 130, 100, 22, '#1d3b8a', HAND, 400); txt(c, "can't pull his", 130, 135, 22, '#1d3b8a', HAND, 400); txt(c, 'own tooth. $20', 130, 170, 22, '#1d3b8a', HAND, 400);
    txt(c, 'PAID', 190, 212, 26, '#c22', SANS, 800);
  });
});
