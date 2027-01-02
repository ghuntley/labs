// Silhouette parallax occlusion mapping for scanned surfaces.
// The view ray is marched through a height field sunk below each face. On the outer edges of
// blocks and around curved shells a ray that misses the relief is discarded, so the outline
// of the object follows the stones, bricks and planks.
import * as THREE from './three.js';

// Relief depth in metres for each scanned surface.
export const RELIEF = {
  asphalt: 0.012, paving: 0.018, cfloor: 0.004, polish: 0.002, marble: 0.002, parquet: 0.003, floorw: 0.005, terrazzo: 0.002, lino: 0.002, dtiles: 0.006,
  tiles: 0.005, carpet: 0.006, concrete: 0.01, grime: 0.015, brick: 0.025, mbrick: 0.035, cinder: 0.02, plaster: 0.003, peel: 0.012, stone: 0.03, rstone: 0.07,
  clay: 0.012, ceiling: 0.006, paper: 0.004, roof: 0.05, wood: 0.006, panels: 0.03, planks: 0.025, siding: 0.03, oak: 0.002, walnut: 0.002,
  metal: 0.004, rust: 0.008, corr: 0.04, shutter: 0.03, grate: 0.012, leather: 0.004, fabric: 0.003, velvet: 0.004,
  sand: 0.04, desert: 0.08, rock: 0.07, grass: 0.05, meadow: 0.15, gravel: 0.04, snow: 0.06, leaves: 0.06, forest: 0.07, burnt: 0.06, rubble: 0.12, bark: 0.04, facade: 0.05,
};

// steps: most samples along a ray. far: metres at which relief has faded out.
// clip: cut silhouettes. shade: samples for self-shadowing.
export const POM = { steps: 0, far: 0, clip: false, shade: 0 };
export const POM_TIERS = {
  0: { steps: 0, far: 0, clip: false, shade: 0 },
  1: { steps: 8, far: 9, clip: true, shade: 0 },
  2: { steps: 14, far: 16, clip: true, shade: 4 },
  3: { steps: 24, far: 26, clip: true, shade: 8 },
  4: { steps: 36, far: 40, clip: true, shade: 12 },
};
export const setPom = level => Object.assign(POM, POM_TIERS[level] || POM_TIERS[0]);
// Scales the reach at run time; zero in reflection passes.
export const uPomK = { value: 1 };


export function pomPars() {
  return `
uniform sampler2D uHeight; uniform float uDepth, uPomK;
vec2 pUv, pDx, pDy; vec3 pGu, pGv, pN; float pD = 0.0, pHit = 0.0, pCav = 1.0;
// shallow relief casts next to no shadow of its own
float pDeep(){ return smoothstep(0.004, 0.03, pD); }
float pH(vec2 uv){ return 1.0 - textureGrad(uHeight, uv, pDx, pDy).r; }
${POM.shade ? `float pShadow(vec3 L){
  if (pD <= 0.004 || pHit < 0.03) return 1.0;
  float lz = dot(L, pN); if (lz <= 0.02) return 1.0;
  vec2 st = vec2(dot(L, pGu), dot(L, pGv)) / max(lz, 0.15) * pD * pHit / ${POM.shade}.0;
  float occ = 0.0;
  for (int i = 1; i <= ${POM.shade}; i++) {
    float f = float(i) / ${POM.shade}.0, z = pHit * (1.0 - f);
    occ = max(occ, (z - pH(pUv + st * float(i))) * (1.0 - f * 0.6) * 6.0);
  }
  return 1.0 - clamp(occ, 0.0, 1.0) * 0.75 * pDeep();
}` : ''}
`;
}

