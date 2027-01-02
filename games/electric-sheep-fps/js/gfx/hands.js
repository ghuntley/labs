// First-person arms and the item they hold, in camera space (-z forward).
import * as THREE from './three.js';
import { parsePack } from './arm/pack.js';
import { RigDef, Arm, mixPose } from './arm/rig.js';
import { sleeveGeometry, trimArm } from './arm/sleeve.js';
import { GRIPS } from './arm/grips.js';
import { assetUrl, loadTex } from './assets.js';
import { instance, heroMat, MODELS } from './models.js';
import { LITE, skinScatter, AGE, NOISE, U } from './materials.js';
import { glowTexture } from './fx.js';
import { T, WEAPONS } from '../../core/tuning.js';
import { clamp, damp, lerp, smooth, sat } from '../../core/util.js';

let A = null, job = null;
export function loadHands() {
  return job ||= (async () => {
    const [buf, map, nrm, orm, cloth] = await Promise.all([fetch(assetUrl('arm/arm.bin')).then(r => r.arrayBuffer()), loadTex('arm/skin.jpg'), loadTex('arm/skin_n.jpg', { srgb: false }), loadTex('arm/skin_orm.jpg', { srgb: false }), loadTex('mat/fabric.webp', { repeat: true })]);
    const pack = parsePack(buf), def = new RigDef(pack.meta), lo = pack.geometry('armLo'), hi = pack.geometry('arm');
    const sleeve = sleeveGeometry(def, lo, { cuff: 0.86 });
    A = { def, hi: trimArm(def, hi, 0.86), lo: trimArm(def, lo, 0.86), sleeve, map, nrm, orm, cloth };
    return A;
  })().catch(e => { job = null; throw e; });
}

