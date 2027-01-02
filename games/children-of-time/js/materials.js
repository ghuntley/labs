// Shared PBR materials for the Blender-built props and sets.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { pack, tex } from './assets.js';
import { shade, prepare, budget, G } from './shade.js';

export const U = { time: { value: 0 }, wind: { value: 1 } };
const T = {};
const PBR = ['hull', 'hullw', 'deck', 'plate', 'paint', 'cloth', 'bark', 'bark2', 'soil', 'rock', 'ground', 'litter', 'moss', 'mud', 'grass', 'cliff'];
let lowQ = false;
const PLANTS = new Set(['s_fern', 's_plant', 's_broadleaf']);
// Mean roughness stored in each map, so a material can ask for the roughness it wants.
const MEAN = { silk: 0.48, weave: 0.54, membrane: 0.47, foliage: 0.69, brushed: 0.55, grain: 0.56, mud: 0.92, moss: 0.92, bark: 0.94, bark2: 0.9, soil: 0.9, grass: 0.9, cliff: 0.9 };

// How each surface takes relief, wear and light. depth is a share of one texture tile; bend caps it as a share of the radius.
const HARD = { geo: true, clip: true, imp: 1, age: 1, wear: 0.7, metalWear: 1, rim: 0.12, max: 4, bend: 0.06, cavity: 0.3, centre: 0.3 };
const WILD = { geo: true, clip: true, imp: 0.6, age: 0.6, rim: 0.15, max: 3, bend: 0.13, inflate: 0.5, cavity: 0.45 };
const LOOK = {
  hull: { ...HARD, depth: 0.012 }, hullw: { ...HARD, depth: 0.01, age: 0.7 }, deck: { ...HARD, depth: 0.01, wear: 0.6, rim: 0, imp: 0.6, age: 0.6, cavity: 0.2 },
  plate: { ...HARD, depth: 0.016 }, paint: { ...HARD, minor: true, depth: 0.006, wear: 0.9 },
  cloth: { minor: true, geo: true, depth: 0.012, max: 0.02, imp: 0.4, age: 0.8, rim: 0.3, sss: [1, 0.8, 0.6, 0.5], through: 0.4 },
  bark: { ...WILD, depth: 0.1 }, bark2: { ...WILD, depth: 0.06 }, soil: { ...WILD, depth: 0.05, bend: 0.1 }, rock: { ...WILD, depth: 0.06 }, cliff: { ...WILD, depth: 0.06 },
  ground: { ...WILD, depth: 0.035 }, litter: { ...WILD, depth: 0.03 }, moss: { ...WILD, depth: 0.035 }, mud: { ...WILD, depth: 0.04 }, grass: { ...WILD, depth: 0.03 },
  weave: { ...WILD, depth: 0.008, imp: 0.5, age: 0.25, sss: [1, 0.92, 0.8, 0.3], through: 0.3, cavity: 0.25 },
  membrane: { geo: true, clip: true, depth: 0.02, max: 2, bend: 0.06, inflate: 0.4, imp: 0.6, age: 0.4, rim: 0.35, sss: [1, 0.6, 0.4, 0.9], through: 0.7, cavity: 0.25 },
  grain: { minor: true, geo: true, depth: 0.015, max: 0.3, bend: 0.06, imp: 0.5, age: 0.4, rim: 0.25, sss: [1, 0.55, 0.4, 0.7], through: 0.5, cavity: 0.2 },
  brushed: { geo: true, imp: 1, age: 0.8, wear: 0.5, metalWear: 1, rim: 0.12 },
  silk: { rim: 0.5, sss: [1, 0.9, 0.75, 1], through: 1.2 },
  foliage: { rim: 0, sss: [0.75, 1, 0.3, 0.9], through: 1.1 }, // an edge light would flood whole leaf cards
  s_rocks: { minor: true, over: ['rock', 0.7], geo: true, clip: true, depth: 0.006, max: 0.1, bend: 0.1, inflate: 0.5, atlas: 1, imp: 0.4, age: 0.7, rim: 0.15, cavity: 0.35 },
  s_stump: { minor: true, over: ['bark2', 1.2], geo: true, clip: true, depth: 0.012, max: 0.06, bend: 0.1, inflate: 0.5, atlas: 1, imp: 0.4, age: 0.6, rim: 0.15, cavity: 0.35 },
  s_log: { minor: true, over: ['bark2', 1.2], geo: true, clip: true, depth: 0.012, max: 0.06, bend: 0.1, inflate: 0.5, atlas: 1, imp: 0.4, age: 0.6, rim: 0.15, cavity: 0.35 },
  s_crate: { imp: 0.5, age: 0.6, rim: 0.15 }, s_drum: { imp: 0.5, age: 0.6, rim: 0.15 }, s_cabinet: { imp: 0.5, age: 0.6, rim: 0.15 }, s_twigs: { imp: 0.3, age: 0.4, rim: 0.1 },
};
export const lookOf = n => LOOK[n];
// Up close a finer, turned copy of the same surface keeps a broad floor crisp.
const finer = (k = 3.7) => (budget.level >= 3 ? { key: 'finer',
  map: `vec4 sampledDiffuseColor = textureGrad(map, sUv, sDx, sDy); diffuseColor *= sampledDiffuseColor;
    float fk = 1.0 - smoothstep(4.0, 14.0, -sP.z); vec2 wf = sUv.yx * ${k} + 0.37, fx = sDx.yx * ${k}, fy = sDy.yx * ${k};
    if (fk > 0.0) { float cf = textureGrad(map, wf, fx, fy).g, cm = textureLod(map, wf, 6.0).g; diffuseColor.rgb *= mix(1.0, clamp(1.0 + (cf / max(cm, 0.02) - 1.0) * 1.6, 0.7, 1.3), fk); }`,
  normal: `vec3 mapN = textureGrad(normalMap, sUv, sDx, sDy).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
    if (fk > 0.0) mapN.xy += ((textureGrad(normalMap, wf, fx, fy).xy * 2.0 - 1.0) * normalScale).yx * fk;
    normal = normalize(tbn * mapN);` } : undefined);
