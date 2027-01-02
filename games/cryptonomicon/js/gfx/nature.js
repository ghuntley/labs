// Terrain, vegetation and water.
import * as THREE from './three.js';
import { species, BIG } from './land/flora.js';
import { budget } from './land/budget.js';
import { loadImage } from './assets.js';
import { U, imageTex, leafMat, terrainMat, surf, quality, track, noise, patch } from './materials.js';
import { rng, clamp } from '../../core/util.js';
import { FAR } from './relief.js';
import { light, sssK, glf } from './lighting.js';

let atlas, leaves;
export function loadFoliage() {
  const q = quality();
  return track(Promise.all([loadImage('foliage.webp', q.lite ? 1024 : 0), loadImage('foliage_n.webp', q.lite ? 256 : q.tex <= 256 ? 512 : 0)]).then(([img, nrm]) => {
    if (atlas?.image === img && atlas.userData.k === q) return;
    atlas = imageTex(img, { repeat: false }); atlas.userData.k = q; leaves = leafMat(atlas, { sway: 0.12, nrm: imageTex(nrm, { srgb: false, repeat: false }) });
  }));
}

// ---------------------------------------------------------------- terrain
// height(x,z); splat(x,z,h) -> [b, c]; shade optional
export function terrain({ size = 400, seg = 128, height, splat = () => [0, 0], layers = ['grass', 'dirt', 'rock'], scale = 0.25, tint, shade, cx = 0, cz = 0, inner = 60, albedo }) {
  if (quality().lite) seg = Math.min(seg, 64); else if (quality().tex <= 256) seg = Math.min(seg, 96);
  const n = seg + 1, pos = new Float32Array(n * n * 3), sp = new Float32Array(n * n * 2), col = new Float32Array(n * n * 3), idx = [];
  // denser near the middle
  const map = t => { const s = t * 2 - 1, a = Math.abs(s); const k = inner / (size / 2); return Math.sign(s) * (a < 0.6 ? a / 0.6 * k : k + ((a - 0.6) / 0.4) ** 1.5 * (1 - k)) * size / 2; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx + map(i / seg), z = cz + map(j / seg), h = height(x, z), o = j * n + i;
    pos.set([x, h, z], o * 3); sp.set(splat(x, z, h), o * 2);
    let c = shade ? shade(x, z, h) : 1;
    // hollows in the land see less sky
    const r = 6, occ = 1 - clamp(((height(x + r, z) + height(x - r, z) + height(x, z + r) + height(x, z - r)) / 4 - h) / 5, 0, 0.4);
    if (typeof c === 'number') col.fill(c * occ, o * 3, o * 3 + 3); else col.set([c[0] * occ, c[1] * occ, c[2] * occ], o * 3);
    if (i < seg && j < seg) idx.push(o, o + n, o + 1, o + 1, o + n, o + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('splat', new THREE.BufferAttribute(sp, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, terrainMat(...layers, scale, tint, albedo)); m.receiveShadow = true; m.userData.own = true;
  return m;
}

// ---------------------------------------------------------------- vegetation
const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const barkMat = n => surf(n, { macro: 0.1, cut: true });
export const foliageReady = () => !!leaves;

// Which stand-in each plant gets: full detail near the play area, simpler beyond.
function assign(kind, list, { variants = 3, tint, near = null, lod: force } = {}) {
  const B = budget(), r = rng(list.length + 5), out = [], tc = tint ? new THREE.Color(tint) : null;
  variants = kind === 'grass' || kind === 'farpine' || kind === 'farpalm' ? 1 : Math.min(variants, kind.startsWith('far') ? 3 : B.variants);
  list.forEach((t, i) => {
    let lod = force ?? t.lod;
    if (lod === undefined) {
      const d = near ? near(t.x, t.z) : 0;
      lod = !BIG.has(kind) ? B.lod : d < B.nearM ? B.lod : d < B.nearM + 45 ? Math.max(0, B.lod - 1) : 0;
    }
    const k = r.range(0.82, 1.1), c = [k * r.range(0.92, 1.08), k, k * r.range(0.88, 1.05)];
    if (tc) { c[0] *= tc.r; c[1] *= tc.g; c[2] *= tc.b; }
    if (t.c) for (let j = 0; j < 3; j++) c[j] *= t.c[j];
    out.push({ t, S: species(kind, i % variants, lod), c, lod });
  });
  return out;
}
const place = t => { const s = t.s || 1; return _M.compose(_p.set(t.x, t.y || 0, t.z), _q.setFromAxisAngle(_up, t.ry ?? (t.x * 12.9 + t.z * 7.1)), _s.set(s, s * (t.sy || 1), s)); };

// list of {x,y,z,s,ry}. o.near(x,z) gives the distance from where players walk.
export function grove(kind, list, o = {}) {
  const root = new THREE.Group(); if (!list.length || !leaves) return root;
  const { shadow = true } = o;
  root.userData.grove = { kind, list, o };
  if (deferring) return root;
  const groups = new Map();
  for (const a of assign(kind, list, o)) { if (!groups.has(a.S)) groups.set(a.S, []); groups.get(a.S).push(a); }
  const c = new THREE.Color();
  for (const [S, sub] of groups) for (const [g, m, isLeaf] of [[S.trunk, S.trunk && barkMat(S.bark), false], [S.leaf, leaves, true]]) {
    if (!g) continue;
    const im = new THREE.InstancedMesh(g, m, sub.length);
    sub.forEach((a, i) => { im.setMatrixAt(i, place(a.t)); if (isLeaf) im.setColorAt(i, c.setRGB(...a.c)); });
    im.castShadow = shadow; im.receiveShadow = true; im.userData.shared = true; im.computeBoundingSphere(); root.add(im);
  }
  return root;
}
let deferring = false;
// While a set is built its groves wait, to be merged into a few meshes afterwards.
export function deferGroves(on) { deferring = on; }

// Bakes every waiting grove under `root` into one mesh per material and quarter of the map.
export function mergeGroves(root, near) {
  const found = []; root.traverse(o => { if (o.userData.grove && !o.children.length) found.push(o); });
  if (!found.length) return;
  const bins = new Map();
  for (const o of found) {
    const { kind, list, o: opt } = o.userData.grove; o.removeFromParent();
    for (const a of assign(kind, list, { near, ...opt })) {
      const far = kind.startsWith('far') || near(a.t.x, a.t.z) > 70, cell = far ? 'f' + ((a.t.x > 0) + 2 * (a.t.z > 0)) : 'n' + ((a.t.x > 0) + 2 * (a.t.z > 0));
      const sh = (opt.shadow ?? true) && !far;
      for (const leaf of [false, true]) {
        const g = leaf ? a.S.leaf : a.S.trunk; if (!g || !g.index.count) continue;
        const key = (leaf ? 'leaf' : a.S.bark) + cell + sh;
        if (!bins.has(key)) bins.set(key, { leaf, sh, mat: leaf ? leaves : barkMat(a.S.bark), items: [], nv: 0, ni: 0 });
        const b = bins.get(key); b.items.push([g, a]); b.nv += g.attributes.position.count; b.ni += g.index.count;
      }
    }
  }
  for (const b of bins.values()) {
    const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 3), I = new Uint32Array(b.ni);
    const W = b.leaf ? new Float32Array(b.nv) : new Float32Array(b.nv * 4), E = b.leaf ? null : new Float32Array(b.nv * 4).fill(FAR);
    let vo = 0, io = 0;
    for (const [g, a] of b.items) {
      const e = place(a.t).elements, A = g.attributes, p = A.position.array, n = A.normal.array, c = A.color.array, nv = A.position.count, s = a.t.s || 1, sy = s * (a.t.sy || 1);
      const cr = b.leaf ? a.c[0] : 1, cg = b.leaf ? a.c[1] : 1, cb = b.leaf ? a.c[2] : 1;
      for (let i = 0; i < nv; i++) {
        const j = i * 3, k = (vo + i) * 3, x = p[j], y = p[j + 1], z = p[j + 2];
        P[k] = e[0] * x + e[8] * z + e[12]; P[k + 1] = e[5] * y + e[13]; P[k + 2] = e[2] * x + e[10] * z + e[14];
        const nx = n[j], ny = n[j + 1] / sy, nz = n[j + 2], X = (e[0] * nx + e[8] * nz) / s / s, Z = (e[2] * nx + e[10] * nz) / s / s, l = 1 / (Math.hypot(X, ny, Z) || 1);
        N[k] = X * l; N[k + 1] = ny * l; N[k + 2] = Z * l;
        C[k] = c[j] * cr; C[k + 1] = c[j + 1] * cg; C[k + 2] = c[j + 2] * cb;
      }
      T.set(A.uv.array, vo * 2);
      if (b.leaf) W.set(A.sway.array, vo);
      else { const S = A.shell.array; for (let i = 0; i < nv * 4; i += 4) { const k = vo * 4 + i; W[k] = S[i] * s; W[k + 1] = S[i + 1] / s; W[k + 2] = S[i + 2] * s; } }
      const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[io + i] = ix[i] + vo;
      vo += nv; io += ix.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    if (b.leaf) g.setAttribute('sway', new THREE.BufferAttribute(W, 1)); else { g.setAttribute('edge', new THREE.BufferAttribute(E, 4)); g.setAttribute('shell', new THREE.BufferAttribute(W, 4)); }
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, b.mat); m.castShadow = b.sh; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'flora'; root.add(m);
  }
}
export const density = n => Math.max(1, Math.round(n * quality().foliage));

// ---------------------------------------------------------------- water
let waveTex;
function waves() {
  if (waveTex) return waveTex;
  const N = 256, src = noise().image.data, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) h[i] = (1 - Math.abs(src[i * 4] / 127 - 1)) * 0.6 + src[i * 4 + 1] / 255 * 0.3 + src[i * 4 + 2] / 255 * 0.1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => h[((b + N) % N) * N + (a + N) % N], i = (y * N + x) * 4;
    const dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6, l = Math.hypot(dx, dy, 1);
    d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  waveTex = new THREE.DataTexture(d, N, N); waveTex.wrapS = waveTex.wrapT = THREE.RepeatWrapping; waveTex.generateMipmaps = true;
  waveTex.minFilter = THREE.LinearMipmapLinearFilter; waveTex.magFilter = THREE.LinearFilter; waveTex.anisotropy = 4; waveTex.needsUpdate = true;
  return waveTex;
}

// depthAt(x,z) gives water depth for shoreline colour and foam.
export function water({ size = 2000, y = 0, x = 0, z = 0, color = 0x0b3540, shallow = 0x2a8a80, amp = 0.3, flow = [0.02, 0.01], chop = 1, depthAt = null, seg = 96, opacity = 0.92, gold = false, w, d, foam = 1, rough = 0.06 } = {}) {
  const lite = quality().lite;
  w ||= size; d ||= size;
  const g = new THREE.PlaneGeometry(w, d, depthAt || amp > 0.2 ? (lite ? 32 : seg) : 1, depthAt || amp > 0.2 ? (lite ? 32 : seg) : 1); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position, dep = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    if (!depthAt && w > 500) { // concentrate vertices near the centre
      const f = v => Math.sign(v) * Math.pow(Math.abs(v) / (w / 2), 2.2) * (w / 2); P.setX(i, f(P.getX(i))); P.setZ(i, f(P.getZ(i)));
    }
    dep[i] = depthAt ? depthAt(P.getX(i) + x, P.getZ(i) + z) : 20;
  }
  g.setAttribute('depth', new THREE.BufferAttribute(dep, 1));
  let m;
  {
    m = new THREE.MeshStandardMaterial({ color, roughness: gold ? 0.25 : rough, metalness: gold ? 1 : 0, transparent: !gold && opacity < 1, opacity });
    if (gold) { m.emissive = new THREE.Color(0xff7a10); m.emissiveIntensity = 0.9; }
    const u = { tWave: { value: waves() }, uShallow: { value: new THREE.Color(shallow) }, uW: { value: new THREE.Vector4(amp, flow[0], flow[1], chop) }, uFoam: { value: foam } };
    patch(m, 'water' + gold + !!lite, sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'uniform float uTime; uniform vec4 uW; attribute float depth; varying float vDep; varying vec3 vWW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vDep = depth; vec4 ww = modelMatrix * vec4(transformed, 1.0);
        float a = uW.x * smoothstep(0.0, 4.0, depth);
        transformed.y += a * (sin(ww.x * 0.21 + uTime * 1.1) * 0.5 + sin(ww.z * 0.17 + ww.x * 0.08 + uTime * 0.9) * 0.5 + sin(ww.x * 0.5 - ww.z * 0.4 + uTime * 1.7) * 0.2);
        vWW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform sampler2D tWave, uNoise; uniform float uTime; uniform vec4 uW; uniform vec3 uShallow; varying float vDep; varying vec3 vWW; uniform float uFoam;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
        vec2 fl = uW.yz * uTime; float dist = length(vWW - cameraPosition);
        vec3 w1 = texture2D(tWave, vWW.xz * 0.045 + fl).xyz * 2.0 - 1.0, w2 = texture2D(tWave, vWW.xz * 0.13 - fl * 1.7 + 0.3).xyz * 2.0 - 1.0, w3 = texture2D(tWave, vWW.zx * 0.011 + fl * 0.4).xyz * 2.0 - 1.0;
        float sh = 1.0 - smoothstep(0.0, 5.0, vDep);
        float fn = texture2D(uNoise, vWW.xz * 0.3 + fl * 2.0).g;
        ${gold ? `vec2 gq = vWW.xz * vec2(0.22, 0.07) + fl * vec2(1.0, 1.5); float warp = texture2D(uNoise, gq * 0.7).r;
        float crust = smoothstep(0.4, 0.68, texture2D(uNoise, gq + warp * 0.4).r * 0.7 + texture2D(uNoise, gq * 2.3 - fl).g * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.35, 0.14, 0.02), crust * 0.8); float foam = 0.0;` : `
        diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, sh);
        float foam = smoothstep(0.5, 0.0, vDep + (fn - 0.5) * 0.8 + 0.25 * sin(uTime * 1.2 + vDep * 6.0)) ;
        foam = max(foam * 0.6, smoothstep(0.75, 1.0, w1.x + w2.y + fn * 0.5) * uW.x * 0.6);
        foam *= uFoam; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), foam);
        diffuseColor.a = max(mix(diffuseColor.a, 0.35, sh * 0.9), foam) * smoothstep(-0.05, 0.15, vDep);`}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.6, foam) + 0.08 * smoothstep(50.0, 600.0, dist);')
        .replace('#include <normal_fragment_maps>', `{ vec2 nn = (w1.xy + w2.xy * 0.6 + w3.xy * 0.8) * 0.35 * uW.w * (1.0 - 0.6 * smoothstep(100.0, 800.0, dist));
          normal = normalize((viewMatrix * vec4(normalize(vec3(nn.x, 1.0, nn.y)), 0.0)).xyz); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (gold ? 'totalEmissiveRadiance *= (0.15 + 1.8 * (1.0 - crust) * (1.0 - crust)) * (0.7 + fn * 0.6);' : 'totalEmissiveRadiance += uShallow * 0.04 * sh;'));
      // sunlight scattered inside the body of the water
      light(sh, { lean: !!lite, sss: !gold, pre: gold ? '' : `lxSss = vec3(0.2, 0.6, 0.6) * ${glf(sssK(1))}; lxThin = max(0.6 + w1.x + w2.y, 0.0) * ${glf(sssK(2))};` });
    });
  }
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.receiveShadow = !lite; mesh.userData.own = true; mesh.renderOrder = 1;
  return mesh;
}

export { Particles, PK } from './fx.js';
