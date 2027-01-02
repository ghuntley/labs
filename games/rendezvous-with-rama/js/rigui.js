// The instrument panel for rig beats: sequencing cards and drawn gauges.
import { clamp, lerp, noise1 } from './util.js';
import { keyName } from './input.js';

const $ = id => document.getElementById(id);
const AMBER = '#f0a640', CYAN = '#7fd4ff', GREEN = '#7fe0b0', RED = '#ff5a48', DIM = 'rgba(200,215,235,.3)', INK = '#eef2f6';

const TITLES = { order: 'Sequence', tune: 'Calibrate', crank: 'Airlock wheel', steady: 'Hold steady', trace: 'Guide', throw: 'Ballistics' };
const LOOKS = {
  orbit: 'Orbit fit', orbit2: 'Projected orbit', orbit3: 'Radar plot', light: 'Photometer', signal: 'Receiver', dial: 'Centrifuge', heat: 'Thermal model',
  wind: 'Atmosphere model', slosh: 'Acceleration model', voice: 'Beacon analyser', gyro: 'Inertial platform', letter: 'Message home', build: 'Assembly',
  radio: 'General alert', dissect: 'Dissection', breath: 'Composure', crawl: 'Through the lattice', cut: 'Cutting laser',
};
// Readouts for each dial: [label, from, to, unit, digits]
const READ = {
  'orbit.fit': ['Eccentricity', 0.2, 3.2, '', 2], 'light.gain': ['Gain', 0, 60, ' dB', 0], 'light.period': ['Period', 60, 1, ' min', 1],
  'signal.radio': ['Band', 0.1, 40, ' GHz', 1], 'signal.seismic': ['Sensitivity', 0, 100, '%', 0], 'signal.field': ['Field', 0, 500, ' nT', 0],
  'signal.cal': ['Calibration', 0, 100, '%', 0], 'signal.o2': ['Sample', 0, 100, '%', 0],
  'dial.g': ['Load', 0, 1.2, ' g', 2], 'dial.t': ['Session', 0, 40, ' min', 0],
  'heat.outer': ['Hull', -270, 100, ' °C', 0], 'heat.shell': ['Depth', 0, 1000, ' m', 0],
  'wind.spin': ['Air speed', 0, 1000, ' km/h', 0], 'wind.rise': ['Height', 0, 8, ' km', 1],
  'orbit2.brake': ['Braking', 0, 40, ' km/s', 1], 'slosh.tilt': ['Thrust', -1, 1, '', 2], 'slosh.limit': ['Acceleration', 0, 0.04, ' g', 3],
  'voice.carrier': ['Carrier', 200, 2000, ' Hz', 0], 'voice.mod': ['Swell', 0, 30, ' Hz', 1],
  'gyro.gyro': ['Drift', -5, 5, ' µrad/s', 1], 'gyro.radar': ['Doppler', -20, 20, ' m/s', 1], 'orbit3.plot': ['Delta-v', 0, 30, ' km/s', 1],
};
// Dials whose true answer is known in the story read exactly that at the lock point.
const EXACT = { 'light.period': 4, 'dial.g': 0.75, 'dial.t': 10, 'slosh.limit': 0.02, 'voice.carrier': 1000, 'voice.mod': 10, 'gyro.gyro': 0 };

