// Models built in Blender by tests/time-enough-for-love/art. Interiors carry baked light per vertex.
import * as THREE from './three.js';
import { unpack } from './assets.js';
import { material, useMaterial, hasShell, settings } from './materials.js';
import { reliefOf } from '../relief.js';
import { family } from './surface.js';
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

export function model(name) {
  if (!models.has(name)) {
    const job = (async () => {
      const pk = await unpack(`kit/${name}.bin`), m = pk.meta;
      const parts = await Promise.all(m.g.map(async g => {
        const q = undelta(pk.i16(g.p), 3, Uint16Array), pos = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + q[i] / 65535 * m.ext[i % 3];
        const nr = interleave(pk.i8(g.nr), 3), nrm = Float32Array.from(nr, v => v / 127);
        const uv = Float32Array.from(undelta(pk.i16(g.uv), 2), v => v / 256);
        const c = interleave(pk.u8(g.c), 4), col = new Float32Array(c.length);
        for (let i = 0; i < c.length; i++) col[i] = (i & 3) === 3 ? c[i] / 255 : lin[c[i]];
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
        geo.setIndex(new THREE.BufferAttribute(g.big ? pk.u32(g.i) : undelta(pk.i16(g.i), 1, Uint16Array), 1));
        if (g.l) { const l = interleave(pk.u8(g.l), 3); geo.setAttribute('bake', new THREE.BufferAttribute(Float32Array.from(l, v => (v / 255) ** 2 * m.lr), 3)); }
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        return { name: g.m, geo, baked: !!g.l, mat: await material(g.m, !!g.l) };
      }));
      if (settings.shell) addShell(parts, m.lo[1], name);
      const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.lo).add(new THREE.Vector3(...m.ext)));
      const md = { name, parts, marks: m.marks, box, meta: m.x || {}, shelled: settings.shell, level: settings.shell ? settings.pom : -1 };
      held.set(name, { md, gen, bytes: parts.reduce((n, p) => n + p.geo.attributes.position.count * 70, 0) });
      return md;
    })();
    job.catch(() => models.delete(name));
    models.set(name, job);
  }
  return models.get(name).then(async md => {
    const h = held.get(name); if (h) h.gen = gen;
    // the quality level may have changed since this model was read
    const want = settings.shell ? settings.pom : -1;
    if (md.level !== want) {
      if (settings.shell && !md.shelled) addShell(md.parts, md.box.min.y, name);
      md.shelled ||= settings.shell;
      await Promise.all(md.parts.map(async p => { p.mat = await material(p.name, p.baked); }));
      md.level = want;
    }
    for (const p of md.parts) useMaterial(p.mat); return md;
  });
}

// Edge distances, curvature and height above the model's foot, for relief and wear.
// Things that move keep clear of decals fixed in the world.
const MOVES = /^(wagonBody|wheel|carWheel|maxwell|sails|plow|wagon|goose|wing|libby|yacht|biplane|propeller|lander|cake|keg|recorder|staff|foil|accordion|blanket)$/;
const SHEETS = /^(furrows|crater|island|drift|blanket|spring|awning|cornfield)$/;
export function addShell(parts, foot = 0, name = '') {
  const solid = parts.filter(p => hasShell(p.name) || p.name === 'glass');
  const still = !MOVES.test(name), sheet = SHEETS.test(name);
  const list = solid.map(p => { const a = p.geo.attributes; return { pos: a.position.array, nrm: a.normal.array, uv: a.uv.array, idx: p.geo.index.array, on: hasShell(p.name), wild: family(p.name) === 4 && !/^(mud|turf|stubble|sand|dirt|gravel)$/.test(p.name) || sheet, still }; });
  reliefOf(list, parts.some(p => p.baked) ? 6 : 400);
  list.forEach((l, i) => {
    if (!l.on) return;
    const n = l.pos.length / 3, s = new Float32Array(n * 4), y0 = foot < -3 ? foot - 10 : Math.max(foot, 0);
    for (let v = 0; v < n; v++) { s[v * 4] = l.shell[v * 3]; s[v * 4 + 1] = l.shell[v * 3 + 1]; s[v * 4 + 2] = sheet ? 0 : l.shell[v * 3 + 2]; s[v * 4 + 3] = l.pos[v * 3 + 1] - y0; }
    solid[i].faces = l.faces;
    solid[i].geo.setAttribute('aEdge', new THREE.BufferAttribute(l.edge, 4)); solid[i].geo.setAttribute('aShell', new THREE.BufferAttribute(s, 4));
  });
}

const noShadow = n => n === 'glow' || n === 'thrust' || n === 'glass' || n === 'screen' || n === 'stars';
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
        const k = p.name + ck;
        if (!buckets.has(k)) buckets.set(k, { p, list: [], nv: 0, ni: 0 });
        const b = buckets.get(k); b.list.push({ geo: p.geo, ...it }); b.nv += p.geo.attributes.position.count; b.ni += p.geo.index.count;
      }
    }
    const out = [];
    for (const b of buckets.values()) {
      const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), T = new Float32Array(b.nv * 2), C = new Float32Array(b.nv * 4);
      const shelled = !!b.list[0].geo.attributes.aEdge, E = shelled && new Float32Array(b.nv * 4), H = shelled && new Float32Array(b.nv * 4);
      const I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      let ov = 0, oi = 0;
      for (const { geo, matrix, tint } of b.list) {
        const a = geo.attributes, n = a.position.count, e = matrix.elements; nm.getNormalMatrix(matrix); const f = nm.elements;
        const s = Math.hypot(e[0], e[1], e[2]), keepUv = b.p.name === 'leaf' || b.p.name === 'screen' || b.p.name === 'stars';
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
        if (shelled && a.aEdge) {
          const ea = a.aEdge.array, ha = a.aShell.array;
          for (let i = 0; i < n * 4; i += 4) {
            const c = ov * 4 + i;
            E[c] = ea[i] * s; E[c + 1] = ea[i + 1] * s; E[c + 2] = ea[i + 2] * s; E[c + 3] = ea[i + 3] * s;
            H[c] = ha[i] / s; H[c + 1] = ha[i + 1] * s; H[c + 2] = ha[i + 2]; H[c + 3] = ha[i + 3] * s;
          }
        }
        const flip = matrix.determinant() < 0, idx = geo.index.array;
        for (let i = 0; i < idx.length; i += 3) { I[oi + i] = idx[i] + ov; I[oi + i + 1] = idx[i + (flip ? 2 : 1)] + ov; I[oi + i + 2] = idx[i + (flip ? 1 : 2)] + ov; }
        ov += n; oi += idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
      if (shelled) { g.setAttribute('aEdge', new THREE.BufferAttribute(E, 4)); g.setAttribute('aShell', new THREE.BufferAttribute(H, 4)); }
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
