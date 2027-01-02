// Shading for built surfaces: silhouette parallax occlusion mapping with
// self-shadowing, weathering, edge wear, panel seams and surface imperfections.

// Shared frame: metres along the texture axes and the mapping back to uv.
export const FRAME = /* glsl */`
struct Frame { vec3 T; vec3 B; vec3 N; mat2 J; };
Frame frameOf(vec3 P, vec3 N, vec2 dx, vec2 dy) {
  vec3 q0 = dFdx(P), q1 = dFdy(P);
  float det = dx.x * dy.y - dy.x * dx.y;
  Frame f; f.N = N;
  if (abs(det) < 1e-14) { f.T = vec3(1., 0., 0.); f.B = vec3(0., 1., 0.); f.J = mat2(0.); return f; }
  vec3 du = (q0 * dy.y - q1 * dx.y) / det, dv = (q1 * dx.x - q0 * dy.x) / det;
  vec3 t = du - N * dot(N, du);
  f.T = t / max(length(t), 1e-8);
  f.B = cross(N, f.T); if (dot(f.B, dv) < 0.) f.B = -f.B;
  float a = dot(du, f.T), b = dot(dv, f.T), c = dot(dv, f.B);
  f.J = mat2(1. / max(a, 1e-5), 0., -b / max(a * c, 1e-8), 1. / max(c, 1e-5));
  return f;
}
`;

// uR: relief depth in metres, weathering, edge wear, seam spacing
// uPom: steps, range in metres, self-shadow steps, on
export const POM_PARS = /* glsl */`
uniform sampler2D tH;
// The march reads one fixed mip level, far cheaper than a filtered read per step.
float pomLod(vec2 dx, vec2 dy) { vec2 sz = vec2(textureSize(tH, 0)); vec2 a = dx * sz, b = dy * sz; return max(0., .25 * log2(max(dot(a, a) * dot(b, b), 1e-8))); }
float pomH(vec2 uv, float lod) { return textureLod(tH, uv, lod).r; }
`;

// Marches the view ray through the height field. On boxes a ray that leaves
// through a convex edge is dropped; on round shapes the shell curves away and a
// ray that escapes it is dropped. Both carve the outline.
export const pom = (carve, steps, shadow) => /* glsl */`
  vec2 puv = vMapUv; vec2 pdx = dFdx(vMapUv), pdy = dFdy(vMapUv);
  Frame fr = frameOf(-vViewPosition, normalize(vNormal), pdx, pdy);
  float pdist = length(vViewPosition);
  float pD = uR.x * (1. - smoothstep(uPom.y * .6, uPom.y, pdist)) * uPom.w;
  float pHit = 0.; float pShade = 1.;
  float pFoot = max(length(dFdx(vViewPosition)) + length(dFdy(vViewPosition)), 1e-5);
  ${carve ? 'pD = min(pD, vRim.z);' : ''}
  if (pD > .0008 && fr.J[0][0] > 0.) {
    vec3 rd = -vViewPosition / pdist;
    float dz = -dot(rd, fr.N);
    vec2 mv = vec2(dot(rd, fr.T), dot(rd, fr.B));
    float k = 0.; float tEnd = 1e5; bool open = false;
    ${carve ? `k = dot(vRim.xy, mv * mv);
    if (k > 1e-4) dz = max(dz - .14 * (1. - smoothstep(.1, .5, dz)), .03); else dz = max(dz, .12);
    {
      // a ray travelling outward through an edge leaves the solid there
      float ex = mv.x > 0. ? (pFree.y > .5 ? vEdge.y : 1e5) : (pFree.x > .5 ? vEdge.x : 1e5);
      float ey = mv.y > 0. ? (pFree.w > .5 ? vEdge.w : 1e5) : (pFree.z > .5 ? vEdge.z : 1e5);
      tEnd = min(ex / max(abs(mv.x), 1e-4), ey / max(abs(mv.y), 1e-4));
      // where the neighbouring face is in view, ease the relief off so the corner stays closed
      vec4 near = mix(vec4(1e3), vEdge, pFree);
      float inX = mv.x > 0. ? near.x : near.y, inY = mv.y > 0. ? near.z : near.w;
      pD *= mix(.25, 1., smoothstep(0., pD * 3., min(inX, inY)));
    }` : 'dz = max(dz, .1);'}
    float tMax = pD / dz;
    if (k > 1e-4) {
      float disc = dz * dz - 2. * k * pD;
      if (disc < 0.) { tMax = 2. * dz / k; open = true; } else tMax = (dz - sqrt(disc)) / k;
    }
    if (tEnd < tMax) { tMax = tEnd; open = true; }
    // fewer steps when the parallax covers few pixels
    float px = tMax * length(mv) / pFoot;
    float n = clamp(ceil(px * 1.2), 3., ${steps}.);
    float plod = pomLod(pdx, pdy);
    vec2 duv = fr.J * mv;
    if (px > .75 || open) {
    float st = tMax / n, t = 0., prev = 0., gap = 0., pgap = (1. - pomH(puv, plod)) * pD;
    bool hit = pgap <= 1e-5;
    for (int i = 0; i < ${steps}; i++) {
      if (hit || float(i) >= n) break;
      prev = t; t += st;
      float d = dz * t - .5 * k * t * t;
      gap = (1. - pomH(puv + duv * t, plod)) * pD - d;
      if (gap <= 0.) { hit = true; t = mix(prev, t, clamp(pgap / max(pgap - gap, 1e-6), 0., 1.)); }
      pgap = gap;
    }
    ${carve ? 'if (!hit && open) discard;' : ''}
    pHit = clamp(dz * t - .5 * k * t * t, 0., pD);
    puv += duv * t;
    ${shadow ? `#if NUM_DIR_LIGHTS > 0
    if (pHit > pD * .08) {
      vec3 L = directionalLights[0].direction; float lz = dot(L, fr.N);
      if (lz > .05) {
        vec2 luv = fr.J * vec2(dot(L, fr.T), dot(L, fr.B)) / max(lz, .2);
        float occ = 0.;
        for (int i = 1; i <= ${shadow}; i++) {
          float up = pHit * float(i) / ${shadow}.;
          float over = (pHit - up) - (1. - pomH(puv + luv * up, plod)) * pD;
          occ = max(occ, over / pD * (1. - float(i) / ${shadow + 2}.));
        }
        pShade = 1. - clamp(occ * 5., 0., .75);
      }
    }
    #endif` : ''}
    }
  }
