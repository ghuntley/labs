// Lights surfaces with plain three.js lights by patching MeshStandardMaterial.
// Used when the engine offers no lit() hook, as in a host's own renderer.
import * as THREE from '../../three.gl.js';

const LIGHT = o => /* glsl */`
uniform vec4 sfL[8];   // 0-3 SH (w of 0 = on, w of 1 = sun, w of 2 = spec), 4/5 6/7 key dir and colour
int sfShN = 0; bool sfIsSun = false;
void RE_Direct_Surface(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  IncidentLight l = directLight;
  vec3 L = inverseTransformDirection(l.direction, viewMatrix);
  ${o.lite ? '' : `
  if (sfShK > 0.01 && dot(l.color, l.color) > 1e-4 && (sfIsSun || sfShN < ${o.lamps})) { l.color *= sfShadow(L); if (!sfIsSun) sfShN++; }
  // micro-shadowing: cavities also hide from grazing direct light
  float nl = saturate(dot(geometryNormal, l.direction));
  l.color *= mix(saturate(nl + 2.0 * sfAO * sfAO - 1.0 + 0.35), 1.0, 0.5 + 0.5 * sfWaterK);`}
  RE_Direct_Physical(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  ${o.lite ? '' : `if (sfM[16].y > 0.0) {
    float d = dot(sfNg, L), w = sfM[16].y;
    float wrap = saturate((d + w) / (1.0 + w)) - saturate(d);
    reflectedLight.directDiffuse += directLight.color * wrap * 0.6 * material.diffuseContribution * sfAlb * RECIPROCAL_PI * 2.0;
  }`}
}
#undef RE_Direct
#define RE_Direct RE_Direct_Surface
${o.lite ? '' : `uniform sampler2D sfRefl; uniform mat4 sfReflM; uniform vec4 sfReflK;`}
`;