// A broad floor: relief of a fixed depth that fades with distance.
export const floor = (world, o = {}) => ({ geo: false, clip: false, world, anchored: false, rim: 0, graze: 0.16, centre: 0.5, hooks: finer(), ...o });
// Scanned models blur up close, so a finer grain of the same stuff is laid over them from three sides.
function grainOver(src, k) {
  if (!T[src + '_n'] || budget.level < 3) return undefined;
  return { key: 'over' + k, uniforms: { tOver: { value: T[src + '_n'] }, tOverH: { value: T[src + '_h'] } }, fpars: 'uniform sampler2D tOver, tOverH;',
    surf: `vec3 oN = (vec4(sGeoN, 0.0) * viewMatrix).xyz, oW = pow(abs(oN), vec3(4.0)); oW /= oW.x + oW.y + oW.z;
      vec3 oP = vSW * ${k.toFixed(2)}; float oK = 1.0 - smoothstep(6.0, 18.0, -sP.z);
      float oH = texture2D(tOverH, oP.zy).r * oW.x + texture2D(tOverH, oP.xz).r * oW.y + texture2D(tOverH, oP.xy).r * oW.z;
      diffuseColor.rgb *= mix(1.0, 0.7 + 0.55 * oH, oK);`,
    normal: `vec3 mapN = textureGrad(normalMap, sUv, sDx, sDy).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);
      vec2 ox = texture2D(tOver, oP.zy).xy * 2.0 - 1.0, oy = texture2D(tOver, oP.xz).xy * 2.0 - 1.0, oz = texture2D(tOver, oP.xy).xy * 2.0 - 1.0;
      vec3 od = vec3(0.0, -ox.y, ox.x) * oW.x + vec3(oy.x, 0.0, -oy.y) * oW.y + vec3(oz.x, -oz.y, 0.0) * oW.z;
      normal = normalize(normal + (viewMatrix * vec4(od, 0.0)).xyz * 0.8 * oK);` };
}
const dress = (m, n, o) => { const L = LOOK[n]; if (!L || o === false) return m; return shade(m, { ...L, height: T[n + '_h'], hooks: L.over ? grainOver(...L.over) : undefined, ...o }); };
// Textures load top row first, so the green channel of an OpenGL normal map points against v.
const flipN = (m, k = 1) => { m.normalScale.set(k, -k); return m; };

