// Browser helpers shared by the rescue set views and models.
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../core/util.js';
import { Residency, followTrim } from './cache.js';
import { SURFACES, PALETTE, BREAKUP } from '../surfaces.js';
import { beamsFor } from '../beams.js';

export { THREE, rng, mergeGeometries };
export const A = 'assets/rescue/';

// The engine skeleton's stand-in renderer has flat materials and no environment lighting.
let bareFlag;
export function bare(R) {
  if (bareFlag === undefined) { try { const m = R.material('brick'); bareFlag = !m.map && !R.scene.environment && !R.stashSet; } catch { bareFlag = false; } }
  return bareFlag;
}
export const bareFx = V => !V.fx?.facade && !V.fx?.chip && !V.fx?.blast;

// Textures this act made or loaded, so that releasing a set never touches another owner's.
const mine = new WeakSet(), shared = new WeakSet();
export const ours = t => { mine.add(t); return t; };

// ------------------------------------------------------------ memory across chapters
// Prepared models, their materials and textures, and generated textures and skylines.
export const resident = new Residency();
let listening = null, lastGame = null;
const keepFor = R => R.q?.keep ?? (R.q?.detail > 2 ? 2 : 1);
// Let go of everything unused for more than `keep` chapters.
export const trim = (keep = 1) => resident.trim(keep);
export const residency = () => ({ models: resident.count('g:'), materials: resident.count('m:'), textures: resident.count('t:'), other: resident.count('c:') });
function listen(R) {
  if (listening === null) listening = followTrim(R.assets, keep => trim(keep ?? keepFor(R)));
  if (listening) return;
  // No trim call to follow: count a new game as a new chapter.
  const g = typeof window !== 'undefined' ? window.__MX__?.g : null;
  if (g && g !== lastGame) { if (lastGame) trim(keepFor(R)); lastGame = g; }
}
// Something generated once and shared, dropped along with the sets that use it.
export const cached = (key, make, free = v => v?.dispose?.()) => resident.get('c:' + key, make, free, 1);

// Longest texture side kept on phones and low tiers; 0 keeps them whole.
export const texCap = (q, srgb) => (q.detail < 2 ? 512 : q.handheld && q.detail < 3 ? (srgb ? 768 : 512) : 0);
function shrink(t, cap) {
  const im = t.image, w = im?.width, h = im?.height;
  if (!cap || !w || Math.max(w, h) <= cap || typeof document === 'undefined') return t;
  const k = cap / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); if (!x) return t;
  x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
  return t;
}
const texKey = (f, srgb, clamp) => `t:${f}:${srgb ? 1 : 0}${clamp ? 1 : 0}`;
export function texture(R, f, srgb, clamp) {
  listen(R);
  const path = `${A}tex/${f}.webp`;
  // Decal atlases keep their size: a canvas would drop the colour under clear texels.
  return resident.load(texKey(f, srgb, clamp), () => R.assets.texture(path, { srgb, repeat: !clamp, flipY: false, aniso: R.q.detail > 1 ? 8 : 2 }).then(t => ours(clamp && srgb ? t : shrink(t, texCap(R.q, srgb)))),
    t => { t.dispose(); if (!resident.count(`t:${f}:`)) R.assets.release?.(`t:${path}:`); });
}

// Extend a standard material's shader. The extension survives clone().
export function extend(m, key, fn) {
  m.onBeforeCompile = fn; m.customProgramCacheKey = () => key;
  m.clone = function () { return extend(THREE.Material.prototype.clone.call(this), key, fn); };
  return m;
}

// Lay a surface set's maps and settings on a material. glTF UVs run downward, so green is flipped.
function dressUp(m, d, [c, n, o], flip = -1) {
  if (c) m.map = c;
  if (n) { m.normalMap = n; const b = d.bump ?? 1; m.normalScale.set(b, b * flip); }
  if (o) { m.aoMap = o; m.roughnessMap = o; m.metalnessMap = o; m.roughness = d.roughK ?? 1; m.metalness = d.metalK ?? 1; m.userData.avgRough = d.rough ?? 0.6; }
  else { m.roughness = (d.rough ?? 0.6) * (d.roughK ?? 1); m.metalness = (d.metal ?? 0) * (d.metalK ?? 1); }
  if (n && d.pom) m.userData.pom = typeof d.pom === 'number' ? { depth: d.pom } : { ...d.pom };
  if (d.kind) m.userData.finish = { kind: d.kind, ...d.finish };
  return m;
}
const mapsOf = (R, id, d, e) => {
  const lo = R.q.detail === 0, clamp = !!(d.clamp || d.decal);
  const map = (s, srgb) => { e?.deps.add(texKey(id + s, srgb, clamp)); return texture(R, id + s, srgb, clamp); };
  return Promise.all([d.m.includes('c') ? map('_c', true) : null, d.m.includes('n') && !lo ? map('_n', false) : null, d.m.includes('o') && !lo ? map('_o', false) : null]);
};
// Set a material's average roughness whether or not it has a map.
export const setRough = (m, r) => { m.roughness = r / (m.userData.avgRough || 1); };
export const roughOf = m => m.roughness * (m.userData.avgRough || 1);
// The [colour, normal, orm] maps of a set, for shaders that read them their own way.
export const mapsFor = (R, id) => mapsOf(R, id, SURFACES[id] || { m: 'no' });
// A private material from one of the surface sets, for geometry built at runtime with ordinary three.js UVs.
export async function surface(R, id, o = {}) {
  const { color = 0xffffff, ...over } = o, d = { ...SURFACES[id], ...over };
  const m = dressUp(new THREE.MeshStandardMaterial({ color }), d, await mapsOf(R, id, d), 1); m.name = 'tx_' + id;
  return m;
}

