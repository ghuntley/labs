// Transformation magic: a twisting column of golden filaments that rises from the feet,
// and a wave of light that rolls out along the floor.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../gfx/shared.js';
import { v, set, glow, smoke, fire, real, rgb, STRETCH, FLAT } from './kit.js';
import { TUNE } from './tune.js';

const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const HEAD = NOISE_GLSL + UNIFORMS_GLSL + FOG_GLSL;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const PALETTE = {
  gold: { c: '#ffc060', hot: [2.2, 1.35, .45], mid: [1., .4, .05], kind: 1 },
  sunset: { c: '#ffa050', hot: [2.2, 1.1, .4], mid: [1., .3, .06], kind: 1, alt: '#ff80a8' },
  sunrise: { c: '#ffd8a0', hot: [2.2, 1.6, .8], mid: [1., .52, .16], kind: 1, alt: '#b0d4ff' },
};
export function paletteOf(o = {}, c = null) {
  const k = o.palette || (PALETTE[o.kind] ? o.kind : PALETTE[o.style] ? o.style : o.sunset ? 'sunset' : o.sunrise ? 'sunrise' : '');
  if (PALETTE[k]) return PALETTE[k];
  if (c != null) { const q = rgb(c); return { c, mid: q, hot: q.map(x => .5 + x * 2), kind: q[2] > q[0] ? 2 : q[1] > q[0] * 1.2 ? 3 : 1 }; }
  return PALETTE.gold;
}
// The grand version: `kind: 'grand'`, `grand: true`, or a large scale.
export const isGrand = o => !!(o.grand || o.kind === 'grand' || o.kind === 'finale' || o.style === 'grand' || (o.grand !== false && (o.scale || 1) >= TUNE.magicGrandScale));
export const isWave = o => o.kind === 'wave' || o.kind === 'magic' || o.wave === true;

// ---------------------------------------------------------------- geometry
// position = (u, v, index), part in aPart.
function grid(out, part, index, nu, nv, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
  const b = out.P.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { out.P.push(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv, index); out.A.push(part); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; out.I.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
}
function build(fill) {
  const o = { P: [], A: [], I: [] }; fill(o);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(o.A, 1)); g.setIndex(o.I);
  return g;
}
const geos = {};
const columnGeo = n => (geos['c' + n] ||= build(o => {
  grid(o, 2, 0, 48, 6);                                  // spiral on the floor
  for (let i = 0; i < 3; i++) grid(o, 1, i, 40, 16);     // veils
  for (let i = 0; i < n; i++) grid(o, 0, i, 48, 1, 0, 1, -1, 1);   // filaments
}));
const waveGeo = () => (geos.w ||= build(o => { grid(o, 0, 0, 96, 10); grid(o, 1, 0, 96, 8); grid(o, 1, 1, 96, 8); }));

function mesh(geo, uni, vertexShader, fragmentShader) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...blend, uniforms: uni, vertexShader: HEAD + vertexShader, fragmentShader: HEAD + fragmentShader }));
  m.frustumCulled = false; m.renderOrder = 9; m.userData.noGi = true; m.userData.reactive = true; return m;
}
const colours = pal => ({ uA: { value: new THREE.Vector3(...pal.mid) }, uB: { value: new THREE.Vector3(...pal.hot) }, uC: { value: new THREE.Vector3(...(pal.alt ? rgb(pal.alt).map(x => x * 1.6) : pal.hot)) } });

