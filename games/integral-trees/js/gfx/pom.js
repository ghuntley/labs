// Silhouette parallax occlusion mapping.
// The view ray is marched through a height field laid over the surface. The field bends with the
// curvature of the surface beneath it, so a grazing ray that passes over the relief without meeting
// it is discarded, and the outline of the object takes the shape of the relief.

export const POM_HEAD = `
uniform sampler2D tHeight; uniform vec4 uPom; // depth (in uv), steps, fade distance, self-shadow
vec2 pomUv = vec2(0.); vec2 pomDx = vec2(0.); vec2 pomDy = vec2(0.); float pomShade = 1.; float pomH = 1.; float pomCav = 1.;

float pomHeight(vec2 uv){ return textureGrad(tHeight, uv, pomDx, pomDy).r; }

// Marches from uv along a ray. After t units of travel the ray has moved duv*t across the surface
// and lies t - bend*t*t below the bent shell, in units of the relief depth.
// Returns false when the ray leaves through the silhouette.
bool pomMarch(vec2 uv, vec2 duv, float bend, float steps){
  bool exits = bend > .25;
  float tMax = exits ? 1./bend : bend > 1e-4 ? (1. - sqrt(1. - 4.*bend))/(2.*bend) : 1.;
  // Rays that skim the shell cross a lot of ground, so they get more steps.
  if (bend > .08) steps = min(64., steps*(1. + min(bend*3., 1.)));
  float dt = tMax/steps, t = 0., prev = 0., prevGap = 1. - pomHeight(uv), gap = prevGap;
  vec2 at = uv; bool hit = prevGap <= .002;
  if (!hit) for (int i = 0; i < 64; i++) {
    if (float(i) >= steps) break;
    prev = t; prevGap = gap; t += dt; at = uv + duv*t;
    gap = (1. - pomHeight(at)) - (t - bend*t*t);
    if (gap <= 0.) { hit = true; break; }
  }
  if (!hit && exits) return false;
  if (hit && t > 0.) {
    float a = prev, b = t, ga = prevGap, gb = gap;
    for (int i = 0; i < 5; i++) {
      float m = .5*(a+b), g = (1. - pomHeight(uv + duv*m)) - (m - bend*m*m);
      if (g > 0.) { a = m; ga = g; } else { b = m; gb = g; }
    }
    t = mix(a, b, clamp(ga/max(ga-gb, 1e-4), 0., 1.)); at = uv + duv*t;
  }
  pomUv = at; pomH = pomHeight(at);
  return true;
}

// Soft shadow cast by the relief itself toward the light.
float pomShadow(vec2 uv, vec2 luv){
  float h0 = pomH, s = 1.;
  for (int i = 1; i <= 10; i++) {
    float t = float(i)/10.*(1.-h0);
    float h = pomHeight(uv + luv*t);
    s = min(s, 1. - clamp((h - (h0+t))*9., 0., 1.)*(1.-float(i)/13.));
  }
  return s;
}

void pomLight(vec3 gu, vec3 gv, vec3 N, vec3 L, float D, float fade){
  pomCav = mix(1., .45+.55*smoothstep(0., .85, pomH), fade);
  float lc = dot(N, L);
  if (uPom.w > 0. && lc > .03) { vec3 lp = (L - N*lc)*(D/max(lc, .12)); pomShade = mix(1., .25+.75*pomShadow(pomUv, vec2(dot(gu, lp), dot(gv, lp))), fade); }
}

// uv change per metre along the surface. False when the frame is degenerate.
bool pomFrame(vec3 px, vec3 py, out vec3 gu, out vec3 gv){
  vec3 fn = normalize(cross(px, py));
  vec3 a = cross(py, fn), b = cross(fn, px); float det = dot(px, a);
  gu = gv = vec3(0.);
  if (abs(det) < 1e-14) return false;
  gu = (a*pomDx.x + b*pomDy.x)/det; gv = (a*pomDx.y + b*pomDy.y)/det;
  return true;
}

// General surfaces. P, N: view-space position and normal. L: view-space light direction.
void pomSurface(vec2 uv, vec3 P, vec3 N, vec3 L){
  pomUv = uv; pomDx = dFdx(uv); pomDy = dFdy(uv);
  vec3 px = dFdx(P), py = dFdy(P), nx = dFdx(N), ny = dFdy(N);
  float dist = length(P);
  float fade = 1. - smoothstep(uPom.z*.6, uPom.z, dist);
  if (fade <= 0. || uPom.y < 1.) return;
  vec3 gu, gv; if (!pomFrame(px, py, gu, gv)) return;
  float scale = sqrt(max(length(gu)*length(gv), 1e-10));
  float D = uPom.x*fade/scale; // metres
  vec3 V = -P/dist; float c = dot(N, V);
  if (c <= 0.) return;
  vec3 tang = N*c - V; float tl = length(tang);
  float k = max(0., (dot(nx, px) + dot(ny, py))/max(dot(px, px) + dot(py, py), 1e-12));
  k = min(k, .3/max(D, 1e-5));
  // Curved surfaces keep the true grazing angle so that the silhouette can be cut; flat ones are limited.
  float cc = max(c, mix(.18, .04, smoothstep(.003, .03, k*D)));
  vec3 per = tang*(D/cc);
  vec2 duv = vec2(dot(gu, per), dot(gv, per));
  float x = tl*D/cc; float bend = .5*k*x*x/D;
  float steps = floor(mix(uPom.y, uPom.y*.35, c)*(.5+.5*fade));
  if (!pomMarch(uv, duv, bend, max(steps, 4.))) discard;
  pomLight(gu, gv, N, L, D, fade);
}
`;

// Relief depth of each surface as a share of one texture repeat.
export const RELIEF = { bark: 0.06, trunk: 0.09, bark2: 0.05, roots: 0.06, moss: 0.04, rock: 0.07, lichen: 0.07, planks: 0.025, wood: 0.012, thatch: 0.06, bamboo: 0.035,
  linen: 0.006, leather: 0.008, metal: 0.008, rust: 0.012, grass: 0.03, soil: 0.03, coral: 0.04, knit: 0.012, hull: 0.012, hide: 0.006, flesh: 0.02, chitin: 0.025, weave: 0.035, canopy: 0.1, canopydry: 0.1 };