const matKey = src => 'm:' + (src.name || '') + JSON.stringify(src.userData || {});
function material(R, src, uv = true) {
  const name = src.name || '', ex = src.userData || {};
  return resident.load(matKey(src), async e => {
    let m;
    const vc = !!ex.vc;
    if (name.startsWith('pal_')) {
      const k = name.slice(4).split('.')[0];
      if (k === 'glow' || k === 'glow2') { m = new THREE.MeshBasicMaterial({ vertexColors: vc }); m.color.setScalar(k === 'glow' ? 2.2 : 5); }
      else if (k === 'glass') m = glass({ vertexColors: vc });
      else {
        const [r, mt, set, bump, kind] = PALETTE[k] || PALETTE.satin;
        m = new THREE.MeshStandardMaterial({ vertexColors: vc, roughness: r, metalness: mt });
        m.userData.finish = { kind };
        if (uv && R.q.detail > 0) {
          const [, n, o] = await mapsOf(R, set, { m: 'no' }, e);
          m.normalMap = n; m.normalScale.set(bump, -bump);
          m.roughnessMap = o; m.roughness = Math.min(1.25, r / BREAKUP[set]); m.userData.avgRough = BREAKUP[set];
          if (mt > 0) m.metalnessMap = o;
        }
      }
    } else if (name.startsWith('tx_')) {
      const id = name.slice(3).split(/__|\./)[0], d = { ...(SURFACES[id] || { m: 'c' }), ...ex };
      // An authored constant roughness scales the map around the set's average.
      if (ex.rough !== undefined && ex.roughK === undefined && SURFACES[id]?.m.includes('o')) d.roughK = ex.rough / SURFACES[id].rough;
      const maps = await mapsOf(R, id, d, e), c = maps[0];
      if (d.unlit) { m = new THREE.MeshBasicMaterial({ map: c, vertexColors: vc }); m.color.setScalar(d.k ?? 1.5); }
      else {
        m = dressUp(new THREE.MeshStandardMaterial({ vertexColors: vc }), d, maps);
        if (d.gain) m.color.setScalar(d.gain);
        if (d.env !== undefined) m.envMapIntensity = d.env;
        if (d.emit) { m.emissiveMap = c; m.emissive.set(0xffffff); m.emissiveIntensity = d.emit; }
      }
      if (d.decal) m.userData.finish = false;
      if (d.decal) Object.assign(m, { opacity: d.opacity ?? 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      if (d.cut) m.alphaTest = d.cut;
    } else if (name.startsWith('lib_')) {
      const id = name.slice(4).split(/__|\./)[0];
      await R.loadMaterials?.([id]);
      m = R.material(id, { ...ex });
      if (vc && !m.vertexColors) { m = R.cloneMaterial ? R.cloneMaterial(m) : m.clone(); m.vertexColors = true; }
    } else m = src;
    if (ex.double) m.side = THREE.DoubleSide;
    shared.add(m);
    if (m !== src) { m.name = name; m.userData.rescue = name; }
    return m;
  }, m => { if (!/^lib_/.test(name) && !m.userData?.mx) m.dispose(); }, 1);   // the renderer looks after its own library materials
}

// Clear glass and standing water: smooth dielectrics. Output is premultiplied, so reflections keep
// their full strength and grow with the Fresnel term while the body stays see-through.
function clear(sh) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <lights_physical_fragment>', 'vec3 rsTint = diffuseColor.rgb; diffuseColor.rgb *= 0.12;\n#include <lights_physical_fragment>')
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float nv = saturate(dot(normal, normalize(vViewPosition)));
        float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
        vec3 body = totalDiffuse * diffuseColor.a + rsTint * 0.01 * (1.0 - fr) * diffuseColor.a;
        gl_FragColor = vec4(min(body + totalSpecular * mix(vec3(1.0), rsTint * 1.6, 0.25) + totalEmissiveRadiance, vec3(60.0)), diffuseColor.a + (1.0 - diffuseColor.a) * fr); }`)
    .replace('#include <fog_fragment>', `{ vec3 rsPre = gl_FragColor.rgb; gl_FragColor.rgb = vec3(0.0);
      #include <fog_fragment>
      vec3 rsF0 = gl_FragColor.rgb; gl_FragColor.rgb = vec3(1.0);
      #include <fog_fragment>
      gl_FragColor.rgb = rsPre * (gl_FragColor.rgb - rsF0) + rsF0 * gl_FragColor.a; }`);
}
export function glass(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0x9fb8b0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, ...o });
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, forceSinglePass: true });
  m.userData.finish = false;
  return extend(m, 'rsGlass', clear);
}

// Load one of our GLBs. Returns { root, parts: {name: Object3D} }.
const decoded = new WeakSet();
export async function load(R, file) {
  listen(R);
  const path = A + file + '.glb';
  const scene = await resident.load('g:' + file, async e => {
    const g = await R.assets.gltf(path), jobs = [];
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const c = o.geometry.attributes.color;
      if (c && g.asset?.extras?.gammaColor && !decoded.has(o.geometry)) {
        decoded.add(o.geometry);
        const f = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { f[i * 3] = c.getX(i) ** 2; f[i * 3 + 1] = c.getY(i) ** 2; f[i * 3 + 2] = c.getZ(i) ** 2; }
        o.geometry.setAttribute('color', new THREE.BufferAttribute(f, 3));
      }
      const key = o.userData.rescueKey || matKey(o.material);
      e.deps.add(key);
      jobs.push(material(R, o.material, !!o.geometry.attributes.uv).then(m => {
        o.material = m; o.userData.rescueKey = key;
        const soft = m.transparent || m.isMeshBasicMaterial;
        o.castShadow = !soft; o.receiveShadow = !m.isMeshBasicMaterial;
        if (m.transparent) o.renderOrder = 2;
      }));
    });
    await Promise.all(jobs);
    return g.scene;
  }, s => { s.traverse(o => o.geometry?.dispose()); R.assets.release?.('g:' + path); }, 2);
  const root = scene.clone(true), parts = {};
  for (const o of [...root.children]) {
    parts[o.name] = o;
    if (o.userData.noshadow) o.traverse(c => { c.castShadow = false; });
    if (o.userData.nopom) o.userData.pom = false;
    if (o.userData.detail && R.q.detail < o.userData.detail) o.removeFromParent();
  }
  // Fine detail rides along with the part it belongs to.
  for (const n in parts) {
    if (!n.endsWith('_fine') && !n.endsWith('_hero')) continue;
    const o = parts[n], host = parts[n.slice(0, -5)];
    if (host && o.parent) { o.position.sub(host.position); host.add(o); } else o.removeFromParent();
  }
  // Desktop tiers swap in the richer twin of a part.
  const coarse = {};
  for (const n in parts) {
    const o = parts[n]; if (!o.userData.hi) continue;
    const base = n.slice(0, -3); coarse[base] = parts[base];
    if (R.q.detail >= o.userData.hi && !R.q.handheld) { parts[base]?.removeFromParent(); parts[base] = o; o.name = base; } else o.removeFromParent();
    delete parts[n];
  }
  return { root, parts, coarse };
}
// Whether this tier can afford desktop-only extras.
export const rich = R => R.q.detail >= 3 && !R.q.handheld;

// Plain float copies of a geometry's attributes, so that packed and generated geometry merge.
export function plain(geo, m) {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const a = geo.attributes[k], f = new Float32Array(geo.attributes.position.count * n);
    if (a) for (let i = 0; i < a.count; i++) { f[i * n] = a.getX(i); f[i * n + 1] = a.getY(i); if (n > 2) f[i * n + 2] = a.getZ(i); }
    else if (k === 'color') f.fill(1);
    g.setAttribute(k, new THREE.BufferAttribute(f, n));
  }
  const c = geo.attributes.position.count;
  g.setIndex(geo.index ? Array.from({ length: geo.index.count }, (_, i) => geo.index.getX(i)) : Array.from({ length: c }, (_, i) => i));
  if (m) g.applyMatrix4(m);
  return g;
}
// Merge the meshes under several objects into one mesh per material, in the space of their common parent.
export function merge(list, o = {}) {
  const by = new Map(), out = new THREE.Group();
  for (const obj of list) {
    if (!obj) continue;
    const was = obj.parent; if (was) was.remove(obj);
    obj.updateMatrixWorld(true);
    obj.traverse(c => {
      if (!c.isMesh) return;
      const k = c.material.uuid + (c.castShadow ? 's' : '');
      if (!by.has(k)) by.set(k, { c, geos: [] });
      by.get(k).geos.push(plain(c.geometry, c.matrixWorld));
    });
    if (was && o.keep) was.add(obj);
  }
  for (const { c, geos } of by.values()) {
    const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], c.material);
    mesh.castShadow = c.castShadow; mesh.receiveShadow = c.receiveShadow; mesh.renderOrder = c.renderOrder;
    if (o.pom === false) mesh.userData.pom = false;
    out.add(mesh);
  }
  return out;
}
// A named part, detached and reset to the origin.
export function take(model, name) {
  const o = model.parts[name];
  if (!o) { console.warn('missing part', name); return new THREE.Group(); }
  const c = o.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.name = ''; return c;
}
export function group(...kids) { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; }
// Give an object private copies of its materials.
export function own(o, filter) {
  const out = [];
  o.traverse(c => { if (c.isMesh && (!filter || filter(c.material))) { c.material = c.material.clone(); out.push(c.material); } });
  return out;
}

// Instance every mesh of a part. mats: array of Matrix4.
export function instances(part, mats, o = {}) {
  const g = new THREE.Group(), m4 = new THREE.Matrix4(); part.updateMatrixWorld(true);
  const inv = part.matrixWorld.clone().invert();
  part.traverse(c => {
    if (!c.isMesh) return;
    const im = new THREE.InstancedMesh(c.geometry, o.mat ? o.mat(c.material) : c.material, mats.length);
    const loc = c.matrixWorld.clone().premultiply(inv);
    mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, loc)));
    im.castShadow = o.cast ?? c.castShadow; im.receiveShadow = c.receiveShadow; im.renderOrder = c.renderOrder;
    if (part.userData.pom === false || o.pom === false) im.userData.pom = false;
    im.computeBoundingSphere(); g.add(im);
  });
  return g;
}
export const mat4 = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));

// ------------------------------------------------------------ canvas textures
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return ours(t);
}
// White texture whose alpha comes from fn(x, y) in 0..1. Stands in for ctx.filter blurs, which Safari ignores.
export function alphaTex(w, h, fn) {
  return canvasTex(w, h, x => {
    const im = x.createImageData(w, h), d = im.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.round(255 * Math.max(0, Math.min(1, fn(i + 0.5, j + 0.5)))); }
    x.putImageData(im, 0, 0);
  });
}
export const sprite = kind => cached('sprite:' + kind, () => paintSprite(kind));
function paintSprite(kind) {
  const r = rng(kind.length * 31 + 7);
  return canvasTex(128, 128, (x, w) => {
    const blob = (cx, cy, rad, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, `rgba(255,255,255,${a * 0.4})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); };
    if (kind === 'glow') blob(64, 64, 64, 1);
    else if (kind === 'smoke') { for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 30; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 14 + r() * 20, 0.22); } }
    else if (kind === 'star') { blob(64, 64, 40, 1); x.translate(64, 64); for (let i = 0; i < 7; i++) { x.rotate(0.9 + r()); const g = x.createLinearGradient(0, 0, 62, 0); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -7); x.lineTo(40 + r() * 24, 0); x.lineTo(0, 7); x.fill(); } }
    else if (kind === 'shaft') { const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.15, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = v; x.fillRect(0, 0, 128, 128); }
    else if (kind === 'streak') { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(56, 0, 16, 128); }
  });
}
export function glow(color, size, k = 1, kind = 'glow') {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite(kind), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.userData.noAO = true; s.renderOrder = 5; return s;
}

