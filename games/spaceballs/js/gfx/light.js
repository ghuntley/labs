// The renderer's own light, laid into every standard material: the shot rig, baked light and dithered coverage.
// Everything is driven by shared uniforms, and is switched off outside the main scene (video feeds keep plain light).
import * as THREE from './three.js';
import { SEAMS, adopt } from './seams.js';

// Slots of sbU.
export const SL = {
  on: 0,      // x live, y frame, z taa on, w lod bias
  shot: 1,    // x strength, y keep lamps, z keep sun, w keep ambient
  capA: 2,    // head xyz, radius
  capB: 3,    // foot xyz, share
  capC: 4, capD: 5,
  key: 6,     // world direction toward the key (or its position when w < 0), distance to the face
  keyC: 7,    // rgb, reach
  fill: 8,    // world direction, wrap
  fillC: 9,   // rgb (irradiance)
  rim: 10,    // world direction
  rimC: 11,
  shad: 12,   // strength, texel, softness in uv, bias
  lamp: 13,   // per pooled lamp: 1 when the rig may turn it down (two slots)
  misc: 15,   // x specular of the key, y keep reflections, z scale of legacy fill on bodies, w scale of legacy rim
  set: 16,    // x gain on a shared set's fill lights, y gain on its gradient, z contrast, w gain on its direct light
  setT: 17,   // tint of that fill, w share of legacy bounce kept
  fire: 18,   // x gain on the ground's own fire glow, y scale of studio reflections on bodies, z gain on alarm lamps of a shared set, w gain on its steady ones
  surf: 19,   // rgb tint and w saturation of a set's own surfaces
  gi: 20,     // reserved for gi.js up to 40
};
const N = 40;
const arr = new Float32Array(N * 4);
export const LU = { sbU: { value: arr }, sbShadow: { value: null }, sbShadowM: { value: new THREE.Matrix4() } };
export const put = (i, x = 0, y = 0, z = 0, w = 0) => { const o = i * 4; arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = w; };
export const putC = (i, c, w = 0, k = 1) => put(i, c.r * k, c.g * k, c.b * k, w);
export const putV = (i, v, w = 0) => put(i, v.x, v.y, v.z, w);
export const slot = i => arr.subarray(i * 4, i * 4 + 4);

// Outside the main scene the same programs run with everything neutral.
const idle = new Float32Array(N * 4);
const rest = (i, ...v) => idle.set(v, i * 4);
rest(SL.set, 1, 1, 0, 1); rest(SL.setT, 1, 1, 1, 1); rest(SL.misc, 1, 1, 1, 1); rest(SL.fire, 1, 1, 1, 1); rest(SL.surf, 1, 1, 1, 1); rest(SL.gi + 5, 1, 0, 0, 0); rest(SL.gi + 7, 1, 1, 1, 1); rest(SL.gi + 8, 1, 1, 1, 1);
export function neutral() { arr.set(idle); }
export function gate(scene) {
  LU.sbU.value = idle;
  scene.onBeforeRender = () => { LU.sbU.value = arr; };
  scene.onAfterRender = () => { LU.sbU.value = idle; };
}

// What is compiled in. Changing it rebuilds programs.
export const LC = { on: false, shadow: 0, taps: 8, gi: null, key: '' };

const blank = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };

const S = n => `sbU[${SL[n]}]`;

const COMMON = () => `
#define SB_LIGHT
uniform vec4 sbU[${N}];
float sbGi = 0., sbShot = 0., sbKeep = 1., sbKeepA = 1., sbShare = 1., sbDown = 1., sbFall = 1.;
vec3 sbIrradiance = vec3(0.), sbKeyDir = vec3(0., 0., 1.), sbKeyColor = vec3(0.), sbW = vec3(0.), sbWN = vec3(0., 1., 0.);
float sbDither() { vec2 p = gl_FragCoord.xy + 5.588238 * mod(${S('on')}.y, 64.) * ${S('on')}.z; return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
bool sbCover(float a, float cut) { return ${S('on')}.z > .5 ? a > sbDither() * .98 + .01 : a >= cut; }
vec3 sbToView(vec3 d) { return mat3(viewMatrix) * d; }
`;
const STUB = `
#define SB_LIGHT
float sbGi = 0., sbShot = 0.;
vec3 sbIrradiance = vec3(0.), sbKeyDir = vec3(0., 0., 1.), sbKeyColor = vec3(0.);
float sbDither() { return .5; }
bool sbCover(float a, float cut) { return a >= cut; }
`;

