// Models built in Blender by tests/blindsight/art/props.py, plus static batching.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { material, wantsShape, cuts, hasRelief, settings } from './materials.js';
import { hub, reg } from './core/hub.js';
import { analyse, solids, WEAR_ONLY, NO_EDGE } from './shape.js';

export const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map();

export function loadKit(group) {
  return pack(`kit/${group}.bin`).then(pk => {
    const { pos, nrm, uv, col, tri } = pk.v;
    for (const [name, m] of Object.entries(pk.models)) {
      if (models.has(name)) continue;
      models.set(name, Promise.all(m.g.map(async ([mn, start, cnt]) => {
        const uvq = mn.startsWith('scan') ? 32000 : 128;
        const remap = new Map(), idx = new Uint32Array(cnt);
        for (let i = 0; i < cnt; i++) { const k = tri[start + i]; let j = remap.get(k); if (j === undefined) remap.set(k, j = remap.size); idx[i] = j; }
        const n = remap.size, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), C = new Float32Array(n * 4);
        for (const [k, j] of remap) {
          for (let c = 0; c < 3; c++) { P[j * 3 + c] = pos[k * 3 + c]; N[j * 3 + c] = nrm[k * 3 + c] / 127; C[j * 4 + c] = lin[col[k * 4 + c]]; }
          C[j * 4 + 3] = col[k * 4 + 3] / 255; T[j * 2] = uv[k * 2] / uvq; T[j * 2 + 1] = uv[k * 2 + 1] / uvq;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(T, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4));
        geo.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1)); geo.computeBoundingSphere();
        return { name: mn, geo, mat: await material(mn) };
      })).then(async parts => {
        const want = name.endsWith('far') ? [] : parts.filter(p => wantsShape(p.name)); // distant stand-ins need no relief
        if (want.length) {
          const eps = Math.max(5e-4, (pk.scale?.pos || 0) * 0.6);
          let inside;
          if (want.some(p => cuts(p.name))) {
            const hard = parts.filter(p => !/^(scan|leaf|glow|pane|lamp)/.test(p.name));
            const P = new Float32Array(hard.reduce((s, p) => s + p.geo.attributes.position.array.length, 0)), I = new Uint32Array(hard.reduce((s, p) => s + p.geo.index.count, 0));
            let op = 0, oi = 0;
            for (const p of hard) { const a = p.geo.attributes.position.array, ix = p.geo.index.array; P.set(a, op); for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + op / 3; op += a.length; oi += ix.length; }
            inside = solids(P, I, eps);
          }
          for (const p of want) {
            const deep = hasRelief(p.name);
            if (!deep && settings.tier < 2) continue; // phones measure only what carries relief
            const cut = shape(p.geo, { lite: !deep, eps, inside, floor: m.lo[1] < 0.05 ? Math.max(m.lo[1], 0) + 0.01 : undefined, clip: cuts(p.name) });
            if (cut) { p.mat = await material(p.name, true); p.cut = true; }
          }
        }
        return { name, parts, box: new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi)) };
      }));
    }
  });
}
const SHAPED = ['aTan', 'aBit', 'aCurv', 'aEdge'];
// Measure a geometry and store what the surface shader needs. Returns whether its outline may be cut.
export function shape(geo, o) {
  const A = geo.attributes, r = analyse({ pos: A.position.array, nrm: A.normal.array, uv: A.uv.array, idx: geo.index.array }, o);
  for (const [k, at] of Object.entries(A)) {
    const w = at.itemSize, out = new Float32Array(r.src.length * w);
    for (let j = 0; j < r.src.length; j++) for (let c = 0; c < w; c++) out[j * w + c] = at.array[r.src[j] * w + c];
    geo.setAttribute(k, new THREE.BufferAttribute(out, w));
  }
  [r.tan, r.bit, r.curv, r.edge].forEach((a, i) => geo.setAttribute(SHAPED[i], new THREE.BufferAttribute(a, 4)));
  geo.setIndex(new THREE.BufferAttribute(r.idx, 1)); geo.clearGroups();
  return r.clips;
}

