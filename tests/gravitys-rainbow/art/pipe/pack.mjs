// Compresses a GLB with meshoptimizer.  node pack.mjs in.glb out.bin [--keep]
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req = createRequire((process.env.GR_HOME || '/tmp/gr') + '/x.js');
const imp = m => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await imp('@gltf-transform/extensions');
const { quantize, reorder, weld, prune, dedup } = await imp('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, dst, ...flags] = process.argv.slice(2);
const doc = await io.read(src);
const steps = [reorder({ encoder: MeshoptEncoder, target: 'size' })];
if (flags.includes('--model')) steps.unshift(dedup(), weld());
const model = flags.includes('--model');
// Set geometry keeps float positions in world space, so that instances and world-space shading need no node transform.
if (!flags.includes('--raw')) steps.push(quantize({ pattern: model ? /^(NORMAL|TANGENT|TEXCOORD_\d|JOINTS_\d|WEIGHTS_\d|COLOR_\d)$/ : /^(NORMAL|TEXCOORD_1)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
await doc.transform(...steps);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const { writeFileSync } = await import('node:fs');
writeFileSync(dst, await io.writeBinary(doc));