`;

// Weathering, wear and seams. Runs after the normal is known.
// uAge: weathering, rustiness, edge wear for the whole set.
export const WEAR = (shaped, plain, seams) => /* glsl */`
  float wAO = 1.; float wFoot = length(fwidth(vW));
  {
    vec3 an = abs(vWN);
    vec2 wp = an.y > .7 ? vW.xz : vec2(an.x > an.z ? vW.z : vW.x, -vW.y);
    vec3 gr = texture2D(tGrime, wp * .11).rgb;
    vec3 gr2 = texture2D(tGrime, wp * .43 + .37).rgb;
    ${shaped ? 'float gr3 = texture2D(tGrime, wp * 1.7).b;' : ''}
    float age = uR.y * uAge.x;
    float wall = 1. - smoothstep(.5, .8, an.y);
    // grime gathers low on walls and in blotches; rain leaves streaks
    float foot = (1. - smoothstep(-.1, .5 + gr.r * 1.2, vW.y)) * step(-.3, vW.y) * wall;
    float streak = smoothstep(.45, .95, gr.g) * wall;
    float blot = smoothstep(.4, 1., gr.r * .65 + gr2.r * .35);
    // and settles first in the crevices
    float crev = clamp((1. - hm.g) * 2.5, 0., 1.);
    float dirt = clamp((foot * .5 + streak * .3 + blot * .3 + crev * .35) * age, 0., .65);
    vec3 soil = mix(vec3(.5, .45, .39), vec3(.62, .36, .2), uAge.y * metalnessFactor);
    diffuseColor.rgb *= mix(vec3(1.), soil, dirt);
    roughnessFactor = mix(roughnessFactor, .92, dirt * .6);
    metalnessFactor *= 1. - dirt * .6;
    // dust settles on upward faces
    float dust = smoothstep(.6, .95, vWN.y) * clamp(smoothstep(.35, .95, gr2.r * .5 + gr.r * .5) * .6 + crev * .5, 0., 1.) * age * .16;
    float lum = dot(diffuseColor.rgb, vec3(.33));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.1, 1., .86) * (lum * .9 + .03), dust);
    roughnessFactor = mix(roughnessFactor, .95, dust);
    ${shaped ? `
    vec2 fsz = vec2(vEdge.x + vEdge.y, vEdge.z + vEdge.w);
    if (fsz.x < 900. || pBevel > .5) {
      vec4 ed = mix(vec4(1e3), vEdge, pFree);
      float e = min(min(ed.x, ed.y), min(ed.z, ed.w));
      // chipped, rubbed edges
      float wid = clamp(min(fsz.x, fsz.y) * .06, .012, .07);
      float chip = gr3;
      float wear = (pBevel > .5 ? .55 : 1. - smoothstep(0., wid, e));
      wear = smoothstep(.45, .75, wear * (.15 + chip * 1.25)) * uR.z * uAge.z * (1. - smoothstep(.02, .08, wFoot) * .6);
      bool paint = ${plain ? 'roughness < .6 && roughness > .3' : 'metalness > .3'};
      vec3 bare = paint ? mix(diffuseColor.rgb, vec3(.4, .39, .38), .6) : min(diffuseColor.rgb * 1.25 + .012, vec3(1.));
      diffuseColor.rgb = mix(diffuseColor.rgb, bare, wear * .7);
      if (paint) { metalnessFactor = mix(metalnessFactor, .8, wear); roughnessFactor = mix(roughnessFactor, .4, wear); }
      else roughnessFactor = mix(roughnessFactor, .6, wear * .5);
      // panel seams divide large built faces
      ${seams ? `if (pBevel < .5 && min(fsz.x, fsz.y) > uR.w * .6) {
        float pitch = uR.w * clamp(max(fsz.x, fsz.y) / 30., 1., 3.);
        vec2 cnt = max(vec2(1.), floor(fsz / pitch + .5));
        vec2 cell = fsz / cnt; vec2 q = vEdge.xz / cell; vec2 id = floor(q);
        vec2 sd = (.5 - abs(fract(q) - .5)) * cell;
        // no seam on the outer border
        vec2 lo = step(vec2(1.), floor(q + .5)) * step(floor(q + .5), cnt - .5);
        sd = mix(vec2(1e3), sd, lo);
        float s = min(sd.x, sd.y);
        float fw = max(wFoot, 1e-4), sw = max(.005, fw);
        float seam = (1. - smoothstep(sw * .5, sw * 1.5, s)) * clamp(.012 / fw, 0., 1.);
        float lip = (1. - smoothstep(sw, sw * 3., s)) * clamp(.02 / fw, 0., 1.);
        vec2 tilt = (fract(q) - .5) * 2.;
        tilt = sign(tilt) * (1. - smoothstep(vec2(sw), vec2(sw * 3.), sd)) * clamp(.02 / fw, 0., 1.);
        normal = normalize(normal - (normalize(tbn[0]) * tilt.x + normalize(tbn[1]) * tilt.y) * .5);
        diffuseColor.rgb *= (1. - seam * .5) * (.97 + .06 * h21(id + floor(fsz * 7.)));
        wAO = 1. - lip * .3;
        roughnessFactor = mix(roughnessFactor, .8, seam);
      }` : ''}
    }` : ''}
  }