// ---------------------------------------------------------------- column
// uV: radius, height, brightness, time.  uW: rise 0..1, spin, veil, height of the body within the column (0..1).
// uX: spin phase, floor spiral, grand.
function column(pal, spin, n) {
  const uni = { ...U, ...colours(pal), uV: { value: new THREE.Vector4(1, 2, 0, 0) }, uW: { value: new THREE.Vector4(1, spin, 0, .4) }, uX: { value: new THREE.Vector4() } };
  return mesh(columnGeo(n), uni, /* glsl */`
    attribute float aPart; uniform vec4 uV, uW, uX;
    varying vec4 vQ; varying vec3 vW; varying vec3 vN;
    float hash(float s){ return fract(sin(s * 91.345) * 47453.5453); }
    // narrow at the foot, full around the body, opening again toward the top
    float prof(float t){
      float b = uW.w, d = (t - b) / .32;
      return mix(.45, .8, smoothstep(0., .25, t)) + .35 * exp(-d * d) + .5 * t * t * uX.z - .35 * t * t * (1. - uX.z) + .7 * exp(-t * 12.) * uX.y;
    }
    vec3 strand(float t, float s){
      float h1 = hash(s + 1.), h2 = hash(s + 7.), h3 = hash(s + 13.);
      // strands gather into three arms that share a twist
      float arm = mod(s, 3.), turns = (.45 + arm * .12 + h1 * .25) * mix(1., 1.8, uX.z);
      float a = arm * 2.0944 + (h3 - .5) * 1.1 + (t * turns * 6.2832 + uX.x * (.8 + arm * .1 + h2 * .15)) * uW.y;
      a += .5 * sin(t * 5. + arm * 2. + h1 + uV.w * 1.3);
      float r = uV.x * prof(t) * (.7 + h2 * .7) * (1. + .3 * sin(t * 4. + arm * 3. + h2 * 2. + uV.w * 1.5));
      return vec3(cos(a) * r, t * uV.y, sin(a) * r);
    }
    void main(){
      vec3 p; vN = vec3(0., 1., 0.);
      if (aPart < .5) {
        float s = position.z, h = hash(s + 3.);
        float len = .35 + .55 * hash(s + 5.);
        float head = fract(uV.w * (.22 + .25 * h) + h * 7.) * (1. + len);
        float t = head - len * (1. - position.x);
        vec3 c = strand(t, s), c2 = strand(t + .01, s) - strand(t - .01, s);
        vec4 wc = modelMatrix * vec4(c, 1.);
        vec3 side = normalize(cross(c2 + vec3(0., 1e-4, 0.), cameraPosition - wc.xyz));
        float wide = step(.7, hash(s + 11.));
        float w = uV.x * mix(.01 + .02 * h, .14 + .16 * h, wide) * sin(position.x * 3.1416) * (.6 + .4 * position.x);
        w = max(w, length(cameraPosition - wc.xyz) * .0012 * sin(position.x * 3.1416));
        vQ = vec4(position.x, position.y, s, wide > .5 ? 3. : 0.);
        vN.x = t;
        // strands behind the body are dimmer, which gives the column depth
        vec3 ctr = modelMatrix[3].xyz; vN.y = .35 + .65 * smoothstep(-1., 1., dot(normalize(c.xz + 1e-4), normalize(cameraPosition.xz - ctr.xz + 1e-4)));
        vW = wc.xyz + side * w * position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
        return;
      } else if (aPart < 1.5) {
        float a = position.x * 6.2832, t = position.y, i = position.z;
        float r = uV.x * prof(t) * (.7 + i * .32);
        p = vec3(cos(a) * r, t * uV.y, sin(a) * r); vN = vec3(cos(a), 0., sin(a));
      } else {
        float a = position.x * 6.2832, r = position.y * uV.x * 3.2;
        p = vec3(cos(a) * r, .06, sin(a) * r);
      }
      vQ = vec4(position.xyz, aPart);
      vec4 wp = modelMatrix * vec4(p, 1.); vW = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`, /* glsl */`
    uniform vec4 uV, uW, uX; uniform vec3 uA, uB, uC;
    varying vec4 vQ; varying vec3 vW; varying vec3 vN;
    void main(){
      float al = 0., hot = 0., cover = .3; vec3 tint = uB;
      if (vQ.w < .5 || vQ.w > 2.5) {
        float e = 1. - abs(vQ.y), t = vN.x;
        float rise = smoothstep(uW.x, uW.x - .15, t) * smoothstep(0., .08, t) * smoothstep(1., .6, t) * vN.y;
        if (vQ.w < .5) {
          float flick = .65 + .35 * sin(vQ.x * 14. - uV.w * 9. + vQ.z);
          al = e * e * flick * smoothstep(0., .6, vQ.x) * rise * .75; hot = .3 + .6 * e * vQ.x;
          if (fract(vQ.z * .618) < .25) tint = uC;
        } else {
          vec2 q = vec2(vQ.x * .8 - uV.w * .5 + vQ.z * .31, vQ.y * .1 + vQ.z * .17);
          float n = texture2D(gNoise, q).r, n2 = texture2D(gNoise, vec2(q.x * 1.5, q.y * 4.) + n * .1).g;
          al = e * e * smoothstep(.4, .85, n * .6 + n2 * .7) * smoothstep(0., .5, vQ.x) * rise * .8; hot = n2 * .8;
        }
      } else if (vQ.w < 1.5) {
        float t = vQ.y, i = vQ.z;
        // streaks wound round the column and drawn upward
        vec2 q = vec2(vQ.x * (2. + i) - t * (1. + i) * uW.y - uX.x * .14 * uW.y, t * (.35 + .5 * uX.z) - uV.w * (.35 + i * .1) + i * .37);
        float n = texture2D(gNoise, q).r;
        float f = texture2D(gNoise, vec2(q.x * 3. + n * .3, q.y * .6)).g;
        float face = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        float bd = (t - uW.w) / .4, body = exp(-bd * bd);
        float dens = smoothstep(.55 - uW.z * .35 - uX.z * .1, 1., n * .6 + f * .6);
        al = dens * smoothstep(0., .6, face) * (.35 + .65 * body) * smoothstep(uW.x, uW.x - .2, t) * smoothstep(0., .08, t) * smoothstep(1., .55, t) * (.3 + uW.z * .5 + uX.z * .15);
        hot = f * .7 + uW.z * .3; cover = .25 + uW.z * .5;
      } else {
        float r = vQ.y, a = vQ.x;
        vec2 q = vec2(a * 3. + r * 1.5 * uW.y - uX.x * .08 * uW.y, r * .8 + uV.w * .25);
        float n = texture2D(gNoise, q).r, f = texture2D(gNoise, vec2(q.x * 4., q.y * .5)).g;
        al = smoothstep(.4, .9, n * .6 + f * .6) * smoothstep(1., .2, r) * smoothstep(.05, .25, r) * uX.y * .6; hot = f;
      }
      al = clamp(al, 0., 1.) * min(uV.z * 1.5, 1.);
      if (al < .003) discard;
      vec3 c = mix(uA, tint, clamp(hot, 0., 1.)) * ${TUNE.magicGlow.toFixed(2)} * uV.z;
      vec4 fg = gFogAt(cameraPosition, vW);
      gl_FragColor = vec4(c * al * (1. - fg.a * .7), al * cover);${TAIL}
    }`);
}

