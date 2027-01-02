// Skinned humans driven by shared motion capture, with per-character suit colours.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { cloneSkinned } from '../vendor/addons.js';
import { gltf, url, pack } from './assets.js';
import { surface } from './materials.js';
import { shade, budget } from './shade.js';

const FEMALE = new Set(['lain', 'kern', 'vitas', 'nessel', 'crew2', 'young']);
let anims, rifle; const models = new Map();

async function loadAnims() {
  const buf = await (await fetch(url('anims.bin'))).arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); const base = 8 - 4 + hl;
  h.data = {};
  for (const [k, c] of Object.entries(h.clips)) {
    const times = new Float32Array(c.n); for (let i = 0; i < c.n; i++) times[i] = i / (c.n - 1) * c.dur;
    const P = new Float32Array(buf, base + c.p, c.n * 3), R = new Int16Array(buf, base + c.r, c.n * h.bones.length * 4);
    const tracks = h.bones.map((b, i) => {
      const v = new Float32Array(c.n * 4);
      for (let f = 0; f < c.n; f++) for (let j = 0; j < 4; j++) v[f * 4 + j] = R[(f * h.bones.length + i) * 4 + j] / 32767;
      return new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v);
    });
    h.data[k] = { ...c, times, P, tracks };
  }
  return h;
}

