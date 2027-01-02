// Rebuilds games/shrek-2/vendor from npm.
//   npm i --prefix /tmp/vend three@0.188.0 esbuild@0.28.2
//   node tests/shrek-2/vendor/vendor.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve, relative, posix } from 'node:path';
import brdf from './brdf.mjs';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), T = join(home, 'node_modules/three'), version = JSON.parse(readFileSync(join(T, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/shrek-2/vendor');

const ADDONS = ['loaders/GLTFLoader.js', 'libs/meshopt_decoder.module.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js',
  'loaders/RGBELoader.js', 'loaders/HDRLoader.js', 'objects/Reflector.js', 'geometries/RoundedBoxGeometry.js', 'geometries/DecalGeometry.js',
  'math/SimplexNoise.js', 'environments/RoomEnvironment.js', 'lighting/LightProbeGridWebGL.js'];

const entry = `
import { ShaderChunk, ShaderLib, PMREMGenerator, Object3D } from 'three';
export * from 'three';
const stock = {};
const brdf = ${JSON.stringify(brdf)};
for (const k in brdf) { stock[k] = ShaderChunk[k]; ShaderChunk[k] = brdf[k]; }
export const STOCK_CHUNKS = stock;
ShaderChunk.envmap_common_pars_fragment += \`
#ifdef ENVMAP_TYPE_PMREM
#define ENVMAP_TYPE_CUBE_UV
vec4 textureCubeUV( samplerCube tex, vec3 dir, float roughness ) { return textureLod( tex, dir, roughnessToMip( roughness ) ); }
#endif
\`;
ShaderLib.physical.fragmentShader = ShaderLib.physical.fragmentShader.replace('outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;',
  'float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );\\n\\t\\toutgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;');
// Hand-written matrices (matrixAutoUpdate off) are picked up without flagging them, as before r185.
const uwm = Object3D.prototype.updateWorldMatrix;
Object3D.prototype.updateWorldMatrix = function (p, c, f = false) { return uwm.call(this, p, c, f || !this.matrixAutoUpdate); };
// Phones keep 128 px probes.
PMREMGenerator.prototype._setSize = function (s) { this._cubeSize = Math.max(64, 2 ** Math.floor(Math.log2(s))); };
`;
mkdirSync(OUT, { recursive: true }); rmSync(join(OUT, 'three.core.min.js'), { force: true });
await esbuild.build({ stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, outfile: join(OUT, 'three.module.min.js'), logLevel: 'warning',
  banner: { js: `// three.js ${version} (MIT). Built by tests/shrek-2/vendor/vendor.mjs.` } });
copyFileSync(join(T, 'LICENSE'), join(OUT, 'LICENSE.txt'));

rmSync(join(OUT, 'addons'), { recursive: true, force: true });
const seen = new Set(), todo = [...ADDONS];
while (todo.length) {
  const f = posix.normalize(todo.pop()); if (seen.has(f)) continue; seen.add(f);
  let src = readFileSync(join(T, 'examples/jsm', f), 'utf8');
  const d = posix.dirname(f);
  for (const m of src.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(posix.join(d, m[1]));
  const rel = relative(join(OUT, 'addons', d), join(OUT, 'three.module.min.js'));
  src = src.replace(/(from|import)\s*['"]three['"]/g, `$1 '${rel}'`);
  const out = join(OUT, 'addons', f); mkdirSync(dirname(out), { recursive: true });
  const r = await esbuild.transform(src, { minify: true, format: 'esm' });
  if (/from\s*["']three\//.test(r.code)) throw new Error(f + ' needs another three.js entry');
  writeFileSync(out, r.code);
}
console.log(`three ${version}:`, [...seen].sort().join(' '));
