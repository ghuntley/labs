// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';
import { finish, hasFinish, RELIEF_TIERS, reliefBudget } from './finish.js';
import * as S from './surface.js';
import { provideSurfaces } from '../bridge/sources.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPane: { value: new THREE.Color(0.5, 0.6, 0.8) }, uLamp: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uRelief: { value: new THREE.Vector4(0, 0, 99, 0) }, uPx: { value: 0.001 }, tWear: { value: null }, uWorld: { value: new THREE.Vector4(0.5, 0.3, 0, 0.2) },
  uBounce: { value: new THREE.Vector4(0, 0, 0, 4) }, uBounce2: { value: new THREE.Vector4(0, 0, 0, 0) }, uGroundC: { value: new THREE.Color(0.3, 0.3, 0.3) }, uRimC: { value: new THREE.Color(0, 0, 0) },
};
// tier: index into RELIEF_TIERS. lit: whether surfaces take bounced, scattered and rim light.
export const settings = { detail: true, tier: 3, lit: true };
export function setRelief(tier, dyn = 1) { U.uRelief.value.fromArray(reliefBudget(tier, dyn)); }

export const loadShared = () => (settings.tier ? tex('tex/wear.webp', { srgb: false }).then(t => { U.tWear.value = t; }) : null);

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
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform float uPx; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;\n';

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  const lit = settings.lit;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.alpha ? '' : '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;
        ${o.vproj || ''}`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (lit ? S.BOUNCE_PARS : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', o.roughAll || `vec3 nT = vec3(.5,.5,1.);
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
      .replace('#include <opaque_fragment>', (lit && o.rim !== false ? S.RIM : '') + (o.out || '') + '\n#include <opaque_fragment>');
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', o.metal);
    if (o.begin) f = f.replace('#include <normal_fragment_begin>', o.begin);
    if (o.emit) f = f.replace('#include <emissivemap_fragment>', o.emit);
    if (lit) f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (o.scatter ? '' : '#define OPAQUE_BODY\n') + S.LIGHT_PARS)
      .replace('#include <lights_fragment_begin>', (o.pre || '') + '\n#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + S.BOUNCE);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + (lit ? '+' : '');
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
// Does this surface want the shape of its mesh measured?
export const wantsShape = n => settings.tier > 0 && (hasFinish(n) || !SPECIAL.has(n)) && !n.startsWith('scan');
export const hasRelief = n => { const F = finish(n); return settings.tier > 0 && !F.grain && F.depth > 0 && F.depth >= RELIEF_TIERS[settings.tier].min; };
const SPECIAL = new Set(['glow', 'lamp', 'pane', 'globe', 'chalk', 'leaf']);

export function material(name, cut = false) {
  const k = name + (cut ? '!' : '');
  if (!cache.has(k)) cache.set(k, make(name, cut).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}
provideSurfaces((name, o) => material(name, !!o?.cut));
// Will this surface break its own outline?
export const cuts = n => { const F = finish(n), t = RELIEF_TIERS[settings.tier]; return settings.tier > 0 && F.cut && F.depth >= t.min; };

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= mix(1., (.78 + .44*w1) * (.9 + .2*w2), uWear);
  diffuseColor.rgb *= 1. - uWet*.35;
}`;
export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

const SWAY = 'transformed += normal * sin(uTime*1.7 + position.x*3. + position.y*2. + position.z*2.) * .025;';
const BLINK = 'totalEmissiveRadiance *= .55 + .6*step(.45, texture2D(uNoise, floor(vW.xy*6.)*.013 + floor(uTime*3.)*.071).r);';

function extras(name, o) {
  if (name === 'rug') Object.assign(o, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (name === 'panel' || name === 'windows') Object.assign(o, { emissive: 0xffffff, emissiveIntensity: name === 'panel' ? 2.2 : 1.2 });
  if (name === 'glass') o.envMapIntensity = 1.5;
  if (name === 'mirror') o.envMapIntensity = 1.4;
  return o;
}

// The full surface: relief, imperfections, weather, worn corners and scattered light.
async function rich(name, cut) {
  const F = finish(name), repeat = name !== 'rug';
  const deep = hasRelief(name);
  const lit = name === 'panel' || name === 'windows';
  const [map, nmap, hmap, em] = await Promise.all([
    F.grain ? null : tex(`tex/${F.src}.webp`, { repeat }),
    F.grain ? (settings.tier > 1 ? tex('tex/grain_n.webp', { srgb: false }) : null) : (settings.detail || deep) ? tex(`tex/${F.src}_n.webp`, { srgb: false, repeat }) : null,
    deep ? tex(`tex/${F.src}_h.webp`, { srgb: false, repeat }) : null,
    lit ? tex(`tex/${name}_e.webp`) : null, loadShared()]);
  const o = extras(name, { vertexColors: true, map, normalMap: nmap, roughness: nmap ? F.rough : F.grain ? F.rough * 0.8 : Math.min(1, 0.35 + F.rough * 0.6), metalness: F.metal, normalScale: new THREE.Vector2(F.bump, F.bump), side: F.double ? THREE.DoubleSide : THREE.FrontSide });
  if (em) o.emissiveMap = em;
  const mat = new THREE.MeshStandardMaterial(o);
  mat.color.setScalar(gainFor(name));
  const v4 = a => ({ value: new THREE.Vector4(...a) });
  const carve = deep && cut && F.cut;
  const lean = settings.tier < 2, scatter = F.sss[3] > 0 || F.through > 0;
  const defs = (deep ? '#define RELIEF\n' : '') + (carve ? '#define CUT\n' : '') + (lean ? '#define LEAN\n' : '');
  return patch(mat, `rich${lean ? 'l' : ''}${scatter ? 's' : ''}${deep ? 'r' : ''}${carve ? 'c' : ''}${['cloth2', 'panel', 'windows'].includes(name) ? name : ''}`, {
    uniforms: { tH: { value: hmap }, uSurf: v4([F.depth, F.mean, hmap?.image.width || 512, Math.min(1, 0.35 + F.depth * 25)]), uAge: v4([F.age, F.imp, F.wear, F.bevel]),
      uWorn: v4(F.bare), uScatter: v4(F.sss), uScatter2: { value: new THREE.Vector3(F.through, F.sheen, F.moss) } },
    vhead: S.SHAPE_VPARS, vproj: S.SHAPE_VERT, vbegin: name === 'cloth2' ? SWAY : '',
    fhead: defs + S.SHAPE_FPARS + 'uniform float uGlow;\n',
    map: S.SHAPE_MAP, color: S.SHAPE_COLOR, roughAll: S.SHAPE_ROUGH, metal: S.SHAPE_METAL, begin: S.SHAPE_NORMAL_BEGIN, normal: S.SHAPE_NORMAL,
    emit: '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= textureGrad(emissiveMap, sUv, gx, gy).rgb;\n#endif',
    scatter, pre: S.SHAPE_PRELIGHT, light: S.SHAPE_LIGHT + (name === 'panel' ? BLINK : name === 'windows' ? 'totalEmissiveRadiance *= uGlow;' : ''),
  });
}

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

async function make(name, cut) {
  const base = { vertexColors: true };
  noiseTexture();
  if (wantsShape(name)) return rich(name, cut);
  if (isTex(name)) {
    const F = finish(name);
    const map = await tex(`tex/${name}.webp`);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, roughness: Math.min(1, 0.35 + F.rough * 0.6), metalness: F.metal, side: F.double ? THREE.DoubleSide : THREE.FrontSide });
    mat.color.setScalar(gainFor(name));
    return patch(mat, 'surf', { color: WEATHER, fhead: 'uniform float uWear;', uniforms: { uWear: { value: F.age } } });
  }
  if (name.startsWith('scan')) { // scanned objects sharing an atlas
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: false }), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false, repeat: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.color.setScalar(1.15);
    if (!settings.tier) return patch(mat, 'scan', { color: 'diffuseColor.rgb *= 1. - uWet*.35;' });
    await loadShared();
    // scanned things keep their own photographed wear; add the marks of handling and a little age
    return patch(mat, 'scan+', { fhead: 'uniform sampler2D tWear; uniform vec4 uWorld;',
      color: `vec3 sN = normalize(vNormal); vec3 wN = inverseTransformDirection(sN, viewMatrix);
        vec2 wq = abs(wN.y) > .7 ? vW.xz : abs(wN.x) > abs(wN.z) ? vW.zy : vW.xy;
        vec3 sImp = texture2D(tWear, wq*1.3).rgb; float w1 = texture2D(uNoise, vW.xz*.31+vW.y*.23).r;
        float sDust = uWorld.w * smoothstep(.6,.95,wN.y) * (.4+.6*sImp.r);
        diffuseColor.rgb *= (.9+.2*w1) * (1.-uWet*.35) * (1.-(1.-vAO)*.3*uWorld.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32,.3,.27), sDust*.3);`,
      rough: 'roughnessFactor = clamp(roughnessFactor + ((sImp.r-.5)*.22 + sImp.g*.12) + sDust*.2, .05, 1.);' });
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
      return patch(mat, name, name === 'panel' ? { light: BLINK } : { uniforms: {}, light: 'totalEmissiveRadiance *= uGlow;' , fhead: 'uniform float uGlow;' });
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
        rim: false, scatter: true,
        pre: 'gScatter = vec3(1., 1.1, .55); gWrap = .6; gThrough = 1.6; gScatterN = normal;',
        light: settings.lit ? `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * back*.08; }` : `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          float wrapL = saturate(dot(normal, uSunV)*.5+.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * (back*.22 + .05*wrapL); }`,
      });
    }
    case 'cloth2': {
      const map = await tex('tex/linen.webp');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth2', {
        vbegin: SWAY });
    }
    default: return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', {
      color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
  }
}
