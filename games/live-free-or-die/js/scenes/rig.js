// Engineering benches: fitting out a ship, seating separator plates and laying conduits.
import { Scene, V3, THREE } from '../view.js';
import { Props, pbrSets, merge, cavern, COLD, TEAL } from '../gfx/kit.js';
import { room, roomCam, clutter } from './common.js';
import { damp, wrap, TAU } from '../util.js';

const UP = { x: 0, y: 1, z: 0 };
export const LINES = [[1, 0.35, 0.2], [1, 0.8, 0.2], [0.3, 0.9, 0.5], [0.3, 0.6, 1], [0.8, 0.4, 1]];

export class OutfitScene extends Scene {
  async load() {
    const S = this.S, m = this.m; this.fab = m.def.set === 'fabber';
    await S.need(['tub', 'fury', 'myrmidon', 'constitution', 'fabber', 'crate', 'missile', 'tug']);
    if (this.fab) await S.setLook('wolf', { sun: [-0.6, 0.6, 0.6], key: [0.16, 0.15, 0.18, 1.2], planet: { dir: [0.5, -0.6, -1], dist: 2.4, face: [100, 15] } });
    else await room(this, m.def.set, { blur: 2, gain: 0.8, sun: [-0.5, 0.8, 0.5], sunCol: [2.6, 2.5, 2.4], key: [0.15, 0.15, 0.17, 0.9], vol: [0.004, 60, 0.06, 0.004] });
    S.cam.near = 0.5; S.cam.far = 5000;
    const X = await pbrSets('plate', 'steel');
    this.pad = new Props(S, 'disc', { set: X.steel, col: [0.8, 0.8, 0.85], metal: 0.5, rough: 0.5, k: 3, wear: 0.7, seams: 1 }, 4);
    this.box = new Props(S, 'box', { set: X.plate, col: [0.8, 0.8, 0.85], metal: 0.6, rough: 0.45, seams: 2, wear: 0.5 }, 80);
    this.rod = new Props(S, 'cyl', { set: X.steel, col: [0.8, 0.8, 0.85], metal: 0.9, rough: 0.35 }, 60);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0 }, 60);
    this.bits = clutter(14, 6, -22, 22, -18, 6, 0.8, 1.8);
    this.focus = V3(); this.focusR = 14; this.dof = 0.3; this.pop = 0; this.yaw = 2.3; this.lift = 0; this.M = new THREE.Matrix4(); this.L = new THREE.Matrix4();
  }
  get model() { return this.fab ? (this.m.k ? 'constitution' : 'myrmidon') : this.m.k || this.m.met() >= 3 ? 'tub' : 'fury'; }
  slot(i) { const P = [[0, 1.5, -5], [4.5, 0.5, 1.5], [0, 0.5, 6.5], [-4, 1.5, -1]][i % 4]; return V3(...P).applyAxisAngle(V3(0, 1, 0), this.yaw).add(V3(0, 3 + this.lift, 0)); }
  marks() { return this.m.bp.slots.map((s, i) => { const p = this.slot(i); return { id: i, x: p.x, y: p.y + 1.5, z: p.z, icon: 'gear', tone: this.m.pickd[i] ? 'cool' : '', on: i === this.m.sel }; }); }
  update(dt) {
    this.pop = damp(this.pop, 0, 5, dt); this.yaw += dt * 0.15 * this.v.opts.motion; this.lift = damp(this.lift, this.m.state === 'won' ? 2 : 0, 2, dt);
    const yaw = this.v.orbit.yaw;
    if (this.fab) { const D = this.fit(30, 20, 40); this.cam(Math.sin(yaw) * D, D * 0.35 + 3, Math.cos(yaw) * D, 0, 2.5, 0, 40); } else roomCam(this, 30, 19, 0.3, yaw, 2.5);
  }
  handle(e) {
    if (e.type === 'fit') { const p = this.slot(e.i); this.pop = 1; this.fx.sparks(p.x, p.y, p.z, 30, 12, 6, 3.5, 1.5, 0, 4, 0, 0.6, 0.12); this.fx.flash(p.x, p.y, p.z, 5, 2, 3, 5, 0.2, 6); }
    if (e.type === 'approved') { this.fx.ring(0, 0.5, 0, 4, 20, 1, 0.6, 2.6, 1.2, UP); this.v.flash(0.15); }
  }
  // A part fixed to the ship's frame.
  part(P, x, y, z, sx, sy, sz, t, em = 0) { this.L.makeScale(sx, sy, sz).setPosition(x, y, z).premultiply(this.M); P.raw(this.L, t, em); }
  draw() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, y = 3 + this.lift + Math.sin(t * 1.5) * 0.1;
    if (this.fab) S.ship('fabber', -120, 30, -400, 160, 0.6);
    else { this.pad.put(0, -0.4, 0, 12, 0.8, 12); this.pad.put(0, -1, 0, 40, 0.4, 40); for (const b of this.bits) if (Math.hypot(b.x, b.z) > 14) S.ship('crate', b.x, b.s * 0.9 - 0.8, b.z, b.s * 1.8, b.a, 0, 0, { livery: b.k < 0.3 ? 'old' : 'navy' }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a) * 5, z = Math.sin(a) * 5; this.rod.put(x, 0.3, z, 0.8, 0.6, 0.8); this.lit.put(x, 0.62, z, 0.9, 0.06, 0.9, -a, 0, 0, [0.3, 0.6, 1], 1.5); fx.plume(x, 0.6, z, 0, 1, 0, 2.2, 0.8, 0.1, 0.25, 0.6, i); } }
    const liv = this.fab && m.k ? (m.pickd[3] ? 'rescue' : 'navy') : undefined;
    S.ship(this.model, 0, y, 0, 9, this.yaw, 0, 0, { flash: this.pop * 0.3, livery: liv, thrust: m.state === 'won' ? 1.2 : 0.2 });
    this.M.makeRotationY(this.yaw).setPosition(0, y, 0);
    m.pickd.forEach((c, i) => {
      if (!c) return; const k = 0.5 + c * 0.25, col = c > 1 ? [1.2, 0.7, 0.4] : [0.7, 0.8, 0.9];
      if (i === 0) this.part(this.box, 0, 1.2, -3.5, 1.4 * k, 0.7 * k, 3 * k, col);
      if (i === 1) for (const s of [-1, 1]) { this.part(this.box, s * 3.5, -0.6, -0.5, 0.7 * k, 0.7 * k, 4 * k, col); this.part(this.lit, s * 3.5, -0.6, -0.5 - 2 * k, 0.5 * k, 0.5 * k, 0.2, [0.4, 0.7, 1], 2); }
      if (i === 2) for (const s of [-1, 1]) { this.part(this.box, s * 2.2, 1.2, 4.5, 0.2, 1.4 * k, 3 * k, col); this.part(this.lit, s * 2.2, 1.2 + 0.7 * k, 4.5, 0.3, 0.15, 3 * k, [1, 0.5, 0.2], 1.5); }
      if (i === 3) this.part(this.lit, 0, 1.8, 1, 0.8, 0.25, 0.8, [0.3, 1, 0.6], 2);
    });
    const p = this.slot(m.sel); fx.sprite(p.x, p.y, p.z, 3, 0.4, 1, 2, 0.6 + 0.3 * Math.sin(t * 5)); fx.addLight(p.x, p.y + 4, p.z + 4, 3, 5, 9, 20);
    // one lamp per requirement around the pad
    const T = m.totals(), G = Object.keys(m.bp.need);
    G.forEach((g, i) => { const ok = m.ok(g, T[g]), a = Math.PI / 2 + (i - (G.length - 1) / 2) * 0.3; this.lit.put(Math.cos(a) * 11, 0.15, Math.sin(a) * 11, 2.4, 0.3, 0.8, -a + Math.PI / 2, 0, 0, ok ? [0.2, 1, 0.4] : [1, 0.2, 0.15], 1.6); });
    fx.flat(0, 0.1, 0, 12.5, 0.3, 0.7, 1.5, 0.6, 10, 0.01);
    if (this.fab) for (let i = 0; i < 3; i++) { const a = t * 0.4 + i * 2.1; S.ship('tug', Math.cos(a) * 14, 5 + i, Math.sin(a) * 14, 1.6, -a, 0, 0, { thrust: 0.6 }); }
  }
}

