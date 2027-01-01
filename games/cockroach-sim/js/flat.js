// Fallback for browsers without WebGL 2: a top-down field map in the same
// line-drawing style as the molt screen. Implements the slice of View and
// Actors that main.js uses.
import { T, clamp, ease } from './tuning.js';
import { habitat, sweepAt, SWEEP_HALF_LEN } from './layout.js';
import { COATS } from './coats.js';

const TINT = { glasshouse: '#10170f', avenue: '#1c130e', mainframe: '#0f1020', reef: '#0a1a26' };

export class FlatView {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.q = { flat: true }; this.qName = 'flat'; this.scale = 1;
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.cam = { yaw: Math.PI, mode: 0, x: 0, z: 0, k: 6 };
    this.time = 0; this.trauma = 0; this.hurtK = 0; this.kit = {};
  }
  setQuality() { return false; }
  resize(w, h) { this.w = this.canvas.width = w; this.h = this.canvas.height = h; }
  load(i) { this.stage = i; this.L = habitat(i); }
  snapCamera(p) { this.cam.x = p.x; this.cam.z = p.z; this.cam.yaw = Math.PI; }
  orbit() {}
  addTrauma(v) { this.trauma = Math.min(1, this.trauma + v); }
  updateCamera(dt, p) {
    const c = this.cam, k = ease(8, dt);
    c.x += (p.x - c.x) * k; c.z += (p.z - c.z) * k;
    c.k += ((Math.min(this.w, this.h) / (c.mode ? 150 : 80)) - c.k) * ease(5, dt);
  }
  project(x, y, z, o = {}) { const c = this.cam; o.x = this.w / 2 + (x - c.x) * c.k; o.y = this.h / 2 + (z - c.z) * c.k; o.behind = false; o.vis = true; return o; }
  // Actors and view in one.
  clear() {}
  build(g) { this.g = g; this.rings = []; }
  event(e) { if (e.x !== undefined && ['bank', 'deliver', 'hiss', 'hurt', 'perfect', 'secret', 'crumb'].includes(e.type)) this.rings.push({ x: e.x, z: e.z, t: 0, r: e.type === 'hiss' ? T.hissRadiusCm : e.type === 'crumb' ? 3 : 10 }); if (e.type === 'hurt') this.hurtK = 1; }
  update(g) { this.g = g; const p = g.p; this.heroAt = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; }
  render(dt) {
    const g = this.g, c = this.ctx, L = this.L; if (!g || !L) return;
    this.time += dt; this.hurtK = Math.max(0, this.hurtK - dt * 2);
    if (this.override) { this.cam.x = g.p.x - 12; this.cam.z = g.p.z; this.cam.k = 14; }
    const { w, h } = this, k = this.cam.k, col = g.colony;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = TINT[L.id]; c.fillRect(0, 0, w, h);
    c.setTransform(k, 0, 0, k, w / 2 - this.cam.x * k, h / 2 - this.cam.z * k);
    const lw = 1.5 / k; c.lineWidth = lw;
    const ell = (x, z, rx, rz = rx) => { c.beginPath(); c.ellipse(x, z, rx, rz, 0, 0, 7); };
    const shape = s => { c.beginPath(); if (s.shape === 'cyl') c.arc(s.x, s.z, s.r, 0, 7); else c.rect(s.x - s.hw, s.z - s.hd, s.hw * 2, s.hd * 2); };
    c.strokeStyle = 'rgba(255,255,255,.06)'; c.beginPath(); for (let i = -110; i <= 110; i += 10) { c.moveTo(i, -110); c.lineTo(i, 110); c.moveTo(-110, i); c.lineTo(110, i); } c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.strokeRect(-110, -110, 220, 220);
    const zone = (list, f) => { c.fillStyle = f; for (const q of list) { ell(q.x, q.z, q.rx, q.rz); c.fill(); } };
    for (const s of L.solids) if (s.kind === 'sidewalk') { shape(s); c.fillStyle = 'rgba(255,255,255,.07)'; c.fill(); }
    zone(L.water, 'rgba(90,169,255,.2)'); zone(L.cover, 'rgba(120,220,150,.16)'); zone(L.snares, 'rgba(240,130,180,.3)'); zone(L.slicks, 'rgba(180,140,255,.25)');
    L.lanes.forEach((lane, i) => {
      const sw = sweepAt(lane, col.t, i); if (!sw) return;
      const hl = lane.len ?? SWEEP_HALF_LEN, a = sw.live ? sw.pos - hl : -140, len = sw.live ? hl * 2 : 280;
      c.fillStyle = lane.push ? 'rgba(150,210,255,.15)' : sw.live ? 'rgba(255,80,50,.6)' : `rgba(255,80,50,${0.1 + sw.warn * 0.15})`;
      if (lane.axis === 'z') c.fillRect(lane.at - lane.width / 2, a, lane.width, len); else c.fillRect(a, lane.at - lane.width / 2, len, lane.width);
    });
    for (const s of [...L.solids].sort((a, b) => a.y1 - b.y1)) {
      if (s.kind === 'sidewalk') continue; shape(s);
      c.fillStyle = s.y0 > 2 ? 'rgba(255,255,255,.05)' : `rgba(160,170,190,${0.12 + Math.min(0.3, s.y1 / 80)})`; c.fill();
      c.setLineDash(s.y0 > 2 ? [2, 2] : []); c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke(); c.setLineDash([]);
    }
    c.strokeStyle = '#ffc35c'; ell(L.nest.x, L.nest.z, T.nestRadiusCm); c.stroke();
    if (col.phase === 'migrate') { c.fillStyle = 'rgba(90,169,255,.4)'; ell(L.exit.x, L.exit.z, T.exitRadiusCm); c.fill(); }
    for (const q of col.crumbs) if (q.wait <= 0) { const s = L.spots[q.spot]; c.fillStyle = '#ffc35c'; ell(s.x, s.z, s.v > 1 ? 1.3 : 0.9); c.fill(); }
    for (const d of g.drops) if (d.wait <= 0) { c.fillStyle = '#7fd0ff'; ell(d.x, d.z, 1.5); c.fill(); }
    if (!g.secrets.has(g.stage)) { c.fillStyle = '#fff2a0'; c.fillRect(L.secret.x - 1.5, L.secret.z - 1, 3, 2); }
    for (const f of col.feasts) if (f.on) { c.fillStyle = '#ff9a50'; ell(f.x, f.z, T.feastRadiusCm); c.fill(); c.strokeStyle = '#fff'; c.stroke(); }
    for (const s of col.slams) { c.strokeStyle = '#ff5a3c'; ell(s.x, s.z, s.r); c.stroke(); c.fillStyle = 'rgba(255,70,40,.4)'; ell(s.x, s.z, s.r * clamp(s.t / s.warn, 0.01, 1)); c.fill(); }
    for (const o of col.hunters) {
      if (o.state === 'wind') { c.strokeStyle = 'rgba(255,70,40,.6)'; c.lineWidth = T.hunterHitCm * 2; c.beginPath(); c.moveTo(o.x, o.z); c.lineTo(o.lx, o.lz); c.stroke(); c.lineWidth = lw; }
      c.fillStyle = '#ff5a3c'; c.beginPath(); for (let i = 0; i < 3; i++) { const a = o.yaw + i * 2.094; c.lineTo(o.x + Math.sin(a) * 5, o.z + Math.cos(a) * 5); } c.fill();
    }
    const bug = (r, coat, me) => {
      if (r.out) return;
      c.save(); c.translate(r.x, r.z); c.rotate(-r.yaw); const s = 1 + r.y * 0.02; c.scale(s, s);
      c.strokeStyle = '#fff'; c.beginPath(); for (const d of [-1, 1]) { c.moveTo(d * 0.4, 2); c.lineTo(d * 2, 5); for (const z of [-1, 0, 1]) { c.moveTo(0, z); c.lineTo(d * 2.4, z * 1.8); } } c.stroke();
      c.fillStyle = r.down ? '#555' : COATS[coat % 6].ui; ell(0, 0, 1.3, 2.3); c.fill(); if (me) c.stroke(); c.restore();
    };
    for (const o of g.others()) bug(o, o.coat ?? 1);
    bug(g.p, g.self?.coat ?? 0, true);
    this.rings = (this.rings || []).filter(r => (r.t += dt * 2.5) < 1);
    for (const r of this.rings) { c.strokeStyle = `rgba(255,220,150,${1 - r.t})`; ell(r.x, r.z, 1 + r.r * r.t); c.stroke(); }
    if (this.hurtK > 0) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(255,40,20,${this.hurtK * 0.25 * this.opts.flash})`; c.fillRect(0, 0, w, h); }
  }
}
