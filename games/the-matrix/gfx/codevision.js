// Code vision: the world redrawn as falling glyphs. A full-screen pass rebuilds position and
// normal from depth, so no material carries this code and every surface takes part.
import * as THREE from '../vendor/three.module.min.js';

// 8x8 atlas of invented kana-like glyphs. R = stroke, G = soft halo.
export function glyphAtlas(cell = 48) {
  const N = cell * 8, d = new Uint8Array(N * N * 4);
  let s = 1999; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const X = [0.24, 0.5, 0.76], Y = [0.2, 0.38, 0.56, 0.8];
  for (let g = 0; g < 64; g++) {
    const seg = [], L = (a, b, c, e) => seg.push([a, b, c, e]);
    const kind = g % 6, top = pick([0.2, 0.26]), mid = pick([0.42, 0.48]);
    if (kind === 0) { L(0.24, top, 0.76, top); L(0.76, top, 0.7, 0.55); L(0.7, 0.55, 0.4, 0.82); if (rnd() < 0.6) L(0.3, mid, 0.6, mid); }
    else if (kind === 1) { L(0.22, 0.34, 0.78, 0.34); L(0.52, 0.16, 0.52, 0.84); L(0.5, 0.38, 0.24, 0.72); if (rnd() < 0.5) L(0.52, 0.84, 0.42, 0.76); }
    else if (kind === 2) { L(0.26, 0.24, 0.4, 0.34); L(0.24, 0.46, 0.38, 0.54); L(0.3, 0.8, 0.6, 0.66); L(0.6, 0.66, 0.78, 0.36); }
    else if (kind === 3) { L(0.26, 0.26, 0.74, 0.26); L(0.74, 0.26, 0.74, 0.76); L(0.26, 0.76, 0.74, 0.76); if (rnd() < 0.6) L(0.26, 0.26, 0.26, 0.76); if (rnd() < 0.5) L(0.3, 0.5, 0.72, 0.5); }
    else if (kind === 4) { L(0.46, 0.16, 0.26, 0.46); L(0.4, 0.3, 0.76, 0.3); L(0.62, 0.3, 0.58, 0.6); L(0.58, 0.6, 0.38, 0.84); if (rnd() < 0.5) L(0.4, 0.5, 0.6, 0.62); }
    else { L(0.7, 0.2, 0.3, 0.3); L(0.22, 0.5, 0.78, 0.5); L(0.5, 0.26, 0.5, 0.6); L(0.5, 0.6, 0.32, 0.84); }
    if (rnd() < 0.45) { const x = pick(X), y = pick(Y); L(x, y, x + (rnd() - 0.5) * 0.3, Math.min(0.84, y + 0.14)); }
    const flip = rnd() < 0.7, ox = (g % 8) * cell, oy = Math.floor(g / 8) * cell;
    for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) {
      let u = (i + 0.5) / cell; const v = (j + 0.5) / cell; if (flip) u = 1 - u;
      let best = 9;
      for (const [ax, ay, bx, by] of seg) {
        const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(u - ax - dx * t, v - ay - dy * t));
      }
      const o = ((oy + j) * N + ox + i) * 4;
      d[o] = 255 * Math.max(0, Math.min(1, (0.065 - best) * cell * 0.8));
      d[o + 1] = 255 * Math.exp(-best * 11) * Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 8);
      d[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, N, N);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export const CODE_FRAG = /* glsl */`
uniform sampler2D tColor, tGlyph, tExp;
uniform mat4 camWorld;
uniform vec4 cp;    // amount, time, 1/exposure, exposure
uniform vec4 cp2;   // texel xy, overlay, rows of rain
vec3 W(vec2 uv, float z){ return (camWorld * vec4(vpos(uv, z), 1.0)).xyz; }
// p in cells, y down. returns (body, head, mask)
vec3 rain(vec2 p, float lod, float seed, float base){
  vec2 id = floor(p), f = fract(p);
  float col = id.x + seed * 31.0;
  float h = h12(vec2(col, 1.3)), h2 = h12(vec2(col, 7.1));
  float per = 26.0 + floor(h2 * 40.0);
  float head = cp.y * (5.0 + h * 11.0) + h * 97.0;
  float d = mod(head - id.y, per);
  float len = 10.0 + h2 * 22.0;
  float tr = clamp(1.0 - d / len, 0.0, 1.0);
  float ch = h12(id + seed);
  float tick = floor(cp.y * (ch > 0.85 ? 7.0 : 0.3 + ch) + ch * 10.0);
  float g = floor(h12(id * 1.7 + tick * 0.61 + seed) * 64.0);
  vec2 gl = textureLod(tGlyph, (vec2(mod(g, 8.0), floor(g / 8.0)) + f) / 8.0, lod).rg;
  float m = gl.r + gl.g * 0.35;
  float on = step(0.18, h12(vec2(col, 3.9)));
  float body = (base * (0.45 + 0.55 * ch) + tr * tr * 1.3 * on) * (0.75 + 0.25 * h12(id + floor(cp.y * 9.0 + ch * 7.0)));
  return vec3(body, step(d, 1.0) * on, m);
}
vec3 tint(vec3 r, float k){
  float e = r.x * k;
  vec3 c = vec3(0.03, 1.0, 0.16) * e * r.z;
  c += vec3(0.25, 0.9, 0.7) * r.z * smoothstep(0.9, 2.6, e) * 0.5;
  c += vec3(0.35, 0.9, 1.0) * r.y * r.z * (0.6 + k) * 0.9;
  return c;
}
void main(){
  vec4 src = texture2D(tColor, vUv);
  vec3 c = safe(src.rgb);
  float ex0 = cp.w * texelFetch(tExp, ivec2(0, 0), 0).r;
  float raw = textureLod(tDepth, vUv, 0.0).r;
  float z = linZ(raw);
  vec3 o = vec3(0.0);
  float rv = cp.x;
  if (raw >= 0.99999) {
    vec2 g = vec2(vUv.x * cam.z / cam.w, 1.0 - vUv.y) * cp2.w;
    o = tint(rain(g, 1.5, 3.0, 0.02), 0.5) * cp2.z;
  } else {
    vec3 P = vpos(vUv, z);
    vec2 dx = vec2(cp2.x, 0.0) * 1.5, dy = vec2(0.0, cp2.y) * 1.5;
    float zl = zAt(vUv - dx), zr = zAt(vUv + dx), zb = zAt(vUv - dy), zt = zAt(vUv + dy);
    vec3 ex = abs(zl - z) < abs(zr - z) ? P - vpos(vUv - dx, zl) : vpos(vUv + dx, zr) - P;
    vec3 ey = abs(zb - z) < abs(zt - z) ? P - vpos(vUv - dy, zb) : vpos(vUv + dy, zt) - P;
    vec3 nV = cross(ex, ey); float nL = dot(nV, nV); nV = nL > 1e-30 ? nV * inversesqrt(nL) : vec3(0.0, 0.0, 1.0);
    vec3 n = mat3(camWorld) * nV;
    vec3 wp = (camWorld * vec4(P, 1.0)).xyz;
    float chr = 1.0 - smoothstep(0.6, 0.9, src.a);
    float facing = clamp(dot(nV, normalize(-P)), 0.0, 1.0);
    float sh = lum(c) * ex0; sh = sh / (0.12 + sh);
    float edge = smoothstep(0.02, 0.12, max(max(abs(zl - z), abs(zr - z)), max(abs(zb - z), abs(zt - z))) / z);
    float pxm = z * cam.w * 2.0 * cp2.y; // metres per pixel
    vec3 an = abs(n);
    if (chr > 0.5) {
      // figures glow from within, wrapped in finer glyphs
      vec3 right = normalize(vec3(camWorld[0].x, 0.0, camWorld[0].z) + 1e-5);
      float sz = 0.022 * exp2(max(floor(log2(pxm * 7.0 / 0.022) + 0.5), 0.0));
      vec2 g = vec2(dot(wp, right), -wp.y) / vec2(sz * 0.8, sz);
      float lod = log2(max(pxm / sz * 48.0, 1.0));
      vec3 r = rain(g, lod, 11.0, 0.75);
      float rim = pow(1.0 - facing, 2.0);
      o = tint(r, 0.9 + sh * 1.2 + rim * 1.2);
      o += vec3(0.02, 0.8, 0.14) * (0.10 + 0.22 * facing * (0.4 + sh) + 0.5 * rim + 0.25 * edge);
    } else {
      bool flr = an.y > max(an.x, an.z);
      vec2 q = flr ? wp.xz : an.x > an.z ? vec2(wp.z * sign(n.x), -wp.y) : vec2(-wp.x * sign(n.z), -wp.y);
      float seed = flr ? 5.0 : an.x > an.z ? 1.0 : 2.0;
      float stretch = 1.0 / max(facing, 0.3);
      float lv = max(log2(pxm * 9.0 * sqrt(stretch) / 0.07), 0.0);
      float l0 = floor(lv), lf = smoothstep(0.6, 1.0, lv - l0);
      for (int i = 0; i < 2; i++) {
        float w = i == 0 ? 1.0 - lf : lf;
        if (w < 0.01) continue;
        float sz = 0.07 * exp2(l0 + float(i));
        vec2 g = q / vec2(sz * 0.8, sz * (flr ? 1.6 : 1.0));
        float lod = log2(max(pxm * stretch / sz * 48.0, 1.0)) - 0.5;
        vec3 r = rain(g, lod, seed + l0 + float(i), 0.28);
        o += w * tint(r, 0.10 + sh * 0.75);
      }
      o += vec3(0.01, 0.5, 0.1) * (0.012 + 0.05 * sh * sh + 0.10 * edge);
      o *= mix(1.0, 0.35, smoothstep(20.0, 120.0, z));
    }
    if (cp.x < 0.999) rv = smoothstep(0.0, 0.2, cp.x * 1.4 - h12(floor(wp.xz * 5.0)) * 0.4 - clamp(z / 50.0, 0.0, 0.8));
  }
  gl_FragColor = vec4(mix(c, o / max(ex0, 1e-4), rv), 1.0);
}`;
