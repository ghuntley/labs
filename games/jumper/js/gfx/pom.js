// Silhouette parallax occlusion mapping.
// The view ray is marched through a height field sunk below the surface. Where the ray leaves
// the solid first, past an open edge or around a curve, the fragment is dropped, so outlines
// follow the relief. A second march toward the sun casts the relief's own shadows.

// uPom: x march steps (0 is off), y shadow steps, z distance at which relief has faded, w silhouette cutting
export const POM_TIERS = { min: [0, 0, 1, 0], low: [8, 0, 26, 1], medium: [14, 6, 40, 1], high: [24, 10, 60, 1], ultra: [36, 14, 90, 1] };


// Shared marcher. `H(uv)` must give height in 0..1.
export const pomCore = H => `
uniform vec4 uPom;
float pomH(vec2 p, float lod) { return ${H}; }
// Marches from uv along a ray whose sideways travel per unit length is side (texture units) and
// whose depth below the surface after t is c*t - a*t*t. Lengths in texture units.
// Returns the distance travelled, or -1 when the ray escapes the solid.
float pomMarch(vec2 uv, vec2 side, float c, float a, float D, vec4 edge, float lod, float steps, out float h) {
  float disc = c * c - 4. * a * D, tEnd; bool out_ = false;
  if (disc < 0.) { tEnd = c / a; out_ = true; }
  else tEnd = 2. * D / (c + sqrt(disc));
  if (uPom.w > .5) {
    vec2 lim = vec2(side.x > 0. ? edge.z : edge.x, side.y > 0. ? edge.w : edge.y) / max(abs(side), vec2(1e-5));
    float te = min(lim.x, lim.y);
    if (te < tEnd) { tEnd = max(te, 0.); out_ = true; }
  } else if (out_) { tEnd = .5 * c / a; out_ = false; }
  float dt = tEnd / steps, t0 = 0., g0 = 1. - pomH(uv, lod);
  h = 1. - g0;
  if (g0 <= .002) return 0.;
  for (int i = 1; i <= 48; i++) {
    if (float(i) > steps) break;
    float t = dt * float(i), d = (c * t - a * t * t) / D;
    float g = (1. - pomH(uv + side * t, lod)) - d;
    if (g <= 0.) {
      // refine between the last two samples
      float t1 = t, g1 = g;
      for (int j = 0; j < 3; j++) {
        float tm = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-4), .1, .9));
        float gm = (1. - pomH(uv + side * tm, lod)) - (c * tm - a * tm * tm) / D;
        if (gm > 0.) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; }
      }
      float th = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-4), 0., 1.));
      h = 1. - (c * th - a * th * th) / D;
      return th;
    }
    t0 = t; g0 = g;
  }
  if (out_) return -1.;
  h = 1. - (c * tEnd - a * tEnd * tEnd) / D;
  return tEnd;
}
// Soft shadow cast by the relief on itself.
float pomShade(vec2 uv, float h, vec2 side, float c, float D, float lod) {
  if (uPom.y < 1. || c <= .02) return 1.;
  float rise = 1. - h; if (rise < .03) return 1.;
  float tEnd = rise * D / max(c, .12), occ = 0.;
  for (int i = 1; i <= 16; i++) {
    if (float(i) > uPom.y) break;
    float f = float(i) / uPom.y, t = tEnd * f * f + 1e-4;
    float over = pomH(uv + side * t, lod) - (h + rise * f * f);
    occ = max(occ, over * (1. - f * .7) * 9.);
  }
  return 1. - clamp(occ, 0., 1.);
}`;

export const POM_FHEAD = `uniform sampler2D tH; uniform vec2 uRelief;
${pomCore('textureLod(tH, p, lod).r')}`;

