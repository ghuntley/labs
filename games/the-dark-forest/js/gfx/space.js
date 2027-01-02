// Flight, gunnery, command and the other scenes fought in space.
import * as THREE from './three.js';
import { Armada, Hunter, Debris, formation, ARMADA } from './armada.js';
import { V3, rnd, own, makeDrop, makeGate, Trail, points, Swarm } from './props.js';
import { glowMat, cu } from './scenery.js';
import { instance } from './kit.js';
import { fwd } from '../modes/base.js';
import { FIELD } from '../modes/command.js';
import { MODELS } from '../manifest.js';
import { clamp, damp, dampA, lerp, rng, smooth } from '../util.js';
import { battle, drift } from '../areas/space/battle.js';
import { planetMesh } from '../areas/space/planet.js';

const at = o => V3(o.x, o.y, o.z);
const F = (yaw, pitch) => V3(...fwd(yaw, pitch));

export function spaceModels(g) {
  const m = g.m, out = new Set();
  const armada = () => ARMADA.forEach(k => out.add(k));
  if (g.mode === 'fly') {
    const f = m.F; out.add(f.craft); if (f.wing) out.add(f.wing.m); if (f.escort) out.add(f.escort); if (f.foe) out.add(f.foe);
    if (f.fleet || f.wall || f.behind || m.run || f.end === 'hangar') armada();
    for (const r of m.rocks) out.add(r.m);
    if (m.pods.length) out.add('lifeboat');
    if (f.end === 'target') out.add('target'); if (f.end === 'mantis') out.add('mantis'); if (f.end === 'wrecks') armada();
  }
  if (g.mode === 'guard') { armada(); out.add('turret'); }
  if (g.mode === 'command' || g.mode === 'title' || g.beat.set === 'fleet') armada();
  if (g.o.look === 'claw') { out.add('claw'); out.add('mantis'); }
  return [...out];
}
export const isSpaceScene = g => ['fly', 'guard', 'command', 'title'].includes(g.mode) || g.beat.set === 'fleet';

// Engine glow for a single craft.
export function engines(v, o, k = 1, color = 0x80b8ff, size = 1) {
  const md = o.userData.model, s = o.scale.x, B = v.battle?.root.parent === v.root ? v.battle : null;
  for (const n in md.marks) {
    if (!n.startsWith('eng')) continue;
    const p = o.localToWorld(TMP.set(...md.marks[n]));
    if (B) {
      const r = (md.meta?.engn?.[n] ?? size * 0.8) * s, e = o.matrixWorld.elements, l = Math.hypot(e[8], e[9], e[10]) || 1, dx = -e[8] / l, dy = -e[9] / l, dz = -e[10] / l;
      const fl = 0.95 + 0.05 * Math.sin(v.time * 40 + r * 13 + p.x);
      const big = r > 3 ? 0.55 : 1;
      B.glow(p.x + dx * r * 0.3, p.y + dy * r * 0.3, p.z + dz * r * 0.3, r * (1.3 + k * 1.5) * (0.5 + big * 0.5), color, (0.4 + k * 1.0) * fl * big, r * 0.8);
      if (k > 0.05) B.plume(p.x, p.y, p.z, dx, dy, dz, r * (3 + k * 7) * big, r * 1.1, color, (0.4 + k * 1.0) * fl * big, r);
      continue;
    }
    v.glows.add(p.x, p.y, p.z, size * s * (1.1 + k * 1.5), color, 1 + k * 1.8);
    if (k > 0.1) { const q = o.localToWorld(TMP2.set(md.marks[n][0], md.marks[n][1], md.marks[n][2] - size * (2 + k * 5))); v.beams.add(p.x, p.y, p.z, q.x, q.y, q.z, size * s * 0.6, color, 2 * k + 0.4, 0.8, 2); }
  }
}
const TMP = V3(), TMP2 = V3();
export function craft(v, name, s = 1, shadow = true) { const o = instance(v.K[name], { shadow }); o.scale.setScalar(s); o.rotation.order = 'YXZ'; v.root.add(o); return o; }
const pose = (o, x, y, z, yaw, pitch = 0, roll = 0) => { o.position.set(x, y, z); o.rotation.set(-pitch, yaw + Math.PI, roll, 'YXZ'); o.updateMatrixWorld(); };

export class SpaceView {
  constructor(v, g) {
    this.v = v; this.B = battle(v); this.g = g; this.m = g.m; this.fx = v.fx; this.t = 0; this.r = rng(g.beat.i + 11); this.later = []; this.lite = v.R.q.density < 0.7;
    this.camYaw = g.m.p.yaw; this.camPitch = g.m.p.pitch; this.glance = 0; this.side = 1; this.kick = 0;
    const mode = g.mode;
    if (mode === 'fly') this.makeFly(); else if (mode === 'guard') this.makeGuard(); else if (mode === 'command') this.makeCommand(); else if (mode === 'title') this.makeTitle(); else this.makeScene();
  }
  after(s, f) { this.later.push({ t: s, f }); }
  // The lingering metal cloud of the battle.
  haze(L, heat = 0.5, a = 0.22, tile0 = 0) { for (const [x, y, z, s, k] of L) { const c = this.B.cloud(x, y, z, s, { life: 1e5, heat: heat * k, a: a * k, grow: 1, drift: 0.004, c: [0.4, 0.36, 0.35], tile: tile0 + Math.floor(this.r() * (8 - tile0)) }); c.cool = 0; c.t = 100; c.fin = 1e-4; c.spin *= 0.3; } }
  get budget() { return this.lite ? 0.4 : this.v.R.q.density; }