export const KITS = {
  ship: 'pod podshut table chair console rack galley medbed biobench tank tent tent2 hatch bulkhead spine bundle drumrib stairs fab lockers pipes machine couch keypad wallscreen lightbar crate stool strut cage waldo gun bell sensor beacon wreck',
  alien: 'rorschach rorschachfar spire spire2 arch gutrib teeth flakes nodules stalag pillar septum dashes web tendrils stack shard',
  craft: 'theseus shuttle probe jack sled skimmer comet asteroid asteroid2 debris mirror target',
  earth: 'sofa loungechair armchair coffeetable sideboard dining dchair sidetable floorlamp pendant kitchen fridge bin shelf desk window drapes door art rug houseplant bed wardbed wardfull visitor booth bar orbs neon hightable divan chime celltable cellstool celldoor cagelamp swings climber slide fence bench stone boulder tree tree2 treefar bush tufts school tower1 tower2 tower3 heaven streetlamp planter kiosk car barrier',
  clutter: 'toolbox medkit pcrate container jerrycan gastank cart chest boxes utility trashcan cablecoil canisters case duffel bulbs bookpile smallplant wastebin bollard pebbles chips spores scrap',
};
const HOME = Object.fromEntries(Object.entries(KITS).flatMap(([k, l]) => l.split(' ').map(n => [n, k])));
const swapped = new Map();
export async function model(name) {
  const S = reg.models[name];
  if (S && hub.on(S.owner || '') && hub.level >= (S.minLevel ?? 1)) {
    const k = name + hub.level;
    if (!swapped.has(k)) swapped.set(k, Promise.resolve().then(() => S(name, { hub })).catch(e => { console.error('[model ' + name + ']', e?.stack || e); hub.errors = (hub.errors || 0) + 1; swapped.delete(k); return legacyModel(name); }));
    return swapped.get(k);
  }
  return legacyModel(name);
}
export async function legacyModel(name) {
  if (!models.has(name) && HOME[name]) await loadKit(HOME[name]);
  if (!models.has(name)) throw new Error('Unknown model ' + name);
  return models.get(name);
}

const noShadow = n => n === 'glow' || n === 'glass' || n === 'lamp' || n === 'pane' || n === 'screen';
export function instance(md, { shadow = true } = {}) {
  const g = new THREE.Group();
  for (const p of md.parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.castShadow = shadow && !noShadow(p.name) && p.cast !== false; mesh.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
    g.add(mesh);
  }
  g.userData.model = md;
  return g;
}

