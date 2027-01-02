// Self-animated folk: the Magic Mirror and small critters. Both read the shared creature performances in beasts/moves.js.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, follow, random, hash } from '../engine/math.js';
import { CLIPS } from '../engine/vocab.js';
import { CLIP_INFO } from '../anim/info.js';
import { CHANNELS, KEYS, newPose, copyPose, blendPose, addPose } from '../beasts/rig.js';
import { MOVES, moveFor } from '../beasts/moves.js';
import { guessViseme, patch, sharedUniforms } from '../heroes/shared/index.js';

export const OWN = {
  blendSec: 0.25, actInSec: 0.1, actOutSec: 0.2, speedRate: 8, lookRate: 6,
  hopHz: 3.2, hopHeight: 0.7, scurryHz: 9, flapHz: 9, butterflyHz: 5, swimHz: 2.2, slitherHz: 1.6,
  mirrorFloatM: 0.012, mirrorLookMax: 0.35, mirrorFadeRate: 4, jawRad: 0.45,
};
const info = c => CLIPS[c] || CLIP_INFO[c];
const TAU = Math.PI * 2, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
const AIRY = /fly|hover|fall|jump|leap|cheer|celebrate|startle|struggle|gust|dance|dangle|carried|hang|climb|tantrum|rear|flap/;

// Evaluates stance and action into one pose and drives face and mouth.
class Performer {
  constructor(fig) {
    this.fig = fig; this.rand = random(hash(fig.id + fig.seed));
    this.base = newPose(); this.from = newPose(); this.cur = newPose(); this.act = newPose(); this.P = newPose();
    this.c = { hit: 0.45, loop: false, n: 0, k: {}, turn: 1 }; this.face = {}; this.prev = new THREE.Vector3();
    this.reset();
  }
  reset() { Object.assign(this, { fresh: true, t: this.rand() * 10, key: '', st: 0, fade: 1, actN: -1, actT: 0, actW: 0, speed: 0, lookY: 0, lookP: 0, vis: 'A', talk: 0, jaw: 0 }); }
  eval(name, out, u, meta, n = 0) {
    copyPose(out, CHANNELS); const m = MOVES[name];
    this.c.hit = clamp(meta.hit / meta.dur, 0.1, 0.9); this.c.loop = !!m.loop || !!meta.loop; this.c.n = n; this.c.a = this.actor;
    m.f(out, u, this.t, this.c); return out;
  }
  step(dt, a, head) {
    const fig = this.fig, snap = this.fresh; dt = clamp(dt || 0, 0, 0.25); this.dt = dt; this.t += dt; this.actor = a;
    const ease = this.ease = (x, y, r) => (snap ? y : follow(x, y, r, dt));
    const pos = fig.root.position, sc = fig.root.scale.x || 1; let sp = a.speed || 0;
    if (!snap && dt > 0 && !sp && !a.mount) { const d = this.prev.distanceTo(pos) / dt; if (d > 0.05 && d < 20) sp = d; }
    this.prev.copy(pos); this.speed = ease(this.speed, sp / sc, OWN.speedRate);
    let stance = a.stance || 'idle';
    if (a.mount && stance === 'idle') stance = 'carried';
    if (a.mode === 'fly' && /^(idle|walk|run)$/.test(stance)) stance = sp > 0.3 ? 'fly' : 'hover';
    const name = moveFor(stance) || 'idle', M = MOVES[name];
    if (name !== this.key) { if (!snap) { copyPose(this.from, this.cur); this.fade = 0; } this.key = name; this.st = 0; }
    this.st += dt;
    const meta = info(stance) || { dur: 2, hit: 0.9, loop: true };
    this.eval(name, this.base, M.loop || meta.loop ? (this.st / meta.dur) % 1 : M.hold ? (snap ? 1 : clamp(this.st / meta.dur)) : clamp(meta.hit / meta.dur, 0.3, 0.6), meta);
    this.fade = Math.min(1, this.fade + dt / OWN.blendSec);
    blendPose(this.cur, this.from, this.base, this.fade * this.fade * (3 - 2 * this.fade));
    const P = copyPose(this.P, this.cur); let face = M.face, fw = face ? 0.8 : 0;
    const A = a.act; this.acting = null;
    if (A) {
      const an = moveFor(A.clip) || 'nod', am = MOVES[an];
      if (A.n !== this.actN) { this.actN = A.n; this.actT = 0; }
      this.actT += dt; const rate = A.rate || 1;
      let w = snap ? 1 : clamp(this.actT / OWN.actInSec);
      if (!(A.hold || A.loop)) w *= clamp((A.dur - A.t) / rate / OWN.actOutSec + 0.1);
      this.eval(an, this.act, clamp(A.t / Math.max(0.01, A.dur)), { dur: A.dur, hit: A.hit ?? A.dur * 0.45, loop: !!info(A.clip)?.loop }, A.n);
      this.actW = w; this.acting = an; this.actUp = !!am.up;
      if (am.face && w > 0.3) { face = am.face; fw = w; }
    } else this.actW = Math.max(0, this.actW - dt / OWN.actOutSec);
    if (this.actW > 0) { if (this.actUp) addPose(P, this.act, this.actW); else for (const k of KEYS) P[k] += (this.act[k] - P[k]) * this.actW; }

    const talking = !!a.line; this.talk = ease(this.talk, talking ? 1 : 0, 6);
    if (this.talk > 0.01 && !a.data?.still) { const g = this.talk * (0.5 + (a.line?.power ?? 0.5)); P.hp += (Math.sin(this.t * 5.3) * 0.5 + (a.mouth || 0)) * 0.1 * g; P.hy += Math.sin(this.t * 1.7) * 0.12 * g; P.hr += Math.sin(this.t * 1.1) * 0.1 * g; }

    const g = a.gazePoint ?? (Array.isArray(a.gaze) ? a.gaze : null); let ly = 0, lp = 0;
    if (g && head) {
      fig.root.updateMatrixWorld(); fig.root.worldToLocal(v1.set(g[0], g[1], g[2])).sub(head);
      ly = Math.atan2(v1.x, v1.z); lp = Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); if (Math.abs(ly) > 2.4) { ly *= 0.3; lp = 0; }
      ly = clamp(ly, -1.2, 1.2) * P.look; lp = clamp(lp, -0.7, 0.7) * P.look;
    }
    this.lookY = ease(this.lookY, ly, OWN.lookRate); this.lookP = ease(this.lookP, lp, OWN.lookRate);