// ---------------------------------------------------------------- wave
// uV: radius, crest height, brightness, time.  uD: xy direction, z focus 0..1, w reach.
function waveMesh(pal) {
  const uni = { ...U, ...colours(pal), uV: { value: new THREE.Vector4(1, 1, 0, 0) }, uD: { value: new THREE.Vector4(1, 0, 0, 10) } };
  return mesh(waveGeo(), uni, /* glsl */`
    attribute float aPart; uniform vec4 uV, uD;
    varying vec4 vQ; varying vec3 vW; varying float vF;
    void main(){
      float a = position.x * 6.2832, v = position.y; vec2 d = vec2(cos(a), sin(a));
      float f = mix(1., smoothstep(.2, .95, dot(d, uD.xy)), uD.z);
      float R = uV.x * mix(.55, 1.15, f * uD.z + (1. - uD.z) * .7);
      float wob = textureLod(gNoise, d * .35 + .5, 0.).r - .5, wob2 = textureLod(gNoise, d * .9 + uV.w * .05, 0.).g; R *= 1. + wob * .3;
      float H = uV.y * (.4 + .6 * f) * (.4 + 1.2 * wob2);
      vec3 p;
      if (aPart < .5) { float r = R * v; p = vec3(d.x * r, .08, d.y * r); }
      else {
        // a crest that leans forward as it rolls
        float k = position.z, th = v * 2.6;
        float r = R * (1. - k * .22) - cos(th) * H * .7 + H * .3, y = sin(th) * H * (1. - k * .4);
        p = vec3(d.x * r, y, d.y * r);
      }
      vQ = vec4(position.xyz, aPart); vF = f;
      vec4 wp = modelMatrix * vec4(p, 1.); vW = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`, /* glsl */`
    uniform vec4 uV, uD; uniform vec3 uA, uB, uC;
    varying vec4 vQ; varying vec3 vW; varying float vF;
    void main(){
      float a = vQ.x, v = vQ.y, al, hot;
      float dist = v * uV.x / max(uD.w, 1.);
      if (vQ.w < .5) {
        float n = texture2D(gNoise, vec2(a * 4., dist * 1.2 - uV.w * .6)).r;
        float f = texture2D(gNoise, vec2(a * 12. + n * .4, dist * .5 - uV.w * .9)).g;
        float front = smoothstep(.35, 1., v);
        al = (front * front * 1.1 + .12) * smoothstep(.4, .95, n * .6 + f * .7) * smoothstep(1., .9, v) * smoothstep(0., .1, v);
        hot = front * f * .8;
      } else {
        vec2 q = vec2(a * 8. + vQ.z * .4, v * .4 - uV.w * 1.1);
        float n = texture2D(gNoise, q).r, f = texture2D(gNoise, q * vec2(2., 1.5) + n * .2).g;
        float sv = sin(v * 3.1416); al = smoothstep(.45, .95, n * .6 + f * .6) * sv * sv * (1. - vQ.z * .45) * .7;
        hot = f * .7 * (1. - v * .5);
      }
      al = clamp(al * vF, 0., 1.);
      al *= smoothstep(.5, 3., length(cameraPosition - vW));
      if (al < .003) discard;
      vec3 c = mix(uA, uB, clamp(hot, 0., 1.)) * ${TUNE.magicGlow.toFixed(2)} * uV.z;
      vec4 fg = gFogAt(cameraPosition, vW);
      gl_FragColor = vec4(c * al * (1. - fg.a * .7), al * .25 * min(uV.z, 1.));${TAIL}
    }`);
}

