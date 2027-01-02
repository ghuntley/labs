// Hero models: vehicles, aircraft and ships with textures baked for each of them
// (tests/cryptonomicon/art/land_bake.py). A set records where they go while it is built,
// keeping the collision of the model replaced, and the packs it needs load before it is shown.
import * as THREE from '../three.js';
import { LIB, model } from '../build.js';
import { loadPack } from '../assets.js';
import { patch, quality } from '../materials.js';
import { light, rimK, glf } from '../lighting.js';
import { T } from '../../../core/tuning.js';
import { lazyTex, cached } from './kit.js';
import { budget } from './budget.js';

export const PACKS = {
  motors: ['truck', 'truckus', 'jeep', 'car40', 'cart', 'truckburnt'],
  motors90: ['car90', 'humvee', 'jeepney', 'lorry', 'pigtruck'],
  planes: ['dakota', 'dakotap', 'p38p', 'zero'],
  fleet: ['warship', 'freighter', 'uboat', 'vmillion'],
  craft: ['workboat', 'pamboat', 'turret', 'wreck', 'liferaft', 'rov', 'vent', 'bollard'],
};
const PACK_OF = {};
for (const [p, l] of Object.entries(PACKS)) for (const n of l) PACK_OF[n] = p;
export const isHero = n => n in PACK_OF;

// Paint schemes. Bodies that take paint are baked mid grey.
export const PAINT = {
  car90: [0x6c1c1a, 0x2a3e58, 0xa8aaac, 0x2e4a3a, 0xd8d6d0, 0x26282c, 0x8a7a60],
  car40: [0x1c2028, 0x4a1c1a, 0x24382c, 0x2a3448],
  lorry: [0x2e5a8a, 0xa8a8a4, 0x8a3228, 0x3a6a48],
  pigtruck: [0x3e6a8a],
  liferaft: [0x6a6a58],
};
const OLD_TINT = { 0xffffff: 0, 0x6080ff: 1, 0x7090ff: 1, 0x888888: 2, 0x80c080: 3, 0x80a080: 3, 0xc08060: 6 };
const ALLIED = new Set(['shanghai', 'med', 'docks']);
// wheels on the ground: [lift, pitch]
const PARKED = { dakotap: [2.13, -0.212], p38p: [1.6, 0] };

const pick = (n, i) => { const l = PAINT[n]; return l ? l[((i % l.length) + l.length) % l.length] : null; };

// Which model and paint stand in for `name` in a set. Returns null to keep the original.
export function choose(name, { set, era = 40, v = {}, tint, i = 0, parked = false } = {}) {
  let n = name, paint = null, k = 1;
  if (name === 'truck') {
    if (tint === 0x403830 || (set === 'jungle' && v.burnt)) n = 'truckburnt';
    else if (era === 90) n = 'lorry';
    else if (ALLIED.has(set)) n = 'truckus';
    else if (set === 'jungle') paint = 0x6a5c3c;
  } else if (name === 'humvee' && set === 'road') n = 'jeepney';
  else if (name === 'dakota' && parked) n = 'dakotap';
  else if (name === 'p38' && parked) n = 'p38p';
  else if (name === 'zero' && tint) k = 0.25;
  else if (name === 'vmillion' && set === 'dive') n = 'wreck';
  else if (name === 'workboat' && (set === 'deck' || set === 'docks')) n = 'freighter';
  else if (name === 'warship' && set === 'deck' && v.kind === 'cargo') n = 'freighter';
  else if (name === 'turret' && tint === 0x706860) k = 0.6;
  if (!isHero(n)) return null;
  if (PAINT[n]) paint = n === 'liferaft' && tint ? tint : pick(n, tint in OLD_TINT ? OLD_TINT[tint] : i);
  return { n, paint, k, park: PARKED[n] || null, s: n === 'freighter' && name === 'workboat' ? 0.3 : 1 };
}

// The same choice along a driving course. role: 'ride', 'lead' or 'obs'.
export function onCourse(name, C, era, role, i = 0) {
  const modern = era === 90 || C.land === 'highway' || C.land === 'pass' || !!C.chase;
  if (name === 'truck') return modern ? (role === 'lead' ? 'pigtruck' : 'lorry') : role === 'ride' ? 'truckus' : 'truck';
  if (name === 'jeep' && modern) return 'jeepney';
  if (name === 'car90' && C.chase && i % 2) return 'jeepney';
  return name;
}

