// One character: meshes, skeleton, motion, facial performance and light.
import * as THREE from '../gfx/three.js';
import { Figure } from './kit/core/figure.js';
import { BONES } from './kit/core/rig.js';
import { resolveFace, wrinkles } from './kit/core/resolve.js';
import { clamp, rng, hash } from './kit/core/util.js';
import { attr, expand, faceNormals, facePositions, lodIndex, useLod, share, fixNormals } from './base.js';
import { kitJoints, jointsOf, buildSkeleton, updateHelpers } from './skeleton.js';
import { Cloth } from './cloth.js';
import { params } from './shade.js';
import { FaceLight } from './light.js';
import { trackFromEnvelope } from './speech.js';
import { propGeometry } from './props.js';
import { FACE, ACT, LOD, LOOK, CLOTH } from './tuning.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const ease = (a, m) => m * Math.tanh(a / m);
const lumOf = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const dyn = (a, k) => attr(a, k).setUsage(THREE.DynamicDrawUsage);
const NONE = {};

// Contract clips -> clips of the motion library.
export const CLIPS = { idle: null, talk: null, listen: null, walk: 'walk', run: 'run', sit: 'sit', sittalk: 'sit_talk', point: 'point_loop', shrug: 'shrug_loop', laugh: 'laugh_loop',
  cower: 'cower', look: 'look_loop', sing: 'sing', argue: 'argue', smoke: 'smoke', read: 'read' };
const ONCE = { point: 'point', shrug: 'shrug', laugh: 'laugh' };
// Clips the game plays under a spoken line: these become a single gesture over ordinary talking.
const SPOKEN = { point: { act: 'point' }, shrug: { act: 'shrug' }, laugh: { act: 'laugh', weight: 0.6, until: 2.2 }, cower: { layer: 'cower', weight: 0.55 }, look: { layer: 'look_loop', weight: 0.6 } };
const PROPS = { read: 'paper', smoke: 'cigarette' };
const CLIP_FACE = { laugh: { mouthSmile: 0.7, cheekSquint: 0.5, eyeSquint: 0.35 }, cower: { eyeWide: 0.4, browInnerUp: 0.5 }, look: { eyeSquint: 0.3, browDown: 0.25 }, shrug: { browInnerUp: 0.3, browOuterUp: 0.3 } };
const BRIM = { fedora: 0.8, homburg: 0.7, peaked: 0.6, crusher: 0.6, flatcap: 0.5, tinhat: 0.9, helmet: 0.6, horned: 0.4, sidecap: 0.1 };

/** Where a recipe's body and face sit. */
export function fitOf(K, rec) {
  const body = K.bodies[rec.body] || K.bodies.m_avg, head = K.heads[rec.face];
  return head ? { body, head, k: rec.height / body.h, FP: facePositions(K, body, head) } : null;
}

function rigid(n, bone) { const j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = bone; w[i * 4] = 255; } return [attr(j, 4), attr(w, 4, true)]; }

/** The unchanging half of a head or mouth, trimmed to the LODs in use. */
function headPart(K, name, from) {
  const key = name + from;
  if (K.parts[key]) return K.parts[key];
  const p = K[name], F = K.face; let src = p.src, uv = p.uv, lods = p.lods;
  if (from > 0) {
    const map = new Int32Array(src.length).fill(-1); let n = 0;
    for (let l = from; l < lods.length; l++) for (const i of lods[l]) if (map[i] < 0) map[i] = n++;
    const s2 = new Uint16Array(n), u2 = new Float32Array(n * 2);
    for (let i = 0; i < map.length; i++) if (map[i] >= 0) { s2[map[i]] = src[i]; u2[map[i] * 2] = uv[i * 2]; u2[map[i] * 2 + 1] = uv[i * 2 + 1]; }
    src = s2; uv = u2; lods = lods.map((t, l) => (l < from ? null : t.map(i => map[i])));
    for (let l = 0; l < from; l++) lods[l] = lods[from];
  }
  const fixed = { uv: attr(uv, 2) };
  if (name === 'head') { fixed.skinIndex = attr(expand(src, p.j, 4), 4); fixed.skinWeight = attr(expand(src, p.w, 4), 4, true); }
  else {
    [fixed.skinIndex, fixed.skinWeight] = rigid(src.length, K.bi.head);
    const m = new Float32Array(src.length * 4);
    for (let i = 0; i < src.length; i++) { const v = src[i]; m[i * 4] = p.steel[v - F.nskin] / 255; m[i * 4 + 1] = F.pos[v * 3 + 2]; m[i * 4 + 2] = Math.abs(F.pos[v * 3]); }
    fixed.aMouth = attr(m, 4);
  }
  return (K.parts[key] = { src, fixed, L: lodIndex(lods) });
}

