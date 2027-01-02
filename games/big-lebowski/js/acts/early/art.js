// Pictures drawn beside the text of things the Dude reads. Pure canvas; safe to import headless.
const R = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function paper(c, w, h, col = '#efe8d6') {
  c.fillStyle = col; c.fillRect(0, 0, w, h); const r = R(7);
  for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(90,70,40,${r() * 0.06})`; c.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 2); }
}
const text = (c, s, x, y, font, col = '#222', align = 'left') => { c.font = font; c.fillStyle = col; c.textAlign = align; c.fillText(s, x, y); };

// A ransom note pasted up from magazine letters.
export function ransom(c, w, h) {
  paper(c, w, h, '#e6e2d8'); const r = R(21);
  const lines = ['WE HAVE BUNNY', 'ONE MILLION', 'NO POLICE', 'OR ELSE'];
  const bgs = ['#f4f0e0', '#1a1a1a', '#c8281e', '#f0c020', '#2050a0', '#e8e8e8'];
  lines.forEach((l, j) => {
    let x = 22 + r() * 12;
    for (const ch of l) {
      if (ch === ' ') { x += 12; continue; }
      const s = 28 + r() * 8, bg = bgs[Math.floor(r() * bgs.length)], dark = ['#1a1a1a', '#c8281e', '#2050a0'].includes(bg);
      c.save(); c.translate(x + s * 0.4, 62 + j * 68 + (r() - 0.5) * 10); c.rotate((r() - 0.5) * 0.3);
      c.fillStyle = bg; c.fillRect(-s * 0.42, -s * 0.6, s * 0.84, s * 1.2);
      c.textBaseline = 'middle'; text(c, ch, 0, 2, `${r() < 0.5 ? 'bold' : '900'} ${s}px ${r() < 0.5 ? 'Georgia, serif' : 'Impact, Arial, sans-serif'}`, dark ? '#fff' : '#111', 'center');
      c.restore(); x += s * 0.82;
    }
  });
  c.fillStyle = 'rgba(0,0,0,.05)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
}

export function cheque(c, w, h, v = 1) {
  paper(c, w, h, '#d8e4dc'); c.strokeStyle = '#6a8a7a'; c.lineWidth = 3; c.strokeRect(10, 40, w - 20, h - 80);
  text(c, 'JEFFREY LEBOWSKI', 30, 75, 'bold 18px Georgia, serif', '#2a4a3a'); text(c, '609 Venezia Ave, Venice, CA', 30, 96, '13px Georgia, serif', '#2a4a3a');
  text(c, '199', w - 70, 75, '16px Georgia, serif', '#2a4a3a');
  c.strokeStyle = '#6a8a7a'; c.lineWidth = 1; for (const y of [150, 190, 245]) { c.beginPath(); c.moveTo(30, y); c.lineTo(w - 30, y); c.stroke(); }
  c.strokeRect(w - 130, 120, 100, 34);
  const ink = '#1a2a8a', hand = 'italic 24px "Brush Script MT", "Segoe Script", cursive';
  if (v > 0.15) text(c, 'Oct 10', w - 150, 104, hand, ink);
  if (v > 0.3) { text(c, 'Value Grocer', 40, 145, hand, ink); text(c, '$0.69', w - 120, 145, hand, ink); }
  if (v > 0.5) text(c, 'Sixty-nine cents only', 40, 185, hand, ink);
  if (v > 0.6) {
    const u = Math.min(1, (v - 0.6) / 0.4); c.strokeStyle = ink; c.lineWidth = 2.5; c.beginPath();
    for (let i = 0; i <= 120 * u; i++) { const t = i / 120, x = 250 + t * 190 + Math.cos(t * 50) * 9, y = 232 + Math.sin(t * 50) * 11 * (1 - t * 0.5) + Math.sin(t * 7) * 5; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  }
}

export function flyer(c, w, h) {
  paper(c, w, h, '#f0c8d8');
  text(c, 'MARTY PRESENTS', w / 2, 50, 'bold 20px Georgia, serif', '#40203a', 'center');
  text(c, 'A Cycle in Five Movements', w / 2, 95, 'italic bold 30px Georgia, serif', '#40203a', 'center');
  c.strokeStyle = '#40203a'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(w / 2, 140, 14, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(w / 2, 155); c.quadraticCurveTo(w / 2 - 20, 190, w / 2, 215); c.lineTo(w / 2 - 50, 250); c.moveTo(w / 2, 215); c.lineTo(w / 2 + 60, 200);
  c.moveTo(w / 2 - 8, 170); c.lineTo(w / 2 - 60, 130); c.moveTo(w / 2 - 8, 170); c.lineTo(w / 2 + 50, 150); c.stroke();
  text(c, 'TUESDAY · FOUNTAIN STREET', w / 2, 295, 'bold 18px Georgia, serif', '#40203a', 'center');
}

export function docCard(c, w, h) {
  c.fillStyle = '#3a3028'; c.fillRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2); c.rotate(-0.05);
  c.fillStyle = '#f6f2e8'; c.fillRect(-190, -105, 380, 210);
  text(c, 'DR. M. GOODMAN', 0, -30, 'bold 30px Georgia, serif', '#1a2a4a', 'center');
  text(c, 'Family Practice', 0, 5, 'italic 20px Georgia, serif', '#1a2a4a', 'center');
  c.fillStyle = '#1a2a4a'; c.fillRect(-120, 25, 240, 2);
  text(c, 'Thorough examinations · 555-0148', 0, 60, '16px Georgia, serif', '#333', 'center'); c.restore();
}

export function pager(c, w, h) {
  c.fillStyle = '#1c1c1e'; c.fillRect(0, 0, w, h); c.fillStyle = '#8aa070'; c.fillRect(50, 80, w - 100, 130);
  text(c, '911  CALL NOW', w / 2, 160, 'bold 44px monospace', '#1a2410', 'center');
  c.fillStyle = '#e02010'; c.beginPath(); c.arc(w - 70, 260, 12, 0, 7); c.fill();
}

export function cover(c, w, h) {
  c.fillStyle = '#c81414'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2eee4'; c.fillRect(16, 16, w - 32, h - 32);
  text(c, 'EPOCH', w / 2, 100, 'bold 84px Georgia, serif', '#c81414', 'center');
  const g = c.createLinearGradient(0, 120, 0, 240); g.addColorStop(0, '#b8bcc0'); g.addColorStop(1, '#6a6e74'); c.fillStyle = g; c.fillRect(120, 120, w - 240, 120);
  text(c, 'MAN OF THE YEAR', w / 2, 285, 'bold 30px Georgia, serif', '#1a1a1a', 'center');
}

// Loose photographs, loaded on demand.
const imgs = {};
export function photo(name) {
  const load = () => { if (!imgs[name] && typeof Image !== 'undefined') { const i = new Image(); i.src = new URL(`../../../assets/x/early/${name}.webp`, import.meta.url).href; imgs[name] = i; } return imgs[name]; };
  load();
  const draw = (c, w, h) => {
    c.fillStyle = '#f4f0e6'; c.fillRect(0, 0, w, h); const i = load();
    if (!i) return;
    if (!i.complete) { i.addEventListener('load', () => draw(c, w, h), { once: true }); return; }
    const k = Math.min((w - 24) / i.width, (h - 24) / i.height), iw = i.width * k, ih = i.height * k;
    c.fillStyle = '#2a2420'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f0e6'; c.fillRect((w - iw) / 2 - 10, (h - ih) / 2 - 10, iw + 20, ih + 20);
    c.drawImage(i, (w - iw) / 2, (h - ih) / 2, iw, ih);
  };
  return draw;
}

// The Dude's case, pinned to a cork board in his head. `n` clues are strung together.
export const CLUES = [['No money', 'of his own'], ['Why hire', 'the Dude?'], ['He holds the', 'charity keys']];
export function board(c, w, h, n = 0, sel = -1, order = [0, 1, 2], out = []) {
  c.fillStyle = '#a07a50'; c.fillRect(0, 0, w, h); const r = R(3);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(60,30,10,${r() * 0.25})`; c.fillRect(r() * w, r() * h, 3, 3); }
  c.strokeStyle = '#4a2c18'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12);
  const P = [[95, 95], [240, 215], [385, 95]], Q = [[240, 70], [110, 230], [370, 230]];
  c.strokeStyle = '#c01818'; c.lineWidth = 3; c.beginPath();
  for (let i = 0; i < n; i++) { const [x, y] = P[i]; i ? c.lineTo(x, y - 40) : c.moveTo(x, y - 40); } c.stroke();
  const note = (i, x, y, on, dim, k) => {
    c.save(); c.translate(x, y); c.rotate((i - 1) * 0.06); c.scale(on ? 1.12 : 1, on ? 1.12 : 1);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-62, -40, 130, 90); c.fillStyle = dim ? '#b8b0a0' : on ? '#fff3a0' : '#f2ead6'; c.fillRect(-66, -45, 132, 90);
    if (on) { c.strokeStyle = '#e8a92c'; c.lineWidth = 5; c.strokeRect(-66, -45, 132, 90); }
    text(c, CLUES[i][0], 0, -2, 'bold 19px Georgia, serif', '#2a2018', 'center'); text(c, CLUES[i][1], 0, 24, 'bold 19px Georgia, serif', '#2a2018', 'center');
    c.fillStyle = '#c01818'; c.beginPath(); c.arc(0, -36, 7, 0, 7); c.fill();
    if (k) text(c, String(k), -52, -24, 'bold 18px Georgia, serif', '#c01818', 'center');
    c.restore();
  };
  for (let i = 0; i < n; i++) note(i, ...P[i], false, false, i + 1);
  order.forEach((i, j) => { if (i >= n) note(i, ...Q[j], j === sel, out.includes(j)); });
}

