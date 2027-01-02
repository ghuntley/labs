// Telescopes, triage, a table of samples and a web of leads.
import { Scene, V3, THREE } from '../view.js';
import { Props, pbrSets, grid, globe, star, gate, holo, COLD, TEAL, VIOLET, RED } from '../gfx/kit.js';
import { room, roomCam, clutter } from './common.js';
import { portrait } from './trade.js';
import { lathe, hand } from '../gfx/shapes.js';
import { clamp, damp, rng, lerp } from '../util.js';

const K = 100, GREEN = [0.5, 2.6, 1.1], GOLD = [3, 2, 0.6];
const ring = (fx, x, y, z, r, c, a = 1, w = 0.04) => fx.flat(x, y, z, r / 0.9, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, a, 10, w, 0, 0, 1);

async function scope(sc) {
  const S = sc.S; await Promise.all([S.setLook('holo', { sky: 1.2, stars: 1.2 }), S.need(['gate', 'sat'])]);
  const g = grid(S, 500, 25, [0.2, 0.5, 0.9], 0.4); g.rotation.x = Math.PI / 2; g.position.z = -20;
  const r = rng(8); sc.stars = Array.from({ length: 120 }, () => [r.range(-260, 260), r.range(-160, 160), r.range(1, 4), r() * 6]);
  sc.dof = 0;
}
function drawScope(sc, w = 1, h = 0.8) {
  const fx = sc.fx; for (const [x, y, s, p] of sc.stars) fx.sprite(x, y, -30, s, 0.8, 0.9, 1.2, 0.6 + 0.3 * Math.sin(sc.t * 2 + p));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = sx * w * K, y = sy * h * K; fx.beam(x, y, 0, x - sx * 20, y, 0, 1.5, COLD, 0.6); fx.beam(x, y, 0, x, y - sy * 20, 0, 1.5, COLD, 0.6); }
}

