// Draws the shorter challenges on a flat board over the scene. Pieces carry symbols only;
// every word about them lives in the HUD at the edge of the screen.
import { sat, clamp, TAU, easeOut } from '../core/util.js';

export const BOARDS = ['tumbler', 'trace', 'console', 'switch', 'lattice', 'beads'];
const LANE = ['#ffb040', '#50c8ff', '#ff6a80', '#80e070', '#c090ff', '#f0e060'];
const GOOD = '#70f0a0', BAD = '#ff5040';
const THEMES = {
  paper: { bg: '#e9e4d2', band: '#cfe0c8', ink: '#2c2c38', edge: '#a8a290', font: '"Courier Prime", monospace' },
  crt: { bg: '#06140c', band: '#0a2014', ink: '#70ffa0', edge: '#2a6a40', font: 'VT323, monospace', glow: 1 },
  chalk: { bg: '#1e3028', band: '#22362c', ink: '#e8ece4', edge: '#8a6a48', font: 'Fraunces, serif' },
  case: { bg: '#8a6440', band: '#7e5a38', ink: '#2c2420', edge: '#4a3020', font: '"Courier Prime", monospace', card: '#efe6d0' },
};

function shape(c, i, x, y, r) {
  c.beginPath();
  const poly = (n, rot = -Math.PI / 2, k = 1) => { for (let j = 0; j < n; j++) { const a = rot + j / n * TAU, q = j % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };
  switch (i % 6) {
    case 0: c.arc(x, y, r * 0.85, 0, TAU); break;
    case 1: poly(3); break;
    case 2: c.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5); break;
    case 3: poly(4); break;
    case 4: poly(10, -Math.PI / 2, 0.45); break;
    case 5: { const a = r * 0.35, b = r * 0.9; for (const [u, v] of [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]) c.lineTo(x + u, y + v); c.closePath(); }
  }
}
function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }

