// Additions to the cast's own skin shader, in bind space, so they bend with the body and take its light.
import { THREE } from './kit.js';

const ANCHOR = 'diffuseColor.rgb = alb;', AFTER = 'cSheen = uTint * 0.12; cSheenR = 0.5;';

// Splice GLSL into a skin material: `body` right after the albedo is set, `after` once the other surface
// terms of body skin are. Returns false when the material is not one this understands.
export function patchSkin(m, tag, { pars = '', body = '', after = '', uniforms = {}, swap = [] }) {
  const patch = sh => {
    if (!sh.fragmentShader.includes(ANCHOR) || !/vRest/.test(sh.fragmentShader)) return;
    if (after && !sh.fragmentShader.includes(AFTER)) return;
    Object.assign(sh.uniforms, uniforms);
    for (const [a, b] of swap) sh.fragmentShader = sh.fragmentShader.replace(a, () => b);
    sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, s => pars + s).replace(ANCHOR, () => ANCHOR + body);
    if (after) sh.fragmentShader = sh.fragmentShader.replace(AFTER, () => AFTER + after);
  };
  if (!m?.userData?.kind) return false;
  // The renderer wraps every material's hooks. Slip in beneath that wrapper so the skin keeps its own lighting.
  const sym = Object.getOwnPropertySymbols(m).find(s => m[s]?.fn && m[s].fn === m.onBeforeCompile), h = sym && m[sym];
  if (h) {
    const prev = h.inner, key = h.innerKey, str = h.innerStr;
    h.inner = function (sh, r) { prev?.call(this, sh, r); patch(sh); };
    h.innerKey = function () { return (key ? key.call(this) : str) + '|' + tag; };
  } else {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); patch(sh); };
    m.customProgramCacheKey = function () { return key.call(this) + '|' + tag; };
  }
  m.needsUpdate = true;
  return true;
}

// In extreme close-up the mottling of the body map grows coarse, and the sheen meant for a grazing glance
// lies in pale patches over a broad, nearly flat stretch of skin. `k` (0..1) evens the map out toward its
// broad tones, softens the muscle relief and takes that sheen down.
export const calm = k => [['vec3 alb = uTint * (bm.r * 1.25)', `bm = mix(bm, textureLod(tBody, vCUv, 5.0).rgb, ${k.toFixed(2)});\nvec3 alb = uTint * (bm.r * 1.25)`],
  ['nm.xy * uBodyP.x', `nm.xy * uBodyP.x * ${(1 - k).toFixed(2)}`],
  ['material.sheenColor = cSheen;', `material.sheenColor = cSheen * ${(1 - k).toFixed(2)};`]];

// The navel painted into the cast's body map.
const NAVEL_UV = [0.248, 0.2285];
const PARS = 'uniform vec4 awkDent; uniform vec4 awkDent2; float awkH = 0.0, awkWet = 0.0, awkAO = 1.0;\n';
// awkDent: centre and how far the skin is opened. awkDent2: time, ripple strength, lump offset, lump strength.
const BODY = `
if (awkDent.w > 0.0 && vRest.z > 0.0) {
  vec2 q = vRest.xy - awkDent.xy; float d = length(q), o = awkDent.w, t = awkDent2.x;
  float ang = atan(q.y, q.x + 1e-5);
  float wob = 0.0006 * sin(ang * 5.0 + t * 9.0) + 0.0004 * sin(ang * 8.0 - t * 13.0);
  float r = 0.003 + 0.008 * o, e = d + wob * o;
  float hole = 1.0 - smoothstep(r * 0.4, r * 1.3, e);
  float le = (e - r * 1.6) / (0.005 + 0.004 * o), lip = exp(-le * le);
  float flush = exp(-d * d / (0.0008 + 0.0012 * o)) * o;
  // Creases drawn in toward the opening, and slow rings running out from it.
  float crease = sin(ang * 9.0 + sin(ang * 3.0) * 2.0 + d * 30.0) * exp(-d * 30.0) * smoothstep(r, r * 2.5, d);
  float ring = sin(d * 170.0 - t * 12.0) * exp(-d * 18.0) * smoothstep(r, r * 3.0, d) * awkDent2.y;
  vec2 lq = (q - vec2(0.0, awkDent2.z)) * vec2(1.3, 0.8);
  float lump = exp(-dot(lq, lq) / 0.0007) * awkDent2.w;
  awkH = (-0.006 * hole + 0.0018 * lip + 0.0005 * crease + 0.0006 * ring) * o + 0.007 * lump;
  vec3 sk = diffuseColor.rgb;
  sk *= mix(vec3(1.0), vec3(0.95, 0.62, 0.58), flush * 0.75 + lump * 0.25);
  sk *= mix(vec3(1.0), vec3(0.7, 0.36, 0.32), lip * o * 0.6);
  diffuseColor.rgb = mix(sk, vec3(0.07, 0.02, 0.016), hole * 0.9 * min(1.0, o * 1.5));
  awkWet = max(flush, lip * o); awkAO = 1.0 - hole * 0.6 * o;
}
`;
const REST = `
if (awkDent.w > 0.0) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), n0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
  vec3 r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1);
  cBump += sign(det) * (dFdx(awkH) * r1 + dFdy(awkH) * r2) / max(abs(det), 1e-12);
  cAO *= awkAO; cSSS *= awkAO;
  roughnessFactor = mix(roughnessFactor, 0.36, awkWet * 0.6);
}
`;

// Skin that opens and ripples around the navel. { at(out) world point, set(open, t, ripple, lumpAt, lump), drop() }
export function navelDent(fig) {
  const body = fig?.bodyMesh, g = body?.geometry, P = g?.attributes.position, UV = g?.attributes.uv;
  if (!body?.isSkinnedMesh || !UV || body.material?.userData?.kind !== 'body') return null;
  let best = -1, bd = 0.02;
  for (let i = 0; i < P.count; i++) {
    if (P.getZ(i) < 0 || Math.abs(P.getX(i)) > 0.03) continue;
    const d = Math.hypot(UV.getX(i) - NAVEL_UV[0], UV.getY(i) - NAVEL_UV[1]); if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) return null;
  const U = { awkDent: { value: new THREE.Vector4(0, P.getY(best), P.getZ(best), 0) }, awkDent2: { value: new THREE.Vector4() } };
  if (!patchSkin(body.material, 'awkDent', { pars: PARS, body: BODY, after: REST, uniforms: U, swap: calm(0.7) })) return null;
  return {
    at(out) { body.getVertexPosition(best, out); return out.applyMatrix4(body.matrixWorld); },
    set(open, t = 0, ripple = 0, lumpAt = 0, lump = 0) { U.awkDent.value.w = open; U.awkDent2.value.set(t % 100, ripple, lumpAt, lump); },
    drop() { U.awkDent.value.w = 0; },
  };
}
