// Vendors three.js r188 and its addons into games/gravitys-rainbow/js/vendor with relative imports.
//   node tests/gravitys-rainbow/tools/vendor.mjs [extra addon paths...]
// Needs `sh tests/gravitys-rainbow/art/pipe/setup.sh` first.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const NM = (process.env.GR_HOME || '/tmp/gr') + '/node_modules';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../games/gravitys-rainbow/js/vendor');
const T = NM + '/three';
const ADDONS = ['loaders/GLTFLoader.js', 'libs/meshopt_decoder.module.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js', 'geometries/RoundedBoxGeometry.js',
  'csm/CSMShadowNode.js', 'lighting/ClusteredLighting.js', 'lighting/LightProbeGrid.js', 'lighting/vxgi/VXGINode.js', 'tsl/shadows/TileShadowNode.js',
  'objects/SkyMesh.js', 'objects/WaterMesh.js', 'objects/LensflareMesh.js', 'objects/GroundedSkybox.js', 'environments/RoomEnvironment.js',
  ...['TRAANode', 'TAAUNode', 'GTAONode', 'SSGINode', 'SSRNode', 'SSSNode', 'BloomNode', 'DepthOfFieldNode', 'GodraysNode', 'FXAANode', 'SMAANode', 'SharpenNode', 'FSR1Node', 'DenoiseNode', 'GaussianBlurNode', 'BilateralBlurNode', 'Lut3DNode', 'MotionBlur', 'ChromaticAberrationNode', 'FilmNode', 'depthAwareBlend', 'depthAwareBlur', 'radialBlur', 'AfterImageNode', 'LensflareNode', 'TemporalReprojectNode', 'RecurrentDenoiseNode'].map(n => `tsl/display/${n}.js`),
  ...['math/curlNoise', 'math/voronoiNoise', 'math/Bayer', 'utils/SoftParticles', 'utils/Raymarching', 'utils/RNoise', 'utils/TAAUtils', 'utils/SpecularHelpers'].map(n => `tsl/${n}.js`),
  ...process.argv.slice(2)];
const MAP = { three: 'three.webgpu.js', 'three/webgpu': 'three.webgpu.js', 'three/tsl': 'three.tsl.js' };
const seen = new Set(); const { transformSync } = createRequire(NM + '/x.js')('esbuild');
function copy(src, rel) {
  if (seen.has(rel)) return; seen.add(rel);
  let code = fs.readFileSync(src, 'utf8');
  code = code.replace(/^((?:\s*import\b|\s*\}?\s*from\b|\s*export\b)[^'"\n]*|\s*)(['"])((?:three|\.{1,2}\/)[^'"]*)\2/gm, (all, pre, q, spec) => {
    if (!pre.trim()) return all;
    let target;
    if (MAP[spec]) target = MAP[spec];
    else if (spec.startsWith('three/addons/')) { target = 'addons/' + spec.slice(13); if (!fs.existsSync(`${T}/examples/jsm/${spec.slice(13)}`)) return all; copy(`${T}/examples/jsm/${spec.slice(13)}`, target); }
    else if (spec.startsWith('.')) { target = path.posix.join(path.posix.dirname(rel), spec); const f = path.resolve(path.dirname(src), spec); if (!fs.existsSync(f)) return all; copy(f, target); return all; }
    else return all;
    let r = path.posix.relative(path.posix.dirname(rel), target); if (!r.startsWith('.')) r = './' + r;
    return pre + q + r + q;
  });
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true }); fs.writeFileSync(path.join(OUT, rel), transformSync(code, { minifyWhitespace: true, minifySyntax: true, legalComments: 'none', format: 'esm' }).code);
}
copy(`${T}/build/three.webgpu.js`, 'three.webgpu.js'); copy(`${T}/build/three.tsl.js`, 'three.tsl.js');
for (const a of ADDONS) copy(`${T}/examples/jsm/${a}`, 'addons/' + a);
fs.copyFileSync(`${T}/LICENSE`, `${OUT}/LICENSE-three.txt`);
console.log(seen.size, 'files vendored');
