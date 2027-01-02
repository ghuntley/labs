// The scrambler: skinned body, living skin and the figure the View drives.
import * as THREE from '../three.js';
import { pack, tex } from '../assets.js';
import { decodeMesh, geometry } from '../core/geo.js';
import { bind } from '../core/lighting.js';
import { hub } from '../core/hub.js';
import { patch, U } from '../materials.js';
import { look } from '../actors.js';
import { clamp, damp, lerp, smooth } from '../../util.js';
import { Motion } from './motion.js';
import { BEAST as T } from './tuning.js';

export const live = new Set();
// The passages the creatures may hold on to: { wall(x,y,z,dx,dy,dz) } or null.
export const ground = { net: null };

export async function loadScrambler() {
  const max = hub.level >= 3 ? 2048 : 1024, o = { repeat: false, max };
  const [pk, a, n, m] = await Promise.all([pack('alien/scrambler.bin'), tex('alien/scr_a.webp', o), tex('alien/scr_n.webp', { ...o, srgb: false }), tex('alien/scr_m.webp', { ...o, srgb: false })]);
  const lods = [0, 1, 2].map(l => {
    const g = geometry(pk, decodeMesh(pk, `lod${l}`).desc); g.clearGroups();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
    return g;
  });
  return { pk, a, n, m, lods, height: 1.4, rig: 'scrambler' };
}

const VH = `
attribute vec4 mask; varying vec4 vK; varying vec3 vRest; uniform vec4 uBody;`;
const VB = `
vK = mask; vRest = position;
{ // pneumatic bladders fill and empty; older bodies are plumper
  float wave = sin(uBody.z - mask.x*9. + position.x*3.) ;
  transformed += objectNormal * (mask.w*uBody.x + mask.z*(uBody.y + wave*uBody.w)); }`;
const FH = `
varying vec4 vK; varying vec3 vRest;
uniform sampler2D tM; uniform vec4 uFx, uFx2, uSkin; uniform vec3 uRim, uFill, uTint, uAura, uInk, uInk2;
`;
// uSkin: x ripple phase, y strength, z life, w mode
const COLOR = `
vec4 km = texture2D(tM, vMapUv);
float nz = texture2D(uNoise, vRest.xy*1.7 + vRest.z).r;
if (uFx2.y > 0. && nz*.8 + vK.x*.3 < uFx2.y*1.15 - .05) discard;
float rr = length(vRest.xy), an = atan(vRest.y, vRest.x + 1e-5);
vec3 alb = diffuseColor.rgb * uTint;
float lum = dot(alb, vec3(.3,.59,.11));
// chromatophores: bands that run out along the arms, a slow spiral, and passing clouds
float pn = texture2D(uNoise, vRest.xy*.9 + vec2(uSkin.x*.03, 0.)).g;
float band = sin(rr*16. - uSkin.x*6.283 + pn*5. + sin(an*9.)*1.2);
float spiral = sin(an*3. + rr*9. - uSkin.x*4.);
float cloud = texture2D(uNoise, vec2(an*.477 + rr*.3, rr*.6 - uSkin.x*.12)).b;
float pat = mix(smoothstep(.1, .7, band), smoothstep(.2, .8, spiral*.6 + band*.6), uSkin.w);
pat = clamp(pat*(.45 + cloud) + smoothstep(.62, .8, cloud)*.6, 0., 1.) * km.g * uSkin.y * uSkin.z;
alb = mix(alb, uInk*(.35 + lum*2.2), pat*.85);
float edge = smoothstep(.0, .25, pat)*smoothstep(.6, .3, pat);
alb = mix(alb, uInk2*(.4 + lum*2.), edge*.5);
alb = mix(vec3(lum)*vec3(.9,.86,.84)*.8, alb, .35 + .65*uSkin.z);   // colour drains in death
if (uFx.y > 0.) { float fib = texture2D(uNoise, vec2(an*3., rr*2.)).g; alb = mix(alb, mix(vec3(.25,.03,.03), vec3(.55,.14,.12), fib), uFx.y); }
diffuseColor.rgb = alb;`;
const ROUGH = `
vec3 nT = texture2D(normalMap, vNormalMapUv).xyz;
float roughnessFactor = clamp(nT.b*roughness + (1.-uSkin.z)*.25 - pat*.08, .06, 1.);`;
const METAL = `float metalnessFactor = km.b*.55*metalness;`;
const PRE = `
gMicro = mix(1., km.r, .6);
gScatter = vec3(1., .45, .35); gWrap = .25 + vK.z*.35; gThrough = .15 + vK.z*.7 + smoothstep(.6, 1., vK.x)*.3; gScatterN = normalize(mix(nonPerturbedNormal, normal, .5));`;
const LIGHT = `
reflectedLight.indirectDiffuse *= km.r; reflectedLight.indirectSpecular *= km.r*km.r;`;
const OUT = `{
  vec3 V = normalize(vViewPosition); float nv = saturate(dot(normal, V));
  float ao = km.r;
  outgoingLight += diffuseColor.rgb*uFill*(.35 + .65*nv)*ao;
  vec3 rn = nonPerturbedNormal; float fr = pow(1. - saturate(dot(rn, V)), 3.);
  vec3 back = normalize(vec3(uSunV.x*.8 + (uSunV.x < 0. ? -.3 : .3), .55, -.75));
  outgoingLight += uRim*fr*(.25 + 1.1*saturate(dot(rn, back)*.8 + .35))*(.4 + .6*ao)*mix(vec3(1.), diffuseColor.rgb*2.5 + .2, .4)*.8;
  // the faint oily sheen of the cuticle
  vec3 irid = .5 + .5*cos(6.283*(nv*1.2 + pn + vec3(0., .33, .67)));
  outgoingLight += irid*pow(1. - nv, 3.)*.05*ao*(1. - vK.z)*(.3 + lum*3.);
  outgoingLight += uInk2*edge*uFx2.w*.25;
  if (uFx.y > 0.) outgoingLight += vec3(.5,.06,.05)*uFx.y*(.15 + .8*pow(1. - nv, 2.));
  float fn = 1. - saturate(dot(rn, V));
  outgoingLight += uAura*uFx.z*(.08 + 1.6*fn*fn)*(.5 + pat*.8 + nz*.4);
  if (uFx.x > 0.) {
    float sl = .8 + .2*sin(vRest.y*300. - uFx.w*6.), sw = smoothstep(.9, 1., fract(rr*.8 - uFx.w*.4));
    outgoingLight = mix(outgoingLight, uAura*(.05 + 1.4*pow(1. - nv, 2.) + lum*2.2 + pat*.35 + sw*.4)*sl, uFx.x);
  }
  if (uFx2.y > 0.) outgoingLight += uAura*3.*(1. - smoothstep(0., .1, nz*.8 + vK.x*.3 - (uFx2.y*1.15 - .05)));
  outgoingLight += vec3(1., .9, .8)*uFx2.x;
  if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = vec3(0.);
}`;

