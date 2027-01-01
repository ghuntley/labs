// GLSL for the forward PBR pass, shadows, effects and post.

export const COMMON = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export const VS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aNrm;
layout(location=3) in vec4 aCol; layout(location=4) in vec4 aMat; layout(location=5) in vec4 aSkin;
uniform mat4 uVP; uniform mat4 uModel; uniform float uTime;
#ifdef SKIN
uniform highp sampler2D uBones; uniform int uBoneBase;
mat4 bone(float i){ int x = (uBoneBase + int(i)) * 3; vec4 a = texelFetch(uBones, ivec2(x,0),0), b = texelFetch(uBones, ivec2(x+1,0),0), c = texelFetch(uBones, ivec2(x+2,0),0);
  return mat4(vec4(a.x,b.x,c.x,0.), vec4(a.y,b.y,c.y,0.), vec4(a.z,b.z,c.z,0.), vec4(a.w,b.w,c.w,1.)); }
#endif
out vec3 vPos; out vec3 vNrm; out vec2 vUv; out vec4 vCol; flat out vec4 vMat; out float vBump; out vec3 vLoc;
void main(){
  vec4 p = vec4(aPos, 1.); vec3 n = aNrm.xyz;
#ifdef SKIN
  float w = aSkin.z / 255.;
  mat4 M = bone(aSkin.x); if (w < 0.999) M = M * w + bone(aSkin.y) * (1. - w);
  p = M * p; n = mat3(M) * n;
#else
  p = uModel * p; n = mat3(uModel) * n;
  if ((int(aMat.w) & 8) != 0) { float s = sin(uTime * 1.7 + p.x * .8 + p.z * .6) * .04 * max(p.y - .3, 0.); p.x += s; p.z += s * .6; }
#endif
  vPos = p.xyz; vNrm = n; vUv = aUv; vCol = aCol; vMat = aMat; vBump = aNrm.w * 2.; vLoc = aPos;
  gl_Position = uVP * p;
}`;

export const DEPTH_FS = `out vec4 o; void main(){ o = vec4(1.); }`;

export const FS = COMMON + `
in vec3 vPos; in vec3 vNrm; in vec2 vUv; in vec4 vCol; flat in vec4 vMat; in float vBump; in vec3 vLoc;
uniform sampler2DArray uAlb; uniform sampler2DArray uSrf;
uniform sampler2D uLight; uniform sampler2D uLDir; uniform sampler2D uMask; uniform sampler2D uNoise; uniform sampler2D uFog; uniform sampler2D uRefl;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowVP; uniform vec3 uCam; uniform vec4 uMapXf; // xy offset, z scale
uniform vec3 uAmbSky; uniform vec3 uAmbGround; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform vec3 uFogCol; uniform vec4 uFogP;
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL]; uniform int uNL;
uniform vec4 uTint; uniform vec4 uFlash; uniform vec4 uCut; uniform vec2 uRes; uniform float uTime; uniform vec4 uEnv; uniform vec3 uEnvA; uniform vec3 uEnvB;
uniform vec4 uFloor; // x: alt layer, y: wetness, z: refl on, w: grime
uniform float uLightK;
out vec4 oCol;