export async function loadMaterials(names, low = false) {
  lowQ = low;
  const jobs = [];
  const need = (n, o) => { if (!T[n]) jobs.push(tex(n, o).then(t => { T[n] = t; })); };
  if (!low && budget.level >= 2 && !G.sWearTex.value) jobs.push(tex('wear').then(t => { G.sWearTex.value = t; }));
  for (const n of names) {
    if (!low && budget.steps && LOOK[n]?.depth && !(LOOK[n].minor && budget.level < 3)) need(n + '_h', { repeat: !LOOK[n].atlas });
    if (PBR.includes(n)) { need(n, { srgb: true }); if (!low) { need(n + '_n'); need(n + '_r'); } }
    else if (n === 'silk' || n === 'membrane' || n === 'weave' || n.startsWith('s_')) { need(n, { srgb: true }); if (!low) { need(n + '_n'); need(n + '_r'); } }
    else if (n === 'brushed' || n === 'grain') { if (!low) { need(n + '_n'); need(n + '_r'); } }
    else if (n === 'web') need('web', { srgb: true, repeat: false });
    else if (n === 'foliage') { need('foliage', { srgb: true, repeat: false }); if (!low) { need('foliage_n', { repeat: false }); need('foliage_r', { repeat: false }); } }
    else need(n);
  }
  await Promise.all(jobs);
}
export const T_ = T;
const TEXFOR = { leaf: 'foliage', wood: 'bark2', panel: 'hull', vane: 'membrane', metal: 'brushed', copper: 'brushed', dark: 'grain', flesh: 'grain' };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function screenTex(kind = 'ui') {
  const key = 'scr_' + kind; if (T[key]) return T[key];
  T[key] = canvasTex(kind === 'ui' ? 256 : 1024, kind === 'ui' ? 160 : 384, (g, w, h) => {
    g.fillStyle = '#02080c'; g.fillRect(0, 0, w, h);
    const col = kind === 'alarm' ? '255,90,60' : kind === 'face' ? '150,200,255' : '90,200,230';
    g.strokeStyle = `rgba(${col},0.25)`; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    if (kind === 'planet' || kind === 'grey' || kind === 'moon') {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
      const cx = w / 2, cy = h * 0.55, r = h * 0.4;
      const c = kind === 'planet' ? ['#7fc48a', '#1f6a48', '#06201c'] : kind === 'grey' ? ['#b8b8b4', '#6a6a68', '#151515'] : ['#cfe0f0', '#6a86a8', '#101828'];
      let gr = g.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.25); gr.addColorStop(0, c[0] + '88'); gr.addColorStop(1, c[0] + '00'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      gr = g.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r); gr.addColorStop(0, c[0]); gr.addColorStop(0.6, c[1]); gr.addColorStop(1, c[2]);
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.save(); g.clip();
      for (let i = 0; i < 90; i++) { g.fillStyle = i % 3 ? 'rgba(10,50,20,0.25)' : 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(cx + (rnd() - 0.5) * 2 * r, cy + (rnd() - 0.5) * 2 * r, rnd() * r * 0.4 + 5, rnd() * r * 0.12 + 3, rnd(), 0, 7); g.fill(); }
      gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); gr.addColorStop(0.4, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.95)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore();
      g.strokeStyle = `rgba(${col},0.6)`; g.strokeRect(8, 8, w - 16, h - 16);
      for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${col},0.7)`; g.fillRect(24, 30 + i * 16, 30 + rnd() * 120, 5); g.fillRect(w - 180, 30 + i * 16, 30 + rnd() * 120, 5); }
      return;
    }
    if (kind === 'face') { // a gaunt, scan-lined likeness
      const cx = w / 2, cy = h / 2;
      for (let y = 40; y < h - 30; y += 5) {
        const v = (y - cy) / 150, half = 95 * Math.sqrt(Math.max(0, 1 - v * v)) * (v > 0 ? 1 - v * 0.35 : 1) + (v > 0.9 ? 0 : 0);
        for (let x = -half; x < half; x += 6) {
          const u = x / 95, eye = Math.hypot((Math.abs(u) - 0.4) * 1.2, (v + 0.12) * 3), mouth = Math.hypot(u * 1.3, (v - 0.55) * 7), nose = Math.abs(u) < 0.08 && v > -0.1 && v < 0.25;
          let l = 0.75 - Math.abs(u) * 0.5 - (eye < 0.16 ? 0.7 : 0) - (mouth < 0.4 ? 0.6 : 0) + (nose ? 0.3 : 0) + (rnd() - 0.5) * 0.25;
          if (l > 0.05) { g.fillStyle = `rgba(${col},${l})`; g.fillRect(cx + x + (rnd() < 0.02 ? 12 : 0), y, 5, 3); }
        }
      }
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${col},${0.3 + rnd() * 0.5})`; g.fillRect(i % 2 ? 40 : w - 260, 40 + (i >> 1) * 15, 40 + rnd() * 180, 5); }
      return;
    }
    g.strokeStyle = `rgba(${col},0.9)`; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = h * 0.6 + Math.sin(x * 0.05) * h * 0.12 * Math.sin(x * 0.011) + (rnd() - 0.5) * h * 0.08; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < (w > 300 ? 60 : 14); i++) { g.fillStyle = `rgba(${col},${0.3 + rnd() * 0.6})`; g.fillRect(rnd() * w * 0.9, rnd() * h * 0.4, 8 + rnd() * w * 0.12, h * 0.02 + 2); }
    if (w > 300) for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(w * 0.75, h * 0.5, i * 34, 0, 7); g.stroke(); }
    for (let i = 0; i < 16; i++) { const bh = rnd() * h * 0.2; g.fillStyle = `rgba(${col},0.5)`; g.fillRect(10 + i * (w / 40), h - 8 - bh, w / 60, bh); }
  });
  return T[key];
}