const PATIENTS = ['man', 'woman', 'man2', 'woman2', 'local', 'tech', 'suit', 'nurse'];
export class SortScene extends Scene {
  async load() {
    const S = this.S, m = this.m; this.clinic = m.def.look === 'clinic'; this.gone = [];
    if (!this.clinic) return scope(this);
    await room(this, 'clinic', { blur: 2.5, gain: 0.5, sun: [-0.4, 0.7, 0.6], sunCol: [2.2, 2.2, 2.2], key: [0.16, 0.17, 0.2, 0.8] });
    const X = await pbrSets('steel');
    this.faces = await Promise.all([...PATIENTS, 'dixie'].map(f => portrait(S, f, 0.5)));
    this.card = new Props(S, 'box', { col: [0.05, 0.08, 0.12], rough: 0.25, metal: 0.2, edge: 0.6, bevel: 0.02, wear: 0.1 }, 12);
    this.case = new Props(S, 'box', { set: X.steel, texK: 0.3, col: [0.7, 0.75, 0.8], rough: 0.4, metal: 0.4, bevel: 0.015, k: 0.8, wear: 0.2 }, 60);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0, bevel: 0.005 }, 120);
    const skin = { col: [0.72, 0.47, 0.37], rough: 0.45, sss: [1, 0.35, 0.2], sssK: 1.5, wear: 0 };
    this.hands = [new Props(S, hand('handR', 1), skin, 8), new Props(S, hand('handL', -1), skin, 8)];
    this.cuff = new Props(S, lathe('cuff', [[0, -0.5], [0.95, -0.5], [1, -0.4], [1, 0.4], [0.95, 0.5], [0, 0.5]], 20), { col: [1, 1, 1], rough: 0.85, sss: [1, 0.9, 0.8], sssK: 0.3 }, 12);
    this.spot = new Props(S, 'ball', { col: [0.6, 0.1, 0.1], rough: 0.3, wear: 0 }, 24);
    this.focus = V3(); this.focusR = 5; this.k = 3; this.dof = 0;
  }
  at(c) { return this.clinic ? V3(c.x * 2.6, Math.round(c.y * 2) * 1.12, 0) : V3(c.x * K * 1.3, c.y * K, 0); }
  place(k) { const p = this.at(k); if (this.clinic) p.y += 0.45; return p; }
  update(dt) {
    if (this.clinic) roomCam(this, 7.4, 3.8, 0); else this.front(300, 190, 36);
    for (const g of this.gone) g.t += dt; this.gone = this.gone.filter(g => g.t < 0.6);
  }
  handle(e) {
    if (e.type !== 'sorted') return; const p = this.at(e.c), s = this.clinic ? 0.03 : 1, c = e.ok ? GREEN : RED;
    this.fx.ring(p.x, p.y, 2 * s, 8 * s, 40 * s, 0.5, ...c); if (e.ok) this.fx.sparks(p.x, p.y, 0, 14, 60 * s, 2, 4, 2, 0, 0, 0, 0.5, 0.8 * s); else this.v.hurt(0.3);
    this.gone.push({ c: e.c, t: 0, ok: e.ok });
  }
  draw() {
    const m = this.m, fx = this.fx, t = this.t;
    if (this.clinic) {
      for (const f of this.faces) f.visible = false;
      // a wall of monitors on rails
      for (let i = -1; i <= 1; i++) { this.case.put(0, i * 1.12 - 0.56, -0.12, 7.2, 0.04, 0.06, 0, 0, 0, [0.5, 0.55, 0.6]); for (let j = 0; j < 14; j++) this.lit.put(-3.2 + j * 0.5, i * 1.12 - 0.56, -0.085, 0.12, 0.015, 0.01, 0, 0, 0, [0.3, 0.6, 1], 0.3 + 0.7 * Math.max(0, Math.sin(t * 3 - j * 0.6))); }
      for (const x of [-3.65, 3.65]) this.case.put(x, 0, -0.14, 0.08, 3.6, 0.1);
      this.case.put(3.45, 0, -0.05, 0.1, 3.5, 0.08); this.lit.put(3.45, 0, 0, 0.04, 3.4, 0.02, 0, 0, 0, [1, 0.15, 0.1], 1.2 + 0.5 * Math.sin(t * 4));
      m.list.forEach((c, k) => {
        const p = this.at(c), L = c.kind.look, fin = c.kind === m.def.final, F = this.faces[fin ? 8 : c.i % 8], s = k ? 0.95 : 1.15, tone = [[1, 1, 1], [0.6, 0.45, 0.4], [1.1, 1.05, 1]][c.i % 3];
        const edge = L === 'urgent' ? [1, 0.2, 0.15] : k ? [0.3, 0.5, 0.8] : [1, 0.75, 0.3];
        this.case.put(p.x, p.y, -0.02, 1.6 * s, 0.9 * s, 0.06); this.card.put(p.x, p.y, 0, 1.5 * s, 0.8 * s, 0.06, 0, 0, 0, k ? [0.7, 0.7, 0.7] : [1.3, 1.2, 1]);
        this.lit.put(p.x, p.y + 0.42 * s, 0.02, 1.5 * s, 0.02, 0.02, 0, 0, 0, edge, k ? 0.4 : 1.4);
        this.card.put(p.x + 0.3 * s, p.y + 0.02, 0.03, 0.8 * s, 0.68 * s, 0.02, 0, 0, 0, [1.3, 1.7, 2.2], 0.15);
        F.visible = true; F.position.set(p.x - 0.42 * s, p.y, 0.05); F.scale.setScalar(1.4 * s); F.u.uGlow.value.setRGB(...(L === 'urgent' ? [1, 0.2, 0.2] : [0.3, 0.6, 1])); F.u.uF.value.y = k ? 0.4 : 0;
        // two forearms, the patient's left on the viewer's right
        for (const side of [-1, 1]) {
          const x = p.x + 0.3 * s + side * 0.19 * s, y = p.y - 0.03 * s, q = 0.95 * s;
          this.hands[side < 0 ? 0 : 1].put(x, y, 0.1, q, q * 0.95, 0.6, 0, 0, -side * 0.06, tone);
          this.cuff.put(x - side * 0.012, y - 0.23 * s, 0.1, 0.085 * s, 0.1 * s, 0.05, 0, 0, 0, [[0.2, 0.35, 0.5], [0.45, 0.2, 0.2], [0.3, 0.4, 0.3]][c.i % 3]);
          if (L === 'mark' && side === 1) { this.spot.put(x, y - 0.08 * s, 0.14, 0.035 * s, 0.035 * s, 0.01, 0, 0, 0, [0.8, 0.4, 1.2], 1.5); fx.sprite(x, y - 0.08 * s, 0.16, 0.15, 1.5, 0.3, 1.5, 0.6 + 0.4 * Math.sin(t * 5)); }
          if (L === 'urgent' && side === -1 && c.kind.text.includes('cut')) this.spot.put(x, y + 0.1 * s, 0.14, 0.06 * s, 0.015, 0.01, 0, 0, 0.5);
        }
        if (L === 'urgent') { let px = p.x - 0.7 * s, py = p.y - 0.3 * s; for (let i = 1; i <= 16; i++) { const x = p.x - 0.7 * s + i / 16 * 1.4 * s, ph = (i + Math.floor(t * 12)) % 8, y = p.y - 0.3 * s + (ph === 3 ? 0.12 : ph === 4 ? -0.06 : 0); fx.beam(px, py, 0.16, x, y, 0.16, 0.03, RED, 1); px = x; py = y; } }
        if (L === 'calm') fx.beam(p.x - 0.7 * s, p.y - 0.33 * s, 0.16, p.x + 0.7 * s, p.y - 0.33 * s, 0.16, 0.02, GREEN, 0.6);
      });
      return;
    }
    drawScope(this, 1.4, 0.85);
    const sw = ((t * 0.3) % 1) * 280 - 140; fx.beam(sw, -85, -10, sw, 85, -10, 3, COLD, 0.15);
    for (const c of m.list) {
      const p = this.at(c), L = c.kind.look, a = (c.seed - 0.5) * 0.8, dx = Math.cos(a), dy = Math.sin(a);
      if (L === 'streak') { fx.streak(p.x, p.y, 0, dx, dy, 0, 30, 5, 2, 2.1, 2.4); for (let i = -6; i < 6; i++) fx.sprite(p.x + dx * i * 8, p.y + dy * i * 8, -1, 2.5, 0.3, 0.8, 1.5); }
      else if (L === 'new') for (let i = 0; i < 4; i++) fx.sprite(p.x - dx * i * 7, p.y - dy * i * 7, 0, 12 - i * 2, 3, 2.2, 1.2, 1 - i * 0.2);
      else if (L === 'glitch') { if (Math.sin(t * 20 + c.seed * 9) > -0.3) { fx.sprite(p.x, p.y, 0, 12, 3, 3, 3, 1, 6, t); fx.streak(p.x + 3, p.y, 0, 1, 0, 0, 14, 1.5, 2, 0.5, 2); } }
      else if (L === 'sat') { for (let i = 0; i < 12; i++) if ((i + Math.floor(t * 8)) % 2) fx.sprite(p.x - dx * i * 6, p.y - dy * i * 6, 0, 4, 1.5, 1.5, 1.5); this.S.ship('sat', p.x, p.y, 0, 8, t, 0.5); }
      else if (L === 'ring') { gate(this.S, p.x, p.y, 0, 16, 0.3, 0.8); fx.sprite(p.x, p.y, -5, 40, 0.3, 0.6, 1.5); }
    }
  }
}