// hip position, and how far the eye sits behind the grip when aiming
const HOLD = {
  laser: { p: [0.17, -0.2, -0.46], back: 0.4 }, carbine: { p: [0.17, -0.24, -0.4], back: 0.26 }, scatter: { p: [0.18, -0.24, -0.4], back: 0.3 },
  stunner: { p: [0.17, -0.2, -0.48], back: 0.4 }, revolver: { p: [0.17, -0.2, -0.48], back: 0.42 }, sweeper: { p: [0.22, -0.3, -0.6], back: 0.5, s: 0.85 },
};
const SLEEVE = { rick: '#6b5a44', isidore: '#7a7466', iran: '#6a4a5a', partner: '#3e5a5a' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const frame = (fwd, up) => { const z = V(...fwd).normalize().negate(), x = V().crossVectors(V(...up), z).normalize(), y = V().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
const Q_CUP = frame([-0.35, 0.18, -1], [0.35, -1, 0.1]), Q_PUSH = frame([-0.2, 0.85, -0.5], [0.2, 0.5, 0.85]), CUP_AT = V(0, -0.1, -0.08), PUSH_AT = V(0, -0.16, -0.1), Q_REACH = frame([-0.2, 0.1, -1], [0.5, 1, 0]);
const _p = V(), _o = V(), _q = new THREE.Quaternion();

export class Hands {
  constructor(R) {
    this.R = R; const lite = LITE.on;
    this.root = new THREE.Group(); R.over.add(this.root);
    this.gun = new THREE.Group(); this.root.add(this.gun);
    this.key = new THREE.DirectionalLight(0xffffff, 1.5); this.key.position.set(0.5, 1, 0.4); this.amb = new THREE.HemisphereLight(0xffffff, 0x302820, 0.8);
    this.flashL = new THREE.PointLight(0xff8040, 0, 2, 2); this.root.add(this.key, this.amb, this.flashL);
    this.skin = lite ? new THREE.MeshLambertMaterial({ map: A.map }) : new THREE.MeshStandardMaterial({ map: A.map, normalMap: A.nrm, roughnessMap: A.orm, aoMap: A.orm, roughness: 1, metalness: 0 });
    this.cloth = lite ? new THREE.MeshLambertMaterial({ map: A.cloth, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: A.cloth, roughness: 0.95, side: THREE.DoubleSide });
    if (!lite) {
      this.skin.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', skinScatter('1.0'))
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*vec3(0.10,0.025,0.012)*(0.5+pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.0));\n#include <opaque_fragment>'); };
      this.skin.customProgramCacheKey = () => 'es-hand';
      // woven sleeve: a fine weave in the normal and a soft sheen at grazing angles
      this.cloth.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uNoise: U.uNoise, uTime: U.uTime, uAge: U.uAge, uDustC: U.uDustC });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}${AGE}`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 w = vMapUv*900.0; float h = sin(w.x)*sin(w.y)*0.5+texture2D(uNoise,vMapUv*3.0).g; normal = bumpN(-vViewPosition, normal, h, 0.0004); }')
          .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*0.25*pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);\n#include <opaque_fragment>'); };
      this.cloth.customProgramCacheKey = () => 'es-cloth';
    }
    const geo = R.q.detail ? A.hi : A.lo;
    this.arms = [1, -1].map(s => { const a = new Arm(A.def, geo, this.skin, s); a.mesh.castShadow = a.mesh.receiveShadow = false; const sl = a.addSkinned(A.sleeve, this.cloth); sl.castShadow = sl.receiveShadow = false; a.setShoulder(V(0.2 * s, -0.3, 0.02)); a.pole.set(0.6, -1, 0.2); this.root.add(a.group); return a; });
    this.items = {}; this.id = null; this.show = 0;
    this.kick = 0; this.kickV = 0; this.swayX = 0; this.swayY = 0; this.bob = 0; this.bobK = 0; this.run = 0; this.low = 0; this.trig = 0; this.flash = 0; this.swing = 0; this.reach = 0; this.t = 0; this.dip = 0;
    this.spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); this.spr.visible = false; this.gun.add(this.spr);
    this.orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.6, 1.1, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); this.orb.visible = false; this.root.add(this.orb);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(3, 2.4, 1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); core.scale.setScalar(0.4); this.orb.add(core);
    this.muzzle = V(); this.wear('rick');
  }
  wear(who) { this.cloth.color.set(SLEEVE[who] || SLEEVE.rick).multiplyScalar(1.6); }
  item(id) {
    if (!this.items[id]) {
      const mat = heroMat({ baked: false, wear: 0.5, scale: 6 }); const o = instance(id, { mat, shadow: false }); o.rotation.y = Math.PI; o.traverse(c => { c.receiveShadow = false; c.frustumCulled = false; });
      this.gun.add(o); this.items[id] = o;
    }
    return this.items[id];
  }
  equip(id) {
    if (id === this.id) return;
    if (this.items[this.id]) this.items[this.id].visible = false;
    this.id = id; this.kick = this.kickV = 0;
    if (id && HOLD[id]) { this.item(id).visible = true; const m = MODELS[id].marks; this.mz = V(-m.muzzle[0], m.muzzle[1], -m.muzzle[2]); this.sight = m.sight[1]; this.spr.position.copy(this.mz); this.spr.material.color.set(WEAPONS[id].color).multiplyScalar(4); this.flashL.color.set(WEAPONS[id].color); this.flashL.position.copy(this.mz); }
  }
  fire() { const w = WEAPONS[this.id]; if (!w) return; this.kickV += 0.6 + w.kickDeg * 0.9; this.trig = 1; this.flash = 1; this.spr.material.rotation = Math.random() * 6; }
  light(c, k, amb) { this.key.color.setRGB(c[0], c[1], c[2]); this.key.intensity = k; this.amb.color.setRGB(amb[0], amb[1], amb[2]); this.R.over.environment = this.R.scene.environment; this.R.over.environmentIntensity = this.R.scene.environmentIntensity; }

  // s: {id, aim, speed, sprint, reload (0..1 or -1), swap (0..1), lower, lookX, lookY, motion}
  update(dt, s) {
    this.t += dt;
    if (s.id) this.equip(s.id);
    this.show = clamp(this.show + (s.id ? dt : -dt) * 4, 0, 1);
    const on = this.show > 0.01 || this.reach > 0.01; this.R.overOn = on; this.reach = Math.max(0, this.reach - dt * 2.2);
    if (!on) return;
    const mo = s.motion ?? 1;
    // spring for recoil
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.kickV += (-this.kick * 420 - this.kickV * 26) * h; this.kick += this.kickV * h; }
    this.trig = damp(this.trig, 0, 14, dt); this.flash = Math.max(0, this.flash - dt / (T.muzzleMs / 1000)); this.swing = Math.max(0, this.swing - dt * 3.2); this.dip = damp(this.dip, 0, 9, dt);
    this.swayX = damp(this.swayX, clamp(s.lookX / Math.max(dt, 1e-3) * 0.012, -1, 1), 10, dt); this.swayY = damp(this.swayY, clamp(s.lookY / Math.max(dt, 1e-3) * 0.012, -1, 1), 10, dt);
    this.bob += dt * s.speed * 1.9; this.bobK = damp(this.bobK, sat(s.speed / 5), 8, dt); this.run = damp(this.run, s.sprint ? 1 : 0, 9, dt); this.low = damp(this.low, s.lower || 0, s.lowerRate || 8, dt);
    const aim = smooth(s.aim), free = (1 - aim * 0.85) * mo;
    const bx = Math.sin(this.bob) * 0.008 * this.bobK * free, by = -Math.abs(Math.cos(this.bob)) * 0.008 * this.bobK * free + Math.sin(this.t * 1.6) * 0.0015 * free - this.dip;
    const narrow = this.R.overCam.aspect < 1 ? 0.55 : 1;
    const [Ra, La] = this.arms;

    if (this.show <= 0.01 || !this.id) { // empty-handed reach
      for (const k in this.items) this.items[k].visible = false; this.orb.visible = this.spr.visible = false; this.flashL.intensity = 0;
      const u = Math.sin(sat(this.reach) * Math.PI); La.group.visible = false; Ra.group.visible = true;
      Ra.pose.set(GRIPS.rest); Ra.setHand(_p.set(0.16, lerp(-0.5, -0.16, u), lerp(-0.25, -0.45, u)), Q_REACH); Ra.update(); this.shown = null; return;
    }
    if (this.shown !== this.id) { for (const k in this.items) this.items[k].visible = k === this.id; this.shown = this.id; }
    const drop = (1 - smooth(this.show)) * 0.4 + (1 - smooth(1 - sat(s.swap))) * 0.25 + this.low * 0.3;

    if (this.id === 'ward') {
      this.spr.visible = false;
      // light cupped in the right palm, pushed out with an open hand
      const push = this.kick * 2; this.cast = damp(this.cast || 0, this.trig > 0.1 ? 1 : 0, this.trig > 0.1 ? 22 : 5, dt);
      Ra.group.visible = true; La.group.visible = false; mixPose(Ra.pose, GRIPS.rest, GRIPS.hold, 0.3); mixPose(Ra.pose, Ra.pose, GRIPS.open, this.cast * 0.8);
      _q.copy(Q_CUP).slerp(Q_PUSH, smooth(this.cast));
      const hx = 0.21 * narrow + bx, hy = -0.215 + by - drop + Math.sin(this.t * 1.3) * 0.006 - this.cast * 0.03, hz = -0.38 - push;
      Ra.setHand(_p.set(hx, hy, hz), _q); Ra.update();
      this.orb.visible = true; this.orb.position.lerpVectors(CUP_AT, PUSH_AT, this.cast).applyQuaternion(_q).add(_p); this.orb.scale.setScalar(0.1 + this.trig * 0.08 + Math.sin(this.t * 5) * 0.008);
      this.flashL.color.set('#ffc070'); this.flashL.position.copy(this.orb.position); this.flashL.intensity = 0.06 + this.trig * 0.2;
      this.muzzle.copy(this.orb.position); return;
    }
    this.orb.visible = false;
    const H = HOLD[this.id], G = GRIPS[this.id], g = this.gun;
    const rl = s.reload >= 0 ? Math.sin(sat(s.reload) * Math.PI) : 0, rk = s.reload >= 0 ? smooth(sat(s.reload * 5)) * smooth(sat((1 - s.reload) * 5)) : 0;
    const sw = Math.sin(sat(this.swing) * Math.PI);
    g.position.set(lerp(H.p[0] * narrow, 0, aim) + bx - this.run * 0.04 - sw * 0.12 - this.swayX * 0.01 * free, lerp(H.p[1], -this.sight, aim) + by - drop - this.run * 0.03 - rk * 0.03 + sw * 0.04 + this.swayY * 0.006 * free, lerp(H.p[2], -H.back, aim) + this.kick * 0.9 - sw * 0.12);
    g.rotation.set(this.kick * 2.2 * (1 - aim * 0.6) - this.run * 0.25 - drop * 1.2 + rk * 0.25 + this.swayY * T.swayRad * free, 0.06 * (1 - aim) + this.run * 0.6 + sw * 0.7 - this.swayX * T.swayRad * 1.33 * free, rk * 0.6 + this.run * 0.2 + sw * 0.5 + this.swayX * T.swayRad * free + Math.sin(rl * 9) * 0.03 * rk, 'YXZ');
    g.scale.setScalar(H.s || 1); g.updateMatrix();
    const place = (a, grip, mirror, off) => {
      _p.fromArray(grip.p); _q.fromArray(grip.q);
      if (mirror) { _p.x = -_p.x; _q.set(_q.x, -_q.y, -_q.z, _q.w); }
      if (off) _p.add(off);
      _p.applyMatrix4(g.matrix); _q.premultiply(g.quaternion); a.setHand(_p, _q);
    };
    Ra.group.visible = true; Ra.pose.set(G.r.f); for (let i = 0; i < 5; i++) Ra.pose[5 + i] = lerp(G.r.f[5 + i], G.r.t[i], this.trig);
    place(Ra, G.r, false); Ra.update();
    La.group.visible = !G.l.reload || rk > 0.01;
    if (La.group.visible) {
      if (rk > 0.01) {
        const u = sat((s.reload - 0.15) / 0.7), d = G.l.reload ? Math.max(1 - rk, 0.35 * Math.sin(u * Math.PI)) : Math.sin(u * Math.PI);
        mixPose(La.pose, G.l.f, GRIPS.hold, rk); place(La, G.l, true, _o.set(-0.05 * d, -0.22 * d * d - (G.l.reload ? 0.1 * (1 - rk) : 0), 0.08 * d));
      } else { La.pose.set(G.l.f); place(La, G.l, true); }
      La.update();
    }
    this.spr.visible = this.flash > 0 && !WEAPONS[this.id].wide; this.spr.scale.setScalar(Math.min(0.2, 0.1 + WEAPONS[this.id].kickDeg * 0.04)); this.flashL.intensity = this.flash * 1.5 * (s.flashK ?? 1);
    this.muzzle.copy(this.mz).applyMatrix4(g.matrix);
  }
  dispose() { this.root.removeFromParent(); this.skin.dispose(); this.cloth.dispose(); for (const a of this.arms) a.skeleton.dispose(); }
}
