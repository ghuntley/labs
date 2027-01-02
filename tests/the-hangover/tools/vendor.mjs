// Rebuilds games/the-hangover/vendor/three.js from npm.
//   npm i --prefix /tmp/vend three@0.188.0 esbuild@0.28.2
//   node tests/the-hangover/tools/vendor.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = resolve(process.argv[2] || '/tmp/vend'), T = join(home, 'node_modules/three');
const esbuild = createRequire(join(home, 'x.js'))('esbuild');
const version = JSON.parse(readFileSync(join(T, 'package.json'), 'utf8')).version;
const OUT = fileURLToPath(new URL('../../../games/the-hangover/vendor/', import.meta.url));

const ADDONS = {
  'loaders/GLTFLoader': 'GLTFLoader', 'loaders/HDRLoader': 'HDRLoader', 'loaders/EXRLoader': 'EXRLoader',
  'libs/meshopt_decoder.module': 'MeshoptDecoder', 'geometries/RoundedBoxGeometry': 'RoundedBoxGeometry',
  'geometries/DecalGeometry': 'DecalGeometry', 'geometries/LoftGeometry': 'LoftGeometry', 'objects/Reflector': 'Reflector',
  'environments/RoomEnvironment': 'RoomEnvironment', 'objects/Sky': 'Sky', 'math/SimplexNoise': 'SimplexNoise',
  'math/ImprovedNoise': 'ImprovedNoise', 'lighting/LightProbeGridWebGL': 'LightProbeGridWebGL',
  'misc/GPUComputationRenderer': 'GPUComputationRenderer', 'shaders/VelocityShader': 'VelocityShader',
  'modifiers/TessellateModifier': 'TessellateModifier',
};
const entry = `
import { Object3D, PMREMGenerator } from 'three';
export * from 'three';
${Object.entries(ADDONS).map(([f, n]) => `export { ${n} } from 'three/examples/jsm/${f}.js';`).join('\n')}
export * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
export * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Matrices written by hand with matrixAutoUpdate off are still picked up, as they were before r185.
const update = Object3D.prototype.updateWorldMatrix;
Object3D.prototype.updateWorldMatrix = function (parents, children, force = false) { return update.call(this, parents, children, force || !this.matrixAutoUpdate); };
// Phones keep 128 px reflection probes.
PMREMGenerator.prototype._setSize = function (s) { this._cubeSize = Math.max(128, 2 ** Math.floor(Math.log2(s))); };
`;
await esbuild.build({
  stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, logLevel: 'warning',
  outfile: join(OUT, 'three.js'), banner: { js: `// three.js ${version} (MIT). Built by tests/the-hangover/tools/vendor.mjs.` },
});
copyFileSync(join(T, 'LICENSE'), join(OUT, 'three.LICENSE.txt'));
console.log('three', version);
