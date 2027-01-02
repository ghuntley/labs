// Silhouette parallax occlusion mapping and the edge data it shares with wear and bevels.
//
// Each fragment follows the eye's ray down through a height field. On a curved surface the
// ray bends back out, and at an outer corner it leaves through the side: either way the
// fragment is dropped, so relief shapes the outline as well as the face.

export const RELIEF_VERT_HEAD = 'attribute vec4 aClip; attribute vec4 aForm; varying vec4 vClip; varying vec4 vForm;';
export const RELIEF_VERT = `{
  float sc = length(modelMatrix[0].xyz);
  #ifdef USE_INSTANCING
  sc *= length(instanceMatrix[0].xyz);
  #endif
  vClip = min(aClip * sc, vec4(1000.));
  vForm = vec4(aForm.w > 63.5 ? aForm.xy : aForm.xy / max(sc, 1e-4), aForm.z * sc, aForm.w);
}`;

export const RELIEF_HEAD = `
varying vec4 vClip; varying vec4 vForm;
uniform sampler2D tHeight; uniform vec4 uRelief; // depth in metres, share of a tile at most, steps, reach in metres
uniform float uSeam;
#ifdef CARVE
#define rDrop discard
const float uCarve = 1.;
#else
#define rDrop
const float uCarve = 0.;
#endif
vec3 rGrad(vec3 a, vec3 b, vec2 d){ return a * d.x + b * d.y; }
// On rounded things only the hollows are cut, so that the outline keeps its shape between them.
float rSink(float h, float lift){ return clamp((1. - h - lift) / (1. - lift), 0., 1.); }
`;

