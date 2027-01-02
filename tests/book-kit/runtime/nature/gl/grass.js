import * as THREE from '../../three.gl.js';
import { NOISE, WEATHER, WIND, LEAF_LIGHT, LEAF_PARS } from './common.js';
import { TUNING } from '../tuning.js';

export const HEIGHT = /* glsl */`
uniform highp sampler2D uHgt; uniform vec4 uHgtB;   // x0 z0 1/size res
float nHeight(vec2 p) {
  vec2 f = clamp((p - uHgtB.xy) * uHgtB.z * uHgtB.w - 0.5, vec2(0.0), vec2(uHgtB.w - 1.001));
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  float a = texelFetch(uHgt, i, 0).r, b = texelFetch(uHgt, i + ivec2(1, 0), 0).r, c = texelFetch(uHgt, i + ivec2(0, 1), 0).r, d = texelFetch(uHgt, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;
export const heightUniforms = ht => ({ uHgt: { value: ht.texture }, uHgtB: { value: new THREE.Vector4(ht.bounds[0], ht.bounds[1], 1 / (ht.bounds[2] - ht.bounds[0]), ht.res) } });

export function grassMaterial(ctx, g) {
  const o = g.o;
  const U = {
    ...ctx.shared, ...heightUniforms(g.height), uGMap: { value: g.map }, uGNz: { value: g.noise }, uTuft: { value: g.tuft || g.noise },
    uGCol: { value: new THREE.Vector3(...g.color) }, uGDry: { value: new THREE.Vector3(...g.dry) },
    uGRing: { value: new THREE.Vector4(...g.ring) }, uGP: { value: new THREE.Vector4(o.heightM ?? 0.35, g.width, o.flowers ?? 0, o.clump ?? 0.3) },
    uGOut: { value: g.outer ? 1 : 0 },
  };
  const defines = g.cards ? { NG_CARD: 1 } : {};
  return ctx.bridge.lit({
    key: 'grass', defines, uniforms: U, attrs: { gRoot: 'vec4', gTile: 'vec4' }, varyings: { vG: 'vec4', vG2: 'vec4', vGN: 'vec3' },
    vpars: `${NOISE}${WIND}${HEIGHT}
uniform sampler2D uGMap, uGNz; uniform vec3 uGCol, uGDry, uEye; uniform vec4 uGRing, uGP; uniform float uGOut;`,
    world: `
