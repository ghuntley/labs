// A field of hexagonal tiles drawn as one mesh, with per-cell tint and
// highlight state held in a small data texture.
import * as THREE from 'three';
import { patch, pars, look } from './atmos.js';
import { noiseTex, waterMat, loadSurfaces } from './kit.js';
import { pixels } from './assets.js';
import { pomGLSL } from './pom.js';
import { depthOf, stuffOf } from './surface.js';
import { FINISH_GLSL, finish } from './finish.js';

export const HL = { NONE: 0, MOVE: 1, ATTACK: 2, TARGET: 3, SELECT: 4, DANGER: 5, GOAL: 6, PATH: 7, ALLY: 8 };
const arrays = new Map();

/** Texture array from scanned surfaces. */
export function surfaceArray(names, size = 512) {
  const key = names.join() + size;
  if (!arrays.has(key)) arrays.set(key, (async () => {
    const make = async (pre, srgb) => {
      const data = new Uint8Array(size * size * 4 * names.length), c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d', { willReadFrequently: true });
      const imgs = await Promise.all(names.map(n => pixels(`${pre}_${n}.webp`)));
      const hs = srgb ? null : await Promise.all(names.map(n => pixels(`h_${n}.webp`)));
      const fit = im => { const t = document.createElement('canvas'); t.width = im.width; t.height = im.height; t.getContext('2d').putImageData(im, 0, 0); g.drawImage(t, 0, 0, size, size); return g.getImageData(0, 0, size, size).data; };
      imgs.forEach((im, i) => {
        const o = i * size * size * 4; data.set(fit(im), o);
        if (hs) { const h = fit(hs[i]); for (let j = 0; j < size * size * 4; j += 4) data[o + j + 3] = h[j]; } // height rides in alpha
      });
      const a = new THREE.DataArrayTexture(data, size, size, names.length);
      a.format = THREE.RGBAFormat; a.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.generateMipmaps = true; a.anisotropy = 4; a.needsUpdate = true;
      return a;
    };
    const [a, n] = await Promise.all([make('t', true), make('n', false), loadSurfaces([])]);
    return { a, n, size };
  })());
  return arrays.get(key);
}

const corner = (i, r = 1) => { const a = Math.PI / 6 + i * Math.PI / 3; return [Math.cos(a) * r, Math.sin(a) * r]; };
// neighbour direction index (azad DIRS order) -> the two corners of the shared edge
// DIRS: (1,0)=+x angle 0; (1,-1)=-60°; (0,-1)=-120°; (-1,0)=180°; (-1,1)=120°; (0,1)=60°
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/**
 * style: { layers: [surface names], side: layer index, tints: [[r,g,b]...], mosaic: 0..1, base: y of the underside, gap,
 *          soft: blend the first four layers into continuous ground that carries on past the edge }
 * cells: [{ h, layer, steps }]
 */
