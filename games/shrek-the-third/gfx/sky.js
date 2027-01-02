// Sky dome with scattering gradient, sun, moon, stars and clouds, plus the probe that lights the scene from an HDRI.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON } from './glsl.js';
import { G, GREY } from './shade.js';
import { SKY } from './baked.js';
import { texture, solid } from './tex.js';
import { rng } from '../core/math.js';

const U = v => ({ value: v });
const C = () => U(new THREE.Color());

// Shared by the dome and by water reflections.
export const SKY_GLSL = /* glsl */`
uniform vec3 uZen, uHor, uGnd, uGlow, uSkySun; uniform vec4 uSkyP; // x sky gain, y glow, z backdrop, w flat
vec3 skyGrad(vec3 d){
  if (uSkyP.w > .5) return uHor;
  float y = max(d.y, 0.);
  vec3 c = mix(uHor, uZen, pow(y, .45));
  float sd = max(dot(d, uSkySun), 0.);
  float lowSun = 1. - smoothstep(0., .6, uSkySun.y);
  // broad forward scattering, stretched along the horizon when the sun is low
  vec2 hz = normalize(d.xz + 1e-5), hs = normalize(uSkySun.xz + 1e-5);
  float band = pow(max(dot(hz, hs), 0.), 3.) * exp(-y * 5.) * lowSun;
  c += uGlow * uSkyP.y * (pow(sd, 6.) * .25 + pow(sd, 48.) * .45 + band * .35);
  c *= uSkyP.x;
  return mix(c, uGnd * uSkyP.x, smoothstep(0., -.25, d.y));
}
`;

export const S = { uZen: C(), uHor: C(), uGnd: C(), uGlow: C(), uSkySun: U(new THREE.Vector3(0, 1, 0)), uSkyP: U(new THREE.Vector4(1, 0.5, 0, 0)) };

