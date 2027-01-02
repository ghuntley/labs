// Parallax occlusion through a height field lying under a locally quadric shell.
// The shell is f(p) = n.p + p.K.p/2 + kn (n.p)^2 / 2 = 0, exact for planes, spheres and cylinders.
import { f } from './common.js';

export function reliefPars(T, K, o) {
  const [smin, smax] = T.steps;
  return /* glsl */`
#define SF_MAX ${smax}
// march state in the local frame (sfX, sfY, sfNg)
vec3 sfX, sfY;
vec3 sfKt = vec3(0.0); float sfKn = 0.0;      // kxx kxy kyy, normal term
float sfC = 1.0, sfQ = 0.0; vec2 sfDl = vec2(0.0);
vec2 sfMx = vec2(0.0), sfMy = vec2(0.0);       // tile offset per metre along sfX, sfY
${o.flank ? `vec2 sfFlank = vec2(0.0), sfCuv = vec2(0.0), sfCuv2 = vec2(0.0), sfTin = vec2(0.0); float sfFlankK = 0.0, sfCw = 0.0;   // slope at the hit along sfX, sfY; flank lookups` : ''}
${o.cut ? `vec4 sfEr = vec4(0.0); vec4 sfEk = vec4(0.0); vec4 sfEl = vec4(0.0); float sfRound = 0.0; vec4 sfArris = vec4(0.0); bool sfGone = false;` : ''}

float sfZ(float s){
  float g = sfC * s - 0.5 * sfQ * s * s;
  return 2.0 * g / (1.0 + sqrt(max(1.0 - 2.0 * sfKn * g, 0.0)));
}
vec2 sfLat(float s, float z){
  vec2 p = sfDl * s;
  return p + z * vec2(sfKt.x * p.x + sfKt.y * p.y, sfKt.y * p.x + sfKt.z * p.y);
}
vec2 sfAt(vec2 uv, float s, float z){ vec2 l = sfLat(s, z); return uv + sfMx * l.x + sfMy * l.y; }

float sfField(vec2 uv, float s, out float z){
  z = sfZ(s);
  vec2 q = sfAt(uv, s, z);
  float h = sfRawH(q, sfLod);
  ${o.cut ? `if (sfRound > 0.0) {
    // Both faces of a convex edge fall back to one rounded profile, so their fields meet.
    vec4 d = mix(vec4(1e3), (vSf0 + sfEr * s) / sfDepth, sfEl);
    float e = min(min(d.x, d.y), min(d.z, d.w));
    float r = sfRound;
    float t = 1.0 - sfSat(e / max(r, 1e-3));
    h = min(h, 1.0 - r * (1.0 - sqrt(max(1.0 - t * t, 0.0))));
  }` : ''}
  return max(h, sfLevel);
}

// Returns distance travelled. Sets sfHit.
float sfMarch(vec2 uv, float sEnd, bool open, float n){
  float z; float g0 = 1.0 - sfField(uv, 0.0, z);
  if (g0 <= 0.002) { sfHit = 1.0; return 0.0; }
  float ds = sEnd / n, s0 = 0.0, s1 = 0.0, g1 = g0;
  float j = sfJit >= 0.0 ? (sfJit - 0.5) * ${f(K.jitter)} : 0.0;
  bool hit = false;
  int cnt = int(n);
  for (int i = 1; i <= cnt; i++) {
    s1 = float(i) >= n ? sEnd : (float(i) + j) * ds;
    float h = sfField(uv, s1, z);
    g1 = 1.0 - z / sfDepth - h;
    if (g1 <= 0.0) { hit = true; break; }
    s0 = s1; g0 = g1;
  }
  if (!hit) {
    ${o.cut ? 'if (open) { sfGone = true; return sEnd; }' : ''}
    g1 = min(g1, 0.0);
  }
  for (int i = 0; i < ${T.refine} + int(sfG[4].w); i++) {
    float m = mix(s0, s1, clamp(g0 / max(g0 - g1, 1e-5), 0.2, 0.8));
    float h = sfField(uv, m, z);
    float gm = 1.0 - z / sfDepth - h;
    if (gm > 0.0) { s0 = m; g0 = gm; } else { s1 = m; g1 = gm; }
  }
  float s = mix(s0, s1, sfSat(g0 / max(g0 - g1, 1e-5)));
  sfHit = sfSat(1.0 - sfZ(s) / sfDepth);
  return s;
}

// Sets up and runs the march. D: unit ray. Returns tile offset; moves sfP and bends sfNg on curves.
void sfRelief(vec3 D, float dist, vec2 texN, float curvAllow){
  float depth = sfM[3].x * sfG[0].z, reach = sfM[3].y;
  if (depth <= 0.0 || dist >= reach) return;
  if (vSf2.w > 0.0) depth = min(depth, max(vSf2.w * ${f(K.depthPerWidth)}, 0.002));
  if (sfKn > 0.0) depth = min(depth, ${f(K.depthPerRadius)} / sfKn);
  float c = -dot(D, sfNg);
  float px = max(sfG[0].y * dist, 1e-6);
  float shift = depth * sqrt(max(1.0 - c * c, 0.0)) / px;
  float amt = (1.0 - smoothstep(reach * ${f(1 - K.fadeShare)}, reach, dist)) * smoothstep(${f(T.fadePx)}, ${f(T.fadePx * 3)}, shift + depth * 0.25 / px);
  if (amt <= 0.01) return;
  sfAmt = amt; sfDepth = depth * amt;

  vec2 a = sfDx * texN, b = sfDy * texN;
  float la = dot(a, a), lb = dot(b, b);
  sfLod = max(0.5 * log2(max(max(sqrt(la * lb), max(la, lb) / 16.0), 1e-8)) + ${f(T.lodBias)}, 0.0);

  sfDl = vec2(dot(D, sfX), dot(D, sfY));
  sfMx = sfMap(sfX); sfMy = sfMap(sfY);
  float cutK = 0.0;
  ${o.cut ? `cutK = sfM[16].w * (1.0 - smoothstep(sfM[20].z * ${f(1 - K.cutFade)}, max(sfM[20].z, 0.01), dist)) * smoothstep(0.3, 0.8, amt);` : ''}

  bool open = false; float sEnd;
  float qt = sfKt.x * sfDl.x * sfDl.x + 2.0 * sfKt.y * sfDl.x * sfDl.y + sfKt.z * sfDl.y * sfDl.y;
  if (sfKn > 0.0 && qt > 1e-5) {
    sfC = max(c, 1e-3);
    sfQ = qt + sfKn * sfC * sfC;
    float gT = sfDepth - 0.5 * sfKn * sfDepth * sfDepth;
    float disc = sfC * sfC - 2.0 * sfQ * gT;
    float allow = sfSat((curvAllow - 0.2) / 0.8) * cutK;
    if (disc < 0.0 && (sfC * sfC / (2.0 * sfQ)) < gT * allow) {
      open = true; sEnd = min(2.0 * sfC / sfQ, sfDepth * 40.0);
    } else {
      if (disc < 0.0 || c < ${f(1 / K.maxSlope)}) {
        // no way out here: bend the ray and flatten the shell until it must land
        sfC = max(c, ${f(1 / K.maxSlope)});
        sfQ = min(qt + sfKn * sfC * sfC, 0.9 * sfC * sfC / (2.0 * gT));
        disc = sfC * sfC - 2.0 * sfQ * gT;
      }
      sEnd = 2.0 * gT / (sfC + sqrt(max(disc, 0.0)));
    }
  } else {
    sfQ = 0.0; sfKn = 0.0; sfKt = vec3(0.0);
    if (c <= 1e-4) { sfAmt = 0.0; return; }
    sfC = max(c, ${f(1 / K.maxSlope)});
    ${o.cut ? `if (cutK > 0.0 && vSf2.w > 0.0) {
      sfEl = step(vSf1, vec4(4.0));
      sfEk = vSf1 * sfEl;
      vec4 near = sfEl * step(vSf0, vec4(sfDepth * 24.0));
      if (dot(near, near) > 0.0) {
        // Close to an edge the true ray is followed, so that only rays that really leave the solid are cut.
        float nearest = min(min(mix(1e3, vSf0.x, near.x), mix(1e3, vSf0.y, near.y)), min(mix(1e3, vSf0.z, near.z), mix(1e3, vSf0.w, near.w)));
        sfC = mix(max(c, 0.03), sfC, smoothstep(sfDepth * 12.0, sfDepth * 24.0, nearest));
        sfRound = sfM[5].w * cutK;
      } else sfEl = vec4(0.0);
    }` : ''}
    sEnd = sfDepth / sfC;
    ${o.cut ? `if (dot(sfEl, sfEl) > 0.0) {
      vec4 rate = sfEr + sfEk * sfC;
      float lim = sfDepth * max(cutK, 0.05) / sfC;
      for (int i = 0; i < 4; i++) if (sfEl[i] > 0.5 && rate[i] < -1e-4) {
        float se = max(vSf0[i], 0.0) / -rate[i];
        if (se < sEnd && se < lim) { sEnd = se; open = true; }
      }
    }` : ''}
  }
  vec2 span = (sfMx * sfDl.x + sfMy * sfDl.y) * sEnd;
  float texels = length(span * texN) / exp2(sfLod);
  float travelPx = length(sfDl) * sEnd * max(c, 0.25) / px;
  float n = floor(clamp(min(${f(smin)} + max(travelPx, shift * amt) / ${f(T.pxPerStep)}, 3.0 + texels * 0.7), 3.0, float(SF_MAX)) + 0.5);
  if (open) n = max(n, ${f(Math.min(smax, 12))});
  sfLod += max(log2(max(texels / n, 1.0)) - ${f(K.stepTexels)}, 0.0);

  float s = sfMarch(sfUv, sEnd, open, n);
  float z = sfZ(s);
  ${o.cut ? `if (sfRound > 0.0) {
    // follow the rounded arris with the shading normal, and shadow from the unrounded field
    vec4 d = mix(vec4(1e3), (vSf0 + sfEr * s) / sfDepth, sfEl);
    vec4 tt = 1.0 - clamp(d / sfRound, 0.0, 1.0);
    float raw = sfRawH(sfAt(sfUv, s, z), sfLod);
    if (raw > sfHit + 0.01) {
      vec4 sl = min(tt / sqrt(max(1.0 - tt * tt, vec4(0.08))), vec4(1.2));
      sfArris = sl;
      sfHit = max(sfHit, raw);
    }
  }` : ''}
  vec2 l = sfLat(s, z);
  sfUv += sfMx * l.x + sfMy * l.y;
  sfTravel = s;
  ${o.flank ? `sfCuv = sfUv; sfCuv2 = sfUv; sfTin = sfUv;
  if (sfHit < 0.97 && sfM[21].z > 0.0) {
    // A top-down texture smears down steep flanks. Flanks are textured by unrolling the face over them
    // along each axis of the frame and blending the two; unrolling along the local slope would swirl.
    float tpm = texN.x * max(length(sfMx), 1e-4);
    float e = max(sfDepth * 0.35, 2.0 / tpm * exp2(sfLod));
    vec2 ex = sfMx * e, ey = sfMy * e; float lod = max(sfLod + 1.0, log2(max(e * tpm, 1.0)) - 0.5);
    sfFlank = vec2(sfRawH(sfUv + ex, lod) - sfRawH(sfUv - ex, lod), sfRawH(sfUv + ey, lod) - sfRawH(sfUv - ey, lod)) * (sfDepth / (2.0 * e));
    float sl = length(sfFlank);
    float top = mix(sfM[10].z, sfM[10].w, 0.3);
    float drop = max(top - sfHit, 0.0) * sfDepth;
    sfFlankK = smoothstep(0.3, 0.65, sl) * smoothstep(0.0, 0.1, drop / sfDepth + 0.04) * sfM[21].z * amt;
    if (sfFlankK > 0.0) {
      vec2 sg = vec2(sfFlank.x < 0.0 ? -1.0 : 1.0, sfFlank.y < 0.0 ? -1.0 : 1.0);
      // The lookup starts inside the face and walks outward as it descends, the same way the flank runs,
      // so the two motions add up. Walking inward would cancel the flank's own run and smear again.
      float run = sfDepth * 1.5 - drop * 0.75;
      sfCuv = sfUv + sfMx * sg.x * run; sfCuv2 = sfUv + sfMy * sg.y * run;
      vec2 w = abs(sfFlank) / sl; w *= w; w *= w;
      sfCw = w.y / max(w.x + w.y, 1e-5);
      sfTin = sfUv + (sfMx * sfFlank.x + sfMy * sfFlank.y) / sl * (sfDepth * 0.6 + drop * 0.8);
    }
  }` : ''}
  ${o.cut ? 'sfE0 = vSf0 + sfEr * s;' : ''}
  if (sfKn > 0.0) {
    vec2 bend = vec2(sfKt.x * l.x + sfKt.y * l.y, sfKt.y * l.x + sfKt.z * l.y);
    sfBend = sfX * bend.x + sfY * bend.y;
  }
  sfShK = sfM[3].z * amt * (1.0 - smoothstep(reach * ${f(K.shadowFade * 0.6)}, reach * ${f(K.shadowFade)}, dist));
}
`;
}

export function shadowPars(T, K, o) {
  if (!o.pom || !T.shadowSteps) return 'float sfShadow(vec3 L){ return 1.0; }\n';
  return /* glsl */`
// Visibility of a light toward L from the point the view ray reached.
float sfShadow(vec3 L){
  if (sfShK <= 0.01 || sfHit > 0.97) return 1.0;
  float nl = dot(L, sfN0);
  if (nl <= 0.02) return 1.0;
  vec2 full = sfMap(L - sfN0 * nl) * (sfDepth / max(nl, ${f(1 / K.shadowMaxSlope)}));
  float room = 1.0 - sfHit, occ = 0.0, lod = sfLod + 0.5;
  float j = sfJit >= 0.0 ? fract(sfJit + 0.618) : 0.5;
  for (int i = 0; i < ${T.shadowSteps} + int(sfG[4].w); i++) {
    float u = (float(i) + 0.25 + 0.5 * j) / ${f(T.shadowSteps)};
    float rise = room * u * (0.4 + 0.6 * u) + 0.012;
    float over = sfRawH(sfUv + full * rise, lod) - (sfHit + rise) - 0.01;
    // penumbra widens with distance from the receiver
    occ = max(occ, over * ${f(K.shadowSoft)} / (0.5 + rise * 3.0));
  }
  return 1.0 - sfSat(occ) * sfShK * smoothstep(0.02, 0.15, nl);
}
`;
}