// A flat annulus with bevelled rims, facing +z.
function annulus(r0, r1, d) {
  const b = Math.min(d, r1 - r0) * 0.2, P = [[r0 + b, -d], [r1 - b, -d], [r1, -d + b], [r1, d - b], [r1 - b, d], [r0 + b, d], [r0, d - b], [r0, -d + b], [r0 + b, -d]];
  const g = new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 72).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); return merge([g]);
}
export class RingsScene extends Scene {
  async load() {
    const S = this.S; await room(this, this.m.def.set, { blur: 3, gain: 0.6, sun: [-0.5, 0.6, 0.7], sunCol: [2.8, 2.7, 2.6], key: [0.16, 0.16, 0.18, 0.9] });
    const X = await pbrSets('steel', 'plate');
    this.R = i => 4.4 - i * 0.75;
    this.rings = [0, 1, 2, 3, 4].map(i => new Props(S, annulus(this.R(i) - 0.33, this.R(i) + 0.33, 0.3), { set: i % 2 ? X.plate : X.steel, col: i % 2 ? [0.9, 0.7, 0.5] : [0.85, 0.88, 0.95], metal: 0.85, rough: 0.38, k: 0.4, wear: 0.5 }, 1));
    this.hub = new Props(S, 'disc', { set: X.plate, col: [0.4, 0.42, 0.46], metal: 0.7, rough: 0.5, wear: 0.7 }, 4);
    this.box = new Props(S, 'box', { set: X.steel, col: [0.7, 0.7, 0.75], metal: 0.8, rough: 0.4 }, 120);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.3, wear: 0 }, 40);
    this.core = new Props(S, 'ball', { col: [0.3, 0.8, 0.8], rough: 0.1, sss: [0.3, 1, 0.9], sssK: 1.5, wear: 0 }, 1);
    this.bits = clutter(28, 9, -7, 7, -6, 6, 0.8, 2.5);
    this.focus = V3(); this.focusR = 7; this.dof = 0.3; this.jam = 0; this.z = [0, 0, 0, 0, 0];
  }
  pickAt(sx, sy) { const a = this.aimFront(sx, sy, 1); if (!a) return null; const r = Math.hypot(a.x, a.y), i = Math.round((4.4 - r) / 0.75); return this.m.rings[i] && !this.m.rings[i].done ? i : null; }
  update(dt) { roomCam(this, 11.5, 11.5, 0.08, 0.12); this.jam = damp(this.jam, 0, 8, dt); this.m.rings.forEach((r, i) => { this.z[i] = damp(this.z[i], r.done ? -0.25 : i === this.m.sel ? 0.35 : 0, 12, dt); }); }
  handle(e) {
    if (e.type === 'seat') { const r = this.R(e.i); this.fx.sparks(0, r, 0.5, 30, 8, 6, 3.5, 1, 0, 2, 3, 0.6, 0.06); this.fx.ring(0, 0, 0.5, r, r * 1.3, 0.5, 0.5, 2.5, 1.2); this.v.shake(0.15); }
    if (e.type === 'jam') { this.jam = 1; this.v.shake(0.25); this.fx.sparks(0, this.R(this.m.sel), 0.5, 15, 6, 6, 2, 0.5, 0, 0, 2, 0.4, 0.05); }
  }
  draw() {
    const m = this.m, fx = this.fx, t = this.t;
    this.hub.put(0, 0, -0.8, 5.4, 0.6, 5.4, 0, Math.PI / 2); this.hub.put(0, 0, -0.4, 1.1, 1, 1.1, 0, Math.PI / 2);
    this.hub.put(0, 0, -1.5, 7.6, 0.6, 7.6, 0, Math.PI / 2, 0, [0.8, 0.8, 0.85]);
    this.bits.forEach((b, i) => { const a = i / this.bits.length * TAU + b.k * 0.1, r = 6.3 + (i % 2) * 0.7; if (Math.abs(Math.cos(a)) > 0.12 || Math.sin(a) < 0) this.box.put(Math.cos(a) * r, Math.sin(a) * r, -1.1, 0.4 + b.s * 0.2, 0.3 + b.h * 0.3, 0.3 + b.k * 0.4, 0, 0, a); });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4; this.box.put(Math.cos(a) * 5.3, Math.sin(a) * 5.3, -0.4, 0.8, 0.5, 0.8, 0, 0, a); }
    const done = m.rings.filter(r => r.done).length / m.rings.length;
    this.core.put(0, 0, 0.1, 0.8, 0.8, 0.5, 0, 0, 0, [1, 1, 1], 0.3 + done * 2); fx.sprite(0, 0, 0.8, 2 + done * 2, 0.2, 1, 0.9, 0.4 + done * 0.6);
    // the mark
    this.lit.put(0, 5.3, 0, 0.35, 0.8, 0.4, 0, 0, 0, [0.3, 1, 0.5], 2); fx.beam(0, 5, 0.9, 0, 1, 0.9, 0.08, [0.5, 2.5, 1], 0.5);
    m.rings.forEach((r, i) => {
      const R = this.R(i), sel = i === m.sel && !r.done, ok = Math.abs(wrap(r.a - r.goal)) < m.tol, z = this.z[i] + i * 0.05, jx = sel ? Math.sin(t * 60) * 0.08 * this.jam : 0;
      this.rings[i].put(jx, 0, z, 1, 1, 1, 0, 0, r.a, r.done ? [0.7, 1.1, 0.8] : sel ? [1.2, 1.2, 1.3] : [0.8, 0.8, 0.8], 0, 0, sel ? 0.15 : 0);
      const N = 16 - i * 2; for (let k = 1; k < N; k++) { const a = r.a + Math.PI / 2 + k / N * TAU; this.box.put(jx + Math.cos(a) * R, Math.sin(a) * R, z + 0.33, 0.3, 0.12, 0.1, 0, 0, a); }
      const a = r.a + Math.PI / 2, c = r.done || ok ? [0.3, 1, 0.5] : sel ? [1, 0.65, 0.15] : [0.5, 0.6, 0.8];
      this.lit.put(jx + Math.cos(a) * R, Math.sin(a) * R, z + 0.36, 0.62, 0.3, 0.16, 0, 0, a, c, sel || r.done ? 2 : 0.6);
      if (sel) { fx.sprite(Math.cos(a) * R, Math.sin(a) * R, z + 0.6, 1, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5); fx.flat(0, 0, z + 0.4, (R + 0.36) / 0.9, 0.4, 0.9, 2, 0.7, 10, 0.008, 0, 0, 1); }
    });
    fx.addLight(0, 2, 4, 2, 4, 5, 12);
  }
}

