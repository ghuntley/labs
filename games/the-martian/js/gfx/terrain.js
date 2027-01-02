// Terrain mesh, scattered rocks and ground decals.
import * as THREE from './three.js';
import { patch, TIER, ENV } from './shade.js';
import { tex, pack, geometry } from './assets.js';
import { RELIEF, TRACE, tracer, maps, DEPTH_GLSL } from './relief.js';
import { rng, makeNoise, clamp, smooth } from '../../core/util.js';
import { blocked } from '../../core/world.js';

let T = null;
export async function loadGround() {
  if (T) return T;
  const [sand, dune, gravel, cliff, rock, macro, rocks, rockA, rockN] = await Promise.all([maps('sand'), maps('dune'), maps('gravel'), maps('cliff'), maps('rock'), tex('t/macro.webp', { srgb: false, repeat: true }), pack('m/rocks.bin'), tex('m/rocks.webp'), tex('m/rocks_n.webp', { srgb: false })]);
  T = { sand, dune, gravel, cliff, rock, macro, rockA, rockN, rocks: rocks.parts.map((e) => geometry(rocks, e)), rockInfo: rocks.parts.filter((e) => !e.name.includes('_')), field: { n: rocks.field, pad: rocks.pad, an: rocks.n, ab: rocks.border }, fieldTex: rockField(rocks), mats: {} };
  return T;
}

const glf = (x) => x.toFixed(4);
const GROUND_REACH = TRACE.map((t) => t?.groundM || 0), ROCK_REACH = TRACE.map((t) => t?.rockM || 0);

