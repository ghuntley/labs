// Physically based surfaces for the shapes the shared library has no material for: wet chitin,
// corrugated hose, worn iron, membrane and rough ground. Each kind is a tileable set of maps
// generated once: base colour, normal, and occlusion / roughness / metalness packed in r, g, b.
// Kinds with real relief pack their height into the normal map's blue channel, which the shared
// parallax renderer (relief/) reads through `material.userData.pom`.
import * as THREE from '../../../vendor/three.module.min.js';
import * as TX from './tex.js';

const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const fr = v => v - Math.floor(v);
// Noise fields sit around 0.5 with a narrow spread.
const wide = v => sat((v - 0.5) * 2.6 + 0.5);

// Tileable cells: distance to the nearest and second nearest point.
function cells(N, P, seed) {
  const r = TX.rng(seed), pts = Float32Array.from({ length: P * P * 2 }, () => 0.15 + r() * 0.7), f1 = new Float32Array(N * N), f2 = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N * P, y = j / N * P, cx = x | 0, cy = y | 0; let a = 9, b = 9;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const k = (((cy + v + P) % P) * P + ((cx + u + P) % P)) * 2, d = Math.hypot(cx + u + pts[k] - x, cy + v + pts[k + 1] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    f1[j * N + i] = a; f2[j * N + i] = b;
  }
  return { f1, f2 };
}
// Bilinear lookup in a wrapped field.
const look = (F, N, u, v) => {
  const x = fr(u) * N, y = fr(v) * N, i = x | 0, j = y | 0, i1 = (i + 1) % N, j1 = (j + 1) % N, s = x - i, t = y - j;
  return mix(mix(F[j * N + i], F[j * N + i1], s), mix(F[j1 * N + i], F[j1 * N + i1], s), t);
};