export function hostPatch(ctx, shared) {
  const refl = { sfRefl: { value: null }, sfReflM: { value: new THREE.Matrix4() }, sfReflK: { value: new THREE.Vector4() } };

  function compile(rec, st, sh) {
    const o = { ...st.o, lamps: ctx.T.lamps || 0 }, s = st.src();
    Object.assign(sh.uniforms, rec.U, st.U, refl);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + s.vpars).replace('#include <project_vertex>', '#include <project_vertex>\n' + s.vmain);
    let fs = sh.fragmentShader;
    const swap = (a, b) => { fs = fs.replace(a, () => b); };
    swap('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + s.fpars + LIGHT(o));
    swap('#include <map_fragment>', `
#ifdef DOUBLE_SIDED
float sfFace = gl_FrontFacing ? 1.0 : -1.0;
#else
float sfFace = 1.0;
#endif
sfEval(isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - vSfW), sfFace);
diffuseColor = vec4(sfAlb, 1.0);
${o.offset ? `{
  vec4 vz = viewMatrix * vec4(mix(vSfW, sfP, 1.0 - smoothstep(sfM[20].y * 0.7, max(sfM[20].y, 0.01), length(vSfW - cameraPosition))), 1.0);
  float cz = sfG[6].x * vz.z + sfG[6].y, cw = sfG[6].z * vz.z + sfG[6].w;
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = min(cz / cw, gl_FragCoord.z);
  #else
  gl_FragDepth = max(cz / cw * 0.5 + 0.5, gl_FragCoord.z);
  #endif
}` : ''}`);
    swap('#include <roughnessmap_fragment>', 'float roughnessFactor = sfRough;');
    swap('#include <metalnessmap_fragment>', 'float metalnessFactor = sfMetal;');
    swap('#include <normal_fragment_maps>', 'nonPerturbedNormal = normalize(mat3(viewMatrix) * sfNg); normal = normalize(mat3(viewMatrix) * sfN);');
    swap('#include <emissivemap_fragment>', 'totalEmissiveRadiance = sfEmit;');
    swap('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularColor *= sfSpec; material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`);
    swap('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\nsfIsSun = UNROLLED_LOOP_INDEX == 0;\nif (sfL[0].w > 0.5) directLight.color *= sfL[1].w;')
      .replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight );\nsfIsSun = true;') + '\nsfIsSun = true;\n');
    swap('#include <lights_fragment_end>', `
if (sfL[0].w > 0.5) {
  vec3 E = max(sfL[0].rgb + sfL[1].rgb * sfN.x + sfL[2].rgb * sfN.y + sfL[3].rgb * sfN.z, 0.0);
  irradiance = E;
  #if defined( RE_IndirectSpecular )
  radiance = radiance * sfL[2].w;
  #endif
  for (int i = 4; i < 8; i += 2) if (sfL[i].w > 0.5) {
    IncidentLight kl; kl.direction = normalize(mat3(viewMatrix) * sfL[i].xyz); kl.color = sfL[i + 1].rgb; kl.visible = true;
    RE_Direct_Surface(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
${o.lite ? '' : `#if defined( RE_IndirectSpecular )
if (sfReflK.x > 0.0 && sfNg.y > 0.8 && abs(vSfW.y - sfReflK.y) < 0.2 && sfRough < 0.7) {
  vec4 rc = sfReflM * vec4(vSfW, 1.0);
  vec2 ruv = rc.xy / rc.w + (sfN.xz - sfNg.xz) * vec2(-0.06, 0.06) * sfReflK.z;
  float k = sfReflK.x * (1.0 - smoothstep(0.35, 0.7, sfRough));
  radiance = mix(radiance, textureLod(sfRefl, ruv, sfRough * 9.0).rgb, k);
}
#endif`}
#include <lights_fragment_end>`);
    swap('#include <aomap_fragment>', `{
  reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(sfAO, material.diffuseContribution);
  float so = computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), sfAO, material.roughness);
  reflectedLight.indirectSpecular *= computeMultiBounceOcclusion(so, material.specularColorBlended);
  ${o.lite ? '' : `if (sfM[16].x > 0.0) {
    float fr = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0);
    reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * fr * sfM[16].x * 1.5;
  }`}
}
#include <aomap_fragment>`);
    if (!o.lite) swap('#include <opaque_fragment>', `if (sfG[0].w > 0.5) outgoingLight = sfG[0].w < 1.5 ? sfDbg : sfG[0].w < 2.5 ? sfAlb : sfG[0].w < 3.5 ? sfN * 0.5 + 0.5 : sfG[0].w < 4.5 ? vec3(sfRough) : sfG[0].w < 5.5 ? vec3(sfHit) : vec3(sfAO);
#include <opaque_fragment>`);
    sh.fragmentShader = fs;
  }

  return {
    make(rec, st, init) {
      const m = new THREE.MeshStandardMaterial(init);
      st.U = { sfL: { value: new Float32Array(32) } };
      m.onBeforeCompile = sh => compile(rec, st, sh);
      m.customProgramCacheKey = () => st.key;
      return m;
    },
    rebuild(rec, st) { st.m.needsUpdate = true; },
    setLight(rec, st, s) {
      const a = st.U.sfL.value; a.fill(0);
      if (!s) return;
      for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) a[i * 4 + c] = s.sh[i * 3 + c];
      a[3] = 1; a[7] = s.sun ?? 1; a[11] = s.spec ?? 1;
      (s.keys || []).slice(0, 2).forEach((k, i) => { a.set([...k.dir, 1, ...k.col, 0], 16 + i * 8); });
    },
    setBake(rec, b) {
      for (const st of rec.states) {
        const m = st.m; m.lightMap = b?.map || null;
        if (m.lightMap) { m.lightMap.channel = b.channel ?? 1; m.lightMapIntensity = b.scale ?? 1; }
        m.needsUpdate = true;
      }
    },
    reflector(d) {
      refl.sfRefl.value = d?.texture || null;
      if (d) { refl.sfReflM.value = d.matrix; refl.sfReflK.value.set(d.strength ?? 1, d.y ?? 0, d.distortion ?? 1, 0); } else refl.sfReflK.value.x = 0;
    },
  };
}
