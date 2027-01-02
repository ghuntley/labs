// Shading shared by every scanned surface: silhouette parallax occlusion mapping,
// self-shadowing relief, panel seams, worn and rounded edges, weathering and grime.

// Shared ray march through a height field. Returns the offset hit point; `h` is the height there.
export const MARCH = /* glsl */`
vec2 pomMarch(sampler2D tH, vec2 uv, vec2 dir, float steps, vec2 gx, vec2 gy, out float h) {
  float layer = 1. / steps; vec2 st = dir * layer;
  float cur = 0.; vec2 p = uv; float d = 1. - textureGrad(tH, p, gx, gy).r;
  for (int i = 0; i < 40; i++) {
    if (cur >= d || float(i) >= steps) break;
    p += st; cur += layer; d = 1. - textureGrad(tH, p, gx, gy).r;
  }
  vec2 q = p - st; float after = d - cur, before = (1. - textureGrad(tH, q, gx, gy).r) - cur + layer;
  float w = cur > 0. ? clamp(after / min(after - before, -1e-4), 0., 1.) : 0.;
  h = 1. - (cur - w * layer);
  return mix(p, q, w);
}
// Soft shadow cast by the relief on itself.
float pomShadow(sampler2D tH, vec2 uv, float h, vec2 dir, vec2 gx, vec2 gy) {
  float s = 0.;
  for (int i = 1; i <= 6; i++) {
    float t = float(i) / 6. * (1. - h);
    float o = textureGrad(tH, uv + dir * t, gx, gy).r - (h + t);
    s = max(s, o * (1. - float(i) / 8.) * 6.);
  }
  return 1. - clamp(s, 0., 1.);
}
`;

export const EDGE_V = { vhead: 'attribute vec4 edge; varying vec4 vEdge; varying vec2 vSUv;', vbegin: 'vEdge = edge; vSUv = uv;' };

