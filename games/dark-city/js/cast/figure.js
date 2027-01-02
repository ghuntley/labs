// One person: skeleton, blended motion, gaze, face, hands and swinging cloth.
import * as THREE from '../vendor/three.js';
import { clamp, damp, lerp, smooth, rng, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { CAST } from '../core/vocab.js';
import { MOODS, CARRIAGE, GAIN } from './moods.js';
import { blendFrom } from './anim.js';
import { morph, setLod, headGeometry } from './build.js';
import { clothMaterial, headMaterial, hairMaterial, figureUniforms, shared } from './shade.js';
import { GRIPS, IMPLIED, IMPLIED_L, standIn, freeStandIn, cordless } from './held.js';
import { findRide, toBody } from './ride.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), Q_ = Q, bx = V(), by = V();
const qa = Q(), qb = Q(), qc = Q(), qd = Q(), e3 = new THREE.Euler(), va = V(), vb = V(), vc = V(), vd = V(), m4 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
const IDENT = new THREE.Matrix4();

// Finger shapes: [thumb, index, others] curl 0..1, spread.
const HANDS = { point: [0.7, 0.02, 1, 0], temple: [0.8, 0.12, 0.75, 0], spread: [0.05, 0.05, 0.08, 1], claw: [0.35, 0.4, 0.5, 1], fist: [0.9, 1, 1, 0], gun: [0.6, 0.45, 1, 0], open: [0.1, 0.08, 0.12, 0.3] };
const LOCO_OK = /^(float|floatTune|hover|swim|tread|climb|carried|row|cower|sneak)/; // poses that persist while moving
const UPPER_WHILE_MOVING = /^(aim|aimRifle|holdPhone|holdUp|handsUp|read|tune|tunePush|tuneStrain|command|smoke|drink|armsCrossed)/;
const SLOTS = { pad: 'handL', handR: 'handR', handL: 'handL', right: 'handR', left: 'handL', R: 'handR', L: 'handL', r: 'handR', l: 'handL', head: 'head', chest: 'upperChest', back: 'upperChest', hips: 'hips', hip: 'hips', mouth: 'head' };

export class Figure {
  constructor(cast, id, asset, o = {}) {
    const { kit, anims, R } = cast;
    this.cast = cast; this.kit = kit; this.anims = anims; this.R = R; this.id = id; this.asset = asset; this.def = asset.def; this.o = o;
    this.state = {}; this.rand = rng(o.seed ?? `${id}:${cast.count}`);
    const fr = kit.frames[asset.fr], B = (this.B = kit.B);
    this.sex = fr.sex; this.nt = anims.nt; this.hero = !!(o.hero ?? false);
    this.height = (asset.id !== id && CAST[id]?.[2]) || asset.height; this.scale = this.height / fr.h;
    this.root = new THREE.Group(); this.root.name = 'figure:' + id; this.root.userData.figure = this;
    this.body = new THREE.Group(); this.body.scale.setScalar(this.scale); this.root.add(this.body);

    // skeleton: bones rest in the T-pose; the inverse binds carry the lowered arms the meshes were made in
    this.rest = fr.joints.map((j) => new THREE.Vector3(...j));
    this.rest[B.eyeL].set(...asset.face.meta.eyes[0]); this.rest[B.eyeR].set(...asset.face.meta.eyes[1]);
    this.bones = kit.bones.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
    const inv = [], bindW = [];
    this.bones.forEach((b, i) => {
      const p = kit.parent[i], r = new THREE.Quaternion(...(kit.bind[b.name] || [0, 0, 0, 1]));
      let w;
      if (p < 0) { b.position.copy(this.rest[i]); this.body.add(b); w = this.rest[i].clone(); }
      else { b.position.subVectors(this.rest[i], this.rest[p]); this.bones[p].add(b); w = b.position.clone().applyQuaternion(bindW[p].r).add(bindW[p].w); }
      bindW.push({ w, r }); inv.push(new THREE.Matrix4().compose(w, r, new THREE.Vector3(1, 1, 1)).invert());
    });
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    this.hip = this.rest[0].y; this.hipW = this.hip * this.scale;

    // meshes
    // the player's own figure fades only to clear the camera, so it does so plainly
    this.U = figureUniforms(); this.U.uCFx.value.w = this.hero && !o.ghost ? 0 : 1;
    const shadows = (R.q?.shadows ?? 1) > 0 && o.shadows !== false;
    const add = (geo, mat, kind) => {
      const m = new THREE.SkinnedMesh(geo, mat); m.bind(this.skeleton, IDENT); m.name = kind;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); m.castShadow = shadows && (kind !== 'hair' || this.hero || (R.q?.level ?? 2) >= 3); m.receiveShadow = shadows;
      m.userData.cast = kind; m.userData.noBatch = true; this.body.add(m); return m;
    };
    this.own = [];
    const own = (x) => { this.own.push(x); return x; };
    // crowd members share geometry and materials
    const shareMat = asset.shared;
    if (shareMat) { this.U = asset.U; }
    this.cloth = add(shareMat ? asset.geo : own(cloneLods(asset.geo)), shareMat ? asset.mats.cloth : own(clothMaterial(R, kit, cast.atlas, cast.weave, this.U)), 'cloth');
    this.headGeo = shareMat ? asset.headGeo : own(headGeometry(asset.face, asset.face.head, asset.neck));
    this.head = add(this.headGeo, shareMat ? asset.mats.head : own(headMaterial(R, asset.face, cast.weave, this.U, { alien: this.def.alien })), 'head');
    if (asset.hair) {
      const hc = new THREE.Color('#' + (o.hairColor || this.def.hair[1])), lvl = R.q?.level ?? 2, soft = !shareMat && !!asset.hairTex && (lvl >= 3 || (lvl >= 2 && this.hero));
      this.hair = add(shareMat ? asset.hair : own(cloneLods(asset.hair)), shareMat ? asset.mats.hair : own(hairMaterial(R, asset.hairTex, hc, this.U, false, soft)), 'hair');
      if (soft) { this.fringe = add(this.hair.geometry, own(hairMaterial(R, asset.hairTex, hc, this.U, true)), 'fringe'); this.fringe.castShadow = false; this.fringe.renderOrder = 1; }
    }
    this.meshes = [this.cloth, this.head, this.hair].filter(Boolean);
    this.casts = this.meshes.filter((m) => m.castShadow); this.casting = true; this.rank = Infinity;
    // on phones the coarser mesh casts the shadow
    if (cast.thrifty && !shareMat) for (const m of this.casts) {
      const g = m.geometry; if (!g.userData.lod[1]) continue;
      m.onBeforeShadow = () => setLod(g, 1); m.onAfterShadow = () => setLod(g, this.lod);
    }

    // motion state
    const A = anims; this.pose = A.buffer(); this.prev = A.buffer(); this.tmp = A.buffer();
    this.cur = null; this.curName = ''; this.t = this.rand() * 10; this.phase = this.rand(); this.fade = 1; this.fadeDur = 0.3;
    this.speed = 0; this.moveW = 0; this.time = this.rand() * 100; this.acts = null; this.over = null; this.overW = 0; this.overClip = null;
    this.lean = 0; this.bank = 0; this.lastYaw = 0; this.lastPos = V(); this.vel = V(); this.fresh = true; this.seatK = 0; this.seatPrev = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.lookW = 0; this.gaze = [0, 0]; this.glance = [0, 0]; this.glanceT = this.rand() * 2;
    this.w = new Float32Array(kit.shapes.length); this.wOut = new Float32Array(kit.shapes.length); this.wLast = new Float32Array(kit.shapes.length).fill(-1);
    this.carry = { nod: 0, tilt: 0, turn: 0, gaze: 1, down: 0, still: 0 };
    this.blinkT = 0.5 + this.rand() * 3; this.blink = -1; this.talk = 0; this.mouth = { open: 0, round: 0, wide: 0 }; this.stress = 0; this.shut = 0; this.syl = 0; this.sylT = 0; this.sylV = [0, 0, 0];
    this.hands = [[0.25, 0.25, 0.3, 0], [0.25, 0.25, 0.3, 0]];
    this.slots = {}; this.lod = 0; this.acc = 0; this.tick = Math.floor(this.rand() * 4); this.tuneK = 0; this.sleepK = 0;
    this.idleClip = this.def.idle || 'idle'; this.gaitName = this.def.gait || 'walk';
    this.sleepClip = this.rand() < 0.7 ? 'sleepStand' : 'sleepStand2';
    // cloth springs
    this.hem = asset.hem; this.np = kit.panels;
    if (this.hem != null) { this.pan = Array.from({ length: this.np }, (_, i) => { const a = (i / this.np) * Math.PI * 2; return { x: Math.sin(a), z: Math.cos(a), d: DOWN.clone(), v: V(), e: DOWN.clone(), ev: V() }; }); }
    this.hs = { x: 0, z: 0, vx: 0, vz: 0 };
    this.browOff = new THREE.Vector3(...asset.face.meta.brow).sub(this.rest[B.head]);
    this.mouthOff = new THREE.Vector3(...asset.face.meta.mouth).sub(this.rest[B.head]);
    this.faceOff = new THREE.Vector3().addVectors(this.rest[B.eyeL], this.rest[B.eyeR]).multiplyScalar(0.5).sub(this.rest[B.head]);
    this.root.userData.dynamic = true;
    if (R.contact && o.shadows !== false && (R.q?.level ?? 2) > 0) this.contact = R.contact(this.body, { radius: 0.42 * this.height / 1.8 });
    if (this.def.hold) for (const [slot, item] of Object.entries(this.def.hold)) this.hold(item, slot);
    this.update(0, o.state || {});
  }

  // ------------------------------------------------------------ control
  clip(name, kind = 'pose') { return this.anims.find(name, this.sex, kind); }
  duration(name) { const c = this.clip(name, 'act'); return c ? c.dur : 0; }
  act(name, { rate = 1, hold } = {}) {
    const c = this.clip(name, 'act'); if (!c) return 0;
    if (this.acting && this.acting.w > 0.05) this.snapshot(T.actInSec);
    const keep = hold ?? !!c.hold;
    this.acting = { c, name, t: 0, rate: rate || 1, hold: keep, w: 0, mask: c.mask && c.mask !== 'full' ? c.mask : null, out: false, into: !!c.hold }; // falls take the whole body
    return c.dur / (rate || 1);
  }
  stop() { if (this.acting) { this.acting.hold = false; this.acting.out = true; } }
  get busy() { return !!this.acting && !this.acting.out && this.acting.t < this.acting.c.dur; }
  snapshot(d) { this.prev.set(this.pose); this.seatPrev = this.seatK; this.fade = d > 0 && !this.fresh ? 0 : 1; this.fadeDur = d || 1; }
  teleport() { this.fresh = true; this.fade = 1; if (this.acting?.hold || this.acting?.out) this.acting = null; }

  bone(name, out = V()) {
    const B = this.B; let b = this.bones[B[name]], off = null;
    if (name === 'head') off = this.faceOff; else if (name === 'brow') { b = this.bones[B.head]; off = this.browOff; }
    else if (name === 'mouth') { b = this.bones[B.head]; off = this.mouthOff; } else if (name === 'eyes') { b = this.bones[B.head]; off = this.faceOff; }
    else if (name === 'chest') { b = this.bones[B.upperChest]; off = vc.set(0, 0.05, 0.08); }
    else if (name === 'handL' || name === 'handR') off = this.gripPoint(name, vc);
    if (!b) b = this.bones[B.upperChest];
    this.root.updateWorldMatrix(true, false); this.syncWorld(b);
    out.set(0, 0, 0); if (off) out.copy(off); return out.applyMatrix4(b.matrixWorld);
  }
  syncWorld(b) { const chain = []; for (let o = b; o && o !== this.root; o = o.parent) chain.push(o); for (let i = chain.length - 1; i >= 0; i--) { const o = chain[i]; o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); } }
  gripPoint(hand, out) { const k = this.rest[this.B['index' + hand[4]]].clone().sub(this.rest[this.B[hand]]); return out.set(k.x * 0.85, -0.028 * (this.hip / 0.98), k.z * 0.4); }

  // slot: handR (default), handL, head, chest, back, hips, mouth, or any bone name.
  attach(slot, obj) {
    if (slot && slot.isObject3D) [slot, obj] = ['handR', slot];
    slot = slot || 'handR';
    const old = this.slots[slot];
    if (old) { old.pivot.removeFromParent(); dropHeld(old); delete this.slots[slot]; }
    if (!obj) return null;
    const h = obj.userData.held; return this.mount(slot, obj, typeof h === 'string' ? h : obj.userData.id || obj.name);
  }
  mount(slot, obj, id) {
    const bn = SLOTS[slot] || (this.B[slot] != null ? slot : 'handR'), bone = this.bones[this.B[bn]], pivot = new THREE.Group();
    const [mode, curl] = GRIPS[id] || ['fist', 0.8];
    const s = { obj, pivot, id, mode, curl, bone: bn };
    if (bn === 'handL' || bn === 'handR') {
      const sg = bn === 'handL' ? 1 : -1; this.gripPoint(bn, pivot.position);
      // in the T-pose fingers run along x*sg, the palm faces -Y and the thumb +Z
      const f = new THREE.Vector3(sg, 0, 0), palm = new THREE.Vector3(0, -1, 0), th = new THREE.Vector3(0, 0, 1), k = this.hip / 0.98;
      let z, y;
      if (mode === 'gun') { z = f.clone().addScaledVector(th, 0.2).normalize(); y = th.clone(); }
      else if (mode === 'pinch') { z = f.clone().addScaledVector(th, 0.5).normalize(); y = palm.clone(); pivot.position.x += sg * 0.02 * k; pivot.position.z += 0.02 * k; }
      else if (mode === 'smoke') { z = f.clone().addScaledVector(palm, 0.5).addScaledVector(th, 0.3).normalize(); y = th.clone(); pivot.position.x += sg * 0.03 * k; pivot.position.z += 0.015 * k; }
      else if (mode === 'down') { z = th.clone().negate(); y = f.clone(); }
      else if (mode === 'up') { z = f.clone(); y = th.clone(); pivot.position.y -= 0.025 * k; }
      else if (mode === 'ear') { z = th.clone(); y = palm.clone().negate(); }
      else if (mode === 'staff') { z = th.clone().negate().addScaledVector(f, 0.5).normalize(); y = f.clone(); }
      else if (mode === 'tool') { z = th.clone().addScaledVector(f, 1.1).normalize(); y = f.clone(); }
      else { z = th.clone().addScaledVector(f, 0.35).normalize(); y = f.clone(); }
      basis(pivot.quaternion, y, z); s.base = pivot.quaternion.clone(); s.at = pivot.position.clone();
      if (mode === 'chest') { s.bone = 'upperChest'; pivot.position.set(0, -0.1 * k, 0.2 * k); pivot.quaternion.identity(); s.base.identity(); s.at.copy(pivot.position); this.bones[this.B.upperChest].add(pivot); }
      else bone.add(pivot);
    } else {
      if (slot === 'back') { pivot.position.set(0, 0, -0.16); pivot.rotation.y = Math.PI; }
      else if (slot === 'mouth') pivot.position.copy(this.mouthOff);
      else if (bn === 'head') pivot.position.set(0, this.faceOff.y + 0.12, this.faceOff.z - 0.08);
      else if (bn === 'upperChest') pivot.position.set(0, 0, 0.16);
      else if (bn === 'hips') pivot.position.set(-0.18, 0, 0.05);
      bone.add(pivot); s.mode = 'fixed';
    }
    pivot.scale.setScalar(1 / this.scale);
    if (obj) pivot.add(obj);
    this.slots[slot] = s; return obj;
  }
  // Puts a named thing in a hand. Models come from the prop library when there is one.
  hold(id, slot = 'handR') {
    slot = slot || 'handR';
    this.attach(slot, null); if (!id) return null;
    const props = id === 'pencil' || id === 'pad' ? null : this.cast.props?.();
    if (props) {
      this.mount(slot, null, id); const s = this.slots[slot]; s.lent = true;
      Promise.resolve(props).then((p) => p.held(id)).then((obj) => (obj && !obj.userData.missing ? obj : standIn(this.R, id)), () => standIn(this.R, id)).then((obj) => {
        s.obj = obj; if (this.slots[slot] !== s || this.dead) { dropHeld(s); return; }
        if (id === 'phone') cordless(obj);
        s.pivot.add(obj);
      });
      return s.pivot;
    }
    return this.mount(slot, standIn(this.R, id), id);
  }
  // A pose that calls for something in the hand supplies it when the hand is empty.
  imply(s) {
    const name = s.asleep || this.o.imply === false ? null : s.overlay || this.curName;
    const want = IMPLIED[name] && !this.slots.handR && !this.slots.handL && !this.def.alien ? IMPLIED[name] : null;
    if (want === (this.slots.implied?.id || null)) return;
    this.hold(want, 'implied');
    const also = want && IMPLIED_L[name]; if (also || this.slots.pad) this.hold(also || null, 'pad');
  }

  dispose() {
    if (this.dead) return; this.dead = true;
    for (const k in this.slots) this.attach(k, null);
    this.contact?.remove(); this.root.removeFromParent(); this.skeleton.dispose();
    for (const x of this.own) x.dispose();
    this.cast.release(this);
  }

  // ------------------------------------------------------------ per frame
  update(dt, s = this.state) {
    s = s || {}; this.state = s; dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const fresh = this.fresh;
    // far figures think less often
    const cam = this.R.camera; let dist = 0;
    if (cam) { this.root.getWorldPosition(va); dist = va.distanceTo(cam.position); }
    this.dist = dist;
    let lod = !this.hero && dist > T.lodM * (this.cast.lodK || 1) ? 1 : 0;
    if (this.cast.thrifty && cam) {
      const k = this.cast.lodK || 1;
      // a long lens brings figures nearer
      const seen = dist * Math.min(1.3, Math.max(0.5, (cam.fov || 50) / 50));
      if (!this.hero && !this.asset.shared) {
        const e = cam.matrixWorld.elements, ahead = -((va.x - cam.position.x) * e[8] + (va.y + 1 - cam.position.y) * e[9] + (va.z - cam.position.z) * e[10]);
        this.rank = seen * (s.talk > 0.02 || s.lips ? 0.4 : 1) * (this.def.hero ? 0.75 : 1) * (this.lod ? 1 : 0.85) + (ahead < -0.5 ? 20 : 0);
        lod = seen > T.lodM * k || (seen > T.lodKeepM && !this.cast.affords(this)) ? 1 : 0;
      }
      const casting = this.hero || dist < T.shadowM * k;
      if (casting !== this.casting && !this.ghost) { this.casting = casting; for (const m of this.casts) m.castShadow = casting; }
    }
    if (lod !== this.lod && !this.asset.shared) { this.lod = lod; for (const m of this.meshes) setLod(m.geometry, lod); if (this.fringe) this.fringe.visible = !lod && !this.ghost; }
    if (!fresh && dt > 0 && dist > T.farM * 0.5 && !this.hero && !this.R.capture) {
      this.acc += dt; const every = dist > T.farM ? 4 : 2; if (++this.tick % every) return; dt = Math.min(this.acc, 0.15);
    }
    this.acc = 0;
    this.time += dt;
    this.motion(dt, s, fresh);
    this.apply(dt, s, fresh);
    this.face(dt, s, fresh);
    const fx = this.U.uCFx.value;
    if (!this.asset.shared) {
      const c = this.acting?.c.tune ? this.acting : null;
      const want = clamp(Math.max(+s.tune || 0, c ? c.w * 0.8 : 0, (this.cur?.tune || (this.overW > 0.5 && this.overClip?.tune)) ? 0.35 : 0), 0, 1);
      this.tuneK = fresh ? want : damp(this.tuneK, want, 6, dt);
      fx.x = clamp(Math.max(+s.wet || 0, this.def.wet || 0), 0, 1); fx.y = this.tuneK * (0.4 + 0.6 * (this.R.settings?.flash ?? 1)); fx.z = clamp(+s.fade || 0, 0, 1);
      this.body.visible = fx.z < 0.999;
      if ((fx.z > 0.001) !== !!this.ghost) this.haunt(fx.z > 0.001);
      if (this.ghost) for (const m of this.meshes) if (m.material.isMeshLambertMaterial) m.material.opacity = 1 - fx.z;
      if (this.tuneK > 0.001) this.bone('brow', this.U.uCBrow.value);
      if (this.tuneK > 0.001 || this.ghost) shared.uCClock.value = this.cast.clock(this, dt);
    }
    if (this.contact) {
      const k = this.cur?.air || this.ghost || s.air || this.ride ? 0 : 0.55;
      if (k !== this.contactK || !!this.cur?.lie !== this.contactLie) { this.contactK = k; this.contactLie = !!this.cur?.lie; this.contact.set({ k, size: this.contactLie ? [0.8 * this.scale, 1.9 * this.scale] : undefined }); }
    }
    this.fresh = false;
  }

  // Switches between solid and translucent. A depth-only pass first keeps inner layers from showing through.
  haunt(on) {
    this.ghost = on;
    if (on && !this.depth) this.depth = this.meshes.map((m) => {
      const src = m.material, d = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: src.side, map: m === this.hair ? src.map : null, alphaTest: m === this.hair ? src.alphaTest : 0 });
      d.userData.gfx = false; this.own.push(d);
      const z = new THREE.SkinnedMesh(m.geometry, d); z.bind(this.skeleton, IDENT); z.boundingSphere = m.boundingSphere; z.renderOrder = 5; z.userData.noBatch = true; z.userData.noShadow = true;
      this.body.add(z); return z;
    });
    for (const z of this.depth || []) z.visible = on;
    if (this.fringe) this.fringe.visible = !on && !this.lod;
    for (const m of this.meshes) {
      const t = m.material; t.transparent = on; t.depthWrite = !on; t.forceSinglePass = true; t.needsUpdate = true;
      if (t.userData.a2c === undefined) t.userData.a2c = t.alphaToCoverage; t.alphaToCoverage = on ? false : t.userData.a2c;
      if (on) { m.userData.shadow = m.castShadow; m.castShadow = false; } else { m.castShadow = !!m.userData.shadow; t.opacity = 1; }
      m.renderOrder = on ? 6 : 0;
    }
  }

  choose(s) {
    let name = s.pose || null; const moving = (s.speed || 0) > T.moveStartMps;
    if (s.asleep) {
      if (!name || !/^(sleep|lie|sitSlump|carried|recline)/.test(name)) name = name && /^sit/.test(name) ? 'sitSlump' : name === 'leanWall' ? 'sleepWall' : name && /^(crouch|kneel|cower)/.test(name) ? 'lieSide' : this.sleepClip;
    } else if (s.air && !name) name = this.def.alien ? 'hover' : 'air';
    if (name === 'idle' && this.def.idle) name = this.def.idle;
    if (name && this.def.poses?.[name]) name = this.def.poses[name];
    else if (name === 'talk' && this.def.alien) name = this.clip('talkAlien') ? 'talkAlien' : null;
    else if (name === 'sleepStand' && s.asleep) name = this.sleepClip;
    // an accordion is played on the lap by whoever already sits, behind the wheel too
    if ((name === 'sitDrive' || (s.overlay === 'playAccordion' && name && this.clip(name)?.seat)) && (this.slots.handR?.id === 'accordion' || this.slots.handL?.id === 'accordion') && this.clip('sitAccordion')) name = 'sitAccordion';
    if (name === 'carryBody' && moving && !s.asleep && this.clip('carry', 'gait')) return { name: null, over: null, gait: 'carry' };
    if (name && moving && !s.asleep && !LOCO_OK.test(name)) return { name: null, over: UPPER_WHILE_MOVING.test(name) ? name : null };
    return { name, over: null };
  }

  motion(dt, s, fresh) {
    const A = this.anims, P = this.pose;
    const { name, over, gait } = this.choose(s); if (gait || (s.speed || 0) > T.moveStartMps) this.gaitNow = gait || null;
    const key = name && this.clip(name) ? name : '';
    if (key !== this.curName || !this.started) {
      const was = this.cur, next = key ? this.clip(key) : null;
      let d = T.poseFadeSec;
      if (next?.seat || was?.seat) d = T.sitFadeSec; if (next?.lie || was?.lie) d = T.lieFadeSec;
      if (s.asleep && next?.shut) d = T.sleepFadeSec; else if (was?.shut && this.wasAsleep) d = T.wakeFadeSec;
      if (this.started) this.snapshot(d);
      // getting up from a held fall flows straight into the next pose
      const held = this.acting?.hold && this.started ? this.acting : null;
      if (held && next?.lie && held.c.hold) { held.hold = false; held.out = held.t >= held.c.dur; } // a fall flows on into lying
      else if (held && (held.t >= held.c.dur || !held.c.hold)) this.acting = null;
      this.cur = next; this.curName = key; this.t = next ? (next.loop ? this.rand() * next.dur : 0) : this.t; this.started = true;
    }
    this.wasAsleep = !!s.asleep;
    const sp = Math.max(0, +s.speed || 0);
    const before = this.speed; this.speed = fresh ? sp : damp(this.speed, sp, T.speedDampPerSec, dt);
    this.t += dt * (s.rate || 1);

    // aboard a car or boat
    if (!this.cur?.seat || this.asset.shared) this.ride = null;
    else if (fresh || (this.rideT = (this.rideT || 0) - dt) <= 0 || this.rideFor !== this.cur) { this.ride = s.ride === false ? null : findRide(this.root); this.rideT = 1 + this.rand() * 0.5; this.rideFor = this.cur; }
    if (this.ride?.oars && this.curName === 'row') this.stroke(dt, fresh);

    if (this.cur) {
      A.sample(this.cur, this.t, P, 1); this.seatK = this.cur.seat ? 1 : 0;
    } else {
      this.seatK = 0;
      const idle = this.clip(this.idleClip) || this.clip('idle');
      A.sample(idle, this.t, P, 1);
      const mw = sp > T.moveStartMps ? 1 : 0; this.moveW = fresh ? mw : damp(this.moveW, mw, T.moveBlendPerSec, dt);
      if (this.moveW > 0.005) this.locomote(dt, s, P);
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); const w = smooth(this.fade); blendFrom(this.prev, P, w, this.nt); this.seatK = lerp(this.seatPrev, this.seatK, w); }

    // upper body laid over whatever the legs do
    const ov = s.overlay === 'playAccordion' && this.curName === 'sitAccordion' ? null : s.overlay || over;
    const oc = ov ? this.clip(ov) : null; if (oc) this.overName = ov;
    if (oc && oc !== this.overClip) { if (this.overClip && this.overW > 0.05) { this.overPrev = this.overClip; this.overMix = 0; this.overPrevT = this.overT; } else this.overMix = 1; this.overClip = oc; this.overT = 0; }
    const ow = oc ? 1 : 0; this.overW = fresh ? ow : clamp(this.overW + (ow ? 1 : -1) * dt / T.overlayFadeSec, 0, 1);
    if (this.overClip && this.overW > 0) {
      this.overT += dt; const mask = this.cur?.lie || this.curName === 'hang' ? A.masks.head : A.masks[this.overClip.over || this.overClip.mask] || A.masks.upper;
      if (this.overPrev && this.overMix < 1) { this.overMix = Math.min(1, this.overMix + dt / T.overlayFadeSec); A.sample(this.overPrev, this.overPrevT, P, smooth(this.overW), mask); A.sample(this.overClip, this.overT, P, smooth(this.overW) * this.overMix, mask); }
      else A.sample(this.overClip, this.overT, P, smooth(this.overW), mask);
    } else if (!oc) this.overClip = null;

    // one-shot
    const a = this.acting;
    if (a) {
      a.t += dt * a.rate; const end = a.c.dur;
      const outS = a.c.hold ? T.lieFadeSec : T.actOutSec;
      if (!a.hold && a.t > end - (a.c.hold ? 0 : outS * a.rate)) a.out = true;
      a.w = fresh && a.hold ? 1 : clamp(a.w + (a.out ? -dt / outS : dt / T.actInSec), 0, 1);
      let mask = a.mask ? A.masks[a.mask] : null;
      // a full-body act done on the move, seated or lying keeps to the upper body
      if (!a.into) {
        if (!mask && !a.hold && (this.moveW > 0.5 && !this.cur || this.cur?.seat || this.cur?.lie || this.cur?.air || /^(kneel|crouch|cower|hang|sit)/.test(this.curName)) && !(/^(getUp|wake)$/.test(a.name) || /^(jump|land|vault|climbUp)$/.test(a.name) && !this.cur)) mask = A.masks.upper;
        if (!mask && (this.cur?.lie || this.curName === 'hang') && !a.hold) mask = A.masks.head;
      }
      A.sample(a.c, Math.min(a.t, end), P, smooth(a.w), mask);
      if (!mask) this.seatK *= 1 - a.w;
      if (a.out && a.w <= 0) this.acting = null;
    }
    this.accel = dt > 0 ? (this.speed - before) / dt : 0;
  }

  locomote(dt, s, P) {
    const A = this.anims; let g = this.gaitNow || s.gait || this.gaitName;
    if (g === 'walk' && this.def.gait && !s.gaitForce) g = this.def.gait;
    const k = this.hipW, sp = this.speed, nat = (c) => c.speed * k;
    let a = this.clip(g, 'gait') || this.clip('walk', 'gait'), b = a, mixK = 0;
    if (!a.speed) a = b = this.clip('walk', 'gait');
    if (g === 'walk' || g === 'walkFast' || g === 'walkSlow' || g === 'run' || g === 'sprint' || g === 'stroll') {
      // choose among the natural paces by speed, leaning toward the one asked for
      const lad = (this.ladder ||= ['walkSlow', 'walk', 'walkFast', 'jog', 'run', 'sprint'].map((n) => this.clip(n, 'gait')).filter(Boolean).sort((x, y) => x.speed - y.speed));
      let i = 0; while (i < lad.length - 1 && sp > nat(lad[i + 1])) i++;
      a = lad[i]; b = lad[Math.min(i + 1, lad.length - 1)];
      if ((g === 'run' || g === 'sprint') && sp > 1.2) {
        const r = this.clip(g, 'gait'), j = this.clip('jog', 'gait'), x = this.clip('sprint', 'gait');
        if (g === 'run' && sp < nat(r)) { a = j; b = r; mixK = clamp((sp - nat(j)) / (nat(r) - nat(j)), 0, 1); }
        else if (g === 'run') { a = r; b = x; mixK = clamp((sp - nat(r)) / (nat(x) - nat(r)), 0, 1); }
        else a = b = x;
      } else if (a !== b) {
        mixK = clamp((sp - nat(a)) / (nat(b) - nat(a)), 0, 1);
        // the game walks briskly; keep walking until well past a natural pace, then commit to a jog
        if (i === 2) mixK = smooth((sp / (k / 0.98) - T.jogFromMps) / 0.4);
      }
    } else if (g === 'limp' && sp > 2.6) { b = this.clip('jog', 'gait'); mixK = clamp((sp - 2.6) / 1, 0, 0.7); }
    const cyc = (c) => c.dur / (c.cycles || 1);
    const v = lerp(nat(a), nat(b), mixK), per = lerp(cyc(a), cyc(b), mixK);
    const cad = clamp(Math.max(sp, T.minStrideMps) / v, 0.5, g === 'limp' ? 2.2 : T.maxCadence);
    this.phase = (this.phase + (dt * cad) / per) % 2;
    A.sample(a, this.phase * cyc(a), P, this.moveW);
    if (mixK > 0.01 && b !== a) A.sample(b, this.phase * cyc(b), P, this.moveW * mixK);
  }

  rot(b, x, y, z) { this.bones[b].quaternion.multiply(qa.setFromEuler(e3.set(x, y, z, 'YXZ'))); }

  apply(dt, s, fresh) {
    const B = this.B, P = this.pose, bones = this.bones, e = this.nt * 4, c = this.cur;
    for (let i = 0; i < this.nt; i++) bones[i].quaternion.fromArray(P, i * 4);
    // hips: scaled with the body, except that every sitter meets the same seat
    let y = P[e + 1] * this.hip;
    if (this.seatK > 0) { const ref = P[e + 1] * this.anims.hip; y = lerp(y, (ref - 0.105) / this.scale + 0.105 * (this.hip / this.anims.hip), this.seatK); }
    else if (c?.water != null) y += c.water / this.scale - c.water * (this.hip / this.anims.hip); // every swimmer meets the same surface
    bones[0].position.set(P[e] * this.hip + this.rest[0].x, y, P[e + 2] * this.hip + this.rest[0].z);
    this.closeIn(dt, fresh);
    this.seize(dt, s, fresh);
    if (this.ride) this.aboard();

    // how the root itself is moving
    this.root.updateWorldMatrix(true, false);
    const wp = va.setFromMatrixPosition(this.root.matrixWorld), me = this.root.matrixWorld.elements, yaw = Math.atan2(me[8], me[10]);
    let turn = 0;
    if (fresh) { this.vel.set(0, 0, 0); }
    else if (dt > 0) {
      vb.subVectors(wp, this.lastPos).divideScalar(dt); if (vb.lengthSq() > 400) vb.set(0, 0, 0);
      const cs = Math.cos(yaw), sn = Math.sin(yaw); vc.set(vb.x * cs - vb.z * sn, vb.y, vb.x * sn + vb.z * cs);
      this.vel.lerp(vc, 1 - Math.exp(-10 * dt)); turn = wrap(yaw - this.lastYaw) / dt;
    }
    this.lastPos.copy(wp); this.lastYaw = yaw;

    const t = this.time, live = c?.still || this.def.alien ? 0.3 : 1, upright = !c?.lie;
    // lean into starts, stops and turns
    const mv = this.cur ? 0 : this.moveW;
    this.lean = damp(this.lean, clamp(this.accel * T.leanPerMps2, -T.leanMaxRad, T.leanMaxRad) * mv + (this.def.stoop || 0), 6, dt);
    this.bank = damp(this.bank, clamp(-turn * this.speed * T.turnLeanPerRad * 0.3, -T.turnLeanMaxRad, T.turnLeanMaxRad) * mv, 5, dt);
    if (Math.abs(this.lean) + Math.abs(this.bank) > 1e-3) { this.rot(B.spine, this.lean * 0.5, 0, this.bank * 0.5); this.rot(B.chest, this.lean * 0.5, 0, this.bank * 0.5); }
    // breath
    const br = Math.sin(t * T.breathHz * 6.283 * (s.asleep ? 0.7 : 1)) * T.breathRad * (s.asleep ? 1.8 : 1) * live;
    this.rot(B.chest, -br, 0, 0); this.rot(B.upperChest, -br * 0.6, 0, 0); this.rot(B.neck, br, 0, 0);
    // trembling, and the strain of tuning
    const motionK = this.R.settings?.motion ?? 1;
    const tr = Math.max(+s.tremble || 0, this.tuneK * 0.6) * T.trembleRad * (0.3 + 0.7 * motionK);
    if (tr > 1e-4) {
      const f = t * T.trembleHz, n = (k) => Math.sin(f * 6.283 + k) * 0.6 + Math.sin(f * 9.1 + k * 2.3) * 0.4;
      this.rot(B.upperChest, n(1) * tr * 0.4, n(2) * tr * 0.4, 0); this.rot(B.head, n(3) * tr, n(4) * tr, n(5) * tr * 0.5);
      this.rot(B.foreArmL, 0, n(6) * tr * 1.5, 0); this.rot(B.foreArmR, 0, n(7) * tr * 1.5, 0); this.rot(B.handL, n(8) * tr * 3, 0, n(9) * tr * 2); this.rot(B.handR, n(10) * tr * 3, 0, n(11) * tr * 2);
    }

    // gaze
    const C = this.carry; let ty = 0, tp = 0, on = 0, gy = 0, gp = 0;
    const look = s.look;
    if (look && !s.asleep && !(c?.shut) && this.curName !== 'embrace' && !(this.acting && !this.acting.mask && this.acting.w > 0.5)) {
      if (look.isVector3) vb.copy(look); else vb.set(look[0], look[1], look[2]);
      this.root.worldToLocal(vb); vb.divideScalar(this.scale);
      // direction in the frame of the chest
      this.chain(B.upperChest, qc, vc);
      vb.sub(vc).sub(vd.set(0, this.rest[B.head].y - this.rest[B.upperChest].y + this.faceOff.y, 0.05).applyQuaternion(qc));
      vb.applyQuaternion(qd.copy(qc).invert());
      const ay = Math.atan2(vb.x, vb.z), ap = -Math.atan2(vb.y, Math.hypot(vb.x, vb.z));
      if (Math.abs(ay) < T.lookGiveUpRad) { on = 1; ty = clamp(ay, -T.lookMaxYawRad, T.lookMaxYawRad); tp = clamp(ap, -T.lookMaxPitchRad, T.lookMaxPitchRad); gy = ay; gp = ap; }
    }
    if (!on) { ty = this.lookYaw; tp = this.lookPitch; }
    const kl = fresh ? 1e3 : T.lookPerSec;
    this.lookW = fresh ? on : damp(this.lookW, on, T.lookBlendPerSec, dt);
    if (fresh || this.lookW < 0.02) { this.lookYaw = ty; this.lookPitch = tp; } else { this.lookYaw = damp(this.lookYaw, ty, kl, dt); this.lookPitch = damp(this.lookPitch, tp, kl, dt); }
    const lw = this.lookW * (this.acting?.mask === 'head' ? 0.3 : 0.9);
    if (lw > 0.005) {
      const cs = upright ? T.chestShare * clamp(Math.abs(this.lookYaw) - 0.3, 0, 1) : 0;
      if (cs) bones[B.upperChest].quaternion.multiply(qa.setFromAxisAngle(Y, this.lookYaw * cs * lw));
      const rem = 1 - cs;
      bones[B.neck].quaternion.slerp(qa.setFromEuler(e3.set(this.lookPitch * 0.4, this.lookYaw * rem * 0.4, 0, 'YXZ')), lw);
      bones[B.head].quaternion.slerp(qa.setFromEuler(e3.set(this.lookPitch * 0.6, this.lookYaw * rem * 0.6, 0, 'YXZ')), lw);
    }
    this.gazeTo = on ? [gy - this.lookYaw * lw, gp - this.lookPitch * lw] : [0, 0];
    // carriage of the head, and the beat of speech
    const talk = this.talk, nod = (this.stress - 0.2 * talk) * T.nodRad;
    if (!c?.lie || !s.asleep) this.rot(B.head, C.nod * (1 - lw * 0.5) + nod + Math.sin(t * 1.9) * 0.012 * talk, C.turn * (1 - lw) + Math.sin(t * 1.3) * 0.04 * talk, C.tilt + Math.sin(t * 0.9 + 1) * 0.03 * talk);

    this.fingers(dt, fresh);
    if (this.pan) this.swing(dt, s, fresh);
    if (this.hair) this.hairSwing(dt, s, fresh);
    this.imply(s);
    // an arm carrying a bag stands off from the body
    for (const k in this.slots) {
      const sl = this.slots[k]; if (!sl.base || this.cur || sl.mode !== 'hang' && sl.mode !== 'up' && sl.mode !== 'shade') continue;
      const sd = sl.bone[4], sg = sd === 'L' ? 1 : -1, w = this.acting && !this.acting.mask ? 1 - this.acting.w : 1 - this.overW;
      if (sl.mode === 'hang') this.rot(B['upperArm' + sd], 0, 0, sg * 0.16 * w);
      else if (w > 0.01) { // cups and umbrellas are carried before the body
        this.chain(B.upperChest, qc, vc); const o = (this._c ||= V()).set(sg * 0.2, sl.mode === 'shade' ? -0.02 : -0.2, 0.36).multiplyScalar(this.hip / 0.98).applyQuaternion(qc).add(vc);
        this.reachTo(sd, o, w, (this._f ||= V()).set(-sg * 0.3, 0.05, 1).normalize(), (this._n ||= V()).set(-sg, 0, -0.3).normalize());
      }
    }
    if (this.ride) this.steer();
    if (this.gripK > 0.01) this.restrain();
    if (this.slots.pad) this.settle(this.slots.pad);
    for (const k in this.slots) { const sl = this.slots[k]; if (sl.base && k !== 'pad') this.settle(sl); }
  }

  // Two who embrace step in to meet, however far apart they were stood.
  closeIn(dt, fresh) {
    let want = 0;
    if (this.curName === 'embrace' && this.cast.live) {
      this.root.updateWorldMatrix(true, false);
      let best = T.embraceReachM;
      for (const o of this.cast.live) {
        if (o === this || o.root.parent !== this.root.parent || (o.state?.pose !== 'embrace')) continue;
        o.root.getWorldPosition(vb); this.root.worldToLocal(vb);
        const d = Math.hypot(vb.x, vb.z);
        if (d < best && vb.z > 0) { best = d; want = clamp((d - T.embraceGapM) / 2, 0, T.embraceStepM); }
      }
    }
    this.inK = fresh || !this.inK && !want ? want : damp(this.inK || 0, want, 8, dt);
    if (this.inK > 1e-3) this.bones[0].position.z += this.inK / this.scale;
  }

  // Whoever stands close behind a hostage with a knife steps up and holds them.
  seize(dt, s, fresh) {
    let who = null;
    if (this.slots.handR?.id === 'knife' && !this.asset.shared && !s.asleep && !s.overlay && (!this.cur || /^(idle|talk|still|proud)/.test(this.curName)) && this.moveW < 0.5) {
      let best = T.captorReachM;
      for (const o of this.cast.live) {
        if (o.state?.pose !== 'hostage' || o === this || o.root.parent !== this.root.parent || !o.root.visible) continue;
        vb.subVectors(o.root.position, this.root.position).applyAxisAngle(Y, -this.root.rotation.y);
        const d = Math.hypot(vb.x, vb.z);
        if (d < best && vb.z > 0.1 && Math.abs(vb.y) < 0.3 && Math.abs(wrap(o.root.rotation.y - this.root.rotation.y)) < 1) {
          best = d; who = o;
          const to = (this.gripTo ||= V()); to.set(vb.x - (vb.x < -0.05 ? -1 : 1) * T.captorSideM, 0, Math.max(0, vb.z - T.captorGapM)).clampLength(0, T.captorStepM);
        }
      }
    }
    if (!who && !this.captive) return;
    if (who) this.captive = who;
    this.gripK = fresh ? (who ? 1 : 0) : damp(this.gripK || 0, who ? 1 : 0, T.captorPerSec, dt);
    if (!who && this.gripK < 0.01 || this.captive.dead) { this.captive = null; this.gripK = 0; return; }
    this.bones[0].position.addScaledVector(this.gripTo, smooth(this.gripK) / this.scale);
    this.rot(this.B.spine, 0.08 * this.gripK, 0, 0);
  }
  // A point of another figure, given in metres in that figure's own frame from one of its bones, in this body.
  onOther(o, bone, x, y, z, out) {
    o.bone(bone, out); o.root.worldToLocal(out); out.x += x; out.y += y; out.z += z;
    return this.root.worldToLocal(o.root.localToWorld(out)).divideScalar(this.scale);
  }
  // One hand on the captive's shoulder, the blade before their throat.
  restrain() {
    const o = this.captive, w = smooth(this.gripK) * (this.acting && this.acting.mask !== 'head' ? 1 - this.acting.w : 1);
    this.gripW = w; if (w < 0.01) return;
    const G = (this._kg ||= V()), Fw = (this._kf ||= V()), N = (this._kn ||= V()), E = (this._ke ||= V());
    this.onOther(o, 'upperArmL', 0.04, 0.05, 0.06, G);
    this.reachTo('L', G, w, Fw.set(-0.5, -0.35, 1).normalize(), N.set(-0.4, -1, -0.3).normalize(), E.set(0.7, -1, -0.3));
    this.onOther(o, 'neck', -0.19, 0.08, 0.21, G);
    this.reachTo('R', G, w, Fw.set(0.45, -0.1, 1).normalize(), N.set(0.2, -0.3, -1).normalize(), E.set(-1, -0.9, -0.1));
  }

  // Keeps time with the oars: the catch when they are drawn furthest forward.
  stroke(dt, fresh) {
    const o = this.ride.oars[0], z = toBody(this, o.o, o.grip, vb).z * this.scale;
    // handles run from about 0.62 m ahead at the catch to 0.08 m at the finish
    const k = clamp((0.62 - z) / 0.54, 0, 1), ph = Math.acos(1 - 2 * k) / (2 * Math.PI);
    if (this.oarZ != null && Math.abs(z - this.oarZ) > 1e-4) this.oarBack = z > this.oarZ;
    this.oarZ = z;
    const want = (this.oarBack ? 1 - ph : ph) * this.cur.dur;
    this.t = fresh ? want : this.t + wrap(((want - this.t) / this.cur.dur) * 2 * Math.PI) / (2 * Math.PI) * this.cur.dur * Math.min(1, dt * 12);
  }

  // Sinks a tall rider under the roof and sets the feet on the floorboards.
  aboard() {
    const r = this.ride, B = this.B, bn = this.bones, u = 1 / this.scale;
    if (r.roof != null) {
      const roof = toBody(this, r.car, [r.seat[0], r.roof, r.seat[2]], vb).y;
      this.chain(B.head, qc, vc);
      const over = vc.y + this.crown() - roof;
      if (over > 0) bn[0].position.y -= Math.min(over, 0.1 * u);
    }
    if (r.floor != null) {
      const fl = toBody(this, r.car, [r.seat[0], r.floor, r.seat[2]], vb).y + this.rest[B.footL].y;
      for (const sd of 'LR') {
        const t = B['thigh' + sd], k = B['shin' + sd], f = B['foot' + sd];
        this.chain(f, qc, vc); if (vc.y >= fl - 0.01) continue;
        const F = (this._lf ||= Q()).copy(qc), G = (this._lg ||= V()).copy(vc);
        this.chain(t, qb, va); const H = (this._lh ||= V()).copy(va);
        const l1 = bn[k].position.length(), l2 = bn[f].position.length();
        G.y = fl; G.z = Math.max(G.z, H.z + Math.sqrt(Math.max(0, ((l1 + l2) * 0.86) ** 2 - (G.y - H.y) ** 2)) * 0.95);
        this.plant(t, k, f, G, F);
      }
    }
  }
  // Height of the top of the head, hat and all, above the head joint.
  crown() {
    if (this._crown == null) {
      let top = this.rest[this.B.head].y + this.faceOff.y + 0.13 * (this.hip / 0.98);
      const P = this.asset.geo.attributes.position;
      for (let i = 0; i < P.count; i++) if (P.getY(i) > top) top = P.getY(i);
      this._crown = top - this.rest[this.B.head].y;
    }
    return this._crown;
  }
  // Sets a foot at a point in body space, the knee rising forward.
  plant(t, k, f, G, F) {
    const bn = this.bones, I = this._lk ||= { qp: Q(), qt: Q(), qk: Q(), r: Q(), a: V(), e: V(), c: V(), d: V(), n: V(), E: V(), x: V(), y: V() };
    this.chain(this.kit.parent[t], I.qp, I.a); I.a.add(I.d.copy(bn[t].position).applyQuaternion(I.qp));
    I.qt.copy(I.qp).multiply(bn[t].quaternion); I.e.copy(bn[k].position).applyQuaternion(I.qt).add(I.a);
    I.qk.copy(I.qt).multiply(bn[k].quaternion); I.c.copy(bn[f].position).applyQuaternion(I.qk).add(I.e);
    const l1 = bn[k].position.length(), l2 = bn[f].position.length();
    I.d.subVectors(G, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    I.n.set(I.a.x * 0.6, 1, 0.4); I.n.addScaledVector(I.d, -I.n.dot(I.d)).normalize();
    I.E.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y);
    I.r.setFromUnitVectors(I.x.subVectors(I.e, I.a).normalize(), I.y.subVectors(I.E, I.a).normalize()); I.qt.premultiply(I.r); I.qk.premultiply(I.r);
    I.x.subVectors(I.c, I.e).normalize().applyQuaternion(I.r); I.y.copy(I.a).addScaledVector(I.d, L).sub(I.E).normalize();
    I.qk.premultiply(I.r.setFromUnitVectors(I.x, I.y));
    bn[t].quaternion.copy(I.qp).invert().multiply(I.qt); bn[k].quaternion.copy(I.qt).invert().multiply(I.qk); bn[f].quaternion.copy(I.qk).invert().multiply(F);
  }

  // Hands on the wheel or the oars.
  steer() {
    const r = this.ride, u = 1 / this.scale, w = smooth(this.fade) * (1 - this.overW) * (this.acting && this.acting.mask !== 'head' ? 1 - this.acting.w : 1);
    if (w < 0.01) return;
    const G = (this._sg ||= V()), Fw = (this._sf ||= V()), N = (this._sn ||= V());
    if (r.oars && this.curName === 'row') {
      for (const o of r.oars) {
        toBody(this, o.o, o.grip, G);
        this.reachTo(G.x > 0 ? 'L' : 'R', G, w, Fw.set(0, -0.15, 1).normalize(), N.set(0, -1, -0.15).normalize());
      }
    } else if (r.wheel && this.curName === 'sitDrive') {
      const a = Math.sin((this.t / this.cur.dur) * Math.PI * 2) * 0.12;
      for (const sd of 'LR') {
        const sg = sd === 'L' ? 1 : -1, th = (sg > 0 ? 0.4 : Math.PI - 0.4) + a, h = Math.sin(th) * 0.19;
        // the rim leans back toward the driver
        toBody(this, r.car, [r.wheel[0] + Math.cos(th) * 0.19, r.wheel[1] + h * 0.87, r.wheel[2] + h * 0.5], G);
        G.z -= 0.01 * u;
        this.reachTo(sd, G, w, Fw.set(-sg * 0.25, 0.45, 1).normalize(), N.set(-sg, -0.1, 0.35).normalize());
      }
    }
  }

  // Rotation and position of a bone in body space.
  chain(i, q, p) {
    const path = (this._path ||= []); path.length = 0; for (let b = i; b >= 0; b = this.kit.parent[b]) path.push(b);
    q.identity(); p.set(0, 0, 0);
    for (let k = path.length - 1; k >= 0; k--) { const b = this.bones[path[k]]; p.add(vd.copy(b.position).applyQuaternion(q)); q.multiply(b.quaternion); }
    return q;
  }

  // Where a bone's grip sits in body space.
  palm(hand, out) { this.chain(this.B[hand], qa, out); return out.add(this.gripPoint(hand, vd).applyQuaternion(qa)); }

  // Moves a palm to a point in body space, bending the elbow where it already bends. fwd and palm optionally turn the hand.
  reachTo(sd, target, w = 1, fwd = null, palm = null, elbow = null) {
    const B = this.B, bn = this.bones, u = B['upperArm' + sd], f = B['foreArm' + sd], h = B['hand' + sd], sg = sd === 'L' ? 1 : -1;
    const I = this._ik ||= { qp: Q(), qu: Q(), qf: Q(), qh: Q(), a: V(), e: V(), t: V(), g: V(), d: V(), n: V(), x: V(), y: V(), z: V(), r: Q() };
    this.chain(this.kit.parent[u], I.qp, I.a);
    I.a.add(I.d.copy(bn[u].position).applyQuaternion(I.qp)); I.qu.copy(I.qp).multiply(bn[u].quaternion);
    I.e.copy(bn[f].position).applyQuaternion(I.qu).add(I.a); I.qf.copy(I.qu).multiply(bn[f].quaternion);
    I.t.copy(bn[h].position).applyQuaternion(I.qf).add(I.e); I.qh.copy(I.qf).multiply(bn[h].quaternion);
    if (fwd) { // hand frame: fingers along x*sg, palm toward -y
      I.x.copy(fwd).multiplyScalar(sg); I.y.copy(palm).negate(); I.z.crossVectors(I.x, I.y).normalize(); I.y.crossVectors(I.z, I.x);
      I.qh.slerp(I.r.setFromRotationMatrix(m4.makeBasis(I.x, I.y, I.z)), w);
    }
    I.g.copy(this.gripPoint('hand' + sd, I.d)).applyQuaternion(I.qh).negate().add(target); I.g.lerp(I.t, 1 - w);
    const l1 = bn[f].position.length(), l2 = bn[h].position.length();
    I.d.subVectors(I.g, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    I.n.subVectors(I.e, I.a); I.n.addScaledVector(I.d, -I.n.dot(I.d)); I.n.x += sg * 0.03; I.n.y -= 0.05; I.n.z -= 0.02;
    if (elbow) I.n.normalize().lerp(elbow, w);
    I.n.addScaledVector(I.d, -I.n.dot(I.d)).normalize();
    const E = I.x.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y), T = I.y.copy(I.a).addScaledVector(I.d, L);
    I.r.setFromUnitVectors(I.z.subVectors(I.e, I.a).normalize(), I.n.subVectors(E, I.a).normalize()); I.qu.premultiply(I.r);
    I.z.subVectors(I.t, I.e).normalize().applyQuaternion(I.r); I.qf.premultiply(I.r);
    I.r.setFromUnitVectors(I.z, I.n.subVectors(T, E).normalize()); I.qf.premultiply(I.r);
    bn[u].quaternion.copy(I.qp).invert().multiply(I.qu); bn[f].quaternion.copy(I.qu).invert().multiply(I.qf); bn[h].quaternion.copy(I.qf).invert().multiply(I.qh);
  }

  // Bags hang plumb, cups stay level, canes find the floor, papers turn to the reader, receivers meet the ear.
  settle(sl) {
    const B = this.B, pv = sl.pivot, m = sl.mode, k = this.hip / 0.98;
    const pose = this.overW > 0.5 && this.overName ? this.overName : this.curName;
    this.chain(B[sl.bone], qc, vc);
    const P = this._p ||= V(), Q = this._q ||= Q_(), Yd = this._y ||= V(), Zd = this._z ||= V(), O = this._o ||= V();
    P.copy(sl.at).applyQuaternion(qc).add(vc); Q.copy(qc).multiply(sl.base);
    const other = sl.bone === 'handL' ? 'handR' : 'handL', sg = sl.bone === 'handL' ? 1 : -1;
    if (m === 'hang') Q.setFromEuler(e3.set(this.lean * 2 + clamp(this.vel.z, -3, 3) * 0.03, sg < 0 ? Math.PI : 0, 0, 'YXZ'));
    else if (m === 'down') {
      // upright whenever the hand hangs low enough to lean on it
      const low = clamp((1.25 * k - P.y) / (0.2 * k), 0, 1) * (this.cur?.lie ? 0 : 1);
      if (low > 0) { basis(qd, Zd.set(0, 0, 1), Yd.set(0, -1, 0.12 + clamp(this.vel.z, 0, 3) * 0.05).normalize()); Q.slerp(qd, low); }
    } else if (m === 'up') { va.set(0, 0, 1).applyQuaternion(Q); Q.setFromAxisAngle(Y, Math.atan2(va.x, va.z)); }
    else if (m === 'shade') { basis(Q, Yd.set(0, 0, 1), Zd.set(-sg * 0.15, 1, -0.22).normalize()); P.addScaledVector(Zd, 0.3 / this.scale); }
    else if (m === 'gun') {
      if (pose === 'aim') { basis(qd, Y, Z); Q.slerp(qd, this.acting ? 0.5 : 0.9); }
      else if (pose === 'aimRifle') { this.palm(other, O); Zd.subVectors(O, P); Zd.y += 0.03; basis(Q, Y, Zd.normalize()); }
      else if (sl.id === 'shotgun' && this.cur?.seat) { this.palm(other, O); P.lerp(O, 0.5); P.y -= 0.02; P.x -= 0.12 * k; basis(Q, Yd.set(0, 0.4, -1), Zd.set(1, 0.12, 0.25).normalize()); }
    } else if (sl.id === 'knife' && this.captive && this.gripW > 0.01) {
      // laid across the throat, its flat to the onlooker
      this.onOther(this.captive, 'neck', 0.12, 0.07, 0.22, O); basis(qd, Z, Zd.subVectors(O, P).normalize()); Q.slerp(qd, this.gripW);
    } else if (m === 'staff') {
      if (pose === 'sweep') {
        this.palm(other, O); Zd.subVectors(O, P).normalize();
        const len = (sl.obj?.userData.anchors?.tip?.[2] ?? 1.15) / this.scale, reach = Math.max(0.3, (P.y - 0.02) / Math.max(0.2, -Zd.y));
        P.addScaledVector(Zd, Math.min(0.25, reach - len)); basis(Q, Yd.set(0, 0.3, 1), Zd);
      } else if (!this.cur && !this.acting && sl.id === 'broom') { basis(Q, Z, Zd.set(sg * 0.1, -1, 0.15).normalize()); P.y = Math.max(P.y, 0); P.addScaledVector(Zd, Math.min(0, P.y / 0.98 - 1.15 / this.scale)); }
    } else if (m === 'ear') {
      if (pose === 'holdPhone') {
        this.chain(B.head, qb, O);
        // earpiece at the ear, mouthpiece toward the mouth, cups facing the head
        const ear = Yd.set(sg * 0.118 * k, this.faceOff.y - 0.005 * k, this.faceOff.z - 0.085 * k).applyQuaternion(qb).add(O);
        const mo = Zd.set(sg * 0.075 * k, this.mouthOff.y - 0.02 * k, this.mouthOff.z - 0.01 * k).applyQuaternion(qb).add(O);
        Zd.subVectors(ear, mo).normalize(); P.copy(ear).addScaledVector(Zd, -0.078 / this.scale);
        basis(Q, Yd.set(sg, 0, 0.35).applyQuaternion(qb), Zd);
        const w = this.overName === pose && this.overW > 0.5 ? this.overW : smooth(this.fade);
        this.reachTo(sl.bone[4], O.copy(P).addScaledVector(Yd, 0.02), w); this.chain(B[sl.bone], qc, vc);
      }
    } else if (m === 'pinch') {
      const u = 1 / this.scale, Fw = (this._hf ||= V()), N = (this._hn ||= V());
      const w = (this.overName === pose && this.overW > 0.5 ? this.overW : smooth(this.fade)) * (this.acting && this.acting.mask !== 'head' ? 1 - this.acting.w : 1);
      if (sl.id === 'pad') {
        // a notebook on the left palm, tipped toward the writer
        this.chain(B.head, qb, O); O.add(vd.copy(this.faceOff).applyQuaternion(qb));
        Yd.subVectors(O, P).normalize().lerp(Y, 0.35).normalize(); Zd.set(-0.25, 0, 1); Zd.addScaledVector(Yd, -Zd.dot(Yd)).normalize();
        basis(Q, Yd, Zd); P.addScaledVector(Zd, -0.07 * u).addScaledVector(Yd, 0.02 * u);
        this.reachTo('L', O.set(0.01 * u, -0.025 * u, 0.06 * u).applyQuaternion(Q).add(P), w, Fw.set(-0.5, 0, 1).normalize().applyQuaternion(Q), N.copy(Yd));
        this.chain(B[sl.bone], qc, vc);
      } else if (pose === 'read' || pose === 'examine' || pose === 'write') {
        this.palm(other, O); P.lerp(O, 0.5);
        this.chain(B.head, qb, O); O.add(vd.copy(this.faceOff).applyQuaternion(qb));
        Yd.subVectors(O, P).normalize(); Zd.set(0, 1, 0).addScaledVector(Yd, -Yd.y).normalize();
        const b = sl.obj?.userData.bounds, len = (b ? b[5] : 0.2) * u, hw = (b ? (b[3] - b[0]) / 2 : 0.1) * u, cx = (b ? (b[3] + b[0]) / 2 : 0) * u;
        basis(Q, Yd, Zd); P.sub(O.set(cx, -0.02, len * 0.45).applyQuaternion(Q));
        if (pose === 'read' && w > 0.01) { // both hands cradle its lower corners, fingers behind and thumbs before
          const ex = Math.min(hw, 0.17 * u), small = hw < 0.08 * u;
          for (const sd of 'LR') {
            const o = sd === 'L' ? 1 : -1; // the page's +X is the reader's left
            O.set(cx + o * (ex - 0.005 * u), -0.022 * u, len * (small ? 0.15 : 0.22)).applyQuaternion(Q).add(P);
            Fw.set(-o * 0.7, -0.05, 0.7).normalize().applyQuaternion(Q); N.set(-o * 0.3, 1, 0).normalize().applyQuaternion(Q);
            this.reachTo(sd, O, w, Fw, N);
          }
          this.chain(B[sl.bone], qc, vc);
        }
      } else if (pose === 'holdUp') basis(Q, Yd.set(0, 0.1, 1).normalize(), Y);
    } else if (m === 'smoke' && sl.id === 'pencil' && this.slots.pad) {
      // the point scribbles across the page
      const pad = this.slots.pad.pivot, u = 1 / this.scale, Fw = (this._hf ||= V()), N = (this._hn ||= V());
      this.chain(B.handL, qb, O); Q.copy(qb).multiply(pad.quaternion); O.add(vd.copy(pad.position).applyQuaternion(qb));
      const t = this.time, line = (t * 0.5) % 1;
      Yd.set((0.035 - line * 0.07 + Math.sin(t * 23) * 0.004) * u, 0.012 * u, (0.1 + Math.sin(t * 17) * 0.006 - ((t * 0.1) % 1) * 0.05) * u).applyQuaternion(Q).add(O);
      Zd.set(0.5, -0.6, 0.6).normalize().applyQuaternion(Q);
      P.copy(Yd).addScaledVector(Zd, -0.07 * u);
      this.reachTo('R', P, smooth(this.fade), Fw.set(0.5, -0.35, 0.8).normalize().applyQuaternion(Q), N.set(0.5, -0.85, 0).normalize().applyQuaternion(Q));
      basis(Q, Y, Zd); this.chain(B[sl.bone], qc, vc);
    } else if (m === 'chest') {
      if (pose === 'playAccordion' || pose === 'sitAccordion') {
        this.palm('handR', P); this.palm('handL', O);
        // the keyboard stays in the right hand and the left draws the bellows out
        const u = 1 / this.scale, open = clamp((P.distanceTo(O) * this.scale - 0.38) / 0.14, 0, 1) * 0.6, real = !sl.obj?.userData.standIn;
        Q.setFromEuler(e3.set(-0.1, 0, 0.05));
        P.add(Yd.set((real ? 0.2 : 0.22) * u, -0.02, -0.12 * u).applyQuaternion(Q));
        if (this.ride?.closed) { // behind a wheel there is little room: held high, close and turned a little aside
          // turned toward the middle of the car, however the player sits
          const r = this.ride, ce = r.car.matrixWorld.elements, inward = r.seat[0] < 0 ? 1 : -1;
          const turn = clamp(wrap(Math.atan2(ce[8], ce[10]) - this.lastYaw) + inward * 0.5, -0.7, 0.7);
          this.chain(0, qb, O); Q.setFromEuler(e3.set(-0.35, turn, -inward * 0.15, 'YXZ'));
          P.set(O.x + Math.sin(turn) * 0.18 * u, O.y + 0.34 * u, O.z + Math.cos(turn) * 0.16 * u);
          this.reachTo('R', O.set(-(real ? 0.22 : 0.22) * u, 0.02, 0.12 * u).applyQuaternion(Q).add(P), smooth(this.fade));
        }
        sl.obj?.userData.set?.({ open });
        O.set((real ? 0.24 + 0.22 * open : 0.22) * u, 0.02, 0.12 * u).applyQuaternion(Q).add(P); this.reachTo('L', O, smooth(this.fade));
      } else if (this.cur?.seat) { this.chain(0, qb, O); P.set(0, O.y + 0.27 * k, O.z + 0.16 * k); Q.identity(); } // resting on the lap
    }
    qd.copy(qc).invert(); pv.quaternion.copy(qd).multiply(Q); pv.position.copy(P).sub(vc).applyQuaternion(qd);
  }

  fingers(dt, fresh) {
    const B = this.B, e = this.nt * 4;
    const src = this.acting && this.acting.w > 0.4 && (this.acting.c.hand || this.acting.c.gripR) ? this.acting.c : this.overW > 0.5 && this.overClip ? this.overClip : this.cur;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', sg = i ? -1 : 1, g = this.pose[e + 3 + i];
      let th = g * 0.7, ix = g * 0.85, ot = Math.min(1, g * 1.1 + 0.05), sp = 0;
      const shape = src && (src.hand === 'temple' || src.hand === 'point' ? (i ? HANDS[src.hand] : src.hand === 'temple' ? HANDS.spread : null) : HANDS[src.hand]);
      if (shape) [th, ix, ot, sp] = shape;
      if (i && src?.gripR && HANDS[src.gripR]) [th, ix, ot, sp] = HANDS[src.gripR];
      for (const k in this.slots) {
        const sl = this.slots[k];
        if (sl.bone === 'hand' + sd) { th = sl.curl * 0.7; ix = sl.mode === 'gun' ? 0.5 : sl.curl; ot = sl.mode === 'pinch' ? 0.7 : sl.curl; sp = 0; }
        // reading, both hands lie softly against the page
        if (sl.mode === 'pinch' && sl.base && (this.overW > 0.5 && this.overName ? this.overName : this.curName) === 'read') { th = 0.3; ix = 0.12; ot = 0.16; sp = 0; }
      }
      const h = this.hands[i], r = fresh ? 1 : 1 - Math.exp(-14 * dt);
      h[0] += (th - h[0]) * r; h[1] += (ix - h[1]) * r; h[2] += (ot - h[2]) * r; h[3] += (sp - h[3]) * r;
      const bn = this.bones;
      bn[B['index' + sd]].quaternion.setFromEuler(e3.set(0, -sg * h[3] * 0.12, -sg * h[1] * 1.35));
      bn[B['index2' + sd]].quaternion.setFromAxisAngle(Z, -sg * h[1] * 1.6);
      bn[B['fingers' + sd]].quaternion.setFromEuler(e3.set(0, sg * h[3] * 0.1, -sg * h[2] * 1.4));
      bn[B['fingers2' + sd]].quaternion.setFromAxisAngle(Z, -sg * h[2] * 1.6);
      bn[B['thumb' + sd]].quaternion.setFromEuler(e3.set(h[0] * 0.5, sg * (h[0] * 0.5 - h[3] * 0.3), -sg * h[0] * 0.5));
      bn[B['thumb2' + sd]].quaternion.setFromAxisAngle(Y, sg * h[0] * 0.7);
    }
  }

  // Each panel of a skirt or coat hangs under gravity, is pushed aside by the legs, and trails with motion and wind.
  swing(dt, s, fresh) {
    const B = this.B, bn = this.bones, hq = bn[0].quaternion, inv = qd.copy(hq).invert();
    const legs = (this._legs ||= [V(), V(), V(), V()]);
    legs[0].copy(DOWN).applyQuaternion(bn[B.thighL].quaternion); legs[1].copy(DOWN).applyQuaternion(bn[B.thighR].quaternion);
    legs[2].copy(DOWN).applyQuaternion(qb.copy(bn[B.thighL].quaternion).multiply(bn[B.shinL].quaternion));
    legs[3].copy(DOWN).applyQuaternion(qb.copy(bn[B.thighR].quaternion).multiply(bn[B.shinR].quaternion));
    const grav = (this._g ||= V()).copy(DOWN).applyQuaternion(inv);
    // lying down, cloth simply follows the legs
    const lying = clamp(1 - (-grav.y - 0.3) / 0.5, 0, 1);
    const wind = Array.isArray(s.wind) ? Math.hypot(s.wind[0], s.wind[2] ?? s.wind[1]) : +s.wind || 0;
    let wx = 0.6, wz = -0.8;
    if (Array.isArray(s.wind) && wind > 0) { const cs = Math.cos(this.lastYaw), sn = Math.sin(this.lastYaw), x = s.wind[0] / wind, z = (s.wind[2] ?? s.wind[1]) / wind; wx = x * cs - z * sn; wz = x * sn + z * cs; }
    const wk = Math.min(wind, 2) * T.clothWind * (0.75 + 0.25 * Math.sin(this.time * 2.3) * Math.sin(this.time * 3.7));
    const vz = clamp(Math.max(Math.abs(this.vel.z), this.cur ? 0 : this.speed * 0.8) , 0, 8) * (this.vel.z < -0.2 ? -1 : 1);
    const drag = clamp(vz * T.clothDragPerMps, -T.clothMaxRad, T.clothMaxRad), side = clamp(-this.vel.x * T.clothDragPerMps, -0.3, 0.3);
    const lift = clamp(-this.vel.y * 0.08, -0.2, 0.5) + (this.cur?.air ? 0.12 : 0) + this.tuneK * 0.12;
    const len = clamp((this.hip - this.hem) / 0.8, 0.3, 1.2), h = Math.min(dt, 1 / 30), steps = dt > 1 / 30 ? 2 : 1;
    const long = this.hem < this.rest[B.shinL].y, drape = this.seatK * T.seatDrape * (1 - lying);
    for (let i = 0; i < this.np; i++) {
      const p = this.pan[i];
      // rest direction: mostly plumb, a little with the pelvis
      const d = va.copy(grav).lerp(DOWN, 0.25 + 0.75 * lying).normalize();
      const flut = Math.sin(this.time * (5 + i * 0.7) + i * 1.9) * (0.02 + wk * 0.25 + drag * 0.12);
      d.x += (side + wx * wk) * len + p.x * (lift + flut); d.z += (-drag + wz * wk) * len + p.z * (lift + flut); d.normalize();
      this.push(d, p, legs[0], legs[1], 1);
      const e = vb.copy(grav).lerp(d, 0.35 + 0.65 * lying); e.x += (side + wx * wk) * 0.6 + p.x * flut * 1.5; e.z += (-drag + wz * wk) * 0.8 + p.z * flut * 1.5; e.normalize();
      if (long) this.push(e, p, legs[2], legs[3], 0.8);
      if (drape > 0.01) this.drape(d, e, p, legs, grav, drape);
      if (fresh) { p.d.copy(d); p.e.copy(e); p.v.set(0, 0, 0); p.ev.set(0, 0, 0); }
      else for (let k = 0; k < steps; k++) {
        const st = steps > 1 ? dt / 2 : h;
        p.v.addScaledVector(vc.subVectors(d, p.d), T.clothStiff * st).multiplyScalar(Math.exp(-T.clothDamp * st)); p.d.addScaledVector(p.v, st).normalize();
        p.ev.addScaledVector(vc.subVectors(e, p.e), T.clothStiff * 0.6 * st).multiplyScalar(Math.exp(-T.clothDamp * 0.8 * st)); p.e.addScaledVector(p.ev, st).normalize();
      }
      if (!fresh && drape < 0.5) this.push(p.d, p, legs[0], legs[1], 1);
      const a = bn[B.c0 + i * 2], b = bn[B.c0 + i * 2 + 1];
      a.quaternion.setFromUnitVectors(DOWN, p.d);
      // cloth cut to stand off the leg would balloon over a raised lap; let it settle
      const ci = B.c0 + i * 2; a.position.subVectors(this.rest[ci], this.rest[0]);
      a.scale.setScalar(this.ride ? lerp(1, p.z > 0.5 ? 0.85 : 0.7, drape) : 1); // gathered in out of sight
      if (drape > 0.01 && (p.z > -0.5 || this.ride)) {
        vc.set(p.x, 0, p.z).applyQuaternion(a.quaternion);
        const up = -vc.dot(grav);
        if (up > 0) a.position.addScaledVector(grav, up * T.lapSettleM * (this.hip / 0.98) * drape).addScaledVector(p.d, -up * T.lapSettleM * (long ? 1 : 0.5) * (this.hip / 0.98) * drape);
      }
      b.quaternion.setFromUnitVectors(DOWN, p.e); b.quaternion.premultiply(qa.copy(a.quaternion).invert());
    }
  }
  // Seated, cloth lies along the thighs and falls from the knees; in a car or boat all of it is tucked forward.
  drape(d, e, p, legs, grav, w) {
    const tucked = !!this.ride, L = this._dl ||= V(), S = this._ds ||= V(), D = this._dd ||= V(), E = this._de ||= V();
    const side = clamp(p.x * 1.5, -1, 1) * 0.5 + 0.5;
    L.lerpVectors(legs[1], legs[0], side).normalize(); S.lerpVectors(legs[3], legs[2], side).normalize();
    let k;
    if (p.z > 0.5) { k = 1; D.copy(L); D.x += p.x * 0.12; E.copy(S).lerp(grav, 0.3); E.z += 0.12; }
    else if (p.z > -0.5) { k = tucked ? 1 : 0.85; D.copy(L); D.x += p.x * (tucked ? 0.05 : 0.15); D.addScaledVector(grav, tucked ? 0.15 : 0.45); E.copy(S).lerp(grav, 0.5); }
    else if (tucked) { k = 1; D.copy(L).addScaledVector(grav, 0.5); E.copy(S); }
    else return;
    d.lerp(D.normalize(), k * w).normalize(); e.lerp(E.normalize(), k * w).normalize();
  }
  push(d, p, L, Rr, k) {
    // how much each leg bears on this panel
    const front = Math.abs(p.z);
    for (let j = 0; j < 2; j++) {
      const l = j ? Rr : L, sg = j ? -1 : 1, own = p.x * sg;
      // share: the near leg fully, the far leg through the cloth stretched between them
      let w = own < -0.3 ? 0 : 1;
      if (own < -0.3 && front > 0.5) w = 0.25 * (1 - (this.splitK ?? 0.5));
      if (w <= 0) continue;
      // the panel may not lie inside the leg along its outward direction
      const out = l.x * p.x + l.z * p.z, cur = d.x * p.x + d.z * p.z;
      const lim = out * (Math.abs(p.x) > 0.9 ? 0.9 : 1.0) - (front < 0.5 ? 0.02 : 0.0);
      if (lim > cur) { const m = (lim - cur) * w * k; d.x += p.x * m; d.z += p.z * m; }
      // side panels are carried fore and aft with their leg
      if (Math.abs(p.x) > 0.9) d.z += (l.z * 0.75 - d.z * 0.75) * k * 0.8 * (d === p.d ? 0 : 1);
      else if (own > 0.3 && l.z * p.z < 0) d.z += l.z * 0.25 * k * (d === p.d ? 0 : 1);
    }
    const r = Math.hypot(d.x, d.z);
    if (r > 0.98 && d.y < 0) d.y = -Math.sqrt(Math.max(0.02, 1 - Math.min(r, 0.99) ** 2)) - 0.05;
    d.normalize();
  }

  hairSwing(dt, s, fresh) {
    const H = this.hs, B = this.B, wind = Array.isArray(s.wind) ? Math.hypot(s.wind[0], s.wind[2] ?? 0) : +s.wind || 0;
    this.chain(B.head, qc, vc); const g = va.copy(DOWN).applyQuaternion(qc.invert());
    const tz = clamp(g.z * 0.5 - clamp(this.vel.z || this.speed, -4, 4) * 0.03 - wind * 0.1 + Math.sin(this.time * 3.1) * 0.01 * (1 + wind * 4), -T.hairMaxRad, 0.08);
    const tx = clamp(g.x * 0.5 - this.vel.x * 0.04 + this.bank, -T.hairMaxRad, T.hairMaxRad);
    if (fresh) { H.x = tx; H.z = tz; H.vx = H.vz = 0; }
    else { const st = Math.min(dt, 1 / 30); H.vx += ((tx - H.x) * T.hairStiff - H.vx * T.hairDamp) * st; H.vz += ((tz - H.z) * T.hairStiff - H.vz * T.hairDamp) * st; H.x += H.vx * st; H.z += H.vz * st; }
    for (const n of ['hairB', 'hairL', 'hairR']) this.bones[B[n]].quaternion.setFromEuler(e3.set(-H.z * (n === 'hairB' ? 1 : 0.6) , 0, H.x));
  }

  // ------------------------------------------------------------ face
  face(dt, s, fresh) {
    const S = this.kit.S, r = this.rand, c = this.cur, a = this.acting;
    const asleep = !!s.asleep || (!!c?.shut && !(a && a.w > 0.5)) || (!!a?.c.shut && a.t > a.c.dur * 0.5);
    let mood = s.mood, mk = s.moodK ?? 0.8;
    if (a?.c.mood && a.w > 0.3 && (!mood || mood === 'calm' || a.c.mask === 'full')) { mood = a.c.mood; mk = 0.8 * a.w; }
    else if ((!mood || mood === 'calm') && (c?.mood || this.overClip?.mood) && !s.asleep) { mood = c?.mood || this.overClip.mood; mk = 0.7; }
    if (!mood || mood === 'calm' && this.def.mood) { mood = this.def.mood || 'calm'; if (this.def.mood) mk = 0.6; }
    const M = asleep ? MOODS.asleep : MOODS[mood] || MOODS.calm, k = (asleep ? 1 : mk) * T.faceGain * (this.def.faceK ?? 1);
    const rate = fresh ? 1 : 1 - Math.exp(-T.facePerSec * dt), W = this.w;
    const strain = this.tuneK * (this.def.alien ? 0.3 : 0.8), SM = MOODS.strain;
    for (let i = 0; i < W.length; i++) { const n = this.kit.shapes[i]; W[i] += (Math.min(1.1, (M[n] || 0) * k * (GAIN[n] || 1) + (SM[n] || 0) * strain) - W[i]) * rate; }
    for (const n of CARRIAGE) { const d = n === 'gaze' ? 1 : 0, v = M[n] ?? d; this.carry[n] += ((n === 'gaze' ? lerp(1, v, k) : v * k) - this.carry[n]) * rate; }
    if (this.asset.shared) return;

    // speech
    const L = s.lips; this.talkHold = +s.talk > 0.02 ? 0.15 : Math.max(0, (this.talkHold || 0) - dt); const tv = L ? 1 : this.talkHold > 0 ? 0.8 : 0;
    const singing = !!c?.sing && !tv && !asleep;
    this.talk = fresh ? tv : damp(this.talk, tv > 0 ? 1 : 0, 10, dt);
    let open = 0, round = 0, wide = 0, stress = 0;
    if (L) { open = +L.open || 0; round = +L.round || 0; wide = +L.wide || 0; stress = +L.stress || 0; }
    else if (tv > 0) {
      // no lip track: syllables of varied shape
      this.sylT -= dt;
      if (this.sylT <= 0) { this.syl++; const pause = r() < 0.12; this.sylT = pause ? 0.25 + r() * 0.2 : 0.09 + r() * 0.11; const v = r();
        this.sylV = pause ? [0, 0, 0, 0] : this.syl % 2 ? [0.35 + r() * 0.6, v < 0.3 ? 0.8 : 0, v > 0.65 ? 0.8 : 0, r() < 0.3 ? 1 : 0.2] : [0.08, this.sylV[1] * 0.5, this.sylV[2] * 0.5, 0]; }
      [open, round, wide, stress] = this.sylV; open *= 0.4 + 0.6 * tv;
    }
    if (singing) {
      // held notes, with a breath between phrases
      this.sylT -= dt;
      if (this.sylT <= 0) { this.syl++; const v = r(), rest = this.syl % 6 === 0; this.sylT = rest ? 0.5 + r() * 0.5 : 0.25 + r() * 0.7;
        this.sylV = rest ? [0.04, 0, 0, 0] : [0.22 + r() * 0.3, v < 0.3 ? 0.4 : 0, v > 0.6 ? 0.45 : 0.15, 0]; }
      [open, round, wide] = this.sylV;
    }
    const m = this.mouth, lr = fresh ? 1e3 : singing ? T.lipPerSec * 0.35 : T.lipPerSec;
    m.open = damp(m.open, open, lr, dt); m.round = damp(m.round, round, lr * 0.7, dt); m.wide = damp(m.wide, wide, lr * 0.7, dt);
    this.stress = damp(this.stress, stress, 8, dt);

    // eyes
    const still = Math.max(this.carry.still, this.def.alien ? 0.8 : 0);
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      const wander = 1 - this.carry.gaze, away = r() < (this.talk > 0.5 ? 0.22 : 0.1) + wander * 0.5, g = T.glanceRad * (away ? 4 : 1) * (1 - still * 0.7);
      this.glance[0] = (r() * 2 - 1) * g; this.glance[1] = (r() * 1.4 - 0.7) * g * 0.6;
      if (!away && r() < 0.4) this.glance[0] = this.glance[1] = 0;
      this.glanceT = T.glanceEverySec * (0.4 + r() * 1.2) * (away ? 0.6 : 1) * (1 + still * 2) * (1 - wander * 0.6);
      if (away && this.blink < 0 && r() < 0.5) this.blinkT = 0;
    }
    const to = this.gazeTo || [0, 0];
    this.gaze[0] = damp(this.gaze[0], clamp(to[0] + this.glance[0], -T.gazeMaxRad, T.gazeMaxRad), fresh ? 1e3 : T.gazePerSec, dt);
    this.gaze[1] = damp(this.gaze[1], clamp(to[1] + this.glance[1] + this.carry.down * 0.25 * (1 - this.lookW), -0.35, 0.4), fresh ? 1e3 : T.gazePerSec, dt);
    for (const [b, sg] of [[this.B.eyeL, 1], [this.B.eyeR, -1]]) this.bones[b].quaternion.setFromEuler(e3.set(this.gaze[1], this.gaze[0] - sg * 0.03, 0, 'YXZ'));

    if (!fresh && (this.dist > T.faceM && !this.hero || this.lod && !(this.cast.thrifty && this.dist < T.faceM * 0.5))) return;
    // blinking: quick to close, slower to open
    this.blinkT -= dt * (1 - still * 0.75);
    if (this.blinkT < 0 && this.blink < 0) { this.blink = 0; this.blinkT = r() < 0.12 ? 0.28 : T.blinkEverySec * (0.5 + r()); }
    let bl = 0;
    if (this.blink >= 0) { this.blink += dt / T.blinkSec; const u = this.blink; bl = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6); if (u >= 1) this.blink = -1; }

    const O = this.wOut; O.set(W);
    const sp = this.talk, rd = clamp(m.round, 0, 1), wd = clamp(m.wide, 0, 1) * (1 - rd), op = clamp(m.open, 0, 1.2), vis = Math.min(1, op * 2.5 + 0.15 * sp);
    // speech takes the mouth over from the mood
    const duck = 1 - 0.6 * Math.min(1, op * 1.5) ;
    for (const n of ['press', 'frown', 'stretch', 'aa', 'jaw', 'oh', 'oo']) O[S[n]] *= n === 'press' ? 1 - 0.9 * sp : duck;
    O[S.smileL] *= 1 - 0.5 * rd; O[S.smileR] *= 1 - 0.5 * rd;
    O[S.aa] += op * T.jawGain * (1 - 0.7 * rd) * (1 - 0.5 * wd);
    O[S.oh] += rd * vis * T.lipRound * smooth(op * 2); O[S.oo] += rd * vis * T.lipRound * (1 - smooth(op * 2)) * 0.9 + rd * 0.2 * vis;
    O[S.ee] += wd * vis * T.lipWide;
    if (sp > 0.1 && op < 0.12 && !L) O[S.press] += 0.3 * sp;
    O[S.browUpL] += this.stress * T.browLift * (1 - W[S.browDown]); O[S.browUpR] += this.stress * T.browLift * (1 - W[S.browDown]);
    O[S.lookDown] = clamp(this.gaze[1] / 0.4, 0, 1) * 0.8; O[S.lookUp] = clamp(-this.gaze[1] / 0.35, 0, 1) * 0.7;
    const rest = (W[S.blink] + T.lidRest * (1 - Math.min(1, W[S.wide] * 2))) ;
    O[S.blink] = clamp(rest + (1 - rest) * bl, 0, 1); O[S.wide] *= 1 - bl; O[S.squint] *= 1 - O[S.blink] * 0.7;
    let diff = 0; for (let i = 0; i < O.length; i++) { O[i] = Math.min(O[i], 1.2); diff = Math.max(diff, Math.abs(O[i] - this.wLast[i])); }
    if (diff > 0.004) { morph(this.headGeo, this.asset.face, O, (this.R.q?.level ?? 2) >= 2 || this.hero); this.wLast.set(O); }
  }
}

// Orientation with +Z along z and +Y as near y as it can be.
function basis(q, y, z) { bx.crossVectors(y, z); if (bx.lengthSq() < 1e-8) bx.crossVectors(Math.abs(z.y) < 0.9 ? Y : X, z); bx.normalize(); by.crossVectors(z, bx); return q.setFromRotationMatrix(m4.makeBasis(bx, by, z)); }
function dropHeld(s) { const o = s.obj; if (!o) return; if (o.userData.standIn) freeStandIn(o); else if (s.lent) o.userData.dispose?.(); }

// A geometry that shares its buffers but keeps its own level of detail.
function cloneLods(g) {
  const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
  c.setIndex(g.index); c.userData.lod = g.userData.lod; c.boundingSphere = g.boundingSphere; c.boundingBox = g.boundingBox; c.setDrawRange(0, g.userData.lod[0]);
  return c;
}
