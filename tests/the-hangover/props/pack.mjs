// Compresses a glb with EXT_meshopt_compression, keeping node transforms and custom attributes.
// Setup: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node pack.mjs in.glb out.glb
import { createRequire } from 'node:module';
const req = createRequire((process.env.HG_GT || '/tmp/gt') + '/');
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } = req('@gltf-transform/extensions');
const { reorder, quantize, weld } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [, , src, dst] = process.argv;
const doc = await io.read(src);
// Positions arrive as 16-bit steps of a fixed unit (scene extras), so node transforms stay untouched.
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|JOINTS_0|WEIGHTS_0)$/, quantizeNormal: 12, quantizeWeight: 8, cleanup: false }));
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
