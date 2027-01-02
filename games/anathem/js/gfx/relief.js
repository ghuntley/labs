// Silhouette parallax occlusion mapping.
// Each fragment marches its view ray down into a height field. The ray may
// leave the solid before it strikes anything: through an exposed outer edge of
// a flat facet, or back out of a surface that curves away. Such fragments are
// discarded, so the outline of the mesh takes the shape of the relief.
// The same march toward the sun gives the relief its own shadows.

export const RELIEF_VERT = `
attribute vec4 aEdge; attribute vec4 aSurf; varying vec4 vEdge; varying vec4 vSurf;
`;
export const RELIEF_VMAIN = `
vEdge = aEdge; vSurf = aSurf;
if (aSurf.z > .5) vEdge.xyz = mat3(modelMatrix) * aEdge.xyz;
`;

export const RELIEF_FRAG = `
uniform vec4 uRelief;   // x depth (m), y reach (m), z shadow strength, w cavity strength
uniform float uReliefK; // global scale, eased off under load
float gEdge = 60.;      // metres to the nearest outer edge
vec3 gBevel = vec3(0.); // outward lean of the nearest edges
float gShade = 1.;      // sunlight reaching the struck point
float gCav = 1.;        // openness of the struck point
float gH = 1.;

// Screen-space frame of the fragment, used to carry any linear quantity along a direction in the surface.
vec3 fP1, fP2, fR1, fR2;
void frame(vec3 p1, vec3 p2) {
  fP1 = p1; fP2 = p2;
  vec3 n = cross(p1, p2); float d = dot(n, n); d = d > 1e-24 ? 1. / d : 0.;
  fR1 = cross(p2, n) * d; fR2 = cross(n, p1) * d;
}
vec2 along(vec3 w) { return vec2(dot(fR1, w), dot(fR2, w)); }

#ifdef SHAPED
varying vec4 vEdge; varying vec4 vSurf;
vec4 fE1, fE2;
float gExit = 1e9; float gBend = 0.; float gLump = 0.; vec3 gBroad = vec3(0., 1., 0.);
void shape(vec3 N, vec3 vt) {
  fE1 = dFdx(vEdge); fE2 = dFdy(vEdge);
  if (vSurf.z < .5) {
    vec2 a = along(vt); vec4 rate = fE1 * a.x + fE2 * a.y;
    float m = floor(vSurf.w + .5);
    for (int i = 0; i < 4; i++) {
      float d = vEdge[i];
      if (d > 30.) continue;
      vec3 g = fR1 * fE1[i] + fR2 * fE2[i];
      gEdge = min(gEdge, d);
      gBevel -= g * (1. - smoothstep(0., BEVEL, d));
      #ifdef CLIP
      if (mod(floor(m / exp2(float(i))), 2.) > .5 && rate[i] < -1e-4) gExit = min(gExit, max(d, 0.) / -rate[i]);
      #endif
    }
  } else if (vSurf.z > 1.5) {
    gBend = vEdge.w; gBroad = normalize(vEdge.xyz + 1e-5); gLump = 1.;
  } else {
    vec3 ax = vEdge.xyz - N * dot(vEdge.xyz, N); float l = length(ax), s = length(vt);
    float w = l > 1e-3 && s > 1e-4 ? dot(ax / l, vt / s) : .7; w *= w;
    gBend = mix(vSurf.y, vEdge.w, w);
  }
}
#else
float gExit = 1e9; float gBend = 0.; float gLump = 0.; vec3 gBroad = vec3(0., 1., 0.);
#endif

// Height lookup is supplied by the caller through RELIEF_AT(uv).
// Marches from uv along the ray. J maps a world offset to uv. Returns the struck uv.
// t: distance travelled. gone: the ray left the solid.
vec2 march(vec2 uv, mat2x3 Ji, vec3 V, vec3 N, float D, float lod, float steps, out float t, out float h, out bool gone) {
  float c = max(-dot(V, N), .02);
  vec3 vt = V + N * c; float s2 = dot(vt, vt);
  float tEnd = D / c, bend = gBend; gone = false;
  bool leaves = false;
  #ifdef CLIP
  if (gLump > .5 && bend > .05) { c = clamp(-dot(V, gBroad), .03, 1.); lod += 2.; }
  if (bend > .05) {
    float R = 1. / bend, tA = R * c;
    float deepest = R * (1. - sqrt(max(1. - c * c, 0.)));
    if (deepest < D) { tEnd = 2. * tA; leaves = true; }
    else { float q = R - D; tEnd = tA - sqrt(max(q * q - R * R * (1. - c * c), 0.)); }
  } else if (gExit < tEnd) { tEnd = gExit; leaves = true; }
  #else
  bend = 0.;
  #endif
  vec2 duv = vt * Ji;
  float dt = tEnd / steps, prev = 0., prevGap = (1. - RELIEF_AT(uv, lod)) * D;
  t = tEnd; h = 1.;
  if (prevGap <= .002 * D) { t = 0.; return uv; }
  for (int i = 1; i <= MAXSTEPS; i++) {
    if (float(i) > steps) break;
    float ti = dt * float(i);
    float z = c * ti;
    if (bend > .05) { float R = 1. / bend; z = R - sqrt(max(R * R - 2. * R * c * ti + ti * ti, 0.)); }
    float gap = (1. - RELIEF_AT(uv + duv * ti, lod)) * D - z;
    if (gap <= 0.) {
      float f = prevGap / max(prevGap - gap, 1e-6);
      #if REFINE > 0
      float lo = prev, hi = ti, gl = prevGap, gh = gap;
      for (int r = 0; r < REFINE; r++) {
        float tm = mix(lo, hi, clamp(gl / max(gl - gh, 1e-6), .15, .85));
        float zm = c * tm; if (bend > .05) { float R = 1. / bend; zm = R - sqrt(max(R * R - 2. * R * c * tm + tm * tm, 0.)); }
        float gm = (1. - RELIEF_AT(uv + duv * tm, lod)) * D - zm;
        if (gm > 0.) { lo = tm; gl = gm; } else { hi = tm; gh = gm; }
      }
      t = mix(lo, hi, gl / max(gl - gh, 1e-6));
      #else
      t = mix(prev, ti, f);
      #endif
      h = RELIEF_AT(uv + duv * t, lod);
      return uv + duv * t;
    }
    prev = ti; prevGap = gap;
  }
  if (leaves) gone = true;
  h = RELIEF_AT(uv + duv * t, lod);
  return uv + duv * t;
}

// Soft shadow cast by the relief itself.
float selfShadow(vec2 uv, float h, mat2x3 Ji, vec3 L, vec3 N, float D, float lod) {
  #if SHADESTEPS > 0
  float c = dot(L, N);
  if (c <= .02 || h > .97) return 1.;
  vec2 duv = (L - N * c) * Ji; float rise = (1. - h) * D, tEnd = min(rise / c, D * 8.);
  float occ = 0.;
  for (int i = 1; i <= SHADESTEPS; i++) {
    float f = (float(i) - .5) / float(SHADESTEPS), ti = tEnd * f * (f * .6 + .4);
    float over = (RELIEF_AT(uv + duv * ti, lod) - h) * D - c * ti;
    occ = max(occ, over / (D * .12 + ti * .25));
  }
  return 1. - clamp(occ, 0., 1.);
  #else
  return 1.;
  #endif
}
`;
