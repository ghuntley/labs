// Shader side of the light on characters: the shot rig (shotlight.js) and the shaped fill used in play.
// Only materials that belong to a figure compile this in.
import * as THREE from '../vendor/three.module.min.js';

const U = v => ({ value: v });
export const RIG_N = 4;
// Rows of uRig. Radiance values are what a white surface facing the light returns.
export const RIG = {
  P: 0,    // per subject: face xyz, weight
  B: 4,    // per subject: root xyz, radius
  S: 8,    // per subject: size, body height, level scale, share of the real sun kept when sunlit
  D: 12,   // per subject: toward the key, key scale when sunlit
  KC: 16,  // key radiance in shade, reach in sizes
  KL: 17,  // key radiance in sun, softness
  FD: 18,  // toward the fill, specular
  FC: 19,  // fill radiance in shade, ambient kept in shade
  FL: 20,  // fill radiance in sun, ambient kept in sun
  RD: 21,  // toward the rim, shadow strength
  RC: 22,  // rim radiance, lamps kept
  M: 23,   // sun kept in shade, exempt lamps, shadow texel, shadow offset in metres
  N: 24,   // key distance in sizes, rim scale in sun, 1 / knee, 1 when the shadow map follows the real sun
  O: 25,   // metres per unit of shadow depth, metres across the shadow map, size of the main subject, face radius
  F: 26,   // toward the light of the shadow map, width of the penumbra
  W: 27,   // depth of the sun's shadow map skipped around the subject, unused
};
const LEN = 28;

export const RIG_U = {
  uRig: U(Array.from({ length: LEN }, () => new THREE.Vector4())),
  uRigM: U(new THREE.Matrix4()),
  tRigS: U(null),
  tRigV: U(null),
  uPlayD: U(new THREE.Vector4(0, 1, 0, 1)), // toward the play key, strength
  uPlayR: U(new THREE.Vector4(0, 1, 0, 1)), // toward the play rim, strength
};
const R_ = k => `uRig[${RIG[k]}]`;

export const RIG_VHEAD = /* glsl */`
#define S3_FIG
uniform vec4 uRig[${LEN}];
uniform sampler2D tRigV;
varying vec4 vRig; // subject, weight, sun visibility, share of the face the key reaches
`;

// Membership follows the object, so a whole figure and what it holds are lit alike.
export const RIG_VMAIN = /* glsl */`
vRig = vec4(0.);
#ifndef USE_INSTANCING
if (uRig[0].w > 0.) {
  vec3 org = modelMatrix[3].xyz;
  float best = 1.; int bi = -1;
  for (int i = 0; i < ${RIG_N}; i++) {
    if (uRig[i].w <= 0.) break;
    vec4 b = uRig[${RIG.B} + i]; vec3 d = org - b.xyz; float h = uRig[${RIG.S} + i].y;
    float dist;
    if (dot(d, d) < 4e-4) dist = -1.;
    else {
      // distance to the line from the feet to the face
      vec3 ax = uRig[i].xyz - b.xyz; float t = clamp(dot(d, ax) / max(dot(ax, ax), 1e-4), 0., 1.15);
      vec3 q = d - ax * t;
      dist = (length(q.xz) + max(0., abs(q.y) - .2 * h)) / b.w;
    }
    if (dist < best) { best = dist; bi = i; }
  }
  if (bi >= 0) {
    vec2 vis = texelFetch(tRigV, ivec2(bi, 0), 0).rg;
    vRig = vec4(float(bi), uRig[bi].w, vis);
  }
}
#endif`;

// Tells a material that replaces RE_Direct the unshadowed colour of the light about to be applied.
// Chained shaders may define S3_RAW(c); the cast's hero shader is recognised by its own convention.
const RAW = c => `{ vec4 uLC[1]; uLC[0] = vec4(${c}, 0.); int i = 0; float att = 1.;
#ifdef S3_RAW
S3_RAW(uLC[0].rgb);
#endif
directLight.color = uLC[i].rgb * att; }`;