function eyeGeometry(K, centers, r, seg, rings) {
  const P = [], E = [], N = [], I = [], ang = [];
  for (let i = 1; i <= rings; i++) { const u = i / rings; ang.push(u < 0.6 ? (u / 0.6) * 0.6 : 0.6 + ((u - 0.6) / 0.4) * 1.5); }
  for (let s = 0; s < 2; s++) {
    const o = P.length / 3, c = centers[s];
    const push = (x, y, z) => { P.push(c.x + x * r, c.y + y * r, c.z + z * r); N.push(x, y, z); E.push(x, y, z, s ? -1 : 1); };
    push(0, 0, 1);
    for (const a of ang) for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2; push(Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)); }
    for (let i = 0; i < seg; i++) I.push(o, o + 1 + i, o + 1 + ((i + 1) % seg));
    for (let q = 0; q < rings - 1; q++) for (let i = 0; i < seg; i++) { const a = o + 1 + q * seg + i, b = o + 1 + q * seg + ((i + 1) % seg); I.push(a, a + seg, b + seg, a, b + seg, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(new Float32Array(P), 3)); g.setAttribute('normal', attr(new Float32Array(N), 3)); g.setAttribute('aEye', attr(new Float32Array(E), 4));
  const [j, w] = rigid(P.length / 3, K.bi.head); g.setAttribute('skinIndex', j); g.setAttribute('skinWeight', w);
  g.setIndex(I); return fixNormals(g);
}

export class Actor {
  constructor(C, rec, fit, A, o = {}) {
    const K = this.K = C.K, { body, head, k } = fit;
    this.C = C; this.E = C.engine; this.rec = rec; this.id = rec.id; this.body = body; this.headDef = head; this.k = k; this.asm = C.W.hold(A);
    this.height = rec.height; this.scale = rec.height / 1.8;
    this.seed = (hash(rec.id) + (Math.abs(+o.seed || 0) * 7919)) >>> 0 || 1; this.rand = rng(this.seed);
    const tier = this.tier = C.tier;
    this.fixedLod = o.lod != null ? clamp(o.lod | 0, 0, 2) : null;
    this.minLod = Math.max(A.from, this.fixedLod ?? 0); this.headMin = Math.max(tier.head, this.fixedLod ?? 0);

    const toB = p => new THREE.Vector3(p[0] * body.s + body.off[0], p[1] * body.s + body.off[1], p[2] * body.s + body.off[2]);
    const eyes = head.eyes.map(toB), jaw = toB([0, head.fit.mouth[1] + 0.03, head.eyes[0][2] - 0.075]);
    const J = jointsOf(K, body, eyes, jaw), joints = kitJoints(K, J.jt, k);
    const colliders = body.col.map(c => ({ bone: BONES[K.kit[c[0]]], a: [c[1] * k, c[2] * k, c[3] * k], b: [c[4] * k, c[5] * k, c[6] * k], r: c[7] * k * 1.08 }));
    const fig = this.fig = new Figure({ id: rec.id, joints, height: rec.height, meta: { sex: rec.sex, age: rec.age, twist: 'cast', colliders, build: rec.body === 'm_heavy' ? 'heavy' : '',
      shapes: [...K.faceInfo.shapes], face: { speech: 'shapes', lids: 'cast', channels: [...K.faceInfo.shapes], calibrate: rec.calibrate } } });
    this.root = fig.root; this.root.name = 'cast:' + rec.id;
    const S = this.S = buildSkeleton(K, body, fig, k, J, A.nDyn); this.bones = S.bones;
    this.dyn = new THREE.Group(); this.root.add(this.dyn); for (const b of S.extra) this.dyn.add(b);

    // ---- motion and performance
    this.anim = C.anim.animator(fig, { seed: this.seed, sex: rec.sex, age: rec.age, style: rec.style || {}, rootMotion: 'ignore', seat: ACT.seatM, idle: rec.idle, moodIdle: false });
    const [rest, restK] = rec.rest || [];
    this.perf = C.face.performer(fig, { seed: this.seed, rest, restK, gain: rec.gain ?? 1, mouth: rec.mouth ?? 1, blink: rec.blink ?? 1, headGain: rec.headGain ?? 1 });
    this.perf.on('end', () => { if (C.speaker === this) C.speaker = null; });
    fig.on('anim', () => this.forceIntent(), -10);

    // ---- meshes
    this.tone = new THREE.Color().setRGB(...head.tone, THREE.SRGBColorSpace);
    if (rec.skin?.tint) this.tone.multiply(new THREE.Color(rec.skin.tint));
    this.light = new FaceLight(this.E, S.bones.head, this.tone);
    this.meshes = []; this.own = []; this.lods = []; this.follow = [];
    this.base = fit.FP.map(v => v * k); this.P = this.base.slice(); this.N = new Float32Array(this.P.length); this.ms = body.s * k;
    this.morphs = Object.entries({ ...K.morphs, ...head.blink }).filter(([, m]) => m).map(([name, m]) => ({ name, m, w: 0 }));
    this.lidMoves = Object.entries(K.lidmove).map(([k, l]) => (/L$/.test(k) ? [k, k.slice(0, -1) + 'R', l] : [k, k, l]));
    this.wr = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; this.gaze = { yaw: 0, pitch: 0, dist: 0 };
    this.eyesB = eyes.map(e => e.clone().multiplyScalar(k));
    // the point the camera frames: between the eyes, a little below and behind them
    this.headOff = this.eyesB[0].clone().add(this.eyesB[1]).multiplyScalar(0.5).sub(S.jt[K.bi.head].clone().multiplyScalar(k)); this.headOff.y -= 0.01; this.headOff.z -= 0.04;
    this.buildHead(); this.dress(o);
    if (A.cloth.length) this.cloth = new Cloth(this, A.cloth, tier.sim);
    this.wind = new THREE.Vector3();
    const wd = this.E.gfx?.wind?.value;
    if (this.E.set?.world?.outdoor) this.wind.set((wd?.x ?? 0.8) * CLOTH.breezeMps * (wd?.z ?? 1), 0, (wd?.y ?? 0.6) * CLOTH.breezeMps * (wd?.z ?? 1));

    this.clip = ''; this.speed = 0; this.fresh = true; this.placed = false; this.lod = -1; this.headLod = -1; this.want = 0; this.look = null; this.lookV = new THREE.Vector3();
    this.line = null; this.prop = null; this.held = [null, null]; this.lightSnap = true; this.lightDue = true; this.lightDt = 0; this.time = 0; this.again = 0;
    this.applyLod(this.minLod, this.headMin);
    this.play('idle');
    this.E.scene.add(this.root);
    this.lit = this.E.set?.attach?.(this.root, { person: true, height: this.height, offset: this.height * 0.75, radius: 0.28 });
    if (!this.lit?.figure) for (const m of this.meshes) m.castShadow = m.castShadow && m.userData.castShadow;
  }