// ---------------------------------------------------------------- material
function heroMat(pack) {
  return cached('hero' + pack, () => {
    const lite = !!quality().lite;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
    lazyTex(`${pack}.webp`, { fill: [90, 90, 85, 255] }).use(t => { m.map = t; });
    const nrm = lazyTex(`${pack}_n.webp`, { srgb: false, fill: [128, 128, 0, 255] }), arm = lazyTex(`${pack}_r.webp`, { srgb: false, fill: [255, 160, 0, 255] });
    return patch(m, `landhero${lite}`, sh => {
      sh.uniforms.tN = nrm; sh.uniforms.tA = arm;
      sh.fragmentShader = 'uniform sampler2D tN, tA; uniform float uWet;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `vec3 hn = texture2D(tN, vMapUv).xyz, ha = texture2D(tA, vMapUv).xyz;
          // vertex colour repaints masked areas; below zero it darkens the whole model
          float whole = step(vColor.r, -0.001);
          diffuseColor.rgb *= mix(mix(vec3(1.0), vColor.rgb, saturate(hn.b * 2.0)), -vColor.rgb, whole) * (1.0 - 0.25 * uWet);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(ha.g, min(ha.g, 0.25), uWet * 0.6), 0.06, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = ha.b;')
        .replace('#include <normal_fragment_maps>', lite ? '' : `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T_ = p2 * du1.x + p1 * du2.x, B_ = p2 * du1.y + p1 * du2.y;
          float im = inversesqrt(max(max(dot(T_, T_), dot(B_, B_)), 1e-20)); vec2 t = hn.xy * 2.0 - 1.0; normal = normalize(normal + (T_ * t.x - B_ * t.y) * im); }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * saturate((hn.b - 0.7) / 0.3) * ${glf(lite ? 0.5 : T.heroLampK)};`);
      light(sh, { lean: lite, rim: true, pre: `lxAO = ha.r; lxRim = ${glf(rimK(0.4))};` });
    });
  });
}

// ---------------------------------------------------------------- packs
const loaded = new Map(), jobs = new Map();
export function unpackHero(pk, name, light_ = false) {
  const d = pk.meta.models[name], s = light_ ? 'l' : '', [vo, vn] = d['v' + s], [io, inn] = d['i' + s];
  const P = pk.u16(pk.meta.p), N = pk.i8(pk.meta.n), U = pk.u16(pk.meta.uv), I = pk.u16(pk.meta.i);
  const p = new Float32Array(vn * 3), n = new Float32Array(vn * 3), uv = new Float32Array(vn * 2);
  for (let i = 0; i < vn * 3; i++) { const k = i % 3; p[i] = d.lo[k] + P[vo * 3 + i] / 65520 * d.ext[k]; n[i] = N[vo * 3 + i] / 126; }
  const [cu, cv, cw, ch] = d.cell; for (let i = 0; i < vn * 2; i += 2) { uv[i] = cu + U[vo * 2 + i] / 65520 * cw; uv[i + 1] = cv + U[vo * 2 + i + 1] / 65520 * ch; }
  return { name, pack: PACK_OF[name], p, n, uv, i: I.slice(io, io + inn), size: d.ext, lo: d.lo, marks: d.marks || {}, paint: d.paint ? new THREE.Color().setRGB(...d.paint, THREE.SRGBColorSpace) : null, geos: new Map() };
}
export function loadHeroes(names) {
  const packs = new Set(names.map(n => PACK_OF[n]).filter(Boolean)), lite = !budget().hero;
  return Promise.all([...packs].map(p => {
    heroMat(p);
    const key = p + lite;
    if (!jobs.has(key)) jobs.set(key, loadPack(`ext/land/${p}.bin`).then(pk => { for (const n of PACKS[p]) if (pk.meta.models[n]) { loaded.set(n + lite, unpackHero(pk, n, lite)); if (!lite) loaded.set(n + true, unpackHero(pk, n, true)); } }).catch(e => { jobs.delete(key); console.warn(e); }));
    return jobs.get(key);
  }));
}
const get = (n, far) => loaded.get(n + (!budget().hero || !!far)) || loaded.get(n + true);

function shade(h, paint, k = 1) {
  if (k < 1) return [-k, -k, -k];
  if (paint == null || !h.paint) return [1, 1, 1];
  const c = new THREE.Color(paint); return [c.r / h.paint.r, c.g / h.paint.g, c.b / h.paint.b];
}
function geometry(p, n, uv, c, i) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
function solo(h, paint) {
  const key = paint ?? -1;
  if (!h.geos.has(key)) {
    const [r, g, b] = shade(h, paint), c = new Float32Array(h.p.length);
    for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = g; c[i + 2] = b; }
    h.geos.set(key, geometry(h.p, h.n, h.uv, c, h.i));
  }
  return h.geos.get(key);
}

