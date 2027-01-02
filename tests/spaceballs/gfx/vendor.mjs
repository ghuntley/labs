// Rebuilds games/spaceballs/js/gfx/vendor from npm.
//   npm i --prefix /tmp/vend three@0.188.0 esbuild@0.28.2
//   node tests/spaceballs/gfx/vendor.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve, relative, posix } from 'node:path';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), T = join(home, 'node_modules/three'), version = JSON.parse(readFileSync(join(T, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/spaceballs/js/gfx/vendor');

// Addons shipped beside the core. Import them as '../gfx/vendor/addons/<path>'.
const ADDONS = ['loaders/GLTFLoader.js', 'libs/meshopt_decoder.module.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js',
  'loaders/HDRLoader.js', 'loaders/EXRLoader.js', 'geometries/RoundedBoxGeometry.js', 'math/ImprovedNoise.js', 'math/SimplexNoise.js'];

const entry = `
import { ShaderChunk, Object3D } from 'three';
export * from 'three';
// Shaders written before r187 test for the old name of the prefiltered environment.
ShaderChunk.envmap_common_pars_fragment += \`
#ifdef ENVMAP_TYPE_PMREM
#define ENVMAP_TYPE_CUBE_UV
vec4 textureCubeUV( samplerCube tex, vec3 dir, float roughness ) { return textureLod( tex, dir, roughnessToMip( roughness ) ); }
#endif
\`;
// Matrices written by hand with matrixAutoUpdate off are still picked up without being flagged.
const uwm = Object3D.prototype.updateWorldMatrix;
Object3D.prototype.updateWorldMatrix = function (p, c, f = false) { return uwm.call(this, p, c, f || !this.matrixAutoUpdate); };
`;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
await esbuild.build({ stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, outfile: join(OUT, 'three.module.min.js'), logLevel: 'warning',
  banner: { js: `// three.js ${version} (MIT). Built by tests/spaceballs/gfx/vendor.mjs.` } });
copyFileSync(join(T, 'LICENSE'), join(OUT, 'three.LICENSE.txt'));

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