export class TrackScene extends Scene {
  async load() {
    await scope(this); const S = this.S;
    this.sun = star(S); this.sun.scale.setScalar(8); this.sun.position.set(90, -60, -40);
    this.worlds = await Promise.all(['giant', 'giant', 'earth'].map((k, i) => globe(S, k, { r: [7, 6, 3][i], lit: [1, -0.5, 0.5] })));
    this.worlds.forEach((w, i) => w.position.set(90 - [120, 80, 35][i], -60 + [50, 60, 15][i], -40));
  }
  aim(sx, sy) { const a = this.aimFront(sx, sy, K); return a && { x: clamp(a.x, -1, 1), y: clamp(a.y, -1, 1) }; }
  update() { this.front(240, 210, 36); }
  handle(e) {
    if (e.type === 'found') { this.fx.ring(e.x * K, e.y * K, 0, 5, 50, 0.8, ...GREEN); this.fx.flash(e.x * K, e.y * K, 0, 40, 1, 2, 4, 0.5, 6); }
    if (e.type === 'nofind') { this.fx.ring(e.x * K, e.y * K, 0, 20, 5, 0.5, ...RED); this.v.shake(0.1); }
  }
  draw() {
    const m = this.m, fx = this.fx, t = this.t; drawScope(this, 1.1, 0.95);
    fx.sprite(90, -60, -40, 50, 1, 0.7, 0.4); for (const r of [130, 100, 38]) ring(fx, 90, -60, -40, r, [0.3, 0.5, 0.9], 0.5, 0.006);
    const F = m.fixes;
    F.forEach(([x, y], i) => {
      if (i) fx.beam(F[i - 1][0] * K, F[i - 1][1] * K, 0, x * K, y * K, 0, 1.5, COLD, 0.5, i);
      ring(fx, x * K, y * K, 0, 5, COLD, 0.5 + 0.5 * i / F.length, 0.12); fx.sprite(x * K, y * K, 0, 8, 0.6, 1.2, 2.4);
    });
    const [lx, ly] = F[F.length - 1]; gate(this.S, lx * K, ly * K, 2, 9, 0.4 + Math.sin(t) * 0.2, 0.8);
    // a faint guide along the last heading
    const [px, py] = F[F.length - 2]; for (let i = 1; i < 8; i++) { const u = i / 7; fx.sprite((lx + (lx - px) * u) * K, (ly + (ly - py) * u) * K, 0, 3, 0.6, 1, 1.8, 0.6 * (1 - u * 0.6)); }
    if (m.tries > 1 && m.hint && m.guess) { const l = Math.hypot(...m.hint); fx.beam(m.guess[0] * K, m.guess[1] * K, 0, (m.guess[0] + m.hint[0] / l * 0.15) * K, (m.guess[1] + m.hint[1] / l * 0.15) * K, 0, 2, RED, 0.8); }
    const x = m.cx * K, y = m.cy * K, r = m.tol * K;
    ring(fx, x, y, 1, r, GOLD, 1, 0.05); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fx.beam(x + a * r * 0.6, y + b * r * 0.6, 1, x + a * r * 1.4, y + b * r * 1.4, 1, 1.5, GOLD, 0.8);
  }
}

