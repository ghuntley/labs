// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPane: { value: new THREE.Color(0.5, 0.6, 0.8) }, uLamp: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
};
export const settings = { detail: true };

// roughness scale, metalness, normal strength, weathering
const SURF = {
  marble: [0.6, 0, 0.5, 0.3], wood: [0.75, 0, 0.7, 0.3], darkwood: [0.6, 0, 0.7, 0.3], floor: [0.7, 0, 0.8, 0.5], metal: [0.8, 0.5, 0.8, 0.4],
  plaster: [1, 0, 0.6, 0.4], smooth: [0.5, 0, 0.5, 0.3], checker: [0.5, 0, 0.6, 0.3], linen: [1, 0, 1, 0.2], velvet: [1, 0, 1, 0.2], carpet: [1, 0, 1, 0.3],
  leather: [0.7, 0, 1, 0.3], fur: [1, 0, 1.4, 0.4], granite: [0.8, 0, 1, 0.6], siding: [0.9, 0, 1, 0.5], cragrock: [1, 0, 1.0, 0.6], blocks: [0.9, 0, 1, 0.6],
};
const DOUBLE = new Set(['linen', 'velvet', 'fur']);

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
  diffuseColor.rgb *= mix(1., (.78 + .44*w1) * (.9 + .2*w2), uWear);
  diffuseColor.rgb *= 1. - uWet*.35;
}`;
export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

function chalkTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#1f2e28'; g.fillRect(0, 0, 1024, 512);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.025)'; g.beginPath(); g.ellipse(r() * 1024, r() * 512, 60 + r() * 120, 20 + r() * 40, r(), 0, 7); g.fill(); }
  g.strokeStyle = g.fillStyle = 'rgba(235,240,230,0.8)'; g.lineWidth = 3; g.font = 'italic 40px Georgia, serif';
  ['E = mc²', 'x² + y² = r²', 't = d / v', '√5 ≈ 2.236', '(a + b)⁴', 'Δs² = Δx² − c²Δt²'].forEach((t, i) => g.fillText(t, 50 + (i % 2) * 300 + r() * 20, 90 + Math.floor(i / 2) * 140 + r() * 20));
  const cube = (x, y, k) => { g.strokeRect(x, y, k, k); g.strokeRect(x + k * 0.4, y - k * 0.4, k, k); for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.beginPath(); g.moveTo(x + i * k, y + j * k); g.lineTo(x + i * k + k * 0.4, y + j * k - k * 0.4); g.stroke(); } };
  cube(740, 200, 170); cube(790, 250, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function unlit(key, frag, uniforms, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vQ;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vQ = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uLamp, uTime, uRain; uniform vec3 uPane; uniform sampler2D uNoise; varying vec3 vW; varying vec2 vQ;').replace('#include <color_fragment>', frag);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

async function make(name) {
  const base = { vertexColors: true };
  noiseTexture();
  if (isTex(name)) {
    const [r, m, n, wear = 1] = SURF[name] || [1, 0, 1, 1];
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? r : Math.min(1, 0.35 + r * 0.6), metalness: m, normalScale: new THREE.Vector2(n, n), side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide });
    mat.color.setScalar(gainFor(name));
    return patch(mat, 'surf', { color: WEATHER, fhead: 'uniform float uWear;', uniforms: { uWear: { value: wear } } });
  }
  if (name.startsWith('scan')) { // scanned objects sharing an atlas
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: false }), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false, repeat: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.color.setScalar(1.15);
    return patch(mat, 'scan', { color: 'diffuseColor.rgb *= 1. - uWet*.35;' });
  }
  switch (name) {
    case 'glow': return unlit('glow', 'diffuseColor.rgb *= vColor.rgb * 3. * uGlow;');
    case 'lamp': return unlit('lamp', 'diffuseColor.rgb *= vColor.rgb * (.3 + 1.5*uLamp) * (.9 + .1*sin((vW.x+vW.z)*400.));');
    case 'pane': return unlit('pane', `{ vec2 q = vQ; vec2 w = vec2(vW.x+vW.z, vW.y);
      float n = texture2D(uNoise, w*.35).r, n2 = texture2D(uNoise, w*1.7).g, n3 = texture2D(uNoise, vec2(w.x*.9, 3.1)).b;
      float hills = (1.-smoothstep(-.02,.02,q.y - (.3 + (n3-.5)*.5)));
      float trees = smoothstep(.52, .6, n*.7 + n2*.35 + (.55-q.y)*.6);
      float cl = texture2D(uNoise, vec2(w.x*.2 + uTime*(.01+uRain*.08), w.y*.5)).g;
      vec3 c = uPane * mix(1.25 - q.y*.5, .55, hills) * (.8+.4*cl);
      c = mix(c, uPane*.16*(.7+.6*n2), trees);
      if (uRain > 0.) { // rain running down the glass
        vec2 g = vec2(w.x*40., w.y*3.); float col = floor(g.x); float h = fract(sin(col*91.7)*4375.5);
        float run = fract(g.y*.5 + uTime*(.6+h) + h*7.); float drop = (1.-smoothstep(0.,.08,abs(fract(g.x)-.5)*.3)) * smoothstep(.0, .05, run) * (1.-smoothstep(.05,.4,run)) * step(.5, h);
        c += uPane*drop*.8 + uPane*.1*step(.93, fract(sin(dot(floor(w*60.), vec2(12.9,78.2)))*43758.5));
      }
      diffuseColor.rgb = c; }`);
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.5 });
    case 'mirror': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.04, metalness: 1, envMapIntensity: 1.4 });
    case 'gloss': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.05 }), 'gloss');
    case 'steel': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.34, metalness: 1 }), 'steel', {
      rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;' });
    case 'globe': { const map = await tex('tex/earth.webp', { clampV: true }); return patch(new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.4 }), 'globe', { color: 'diffuseColor.rgb = mix(diffuseColor.rgb*2.2, vec3(.6,.5,.35), .25);' }); }
    case 'quilt': case 'wallpaper': case 'curtain': case 'rug': {
      const map = await tex(`tex/${name}.webp`, { repeat: name !== 'rug' });
      const o = { ...base, map, roughness: 0.92 };
      if (name === 'curtain') o.side = THREE.DoubleSide;
      if (name === 'rug') Object.assign(o, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      return patch(new THREE.MeshStandardMaterial(o), 'flat' + name);
    }
    case 'chalk': return patch(new THREE.MeshStandardMaterial({ ...base, map: chalkTexture(), roughness: 0.9 }), 'chalk');
    case 'panel': case 'windows': {
      const [map, em] = await Promise.all([tex(`tex/${name}.webp`), tex(`tex/${name}_e.webp`)]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: name === 'panel' ? 2.2 : 1.2, roughness: 0.55, metalness: 0.2 });
      return patch(mat, name, name === 'panel' ? { light: 'totalEmissiveRadiance *= .55 + .6*step(.45, texture2D(uNoise, floor(vW.xy*6.)*.013 + floor(uTime*3.)*.071).r);' } : { uniforms: {}, light: 'totalEmissiveRadiance *= uGlow;' , fhead: 'uniform float uGlow;' });
    }
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 });
      mat.shadowSide = THREE.DoubleSide; mat.color.setScalar(1.25);
      return patch(mat, 'leaf', {
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.1, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        map: `{ vec4 tx = texture2D(map, vMapUv);
          vec2 dx = dFdx(vMapUv*2048.), dy = dFdy(vMapUv*2048.); float lod = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))));
          tx.a *= 1. + lod*.22; // keep distant crowns full
          diffuseColor *= tx; }`,
        color: 'diffuseColor.rgb *= uLeafTint * (.85 + .3*texture2D(uNoise, vW.xz*.05+vW.y*.03).r);',
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          float wrapL = saturate(dot(normal, uSunV)*.5+.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * (back*.22 + .05*wrapL); }`,
      });
    }
    case 'cloth2': {
      const map = await tex('tex/linen.webp');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth2', {
        vbegin: 'transformed += normal * sin(uTime*1.7 + position.x*3. + position.y*2. + position.z*2.) * .025;' });
    }
    default: return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', {
      color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
  }
}
