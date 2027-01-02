// Models built in Blender by tests/left-hand-of-darkness/art. Interiors carry baked light per vertex.
import * as THREE from './three.js';
import { unpack } from './assets.js';
import { material, useMaterial, shaped, reliefOf, settings } from './materials.js';
import { relief, solids, FAR } from './relief.js';
import { undelta, interleave } from '../pack.js';

const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const models = new Map(), held = new Map(); let gen = 0;
// Let go of models no recent scene has used.
export function trimModels(keep, budget) {
  gen++; let bytes = 0; for (const h of held.values()) bytes += h.bytes;
  for (const [n, h] of [...held].sort((a, b) => a[1].gen - b[1].gen)) {
    if (bytes <= budget || gen - h.gen <= keep) break;
    for (const p of h.md.parts) p.geo.dispose();
    held.delete(n); models.delete(n); bytes -= h.bytes;
  }
}

// Things carried or hung never gather dirt from the ground.
const HELD = /^(ski|pole|orb|gossiwor|gun|knife|cup|bundle|burden|plankLoad|standardHand|oar|keystone|bunting|pennant)$/;
export function addShape(geo, mat, pos, nrm, uv, idx, o = {}) {
  const scan = mat.startsWith('scan');
  const { edge, shell } = relief(pos, nrm, uv, idx, scan ? 0 : reliefOf(mat) * (o.k ?? 1), { ...o, align: !scan });
  geo.setAttribute('edge', new THREE.BufferAttribute(edge, 4)); geo.setAttribute('shell', new THREE.BufferAttribute(shell, 4));
  return geo;
}

// Fold a model's optional ornament into the parts that share its material.
function join(raw) {
  const by = new Map();
  for (const p of raw) {
    const a = by.get(p.g.m);
    if (!a) { by.set(p.g.m, p); continue; }
    const cat = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, n = a.pos.length / 3;
    const idx = new (n + p.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(a.idx.length + p.idx.length); idx.set(a.idx);
    for (let i = 0; i < p.idx.length; i++) idx[a.idx.length + i] = p.idx[i] + n;
    by.set(p.g.m, { g: a.g, pos: cat(a.pos, p.pos), nrm: cat(a.nrm, p.nrm), uv: cat(a.uv, p.uv), col: cat(a.col, p.col), idx });
  }
  return [...by.values()];
}

export function model(name) {
  if (!models.has(name)) {
    const job = (async () => {
      const pk = await unpack(`kit/${name}.bin`), m = pk.meta;
      const orn = settings.tier >= 2;
      let raw = m.g.filter(g => orn || !g.d).map(g => {
        const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + q[i] / 65535 * m.ext[i % 3];
        const nr = interleave(pk.i8(g.nr), 3), nrm = Float32Array.from(nr, v => v / 127);
        const uv = Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256);
        const c = interleave(pk.u8(g.c), 4), col = new Float32Array(c.length);
        for (let i = 0; i < c.length; i++) col[i] = (i & 3) === 3 ? c[i] / 255 : lin[c[i]];
        return { g, pos, nrm, uv, col, idx: g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array) };
      });
      if (orn && m.g.some(g => g.d)) raw = join(raw);
      const shape = raw.some(p => shaped(p.g.m));
      const hits = shape && raw.some(p => shaped(p.g.m) && !p.g.m.startsWith('scan')) ? solids(raw.filter(p => !/^(leaf|glow|thrust|pane|glass|banner|lava)$/.test(p.g.m))) : null;
      const faces = [];
      const parts = await Promise.all(raw.map(async ({ g, pos, nrm, uv, col, idx }) => {
        const geo = new THREE.BufferGeometry();
        if (shaped(g.m)) addShape(geo, g.m, pos, nrm, uv, idx, { ground: !g.l && !name.startsWith('r_'), k: g.l ? 0.7 : 1, hits, foot: HELD.test(name) ? -50 : 0, faces: /^(wool|fleece|leather|brocade|carpet|snow|drift|bark|wood|panel)$/.test(g.m) ? null : faces });
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        if (g.l) { const l = interleave(pk.u8(g.l), 3); geo.setAttribute('bake', new THREE.BufferAttribute(Float32Array.from(l, v => (v / 255) ** 2 * m.lr), 3)); }
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        return { name: g.m, geo, mat: await material(g.m, !!g.l) };
      }));
      const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.lo).add(new THREE.Vector3(...m.ext)));
      const md = { name, parts, marks: m.marks, box, meta: m.x || {}, faces };
      held.set(name, { md, gen, bytes: parts.reduce((n, p) => n + p.geo.attributes.position.count * (shape ? 100 : 70), 0) });
      return md;
    })();
    job.catch(() => models.delete(name));
    models.set(name, job);
  }
  return models.get(name).then(md => { const h = held.get(name); if (h) h.gen = gen; for (const p of md.parts) useMaterial(p.mat); return md; });
}

