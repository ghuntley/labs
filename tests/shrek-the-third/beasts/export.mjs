// Exports characters as skinned glTF binaries with vertex colours, one material per surface, painted eyes and baked clips.
//   node tests/shrek-the-third/beasts/export.mjs outdir shrek,fiona:royal [--clips idle,walk,run,wave] [--fps 20]
// The runtime's shader detail, fur and live secondary motion are not part of the export.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { CAST, CLIPS } from '../../../games/shrek-the-third/core/vocab.js';
import { LOCO } from '../../../games/shrek-the-third/beasts/rt/clips.js';
import { makeCast, spawn, play } from './harness.mjs';

const argv = process.argv.slice(2), opt = { clips: 'idle,walk,run,cheer,wave,laugh,fight_idle,jab', fps: 20 }, rest = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else rest.push(argv[i]);
const [out = '/tmp/cast-glb', list = 'shrek'] = rest, fps = +opt.fps;
mkdirSync(out, { recursive: true });

function glb(J, chunks) {
  let len = 0; const views = chunks.map(c => { const v = { buffer: 0, byteOffset: len, byteLength: c.byteLength }; len += (c.byteLength + 3) & ~3; return v; });
  const bin = Buffer.alloc(len); chunks.forEach((c, i) => Buffer.from(c.buffer, c.byteOffset, c.byteLength).copy(bin, views[i].byteOffset));
  J.bufferViews = views; J.buffers = [{ byteLength: len }];
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const h = Buffer.alloc(20), b = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + len, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
  b.writeUInt32LE(len, 0); b.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, js, b, bin]);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function png(N, fn) {
  const raw = Buffer.alloc(N * (N * 3 + 1));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = fn((x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1); for (let k = 0; k < 3; k++) raw[y * (N * 3 + 1) + 1 + x * 3 + k] = Math.round(255 * Math.min(1, Math.max(0, c[k])) ** (1 / 2.2)); }
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); let c = ~0; for (const v of b.subarray(4, 8 + d.length)) c = CRC[(c ^ v) & 255] ^ (c >>> 8); b.writeUInt32BE(~c >>> 0, 8 + d.length); return b; };
  const h = Buffer.alloc(13); h.writeUInt32BE(N, 0); h.writeUInt32BE(N, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The same iris, pupil and white the runtime shader draws, over eyeball offsets -1..1.
const eyePng = (t, [ir, ps, slit, ring]) => png(128, (x, y) => {
  const r = Math.hypot(x, y), pr = Math.hypot(x / ir * (1 + 2.2 * slit), y / ir * (1 - 0.38 * slit)), fib = 0.9 + 0.15 * Math.sin(Math.atan2(y, x) * 40);
  const warm = 1 - ss(ps, ps + 0.45, pr), dark = 1 - 0.75 * ss(0.72, 1, r / ir) * ring, open = ss(ps - 0.04, ps + 0.04, pr), white = ss(ir - 0.02, ir + 0.03, r), red = 0.6 * ss(0.55, 1, r);
  return [0, 1, 2].map(k => { const i = (t.c[k] * fib * (1 + 0.5 * warm) + t.c2[k] * 0.5 * warm) * dark, s = [0.86, 0.83, 0.8][k] * (1 - red) + [0.75, 0.5, 0.45][k] * red; return (0.01 + (i - 0.01) * open) * (1 - white) + s * white; });
});

const K = await makeCast(3);
for (const id of list.split(',')) {
  const s = spawn(K, id), m = s.f.model, nv = m.pos.length / 3, nb = m.bones.length;
  const chunks = [], J = { asset: { version: '2.0', generator: 'shrek-the-third cast exporter' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], skins: [], materials: [], accessors: [], animations: [] };
  const acc = (arr, type, ct, o = {}) => { const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type]; chunks.push(arr); J.accessors.push({ bufferView: chunks.length - 1, componentType: ct, count: arr.length / n, type, ...o }); return J.accessors.length - 1; };
  const F = 5126, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); }
  const col = new Uint8Array(nv * 4);
  for (let i = 0; i < nv; i++) { const ao = 0.6 + 0.4 * m.color[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(255 * (m.color[i * 4 + k] / 255) ** 2 * ao); col[i * 4 + 3] = 255; }
  const attributes = { POSITION: acc(m.pos, 'VEC3', F, { min: lo, max: hi }), NORMAL: acc(m.nrm, 'VEC3', F), COLOR_0: acc(col, 'VEC4', 5121, { normalized: true }), JOINTS_0: acc(m.si, 'VEC4', 5121), WEIGHTS_0: acc(m.sw, 'VEC4', 5121, { normalized: true }) };

  // nodes: bones, then sockets, then the mesh
  const restT = m.bones.map(b => (b.parent >= 0 ? b.p.map((v, k) => v - m.bones[b.parent].p[k]) : b.p.slice()));
  m.bones.forEach((b, i) => { J.nodes.push({ name: b.name, translation: restT[i] }); });
  m.bones.forEach((b, i) => { if (b.parent >= 0) (J.nodes[b.parent].children ||= []).push(i); else J.scenes[0].nodes.push(i); });
  for (const [n, so] of Object.entries(m.sockets)) { const i = J.nodes.push({ name: 'socket_' + n, translation: so.p.map((v, k) => v - m.bones[so.bone].p[k]), ...(so.q ? { rotation: so.q } : {}) }) - 1; (J.nodes[so.bone].children ||= []).push(i); }
  const ibm = new Float32Array(nb * 16); m.bones.forEach((b, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.p[0], -b.p[1], -b.p[2], 1], i * 16));
  J.skins.push({ joints: m.bones.map((_, i) => i), inverseBindMatrices: acc(ibm, 'MAT4', F) });

  const by = m.mats.map(() => []); for (let t = 0; t < m.index.length; t += 3) by[m.surf[m.index[t] * 4]].push(m.index[t], m.index[t + 1], m.index[t + 2]);
  const prims = [];
  let eyeAttr = null;
  if (m.mats.some(t => t.kind === 'eye')) {
    const uv = new Float32Array(nv * 2); for (let i = 0; i < nv * 2; i++) uv[i] = m.uv[i] * 0.5 + 0.5;
    const { COLOR_0, ...rest } = attributes; eyeAttr = { ...rest, TEXCOORD_0: acc(uv, 'VEC2', F) };
    Object.assign(J, { images: [], textures: [], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }] });
  }
  m.mats.forEach((t, i) => {
    if (!by[i].length) return;
    const mat = { name: `${t.kind}_${i}`, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: Math.max(0, t.metal), roughnessFactor: t.rough }, ...(m.info.double ? { doubleSided: true } : {}), ...(t.emit ? { emissiveFactor: t.c.map(v => Math.min(1, v)) } : {}) };
    if (t.kind === 'eye') { chunks.push(eyePng(t, m.info.eye || [0.56, 0.45, 0, 1])); J.images.push({ bufferView: chunks.length - 1, mimeType: 'image/png' }); mat.pbrMetallicRoughness.baseColorTexture = { index: J.textures.push({ source: J.images.length - 1, sampler: 0 }) - 1 }; }
    prims.push({ attributes: t.kind === 'eye' ? eyeAttr : attributes, indices: acc(new m.index.constructor(by[i]), 'SCALAR', m.index instanceof Uint32Array ? 5125 : 5123), material: J.materials.push(mat) - 1 });
  });
  J.meshes.push({ name: id, primitives: prims });
  J.scenes[0].nodes.push(J.nodes.push({ name: id.replace(':', '_'), mesh: 0, skin: 0 }) - 1);

  // bake clips
  const H = CAST[id.split(':')[0]][1];
  for (const clip of opt.clips.split(',').filter(Boolean)) {
    const c = CLIPS[clip]; if (!c) { console.warn('unknown clip', clip); continue; }
    const f = spawn(K, id), gait = !!LOCO[clip];
    if (c.loop) { f.a.base = clip; if (gait) f.a.speed = (clip === 'walk' ? 0.9 : 3) * Math.max(0.6, H); }
    f.step(1);
    let dur = c.dur; if (gait) { const g = f.f.rig.g, cad = g ? g.v / g.stride : f.f.gs?.gp?.cad || 1.5; dur = 1 / cad; }
    if (!c.loop) play(f.a, clip, { hold: true });
    const n = Math.max(2, Math.round(dur * fps)), dt = dur / n, T = new Float32Array(n + 1), tr = [], ro = [], sc = [];
    for (let b = 0; b < nb; b++) { tr.push(new Float32Array((n + 1) * 3)); ro.push(new Float32Array((n + 1) * 4)); sc.push(new Float32Array((n + 1) * 3)); }
    for (let k = 0; k <= n; k++) {
      if (k) f.step(dt, dt); else f.f.update(0, f.a, f.ctx);
      T[k] = k * dt;
      f.f.skel.bones.forEach((o, b) => { o.position.toArray(tr[b], k * 3); o.quaternion.toArray(ro[b], k * 4); o.scale.toArray(sc[b], k * 3); });
    }
    const input = acc(T, 'SCALAR', F, { min: [0], max: [T[n]] }), A = { name: clip, samplers: [], channels: [] };
    const add = (b, path, arr, type, w, base) => {
      let moves = false, off = false; for (let i = 0; i < arr.length; i++) { if (Math.abs(arr[i] - arr[i % w]) > 1e-4) moves = true; if (Math.abs(arr[i] - base[i % w]) > 1e-4) off = true; }
      if (!moves && !off) return;
      const smp = moves ? { input, output: acc(arr, type, F) } : { input: acc(new Float32Array([0]), 'SCALAR', F, { min: [0], max: [0] }), output: acc(arr.slice(0, w), type, F) };
      A.channels.push({ sampler: A.samplers.push({ ...smp, interpolation: 'LINEAR' }) - 1, target: { node: b, path } });
    };
    for (let b = 0; b < nb; b++) { add(b, 'translation', tr[b], 'VEC3', 3, restT[b]); add(b, 'rotation', ro[b], 'VEC4', 4, [0, 0, 0, 1]); add(b, 'scale', sc[b], 'VEC3', 3, [1, 1, 1]); }
    J.animations.push(A); f.f.dispose();
  }
  if (!J.animations.length) delete J.animations;
  const file = join(out, id.replace(':', '-') + '.glb'), buf = glb(J, chunks); writeFileSync(file, buf);
  console.log(file, `${(buf.length / 1e6).toFixed(2)} MB`, `${m.index.length / 3} tris`);
  s.f.dispose();
}