const float PI = 3.14159265;
vec3 perturb(vec3 N, vec3 p, vec2 uv, vec3 tn){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1);
  vec3 T = dp2p * du1.x + dp1p * du2.x; vec3 B = dp2p * du1.y + dp1p * du2.y;
  float inv = inversesqrt(max(max(dot(T,T), dot(B,B)), 1e-20));
  return normalize(mat3(T*inv, B*inv, N) * tn);
}
float ggx(float nh, float a){ float a2 = a*a; float d = nh*nh*(a2-1.)+1.; return a2 / (PI*d*d + 1e-5); }
vec3 brdf(vec3 N, vec3 V, vec3 L, vec3 diff, vec3 f0, float rough){
  float nl = max(dot(N,L), 0.); if (nl <= 0.) return vec3(0.);
  vec3 H = normalize(L+V); float nh = max(dot(N,H),0.), vh = max(dot(V,H),0.), nv = max(dot(N,V),.02);
  float a = max(rough*rough, .02);
  float k = a*.5; float vis = .25 / ((nl*(1.-k)+k)*(nv*(1.-k)+k));
  vec3 F = f0 + (1.-f0)*pow(1.-vh,5.);
  return (diff + min(ggx(nh,a)*vis, 60.) * F) * nl;
}
vec3 envBRDF(vec3 f0, float r, float nv){ const vec4 c0 = vec4(-1,-.0275,-.572,.022), c1 = vec4(1,.0425,1.04,-.04); vec4 q = r*c0+c1; float a = min(q.x*q.x, exp2(-9.28*nv))*q.x+q.y; vec2 ab = vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
// Cheap stand-in for an interior reflection probe: dark floor, lit band, ceiling strips.
vec3 envLight(vec3 R, float rough, vec3 local){
  float y = R.y; float w = .08 + rough*.6;
  vec3 c = mix(uAmbGround*.6, uEnvA, smoothstep(-w, w, y));
  c = mix(c, uEnvB, smoothstep(.1-w*.5, .9, y));
  float az = atan(R.z, R.x);
  float strips = smoothstep(.55-rough*.5, .95, sin(az*5.+1.3)*.5+.5) * smoothstep(.0-w, .25, y) * (1.-smoothstep(.5, .9+w, y));
  float top = smoothstep(.6-rough*.5, 1., sin(az*3.+.7)*.5+.5) * smoothstep(.55,.95,y);
  return c + (min(local, vec3(1.5))*1.2 + uEnvB) * (strips*1.2 + top*.35) * (1.-rough*.7);
}

void main(){
  int layer = int(vMat.x + .5); int flag = int(vMat.w + .5);
  if ((flag & 4) != 0) { float cl = texture(uNoise, vec2(atan(vPos.z, vPos.x) * .8 + uTime * .002, vPos.y * .012)).r; oCol = vec4(vCol.rgb * vCol.rgb * vCol.a * 16. * (.7 + .6 * cl), 1.); return; }
  if ((flag & 16) != 0) { // bedrock outside the rooms
    vec3 bt = texture(uAlb, vec3(vUv, float(layer))).rgb;
    float bn = texture(uNoise, vPos.xz * .06).r;
    float bex = texture(uFog, (vPos.xz - uMapXf.xy) * uMapXf.z).r;
    vec3 bc = vCol.rgb * vCol.rgb * bt * bt * (uAmbSky * 5. + uKeyCol * .8) * (.4 + 1.3*bn) * mix(uFogP.w, 1., bex);
    oCol = vec4(bc, 1.); return;
  }
  float roughO = vMat.y / 255., metal = vMat.z / 255.;
#ifdef REFL
  if (vPos.y < 0.02) discard;
#endif
#if !defined(SKIN) && !defined(REFL)
  // Dissolve tall geometry standing between the camera and the hero.
  if ((flag & 2) != 0 && uCut.w > 0.) {
    vec3 toP = uCut.xyz - uCam; float L = length(toP); vec3 dir = toP / L;
    float t = dot(vPos - uCam, dir); vec3 c = uCam + dir * t; float d = length(vPos - c);
    float k = (1. - smoothstep(uCut.w*.55, uCut.w, d)) * step(t, L - .8) * smoothstep(.5, 1.4, vPos.y);
    if (k > 0. && k > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
  }
#endif
  vec3 N = normalize(vNrm); if (!gl_FrontFacing) N = -N;
  vec3 Ng = N;
  vec3 V = normalize(uCam - vPos);
  vec2 muv = (vPos.xz - uMapXf.xy) * uMapXf.z;
  vec3 alb = vCol.rgb * vCol.rgb; float rough = roughO > 0. ? roughO : .6; float emis = vCol.a * 16.;
  float h = .5;
  vec2 uv = vUv;
  bool isFloor = (flag & 1) != 0;
  vec4 mask = texture(uMask, muv);
  if (layer < 16) {
    vec3 tc = vec3(uv, float(layer));
    vec3 ta = texture(uAlb, tc).rgb; vec3 ts = texture(uSrf, tc).rgb;
    if (isFloor) {
      vec4 nz = texture(uNoise, vPos.xz * .045);
      float bl = smoothstep(.35, .65, mask.g + (nz.r - .5) * .9);
      if (bl > .01) { vec3 tc2 = vec3(uv * .83 + .37, uFloor.x); ta = mix(ta, texture(uAlb, tc2).rgb, bl); ts = mix(ts, texture(uSrf, tc2).rgb, bl); }
      ta *= .72 + .56 * nz.g;
      ta = mix(ta, ta * vec3(.55,.5,.45), smoothstep(.5,.8,nz.b) * uFloor.w);
    }
    alb *= ta * ta * (layer == 9 || layer == 12 || layer == 13 || layer == 15 ? 2.3 : 1.25);
    rough = roughO > 0. ? clamp(roughO + (ts.b - .5) * .5, .04, 1.) : ts.b;
    h = dot(ta, vec3(.33));
#ifndef LOWN
    vec2 nxy = (ts.rg * 2. - 1.) * vBump;
    vec3 tn = vec3(nxy, sqrt(max(1. - dot(nxy,nxy), .05)));
    N = perturb(N, vPos, uv, tn);
#endif
  } else if (layer == 17) { // skin
    float n = texture(uNoise, vLoc.xy * 3.1 + vLoc.z).r; alb *= .9 + .2*n; rough = roughO > 0. ? roughO : .5;
  } else if (layer == 19) { // screen
    vec2 q = vUv * 8.; float row = step(.5, fract(q.y*2.)) * step(.3, hash12(floor(q*vec2(1.,2.)) + floor(uTime*.7+vPos.x)));
    float sc = .75 + .25*sin(vUv.y*300. + uTime*4.);
    emis *= (.25 + row*.9) * sc;
  } else if (layer == 20) { // hair / fur strands
    float n = texture(uNoise, vec2(vUv.x*6., vUv.y*.6)).g; alb *= .6 + .8*n;
  } else if (layer == 16) {
    float n = texture(uNoise, (vLoc.xz + vLoc.y*.7) * .9).r; alb *= .88 + .24*n; rough = clamp(rough + (n-.5)*.2, .04, 1.);
  }
  alb *= uTint.rgb;

  // Baked static light. Sample slightly off the surface so walls pick up the room side.
  vec2 luv = (vPos.xz + Ng.xz * .45 - uMapXf.xy) * uMapXf.z;
  vec3 lc = texture(uLight, luv).rgb; lc = lc * lc * 8. * uLightK;
  vec4 ld4 = texture(uLDir, luv); vec3 ld = ld4.xyz * 2. - 1.; float dirK = ld4.w;
  float lh = 3.2; // nominal fixture height
  vec3 Ld = normalize(vec3(ld.x, max(ld.y, .15) * clamp(1.3 - vPos.y / lh, .12, 1.3) + .05, ld.z) + 1e-4);
  float hfall = mix(1., .55, smoothstep(2.5, 6., vPos.y)) ;

  float wet = 0.;
  if (isFloor) {
    vec4 nz = texture(uNoise, vPos.xz * .11);
    float wv = mask.r * uFloor.y + (nz.r - .5) * .5 + (nz.a - .5) * .25 - (h - .3) * .25;
    wet = smoothstep(.42, .62, wv);
    float damp = smoothstep(.2, .5, wv);
    alb *= mix(1., .55, damp);
    rough = mix(rough, .32, damp*.8); rough = mix(rough, .05, wet);
    vec2 rip = vec2(0.);
#ifdef RIPPLE
    if (wet > .1) { vec2 q = vPos.xz * 1.3; vec2 cell = floor(q); float ph = fract(uTime*.6 + hash12(cell)); vec2 cc = fract(q) - .5 - (vec2(hash12(cell+3.), hash12(cell+7.))-.5)*.4; float r = length(cc); rip = cc / (r+1e-3) * sin((r - ph*.5)*60.) * (1.-ph) * smoothstep(.08,0.,abs(r-ph*.5)) * .25 * step(.6, hash12(cell+floor(uTime*.6+hash12(cell)))); }
#endif
    N = normalize(mix(N, normalize(vec3(rip.x + (nz.g-.5)*.03, 1., rip.y + (nz.b-.5)*.03)), wet));
  }

  vec3 f0 = mix(vec3(.04), alb, metal); vec3 diff = alb * (1. - metal);
  float nv = max(dot(N, V), 1e-3);
  float ao = isFloor ? mask.b : mix(mask.b, 1., smoothstep(0., 1.6, vPos.y)) ;
  ao *= mix(.55, 1., smoothstep(-.1, .5, vPos.y + (isFloor ? 1. : 0.)));

  // key light shadow
  float sh = 1.;
#ifdef SHADOW
  vec4 sp = uShadowVP * vec4(vPos + Ng * .04, 1.); vec3 sc = sp.xyz / sp.w * .5 + .5;
  if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) {
    sc.z -= .0015;
#ifdef SOFT
    vec2 tx = vec2(1.6 / float(SHADOWN));
    sh = (texture(uShadow, sc + vec3(-tx.x,-tx.y*.4,0.)) + texture(uShadow, sc + vec3(tx.x,tx.y*.4,0.)) + texture(uShadow, sc + vec3(tx.x*.4,-tx.y,0.)) + texture(uShadow, sc + vec3(-tx.x*.4,tx.y,0.))) * .25;
#else
    sh = texture(uShadow, sc);
#endif
  }
#endif

  vec3 col = vec3(0.);
  // ambient hemisphere
  vec3 amb = mix(uAmbGround, uAmbSky, N.y * .5 + .5);
  col += diff * amb * ao;
  // key
  col += brdf(N, V, uKeyDir, diff, f0, rough) * uKeyCol * sh * mix(.6, 1., ao);
  // baked
  float wrapd = clamp((dot(N, Ld) + .25) / 1.25, 0., 1.);
  vec3 baked = lc * hfall * mix(.45, 1., sh);
  col += diff * baked * mix(.75, wrapd * 1.25, dirK) * mix(ao, 1., .4);
  col += min(brdf(N, V, Ld, vec3(0.), f0, max(rough, .28)) * baked * dirK * dirK * .7, vec3(1.5));

  for (int i = 0; i < MAXL; i++) {
    if (i >= uNL) break;
    vec3 d = uLP[i].xyz - vPos; float d2 = dot(d,d); float r = uLP[i].w;
    if (d2 > r*r) continue;
    float dist = sqrt(d2); float att = clamp(1. - (d2*d2)/(r*r*r*r), 0., 1.); att = att*att / (d2 + 1.);
    vec3 L = d / dist;
    vec3 c = brdf(N, V, L, diff, f0, rough);
#ifdef SKIN
    c += diff * max(dot(N,L)*.5+.5, 0.) * .25;
#endif
    col += c * uLC[i].rgb * att * (uLC[i].w > .5 ? mix(.25, 1., sh) : 1.);
  }

  // reflections
  vec3 R = reflect(-V, N);
  vec3 fe = envBRDF(f0, rough, nv);
  vec3 env = envLight(R, rough, lc) * (.35 + .65*ao);
  if (isFloor) {
#ifndef REFLON
    env = min(env, vec3(.6)) * (.4 + wet * .5);
#else
    env = mix(env, min(uEnvB + min(lc, vec3(1.)) * .4, vec3(.8)), .7) * (.5 + wet * 1.5);
    if (rough < .5) {
      vec2 suv = gl_FragCoord.xy / uRes + N.xz * (.05 + rough * .12);
      vec3 rc = texture(uRefl, suv).rgb;
#ifdef SOFT
      if (rough > .1) {
        float o = rough * .022, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        rc = vec3(0.);
        for (int i = 0; i < 6; i++) { float f = (float(i) + j) / 6. - .5; float an = (float(i) + j) * 2.4; rc += min(texture(uRefl, suv + vec2(cos(an) * .5, f * 2.) * o).rgb, vec3(6.)); }
        rc /= 6.;
      }
#endif
      env = mix(rc * 1.1 + env * .25, env, smoothstep(.25, .5, rough));
    }
#endif
#ifdef REFLON
    fe = max(fe, vec3(.04)) * (1. + wet * 1.2);
#endif
  }
  col += env * fe * mix(1., sh, .5);

#ifdef SKIN
  // rim so silhouettes read in the dark
  float rim = pow(1. - nv, 3.);
  col += rim * (uEnvB * 1.1 + min(lc, vec3(1.5)) * .35 + uKeyCol * .12) * (.25 + .75*clamp(N.y*.5+.5,0.,1.)) * uEnv.w;
  col += diff * uAmbSky * .6;
  float cl = max(col.r, max(col.g, col.b)); if (cl > .7) col *= (.7 + (cl - .7) / (1. + (cl - .7) * .9)) / cl; // keep detail under blasts
#endif
  col += alb * emis * uTint.a;
  col = mix(col, uFlash.rgb * (.3 + .7 * nv) + col * .4, uFlash.a * .8);

  // height fog and unexplored darkness
  float dist = length(uCam - vPos);
  float fg = 1. - exp(-max(dist - uFogP.x, 0.) * uFogP.y);
  col = mix(col, uFogCol + lc * .04, fg * uFogP.z);
  float ex = texture(uFog, muv).r;
  col *= mix(uFogP.w, 1., ex);
  oCol = vec4(clamp(col, 0., 64.), 1.);
}`;

// Instanced effect quads. Output is premultiplied: alpha 0 adds light.
export const FX_VS = `
layout(location=0) in vec4 iPos; layout(location=1) in vec4 iCol; layout(location=2) in vec4 iAxis; layout(location=3) in vec4 iPar;
uniform mat4 uVP; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uCam;
out vec2 vQ; out vec4 vCol; flat out vec4 vPar; out vec3 vW; flat out float vCover;
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.;
  int mode = int(iPar.y + .01); vCover = clamp((iPar.y - float(mode)) / .45, 0., 1.); vec3 p = iPos.xyz; float s = iPos.w; float r = iAxis.w;
  vec2 rq = vec2(q.x*cos(r) - q.y*sin(r), q.x*sin(r) + q.y*cos(r));
  if (mode == 0) {
    p += (uRight*rq.x + uUp*rq.y) * s;
    // Slide toward the eye along the view ray so puffs don't slice into the floor.
    vec3 toC = uCam - iPos.xyz; float L = length(toC); int shp = int(iPar.x + .5);
    float pull = min(s * (shp == 1 || shp == 4 || shp == 0 ? 1.1 : .5), L * .3);
    vW = p; p = uCam + (p - uCam) * (1. - pull / L);
    vQ = q; vCol = iCol; vPar = iPar; gl_Position = uVP * vec4(p, 1.); return;
  }
  else if (mode == 1) { vec3 ax = iAxis.xyz; vec3 sd = normalize(cross(ax, uCam - p) + 1e-5); p += ax*q.y + sd*q.x*s; }
  else if (mode == 2) p += vec3(rq.x, 0., rq.y) * s;
  else if (mode == 3) { vec3 rt = normalize(vec3(uRight.x, 0., uRight.z)); p += rt*q.x*s + vec3(0., (q.y*.5+.5)*iAxis.y, 0.); }
  else if (mode == 4) { vec3 ax = iAxis.xyz; vec3 sd = normalize(cross(vec3(0.,1.,0.), ax) + 1e-5); p += ax*q.y + sd*q.x*s; }
  else if (mode == 5) { p += vec3(iAxis.x, 0., iAxis.z)*q.x + vec3(0.,1.,0.)*q.y*s; }
  vQ = q; vCol = iCol; vPar = iPar; vW = p;
  gl_Position = uVP * vec4(p, 1.);
}`;
export const FX_FS = COMMON + `
in vec2 vQ; in vec4 vCol; flat in vec4 vPar; in vec3 vW; flat in float vCover;
uniform sampler2D uNoise; uniform sampler2D uMask; uniform vec4 uMapXf; uniform float uTime;
out vec4 o;
void main(){
  int sh = int(vPar.x + .5); float seed = vPar.z, k = vPar.w;
  float r = length(vQ); float a = 0.; vec3 c = vCol.rgb; // vCover: 0 additive .. 1 opaque
  vec2 nuv = vQ*.25 + seed*7.31;
  if (sh == 0) { a = max(1.-r, 0.); a *= a; }                                   // glow
  else if (sh == 1) { // smoke: k = age, erodes as it thins
    float n = texture(uNoise, nuv + uTime*.02).r, n2 = texture(uNoise, nuv*2.1 + .3).g;
    float d = (1. - r) + (n-.5)*.8 + (n2-.5)*.35;
    a = smoothstep(.05 + k*.45, .75 + k*.3, d) * smoothstep(1., .75, r);
    c *= .6 + .55*(vQ.y*.5+.5) + (n2-.5)*.7; }
  else if (sh == 2) { a = smoothstep(1., 0., abs(vQ.x)) * smoothstep(1., .2, abs(vQ.y)); a *= a; }  // streak
  else if (sh == 3) { float w = k > 0. ? k : .12; a = smoothstep(w, 0., abs(r - (1.-w))); a += smoothstep(1., .3, r) * .12 * step(r,1.); } // ring
  else if (sh == 4) { // flame: k = age. Turbulent tongues that cool from white-hot to deep red.
    vec2 q = vQ; float y = q.y*.5+.5;
    vec2 w = texture(uNoise, vec2(q.x*.22 + seed*5., q.y*.25 - uTime*.7 + seed)).rg - .5;
    q.x += w.x * (.25 + y*.7);
    float n = texture(uNoise, vec2(q.x*.45 + seed*3., q.y*.32 - uTime*1.1 + seed)).r;
    float n2 = texture(uNoise, vec2(q.x*.9 + seed, q.y*.6 - uTime*1.9)).g;
    float body = 1. - length(vec2(q.x*(1.25 + y*1.1), (q.y + .15)*.95));
    float d = body + (n-.5)*1.1 + (n2-.5)*.6 - .12 - k*.55;
    a = smoothstep(.0, .45, d) * smoothstep(1., .7, max(abs(vQ.x), abs(vQ.y)));
    float heat = clamp(d*1.5 - k*.4, 0., 1.2), I = max(c.r, max(c.g, c.b));
    vec3 hue = c / max(I, 1e-3);
    vec3 hot = mix(hue, vec3(1., .85, .6), .5);
    c = mix(hue*hue*.35, hue, smoothstep(.05, .5, heat));
    c = mix(c, hot*1.25, smoothstep(.6, 1.15, heat)) * I; }
  else if (sh == 5) { // telegraph circle: k = progress
    float edge = smoothstep(.035, .0, abs(r-.965)); float fill = step(r, k) * (.18 + .3*smoothstep(k-.5, k, r)); float rim = smoothstep(.6,1.,r)*.25*step(r,1.);
    float hatch = step(.5, fract((vW.x+vW.z)*1.5 - uTime*1.5)) * .06 * step(r,1.);
    a = (edge + fill + rim + hatch + step(r,k)*smoothstep(.03,0.,abs(r-k))*.6) * step(r, 1.); }
  else if (sh == 6) { // telegraph line, y along
    float y = vQ.y*.5+.5; float ex = abs(vQ.x); float edge = smoothstep(.1, .0, 1.-ex) ; float fill = step(y,k)*(.1+.25*smoothstep(k-.4,k,y));
    float chev = smoothstep(.55,.7, fract(y*5. - ex*.6 - uTime*2.)) * .1;
    a = edge*.9 + fill + .06 + chev; a *= smoothstep(1., .97, y); }
  else if (sh == 7) { // telegraph cone: seed = half arc
    float ang = abs(atan(vQ.x, vQ.y)); float inside = step(ang, seed) * step(r, 1.);
    float edge = max(smoothstep(.04,.0,abs(r-.96)), smoothstep(.05,.0,(seed-ang)*r)); a = inside * (edge + step(r,k)*.35 + .12 + smoothstep(.5,1.,r)*.2); }
  else if (sh == 8) { // telegraph ring: seed = inner ratio
    float inside = step(seed, r)*step(r,1.); float edge = max(smoothstep(.03,0.,abs(r-.97)), smoothstep(.03,0.,abs(r-seed-.02)));
    a = inside*(edge + step(r, mix(seed,1.,k))*.35 + .12); }
  else if (sh == 9) { // scorch / splat decal
    float n = texture(uNoise, nuv*.8).r, n2 = texture(uNoise, nuv*3.).a; a = smoothstep(.95, .35, r + (n-.5)*1.1 + (n2-.5)*.3); }
  else if (sh == 10) { // slash arc: seed = half arc, k = progress
    float hs = abs(seed); float ang = atan(vQ.x, vQ.y) * sign(seed); float u = (ang/hs)*.5+.5; float head = k*1.6;
    float tail = smoothstep(head-1., head, u) * smoothstep(head+.03, head-.02, u) * smoothstep(0., .12, u);
    float inner = mix(.9, .5, tail*tail);
    float band = smoothstep(inner, .94, r) * smoothstep(1., .94, r);
    float edge = smoothstep(.05, 0., abs(r-.945));
    float n = texture(uNoise, vec2(u*.6, r*2.6)).g, n2 = texture(uNoise, vec2(u*1.3+.4, r*5.)).r;
    a = tail * step(abs(ang), hs) * (band*band*(.15 + 1.1*n*n2*1.6) + edge*.9); }
  else if (sh == 11) { // ground zone
    float n = texture(uNoise, vW.xz*.18 + vec2(uTime*.05, -uTime*.03)).r; float n2 = texture(uNoise, vW.xz*.4 - uTime*.07).g;
    float m = smoothstep(1., .7, r + (n-.5)*.4); a = m * (.25 + .75*smoothstep(.35,.75,n*.6+n2*.6)) + smoothstep(.06,0.,abs(r-.93))*.35*(.5+n2); a *= step(r,1.); }
  else if (sh == 12) { // light shaft / pillar
    float y = vQ.y*.5+.5; float x = max(1.-abs(vQ.x),0.); float n = texture(uNoise, vec2(vQ.x*.4+seed, y*.5-uTime*.15)).r;
    a = x*x * (1.-y) * smoothstep(0.,.08,y) * (.6+.8*n); if (k > .5) a = x*x*(.3+.7*y)*smoothstep(1.,.7,y)*smoothstep(0.,.25,y)*(.5+n); }
  else if (sh == 13) { // beam
    float x = abs(vQ.x); float n = texture(uNoise, vec2(vQ.y*1.5 - uTime*3., seed + vQ.x*.2)).r;
    a = (pow(max(1.-x,0.), 2.5) * (.35 + .6*n) + smoothstep(.16,0.,x)*.9) * smoothstep(1.,.9,abs(vQ.y)); c = mix(c, vec3(max(c.r,max(c.g,c.b))), smoothstep(.1,0.,x)*.4); }
  else if (sh == 14) { a = smoothstep(1., .6, max(abs(vQ.x), abs(vQ.y))); } // chip
  else if (sh == 15) { // blob shadow
    a = smoothstep(1., .2, r); }
  else if (sh == 16) { // sparkle star
    a = max(1.-r,0.); a = a*a*.6 + max(0., 1.-abs(vQ.x)*8.)*max(0.,1.-abs(vQ.y)) + max(0., 1.-abs(vQ.y)*8.)*max(0.,1.-abs(vQ.x)); }
  else if (sh == 17) { // magic-ish ground sigil / marker
    float ang = atan(vQ.y, vQ.x); a = smoothstep(.05,0.,abs(r-.92)) + smoothstep(.03,0.,abs(r-.7))*.6 + step(.5, fract(ang*1.909 + uTime*.3))*step(.74,r)*step(r,.86)*.5; }
  else if (sh == 18) { // mist sheet
    float n = texture(uNoise, vW.xz*.06 + uTime*vec2(.012,.007)).r * texture(uNoise, vW.xz*.13 - uTime*vec2(.01,.016)).g; a = smoothstep(.12,.4,n) * smoothstep(1.,.3,r); }
  else if (sh == 19) { // shockwave distort-ish ring, soft
    float dr = r-.8; a = dr > 0. ? smoothstep(.12,0.,dr) : smoothstep(-.3,0.,dr); a*=a*a; float n = texture(uNoise, vec2(atan(vQ.y,vQ.x)*.6, seed)).r; a *= .4+1.1*n; }
  else if (sh == 20) { // filled soft disc
    a = smoothstep(1., .85, r) * (.35 + .65*r*r); }
  a *= vCol.a;
  int mode = int(vPar.y + .01);
  if (mode == 0 && (sh == 1 || sh == 4)) a *= smoothstep(-.1, .7, vW.y);
  if (uMapXf.w > .5 && (mode == 2 || mode == 4) && (vW.y < .3 || sh == 18)) a *= smoothstep(.3, .7, texture(uMask, (vW.xz - uMapXf.xy) * uMapXf.z).a);
  if (a <= .003) discard;
  if (vCover > 0.) a = min(a, 1.5);
  o = vec4(c * a, min(a, 1.) * vCover);
}`;

export const POST_VS = `out vec2 vUv; void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

