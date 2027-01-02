// HDR post chain: ambient occlusion and contact shadows, one bounce of screen-space light, shadowed volumetric light,
// sun shafts, depth of field, bloom, ACES tone mapping, grade, the gameplay channels in core POST, and FXAA.
import * as THREE from '../vendor/three.module.min.js';
import { fullscreen, pass, glf } from './glsl.js';
import { G } from './shade.js';
import { createTAA } from './taa.js';
import { createMeter } from './meter.js';
import { HAZE, GRADE } from './exposure.js';

const U = v => ({ value: v });
const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float linZ(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 vpos(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2. - 1.) * uTan * z, -z); }
vec2 vuv(vec3 p){ return p.xy / (-p.z * uTan) * .5 + .5; }
vec2 snap(vec2 uv, vec2 px){ return (floor(uv / px) + .5) * px; }
vec3 vnormal(vec2 uv, vec3 p, vec2 px){
  vec3 pr = vpos(uv + vec2(px.x, 0)), pl = vpos(uv - vec2(px.x, 0)), pu = vpos(uv + vec2(0, px.y)), pd = vpos(uv - vec2(0, px.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl; vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 n = cross(dx, dy); return dot(n, n) > 1e-20 ? normalize(n) : vec3(0, 0, 1);
}
`;
export const VOL_LIGHTS = 4;
const SAFE = 'vec3 safe(vec3 c){ return (c.r == c.r && c.g == c.g && c.b == c.b) ? clamp(c, 0., 256.) : vec3(0.); }\n';
// Exposure with the meter's correction folded in.
const METERED = 'uniform highp sampler2D tMeter; float metered(){ return exp2(texelFetch(tMeter, ivec2(0), 0).r); }\n';
const FIXED = 'float metered(){ return 1.; }\n';
// Level the opening of shadows is judged on: the pixel's own and, within a stop, that of its surroundings.
const AROUND = `uniform sampler2D tAround; float judged(float l, vec2 uv, float e){ float a = log2(max(l, 1e-5)), b = texture2D(tAround, uv).r + log2(e); return exp2(a + clamp(b - a, -1., 1.) * ${glf(GRADE.local)}); }\n`;
const ALONE = 'float judged(float l, vec2 uv, float e){ return l; }\n';

export class Post {
  constructor(renderer, q, floatOK = true, o = {}) {
    this.r = renderer; this.q = q;
    const temporal = !!(q.taa && floatOK && o.taa !== false); this.draw = fullscreen(renderer);
    const hdr = { type: floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    const ldr = { ...hdr, type: THREE.UnsignedByteType };
    const rt = o => { const t = new THREE.WebGLRenderTarget(4, 4, o); this.targets.push(t); return t; };
    this.targets = []; this.mats = [];
    const P = (f, u, e) => { const m = pass(SAFE + f, u, e); this.mats.push(m); return m; };
    this.scene = rt({ ...hdr, depthBuffer: true, samples: temporal ? 0 : q.msaa || 0 });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mips = Array.from({ length: q.bloom || 0 }, () => rt(hdr));
    this.aoRT = q.ao ? [rt(ldr), rt(ldr)] : null;
    this.giRT = q.gi ? [rt(hdr), rt(hdr)] : null;
    this.volRT = q.vol ? [rt(hdr), rt(hdr)] : null;
    this.rayRT = q.rays ? rt(hdr) : null;
    this.dofRT = q.dof ? [rt(hdr), rt(hdr)] : null;
    this.ldr = q.fxaa || temporal ? rt(ldr) : null;
    // noise that moves every frame when frames are gathered over time
    this.noise = U(0);
    this.common = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(0.1, 1000)), uTan: U(new THREE.Vector2(1, 1)) };

    const metering = !!(q.meter && floatOK && o.meter !== false), MET = metering ? METERED : FIXED;
    this.meter = metering ? createMeter({ P, draw: this.draw, hdr, common: this.common }) : null;
    this.tMeter = U(null); this.tAround = U(this.meter?.around || null);

    this.down = P(MET + `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; uniform vec3 uThr;
      vec3 S(vec2 o){ return texture2D(tSrc, vUv + o * uPx).rgb; }
      void main(){
        vec3 o;
        if (uFirst > .5) {
          vec3 a = safe(S(vec2(-1, -1))), b = safe(S(vec2(1, -1))), c = safe(S(vec2(-1, 1))), d = safe(S(vec2(1, 1)));
          vec4 w = 1. / (1. + vec4(luma(a), luma(b), luma(c), luma(d)));
          o = (a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.)) * uThr.z * metered();
          float br = max(o.r, max(o.g, o.b)); float soft = clamp(br - uThr.x + uThr.y, 0., 2. * uThr.y); soft = soft * soft / (4. * uThr.y + 1e-4);
          o *= max(soft, br - uThr.x) / max(br, 1e-4);
        } else {
          o = S(vec2(0)) * 4. + S(vec2(-1, -1)) + S(vec2(1, -1)) + S(vec2(-1, 1)) + S(vec2(1, 1)); o /= 8.;
        }
        gl_FragColor = vec4(o, 1.);
      }`, { tMeter: this.tMeter, tSrc: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0), uThr: U(new THREE.Vector3(1, 0.6, 1)) });
    this.up = P(`
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){ vec2 p = uPx;
        vec3 o = texture2D(tSrc, vUv).rgb * 4.;
        o += (texture2D(tSrc, vUv + vec2(p.x, 0)).rgb + texture2D(tSrc, vUv - vec2(p.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, p.y)).rgb + texture2D(tSrc, vUv - vec2(0, p.y)).rgb) * 2.;
        o += texture2D(tSrc, vUv + p).rgb + texture2D(tSrc, vUv - p).rgb + texture2D(tSrc, vUv + vec2(p.x, -p.y)).rgb + texture2D(tSrc, vUv + vec2(-p.x, p.y)).rgb;
        gl_FragColor = vec4(o / 16., 1.); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });

    const aoN = q.ao > 1 ? 12 : 6, csN = q.ao > 1 ? 10 : 5, aoB = q.ao > 1 ? 2 : 1;
    this.ao = P(DEPTH + `
      uniform vec2 uPx; uniform vec4 uL; uniform float uK, uN;
      void main(){
        vec2 uv0 = snap(vUv, uPx);
        float d = texture2D(tDepth, uv0).x;
        if (d >= .99999) { gl_FragColor = vec4(1.); return; }
        vec3 p = vpos(uv0), n = vnormal(uv0, p, uPx);
        float z = -p.z, rad = clamp(z * .07, .25, 4.);
        vec2 sr = min(rad / (z * uTan) * .5, vec2(.15));
        float j = ign(gl_FragCoord.xy + uN), rot = j * 6.283, occ = 0.;
        for (int i = 0; i < ${aoN}; i++) {
          float t = (float(i) + .5) / ${aoN}.; float a = rot + float(i) * 2.4;
          vec3 s = vpos(snap(uv0 + vec2(cos(a), sin(a)) * sr * t, uPx)) - p; float l = length(s);
          occ += max(dot(n, s) / max(l, 1e-4) - .12, 0.) * (1. - smoothstep(rad * .5, rad * 1.6, l));
        }
        float ao = mix(sat(1. - occ / ${aoN}. * 2.6 * uK), 1., smoothstep(50., 120., z));
        float cs = 1., nl = dot(n, uL.xyz);
        if (uL.w > 0. && nl > .05 && z < 40.) {
          float len = clamp(z * .04, .15, .8); vec3 o = p + n * (.01 + z * .003);
          for (int i = 0; i < ${csN}; i++) {
            float t = (float(i) + j) / ${csN}.;
            vec3 s = o + uL.xyz * len * (t + .04);
            if (s.z > -.05) break;
            vec2 su = vuv(s);
            if (su.x < 0. || su.y < 0. || su.x > 1. || su.y > 1.) break;
            vec3 hp = vpos(snap(su, uPx)); float dz = hp.z - s.z;
            // an occluder must stand clear of the receiving plane, or grazing ground shades itself
            if (dz > .015 + z * .004 && dz < len * .7 && dot(hp - p, n) > .02 + z * .006) { cs = t * .5; break; }
          }
          cs = mix(1., cs, uL.w * smoothstep(.05, .3, nl) * (1. - smoothstep(20., 40., z)));
        }
        gl_FragColor = vec4(ao, cs, 1., 1.);
      }`, { ...this.common, uN: this.noise, uPx: U(new THREE.Vector2()), uL: U(new THREE.Vector4(0, 1, 0, 0)), uK: U(1) });
    this.aoBlur = P(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z = linZ(texture2D(tDepth, vUv).x); vec2 s = vec2(0.), w = vec2(0.);
        for (int i = -${aoB}; i <= ${aoB}; i++) for (int j = -${aoB}; j <= ${aoB}; j++) {
          vec2 uv = vUv + vec2(i, j) * uPx; float zz = linZ(texture2D(tDepth, uv).x);
          float k = exp(-abs(zz - z) / (z * .03 + 1e-3)); vec2 kk = vec2(k, max(abs(i), abs(j)) > 1 ? 0. : k);
          s += texture2D(tSrc, uv).rg * kk; w += kk;
        }
        gl_FragColor = vec4(s / max(w, 1e-4), 1., 1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    this.gi = P(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uGain, uN;
      void main(){
        if (texture2D(tDepth, vUv).x >= .99999) { gl_FragColor = vec4(0, 0, 0, 1); return; }
        vec3 p = vpos(vUv), n = vnormal(vUv, p, uPx * 2.);
        float z = -p.z, rad = clamp(z * .4, 1.5, 16.);
        vec2 sr = min(rad / (z * uTan) * .5, vec2(.3));
        float rot = ign(gl_FragCoord.xy + uN) * 6.283; vec3 acc = vec3(0.);
        for (int i = 0; i < ${q.gi || 6}; i++) {
          float t = (float(i) + .5) / ${q.gi || 6}., a = rot + float(i) * 2.4;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * sr * (.15 + .85 * t);
          float sd = texture2D(tDepth, uv).x; if (sd >= .99999) continue;
          float sz = linZ(sd); vec3 s = vec3((uv * 2. - 1.) * uTan * sz, -sz) - p; float l = length(s);
          float w = sat(dot(n, s) / max(l, 1e-3)) * (1. - smoothstep(rad * .5, rad * 1.8, l));
          acc += min(safe(texture2D(tSrc, uv).rgb), vec3(5.)) * w;
        }
        gl_FragColor = vec4(acc / ${q.gi || 6}. * uGain * (1. - smoothstep(50., 120., z)), 1.);
      }`, { ...this.common, uN: this.noise, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()), uGain: U(1) });

    this.vol = P(DEPTH + `
      #define VN ${q.vol || 8}
      uniform highp sampler2DShadow tShadow; uniform sampler2D tNoise; uniform mat4 uShadowM, uCamW; uniform vec3 uCamP, uSunW, uVolC; uniform vec4 uVol; uniform float uTime, uN, uCap;
      uniform vec4 uLP[${VOL_LIGHTS}]; uniform vec3 uLC[${VOL_LIGHTS}];
      float lit(vec3 w){ vec4 s = uShadowM * vec4(w, 1.); s.xyz /= s.w;
        if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return .6;
        return texture(tShadow, vec3(s.xy, s.z - .002)); }
      void main(){
        vec3 vp = vpos(vUv); float full = length(vp), dist = min(full, uVol.y);
        vec3 rd = normalize(mat3(uCamW) * vp), acc = vec3(0.);
        if (uVol.x > 0.) {
          float st = uVol.y / float(VN), j = ign(gl_FragCoord.xy + uN), sum = 0.;
          for (int i = 0; i < VN; i++) {
            float t = (float(i) + j) * st; if (t > dist) break;
            vec3 w = uCamP + rd * t;
            float dens = exp(-max(w.y - uVol.z, 0.) * uVol.w) * (.5 + texture2D(tNoise, w.xz * .03 + vec2(w.y * .05 + uTime * .01, 0.)).r);
            sum += lit(w) * dens;
          }
          float g = .6, cs = dot(rd, uSunW), ph = (1. - g * g) / pow(1. + g * g - 2. * g * cs, 1.5);
          acc += uVolC * sum * st * uVol.x * (.2 + min(ph, 5.) * .3);
        }
        for (int i = 0; i < ${VOL_LIGHTS}; i++) {
          vec4 L = uLP[i]; if (L.w <= 0.) continue;
          vec3 qv = L.xyz - uCamP; float b = dot(qv, rd), h = max(length(qv - rd * b), .6);
          float I = (atan((full - b) / h) - atan(-b / h)) / h;
          acc += uLC[i] * min(I, 3.) * (1. - smoothstep(L.w * .1, L.w * .5, h));
        }
        // haze adds depth without veiling the scene
        float hl = luma(acc) * uCap; if (hl > 1e-5) acc *= (hl / (1. + hl / ${HAZE.volCap.toFixed(3)})) / hl;
        gl_FragColor = vec4(acc, 1.);
      }`, { ...this.common, uCap: U(1), uN: this.noise, tShadow: U(null), tNoise: G.tNoise, uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()),
      uSunW: U(new THREE.Vector3(0, 1, 0)), uVolC: U(new THREE.Color()), uVol: U(new THREE.Vector4(0, 50, 0, 0.05)), uTime: G.uTime,
      uLP: U(Array.from({ length: VOL_LIGHTS }, () => new THREE.Vector4())), uLC: U(Array.from({ length: VOL_LIGHTS }, () => new THREE.Color())) });
    this.soft = P(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
      void main(){ float z = linZ(texture2D(tDepth, vUv).x); vec3 s = vec3(0.); float w = 0.;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 uv = vUv + vec2(i, j) * uPx * 1.5; float k = exp(-abs(linZ(texture2D(tDepth, uv).x) - z) / (z * uK + 1e-3));
          s += texture2D(tSrc, uv).rgb * k; w += k; }
        gl_FragColor = vec4(s / max(w, 1e-4), 1.); }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()), uK: U(0.1) });

    this.rays = P(DEPTH + `
      uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAsp, uN;
      void main(){
        vec2 dl = (uSun.xy - vUv) / 24. * .85, uv = vUv + dl * ign(gl_FragCoord.xy + uN); vec3 acc = vec3(0.); float w = 1.;
        for (int i = 0; i < 24; i++) {
          float sky = step(.99999, texture2D(tDepth, uv).x); vec2 dd = (uv - uSun.xy) * vec2(uAsp, 1.);
          acc += min(safe(texture2D(tSrc, uv).rgb), 6.) * sky * exp(-dot(dd, dd) * 14.) * w; w *= .95; uv += dl;
        }
        gl_FragColor = vec4(acc / 24. * uSun.z, 1.);
      }`, { ...this.common, uN: this.noise, tSrc: U(this.scene.texture), uSun: U(new THREE.Vector3()), uAsp: U(1) });

    // Depth of field at half resolution. uDof: focus distance, strength, max radius (fraction of height), full-screen blur.
    const COC = `uniform vec4 uDof;
      float coc(float z){ float f = uDof.x; float dz = z - f;
        // a generous in-focus slab around the subject; close focus softens the background sooner
        float slab = .35 + f * .12;
        float k = dz > 0. ? max(dz - slab, 0.) / max(z, .05) * mix(1.5, .8, smoothstep(2., 15., f)) : max(-dz - slab * 1.5, 0.) / max(f, .5) * 1.2;
        return sat(k * uDof.y * 1.3) * (dz < 0. ? -1. : 1.); }`;
    this.dofU = U(new THREE.Vector4(6, 0, 0.012, 0));
    this.dofPre = P(DEPTH + COC + `uniform sampler2D tSrc;
      void main(){ float c = coc(linZ(texture2D(tDepth, vUv).x)); if (abs(c) < uDof.w) c = uDof.w; gl_FragColor = vec4(min(safe(texture2D(tSrc, vUv).rgb), 24.), c); }`,
      { ...this.common, uDof: this.dofU, tSrc: U(this.scene.texture) });
    this.dof = P(COC + `uniform sampler2D tSrc; uniform float uAsp;
      void main(){
        vec4 m = texture2D(tSrc, vUv); float R = uDof.z; vec3 acc = m.rgb; float w = 1., near = 0.;
        float rot = ign(gl_FragCoord.xy) * 6.283;
        for (int i = 0; i < ${q.dof || 8}; i++) {
          float t = sqrt((float(i) + .5) / ${q.dof || 8}.), a = rot + float(i) * 2.4;
          vec4 s = texture2D(tSrc, vUv + vec2(cos(a) / uAsp, sin(a)) * t * R);
          float sc = abs(s.a); if (s.a > 0. && m.a >= 0.) sc = min(sc, max(m.a, 0.) * 1.5 + .05); else if (s.a >= 0.) sc = min(sc, abs(m.a));
          float k = smoothstep(t - .1, t + .1, sc);
          acc += s.rgb * k; w += k; if (s.a < 0.) near += k;
        }
        gl_FragColor = vec4(acc / w, max(abs(m.a), sat(near / ${q.dof || 8}. * 2.)));
      }`, { uDof: this.dofU, tSrc: U(null), uAsp: U(1) });

    this.g = {
      ...this.common, tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tGI: U(null), tVol: U(null), tDof: U(null), tGlow: U(null),
      uExp: U(1), uExp0: U(1), tMeter: this.tMeter, uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShade: U(new THREE.Vector3(1, 1, 1)), uHigh: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.01)),
      uCurve: U(new THREE.Vector4(0.5, 0, 0.05, 0)), tAround: this.tAround, // contrast pivot, shadow opening, its reach, easing of vivid colour
      uA: U(new THREE.Vector4()), // fade, flash, whiteout, desat
      uB: U(new THREE.Vector4()), // blur, hurt, vignette, dream
      uC: U(new THREE.Vector4()), // dizzy, speed, sepia, iris
      uD: U(new THREE.Vector4()), // glow, bars, soft, dof on
      uFadeC: U(new THREE.Vector3()), uFlashC: U(new THREE.Vector3(1, 1, 1)), uMotion: U(1),
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.gi) defs.GI = 1; if (q.vol) defs.VOL = 1; if (q.dof) defs.DOF = 1; if (q.post) defs.RICH = 1; if (temporal) defs.PRELIT = 1;
    this.comp = P(MET + (metering ? AROUND : ALONE) + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tGI, tVol, tDof, tGlow;
      uniform float uExp0, uBloom, uTime, uAsp, uMotion; uniform vec2 uPx;
      uniform vec3 uLift, uGain, uShade, uHigh, uFadeC, uFlashC; uniform vec4 uLook, uCurve, uA, uB, uC, uD;
      vec3 aces(vec3 c){ // Stephen Hill's fit of the ACES RRT and ODT
        c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
        vec3 a = c * (c + .0245786) - .000090537, b = c * (.983729 * c + .4329510) + .238081;
        return sat3(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b));
      }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      vec3 src(vec2 uv){ return safe(texture2D(tSrc, uv).rgb); }
      // contrast about a pivot; black stays black and white stays white
      vec3 curve(vec3 c){ float p = uCurve.x; vec3 k = vec3(uLook.y); c = sat3(c);
        return mix(p * pow(c / p, k), 1. - (1. - p) * pow((1. - c) / (1. - p), k), step(p, c)); }
      void main(){
        float uExp = uExp0 * metered();
        vec2 uv = vUv, cc = uv - .5; float r2 = dot(cc, cc);
        float dream = uB.w, dizzy = uC.x;
        if (dream > .001) uv += vec2(sin(uv.y * 9. + uTime * 1.3), cos(uv.x * 8. + uTime * 1.1)) * .004 * dream * uMotion * (.4 + r2 * 4.);
        if (dizzy > .001) { float a = sin(uTime * 2.2) * .05 * dizzy * uMotion; vec2 p = cc * vec2(uAsp, 1.); p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p * (1. - .04 * dizzy); uv = p / vec2(uAsp, 1.) + .5 + vec2(sin(uTime * 3.1 + uv.y * 5.), 0.) * .006 * dizzy * uMotion; }
        vec3 c = src(uv);
        #ifdef DOF
        if (uD.w > 0.) { vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, smoothstep(.02, .3, b.a)); }
        #else
        if (uB.x > .001) { vec3 acc = c; for (int i = 0; i < 6; i++) { float a = float(i) * 2.4; acc += src(uv + vec2(cos(a) / uAsp, sin(a)) * .012 * uB.x * (.4 + float(i) / 6.)); } c = acc / 7.; }
        #endif
        if (dizzy > .001) { vec2 o = vec2(cos(uTime * 2.5), sin(uTime * 1.9)) * .018 * dizzy; c = mix(c, (src(uv + o) + src(uv - o)) * .5, .5 * sat(dizzy * 1.5)); }
        #ifdef RICH
        if (uC.y > .001) { float k = uC.y * .12 * smoothstep(.03, .3, r2); vec3 acc = c; float j = ign(gl_FragCoord.xy);
          for (int i = 1; i < 8; i++) acc += src(uv - cc * k * (float(i) + j) / 8.); c = acc / 8.; }
        #endif
        #ifndef PRELIT
        #ifdef AO
        vec2 ao = texture2D(tAO, uv).rg; float keep = sat(luma(c) * uExp * .6 - .6) * .7;
        c *= mix(vec3(1.), mix(vec3(ao.r), sqrt(vec3(ao.r)) * vec3(1., .97, .95), .25), 1. - keep) * mix(ao.g, 1., keep);
        #endif
        #ifdef GI
        c += texture2D(tGI, uv).rgb * (.1 + min(c, vec3(.6)) * .7);
        #endif
        #ifdef VOL
        c += texture2D(tVol, uv).rgb;
        #endif
        #ifdef RAYS
        c += texture2D(tRays, uv).rgb;
        #endif
        #endif
        c *= uExp;
        if (uCurve.y > 0.) { float j = judged(luma(c), uv, uExp), q = j / uCurve.z; c *= 1. + uCurve.y * smoothstep(0., ${glf(GRADE.toeFloor)}, j) / (1. + q * q); }
        #ifdef BLOOM
        vec3 bl = texture2D(tBloom, uv).rgb;
        c += bl * uBloom * (1. + uD.x * 3. + dream);
        float softK = uD.z + dream * .6 + uD.x * .5;
        if (softK > .001) c = c + texture2D(tGlow, uv).rgb * softK * .12 + bl * softK * .05;
        #endif
        if (uD.x > .001) c = c * (1. + uD.x * .25) + vec3(1., .9, .75) * uD.x * .06;
        // grade
        float L = luma(c);
        c *= mix(uShade, uHigh, smoothstep(.02, 1., L)) * uGain;
        float top = max(c.r, max(c.g, c.b)), vivid = (top - min(c.r, min(c.g, c.b))) / max(top, 1e-4);
        c = max(mix(vec3(luma(c)), c, uLook.x * (1. - uCurve.w * smoothstep(${glf(GRADE.calmFrom)}, 1., vivid)) * (1. - sat(uA.w))), 0.);
        if (dream > .001) { float e = smoothstep(.05, .45, r2); c = mix(c, c * vec3(1.08, .98, 1.15) + vec3(.10, .07, .14), sat(dream) * (.25 + e * .75)); }
        c = aces(c * 1.15);
        if (uC.z > .001) { float l = luma(c); c = mix(c, sat3(vec3(l * 1.18, l * .98, l * .72) + vec3(.02, .01, 0.)), sat(uC.z)); }
        float vg = smoothstep(.95, .25, length(cc * vec2(1., .9)) * 1.15);
        c *= mix(1., vg, sat(uLook.z + uB.z * .8 + uD.y * .12));
        if (uB.y > .001) { float e = smoothstep(.1, .45, r2); c = mix(c, vec3(.45, .05, .04), sat(uB.y * e * .8)); }
        #ifndef RICH
        if (uC.y > .001) { float a = atan(cc.y, cc.x); c += step(.93, hash12(vec2(floor(a * 60.), floor(uTime * 20.)))) * smoothstep(.1, .4, r2) * uC.y * .3; }
        #endif
        c = toSRGB(c);
        c = curve(c);
        c = uLift + c * (1. - uLift);
        c += (hash12(gl_FragCoord.xy + fract(uTime) * 311.) - .5) * (uLook.w + 1. / 255.);
        if (uC.w > .001) { float R = (1. - sat(uC.w)) * length(vec2(uAsp, 1.)) * .5; float d = length(cc * vec2(uAsp, 1.)); c *= 1. - smoothstep(R - .01, R + .005, d) ; if (uC.w >= .999) c = vec3(0.); }
        c = mix(c, uFlashC, sat(uA.y * .6));
        c = mix(c, vec3(1.), sat(uA.z));
        c = mix(c, uFadeC, sat(uA.x));
        gl_FragColor = vec4(c, luma(c));
      }`, this.g, { defines: defs });

    // Under temporal antialiasing the screen-space light joins the scene before frames are gathered.
    this.taa = null;
    if (temporal) {
      this.taa = createTAA({ r: renderer, P, draw: this.draw, hdr, common: this.common, taps: o.blur === false ? 0 : q.mblur || 0 });
      this.pre = P(MET + `
        uniform sampler2D tSrc, tAO, tRays, tGI, tVol, tOpaque; uniform float uExp0, uReact;
        void main(){
          float uExp = uExp0 * metered();
          vec2 uv = vUv; ivec2 px = ivec2(gl_FragCoord.xy);
          vec4 raw = texelFetch(tSrc, px, 0); vec3 c = safe(raw.rgb);
          float mask = raw.a > .75 || raw.a < .1 ? 0. : raw.a > .375 ? -1. : -.5;
          if (uReact > 0.) {
            vec4 op = texelFetch(tOpaque, px, 0);
            vec3 a = safe(op.rgb) * uExp, b = c * uExp; a /= 1. + a; b /= 1. + b;
            vec3 d = abs(a - b); float k = smoothstep(.02, .25, max(d.r, max(d.g, d.b))) * .9;
            mask = k > .03 ? k : op.a > .75 || op.a < .1 ? 0. : op.a > .375 ? -1. : -.5;
          }
        #ifdef AO
        vec2 ao = texture2D(tAO, uv).rg; float keep = sat(luma(c) * uExp * .6 - .6) * .7;
        c *= mix(vec3(1.), mix(vec3(ao.r), sqrt(vec3(ao.r)) * vec3(1., .97, .95), .25), 1. - keep) * mix(ao.g, 1., keep);
        #endif
        #ifdef GI
        c += texture2D(tGI, uv).rgb * (.1 + min(c, vec3(.6)) * .7);
        #endif
        #ifdef VOL
        c += texture2D(tVol, uv).rgb;
        #endif
        #ifdef RAYS
        c += texture2D(tRays, uv).rgb;
        #endif
          gl_FragColor = vec4(c, mask);
        }`, { tSrc: U(this.scene.texture), tAO: this.g.tAO, tRays: this.g.tRays, tGI: this.g.tGI, tVol: this.g.tVol, uExp0: this.g.uExp0, tMeter: this.tMeter, tOpaque: U(null), uReact: U(0) }, { defines: { ...defs } });
    }

    this.fxaa = P(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp;
      void main(){
        vec4 M = texture2D(tSrc, vUv); vec3 c = M.rgb;
        float nw = texture2D(tSrc, vUv + vec2(-1, -1) * uPx).a, ne = texture2D(tSrc, vUv + vec2(1, -1) * uPx).a, sw = texture2D(tSrc, vUv + vec2(-1, 1) * uPx).a, se = texture2D(tSrc, vUv + vec2(1, 1) * uPx).a;
        float mn = min(M.a, min(min(nw, ne), min(sw, se))), mx = max(M.a, max(max(nw, ne), max(sw, se)));
        if (mx - mn > max(.03, mx * .12)) {
          vec2 dir = vec2(-((nw + ne) - (sw + se)), ((nw + sw) - (ne + se)));
          float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * .03125, 1. / 128.));
          dir = clamp(dir * rcp, -8., 8.) * uPx;
          vec3 a = .5 * (texture2D(tSrc, vUv + dir * (-1. / 6.)).rgb + texture2D(tSrc, vUv + dir * (1. / 6.)).rgb);
          vec3 b = a * .5 + .25 * (texture2D(tSrc, vUv - dir * .5).rgb + texture2D(tSrc, vUv + dir * .5).rgb);
          float lb = luma(b); c = (lb < mn || lb > mx) ? a : b;
        } else if (uSharp > 0.) {
          vec3 n = texture2D(tSrc, vUv + vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, uPx.y)).rgb + texture2D(tSrc, vUv - vec2(0, uPx.y)).rgb;
          c = clamp(c + (c - n * .25) * uSharp, 0., 1.);
        }
        gl_FragColor = vec4(c, 1.);
      }`, { tSrc: U(this.ldr?.texture || null), uPx: U(new THREE.Vector2()), uSharp: U(q.msaa ? 0.1 : 0.25) });
  }

  // w, h: size the scene is drawn at. W, H: size of the picture, larger when upscaling.
  setSize(w, h, W = w, H = h) {
    this.w = w; this.h = h;
    if (!this.taa) { W = w; H = h; }
    this.W = W; this.H = H;
    const sz = (t, s) => t.setSize(Math.max(2, w >> s), Math.max(2, h >> s)), so = (t, s) => t.setSize(Math.max(2, W >> s), Math.max(2, H >> s));
    this.scene.setSize(w, h); this.ldr?.setSize(W, H);
    this.mips.forEach((m, i) => so(m, i + 1));
    this.aoRT?.forEach(t => sz(t, 1)); this.dofRT?.forEach(t => so(t, 1));
    this.giRT?.forEach(t => sz(t, 2)); this.volRT?.forEach(t => sz(t, this.q.vol > 16 ? 1 : 2));
    if (this.rayRT) sz(this.rayRT, 2);
    this.taa?.setSize(w, h, W, H);
    this.g.uAsp.value = W / H; this.g.uPx.value.set(1 / W, 1 / H); this.fxaa.uniforms.uPx.value.set(1 / W, 1 / H);
  }

  // f: { cam, focus, aperture, rays:[x,y,k], shutter }
  render(cam, f) {
    const r = this.r, g = this.g, taa = this.taa; r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / (cam.zoom || 1);
    this.common.uTan.value.set(t * cam.aspect, t);
    if (taa) { this.noise.value = (taa.phase % 64) * 5.588238; taa.motion(cam); }
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      const b = this.aoBlur.uniforms; b.tSrc.value = this.aoRT[0].texture; b.uPx.value.set(1 / this.aoRT[0].width, 1 / this.aoRT[0].height); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    const soften = (rt, k) => { const u = this.soft.uniforms; u.tSrc.value = rt[0].texture; u.uPx.value.set(1 / rt[0].width, 1 / rt[0].height); u.uK.value = k; this.draw(this.soft, rt[1]); return rt[1].texture; };
    if (this.giRT) { this.gi.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.gi, this.giRT[0]); g.tGI.value = soften(this.giRT, 0.08); }
    if (this.volRT) { this.vol.uniforms.uCamW.value.copy(cam.matrixWorld); this.vol.uniforms.uCamP.value.copy(cam.position); this.draw(this.vol, this.volRT[0]); g.tVol.value = soften(this.volRT, 0.3); }
    if (this.rayRT) {
      const u = this.rays.uniforms; u.uAsp.value = this.w / this.h; u.uSun.value.set(...f.rays);
      if (f.rays[2] > 0.001) this.draw(this.rays, this.rayRT); else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    g.uExp0.value = g.uExp.value;
    if (this.meter) {
      const M = f.meter;
      if (M && !(taa && taa.still > 0 && !this.meter.fresh)) this.meter.run(this.scene.texture, M);
      else if (!M) { this.meter.run(this.scene.texture, { m: { target: 1, adapt: 0, ev: 0 }, lim: [0, 0], exposure: 1, dt: 0, jump: 1, aspect: 1 }); this.meter.fresh = true; }
      this.tMeter.value = this.meter.texture;
    }
    let src = this.scene;
    if (taa) {
      const u = this.pre.uniforms, op = taa.opaqueTex;
      u.tOpaque.value = op || this.scene.texture; u.uReact.value = op ? 1 : 0;
      this.draw(this.pre, taa.pre);
      src = taa.resolve(g.uExp.value);
      if (taa.quiet) return;
      src = taa.blur(src, f.shutter || 0);
      g.tSrc.value = src.texture; this.dofPre.uniforms.tSrc.value = src.texture;
    }
    const blur = g.uB.value.x, dofOn = !!this.dofRT && (f.aperture > 0.01 || blur > 0.01);
    g.uD.value.w = dofOn ? 1 : 0;
    if (dofOn) {
      this.dofU.value.set(Math.max(0.2, f.focus || 6), f.aperture, 0.009 + blur * 0.008, Math.min(1, blur));
      this.draw(this.dofPre, this.dofRT[0]);
      this.dof.uniforms.tSrc.value = this.dofRT[0].texture; this.dof.uniforms.uAsp.value = this.W / this.H; this.draw(this.dof, this.dofRT[1]);
      g.tDof.value = this.dofRT[1].texture;
    }
    if (this.mips.length) {
      const u = this.down.uniforms; u.uThr.value.z = g.uExp.value;
      this.mips.forEach((m, i) => { u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i], v = this.up.uniforms; v.tSrc.value = s.texture; v.uPx.value.set(1 / s.width, 1 / s.height); this.draw(this.up, this.mips[i - 1]); }
      g.tBloom.value = this.mips[0].texture; g.tGlow.value = this.mips[Math.min(3, this.mips.length - 1)].texture;
    }
    if (!this.ldr) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    if (taa) taa.finish(this.ldr.texture, f.sharpen ?? 1); else this.draw(this.fxaa, null);
  }

  dispose() { this.taa?.dispose(); this.meter?.dispose(); for (const t of this.targets) t.dispose(); this.scene.depthTexture.dispose(); for (const m of this.mats) m.dispose(); }
}
