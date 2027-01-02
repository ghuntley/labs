// Rebuilds games/trainspotting/js/vendor/three.js from npm.
//   npm i --prefix /tmp/vend three@0.188.0 esbuild
//   node tests/trainspotting/vendor/build.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), T = join(home, 'node_modules/three'), version = JSON.parse(readFileSync(join(T, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/trainspotting/js/vendor');
mkdirSync(OUT, { recursive: true });
const entry = `
export * from 'three';
export { SunLight } from 'three/addons/lights/SunLight.js';
export { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';
export { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
`;
await esbuild.build({ stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, outfile: join(OUT, 'three.js'), logLevel: 'warning',
  banner: { js: `// three.js ${version} (MIT). Built by tests/trainspotting/vendor/build.mjs.` } });
copyFileSync(join(T, 'LICENSE'), join(OUT, 'three.LICENSE.txt'));
console.log('three', version);
