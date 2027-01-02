// Code shared by every material the renderer compiles, whoever wrote it.
// Each part may add uniforms, rewrite a program after its owner's own onBeforeCompile, and extend the cache key.
import * as THREE from './three.js';

const parts = [];
export const SHARED = {}; // uniforms handed to every built-in material

/** Adds a part: { name, key(material) -> string, compile(p, material, renderer, object), draw(...) }. */
export function hook(part) {
  const i = parts.findIndex(q => q.name === part.name);
  if (i >= 0) parts[i] = part; else parts.push(part);
  parts.sort((a, b) => (a.last ? 1 : 0) - (b.last ? 1 : 0));
  const H = THREE.HOOKS;
  H.compile = (p, m, r, o) => {
    if (!m.isShaderMaterial && !m.isRawShaderMaterial) Object.assign(p.uniforms, SHARED);
    for (const q of parts) q.compile?.(p, m, r, o);
  };
  H.key = m => { let k = ''; for (const q of parts) if (q.key) k += '|' + q.key(m); return k; };
  const draws = parts.filter(q => q.draw);
  H.draw = draws.length ? (r, s, c, g, m, o) => { for (const q of draws) q.draw(r, s, c, g, m, o); } : null;
}

// Lookups into the sun's shadow map written for the packed depth of older three.js.
const OLD_DECL = /uniform\s+sampler2D\s+directionalShadowMap\s*\[\s*NUM_DIR_LIGHT_SHADOWS\s*\]\s*;/;
const OLD_READ = /step\(\s*([\w.]+)\s*-\s*([\d.]+)\s*,\s*unpackRGBAToDepth\(\s*textureLod\(\s*directionalShadowMap\[0\]\s*,\s*([\w.]+)\s*,\s*0\.0\s*\)\s*\)\s*\)/g;
export function adaptShadowReads(src) {
  if (!OLD_DECL.test(src)) return src;
  return src.replace(OLD_DECL, `#ifdef SHADOWMAP_TYPE_PCF
uniform highp sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
float gfxSunVis(vec2 uv, float z){ return texture(directionalShadowMap[0], vec3(uv, z)); }
#else
uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
float gfxSunVis(vec2 uv, float z){ return step(z, textureLod(directionalShadowMap[0], uv, 0.0).r); }
#endif`).replace(OLD_READ, 'gfxSunVis($3, $1 - $2)');
}

export function installHooks() {
  hook({
    name: 'compat',
    key: m => (m.isShaderMaterial ? '' : markKey(m)),
    compile(p, m) {
      if (p.vertexShader.includes('directionalShadowMap')) p.vertexShader = adaptShadowReads(p.vertexShader);
      // hand-written shaders that paste in the shared declarations are given the uniforms too
      if (m.isShaderMaterial) {
        for (const k in SHARED) if (!(k in p.uniforms) && k.startsWith('gfx') && (p.fragmentShader.includes(k) || p.vertexShader.includes(k))) p.uniforms[k] = SHARED[k];
      } else if (!m.isMeshDepthMaterial && !m.isMeshDistanceMaterial) {
        // declarations asked for by name arrive on every tier
        if (USES.test(p.fragmentShader) && !p.fragmentShader.includes('#define GFX_TEMPORAL')) p.fragmentShader = withPars(p.fragmentShader);
      }
    },
  });
  hook({ name: 'marks', last: true, compile(p, m) { if (MARKS.on) p.fragmentShader = markShader(p.fragmentShader, m); } });
}
const USES = /\bgfx(T|F|S|Dither|Cut|Cover|Strand|Scatter|Diffuse|Albedo|Frame|TaaOn)\b/;
export function withPars(src) {
  const at = src.indexOf('#include <common>');
  if (at >= 0) return src.slice(0, at) + TEMPORAL_PARS + src.slice(at);
  return TEMPORAL_PARS + src;
}

// ---------------------------------------------------------------- what materials are told
// The state of temporal gathering, for code that draws with it. Read it; do not write it.
// on: frames are gathered. frame: frames drawn since the last cut, counting those gathered for a still.
// age: frames in the history. jitter: offset of this frame in internal pixels. scale: internal size over shown size.
export const TEMPORAL = { on: false, frame: 0, age: 0, phases: 8, jitter: [0, 0], scale: 1, width: 0, height: 0, still: false, bias: 0 };

