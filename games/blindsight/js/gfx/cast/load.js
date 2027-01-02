// Loads the shared head kit, heads and costumes written by tests/blindsight/cast/build.py.
import * as THREE from '../three.js';
import { pack, tex } from '../assets.js';
import { hub } from '../core/hub.js';
import { BONE } from '../core/rig.js';
import { get, morphs, normals } from './codec.js';
import { groom } from './groom.js';

const dir = 'people/';
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
const phone = () => hub.level <= 2;
const T = (n, o = {}) => tex(dir + n + '.webp', { repeat: false, max: phone() ? 512 : 0, ...o });
const D = (n, o = {}) => T(n, { srgb: false, ...o });

const ranges = counts => { let o = 0; return counts.map(c => { const r = [o, c]; o += c; return r; }); };

export const loadKit = () => once('kit', async () => {
  const [pk, headmap, wrinkle, pores, eye, mouth, lash, hair, fabric] = await Promise.all([pack(dir + 'kit.bin'), D('headmap'), D('wrinkle'), D('pores', { repeat: true }), D('eye'), T('mouth'), D('lash'), D('hair', { max: phone() ? 1024 : 0 }), D('fabric', { repeat: true })]);
  const part = n => ({ loc: get(pk, n + 'l'), uv: get(pk, n + 'uv'), idx: get(pk, n + 'i'), lods: ranges(pk[n]) });
  const skin = part('s'), mth = part('m');
  const welded = p => Uint16Array.from(p.idx.subarray(0, p.lods[0][1]), i => p.loc[i]);
  return { pk, nu: pk.nu, ns: pk.ns, skin, mouth: mth, ws: welded(skin), wm: welded(mth), lashUv: get(pk, 'luv'), lashIdx: get(pk, 'li'), morphs: morphs(pk, 'k', pk.morphs), jaw: pk.jaw,
    tex: { headmap, wrinkle, pores, eye, mouth, lash, hair, fabric } };
});

// Normal change that goes with each shape, so that moving skin catches the light.
function withNormals(P, N, W, m, k, tmp, tmpN) {
  const { idx, d } = m, out = new Float32Array(d.length), dn = new Float32Array(d.length);
  tmp.set(P);
  for (let i = 0; i < idx.length; i++) for (let c = 0; c < 3; c++) { out[i * 3 + c] = d[i * 3 + c] * k; tmp[idx[i] * 3 + c] += out[i * 3 + c]; }
  normals(tmp, W, tmpN);
  for (let i = 0; i < idx.length; i++) for (let c = 0; c < 3; c++) dn[i * 3 + c] = tmpN[idx[i] * 3 + c] - N[idx[i] * 3 + c];
  return { idx, d: out, dn };
}

function skinAttrs(n, w, loc, ns) {
  const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = loc[i]; si[i * 4] = BONE.head; si[i * 4 + 1] = BONE.neck; si[i * 4 + 2] = BONE.chest2;
    if (v < ns) { sw[i * 4] = w[v * 3]; sw[i * 4 + 1] = w[v * 3 + 1]; sw[i * 4 + 2] = w[v * 3 + 2]; } else sw[i * 4] = 255;
  }
  return { skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
}
const rigid = (n, b) => { const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = typeof b === 'function' ? b(i) : b; sw[i * 4] = 255; } return { skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) }; };

// One geometry per level of detail over shared attributes.
export function lodGeometry(attrs, idx, groups) {
  const g = new THREE.BufferGeometry();
  for (const k in attrs) g.setAttribute(k, attrs[k]);
  g.setIndex(idx);
  if (groups.length === 1) g.setDrawRange(groups[0][0], groups[0][1]); // groups only apply to material arrays
  else groups.forEach(([s, c], i) => { if (c) g.addGroup(s, c, i); });
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  return g;
}

function hairGeometry(pk) {
  const A = (arr, k) => new THREE.BufferAttribute(Float32Array.from(arr), k);
  return groom(pk, B => {
    const nv = B.count, all = B.idx.concat(B.soft, B.low), c = B.idx.length, s = B.soft.length;
    const attrs = { position: A(B.p, 3), normal: A(B.n, 3), uv: A(B.uv, 2), aInfo: A(B.i, 4), aTan: A(B.t, 3), aSway: A(B.s, 1), ...rigid(nv, BONE.head) };
    const idx = new THREE.BufferAttribute(nv > 65535 ? Uint32Array.from(all) : Uint16Array.from(all), 1);
    const g = lodGeometry(attrs, idx, [[0, c]]);
    if (B.low.length) g.userData.shadow = [c + s, B.low.length];
    g.userData.soft = lodGeometry(attrs, idx, [[c, s]]);
    return g;
  }, phone());
}

