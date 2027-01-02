// Blender-built props: one pack, one shared PBR material with scanned close-up detail, worn edges, seams and grime.
import * as THREE from './three.js';
import { fetchBin, loadTex, loadPixels, shared, extra } from './model.js';
import { patch, FINITE_GLSL } from './atmos.js';
import { LIGHTS, LQ, LIGHT_GLSL, BRDF, LIGHT_PARS, withLights, lightKey, onLightChange } from './light.js';

export const PROPS = {};
const srgb = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
let baseMat = null, noiseTex = null;
onLightChange(() => { baseMat?.dispose(); baseMat = null; });
export const noiseMap = () => noiseTex;
/** Shared surface maps: tWear holds scratches, smudges and chipping; uAge is how weathered the current set is. */
export const SURF = { tWear: { value: null }, tDetail: { value: null }, uAge: { value: 0.6 }, uGround: { value: 0 }, uScroll: { value: 0 } };

/** detail.webp holds one row per surface class; it becomes two array layers per class. */
function detailArray({ w, h, data }) {
  const n = w / 2, rows = h / n, L = n * n * 4, out = new Uint8Array(L * rows * 2);
  for (let r = 0; r < rows; r++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = ((r * n + y) * w + x) * 4, b = a + n * 4, o = r * L + (y * n + x) * 4;
    out[o] = data[a]; out[o + 1] = 255 - data[a + 1]; out[o + 2] = data[b]; out[o + 3] = data[a + 2]; // normal x, normal y (down the image), tone, height
    out[o + rows * L] = data[b + 1]; out[o + rows * L + 1] = data[b + 2]; out[o + rows * L + 2] = 128; out[o + rows * L + 3] = 255; // roughness, cavity
  }
  const t = new THREE.DataArrayTexture(out, n, n, rows * 2);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export async function loadProps(noise) {
  noiseTex = noise;
  const [buf, det, wear] = await Promise.all([fetchBin('props.bin'), loadPixels('detail.webp'), loadTex('wear.webp', false, true)]);
  SURF.tDetail.value = detailArray(det); SURF.tWear.value = wear;
  const hl = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const o = 4 + hl;
  for (const [name, M] of Object.entries(head.models)) {
    const ent = PROPS[name] = { name, parts: {}, marks: M.marks, box: new THREE.Box3() };
    for (const [pn, P] of Object.entries(M.parts)) {
      const n = P.nv, q = new Uint16Array(buf, o + P.p, n * 3), nr = new Int8Array(buf, o + P.n, n * 3), c = new Uint8Array(buf, o + P.c, n * 4);
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P.lo[k] + q[k * n + i] / 65535 * P.ext[k]; col[i * 4 + k] = srgb[c[i * 4 + k]]; }
        col[i * 4 + 3] = c[i * 4 + 3] / 255;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nr, 3, true));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
      g.setAttribute('aSrf', new THREE.BufferAttribute(new Uint8Array(buf, o + P.s, n * 4), 4, true));
      g.setAttribute('aEdge', new THREE.BufferAttribute(new Uint8Array(buf, o + P.e, n * 4), 4, false));
      g.setIndex(new THREE.BufferAttribute(P.big ? new Uint32Array(buf, o + P.i, P.ni) : new Uint16Array(buf, o + P.i, P.ni), 1));
      g.computeBoundingBox(); g.computeBoundingSphere();
      ent.parts[pn] = { g, pivot: new THREE.Vector3(...P.pivot) };
      ent.box.union(g.boundingBox.clone().translate(ent.parts[pn].pivot));
    }
  }
  return PROPS;
}

// Per surface class: plain, wood, stone, metal, cloth, leather, rust, bark.
// A: tiles per metre, normal strength, tone strength, edge wear.  B: roughness swing, scratches, seam pitch (0 none), relief depth in metres.
const CLASSES = [
  [[1.6, 0.3, 0.2, 0.65], [0.2, 0.8, 0.9, 0]],
  [[1.5, 0.8, 1.1, 0.8], [0.3, 0.6, 0.16, 0.004]],
  [[1.3, 0.9, 0.6, 0.8], [0.3, 0.0, 0.45, 0.01]],
  [[1.8, 0.45, 0.6, 1.0], [0.5, 1.0, 0.8, 0]],
  [[3.2, 0.7, 0.7, 0.25], [0.15, 0.0, 0, 0]],
  [[2.6, 0.7, 0.6, 0.6], [0.35, 0.3, 0, 0]],
  [[1.3, 0.9, 1.3, 0.9], [0.4, 0.3, 0.8, 0.004]],
  [[1.4, 1.2, 1.0, 0.3], [0.2, 0.0, 0, 0.012]],
];
const glslArr = i => `const vec4 C${'AB'[i]}[8] = vec4[8](${CLASSES.map(c => `vec4(${c[i].map(v => v.toFixed(3)).join(',')})`).join(',')});`;

