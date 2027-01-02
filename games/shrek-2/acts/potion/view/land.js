// Outdoor helpers: scattered vegetation, distant hills, sun shafts and canopy cover.
import * as THREE from '../../../vendor/three.module.min.js';
import { material, lit, extend, tex } from './mats.js';
import { MATDEFS, TEXMEAN } from './matdefs.js';
import { TRAFFIC } from './traffic.js';
import { instances, mergeStatic, xform, own } from './kit.js';
import { LEAF, LEAF2 } from './atlas.js';
import { rng, fbm, smooth } from '../../../core/math.js';

// Ground from the shared terrain builder. `outer` defaults to the same height function.
export function ground(S, o) { return S.add(S.R.terrain({ extend: 300, outer: o.height, material: typeof o.layers?.[0] === 'string' ? o.layers[0] : o.layers?.[0]?.material, ...o })); }
export const cover = (S, o) => S.add(S.R.scatter(o));

// Swaps act 2's own ground textures into layers of a terrain. own: { layerIndex: { tex, size, tint, pom } }
export async function resurface(S, mesh, own) {
  const U = mesh.material?.s2?.uni; if (!U?.s2TC || !U.s2TP) return mesh;
  await Promise.all(Object.entries(own).map(async ([i, o]) => {
    i = +i; if (!U['s2C' + i] || !U.s2TC.value[i]) return;
    const [c, n] = await Promise.all([tex(o.tex, true), S.level > 0 && tex(o.tex + '_n')]);
    const mean = new THREE.Color().setRGB(...(TEXMEAN[o.tex] || [0.1, 0.1, 0.1]));
    // The library may deliver its own maps later; pin ours.
    Object.defineProperty(U['s2C' + i], 'value', { get: () => c, set() {}, configurable: true });
    if (n && U['s2N' + i]) Object.defineProperty(U['s2N' + i], 'value', { get: () => n, set() {}, configurable: true });
    U.s2TA.value[i].copy(mean); U.s2TC.value[i].copy(o.tint ? new THREE.Color(o.tint) : mean);
    const P = U.s2TP.value[i]; P.x = 1 / (o.size || 4); P.w = o.keep ?? 1; if (o.pom !== undefined) P.z = o.pom; if (o.rough !== undefined) P.y = o.rough;
    if (o.normal !== undefined && U.s2TQ?.value[i]) U.s2TQ.value[i].w = o.normal;
  }));
  return mesh;
}

// Soft hummocks and broad colour drift painted into a terrain's shading.
// o: { k, size, layers: [weight per layer], warm, cool, litter }
export async function hummocks(S, mesh, o = {}) {
  const mat = mesh.material, U = mat?.s2?.uni; if (!S.R.extend || !U?.s2Splat || S.level < 1) return mesh;
  const map = await tex('relief', false);
  const w = o.layers || [1, 1, 0.6, 0.15];
  return extend(mat, {
    fpars: 'uniform sampler2D potRel; uniform vec4 potRelW, potRelK; uniform vec3 potWarm, potCool; float potH = .5, potHW = 0.; vec2 potSl = vec2(0.);',
    color: `{
      vec2 q = vS2W.xz; float far = 1. - smoothstep(30., 80., length(cameraPosition - vS2W));
      vec3 a = texture2D(potRel, q * potRelK.y).rgb, b = texture2D(potRel, mat2(.8, .6, -.6, .8) * q * potRelK.y * 2.7 + .3).rgb;
      vec4 sw = texture2D(s2Splat, (q - s2TB.xy) * s2TB.zw);
      potHW = dot(sw, potRelW) / max(dot(sw, vec4(1.)), 1e-3) * potRelK.x;
      potH = a.b * .7 + b.b * .3;
      potSl = ((a.rg - .5) * 2. + (mat2(.8, -.6, .6, .8) * ((b.rg - .5) * 2.)) * .6) * potHW * (.35 + .65 * far);
      float drift = texture2D(s2Noise, q * .023 + .7).b, fine = texture2D(s2Noise, q * .09).r;
      vec3 c = diffuseColor.rgb;
      c *= mix(vec3(1.), mix(potCool, potWarm, smoothstep(.3, .7, drift * .7 + fine * .3)), potRelK.z);
      c *= mix(1., mix(.72, 1.15, smoothstep(.1, .9, potH)), saturate(potHW));
      c = mix(c, c * vec3(1.12, 1.05, .8), smoothstep(.55, .95, potH) * saturate(potHW));
      diffuseColor.rgb = c;
    }`,
    normal: 'normal = normalize(normal + (viewMatrix * vec4(potSl.x, 0., potSl.y, 0.)).xyz);',
    emit: 's2Occ *= mix(1., mix(.75, 1., smoothstep(.1, .7, potH)), saturate(potHW));',
    rough: 'roughnessFactor = max(roughnessFactor, .9 * saturate(potHW));',
    light: 'reflectedLight.directSpecular *= mix(1., .4, saturate(potHW)); reflectedLight.indirectSpecular *= mix(1., .5, saturate(potHW));',
  }, { potRel: { value: map }, potRelW: { value: new THREE.Vector4(...w) }, potRelK: { value: new THREE.Vector4(o.k ?? 1, 1 / (o.size || 9), o.drift ?? 1, 0) },
    potWarm: { value: new THREE.Vector3(...(o.warm || [1.18, 1.04, 0.78])) }, potCool: { value: new THREE.Vector3(...(o.cool || [0.82, 0.95, 1.0])) } }), mesh;
}

