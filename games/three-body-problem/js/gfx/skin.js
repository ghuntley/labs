// How people answer light: skin that scatters and has pores, wet eyes whose iris lies behind the cornea,
// hair with two shifted highlights along its strands, and cloth with a soft sheen.
import * as THREE from './three.js';
import { rng } from '../util.js';

// Tileable micro relief. rg: slope of skin (pores and fine creases). b: height of woven cloth. a: cavity of skin.
let micro = null;
export function microTex() {
  if (micro) return micro;
  const N = 256, R = rng(91), H = new Float32Array(N * N), at = (x, y) => ((y + N) % N) * N + ((x + N) % N);
  // a net of shallow creases between cells
  const C = 16, pts = Array.from({ length: C * C }, (_, i) => [((i % C) + R()) / C * N, (Math.floor(i / C) + R()) / C * N]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = Math.floor(x / N * C), cy = Math.floor(y / N * C); let d1 = 1e9, d2 = 1e9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j, p = pts[((gy + C) % C) * C + ((gx + C) % C)];
      const d = Math.hypot(p[0] + (gx - ((gx + C) % C)) / C * N - x, (p[1] + (gy - ((gy + C) % C)) / C * N - y) * 1.3);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    H[y * N + x] = Math.min(1, (d2 - d1) / 5) * 0.5;
  }
  for (let k = 0; k < 420; k++) {
    const px = R() * N, py = R() * N, r = 1.2 + R() * 1.8, a = 0.5 + R() * 0.6;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const x = Math.round(px) + i, y = Math.round(py) + j; H[at(x, y)] -= a * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (r * r)); }
  }
  const D = new Uint8Array(N * N * 4), fuzz = Array.from({ length: N * N }, () => R());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4, gx = H[at(x + 1, y)] - H[at(x - 1, y)], gy = H[at(x, y + 1)] - H[at(x, y - 1)];
    const u = x / 8, v = y / 8, over = (Math.floor(u) + Math.floor(v)) % 2, w = Math.sin((over ? u % 1 : v % 1) * Math.PI) * (0.75 + 0.25 * Math.sin((over ? v % 1 : u % 1) * Math.PI));
    D[o] = Math.max(0, Math.min(255, 128 + gx * 300)); D[o + 1] = Math.max(0, Math.min(255, 128 + gy * 300));
    D[o + 2] = Math.min(255, (w * 0.75 + fuzz[y * N + x] * 0.25) * 255); D[o + 3] = Math.max(0, Math.min(255, 255 * (0.6 + H[y * N + x] * 0.8)));
  }
  micro = new THREE.DataTexture(D, N, N); micro.wrapS = micro.wrapT = THREE.RepeatWrapping;
  micro.generateMipmaps = true; micro.minFilter = THREE.LinearMipmapLinearFilter; micro.magFilter = THREE.LinearFilter; micro.anisotropy = 4; micro.needsUpdate = true;
  return micro;
}

// Per-vertex kinds baked by art/skin.py -> (skin, hair, thinness, part). part: 0 surface, 1 eye, 2 mouth or lash.
export function kinds(k, n) {
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    a[i * 4] = (k[i] & 15) / 15; a[i * 4 + 1] = (k[i] >> 4) / 15;
    const b = k[n + i]; if (b > 250) a[i * 4 + 3] = b - 251; else a[i * 4 + 2] = b / 200;
  }
  return a;
}

export const SKIN_V = 'attribute vec4 aKind; varying vec4 vKind; varying vec3 vFlow; varying vec3 vObjN;\n';
// Strands run down and back over the head; the direction follows the bones.
export const SKIN_VMAIN = `vKind = aKind; vObjN = normal;
  { vec3 fl = normalize(vec3(position.x * 4.0, -1.0, -0.45));
  #ifdef USE_SKINNING
    fl = mat3(skinMatrix) * fl;
  #endif
    vFlow = normalize(normalMatrix * fl); }`;

export const SKIN_F = `varying vec4 vKind; varying vec3 vFlow; varying vec3 vObjN; uniform sampler2D tMicro; uniform vec4 uIris;
float kSkin = 0.0, kHair = 0.0, kEye = 0.0, kMouth = 0.0, kCloth = 0.0, kThin = 0.0, kOcc = 1.0, kShift = 0.0, kCav = 1.0; vec3 kT = vec3(0.0, 1.0, 0.0), kIrisN = vec3(0.0, 0.0, 1.0);
float kLobe(vec3 T, vec3 H, float e){ float th = dot(T, H); return pow(sqrt(max(0.0, 1.0 - th * th)), e); }
float kGGX(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
`;