const PROP_VS = `attribute vec4 aCol, aSrf, aEdge; varying vec4 vCol, vSrf, vEdge; varying vec3 vObj, vON, vW, vAx, vAy; flat varying vec2 vCls;
float qsize(float q) { return 0.01 * pow(2000.0, (q - 1.0) / 254.0); }`;
const PROP_VMAIN = `
vCol = aCol; vObj = position; vON = normal; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vAx = normalize(mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0)); vAy = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0));
float code = floor(aSrf.a * 255.0 + 0.5), cls = floor(code / 16.0), bits = code - cls * 16.0;
vSrf = vec4(aSrf.rgb, step(7.5, bits));
float sc = length(modelMatrix[0].xyz), mode = 0.0; // 0 none, 1 strip, 2 whole rectangle, 3 round cap, 4 bevel
vEdge = vec4(25.0, 25.0, 50.0, 50.0);
if (aEdge.z > 0.5) {
  if (aEdge.w > 0.5) {
    vec2 S = vec2(qsize(aEdge.z), qsize(aEdge.w)); vEdge = vec4(aEdge.xy / 255.0 * S, S) * sc; mode = 1.0 + mod(bits, 2.0);
    vec4 open = vec4(step(19.0, S), step(19.0, S)); vEdge = mix(vEdge, vec4(25.0, 25.0, 50.0, 50.0), open);
  } else { float R = qsize(aEdge.z) * sc; vEdge = vec4((aEdge.xy / 127.5 - 1.0) * R, R, R); mode = 3.0; }
} else if (aEdge.w > 254.0) mode = 4.0;
vCls = vec2(cls, mode);`;

const PROP_PARS = `
varying vec4 vCol, vSrf, vEdge; varying vec3 vObj, vON, vW, vAx, vAy; flat varying vec2 vCls;
uniform vec3 uTint, uKey; uniform float uGlow, uAge, uGround; uniform vec4 uFlash; uniform sampler2D tNoise, tWear; uniform highp sampler2DArray tDetail;
${FINITE_GLSL}
${glslArr(0)}
${glslArr(1)}
float pRough, pMetal, pCav = 1.0; vec3 pN;
float h11(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

const propMain = tier => `
int cls = int(vCls.x + 0.5); float mode = vCls.y;
vec3 base = vCol.rgb * mix(vec3(1.0), uTint, vSrf.a);
vec3 on = normalize(vON), an = abs(on);
mat3 toV = mat3(vAx, vAy, cross(vAx, vAy));
vec3 N0 = normalize(vNormal), P0 = -vViewPosition;
vec3 dpx = dFdx(P0), dpy = dFdy(P0), dox = dFdx(vObj), doy = dFdy(vObj);
vec2 dex = dFdx(vEdge.xy), dey = dFdy(vEdge.xy);
float px = max(length(dpx), length(dpy)); // metres per pixel
// the plane this fragment mostly faces
vec3 T = an.x > an.y && an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), B = an.y > an.x && an.y > an.z ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
vec2 uv = vec2(dot(vObj, T), dot(vObj, B)), gx = vec2(dot(dox, T), dot(dox, B)), gy = vec2(dot(doy, T), dot(doy, B));
vec3 nz = texture2D(tNoise, uv * 0.9).rgb;
vec3 wr = texture2D(tWear, uv * 1.3 + 0.37).rgb;
float live = 1.0 - vSrf.b;
pRough = vSrf.r; pMetal = vSrf.g * 0.85;
vec3 alb = base * (1.0 + (nz.r - 0.5) * 0.25 * live);

