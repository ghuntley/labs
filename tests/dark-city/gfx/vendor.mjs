// Rebuilds games/dark-city/js/vendor from npm.
//   npm i --prefix /tmp/vend three@0.188.0 three170@npm:three@0.170.0 esbuild@0.28.2
//   node tests/dark-city/gfx/vendor.mjs [/tmp/vend]
//
// The game's shaders were written against three.js r170. The bundle keeps that interface where other
// packages lean on it: `material.diffuseColor` excludes the metal share, `material.specularColor` includes
// it, environment irradiance travels in `iblIrradiance`, and the split-sum term costs no texture unit.
// r188's multi-scattering compensation and multi-bounce occlusion are carried into that interface.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, resolve, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), T = join(home, 'node_modules/three'), OLD = join(home, 'node_modules/three170');
const version = JSON.parse(readFileSync(join(T, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/dark-city/js/vendor');
const load = d => import(pathToFileURL(join(d, 'build/three.module.js')).href);
const [now, old] = await Promise.all([load(T), load(OLD)]);
const N = now.ShaderChunk, O = old.ShaderChunk;

const must = (s, a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a); return s.replace(a, () => b); };
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`missing: ${a} .. ${b}`); return s.slice(i, j); };
const C = {};

// ---- the physical material
let pars = O.lights_physical_pars_fragment;
pars = must(pars, 'float dispersion;', 'float dispersion;\n\tfloat metalness;\n\tvec3 multiScatteringCompensation;');
pars = must(pars, 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',
  'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * material.multiScatteringCompensation;');
pars += '\n' + N.lights_physical_pars_fragment.slice(N.lights_physical_pars_fragment.indexOf('vec3 computeMultiBounceOcclusion'));
// names written for r188 reach the same fields
pars += '\n#define diffuseContribution diffuseColor\n#define specularColorBlended specularColor\n';
C.lights_physical_pars_fragment = pars;
C.lights_physical_fragment = must(O.lights_physical_fragment, 'material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );',
  'material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );\nmaterial.metalness = metalnessFactor;\nmaterial.multiScatteringCompensation = vec3( 1.0 );');

// ---- the light loop of r188, with the older head and tail
const head = cut(O.lights_fragment_begin, 'vec3 geometryPosition', 'IncidentLight directLight;') + `#ifdef STANDARD
{
	vec2 fabMs = DFGApprox( geometryNormal, geometryViewDir, material.roughness );
	material.multiScatteringCompensation = 1.0 + material.specularColor * ( 1.0 / clamp( fabMs.x + fabMs.y, 0.3, 1.0 ) - 1.0 );
}
#endif
`;
const tail = cut(O.lights_fragment_begin, '#if defined( RE_IndirectDiffuse )', '#if defined( RE_IndirectSpecular )').replace(/#if defined\( USE_LIGHT_PROBES \)[\s\S]*?#endif\n/, '')
  + '#if defined( RE_IndirectSpecular )\n\tvec3 radiance = vec3( 0.0 );\n\tvec3 clearcoatRadiance = vec3( 0.0 );\n#endif';
C.lights_fragment_begin = '\n' + head + cut(N.lights_fragment_begin, 'IncidentLight directLight;', '#if defined( RE_IndirectDiffuse )') + tail;
C.lights_fragment_maps = O.lights_fragment_maps;
C.lights_fragment_end = O.lights_fragment_end;
C.aomap_fragment = O.aomap_fragment;
C.transmission_fragment = O.transmission_fragment;
C.envmap_common_pars_fragment = N.envmap_common_pars_fragment + `
#ifdef ENVMAP_TYPE_PMREM
#define ENVMAP_TYPE_CUBE_UV
vec4 textureCubeUV( samplerCube tex, vec3 dir, float roughness ) { return textureLod( tex, dir, roughnessToMip( roughness ) ); }
#endif`;
C.cube_uv_reflection_fragment = '';
C.common = N.common + '\n#define transposeMat3 transpose\n';
C.distanceRGBA_vert = N.distance_vert; C.distanceRGBA_frag = N.distance_frag;

const sheen = 'outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;';
const phys = must(must(now.ShaderLib.physical.fragmentShader, sheen, 'float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );\n\t\toutgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;'),
  '#include <common>', '#include <common>\n#include <packing>');
const lambert = must(must(now.ShaderLib.lambert.fragmentShader, '#include <envmap_physical_pars_fragment>', ''), '#include <common>', '#include <common>\n#include <packing>');
const phong = must(now.ShaderLib.phong.fragmentShader, '#include <common>', '#include <common>\n#include <packing>');

const entry = `
import { ShaderChunk, ShaderLib, PMREMGenerator, Object3D } from 'three';
export * from 'three';
Object.assign(ShaderChunk, ${JSON.stringify(C)});
ShaderLib.physical.fragmentShader = ${JSON.stringify(phys)};
ShaderLib.lambert.fragmentShader = ${JSON.stringify(lambert)};
ShaderLib.phong.fragmentShader = ${JSON.stringify(phong)};
ShaderLib.distanceRGBA = ShaderLib.distance;
// Matrices written by hand with matrixAutoUpdate off are picked up without flagging them, as before r185.
const uwm = Object3D.prototype.updateWorldMatrix;
Object3D.prototype.updateWorldMatrix = function (p, c, f = false) { return uwm.call(this, p, c, f || !this.matrixAutoUpdate); };
// Small reflection probes for phones.
PMREMGenerator.prototype._setSize = function (s) { this._cubeSize = Math.max(64, 2 ** Math.floor(Math.log2(s))); };
`;
await esbuild.build({ stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, legalComments: 'none', outfile: join(OUT, 'three.js'), logLevel: 'warning',
  banner: { js: `// three.js ${version} (MIT, see LICENSE.txt). Built by tests/dark-city/gfx/vendor.mjs.` } });
copyFileSync(join(T, 'LICENSE'), join(OUT, 'LICENSE.txt'));

const ADDONS = ['loaders/GLTFLoader.js', 'libs/meshopt_decoder.module.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js', 'loaders/HDRLoader.js'];
for (const f of ADDONS) {
  let src = readFileSync(join(T, 'examples/jsm', f), 'utf8');
  src = src.replace(/^(\s*(?:import|\}|export)[^'"\n]*?(?:from|import)\s*)['"]([^'"]+)['"]/gm, (m, a, p) => {
    if (p === 'three') return `${a}'./three.js'`;
    const to = posix.join(posix.dirname(f), p);
    if (!ADDONS.includes(to)) throw new Error(`${f} needs ${to}`);
    return `${a}'./${posix.basename(to)}'`;
  });
  const r = await esbuild.transform(src, { minify: true, format: 'esm', legalComments: 'inline' });
  writeFileSync(join(OUT, posix.basename(f)), r.code);
}
writeFileSync(join(OUT, 'RGBELoader.js'), "export { HDRLoader as RGBELoader, HDRLoader } from './HDRLoader.js';\n");
console.log(`three ${version} -> ${OUT}`);