// Cheaper stand-ins used on the lowest tiers.
const CHEAP = { oak0: 'oak_lo', oak1: 'oak_lo', oak2: 'oak_lo2', redwood0: 'redwood_lo', redwood1: 'redwood_lo', redwood2: 'redwood_lo', fir0: 'fir_lo', fir1: 'fir_lo', fern2: 'fern0' };

// Collects placements per model and emits instanced meshes, bucketed so far cells can be culled.
export class Scatter {
  constructor(S, kit, seed = 1) { this.S = S; this.kit = kit; this.r = rng(seed); this.by = new Map(); this.density = S.q.density ?? 1; }
  add(model, x, y, z, s = 1, o = {}) {
    if (this.S.level < 1 && CHEAP[model] && this.kit.nodes[CHEAP[model]] && !o.keep) { model = CHEAP[model]; if (o.lod) o = { ...FAR }; }
    else if (this.S.level < 2 && model === 'fern2') model = 'fern0';
    const k = model + '|' + (o.group || '');
    if (!this.by.has(k)) this.by.set(k, { model, o, list: [] });
    this.by.get(k).list.push({ m: xform(x, y, z, o.ry ?? this.r() * 6.283, s, o.rx || 0, o.rz || 0), c: o.c, x, z });
  }
  spread(n, box, fn, fixed) { const N = Math.round(n * (fixed ? 1 : this.density)); for (let i = 0; i < N; i++) fn(this.r.range(box[0], box[2]), this.r.range(box[1], box[3]), this.r); }
  // n clusters of k members around points that pass ok(x, z).
  clusters(n, k, box, rad, ok, fn) { this.spread(n, box, (x, z, r) => { if (!ok(x, z)) return; const m = Math.round(r.range(k * 0.5, k * 1.5)); for (let i = 0; i < m; i++) { const a = r() * 6.283, d = rad * Math.sqrt(r()); fn(x + Math.cos(a) * d, z + Math.sin(a) * d, r, d / rad); } }); }
  tint(base = 0xffffff, v = 0.15, warm = 0.05) { const k = 1 + this.r.range(-v, v), w = this.r.range(-warm, warm); return new THREE.Color(base).multiply(new THREE.Color(k * (1 + w), k, k * (1 - w))); }
  async flush() {
    const cull = [], lods = [], fields = [], baked = new Map();
    for (const { model, o, list } of this.by.values()) {
      const node = this.kit.nodes[model]; if (!node) { console.warn('no model', model); continue; }
      const mats = { ...this.S.mats };
      const range = o.range ? o.range * [0.5, 0.65, 0.85, 1, 1.25][this.S.level] : 0;
      if (o.sway !== undefined || o.flat || range) for (const p of node.parts) if (MATDEFS[p.name]?.x === 'leaf') {
        mats[p.name] = await material(p.name, { sway: o.sway ?? 0.05, swayH: o.bake ? 0 : o.swayH || 0, ...(o.flat ? { flat: 1 } : {}), ...(range && !o.bake ? { fade: Math.round(range) } : {}) });
      }
      if (o.mats) Object.assign(mats, o.mats);
      if (o.bake) {
        // Different models sharing a material go into one mesh per patch of ground.
        for (const it of list) {
          const k = `${o.group}|${Math.floor(it.x / o.bake)},${Math.floor(it.z / o.bake)}`;
          if (!baked.has(k)) baked.set(k, { o, mats, range, items: [] });
          baked.get(k).items.push({ node, m: it.m, c: it.c });
        }
        continue;
      }
      const cell = o.cell || 0, cells = new Map();
      const col = new THREE.Color();
      const fill = (g, items) => { for (const im of g.children) { items.forEach((it, i) => { im.setMatrixAt(i, it.m); if (im.instanceColor) im.setColorAt(i, col.set(it.c ?? 0xffffff)); }); im.count = items.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; } g.visible = items.length > 0; };
      if (range) {
        // One draw per model holding only what is near the camera and roughly ahead of it.
        const g = this.S.add(instances(node, list, { mats, shadow: o.shadow, noEdges: true, tintOnly: o.tintOnly })), R2 = range * range, keep = (o.shadow ? 14 : 5) ** 2;
        fields.push((p, f) => { const a = []; for (const it of list) { const dx = it.x - p.x, dz = it.z - p.z, d2 = dx * dx + dz * dz; if (d2 < R2 && (d2 < keep || (dx * f.x + dz * f.z) > -0.25 * Math.sqrt(d2) - 4)) a.push(it); } fill(g, a); });
        continue;
      }
      for (const it of list) { const k = cell ? Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell) : 0; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
      if (o.lod && this.kit.nodes[o.lod]) {
        // Detailed copies near the camera, cheap ones beyond.
        const hi = this.S.add(instances(node, list, { mats, shadow: o.shadow, noEdges: true })), lo = this.S.add(instances(this.kit.nodes[o.lod], list, { mats, shadow: false, noEdges: true }));
        const R2 = (o.lodDist || 45) ** 2, last = new THREE.Vector3(1e9, 0, 0);
        lods.push(p => { if (p.distanceToSquared(last) < 16) return; last.copy(p); const a = [], b = []; for (const it of list) ((it.x - p.x) ** 2 + (it.z - p.z) ** 2 < R2 ? a : b).push(it); fill(hi, a); fill(lo, b); });
        continue;
      }
      for (const l of cells.values()) {
        const g = this.S.add(instances(node, l, { mats, shadow: o.shadow, noEdges: true }));
        if (o.near) { const b = new THREE.Box3().setFromObject(g); cull.push([g, b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).length() / 2 + o.near]); }
      }
    }
    for (const { o, mats, range, items } of baked.values()) {
      const g = this.S.add(mergeStatic(items, { mats, shadow: o.shadow, noEdges: true }));
      for (const c of g.children) c.geometry.computeBoundingBox();
      if (range) { const b = new THREE.Box3().setFromObject(g); cull.push([g, b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).length() / 2 + range * 0.8]); }
    }
    if (cull.length || lods.length || fields.length) {
      const last = new THREE.Vector3(1e9, 0, 0), lf = new THREE.Vector3(), f = new THREE.Vector3();
      this.S.tick(() => {
        const cam = this.S.R.camera, p = cam.position; for (const [g, c, d] of cull) g.visible = p.distanceTo(c) < d; for (const fn of lods) fn(p);
        if (!fields.length) return;
        cam.getWorldDirection(f); const steep = Math.abs(f.y) > 0.8; f.y = 0; if (steep || f.lengthSq() < 1e-4) f.set(0, 0, 0); else f.normalize();
        if (p.distanceToSquared(last) < 2 && f.dot(lf) > 0.97 || (steep && lf.lengthSq() === 0 && p.distanceToSquared(last) < 2)) return;
        last.copy(p); lf.copy(f); for (const fn of fields) fn(p, f);
      });
    }
    this.by.clear();
  }
}
export const TREE = { cell: 100, group: 't' };
// Trees that swap to a cheap model with distance.
export const lodTree = (S, lod, d = 50) => ({ group: 'lod', lod, lodDist: d * [0.4, 0.55, 0.8, 1, 1.3][S.level] });
export const FAR = { cell: 0, shadow: false, group: 'lo' };
export const GRASS = { sway: 0.1, swayH: 0.7, shadow: false, range: 45, group: 'g' };
export const PLANT = { sway: 0.07, swayH: 1.2, shadow: false, range: 60, group: 'p' };
export const BUSH = { cell: 100, group: 'b' };
export const SMALL = { group: 's', shadow: false };
export const LITTER = { flat: true, shadow: false, range: 35, group: 'l' };
export const near = (range, o = {}) => ({ range, group: 'n' + range, shadow: false, ...o });

