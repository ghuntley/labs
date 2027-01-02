// Code shared by every material the renderer compiles, whoever wrote it.
// Each part may add uniforms, rewrite a program after its owner's own onBeforeCompile, and extend the cache key.
import * as THREE from './three.js';

const parts = [];
export const SHARED = {}; // uniforms handed to every built-in material

/** Adds a part: { name, key(material) -> string, compile(p, material, renderer, object), draw(...) }. */
export function hook(part) {
  const i = parts.findIndex(q => q.name === part.name);
  if (i >= 0) parts[i] = part; else parts.push(part);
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
  hook({ name: 'compat', compile(p) { if (p.vertexShader.includes('directionalShadowMap')) p.vertexShader = adaptShadowReads(p.vertexShader); } });
}

// ---------------------------------------------------------------- what materials are told
// x: phase of the dither, y: 1 while frames are gathered, z: texture bias, w: scale on texture gradients.
SHARED.gfxT = { value: new THREE.Vector4(0, 0, 0, 1) };

export const TEMPORAL_PARS = `
#ifndef GFX_TEMPORAL
#define GFX_TEMPORAL
uniform vec4 gfxT;
// Interleaved gradient noise that walks on from frame to frame while frames are gathered.
float gfxDither(vec2 p){ p += 5.588238 * gfxT.x; return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Whether to drop this pixel of a surface with coverage a. Under temporal antialiasing the share kept equals a.
bool gfxCut(float a){ return gfxT.y > 0.5 ? a <= gfxDither(gl_FragCoord.xy) * 0.98 + 0.01 : a < 0.5; }
#endif
`;
