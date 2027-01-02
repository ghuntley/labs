// How people take light: scattering under the skin, wet eyes, the sheen of hair and cloth.
import * as THREE from '../../gfx/three.js';
import { U, BOUNCE_GLSL, noiseTexture } from '../../gfx/materials.js';
import { RIG } from '../../gfx/light.js';

// Pre-integrated scattering: light diffused around a ring of each curvature (Penner), x = N.L, y = curvature.
let LUT = null;
export function scatterLut() {
  if (LUT) return LUT;
  const W = 64, H = 16, d = new Uint8Array(W * H * 4);
  const G = [[0.233, 0.455, 0.649, 0.0064], [0.1, 0.336, 0.344, 0.0484], [0.118, 0.198, 0, 0.187], [0.113, 0.007, 0.007, 0.567], [0.358, 0.004, 0.004, 1.99], [0.078, 0, 0, 7.41]];
  const prof = (r, c) => { let s = 0; for (const g of G) s += g[c] * Math.exp(-r * r / (2 * g[3])); return s; };
  for (let j = 0; j < H; j++) {
    const R = 1 / (0.004 + (j / (H - 1)) * 0.07); // radius in mm
    for (let i = 0; i < W; i++) {
      const th = Math.acos((i / (W - 1)) * 2 - 1), acc = [0, 0, 0], tot = [0, 0, 0];
      for (let s = -40; s <= 40; s++) {
        const a = (s / 40) * Math.PI, dist = Math.abs(2 * R * Math.sin(a / 2)), l = Math.max(0, Math.cos(th + a));
        for (let c = 0; c < 3; c++) { const w = prof(dist, c); acc[c] += l * w; tot[c] += w; }
      }
      for (let c = 0; c < 3; c++) d[(j * W + i) * 4 + c] = Math.round(Math.min(1, acc[c] / tot[c]) * 255);
      d[(j * W + i) * 4 + 3] = 255;
    }
  }
  LUT = new THREE.DataTexture(d, W, H); LUT.magFilter = LUT.minFilter = THREE.LinearFilter; LUT.needsUpdate = true;
  return LUT;
}

const HEAD = /* glsl */`
varying vec2 vCUv; varying vec3 vBind;
uniform vec4 uFx, uFx2; uniform vec3 uRim, uFill, uTint, uAura, uBounce, uSunV, uKeyD, uKeyC, uRimD, uRimC; uniform vec4 uRigAt; uniform sampler2D uNoise;
uniform vec3 uDye, uTrim, uLampC; uniform vec2 uIce; uniform float uTime, uGlow, uFlashK;
float cAO = 1., cSpec = 1., cSSS = 0., cThin = 0., cCurv = .3, cSheen = 0., cIn = 0., cOcc = 1., cDirectK = 1.;
vec3 cNg = vec3(0., 0., 1.), cGlint = vec3(0.), cEmit = vec3(0.), cTan = vec3(0., 1., 0.); float cAniso = 0., cShift = 0.;
int cKind = 0;
vec3 cSafe(vec3 v, vec3 f){ float l = dot(v, v); return l > 1e-10 ? v * inversesqrt(l) : f; }
float cLum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 cLin(vec3 c){ return c * c * (c * .3 + .7); }
vec3 cCap(vec3 s, float k){ float l = max(max(s.r, s.g), s.b); return l > 1e-5 ? s * (k * (1. - exp(-l / k)) / l) : s; }
mat3 cFrame(vec3 p, vec3 n, vec2 uv){
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)), k = det > 1e-20 ? inversesqrt(det) : 0.;
  return mat3(T * k, B * k, n);
}
// tilt a normal by the screen slope of a height in metres
vec3 cBump(vec3 p, vec3 n, float h){
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return cSafe(abs(det) * n - g, n);
}
// occlusion that lets red through, as light bouncing inside skin does
vec3 cSkinAO(float a){ vec3 al = vec3(.9, .5, .4); return max(vec3(a), ((a * (2.0404 * al - .3324) + (-4.7951 * al + .6417)) * a + (2.7552 * al + .6903)) * a); }
`;