    const F = this.face; for (const k in F) delete F[k];
    const own = a.face && a.face !== 'neutral';
    if (own) F[a.face] = a.faceW ?? 1;
    if (face && (!own || (A && !talking))) { if (own) F[a.face] *= 0.3; F[face] = Math.max(F[face] || 0, fw); }
    fig.setFace(F);
    let open = a.mouth || 0, vis = a.line?.viseme;
    if (talking && !vis) { vis = this.vis = guessViseme(a.line, this.vis); if (vis === 'rest') open *= 0.4; }
    fig.setMouth(open, vis || (open > 0.03 ? 'A' : 'rest'), a.line?.lips || null); fig.setGaze(g);
    this.jaw = ease(this.jaw, clamp(Math.max(open, P.jaw, face && /laugh|roar|shout|shock/.test(face) ? 0.5 : 0)), 20);
    this.fresh = false;
    return P;
  }
}

// ------------------------------------------------------------------ critters
class CritterAnimator extends Performer {
  constructor(fig) {
    super(fig); const C = this.C = fig.meta.critter; this.kind = C.kind; this.L = C.L; this.B = fig.bones;
    this.tail = (C.tail || []).map(n => this.B[n]); this.ph = 0; this.flap = 0; this.air = 0; this.move = 0; this.flick = 2;
  }
  rot(n, x, y, z) { const b = this.B[n]; if (b) b.quaternion.setFromEuler(e1.set(x, y, z, 'YXZ')); }
  update(dt, a, ctx) {
    const fig = this.fig, B = this.B, L = this.L, kind = this.kind, snap = this.fresh;
    const P = this.step(dt, a, fig.J.head || fig.J.body); dt = this.dt; const t = this.t, ease = this.ease;
    const vl = this.speed / L, moving = vl > 0.6;
    this.move = ease(this.move, moving ? 1 : 0, 10); const mw = this.move;
    const flyer = kind === 'bird' || kind === 'butterfly';
    const busy = AIRY.test(this.key) || (this.acting && AIRY.test(this.acting));
    const airborne = a.mode === 'fly' || (a.mode === 'walk' && a.grounded === false) || (kind === 'butterfly' && !/sleep|lie|knock|faint|flat/.test(this.key) && !a.data?.perch) || (kind === 'bird' && (vl > 12 || busy));
    this.air = ease(this.air, airborne ? 1 : 0, 10); const air = this.air;
    let x = P.x * L, y = P.y * L * 0.8, z = P.z * L, pitch = P.pitch, yaw = P.yaw, roll = P.roll;
    if (y < 0) y *= 0.4;
    let hp = P.np * 0.6 + P.hp + this.lookP, hy = P.ny * 0.7 + P.hy + this.lookY, hr = P.nr + P.hr;
    const br = Math.sin(t * 4) * 0.015 * P.breathe;
    let legA = 0, legB = 0, legC = 0, legD = 0;

    if (kind === 'bird' || kind === 'frog') {
      this.ph += dt * clamp(vl / 3, 1.5, kind === 'bird' ? 5 : OWN.hopHz) * mw;
      const u = this.ph % 1, h = Math.sin(u * Math.PI) * mw * (1 - air);
      y += h * L * (kind === 'bird' ? 0.4 : OWN.hopHeight); pitch += Math.cos(u * Math.PI) * 0.25 * mw * (1 - air);
      legA = legB = -0.5 * h; legC = legD = 1.1 * h;
      if (kind === 'bird') {
        pitch -= 0.35 * air; legC = legD = legC + 1.0 * air;
        if (!moving && !air && !a.data?.still) { const k = Math.floor(t * 1.3); hy += Math.sin(k * 12.9) * 0.6; hr += Math.sin(k * 7.1) * 0.25; }
        this.flap += dt * OWN.flapHz * TAU;
        const f = Math.sin(this.flap) * 0.9 + 0.2, open = clamp(air + P.fLy * 0.8 + P.wing);
        for (const [s, k] of [['L', 1], ['R', -1]]) {
          // folded along the flank, or spread and beating
          q1.setFromEuler(e1.set(1.3, 1.35 * k, -0.25 * k, 'YZX'));
          B['wing' + s].quaternion.setFromEuler(e1.set(0, 0, (air > 0.3 ? f : 0.3) * k, 'YZX')); B['wing' + s].quaternion.slerp(q1, 1 - open);
        }
        this.rot('tail', -P.tp * 0.3 + Math.sin(t * 3) * 0.05 + h * 0.3, P.ty * 0.4 + Math.sin(t * 12) * P.tw * 0.3, 0);
      } else {
        const cr = Math.max(0, Math.sin(t * 1.3)) ** 8 * 0.5 + this.jaw * 0.8 + Math.sin(t * 9) * 0.06;
        B.throat.scale.setScalar(1 + cr * 0.6);
      }
    } else if (kind === 'rat') {
      this.ph += dt * clamp(vl / 2, 3, OWN.scurryHz) * TAU * mw;
      const s = Math.sin(this.ph) * 0.7 * mw; legA = s; legB = -s; legC = -s; legD = s; y += Math.abs(Math.sin(this.ph)) * L * 0.1 * mw;
      hp += Math.sin(t * 23) * 0.03 * (1 - mw);
      this.tail.forEach((b, i) => b.quaternion.setFromEuler(e1.set(P.tp * 0.12, P.ty * 0.3 + Math.sin(t * (3 + mw * 8) - i) * (0.15 + P.tw * 0.3), 0)));
    } else if (kind === 'fish') {
      this.ph += dt * OWN.swimHz * TAU * (0.6 + mw * 1.5 + (busy ? 2 : 0));
      const amp = 0.2 + mw * 0.25 + P.tw * 0.3;
      this.tail.forEach((b, i) => b.quaternion.setFromEuler(e1.set(P.tp * 0.15, Math.sin(this.ph - i) * amp * (0.6 + i * 0.4) + P.ty * 0.3, 0)));
      yaw += Math.sin(this.ph + 1) * 0.08; y += Math.sin(t * 1.5) * L * 0.08;
      if (a.data?.flop) { roll += 1.4; y += Math.abs(Math.sin(t * 7)) * L * 0.6; }
      for (const [s, k] of [['L', 1], ['R', -1]]) this.rot('wing' + s, 0, Math.sin(t * 8) * 0.4 * k, 0);
    } else if (kind === 'butterfly') {
      this.flap += dt * OWN.butterflyHz * TAU * (0.3 + 0.7 * air);
      const f = 0.5 + Math.sin(this.flap) * 0.8 * (0.3 + 0.7 * air) + (1 - air) * 0.6;
      this.rot('wingL', 0, 0, f); this.rot('wingR', 0, 0, -f);
      y += (Math.sin(this.flap + 1) * 0.25 + Math.sin(t * 1.7) * 0.5) * L * air; x += Math.sin(t * 1.1) * L * 0.5 * air; pitch += 0.4 * air;
    }

    if (kind === 'snake') this.slither(P, dt, mw, hp, hy, hr, y);
    else {
      // rotate about the body centre
      B.body.quaternion.setFromEuler(e1.set(-pitch, yaw, roll, 'YXZ'));
      B.body.position.copy(fig.rest.body); B.body.position.x += x; B.body.position.y += y; B.body.position.z += z;
      const hk = kind === 'bird' || kind === 'rat' ? 1 : 0.4;
      this.rot('head', -clamp(hp, -0.8, 0.8) * hk, clamp(hy, -1.2, 1.2) * hk, hr * hk);
      this.rot('armL', legA - P.fLz - P.fLy, 0, P.fLx); this.rot('armR', legB - P.fRz - P.fRy, 0, -P.fRx);
      this.rot('legL', legC - P.bLz * 0.8, 0, P.bLx); this.rot('legR', legD - P.bRz * 0.8, 0, -P.bRx);
    }
    this.rot('jaw', this.jaw * OWN.jawRad, 0, 0);
    const sq = clamp(P.squash, -1, 2.5) * 0.1;
    fig.inner.scale.set(1 + sq * 0.6 + br, 1 - sq + br + P.puff * 0.1, 1 + sq * 0.4);
    const mo = (fig.motion ||= {}); mo.speed = this.speed; mo.clip = a.act?.clip || a.stance; mo.air = air > 0.5; mo.talk = this.talk;
  }
  slither(P, dt, mw, hp, hy, hr, y) {
    const B = this.B, T = this.tail, n = T.length, t = this.t, L = this.L;
    this.ph += dt * OWN.slitherHz * TAU * (0.15 + mw);
    const rear = clamp(0.55 + P.pitch * 0.8 + P.np * 0.5 - (P.y < -0.3 ? 0.5 : 0), 0, 1.3);
    this.rear = this.ease(this.rear ?? rear, rear, 6);
    const inf = this.fig.fx.get('inflate'), amp = (0.45 + mw * 0.15 + P.tw * 0.3) * (1 - clamp(inf) * 0.7);
    const coil = (1 - mw) * 0.22 * (1 - clamp(inf));
    // The body bone carries the front; segments trail behind it.
    B.body.position.copy(this.fig.rest.body); B.body.position.y += Math.max(0, y) * 0.5; B.body.position.z += P.z * L + P.reach * L * 0.5;
    B.body.quaternion.setFromEuler(e1.set(0, P.yaw + this.lookY * 0.5, clamp(P.roll, -1.5, 1.5) * 0.5, 'YXZ'));
    // lift the front of the body: tilt the leading segments and raise the root to keep the rest grounded
    let lift = 0, acc = 0; const R = this.rear, seg = this.C.seg;
    for (let i = 0; i < n; i++) {
      const want = i < 5 ? R * Math.sin((i / 5) * Math.PI) * 0.9 : 0, dp = want - acc; acc = want; lift += Math.sin(want) * seg;
      const w = Math.sin(this.ph - i * 0.9) * amp * (i < 2 ? 0.3 : 1) + (i > 3 ? coil : 0);
      T[i].quaternion.setFromEuler(e1.set(-dp, w + P.bend * 0.15, 0, 'YXZ'));
    }
    B.body.position.y += lift;
    this.rot('head', -clamp(hp, -0.6, 0.6), clamp(hy - this.lookY * 0.5, -1, 1), hr);
    this.flick -= dt; if (this.flick < -0.5) this.flick = 1 + this.rand() * 2.5;
    const out = this.flick < 0 || P.lick > 0.2 ? 1 : 0; this.tg = this.ease(this.tg || 0, out, 25);
    B.tongue.scale.setScalar(0.2 + this.tg * 0.8); this.rot('tongue', Math.sin(t * 40) * 0.2 * this.tg, 0, 0);
  }
}

