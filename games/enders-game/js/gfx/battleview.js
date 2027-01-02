// Draws a Battle: stars, soldiers, beams and the chase camera.
import * as THREE from './three.js';
import { Batch } from './kit.js';
import { Figure } from './actors.js';
import { Streaks, Glows } from './streaks.js';
import { makeGate } from './spells.js';
import { glowMat, cu } from './scenery.js';
import { decalMesh } from './decals.js';
import { ROOM } from '../battle.js';
import { colorsOf } from '../cast.js';
import { T } from '../tuning.js';
import { clamp, damp, lerp, rng, turn } from '../util.js';

export const BATTLE_MODELS = ['star'];
export const BATTLE_BODIES = ['flashender', 'flasha', 'flashb', 'flashc', 'flashd', 'soldier'];
const V = () => new THREE.Vector3();
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const FOE = 0xff4a3a, ALLY = 0x60c8ff, ICE = 0x90d0ff;
const RIVAL = ['Rivals', 0x5a6070, 0xc04040, 0xff5040];

export class BattleView {
  constructor(view, G) {
    this.v = view; this.G = G; this.fx = view.fx; this.R = view.R;
    this.root = new THREE.Group(); view.root.add(this.root);
    this.beams = new Streaks(this.root, 160); this.glows = new Glows(this.root, 200);
    this.figs = new Map(); this.balls = new Map(); this.a = V(); this.b = V(); this.eye = V(); this.t = 0; this.roll = 0; this.dist = T.brCamM; this.spin = 0; this.kick = 0;
    const M = G.M, lite = this.R.q.density < 0.7;
    this.lite = lite;
    this.mine = colorsOf(G.me.side ? M.foe : M.army); this.theirs = M.foe === M.army ? RIVAL : colorsOf((G.me.side ? M.army : M.foe) || 'griffin');
    this.myBeam = this.mine[3]; this.foeBeam = FOE;
    if (!G.me.side && (M.army === 'sal' || M.army === 'dragon')) this.foeBeam = 0xff3060;

    // stars
    const batch = new Batch(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(G.stars.length * 7 + 3), decals = [];
    for (const s of G.stars) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.hx === s.hz ? Math.floor(r() * 4) * Math.PI / 2 : 0);
      batch.add(view.K.star, m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.hx, s.hy, s.hz)).clone());
      const k = Math.min(s.hx, s.hy, s.hz) * 0.5;
      decals.push({ k: r.pick(['number', 'hazard', 'chevrons', 'caution']), x: s.x, y: s.y, z: s.z + s.hz * 1.01, w: k, h: k, ry: 0, a: 0.8 });
      decals.push({ k: r.pick(['number', 'fleet', 'warning']), x: s.x, y: s.y, z: s.z - s.hz * 1.01, w: k, h: k, ry: Math.PI, a: 0.8 });
      decals.push({ k: 'scorch', x: s.x + s.hx * 1.0, y: s.y + r.range(-1, 1), z: s.z + r.range(-1, 1), w: k * 1.6, h: k * 1.6, ry: Math.PI / 2, a: 0.6 });
    }
    batch.build(this.root, 200);
    if (decals.length && view.decalMat) { const d = decalMesh(decals, view.decalMat); if (d) this.root.add(d); }

    this.rings = G.rings.map((R, i) => {
      const o = makeGate(R.door ? 0x60ff90 : 0xffc860, R.r); o.position.set(R.x, R.y, R.z);
      const prev = G.rings[i - 1] || G.me; o.lookAt(R.x + (R.x - prev.x), R.y + (R.y - prev.y), R.z + (R.z - prev.z)); this.root.add(o); return o;
    });
    if (G.goal === 'rush') {
      this.form = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), glowMat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,3.)*uA,1.); }', cu(0xffa050, 0.35)));
      this.form.userData.own = this.form.userData.ownMat = true; this.root.add(this.form);
    }
    this.ballGeo = new THREE.SphereGeometry(0.7, 20, 14);
    const gates = view.sc.hooks.gates || [];
    gates.forEach((g, i) => g?.material.uniforms.uC.value.set(i !== G.me.side ? this.foeBeam : this.myBeam));
    this.named = 0;
    this.update(0);
  }

  body(u) {
    const G = this.G;
    if (u.me) return 'flashender';
    if (u.rival) return 'flasha';
    if (u.chase) return ['kid2', 'kid3', 'kid1'][u.id % 3];
    if (u.side === G.me.side && !u.extra && G.goal !== 'match' && this.named < (this.lite ? 1 : 4)) return ['flashb', 'flashd', 'flasha', 'flashc'][this.named++];
    if (u.seat || G.goal === 'match') return ['flasha', 'flashb', 'flashc', 'flashd'][(u.seat || u.id) % 4];
    return 'soldier';
  }
  fig(u) {
    let e = this.figs.get(u.id); if (e) return e;
    const G = this.G, b = this.body(u), def = this.v.B[b] || this.v.B.soldier;
    const colors = u.side && G.M.foe === G.M.army ? RIVAL : u.chase ? colorsOf(['sal', 'condor', 'tiger'][u.id % 3]) : colorsOf(u.army);
    const f = new Figure(def, { colors, scale: u.me ? 1 : 0.95 + (u.id % 5) * 0.03, shadow: u.me || (!this.lite && u.id % 2 === 0), seed: u.id * 1.7, aura: u.side === G.me.side ? ALLY : FOE });
    f.root.rotation.order = 'YXZ'; this.root.add(f.root);
    e = { f, u, yaw: u.yaw, pitch: 0, ice: 0, legs: 0, flash: 0, acc: (u.id % 4) * 0.01, tumble: rnd(0.6), pose: '' };
    this.figs.set(u.id, e); return e;
  }

  handle(e) {
    const G = this.G, fx = this.fx, v = this.v, me = G.me;
    switch (e.type) {
      case 'launch': this.kick = 1; fx.wave(this.a.set(me.x, me.y, me.z), this.myBeam, 1.8, 0.3, 0.8); fx.burst(this.a, { color: this.myBeam, n: 14, speed: 4, grav: 0, life: 0.5, size: 0.07 }); break;
      case 'bump': v.shake(Math.min(0.4, e.v / 40)); fx.burst(this.a.set(me.x, me.y, me.z), { color: 0xc0d0ff, n: 8, speed: 3, grav: 0, life: 0.3 }); break;
      case 'fire': { const f = this.figs.get(me.id); if (f) { f.f.muzzle(this.a); fx.glowAt(this.a, this.myBeam, 0.5, 0.1, 4); } break; }
      case 'froze': {
        const u = e.u, p = this.a.set(u.x, u.y, u.z), c = u.ball ? 0xff4030 : ICE;
        if (e.mine || u.ball || Math.random() < 0.6) {
          fx.wave(p, c, e.mine ? 3 : 2, 0.45, 1.3); fx.glowAt(p, c, e.mine ? 2.5 : 1.5, 0.25, 3);
          fx.burst(p, { color: c, n: e.mine ? 28 : 10, speed: e.mine ? 7 : 4, grav: 0, life: 0.7, size: 0.08 });
        }
        const f = this.figs.get(u.id); if (f) f.flash = 1;
        if (e.mine) { v.shake(0.18); this.R.flashLight(p, c, 30, 14, 0.3); if (G.goal !== 'match' && (G.kills === G.need || (G.goal === 'army' && G.active(1) === 0))) v.slow = 0.7; }
        break;
      }
      case 'struck': v.hurtV = Math.max(v.hurtV, 0.35); v.shake(0.12); break;
      case 'hurt': v.hurtV = 1; v.shake(0.6); fx.burst(this.a.set(me.x, me.y, me.z), { color: ICE, n: 30, speed: 6, grav: 0, life: 0.8, size: 0.08 }); fx.wave(this.a, ICE, 4, 0.5); break;
      case 'thawed': v.snap = true; fx.wave(this.a.set(me.x, me.y, me.z), 0xffc080, 3, 0.5); break;
      case 'foeThaw': fx.wave(this.a.set(e.u.x, e.u.y, e.u.z), 0xff8040, 3, 0.5); break;
      case 'ring': fx.wave(this.a.set(e.q.x, e.q.y, e.q.z), 0xffc860, e.q.r * 1.6, 0.5, 1.5); fx.burst(this.a, { color: 0xffc860, n: 24, speed: 8, grav: 0, life: 0.7, size: 0.12 }); break;
      case 'spin': fx.wave(this.a.set(me.x, me.y, me.z), 0xc0e0ff, 1.8, 0.35, 0.8); break;
      case 'shield': if (e.on) fx.wave(this.a.set(me.x, me.y, me.z), ICE, 2, 0.3); break;
      case 'order': fx.wave(this.a.set(me.x, me.y, me.z), this.myBeam, 8, 0.6, 1); break;
      case 'overheat': fx.puff(this.a.set(me.x, me.y, me.z), { n: 5, color: 0x909090, size: 0.4 }); break;
      case 'rush': v.flash(0.3, 0xffa050); break;
      case 'won': if (G.cap >= 1) { const g = G.gate(0); fx.wave(this.a.set(g.x, g.y, g.z), this.myBeam, 16, 1, 2); fx.burst(this.a, { color: this.myBeam, n: 60, speed: 14, grav: 0, life: 1.2, size: 0.15 }); } v.flash(0.25, this.myBeam); break;
    }
  }

  update(dt) {
    const G = this.G, me = G.me, cam = this.R.cam.position, t = this.t += dt, marks = !this.v.noMarks;
    this.kick = Math.max(0, this.kick - dt * 2);
    for (const [id, e] of this.figs) if (e.u.gone || !G.units.includes(e.u)) { e.f.dispose(); this.figs.delete(id); }
    for (const u of G.units) {
      if (u.gone) continue;
      const e = this.fig(u), f = e.f;
      const d = Math.hypot(u.x - cam.x, u.y - cam.y, u.z - cam.z);
      f.root.visible = u.wait <= 0 && (u.me ? !this.v.hideHero && d > 0.9 : d > 1.3 || !!this.v.cine);
      if (!f.root.visible) continue;
      const sp = Math.hypot(u.vx, u.vy, u.vz), mine = u.side === me.side, aiming = u.me ? G.armed && (G.firing || G.lock) : !!u.tgt;
      let pose = u.out ? 'stiff' : u.me && G.shield ? 'shield' : aiming ? 'aim' : sp > 6 ? 'dive' : u.guard || (u.slot !== undefined && !G.stage) ? 'shield' : G.armed && !u.pal && !u.chase ? 'aim' : 'dive';
      if (u.chase) pose = 'dive';
      e.yaw = u.me ? u.yaw : turn(e.yaw, u.yaw, 10, dt || 1); e.pitch = damp(e.pitch, u.out ? e.pitch : u.pitch, u.me ? 20 : 8, dt || 1);
      e.ice = damp(e.ice, u.out ? 1 : Math.max(0, u.hp - 0.5) * 1.2, 10, dt || 1);
      e.legs = damp(e.legs, u.out || pose === 'shield' ? 1 : Math.min(1, u.hp * 2), 10, dt || 1);
      f.ice(e.legs, e.ice);
      e.flash = Math.max(0, e.flash - dt * 5); f.flash = e.flash * 0.8 * this.v.opts.flash + (u.hitT < 0.05 && !u.out ? 0.12 * this.v.opts.flash : 0);
      f.pulse = u.wind > 0 ? 1 : u.fire > 0 ? 0.5 : 0;
      f.aura = u.me && this.v.g.courage > 0 ? 0.3 : u.seat ? 0.15 : 0;
      f.root.position.set(u.x, u.y, u.z);
      let roll = 0;
      if (u.out) { e.tumbleA = (e.tumbleA || 0) + dt * e.tumble; roll = e.tumbleA; } else e.tumbleA = 0;
      if (u.me) { if (G.spinT > 0) this.spin = (1 - G.spinT / T.spinS) * Math.PI * 4; else this.spin = 0; roll += this.spin + this.roll; }
      f.root.rotation.set(-e.pitch * (pose === 'aim' ? 0.8 : 1), e.yaw, roll, 'YXZ');
      e.acc += dt;
      const every = u.me ? 0 : d > 30 ? 0.1 : d > 16 || this.lite ? 0.05 : 0;
      if (e.acc >= every || !f.init || pose !== e.pose) { f.update(e.acc, { pose, kick: u.me ? (G.firing ? 1 : 0) : u.fire > 0 ? 1 : 0 }); e.acc = 0; e.pose = pose; f.root.updateMatrixWorld(true); }

      // beams
      const col = mine ? this.myBeam : this.foeBeam;
      if (u.me && G.firing) {
        f.muzzle(this.a);
        if (G.lock) this.b.set(G.lock.x, G.lock.y + (G.lock.ball ? 0 : 0.15), G.lock.z);
        else { const [ax, ay, az] = G.aim, L = G.beamLen || T.beamRangeM; this.b.set(me.x + ax * L, me.y + ay * L, me.z + az * L); }
        this.beam(col, 0.07, 4, !!G.lock, dt);
      } else if (!u.me && u.tgt && !u.out) {
        f.muzzle(this.a);
        if (u.wind > 0 && u.tgt.me) { // the warning before a burst
          if (!marks) continue;
          const k = 1 - u.wind / T.foeWindupS; this.glows.add(this.a.x, this.a.y, this.a.z, 0.3 + k * 0.6, FOE, 3); this.glows.add(this.a.x, this.a.y, this.a.z, 1.6 - k, FOE, 2, 1);
          this.beams.add(this.a.x, this.a.y, this.a.z, me.x, me.y, me.z, 0.012, FOE, 1.5, 0.5);
        } else if (u.fire > 0) {
          const o = u.miss ? 1.6 : 0; this.b.set(u.tgt.x + o, u.tgt.y + 0.1 + o * 0.5, u.tgt.z);
          this.beam(col, u.tgt.me ? 0.06 : 0.04, u.tgt.me ? 4 : 2.5, !u.miss && (u.tgt.me || d < 30), dt);
        }
      } else if (u.remote && u.firing) {
        f.muzzle(this.a); const cp = Math.cos(u.pitch); this.b.set(u.x + Math.sin(u.yaw) * cp * 25, u.y + Math.sin(u.pitch) * 25, u.z + Math.cos(u.yaw) * cp * 25); this.beam(col, 0.05, 3, false, dt);
      }
      // who is who, by shape as well as colour
      if (marks && !u.me && !u.out && !u.extra && G.goal !== 'targets') {
        const s = clamp(d * 0.012, 0.18, 0.6);
        if (mine) this.glows.add(u.x, u.y + 1.1, u.z, s, ALLY, 1.6, 1);
        else this.glows.add(u.x, u.y + 1.1, u.z, s * 1.2, FOE, 1.8, 2);
      }
      if (sp > 9 && dt > 0 && Math.random() < dt * 30) this.fx.emit(u.x + rnd(0.2), u.y + rnd(0.2), u.z + rnd(0.2), { color: col, i: 1.5, s0: 0.12, s1: 0, life: 0.4, a: 0.6 });
    }
    if (marks && G.lock && !G.lock.gone) { const l = G.lock; this.glows.add(l.x, l.y, l.z, 1.3 - l.hp * 0.5, l.hp > 0.6 ? 0xffffff : this.myBeam, 1.6, 1); }

    // target balls whiten to red
    for (const [id, b] of this.balls) if (b.userData.t.gone) { b.material.dispose(); this.root.remove(b); this.balls.delete(id); }
    for (const q of G.targets) {
      let b = this.balls.get(q.id);
      if (!b) { b = new THREE.Mesh(this.ballGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, roughness: 0.3 })); b.userData.t = q; this.root.add(b); this.balls.set(q.id, b); }
      b.position.set(q.x, q.y, q.z); b.material.color.setRGB(1, 1 - q.hp * 0.9, 1 - q.hp * 0.95); b.material.emissive.copy(b.material.color).multiplyScalar(0.8 + q.hp);
      b.scale.setScalar(1 + Math.sin(t * 4 + q.id) * 0.04);
      this.glows.add(q.x, q.y, q.z, 2, q.hp > 0.3 ? 0xff5040 : 0xffffff, 0.6);
    }
    G.rings.forEach((R, i) => {
      const o = this.rings[i]; o.visible = !R.st && i <= G.ri + 1 && (marks || i === G.ri);
      if (o.visible) { o.userData.mat.uniforms.uA.value = i === G.ri ? 1.4 + R.k : 0.35; o.scale.setScalar(i === G.ri ? 1 + Math.sin(t * 5) * 0.03 - R.k * 0.3 : 1); }
    });
    if (this.form) { this.form.visible = !G.stage && marks; this.form.position.set(G.form.x, G.form.y, G.form.z); }
    const gates = this.v.sc.hooks.gates;
    if (gates) { if (gates[1]) gates[1].material.uniforms.uA.value = 0.8 + G.cap * 3; if (gates[0]) gates[0].material.uniforms.uA.value = 0.8 + G.foeCap * 3; }
    this.beams.update(dt); this.glows.update();
  }
  beam(col, w, i, hit, dt) {
    const a = this.a, b = this.b;
    this.beams.add(a.x, a.y, a.z, b.x, b.y, b.z, w * (0.85 + Math.random() * 0.3), col, i, 1, 1.5);
    this.glows.add(a.x, a.y, a.z, w * 5, col, 2);
    this.glows.add(b.x, b.y, b.z, w * (hit ? 12 : 7), col, 2);
    if (hit && dt > 0 && Math.random() < dt * 25) this.fx.emit(b.x, b.y, b.z, { color: col, i: 3, vx: rnd(3), vy: rnd(3), vz: rnd(3), s0: 0.06, s1: 0, life: 0.35, drag: 2 });
  }

  camera(dt, portrait) {
    const G = this.G, me = G.me, v = this.v, [ax, ay, az] = G.aim, rx = -Math.cos(G.yaw), rz = Math.sin(G.yaw);
    const sp = Math.hypot(me.vx, me.vy, me.vz), side = me.vx * rx + me.vz * rz;
    this.roll = damp(this.roll, clamp(-side * 0.04, -0.35, 0.35), 6, dt);
    // up vector of the view
    const ux = -Math.sin(G.yaw) * Math.sin(G.pitch), uy = Math.cos(G.pitch), uz = -Math.cos(G.yaw) * Math.sin(G.pitch);
    const sh = T.brShoulderM * (portrait ? 0.75 : 1), lift = portrait ? 0.5 : 0.55;
    let want = (T.brCamM + (me.out ? 2 : 0) + clamp((sp - 8) / 10, 0, 1) * 1.2 * v.opts.motion) * (portrait ? 1.25 : 1);
    const px = me.x + rx * sh + ux * lift, py = me.y + uy * lift, pz = me.z + rz * sh + uz * lift;
    // keep the pivot and the camera out of stars and walls
    const pl = Math.hypot(px - me.x, py - me.y, pz - me.z), pk = Math.min(1, Math.max(0, G.ray(me.x, me.y, me.z, (px - me.x) / pl, (py - me.y) / pl, (pz - me.z) / pl, pl + 0.3) - 0.3) / pl);
    const ox = lerp(me.x, px, pk), oy = lerp(me.y, py, pk), oz = lerp(me.z, pz, pk);
    want = Math.max(0.4, Math.min(want, G.ray(ox, oy, oz, -ax, -ay, -az, want + 0.4) - 0.4));
    this.dist = v.snap || want < this.dist ? want : damp(this.dist, want, 5, dt);
    this.eye.set(ox - ax * this.dist, oy - ay * this.dist, oz - az * this.dist);
    this.eye.x = clamp(this.eye.x, -ROOM.x + 0.3, ROOM.x - 0.3); this.eye.y = clamp(this.eye.y, -ROOM.y + 0.3, ROOM.y - 0.3); this.eye.z = clamp(this.eye.z, -ROOM.z + 0.3, ROOM.z - 0.3);
    const fov = (T.brFovDeg + (T.brFovKickDeg * Math.max(G.kick, clamp((sp - 9) / 10, 0, 1))) * v.opts.motion) * (portrait ? 1.2 : 1);
    return { pos: this.eye.clone(), look: new THREE.Vector3(this.eye.x + ax * 20, this.eye.y + ay * 20, this.eye.z + az * 20), fov, roll: this.roll * 0.12 * v.opts.motion };
  }

  dispose() {
    for (const e of this.figs.values()) e.f.dispose();
    for (const b of this.balls.values()) b.material.dispose();
    this.ballGeo.dispose(); this.beams.dispose(); this.glows.dispose();
    this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); });
    for (const g of this.v.sc.hooks.gates || []) if (g) g.material.uniforms.uA.value = 0.8;
    this.root.removeFromParent();
  }
}
export const bodiesFor = (m) => (m === 'nova' ? [...BATTLE_BODIES, 'kid1', 'kid2', 'kid3'] : BATTLE_BODIES);
