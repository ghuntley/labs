// Four-legged animals, animated procedurally.
import * as THREE from '../gfx/three.js';
import { actorQuality, loadActor } from './skin.js';

const qa = new THREE.Quaternion();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Animal {
  constructor(asset, id) {
    this.id = id; const d = asset.d;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.bones = d.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    this.by = {};
    d.bones.forEach((n, i) => {
      const p = d.par[i], j = d.joints[i]; this.by[n] = this.bones[i];
      if (p < 0) { this.bones[i].position.set(...j); this.body.add(this.bones[i]); }
      else { const q = d.joints[p]; this.bones[i].position.set(j[0] - q[0], j[1] - q[1], j[2] - q[2]); this.bones[p].add(this.bones[i]); }
    });
    this.hipY = d.joints[0][1];
    this.root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.bones);
    for (const p of asset.parts) { const m = new THREE.SkinnedMesh(p.g, p.m); m.bind(skel, new THREE.Matrix4()); m.castShadow = actorQuality.shadows; m.receiveShadow = !!d.beast && actorQuality.shadows; m.frustumCulled = false; this.body.add(m); }
    this.quad = !!this.by['L UpperArm']; this.t = Math.random() * 9; this.phase = 0; this.speed = 0; this.graze = 0; this.w = 0;
    this.kind = d.kind || null; this.rest = d.poses?.[d.rest] || null; this.seat = this.rest ? 1 : 0; this.still = 9; this.run = 0;
    this.tail = d.bones.filter(n => n.startsWith('Tail'));
    if (this.rest) this.seatQ = this.bones.map(b => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(this.rest.r[b.name] || [0, 0, 0]))));
  }
  dispose() { this.body.children.find(c => c.skeleton)?.skeleton.dispose(); }
  r(n, x, y = 0, z = 0) { const b = this.by[n]; if (b) b.rotation.set(x, y, z); }
  update(dt) {
    if (this.kind) return this.prowl(dt);
    this.t += dt; this.w = damp(this.w, this.speed > 0.05 ? 1 : 0, 8, dt);
    const stride = this.hipY * (this.speed > 3 ? 5 : 2.2);
    this.phase += dt * this.speed / stride * Math.PI * 2;
    const run = this.speed > 3, A = (run ? 0.7 : 0.4) * this.w, ph = this.phase;
    const leg = (u, l, o) => { const s = Math.sin(ph + o); this.r(u, -s * A); this.r(l, Math.max(0, Math.cos(ph + o)) * A * 1.3); };
    if (this.quad) {
      leg('L Thigh', 'L Calf', 0); leg('R Thigh', 'R Calf', run ? 0.6 : Math.PI);
      leg('L UpperArm', 'L Forearm', run ? 2.6 : Math.PI); leg('R UpperArm', 'R Forearm', run ? 3.2 : 0);
      this.body.position.y = Math.abs(Math.sin(ph)) * (run ? 0.12 : 0.015) * this.w * this.hipY * 1.5;
      this.body.rotation.x = run ? Math.sin(ph) * 0.12 * this.w : 0;
    } else {
      leg('L Thigh', 'L Calf', 0); leg('R Thigh', 'R Calf', Math.PI);
      this.body.rotation.z = Math.sin(ph) * 0.08 * this.w;
    }
    const g = this.graze, look = Math.sin(this.t * 0.7) * 0.3 * (1 - this.w);
    this.r('Neck', g * 0.7 + Math.sin(ph * 2) * 0.05 * this.w, look * 0.5);
    this.r('Neck1', g * 0.4, look * 0.5);
    this.r('Head', g * 0.3 + Math.sin(this.t * 3) * 0.04 * g, look * 0.4);
  }
  // Dogs and cats: a walk that breaks into a gallop, a wagging tail, and for some a seat when left standing.
  prowl(dt) {
    this.t += dt; const t = this.t, cat = this.kind === 'kitten', moving = this.speed > 0.05;
    this.still = moving ? 0 : this.still + dt;
    this.w = damp(this.w, moving ? 1 : 0, 8, dt); this.run = damp(this.run, this.speed > this.hipY * 8 ? 1 : 0, 6, dt);
    if (this.rest) this.seat = damp(this.seat, this.still > 1.2 ? 1 : 0, moving ? 9 : 4, dt);
    const w = this.w, g = this.run, H = this.hipY;
    this.phase = (this.phase + dt * this.speed / (H * (2.6 + 3.4 * g))) % 1;
    const A = (0.36 + 0.4 * g) * w, duty = 0.62 - 0.24 * g;
    // each foot pushes back along the ground, then lifts and swings through
    const leg = (s, fore, walk, gallop) => {
      const u = (this.phase + walk + (gallop - walk) * g) % 1, sw = u < duty ? 0 : (u - duty) / (1 - duty);
      const a = u < duty ? -1 + 2 * u / duty : Math.cos(sw * Math.PI), lift = Math.sin(sw * Math.PI) * w * (1 + 0.5 * g);
      if (fore) { this.r(s + ' UpperArm', a * A - lift * 0.25); this.r(s + ' Forearm', lift * 0.55); this.r(s + ' Hand', lift * 0.9); }
      else { this.r(s + ' Thigh', a * A - lift * 0.3); this.r(s + ' Calf', lift * 0.6); this.r(s + ' Foot', -lift * 0.5); }
    };
    leg('L', 0, 0, 0); leg('L', 1, 0.25, 0.5); leg('R', 0, 0.5, 0.1); leg('R', 1, 0.75, 0.6);
    const ph = this.phase * Math.PI * 2, breath = Math.sin(t * (cat ? 2.4 : 5)) * 0.012;
    this.body.position.set(0, (Math.cos(ph * 2) * 0.02 * (1 - g) + Math.sin(ph) * 0.1 * g) * w * H, 0);
    this.body.rotation.set(Math.cos(ph) * 0.1 * g * w, 0, Math.sin(ph) * 0.025 * w * (1 - g));
    this.r('Spine1', Math.sin(ph) * 0.08 * g * w + breath); this.r('Spine2', Math.sin(ph) * 0.08 * g * w - breath);
    const look = (Math.sin(t * 0.7) * 0.6 + Math.sin(t * 0.31 + 1) * 0.4) * 0.45 * (1 - w), nod = Math.sin(ph * 2) * 0.04 * w + g * 0.25 * w + this.graze * 0.6;
    const tilt = cat ? Math.sin(t * 0.43) * 0.12 * (1 - w) : 0;
    this.r('Neck', nod, look * 0.4); this.r('Neck1', 0, look * 0.4); this.r('Head', -nod * 0.6 + Math.sin(t * 0.9) * 0.04, look * 0.5, tilt);
    const flick = Math.max(0, Math.sin(t * 1.3) * Math.sin(t * 7.1) - 0.6) * 0.8;
    this.r('EarL', -g * 0.4 * w, 0, flick); this.r('EarR', -g * 0.4 * w, 0, -flick * 0.3);
    const wag = cat ? 0.12 : 0.35 * (1 - g * 0.7), beat = cat ? 1.8 : 11;
    this.tail.forEach((n, i) => this.r(n, cat ? -0.05 * g * w : 0.1 * g * w, Math.sin(t * beat - i * 0.7) * wag * (cat ? 0.5 + i * 0.3 : 1 - i * 0.15), 0));
    if (this.rest && this.seat > 0.002) {
      const k = this.seat * this.seat * (3 - 2 * this.seat);
      this.bones.forEach((b, i) => {
        const n = b.name, live = n === 'Head' || n === 'Neck1' || n.startsWith('Ear') || n === 'Tail4' || n === 'Tail3' || n === 'Spine1';
        if (live) { qa.copy(this.seatQ[i]).multiply(b.quaternion); b.quaternion.slerp(qa, k); } else b.quaternion.slerp(this.seatQ[i], k);
      });
      const o = this.rest.off; this.body.position.x += o[0] * k; this.body.position.y += o[1] * k; this.body.position.z += o[2] * k;
    }
  }
}
export async function makeAnimal(id) { return new Animal(await loadActor(id), id); }