export class RouteScene extends Scene {
  async load() {
    const S = this.S; await Promise.all([S.setLook('bay', { sun: [-0.5, 0.7, 0.6], sunCol: [2.6, 2.8, 3.4], fog: [0.02, 0.03, 0.06, 0.001], key: [0.16, 0.18, 0.24, 1.2] }), S.need(['tug'])]);
    const X = await pbrSets('plate', 'steel'); this.k = 10;
    const c = cavern(S, 1500); c.position.set(300, -200, 900);
    this.tile = new Props(S, 'box', { set: X.plate, col: [0.9, 0.95, 1.05], metal: 0.3, rough: 0.55, clip: true, wear: 0.6 }, 60);
    this.box = new Props(S, 'box', { set: X.steel, col: [0.9, 0.9, 0.95], metal: 0.5, rough: 0.5, seams: 2, wear: 0.7, bevel: 0.5, k: 0.06 }, 100);
    this.deck = new Props(S, 'box', { set: X.steel, col: [1.3, 1.35, 1.5], metal: 0.2, rough: 0.6, seams: 0.5, wear: 0.5, k: 0.025, bevel: 0.5 }, 1);
    this.tank = new Props(S, 'cyl', { set: X.steel, col: [0.8, 0.8, 0.85], metal: 0.7, rough: 0.4 }, 40);
    this.pipe = new Props(S, 'cyl', { col: [1, 1, 1], metal: 0.6, rough: 0.3 }, 80);
    this.joint = new Props(S, 'ball', { col: [1, 1, 1], metal: 0.6, rough: 0.3 }, 80);
    this.bits = clutter(30, 2, -100, 100, -75, 75, 5, 12);
    this.focus = V3(); this.focusR = 60; this.dof = 0.2; S.cam.far = 6000;
  }
  at(c, y = 0) { const [x, z] = this.m.xy(c); return V3((x - (this.m.W - 1) / 2) * this.k, y, (z - (this.m.H - 1) / 2) * this.k); }
  pickAt(sx, sy) { const a = this.aimGround(sx, sy, this.k, 1); if (!a) return null; const x = Math.round(a.x + (this.m.W - 1) / 2), y = Math.round(-a.y + (this.m.H - 1) / 2); return x < 0 || y < 0 || x >= this.m.W || y >= this.m.H ? null : y * this.m.W + x; }
  update() { this.table(0, 2, this.m.W * this.k + 12, this.m.H * this.k + 12, 1.1, 40); }
  handle(e) { if (e.type === 'laid') { const l = this.m.lines[e.i]; if (l) { const p = this.at(l.b, 3), c = LINES[e.i]; this.fx.ring(p.x, 3, p.z, 3, 16, 0.6, c[0] * 3, c[1] * 3, c[2] * 3, UP); } } if (e.type === 'level') this.fx.ring(0, 3, 0, 10, 80, 1, ...TEAL, UP); }
  draw() {
    const m = this.m, fx = this.fx, t = this.t, k = this.k, W = m.W * k, H = m.H * k;
    this.box.put(0, -4, 0, W + 8, 6, H + 8);
    this.deck.put(0, -8, 0, 400, 2, 400);
    for (const b of this.bits) if (Math.abs(b.x) > W / 2 + 14 || Math.abs(b.z) > H / 2 + 14) {
      const h = b.s * b.h;
      if (b.k < 0.35) { this.tank.put(b.x, -7 + h / 2, b.z, b.s * 0.5, h, b.s * 0.5); this.tank.put(b.x, -7 + h, b.z, b.s * 0.3, 1.5, b.s * 0.3); }
      else if (b.k < 0.55) for (let j = 0; j < 3; j++) this.tank.span(b.x - 20, -5.5, b.z + j * 3, b.x + 20, -5.5, b.z + j * 3, 1.2);
      else { this.box.put(b.x, -7 + h / 2, b.z, b.s, h, b.s * 0.8); this.box.put(b.x + b.s * 0.1, -7 + h + 1, b.z, b.s * 0.5, 2, b.s * 0.4, 0, 0, 0, [1.3, 1, 0.7]); }
    }
    const cur = m.lines[m.sel], head = cur.path[cur.path.length - 1];
    for (let c = 0; c < m.W * m.H; c++) {
      const p = this.at(c);
      if (m.block.has(c)) { this.box.put(p.x, 2.5, p.z, k * 0.85, 7, k * 0.85, 0, 0, 0, [1.3, 0.8, 0.5]); this.box.put(p.x, 6.5, p.z, k * 0.5, 1.5, k * 0.5, 0, 0, 0, [0.8, 0.8, 0.8]); continue; }
      const next = !cur.done && m.adj(head, c) && !m.owner(c);
      this.tile.put(p.x, -0.5, p.z, k * 0.94, 1.5, k * 0.94, 0, 0, 0, next ? [1.3, 1.5, 1.8] : [1, 1, 1], next ? 0.25 + 0.1 * Math.sin(t * 5) : 0);
    }
    for (const l of m.lines) {
      const c = LINES[l.i % 5], em = l.done ? 0.6 : l === cur ? 0.4 : 0.2, A = this.at(l.a), B = this.at(l.b);
      for (const [P, end] of [[A, 0], [B, 1]]) { this.pipe.put(P.x, 1.2, P.z, 3.6, 2.4, 3.6, 0, 0, 0, c, em); for (let i = 0; i <= l.i; i++) fx.sprite(P.x + (i - l.i / 2) * 1.6, 6, P.z, 1.6, 3, 3, 3); if (end && !l.done) fx.flat(P.x, 3, P.z, 5 + Math.sin(t * 5) * 0.5, c[0] * 3, c[1] * 3, c[2] * 3, l === cur ? 1 : 0.4, 10, 0.08); }
      for (let i = 1; i < l.path.length; i++) { const a = this.at(l.path[i - 1], 2.2), b = this.at(l.path[i], 2.2); this.pipe.span(a.x, a.y, a.z, b.x, b.y, b.z, 1.7, c, em); this.joint.put(b.x, b.y, b.z, 1.9, 1.9, 1.9, 0, 0, 0, c, em); }
      if (l.done) for (let j = 0; j < 3; j++) { const u = ((t * 4 + j * l.path.length / 3) % (l.path.length - 1)), i = Math.floor(u), a = this.at(l.path[i]), b = this.at(l.path[i + 1]); fx.sprite(a.x + (b.x - a.x) * (u - i), 4.5, a.z + (b.z - a.z) * (u - i), 4, c[0] * 3, c[1] * 3, c[2] * 3); }
    }
    if (!cur.done) { const p = this.at(head); this.S.ship('tug', p.x, 12 + Math.sin(t * 3), p.z, 4, t, -0.6, 0, { thrust: 0.5 }); fx.beam(p.x, 10, p.z, p.x, 3, p.z, 1, COLD, 0.6); fx.addLight(p.x, 10, p.z, 4, 6, 12, 40); }
  }
}