// ---------------------------------------------------------------- emitters
const drop = E => { if (E.vol) { E.vol.removeFromParent(); E.vol.material.dispose(); E.vol = null; } };
const ease = t => t * t * (3 - 2 * t);

export const MAGIC_SWIRL = {
  rate: 0, far: 200, light: ['#ffc860', 30, 14, 0], fade: .6, prio: 3,
  start(K, E) {
    E.acc = 0; E.pal = paletteOf(E.o, E.c); E.spin = E.o.reverse || E.pal === PALETTE.sunset ? -1 : 1; E.phase = 0;
    if (E.lamp) { const c = rgb(E.pal.c); E.lamp.color.setRGB(c[0], c[1], c[2]); }
    if (isWave(E.o)) return startWave(K, E);
    E.grand = isGrand(E.o); E.power = E.o.power ?? 1;
    if (E.grand && E.lamp) { E.lampI *= 3; E.lamp.distance = 30; }
    E.vol = column(E.pal, E.spin, Math.round([12, 18, 27, 36, 48][K.R.q.level ?? 2] * (E.grand ? 1.75 : 1))); E.F.root.add(E.vol);
  },
  tick(K, E, dt) { if (E.wave) wave(K, E, dt); else swirl(K, E, dt); },
  stop(K, E) {
    drop(E);
    // a grand column that is let go sends its light out along the floor
    if (E.grand && E.dying && !E.F.clearing && E.o.wave !== false && !E.o._timed && E.cx !== undefined) E.F.spawn('magic_wave', { pos: [E.cx, E.floor, E.cz], color: E.c ?? undefined, to: E.to || undefined });
  },
};

