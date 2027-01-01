// The shared surface shader: one patched standard material draws nearly
// everything, reading colour, roughness, metal, glow and texture per vertex.
import * as THREE from 'three';
import { LAYERS } from './texgen.js';

export const G = {
  uTime: { value: 0 },
  uTex: { value: null },
  uNoise: { value: null },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.8) },
  uFogCol: { value: new THREE.Color(0.7, 0.8, 0.9) },
  uFogSun: { value: new THREE.Color(1, 0.8, 0.6) },
  uFog: { value: new THREE.Vector4(0.004, 60, 0.02, 0.85) }, // density, start, height falloff, max
  uSkyCol: { value: new THREE.Color(0.4, 0.6, 1) },
  uGndCol: { value: new THREE.Color(0.5, 0.4, 0.3) },
  uWind: { value: 1 },
  uGlow: { value: 1 },
  uCaustic: { value: 1 },
};

export const FOG_GLSL = /* glsl */`
uniform vec3 uSunDir, uSunCol, uFogCol, uFogSun; uniform vec4 uFog;
vec3 fogTint(vec3 rd){ float s = max(dot(rd, uSunDir), 0.0); return mix(uFogCol, uFogSun, pow(s, 6.0) * 0.75); }
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 rd = d / max(L, 1e-4);
  float f = 1.0 - exp(-max(L - uFog.y, 0.0) * uFog.x);
  f *= mix(1.0, 0.55, clamp(wp.y * uFog.z, 0.0, 1.0));
  return mix(c, fogTint(rd), min(f, uFog.w));
}`;