export class HexField {
  constructor(g, style, arr) {
    this.g = g; this.style = style; this.S = style.scale || 1;
    this.n = g.n;
    // row 0: owner rgb + strength; row 1: highlight kind, edge mask, hover, burn
    this.data = new Uint8Array(g.n * 2 * 4);
    this.state = new THREE.DataTexture(this.data, g.n, 2, THREE.RGBAFormat); this.state.needsUpdate = true;
    const tints = []; for (let i = 0; i < 10; i++) tints.push(new THREE.Vector3(...(style.tints?.[i] || [1, 1, 1])));
    this.U = { tA: { value: arr.a }, tN: { value: arr.n }, tS: { value: this.state }, tNoise: { value: noiseTex() }, uTints: { value: tints }, uMosaic: { value: style.mosaic || 0 }, uN: { value: g.n }, uTex: { value: style.tex || 0.3 }, uSide: { value: style.side ?? 0 }, uCalm: { value: style.calm || 0 }, uGrid: { value: style.grid ?? 1 }, uPal: { value: (style.pal || ['#c04030', '#d0a030', '#3070a0']).map(c => new THREE.Color(c)) } };
    const gain = style.relief ?? 2.6;
    this.U.uDepth = { value: Array.from({ length: 10 }, (_, i) => (style.layers[i] ? depthOf(style.layers[i]) * gain : 0)) };
    this.U.uNat = { value: Array.from({ length: 10 }, (_, i) => (['ground', 'rock'].includes(stuffOf(style.layers[i] || '')) ? 1 : 0)) };
    this.U.uS = { value: this.S }; this.U.uRes = { value: arr.size || 512 };
    if (style.soft) {
      this.span = (g.R + 3) * 1.732 * this.S; this.splatN = 128;
      this.splat = new THREE.DataTexture(new Uint8Array(this.splatN * this.splatN * 4), this.splatN, this.splatN, THREE.RGBAFormat);
      this.splat.magFilter = this.splat.minFilter = THREE.LinearFilter;
      this.U.tB = { value: this.splat }; this.U.uSpan = { value: this.span };
    }
    const HEIGHT = style.soft ? `
float gLod, gL0, gL1, gW1;
float pomH(vec2 uv) { float h = textureLod(tN, vec3(uv, gL0), gLod).a; return gW1 > 0.02 ? mix(h, textureLod(tN, vec3(uv, gL1), gLod).a, gW1) : h; }` : `
float gLod, gL, gMk; vec2 gC;
// inlaid tesserae stand proud of their grout
float inlayH(vec2 p) {
  float hd = hexD(p) / 0.8660254, an = atan(p.y, p.x) / 6.2831853 + 0.5, course = floor(hd * 7.0), cnt = 6.0 * max(course, 1.0);
  vec2 f = abs(fract(vec2(an * cnt + course * 0.5, hd * 7.0)) - 0.5);
  return (1.0 - smoothstep(0.3, 0.5, max(f.x, f.y))) * 0.75 + 0.25 * h21(vec2(floor(an * cnt + course * 0.5), course));
}
float pomH(vec2 uv) { float h = textureLod(tN, vec3(uv, gL), gLod).a; return gMk > 0.01 ? mix(h, inlayH((uv / uTex - gC) / uS), min(gMk * 1.5, 0.85)) : h; }`;
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), style.soft ? 'hexsoft' : 'hex', (sh, r, tier) => {
      Object.assign(sh.uniforms, this.U, finish);
      sh.vertexShader = 'attribute vec4 aCell, aRim; attribute vec2 aLoc; varying vec4 vCell, vRim; varying vec2 vLoc; varying vec3 vW, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = aCell; vLoc = aLoc; vW = position; vRim = aRim; vWN = normal;');
      pars(sh, `uniform highp sampler2DArray tA, tN; uniform sampler2D tS, tNoise; uniform vec3 uTints[10]; uniform vec3 uPal[3]; uniform float uMosaic, uN, uTex, uSide, uTime, uCalm, uGrid;
uniform float uDepth[10]; uniform float uNat[10]; uniform float uS, uRes;
varying vec4 vCell, vRim; varying vec2 vLoc; varying vec3 vW, vWN;
float hexD(vec2 p){ p = abs(p); return max(p.x, dot(p, vec2(0.5, 0.8660254))); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 hlCol(float k){ return k < 1.5 ? vec3(0.2, 0.9, 1.5) : k < 2.5 ? vec3(2.2, 0.35, 0.2) : k < 3.5 ? vec3(1.5, 0.6, 2.2) : k < 4.5 ? vec3(2.2, 1.7, 0.6) : k < 5.5 ? vec3(1.6, 0.5, 0.1) : k < 6.5 ? vec3(0.4, 1.8, 0.6) : k < 7.5 ? vec3(1.2, 1.5, 2.0) : vec3(0.3, 1.4, 1.0); }
${style.soft ? 'uniform sampler2D tB; uniform float uSpan;\n' : ''}` + FINISH_GLSL + pomGLSL(HEIGHT, tier) + `
void hexCorner(float d, vec3 E, vec3 R, vec3 gu, vec3 gv, float D, inout float tExit, inout float taper) {
  float s = dot(R, E);
  if (s > 1e-3) tExit = min(tExit, max(d, 0.0) / s);
  if (D <= 0.0) return;
  if (uPomK.y > 0.5 && s > -0.12 && D > 0.01 * uS) pomSide(d, -s, vec2(dot(gu, E), dot(gv, E)), D * 1.2 + max(s, 0.0) * D * 6.0);
  taper = min(taper, mix(1.0, smoothstep(0.0, D * 2.5, d), 1.0 - smoothstep(-0.3, -0.05, s)));
}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', () => `
          float top = vCell.z; float layer = floor(vCell.y + 0.5);
          vec3 hN = top > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vWN), hT = top > 0.5 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(hN.z, 0.0, -hN.x));
          vec3 hB = top > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
          float hK = top > 0.5 ? uTex : uTex * 1.3;
          vec3 hgu = hT * hK, hgv = hB * hK;
          vec2 tuv = vec2(dot(vW, hgu), dot(vW, hgv));
          vec3 hR = normalize(toWorld(-vViewPosition));
          vec3 hdp1 = dFdx(vW), hdp2 = dFdy(vW); vec2 hdu1 = dFdx(tuv), hdu2 = dFdy(tuv);
          float hpx = sqrt(max(min(dot(hdp1, hdp1), dot(hdp2, hdp2)), 1e-12));
          gLod = max(log2(max((length(hdu1) + length(hdu2)) * 0.5 * uRes, 1e-6)), 0.0);
          float L = top > 0.5 ? layer : uSide;
          int Li = int(L);
          float mac = texture2D(tNoise, vW.xz * 0.06).r;
          float hEdge = 1e4, hfw = fwidth(hexD(vLoc) / 0.8660254 * 7.0);