function groundMat(detail, tint, rocky, dunes, field, drift = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const A = dunes ? T.dune : T.sand, RA = dunes ? RELIEF.dune : RELIEF.sand, RB = RELIEF.gravel, RC = RELIEF.cliff;
  const U = {
    tA: { value: A.a }, tAn: { value: A.n }, tAh: { value: A.h }, tB: { value: T.gravel.a }, tBn: { value: T.gravel.n }, tBh: { value: T.gravel.h },
    tC: { value: T.cliff.a }, tCn: { value: T.cliff.n }, tCh: { value: T.cliff.h }, tM: { value: T.macro }, uG: { value: new THREE.Vector4(...tint, rocky) },
    ...TRACK, tT: { value: field?.tex || null }, uT: { value: field?.box || new THREE.Vector4() },
  };
  const ka = RA.depth / RB.depth, LIFT = 0.45;
  return patch(m, {
    key: `ground${detail}${dunes ? 'd' : ''}${field ? 't' : ''}${drift ? 's' : ''}`, uniforms: U, outdoor: true,
    build: (tier) => {
      const Q = field ? TRACE[tier] : null;
      // the ground covers most of the screen, so phones trace it over a shorter reach
      const G = Q && { ...Q, reach: GROUND_REACH[tier] };
      const exact = G && tier >= 2 && !drift;
      return {
        vert: G ? `{ vec4 w0 = modelMatrix * vec4(transformed, 1.0); float lift = 1.0 - smoothstep(${glf(G.reach * 0.55)}, ${glf(G.reach)}, distance(w0.xyz, cameraPosition) / uReach);
          transformed.y += lift * ${glf(RB.depth * LIFT)}; }` : '',
        pars: /* glsl */`
uniform sampler2D tA, tAn, tAh, tB, tBn, tBh, tC, tCn, tCh, tM; uniform vec4 uG;
vec3 gN; float gR, gLod, gMix, gLodC;
const mat2 RB_ = mat2(0.8, 0.6, -0.6, 0.8), RBi = mat2(0.8, -0.6, 0.6, 0.8);
vec2 uvA(vec2 p){ return vec2(p.x, -p.y) * ${glf(1 / RA.tile)}; }
vec2 uvB(vec2 p){ vec2 q = RB_ * p; return vec2(q.x, -q.y) * ${glf(1 / RB.tile)}; }
// Stones stand out of the sand where the two layers meet.
vec2 gLayers(vec2 p){
  float a = gMix < 0.99 ? textureLod(tAh, uvA(p), gLod).g * ${glf(ka)} : 0.0;
  float b = gMix > 0.01 ? textureLod(tBh, uvB(p), gLod).g - (1.0 - gMix) * 0.9 : -1.0;
  return vec2(a, b);
}
${exact ? `uniform sampler2D tK; uniform vec4 uK; float gPress;
float pressed(vec2 p){ if (gPress <= 0.0) return 0.0; vec2 q = vec2(p.x - uK.x, uK.y - p.y) * uK.z; return textureLod(tK, q, 0.0).r * gPress; }` : 'float pressed(vec2 p){ return 0.0; }'}
// Boots and wheels compact the ground.
float gH(vec2 p){ vec2 l = gLayers(p); float h = max(l.x, l.y); float k = pressed(p); return k > 0.0 ? mix(h, 0.12 + h * 0.25, k) : h; }
vec2 uvC(vec2 p){ return p * ${glf(1 / RC.tile)}; }
float cH(vec2 p){ return textureLod(tCh, uvC(p), gLodC).g; }
${G ? tracer(G, 'g', 'gH') + DEPTH_GLSL : ''}
${exact ? tracer({ ...G, lo: 6, hi: 16, refine: 3, shadow: 6 }, 'c', 'cH') + /* glsl */`
uniform highp sampler2D tT; uniform vec4 uT;
// Height of the terrain mesh itself, split along the same diagonal.
float terr(vec2 p){
  vec2 f = clamp((p - uT.xy) * uT.z, vec2(0.0), vec2(uT.w - 0.001)); ivec2 i = ivec2(f); vec2 w = f - vec2(i);
  float b = texelFetch(tT, i + ivec2(1, 0), 0).r, c = texelFetch(tT, i + ivec2(0, 1), 0).r;
  if (w.x + w.y <= 1.0) { float a = texelFetch(tT, i, 0).r; return a + (b - a) * w.x + (c - a) * w.y; }
  float d = texelFetch(tT, i + ivec2(1, 1), 0).r; return d + (c - d) * (1.0 - w.x) + (b - d) * (1.0 - w.y);
}
// Follows a skimming ray over the true shape of the ground. z = 0 when it clears a crest.
vec3 gSkim(vec3 o, vec3 V, float D, float off, float tmax){
  float n = ${glf(G.hi)}, t0 = 0.0, g0 = 1.0, t = 0.0, g = 1.0; bool hit = false;
  for (int i = 1; i <= ${G.hi}; i++) {
    float u = float(i) / n; t = tmax * u * (0.35 + 0.65 * u);
    vec3 q = o + V * t; float z = q.y - (terr(q.xz) + off);
    if (z > D + 0.004) return vec3(t, D, 0.0);
    g = z - gH(q.xz) * D;
    if (g <= 0.0) { hit = true; break; }
    t0 = t; g0 = g;
  }
  if (hit) {
    if (t0 == 0.0) g0 = max(o.y - (terr(o.xz) + off) - gH(o.xz) * D, 0.0);
    for (int i = 0; i < ${G.refine}; i++) { float tm = 0.5 * (t0 + t); vec3 q = o + V * tm; float gm = q.y - (terr(q.xz) + off) - gH(q.xz) * D; if (gm > 0.0) { t0 = tm; g0 = gm; } else { t = tm; g = gm; } }
    t = mix(t0, t, clamp(g0 / max(g0 - g, 1e-6), 0.0, 1.0));
  }
  vec3 q = o + V * t; return vec3(t, clamp(q.y - (terr(q.xz) + off), 0.0, D), 1.0);
}` : ''}`,
        frag: (f) => {
          f = f.replace('#include <map_fragment>', /* glsl */`
      vec3 wn = normalize(vWN); vec2 p = vWP.xz; vec3 V = vWP - cameraPosition; float dist = length(V); V /= dist;
      vec2 dpx = dFdx(vWP.xz), dpy = dFdy(vWP.xz);
      vec3 cdx = dFdx(vWP), cdy = dFdy(vWP);
      vec3 mac = texture2D(tM, p * 0.0021).rgb; vec3 mac2 = texture2D(tM, p * 0.013 + 0.37).rgb;
      float near = 1.0 - smoothstep(25.0, 90.0, dist);
      float fp = max(length(dpx), length(dpy)), fq = min(length(dpx), length(dpy));
      gLod = max(log2(max(sqrt(fp * fq) * ${glf(1024 / RB.tile)}, 1e-6)), 0.0);
      float slope = ${drift ? '0.0' : '(1.0 - smoothstep(0.68, 0.86, wn.y + (mac2.r - 0.5) * 0.15)) * (1.0 - smoothstep(300.0, 900.0, dist) * 0.7)'};
      gMix = smoothstep(0.40, 0.68, mac2.b * 0.6 + mac.g * 0.4 + (uG.w - 0.8) * 0.25);
      float gPush = 0.0, gSelf = 1.0;
      ${exact ? `gPress = uK.w > 0.0 ? (1.0 - smoothstep(uK.w * 0.7, uK.w, distance(vWP.xz, uK.xy + vec2(0.5, -0.5) / uK.z))) * (1.0 - smoothstep(${glf(G.reach * 0.5)}, ${glf(G.reach * 0.7)}, dist / uReach)) : 0.0;` : ''}
      ${G ? `{
        float reach = ${glf(G.reach)} * uReach;
        float lift = 1.0 - smoothstep(reach * 0.55, reach, dist);
        float c = max(dot(-V, wn), 0.0);
        float gFade = lift * (1.0 - smoothstep(0.3, 0.8, slope));
        float D = ${glf(RB.depth)} * gFade;
        if (D > 0.002) {
          vec3 h;
          ${exact ? `if (c < 0.2 && gFade > 0.3) {
            float off = clamp(vWP.y - terr(p), -0.05, 0.1) - D;
            h = gSkim(vWP, V, D, off, min(D / max(c, 0.03), D * 22.0));
            if (h.z < 0.5) discard;
          } else` : ''} h = gTrace(p, V.xz, D, max(c, 0.07), 0.0, D * 14.0, fp);
          p += V.xz * h.x; gPush = h.x / dist;
          ${G.shadow ? 'gSelf = mix(1.0, gShadow(p, h.y, uKeyDir.xz, dot(uKeyDir, wn), D), gFade);' : ''}
        }
      }` : ''}
      vec2 ua = uvA(p), ub = uvB(p);
      vec2 ax = uvA(dpx), ay = uvA(dpy), bx = uvB(dpx), by = uvB(dpy);
      ${tier < 2 ? `// phones read only the layers that show
      vec2 lay = vec2(0.3 * ${glf(ka)}, -1.0); vec3 a = vec3(0.0), b = vec3(0.0), na = vec3(0.5, 0.5, 0.9), nb = na;
      if (gMix < 0.99) { a = textureGrad(tA, ua, ax, ay).rgb; na = textureGrad(tAn, ua, ax, ay).rgb; ${G ? 'lay.x = textureLod(tAh, ua, gLod).g * ' + glf(ka) + ';' : ''} }
      if (gMix > 0.01) { b = mix(textureGrad(tB, ub, bx, by).rgb, vec3(0.27, 0.12, 0.06), 0.2); nb = textureGrad(tBn, ub, bx, by).rgb; lay.y = textureLod(tBh, ub, gLod).g - (1.0 - gMix) * 0.9; }
      float hb = gMix >= 0.99 ? 1.0 : gMix <= 0.01 ? 0.0 : smoothstep(-0.05, 0.08, lay.y - lay.x);` : `vec2 lay = gLayers(p);
      float hb = smoothstep(-0.05, 0.08, lay.y - lay.x);
      vec3 a = textureGrad(tA, ua, ax, ay).rgb; vec3 b = mix(textureGrad(tB, ub, bx, by).rgb, vec3(0.27, 0.12, 0.06), 0.2);`}
      ${detail ? `vec3 a2 = textureGrad(tA, ua * 0.23 + 0.3, ax * 0.23, ay * 0.23).rgb; a = mix(a2, a * (0.6 + a2 * 1.3), near); b = mix(textureGrad(tB, ub * 0.23, bx * 0.23, by * 0.23).rgb, b, near);` : ''}
      float mixv = mix(smoothstep(0.3, 0.7, gMix), hb, near);
      vec3 col = mix(a, b, mixv);
      ${tier < 2 ? '' : 'vec3 na = textureGrad(tAn, ua, ax, ay).rgb, nb = textureGrad(tBn, ub, bx, by).rgb;'}
      vec2 nA = na.xy * 2.0 - 1.0, nB = nb.xy * 2.0 - 1.0;
      ${dunes ? 'nA *= 0.35 + 0.65 * smoothstep(0.35, 0.65, mac.r * 0.5 + mac2.g * 0.5);' : ''}
      vec2 nxy = mix(vec2(nA.x, -nA.y), RBi * vec2(nB.x, -nB.y), mixv);
      gR = mix(na.z, nb.z, mixv);
      vec3 pert = vec3(nxy.x, 0.0, nxy.y) * mix(0.35, 1.0, near);
      float gh = max(lay.x, lay.y);
      ${tier < 2 ? 'tmAO = 1.0 - clamp((0.4 - gh) * 0.8, 0.0, 0.3) * near * mixv;' : `float gAvg = mix(textureLod(tAh, ua, 6.0).g * ${glf(ka)}, textureLod(tBh, ub, 6.0).g - (1.0 - gMix) * 0.9, mixv);
      tmAO = 1.0 - clamp((gAvg - gh) * 2.0 + (1.0 - gh) * 0.1, 0.0, 0.55) * near;`}
      tmShadow = gSelf;
      if (slope > 0.01) {
        vec2 w = abs(wn.xz); w = w * w; w = w * w; w /= max(w.x + w.y, 1e-4);
        // each face is projected so that the strata run level and read the right way round
        float sx = wn.x < 0.0 ? 1.0 : -1.0, sz = wn.z < 0.0 ? -1.0 : 1.0;
        vec2 c1p = vec2(vWP.z * sx, vWP.y), c2p = vec2(vWP.x * sz, vWP.y);
        vec2 c1x = vec2(cdx.z * sx, cdx.y), c1y = vec2(cdy.z * sx, cdy.y), c2x = vec2(cdx.x * sz, cdx.y), c2y = vec2(cdy.x * sz, cdy.y);
        float cfp = max(length(cdx), length(cdy));
        gLodC = max(log2(max(cfp * ${glf(1024 / RC.tile)}, 1e-6)) - 0.5, 0.0);
        ${exact ? `{
          float cf = (1.0 - smoothstep(110.0, 200.0, dist / uReach)) * smoothstep(0.4, 0.9, slope);
          float D = ${glf(RC.depth)} * cf;
          if (D > 0.02) {
            bool first = w.x > w.y; vec2 cp = first ? c1p : c2p; vec3 tg = first ? vec3(0.0, 0.0, sx) : vec3(sz, 0.0, 0.0);
            vec2 dir = vec2(dot(V, tg), V.y); float c = max(dot(-V, wn), 0.12);
            vec3 h = cTrace(cp, dir, D, c, 0.0, D * 8.0, cfp);
            if (first) c1p += dir * h.x; else c2p += dir * h.x;
            tmShadow = min(tmShadow, mix(1.0, cShadow(cp + dir * h.x, h.y, vec2(dot(uKeyDir, tg), uKeyDir.y), dot(uKeyDir, wn), D), cf * 0.8));
          }
        }` : ''}
        float cs = ${glf(1 / RC.tile)};
        ${tier < 2 ? `w = w.x > w.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec2 cq = w.x > 0.5 ? c1p : c2p, cqx = (w.x > 0.5 ? c1x : c2x) * cs, cqy = (w.x > 0.5 ? c1y : c2y) * cs;
        vec3 c1 = textureGrad(tC, uvC(cq), cqx, cqy).rgb, c2 = c1, n1 = textureGrad(tCn, uvC(cq), cqx, cqy).rgb, n2 = n1; float ch = 0.6;` : `vec3 c1 = textureGrad(tC, uvC(c1p), c1x * cs, c1y * cs).rgb, c2 = textureGrad(tC, uvC(c2p), c2x * cs, c2y * cs).rgb;
        vec3 n1 = textureGrad(tCn, uvC(c1p), c1x * cs, c1y * cs).rgb, n2 = textureGrad(tCn, uvC(c2p), c2x * cs, c2y * cs).rgb;
        float ch = cH(c1p) * w.x + cH(c2p) * w.y;`}
        col = mix(col, mix(c1 * w.x + c2 * w.y, col, 0.25), slope);
        n1.xy = n1.xy * 2.0 - 1.0; n2.xy = n2.xy * 2.0 - 1.0;
        pert = mix(pert, (vec3(0.0, n1.y, n1.x * sx) * w.x + vec3(n2.x * sz, n2.y, 0.0) * w.y) * 1.3, slope);
        gR = mix(gR, n1.z * w.x + n2.z * w.y, slope);
        tmAO = mix(tmAO, 0.5 + 0.5 * smoothstep(0.0, 0.6, ch), slope);
      }
      ${exact ? `float pk = pressed(p);
      if (pk > 0.0) { float e = 0.03; vec2 sl = vec2(pressed(p + vec2(e, 0.0)) - pressed(p - vec2(e, 0.0)), pressed(p + vec2(0.0, e)) - pressed(p - vec2(0.0, e)));
        pert = mix(pert, vec3(0.0), pk * 0.6) + vec3(sl.x, 0.0, sl.y) * 0.5; col *= mix(vec3(1.0), vec3(0.6, 0.56, 0.56), pk); tmAO *= 1.0 - pk * 0.3; tmShadow = mix(tmShadow, 0.85, pk * 0.5); }` : ''}
      // broad tonal drift: darker basalt drifts and pale dust
      float drift = smoothstep(0.35, 0.7, mac.g);
      col *= mix(vec3(0.80, 0.78, 0.80), vec3(1.10, 1.07, 1.03), drift) * (0.86 + 0.28 * mac.r) * (0.92 + 0.16 * mac2.r) * uG.rgb;
      ${detail ? `// fine grit up close and broad undulation far away
      vec2 fine = textureGrad(tAn, ua * 3.7, ax * 3.7, ay * 3.7).xy * 2.0 - 1.0; vec2 broad = textureGrad(tBn, ua * 0.06, ax * 0.06, ay * 0.06).xy * 2.0 - 1.0;
      pert.xz += vec2(fine.x, -fine.y) * 0.35 * (1.0 - smoothstep(3.0, 10.0, dist)) + vec2(broad.x, -broad.y) * 0.5 * (1.0 - near);` : ''}
      gN = normalize(wn + pert);
      diffuseColor.rgb = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.85) * 1.2;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR * 0.5 + 0.48, 0.0, 1.0);')
            .replace('#include <normal_fragment_maps>', 'normal = normalize(tmToView(gN));');
          if (G?.depth) f = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragDepth = gPush > 0.0 ? max(rlDepth(gPush), gl_FragCoord.z) : gl_FragCoord.z;');
          return f;
        },
      };
    },
  });
}

function heightField(G, x0, z0) {
  const W = G.n + 1, t = new THREE.DataTexture(G.H, W, W, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return { tex: t, box: new THREE.Vector4(x0, z0, 1 / G.cell, G.n) };
}

// Rocks are stored as the distance from a centre to the scanned surface in every direction.
// Near the camera each pixel traces that field, carved further by the rock relief, inside a loose hull.
function rockField(P) {
  const W = (P.field + 2 * P.pad) * 4, H = P.field + 2 * P.pad, src = P.buf.field, d = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) d[i] = THREE.DataUtils.toHalfFloat((src[i] / 65535) * 2);
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function rockMat(k, mode = true) {
  const traced = mode === true, pebble = mode === 'pebble';
  const e = T.rockInfo[k], F = T.field, m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const U = { tR: { value: T.rock.a }, tRn: { value: T.rock.n }, tRh: { value: T.rock.h }, tF: { value: T.fieldTex }, tRa: { value: T.rockA }, tRb: { value: T.rockN },
    uC: { value: new THREE.Vector3(...e.c) }, uE: { value: new THREE.Vector3(...e.e) } };
  return patch(m, {
    key: `rock${k}${mode}`, uniforms: U, rim: 0.2, outdoor: true,
    build: (tier) => {
      const Q = traced ? TRACE[tier] : null;
      const S = 2.2, D = 0.07, reach = ROCK_REACH[tier], steps = [0, 14, 24, 40, 56][tier], refine = Q ? Q.refine : 0;
      const fw = (F.n + 2 * F.pad), am = F.an + 2 * F.ab;
      return {
        vpars: 'varying vec3 vLP; varying vec3 vLN; varying vec4 vOffF; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz;' + (Q ? 'varying vec3 vLV; varying vec3 vLL;' : '') + 'uniform vec3 uKeyDir;',
        vert: /* glsl */`vLN = normal; vLP = position;${pebble ? '\n#ifdef USE_INSTANCING\ntransformed *= 1.0 - smoothstep(8.0, 11.0, distance(instanceMatrix[3].xz, cameraPosition.xz));\n#endif\n' : ''}
        mat4 rm = modelMatrix; vOffF.xyz = vec3(${glf(k * 0.37)});
        #ifdef USE_INSTANCING
        rm = modelMatrix * instanceMatrix; vOffF.xyz = fract(instanceMatrix[3].xyz * 0.137) * 7.0;
        #endif
        vAx = rm[0].xyz; vAy = rm[1].xyz; vAz = rm[2].xyz;
        ${Q ? `vec3 sc = vec3(dot(vAx, vAx), dot(vAy, vAy), dot(vAz, vAz));
        mat3 inv = transpose(mat3(vAx / sc.x, vAy / sc.y, vAz / sc.z));
        vOffF.w = 1.0 - smoothstep(${glf(reach * 0.6)}, ${glf(reach)}, distance(rm[3].xyz, cameraPosition) / (uReach * clamp(sqrt(sc.x), 0.7, 2.5)));
        vLV = inv * (cameraPosition - rm[3].xyz); vLL = inv * uKeyDir;` : 'vOffF.w = 0.0;'}`,
        pars: /* glsl */`uniform sampler2D tR, tRn, tRh, tF, tRa, tRb; uniform vec3 uC, uE;
        varying vec3 vLP; varying vec3 vLN; varying vec4 vOffF; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz; ${Q ? 'varying vec3 vLV; varying vec3 vLL;' : ''}
        #define vOff vOffF.xyz
        #define vFade vOffF.w
        float rLod, rD; vec3 rW;
        vec2 oct(vec3 d){ d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 s = vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return (d.y < 0.0 ? (1.0 - abs(d.zx)) * s : d.xz) * 0.5 + 0.5; }
        float field(vec3 d){ vec2 o = oct(d); return textureLod(tF, vec2((o.x * ${glf(F.n)} + ${glf(F.pad + k * fw)}) / ${glf(fw * 4)}, (o.y * ${glf(F.n)} + ${glf(F.pad)}) / ${glf(fw)}), 0.0).r; }
        vec2 atlas(vec3 d){ vec2 o = (oct(d) * ${glf(F.an)} + ${glf(F.ab)} + vec2(${glf((k % 2) * am)}, ${glf((k >> 1) * am)})) / ${glf(am * 2)}; return vec2(o.x, 1.0 - o.y); }
        float rH(vec3 q){
          q = (q + vOff) * ${glf(S)};
          ${tier >= 3 ? `float h = 0.0;
          if (rW.x > 0.0) h += textureLod(tRh, q.zy, rLod).g * rW.x;
          if (rW.y > 0.0) h += textureLod(tRh, q.xz, rLod).g * rW.y;
          if (rW.z > 0.0) h += textureLod(tRh, q.xy, rLod).g * rW.z;
          return h;` : 'return textureLod(tRh, rW.x > 0.5 ? q.zy : rW.y > 0.5 ? q.xz : q.xy, rLod).g;'}
        }
        // gap between a point in field space and the carved surface
        float gap(vec3 u){ float l = length(u); float g = l - field(u / l); if (g < 0.0 && rD > 0.0) g += rD * (1.0 - rH(uC + u * uE)); return g; }
        ${Q ? DEPTH_GLSL : ''}`,
        frag: (f) => {
          f = f.replace('#include <map_fragment>', /* glsl */`
      vec3 lp = vLP; vec3 ln = normalize(vLN);
      vec3 qx = dFdx(vLP) * ${glf(S)}, qy = dFdy(vLP) * ${glf(S)}; float fp = max(length(qx), length(qy));
      rLod = max(log2(max(fp * 1024.0, 1e-6)), 0.0) + 0.5; rD = 0.0;
      rW = pow(abs(ln), vec3(5.0)); rW /= rW.x + rW.y + rW.z;
      ${tier >= 3 ? 'rW = max(rW - 0.1, 0.0); rW /= rW.x + rW.y + rW.z;' : 'rW = rW.x > rW.y && rW.x > rW.z ? vec3(1.0, 0.0, 0.0) : rW.y > rW.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);'}
      float rPush = 0.0;
      ${Q ? `{
        vec3 V = vLP - vLV; float dist = length(V); V /= dist;
        vec3 o = (vLP - uC) / uE, du = V / uE; float ul = length(du); du /= ul;
        rD = ${glf(D)} * vFade;
        float b = dot(o, du), R2 = ${glf((e.rmax + 0.02) ** 2)}, dsc = b * b - dot(o, o) + R2;
        if (dsc < 0.0) discard;
        float sq = sqrt(dsc), t = max(-b - sq, 0.0), tEnd = -b + sq;
        float g = gap(o + du * t), t0 = t, g0 = g; bool hit = g < 0.0;
        float minStep = max((tEnd - t) / ${glf(steps * 1.5)}, 0.012);
        if (!hit) for (int i = 0; i < ${steps}; i++) {
          t0 = t; g0 = g;
          t += clamp(g * 0.8, minStep, 0.25);
          if (t > tEnd) break;
          g = gap(o + du * t);
          if (g < 0.0) { hit = true; break; }
        }
        if (!hit) { if (t > tEnd || g > 0.08) discard; }
        else if (t > t0) {
          for (int i = 0; i < ${refine}; i++) { float tm = 0.5 * (t0 + t); float gm = gap(o + du * tm); if (gm > 0.0) { t0 = tm; g0 = gm; } else { t = tm; g = gm; } }
          t = mix(t0, t, clamp(g0 / max(g0 - g, 1e-5), 0.0, 1.0));
        }
        vec3 u = o + du * t; lp = uC + u * uE; rPush = t / ul / dist;
        ${Q.shadow ? `if (rD > 0.005) {
          vec3 lu = normalize(vLL / uE); float vis = 1.0;
          for (int i = 1; i <= ${Math.min(Q.shadow, 8)}; i++) { float s = 0.02 + float(i * i) * 0.006; float gg = gap(u + lu * s + normalize(u) * 0.01); vis = min(vis, clamp(0.5 + gg / (s * 0.25), 0.0, 1.0)); if (vis <= 0.0) break; }
          tmShadow = mix(1.0, vis, vFade);
        }` : ''}
      }` : ''}
      vec3 fd = normalize((lp - uC) / uE); vec2 auv = atlas(fd);
      float alod = clamp(log2(max(fp / ${glf(S)} * 300.0, 1e-6)), 0.0, 3.0);
      vec3 base = textureLod(tRa, auv, alod).rgb;
      vec3 sn = normalize(textureLod(tRb, auv, alod).rgb * 2.0 - 1.0);
      ${Q ? `rW = pow(abs(sn), vec3(5.0)); rW /= rW.x + rW.y + rW.z;` : ''}
      vec3 q = (lp + vOff) * ${glf(S)};
      vec3 col = vec3(0.0), dn = vec3(0.0); float rr = 0.0;
      if (rW.x > 0.02) { col += textureGrad(tR, q.zy, qx.zy, qy.zy).rgb * rW.x; vec3 t = textureGrad(tRn, q.zy, qx.zy, qy.zy).rgb; rr += t.z * rW.x; t.xy = t.xy * 2.0 - 1.0; dn += vec3(0.0, t.y, t.x) * rW.x; }
      if (rW.y > 0.02) { col += textureGrad(tR, q.xz, qx.xz, qy.xz).rgb * rW.y; vec3 t = textureGrad(tRn, q.xz, qx.xz, qy.xz).rgb; rr += t.z * rW.y; t.xy = t.xy * 2.0 - 1.0; dn += vec3(t.x, 0.0, t.y) * rW.y; }
      if (rW.z > 0.02) { col += textureGrad(tR, q.xy, qx.xy, qy.xy).rgb * rW.z; vec3 t = textureGrad(tRn, q.xy, qx.xy, qy.xy).rgb; rr += t.z * rW.z; t.xy = t.xy * 2.0 - 1.0; dn += vec3(t.x, t.y, 0.0) * rW.z; }
      col = base * clamp(col / vec3(0.138, 0.07, 0.045), 0.5, 1.6);
      vec3 rN = normalize(mat3(vAx, vAy, vAz) * (sn + dn * 0.6));
      // dust settles on upward faces; the foot of each rock is half buried and shaded
      float up = smoothstep(0.5, 0.95, rN.y);
      col = mix(col, vec3(0.30, 0.15, 0.075), ${pebble ? '0.55' : 'up * 0.4'});
      float foot = smoothstep(-0.02, 0.16, lp.y);
      tmAO = ${pebble ? '0.9' : '0.35 + 0.65 * foot'};
      diffuseColor.rgb *= col * ${pebble ? '1.1' : 'mix(0.7, 1.0, foot)'};`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rr * 0.5 + 0.42 + up * 0.1, 0.0, 1.0);')
            .replace('#include <normal_fragment_maps>', 'normal = normalize(tmToView(rN));');
          if (Q?.depth) f = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragDepth = rPush > 0.0 ? max(rlDepth(rPush), gl_FragCoord.z) : gl_FragCoord.z;');
          return f;
        },
      };
    },
  });
}

function gridGeo(H, n, cell, x0, z0, i0, j0, size, step, skirt) {
  const m = Math.floor(size / step), W = m + 1, N = n + 1;
  const extra = skirt ? W * 4 : 0;
  const pos = new Float32Array((W * W + extra) * 3), nor = new Float32Array(pos.length), idx = [];
  const h = (i, j) => H[clamp(j, 0, n) * N + clamp(i, 0, n)];
  let v = 0;
  const put = (i, j, dy = 0) => {
    const y = h(i, j); pos[v * 3] = x0 + i * cell; pos[v * 3 + 1] = y - dy; pos[v * 3 + 2] = z0 + j * cell;
    const nx = h(i - step, j) - h(i + step, j), nz = h(i, j - step) - h(i, j + step), ny = 2 * cell * step, l = Math.hypot(nx, ny, nz);
    nor[v * 3] = nx / l; nor[v * 3 + 1] = ny / l; nor[v * 3 + 2] = nz / l;
    return v++;
  };
  for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) put(i0 + i * step, j0 + j * step);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (skirt) {
    const edge = (f) => { let pa = -1, pb = -1; for (let k = 0; k <= m; k++) { const [i, j] = f(k); const a = j * W + i, b = put(i0 + i * step, j0 + j * step, skirt); if (k) idx.push(pa, pb, a, a, pb, b, pa, a, pb, a, b, pb); pa = a; pb = b; } };
    edge((k) => [k, 0]); edge((k) => [k, m]); edge((k) => [0, k]); edge((k) => [m, k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// Outer ring reaching to the horizon.
function farGeo(Tr, seg) {
  const rings = 28, pos = [], idx = [], r0 = Tr.half * 0.97, r1 = 6000;
  for (let j = 0; j <= rings; j++) {
    const r = r0 * Math.pow(r1 / r0, j / rings);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const sq = 1 / Math.max(Math.abs(c), Math.abs(s)), k = 1 + (sq - 1) * (1 - smooth(0, 6, j));
      const x = Tr.cx + c * r * k, z = Tr.cz + s * r * k;
      pos.push(x, Tr.height(x, z) - (j === 0 ? 1.5 : 0.3), z);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export class Ground {
  constructor(S, q) {
    const Tr = (this.T = S.terrain), { H, n, cell, x0, z0 } = Tr.grid;
    this.group = new THREE.Group(); this.q = q; this.S = S;
    const chunks = Math.max(1, Math.round(n / 64)), size = Math.floor(n / chunks / 4) * 4;
    this.chunks = [];
    // cover the grid exactly by resampling when it doesn't divide evenly
    let G = { H, n, cell };
    if (size * chunks !== n) {
      const nn = size * chunks, c2 = (n * cell) / nn, H2 = new Float32Array((nn + 1) ** 2);
      for (let j = 0; j <= nn; j++) for (let i = 0; i <= nn; i++) H2[j * (nn + 1) + i] = Tr.at(Math.min(x0 + i * c2, x0 + n * cell - 0.01), Math.min(z0 + j * c2, z0 + n * cell - 0.01));
      G = { H: H2, n: nn, cell: c2 };
    }
    this.field = TIER.n >= 2 ? heightField(G, x0, z0) : TIER.n ? {} : null;
    this.mat = groundMat(q.detail, Tr.B.tint, Tr.B.rocks, !!Tr.B.dunes, this.field); this.mfar = groundMat(q.detail, Tr.B.tint, Tr.B.rocks, !!Tr.B.dunes, null);
    for (let j = 0; j < chunks; j++) for (let i = 0; i < chunks; i++) {
      const lod = new THREE.LOD();
      const steps = q.detail ? [1, 2, 4] : [2, 4, 8];
      // LOD distance is measured from the object origin, so shift geometry around the chunk centre
      const cx = x0 + (i + 0.5) * size * G.cell, cz = z0 + (j + 0.5) * size * G.cell, cy = Tr.at(cx, cz);
      const tile = (i0, j0, sz, st, k) => {
        const geo = gridGeo(G.H, G.n, G.cell, x0, z0, i0, j0, sz, st, G.cell * st * 1.5);
        const mesh = new THREE.Mesh(geo, this.mfar);
        mesh.receiveShadow = true; mesh.castShadow = !!q.terrainShadow && k < 2; mesh.matrixAutoUpdate = false;
        if (TIER.n > 0 && k < 2) {
          const nr = geo.attributes.normal.array; let steep = false;
          for (let v = 1; v < nr.length; v += 3) if (nr[v] < 0.8) { steep = true; break; }
          this.chunks.push({ mesh, x: x0 + (i0 + sz / 2) * G.cell, z: z0 + (j0 + sz / 2) * G.cell, h: (sz / 2) * G.cell, reach: steep && TIER.n >= 2 ? 200 : GROUND_REACH[TIER.n] });
        }
        geo.translate(-cx, -cy, -cz); geo.computeBoundingSphere();
        return mesh;
      };
      steps.forEach((st, k) => {
        let obj;
        if (k === 0 && TIER.n > 0) { // quarters, so that only ground near the camera pays for tracing
          obj = new THREE.Group(); const hs = size / 2;
          for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) obj.add(tile(i * size + a * hs, j * size + b * hs, hs, st, k));
        } else obj = tile(i * size, j * size, size, st, k);
        lod.addLevel(obj, [0, 140, 320][k] * (q.detail ? 1 : 0.7));
      });
      lod.position.set(cx, cy, cz); this.group.add(lod);
    }
    const far = new THREE.Mesh(farGeo(Tr, q.detail ? 256 : 128), this.mfar); far.receiveShadow = false; this.group.add(far);
    this.scatter(S, q);
    if (TIER.n > 0) this.pebbles = new Pebbles(this, S, [0, 120, 300, 600, 900][TIER.n]);
  }

  scatter(S, q) {
    const Tr = this.T, R = rng(Tr.seed + 7), N = makeNoise(Tr.seed);
    const lists = [[], [], [], []];
    const add = (x, z, s, k = (R() * 4) | 0, yaw = R() * 6.28) => lists[k].push([x, Tr.at(x, z) - s * 0.05, z, s, yaw, (R() - 0.5) * 0.3]);
    for (const b of S.boulders || []) add(b.x, b.z, b.s, b.k, b.yaw);
    for (const p of S.props) if (p.m === 'boulder') add(p.x, p.z, p.s * 1.6, 1, p.yaw);
    const dens = Tr.B.rocks * q.rocks;
    const keep = Object.values(S.anchors).concat(S.props.filter((p) => p.m !== 'boulder'));
    const route = S.route ? [S.route.start, ...S.route.pts] : null;
    const nearRoute = (x, z) => { let d = 1e9; for (let i = 1; i < route.length; i++) { const a = route[i - 1], b = route[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1); d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return d; };
    const total = Math.round((route ? 2600 : 1800) * dens);
    for (let i = 0, tries = 0; i < total && tries < total * 4; tries++) {
      let x, z;
      if (route) { const k = 1 + ((R() * (route.length - 1)) | 0), a = route[k - 1], b = route[k], t = R(), o = (R() - 0.5) * 260; x = a.x + (b.x - a.x) * t + o; z = a.z + (b.z - a.z) * t + (R() - 0.5) * 200; }
      else { const a = R() * 6.283, r = Math.sqrt(R()) * 170; x = Math.cos(a) * r; z = Math.sin(a) * r; }
      if (N(x * 0.03, z * 0.03) + R() * 0.6 < 0.05) continue;
      let s = 0.15 + Math.pow(R(), 5) * 1.6 * Math.min(1.5, 0.6 + Tr.B.rocks * 0.5);
      if (route) { const d = nearRoute(x, z); if (d < 12) s = Math.min(s, 0.5); else if (d > 50 && R() < 0.08) s *= 3; }
      else {
        if (S.kind === 'base' && Math.hypot(x, z) < 45) { if (R() < 0.8) continue; s = Math.min(s, 0.35); }
        if (S.kind !== 'base' && Math.hypot(x, z) < 14) s = Math.min(s, 0.4);
        if (keep.some((p) => Math.abs(p.x - x) < 4 + s && Math.abs(p.z - z) < 4 + s)) continue;
        if (s > 0.8) s = Math.min(s, 1.3); // walkers pass through these, keep them modest
      }
      if (Math.abs(x - Tr.cx) > Tr.half - 5 || Math.abs(z - Tr.cz) > Tr.half - 5) continue;
      if (blocked(x, z, s, S.shapes)) continue;
      add(x, z, s); i++;
    }
    // bucket into cells for culling
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
    this.cells = [];
    const CS = 80, tier = TIER.n;
    this.reach = ROCK_REACH[tier];
    this.near = [];
    lists.forEach((L, k) => {
      const cells = new Map();
      for (const r of L) { const key = Math.floor(r[0] / CS) + ',' + Math.floor(r[2] / CS); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(r); }
      if (this.reach) {
        const cap = [0, 24, 60, 120, 160][tier], im = new THREE.InstancedMesh(T.rocks[k * 3], rockMaterial(k, true), cap);
        im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = tier > 1; im.customDepthMaterial = casterDepth(k); im.setColorAt(0, col.setRGB(1, 1, 1));
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); this.near.push({ im, cap });
      }
      for (const all of cells.values()) {
        const mk = (rs) => {
          const im = new THREE.InstancedMesh(T.rocks[k * 3 + 1], rockMaterial(k, false), rs.length);
          rs.forEach((r, i) => {
            E.set(r[5], r[4], r[5] * 0.7); Q.setFromEuler(E); M.compose(V.set(r[0], r[1], r[2]), Q, Sc.set(r[3], r[3] * (0.8 + ((i * 7) % 5) * 0.1), r[3]));
            im.setMatrixAt(i, M); const t = 0.75 + ((i * 13) % 7) * 0.06; im.setColorAt(i, col.setRGB(t, t * 0.97, t * 0.95));
          });
          im.computeBoundingSphere(); im.receiveShadow = true; this.group.add(im); return im;
        };
        const big = all.filter((r) => r[3] > 0.7), small = all.filter((r) => r[3] <= 0.7);
        for (const [rs, isSmall] of [[big, false], [small, true]]) {
          if (!rs.length) continue;
          const lo = mk(rs);
          this.cells.push({ k, rs, lo, home: lo.instanceMatrix.array.slice(), moved: [], far: isSmall ? (q.detail ? 130 : 70) : (q.detail ? 600 : 350), c: lo.boundingSphere, small: isSmall });
        }
      }
    });
    this.seen = new THREE.Vector3(1e9, 0, 0);
  }
  // A heap of loose sand lying on the ground. shape(x, z) gives its height above the ground in metres.
  drift(cx, cz, size, shape) {
    const n = this.q.detail ? 40 : 24, g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).translate(cx, 0, cz), p = g.attributes.position;
    const base = Float32Array.from({ length: p.count }, (_, i) => this.T.at(p.getX(i), p.getZ(i)));
    this.mdrift ||= groundMat(this.q.detail, this.T.B.tint.map((v) => v * 0.92), this.T.B.rocks - 0.5, !!this.T.B.dunes, TIER.n ? {} : null, true);
    const m = new THREE.Mesh(g, this.mdrift); m.receiveShadow = true; m.castShadow = !!this.q.terrainShadow;
    m.userData.shape = (f = shape) => { for (let i = 0; i < p.count; i++) p.setY(i, base[i] + f(p.getX(i), p.getZ(i))); p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); };
    m.userData.shape(); return m;
  }
  // Hands the rocks nearest the camera to the traced meshes.
  sort(cam) {
    if (!this.near.length || this.seen.distanceToSquared(cam) < 1) return;
    this.seen.copy(cam);
    const pick = this.near.map(() => []);
    for (const c of this.cells) {
      const A = c.lo.instanceMatrix.array;
      if (c.moved.length) { for (const i of c.moved) A.set(c.home.subarray(i * 16, i * 16 + 16), i * 16); c.moved.length = 0; c.lo.instanceMatrix.needsUpdate = true; }
      if (c.c.center.distanceTo(cam) - c.c.radius > this.reach * 2.5) continue;
      c.rs.forEach((r, i) => {
        const d = Math.hypot(r[0] - cam.x, r[1] - cam.y, r[2] - cam.z) / clamp(r[3], 0.7, 2.5);
        if (d < this.reach + 1) pick[c.k].push([d, c, i]);
      });
    }
    pick.forEach((L, k) => {
      const { im, cap } = this.near[k]; L.sort((a, b) => a[0] - b[0]); const n = Math.min(cap, L.length);
      for (let j = 0; j < n; j++) {
        const [, c, i] = L[j];
        im.instanceMatrix.array.set(c.home.subarray(i * 16, i * 16 + 16), j * 16); im.instanceColor.array.set(c.lo.instanceColor.array.subarray(i * 3, i * 3 + 3), j * 3);
        c.lo.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); c.moved.push(i); c.lo.instanceMatrix.needsUpdate = true;
      }
      im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    });
  }
  update(cam) {
    this.sort(cam.position); this.pebbles?.update(cam.position);
    for (const c of this.chunks) { const d = Math.hypot(Math.max(Math.abs(cam.position.x - c.x) - c.h, 0), Math.max(Math.abs(cam.position.z - c.z) - c.h, 0)); c.mesh.material = d < c.reach ? this.mat : this.mfar; }
    for (const c of this.cells) {
      const d = Math.max(0, c.c.center.distanceTo(cam.position) - c.c.radius * 0.6);
      c.lo.visible = d < c.far;
      c.lo.castShadow = d < 50 && (!c.small || this.q.detail > 0);
    }
  }
  dispose() { this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); }); this.mat.dispose(); this.mfar.dispose(); this.mdrift?.dispose(); this.field?.tex?.dispose(); }
}

// The hull is loose, so its shadow is cast from a shrunken copy.
function casterDepth(k) {
  if (T.mats['d' + k]) return T.mats['d' + k];
  const c = T.rockInfo[k].c, m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 cc = vec3(${c.map(glf).join(',')}); vec3 transformed = cc + (position - cc) * 0.84;`); };
  m.customProgramCacheKey = () => 'rockdepth' + k;
  return (T.mats['d' + k] = m);
}
const rockMaterial = (k, traced) => (T.mats[k + (traced ? 't' : 'f')] ||= rockMat(k, traced));
// Gravel-sized stones that fill the ground around the camera, fixed to the world as it moves.
class Pebbles {
  constructor(G, S, n) {
    this.G = G; this.S = S; this.span = 28; this.at = new THREE.Vector3(1e9, 0, 0);
    const dens = clamp(G.T.B.rocks, 0.3, 1.5); this.n = Math.round((n * dens) / 2 / 1.5) + 10;
    this.N = makeNoise(G.T.seed + 3);
    this.meshes = [1, 3].map((k) => { const im = new THREE.InstancedMesh(T.rocks[k * 3 + 2], rockMaterial(k, 'pebble'), this.n); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.group.add(im); return im; });
    this.keep = S.shapes.filter((s) => !s.rock);
  }
  update(cam) {
    if (this.at.distanceToSquared(cam) < 9) return;
    this.at.copy(cam);
    const Tr = this.G.T, cell = this.span / Math.sqrt(this.n * 2), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    const cnt = [0, 0], R = this.span / 2;
    if (cam.y - Tr.at(cam.x, cam.z) > 30) { for (const m of this.meshes) m.count = 0; return; }
    for (let j = Math.floor((cam.z - R) / cell); j <= (cam.z + R) / cell; j++) for (let i = Math.floor((cam.x - R) / cell); i <= (cam.x + R) / cell; i++) {
      let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); const r = () => { h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
      const x = (i + r()) * cell, z = (j + r()) * cell, k = r() < 0.5 ? 0 : 1, u = r(), yaw = r() * 6.28;
      const d = Math.hypot(x - cam.x, z - cam.z); if (d > R || cnt[k] >= this.n) continue;
      if (this.N(x * 0.08, z * 0.08) + r() * 0.8 < 0.1) continue;
      if (this.keep.length && Math.abs(x - this.S.bound.x) < 120 && blocked(x, z, 0.3, this.keep)) continue;
      const s = 0.06 + u * u * u * 0.22;
      E.set(u, yaw, 0); M.compose(V.set(x, Tr.at(x, z) - s * 0.05, z), Q.setFromEuler(E), Sc.set(s, s, s));
      this.meshes[k].setMatrixAt(cnt[k]++, M);
    }
    this.meshes.forEach((m, k) => { m.count = cnt[k]; m.instanceMatrix.needsUpdate = true; });
  }
}

// Many small dark stones placed by the caller.
export function rockFieldMesh(k, n) {
  const traced = TIER.n >= 2, im = new THREE.InstancedMesh(T.rocks[k * 3 + (traced ? 0 : 1)], rockMaterial(k, traced), n), c = new THREE.Color(0.32, 0.3, 0.32);
  for (let i = 0; i < n; i++) im.setColorAt(i, c);
  if (traced) im.customDepthMaterial = casterDepth(k);
  im.castShadow = im.receiveShadow = true;
  return im;
}
export function rockMesh(k, s) {
  k %= 4; const traced = TIER.n > 0;
  const m = new THREE.Mesh(T.rocks[k * 3 + (traced ? 0 : 1)], rockMaterial(k, traced)); m.scale.setScalar(s); m.receiveShadow = true; m.castShadow = true;
  if (traced) m.customDepthMaterial = casterDepth(k);
  return m;
}

// Footprints and tyre tracks. Near the camera on higher settings they are pressed into the traced ground;
// elsewhere they are drawn as a ribbon that follows the terrain.
export const TRACK = { tK: { value: null }, uK: { value: new THREE.Vector4(0, 0, 1, 0) } };
const TRACK_SPAN = 40;

export class Tracks {
  constructor(max = 1500) {
    this.max = max; this.n = 0;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.scale(2, 2);
    // left: boot print, right: tread
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 22, 13, 18, 0, 0, 7); g.ellipse(32, 48, 10, 11, 0, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.6; for (let y = 8; y < 60; y += 7) g.fillRect(10, y, 44, 2.5); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(70, 0, 52, 64); g.fillStyle = '#fff';
    for (let y = 0; y < 64; y += 16) { g.beginPath(); g.moveTo(70, y + 10); g.lineTo(96, y); g.lineTo(122, y + 10); g.lineTo(122, y + 16); g.lineTo(96, y + 6); g.lineTo(70, y + 16); g.fill(); }
    const t = new THREE.CanvasTexture(c);
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.uv = new Float32Array(max * 8);
    const idx = new Uint16Array(max * 6); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setDrawRange(0, 0);
    const vs = 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, uK: TRACK.uK, uReach: ENV.uReach, uFar: { value: 1 } }, vertexShader: vs, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      fragmentShader: `uniform sampler2D map; uniform vec4 uK; uniform float uReach, uFar; varying vec2 vUv; varying vec3 vW;
        void main(){ float a = texture2D(map, vUv).a * 0.38; if (uK.w > 0.0) a *= 1.0 - (1.0 - smoothstep(uK.w * 0.7, uK.w, distance(vW.xz, uK.xy + vec2(0.5, -0.5) / uK.z))) * (1.0 - smoothstep(uFar * 0.5, uFar * 0.7, distance(vW, cameraPosition) / uReach)); gl_FragColor = vec4(0.012, 0.004, 0.001, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.stamp = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: { map: { value: t } }, vertexShader: vs, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec3 vW; void main(){ gl_FragColor = vec4(texture2D(map, vUv).a); }' }));
    this.stamp.frustumCulled = false;
    const h = TRACK_SPAN / 2; this.cam = new THREE.OrthographicCamera(-h, h, h, -h, 1, 4000); this.cam.up.set(0, 0, -1);
    this.at = new THREE.Vector2(1e9, 1e9);
  }
  quad(G, x, z, yaw, w, l, kind) {
    const i = this.n++ % this.max, s = Math.sin(yaw), c = Math.cos(yaw);
    const P = [[-w, -l], [w, -l], [-w, l], [w, l]];
    P.forEach(([a, b], k) => { const px = x + a * c + b * s, pz = z - a * s + b * c; this.pos.set([px, G(px, pz) + 0.04, pz], i * 12 + k * 3); this.uv.set([kind * 0.5 + (a > 0 ? 0.5 : 0), b > 0 ? 1 : 0], i * 8 + k * 2); });
    this.dirty = true;
  }
  flush() { if (!this.dirty) return; this.dirty = false; this.stale = true; this.geo.attributes.position.needsUpdate = this.geo.attributes.uv.needsUpdate = true; this.geo.setDrawRange(0, Math.min(this.n, this.max) * 6); }
  // Redraws the map of pressed ground around a point.
  press(r, x, z) {
    if (TIER.n < 2 || !this.n) { TRACK.uK.value.w = 0; return; }
    const N = TIER.n >= 3 ? 1024 : 512;
    if (this.rt?.width !== N) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, format: THREE.RedFormat }); this.stale = true; }
    const cx = Math.round(x / 4) * 4, cz = Math.round(z / 4) * 4;
    if (this.stale || cx !== this.at.x || cz !== this.at.y) {
      this.stale = false; this.at.set(cx, cz);
      this.cam.position.set(cx, 2000, cz); this.cam.lookAt(cx, 0, cz); this.cam.updateMatrixWorld();
      const prev = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(this.stamp, this.cam); r.setRenderTarget(prev); r.setClearColor(cc, ca);
    }
    TRACK.tK.value = this.rt.texture; TRACK.uK.value.set(cx - TRACK_SPAN / 2, cz + TRACK_SPAN / 2, 1 / TRACK_SPAN, TRACK_SPAN / 2 - 4); this.mesh.material.uniforms.uFar.value = GROUND_REACH[TIER.n];
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); this.stale = true; TRACK.uK.value.w = 0; }
}
