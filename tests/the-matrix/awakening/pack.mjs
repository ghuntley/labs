// Optional size pass for exported GLBs. Drops UVs from untextured materials and stores normals as bytes.
// Positions stay float, so node transforms are untouched.
// Needs: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// GLTF_TOOLS=/tmp/gt node pack.mjs file.glb
import { createRequire } from 'node:module';
import { statSync } from 'node:fs';
const req = createRequire((process.env.GLTF_TOOLS || '/tmp/gt') + '/');
const { NodeIO, Logger } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { weld, prune, quantize, reorder } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(req.resolve('meshoptimizer'));
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const before = statSync(f).size, doc = await io.read(f); doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial();
    if (m && !m.getName().startsWith('lib_') && !m.getBaseColorTexture() && !m.getEmissiveTexture()) p.setAttribute('TEXCOORD_0', null);
    else { const uv = p.getAttribute('TEXCOORD_0'); if (uv) { const a = uv.getArray(); for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 512) / 512; } }
  }
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true, keepSolidTextures: true }), weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^NORMAL$/, quantizeNormal: 8, cleanup: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(f, doc);
  console.log(`packed ${f.split('/').pop()} ${before >> 10} -> ${statSync(f).size >> 10} KiB`);
}