  // ------------------------------------------------------------ flight
  makeFly() {
    const v = this.v, m = this.m, f = m.F, r = this.r;
    this.ship = craft(v, f.craft, f.s);
    const b = MODELS[f.craft]; this.len = (b[6] - b[3]) * f.s; this.eng = m.big ? 3 : f.craft === 'spaceplane' ? 1.2 : f.craft === 'shuttle' ? 0.7 : f.craft === 'racer' ? 1.1 : 0.9;
    this.wing = m.wing.map(w => craft(v, w.m || f.wing?.m || 'fighter', 1, !this.lite));
    this.debris = new Debris(v, m.rocks);
    let ships = m.ships;
    if (f.wall) {
      // The wall of light stands ahead; the flight closes on it and runs along its face.
      const cols = Math.round(100 * Math.min(1, 0.4 + this.budget * 0.6)), rows = this.lite ? 14 : 20;
      ships = formation({ x: 2600, y: 150, z: f.wall.z - 500, cols, rows, dx: 15000 / cols, dy: 2600 / rows, s: 2.6, yaw: Math.PI - 0.35, lit: f.wall.lit * 0.7, jitter: 6 });
      // the wall leans away so that its ranks recede
      for (const q of ships) { q.z -= (q.x - 2600) * 0.25 + q.j * 30; q.ignite = 0; q.when = Math.hypot(q.x, q.y) / 2500 + r() * 0.6; }
      for (let i = 0; i < 15; i++) { const q = m.path.at(r.range(0.05, 0.95) * m.path.len), sd = i % 2 ? 1 : -1; const o = { x: q.x + sd * r.range(180, 520), y: q.y + r.range(-160, 200), z: q.z - r.range(0, 300), s: r.range(3.5, 5), m: 1 + i % 3, yaw: Math.PI - 0.35 + r.range(-0.1, 0.1), lit: 0.8, ignite: 0, when: i * 0.12 }; if (m.path.gap(o) > 30 * o.s) ships.push(o); }
    }
    if (f.behind) {
      // Quantum holds a corner of the wall; its ranks run off along the left and recede ahead
      const cols = Math.round(50 * Math.min(1, this.budget + 0.2)), rows = this.lite ? 10 : 16;
      ships = formation({ cols, rows, dx: 200, dy: 170, s: 3.2, yaw: Math.PI / 2 + 0.5, lit: 0.3, jitter: 8 });
      for (const q of ships) { const a = q.i * 220 * (50 / cols); q.x = -700 - a * 0.55 + q.x * 0.002; q.y = (q.j - rows * 0.4) * 170; q.z = 300 - a * 0.85; }
      ships.push({ x: -150, y: -50, z: -230, s: 6, m: 2, yaw: Math.PI, lit: 0.12, stretch: 1 }, { x: 300, y: 90, z: -420, s: 4.5, m: 3, yaw: Math.PI - 0.2, lit: 0.2 }, { x: -420, y: 160, z: -700, s: 5, m: 1, yaw: Math.PI + 0.3, lit: 0.2 }, { x: 420, y: -120, z: -1100, s: 5, m: 2, yaw: Math.PI - 0.4, lit: 0.25 });
      const P = []; for (let i = 0; i < 600 * this.budget; i++) { const q = m.path.at(r() * m.path.len); P.push(q.x + r.range(-250, 250), q.y + r.range(-150, 150), q.z + r.range(-200, 200)); }
      points(v.root, P, { color: 0xa0c0ff, size: 300, a: 0.6, max: 3 });
    }
    if (f.pursuers) { this.pursuers = Array.from({ length: f.pursuers }, (_, i) => ({ x: (i - 2.5) * 160, y: (i % 2) * 80 - 40, z: 700 + i * 60, s: 1.5, m: 2 + (i % 2), yaw: Math.PI, lit: 1 })); ships = [...ships, ...this.pursuers]; }
    if (f.fire && !m.run) ships = [...ships, ...Array.from({ length: Math.round(150 * this.budget) }, (_, i) => {
      const q = m.path.at(r() * m.path.len * 0.85), a = r() * 6.283, d = r.range(550, 1800);
      return { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d * 0.45, z: q.z - r.range(0, 600), s: r.range(2.6, 3.6), m: 1 + i % 3, yaw: r() * 6.28, pitch: r.range(-0.3, 0.3), lit: r() < 0.5 ? 0.5 : 0.15, seed: r() * 100, bg: true, dying: r() < 0.2 };
    }).filter(s => m.path.gap(s) > 350)];
    if (ships.length) this.armada = new Armada(v, ships, { shadow: !this.lite, maxNear: 12 });
    if (f.wall) this.lit = this.g.fx.has('ignite') ? 99 : 0;
    if (f.fire) {
      this.hunter = new Hunter(v, this.armada, { speed: 1400, width: 14, life: 3, dragon: true, pause: m.run ? 1.5 : 0.5, pick: h => {
        // hunt where the pilot can see it
        const d = F(m.p.yaw, 0), c = this.armada.ships.filter(s => {
          if (s.state || !(s.bg || m.run)) return false;
          const x = s.x - m.p.x, z = s.z - m.p.z, ahead = x * d.x + z * d.z, side = Math.abs(x * d.z - z * d.x);
          return ahead > 500 && ahead < 2400 && side < ahead * 0.9;
        });
        if (!c.length) return null;
        c.sort((a, b) => Math.hypot(a.x - h.pos.x, a.z - h.pos.z) - Math.hypot(b.x - h.pos.x, b.z - h.pos.z));
        return c[Math.floor(Math.random() * Math.min(c.length, 5))];
      } });
      this.hunter.pos.set(m.p.x - 800, -200, m.p.z - 1500);
      // banks of glowing vapour stand off to either side, leaving the way ahead dark
      const L = []; for (let i = 0; i < 14; i++) {
        const q = m.run ? { x: 0, y: 0, z: 0 } : m.path.at((i + r()) / 14 * m.path.len * 0.95), a = m.run ? r() * 6.283 : (i % 2 ? 0 : Math.PI) + r.range(-0.5, 0.5), d = r.range(900, 1700);
        const c = m.run ? [Math.cos(a) * (d + 600), r.range(-500, 400), Math.sin(a) * (d + 600)] : [q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.7 - 150, q.z];
        for (let k = 0; k < Math.ceil(3 * this.budget); k++) L.push([c[0] + r.range(-300, 300), c[1] + r.range(-120, 120), c[2] + r.range(-300, 300), r.range(250, 480), r.range(0.5, 1)]);
      }
      this.haze(L, 0.8, 0.4, 4);
      this.drifts = [drift(v, { n: 1200, box: 500 * m.K, size: 0.16 * m.K, heat: 0.55, stretch: 0.025 }), drift(v, { n: 1600, box: 2400, size: 2.2, heat: 0.7, stretch: 0, gain: 0.8 })];
      // great torn sections of hull adrift off the course
      const H = []; for (let i = 0; i < 40 * this.budget; i++) { const q = m.run ? { x: r.range(-1800, 1800), y: 0, z: r.range(-1800, 1800) } : m.path.at(r() * m.path.len), a = r() * 6.283, d = r.range(260, 700) * (m.big ? 1.3 : 1); const o = { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d * 0.6, z: q.z + r.range(-200, 200), r: r.range(25, 70), m: 'wreck' + (1 + i % 3), seed: r() * 10 }; if (m.run || m.path.gap(o) > 220) H.push(o); }
      this.hulks = new Debris(v, H); this.hulks.heat = 0.7; this.debris.heat = 0.8;
    }
    if (f.moons) {
      [[-900, 300, -2600, 160, 0xd8c060], [1400, -200, -3400, 120, 0xc8d0e0], [-500, -500, -4200, 200, 0x908070]].forEach(([x, y, z, rad, c]) => { const g = new THREE.Group(); g.position.set(x, y, z); v.root.add(g); const P = planetMesh(v, { tex: 'moon', x, y, z, r: rad, tint: c, spin: x }, g); P.u.uSun.value.copy(v.R.sunDir); });
    }
    this.pods = m.pods.map(q => craft(v, 'lifeboat', 3, false));
    this.gates = m.gates.map(q => { const o = makeGate(0x60c0ff, m.gateR); o.position.set(q.x, q.y, q.z); o.lookAt(q.x + q.dir.x, q.y + q.dir.y, q.z + q.dir.z); v.root.add(o); return o; });
    if (m.end) {
      const e = at(m.end), d = at(m.endDir);
      this.goalGate = makeGate(0xffc060, m.gateR * 1.4); v.root.add(this.goalGate);
      if (f.end === 'target') { this.endObj = craft(v, 'target', 6); this.endObj.position.copy(e).addScaledVector(d, 250); this.endObj.rotation.y = 1.2; }
      if (f.end === 'hangar') { this.endObj = craft(v, 'warship1', 8); this.endObj.position.copy(e).addScaledVector(d, 60); this.endObj.position.y += 60; this.endObj.rotation.y = Math.PI / 2; }
      if (f.end === 'droplet') { this.endObj = makeDrop(v.R, 7, v.root); this.endObj.position.copy(e).addScaledVector(d, 40); this.endObj.rotation.y = 0.8; v.mirrorAt = this.endObj.position.clone(); }
      if (f.end === 'mantis') { this.endObj = craft(v, 'mantis', 4); this.endObj.position.copy(e).addScaledVector(d, 110); this.endObj.rotation.y = 2.4; }
      if (f.end === 'wrecks') { this.wrecks = new Debris(v, Array.from({ length: 40 }, (_, i) => ({ x: e.x + r.range(-250, 250), y: e.y + r.range(-100, 100), z: e.z - r.range(100, 500), r: r.range(8, 30), m: 'wreck' + (1 + i % 3), seed: i }))); }
    }
    if (f.foe) { this.foe = craft(v, f.foe, 1.5, false); }
    if (m.quarry) { this.qtrail = new Trail(v.root, 60, 0x80b0ff, 4, { gain: 1.2 }); }
    // motes that give a sense of speed
    this.motes = Array.from({ length: Math.round(120 * this.budget) }, () => ({ x: rnd(300), y: rnd(300), z: rnd(300) }));
  }
  flyUpdate(dt, t) {
    const v = this.v, m = this.m, p = m.p, f = m.F, g = this.g;
    pose(this.ship, p.x, p.y, p.z, p.yaw, p.pitch, -m.bank - m.rollA);
    this.ship.visible = !g.failed;
    if (!g.failed) engines(v, this.ship, m.thr * (m.boosting ? 1.5 : 1), m.lit ? 0xffb070 : 0x80b8ff, this.eng);
    m.wing.forEach((w, i) => { const o = this.wing[i]; pose(o, w.x, w.y, w.z, w.ai ? w.yaw : p.yaw, w.ai ? w.pitch : p.pitch, -m.bank * 0.6); engines(v, o, 0.6, w.ai ? 0x80ffc0 : 0x80b8ff, w.m ? 3 : 1); });
    this.debris.update(t, 2500, f.fire);
    this.wrecks?.update(t, 3000, true); this.hulks?.update(t * 0.25, 3500, true);
    if (this.armada) {
      if (f.wall) { if (g.fx.has('ignite') || g.playT > 1) this.lit += dt; for (const s of this.armada.ships) s.ignite = 0.06 + 0.94 * smooth((this.lit - s.when) / 0.8); }
      if (this.pursuers) this.pursuers.forEach((s, i) => { const back = 500 + i * 70 + g.progress * 900, d = F(p.yaw, 0); s.x = damp(s.x, p.x - d.x * back + (i - 2.5) * 150, 1, dt); s.y = damp(s.y, p.y + (i % 2) * 80 - 40, 1, dt); s.z = damp(s.z, p.z - d.z * back, 1, dt); s.yaw = p.yaw + Math.PI; });
      this.hunter?.update(dt); this.armada.update(dt, t);
    }
    m.pods.forEach((q, i) => {
      const o = this.pods[i];
      if (q.got) { if (o.visible) { o.position.lerp(this.ship.position, 1 - Math.exp(-5 * dt)); o.scale.multiplyScalar(Math.exp(-3 * dt)); if (o.scale.x < 0.3) o.visible = false; } return; }
      o.position.set(q.x, q.y + Math.sin(t + q.ph) * 1.5, q.z); o.rotation.set(t * 0.2 + q.ph, t * 0.3, 0);
      const blink = 0.6 + 0.4 * Math.sin(t * 6 + q.ph);
      v.glows.add(q.x, q.y, q.z, 30, 0x50ff90, 1.5 * blink);
      if (q.t.k > 0) v.beams.add(q.x, q.y, q.z, p.x, p.y, p.z, 1.5, 0x50ff90, 3, 0.8, 0.5);
    });
    const via = m.via, show = !v.noMarks && g.phase === 'play';
    m.gates.forEach((q, i) => { const o = this.gates[i], d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); o.visible = show && !q.got && d < 1600 * m.K; if (o.visible) o.material.uniforms.uA.value = (q === via ? 1.2 : 0.3) * clamp(d / 60, 0.2, 1); });
    if (this.goalGate) {
      const tg = g.next; this.goalGate.visible = show && !!tg && !tg.rescue;
      if (this.goalGate.visible) { const d = m.path.dir(tg.d - 15); this.goalGate.position.set(tg.x, tg.y, tg.z); this.goalGate.lookAt(tg.x + d.x, tg.y + d.y, tg.z + d.z); }
    }
    for (const s of m.strikes) {
      const A = s.a, B = s.b;
      if (!s.done) {
        const u = s.t / s.lead, pulse = 0.6 + 0.4 * Math.sin(t * 20);
        v.beams.add(A.x, A.y, A.z, B.x, B.y, B.z, 3 * m.K, 0xff3020, 4 * pulse, 1, 0.1);
        v.beams.add(A.x, A.y, A.z, B.x, B.y, B.z, s.r, 0xff2010, 0.5 + u, 0.5);
        v.glows.add(s.c.x, s.c.y, s.c.z, s.r * (2 - u), 0xff3020, 2, 1);
      } else {
        const u = (s.t - s.lead) / 1.5, k = Math.min(1, (s.t - s.lead) / 0.25), hx = lerp(A.x, B.x, k), hy = lerp(A.y, B.y, k), hz = lerp(A.z, B.z, k);
        v.beams.add(A.x, A.y, A.z, hx, hy, hz, s.r * 0.25, 0xd0e0ff, 6, (1 - u) ** 2); v.beams.add(A.x, A.y, A.z, hx, hy, hz, s.r * 1.2, 0xff7030, 1.2, (1 - u) * 0.5);
        if (k < 1) this.B.flare(hx, hy, hz, 160, 0xd0e0ff, 4);
      }
    }
    for (const b of m.blasts) { const u = b.t / b.lead, k = clamp((Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) - 60) / 200, 0.15, 1); v.glows.add(b.x, b.y, b.z, b.r * 1.25, 0xff3020, 1.6 * k, 1); v.glows.add(b.x, b.y, b.z, b.r * 1.25 * u, 0xff6040, 1.2 * k, 1); v.glows.add(b.x, b.y, b.z, b.r * 0.6 * u, 0xff2010, 0.8 * k); }
    if (this.foe) {
      const d = F(p.yaw, 0), want = V3(p.x + d.x * 900 - d.z * 250, p.y + 80, p.z + d.z * 900 + d.x * 250);
      if (!this.foeSet) { this.foe.position.copy(want); this.foeSet = true; }
      this.foe.position.lerp(want, 1 - Math.exp(-1.5 * dt)); this.foe.lookAt(this.ship.position); this.foe.updateMatrixWorld();
      if (this.foe.visible) { engines(v, this.foe, 0.8, 0xff8060, 3); if (dt > 0 && Math.random() < dt * 3 && g.phase === 'play') v.beams.flash(this.foe.position, V3(p.x + rnd(150), p.y + rnd(100), p.z + rnd(150)), 4, 0xff5040, 4, 0.3); }
    }
    if (m.quarry) {
      const q = m.quarry; this.qtrail.push(q.x, q.y, q.z, 3); this.qtrail.update(dt, v.R.cam.position);
      v.glows.add(q.x, q.y, q.z, g.fx.has('reveal') ? 90 : 30, 0xa0c8ff, g.fx.has('reveal') ? 4 : 2.5);
    }
    if (this.endObj && f.behind) {
      const e = this.endObj.position, d = e.distanceTo(v.R.cam.position), far = clamp((d - 80) / 400, 0, 1);
      if (f.end === 'droplet') { this.endObj.rotation.y = 1.1 + Math.sin(t * 0.2) * 0.3; v.glows.add(e.x, e.y, e.z, 16 + d * 0.03, 0xc0d8ff, 0.5 + far * 1.5); v.beams.add(e.x - d * 0.08, e.y, e.z, e.x + d * 0.08, e.y, e.z, d * 0.003, 0xc0d8ff, 2, far); }
      else for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6; v.glows.add(e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 18, e.z + 10, 8 + d * 0.012, i % 2 ? 0xffa040 : 0xfff0d0, 2 + Math.sin(t * 4 + i)); }
    }
    const d = F(p.yaw, p.pitch), L = m.v * 0.06 * (0.3 + v.opts.motion);
    for (const q of this.motes) {
      const w = (a, c) => c + ((((a - c + 300) % 600) + 600) % 600) - 300;
      const x = w(q.x, p.x), y = w(q.y, p.y), z = w(q.z, p.z);
      v.beams.add(x, y, z, x + d.x * L, y + d.y * L, z + d.z * L, 0.1, 0xa0b8e0, 0.6, 0.35);
    }
  }
  flyCamera(dt, tall) {
    const m = this.m, p = m.p, v = this.v, o = v.orbit(dt);
    if (v.snap) { this.camYaw = p.yaw; this.camPitch = p.pitch; }
    this.camYaw = dampA(this.camYaw, p.yaw, 5, dt); this.camPitch = damp(this.camPitch, p.pitch, 5, dt);
    this.glance = Math.max(0, this.glance - dt);
    this.back = damp(this.back || 0, this.glance > 0 ? 2.6 : 0, 1.8, dt);
    const d = this.len * (m.big ? 1.6 : 1.8) * (tall ? 1.5 : 1) * (m.boosting ? 1.12 : 1);
    const dir = F(this.camYaw + o.yaw + this.back, clamp(this.camPitch + o.pitch, -1.3, 1.3)), c = at(p);
    const pos = c.clone().addScaledVector(dir, -d); pos.y += this.len * 0.42;
    const look = c.clone().addScaledVector(dir, this.len * 3); look.y += this.len * 0.3;
    return { pos, look, fov: (62 + (m.boosting ? 10 * v.opts.motion : 0)) * (tall ? 1.25 : 1), roll: m.bank * 0.25 * v.opts.motion };
  }

  // ------------------------------------------------------------ gunnery
  makeGuard() {
    const v = this.v, m = this.m, r = this.r;
    this.turret = craft(v, 'turret', 1);
    this.deck = craft(v, 'warship3', 10, false); this.deck.position.set(0, -80, 60); this.deck.rotation.y = Math.PI;
    const ships = formation({ x: 0, y: 0, z: -1250, cols: Math.round(30 * Math.max(0.6, this.budget)), rows: 10, dx: 210, dz: 230, s: 3.4, yaw: Math.PI / 2 + 0.5, lit: 0.35, seed: 9, jitter: 15 }).map(s => ({ ...s, y: (s.j - 2.5) * 95 + r.range(-20, 20), z: -1250 - s.j * 230 }));
    for (let i = 0; i < 8; i++) ships.push({ x: (i % 2 ? 1 : -1) * (330 + Math.floor(i / 2) * 300), y: -90 + (i % 3) * 70, z: -450 - (i % 3) * 150, s: 3.2, m: 2 + i % 2, yaw: Math.PI + (i % 2 ? 0.3 : -0.3), lit: 0.3, spare: true, ally: true });
    this.allies = ships.filter(s => s.ally);
    this.armada = new Armada(v, ships, { near: 1500, maxNear: 16 });
    this.haze(ships.filter(s => !s.ally && s.j < (m.kind === 'intercept' ? 4 : 1) && r() < 0.35).map(s => [s.x, s.y, s.z, r.range(100, 180), 1]), 0.6, 0.3);
    for (const s of ships) if (!s.ally && s.j < (m.kind === 'intercept' ? 4 : 1) && r() < 0.7) this.armada.kill(s, true);
    if (m.kind === 'debris') { this.hunter = new Hunter(v, this.armada, { speed: 900, width: 14, pause: 0.7, life: 2.2 }); this.hunter.pos.set(-900, 0, -1450); }
    else {
      this.drop = makeDrop(v.R, 16, v.root); v.mirrorAt = V3(0, 50, -600); this.dtrail = new Trail(v.root, 60, 0xc8d8ff, 8);
      this.hunter = new Hunter(v, this.armada, { speed: 900, width: 10, pause: 2.5 }); this.hunter.pos.set(1500, 200, -2200);
    }
    this.foeSw = Object.fromEntries(['wreck1', 'wreck2', 'wreck3'].map(k => [k, new Swarm(v.root, v.K[k], 16, !this.lite)]));
    this.haze(Array.from({ length: 30 * this.budget }, () => [r.range(-2500, 2500), r.range(-150, 600), r.range(-3400, -1300), r.range(250, 550), r.range(0.4, 1)]), 0.7, 0.22, 4);
    this.drifts = [drift(v, { n: 900, box: 900, size: 0.5, heat: 0.6, vel: [0, -4, 40], stretch: 0.08 })];
  }
  muzzle() { this.side = -this.side; return this.turret.localToWorld(V3(0.8 * this.side, 0, 9.2)); }
  barrel() { return this.turret.localToWorld(V3(0, 0, 9.2)); }
  guardUpdate(dt, t) {
    const v = this.v, m = this.m, p = m.p;
    this.kick = Math.max(0, this.kick - dt * 6);
    const d = F(p.yaw, p.pitch);
    pose(this.turret, -d.x * this.kick * 0.4, -5 - d.y * this.kick * 0.4, -d.z * this.kick * 0.4, p.yaw, p.pitch + 0.02);
    this.hunter.update(dt); this.armada.update(dt, t);
    for (const f of m.foes) {
      const a = t * 0.6 + f.seed; this.foeSw[f.m].hull(f.x, f.y, f.z, a, a * 0.8, f.seed, f.r / 4.2, 1.15, f.seed, 1);
      const sp = Math.hypot(f.vx, f.vy, f.vz) || 1;
      this.B.glow(f.x, f.y, f.z, f.r * 2.4, 0xff6020, 0.9, -f.r); this.B.glow(f.x, f.y, f.z, f.r * 1.0, 0xffc080, 0.5, f.r);
      this.B.tracer(f.x, f.y, f.z, f.vx / sp, f.vy / sp, f.vz / sp, sp * 3, f.r * 0.9, 0xff7020, 1.6);
      if (dt > 0 && Math.random() < dt * 20) this.B.spray(f.x, f.y, f.z, 3, f.r * 2, f.r * 0.05, { life: 1, temp: 1, stretch: 0.1, drag: 0.5 });
    }
    for (const k in this.foeSw) this.foeSw[k].done();
    // the rest of the line fights too
    if (dt > 0 && Math.random() < dt * 8) { const a = this.allies[Math.floor(Math.random() * this.allies.length)]; if (!a.state) v.beams.flash(a, V3(a.x + rnd(600), a.y + rnd(200) + 100, -1400), 2, 0x80c0ff, 3, 0.4, 0.3); }
    if (this.drop) {
      const D = m.drop, prev = this.drop.position.clone();
      this.drop.position.set(D.x, D.y, D.z);
      if (prev.distanceToSquared(this.drop.position) > 0.01) this.drop.lookAt(this.drop.position.clone().multiplyScalar(2).sub(prev));
      this.dtrail.push(D.x, D.y, D.z, 1.2); this.dtrail.update(dt, v.R.cam.position);
      const gl = m.glare; this.drop.userData.u.uHeat.value = 0.3 + gl * 0.5;
      this.B.glow(D.x, D.y, D.z, 40 + gl * 30, gl > 0.1 ? 0xc0d0ff : 0xffb070, 0.7 + gl * 0.4, 20); if (gl > 0.05) this.B.flare(D.x, D.y, D.z, 70 + gl * 110, 0xc8d4ff, gl * 0.6 * this.B.flash, 0.7, 20);
      if (m.beam && m.aimAt) {
        const to = m.aimAt, src = [this.barrel(), ...this.allies.slice(0, 4)];
        src.forEach((s, i) => { v.beams.add(s.x, s.y, s.z, to.x, to.y, to.z, i ? 4 : 0.5, 0x9070ff, 1.3 * m.beam, 1, 0.3); v.beams.add(s.x, s.y, s.z, to.x, to.y, to.z, i ? 1 : 0.12, 0xe0d8ff, 2 * m.beam, 1); });
        if (m.lock && dt > 0 && Math.random() < dt * 30) v.beams.flash(D, V3(D.x + rnd(400), D.y + rnd(300), D.z + rnd(400)), 2, 0xb0a0ff, 1.8, 0.12);
      }
      if (m.weapon === 'all' && m.firing && dt > 0 && Math.random() < dt * 20) { const a = this.allies[Math.floor(Math.random() * 8)]; v.beams.flash(a, D, 5, Math.random() < 0.5 ? 0x80c0ff : 0xffc080, 5, 0.3, 0.4); }
    }
  }

  // ------------------------------------------------------------ command
  makeCommand() {
    const v = this.v, m = this.m;
    for (const s of m.ships) s.s = 0.95;
    for (const s of m.ships) s.stretch = 1;
    this.armada = new Armada(v, m.ships, { maxNear: 0, mid: 1.8 }); this.armada.boomK = 0.8;
    this.ctrail = new Trail(v.root, 60, 0xffc8a0, 6);
    const grid = own(new THREE.PlaneGeometry(FIELD.w * 3, FIELD.h * 3).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=vP.xz; vec2 q=p/50.; vec2 g=abs(fract(q-.5)-.5)/fwidth(q); float l=1.-min(min(g.x,g.y),1.);
      vec2 b=abs(p)-vec2(${(FIELD.w - 20).toFixed(1)},${(FIELD.h - 10).toFixed(1)}); float e=max(b.x,b.y);
      float rim=exp(-abs(e)*.6); float out_=smoothstep(0.,10.,e)*(1.-smoothstep(10.,90.,e));
      gl_FragColor=vec4((uC*l*.06*(1.-smoothstep(-20.,0.,e))+vec3(.3,1.,.6)*(rim*.7+out_*.05))*uA,1.); }`, cu(0x60a0ff, 0.8), { side: THREE.FrontSide }), v.root, 3);
    grid.position.y = -15;
    this.lanes = m.lanes.map(x => { const o = own(new THREE.PlaneGeometry(90, FIELD.h * 2).rotateX(-Math.PI / 2), glowMat(`void main(){ float e=abs(vUv.x*2.-1.); float ch=step(.6,fract(vUv.y*10.+e*1.2-uTime)); gl_FragColor=vec4(uC*(smoothstep(.9,1.,e)*1.5+ch*.15+.06)*uA,1.); }`, cu(0xffc040, 0.8)), v.root, 3); o.position.set(x, -12, 0); return o; });
    const r = this.r;
    this.haze(Array.from({ length: 24 * this.budget }, () => [r.range(-700, 700), r.range(-300, -150), r.range(-600, 300), r.range(100, 220), r.range(0.4, 1)]), 0.6, 0.3, 4);
    this.bg = new Armada(v, formation({ y: -320, z: -800, cols: Math.round(40 * this.budget), rows: 10, dx: 80, dz: -90, s: 1.1, lit: 0.3, seed: 3, jitter: 10 }), { maxNear: 0, mid: 0 });
    for (const s of this.bg.ships) if (r() < 0.3) this.bg.kill(s, true);
    this.hunter = new Hunter(v, this.bg, { speed: 500, width: 5, pause: 0.6 }); this.hunter.pos.set(-300, -260, -900);
    this.debris = new Debris(v, Array.from({ length: Math.round(70 * this.budget) }, (_, i) => ({ x: r.range(-700, 700), y: r.range(-220, -60), z: r.range(-600, 350), r: r.range(3, 10), m: ['wreck1', 'wreck2', 'wreck3', 'shard'][i % 4], seed: i })));
  }
  commandUpdate(dt, t) {
    const v = this.v, m = this.m, p = m.p, D = m.drop;
    for (const s of m.ships) if (!s.alive && !s.state) { if (this.t > 0.1) this.armada.pierce(s, 0.35); else s.state = 2; }
    this.armada.update(dt, t); this.hunter.update(dt); this.bg.update(dt, t); this.debris.update(t, 3000, true);
    this.ctrail.push(D.x, 0, D.z, 2, D.wait > 0); this.ctrail.update(dt, v.R.cam.position);
    this.B.flare(D.x, 0, D.z, 45, 0xffd0a0, 3, 0.2); this.B.glow(D.x, 0, D.z, 10, 0xffffff, 6);
    if (D.tgt) { v.beams.add(D.x, 0, D.z, D.tgt.x, 0, D.tgt.z, 2, 0xff3020, 3, 0.7, 0.2); v.glows.add(D.tgt.x, 0, D.tgt.z, 30, 0xff3020, 2, 1); }
    const ph = this.g.next?.i ?? 3;
    for (const l of this.lanes) l.visible = ph === 1;
    if (this.g.phase === 'play' && !v.noMarks) {
      this.fx.decal('cmd', p.x, -5, p.z, m.R, m.pushing ? 1 : 0, m.pushing ? 0x60c8f0 : 0x60a0e0, 0).material.uniforms.uA.value = m.pushing ? 1.0 : 1.2;
      v.glows.add(p.x, 0, p.z, 8, 0x80e0ff, 3);
    }
    for (const s of m.ships) if (s.alive && s.out) v.glows.add(s.x, s.y, s.z, 20, 0x50ff90, 0.8);
  }

  // ------------------------------------------------------------ title
  makeTitle() {
    const v = this.v;
    this.drop = makeDrop(v.R, 3, v.root); this.drop.rotation.set(0.25, -1.9, 0, 'YXZ'); v.mirrorAt = V3();
    // ranks of the fleet receding below and behind
    const cols = Math.round(60 * Math.min(1, this.budget + 0.2));
    const ships = formation({ x: -900, y: -420, z: -700, cols, rows: 12, dx: 7000 / cols, dz: -190, s: 2.4, yaw: Math.PI - 0.9, lit: 0.5, seed: 5, jitter: 8 });
    for (const s of ships) s.y += s.j * 22 - s.x * 0.08;
    ships.push({ x: -260, y: 150, z: -700, s: 5, m: 1, yaw: -2.0, lit: 0.7 }, { x: -620, y: 40, z: -1000, s: 6, m: 2, yaw: -2.1, lit: 0.7 }, { x: 60, y: 260, z: -1300, s: 5, m: 3, yaw: -2.1, lit: 0.7 });
    this.armada = new Armada(v, ships, { maxNear: 8 });
  }

  // ------------------------------------------------------------ watched scenes
  makeScene() {
    const v = this.v, g = this.g, k = g.o.kind, look = g.o.look, r = this.r, B = Math.max(0.5, this.budget);
    if (look === 'claw') {
      this.drop = makeDrop(v.R, 1.75, v.root); this.drop.rotation.y = Math.PI * 0.5; v.mirrorAt = V3();
      this.claw = craft(v, 'claw', 1);
      this.mantis = craft(v, 'mantis', 1.5); this.mantis.position.set(0, 0, -24);
      this.armada = new Armada(v, formation({ x: -1500, y: 200, z: -2500, cols: Math.round(60 * B), rows: 20, dx: 100, dy: 90, s: 2.2, yaw: 0.5, lit: 0.3, jitter: 5 }), { maxNear: 0, mid: 0 });
      return;
    }
    if (k === 'track1') {
      // the first rank runs along x through the point struck
      const ships = formation({ x: 0, y: 0, z: -300, cols: Math.round(30 * B), rows: 10, dx: 150, dz: -170, s: 2.8, yaw: 0, lit: 0.3, seed: 2 });
      for (const s of ships) { s.x = -150 + s.i * 150; s.y = s.j * 45; s.z = -300 - s.j * 170; }
      this.first = ships[0]; this.first.spare = true; this.first.m = 2;
      this.armada = new Armada(v, ships, { near: 1500, maxNear: 24 });
      this.dtrail = new Trail(v.root, 80, 0xc8d8ff, 6, { gain: 1.2 });
      this.hunter = new Hunter(v, this.armada, { speed: 500, width: 10, pause: 0.5, life: 2.5 }); this.hunter.on = false; this.hunter.pos.set(-150, 0, -300);
      this.drop = makeDrop(v.R, 8, v.root); v.mirrorAt = V3(-400, 100, -600);
      const P = []; for (let i = 0; i < 300; i++) P.push(-1100 + r.range(-80, 80), 260 + r.range(-80, 80), -1700 + r.range(-80, 80)); points(v.root, P, { color: 0xffa060, size: 3000, a: 2 });
      return;
    }
    if (k === 'aftermath') {
      this.haze(Array.from({ length: 90 * B }, () => { const a = r() * 6.283, d = r() * 1600; return [Math.cos(a) * d * 1.3, r.range(-200, 200), -1600 + Math.sin(a) * d * 0.6, r.range(250, 600), r.range(0.3, 1)]; }), 0.7, 0.25, 4);
      const P = [], C = []; for (let i = 0; i < 6000 * B; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 1800; P.push(Math.cos(a) * d * 1.3, r.range(-250, 250) * r(), -1600 + Math.sin(a) * d * 0.6); const h = r(); C.push(1, 0.4 + h * 0.5, 0.2 + h * 0.6); }
      this.cloud = points(v.root, P, { colors: C, size: 3500, a: 3.5, max: 6 });
      for (let i = 0; i < 6; i++) this.B.light(r.range(-1200, 1200), r.range(-100, 100), r.range(-2000, -1000), 250, [0.8, 0.22, 0.05], 1e5);
      this.debris = new Debris(v, Array.from({ length: Math.round(160 * B) }, (_, i) => ({ x: r.range(-900, 900), y: r.range(-200, 200), z: r.range(-1800, -250), r: r.range(6, 30), m: ['wreck1', 'wreck2', 'wreck3', 'shard'][i % 4], seed: i })));
      this.debris.heat = 0.45; this.dtrail = new Trail(v.root, 60, 0xa0c0ff, 6);
      return;
    }
    // vectors: the record of the attack
    const ships = formation({ x: 0, y: 0, z: -1100, cols: 14, rows: 6, dx: 120, dz: 150, s: 2, yaw: Math.PI, lit: 0.25, seed: 6 });
    this.order = ships.slice().sort((a, b) => a.j - b.j || (a.j % 2 ? b.i - a.i : a.i - b.i));
    this.armada = new Armada(v, ships, { maxNear: 10 });
    this.order.slice(0, 40).forEach(s => { s.burn = 1; });
    this.drop = makeDrop(v.R, 90, v.root); this.drop.position.set(80, 220, -400); this.drop.visible = g.fx.has('reveal'); v.mirrorAt = this.drop.position.clone();
  }
  sceneUpdate(dt, t) {
    const v = this.v, g = this.g, m = this.m, k = g.o.kind, look = g.o.look;
    if (this.armada) { this.hunter?.update(dt); this.armada.update(dt, t); }
    if (look === 'claw') {
      const [a, b, c] = g.tasks, ka = a.done ? 1 : a.k, kb = b.done ? 1 : b.k, kc = c.done ? 1 : c.k;
      this.ck = damp(this.ck ?? ka, ka, 4, dt); this.cg = damp(this.cg ?? kb, kb, 4, dt); this.cs = damp(this.cs ?? kc, kc, 3, dt);
      const back = -this.cs * 8, open = lerp(1.5, 0.85, this.cg);
      this.claw.position.set(0, 0, lerp(-7, -0.6, this.ck) + back); this.claw.scale.set(open, open, 1);
      this.drop.position.z = back; this.drop.rotation.y = lerp(1.2, 0, this.cg);
      return;
    }
    if (k === 'track1') {
      const [a, b, c] = g.tasks; let q;
      if (!a.done) q = at(a); else if (!b.done) q = at(b);
      else if (!this.hit) q = at(b).lerp(V3(-230, 0, -300), smooth(c.k));
      else { this.hit += dt; q = V3(-230 + this.hit * 500, 0, -300); if (this.hit > 0.4 && !this.hunter.on) { this.hunter.on = true; this.hunter.pos.copy(q); } }
      this.drop.visible = !this.hunter.on;
      if (this.drop.visible) {
        const prev = this.drop.position.clone(); this.drop.position.copy(q);
        if (prev.distanceToSquared(q) > 0.001 && prev.lengthSq() > 0) this.drop.lookAt(q.clone().multiplyScalar(2).sub(prev));
        this.drop.userData.u.uHeat.value = 0.6; this.dtrail.push(q.x, q.y, q.z, 5); this.B.flare(q.x, q.y, q.z, 70, 0xffd0a0, 2.5, 0.4, 10); this.B.glow(q.x, q.y, q.z, 14, 0xffffff, 5, 10);
      }
      this.dtrail.update(dt, v.R.cam.position);
      return;
    }
    if (k === 'aftermath') {
      this.debris.update(t * 0.3, 4000, true); this.cloud.rotation.y = Math.sin(t * 0.02) * 0.02;
      const s = g.task('sunward'); if (s === g.next || s.done) { this.dtrail.push(s.x, s.y, s.z, 3); v.glows.add(s.x, s.y, s.z, 40, 0xc0d8ff, 4); }
      this.dtrail.update(dt, v.R.cam.position);
      return;
    }
    const n = g.tasks.filter(q => q.done).length, O = this.order;
    if (n >= 1) for (let i = 0; i < 39; i++) { const a = O[i], b = O[i + 1]; v.beams.add(a.x, a.y, a.z, b.x, b.y, b.z, n >= 3 ? 5 : 2.5, n >= 3 ? 0xff4030 : 0x60c0ff, 3, 1, n >= 2 ? 0.08 : 0); }
    if (n >= 2) { const u = (t * 6) % 39, i = Math.floor(u), q = at(O[i]).lerp(at(O[i + 1]), u - i); v.glows.add(q.x, q.y, q.z, 40, 0xffffff, 5); }
    if (this.drop.visible) { this.drop.rotation.y = t * 0.4; this.drop.userData.u.uHeat.value = 0.5; }
  }

  // ------------------------------------------------------------ shared
  handle(e) {
    const v = this.v, fx = this.fx, m = this.m, g = this.g;
    switch (e.type) {
      case 'shoot': {
        let a;
        if (this.turret) { a = this.muzzle(); this.kick = 1; }
        else { this.side = -this.side; const mk = this.ship.userData.model.marks; a = this.ship.localToWorld(V3(...(mk[this.side > 0 ? 'gunL' : 'gunR'] || [this.side * 3, 0, 5]))); }
        v.beams.flash(a, e, m.big ? 3 : this.turret ? 0.5 : 0.5, m.big ? 0x80c0ff : 0xffc070, 5, 0.15, 0.4);
        fx.glowAt(a, 0xffc070, this.turret ? 1.0 : 1.6, 0.06, 3);
        if (e.hit) this.B.spray(e.x, e.y, e.z, 8, 90, 0.8, { life: 0.5, temp: 1.2, stretch: 0.1, drag: 1.5 });
        break;
      }
      case 'boom': { if (g.mode === 'command') break; this.B.pop(e, e.s, 0xff8a30, !!e.big); const d = at(e).distanceTo(v.R.cam.position); if (d < 400) v.shake(clamp(1 - d / 400, 0.1, 0.6)); break; }
      case 'gate': if (g.mode === 'fly') { fx.wave(at(e), 0x60c0ff, m.gateR * 1.6, 0.5, 1.5); fx.burst(e, { color: 0x80d0ff, n: 20, speed: 80, size: 1.5, grav: 0, life: 0.6, up: 0 }); } else fx.wave(at(e), 0x50ff90, 30, 0.6, 1.5); break;
      case 'dragon': { const s = e.s, u = V3(...s.u);
        for (let i = -8; i <= 8; i++) { const q = at(s.c).addScaledVector(u, i * 90); this.B.spray(q.x, q.y, q.z, 30, 160, 1.2, { life: 1.6, temp: 1.35, dir: u, cone: 0.9, stretch: 0.1, drag: 1.2, delay: 0.12 + i * 0.008 }); if (i % 2 === 0) this.B.cloud(q.x, q.y, q.z, 50, { life: 5, heat: 0.7, a: 0.35, delay: 0.2, c: [0.6, 0.6, 0.65] }); }
        this.B.light(s.c.x, s.c.y, s.c.z, 200, [2.5, 2.8, 3.5], 1.2); v.shake(0.5); v.flash(0.12, [0.8, 0.85, 1]); break; }
      case 'rescued': fx.wave(at(e), 0x50ff90, 60, 0.7, 2); break;
      case 'boost': v.shake(0.15); break;
      case 'rail': { const a = this.muzzle(); v.beams.flash(a, e, 2.5, 0x80d0ff, 8, 0.5); v.beams.flash(a, e, 8, 0x4080ff, 2, 0.4); this.kick = 3; v.shake(0.35); v.flash(0.1, [0.6, 0.8, 1]); for (const s of this.allies.slice(0, 3)) v.beams.flash(s, e, 8, 0x80d0ff, 6, 0.5); break; }
      case 'clang': this.B.live.push({ k: 1, x: e.x, y: e.y, z: e.z, s: 160, t: 0, life: 0.6, c: [0.7, 0.85, 1], i: 2 * this.B.flash, seed: 0.5 }, { k: 3, x: e.x, y: e.y, z: e.z, s: 160, t: 0, life: 0.7, c: [0.7, 0.85, 1], i: 2, n: [0, 0, 0], seed: 0.2 }); this.B.spray(e.x, e.y, e.z, 150, 400, 1.5, { life: 1, temp: 1.4, stretch: 0.08, drag: 1.5 }); break;
      case 'salvo': for (let i = 0; i < 12; i++) { const a = this.muzzle().add(V3(rnd(4), rnd(2), 0)); v.beams.flash(a, V3(e.x + rnd(350), e.y + rnd(250), e.z), 1.2, 0xffa050, 5, 0.4 + i * 0.03, 0.3); } v.shake(0.3); break;
      case 'swerve': fx.wave(at(e), 0xffc890, 60, 0.4, 1.5); break;
      case 'order': (this.pings ||= []).push({ x: m.p.x, z: m.p.z, t: 0, r: m.R }); break;
      case 'burn': (this.pings ||= []).push({ x: e.x, z: e.z, t: 0, r: m.R * 1.5 }); v.shake(0.2); break;
      case 'task': if ((e.t.id === 's1' || e.t.id === 'm1') && m.F?.behind) this.glance = 4.5; break;
      case 'fail': if (this.ship) { if (m.big) this.B.detonate(m.p, this.len * 0.45); else this.B.pop(m.p, this.len, 0xff8a30, true); v.shake(1); } break;
    }
  }
  cue(c, again) {
    const v = this.v, fx = this.fx, m = this.m;
    switch (c) {
      case 'ignite': if (this.armada) { if (again) this.lit = 99; else { this.lit = Math.max(this.lit || 0, 0.01); v.flash(0.12, [0.7, 0.85, 1]); v.shake(0.3); } } break;
      case 'boom':
        if (this.endObj && m.F?.end === 'target') { this.endObj.visible = false; if (!again) { this.B.detonate(this.endObj.position, 60); v.shake(0.5); v.flash(0.15, [1, 0.8, 0.6]); } }
        else if (!again && this.ship) { const d = F(m.p.yaw, 0); this.B.detonate(at(m.p).addScaledVector(d, 600).add(V3(250, 100, 0)), 50); v.shake(0.4); }
        break;
      case 'laser': if (this.foe) { if (again) this.foe.visible = false; else { for (let i = 0; i < 8; i++) this.after(i * 0.12, () => v.beams.flash(at(m.p), this.foe.position, 8, 0x80c0ff, 6, 0.5)); this.after(1.2, () => { this.foe.visible = false; this.B.detonate(this.foe.position, 50); v.flash(0.15, [1, 0.8, 0.6]); v.shake(0.5); }); } } break;
      case 'pierce':
        if (this.first) { this.hit = 0.001; if (again) { this.armada.kill(this.first, true); this.hunter.on = true; } else { this.armada.pierce(this.first, 1.6, V3(1, 0, 0)); this.after(1.6, () => { v.shake(0.6); v.flash(0.15, [1, 0.8, 0.6]); }); } }
        else if (this.drop && !again) { const s = this.allies[0]; s.spare = false; v.beams.flash(m.drop, s, 15, 0xffc890, 6, 0.8); this.armada.pierce(s, 0.8, at(s).sub(at(m.drop)).normalize()); Object.assign(m.drop, { x: s.x, y: s.y, z: s.z }); this.after(0.8, () => { v.shake(0.7); v.flash(0.15, [1, 0.8, 0.6]); }); }
        break;
      case 'glare': if (!again) { v.flash(0.4, [0.85, 0.9, 1]); if (m.drop) this.B.live.push({ k: 1, x: m.drop.x, y: m.drop.y, z: m.drop.z, s: 350, t: 0, life: 1.5, c: [0.8, 0.88, 1], i: 2 * this.B.flash, seed: 0.1 }); } break;
      case 'rail': if (!again && m.drop) { for (const s of this.allies) v.beams.flash(s, m.drop, 10, 0x80d0ff, 8, 0.8); v.shake(0.5); } break;
      case 'swerve': if (!again) { v.flash(0.1, [1, 0.8, 0.6]); if (this.hunter) this.hunter.speed *= 1.3; } break;
      case 'collide': if (!again) { const L = m.live.slice(0, 4); for (const s of L) { s.alive = false; m.lost++; this.armada.kill(s); } v.shake(0.5); } break;
      case 'reveal': if (this.drop && this.g.o.look === 'vectors') this.drop.visible = true; break;
      case 'grip': if (!again) { fx.wave(V3(), 0xc0d8ff, 4, 0.8, 1.5); v.shake(0.2); } break;
    }
  }
  update(dt, t) {
    this.t += dt;
    if (this.drifts) for (const d of this.drifts) d.userData.tick(dt);
    for (const l of this.later) if ((l.t -= dt) <= 0) l.f();
    this.later = this.later.filter(l => l.t > 0);
    const mode = this.g.mode;
    if (mode === 'fly') this.flyUpdate(dt, t);
    else if (mode === 'guard') this.guardUpdate(dt, t);
    else if (mode === 'command') {
      this.commandUpdate(dt, t);
      this.pings = (this.pings || []).filter(q => (q.t += dt) < 0.6);
      this.pings.forEach((q, i) => { this.fx.decal('p' + i, q.x, -4, q.z, q.r * (0.3 + q.t * 1.2), 0, 0x80e0ff, 4).material.uniforms.uA.value = 1 - q.t / 0.6; });
    } else if (mode === 'title') { this.armada.update(dt, t); this.drop.rotation.y = -1.9 + Math.sin(t * 0.1) * 0.35; this.drop.position.y = Math.sin(t * 0.5) * 0.2; }
    else this.sceneUpdate(dt, t);
  }
  camera(dt, tall) {
    const m = this.m, mode = this.g.mode;
    if (mode === 'fly') return this.flyCamera(dt, tall);
    if (mode === 'guard') { const d = F(m.p.yaw, m.p.pitch), pos = V3(0, 0, 0).addScaledVector(d, -9); return { pos, look: pos.clone().addScaledVector(d, 100), fov: tall ? 80 : 62 }; }
    if (mode === 'command') {
      const asp = this.v.w / this.v.h, fov = 50, tn = Math.tan(fov * Math.PI / 360);
      if (tall) { // the long side runs up the screen
        const d = Math.max(FIELD.h / (tn * asp), FIELD.w * 0.8 / tn) * 1.05;
        return { pos: V3(d * 0.55, d * 0.85, 0), look: V3(0, 0, 0), fov };
      }
      const d = Math.max(FIELD.w / (tn * asp), FIELD.h * 0.75 / tn) * 1.02;
      return { pos: V3(0, d * 0.75, d * 0.68), look: V3(0, 0, 15), fov };
    }
    if (mode === 'title') {
      const a = 0.3 + Math.sin(this.t * 0.05) * 0.25;
      return tall ? { pos: V3(Math.sin(a) * 19, 2, Math.cos(a) * 19), look: V3(0, -6.5, 0), fov: 60 } : { pos: V3(Math.sin(a) * 12, 1.2, Math.cos(a) * 12), look: V3(-3.6, 0, 0), fov: 45, dof: 0.25, focus: 12 };
    }
    return null;
  }
}