export class Board {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.g = null; this.hits = []; this.parts = []; this.t = 0; this.shake = 0; this.fxs = [];
    this.inset = { top: 120, bottom: 150 };
  }
  get on() { return !!this.g; }
  show(g) { this.g = g; this.parts = []; this.fxs = []; this.t = 0; this.hits = []; this.cv.hidden = !g; this.ghosts = []; if (g) this.resize(); }
  resize() {
    const d = Math.min(2, devicePixelRatio || 1); this.W = innerWidth; this.H = innerHeight;
    this.cv.width = Math.round(this.W * d); this.cv.height = Math.round(this.H * d); this.d = d;
    const short = this.H < 520, top = short ? 60 : this.W < 700 ? 150 : this.inset.top, bot = short ? 70 : this.W < 600 ? 170 : this.inset.bottom;
    // short screens keep the switchboard between the HUD corners
    const side = short && this.g?.kind === 'switch' ? Math.max(16, Math.min(this.W * 0.31, 280, (this.W - 320) / 2)) : 16;
    this.box = { x: side, y: top, w: this.W - side * 2, h: Math.max(160, this.H - top - bot) };
    this.box.cx = this.box.x + this.box.w / 2; this.box.cy = this.box.y + this.box.h / 2; this.tall = this.box.h > this.box.w * 1.1;
  }
  pick(x, y) { for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.i; } return -1; }
  // Screen point in lattice space.
  at(x, y) { const m = this.map; return m ? [(x - m.x) / m.k, -(y - m.y) / m.k] : null; }
  nav(n) { return n && this.flip ? [-n[1], -n[0]] : n; }

  burst(x, y, col, n = 14, sp = 220) { for (let i = 0; i < n * (this.calm ? 0.3 : 1); i++) { const a = Math.random() * TAU, v = sp * (0.3 + Math.random()); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.4, col, s: 2 + Math.random() * 3 }); } }
  ring(x, y, col, r = 60) { this.fxs.push({ x, y, col, r, t: 0 }); }
  center(i) { const h = this.hits.find(q => q.i === i); return h ? [h.x + h.w / 2, h.y + h.h / 2] : [this.box.cx, this.box.cy]; }
  event(e) {
    const g = this.g; if (!g) return; const B = this.box, [x, y] = this.center(e.i ?? e.lane);
    switch (e.type) {
      case 'set': { const p = this.ringPt?.(e.i) || [x, y]; this.burst(...p, e.perfect ? '#ffe080' : GOOD, e.perfect ? 30 : 16); this.ring(...p, GOOD, 50); break; }
      case 'reject': this.shake = 1; this.burst(B.cx, B.cy, BAD, 40, 400); break;
      case 'miss': if (e.x !== undefined) { const p = this.pt(e.x, e.y); this.burst(...p, BAD, 20); } else this.burst(x, y, BAD, 10); this.shake = 0.6; break;
      case 'find': case 'flip': case 'move': this.burst(x, y, e.type === 'move' ? (e.who === 1 ? '#c04030' : LANE[1]) : GOOD, e.type === 'move' ? 6 : 14); if (e.type !== 'move') this.ring(x, y, GOOD, 50); break;
      case 'route': this.burst(x, y, LANE[e.lane], 16); this.ring(x, y, LANE[e.lane], 70); this.ghosts.push({ lane: e.lane, t: 0 }); break;
      case 'grow': { const p = this.pt(e.x, e.y); this.burst(...p, '#a0e8ff', 24, 260); this.ring(...p, '#a0e8ff', 70); break; }
      case 'result': if (e.w === 1) this.burst(B.cx, B.cy, '#ffc860', 40, 350); break;
      case 'round': case 'win': if (g.rejected) break; this.burst(B.cx, B.cy, '#ffd070', e.type === 'win' ? 60 : 24, 420); this.ring(B.cx, B.cy, '#ffd070', 260); break;
      case 'lose': this.shake = 1; break;
    }
  }
  pt(x, y) { return [this.map.x + x * this.map.k, this.map.y - y * this.map.k]; }

  draw(dt) {
    const g = this.g; if (!g) return;
    if (this.W !== innerWidth || this.H !== innerHeight) this.resize();
    const c = this.c, W = this.W, H = this.H; this.t += dt; this.shake = Math.max(0, this.shake - dt * 3);
    c.setTransform(this.d, 0, 0, this.d, 0, 0); c.clearRect(0, 0, W, H);
    const bg = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    const solid = g.kind === 'lattice' ? 0.92 : 0.62;
    bg.addColorStop(0, `rgba(8,10,12,${solid})`); bg.addColorStop(1, `rgba(4,4,6,${Math.min(1, solid + 0.25)})`);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.save();
    const s = this.shake * this.shake * 8 * (this.shakeK ?? 1); c.translate(Math.sin(this.t * 60) * s, Math.cos(this.t * 53) * s);
    const inK = easeOut(this.t / 0.35); c.globalAlpha = inK;
    this.hits = []; this.flip = false;
    this[g.kind](c, g, dt);
    c.globalAlpha = 1;
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + 200 * dt; c.globalAlpha = sat(1 - p.t / p.life); c.fillStyle = p.col; c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const f of this.fxs) { f.t += dt * 2.2; c.globalAlpha = sat(1 - f.t); c.strokeStyle = f.col; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, f.r * easeOut(f.t), 0, TAU); c.stroke(); }
    this.fxs = this.fxs.filter(f => f.t < 1);
    c.restore();
  }

  // ------------------------------------------------------------ tumbler
  tumbler(c, g) {
    const B = this.box, R = Math.min(B.w, B.h) * 0.47, n = g.rings.length, inner = R * 0.3, step = (R - inner) / n, cx = B.cx, cy = B.cy;
    const rad = i => R - step * (i + 0.5), A = a => a - Math.PI / 2;
    this.ringPt = i => { const a = A(g.rings[i].gate); return [cx + Math.cos(a) * rad(i), cy + Math.sin(a) * rad(i)]; };
    const gentle = g.L.gentle, metal = gentle ? ['#c8d4e0', '#6a7888'] : ['#c8a060', '#5a4020'];
    // housing
    let gr = c.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R * 1.08); gr.addColorStop(0, '#3a3630'); gr.addColorStop(1, '#121110');
    c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R * 1.06, 0, TAU); c.fill(); c.strokeStyle = metal[1]; c.lineWidth = 4; c.stroke();
    g.rings.forEach((r, i) => {
      const m = rad(i), w = step * 0.78, cur = i === g.i && g.state === 'play';
      gr = c.createLinearGradient(cx - m, cy - m, cx + m, cy + m); gr.addColorStop(0, r.set ? '#5a8a68' : cur ? metal[0] : '#6a645a'); gr.addColorStop(1, r.set ? '#1e3a28' : cur ? metal[1] : '#26241f');
      c.strokeStyle = gr; c.lineWidth = w; c.beginPath(); c.arc(cx, cy, m, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.5; c.beginPath();
      for (let k = 0; k < 36; k++) { const a = A(r.a) + k / 36 * TAU, l = k % 3 ? 0.2 : 0.4; c.moveTo(cx + Math.cos(a) * (m + w / 2), cy + Math.sin(a) * (m + w / 2)); c.lineTo(cx + Math.cos(a) * (m + w / 2 - w * l), cy + Math.sin(a) * (m + w / 2 - w * l)); }
      c.stroke();
      if (cur) {
        c.strokeStyle = '#0e3a22'; c.lineWidth = w; c.beginPath(); c.arc(cx, cy, m, A(r.gate - r.win), A(r.gate + r.win)); c.stroke();
        c.strokeStyle = GOOD; c.lineWidth = 3; for (const q of [m - w / 2, m + w / 2]) { c.beginPath(); c.arc(cx, cy, q, A(r.gate - r.win), A(r.gate + r.win)); c.stroke(); }
        c.strokeStyle = '#e0ffe8'; c.lineWidth = w; c.beginPath(); c.arc(cx, cy, m, A(r.gate) - 0.02, A(r.gate) + 0.02); c.stroke();
      }
      const a = A(r.a), x = cx + Math.cos(a) * m, y = cy + Math.sin(a) * m;
      c.save(); c.shadowColor = r.set ? GOOD : cur ? '#ffb040' : 'transparent'; c.shadowBlur = 16;
      c.fillStyle = r.set ? GOOD : cur ? '#fff0c0' : g.rejected ? BAD : '#8a8478'; c.beginPath(); c.arc(x, y, Math.max(5, w * (cur ? 0.42 : 0.28)), 0, TAU); c.fill(); c.restore();
      if (cur) { c.strokeStyle = '#3a2000'; c.lineWidth = 2; c.stroke(); }
    });
    // the key in the middle fills as rings set
    c.fillStyle = '#0c0b0a'; c.beginPath(); c.arc(cx, cy, inner * 0.92, 0, TAU); c.fill();
    c.strokeStyle = g.rejected ? BAD : GOOD; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, inner * 0.8, -Math.PI / 2, -Math.PI / 2 + TAU * g.progress); c.stroke();
    c.fillStyle = g.rejected ? BAD : g.state === 'won' ? GOOD : metal[0];
    c.save(); c.translate(cx, cy); c.rotate(g.progress * Math.PI / 2); c.beginPath(); c.arc(0, -inner * 0.12, inner * 0.2, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-inner * 0.08, 0); c.lineTo(inner * 0.08, 0); c.lineTo(inner * 0.16, inner * 0.42); c.lineTo(-inner * 0.16, inner * 0.42); c.fill(); c.restore();
  }

  // ------------------------------------------------------------ trace
  grid(cols, rows, aspect = 1, max = 130, gap = 8) {
    const B = this.box; let cw = Math.min(max, (B.w - gap * (cols - 1)) / cols, ((B.h - gap * (rows - 1)) / rows) * aspect), ch = cw / aspect;
    const W = cw * cols + gap * (cols - 1), H = ch * rows + gap * (rows - 1), x0 = B.cx - W / 2, y0 = B.cy - H / 2;
    return { cw, ch, x0, y0, W, H, at: (i, j) => [x0 + i * (cw + gap), y0 + j * (ch + gap)] };
  }
  trace(c, g) {
    const L = g.L, th = THEMES[L.theme]; let cols = g.cols, rows = g.rows;
    this.flip = this.tall && cols > rows;
    const cell = i => { const x = i % cols, y = Math.floor(i / cols); return this.flip ? [y, x] : [x, y]; };
    const aspect = L.mode === 'odd' ? 1 : L.mode === 'pair' ? 1.3 : 1.1;
    const G = this.grid(this.flip ? rows : cols, this.flip ? cols : rows, aspect, L.mode === 'odd' ? 104 : 170, L.mode === 'odd' ? 6 : 14);
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 30; c.fillStyle = th.bg; rr(c, G.x0 - 14, G.y0 - 14, G.W + 28, G.H + 28, L.theme === 'crt' ? 22 : 6); c.fill(); c.restore();
    c.strokeStyle = th.edge; c.lineWidth = L.theme === 'chalk' || L.theme === 'case' ? 8 : 3; rr(c, G.x0 - 14, G.y0 - 14, G.W + 28, G.H + 28, L.theme === 'crt' ? 22 : 6); c.stroke();
    const deal = k => easeOut((g.roundT - k * 0.012) / 0.3);
    for (const k of g.cards) {
      const [i, j] = cell(k.i), [x0, y] = G.at(i, j), w = G.cw, h = G.ch, x = x0 + (k.bad > 0 ? Math.sin(k.bad * 60) * 5 : 0), e = deal(k.i);
      this.hits.push({ i: k.i, x: x0, y, w, h });
      c.save(); c.globalAlpha *= e; const cx = x + w / 2, cy = y + h / 2;
      if (L.mode === 'odd') {
        c.fillStyle = j % 2 ? th.band : th.bg; c.fillRect(x, y, w, h);
        if (k.done) { c.fillStyle = k.wrong ? 'rgba(255,80,64,.25)' : 'rgba(255,190,60,.35)'; c.fillRect(x, y, w, h); }
        c.save(); c.translate(cx, cy); c.rotate(k.rot * Math.PI / 2);
        c.fillStyle = th.ink; if (th.glow) { c.shadowColor = th.ink; c.shadowBlur = 8; }
        if (k.wrong) c.globalAlpha *= 0.4;
        c.font = `bold ${h * (th.glow ? 0.72 : 0.56)}px ${th.font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k.g, 0, h * 0.02);
        if (k.mark) { c.beginPath(); c.arc(w * 0.3, -h * 0.3, Math.max(3, w * 0.07), 0, TAU); c.fill(); }
        c.restore();
        if (k.done && !k.wrong) { c.strokeStyle = L.theme === 'paper' ? '#c02020' : '#ffc040'; c.lineWidth = 3; c.beginPath(); c.ellipse(cx, cy, w * 0.44, h * 0.4, 0.2, 0, TAU); c.stroke(); }
      } else if (L.mode === 'pair') {
        const sel = g.sel === k.i; if (k.done) c.globalAlpha *= 0.55;
        c.fillStyle = th.card || (j % 2 ? '#f2eedf' : '#dcebd6'); rr(c, x, y - (sel ? 4 : 0), w, h, 5); c.fill();
        if (sel || k.bad > 0) { c.strokeStyle = sel ? '#ffb020' : BAD; c.lineWidth = 5; c.stroke(); }
        const oy = sel ? -4 : 0;
        if (L.words) {
          // an index card with scribbled lines and a coloured pin
          c.fillStyle = 'rgba(60,80,140,.35)'; for (let q = 0; q < 4; q++) c.fillRect(x + w * 0.14, y + oy + h * (0.5 + q * 0.11), w * (0.4 + ((k.pair * 7 + q * 3 + k.side) % 5) * 0.07), 2.5);
          c.fillStyle = LANE[k.pair]; shape(c, k.pair, cx, y + oy + h * 0.27, h * 0.17); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1.5; c.stroke();
        } else {
          // a fragment of printout: a row of punched holes unique to the pair
          const bits = [...k.g].map(q => parseInt(q, 16)), bw = w * 0.8 / 4, bh = h * 0.6 / 3;
          for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { const on = (bits[r] >> q) & 1; c.fillStyle = on ? th.ink : 'rgba(0,0,0,.1)'; rr(c, x + w * 0.1 + q * bw + 3, y + oy + h * 0.2 + r * bh + 3, bw - 6, bh - 6, 3); c.fill(); }
          c.fillStyle = LANE[k.pair]; shape(c, k.pair, x + w - 12, y + oy + 12, 7); c.fill();
        }
      } else {
        // scraps of one printout: the trace climbs from scrap to scrap
        const n = L.n, lvl = q => 0.85 - q / n * 0.7;
        if (k.done) c.globalAlpha *= 0.3;
        c.fillStyle = '#f4f0e2'; c.beginPath(); c.moveTo(x, y + 4); for (let q = 0; q <= 8; q++) c.lineTo(x + w * q / 8, y + ((q * 7 + k.k) % 3) * 3); for (let q = 8; q >= 0; q--) c.lineTo(x + w * q / 8, y + h - ((q * 5 + k.k) % 3) * 3); c.closePath(); c.fill();
        if (k.bad > 0) { c.strokeStyle = BAD; c.lineWidth = 4; c.stroke(); }
        c.fillStyle = 'rgba(120,170,120,.3)'; for (let q = 0; q < 4; q++) c.fillRect(x + 4, y + h * (0.1 + q * 0.22), w - 8, h * 0.1);
        c.strokeStyle = '#b02a20'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 4, y + h * lvl(k.k)); c.lineTo(x + w * 0.5, y + h * (lvl(k.k + 0.5) + (g.round ? 0.05 : -0.05))); c.lineTo(x + w - 4, y + h * lvl(k.k + 1)); c.stroke();
        c.fillStyle = th.ink; for (let q = 0; q <= k.k; q++) { c.beginPath(); c.arc(x + 12 + q * Math.min(12, (w - 24) / 6), y + h - 12, 3.5, 0, TAU); c.fill(); }
      }
      if (this.cursor && g.cur === k.i) { c.globalAlpha = 1; c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.strokeRect(x - 2, y - 2, w + 4, h + 4); c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(x - 4, y - 4, w + 8, h + 8); }
      c.restore();
    }
    if (L.mode === 'pair') for (const a of g.cards) if (a.done && a.side === 0) { // threads between joined pairs
      const b = g.cards.find(q => q.pair === a.pair && q.side === 1), [x1, y1] = G.at(...cell(a.i)), [x2, y2] = G.at(...cell(b.i));
      c.strokeStyle = LANE[a.pair]; c.lineWidth = 3; c.beginPath(); c.moveTo(x1 + G.cw / 2, y1 + G.ch * 0.27); c.quadraticCurveTo((x1 + x2) / 2 + G.cw / 2, (y1 + y2) / 2 + G.ch * 0.6, x2 + G.cw / 2, y2 + G.ch * 0.27); c.stroke();
    }
  }

  // ------------------------------------------------------------ console
  job(c, g, lane, x, y, s, a = 1) {
    const th = g.L.theme; c.save(); c.globalAlpha *= a; c.translate(x, y);
    if (th === 'cards') { c.fillStyle = '#e8dcb8'; c.beginPath(); c.moveTo(-s, -s * 0.3); c.lineTo(-s * 0.8, -s * 0.5); c.lineTo(s, -s * 0.5); c.lineTo(s, s * 0.5); c.lineTo(-s, s * 0.5); c.fill(); c.fillStyle = LANE[lane]; c.fillRect(-s, s * 0.3, s * 2, s * 0.2); c.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 10; i++) if (i < 3 || i > 6) c.fillRect(-s * 0.9 + i * s * 0.19, -s * 0.3 + (i * 7 % 4) * s * 0.12, s * 0.06, s * 0.14); }
    else { c.fillStyle = '#1a1e24'; c.shadowColor = LANE[lane]; c.shadowBlur = 14; rr(c, -s, -s * 0.6, s * 2, s * 1.2, s * 0.15); c.fill(); c.shadowBlur = 0; c.strokeStyle = LANE[lane]; c.lineWidth = 3; c.stroke(); }
    c.fillStyle = LANE[lane]; shape(c, lane, 0, th === 'cards' ? -s * 0.08 : 0, s * 0.36); c.fill();
    if (th === 'cards') { c.strokeStyle = '#3a2a10'; c.lineWidth = 2; c.stroke(); }
    c.restore();
  }
  console(c, g, dt) {
    const B = this.box, n = g.L.lanes.length, th = g.L.theme;
    const lw = Math.min(170, (B.w - 12 * (n - 1)) / n), lh = Math.min(lw * 0.9, B.h * 0.36), W = lw * n + 12 * (n - 1), x0 = B.cx - W / 2, ly = B.y + B.h - lh;
    const s = Math.min(54, B.h * 0.12, lw * 0.6), fy = ly - s * 1.5;
    // the queue feeds down toward the front
    c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(B.cx - s * 1.3, B.y, s * 2.6, fy - B.y + s);
    for (let i = g.jobs.length - 1; i >= 0; i--) {
      const j = g.jobs[i]; j.v = j.v === undefined ? i + 2 : j.v + (i - j.v) * Math.min(1, dt * 12);
      const k = 1 / (1 + j.v * 0.35), y = fy - (1 - k) * (fy - B.y) * 1.5;
      this.job(c, g, j.lane, B.cx, y, s * k, i ? 0.75 : 1);
      if (!i) { const f = sat(j.life / j.max); c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(B.cx - s, y + s * 0.75, s * 2, 6); c.fillStyle = f < 0.35 ? BAD : '#f0e8d8'; c.fillRect(B.cx - s, y + s * 0.75, s * 2 * f, 6); }
    }
    for (const q of this.ghosts) { q.t += dt * 5; const e = easeOut(q.t); this.job(c, g, q.lane, B.cx + (x0 + q.lane * (lw + 12) + lw / 2 - B.cx) * e, fy + (ly + lh / 2 - fy) * e, s * (1 - e * 0.5), 1 - q.t); }
    this.ghosts = this.ghosts.filter(q => q.t < 1);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (lw + 12), f = g.flash[i], y = ly + f * 5; this.hits.push({ i, x, y: ly, w: lw, h: lh });
      const gr = c.createLinearGradient(0, y, 0, y + lh); gr.addColorStop(0, th === 'cards' ? '#5a6a80' : th === 'war' ? '#2a3a2a' : '#3a3e46'); gr.addColorStop(1, '#15171b');
      c.fillStyle = gr; rr(c, x, y, lw, lh, 10); c.fill(); c.strokeStyle = LANE[i]; c.lineWidth = this.cursor && g.cur === i ? 5 : 2; c.stroke();
      if (f > 0) { c.fillStyle = LANE[i]; c.globalAlpha = f * 0.4; c.fill(); c.globalAlpha = 1; }
      c.save(); c.shadowColor = LANE[i]; c.shadowBlur = 12; c.fillStyle = LANE[i]; shape(c, i, x + lw / 2, y + lh * 0.45, Math.min(lw, lh) * 0.24); c.fill(); c.restore();
      // pips stand for the number key
      if (!this.touch) { c.fillStyle = 'rgba(255,255,255,.6)'; for (let q = 0; q <= i; q++) c.fillRect(x + lw / 2 + (q - i / 2) * 10 - 3, y + lh - 14, 6, 6); }
    }
  }

  // ------------------------------------------------------------ switchboard
  switch(c, g) {
    const B = this.box, n = g.lines.length, guard = g.L.theme === 'guard', col = guard ? '#ffb040' : '#60e0a0';
    const W = Math.min(B.w, 900), rh = Math.min(84, B.h / n), x0 = B.cx - W / 2, y0 = B.cy - rh * n / 2;
    c.fillStyle = guard ? 'rgba(20,16,10,.85)' : 'rgba(10,18,16,.85)'; rr(c, x0 - 8, y0 - 8, W + 16, rh * n + 16, 12); c.fill(); c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 2; c.stroke();
    for (const l of g.lines) {
      const y = y0 + l.i * rh, cy = y + rh / 2, warn = l.warn > 0, f = warn ? 1 - l.warn / l.max : 0; this.hits.push({ i: l.i, x: x0, y, w: W, h: rh });
      l.v = l.v === undefined ? l.side : l.v + (l.side - l.v) * 0.25;
      if (warn) { c.fillStyle = `rgba(255,60,40,${0.12 + 0.12 * Math.sin(this.t * 16)})`; c.fillRect(x0, y + 2, W, rh - 4); }
      else if (l.cool > 0.4) { c.fillStyle = 'rgba(255,60,40,.3)'; c.fillRect(x0, y + 2, W, rh - 4); }
      const ax = x0 + rh * 1.1, bx = x0 + W - 20, off = rh * 0.2, ya = cy - off, yb = cy + off, yl = ya + (yb - ya) * l.v;
      c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.12)'; c.setLineDash([6, 6]); for (const q of [ya, yb]) { c.beginPath(); c.moveTo(ax, q); c.lineTo(bx, q); c.stroke(); } c.setLineDash([]);
      c.save(); c.strokeStyle = warn ? '#ffd0a0' : col; c.shadowColor = c.strokeStyle; c.shadowBlur = 8; c.lineWidth = 3; c.beginPath();
      for (let x = ax; x <= bx; x += 8) c.lineTo(x, yl + Math.sin(x * 0.08 - this.t * 8 + l.i) * 2.5); c.stroke(); c.restore();
      for (let q = 0; q < 3; q++) { const x = ax + ((this.t * 0.4 + q / 3 + l.i * 0.17) % 1) * (bx - ax); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, yl, 3, 0, TAU); c.fill(); }
      if (warn) { const x = bx - (bx - ax) * f; c.fillStyle = 'rgba(255,60,40,.5)'; c.fillRect(x, yl - 5, bx - x, 10); c.save(); c.shadowColor = BAD; c.shadowBlur = 16; c.fillStyle = BAD; shape(c, guard ? 1 : 3, x, yl, rh * 0.24); c.fill(); c.restore(); }
      // the switch itself
      const sx = x0 + rh * 0.5; c.fillStyle = '#2a2c30'; c.beginPath(); c.arc(sx, cy, rh * 0.36, 0, TAU); c.fill(); c.strokeStyle = warn ? BAD : col; c.lineWidth = 3; c.stroke();
      c.strokeStyle = '#e8e0d0'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, cy); c.lineTo(sx + rh * 0.22, cy + (l.v - 0.5) * rh * 0.4); c.stroke(); c.lineCap = 'butt';
      if (this.cursor && g.cur === l.i) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0, y + 1, W, rh - 2); }
    }
  }

  // ------------------------------------------------------------ lattice
  lattice(c, g) {
    const B = this.box, k = Math.min(B.w, B.h) / 2 / (g.R + 0.5); this.map = { x: B.cx, y: B.cy, k };
    const gr = c.createRadialGradient(B.cx, B.cy, 0, B.cx, B.cy, g.R * k); gr.addColorStop(0, '#0c2a48'); gr.addColorStop(1, '#050e1c');
    c.fillStyle = gr; c.beginPath(); c.arc(B.cx, B.cy, g.R * k, 0, TAU); c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(120,200,255,.08)'; c.lineWidth = 1; const hs = 1.5 * k; c.beginPath();
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const x = B.cx + i * hs * 1.5, y = B.cy + (j + (i & 1) * 0.5) * hs * 1.732; if (Math.hypot(x - B.cx, y - B.cy) > g.R * k + hs) continue; for (let q = 0; q <= 6; q++) c[q ? 'lineTo' : 'moveTo'](x + Math.cos(q * TAU / 6) * hs, y + Math.sin(q * TAU / 6) * hs); }
    c.stroke();
    // grown crystal joins up
    c.strokeStyle = 'rgba(140,220,255,.35)'; c.lineWidth = 2; c.beginPath();
    g.grown.forEach((s, i) => { for (let j = 0; j < i; j++) { const o = g.grown[j]; if (Math.hypot(o.x - s.x, o.y - s.y) < 10) { c.moveTo(...this.pt(s.x, s.y)); c.lineTo(...this.pt(o.x, o.y)); } } }); c.stroke();
    const gem = (s, r, col, a = 1) => { const [x, y] = this.pt(s.x, s.y); c.save(); c.globalAlpha *= a; c.shadowColor = col; c.shadowBlur = 14; c.fillStyle = col; c.beginPath(); for (let q = 0; q < 6; q++) c.lineTo(x + Math.cos(q * TAU / 6 + 0.5) * r, y + Math.sin(q * TAU / 6 + 0.5) * r); c.fill(); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(0.5) * r, y + Math.sin(0.5) * r); c.lineTo(x + Math.cos(0.5 + TAU / 6) * r, y + Math.sin(0.5 + TAU / 6) * r); c.fill(); c.restore(); };
    for (const s of g.grown) gem(s, 0.7 * k, '#4aa8e8', 0.8);
    g.flaws.forEach((f, i) => { const [x, y] = this.pt(f.x, f.y); c.fillStyle = '#3a0c14'; c.strokeStyle = BAD; c.lineWidth = 2; c.beginPath(); for (let q = 0; q < 14; q++) { const r = f.r * k * (q % 2 ? 0.6 : 1.1), a = q / 14 * TAU + i; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); });
    g.seeds.forEach((s, i) => { gem(s, (0.8 + Math.sin(this.t * 5 + i) * 0.12) * k, '#ffd070'); const [x, y] = this.pt(s.x, s.y); c.strokeStyle = 'rgba(255,208,112,.4)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 1.5 * k, 0, TAU); c.stroke(); });
    c.lineCap = 'round'; c.lineJoin = 'round';
    const P = [...g.path, [g.x, g.y]];
    for (let seg = 0; seg < 8; seg++) {
      const a = Math.floor(seg * (P.length - 1) / 8), b = Math.floor((seg + 1) * (P.length - 1) / 8); if (b <= a) continue;
      c.strokeStyle = `rgba(160,230,255,${0.1 + seg * 0.12})`; c.lineWidth = (0.15 + seg * 0.06) * k; c.beginPath(); for (let i = a; i <= b; i++) c.lineTo(...this.pt(...P[i])); c.stroke();
    }
    const [x, y] = this.pt(g.x, g.y); c.save(); c.translate(x, y); c.rotate(-g.a); c.shadowColor = '#a0e8ff'; c.shadowBlur = 20; c.fillStyle = g.stun > 0 ? BAD : '#ffffff'; c.beginPath(); c.moveTo(k, 0); c.lineTo(-k * 0.6, k * 0.6); c.lineTo(-k * 0.3, 0); c.lineTo(-k * 0.6, -k * 0.6); c.fill(); c.restore();
    c.restore();
    c.strokeStyle = 'rgba(140,220,255,.6)'; c.lineWidth = 3; c.beginPath(); c.arc(B.cx, B.cy, g.R * k, 0, TAU); c.stroke();
  }

  // ------------------------------------------------------------ matchboxes
  beads(c, g) {
    const B = this.box, side = !this.tall, S = Math.min(side ? B.w * 0.6 : B.w, side ? B.h : B.h * 0.68, 460), cell = S / 3;
    const x0 = side ? B.cx - S * 0.85 : B.cx - S / 2, y0 = side ? B.cy - S / 2 : B.y;
    c.fillStyle = '#c8a878'; rr(c, x0 - 12, y0 - 12, S + 24, S + 24, 8); c.fill();
    c.fillStyle = '#f4ecd8'; c.fillRect(x0, y0, S, S);
    const train = g.phase === 'train';
    for (let i = 0; i < 9; i++) {
      const x = x0 + (i % 3) * cell, y = y0 + Math.floor(i / 3) * cell, cx = x + cell / 2, cy = y + cell / 2, r = cell * 0.3; this.hits.push({ i, x, y, w: cell, h: cell });
      let v = g.b[i]; if (train) { const h = Math.sin(i * 91.7 + Math.floor(g.trained / 6) * 13.1) * 43758.5; v = Math.floor((h - Math.floor(h)) * 3); }
      c.lineCap = 'round'; c.lineWidth = cell * 0.09;
      if (v === 1) { c.strokeStyle = '#b8382a'; c.beginPath(); c.moveTo(cx - r, cy - r); c.lineTo(cx + r, cy + r); c.moveTo(cx + r, cy - r); c.lineTo(cx - r, cy + r); c.stroke(); }
      if (v === 2) { c.strokeStyle = '#2a5a9a'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); }
      if (this.cursor && g.cur === i && !train) { c.strokeStyle = '#e0a020'; c.lineWidth = 4; c.strokeRect(x + 6, y + 6, cell - 12, cell - 12); }
    }
    c.strokeStyle = '#3a3028'; c.lineWidth = 5; c.beginPath(); for (let i = 1; i < 3; i++) { c.moveTo(x0 + i * cell, y0 + 8); c.lineTo(x0 + i * cell, y0 + S - 8); c.moveTo(x0 + 8, y0 + i * cell); c.lineTo(x0 + S - 8, y0 + i * cell); } c.stroke();
    if (g.res?.line.length) { const p = i => [x0 + (i % 3 + 0.5) * cell, y0 + (Math.floor(i / 3) + 0.5) * cell]; c.strokeStyle = 'rgba(240,170,30,.85)'; c.lineWidth = 10; c.beginPath(); c.moveTo(...p(g.res.line[0])); c.lineTo(...p(g.res.line[2])); c.stroke(); }
    c.lineCap = 'butt';
    // the open matchbox for this position, and how the boxes have fared
    const px = side ? x0 + S + 40 : x0, py = side ? y0 : y0 + S + 28, pw = side ? S * 0.6 : S, ph = side ? S : Math.max(90, B.y + B.h - py);
    const bw = side ? pw : pw * 0.5, bh = side ? ph * 0.45 : ph;
    c.fillStyle = '#d8b040'; rr(c, px, py, bw, bh, 6); c.fill(); c.fillStyle = '#6a4a2a'; rr(c, px + 10, py + 10, bw - 20, bh - 20, 4); c.fill();
    const m = g.mem.get(g.b.join('')) || g.b.map(v => (v ? 0 : 3)), br = clamp(Math.min(bw, bh) / 16, 4, 9); let q = 0;
    const per = Math.max(1, Math.floor((bw - 30) / (br * 2.3)));
    m.forEach((n, i) => { for (let j = 0; j < Math.round(n); j++, q++) { const bx = px + 18 + br + (q % per) * br * 2.3, by = py + bh - 18 - br - Math.floor(q / per) * br * 2.2; if (by < py + 14) return; c.fillStyle = ['#e04a3a', '#f0a030', '#f0e060', '#60c060', '#40b0c0', '#5070e0', '#a060d0', '#f080b0', '#f0f0f0'][i]; c.beginPath(); c.arc(bx, by + (train ? Math.sin(this.t * 30 + q) * 2 : 0), br, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(bx - br * 0.3, by - br * 0.3, br * 0.3, 0, TAU); c.fill(); } });
    const hx = side ? px : px + bw + 12, hy = side ? py + bh + 20 : py, hw = side ? pw : pw - bw - 12, hh = side ? ph - bh - 20 : ph;
    c.fillStyle = 'rgba(0,0,0,.5)'; rr(c, hx, hy, hw, hh, 6); c.fill();
    const hist = g.history.slice(-33), cols = 11, d = Math.min((hw - 16) / cols, (hh - 30) / 3);
    hist.forEach((w, i) => { c.fillStyle = w === 1 ? '#e05a48' : w === 2 ? '#5a90e0' : '#c8c0b0'; c.beginPath(); c.arc(hx + 8 + d / 2 + (i % cols) * d, hy + 8 + d / 2 + Math.floor(i / cols) * d, d * 0.38, 0, TAU); c.fill(); });
    if (train || g.trained) { c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(hx + 8, hy + hh - 14, hw - 16, 6); c.fillStyle = '#f0c040'; c.fillRect(hx + 8, hy + hh - 14, (hw - 16) * g.trained / 300, 6); }
    if (train) { this.hits = [{ i: 0, x: 0, y: 0, w: this.W, h: this.H }]; if (!g.auto) { const cx = x0 + S / 2, cy = y0 + S / 2, r = S * 0.14 * (1 + Math.sin(this.t * 5) * 0.05); c.fillStyle = 'rgba(40,30,20,.85)'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); c.fillStyle = '#f0c040'; c.beginPath(); c.moveTo(cx - r * 0.3, cy - r * 0.5); c.lineTo(cx + r * 0.55, cy); c.lineTo(cx - r * 0.3, cy + r * 0.5); c.fill(); } }
  }
}
