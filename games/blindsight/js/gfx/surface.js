// Shader pieces shared by every lit surface: relief marched through a height field that follows
// the curve of the mesh and breaks at its outline, wear and weather, and the light that bounces,
// scatters beneath the surface and rims its edges.

// ------------------------------------------------------------------ light
// gShadowA/B darken the two lights whose shadows inside the relief were traced.
export const LIGHT_PARS = /* glsl */`
vec3 gScatter = vec3(0.);   // colour of light carried beneath the surface
float gWrap = 0.;           // how far it creeps past the terminator
float gThrough = 0.;        // how much passes through thin stuff
vec3 gScatterN = vec3(0.);  // a softer normal for the scattered part
vec4 gShA = vec4(0., 0., 0., 1.), gShB = vec4(0., 0., 0., 1.);
float gMicro = 1.;          // hollows shade direct light too
void RE_Direct_Surface(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  IncidentLight L = directLight;
  #ifndef OPAQUE_BODY
  vec3 raw = L.color;
  #endif
  if (dot(L.direction, gShA.xyz) > .999) L.color *= gShA.w; else if (dot(L.direction, gShB.xyz) > .999) L.color *= gShB.w;
  L.color *= gMicro;
  RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #ifndef OPAQUE_BODY
  if (gWrap > 0.) {
    float nl = dot(gScatterN, L.direction), hard = saturate(dot(geometryNormal, L.direction));
    // each colour creeps its own distance round the form
    vec3 w = gScatter * gWrap;
    vec3 soft = saturate((vec3(nl) + w) / (1. + w));
    soft *= soft * (3. - 2. * soft) * .5 + soft * .5;
    vec3 extra = max(soft - hard, 0.) * gScatter;
    reflectedLight.directDiffuse += raw * mix(.5, 1., gMicro) * extra * material.diffuseContribution * RECIPROCAL_PI;
  }
  if (gThrough > 0.) {
    vec3 H = normalize(L.direction + geometryNormal * .35);
    float back = pow(saturate(dot(geometryViewDir, -H)), 4.) + .25 * saturate(-dot(geometryNormal, L.direction));
    reflectedLight.directDiffuse += raw * back * gThrough * gScatter * material.diffuseContribution * RECIPROCAL_PI;
  }
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Surface
`;

export const BOUNCE_PARS = /* glsl */`
uniform vec4 uBounce;   // light thrown back up off the ground, and the height it fades over
uniform vec4 uBounce2;  // share of each lamp thrown back, ground height, rim strength
uniform vec3 uGroundC;  // colour of the ground
uniform vec3 uRimC;
`;
// Added to the indirect light. `up` is world up in view space.
export const BOUNCE = /* glsl */`{
  vec3 up = viewMatrix[1].xyz;
  float facing = dot(geometryNormal, up);
  float hgt = max(dot(geometryPosition, up) + dot(cameraPosition, vec3(0., 1., 0.)) - uBounce2.y, 0.);
  float near = 1. / (1. + hgt / max(uBounce.w, .1));
  // the lit ground below, seen most by faces turned down and sideways
  irradiance += uBounce.rgb * (.5 - .5 * facing) * (.35 + .65 * near);
  #if NUM_POINT_LIGHTS > 0
  if (uBounce2.x > 0.) for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec3 lv = pointLights[i].position - geometryPosition; float rng = pointLights[i].distance;
    float d2 = dot(lv, lv);
    if (d2 < rng * rng * 1.5) {
      // a pool of light on the floor beneath the lamp, and a broader fill off the walls
      float lh = max(dot(lv, up) + hgt, .3);
      vec3 pool = lv - up * lh;
      float pd = length(pool) + .5;
      float fall = saturate(1. - d2 / (rng * rng * 1.5));
      vec3 lc = pointLights[i].color * fall * fall * uBounce2.x / (4. + lh * lh + d2 * .5);
      irradiance += lc * uGroundC * saturate(dot(geometryNormal, pool / pd) * .6 + .4);
      irradiance += lc * .35 * saturate(.6 - .4 * dot(geometryNormal, normalize(lv)));
    }
  }
  #endif
}`;
export const RIM = /* glsl */`{
  float nv = saturate(dot(nonPerturbedNormal, geometryViewDir));
  float fr = pow(1. - nv, 4.);
  float side = saturate(dot(nonPerturbedNormal, uSunV) * .6 + .5);
  outgoingLight += uRimC * fr * side * uBounce2.z * (.25 + diffuseColor.rgb) * vAO;
}`;

