// Materials for the kit's layers: solid (shared kit shader), leaf cards, pictures and clear glass.
import * as THREE from '../vendor/three.module.min.js';
import { patch, depthFor, SEE, AUTUMN, G } from '../gfx/shade.js';
import { solid as solidTex } from '../gfx/tex.js';

const U = v => ({ value: v });
export const shared = { uAutumn: G.uAutumn, tLeaf: { value: solidTex(150, 128, 128, 255), shared: true }, tPic: { value: solidTex(128, 110, 90, 255, true), shared: true } };
let loading = null;
export function loadAtlases(R) {
  return (loading ||= Promise.all([
    R.texture('assets/world/foliage.webp', { keep: true, clamp: true, cap: R.q.detail >= 2 ? 2048 : 1024 }).then(t => { shared.tLeaf.value = t; }),
    R.texture('assets/world/pictures.webp', { keep: true, clamp: true, srgb: true, cap: R.q.detail >= 2 ? 2048 : 1024 }).then(t => { shared.tPic.value = t; }),
  ]));
}

const LEAF_V = `attribute vec4 s3c; attribute vec4 s3m; attribute vec4 s3s; uniform vec4 uLT; varying vec2 vLU; varying vec3 vLC; varying vec3 vLC2; varying vec2 vLA;`;
const LEAF_MAIN = `
  vLU = uv; vec3 lc = pow(s3c.rgb, vec3(2.2)); float fl = floor(s3m.w * 255. + .5);
  float hs = treeHash();
  bool tintable = mod(fl, 2.) > .5; float aut = 0.;
  if (tintable) {
    lc *= .85 + .3 * fract(hs * 7.31);
    if (fl < 31.5 && uAutumn > 0.) { aut = autumnK(hs); lc = mix(lc, autumnOf(hs), aut); }
    if (uLT.a > 1.5) { if (fl < 31.5) { lc = autumnOf(hs); aut = 1.; } } else if (uLT.a > 0.) lc = uLT.rgb;
    #ifdef USE_INSTANCING_COLOR
    lc = instanceColor;
    #endif
  }
  vLC2 = vec3(1., .72, .8);
  if (!tintable && fl > 31.5) { // the vertex colour belongs to the petals
    vLC2 = uLT.a > .5 && uLT.a < 1.5 ? uLT.rgb : lc;
    #ifdef USE_INSTANCING_COLOR
    vLC2 = instanceColor;
    #endif
    lc = vec3(.07, .16, .02);
  }
  vLC = lc;
  vLA = vec2(s3s.z, aut);
  float kw = s3m.z * 2.; s3w.xyz += windAt(s3w.xyz, kw);`;

const cache = new Map();
// o: { tint, autumn, see }
export function leafMaterial(o = {}) {
  const key = 'leaf' + JSON.stringify([o.tint ?? null, !!o.autumn, !!o.see]);
  if (cache.has(key)) return cache.get(key);
  const c = new THREE.Color(o.tint ?? '#ffffff');
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  patch(mat, {
    key: 'wleaf' + (o.see ? 's' : ''), uniforms: { tLeaf: shared.tLeaf, uLT: U(new THREE.Vector4(c.r, c.g, c.b, o.autumn ? 2 : o.tint != null ? 1 : 0)) },
    vHead: LEAF_V + AUTUMN, vWorld: LEAF_MAIN, fColor: '',
    fHead: 'uniform sampler2D tLeaf; varying vec2 vLU; varying vec3 vLC; varying vec3 vLC2; varying vec2 vLA;',
    fMap: `${o.see ? SEE : ''}
      vec4 lt = texture2D(tLeaf, vLU);
      // keep coverage in the distance
      vec2 tsz = vLU * 2048.; float lod = .5 * log2(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz))) + 1e-6);
      if (lt.a * (1. + max(lod, 0.) * .22) < .5) discard;
      float L = lt.r, warm = lt.g - .5, vr = lt.b - .5;
      vec3 col = vLC * (.3 + L * 1.15);
      col *= vec3(1. + warm * .5 + vr * .25, 1. + vr * .1 - warm * .05, 1. - warm * .5);
      col = mix(col, col * vec3(1.1, .55 + vr, .6), vLA.y * .6);
      if (lt.b > .97) {
        if (lt.g < .1) col = vec3(.9, .55, .05);                       // flower hearts
        else if (lt.g > .9) col = lt.r < .7 ? vec3(.16, .07, .03) : vLC2; // cattails, petals
      }
      diffuseColor.rgb = col;
      gAO = 1. - vLA.x * .8; gSss = 1.; gThin = .8; gSssC = mix(vec3(1.05, 1.1, .7), vec3(1.2, .85, .6), vLA.y); gRim = .2;`,
    fNormalPost: 'normal = normalize(vNormal);',
    // canopies shadow themselves softly: light scattered through leaves fills the shaded side
    fLight: `{ float ndl = dot(gWN, uSunD); float wrapd = sat(ndl * .5 + .5);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunC * (.05 + .16 * wrapd * wrapd) * (1. - gShadow * .7) * gAO * (.6 + L * .6);
      reflectedLight.directSpecular *= .5; }`,
  });
  mat.userData.kit = true; mat.name = 'leaf'; mat.shadowSide = THREE.DoubleSide;
  cache.set(key, mat); return mat;
}