// Replaces the direct light of three's standard material.
export const SKIN_DIRECT = `
void RE_Direct_Body( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 L = directLight.direction, V = geometryViewDir, N = geometryNormal, C = directLight.color;
	float nl = dot(N, L), nv = saturate(dot(N, V));
	vec3 H = normalize(L + V); float nh = saturate(dot(N, H)), vh = saturate(dot(V, H));
	vec3 alb = material.diffuseContribution * RECIPROCAL_PI;
	if (kEye > 0.5) {
		// the cornea mirrors the light; the iris gathers it on its far side
		float d = saturate(dot(kIrisN, L) * 0.7 + 0.3);
		reflectedLight.directDiffuse += C * d * alb * kOcc;
		reflectedLight.directSpecular += C * min(kGGX(nh, 0.07) * (0.03 + 0.97 * pow(1.0 - vh, 5.0)) * 0.25, 30.0) * saturate(nl * 4.0) * kOcc;
		return;
	}
	if (kHair > 0.01) {
		float w = saturate((nl + 0.35) / 1.35);
		vec3 t1 = normalize(kT + N * (0.08 + kShift)), t2 = normalize(kT + N * (-0.12 + kShift));
		float vis = saturate(nl * 0.8 + 0.4);
		float s1 = kLobe(t1, H, 60.0) * 0.022, s2 = kLobe(t2, H, 16.0) * 0.05;
		float back = pow(saturate(dot(V, -L)), 6.0) * 0.15;
		reflectedLight.directDiffuse += C * (w * w * 1.05 + back) * alb * kHair;
		reflectedLight.directSpecular += C * vis * (s1 + s2 * (material.diffuseColor * 2.0 + 0.05)) * kHair;
	}
	if (kSkin > 0.01) {
		// red travels furthest under the skin and ignores the finest relief
		float ns = dot(gSssN, L);
		vec3 n3 = vec3(mix(ns, nl, 0.35), mix(ns, nl, 0.7), nl), wr = vec3(0.42, 0.16, 0.09);
		vec3 sc = saturate((n3 + wr) / (1.0 + wr)); sc = sc * sc * (3.0 - 2.0 * sc) * 0.6 + sc * 0.4;
		float thru = pow(saturate(dot(V, -normalize(L + gSssN * 0.3))), 3.0) * (0.04 + kThin * 0.5);
		reflectedLight.directDiffuse += C * (sc + thru * vec3(1.0, 0.28, 0.12)) * alb * kSkin;
		float r = material.roughness, F = 0.028 + 0.972 * pow(1.0 - vh, 5.0);
		float sp = mix(kGGX(nh, max(r * r * 0.75, 0.05)), kGGX(nh, min(r * r * 1.5, 1.0)), 0.35) * F * 0.25 / max(mix(vh * vh, 1.0, 0.1), 0.1);
		float fuzz = pow(1.0 - nv, 4.0) * 0.05;
		reflectedLight.directSpecular += C * saturate(nl) * (min(sp, 4.0) * 0.7 * kCav + fuzz) * kSkin;
	}
	float rest = saturate(1.0 - kSkin - kHair);
	if (rest > 0.01) {
		ReflectedLight o = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
		RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, o);
		float sheen = kCloth * pow(1.0 - nv, 3.0) * saturate(nl * 0.6 + 0.4) * 0.35;
		reflectedLight.directDiffuse += (o.directDiffuse + C * sheen * (material.diffuseColor * 0.8 + 0.03)) * rest * kOcc;
		reflectedLight.directSpecular += o.directSpecular * rest * kOcc * mix(1.0, 0.6, kCloth);
	}
}
#undef RE_Direct
#define RE_Direct RE_Direct_Body
`;

export const SKIN_MAP = `
vec4 texelColor = texture2D(map, vMapUv);
kSkin = vKind.x; kHair = vKind.y; kThin = vKind.z; kEye = step(0.5, vKind.w) * step(vKind.w, 1.5); kMouth = step(1.5, vKind.w);
vec2 q = (vMapUv - uIris.xy) / uIris.zw, du1 = dFdx(q), du2 = dFdy(q);
vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
if (kEye > 0.5) {
  // look through the cornea to the iris behind it
  float r = length(q);
  vec3 Vv = normalize(vViewPosition), Ng = normalize(vNormal);
  vec3 p2 = cross(dp2, Ng), p1 = cross(Ng, dp1);
  vec3 Tq = p2 * du1.x + p1 * du2.x, Bq = p2 * du1.y + p1 * du2.y; float im = inversesqrt(max(max(dot(Tq, Tq), dot(Bq, Bq)), 1e-20));
  Tq *= im; Bq *= im;
  vec3 rf = refract(-Vv, Ng, 0.72);
  float depth = 0.45 * (1.0 - smoothstep(0.2, 1.1, r));
  vec2 off = vec2(dot(rf, Tq), dot(rf, Bq)) / max(-dot(rf, Ng), 0.35) * depth;
  texelColor = textureGrad(map, vMapUv + off * uIris.zw, du1 * uIris.zw, du2 * uIris.zw);
  kIrisN = normalize(Ng - (Tq * q.x + Bq * q.y) * 0.7 * (1.0 - smoothstep(0.9, 1.2, r)));
  // shade from the lids and the corners
  kOcc = 0.95 * mix(0.35, 1.0, smoothstep(1.3, 0.1, -q.y)) * mix(1.0, 0.55, smoothstep(1.2, 2.6, abs(q.x))) * mix(1.0, 0.7, smoothstep(0.7, 1.6, q.y));
}
diffuseColor *= texelColor;`;