function swirl(K, E, dt) {
  const a = E.o.actor, k = a ? a.size || 1 : 1, G = E.grand;
  E.power += ((E.o.power ?? 1) - E.power) * Math.min(1, dt * 4);
  const pw = Math.max(0, Math.min(1.5, E.power));
  // in the grand version scale widens the column gently
  const s = G ? Math.sqrt(E.s) : E.s;
  const H = E.o.size ? E.box[1] : (a ? (a.h || 1.8) * k : 1.8) * s;
  const R = (E.o.size ? E.box[0] / 2 : Math.max(.6, a ? (a.r || .3) * k * 2 : .7) * s) * (G ? 1.35 : 1);
  const cx = a ? a.pos[0] : E.x, cz = a ? a.pos[2] : E.z, cy = a ? a.pos[1] : E.y - (E.y - E.gy < .3 ? 0 : H / 2);
  let floor = E.F.ground(cx, cy + .3, cz); if (floor < cy - 20) floor = cy;
  // lifted bodies trail their column down to the floor
  const lift = Math.max(0, cy - floor), base = G || lift < 4 ? floor : cy - .2;
  const top = cy + (E.o.height ?? (G ? Math.max(TUNE.magicGrandM, H * 4) : H * 1.7)), tall = Math.max(.5, top - base);
  const pal = E.pal, c = pal.c, sc = H / 1.8;
  const rise = ease(Math.min(1, E.t / (G ? TUNE.magicGrandRiseSec : .8))), grow = E.k * (.35 + .65 * Math.min(1, pw));
  E.cx = cx; E.cy = cy; E.cz = cz; E.floor = floor;
  E.phase += dt * (2.6 + (G ? .6 : 0)) * (.5 + .5 * pw);
  // timed transformations close over the body at the midpoint
  const dur = E.o._timed || E.o.dur, veil = E.o.veil ?? (dur ? Math.exp(-((((E.t / dur) - .5) / .16) ** 2)) * .8 : G ? .15 + .3 * pw : .1);
  if (E.vol) {
    const u = E.vol.material.uniforms; E.vol.position.set(cx, base - .03, cz);
    u.uV.value.set(R * (.8 + .2 * rise) * (G ? .7 + .3 * pw : 1), tall, grow * E.F.expo(), E.t);
    u.uW.value.set(rise * 1.15 * (G ? .45 + .55 * Math.min(1, pw) : 1), E.spin, veil * E.k, Math.min(.8, (cy - base + H * .55) / tall));
    u.uX.value.set(E.phase, base === floor ? (G ? 1 : .6) : 0, G ? 1 : 0, 0);
  }
  if (E.lamp) { E.lamp.position.set(cx, cy + H * .7, cz); E.lamp.intensity = E.lampI * grow; }
  E.acc += dt * (G ? 150 : 70) * Math.max(.35, K.q) * (E.dying ? 0 : E.k) * (E.o.rate ?? 1) * (.4 + .6 * pw);
  const reach = tall * rise;
  while (E.acc >= 1) {
    E.acc--;
    const r = K.r(), rad = R * K.rr(.6, 1.5), sp = K.rr(2.5, 5) * E.spin, ph = K.r() * 6.283;
    const cc = pal.alt && K.r() < .3 ? pal.alt : c;
    let p, y0, up;
    if (r < .6) { p = glow(K.p(K.r() < .4 ? 'sparkle' : 'core', cx, cy, cz, K.rr(.8, 1.6), K.rr(.08, .2) * sc, .02), cc, 5); p.twinkle = 20; y0 = K.r() * reach * .8; up = H * K.rr(.5, 1.2); }
    else if (r < .85) {
      // sparks flung along the twist
      p = glow(K.p('streak', cx, cy, cz, K.rr(.4, .8), .035 * sc, .01), cc, 5); set(p, { face: STRETCH, asp: .06, fin: .2, fout: .5 }); y0 = K.r() * reach * .7; up = H * 1.2;
    } else if (r < .93 || !G) {
      p = glow(K.p('wisp', cx, cy, cz, 1.1, .5 * sc, .9 * sc), cc, 1, .3 * grow); p.asp = 2.2; y0 = (cy - base) + K.r() * H * .4; up = H;
    } else {
      p = fire(K, cx, cy, cz, K.rr(.9, 1.4), 1 * sc, 2.2 * sc, .8, .7, pal.kind); p.add = .7; p.a = .35 * grow; y0 = K.r() * reach * .6; up = H * 1.5;
    }
    if (!real(p)) break;
    const streak = p.face === STRETCH;
    p.fn = (q, h, u) => {
      const an = ph + q.t * sp, rr = rad * (1 + .2 * Math.sin(u * 3.14)), x = E.cx + Math.cos(an) * rr, y = base + y0 + u * up, z = E.cz + Math.sin(an) * rr;
      if (streak) { q.vx = -Math.sin(an) * rr * sp; q.vz = Math.cos(an) * rr * sp; q.vy = up / q.life; }
      q.x = x; q.y = y; q.z = z;
    };
    p.fn(p, 0, 0);
    if (K.r() < .04) set(glow(K.p('glow', cx, cy + H * .55, cz, .8, H * (G ? 3 : 1.8)), c, (G ? .3 : .22) * grow * (.6 + veil), .6), { fin: .4, fout: .6 });
    if (G && K.r() < .015) set(glow(K.p('rays', cx, cy + H * .55, cz, 1.2, H * 2.5, H * 4), c, .5 * grow, .5), { fin: .4, fout: .6, rot: K.r() * 6, spin: .3 });
    if (K.r() < (G ? .06 : .025) && base === floor) {
      const an = K.r() * 6.283, m = fire(K, cx + Math.cos(an) * R, floor + .3 * sc, cz + Math.sin(an) * R, 1.4, .6 * sc, (G ? 2.6 : 1.4) * sc, .8, .6, pal.kind);
      v(m, Math.cos(an) * 2 * sc - Math.sin(an) * 2 * E.spin, .3, Math.sin(an) * 2 * sc + Math.cos(an) * 2 * E.spin); set(m, { add: .8, a: .3 * grow, drag: 1.5, floor });
    }
  }
}