// Collects static placements and merges them into one mesh per material.
export class Batch {
  constructor() { this.items = []; this.inst = new Map(); }
  add(md, matrix, tint) { this.items.push({ md, matrix, tint }); }
  many(md, matrix, tint, shadow = true, cell = 0) {
    const k = md.name + (shadow ? '' : '!') + (cell ? Math.floor(matrix.elements[12] / cell) + ',' + Math.floor(matrix.elements[14] / cell) : '');
    if (!this.inst.has(k)) this.inst.set(k, { md, list: [], shadow });
    this.inst.get(k).list.push({ matrix, tint });
  }
  build(parent, cell = 80) {
    const buckets = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const it of this.items) {
      v.setFromMatrixPosition(it.matrix);
      const ck = `${Math.floor(v.x / cell)},${Math.floor(v.z / cell)}`;
      for (const p of it.md.parts) {
        if (p.own) { // authored models keep their own attributes and are drawn instanced
          const k2 = it.md.name + '*'; if (!this.inst.has(k2)) this.inst.set(k2, { md: { name: it.md.name, parts: it.md.parts.filter(q => q.own) }, list: [], shadow: true });
          this.inst.get(k2).list.push({ matrix: it.matrix, tint: it.tint }); break;
        }
      }
      for (const p of it.md.parts) {
        if (p.own) continue;
        const k = p.name + (p.cut ? '!' : p.geo.attributes.aTan ? '+' : '') + ck;
        if (!buckets.has(k)) buckets.set(k, { p, list: [], nv: 0, ni: 0 });
        const b = buckets.get(k); b.list.push({ geo: p.geo, ...it }); b.nv += p.geo.attributes.position.count; b.ni += p.geo.index.count;
      }
    }
    const out = [];
    for (const b of buckets.values()) {
      const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 4);
      const I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      const X = b.list[0].geo.attributes.aTan ? SHAPED.map(() => new Float32Array(b.nv * 4)) : null;
      let ov = 0, oi = 0;
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf' || b.p.name === 'screen' || b.p.name === 'pane' || b.p.name.startsWith('scan');
        for (let i = 0; i < n; i++) {
          const x = a.position.array[i * 3], y = a.position.array[i * 3 + 1], z = a.position.array[i * 3 + 2], o = (ov + i) * 3;
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const nx = a.normal.array[i * 3], ny = a.normal.array[i * 3 + 1], nz = a.normal.array[i * 3 + 2];
          const X = f[0] * nx + f[3] * ny + f[6] * nz, Y = f[1] * nx + f[4] * ny + f[7] * nz, Z = f[2] * nx + f[5] * ny + f[8] * nz, l = 1 / (Math.hypot(X, Y, Z) || 1);
          N[o] = X * l; N[o + 1] = Y * l; N[o + 2] = Z * l;
          const k = keepUv ? 1 : s;
          T[(ov + i) * 2] = a.uv.array[i * 2] * k; T[(ov + i) * 2 + 1] = a.uv.array[i * 2 + 1] * k;
          const c = (ov + i) * 4, ca = a.color.array;
          C[c] = ca[i * 4] * (tint ? tint.r : 1); C[c + 1] = ca[i * 4 + 1] * (tint ? tint.g : 1); C[c + 2] = ca[i * 4 + 2] * (tint ? tint.b : 1); C[c + 3] = ca[i * 4 + 3];
        }
        if (X) {
          const [ta, bi, cu, ed] = SHAPED.map(n => a[n].array), k = keepUv ? s : 1;
          for (let i = 0; i < n; i++) {
            const q = i * 4, o = (ov + i) * 4;
            for (let j = 0; j < 2; j++) {
              const src = j ? bi : ta, x = src[q], y = src[q + 1], z = src[q + 2];
              X[j][o] = (e[0] * x + e[4] * y + e[8] * z) / s; X[j][o + 1] = (e[1] * x + e[5] * y + e[9] * z) / s; X[j][o + 2] = (e[2] * x + e[6] * y + e[10] * z) / s; X[j][o + 3] = src[q + 3] * k;
            }
            X[2][o] = cu[q] / s; X[2][o + 1] = cu[q + 1] / s; X[2][o + 2] = cu[q + 2] / s; X[2][o + 3] = cu[q + 3] * s;
            for (let c = 0; c < 4; c++) { const d = ed[q + c]; X[3][o + c] = d >= NO_EDGE ? d : d >= WEAR_ONLY ? Math.min(1000, (d - WEAR_ONLY) * s) + WEAR_ONLY : Math.min(1000, d * s); }
          }
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      if (X) SHAPED.forEach((n, i) => g.setAttribute(n, new THREE.BufferAttribute(X[i], 4)));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, b.p.mat);
      mesh.castShadow = !noShadow(b.p.name); mesh.receiveShadow = b.p.name !== 'glow' && b.p.name !== 'leaf';
      mesh.matrixAutoUpdate = false; mesh.userData.own = true;
      parent.add(mesh); out.push(mesh);
    }
    const white = new THREE.Color(1, 1, 1);
    for (const { md, list, shadow } of this.inst.values()) for (const p of md.parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      const tinted = list.some(l => l.tint);
      list.forEach((l, i) => { im.setMatrixAt(i, l.matrix); if (tinted) im.setColorAt(i, l.tint || white); });
      im.castShadow = shadow && !noShadow(p.name) && p.cast !== false; im.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
      im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    this.items = []; this.inst.clear();
    return out;
  }
}