const RIG = () => `
${LC.shadow ? `uniform highp sampler2D sbShadow; uniform mat4 sbShadowM;
float sbShadowAt(vec3 w, vec3 n) {
  vec4 P = ${S('shad')};
  vec4 c = sbShadowM * vec4(w + n * .004, 1.); vec3 s = c.xyz / c.w;
  if (s.x <= 0. || s.y <= 0. || s.x >= 1. || s.y >= 1. || s.z >= 1.) return 1.;
  float a = sbDither() * 6.2832, sum = 0.; vec2 r = vec2(cos(a), sin(a));
  for (int i = 0; i < ${LC.taps}; i++) {
    float t = (float(i) + .5) / ${LC.taps}.; float b = float(i) * 2.39996;
    vec2 o = mat2(r.x, r.y, -r.y, r.x) * vec2(cos(b), sin(b)) * sqrt(t) * P.z;
    sum += step(s.z - P.w, textureLod(sbShadow, s.xy + o, 0.).r);
  }
  return mix(1., sum / ${LC.taps}., P.x);
}` : 'float sbShadowAt(vec3 w, vec3 n) { return 1.; }'}
float sbCap(vec3 w, vec4 a, vec4 b, out float down) {
  vec3 ab = b.xyz - a.xyz; float L = max(length(ab), 1e-3);
  float t = clamp(dot(w - a.xyz, ab) / (L * L), 0., 1.);
  down = t * L;
  return (1. - smoothstep(a.w * .75, a.w * 1.25, distance(w, a.xyz + ab * t))) * step(1e-4, b.w);
}
void sbBegin(vec3 vp, vec3 n) {
  sbW = cameraPosition + (vec4(vp, 0.) * viewMatrix).xyz;
  sbWN = normalize((vec4(n, 0.) * viewMatrix).xyz);
  vec4 R = ${S('shot')};
  if (${S('on')}.x > .5 && R.x > 0.) {
    float d1, d2, a = sbCap(sbW, ${S('capA')}, ${S('capB')}, d1), b = sbCap(sbW, ${S('capC')}, ${S('capD')}, d2);
    float m = max(a, b);
    if (m > 0.) {
      bool first = a >= b;
      sbShot = m * R.x; sbShare = first ? ${S('capB')}.w : ${S('capD')}.w;
      float reach = ${S('keyC')}.w, dn = first ? d1 : d2;
      sbDown = mix(1., .3, smoothstep(reach * .25, reach * 1.3, dn));
      sbKeep = mix(1., R.y, sbShot); sbKeepA = mix(1., R.w, sbShot);
      vec4 K = ${S('key')}; vec3 head = first ? ${S('capA')}.xyz : ${S('capC')}.xyz;
      float kd0 = abs(K.w); vec3 kd = (K.w < 0. ? K.xyz : head + K.xyz * kd0) - sbW; float kl = max(length(kd), 1e-3);
      sbFall = clamp(kd0 * kd0 / (kl * kl), .5, 1.4);
      sbKeyDir = sbToView(kd / kl);
      sbKeyColor = ${S('keyC')}.rgb * sbShare * sbDown * sbShot;
    }
  }
}
float sbLampK(int i) { float k = i < 4 ? sbU[${SL.lamp}][i] : sbU[${SL.lamp + 1}][min(i - 4, 3)]; return mix(1., sbKeep, k); }
`;
const PLAIN = () => `
void sbBegin(vec3 vp, vec3 n) {
  sbW = cameraPosition + (vec4(vp, 0.) * viewMatrix).xyz;
  sbWN = normalize((vec4(n, 0.) * viewMatrix).xyz);
}
float sbLampK(int i) { return 1.; }
`;