export function sway(m, amt, key) {
  const vbegin = `vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp0 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float ph = wp0.x * 0.35 + wp0.z * 0.27 + wp0.y * 0.2;
        transformed += vec3(sin(uTime * 1.3 + ph), sin(uTime * 1.7 + ph * 1.3) * 0.4, cos(uTime * 1.1 + ph)) * ${amt.toFixed(3)} * uWind * clamp(position.y * 0.3 + 0.3, 0.0, 1.0);`;
  const nbegin = key === 'leaf' ? 'normal = normalize(vNormal);\n#ifdef USE_NORMALMAP_TANGENTSPACE\ntbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv);\n#endif' : '';
  const emit = key === 'leaf' ? 'totalEmissiveRadiance += diffuseColor.rgb * 0.08;' : '';
  const uniforms = { uTime: U.time, uWind: U.wind }, vpars = 'uniform float uTime; uniform float uWind;';
  if (budget.level) return shade(m, { ...(key === 'silk' ? LOOK.silk : LOOK.foliage), hooks: { key: 'sway' + key + amt, uniforms, vpars, vbegin, nbegin, emit } });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vpars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vbegin);
    if (key === 'leaf') sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + nbegin)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emit);
  };
  m.customProgramCacheKey = () => 'sway' + key + amt;
  return m;
}