// ------------------------------------------------------------------ shape
export const SHAPE_VPARS = /* glsl */`
attribute vec4 aTan, aBit, aCurv, aEdge;
varying vec4 vTan, vBit, vCurv, vEdge; varying vec2 vSUv;
float edgeOut(float e, float s) { return e > 4000. ? 4096. : e >= 1024. ? min((e - 1024.) * s, 1000.) + 1024. : min(e * s, 1000.); }
`;
export const SHAPE_VERT = /* glsl */`{
  mat4 sm = modelViewMatrix;
  #ifdef USE_INSTANCING
  sm = modelViewMatrix * instanceMatrix;
  #endif
  float ss = length(sm[0].xyz);
  vTan = vec4(mat3(sm) * aTan.xyz / ss, aTan.w * ss);
  vBit = vec4(mat3(sm) * aBit.xyz / ss, aBit.w * ss);
  vCurv = vec4(aCurv.xyz / ss, aCurv.w * ss);
  vEdge = vec4(edgeOut(aEdge.x, ss), edgeOut(aEdge.y, ss), edgeOut(aEdge.z, ss), edgeOut(aEdge.w, ss));
  vSUv = uv;
}`;

export const SHAPE_FPARS = /* glsl */`
varying vec4 vTan, vBit, vCurv, vEdge; varying vec2 vSUv;
uniform sampler2D tH, tWear;
uniform vec4 uRelief;  // steps, shadow steps, pixels of relief at which it fades in, may cut outlines
uniform vec4 uSurf;    // depth per repeat, mean height, texels, cavity strength
uniform vec4 uAge;     // weathering, imperfections, edge wear, bevel width (m)
uniform vec4 uWorn;    // colour laid bare by wear, and how metallic it is
uniform vec4 uScatter; // scatter colour, wrap
uniform vec3 uScatter2;// transmission, sheen, how readily moss takes hold
uniform vec4 uWorld;   // grime, rain streaks, moss, dust of this place

vec3 sN, sT, sB; vec2 sScale; float sD, sLod, sHit; vec2 sUv;
float hAt(vec2 uv) { return textureLod(tH, uv, sLod).r; }
float reliefShadow(vec3 L, float n) {
  vec3 l = vec3(dot(L, sT), dot(L, sB), dot(L, sN));
  if (l.z <= 0.02 || sHit > .97) return 1.;
  float rise = 1. - sHit;
  vec2 span = l.xy / max(l.z, .12) * rise * sD / sScale;
  float occ = 0.;
  for (int i = 1; i <= 16; i++) {
    if (float(i) > n) break;
    float t = (float(i) - .5) / n;
    float h = textureLod(tH, sUv + span * t, sLod + .5).r;
    occ = max(occ, (h - (sHit + rise * t) - .02) * (1. - t * .6));
  }
  return 1. - saturate(occ * 9.);
}
`;