// The rig's three lights, through the material's own response.
const RIG_DIRECT = `
if (sbShot > 0.) {
  IncidentLight L; L.visible = true;
  L.direction = sbKeyDir;
  float sh = ${S('shad')}.x > 0. ? sbShadowAt(sbW, sbWN) : 1.;
  L.color = sbKeyColor * sbFall * sh;
  vec3 sp0 = reflectedLight.directSpecular;
  #ifdef SB_SCATTER
  vec3 sss0 = sssC; sssC *= .45; // a close key needs less of the wrap that broad light was given
  #endif
  RE_Direct(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directSpecular = sp0 + (reflectedLight.directSpecular - sp0) * ${S('misc')}.x;
  vec3 rd = sbToView(${S('rim')}.xyz);
  L.direction = rd; L.color = ${S('rimC')}.rgb * sbShare * mix(1., sbDown, .6) * sbShot;
  RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #ifdef SB_SCATTER
  sssC = sss0;
  #endif
}
`;
const RIG_FILL = `
if (sbShot > 0.) {
  irradiance *= sbKeepA;
  float f = saturate(dot(sbWN, ${S('fill')}.xyz) * .5 + .5);
  irradiance += ${S('fillC')}.rgb * (.35 + .9 * f * f) * sbShare * mix(1., sbDown, .5) * sbShot;
}
`;

// Scale a legacy uniform per pixel by shadowing its name after the declaration.
function shadowName(f, type, name, expr) {
  const re = new RegExp(`uniform\\s+${type}\\s+([^;]*\\b${name}\\b[^;]*);`);
  const m = re.exec(f); if (!m) return f;
  const end = m.index + m[0].length;
  return f.slice(0, end) + `\n#define ${name} (${expr})\n` + f.slice(end);
}

export const isFigure = fam => fam === 'body' || fam === 'prop';

