// Panels for the praxis engines that are played on a board. Words stay in the
// rail along the edge; the field itself is drawn in shapes.
import { rng, clamp } from '../core/util.js';

const $ = id => document.getElementById(id);
const KIND = { rhythm: 'In time', track: 'Observation', align: 'Alignment', orbit: 'Orbital elements', judge: 'Judgment', memory: 'Recitation', teglon: 'The Teglon', graph: 'Directed graph', cake: 'Calca' };
const GOLD = '#e2bd78', OK = '#8fe09a', BAD = '#ff7060', BLUE = '#7cc0ff';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const btn = (text, f, cls) => { const b = el('button', cls, text); b.onclick = f; return b; };

export class Board {
  constructor() { this.root = $('board'); this.body = $('pbody'); this.foot = $('pfoot'); this.extra = $('pextra'); this.msg = $('pmsg'); this.P = null; this.S = 640; this.msgT = 0; }
  open(P, touch) {
    const field = P.kind !== 'judge' && P.kind !== 'memory';
    this.P = P; this.touch = touch; this.root.hidden = false; this.root.classList.toggle('field', field); $('hud').classList.add('boarding'); this.root.dataset.kind = P.kind;
    $('pkind').textContent = KIND[P.kind]; $('ptitle').textContent = P.def.title; $('pbrief').textContent = P.def.brief;
    this.body.replaceChildren(); this.foot.replaceChildren(); this.extra.replaceChildren(); this.msg.textContent = ''; this.msgT = 0; this.idle = ''; this.gFor = null; this.cur = [0, 0]; this.sel = 0; this.key = ''; this.flash = []; this.r = rng(11);
    this.stars = Array.from({ length: 160 }, () => [this.r(), this.r(), this.r()]);
    if (field) {
      const c = this.c = el('canvas', 'pc'); this.k = Math.min(2, Math.max(1, (devicePixelRatio || 1) * Math.min(innerWidth, innerHeight) / this.S)); c.width = c.height = Math.round(this.S * this.k); c.setAttribute('role', 'button'); c.setAttribute('aria-label', P.def.title); c.dataset.gameControls = '';
      this.x = c.getContext('2d'); this.body.append(c); this.bind(c);
    } else this.c = null;
    this['init_' + P.kind]?.(P);
    this.update(0);
  }
  close() { this.root.hidden = true; this.root.classList.remove('field'); $('hud').classList.remove('boarding', 'field'); this.P = null; this.c = null; this.body.replaceChildren(); this.foot.replaceChildren(); this.extra.replaceChildren(); }
  // The largest square that fits beside the rail.
  fit() { if (!this.c) return; const s = Math.floor(clamp(Math.min(this.body.clientWidth, this.body.clientHeight), 160, 820)); if (s !== this.size || !this.c.style.getPropertyValue('--s')) { this.size = s; this.c.style.setProperty('--s', s + 'px'); } }
  say(t, c = '#fff', s = 1.2) { if (!this.c) return; this.msg.textContent = t; this.msg.style.color = c; this.msgT = s; }
  event(e) {
    if (!this.P) return;
    if (e.type === 'note') { this.say({ perfect: 'Perfect', good: 'Good', miss: 'Missed' }[e.res], e.res === 'perfect' ? GOLD : e.res === 'good' ? '#cde' : BAD, 0.5); if (e.res !== 'miss') this.flash[e.lane] = 1; }
    if (e.type === 'good' && this.P.kind !== 'cake' && this.P.kind !== 'align') this.say(this.P.kind === 'track' ? 'Pinned' : 'Solved', OK, 0.8);
    if (e.type === 'bad' && this.P.kind !== 'cake') { if (e.why) this.say(e.why, BAD, 1.8); else if (this.P.kind === 'track') this.say('Lost', BAD, 0.6); }
  }
  pt(e) { const r = this.c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
  bind(c) {
    let down = null;
    c.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.P || this.P.done) return; try { c.setPointerCapture(e.pointerId); } catch { /* */ } down = this.pt(e); this['down_' + this.P.kind]?.(...down); });
    c.addEventListener('pointermove', e => { if (!this.P || this.P.done) return; const p = this.pt(e); if (down || (e.pointerType === 'mouse' && this.P.kind === 'track')) { this['move_' + this.P.kind]?.(p[0], p[1], down); if (down) down = p; } });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { down = null; });
  }
  update(dt) {
    const P = this.P; if (!P) return;
    const st = P.status + (P.limit && !P.done ? ` · ${Math.max(0, Math.ceil(P.limit - P.t))}s` : '');
    if ($('pstat').textContent !== st) $('pstat').textContent = st;
    if (this.c) { const x = this.x; x.setTransform(this.k, 0, 0, this.k, 0, 0); x.clearRect(0, 0, this.S, this.S); x.globalAlpha = 1; x.shadowBlur = 0; x.lineCap = x.lineJoin = 'round'; x.setLineDash([]); }
    this['draw_' + P.kind](P, dt);
    if (this.c) {
      this.msgT -= dt; if (P.done) { this.msg.textContent = P.note; this.msg.style.color = GOLD; this.msgT = 1; }
      else if (this.msgT <= 0 && this.idle) { if (this.msg.textContent !== this.idle) this.msg.textContent = this.idle; this.msg.style.color = this.idleC || GOLD; this.msg.style.opacity = 1; return; }
      this.msg.style.opacity = clamp(this.msgT * 3, 0, 1);
    }
  }
  // Keyboard. Returns true when consumed.
  key_(code, a) {
    const P = this.P; if (!P || P.done) return false;
    const n = /^(Digit|Numpad)(\d)$/.exec(code || ''); const num = n ? +n[2] - 1 : -1;
    const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a], go = a === 'act' || a === 'dash';
    switch (P.kind) {
      case 'rhythm': { const k = P.lanes === 2 ? { left: 0, right: 1, p1: 0, act: 1 } : { left: 0, down: 1, up: 1, right: 2 }; const j = { KeyF: 0, KeyJ: P.lanes - 1, KeyK: P.lanes - 1, KeyD: 0 }[code];
        const lane = num >= 0 ? num : k[a] ?? j ?? (go ? this.nextLane() : undefined); if (lane !== undefined && lane < P.lanes) { P.input(lane); return true; } return false; }
      case 'track': if (go) { P.input({}); return true; } return false;
      case 'align': if (a === 'up' || a === 'down' || go) { P.input({ sel: P.sel + (a === 'up' ? 1 : -1) }); return true; } if (num >= 0 && num < P.rings.length) { P.input({ sel: num }); return true; } return false;
      case 'judge': if (P.shown && (go || num >= 0)) { P.input(0); return true; } if (num >= 0 && num < P.bins.length) { P.input(num); return true; }
        if (P.bins.length === 2 && (a === 'left' || a === 'right')) { P.input(a === 'left' ? 0 : 1); return true; } return false;
      case 'memory': { const m = num >= 0 ? num : { up: 0, right: 1, left: 2, down: 3 }[a]; if (m !== undefined && m < 4) { P.input(m); return true; } return false; }
      case 'teglon': if (dir) { const h = P.path[P.path.length - 1], c = (h % P.size) + dir[0], r = ((h / P.size) | 0) + dir[1]; if (c >= 0 && r >= 0 && c < P.size && r < P.size) P.input(r * P.size + c); return true; }
        if (code === 'Backspace' || code === 'KeyU') { P.input('undo'); return true; } if (code === 'KeyH') { P.input('hint'); return true; } return false;
      case 'graph': { const N = P.G.n.length; if (dir) { this.sel = (this.sel + (dir[0] + dir[1]) + N) % N; this.kb = true; return true; } if (go) { this.kb = true; P.input(this.sel); return true; } if (num >= 0 && num < N) { P.input(num); return true; } return false; }
      case 'cake': { const N = P.R().n; if (dir) { this.cur = [clamp(this.cur[0] + dir[0], 0, N), clamp(this.cur[1] + dir[1], 0, N)]; this.kb = true; return true; } if (go) { this.kb = true; P.input(this.cur.slice()); return true; } return false; }
    }
    return false;
  }
  nextLane() { const n = this.P.notes.find(n => !n.res); return n ? n.lane : 0; }
  box(a, b, w, h, r) { const g = this.x; g.beginPath(); g.moveTo(a + r, b); g.arcTo(a + w, b, a + w, b + h, r); g.arcTo(a + w, b + h, a, b + h, r); g.arcTo(a, b + h, a, b, r); g.arcTo(a, b, a + w, b, r); g.closePath(); }
  text(t, x, y, size = 22, c = '#eee', align = 'center', font = 'Garamond, Georgia, serif') { const g = this.x; g.font = `${size}px ${font}`; g.fillStyle = c; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  circ(x, y, r, stroke, fill, w = 2) { const g = this.x; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 6.2832); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } }
  line(pts, c, w = 2) { const g = this.x; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  glow(c, b = 16) { this.x.shadowColor = c; this.x.shadowBlur = b; }
  hint(keys, touch) { const t = this.touch ? touch : keys; if (t) this.foot.append(el('span', 'note', t)); }

  // ---- rhythm
  init_rhythm(P) {
    this.words = el('div', 'words'); this.extra.append(this.words); this.wkey = '';
    this.hint(P.lanes === 2 ? 'Press ← → (or A D) as each mark crosses the line.' : 'Press ← ↓ → (or A S D) as each mark crosses the line.', 'Tap the lane as each mark crosses the line.'); }
  down_rhythm(x) { this.P.input(clamp(Math.floor(x * this.P.lanes), 0, this.P.lanes - 1)); }
  draw_rhythm(P, dt) {
    const g = this.x, S = this.S, W = S / P.lanes, Y = S * 0.78, cols = [GOLD, BLUE, '#e88aa0'];
    const pulse = 1 - (((P.t - P.lead - 0.6) / P.beat) % 1 + 1) % 1;
    for (let i = 0; i < P.lanes; i++) {
      const cx = W * (i + 0.5); this.flash[i] = Math.max(0, (this.flash[i] || 0) - dt * 4);
      const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(226,189,120,${0.08 + this.flash[i] * 0.3})`); g.fillStyle = gr; g.fillRect(W * i + 6, 0, W - 12, S);
      this.glow(cols[i], 10 + this.flash[i] * 30); this.circ(cx, Y, 40 + pulse * 5, cols[i], null, 4); g.shadowBlur = 0;
      if (!this.touch) { g.save(); g.translate(cx, Y + 82); g.rotate((P.lanes === 2 ? [Math.PI, 0] : [Math.PI, Math.PI / 2, 0])[i]); this.line([[-14, 0], [14, 0]], '#aaa', 4); this.line([[4, -10], [14, 0], [4, 10]], '#aaa', 4); g.restore(); }
    }
    this.line([[0, Y], [S, Y]], 'rgba(255,255,255,.25)', 1);
    for (const n of P.notes) {
      if (n.res && n.res !== 'miss') continue; const d = n.t - P.t; if (d > P.lead) continue;
      const y = Y - d / P.lead * Y, cx = W * (n.lane + 0.5); if (y > S + 40) continue;
      g.globalAlpha = n.res ? 0.25 : 1; this.glow(cols[n.lane]);
      this.note(P, n, cx, y, cols[n.lane]);
      g.globalAlpha = 1; g.shadowBlur = 0;
    }
    // the words themselves are kept in the rail
    const next = P.notes.find(n => !n.res), key = P.judged + ':' + P.done;
    if (key !== this.wkey) {
      this.wkey = key; const past = P.notes.filter(n => n.res).slice(-5);
      this.words.replaceChildren(...past.map(n => el('span', n.res === 'miss' ? 'miss' : '', n.w)), ...(next && !P.done ? [el('b', '', next.w)] : []));
    }
  }
  // Each kind of rhythm has its own token.
  note(P, n, x, y, c) {
    const g = this.x, act = P.def.act, ink = '#2a1c10';
    if (act === 'scribe') {
      const w = 70 + n.w.length * 9; g.fillStyle = '#e8dcc0'; this.box(x - w / 2, y - 24, w, 48, 8); g.fill(); g.shadowBlur = 0;
      const pts = []; for (let i = 0; i <= 24; i++) pts.push([x - w / 2 + 16 + (w - 32) * i / 24, y + Math.sin(i * 1.7 + n.w.length) * 7 * (i % 5 ? 1 : 0.3)]);
      this.line(pts, ink, 3); this.line([[x - w / 2 + 16, y + 14], [x + w / 4, y + 14]], 'rgba(42,28,16,.4)', 2); return;
    }
    if (act === 'bells') {
      g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 32, y + 20); g.quadraticCurveTo(x - 20, y + 8, x - 20, y - 8); g.quadraticCurveTo(x - 18, y - 32, x, y - 32); g.quadraticCurveTo(x + 18, y - 32, x + 20, y - 8); g.quadraticCurveTo(x + 20, y + 8, x + 32, y + 20); g.closePath(); g.fill(); g.shadowBlur = 0; g.stroke(); this.circ(x, y + 27, 7, null, c); return;
    }
    if (P.def.sound === 'chant' && P.lanes === 3) {
      this.circ(x, y, 32, '#fff', c, 2); g.shadowBlur = 0;
      for (let i = -1; i <= 1; i++) { const h = [10, 20, 14][(i + 1 + n.lane) % 3]; this.line([[x + i * 11, y - h], [x + i * 11, y + h]], ink, 5); } return;
    }
    if (P.def.words.length > 4) { // a sketch of the front
      g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 36); g.lineTo(x + 36, y); g.lineTo(x, y + 36); g.lineTo(x - 36, y); g.closePath(); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      this.line([[x - 12, y - 12], [x + 12, y + 12]], ink, 4); this.line([[x + 12, y - 12], [x - 12, y + 12]], ink, 4); return;
    }
    this.circ(x, y, 34, '#fff', c, 2); g.shadowBlur = 0;
    g.save(); g.translate(x, y); if (n.lane) g.scale(-1, 1);
    if (n.w === 'Turn') { g.beginPath(); g.arc(0, 0, 15, 0.4, 5.2); g.strokeStyle = ink; g.lineWidth = 5; g.stroke(); this.line([[2, -22], [10, -13], [0, -7]], ink, 5); }
    else if (n.w === 'Hold') { this.line([[-8, -13], [-8, 13]], ink, 7); this.line([[8, -13], [8, 13]], ink, 7); }
    else for (const o of [-10, 6]) this.line([[o - 6, -14], [o + 8, 0], [o - 6, 14]], ink, 6);
    g.restore();
  }

  // ---- track
  init_track(P) { P.def.style === 'pin' ? this.hint('Click each spark, or steer with the arrows and press Space.', 'Tap each spark before it fades.') : this.hint('Follow with the mouse or the arrow keys.', 'Drag to keep the ring on the target.'); }
  down_track(x, y) { this.P.input({ x, y }); }
  move_track(x, y) { this.P.input({ x, y, move: true }); }
  draw_track(P) {
    const g = this.x, S = this.S, st = P.def.style;
    const bg = { ray: ['#3a2a40', '#c8703a'], beam: ['#0c1024', '#3a2030'], pin: ['#1a120a', '#2a1c0c'], trace: ['#1a0806', '#2a0c08'], stars: ['#05070f', '#0a1024'] }[st];
    const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    if (st === 'stars' || st === 'beam') for (const [x, y, m] of this.stars) {
      if (st === 'stars') { const a = x * 6.28 + P.t * 0.02, r = y * S * 0.75; g.beginPath(); g.arc(S / 2, S / 2, r, a, a + 0.25); g.strokeStyle = `rgba(200,215,255,${0.15 + m * 0.4})`; g.lineWidth = 1 + m; g.stroke(); }
      else this.circ(x * S, y * S, m * 1.6, null, `rgba(255,255,255,${0.3 + m * 0.6})`);
    }
    if (st === 'ray' || st === 'beam') { g.beginPath(); g.moveTo(0, S); for (let i = 0; i <= 16; i++) g.lineTo(i / 16 * S, S * (0.72 - 0.3 * Math.exp(-((i - 9) ** 2) / 8)) + (i % 2) * 14); g.lineTo(S, S); g.fillStyle = st === 'ray' ? '#2a1c22' : '#120c14'; g.fill(); }
    if (st === 'trace') { for (let i = 0; i <= 16; i++) { this.line([[i * 40, 0], [i * 40, S]], 'rgba(255,90,50,.12)', 1); this.line([[0, i * 40], [S, i * 40]], 'rgba(255,90,50,.12)', 1); } const pts = []; for (let t = 0; t < 16; t += 0.1) { const [x, y] = P.at(t); pts.push([x * S, y * S]); } g.setLineDash([4, 8]); this.line(pts, 'rgba(255,160,120,.3)', 2); g.setLineDash([]); }
    if (st === 'pin') {
      g.fillStyle = '#d8c8a0'; g.fillRect(30, 30, S - 60, S - 60);
      const sg = g.createRadialGradient(S * 0.85, S * 0.2, 10, S * 0.85, S * 0.2, 150); sg.addColorStop(0, '#fffbe8'); sg.addColorStop(0.6, '#ffe9a8'); sg.addColorStop(1, 'rgba(255,230,160,0)'); this.circ(S * 0.85, S * 0.2, 150, null, sg);
      if (P.marks.length > 1) { g.setLineDash([3, 6]); this.line(P.marks.map(m => [m.x * S, m.y * S]), '#6a5030', 2); g.setLineDash([]); }
      for (const m of P.marks) this.circ(m.x * S, m.y * S, 5, null, '#2a1c10');
      if (P.spark) { const k = 1 - P.spark.t / P.life, x = P.spark.x * S, y = P.spark.y * S; this.glow('#4080ff', 30); this.circ(x, y, 10 + 6 * k, null, '#e8f4ff'); this.circ(x, y, 16, '#3070ff', null, 4); g.shadowBlur = 0; this.circ(x, y, P.rad * S * (0.4 + 0.6 * k), 'rgba(40,90,220,.7)', null, 2); }
      this.line([[P.cx * S - 14, P.cy * S], [P.cx * S + 14, P.cy * S]], '#2a1c10', 2); this.line([[P.cx * S, P.cy * S - 14], [P.cx * S, P.cy * S + 14]], '#2a1c10', 2);
      return;
    }
    const col = { ray: '#ffc070', beam: '#ff3030', trace: '#a0c8ff', stars: '#ffffff' }[st];
    for (let i = 1; i < P.trail.length; i++) { const a = P.trail[i - 1], b = P.trail[i]; this.line([[a[0] * S, a[1] * S], [b[0] * S, b[1] * S]], b[3] ? col : 'rgba(255,255,255,.2)', b[3] ? 3 : 1.5); }
    const tx = P.tx * S, ty = P.ty * S;
    if (st === 'beam') { const lg = g.createLinearGradient(tx, ty, S * 0.56, S * 0.45); lg.addColorStop(0, 'rgba(255,40,40,.8)'); lg.addColorStop(1, 'rgba(255,40,40,.1)'); this.line([[tx, ty], [S * 0.56, S * 0.45]], lg, 5); }
    if (st === 'ray') { const rg = g.createRadialGradient(tx, ty, 0, tx, ty, 90); rg.addColorStop(0, 'rgba(255,220,150,.9)'); rg.addColorStop(1, 'rgba(255,150,60,0)'); this.circ(tx, ty, 90, null, rg); }
    this.glow(col, 24); this.circ(tx, ty, 9, null, col); g.shadowBlur = 0;
    const cx = P.cx * S, cy = P.cy * S, R = P.rad * S, rc = P.on ? OK : GOLD;
    this.circ(cx, cy, R, rc, P.on ? 'rgba(140,230,150,.12)' : null, 3);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; this.line([[cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)], [cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10)]], rc, 3); }
  }

  // ---- align
  init_align(P) {
    P.rings.forEach((r, i) => this.foot.append(btn(['Inner', P.rings.length === 2 ? 'Outer' : 'Middle', 'Outer'][i], () => P.input({ sel: i }))));
    this.hint('Drag a ring, or ↑ ↓ to choose and ← → to turn.', 'Drag each ring into place.');
  }
  ringR(i) { return 90 + i * (190 / Math.max(1, this.P.rings.length - 1)) * (this.P.rings.length === 2 ? 0.7 : 1); }
  down_align(x, y) { const d = Math.hypot(x - 0.5, y - 0.5) * this.S; let b = 0; this.P.rings.forEach((r, i) => { if (Math.abs(this.ringR(i) - d) < Math.abs(this.ringR(b) - d)) b = i; }); this.P.input({ sel: b }); }
  move_align(x, y, o) { if (!o) return; let d = Math.atan2(y - 0.5, x - 0.5) - Math.atan2(o[1] - 0.5, o[0] - 0.5); d = Math.atan2(Math.sin(d), Math.cos(d)); this.P.input({ rot: d * 180 / Math.PI }); }
  draw_align(P) {
    const g = this.x, C = this.S / 2, st = P.def.style, n = { tri: 3, ico: 5, sense: 3, mirror: 6 }[st] || 3;
    [...this.foot.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-pressed', String(i === P.sel)));
    const shape = (R, c, w) => {
      g.beginPath();
      for (let k = 0; k <= n; k++) { const a = -Math.PI / 2 + k / n * Math.PI * 2; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); }
      g.strokeStyle = c; g.lineWidth = w; g.stroke();
      for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        if (st === 'ico') this.line([[ca * R, sa * R], [Math.cos(a + 2.51) * R, Math.sin(a + 2.51) * R]], c, w * 0.5);
        if (st === 'mirror') this.line([[ca * R * 0.6, sa * R * 0.6], [ca * R, sa * R]], c, w);
        if (st === 'sense' || st === 'mirror') this.circ(ca * R, sa * R, k === 0 ? 12 : 5, c, k === 0 ? c : null, 2);
        else this.line([[ca * R, sa * R], [ca * (R + 22), sa * (R + 22)]], c, w); }
    };
    g.save(); g.translate(C, C);
    P.rings.forEach((r, i) => { g.setLineDash([4, 8]); shape(this.ringR(i), 'rgba(255,255,255,.22)', 1.5); }); g.setLineDash([]);
    P.rings.forEach((r, i) => {
      const R = this.ringR(i), c = r.ok ? OK : i === P.sel ? GOLD : ['#b0a088', '#90a8c0', '#c098a8'][i];
      this.circ(0, 0, R, i === P.sel ? 'rgba(226,189,120,.35)' : 'rgba(255,255,255,.08)', null, i === P.sel ? 26 : 2);
      g.save(); g.rotate(r.a * Math.PI / 180); this.glow(c, r.ok || i === P.sel ? 14 : 0); shape(R, c, 3.5); g.restore();
      
    });
    g.restore();
  }

  // ---- orbit
  init_orbit(P) {
    const box = el('div', 'sliders'); this.sl = {};
    for (const [k, name, max, step] of [['inc', 'Inclination', 120, 1], ['ecc', 'Eccentricity', 0.8, 0.01]]) {
      const l = el('label'), i = el('input'), o = el('output'); i.type = 'range'; i.min = 0; i.max = max; i.step = step; i.oninput = () => P.input({ [k]: +i.value }); i.onchange = () => i.blur();
      l.append(el('span', '', name), i, o); box.append(l); this.sl[k] = { l, i, o };
    }
    this.foot.append(box); this.hint('↑ ↓ tilt the orbit, ← → stretch it.', '');
  }
  down_orbit(x, y) { this.move_orbit(x, y); }
  move_orbit(x, y) { this.P.input({ ecc: (x - 0.1) / 0.8 * 0.8, inc: (0.9 - y) / 0.8 * 120 }); }
  draw_orbit(P) {
    const g = this.x, S = this.S, C = S / 2, R = P.goal();
    if ($('pbrief').textContent !== R.ask) $('pbrief').textContent = R.ask;
    for (const [x, y, m] of this.stars) this.circ(x * S, y * S, m * 1.3, null, 'rgba(255,255,255,.4)');
    const pg = g.createRadialGradient(C - 16, C - 16, 5, C, C, 54); pg.addColorStop(0, '#7ab0e0'); pg.addColorStop(0.6, '#2a5a80'); pg.addColorStop(1, '#0c1a2a');
    const path = (inc, ecc) => { const a = 150 + ecc * 20, b = a * Math.sqrt(1 - ecc * ecc), f = a * ecc, t = -inc * Math.PI / 180, pts = []; for (let i = 0; i <= 72; i++) { const u = i / 72 * 6.2832, x = Math.cos(u) * a - f, y = Math.sin(u) * b * 0.45; pts.push([C + x * Math.cos(t) - y * Math.sin(t), C + x * Math.sin(t) + y * Math.cos(t)]); } return pts; };
    g.setLineDash([2, 6]); this.line([[40, C], [S - 40, C]], 'rgba(255,255,255,.2)', 1); this.line([[C, 40], [C, S - 40]], 'rgba(255,255,255,.2)', 1);
    g.setLineDash([8, 8]); this.line(path(R.inc, R.ecc), 'rgba(255,255,255,.6)', 2.5); g.setLineDash([]);
    this.circ(C, C, 50, null, pg);
    const c = P.okI && P.okE ? OK : GOLD, pts = path(P.inc, P.ecc); this.glow(c); this.line(pts, c, 3.5);
    const s = pts[Math.floor(P.t * 20) % 72]; this.circ(s[0], s[1], 8, null, '#fff'); g.shadowBlur = 0;
    this.sl.inc.i.value = P.inc; this.sl.ecc.i.value = P.ecc; this.sl.inc.o.textContent = Math.round(P.inc) + '°' + (P.okI ? ' ✓' : ''); this.sl.ecc.o.textContent = P.ecc.toFixed(2) + (P.okE ? ' ✓' : '');
    this.sl.inc.l.classList.toggle('ok', !!P.okI); this.sl.ecc.l.classList.toggle('ok', !!P.okE);
  }

  // ---- judge
  init_judge(P) {
    const j = el('div', 'judge'); this.jh = el('div', 'hist'); this.js = el('div', 'st'); this.jb = el('div', 'bar'); this.jb.append(el('i')); const bins = el('div', 'bins'); this.jw = el('div', 'why');
    this.jbtn = P.bins.map((b, i) => { const x = btn('', () => P.input(i)); x.append(el('kbd', '', String(i + 1)), ' ' + b); bins.append(x); return x; });
    j.append(this.jh, this.js, this.jb, bins, this.jw); j.onclick = e => { if (P.shown && !e.target.closest('button')) P.input(0); }; this.body.append(j);
  }
  draw_judge(P) {
    const it = P.items[Math.min(P.k, P.items.length - 1)], key = P.k + ':' + !!P.shown;
    this.jb.firstChild.style.setProperty('--v', P.per ? clamp(1 - P.it / P.per, 0, 1) : 1);
    if (key === this.key) return; this.key = key;
    this.js.textContent = it[0]; this.jh.textContent = P.items.map((_, i) => (i < P.hist.length ? (P.hist[i] ? '◆' : '✕') : '◇')).join('');
    this.jbtn.forEach((b, i) => { b.className = !P.shown ? '' : i === it[1] ? 'ok' : i === P.shown.b ? 'bad' : ''; });
    this.jw.textContent = P.shown ? (P.shown.ok ? '✓ ' : P.shown.b < 0 ? 'Too slow. ' : '✕ ') + P.shown.why : ''; this.jw.style.color = P.shown ? (P.shown.ok ? OK : '#ffb0a0') : '';
  }

  // ---- memory
  init_memory(P) { const m = el('div', 'mem'); this.mb = P.glyphs.map((s, i) => { const b = btn(s, () => {}); b.onpointerdown = e => { e.preventDefault(); P.input(i); }; b.onclick = e => { if (e.detail === 0) P.input(i); }; m.append(b); return b; }); this.body.append(m); this.mw = el('div', 'note'); this.foot.append(this.mw); }
  draw_memory(P) { this.mb.forEach((b, i) => b.classList.toggle('lit', P.lit === i)); const t = P.done ? P.note : P.st === 'recite' ? `Your turn · ${P.i}/${P.seq.length}` : P.st === 'show' ? 'Watch closely' : '…'; if (this.mw.textContent !== t) this.mw.textContent = t; }

  // ---- teglon
  init_teglon() { this.foot.append(btn('Undo', () => this.P.input('undo')), btn('Reset', () => this.P.input('reset')), btn('Hint', () => this.P.input('hint'))); this.hint('Drag or use the arrows from ● to ◎.', 'Drag from ● to ◎.'); }
  cell(x, y) { const n = this.P.size, u = (x - 0.1) / 0.8 * n, v = (y - 0.1) / 0.8 * n; if (u < 0 || v < 0 || u >= n || v >= n) return -1; return Math.floor(v) * n + Math.floor(u); }
  down_teglon(x, y) { const c = this.cell(x, y); if (c >= 0) this.P.input(c); }
  move_teglon(x, y) { const c = this.cell(x, y), P = this.P; if (c < 0) return; const n = P.size, fu = ((x - 0.1) / 0.8 * n) % 1, fv = ((y - 0.1) / 0.8 * n) % 1; if (Math.abs(fu - 0.5) > 0.38 || Math.abs(fv - 0.5) > 0.38) return; const i = P.path.indexOf(c); if (i < 0 || i === P.path.length - 2) P.input(c); }
  draw_teglon(P) {
    const g = this.x, S = this.S, n = P.size, w = S * 0.8 / n, at = c => [S * 0.1 + (c % n + 0.5) * w, S * 0.1 + (((c / n) | 0) + 0.5) * w];
    g.beginPath(); for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.2832; g.lineTo(S / 2 + Math.cos(a) * S * 0.5, S / 2 + Math.sin(a) * S * 0.5); } g.fillStyle = '#2a2420'; g.fill();
    const pal = ['#8a6a50', '#6a7a80', '#9a8458', '#7a5a60', '#5e7060', '#a07858', '#70688a'];
    for (let c = 0; c < n * n; c++) {
      if (P.block.has(c)) continue; const [x, y] = at(c), on = P.path.includes(c);
      g.fillStyle = pal[(c * 7 + P.k * 3) % 7]; g.globalAlpha = on ? 1 : 0.55; this.box(x - w / 2 + 3, y - w / 2 + 3, w - 6, w - 6, 8); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, w * 0.25, 0, 6.28); g.stroke();
    }
    const end = at(P.sol[P.sol.length - 1]), col = P.gap > 0 ? OK : '#fff0c8';
    this.circ(end[0], end[1], w * 0.3, GOLD, 'rgba(0,0,0,.4)', 4); this.circ(end[0], end[1], w * 0.12, null, GOLD);
    this.glow(col, 18); if (P.path.length > 1) this.line(P.path.map(at), col, w * 0.16); const s = at(P.sol[0]), h = at(P.path[P.path.length - 1]); this.circ(s[0], s[1], w * 0.18, null, col); this.circ(h[0], h[1], w * 0.14 + Math.sin(P.t * 6) * 3, null, '#fff'); g.shadowBlur = 0;
  }

  // ---- graph
  init_graph() { this.hint('Click the source, then where it flows. Arrows and Enter work too.', 'Tap the source, then where it flows.'); }
  // Size each node to its name and keep neighbours in a row apart.
  layGraph(G) {
    const g = this.x, S = this.S; this.gFor = G; g.font = '28px Garamond, Georgia, serif';
    const N = this.gn = G.n.map(([t, x, y]) => ({ t: t.trim(), w: Math.max(84, g.measureText(t.trim()).width + 40), x: 60 + x * (S - 120), y: 50 + y * (S - 100), k: 1 }));
    const rows = []; for (const n of N) { const r = rows.find(r => Math.abs(r[0].y - n.y) < 70); r ? r.push(n) : rows.push([n]); }
    for (const r of rows) {
      r.sort((a, b) => a.x - b.x); const gap = 18, room = S - 32 - gap * (r.length - 1), sum = r.reduce((s, n) => s + n.w, 0);
      if (sum > room) for (const n of r) { n.k = room / sum; n.w *= n.k; }
      let edge = 16; for (const n of r) { n.x = Math.max(n.x, edge + n.w / 2); edge = n.x + n.w / 2 + gap; }
      edge = S - 16; for (const n of r.slice().reverse()) { n.x = Math.min(n.x, edge - n.w / 2); edge = n.x - n.w / 2 - gap; }
    }
  }
  gpos(i) { if (this.gFor !== this.P.G) this.layGraph(this.P.G); return [this.gn[i].x, this.gn[i].y]; }
  down_graph(x, y) { this.kb = false; const i = this.P.G.n.findIndex((_, i) => { const [a, b] = this.gpos(i); return Math.abs(a - x * this.S) < this.gw(i) / 2 + 8 && Math.abs(b - y * this.S) < 40; }); if (i >= 0) this.P.input(i); }
  gw(i) { return this.gn[i].w; }
  draw_graph(P) {
    const g = this.x, G = P.G; if ($('pbrief').textContent !== G.say) $('pbrief').textContent = G.say; if (this.sel >= G.n.length) this.sel = 0;
    if (this.gFor !== G) this.layGraph(G);
    for (const [a, b] of P.edges) {
      const A = this.gpos(a), B = this.gpos(b), d = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / d, uy = (B[1] - A[1]) / d, ka = Math.min(this.gw(a) / 2 / (Math.abs(ux) || 1e-3), 30 / (Math.abs(uy) || 1e-3)) + 6, k = Math.min(this.gw(b) / 2 / (Math.abs(ux) || 1e-3), 30 / (Math.abs(uy) || 1e-3)) + 6;
      const p = [A[0] + ux * ka, A[1] + uy * ka], q = [B[0] - ux * k, B[1] - uy * k], c = P.gap > 0 ? OK : BLUE;
      this.glow(c, 10); this.line([p, q], c, 3); this.line([[q[0] - ux * 16 - uy * 9, q[1] - uy * 16 + ux * 9], q, [q[0] - ux * 16 + uy * 9, q[1] - uy * 16 - ux * 9]], c, 3);
      const f = (P.t * 0.8) % 1; this.circ(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, 5, null, '#fff'); g.shadowBlur = 0;
    }
    G.n.forEach((n, i) => { const [x, y] = this.gpos(i), w = this.gw(i), sel = P.from === i;
      this.box(x - w / 2, y - 30, w, 60, 10); g.fillStyle = sel ? GOLD : '#2a2620'; g.fill(); g.strokeStyle = this.kb && this.sel === i ? '#fff' : GOLD; g.lineWidth = this.kb && this.sel === i ? 4 : 1.5; g.stroke();
      this.text(n[0].trim(), x, y + 1, Math.round(28 * Math.max(0.7, this.gn[i].k)), sel ? '#1a1208' : '#f0e6d0'); });
  }

  // ---- cake
  init_cake() { this.hint('Pick two opposite corners of your square.', 'Tap two opposite corners of your square.'); }
  cpos(p) { const n = this.P.R().n; return [80 + p[0] / n * 480, 80 + p[1] / n * 480]; }
  down_cake(x, y) { const n = this.P.R().n; this.kb = false; this.P.input([clamp(Math.round((x * 640 - 80) / 480 * n), 0, n), clamp(Math.round((y * 640 - 80) / 480 * n), 0, n)]); }
  draw_cake(P) {
    const g = this.x, R = P.R(), n = R.n; if ($('pbrief').textContent !== R.say) $('pbrief').textContent = R.say;
    g.fillStyle = '#5a3a20'; this.box(64, 64, 512, 512, 14); g.fill();
    const gr = g.createLinearGradient(80, 80, 560, 560); gr.addColorStop(0, '#e8c890'); gr.addColorStop(1, '#c89a60'); g.fillStyle = gr; g.fillRect(80, 80, 480, 480);
    for (let i = 1; i < n; i++) { const [x, y] = this.cpos([i, i]); g.setLineDash([6, 8]); this.line([[x, 80], [x, 560]], 'rgba(90,50,20,.35)', 2); this.line([[80, y], [560, y]], 'rgba(90,50,20,.35)', 2); } g.setLineDash([]);
    if (P.a && P.b) { const C = P.corners(P.a, P.b).map(p => this.cpos(p)), ok = P.area === R.want; g.beginPath(); C.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fillStyle = ok ? 'rgba(80,170,90,.55)' : 'rgba(180,60,40,.4)'; g.fill(); g.strokeStyle = ok ? '#1e6a2a' : '#8a2010'; g.lineWidth = 5; g.stroke();
      this.idleC = ok ? OK : '#ffb0a0'; } else this.idleC = GOLD;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const [x, y] = this.cpos([i, j]), on = P.a && P.a[0] === i && P.a[1] === j; this.circ(x, y, on ? 14 : 8, '#fff6e0', on ? '#c03020' : '#5a3a20', 2); if (this.kb && this.cur[0] === i && this.cur[1] === j) this.circ(x, y, 20, '#2060ff', null, 4); }
    this.idle = P.msg ? `${P.msg}${P.gap > 0 ? '' : ` Wanted: ${R.want}.`}` : P.a ? 'Now the opposite corner' : `Wanted: ${R.want} servings`;
  }
}