function pbr(n, { metal = 0, rough = 0.8, look, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T[n], vertexColors: true, roughness: 1, metalness: 0, ...o });
  if (T[n + '_n']) { m.normalMap = T[n + '_n']; flipN(m); }
  if (T[n + '_r']) { m.roughnessMap = T[n + '_r']; m.aoMap = T[n + '_r']; m.aoMapIntensity = 0.8; if (metal) { m.metalnessMap = T[n + '_r']; m.metalness = metal; } }
  else m.roughness = rough;
  return dress(m, n, look);
}
// A PBR surface whose roughness varies around `roughness`. The lightest tier keeps the constant.
export function surface(n, { roughness = 0.8, metalness = 0, bump = 1, physical = false, look, ...o } = {}) {
  const m = new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: T[n] ?? null, roughness, metalness, ...o });
  if (T[n + '_n']) { m.normalMap = T[n + '_n']; flipN(m, bump); }
  const r = T[n + '_r'];
  if (r) { m.roughnessMap = m.aoMap = r; m.aoMapIntensity = 0.6; m.roughness = roughness / (MEAN[n] ?? 1); if (metalness && (n === 'brushed' || n === 'membrane')) m.metalnessMap = r; }
  return n === 'foliage' ? m : dress(m, n, look);
}
// Lamps and displays: a glossy PBR face that emits its own light.
export function lamp(r, g, b, o = {}) {
  const k = lowQ ? Math.min(1, 1.1 / Math.max(r, g, b)) : 1;
  return new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.45, emissive: new THREE.Color(r * k, g * k, b * k), ...o });
}
const glow = lamp;