// ------------------------------------------------------------ particles
// GPU billboards. Each particle: origin, velocity, birth, life, size0, size1, colour.
export class Puffs {
  constructor(max = 256, o = {}) {
    this.max = max; this.i = 0; this.t = 0; this.r = rng(o.seed || 3);
    const q = new THREE.PlaneGeometry(1, 1), g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    const mk = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = mk('a', 4); this.b = mk('b', 4); this.c = mk('c', 4); this.d = mk('d', 4);
    for (let i = 0; i < max; i++) this.b.array[i * 4 + 3] = -1;
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: sprite(o.kind || 'smoke') }, time: { value: 0 }, gain: { value: o.gain ?? 1 }, grav: { value: o.grav ?? 0 }, drag: { value: o.drag ?? 1 }, stretch: { value: o.stretch ?? 0 }, tint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 a, b, c, d; uniform float time, grav, drag, stretch; varying vec2 vU; varying vec4 vC;
        void main(){ float age = time - a.w, u = age / b.w;
          if (b.w <= 0. || u < 0. || u > 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float k = drag > 0. ? (1. - exp(-drag*age))/drag : age;
          vec3 p = a.xyz + b.xyz*k; p.y -= 0.5*grav*age*age;
          float s = mix(c.x, c.y, 1.-(1.-u)*(1.-u));
          vec4 mv = viewMatrix*vec4(p,1.);
          if (stretch > 0.) { vec3 v = (viewMatrix*vec4(b.xyz - vec3(0.,grav*age,0.),0.)).xyz; vec2 dir = normalize(v.xy+1e-5); vec2 sd = vec2(dir.y,-dir.x);
            mv.xy += sd*position.x*s + dir*position.y*s*(1.+stretch*length(v.xy)); vU = uv; }
          else { float an = c.z + age*0.3*(fract(c.z*3.7)-0.5); vec2 q = mat2(cos(an),-sin(an),sin(an),cos(an))*position.xy; mv.xy += q*s; vU = uv; }
          float f = smoothstep(0.,0.12,u)*(1.-smoothstep(0.45,1.,u));
          f *= smoothstep(0.2, 0.2+s*0.8, -mv.z);
          vC = vec4(d.rgb, d.a*f); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float gain; varying vec2 vU; varying vec4 vC;
        void main(){ float a = min(1., texture2D(map, vU).a*gain); gl_FragColor = vec4(vC.rgb*tint, a*vC.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.userData.noAO = true;
    this.col = new THREE.Color();
  }
  add(p, v, life, s0, s1, color, alpha = 1, delay = 0) {
    const i = this.i; this.i = (i + 1) % this.max; const c = color.isColor ? color : this.col.set(color);
    this.a.setXYZW(i, p[0], p[1], p[2], this.t + delay); this.b.setXYZW(i, v[0], v[1], v[2], life);
    this.c.setXYZW(i, s0, s1, this.r() * 6.28, 0); this.d.setXYZW(i, c.r, c.g, c.b, alpha);
    this.dirty = true;
  }
  burst(p, n, o = {}) {
    const r = this.r, d = o.dir || [0, 1, 0], sp = o.speed ?? 2, jit = o.spread ?? 1, rad = o.radius ?? 0;
    for (let i = 0; i < n; i++) {
      const k = sp * (0.4 + r() * 0.8), s = (o.size ?? 0.5) * (0.6 + r() * 0.8);
      this.add([p[0] + (r() - 0.5) * rad, p[1] + (r() - 0.5) * rad, p[2] + (r() - 0.5) * rad], [(d[0] + (r() - 0.5) * 2 * jit) * k, (d[1] + (r() - 0.5) * 2 * jit) * k, (d[2] + (r() - 0.5) * 2 * jit) * k],
        (o.life ?? 1.5) * (0.6 + r() * 0.8), s, s * (o.grow ?? 2.5), o.color ?? 0x888888, o.alpha ?? 0.5, (o.delay || 0) + r() * (o.over || 0));
    }
  }
  update(dt) { this.t += dt; this.mat.uniforms.time.value = this.t; if (this.dirty) { this.dirty = false; for (const a of [this.a, this.b, this.c, this.d]) a.needsUpdate = true; } }
  clear() { for (let i = 0; i < this.max; i++) this.b.array[i * 4 + 3] = -1; this.b.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// Instanced rigid chips (rubble, glass, brass) with simple ballistic motion.
export class Chips {
  constructor(geo, mat, max = 300, o = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.max = max; this.list = []; this.i = 0; this.r = rng(o.seed || 9); this.o = new THREE.Object3D(); this.floor = o.floor ?? 0; this.bounce = o.bounce ?? 0.3; this.live = 0;
  }
  add(p, v, s, o = {}) {
    const r = this.r, c = { p: [...p], v: [...v], s: Array.isArray(s) ? s : [s, s, s], e: [r() * 6, r() * 6, r() * 6], w: [(r() - 0.5) * 20, (r() - 0.5) * 20, (r() - 0.5) * 20], rest: !!o.rest, floor: o.floor ?? this.floor, flat: o.flat };
    if (o.rest) c.e = o.e || [0, r() * 6, 0];
    const i = this.i; this.i = (i + 1) % this.max; this.list[i] = c; this.mesh.count = Math.max(this.mesh.count, i + 1); this.mesh.visible = true;
    this.put(i); this.live = 1;
  }
  put(i) { const c = this.list[i], o = this.o; o.position.set(c.p[0], c.p[1], c.p[2]); o.rotation.set(c.e[0], c.e[1], c.e[2]); o.scale.set(c.s[0], c.s[1], c.s[2]); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.mesh.instanceMatrix.needsUpdate = true; }
  burst(p, n, o = {}) {
    const r = this.r, d = o.dir || [0, 1, 0], sp = o.speed ?? 3, j = o.spread ?? 0.8;
    for (let i = 0; i < n; i++) { const k = sp * (0.3 + r()), s = (o.size ?? 0.04) * (0.4 + r() * 1.4); this.add([p[0] + (r() - 0.5) * (o.radius || 0.1), p[1] + (r() - 0.5) * (o.radius || 0.1), p[2] + (r() - 0.5) * (o.radius || 0.1)], [(d[0] + (r() - 0.5) * 2 * j) * k, (d[1] + (r() - 0.5) * 2 * j) * k, (d[2] + (r() - 0.5) * 2 * j) * k], o.shape ? o.shape(s, r) : s, o); }
  }
  update(dt) {
    if (!this.live || dt <= 0) return; let any = 0;
    for (let i = 0; i < this.list.length; i++) {
      const c = this.list[i]; if (c.rest) continue; any = 1;
      c.v[1] -= 9.8 * dt; for (let k = 0; k < 3; k++) { c.p[k] += c.v[k] * dt; c.e[k] += c.w[k] * dt; }
      const f = c.floor + c.s[1] * 0.3;
      if (c.p[1] < f) {
        c.p[1] = f;
        if (Math.abs(c.v[1]) < 1.2) { c.rest = true; if (c.flat) { c.e[0] = 0; c.e[2] = 0; } }
        else { c.v[1] *= -this.bounce; c.v[0] *= 0.6; c.v[2] *= 0.6; c.w = c.w.map(w => w * 0.5); }
      }
      this.put(i);
    }
    this.live = any;
  }
  clear() { this.list = []; this.i = 0; this.mesh.count = 0; this.mesh.visible = false; }
}

export function rockGeo(seed = 1, detail = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = rng(seed), m = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    if (!m.has(k)) m.set(k, 0.6 + r() * 0.6); const s = m.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
  }
  g.computeVertexNormals(); return g;
}
export function shardGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.4, 0.6, 0, -0.2, -0.1, 0, 0.7], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g;
}

// ------------------------------------------------------------ decals
// Batched quads from the 4x4 decal atlas.
export class Decals {
  constructor(mat, max = 200) {
    this.max = max; this.n = 0;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.nor = new Float32Array(max * 12); this.uv = new Float32Array(max * 8);
    const idx = []; for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.receiveShadow = true;
  }
  static async make(R, max, o = {}, atlas = 'decals') {
    const m = dressUp(new THREE.MeshStandardMaterial(), SURFACES[atlas], await mapsOf(R, atlas, SURFACES[atlas]));
    m.name = 'tx_' + atlas; m.userData.finish = false;
    m.setValues({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...o });
    return new Decals(m, max);
  }
  add(cell, p, n, size, rot = 0, aspect = 1) {
    if (this.n >= this.max) return;
    const N = new THREE.Vector3(...n).normalize(), T = Math.abs(N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(N).normalize(), B = N.clone().cross(T);
    T.applyAxisAngle(N, rot); B.applyAxisAngle(N, rot);
    const i = this.n++, u0 = (cell % 4) / 4, v0 = Math.floor(cell / 4) / 4, h = size / 2;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
      const o = i * 12 + k * 3;
      this.pos[o] = p[0] + (T.x * a + B.x * b * aspect) * h + N.x * 0.004; this.pos[o + 1] = p[1] + (T.y * a + B.y * b * aspect) * h + N.y * 0.004; this.pos[o + 2] = p[2] + (T.z * a + B.z * b * aspect) * h + N.z * 0.004;
      this.nor[o] = N.x; this.nor[o + 1] = N.y; this.nor[o + 2] = N.z;
      this.uv[i * 8 + k * 2] = u0 + (a * 0.5 + 0.5) * 0.25; this.uv[i * 8 + k * 2 + 1] = v0 + (0.5 - b * 0.5) * 0.25;
    });
    for (const k of ['position', 'normal', 'uv']) this.geo.attributes[k].needsUpdate = true;
    this.geo.setDrawRange(0, this.n * 6);
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}

// ------------------------------------------------------------ lighting
// A practical light parented under root so cached sets keep it.
export function light(R, root, d) {
  let l;
  if (bare(R)) {
    l = d.type === 'spot' ? new THREE.SpotLight(d.color ?? 0xffffff, d.intensity ?? 20, d.range ?? 20, d.angle ?? 0.7, d.penumbra ?? 0.6, d.decay ?? 2) : new THREE.PointLight(d.color ?? 0xffffff, d.intensity ?? 10, d.range ?? 12, d.decay ?? 2);
    l.position.fromArray(d.pos); root.add(l);
    if (l.target) { l.target.position.fromArray(d.target || [d.pos[0], 0, d.pos[2]]); root.add(l.target); }
    if (d.shadow && R.q.shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.03; l.shadow.camera.near = 0.3; }
  } else l = R.addLight({ parent: root, ...d });
  const obj = l?.isObject3D ? l : l?.light || l?.object || l;
  return { obj, base: obj?.intensity ?? d.intensity, set(k) { if (obj && 'intensity' in obj) obj.intensity = this.base * k; }, color(c) { obj?.color?.set?.(c); },
    move(p, t) { obj.position.fromArray(p); if (t && obj.target) obj.target.position.fromArray(t); } };
}
// Lights that only the full renderer can afford. Returns inert handles elsewhere.
export function rig(R, root, list) {
  return list.map(d => (bare(R) ? { obj: null, base: 0, set() {}, color() {}, move() {} } : light(R, root, d)));
}
// The light shafts of a set (beams.js). set(when, k) scales those driven by that state; they start off.
export function beams(R, id, o = {}) {
  const list = bare(R) || !R.addVolume ? [] : beamsFor(id, R.q).map(([name, { tier, when, ...d }]) => {
    const base = d.intensity ?? 1, v = R.addVolume({ ...d, ...(o[name] || {}), intensity: when ? 0 : base });
    return v && { name, when, base, v };
  }).filter(Boolean);
  return { list, set(when, k) { for (const b of list) if (b.when === when) b.v.intensity = b.base * k; } };
}
// Invisible boxes that keep sunlight out of an interior. boxes: [[x0,y0,z0,x1,y1,z1]]
export function occluder(boxes) {
  const gs = boxes.map(([x0, y0, z0, x1, y1, z1]) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.castShadow = true; m.userData.noAO = true; m.userData.noGI = true; m.renderOrder = -5; return m;
}
// Scale for unlit effect colours so they sit in the renderer's exposure.
export const fxGain = R => (R.fxLight?.exposure ?? 1);

// Image-based light captured from a simple emissive room description.
export const envFrom = (R, key, build) => cached('env:' + key, () => bakeEnv(R, build), rt => rt.dispose()).texture;
function bakeEnv(R, build) {
  const s = new THREE.Scene();
  const panel = (w, h, pos, color, k = 1, look = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: 2 })); m.position.set(...pos); m.lookAt(...look); s.add(m); return m; };
  const shell = (color, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.BackSide })); s.add(m); };
  build({ panel, shell, scene: s });
  const pm = new THREE.PMREMGenerator(R.renderer), t = pm.fromScene(s, 0.03); pm.dispose();
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return t;
}