// Replaces map_fragment. Leaves pomUv, pomDx, pomDy, pomLit and pomOcc behind.
export const POM_MAP = `
vec2 pomUv = vMapUv, pomDx = dFdx(vMapUv), pomDy = dFdy(vMapUv);
float pomLit = 1., pomOcc = 1.;
{
  vec3 px = dFdx(vW), py = dFdy(vW);
  vec3 toC = cameraPosition - vW; float dist = length(toC);
  float reach = uPom.z * clamp(uRelief.x * 60., .7, 1.6);
  float fade = 1. - smoothstep(reach * .6, reach, dist);
  float D = min(uRelief.x, vShell.x) * fade;
  float det = pomDx.x * pomDy.y - pomDy.x * pomDx.y;
  if (uPom.x > 0. && D > 1e-5 && abs(det) > 1e-14) {
    vec3 T = (px * pomDy.y - py * pomDx.y) / det, B = (py * pomDx.x - px * pomDy.x) / det;
    float m = sqrt(max(length(T) * length(B), 1e-8));
    vec3 gu = T / max(dot(T, T), 1e-10), gv = B / max(dot(B, B), 1e-10);
    vec3 n = normalize(vWN), R = -toC / dist;
    float c = -dot(R, n);
    // too small on screen to be worth marching
    float pix = D * m / max(length(px) + length(py), 1e-6) * 2.;
    D *= smoothstep(.6, 2., pix);
    if (c > .01 && D > 1e-5) {
      vec2 side = vec2(dot(R, gu), dot(R, gv)) * m;
      float k = vShell.y, s2 = max(1. - c * c, 0.);
      // only near the outline may a curve let the ray through
      float a = .75 * k * s2 * (1. - smoothstep(.5, .75, c));
      float cc = a > 0. || min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w)) < .5 ? max(c, .06) : max(c, .16);
      float lod = max(0., log2(max(length(pomDx), length(pomDy)) * uRelief.y) - .5);
      float steps = floor(mix(uPom.x, max(4., uPom.x * .35), c) * mix(.5, 1., fade));
      float h, t = pomMarch(vMapUv, side, cc, a, D, vEdge, lod, steps, h);
      if (t < 0.) discard;
      pomUv = vMapUv + side * t;
      pomOcc = mix(1., .8 + .25 * h, fade);
      vec3 L = inverseTransformDirection(uSunV, viewMatrix);
      pomLit = mix(1., pomShade(pomUv, h, vec2(dot(L, gu), dot(L, gv)) * m, dot(L, n), D, lod + 1.), .65 * fade);
    }
  }
}
diffuseColor *= textureGrad(map, pomUv, pomDx, pomDy);`;
export const POM_LIGHT = 'reflectedLight.directDiffuse *= pomLit; reflectedLight.directSpecular *= pomLit; reflectedLight.indirectDiffuse *= pomOcc; reflectedLight.indirectSpecular *= pomOcc;';

