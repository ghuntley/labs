import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { Arm } from './rig.js';
import { Actor } from './actor.js';
import { makeController } from './controller.js';
import * as PR from './props.js';
import { L, BODY, TABLE_Y } from './layout.js';
import { T } from './tuning.js';
import * as TX from './textures.js';
import { sleeveMaterial } from './sleeve.js';

export const PALETTE = [
  { name: 'ember', main: 0xd9622b, light: 0xff7a30, mug: 0xb5603e, sleeve: 0x3d5a6c, lamp: 0x3d5f55 },
  { name: 'tide', main: 0x2f8fd8, light: 0x3aa0ff, mug: 0x3f6f9a, sleeve: 0x8a4b3a, lamp: 0xa88450 },
  { name: 'moss', main: 0x4fae6a, light: 0x50e080, mug: 0x6f8f5a, sleeve: 0x5b5470, lamp: 0x8a4a40 },
  { name: 'plum', main: 0xb060d0, light: 0xc070ff, mug: 0xc4a060, sleeve: 0x6d6a4a, lamp: 0x4a5872 },
];

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _g = new THREE.Vector3();
const place = (o, x) => { o.position.copy(x.pos); o.quaternion.copy(x.quat); };

/** Visual counterpart of one Actor. */
export class Station {
  constructor(assets, { palette = 0, hero = false, skin, seed = 1, lane = 0, autoCatch = false, light = true, avatar = null, lite = false } = {}) {
    this.assets = assets; this.hero = hero; this.pal = PALETTE[palette % 4];
    this.group = new THREE.Group();
    this.actor = new Actor(assets.grasps, { seed, lane, autoCatch });
    const A = this.actor, pal = this.pal, g = this.group;
    A.pov = hero;

    this.body = new THREE.Group(); g.add(this.body);
    const armGeo = avatar ? avatar.handGeo : hero && !lite ? assets.armGeo : assets.armLo;
    const sleeveM = avatar ? null : sleeveMaterial(pal.sleeve);
    this.arms = [1, -1].map(side => {
      const a = new Arm(assets.def, armGeo, skin, side);
      if (sleeveM) a.addSkinned(assets.sleeve, sleeveM);
      this.body.add(a.group); return a;
    });
    this.avatar = avatar; this.gaze = new THREE.Vector3(0, 1.1, -1.5);
    if (avatar) { this.body.add(avatar.group); A.mouth = avatar.mouth(new THREE.Vector3()); }

    this.pad = makeController(lite ? 'lite' : hero, pal.light); g.add(this.pad.group);
    if (lite && !hero) this.pad.group.children.forEach((c, i) => { if (i && c.isMesh) c.visible = false; });
    this.mug = PR.makeMug(pal.mug); g.add(this.mug.group);
    const coaster = PR.makeCoaster(); coaster.position.set(L.mug.x, TABLE_Y, L.mug.z); g.add(coaster);
    this.ball = PR.makeBall(pal.main); g.add(this.ball);
    const dish = PR.makeDish(); dish.position.set(L.ball.x, TABLE_Y, L.ball.z); g.add(dish);
    this.caddy = PR.makeCaddy(pal.main); place(this.caddy.group, A.caddy); g.add(this.caddy.group);
    this.lamp = PR.makeLamp(pal.lamp); place(this.lamp.group, A.swXf); g.add(this.lamp.group);
    this.dock = PR.makeDock(pal.light); this.dock.group.position.set(L.dock.x, TABLE_Y, L.dock.z); g.add(this.dock.group);
    this.drone = PR.makeDrone(pal.light); g.add(this.drone.group, this.drone.beam);

    // soft contact shadows ground the props even without shadow maps
    const sh = (x, z, r, o = 0.55) => { const s = PR.contactShadow(r, o); s.position.set(x, TABLE_Y + 0.0015, z); s.userData.o = o; g.add(s); return s; };
    this.shPad = sh(0, 0, 0.12); this.shMug = sh(0, 0, 0.075); this.shBall = sh(0, 0, 0.05);
    sh(L.caddy.x, L.caddy.z, 0.17, 0.6); sh(L.dock.x, L.dock.z, 0.085, 0.4); sh(L.ball.x, L.ball.z, 0.075, 0.4); sh(L.mug.x, L.mug.z, 0.07, 0.35);
    this.shHands = [sh(0, 0, 0.08, 0.35), sh(0, 0, 0.08, 0.35)];

    if (light) {
      this.light = new THREE.PointLight(0xffc890, 0, 1.6, 1.2);
      g.add(this.light);
    }

    // targets
    const add = (o) => { g.add(o); return o; };
    // other seats' targets stay faint so your own stand out
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.light).multiplyScalar(hero ? 1.8 : 1), toneMapped: false, transparent: true, opacity: hero ? 1 : 0.3, depthWrite: hero });
    this.ring = add(new THREE.Mesh(new THREE.TorusGeometry(T.ringRadiusM, hero ? 0.004 : 0.0025, 8, 48), this.ringMat));
    this.ringGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowDot(), color: pal.light, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: hero ? 0.25 : 0.06 }));
    this.ringGlow.scale.setScalar(0.3); this.ring.add(this.ringGlow);
    this.sparks = A.drone.sparks.map(() => {
      const s = add(new THREE.Group());
      const core = new THREE.Mesh(assets.sparkGeo ??= new THREE.OctahedronGeometry(0.012), assets.sparkMat ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.2), toneMapped: false }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowDot(), color: 0xffc860, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7 }));
      glow.scale.setScalar(0.09); s.add(core, glow); return s;
    });

    // steam
    this.steam = [0, 1, 2, 3, 4].map(i => {
      const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.smoke(), color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 })));
      s.userData.k = i / 5; return s;
    });
    // depth guide under the hero's drone
    if (hero) {
      this.guide = add(new THREE.Mesh(new THREE.RingGeometry(0.022, 0.027, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: pal.light, transparent: true, opacity: 0.5, depthWrite: false })));
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      this.guideLine = add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: pal.light, transparent: true, opacity: 0.18, depthWrite: false })));
      this.guideLine.frustumCulled = false;
      // and one under the next ring, to help judge depth
      this.ringGuide = add(new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: pal.light, transparent: true, opacity: 0.4, depthWrite: false })));
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      this.ringLine = add(new THREE.Line(rg, new THREE.LineBasicMaterial({ color: pal.light, transparent: true, opacity: 0.16, depthWrite: false })));
      this.ringLine.frustumCulled = false;
    }
    this.ringVis = 0;
    this.sync(0);
  }

  setSkin(m) { for (const a of this.arms) a.mesh.material = this.skinMap ? this.skinMap(m) : m; }

  sync(dt) {
    const A = this.actor;
    if (this.avatar) this.avatar.pose(dt, A, this.gazeTarget(_g));
    // arms
    [A.R, A.L].forEach((h, i) => {
      const a = this.arms[i];
      a.setHand(h.out.pos, h.out.quat);
      _s.set(BODY.shoulder[0] * h.side, BODY.shoulder[1], BODY.shoulder[2]).add(A.lean);
      // reaching onto something raised: the shoulder lifts and the elbow comes up with it
      if (h.lift && !this.avatar) { _s.y += 0.05 * h.lift; _s.x += h.side * 0.03 * h.lift; _s.z += 0.04 * h.lift; }
      if (this.avatar) this.avatar.shoulder(h.side, _s);
      a.setShoulder(_s);
      a.pole.copy(h.pole);
      a.pose.set(h.shown);
      a.update();
      // contact shadow under the palm
      _v.set(-0.0, 0, -0.08).applyQuaternion(h.out.quat).add(h.out.pos);
      this.shadow(this.shHands[i], _v, 0.08, 0.25);
    });
    if (this.avatar) this.avatar.finish(this.arms);
    place(this.pad.group, A.padProp.xf);
    this.pad.set({ ...A.pad, btn: A.btn.id, press: A.btn.press, glow: A.glow });
    this.shadow(this.shPad, A.padProp.xf.pos, 0.12, 0.2);
    place(this.mug.group, A.mug.xf);
    this.mug.set(A.coffeeShown, A.slosh.v.x, A.slosh.v.z);
    this.shadow(this.shMug, A.mug.xf.pos, 0.07, 0.2);
    this.ball.position.copy(A.ball.xf.pos); this.ball.quaternion.copy(A.ballSpin);
    this.shadow(this.shBall, A.ball.xf.pos, 0.05, 0.3);

    this.caddy.set(A.drawer * T.drawerTravelM + A.drawerRattle.x);
    this.caddy.tokenMat.emissiveIntensity = A.drawer * (0.5 + 0.3 * Math.sin(A.time * 4));
    this.lamp.set(A.lamp, A.rocker.x);
    if (this.light) {
      this.light.intensity = A.lamp * (this.lightK ?? 0.16);
      if (!this.lightPlaced) { this.group.updateMatrixWorld(true); this.lamp.bulb.getWorldPosition(_v); this.group.worldToLocal(_v); this.light.position.copy(_v); this.light.position.y += 0.04; this.light.position.x += 0.08; this.light.position.z += 0.16; this.lightPlaced = true; }
    }

    const D = A.drone;
    this.drone.set(D, T.beamRangeM);
    this.dock.set(D.power);
    if (this.guide) {
      const on = D.state === 'flying'; this.guide.visible = this.guideLine.visible = on;
      if (on) {
        this.guide.position.set(D.pos.x, TABLE_Y + 0.003, D.pos.z);
        const p = this.guideLine.geometry.attributes.position; p.setXYZ(0, D.pos.x, D.pos.y - 0.01, D.pos.z); p.setXYZ(1, D.pos.x, TABLE_Y, D.pos.z); p.needsUpdate = true;
        const R = D.ring.pos, q = this.ringLine.geometry.attributes.position;
        this.ringGuide.position.set(R.x, TABLE_Y + 0.003, R.z);
        q.setXYZ(0, R.x, R.y - T.ringRadiusM, R.z); q.setXYZ(1, R.x, TABLE_Y, R.z); q.needsUpdate = true;
      }
      this.ringGuide.visible = this.ringLine.visible = on && this.guides !== false;
      if (this.guides === false) this.guide.visible = this.guideLine.visible = false;
    }
    const show = D.state === 'flying' && !D.remote ? 1 : 0;
    this.ringVis += (show - this.ringVis) * (1 - Math.exp(-8 * dt));
    this.ring.visible = this.ringVis > 0.02;
    if (this.ring.visible) {
      this.ring.position.copy(D.ring.pos);
      this.ring.lookAt(_v.copy(D.ring.pos).add(D.ring.normal).applyMatrix4(this.group.matrixWorld));
      const pop = Math.min(1, D.ring.age * 3);
      this.ring.scale.setScalar(Math.max(0.01, this.ringVis * (0.4 + 0.6 * pop) * (1 + 0.04 * Math.sin(D.time * 5))));
    }
    D.sparks.forEach((s, i) => {
      const o = this.sparks[i]; o.visible = s.alive && show > 0 && (this.hero || this.showTargets);
      if (o.visible) { o.position.copy(s.pos); o.position.y += Math.sin(D.time * 2 + s.seed) * 0.008; o.children[0].rotation.y = D.time * 2 + s.seed; }
    });

    // steam over the coffee
    const hot = A.coffeeShown * (A.sipK ? 1 - A.sipK : 1);
    _v.set(0, 0.1, 0).applyQuaternion(A.mug.xf.quat).add(A.mug.xf.pos);
    for (const s of this.steam) {
      const k = (s.userData.k + A.time * 0.28) % 1;
      s.visible = hot > 0.05 && this.steamOn !== false;
      if (!s.visible) continue;
      s.position.set(_v.x + Math.sin(k * 5 + s.userData.k * 20) * 0.015 * k, _v.y + k * 0.16, _v.z + Math.cos(k * 4 + s.userData.k * 9) * 0.012 * k);
      s.scale.setScalar(0.04 + k * 0.08);
      s.material.opacity = Math.sin(Math.PI * k) * 0.10 * hot;
      s.material.rotation = s.userData.k * 6 + k;
    }
  }
  gazeTarget(o) {
    const A = this.actor;
    if (A.lookW > 0) return o.copy(A.look);
    if (A.holding === 'pad') return o.copy(A.drone.pos);
    if (A.holding === 'ball') return o.copy(A.ball.xf.pos);
    if (A.holding === 'mug') return o.copy(A.mug.xf.pos).lerp(this.gaze, 0.5);
    return o.copy(this.gaze);
  }
  shadow(s, p, r, range) {
    const h = Math.max(0, p.y - TABLE_Y), k = Math.max(0, 1 - h / range);
    s.visible = k > 0.01;
    s.position.x = p.x; s.position.z = p.z;
    s.scale.set(r * 2 * (1 + h * 3), 1, r * 2 * (1 + h * 3));
    s.material.opacity = s.userData.o * k;
  }
  dispose() { this.group.removeFromParent(); }
}
