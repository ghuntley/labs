// Surface detail shared by every lit material.
//
// Parallax occlusion mapping with true silhouettes: each pixel marches its view ray down
// through a height field. Where the ray leaves the solid before it lands, past an outward
// corner or off the curve of a rounded form, the pixel is dropped, so relief shows against
// the sky. Relief also shades itself from the sun.
//
// The same edge data rounds hard corners into micro-bevels, wears their edges, and lays
// panel seams across broad manufactured faces. Smudges, scratches and weathering vary over it.
import { DEPTH } from './relief.js';

// steps at grazing angles, reach in metres, whether silhouettes are cut, steps toward the sun
export const TIERS = { min: [0, 0, 0, 0], low: [8, 10, 0, 0], medium: [14, 18, 1, 0], high: [28, 30, 1, 8], ultra: [40, 45, 1, 12] };
export const depthOf = name => DEPTH[name] || 0;

export const POM_VERT = 'attribute vec4 pomE; attribute vec3 pomK; varying vec4 vPomE; varying vec3 vPomK; varying vec2 vPomUv;';
export const POM_VBEGIN = 'vPomE = pomE; vPomK = pomK; vPomUv = uv;';

export const pomHead = (cut, march) => `
uniform sampler2D tHeight, tGrime; uniform vec4 uPom, uWear, uSss; uniform float uPomD, uAge; uniform vec3 uSunW, uRimW, uBounce;
varying vec4 vPomE; varying vec3 vPomK; varying vec2 vPomUv;
${cut ? '#define POM_CUT' : ''}
${march ? '#define POM_MARCH' : ''}
float pomH(vec2 uv, vec2 gx, vec2 gy) { return 1. - textureGrad(tHeight, uv, gx, gy).r; }
`;

