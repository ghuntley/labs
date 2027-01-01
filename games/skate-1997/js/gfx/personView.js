// People on foot: walking, running, reacting and talking.
import * as THREE from 'three';
import { makeBody, B } from './body.js';
import { Rig, makePose, blendPose, copyPose } from './rig.js';
import { Geo } from './geo.js';
import { actorMaterial } from './mat.js';
import { clamp, lerp, damp, sat, smooth, easeOut } from '../util.js';

let propMat; const props = {};
function propMesh(kind) {
  if (!props[kind]) {
    const g = new Geo();
    if (kind === 'mic') { g.set('#1a1a1a'); g.cyl(0, -0.1, 0, 0.016, 0.02, 0.2, 8, 'tb'); g.set('#2433c9'); g.cbox(0, 0.07, 0, 0.07, 0.06, 0.07); g.set('#333'); g.ball(0, 0.14, 0, 0.035); }
    if (kind === 'camera') {
      g.set('#2a2c30', 0, { gloss: 0.3 }); g.cbox(0, 0, 0, 0.16, 0.24, 0.5); g.set('#111', 0, { gloss: 0.6 }); g.rod([0, 0, 0.25], [0, 0, 0.45], 0.06, 0.075, 10, 't');
      g.set('#3a3c40'); g.cbox(0.1, 0.08, 0.15, 0.1, 0.07, 0.1); g.cbox(0, 0.17, 0, 0.04, 0.05, 0.25); g.set('#ff2010', 0, { emit: 2 }); g.cbox(0, 0.14, 0.24, 0.03, 0.03, 0.03);
      g.set('#2433c9'); g.cbox(0.082, 0, -0.05, 0.01, 0.1, 0.2); g.cbox(-0.082, 0, -0.05, 0.01, 0.1, 0.2);
    }
    if (kind === 'pad') { g.set('#8a6a40'); g.cbox(0, 0, 0, 0.22, 0.3, 0.015); g.set('#f4f4f0'); g.cbox(0, -0.01, 0.01, 0.19, 0.25, 0.005); }
    props[kind] = g.build();
  }
  propMat ||= actorMaterial({ rim: 0.2 });
  const m = new THREE.Mesh(props[kind], propMat); m.castShadow = true; return m;
}