// where this point lies on its face, and which way the face's axes run
vec3 r1 = cross(dpy, N0), r2 = cross(N0, dpx); float det = dot(dpx, r1); det = abs(det) < 1e-14 ? 1e-14 : det;
vec3 gs = (r1 * dex.x + r2 * dey.x) / det, gt = (r1 * dex.y + r2 * dey.y) / det;
gs *= inversesqrt(max(dot(gs, gs), 1.0)); gt *= inversesqrt(max(dot(gt, gt), 1.0));
vec2 fp = vEdge.xy, fs = vEdge.zw;
bool rect = mode > 0.5 && mode < 2.5;
float edge = 9.0; vec2 out2 = vec2(0.0);
if (rect) {
  vec2 e2 = min(fp, fs - fp); edge = min(e2.x, e2.y);
  out2 = e2.x < e2.y ? vec2(fp.x < fs.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, fp.y < fs.y * 0.5 ? -1.0 : 1.0);
} else if (mode > 2.5 && mode < 3.5) { float l = length(fp); edge = fs.x - l; out2 = fp / max(l, 1e-4); }
else if (mode > 3.5) edge = 0.012; // bevel strips wear in patches, not end to end
edge = max(edge, 0.0);
vec3 tilt = vec3(0.0);

if (cls < 8) {
  vec4 A = CA[cls], Bc = CB[cls];
  vec2 duv = uv, dgx = gx, dgy = gy; vec3 dT = toV * T, dB = toV * B;
  if (cls == 1 && mode > 1.5 && mode < 2.5) { // grain runs along the longer side of a board
    bool sw = fs.x > fs.y; vec2 o = floor(fs * 20.0) * 0.37;
    duv = (sw ? fp.yx : fp) + o; dgx = sw ? dex.yx : dex; dgy = sw ? dey.yx : dey; dT = sw ? gt : gs; dB = sw ? gs : gt;
  }
  duv *= A.x; dgx *= A.x; dgy *= A.x;
  ${tier >= 3 ? `if (Bc.w > 0.0) { // a little depth in the grain up close
    vec3 V = normalize(vViewPosition); float near = 1.0 - smoothstep(3.0, 7.0, length(vViewPosition));
    vec2 sh = vec2(dot(V, dT), dot(V, dB)) / max(dot(V, N0), 0.35) * Bc.w * A.x * near;
    float hh = textureGrad(tDetail, vec3(duv, float(cls)), dgx, dgy).a; duv -= sh * (1.0 - hh) * 0.7;
    hh = textureGrad(tDetail, vec3(duv, float(cls)), dgx, dgy).a; duv -= sh * (0.6 - hh) * 0.4;
  }` : ''}
  vec4 D = textureGrad(tDetail, vec3(duv, float(cls)), dgx, dgy);
  ${tier >= 2 ? 'vec2 D2 = textureGrad(tDetail, vec3(duv, float(cls + 8)), dgx, dgy).rg;' : 'vec2 D2 = vec2(D.b, 0.8 + 0.2 * D.a);'}
  float k = A.y * (cls == 0 || cls == 3 ? 0.5 + vSrf.r : 1.0);
  vec2 dn = (D.rg * 2.0 - 1.0) * k;
  tilt += dT * dn.x + dB * dn.y;
  alb *= max(0.2, 1.0 + (D.b - 0.5) * A.z * 1.6);
  pRough += (D2.x - 0.5) * Bc.x;
  pCav = mix(1.0, D2.y, 0.6 * min(1.0, A.y + 0.2));

  // imperfections: smudges dull the gloss and scratches catch the light
  float hard = Bc.y * (1.0 - smoothstep(0.6, 0.95, vSrf.r));
  pRough += (wr.g - 0.5) * 0.35 * (0.4 + Bc.y) + wr.r * 0.25 * hard;
  alb *= 1.0 + wr.r * 0.35 * hard * (0.5 + uAge);

  // seams between boards, blocks and panels
  if (${tier > 1 ? '' : 'false && '}mode > 1.5 && mode < 2.5 && Bc.z > 0.0 && min(fs.x, fs.y) > (cls == 1 ? 0.3 : cls == 2 ? 0.7 : 0.55)) {
    vec2 pitch = cls == 1 ? (fs.x > fs.y ? vec2(99.0, Bc.z) : vec2(Bc.z, 99.0)) : cls == 2 ? vec2(Bc.z * 1.6, Bc.z) : vec2(Bc.z);
    vec2 cnt = max(vec2(1.0), floor(fs / pitch + 0.5)), cell = fs / cnt, q = fp / cell;
    if (cls == 2) { q += (vec2(nz.r, nz.g) - 0.5) * 0.12; q.x += 0.5 * mod(floor(q.y), 2.0) + h11(vec2(floor(q.y), 3.0)) * 0.3; }
    vec2 id = floor(q), f = (q - id) * cell, sd = min(f, cell - f);
    vec2 inner = step(vec2(0.75) * cell, min(fp, fs - fp)); // the outer border is no seam
    if (cls == 2) inner.x = step(0.2 * cell.x, min(fp.x, fs.x - fp.x));
    sd = mix(vec2(9.0), sd, inner);
    float s = min(sd.x, sd.y), wdt = max(cls == 2 ? 0.012 : 0.005, px * 0.75), fade = 1.0 - smoothstep(0.01, 0.04, px);
    float groove = (1.0 - smoothstep(wdt * 0.4, wdt * 1.6, s)) * fade;
    vec2 dir = sd.x < sd.y ? vec2(f.x < cell.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < cell.y * 0.5 ? -1.0 : 1.0);
    tilt += (gs * dir.x + gt * dir.y) * (1.0 - smoothstep(0.0, wdt * 3.0, s)) * fade * 0.7;
    alb *= (1.0 - groove * (cls == 2 ? 0.4 : 0.55)) * (1.0 + (h11(id + floor(fs * 10.0)) - 0.5) * (cls == 1 ? 0.2 : cls == 2 ? 0.14 : 0.06) * fade);
    pCav *= 1.0 - groove * 0.5; pRough += groove * 0.2;
    if (cls == 3 || cls == 6) { // rivets in the corners of each plate
      vec2 rv = min(f, cell - f) - 0.035; float rl = length(rv), rvf = 1.0 - smoothstep(0.004, 0.012, px);
      float head = (1.0 - smoothstep(0.008, 0.012, rl)) * rvf;
      vec2 rd = rv * sign(cell * 0.5 - f) / 0.012;
      tilt += (gs * rd.x + gt * rd.y) * head * 0.9; alb *= 1.0 + head * 0.25 - (1.0 - smoothstep(0.012, 0.018, rl)) * rvf * (1.0 - head) * 0.3;
    }
    edge = min(edge, s * 1.5 + 0.01 + (1.0 - fade));
  }

  // rounded edges catch a highlight even where the mesh is sharp
  float bw = max(0.012, px * 1.5), bev = (1.0 - smoothstep(0.0, bw * 1.5, edge)) * (1.0 - smoothstep(0.02, 0.06, px));
  tilt += (gs * out2.x + gt * out2.y) * bev * 0.8;

  // edge wear: paint chips to bare metal, wood and stone rub pale, metal polishes
  float reach = (0.01 + 0.022 * uAge) * (mode > 3.5 ? 1.0 : clamp(min(fs.x, fs.y) * 4.0, 0.35, 1.2));
  float chip = wr.b + (nz.g - 0.5) * 0.5;
  float prox = 1.0 - smoothstep(0.0, reach, edge);
  float worn = smoothstep(0.42, 0.52, (chip - 0.5) * 1.1 + prox * 0.75) * step(0.001, prox) * A.w * (0.35 + 0.65 * uAge);
  worn *= 1.0 - smoothstep(0.03, 0.1, px) * 0.6;
  if (cls == 0) {
    vec3 under = mix(base * 1.5 + 0.025, vec3(0.2, 0.195, 0.19), 0.35);
    alb = mix(alb, under, worn * 0.7); pMetal = mix(pMetal, 0.7, worn * 0.6); pRough = mix(pRough, 0.4, worn * 0.8);
  } else if (cls == 3 || cls == 6) {
    vec3 bright = cls == 6 ? vec3(0.36, 0.34, 0.33) : min(base * 1.5 + 0.12, vec3(1.0));
    alb = mix(alb, bright, worn * 0.85); pMetal = mix(pMetal, 0.95, worn); pRough = mix(pRough, 0.28, worn * 0.8);
  } else {
    alb = mix(alb, base * 1.45 + vec3(0.05, 0.04, 0.03), worn * 0.7); pRough = mix(pRough, cls == 1 || cls == 5 ? 0.45 : 0.8, worn * 0.6);
  }

  // weathering: grime gathers low down and in crevices, dust settles on top
  float wnY = (N0 * mat3(viewMatrix)).y;
  float low = 1.0 - smoothstep(0.0, 0.4 + nz.b * 0.5, vW.y - uGround);
  float dirt = clamp((low * 0.6 + (1.0 - vCol.a) * 0.8 + (wr.g - 0.5) * 0.8 + (nz.g - 0.5) * 0.6 - 0.1) * uAge, 0.0, 0.8);
  alb = mix(alb, alb * vec3(0.55, 0.48, 0.4) + vec3(0.012, 0.01, 0.008), dirt);
  pRough = mix(pRough, 0.9, dirt * 0.7); pMetal *= 1.0 - dirt * 0.6;
  float dust = smoothstep(0.6, 0.95, wnY) * smoothstep(0.4, 0.75, nz.b * 0.6 + wr.g * 0.5) * uAge * 0.4;
  alb = mix(alb, vec3(0.3, 0.28, 0.25), dust * 0.5); pRough = mix(pRough, 0.95, dust); pMetal *= 1.0 - dust;
  if (cls == 4) { gScatter = vec3(0.35, 0.3, 0.28); gThrough = 0.15; }
} else if (cls == 8) {
  pRough += ((wr.g - 0.5) * 0.3 + wr.r * 0.15) * live * (1.0 - smoothstep(0.5, 0.9, vSrf.r));
} else {
  gScatter = cls == 9 ? vec3(1.0, 0.55, 0.4) : vec3(0.7, 1.0, 0.4); gThrough = cls == 9 ? 0.25 : 0.6;
  alb *= 1.0 + (nz.g - 0.5) * 0.3;
}
pN = normalize(N0 + tilt - N0 * dot(tilt, N0));
diffuseColor.rgb = alb;`;

const PROP_CHEAP = `
vec3 an = abs(vON);
vec2 uv = an.y > 0.6 ? vObj.xz : an.x > an.z ? vObj.zy : vObj.xy;
vec3 nz = texture2D(tNoise, uv * 0.9).rgb;
float grime = (nz.r - 0.5) * 0.3 + (nz.g - 0.5) * 0.18;
diffuseColor.rgb = vCol.rgb * mix(vec3(1.0), uTint, vSrf.a) * (1.0 + grime * (1.0 - vSrf.b));
pRough = vSrf.r + grime * 0.5; pMetal = vSrf.g * 0.85; pN = normalize(normalize(vNormal) + (nz - 0.5) * 0.2 * (0.4 + vSrf.r));
`;

export function propMaterial(tint, glow = 2.2) {
  if (!tint && baseMat) return baseMat;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), tier = LQ.tier;
  const u = m.userData.u = { uTint: { value: new THREE.Color(tint ?? 0xffffff) }, uGlow: { value: glow }, tNoise: { value: noiseTex }, uFlash: { value: new THREE.Vector4() } };
  patch(m, 'prop' + lightKey(), sh => {
    Object.assign(sh.uniforms, u, LIGHTS, SURF, { uKey: shared.uKey });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${PROP_VS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${PROP_VMAIN}`);
    sh.fragmentShader = withLights(sh.fragmentShader, { scatter: tier > 1 }).replace('#include <common>', `#include <common>\n${PROP_PARS}`)
      .replace('#include <map_fragment>', tier ? propMain(tier) : PROP_CHEAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pRough, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(pMetal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = pN;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vCol.rgb * mix(vec3(1.0), uTint, vSrf.a) * vSrf.b * uGlow + uFlash.rgb * uFlash.a;')
      .replace('#include <aomap_fragment>', `float ao = mix(0.25, 1.0, vCol.a) * pCav;
reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.5); reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
reflectedLight.indirectDiffuse += uKey * 0.3 * material.diffuseColor * ao;
reflectedLight.indirectDiffuse += rimLight(nonPerturbedNormal, geometryViewDir, diffuseColor.rgb, 0.3) * ao;
practical(vW, mix(1.0, ao, 0.7));`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);');
  });
  if (!tint) baseMat = m;
  return m;
}

