// gl backend of the `prop` family.
import * as THREE from '../../three.gl.js';
import { registerMaterial } from '../../core/engine.js';
import { standardParams, describe, color } from '../materials.js';

// Baked light for renderers without the kit's lighting. Same descriptor as render's `bake`.
const BAKE_PARS = /* glsl */`
uniform sampler2D bMap, bDir;
uniform float bScale, bGain;
uniform vec3 bProbePos, bBoxMin, bBoxMax;
varying vec2 vBakeUv;
varying vec4 vBakeLight;
varying vec3 vBakeDir;
float bLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
const BAKE_READ = /* glsl */`
vec3 bE; vec3 bD; float bSun = 1.0;
#ifdef B_VERTEX
  bE = vBakeLight.rgb * bGain; bD = vBakeDir;
  #ifdef B_SUN
  bSun = vBakeLight.a;
  #endif
#else
  vec3 bc = texture2D(bMap, vBakeUv).rgb;
  #ifdef B_LOG
  bE = (exp2(bc * 14.0) - 1.0) / 256.0 * bScale;
  #elif defined(B_SQRT)
  bE = bc * bc * bScale;
  #else
  bE = bc * bScale;
  #endif
  bE *= bGain;
  #ifdef B_DIR
  vec4 bd = texture2D(bDir, vBakeUv); bD = bd.rgb * 2.0 - 1.0;
  #ifdef B_SUN
  bSun = bd.a;
  #endif
  #else
  bD = vec3(0.0);
  #endif
#endif
`;
const BAKE_APPLY = /* glsl */`
{
  float dl = length(bD);
  vec3 L = dl > 1e-3 ? normalize((viewMatrix * vec4(bD / dl, 0.0)).xyz) : nonPerturbedNormal;
  float k = clamp(dl, 0.0, 1.0);
  float g0 = max(dot(nonPerturbedNormal, L), 0.0), g1 = max(dot(normal, L), 0.0);
  float shape = clamp((g1 * k + (1.0 - k) * 0.5 + 0.08) / (g0 * k + (1.0 - k) * 0.5 + 0.08), 0.35, 2.2);
  irradiance = bE * shape;
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
    vec3 R = reflect(-geometryViewDir, normal);
    R = normalize(mix(R, normal, pow4(material.roughness)));
    vec3 Rw = transformDirectionByInverseViewMatrix(R, viewMatrix);
#ifdef B_BOX
      vec3 Pw = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
      vec3 Rs = Rw + vec3(equal(Rw, vec3(0.0))) * 1e-5;
      vec3 t1 = (bBoxMax - Pw) / Rs, t2 = (bBoxMin - Pw) / Rs, tf = max(t1, t2);
      float tt = max(min(min(tf.x, tf.y), tf.z), 0.0);
      Rw = normalize(mix(normalize(Pw + Rw * tt - bProbePos), Rw, material.roughness * material.roughness));
    #endif
    radiance = textureLod(envMap, Rw, roughnessToMip(material.roughness)).rgb * envMapIntensity;
    float ref = max(bLum(getIBLIrradiance(nonPerturbedNormal)), 1e-4);
    radiance *= clamp(bLum(bE) / ref, 0.05, 6.0);
  #else
    radiance = bE * RECIPROCAL_PI;
  #endif
  #ifndef B_CHEAP
  if (dl > 0.05) {
    IncidentLight bl; bl.direction = L; bl.visible = true;
    bl.color = bE / max(g0, 0.35) * k * k;
    ReflectedLight tmp = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
    float r0 = material.roughness; material.roughness = max(r0, mix(0.6, 0.22, k));
    RE_Direct_Physical(bl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, tmp);
    material.roughness = r0;
    reflectedLight.indirectSpecular += min(tmp.directSpecular, vec3(8.0));
    radiance *= 1.0 - 0.5 * k * k;
  }
  #endif
}
`;

function patchBake(m, bake, q) {
  const defs = [];
  if (bake.vertex) defs.push('B_VERTEX');
  else {
    if ((bake.encoding || 'log') === 'log') defs.push('B_LOG'); else if (bake.encoding === 'sqrt') defs.push('B_SQRT');
    if (bake.dirMap && q.level > 0) defs.push('B_DIR');
  }
  if (bake.hasSun) defs.push('B_SUN');
  if (q.level === 0) defs.push('B_CHEAP');
  if (bake.probe?.box && q.level > 1) defs.push('B_BOX');
  const head = defs.map(d => `#define ${d}\n`).join('');
  const pr = bake.probe || {};
  const U = {
    bMap: { value: bake.map || null }, bDir: { value: bake.dirMap || null }, bScale: { value: bake.scale ?? 1 }, bGain: { value: bake.intensity ?? 1 },
    bProbePos: { value: new THREE.Vector3(...(pr.pos || [0, 0, 0])) }, bBoxMin: { value: new THREE.Vector3(...(pr.box?.slice(0, 3) || [0, 0, 0])) },
    bBoxMax: { value: new THREE.Vector3(...(pr.box?.slice(3) || [1, 1, 1])) },
  };
  Object.defineProperty(m.userData, 'bakeU', { value: U, enumerable: false, configurable: true });
  const ch = `uv${bake.channel ?? 1}`;
  chain(m, 'bake' + defs.join() + ch, sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = head + `varying vec2 vBakeUv; varying vec4 vBakeLight; varying vec3 vBakeDir;\n#ifdef B_VERTEX\nattribute vec4 bakeLight; attribute vec3 bakeDir;\n#else\nattribute vec2 ${ch};\n#endif\n` +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef B_VERTEX\nvBakeLight = bakeLight; vBakeDir = mat3(modelMatrix) * bakeDir; vBakeUv = vec2(0.0);\n#else\nvBakeUv = ${ch}; vBakeLight = vec4(0.0); vBakeDir = vec3(0.0);\n#endif`);
    let begin = THREE.ShaderChunk.lights_fragment_begin;
    begin = begin.replace(/(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1\n#ifdef B_SUN\ndirectLight.color *= bSun;\n#endif');
    sh.fragmentShader = head + sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + BAKE_PARS)
      .replace('#include <lights_fragment_begin>', BAKE_READ + begin)
      .replace('#include <lights_fragment_maps>', BAKE_APPLY);
  });
}