const tv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class PersonView {
  constructor(look, hi = false, prop = null) {
    this.root = new THREE.Group();
    this.body = makeBody(look, hi);
    this.scale = look.scale ?? 1;
    this.body.mesh.scale.setScalar(this.scale);
    this.root.add(this.body.mesh);
    this.rig = new Rig(this.body);
    this.pose = makePose(); this.tgt = makePose();
    this.t = Math.random() * 10; this.ph = Math.random() * 6; this.first = true; this.amp = 0; this.acc = 0;
    this.propKind = prop;
    if (prop) { this.prop = propMesh(prop); this.body.mesh.add(this.prop); }
  }
  // st: {x,y,z,yaw,speed,state,t,talk,look,face,downFor}
  update(st, dt) {
    this.root.position.set(st.x, st.y, st.z); this.root.rotation.y = st.yaw;
    this.t += dt;
    const sp = st.speed || 0, run = sat((sp - 2.2) / 3);
    this.amp = damp(this.amp, sat(sp / 1.2), this.first ? 1e3 : 10, dt);
    const stride = lerp(1.35, 2.6, run);
    this.ph += (sp / (stride * this.scale)) * Math.PI * 2 * dt;
    const P = this.tgt, t = this.t, a = this.amp, ph = this.ph;
    const state = st.state || 'idle';

    // locomotion
    const sw = Math.sin(ph), cw = Math.cos(ph);
    const reach = lerp(0.3, 0.48, run) * a;
    P.hip.set(sw * 0.02 * a, 0.965 - 0.03 * a - run * 0.07 + Math.abs(cw) * lerp(0.02, 0.05, run) * a + Math.sin(t * 1.8) * 0.004, 0);
    P.hipR.set(0.04 * a + run * 0.18, sw * 0.12 * a, 0);
    P.spine.set(run * 0.1, -sw * 0.1 * a, 0); P.chest.set(0.02, -sw * 0.14 * a, 0);
    P.head.set(-run * 0.2, Math.sin(t * 0.4) * 0.3 * (1 - a), 0);
    P.lookW = 0; P.jaw = st.talk ? 0.25 + 0.35 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) : 0; P.shrug = 0;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, f = ph + i * Math.PI, z = Math.sin(f), lift = Math.max(0, Math.cos(f));
      P.foot[i].set(s * 0.1, 0.09 + lift * lerp(0.08, 0.26, run) * a, z * reach - run * 0.05);
      P.footR[i].set((-z * 0.35 + lift * 0.3 * run) * a, s * 0.08, 0);
      P.knee[i].set(s * 0.1, 0, 1);
      const arm = -z * a;
      P.hand[i].set(s * lerp(0.25, 0.22, run), lerp(0.9, 1.12, run) + Math.max(0, arm) * 0.12 * (0.4 + run), arm * lerp(0.22, 0.34, run) + 0.04 + run * 0.12);
      P.elbow[i].set(s * 0.3, -0.2, -1);
      P.hw[i] = 0; P.curl[i] = P.icurl[i] = lerp(0.35, 0.8, run); P.thumb[i] = 0.3;
    }
    const hands = (fn) => { for (let i = 0; i < 2; i++) fn(i, i ? -1 : 1); };

    switch (state) {
      case 'dodge':
        P.hip.y = 0.9; P.hip.z = -0.08; P.spine.x = -0.15; P.shrug = 1; P.jaw = 0.7;
        hands((i, s) => { P.hand[i].set(s * 0.3, 1.5, 0.3); P.elbow[i].set(s, -1, 0); P.curl[i] = P.icurl[i] = 0; P.foot[i].x = s * 0.2; });
        break;
      case 'cheer': {
        const b = Math.abs(Math.sin(t * 7));
        P.hip.y = 0.95 + b * 0.05; P.jaw = 0.7;
        hands((i, s) => { P.hand[i].set(s * 0.38, 1.85 + Math.sin(t * 9 + i * 2) * 0.08, 0.1); P.elbow[i].set(s, -0.5, 0); P.curl[i] = P.icurl[i] = 0.6; });
        break;
      }
      case 'windup': // crouch, arms cocked back: readable before the lunge
        P.hip.set(0, 0.74, -0.1); P.hipR.set(0.5, 0, 0); P.spine.set(0.2, 0, 0); P.head.set(-0.6, 0, 0); P.jaw = 0.8; P.shrug = 1;
        hands((i, s) => { P.hand[i].set(s * 0.5, 1.15, -0.25 + Math.sin(t * 40) * 0.02); P.elbow[i].set(s, 0.5, -0.5); P.curl[i] = P.icurl[i] = 0.1; P.foot[i].set(s * 0.22, 0.09, i ? -0.3 : 0.25); });
        break;
      case 'lunge':
        P.hip.set(0, 0.8, 0.2); P.hipR.set(1.0, 0, 0); P.spine.set(0.1, 0, 0); P.head.set(-0.8, 0, 0); P.jaw = 0.8;
        hands((i, s) => { P.hand[i].set(s * 0.22, 1.15, 1.15); P.elbow[i].set(s, -0.5, 0); P.curl[i] = P.icurl[i] = 0.2; P.foot[i].set(s * 0.15, i ? 0.5 : 0.15, i ? -0.7 : -0.3); });
        break;
      case 'grab':
        P.spine.x = 0.2; hands((i, s) => { P.hand[i].set(s * 0.18, 1.25, 0.55); P.curl[i] = P.icurl[i] = 0.7; });
        break;
      case 'down': {
        const dur = st.downFor || 2.6, k = easeOut((st.t || 0) / 0.4) * (1 - smooth(dur - 0.5, dur, st.t || 0)), dir = st.face ? 1 : -1;
        P.hip.set(0, lerp(0.95, 0.14, k), dir * 0.3 * k); P.hipR.set(dir * 1.45 * k, 0, 0.1 * k);
        P.spine.set(0.05, 0, 0); P.chest.set(0, 0, 0); P.head.set(-dir * 0.3 * k, 0.5 * k, 0); P.jaw = 0.4 * k;
        hands((i, s) => {
          P.foot[i].set(s * lerp(0.1, 0.25, k), lerp(0.09, 0.1 + (i ? 0.05 : 0), k), -dir * lerp(0, 0.5, k) + (i ? 0.1 * k : 0));
          P.footR[i].set(dir * 1.3 * k, 0, 0); P.knee[i].set(s * 0.3, dir < 0 ? 1 : -0.2 + (1 - k), dir < 0 ? 0.3 : lerp(1, -1, k));
          P.hand[i].set(s * lerp(0.25, 0.65, k), lerp(0.9, 0.08, k), dir * lerp(0, i ? 0.9 : 0.6, k));
          P.elbow[i].set(s, 0.3, -dir * 0.5);
        });
        break;
      }
      case 'talk': {
        const g = Math.sin(t * 2.3), h = Math.sin(t * 3.7);
        P.hand[0].set(0.3 + g * 0.06, 1.15 + h * 0.06, 0.32); P.curl[0] = P.icurl[0] = 0.2; P.elbow[0].set(0.5, -1, -0.3);
        P.head.x = Math.sin(t * 5) * 0.04;
        break;
      }
      case 'angry': {
        const g = Math.sin(t * 12) * 0.05;
        P.spine.x = 0.12; P.hand[1].set(-0.2, 1.5 + g, 0.5); P.curl[1] = 0.9; P.icurl[1] = 0; P.hand[0].set(0.24, 1.02, 0.02); P.elbow[0].set(1, 0, -0.3);
        break;
      }
      case 'cross': // arms folded-ish, hands on hips
        hands((i, s) => { P.hand[i].set(s * 0.2, 1.04, 0.0); P.elbow[i].set(s, 0.2, -0.4); });
        P.foot[0].x = 0.16; P.foot[1].x = -0.16;
        break;
      case 'wave':
        P.hand[1].set(-0.42 + Math.sin(t * 8) * 0.1, 1.85, 0.1); P.elbow[1].set(-1, -0.5, 0); P.curl[1] = P.icurl[1] = 0;
        break;
    }
    if (this.propKind === 'mic' && state !== 'down') { P.hand[1].set(-0.08, 1.36, st.give ? 0.45 : 0.24); P.elbow[1].set(-0.5, -1, 0); P.curl[1] = P.icurl[1] = 0.85; }
    if (this.propKind === 'camera' && state !== 'down') { P.hand[1].set(-0.24, 1.42, 0.22); P.hand[0].set(-0.08, 1.45, 0.36); P.elbow[0].set(0.3, -1, 0); P.elbow[1].set(-0.6, -1, 0); P.curl[0] = P.curl[1] = P.icurl[0] = P.icurl[1] = 0.7; P.head.z = 0.12; }
    if (this.propKind === 'pad' && state !== 'down') { P.hand[0].set(0.12, 1.15, 0.32); P.curl[0] = 0.6; }

    if (st.look && state !== 'down' && this.propKind !== 'camera') {
      tv.set(st.look.x - st.x, (st.look.y || 0) + 1.5 - st.y, st.look.z - st.z).applyAxisAngle(UP, -st.yaw).divideScalar(this.scale);
      P.look.copy(tv); P.lookW = clamp(1 - Math.abs(Math.atan2(tv.x, tv.z)) / 2.4, 0, 1) * 0.9 + 0.05;
    }
    if (this.first) { copyPose(this.pose, P); this.first = false; }
    else blendPose(this.pose, this.pose, P, 1 - Math.exp(-(state === 'walk' || state === 'run' ? 25 : 14) * dt));
    this.rig.apply(this.pose);
    if (this.prop) {
      const r = this.rig;
      if (this.propKind === 'mic') { this.prop.position.copy(r.wp[B.handR]).add(tv.set(0.02, 0.04, 0.05)); this.prop.rotation.set(st.give ? 0.6 : -0.35, 0, -0.2); }
      if (this.propKind === 'camera') { r.chestPoint(this.prop.position, -0.2, 1.56, 0.08); this.prop.quaternion.copy(r.wq[B.chest]); }
      if (this.propKind === 'pad') { this.prop.position.copy(r.wp[B.handL]).add(tv.set(-0.05, 0.05, 0.05)); this.prop.rotation.set(0.9, Math.PI, 0); }
    }
  }
  dispose() { this.root.removeFromParent(); this.body.mat.dispose(); }
}