// x: phase of the dither, y: 1 while frames are gathered, z: texture bias, w: scale on texture gradients.
SHARED.gfxT = { value: new THREE.Vector4(0, 0, 0, 1) };
// x: frame index, yz: jitter in internal pixels, w: internal pixels per shown pixel.
SHARED.gfxF = { value: new THREE.Vector4(0, 0, 0, 1) };
// x: 1 while light is spread under skin after shading, y: 1 while marks are kept, z: exposure of the frame.
SHARED.gfxS = { value: new THREE.Vector4(0, 0, 1, 0) };

export const TEMPORAL_PARS = `
#ifndef GFX_TEMPORAL
#define GFX_TEMPORAL
uniform vec4 gfxT; uniform vec4 gfxF; uniform vec4 gfxS;
#define gfxTaaOn (gfxT.y > 0.5)
#define gfxFrame gfxF.x
#define gfxScattering (gfxS.x > 0.5)
float gfxNoise(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Interleaved gradient noise that walks on from frame to frame while frames are gathered.
float gfxDither(vec2 p){ return gfxNoise(p + 5.588238 * gfxT.x); }
// Set by a surface to say how it should be treated afterwards.
float gfxStrand = -1.0;   // 0..1: thin or dithered, hold its history steady
float gfxScatter = -1.0;  // 0..1: how freely light spreads beneath it
vec3 gfxDiffuse = vec3(-1.0); // the part of the colour that may spread, when the shader knows better
vec3 gfxAlbedo = vec3(-1.0);
// Threshold for stochastic coverage. Each pixel steps evenly through 0..1 over the frames; seed sets layers apart.
float gfxCoverT(float seed){ return fract(gfxNoise(gl_FragCoord.xy) + gfxT.x * 0.61803399 + fract(seed * 0.7548777)); }
// Whether to drop this pixel of a surface with coverage a. Under temporal antialiasing the share kept equals a.
bool gfxCut(float a, float seed){
  if (gfxT.y < 0.5) return a < 0.5;
  gfxStrand = max(gfxStrand, 1.0);
  return a <= gfxCoverT(seed) * 0.98 + 0.01;
}
bool gfxCut(float a){ return gfxCut(a, 0.0); }
// Marks carried in the alpha of the scene. Ordinary alpha lies in 0..1.
float gfxMarkStrand(float k){ return 2.0 + clamp(k, 0.0, 1.0); }
// 13 bits on the steps a half float holds exactly between 8 and 2048.
float gfxPack(float c){ float b = floor(c / 1024.0); float s = exp2(b); return (8.0 + (c - b * 1024.0) / 128.0) * s; }
float gfxMarkScatter(float k, float share, float alb){
  float qk = floor(clamp(k, 0.0, 1.0) * 15.0 + 0.5);
  if (qk < 0.5) return 1.0;
  float qs = floor(clamp(share, 0.0, 1.0) * 31.0 + 0.5), qa = floor(sqrt(clamp(alb, 0.0, 1.0)) * 15.0 + 0.5);
  return gfxPack(qk * 512.0 + qs * 16.0 + qa);
}
#endif
`;

export const SHARED_BLOCK = /#ifndef GFX_TEMPORAL[\s\S]*?#endif\n?/g;

// ---------------------------------------------------------------- marks
// on: marks are being written. auto: existing skin scatters without asking. hair: steadiness given to existing hair.
// groom: steadiness given to the cast's strand grooms, which dither their coverage themselves.
export const MARKS = { on: false, scatter: false, auto: 0, hair: 0.6, groom: 1 };