export function material(name, pal = {}, look) {
  const m = make(name, pal, look); m.name = name; return m;
}
function make(name, pal, look) {
  const G = pal.glow ?? [[3, 3.2, 3.6], [0.5, 2.2, 2.6], [3.5, 1.2, 0.3]];
  if (name.startsWith('s_')) {
    const r = T[name + '_r'], maps = r ? { normalMap: T[name + '_n'], roughnessMap: r, aoMap: r, aoMapIntensity: 0.7, metalnessMap: r, metalness: 1, roughness: 1 } : {};
    if (PLANTS.has(name)) return sway(flipN(new THREE.MeshStandardMaterial({ map: T[name], alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, color: pal.leaf ?? 0xffffff, ...maps, ...(r ? { roughness: 0.85 } : {}) })), 0.03, 'plant');
    return dress(flipN(new THREE.MeshStandardMaterial({ map: T[name], roughness: 0.85, color: pal.scan ?? 0xffffff, ...maps })), name);
  }
  switch (name) {
    case 'hull': return pbr('hull', { metal: 0.6, rough: 0.6, look });
    case 'hullw': return pbr('hullw', { metal: 0.4, rough: 0.4 });
    case 'deck': return pbr('deck', { metal: 0.7, rough: 0.5 });
    case 'plate': return pbr('plate', { metal: 0.7, rough: 0.5, look });
    case 'paint': return pbr('paint', { rough: 0.5 });
    case 'cloth': return pbr('cloth', { side: THREE.DoubleSide });
    case 'bark': case 'bark2': case 'soil': case 'rock': return pbr(name, { look });
    case 'wood': return pbr('bark2', { color: 0xd8b890, look: { depth: 0.03, wear: 0.6, inflate: 0.3 } });
    case 'panel': return pbr('hull', { metal: 0.8, metalness: 0.6, roughness: 0.5, look: { depth: 0.006 } });
    case 'metal': return surface('brushed', { vertexColors: true, color: 0x9a9a9a, metalness: 0.85, roughness: 0.4, bump: 0.5, side: THREE.DoubleSide, look: { seams: 1.2 } });
    case 'copper': return surface('brushed', { color: 0xc87533, metalness: 1, roughness: 0.3, bump: 0.5 });
    case 'dark': return surface('grain', { vertexColors: true, roughness: 0.9, look: { sss: null, rim: 0.1 } });
    case 'glow': return glow(...G[0]);
    case 'glow2': return glow(...G[1]);
    case 'glow3': return glow(...G[2]);
    case 'glass': return new THREE.MeshStandardMaterial({ color: 0x8aa0b0, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    case 'crystal': return new THREE.MeshStandardMaterial({ color: 0xcfe8ff, emissive: new THREE.Color(0.35, 0.7, 1.2), metalness: 0.3, roughness: 0.1, flatShading: true });
    case 'screen': return lamp(1.3, 1.3, 1.3, { emissiveMap: screenTex('ui'), roughness: 0.35, side: THREE.DoubleSide });
    case 'bigscreen': return lamp(1.2, 1.2, 1.2, { emissiveMap: screenTex(pal.screen ?? 'data'), roughness: 0.4, side: THREE.DoubleSide });
    case 'leaf': return sway(surface('foliage', { vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, bump: 0.6, color: pal.leaf ?? 0xffffff }), 0.12, 'leaf');
    case 'silk': return sway(surface('silk', { vertexColors: true, color: pal.silk ?? 0xe6e0d2, roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: pal.silkA ?? 0.82, emissive: pal.silkE ?? 0x000000, depthWrite: true }), 0.04, 'silk');
    case 'web': return new THREE.MeshStandardMaterial({ map: T.web, color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, roughness: 0.4, emissive: 0x222222 });
    case 'rope': return shade(new THREE.MeshStandardMaterial({ color: pal.rope ?? 0xcfc8b8, roughness: 0.6, emissive: 0x111111 }), { rim: 0.4, sss: [1, 0.9, 0.75, 0.6], through: 0.6 });
    case 'membrane': return surface('membrane', { vertexColors: true, roughness: 0.45, metalness: T.membrane_r ? 1 : 0.15, side: THREE.DoubleSide, color: pal.membrane ?? 0xffffff });
    case 'vane': return surface('membrane', { vertexColors: true, roughness: 0.4, bump: 0.6, side: THREE.DoubleSide, emissive: new THREE.Color(0.02, 0.03, 0.02), color: 0xb8b8a8, look: { clip: false, depth: 0, sss: [0.8, 1, 0.5, 1], through: 1.3 } });
    case 'flesh': return surface('grain', { vertexColors: true, roughness: 0.6, bump: 0.7, side: THREE.DoubleSide });
    default: return surface('grain', { vertexColors: true, roughness: 0.8 });
  }
}

const NOCAST = new Set(['glow', 'glow2', 'glow3', 'glass', 'screen', 'bigscreen', 'web', 'rope']);
export async function loadProps(names, low) {
  const ps = await Promise.all(names.map(n => pack(n)));
  const need = new Set();
  for (const p of ps) for (const m of p.mats) { const t = TEXFOR[m] ?? m; if (LOOK[t]?.over && budget.level >= 3) need.add(LOOK[t].over[0]); if (PBR.includes(t) || ['silk', 'membrane', 'web', 'foliage', 'brushed', 'grain'].includes(t) || t.startsWith('s_')) need.add(t); }
  await loadMaterials([...need], low);
  const out = {}; names.forEach((n, i) => { out[n] = ps[i]; shape(n, ps[i]); }); return out;
}

const ORGANIC = /tree|bough|mound|cave|fungus|pillar|rocks|stump|log|capsule|balloon|airship|voyager|webnode/;
function shape(n, p) {
  if (budget.level < 2) return;
  const gs = p.geo.groups.filter((g, i) => LOOK[TEXFOR[p.mats[i]] ?? p.mats[i]]?.geo);
  if (gs.length) prepare(p.geo, gs, { panels: !ORGANIC.test(n) });
}
// Gives a mesh built in code the shape data its material reads.
export function fit(geo, mat) { if (mat.userData.shade?.geo) prepare(geo, undefined, { panels: true }); return geo; }

export class Kit {
  constructor(props, pal = {}) { this.props = props; this.pal = pal; this.cache = {}; }
  mat(n) { return this.cache[n] ??= material(n, this.pal); }
  mesh(name, { cast = true, receive = true } = {}) {
    const p = this.props[name]; if (!p) throw new Error('missing prop ' + name);
    const m = new THREE.Mesh(p.geo, p.mats.map(n => this.mat(n)));
    m.castShadow = cast && !p.mats.every(n => NOCAST.has(n)); m.receiveShadow = receive; m.name = name; return m;
  }
  inst(name, mats4, { cast = true } = {}) {
    const p = this.props[name];
    const m = new THREE.InstancedMesh(p.geo, p.mats.map(n => this.mat(n)), mats4.length);
    mats4.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); m.name = name; return m;
  }
  dispose() { for (const m of Object.values(this.cache)) m.dispose(); }
}
