// Compresses the converted cast and builds the shared animation file.
// NODE_PATH=<node_modules with @gltf-transform, meshoptimizer, sharp, three> node pack.mjs <work/cast> <assets>
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const req = createRequire((process.env.NODE_PATH ?? process.cwd()) + '/');
const { NodeIO, Document } = await import(req.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const F = await import(req.resolve('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder } = await import(req.resolve('meshoptimizer'));
const sharp = req('sharp');
const THREE = await import(req.resolve('three'));
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, out] = process.argv.slice(2);

let ref;
for (const f of readdirSync(src).filter(f => f.endsWith('.glb'))) {
  const doc = await io.read(`${src}/${f}`);
  if (f === 'holsten.glb') ref = await io.read(`${src}/${f}`);
  for (const m of doc.getRoot().listMaterials()) {
    if (m.getName() === 'opacity') { m.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true); }
    m.setRoughnessFactor(m.getName() === 'head' ? 0.55 : 0.8);
    const map = s => { const p = `${src}/${f.slice(0, -4)}_${m.getName()}_${s}.png`; return existsSync(p) ? doc.createTexture(`${m.getName()}_${s}`).setImage(readFileSync(p)).setMimeType('image/png') : null; };
    const r = map('r'), n = map('n2');
    if (r) { m.setMetallicRoughnessTexture(r).setRoughnessFactor(1).setMetallicFactor(0); if (m.getOcclusionTexture()) m.setOcclusionTexture(r); }
    if (n) m.setNormalTexture(n);
  }
  await doc.transform(F.dedup(), F.prune(), F.weld(),
    F.textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 78, resize: [768, 768] }),
    F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${out}/h_${f}`, doc);
}

// Animations: world rotations -> local rotations on the reference hierarchy, stored compactly.
const meta = JSON.parse(readFileSync(`${src}/anims.json`, 'utf8'));
const raw = readFileSync(`${src}/anims.raw`); const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const nodes = new Map(ref.getRoot().listNodes().map(n => [n.getName(), n]));
const bones = meta.bones, nb = bones.length, stride = 3 + nb * 4;
const parent = bones.map(b => bones.indexOf(nodes.get(b).getParentNode().getName()));
const rootNode = nodes.get('root');
const rootQ = new THREE.Quaternion(...rootNode.getRotation()), rootInv = rootQ.clone().invert();
const rootM = new THREE.Matrix4().fromArray(rootNode.getWorldMatrix()).invert();
const isFinger = b => b.includes('Finger');
const tracked = bones.map((b, i) => i).filter(i => !isFinger(bones[i]));
const fingers = bones.map((b, i) => i).filter(i => isFinger(bones[i]));
const chunks = []; let off = 0; const head = { bones: tracked.map(i => bones[i]), fingers: fingers.map(i => bones[i]), clips: {}, hip: nodes.get('Pelvis').getWorldTranslation()[1] };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), prev = [];
const push = arr => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(b); const o = off; off += b.length; return o; };
for (const [name, c] of Object.entries(meta.clips)) {
  const base = c.off / 4, n = c.n;
  const W = (k, i, q) => q.fromArray(data, base + k * stride + 3 + i * 4);
  const local = (k, i) => { W(k, i, qa); const p = parent[i]; if (p < 0) qb.copy(rootInv); else W(k, p, qb).invert(); return qa.premultiply(qb).normalize().clone(); };
  let frames = [...Array(n).keys()];
  const rot = frames.map(k => tracked.map(i => local(k, i)));
  const pos = frames.map(k => new THREE.Vector3().fromArray(data, base + k * stride));
  // ping-pong long gesture clips is wasteful; blend the tail into the head for a seamless loop
  if (!c.loop) {
    const blend = Math.min(10, n >> 2);
    for (let j = 0; j < blend; j++) {
      const k = n - blend + j, t = (j + 1) / blend;
      rot[k].forEach((q, i) => q.slerp(rot[0][i], t)); pos[k].lerp(pos[0], t);
    }
  }
  const R = new Int16Array(n * tracked.length * 4), P = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    tracked.forEach((_, i) => { const q = rot[k][i]; if (k && q.dot(rot[k - 1][i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); [q.x, q.y, q.z, q.w].forEach((v, c4) => R[(k * tracked.length + i) * 4 + c4] = Math.round(v * 32767)); });
    pos[k].toArray(P, k * 3);
  }
  if (name === 'idle') head.fingerPose = fingers.map(i => local(0, i).toArray().map(v => +v.toFixed(4)));
  head.clips[name] = { n, dur: +c.dur.toFixed(3), speed: +c.speed.toFixed(3), p: push(P), r: push(R) };
}
let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]);
const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
writeFileSync(`${out}/anims.bin`, Buffer.concat([len, h, ...chunks]));
console.log('anims', off);