// Runs before the colour map is read.
export function pomMarch() {
  const S = POM.steps;
  return `
pUv = vMapUv; pDx = dFdx(vMapUv); pDy = dFdy(vMapUv);
{
  vec3 P = -vViewPosition, dx = dFdx(P), dy = dFdy(P);
  float dist = length(P), reach = max(${POM.far.toFixed(1)} * uPomK, 0.01);
  pN = normalize(vNormal);
  float fade = 1.0 - smoothstep(reach * 0.6, reach, dist);
  float D = min(uDepth, vMat.w) * fade;
  if (D > 0.0004) {
    // gradients of u and v across the surface, in uv per metre
    vec3 c1 = cross(dy, pN), c2 = cross(pN, dx); float det = dot(dx, c1);
    det = abs(det) < 1e-12 ? 1e-12 : det;
    pGu = (c1 * pDx.x + c2 * pDy.x) / det; pGv = (c1 * pDx.y + c2 * pDy.y) / det;
    vec3 R = P / dist; float rz = max(-dot(R, pN), 0.08);
    vec2 duv = vec2(dot(R, pGu), dot(R, pGv));
    float tMax = D / rz; bool exits = false;
    ${POM.clip ? `
    // curved shells fall away from the ray
    float lu = length(pGu), lv = length(pGv);
    float su = duv.x / max(lu, 1e-6), sv = duv.y / max(lv, 1e-6);
    float K = 0.5 * (vMat.y * su * su + vMat.z * sv * sv);
    if (K > 1e-4) { float disc = rz * rz - 4.0 * K * D; if (disc < 0.0) { tMax = rz / (2.0 * K); exits = true; } else tMax = (rz - sqrt(disc)) / (2.0 * K); }
    // outer edges of blocks
    vec2 lim = vec2(duv.x > 0.0 ? vEdge.z : vEdge.x, duv.y > 0.0 ? vEdge.w : vEdge.y) - vMapUv;
    vec2 te = lim / (abs(duv) + 1e-7) * sign(duv + 1e-12);
    float tx = min(abs(duv.x) > 1e-6 ? te.x : 1e9, abs(duv.y) > 1e-6 ? te.y : 1e9);
    if (tx < tMax) { tMax = max(tx, 0.0); exits = true; }
    #define PZ(t) ((rz * (t) - K * (t) * (t)) / D)` : '#define PZ(t) (rz * (t) / D)'}
    float n = clamp(floor(mix(${S}.0, ${Math.max(4, S / 3).toFixed(1)}, rz) * (0.5 + 0.5 * fade)), 4.0, ${S}.0);
    float dt_ = tMax / n, t = 0.0, t0 = 0.0, gap = pH(vMapUv), g0 = gap; bool hit = gap <= 0.002;
    if (!hit) for (int i = 0; i < ${S}; i++) {
      if (float(i) >= n) break;
      t0 = t; g0 = gap; t += dt_;
      gap = pH(vMapUv + duv * t) - PZ(t);
      if (gap <= 0.0) { hit = true; break; }
    }
    ${POM.clip ? 'if (!hit && exits) discard;' : ''}
    if (hit && t > 0.0) {
      ${S >= 14 ? `for (int i = 0; i < 3; i++) { float m = 0.5 * (t0 + t), g = pH(vMapUv + duv * m) - PZ(m); if (g > 0.0) { t0 = m; g0 = g; } else { t = m; gap = g; } }` : ''}
      t = mix(t0, t, clamp(g0 / max(g0 - gap, 1e-5), 0.0, 1.0));
    }
    pUv = vMapUv + duv * t; pD = D; pHit = clamp(PZ(t), 0.0, 1.0);
    pCav = mix(1.0, 0.65, pHit * pHit * fade * mix(0.15, 1.0, pDeep()));
  }
}
`;
}

export function pomLights() {
  if (!POM.shade) return '#include <lights_fragment_begin>';
  // the nearest lamp and the sun cast relief shadows
  const re = 'RE_Direct( directLight, geometryPosition', sh = '#if ( UNROLLED_LOOP_INDEX < 1 )\nif (directLight.visible) directLight.color *= pShadow(directLight.direction);\n#endif\n';
  const c = THREE.ShaderChunk.lights_fragment_begin, i = c.indexOf(re), j = c.lastIndexOf(re);
  return c.slice(0, i) + sh + c.slice(i, j) + sh + c.slice(j);
}
