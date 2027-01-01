import { T } from './tuning.js';
import { clamp, damp, rng, hash } from './rng.js';
import { mk, circ, ell, rr, poly, sprite, glowSprite, puffSprite } from './art.js';
import { route } from './chase.js';

const K = T.chase, TAU = Math.PI * 2;
const COND = 'Condensed, Impact, "Arial Narrow", sans-serif';
const ROOF = ['#3b2a5c', '#4a2c55', '#2c3560', '#55304a', '#33305a'];
const HOME = ['#c2577a', '#5a6fc0', '#c98a4a', '#7a5ac0', '#3f9a9a'];
const TRAFFIC = ['#e8e2f0', '#f2c14e', '#6fcf97', '#eb6f6f', '#8fa8ff', '#c9a27a'];

function carSprite(body, kind, key) {
  return sprite('car' + key + body + kind, 64, 40, g => {
    g.translate(32, 20);
    const van = kind === 'van', ute = kind === 'ute';
    const L = van ? 25 : 23, Wd = van ? 12.5 : 11.5;
    g.fillStyle = '#0c0814';
    for (const x of [-15, 9]) { g.fillRect(x, -Wd - 2, 9, 5); g.fillRect(x, Wd - 3, 9, 5); }
    rr(g, -L, -Wd, L * 2, Wd * 2, van ? 4 : 7); g.fillStyle = body; g.fill();
    g.strokeStyle = 'rgba(10,5,20,.8)'; g.lineWidth = 1.5; g.stroke();
    const gr = g.createLinearGradient(0, -Wd, 0, Wd);
    gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    rr(g, -L, -Wd, L * 2, Wd * 2, van ? 4 : 7); g.fillStyle = gr; g.fill();
    if (kind === 'cop') {
      g.fillStyle = '#f4f4f8'; g.fillRect(-12, -Wd + 1, 22, Wd * 2 - 2);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffd21f' : '#e8262b'; g.fillRect(-22 + i * 7.5, -Wd, 7.5, 3); g.fillStyle = i % 2 ? '#e8262b' : '#ffd21f'; g.fillRect(-22 + i * 7.5, Wd - 3, 7.5, 3); }
      g.fillStyle = '#222'; g.fillRect(L - 1, -9, 3, 18);
    }
    if (kind === 'muscle') { g.fillStyle = 'rgba(15,10,25,.75)'; g.fillRect(-L, -4, L * 2, 3); g.fillRect(-L, 1, L * 2, 3); g.fillRect(-L - 2, -Wd, 5, Wd * 2); }
    g.fillStyle = '#1a1830';
    if (van) { rr(g, 12, -10, 7, 20, 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-20, -8, 28, 3); }
    else {
      rr(g, ute ? -2 : -13, -9, ute ? 14 : 25, 18, 4); g.fill();
      g.fillStyle = kind === 'cop' ? '#e8262b' : body; rr(g, ute ? 0 : -8, -7.5, ute ? 7 : 14, 15, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(ute ? 1 : -7, -6, ute ? 5 : 12, 4);
      if (ute) { g.fillStyle = '#2a2433'; g.fillRect(-21, -8.5, 17, 17); }
    }
    g.fillStyle = 'rgba(140,220,255,.45)'; if (!van) poly(g, [[7, -7], [11, -8], [11, 0], [7, -2]], 'rgba(140,220,255,.5)');
    g.fillStyle = '#fff6c8'; g.fillRect(L - 3, -Wd + 2, 3, 5); g.fillRect(L - 3, Wd - 7, 3, 5);
    g.fillStyle = '#ff2a3a'; g.fillRect(-L, -Wd + 2, 2.5, 5); g.fillRect(-L, Wd - 7, 2.5, 5);
  });
}

export class ChaseView {
  constructor(canvas, prefs) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.prefs = prefs;
    this.R = rng(5);
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; }
  start(ch, suspect) {
    this.ch = ch; this.suspect = suspect;
    this.cam = { x: ch.p.x + 120, y: ch.p.y, z: 1 };
    this.parts = []; this.skids = []; this.floats = []; this.trauma = 0; this.t = 0; this.banner = null;
    this.routeT = 0; this.path = []; this.hideHud = false;
    this.bake();
  }
  bake() {
    const t = this.ch.town, B = t.bounds, k = (this.bk = this.bakeScale || (Math.min(screen.width, screen.height) < 600 ? 0.5 : 0.75));
    const cv = (this.ground = mk((B.x1 - B.x0) * k, (B.y1 - B.y0) * k)), g = cv.getContext('2d');
    g.scale(k, k); g.translate(-B.x0, -B.y0);
    const R = rng(11);
    g.fillStyle = '#2a2140'; g.fillRect(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0);
    for (let i = 0; i < 1500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(120,80,160,.12)' : 'rgba(10,5,25,.18)'; g.fillRect(B.x0 + R() * (B.x1 - B.x0), B.y0 + R() * (B.y1 - B.y0), 20 + R() * 60, 6 + R() * 20); }
    const X1 = t.xs[t.nx - 1], Y1 = t.ys[t.ny - 1], h = t.road / 2;
    // fence around the world
    g.strokeStyle = '#ff3fa4'; g.lineWidth = 6; g.setLineDash([30, 20]); g.strokeRect(B.x0 + 6, B.y0 + 6, B.x1 - B.x0 - 12, B.y1 - B.y0 - 12); g.setLineDash([]);
    g.fillStyle = '#4b3f6b'; g.fillRect(-h - 16, -h - 16, X1 + t.road + 32, Y1 + t.road + 32);
    g.fillStyle = '#231d36'; g.fillRect(-h, -h, X1 + t.road, Y1 + t.road);
    for (let i = 0; i < 2500; i++) { g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(-h + R() * (X1 + t.road), -h + R() * (Y1 + t.road), 8, 8); }
    // lane paint
    g.strokeStyle = 'rgba(255,200,90,.75)'; g.lineWidth = 4; g.setLineDash([26, 22]);
    for (const [a, b] of t.edges) {
      const A = t.nodes[a], Bn = t.nodes[b], dx = Math.sign(Bn.x - A.x), dy = Math.sign(Bn.y - A.y);
      g.beginPath(); g.moveTo(A.x + dx * (h + 30), A.y + dy * (h + 30)); g.lineTo(Bn.x - dx * (h + 30), Bn.y - dy * (h + 30)); g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = 'rgba(230,220,255,.35)';
    for (const n of t.nodes) for (const l of n.links) {
      if (hash(n.id, l) < 0.5) continue;
      const m = t.nodes[l], dx = Math.sign(m.x - n.x), dy = Math.sign(m.y - n.y);
      for (let q = -4; q <= 4; q++) {
        const cx = n.x + dx * (h + 14) + (dy ? q * 12 : 0), cy = n.y + dy * (h + 14) + (dx ? q * 12 : 0);
        g.fillRect(cx - (dx ? 10 : 3), cy - (dy ? 10 : 3), dx ? 20 : 6, dy ? 20 : 6);
      }
    }
    for (const b of t.blocks) {
      rr(g, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 14); g.fillStyle = '#6a5a8c'; g.fill();
      const inner = { shops: '#3a3054', homes: '#2c4a4a', park: '#24504a', paddock: '#5a4636', lot: '#2e2844' }[b.kind];
      rr(g, b.x + 14, b.y + 14, b.w - 28, b.h - 28, 8); g.fillStyle = inner; g.fill();
      if (b.kind === 'park') {
        g.strokeStyle = '#8a7aa0'; g.lineWidth = 10; g.beginPath(); g.moveTo(b.x + 14, b.y + 14); g.lineTo(b.x + b.w - 14, b.y + b.h - 14); g.moveTo(b.x + b.w - 14, b.y + 14); g.lineTo(b.x + 14, b.y + b.h - 14); g.stroke();
        ell(g, b.pond.x, b.pond.y, b.pond.rx + 6, b.pond.ry + 6, '#8a7aa0'); ell(g, b.pond.x, b.pond.y, b.pond.rx, b.pond.ry, '#1fb5c9');
        ell(g, b.pond.x - 10, b.pond.y - 8, b.pond.rx * 0.6, b.pond.ry * 0.5, '#58e0e8');
      } else if (b.kind === 'paddock') {
        g.strokeStyle = 'rgba(255,190,120,.12)'; g.lineWidth = 6;
        for (let y = b.y + 30; y < b.y + b.h - 20; y += 22) { g.beginPath(); g.moveTo(b.x + 24, y); g.lineTo(b.x + b.w - 24, y); g.stroke(); }
      } else if (b.kind === 'lot') {
        g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3;
        for (let x = b.x + 30; x < b.x + b.w - 30; x += 34) { g.beginPath(); g.moveTo(x, b.y + 22); g.lineTo(x, b.y + 70); g.moveTo(x, b.y + b.h - 22); g.lineTo(x, b.y + b.h - 70); g.stroke(); }
      } else if (b.kind === 'homes') {
        g.fillStyle = 'rgba(160,140,200,.35)';
        for (let q = 0; q < 3; q++) { const x = b.x + 22 + ((b.w - 44) / 3) * q + 8; g.fillRect(x, b.y, 16, 30); g.fillRect(x, b.y + b.h - 30, 16, 30); }
      }
    }
    // neon spill on the ground
    g.globalCompositeOperation = 'lighter';
    for (const s of t.solids) {
      if (s.kind === 'shop') {
        const y = s.face > 0 ? s.y + s.h + 20 : s.y - 20;
        g.globalAlpha = 0.5; g.drawImage(glowSprite(hexA(s.neon, 0.8)).c, s.x - 50, y - 90, s.w + 100, 180);
      }
    }
    // street lights
    this.lamps = [];
    for (const b of t.blocks) for (const [x, y] of [[b.x + b.w / 2, b.y], [b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2]]) {
      this.lamps.push([x, y]);
      g.globalAlpha = 0.35; g.drawImage(glowSprite('rgba(255,170,90,.9)').c, x - 110, y - 110, 220, 220);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const s of t.solids) {
      g.fillStyle = 'rgba(8,4,18,.45)'; g.fillRect(s.x + 10, s.y + 12, s.w + s.hgt * 0.4, s.h + s.hgt * 0.3);
      if (s.pool) { const below = t.blocks.find(b => s.x > b.x && s.x < b.x + b.w && s.y > b.y && s.y < b.y + b.h); const py = s.y - below.y < 60 ? s.y + s.h + 8 : s.y - 30; rr(g, s.x + 8, py, 40, 22, 8); g.fillStyle = '#2fd6e6'; g.fill(); }
    }
    // minimap base
    const mm = (this.mini = mk(256, 256)), m = mm.getContext('2d');
    this.mk = 256 / Math.max(B.x1 - B.x0, B.y1 - B.y0);
    m.fillStyle = '#1a1030'; m.fillRect(0, 0, 256, 256);
    m.save(); m.scale(this.mk, this.mk); m.translate(-B.x0, -B.y0);
    m.strokeStyle = '#6d5a9a'; m.lineWidth = 90; m.lineCap = 'round';
    m.beginPath(); for (const [a, b] of t.edges) { m.moveTo(t.nodes[a].x, t.nodes[a].y); m.lineTo(t.nodes[b].x, t.nodes[b].y); } m.stroke();
    for (const b of t.blocks) { m.fillStyle = b.kind === 'park' ? '#1f6a5a' : b.kind === 'paddock' ? '#5a4030' : '#2c1f4a'; m.fillRect(b.x + 20, b.y + 20, b.w - 40, b.h - 40); }
    m.restore();
  }

  burst(x, y, n, col, sp = 200, o = {}) {
    if (!T.feel.particles) return;
    if (this.prefs.reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = this.R() * TAU, v = sp * (0.3 + this.R());
      this.parts.push({ x, y, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v + (o.vy || 0), t: 0, life: (o.life || 0.5) * (0.5 + this.R()), r: o.r || 3, col, kind: o.kind || 'spark' });
    }
  }
  say(text, col = '#fff', sub = '') { this.banner = { text, col, sub, t: 0 }; }
  pop(x, y, text, col) {
    const near = this.floats.filter(f => f.t < 0.6 && Math.hypot(f.x - x, f.y - y) < 260).length;
    this.floats.push({ x, y: y - near * 34 - 20, text, col, t: 0 });
  }
  kick(a) { if (T.feel.shake) this.trauma = Math.min(1, this.trauma + a); }

  onEvent(e) {
    switch (e.type) {
      case 'ram':
        this.burst(e.x, e.y, 26, '#ffd36a', 320); this.burst(e.x, e.y, 8, this.suspect.car, 200, { kind: 'bit', r: 4, life: 0.8 });
        this.kick(e.pit ? 0.6 : 0.4); this.pop(e.x, e.y - 30, e.pit ? 'PIT MANOEUVRE!' : ['SHUNT!', 'RAMMED!', 'NUDGE!'][this.ch.rams % 3], e.pit ? '#3dffa8' : '#ffd36a');
        break;
      case 'crash':
        this.burst(e.x, e.y, Math.min(20, 6 + e.v / 20), '#ffb347', 240);
        if (!e.far) this.kick(clamp(e.v / 700, 0.15, 0.5));
        break;
      case 'smash': {
        const col = { hay: '#e8c060', bin: '#7bd88f', cone: '#ff8a3d', sign: '#ff5fae' }[e.kind];
        this.burst(e.x, e.y, 12, col, 180, { kind: 'bit', r: 4, life: 0.7 });
        if (e.mine) this.kick(0.12);
        break;
      }
      case 'near': this.pop(e.x, e.y - 24, 'CLOSE CALL +BOOST', '#29e7ff'); break;
      case 'pickup': this.burst(e.x, e.y, 18, '#29e7ff', 220); this.pop(e.x, e.y - 24, 'BOOST!', '#29e7ff'); break;
      case 'star': this.say('WANTED LEVEL UP', '#ffd21f', 'Bigger bounty. Heavier right foot.'); break;
      case 'surge': this.pop(this.ch.s.x, this.ch.s.y - 30, 'FLOORS IT!', '#ff5fae'); break;
      case 'boost': this.kick(0.15); break;
      case 'caught': this.burst(e.x, e.y, 60, '#ffd21f', 420, { life: 1.2 }); this.burst(e.x, e.y, 30, '#ff3fa4', 300, { kind: 'bit', r: 5, life: 1.4 }); this.kick(0.7); this.banner = null; break;
    }
  }

  update(dt) {
    const ch = this.ch, p = ch.p, s = ch.s;
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - 1.8 * dt);
    const sp = Math.hypot(p.vx, p.vy);
    const base = clamp(Math.min(this.w, this.h) / 620, 0.62, 1.5) * (this.zoomMul || 1);
    const motion = this.prefs.reduced ? 0 : 1;
    let z = base * (1.12 - 0.22 * clamp(sp / K.boostSpeed, 0, 1) * motion);
    const look = Math.min(this.w, this.h) * K.lookAhead / base;
    let tx = p.x + (p.vx / K.maxSpeed) * look * 1.4, ty = p.y + (p.vy / K.maxSpeed) * look * 1.4;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < 600) { const w = 0.35 * (1 - d / 600) + 0.05; tx += (s.x - tx) * w; ty += (s.y - ty) * w; }
    if (ch.state === 'caught') { tx = (p.x + s.x) / 2; ty = (p.y + s.y) / 2; z = base * 1.45; }
    const k = damp(K.camLerp, dt);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k; this.cam.z += (z - this.cam.z) * damp(2.5, dt);

    const fdt = ch.freeze > 0 ? 0 : ch.slow > 0 ? dt * K.slowMoScale : dt;
    for (const c of [p, s]) {
      const skid = (c.slip > 80 || (c === p && c.drifting)) && Math.hypot(c.vx, c.vy) > 80;
      const ca = Math.cos(c.a), sa = Math.sin(c.a);
      const pts = [-9, 9].map(o => [c.x - ca * 14 - sa * o, c.y - sa * 14 + ca * o]);
      if (skid && c.lastSkid && fdt > 0) for (let i = 0; i < 2; i++) this.skids.push([c.lastSkid[i][0], c.lastSkid[i][1], pts[i][0], pts[i][1]]);
      if (fdt > 0) c.lastSkid = skid ? pts : null;
      if (fdt > 0 && T.feel.particles && (skid || (c.grass && sp > 150 && c === p)) && this.R() < 0.5)
        this.parts.push({ x: pts[0][0], y: pts[0][1], vx: -c.vx * 0.1, vy: -c.vy * 0.1, t: 0, life: 0.8, r: 10, col: c.grass ? 'dust' : 'smoke', kind: 'puff' });
    }
    if (this.skids.length > 700) this.skids.splice(0, this.skids.length - 700);
    if (fdt > 0 && ch.bust > 0.5 && this.R() < ch.bust * 0.5) this.parts.push({ x: s.x + Math.cos(s.a) * 18, y: s.y + Math.sin(s.a) * 18, vx: 0, vy: 0, t: 0, life: 0.9, r: 8, col: 'dark', kind: 'puff' });
    for (const q of this.parts) { q.t += fdt; q.x += q.vx * fdt; q.y += q.vy * fdt; const dr = Math.exp(-4 * fdt); q.vx *= dr; q.vy *= dr; if (q.kind === 'puff') q.r += 30 * fdt; }
    this.parts = this.parts.filter(q => q.t < q.life);
    if (this.parts.length > 500) this.parts.splice(0, 100);
    for (const f of this.floats) f.t += dt;
    this.floats = this.floats.filter(f => f.t < 1.1);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
    this.routeT -= dt;
    if (this.routeT <= 0) { this.routeT = 0.25; this.path = route(ch); }
  }

  draw() {
    const g = this.g, ch = this.ch, t = ch.town, B = t.bounds, p = ch.p, s = ch.s;
    const { w, h, dpr } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#1c1430'; g.fillRect(0, 0, w, h);
    const shk = this.trauma * this.trauma * (this.prefs.shake ?? 0.6) * 22;
    const z = this.cam.z, cx = this.cam.x + Math.sin(this.t * 80) * shk, cy = this.cam.y + Math.cos(this.t * 67) * shk;
    g.setTransform(z * dpr, 0, 0, z * dpr, (w / 2 - cx * z) * dpr, (h / 2 - cy * z) * dpr);
    const vx0 = cx - w / 2 / z, vy0 = cy - h / 2 / z, vx1 = cx + w / 2 / z, vy1 = cy + h / 2 / z;
    const vis = (x, y, m = 80) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
    // ground, cropped to view
    const gx0 = clamp(vx0, B.x0, B.x1), gy0 = clamp(vy0, B.y0, B.y1), gx1 = clamp(vx1, B.x0, B.x1), gy1 = clamp(vy1, B.y0, B.y1);
    if (gx1 > gx0 && gy1 > gy0) g.drawImage(this.ground, (gx0 - B.x0) * this.bk, (gy0 - B.y0) * this.bk, (gx1 - gx0) * this.bk, (gy1 - gy0) * this.bk, gx0, gy0, gx1 - gx0, gy1 - gy0);

    // GPS line on the road
    if (ch.state === 'run' && this.path.length > 2) {
      g.strokeStyle = 'rgba(255,63,164,.35)'; g.lineWidth = 16; g.lineJoin = g.lineCap = 'round';
      g.beginPath(); g.moveTo(p.x, p.y); for (let i = 1; i < this.path.length; i++) g.lineTo(this.path[i][0], this.path[i][1]); g.stroke();
    }
    g.strokeStyle = 'rgba(5,2,12,.4)'; g.lineWidth = 5; g.lineCap = 'butt'; g.beginPath();
    for (const k of this.skids) if (vis(k[0], k[1], 10)) { g.moveTo(k[0], k[1]); g.lineTo(k[2], k[3]); }
    g.stroke();

    for (const k of ch.pickups) if (k.t <= 0 && vis(k.x, k.y)) {
      const b = 1 + Math.sin(this.t * 6) * 0.12;
      g.drawImage(glowSprite('rgba(41,231,255,.8)').c, k.x - 50, k.y - 50, 100, 100);
      g.save(); g.translate(k.x, k.y); g.scale(b, b); g.rotate(this.t * 2);
      g.strokeStyle = '#29e7ff'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 20, 0, 5); g.stroke(); g.rotate(-this.t * 2);
      poly(g, [[4, -14], [-8, 3], [-1, 3], [-4, 14], [8, -3], [1, -3]], '#eaffff'); g.restore();
    }
    for (const o of ch.props) if (vis(o.x, o.y, 20)) this.prop(g, o);

    // bust zone
    if (ch.state === 'run') {
      const R = K.bustRadius * (ch.assist ? 1.3 : 1);
      g.fillStyle = ch.close ? 'rgba(61,255,168,.13)' : 'rgba(255,63,164,.08)'; circ(g, s.x, s.y, R); g.fill();
      g.strokeStyle = ch.close ? 'rgba(61,255,168,.8)' : 'rgba(255,63,164,.55)'; g.lineWidth = 3; g.setLineDash([14, 10]); g.lineDashOffset = this.t * 40; g.stroke(); g.setLineDash([]);
      if (ch.bust > 0) { g.strokeStyle = '#3dffa8'; g.lineWidth = 7; g.beginPath(); g.arc(s.x, s.y, R, -Math.PI / 2, -Math.PI / 2 + ch.bust * TAU); g.stroke(); }
    }

    const cars = ch.traffic.filter(c => vis(c.x, c.y, 150));
    // headlight cones
    g.globalCompositeOperation = 'lighter';
    const cone = sprite('cone', 128, 96, (q) => {
      const im = q.createImageData(128, 96);
      for (let y = 0; y < 96; y++) for (let x = 0; x < 128; x++) {
        const u = x / 128, half = 0.18 + u * 0.8, v = Math.abs(y - 48) / 48 / half;
        const a = Math.max(0, 1 - v * v) * (1 - u) ** 1.5 * Math.min(1, u * 8);
        const o = (y * 128 + x) * 4; im.data[o] = 255; im.data[o + 1] = 238; im.data[o + 2] = 200; im.data[o + 3] = a * 150;
      }
      q.putImageData(im, 0, 0);
    }, 1);
    for (const c of [...cars, p, s]) {
      g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.globalAlpha = c === p || c === s ? 0.8 : 0.45;
      g.drawImage(cone.c, 18, -48, c === p ? 190 : 130, 96); g.restore();
    }
    g.globalAlpha = 1;
    // underglow + sirens
    g.drawImage(glowSprite(hexA(this.suspect.car, 0.9)).c, s.x - 60, s.y - 60, 120, 120);
    const fl = this.prefs.flash ?? 0.7, ph = Math.floor(this.t * 6) % 2;
    if (fl > 0) {
      g.globalAlpha = 0.75 * fl;
      g.drawImage(glowSprite(ph ? 'rgba(255,30,60,.9)' : 'rgba(40,110,255,.9)').c, p.x - 110 + (ph ? -20 : 20), p.y - 110, 220, 220);
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';

    for (const c of cars) this.car(g, c, carSprite(TRAFFIC[c.tone], c.kind, 't'));
    if (s.surge > 0 && ch.state === 'run') this.flames(g, s, '#ff5fae');
    if (ch.boosting) this.flames(g, p, '#29e7ff');
    this.car(g, s, carSprite(this.suspect.car, 'muscle', 's'));
    this.car(g, p, carSprite('#e8262b', 'cop', 'p'));
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    g.fillStyle = ph ? '#ff4060' : '#7a1020'; g.fillRect(-3, -8, 5, 8); g.fillStyle = ph ? '#10205a' : '#4d8dff'; g.fillRect(-3, 0, 5, 8);
    g.restore();

    for (const q of this.parts) {
      const u = q.t / q.life;
      if (q.kind === 'puff') {
        g.globalAlpha = (1 - u) * 0.5;
        const tone = q.col === 'dust' ? 'rgba(200,150,120,.8)' : q.col === 'dark' ? 'rgba(30,25,40,.9)' : 'rgba(210,200,240,.8)';
        g.drawImage(puffSprite(tone).c, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
      } else if (q.kind === 'bit') { g.globalAlpha = 1 - u; g.fillStyle = q.col; g.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 1.4); }
      else { g.globalAlpha = 1 - u; g.strokeStyle = q.col; g.lineWidth = q.r; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04); g.stroke(); }
    }
    g.globalAlpha = 1;

    // extruded buildings, far from centre first
    const sol = t.solids.filter(b => b.x < vx1 + 100 && b.x + b.w > vx0 - 100 && b.y < vy1 + 100 && b.y + b.h > vy0 - 100);
    sol.sort((a, b) => Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) - Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy));
    for (const b of sol) this.building(g, b, cx, cy);
    for (const [x, y] of this.lamps) if (vis(x, y, 20)) { circ(g, x, y, 5, '#ffe2b0'); }
    for (const pm of t.palms) if (vis(pm.x, pm.y)) this.palm(g, pm, cx, cy);

    // helicopter spotlight on the suspect at 3+ stars
    if (ch.stars >= 3 || ch.state === 'caught') {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5;
      g.drawImage(glowSprite('rgba(255,255,230,.9)').c, s.x - 90 + Math.sin(this.t * 2) * 10, s.y - 90, 180, 180);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // marker over suspect
    if (ch.state === 'run') {
      const bob = Math.sin(this.t * 7) * 5;
      poly(g, [[s.x - 13, s.y - 52 + bob], [s.x + 13, s.y - 52 + bob], [s.x, s.y - 34 + bob]], '#ff3fa4', '#fff', 3);
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const f of this.floats) {
      const sc = f.t < 0.1 ? 1 + (0.1 - f.t) * 6 : 1;
      g.globalAlpha = f.t > 0.7 ? (1.1 - f.t) / 0.4 : 1;
      g.font = `italic 800 ${(26 * sc) / Math.sqrt(z)}px ${COND}`;
      g.strokeStyle = '#1a0830'; g.lineWidth = 6; g.strokeText(f.text, f.x, f.y - f.t * 50);
      g.fillStyle = f.col; g.fillText(f.text, f.x, f.y - f.t * 50);
    }
    g.globalAlpha = 1;

    // ---- screen space ----
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grade = g.createLinearGradient(0, 0, w, h);
    grade.addColorStop(0, 'rgba(255,60,150,.16)'); grade.addColorStop(0.5, 'rgba(120,40,200,0)'); grade.addColorStop(1, 'rgba(30,200,255,.14)');
    g.fillStyle = grade; g.fillRect(0, 0, w, h);
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.7);
    vg.addColorStop(0, 'rgba(20,0,40,0)'); vg.addColorStop(1, 'rgba(20,0,40,.6)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    const sp = Math.hypot(p.vx, p.vy);
    if ((ch.boosting || sp > 470) && !this.prefs.reduced) {
      g.strokeStyle = ch.boosting ? 'rgba(120,240,255,.35)' : 'rgba(255,255,255,.18)'; g.lineWidth = 2; g.beginPath();
      const R = Math.max(w, h) * 0.6;
      for (let i = 0; i < 26; i++) { const a = hash(i, Math.floor(this.t * 20)) * TAU, r0 = R * (0.55 + hash(i, 7) * 0.2); g.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); g.lineTo(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); }
      g.stroke();
    }
    // off-screen arrow
    const ssx = (s.x - cx) * z + w / 2, ssy = (s.y - cy) * z + h / 2;
    if (ch.state === 'run' && (ssx < 0 || ssy < 0 || ssx > w || ssy > h)) {
      const a = Math.atan2(ssy - h / 2, ssx - w / 2), m = 50, my = this.touch ? Math.min(230, h * 0.3) : 150;
      const k = Math.min((w / 2 - m) / Math.abs(Math.cos(a) || 1e-6), Math.max(40, h / 2 - my) / Math.abs(Math.sin(a) || 1e-6));
      const ax = w / 2 + Math.cos(a) * k, ay = h / 2 + Math.sin(a) * k;
      g.save(); g.translate(ax, ay);
      circ(g, 0, 0, 24, 'rgba(30,8,50,.85)'); g.strokeStyle = '#ff3fa4'; g.lineWidth = 3; g.stroke();
      g.save(); g.rotate(a); poly(g, [[40, 0], [26, -11], [26, 11]], '#ff3fa4'); g.restore();
      g.fillStyle = '#fff'; g.font = `italic 800 17px ${COND}`; g.fillText(`${Math.round((ch.dist || 0) / 4)}m`, 0, 1);
      g.restore();
    }
    if (!this.hideHud) this.hud(g);
  }

  prop(g, o) {
    g.save(); g.translate(o.x, o.y); g.rotate(o.a);
    if (o.hit) g.globalAlpha = 0.7;
    if (o.kind === 'hay') { circ(g, 3, 4, 13, 'rgba(0,0,0,.35)'); circ(g, 0, 0, 13, '#c9a04a'); g.strokeStyle = '#8f6c2a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 8, 0, 5); g.stroke(); g.beginPath(); g.arc(0, 0, 3.5, 0, 5); g.stroke(); }
    else if (o.kind === 'bin') { g.fillStyle = '#2f7a4a'; g.fillRect(-7, -7, 14, 14); g.fillStyle = '#e0483a'; g.fillRect(-7, -7, 14, 6); }
    else if (o.kind === 'cone') { circ(g, 0, 0, 7, '#ff7a2a'); circ(g, 0, 0, 3.5, '#fff'); }
    else { g.fillStyle = '#ff5fae'; g.fillRect(-10, -3, 20, 6); g.fillStyle = '#fff'; g.fillRect(-6, -1, 12, 2); }
    g.restore();
  }
  car(g, c, sp) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    g.fillStyle = 'rgba(5,0,15,.45)'; rr(g, -22, -9, 50, 26, 8); g.fill();
    const sq = c.hit > 0 ? 1 + c.hit : 1;
    g.scale(1 / Math.sqrt(sq), sq);
    g.drawImage(sp.c, -32, -20, 64, 40);
    if (c.hit > 0.05 && (this.prefs.flash ?? 0.7) > 0) { g.globalAlpha = 0.7 * (this.prefs.flash ?? 0.7); g.fillStyle = '#fff'; rr(g, -23, -11, 46, 22, 7); g.fill(); }
    g.restore();
  }
  flames(g, c, col) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.globalCompositeOperation = 'lighter';
    for (const o of [-6, 6]) {
      const l = 26 + Math.sin(this.t * 60 + o) * 10;
      poly(g, [[-22, o - 5], [-22 - l, o], [-22, o + 5]], col);
      poly(g, [[-22, o - 2.5], [-22 - l * 0.55, o], [-22, o + 2.5]], '#fff');
    }
    g.restore();
  }
  building(g, b, cx, cy) {
    const f = b.hgt / 300;
    const P = (x, y) => [x + (x - cx) * f, y + (y - cy) * f];
    const a = [b.x, b.y], c = [b.x + b.w, b.y], d = [b.x + b.w, b.y + b.h], e = [b.x, b.y + b.h];
    const A = P(...a), C = P(...c), D = P(...d), E = P(...e);
    const shop = b.kind === 'shop';
    const wallA = shop ? '#1d1533' : '#3a3050', wallB = shop ? '#281c44' : '#4a3d63';
    const side = (p1, p2, q2, q1, col, lit) => {
      poly(g, [p1, p2, q2, q1], col);
      if (shop) {
        g.fillStyle = lit;
        const n = Math.floor(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 22);
        for (let i = 0; i < n; i++) {
          if (hash(i, b.x | 0, b.y | 0) < 0.35) continue;
          const u = (i + 0.5) / n, x = p1[0] + (p2[0] - p1[0]) * u, y = p1[1] + (p2[1] - p1[1]) * u, X = q1[0] + (q2[0] - q1[0]) * u, Y = q1[1] + (q2[1] - q1[1]) * u;
          g.globalAlpha = 0.55; g.fillRect(x + (X - x) * 0.5 - 3, y + (Y - y) * 0.5 - 3, 6, 6);
        }
        g.globalAlpha = 1;
      }
    };
    const lit = shop ? b.neon : '#ffd890';
    if (cy < b.y) side(a, c, C, A, wallB, lit);
    if (cy > b.y + b.h) side(e, d, D, C, wallB, lit);
    if (cx < b.x) side(a, e, E, A, wallA, lit);
    if (cx > b.x + b.w) side(c, d, D, C, wallA, lit);
    const rx = A[0], ry = A[1], rw = C[0] - A[0], rh = E[1] - A[1];
    if (shop) {
      g.fillStyle = ROOF[b.tone]; g.fillRect(rx, ry, rw, rh);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(rx + 8, ry + 8, rw - 16, rh - 16);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(rx + rw - 34, ry + 12, 20, 16); g.fillRect(rx + 14, ry + rh - 28, 14, 14);
      g.strokeStyle = b.neon; g.globalAlpha = 0.25; g.lineWidth = 10; g.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
      g.globalAlpha = 1; g.lineWidth = 3; g.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
      const fs = Math.min(30, (rw - 16) / (b.name.length * 0.52));
      g.font = `italic 800 ${fs}px ${COND}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const flick = (this.prefs.flash ?? 0.7) > 0 && hash(b.x | 0, Math.floor(this.t * 3)) < 0.04 ? 0.4 : 1;
      g.globalAlpha = 0.5 * flick; g.strokeStyle = b.neon; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeText(b.name, rx + rw / 2, ry + rh / 2);
      g.globalAlpha = flick; g.fillStyle = '#fff'; g.fillText(b.name, rx + rw / 2, ry + rh / 2); g.globalAlpha = 1;
    } else {
      const col = HOME[b.tone];
      g.fillStyle = col; g.fillRect(rx, ry, rw, rh);
      g.fillStyle = 'rgba(20,10,50,.45)'; g.fillRect(rx, ry + rh / 2, rw, rh / 2);
      g.fillStyle = 'rgba(20,10,50,.2)'; g.fillRect(rx, ry, rw, rh / 2);
      g.strokeStyle = 'rgba(255,220,255,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(rx + 6, ry + rh / 2); g.lineTo(rx + rw - 6, ry + rh / 2); g.stroke();
    }
  }
  palm(g, pm, cx, cy) {
    const sp = sprite('palm', 96, 96, q => {
      q.translate(48, 48);
      for (let i = 0; i < 7; i++) {
        q.rotate(TAU / 7 + 0.2);
        q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(22, -14, 44, 0); q.quadraticCurveTo(22, 10, 0, 0);
        q.fillStyle = i % 2 ? '#1f8a78' : '#27a88a'; q.fill();
        q.strokeStyle = 'rgba(255,120,200,.5)'; q.lineWidth = 1.5; q.beginPath(); q.moveTo(4, 0); q.lineTo(40, 0); q.stroke();
      }
      circ(q, 0, 0, 5, '#3a2a40');
    }, 2);
    const x = pm.x + (pm.x - cx) * 0.08, y = pm.y + (pm.y - cy) * 0.08, r = 40 * pm.s;
    ell(g, pm.x + 14, pm.y + 16, r * 0.8, r * 0.7, 'rgba(5,0,15,.3)');
    g.strokeStyle = '#6a4a5a'; g.lineWidth = 6; g.beginPath(); g.moveTo(pm.x, pm.y); g.lineTo(x, y); g.stroke();
    g.drawImage(sp.c, x - r, y - r, r * 2, r * 2);
  }

  star(g, x, y, r, fill, stroke) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.lineJoin = 'round';
    g.strokeStyle = '#12061f'; g.lineWidth = r * 0.4; g.stroke();
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); }
  }
  text(g, s, x, y, size, col, align = 'left', stroke = 5) {
    g.font = `italic 800 ${size}px ${COND}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (stroke) { g.strokeStyle = '#12061f'; g.lineWidth = stroke; g.strokeText(s, x, y); }
    g.fillStyle = col; g.fillText(s, x, y);
  }
  hud(g) {
    const ch = this.ch, { w, h } = this;
    const narrow = w < 700;
    const u = narrow ? clamp(w / 560, 0.62, 1) : clamp(Math.min(w / 1280, h / 720), 0.62, 1.5);
    const pad = narrow ? 12 : 18 * u + 6;
    // wanted stars, top right
    const R = narrow ? 12 : 17 * u, sx = w - pad - R, sy = narrow ? 150 : pad + R + 6;
    this.text(g, 'WANTED LEVEL', sx + R, sy - 6 * u, narrow ? 15 : 15 * u + 3, '#ff9ad0', 'right', 4);
    for (let i = 0; i < 5; i++) {
      const k = 4 - i, on = k < ch.stars, x = sx - i * R * 2.25, y = sy + 22 * u;
      const pulse = on && this.banner && k === ch.stars - 1 ? 1 + Math.sin(this.t * 20) * 0.2 : 1;
      this.star(g, x, y, R * pulse, on ? '#ffd21f' : 'rgba(60,40,90,.8)', on ? '#fff3b0' : 'rgba(255,255,255,.35)');
      if (k === ch.stars && ch.heat > 0) { g.save(); g.beginPath(); g.rect(x - R, y + R - ch.heat * R * 2, R * 2, R * 2); g.clip(); this.star(g, x, y, R, 'rgba(255,210,31,.45)'); g.restore(); }
    }
    // timer
    const secs = Math.ceil(ch.left), tm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    this.text(g, tm, sx + R, sy + 66 * u, 44 * u, secs <= 10 ? (Math.floor(this.t * 4) % 2 ? '#ff4d6a' : '#fff') : '#fff', 'right', 7);
    this.text(g, `BOUNTY $${(800 + ch.stars * 300).toLocaleString()}`, sx + R, sy + 102 * u, 24 * u, '#7dffa8', 'right', 5);

    // bust meter, top centre
    const bw = narrow ? w - pad * 2 - 12 : Math.min(w * 0.36, 460 * u), bx = w / 2 - bw / 2, by = narrow ? 66 : pad + 4;
    this.text(g, `${this.suspect.alias.toUpperCase()}`, bx, by + 10 * u, narrow ? 24 : 26 * u + 2, this.suspect.car, 'left', 6);
    this.text(g, ch.close ? 'BUSTING\u2026' : 'GET ON THEIR TAIL', bx + bw, by + 12 * u, narrow ? 17 : 18 * u + 2, ch.close ? '#3dffa8' : '#fff', 'right', 5);
    const yb = by + (narrow ? 28 : 28 * u + 2), hb = narrow ? 20 : 20 * u + 2;
    g.save(); g.transform(1, 0, -0.25, 1, (yb * 0.25), 0);
    g.fillStyle = 'rgba(18,6,31,.85)'; g.fillRect(bx - 4, yb - 4, bw + 8, hb + 8);
    const gr = g.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#29e7ff'); gr.addColorStop(1, '#3dffa8');
    g.fillStyle = gr; g.fillRect(bx, yb, bw * ch.bust, hb);
    g.fillStyle = 'rgba(18,6,31,.6)'; for (let i = 1; i < 10; i++) g.fillRect(bx + (bw * i) / 10 - 1.5, yb, 3, hb);
    g.restore();
    this.text(g, `BUST ${Math.floor(ch.bust * 100)}%`, bx + bw / 2, yb + hb / 2 + 1, 17 * u + 2, '#fff', 'center', 4);

    // minimap
    const touch = this.touch;
    const M = narrow ? 104 : (touch ? 150 : 190) * u;
    const mx = pad + 4, my = narrow ? 136 : touch ? 76 : h - M - pad;
    const mmx = mx + M / 2, mmy = my + M / 2;
    g.save();
    circ(g, mmx, mmy, M / 2 + 4, '#12061f');
    circ(g, mmx, mmy, M / 2); g.clip();
    g.fillStyle = '#1a1030'; g.fillRect(mx, my, M, M);
    const B = ch.town.bounds, view = 1500, k = M / view;
    g.translate(mmx, mmy);
    g.drawImage(this.mini, (B.x0 - ch.p.x) * k, (B.y0 - ch.p.y) * k, (256 / this.mk) * k, (256 / this.mk) * k);
    if (this.path.length > 1 && ch.state === 'run') {
      g.strokeStyle = '#ff3fa4'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 0);
      for (let i = 1; i < this.path.length; i++) g.lineTo((this.path[i][0] - ch.p.x) * k, (this.path[i][1] - ch.p.y) * k);
      g.stroke();
    }
    for (const q of ch.pickups) if (q.t <= 0) circ(g, (q.x - ch.p.x) * k, (q.y - ch.p.y) * k, 3, '#29e7ff');
    g.restore();
    let dx = (ch.s.x - ch.p.x) * k, dy = (ch.s.y - ch.p.y) * k; const dl = Math.hypot(dx, dy), lim = M / 2 - 8;
    if (dl > lim) { dx *= lim / dl; dy *= lim / dl; }
    circ(g, mmx + dx, mmy + dy, 8 + Math.sin(this.t * 8) * 1.5, '#12061f'); circ(g, mmx + dx, mmy + dy, 6, Math.floor(this.t * 5) % 2 ? '#ff3fa4' : '#fff');
    g.save(); g.translate(mmx, mmy); g.rotate(ch.p.a); poly(g, [[10, 0], [-7, -7], [-3, 0], [-7, 7]], '#fff', '#12061f', 2); g.restore();
    g.strokeStyle = '#ff3fa4'; g.lineWidth = 3; circ(g, mmx, mmy, M / 2 + 2); g.stroke();
    circ(g, mmx, my, 10, '#12061f'); this.text(g, 'N', mmx, my + 1, 14, '#fff', 'center', 0);

    // speed + boost
    if (!touch) {
      const rx = w - pad, ry = h - pad;
      const kmh = Math.round(Math.abs(ch.p.speed) * 0.36);
      this.text(g, 'KM/H', rx, ry - 44 * u, 20 * u, '#ff9ad0', 'right', 4);
      this.text(g, String(kmh), rx - 52 * u, ry - 54 * u, 54 * u, '#fff', 'right', 7);
      const ww = 200 * u;
      g.fillStyle = 'rgba(18,6,31,.85)'; g.fillRect(rx - ww - 3, ry - 16 * u - 3, ww + 6, 14 * u + 6);
      g.fillStyle = ch.boosting ? '#eaffff' : '#29e7ff'; g.fillRect(rx - ww, ry - 16 * u, ww * ch.boost, 14 * u);
      this.text(g, 'BOOST', rx - ww - 10, ry - 9 * u, 20 * u, '#29e7ff', 'right', 4);
    }
    // objective line
    if (ch.state === 'run' && !touch && ch.time < 9 && !this.noHint) {
      g.globalAlpha = clamp(9 - ch.time, 0, 1);
      const msg = [['Ram ', '#fff'], [this.suspect.alias, '#ff5fae'], [' or sit on their tail to fill the ', '#fff'], ['BUST', '#3dffa8'], [' meter.', '#fff']];
      const fs = 26 * u; g.font = `italic 800 ${fs}px ${COND}`;
      let tw = msg.reduce((a, [s]) => a + g.measureText(s).width, 0), x = w / 2 - tw / 2;
      const y = h - pad - (narrow ? 120 : 20) * u;
      g.fillStyle = 'rgba(18,6,31,.6)'; g.fillRect(x - 14, y - fs * 0.75, tw + 28, fs * 1.5);
      for (const [s, c] of msg) { this.text(g, s, x, y, fs, c, 'left', 4); x += g.measureText(s).width; }
      g.globalAlpha = 1;
    }
    if (ch.away > 1 && ch.state === 'run') this.text(g, `LOSING THEM! ${Math.ceil(K.escapeSec - ch.away)}`, w / 2, h * (narrow ? 0.62 : 0.3), 40 * u + 6, '#ff4d6a', 'center', 7);
    if (this.banner && ch.state === 'run') {
      const b = this.banner, a = clamp(Math.min(b.t * 6, (2.4 - b.t) * 4), 0, 1), sc = 1 + Math.max(0, 0.15 - b.t) * 3;
      const big = Math.min(narrow ? 44 : 58 * u + 6, (w * 1.7) / b.text.length), small = narrow ? 18 : 23 * u + 3;
      g.save(); g.globalAlpha = a; g.translate(w / 2, narrow ? h * 0.4 : h * 0.27); g.scale(sc, sc);
      const bh = big + small * 2.6, gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      gr.addColorStop(0, 'rgba(18,6,31,0)'); gr.addColorStop(0.25, 'rgba(18,6,31,.8)'); gr.addColorStop(0.75, 'rgba(18,6,31,.8)'); gr.addColorStop(1, 'rgba(18,6,31,0)');
      g.fillStyle = gr; g.fillRect(-w / 2, -big * 0.75, w, bh);
      this.text(g, b.text, 0, 0, big, b.col, 'center', 8);
      if (b.sub) { g.font = `italic 800 ${small}px ${COND}`; const fit = Math.min(1, (w - 30) / g.measureText(b.sub).width); this.text(g, b.sub, 0, big * 0.6 + small * 0.6, small * fit, '#fff', 'center', 5); }
      g.restore();
    }
  }
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
