// Depth of field of a fast lens. The frame is halved, the widest blur in each neighbourhood found,
// and light gathered over the disc of the aperture, so that bright points open into round highlights
// and what stands blurred in front spills over what is sharp behind.

// Halves the frame. rgb: colour. a: signed circle of confusion, negative in front of the focus.
export const bokehPre = (HEAD, COC, LIT) => HEAD + COC + LIT + `void main(){
  vec3 acc = vec3(0.0); float ws = 0.0, lo = 1.0, hi = -1.0; float cs[4]; vec3 c[4];
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uPx;
    float z = lin(texture2D(tDepth, uv).x); c[i] = lit(min(texture2D(tCol, uv).rgb, vec3(24.0)), uv, z);
    float k = coc(z); cs[i] = k; lo = min(lo, k); hi = max(hi, k);
  }
  float k = -lo > hi ? lo : hi;
  for (int i = 0; i < 4; i++) { float w = 1.0 / (0.05 + abs(cs[i] - k)); acc += c[i] * w; ws += w; }
  gl_FragColor = vec4(acc / ws, k); }`;

// The widest near and far blur in each tile of 8 x 8.
export const BOKEH_TILE = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx;
void main(){ vec2 m = vec2(0.0);
  for (int y = 0; y < 8; y += 2) for (int x = 0; x < 8; x += 2) {
    float c = texture2D(tCol, vUv + (vec2(float(x), float(y)) - 3.0) * uPx).a; m = max(m, vec2(-c, c)); }
  gl_FragColor = vec4(m, 0.0, 1.0); }`;
export const BOKEH_SPREAD = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uReach;
void main(){ vec2 m = vec2(0.0);
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec2 o = vec2(float(x), float(y)); if (length(max(abs(o) - 1.0, 0.0)) > uReach) continue;
    m = max(m, texture2D(tCol, vUv + o * uPx).rg); }
  gl_FragColor = vec4(m, 0.0, 1.0); }`;

// Gathers over the aperture. rgb: blurred colour. a: how much of it covers the sharp frame.
export const bokeh = N => `varying vec2 vUv; uniform sampler2D tCol, tTile; uniform vec2 uPx; uniform float uMax, uK, uJ;
void main(){
  vec4 c0 = texture2D(tCol, vUv); vec2 tile = texture2D(tTile, vUv).rg;
  float M = uMax * uK, R = max(tile.x, max(c0.a, 0.0)) * M;
  if (R < 0.5) { gl_FragColor = vec4(c0.rgb, abs(c0.a)); return; }
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJ * 5.588, vec2(0.06711056, 0.00583715)))) * 6.283;
  // toward the corners the barrel of the lens clips the disc
  vec2 off = (vUv - 0.5) * vec2(uPx.y / uPx.x, 1.0); float ol = length(off); vec2 od = off / max(ol, 1e-3); float cat = smoothstep(0.3, 1.0, ol) * 0.35;
  float r0 = abs(c0.a) * M;
  vec3 far = c0.rgb, near = vec3(0.0); float fw = 1.0, nw = 0.0, cover = 0.0;
  if (c0.a < 0.0) { near = c0.rgb; nw = 1.0; cover = 1.0; fw = 0.02; }
  for (int i = 0; i < ${N}; i++) {
    float f = sqrt((float(i) + 0.5) / ${N}.0), a = a0 + float(i) * 2.39996;
    vec2 d = vec2(cos(a), sin(a)) * f;
    d -= od * dot(d, od) * cat;
    float dist = f * R;
    vec4 s = texture2D(tCol, vUv + d * R * uPx);
    float rs = abs(s.a) * M;
    if (s.a < 0.0 && (s.a < c0.a || c0.a < 0.0)) { // in front
      float w = clamp(rs - dist + 0.5, 0.0, 1.0);
      near += s.rgb * w; nw += w; cover += w * min(1.0, R * R / max(rs * rs, 1.0));
      if (c0.a < 0.0) { far += s.rgb * 0.02; fw += 0.02; }
    } else { // behind: nothing spreads further than the blur of the nearer of the two
      float rr = c0.a < 0.0 ? max(rs, r0) : (s.a > c0.a ? min(rs, r0 * 2.0 + 1.0) : rs);
      float w = clamp(rr - dist + 0.5, 0.0, 1.0);
      far += s.rgb * w; fw += w;
    }
  }
  far /= fw;
  float nc = nw > 0.0 ? clamp(cover / ${N}.0 * (c0.a < 0.0 ? 2.0 : 1.6), 0.0, 1.0) : 0.0;
  vec3 col = nw > 0.0 ? mix(far, near / nw, nc) : far;
  gl_FragColor = vec4(col, max(max(c0.a, 0.0), nc * max(tile.x, 0.3)));
}`;

// Fills the gaps between samples.
export const BOKEH_FILL = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx;
void main(){ vec4 c = texture2D(tCol, vUv); if (c.a < 0.05) { gl_FragColor = c; return; }
  float r = 0.5 + c.a * 1.0; vec3 acc = c.rgb * 2.0; float ws = 2.0, a = c.a;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0) * r * uPx; vec4 s = texture2D(tCol, vUv + o);
    float w = clamp(1.0 - abs(s.a - c.a) * 3.0, 0.05, 1.0); acc += s.rgb * w; ws += w; a += s.a; }
  gl_FragColor = vec4(acc / ws, a / 5.0); }`;
