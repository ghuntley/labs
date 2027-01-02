// Architecture kit shared by the afternoon and homecoming sets.
// Static geometry is collected per material and merged into a few meshes.
import * as THREE from '../../../../vendor/three.js';
import { random } from '../../../core/math.js';
import { face } from '../plan.js';
import { assets } from '../../../ui/assets.js';

export { THREE, random };
export const PI = Math.PI, TAU = PI * 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();

const EXTRA = { lampshade: 'linen', ceramic: 'plastic', lacquer: 'plastic', wax: 'plastic', copper: 'brass', frosted_glass: 'glass', tinted_glass: 'glass', pool_water: 'water', neon: 'emissive' };
const cols = new Map();
const rgb = c => { let v = cols.get(c); if (!v) { const k = new THREE.Color(c); cols.set(c, v = [k.r, k.g, k.b]); } return v; };

// ---------------------------------------------------------------- geometry cache
const geos = new Map();
const cached = (key, make) => { let g = geos.get(key); if (!g) { g = make(); geos.set(key, g); } return g; };
const r3 = v => Math.round(v * 1000) / 1000;

// Box with chamfered edges and UVs in metres. Origin at centre.
export function boxGeo(w, h, d, b = 0) {
  b = Math.min(b, w / 2.2, h / 2.2, d / 2.2);
  return cached(`b${r3(w)},${r3(h)},${r3(d)},${r3(b)}`, () => {
    const P = [], N = [], U = [], I = [], H = [w / 2, h / 2, d / 2];
    const vert = (p, n, ax) => { P.push(...p); N.push(...n); const [i, j] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1]; U.push(p[i] * (ax === 0 ? -Math.sign(n[0] || 1) : ax === 2 ? Math.sign(n[2] || 1) : 1), ax === 1 ? -p[j] : p[j]); return P.length / 3 - 1; };
    const quad = (a, c, e, f, flip) => (flip ? I.push(a, e, c, a, f, e) : I.push(a, c, e, a, e, f));
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s;
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = i * (H[u] - b); p[v] = j * (H[v] - b); return vert(p, n, ax); });
      quad(...ids, s < 0);
    }
    if (b > 0) {
      for (let ax = 0; ax < 3; ax++) { // edges running along ax
        const u = (ax + 1) % 3, v = (ax + 2) % 3;
        for (const su of [-1, 1]) for (const sv of [-1, 1]) {
          const n = [0, 0, 0]; n[u] = su * 0.7071; n[v] = sv * 0.7071;
          const mk = (t, k) => { const p = [0, 0, 0]; p[ax] = t * (H[ax] - b); p[u] = su * (H[u] - (k ? b : 0)); p[v] = sv * (H[v] - (k ? 0 : b)); return vert(p, n, k ? v : u); };
          quad(mk(-1, 0), mk(-1, 1), mk(1, 1), mk(1, 0), su * sv < 0);
        }
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        const n = [x * 0.577, y * 0.577, z * 0.577];
        const a = vert([x * H[0], y * (H[1] - b), z * (H[2] - b)], n, 0), c = vert([x * (H[0] - b), y * H[1], z * (H[2] - b)], n, 0), e = vert([x * (H[0] - b), y * (H[1] - b), z * H[2]], n, 0);
        if (x * y * z > 0) I.push(a, c, e); else I.push(a, e, c);
      }
    }
    return geo(P, N, U, I);
  });
}
export function geo(P, N, U, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (I) g.setIndex(I);
  if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals();
  return g;
}
// Scale a primitive's 0..1 UVs to metres.
function metre(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
export const cylGeo = (rt, rb, h, seg = 16, open = false) => cached(`c${r3(rt)},${r3(rb)},${r3(h)},${seg},${open}`, () => metre(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), TAU * Math.max(rt, rb), h));
export const ballGeo = (r, ws = 12, hs = 8) => cached(`s${r3(r)},${ws}`, () => metre(new THREE.SphereGeometry(r, ws, hs), TAU * r, PI * r));
export function latheGeo(pts, seg = 20) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(0.0001, p[0]), p[1])), seg);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return metre(g, TAU * Math.max(...pts.map(p => p[0])), len);
}
// Extrude a 2D outline (x, y) along +Z by depth, centred on Z.
export function extrudeGeo(pts, depth, bevel = 0, holes = []) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -depth / 2); return g;
}
export const arcPts = (cx, cy, r, a0, a1, n = 12, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export function tubeGeo(pts, r, seg = 6, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', 0.3);
  const L = c.getLength(); return metre(new THREE.TubeGeometry(c, Math.max(4, Math.min(64, Math.ceil(L * 6))), r, seg, closed), L, TAU * r);
}

// ---------------------------------------------------------------- canvas textures
const texCache = new Map();
export function canvasTex(key, w, h, draw, o = {}) {
  if (key && texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (key) { t.userData.shared = true; texCache.set(key, t); }
  return t;
}
export function label(c, s, x, y, px, col, o = {}) {
  c.font = `${o.weight || 700} ${px}px ${o.font || 'Georgia, serif'}`; c.fillStyle = col; c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = px * 0.4; }
  if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = px * 0.12; c.strokeText(s, x, y, o.max); }
  c.fillText(s, x, y, o.max); c.shadowBlur = 0;
}