// Shared by every surface of a person. `skin` is the RE_Direct_Skin body from gfx/actors.js.
const brdf = skin => /* glsl */`
uniform sampler2D tLut;
PhysicalMaterial cMat2;
vec3 cThrough(vec3 L, vec3 V, vec3 N, float thin){
  vec3 H = cSafe(L + N * .4, L);
  float t = (pow(saturate(dot(V, -H)), 2.) * 1.1 + saturate(-dot(N, L) * .9 + .1) * .3) * thin;
  return t * mix(vec3(1., .16, .07), vec3(1., .36, .2), thin * thin);
}
${skin}
void RE_Direct_Cast(const in IncidentLight I, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R){
  vec3 L = I.direction, C = I.color * cDirectK; float nl = dot(N, L);
#if defined(C_HEAD) || defined(C_BODY)
  if (cKind == 0) { RE_Direct_Skin(L, C, N, V, M, R); return; }
#endif
#ifdef C_HEAD
  if (cKind == 1) { // inside the mouth
    R.directDiffuse += C * saturate(dot(cNg, L) * .5 + .5) * .55 * M.diffuseContribution * RECIPROCAL_PI;
    R.directSpecular += cCap(C * saturate(nl) * BRDF_GGX(L, V, N, M) * .25, .15);
    return;
  }
  // the eye: soft light over the ball, a sharp glint off the cornea
  float ng = dot(cNg, L);
  R.directDiffuse += C * saturate(ng * .6 + .4) * .8 * M.diffuseContribution * RECIPROCAL_PI;
  float nh = saturate(dot(N, cSafe(L + V, N)));
  cGlint += C * (pow(nh, 700.) * 5. + pow(nh, 90.) * .06) * step(0., ng);
#elif defined(C_HAIR)
  vec3 T = cSafe(cTan - N * dot(cTan, N) * .5, vec3(0., 1., 0.)), H = cSafe(L + V, N);
  float w = saturate(nl * .6 + .4);
  R.directDiffuse += C * mix(w * w * 1.25, saturate(nl * .8 + .2) * 1.05, smoothstep(.08, .4, cLum(M.diffuseColor))) * M.diffuseContribution * RECIPROCAL_PI;
  // two lobes along the strand: a white one off the surface and a coloured one from within
  float d1 = dot(cSafe(T + N * (cShift - .08), T), H), d2 = dot(cSafe(T + N * (cShift + .12), T), H);
  float s1 = pow(sqrt(max(0., 1. - d1 * d1)), mix(160., 40., M.roughness)), s2 = pow(sqrt(max(0., 1. - d2 * d2)), mix(50., 14., M.roughness));
  float vis = smoothstep(-.1, .5, nl) * cAO;
  // pale hair scatters so much that its sheen hardly shows
  float pale = smoothstep(.08, .4, cLum(M.diffuseColor));
  R.directSpecular += cCap(C * vis * cAniso * (s1 * mix(.035, .02, pale) + s2 * mix(.3, .12, pale) * (M.diffuseColor + .012)), .3);
  R.directDiffuse += C * pow(saturate(dot(V, -L)), 4.) * .25 * (M.diffuseColor + .01) * cAniso; // light through the fringe
#else
  float d = saturate(nl);
  vec3 irr = d * C;
  R.directSpecular += cCap(irr * BRDF_GGX(L, V, N, M) * M.multiScatteringCompensation * cSpec, 3.);
  R.directDiffuse += C * (cKind == 1 ? saturate(nl * .85 + .15) * .95 : d) * M.diffuseContribution * RECIPROCAL_PI;
  if (cSheen > 0.) {
    float nh = saturate(dot(N, cSafe(L + V, N))), s = max(1. - nh * nh, .008);
    R.directSpecular += irr * pow(s, 2.5) * cSheen * (M.diffuseColor * .8 + .04) * .5;
  }
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const RIG_GLSL = /* glsl */`
if (uRigAt.w > 0.) {
  vec3 wp = ((vec4(geometryPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
  float rk = 1. - smoothstep(uRigAt.w * .5, uRigAt.w, distance(wp, uRigAt.xyz));
  if (rk > 0.) {
    directLight.visible = true;
    directLight.direction = cSafe(mat3(viewMatrix) * uKeyD, vec3(0., 1., 0.)); directLight.color = uKeyC * rk;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    directLight.direction = cSafe(mat3(viewMatrix) * uRimD, vec3(0., 1., 0.)); directLight.color = uRimC * rk;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}`;

const OUT = /* glsl */`
{
  vec3 Vd = normalize(vViewPosition); float nv = saturate(dot(normal, Vd)), fr = pow(1. - nv, 3.);
  outgoingLight += diffuseColor.rgb * uFill * (.4 + .6 * nv) * (1. - metalnessFactor) * cAO * (1. - .7 * cIn) * .7;
  float side = .45 + .55 * saturate(dot(normal, cSafe(vec3(uSunV.x, .6, -.5), vec3(0., 1., 0.))) * .5 + .5);
  outgoingLight += cCap(uRim * fr * (.5 + .5 * normal.y) * side * cRimK * cAO * (1. - cIn) * mix(.5, 1., gSunVis), .5);
  outgoingLight += cEmit;
  outgoingLight += uAura * uFx.z * (.25 + 2. * fr * fr) * (.7 + .6 * nz);
  if (uFx.x > 0.) {
    float sh = .6 + .4 * sin(vBind.y * 40. - uFx.w * 5. + nz * 8.);
    outgoingLight = mix(outgoingLight, uAura * (.15 + 1.8 * fr * fr + cLum(diffuseColor.rgb) * 2.) * sh, uFx.x);
  }
  if (uFx2.y > 0.) outgoingLight += uAura * 4. * (1. - smoothstep(0., .12, nz - (uFx2.y * 1.1 - .05)));
  outgoingLight += vec3(1., .9, .8) * uFx2.x * uFlashK;
  if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
  outgoingLight = min(outgoingLight, vec3(60.));
}`;

const KINDS = {
  // ---------------------------------------------------------------- head
  head: {
    def: 'C_HEAD',
    vh: `attribute vec4 aAtt; attribute vec4 aRest; varying vec4 vAtt; varying vec4 vRest; varying vec3 vEyeV; varying vec3 vEyeH; uniform mat3 uEyeRot; uniform vec4 uEyeP;`,
    vb: `vAtt = aAtt; vRest = aRest; if (aRest.w > 1.5) transformed -= aRest.xyz * (.0018 * smoothstep(.5, 1., uEyeP.y));`,
    vp: `vEyeV = vec3(0., 0., 1.); vEyeH = vEyeV;
      if (aRest.w > 1.5) { vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz; vEyeV = cSafeV((cameraPosition - wp) * (mat3(modelMatrix) * mat3(skinMatrix))); vEyeH = uEyeRot * aRest.xyz; }`,
    // uSkinP: roughness bias, pores, relief, flush. uEyeP: pupil, closure, white, drop. uLids: inner, outer, top, bottom.
    fh: `varying vec4 vAtt; varying vec4 vRest; varying vec3 vEyeV; varying vec3 vEyeH;
      uniform sampler2D tAlb, tNrm, tMask, tWr, tPore, tFace; uniform vec3 uTone, uIris, uWr; uniform vec4 uSkinP, uEyeP, uLids; uniform float uRed;
      vec3 faceTex(vec2 uv, float side){ return textureLod(tFace, vec2(clamp(uv.x, .004, .996) * .5 + side * .5, .3333 + clamp(uv.y, .004, .996) * .6667), 0.).rgb; }
      float cRimK = .55;`,
    surf: `
      vec3 tn = vec3(0., 0., 1.); float bump = 0.; vec3 nG = normalize(vNormal);
      mat3 fr0 = cFrame(-vViewPosition, nG, vCUv);
      float deep = 1. - smoothstep(.06, .22, cLum(uTone));
      if (vRest.w < .5) {
        cKind = 0;
        vec3 alb = texture2D(tAlb, vCUv).rgb, mk = texture2D(tMask, vCUv).rgb;
        vec3 nr = vec3(.5, .5, 1.); vec2 pr = vec2(0.); float mot = .5, wrk = 0.;
        #ifdef C_FINE
        nr = texture2D(tNrm, vCUv).rgb;
        vec3 p1 = texture2D(tPore, vCUv * 16.).rgb; mot = texture2D(tPore, vCUv * 5. + .37).b; pr = p1.xy * 2. - 1.;
        wrk = clamp(dot(texture2D(tWr, vCUv).rgb, uWr), 0., 1.);
        #endif
        float spread = clamp((mk.b - .4) * 5., 0., 1.), thin = clamp((mk.b - .6) * 2.5, 0., 1.), outer = smoothstep(.1, .4, mk.b);
        float hairy = 1. - smoothstep(.35, .62, nr.b), cav = mix(nr.b, 1., hairy);
        float shut = uEyeP.y, open = 1. - shut * smoothstep(.1, .6, vAtt.b);
        alb *= .97 + .06 * mot;
        alb = mix(alb, alb * vec3(1.08, .86, .84), uSkinP.w * outer);
        alb *= 1. - vec3(.10, .15, .15) * wrk;
        cAO = mix(.85, mk.r, open);
        cIn = vAtt.a;
        if (cIn > 0.) { float dp = smoothstep(.075, .125, vRest.z + abs(vRest.x) * .6); alb = mix(alb, mix(vec3(.03, .007, .006), vec3(.16, .04, .035), dp), cIn); cAO = mix(cAO, .3 + .3 * dp, cIn); }
        diffuseColor.rgb = alb;
        rough = clamp(mk.g + uSkinP.x + (mot - .5) * .1 + (1. - cav) * .5 + hairy * .3 + deep * .03, .15, 1.);
        float pk = uSkinP.y * (1. - vAtt.g) * outer * (1. - hairy) * (1. - .6 * vAtt.b);
        tn = normalize(vec3((nr.xy * 2. - 1.) * uSkinP.z * open + pr * pk, 1.));
        bump = -wrk * .0004;
        cSSS = (.55 + .45 * spread) * outer * (1. - hairy * .8); cCurv = clamp(.25 + vAtt.r * .6 + spread * .2, 0., 1.);
        cThin = thin * (1. - hairy) * mix(1., .6, deep);
        cSpec = mix(.9, .9, deep) * (1. - .6 * hairy) * smoothstep(.3, .8, mk.r) * mix(.5, 1., cav) * (1. - cIn);
        cSheen = .1 * outer;
      } else if (vRest.w < 1.5) {
        cKind = 1; diffuseColor.rgb = cLin(faceTex(vCUv, 1.)); rough = .4; cAO = .8; cIn = 1.; cRimK = 0.;
      } else {
        cKind = 2; cRimK = 0.;
        vec3 e = normalize(vRest.xyz), v = cSafe(vEyeV, vec3(0., 0., 1.)); float sd = vRest.w > 2.5 ? -1. : 1.;
        const float IR = .415;
        vec2 ec = e.xy - vec2(0., uEyeP.w); float r0 = length(ec), aa = max(fwidth(r0), .004);
        // refract through the cornea onto the iris
        vec3 rd = refract(-v, e, 1. / 1.336); float zp = sqrt(1. - IR * IR) - .06;
        vec2 q = (ec + rd.xy * clamp((zp - e.z) / min(rd.z, -.1), 0., .5)) / IR;
        float soft = max(.05, aa), irisM = (1. - smoothstep(IR - soft, IR + soft * .8, r0)) * step(0., e.z);
        float r = length(q), pu = uEyeP.x, rr = r < pu ? r / pu * .34 : .34 + (r - pu) / (1. - pu) * .66;
        vec2 qd = q / max(r, 1e-4); qd.x *= sd;
        vec3 it = faceTex(.5 + qd * min(rr, 1.) * .25, 0.);
        vec3 iris = mix(uIris, uIris * vec3(1.35, 1.1, .8) + vec3(.012, .007, .003), it.g * .6) * mix(1., it.r * 2., 1.);
        iris *= 1. - .5 * smoothstep(.7, 1.02, r);
        float pw = max(pu * .14, aa / IR); iris *= smoothstep(pu - pw, pu + pw, r);
        iris *= .8 + .55 * smoothstep(.3, -.8, q.y); // light gathered on the far side of the iris
        // the opening between the lids, fixed to the head
        vec3 h = normalize(vEyeH); float hx = h.x * sd, u = clamp((hx - uLids.x) / (uLids.y - uLids.x), 0., 1.), uc = clamp(-uLids.x / (uLids.y - uLids.x), .1, .9);
        float arc = pow(max(u < uc ? sin(1.5708 * u / uc) : sin(1.5708 * (1. - u) / (1. - uc)), 0.), .7), mid = mix(uLids.w, uLids.z, .25);
        float dTop = mix(mid, uLids.z, arc) - h.y, dBot = h.y - mix(mid, uLids.w, arc), edge = min(u, 1. - u);
        float occ = mix(.28, 1., smoothstep(-.02, .36, dTop)) * mix(.72, 1., smoothstep(-.02, .12, dBot)) * mix(.5, 1., smoothstep(0., .32, edge));
        vec3 st = faceTex(.5 + e.xy * .5, 0.);
        vec3 scl = vec3(.50, .45, .42) * uEyeP.z;
        scl = mix(scl * vec3(.86, .88, .95), scl, smoothstep(IR, IR * 1.4, r0)) * (1. - .25 * smoothstep(IR * 1.2, .95, r0));
        scl = mix(scl, vec3(.40, .22, .19) * uEyeP.z, clamp((1. - smoothstep(0., .38, edge)) * .5 + st.b * (.3 + uRed) + uRed * .3 + smoothstep(.6, .95, r0) * .25, 0., .8));
        scl = mix(scl, vec3(.32, .16, .14) * uEyeP.z, (1. - smoothstep(.02, .12, u)) * .75);
        diffuseColor.rgb = max(mix(scl, iris, irisM) * (occ + (1. - occ) * vec3(.10, .06, .05)), vec3(.006));
        cOcc = occ; rough = .06;
        // the tear line along the lower lid catches light
        cGlint += (uFill + uRim * .3) * exp(-(dBot - .03) * (dBot - .03) / .0006) * smoothstep(.1, .3, edge) * .5;
      }`,
    nrm: `if (cKind == 0) { normal = cSafe(fr0 * tn, normal); 
#ifdef C_FINE
normal = cBump(-vViewPosition, normal, bump);
#endif
 }`,
    pre: `cMat2 = material; cMat2.roughness = max(.2, material.roughness * .62);
      material.specularColor = vec3(.028); material.specularColorBlended = vec3(.028); cMat2.specularColorBlended = vec3(.028);`,
    post: `if (cKind == 0) {
        reflectedLight.indirectDiffuse *= cSkinAO(cAO); reflectedLight.indirectSpecular *= cAO * cAO * cSpec * .9;
        reflectedLight.directDiffuse *= mix(vec3(1.), cSkinAO(cAO), .45);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * cSheen * pow(1. - saturate(dot(normal, geometryViewDir)), 4.) * cLum(reflectedLight.indirectDiffuse) * 2.;
      } else if (cKind == 1) { reflectedLight.indirectDiffuse *= .6; reflectedLight.indirectSpecular *= .1; }
      else { reflectedLight.indirectSpecular = cCap(reflectedLight.indirectSpecular * 1.6, .6) * smoothstep(.25, .8, cOcc); reflectedLight.directSpecular = cCap(cGlint, 1.5) * smoothstep(.2, .7, cOcc); }`,
  },
  // ---------------------------------------------------------------- body and clothes
  body: {
    def: 'C_BODY',
    vh: `attribute vec4 aCol, aCol2, aMat, aTex, aFin; varying vec4 vCol, vCol2, vMat, vTex, vFin;`,
    vb: `vCol = vec4(aCol.rgb, aCol.a); vCol2 = aCol2; vMat = aMat; vTex = aTex; vFin = aFin;`,
    vs: `transformed += uSway * aFin.b;`,
    fh: `varying vec4 vCol, vCol2, vMat, vTex, vFin; uniform highp sampler2DArray tMaps, tFab; uniform vec4 uFab; uniform vec4 uScreen;
      float cRimK = .8;
      vec3 dye(float c, vec3 base){ return c < .5 ? base : c < 1.5 ? uDye : c < 2.5 ? uTrim : uLampC; }
      // Pictures moving over the clothes of the future: skies, seas, drifting light.
      vec3 picture(vec3 p, float kind, float seed){
        float t = uTime * .15 + seed * 10.; vec2 q = vec2(p.x + p.z * .5, p.y);
        float n = texture2D(uNoise, q * .9 + vec2(t * .3, t * .1)).r, m = texture2D(uNoise, q * 2.1 - vec2(t * .2, -t * .25)).g;
        float y = fract((p.y - .75) * 1.3);
        if (kind < 1.5) { // sunset over water
          vec3 sky = mix(vec3(1., .45, .15), vec3(.25, .2, .6), smoothstep(.3, 1., y));
          float sun = smoothstep(.09, .06, length(vec2(p.x, y * .7 - .32 - .05 * sin(t))));
          vec3 sea = mix(vec3(.05, .15, .35), vec3(.9, .5, .3), smoothstep(.5, .8, m) * (1. - abs(p.x) * 5.));
          return mix(sea, sky + sun * vec3(1., .8, .5) + (n - .5) * .4, step(.35, y));
        } else if (kind < 2.5) { // aurora
          float b = sin(q.x * 9. + n * 6. + t * 3.) * .5 + .5;
          return mix(vec3(.02, .05, .15), mix(vec3(.1, .9, .6), vec3(.6, .2, .9), m), b * b * smoothstep(.2, .7, n));
        } else if (kind < 3.5) { // drifting blossoms
          vec2 g = q * 9. + vec2(sin(t) * .5, t * 2.); vec2 c = floor(g), f = fract(g) - .5; float h = fract(sin(dot(c, vec2(12.9, 78.2))) * 437.5);
          float a = atan(f.y, f.x + 1e-4), r = length(f) + .08 * cos(a * 5. + h * 6.);
          return mix(vec3(.08, .2, .12) * (.6 + n), mix(vec3(1., .3, .4), vec3(1., .8, .5), h), smoothstep(.3, .24, r) * step(.3, h));
        } else if (kind < 4.5) { // stars
          vec2 g = q * 40. + t; float h = fract(sin(dot(floor(g), vec2(7.1, 157.3))) * 437.5);
          return vec3(.03, .05, .15) + vec3(.3, .15, .5) * smoothstep(.4, .8, n) + step(.93, h) * smoothstep(.3, 0., length(fract(g) - .5)) * (.6 + .4 * sin(t * 20. + h * 90.));
        } else if (kind < 5.5) { // fire
          float f = texture2D(uNoise, vec2(q.x * 2., q.y * 1.2 - uTime * .4)).r;
          return mix(vec3(.05, .0, .0), vec3(1., .4, .08), smoothstep(.35, .75, f + (1. - y) * .3)) * 1.3;
        }
        return mix(vec3(.1, .3, 1.), vec3(1., .1, .1), step(.5, fract(uTime * 1.5 * uFlashK + step(0., p.x) * .5))) * (.4 + .6 * step(.5, fract(p.y * 8.)));
      }`,
    surf: `
      int fam = int(vTex.z + .5); cKind = fam == 4 ? 0 : fam == 0 || fam == 6 ? 1 : 2;
      float code = floor(vCol2.a * 255. + .5);
      vec3 c1 = dye(mod(code, 4.), cLin(vCol.rgb)), c2 = dye(floor(code / 4.), cLin(vCol2.rgb));
      vec4 mp = texture(tMaps, vec3(vCUv.x, 1. - vCUv.y, floor(vTex.x + .5)));
      vec3 alb = mix(c1, c2, mp.a) * (mp.b * 1.6); vec3 tn = vec3(mp.xy * 2. - 1., 1.);
      rough = vMat.r; metal = vMat.g; cSheen = vMat.b; cAO = vCol.a;
      if (fam == 4) {
        alb = c1; tn = vec3(0., 0., 1.); cSSS = .6 + .4 * vFin.r; cThin = vFin.r * .8; cCurv = .4 + .4 * vFin.r; cSpec = .7; cSheen = 0.; cRimK = .55;
      } else {
        #ifdef C_FINE
        vec2 fq = vCUv * vTex.w; float near = 1. - smoothstep(.15, .6, length(fwidth(fq)));
        vec3 fb = texture(tFab, vec3(fq, floor(vTex.y + .5))).rgb;
        alb *= mix(1., fb.b * 2., .35 + .65 * near); tn.xy += (fb.xy * 2. - 1.) * near * .8;
        vec2 mq = vec2(vBind.x + vBind.z * .7, vBind.y + vBind.z * .3) * 2.2;
        vec3 mk = texture(tFab, vec3(mq, uFab.x)).rgb, cr = texture(tFab, vec3(mq * .8 + .3, uFab.y)).rgb;
        float wear = vMat.a, edge = vFin.r * wear, rub = vFin.g * wear;
        if (fam == 0 || fam == 1) tn.xy += (cr.xy * 2. - 1.) * (.25 + wear);
        rough += (mk.r - .5) * .12 - (fb.b - .5) * .1;
        float worn = smoothstep(.35, .8, max(edge, rub) * (.6 + .8 * mk.r) + mk.g * wear * .5);
        if (fam == 0) { alb = mix(alb, mix(alb, vec3(cLum(alb)), .4) * 1.3 + .008, worn * .4); rough += worn * .05; }
        else if (fam == 1) { alb = mix(alb, alb * 1.8 + vec3(.04, .025, .015), worn * .6); rough += worn * .15 - rub * .1; }
        else if (fam == 2) { alb = mix(alb, vec3(.25), worn * mk.g); rough += mk.g * .2; }
        else if (fam == 3) rough += (mk.r - .5) * .2 + mk.g * .2;
        float dirt = smoothstep(.55, .9, mk.b + wear * .35 - .1) * wear * (1.2 - smoothstep(0., 1.2, vBind.y) * .6);
        alb = mix(alb, alb * vec3(.55, .5, .44), clamp(dirt, 0., .8)); rough = mix(rough, .95, clamp(dirt, 0., 1.));
        #endif
        alb *= uTint;
        if (fam == 5) { cEmit = c1 * (.9 + 3. * uFx2.z) * uGlow; alb *= .3; }
        if (fam == 6 && uScreen.y > 0.) { vec3 pic = picture(vBind, uScreen.x, uScreen.z) * (mp.b * 1.6); alb = mix(alb, pic * .5, .6 * uScreen.w); cEmit = pic * uScreen.y * (.5 + .5 * cAO); }
        if (fam == 7) cEmit = vec3(.5, .6, .8) * .03;
      }
      float ice = max(uIce.x * step(vBind.y, .95), uIce.y);
      if (ice > 0.) { ice = smoothstep(0., .5, ice * 1.5 - nz * .5); alb = mix(alb, vec3(.55, .75, 1.), ice * .7); rough = mix(rough, .2, ice); cEmit += vec3(.3, .6, 1.) * ice * .15; }
      diffuseColor.rgb = alb;`,
    nrm: `if (cKind != 0) { mat3 fr0 = cFrame(-vViewPosition, normal, vCUv); normal = cSafe(fr0 * normalize(tn), normal); }`,
    pre: `cMat2 = material; cMat2.roughness = .35;`,
    post: `if (cKind == 0) { reflectedLight.indirectDiffuse *= cSkinAO(cAO); reflectedLight.indirectSpecular *= cAO * .7; }
      else {
        reflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= cAO * cAO;
        reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * cSheen * pow(1. - saturate(dot(normal, geometryViewDir)), 3.) * 1.5 + irradiance * cSheen * .01 * pow(1. - saturate(dot(normal, geometryViewDir)), 3.) * cAO;
      }
      reflectedLight.directDiffuse *= mix(1., cAO, .4); reflectedLight.directSpecular *= mix(1., cAO, .6);`,
  },
  // ---------------------------------------------------------------- hair
  hair: {
    def: 'C_HAIR',
    vh: `attribute vec3 aTan; attribute vec4 aHair, aMore; varying vec3 vTan; varying vec4 vHair, vMore;`,
    vb: `vHair = aHair; vMore = aMore;`,
    vs: `transformed += (uSway + vec3(sin(uTime * 2.3 + position.y * 30.), 0., cos(uTime * 1.9 + position.x * 40.)) * uSwayK) * aMore.r;`,
    vp: `vTan = cSafeV((modelViewMatrix * vec4(mat3(skinMatrix) * aTan, 0.)).xyz);`,
    fh: `varying vec3 vTan; varying vec4 vHair, vMore; uniform sampler2D tShell, tBeard, tCards, tFace; uniform vec3 uHairC, uBeardC; uniform vec4 uHairP; float cRimK = .7;`,
    surf: `
      cKind = 3;
      vec2 tsz = vec2(textureSize(tCards, 0)), dx = dFdx(vCUv * tsz), dy = dFdy(vCUv * tsz);
      float mip = max(0., .5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8)));
      vec3 ht = vHair.z > .75 ? texture2D(tCards, vCUv).rgb : vHair.z > .25 ? texture2D(tBeard, vCUv).rgb : texture2D(tShell, vCUv).rgb;
      float a = ht.g * vHair.w, cut = uHairP.w;
      bool lash = vMore.b > .5, beard = vMore.g > .5;
      if (lash) {
        a = texture2D(tFace, vCUv).r * vHair.w * uHairP.z;
        #ifdef C_SOFT
        if (a < .03) discard; diffuseColor.a = min(a, 1.);
        #else
        discard;
        #endif
        diffuseColor.rgb = vec3(.01, .008, .007); cAO = .3; rough = .9; cRimK = 0.;
      } else {
        bool card = vHair.z > .75;
        if (card) a = min(1., a * (1. + mip * .15));
        else if (!beard) a *= mix(.35, 1., smoothstep(0., .3, abs(dot(normalize(vNormal), normalize(vViewPosition))) + (ht.r - .5) * .25));
        if (beard) cut = max(cut, .9);
        #ifdef C_SOFT
        if (a >= cut || a < .03) discard;
        diffuseColor.a = pow(clamp(a / cut, 0., 1.), 1.1);
        #else
        float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (a < cut + (dith - .5) * (cut > .6 ? 0. : .3)) discard;
        #endif
        vec3 hc = (beard ? uBeardC : uHairC) + vec3(.010, .0085, .0075);
        float pale = smoothstep(.08, .4, cLum(hc));
        diffuseColor.rgb = hc * mix(.35 + 1.3 * ht.r, .2 + 1.15 * ht.r, pale) * mix(.5, 1.15, vHair.x) * (.85 + .3 * vHair.y);
        cAO = mix(.4, 1., vHair.x) * (.6 + .6 * ht.r); rough = beard ? .65 : uHairP.x;
        cAniso = uHairP.y * (beard ? .4 : 1.) * (.6 + .8 * ht.r) * smoothstep(.2, .9, a); cTan = cSafe(vTan, vec3(0., 1., 0.));
        cShift = (ht.r - .5) * .35 + (ht.b - .5) * .12 + (vHair.y - .5) * .08;
      }`,
    nrm: `normal = cSafe(vNormal, vec3(0., 0., 1.)); nonPerturbedNormal = normal;
      #ifdef C_FINE
      if (!lash) normal = cBump(-vViewPosition, normal, ht.r * .0006);
      #endif`,
    pre: ``,
    post: `reflectedLight.indirectDiffuse *= cAO; reflectedLight.directDiffuse *= mix(1., cAO, .6); reflectedLight.indirectSpecular *= .2 * cAO * cAniso;`,
  },
};

