// Loads the shared head kit, heads and costumes written by tests/blindsight/cast/build.py.
import * as THREE from '../three.js';
import { pack, tex } from '../assets.js';
import { hub } from '../core/hub.js';
import { BONE } from '../core/rig.js';
import { get, morphs, normals } from './codec.js';

const dir = 'people/';
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
const phone = () => hub.level <= 2;
const T = (n, o = {}) => tex(dir + n + '.webp', { repeat: false, max: phone() ? 512 : 0, ...o });
const D = (n, o = {}) => T(n, { srgb: false, ...o });

const ranges = counts => { let o = 0; return counts.map(c => { const r = [o, c]; o += c; return r; }); };

export const loadKit = () => once('kit', async () => {
  const [pk, headmap, wrinkle, pores, eye, mouth, lash, hair, fabric] = await Promise.all([pack(dir + 'kit.bin'), D('headmap'), D('wrinkle'), D('pores', { repeat: true }), D('eye'), T('mouth'), D('lash'), D('hair', { max: phone() ? 512 : 0 }), D('fabric', { repeat: true })]);
  const part = n => ({ loc: get(pk, n + 'l'), uv: get(pk, n + 'uv'), idx: get(pk, n + 'i'), lods: ranges(pk[n]) });
  const skin = part('s'), mth = part('m');
  const welded = p => Uint16Array.from(p.idx.subarray(0, p.lods[0][1]), i => p.loc[i]);
  return { pk, nu: pk.nu, ns: pk.ns, skin, mouth: mth, ws: welded(skin), wm: welded(mth), lashUv: get(pk, 'luv'), lashIdx: get(pk, 'li'), morphs: morphs(pk, 'k', pk.morphs), tiles: pk.tiles, jaw: pk.jaw,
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

// Expands strand centre lines into ribbons. Lower levels keep fewer, wider cards with fewer segments.
function hairGeometry(kit, pk) {
  const { K, n } = pk.hair, P = get(pk, 'hp'), N = get(pk, 'hn'), W = get(pk, 'hw'), I = get(pk, 'hi');
  const cards = [];
  for (let c = 0; c < n; c++) cards.push({ c, tile: I[c * 4], layer: I[c * 4 + 1] / 255, rnd: I[c * 4 + 2] / 255, sw: I[c * 4 + 3] / 255 });
  const t = new THREE.Vector3(), nn = new THREE.Vector3(), s = new THREE.Vector3(), a = new THREE.Vector3();
  const cap = pk.v.cp ? { P: get(pk, 'cp'), N: get(pk, 'cn'), T: get(pk, 'ct'), uv: get(pk, 'cuv'), e: get(pk, 'ce'), I: get(pk, 'ci') } : null;
  const make = (list, segs, widen, solid, shade, withCap = !!cap) => {
    const M = segs + 1, nc = list.length * M * 2, nv = nc + (withCap ? cap.e.length : 0), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), info = new Float32Array(nv * 4), sway = new Float32Array(nv), idx = [], low = [];
    list.forEach(({ c, tile, layer, rnd, sw }, j) => {
      const [u0, v0, u1, v1] = kit.tiles[solid ? 4 : tile], flip = rnd * 7 % 1 > 0.5;
      for (let m = 0; m < M; m++) {
        const k = Math.round(m / segs * (K - 1)), i = c * K + k, i0 = c * K + Math.max(0, k - 1), i1 = c * K + Math.min(K - 1, k + 1), f = k / (K - 1);
        t.fromArray(P, i1 * 3).sub(a.fromArray(P, i0 * 3)).normalize();
        nn.set(N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127).normalize();
        s.crossVectors(t, nn).normalize(); const w = W[i] / 255 * 0.03 * widen;
        for (let e = 0; e < 2; e++) {
          const v = (j * M + m) * 2 + e, g = e ? 1 : -1;
          pos[v * 3] = P[i * 3] + s.x * g * w; pos[v * 3 + 1] = P[i * 3 + 1] + s.y * g * w; pos[v * 3 + 2] = P[i * 3 + 2] + s.z * g * w;
          // each lock is rounded across its width
          a.copy(nn).addScaledVector(s, g * (K > 8 ? 0.3 : 0.15)).normalize().toArray(nor, v * 3); t.toArray(tan, v * 3);
          uv[v * 2] = !!e !== flip ? u1 : u0; uv[v * 2 + 1] = v1 + (v0 - v1) * (K > 8 ? Math.pow(f, 0.8) : f);
          info.set([f, layer, rnd, 0], v * 4); sway[v] = sw * f * f;
        }
        if (m < segs) { const q = (j * M + m) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
        if (shade && (layer < 0.2 ? j % 2 === 0 : K > 8 ? j % 6 === 0 : j % 12 === 0) && m % 2 === 0 && m < segs) { const q = (j * M + m) * 2, r = q + 2 * Math.min(2, segs - m); low.push(q, q + 1, r, q + 1, r + 1, r); }
      }
    });
    if (withCap) {
      pos.set(cap.P, nc * 3); uv.set(cap.uv, nc * 2);
      for (let i = 0; i < cap.e.length * 3; i++) { nor[nc * 3 + i] = cap.N[i] / 127; tan[nc * 3 + i] = cap.T[i] / 127; }
      for (let i = 0; i < cap.e.length; i++) info.set([0.3 + 0.3 * (1 - cap.e[i] / 255), 0.55, 0.5, 1], (nc + i) * 4);
      for (const i of cap.I) { idx.push(nc + i); if (shade) low.push(nc + i); }
    }
    const A = (arr, k) => new THREE.BufferAttribute(arr, k);
    const attrs = { position: A(pos, 3), normal: A(nor, 3), uv: A(uv, 2), aInfo: A(info, 4), aTan: A(tan, 3), aSway: A(sway, 1), ...rigid(nv, BONE.head) };
    const all = idx.concat(low), g = lodGeometry(attrs, new THREE.BufferAttribute(nv > 65535 ? Uint32Array.from(all) : Uint16Array.from(all), 1), [[0, idx.length]]);
    if (low.length) g.userData.shadow = [idx.length, low.length];
    return g;
  };
  const S = K - 1, wisp = c => c.tile === 2 || c.tile === 8;
  const geos = [
    make(cards, S, 1, false, true),
    make(cards.filter((c, i) => !wisp(c) && (c.layer < 0.2 ? i % 3 : i % (K > 8 ? 2 : 3) === 0)), Math.max(3, Math.round(S * 0.6)), 1.35),
    make(cards.filter((c, i) => !wisp(c) && i % (c.layer < 0.2 ? 2 : K > 8 ? 5 : 8) === 0), Math.max(2, Math.round(S * 0.4)), 1.8, true),
  ];
  // feathered edges for the outer locks only
  geos.soft = make(cards.filter((c, i) => c.layer > 0.2 && (wisp(c) || i % 4 === 0)), S, 1, false, false, false);
  return geos;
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
  const lp = get(pk, 'lp'), ln = lp.length / 3, lnor = new Float32Array(lp.length); for (let i = 0; i < ln; i++) lnor[i * 3 + 2] = 1;
  const lash = { P: lp, anchor: get(pk, 'la'), shut: get(pk, 'lb'), attrs: { uv: new THREE.BufferAttribute(kit.lashUv, 2), normal: new THREE.BufferAttribute(lnor, 3), aInfo: new THREE.BufferAttribute(new Uint8Array(ln * 4), 4), ...rigid(ln, BONE.head) }, index: new THREE.BufferAttribute(kit.lashIdx, 1) };
  return { name, pk, kit, P, N, map, nrm, names, shapes, skin: shared(kit.skin), mouth: shared(kit.mouth), lash, hair: pk.hair ? hairGeometry(kit, pk) : null };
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
  const h = def.head; h.map.dispose(); h.nrm.dispose(); h.eyes?.dispose(); h.hair?.forEach(g => g.dispose()); h.hair?.soft.dispose();
}