// Runs in place of map_fragment. Leaves sUv, sCol, sRel, sWear, sEdge, sBend, sImp.
export const SHAPE_MAP = /* glsl */`
float sFace = gl_FrontFacing ? 1. : -1.;
sN = normalize(vNormal);
#ifdef DOUBLE_SIDED
sN *= sFace;
#endif
bool shaped = vTan.w > 0.;
vec3 sP = -vViewPosition;
vec3 sV = normalize(vViewPosition);
float sDist = length(vViewPosition);
sT = vTan.xyz - sN * dot(vTan.xyz, sN); sT = dot(sT, sT) > 1e-6 ? normalize(sT) : vec3(1., 0., 0.);
sB = cross(sN, sT); if (dot(sB, vBit.xyz) < 0.) sB = -sB;
sScale = max(vec2(vTan.w, vBit.w), vec2(1e-3));
vec3 px3 = dFdx(sP), py3 = dFdy(sP);
vec2 qx = vec2(dot(px3, sT), dot(px3, sB)), qy = vec2(dot(py3, sT), dot(py3, sB));
vec2 gx = dFdx(vSUv), gy = dFdy(vSUv);
vec4 ex = dFdx(vEdge), ey = dFdy(vEdge);
float sPx = max(length(px3) + length(py3), 1e-5);           // metres under one pixel
float sPxN = sDist * uPx;                             // the same, square on to the eye

// corners: distance, and the way each distance grows across the surface
vec4 eCut = step(vEdge, vec4(1023.));
vec4 eOn = step(vEdge, vec4(4000.)) * (shaped ? 1. : 0.);
vec4 eD = mix(vec4(1e3), vEdge - (1. - eCut) * 1024., eOn);
#if defined(LEAN) && !defined(RELIEF)
vec4 gU = vec4(0.), gV = vec4(0.), gOk = vec4(0.);
#else
float det = qx.x * qy.y - qy.x * qx.y;
float idet = abs(det) > 1e-16 ? 1. / det : 0.;
vec4 gU = (qy.y * ex - qx.y * ey) * idet, gV = (qx.x * ey - qy.x * ex) * idet;
vec4 gL = sqrt(gU * gU + gV * gV);
vec4 gOk = step(.5, gL) * step(gL, vec4(2.)) * eOn;
gU = gU / max(gL, 1e-4) * gOk; gV = gV / max(gL, 1e-4) * gOk;
#endif

sUv = vSUv; sD = 0.; sHit = 1.; sLod = 0.;
vec3 sRel = vec3(uSurf.y, 1., .3);
#ifdef RELIEF
{
  float texels = max(dot(gx, gx), dot(gy, gy)) * uSurf.z * uSurf.z;
  sLod = max(0., .5 * log2(max(texels, 1e-8)) - .5);
  float D = min(uSurf.x * .5 * (sScale.x + sScale.y), vCurv.w);
  float fade = shaped ? smoothstep(uRelief.z, uRelief.z * 3., D / sPxN) * step(.5, uRelief.x) : 0.;
  D *= fade;
  if (D > 1e-5) {
    sD = D;
    vec3 d = vec3(-dot(sV, sT), -dot(sV, sB), dot(sV, sN));
    vec3 K = vCurv.xyz * sFace;
    float c = .5 * (K.x * d.x * d.x + 2. * K.y * d.x * d.y + K.z * d.y * d.y);
    bool cut = false, leaves = false;
    #ifdef CUT
    cut = uRelief.w > .5 && fade > .5;
    #endif
    // depth beneath the curved shell after travelling t: a*t - c*t*t
    float a = d.z; bool shell = cut && c * D > 2e-4;
    if (!shell) a = max(a, cut ? .08 : .15);
    c = max(c, 0.);
    if (!shell) c = min(c, .15 * a * a / D);
    float tEnd, disc = a * a - 4. * c * D;
    if (shell && a <= 0.) { tEnd = 0.; leaves = true; }
    else if (disc < 0.) { tEnd = a / c; leaves = true; }
    else tEnd = 2. * D / (a + sqrt(disc));
    if (cut) {
      vec4 rate = gU * d.x + gV * d.y;
      for (int i = 0; i < 4; i++) if (eCut[i] * gOk[i] > .5 && rate[i] < -1e-3) {
        float te = eD[i] / -rate[i];
        if (te < tEnd) { tEnd = te; leaves = true; }
      }
    }
    vec2 duv = d.xy / sScale;
    float travel = length(d.xy) * tEnd / sPxN;
    float n = clamp(travel * .75 + 4., 4., max(uRelief.x, 4.));
    if (leaves) n = max(n, min(uRelief.x, 12.));
    float dt = tEnd / n;
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float t0 = 0., t1 = 0., gap0 = 1. - hAt(vSUv), gap1 = gap0;
    bool hit = gap0 <= .002;
    if (!hit && tEnd > 0.) for (int i = 0; i < 64; i++) {
      if (float(i) >= n) break;
      t1 = min(tEnd, (float(i) + .5 + jit * .5) * dt);
      if (float(i) >= n - 1.) t1 = tEnd;
      float z = 1. - (a * t1 - c * t1 * t1) / D;
      gap1 = z - hAt(vSUv + duv * t1);
      if (gap1 <= 0.) { hit = true; break; }
      t0 = t1; gap0 = gap1;
    }
    #ifdef CUT
    if (!hit && leaves) discard;
    #endif
    float th = t1;
    if (hit && t1 > 0.) {
      for (int i = 0; i < 4; i++) {
        if (uRelief.x < 10. && i > 1) break;
        float tm = .5 * (t0 + t1);
        float g = 1. - (a * tm - c * tm * tm) / D - hAt(vSUv + duv * tm);
        if (g <= 0.) { t1 = tm; gap1 = g; } else { t0 = tm; gap0 = g; }
      }
      th = mix(t0, t1, saturate(gap0 / max(gap0 - gap1, 1e-5)));
    }
    sUv = vSUv + duv * th;
    sHit = saturate(1. - (a * th - c * th * th) / D);
    eD += (gU * d.x + gV * d.y) * th;
  }
  sRel = textureGrad(tH, sUv, gx, gy).rgb;
  if (sD <= 0.) sHit = sRel.r;
}
#endif
#ifdef USE_MAP
vec4 sCol = textureGrad(map, sUv, gx, gy);
diffuseColor *= sCol;
#endif
`;