export async function loadHuman(name) {
  anims ??= loadAnims(); rifle ??= pack('rifle');
  const [a, g] = await Promise.all([anims, gltf('h_' + name)]);
  anims = a; models.set(name, g); rifle = await rifle;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _ax = new THREE.Vector3();
const JAW = 0.085; // radians about the jaw's hinge at full voice
const BENT = ['Spine1', 'Spine2', 'Neck', 'Head', 'MJaw', 'L_UpperArm', 'L_Forearm', 'R_UpperArm', 'R_Forearm', 'L_Thigh', 'L_Calf', 'R_Thigh', 'R_Calf'];

const SKIN = [1, 0.4, 0.28, 0.45]; // blood under the skin reddens light that scatters through it
function suit(mat, tint) {
  const m = mat.clone();
  const mask = m.aoMap; m.aoMap = null; m.metalnessMap = null; m.metalness = 0; m.roughness = m.roughnessMap ? 1 : 0.72;
  const col = new THREE.Color(tint).multiplyScalar(3.0), grey_ = (col.r + col.g + col.b) / 3; col.lerp(new THREE.Color(grey_, grey_, grey_), 0.3);
  const tinted = `float sm = texture2D(suitMask, vMapUv).r;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * suitCol, sm);`;
  if (budget.level) return shade(m, { rim: 0.6, sss: SKIN, through: 0.2, hooks: { key: 'suit', uniforms: { suitMask: { value: mask }, suitCol: { value: col } }, fpars: 'uniform sampler2D suitMask; uniform vec3 suitCol;',
    map: '#include <map_fragment>\n' + tinted, surf: 'sSssK = (1.0 - sm) * smoothstep(0.0, 0.08, diffuseColor.r - diffuseColor.b);' } });
  m.onBeforeCompile = sh => {
    sh.uniforms.suitMask = { value: mask }; sh.uniforms.suitCol = { value: col };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D suitMask; uniform vec3 suitCol;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${tinted}`);
  };
  m.customProgramCacheKey = () => 'suit';
  return m;
}

export class Human {
  constructor(name, { tint = 0x556070, scale = 1, armed = false, old = 0, holo = false } = {}) {
    const g = models.get(name); this.name = name; this.female = FEMALE.has(name); this.scale = scale; this.old = old;
    this.root = new THREE.Group(); this.body = cloneSkinned(g.scene); this.root.add(this.body); this.root.scale.setScalar(scale);
    this.mats = [];
    this.body.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = !holo; o.receiveShadow = true; o.frustumCulled = false;
      let m = o.material;
      if (holo) m = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(0.5, 1.3, 2.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
      else if (m.name === 'body' && m.aoMap) m = suit(m, tint);
      else { m = m.clone(); if (old && m.name !== 'head') m.color.setScalar(1); if (old && m.name === 'opacity') { m.color.setRGB(2.2, 2.2, 2.3); }
        if (m.name === 'head') shade(m, { rim: 0.45, sss: SKIN, through: 0.3, hooks: { key: 'head', surf: 'sSssK = 0.25 + 0.75 * smoothstep(0.0, 0.1, diffuseColor.r - diffuseColor.b); diffuseColor.rgb *= 0.88;' } });
        else if (m.name === 'opacity') shade(m, { rim: 0.5, sss: [1, 0.8, 0.6, 0.5], through: 0.6 });
        else shade(m, { rim: 0.6 }); }
      o.material = m; this.mats.push(m);
    });
    const bone = n => this.body.getObjectByName(n);
    this.B = {}; for (const b of anims.bones) this.B[b] = bone(b);
    anims.fingers.forEach((b, i) => bone(b)?.quaternion.fromArray(anims.fingerPose[i]));
    this.root.updateMatrixWorld(true);
    const pelvis = this.B.Pelvis, par = pelvis.parent;
    const hipW = pelvis.getWorldPosition(new THREE.Vector3()); const k = (hipW.y / scale) / anims.hip;
    const inv = new THREE.Matrix4().copy(par.matrixWorld).invert();
    const toLocal = new THREE.Matrix4().makeScale(scale, scale, scale).premultiply(inv);
    this.mixer = new THREE.AnimationMixer(this.body); this.actions = {};
    const refHip = name && this.female ? 0.9194 : 0.8952;
    for (const [cn, c] of Object.entries(anims.data)) {
      const src = cn[0] === 'f' ? 0.9194 : 0.8952; const s = (hipW.y / scale) / src;
      const P = new Float32Array(c.n * 3);
      for (let i = 0; i < c.n; i++) _v.fromArray(c.P, i * 3).multiplyScalar(s).applyMatrix4(toLocal).toArray(P, i * 3);
      const clip = new THREE.AnimationClip(cn, c.dur, [new THREE.VectorKeyframeTrack('Pelvis.position', c.times, P), ...c.tracks]);
      this.actions[cn] = this.mixer.clipAction(clip);
    }
    void k; void refHip;
    this.cur = null; this.play('idle', 0); this.mixer.update(Math.random() * 5);
    this.held = BENT.map(n => [this.B[n], this.B[n].quaternion.clone()]);
    this.want = { talk: 0, dead: 0, aim: 0, crouch: 0, work: 0, lie: 0, mood: '', mouth: null }; this.jaw = 0; this.speed = 0; this.deadT = 0; this.aimT = 0; this.time = Math.random() * 9; this.recoil = 0;
    this.last = new THREE.Vector3();
    if (armed) {
      this.gun = new THREE.Mesh(rifle.geo, surface('brushed', { vertexColors: true, metalness: 0.6, roughness: 0.4, bump: 0.5, look: { geo: false, body: true, scale: 4, age: 0.3, rim: 0.6 } }));
      this.gun.castShadow = true; this.root.add(this.gun);
    }
  }
  clipFor(n) { return this.female && anims.data['f' + n] ? 'f' + n : n; }
  play(n, fade = 0.25) {
    n = this.clipFor(n); if (this.curName === n) return;
    const a = this.actions[n] ?? this.actions.idle;
    a.reset().play(); if (this.cur && fade > 0) a.crossFadeFrom(this.cur, fade, false); else this.cur?.stop();
    this.cur = a; this.curName = n;
  }
  setFlash(v) { for (const m of this.mats) if (m.emissive) m.emissive.setRGB(v * 0.5, v * 0.3, v * 0.2); }
  update(dt) {
    this.time += dt; const W = this.want;
    if (dt > 0) { const d = Math.hypot(this.root.position.x - this.last.x, this.root.position.z - this.last.z) / dt / this.scale; if (d < 30) this.speed += (d - this.speed) * (1 - Math.exp(-10 * dt)); }
    this.last.copy(this.root.position);
    const sp = this.speed;
    let n = 'idle';
    if (W.dead) n = 'idle';
    else if (sp > 2.4) n = 'run'; else if (sp > 0.35) n = 'walk';
    else if (W.crouch) n = 'crouch'; else if (W.work) n = 'work';
    else if (W.talk) n = W.mood === 'angry' ? 'angry' : W.mood === 'excited' ? 'talk2' : 'talk';
    else if (W.mood === 'nervous') n = 'nervous'; else if (W.listen) n = 'listen';
    this.play(n);
    const c = anims.data[this.curName];
    this.cur.timeScale = c.speed > 0.5 ? THREE.MathUtils.clamp(sp / c.speed, 0.6, 1.9) : W.dead ? 0 : 1;
    // The mixer leaves unchanged bones alone, so hand back the pose it last wrote before bending it again.
    for (const [b, q] of this.held) b.quaternion.copy(q);
    this.mixer.update(dt);
    for (const [b, q] of this.held) q.copy(b.quaternion);
    this.deadT += ((W.dead ? 1 : 0) - this.deadT) * (1 - Math.exp(-6 * dt));
    this.body.rotation.x = -this.deadT * 1.5; this.body.position.y = this.deadT * 0.12; this.body.position.z = -this.deadT * 0.6;
    if (W.lie) this.liePose();
    else if (this.deadT > 0.05) { // limbs fall loose
      const f = this.deadT; this.root.updateMatrixWorld(true);
      this.bend('L_UpperArm', 0, 0, 1, 0.9 * f); this.bend('R_UpperArm', 0, 0, 1, -0.7 * f); this.bend('Head', 0, 1, 0, 0.5 * f);
      this.bend('L_Thigh', 0, 0, 1, 0.15 * f); this.bend('R_Thigh', 0, 0, 1, -0.2 * f); this.bend('R_Thigh', 1, 0, 0, -0.35 * f); this.bend('R_Calf', 1, 0, 0, 0.6 * f);
    }
    else if (this.old) { this.root.updateMatrixWorld(true); this.bend('Spine1', 1, 0, 0, 0.12 * this.old); this.bend('Spine2', 1, 0, 0, 0.1 * this.old); this.bend('Neck', 1, 0, 0, -0.16 * this.old); }
    // The jaw follows the loudness of the spoken line.
    const mouth = W.talk && W.mouth != null ? W.mouth : 0; this.jaw += (mouth - this.jaw) * (1 - Math.exp(-(mouth > this.jaw ? 30 : 16) * dt));
    if (this.jaw > 0.01) this.B.MJaw.rotateZ(this.jaw * JAW);
    this.aimT += ((W.aim && !W.dead ? 1 : 0) - this.aimT) * (1 - Math.exp(-14 * dt));
    this.recoil = Math.max(0, this.recoil - dt * 8);
    if (this.gun) {
      this.gun.visible = this.deadT < 0.5;
      if (this.aimT > 0.02) this.aimPose();
      this.root.updateMatrixWorld(true);
      this.B.R_Hand.getWorldPosition(_v); this.root.worldToLocal(_v);
      this.gun.position.copy(_v); this.gun.position.z -= this.recoil * 0.05;
      this.gun.rotation.set(THREE.MathUtils.lerp(0.9, 0, this.aimT) - this.recoil * 0.1, THREE.MathUtils.lerp(0.3, 0, this.aimT), 0);
    }
  }
  // Turns a bone about an axis given in the body's own frame.
  bend(n, x, y, z, a) {
    const b = this.B[n]; _ax.set(x, y, z).applyQuaternion(this.body.getWorldQuaternion(_q3));
    _q.setFromAxisAngle(_ax, a); b.parent.getWorldQuaternion(_q2);
    b.quaternion.premultiply(_q3.copy(_q2).invert().multiply(_q).multiply(_q2)); b.updateMatrixWorld(true);
  }
  // Resting on the back, arms loose at the sides, one knee a little raised.
  liePose() {
    this.body.rotation.x = -1.54; this.body.position.set(0, 0.13, 0.85); this.root.updateMatrixWorld(true);
    const br = Math.sin(this.time * 1.3) * 0.012;
    this.bend('Spine2', 1, 0, 0, br); this.bend('Head', 0, 1, 0, 0.25 + Math.sin(this.time * 0.3) * 0.1);
    this.bend('L_UpperArm', 0, 0, 1, 0.45); this.bend('R_UpperArm', 0, 0, 1, -0.45);
    this.bend('L_UpperArm', 1, 0, 0, 0.12); this.bend('R_UpperArm', 1, 0, 0, 0.12);
    this.bend('L_Thigh', 0, 0, 1, 0.08); this.bend('R_Thigh', 0, 0, 1, -0.1); this.bend('R_Thigh', 1, 0, 0, -0.25); this.bend('R_Calf', 1, 0, 0, 0.5);
  }
  // Point both arms forward in character space.
  aimPose() {
    this.root.updateMatrixWorld(true);
    const reach = (upper, fore, hand, target) => {
      for (let it = 0; it < 2; it++) for (const b of [fore, upper]) {
        const bp = b.getWorldPosition(new THREE.Vector3()), hp = hand.getWorldPosition(new THREE.Vector3());
        const q = new THREE.Quaternion().setFromUnitVectors(hp.sub(bp).normalize(), target.clone().sub(bp).normalize());
        q.slerp(_q.identity(), 1 - this.aimT * 0.8);
        const wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q);
        b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
        b.updateMatrixWorld(true);
      }
    };
    const z = 0.42 - this.recoil * 0.05;
    reach(this.B.R_UpperArm, this.B.R_Forearm, this.B.R_Hand, this.root.localToWorld(new THREE.Vector3(-0.12, 1.35, z)));
    reach(this.B.L_UpperArm, this.B.L_Forearm, this.B.L_Hand, this.root.localToWorld(new THREE.Vector3(-0.06, 1.33, z + 0.18)));
  }
  dispose() { this.mixer.stopAllAction(); }
}
