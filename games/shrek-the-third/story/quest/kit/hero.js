// Hero props and hero surfaces: models with their own baked PBR textures and high-resolution scanned surfaces.
// Built by tests/shrek-the-third/quest/build/hero.py, skin.py and surf.py into assets/quest/hero/.
import * as THREE from '../../../vendor/three.module.min.js';
import { PACKS, SURF } from './heromap.js';
import { MATS } from './mats.js';

const DIR = 'assets/quest/hero/';
const CAP = [256, 512, 1024, 2048, 2048];
const tier = R => R.q?.detail ?? 3;
const col3 = c => { if (c === undefined) return new THREE.Vector3(1, 1, 1); if (typeof c === 'number') return new THREE.Vector3(c, c, c); if (Array.isArray(c)) return new THREE.Vector3(...c); const k = new THREE.Color(c); return new THREE.Vector3(k.r, k.g, k.b); };

async function tex(R, file, o = {}) {
  const path = DIR + file + '.webp', cap = o.cap || CAP[tier(R)] || 1024;
  if (R.texture) return R.texture(path, { srgb: !!o.srgb, clamp: !o.repeat, cap });
  const t = (await R.assets.texture(path, { srgb: !!o.srgb, repeat: !!o.repeat })).clone(); t.flipY = false; t.needsUpdate = true; return t;
}
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
let FLATN, FLATM;

// ------------------------------------------------------------------ packs of models
const packs = new Map(), owner = new Map(), fresh = new Set(); let trimming = false;
for (const [p, d] of Object.entries(PACKS)) for (const m of d.models) owner.set(m, p);
export const heroPack = name => owner.get(name);

function unpack(mesh) {
  const s = mesh.geometry, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = s.attributes[k], f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(s.index.array), 1)); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// Load a pack: -> { name, def, models: Map(name -> {geo, meta}), a, n, m }
// `lean` takes the lighter models on medium too, for sets crowded with props.
export function loadPack(R, name, lean) {
  const d = PACKS[name]; if (!d) throw new Error('no hero pack ' + name);
  const lite = tier(R) === 0, low = tier(R) <= (lean ? 2 : 1), id = name + (low ? ':lo' : '');
  const maps = Promise.all([tex(R, name, { srgb: true }), lite ? (FLATN ||= flat(128, 128, 200)) : tex(R, name + '-n'), lite && !d.glow ? (FLATM ||= flat(255, 0, 0)) : tex(R, name + '-m', { cap: Math.max(256, CAP[tier(R)] / 2) })]);
  if (!trimming && R.assets.onTrim) { trimming = true; R.assets.onTrim(() => { for (const [k, p] of packs) if (!fresh.has(k)) { packs.delete(k); p.then(ms => { for (const e of ms.values()) e.geo.dispose(); }, () => {}); } fresh.clear(); }); }
  fresh.add(id);
  let geo = packs.get(id);
  if (!geo) packs.set(id, geo = R.assets.gltf(DIR + name + '.glb').then(gl => {
    gl.scene.updateMatrixWorld(true); const all = new Map();
    for (const n of gl.scene.children) { let mesh = null; n.traverse(c => { if (c.isMesh) mesh = c; }); if (mesh) all.set(n.name, { mesh, meta: n.userData || {} }); }
    const models = new Map();
    for (const [k, e] of all) if (!k.endsWith('_lo')) models.set(k, { geo: unpack((low && all.get(k + '_lo') || e).mesh), meta: e.meta });
    return models;
  }));
  return Promise.all([geo, maps]).then(([models, [a, n, m]]) => ({ name, def: d, models, a, n, m }));
}