`;

// The same ideas for phones, from one texture read.
export const LEAN = shaped => /* glsl */`
  float wAO = 1.;
  {
    vec3 an = abs(vWN);
    float wall = 1. - step(.7, an.y);
    ${shaped ? `vec3 gr = texture2D(tGrime, (wall > .5 ? vec2(vW.x + vW.z, -vW.y) : vW.xz) * .13).rgb;` : 'vec3 gr = nz;'}
    float foot = (1. - smoothstep(-.1, .5 + gr.r * 1.2, vW.y)) * step(-.3, vW.y) * wall;
    float dirt = clamp((foot * .5 + smoothstep(.45, .95, gr.g) * wall * .3 + smoothstep(.4, 1., gr.r) * .3 + clamp((1. - hm.g) * 2.5, 0., 1.) * .35) * uR.y * uAge.x, 0., .65);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .45, .39), dirt);
    roughnessFactor = mix(roughnessFactor, .92, dirt * .6);
    ${shaped ? `vec4 ed = mix(vec4(1e3), vEdge, pFree);
    float e = min(min(ed.x, ed.y), min(ed.z, ed.w));
    float wear = max(pBevel * .6, 1. - smoothstep(0., .05, e)) * smoothstep(.3, .7, gr.b) * uR.z * uAge.z;
    diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.3 + .02, vec3(1.)), wear * .7);` : ''}
  }
`;
