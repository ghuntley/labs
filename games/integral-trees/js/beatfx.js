// Effects that belong to one moment of the story.
import * as THREE from './gfx/three.js';
import { loadBody, Figure } from './gfx/actors.js';
import { model, instance } from './gfx/kit.js';
import { add, sub, madd, norm, qrot, smooth } from '../core/math.js';
import { along } from '../core/story.js';

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

export class BeatFx {
  constructor(view) { this.v = view; this.reset(); }
  reset() {
    this.kendy?.dispose(); this.kendy = null; this.kendyLoad = false;
    this.dropNet();
    for (const c of this.copters || []) c.o.removeFromParent();
    this.copters = []; this.fire = null; this.boltT = 2; this.flash = 0; this.flock = null; this.swarm = null; this.gen = (this.gen || 0) + 1; this.quakeT = 0;
    if (this.v.R.sky) this.v.R.sky.u.uFlash.value = 0;
  }

  /** A point along a moby's drawn body, which swims turned aside: negative toward the tail. */
  tail(b, z = -26) { const e = this.v.ents.get(b.id); return e ? add(e.g.position.toArray(), qrot(e.g.quaternion.toArray(), [0, 0, z])) : add(b.p, qrot(b.q, [0, 0, -z])); }
  dropNet() { if (this.net) { this.net.removeFromParent(); this.net.geometry.dispose(); this.net.material.dispose(); } this.net = null; }

  event(e) {
    const v = this.v, fx = v.fx;
    switch (e.fx) {
      case 'shake': v.cam.shake = Math.min(1, v.cam.shake + (e.amp || 0.5)); break;
      case 'splash': fx.puff(e.p, { n: 14, color: 0xc8e0f0, size: 3, speed: 8, life: 1.2 }); break;
      case 'snap': v.cam.shake = 0.5; break;
      case 'mist': for (let i = 0; i < 30; i++) { const a = add(v.cam.p, qrot(v.cam.q, [rnd(0.3), rnd(0.3), -1])); fx.emit(a, { soft: true, k: 1, v: sub(e.p, a).map(x => x * 1.2), color: 0xd0e8ff, life: 0.9, s0: 0.15, s1: 0.03, a: 0.5 }); } break;
      case 'split': v.cam.shake = 1; v.flashA = 1; fx.explode([0, 0, -40], 12); fx.explode([60, 0, -80], 10); fx.explode([-60, 0, -80], 10); break;
      case 'copters': {
        const g = this.gen;
        model('i_seed').then(md => { if (g !== this.gen) return; for (let i = 0; i < 14; i++) { const o = instance(md, { shadow: false }); o.scale.setScalar(1.5); o.position.set(e.p[0] + rnd(), e.p[1] + rnd(), e.p[2] + rnd()); v.root.add(o); this.copters.push({ o, t: 0, vel: [rnd(4), 3 + Math.random() * 5, rnd(4)] }); } });
        break;
      }
    }
  }

