// Weld, quantise and meshopt-compress a GLB exported by kit.py.  node pack.mjs in.glb out.glb
// Needs: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
import { createRequire } from 'node:module';
const req = createRequire((process.env.GT || '/tmp/gt') + '/');
const { NodeIO, Logger } = req('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { weld, quantize, reorder } = req('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, dst] = process.argv.slice(2), doc = await io.read(src);
doc.setLogger(new Logger(Logger.Verbosity.ERROR));
// Drop vertex colours from primitives whose material ignores them.
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const m = p.getMaterial(); if (m && !m.getExtras().vertexColors) p.setAttribute('COLOR_0', null);
  if (m?.getExtras().noUv) p.setAttribute('TEXCOORD_0', null);
}
for (const a of doc.getRoot().listAccessors()) if (!a.listParents().some(p => p.propertyType !== 'Root')) a.dispose();
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, pattern: /^(POSITION|NORMAL|COLOR_0)$/ }));
// Metric UVs run far outside 0..1, so pack them per primitive and leave the range for the loader.
const buf = doc.getRoot().listBuffers()[0];
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const t = p.getAttribute('TEXCOORD_0'); if (!t) continue;
  const a = t.getArray(), lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let i = 0; i < a.length; i++) { const k = i & 1; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; }
  const sc = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-3), q = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) q[i] = Math.round(((a[i] - lo[i & 1]) / sc) * 65535);
  p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(q).setNormalized(true).setBuffer(buf));
  p.setExtras({ ...p.getExtras(), uv: [+lo[0].toFixed(4), +lo[1].toFixed(4), +sc.toFixed(4)] });
  t.dispose();
}
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