// A rotary dial, for the side panel.
export function dial(c, w, h, done, n) {
  c.fillStyle = '#2a2420'; c.fillRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2);
  c.fillStyle = '#c8b48c'; c.beginPath(); c.arc(0, 0, 140, 0, 7); c.fill();
  for (let i = 0; i < 10; i++) { const a = -0.3 - i * 0.5, x = Math.cos(a) * 100, y = Math.sin(a) * 100; c.fillStyle = '#f4f0e4'; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill(); text(c, String((i + 1) % 10), x, y + 8, 'bold 22px Georgia, serif', '#222', 'center'); }
  c.fillStyle = '#f4f0e4'; c.beginPath(); c.arc(0, 0, 55, 0, 7); c.fill();
  text(c, 'WALTER', 0, -8, 'bold 18px Georgia, serif', '#222', 'center'); text(c, '5550142'.slice(0, done).padEnd(n, '·'), 0, 22, 'bold 20px monospace', '#a01818', 'center');
  c.restore();
}

// What was in the envelope: gauze, and the least glimpse of green.
export function gauze(c, w, h) {
  c.fillStyle = '#1c1a18'; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h / 2); c.rotate(-0.08); c.fillStyle = '#c8a468'; c.fillRect(-190, -120, 380, 240); c.fillStyle = '#b08c54'; c.beginPath(); c.moveTo(-190, -120); c.lineTo(0, -20); c.lineTo(190, -120); c.fill();
  const r = R(9);
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${225 + r() * 30},${222 + r() * 30},${215 + r() * 30},.8)`; c.beginPath(); c.ellipse((r() - 0.5) * 150, 20 + (r() - 0.5) * 80, 30 + r() * 30, 18 + r() * 16, r() * 3, 0, 7); c.fill(); }
  c.strokeStyle = 'rgba(150,140,130,.35)'; c.lineWidth = 1; for (let i = -100; i < 100; i += 7) { c.beginPath(); c.moveTo(i, -40); c.lineTo(i + 30, 80); c.stroke(); }
  c.fillStyle = '#efece4'; c.beginPath(); c.ellipse(10, 20, 80, 30, -0.2, 0, 7); c.fill();
  c.fillStyle = '#1fb84a'; c.beginPath(); c.ellipse(82, 4, 11, 8, -0.2, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(77, 0, 5, 3);
  c.restore();
}
