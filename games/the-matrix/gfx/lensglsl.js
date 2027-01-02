// GLSL for the finer depth of field on desktop `high` and up. Near and far blur are gathered
// apart, bright points keep their energy and open into discs, and a band around the focus stays sharp.

import { HEAD, DEPTH } from './postshaders.js';

// dof: focus, scale, max coc (half-size pixels), exposure. band: metres sharp in front, behind.
const COC = /* glsl */`
uniform vec4 dof; uniform vec4 band;
float coc(float z){
  z = z < dof.x ? min(z + band.x, dof.x) : max(z - band.y, dof.x);
  return clamp(dof.y * (1.0 - dof.x / max(z, 0.05)), -dof.z, dof.z);
}
`;

export const LENS_PREP = HEAD + DEPTH + COC + /* glsl */`
uniform sampler2D tColor; uniform vec2 texel;
void main(){
  vec3 c[4]; float k[4]; float kmin = 1e3;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel;
    c[i] = min(safe(texture2D(tColor, uv).rgb) * dof.w, vec3(40.0));
    k[i] = coc(zAt(uv)); kmin = min(kmin, k[i]);
  }
  vec3 s = vec3(0.0); float w = 0.0, ks = 0.0;
  for (int i = 0; i < 4; i++) {
    // what is in focus does not leak into the blur beside it
    float wt = (kmin < -0.5 ? clamp(-k[i], 0.02, 1.0) : 0.02 + clamp(k[i], 0.0, 1.0)) / (1.0 + lum(c[i]) * 0.03);
    s += c[i] * wt; ks += k[i] * wt; w += wt;
  }
  gl_FragColor = vec4(s / w, kmin < -0.5 ? kmin : ks / w);
}`;

// Largest near and far blur in each tile of 8x8.
export const LENS_TILE = HEAD + /* glsl */`
uniform highp sampler2D tSrc;
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * 8, lim = textureSize(tSrc, 0) - 1;
  vec2 m = vec2(0.0);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    float k = texelFetch(tSrc, min(o + ivec2(x, y), lim), 0).a;
    m = max(m, vec2(-k, k));
  }
  gl_FragColor = vec4(m, 0.0, 1.0);
}`;
// Spread over the tiles that blur can reach.
export const LENS_DILATE = HEAD + /* glsl */`
uniform highp sampler2D tSrc; uniform float reach;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tSrc, 0) - 1;
  int n = int(ceil(reach / 8.0)); vec2 m = vec2(0.0);
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    if (abs(x) > n || abs(y) > n) continue;
    vec2 t = texelFetch(tSrc, clamp(p + ivec2(x, y), ivec2(0), lim), 0).rg;
    float d = length(max(abs(vec2(x, y)) - 1.0, 0.0)) * 8.0;
    m = max(m, t * step(vec2(d), t));
  }
  gl_FragColor = vec4(m, 0.0, 1.0);
}`;

// Out: rgb gathered light, premultiplied by a, the share of the pixel it replaces.
export const LENS_GATHER = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform highp sampler2D tTile; uniform vec2 texel; uniform vec4 gp; // gain of bright points, frame
void main(){
  vec4 c = texture2D(tSrc, vUv);
  vec2 tm = texelFetch(tTile, ivec2(gl_FragCoord.xy) / 8, 0).rg;
  // behind a blurred foreground the far layer is filled in from around it
  float own = c.a < 0.0 ? tm.y : c.a;
  float R = max(tm.x, own);
  if (R < 0.5) { gl_FragColor = vec4(0.0); return; }
  float rot = ign(gl_FragCoord.xy + gp.y) * 6.2831;
  vec2 d = vec2(cos(rot), sin(rot)); const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
  float fw = c.a < 0.0 ? 0.02 : 1.0;
  vec3 fs = c.rgb * fw, ns = vec3(0.0); float nw = 0.0, cover = 0.0;
  float area = R * R / float(TAPS);
  for (int i = 0; i < TAPS; i++) {
    float r = sqrt((float(i) + 0.5) / float(TAPS)) * R;
    vec4 s = textureLod(tSrc, vUv + d * r * texel, 0.0); d = turn * d;
    float bright = 1.0 + gp.x * smoothstep(0.8, 5.0, lum(s.rgb));
    if (s.a < -0.3) {
      float k = -s.a, m = clamp((k - r) * 0.7 + 0.5, 0.0, 1.0);
      // each sample stands for its share of the disc it came from
      float w = m * min(area / max(k * k, 1.0), 3.0);
      ns += s.rgb * w * bright; nw += w * bright; cover += w;
    } else {
      float k = c.a < 0.0 ? max(s.a, own * 0.5) : min(s.a, own * 2.0 + 0.5);
      float m = clamp((k - r) * 0.7 + 0.5, 0.0, 1.0) * bright;
      fs += s.rgb * m; fw += m;
    }
  }
  vec3 far = fs / fw;
  float na = clamp(cover * 1.15, 0.0, 1.0) * smoothstep(0.4, 1.5, tm.x);
  vec3 near = nw > 1e-4 ? ns / nw : far;
  float fb = smoothstep(0.4, 1.6, c.a) * (1.0 - na);
  gl_FragColor = vec4(near * na + far * fb, na + fb);
}`;

// Fills the gaps between samples.
export const LENS_FILL = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 texel;
void main(){
  vec4 c = texture2D(tSrc, vUv), s = c * 2.0;
  for (int i = 0; i < 4; i++) s += texture2D(tSrc, vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * 1.5 * texel);
  gl_FragColor = s / 6.0;
}`;

export const LENS_MIX = HEAD + DEPTH + COC + /* glsl */`
uniform sampler2D tColor, tDof; uniform highp sampler2D tTile; uniform vec2 texel; uniform vec2 full;
float farAt(vec2 o){ return smoothstep(0.3, 1.2, coc(zAt(vUv + o * full))); }
void main(){
  vec3 c = safe(texture2D(tColor, vUv).rgb);
  vec4 b = texture2D(tDof, vUv);
  float a = clamp(b.a, 0.0, 1.0);
  if (a > 0.002) {
    float k = coc(zAt(vUv));
    vec3 o = b.rgb / max(b.a, 1e-3) / dof.w;
    // an in-focus edge takes no blur from what lies behind it, and keeps its antialiasing
    if (k > -0.3) {
      float tn = texelFetch(tTile, min(ivec2(vUv / texel) / 8, textureSize(tTile, 0) - 1), 0).r;
      float own = smoothstep(0.3, 1.2, k);
      float around = (farAt(vec2(1, 0)) + farAt(vec2(-1, 0)) + farAt(vec2(0, 1)) + farAt(vec2(0, -1))) * 0.25;
      a *= max(own * 0.5 + around * 0.5, smoothstep(0.5, 1.5, tn));
    }
    c = mix(c, o, a);
  }
  gl_FragColor = vec4(c, 1.0);
}`;
