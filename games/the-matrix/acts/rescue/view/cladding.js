// Procedural building skins lit by the renderer. A skin is a MeshStandardMaterial whose shader
// extension works out albedo, roughness, metalness, reflectance and normals per pixel; the
// renderer's own lights, shadows and reflections then shade it.
import { THREE, extend } from './kit.js';

const DIR = 'getDirectionalLightInfo( directionalLight, directLight );';

// What a skin's `void rsSkin()` fills in.
const STATE = /* glsl */`
vec3 rsW;            // world position
vec3 rsN;            // geometric normal, world space
vec3 rsV;            // toward the eye
float rsDist;
vec3 rsAlb = vec3(0.5);
float rsRough = 0.8, rsMetal = 0.0;
vec3 rsF0 = vec3(0.04);   // reflectance head-on of the non-metal share
vec3 rsNw;           // shading normal, world space
float rsAO = 1.0;    // occlusion of indirect light
float rsSun = 1.0;   // share of sunlight reaching this point
float rsAmb = 1.0;   // scale on ambient light
float rsLamp = 1.0;  // scale on lamp light
vec3 rsEmit = vec3(0.0);
vec3 rsBounce = vec3(0.0);   // extra bounce irradiance from sunlit neighbours
vec3 rsEnv = vec3(0.0);   // radiance of the surroundings seen from here
float rsEnvK = 0.0;       // how far that replaces the renderer's probe
vec3 rsSunC, rsAmbC, rsGndC;   // radiance of a white surface under sun, open sky and ground light
`;

// o: {key, uniforms, vpars, vmain, fpars, maps:[c,n,o], side, name, defines}
// fpars must define `void rsSkin()` and `vec3 rsHaze(vec3 c)`.
export function cladding(o) {
  const [c, n, r] = o.maps || [];
  const m = new THREE.MeshStandardMaterial({ map: c || null, normalMap: n || null, roughnessMap: r || null, roughness: 1, metalness: 1, side: o.side ?? THREE.FrontSide, fog: false });
  m.name = o.name || o.key;
  m.userData.finish = false;   // weathering is part of the skin itself
  const defs = Object.entries(o.defines || {}).map(([k, v]) => `#define ${k} ${v}\n`).join('');
  const sun = THREE.ShaderChunk.lights_fragment_begin.replace(DIR, `${DIR}\n directLight.color *= rsSun;\n`)
    .replace('vec3 sunD = reflectedLight.directDiffuse, sunS = reflectedLight.directSpecular;', 'vec3 sunD = reflectedLight.directDiffuse, sunS = reflectedLight.directSpecular;\nif (rsLamp <= 0.0) nl4 = 0;')
    .replace('if (att <= 0.0) continue;', 'att *= rsLamp;\nif (att <= 0.0) continue;');
  const fn = sh => {
    Object.assign(sh.uniforms, o.uniforms);
    sh.vertexShader = defs + sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 rsVW; varying vec3 rsVN;\n${o.vpars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vnormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vmain || ''}\nrsVW = (modelMatrix * vec4(transformed, 1.0)).xyz; rsVN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec3 rsVW; varying vec3 rsVN;\n${STATE}\n${o.fpars}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        rsW = rsVW; rsN = normalize(rsVN); rsV = cameraPosition - rsW; rsDist = length(rsV); rsV /= max(rsDist, 1e-4);
        #ifdef DOUBLE_SIDED
        if (!gl_FrontFacing) rsN = -rsN;
        #endif
        rsNw = rsN;
        #if defined(MX) && defined(STANDARD) && !defined(RS_OWNLIGHT)
        rsSunC = MX_SUNC.rgb * RECIPROCAL_PI; rsAmbC = MX_AMB0.rgb * RECIPROCAL_PI; rsGndC = MX_AMB1.rgb * RECIPROCAL_PI;
        #else
        rsSunC = uSunC; rsAmbC = uAmbC; rsGndC = uGndC;
        #endif
        rsSkin();
        diffuseColor.rgb = rsAlb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rsRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rsMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(rsNw, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rsEmit;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(rsF0, diffuseColor.rgb, metalnessFactor);')
      .replace('#include <lights_fragment_begin>', sun)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined(MX_GEO) && !defined(MX_LITE)
        {
          // Beyond the bounce-light volume, fall back to open sky.
          vec3 hemi = mix(MX_AMB1.rgb, MX_AMB0.rgb, mxWorldN.y * 0.5 + 0.5);
          if (MX_GI1.w > 0.5) {
            vec3 gu = (mxWorldPos - MX_GI0.xyz) * MX_GI1.xyz, ge = min(gu, 1.0 - gu) / max(MX_GI1.xyz, vec3(1e-4));
            iblIrradiance = mix(hemi, iblIrradiance, smoothstep(0.0, 6.0, min(min(ge.x, ge.y), ge.z)));
          }
          iblIrradiance = iblIrradiance * rsAmb + rsBounce;
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
          radiance = mix(radiance, rsEnv, rsEnvK);
          #else
          radiance = rsEnv;
          #endif
        }
        #elif defined(MX_GEO)
        reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse * rsAmb + rsBounce * RECIPROCAL_PI * material.diffuseColor) * rsAO;
        reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rsEnv * (material.specularColor + (1.0 - material.specularColor) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0) * (1.0 - material.roughness)), rsEnvK) * rsAO;
        #else
        iblIrradiance = iblIrradiance * rsAmb + rsBounce; radiance = mix(radiance, rsEnv, max(rsEnvK, radiance == vec3(0.0) ? 1.0 : 0.0));
        #endif`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= rsAO;
        #ifndef MX_LITE
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), rsAO, material.roughness);
        #endif`)
      .replace('#include <opaque_fragment>', 'outgoingLight = rsHaze(outgoingLight);\n#include <opaque_fragment>');
  };
  return extend(m, o.key + defs, fn);
}