// A free-standing model, falling back on the library while its pack is missing.
export function hero(name, { paint, i = 0, or = name, far = false, shadow = true } = {}) {
  const h = get(name, far); if (!h) return model(or, { shadow });
  const m = new THREE.Mesh(solo(h, paint ?? pick(name, i)), heroMat(h.pack));
  m.castShadow = shadow; m.receiveShadow = true; m.userData.shared = true; m.userData.def = { name, marks: h.marks, size: h.size };
  return m;
}

// ---------------------------------------------------------------- sets
// Redirects placements of replaced models in this set's batches.
export function claim(S, ctx = {}) {
  const list = S.heroes = []; let count = S.seed || 0;
  for (const b of [S.b, S.far]) {
    const put = b.put.bind(b);
    b.put = (name, x = 0, y = 0, z = 0, ry = 0, s = 1, o = {}) => {
      if (S.indoor) return put(name, x, y, z, ry, s, o);
      const c = o.hero ? { n: o.hero, paint: o.paint ?? pick(o.hero, count++), k: o.k ?? 1, park: PARKED[o.hero] } : choose(name, { set: S.name, era: S.era, v: S.v, tint: o.tint, i: count, parked: true, ...ctx });
      if (!c) return put(name, x, y, z, ry, s, o);
      count++;
      let rx = o.rx || 0;
      if (c.park) { y = y - (o.y ?? y) + c.park[0]; rx = c.park[1]; }
      b.push(x, y, z, ry, rx, o.rz || 0, c.s && c.s !== 1 ? s * c.s : s); const M = b.M.clone(); b.pop();
      const d = LIB.models.get(name), e = M.elements;
      if (d) b.items.push({ name, x: e[12], y: e[13], z: e[14], ry: Math.atan2(e[8], e[10]), s: Math.hypot(e[0], e[1], e[2]), size: d.size, lo: d.g.boundingBox.min, hi: d.g.boundingBox.max, tilted: !!(rx || o.rz) });
      list.push({ ...c, name, M, far: b.far, args: [name, x, y, z, ry, s, o] });
      return b;
    };
  }
}

const _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
export function merge(items) {
  const out = [];
  const groups = new Map();
  for (const it of items) { const h = get(it.n, it.far); if (!h) continue; const k = h.pack + (it.far ? '|f' : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([it, h]); }
  for (const g of groups.values()) {
    const nv = g.reduce((a, [, h]) => a + h.p.length / 3, 0), ni = g.reduce((a, [, h]) => a + h.i.length, 0);
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
    let vo = 0, io = 0;
    for (const [it, h] of g) {
      const col = shade(h, it.paint, it.k), n = h.p.length / 3; _n3.getNormalMatrix(it.M);
      for (let i = 0; i < n; i++) {
        _v.fromArray(h.p, i * 3).applyMatrix4(it.M).toArray(P, (vo + i) * 3); _v.fromArray(h.n, i * 3).applyMatrix3(_n3).normalize().toArray(N, (vo + i) * 3);
        C.set(col, (vo + i) * 3);
      }
      U.set(h.uv, vo * 2); for (let i = 0; i < h.i.length; i++) I[io + i] = h.i[i] + vo;
      vo += n; io += h.i.length;
    }
    const m = new THREE.Mesh(geometry(P, N, U, C, I), heroMat(g[0][1].pack));
    m.castShadow = !g[0][0].far; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'heroes'; out.push(m);
  }
  return out;
}

// Loads what the set asked for and adds it. `into` receives the near meshes.
export async function fill(S, into = S.built, outer = S.root) {
  const list = S.heroes || [], extra = !S.arena ? [] : S.name === 'jungle' && S.era === 40 ? ['truck'] : S.name === 'dive' ? ['rov'] : [];
  if (!list.length && !extra.length) return;
  await loadHeroes([...list.map(i => i.n), ...extra]);
  for (const m of merge(list)) {
    (m.castShadow ? into : outer).add(m);
    if (m.castShadow && S._block) S._block.mesh(m.geometry, null);
  }
  // the one vehicle an operation places by itself
  for (const n of extra) {
    const h = get(n), d = LIB.models.get(n); if (!h || !d) continue;
    LIB.models.set(n, { g: solo(h, n === 'truck' ? 0x6a5c3c : null), kind: 'p', marks: d.marks, size: d.size, name: n, at: { key: quality(), mat: heroMat(h.pack) } });
  }
}