  draw(c, dt, o = {}) {
    const v = this.v, fx = v.fx, F = c.fx, refs = v.sc.refs, t = v.time, me = c.me, cam = v.cam;

    if (refs.winch !== undefined && c.active.some(t => t.t === 'work')) refs.winch = Math.max(refs.winch, 0.5 + (c.s.work || 0));

    // copter seeds
    for (const k of this.copters) { k.t += dt; k.o.position.x += k.vel[0] * dt; k.o.position.y += k.vel[1] * dt; k.o.position.z += k.vel[2] * dt; k.o.rotation.y += dt * 20; if (k.t > 6) k.o.removeFromParent(); }
    this.copters = this.copters.filter(k => k.t <= 6);

    // the burning hand
    if (F.fire && Array.isArray(F.fire)) {
      if (!this.fire) {
        this.fire = []; const tr = c.w.tr;
        for (let i = 0; i < 9; i++) {
          let p = add(F.fire, [rnd(25), rnd(30), 8 + rnd(8)]), dir = [0, 0.3, 1];
          if (tr) { const a = Math.atan2(F.fire[2] - tr.z, F.fire[0] - tr.x) + rnd(0.3); dir = [Math.cos(a), 0.6, Math.sin(a)]; p = [tr.x + Math.cos(a) * (tr.r + 3), F.fire[1] + rnd(35), tr.z + Math.sin(a) * (tr.r + 3)]; }
          const e = fx.emitter('fire', p, 5 + Math.random() * 5); e.dir = dir; this.fire.push(e);
        }
      }
    } else if (this.fire) { for (const e of this.fire) e.on = false; this.fire = null; }

    if (F.quake) {
      cam.shake = Math.max(cam.shake, 0.35 * F.quake + 0.15 * Math.sin(t * 3) * F.quake);
      if (c.w.tr && Math.random() < dt * 12) { const a = rnd(1), p = c.w.on(a, me.p[1] + rnd(80), 3); fx.puff(p, { n: 2, color: 0x8a7058, size: 8, speed: 6, life: 2.5, v: [0, 0, 6] }); }
    }

    // the tree parts
    if (refs.halves) {
      // a violent break that eases into a long fall, so both halves stay in sight
      const s = F.split || 0, e0 = Math.min(s, 4), u = s - e0, d = e0 * e0 * 6 + e0 * 10 + 52 * 2.2 * (1 - Math.exp(-u / 2.2)) + 6 * u;
      refs.halves.forEach((h, i) => { const k = i ? -1 : 1; h.position.y = k * d; h.position.x = -k * d * 0.3; h.rotation.z = k * Math.min(0.2, s * 0.02); h.userData.cap.visible = s > 0; });
      if (refs.hand) refs.hand.visible = !s;
      if (refs.dress) refs.dress.visible = !s;
      for (const e of fx.emitters) if (e.kind === 'fire') { e.home ||= [...e.p]; const k = e.home[1] < 0 ? -1 : 1; e.p = [e.home[0] - k * d * 0.3, e.home[1] + k * d, e.home[2]]; }
      if (s) {
        this.splitAcc = (this.splitAcc || 0) + dt * 60; const n = Math.floor(this.splitAcc); this.splitAcc -= n;
        const fade = Math.max(0.5, 1 - s / 14);
        for (const k of [1, -1]) {
          const p = [-k * d * 0.3, k * d, -100];
          fx.glow(p, 0xff6020, 150, 1.2, 0.5 * fade);
          for (let i = 0; i < n; i++) {
            for (let j = 0; j < 2; j++) if (Math.random() < fade) fx.emit(add(p, [rnd(75), -k * 5, rnd(75)]), { k: 2, v: [rnd(25), -k * (40 + Math.random() * 50), rnd(25)], color: j ? 0xff6020 : 0xff8a30, i: 1.6, life: 0.9 + Math.random() * 0.8, s0: 18 + Math.random() * 22, s1: 10 });
            if (Math.random() < 0.3) fx.emit(add(p, [rnd(90), -k * 20, rnd(90)]), { soft: true, k: 1, v: [rnd(40), -k * 25, rnd(40)], color: 0x5a4c44, life: 3, s0: 30, s1: 90, a: 0.28 });
            if (Math.random() < 0.5 * fade) fx.emit(add(p, [rnd(80), 0, rnd(80)]), { k: 4, v: [rnd(120), -k * 60 + rnd(60), rnd(120)], color: 0xffa040, i: 4, life: 1.5, s0: 2, s1: 0.5 });
          }
        }
        cam.shake = Math.max(cam.shake, 0.5 - s * 0.08);
      }
    }

    // storm
    if (F.storm) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = 2.5 + Math.random() * 4; this.flash = 1;
        let p = add(cam.p, [200 + rnd(150), 300, rnd(300)]);
        for (let i = 0; i < 9; i++) { const q = add(p, [rnd(40), -70, rnd(40)]); fx.beam(p, q, 0xb0c8ff, 3, 0.3); if (i % 3 === 1) fx.beam(q, add(q, [rnd(120), -100, rnd(120)]), 0xb0c8ff, 1.5, 0.25); p = q; }
        o.onThunder?.();
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3);
    v.R.sky.u.uFlash.value = this.flash * (0.6 + 0.4 * Math.sin(t * 60)) * 0.5 * v.opts.flash;

    // the silver flower
    if (refs.flower) {
      refs.flower.set(F.bloom !== undefined ? smooth(F.bloom) : F.plume ? 1 : 0.15);
      refs.plume.on = !!F.plume;
      if (F.plume) fx.glow(refs.plume.p, 0xfff0d0, 90, 1.5, 0.7);
    }

    // a line to follow
    if (F.guide) {
      const pts = F.guide.map(k => c.w.marks[k]);
      for (let i = 0; i < pts.length - 1; i++) fx.line(add(pts[i], [0, -1.5, 0]), add(pts[i + 1], [0, -1.5, 0]), 0xffd070, 0.03, 0.6, 2);
      for (let i = 0; i < 12; i++) fx.glow(add(along(pts, (t * 0.08 + i / 12) % 1), [0, -1.5, 0]), 0xffd070, 0.25, 3);
    }

    // towed
    if (c.tether) {
      const b = c.tether.b, tail = this.tail(b);
      const from = v.third ? me.p : add(cam.p, qrot(cam.q, [-0.5, -0.8, -0.6]));
      fx.line(from, tail, 0x8a7a60, 0.012);
      for (const k in c.cast) if (c.cast[k].id % 2) fx.line(c.cast[k].p, tail, 0x8a7a60, 0.03, 0.7);
    }

    // harpoon fingers trail back to the moby
    const moby = c.s.moby || (c.boss?.kind === 'moby' ? c.boss : null);
    if (moby) for (const b of c.sim.bodies) if (b.alive && b.kind === 'mobyhand') fx.line(b.p, this.tail(moby, 20), 0x707888, 0.25);

