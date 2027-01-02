// HDR post chain: occlusion, contact shadows, bounce light, volumetric light, height fog,
// bokeh depth of field, bloom, eye adaptation, ACES and the grade with every `post` channel.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_COMMON, GLSL_FOG, FSQ_VERT } from './shared.js';
import { fullscreen } from './sky.js';
import { TONE_GAIN } from './look.js';
import { Temporal } from './taa.js';

const u = value => ({ value });
const v2 = () => u(new THREE.Vector2()), v3 = (x = 0, y = 0, z = 0) => u(new THREE.Vector3(x, y, z)), v4 = (x = 0, y = 0, z = 0, w = 0) => u(new THREE.Vector4(x, y, z, w));
const HEAD = `precision highp float; varying vec2 vUv; ${GLSL_COMMON}
#define sat s2Sat
#define luma s2Luma
vec3 safe(vec3 c){ return (c.r == c.r && c.g == c.g && c.b == c.b) ? clamp(c, 0., 300.) : vec3(0.); }\n`;
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF, uTan, uOff;
float linZ(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 vdir(vec2 uv){ return vec3((uv * 2. - 1.) * uTan + uOff, -1.); }
vec3 vpos(vec2 uv){ return vdir(uv) * linZ(texture2D(tDepth, uv).x); }
vec2 vuv(vec3 p){ return (p.xy / -p.z - uOff) / uTan * .5 + .5; }
#define SKY(d) (d >= .999999)
`;
const NORMAL = `
vec3 vnorm(vec2 uv, vec3 p, vec2 px){
  vec3 pr = vpos(uv + vec2(px.x, 0)), pl = vpos(uv - vec2(px.x, 0)), pu = vpos(uv + vec2(0, px.y)), pd = vpos(uv - vec2(0, px.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl, dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 c = cross(dx, dy); return dot(c, c) > 1e-24 ? normalize(c) : vec3(0., 0., 1.);
}`;
const LAMPS = n => `
uniform vec4 uLamp[${n}]; uniform vec3 uLampC[${n}];
vec3 lamps(vec3 ro, vec3 rd, float dist){
  vec3 acc = vec3(0.);
  for (int i = 0; i < ${n}; i++) {
    vec4 L = uLamp[i]; if (L.w <= 0.) continue;
    vec3 q = L.xyz - ro; float tc = dot(q, rd), h2 = max(dot(q, q) - tc * tc, 0.), R2 = L.w * L.w;
    if (h2 >= R2) continue;
    float hw = sqrt(R2 - h2), a = max(tc - hw, 0.), b = min(tc + hw, dist);
    if (b <= a) continue;
    float h = sqrt(h2 + 1.2), win = 1. - h2 / R2;
    acc += uLampC[i] * (atan((b - tc) / h) - atan((a - tc) / h)) / h * win * win;
  }
  return acc;
}`;
const TONE = `
vec3 aces(vec3 c){
        c *= ${TONE_GAIN.toFixed(5)};
        c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
        c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
        return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
      }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`;
// Circle of confusion in -1..1 (negative in front of the focus).
const COC = `
uniform vec4 uDof; // focus, strength, max radius (fraction of height), far-only
uniform vec2 uSlab; // metres kept sharp in front of and behind the focus
float coc(float z){
  float f = uDof.x;
  // the subject and anyone beside it stay sharp
  float e = z < f ? min(z - (f - uSlab.x), 0.) : max(z - (f + uSlab.y), 0.);
  float c = e / max(z, 1e-3);
  float band = mix(.06, .6, uDof.w);
  c = sign(c) * max(abs(c) - band, 0.) / (1. - band);
  if (c < 0.) c *= (1. - uDof.w) * .8;
  return clamp(c * uDof.y * 2.2, -1., 1.);
}`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.fs = fullscreen(); this.targets = []; this.mats = [];
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    const ldr = { ...hdr, type: THREE.UnsignedByteType };
    const T = (o = hdr) => { const t = new THREE.WebGLRenderTarget(4, 4, o); this.targets.push(t); return t; };
    const P = (f, un, x) => { const m = pass(f, un, x); this.mats.push(m); return m; };
    this.scene = T({ ...hdr, depthBuffer: true, samples: q.msaa || 0 });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.lit = T(); this.ldr = T(ldr); this.fxRT = T(); this.drawVolumes = null; this.drawFx = null; this.layerRT = null; this.mk = T;
    this.mips = Array.from({ length: q.bloom || 0 }, () => T());
    this.aoRT = q.ao ? [T(ldr), T(ldr)] : null;
    this.giRT = q.gi && q.ao ? [T(), T()] : null;
    this.volRT = q.vol ? [T(), T()] : null;
    this.dofRT = q.dof ? [T(), T(), T()] : null;
    this.lumRT = T(); this.lumRT.setSize(16, 16);
    const one = { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.expRT = [T(one), T(one)]; this.expRT.forEach(t => t.setSize(1, 1)); this.expI = 0;

    const NL = Math.max(1, Math.min(q.lights || 0, 6)); this.NL = NL;
    this.common = { tDepth: u(this.scene.depthTexture), uNF: u(new THREE.Vector2(0.1, 3000)), uTan: v2(), uOff: v2() };
    this.g = {
      uCamW: u(new THREE.Matrix4()), uCamP: v3(), uSunV: v3(0, 1, 0), uSunL: v3(), uSunS: v4(),
      uOcc: v4(1, 0.5, 0.6, 0), // ao, contact shadow, bounce, lamp haze
      uAir: v4(0, 60, 0, 0.05), // density, reach, base height, falloff
      uDapple: u(0), uPhase: u(0), uScale: u(1), uFar: v4(0, 0, 0, 0), uChroma: u(0), uMotion: u(1),
      tShadow: u(null), uShadowM: u(new THREE.Matrix4()), tShadow2: u(null), uShadowM2: u(new THREE.Matrix4()), uHasShadow: v2(),
      uLamp: u(Array.from({ length: NL }, () => new THREE.Vector4())), uLampC: u(Array.from({ length: NL }, () => new THREE.Color())),
      s2Fog: U.s2Fog, s2FogP: U.s2FogP, s2FogSun: U.s2FogSun, s2SunDir: U.s2SunDir, s2Noise: U.s2Noise, s2Time: U.s2Time,
      uDof: v4(10, 0, 0.012, 0), uSlab: u(new THREE.Vector2(0.3, 0.3)),
      uExp: u(1), uAdapt: v4(0.3, 0.5, 1, 0), // target, strength, blend, unused
      uBloom: u(0.06), uThr: u(new THREE.Vector2(1.2, 0.6)),
      uLook: v4(1, 1, 0.3, 0.01), uShade: v3(1, 1, 1), uHigh: v3(1, 1, 1), uGain: v3(1, 1, 1), uLift: u(0),
      uFxA: v4(), uFxB: v4(), uFxC: v4(), // desat blur hurt dream | magic tv sepia dizzy | flash whiteout fade slow
      uFlashC: v3(1, 1, 1), uFadeC: v3(), uClock: u(0), uAsp: u(1), uPx: v2(), uUnder: v4(),
    };
    const G = this.g, C = this.common;

    // ---- ambient occlusion from horizons, plus a short screen-space shadow toward the sun
    const DIRS = q.ao > 2 ? 4 : q.ao > 1 ? 3 : 2, STEPS = q.ao > 1 ? 5 : 4, CS = q.ao > 1 ? 10 : 6;
    this.ao = P(DEPTH + NORMAL + `
      uniform vec2 uPx; uniform vec3 uSunV; uniform vec4 uOcc; uniform float uScale, uPhase;
      void main(){
        float d = texture2D(tDepth, vUv).x;
        if (SKY(d)) { gl_FragColor = vec4(1.); return; }
        vec3 p = vdir(vUv) * linZ(d), n = vnorm(vUv, p, uPx), V = normalize(-p);
        float z = -p.z, rad = clamp(z * .12, .5 * uScale, 3. * uScale);
        vec2 sr = min(rad / (z * uTan) * .5, vec2(.12));
        float j = s2Ign(gl_FragCoord.xy + uPhase * 5.588238), j2 = s2Ign(gl_FragCoord.xy + 17. + uPhase * 5.588238);
        float vis = 0.;
        for (int i = 0; i < ${DIRS}; i++) {
          float a = (float(i) + j) / ${DIRS}. * 3.14159; vec2 dir = vec2(cos(a), sin(a));
          vec3 dv = vec3(dir, 0.), ax = normalize(cross(dv, V)), pn = n - ax * dot(n, ax);
          float pl = length(pn); vec3 t = cross(V, ax);
          float cn = clamp(dot(pn, V) / max(pl, 1e-4), -1., 1.), na = sign(dot(pn, t)) * acos(cn);
          vec2 hc = vec2(-1.);
          for (int s = 0; s < ${STEPS}; s++) {
            float k = (float(s) + j2 + .5) / ${STEPS}.; k *= k; vec2 o = dir * max(sr * k, uPx * 1.5);
            vec3 s1 = vpos(vUv + o) - p, s2 = vpos(vUv - o) - p; float l1 = length(s1), l2 = length(s2);
            hc.x = max(hc.x, mix(-1., dot(s1, V) / max(l1, 1e-4), sat(1.5 - l1 / rad)));
            hc.y = max(hc.y, mix(-1., dot(s2, V) / max(l2, 1e-4), sat(1.5 - l2 / rad)));
          }
          float h1 = na + min(acos(clamp(hc.x, -1., 1.)) - na, 1.5708), h0 = na + max(-acos(clamp(hc.y, -1., 1.)) - na, -1.5708);
          float sn = sin(na);
          vis += pl * .25 * ((-cos(2. * h0 - na) + cn + 2. * h0 * sn) + (-cos(2. * h1 - na) + cn + 2. * h1 * sn));
        }
        float ao = mix(pow(sat(vis / ${DIRS}.), 1.6), 1., smoothstep(50. * uScale, 120. * uScale, z));
        float cs = 1.;
        if (uOcc.y > 0. && z < 30. * uScale && dot(n, uSunV) > .05) {
          float len = clamp(z * .05, .2, 1.) * uScale, st = len / ${CS}.;
          vec3 q0 = p + n * (.015 + z * .003) + uSunV * st * j;
          for (int i = 0; i < ${CS}; i++) {
            vec3 q = q0 + uSunV * st * float(i);
            float dz = linZ(texture2D(tDepth, vuv(q)).x) + q.z;
            if (dz < -(.01 + z * .002) && dz > -(.2 + z * .015) * uScale) { cs = float(i) / ${CS}.; break; }
          }
          cs = mix(1., cs, uOcc.y * (1. - smoothstep(18. * uScale, 30. * uScale, z)));
        }
        gl_FragColor = vec4(mix(1., ao, uOcc.x), cs, 1., 1.);
      }`, { ...C, uPx: v2(), uSunV: G.uSunV, uOcc: G.uOcc, uScale: G.uScale, uPhase: G.uPhase });
    this.blur = P(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z = linZ(texture2D(tDepth, vUv).x); vec4 s = vec4(0.); float w = 0.;
        for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) {
          vec2 uv = vUv + (vec2(i, j) - .5) * uPx * 1.3; float zz = linZ(texture2D(tDepth, uv).x);
          float k = exp(-abs(zz - z) / (z * .04 + 1e-3)); s += texture2D(tSrc, uv) * k; w += k;
        }
        gl_FragColor = s / max(w, 1e-4);
      }`, { ...C, tSrc: u(null), uPx: v2() });

    // ---- one bounce gathered from the screen
    const GS = q.gi > 1 ? 14 : 10;
    this.gi = P(DEPTH + NORMAL + `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uScale, uPhase;
      void main(){
        float d = texture2D(tDepth, vUv).x;
        if (SKY(d)) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
        vec3 p = vdir(vUv) * linZ(d), n = vnorm(vUv, p, uPx * 2.);
        float z = -p.z, rad = clamp(z * .35, 1.5 * uScale, 8. * uScale);
        vec2 sr = min(rad / (z * uTan) * .5, vec2(.25));
        float rot = s2Ign(gl_FragCoord.xy + uPhase * 5.588238) * 6.283; vec3 acc = vec3(0.);
        for (int i = 0; i < ${GS}; i++) {
          float t = (float(i) + .5) / ${GS}., a = rot + float(i) * 2.4;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * sr * (.1 + .9 * t);
          if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) continue;
          float d2 = texture2D(tDepth, uv).x; if (SKY(d2)) continue;
          vec3 s = vdir(uv) * linZ(d2) - p; float l = length(s) + 1e-3;
          acc += min(safe(texture2D(tSrc, uv).rgb), 4.) * sat(dot(n, s) / l - .1) * (1. - smoothstep(rad * .3, rad * 1.6, l));
        }
        gl_FragColor = vec4(acc / ${GS}. * 3. * (1. - smoothstep(40., 100., z)), 1.);
      }`, { ...C, tSrc: u(this.scene.texture), uPx: v2(), uScale: G.uScale, uPhase: G.uPhase });

    // ---- light in the air
    const VS = q.vol || 1;
    this.vol = P(DEPTH + LAMPS(NL) + `
      uniform highp sampler2D tShadow, tShadow2, s2Noise, tSrc; uniform mat4 uShadowM, uShadowM2, uCamW; uniform vec2 uHasShadow;
      uniform vec3 uCamP, s2SunDir, uSunL; uniform vec4 uAir, uOcc, uSunS; uniform float s2Time, uDapple, uAsp, uPhase;
      float lit(vec3 w){
        vec3 s = (uShadowM * vec4(w, 1.)).xyz;
        if (uHasShadow.x > 0. && s.x > 0. && s.y > 0. && s.x < 1. && s.y < 1. && s.z < 1.) return step(s.z - .0005, texture2D(tShadow, s.xy).r);
        s = (uShadowM2 * vec4(w, 1.)).xyz;
        if (uHasShadow.y > 0. && s.x > 0. && s.y > 0. && s.x < 1. && s.y < 1. && s.z < 1.) return step(s.z - .0005, texture2D(tShadow2, s.xy).r);
        return 1.;
      }
      void main(){
        float d = texture2D(tDepth, vUv).x; vec3 vp = vdir(vUv) * linZ(d); float dist = SKY(d) ? 1e4 : length(vp);
        vec3 rd = normalize(mat3(uCamW) * vp), acc = vec3(0.);
        float j = s2Ign(gl_FragCoord.xy + uPhase * 5.588238);
        if (uAir.x > 0.) {
          float len = min(dist, uAir.y), st = len / ${VS}., sum = 0.;
          for (int i = 0; i < ${VS}; i++) {
            vec3 w = uCamP + rd * ((float(i) + j) * st);
            float l = lit(w);
            if (uDapple > 0.) { vec2 q = w.xz - s2SunDir.xz / max(s2SunDir.y, .2) * w.y; l *= mix(1., smoothstep(.45, .65, textureLod(s2Noise, q * .045, 0.).g) * 1.6, uDapple); }
            float h = exp(-max(w.y - uAir.z, 0.) * uAir.w);
            sum += l * h * (.55 + .9 * textureLod(s2Noise, w.xz * .03 + w.y * .02 + s2Time * .004, 0.).r);
          }
          float mu = dot(rd, s2SunDir), g = .65;
          float ph = min((1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5), 4.) * .1 + .03;
          acc += uSunL * sum * st * uAir.x * ph;
        }
        if (uOcc.w > 0.) acc += lamps(uCamP, rd, dist) * uOcc.w;
        if (uSunS.w > 0.) {
          vec2 dl = (uSunS.xy - vUv) / 20. * .85, uv = vUv + dl * j; float r = 0., w = 1.;
          for (int i = 0; i < 20; i++) {
            vec2 dd = (uv - uSunS.xy) * vec2(uAsp, 1.);
            r += step(.999999, texture2D(tDepth, uv).x) * exp(-dot(dd, dd) * 10.) * w; w *= .94; uv += dl;
          }
          acc += uSunL * r / 20. * uSunS.w * .12;
        }
        gl_FragColor = vec4(min(safe(acc), 20.), 1.);
      }`, { ...C, ...G, tSrc: u(this.scene.texture) });

    // ---- everything that happens between surface and lens
    const defs = {}; if (this.aoRT) defs.AO = 1; if (this.giRT) defs.GI = 1; if (this.volRT) defs.VOL = 1;
    this.atmos = P(DEPTH + GLSL_FOG + (this.volRT ? '' : LAMPS(NL)) + `
      uniform sampler2D tSrc, tAO, tGI, tVol, tFx, tLayer; uniform float uFxOn, uLayerOn; uniform mat4 uCamW; uniform vec3 uCamP, s2FogSun, s2SunDir; uniform vec4 s2Fog, s2FogP, uOcc, uUnder, uFar;
      void main(){
        vec3 c = safe(texture2D(tSrc, vUv).rgb);
        float d = texture2D(tDepth, vUv).x; vec3 vp = vdir(vUv) * linZ(d); vec3 rd = normalize(mat3(uCamW) * vp); float dist = length(vp);
        if (!SKY(d)) {
          #ifdef AO
          vec2 o = texture2D(tAO, vUv).rg; float l = luma(c);
          #ifdef GI
          vec3 alb = mix(vec3(.35), c / (l + .02) * .35, .6) * (.6 + .8 * sat(l * 2.));
          vec3 bounce = texture2D(tGI, vUv).rgb * alb * uOcc.z * o.r;
          #endif
          c *= mix(o.r, 1., .15 + .7 * sat(l * .6 - .6));
          c *= mix(o.g, 1., sat(l * .5 - 1.5));
          #ifdef GI
          c += bounce;
          #endif
          #endif
          if (s2Fog.a > 0.) {
            // seen from indoors, the far world takes the haze of the sky outside
            float away = uFar.a * smoothstep(35., 160., dist);
            float amt = mix(s2FogAmount(uCamP, rd, dist, s2Fog, s2FogP), min(1. - exp(-max(dist - 40., 0.) * .0016), .7), away);
            c = mix(c, s2FogColor(rd, mix(s2Fog.rgb, uFar.rgb, away), s2FogSun, s2SunDir), amt);
          }
        } else dist = 1e4;
        #ifdef VOL
        c += texture2D(tVol, vUv).rgb;
        #else
        if (uOcc.w > 0.) c += lamps(uCamP, rd, dist) * uOcc.w;
        #endif
        if (uFxOn > 0.) { vec4 v = texture2D(tFx, vUv); c = c * (1. - v.a) + v.rgb; }
        if (uLayerOn > 0.) { vec4 v = texture2D(tLayer, vUv); c = c * (1. - sat(v.a)) + safe(v.rgb); }
        if (uUnder.a > 0.) c = mix(c * uUnder.rgb * 2., uUnder.rgb, 1. - exp(-min(dist, 200.) * uUnder.a));
        gl_FragColor = vec4(c, 1.);
      }`, { ...C, ...G, tSrc: u(this.scene.texture), tAO: u(null), tGI: u(null), tVol: u(null), tFx: u(this.fxRT.texture), uFxOn: u(0), tLayer: u(null), uLayerOn: u(0) }, { defines: defs });

    // ---- depth of field
    const DN = q.dof || 8;
    this.dofPre = P(DEPTH + COC + `
      uniform sampler2D tSrc, tLayer; uniform vec2 uPx; uniform float uLayerOn;
      void main(){
        vec3 c = vec3(0.); float k = 0., wsum = 0.;
        for (int i = 0; i < 4; i++) {
          vec2 uv = vUv + vec2(i & 1, i >> 1) * uPx - uPx * .5;
          vec3 s = texture2D(tSrc, uv).rgb; float cc = coc(linZ(texture2D(tDepth, uv).x));
          // effects have no depth of their own: blur what lies behind them and lay them back on afterwards
          if (uLayerOn > 0.) { vec4 v = texture2D(tLayer, uv); s = max(s - safe(v.rgb), 0.) / max(1. - sat(v.a), .3); }
          s = min(s, 24.);
          float w = 1. / (1. + luma(s) * .25); c += s * w; wsum += w; k = i == 0 ? cc : min(k, cc);
        }
        gl_FragColor = vec4(c / wsum, k);
      }`, { ...C, uDof: G.uDof, uSlab: G.uSlab, tSrc: u(this.lit.texture), uPx: v2(), tLayer: u(null), uLayerOn: u(0) });
    this.dofGather = P(COC + `
      uniform sampler2D tSrc; uniform float uAsp; uniform float uTexel;
      void main(){
        vec4 m = texture2D(tSrc, vUv);
        float R = uDof.z; vec2 asp = vec2(1. / uAsp, 1.);
        vec3 bg = m.rgb, fg = vec3(0.); float bw = 1., fw = 0., cover = 0.;
        float rot = s2Ign(gl_FragCoord.xy) * 6.283, mc = abs(m.a);
        for (int i = 0; i < ${DN}; i++) {
          float t = sqrt((float(i) + .5) / ${DN}.), a = rot + float(i) * 2.39996;
          vec4 s = texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * t * R * asp);
          float sc = abs(s.a), w = 1. + min(luma(s.rgb), 6.) * .35;
          if (s.a < -.02 && s.a < m.a + .05) {
            // foreground spreads over what lies behind it
            float k = smoothstep(t - .08, t + .08, sc);
            fg += s.rgb * k * w; fw += k * w; cover += k / max(sc * sc, .05);
          } else {
            float lim = min(sc, mc);
            float k = smoothstep(t - .08, t + .08, lim) * w;
            bg += s.rgb * k; bw += k;
          }
        }
        bg /= bw; float fa = sat(cover / ${DN}.);
        if (m.a < -.02) fa = max(fa, sat(mc * 3.));
        vec3 f = fw > 0. ? fg / fw : bg;
        gl_FragColor = vec4(mix(bg, f, fa), fa);
      }`, { uDof: G.uDof, uSlab: G.uSlab, tSrc: u(null), uAsp: G.uAsp, uTexel: u(0) });
    this.dofFill = P(`
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        vec4 c = texture2D(tSrc, vUv) * 2.;
        c += texture2D(tSrc, vUv + uPx * vec2(1, 1)) + texture2D(tSrc, vUv + uPx * vec2(-1, 1)) + texture2D(tSrc, vUv + uPx * vec2(1, -1)) + texture2D(tSrc, vUv + uPx * vec2(-1, -1));
        gl_FragColor = c / 6.;
      }`, { tSrc: u(null), uPx: v2() });

    // ---- bloom
    this.down = P(`
      uniform sampler2D tSrc; uniform vec2 uPx, uThr; uniform float uFirst, uExp;
      vec3 S(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb; }
      void main(){
        vec3 a = S(-2., 2.), b = S(0., 2.), c = S(2., 2.), d = S(-2., 0.), e = S(0., 0.), f = S(2., 0.), g = S(-2., -2.), h = S(0., -2.), i = S(2., -2.);
        vec3 j = S(-1., 1.), k = S(1., 1.), l = S(-1., -1.), m = S(1., -1.), o;
        if (uFirst > .5) {
          vec3 q0 = (j + k + l + m) * .25, q1 = (a + b + d + e) * .25, q2 = (b + c + e + f) * .25, q3 = (d + e + g + h) * .25, q4 = (e + f + h + i) * .25;
          float w0 = 2. / (1. + luma(q0)), w1 = 1. / (1. + luma(q1)), w2 = 1. / (1. + luma(q2)), w3 = 1. / (1. + luma(q3)), w4 = 1. / (1. + luma(q4));
          o = min((q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4), 60.) * uExp;
          float br = max(o.r, max(o.g, o.b)), soft = clamp(br - uThr.x + uThr.y, 0., 2. * uThr.y); soft = soft * soft / (4. * uThr.y + 1e-4);
          // a little of everything glows, as through a soft filter
          o = o * (max(soft, br - uThr.x) / max(br, 1e-4)) + o * .06;
        } else o = e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125;
        gl_FragColor = vec4(o, 1.);
      }`, { tSrc: u(null), uPx: v2(), uFirst: u(0), uThr: G.uThr, uExp: G.uExp });
    this.up = P(`
      uniform sampler2D tSrc; uniform vec2 uPx;
      vec3 S(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb; }
      void main(){ gl_FragColor = vec4((S(0., 0.) * 4. + (S(1., 0.) + S(-1., 0.) + S(0., 1.) + S(0., -1.)) * 2. + S(1., 1.) + S(-1., 1.) + S(1., -1.) + S(-1., -1.)) / 16., 1.); }`,
    { tSrc: u(null), uPx: v2() }, { blending: THREE.AdditiveBlending, transparent: true });

    // ---- eye adaptation
    this.meter = P(TONE + `
      uniform sampler2D tSrc; uniform vec3 uShade, uHigh, uGain;
      void main(){
        float s = 0., ch = 0.;
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
          vec3 q = max(texture2D(tSrc, vUv + (vec2(i, j) - 1.5) / 64.).rgb, 0.); float l = luma(q);
          s += log(clamp(l, .004, 6.));
          if ((i + j) % 2 == 0) {
            // saturation as it will show on screen
            vec3 o = toSRGB(aces(q * mix(uShade, uHigh, smoothstep(.02, .8, l)) * uGain));
            float hi = max(o.r, max(o.g, o.b)), lo = min(o.r, min(o.g, o.b));
            ch += (hi - lo) / max(hi, .02);
          }
        }
        vec2 c = vUv - .5; gl_FragColor = vec4(s / 16., 1.2 - dot(c, c) * 2.5, ch / 8., 1.);
      }`, { tSrc: u(this.lit.texture), uShade: G.uShade, uHigh: G.uHigh, uGain: G.uGain });
    this.adapt = P(`
      uniform sampler2D tSrc, tPrev; uniform vec4 uAdapt; uniform float uChroma;
      void main(){
        float s = 0., w = 0., ch = 0.;
        for (int i = 0; i < 16; i += 1) for (int j = 0; j < 16; j += 1) { vec3 m = texelFetch(tSrc, ivec2(i, j), 0).rgb; s += m.r * m.g; ch += m.b * m.g; w += m.g; }
        float avg = s / w; ch /= w;
        float want = clamp((log(uAdapt.x) - avg) * uAdapt.y, -1., 1.1);
        // rein in frames far louder than the film, lift very dull ones a little
        float calm = uChroma > 0. ? clamp(pow(uChroma / max(ch, .1), 1.6), .55, 1.15) : 1.;
        vec3 prev = texelFetch(tPrev, ivec2(0), 0).rgb;
        if (!(prev.r == prev.r)) prev.r = want;
        if (!(prev.b > .1)) prev.b = calm;
        gl_FragColor = vec4(mix(prev.r, want, uAdapt.z), avg, mix(prev.b, calm, uAdapt.z), ch);
      }`, { tSrc: u(this.lumRT.texture), tPrev: u(null), uAdapt: G.uAdapt, uChroma: G.uChroma });

    // ---- grade
    const gd = {}; if (this.mips.length) gd.BLOOM = 1; if (this.dofRT) gd.DOF = 1;
    this.comp = P(DEPTH + COC + TONE + `
      uniform sampler2D tSrc, tBloom, tSoft, tDof, tExp, s2Noise, tLayer;
      uniform float uExp, uBloom, uLift, uClock, uAsp, uDofOn, uMotion, uLayerOn; uniform vec2 uPx;
      uniform vec4 uLook, uFxA, uFxB, uFxC; uniform vec3 uShade, uHigh, uGain, uFlashC, uFadeC;
      
      vec3 softAt(vec2 uv){
        #ifdef BLOOM
        return texture2D(tSoft, uv).rgb;
        #else
        return texture2D(tSrc, uv).rgb;
        #endif
      }
      vec3 blurred(vec2 uv, float r){
        vec3 a = vec3(0.); float rot = s2Ign(gl_FragCoord.xy) * 6.283;
        for (int i = 0; i < 12; i++) { float t = sqrt((float(i) + .5) / 12.), an = rot + float(i) * 2.4; a += min(texture2D(tSrc, uv + vec2(cos(an) / uAsp, sin(an)) * t * r).rgb, 16.); }
        return a / 12.;
      }
      void main(){
        float desat = uFxA.x, blur = uFxA.y, hurt = uFxA.z, dream = uFxA.w, magic = uFxB.x, tv = uFxB.y, sepia = uFxB.z, dizzy = uFxB.w;
        vec2 uv = vUv, cc = vUv - .5; float r2 = dot(cc, cc), T = uClock;
        if (dizzy > 0.) {
          float an = sin(T * 1.7) * .12 * dizzy * (1. - r2 * 1.5); float cs = cos(an), sn = sin(an);
          vec2 q = cc * vec2(uAsp, 1.); q = mat2(cs, sn, -sn, cs) * q; uv = q / vec2(uAsp, 1.) * (1. - .06 * dizzy) + .5;
          uv += vec2(sin(uv.y * 9. + T * 3.), cos(uv.x * 8. + T * 2.4)) * .008 * dizzy;
        }
        if (dream > 0.) uv += vec2(sin(uv.y * 6. + T * 1.3), cos(uv.x * 5. + T)) * .004 * dream * uMotion;
        if (tv > 0.) {
          vec2 q = cc * (1. + r2 * .18 * tv); uv = mix(uv, q * .96 + .5 + (uv - vUv), tv);
          float ln = floor(uv.y * 240.); uv.x += (s2Hash(vec2(ln, floor(T * 24.))) - .5) * .0015 * tv * uMotion;
        }
        vec3 c = texture2D(tSrc, uv).rgb;
        #ifdef DOF
        if (uDofOn > 0.) {
          vec4 b = texture2D(tDof, uv); float k = abs(coc(linZ(texture2D(tDepth, uv).x)));
          if (uLayerOn > 0.) { vec4 v = texture2D(tLayer, uv); b.rgb = b.rgb * (1. - sat(v.a)) + safe(v.rgb); }
          c = mix(c, b.rgb, smoothstep(.04, .3, max(k, b.a)));
        }
        #endif
        if (dizzy > 0.) { vec2 o = vec2(cos(T * 2.1), sin(T * 1.6)) * .018 * dizzy; c = mix(c, (texture2D(tSrc, uv + o).rgb + texture2D(tSrc, uv - o).rgb) * .5, .6 * sat(dizzy)); }
        if (tv > 0.) { vec2 o = vec2(.0025 * tv, 0.); c.r = mix(c.r, texture2D(tSrc, uv + o).r, .8); c.b = mix(c.b, texture2D(tSrc, uv - o).b, .8); }
        if (blur > 0.) c = mix(c, blurred(uv, .02 * blur), sat(blur * 4.));
        if (dream > 0.) c = mix(c, blurred(uv, .018), dream * (.25 + .75 * smoothstep(.02, .3, r2)));
        vec3 ad = texelFetch(tExp, ivec2(0), 0).rgb; float ex = uExp * exp(ad.r);
        c *= ex;
        #ifdef BLOOM
        vec3 bl = texture2D(tBloom, uv).rgb * (ex / uExp) / ${Math.max(1, this.mips.length)}.;
        c += bl * uBloom * 2.2;
        c += bl * (dream * .5 + magic * .35);
        #endif
        if (dream > 0.) c = c * mix(vec3(1.), vec3(1.08, 1., 1.12), dream) + vec3(.05, .035, .07) * dream;
        if (magic > 0.) {
          // drifting glints and an iridescent wash toward the edges
          vec2 g = vec2(vUv.x * uAsp, vUv.y) * 14. + vec2(0., -T * .6); vec2 id = floor(g), f = fract(g) - .5;
          float h = s2Hash(id); vec2 o = (vec2(s2Hash(id + 3.1), s2Hash(id + 7.7)) - .5) * .6; vec2 q = abs(f - o);
          float tw = pow(.5 + .5 * sin(T * 4. + h * 50.), 3.) * step(.72, h);
          float star = max(exp(-q.x * 60.) * exp(-q.y * 9.), exp(-q.y * 60.) * exp(-q.x * 9.)) + exp(-dot(q, q) * 300.);
          vec3 hue = .5 + .5 * cos(6.283 * (h + T * .1 + vec3(0., .33, .67)));
          float edge = smoothstep(.05, .45, r2);
          c += mix(vec3(1., .8, 1.), hue, .5) * star * tw * magic * (.3 + edge) * 1.5;
          vec3 wash = .5 + .5 * cos(6.283 * (atan(cc.y, cc.x) / 6.283 + T * .08 + vec3(.8, .45, .1)));
          c = mix(c, c * vec3(1.1, .92, 1.15), magic * .6) + mix(vec3(.8, .4, 1.), wash, .5) * edge * magic * .25;
        }
        // grade in scene light
        float L = luma(c);
        c *= mix(uShade, uHigh, smoothstep(.02, .8, L)) * uGain;
        L = luma(c);
        float satNow = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        // vibrance: muted colours gain more than loud ones
        float sk = uLook.x * ad.b, loud = sat(satNow / (max(c.r, max(c.g, c.b)) + .01));
        float s = sk > 1. ? 1. + (sk - 1.) * (1.3 - sat(satNow / (L + .05)) * .8) : 1. - (1. - sk) * (.7 + .4 * loud);
        c = max(mix(vec3(L), c, s * (1. - desat) * (1. - uFxC.w * .25) * (1. - hurt * .4)), 0.);
        c = c * (1. + uFlashC * uFxC.x * 1.5) + uFlashC * uFxC.x * .5;
        c = aces(c);
        float vg = smoothstep(.95, .25, length(cc * vec2(1., .9)) * 1.15);
        c *= mix(1., vg, sat(uLook.z));
        if (hurt > 0.) c = mix(c, vec3(.45, .03, .02), sat(hurt * smoothstep(.06, .45, r2) * .8));
        if (dream > 0.) c = mix(c, vec3(1., .95, 1.), dream * smoothstep(.12, .5, r2) * .6);
        c = toSRGB(c);
        // contrast around the mid grey, eased at both ends
        vec3 sc = c * c * (3. - 2. * c);
        c = clamp(uLook.y > 1. ? mix(c, sc, (uLook.y - 1.) * 2.5) : .45 + (c - .45) * uLook.y, 0., 1.);
        c = uLift + c * (1. - uLift);
        if (sepia > 0.) { float l = luma(c); c = mix(c, clamp(vec3(l * 1.12 + .04, l * .95 + .02, l * .72), 0., 1.), sepia); }
        if (tv > 0.) {
          float l = luma(c); vec3 t = mix(vec3(l), c, .8); t = clamp((t - .5) * 1.12 + .52, 0., 1.) * vec3(.97, 1.02, 1.03);
          t *= .9 + .1 * sin(vUv.y * 900.) ; t *= 1. - .06 * smoothstep(.0, .1, abs(fract(vUv.y * .5 - T * .15) - .5) ) ;
          t += (s2Hash(vUv * 500. + fract(T) * 91.) - .5) * .08;
          vec2 e = abs(cc) * 2.; t *= 1. - smoothstep(.9, 1.02, pow(pow(e.x, 6.) + pow(e.y, 6.), 1. / 6.));
          c = mix(c, t, sat(tv));
        }
        c += (s2Hash(gl_FragCoord.xy + fract(T * 7.13) * 311.) - .5) * (uLook.w + .004) * (1. - abs(luma(c) * 2. - 1.) * .5);
        c = mix(c, vec3(1.), sat(uFxC.y));
        c = mix(c, uFadeC, sat(uFxC.z));
        gl_FragColor = vec4(c, luma(c));
      }`, { ...C, ...G, tSrc: u(this.lit.texture), tBloom: u(null), tSoft: u(null), tDof: u(null), tExp: u(null), uDofOn: u(0), tLayer: u(null), uLayerOn: u(0) }, { defines: gd });

    this.fxaa = P(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp, uOn;
      float A(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uPx).a; }
      void main(){
        vec4 M = texture2D(tSrc, vUv); vec3 c = M.rgb;
        float nw = A(-1., -1.), ne = A(1., -1.), sw = A(-1., 1.), se = A(1., 1.);
        float mn = min(M.a, min(min(nw, ne), min(sw, se))), mx = max(M.a, max(max(nw, ne), max(sw, se)));
        if (uOn > 0. && mx - mn > max(.03, mx * .1)) {
          vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
          float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * .03125, 1. / 128.));
          dir = clamp(dir * rcp, -8., 8.) * uPx;
          vec3 a = .5 * (texture2D(tSrc, vUv - dir / 6.).rgb + texture2D(tSrc, vUv + dir / 6.).rgb);
          vec3 b = a * .5 + .25 * (texture2D(tSrc, vUv - dir * .5).rgb + texture2D(tSrc, vUv + dir * .5).rgb);
          float lb = luma(b); c = mix(c, (lb < mn || lb > mx) ? a : b, uOn);
        } else if (uSharp > 0.) {
          vec3 n = texture2D(tSrc, vUv + vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, uPx.y)).rgb + texture2D(tSrc, vUv - vec2(0, uPx.y)).rgb;
          c = clamp(c + clamp((c - n * .25) * uSharp, -.06, .06), 0., 1.);
        }
        gl_FragColor = vec4(c, 1.);
      }`, { tSrc: u(this.ldr.texture), uPx: G.uPx, uSharp: u(0.3), uOn: u(q.msaa ? 0.6 : 1) });
    this.taa = q.taa ? new Temporal(this, { P, T, DEPTH, hdr }) : null;
    this.raw = this.taa ? T() : null;
    this.fresh = true;
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    const S = (t, k) => t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    for (const t of [this.scene, this.lit, this.ldr]) t.setSize(w, h);
    if (this.taa) { this.taa.setSize(w, h); this.raw.setSize(w, h); }
    S(this.fxRT, 2); if (this.layerRT) S(this.layerRT, this.q.level >= 3 ? 1 : 1.5);
    this.mips.forEach((m, i) => S(m, 2 << i));
    this.aoRT?.forEach(t => S(t, this.q.ao > 2 ? 1.5 : 2));
    this.giRT?.forEach(t => S(t, 4));
    this.volRT?.forEach(t => S(t, this.q.vol > 20 ? 2 : 3));
    this.dofRT?.forEach(t => S(t, 2));
    this.g.uAsp.value = w / h; this.g.uPx.value.set(1 / w, 1 / h);
  }
  draw(m, t) { this.fs(this.r, m, t); }
  soften(pair, k = 1) { const b = this.blur.uniforms; b.tSrc.value = pair[0].texture; b.uPx.value.set(k / pair[0].width, k / pair[0].height); this.draw(this.blur, pair[1]); return pair[1].texture; }

  render(cam, dt, snap) {
    const r = this.r, g = this.g, A = this.atmos.uniforms, K = this.comp.uniforms;
    const ac = r.autoClear; r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const e = cam.projectionMatrix.elements;
    this.common.uTan.value.set(1 / e[0], 1 / e[5]); this.common.uOff.value.set(e[8] / e[0], e[9] / e[5]);
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.setFromMatrixPosition(cam.matrixWorld);
    if (this.taa) g.uPhase.value = this.taa.frame;
    if (this.aoRT) { this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]); A.tAO.value = this.soften(this.aoRT); }
    if (this.giRT) {
      if (this.eased) { if (A.tGI.value) { r.setRenderTarget(this.giRT[1]); r.setClearColor(0, 1); r.clear(); A.tGI.value = null; } }
      else { this.gi.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.gi, this.giRT[0]); A.tGI.value = this.soften(this.giRT, 1.5); }
    }
    if (this.volRT) { this.draw(this.vol, this.volRT[0]); A.tVol.value = this.soften(this.volRT, 1.2); }
    A.uFxOn.value = this.drawVolumes ? 1 : 0;
    if (this.drawVolumes) { r.setRenderTarget(this.fxRT); r.setClearColor(0, 0); r.clear(); this.drawVolumes(this.fxRT); r.setClearColor(0, 1); }
    A.uLayerOn.value = this.drawFx ? 1 : 0;
    if (this.drawFx) {
      if (!this.layerRT) { const k = this.q.level >= 3 ? 1 : 1.5; this.layerRT = this.mk(); this.layerRT.setSize(Math.round(this.w / k), Math.round(this.h / k)); }
      r.setRenderTarget(this.layerRT); r.setClearColor(0, 0); r.clear(); this.drawFx(this.layerRT); r.setClearColor(0, 1); A.tLayer.value = this.layerRT.texture;
    }
    if (this.taa) {
      // effects join after the history is resolved, so they never smear
      const apart = this.drawFx && !(g.uUnder.value.w > 0);
      if (apart) A.uLayerOn.value = 0;
      this.draw(this.atmos, this.raw);
      this.taa.run(this.raw.texture, apart ? this.layerRT.texture : null, this.lit, g.uExp.value);
      A.uLayerOn.value = this.drawFx ? 1 : 0;
    } else this.draw(this.atmos, this.lit);

    this.draw(this.meter, this.lumRT);
    const prev = this.expRT[this.expI], next = this.expRT[this.expI ^= 1];
    g.uAdapt.value.z = snap || this.fresh ? 1 : 1 - Math.exp(-dt * 1.5); this.fresh = false;
    this.adapt.uniforms.tPrev.value = prev.texture; this.draw(this.adapt, next); K.tExp.value = next.texture;

    const dof = this.dofRT && g.uDof.value.y > 0.01 && !(this.eased && g.uDof.value.w > 0.5);
    K.uDofOn.value = dof ? 1 : 0;
    if (dof) {
      const [a, b, c] = this.dofRT, D = this.dofPre.uniforms, apart = this.drawFx && !(g.uUnder.value.w > 0) ? 1 : 0;
      D.uLayerOn.value = K.uLayerOn.value = apart; D.tLayer.value = K.tLayer.value = A.tLayer.value;
      this.dofPre.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.dofPre, a);
      this.dofGather.uniforms.tSrc.value = a.texture; this.draw(this.dofGather, b);
      this.dofFill.uniforms.tSrc.value = b.texture; this.dofFill.uniforms.uPx.value.set(0.75 / b.width, 0.75 / b.height); this.draw(this.dofFill, c);
      K.tDof.value = c.texture;
    }
    if (this.mips.length) {
      let src = this.lit;
      this.mips.forEach((m, i) => { const d = this.down.uniforms; d.tSrc.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i], d = this.up.uniforms; d.tSrc.value = s.texture; d.uPx.value.set(1 / s.width, 1 / s.height); this.draw(this.up, this.mips[i - 1]); }
      K.tBloom.value = this.mips[0].texture; K.tSoft.value = this.mips[Math.min(2, this.mips.length - 1)].texture;
    }
    this.draw(this.comp, this.ldr);
    this.draw(this.taa ? this.taa.sharpen : this.fxaa, null);
    r.autoClear = ac;
  }
  dispose() { this.taa?.dispose(); for (const t of this.targets) t.dispose(); for (const m of this.mats) m.dispose(); }
}
