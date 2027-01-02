// Painted evidence for cards and close inspection. Only called in the browser.
const F = (px, w = 600, fam = 'Georgia, serif') => `${w} ${Math.round(px)}px ${fam}`;
const MONO = '"Courier New", monospace', SANS = 'Helvetica, Arial, sans-serif', HAND = '"Comic Sans MS", "Marker Felt", cursive';

function bg(c, w, h, col = '#2a211c') { c.fillStyle = col; c.fillRect(0, 0, w, h); }
function paper(c, x, y, w, h, col = '#f4efe2', rot = 0) {
  c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(rot);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
  c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); c.restore();
}
function txt(c, s, x, y, px, col = '#222', o = {}) { c.font = F(px, o.w || 600, o.f); c.fillStyle = col; c.textAlign = o.a || 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y, o.max); }
function rules(c, x, y, w, n, gap, col = 'rgba(0,0,0,0.18)') { c.fillStyle = col; for (let i = 0; i < n; i++) c.fillRect(x, y + i * gap, w * (0.6 + ((i * 37) % 40) / 100), Math.max(2, gap * 0.25)); }
const card = fn => (c, w, h) => { c.save(); fn(c, w, h, Math.min(w, h * 1.5) / 320); c.restore(); };

export const receipt = card((c, w, h, k) => {
  bg(c, w, h, '#3b4a52'); const pw = w * 0.5, x = w * 0.25; paper(c, x, h * 0.04, pw, h * 0.92, '#fbfaf5');
  txt(c, 'BELLAVISTA', w / 2, h * 0.15, 20 * k, '#1d3b6a', { w: 800, max: pw - 10 });
  txt(c, 'CASH SERVICES', w / 2, h * 0.25, 10 * k, '#444', { f: MONO });
  txt(c, 'WITHDRAWAL', w / 2, h * 0.4, 12 * k, '#222', { f: MONO });
  txt(c, '$800.00', w / 2, h * 0.54, 26 * k, '#b3261e', { f: MONO, w: 800 });
  txt(c, 'TIME 23:05', w / 2, h * 0.7, 13 * k, '#222', { f: MONO });
  txt(c, 'CARD ****4417', w / 2, h * 0.82, 10 * k, '#666', { f: MONO });
});
export const ticket = card((c, w, h, k) => {
  bg(c, w, h, '#40302a'); paper(c, w * 0.15, h * 0.15, w * 0.7, h * 0.7, '#f2d27a');
  c.fillStyle = '#8a1f2b'; c.fillRect(w * 0.15, h * 0.15, w * 0.7, h * 0.18);
  txt(c, 'THE PALACE · VALET', w / 2, h * 0.24, 15 * k, '#f7e3a8', { w: 800, max: w * 0.66 });
  txt(c, 'No. 0517', w / 2, h * 0.47, 28 * k, '#8a1f2b', { f: MONO, w: 800 });
  txt(c, 'IN  5:15 AM', w / 2, h * 0.64, 16 * k, '#222', { f: MONO });
  txt(c, 'VEH: blk/wht ??', w / 2, h * 0.76, 12 * k, '#1d3b8a', { f: HAND });
});
export const wristband = card((c, w, h, k) => {
  bg(c, w, h, '#b98a6a'); paper(c, w * 0.04, h * 0.32, w * 0.92, h * 0.36, '#f6f8fa');
  c.fillStyle = '#2f7fb8'; c.fillRect(w * 0.04, h * 0.32, w * 0.12, h * 0.36);
  txt(c, '+', w * 0.1, h * 0.5, 34 * k, '#fff', { f: SANS, w: 800 });
  txt(c, 'WENNECK, PHIL', w * 0.2, h * 0.42, 16 * k, '#111', { f: MONO, w: 800, a: 'left' });
  txt(c, 'DESERT VALLEY MEDICAL', w * 0.2, h * 0.52, 10 * k, '#333', { f: MONO, a: 'left' });
  txt(c, 'ER  02:45', w * 0.2, h * 0.61, 11 * k, '#333', { f: MONO, a: 'left' });
  c.fillStyle = '#111'; for (let i = 0; i < 18; i++) c.fillRect(w * 0.74 + i * w * 0.01, h * 0.4, (i % 3) + 1, h * 0.2);
});
export const tooth = card((c, w, h, k) => {
  bg(c, w, h, '#5a6b78'); c.translate(w / 2, h / 2); c.scale(k * 1.3, k * 1.3); c.rotate(-0.3);
  c.fillStyle = '#e8d3a8'; c.beginPath(); c.moveTo(-14, 0); c.quadraticCurveTo(-8, 50, 0, 58); c.quadraticCurveTo(8, 50, 14, 0); c.fill();
  c.fillStyle = '#fffdf4'; c.beginPath(); c.moveTo(-22, -40); c.quadraticCurveTo(0, -48, 22, -40); c.lineTo(16, 6); c.quadraticCurveTo(0, 14, -16, 6); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(-12, -34, 5, 26);
});
export const chart = card((c, w, h, k) => {
  bg(c, w, h, '#6b4a2e'); paper(c, w * 0.08, h * 0.05, w * 0.84, h * 0.92, '#f7f7f2');
  c.fillStyle = '#999'; c.fillRect(w * 0.38, 0, w * 0.24, h * 0.09);
  const L = w * 0.13;
  txt(c, 'EMERGENCY ADMISSION', L, h * 0.17, 13 * k, '#1f5f8a', { f: SANS, w: 800, a: 'left' });
  txt(c, 'WENNECK, P.   ARR 02:45', L, h * 0.3, 12 * k, '#222', { f: MONO, a: 'left' });
  txt(c, 'Party of 4. No infant.', L, h * 0.42, 12 * k, '#1d3b8a', { f: HAND, a: 'left' });
  txt(c, 'Mild concussion, bruised ribs', L, h * 0.54, 11 * k, '#1d3b8a', { f: HAND, a: 'left', max: w * 0.74 });
  c.strokeStyle = '#c0262d'; c.lineWidth = 2.5 * k; c.strokeRect(L - 6, h * 0.64, w * 0.74, h * 0.2);
  txt(c, 'TOX: "SKY HIGH" +++', w / 2, h * 0.74, 16 * k, '#c0262d', { f: MONO, w: 800, max: w * 0.7 });
});
export const ring = card((c, w, h, k) => {
  bg(c, w, h, '#1c1420'); c.fillStyle = '#5a1028'; c.beginPath(); c.roundRect ? c.roundRect(w * 0.25, h * 0.15, w * 0.5, h * 0.75, 14) : c.rect(w * 0.25, h * 0.15, w * 0.5, h * 0.75); c.fill();
  c.strokeStyle = '#e6c15a'; c.lineWidth = 7 * k; c.beginPath(); c.arc(w / 2, h * 0.6, 30 * k, 0, 7); c.stroke();
  c.fillStyle = '#e8f6ff'; c.beginPath(); c.moveTo(w / 2 - 18 * k, h * 0.6 - 40 * k); c.lineTo(w / 2 - 10 * k, h * 0.6 - 52 * k); c.lineTo(w / 2 + 10 * k, h * 0.6 - 52 * k); c.lineTo(w / 2 + 18 * k, h * 0.6 - 40 * k); c.lineTo(w / 2, h * 0.6 - 26 * k); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 1.5; for (const [x, y] of [[0.62, 0.25], [0.38, 0.33]]) { c.beginPath(); c.moveTo(w * x - 8, h * y); c.lineTo(w * x + 8, h * y); c.moveTo(w * x, h * y - 8); c.lineTo(w * x, h * y + 8); c.stroke(); }
});
export const envelope = card((c, w, h, k) => {
  bg(c, w, h, '#6a5038'); paper(c, w * 0.12, h * 0.18, w * 0.76, h * 0.64, '#d9b77a');
  c.fillStyle = '#7fae7a'; for (let i = 0; i < 4; i++) c.fillRect(w * (0.25 + i * 0.12), h * 0.1 + (i % 2) * 6, w * 0.16, h * 0.12);
  txt(c, 'VEGAS', w / 2, h * 0.52, 48 * k, '#151515', { f: HAND, w: 800 });
  c.fillStyle = '#151515'; c.fillRect(w * 0.25, h * 0.68, w * 0.5, 4 * k);
});
export const note = (title, rows, o = {}) => card((c, w, h, k) => {
  bg(c, w, h, o.bg || '#3a2e28'); paper(c, w * 0.1, h * 0.08, w * 0.8, h * 0.84, o.paper || '#f6f0dc');
  txt(c, title, w / 2, h * 0.22, 18 * k, o.ink || '#7a1f2b', { w: 800, max: w * 0.74, f: o.f });
  rows.forEach((r, i) => txt(c, r, w / 2, h * (0.42 + i * 0.15), 13 * k, '#2a2a40', { f: o.body || HAND, max: w * 0.72 }));
});
export const pact = note('SACRED PACT', ['of Eternal Brotherhood', 'Art. 1  Wolves forever', 'Art. 2  No take-backs', 'NOTARIZED ✓'], { paper: '#efe2c0' });
export const address = note('MARRIAGE LICENSE', ['Groom: Stuart Price', 'Bride: Jade', '825 Saguaro Court, Apt 825'], { ink: '#c2185b', paper: '#fff0f5' });
export const careRules = note('SID’S RULES', ['1. Wax the tires', '2. Alan never drives', '3. Phil never drives', '4. Only Doug. ONLY Doug.']);
export const speech = note('REMARKS (p. 1 of 9)', ['Good evening.', 'Wolf pack: 1 → 2 → 4', 'Pause for applause', 'HOWL? (optional)'], { ink: '#1d3b8a' });