export function inject(sh, mat, family) {
  let f = sh.fragmentShader;
  if (mat.userData.sbLight === false || f.includes('#define SB_LIGHT')) return;
  const PARS = '#include <lights_physical_pars_fragment>', BEGIN = '#include <lights_fragment_begin>', END = '#include <lights_fragment_end>';
  if (!f.includes(PARS) || !f.includes(END) || !f.includes('#include <common>')) { sh.fragmentShader = f.replace('#include <common>', '#include <common>\n' + STUB); return; }
  if (!LC.on) { sh.fragmentShader = f.replace('#include <common>', '#include <common>\n' + STUB); return; }
  Object.assign(sh.uniforms, LU);
  const fig = isFigure(family), own = !!mat.userData.sbOwnFill, gi = mat.userData.baked === true ? null : LC.gi;
  if (gi) Object.assign(sh.uniforms, gi.uniforms);

  // ---- legacy hand-made terms give way
  const stage = !fig && /uniform vec4 uFill, uDirK\b/.test(f);
  if (!own) {
    const keep = '(sbKeepA * (1. - sbGi * .85))';
    if (fig) {
      f = shadowName(f, 'vec3', 'uFill', `uFill * ${S('misc')}.z * ${keep}`);
      f = shadowName(f, 'vec3', 'uRim', `uRim * ${S('misc')}.w * (1. - sbShot * .85)`);
      // polished things reflect the room they stand in
      f = f.replace('float amb = clamp(dot(uFill + uRim, vec3(.33)) * 2.2 + .25, .3, 1.3);', 'float amb = sbRefl * mix(clamp(dot(uFill + uRim, vec3(.33)) * 2.2 + .25, .3, 1.3), clamp(dot(sbKeyColor, vec3(.3, .6, .1)) * .4, .5, 1.1), sbShot);')
        .replace('outgoingLight += uKey * isEye * 6. * glint;', 'outgoingLight += uKey * isEye * 6. * glint;\n        if (sbShot > 0.) outgoingLight += sbKeyColor * isEye * 2.5 * pow(saturate(dot(reflect(-normalize(sbKeyDir + V * .6), normal), V)), 90.);');
    }
    f = shadowName(f, 'vec3', 'uBounce', `uBounce * ${S('setT')}.w * ${keep}`);
    f = shadowName(f, 'vec3', 'sBounce', `sBounce * ${S('setT')}.w * ${keep}`);
    if (stage && f.includes('uFC[i].a')) {
      // a shared set that fades its own fill under a bake
      f = f.replace('vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5) * keep, spc = vec3(0.);', 'vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5) * keep * sbSet.y, spc = vec3(0.);')
        .replace('vec3 c = uFC[i].rgb * att * mix(1., keep, uFC[i].a);', `vec3 c = uFC[i].rgb * att * mix(1., sbSet.x, uFC[i].a); float sbLive = mix(1., keep, uFC[i].a); if (${S('fire')}.z < 1.) { float red = smoothstep(3., 8., c.r / max(c.g, 1e-4)); c = mix(c * ${S('fire')}.w, mix(c, vec3(c.r * .5), .5) * ${S('fire')}.z, red); }`)
        .replace('dif += c * clamp(dot(nW, d) * (1. - uShape.x) + uShape.x, 0., 1.);', 'float sbWr = uShape.x * (1. - sbSet.z); dif += c * sbLive * clamp(dot(nW, d) * (1. - sbWr) + sbWr, 0., 1.);')
        .replace('spc += c * pow(', 'spc += c * mix(1., sbVis * .6, uDirK.y * uFC[i].a) * pow(')
        .replace('float dk0 = mix(uDirK.x, 1., uDirK.z);', `float dk0 = mix(uDirK.x * sbSet.w, 1., uDirK.z); dif *= ${S('setT')}.rgb;`);
    } else if (stage) {
      f = f.replace('vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5), spc = vec3(0.);', 'vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5) * sbSet.y * (1. - sbGi), spc = vec3(0.);')
        .replace('vec3 c = uFC[i].rgb * att;', `vec3 c = uFC[i].rgb * att * sbSet.x; float sbLive = 1. - sbGi * uFC[i].w; if (${S('fire')}.z < 1.) { float red = smoothstep(3., 8., c.r / max(c.g, 1e-4)); c = mix(c * ${S('fire')}.w, mix(c, vec3(c.r * .5), .5) * ${S('fire')}.z, red); }`)
        .replace('dif += c * clamp(dot(nW, d) * .8 + .2, 0., 1.);', 'dif += c * sbLive * clamp(dot(nW, d) * (.8 + .2 * sbSet.z) + .2 * (1. - sbSet.z), 0., 1.);')
        .replace('spc += c * pow(', 'spc += c * mix(1., sbVis * .6, sbGi * uFC[i].w) * pow(')
        // under a bake its lamps arrive in full; live ones were scaled on the way in
        .replace('reflectedLight.directDiffuse *= uDirK.x; reflectedLight.directSpecular *= uDirK.x;', `float sbDk = mix(uDirK.x * sbSet.w, 1., sbGi); reflectedLight.directDiffuse *= sbDk; reflectedLight.directSpecular *= sbDk; dif *= ${S('setT')}.rgb;`);
    }
    if (family === 'ground') f = f.replace('vec3(1., .5, .18) * uFire.w', `vec3(1., .5, .18) * uFire.w * ${S('fire')}.x`);
  }

  // surfaces that scale ambient light afterwards are given baked light in full
  let ambK = '1.';
  if (gi && !fig) {
    if (f.includes('reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * uK2.y')) ambK = '1. / max(uK2.y, .3)';
    else { const m = /reflectedLight\.indirectDiffuse \*= ([0-9.]+); reflectedLight\.indirectSpecular \*= [0-9.]+;/.exec(f); if (m) ambK = (1 / Math.max(0.3, +m[1])).toFixed(3); }
  }
  const head = COMMON() + (fig && f.includes('vec3 sssC = vec3(0.);') ? '#define SB_SCATTER\n' : '') + `float sbRefl = 1., sbVis = 1., sbAmbK = 1.; vec4 sbSet = vec4(1., 1., 0., 1.);\n` + (fig ? RIG() : PLAIN()) + (gi ? gi.pars(family, fig) : '');
  f = f.replace('#include <common>', '#include <common>\n' + head);

  // ---- coverage spread over frames
  const dith = mat.userData.dither;
  if (dith !== false) {
    const w = (typeof dith === 'number' ? dith : fig ? 0.5 : 0.35).toFixed(3);
    f = f.replace('#include <alphatest_fragment>', `#if defined( USE_ALPHATEST ) && !defined( ALPHA_TO_COVERAGE )
  if (${S('on')}.z > .5) { if (diffuseColor.a < alphaTest + (sbDither() - .5) * ${w} * min(1., alphaTest * 2.)) discard; } else if (diffuseColor.a < alphaTest) discard;
#else
#include <alphatest_fragment>
#endif`)
      .replace('#include <alphahash_fragment>', `#ifdef USE_ALPHAHASH
  if (${S('on')}.z > .5) { if (diffuseColor.a < fract(getAlphaHashThreshold(vPosition) + ${S('on')}.y * .618034)) discard; } else
#endif
#include <alphahash_fragment>`);
  }
  f = f.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `texture( map, vMapUv, ${S('on')}.w )`));

  // ---- direct light
  if (f.includes(BEGIN)) f = f.replace(BEGIN, THREE.ShaderChunk.lights_fragment_begin);
  const at = f.indexOf('vec3 geometryPosition = - vViewPosition;');
  if (at < 0) { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + STUB); return; }
  if (!fig && f.includes('#include <lights_physical_fragment>')) f = f.replace('#include <lights_physical_fragment>', `{ vec4 sf = ${S('surf')};
  if (sf.w != 1.) { // negative: only the oranges and yellows of wood and stone
    vec3 c = diffuseColor.rgb; float y = dot(c, vec3(.2126, .7152, .0722)), k = abs(sf.w);
    if (sf.w < 0.) k = mix(1., k, smoothstep(.3, .5, c.g / max(c.r, 1e-4)) * step(c.b, c.g));
    diffuseColor.rgb = max(mix(vec3(y), c, k), 0.);
  }
  diffuseColor.rgb *= sf.rgb; }
#include <lights_physical_fragment>`);
  const pre = `sbBegin(-vViewPosition, normal);
${gi ? gi.begin(family, fig) : ''}${ambK !== '1.' ? ` sbAmbK = mix(1., ${ambK}, sbIn);` : ''}
sbSet = ${S('set')}; ${fig ? `sbRefl = mix(${S('fire')}.y, ${S('misc')}.y, sbShot);` : ''}
`;
  f = f.replace('vec3 geometryPosition = - vViewPosition;', () => pre + 'vec3 geometryPosition = - vViewPosition;');
  // live lamps on a shared set keep the weight the set gave them
  const held = gi && stage ? ' * mix(1., uDirK.x, sbGi)' : '';
  f = f.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= sbLampK(UNROLLED_LOOP_INDEX)${gi ? ' * sbLampVis(UNROLLED_LOOP_INDEX)' : ''}${held};`);
  f = f.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= mix(1., ${S('shot')}.z, sbShot);`);
  if (gi) {
    f = f.replace(/directionalLightShadow = directionalLightShadows\[ i \];\s*directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/, (_, call) =>
      `directionalLightShadow = directionalLightShadows[ i ];\n{ float sbSh0 = ( directLight.visible && receiveShadow ) ? ${call} : 1.0; directLight.color *= sbSh0; ${gi.shadow(fig)} }`);
    f = f.replace(/(getDirectionalLightInfo\( directionalLight, directLight \);[\s\S]*?)RE_Direct\(/, (_, a) => `${a}directLight.color *= sbSunVis;\n\t\tRE_Direct(`);
  }
  const ind = '#if defined( RE_IndirectDiffuse )\n\tvec3 irradiance';
  if (!f.includes(ind)) { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + STUB); return; }
  f = f.replace(ind, (fig ? RIG_DIRECT : '') + (gi ? gi.direct(family, fig) : '') + '\n' + ind);

  // ---- indirect light
  f = f.replace(END, `${gi ? gi.indirect(family, fig) : ''}
${fig ? RIG_FILL + `radiance *= mix(1., ${S('misc')}.y * .8, sbShot);` : ''}
${END}`);
  sh.fragmentShader = f;
}

export function install(o = {}) {
  Object.assign(LC, o);
  if (!LU.sbShadow.value) LU.sbShadow.value = blank();
  LC.key = LC.on ? `sb2.${LC.shadow}.${LC.taps}.${LC.gi?.key || ''}` : 'sb0';
  SEAMS.light = inject; SEAMS.lightKey = LC.key; SEAMS.lightTag = m => { const u = m.userData; return u.sbLight === false ? 'x' : `${u.sbOwnFill ? 'o' : ''}${u.baked === true ? 'b' : ''}${u.dither ?? ''}`; };
  if (!arr[SL.set * 4]) neutral();
}

// Plain standard materials nobody adopted are taken in when first seen.
export function adoptTree(root, family = 'other') {
  root.traverse(o => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m.isMeshStandardMaterial || m.userData.family || m.userData.sbLight === false) continue;
      adopt(m, family); m.needsUpdate = true;
    }
  });
}