let leafDepth;
export function leafDepthMaterial() {
  if (leafDepth) return leafDepth;
  leafDepth = depthFor('wleaf', { uniforms: { tLeaf: shared.tLeaf }, vHead: 'attribute vec4 s3m; varying vec2 vLU;', vWorld: 'vLU = uv; s3w.xyz += windAt(s3w.xyz, s3m.z * 2.);' });
  const prev = leafDepth.onBeforeCompile;
  leafDepth.onBeforeCompile = (sh, r) => { prev(sh, r); sh.fragmentShader = 'uniform sampler2D tLeaf; varying vec2 vLU;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(tLeaf, vLU).a < .5) discard;'); };
  return leafDepth;
}

export function picMaterial() {
  if (cache.has('pic')) return cache.get('pic');
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  patch(mat, {
    key: 'wpic', uniforms: { tPic: shared.tPic },
    vHead: 'attribute vec4 s3c; attribute vec4 s3m; varying vec2 vPU; varying vec4 vPC; varying float vPF;',
    vWorld: 'vPU = uv; vPC = vec4(pow(s3c.rgb, vec3(2.2)), s3m.y * 8.); vPF = floor(s3m.w * 255. + .5); s3w.xyz += windAt(s3w.xyz, s3m.z * 2.);',
    fHead: 'uniform sampler2D tPic; varying vec2 vPU; varying vec4 vPC; varying float vPF;', fColor: '',
    fMap: `vec3 pc = texture2D(tPic, vPU).rgb * vPC.rgb; diffuseColor.rgb = pc; int pf = int(vPF + .5); gRim = .1;
      if ((pf & 2) != 0) gCoat = .5; if ((pf & 4) != 0) { gSheen = .5; }`,
    fRough: 'float roughnessFactor = (pf & 2) != 0 ? .35 : (pf & 4) != 0 ? .95 : .7;',
    fEmit: 'totalEmissiveRadiance += pc * vPC.a;',
  });
  mat.userData.kit = true; mat.name = 'pic'; cache.set('pic', mat); return mat;
}

export function glassMaterial() {
  if (cache.has('glass')) return cache.get('glass');
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false });
  patch(mat, {
    key: 'wglass', vHead: 'attribute vec4 s3c; varying vec3 vGC;', vWorld: 'vGC = pow(s3c.rgb, vec3(2.2));', fHead: 'varying vec3 vGC;', fColor: '',
    fMap: 'diffuseColor.rgb = vGC * .6; float gfr = pow(1. - sat(abs(dot(gWN, normalize(cameraPosition - vW)))), 3.); diffuseColor.a = mix(.22, .85, gfr); gCoat = 1.; gRim = .6;',
  });
  mat.userData.kit = true; mat.name = 'glass'; cache.set('glass', mat); return mat;
}