export const rigHead = shadow => /* glsl */`
#define S3_FIG
uniform vec4 uRig[${LEN}];
uniform vec4 uPlayD, uPlayR;
varying vec4 vRig;
float gRig = 0., gRigVis = 1., gRigSun = 1., gRigSh = 1., gRigShK = 1.; int gRigI = 0;
vec3 gKeyD = vec3(0., 1., 0.), gKeyC = vec3(0.);
${shadow ? `#define S3_RIGSH
uniform mat4 uRigM; uniform highp sampler2D tRigS;
// How far in front of the receiver (metres) the caster at uv stands.
float rigGap(vec3 s, vec2 uv, vec2 slope){ return (s.z + dot(slope, uv - s.xy) - textureLod(tRigS, uv, 0.).r) * ${R_('O')}.x; }
// One comparison, blended over the four texels around uv so that close edges stay clean.
float rigTap(vec3 s, vec2 uv, vec2 slope, float bias, float tx){
  vec2 q = uv / tx - .5, f = fract(q), b = (floor(q) + .5) * tx;
  vec4 d = vec4(rigGap(s, b, slope), rigGap(s, b + vec2(tx, 0.), slope), rigGap(s, b + vec2(0., tx), slope), rigGap(s, b + tx, slope));
  vec4 l = 1. - smoothstep(vec4(bias), vec4(bias * 2.), d);
  return mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y);
}
// Shadow that is crisp where it touches what casts it and widens with the distance to it.
float rigShadow(vec3 p, vec3 n, float soft){
  vec4 m = ${R_('M')}, o = ${R_('O')}, F = ${R_('F')};
  float nl = dot(n, F.xyz), tx = m.z * o.y;   // metres per texel
  vec3 s = (uRigM * vec4(p + n * m.w * (.5 + 1. * (1. - sat(nl))), 1.)).xyz;
  if (s.x < .01 || s.x > .99 || s.y < .01 || s.y > .99 || s.z > 1.) return 1.;
  // follow the slope of the receiving surface, so a small bias is enough
  vec3 ns = mat3(uRigM) * n * vec3(o.y, o.y, o.x);
  vec2 slope = -ns.xy / min(ns.z, -.3) * (o.y / o.x) * smoothstep(-.1, .15, nl);
  float a = ign(gl_FragCoord.xy) * 6.2832, bias = max(.0015 * o.z, tx * 1.5), unit = o.z / o.y;
  float spread = (.35 + .5 * soft) * F.w;
  float wide = (.006 + .03 * spread) * unit, sum = 0., cnt = 0.;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 2.4 + a, q = sqrt(float(i) / 8.) * wide;
    float d = rigGap(s, s.xy + vec2(cos(t), sin(t)) * q, slope);
    if (d > bias) { sum += d; cnt += 1.; }
  }
  if (cnt == 0.) return 1.;
  float far = sum / cnt / o.z;
  float r = max(clamp((.0018 + far * .13) * spread, .0012, .04) * unit, m.z * .75), acc = 0.;
  if (r < m.z * 3.) {
    for (int i = 0; i < 5; i++) {
      float t = float(i) * 1.5708 + a, q = i == 0 ? 0. : r;
      acc += rigTap(s, s.xy + vec2(cos(t), sin(t)) * q, slope, bias, m.z);
    }
    acc /= 5.;
  } else {
    for (int i = 0; i < 14; i++) {
      float t = float(i) * 2.4 + a * 1.7, q = sqrt((float(i) + .5) / 14.) * r;
      acc += rigGap(s, s.xy + vec2(cos(t), sin(t)) * q, slope) > bias * 1.5 ? 0. : 1.;
    }
    acc /= 14.;
  }
  vec2 e = min(s.xy, 1. - s.xy);
  // near the terminator the falloff of the light itself shades the surface, so only casters standing clear of it count
  float graze = max(smoothstep(.0, .3, nl), smoothstep(.01, .04, far) * smoothstep(-.2, .1, nl));
  return mix(1., acc, smoothstep(.01, .1, min(e.x, e.y)) * graze);
}` : 'float rigShadow(vec3 p, vec3 n, float soft){ return 1.; }'}
`;

