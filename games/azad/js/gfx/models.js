// Models baked in Blender (tests/azad/art). One PBR material draws them all: each
// vertex carries base colour, occlusion, roughness, metal, owner tint and glow.
// Tileable micro-surfaces add normal, roughness and relief; convex edges found in the
// mesh at load time take wear, and living things scatter light beneath their skin.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { shade, TIERS, pomHead, light, layers } from './shade.js';

export function patch(mat, key, fn) {
  mat.onBeforeCompile = (sh, r) => { if (fn) fn(sh, r); };
  mat.customProgramCacheKey = () => 'az|' + key + '|' + shade.tier;
  return mat;
}
export const shared = { uTime: { value: 0 }, uGlow: { value: 2.2 } };
const detail = { tDetail: { value: null } };
export const finish = { on: false };

/** Loads the micro-surfaces (metal, coursed stone, wood, hide, honed stone) into one array texture. */
export const loadDetail = () => layers('detail.webp').then(t => { detail.tDetail.value = t; finish.on = true; }, () => {});

// grain: [layer, repeats per metre, strength, relief depth in metres, scattering rgb, thinness, wear]
const GRAIN = {
  stone: [1, 0.55, 1, 0.035, [0, 0, 0], 0, 1], rock: [4, 1.6, 1.1, 0.02, [0, 0, 0], 0, 1], marble: [4, 0.8, 0.5, 0, [0.45, 0.4, 0.35], 0, 0.6],
  wood: [2, 1.2, 0.8, 0.006, [0, 0, 0], 0, 1], hide: [3, 2.2, 0.8, 0.008, [1, 0.45, 0.3], 0.5, 0.3], fine: [4, 3, 0.35, 0, [0, 0, 0], 0, 0.8],
  leaf: [3, 1.5, 0.6, 0, [0.7, 0.9, 0.3], 0.9, 0], cloth: [3, 4, 0.4, 0, [0.6, 0.5, 0.45], 0.5, 0], crowd: [3, 3, 0.3, 0, [0.6, 0.4, 0.3], 0, 0],
  gem: [4, 3, 0.15, 0, [0.8, 0.8, 0.9], 1, 0],
};
const OF = { stone: 'pillar arch broken', rock: 'rubble rampart embers shard pebbles crag ruin', marble: 'column crux planter rail statue corbel finial obelisk',
  wood: 'stool lectern bench table chair throne cinderbud barrel chest beam', leaf: 'grove grove2 reeds flowers tree bush tuft grass lily shrooms',
  cloth: 'banner cushion sack rope standard', crowd: 'spectator stander', gem: 'crystal spires' };
const GRAIN_OF = {}; for (const g in OF) for (const n of OF[g].split(' ')) GRAIN_OF[n] = g;
const grainOf = n => GRAIN_OF[n.replace('_lo', '')] || 'fine';

const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lib = new Map();

export async function loadModels(file) {
  const pk = await pack(file), { pos, nrm, col, srf, idx } = pk.v;
  for (const [name, m] of Object.entries(pk.models)) {
    const [v0, nv] = m.v, [i0, ni] = m.i;
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 4), X = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) { P[i * 3 + k] = m.lo[k] + (pos[(v0 + i) * 3 + k] / 65535) * (m.hi[k] - m.lo[k]); N[i * 3 + k] = nrm[(v0 + i) * 3 + k] / 127; C[i * 4 + k] = lin[col[(v0 + i) * 4 + k]]; }
      C[i * 4 + 3] = col[(v0 + i) * 4 + 3] / 255;
      for (let k = 0; k < 4; k++) X[i * 4 + k] = srf[(v0 + i) * 4 + k] / 255;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(C, 4)); g.setAttribute('aSrf', new THREE.BufferAttribute(X, 4));
    g.setIndex(new THREE.BufferAttribute(idx.slice(i0, i0 + ni), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    lib.set(name, { name, geo: g, h: m.hi[1], marks: m.k || {} });
  }
}
export const has = n => lib.has(n);
export const info = n => lib.get(n);

/**
 * Unrolls a mesh and gives every corner the distance to the nearest convex creases of
 * its facet (aEdge.xyz) and the curvature of smooth regions (aEdge.w, 1/metre).
 */