    // netted on the hull
    if (F.net) {
      if (!this.net) {
        // a knotted net of rope thrown over the hull
        const at = (i, j) => { const a = (i + (j % 2) * 0.5) / 16 * Math.PI * 2, e = j / 7 * 1.75, sag = 1 - 0.05 * Math.sin(i * 1.7 + j); return new THREE.Vector3(Math.cos(a) * Math.sin(e) * 5.5 * sag, Math.cos(e) * 4.6 * sag, Math.sin(a) * Math.sin(e) * 8.5 * sag); };
        const P = [], N = [], I = [], up = new THREE.Vector3(), side = new THREE.Vector3(), d = new THREE.Vector3();
        const rope = (a, b) => {
          d.subVectors(b, a).normalize(); side.crossVectors(d, a).normalize(); up.crossVectors(side, d);
          const o = P.length / 3;
          for (const c of [a, b]) for (let k = 0; k < 4; k++) { const t = k * 1.5708, n = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t)); P.push(c.x + n.x * 0.022, c.y + n.y * 0.022, c.z + n.z * 0.022); N.push(n.x, n.y, n.z); }
          for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; I.push(o + k, o + k2, o + 4 + k, o + k2, o + 4 + k2, o + 4 + k); }
        };
        for (let j = 1; j < 7; j++) for (let i = 0; i < 16; i++) { const o = j % 2; rope(at(i, j), at(i, j + 1)); rope(at(i, j), at(i + (o ? 1 : -1), j + 1)); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
        this.net = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9a8868, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false }));
        v.root.add(this.net);
      }
      const b = c.s.carm; if (b) { this.net.position.set(...add(me.p, qrot(b.q, [0, -1.2, -1]))); this.net.quaternion.set(...b.q); }
    } else if (this.net) this.dropNet();

    // drifting life
    const sw = refs.swarm;
    if (sw) {
      this.swarm ||= Array.from({ length: sw.thin ? 60 : 160 }, () => [rnd(sw.s), rnd(sw.s * 0.6), rnd(sw.s), Math.random() * 6]);
      for (const s of this.swarm) fx.glow([sw.p[0] + s[0] + Math.sin(t * 0.3 + s[3]) * 8, sw.p[1] + s[1] + Math.sin(t * 0.5 + s[3] * 2) * 5, sw.p[2] + s[2] + Math.cos(t * 0.4 + s[3]) * 8], sw.thin ? 0xc0e0ff : 0xffb060, 0.5, 2.5, 0.4 + 0.4 * Math.sin(t * 2 + s[3] * 5));
    }
    if (F.flock) {
      this.flock ||= Array.from({ length: 70 }, () => [rnd(120), rnd(200), rnd(120), Math.random() * 6]);
      const a = c.w.marks.launch, d = norm(sub(c.w.marks.far, a));
      for (const s of this.flock) { const u = ((s[1] + t * 45) % 700 + 700) % 700 - 250, p = add(madd(a, d, u), [s[0], s[2] * 0.5, s[2]]); fx.streak(madd(p, d, -14), p, 0xffc070, 0.5, 3); fx.glow(p, 0xffd090, 1.6, 3); }
    }

    // Kendy in the window
    if (F.kendy > 0) {
      if (!this.kendy && !this.kendyLoad) {
        this.kendyLoad = true; const g = this.gen;
        loadBody('kendy').then(def => { if (g !== this.gen) return; this.kendy = new Figure(def, { ghost: 1, aura: 0x60a0ff, scale: 8 }); this.kendy.root.position.set(0, -3.0, -12); v.root.add(this.kendy.root); }).catch(() => {});
      }
      if (this.kendy) {
        this.kendy.root.visible = true;
        const k = F.kendy * (0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7));
        this.kendy.u.uAura.value.setRGB(0.35 * k, 0.7 * k, 1.4 * k);
        this.kendy.update(dt, { pose: 'stand', talk: o.speaker === 'kendy', mouth: o.mouth });
        fx.glow([0, 1.2, -12.5], 0x4080ff, 5, 0.4 * k, 0.5);
      }
    } else if (this.kendy) this.kendy.root.visible = false;

    // reentry
    if (F.reentry) {
      const nose = add(me.p, qrot(me.q, [0, 0, -9]));
      fx.glow(nose, 0x5090ff, 7, 1.5, 0.5);
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * 6.283, o = qrot(me.q, [Math.cos(a) * 4.5, Math.sin(a) * 3.8, -5]);
        fx.emit(add(me.p, o), { k: 4, v: me.v.map((x, j) => x * 0.3 + o[j] * 2), color: i % 2 ? 0x4080ff : 0x90c8ff, i: 2.5, life: 0.35, s0: 0.35, s1: 0.1 });
      }
      cam.shake = Math.max(cam.shake, 0.25);
    }
    if (F.view === 'burn' && Math.random() < 0.8) fx.emit([rnd(8), rnd(6), -40], { k: 4, v: [0, 0, 120], color: 0xc0d8ff, i: 2, life: 0.3, s0: 0.1 });
    if (F.wind && Math.random() < dt * 6) { const p = add(cam.p, add(qrot(cam.q, [rnd(20), rnd(10), -25]), [30, 0, 0])); fx.emit(p, { k: 4, v: [-60, 0, 0], color: 0xfff0d0, i: 0.5, life: 1, s0: 0.06, a: 0.5 }); }
  }
}