// Runs before the colour map is read. Leaves rUv, rShadow, rCav, rEdge (metres to the nearest outer edge), rBend.
export const RELIEF_MAIN = `
vec2 rUv = vMapUv; float rShadow = 1., rCav = 1., rEdge = 1000., rSeam = 0., rPanel = 0.; vec3 rBend = vec3(0.);
{
  vec3 rP = -vViewPosition, rPx = dFdx(rP), rPy = dFdy(rP);
  vec2 rUx = dFdx(vMapUv), rUy = dFdy(vMapUv);
  vec4 rCx = dFdx(vClip), rCy = dFdy(vClip);
  vec2 rFx = dFdx(vForm.xy), rFy = dFdy(vForm.xy);
  vec3 rNg = cross(rPx, rPy); float rNl = length(rNg);
  rNg = rNl > 1e-12 ? rNg / rNl : normalize(vNormal);
  vec3 rN = normalize(vNormal);
  if (dot(rNg, rN) < 0.) rNg = -rNg;
  vec3 rA = cross(rPy, rNg), rB = cross(rNg, rPx);
  float rDet = dot(rPx, rA); rDet = abs(rDet) > 1e-14 ? 1. / rDet : 0.;
  rA *= rDet; rB *= rDet;
  int rMask = int(vForm.w + .5);
  vec4 rRate = vec4(0.);
  float rDist = length(rP); vec3 rV = rP / max(rDist, 1e-4);
  bool rCurved = (rMask & 32) != 0;
  vec3 rS = rCurved ? rN : rNg;
  float rC = -dot(rV, rS);
  vec3 rT = rV + rS * rC;
  for (int i = 0; i < 4; i++) {
    if (vClip[i] > 900.) continue;
    vec3 g = rGrad(rA, rB, vec2(rCx[i], rCy[i]));
    float d = max(vClip[i], 0.);
    rEdge = min(rEdge, d);
    // a hair's breadth of rounding along every crisp edge
    rBend -= g * (1. - smoothstep(0., .018, d)) * .8;
    if ((rMask & (1 << i)) != 0) rRate[i] = dot(g, rT);
  }
  if ((rMask & 64) != 0 && uSeam > .5 && rDist < 90.) {
    // panel seams: a recessed joint with eased lips, each panel a shade of its own
    vec3 gA = rGrad(rA, rB, vec2(rFx.x, rFy.x)), gB = rGrad(rA, rB, vec2(rFx.y, rFy.y));
    vec2 per = max(vec2(length(gA), length(gB)), vec2(1e-4));
    vec2 q = vForm.xy;
    q.x += mod(floor(q.y), 2.) * (uSeam > 1.5 ? .5 : .37);
    vec2 id = floor(q), f = (fract(q) - .5) / per, half_ = .5 / per, gap = half_ - abs(f);
    float px = max(length(rPx), length(rPy)), w = max(.006, px * .7), fade = (1. - smoothstep(40., 90., rDist)) * clamp(.012 / px, .25, 1.);
    float d = min(gap.x, gap.y);
    rSeam = (1. - smoothstep(w * .5, w * 1.5, d)) * fade;
    vec2 lip = (1. - smoothstep(vec2(0.), vec2(w * 3.5), gap)) * sign(f) * fade;
    rBend += (gA / per.x * lip.x + gB / per.y * lip.y) * .9;
    rPanel = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    rEdge = min(rEdge, d + .012);
    if (uSeam < 1.5) {
      // bolts set in from each corner
      vec2 bq = gap - .06; float bd = length(bq);
      float bolt = (1. - smoothstep(.012, .012 + px, bd)) * fade;
      rBend -= (gA / per.x * bq.x * sign(f.x) + gB / per.y * bq.y * sign(f.y)) / .012 * bolt * .8;
      rSeam = max(rSeam, (1. - smoothstep(.0, .006 + px, abs(bd - .016))) * fade * .7);
    }
  }
#ifdef RELIEF
  vec3 gU = rGrad(rA, rB, vec2(rUx.x, rUy.x)), gV = rGrad(rA, rB, vec2(rUx.y, rUy.y));
  float rTile = 1. / max(max(length(gU), length(gV)), 1e-5);
  float rD = min(min(uRelief.x, uRelief.y * rTile), vForm.z) * (1. - smoothstep(uRelief.w * .6, uRelief.w, rDist));
  bool rLive = rD * 900. > rDist * .6;
  if (rLive && rCurved && uCarve > .5 && rC <= .03 && vForm.x + vForm.y > .05 && textureGrad(tHeight, rUv, rUx, rUy).r < .6) rDrop;
  if (rLive && rC > .02) {
    vec2 rStep = vec2(dot(gU, rT), dot(gV, rT));
    float k = 0.;
    if (rCurved) { float tu = dot(normalize(gU), rT), tv = dot(normalize(gV), rT); k = vForm.x * tu * tu + vForm.y * tv * tv; }
    bool carve = uCarve > .5 && (rCurved ? k > 1e-3 : (rMask & 15) != 0);
    float c = carve ? max(rC, rCurved ? .03 : .08) : max(rC, .22);
    float sEnd = rD / c; bool leaves = false;
    float lift = 0.;
    if (k > 1e-3 && carve) { rD = min(rD, .06 / k); sEnd = rD / c; lift = .3; }
    if (k > 1e-3) {
      float disc = c * c - 2. * k * rD;
      if (disc > 0.) sEnd = (c - sqrt(disc)) / k;
      else if (carve) { sEnd = 2. * c / k; leaves = true; }
      else { k = 0.; }
    }
    if (carve) for (int i = 0; i < 4; i++) if (rRate[i] < -1e-4) { float s = max(vClip[i], 0.) / -rRate[i]; if (s < sEnd) { sEnd = s; leaves = true; } }
    if (carve && !leaves && k <= 1e-3 && c < .22) { c = .22; sEnd = rD / c; }
    float n = floor(mix(uRelief.z, uRelief.z * .35, c));
    float ds = sEnd / n, s = 0., prev = 0., gap = 0.; bool hit = false;
    float h0 = rSink(textureGrad(tHeight, rUv, rUx, rUy).r, lift);
    prev = -h0 * rD;
    if (h0 < .002) hit = true;
    else for (int i = 1; i <= 48; i++) {
      if (float(i) > n) break;
      s = ds * float(i);
      float z = c * s - .5 * k * s * s;
      gap = z - rSink(textureGrad(tHeight, rUv + rStep * s, rUx, rUy).r, lift) * rD;
      if (gap >= 0.) { hit = true; s -= ds * gap / max(gap - prev, 1e-6); break; }
      prev = gap;
    }
    if (!hit && leaves) rDrop;
    rUv += rStep * s;
    float z = max(c * s - .5 * k * s * s, 0.);
    rCav = 1. - .45 * z / rD * smoothstep(.004, .03, rD);
    #ifdef RELIEF_SHADOW
    if (z > rD * .04) {
      float lc = dot(uSunV, rS);
      if (lc > .05) {
        vec3 lT = uSunV - rS * lc; vec2 lStep = vec2(dot(gU, lT), dot(gV, lT)) / max(lc, .15);
        float occ = 0.;
        for (int i = 1; i <= 8; i++) {
          float up = z * float(i) / 8.;
          float hz = rSink(textureGrad(tHeight, rUv + lStep * up, rUx * 2., rUy * 2.).r, lift) * rD;
          occ = max(occ, ((z - up) - hz) / rD * (1. - float(i) / 10.));
        }
        rShadow = 1. - .8 * smoothstep(0., .25, occ);
      }
    }
    #endif
  }
#endif
}
`;