const BIG = 9;
function creased(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, nv = P.length / 3, nt = I.length / 3;
  g.computeBoundingBox(); const size = g.boundingBox.getSize(new THREE.Vector3()).length(), q = 4000 / size;
  const weld = new Int32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) { const k = `${Math.round(P[i * 3] * q)},${Math.round(P[i * 3 + 1] * q)},${Math.round(P[i * 3 + 2] * q)}`; let w = seen.get(k); if (w === undefined) seen.set(k, w = i); weld[i] = w; }
  const FN = new Float32Array(nt * 3), FC = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    if (x * N[a] + y * N[a + 1] + z * N[a + 2] < 0) { x = -x; y = -y; z = -z; }
    FN[t * 3] = x / l; FN[t * 3 + 1] = y / l; FN[t * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) FC[t * 3 + k] = (P[a + k] + P[b + k] + P[c + k]) / 3;
  }
  // adjacency across welded edges: kind 1 flat, 2 convex crease, 3 smooth
  const nb = new Int32Array(nt * 3).fill(-1), kind = new Uint8Array(nt * 3), open = new Map();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = weld[I[t * 3 + e]], b = weld[I[t * 3 + (e + 1) % 3]], k = a < b ? a * nv + b : b * nv + a, o = open.get(k);
    if (o === undefined) { open.set(k, t * 3 + e); continue; }
    open.delete(k); const u = (o / 3) | 0; nb[t * 3 + e] = u; nb[o] = t;
    const d = FN[t * 3] * FN[u * 3] + FN[t * 3 + 1] * FN[u * 3 + 1] + FN[t * 3 + 2] * FN[u * 3 + 2];
    let kd = 0;
    if (d > 0.995) kd = 1;
    else if (I[t * 3 + e] === I[o] || I[t * 3 + e] === I[u * 3 + ((o % 3) + 1) % 3]) kd = 3;
    else if ((FC[u * 3] - FC[t * 3]) * FN[t * 3] + (FC[u * 3 + 1] - FC[t * 3 + 1]) * FN[t * 3 + 1] + (FC[u * 3 + 2] - FC[t * 3 + 2]) * FN[t * 3 + 2] < 0) kd = 2;
    kind[t * 3 + e] = kind[o] = kd;
  }
  // curvature of smooth regions
  const K = new Float32Array(nv), KC = new Float32Array(nv);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = I[t * 3 + e], b = I[t * 3 + (e + 1) % 3];
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1e-10) continue;
    const c = ((N[b * 3] - N[a * 3]) * dx + (N[b * 3 + 1] - N[a * 3 + 1]) * dy + (N[b * 3 + 2] - N[a * 3 + 2]) * dz) / l2;
    K[a] += c; KC[a]++; K[b] += c; KC[b]++;
  }
  const out = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(g.attributes)) {
    const w = at.itemSize, src = at.array, dst = new Float32Array(nt * 3 * w);
    for (let i = 0; i < nt * 3; i++) for (let k = 0; k < w; k++) dst[i * w + k] = src[I[i] * w + k];
    out.setAttribute(name, new THREE.BufferAttribute(dst, w));
  }
  const E = new Float32Array(nt * 12).fill(BIG), reach = Math.max(0.02, size * 0.04), mark = new Int32Array(nt).fill(-1);
  for (let t = 0; t < nt; t++) {
    // gather creases bounding this facet, nearest first
    const lines = [], stack = [t]; mark[t] = t; let visits = 0;
    while (stack.length && visits++ < 24) {
      const u = stack.pop();
      for (let e = 0; e < 3; e++) {
        const kd = kind[u * 3 + e];
        if (kd === 1) { const v = nb[u * 3 + e]; if (mark[v] !== t) { mark[v] = t; stack.push(v); } continue; }
        if (kd !== 2) continue;
        const a = I[u * 3 + e] * 3, b = I[u * 3 + (e + 1) % 3] * 3;
        const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], nx = FN[t * 3], ny = FN[t * 3 + 1], nz = FN[t * 3 + 2];
        let ix = ny * ez - nz * ey, iy = nz * ex - nx * ez, iz = nx * ey - ny * ex; const l = Math.hypot(ix, iy, iz); if (l < 1e-9) continue;
        ix /= l; iy /= l; iz /= l;
        if ((FC[u * 3] - P[a]) * ix + (FC[u * 3 + 1] - P[a + 1]) * iy + (FC[u * 3 + 2] - P[a + 2]) * iz < 0) { ix = -ix; iy = -iy; iz = -iz; }
        const off = ix * P[a] + iy * P[a + 1] + iz * P[a + 2];
        let near = 1e9; for (let c = 0; c < 3; c++) { const p = I[t * 3 + c] * 3; near = Math.min(near, ix * P[p] + iy * P[p + 1] + iz * P[p + 2] - off); }
        if (near > reach || near < -reach) continue;
        if (lines.some(L => L[0] * ix + L[1] * iy + L[2] * iz > 0.98 && Math.abs(L[3] - off) < reach * 0.2)) continue;
        lines.push([ix, iy, iz, off, u === t ? -1 : near]);
      }
    }
    lines.sort((a, b) => a[4] - b[4]);
    for (let c = 0; c < 3; c++) {
      const v = I[t * 3 + c], p = v * 3, o = (t * 3 + c) * 4;
      for (let k = 0; k < 3 && k < lines.length; k++) { const L = lines[k]; E[o + k] = Math.min(BIG, L[0] * P[p] + L[1] * P[p + 1] + L[2] * P[p + 2] - L[3]); }
      E[o + 3] = KC[v] ? Math.max(-50, Math.min(50, K[v] / KC[v])) : 0;
    }
  }
  out.setAttribute('aEdge', new THREE.BufferAttribute(E, 4));
  out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox;
  return out;
}
const NOCREASE = new Set(['crowd', 'leaf', 'cloth']);
function geoFor(md) {
  if (!shade.tier || NOCREASE.has(grainOf(md.name))) return md.geo;
  return (md.edged ||= creased(md.geo));
}

