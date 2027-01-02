// Scene-linear fire colours, chosen for how they land after ACES tone mapping.
export const FIRE_GLSL = `vec3 fireRamp(float h){
  h = clamp(h, 0., 1.2);
  vec3 c = mix(vec3(.25, .008, 0.), vec3(.9, .06, 0.), smoothstep(0., .3, h));
  c = mix(c, vec3(1.7, .17, 0.), smoothstep(.25, .6, h));
  c = mix(c, vec3(2.6, .5, .005), smoothstep(.55, .9, h));
  return mix(c, vec3(4., 1.7, .08), smoothstep(.85, 1.2, h));
}
`;
// Keeps big flames from hiding the hero. uClear: xyz the hero's middle, w radius (0 = off).
// uClear2: x share of flame left in front of the hero, y and z distances over which flame near the lens fades in.
export const CLEAR_GLSL = `uniform vec4 uClear, uClear2;
float clearAt(vec3 w){
  vec3 d = w - cameraPosition; float dist = length(d);
  float k = smoothstep(uClear2.y, uClear2.z, dist);
  if (uClear.w > 0.) {
    vec3 h = uClear.xyz - cameraPosition; float L = length(h); h /= max(L, 1e-3);
    float t = dot(d, h);
    if (t < L + uClear.w * .6) {
      float r = length(d - h * t) / max(uClear.w * clamp(t / L, .35, 1.2), 1e-3);
      k *= mix(uClear2.x, 1., max(smoothstep(.7, 1.7, r), smoothstep(L, L + uClear.w * .6, t)));
    }
  }
  return k;
}
`;

// Opacity left to a standing fire at `p` when it burns well in front of the hero `h` as seen from `c`.
// Fires beside the hero, such as a campfire they sit at, stay whole.
export function sightClear(c, h, r, p, size, keep = .25, k = 1) {
  let hx = h[0] - c[0], hy = h[1] - c[1], hz = h[2] - c[2]; const L = Math.hypot(hx, hy, hz); if (L < 1e-3) return 1;
  hx /= L; hy /= L; hz /= L;
  const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2], t = dx * hx + dy * hy + dz * hz, gap = L - t;
  if (t <= 0 || gap < r * 1.5) return 1;
  const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const off = Math.max(0, Math.hypot(dx - hx * t, dy - hy * t, dz - hz * t) - size * .4) / (r * Math.max(.35, t / L));
  return 1 - (1 - keep) * k * (1 - ss(.8, 1.8, off)) * ss(r * 1.5, r * 2.5, gap);
}
