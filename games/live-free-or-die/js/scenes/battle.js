// Fleet defence seen from over Earth's shoulder.
import { Scene, V3 } from '../view.js';
import { globe, shield, Troy, grid, SUN, RED, COLD } from '../gfx/kit.js';
import { sunbeam, aimAt, yawTo, gate, swarm, field } from './common.js';
import { damp } from '../util.js';

const MODEL = { missile: 'missile', swarm: 'missile', raider: 'raider', escort: 'horvath', cruiser: 'horvath', dread: 'devastator' };

export class BattleScene extends Scene {
  async load() {
    const S = this.S, m = this.m;
    await Promise.all([S.setLook('deep', { sun: [-0.8, 0.55, 0.25], sunCol: [5.4, 5.0, 4.6], sky: 1.8, key: [0.12, 0.13, 0.18, 1.4], rim: [0.2, 0.3, 0.5, 3], bounce: [0.08, 0.12, 0.22], vol: [0, 20000, 0, 0.003], grade: { bloom: 0.07, flare: 0.4 } }), S.need(['missile', 'raider', 'horvath', 'devastator', 'collector', 'vda', 'mirror', 'gate', 'troyfit', 'door', 'fury', 'constitution', 'myrmidon'])]);
    const er = m.troy ? 200 : 260; this.earth = await globe(S, 'earth', { r: er, city: 5 }); this.earth.position.set(0, -er * 0.6, m.earth.z + er * 0.35 + (m.troy ? 40 : -40)); this.earth.rotation.set(0.5, 2, 0);
    this.moon = await globe(S, 'moon', { r: 90, tint: [0.6, 0.6, 0.6] }); this.moon.position.set(-1500, -900, -2600);
    grid(S, 1600, 150, [0.2, 0.4, 0.8], 0.12, 1).position.set(0, -60, 300);
    this.mirrors = swarm(S.R.q.lod > 1 ? 60 : 30, 5, V3(0, -200, 300), 800, 10);
    this.bits = field(50, 4, 300, 1400, 0.2, 1.5, 6, V3(0, -100, -200));
    if (m.troy) this.troy = new Troy(S);
    this.shells = new Map(); this.shots = []; this.dying = []; this.dof = 0; this.wave = 0; this.focus = null; this.big = m.id !== 'sapl1';
  }
  update(dt) {
    this.table(0, -60, this.tall ? 950 : 1100, 1300, this.tall ? 1.1 : 0.72, 42);
    this.earth.rotation.y += dt * 0.01; this.wave = damp(this.wave, 0.35, 1, dt);
    for (const s of this.shots) s.t -= dt; this.shots = this.shots.filter(s => s.t > 0);
    for (const d of this.dying) d.t -= dt; this.dying = this.dying.filter(d => d.t > 0);
    const live = new Set(this.m.foes.map(e => e.i));
    for (const [i, s] of this.shells) if (!live.has(i)) { this.S.extra.remove(s); s.geometry.dispose(); s.material.dispose(); this.shells.delete(i); }
  }
  handle(e) {
    const fx = this.fx, v = this.v;
    switch (e.type) {
      case 'wave': this.wave = 1.6; break;
      case 'kill':
        if (e.big) { this.dying.push({ ...e, t: 0.7 }); fx.barrage(e.x, e.y, e.z, e.s * 12, 6, 0.8, e.s * 0.7); fx.after(0.7, () => { fx.explode(e.x, e.y, e.z, e.s * 1.6, 0, 0, 0, { ring: true, debris: 14 }); for (let i = 0; i < 3; i++) fx.fireball(e.x + fx.r(-1, 1) * e.s * 10, e.y + fx.r(-0.5, 0.5) * e.s * 10, e.z + fx.r(-1, 1) * e.s * 14, e.s * 26, 2.2, 0, 0, 0, 1.2); v.shake(0.5); v.flash(0.35); }); }
        else fx.explode(e.x, e.y, e.z, Math.max(0.8, e.s), 0, 0, 0, { debris: e.s > 1 ? 5 : 0 });
        break;
      case 'blast': fx.explode(e.x, e.y, e.z, 0.9, 0, 0, 0, { debris: 0 }); break;
      case 'breach': fx.ring(e.x, e.y, e.z, 20, 140, 0.6, 0.6, 1.4, 4); fx.sparks(e.x, e.y, e.z, 40, 160, 2, 4, 8, 0, 0, 0, 0.8, 1.2); v.shake(0.2); break;
      case 'impact': fx.explode(e.x, -40, e.z + 60, 3, 0, 0, 0, { ring: true, debris: 0 }); v.shake(0.6); v.hurt(0.7); break;
      case 'shot': this.shots.push({ ...e, t: 0.25 }); fx.flash(e.tx, 0, e.tz, 25, 4, 1, 0.5, 0.2); break;
      case 'arrayLost': fx.explode(e.x, 0, e.z, 2.2, 0, 0, 0, { debris: 10 }); v.shake(0.4); break;
      case 'overheat': { const a = this.m.arrays[e.i]; fx.sparks(a.x, 0, a.z, 20, 60, 6, 2, 0.5); break; }
      case 'vent': for (const a of this.m.live) for (let i = 0; i < 4; i++) fx.puff(a.x, 0, a.z, 8, 40, 1.5, 0.8, 0.4, (Math.random() - 0.5) * 60, 20, (Math.random() - 0.5) * 60); break;
      case 'lance': v.shake(0.5); v.flash(0.4); break;
      case 'knock': fx.explode(this.m.troy.x, 20, this.m.troy.z - 60, 4, 0, 0, 0, { ring: true }); v.shake(0.9); v.flash(0.5); break;
    }
  }
  draw() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t;
    gate(S, 0, 40, -740, 250, 0, this.wave * 0.6);
    for (const q of this.mirrors) if (Math.abs(q.x) > 480) S.ship('mirror', q.x, q.y, q.z, q.r, 2.6, 0.5, 0, { glow: 0.15, max: 128 });
    for (const b of this.bits) S.ship('debris', b.x, b.y, b.z, b.r, b.a + t * b.s, b.a, 0, { max: 128 });
    for (const a of m.arrays) {
      if (a.hp <= 0) continue;
      const c = V3(a.x, 0, a.z), to = a.tgt ? V3(a.tgt.x, a.tgt.y, a.tgt.z) : V3(a.x * 0.5, 0, -400), [yw, pt] = aimAt(c, to);
      S.ship(this.big ? 'vda' : 'collector', a.x, 0, a.z, 40, yw, pt, 0, { glow: a.on ? 1.3 : 0.2, dmg: (1 - a.hp / 100) * 0.8, tint: a.heat > 0.6 ? [1.3, 1.3 - a.heat * 0.6, 1.3 - a.heat * 0.8] : undefined });
      for (let i = 0; i < 6; i++) { const q = i * 1.047 + t * 0.2; S.ship('mirror', a.x + Math.cos(q) * 52, Math.sin(q) * 24 - 5, a.z + 40, 10, yw + Math.PI, 0, 0, { glow: a.on ? 0.4 : 0.1, max: 128 }); }
      if (a.lock > 0) fx.sprite(a.x, 0, a.z, 50, 2, 0.4, 0.1, 0.5 + 0.3 * Math.sin(t * 12));
      if (a.on && a.tgt) { const d = to.clone().sub(c).normalize(), rr = a.tgt.sh > 0 ? a.tgt.r * 1.1 : a.tgt.r * 0.5; const A = c.clone().addScaledVector(d, 20), B = to.addScaledVector(d, -rr); sunbeam(fx, A, B, 4.5, 1, a.i); fx.beam(A.x, A.y, A.z, B.x, B.y, B.z, 14, [1.5, 0.8, 0.4], 0.18, a.i); fx.addLight(B.x, B.y + 20, B.z + 20, 10, 6, 2.5, 140); if (Math.random() < 0.15) fx.sparks(B.x, B.y, B.z, 3, 90, 8, 4, 1, 0, 0, 0, 0.5, 0.8); }
    }
    for (const e of m.foes) {
      const yw = yawTo(e.hx || 0, e.hz || 1), n = MODEL[e.k];
      if (e.k === 'missile' || e.k === 'swarm') {
        const N = e.k === 'swarm' ? 5 : 1;
        for (let i = 0; i < N; i++) { const ox = N > 1 ? Math.cos(i * 1.3 + e.i) * 14 : 0, oz = N > 1 ? Math.sin(i * 1.3 + e.i) * 14 : 0; S.ship('missile', e.x + ox, e.y, e.z + oz, 9, yw, 0, 0, { max: 128 }); fx.bolt(e.x + ox, e.y, e.z + oz, e.hx || 0, 0, e.hz || 1, 50, 4, RED, 0.8); }
        continue;
      }
      S.ship(n, e.x, e.y, e.z, e.r * 1.6, yw, 0, 0, { thrust: e.moving ? 1 : 0.3, flash: e.flash * 0.4, dmg: (1 - e.hp / e.max) * 0.9, livery: m.troy && n !== 'devastator' ? 'rangora' : undefined });
      if (e.sh > 0) {
        let s = this.shells.get(e.i); if (!s) { s = shield(S, m.troy ? [1, 0.5, 0.2] : [1, 0.3, 0.35]); this.shells.set(e.i, s); }
        s.position.set(e.x, e.y, e.z); s.scale.set(e.r * 1.15, e.r * 0.8, e.r * 1.75); s.rotation.y = yw;
        const u = s.material.uniforms; u.uK.value = 0.25 + 0.5 * e.sh / e.shMax + (e.beams ? 0.5 : 0); u.uHit.value = e.beams ? 1 : e.flash; u.uHitDir.value.set(0, 0.2, -1).normalize();
      } else if (e.hp < e.max * 0.6 && Math.random() < 0.05) fx.fireball(e.x + (Math.random() - 0.5) * e.r, e.y + 5, e.z + (Math.random() - 0.5) * e.r, e.r * 0.4, 0.8);
    }
    // a capital hull holds together through the first blasts
    for (const d of this.dying) { const n = MODEL[d.k]; if (n) S.ship(n, d.x, d.y, d.z, d.s * 14 * 1.6, yawTo(0, 1), (0.7 - d.t) * 0.15, (0.7 - d.t) * 0.3, { dmg: 1, flash: 0.15, glow: 0.2, livery: m.troy && n !== 'devastator' ? 'rangora' : undefined }); }
    for (const s of this.shots) fx.beam(s.x, s.y, s.z, s.tx, 0, s.tz, 4, RED, s.t * 4, s.i);
    for (const s of m.missiles) if (s.t >= 0) { const l = Math.hypot(s.vx, s.vz) || 1; fx.bolt(s.x, 0, s.z, s.vx / l, 0, s.vz / l, 40, 4, COLD, 1.2); fx.trail(s, s.x, 0, s.z, 12, 3, 10, 0.8, 0.5, 0.25); }
    if (m.wing) {
      const w = m.wing, yw = yawTo(w.tgt.x - w.x, w.tgt.z - w.z);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 2, x = w.x + Math.cos(a) * (w.near ? 50 : 25), z = w.z + Math.sin(a) * (w.near ? 50 : 25), y = (i % 3 - 1) * 15; S.ship(i ? 'fury' : 'constitution', x, y, z, i ? 10 : 26, w.near ? -a : yw, 0, 0.5, { thrust: 1 }); if (w.near && Math.sin(t * 20 + i * 2) > 0.3) fx.beam(x, y, z, w.tgt.x, w.tgt.y, w.tgt.z, 2, COLD, 1, i); }
    }
    const T = m.troy;
    if (T) {
      this.troy.draw(T.x, 0, T.z, T.r * 1.3, -T.yaw + (T.off > 0 ? Math.sin(t * 3) * 0.2 : 0), { dmg: (1 - T.hp / 100) * 0.7, glow: 0.5 + T.charge });
      const E = this.troy.emit; fx.sprite(E.x, E.y, E.z, 20 + T.charge * 25, 1.5 * T.charge, 1.1 * T.charge, 0.6 * T.charge);
      if (T.fire > 0 && T.tgt) {
        const k = Math.min(1, T.fire * 3) * (T.tgt.hp > 0 ? 1 : 0.4), to = V3(T.tgt.x, T.tgt.y, T.tgt.z);
        fx.beam(E.x, E.y, E.z, to.x, to.y, to.z, 26, SUN, 1.6 * k, 1); fx.beam(E.x, E.y, E.z, to.x, to.y, to.z, 60, [1.5, 0.8, 0.4], 0.6 * k, 2);
        fx.sprite(to.x, to.y, to.z, 160, 5 * k, 3 * k, 1.5 * k, 1, 6, t); fx.addLight(to.x, to.y + 40, to.z + 60, 40 * k, 25 * k, 10 * k, 500);
        if (Math.random() < 0.5) fx.sparks(to.x, to.y, to.z, 6, 250, 8, 4, 1, 0, 0, 0, 0.8, 1.5);
        this.v.trauma = Math.max(this.v.trauma, 0.25);
      }
      // feeder beams from across the system
      for (let i = 0; i < 4; i++) { const s = i < 2 ? -1 : 1; fx.beam(s * (600 + (i % 2) * 120), -200, 300 + (i % 2) * 150, T.x + s * 50, -50, T.z + 40, 2.5, SUN, 0.1 + 0.3 * (1 - T.charge), i); }
    }
    for (const p of this.v.peers) { const c = p.rgb || [0.4, 0.8, 1], x = ((p.id % 6) - 2.5) * 120; if (p.x || p.z) { fx.beam(x, 60, 420, p.x, 0, p.z, 2.5, [c[0] * 4, c[1] * 4, c[2] * 4], 0.7, p.id); S.ship('fury', x, 60, 400, 14, yawTo(p.x - x, p.z - 400), 0, 0, { tint: c, thrust: 1 }); } }
  }
}
