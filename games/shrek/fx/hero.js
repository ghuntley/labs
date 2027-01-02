// The two signature effects: dragon breath and the transformation vortex.
// Each pairs particles with a shader-driven volume.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../gfx/shared.js';
import { v, vd, set, glow, smoke, fire, spark, ember, real, rgb, STRETCH, FLAT } from './kit.js';
import { TUNE } from './tune.js';

const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const HEAD = NOISE_GLSL + UNIFORMS_GLSL + FOG_GLSL;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const RAMP = `vec3 ramp(float h){ h = clamp(h, 0., 1.2); vec3 c = mix(vec3(.3, .03, 0.), vec3(1., .2, .01), smoothstep(0., .35, h)); c = mix(c, vec3(1., .5, .05), smoothstep(.3, .65, h)); return mix(c, vec3(1., .82, .35), smoothstep(.65, 1.05, h)); }`;

// ---------------------------------------------------------------- dragon breath
let tubeGeo = null;
function tube() {
  if (tubeGeo) return tubeGeo;
  const g = new THREE.CylinderGeometry(1, 1, 1, 20, 16, true).rotateX(Math.PI / 2).translate(0, 0, .5);
  return (tubeGeo = g);
}
function jetMesh(R) {
  const uni = { ...U, uJ: { value: new THREE.Vector4(10, .4, 2, 1) }, uK: { value: new THREE.Vector4(1, 0, 0, 0) } };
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
    fragmentShader: `${HEAD}${RAMP}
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
        float ends = smoothstep(0., .04, vQ.z) * smoothstep(1., .7, vQ.z + (n1 - .5) * .3);
        float al = body * ends * uJ.w * smoothstep(.25, .6, n1 * .6 + n2 * .6 + .1);
        float h = .35 + face * .35 + fil * fil * .45 - vQ.z * .25;
        vec3 c = ramp(h) * uK.x * (.3 + h * h * 1.4);
        vec4 f = gFogAt(cameraPosition, vW);
        gl_FragColor = vec4(c * al * (1. - f.a), al * .35);${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(tube(), m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.noGi = true; mesh.visible = false;
  return mesh;
}

export const DRAGON_FIRE = {
  rate: 0, far: 500, fire: true, light: ['#ff7a20', TUNE.lightDragon, 45, 0], fade: .25, prio: 4,
  start(K, E) {
    E.acc = 0; E.scorchT = 0; E.reach = E.o.instant ? 1e3 : 0; E.hz = E.F.hazeHandle(4);
    if (K.R.q.level >= 1) { E.vol = jetMesh(K.R); E.F.root.add(E.vol); }
  },
  tick(K, E, dt) { jet(K, E, dt); },
  stop(K, E) { E.hz?.remove(); if (E.vol) { E.vol.removeFromParent(); E.vol.material.dispose(); } },
};

function jet(K, E, dt) {
  let d = E.dir, L = E.o.range || TUNE.dragonRangeM * E.s;
  if (E.to) { const t = [E.to[0] - E.x, E.to[1] - E.y, E.to[2] - E.z]; L = Math.hypot(...t) || 1; d = t.map(c => c / L); }
  d ||= [0, -.2, .98];
  const o = [E.x, E.y, E.z], hit = E.F.cast(o, d, L + (E.to ? 1.5 : 0));
  const len = Math.max(.5, hit ? hit.t : L), sp = (E.o.speed || TUNE.dragonSpeedMps) * Math.max(.6, Math.sqrt(E.s)), T = len / sp, s = E.s;
  E.reach = Math.min(len, E.reach + sp * dt);
  const end = [E.x + d[0] * E.reach, E.y + d[1] * E.reach, E.z + d[2] * E.reach];
  const W = (.4 + len * TUNE.dragonSpread * .5) * Math.sqrt(s);
  if (E.lamp) E.lamp.position.set(E.x + d[0] * E.reach * .6, E.y + d[1] * E.reach * .6 + 1.5, E.z + d[2] * E.reach * .6);
  E.hz?.set([end[0], end[1] + W, end[2]], W * 2.5 + 1);
  if (E.vol) {
    E.vol.visible = E.reach > .3 && E.k > .02; E.vol.position.set(E.x, E.y, E.z); E.vol.lookAt(end[0], end[1], end[2]);
    const u = E.vol.material.uniforms; u.uJ.value.set(Math.max(.3, E.reach), .3 * s, W * (.4 + .6 * E.reach / len) * .8, E.k); u.uK.value.set(TUNE.fireGlow * .6 * E.F.expo(), 0, 0, 0);
  }
  const landed = (hit || E.to) && E.reach >= len - .01;
  const gy = hit ? hit.pos[1] : E.to ? E.F.ground(E.to[0], E.to[1], E.to[2]) : -1e4;
  const ground = hit ? Math.abs(E.F.ground(hit.pos[0], hit.pos[1] + .2, hit.pos[2]) - hit.pos[1]) < .6 : false;
  E.acc += dt * 80 * Math.max(.35, K.q) * (E.dying ? 0 : E.k) * (E.o.rate ?? 1);
  const q = Math.max(.35, K.q), fat = 1 / Math.sqrt(Math.min(1, q));
  while (E.acc >= 1) {
    E.acc--;
    const c = K.cone(d, TUNE.dragonSpread * .7), off = K.r() * dt * sp, life = T * K.rr(.95, 1.15) + .25;
    const p = fire(K, E.x + d[0] * off, E.y + d[1] * off, E.z + d[2] * off, life, .7 * s, W * K.rr(1.8, 2.8) * fat, 1.15, 1, E.kind);
    vd(p, c, sp * K.rr(.9, 1.1)); p.ease = 1; p.turb = 8 * s; p.fin = .03; p.fout = .3; p.spin *= 2;
    if (hit && real(p)) {
      const hp = hit.pos;
      p.floor = ground ? gy : -1e4;
      p.fn = b => {
        if (b.t < T) return;
        b.fn = null; b.drag = 3; b.grav = -3;
        if (ground) { b.y = Math.max(b.y, gy + .4); const a = b.seed * 6.28; b.vx = b.vx * .25 + Math.cos(a) * 6 * s; b.vz = b.vz * .25 + Math.sin(a) * 6 * s; b.vy = 2.5 * s; }
        else { b.vx = -b.vx * .1 + (b.x - hp[0]) * 4; b.vy = 3; b.vz = -b.vz * .1 + (b.z - hp[2]) * 4; }
      };
    }
    if (K.r() < .3) set(glow(vd(K.p('streak', E.x, E.y, E.z, T * .7, .3 * s, .6 * s), K.cone(d, .05), sp * 1.2), '#ffb050', 2.5, .6), { face: STRETCH, asp: .08, fin: .1 });
    if (K.r() < .3) { const e = spark(K, E.x, E.y, E.z, K.cone(d, .25), sp * K.rr(.6, 1.1), T + K.rr(.2, .8), '#ffa040', 6, .06 * s); e.grav = 1; e.drag = 1; }
    if (K.r() < .1) { const m = K.rr(.5, 1) * len, k = smoke(K, E.x + d[0] * m, E.y + d[1] * m + W * .6, E.z + d[2] * m, K.rr(1.5, 2.5), W, W * 3.5, '#2a2624', .4); vd(k, d, 4); k.vy += 2.5; k.drag = 1; k.delay = m / sp; }
    if (K.r() < .12) set(glow(K.p('glow', E.x + d[0] * .6 * s, E.y + d[1] * .6 * s, E.z + d[2] * .6 * s, .15, 3 * s), '#ff9030', 1.2, .7), { fin: .2 });
    if (landed && K.r() < .4) {
      const a = K.r() * 6.283, g = fire(K, end[0], end[1] + .5 * s, end[2], K.rr(.5, 1), W, W * K.rr(2, 3.2), 1.1, 1, E.kind);
      v(g, Math.cos(a) * 7 * s, K.rr(1, 5) * s, Math.sin(a) * 7 * s); g.drag = 2.5; g.grav = -2.5; if (ground) g.floor = gy;
      if (K.r() < .3) ember(K, end[0], end[1] + .5, end[2], s * 3, 4, 1.5);
      if (K.r() < .1) set(glow(K.p('glow', end[0], end[1] + W * .6, end[2], .3, W * 6), '#ff7020', .8, .6), { fin: .3 });
    }
  }
  if (landed && ground && !E.dying && (E.scorchT -= dt) <= 0) { E.scorchT = .6; E.F.decal('scorch', [hit.pos[0], E.F.ground(hit.pos[0], hit.pos[1] + .2, hit.pos[2]), hit.pos[2]], [0, 1, 0], { size: W * 4 + 1 }); }
}

// ---------------------------------------------------------------- transformation vortex
const PALETTE = {
  gold: { c: '#ffc860', hot: [1, .92, .7], mid: [1, .62, .18], kind: 1 },
  sunset: { c: '#ff9a50', hot: [1, .8, .55], mid: [1, .38, .16], kind: 1, alt: '#ff70a0' },
  sunrise: { c: '#ffe0b0', hot: [1, .97, .9], mid: [1, .7, .45], kind: 1, alt: '#a8d0ff' },
};
export function paletteOf(E) {
  const k = E.o.kind || E.o.style || (E.o.sunset ? 'sunset' : E.o.sunrise ? 'sunrise' : '');
  if (PALETTE[k]) return PALETTE[k];
  if (E.c) { const c = rgb(E.c); return { c: E.c, mid: c, hot: c.map(x => .5 + x * .5), kind: c[2] > c[0] ? 2 : c[1] > c[0] * 1.2 ? 3 : 1 }; }
  return PALETTE.gold;
}

let ribbonGeo = null;
function ribbons() {
  if (ribbonGeo) return ribbonGeo;
  // several helical strips; position = (t along strip, side -1..1, strip index)
  const P = [], I = [], N = 48, S = 7;
  for (let s = 0; s < S; s++) for (let i = 0; i <= N; i++) {
    const b = P.length / 3; P.push(i / N, -1, s, i / N, 1, s);
    if (i < N) I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  ribbonGeo = new THREE.BufferGeometry(); ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ribbonGeo.setIndex(I);
  return ribbonGeo;
}
function vortex(R, pal, dir) {
  const uni = { ...U, uV: { value: new THREE.Vector4(1, 2, 0, 0) }, uA: { value: new THREE.Vector3(...pal.mid) }, uB: { value: new THREE.Vector3(...pal.hot) }, uD: { value: dir } };
  const m = new THREE.ShaderMaterial({
    ...blend, uniforms: uni,
    vertexShader: `${HEAD}
      uniform vec4 uV; uniform float uD; varying vec3 vQ; varying vec3 vW;
      void main(){
        float t = position.x, side = position.y, s = position.z, h = fract(s * .618);
        float tm = uV.w * uD;
        float turns = 1.1 + h * .9;
        float a = s * 2.4 + t * turns * 6.283 * uD + tm * (3.2 + h * 2.);
        float prof = .75 + .45 * sin(t * 3.1416) + .25 * (1. - t) * (1. - t);
        float r = uV.x * prof * (.8 + h * .5) * (1. + .08 * sin(t * 9. + uV.w * 5. + s));
        float w = uV.y * (.05 + .06 * fract(s * .37)) * sin(t * 3.1416);
        vec3 p = vec3(cos(a) * (r + side * w * .4), t * uV.y + side * w, sin(a) * (r + side * w * .4));
        vQ = vec3(t, side, s);
        vec4 wp = modelMatrix * vec4(p, 1.); vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${HEAD}
      uniform vec4 uV; uniform vec3 uA, uB; varying vec3 vQ; varying vec3 vW;
      void main(){
        vec2 q = vec2(vQ.x * 1.5 - uV.w * .9 + vQ.z * .31, vQ.y * .12 + vQ.z * .17);
        float n = texture2D(gNoise, q).r, n2 = texture2D(gNoise, q * vec2(2., 1.5) + n * .2).g;
        float edge = 1. - abs(vQ.y);
        float al = smoothstep(.0, .8, edge) * smoothstep(.35, .75, n * .7 + n2 * .6) * smoothstep(0., .12, vQ.x) * smoothstep(1., .6, vQ.x) * uV.z;
        vec3 c = mix(uA, uB, smoothstep(.3, 1., edge * n2 * 1.6)) * ${TUNE.magicGlow.toFixed(1)};
        vec4 f = gFogAt(cameraPosition, vW);
        gl_FragColor = vec4(c * al * (1. - f.a), al * .15);${TAIL}
      }`,
  });
  const mesh = new THREE.Mesh(ribbons(), m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.userData.noGi = true;
  return mesh;
}

export const MAGIC_SWIRL = {
  rate: 0, far: 200, light: ['#ffc860', 30, 14, 0], fade: .5, prio: 3,
  start(K, E) {
    E.acc = 0; E.pal = paletteOf(E); E.spin = E.o.reverse || E.pal === PALETTE.sunset ? -1 : 1;
    if (E.lamp) { const c = rgb(E.pal.c); E.lamp.color.setRGB(c[0], c[1], c[2]); }
    if (K.R.q.level >= 1) { E.vol = vortex(K.R, E.pal, E.spin); E.F.root.add(E.vol); }
  },
  tick(K, E, dt) { swirl(K, E, dt); },
  stop(K, E) { if (E.vol) { E.vol.removeFromParent(); E.vol.material.dispose(); } },
};

function swirl(K, E, dt) {
  const a = E.o.actor, k = a ? a.size || 1 : 1, H = (E.o.size ? E.box[1] : (a ? a.h * k : 1.8) * E.s), R = E.o.size ? E.box[0] / 2 : Math.max(.75, a ? a.r * k * 2.3 : .8) * E.s;
  const cx = a ? a.pos[0] : E.x, cz = a ? a.pos[2] : E.z, cy = a ? a.pos[1] : E.y - (E.y - E.gy < .3 ? 0 : H / 2);
  const pal = E.pal, c = pal.c, grow = Math.min(1, E.t / .7) * E.k, sc = H / 1.8;
  E.cx = cx; E.cy = cy; E.cz = cz;
  if (E.vol) { E.vol.position.set(cx, cy - .05, cz); E.vol.material.uniforms.uV.value.set(R * (1.4 - .4 * grow), H * 1.6 * (.3 + .7 * grow), grow * E.F.expo(), E.t); }
  if (E.lamp) E.lamp.position.set(cx, cy + H * .6, cz);
  E.acc += dt * 100 * Math.max(.35, K.q) * (E.dying ? 0 : E.k) * (E.o.rate ?? 1);
  while (E.acc >= 1) {
    E.acc--;
    const r = K.r(), arm = Math.floor(K.r() * 3) * 2.094, rad = R * K.rr(.7, 1.35), sp = K.rr(3.5, 6.5) * E.spin;
    const cc = pal.alt && K.r() < .35 ? pal.alt : c;
    let p, lift, shrink, ph, y0;
    if (r < .55) { p = glow(K.p(K.r() < .45 ? 'sparkle' : 'core', cx, cy, cz, K.rr(.8, 1.6), K.rr(.12, .3) * sc, .03), cc, 5); p.twinkle = 20; ph = K.r() * 6.283; y0 = K.r() * H * .5; lift = H * 1.3; shrink = .2; }
    else if (r < .85) { p = fire(K, cx, cy, cz, K.rr(.7, 1.2), .6 * sc, 1.3 * sc, 1, .5, pal.kind); p.add = 1; p.a = .45 * grow; ph = arm + E.t * 5 * E.spin; y0 = .2; lift = H * 1.3; shrink = .35; }
    else { p = glow(K.p('wisp', cx, cy, cz, 1, .7 * sc, 1 * sc), cc, 1.6, .5 * grow); p.asp = 1.8; ph = arm + E.t * 5 * E.spin; y0 = H * .2; lift = H; shrink = .2; }
    if (!real(p)) break;
    p.fn = (q, h, u) => { const an = ph + q.t * sp, rr = rad * (1 - shrink * u) * (1 + .25 * Math.sin(u * 3.14)); q.x = E.cx + Math.cos(an) * rr; q.z = E.cz + Math.sin(an) * rr; q.y = E.cy + y0 + u * lift; };
    p.fn(p, 0, 0);
    if (K.r() < .03) set(glow(K.p('ring_soft', cx, cy + .06, cz, 1, R, R * 5), c, 1.5, .6), { face: FLAT, ease: 2, fin: .1, fout: .8 });
    if (K.r() < .06) set(glow(K.p('glow', cx, cy + H * .55, cz, .6, H * 2), c, .7 * grow, .6), { fin: .4, fout: .6 });
    if (K.r() < .02) set(glow(K.p('rays', cx, cy + H * .55, cz, .8, H * 1.5, H * 2.6), c, .8 * grow, .5), { fin: .4, fout: .6, rot: K.r() * 6, spin: .5 });
    if (K.r() < .04) { const m = smoke(K, cx, cy + .3, cz, 1.6, .8 * sc, 2.2 * sc, '#fff0d0', .25); const an = K.r() * 6.283; v(m, Math.cos(an) * 2.5, .2, Math.sin(an) * 2.5); m.floor = cy; }
  }
}