export const DOWN_FS = `in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst; out vec4 o;
vec3 s(vec2 d){ return texture(uSrc, vUv + d*uPx).rgb; }
void main(){ vec3 c = s(vec2(0))*.5 + (s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;
  if (uFirst > .5) { c = clamp(c, vec3(0.), vec3(16.)); float l = max(c.r,max(c.g,c.b)); float k = clamp(l-.8, 0., 1.); k = k*k*.5; c *= max(k, l-1.3)/max(l,1e-4); }
  o = vec4(c,1.); }`;
export const UP_FS = `in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uPx; out vec4 o;
vec3 s(vec2 d){ return texture(uSrc, vUv + d*uPx).rgb; }
void main(){ vec3 c = (s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*2. + s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); o = vec4(c/12.,1.); }`;

export const AO_FS = COMMON + `in vec2 vUv; uniform sampler2D uDepth; uniform mat4 uInvP; uniform vec2 uPx; uniform float uScale; out vec4 o;
// Always read texel centres so the reconstructed position matches its depth.
vec3 vp(vec2 uv){ uv = (floor(uv / uPx) + .5) * uPx; float d = texture(uDepth, uv).r; vec4 p = uInvP * vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }
void main(){
  vec2 uv = (floor(vUv / uPx) + .5) * uPx;
  float d0 = texture(uDepth, uv).r; if (d0 >= .9999) { o = vec4(1.); return; }
  vec3 p = vp(uv);
  vec2 ex = vec2(uPx.x*3., 0.), ey = vec2(0., uPx.y*3.);
  vec3 r = vp(uv+ex)-p, l = p-vp(uv-ex), u = vp(uv+ey)-p, dn = p-vp(uv-ey);
  vec3 dx = abs(r.z)<abs(l.z)?r:l, dy = abs(u.z)<abs(dn.z)?u:dn; vec3 n = normalize(cross(dx,dy));
  float rad = .9; float sr = rad * uScale / -p.z; float occ = 0.;
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))*6.283;
  float bias = .04 + -p.z * .002;
  for (int i=0;i<12;i++){ float f = .1 + .9*(float(i)+.5)/12.; float a = rot + float(i)*2.4; vec2 off = vec2(cos(a),sin(a))*sr*f; off.x *= uPx.x/uPx.y;
    vec3 v = vp(uv+off)-p; float vv = dot(v,v); float h = dot(v,n);
    occ += max(0., (h - bias) * inversesqrt(vv + 1e-4) - .12) * (1. - smoothstep(.5, 2.2, vv)); }
  o = vec4(clamp(1. - occ*.32, 0., 1.), 0.,0.,1.);
}`;

