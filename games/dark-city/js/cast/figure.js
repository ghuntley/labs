// One person: skeleton and meshes, swinging cloth and hair. Movement and expression come from ../perform/.
import * as THREE from '../vendor/three.js';
import { clamp, damp, lerp, smooth, rng, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { CAST } from '../core/vocab.js';
import { morph, setLod, headGeometry, lashGeometry } from './build.js';
import { clothMaterial, headMaterial, hairMaterial, strandsMaterial, glassMaterial, lashesMaterial, figureUniforms, shared } from './shade.js';
import { strandView } from './strands.js';
import { lensGeometry } from './lens.js';
import { mixin } from '../perform/index.js';
import { Proxy } from './proxy.js';
import { driveSkin } from './skin.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), Q_ = Q, bx = V(), by = V();
const qa = Q(), qb = Q(), qc = Q(), qd = Q(), e3 = new THREE.Euler(), va = V(), vb = V(), vc = V(), vd = V(), m4 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
const IDENT = new THREE.Matrix4(), LENS = Math.tan(T.lensDeg * Math.PI / 360);
// How much nearer a long lens brings things. Upright screens widen the lens (view/camera.js); that is undone first.
export function lensScale(cam) {
  if (!cam?.fov) return 1;
  const a = cam.aspect || 1.78, fov = a < 1.3 ? cam.fov / (1 + (1.3 - a) * 0.75) : cam.fov;
  return clamp(Math.tan(fov * Math.PI / 360) / (cam.zoom || 1) / LENS, T.lensMin, T.lensMax);
}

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
    if (asset.face.parts && !shareMat && ((R.q?.level ?? 2) >= 3 || ((R.q?.level ?? 2) >= 2 && this.hero))) {
      const g = lashGeometry(this.headGeo, asset.face);
      if (g) { this.lashes = add(own(g), own(lashesMaterial(R, asset.face, this.U, { alien: this.def.alien })), 'lashes'); this.lashes.castShadow = false; this.lashes.renderOrder = 1; this.lashes.userData.noShadow = true; }
    }
    if (asset.hair) {
      const hc = this.hairC = new THREE.Color('#' + (o.hairColor || this.def.hair[1])), lvl = R.q?.level ?? 2, soft = !shareMat && !!asset.hairTex && (lvl >= 3 || (lvl >= 2 && this.hero));
      this.hair = add(shareMat ? asset.hair : own(cloneLods(asset.hair)), shareMat ? asset.mats.hair : own(hairMaterial(R, asset.hairTex, hc, this.U, false, soft, asset.groom)), 'hair');
      if (soft) { this.fringe = add(this.hair.geometry, own(hairMaterial(R, asset.hairTex, hc, this.U, true, false, asset.groom)), 'fringe'); this.fringe.castShadow = false; this.fringe.renderOrder = 1; }
    }
    if (asset.lens && !shareMat && (R.q?.level ?? 2) >= 2) {
      this.lens = new THREE.Mesh(own(lensGeometry(asset.lens, this.rest[B.head])), own(glassMaterial(R, this.U))); this.lens.name = 'lens'; this.lens.renderOrder = 2;
      this.lens.userData.noShadow = this.lens.userData.noBatch = true; this.bones[B.head].add(this.lens);
    }
    this.meshes = [this.cloth, this.head, this.hair].filter(Boolean); this.hat = !!asset.hat;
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

  dispose() {
    if (this.dead) return; this.dead = true; this.cast.stranded.delete(this);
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
    // a long lens brings figures nearer: `dist` is how far off the figure looks through an ordinary lens
    this.range = dist;
    dist *= lensScale(cam);
    this.dist = dist;
    let lod = !this.hero && dist > T.lodM * (this.cast.lodK || 1) ? 1 : 0;
    if (this.cast.thrifty && cam) {
      const k = this.cast.lodK || 1, seen = dist;
      if (!this.hero && !this.asset.shared) {
        const e = cam.matrixWorld.elements, ahead = -((va.x - cam.position.x) * e[8] + (va.y + 1 - cam.position.y) * e[9] + (va.z - cam.position.z) * e[10]);
        this.rank = seen * (s.talk > 0.02 || s.lips ? 0.4 : 1) * (this.def.hero ? 0.75 : 1) * (this.lod ? 1 : 0.85) + (ahead < -0.5 ? 20 : 0);
        lod = seen > T.lodM * k || (seen > T.lodKeepM && !this.cast.affords(this)) ? 1 : 0;
      }
      const casting = this.hero || dist < T.shadowM * k;
      if (casting !== this.casting && !this.ghost) { this.casting = casting; for (const m of this.casts) m.castShadow = casting; }
    }
    if (lod !== this.lod && !this.asset.shared) { this.lod = lod; for (const m of this.meshes) setLod(m.geometry, lod); if (this.fringe) this.fringe.visible = !lod && !this.ghost; for (const m of [this.lens, this.lashes]) if (m) m.visible = !lod && !this.ghost; }
    if (this.asset.strands) this.nearHair();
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

  // Whether this figure is near enough for real strands, judged from the head.
  nearHair() {
    const cam = this.R.camera; if (!cam || !this.asset.strands) return;
    this.bone('head', vb); const d = vb.distanceTo(cam.position) * lensScale(cam), e = cam.matrixWorld.elements;
    const ahead = -((vb.x - cam.position.x) * e[8] + (vb.y - cam.position.y) * e[9] + (vb.z - cam.position.z) * e[10]);
    this.strandD = d * (this.state.subject ? 0.6 : 1) * (this.def.hero ? 0.8 : 1) + (ahead < -0.3 ? 5 : 0);
    const want = !this.ghost && !this.lod && this.root.visible && !!this.root.parent && d < T.strandM * (this.stranded ? 1.15 : 1) && this.cast.mayStrand(this);
    if (want !== !!this.stranded) this.strand(want);
    if (want) { const c = this.R.renderer?.domElement; if (c?.height) strandView.value.x = 1 / c.height; }
  }
  // Real strands over the under layer of the hair, or the cards alone.
  strand(on) {
    this.stranded = on;
    if (on && !this.strands) {
      const mat = strandsMaterial(this.R, this.hairC, this.U, this.asset.groom); this.own.push(mat);
      const m = this.strands = new THREE.SkinnedMesh(this.asset.strands(), mat); m.bind(this.skeleton, IDENT); m.name = 'strands';
      m.boundingSphere = this.hair.boundingSphere; m.computeBoundingBox = () => { m.boundingBox ||= m.geometry.boundingBox.clone(); }; m.receiveShadow = this.hair.receiveShadow; m.userData.cast = 'hair'; m.userData.noBatch = true; m.userData.noShadow = true; m.userData.velocity = mat.userData.move; this.body.add(m);
    }
    if (this.strands) this.strands.visible = on;
    if (on) this.cast.stranded.add(this); else this.cast.stranded.delete(this);
    const g = this.hair.geometry; if (on) g.setDrawRange(0, g.userData.cap); else setLod(g, this.lod);
    if (this.fringe) this.fringe.visible = !this.lod && !this.ghost;
    for (const m of [this.hair, this.fringe]) if (m?.material.userData.groom) m.material.userData.groom.y = on ? T.strandUnder : 1;
  }

  // Switches between solid and translucent. A depth-only pass first keeps inner layers from showing through.
  haunt(on) {
    if (on && this.stranded) this.strand(false);
    this.ghost = on;
    if (on && !this.depth) this.depth = this.meshes.map((m) => {
      const src = m.material, d = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: src.side, map: m === this.hair ? src.map : null, alphaTest: m === this.hair ? src.alphaTest : 0 });
      d.userData.gfx = false; this.own.push(d);
      const z = new THREE.SkinnedMesh(m.geometry, d); z.bind(this.skeleton, IDENT); z.boundingSphere = m.boundingSphere; z.renderOrder = 5; z.userData.noBatch = true; z.userData.noShadow = true;
      this.body.add(z); return z;
    });
    for (const z of this.depth || []) z.visible = on;
    if (this.fringe) this.fringe.visible = !on && !this.lod;
    for (const m of [this.lens, this.lashes]) if (m) m.visible = !on && !this.lod;
    for (const m of this.meshes) {
      const t = m.material; t.transparent = on; t.depthWrite = !on; t.forceSinglePass = true; t.needsUpdate = true;
      if (t.userData.a2c === undefined) t.userData.a2c = t.alphaToCoverage; t.alphaToCoverage = on ? false : t.userData.a2c;
      if (on) { m.userData.shadow = m.castShadow; m.castShadow = false; } else { m.castShadow = !!m.userData.shadow; t.opacity = 1; }
      m.renderOrder = on ? 6 : 0;
    }
  }

  // The outer surface of the dressed body, for contact. See proxy.js.
  get proxy() { return (this._proxy ||= new Proxy(this)); }

  // Lays the weights of the face shapes onto the head.
  showFace(O) {
    const face = this.asset.face;
    morph(this.headGeo, face, O, (this.R.q?.level ?? 2) >= 2 || this.hero);
    if (face.parts && this.head?.material) driveSkin(this.head.material, face, O);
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
}

// A geometry that shares its buffers but keeps its own level of detail.
function cloneLods(g) {
  const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
  c.setIndex(g.index); c.userData.lod = g.userData.lod; c.userData.cap = g.userData.cap; c.boundingSphere = g.boundingSphere; c.boundingBox = g.boundingBox; c.setDrawRange(0, g.userData.lod[0]);
  return c;
}
mixin(Figure);
