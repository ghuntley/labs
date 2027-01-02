// Extra per-pixel data the forward pass hands to the screen-space effects.
//   normal: octahedral view normal, roughness (+2 marks a clue), share of direct sun (+2 on figures, +4 on skin)
//   spec:   weight of reflections, luminance of the reflection already in the image (-1 unknown)
import { Fn, float, vec3, vec4, property, normalView, normalViewGeometry, roughness, metalness, diffuseColor, clearcoat, clearcoatRoughness, positionViewDirection, output, dot, max, min, mix, step, floor, packNormalToOctahedral, unpackOctahedralToNormal } from '../vendor/three.tsl.js';
import { envBRDF } from './common.js';

export const gOut = property('vec4', 'gOut');
export const gNormal = property('vec3', 'gNormal');
export const gSpec = property('vec4', 'gSpec');   // rgb weight, a roughness
export const gAux = property('vec4', 'gAux');     // x sun share, y reflection luminance, z clue

const own = m => m.isSurface && m._gbuf !== false;
const lit = m => m.isMeshStandardNodeMaterial || (m.lights && !m.isMeshBasicNodeMaterial && !m.isShadowNodeMaterial);

export const outNormal = Fn(b => {
  const m = b.material;
  if (own(m)) return vec4(packNormalToOctahedral(gNormal), gSpec.a.clamp(0, 1).add(step(0.5, gAux.z).mul(2)), gAux.x.clamp(0, 1));
  const clue = m.userData?.clue ? 2 : 0, g = m._gr;
  let r = m.isMeshStandardNodeMaterial && !m.fragmentNode ? roughness.clamp(0, 1) : float(1);
  if (m.useClearcoat && !m.fragmentNode) r = mix(r, min(r, clearcoatRoughness), clearcoat);
  const n = m.fragmentNode ? normalViewGeometry : normalView;
  const cls = g ? g.cls * 2 : 0;
  return vec4(packNormalToOctahedral(n), r.add(clue), float((lit(m) ? (g ? 0.3 : 0.5) : 0) + cls));
})();
export const outSpec = Fn(b => {
  const m = b.material;
  if (own(m)) return vec4(gSpec.rgb, gAux.y);
  // faces, hair and eyes keep the reflections of the room; screen-space ones smear on them
  if (m.isMeshStandardNodeMaterial && !m.transparent && !m.fragmentNode && !m._gr?.person && !m._gr?.o.hint && m.userData?.ssr !== false) {
    const f0 = mix(vec3(0.04), diffuseColor.rgb, metalness);
    return vec4(envBRDF(f0, roughness, max(dot(normalView, positionViewDirection), 1e-3)).mul(metalness.mul(0.7).add(0.3)), -1);
  }
  return vec4(0);
})();
export const decodeNormal = t => unpackOctahedralToNormal(t.xy);
export const decodeClue = t => step(1.5, t.z);
export const decodeRough = t => t.z.sub(step(1.5, t.z).mul(2)).clamp(0, 1);
export const decodeClass = t => floor(t.w.add(0.5).mul(0.5));
export const decodeSun = t => t.w.sub(decodeClass(t).mul(2));

// Added to the normal buffer by see-through things: marks clues so that they keep their colour under suspicion.
// Tagged with userData.clue; untagged glows of a pure, strong colour count as well.
export const outClue = Fn(b => {
  const m = b.material, tag = m.userData?.clue ?? m.userData?.gr?.clue;
  const a = m.blending === 5 ? float(1) : output.a.saturate();
  if (m.isSurface) return own(m) ? vec4(0, 0, step(0.5, gAux.z).mul(step(0.15, a)).mul(4), 0) : vec4(0);
  if (tag === false || m._gr) return vec4(0);
  if (tag || /clue/i.test(m.name || '')) return vec4(0, 0, step(0.12, a).mul(4), 0);
  if (lit(m)) return vec4(0);
  const c = output.rgb, mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b);
  const warm = step(c.b, c.g).mul(step(c.g, c.r)).mul(step(c.r.mul(0.12), c.g)); // fire and lamplight stay grey
  const pure = step(0.8, mx.sub(mn).div(max(mx, 1e-4))).mul(step(0.5, mx)).mul(step(0.3, a)).mul(warm.oneMinus());
  return vec4(0, 0, pure.mul(4), 0);
})();