export class RigUI {
  constructor(onPick) {
    this.root = $('rig'); this.c = $('rigview'); this.x = this.c.getContext('2d'); this.onPick = onPick; this.key = '';
  }
  rect() { const r = this.c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, s: Math.max(1, Math.min(r.width, r.height) / 2 * 0.86), sx: Math.max(1, (this.g?.m.kind === 'trace' || this.g?.m.kind === 'crank' ? Math.min(r.width, r.height) : r.width) / 2 * 0.86) }; }
  reset(g) {
    this.g = g; this.key = ''; this.t = 0; this.w = 0; this.bad = -1; this.hist = [];
    const on = g.mode === 'rig'; this.root.hidden = !on;
    if (!on) return;
    const m = g.m; this.root.dataset.kind = m.kind;
    $('rigkicker').textContent = LOOKS[g.o.look] || TITLES[m.kind];
    $('rigpad').hidden = m.kind === 'order'; $('cards').textContent = '';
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
    const side = touch ? 'Drag' : pad ? 'Left stick' : `${k('left')} / ${k('right')} or drag`, act = touch ? 'Hold' : pad ? 'Hold A' : `Hold ${k('act')} or press`;
    const help = this.warn || {
      order: touch ? 'Tap the steps in order' : pad ? 'Choose with the stick and A' : `Click, or ${k('up')} / ${k('down')} and ${k('act')}`,
      tune: `${side} until the signal peaks`, crank: touch ? 'Circle your finger round the wheel' : pad ? 'Stick left or right' : `${k('left')} / ${k('right')}, or circle with the mouse`,
      steady: `${side} to stay in the band`, trace: touch ? 'Drag along the path' : pad ? 'Follow the path with the stick' : 'Drag along the path, or use the movement keys',
      throw: t.id === 'aim' ? `${side} to aim` : `${act}, then release in the green`,
    }[m.kind];
    if (this.help !== help) { this.help = help; $('rigkeys').textContent = help; $('rigkeys').classList.toggle('warn', !!this.warn); }
    if (m.kind === 'order') this.cards(g, dev); else this.draw(g, m, t);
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
  txt(s, a, b, col = INK, size = 14, al = 'center') { const x = this.x; x.font = `500 ${size}px Jost, sans-serif`; x.textAlign = al; x.fillStyle = col; x.fillText(s, a, b); }
  bar(k, col = GREEN) { const x = this.x, y = this.h - 6; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(this.cx - this.RX, y, this.RX * 2, 4); x.fillStyle = col; x.fillRect(this.cx - this.RX, y, this.RX * 2 * clamp(k, 0, 1), 4); }
  slider(v, col) {
    const y = this.h - 26, a = this.cx - this.RX, b = this.cx + this.RX, p = lerp(a, b, v);
    this.line([[a, y], [b, y]], DIM, 3);
    for (let i = 0; i <= 20; i++) { const q = lerp(a, b, i / 20); this.line([[q, y + 6], [q, y + (i % 5 ? 9 : 13)]], DIM, 1); }
    this.line([[a, y], [p, y]], col, 3); this.dot(p, y, 10, col); this.dot(p, y, 4, '#0a0e14');
  }
  grid(y0, y1) { for (let i = 0; i <= 8; i++) { const q = lerp(this.cx - this.RX, this.cx + this.RX, i / 8); this.line([[q, y0], [q, y1]], 'rgba(127,212,255,.08)', 1); } for (let i = 0; i <= 4; i++) { const q = lerp(y0, y1, i / 4); this.line([[this.cx - this.RX, q], [this.cx + this.RX, q]], 'rgba(127,212,255,.08)', 1); } }

  tune(x, g, m, t) {
    const look = g.o.look || 'signal', id = `${look}.${t.id}`, sig = m.signal, err = m.val - t.goal, ok = Math.abs(err) < m.tol, col = ok ? GREEN : AMBER;
    const [label, f, to, unit, dg] = READ[id] || ['Setting', 0, 100, '%', 0];
    let v = lerp(f, to, m.val);
    if (EXACT[id] !== undefined) { const e = EXACT[id]; v = m.val < t.goal ? lerp(f, e, m.val / t.goal) : lerp(e, to, (m.val - t.goal) / (1 - t.goal)); }
    this.txt(label.toUpperCase(), this.cx - this.RX, 14, 'rgba(200,215,235,.7)', 12, 'left');
    this.txt(v.toFixed(dg) + unit, this.cx + this.RX, 16, col, 18, 'right');
    const y0 = 28, y1 = this.h - 70, cy = (y0 + y1) / 2, H = (y1 - y0) / 2, L = this.cx - this.RX, W = this.RX * 2, T = this.t;
    this.grid(y0, y1);
    const wave = (fn, c = col, wd = 2, dash) => { const p = []; for (let i = 0; i <= 120; i++) { const u = i / 120; p.push([L + u * W, cy - clamp(fn(u), -1, 1) * H * 0.9]); } this.line(p, c, wd, dash); };
    x.save(); x.beginPath(); x.rect(L - 4, y0 - 4, W + 8, y1 - y0 + 8); x.clip();
    if (look.startsWith('orbit')) {
      const sx = this.cx - W * 0.12, R = H * 0.95;
      for (let i = 1; i <= 4; i++) this.circ(sx, cy, R * i / 4.2, DIM, 1);
      this.dot(sx, cy, 6, '#ffd08a');
      // conic section through perihelion
      const path = e => { const p = [], q = R * 0.22; for (let i = -60; i <= 60; i++) { const th = i / 60 * (e >= 1 ? Math.acos(-1 / e) - 0.02 : Math.PI); const r = q * (1 + e) / (1 + e * Math.cos(th)); if (r > R * 4) continue; p.push([sx - Math.cos(th) * r, cy + Math.sin(th) * r]); } return p; };
      const goal = look === 'orbit' ? 1.6 : look === 'orbit2' ? 0.7 : 1.25;
      this.line(path(goal), 'rgba(127,212,255,.6)', 1.5, [4, 6]);
      this.line(path(clamp(goal + err * 2.2, 0.05, 4)), col, 2.5);
      if (look !== 'orbit') this.line(path(1.6), 'rgba(255,255,255,.25)', 1);
    } else if (look === 'light') {
      const amp = t.id === 'gain' ? 0.1 + sig * 0.6 : 0.6, fr = t.id === 'gain' ? 3 : 3 + err * 8;
      if (t.id === 'period') wave(u => 0.6 * Math.sin(u * 3 * 6.283 - T), 'rgba(127,212,255,.5)', 1.5, [4, 5]);
      wave(u => amp * Math.sin(u * fr * 6.283 - T) + noise1(u * 40 + T * 6, 2) * (1 - sig) * 0.5);
    } else if (look === 'voice') {
      wave(u => (0.35 + 0.35 * Math.sin(u * (2 + (t.id === 'mod' ? err * 6 : 0)) * 6.283 - T * 2)) * Math.sin(u * (18 + (t.id === 'carrier' ? err * 30 : 0)) * 6.283) + noise1(u * 90 + T * 20, 4) * (1 - sig) * 0.7, col, 1.5);
    } else if (look === 'dial' || look === 'gyro') {
      const R = H * 0.95, a0 = Math.PI * 0.8, sw = Math.PI * 1.4, A = u => a0 + u * sw, oy = cy + H * 0.15;
      this.circ(this.cx, oy, R, DIM, 6, a0, a0 + sw); this.circ(this.cx, oy, R, col, 6, a0, A(m.val));
      for (let i = 0; i <= 12; i++) { const a = A(i / 12); this.line([[this.cx + Math.cos(a) * R * 0.8, oy + Math.sin(a) * R * 0.8], [this.cx + Math.cos(a) * R * 0.9, oy + Math.sin(a) * R * 0.9]], DIM, 1.5); }
      if (look === 'gyro') { x.save(); x.translate(this.cx, oy); x.rotate(err * 3); for (let i = 0; i < 3; i++) { x.strokeStyle = CYAN; x.lineWidth = 1.5; x.beginPath(); x.ellipse(0, 0, R * 0.6, R * 0.6 * Math.abs(Math.sin(T * 0.8 + i)), i, 0, 7); x.stroke(); } x.restore(); }
      const a = A(m.val); this.line([[this.cx, oy], [this.cx + Math.cos(a) * R * 0.85, oy + Math.sin(a) * R * 0.85]], INK, 3); this.dot(this.cx, oy, 6, INK);
      this.txt(ok ? 'LOCKED' : `${Math.round(sig * 100)}%`, this.cx, oy + R * 0.6, col, 14);
    } else if (look === 'heat') {
      const gr = x.createLinearGradient(L, 0, L + W, 0); gr.addColorStop(0, `rgba(255,120,40,${0.2 + m.val * 0.6})`); gr.addColorStop(clamp(0.2 + m.val * 0.8, 0, 1), 'rgba(80,140,255,.15)');
      x.fillStyle = gr; x.fillRect(L, y0, W, y1 - y0);
      this.line([[L, cy], [L + W, cy]], 'rgba(127,212,255,.6)', 1.5, [5, 5]); this.txt('0 °C', L + W - 4, cy - 6, CYAN, 12, 'right');
      wave(u => 0.9 * (m.val / t.goal) * 0.8 * Math.exp(-u * (t.id === 'outer' ? 1.2 : 2.2)) - 0.6 + (t.id === 'shell' ? 0.55 : 0.2));
    } else if (look === 'wind') {
      const R = H * 0.95; this.circ(this.cx, cy, R, DIM, 3); this.dot(this.cx, cy, 3, DIM);
      const lift = t.id === 'rise' ? m.val / t.goal * 0.6 : 0.05, sp = t.id === 'spin' ? m.val * 2 : 1;
      for (let i = 0; i < 18; i++) {
        const p = []; for (let j = 0; j <= 10; j++) { const u = ((j / 10) * 0.5 + ((T * 0.3 + i * 0.37) % 1) * 0.5), r = R * (0.95 - u * clamp(lift, 0, 0.9)), a = i / 18 * 6.283 + T * sp * 0.6 + u * lift * 4; p.push([this.cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
        this.line(p, col, 2); this.dot(p[10][0], p[10][1], 2.5, col);
      }
    } else if (look === 'slosh') {
      const bw = W * 0.8, bh = H * 1.3, bx = this.cx - bw / 2, by = cy - bh / 2, fl = by + bh;
      const acc = t.id === 'tilt' ? err * 3 : m.val / t.goal, s0 = bx + bw * 0.4, s1 = bx + bw * 0.62, nC = bh * 0.12, sC = bh * 0.42;
      x.fillStyle = 'rgba(127,212,255,.45)'; x.beginPath(); x.moveTo(s0, fl + 14); x.lineTo(s0, fl - nC * 0.6 - acc * nC * 0.4); x.lineTo(s1, fl - nC * 0.6 + acc * nC * 0.4); x.lineTo(s1, fl + 14); x.fill();
      this.line([[bx, by], [bx + bw, by], [bx + bw, fl - sC + nC * 0.6], [s1, fl - sC + nC * 0.6], [s1, fl + 14], [s0, fl + 14], [s0, fl - nC], [bx, fl - nC], [bx, by]], INK, 2);
      this.txt('N', bx - 12, cy + 5, DIM, 13); this.txt('S', bx + bw + 12, cy + 5, DIM, 13);
      const al = acc * 40; this.line([[this.cx + al / 2, cy - 10], [this.cx - al / 2, cy - 10]], col, 3); this.dot(this.cx - al / 2, cy - 10, 5, col);
      if (acc > 1.05 || acc < -1.05) this.txt('OVERFLOW', this.cx, cy + 16, RED, 13);
    } else {
      // spectrum
      for (let i = 0; i < 48; i++) {
        const u = i / 47, d = (u - t.goal) / 0.05, a = clamp(0.08 + 0.1 * (noise1(i * 1.7 + T * 3, t.i) + 1) * 0.6 + Math.exp(-d * d) * (0.25 + 0.6 * sig) * (0.85 + 0.15 * Math.sin(T * 9)), 0, 1);
        x.fillStyle = Math.abs(u - m.val) < 0.03 ? col : 'rgba(127,212,255,.45)'; x.fillRect(L + u * (W - 4), y1 - a * H * 2, W / 48 - 2, a * H * 2);
      }
      this.line([[L + m.val * W, y0], [L + m.val * W, y1]], col, 1.5);
    }
    x.restore();
    // strength
    const sy = this.h - 56; for (let i = 0; i < 20; i++) { x.fillStyle = i / 20 < sig ? col : 'rgba(255,255,255,.1)'; x.fillRect(L + i * W / 20, sy, W / 20 - 3, 6); }
    this.slider(m.val, col); this.bar(t.k);
  }

  crank(x, g, m, t) {
    const { cx, cy, R } = this, stuck = t.id === 'stuck';
    this.circ(cx, cy, R, DIM, 8); this.circ(cx, cy, R, GREEN, 8, -Math.PI / 2, -Math.PI / 2 + clamp(stuck ? m.strain / 1.1 : t.k, 0, 1) * 6.283);
    for (let i = 0; i < 6; i++) { const a = m.ang + i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a); this.line([[cx, cy], [cx + c * R * 0.78, cy + s * R * 0.78]], '#c8ced6', 10); this.dot(cx + c * R * 0.78, cy + s * R * 0.78, 11, i ? '#c8ced6' : AMBER); }
    this.dot(cx, cy, R * 0.2, '#39424e'); this.circ(cx, cy, R * 0.2, INK, 2);
    const d = stuck ? 1 : m.dir, a0 = -Math.PI / 2 - d * 0.5, a1 = -Math.PI / 2 + d * 0.5, r = R * 0.5;
    x.strokeStyle = AMBER; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r, a0, a1, d < 0); x.stroke();
    const ex = cx + Math.cos(a1) * r, ey = cy + Math.sin(a1) * r, ta = a1 + d * Math.PI / 2;
    x.fillStyle = AMBER; x.beginPath(); x.moveTo(ex + Math.cos(ta) * 12, ey + Math.sin(ta) * 12); x.lineTo(ex + Math.cos(ta + 2.4) * 10, ey + Math.sin(ta + 2.4) * 10); x.lineTo(ex + Math.cos(ta - 2.4) * 10, ey + Math.sin(ta - 2.4) * 10); x.fill();
  }

  steady(x, g, m, t) {
    const { cx, cy, RX, R } = this, col = m.inside ? GREEN : AMBER, P = v => cx + v * RX;
    const br = 0.5 + 0.5 * Math.sin(this.t * 1.6);
    for (let i = 0; i < 4; i++) this.circ(cx, cy - 20, R * (0.25 + i * 0.16 + br * 0.12), `rgba(127,212,255,${0.4 - i * 0.08})`, 2);
    this.txt(Math.cos(this.t * 1.6) > 0 ? 'IN' : 'OUT', cx, cy - 14, 'rgba(200,215,235,.8)', 16);
    const y = cy + R * 0.75;
    x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(cx - RX, y - 10, RX * 2, 20);
    x.fillStyle = m.inside ? 'rgba(127,224,176,.35)' : 'rgba(127,212,255,.25)'; x.fillRect(P(m.band - m.tol), y - 14, m.tol * 2 * RX, 28);
    x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(P(m.band - m.tol), y - 14, m.tol * 2 * RX, 28);
    this.dot(P(m.val), y, 9, INK); this.dot(P(m.val), y, 4, col);
    this.bar(t.k);
  }

  trace(x, g, m, t) {
    const P = ([a, b]) => [this.cx + a * this.R, this.cy - b * this.R], cut = g.o.look === 'cut';
    if (!cut) { for (let i = -4; i <= 4; i++) { this.line([P([i / 4, -1]), P([i / 4, 1])], 'rgba(200,215,235,.12)', 1); this.line([P([-1, i / 4]), P([1, i / 4])], 'rgba(200,215,235,.12)', 1); } const f = P([0.6, 0.7]); for (let i = 0; i < 6; i++) this.dot(f[0] + Math.cos(i) * 8, f[1] + Math.sin(i) * 8, 6, g.tasks[1].done ? DIM : '#6aa8ff'); this.dot(f[0], f[1], 5, AMBER); }
    else for (const q of g.tasks) if (q.done && q.i === 0) this.line(q.path.map(P), 'rgba(255,120,40,.5)', 4);
    this.line(t.path.map(P), 'rgba(255,255,255,.12)', m.tol * this.R * 1.6);
    this.line(t.path.map(P), 'rgba(255,255,255,.5)', 2, [6, 8]);
    const n = Math.floor(t.k * (t.path.length - 1)), here = P(m.at(t, t.k));
    this.line([...t.path.slice(0, n + 1).map(P), here], cut ? '#ff7a30' : GREEN, 5);
    this.circ(here[0], here[1], 14 + Math.sin(this.t * 6) * 3, m.on ? GREEN : AMBER, 2);
    const c = P([m.cx, m.cy]); this.dot(c[0], c[1], 7, m.on ? '#fff' : RED);
    this.bar(t.k);
  }

  throw(x, g, m, t) {
    const { cx, R, RX } = this, top = 18, bot = this.h - 56, H = bot - top;
    // the plain below and the curved fall
    x.strokeStyle = DIM; x.lineWidth = 3; x.beginPath(); x.ellipse(cx, bot - H * 1.6, RX * 1.6, H * 1.6, 0, 0.9, 2.24); x.stroke();
    const ok = Math.abs(m.val - m.goal) < m.tol, col = ok || t.id !== 'aim' ? GREEN : AMBER;
    const aim = t.id === 'aim' ? m.val : m.goal;
    const at = u => [cx + (aim * 1.3 * u - m.goal * 1.3 * u * u) * RX * 0.9, top + u * H];
    const pts = []; for (let i = 0; i <= 30; i++) pts.push(at(i / 30));
    this.line([[cx, top], [cx, bot]], 'rgba(255,255,255,.15)', 1, [3, 6]);
    this.circ(cx, bot, 12, GREEN, 2); this.circ(cx, bot, 5, GREEN, 2); this.txt('CAMP ALPHA', cx, bot - 18, GREEN, 12);
    this.line(pts, col, 2.5, t.id === 'aim' ? [6, 6] : null);
    this.dot(cx, top, 6, INK);
    if (m.flight >= 0) { const p = at(clamp(m.flight / 3, 0, 1)); this.dot(p[0], p[1], 7, '#fff'); }
    if (t.id === 'aim') { this.txt(`${Math.round(-m.val / 0.55 * 30)}°`, cx + RX, 20, col, 18, 'right'); this.slider((m.val + 1) / 2, col); this.bar(t.k); }
    else {
      const y = this.h - 26; x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(cx - RX, y - 7, RX * 2, 14);
      x.fillStyle = 'rgba(127,224,176,.4)'; x.fillRect(cx - RX + RX * 2 * 0.63, y - 7, RX * 2 * 0.24, 14);
      x.fillStyle = m.power > 0.45 ? AMBER : RED; x.fillRect(cx - RX, y - 4, RX * 2 * m.power, 8);
      this.bar(t.k);
    }
  }
}