// ------------------------------------------------------------------ Magic Mirror
const NOISE = `float mh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1,0)),f.x),mix(mh(i+vec2(0,1)),mh(i+vec2(1,1)),f.x),f.y);}
float mf(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*mn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

function glassMaterial(R, U, part, fig) {
  const u = fig.glassU = { uFx1: U.uFx1, uFx2: U.uFx2, uFx3: U.uFx3, uTime: sharedUniforms.uTime, uPic: { value: null }, uGlass: { value: new THREE.Vector4(0, 1, 1, 0) }, uFit: { value: new THREE.Vector2(1, 1) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.12, metalness: 0.6 }); mat.name = 'mirror_glass';
  return patch(R, mat, 'mirrorGlass1', u, sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define cPatched 1
uniform sampler2D uPic; uniform vec4 uGlass, uFx1, uFx2, uFx3; uniform vec2 uFit; uniform float uTime; varying vec2 vG;
${NOISE}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uFx2.w > 0.001 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uFx2.w) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec2 p = vG * 2.0 - 1.0; float r = length(p);
  vec2 q = p * 2.2 + vec2(0.0, -uTime * 0.12); float s = mf(q + mf(q * 1.3 + uTime * 0.08) * 1.5);
  vec3 smoke = vec3(0.16, 0.2, 0.24) * smoothstep(0.35, 0.95, s) * (1.0 - r * 0.7) * (0.5 + uGlass.w);
  vec3 col = smoke;
  if (uGlass.x > 0.001) {
    vec2 uv = (vG - 0.5) * uFit + 0.5; if (uGlass.z < 0.0) uv.y = 1.0 - uv.y;
    uv += (1.0 - uGlass.x) * 0.08 * vec2(s - 0.5, mf(q + 3.0) - 0.5);
    float m = smoothstep(0.0, 0.25, uGlass.x * 1.5 - s * 0.5 - r * 0.2 + 0.2 * uGlass.x);
    col = mix(smoke, texture2D(uPic, uv).rgb * uGlass.y * (1.0 - 0.35 * smoothstep(0.7, 1.0, r)), m);
  }
  totalEmissiveRadiance += (col + vec3(1.0, 0.8, 0.4) * uFx2.y * 0.6 + vec3(uFx1.w)) * (1.0 - uFx3.x); }`);
  });
}