// Where bodies and cameras travel in the chapters, so dressing keeps out of their way.
// -> (x, z) => metres to the nearest trodden spot (capped at 12).
export function trodden(stage) {
  const T = TRAFFIC[stage]; if (!T) return () => 12;
  const [x0, z0, w, h, cell, runs] = T, pad = Math.ceil(12 / cell), W = w + 2 * pad, H = h + 2 * pad, D = new Float32Array(W * H).fill(12);
  let i = 0, on = false;
  for (const n of runs.split(',')) { const c = parseInt(n, 36); if (on) for (let k = 0; k < c; k++) { const q = i + k; D[((q / w | 0) + pad) * W + (q % w) + pad] = 0; } i += c; on = !on; }
  const d1 = cell, d2 = cell * 1.414;
  for (let j = 1; j < H - 1; j++) for (let a = 1; a < W - 1; a++) { const k = j * W + a; D[k] = Math.min(D[k], D[k - 1] + d1, D[k - W] + d1, D[k - W - 1] + d2, D[k - W + 1] + d2); }
  for (let j = H - 2; j > 0; j--) for (let a = W - 2; a > 0; a--) { const k = j * W + a; D[k] = Math.min(D[k], D[k + 1] + d1, D[k + W] + d1, D[k + W + 1] + d2, D[k + W - 1] + d2); }
  return (x, z) => { const a = Math.floor((x - x0) / cell) + pad, j = Math.floor((z - z0) / cell) + pad; return a < 0 || j < 0 || a >= W || j >= H ? 12 : D[j * W + a]; };
}