// Each recipe fills o = [r, g, b, height, occlusion, roughness, metalness]. Colour and roughness are
// multipliers around 0.5, so one set serves several tints and finishes.
const KINDS = {
  // Grown shell: bundles of sinew that swell and braid, with fine growth lines and wet hollows.
  chitin: { depth: 4, relief: 0.02, finish: 'organic', make(N) {
    const a = TX.noise(41, N, 5, 4), b = TX.noise(42, N, 4, 16), c = TX.noise(43, N, 3, 3), d = cells(N, 24, 44);
    return (u, v, k, o) => {
      const w = (c[k] - 0.5) * 5 + (a[k] - 0.5) * 1.5, TAU = Math.PI * 2;
      const cord = Math.pow(Math.abs(Math.sin((u * 5 + w) * Math.PI)), 0.6), cord2 = Math.abs(Math.sin((u * 13 + v * 2 + w * 2.2) * Math.PI));
      const grain = 0.5 + 0.5 * Math.sin((v * 40 + w * 3) * TAU);
      const pit = (1 - ss(0.05, 0.25, d.f1[k])) * ss(0.5, 0.6, b[k]), n = wide(a[k]), f = wide(b[k]);
      const h = cord * 0.5 + cord2 * 0.2 + grain * 0.06 + n * 0.2 + f * 0.1 - pit * 0.1;
      const col = 0.5 + (n - 0.5) * 0.35 + (cord - 0.7) * 0.15 + (cord2 - 0.6) * 0.08;
      o[0] = col * (1 + (f - 0.5) * 0.12); o[1] = col; o[2] = col * (1 - (f - 0.5) * 0.08);
      o[3] = h; o[4] = 0.5 + 0.5 * cord - pit * 0.2; o[5] = 0.5 + (cord - 0.65) * 0.3 + (f - 0.5) * 0.3 - ss(0.55, 0.8, n) * 0.2; o[6] = 1;
    };
  } },
  // Corrugated rubber: eight ribs per tile along v.
  hose: { depth: 7, relief: 0.025, finish: 'plastic', make(N) {
    const a = TX.noise(45, N, 4, 4), b = TX.noise(46, N, 3, 32);
    return (u, v, k, o) => {
      const rib = Math.pow(0.5 + 0.5 * Math.sin(v * Math.PI * 16), 0.7), n = wide(a[k]), f = wide(b[k]);
      o[0] = o[1] = o[2] = 0.5 + (n - 0.5) * 0.25 + (rib - 0.5) * 0.12;
      o[3] = rib * 0.85 + f * 0.1; o[4] = 0.4 + 0.6 * rib; o[5] = 0.5 + (0.5 - rib) * 0.3 + (n - 0.5) * 0.25; o[6] = 1;
    };
  } },
  // Machined iron with brushed streaks, scratches and grime that dulls the metal.
  iron: { depth: 2.5, relief: 0, finish: 'metal', make(N) {
    const a = TX.noise(47, N, 5, 4), b = TX.noise(48, N, 3, 64), c = TX.noise(49, N, 3, 8);
    // smear the fine noise along u
    const streak = new Float32Array(N * N), R = N >> 4;
    for (let j = 0; j < N; j++) { let acc = 0; for (let i = -R; i <= R; i++) acc += b[j * N + ((i + N) % N)];
      for (let i = 0; i < N; i++) { streak[j * N + i] = 0.5 + (acc / (2 * R + 1) - 0.5) * 2; acc += b[j * N + ((i + R + 1) % N)] - b[j * N + ((i - R + N) % N)]; } }
    return (u, v, k, o) => {
      const brush = wide(streak[k]), n = wide(a[k]), grime = ss(0.55, 0.8, n * 0.7 + wide(c[k]) * 0.3);
      const scratch = ss(0.985, 1, 1 - Math.abs(look(c, N, u * 2 + v, v) - 0.5) * 4) * 0.5;
      o[0] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.15; o[1] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.18; o[2] = 0.5 + (brush - 0.5) * 0.1 - grime * 0.2;
      o[3] = brush * 0.3 + grime * 0.3 - scratch * 0.4; o[4] = 1 - grime * 0.25; o[5] = 0.5 + (brush - 0.5) * 0.2 + grime * 0.35 - scratch * 0.2; o[6] = 1 - grime * 0.8;
    };
  } },
  // Stretched skin of a pod: soft swellings crossed by veins.
  membrane: { depth: 3, relief: 0, finish: 'organic', make(N) {
    const a = TX.noise(51, N, 5, 4), b = TX.noise(52, N, 4, 12), c = cells(N, 6, 53), d = cells(N, 14, 54);
    return (u, v, k, o) => {
      const wu = u + (a[k] - 0.5) * 0.5, wv = v + (b[k] - 0.5) * 0.3;
      const vein = Math.max(1 - ss(0, 0.07, look(c.f2, N, wu, wv) - look(c.f1, N, wu, wv)), 0.5 * (1 - ss(0, 0.06, look(d.f2, N, wu, wv) - look(d.f1, N, wu, wv))));
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = 0.5 + (n - 0.5) * 0.3 - vein * 0.2; o[1] = 0.5 + (n - 0.5) * 0.3 - vein * 0.3; o[2] = 0.5 + (n - 0.5) * 0.3 - vein * 0.25;
      o[3] = n * 0.5 + f * 0.25 + vein * 0.25; o[4] = 1 - vein * 0.3; o[5] = 0.5 + (f - 0.5) * 0.4 + vein * 0.2; o[6] = 1;
    };
  } },
  // Pale skin with fine pores and mottling.
  flesh: { depth: 1.5, relief: 0, finish: 'organic', make(N) {
    const a = TX.noise(55, N, 4, 6), b = TX.noise(56, N, 3, 48);
    return (u, v, k, o) => {
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = 0.5 + (n - 0.5) * 0.1; o[1] = 0.5 + (n - 0.5) * 0.25; o[2] = 0.5 + (n - 0.5) * 0.25;
      o[3] = f * 0.6 + n * 0.4; o[4] = 0.85 + 0.15 * f; o[5] = 0.5 + (f - 0.5) * 0.3 + (n - 0.5) * 0.3; o[6] = 1;
    };
  } },
  // Trodden, clotted soil.
  soil: { depth: 5, relief: 0.012, finish: 'ground', make(N) {
    const a = TX.noise(62, N, 5, 4), b = TX.noise(63, N, 4, 16), c = cells(N, 9, 64), d = cells(N, 20, 65);
    return (u, v, k, o) => {
      const wu = u + (a[k] - 0.5) * 0.3, wv = v + (b[k] - 0.5) * 0.15;
      const clod = 1 - ss(0.1, 0.75, look(c.f1, N, wu, wv)), grit = 1 - ss(0.1, 0.6, d.f1[k]), n = wide(a[k]), f = wide(b[k]);
      const h = clod * 0.45 + grit * 0.2 + n * 0.3 + f * 0.15;
      const col = 0.5 + (n - 0.5) * 0.3 + (clod - 0.4) * 0.15;
      o[0] = col; o[1] = col * 0.97; o[2] = col * 0.94;
      o[3] = h; o[4] = 0.5 + 0.5 * sat(h * 1.3); o[5] = 0.5 + (h - 0.45) * 0.5 - ss(0.6, 0.8, 1 - n) * 0.25; o[6] = 1;
    };
  } },
  // Ripples on still liquid.
  ripple: { depth: 2, relief: 0, finish: null, make(N) {
    const a = TX.noise(57, N, 4, 6), b = TX.noise(58, N, 3, 16);
    return (u, v, k, o) => {
      const n = wide(a[k]), f = wide(b[k]);
      o[0] = o[1] = o[2] = 0.5 + (n - 0.5) * 0.4;
      o[3] = n * 0.7 + f * 0.3; o[4] = 1; o[5] = 0.5 + (f - 0.5) * 0.5; o[6] = 1;
    };
  } },
};

