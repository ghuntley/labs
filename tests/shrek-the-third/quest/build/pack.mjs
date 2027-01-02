// Quantises and meshopt-compresses a GLB written by qb.py, keeping UVs, colours, names and extras.
//   npm i --prefix /tmp/tools @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node pack.mjs in.glb out.glb
import { createRequire } from 'node:module';
const req = createRequire((process.env.Q_TOOLS || '/tmp/tools') + '/x.js');
const { NodeIO } = req('@gltf-transform/core'), ext = req('@gltf-transform/extensions'), fn = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
for (const m of doc.getRoot().listMaterials()) m.setDoubleSided(false);
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const uv = p.getAttribute('TEXCOORD_0');
  if (uv) { // 1/256 m steps in a signed 16-bit pair; the loader multiplies by 128
    const n = uv.getCount(), out = new Int16Array(n * 2), e = [];
    for (let i = 0; i < n; i++) { uv.getElement(i, e); for (let j = 0; j < 2; j++) out[i * 2 + j] = Math.max(-32767, Math.min(32767, Math.round(e[j] / 128 * 32767))); }
    uv.setArray(out).setNormalized(true);
  }
  const c = p.getAttribute('COLOR_0'); if (!c) continue;
  if (p.getMaterial()?.getExtras().vc) { // painted colour with occlusion in alpha
    const n = c.getCount(), out = new Uint8Array(n * 4), e = [];
    for (let i = 0; i < n; i++) { c.getElement(i, e); for (let j = 0; j < 3; j++) out[i * 4 + j] = Math.round(Math.min(1, e[j]) * 255); out[i * 4 + 3] = Math.min(255, Math.round((e[3] ?? 1) * 63) * 4 + 3); }
    c.setArray(out).setType('VEC4').setNormalized(true); continue;
  }
  // keep occlusion only, coarsely stepped so it compresses
  const n = c.getCount(), out = new Uint8Array(n * 4), e = [];
  for (let i = 0; i < n; i++) { c.getElement(i, e); const v = Math.round(e[0] * 63) * 4 + 3; out.set([v, v, v, 255], i * 4); }
  c.setArray(out).setType('VEC4').setNormalized(true);
}
await doc.transform(fn.weld(), fn.quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, pattern: /^(POSITION|NORMAL|COLOR_0)$/ }), fn.reorder({ encoder: MeshoptEncoder }));
doc.createExtension(ext.EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: ext.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
doc.getRoot().setExtras({ uvScale: 128 });
await io.write(process.argv[3], doc);