// uSurf: x relief depth, y march steps, z silhouette clipping, w light soaking through the surface
// uWear: x seam spacing (repeats, 0 none), y wear, z grime, w metal
export const SURF_HEAD = /* glsl */`
varying vec4 vEdge; varying vec2 vSUv; uniform vec4 uSurf; uniform vec4 uWear; uniform float uFloor;
#ifdef POM
uniform sampler2D tH;
${MARCH}
#endif
float shash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

export const SURF_MAP = /* glsl */`
vec2 sUv = vSUv, gx = dFdx(vSUv), gy = dFdy(vSUv);
vec3 sP = -vViewPosition, sN = normalize(vNormal), sV = normalize(vViewPosition);
vec3 dpx = dFdx(sP), dpy = dFdy(sP);
// texture-space frame and the scale between metres and repeats
vec3 c1 = cross(dpy, sN), c2 = cross(sN, dpx);
vec3 sT = c1 * gx.x + c2 * gy.x, sB = c1 * gx.y + c2 * gy.y;
float det = dot(sN, cross(dpx, dpy));
float perM = length(sT) / max(abs(det), 1e-12);           // repeats per metre
float sInv = inversesqrt(max(max(dot(sT, sT), dot(sB, sB)), 1e-30));
sT *= sInv; sB *= sInv;
float sDist = length(vViewPosition), nearK = 1. - smoothstep(10., 26., sDist);
float sH = 1., sSh = 1.;
// distance in repeats to each outer edge
vec4 eU = mix(vEdge - 100., vec4(1e4), step(vEdge, vec4(50.)));
#ifdef POM
#ifdef POMCLIP
vec3 dnx = dFdx(sN), dny = dFdy(sN);
#endif
if (nearK > .01 && perM > 1e-4) {
  vec3 vt = vec3(dot(sV, sT), dot(sV, sB), dot(sV, sN));
  // thin boards and small blocks cannot hold deep relief
  float span = min(eU.x + eU.z, eU.y + eU.w);
  float depth = min(uSurf.x, span * .2) * nearK;
  vec2 dir = -vt.xy / max(vt.z, .2) * depth;
  float steps = floor(mix(uSurf.y, uSurf.y * .35, clamp(vt.z, 0., 1.)) * mix(.5, 1., nearK));
  sUv = pomMarch(tH, vSUv, dir, max(steps, 4.), gx, gy, sH);
  #ifdef POMCLIP
  // a ray that leaves through an outer edge before it lands sees past the silhouette
  vec2 off = sUv - vSUv;
  vec4 hit = eU + vec4(off, -off);
  if (min(min(hit.x, hit.y), min(hit.z, hit.w)) < -1e-4) discard;
  // the same on rounded forms, from how fast the surface curves away
  float curv = (dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-10);
  if (curv > .15 && curv < 30. && vt.z < .5) {
    float sag = (1. - sH) * depth / perM, reach = (1. - sqrt(max(0., 1. - vt.z * vt.z))) / curv;
    if (reach < sag * .6) discard;
  }
  #endif
  #ifdef POMSHADOW
  vec3 lt = vec3(dot(uSunV, sT), dot(uSunV, sB), dot(uSunV, sN));
  if (lt.z > .05) sSh = mix(1., pomShadow(tH, sUv, sH, lt.xy / max(lt.z, .2) * depth, gx, gy), nearK * .8);
  #endif
}
#endif
#ifdef USE_MAP
diffuseColor *= textureGrad(map, sUv, gx, gy);
#endif
// distance in metres to the nearest outer edge, and which way it lies
vec4 eD = eU / max(perM, 1e-3);
float eMin = min(min(eD.x, eD.y), min(eD.z, eD.w));
float eW = min(.03, min(eD.x + eD.z, eD.y + eD.w) * .25);
vec2 eDir = vec2(eD.z < eD.x ? 1. : -1., eD.w < eD.y ? 1. : -1.) * (1. - smoothstep(vec2(0.), vec2(eW), vec2(min(eD.x, eD.z), min(eD.y, eD.w))));
`;

export const SURF_COLOR = /* glsl */`{
  vec3 wn = normalize(vWN);
  vec2 wp = abs(wn.y) > .7 ? vW.xz : vec2(vW.x * abs(wn.z) + vW.z * abs(wn.x), vW.y);
  float w1 = texture2D(uNoise, vW.xz * .043 + vW.y * .031).r, w2 = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * .25) * .21).g;
  float fine = texture2D(uNoise, wp * 1.9).b, mid = texture2D(uNoise, wp * .37).g;
  diffuseColor.rgb *= .82 + .36 * w1;
  diffuseColor.rgb *= .9 + .2 * w2;
  // rain streaks running down walls, grime gathering low and in crevices
  float wallK = 1. - smoothstep(.5, .8, abs(wn.y));
  float streak = smoothstep(.55, .85, texture2D(uNoise, vec2(wp.x * .9, wp.y * .06)).g) * wallK;
  float low = (1. - smoothstep(0., 1.6, vW.y - uFloor + (mid - .5) * 1.2)) * wallK;
  sGrime = clamp((streak * .5 + low * .6 + (1. - sH) * .35 + (1. - vAO) * .8) * uWear.z, 0., 1.);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55, .5, .44), sGrime * .6);
  // panel seams
  if (uWear.x > 0.) {
    vec2 g = sUv / uWear.x; g.x += mod(floor(g.y), 2.) * .5;
    vec2 f = abs(fract(g) - .5), aa = fwidth(g) * 1.5 + .004;
    vec2 l = smoothstep(.493 - aa, vec2(.498), f);
    sSeam = max(l.x, l.y) * (1. - smoothstep(20., 60., sDist)) * mix(.55, 1., uWear.w);
    sSeamN = (f.x > f.y ? vec2(sign(fract(g.x) - .5), 0.) : vec2(0., sign(fract(g.y) - .5))) * sSeam;
    diffuseColor.rgb *= (.96 + .08 * shash(floor(g))) * (1. - sSeam * .55);
    // rivets along the seams of metal plate
    if (uWear.w > .5) { vec2 rv = fract(g * vec2(8., 1.)); float rd = length(vec2((rv.x - .5) / 8., abs(fract(g.y) - .5) - .46)); sRivet = smoothstep(.012, .006, rd) * nearK; diffuseColor.rgb *= 1. + sRivet * .5; }
  }
  // chipped, polished wear along outer edges
  sWear = (1. - smoothstep(0., eW * (2. + 1.6 * mid), eMin + (fine - .5) * eW * 2.5)) * uWear.y * (1. - smoothstep(15., 40., sDist));
  vec3 worn = uWear.w > .5 ? mix(diffuseColor.rgb, vec3(.75, .73, .7), .6) : diffuseColor.rgb * 1.35 + .03;
  diffuseColor.rgb = mix(diffuseColor.rgb, worn, sWear * .7);
  // scratches and smudges
  sImp = smoothstep(.6, .9, texture2D(uNoise, wp * vec2(.8, 1.1) + 3.7).r);
  float scr = smoothstep(.985, 1., sin((wp.x + wp.y * .37) * 90. + mid * 30.)) * smoothstep(.6, .7, mid) * nearK;
  diffuseColor.rgb *= 1. - sImp * .08 + scr * .12 * uWear.w;
  diffuseColor.rgb *= mix(1., .7 + .3 * sH, nearK);
  diffuseColor.rgb *= 1. - uWet * .35;
}`;

export const SURF_VARS = 'float sGrime = 0., sSeam = 0., sRivet = 0., sWear = 0., sImp = 0.; vec2 sSeamN = vec2(0.);\n';

export const SURF_ROUGH = /* glsl */`
#ifdef USE_NORMALMAP
nT = textureGrad(normalMap, sUv, gx, gy).xyz; roughnessFactor = roughness * nT.b;
#endif
roughnessFactor += (sImp - .3) * .15 + sGrime * .15 - sWear * (uWear.w > .5 ? .25 : .08) + sSeam * .2;
`;

export const SURF_NORMAL = /* glsl */`{
  vec3 mapN = vec3(0., 0., 1.);
  #ifdef USE_NORMALMAP
  mapN.xy = (nT.xy * 2. - 1.) * normalScale;
  #endif
  mapN.xy += eDir * 1.1 * nearK + sSeamN * .8;
  mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), .05));
  if (perM > 1e-4) normal = normalize(mat3(sT, sB, normal) * mapN);
}`;

export const SURF_LIGHT = /* glsl */`
reflectedLight.directDiffuse *= sSh; reflectedLight.directSpecular *= sSh;
reflectedLight.indirectDiffuse *= mix(1., .65 + .35 * sH, nearK);
// subsurface scattering: light soaks through marble, pale stone and cloth and wraps past the terminator
if (uSurf.w > 0.) {
  float wrap = saturate((dot(normal, uSunV) + .5) / 1.5) - saturate(dot(normal, uSunV));
  float thru = pow(saturate(dot(-normalize(vViewPosition), normalize(uSunV + normal * .4))), 3.);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .72, .55) * uSurf.w * (uSunC * (wrap * .5 + thru * .25) + uAmb * .12) * vAO;
}
`;

// The same weathering in a few taps, for phones.
export const SURF_LITE = /* glsl */`{
  float w1 = texture2D(uNoise, vW.xz * .043 + vW.y * .031).r, w2 = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * .12) * .3).g;
  diffuseColor.rgb *= (.82 + .36 * w1) * (.9 + .2 * w2);
  float low = (1. - smoothstep(0., 1.5, vW.y - uFloor + (w2 - .5))) * (1. - abs(normalize(vWN).y));
  diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .66, .6), low * uWear.z * .6);
  if (uWear.x > 0.) { vec2 f = abs(fract(vSUv / uWear.x) - .5); diffuseColor.rgb *= 1. - .5 * step(.485, max(f.x, f.y)); }
  diffuseColor.rgb *= 1. - uWet * .35;
}`;