// Stand-in lighting while the real renderer is absent. No-op otherwise.
export function stage(R, root, o = {}) {
  if (!bare(R)) return { on: false, apply() {}, dispose() {} };
  const hidden = R.scene.children.filter(c => c.isHemisphereLight || c.isDirectionalLight);
  const hemi = new THREE.HemisphereLight(o.sky ?? 0xdde8e0, o.ground ?? 0x303830, o.hemi ?? 0.6); root.add(hemi);
  let sun = null;
  if (o.sun) {
    sun = new THREE.DirectionalLight(o.sun.color ?? 0xffffff, o.sun.k ?? 2.5);
    const d = new THREE.Vector3(...o.sun.dir).normalize(), c = new THREE.Vector3(...(o.sun.at || [0, 0, 0])), e = o.sun.ext ?? 20;
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(d, e * 2.5);
    if (R.q.shadows && o.sun.shadow !== false) { sun.castShadow = true; sun.shadow.mapSize.set(R.q.shadows, R.q.shadows); Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: e * 5 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02 * e / 10; }
    root.add(sun, sun.target);
    sun.userData.follow = (p) => { const st = e / 8; const x = Math.round(p[0] / st) * st, y = Math.round(p[1] / st) * st, z = Math.round(p[2] / st) * st; sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(d, e * 2.5); };
  }
  const prev = { env: R.scene.environment, ei: R.scene.environmentIntensity, fog: R.scene.fog };
  const fog = o.fog ? new THREE.FogExp2(o.fog[0], o.fog[1]) : null;
  const apply = () => {
    for (const h of hidden) h.visible = false;
    if (o.env) { R.scene.environment = o.env; R.scene.environmentIntensity = o.envK ?? 1; }
    R.scene.fog = fog; if (o.bg !== undefined) R.scene.background = new THREE.Color(o.bg);
  };
  apply();
  return { on: true, hemi, sun, fog, apply, dispose() { for (const h of hidden) h.visible = true; R.scene.environment = prev.env; R.scene.environmentIntensity = prev.ei; R.scene.fog = prev.fog; } };
}

