// Compresses a glb written by glb.py with EXT_meshopt_compression. Keeps every node, name and extra.
//   node pack.mjs in.glb out.glb        (run setup.sh once)
import { createRequire } from 'node:module';
const req = createRequire((process.env.HG_GT || '/tmp/gt') + '/');
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { meshopt, prune } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [, , src, dst] = process.argv;
const doc = await io.read(src);
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8 }));
await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }));
await io.write(dst, doc);