const FILL = [[0.1, 0.08, 0.06], [0.9, 0.6, 0.1], [0.5, 0.2, 0.05], [0.2, 0.1, 0.05], [0.45, 0.15, 0.02]];
export class SearchScene extends Scene {
  async load() {
    const S = this.S, m = this.m; await room(this, m.def.set, { blur: 3, gain: 0.7, sun: [-0.5, 0.8, 0.4], sunCol: [2.6, 2.5, 2.4], key: [0.15, 0.15, 0.17, 0.8] });
    const X = await pbrSets('plate', 'steel'); this.k = 5; await S.need(['crate']);
    this.top = new Props(S, 'box', { set: X.steel, col: [0.75, 0.8, 0.85], metal: 0.5, rough: 0.45, k: 0.35, bevel: 0.06, seams: 1, wear: 0.6 }, 8);
    this.floor = new Props(S, 'box', { set: X.plate, col: [0.5, 0.5, 0.52], metal: 0.5, rough: 0.5, k: 0.5, bevel: 0.05, wear: 0.7 }, 2);
    this.cup = new Props(S, lathe('paper', [[0, -0.5], [0.68, -0.5], [0.7, -0.47], [0.98, 0.44], [1.04, 0.47], [1.03, 0.52], [0.96, 0.52], [0.9, 0.3], [0, 0.3]], 20), { col: [0.85, 0.83, 0.78], rough: 0.7, sss: [1, 0.8, 0.6], sssK: 0.5, wear: 0.1 }, 220);
    this.fill = new Props(S, 'ball', { col: [1, 1, 1], rough: 0.3, sss: [1, 0.7, 0.4], sssK: 0.6, wear: 0 }, 220);
    this.wand = new Props(S, 'ring', { col: [0.7, 0.75, 0.8], metal: 1, rough: 0.25 }, 4);
    this.box = new Props(S, 'box', { set: X.steel, col: [0.9, 0.95, 1], metal: 0.7, rough: 0.35, bevel: 0.04, k: 1 }, 30);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0 }, 40);
    const r = rng(21), pal = [[0.7, 0.1, 0.05], [0.8, 0.7, 0.2], [0.3, 0.5, 0.1], [0.9, 0.9, 0.85], [0.4, 0.2, 0.1], [0.9, 0.4, 0.1], [0.3, 0.1, 0.3], [0.6, 0.5, 0.3]];
    this.cups = []; for (let i = 0; i < 16; i++) for (let j = 0; j < 12; j++) this.cups.push({ x: (i - 7.5) / 8, y: (j - 5.5) / 6.5, c: r.pick(pal), up: 0 });
    for (const it of m.items) { const c = this.cups.reduce((a, b) => (Math.hypot(b.x - it.x, b.y - it.y) < Math.hypot(a.x - it.x, a.y - it.y) ? b : a)); c.it = it; c.c = FILL[it.i % 5]; }
    this.bits = clutter(16, 4, -11, 11, -9, 6, 0.8, 2);
    this.focus = V3(); this.focusR = 8; this.dof = 0.25;
  }
  aim(sx, sy) { const a = this.aimGround(sx, sy, this.k, 0.4); return a && { x: clamp(a.x, -1, 1), y: clamp(a.y, -1, 1) }; }
  update() { roomCam(this, 11.5, 9.5, 0.95, 0, 0, 0.3); }
  handle(e) {
    const k = this.k, n = { x: 0, y: 1, z: 0 };
    if (e.type === 'found') { this.fx.ring(e.x * k, 0.6, -e.y * k, 0.3, 3, 0.8, ...GOLD, n); this.fx.sparks(e.x * k, 0.8, -e.y * k, 30, 5, 4, 3, 1, 0, 3, 0, 0.8, 0.06); }
    if (e.type === 'nofind') this.fx.ring(e.x * k, 0.6, -e.y * k, 1, 0.2, 0.4, ...RED, n);
  }
  draw(dt) {
    const m = this.m, fx = this.fx, k = this.k, t = this.t;
    this.top.put(0, -0.15, 0, 11.5, 0.3, 10.5); this.floor.put(0, -3, 0, 40, 0.3, 40);
    for (const s of [-1, 1]) { this.box.put(s * 5.75, 0.02, 0, 0.2, 0.2, 10.7); this.box.put(0, 0.02, s * 5.25, 11.7, 0.2, 0.2); this.lit.put(0, -0.15, s * 5.27, 10, 0.06, 0.04, 0, 0, 0, [0.2, 0.9, 0.8], 1.2); this.lit.put(s * 5.77, -0.15, 0, 0.04, 0.06, 9, 0, 0, 0, [0.2, 0.9, 0.8], 1.2); }
    for (const b of this.bits) if (Math.abs(b.x) > 7.5 || b.z < -7) this.S.ship('crate', b.x * 1.15, -2.85 + b.s * 0.5, b.z - 1, b.s * 0.9, b.a, 0, 0, { livery: b.k < 0.5 ? 'tramp' : 'old' });
    for (const c of this.cups) {
      const got = c.it?.got; c.up = damp(c.up, got ? 1 : 0, 5, dt);
      const d = Math.hypot(c.x - m.cx, c.y - m.cy), near = Math.max(0, 1 - d / 0.25), x = c.x * k, z = -c.y * k, y = 0.22 + c.up * (1 + Math.sin(t * 2) * 0.1) + near * 0.05;
      this.cup.put(x, y, z, 0.21, 0.42, 0.21, 0, 0, 0, [1, 1, 1], near * 0.2 + c.up * 0.3);
      this.fill.put(x, y + 0.15, z, 0.195, 0.05, 0.195, 0, 0, 0, c.c, c.up * 0.8);
      if (got) { fx.sprite(x, y + 0.3, z, 1, 1.2, 0.8, 0.3); fx.beam(x, 0, z, x, y, z, 0.15, GOLD, 0.5); }
    }
    for (const [x, y, s] of m.probes) fx.flat(x * k, 0.5, -y * k, 0.5, 0.5 + s * 2, 0.3 + s, 1.5 - s, 0.6, 10, 0.1);
    const x = m.cx * k, z = -m.cy * k, s = m.sig, c = [lerp(0.3, 3, s), lerp(1.2, 2.2, s), lerp(3, 0.4, s)], r = m.tol * k;
    this.wand.put(x, 1.3, z, 0.5, 0.5, 0.5); this.wand.put(x, 1.3, z, 0.36, 0.3, 0.36, t * 2, 0.6, 0, [0.5, 1, 1], 0.6);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + t; this.box.put(x + Math.cos(a) * 0.6, 1.3, z + Math.sin(a) * 0.6, 0.3, 0.14, 0.18, -a); this.lit.put(x + Math.cos(a) * 0.6, 1.38, z + Math.sin(a) * 0.6, 0.16, 0.03, 0.06, -a, 0, 0, [c[0] / 3, c[1] / 3, c[2] / 3], 2); }
    fx.flat(x, 0.55, z, r / 0.9, ...c, 1, 10, 0.06); fx.flat(x, 0.55, z, r, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.8, 11);
    const u = (t * (1 + s * 3)) % 1; fx.flat(x, 0.56, z, r * (0.3 + u * 1.5), ...c, (1 - u) * (0.3 + s), 10, 0.05);
    fx.beam(x, 1.3, z, x, 0.5, z, 0.4, c, 0.4); fx.addLight(x, 1.5, z, c[0] * 2, c[1] * 2, c[2] * 2, 5);
  }
}