// Before the sun.
export const RIG_BEGIN = /* glsl */`
if (vRig.y > 0.) {
  gRigI = int(vRig.x + .5); gRig = vRig.y; gRigVis = vRig.z;
  gRigSun = mix(1., mix(${R_('M')}.x, uRig[${RIG.S} + gRigI].w, gRigVis), gRig);
  if (${R_('RD')}.w > 0. && gRigI == 0) {
    vec3 kd = ${R_('N')}.w > .5 ? uSunD : uRig[${RIG.D}].xyz;
    // a brim or a hand across the whole face is eased off, so the face stays readable
    float k = ${R_('RD')}.w * mix(.35, 1., smoothstep(.3, .85, vRig.w));
    k *= sat(gRigShK);
    if (!receiveShadow) k *= .5;   // eyes that opt out of shadows take only half, so the gaze stays alive
    #if (defined(CAST_STRAND) || defined(S3_VOLUME)) && defined(DOUBLE_SIDED)
    vec3 sn = gl_FrontFacing ? gWN : -gWN;   // hair cards keep the normal of the volume they stand for
    #else
    vec3 sn = gWN;
    #endif
    if (k > 0. && dot(sn, kd) > -.2) gRigSh = mix(1., rigShadow(vW, sn, ${R_('KL')}.w), k);
  }
}`;
// Before the sun is shadowed.
export const RIG_SUN = `if (gRig > 0.) {
  vec3 raw = directLight.color * gRigSun;
  ${RAW('raw')}
  if (${R_('N')}.w > .5) {
    #if defined(S3_RIGSH) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    // the coarse map of the world only speaks for what stands between the sun and the subject
    if (gRigI == 0 && ${R_('RD')}.w > 0. && receiveShadow) {
      vec3 q = (uRigM * vec4(vW, 1.)).xyz; vec2 e = min(q.xy, 1. - q.xy); float inside = smoothstep(.01, .1, min(e.x, e.y));
      if (inside > 0.) gShadow = mix(gShadow, max(gShadow, s3Shadow(directionalShadowMap[i], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias - ${R_('W')}.x, vDirectionalShadowCoord[i])), inside * gRig);
    }
    #endif
    gShadow *= mix(1., gRigSh, gRig);
  }
}`;
export const RIG_LAMP = `if (gRig > 0. && float(i) >= ${R_('M')}.y) att *= mix(1., ${R_('RC')}.w, gRig);`;

// After the local lights: key and rim.
export const RIG_DIRECT = /* glsl */`
if (gRig > 0.) {
  vec3 c = uRig[gRigI].xyz; vec4 S = uRig[${RIG.S} + gRigI], D = uRig[${RIG.D} + gRigI];
  float size = S.x, w = gRig * S.z;
  vec3 rel = vW - c;
  float soft = ${R_('KL')}.w;
  // the key sits a little way off and eases down the body
  vec3 lp = D.xyz * ${R_('N')}.x * size - rel * .6;
  vec3 L = normalize(lp);
  float below = max(0., -rel.y) / size, reach = ${R_('KC')}.w;
  float fall = mix(1., .5, smoothstep(reach * .25, reach * 1.3, below));
  vec3 kc = mix(${R_('KC')}.rgb, ${R_('KL')}.rgb * D.w, gRigVis) * w * fall;
  float cast_ = ${R_('N')}.w > .5 ? 1. : gRigSh, sh = 1.;
  vec3 Lv = mat3(viewMatrix) * L;
  float nl = dot(geometryNormal, Lv);
  #if (defined(CAST_STRAND) || defined(S3_VOLUME)) && defined(DOUBLE_SIDED)
  sh = smoothstep(-.45, .1, dot(gl_FrontFacing ? gWN : -gWN, L));
  #else
  sh = smoothstep(-.45, .1, dot(gWN, L));
  #endif
  float wrapK = mix(.5, 1., sh) * mix(1., cast_, .8); sh *= cast_;
  gKeyD = L; gKeyC = kc * PI * sh;
  vec3 before = reflectedLight.directSpecular, beforeD = reflectedLight.directDiffuse;
  directLight.direction = Lv; directLight.visible = true;
  ${RAW('kc * PI')}
  directLight.color = kc * PI * sh;
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directSpecular = before + (reflectedLight.directSpecular - before) * ${R_('FD')}.w;
  // a broad source wraps a little further round the form
  float wr = .1 + .2 * soft;
  float extra = max(sat((nl + wr) / (1. + wr)) - sat(nl), 0.);
  vec3 add = reflectedLight.directDiffuse - beforeD;
  // light creeps into the edge of a shadow on skin
  if (gSkin > 0. && cast_ < .999) add *= pow(vec3(max(cast_, .05)), -gSssC * .35 * gSkin);
  add += kc * material.diffuseColor * extra * .6 * wrapK * mix(vec3(1.), gSssC, gSkin);
  // pale skin rolls off before it clips
  float hot = luma(add) * ${R_('N')}.z;
  if (hot > .6) add *= (.6 + (hot - .6) / (1. + (hot - .6) * 1.6)) / hot;
  reflectedLight.directDiffuse = beforeD + add;

  // rim from behind
  vec3 Rv = mat3(viewMatrix) * ${R_('RD')}.xyz;
  float nr = dot(geometryNormal, Rv);
  float edge = pow(1. - sat(dot(nonPerturbedNormal, geometryViewDir)), 2.5);
  float rim = smoothstep(0., .7, nr) * (.12 + 1.7 * edge);
  vec3 rc = ${R_('RC')}.rgb * w * mix(1., ${R_('N')}.y, gRigVis) * mix(1., .55, smoothstep(.4, 1.6, below));
  reflectedLight.directDiffuse += rc * rim * (material.diffuseColor * 1.4 + .03 + material.specularColor * .3) * min(gRim * 1.4, 1.3) * (.85 + gSheen * .4);
}`;