const noShadow = n => n === 'glow' || n === 'thrust' || n === 'glass' || n === 'lava';
export function instance(md, { shadow = true } = {}) {
  const g = new THREE.Group();
  for (const p of md.parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.castShadow = shadow && !noShadow(p.name); mesh.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
    g.add(mesh);
  }
  g.userData.model = md;
  return g;
}

// Collects static placements and merges them into one mesh per material.
export class Batch {
  constructor() { this.items = []; this.inst = new Map(); }
  add(md, matrix, tint) { this.items.push({ md, matrix, tint }); }
  many(md, matrix, tint, shadow = true) {
    // grouped by neighbourhood so what lies behind the camera is skipped
    const e = matrix.elements, k = md.name + (shadow ? '' : '!') + (md.box.max.y > 60 ? '' : Math.floor(e[12] / 160) + ',' + Math.floor(e[14] / 160));
    if (!this.inst.has(k)) this.inst.set(k, { md, list: [], shadow });
    this.inst.get(k).list.push({ matrix, tint });
  }
  build(parent, cell = 80) {
    const buckets = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const it of this.items) {
      v.setFromMatrixPosition(it.matrix);
      const ck = `${Math.floor(v.x / cell)},${Math.floor(v.z / cell)}`;
      for (const p of it.md.parts) {
        // models loaded before a change of quality may lack the shape data
        const k = p.name + (p.geo.attributes.edge ? '+' : '') + ck;
        if (!buckets.has(k)) buckets.set(k, { p, list: [], nv: 0, ni: 0 });
        const b = buckets.get(k); b.list.push({ geo: p.geo, ...it }); b.nv += p.geo.attributes.position.count; b.ni += p.geo.index.count;
      }
    }
    const out = [];
    for (const b of buckets.values()) {
      const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 4);
      const I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      const E = b.p.geo.attributes.edge ? new Float32Array(b.nv * 4) : null, S = E && new Float32Array(b.nv * 4);
      let ov = 0, oi = 0;
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf' || b.p.name === 'cinder' || b.p.name.startsWith('scan');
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
        if (E) {
          const k = keepUv ? 1 : s, ea = a.edge.array, sa = a.shell.array;
          for (let i = 0; i < n * 4; i += 4) {
            const o = ov * 4 + i;
            for (let j = 0; j < 4; j++) E[o + j] = ea[i + j] >= FAR ? FAR : Math.min(ea[i + j] * k, FAR * 0.4);
            S[o] = sa[i] * k; S[o + 3] = sa[i + 3] * s;
            if (sa[i + 2] < 0) { S[o + 1] = sa[i + 1]; S[o + 2] = -1; } else { S[o + 1] = sa[i + 1] / k; S[o + 2] = sa[i + 2] / k; }
          }
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      if (E) { g.setAttribute('edge', new THREE.BufferAttribute(E, 4)); g.setAttribute('shell', new THREE.BufferAttribute(S, 4)); }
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
      im.castShadow = shadow && !noShadow(p.name); im.receiveShadow = p.name !== 'glow' && p.name !== 'leaf';
      im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    this.items = []; this.inst.clear();
    return out;
  }
}