// Simple stand-in portrait used until the rendered wedding photo is available.
export const wedding = card((c, w, h, k) => {
  bg(c, w, h, '#f7f2ea'); c.fillStyle = '#e9b7c6'; c.fillRect(w * 0.05, h * 0.07, w * 0.9, h * 0.72);
  const fig = (x, s, suit, hair) => { c.fillStyle = suit; c.fillRect(x - 18 * s, h * 0.5, 36 * s, h * 0.29); c.fillStyle = '#e0b090'; c.beginPath(); c.arc(x, h * 0.42, 13 * s, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); c.arc(x, h * 0.4, 14 * s, Math.PI, 0); c.fill(); };
  fig(w * 0.1, k, '#c9d3e0', '#5a3a20'); fig(w * 0.26, k, '#c9d3e0', '#222'); fig(w * 0.44, k * 1.05, '#f3e3a0', '#e8c060'); fig(w * 0.62, k * 1.05, '#c9d3e0', '#4a3020'); fig(w * 0.8, k, '#c9d3e0', '#8a6a40');
  txt(c, 'Just Married!', w / 2, h * 0.89, 18 * k, '#c2185b', { w: 'italic 700' });
});
export const merch = card((c, w, h, k) => {
  bg(c, w, h, '#4a2a3a');
  c.fillStyle = '#fff'; c.fillRect(w * 0.1, h * 0.35, w * 0.2, h * 0.4); c.strokeStyle = '#fff'; c.lineWidth = 6 * k; c.beginPath(); c.arc(w * 0.31, h * 0.55, 14 * k, -1.5, 1.5); c.stroke();
  c.fillStyle = '#e0457b'; c.beginPath(); c.arc(w * 0.52, h * 0.62, 34 * k, Math.PI, 0); c.fill(); c.fillRect(w * 0.52, h * 0.6, 50 * k, 8 * k);
  c.fillStyle = '#fff'; c.fillRect(w * 0.72, h * 0.2, w * 0.22, h * 0.6); c.fillStyle = '#e0457b'; c.fillRect(w * 0.72, h * 0.2, w * 0.22, h * 0.2);
  for (const [x, y] of [[0.2, 0.55], [0.52, 0.52]]) txt(c, 'S♥J', w * x, h * y, 14 * k, x < 0.3 ? '#e0457b' : '#fff', { f: SANS, w: 800 });
  rules(c, w * 0.74, h * 0.46, w * 0.18, 5, h * 0.06);
});
export const phone = (name, sub = 'calling…') => card((c, w, h, k) => {
  bg(c, w, h, '#15171c'); c.fillStyle = '#26303c'; c.fillRect(w * 0.3, h * 0.05, w * 0.4, h * 0.9);
  txt(c, name, w / 2, h * 0.35, 20 * k, '#fff', { f: SANS, max: w * 0.36 }); txt(c, sub, w / 2, h * 0.5, 11 * k, '#aab', { f: SANS, max: w * 0.36 });
  c.fillStyle = '#3cb371'; c.beginPath(); c.arc(w / 2, h * 0.75, 12 * k, 0, 7); c.fill();
});