const DOME = COMMON + SKY_GLSL + /* glsl */`
varying vec3 vD;
uniform sampler2D tCloud, tNoise, tProbe;
uniform vec3 uSunCol, uClLit, uClDark, uFogC, uFogS, uProbeN, uPAmb, uPGnd;
uniform vec4 uDisc;   // strength, size, moon, stars
uniform vec4 uCl;     // cover, gain, swirl, drift
uniform vec4 uProbe;  // mix, rotation, room, capture
uniform float uTime, uFlash, uHaze, uGale;
float cl(vec2 p){ return texture2D(tCloud, p).r * .6 + texture2D(tCloud, p * 2.3 + .37).g * .4; }
vec3 stars(vec3 d){
  vec3 c = vec3(0.);
  for (int i = 0; i < 2; i++) {
    vec3 p = d * (110. + float(i) * 90.); vec3 h = hash33(floor(p));
    float s = length(fract(p) - .5 - (h - .5) * .5);
    float tw = .7 + .3 * sin(uTime * (1. + h.y * 3.) + h.x * 40.);
    c += mix(vec3(1., .85, .7), vec3(.75, .85, 1.), h.y) * smoothstep(.16, 0., s) * step(.965, h.x) * (h.z * 2.5) * tw;
  }
  return c;
}
void main(){
  vec3 d = normalize(vD);
  vec3 c = skyGrad(d);
  bool cap = uProbe.w > .5;
  if (cap) {
    // lighting probe: the look's gradient shaped by a photographed HDRI
    vec3 base = d.y > 0. ? mix(uPAmb, uPAmb * 1.1, d.y) : mix(uPAmb, uPGnd, smoothstep(0., .3, -d.y));
    if (uSkyP.z < .5 && d.y > 0.) base = mix(uPAmb, c / max(luma(c), 1e-3) * luma(uPAmb), .4);
    float az = atan(d.z, d.x) / 6.2831853 + .5 + uProbe.y;
    vec2 uv = vec2(fract(az), acos(clamp(d.y, -1., 1.)) / S3PI);
    vec3 t = textureLod(tProbe, uv, 1.5).rgb; t = min(t * t * 8. * uProbeN, vec3(6.));
    vec3 shape = mix(vec3(luma(t)), t, .35);
    if (uProbe.z < .5 && d.y < 0.) shape = vec3(1.);
    c = base * mix(vec3(1.), shape, uProbe.x);
    gl_FragColor = vec4(max(c, 0.), 1.); return;
  }
  if (uSkyP.w > .5) { gl_FragColor = vec4(uHor, 1.); return; }
  float sd = dot(d, uSkySun);
  if (uSkyP.z < .99) {
    vec3 sky = c;
    if (uDisc.w > 0.) sky += stars(d) * uDisc.w * smoothstep(0., .25, d.y);
    if (uDisc.x > 0.) {
      float r = .012 * uDisc.y * (uDisc.z > .5 ? 1.6 : 1.4);
      float ang = acos(clamp(sd, -1., 1.));
      if (uDisc.z > .5) {
        if (ang < r * 1.2) {
          vec3 tx = normalize(cross(uSkySun, vec3(0, 1, 0))), ty = cross(tx, uSkySun);
          vec2 q = vec2(dot(d, tx), dot(d, ty)) / r; float l = length(q);
          float m = texture2D(tNoise, q * .25 + .3).r * .6 + texture2D(tCloud, q * .2).g * .4;
          float cres = smoothstep(.75, .95, length(q - vec2(.45, .2)));
          vec3 mc = vec3(1., .97, .9) * (.6 + .8 * m) * mix(.12, 2.2, cres);
          sky = mix(sky, mc, (1. - smoothstep(.95, 1., l)) * uDisc.x);
        }
        sky += uGlow * exp(-ang * 12.) * .25 * uDisc.x;
      } else {
        sky += uSunCol * uDisc.x * ((1. - smoothstep(r * .8, r, ang)) * 30. + exp(-ang * 30.) * 1.2);
      }
    }
    if (uCl.x > .01 && d.y > 0.) {
      vec2 p = d.xz / (d.y + .12);
      if (uCl.z > 0.) { float a = uCl.z * 2.5 * exp(-length(p) * .4) + uTime * .03 * uCl.z; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p; }
      vec2 q = p * .11 + vec2(uCl.w, uCl.w * .4);
      float n = cl(q);
      float cov = mix(.8, .2, uCl.x);
      float den = smoothstep(cov, cov + .3, n);
      #if CLOUDS > 0
      vec2 ls = normalize(uSkySun.xz + 1e-4) * .025;
      float sh = 0.;
      for (int i = 1; i <= CLOUDS + 1; i++) sh += smoothstep(cov, cov + .3, cl(q + ls * float(i)));
      float lit = exp(-sh * 1.6 / float(CLOUDS));
      #else
      float lit = 1. - den * .6;
      #endif
      float reach = .18;
      if (uGale > .01) { // a heavy deck lit through its thinner parts, reaching down to the horizon
        float big = texture2D(tCloud, q * .45 + .6).r, thin = 1. - smoothstep(.2, .85, n * .6 + big * .4), lump = smoothstep(.2, .8, cl(q * 1.3 + .21));
        lit = mix(lit, sat(thin * .8 + lump * .2) * mix(1.15, .7, sat(d.y * 1.5)), uGale); den = mix(den, 1., uGale); reach = mix(.18, .1, uGale);
      }
      vec3 cc = mix(uClDark, uClLit, lit) * uCl.y;
      cc += uGlow * uSkyP.y * pow(max(sd, 0.), 8.) * (1. - den * .6) * 1.2;
      float fade = smoothstep(.0, reach, d.y);
      // high wisps
      float wisp = smoothstep(.6, .95, texture2D(tCloud, p * vec2(.04, .1) + .5).b) * .25 * (1. - uCl.x);
      sky = mix(sky, uClLit * uCl.y, wisp * fade);
      sky = mix(sky, mix(cc, c, (1. - fade) * .7), den * fade * mix(.95, 1., uGale));
    }
    sky += uFlash * vec3(.6, .65, .9) * (.4 + .6 * texture2D(tNoise, d.xz / (d.y + .3) * .3).r);
    float fs = max(sd, 0.);
    sky = mix(sky, uFogC + uFogS * (pow(fs, 6.) * .7 + pow(fs, 32.) * .6), uHaze * (1. - smoothstep(-.02, mix(.14, .07, uGale), d.y)));
    c = mix(sky, c, uSkyP.z);
  }
  gl_FragColor = vec4(c, 1.);
}`;

