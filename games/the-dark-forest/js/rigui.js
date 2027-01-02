// The instrument panel for rig beats: sequencing cards and drawn gauges.
import { clamp, lerp, noise1 } from './util.js';
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
const AMBER = '#f0a640', CYAN = '#7fd4ff', GREEN = '#7fe0b0', RED = '#ff5a48', DIM = 'rgba(200,215,235,.3)', INK = '#eef2f6';

const TITLES = { order: 'Sequence', tune: 'Calibrate', steady: 'Hold steady', trace: 'Trace', charge: 'Charge', align: 'Align', pulse: 'Keep time', judge: 'Judgement' };
const LOOKS = {
  fable: 'The fable', radar: 'Tracking radar', sketch: 'Sketch', portrait: 'Portrait', gaze: 'Without words', launch: 'Launch control', scope: 'Optics', deduce: 'Deduction',
  insight: 'Cosmic sociology', ice: 'Breaking ice', spell: 'The spell', broadcast: 'Solar amplifier', lift: 'Space elevator', judge: 'Belief imager', mercury: 'Mercury test',
  spiral: 'Hidden strategy', cradle: 'The cradle', struggle: 'Struggle', lenses: 'Ringier-Fitzroy array', helm: 'Helm of Natural Selection', claw: 'Grapple', vectors: 'Attack analysis',
  targets: 'Weapons console', snow: 'Snow Project',
};
// Readouts for each dial: [label, from, to, unit, digits, exact]
const READ = {
  'radar.track': ['Bearing', 0, 360, '°', 1], 'radar.match': ['Catalogue match', 0, 100, '%', 0],
  'portrait.a': ['Likeness', 0, 100, '%', 0], 'portrait.b': ['Likeness', 0, 100, '%', 0], 'portrait.c': ['Likeness', 0, 100, '%', 0],
  'scope.x100': ['Magnification', 10, 200, '×', 0, 100], 'scope.visor': ['Focus', 0, 100, '%', 0], 'scope.x10k': ['Magnification', 1, 20, 'k×', 1, 10], 'scope.x10m': ['Magnification', 1, 20, 'M×', 1, 10],
};
const hash = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export class RigUI {
  constructor(onPick) {
    this.root = $('rig'); this.c = $('rigview'); this.x = this.c.getContext('2d'); this.onPick = onPick; this.key = '';
  }
  rect() { const r = this.c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, s: Math.max(1, Math.min(r.width, r.height) / 2 * 0.86), sx: Math.max(1, (this.g?.m.kind === 'trace' || this.g?.m.kind === 'align' ? Math.min(r.width, r.height) : r.width) / 2 * 0.86) }; }
  reset(g) {
    this.g = g; this.key = ''; this.t = 0; this.w = 0; this.bad = -1; this.hist = [];
    const on = g.mode === 'rig'; this.root.hidden = !on;
    if (!on) return;
    const m = g.m; this.root.dataset.kind = m.kind;
    $('rigkicker').textContent = LOOKS[g.o.look] || TITLES[m.kind];
    $('rigpad').hidden = !!m.cards; $('cards').textContent = '';
  }
  box() { const k = `${this.key}|${this.title}|${this.help}|${this.w}`; if (k !== this.boxKey || !this.w) { this.boxKey = k; this.b = this.root.getBoundingClientRect(); } return this.b; }
  deny(i) { this.bad = i; this.badT = 0.4; this.key = ''; }
  update(g, dt, dev, keys) {
    if (g.mode !== 'rig') return;
    const m = g.m, t = g.next, show = g.phase === 'play' && !g.blocked && !!t;
    if (this.root.hidden === show) { this.root.hidden = !show; this.w = 0; }
    if (!show) return;
    this.t += dt; if (this.badT > 0 && (this.badT -= dt) <= 0) { this.bad = -1; this.key = ''; }
    const n = g.tasks.filter(q => q.done).length;
    const title = m.kind === 'order' ? `${g.beat.goal} · ${n}/${g.tasks.length}` : t.label;
    if (this.title !== title) { this.title = title; $('rigtitle').textContent = title; }
    const k = a => keyName(keys[a][0]), touch = dev === 'touch', pad = dev === 'pad';
    const side = touch ? 'Drag' : pad ? 'Left stick' : `${k('left')} / ${k('right')} or drag`, act = touch ? 'Hold' : pad ? 'Hold A' : 'Hold Space or press';
    const help = this.warn || {
      order: touch ? 'Tap the steps in order' : pad ? 'Choose with the stick and A' : `Click, or ${k('up')} / ${k('down')} and ${k('act')}`,
      judge: touch ? 'Is it true?' : pad ? 'Stick left for false, right for true' : `Click, or ${k('left')} for false and ${k('right')} for true`,
      tune: `${side} until the reading peaks`,
      steady: `${side} to stay in the band`, trace: touch ? 'Drag along the path' : pad ? 'Follow the path with the stick' : 'Drag along the path, or use the movement keys',
      align: touch ? 'Drag the pattern onto the target' : pad ? 'Move the pattern onto the target' : 'Drag, or use the movement keys',
      charge: `${act}, then let go in the green`,
      pulse: touch ? 'Tap as each ring closes' : pad ? 'Press A as each ring closes' : 'Press Space or click as each ring closes',
    }[m.kind];
    if (this.help !== help) { this.help = help; $('rigkeys').textContent = help; $('rigkeys').classList.toggle('warn', !!this.warn); }
    if (m.kind === 'order') this.cards(g, dev); else if (m.kind === 'judge') this.verdict(g); else this.draw(g, m, t);
  }
  cards(g, dev) {
    const m = g.m, key = `${g.tasks.map(t => +t.done).join('')}|${m.sel}|${this.bad}|${dev}`;
    if (key === this.key) return; this.key = key;
    const box = $('cards'); box.textContent = '';
    for (const t of g.tasks) if (t.done) { const d = document.createElement('div'); d.className = 'ok'; d.textContent = '✓ ' + t.label; box.append(d); }
    this.left = m.cards.filter(c => !g.tasks[c].done);
    this.left.forEach((c, i) => {
      const b = document.createElement('button'); b.dataset.card = c;
      if (i === m.sel && dev !== 'touch') b.classList.add('sel'); if (c === this.bad) b.classList.add('bad');
      const kb = document.createElement('kbd'); kb.textContent = i + 1; const s = document.createElement('span'); s.textContent = g.tasks[c].label;
      b.append(kb, s); b.onclick = () => { this.onPick(c); b.blur(); }; box.append(b);
    });
  }

  verdict(g) {
    const key = `j${g.next.i}|${this.bad}`; if (key === this.key) return; this.key = key; this.left = [0, 1];
    $('cards').replaceChildren(...['False', 'True'].map((l, c) => {
      const b = document.createElement('button'); b.dataset.card = c; if (c === this.bad) b.classList.add('bad');
      const kb = document.createElement('kbd'); kb.textContent = c + 1; const s = document.createElement('span'); s.textContent = l;
      b.append(kb, s); b.onclick = () => { this.onPick(c); b.blur(); }; return b;
    }));
  }

  draw(g, m, t) {
    const c = this.c, x = this.x;
    if (!this.w) { this.w = c.clientWidth; this.h = c.clientHeight; this.s = Math.min(devicePixelRatio || 1, 2); c.width = this.w * this.s; c.height = this.h * this.s; }
    const w = this.w, h = this.h; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h); x.lineCap = 'round'; x.lineJoin = 'round';
    this.cx = w / 2; this.cy = h / 2; this.R = Math.min(w, h) / 2 * 0.86; this.RX = w / 2 * 0.86;
    this[m.kind](x, g, m, t);
  }
  line(pts, col, wd = 2, dash) { const x = this.x; x.strokeStyle = col; x.lineWidth = wd; x.setLineDash(dash || []); x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.setLineDash([]); }
  dot(a, b, r, col) { const x = this.x; x.fillStyle = col; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
  circ(a, b, r, col, wd = 1.5, a0 = 0, a1 = 7) { const x = this.x; x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); x.arc(a, b, r, a0, a1); x.stroke(); }
  txt(s, a, b, col = INK, size = 14, al = 'center') { const x = this.x; x.font = `500 ${size}px Barlow, sans-serif`; x.textAlign = al; x.fillStyle = col; x.fillText(s, a, b); }
  bar(k, col = GREEN) { const x = this.x, y = this.h - 6; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(this.cx - this.RX, y, this.RX * 2, 4); x.fillStyle = col; x.fillRect(this.cx - this.RX, y, this.RX * 2 * clamp(k, 0, 1), 4); }
  slider(v, col) {
    const y = this.h - 26, a = this.cx - this.RX, b = this.cx + this.RX, p = lerp(a, b, v);
    this.line([[a, y], [b, y]], DIM, 3);
    for (let i = 0; i <= 20; i++) { const q = lerp(a, b, i / 20); this.line([[q, y + 6], [q, y + (i % 5 ? 9 : 13)]], DIM, 1); }
    this.line([[a, y], [p, y]], col, 3); this.dot(p, y, 10, col); this.dot(p, y, 4, '#0a0e14');
  }
  grid(y0, y1) { for (let i = 0; i <= 8; i++) { const q = lerp(this.cx - this.RX, this.cx + this.RX, i / 8); this.line([[q, y0], [q, y1]], 'rgba(127,212,255,.08)', 1); } for (let i = 0; i <= 4; i++) { const q = lerp(y0, y1, i / 4); this.line([[this.cx - this.RX, q], [this.cx + this.RX, q]], 'rgba(127,212,255,.08)', 1); } }

  tune(x, g, m, t) {
    const look = g.o.look, sig = m.signal, err = m.val - t.goal, ok = Math.abs(err) < m.tol, col = ok ? GREEN : AMBER;
    const [label, f, to, unit, dg, exact] = READ[`${look}.${t.id}`] || ['Setting', 0, 100, '%', 0];
    let v = lerp(f, to, m.val);
    if (exact !== undefined) v = m.val < t.goal ? lerp(f, exact, m.val / t.goal) : lerp(exact, to, (m.val - t.goal) / (1 - t.goal));
    if (look === 'portrait') v = sig * 100;
    this.txt(label.toUpperCase(), this.cx - this.RX, 14, 'rgba(200,215,235,.7)', 12, 'left');
    this.txt(v.toFixed(dg) + unit, this.cx + this.RX, 16, col, 18, 'right');
    const y0 = 28, y1 = this.h - 70, cy = (y0 + y1) / 2, H = (y1 - y0) / 2, L = this.cx - this.RX, W = this.RX * 2, T = this.t, cx = this.cx;
    x.save(); x.beginPath(); x.rect(L - 4, y0 - 4, W + 8, y1 - y0 + 8); x.clip();
    if (look === 'radar') {
      const R = H * 0.95;
      for (let i = 1; i <= 4; i++) this.circ(cx, cy, R * i / 4, 'rgba(127,224,176,.25)', 1);
      this.line([[cx - R, cy], [cx + R, cy]], 'rgba(127,224,176,.2)', 1); this.line([[cx, cy - R], [cx, cy + R]], 'rgba(127,224,176,.2)', 1);
      const A = u => -Math.PI / 2 + (u - 0.5) * 5, sw = T * 1.5;
      x.fillStyle = 'rgba(127,224,176,.15)'; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, sw - 0.6, sw); x.fill();
      for (let i = 0; i < 14; i++) this.dot(cx + Math.cos(hash(i) * 6.3) * R * hash(i + 40), cy + Math.sin(hash(i) * 6.3) * R * hash(i + 40), 1.5, DIM);
      const ga = A(t.goal), gx = cx + Math.cos(ga) * R * 0.65, gy = cy + Math.sin(ga) * R * 0.65;
      this.dot(gx, gy, 3 + sig * 3, `rgba(255,255,255,${0.25 + sig * 0.75})`);
      if (t.i) this.circ(gx, gy, 10, DIM, 1.5);
      const a = A(m.val); this.line([[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R]], col, 2); this.circ(cx + Math.cos(a) * R * 0.65, cy + Math.sin(a) * R * 0.65, 9, col, 2);
    } else if (look === 'portrait') {
      // a pencil sketch that settles into a face
      x.fillStyle = 'rgba(235,225,205,.92)'; const pw = H * 1.7; x.fillRect(cx - pw / 2, y0, pw, H * 2);
      const n = (t.i + sig) / 3, j = err * 60, ink = 'rgba(50,40,35,.8)', S = H * 0.8;
      const E = (ex, ey, rx, ry, a0 = 0, a1 = 7) => { x.strokeStyle = ink; x.lineWidth = 1.6; x.beginPath(); x.ellipse(cx + ex * S + j * (ey + 0.3), cy + ey * S, Math.max(1, rx * S), Math.max(1, ry * S), 0, a0, a1); x.stroke(); };
      x.globalAlpha = 0.3 + n * 0.7;
      E(0, -0.1, 0.45 + err * 0.3, 0.6);
      if (n > 0.25) { E(0, 0.05, 0.62, 0.9, Math.PI * 0.9, Math.PI * 2.1); E(-0.55, 0.4, 0.1, 0.6); E(0.55, 0.4, 0.1, 0.6); }
      if (n > 0.5) { E(-0.18, -0.15, 0.09, 0.04); E(0.18, -0.15, 0.09, 0.04); E(-0.18, -0.27, 0.12, 0.05, 3.6, 5.8); E(0.18, -0.27, 0.12, 0.05, 3.6, 5.8); }
      if (n > 0.7) { E(0.02, 0.05, 0.04, 0.08, 0, 2); E(0, 0.2, 0.12, 0.06, 0.3, 2.8); E(0, 1.3, 0.9, 0.6, 3.5, 5.9); }
      x.globalAlpha = 1;
    } else {
      // through the microscope
      const R = H * 0.95; x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip();
      const gr = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, '#1a2230'); gr.addColorStop(0.45, '#c8d4e4'); gr.addColorStop(0.55, '#5a6a80'); gr.addColorStop(1, '#0c1018');
      x.fillStyle = gr; x.fillRect(cx - R, cy - R, R * 2, R * 2);
      if (t.id === 'visor') for (let i = 0; i < 160; i++) { const px = cx + (hash(i) - 0.5) * R * 2, py = cy + (hash(i + 300) - 0.5) * R * 2; this.dot(px, py, 3 + hash(i + 9) * 9 + (1 - sig) * 10, `rgba(${hash(i + 5) > 0.5 ? '20,20,25' : '230,220,200'},${0.2 + sig * 0.5})`); }
      else for (let i = 0; i < 40; i++) this.dot(cx + (hash(i) - 0.5) * R * 2, cy + (hash(i + 70) - 0.5) * R * 2, 1, 'rgba(255,255,255,.7)');
      x.fillStyle = `rgba(120,130,150,${(1 - sig) * 0.85})`; x.fillRect(cx - R, cy - R, R * 2, R * 2);
      x.restore(); this.circ(cx, cy, R, col, 3);
      this.line([[cx - R, cy], [cx - R * 0.7, cy]], col, 1.5); this.line([[cx + R * 0.7, cy], [cx + R, cy]], col, 1.5);
    }
    x.restore();
    const sy = this.h - 56; for (let i = 0; i < 20; i++) { x.fillStyle = i / 20 < sig ? col : 'rgba(255,255,255,.1)'; x.fillRect(L + i * W / 20, sy, W / 20 - 3, 6); }
    this.slider(m.val, col); this.bar(t.k);
  }

  drop(cx, cy, s, col = '#c8d4e4') {
    const x = this.x, gr = x.createLinearGradient(cx - s * 0.4, cy, cx + s * 0.4, cy); gr.addColorStop(0, '#3a4454'); gr.addColorStop(0.4, '#f4f8ff'); gr.addColorStop(1, '#4a5464');
    x.fillStyle = gr; x.beginPath(); x.moveTo(cx, cy - s); x.bezierCurveTo(cx + s * 0.1, cy - s * 0.3, cx + s * 0.45, cy + s * 0.2, cx + s * 0.4, cy + s * 0.55); x.arc(cx, cy + s * 0.55, s * 0.4, 0, Math.PI); x.bezierCurveTo(cx - s * 0.45, cy + s * 0.2, cx - s * 0.1, cy - s * 0.3, cx, cy - s); x.fill();
    x.strokeStyle = col; x.lineWidth = 1; x.stroke();
  }

  steady(x, g, m, t) {
    const { cx, cy, RX, R } = this, col = m.inside ? GREEN : AMBER, P = v => cx + v * RX, look = g.o.look, oy = cy - 20, off = (m.val - m.band) * R * 0.6;
    if (look === 'gaze') {
      for (const s of [-1, 1]) {
        const ex = cx + s * R * 0.5;
        x.strokeStyle = 'rgba(230,220,210,.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(ex - R * 0.35, oy); x.quadraticCurveTo(ex, oy - R * 0.35, ex + R * 0.35, oy); x.quadraticCurveTo(ex, oy + R * 0.3, ex - R * 0.35, oy); x.stroke();
        this.dot(ex, oy, R * 0.12, '#5a4030'); this.dot(ex, oy, R * 0.06, '#000'); this.dot(ex - 3, oy - 3, 2, '#fff');
        this.circ(ex + off, oy, R * 0.2, col, 2);
      }
    } else if (look === 'lift') {
      this.line([[cx, 10], [cx, cy + R * 0.55]], DIM, 2);
      for (let i = 0; i < 8; i++) { const y = 10 + ((i / 8 + this.t * 0.5) % 1) * (cy + R * 0.55 - 10); this.line([[cx - 30, y], [cx - 18, y]], DIM, 2); this.line([[cx + 18, y], [cx + 30, y]], DIM, 2); }
      x.fillStyle = col; x.beginPath(); x.ellipse(cx + off, oy, 16, 22, off * 0.01, 0, 7); x.fill();
      this.txt(`${Math.round(m.done * 36000).toLocaleString('en-US')} km`, cx + RX, 22, INK, 16, 'right');
    } else {
      this.drop(cx, oy, R * 0.5);
      const grip = t.i === 0 ? 0.9 - t.k * 0.3 : t.i === 1 ? 0.6 - t.k * 0.25 : 0.35;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const bx = cx + off, by = oy + R * 0.6, w = R * (grip + i * 0.06); this.line([[bx, by], [bx + s * w, oy + R * 0.3], [bx + s * w * 0.9, oy - R * 0.1 - i * 6], [bx + s * w * 0.5, oy - R * 0.3 - i * 6]], i ? 'rgba(200,170,90,.4)' : col, i ? 2 : 4); }
    }
    const y = cy + R * 0.75;
    x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(cx - RX, y - 10, RX * 2, 20);
    x.fillStyle = m.inside ? 'rgba(127,224,176,.35)' : 'rgba(127,212,255,.25)'; x.fillRect(P(m.band - m.tol), y - 14, m.tol * 2 * RX, 28);
    x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(P(m.band - m.tol), y - 14, m.tol * 2 * RX, 28);
    this.dot(P(m.val), y, 9, INK); this.dot(P(m.val), y, 4, col);
    this.bar(t.k);
  }

  trace(x, g, m, t) {
    const P = ([a, b]) => [this.cx + a * this.R, this.cy - b * this.R], fire = g.o.look === 'spiral';
    const ink = fire ? ['#ffc060', '#ff6a30'] : ['#e8eef8', '#6ab8ff', '#8ad890'];
    if (fire) { for (let i = 1; i <= 4; i++) this.circ(this.cx, this.cy, this.R * i / 4.3, 'rgba(127,212,255,.2)', 1); this.dot(this.cx, this.cy, this.R * 0.08, '#ffd080'); }
    else { x.fillStyle = 'rgba(235,230,220,.08)'; x.fillRect(this.cx - this.R, this.cy - this.R, this.R * 2, this.R * 2); }
    for (const q of g.tasks) if (q.done) this.line(q.path.map(P), ink[q.i % ink.length], 3);
    this.line(t.path.map(P), 'rgba(255,255,255,.12)', m.tol * this.R * 1.6);
    this.line(t.path.map(P), 'rgba(255,255,255,.5)', 2, [6, 8]);
    const n = Math.floor(t.k * (t.path.length - 1)), here = P(m.at(t, t.k));
    this.line([...t.path.slice(0, n + 1).map(P), here], ink[t.i % ink.length], 5);
    this.circ(here[0], here[1], 14 + Math.sin(this.t * 6) * 3, m.on ? GREEN : AMBER, 2);
    const c = P([m.cx, m.cy]); this.dot(c[0], c[1], 7, m.on ? '#fff' : RED);
    this.bar(t.k);
  }

  charge(x, g, m, t) {
    const { cx, cy, R } = this, v = clamp(m.val, 0, 1), inb = v >= m.lo && v <= m.hi, col = inb ? GREEN : v > m.hi ? RED : AMBER;
    const a0 = Math.PI * 0.75, sw = Math.PI * 1.5, A = u => a0 + u * sw, r = R * 0.9;
    this.circ(cx, cy, r, 'rgba(255,255,255,.1)', 14, a0, a0 + sw);
    this.circ(cx, cy, r, 'rgba(127,224,176,.45)', 22, A(m.lo), A(m.hi));
    if (v > 0.005) this.circ(cx, cy, r, col, 10, a0, A(v));
    const look = g.o.look, s = R * 0.45;
    if (look === 'launch') {
      x.fillStyle = INK; x.beginPath(); x.moveTo(cx, cy - s); x.quadraticCurveTo(cx + s * 0.3, cy - s * 0.6, cx + s * 0.25, cy + s * 0.6); x.lineTo(cx - s * 0.25, cy + s * 0.6); x.quadraticCurveTo(cx - s * 0.3, cy - s * 0.6, cx, cy - s); x.fill();
      if (v > 0) { x.fillStyle = col; x.beginPath(); x.moveTo(cx - s * 0.2, cy + s * 0.65); x.lineTo(cx, cy + s * (0.7 + v * 0.6 + Math.random() * 0.1)); x.lineTo(cx + s * 0.2, cy + s * 0.65); x.fill(); }
    } else if (look === 'broadcast') {
      this.dot(cx, cy, s * (0.5 + v * 0.2), '#ffb050');
      for (let i = 0; i < 3; i++) this.circ(cx, cy, s * (0.7 + ((this.t * 0.6 + i / 3) % 1) * 0.6), `rgba(127,212,255,${v})`, 2);
    } else {
      this.dot(cx, cy, s * 0.7, '#6a625c'); this.dot(cx, cy, s * (0.1 + v * 0.4), col);
      for (let i = 0; i < 8; i++) { const a = i * 0.785; this.line([[cx, cy], [cx + Math.cos(a) * s * 0.7 * v, cy + Math.sin(a) * s * 0.7 * v]], col, 2); }
    }
    this.txt(`${Math.round(v * 100)}%`, cx, cy + R * 0.85, col, 20);
  }

  align(x, g, m, t) {
    const { cx, cy, R } = this, col = m.on ? GREEN : AMBER, ox = m.cx * R, oy = -m.cy * R, look = g.o.look, sd = t.seed;
    const pat = (dx, dy, c, fill) => {
      const mark = (a, b, r) => (fill ? this.dot(cx + dx + a * R, cy + dy + b * R, r, c) : this.circ(cx + dx + a * R, cy + dy + b * R, r + 5, c, 1.5));
      if (look === 'scope') { if (t.i === 0) { mark(0, 0, 5); mark(0.12, 0.05, 4); mark(-0.05, 0.14, 3); } else for (let i = 1; i <= 3; i++) this.circ(cx + dx, cy + dy, R * 0.15 * i, c, fill ? 2.5 : 1.5); }
      else if (look === 'lenses') { for (let i = 1; i <= 3; i++) this.circ(cx + dx, cy + dy, R * 0.18 * i, c, fill ? 2.5 : 1.5); this.line([[cx + dx - 10, cy + dy], [cx + dx + 10, cy + dy]], c, 2); this.line([[cx + dx, cy + dy - 10], [cx + dx, cy + dy + 10]], c, 2); }
      else if (look === 'targets') [[-0.5, -0.2], [-0.15, 0.25], [0.2, -0.3], [0.5, 0.15]].forEach(([a, b]) => { if (fill) { x.strokeStyle = c; x.lineWidth = 2.5; x.strokeRect(cx + dx + a * R - 12, cy + dy + b * R - 12, 24, 24); } else mark(a, b, 6); });
      else if (look === 'snow') for (let i = 0; i < 14; i++) { const a = i / 14 * 4 + sd, r = 0.35 + t.i * 0.12; mark(Math.cos(a) * r, Math.sin(a) * r, 3); }
      else { const pts = Array.from({ length: 9 }, (_, i) => [(hash(sd + i) - 0.5) * 1.1, (hash(sd * 3 + i) - 0.5) * 1.1]); this.line(pts.map(([a, b]) => [cx + dx + a * R, cy + dy + b * R]), c, 1); pts.forEach(([a, b], i) => mark(a, b, i === 4 ? 6 : 3.5)); }
    };
    for (let i = 0; i < 50; i++) this.dot(hash(i + 100) * this.w, hash(i + 200) * this.h, 1, 'rgba(255,255,255,.3)');
    this.line([[cx - R, cy], [cx + R, cy]], 'rgba(127,212,255,.12)', 1); this.line([[cx, cy - R], [cx, cy + R]], 'rgba(127,212,255,.12)', 1);
    pat(0, 0, look === 'targets' ? RED : CYAN, false);
    this.line([[cx + ox, cy + oy], [cx, cy]], 'rgba(255,255,255,.2)', 1, [4, 6]);
    pat(ox, oy, col, true);
    this.circ(cx, cy, R, DIM, 2); this.circ(cx, cy, R, GREEN, 4, -Math.PI / 2, -Math.PI / 2 + clamp(t.k, 0, 1) * 6.283);
  }

  pulse(x, g, m, t) {
    const { cx, cy, R } = this, look = g.o.look, base = look === 'cradle' ? RED : look === 'ice' ? CYAN : AMBER, r0 = R * 0.3;
    const col = m.flash > 0 ? (m.good ? GREEN : '#ff8a70') : base;
    if (look === 'cradle') { // a heartbeat trace
      const pts = []; for (let i = 0; i <= 100; i++) { const u = i / 100, ph = (((u - 0.5) * 3 + m.beat) % 1 + 1) % 1, d = Math.min(ph, 1 - ph), s = ph > 0.5 ? -1 : 1; pts.push([cx - this.RX + u * this.RX * 2, cy - (d < 0.06 ? Math.sin(d / 0.06 * 3.14) * s * R * 0.5 : 0)]); }
      this.line(pts, 'rgba(255,90,72,.4)', 2);
    }
    for (let i = 0; i < 2; i++) {
      const n = Math.ceil(m.beat) + i; if (n === m.last || n < 0) continue;
      const left = n - m.beat; this.circ(cx, cy, r0 + left * R * 0.55, `rgba(255,255,255,${clamp(1 - left * 0.6, 0, 1)})`, 3);
    }
    this.dot(cx, cy, r0 * (0.9 + m.flash * 0.15), m.flash > 0 ? col : 'rgba(255,255,255,.08)');
    this.circ(cx, cy, r0, col, 4);
    for (let i = 0; i < m.need; i++) this.dot(cx + (i - (m.need - 1) / 2) * 18, this.h - 10, 5, i < m.hits ? GREEN : DIM);
  }
}