// Material for a pack. o: {tint, rough (offset), normal, glow, rim, sss, sheen, coat, double, detail:{surf, scale, k}, moss, wet, wind}
export function heroMat(R, pack, o = {}, rig = null) {
  const d = pack.def, cut = d.alpha, dbl = o.double ?? (cut || d.double);
  const m = new THREE.MeshStandardMaterial({ map: pack.a, roughness: 0.8, side: dbl ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cut ? 0.5 : 0 });
  m.name = 'hero:' + pack.name; m.userData.qrig = true;
  const tint = col3(o.tint);
  if (!R.patch) { m.color.setRGB(tint.x, tint.y, tint.z); return m; }
  const det = o.detail && tier(R) >= 2 ? o.detail : null, wind = o.wind || 0;
  const u = { ...(rig?.u || {}), tHn: { value: pack.n }, tHm: { value: pack.m }, uHt: { value: tint },
    uHp: { value: new THREE.Vector4(o.rough || 0, o.normal ?? 1, o.glow ?? 2, o.rim ?? 0.2) }, uHs: { value: new THREE.Vector4(o.sss ?? (cut ? 0.5 : 0), o.sheen || 0, o.coat || 0, o.wet || 0) },
    uHx: { value: new THREE.Vector4(o.moss || 0, wind, o.windH || 1, o.ao ?? 1) } };
  if (det) { u.tDa = { value: det.a }; u.tDn = { value: det.n }; u.uHd = { value: new THREE.Vector4(1 / (det.scale || 1), det.k ?? 0.6, det.mean || 0.2, det.bump ?? 0.8) }; }
  return R.patch(m, {
    key: `qhero${rig ? rig.key : ''}${cut ? 'c' : ''}${det ? 'd' : ''}${wind ? 'w' : ''}${o.moss ? 'm' : ''}${d.glow ? 'g' : ''}${o.tag || ''}`, uniforms: u, fig: !!o.fig,
    vHead: `uniform vec4 uHx; ${det ? 'varying vec3 vHo; varying vec3 vHon;' : ''}`,
    vWorld: `${det ? 'vHo = position; vHon = objectNormal;' : ''}${wind ? 's3w.xyz += windAt(s3w.xyz, uHx.y * clamp(position.y / uHx.z, 0., 1.5));' : ''}`,
    fHead: `uniform sampler2D tHn, tHm; uniform vec3 uHt; uniform vec4 uHp, uHs, uHx; ${det ? 'uniform sampler2D tDa, tDn; uniform vec4 uHd; varying vec3 vHo; varying vec3 vHon;' : ''} ${rig?.head || ''} ${o.head || ''}`,
    fMap: `vec4 hA = texture2D(map, vMapUv); vec3 hN = texture2D(tHn, vMapUv).rgb; vec3 hM = texture2D(tHm, vMapUv).rgb;
      vec3 hC = hA.rgb * uHt; float hR = hN.b + uHp.x, hMet = hM.g; vec2 hn = (hN.xy * 2. - 1.) * uHp.y;
      vec3 hdp1 = dFdx(vW), hdp2 = dFdy(vW); vec2 hdu1 = dFdx(vMapUv), hdu2 = dFdy(vMapUv);
      vec3 hc1 = cross(hdp2, gWN), hc2 = cross(gWN, hdp1);
      vec3 hT = hc1 * hdu1.x + hc2 * hdu2.x, hB = hc1 * hdu1.y + hc2 * hdu2.y;
      float hinv = inversesqrt(max(max(dot(hT, hT), dot(hB, hB)), 1e-30));
      // rows run down the image, so green points against v
      vec3 hW = normalize(gWN * sqrt(max(1. - dot(hn, hn), .05)) + (hT * hn.x - hB * hn.y) * hinv);
      ${det ? `{ // fine grain laid over large pieces up close
        float near = 1. - smoothstep(6., 22., length(vW - cameraPosition));
        vec3 bw = pow(abs(normalize(vHon)), vec3(4.)); bw /= bw.x + bw.y + bw.z; vec3 p = vHo * uHd.x;
        vec3 dc = texture2D(tDa, p.zy).rgb * bw.x + texture2D(tDa, p.xz).rgb * bw.y + texture2D(tDa, p.xy).rgb * bw.z;
        vec2 dx = texture2D(tDn, p.zy).xy * 2. - 1., dy = texture2D(tDn, p.xz).xy * 2. - 1., dz = texture2D(tDn, p.xy).xy * 2. - 1.;
        hC *= mix(1., clamp(luma(dc) / uHd.z, .4, 1.8), uHd.y * near);
        vec3 dn = vec3(0., -dx.y, dx.x) * bw.x + vec3(dy.x, 0., dy.y) * bw.y + vec3(dz.x, -dz.y, 0.) * bw.z;
        hW = normalize(hW + dn * uHd.w * near); }` : ''}
      ${o.moss ? `#if S3Q > 0
      { vec3 n1 = texture2D(tNoise, vW.xz * .35 + vW.y * .2).rgb, n2 = texture2D(tNoise, vW.xz * 2.3 + vW.y).rgb;
        float mk = smoothstep(.75 - uHx.x * .5, .95 - uHx.x * .5, hW.y * .55 + n1.r * .6 + (n2.g - .5) * .4);
        hC = mix(hC, mix(vec3(.05, .08, .015), vec3(.14, .17, .03), n2.r), mk * .85); hR = mix(hR, .95, mk); hMet *= 1. - mk; }
      #endif` : ''}
      hC *= 1. - uHs.w * .4 * (1. - hMet); hR = mix(hR, .2, uHs.w * .8);
      ${o.surf || ''}
      diffuseColor = vec4(diffuse * hC, hA.a);
      gAO = mix(1., hM.r, uHx.w); gRim = uHp.w; gSss = uHs.x; gSheen = uHs.y; gCoat = uHs.z;
      ${cut ? 'gSssC = vec3(1.05, 1.15, .55); gThin = .7; hW = gWN;' : ''}
      ${rig ? rig.body + rig.pre : ''}`,
    fRough: 'float roughnessFactor = clamp(hR, .05, 1.);', fMetal: 'float metalnessFactor = hMet;',
    fNormal: 'normal = normalize((viewMatrix * vec4(hW, 0.)).xyz);',
    fEmit: d.glow ? 'totalEmissiveRadiance += hA.rgb * hM.b * uHp.z;' : '',
    fPre: rig ? rig.post : '',
  });
}

// A pack in use by one set. Static placements merge into a single draw per chunk.
export class Heroes {
  constructor(S, pack, o = {}) { this.S = S; this.pack = pack; this.o = o; this.list = []; this.mat = heroMat(S.R, pack, o, o.rig === false ? null : S.rig); S.trash.push(this.mat); (S.heroes ||= []).push(this); }
  has(k) { return this.pack.models.has(k); }
  get(k) { const e = this.pack.models.get(k); if (!e) throw new Error(`no hero model ${k} in ${this.pack.name}`); return e; }
  size(k) { return this.get(k).geo.boundingBox.getSize(new THREE.Vector3()).toArray(); }
  // Place a static copy. s: number or [x,y,z]. o: {rx, rz}
  put(k, x, y, z, yaw = 0, s = 1, o = {}) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, yaw, o.rz || 0, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    this.list.push({ g: this.get(k).geo, M, x, z }); return this;
  }
  // Same, in a Geo's current frame.
  on(g, k, x = 0, y = 0, z = 0, yaw = 0, s = 1, o = {}) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, yaw, o.rz || 0, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)).premultiply(g.m);
    this.list.push({ g: this.get(k).geo, M, x: M.elements[12], z: M.elements[14] }); return this;
  }
  mesh(geo, o = {}) { const m = new THREE.Mesh(geo, o.mat || this.mat); m.castShadow = o.shadow ?? this.o.shadow ?? true; m.receiveShadow = true; m.name = 'hero:' + this.pack.name; return m; }
  // A standalone copy for moving parts.
  object(k, o = {}) { return this.mesh(this.get(k).geo, o); }
  // Many copies of one model: [[x,y,z,yaw,s]]
  inst(k, list, o = {}) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(this.get(k).geo, o.mat || this.mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    list.forEach(([x, y, z, ry = 0, s = 1, rx = 0, rz = 0], i) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? Sc.set(...s) : Sc.setScalar(s))));
    m.computeBoundingSphere(); m.castShadow = o.shadow ?? this.o.shadow ?? true; m.receiveShadow = true; m.name = 'hero:' + k; this.S.root.add(m); this.S.trash.push(m); return m;
  }
  merge(list) {
    let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    let ov = 0, oi = 0;
    for (const { g, M } of list) {
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = p.length / 3; nm.getNormalMatrix(M);
      for (let i = 0; i < c; i++) { v.fromArray(p, i * 3).applyMatrix4(M).toArray(P, (ov + i) * 3); v.fromArray(n, i * 3).applyMatrix3(nm).normalize().toArray(N, (ov + i) * 3); }
      U.set(g.attributes.uv.array, ov * 2); const idx = g.index.array; for (let i = 0; i < idx.length; i++) I[oi + i] = idx[i] + ov;
      ov += c; oi += idx.length;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    this.S.trash.push(g); return g;
  }
  build(chunk = 0) {
    const cells = new Map();
    for (const e of this.list) { const k = chunk ? Math.floor(e.x / chunk) + ',' + Math.floor(e.z / chunk) : 0; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    for (const l of cells.values()) this.S.root.add(this.mesh(this.merge(l)));
    this.list = [];
  }
}
export async function heroes(S, name, o = {}) {
  const [pack, det] = await Promise.all([loadPack(S.R, name, o.lean), o.detail && tier(S.R) >= 2 ? surfMaps(S.R, o.detail.surf) : null]);
  return new Heroes(S, pack, det ? { ...o, detail: { ...o.detail, a: det.a, n: det.n, mean: det.mean[0] * 0.2126 + det.mean[1] * 0.7152 + det.mean[2] * 0.0722 } } : { ...o, detail: null });
}

// ------------------------------------------------------------------ tiling surfaces
// -> { a, n, tile, mean, rough } in the layout of the shared library.
export async function surfMaps(R, name, o = {}) {
  const d = SURF[name]; if (!d) throw new Error('no hero surface ' + name);
  const cap = o.cap || [256, 512, 512, 2048, 2048][tier(R)];
  const [a, n] = await Promise.all([tex(R, 's-' + name, { srgb: true, repeat: true, cap }), tier(R) ? tex(R, 's-' + name + '-n', { repeat: true, cap }) : (FLATN ||= flat(128, 128, 200))]);
  return { a, n, tile: d.tile, mean: d.mean, rough: d.r };
}

// The library's surface shader (relief, self-shadowing, weathering) over one of our own scans.
// Geometry carries uv in metres (+v up), optional s3s (curvature, wear, occlusion) and vertex colours that multiply.
// o: {like, scale, pom, normal, rough, grime, moss, wet, wear, tint, mul, vcol, double, carve, macro}
export async function surface(S, name, o = {}) {
  const R = S.R, d = SURF[name], mp = await surfMaps(R, name, o);
  let m = R.material(o.like || d.like || 'rock', { unique: true, uv: 'mesh', vcol: !!o.vcol, double: !!o.double, ...(o.pom !== undefined ? { pom: o.pom } : d.pom !== undefined ? { pom: d.pom } : {}), ...(o.tint ? { tint: o.tint } : {}), ...(o.grime !== undefined ? { grime: o.grime } : {}), ...(o.moss !== undefined ? { moss: o.moss } : {}), ...(o.wet ? { wet: o.wet } : {}), ...(o.wear !== undefined ? { wear: o.wear } : {}), ...(o.carve !== undefined ? { carve: o.carve } : {}) });
  const u = m.u;
  if (u?.tA && u.uMean && u.uR) {
    u.tA = { value: mp.a }; u.tN = { value: mp.n };
    u.uMean.value.set(mp.mean[0], mp.mean[1], mp.mean[2], 1 / (mp.tile * (o.scale || 1)));
    u.uR.value.set(mp.rough[0], mp.rough[1], mp.rough[2], o.rough !== undefined ? o.rough - mp.rough[3] : 0);
    if (u.uP) u.uP.value.y *= o.normal ?? 1;
    if (u.uM) { u.uM.value.y = 0; u.uM.value.z = o.macro ?? 1; }
  } else { m = new THREE.MeshStandardMaterial({ map: mp.a, roughness: mp.rough[3], vertexColors: !!o.vcol, side: o.double ? THREE.DoubleSide : THREE.FrontSide }); }
  if (o.mul !== undefined) { const c = col3(o.mul); m.color.setRGB(c.x, c.y, c.z); }
  S.trash.push(m);
  if (S.rig && o.rig !== false) m = S.rig.wrap(m, true);
  m.name = 'surf:' + name;
  return m;
}

// Turn a Geo built in kit fashion into geometry for `surface`: its tints become multipliers and its occlusion carries over.
export function surfGeo(S, geo, o = {}) {
  const out = [];
  for (const part of geo.geometries()) {
    const g = part.geometry, C = g.attributes.s3c.array, n = C.length / 4, c = new Float32Array(n * 3), ref = o.ref || 0.5;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = C[i * 4 + 3] ? (C[i * 4 + j] / 255 / ref) ** 2.2 : 1;
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('s3c'); g.deleteAttribute('s3m'); out.push(g); S.trash.push(g);
  }
  return out;
}
// Mesh(es) of a Geo wearing a hero surface.
export function clad(S, geo, mat, o = {}) {
  const grp = new THREE.Group(); grp.name = mat.name;
  for (const g of surfGeo(S, geo, o)) { const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; grp.add(m); }
  if (o.add !== false) S.root.add(grp);
  return grp;
}

// Divide a kit model in two: the triangles of one surface go to `yes`, the rest to `no`.
export function split(geo, id, yes, no) {
  const want = MATS[id].i;
  for (const [dst, keep] of [[yes, true], [no, false]]) {
    dst.stamp(geo);
    for (const b of dst.bufs.values()) { let n = 0; const I = b.i.a; for (let t = 0; t < b.i.n; t += 3) if ((b.m.a[I[t] * 4] === want) === keep) { I[n++] = I[t]; I[n++] = I[t + 1]; I[n++] = I[t + 2]; } b.i.n = n; }
  }
}