export class Sky {
  constructor(renderer) {
    this.r = renderer;
    this.u = { ...S, tCloud: U(GREY), tNoise: G.tNoise, tProbe: U(GREY), uSunCol: C(), uClLit: C(), uClDark: C(), uFogC: G.uFogC, uFogS: G.uFogS,
      uProbeN: U(new THREE.Vector3(2, 2, 2)), uPAmb: C(), uPGnd: C(), uDisc: U(new THREE.Vector4()), uCl: U(new THREE.Vector4()), uProbe: U(new THREE.Vector4()),
      uTime: G.uTime, uFlash: U(0), uHaze: U(0.5), uGale: U(0) };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, defines: { CLOUDS: 2 },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: DOME });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; this.mesh.name = 'sky'; this.mesh.userData.s3skip = true;
    this.group = new THREE.Group(); this.group.name = 'gfx:sky'; this.group.add(this.mesh);
    this.makePuffs();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.holder = new THREE.Scene();
    this.ready = Promise.all([texture('assets/gfx/tex/cloud.webp', { keep: true, cap: 512 }).then(t => { this.u.tCloud.value = t; }),
      texture('assets/gfx/tex/puffs.webp', { keep: true, clamp: true, cap: 1536 }).then(t => { this.puffs.material.uniforms.tP.value = t; this.puffsOK = true; })]);
  }

  makePuffs() {
    const N = 28, r = rng(11), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(N * 4), list = [];
    for (let i = 0; i < N; i++) list.push([(i / N) * Math.PI * 2 * 3.0 + r() * 0.5, 0.05 + r() ** 1.6 * 0.32, 0.1 + r() * 0.16, i]);
    list.sort((p, q) => p[1] - q[1]); // low (far) first
    list.forEach((p, i) => a.set([p[0], p[1], p[2] * (0.7 + p[1] * 2), (i * 7) % N / N], i * 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    this.puffU = { ...S, tP: U(solid(0, 0, 0, 0)), uClLit: this.u.uClLit, uClDark: this.u.uClDark, uCl: this.u.uCl, uTime: G.uTime, uAmt: U(0), uFogC: G.uFogC };
    const m = new THREE.ShaderMaterial({ uniforms: this.puffU, transparent: true, depthWrite: false, depthTest: true,
      vertexShader: `attribute vec4 aC; uniform vec3 uSkySun; uniform float uTime, uAmt; varying vec2 vUv; varying vec4 vL; varying vec3 vDir;
        void main(){
          float az = aC.x + uTime * .004; float el = aC.y;
          vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
          vec3 rt = normalize(cross(d, vec3(0, 1, 0))), up = cross(rt, d);
          float vis = smoothstep(aC.w, aC.w + .15, uAmt);
          float s = aC.z * (.6 + .4 * vis);
          vec3 p = d + (rt * position.x * 1.5 + up * (position.y + .3)) * s;
          float side = dot(uSkySun, rt); float fl = side < 0. ? -1. : 1.;
          vec2 q = vec2(position.x * fl, -position.y) * .5 + .5; float k = floor(aC.w * 97.);
          vUv = (q * .98 + .01 + vec2(mod(k, 2.), mod(floor(k / 2.), 2.))) * .5;
          vL = vec4(clamp(uSkySun.y * 1.8 + .2, 0., 1.), clamp(abs(side) * 1.3 + .15 + max(-dot(uSkySun, d), 0.) * .4, 0., 1.2), smoothstep(.3, 1., dot(uSkySun, d)), vis * smoothstep(.0, .12, el + .04));
          vDir = p;
          vec4 cp = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(p, 1.); gl_Position = cp.xyww;
        }`,
      fragmentShader: COMMON + SKY_GLSL + `uniform sampler2D tP; uniform vec3 uClLit, uClDark, uFogC; uniform vec4 uCl; varying vec2 vUv; varying vec4 vL; varying vec3 vDir;
        void main(){ vec4 t = texture2D(tP, vUv); if (t.a < .01 || vL.w < .01) discard; vec3 l = t.rgb * t.rgb;
          float li = sat(l.r * vL.x * 1.1 + l.g * vL.y * .9); vec3 c = mix(uClDark * (.7 + .5 * l.b), uClLit * 1.15, li) * uCl.y;
          c += uGlow * uSkyP.y * vL.z * (1.2 - t.a) * 1.5 + uClLit * vL.z * (1. - t.a) * .6;
          vec3 d = normalize(vDir);
          c = mix(c, skyGrad(d), .08 + .45 * (1. - smoothstep(0., .16, d.y)));
          gl_FragColor = vec4(c, smoothstep(0., 1., t.a) * vL.w * .96); }` });
    this.puffs = new THREE.Mesh(g, m); this.puffs.frustumCulled = false; this.puffs.renderOrder = -100; this.puffs.name = 'clouds'; this.puffs.userData.reactive = false;
    this.group.add(this.puffs);
  }

  setQuality(q) { const n = Math.min(3, q.clouds); if (this.mat.defines.CLOUDS !== n) { this.mat.defines.CLOUDS = n; this.mat.needsUpdate = true; } this.q = q; }

  apply(L) {
    const u = this.u, set = (k, c, s = 1) => u[k].value.setRGB(c[0] * s, c[1] * s, c[2] * s);
    set('uZen', L.zenith); set('uHor', L.horizon); set('uGnd', L.ground); set('uGlow', L.glow);
    // a warm key on a night stage keeps its moon elsewhere in the sky
    const sd = L.moonLight > 0.5 ? [-0.5, 0.42, -0.75] : L.dir;
    u.uSkySun.value.set(sd[0], Math.max(sd[1], 0.02), sd[2]).normalize();
    u.uSkyP.value.set(L.flat ? 1 : L.skyK, L.glowK, L.backdrop, L.flat > 0.5 ? 1 : 0);
    set('uSunCol', L.sun); set('uClLit', L.cloudLit); set('uClDark', L.cloudDark);
    u.uDisc.value.set(L.disc, L.discSize, L.moon, L.stars);
    // fair-weather cover is carried by the puffs; heavy cover by the deck
    const deck = L.clouds > 0.6 ? L.clouds : L.clouds * 0.45;
    u.uCl.value.set(this.puffsOK && L.swirl < 0.1 ? deck : L.clouds, L.cloudK, L.swirl, u.uCl.value.w);
    u.uHaze.value = Math.min(1, 0.3 + L.fogD * 50) * (L.fogD > 0 ? 1 : 0); u.uGale.value = L.gale || 0;
    this.puffU.uAmt.value = L.clouds < 0.05 ? 0 : Math.min(1.1, L.clouds * 1.6);
    this.puffs.visible = !!this.puffsOK && L.backdrop < 0.5 && !L.flat && L.clouds > 0.05 && L.clouds < 0.9 && L.swirl < 0.1;
    this.drift = 0.002 * (0.5 + L.wind);
    this.L = L;
  }

  update(dt) { this.u.uCl.value.w += dt * (this.drift || 0.002); }

  loadProbe(name) { return texture(`assets/gfx/sky/${name}.webp`, { keep: true, clamp: true, wrapS: true, cap: 512 }); }

  // Bakes image-based light for look L. amb and gnd are linear radiance.
  async capture(L, amb, gnd) {
    const name = SKY[L.probe] ? L.probe : 'day', info = SKY[name], token = (this.token = (this.token || 0) + 1);
    let t = null; try { t = await this.loadProbe(name); } catch { /* gradient only */ }
    if (token !== this.token) return null;
    const u = this.u, shown = this.L;
    if (shown !== L) this.apply(L);
    u.tProbe.value = t || GREY;
    const m = info.mean, ml = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
    u.uProbeN.value.set(1 / Math.max(m[0], ml * 0.5), 1 / Math.max(m[1], ml * 0.5), 1 / Math.max(m[2], ml * 0.5)).lerp(new THREE.Vector3(1 / ml, 1 / ml, 1 / ml), 0.5);
    u.uPAmb.value.setRGB(...amb); u.uPGnd.value.setRGB(...gnd);
    const az = Math.atan2(L.dir[2], L.dir[0]) / (Math.PI * 2) + 0.5;
    u.uProbe.value.set(t ? L.probeMix : 0, info.room ? 0 : 0.5 - az, info.room ? 1 : 0, 1);
    const keep = u.uSkyP.value.w; u.uSkyP.value.w = 0;
    this.holder.add(this.mesh);
    const rt = this.pmrem.fromScene(this.holder, 0.03, 0.1, 50);
    this.group.add(this.mesh); u.uProbe.value.w = 0; u.uSkyP.value.w = keep;
    if (shown && shown !== L) this.apply(shown);
    this.envRT?.dispose(); this.envRT = rt;
    return rt.texture;
  }
}