/** A prop instance. Named moving parts are in obj.userData.parts. */
export function makeProp(name, o = {}) {
  const P = PROPS[name] || PROPS.crate;
  const mat = o.mat || (o.tint !== undefined ? propMaterial(o.tint, o.glow) : propMaterial());
  const g = new THREE.Group(); g.userData.parts = {}; g.userData.def = P; g.userData.mat = mat;
  for (const [pn, part] of Object.entries(P.parts)) {
    const mesh = new THREE.Mesh(part.g, mat); mesh.position.copy(part.pivot);
    mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true;
    g.add(mesh); g.userData.parts[pn] = mesh;
  }
  if (o.s) g.scale.setScalar(o.s);
  return g;
}

/** Collects static props and merges them into one draw. */
export class PropBatch {
  constructor() { this.list = []; this.nv = 0; this.ni = 0; }
  add(name, x, y, z, ry = 0, s = 1, tint = null, rx = 0, rz = 0) {
    const P = PROPS[name]; if (!P) return this;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
    const col = tint !== null ? new THREE.Color(tint) : null;
    for (const part of Object.values(P.parts)) {
      this.list.push({ g: part.g, M: M.clone().multiply(new THREE.Matrix4().makeTranslation(part.pivot)), col, x, z, s });
      this.nv += part.g.attributes.position.count; this.ni += part.g.index.count;
    }
    return this;
  }
  remove(test) {
    this.list = this.list.filter(o => { if (!test(o)) return true; this.nv -= o.g.attributes.position.count; this.ni -= o.g.index.count; return false; });
  }
  build() {
    if (!this.nv) return null;
    const pos = new Float32Array(this.nv * 3), nor = new Float32Array(this.nv * 3), col = new Float32Array(this.nv * 4), srf = new Uint8Array(this.nv * 4), edge = new Uint8Array(this.nv * 4), idx = new Uint32Array(this.ni);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let vo = 0, io = 0;
    for (const { g, M, col: t, s } of this.list) {
      const A = g.attributes, n = A.position.count; nm.getNormalMatrix(M);
      col.set(A.aCol.array, vo * 4); srf.set(A.aSrf.array, vo * 4); edge.set(A.aEdge.array, vo * 4);
      const grow = Math.round(Math.log(s) / Math.log(2000) * 254); // face sizes follow the instance scale
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(A.position, i).applyMatrix4(M).toArray(pos, (vo + i) * 3);
        v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize().toArray(nor, (vo + i) * 3);
        const k = (vo + i) * 4;
        if (srf[k + 3] & 8) { const c = t || _white; col[k] *= c.r; col[k + 1] *= c.g; col[k + 2] *= c.b; srf[k + 3] &= ~8; }
        if (grow && edge[k + 2]) for (let j = 2; j < 4; j++) { const e = edge[k + j]; if (e && e < 255) edge[k + j] = Math.max(1, Math.min(254, e + grow)); }
      }
      const I = g.index.array; for (let i = 0; i < I.length; i++) idx[io + i] = I[i] + vo;
      vo += n; io += I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); g.setAttribute('aSrf', new THREE.BufferAttribute(srf, 4, true)); g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4, false));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, propMaterial()); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
}
const _white = new THREE.Color(0.6, 0.6, 0.6);
Object.assign(extra, { u: LIGHTS, glsl: LIGHT_GLSL, brdf: BRDF, pars: LIGHT_PARS, key: lightKey, lit: true });

