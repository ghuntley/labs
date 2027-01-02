// Rebuilds games/blindsight/js/vendor from npm.
//   npm i --prefix /tmp/vend three@0.188.0 meshoptimizer@1.3.0 three-mesh-bvh@0.10.1 esbuild@0.28.2
//   node tests/blindsight/vendor/vendor.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), nm = join(home, 'node_modules');
const ver = p => JSON.parse(readFileSync(join(nm, p, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/blindsight/js/vendor');
mkdirSync(OUT, { recursive: true });

const build = (file, contents, banner, plugins = []) => esbuild.build({ stdin: { contents, resolveDir: home }, bundle: true, format: 'esm', minify: true, outfile: join(OUT, file), logLevel: 'warning', banner: { js: `// ${banner}. Built by tests/blindsight/vendor/vendor.mjs.` }, plugins });
await build('three.module.min.js', `
import { PMREMGenerator } from 'three';
export * from 'three';
export { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Phones keep 128 px probes.
PMREMGenerator.prototype._setSize = function (s) { this._cubeSize = Math.max(64, 2 ** Math.floor(Math.log2(s))); };
`, `three.js ${ver('three')} (MIT)`);
await build('meshopt.module.min.js', `export { MeshoptDecoder } from 'meshoptimizer/decoder';`, `meshoptimizer ${ver('meshoptimizer')} (MIT)`);
await build('bvh.module.min.js', `export { MeshBVH, computeBoundsTree, disposeBoundsTree, acceleratedRaycast, SAH, CENTER, AVERAGE } from 'three-mesh-bvh';`, `three-mesh-bvh ${ver('three-mesh-bvh')} (MIT)`,
  [{ name: 'ext', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: './three.module.min.js', external: true })); } }]);
const lic = p => ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].map(f => join(nm, p, f)).find(existsSync);
writeFileSync(join(OUT, 'LICENSE.txt'), ['three', 'meshoptimizer', 'three-mesh-bvh'].map(p => `${p} ${ver(p)}\n\n${readFileSync(lic(p), 'utf8')}`).join('\n\n'));