export const SHAPE_COLOR = /* glsl */`
vec3 wN = inverseTransformDirection(sN, viewMatrix);
float sUp = wN.y, sWall = 1. - smoothstep(.5, .85, abs(sUp));
vec2 wq = abs(wN.y) > .7 ? vW.xz : abs(wN.x) > abs(wN.z) ? vW.zy : vW.xy;
vec3 sImp = texture2D(tWear, wq * .83 + .17).rgb;
#ifdef LEAN
vec3 sImp2 = sImp;
float w1 = texture2D(uNoise, vW.xz * .043 + vW.y * .031).r, w2 = sImp.r, w3 = sImp.b;
#else
vec3 sImp2 = texture2D(tWear, vec2(wq.x * .21, wq.y * .09) + .53).rgb;
float w1 = texture2D(uNoise, vW.xz * .043 + vW.y * .031).r, w2 = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * .25) * .21).g;
float w3 = texture2D(uNoise, wq * 1.9).b;
#endif
float age = uAge.x;
diffuseColor.rgb *= mix(1., (.8 + .4 * w1) * (.92 + .16 * w2), age);

// wear along outside corners
float eMin = min(min(eD.x, eD.y), min(eD.z, eD.w));
float sEdge = 0.;
if (eMin < .2 && uAge.z > 0.) {
  float ww = clamp(.012 + vCurv.w * .25, .008, .05) * (.6 + uAge.z);
  ww = max(ww, sPx * 1.5);
  float chip = (w3 - .5) * 1.6 + (sImp.r - .5) * 1.2 + (sImp.g) * .8;
  sEdge = (1. - smoothstep(ww * .3, ww, eMin + chip * ww * .7)) * saturate(uAge.z * (.5 + uWorld.x));
  sEdge *= 1. - smoothstep(.02, .08, sPx);
}
// grime settles in hollows and creeps up from the ground
float cav = sRel.b;
float above = vW.y - uBounce2.y;
float grime = age * uWorld.x * (smoothstep(.35, .9, cav) * .55 + smoothstep(.55, 1., sImp.r) * .25 * uAge.y);
grime += age * uWorld.x * sWall * (1. - smoothstep(0., .5 + w2 * .7, above)) * step(-.5, above) * .6;
// rain runs down walls
float run = age * uWorld.y * sWall * smoothstep(.6, 1., sImp2.b) * smoothstep(.35, .75, w1 + .1) * .8;
float sDirt = saturate(grime + run * .7);
diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .56, .5), sDirt * .75);
// moss and dust gather on what faces the sky
float sMoss = age * uWorld.z * uScatter2.z * smoothstep(.1, .7, sUp + (w2 - .5) * .8 + (cav - .4) * .6) * smoothstep(.45, .75, w2 * .5 + sImp2.r * .4 + cav * .3);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .025) * (.6 + .8 * w3), sMoss * .8);
float sDust = age * uWorld.w * smoothstep(.6, .95, sUp) * (.4 + .6 * sImp.r);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .3, .27), sDust * .35);
diffuseColor.rgb *= 1. + (sImp.g * .12 - (sImp.r - .5) * .08) * uAge.y;
if (sEdge > 0.) {
  vec3 bare = uWorn.a < 0. ? diffuseColor.rgb * uWorn.rgb : uWorn.rgb * (.75 + .5 * w3);
  diffuseColor.rgb = mix(diffuseColor.rgb, bare, sEdge * .85);
}
diffuseColor.rgb *= 1. - uWet * .35;
`;

