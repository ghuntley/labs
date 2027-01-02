// Dragon breath: particles around a shader-driven volume. The transformation vortex is in magic.js.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../gfx/shared.js';
import { v, vd, set, glow, smoke, fire, spark, ember, real, STRETCH } from './kit.js';
import { TUNE } from './tune.js';
import { FIRE_GLSL, CLEAR_GLSL } from './shared.js';

const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const HEAD = NOISE_GLSL + UNIFORMS_GLSL + FOG_GLSL;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const RAMP = FIRE_GLSL;

// ---------------------------------------------------------------- dragon breath
let tubeGeo = null;
function tube() {
  if (tubeGeo) return tubeGeo;
  const g = new THREE.CylinderGeometry(1, 1, 1, 20, 16, true).rotateX(Math.PI / 2).translate(0, 0, .5);
  return (tubeGeo = g);
}
function jetMesh(R, P) {
  const uni = { ...U, uClear: P.uni.uClear, uClear2: P.uni.uClear2, uJ: { value: new THREE.Vector4(10, .4, 2, 1) }, uK: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const m = new THREE.ShaderMaterial({
    ...blend, uniforms: uni,
    vertexShader: `${HEAD}
      uniform vec4 uJ; varying vec3 vW; varying vec3 vN; varying vec3 vQ;
      void main(){
        float t = position.z; vec2 c = position.xy;
        float r = mix(uJ.y, uJ.z, pow(t, .8));
        float a = atan(c.y, c.x);
        float n = textureLod(gNoise, vec2(a * .159 + .5, t * uJ.x * .04 - gSun.w * .9), 0.).r;
        r *= .75 + n * .6;
        vec3 p = vec3(c * r, t * uJ.x);
        vQ = vec3(c, t);
        vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * vec3(c, -(uJ.z - uJ.y) / uJ.x));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${HEAD}${RAMP}${CLEAR_GLSL}
      uniform vec4 uJ, uK; varying vec3 vW; varying vec3 vN; varying vec3 vQ;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float face = abs(dot(normalize(vN), V));
        float a = atan(vQ.y, vQ.x) * .15915;
        float z = vQ.z * uJ.x;
        vec2 q = vec2(a * 2., z * .06 - gSun.w * 1.5);
        float n1 = textureLod(gNoise, q, 0.).r, n2 = textureLod(gNoise, q * vec2(1.5, 2.) + n1 * .3 - vec2(0., gSun.w * .6), 0.).g;
        float fil = 1. - abs(n2 * 2. - 1.);
        float body = smoothstep(.15, .9, face + (n1 - .5) * .8);
        float ends = smoothstep(0., .04, vQ.z) * smoothstep(1., .8, vQ.z + (n1 - .5) * .2);
        float al = body * ends * uJ.w * smoothstep(.25, .6, n1 * .6 + n2 * .6 + .1) * clearAt(vW);
        float h = .35 + face * .35 + fil * fil * .45 - vQ.z * .25;
        vec3 c = fireRamp(h) * uK.x;
        vec4 f = gFogAt(cameraPosition, vW);
        gl_FragColor = vec4(c * al * (1. - f.a), al * .35);${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(tube(), m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.noGi = true; mesh.userData.reactive = true; mesh.visible = false;
  return mesh;
}

// Radius of the jet where it lands. Long throws stay a stream rather than a wall of fire.
export const jetWidth = (len, s = 1) => Math.min(TUNE.dragonWidthM, .3 + len * TUNE.dragonSpread * .6) * Math.sqrt(s);

export const DRAGON_FIRE = {
  rate: 0, far: 500, fire: true, clear: true, solo: true, light: ['#ff7a20', TUNE.lightDragon, 24, 0], fade: .2, prio: 4, halo: .1,
  start(K, E) {
    E.acc = 0; E.scorchT = 0; E.reach = E.o.instant ? 1e3 : 0; E.hz = E.F.hazeHandle(3);
    if (K.R.q.level >= 1) { E.vol = jetMesh(K.R, K.P); E.F.root.add(E.vol); }
  },
  tick(K, E, dt) { jet(K, E, dt); },
  stop(K, E) { E.hz?.remove(); if (E.vol) { E.vol.removeFromParent(); E.vol.material.dispose(); } },
};

function jet(K, E, dt) {
  let d = E.dir, L = E.o.range || TUNE.dragonRangeM * E.s;
  if (E.to) { const t = [E.to[0] - E.x, E.to[1] - E.y, E.to[2] - E.z]; L = Math.hypot(...t) || 1; d = t.map(c => c / L); }
  d ||= [0, -.2, .98];
  const o = [E.x, E.y, E.z], hit = E.F.cast(o, d, L + (E.to ? 1.5 : 0));
  const len = Math.max(.5, hit ? hit.t : L), s = E.s, ks = Math.sqrt(s);
  // short breaths still arrive promptly
  const sp = (E.o.speed || Math.max(TUNE.dragonSpeedMps, len / .4)) * Math.max(.6, ks), T = len / sp;
  E.reach = Math.min(len, E.reach + sp * dt);
  const end = [E.x + d[0] * E.reach, E.y + d[1] * E.reach, E.z + d[2] * E.reach];
  const W = jetWidth(len, s), mouth = TUNE.dragonMouthM * s, R = TUNE.dragonSplashM * ks;
  E.end = [E.x + d[0] * len, E.y + d[1] * len, E.z + d[2] * len];
  if (E.lamp) E.lamp.position.set(E.x + d[0] * E.reach * .8, E.y + d[1] * E.reach * .8 + 2, E.z + d[2] * E.reach * .8);
  E.hz?.set([end[0], end[1] + W, end[2]], W * 2 + .5);
  if (E.vol) {
    E.vol.visible = E.reach > .3 && E.k > .02; E.vol.position.set(E.x, E.y, E.z); E.vol.lookAt(end[0], end[1], end[2]);
    const u = E.vol.material.uniforms; u.uJ.value.set(Math.max(.3, E.reach), mouth, W * (.4 + .6 * E.reach / len) * .7, E.k * .6); u.uK.value.set(TUNE.fireGlow * E.F.expo(), 0, 0, 0);
  }
  const stops = !!(hit || E.to), landed = stops && E.reach >= len - .01;
  const gy = hit ? hit.pos[1] : E.to ? E.F.ground(E.to[0], E.to[1], E.to[2]) : -1e4;
  const ground = hit ? Math.abs(E.F.ground(hit.pos[0], hit.pos[1] + .2, hit.pos[2]) - hit.pos[1]) < .6 : !!E.to && Math.abs(gy - E.to[1]) < .6;
  const q = Math.max(.35, K.q), fat = 1 / Math.sqrt(Math.min(1, q));
  E.acc += dt * TUNE.dragonRate * q * (E.dying ? 0 : E.k) * (E.o.rate ?? 1);
  const spread = Math.min(TUNE.dragonSpread, W * .9 / len);
  while (E.acc >= 1) {
    E.acc--;
    const c = K.cone(d, spread), off = K.r() * dt * sp, v0 = sp * K.rr(.92, 1.08), tt = Math.max(.02, (len - off) / v0);
    const p = fire(K, E.x + d[0] * off, E.y + d[1] * off, E.z + d[2] * off, tt + (stops ? .22 : .35), mouth * 2.6, W * K.rr(1.6, 2.9) * fat, K.rr(1.1, 1.4), 1.1, E.kind);
    vd(p, c, v0); p.ease = stops ? 2 : 1; p.turb = 6 * ks; p.fin = .03; p.fout = stops ? Math.min(.5, .22 / p.life) : .35; p.spin *= 2; p.anim = .8;
    if (stops && real(p)) {
      p.floor = ground ? gy : -1e4;
      p.fn = b => {
        if (b.t < tt) return;
        b.fn = null; b.drag = 6; b.grav = -3; b.turb = 0;
        const a = b.seed * 6.28, out = R * 2.5;
        if (ground) { b.y = Math.max(b.y, gy + .3); b.vx = b.vx * .08 + Math.cos(a) * out; b.vz = b.vz * .08 + Math.sin(a) * out; b.vy = 1.5 * ks; }
        else { b.vx = -b.vx * .05 + Math.cos(a) * out * .6; b.vy = 2; b.vz = -b.vz * .05 + Math.sin(a) * out * .6; }
      };
    }
    if (K.r() < .15) set(glow(vd(K.p('streak', E.x, E.y, E.z, T * .7, .2 * s, .4 * s), K.cone(d, spread * .5), sp * 1.1), '#ff9020', 1.5, .5), { face: STRETCH, asp: .06, fin: .1 });
    if (K.r() < .2) { const e = spark(K, E.x, E.y, E.z, K.cone(d, spread * 1.5), sp * K.rr(.6, 1), T + K.rr(.1, .4), '#ffa040', 5, .07 * s); e.grav = 1; e.drag = 1.5; }
    if (K.r() < .05 && E.reach > len * .5) { const m = K.rr(.6, 1) * E.reach, k = smoke(K, E.x + d[0] * m, E.y + d[1] * m + W, E.z + d[2] * m, K.rr(1, 1.6), W, W * 2.4, '#2a2624', .25); vd(k, d, 2); k.vy += 2.5; k.drag = 1; }
    if (K.r() < .12) set(glow(K.p('glow', E.x + d[0] * .5 * s, E.y + d[1] * .5 * s, E.z + d[2] * .5 * s, .15, 2 * s), '#ff9030', 1, .6), { fin: .2 });
    if (landed && K.r() < .35) {
      // flame rolls out low across the ground and licks upward in the middle
      const a = K.r() * 6.283, up = K.r() < .35, out = up ? R * .6 : R * K.rr(2, 3.2);
      const g = fire(K, end[0], end[1] + .35 * ks, end[2], TUNE.dragonSplashSec * K.rr(.7, 1.3), R * .6, R * K.rr(1, 1.5) * fat, 1.25, 1.05, E.kind);
      v(g, Math.cos(a) * out, (up ? K.rr(2.5, 4.5) : K.rr(.4, 1.2)) * ks, Math.sin(a) * out); g.drag = 3; g.grav = -1.5; if (ground) g.floor = gy;
      if (K.r() < .25) ember(K, end[0], end[1] + .5, end[2], s * 2, 3.5, 1.1);
      if (K.r() < .06) set(glow(K.p('glow', end[0], end[1] + R * .5, end[2], .3, R * 3), '#ff6010', .4, .5), { fin: .3 });
    }
  }
  if (landed && ground && !E.dying && (E.scorchT -= dt) <= 0) { E.scorchT = .6; E.F.decal('scorch', [end[0], E.F.ground(end[0], end[1] + .2, end[2]), end[2]], [0, 1, 0], { size: R * 2.2 }); }
}