// Rolling backdrop ring.
export function hills(S, o = {}) {
  const { r0 = 150, r1 = 600, h = 60, y = 0, seg = 128, rows = 12, seed = 3, color = '#4a6a30', color2 = '#6a7a50', rock = '#7a7a80', cx = 0, cz = 0, mask, a0 = 0, a1 = Math.PI * 2 } = o;
  const P = [], C = [], I = [], a = new THREE.Color(color), b = new THREE.Color(color2), k = new THREE.Color(rock), c = new THREE.Color();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const t = j / rows, an = a0 + (i / seg) * (a1 - a0), r = r0 + (r1 - r0) * t * t, x = cx + Math.cos(an) * r, z = cz + Math.sin(an) * r;
    const n = fbm(x / 160 + seed, z / 160, 4, seed), ridge = 1 - Math.abs(fbm(x / 90, z / 90 + seed, 3, seed + 5) * 2 - 1);
    const e = (smooth(t * 2.2) * (0.25 + n * 1.3) + ridge * ridge * 0.5 * t) * h * (mask ? mask(an, x, z) : 1);
    P.push(x, y + e - (j === 0 ? 4 : 0), z);
    c.lerpColors(a, b, fbm(x / 40, z / 40, 2, seed)).lerp(k, smooth((e / h - 0.7) * 2)); C.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = extend(lit({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, { lite: true, rim: 0 }), { color: 'diffuseColor.rgb *= .7 + .6 * texture2D(s2Noise, vS2W.xz * .02).g * (.6 + .8 * texture2D(s2Noise, vS2W.xz * .11).b);' });
  return S.add(own(new THREE.Mesh(g, m)));
}

// Shafts of sunlight falling onto ground points [x, y, z, width].
export function sunShafts(S, pts, o = {}) {
  if (S.level < 1) return [];
  const d = new THREE.Vector3(...(o.dir || S.R.look?.dir || S.def.env?.sun?.dir || [0.5, 0.8, 0.3])).normalize(), len = o.len || 22;
  const list = S.level < 2 ? pts.slice(0, 4) : pts;
  return list.map(([x, y, z, w = 2]) => S.volume({ kind: 'shaft', pos: [x + d.x * len, y + d.y * len, z + d.z * len], to: [x - d.x * 3, y - d.y * 3, z - d.z * 3], radius: w / 2, density: o.density ?? 0.35, intensity: o.k ?? 1, color: o.color, tag: 'sun' }));
}

// A loose ceiling of foliage cards that closes the sky over deep woods. holes(x,z) -> 0..1 openness.
export async function canopy(S, o) {
  const r = rng(o.seed || 5), P = [], N = [], U = [], C = [], I = []; let n = 0;
  const [x0, z0, x1, z1] = o.box, kinds = o.kinds || ['oak', 'beech'];
  for (let i = 0; i < o.n * (S.level < 2 ? 0.6 : 1); i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1); if (o.holes && r() < o.holes(x, z)) continue;
    const y = (o.y || 16) + r.range(-3, 4) + (o.height?.(x, z) || 0), s = (o.size || 5) * r.range(0.7, 1.3), a = r() * 6.28, tilt = r.range(-0.5, 0.5);
    const ax = new THREE.Vector3(Math.cos(a), tilt, Math.sin(a)).multiplyScalar(s), ay = new THREE.Vector3(-Math.sin(a), r.range(-0.5, 0.5), Math.cos(a)).multiplyScalar(s);
    const [u0, v0, u1, v1] = (o.atlas2 ? LEAF2 : LEAF)[r.pick(kinds)], k = (o.k || 0.6) * r.range(0.7, 1.2);
    for (const [i1, j1, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) {
      P.push(x + ax.x * i1 + ay.x * j1, y + ax.y * i1 + ay.y * j1, z + ax.z * i1 + ay.z * j1); N.push(i1 * 0.3, 0.9, j1 * 0.3); U.push(u, v); C.push(k, k, k);
    }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mesh = new THREE.Mesh(g, await material(o.atlas2 ? 'leaf2' : 'leaf', { sway: 0.08 })); mesh.castShadow = !!o.shadow && S.level > 1;
  return S.add(mesh);
}