/**
 * o.tint: owner colour. o.sway: wind in the upper vertices. o.breathe: organic pulse.
 * Instanced meshes take their tint from instanceColor. o.broken: draw a mesh cut by
 * fracture(), each chunk moved by uChunkQ (turn) and uChunkT (place and size).
 */
export const CHUNKS = 16;
const CHUNK_HEAD = `attribute vec2 aChunk; uniform vec4 uChunkQ[${CHUNKS}]; uniform vec4 uChunkT[${CHUNKS}]; uniform vec3 uChunkC[${CHUNKS}];
vec3 azTurn(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#define AZ_CHUNK int(aChunk.x + .5)
`;
const CHUNK_MOVE = 'transformed = azTurn(uChunkQ[AZ_CHUNK], (position - uChunkC[AZ_CHUNK]) * uChunkT[AZ_CHUNK].w) + uChunkT[AZ_CHUNK].xyz;';
/** Shadow pass to match a broken surface. */
export function brokenDepth(mat) {
  const u = mat.userData.u;
  return patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'brokenDepth', sh => {
    Object.assign(sh.uniforms, { uChunkQ: u.uChunkQ, uChunkT: u.uChunkT, uChunkC: u.uChunkC });
    sh.vertexShader = CHUNK_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + CHUNK_MOVE);
  });
}
export function surface(o = {}) {
  const sway = o.sway || 0, breathe = o.breathe || 0, grain = o.grain || (breathe ? 'hide' : 'fine'), [layer, rep, amt, depth, sss, thin, wear] = GRAIN[grain];
  const det = finish.on && !o.plain, edged = !!o.edged, rim = o.rim ?? (o.coat ? 1 : 0.35);
  const m = shade.rich && o.coat ? new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.18, ...(o.params || {}) })
    : new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, ...(o.params || {}) });
  const u = m.userData.u = { uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uFlash: { value: new THREE.Color(0, 0, 0) }, uDim: { value: 1 }, uFade: { value: 1 }, uEmit: { value: o.emit ?? 1 }, uMelt: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const f = v => v.toFixed(4), organic = sss[0] > 0, broken = !!o.broken;
  if (broken) Object.assign(u, { uChunkQ: { value: new Float32Array(CHUNKS * 4) }, uChunkT: { value: new Float32Array(CHUNKS * 4) }, uChunkC: { value: new Float32Array(CHUNKS * 3) }, uHeat: { value: new THREE.Color(0, 0, 0) } });
  return patch(m, `srf${broken ? 'B' : ''}${sway}|${breathe}|${o.fade ? 1 : 0}|${det ? grain : ''}|${edged}|${rim}|${o.coat ? 1 : 0}`, sh => {
    const t = TIERS[shade.tier], relief = det && edged && t?.props && depth > 0, worn = det && edged && wear > 0;
    Object.assign(sh.uniforms, u, shared, det ? detail : {});
    sh.vertexShader = 'attribute vec4 aCol; attribute vec4 aSrf; varying vec4 vCol; varying vec4 vSrf; varying vec3 vTint; varying vec3 vObj; varying vec3 vObjN; varying vec3 vObjV; uniform vec3 uTint; uniform float uTime;\n'
      + (edged ? 'attribute vec4 aEdge; varying vec4 vEdge;\n' : '') + (broken ? CHUNK_HEAD + 'varying float vCut;\n' : '') + sh.vertexShader
      .replace('#include <beginnormal_vertex>', broken ? '#include <beginnormal_vertex>\nobjectNormal = azTurn(uChunkQ[AZ_CHUNK], objectNormal);' : '#include <beginnormal_vertex>')
      .replace('#include <color_vertex>', '')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vSrf = aSrf; vTint = uTint; vObj = position; vObjN = normal; ${edged ? 'vEdge = aEdge;' : ''}${broken ? CHUNK_MOVE + ' vCut = aChunk.y;' : ''}
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        ${sway ? `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x * .7 + ip.z * .9; float k = max(position.y, 0.) * ${sway.toFixed(4)};
          transformed.x += sin(uTime * 1.3 + ph) * k; transformed.z += cos(uTime * 1.1 + ph * 1.3) * k * .7; }` : ''}
        ${breathe ? `{ float k = smoothstep(.1, .5, position.y) * ${breathe.toFixed(4)}; vec3 wp = modelMatrix[3].xyz;
          float b = sin(uTime * 2.1 + wp.x + wp.z * 1.7 + position.y * 3.);
          transformed.xz *= 1. + b * k; transformed.y += b * k * .5; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { mat3 mm = mat3(modelViewMatrix);
          #ifdef USE_INSTANCING
            mm = mm * mat3(instanceMatrix);
          #endif
          vObjV = (transpose(mm) * -mvPosition.xyz) / vec3(dot(mm[0], mm[0]), dot(mm[1], mm[1]), dot(mm[2], mm[2])); }`);
    const head = `varying vec4 vCol; varying vec4 vSrf; varying vec3 vTint; varying vec3 vObj; varying vec3 vObjN; varying vec3 vObjV; uniform vec3 uFlash; uniform float uDim, uFade, uGlow, uEmit;
      ${o.fade ? 'uniform vec4 uMelt; float azH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float azN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(azH(i), azH(i + vec3(1,0,0)), f.x), mix(azH(i + vec3(0,1,0)), azH(i + vec3(1,1,0)), f.x), f.y), mix(mix(azH(i + vec3(0,0,1)), azH(i + vec3(1,0,1)), f.x), mix(azH(i + vec3(0,1,1)), azH(i + vec3(1,1,1)), f.x), f.y), f.z); }' : ''}
      ${edged ? 'varying vec4 vEdge;' : ''}${broken ? 'varying float vCut; uniform vec3 uHeat;' : ''}
      ${det ? 'uniform highp sampler2DArray tDetail;' : ''}
      ${relief ? pomHead(t) + 'float gL, gLod; float relief(vec2 p){ return textureLod(tDetail, vec3(p, gL), gLod).r; }' : ''}`;
    light(sh, { head, scatter: organic && shade.tier > 0, rim });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', `
        ${o.fade ? `if (uFade < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > uFade) discard;
        float melt = 0.;
        if (uMelt.w > 0.) { // eaten away from the top down, with a glowing rim
          float n = azN(vObj * 9.) * .65 + azN(vObj * 23.) * .35, h = clamp(vObj.y / 1.3, 0., 1.);
          float m = n * .6 + (1. - h) * .4 - (uMelt.w * 1.15 - .08);
          if (m < 0.) discard; melt = 1. - smoothstep(0., .07, m);
        }` : ''}
        vec3 base = mix(vCol.rgb, vCol.rgb * vTint, vSrf.z);
        ${broken ? 'if (!gl_FrontFacing) base *= .3;' : ''}
        float occ = mix(.35, 1., vCol.a);
        vec3 micro = vec3(0.); float microH = 0., rgh = vSrf.x, met = vSrf.y;
        ${det ? `{ bool metal = vSrf.y > .5; float L = metal ? 0. : ${layer.toFixed(1)}; float k = (metal ? .22 : ${amt.toFixed(2)}) * (1. - vSrf.w);
          float R = metal ? 4. : ${rep.toFixed(2)};
          vec3 on = normalize(vObjN), an = abs(on); vec3 q = vObj * R; vec3 w = pow(an, vec3(4.)); w /= w.x + w.y + w.z;
          vec3 gx = dFdx(q), gy = dFdy(q);
          // dominant projection, used for relief and wear
          vec3 ax = an.x > an.y && an.x > an.z ? vec3(0., 0., 1.) : vec3(1., 0., 0.), ay = an.y > an.x && an.y > an.z ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
          vec2 p2 = vec2(dot(q, ax), dot(q, ay));
          ${relief ? `if (!metal && vSrf.w < .1) {
            gL = L + 5.; gLod = max(0., .5 * log2(max(max(dot(gx, gx), dot(gy, gy)), 1e-12) * 65536.) - .5);
            float D = ${f(depth)}, fade = pomFade(D, length(vViewPosition));
            if (fade > .01) {
              D *= fade; vec3 V = normalize(vObjV); float vz = max(dot(V, on), .2);
              vec3 lat = -(V - on * dot(V, on)) / vz; vec2 dir = vec2(dot(lat, ax), dot(lat, ay)) * R * D;
              float n = min(pomSteps(vz, fade), 14.), z0 = 0., z1 = 0., g0 = 1. - relief(p2), g1 = g0;
              for (int i = 1; i <= 14; i++) { if (float(i) > n) break; z1 = float(i) / n; g1 = 1. - relief(p2 + dir * z1) - z1; if (g1 <= 0.) break; z0 = z1; g0 = g1; }
              z1 = mix(z0, z1, clamp(g0 / max(g0 - g1, 1e-5), 0., 1.));
              // silhouette: near grazing creases and curves the low parts of the relief fall away
              float facing = dot(V, on), ed = min(vEdge.x, min(vEdge.y, vEdge.z));
              float bite = (1. - relief(p2)) * D * fade;
              if (facing < .45 && (ed < bite * 1.2 * (1.-smoothstep(.15,.45,facing)) || (vEdge.w > .5 && facing * facing < 2. * vEdge.w * bite))) discard;
              p2 += dir * z1; q += (ax * dir.x + ay * dir.y) * z1;
              occ *= 1. - z1 * .4 * fade; w = an.x > an.y && an.x > an.z ? vec3(1., 0., 0.) : an.y > an.z ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
            }
          }` : ''}
          vec3 a = textureGrad(tDetail, vec3(q.zy, L), gx.zy, gy.zy).xyz - .5, b = textureGrad(tDetail, vec3(q.xz, L), gx.xz, gy.xz).xyz - .5, c = textureGrad(tDetail, vec3(q.xy, L), gx.xy, gy.xy).xyz - .5;
          micro = -(vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z);
          microH = (a.z * w.x + b.z * w.y + c.z * w.z) * k; micro *= k * 1.6;
          base *= 1. - microH * .5; rgh += microH * .45;
          ${shade.tier ? `// imperfections and weathering
          vec3 wa = wearA(p2 * .23 + vObj.y * .05); float gloss = 1. - smoothstep(.3, .75, rgh), live = 1. - vSrf.w;
          rgh += ((wa.g - .5) * .2 + wa.b * .2) * gloss * live;
          ${organic && grain !== 'marble' ? '' : `float age = uAge.x * ${o.coat ? '.35' : '1.'} * live;
          float grime = clamp((1. - vCol.a) * 1.6 + (1. - smoothstep(0., ${o.coat ? '.25' : '1.2'}, vObj.y)) * .5, 0., 1.) * (.5 + wa.r) * age;
          base *= mix(vec3(1.), uGrime, clamp(grime, 0., 1.) * .6); rgh = mix(rgh, .9, clamp(grime, 0., 1.) * .4);`}` : ''}
          ${worn ? `{ // edge wear along convex creases and tight curves
            float ed = max(min(vEdge.x, min(vEdge.y, vEdge.z)), 0.), chip = wearB(p2 * .8).g;
            float W = ${o.coat ? '.012' : '.05'};
            float e = max(1. - smoothstep(0., W * (.4 + 1.4 * chip), ed), smoothstep(${o.coat ? '25., 60.' : '8., 30.'}, vEdge.w) * .6);
            e = clamp(e * smoothstep(.25, .7, chip + e * .3) * ${f(wear)} * (.4 + uAge.y * .6) * (1. - vSrf.w), 0., 1.);
            if (metal) { base = mix(base, min(base * 1.5 + .08, vec3(1.)), e * .7); rgh = mix(rgh, .22, e * .7); }
            else { base = mix(base, base * 1.5 + .05, e * .65); rgh = mix(rgh, .7, e * .5); }
          }` : ''}
        }` : ''}
        ${organic ? `azScatter = vec3(${sss.map(f).join(', ')}) * (1. - vSrf.y) * (1. - vSrf.w); azThin = ${f(thin)};` : ''}
        diffuseColor.rgb = base * mix(1., occ, .4) * uDim;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rgh, .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met;')
      .replace('#include <normal_fragment_maps>', det ? `#include <normal_fragment_maps>
        { // carry the object-space tilt into view space through the screen derivatives
          vec3 on = normalize(vObjN), g = micro - on * dot(micro, on);
          vec3 dx = dFdx(vObj), dy = dFdy(vObj), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 t = px * (dot(g, dx) / max(dot(dx, dx), 1e-12)) + py * (dot(g, dy) / max(dot(dy, dy), 1e-12));
          normal = normalize(normal + (t - normal * dot(t, normal))); }` : '#include <normal_fragment_maps>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1. - vSrf.y) * (1.-smoothstep(.3,.6,vSrf.x));\n#endif')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = base * vSrf.w * uGlow * uEmit + uFlash * (base * 1.6 + .22);' + (broken ? ' if (vCut > .5) totalEmissiveRadiance += uHeat * (.2 + (vCut - 1.) * 1.3); else if (!gl_FrontFacing) totalEmissiveRadiance += uHeat * .5;' : '') + (o.fade ? ' totalEmissiveRadiance += uMelt.rgb * melt * melt;' : ''))
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ;');
  });
}