function chain(m, key, fn) {
  const prev = m.onBeforeCompile, pk = m.userData.pkey || '';
  m.userData.pkey = pk + '|' + key;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); fn(sh, r); };
  m.customProgramCacheKey = () => 'build' + m.userData.pkey;
}

// Glass that keeps its reflections at full strength while the body stays clear.
const GLASS_OUT = `float gF = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
float gA = clamp(diffuseColor.a + gF * (1.0 - diffuseColor.a), 0.0, 1.0);
gl_FragColor = vec4(totalDiffuse * diffuseColor.a + totalSpecular + totalEmissiveRadiance, gA);`;

function fallback(p, engine) {
  const q = engine.q, kind = p.kind || 'opaque';
  if (kind === 'unlit' || kind === 'backdrop') {
    const m = new THREE.MeshBasicMaterial({ color: color(p.emissive ?? p.color).multiplyScalar((p.emissiveIntensity ?? 1) * (p.gain ?? 1)), map: p.map || null, fog: false });
    if (p.doubleSide) m.side = THREE.DoubleSide;
    if (p.alphaTest) m.alphaTest = p.alphaTest;
    return m;
  }
  const o = standardParams(p, q, p.tangents);
  let m;
  if (kind === 'cloth' && q.level >= 2) {
    const a = p.avg || [0.3, 0.3, 0.3];
    m = new THREE.MeshPhysicalMaterial({ ...o, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(a[0] * 0.8 + 0.1, a[1] * 0.8 + 0.1, a[2] * 0.8 + 0.1) });
  } else m = new THREE.MeshStandardMaterial(o);
  if (p.envMap) { m.envMap = p.envMap; m.envMapIntensity = p.envIntensity ?? 1; }
  if (p.bake) patchBake(m, p.bake, q);
  if (kind === 'glass') {
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.color.multiplyScalar(0.5);
    chain(m, 'glass', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', GLASS_OUT); });
  }
  if (kind === 'foliage' || p.transmission) {
    const t = (p.transmission ?? 0.35).toFixed(2);
    chain(m, 'trans' + t, sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += material.diffuseContribution * irradiance * RECIPROCAL_PI * ${t} * 0.5;`);
    });
  }
  return m;
}

// Glass on the kit's lighting: the body is premultiplied by its opacity, reflections stay at full strength.
const GLASS = {
  key: 'propglass', castShadow: false,
  direct: 'vec3 d = vec3(0.0); kitBRDF(s, l, d, specular); diffuse += d * s.alpha;',
  indirect: 'vec3 d = vec3(0.0); kitAmbient(s, i, d, specular); diffuse += d * s.alpha;',
  output: 'float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(s.N, s.V), 0.0, 1.0), 5.0); alpha = clamp(alpha + f * (1.0 - alpha), 0.0, 1.0);',
};

// Stand-in for tiled architecture surfaces: roughness shift, broad variation, and wear and grime from the `mask` attribute.
const TILED_PARS = `uniform vec4 bTile; uniform vec4 bAge;
#ifdef B_MASK
varying vec4 vBMask;
#endif
float bHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const TILED = `s.rough = clamp(s.rough + bTile.x, 0.04, 1.0);
if (bTile.y >= 0.0) s.metal = bTile.y;
s.specular = bAge.w;
#if KIT_Q > 0
float bn = bNoise(s.P * 0.9) * 0.6 + bNoise(s.P * 3.1 + 7.0) * 0.4;
float bf = bNoise(s.P * 14.0);
s.albedo *= 1.0 + (bn - 0.5) * 0.22 * bTile.z;
s.rough = clamp(s.rough + (bn - 0.5) * 0.16 * bTile.z, 0.04, 1.0);
vec4 bm = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef B_MASK
bm = vBMask;
#endif
float grime = clamp(bm.g * (0.5 + bn) + (1.0 - smoothstep(0.0, 0.5, s.P.y - bTile.w)) * 0.25 * bn, 0.0, 1.0) * bAge.y;
s.albedo = mix(s.albedo, s.albedo * vec3(0.55, 0.5, 0.44), grime * 0.8);
s.rough = mix(s.rough, 0.85, grime * 0.6);
float worn = smoothstep(0.35, 0.75, bm.r * (0.6 + 0.8 * bf) * (0.4 + bAge.x * 1.6));
float lum = dot(s.albedo, vec3(0.3, 0.59, 0.11));
s.albedo = mix(s.albedo, mix(s.albedo, vec3(lum), 0.2) * 1.15 + 0.005, worn * 0.6);
s.rough = mix(s.rough, s.rough * 0.7, worn * bAge.z);
s.ao *= bm.a;
#endif`;

function kitMaterial(p, engine) {
  const q = engine.q, kind = p.kind || 'opaque';
  if (kind === 'unlit' || kind === 'backdrop') {
    const c = color(p.emissive ?? p.color);
    return engine.material('unlit', { color: [c.r, c.g, c.b], intensity: (p.emissiveIntensity ?? 1) * (p.gain ?? 1), map: p.map || null, side: p.doubleSide ? THREE.DoubleSide : THREE.FrontSide, fog: false, alphaTest: p.alphaTest || 0 });
  }
  const o = standardParams(p, q, p.tangents), hooks = { key: 'prop', bake: p.bake || undefined };
  if (p.bake && o.aoMap) o.aoMapIntensity = p.ao ?? 1;   // the kit applies bake.ao itself
  if (p.cast === false) hooks.castShadow = false;
  if (kind === 'glass') {
    o.color.multiplyScalar(0.5);
    Object.assign(o, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    return engine.impl.lit(o, { ...GLASS, bake: hooks.bake });
  }
  if (kind === 'foliage' || p.transmission) { o.translucency = p.transmission ?? 0.35; o.thickness = 0.2; }
  if (kind === 'cloth' && q.level >= 2) { const a = p.avg || [0.3, 0.3, 0.3]; Object.assign(o, { sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(a[0] * 0.8 + 0.08, a[1] * 0.8 + 0.08, a[2] * 0.8 + 0.08) }); }
  if (kind === 'emissive') hooks.castShadow = false;
  if (p.tiled) {
    const t = p.tiled;
    Object.assign(hooks, { key: p.mask ? 'proptiledm' : 'proptiled', pars: TILED_PARS, surface: TILED,
      uniforms: { bTile: { value: new THREE.Vector4(t.shift, t.metal, t.macro, t.ground) }, bAge: { value: new THREE.Vector4(t.wear, t.dirt, t.kind === 'wood' || t.kind === 'stone' || t.kind === 'marble' ? 1 : 0.3, t.specular ?? 1) } } });
    if (p.mask) Object.assign(hooks, { defines: { B_MASK: '' }, vertexPars: 'attribute vec4 mask; varying vec4 vBMask;', vertex: 'vBMask = mask;' });
  }
  return engine.impl.lit(o, hooks);
}

function make(p, engine) {
  const impl = engine.impl;
  const m = impl?.lit && !p.own ? kitMaterial(p, engine) : fallback(p, engine);
  if (p.own) m.userData.kitSkip = true;
  const base = m.color?.clone();
  const kit = m.userData.kit || {};
  if (!m.userData.kit) Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
  const set0 = kit.set, get0 = kit.get;
  kit.set = (n, v) => {
    if (n === 'tint' && base) m.color.copy(base).multiply(color(v));
    else if (set0) set0(n, v);
    else if (n in m) m[n] = v;
    return kit;
  };
  kit.get = n => (get0 ? get0(n) : m[n]);
  kit.setLight ||= () => {};
  kit.setBake ||= b => {
    if (m.userData.bakeU && b) { const U = m.userData.bakeU; U.bMap.value = b.map || null; U.bDir.value = b.dirMap || null; U.bGain.value = b.intensity ?? 1; }
    else if (b && !m.userData.bakeU) { patchBake(m, b, engine.q); m.needsUpdate = true; }
  };
  return describe(m, p);
}

export function install() { registerMaterial('gl', 'prop', make); }

// Equirect HDR (row 0 up) -> prefiltered environment.
export function environment(engine, data, w, h) {
  const half = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 3, d = ((h - 1 - y) * w + x) * 4;
    for (let c = 0; c < 3; c++) half[d + c] = THREE.DataUtils.toHalfFloat(Math.min(data[s + c], 60000));
    half[d + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  if (!engine.renderer) return { texture: t, dispose: () => t.dispose() };
  const g = new THREE.PMREMGenerator(engine.renderer), rt = g.fromEquirectangular(t); g.dispose();
  return { texture: rt.texture, source: t, dispose() { rt.dispose(); t.dispose(); } };
}