// Leaves pUv (where the ray lands), pGx/pGy (gradients of the flat surface), pShade, pCav,
// and the frame of the face: fEdge (metres to each outward corner), fSize, fAt, fU, fV.
export const POM_MARCH = `
vec2 pUv = vPomUv, pGx = dFdx(vPomUv), pGy = dFdy(vPomUv);
float pShade = 1., pCav = 1.;
vec3 pN = normalize(vWN), p1 = dFdx(vW), p2 = dFdy(vW);
vec3 pRay = vW - cameraPosition; float pDist = length(pRay); pRay /= pDist;
float pCos = -dot(pRay, pN);
vec3 r1 = cross(p2, pN), r2 = cross(pN, p1); float det = dot(p1, r1);
vec3 gu = vec3(0.), gv = vec3(0.); float pScale = 1.;
bool framed = abs(det) > 1e-14;
if (framed) { gu = (r1 * pGx.x + r2 * pGy.x) / det; gv = (r1 * pGx.y + r2 * pGy.y) / det; pScale = inversesqrt(max(length(gu) * length(gv), 1e-8)); }
vec3 fU = gu / max(length(gu), 1e-6), fV = gv / max(length(gv), 1e-6);
vec4 hard = step(vPomE, vec4(450.)), rounded = step(vec4(450.), vPomE) * step(vPomE, vec4(950.));
vec4 fAll = (vPomE - rounded * 500. - (1. - hard - rounded) * 1000.) * pScale;
vec4 fEdge = mix(vec4(1e3), fAll, hard), fOut = mix(vec4(1e3), fAll, hard + rounded);
bool fKnown = framed && vPomE.x < 5000.;
vec2 fAt = fAll.xy, fSize = fAll.xy + fAll.zw;
float fNear = min(min(fOut.x, fOut.y), min(fOut.z, fOut.w));
float fPix = max(length(p1), length(p2));
#ifdef POM_MARCH
{
  float pFade = (1. - smoothstep(uPom.y * .6, uPom.y, pDist)) * vPomK.z;
  if (framed && pFade > .02 && pCos > .02 && uPom.x > 0.) {
    float pD = uPomD * pFade, pW = pD * pScale;
    vec3 trav = pRay * (pW / max(pCos, .12));
    vec2 dUv = vec2(dot(gu, trav), dot(gv, trav));
    float px = length(dUv) / max(max(length(pGx), length(pGy)), 1e-6);
    if (px > .75) {
      float tEnd = 1., bend = 0.;
      #ifdef POM_CUT
      vec2 lim = vec2(dUv.x < 0. ? fEdge.x : fEdge.z, dUv.y < 0. ? fEdge.y : fEdge.w) / pScale / max(abs(dUv), vec2(1e-6));
      tEnd = min(lim.x, lim.y);
      float run = length(dUv);
      if (run > 1e-6) { vec2 w2 = dUv * dUv / (run * run); bend = .5 * dot(vPomK.xy, w2) * run * run / pD; }
      #endif
      // on a curve the surface falls away beneath the ray
      float tMax = bend > .5 ? .5 / bend : 1.;
      float tStop = min(tMax, tEnd);
      int n = max(4, int(mix(uPom.x, max(4., uPom.x * .3), pCos) * clamp(px / 24., .4, 1.) + .5));
      float dt = tStop / float(n);
      float t = 0., gap = pomH(pUv, pGx, pGy), tPrev = 0., gPrev = gap; bool hit = gap <= .002;
      for (int i = 1; i <= 48; i++) {
        if (hit || i > n) break;
        tPrev = t; gPrev = gap; t = dt * float(i);
        gap = pomH(pUv + dUv * t, pGx, pGy) - (t - bend * t * t);
        hit = gap <= 0.;
      }
      #ifdef POM_CUT
      if (!hit && (tEnd < 1. || bend > .5) && pFade > .3) discard;
      #endif
      if (hit && t > 0.) {
        #ifdef POM_CUT
        for (int i = 0; i < 3; i++) {
          float tm = .5 * (tPrev + t), gm = pomH(pUv + dUv * tm, pGx, pGy) - (tm - bend * tm * tm);
          if (gm <= 0.) { t = tm; gap = gm; } else { tPrev = tm; gPrev = gm; }
        }
        #endif
        t = mix(tPrev, t, clamp(gPrev / max(gPrev - gap, 1e-5), 0., 1.));
      }
      pUv += dUv * t;
      float z = t - bend * t * t;
      pCav = mix(1., .62 + .38 * (1. - z), pFade * .8);
      float sc = dot(uSunW, pN);
      if (uPom.w > 0. && sc > .03 && z > .03) {
        vec3 st = uSunW * (pW * z / max(sc, .15));
        vec2 sUv = vec2(dot(gu, st), dot(gv, st));
        int m = int(uPom.w); float occ = 0.;
        for (int i = 1; i <= 12; i++) {
          if (i > m) break;
          float f = float(i) / float(m);
          occ = max(occ, (z * (1. - f) - pomH(pUv + sUv * f, pGx, pGy)) * (1. - f * .6) * 8.);
        }
        pShade = 1. - clamp(occ, 0., 1.) * .75 * pFade;
      }
    }
  }
}
#endif
`;