  mesh(g, kind, cp, o = {}) {
    const m = new THREE.SkinnedMesh(g, this.C.shaders.get(kind)); m.name = kind; m._cp = cp;
    m.bind(this.S.skel, new THREE.Matrix4());
    const shadow = o.shadow ?? true;
    m.castShadow = shadow; m.receiveShadow = true; m.userData.castShadow = shadow;
    if (o.order) m.renderOrder = o.order;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), this.height * 0.8);
    m.boundingBox = new THREE.Box3(new THREE.Vector3(-0.4, 0, -0.3), new THREE.Vector3(0.4, this.height, 0.3));
    this.root.add(m); this.meshes.push(m); return m;
  }
  cp(tex) { return params(this.light.u, tex); }

  buildHead() {
    const K = this.K, C = this.C, rec = this.rec, F = K.face, sk = rec.skin || {}, name = this.headDef.name, tx = C.tex;
    faceNormals(K, this.P, this.N, this.headDef, this.headMin);
    const part = p => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', dyn(expand(p.src, this.P, 3), 3)); geo.setAttribute('normal', dyn(expand(p.src, this.N, 3), 3));
      for (const k in p.fixed) geo.setAttribute(k, p.fixed[k]);
      useLod(geo, p.L, 0); this.own.push({ geo, shared: [...Object.values(p.fixed), p.L.index] });
      return { geo, L: p.L, src: p.src };
    };
    const hairC = new THREE.Color(rec.hairColor || '#2a2018');
    this.skinP = this.cp([tx.get(`face/${name}.webp`), tx.get(`face/${name}_n.webp`), tx.get(`face/${name}_m.webp`)]);
    this.skinP.col(0, this.tone, sk.relief ?? LOOK.relief).col(1, hairC, this.asm.scalp ? rec.scalp ?? 0.85 : 0)
      .set(4, sk.rough ?? 0, sk.pores ?? LOOK.pores, 0, 0).set(5, sk.spec ?? 1, BRIM[this.asm.hat] || 0, this.headDef.age || 0, sk.sweat || 0);
    const H = this.headPart = part(headPart(K, 'head', this.headMin)), n = H.src.length, a = new Float32Array(n * 4), sc = this.asm.scalp;
    for (let i = 0; i < n; i++) { const v = H.src[i]; a[i * 4] = F.pos[v * 3]; a[i * 4 + 1] = F.pos[v * 3 + 1]; a[i * 4 + 2] = F.pos[v * 3 + 2]; a[i * 4 + 3] = sc ? sc[v] / 255 : 0; }
    H.geo.setAttribute('aHead', attr(a, 4));
    this.headMesh = this.mesh(H.geo, 'skin', this.skinP);

    if (this.headMin < 2) {
      this.mouthPart = part(headPart(K, 'mouth', this.headMin));
      this.mouthP = this.cp().set(0, 0, rec.steel || 0);
      this.mouthMesh = this.mesh(this.mouthPart.geo, 'mouth', this.mouthP, { shadow: false });
    }

    // eyes
    const coarse = this.headMin > 0, eg = eyeGeometry(K, this.eyesB, K.eyeR * this.ms, coarse ? 12 : 24, coarse ? 6 : 12); this.own.push({ geo: eg, shared: [] });
    const L2 = this.headDef.lids; this.opening = [0, 1, 2, 3].map(i => (L2[0][i] + L2[1][i]) / 2);
    const iris = new THREE.Color(rec.eyes || '#4a2c18'), il = lumOf(iris);
    iris.lerp(new THREE.Color(il, il, il), iris.b > iris.r ? Math.min(1, LOOK.irisMute * 1.3) : LOOK.irisMute);
    iris.multiplyScalar((0.024 + 0.06 * (1 - Math.exp(-il / 0.09))) / Math.max(il, 0.004)); // inside the narrow range real irises span
    const inner = new THREE.Color(iris.r * 1.25 + 0.008, iris.g * 1.08 + 0.006, iris.b * 0.85 + 0.003).lerp(iris, 0.5);
    const o = this.opening, drop = clamp(0.6 * (o[3] + 0.38) + 0.4 * (o[2] - 0.25), -0.1, 0.03);
    this.eyeP = this.cp().col(0, iris, FACE.pupilRest).col(1, inner, clamp(0.45 + lumOf(this.tone) * 1.5, 0.6, 1)).set(2, ...o).set(3, ...o).set(5, 1, 0, 0, drop).set(6, 0, 1, 0, 0).set(7, 0, 0, 1, 0);
    this.eyeMesh = this.mesh(eg, 'eye', this.eyeP, { shadow: false });

    if (this.tier.lashes && this.headMin === 0) {
      const L = K.lash, nl = F.nlash, off = F.nskin + F.nmouth, geo = new THREE.BufferGeometry();
      const src = Uint16Array.from({ length: nl }, (_, i) => off + i), nrm = new Float32Array(nl * 3), kind = new Float32Array(nl * 4);
      for (let i = 0; i < nl; i++) { nrm[i * 3 + 1] = 0.3; nrm[i * 3 + 2] = 0.95; kind[i * 4] = L.kind[i]; }
      geo.setAttribute('position', dyn(expand(src, this.P, 3), 3)); geo.setAttribute('normal', attr(nrm, 3)); geo.setAttribute('uv', attr(L.uv, 2)); geo.setAttribute('aKind', attr(kind, 4));
      const [j, w] = rigid(nl, K.bi.head); geo.setAttribute('skinIndex', j); geo.setAttribute('skinWeight', w); geo.setIndex(attr(L.tri, 1));
      this.own.push({ geo, shared: [] }); this.lashPart = { geo, src };
      this.lashP = this.cp().col(0, new THREE.Color('#0c0908').lerp(hairC, 0.25), rec.lashes ?? 1.2);
      this.lashMesh = this.mesh(geo, 'lash', this.lashP, { shadow: false, order: 2 });
    }
  }

  dress(o) {
    const A = this.asm, C = this.C, rec = this.rec;
    const hg = share(A.hands); this.mesh(hg, 'hands', this.cp().col(0, this.tone.clone().multiplyScalar(0.95), rec.skin?.rough ?? 0)); this.lods.push({ geo: hg, L: A.hands.L });
    if (A.wear) {
      const g = share(A.wear), cp = this.wearP = this.cp().set(1, (this.seed % 97) * 0.137, this.height);
      if (A.maps) cp.maps = A.maps;
      if (o.color != null) cp.col(0, new THREE.Color(o.color).lerp(new THREE.Color(0.2, 0.2, 0.2), 0.35).multiplyScalar(0.6), 0.85);
      this.wearMesh = this.mesh(g, 'wear', cp); this.lods.push({ geo: g, L: A.wear.L });
    }
    if (A.lens) this.lensMesh = this.mesh(share(A.lens), 'lens', this.cp(), { shadow: false, order: 3 });
    for (const hr of A.hairs) {
      const g = share(hr), tex = C.tex.get(hr.tex), hp = hr.beard ? { rough: 0.6, shine: 0.5 } : rec.hairP || {};
      const hc = new THREE.Color((hr.beard && rec.beardColor) || rec.hairColor || '#2a2018');
      const soft = !hr.beard && this.tier.softHair && this.headMin === 0;
      const cp = this.cp([tex]).col(0, hc, hp.rough ?? 0.45).col(1, new THREE.Color(hp.c2 || hc), hp.shine ?? 1).set(2, hp.c2 ? hp.mix ?? 1 : 0, hr.groom ? 1 : 0, soft ? 0.8 : 0.42, tex.image?.width || 512);
      if (hr.beard) {
        const base = hr.geo.attributes.position.array, a = dyn(Float32Array.from(base), 3); g.setAttribute('position', a);
        this.own.push({ geo: g, shared: [...Object.values(hr.geo.attributes), hr.L.index] });
        this.follow.push({ a, base, b: hr.bind });
        this.mesh(g, 'beard', cp, { shadow: false, order: 1 }); this.lods.push({ geo: g, L: hr.L, head: true });
        continue;
      }
      this.hairMesh = this.mesh(g, 'hair', cp); this.lods.push({ geo: g, L: hr.L, head: true, cut: soft ? cp.at(2) : null });
      if (soft) this.softMesh = this.mesh(g, 'hairSoft', cp, { shadow: false, order: 1 });
    }
  }

  // ------------------------------------------------------------------ the contract
  place(x, y, z, yaw = 0) {
    const p = this.root.position;
    if (!Number.isFinite(x + y + z)) return this;
    const jump = this.placed && (Math.hypot(x - p.x, z - p.z) > ACT.teleportM || Math.abs(y - p.y) > ACT.teleportM);
    p.set(x, y, z); this.root.rotation.y = Number.isFinite(yaw) ? yaw : 0;
    if (jump) this.snap();
    if (!this.placed || jump) { this.placed = true; if (this.lit?.figure) this.lit.figure.fresh = true; this.lit?.(); }
    return this;
  }
  snap() { this.fresh = true; this.lightSnap = true; this.fig.teleport(); this.cloth?.reset(); }

  play(clip, o = {}) {
    o = o || {};
    if (typeof clip !== 'string' || clip === this.clip) return this;
    if (!Object.hasOwn(CLIPS, clip) && !this.anim.has(clip)) return this;
    this.clip = clip; this.clipO = o;
    this.perf.layer('clip', CLIP_FACE[clip] || null, 0.3);
    this.drive(o.fade ?? ACT.fadeSec);
    return this;
  }
  /** Hands the current clip, or locomotion, to the animator. */
  drive(fade) {
    const a = this.anim, clip = this.clip, o = this.clipO || {}, loop = o.loop ?? true, speed = o.speed ?? 1;
    let name = Object.hasOwn(CLIPS, clip) ? CLIPS[clip] : clip;
    if (name === 'sing' && this.moodName === 'hymn') name = 'sing_hymn';
    const inPlace = clip === 'walk' || clip === 'run', shift = !this.fresh && fade > 0;
    this.forced = clip === 'talk' || clip === 'listen';
    this.gesture?.stop(fade); this.gesture = null; this.again = 0;
    if (this.speed > 0 || inPlace) {
      a.move(this.speed > 0 ? this.speed : (clip === 'run' ? ACT.runMps : ACT.walkMps) * speed);
      a.play(null, { fade, shift });
      // upper-body business carries on while walking
      const upper = !!name && !inPlace && !!a.clip(name)?.m.tags?.includes('upper');
      a.layer('clip', upper ? name : null, { mask: 'upper', fade: this.fresh ? 0 : fade });
      this.holdProp(upper ? PROPS[clip] : null);
      return;
    }
    a.move(0);
    const sp = this.line ? SPOKEN[clip] : null;
    a.layer('clip', sp?.layer || null, { mask: 'upper', fade, weight: sp?.weight });
    if (sp || (!loop && ONCE[clip])) {
      a.play(null, { fade, shift });
      const g = sp ? sp.act : ONCE[clip];
      if (g) this.gesture = a.act(g, { fade, speed, layer: true, mask: 'upper', weight: sp?.weight ?? 1, until: sp?.until, fadeOut: 0.5 });
      if (sp?.act && loop && clip !== 'laugh') this.again = (this.gesture.dur || 2) + ACT.gestureGapSec;
    } else if (name) a.play(name, { fade, loop, speed, shift, vary: clip === 'sit' });
    else a.play(null, { fade, shift });
    this.holdProp(PROPS[clip]);
  }
  move(speed) {
    speed = Math.max(0, +speed || 0);
    const was = this.speed > 0; this.speed = speed;
    if (was !== speed > 0) this.drive(ACT.fadeSec); else if (speed > 0) this.anim.move(speed);
    return this;
  }

  lookAt(v) {
    if (!v) { this.look = null; this.perf.lookAt(null); this.perf.listen(null); return this; }
    const p = Array.isArray(v) ? _v.fromArray(v) : _v.set(v.x, v.y, v.z);
    if (!Number.isFinite(p.x + p.y + p.z)) return this;
    this.lookV.copy(p);
    // The game hands over where another head or the camera was a moment ago; follow the live one.
    const cam = this.E.camera.position, atCam = cam.distanceTo(p) < ACT.cameraLookM || (p.lengthSq() === 0 && this.root.position.lengthSq() > 0.5);
    let other = null, best = ACT.listenM;
    if (!atCam) for (const b of this.C.actors) if (b !== this) { const d = b.headPos(_w).distanceTo(p); if (d < best) { best = d; other = b; } }
    if (other) { this.look = { other }; if (other.perf.line && this.perf.heard?.other !== other.perf) this.perf.listen(other.perf, { stance: this.rec.stance }); }
    else { this.look = atCam ? { cam: true } : {}; this.perf.listen(null); }
    this.perf.lookAt(this.lookV);
    this.aim();
    return this;
  }
  aim() {
    const l = this.look; if (!l) return;
    if (l.other) { if (l.other.disposed) { this.look = {}; return; } l.other.headPos(this.lookV); }
    else if (l.cam) {
      const c = this.E.camera.position;
      if (c.lengthSq() > 0) {
        // a cut to a new shot: turn at once
        if (c.distanceTo(this.lookV) > ACT.cutM) { this.anim.lookSnap = true; this.perf.snapLook = true; this.lightSnap = true; }
        this.lookV.copy(c);
      }
    }
    this.fig.look = this.lookV;
  }

  say(line) {
    if (!line) return this.stop();
    const F = this.C.face, id = line.id ?? line.text ?? 'line';
    const o = { t: +line.t0 || 0, hold: ACT.moodHoldSec };
    if (line.mood != null) this.moodName = line.mood;
    if (line.id == null || !F.has(line.id)) {
      o.mood = line.mood ?? undefined; o.text = line.text || ''; o.duration = line.duration || undefined;
      if (typeof line.env === 'string' && line.env.length > 4) o.track = trackFromEnvelope(F, line);
      else if (!o.text && !o.duration) o.duration = 2;
    }
    this.perf.base = null; this.perf.listen(null);
    if (this.perf.mood.src === 'held') this.perf.mood.until = this.perf.time + ACT.moodHoldSec;
    this.line = { id, o, t: o.t };
    this.perf.say(id, o);
    this.C.speaker = this;
    for (const b of this.C.actors) if (b !== this && b.look?.other === this) b.perf.listen(this.perf, { stance: b.rec.stance });
    if (this.clip === 'sing' || SPOKEN[this.clip]) this.drive(ACT.fadeSec);
    return this;
  }
  seek(t) {
    if (!this.line || !Number.isFinite(t)) return this;
    this.line.t = t; this.perf.sync(this.line.id, t, this.line.o);
    return this;
  }
  stop() {
    const had = !!this.line; this.line = null;
    if (this.perf.line) this.perf.stop();
    if (had && SPOKEN[this.clip]) this.pending = true;
    if (this.C.speaker === this) this.C.speaker = null;
    return this;
  }
  mood(name, k = 1) {
    this.moodName = name || null;
    if (!name || !(k > 0)) { this.perf.setMood(null); return this; }
    const r = this.C.face.resolveMood(name);
    // the game never clears a mood, so each one fades by itself
    if (r?.known) this.perf.setMood(name, r.expr === 'neutral' ? 0 : clamp((r.k || 0.7) * k), { hold: ACT.moodIdleHoldSec });
    return this;
  }

  hold(obj, hand = 'right') {
    const s = hand === 'left' || hand === 'L' ? 0 : 1, side = s ? 'R' : 'L';
    if (this.held[s]) { this.anim.hold(null, { hand: side }); this.held[s] = null; if (!obj) this.drive(ACT.fadeSec); }
    if (obj?.root?.isObject3D) obj = obj.root;
    if (obj?.isObject3D) {
      if (s === 1 && this.prop) this.holdProp(null);
      this.anim.hold(obj, { hand: side, stance: false }); this.held[s] = obj;
      this.lit?.refresh?.();
    }
    return this;
  }
  holdProp(kind) {
    kind ||= null;
    if ((this.prop?.kind || null) === kind || (kind && this.held[1])) return;
    if (this.prop) { if (this.prop.kind === 'paper') this.anim.hold(null, { hand: 'R' }); this.prop.mesh.removeFromParent(); this.prop = null; }
    if (!kind) return;
    const m = new THREE.Mesh(propGeometry(this.C, kind), this.C.shaders.get('prop')); m._cp = this.cp(); m.name = kind;
    if (kind === 'paper') this.anim.hold(m, { kind: 'book', hand: 'R', stance: false });
    else { this.bones.handR.add(m); m.scale.setScalar(this.scale); }
    this.prop = { kind, mesh: m };
  }

  headPos(out = new THREE.Vector3()) {
    if (this.fresh && !this.disposed) this.settle();
    const b = this.bones.head; b.updateWorldMatrix(true, false);
    return out.copy(this.headOff).applyMatrix4(b.matrixWorld);
  }

  // ------------------------------------------------------------------ frame
  settle() {
    this.fresh = false;
    this.anim.reset(); this.perf.reset(); this.cloth?.reset();
    this.step(0, true);
  }

  update(dt) {
    if (this.disposed) return;
    dt = clamp(+dt || 0, 0, 0.25);
    if (this.fresh) this.settle();
    if (this.pending) { this.pending = false; if (!this.line && SPOKEN[this.clip]) this.drive(ACT.fadeSec); }
    if (this.again > 0 && (this.again -= dt) <= 0 && this.perf.line && this.perf.line.tr.dur - this.perf.line.t > 1.2) {
      this.gesture = this.anim.act(ONCE[this.clip], { layer: true, mask: 'upper', weight: 0.8, fadeOut: 0.5 });
      this.again = (this.gesture.dur || 2) + ACT.gestureGapSec * 1.5;
    }
    this.step(dt, false);
  }

  step(dt, snap) {
    this.time += dt;
    const cam = this.E.camera; let dist = cam.position.distanceTo(this.root.position);
    if (cam.fov) dist *= clamp(Math.tan((cam.fov * Math.PI) / 360) / 0.466, 0.3, 1.6);
    if (this.fixedLod === null) {
      const [d0, d1] = LOD.distM, h = LOD.hysteresis, want = dist < d0 ? 0 : dist < d1 ? 1 : 2; let n = this.want;
      if (want !== n) { const edge = want > n ? (n === 0 ? d0 : d1) * h : (n === 2 ? d1 : d0) / h; if ((want > n && dist > edge) || (want < n && dist < edge) || snap) n = want; }
      this.want = n;
      const lod = Math.max(this.minLod, n), close = dist < LOD.closeM * (this.headLod === 0 ? h : 1);
      this.applyLod(lod, close ? Math.min(lod, this.headMin) : Math.max(lod, this.headMin));
    }
    this.fig.lod = this.headLod;
    this.aim();
    if (this.look && this.fig.look == null) this.fig.look = this.lookV;
    this.fig.update(dt);
    updateHelpers(this.S);
    this.root.updateMatrixWorld(true);
    this.updateFace(snap || dist < LOD.faceM || !!this.perf.line);
    if (this.cloth) this.cloth.update(dt, NONE, dist < LOD.clothM);
    if (snap) this.lightSnap = true;
    this.lightDt += dt; this.lightDue = true;
  }
  /** Talk and listen asked for without a line still move the body. */
  forceIntent() {
    if (!this.forced) return;
    const I = this.fig.intent;
    if (this.clip === 'talk') { I.speaking = true; I.silent = false; if (!(I.energy > 0.3)) I.energy = 0.45; }
    else if (this.clip === 'listen' && !this.perf.line) I.listening = true;
  }
  solveLight() {
    if (!this.lightDue && !this.lightSnap) return;
    this.lightDue = false;
    this.light.solve(this.lit, this.lightSnap, this.lightDt); this.lightSnap = false; this.lightDt = 0;
  }

  applyLod(n, hn = n) {
    if (n === this.lod && hn === this.headLod) return;
    this.lod = n; this.headLod = hn;
    useLod(this.headPart.geo, this.headPart.L, hn);
    if (this.mouthPart) { useLod(this.mouthPart.geo, this.mouthPart.L, hn); this.mouthMesh.visible = hn < 2; }
    for (const l of this.lods) { useLod(l.geo, l.L, l.head ? hn : n); if (l.cut) l.cut.z = hn === 0 ? 0.8 : 0.42; }
    if (this.softMesh) this.softMesh.visible = hn === 0;
    if (this.lashMesh) this.lashMesh.visible = hn === 0;
    if (this.lensMesh) this.lensMesh.visible = hn < 2;
  }

  updateFace(active) {
    const f = this.fig, g = this.gaze;
    g.yaw = ease(f.gaze.yaw || 0, FACE.gazeSideRad); g.pitch = ease(f.gaze.pitch || 0, (f.gaze.pitch || 0) > 0 ? FACE.gazeUpRad : FACE.gazeDownRad); g.dist = f.gaze.dist;
    const st = resolveFace(active ? f.face : NONE, g, this.K.faceInfo, f.faceState, true), w = st.weights;
    const shut = Math.max(st.blinkL, st.blinkR), vg = Math.min(st.gaze.vergence, 0.06), still = shut > 0.9 ? 0 : 1;
    const yl = (g.yaw - vg) * still, yr = (g.yaw + vg) * still, pt = g.pitch * still;
    this.bones.eyeL.quaternion.setFromEuler(_e.set(-pt, yl, 0, 'YXZ')); this.bones.eyeR.quaternion.setFromEuler(_e.set(-pt, yr, 0, 'YXZ'));
    const E = this.eyeP; E.at(4).set(yl, pt, yr, pt);
    const m = this.bones.head.matrixWorld.elements;
    E.at(5).set(m[0], m[1], m[2], E.at(5).w); E.at(6).set(m[4], m[5], m[6], f.face.tears || 0); E.at(7).set(m[8], m[9], m[10], shut);
    E.at(0).w = FACE.pupilRest + (f.face.pupil || 0) * FACE.pupilRange;
    const sp = this.skinP.at(4); sp.z = (f.face.flush || 0) * 0.8; sp.w = f.face.pallor || 0;
    if (this.mouthP) this.mouthP.at(0).x = st.jaw;

    let dirty = false;
    for (const q of this.morphs) { const v = w[q.name] || 0; if (Math.abs(v - q.w) > FACE.morphEpsilon || (v === 0 && q.w !== 0)) { q.w = v; dirty = true; } }
    if (!dirty) return;
    const P = this.P; P.set(this.base);
    const mv = [0, 0, 0, 0];
    for (const q of this.morphs) {
      if (!q.w) continue;
      const I = q.m.idx, D = q.m.d, s = q.w * this.ms;
      for (let i = 0, j = 0; i < I.length; i++, j += 3) { const o = I[i] * 3; P[o] += D[j] * s; P[o + 1] += D[j + 1] * s; P[o + 2] += D[j + 2] * s; }
    }
    for (const [kl, kr, l] of this.lidMoves) {
      const a = w[kl] || 0, b = w[kr] || 0;
      mv[0] += l[0] * a; mv[1] += l[1] * a; mv[2] += l[0] * b; mv[3] += l[1] * b;
    }
    wrinkles(w, this.wr);
    for (let s = 0; s < 2; s++) {
      const o = this.opening, c = s ? st.blinkR : st.blinkL, bot = o[3] + mv[s * 2 + 1], top = o[2] + mv[s * 2], meet = bot + (top - bot) * 0.2, r = this.wr[s];
      E.at(2 + s).set(o[0], o[1], top + (meet - top) * c, bot + (meet - bot) * c);
      this.skinP.at(2 + s).set(r[0], r[2], Math.max(r[1], r[3]), c);
    }
    if (this.lashP) this.lashP.at(1).x = shut;
    faceNormals(this.K, P, this.N, this.headDef, this.headMin);
    for (const p of [this.headPart, this.mouthPart, this.lashPart]) {
      if (!p) continue; const a = p.geo.attributes;
      expand(p.src, P, 3, a.position.array); a.position.needsUpdate = true;
      if (p !== this.lashPart) { expand(p.src, this.N, 3, a.normal.array); a.normal.needsUpdate = true; }
    }
    for (const { a, base, b } of this.follow) {
      const o = a.array, R = this.base;
      for (let i = 0; i < b.length; i++) { const j = b[i] * 3, d = i * 3; o[d] = base[d] + P[j] - R[j]; o[d + 1] = base[d + 1] + P[j + 1] - R[j + 1]; o[d + 2] = base[d + 2] + P[j + 2] - R[j + 2]; }
      a.needsUpdate = true;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.C.speaker === this) this.C.speaker = null;
    this.C.actors.delete(this);
    this.holdProp(null);
    // props lent by the game go back to the scene
    for (let s = 0; s < 2; s++) if (this.held[s]) this.anim.drop(s ? 'R' : 'L', this.E.scene);
    this.perf.dispose(); this.anim.dispose();
    this.lit?.detach?.();
    this.fig.dispose();
    for (const { geo, shared } of this.own) {
      for (const k in geo.attributes) if (shared.includes(geo.attributes[k])) geo.deleteAttribute(k);
      if (shared.includes(geo.index)) geo.setIndex(null);
      geo.dispose();
    }
    this.S.skel.dispose(); this.C.W.release(this.asm);
  }
}