/** A PBR material for one-off surfaces, lit by the practical lights like everything else.
 *  `pars`, `surf`, `rough`, `metal`, `bump`, `emit` and `post` add GLSL at each stage; `key` names that variant. */
export function pbr(o, { key = '', u = {}, pars = '', vs = '', vmain = '', surf = '', emit = '', rough = '', metal = '', bump = '', post = '', scatter = false } = {}) {
  const m = new THREE.MeshStandardMaterial(o);
  return patch(m, `pbr${key}${lightKey()}`, sh => {
    Object.assign(sh.uniforms, u, LIGHTS);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec2 vUv0;\n${vs}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vUv0 = uv; vec4 wp4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp4 = instanceMatrix * wp4;
#endif
vW = (modelMatrix * wp4).xyz;
${vmain}`);
    let fs = withLights(sh.fragmentShader, { scatter }).replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec2 vUv0; ${FINITE_GLSL}\n${pars}`)
      .replace('#include <aomap_fragment>', post || 'practical(vW, 1.0);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, vec3(0.0));');
    for (const [at, code] of [['map_fragment', surf], ['emissivemap_fragment', emit], ['roughnessmap_fragment', rough], ['metalnessmap_fragment', metal], ['normal_fragment_maps', bump]]) if (code) fs = fs.replace(`#include <${at}>`, `#include <${at}>\n${code}`);
    sh.fragmentShader = fs;
  });
}
/** A lit panel: a screen or backlit sign behind a glossy, faintly smudged face. */
export const panel = (map, k = 1, rough = 0.25, base = 0.15) => pbr({ map, color: new THREE.Color(base, base, base), emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: rough, metalness: 0 },
  { key: 'panel', u: { tWear: SURF.tWear }, pars: 'uniform sampler2D tWear;', rough: '{ vec3 wr = texture2D(tWear, vec2(vW.x + vW.z, vW.y) * 0.8).rgb; roughnessFactor = clamp(roughnessFactor + (wr.g - 0.5) * 0.3 + wr.r * 0.2, 0.08, 1.0); }' });