// uWear: x imperfections, y edge wear, z weathering, w panel size in metres (0 for none)
export const WEAR_COLOR = `
float wNear = 1. - smoothstep(12., 40., pDist);
vec2 wUv = pUv * pScale;
vec3 wG = texture2D(tGrime, wUv * .9).rgb;
float wSmudge = (wG.r - .55) * uWear.x * wNear, wScratch = wG.g * uWear.x * wNear;
// chipped and rubbed corners
float wChip = 0.;
if (fNear < .08 && uWear.y > 0.) {
  float c = texture2D(tGrime, wUv * 2.3 + .37).b, patchy = texture2D(uNoise, wUv * .7 + .1).g;
  float reach = min(.01 + .04 * uWear.y, min(fSize.x, fSize.y) * .15 + .004);
  wChip = smoothstep(0., .2, (1. - fNear / reach) * .55 + (c - .5) * 2.4 + (patchy - .55) * 1.6 - .35) * min(1., uWear.y * 1.3) * wNear * clamp(uAge + .4, 0., 1.);
}
// rain streaks down walls, grime in crevices and along the foot of things
float wDirt = 0.;
if (uWear.z * uAge > 0.) {
  float wall = 1. - abs(pN.y);
  float along = dot(vW.xz, normalize(vec2(-pN.z, pN.x) + 1e-4));
  float streak = texture2D(uNoise, vec2(along * .35, vW.y * .03)).g * .65 + texture2D(uNoise, vec2(along * 1.7, vW.y * .12)).b * .35;
  float blot = texture2D(uNoise, vW.xz * .11 + vW.y * .07).r;
  wDirt = smoothstep(.5, .8, streak) * wall * .7 + smoothstep(.55, .85, blot) * .4 + (1. - vAO) * .8;
  if (fKnown && wall > .7) wDirt += (1. - smoothstep(0., min(.5 + blot * .6, fSize.y * .5), fAt.y)) * .6;
  wDirt = clamp(wDirt * uWear.z * uAge, 0., 1.);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .56, .48), wDirt * .75);
}
// seams between panels
float wSeam = 0.; vec2 wSeamN = vec2(0.);
if (uWear.w > 0. && fKnown && min(fSize.x, fSize.y) > uWear.w * .8) {
  vec2 cnt = max(floor(fSize / uWear.w + .5), 1.), cell = fSize / cnt;
  vec2 q = fAt / cell, id = floor(q), f = (fract(q) - .5) * cell;
  vec2 d = cell * .5 - abs(f);
  float wd = max(.006, fPix * .8), k = 1. - smoothstep(.02, .08, fPix);
  vec2 s2 = (1. - smoothstep(wd * .4, wd * 1.4, d)) * step(1.5, cnt);
  wSeam = max(s2.x, s2.y) * k;
  wSeamN = sign(f) * s2 * k;
  float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= (1. + (h - .5) * .06 * k) * (1. - wSeam * .55);
}
`;
export const WEAR_PAINT = 'diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(.5, .5, .52), .45) * 1.05, wChip * .85); diffuseColor.rgb += wScratch * .02;';
export const WEAR_STONE = 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + .012, wChip * .7);';
export const WEAR_METAL = 'diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.5 + .12, vec3(1.)), wChip);';

export const WEAR_ROUGH = 'roughnessFactor += wSmudge * .35 + wScratch * .25 + wDirt * .15 + wSeam * .3 - wChip * .12;';
export const WEAR_NORMAL = `
{
  // a micro-bevel: the normal rolls over toward each outward corner
  float bw = max(clamp(min(fSize.x, fSize.y) * .12, .004, .025), fPix * 1.5);
  vec4 b = (1. - smoothstep(0., bw, fEdge)) * (1. - smoothstep(.03, .1, fPix));
  vec3 tilt = fU * (b.z - b.x - wSeamN.x * .6) + fV * (b.w - b.y - wSeamN.y * .6);
  tilt += (fU * wSmudge + fV * (wG.b - .5) * uWear.x * wNear) * .04;
  normal = normalize(normal + mat3(viewMatrix) * tilt * .9);
}
`;
export const WEAR_LIGHT = `
reflectedLight.directDiffuse *= pShade; reflectedLight.directSpecular *= pShade; reflectedLight.indirectDiffuse *= pCav; reflectedLight.indirectSpecular *= pCav;
{
  vec3 wN = inverseTransformDirection(normal, viewMatrix);
  // light thrown back up off the ground
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (.55 - .45 * wN.y) * vAO;
  // a rim where the key light grazes past
  float fr = pow(1. - saturate(dot(wN, -pRay)), 4.);
  reflectedLight.indirectSpecular += uRimW * fr * (.25 + .75 * saturate(dot(pRay, uSunW) * .5 + .5 + wN.y * .3)) * vAO * (1. - roughnessFactor * .6);
  if (uSss.a > 0.) {
    // light carried through thin or fleshy matter
    float back = pow(saturate(dot(pRay, normalize(uSunW + wN * .4))), 3.);
    float wrapd = saturate((dot(wN, uSunW) + .5) / 1.5) - saturate(dot(wN, uSunW));
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uSss.rgb * uSss.a * (uSunC * (back * .5 + wrapd * .6) + uAmb * .3);
  }
}
`;
