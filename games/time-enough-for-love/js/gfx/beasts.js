// Four- and six-legged animals with a procedural gait. Same interface as Figure.
// Model space: +y up, facing +z. A positive turn about x lowers the nose and swings a leg back.
import * as THREE from './three.js';
import { skinMaterial } from './actors.js';
import { clamp, lerp, damp, smooth } from '../util.js';

// phase offsets for a walk, a trot and a gallop
const GAIT = {
  walk: { bl: 0, fl: 0.25, br: 0.5, fr: 0.75, ml: 0.62, mr: 0.12 },
  trot: { bl: 0, fr: 0, br: 0.5, fl: 0.5, ml: 0.25, mr: 0.75 },
  run: { bl: 0, br: 0.1, fl: 0.5, fr: 0.6, ml: 0.28, mr: 0.36 },
};

export class Beast {
  constructor(def, o = {}) {
    this.def = def; this.o = o; this.beast = true;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, 0, 0, 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) } };
    const J = def.J, { bones, par } = def.beast;
    this.B = {};
    this.bones = bones.map((n, i) => {
      const b = new THREE.Bone(), p = par[i]; b.name = n; this.B[n] = b; b.rotation.order = 'YXZ';
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (par[i] >= 0) this.bones[par[i]].add(b); });
    this.mats = [skinMaterial(def, this.u, false)];
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, this.mats[0]);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = o.shadow !== false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; mesh.scale.setScalar(this.scale);
    this.hip = this.B.body.position.clone(); this.leg = this.hip.y;
    this.legs = Object.keys(GAIT.walk).filter(l => this.B[l + '0']);
    this.t = Math.random() * 20; this.phase = Math.random(); this.sp = 0; this.move = 0; this.lookA = 0; this.flash = 0; this.flinch = 0; this.mouth = 0;
    this.graze = 0; this.low = 0; this.lunge = 0; this.rear = 0; this.down = 0; this.init = false;
    this.height = def.beast.h * this.scale; this.reach = def.eye[2] * this.scale; this.eyeH = def.eye[1] * this.scale;
    this.paw = def.beast.kind === 'paw';
  }
  bone(n) { return this.B[n] || this.B.body; }
  hit(k = 1) { this.flash = k; this.flinch = 1; }
  worldOf(n, out) { return this.bone(n).getWorldPosition(out); }

  update(dt, s) {
    const B = this.B, sp = s.speed || 0, L = this.leg * this.scale, T = s.actT || 0;
    this.t += dt; const t = this.t, k = r => (this.init ? r : 1e3);
    this.sp = damp(this.sp, sp, k(8), dt);
    this.move = damp(this.move, clamp((sp - 0.1) / 0.5, 0, 1), k(8), dt);
    const v = this.sp / L; // leg lengths a second
    const trot = smooth((v - 2.2) / 1.2), run = smooth((v - 4.5) / 2);
    const stride = L * lerp(lerp(1.5, 2.3, trot), 3.6, run);
    this.phase += dt * Math.min(this.sp, L * 12) / stride;
    const amp = lerp(lerp(0.32, 0.42, trot), 0.62, run) * this.move;

    // moods
    const idle = !s.talk && !s.combat && !s.act && this.move < 0.1;
    const cyc = (t * 0.07) % 1;
    this.graze = damp(this.graze, s.pose === 'graze' || (idle && this.o.graze && cyc > 0.45 && cyc < 0.9) ? 1 : 0, k(2), dt);
    this.low = damp(this.low, s.act === 'wind' ? 1 : s.combat ? 0.45 : 0, k(10), dt);
    this.lunge = damp(this.lunge, s.act === 'strike' && T < 0.3 ? 1 : 0, 18, dt);
    this.rear = damp(this.rear, s.pose === 'rear' ? 1 : 0, k(6), dt);
    this.down = damp(this.down, s.act === 'down' || s.pose === 'lie' ? 1 : 0, k(6), dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1, 1) * (1 - this.move), k(4), dt);
    this.mouth = damp(this.mouth, s.talk ? (s.voice ?? (0.35 + 0.35 * Math.sin(t * 11))) : s.act === 'wind' || s.act === 'strike' ? 1 : 0, 18, dt);
    this.flinch = damp(this.flinch, 0, 8, dt);

    for (const l of this.legs) {
      const off = lerp(lerp(GAIT.walk[l], GAIT.trot[l], trot), GAIT.run[l], run);
      const a = (this.phase + off) * Math.PI * 2, sw = Math.sin(a), lift = Math.max(0, Math.cos(a)) * this.move;
      const front = l[0] !== 'b', bend = lift * lerp(0.9, 1.4, run);
      let a0 = -sw * amp, a1, a2;
      if (front) { a1 = -bend * 0.35; a2 = bend * 1.1; a0 -= bend * 0.15; a0 -= this.rear * 1.1 + this.lunge * 0.7; a2 += this.rear * (1 + Math.sin(t * 12 + off * 6) * 0.3); }
      else { a1 = bend * 0.5; a2 = -bend * 0.8; a0 -= bend * 0.2; a0 += this.rear * 0.55 + this.lunge * 0.5; a0 -= this.low * 0.2; a1 += this.low * 0.3; a2 -= this.low * 0.3; }
      B[l + '0'].rotation.x = a0; B[l + '1'].rotation.x = a1; B[l + '2'].rotation.x = a2;
    }
    const g = this.phase * Math.PI * 2;
    const bob = (Math.sin(g * 2) * 0.015 + Math.sin(g) * 0.05 * run) * this.move * this.leg;
    const breathe = Math.sin(t * 1.6) * 0.006;
    B.body.position.set(this.hip.x, this.hip.y + bob - this.low * this.leg * 0.12 - this.down * this.leg * 0.75, this.hip.z + this.lunge * this.leg * 0.7 - this.low * this.leg * 0.1 - this.flinch * this.leg * 0.2);
    B.body.rotation.set(Math.sin(g) * 0.07 * run * this.move - this.rear * 0.55 + this.low * 0.08 - this.lunge * 0.15 - this.flinch * 0.1, 0, Math.sin(g) * 0.02 * this.move + this.down * 1.4);
    B.chest.rotation.set(breathe + this.graze * 0.04, Math.sin(g) * 0.03 * this.move + this.lookA * 0.1, 0);

    const wander = idle ? Math.sin(t * 0.4) * 0.25 + Math.sin(t * 0.23) * 0.15 : 0;
    const look = this.lookA * 0.8 + (Math.abs(this.lookA) < 0.05 ? wander : 0);
    const nod = Math.sin(g * 2 + 1) * 0.05 * this.move + Math.sin(g) * 0.12 * run + this.mouth * 0.08;
    const dip = this.graze * (this.paw ? 0.5 : 0.8);
    B.neck.rotation.set(dip * 0.55 + nod + this.low * 0.25 - this.flinch * 0.3 - this.rear * 0.2, look * 0.35, 0);
    B.neck2.rotation.set(dip * 0.45 - this.low * 0.1, look * 0.35, 0);
    B.head.rotation.set(-dip * 0.1 - nod * 0.6 - this.low * 0.2 + Math.sin(t * 9) * 0.03 * this.graze - this.mouth * 0.1, look * 0.3, Math.sin(t * 0.7) * 0.04);
    B.jaw.rotation.x = this.mouth * 0.2 + this.graze * (Math.sin(t * 10) * 0.5 + 0.5) * 0.08;
    const flick = Math.max(0, Math.sin(t * 1.3) * Math.sin(t * 0.37) - 0.6) * 2;
    B.earL.rotation.set(-this.low * 0.8 + flick * 0.5, 0, -flick * 0.3); B.earR.rotation.set(-this.low * 0.8 - Math.max(0, Math.sin(t * 0.9) - 0.9) * 3, 0, 0);
    const wag = this.paw ? Math.sin(t * 11) * 0.35 * (s.combat ? 0.1 : 1) : Math.sin(t * 1.7) * 0.15 + Math.sin(t * 4.3) * 0.08 * (Math.sin(t * 0.3) > 0.5 ? 2 : 0.3);
    B.tail.rotation.set(run * (this.paw ? 0.3 : 0.6) + this.low * 0.2, wag, wag * 0.5); B.tail2.rotation.set(run * 0.2, wag * 1.3, wag);
    this.flash = Math.max(0, this.flash - dt * 8); this.u.uFx.value.x = this.flash * 0.16;
    this.init = true;
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