// ---------------------------------------------------------------- Blender kit
// Bend the normals of leaf and petal cards outward so that a cluster shades like one soft mass.
function soften(g, petals) {
  const p = g.attributes.position, n = g.attributes.normal; g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3()), sz = g.boundingBox.getSize(new THREE.Vector3()), one = Math.max(sz.x, sz.z) < 1.2 || !petals;
  for (let i = 0; i < p.count; i++) {
    if (one) _v.set(p.getX(i) - c.x, p.getY(i) - c.y + sz.y * 0.25, p.getZ(i) - c.z).normalize();
    else { _v.set(n.getX(i), n.getY(i), n.getZ(i)); if (_v.y < 0) _v.negate(); _v.y += 0.8; _v.normalize(); }
    n.setXYZ(i, _v.x, _v.y, _v.z);
  }
}
// A painted cluster of roses and leaves.
export function roseTex() {
  return canvasTex('roses', 256, 256, (c, W) => {
    const r = random(7);
    for (let i = 0; i < 5; i++) { c.save(); c.translate(W / 2, W / 2); c.rotate(i * 1.3 + r()); c.fillStyle = i % 2 ? '#6a8a50' : '#7c9a5c'; c.beginPath(); c.ellipse(W * 0.38, 0, W * 0.09, W * 0.04, 0, 0, 7); c.fill(); c.restore(); }
    for (const [x, y, q] of [[0.5, 0.24, 0.15], [0.76, 0.52, 0.15], [0.5, 0.78, 0.15], [0.24, 0.52, 0.15], [0.32, 0.34, 0.16], [0.68, 0.35, 0.16], [0.34, 0.68, 0.16], [0.67, 0.68, 0.16], [0.5, 0.5, 0.2]]) {
      const R = q * W; c.save(); c.translate(x * W, y * W); c.rotate(r() * 6);
      for (let l = 5; l >= 1; l--) {
        const rr = R * l / 5, k = 4 + l;
        for (let j = 0; j < k; j++) {
          c.save(); c.rotate(j / k * TAU + l); const g = c.createRadialGradient(0, 0, 0, 0, 0, rr * 1.1);
          g.addColorStop(0, '#d8c8b4'); g.addColorStop(0.6, '#f8f2ea'); g.addColorStop(1, '#fffdf8');
          c.fillStyle = g; c.strokeStyle = 'rgba(150,130,110,.35)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(rr * 0.45, 0, rr * 0.55, rr * 0.5, 0, 0, 7); c.fill(); c.stroke(); c.restore();
        }
      }
      c.restore();
    }
  });
}
const kits = {};
export async function loadKit(path) {
  if (kits[path]) return kits[path];
  const out = {};
  try {
    const gl = await assets.gltf(path); gl.scene.updateMatrixWorld(true);
    for (const node of gl.scene.children) {
      const parts = [], inv = node.matrixWorld.clone().invert();
      node.traverse(n => {
        if (!n.isMesh) return;
        const src = n.geometry, g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) { const a = src.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
        if (src.index) g.setIndex(Array.from(src.index.array));
        g.applyMatrix4(_m.multiplyMatrices(inv, n.matrixWorld));
        if (!g.attributes.normal) g.computeVertexNormals();
        const m = /^srf_([a-z_0-9]+?)(?:__(.*))?$/.exec(n.material.name || '');
        if (m?.[1] === 'foliage') soften(g, m[2] === 'petal');
        parts.push({ g, srf: m ? m[1] : null, tag: m?.[2] || n.material.name, p: { ...(n.material.userData || {}) }, mat: n.material });
      });
      out[node.name] = parts;
    }
  } catch (e) { console.warn('kit missing', path, e.message); }
  return (kits[path] = out);
}

// ---------------------------------------------------------------- authored packs
// A pack holds textured models for one set (tests/the-hangover/afternoon/pack.py). It lives only while a set uses it.
const packs = new Map();
function flatGeo(src, m, colour) {
  const g = new THREE.BufferGeometry();
  for (const k of colour ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv']) {
    const a = src.attributes[k]; if (!a) continue;
    const n = k === 'color' ? 3 : a.itemSize, f = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, n));
  }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
  if (src.index) g.setIndex(Array.from(src.index.array));
  g.applyMatrix4(m);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.userData.metres = true;
  return g;
}
// Shrink a texture for smaller tiers.
function shrinkTex(t, max) {
  const im = t?.image; if (!im || !max || Math.max(im.width, im.height) <= max) return;
  const k = max / Math.max(im.width, im.height), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im.close?.(); t.image = c; t.needsUpdate = true;
}
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
async function openPack(path, R, q) {
  let P = packs.get(path);
  if (!P) {
    P = { users: 0, models: {}, own: [] }; packs.set(path, P);
    P.ready = (async () => {
      const gl = await assets.gltf(path); gl.scene.updateMatrixWorld(true);
      const seen = new Set(), max = q.detail <= 1 ? 512 : q.detail === 2 ? 1024 : 2048;
      for (const node of gl.scene.children) {
        const parts = [], inv = node.matrixWorld.clone().invert(), box = new THREE.Box3();
        node.traverse(n => {
          if (!n.isMesh) return;
          const g = flatGeo(n.geometry, _m.multiplyMatrices(inv, n.matrixWorld), true); n.geometry.dispose();
          g.computeBoundingBox(); box.union(g.boundingBox); P.own.push(g);
          const hit = /^srf_([a-z_0-9]+?)(?:__(.*))?$/.exec(n.material.name || '');
          let mat = n.material;
          // Faces that take a runtime texture want v pointing up.
          if (hit) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
          if (!hit && !seen.has(mat)) {
            seen.add(mat); P.own.push(mat);
            const x = { ...(mat.userData || {}) };
            for (const k of MAPS) { const t = mat[k]; if (t && !seen.has(t)) { seen.add(t); shrinkTex(t, max); t.anisotropy = q.aniso || 4; P.own.push(t); } }
            if (x.cut || mat.alphaTest > 0 || (mat.transparent && x.kind === 'foliage')) { mat.transparent = false; mat.alphaTest = x.cut || 0.45; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
            if (x.glowK) mat.emissiveIntensity = x.glowK;
            if (x.shadow === 0 || x.shadow === false) mat.userData.noShadow = true;
            if (x.vc) mat.vertexColors = true;
            if (x.treat !== 0 && x.treat !== false) { const t = { gltf: true }; for (const k of ['kind', 'wear', 'dirt', 'imperfections', 'scatter', 'scatterColor', 'trans', 'sway', 'dust', 'rim', 'reflect']) if (x[k] !== undefined) t[k] = x[k]; if (x.leaf) Object.assign(t, leafTreat(x.leaf === 1 ? 0 : x.leaf)); R.treat?.(mat, t); }
          }
          const p = hit ? { ...(mat.userData || {}) } : {}; if (hit && g.attributes.color) p.vertexColors = true;
          parts.push({ g, srf: hit ? hit[1] : null, tag: hit?.[2] || mat.name, p, mat, packed: !hit });
        });
        parts.box = box; parts.size = box.getSize(new THREE.Vector3()).toArray(); parts.data = node.userData || {};
        P.models[node.name] = parts;
      }
    })().catch(e => { console.warn('pack missing', path, e.message); });
  }
  P.users++; await P.ready; return P;
}
function closePack(path) {
  const P = packs.get(path); if (!P || --P.users > 0) return;
  packs.delete(path); for (const o of P.own) o.dispose?.(); assets.forget?.(k => k === path);
}

function inCell(g, [u0, v0, u1, v1]) {
  const c = (g.userData.cells ||= new Map()), key = `${u0},${v0},${u1},${v1}`;
  let o = c.get(key);
  if (!o) {
    o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index);
    const a = g.attributes.uv, f = new Float32Array(a.count * 2);
    for (let i = 0; i < a.count; i++) { f[i * 2] = u0 + (u1 - u0) * a.getX(i); f[i * 2 + 1] = v0 + (v1 - v0) * a.getY(i); }
    o.setAttribute('uv', new THREE.BufferAttribute(f, 2)); c.set(key, o);
  }
  return o;
}
// Foliage cards keep their authored normals on both sides, so a crown shades as one mass.
export function leafTreat(sway = 0, o = {}) {
  const hook = { key: 'leaf' + sway, normal: '#ifdef DOUBLE_SIDED\nif (!gl_FrontFacing) normal = -normal;\n#endif\n' };
  if (sway) hook.vbegin = `{ vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
#ifdef USE_INSTANCING
wp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#endif
float ph = wp.x * 0.7 + wp.z * 0.9 + wp.y * 0.5; float a = sin(hgTime * 1.3 + ph) * 0.7 + sin(hgTime * 3.7 + ph * 4.0) * 0.3;
transformed += vec3(a, a * 0.4, a * 0.6) * ${(0.02 * sway).toFixed(4)} * min(length(hgWind) * 1.5, 1.5); }`;
  return { kind: 'none', scatter: 0.5, trans: 0.6, scatterColor: '#c8e070', ...o, hook };
}