function data(arr, N, srgb) {
  const t = new THREE.DataTexture(arr, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const byte = v => Math.round(sat(v) * 255);

// Bake a tileable set from fn(u, v, k, o). Returns {map, nrm, orm}.
// With `height` the normal map's blue channel holds the height field, stretched over 0..1.
// Roughness in a generated set averages ROUGH, so a material can scale it up or down.
const ROUGH = 0.6;
export function bake(N, fn, depth = 3, height = false, spread = 0) {
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), C = new Uint8Array(N * N * 4), H = new Float32Array(N * N), o = [0.5, 0.5, 0.5, 0, 1, 0.5, 1];
  const lut = Uint8Array.from({ length: 1024 }, (_, i) => byte(toSrgb(i / 1023)));
  const enc = v => lut[Math.round(sat(v) * 1023)];
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, p = k * 4; fn(i / N, j / N, k, o);
    A[p] = enc(o[0]); A[p + 1] = enc(o[1]); A[p + 2] = enc(o[2]); A[p + 3] = 255;
    H[k] = o[3]; if (o[3] < lo) lo = o[3]; if (o[3] > hi) hi = o[3];
    C[p] = byte(o[4]); C[p + 1] = byte(spread ? ROUGH * (1 + (o[5] - 0.5) * spread) : o[5]); C[p + 2] = byte(o[6]); C[p + 3] = 255;
  }
  const s = depth * N / 256, span = 1 / Math.max(1e-6, hi - lo);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = (j * N + i) * 4;
    const dx = (H[j * N + ((i + 1) % N)] - H[j * N + ((i + N - 1) % N)]) * s, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * s, l = Math.hypot(dx, dy, 1);
    B[p] = byte(0.5 - dx / l * 0.5); B[p + 1] = byte(0.5 - dy / l * 0.5); B[p + 2] = byte(height ? (H[j * N + i] - lo) * span : 0.5 + 0.5 / l); B[p + 3] = 255;
  }
  return { map: data(A, N, true), nrm: data(B, N, false), orm: data(C, N, false) };
}

export const PBR_KINDS = Object.keys(KINDS);
export function maps(kind, detail = 2) {
  const N = detail >= 1 ? 256 : 128, K = KINDS[kind];
  return TX.once(`pbr:${kind}:${N}`, () => bake(N, K.make(N), K.depth, K.relief > 0, K.spread ?? 1.4));
}
// The same maps repeating every `tile` metres. Clones share their pixels.
function tiled(kind, detail, tu, tv) {
  const T = maps(kind, detail);
  return TX.once(`pbr:${kind}:${detail >= 1}:${tu}:${tv}`, () => Object.fromEntries(Object.entries(T).map(([k, t]) => { const c = t.clone(); c.repeat.set(1 / tu, 1 / tv); return [k, c]; })));
}

// Mark a material for parallax occlusion mapping. Its normal map must carry height in blue.
export function relief(m, depth, o = {}) { if (depth > 0) m.userData.pom = { depth: +depth.toFixed(4), ...o }; return m; }