function skinMaterial(def, u) {
  const m = new THREE.MeshStandardMaterial({ map: def.a, normalMap: def.n, roughness: 1, metalness: 1 });
  return patch(m, 'alien-scr', { uniforms: { ...u, tM: { value: def.m }, uRim: look.rim, uFill: look.fill }, vhead: VH, vbegin: VB, fhead: FH,
    color: COLOR, roughAll: ROUGH, metal: METAL, scatter: true, pre: PRE, light: LIGHT, out: OUT, rim: false, alpha: true });
}

const Z = new THREE.Vector3(0, 0, 1), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const INKS = [[0x1a1214, 0xc8b8a0], [0x3a0f10, 0xd8c0a0], [0x10181c, 0xb0b8b0], [0x2a1a10, 0xe0c8a8]];

export class Scrambler {
  constructor(def, o = {}) {
    this.def = def; this.o = o; this.scale = o.scale || 1; this.height = def.height * this.scale; this.eyeH = 0;
    this.noBlob = true; this.init = false; this.lod = -1;
    const r = this.rand = o.seed !== undefined ? hub.rng(Math.floor(o.seed * 1e4) + 1) : Math.random;
    const ink = INKS[Math.floor(r() * INKS.length)];
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uSkin: { value: new THREE.Vector4(0, 0.8, 1, r()) },
      uBody: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) },
      uInk: { value: new THREE.Color(ink[0]) }, uInk2: { value: new THREE.Color(ink[1]) } };
    this.plump = (r() - 0.3) * 0.8;
    const { parents, arms, perArm } = def.pk, J = def.pk.v.joints;
    this.bones = parents.map(() => new THREE.Bone());
    this.bones.forEach((b, i) => { const p = parents[i]; b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2])); if (p >= 0) this.bones[p].add(b); });
    this.axes = Array.from({ length: arms }, (_, i) => { const j = 1 + i * perArm; return new THREE.Vector3(J[j * 3], J[j * 3 + 1], 0).normalize().cross(Z); });
    this.mat = skinMaterial(def, this.u);
    this.lamp = o.ghost ? null : bind(this.mat, { mode: 'object', kind: 'creature' });
    this.mesh = new THREE.SkinnedMesh(def.lods[0], this.mat);
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
    this.mesh.castShadow = !o.ghost && o.shadow !== false; this.mesh.receiveShadow = hub.level >= 3;
    this.pivot = new THREE.Group(); this.pivot.add(this.mesh); this.mesh.scale.setScalar(this.scale);
    this.root = new THREE.Group(); this.root.add(this.pivot);
    this.mo = new Motion(arms, perArm, r);
    this.foe = o.aura === 0xff4030 && o.shadow === false; this.haunt = o.aura === 0x000000;
    this.wallW = 0; this.wallN = new THREE.Vector3(0, 1, 0); this.wallP = new THREE.Vector3(); this.side = (r() - 0.5) * 2.4; this.seekT = 0; this.hasWall = false;
    this.last = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.orient = new THREE.Quaternion(); this.st = {};
    this.known = false;
    live.add(this);
  }
  set ghost(v) { this.u.uFx.value.x = v; }
  set meat(v) { this.u.uFx.value.y = v; }
  set hit(v) { if (v > 0.5 && this.u.uFx2.value.x <= 0.5) this.mo.act('stagger'); this.u.uFx2.value.x = v * (0.3 + 0.7 * (hub.comfort.flash ?? 1)); }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  setAura(c) { this.u.uAura.value.set(c); }
  setLight(s) { this.lamp?.set(s); }
  act(c) { this.mo.act(c); }
  headPos(out) { return this.bones[0].getWorldPosition(out); }

  identify() {
    this.known = true;
    if (this.id === 'clench') { this.mo.temper = 'clench'; this.plump = 1; this.u.uInk.value.set(0x2a1210); }
    if (this.id === 'stretch') { this.mo.temper = 'stretch'; this.plump = -0.25; this.u.uInk.value.set(0x141a20); this.u.uSkin.value.w = 1; }
    if (this.id === 'sc') this.plump = 0.3;
  }

  // Finds a wall to hold beside the line of travel.
  seek(P, fwd) {
    const G = ground.net; if (!G) { this.hasWall = false; return; }
    let best = null;
    const sx = fwd.z, sz = -fwd.x;
    for (const da of [0, 0.5, -0.5, 1.1, -1.1]) {
      const a = this.side + da, dx = sx * Math.sin(a), dy = -Math.cos(a), dz = sz * Math.sin(a);
      const h = G.wall(P.x, P.y, P.z, dx, dy, dz);
      if (h.t < T.wallReachM) { best = { h, dx, dy, dz }; this.side = a; break; }
    }
    this.hasWall = !!best;
    if (best) { this.wallN.set(-best.dx, -best.dy, -best.dz); this.wallD = best.h.t; }
  }

  pickLod(d) {
    const k = d / this.scale, bias = hub.level >= 3 ? 0 : hub.level === 2 ? 0.6 : 1;
    let l = k > T.lod2M ? 2 : k > T.lod1M * (1 - bias * 0.4) ? 1 : 0;
    if (hub.level <= 1) l = Math.max(l, 1);
    if (this.swarm && hub.level < 4) l = Math.max(l, hub.level >= 3 ? 1 : 2);
    if (this.o.ghost && hub.level < 3) l = Math.max(l, 1);
    if (l !== this.lod) { this.lod = l; this.mesh.geometry = this.def.lods[l]; }
  }

  update(dt, s) {
    if (!this.known) this.identify();
    const mo = this.mo, fresh = !this.init, cam = hub.R?.cam;
    if (fresh) { mo.snap(); this.vel.set(0, 0, 0); this.seekT = 0; }
    this.root.updateWorldMatrix(true, false);
    const P = _p.setFromMatrixPosition(this.root.matrixWorld);
    const ws = _v.setFromMatrixScale(this.root.matrixWorld).x * this.scale;
    const dist = cam ? cam.position.distanceTo(P) : 5;
    this.pickLod(dist / Math.max(ws, 1e-3) * this.scale);
    if (!fresh && dt > 0) { _w.subVectors(P, this.last).divideScalar(dt); if (_w.length() < 40) this.vel.lerp(_w, 1 - Math.exp(-10 * dt)); }
    this.last.copy(P);

    const swarm = hub.view?.swarm?.find?.(e => e.f === this); this.swarm = !!swarm;
    let speed = (s.speed || 0) / this.scale;
    const st = this.st; st.pose = s.pose; st.rage = s.rage || 0; st.cling = false; st.wall = 0; st.dirX = st.dirY = 0;
    const G = ground.net, alive = s.pose !== 'dead' && s.pose !== 'curl';
    let want = 0; const off = _w.set(0, 0, 0);
    this.root.getWorldQuaternion(_q2).invert();

    if (G && swarm) {
      // the swarm pours over the walls of the chamber
      const n = swarm.n; _v.set(P.x - n.x, (P.y - n.y) * 1.3, P.z - n.z).normalize();
      const h = G.wall(n.x, n.y, n.z, _v.x, _v.y, _v.z), t = Math.min(h.t, n.r * 1.25);
      this.wallN.copy(_v).negate();
      off.set(n.x + _v.x * t, n.y + _v.y * t, n.z + _v.z * t).addScaledVector(this.wallN, T.wallGapM * this.scale).sub(P);
      want = 1; st.cling = true; speed = Math.abs(swarm.w) * t / this.scale;
      this.vel.set(-Math.sin(swarm.a), 0, Math.cos(swarm.a)).multiplyScalar(Math.sign(swarm.w));
    } else if (G && !this.haunt && !this.o.ghost && alive && (s.id || s.foe)) {
      const moving = speed > T.crawlFromMps;
      if (moving || this.wallW > 0.01) {
        const yaw = Math.atan2(this.root.matrixWorld.elements[8], this.root.matrixWorld.elements[10]);
        this.seekT -= dt;
        if (moving && (this.seekT <= 0 || fresh)) { this.seekT = 0.1; this.seek(_v.set(0, 0, 1), _v.set(Math.sin(yaw), 0, Math.cos(yaw))); }
        if (this.hasWall) {
          const lim = s.foe ? 0.5 : T.wallMaxShiftM;
          const shift = clamp(this.wallD - T.wallGapM * this.scale, 0, lim);
          off.copy(this.wallN).multiplyScalar(-shift);
          want = moving ? (s.foe ? (dist > 4 ? 0.6 : 0) : 1) : 0;
        }
      }
    }
    if (this.force) { want = 1; st.cling = true; this.wallN.copy(this.force.n); off.copy(this.force.off); if (this.force.v) this.vel.copy(this.force.v); speed = this.force.speed ?? speed; }
    this.wallW = fresh ? want : damp(this.wallW, want, T.wallBlendPerS, dt);
    if (want > 0 || fresh) { if (fresh || swarm) this.wallP.copy(off); else this.wallP.lerp(off, 1 - Math.exp(-8 * dt)); }
    st.wall = this.wallW; st.speed = speed;

    // hunters strike when close
    if (s.foe && dist < T.lungeRangeM && mo.cool <= 0 && mo.lunge < 0) mo.act('lunge');

    // orientation in the root's frame
    const t = mo.t;
    const face = _q.setFromEuler(_e.set(-1.15 * mo.w.swim + Math.sin(t * 0.7) * 0.14 * (1 - mo.w.dead), Math.sin(t * 0.5) * 0.18 * (1 - mo.w.dead), mo.spin, 'YXZ'));
    if (this.wallW > 0.001) {
      const n = _v.copy(this.wallN).applyQuaternion(_q2).normalize();
      const wq = new THREE.Quaternion().setFromUnitVectors(Z, n).multiply(new THREE.Quaternion().setFromAxisAngle(Z, mo.spin));
      if (fresh) this.orient.copy(wq); else this.orient.slerp(wq, 1 - Math.exp(-6 * dt));
      face.slerp(this.orient, smooth(this.wallW));
      const v = this.vel.clone().applyQuaternion(_q2).applyQuaternion(face.clone().invert());
      st.dirX = v.x; st.dirY = v.y;
    } else this.orient.copy(face);
    this.pivot.quaternion.copy(face);
    mo.update(dt, st);

    const k = smooth(this.wallW);
    this.pivot.position.copy(this.wallP).multiplyScalar(k).applyQuaternion(_q2);
    this.pivot.position.y += Math.sin(t * 1.1) * 0.04 * this.scale * (1 - k);
    this.pivot.position.addScaledVector(_v.set(0, 0, 1).applyQuaternion(face), mo.push * this.scale * (s.foe || this.foe ? 1 : 0.5));

    const J = mo.J;
    for (let i = 0; i < mo.A; i++) for (let j = 0; j < J; j++) {
      const q = i * J + j, b = this.bones[1 + q];
      b.quaternion.setFromAxisAngle(Z, mo.sway[q]).multiply(_q.setFromAxisAngle(this.axes[i], mo.bend[q]));
    }
    const u = this.u, life = 1 - mo.w.dead;
    u.uFx.value.w = t;
    u.uSkin.value.x = mo.ripple; u.uSkin.value.y = 0.55 + 0.45 * Math.max(mo.w.rage, mo.L.strike, mo.w.crawl * 0.5); u.uSkin.value.z = life;
    u.uFx2.value.w = (0.15 + mo.w.rage * 0.6 + mo.L.strike + u.uFx2.value.z) * life;
    u.uBody.value.set(this.plump * T.plumpM - mo.w.dead * 0.012, mo.breath * T.breathM, mo.phase, 0.004 * life);
    this.mesh.boundingSphere.center.set(0, 0, 0);
    this.init = true;
  }

  dispose() { live.delete(this); this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
