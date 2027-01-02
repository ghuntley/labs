// What time and handling do to a surface: smudges and scratches that break up
// its sheen, grime, streaks, dust, moss, wet, snow and soot, and worn edges.
import * as THREE from 'three';
import { tex, pixels, aniso } from './assets.js';
import { atmos } from './atmos.js';

export const finish = { tRelief: { value: null } };
export const LAYER = { none: 0, stone: 1, wood: 2, metal: 3, bark: 4, leaf: 5, cloth: 6, skin: 7, panel: 8, rock: 9, brick: 10, stripe: 11, paint: 12, brushed: 13, weave: 14, polish: 15 };

export function arrayTex(data, n, layers, format = THREE.RGBAFormat) {
  const t = new THREE.DataArrayTexture(data, n, n, layers);
  t.format = format; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = Math.min(aniso, 4); t.needsUpdate = true;
  return t;
}

let loading = null;
export function loadFinish() {
  return loading ||= (async () => {
    const [w, r] = await Promise.all([tex('wear.webp', { srgb: false }), pixels('relief.webp')]);
    atmos.tWear.value = w;
    const n = r.width;
    finish.tRelief.value = arrayTex(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.length), n, r.height / n);
  })().catch(e => { loading = null; throw e; });
}

export const FINISH_GLSL = `
uniform highp sampler2DArray tRelief;
vec3 reliefN(vec2 t, float k) { vec2 n = (t * 2.0 - 1.0) * k; return vec3(n, sqrt(max(0.05, 1.0 - dot(n, n)))); }
// planar coordinates in metres for wear, chosen by the facing of the surface
vec2 wearUV(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return a.y > 0.7 ? p.xz : vec2(a.x > a.z ? p.z : p.x, p.y);
}
struct Surf { vec3 c; float r; float m; };
float gPool = 0.0, gSnow = 0.0;
/**
 * Age a surface. wp, wn: world position and normal. h: height in the relief (0 deep, 1 proud).
 * edge: metres to the nearest open edge. kind: x = how readily it ages, y = metal-like wear,
 * z = how much imperfection shows in the sheen, w = 1 for natural ground.
 */
void ageSurf(inout Surf s, vec3 wp, vec3 wn, float h, float edge, vec4 kind, float px) {
  float sc = uAge2.w;
  vec2 q = wearUV(wp, wn) / sc;
  float lod = max(log2(px / sc * 512.0 / 3.1), 0.0);
  vec3 w1 = textureLod(tWear, q / 3.1, lod).rgb;
  vec3 w2 = textureLod(tWear, q / 0.93 + 0.37, max(lod + 1.7, 0.0)).rgb;
  float age = uAge.x * kind.x, up = smoothstep(0.55, 0.9, wn.y), wall = 1.0 - smoothstep(0.4, 0.7, abs(wn.y));
  float cav = 1.0 - h;

  // imperfections: handled smudges and fine scratches
  float imp = kind.z;
  s.r = clamp(s.r + ((w1.r - 0.5) * 0.22 + (w2.r - 0.5) * 0.12 + w2.g * 0.16) * imp, 0.04, 1.0);
  s.c *= 1.0 + ((w1.r - 0.5) * 0.08 + w1.g * 0.03) * imp * (1.0 - kind.w);

  // worn edges: rubbed pale on stone and wood, burnished or chipped through on worked metal and paint
  float ew = 0.03 * sc * (0.5 + age);
  float worn = (1.0 - smoothstep(ew * 0.2, ew, edge + (w2.r - 0.5) * ew * 1.6 + (0.55 - w1.r) * ew * 2.5 - w2.g * ew)) * step(edge, 50.0);
  worn *= clamp(0.35 + age, 0.0, 1.0) * (1.0 - kind.w);
  if (worn > 0.0) {
    vec3 bare = mix(s.c * 1.25 + 0.015, mix(mix(s.c, vec3(0.4, 0.39, 0.38), 0.6), s.c * 1.2 + 0.03, s.m), kind.y);
    s.c = mix(s.c, min(bare, vec3(1.0)), worn * 0.75);
    s.r = mix(s.r, mix(min(s.r + 0.12, 1.0), 0.3, max(kind.y, s.m)), worn * 0.8);
    s.m = mix(s.m, 1.0, worn * kind.y * 0.8);
  }

  if (age > 0.0) {
    float above = (wp.y - uAge2.z) / sc;
    // grime splashed up from the ground and settled in hollows
    float foot = (1.0 - smoothstep(0.0, 0.5 + 1.1 * w1.r, above)) * step(-0.5, above) * wall;
    float streak = smoothstep(0.5, 0.85, w1.b) * wall * (0.4 + 0.6 * w2.b);
    float blot = smoothstep(0.5, 0.9, w1.r);
    float dirt = clamp((foot * 0.8 + streak * 0.55 + blot * 0.35 + cav * cav * 0.25 * (1.0 - kind.w)) * age, 0.0, 1.0);
    vec3 grime = mix(vec3(0.42, 0.37, 0.31), vec3(0.55, 0.36, 0.22), kind.y);
    s.c = mix(s.c, s.c * grime, dirt * 0.75);
    s.r = mix(s.r, max(s.r, 0.8), dirt * 0.6); s.m *= 1.0 - dirt * 0.4;
    // sun and weather bleach what faces the sky
    float l = dot(s.c, vec3(0.3, 0.59, 0.11));
    s.c = mix(s.c, vec3(l) * 1.05, clamp(age * 0.25 * up * blot, 0.0, 0.5) * (1.0 - kind.w));
  }
  // dust drifts over ledges
  float dust = uAge2.y * up * smoothstep(0.35, 0.75, w1.r + cav * 0.3) * (1.0 - kind.w);
  s.c = mix(s.c, mix(s.c, vec3(0.3, 0.26, 0.21), 0.6), dust * 0.5); s.r = mix(s.r, 0.95, dust * 0.6); s.m *= 1.0 - dust * 0.8;
  // moss takes hold in damp joints
  float moss = uAge2.x * kind.x * (1.0 - kind.w) * (1.0 - s.m) * smoothstep(0.7, 0.95, w1.r * 0.7 + cav * 0.3 + w2.r * 0.15 + wall * (1.0 - smoothstep(0.0, 1.2, (wp.y - uAge2.z) / sc)) * 0.2);
  s.c = mix(s.c, vec3(0.06, 0.075, 0.03) * (0.7 + 0.6 * w2.r), moss * 0.7); s.r = mix(s.r, 0.95, moss);
  // soot
  float soot = uAge.w * clamp(0.35 + w1.r * 0.6 + w1.b * wall * 0.5, 0.0, 1.0);
  s.c = mix(s.c, s.c * 0.25 + 0.01, soot * 0.7); s.r = mix(s.r, 0.9, soot * 0.6);
  // rain: porous stuff darkens, everything gains a film, and water stands in the hollows
  if (uAge.y > 0.0) {
    float wet = uAge.y * (0.45 + 0.55 * up);
    float pool = up * smoothstep(0.72, 0.85, w1.r + cav * 0.15) * uAge.y * (1.0 - kind.w * 0.6);
    s.c *= mix(1.0, 0.75, wet * (1.0 - s.m) * smoothstep(0.3, 0.8, s.r));
    s.r = mix(s.r, min(s.r, mix(0.45, 0.65, kind.w)), wet * 0.6);
    s.r = mix(s.r, 0.12, pool); s.c *= 1.0 - pool * 0.25;
    gPool = pool;
  }
  // settled snow
  if (uAge.z > 0.0) {
    float sn = smoothstep(0.45, 0.75, wn.y + (w1.r - 0.5) * 0.6 + (h - 0.5) * 0.3) * uAge.z * (1.0 - kind.w * 0.7);
    s.c = mix(s.c, vec3(0.78, 0.82, 0.9), sn); s.r = mix(s.r, 0.7, sn); s.m *= 1.0 - sn;
    gSnow = sn;
  }
}
`;