// A cell of an atlas given in pixels from the top left, as [u0, v0, u1, v1].
export const cellOf = (W, H, x, y, w, h, e = 1) => [(x + e) / W, 1 - (y + h - e) / H, (x + w - e) / W, 1 - (y + e) / H];

// Relief surfaces clip their own silhouettes, so their boxes stay sharp.
const RELIEF = new Set(['brick', 'stucco', 'sandstone', 'limestone', 'rock', 'hedge', 'pavers', 'sidewalk', 'gravel', 'roof_tile', 'wood_panel', 'corrugated', 'plaster_rough']);

// ---------------------------------------------------------------- the builder
export class Kit {
  constructor(ctx, seed = 1) {
    Object.assign(this, { R: ctx.R, V: ctx.V, root: ctx.root, def: ctx.def, q: ctx.q || ctx.R.q, people: ctx.people, g: ctx.g });
    this.detail = this.q.detail ?? 2; this.lo = this.detail <= 1; this.min = this.detail === 0;
    this.rand = random(seed); this.batches = new Map(); this.mats = new Map(); this.own = []; this.stack = [new THREE.Matrix4()];
    this.ticks = []; this.lights = []; this.crowds = []; this.models = {}; this.chunk = 0; this.noShadow = false;
  }
  // ---- materials
  m(id, p) {
    if (id && (id.isMaterial || id.vc)) return id;
    if (typeof p === 'string' || typeof p === 'number') p = { color: p };
    p ||= {};
    const key = id + JSON.stringify(p); let m = this.mats.get(key);
    if (!m) { const real = this.R.geo || !EXTRA[id] ? id : EXTRA[id]; m = this.R.surface(real, p); this.mats.set(key, m); }
    return m;
  }
  // Many tints of one surface in a single draw call.
  vc(id, color, p = {}) {
    const key = 'vc' + id + JSON.stringify(p); let m = this.mats.get(key);
    if (!m) {
      m = this.R.surface(id, { color: '#ffffff', ...p, vertexColors: true });
      if (!m.vertexColors) { m = m.clone(); m.vertexColors = true; this.own.push(m); }
      this.mats.set(key, m);
    }
    return { vc: true, mat: m, c: rgb(color) };
  }
  glow(color, k = 2) { return this.m('emissive', { color, glowK: k }); }
  neon(color, k = 5) { return this.m('neon', { color, glowK: k }); }
  // A material of our own, given the shared treatment.
  custom(o, t = {}) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6, ...o }); this.own.push(m);
    if (o.map && !o.map.userData.shared) this.own.push(o.map);
    return t === false ? m : (this.R.treat?.(m, t) || m);
  }
  // Painted sign or picture. o: { glow, rough, alpha, cut, px, double }
  sign(key, w, h, draw, o = {}) {
    const px = Math.min(o.px || 512, this.min ? 128 : this.lo ? 512 : 1024), sc = px / Math.max(w, h);
    const ck = 'sign' + key + JSON.stringify(o); if (key && this.mats.has(ck)) return this.mats.get(ck);
    const t = canvasTex(key && `${key}@${px}`, Math.max(8, Math.round(w * sc)), Math.max(8, Math.round(h * sc)), draw, { repeat: o.repeat });
    const p = { map: t, roughness: o.rough ?? 0.6, metalness: o.metal || 0 };
    if (o.glow) { p.emissive = new THREE.Color(0xffffff); p.emissiveMap = t; p.emissiveIntensity = o.glow; p.color = new THREE.Color(0.25, 0.25, 0.25); }
    if (o.alpha) { p.transparent = !o.cut; p.alphaTest = o.cut ? 0.45 : 0.02; p.depthWrite = !!o.cut; }
    if (o.double) p.side = THREE.DoubleSide;
    const m = this.custom(p, o.glow || o.alpha ? false : { kind: o.kind || 'paper', wear: 0.3, dirt: 0.3 }); if (key) this.mats.set(ck, m); return m;
  }
  text(s, w, h, o = {}) {
    return this.sign(`t:${s}:${o.bg}:${o.fg}:${o.font}:${o.border}:${w}:${h}`, w, h, (c, W, H) => {
      if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); }
      if (o.border) { c.strokeStyle = o.border; c.lineWidth = H * 0.05; c.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H * 0.88); }
      const rows = s.split('\n'), px = (H / rows.length) * (o.size || 0.62);
      rows.forEach((r, i) => label(c, r, W / 2, H * (i + 0.5) / rows.length + px * 0.04, px, o.fg || '#fff', { font: o.font, weight: o.weight, max: W * 0.9, glow: o.neon ? o.fg : null }));
    }, { glow: o.glow, alpha: !o.bg, px: o.px || 512, double: o.double });
  }

  // ---- transforms
  get M() { return this.stack[this.stack.length - 1]; }
  at(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) {
    _e.set(rx, ry || 0, rz, 'YXZ'); _q.setFromEuler(_e);
    const m = new THREE.Matrix4().compose(_v.set(x, y, z), _q, Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s)).premultiply(this.M);
    this.stack.push(m); fn(this); this.stack.pop(); return this;
  }
  world(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }

  // ---- adding geometry
  add(g, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    mat = this.m(mat); let col = null; if (mat.vc) { col = mat.c; mat = mat.mat; }
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s)).premultiply(this.M);
    let key = mat.uuid + (this.noShadow ? 'n' : '');
    if (this.chunk) key += ':' + Math.floor(_m.elements[14] / this.chunk);
    let b = this.batches.get(key); if (!b) this.batches.set(key, b = { mat, P: [], N: [], U: [], C: [], I: [], n: 0, cast: !this.noShadow });
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, gc = g.attributes.color, e = _m.elements, tk = mat.userData.tile ? 1 / mat.userData.tile : 1; _n.getNormalMatrix(_m); const ne = _n.elements;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      b.P.push(e[0] * X + e[4] * Y + e[8] * Z + e[12], e[1] * X + e[5] * Y + e[9] * Z + e[13], e[2] * X + e[6] * Y + e[10] * Z + e[14]);
      const a = n.getX(i), c = n.getY(i), d = n.getZ(i), nx = ne[0] * a + ne[3] * c + ne[6] * d, ny = ne[1] * a + ne[4] * c + ne[7] * d, nz = ne[2] * a + ne[5] * c + ne[8] * d, l = Math.hypot(nx, ny, nz) || 1;
      b.N.push(nx / l, ny / l, nz / l); b.U.push(uv ? uv.getX(i) * tk : 0, uv ? uv.getY(i) * tk : 0);
      if (col) { if (gc) b.C.push(col[0] * gc.getX(i), col[1] * gc.getY(i), col[2] * gc.getZ(i)); else b.C.push(col[0], col[1], col[2]); }
      else if (mat.vertexColors) { if (gc) b.C.push(gc.getX(i), gc.getY(i), gc.getZ(i)); else b.C.push(1, 1, 1); }
    }
    const flip = _m.determinant() < 0, idx = g.index, cnt = idx ? idx.count : p.count;
    for (let i = 0; i < cnt; i += 3) { const A = idx ? idx.getX(i) : i, B = idx ? idx.getX(i + 1) : i + 1, C = idx ? idx.getX(i + 2) : i + 2; if (flip) b.I.push(b.n + A, b.n + C, b.n + B); else b.I.push(b.n + A, b.n + B, b.n + C); }
    b.n += p.count; return this;
  }
  // Box standing on y.
  box(mat, x, y, z, w, h, d, o = {}) {
    if (w <= 0 || h <= 0 || d <= 0) return this;
    const lo = Math.min(w, h, d), b = this.min ? 0 : o.b ?? (lo > 0.04 && !RELIEF.has(typeof mat === 'string' ? mat : mat.userData?.surface) ? Math.min(0.012, lo * 0.15) : 0);
    return this.add(boxGeo(w, h, d, b), mat, x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0);
  }
  // Box between two corners.
  span(mat, x0, y0, z0, x1, y1, z1, o) { return this.box(mat, (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o); }
  cyl(mat, x, y, z, r, h, o = {}) { return this.add(cylGeo(o.rt ?? r, r, h, o.seg || (this.lo ? 8 : r > 1 ? 32 : r > 0.2 ? 20 : 12), o.open), mat, x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0); }
  ball(mat, x, y, z, r, s = 1, seg) { return this.add(ballGeo(r, seg || (this.lo ? 8 : 14), seg ? seg >> 1 : this.lo ? 6 : 10), mat, x, y, z, 0, 0, 0, s); }
  lathe(mat, x, y, z, pts, seg) { return this.add(latheGeo(pts, seg || (this.lo ? 10 : 24)), mat, x, y, z); }
  torus(mat, x, y, z, r, t, o = {}) { return this.add(cached(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 6, 32)), mat, x, y, z, o.ry || 0, o.rx ?? PI / 2, 0); }
  tube(mat, pts, r, seg) { return this.add(tubeGeo(pts, r, seg || 6), mat); }
  // A rod between two points.
  rod(mat, a, b, r, seg = 6) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1)).premultiply(this.M);
    this.stack.push(m); this.add(cylGeo(r, r, r3(L), seg, true), mat); this.stack.pop(); return this;
  }
  ext(mat, pts, depth, x = 0, y = 0, z = 0, o = {}) { return this.add(extrudeGeo(pts, depth, this.min ? 0 : o.b || 0, o.holes), mat, x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); }
  // Horizontal slab from an outline in (x, z).
  slab(mat, pts, y, h, o = {}) { return this.add(extrudeGeo(pts.map(p => [p[0], -p[1]]), h, this.min ? 0 : o.b || 0, (o.holes || []).map(H => H.map(p => [p[0], -p[1]]))), mat, 0, y + h / 2, 0, 0, -PI / 2); }
  // Upright quad facing +Z, centred on x, standing on y. UVs 0..1 unless o.m.
  quad(mat, x, y, z, w, h, o = {}) {
    const [u0, v0, u1, v1] = o.cell || [0, 0, o.m ? w : o.su || 1, o.m ? h : o.sv || 1];
    const g = geo([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [u0, v0, u1, v0, u1, v1, u0, v1], [0, 1, 2, 0, 2, 3]);
    return this.add(g, mat, x, y, z, o.ry || 0, o.rx || 0, o.rz || 0);
  }
  // Many small pictures in one texture. Returns { mat, cell(i) } for quad(..., { cell }).
  atlas(key, cols, rows, cw, ch, draw, o = {}) {
    const mat = this.sign(key, cols * cw, rows * ch, (c, W, H) => {
      const w = W / cols, h = H / rows;
      for (let i = 0; i < cols * rows; i++) { c.save(); c.translate((i % cols) * w, Math.floor(i / cols) * h); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(c, w, h, i); c.restore(); }
    }, { px: 1024, ...o });
    const e = 0.002;
    return { mat, cell: i => { i = ((i % (cols * rows)) + cols * rows) % (cols * rows); const x = i % cols, y = rows - 1 - Math.floor(i / cols); return [x / cols + e, y / rows + e, (x + 1) / cols - e, (y + 1) / rows - e]; } };
  }
  // A smooth sheet through fn(u, v) -> [x, y, z]. Faces +Z when u runs +X and v runs +Y.
  grid(mat, nu, nv, fn, o = {}) {
    const P = [], U = [], I = [], su = o.su || 1, sv = o.sv || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...fn(i / nu, j / nv)); U.push(i / nu * su, j / nv * sv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; if (o.flip) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
    return this.add(geo(P, null, U, I), mat);
  }
  // A disc or ring lying flat.
  disc(mat, x, y, z, r, o = {}) {
    const g = o.inner ? new THREE.RingGeometry(o.inner, r, o.seg || 48, 1) : new THREE.CircleGeometry(r, o.seg || 48);
    g.rotateX(o.down ? PI / 2 : -PI / 2); if (!o.fit) metre(g, r * 2, r * 2);
    return this.add(g, mat, x, y, z);
  }
  // A beam of square section between two points.
  beam(mat, a, b, w, h = w) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 1e-4) return this;
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, Math.abs(d.y) > L * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    m.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).premultiply(this.M);
    this.stack.push(m); this.add(boxGeo(w, h, r3(L), 0), mat); this.stack.pop(); return this;
  }
  // Many copies of one model, drawn instanced. list: [[x, y, z, ry, s]]
  instances(name, list, swap = {}, o = {}) {
    const parts = this.models[name]; if (!parts || !list.length) return;
    if (list.length < 6 || this.min) { for (const [x, y, z, ry, s] of list) this.model(name, x, y, z, ry, s ?? 1, swap); return; }
    for (const p of parts) {
      const w = swap[p.tag]; if (w === null) continue;
      let mat = Array.isArray(w) ? w[0] : this.partMat(p, swap); if (mat.vc) mat = mat.mat;
      const g = (Array.isArray(w) ? inCell(p.g, w[1]) : p.g).clone(); g.userData.metres = true; g.computeBoundingBox(); g.computeBoundingSphere();
      if (mat.userData.tile) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / mat.userData.tile, uv.getY(i) / mat.userData.tile); }
      const im = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(([x, y, z, ry = 0, s = 1, tint], i) => { _q.setFromEuler(_e.set(0, ry, 0, 'YXZ')); im.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s))); if (tint !== undefined) im.setColorAt(i, new THREE.Color(tint)); });
      im.computeBoundingSphere(); im.computeBoundingBox();
      im.castShadow = o.cast !== false && !mat.transparent && !mat.userData.noShadow; im.receiveShadow = true;
      this.root.add(im); this.own.push(g, im);
    }
  }
  // Flat rectangle facing up (or down).
  floor(mat, x0, z0, x1, z1, y = 0, o = {}) {
    const w = x1 - x0, d = z1 - z0, s = o.down ? -1 : 1, k = o.uv || 1;
    const U = o.fit ? [0, 1, w && 1, 1, 1, 0, 0, 0] : [x0 * k, -z0 * k, x1 * k, -z0 * k, x1 * k, -z1 * k, x0 * k, -z1 * k];
    const g = geo([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], [0, s, 0, 0, s, 0, 0, s, 0, 0, s, 0], U, o.down ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    return this.add(g, mat);
  }
  // A model from a Blender kit. swap: { tag: material }
  model(name, x = 0, y = 0, z = 0, ry = 0, s = 1, swap = {}) {
    const parts = this.models[name]; if (!parts) return false;
    for (const p of parts) {
      const w = swap[p.tag]; if (w === null) continue;
      // [material, [u0, v0, u1, v1]] maps a 0..1 face onto one cell of an atlas.
      if (Array.isArray(w)) this.add(inCell(p.g, w[1]), w[0], x, y, z, ry, 0, 0, s);
      else this.add(p.g, this.partMat(p, swap), x, y, z, ry, 0, 0, s);
    }
    return true;
  }
  partMat(p, swap) { return swap[p.tag] || (p.tag === 'petal' ? this.roses() : swap[p.srf]) || (p.srf ? this.m(p.srf, p.p) : p.mat); }
  roses(color = '#ffffff') {
    const key = 'roses' + color; let m = this.mats.get(key);
    if (!m) { m = this.custom({ map: roseTex(), color, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, emissive: new THREE.Color(color), emissiveMap: roseTex(), emissiveIntensity: 0.12 }, { kind: 'none', scatter: 0.6, trans: 0.5, scatterColor: '#ffe8d0' }); this.mats.set(key, m); }
    return m;
  }
  async load(...paths) { for (const p of paths) Object.assign(this.models, await loadKit(p)); return this; }
  // Textured models for this set alone. `min` skips them, so callers keep a plain stand-in.
  async pack(path, o = {}) {
    if (this.detail < (o.from ?? 1)) return false;
    const P = await openPack(path, this.R, this.q); Object.assign(this.models, P.models);
    this.own.push({ dispose: () => closePack(path) });
    return Object.keys(P.models).length > 0;
  }
  // The cheaper version of a model on smaller tiers, or when asked.
  pick(name, cheap = this.detail < 3) { return cheap && this.models[name + '_lo'] ? name + '_lo' : name; }
  has(name) { return !!this.models[name]; }
  // A texture from assets/, sized for the tier.
  async tex(path, o = {}) {
    const max = o.max ? Math.min(o.max, this.detail <= 1 ? 512 : this.detail === 2 ? 1024 : 4096) : undefined;
    try { return await (this.R.texture ? this.R.texture(path, { srgb: true, repeat: true, ...(max ? { max } : {}), ...o, ...(max ? { max } : {}) }) : assets.texture(path, { srgb: o.srgb, repeat: o.repeat !== false })); }
    catch (e) { console.warn('texture missing', path, e.message); return null; }
  }
  // A material set written by art.pbr(): <path>_c, _n, _m and _h. o: { tile (metres per repeat), n, m, h, relief, kind, color, rough, ... }
  async pbr(path, o = {}) {
    const { tile = 1, n = true, m = true, h = false, relief, kind = 'plain', wear = 0.3, dirt = 0.3, fallback, treat = {}, bump = 1, ...rest } = o;
    const [c, nor, orm, ht] = await Promise.all([this.tex(path + '_c.webp'), n && !this.min ? this.tex(path + '_n.webp', { srgb: false }) : null, m && !this.min ? this.tex(path + '_m.webp', { srgb: false }) : null, h && !this.min ? this.tex(path + '_h.webp', { srgb: false }) : null]);
    if (!c) return this.m(fallback || 'plaster');
    const p = { map: c, roughness: orm ? 1 : 0.7, metalness: orm ? 1 : 0, ...rest };
    if (nor) { p.normalMap = nor; p.normalScale = new THREE.Vector2(bump, bump); }
    if (orm) { p.aoMap = orm; p.roughnessMap = orm; p.metalnessMap = orm; }
    const mat = this.custom(p, { kind, wear, dirt, ...(ht && relief ? { relief, height: ht } : {}), ...treat });
    mat.userData.tile = tile; return mat;
  }
  // A picture from assets/ as a material. o: { glow, cut, alpha, double, rough, color, kind, repeat }
  async pic(path, o = {}) {
    const t = await this.tex(path, { repeat: !!o.repeat, ...(o.max ? { max: o.max } : {}) }); if (!t) return this.m('paper');
    const p = { map: t, roughness: o.rough ?? 0.7, metalness: o.metal || 0, color: new THREE.Color(o.color || '#ffffff') };
    if (o.glow) { p.emissive = new THREE.Color(0xffffff); p.emissiveMap = t; p.emissiveIntensity = o.glow; p.color.multiplyScalar(o.lit ?? 0.25); }
    if (o.cut) { p.alphaTest = o.cut === true ? 0.45 : o.cut; p.side = THREE.DoubleSide; }
    if (o.alpha) { p.transparent = true; p.depthWrite = false; p.opacity = o.opacity ?? 1; }
    if (o.double) p.side = THREE.DoubleSide;
    return this.custom(p, o.treat === false || (o.glow && !o.treat) ? false : { kind: o.kind || 'paper', wear: 0, dirt: 0.2, ...(o.treat || {}) });
  }
  // Cut-out foliage or flowers from assets/.
  async leaves(path, o = {}) {
    const t = await this.tex(path, { repeat: false, ...(o.max ? { max: o.max } : {}) }); if (!t) return this.m('foliage');
    const m = this.custom({ map: t, alphaTest: o.cut || 0.45, side: THREE.DoubleSide, roughness: o.rough ?? 0.75, color: new THREE.Color(o.color || '#ffffff'), vertexColors: !!o.vc }, leafTreat(o.sway || 0, o.treat));
    if (o.lift) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = t; m.emissiveIntensity = o.lift; }
    return m;
  }
  // A photographic backdrop that carries its own light.
  async backdrop(path, k = 1, o = {}) {
    const t = await this.tex(path, { repeat: !!o.repeat, max: o.max || 2048 }); if (!t) return this.m('plaster', '#202020');
    const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(o.color || '#ffffff').multiplyScalar(k), fog: !!o.fog, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
    if (o.cut) { m.alphaTest = o.cut; m.side = THREE.DoubleSide; }
    if (o.alpha) { m.transparent = true; m.depthWrite = false; }
    if (o.vc) m.vertexColors = true;
    m.userData.noShadow = true; this.own.push(m); return m;
  }
  // A cluster of crossed cards showing one cell, centred on x, y, z.
  cluster(mat, cell, x, y, z, w, h = w, n = 3, o = {}) {
    const [u0, v0, u1, v1] = cell, a0 = o.ry ?? this.rand() * TAU, tilt = o.tilt ?? 0.25;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * PI, t = (i % 2 ? 1 : -1) * tilt, P = [], N = [];
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = sx * w / 2, ly = sy * h / 2, lz = ly * t;
        const px = lx * Math.cos(a) + lz * Math.sin(a), pz = -lx * Math.sin(a) + lz * Math.cos(a);
        P.push(px, ly, pz); _v.set(px / w + Math.sin(a) * 0.3, ly / h + (o.up ?? 0.5), pz / w + Math.cos(a) * 0.3).normalize(); N.push(_v.x, _v.y, _v.z);
      }
      this.add(geo(P, N, [u0, v0, u1, v0, u1, v1, u0, v1], [0, 1, 2, 0, 2, 3]), mat, x, y, z);
    }
    return this;
  }
  flat(fn) { const w = this.noShadow; this.noShadow = true; fn(this); this.noShadow = w; return this; }

  // Merge everything collected so far.
  flush(parent = this.root) {
    for (const b of this.batches.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.U, 2));
      g.setIndex(b.n > 65535 ? new THREE.Uint32BufferAttribute(b.I, 1) : new THREE.Uint16BufferAttribute(b.I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.metres = true;
      if (b.C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(b.C, 3));
      const mesh = new THREE.Mesh(g, b.mat), clear = b.mat.transparent;
      mesh.castShadow = b.cast && !clear && !this.min && !b.mat.userData.noShadow; mesh.receiveShadow = !clear; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh); this.own.push(g);
    }
    this.batches.clear(); return parent;
  }
  // Build a separate movable group.
  group(fn, parent = this.root) {
    const keep = this.batches, st = this.stack, ch = this.chunk; this.batches = new Map(); this.stack = [new THREE.Matrix4()]; this.chunk = 0;
    const grp = new THREE.Group(); fn(this, grp); this.flush(grp);
    this.batches = keep; this.stack = st; this.chunk = ch; if (parent) parent.add(grp); return grp;
  }

  // Wrappers over the renderer's mouldings, with plain stand-ins.
  trim(mat, x, y, z, len, prof = 'base', w = 0.03, h = 0.12, ry = 0) {
    if (len < 0.02) return this;
    if (this.R.geo && !this.min) return this.add(cached(`tr${r3(len)}${prof}${w}${h}`, () => this.R.geo.trim(len, prof, { w, h })), mat, x, y, z, ry);
    return this.at(x, y, z, ry, () => this.box(mat, 0, 0, w / 2, len, h, w, { b: 0 }));
  }
  ring(mat, x0, z0, x1, z1, y, prof = 'crown', w = 0.15, h = 0.18) { // inward-facing moulding around a room
    if (this.R.geo && !this.min) return this.add(this.R.geo.moulding([[x0, y, z1], [x0, y, z0], [x1, y, z0], [x1, y, z1]], prof, { w, h, closed: true }), mat);
    return this;
  }
  frame(mat, x, y, z, w, h, t = 0.06, o = {}) { // centred on x, y
    if (this.R.geo && !this.min) return this.add(cached(`fr${r3(w)}${r3(h)}${t}${o.prof}${o.open}${o.d}`, () => this.R.geo.frame(w, h, o.prof || 'casing', { t, d: o.d, open: o.open })), mat, x, y, z, o.ry || 0);
    return this.at(x, y, z, o.ry || 0, () => { this.box(mat, 0, h / 2 - t, 0.01, w, t, 0.02); if (!o.open) this.box(mat, 0, -h / 2, 0.01, w, t, 0.02); for (const s of [-1, 1]) this.box(mat, s * (w - t) / 2, -h / 2, 0.01, t, h, 0.02); });
  }
  panel(mat, x, y, z, w, h, o = {}) { // standing on y
    if (this.R.geo && !this.lo) return this.add(cached(`pn${r3(w)}${r3(h)}${o.cols}${o.rows}${o.style}`, () => this.R.geo.panel(w, h, o)), mat, x, y + h / 2, z, o.ry || 0);
    return this.at(x, y, z, o.ry || 0, () => this.box(mat, 0, 0, 0.015, w, h, 0.03, { b: 0 }));
  }
  drape(mat, x, y, z, w, h, o = {}) { // hanging from y
    if (this.R.geo) return this.add(cached(`dr${r3(w)}${r3(h)}${o.amp}${o.folds}`, () => this.R.geo.drape(w, h, o)), mat, x, y, z, o.ry || 0);
    return this.quad(mat, x, y - h, z, w, h, { ry: o.ry, m: true });
  }
  column(mat, x, y, z, r, h) { return this.R.geo ? this.add(cached(`co${r}${h}`, () => this.R.geo.column(r, h, { seg: this.lo ? 12 : 28 })), mat, x, y, z) : this.cyl(mat, x, y, z, r, h); }
  soft(mat, x, y, z, w, h, d, r = 0.05, o = {}) { // rounded cushion
    if (this.lo) return this.box(mat, x, y, z, w, h, d, { ...o, b: r });
    const g = cached(`so${r3(w)}${r3(h)}${r3(d)}${r}`, () => { const G = new THREE.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)); if (this.R.geo) this.R.geo.metreUV(G); return G; });
    return this.add(g, mat, x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0);
  }

  // ---- light and life
  light(pos, color = '#ffd9a0', power = 10, range = 12, o = {}) {
    if (!this.R.geo && this.lights.length >= (this.q.lights ?? 8)) return { set() {}, remove() {} };
    const d = { type: o.type || (o.at ? 'spot' : 'point'), pos: this.world(...pos), color, power, range };
    if (o.at) { d.at = this.world(...o.at); d.angle = o.angle ?? 0.7; d.penumbra = o.pen ?? 0.7; }
    for (const k of ['shadow', 'flicker', 'glow', 'priority', 'bake', 'keep', 'motivate']) if (o[k] !== undefined) d[k] = o[k];
    const l = this.R.light(d) || { set() {}, remove() {} };
    this.lights.push(l); return l;
  }
  env(o) { this.R.setEnv?.(o); }
  shaft(from, to, size, color = '#fff0d0', power = 0.4, o = {}) { if (!this.min) try { return this.R.shaft?.({ from: this.world(...from), to: this.world(...to), ...(Array.isArray(size) ? { size } : { radius: size }), color, power, ...o }); } catch {} }
  decal(kind, pos, normal = [0, 1, 0], p = {}) {
    if (this.min) return;
    const at = this.world(...pos), n = this.stack.length > 1 ? _v.set(...normal).transformDirection(this.M).toArray() : normal;
    try { return this.R.decal?.(kind, at, n, p); } catch {}
  }
  // A strip decal along the ground from a to b.
  strip(kind, a, b, w = 0.4, o = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / (o.seg || 6))), turn = Math.atan2(-dx, -dz);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.decal(kind, [a[0] + dx * t, o.y || 0, a[1] + dz * t], [0, 1, 0], { size: [w, L / n], turn, opacity: o.opacity, color: o.color }); }
  }
  scatter(kinds, n, [x0, z0, x1, z1], o = {}) { for (let i = 0; i < n; i++) this.decal(this.rand.pick(kinds), [this.rand.range(x0, x1), o.y || 0, this.rand.range(z0, z1)], [0, 1, 0], { size: this.rand.range(o.min || 0.6, o.max || 1.6), turn: this.rand() * TAU, opacity: o.opacity ?? 0.7 }); }
  clutter(theme, area, p = {}) { try { return this.R.clutter?.(theme, area, { seed: this.rand.int(1, 999), ...p }); } catch (e) { console.warn(e); } }
  // Background extras. spots: [[x, z, heading, clip, y]] pins them in place; otherwise they fill o.area.
  crowd(n, o = {}, spots) {
    const { dodge, share, ...opt } = o; o = opt;
    n = Math.round(n * (share || [0, 0.4, 0.7, 1, 1.2])[this.detail]); if (spots) n = Math.min(n, spots.length);
    if (!n || !this.people?.crowd) return null;
    try {
      if (spots && !o.area) { const xs = spots.map(s => s[0]), zs = spots.map(s => s[1]); o = { ...o, area: [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1] }; }
      const c = this.people.crowd(n, { seed: this.rand.int(1, 999), ...o });
      if (c?.root) { this.root.add(c.root); this.crowds.push(c); }
      if (c) c.pinned = n;
      if (c?.set && spots) for (let i = 0; i < n; i++) { const [x, z, h, clip, y = 0] = spots[i]; c.set(i, [x, y, z], h, clip || 'idle'); }
      if (c?.set && spots && dodge) {
        // Step out of the way of a composed shot.
        const set = c.set.bind(c), now = spots.slice(0, n).map(([x, z, h, clip, y = 0]) => ({ p: [x, y, z], h, clip: clip || 'idle', off: false }));
        c.set = (i, p, h, clip) => { const e = now[i]; if (e) Object.assign(e, { p, h, clip }); set(i, e?.off ? [p[0], -60, p[2]] : p, h, clip); };
        let cuts = -1, t = 0;
        this.tick((dt, _, g) => {
          if (!g?.cam || ((t -= dt) > 0 && cuts === g.cam.cuts)) return; cuts = g.cam.cuts; t = 0.3;
          const s = g.cam.shotNow, fixed = s && !s.mount && !s.orbit && !s.path, p = fixed ? s.A.pos : g.cam.pos, l = fixed && !s.track ? s.A.look : g.cam.look;
          const still = g.director?.mode !== 'roam' && g.cam.mode !== 'chase', f = g.cam.focusAt || Math.hypot(l[0] - p[0], l[1] - p[1], l[2] - p[2]);
          let dx = l[0] - p[0], dz = l[2] - p[2]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
          const reachZ = Math.min(f, 12), slope = (l[1] - p[1]) / L, wide = Math.tan(g.cam.fov * Math.PI / 360);
          now.forEach((e, i) => {
            const ex = e.p[0] - p[0], ez = e.p[2] - p[2], u = ex * dx + ez * dz, q = Math.abs(ex * dz - ez * dx);
            const off = Math.hypot(ex, ez) < 0.9 || (still && u > 0 && u < reachZ - 0.7 && q < 0.45 + u * wide * 0.5 && p[1] + slope * u < e.p[1] + 2.1);
            if (off !== e.off) { e.off = off; set(i, off ? [e.p[0], -60, e.p[2]] : e.p, e.h, e.clip); }
          });
        });
      }
      return c;
    } catch (e) { console.warn(e); return null; }
  }
  tick(fn) { this.ticks.push(fn); }

  // Dress every prop in the plan with a table of builders.
  dress(table, list = this.def.props || []) {
    for (const [kind, x, z, f, w, h, d, o = {}] of list) {
      if (kind === 'solid') continue;
      const fn = table[kind]; if (!fn) { if (!o.skip) console.warn('no builder for', kind); continue; }
      this.at(x, o.y || 0, z, face(f), () => fn(this, w, h, d, o));
    }
  }
  // Finish and return the place API.
  done(api = {}) {
    this.flush(); let t = 0;
    return {
      ...api,
      update: (dt, g, rdt) => { t += dt; for (const f of this.ticks) f(dt, t, g); for (const c of this.crowds) c.update?.(dt, g); api.update?.(dt, g, rdt); },
      dispose: () => { api.dispose?.(); for (const c of this.crowds) c.dispose?.(); for (const o of this.own) o.dispose?.(); this.own = []; },
    };
  }
}