export function mesh(name, o = {}) {
  const md = lib.get(name); if (!md) throw new Error('No model ' + name);
  const geo = o.mat ? shapeFor(name, o.mat) : geoFor(md);
  const me = new THREE.Mesh(geo, o.mat || surface({ grain: o.breathe ? 'hide' : grainOf(name), edged: geo !== md.geo, ...o }));
  me.castShadow = o.shadow !== false; me.receiveShadow = true; me.userData.h = md.h;
  return me;
}
/** The geometry of a model to go with a material from `skin`. */
export const shapeFor = (name, mat) => { const md = lib.get(name); return mat.userData.edged ? (md.edged ||= creased(md.geo)) : md.geo; };

/** A material for one named model, to be shared or animated by the caller. */
export function skin(name, o = {}) {
  const md = lib.get(name), edged = geoFor(md) !== md.geo;
  const m = surface({ grain: o.breathe ? 'hide' : grainOf(name), ...o, edged }); m.userData.edged = edged; return m;
}

/** Many copies of one model. list: [{x,y,z,ry,s,tint}] */
export function instances(name, list, o = {}) {
  const md = lib.get(name), geo = o.mat ? md.geo : geoFor(md);
  const im = new THREE.InstancedMesh(geo, o.mat || surface({ grain: grainOf(name), edged: geo !== md.geo, ...o }), Math.max(1, list.length));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  list.forEach((it, i) => {
    q.setFromAxisAngle(up, it.ry || 0); const k = it.s ?? 1;
    if (Array.isArray(k)) s.set(...k); else s.setScalar(k);
    im.setMatrixAt(i, M.compose(p.set(it.x, it.y || 0, it.z), q, s));
    im.setColorAt(i, c.set(it.tint ?? 0xffffff));
  });
  im.count = list.length; im.castShadow = !!o.shadow; im.receiveShadow = true;
  im.computeBoundingSphere();
  return im;
}