export class LeadsScene extends Scene {
  async load() {
    const S = this.S; await S.setLook('holo', { sky: 0.4, stars: 0.4 });
    this.gem = new Props(S, 'gem', { col: [1, 1, 1], rough: 0.15, metal: 0.4, sss: [0.5, 0.8, 1], sssK: 1.2, wear: 0 }, 20);
    this.shell = new Props(S, 'hoop', { col: [0.6, 0.7, 0.9], metal: 1, rough: 0.3 }, 40);
    const r = rng(12); this.dust = Array.from({ length: 160 }, () => V3(r.range(-300, 300), r.range(-180, 180), r.range(-400, -40)));
    this.core = holo(S, new THREE.IcosahedronGeometry(60, 2), [0.2, 0.5, 1], 0.5); this.core.position.z = -200;
    this.dof = 0.3; this.g = this.m.L.map(() => 0);
  }
  at(l) { return V3(l.x * 140, -l.y * 110, ((l.i * 7) % 5 - 2) * 8); }
  place(k) { const p = this.at(this.m.L[k.id]); p.z += 12; return p; }
  update(dt) { const D = this.fit(300, 230, 40), a = Math.sin(this.t * 0.15) * 0.08 * this.v.opts.motion; this.cam(Math.sin(a) * D, 0, Math.cos(a) * D, 0, 0, 0, 40); this.m.L.forEach((l, i) => { this.g[i] = damp(this.g[i], l.open ? 1 : this.m.seen(l) ? 0.6 : 0.15, 4, dt); }); this.core.rotation.y = this.t * 0.1; }
  handle(e) { if (e.type === 'lead') { const p = this.at(this.m.L[e.i]), c = e.kind === 'dud' ? RED : e.kind === 'key' ? GOLD : TEAL; this.fx.ring(p.x, p.y, p.z, 8, e.kind === 'key' ? 200 : 60, 0.9, ...c); this.fx.sparks(p.x, p.y, p.z, 30, 80, ...c, 0, 0, 0, 0.8, 1); if (e.kind === 'key') this.v.flash(0.3); } }
  draw() {
    const m = this.m, fx = this.fx, t = this.t;
    this.dust.forEach((d, i) => { fx.sprite(d.x, d.y, d.z, 3, 0.3, 0.6, 1.2, 0.5); const o = this.dust[(i + 1) % 160]; if (d.distanceTo(o) < 90) fx.beam(d.x, d.y, d.z, o.x, o.y, o.z, 0.8, COLD, 0.12); });
    m.L.forEach((l, i) => {
      const p = this.at(l), g = this.g[i], seen = m.seen(l);
      for (const q of l.req) { const o = m.L[q], a = this.at(o); fx.beam(a.x, a.y, a.z, p.x, p.y, p.z, o.open ? 2.2 : 1, o.open ? TEAL : COLD, o.open ? 0.6 : 0.12, i); if (o.open && !l.open) { const u = (t * 0.7 + i * 0.3) % 1; fx.sprite(lerp(a.x, p.x, u), lerp(a.y, p.y, u), lerp(a.z, p.z, u), 7, 0.6, 3, 2.5); } }
      const c = l.open ? (l.kind === 'dud' ? [0.5, 0.2, 0.2] : l.kind === 'key' ? [1, 0.75, 0.2] : [0.2, 0.9, 0.7]) : l.kind === 'key' ? [1, 0.7, 0.2] : seen ? [0.3, 0.5, 1] : [0.2, 0.2, 0.3];
      const s = (6 + l.cost * 2) * (0.5 + g * 0.7) * (l.kind === 'key' ? 1.4 : 1);
      this.gem.put(p.x, p.y, p.z, s, s * 1.2, s, t * 0.6 + i, 0.3, 0, c, l.open ? 1 : seen ? 0.4 : 0.05);
      if (seen) { this.shell.put(p.x, p.y, p.z, s * 1.6, s * 1.6, s * 1.6, t + i, 1, 0, c, 0.5); fx.sprite(p.x, p.y, p.z - s, s * 4, c[0] * g, c[1] * g, c[2] * g); }
      if (i === m.sel) fx.addLight(p.x, p.y + 10, p.z + 30, c[0] * 8, c[1] * 8, c[2] * 8, 120);
    });
  }
}