${style.soft ? `
          // continuous ground: four layers blended through a soft weight map, broken up by noise
          vec2 wob = (texture2D(tNoise, vW.xz * 0.21).rg - 0.5) * 1.6;
          vec4 bw = texture2D(tB, (vW.xz + wob) / uSpan * 0.5 + 0.5);
          float far = smoothstep(uSpan * 0.8, uSpan, max(abs(vW.x), abs(vW.z)));
          float patchy = smoothstep(0.55, 0.8, texture2D(tNoise, vW.xz * 0.035 + 0.4).g) * 0.55;
          bw = mix(bw, vec4(1.0 - patchy, 0.0, patchy, 0.0), far);
          // march through the two strongest layers
          int i0 = 0, i1 = 1; float w0 = -1.0, w1 = -1.0;
          for (int i = 0; i < 4; i++) { float w = bw[i]; if (w > w0) { w1 = w0; i1 = i0; w0 = w; i0 = i; } else if (w > w1) { w1 = w; i1 = i; } }
          gL0 = float(i0); gL1 = float(i1); gW1 = w1 / max(w0 + w1, 1e-3);
          float hD = mix(uDepth[i0], uDepth[i1], gW1) / uTex, hNat = mix(uNat[i0], uNat[i1], gW1);
          Pom hp = pomMarch(tuv, hR, hN, hgu, hgv, hD, hpx, 0.0, 1e9);
          tuv = hp.uv;
          vec3 alb = vec3(0.0), nr = vec3(0.0), avg = vec3(0.0);
          vec2 tuv2 = mat2(0.8, 0.6, -0.6, 0.8) * tuv * 0.63 + 0.37; float mixK = smoothstep(0.35, 0.65, texture2D(tNoise, vW.xz * 0.05).g) * 0.6;
          vec3 ca[4]; vec3 cn[4]; vec4 ww;
          for (int i = 0; i < 4; i++) {
            ca[i] = mix(textureGrad(tA, vec3(tuv, float(i)), hdu1, hdu2).rgb, textureGrad(tA, vec3(tuv2, float(i)), hdu1 * 0.63, hdu2 * 0.63).rgb, mixK) * uTints[i];
            vec4 s4 = textureGrad(tN, vec3(tuv, float(i)), hdu1, hdu2); cn[i] = s4.rgb;
            ww[i] = bw[i] + ((dot(ca[i], vec3(0.33)) - 0.2) * 0.3 + (s4.a - 0.5) * 0.25) * smoothstep(0.02, 0.3, bw[i]);
          }
          float mx = max(max(ww.x, ww.y), max(ww.z, ww.w));
          ww = max(ww - mx + 0.45, 0.0); ww /= dot(ww, vec4(1.0));
          for (int i = 0; i < 4; i++) { alb += ca[i] * ww[i]; nr += cn[i] * ww[i]; }
          avg = alb; alb *= 0.8 + 0.4 * mac;
          vec2 su = vec2((vCell.x + 0.5) / uN, 0.25);
          vec4 own = vec4(0.0), hl = vCell.x < 0.0 ? vec4(0.0) : texture2D(tS, su + vec2(0.0, 0.5));
          vec2 mLoc = vLoc;
` : `
          gL = L; gMk = top > 0.5 ? clamp(uMosaic * vCell.w, 0.0, 1.0) * 0.8 : 0.0; gC = vW.xz - vLoc * uS;
          float hD = mix(min(uDepth[Li] / hK, 0.14 * uS), 0.05 * uS, gMk), hNat = uNat[Li] * (1.0 - gMk);
          float hExit = 1e9, hTaper = 1.0, hDm = hD * uPomK.x;
          if (top > 0.5) {
            int open = int(vRim.y + 0.5); float ap = vRim.x * 0.8660254;
            if (open > 0 && hexD(vLoc) > ap - hDm * 8.0 / uS) for (int i = 0; i < 6; i++) {
              if ((open & (1 << i)) == 0) continue;
              float a = 1.0471976 * float(i + 1); vec3 E = vec3(cos(a), 0.0, sin(a));
              float d = (ap - dot(vLoc, E.xz)) * uS; hEdge = min(hEdge, d);
              hexCorner(d, E, hR, hgu, hgv, hDm, hExit, hTaper);
            }
          } else if (vRim.w > 0.5) {
            hD = min(hD, vRim.z * 0.35); hDm = hD * uPomK.x;
            hEdge = vRim.x;
            if (vRim.w < 1.5 && hEdge < hDm * 8.0) hexCorner(hEdge, vec3(0.0, 1.0, 0.0), hR, hgu, hgv, hDm, hExit, hTaper);
          } else hD = 0.0;
          if (top > 0.5 && vRim.z > 0.5 && hR.y > -0.05) { if (hDm > hpx * 3.0 && uPomK.y > 0.5) discard; hD = 0.0; }
          Pom hp = pomMarch(tuv, hR, hN, hgu, hgv, hD * hTaper, hpx, 0.0, hExit);
          if (hp.miss > 0.5) discard;
          tuv = hp.uv;
          vec2 mLoc = top > 0.5 ? (tuv / uTex - gC) / uS : vLoc;
          vec3 alb = textureGrad(tA, vec3(tuv, L), hdu1, hdu2).rgb; vec3 nr = textureGrad(tN, vec3(tuv, L), hdu1, hdu2).rgb;
          vec3 avg = textureLod(tA, vec3(tuv, L), 9.0).rgb;
          alb = max(mix(alb, avg, uCalm), 0.0);
          vec3 tint = uTints[Li];
          alb *= tint * (0.85 + 0.3 * mac); avg *= tint;
          vec2 su = vec2((vCell.x + 0.5) / uN, 0.25);
          vec4 own = texture2D(tS, su), hl = texture2D(tS, su + vec2(0.0, 0.5));
`}
          float hh = hp.on > 0.0 ? 1.0 - hp.z / hp.D : 0.7;
          float hd = hexD(vLoc) / 0.8660254; // 0 centre .. 1 edge
          float rough = max(nr.b, 0.55); vec3 emis = vec3(0.0); vec2 nxy = (nr.xy * 2.0 - 1.0) * (1.0 - uCalm * 0.7);
          if (top > 0.5) {
            if (uMosaic > 0.0) {
              // inlaid stone: concentric courses in every tile, carrying a slow swirl of colour across the board
              float md = hexD(mLoc) / 0.8660254;
              float an = atan(mLoc.y, mLoc.x) / 6.2831853 + 0.5;
              float course = floor(md * 7.0), cnt = 6.0 * max(course, 1.0);
              vec2 mq = vec2(an * cnt + course * 0.5, md * 7.0); vec2 id = vec2(mod(floor(mq.x), cnt), course); vec2 f = fract(mq) - 0.5;
              float sw = texture2D(tNoise, vW.xz * 0.022).r * 1.4 + 0.3 * sin(length(vW.xz) * 0.45 + atan(vW.z, vW.x) * 3.0);
              float band = fract(sw * 1.8);
              vec3 pc = mix(mix(uPal[0], uPal[1], smoothstep(0.25, 0.4, band)), uPal[2], smoothstep(0.6, 0.75, band));
              pc = mix(pc, uPal[0], smoothstep(0.92, 1.0, band));
              float fw = clamp(hfw * 2.0, 0.0, 1.0);
              float grout = mix(smoothstep(0.5, 0.38, max(abs(f.x), abs(f.y))), 0.9, fw);
              float lum = dot(avg, vec3(0.33));
              float jit = mix(0.88 + 0.24 * h21(id + vCell.x * 1.7), 1.0, fw);
              vec3 mos = mix(avg, pc * (0.25 + lum * 2.2), 0.55) * jit * mix(0.7, 1.0, grout);
              float mk = clamp(uMosaic * vCell.w, 0.0, 1.0);
              alb = mix(alb, mos, mk);
              float inlay = smoothstep(0.03, 0.0, abs(md - 0.86)) * 0.6 * min(mk * 2.0, 1.0);
              alb = mix(alb, vec3(0.55, 0.4, 0.18), inlay);
              rough = mix(rough, 0.45 + 0.4 * (1.0 - grout), mk); nxy *= 1.0 - mk * 0.7;
              // each tessera is slightly domed
              vec2 rad = normalize(mLoc + 1e-5), tan2 = vec2(-rad.y, rad.x);
              vec2 dome = (tan2 * f.x + rad * f.y) * smoothstep(0.25, 0.5, max(abs(f.x), abs(f.y))) * 0.9 * mk * (1.0 - fw);
              nxy += vec2(dome.x, -dome.y);
            }
            float ang = atan(vLoc.y, vLoc.x); // edge index: DIRS k at angle -k*60°
            float ek = mod(floor(-ang / 1.0471976 + 0.5), 6.0);
            float mask = floor(hl.g * 255.0 + 0.5);
            float border = mod(floor(mask / exp2(ek)), 2.0);
            float rim = smoothstep(0.72, 0.97, hd);
            alb = mix(alb, alb * 0.55 + own.rgb * 0.28, own.a * (0.22 + 0.6 * rim * border));
            emis += own.rgb * own.a * border * smoothstep(0.86, 0.95, hd) * 1.0;
            emis += own.rgb * own.a * 0.02;
            float k = floor(hl.r * 255.0 + 0.5);
            if (k > 0.5) {
              vec3 hc = hlCol(k); float pulse = 0.75 + 0.25 * sin(uTime * 4.0 - length(vW.xz) * 0.8);
              float edge = smoothstep(0.82, 0.96, hd); float fillA = 0.16;
              if (k > 4.5 && k < 5.5) fillA = 0.12 + 0.25 * step(0.5, fract((vW.x + vW.z) * 2.0 - uTime));
              if (k > 1.5 && k < 2.5) { edge = max(edge, smoothstep(0.06, 0.0, abs(hd - 0.62)) * step(0.3, fract(ang * 0.9549 + 0.25 + uTime * 0.2))); }
              if (k > 6.5 && k < 7.5) { edge *= 0.4; fillA = 0.3 + 0.6 * smoothstep(0.3, 0.2, length(vLoc)); }
              emis += hc * (fillA + edge * 0.9) * pulse;
              alb *= 0.8;
            }
            emis += vec3(1.0, 0.95, 0.85) * hl.b * (0.08 + smoothstep(0.88, 0.97, hd) * 1.2);
            if (hl.a > 0.0) { float e = texture2D(tNoise, vW.xz * 0.5 + uTime * 0.05).g; emis += vec3(3.0, 0.8, 0.15) * hl.a * smoothstep(0.5, 0.75, e) * (1.0 - hd * 0.6); alb *= 0.5; }
${style.soft ? `float gl = smoothstep(0.955, 0.985, hd) * uGrid; alb *= 1.0 - 0.4 * gl; emis += vec3(0.07, 0.065, 0.06) * gl;` : 'alb *= 1.0 - 0.3 * uGrid * smoothstep(0.9, 1.0, hd);'}
          } else {
            alb *= mix(0.45, 1.0, clamp(vLoc.y, 0.0, 1.0));
            emis += own.rgb * own.a * smoothstep(0.9, 1.0, vLoc.y) * 0.5;
          }