export function initTextures(all, N, noise, NN, aniso = 4) {
  const t = new THREE.DataArrayTexture(all, N, N, LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  G.uTex.value = t;
  const n = new THREE.DataTexture(noise, NN, NN, THREE.RGBAFormat);
  n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true;
  G.uNoise.value = n;
}

const VERT_PARS = /* glsl */`
attribute vec4 surf; attribute vec2 ext;
varying vec4 vSurf; varying vec2 vTex; varying vec3 vWp; varying float vFlag;
uniform float uTime, uWind;
`;
const SWAY = /* glsl */`
#ifdef USE_SWAY
{ float sw = ext.x * uWind;
  if (sw > 0.0) {
    vec4 w0 = modelMatrix * vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    w0 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
    #endif
    float ph = w0.x * 0.21 + w0.z * 0.17;
    float g = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25 + sin(uTime * 6.1 + w0.y * 2.0 + ph * 3.0) * 0.08;
    transformed.x += g * sw; transformed.z += g * sw * 0.6; transformed.y += sin(uTime * 3.7 + ph * 2.3) * sw * 0.25;
  } }
#endif
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform sampler2D uNoise;
uniform float uTime, uGlow, uCaustic, uFlash, uRim, uDissolve, uGold, uTexK;
uniform vec3 uFlashCol, uRimCol, uTint, uSkyCol, uGndCol;
varying vec4 vSurf; varying vec2 vTex; varying vec3 vWp; varying float vFlag;
${FOG_GLSL}
vec3 bumpN(vec3 N, vec3 p, vec2 uv, vec2 t){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 a = cross(dp2, N), b = cross(N, dp1);
  vec3 T = a * du1.x + b * du2.x, B = a * du1.y + b * du2.y;
  float m = max(dot(T, T), dot(B, B)); if (m < 1e-20) return N;
  float s = inversesqrt(m);
  return normalize(N + (T * t.x + B * t.y) * s);
}
`;

let shared = null, lite = false;
// Cheaper shading, and the same tone curve the post chain uses, for the direct path.
export function useLite() {
  lite = true;
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 x ) {
    x = max(x, 0.0) * toneMappingExposure * 1.55;
    x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
    x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
    x = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0);
    return max(mix(vec3(dot(x, vec3(0.2126, 0.7152, 0.0722))), x, 1.18), 0.0); }`);
}
export function surface(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: o.side ?? THREE.FrontSide });
  const U = {
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uRim: { value: o.rim ?? 0 }, uRimCol: { value: new THREE.Color(o.rimCol ?? 0xfff0dd) },
    uTint: { value: new THREE.Color(1, 1, 1) }, uDissolve: { value: 0 }, uGold: { value: 0 }, uTexK: { value: o.texK ?? 1 },
  };
  m.userData.u = U;
  const key = `surf${o.sway ? 's' : ''}${o.char ? 'c' : ''}${o.world ? 'w' : ''}${o.lite ? 'l' : ''}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, U);
    const defs = (o.sway ? '#define USE_SWAY\n' : '') + (o.char ? '#define CHAR\n' : '') + (o.world ? '#define WORLD\n' : '') + (o.lite || lite ? '#define LITE\n' : '');
    sh.vertexShader = defs + VERT_PARS + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}\nvSurf = surf; vTex = uv; vFlag = ext.y;`)
      .replace('#include <fog_vertex>', `{ vec4 wq = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
        #endif
        vWp = (modelMatrix * wq).xyz; }`);
    sh.fragmentShader = defs + FRAG_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec4 tx = texture(uTex, vec3(vTex, floor(vSurf.w + 0.5)));
        float alb = (tx.r - 0.5) * 2.3 * uTexK;
        diffuseColor.rgb *= uTint * max(0.0, 1.0 + alb * 0.75);
        #ifdef CHAR
        if (uDissolve > 0.0) { float dn = texture2D(uNoise, vWp.xy * 0.9 + vWp.z * 0.37).g; if (dn < uDissolve) discard; }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.68, 0.18) * (0.55 + dot(diffuseColor.rgb, vec3(0.33)) * 1.2), uGold);
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vSurf.x + (0.5 - tx.a) * 0.25 * uTexK, 0.08, 1.0);
        #ifdef CHAR
        roughnessFactor = mix(roughnessFactor, 0.28, uGold);
        #endif`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vSurf.y;
        #ifdef CHAR
        metalnessFactor = mix(metalnessFactor, 0.85, uGold);
        #endif`)
      .replace('#include <normal_fragment_maps>', `
        #ifndef LITE
        normal = bumpN(normal, -vViewPosition, vTex, (tx.gb - 0.5) * 2.0 * uTexK * 0.9);
        #endif`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * (vFlag > 1.5 ? uGlow : 1.0);`)
      .replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        { float cav = mix(1.0, 0.72 + 0.28 * tx.a + 0.14, 0.6 * uTexK); reflectedLight.indirectDiffuse *= cav; }
        vec3 wN = inverseTransformDirection(normal, viewMatrix);
        vec3 wV = normalize(cameraPosition - vWp);
        if (vFlag > 0.5 && vFlag < 1.5) {
          // light bleeding through leaves
          float bl = pow(max(dot(-wV, uSunDir), 0.0), 3.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (0.10 + bl * 0.45);
        }
        #ifdef WORLD
        if (vWp.y < 0.0) {
          vec2 cu = vWp.xz * 0.35;
          float c1 = texture2D(uNoise, cu + uTime * 0.03).b, c2 = texture2D(uNoise, cu * 1.3 - uTime * 0.025 + 0.4).b;
          float cs = min(c1, c2) * 2.5 + (c1 + c2) * 0.25;
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * cs * uCaustic * smoothstep(0.0, -0.6, vWp.y) * smoothstep(-9.0, -2.0, vWp.y);
        }
        #endif
        #ifdef CHAR
        { float fr = pow(1.0 - max(dot(wN, wV), 0.0), 3.0);
          totalEmissiveRadiance += uRimCol * fr * uRim * (0.35 + 0.65 * smoothstep(-0.3, 0.6, wN.y));
          totalEmissiveRadiance += uFlashCol * uFlash * (0.12 + fr * 1.6) + diffuseColor.rgb * uFlashCol * uFlash * 0.9; }
        #endif
      `)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWp);`);
  };
  return m;
}
export const worldMat = () => shared || (shared = surface({ sway: true, world: true }));

let depth = null;
export function swayDepth() {
  if (depth) return depth;
  depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => {
    sh.uniforms.uTime = G.uTime; sh.uniforms.uWind = G.uWind;
    sh.vertexShader = '#define USE_SWAY\nattribute vec2 ext; uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY);
  };
  return depth;
}