export const SHAPE_ROUGH = /* glsl */`
vec3 nT = vec3(.5, .5, 1.);
#ifdef USE_NORMALMAP
nT = textureGrad(normalMap, sUv, gx, gy).xyz;
#endif
float roughnessFactor = roughness * nT.b;
roughnessFactor += ((sImp.r - .5) * .22 + sImp.g * .14) * uAge.y * (1. - .6 * smoothstep(.6, .95, roughnessFactor));
roughnessFactor = mix(roughnessFactor, .95, saturate(sDirt * .6 + sMoss + sDust * .5));
roughnessFactor = mix(roughnessFactor, uWorn.a > .5 ? .3 : uWorn.a < 0. ? roughnessFactor * .8 : .8, sEdge);
roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, sUp)), .04, 1.);
`;
export const SHAPE_METAL = /* glsl */`
float metalnessFactor = metalness;
if (uWorn.a > 0.) metalnessFactor = mix(metalnessFactor, uWorn.a, sEdge);
metalnessFactor *= 1. - saturate(sDirt * .7 + sMoss + sDust * .5);
`;

export const SHAPE_NORMAL_BEGIN = /* glsl */`
float faceDirection = sFace;
vec3 normal = sN;
vec3 nonPerturbedNormal = normal;
`;
export const SHAPE_NORMAL = /* glsl */`
#ifdef USE_NORMALMAP
if (shaped) {
  vec3 mapN = vec3((nT.xy * 2. - 1.) * normalScale, 0.); mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05));
  normal = normalize(mat3(sT, sB, sN) * mapN);
}
#endif
// a sliver of rounding on every sharp corner catches the light
if (uAge.w > 0. && eMin < .1) {
  float bw = max(uAge.w, sPx * 1.2);
  vec4 k = (1. - smoothstep(vec4(0.), vec4(bw), eD)) * gOk;
  vec2 bend = -vec2(dot(k, gU), dot(k, gV));
  normal = normalize(normal + (sT * bend.x + sB * bend.y) * (1. - smoothstep(.01, .05, sPx)));
}
`;

export const SHAPE_PRELIGHT = /* glsl */`
float sCav = mix(1., sRel.g, uSurf.w);
gMicro = mix(1., sCav, .45);
#ifdef RELIEF
if (sD > 0. && uRelief.y > .5) {
  #if NUM_DIR_LIGHTS > 0
  gShA = vec4(directionalLights[0].direction, mix(.3, 1., reliefShadow(directionalLights[0].direction, uRelief.y)));
  #endif
  #if NUM_SPOT_LIGHTS > 0 || NUM_POINT_LIGHTS > 0
  if (uRelief.y > 6.) {
    float best = .05; vec3 bl = vec3(0.);
    #if NUM_SPOT_LIGHTS > 0
    { IncidentLight pl; getSpotLightInfo(spotLights[0], -vViewPosition, pl);
      float s = dot(pl.color, vec3(.33)) * step(0., dot(pl.direction, sN));
      if (s > best) { best = s; bl = pl.direction; } }
    #endif
  #if NUM_POINT_LIGHTS > 0
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      IncidentLight pl; getPointLightInfo(pointLights[i], -vViewPosition, pl);
      float s = dot(pl.color, vec3(.33)) * step(0., dot(pl.direction, sN));
      if (s > best) { best = s; bl = pl.direction; }
    }
  #endif
    if (best > .05) gShB = vec4(bl, mix(.35, 1., reliefShadow(bl, uRelief.y * .6)));
  }
  #endif
}
#endif
gScatter = uScatter.rgb; gWrap = uScatter.a; gThrough = uScatter2.x; gScatterN = normalize(mix(sN, normal, .4));
`;

export const SHAPE_LIGHT = /* glsl */`
reflectedLight.indirectDiffuse *= sCav; reflectedLight.indirectSpecular *= sCav * sCav;
if (uScatter2.y > 0.) { // the soft sheen of cloth and fur
  float fr = pow(1. - saturate(dot(normal, geometryViewDir)), 3.);
  reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * .5) * fr * uScatter2.y * 2.;
}
`;