function startWave(K, E) {
  const o = E.o;
  let g = E.F.ground(E.x, E.y + .3, E.z); if (g < E.y - 30) g = E.y;
  let dx = 0, dz = 0;
  if (E.to) { dx = E.to[0] - E.x; dz = E.to[2] - E.z; } else if (E.dir) { dx = E.dir[0]; dz = E.dir[2]; }
  const l = Math.hypot(dx, dz);
  const reach = o.radius || (E.to && l > 2 ? l : TUNE.magicWaveM * E.s);
  E.wave = { x: E.x, y: g, z: E.z, reach, dur: o._timed || o.dur || TUNE.magicWaveSec, dx: l > 1e-3 ? dx / l : 1, dz: l > 1e-3 ? dz / l : 0, focus: l > 1e-3 ? .8 : 0, h: o.height || Math.min(2.2, .5 + reach * .07) };
  E.left ||= E.wave.dur;
  if (E.lamp) { E.lampI *= 4; E.lamp.distance = Math.max(16, reach); }
  E.vol = waveMesh(E.pal); E.vol.position.set(E.x, g, E.z); E.vol.material.uniforms.uD.value.set(E.wave.dx, E.wave.dz, E.wave.focus, reach); E.F.root.add(E.vol);
}

// Radius of the wave front at a fraction of its life.
export const waveFront = (u, reach) => reach * (1 - (1 - Math.min(1, Math.max(0, u))) ** 1.8);

function wave(K, E, dt) {
  const W = E.wave, u = Math.min(1, E.t / W.dur), r = Math.max(.3, waveFront(u, W.reach)), pal = E.pal;
  const k = Math.min(1, E.t / .15) * (1 - ease(Math.max(0, (u - .55) / .45))), h = W.h * (.5 + .5 * Math.sin(Math.min(1, u * 1.3) * 3.1416));
  if (E.vol) E.vol.material.uniforms.uV.value.set(r, h, k * E.F.expo() * (.5 + .5 * (K.R.settings?.flash ?? 1)), E.t);
  if (E.lamp) { E.lamp.position.set(W.x + W.dx * r * W.focus, W.y + 1.5, W.z + W.dz * r * W.focus); E.lamp.intensity = E.lampI * k; }
  const speed = W.reach * 1.8 / W.dur * (1 - u) ** .8, sz = Math.max(.6, h);
  E.acc += dt * 160 * Math.max(.35, K.q) * k * (E.o.rate ?? 1);
  const heading = Math.atan2(W.dz, W.dx);
  while (E.acc >= 1) {
    E.acc--;
    const an = W.focus ? heading + (K.r() + K.r() - 1) * 1.4 : K.r() * 6.283, cx = Math.cos(an), cz = Math.sin(an);
    const rr = r * (W.focus ? 1.05 : 1) * K.rr(.9, 1.02), x = W.x + cx * rr, z = W.z + cz * rr;
    const q = K.r();
    if (q < .4) {
      const p = fire(K, x, W.y + h * .4, z, K.rr(.6, 1.1), sz * 1.1, sz * 2.6, .8, .7, pal.kind);
      v(p, cx * speed * .8, K.rr(.5, 1.8), cz * speed * .8); set(p, { add: .75, a: .35 * k, drag: 2.5, floor: W.y });
    } else if (q < .85) {
      const p = glow(K.p(K.r() < .4 ? 'sparkle' : 'core', x, W.y + K.r() * h, z, K.rr(.8, 1.8), K.rr(.1, .25) * sz, .02), pal.c, 5);
      v(p, cx * speed * .4, K.rr(.5, 2.5), cz * speed * .4); set(p, { drag: 1.5, twinkle: 18, turb: 1 });
    } else {
      const m = smoke(K, x, W.y + h * .5, z, 1.6, sz, sz * 2.4, '#ffe8c0', .18 * k); v(m, cx * speed * .5, .6, cz * speed * .5); set(m, { drag: 2, floor: W.y });
    }
  }
  if (!W.lit) { W.lit = true; set(glow(K.p('glow', W.x, W.y + .1, W.z, W.dur, 3, W.reach), pal.c, .5, .6), { face: FLAT, ease: 2, fin: .1, fout: .8, soft: false }); }
}