// ---------------------------------------------------------------- applying them
// A standard material carrying the maps of `kind`, read through UVs in metres. `color` and `rough`
// are the averages that result.
//   tile    metres covered by one repeat, or [u, v]
//   pom     relief depth in metres; defaults to the kind's own, scaled by the tile. 0 turns it off.
//   finish  overrides for the shared surface finish
//   hook    {key, uniforms, vpars, vert, pars, surf, normal, emit, light, out, post, fog}: GLSL added
//           after the stock chunk of each stage, which all stay in place. `surf` may change
//           diffuseColor, roughnessFactor and metalnessFactor; pbP, pbO and pbU are the object-space
//           position and normal and the mesh UVs.
export function surface(kind, { color = 0x808080, rough = 0.5, metal = 0, tile = 1, bump = 1, ao = 1, pom, finish, detail = 2, name = kind, hook = {}, ...rest } = {}) {
  const K = KINDS[kind], [tu, tv] = Array.isArray(tile) ? tile : [tile, tile], T = tiled(kind, detail, tu, tv);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(2), roughness: rough / ROUGH, metalness: metal, map: T.map, normalMap: T.nrm, roughnessMap: T.orm,
    normalScale: new THREE.Vector2(bump, bump), ...(ao > 0 ? { aoMap: T.orm, aoMapIntensity: ao } : {}), ...(metal > 0 ? { metalnessMap: T.orm } : {}), ...rest });
  m.name = 'pbr_' + name;
  m.userData.avg = new THREE.Color(color).toArray();
  if (!rest.transparent) {
    relief(m, pom ?? K.relief * Math.min(tu, tv));
    if (K.finish || finish) m.userData.finish = finish === false ? false : { kind: K.finish, ...finish };
  } else if (finish) m.userData.finish = { kind: K.finish, ...finish };
  if (!hook.key) return m;
  const u = { ...(hook.uniforms || {}) };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    const after = (src, c, code) => (code ? src.replace(`#include <${c}>`, `#include <${c}>\n${code}\n`) : src);
    let v = after(sh.vertexShader, 'common', `varying vec3 pbP; varying vec3 pbO; varying vec2 pbU;\n${hook.vpars || ''}`);
    v = after(v, 'begin_vertex', `pbP=position; pbO=objectNormal; pbU=uv;\n${hook.vert || ''}`);
    let f = after(sh.fragmentShader, 'common', `varying vec3 pbP; varying vec3 pbO; varying vec2 pbU;\n${hook.pars || ''}`);
    f = after(f, 'metalnessmap_fragment', hook.surf);
    f = after(f, 'normal_fragment_maps', hook.normal);
    f = after(f, 'emissivemap_fragment', hook.emit);
    f = after(f, 'aomap_fragment', hook.light);
    if (hook.out) f = f.replace('#include <opaque_fragment>', `${hook.out}\n#include <opaque_fragment>`);
    f = after(f, 'opaque_fragment', hook.post);
    if (hook.fog) f = f.replace('#include <fog_fragment>', hook.fog);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  // The key follows the source, so an edited shader never reuses an old program.
  let h = 5381; const src = Object.values(hook).filter(x => typeof x === 'string').join('');
  for (let i = 0; i < src.length; i++) h = (h * 33 + src.charCodeAt(i)) | 0;
  const key = `tr-pbr-${hook.key}-${(h >>> 0).toString(36)}`;
  m.customProgramCacheKey = () => key;
  return m;
}

// Translucent output that keeps reflections at full strength: the body covers `pbCover` of what lies
// behind, while highlights and light from within are added on top. Mostly opaque films should write
// depth, or screen-space occlusion from whatever lies behind them shows through.
export const FILM = {
  params: { transparent: true, forceSinglePass: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor },
  pars: 'float pbCover=1.; float pbSpec=1.; float pbDiff=1.; float pbKeep=1.;\n',
  post: `{ vec3 sp=totalSpecular*pbSpec;
  float nv=saturate(dot(normal,normalize(vViewPosition))); float f=.04+.96*pow(1.-nv,5.);
  float a=pbCover+(1.-pbCover)*f*min(pbSpec,1.);
  gl_FragColor=vec4(min(totalDiffuse*pbCover*pbDiff+sp+totalEmissiveRadiance,vec3(100.))*pbKeep,a*pbKeep); }`,
  fog: `#if defined(MX_FOG_ON) && defined(MX_LITE)
{ vec4 fg=mxFogLite(vMxFogD); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb*gl_FragColor.a,fg.a); }
#elif defined(MX_FOG_ON)
if(MX_FOG0.x>0.){ vec4 fg=mxFog(vMxFogW); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb*gl_FragColor.a,fg.a); }
#endif`,
};
