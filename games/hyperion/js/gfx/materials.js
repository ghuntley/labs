// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
};
export const settings = { detail: true };

// roughness scale, metalness, normal strength
const SURF = {
  marble: [0.5, 0, 0.6], tiles: [0.7, 0, 1], wood: [0.7, 0, 0.8], deck: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1], rust: [1, 0.3, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.9, 0, 1], snow: [0.9, 0, 0.6], mud: [0.7, 0, 1],
};

export function noiseTexture() {
  if (U.uNoise.value) return U.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const chans = [0, 1, 2].map(c => [4, 8, 16, 32, 64].map(n => layer(c === 2 ? n * 2 : n)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    for (let c = 0; c < 3; c++) { let t = 0, a = 0.5, n = 0; for (const l of chans[c]) { t += l(x, y) * a; n += a; a *= 0.55; } d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, ((t / n - 0.5) * 1.8 + 0.5) * 255)); }
    d[(y * N + x) * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uNoise.value = t);
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;';

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = texture2D(normalMap, vNormalMapUv).xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;

export function material(name) {
  if (!cache.has(name)) cache.set(name, make(name).catch(e => { cache.delete(name); throw e; }));
  return cache.get(name);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= .78 + .44*w1;
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

async function make(name) {
  const base = { vertexColors: true };
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1, k = Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    return patch(mat, 'surf', { color: WEATHER });
  }
  switch (name) {
    case 'glow': {
      const mat = new THREE.MeshBasicMaterial({ ...base });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;'); };
      mat.customProgramCacheKey = () => 'glow';
      return mat;
    }
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });
    case 'gloss': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.28, metalness: 0.1 }), 'gloss');
    case 'steel': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.34, metalness: 1 }), 'steel', {
      rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;' });
    case 'chrome': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 1, envMapIntensity: 1.5 }), 'chrome', {
      rough: 'roughnessFactor += texture2D(uNoise, vW.xy*.8+vW.z*.5).r*.18;' });
    case 'crystal': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.15, metalness: 0.3 }), 'crystal', {
      out: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.);
        float veins = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.3)*.02 + vec2(0., uTime*.01)).r;
        outgoingLight = outgoingLight*.6 + diffuseColor.rgb * (.08 + .9*fr + veins*veins*.9); }` });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
      mat.shadowSide = THREE.DoubleSide;
      return patch(mat, 'leaf', {
        uniforms: { uLeafTint: U.uLeafTint },
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        color: 'diffuseColor.rgb *= uLeafTint;',
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (back*.18 + .02); }`,
      });
    }
    case 'cloth2': case 'sail': {
      const map = await tex('tex/cloth.webp');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.9 }), 'sail', {
        vbegin: 'transformed += normal * sin(uTime*2.3 + position.x*.8 + position.y*.6 + position.z*.5) * .04 * uWind;' });
    }
    default: return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', {
      color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
  }
}
