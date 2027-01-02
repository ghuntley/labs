// Rebuilds the copy of three.js in games/big-lebowski/js/gfx/vendor/ from npm.
//   npm i --prefix /tmp/vend three@0.188.0 esbuild
//   node tests/big-lebowski/gfx/vendor.mjs [/tmp/vend]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import brdf from './brdf.mjs';

const home = resolve(process.argv[2] || '/tmp/vend'), req = createRequire(join(home, 'x.js'));
const esbuild = req('esbuild'), T = join(home, 'node_modules/three'), version = JSON.parse(readFileSync(join(T, 'package.json'))).version;
const OUT = resolve(import.meta.dirname, '../../../games/big-lebowski/js/gfx/vendor');

const entry = `
import { ShaderChunk, Object3D, PMREMGenerator, Material } from 'three';
export * from 'three';
// HOOKS.compile(parameters, material, renderer, object) sees every program after the material's own onBeforeCompile.
// HOOKS.key(material) adds to the program cache key. HOOKS.draw(renderer, scene, camera, geometry, material, object) runs before each draw.
// HOOKS.keepAlpha: blended draws leave the alpha of the target alone, so that opaque surfaces can carry a mark there.
export const HOOKS = Material.hooks = { compile: null, key: null, draw: null, keepAlpha: false };
const stock = {}, brdf = ${JSON.stringify(brdf)};
for (const k in brdf) { stock[k] = ShaderChunk[k]; ShaderChunk[k] = brdf[k]; }
export const STOCK_CHUNKS = stock;
// Environment lookups written for the older atlas layout read the cube map that replaced it.
ShaderChunk.envmap_common_pars_fragment += \`
#ifdef ENVMAP_TYPE_PMREM
#define ENVMAP_TYPE_CUBE_UV
vec4 textureCubeUV( samplerCube tex, vec3 dir, float roughness ) { return textureLod( tex, dir, roughnessToMip( roughness ) ); }
#endif
\`;
// Vertex colour stays three components unless the geometry carries alpha.
const C = ShaderChunk;
C.color_pars_fragment = C.color_pars_fragment.replace('varying vec4 vColor;', '#ifdef USE_COLOR_ALPHA\\nvarying vec4 vColor;\\n#else\\nvarying vec3 vColor;\\n#endif');
C.color_pars_vertex = C.color_pars_vertex.replace('varying vec4 vColor;', '#ifdef USE_COLOR_ALPHA\\nvarying vec4 vColor;\\n#else\\nvarying vec3 vColor;\\n#endif');
C.color_vertex = C.color_vertex.replace('vColor = vec4( 1.0 );', '#ifdef USE_COLOR_ALPHA\\nvColor = vec4( 1.0 );\\n#else\\nvColor = vec3( 1.0 );\\n#endif')
  .replace('vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );', '#ifdef USE_COLOR_ALPHA\\nvColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );\\n#else\\nvColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb;\\n#endif');
C.color_fragment = C.color_fragment.replace('diffuseColor *= vColor;', '#ifdef USE_COLOR_ALPHA\\ndiffuseColor *= vColor;\\n#else\\ndiffuseColor.rgb *= vColor;\\n#endif');
// Matrices written by hand with matrixAutoUpdate off are picked up without being flagged, as before r185.
const uwm = Object3D.prototype.updateWorldMatrix;
Object3D.prototype.updateWorldMatrix = function (p, c, f = false) { return uwm.call(this, p, c, f || !this.matrixAutoUpdate); };
// Smaller probes than 256 px for phones.
PMREMGenerator.prototype._setSize = function (s) { this._cubeSize = Math.max(64, 2 ** Math.floor(Math.log2(s))); };
`;
// Seams in the renderer through which shared code reaches every material, whoever made it.
const SEAMS = {
  'renderers/WebGLRenderer.js': [
    ['material.onBeforeCompile( parameters, _this );', 'material.onBeforeCompile( parameters, _this ); if ( Material.hooks.compile ) Material.hooks.compile( parameters, material, _this, object );'],
    ['material.onBeforeRender( _this, scene, camera, geometry, object, group );', 'material.onBeforeRender( _this, scene, camera, geometry, object, group ); if ( Material.hooks.draw ) Material.hooks.draw( _this, scene, camera, geometry, material, object );'],
    ['', "import { Material } from '../materials/Material.js';\n"],
  ],
  'renderers/webgl/WebGLState.js': [
    ['if ( blending !== CustomBlending ) {', `if ( Material.hooks.keepAlpha ) {
      if ( blending === NormalBlending ) { blendSrc = premultipliedAlpha ? OneFactor : SrcAlphaFactor; blendDst = OneMinusSrcAlphaFactor; }
      else if ( blending === AdditiveBlending ) { blendSrc = premultipliedAlpha ? OneFactor : SrcAlphaFactor; blendDst = OneFactor; }
      if ( blending === NormalBlending || blending === AdditiveBlending ) { blending = CustomBlending; blendEquation = AddEquation; }
      if ( blending === CustomBlending ) { blendEquationAlpha = AddEquation; blendSrcAlpha = ZeroFactor; blendDstAlpha = OneFactor; }
    }
    if ( blending !== CustomBlending ) {`],
    ['', "import { Material } from '../../materials/Material.js';\n"],
  ],
  'renderers/webgl/WebGLPrograms.js': [
    ['customProgramCacheKey: material.customProgramCacheKey()', 'customProgramCacheKey: material.customProgramCacheKey() + ( Material.hooks.key ? Material.hooks.key( material ) : \'\' )'],
    ['', "import { Material } from '../../materials/Material.js';\n"],
  ],
};
const seams = { name: 'seams', setup(b) {
  b.onLoad({ filter: /(WebGLRenderer|WebGLPrograms|WebGLState)\.js$/ }, a => {
    const k = Object.keys(SEAMS).find(k => a.path.replace(/\\/g, '/').endsWith('src/' + k)); if (!k) return;
    let src = readFileSync(a.path, 'utf8');
    for (const [from, to] of SEAMS[k]) {
      if (!from) { src = to + src; continue; }
      if (!src.includes(from)) throw new Error(`${k}: missing ${from}`);
      src = src.replace(from, () => to);
    }
    return { contents: src, loader: 'js' };
  });
} };

mkdirSync(OUT, { recursive: true });
await esbuild.build({ plugins: [seams], alias: { three: join(T, 'src/Three.js') }, stdin: { contents: entry, resolveDir: home }, bundle: true, format: 'esm', minify: true, legalComments: 'none', outfile: join(OUT, 'three.module.min.js'), logLevel: 'warning',
  banner: { js: `// three.js ${version} (MIT, see three.LICENSE.txt). Built by tests/big-lebowski/gfx/vendor.mjs.` } });
copyFileSync(join(T, 'LICENSE'), join(OUT, 'three.LICENSE.txt'));
console.log(`three ${version} -> ${OUT}`);