function ghostMaterial(R, U, part, fig) {
  const u = fig.ghostU = { uFx1: U.uFx1, uFx2: U.uFx2, uFx3: U.uFx3, uTime: sharedUniforms.uTime, uGhost: { value: new THREE.Vector4(1, 1, 0, 0) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, metalness: 0 }); mat.name = 'mirror_face';
  return patch(R, mat, 'mirrorFace1', u, sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cCol; attribute vec4 cSurf; varying vec4 vG; varying vec3 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = vec4(cCol.r, cCol.a, cSurf.z / 255.0, 0.0); vP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define cPatched 1
uniform vec4 uGhost, uFx1, uFx2, uFx3; uniform float uTime; varying vec4 vG; varying vec3 vP;
${NOISE}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 N = normalize(vNormal), V = normalize(vViewPosition);
  float key = max(dot(N, normalize(vec3(-0.45, 0.6, 0.65))), 0.0), fill = max(dot(N, normalize(vec3(0.6, -0.2, 0.5))), 0.0);
  float s = mf(vP.xy * 5.0 + vec2(0.0, -uTime * 0.3));
  float edge = 1.0 - smoothstep(0.15, 1.0, vG.z + (s - 0.5) * 0.5);
  edge *= smoothstep(0.0, 0.45, dot(N, V) + 0.1);
  float vis = smoothstep(0.0, 0.3, uGhost.x * 1.4 - s * 0.4 - uFx2.w);
  float l = (0.06 + key * 0.95 + fill * 0.15) * vG.x * mix(0.4, 1.0, vG.y);
  totalEmissiveRadiance += vec3(0.86, 0.92, 1.0) * l * edge * vis * uGhost.y * (1.0 - uFx3.x) + vec3(uFx1.w) * edge; }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0; reflectedLight.directDiffuse *= 0.0; reflectedLight.indirectDiffuse *= 0.0;');
  });
}

