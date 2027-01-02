// Weld, quantise and meshopt-compress a raw GLB.  node pack.mjs in.glb out.glb
// Needs: npm i --prefix /tmp/gt @gltf-transform/cli
import { createRequire } from 'node:module';
const req = createRequire((process.env.GT || '/tmp/gt') + '/');
const { NodeIO, Logger } = req('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { weld, quantize, reorder } = req('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, dst] = process.argv.slice(2), doc = await io.read(src);
doc.setLogger(new Logger(Logger.Verbosity.ERROR));
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, pattern: /^(POSITION|NORMAL|COLOR_0)$/ }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