export const RIG_INDIRECT = /* glsl */`
if (gRig > 0.) {
  float ka = mix(1., mix(${R_('FC')}.w, ${R_('FL')}.w, gRigVis), gRig);
  irradiance *= ka; iblIrradiance *= ka; radiance *= mix(1., ka, .6);
  vec3 Fv = mat3(viewMatrix) * ${R_('FD')}.xyz;
  float f = .4 + .6 * sat(dot(geometryNormal, Fv) * .6 + .4);
  // light bounced up from the ground takes a little of the key's colour
  vec3 fc = mix(${R_('FC')}.rgb, ${R_('FL')}.rgb, gRigVis);
  vec3 kc = mix(${R_('KC')}.rgb, ${R_('KL')}.rgb, gRigVis);
  float down = sat(.3 - gWN.y);
  fc = mix(fc, kc / max(luma(kc), 1e-4) * luma(fc), down * .5);
  irradiance += fc * PI * f * gRig * uRig[${RIG.S} + gRigI].z;
}`;

// Replaces the flat camera-side fill and the even rim on figures.
export const RIG_FILL = /* glsl */`
  if (gFill > 0.) {
    vec3 K = mat3(viewMatrix) * uPlayD.xyz;
    float key = sat(dot(N, K) * .65 + .35);
    float lit = mix(1., .65, gShadow * sat(luma(uSunC) * .4));
    reflectedLight.indirectDiffuse += material.diffuseColor * uFill * (.15 + key * key * 1.15) * gFill * gAO * lit * uPlayD.w * (1. - gRig);
  }
  if (gRim > 0.) {
    float fr = pow(1. - nv, 3.);
    float side = sat(dot(wn, uPlayR.xyz) * .8 + .35);
    float up = sat(wn.y * .8 + .8);
    reflectedLight.indirectSpecular += uRimC * fr * (.2 + 1.2 * side * side) * up * gRim * gAO * uPlayR.w * (1. - .8 * gRig) * mix(vec3(1.), material.diffuseColor * 2.5 + .25, .45);
  }`;

// After the lights, highlights that follow the sun follow the rig's key.
export const RIG_AFTER = /* glsl */`
vec3 s3KeyD = uSunD, s3KeyC = uSunC;
if (gRig > 0.) {
  s3KeyC = uSunC * gRigSun * gShadow;
  if (luma(gKeyC) > luma(s3KeyC)) { s3KeyD = gKeyD; s3KeyC = gKeyC; }
  gShadow = 1.;
}
#define uSunD s3KeyD
#define uSunC s3KeyC
`;

// One texel per subject: how much of the sun reaches the space around the face, and how much of the face the key reaches.
export const rigProbe = shadow => /* glsl */`
uniform vec4 uRig[${LEN}]; uniform highp sampler2DShadow tSun; uniform mat4 uSunM; uniform float uOn;
${shadow ? 'uniform mat4 uRigM; uniform highp sampler2D tRigS;' : ''}
void main(){
  int i = int(gl_FragCoord.x); float vis = 1., open = 1.;
  if (uOn > .5 && uRig[i].w > 0.) {
    vec3 c = uRig[i].xyz; float r = .4 * uRig[${RIG.S} + i].x; vis = 0.;
    for (int k = 0; k < 9; k++) {
      float a = float(k) * 2.4, q = sqrt(float(k) / 8.) * r;
      vec3 s = (uSunM * vec4(c + vec3(cos(a) * q, r * (.8 - float(k) * .25), sin(a) * q), 1.)).xyz;
      vis += (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) ? 1. : texture(tSun, vec3(s.xy, s.z - .002));
    }
    vis /= 9.;
  }
  ${shadow ? `if (i == 0 && ${R_('RD')}.w > 0.) {
    vec4 o = ${R_('O')}; vec3 f = ${R_('F')}.xyz, c = uRig[0].xyz;
    vec3 rt = normalize(cross(vec3(0., 1., 0.), f) + vec3(1e-4, 0., 0.)), up = cross(f, rt);
    open = 0.;
    for (int k = 0; k < 12; k++) {
      float a = float(k) * 2.4, q = sqrt((float(k) + .5) / 12.) * o.w;
      vec3 s = (uRigM * vec4(c + (rt * cos(a) + up * sin(a)) * q, 1.)).xyz;
      float d = (s.z - textureLod(tRigS, s.xy, 0.).r) * o.x;
      open += d > o.w * .9 ? 0. : 1.;
    }
    open /= 12.;
  }` : ''}
  gl_FragColor = vec4(vis, open, 0., 1.);
}`;