function eyeGeometry(J, R) {
  const seg = phone() ? 12 : 20, rings = phone() ? [0, 0.3, 0.5, 0.8, 1.2, 1.8] : [0, 0.15, 0.3, 0.4, 0.46, 0.55, 0.7, 0.9, 1.2, 1.6, 2.1], per = seg * rings.length;
  const pos = new Float32Array(per * 6), nor = new Float32Array(per * 6), eye = new Float32Array(per * 6), idx = [];
  [BONE.eyeL, BONE.eyeR].forEach((b, e) => {
    rings.forEach((a, r) => { for (let i = 0; i < seg; i++) {
      const th = i / seg * Math.PI * 2, x = Math.sin(a) * Math.cos(th), y = Math.sin(a) * Math.sin(th), z = Math.cos(a), v = (e * per + r * seg + i) * 3;
      const bulge = 1 + 0.06 * Math.max(0, 1 - (a / 0.5) ** 2);
      eye.set([x, y, z], v); nor.set([x, y, z], v);
      pos.set([J[b * 3] + x * R * bulge, J[b * 3 + 1] + y * R * bulge, J[b * 3 + 2] + z * R * bulge], v);
      if (r < rings.length - 1) { const p = e * per + r * seg + i, q = e * per + r * seg + (i + 1) % seg; idx.push(p, p + seg, q + seg, p, q + seg, q); }
    } });
  });
  const n = per * 2;
  return lodGeometry({ position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aEye: new THREE.BufferAttribute(eye, 3), uv: new THREE.BufferAttribute(new Float32Array(n * 2), 2),
    aInfo: new THREE.BufferAttribute(new Float32Array(n * 4), 4), ...rigid(n, i => (i < per ? BONE.eyeL : BONE.eyeR)) }, new THREE.BufferAttribute(Uint16Array.from(idx), 1), [[0, idx.length]]);
}

export const loadHead = name => once('h:' + name + hub.level, async () => {
  const [kit, pk, map, nrm] = await Promise.all([loadKit(), pack(`${dir}${name}_head.bin`), T(name + '_f'), D(name + '_fn')]);
  const P = get(pk, 'p'), W = new Uint16Array(kit.ws.length + kit.wm.length); W.set(kit.ws); W.set(kit.wm, kit.ws.length);
  const N = normals(P, W), w = get(pk, 'w'), own = morphs(pk, 'o', pk.morphs);
  const names = Object.keys(kit.morphs), tmp = new Float32Array(P.length), tmpN = new Float32Array(P.length);
  const shapes = names.map(n => (own[n] ? withNormals(P, N, W, own[n], 1, tmp, tmpN) : withNormals(P, N, W, kit.morphs[n], pk.k, tmp, tmpN)));
  const shared = p => { const n = p.loc.length; return { uv: new THREE.BufferAttribute(p.uv, 2), aInfo: new THREE.BufferAttribute(new Uint8Array(n * 4), 4), ...skinAttrs(n, w, p.loc, kit.ns), index: new THREE.BufferAttribute(p.idx, 1) }; };
  const skinA = shared(kit.skin);
  if (pk.mark) { // rest-space coordinates across a mark on the skin
    const { c, x, y, r } = pk.mark, a = skinA.aInfo.array, L = kit.skin.loc; skinA.aInfo.normalized = true;
    for (let i = 0; i < L.length; i++) {
      const v = L[i] * 3, d = [P[v] - c[0], P[v + 1] - c[1], P[v + 2] - c[2]], dot = e => (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (r * 3);
      const q = t => Math.round(255 * Math.min(1, Math.max(0, t * 0.5 + 0.5)));
      a[i * 4] = q(dot(x)); a[i * 4 + 1] = q(dot(y)); a[i * 4 + 2] = Math.hypot(...d) < r * 4 ? 255 : 0;
    }
  }
  const lp = get(pk, 'lp'), ln = lp.length / 3, lnor = new Float32Array(lp.length); for (let i = 0; i < ln; i++) lnor[i * 3 + 2] = 1;
  const lash = { P: lp, anchor: get(pk, 'la'), shut: get(pk, 'lb'), attrs: { uv: new THREE.BufferAttribute(kit.lashUv, 2), normal: new THREE.BufferAttribute(lnor, 3), aInfo: new THREE.BufferAttribute(new Uint8Array(ln * 4), 4), ...rigid(ln, BONE.head) }, index: new THREE.BufferAttribute(kit.lashIdx, 1) };
  return { name, pk, kit, P, N, map, nrm, names, shapes, skin: skinA, mouth: shared(kit.mouth), lash, hair: pk.hair ? hairGeometry(pk) : null };
});

export const loadBody = model => once('b:' + model + hub.level, async () => {
  const pk = await pack(`${dir}${model}.bin`);
  const [head, map, nrm] = await Promise.all([loadHead(pk.head), T(model + '_b'), D(model + '_bn')]);
  const J = pk.v.j, P = get(pk, 'p'), idx = new THREE.BufferAttribute(get(pk, 'i'), 1);
  const attrs = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(get(pk, 'n'), 3, true), uv: new THREE.BufferAttribute(get(pk, 'uv'), 2),
    skinIndex: new THREE.BufferAttribute(get(pk, 'si'), 4), skinWeight: new THREE.BufferAttribute(get(pk, 'sw'), 4, true), aInfo: new THREE.BufferAttribute(get(pk, 'a'), 4, true) };
  let o = 0; const G = pk.groups.map(g => g.map(c => { const r = [o, c]; o += c; return r; }));
  const geos = G[0].map((_, l) => lodGeometry(attrs, idx, G.map(g => g[Math.min(l, g.length - 1)])));
  geos[0].userData.shadow = G[0][1];
  head.eyes ||= eyeGeometry(J, head.pk.eyeR);
  return { model, pk, J, head, map, nrm, geos };
});

// Frees GPU memory of bodies nobody wears; three uploads them again if they return.
export function trim(def) {
  def.geos.forEach(g => g.dispose()); def.map.dispose(); def.nrm.dispose();
  const h = def.head; h.map.dispose(); h.nrm.dispose(); h.eyes?.dispose(); h.hair?.forEach(g => { g.dispose(); g.userData.soft.dispose(); });
}
