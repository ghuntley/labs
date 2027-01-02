// The inner system seen from above: star, mirror array, asteroids and the tugs between them.
import { Scene, V3, THREE } from '../view.js';
import { star, grid, globe, Props, Troy, SUN, RED, COLD } from '../gfx/kit.js';
import { field, drawField, sunbeam, aimAt, yawTo, gate } from './common.js';
import { damp, clamp, rng } from '../util.js';

const TINT = { metal: [1.1, 1.0, 0.95], pgm: [1.3, 1.25, 1.1], fuel: [0.8, 1.0, 1.3], carbon: [0.5, 0.48, 0.48] };
const main = r => Object.keys(r.mix).sort((a, b) => r.mix[b] - r.mix[a])[0];

export class IndustryScene extends Scene {
  async load() {
    const S = this.S, m = this.m, wolf = m.def.set === 'wolfsys'; this.wolf = wolf;
    await Promise.all([S.setLook(wolf ? 'wolfsys' : 'system'), S.need(['mirror', 'collector', 'vda', 'tug', 'yard', 'raider', 'skyhook', 'gate', 'troyfit', 'door', 'fabber', 'freighter'])]);
    this.dof = 0; this.sun = star(S, wolf ? [1, 0.45, 0.25] : [1, 0.72, 0.4]); this.sun.scale.setScalar(18);
    grid(S, 700, 50, wolf ? [0.5, 0.3, 0.3] : [0.2, 0.4, 0.8], 0.12, 1).position.y = -12;
    this.world = await globe(S, wolf ? 'giant' : 'earth', { r: wolf ? 24 : 16, lit: [1, 0, 0] });
    this.dust = field(S.R.q.lod > 1 ? 220 : 90, 5, 250, 330, 0.03, 0.6, 3);
    this.ring = new Props(S, 'ring', { col: [0.7, 0.7, 0.72], metal: 1, rough: 0.35 }, 8);
    this.troy = m.projects.some(p => p.look === 'shell') ? new Troy(S) : null;
    this.tugs = []; this.pop = {}; this.r = rng(3); this.focus = null; this.zoomTo = 1; this.pan = V3();
    this.home = V3(m.home.x, 0, m.home.z);
    const a = m.def.raids?.ang ?? -0.8; this.gateAt = V3(Math.cos(a) * 300, 0, Math.sin(a) * 300);
  }
  size(r) { return (5 + Math.cbrt(r.max) * 0.75) * (0.45 + 0.55 * Math.cbrt(r.mass / r.max)); }
  place(k) { const t = this.m.target(k.id); return { x: k.x, y: k.y + (t?.mass !== undefined ? this.size(t) + 6 : 12), z: k.z }; }
  update(dt) {
    const m = this.m; let R = 150; for (const r of m.rocks) R = Math.max(R, r.orbit * 100); for (const p of m.projects) R = Math.max(R, Math.hypot(p.x, p.z));
    this.table(0, 10, R * 2 + 30, R * 1.8 + 20, 0.9, 40);
    const a = 2.4 + this.t * 0.004, d = R + 45; this.world.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); this.world.material.uniforms.uL.value.set(-this.world.position.x, 0.3 * d, -this.world.position.z); this.world.rotation.y = this.t * 0.05;
    // tugs shuttle between home and their rock
    const want = []; for (const r of m.rocks) for (let i = 0; i < r.tugs; i++) want.push(r);
    while (this.tugs.length < m.n.tug) this.tugs.push({ x: this.home.x, z: this.home.z, ph: this.r(), yaw: 0, i: this.tugs.length });
    this.tugs.forEach((g, i) => {
      const r = want[i]; let tx, tz;
      if (r) { if (r.molten) g.ph = (g.ph + dt * 0.12) % 1; else g.ph = damp(g.ph, 0.5, 1, dt); const u = 0.5 - 0.5 * Math.cos(g.ph * 6.283), o = (i % 5 - 2) * 4, k = 0.12 + u * 0.78; tx = this.home.x + (r.x - this.home.x) * k + o; tz = this.home.z + (r.z - this.home.z) * k - o; g.back = g.ph > 0.5; }
      else { const a = i * 2.4 + this.t * 0.2; tx = this.home.x + Math.cos(a) * 22; tz = this.home.z + Math.sin(a) * 22; g.back = false; }
      const nx = damp(g.x, tx, 2.5, dt), nz = damp(g.z, tz, 2.5, dt);
      if (Math.hypot(nx - g.x, nz - g.z) > 0.01) g.yaw = yawTo(nx - g.x, nz - g.z); g.x = nx; g.z = nz;
    });
    for (const k in this.pop) this.pop[k] = Math.max(0, this.pop[k] - dt * 2);
  }
  handle(e) {
    const m = this.m, fx = this.fx, h = this.home;
    switch (e.type) {
      case 'built': fx.ring(h.x, 0, h.z, 5, 40, 0.7, 0.5, 1.5, 3, { x: 0, y: 1, z: 0 }); this.pop.home = 1; break;
      case 'melt': { const r = m.rocks[e.i]; fx.ring(r.x, 0, r.z, 8, 50, 1, 4, 1.6, 0.4, { x: 0, y: 1, z: 0 }); fx.sparks(r.x, 0, r.z, 40, 50, 6, 2.5, 0.6, 0, 0, 0, 1, 0.8); break; }
      case 'mined': case 'survey': { const r = m.rocks[e.i]; fx.ring(r.x, 0, r.z, 5, 45, 0.9, 0.5, 2, 3, { x: 0, y: 1, z: 0 }); break; }
      case 'funded': case 'project': { const p = m.projects[e.i]; fx.ring(p.x, 0, p.z, 5, e.type === 'project' ? 90 : 40, 1.2, 0.6, 2.5, 1.2, { x: 0, y: 1, z: 0 }); fx.flash(p.x, 0, p.z, 50, 1, 2, 1.5, 0.6, 6); if (e.type === 'project') this.v.flash(0.15); break; }
      case 'sold': fx.sparks(h.x, 5, h.z, 12, 30, 5, 3.5, 1, 0, 20, 0, 0.7, 0.7); break;
      case 'kill': fx.explode(e.x, 0, e.z, 1.2, 0, 0, 0, { ring: true }); this.v.shake(0.25); break;
      case 'breach': fx.explode(e.x, 0, e.z, 1.8); this.v.shake(0.6); this.v.hurt(0.6); break;
      case 'shared': fx.ring(0, 0, 0, 20, 300, 1.5, 2, 1.6, 0.6, { x: 0, y: 1, z: 0 }); break;
    }
  }
  collector(i, n) { const a = Math.atan2(this.home.z, this.home.x) + (i - (n - 1) / 2) * Math.min(0.32, 4 / Math.max(n, 1)), d = 52 + (i % 2) * 8; return V3(Math.cos(a) * d, (i % 3 - 1) * 3, Math.sin(a) * d); }
  draw() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, h = this.home, sc = this.wolf ? [1, 0.5, 0.3] : [1, 0.8, 0.55];
    fx.sprite(0, 0, 0, 100, sc[0] * 0.5, sc[1] * 0.45, sc[2] * 0.4); fx.sprite(0, 0, 0, 260, sc[0] * 0.1, sc[1] * 0.08, sc[2] * 0.06);
    fx.addLight(0, 0, 0, 14 * sc[0], 14 * sc[1], 14 * sc[2], 420);
    drawField(S, this.dust);
    // orbits
    for (const r of m.rocks) if (r.mass > 0) fx.flat(0, 0, 0, r.orbit * 100 / 0.9, 0.25, 0.4, 0.7, m.sel === 'r' + r.i ? 0.8 : 0.22, 10, Math.max(0.0015, 0.5 / (r.orbit * 100)));
    // array
    const nm = Math.min(S.R.q.lod > 1 ? 120 : 60, m.n.mirrors), ha = Math.atan2(h.z, h.x);
    for (let i = 0; i < nm; i++) { const a = ha + ((i * 0.618) % 1 - 0.5) * 2.6, d = 30 + (i % 4) * 4.5, y = ((i * 7) % 5 - 2) * 2.5; S.ship('mirror', Math.cos(a) * d, y, Math.sin(a) * d, 3, yawTo(Math.cos(a), Math.sin(a)) + Math.PI, 0.5, 0, { glow: 0.25, max: 128 }); }
    S.ship(this.wolf && m.id !== 'free' ? 'fabber' : 'yard', h.x, 0, h.z, 20 + (this.pop.home || 0) * 2, t * 0.1, 0, 0, { flash: (this.pop.home || 0) * 0.5 });
    for (let i = 0; i < m.n.refinery + m.n.depot; i++) { const a = i * 1.1 + 2; S.ship('yard', h.x + Math.cos(a) * 30, -4, h.z + Math.sin(a) * 30, 10, a); }
    // beams
    const targets = []; for (const o of [...m.rocks, ...m.projects, ...m.raiders]) for (let i = 0; i < o.beams; i++) targets.push(o);
    const nb = Math.max(m.beams, 0), big = m.n.lens > 0 || m.def.dps;
    for (let i = 0; i < Math.min(nb, 24); i++) {
      const c = this.collector(i, Math.min(nb, 24)), o = targets[i], to = o ? V3(o.x, 0, o.z) : c.clone().multiplyScalar(2);
      const [yw, pt] = aimAt(c, to); S.ship(big ? 'vda' : 'collector', c.x, c.y, c.z, 7.5, yw, pt, 0, { glow: o ? 1.2 : 0.2 });
      if (o) { const d = to.clone().sub(c).normalize(), rr = o.mass !== undefined ? this.size(o) * 0.8 : 6; sunbeam(fx, c.clone().addScaledVector(d, 5), to.addScaledVector(d, -rr), 1.3 + m.n.lens * 0.3, 0.9, i); }
    }
    for (let i = 0; i < m.n.guard; i++) { const a = ha + 2 + i * 0.7, c = V3(Math.cos(a) * 70, 6, Math.sin(a) * 70), e = m.raiders[i % Math.max(1, m.raiders.length)], to = e ? V3(e.x, 0, e.z) : c.clone().multiplyScalar(2); S.ship('collector', c.x, c.y, c.z, 6, ...aimAt(c, to), 0, { livery: 'navy' }); if (e) sunbeam(fx, c, to, 1, 0.8, i, COLD); }
    // rocks
    for (const r of m.rocks) {
      if (r.mass <= 0) continue; const s = this.size(r), g = main(r);
      S.rock(r.i, r.x, 0, r.z, s, r.i, t * 0.1 + r.i, { heat: r.heat * 0.85, round: r.molten ? 0.8 : r.heat * 0.5, metal: g === 'metal' ? 0.4 : 0, tint: r.known ? TINT[g] : [0.7, 0.7, 0.75] });
      if (r.heat > 0.3) { fx.sprite(r.x, 0, r.z, s * 3, 0.8 * r.heat, 0.3 * r.heat, 0.05 * r.heat); if (r.molten) fx.addLight(r.x, s * 1.5, r.z, 8, 3, 0.8, 60); }
    }
    for (const g of this.tugs) { S.ship('tug', g.x, 2, g.z, 5.5, g.yaw, 0, 0, { thrust: 0.8 }); if (g.back) fx.sprite(g.x, 2, g.z, 4, 2, 0.8, 0.2); }
    // projects
    for (const p of m.projects) {
      const k = p.done, s = 0.35 + 0.65 * k, heat = p.active && p.beam ? 1.1 - k * 0.6 : 0;
      if (!p.active && k < 1) { fx.flat(p.x, 0, p.z, 16, 0.2, 0.6, 1.2, 0.8, 11); continue; }
      switch (p.look) {
        case 'comet': S.ball(p.x, 0, p.z, 10 * s, { tint: [0.8, 1.1, 1.5], ry: t * 0.2 }); { const d = V3(p.x, 0, p.z).normalize(); fx.plume(p.x, 0, p.z, d.x, 0, d.z, 70 * k, 12, 0.3, 0.6, 1.2, 1); } break;
        case 'mirror': S.ship('vda', p.x, 0, p.z, 22 * s, yawTo(-p.x, -p.z), 0.6, t * 0.1, { glow: 0.3 + heat }); break;
        case 'ring': if (k >= 1 && p.gives?.fuel) S.ship('skyhook', p.x, 10, p.z, 30, t * 0.1); else this.ring.put(p.x, 0, p.z, 16 * s, 16 * s, 16 * s, t * 0.5, 0.3, 0, [1, 1, 1], 0, heat); break;
        case 'shell': if (k >= 1) this.troy.draw(p.x, 0, p.z, 18, t * 0.1); else S.ball(p.x, 0, p.z, 18 * s, { heat: Math.max(0.3, heat), metal: 0.8, ry: t * 0.2 }); break;
        default: S.ship('yard', p.x, 0, p.z, 20 * s, t * 0.1, 0, 0, { glow: 0.5 + k });
      }
      if (p.active && Math.random() < 0.3) fx.sparks(p.x, 5, p.z, 2, 25, 3, 3, 5, 0, 0, 0, 0.5, 0.5);
    }
    if (m.def.raids || m.shared) gate(S, this.gateAt.x, 0, this.gateAt.z, 30, yawTo(-this.gateAt.x, -this.gateAt.z), m.raiders.length || m.warned ? 1.2 : 0.3);
    for (const e of m.raiders) { S.ship('raider', e.x, 0, e.z, 11, yawTo(-e.x, -e.z), 0, 0, { thrust: 1, dmg: 1 - e.hp / e.max, livery: this.wolf ? 'rangora' : undefined }); fx.sprite(e.x, 0, e.z, 14, 1, 0.15, 0.1, 0.6); }
    // other crews' arrays
    this.v.peers.forEach((p, i) => {
      const a = 0.6 + (p.id % 6) * 0.95 + 3.3, x = Math.cos(a) * 95, z = Math.sin(a) * 95, c = p.rgb || [0.4, 0.8, 1];
      S.ship('yard', x, 0, z, 9, t * 0.2 + i, 0, 0, { tint: c }); fx.flat(x, 0, z, 14, c[0], c[1], c[2], 0.8, 10, 0.05);
      for (let j = 0; j < Math.min(8, p.b || 2); j++) { const b = j * 0.8 + t * 0.3; S.ship('mirror', x + Math.cos(b) * 13, 3, z + Math.sin(b) * 13, 2.2, b, 0.6, 0, { glow: 0.3, max: 128, tint: c }); }
      const e = m.raiders[0]; if (e && p.firing) fx.beam(x, 0, z, e.x, 0, e.z, 1.2, [c[0] * 4, c[1] * 4, c[2] * 4], 0.8, i);
      else if (p.x || p.z) fx.beam(x, 0, z, p.x, 0, p.z, 0.8, [c[0] * 3, c[1] * 3, c[2] * 3], 0.5, i);
    });
  }
}