vec2 rel = fract(gRoot.xy + gTile.w * vec2(1.0, 1.618));
vec2 rxz = gTile.xy + rel * gTile.z;
float h1 = nHash(rxz * 1.37), h2 = nHash(rxz.yx * 2.11 + 7.0), h3 = fract(gRoot.z + gTile.w * 3.1);
vec4 gm = textureLod(uGMap, (rxz - uHgtB.xy) * uHgtB.z, 0.0);
vec4 nz = textureLod(uGNz, rxz / 23.0, 0.0), nz2 = textureLod(uGNz, rxz / 4.1, 0.0), nz3 = textureLod(uGNz, rxz / 90.0, 0.0);
float dist = length(rxz - uEye.xz);
// rings cross-dissolve over a band
float dj = dist + (h2 - 0.5) * uGRing.y * 0.3;
float vis = (uGRing.x > 0.0 ? step(uGRing.x, dj) : 1.0) * (uGOut > 0.5 ? 1.0 : step(dj, uGRing.y * 1.08));
float fade = 1.0 - smoothstep(uGRing.z * ${(1 - TUNING.grassFadeFrac).toFixed(2)}, uGRing.z, dist + (h1 - 0.5) * uGRing.z * 0.2);
float dens = gm.r * mix(1.0, smoothstep(0.35, 0.75, nz2.a * 0.6 + nz.g * 0.6), uGP.w);
vis *= step(h1, dens * 1.05 + (nz2.g - 0.5) * 0.3 * step(0.02, gm.r));
float y0 = nHeight(rxz);
vec3 root = vec3(rxz.x, y0 - 0.04, rxz.y);
float H = uGP.x * (0.5 + 0.85 * h3) * (0.55 + 0.9 * gm.g) * (0.55 + 0.9 * nz.r) * (0.8 + 0.4 * nz3.r) * mix(0.35, 1.0, smoothstep(0.1, 0.7, gm.r)) * fade * vis;
float t = position.y;
float gust = nGust(rxz) * uWindN.z;
vec2 wd = uWindN.xy;
float ang = gRoot.z * 6.2832 + h2 * 2.5;
vec2 fdir = vec2(cos(ang), sin(ang));
float dryK = nSat(gm.b + (nz.g - 0.5) * 0.45 + (nz3.g - 0.5) * 0.5 + (fract(h1 * 7.3) - 0.5) * 0.5);
vec3 col = mix(uGCol, uGDry, smoothstep(0.1, 0.9, dryK)) * (0.72 + 0.56 * gRoot.w) * (0.85 + 0.3 * nz2.r);
#ifdef NG_CARD
vec2 toC = normalize(uEye.xz - rxz + 1e-4); vec2 sd = normalize(mix(vec2(-fdir.y, fdir.x), vec2(-toC.y, toC.x) * sign(dot(vec2(-fdir.y, fdir.x), vec2(-toC.y, toC.x)) + 1e-4), 0.75));
float grow = 1.0 + dist * 0.012;
float wdt = (H * 1.1 + 0.15) * grow * vis;
vec2 bend = wd * gust * ${TUNING.grassBendPerMps.toFixed(3)} * H * 0.6 + fdir * 0.1 * H;
vec3 pu = nPush(root, H * 0.8);
nPos = root + vec3(sd.x, 0.0, sd.y) * position.x * wdt + vec3(bend.x + pu.x, H * (0.9 + 0.1 * grow) + pu.y, bend.y + pu.z) * t;
vGN = normalize(vec3(toC.x * 0.35, 1.0, toC.y * 0.35));
vG2 = vec4(h2 > 0.5 ? position.x * 0.5 + 0.5 : 0.5 - position.x * 0.5, 1.0 - t, gm.a, 0.0);
#else
float wdt = uGP.y * (0.7 + 0.6 * fract(gRoot.w * 5.7)) * (1.0 - t * t * 0.85);
float lean = 0.15 + 0.55 * h2 * h2;
vec2 bend = fdir * lean + wd * (gust * ${TUNING.grassBendPerMps.toFixed(3)} + 0.04 * sin(uWindN.w * 3.0 + h1 * 40.0) * min(gust, 3.0));
vec3 pu = nPush(root, 1.0); bend += pu.xz;
float bl = length(bend); bend *= min(bl, 1.3) / max(bl, 1e-4); bl = min(bl, 1.3);
// quadratic bezier blade, keeping its length roughly constant
vec2 off = bend * H * t * t * 0.8;
float up = H * t * (1.0 - 0.35 * bl * t);
vec2 sd = vec2(-fdir.y, fdir.x);
vec3 toC3 = normalize(uEye - root);
vec2 cs = vec2(-toC3.z, toC3.x);
sd = normalize(mix(sd, cs * sign(dot(sd, cs) + 1e-4), 0.35));   // thicken edge-on blades
nPos = root + vec3(off.x + sd.x * position.x * wdt, up, off.y + sd.y * position.x * wdt);
vec3 bn = normalize(vec3(-bend.x, 0.6 + bl, -bend.y) + vec3(fdir.x, 0.0, fdir.y) * 0.3);
bn = normalize(bn + vec3(sd.x, 0.0, sd.y) * position.x * 0.5);
vGN = normalize(mix(bn, vec3(0.0, 1.0, 0.0), 0.5));
vG2 = vec4(position.x, t, gm.a, 0.0);
#endif
if (vis * fade <= 0.0) nPos = root - vec3(0.0, 50.0, 0.0);
vG = vec4(col, t);
nNrm = vGN;`,
    pars: `uniform sampler2D uTuft;\n${NOISE}${WEATHER}${LEAF_PARS}`,
    surface: `
vec3 alb = vG.rgb; float t = vG.a;
#ifdef NG_CARD
vec4 A = texture(uTuft, vG2.xy); if (A.a < 0.5) discard; alb *= A.rgb * 1.25;
t = 0.35 + 0.65 * t;
#else
alb *= mix(vec3(0.75, 0.8, 0.7), vec3(1.12, 1.1, 0.95), t);
#endif
float sn = max(kitSnow(), uWeatherN.z); alb = mix(alb, vec3(0.75, 0.78, 0.82), sn * smoothstep(0.3, 1.0, t) * 0.8);
s.N = normalize(vGN); s.Ng = vec3(0.0, 1.0, 0.0); s.albedo = alb; s.rough = mix(0.6, 0.3, kitWet()); s.specular = 0.4;
s.ao = mix(0.4, 1.0, smoothstep(0.0, 0.9, t));
s.custom0 = vec4(0.7 * t, t, vG2.z * mix(0.55, 1.0, smoothstep(0.0, 0.8, t)), 0.15);`,
    direct: LEAF_LIGHT.direct, indirect: LEAF_LIGHT.indirect, side: THREE.DoubleSide, backLight: true, samplers: 1, castShadow: false, avg: g.color,
  });
}