export const FINAL_FS = COMMON + `in vec2 vUv; uniform sampler2D uSrc, uBloom, uAO, uDepth; uniform vec2 uPx;
uniform float uExposure, uBloomK, uAOK, uTime, uFade, uHurt, uDesat, uCA, uGrain, uSharp, uAspect, uPulse; uniform vec3 uLift, uGain, uPulseC; uniform float uSat, uVig, uTilt;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
void main(){
  vec2 cc = vUv-.5; float rr = length(cc*vec2(uAspect,1.))/ (uAspect*.5+.3);
  vec3 c = texture(uSrc, vUv).rgb;
  if (uCA > 0.) { vec2 d = cc*uCA*.012; c.r = texture(uSrc, vUv+d).r; c.b = texture(uSrc, vUv-d).b; }
#ifdef FXAA
  else {
    vec3 nw = texture(uSrc, vUv+vec2(-1,-1)*uPx).rgb, ne = texture(uSrc, vUv+vec2(1,-1)*uPx).rgb, sw = texture(uSrc, vUv+vec2(-1,1)*uPx).rgb, se = texture(uSrc, vUv+vec2(1,1)*uPx).rgb;
    const vec3 L = vec3(.299,.587,.114);
    float a=dot(nw,L), b=dot(ne,L), d=dot(sw,L), e=dot(se,L), m=dot(c,L);
    a=a/(1.+a); b=b/(1.+b); d=d/(1.+d); e=e/(1.+e); m=m/(1.+m);
    float mn = min(m,min(min(a,b),min(d,e))), mx = max(m,max(max(a,b),max(d,e)));
    if (mx-mn > .04) { vec2 dir = vec2(-((a+b)-(d+e)), (a+d)-(b+e)); float red = max((a+b+d+e)*.03125, 1./128.); dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+red), -6., 6.)*uPx;
      c = .5*(texture(uSrc, vUv+dir*(1./3.-.5)).rgb + texture(uSrc, vUv+dir*(2./3.-.5)).rgb); }
    else c = max(c + (c - (nw+ne+sw+se)*.25)*uSharp, 0.);
  }
#endif
  if (uTilt > 0.) { float t = smoothstep(.28,.5,abs(cc.y))*uTilt; if (t>0.) { vec3 acc=c; for(int i=0;i<6;i++){ float an=float(i)*1.047; acc += texture(uSrc, vUv+vec2(cos(an),sin(an))*uPx*3.*t).rgb; } c = acc/7.; } }
  if (uAOK > 0.) { float ao = (texture(uAO, vUv+uPx*vec2(2.,1.)).r + texture(uAO, vUv+uPx*vec2(-2.,-1.)).r + texture(uAO, vUv+uPx*vec2(-1.,2.)).r + texture(uAO, vUv+uPx*vec2(1.,-2.)).r + texture(uAO, vUv+uPx*vec2(3.,-3.)).r + texture(uAO, vUv+uPx*vec2(-3.,3.)).r)/6.;
    float l = dot(c, vec3(.3,.6,.1)); c *= mix(1., ao, uAOK * (1.-smoothstep(.8,3.,l))); }
  c += texture(uBloom, vUv).rgb * uBloomK;
  c *= uExposure;
  c = c * uGain + uLift * (1. - clamp(c,0.,1.)) ;
  c = aces(c);
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = mix(vec3(l), c, uSat*(1.-uDesat));
  c *= 1. - smoothstep(.45, 1.25, rr) * uVig;
  c = mix(c, vec3(.5,.02,.01), uHurt * smoothstep(.35, 1.05, rr));
  c += uPulseC * uPulse * smoothstep(.5, 1.2, rr);
  c = pow(max(c,0.), vec3(1./2.2));
  c *= uFade;
  float n = hash12(gl_FragCoord.xy + fract(uTime)*100.);
  c += (n-.5) * (uGrain + 1./255.);
  o = vec4(c, 1.);
}`;
