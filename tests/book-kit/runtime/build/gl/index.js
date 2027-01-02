// gl backend of the `prop` family.
import * as THREE from '../../three.gl.js';
import { registerMaterial, hasMaterial } from '../../core/engine.js';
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
  m.userData.bakeU = U;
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

function make(p, engine) {
  const impl = engine.impl, kind = p.kind || 'opaque';
  let m;
  if (impl?.lit && !p.own) {
    if (kind === 'unlit' || kind === 'backdrop') {
      const c = color(p.emissive ?? p.color).multiplyScalar((p.emissiveIntensity ?? 1) * (p.gain ?? 1));
      m = hasMaterial('gl', 'unlit') ? engine.material('unlit', { color: [c.r, c.g, c.b], map: p.map || null, side: p.doubleSide ? THREE.DoubleSide : THREE.FrontSide, fog: false }) : fallback(p, engine);
    } else if (kind === 'glass' && hasMaterial('gl', 'glass')) {
      m = engine.material('glass', { tint: p.color, color: p.color, opacity: p.opacity ?? 0.18, rough: p.roughness ?? 0.05, roughness: p.roughness ?? 0.05, bake: p.bake });
    } else {
      const o = standardParams(p, engine.q, p.tangents);
      const extra = {};
      if (kind === 'foliage' || p.transmission) extra.translucency = p.transmission ?? 0.35;
      if (kind === 'cloth' && engine.q.level >= 2) { const a = p.avg || [0.3, 0.3, 0.3]; Object.assign(extra, { sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(a[0] * 0.8 + 0.1, a[1] * 0.8 + 0.1, a[2] * 0.8 + 0.1) }); }
      m = impl.lit({ ...o, ...extra, bake: p.bake }, { key: 'prop', bake: p.bake, backLight: !!extra.translucency });
    }
  } else m = fallback(p, engine);
  const base = m.color?.clone();
  const kit = m.userData.kit ||= {};
  const set0 = kit.set, get0 = kit.get;
  kit.set = (n, v) => {
    if (n === 'tint' && base) m.color.copy(base).multiply(color(v));
    else if (n === 'emissiveIntensity') m.emissiveIntensity = v;
    else if (set0) set0(n, v); else if (n in m) m[n] = v;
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