// Soft additive light shaft between two points.
export function shaft(from, to, w0, w1, color, k = 0.1) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(w0, w1, len, 20, 1, true); g.translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, k: { value: k } },
    vertexShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ vU=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 color; uniform float k; varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.5); float l=smoothstep(0.,0.8,vU.y)*(1.-smoothstep(0.9,1.,vU.y)); gl_FragColor=vec4(color*f*l*k,1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m); mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.sub(a).normalize());
  mesh.renderOrder = 4; mesh.userData.noAO = true; return mesh;
}

// Drifting haze cards inside a box.
export function haze(box, n, o = {}) {
  const r = rng(o.seed || 5), [x0, y0, z0, x1, y1, z1] = box, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const c = new Float32Array(n * 4), [s0, s1] = o.size || [3, 6];
  for (let i = 0; i < n; i++) c.set([r.range(x0, x1), r.range(y0, y1), r.range(z0, z1), r.range(s0, s1)], i * 4);
  g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: sprite('smoke') }, color: { value: new THREE.Color(o.color ?? 0x9aa8a0) }, k: { value: o.k ?? 0.3 }, t: { value: 0 }, lo: { value: new THREE.Vector3(x0, y0, z0) }, span: { value: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) }, drift: { value: new THREE.Vector3(...(o.drift || [0.15, 0, 0.1])) }, sq: { value: o.squash ?? 0.6 } },
    vertexShader: `attribute vec4 c; uniform float t, sq; uniform vec3 lo, span, drift; varying vec2 vU; varying float vA;
      void main(){ vec3 p = lo + mod(c.xyz - lo + drift*t*(0.5+fract(c.w*7.31)), span); vec3 e = min(p-lo, lo+span-p)/span;
        vec4 mv = viewMatrix*modelMatrix*vec4(p,1.); vA = smoothstep(0.,0.15,min(e.x,e.z))*smoothstep(c.w*0.3, c.w*1.5, -mv.z);
        mv.xy += position.xy*c.w*vec2(1.,sq); vU = uv; if (fract(c.w*3.3)>0.5) vU.x = 1.-vU.x; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float k; varying vec2 vU; varying float vA; void main(){ gl_FragColor = vec4(color, texture2D(map,vU).a*vA*k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.userData.noAO = true;
  mesh.userData.update = dt => { m.uniforms.t.value += dt; }; mesh.userData.k = m.uniforms.k;
  return mesh;
}

// Tube along a polyline, updated in place.
// With `mat` the tube gets UVs, one repeat every `lay` metres.
export function cable(n = 24, r = 0.012, color = 0x1a1a1a, sides = 5, mat = null, lay = 0.1) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((n + 1) * sides * 3), nor = new Float32Array(pos.length), idx = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const uv = new Float32Array((n + 1) * sides * 2), mesh = new THREE.Mesh(g, mat || new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: 2 })); mesh.frustumCulled = false;
  if (mat) { g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); for (let i = 0; i < uv.length / 2; i++) uv[i * 2] = (i % sides) / (sides - 1) * 0.5; }
  const P = Array.from({ length: n + 1 }, () => new THREE.Vector3()), T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), up = new THREE.Vector3(0.3, 1, 0.2).normalize();
  mesh.userData.points = P;
  mesh.userData.commit = (rad = r) => {
    let run = 0;
    for (let i = 0; i <= n; i++) {
      if (mat) { if (i) run += P[i].distanceTo(P[i - 1]); for (let j = 0; j < sides; j++) uv[(i * sides + j) * 2 + 1] = run / lay; }
      T.subVectors(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]).normalize(); U.crossVectors(T, up).normalize(); W.crossVectors(T, U);
      for (let j = 0; j < sides; j++) {
        const a = j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = (i * sides + j) * 3, x = U.x * c + W.x * s, y = U.y * c + W.y * s, z = U.z * c + W.z * s;
        nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; pos[o] = P[i].x + x * rad; pos[o + 1] = P[i].y + y * rad; pos[o + 2] = P[i].z + z * rad;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; if (mat) g.attributes.uv.needsUpdate = true;
  };
  // Lay through a list of points with sag per span.
  mesh.userData.set = (pts, sag = 0, rad = r) => {
    const spans = pts.length - 1;
    for (let i = 0; i <= n; i++) {
      const f = i / n * spans, k = Math.min(spans - 1, Math.floor(f)), u = f - k, a = pts[k], b = pts[k + 1];
      P[i].set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u);
    }
    mesh.userData.commit(rad);
  };
  return mesh;
}

// Free the GPU memory under a dropped set. Shared models and textures upload again when next drawn.
export function disposeTree(o) {
  const tex = t => { if (t?.isTexture && mine.has(t)) t.dispose(); };
  o.traverse(c => {
    c.userData.dispose?.();
    if (c.isSprite) { c.material.dispose(); return; }
    if (!c.isMesh && !c.isPoints && !c.isLine) return;
    c.geometry?.dispose(); if (c.isInstancedMesh) c.dispose();
    for (const m of [].concat(c.material || [])) {
      if (/^lib_/.test(m.name || '') || m.userData.mx) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) tex(m[k]);
      if (!shared.has(m)) m.dispose();
    }
  });
}
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Keeps crowds of extras affordable on lower tiers: coarser bodies sooner, no shadows from the fallen,
// and only the nearest few bodies drawn. Call once per frame from a set view.
export function extras(V, o = {}) {
  const seen = new WeakMap(); let dead = [], hidden = [], t = 0, cuts = -1, dropped = null;
  return (dt, g) => {
    const d = V.R.q.detail; if (d > 2 || !V.figs) return;
    for (const f of hidden) f.root.visible = false;
    if ((t -= dt) > 0 && cuts === g.cam.cuts) return; t = 0.25; cuts = g.cam.cuts;
    const cam = V.camera.position, near = d > 1 ? 5 : 3.5, far = d > 1 ? 14 : 8, cap = Math.round((d > 1 ? 8 : d > 0 ? 4 : 2) * (o.bodies ?? 1));
    dead = []; hidden = [];
    for (const [a, f] of V.figs) {
      const fig = f.fig; if (!fig?.setLod || a === g.player || a.team === 'hero' || a.data.keep || o.keep?.includes(a.id)) continue;
      const dist = fig.root.position.distanceTo(cam);
      let s = seen.get(fig); if (!s) seen.set(fig, s = { lod: -1, shadow: true, floor: fig.fixedLod ?? fig.minLod ?? 0 });
      const lod = Math.max(s.floor, !a.alive ? (dist < near ? 1 : 2) : dist < near ? 0 : dist < far ? 1 : 2);
      if (lod !== s.lod) { s.lod = lod; fig.setLod(lod); }
      const shadow = d > 1 || (a.alive && dist < far);
      if (shadow !== s.shadow) {
        s.shadow = shadow;
        if (!s.casters) { s.casters = []; fig.root.traverse(m => { if (m.isMesh && m.castShadow) s.casters.push(m); }); }
        for (const m of s.casters) m.castShadow = shadow;
      }
      if (!a.alive && a.visible) dead.push([dist, fig]);
    }
    dead.sort((x, y) => x[0] - y[0]);
    hidden = dead.slice(cap).map(x => x[1]);
    for (const f of hidden) f.root.visible = false;
    // Dropped weapons need no shadows either.
    if (d < 2) { dropped ||= V.scene?.getObjectByName('combat'); dropped?.traverse(m => { if (m.isMesh) m.castShadow = false; }); }
  };
}

// Many copies of a few interchangeable parts (damage stages), one instanced draw per part.
// slots: [{pos, yaw, spin, dz}]. set(i, name|null, layer) picks what slot i shows on that layer.
// o.coarse: {name: part} lighter twins, shown by slots marked far(i, true) and by every slot while mirror(true).
export function batch(parts, slots, o = {}) {
  const g = new THREE.Group(), sets = {}, cur = slots.map(() => ({})), far = slots.map(() => false);
  const M = slots.map(s => { const m = mat4(s.pos[0], s.pos[1], s.pos[2], s.yaw || 0); if (s.spin) m.multiply(mat4(0, 0, 0, s.spin)); if (s.dz) m.multiply(mat4(0, 0, s.dz)); return m; });
  const make = part => {
    const im = instances(part, M, o), full = im.children.map(c => Float32Array.from(c.instanceMatrix.array));
    for (const c of im.children) { c.count = 0; c.visible = false; }
    g.add(im); return { im, full };
  };
  const fill = (S, on) => S.im.children.forEach((c, k) => { on.forEach((i, j) => c.instanceMatrix.array.set(S.full[k].subarray(i * 16, i * 16 + 16), j * 16)); c.count = on.length; c.visible = on.length > 0; c.instanceMatrix.needsUpdate = true; });
  for (const [name, part] of Object.entries(parts)) {
    const twin = o.coarse?.[name];
    sets[name] = { ...make(part), on: [], twin: twin ? make(twin) : null, ghost: twin && o.mirror ? make(twin) : null };
  }
  const sync = S => {
    if (!S.twin) { fill(S, S.on); return; }
    fill(S, S.on.filter(i => !far[i])); fill(S.twin, S.on.filter(i => far[i]));
    if (S.ghost) { fill(S.ghost, S.on); S.ghost.im.visible = false; }
  };
  return { group: g, set(i, name, layer = 0) {
    const was = cur[i][layer]; if (was === name) return; cur[i][layer] = name;
    if (was) { const S = sets[was]; S.on.splice(S.on.indexOf(i), 1); sync(S); }
    if (name) { sets[name].on.push(i); sync(sets[name]); }
  }, far(i, on) {
    if (far[i] === on) return; far[i] = on;
    for (const k in cur[i]) if (cur[i][k]) sync(sets[cur[i][k]]);
  }, isFar: i => far[i], mirror(on) {
    for (const k in sets) { const S = sets[k]; S.im.visible = !on; if (S.twin) S.twin.im.visible = !on; if (S.ghost) S.ghost.im.visible = on; }
  } };
}

// Several objects that each show one of a few states, drawn as one mesh per material.
// sets: [[state0, state1, ...], ...] of objects in a common space. set(i, k) shows state k of set i.
export function swaps(sets) {
  const by = new Map(), out = new THREE.Group(), cur = sets.map(() => 0);
  sets.forEach((states, i) => states.forEach((obj, k) => {
    if (!obj) return;
    obj.removeFromParent(); obj.updateMatrixWorld(true);
    obj.traverse(c => {
      if (!c.isMesh) return;
      const key = c.material.uuid + (c.castShadow ? 's' : '');
      if (!by.has(key)) by.set(key, { c, list: [] });
      by.get(key).list.push({ i, k, g: plain(c.geometry, c.matrixWorld) });
    });
  }));
  const parts = [];
  for (const { c, list } of by.values()) {
    const geo = list.length > 1 ? mergeGeometries(list.map(l => l.g)) : list[0].g;
    const all = geo.index.array.slice(), spans = []; let at = 0;
    for (const l of list) { spans.push({ i: l.i, k: l.k, at, n: l.g.index.count }); at += l.g.index.count; }
    const mesh = new THREE.Mesh(geo, c.material);
    mesh.castShadow = c.castShadow; mesh.receiveShadow = c.receiveShadow; mesh.renderOrder = c.renderOrder;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    out.add(mesh); parts.push({ mesh, all, spans });
  }
  const fill = () => {
    for (const { mesh, all, spans } of parts) {
      const idx = mesh.geometry.index; let n = 0;
      for (const s of spans) if (cur[s.i] === s.k) { idx.array.set(all.subarray(s.at, s.at + s.n), n); n += s.n; }
      idx.needsUpdate = true; mesh.geometry.setDrawRange(0, n); mesh.visible = n > 0;
    }
  };
  fill();
  return { group: out, set(i, k) { if (cur[i] !== k) { cur[i] = k; fill(); } }, get: i => cur[i] };
}
