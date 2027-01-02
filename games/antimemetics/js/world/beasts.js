// Procedural motion for the creatures.
import * as THREE from '../gfx/three.js';
import { model } from '../gfx/models.js';
import { damp } from '../util.js';

function nest(P, child, parent) { const c = P[child], p = P[parent]; c.position.sub(p.userData.home); p.add(c); }
function rig(name, paint, s, o = {}) {
  const root = new THREE.Group(), m = model(name, paint, { own: true, ...o }); m.scale.setScalar(s); root.add(m);
  const P = m.userData.parts; for (const n in P) P[n].userData.home = P[n].position.clone();
  return { root, m, P, u: m.userData.mat.userData.u.uGlow.value };
}

// Cryptomorpha gigantes. 100 units tall at scale 1.
export class Walker {
  constructor(s = 1, paint = 0x7d7a72, seed = 0) {
    Object.assign(this, rig('walker', paint, s, { shadow: s < 1.5 })); nest(this.P, 'head', 'neck');
    this.s = s; this.ph = seed * 2.1; this.t = seed * 10; this.amp = 1; this.bend = 0; this.bendT = 0; this.u.w = 0.6;
  }
  update(dt, v = 0.25) {
    const P = this.P; this.t += dt; this.amp = damp(this.amp, v > 0 ? 1 : 0, 2, dt); this.ph += dt * v * 2.4;
    this.bend = damp(this.bend, this.bendT, 2.5, dt);
    const A = this.amp, g = this.ph;
    [['fl', 0], ['br', 0.6], ['fr', Math.PI], ['bl', Math.PI + 0.6]].forEach(([n, o]) => { P[n].rotation.x = Math.sin(g + o) * 0.16 * A; P[n].position.y = P[n].userData.home.y + Math.max(0, -Math.cos(g + o)) * 2.5 * A; });
    this.m.position.y = Math.abs(Math.sin(g)) * 0.8 * A * this.s;
    this.m.rotation.z = Math.sin(g) * 0.012 * A;
    P.neck.rotation.x = Math.sin(this.t * 0.4) * 0.04 + this.bend * 1.5; P.neck.rotation.y = Math.sin(this.t * 0.23) * 0.15 * (1 - this.bend);
    P.head.rotation.x = Math.sin(this.t * 0.5) * 0.06 - this.bend * 0.5 + (this.call || 0) * -0.6;
  }
}

export class Spider {
  constructor(s = 1, seed = 0) { Object.assign(this, rig('spider', 0x808080, s)); this.s = s; this.ph = seed; this.t = seed * 3; this.u.w = 1.5; this.u.x = 3; this.die = 0; }
  update(dt, v = 0.3) {
    this.t += dt; this.ph += dt * (1 + v * 6);
    for (let i = 0; i < 8; i++) {
      const L = this.P['l' + i], side = i < 4 ? 1 : -1, g = this.ph + (i % 2) * Math.PI + (i < 4 ? 0 : Math.PI) + i * 0.4, a = 0.3 + v;
      L.rotation.y = Math.sin(g) * 0.22 * a; L.rotation.z = side * (Math.max(0, Math.cos(g)) * 0.18 * a - this.die * 0.6);
    }
    this.m.position.y = (Math.sin(this.t * 1.7) * 0.15 - this.die * 4) * this.s;
  }
}

export class Spire {
  constructor(s = 1, seed = 0) { Object.assign(this, rig('spire', 0x808080, s, { shadow: false })); this.s = s; this.t = seed * 5; this.u.w = 2; this.u.x = 4; this.look = 0; this.lookT = 0; }
  update(dt) {
    this.t += dt; this.look = damp(this.look, this.lookT, 1.5, dt);
    this.m.rotation.z = Math.sin(this.t * 0.3) * 0.015; this.m.rotation.x = Math.sin(this.t * 0.21) * 0.012 + this.look * 0.12;
    this.P.head.rotation.x = this.look * 0.5; this.P.head.rotation.y = Math.sin(this.t * 0.4) * 0.4 * (1 - this.look);
  }
}

// Heaving organic mass.
export function heave(o, t, k = 0.04, s = 1) { o.scale.set(s * (1 + Math.sin(t * 2.1) * k), s * (1 + Math.sin(t * 2.7 + 1) * k), s * (1 + Math.sin(t * 1.9 + 2) * k)); }

export function heron(s = 1) {
  const r = rig('heron', 0x808080, s, { shadow: false }); let t = 0;
  r.update = dt => { t += dt * 5; r.P.wl.rotation.z = Math.sin(t) * 0.6; r.P.wr.rotation.z = -Math.sin(t) * 0.6; };
  return r;
}