const shared = { uGlow: { value: 1 }, uFlashK: { value: 1 }, uShadowPush: { value: 0.35 } };
export const castLight = shared;

// kind: head | body | hair. o: { u, look, skin, fine, soft }
export function castMaterial(kind, o) {
  const K = KINDS[kind], hair = kind === 'hair';
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  if (kind !== 'head') m.side = THREE.DoubleSide;
  if (hair) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  if (o.soft) { m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; }
  m.defines = { STANDARD: '', [K.def]: '', ...(o.fine ? { C_FINE: '' } : {}), ...(o.soft ? { C_SOFT: '' } : {}) };
  const u = { ...o.u, uRim: o.look.rim, uFill: o.look.fill, uNoise: { value: noiseTexture() }, uBounce: U.uBounce, uSunV: U.uSunV, uTime: U.uTime,
    uKeyD: RIG.keyDir, uKeyC: RIG.keyCol, uRimD: RIG.rimDir, uRimC: RIG.rimCol, uRigAt: RIG.at, tLut: { value: scatterLut() }, ...shared };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vCUv; varying vec3 vBind; uniform vec3 uSway; uniform float uSwayK, uTime, uShadowPush;\nvec3 cSafeV(vec3 v){ float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : vec3(0., 0., 1.); }\n${K.vh}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCUv = uv; vBind = position;\n${K.vb}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${K.vs || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${K.vp || ''}`)
      // Shadows of the world fall on people; their own coarse self-shadowing is stepped past.
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex
        .replace('vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;', 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * (shadowWorldPosition + vec4(normalize(vec3(directionalShadowMatrix[ i ][0][2], directionalShadowMatrix[ i ][1][2], directionalShadowMatrix[ i ][2][2])) * -uShadowPush, 0.));'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${K.fh}`)
      .replace('#include <map_fragment>', `float nz = texture2D(uNoise, vBind.xy * 1.3 + vBind.z * .7).r;
        if (uFx2.y > 0. && nz < uFx2.y * 1.1 - .05) discard;
        float rough = .5, metal = 0.;
        ${K.surf}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', K.nrm)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + brdf(hair ? '' : o.skin))
      .replace('#include <lights_fragment_begin>', `cNg = nonPerturbedNormal;\n${K.pre}\n#include <lights_fragment_begin>\n${RIG_GLSL}\n${BOUNCE_GLSL}`)
      .replace('#include <aomap_fragment>', K.post)
      .replace('#include <opaque_fragment>', OUT + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `cast2-${kind}${o.fine ? 'f' : ''}${o.soft ? 's' : ''}`;
  return m;
}

// Shadow casting for hair, cut to its strands.
export function hairDepth(u) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'cast2-hairdepth';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tShell: u.tShell, tCards: u.tCards });
    sh.vertexShader = 'attribute vec4 aHair, aMore; varying vec4 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = vec4(uv, aHair.z, aHair.w * (1. - max(aMore.g, aMore.b)));');
    sh.fragmentShader = 'uniform sampler2D tShell, tCards; varying vec4 vH;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ((vH.z > .75 ? texture2D(tCards, vH.xy).g : texture2D(tShell, vH.xy).g) * vH.w < .4) discard;');
  };
  return m;
}