#if LOOK_TIER > 0
          { Surf hs = Surf(alb, rough, 0.0);
            ageSurf(hs, worldAt(), hN, hh, hEdge, vec4(mix(0.6, 0.3, hNat), 0.0, mix(0.7, 0.3, hNat), hNat), hpx);
            alb = hs.c; rough = hs.r; }
#endif
          alb *= mix(1.0, 0.86 + 0.2 * smoothstep(0.0, 0.9, hh), hp.on);
          diffuseColor.rgb = alb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.08, 1.0);')
        .replace('#include <normal_fragment_maps>', `{ vec2 q = nxy * 0.9 * (1.0 - gPool * 0.9);
          vec3 wn = normalize(normalize(vWN) + hT * q.x - hB * q.y); normal = normalize(toView(wn)); }
          if (hp.on > 0.0) { gSunVis = pomShadow(hp, uSunDir, hN, hgu, hgv); gOcc = mix(1.0, 0.6 + 0.4 * smoothstep(0.0, 0.8, hh), hp.on); }
          gSSS = vec3(0.12, 0.14, 0.06) * hNat;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = emis;');
    }, { sss: true });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.receiveShadow = true; this.mesh.castShadow = true;
    this.group = new THREE.Group(); this.group.add(this.mesh);
    this.cells = []; this.sharp = look.tier > 0;
  }

  nb(c, k) { return this.g.find(this.g.q[c] + DIRS[k][0], this.g.r[c] + DIRS[k][1]); }
  pos(c, out = new THREE.Vector3(), dy = 0) { return out.set(this.g.x[c] * this.S, (this.cells[c]?.top ?? 0) + dy, this.g.y[c] * this.S); }

  /** Weight of each of the first four layers over the ground. */
  paintSplat(cells) {
    const N = this.splatN, d = this.splat.image.data, S = this.S, reach = 1.5 * S;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N * 2 - 1) * this.span, z = ((j + 0.5) / N * 2 - 1) * this.span, w = [0, 0, 0, 0];
      const c0 = this.cellAt(x, z);
      const add = c => { const t = cells[c]; if (!t) return; const dd = Math.hypot(this.g.x[c] * S - x, this.g.y[c] * S - z) / reach; if (dd < 1) w[Math.min(3, t.layer)] += (1 - dd * dd) ** 2; };
      if (c0 >= 0) { add(c0); for (const o of this.g.nb[c0]) add(o); } else for (let c = 0; c < this.n; c++) if (this.g.ring[c] === this.g.R) add(c);
      w[0] += Math.max(0.01, 0.4 - (w[0] + w[1] + w[2] + w[3]));
      const sum = w[0] + w[1] + w[2] + w[3];
      for (let k = 0; k < 4; k++) d[(j * N + i) * 4 + k] = w[k] / sum * 255;
    }
    this.splat.needsUpdate = true;
  }

  /** cells[c] = { h, layer, steps, mosaic, top } */
  build(cells) {
    this.cells = cells;
    if (this.splat) return this.buildSoft(cells);
    const P = [], N = [], A = [], Lc = [], I = [], Rm = [], S = this.S, base = this.style.base ?? -1.2, gap = this.style.gap ?? 0.012;
    let v = 0, rim = [0, 0, 0, 0];
    const vert = (x, y, z, nx, ny, nz, c, layer, top, mos, lx, ly) => { P.push(x, y, z); N.push(nx, ny, nz); A.push(c, layer, top, mos); Lc.push(lx, ly); Rm.push(rim[0], rim[1], rim[2], rim[3]); return v++; };
    const ringTop = (cx, cz, y, r, c, layer, mos, open = 0, outer = r) => {
      rim = [outer, open, 0, 0];
      const o = vert(cx, y, cz, 0, 1, 0, c, layer, 1, mos, 0, 0);
      for (let i = 0; i < 6; i++) { const [x, z] = corner(i, r); vert(cx + x * S, y, cz + z * S, 0, 1, 0, c, layer, 1, mos, x, z); }
      for (let i = 0; i < 6; i++) I.push(o, o + 1 + (i + 1) % 6, o + 1 + i);
    };
    const side = (cx, cz, i, r0, y0, r1, y1, c, layer, g0, g1, wall = 0) => {
      const lo = [y1 - y0, 0, y1 - y0, wall], hi = [0, 0, y1 - y0, wall]; rim = lo;
      const [ax, az] = corner(i, 1), [bx, bz] = corner(i + 1, 1);
      let nx = ax + bx, nz = az + bz; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
      const slope = (r0 - r1) * S / Math.max(1e-3, y1 - y0), nl = Math.hypot(1, slope);
      const o = vert(cx + ax * r0 * S, y0, cz + az * r0 * S, nx / nl, slope / nl, nz / nl, c, layer, 0, 0, 0, g0);
      vert(cx + bx * r0 * S, y0, cz + bz * r0 * S, nx / nl, slope / nl, nz / nl, c, layer, 0, 0, 1, g0);
      rim = hi;
      vert(cx + bx * r1 * S, y1, cz + bz * r1 * S, nx / nl, slope / nl, nz / nl, c, layer, 0, 0, 1, g1);
      vert(cx + ax * r1 * S, y1, cz + az * r1 * S, nx / nl, slope / nl, nz / nl, c, layer, 0, 0, 0, g1);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    for (let c = 0; c < this.n; c++) {
      const t = cells[c]; if (!t) continue;
      const cx = this.g.x[c] * S, cz = this.g.y[c] * S, mos = t.mosaic ?? 1, bev = (this.style.bev ?? 0.05) * S, bw = 0.04;
      // edges that drop away far enough for the relief to break their outline
      const nbs = [], drop = 0.12 * S; let open = 0;
      for (let i = 0; i < 6; i++) {
        // edge between corners i and i+1 faces angle 60°+60i -> DIRS index (5 - i + 6) % 6
        const k = (5 - i + 6) % 6, o = this.nb(c, k), ot = o >= 0 ? cells[o] : null; nbs.push(ot);
        if ((ot ? t.h - ot.h : t.h - base) > drop) open |= 1 << i;
      }
      if (!this.sharp) open = 0;
      ringTop(cx, cz, t.h, 1 - gap - bw, c, t.layer, mos, open, 1 - gap);
      for (let i = 0; i < 6; i++) {
        const ot = nbs[i], low = ot ? Math.min(ot.h, t.h) - bev : base, cut = (open >> i) & 1;
        if (cut) { // the shoulder of an exposed edge is marched as part of the top
          rim = [1 - gap, open, 1, 0];
          const [ax, az] = corner(i, 1), [bx, bz] = corner(i + 1, 1), r0 = 1 - gap, r1 = 1 - gap - bw;
          const nx = (ax + bx) * 0.5, nz = (az + bz) * 0.5;
          const o = vert(cx + ax * r0 * S, t.h - bev, cz + az * r0 * S, nx * 0.6, 0.8, nz * 0.6, c, t.layer, 1, mos, ax * r0, az * r0);
          vert(cx + bx * r0 * S, t.h - bev, cz + bz * r0 * S, nx * 0.6, 0.8, nz * 0.6, c, t.layer, 1, mos, bx * r0, bz * r0);
          vert(cx + bx * r1 * S, t.h, cz + bz * r1 * S, nx * 0.6, 0.8, nz * 0.6, c, t.layer, 1, mos, bx * r1, bz * r1);
          vert(cx + ax * r1 * S, t.h, cz + az * r1 * S, nx * 0.6, 0.8, nz * 0.6, c, t.layer, 1, mos, ax * r1, az * r1);
          I.push(o, o + 1, o + 2, o, o + 2, o + 3);
        } else side(cx, cz, i, 1 - gap, t.h - bev, 1 - gap - bw, t.h, c, t.layer, 1, 1);
        const depth = t.h - bev - low;
        if (depth > 0.001) side(cx, cz, i, 1 - gap, low, 1 - gap, t.h - bev, c, t.layer, ot ? Math.max(0.3, 1 - depth) : 0, 1, cut ? 1 : 2);
      }
      if (t.steps) { // stacked, tapering levels
        let y = t.h, r = 0.9;
        for (let s = 0; s < t.steps; s++) {
          const y1 = y + (t.stepH || 0.16);
          const cut = this.sharp ? 63 : 0;
          for (let i = 0; i < 6; i++) side(cx, cz, i, r, y, r - 0.06, y1, c, t.layer, 0.55, 1, cut ? 1 : 2);
          ringTop(cx, cz, y1, r - 0.06, c, t.layer, mos, cut); y = y1; r -= 0.13;
        }
        t.top = y;
      } else if (t.top === undefined) t.top = t.h;
    }
    this.setGeo(P, N, A, Lc, I, Rm);
  }
  /** Flat, seamless tiles inside a disc of the same ground. */
  buildSoft(cells) {
    this.paintSplat(cells);
    const P = [], N = [], A = [], Lc = [], I = [], S = this.S;
    const vert = (x, y, z, c, lx, lz) => { P.push(x, y, z); N.push(0, 1, 0); A.push(c, 0, 1, 0); Lc.push(lx, lz); return P.length / 3 - 1; };
    for (let c = 0; c < this.n; c++) {
      const t = cells[c]; if (!t) continue; if (t.top === undefined) t.top = t.h;
      const cx = this.g.x[c] * S, cz = this.g.y[c] * S, o = vert(cx, t.h, cz, c, 0, 0);
      for (let i = 0; i < 6; i++) { const [x, z] = corner(i, 1.002); vert(cx + x * S, t.h, cz + z * S, c, x, z); }
      for (let i = 0; i < 6; i++) I.push(o, o + 1 + (i + 1) % 6, o + 1 + i);
    }
    const R = this.style.apron || 60, seg = 48, o = vert(0, -0.03, 0, -1, 0, 0);
    for (let i = 0; i < seg; i++) vert(Math.cos(i / seg * Math.PI * 2) * R, -0.03, Math.sin(i / seg * Math.PI * 2) * R, -1, 0, 0);
    for (let i = 0; i < seg; i++) I.push(o, o + 1 + (i + 1) % seg, o + 1 + i);
    this.setGeo(P, N, A, Lc, I); this.mesh.castShadow = false;
  }
  setGeo(P, N, A, Lc, I, Rm) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('aRim', new THREE.Float32BufferAttribute(Rm || new Float32Array(P.length / 3 * 4), 4));
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('aCell', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aLoc', new THREE.Float32BufferAttribute(Lc, 2));
    g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox();
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }

  water(y, col) {
    if (this.wmesh) return this.wmesh;
    const R = (this.g.R * 1.732 + 1.2) * this.S;
    const g = new THREE.CircleGeometry(R, 6).rotateX(-Math.PI / 2);
    this.wmesh = new THREE.Mesh(g, waterMat(col, { opacity: 0.78 })); this.wmesh.position.y = y; this.wmesh.receiveShadow = true; this.wmesh.renderOrder = 2;
    this.group.add(this.wmesh); return this.wmesh;
  }

  setOwner(c, col, a = 1) { const o = c * 4; if (col) { this.data[o] = col.r * 255; this.data[o + 1] = col.g * 255; this.data[o + 2] = col.b * 255; this.data[o + 3] = a * 255; } else this.data[o + 3] = 0; this.state.needsUpdate = true; }
  setHL(c, k) { this.data[(this.n + c) * 4] = k; this.state.needsUpdate = true; }
  clearHL() { for (let c = 0; c < this.n; c++) this.data[(this.n + c) * 4] = 0; this.state.needsUpdate = true; }
  setEdges(c, mask) { this.data[(this.n + c) * 4 + 1] = mask; this.state.needsUpdate = true; }
  setHover(c) { if (this.hov >= 0) this.data[(this.n + this.hov) * 4 + 2] = 0; this.hov = c; if (c >= 0) this.data[(this.n + c) * 4 + 2] = 255; this.state.needsUpdate = true; }
  setBurn(c, v) { this.data[(this.n + c) * 4 + 3] = v * 255; this.state.needsUpdate = true; }
  /** owners[c] -> index or -1 */
  paint(owners, cols) {
    for (let c = 0; c < this.n; c++) {
      const o = owners[c]; this.setOwner(c, o >= 0 ? cols[o] : null);
      let m = 0; if (o >= 0) for (let k = 0; k < 6; k++) { const x = this.nb(c, k); if (x < 0 || owners[x] !== o) m |= 1 << k; }
      this.setEdges(c, m);
    }
  }

  cellAt(x, z) {
    x /= this.S; z /= this.S;
    const r = z / 1.5, q = x / Math.sqrt(3) - r / 2, s = -q - r;
    let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    return this.g.find(rq, rr);
  }
  /** First cell hit by a ray, honouring tile heights. */
  pick(ray) {
    let best = -1, bt = 1e9;
    const hs = [...new Set(this.cells.filter(Boolean).map(t => t.top))];
    for (const h of hs) {
      const t = (h - ray.origin.y) / ray.direction.y; if (t < 0 || t > bt) continue;
      const c = this.cellAt(ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t);
      if (c >= 0 && this.cells[c] && this.cells[c].top === h) { best = c; bt = t; }
    }
    if (best < 0) { const t = -ray.origin.y / ray.direction.y; const c = this.cellAt(ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t); if (c >= 0 && this.cells[c]) best = c; }
    return best;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.state.dispose(); this.splat?.dispose(); if (this.wmesh) { this.wmesh.geometry.dispose(); this.wmesh.material.dispose(); } this.group.removeFromParent(); }
}