// ---------------------------------------------------------------- wear on every solid surface
export const SHELL_VHEAD = 'attribute vec4 aEdge; attribute vec4 aShell; varying vec4 vEdge; varying vec4 vShell;';
export const SHELL_VBEGIN = 'vEdge = aEdge; vShell = aShell;';
// uWear: x imperfections, y weathering, z edge wear, w panel size in metres (0 for none)
// uWear2: x metres per texture unit, y kind (0 stone, 1 paint, 2 metal, 3 wood, 4 soft), z translucency
export const WEAR_FHEAD = `varying vec4 vEdge; varying vec4 vShell; uniform sampler2D tWear; uniform vec4 uWear; uniform vec4 uWear2; uniform vec3 uBounce; uniform vec3 uRimW;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

export const wearColor = (uv, ZONES) => `
vec3 wN = normalize(vWN);
vec2 wP = (${uv}) * uWear2.x;
float wDist = length(cameraPosition - vW), wNear = 1. - smoothstep(18., 45., wDist);
vec3 wA = texture2D(tWear, wP * .43).rgb, wB = texture2D(tWear, wP * .11 + .37).rgb;
float wKind = uWear2.y, wOut = 1.;
for (int i = 0; i < ${ZONES}; i++) { if (i >= uZn) break; vec4 b = uZb[i]; vec3 q = vW + wN * .05; if (q.x > b.x && q.x < b.z && q.y > b.y && q.y < b.w) { wOut = .3; break; } }
float wUp = abs(wN.y) < .6 ? 1. : 0.;
// weathering: rain runs down walls, grime gathers at their foot, dust settles on top
float wStreak = texture2D(tWear, vec2(wP.x * .35, wP.y * .035)).b;
float wFoot = (1. - smoothstep(0., .5 + wB.b * 1.2, vShell.z)) * wUp;
float wGrime = clamp((smoothstep(.45, .9, wStreak) * .5 * wUp + wFoot * .7 + smoothstep(.55, .95, wB.b) * .35) * uWear.y * wOut, 0., 1.);
diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .62, .56), wGrime * .6);
if (wKind < .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .11, .04), smoothstep(.7, 1., wB.b + wA.b * .3) * wFoot * uWear.y * step(.5, wOut) * .35);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .8 + vec3(.05, .045, .04), smoothstep(.6, 1., wN.y) * wB.r * .4 * uWear.y * wOut);
// edge wear: paint and stone chip along exposed corners
vec4 wE = vEdge * uWear2.x;
float wD = min(min(wE.x, wE.y), min(wE.z, wE.w));
float wChip = wA.b * .7 + texture2D(tWear, wP * 1.7).r * .5;
float wWorn = vShell.w < 0. ? smoothstep(.35, .7, wChip) : 1. - smoothstep(0., .012 + .05 * wChip, wD);
wWorn *= uWear.z * (.4 + .6 * wNear);
vec3 wUnder = wKind > 1.5 && wKind < 2.5 ? vec3(.6) : wKind > 2.5 && wKind < 3.5 ? diffuseColor.rgb * 1.5 + .03 : wKind > .5 && wKind < 1.5 ? mix(vec3(.32, .3, .28), diffuseColor.rgb * 1.6 + .04, .5) : diffuseColor.rgb * 1.35 + .02;
diffuseColor.rgb = mix(diffuseColor.rgb, wUnder, wWorn * .7);
// panel seams on broad manufactured faces
float wSeam = 0.; vec2 wTilt = vec2(0.); float aa = max(fwidth(wP.x), fwidth(wP.y));
if (uWear.w > 0. && vShell.w > uWear.w * .8) {
  vec2 cellS = vec2(uWear.w, uWear.w * .5);
  vec2 g = wP / cellS; g.x += mod(floor(g.y), 2.) * .5;
  vec2 f = fract(g), id = floor(g);
  vec2 dd = min(f, 1. - f) * cellS; float d = min(dd.x, dd.y);
  float vis = 1. - smoothstep(.01, .05, aa);
  wSeam = (1. - smoothstep(.004, .01 + aa, d)) * vis;
  float lip = (1. - smoothstep(.0, .03, d)) * vis;
  wTilt = (dd.x < dd.y ? vec2(sign(f.x - .5), 0.) : vec2(0., sign(f.y - .5))) * lip * .5;
  diffuseColor.rgb *= (1. + (wHash(id) - .5) * .08 * vis) * (1. - wSeam * .6);
}
// rounded shading along exposed edges
{
  float bw = clamp(vShell.w * .08, .004, .03);
  vec4 r = 1. - smoothstep(vec4(0.), vec4(bw), wE);
  wTilt += vec2(r.z - r.x, r.w - r.y) * .8 * wNear;
}`;

export const WEAR_ROUGH = `
roughnessFactor += ((wA.r - .3) * .16 + (wB.r - .3) * .08 + wA.g * .25 * wNear) * uWear.x;
roughnessFactor = mix(roughnessFactor, .95, wGrime * .6);
roughnessFactor = mix(roughnessFactor, wKind > 1.5 && wKind < 2.5 ? .25 : wKind > .5 && wKind < 1.5 ? .45 : roughnessFactor, wWorn);
roughnessFactor = mix(roughnessFactor, .9, wSeam);`;
export const WEAR_METAL = 'if (wKind > .5 && wKind < 1.5 && uWear.w > 0. && uWear.w < 2.2) metalnessFactor = mix(metalnessFactor, .8, wWorn * .8);';
// Fine relief from the wear map, and the tilt of seams and rounded edges.
export const WEAR_NORMAL = `
{
  float hgt = (wA.g * -.6 + wA.b * .4) * uWear.x * wNear * (wKind > 3.5 ? 0. : 1.);
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt_ = dot(sx, r1);
  vec3 grad = sign(dt_) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  normal = normalize(abs(dt_) * normal - grad * .0015 + normal * 1e-12);
  if (dot(wTilt, wTilt) > 0.) {
    vec2 tx = dFdx(wP), ty = dFdy(wP);
    vec3 q1 = cross(sy, normal), q2 = cross(normal, sx);
    vec3 T_ = q1 * tx.x + q2 * ty.x, B_ = q1 * tx.y + q2 * ty.y;
    float inv = inversesqrt(max(max(dot(T_, T_), dot(B_, B_)), 1e-20));
    normal = normalize(normal + (T_ * wTilt.x + B_ * wTilt.y) * inv);
  }
}`;
// Light bounced up off the ground, a faint rim, and light passing through thin stuff.
export const WEAR_LIGHT = `{
  float nv_ = saturate(dot(normal, normalize(vViewPosition)));
  float outK = wOut > .5 ? 1. : .25;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.55 - wN.y * .55) * outK * vAO;
  reflectedLight.indirectDiffuse += uRimW * pow(1. - nv_, 4.) * (.3 + .7 * saturate(wN.y * .5 + .5)) * outK * vAO * (.3 + diffuseColor.rgb);
  if (uWear2.z > 0.) {
    float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 4.);
    float wrapL = saturate((dot(normal, uSunV) + .5) / 1.5) - saturate(dot(normal, uSunV));
    reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (back * .25 + wrapL * .3) * uWear2.z * outK;
  }
}`;