const num = (v, d = 1) => (v === true ? d : typeof v === 'number' ? v : v && typeof v === 'object' ? (v.strength ?? d) : 0);
// What a material asks to be marked as: { strand, scatter, mask }.
export function markOf(m) {
  const u = m.userData || {};
  if (m.transparent || m.colorWrite === false || m.blending === THREE.CustomBlending || u.gfxOwn) return null;
  let strand = u.strand !== undefined ? num(u.strand) : m.defines?.C_STRAND ? MARKS.groom : u.kind === 'hair' || u.kind === 'fur' ? MARKS.hair : 0;
  let scatter = 0, mask = null;
  if (MARKS.scatter) {
    if (u.scatter !== undefined) { scatter = num(u.scatter); if (u.scatter && typeof u.scatter.mask === 'string') mask = u.scatter.mask; }
    else if (MARKS.auto && (u.kind === 'skin' || u.kind === 'body')) { scatter = MARKS.auto; mask = 'cSSS'; }
  }
  return strand > 0 || scatter > 0 ? { strand, scatter, mask } : null;
}
function markKey(m) {
  if (!MARKS.on) return '';
  const k = markOf(m); return k ? `m${k.strand}:${k.scatter}:${k.mask || ''}` : '';
}
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;
const f3 = v => (+v).toFixed(3);

// Makes a fragment shader leave its mark in alpha. Returns the source unchanged when there is nothing to mark.
export function markShader(fs, m) {
  if (m.isRawShaderMaterial || m.glslVersion || m.userData?.gfxOwn || m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.isShadowMaterial) return fs;
  if (m.transparent || m.colorWrite === false || !MAIN.test(fs)) return fs;
  const k = markOf(m) || { strand: 0, scatter: 0, mask: null };
  const has = fs.includes('#define GFX_TEMPORAL');
  const body = (has ? fs.replace(SHARED_BLOCK, '') : fs).replace(/\/\/[^\n]*/g, '');
  const cuts = /\bgfxCut\s*\(|\bgfxStrand\s*=/.test(body);
  const asks = MARKS.scatter && /\bgfxScatter\s*=/.test(body);
  if (!(k.strand > 0) && !(k.scatter > 0) && !cuts && !asks) return fs;
  const lit = !m.isShaderMaterial && /totalDiffuse/.test(fs) && /\bPhysicalMaterial material\b|lights_physical_fragment/.test(fs);
  let out = '';
  if (k.scatter > 0 || asks) {
    let mask = k.mask;
    if (mask === 'cSSS' && !/float\s+cSSS\b/.test(fs)) mask = null;
    const want = `${f3(k.scatter)}${mask ? ` * clamp(float(${mask}), 0.0, 1.0)` : ''}`;
    out += `float gk = gfxScatter >= 0.0 ? gfxScatter : ${want};
  if (gk > 0.0 && gfxS.x > 0.5) {
    vec3 gw = vec3(0.2126, 0.7152, 0.0722);
    float gt = dot(max(gl_FragColor.rgb, 0.0), gw);
    vec3 gd = gfxDiffuse.x >= 0.0 ? gfxDiffuse : gl_FragColor.rgb;
    float ga = gfxAlbedo.x >= 0.0 ? dot(gfxAlbedo, gw) : 0.5;
    gl_FragColor.a = gfxMarkScatter(gk, gt > 1e-5 ? dot(max(gd, 0.0), gw) / gt : 1.0, ga);
  }`;
  }
  if (k.strand > 0 || cuts) out += `
  { float gs = ${k.strand > 0 ? `max(gfxStrand, ${f3(k.strand)})` : 'gfxStrand'};
    if (gs > 0.0 && gfxT.y > 0.5 && gl_FragColor.a < 4.0) gl_FragColor.a = gfxMarkStrand(gs); }`;
  let src = has ? fs : withPars(fs);
  if (lit && (k.scatter > 0 || asks)) {
    // what only main() knows is kept for afterwards
    const keep = 'if (gfxDiffuse.x < 0.0) gfxDiffuse = max(totalDiffuse, 0.0); if (gfxAlbedo.x < 0.0) gfxAlbedo = max(material.diffuseColor, 0.0);\n';
    const at = src.includes('#include <opaque_fragment>') ? '#include <opaque_fragment>' : src.includes('#include <tonemapping_fragment>') ? '#include <tonemapping_fragment>' : null;
    if (at) src = src.replace(at, keep + at);
  }
  return src.replace(MAIN, 'void gfxInner(){') + `\nvoid main(){ gfxInner(); if (gfxS.y > 0.5) {\n  ${out}\n} }\n`;
}