// Clear glass before the eyes: mostly reflection, stronger at a glancing angle.
export function lensMaterial(l, u) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(l.color).multiplyScalar(0.15), roughness: 0.06, metalness: 0, transparent: true, opacity: l.opacity, depthWrite: false, envMapIntensity: 1.5 });
  m.customProgramCacheKey = () => 'cast2-lens';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uFx: u.uFx, uFx2: u.uFx2, uKeyD: RIG.keyDir, uKeyC: RIG.keyCol, uRigAt: RIG.at });
    sh.fragmentShader = 'uniform vec4 uFx, uFx2, uRigAt; uniform vec3 uKeyD, uKeyC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 V = normalize(vViewPosition); float fr = .04 + .96 * pow(1. - saturate(dot(normal, V)), 5.);
      vec3 gl = vec3(0.);
      if (uRigAt.w > 0.) { vec3 L = normalize(mat3(viewMatrix) * uKeyD); gl = uKeyC * pow(saturate(dot(normal, normalize(L + V))), 600.) * .6; }
      vec3 sp = min(reflectedLight.directSpecular * .12 + reflectedLight.indirectSpecular * .5 + gl, vec3(1.));
      float a = clamp(opacity + fr * .6, 0., .9), s = clamp(max(sp.r, max(sp.g, sp.b)), 0., 1.);
      float A = max(a, s * .8);
      outgoingLight = (diffuseColor.rgb * a + sp) / max(A, .02);
      diffuseColor.a = A * (1. - uFx.x * .7) * (1. - step(.01, uFx2.y));
      if (!(outgoingLight.r >= 0.)) outgoingLight = vec3(0.);
    }
    #include <opaque_fragment>`);
  };
  return m;
}