// Pictures scenes can ask for through actor.data.picture.
function paintPicture(kind) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 512; const c = cv.getContext('2d'), r = random(hash(String(kind)));
  const L = { cinderella: ['#f0d060', '#6aa0e8', '#7a6ad0', '1'], snowwhite: ['#1a1a24', '#e8c030', '#d87a98', '2'], fiona: ['#c0481c', '#3a7a3a', '#e8703a', '3'] };
  const bg = L[kind]?.[2] || '#6a5ac8'; const gr = c.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, bg); gr.addColorStop(1, '#f0c0d0'); c.fillStyle = gr; c.fillRect(0, 0, 384, 512);
  for (let i = 0; i < 22; i++) { const x = r() * 384, y = r() * 512; c.fillStyle = ['#ffd0e0', '#fff0a0', '#c0f0ff'][i % 3]; for (let j = 0; j < 6; j++) { c.beginPath(); c.ellipse(x + Math.cos(j * 1.05) * 13, y + Math.sin(j * 1.05) * 13, 11, 7, j * 1.05, 0, 7); c.fill(); } }
  const lady = (k, x, y, s) => {
    const [hair, gown] = L[k]; c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 4; c.strokeStyle = '#2a1a20';
    const f = (col, fn) => { c.beginPath(); fn(); c.fillStyle = col; c.fill(); c.stroke(); };
    if (k === 'fiona') { c.fillStyle = '#5a6a8a'; c.fillRect(70, -170, 60, 260); c.beginPath(); c.moveTo(60, -170); c.lineTo(100, -250); c.lineTo(140, -170); c.fill(); }
    f(hair, () => c.ellipse(0, -150, 54, 64, 0, 0, 7));
    if (k === 'fiona') f(hair, () => c.ellipse(40, -90, 12, 60, -0.2, 0, 7));
    f(gown, () => { c.moveTo(-30, -100); c.lineTo(30, -100); c.quadraticCurveTo(60, 0, 100, 90); c.lineTo(-100, 90); c.quadraticCurveTo(-60, 0, -30, -100); });
    if (k === 'snowwhite') f('#b02030', () => { c.moveTo(-30, -100); c.lineTo(30, -100); c.lineTo(40, -50); c.lineTo(-40, -50); c.closePath(); });
    f('#f4d0b0', () => c.ellipse(0, -145, 38, 46, 0, 0, 7)); f(hair, () => { c.ellipse(0, -178, 44, 24, 0, Math.PI, 0); c.closePath(); });
    c.fillStyle = '#2a1a20'; for (const e of [-14, 14]) { c.beginPath(); c.arc(e, -146, 5, 0, 7); c.fill(); }
    c.strokeStyle = '#b02030'; c.beginPath(); c.arc(0, -132, 12, 0.3, 2.8); c.stroke(); c.strokeStyle = '#2a1a20';
    f('#f0c040', () => { c.moveTo(-24, -196); c.lineTo(-26, -222); c.lineTo(-12, -208); c.lineTo(0, -228); c.lineTo(12, -208); c.lineTo(26, -222); c.lineTo(24, -196); c.closePath(); });
    c.restore();
  };
  if (L[kind]) { lady(kind, 192, 390, 1.4); c.fillStyle = '#fff'; c.strokeStyle = '#402060'; c.lineWidth = 8; c.font = 'bold 80px Georgia'; c.textAlign = 'center'; c.strokeText(L[kind][3], 110, 150); c.fillText(L[kind][3], 110, 150); }
  else Object.keys(L).forEach((k, i) => { c.fillStyle = '#222'; c.fillRect(30 + i * 110, 160, 104, 200); lady(k, 82 + i * 110, 320, 0.5); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const pictures = {};
export const PICTURES = ['bachelorettes', 'cinderella', 'snowwhite', 'fiona'];

class MirrorAnimator extends Performer {
  constructor(fig) { super(fig); this.pic = null; this.mix = 0; this.vis2 = 1; this.key2 = null; this.own = null; }
  // src: THREE.Texture, WebGLRenderTarget, canvas/image, asset path, a PICTURES name, or null.
  show(src, o = {}) {
    this.opts = o; const tok = this.tok = {};
    const set = tex => {
      if (tok !== this.tok) return;
      if (!tex) { this.want = 0; return; }
      this.pic = tex; this.want = 1; this.fig.glassU.uPic.value = tex;
      const im = tex.image, asp = im?.width && im?.height ? im.width / im.height : 0.75, g = this.fig.meta.glass, ga = g[0] / g[1];
      const k = o.fit === 'stretch' ? 1 : asp / ga;
      this.fig.glassU.uFit.value.set(k > 1 ? 1 / k : 1, k > 1 ? 1 : k);
      this.fig.glassU.uGlass.value.y = o.bright ?? 1; this.fig.glassU.uGlass.value.z = o.flipY ? -1 : 1;
    };
    if (!src) return set(null);
    if (src.isWebGLRenderTarget || src.isRenderTarget) return set(src.texture);
    if (src.isTexture) return set(src);
    if (typeof src === 'string') {
      if (PICTURES.includes(src)) return set(pictures[src] ||= paintPicture(src));
      this.fig.R.assets.texture?.(src, { srgb: true })?.then?.(set, () => set(null)); return;
    }
    this.own?.dispose(); this.own = new THREE.CanvasTexture(src); this.own.colorSpace = THREE.SRGBColorSpace; set(this.own);
  }
  update(dt, a) {
    const fig = this.fig, snap = this.fresh, P = this.step(dt, a, fig.J.head); dt = this.dt; const t = this.t, d = a.data || {};
    if ((d.picture || null) !== this.key2) { this.key2 = d.picture || null; this.show(this.key2, { keepFace: d.keepFace }); }
    this.mix = snap ? (this.want || 0) : follow(this.mix, this.want || 0, OWN.mirrorFadeRate, dt);
    const faceGoal = d.hideFace ? 0 : this.want && !this.opts?.keepFace ? 0 : 1;
    this.vis2 = snap ? faceGoal : follow(this.vis2, faceGoal, OWN.mirrorFadeRate, dt);
    fig.glassU.uGlass.value.x = this.mix; fig.glassU.uGlass.value.w = this.talk * 0.6 + (1 - Math.abs(this.vis2 * 2 - 1));
    fig.ghostU.uGhost.value.x = this.vis2;
    const h = fig.bones.head, m = OWN.mirrorLookMax;
    const yaw = clamp(this.lookY * 0.6 + (P.ny + P.hy) * 0.5 + P.yaw * 0.1, -m, m), pitch = clamp(this.lookP * 0.5 + (P.np + P.hp) * 0.5 + P.pitch * 0.2, -m, m);
    h.quaternion.setFromEuler(e1.set(-pitch, yaw, clamp((P.nr + P.hr) * 0.6 + P.roll * 0.15, -m, m), 'YXZ'));
    h.position.copy(fig.rest.head);
    h.position.x += clamp(P.x, -0.5, 0.5) * 0.12; h.position.y += Math.sin(t * 1.3) * OWN.mirrorFloatM + clamp(P.y, -0.7, 0.7) * 0.1; h.position.z += clamp(P.z + P.reach * 0.3, -0.5, 0.7) * 0.1;
    h.scale.setScalar(1 + P.puff * 0.08 - P.squash * 0.03);
    for (const me of fig.meshes) if (me.userData.part.kind === 'ghost') me.visible = this.vis2 > 0.01;
    fig.bones.frame.rotation.z = /hit|knock|launch|shake|tantrum|startle/.test(this.acting || '') ? Math.sin(t * 30) * 0.02 * this.actW : 0;
  }
}

export function mirrorDef() {
  return { model: 'assets/folk/mirror.glb', materials: { glass: glassMaterial, ghost: ghostMaterial }, setup(fig) {
    const an = fig.animator = new MirrorAnimator(fig);
    fig.animate = (dt, a, ctx) => an.update(dt, a, ctx); fig.onTeleport = () => an.reset(); fig.onDispose = () => an.own?.dispose();
    fig.show = (src, o) => an.show(src, o); fig.glass = fig.socket('glass');
    if (fig.pendingShow) { an.show(...fig.pendingShow); fig.pendingShow = null; }
  } };
}

const WINGS = ['#e88a20', '#3a8ae0', '#e8d040', '#d84a6a', '#f0f0e8'];
export function critterDef(id, look, o = {}) {
  const def = { model: id === 'bird' ? 'assets/folk/bird.glb' : `assets/folk/critter_${look}.glb`, setup(fig) {
    const an = fig.animator = new CritterAnimator(fig);
    fig.animate = (dt, a, ctx) => an.update(dt, a, ctx); fig.onTeleport = () => an.reset();
  } };
  if (look === 'butterfly') def.pal = { 3: WINGS[hash(String(o.seed ?? 0)) % WINGS.length] };
  return def;
}
