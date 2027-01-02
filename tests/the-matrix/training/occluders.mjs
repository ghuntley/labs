// Bakes a coarse occupancy grid of each set's dressing, so conversation cameras avoid geometry
// that has no collider. Writes games/the-matrix/acts/training/sets/occluders.js.
//   node tests/the-matrix/training/occluders.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sets } from '../../../games/the-matrix/acts/training/index.js';
const { MeshoptDecoder: Dec } = await import(process.env.MESHOPT || '/tmp/gp/node_modules/meshoptimizer/index.js');
await Dec.ready;
const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');

// set: [box, cell, {groups kept in place}, {prop kind: [file, group]}]
const CFG = {
  'neb-core': [[-8, 0.25, -8, 8, 4, 8], 0.25, [], { jackchair: ['neb-core', 'jackchair'], screens: ['neb-core', 'prop_screens'] }],
  'neb-quarters': [[-10, 0.2, -2, 10, 2.6, 4.2], 0.2, ['prop_bed']],
  'neb-cockpit': [[-1.8, 0.3, -2.5, 1.8, 2.4, 2], 0.15, [], { seat: ['neb-cockpit', 'seat'], radar: ['neb-cockpit', 'radar'] }],
  'neb-mess': [[-4.8, 0.25, -3.6, 4.8, 3.0, 3.6], 0.2],
  'tr-infirmary': [[-4, 0.25, -4, 14, 3.5, 4], 0.25],
  'tr-restaurant': [[-10, 0.25, -9, 10, 3.5, 9], 0.25],
  'tr-desert': [[-18, 0.3, -14, 18, 4.3, 14], 0.4, [], { armchair: ['construct', 'armchair'], tv: ['construct', 'tv'] }],
  'tr-jump': [[-15, 0.4, -30, 15, 4.4, 0], 0.4],
  'construct/chairs': [[-3, 0.2, -2, 3, 1.8, 4], 0.2, [], { armchair: ['construct', 'armchair'], tv: ['construct', 'tv'] }],
  dojo: [[-11, 0.4, -7, 9.5, 4.4, 7], 0.4],
};

const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const buf = readFileSync(`${GAME}/assets/training/${name}.glb`), jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl));
  const bin = new Uint8Array(buf.buffer, buf.byteOffset + 28 + jl, buf.readUInt32LE(20 + jl));
  const acc = i => {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], e = v.extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride);
    Dec.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
    return a.componentType === 5126 ? new Float32Array(out.buffer) : a.componentType === 5125 ? new Uint32Array(out.buffer) : new Uint16Array(out.buffer);
  };
  const meshes = {};
  return cache[name] = J.nodes.filter(n => n.mesh !== undefined).map(n => ({ name: n.name, t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1],
    prims: meshes[n.mesh] ||= J.meshes[n.mesh].primitives.filter(p => !/glass|rt_(hull|gel)/.test(J.materials[p.material]?.name || '')).map(p => ({ P: acc(p.attributes.POSITION), I: acc(p.indices) })) }));
}
const qrot = ([x, y, z, w], v) => { const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };

const out = {};
for (const [key, [box, cell, keep = [], props = {}]] of Object.entries(CFG)) {
  const [id, variant] = key.split('/'), def = sets[id], N = [0, 1, 2].map(i => Math.round((box[i + 3] - box[i]) / cell));
  const area = new Float32Array(N[0] * N[1] * N[2]);
  const splat = (node, xf) => {
    for (const { P, I } of node.prims) {
      const W = new Float32Array(P.length);
      for (let i = 0; i < P.length; i += 3) W.set(xf([P[i], P[i + 1], P[i + 2]]), i);
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
        const u = [W[b] - W[a], W[b + 1] - W[a + 1], W[b + 2] - W[a + 2]], v = [W[c] - W[a], W[c + 1] - W[a + 1], W[c + 2] - W[a + 2]];
        const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; if (A < 1e-7) continue;
        let skip = false;
        for (let k = 0; k < 3; k++) if (Math.max(W[a + k], W[b + k], W[c + k]) < box[k] || Math.min(W[a + k], W[b + k], W[c + k]) > box[k + 3]) skip = true;
        if (skip) continue;
        const n = Math.min(400, Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v)) / (cell * 0.5))));
        const w = A / (n * n);
        for (let s = 0; s < n; s++) for (let t = 0; t < n; t++) {
          let fu = (s + 0.5) / n, fv = (t + 0.5) / n; if (fu + fv > 1) { fu = 1 - fu; fv = 1 - fv; }
          const q = [0, 1, 2].map(k => Math.floor((W[a + k] + u[k] * fu + v[k] * fv - box[k]) / cell));
          if (q[0] >= 0 && q[1] >= 0 && q[2] >= 0 && q[0] < N[0] && q[1] < N[1] && q[2] < N[2]) area[(q[1] * N[2] + q[2]) * N[0] + q[0]] += w;
        }
      }
    }
  };
  if (!variant) for (const n of load(id)) {
    const base = n.name.replace(/[._]\d+$/, '');
    if (n.name === 'static' || keep.includes(base) || (/\.\d+$|_\d{3}$/.test(n.name))) splat(n, p => { const r = qrot(n.r, [p[0] * n.s[0], p[1] * n.s[1], p[2] * n.s[2]]); return [r[0] + n.t[0], r[1] + n.t[1], r[2] + n.t[2]]; });
  }
  for (const p of Object.values({ ...def.props, ...(variant ? def.variants[variant].props : {}) })) {
    const src = props[p.kind]; if (!src) continue;
    const n = load(src[0]).find(n => n.name === src[1]), c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0);
    splat(n, v => [p.pos[0] + v[0] * c + v[2] * s, p.pos[1] + v[1], p.pos[2] - v[0] * s + v[2] * c]);
  }
  // Run-length encode occupied runs, ignoring thin cables.
  const runs = []; let cur = 0, len = 0, filled = 0;
  for (const a of area) { const on = a > cell * cell * 0.45 ? 1 : 0; filled += on; if (on === cur) len++; else { runs.push(len.toString(36)); cur = on; len = 1; } }
  runs.push(len.toString(36));
  out[key] = { o: box.slice(0, 3), c: cell, n: N, r: runs.join('.') };
  console.log(key, N.join('x'), `${(filled / area.length * 100).toFixed(1)}%`, out[key].r.length);
}
writeFileSync(`${GAME}/acts/training/sets/occluders.js`, '// Generated by tests/the-matrix/training/occluders.mjs. Occupancy of set dressing for camera placement.\nexport default ' + JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"') + ';\n');
