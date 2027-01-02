// Writes a hero pack's geometry (from skin.py) as a meshopt-compressed GLB. Each model gets a lighter twin `<name>_lo`
// that shares its vertices.   node heropack.mjs <work/name> <out.glb>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const req = createRequire((process.env.Q_TOOLS || '/tmp/tools') + '/x.js');
const { Document, NodeIO } = req('@gltf-transform/core'), ext = req('@gltf-transform/extensions'), fn = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier: simp } = req('meshoptimizer');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, simp.ready]);
const [src, out] = process.argv.slice(2), head = JSON.parse(readFileSync(src + '.mesh.json', 'utf8')), raw = readFileSync(src + '.mesh.bin');
const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
const doc = new Document(), b = doc.createBuffer(), scene = doc.createScene('pack:' + head.name), mat = doc.createMaterial('pack:' + head.name);
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(b);
for (const o of head.objs) {
  const d = new Float32Array(buf, o.off, o.nv * 8), idx = new Uint32Array(buf.slice(o.off + o.nv * 32, o.off + o.nv * 32 + o.ni * 4));
  const P = new Float32Array(o.nv * 3), N = new Float32Array(o.nv * 3), U = new Float32Array(o.nv * 2);
  for (let i = 0; i < o.nv; i++) { P.set(d.subarray(i * 8, i * 8 + 3), i * 3); N.set(d.subarray(i * 8 + 3, i * 8 + 6), i * 3); U.set(d.subarray(i * 8 + 6, i * 8 + 8), i * 2); }
  const pa = acc('VEC3', P), na = acc('VEC3', N), ua = acc('VEC2', U);
  const add = (name, I, meta) => {
    const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', pa).setAttribute('NORMAL', na).setAttribute('TEXCOORD_0', ua).setIndices(acc('SCALAR', I));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setExtras(meta));
  };
  const { lod = head.lod, ...meta } = o.meta;
  add(o.name, idx, meta);
  if (lod && lod < 1 && o.ni > 1800) {
    const [lo] = simp.simplifyWithAttributes(idx, P, 3, U, 2, [0.5, 0.5], null, Math.floor(o.ni * lod / 3) * 3, 0.02, ['Prune']);
    if (lo.length > 30 && lo.length < o.ni * 0.8) add(o.name + '_lo', new Uint32Array(lo), meta);
  }
}
await doc.transform(fn.quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14 }), fn.reorder({ encoder: MeshoptEncoder }));
doc.createExtension(ext.EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: ext.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await new NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(out, doc);
