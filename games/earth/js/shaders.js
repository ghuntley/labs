import { ATMO_COMMON, ATMO_LUT, SCATTER } from './atmo.js';

// Depth handling shared by every geometry shader.
export const DEPTH_VS = `
#ifdef LOGZ
out float vLogz;
#endif
uniform float uLogC;
vec4 fixDepth(vec4 p){
#ifdef LOGZ
  vLogz = 1.0 + p.w;
#endif
  return p;
}`;
export const DEPTH_FS = `
#ifdef LOGZ
in float vLogz;
uniform float uLogC;
#define WRITE_DEPTH gl_FragDepth = log2(max(1e-6, vLogz)) * uLogC;
#else
#define WRITE_DEPTH
#endif
`;

export const COMMON = `
uniform vec3 uSun;        // unit vector toward the sun
uniform vec3 uSunE;       // solar irradiance
uniform vec3 uCamA;       // camera in atmosphere space (km)
uniform vec3 uToA;        // world metres -> atmosphere km, per axis
uniform float uTime;
vec3 toAtm(vec3 rel){ return uCamA + rel * uToA; }
vec2 equirect(vec3 n){ return vec2(atan(-n.z, n.x) * (0.5/PI) + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI); }
// Equirect lookup without the mip seam on the antimeridian.
vec4 texEq(sampler2D t, vec2 uv){
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
  return textureGrad(t, uv, dx, dy);
}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

// Cloud coverage shared by sky, ground shadows and the cloud pass.
export const CLOUDS = `
uniform sampler2D uCloudMap;
uniform sampler3D uNoise3;
uniform float uCloudRot;
uniform float uCloudAmt;
uniform vec4 uClear; // xyz dir, w strength: keeps the active survey site open
const float CL_LO = 1.8;
const float CL_HI = 8.0;
vec3 cloudDir(vec3 n){ float c = cos(uCloudRot), s = sin(uCloudRot); return vec3(c*n.x - s*n.z, n.y, s*n.x + c*n.z); }
float cloudCover(vec3 n, float lod){
  return textureLod(uCloudMap, equirect(cloudDir(n)), lod).r;
}
// Coverage in 0..1 at planet position p (km), band-limited to footprint fp (km).
float cloudField(vec3 p, float fp){
  vec3 n = normalize(p);
  float lod = log2(max(fp / 9.8, 1.0));
  float g = cloudCover(n, lod);
  vec3 q = cloudDir(n) * 6364.0;
  float w1 = 1.0 - smoothstep(10.0, 50.0, fp);
  float w2 = 1.0 - smoothstep(2.0, 10.0, fp);
  float w3 = 1.0 - smoothstep(0.4, 2.0, fp);
  float d = 0.0;
  if (w1 > 0.0) d += (textureLod(uNoise3, q/1800.0, 0.0).a - 0.5) * 0.50 * w1;
  if (w2 > 0.0) d += (textureLod(uNoise3, q/420.0 + 0.5, 0.0).a - 0.5) * 0.45 * w2;
  if (w3 > 0.0) d += (textureLod(uNoise3, q/97.0 + 0.2, 0.0).a - 0.5) * 0.35 * w3;
  float c = g * uCloudAmt;
  c = c + d * (0.25 + 2.2*c*(1.0-c)) * smoothstep(0.0, 0.2, c);
  if (uClear.w > 0.0){
    // fair weather over the place being visited
    float dk = length(n - uClear.xyz) * 6371.0 + d*60.0;
    float open = 1.0 - smoothstep(25.0, 110.0, dk);
    c = mix(c, min(c, 0.30) * smoothstep(8.0, 45.0, dk), open*uClear.w);
  }
  return clamp((c - 0.08) * 1.25, 0.0, 1.0);
}
`;

export const TERRAIN_VS = ATMO_COMMON + DEPTH_VS + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aDelta;
layout(location=2) in vec2 aGrid;
layout(location=3) in vec3 aFrom;
uniform mat4 uVP;
uniform vec3 uOffset;     // tile centre - camera
uniform vec4 uMorph;      // start, 1/range, floor, share of an older version
out float vF;
uniform vec3 uUp;
uniform float uInvR;
out vec3 vRel;
out vec2 vGrid;
out float vK;
out vec3 vUp;
void main(){
  vec3 rel = uOffset + aPos;
  float k = clamp((length(rel) - uMorph.x) * uMorph.y, 0.0, 1.0);
  k = max(k, uMorph.z);
  vF = uMorph.w;
  rel += aDelta * k;
  if (uMorph.w > 0.0) rel += aFrom * uMorph.w * (1.0 - k);
  vRel = rel; vGrid = aGrid; vK = k;
  vUp = normalize(uUp + aPos * uInvR);
  gl_Position = fixDepth(uVP * vec4(rel, 1.0));
}`;

export const SHADOW = `
#ifdef SHADOWS
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowVP[2];
uniform vec4 uShadowP; // x: strength, y: texel, z: blend
float shadowTap(int i, vec3 rel, vec3 N){
  mat4 M = i == 0 ? uShadowVP[0] : uShadowVP[1];
  vec4 c = M * vec4(rel, 1.0);
  vec3 s = c.xyz*0.5+0.5;
  vec2 uv = vec2(s.x*0.5 + float(i)*0.5, s.y);
  float tx = uShadowP.y;
  float acc = 0.0;
  acc += texture(uShadowMap, vec3(uv + vec2(-0.5, -0.5)*tx*vec2(0.5,1.0)*1.5, s.z));
  acc += texture(uShadowMap, vec3(uv + vec2( 0.5, -0.5)*tx*vec2(0.5,1.0)*1.5, s.z));
  acc += texture(uShadowMap, vec3(uv + vec2(-0.5,  0.5)*tx*vec2(0.5,1.0)*1.5, s.z));
  acc += texture(uShadowMap, vec3(uv + vec2( 0.5,  0.5)*tx*vec2(0.5,1.0)*1.5, s.z));
  return acc*0.25;
}
float sunShadow(vec3 rel, vec3 N, float dist){
  if (uShadowP.x <= 0.0) return 1.0;
  float res = 1.0;
  for (int i = 0; i < 2; i++){
    float ext = i == 0 ? uShadowP.z : uShadowP.w;
    vec3 p = rel + N * ext * uShadowP.y * 3.0;
    vec3 s = ((i == 0 ? uShadowVP[0] : uShadowVP[1]) * vec4(p,1.0)).xyz;
    float e = max(abs(s.x), abs(s.y));
    if (e < 0.98 && abs(s.z) < 1.0){
      float v = shadowTap(i, p, N);
      if (i == 0){
        float b = smoothstep(0.8, 0.98, e);
        if (b > 0.0) v = mix(v, shadowTap(1, rel + N*uShadowP.w*uShadowP.y*3.0, N), b);
        res = v;
      } else res = mix(v, 1.0, smoothstep(0.75, 0.98, e));
      break;
    }
  }
  return mix(1.0, res, uShadowP.x);
}
#else
float sunShadow(vec3 rel, vec3 N, float dist){ return 1.0; }
#endif
`;

export const TERRAIN_FS = ATMO_COMMON + ATMO_LUT + DEPTH_FS + COMMON + CLOUDS + `
in vec3 vRel; in vec2 vGrid; in float vK; in vec3 vUp; in float vF;
uniform sampler2D uCol, uRel, uPCol, uPRel, uFCol, uFRel;
uniform sampler2D uGCol, uGMask, uNight, uDetail;
uniform vec4 uColXf;
uniform vec3 uPXf;
uniform vec3 uT1;
uniform vec2 uGlobal;   // distances over which global maps take over
uniform vec3 uDetailO;
uniform vec3 uTileO;
uniform float uCloudShadow;
uniform vec4 uMisc;     // x night lift, y city gain
uniform float uPixAng;
out vec4 o;

` + SHADOW + `
vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(8.0)); return w / (w.x+w.y+w.z); }
// Detail lookup on world axes; offsets are continuous across tiles.
vec4 dtex(vec3 p, vec3 w, float s, vec3 dpx, vec3 dpy){
#ifdef CHEAP
  if (w.y >= w.x && w.y >= w.z) return textureGrad(uDetail, p.xz*s, dpx.xz*s, dpy.xz*s);
  if (w.x >= w.z) return textureGrad(uDetail, p.zy*s, dpx.zy*s, dpy.zy*s);
  return textureGrad(uDetail, p.xy*s, dpx.xy*s, dpy.xy*s);
#else
  vec4 c = vec4(0.0);
  if (w.x > 0.01) c += textureGrad(uDetail, p.zy*s, dpx.zy*s, dpy.zy*s)*w.x;
  if (w.y > 0.01) c += textureGrad(uDetail, p.xz*s, dpx.xz*s, dpy.xz*s)*w.y;
  if (w.z > 0.01) c += textureGrad(uDetail, p.xy*s, dpx.xy*s, dpy.xy*s)*w.z;
  return c;
#endif
}

vec3 skyAmbient(float r, float mu){
  // Irradiance from the sky dome, fitted to the scattering model.
  float day = smoothstep(-0.12, 0.35, mu);
  vec3 tint = mix(vec3(1.0, 0.75, 0.6), vec3(1.0), smoothstep(0.0, 0.25, mu));
  float thin = exp(-max(r-RG, 0.0)/12.0)*0.6+0.4;
  return uSunE * vec3(0.040, 0.056, 0.085) * day * tint * thin * (0.45 + 0.55*clamp(mu*2.0,0.0,1.0)) + multiScat(r, mu)*uSunE*0.6;
}

void main(){
  WRITE_DEPTH
  float dist = length(vRel);
  vec3 V = -vRel / dist;
  vec3 pa = toAtm(vRel);
  vec3 up = normalize(vUp);
  float r = length(pa);
  vec3 gN = pa / r;
  vec3 dpx = dFdx(vRel), dpy = dFdy(vRel);

  vec2 cuv = vGrid * uColXf.x + uColXf.y;
  vec2 ruv = vGrid * uColXf.z + uColXf.w;
  vec2 gdx = dFdx(vGrid), gdy = dFdy(vGrid);
  vec4 col = textureGrad(uCol, cuv, gdx*uColXf.x, gdy*uColXf.x);
  vec4 rel = textureGrad(uRel, ruv, gdx*uColXf.z, gdy*uColXf.z);
  if (vF > 0.002){
    col = mix(col, textureGrad(uFCol, cuv, gdx*uColXf.x, gdy*uColXf.x), vF);
    rel = mix(rel, textureGrad(uFRel, ruv, gdx*uColXf.z, gdy*uColXf.z), vF);
  }
  if (vK > 0.002){
    vec2 pg = vGrid * uPXf.z + uPXf.xy;
    col = mix(col, textureGrad(uPCol, pg * uColXf.x + uColXf.y, gdx*uColXf.x*uPXf.z, gdy*uColXf.x*uPXf.z), vK);
    rel = mix(rel, textureGrad(uPRel, pg * uColXf.z + uColXf.w, gdx*uColXf.z*uPXf.z, gdy*uColXf.z*uPXf.z), vK);
  }
  vec2 eq = equirect(gN);
  vec2 edx = dFdx(eq), edy = dFdy(eq);
  edx.x -= floor(edx.x+0.5); edy.x -= floor(edy.x+0.5);
  float gw8 = smoothstep(uGlobal.x, uGlobal.y, dist);
  if (gw8 > 0.0){
    vec3 g = textureGrad(uGCol, eq, edx, edy).rgb;
    vec4 gm = textureGrad(uGMask, eq, edx, edy);
    col = mix(col, vec4(g, smoothstep(0.3, 0.7, gm.r)), gw8);
    rel = mix(rel, vec4(0.5, 0.5, 1.0, gm.g), gw8*0.7);
  }
  vec3 alb = col.rgb;
  // Imagery is display-referred; pull it toward plausible reflectance.
  float l0 = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  // lift crushed shadows toward real surface reflectance
  float lc = max(l0, 2e-4);
  float l1 = 0.92 * pow(lc, 0.74) + 0.012 * (1.0 - smoothstep(0.0, 0.08, lc));
  float chroma = mix(0.55, 0.95, smoothstep(0.004, 0.05, lc));
  alb = max(mix(vec3(lc), alb, chroma), 0.0) * min(l1 / lc, 9.0);
  // Some source scenes are nearly black; give known forest a plausible floor.
  float starved = (1.0 - smoothstep(0.004, 0.03, lc)) * smoothstep(0.2, 0.7, rel.a);
  alb = mix(alb, vec3(0.040, 0.058, 0.030) * (0.6 + 40.0*lc), starved*0.8);
  alb = min(alb, vec3(0.95));

  vec3 T1 = normalize(uT1 - up * dot(uT1, up));
  vec3 T2 = cross(up, T1);
  vec2 nxy = rel.xy * 2.0 - 1.0;
  float nz = sqrt(max(1.0 - dot(nxy, nxy), 0.02));
  vec3 N = T1*nxy.x + T2*nxy.y + up*nz;
  N = normalize(N);
  float ao = rel.z;
  float slope = 1.0 - nz;
  float water = col.a;

  float mu = dot(up, uSun);
  float rc = max(r, RG + 0.05);
  vec3 sunT = transmittance(rc, mu) * planetShadow(rc, mu);

  vec3 wp = uDetailO + (vRel - uTileO);
  float fp = dist * uPixAng; // metres per pixel
  float lum = dot(alb, vec3(0.3, 0.59, 0.11));
  float wmask = smoothstep(0.3, 0.7, water);
  vec3 bw = triW(up);
  float green = clamp((alb.g - alb.r) * 25.0 + (alb.g - alb.b)*6.0 - 0.1, 0.0, 1.0);
  green = max(green, rel.a*0.6*(1.0-smoothstep(0.1,0.25,lum)));
  float snowy = smoothstep(0.35, 0.6, lum) * (1.0 - smoothstep(0.05, 0.2, alb.r-alb.b));
  float rocky = smoothstep(0.10, 0.30, slope);

  float f1 = 1.0 - smoothstep(20.0, 80.0, fp);
  if (f1 > 0.0 && water < 0.98){
    vec3 tw = triW(N);
    float f2 = 1.0 - smoothstep(3.0, 12.0, fp);
    float f3 = 1.0 - smoothstep(0.4, 1.6, fp);
    float f4 = 1.0 - smoothstep(0.05, 0.2, fp);
    vec4 d1 = dtex(wp, tw, 1.0/4096.0, dpx, dpy);
    float det = (mix(d1.r, d1.b, rocky) - 0.5) * 0.35 * f1;
    vec2 bump = (d1.ga - 0.5) * 0.18 * f1;
    float edge = 0.0;
    if (f2 > 0.0){
      vec4 d2 = dtex(wp, tw, 1.0/512.0, dpx, dpy);
      float m = mix(mix(d2.r, d2.g, green), d2.b, rocky) - 0.5;
      det += m * 0.55 * f2; bump += (d2.ag - 0.5) * 0.35 * f2; edge = d2.r-0.5;
      // canopy speckle in forests
      float cano = smoothstep(0.3, 0.8, rel.a) * green * (1.0-rocky);
      if (f3 > 0.0){
        vec4 d3 = dtex(wp, tw, 1.0/64.0, dpx, dpy);
        float m3 = mix(mix(d3.r, d3.g, max(green, cano)), d3.b, rocky) - 0.5;
        det += m3 * (0.6 + cano*0.6) * f3; bump += (d3.ga - 0.5) * 0.5 * f3; edge += (d3.r-0.5)*f3;
        if (f4 > 0.0){
          vec4 d4 = dtex(wp, tw, 1.0/8.0, dpx, dpy);
          det += (mix(d4.a, d4.r, 0.5) - 0.5) * 0.5 * f4; bump += (d4.rg - 0.5) * 0.45 * f4;
        }
      }
    }
    float k = mix(1.0, 0.3, snowy);
    // forest floor seen from below the canopy
    float floorK = smoothstep(0.3, 0.8, rel.a) * f3 * (1.0-rocky) * (1.0-snowy);
    alb = mix(alb, vec3(0.075, 0.085, 0.035) * (0.7 + 0.8*d1.g), floorK*0.6);
    alb *= max(0.25, 1.0 + det*k);
    // steep faces: weathered rock showing through
    float rk = smoothstep(0.22, 0.45, slope + edge*0.15) * f2 * 0.55;
    vec3 rockC = mix(alb*0.9, vec3(0.15,0.135,0.12)*(1.0+det), 0.55);
    rockC = mix(rockC, vec3(0.13,0.125,0.12)*max(0.3,1.0+det*1.5), snowy);
    alb = mix(alb, rockC, rk*(0.6+0.6*snowy));
    bump *= (0.5 + rocky*1.2) * mix(1.0, 0.45, snowy);
    N = normalize(N + T1*bump.x + T2*bump.y);
    wmask = smoothstep(0.42, 0.58, water + edge*0.3*f2);
    wmask = mix(smoothstep(0.3,0.7,water), wmask, f2);
  }

  float cs = 1.0;
  if (uCloudShadow > 0.0 && mu > -0.05){
    vec3 cp = pa + uSun * (max(3.4 - (r - RG), 0.0) / max(mu, 0.12));
    float cc = cloudField(cp, max(fp*0.004, 0.8));
    cs = 1.0 - uCloudShadow * (1.0 - exp(-cc*cc*5.0));
  }
  float sh = sunShadow(vRel, N, dist);
  vec3 E = uSunE * sunT * cs;
  float ndl = max(dot(N, uSun), 0.0);
  vec3 amb = skyAmbient(rc, mu);
  float hemi = 0.5 + 0.5*dot(N, up);
  float aoK = ao*ao;
  vec3 sky = amb * hemi * aoK;
  vec3 bounce = (alb*0.5+0.08) * E * max(mu, 0.0) * (1.0 - hemi) * 0.5 * ao;
  vec3 colr = alb * ((E * ndl * sh * mix(0.7, 1.0, ao)) / PI + (sky + bounce/PI));

  if (wmask > 0.001){
    vec3 ia = col.rgb;
    float il = dot(ia, vec3(0.3,0.5,0.2));
    // shallow, clear water keeps the imagery tint; grey or dark fills become sea
    float sat = (max(ia.g, ia.b) - ia.r) / max(max(ia.g, ia.b), 1e-3);
    float shallow = smoothstep(0.25, 0.6, sat) * smoothstep(0.03, 0.2, ia.g);
    float lakeish = smoothstep(5.0, 40.0, (r-RG)*1000.0);
    vec3 deep = mix(vec3(0.006, 0.022, 0.050), vec3(0.010, 0.030, 0.035), lakeish);
    vec3 body = deep + ia * vec3(0.10, 0.16, 0.16);
    body = mix(body, ia*vec3(0.45,0.85,0.85), shallow*0.8);

    vec3 wn = up;
    float fw = 1.0 - smoothstep(10.0, 60.0, fp);
    float rough = 0.20;
    if (fw > 0.0){
      vec3 q = wp;
      float t = uTime;
      float fb = 1.0 - smoothstep(1.5, 8.0, fp), fc = 1.0 - smoothstep(0.2, 1.0, fp);
      vec4 a = dtex(q + vec3(t*1.5, 0.0, t*1.1), bw, 1.0/1024.0, dpx, dpy);
      vec2 s = (a.rg-0.5)*0.06;
      if (fb > 0.0){ vec4 b = dtex(q + vec3(-t*0.9, t*0.3, t*0.7), bw, 1.0/128.0, dpx, dpy); s += (b.gr-0.5)*0.12*fb; }
      if (fc > 0.0){ vec4 c = dtex(q + vec3(t*0.5, -t*0.4, -t*0.45), bw, 1.0/16.0, dpx, dpy); s += (c.rg-0.5)*0.14*fc; }
      s *= fw;
      wn = normalize(up + T1*s.x + T2*s.y);
      rough = mix(0.20, 0.09, fb);
    }
    float cv = clamp(dot(wn, V), 0.02, 1.0);
    float fres = 0.02 + 0.98 * pow(1.0 - cv, 5.0);
    fres = mix(fres, min(fres, 0.6), 0.5*(1.0-fw));
    vec3 R = reflect(-V, wn);
    float ru = clamp(dot(R, up), 0.0, 1.0);
    // sky reflection: brighter and paler toward the horizon
    vec3 zen = amb * vec3(0.55, 0.8, 1.25);
    vec3 hor = amb * vec3(1.5, 1.5, 1.5) + sunT*uSunE*0.02*smoothstep(-0.05,0.2,mu);
    vec3 refl = mix(hor, zen, pow(ru, 0.45)) * 1.3;
    vec3 H = normalize(V + uSun);
    float nh = max(dot(wn, H), 0.0), a2 = rough*rough;
    float dd = nh*nh*(a2-1.0)+1.0;
    float D = a2 / (PI*dd*dd);
    float fh = 0.02 + 0.98*pow(1.0-max(dot(H,V),0.0), 5.0);
    float nl = max(dot(up, uSun), 0.0);
    vec3 spec = E * sh * min(D * fh * 0.25 / max(cv, 0.1), 20.0) * smoothstep(0.0, 0.1, nl) * 0.6;
    vec3 wc = body * (E*nl*sh/PI + amb);
    wc = wc*(1.0-fres) + refl*fres + spec;
    // surf line
    float shore = (1.0 - smoothstep(0.55, 0.95, water)) * (1.0 - smoothstep(2.0, 10.0, fp));
    wc += (E*nl/PI + amb) * 0.25 * shore * (1.0-lakeish);
    colr = mix(colr, wc, wmask);
  }

  float night = smoothstep(0.06, -0.14, mu);
  colr += alb * vec3(0.55, 0.7, 1.0) * uMisc.x * (0.35 + 0.65*max(dot(N, normalize(up+T1*0.5)), 0.0)) * ao;
  if (night > 0.0){
    float li = textureGrad(uNight, eq, edx, edy).r;
    float fl = 1.0 - smoothstep(300.0, 2500.0, fp);
    float e = li*li*1.5 + li*0.08;
    if (fl > 0.0 && li > 0.004){
      // Break the coarse night map into districts and streets, keeping its mean.
      vec4 d1 = dtex(wp, bw, 1.0/16384.0, dpx, dpy);
      vec4 d2 = dtex(wp, bw, 1.0/2048.0, dpx, dpy);
      float f2 = 1.0 - smoothstep(40.0, 250.0, fp);
      float built = (1.0 - green*0.6) * (1.0 - smoothstep(0.06, 0.2, slope)) * (1.0 - rel.a*0.7);
      float dist1 = smoothstep(0.75 - li*0.6, 0.95 - li*0.6, d1.g*0.6 + d1.r*0.5);
      float roads = smoothstep(0.93, 0.995, 1.0-abs(d1.r-0.5)*2.0);
      float f3 = 1.0 - smoothstep(6.0, 40.0, fp);
      float lamps = smoothstep(0.6, 0.95, d2.a)*3.0 + smoothstep(0.94, 1.0, 1.0-abs(d2.r-0.5)*2.0)*2.0;
      if (f3 > 0.0){ vec4 d3 = dtex(wp, bw, 1.0/512.0, dpx, dpy); lamps = mix(lamps, lamps*(0.2+smoothstep(0.6,0.9,d3.a)*4.0), f3); }
      lamps = mix(0.6, lamps, f2);
      float blocks = 0.3 + 1.4*smoothstep(0.35, 0.75, d2.g);
      float pat = (dist1*(0.12+lamps*mix(1.0,blocks,f2)) + roads*0.6*smoothstep(0.02,0.2,li)) * mix(0.1, 1.3, built);
      e = mix(e, (li*li*1.6 + li*0.5) * pat, fl);
    }
    e *= 1.0 - wmask*0.85;
    colr += mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.78, 0.5), clamp(li,0.0,1.0)) * e * night * uMisc.y;
  }
  o = vec4(colr, 1.0);
}
`;

export const VIEW = `
uniform mat4 uInvVP;
uniform vec3 uCamFwd;
uniform float uNear;
uniform float uLogC;
vec3 viewRay(vec2 uv){
  vec4 p = uInvVP * vec4(uv*2.0-1.0, 0.5, 1.0);
  return normalize(p.xyz / p.w);
}
// distance along the ray in metres, or -1 for sky
float sceneDist(float z, vec3 rd){
#ifdef LOGZ
  if (z >= 1.0) return -1.0;
  float w = exp2(z / uLogC) - 1.0;
#else
  if (z <= 0.0) return -1.0;
  float w = uNear / z;
#endif
  return w / max(dot(rd, uCamFwd), 1e-4);
}
// Fetch one exact depth texel and the ray through its centre.
float fetchDist(sampler2D dt, vec2 uv, out vec3 rd){
  ivec2 sz = textureSize(dt, 0);
  ivec2 ij = clamp(ivec2(uv * vec2(sz)), ivec2(0), sz - 1);
  rd = viewRay((vec2(ij) + 0.5) / vec2(sz));
  return sceneDist(texelFetch(dt, ij, 0).r, rd);
}
`;

// Atmosphere pass: rgb in-scattered radiance, a = mean transmittance.
export const ATMO_FS = ATMO_COMMON + ATMO_LUT + SCATTER + COMMON + VIEW + `
in vec2 vUv;
uniform sampler2D uDepth;
uniform int uSteps; uniform float uSkyGain;
layout(location=0) out vec4 o;
layout(location=1) out vec4 o2;
void main(){
  vec3 rd;
  float sd = fetchDist(uDepth, vUv, rd);
  vec3 ro = uCamA;
  vec3 rda = normalize(rd * uToA);
  float kmPerM = length(rd * uToA);
  vec2 ta = sphere(ro, rda, RT);
  vec3 L = vec3(0.0), T = vec3(1.0);
  if (ta.y > 0.0){
    float t0 = max(ta.x, 0.0), t1 = ta.y;
    bool hit = sd > 0.0;
    if (hit) t1 = min(t1, sd * kmPerM);
    else {
      vec2 tg = sphere(ro, rda, RG);
      if (tg.x > 0.0 && tg.x < 1e8) t1 = min(t1, tg.x);
    }
    if (hit){
      // Coarse distant triangles sag under the true surface; stop at it.
      vec2 tg = sphere(ro, rda, RG - 0.6);
      if (tg.x > 0.0 && tg.x < t1) t1 = tg.x;
    }
    if (t1 > t0) scatter(ro, rda, t0, t1, uSun, uSteps, L, T);
    // Near ground takes less haze; far ground converges on the sky's gain so the horizon stays seamless.
    if (hit){ float k = smoothstep(9.0, 12.5, log(max(sd, 1.0))); float hz = mix(uHaze, 1.0, k); L *= mix(hz, uSkyGain, k); T = mix(vec3(1.0), T, hz); }
    else L *= uSkyGain;
  }
  o = vec4(L * uSunE, sd > 0.0 ? log2(1.0 + sd) : 60.0);
  o2 = vec4(T, 1.0);
}`;

export const COMPOSITE_FS = ATMO_COMMON + ATMO_LUT + COMMON + VIEW + `
in vec2 vUv;
uniform sampler2D uScene, uDepth, uAtmL, uAtmT, uSky, uMoonTex, uClouds;
uniform vec2 uAtmTexel;
uniform mat3 uStarRot;
uniform vec4 uMoon; // xyz direction, w angular radius
uniform float uCloudsOn;
uniform float uStars;
out vec4 o;

vec3 stars(vec3 d){
  // sparse procedural point stars over the real Milky Way
  vec3 a = abs(d); vec2 uv; float f;
  if (a.x > a.y && a.x > a.z){ uv = d.yz/a.x; f = sign(d.x); }
  else if (a.y > a.z){ uv = d.xz/a.y; f = 3.0+sign(d.y); }
  else { uv = d.xy/a.z; f = 6.0+sign(d.z); }
  vec3 c = vec3(0.0);
  for (int i = 0; i < 2; i++){
    float sc = i == 0 ? 90.0 : 220.0;
    vec2 g = uv*sc, id = floor(g), fr = fract(g)-0.5;
    float h = hash12(id + f*17.0 + float(i)*3.1);
    if (h > 0.82){
      vec2 off = (vec2(hash12(id+1.7), hash12(id+9.2))-0.5)*0.6;
      float px = length(fwidth(g));
      float dd = length(fr-off);
      float mag = pow(hash12(id+4.4), 12.0) * 6.0 + 0.15;
      float s = exp(-dd*dd / max(px*px*0.6, 1e-5)) ;
      vec3 tint = mix(vec3(1.0,0.8,0.6), vec3(0.7,0.8,1.0), hash12(id+5.5));
      c += tint * s * mag * (i==0?1.0:0.4);
    }
  }
  return c;
}

void main(){
  vec3 rd;
  float sd = fetchDist(uDepth, vUv, rd);
  float ld = sd > 0.0 ? log2(1.0+sd) : 60.0;
  // depth-aware upsample
  vec3 L = vec3(0.0), T = vec3(0.0); float ws = 0.0;
#ifdef UPSAMPLE
  vec2 base = vUv / uAtmTexel - 0.5; vec2 bi = floor(base), bf = base - bi;
  for (int i = 0; i < 4; i++){
    vec2 off = vec2(i&1, i>>1);
    vec2 uv = (bi + off + 0.5) * uAtmTexel;
    vec4 a = texture(uAtmL, uv);
    float w = (off.x > 0.5 ? bf.x : 1.0-bf.x) * (off.y > 0.5 ? bf.y : 1.0-bf.y) + 1e-3;
    w /= 1e-3 + abs(a.a - ld) * 4.0 + 0.02;
    L += a.rgb*w; T += texture(uAtmT, uv).rgb*w; ws += w;
  }
  L /= ws; T /= ws;
#else
  L = texture(uAtmL, vUv).rgb; T = texture(uAtmT, vUv).rgb;
#endif
  vec3 c;
  if (sd > 0.0){
    c = texture(uScene, vUv).rgb * T + L;
  } else {
    vec3 sd3 = uStarRot * rd;
    vec2 suv = vec2(0.5 - atan(sd3.z, sd3.x)/(2.0*PI), 0.5 - asin(clamp(sd3.y,-1.0,1.0))/PI);
    vec3 bg = texEq(uSky, suv).rgb;
    bg = max(bg - 0.004, 0.0);
    bg = (bg * 0.5 + stars(sd3) * 0.25) * uStars;
    // moon
    float mc = dot(rd, uMoon.xyz);
    float mr = uMoon.w;
    if (mc > 1.0 - mr*mr*2.0){
      vec3 mx = normalize(cross(uMoon.xyz, vec3(0.0,1.0,0.0))), my = cross(mx, uMoon.xyz);
      vec2 q = vec2(dot(rd,mx), dot(rd,my)) / mr;
      float q2 = dot(q,q);
      if (q2 < 1.0){
        vec3 n = q.x*mx + q.y*my - sqrt(1.0-q2)*uMoon.xyz;
        vec3 tex = texture(uMoonTex, vec2(0.5 + atan(q.x, sqrt(1.0-q2))/(2.0*PI), 0.5 - asin(q.y)/PI)).rgb;
        bg = tex * (max(dot(n,uSun),0.0)*1.2 + 0.004) * uSunE / PI * 0.07;
      }
    }
    // sun disc with limb darkening
    float sc = dot(rd, uSun);
    float sr = 0.00465 * 1.6;
    float ang = length(cross(rd, uSun));
    if (sc > 0.0){
      float disc = smoothstep(sr, sr*0.85, ang);
      float limb = 0.5 + 0.5*sqrt(max(1.0 - (ang*ang)/(sr*sr), 0.0));
      bg += uSunE * disc * limb * 400.0;
      bg += uSunE * (0.6*exp(-ang*60.0) + 0.04*exp(-ang*12.0)) ;
    }
    c = bg * T + L;
  }
  if (uCloudsOn > 0.5){
    vec4 cl = texture(uClouds, vUv);
    c = c * cl.a + cl.rgb;
  }
  o = vec4(min(c, vec3(6e4)), 1.0);
}`;

export const BLOOM_DOWN_FS = `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst; uniform float uExposure; out vec4 o;
vec3 pre(vec3 c){ if (uFirst > 0.5){ c *= uExposure; float l = max(c.r, max(c.g,c.b)); c *= max(l - 1.0, 0.0)/max(l,1e-4); c = min(c, vec3(40.0)); } return c; }
void main(){
  vec3 c = pre(texture(uTex, vUv).rgb)*4.0;
  c += pre(texture(uTex, vUv + uTexel*vec2(-1,-1)).rgb);
  c += pre(texture(uTex, vUv + uTexel*vec2(1,-1)).rgb);
  c += pre(texture(uTex, vUv + uTexel*vec2(-1,1)).rgb);
  c += pre(texture(uTex, vUv + uTexel*vec2(1,1)).rgb);
  o = vec4(c/8.0, 1.0);
}`;
export const BLOOM_UP_FS = `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; out vec4 o;
void main(){
  vec3 c = vec3(0.0);
  c += texture(uTex, vUv + uTexel*vec2(-1,0)).rgb*2.0; c += texture(uTex, vUv + uTexel*vec2(1,0)).rgb*2.0;
  c += texture(uTex, vUv + uTexel*vec2(0,-1)).rgb*2.0; c += texture(uTex, vUv + uTexel*vec2(0,1)).rgb*2.0;
  c += texture(uTex, vUv + uTexel*vec2(-1,-1)).rgb; c += texture(uTex, vUv + uTexel*vec2(1,-1)).rgb;
  c += texture(uTex, vUv + uTexel*vec2(-1,1)).rgb; c += texture(uTex, vUv + uTexel*vec2(1,1)).rgb;
  o = vec4(c/12.0, 1.0);
}`;

export const FINAL_FS = `
in vec2 vUv; uniform sampler2D uTex, uBloom; uniform float uExposure, uBloomAmt, uTime; uniform vec2 uTexel; uniform vec4 uFade; uniform vec4 uGrade; // saturation, contrast, warmth, lift
out vec4 o;
vec3 aces(vec3 x){
  // ACES fitted (Stephen Hill)
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.00605, -0.07367, -0.00605, 1.07602);
  x = I * x;
  vec3 a = x*(x+0.0245786)-0.000090537, b = x*(0.983729*x+0.4329510)+0.238081;
  return clamp(O*(a/b), 0.0, 1.0);
}
vec3 tm(vec2 uv){ return aces(texture(uTex, uv).rgb * uExposure); }
float lu(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
void main(){
  vec3 c = tm(vUv);
#ifdef FXAA
  vec3 n = tm(vUv+vec2(0,uTexel.y)), s = tm(vUv-vec2(0,uTexel.y)), e = tm(vUv+vec2(uTexel.x,0)), w = tm(vUv-vec2(uTexel.x,0));
  float lc = lu(c), ln = lu(n), ls = lu(s), le = lu(e), lw = lu(w);
  float mn = min(lc, min(min(ln,ls),min(le,lw))), mx = max(lc, max(max(ln,ls),max(le,lw)));
  if (mx - mn > max(0.04, mx*0.12)){
    vec2 dir = vec2(-((ln)-(ls)), ((le)-(lw)));
    float l1 = lu(tm(vUv+uTexel*vec2(-1,1))), l2 = lu(tm(vUv+uTexel*vec2(1,1))), l3 = lu(tm(vUv+uTexel*vec2(-1,-1))), l4 = lu(tm(vUv+uTexel*vec2(1,-1)));
    dir = vec2(-((l1+l2)-(l3+l4)), ((l1+l3)-(l2+l4)));
    float red = max((l1+l2+l3+l4)*0.03125, 1.0/128.0);
    dir = clamp(dir / (min(abs(dir.x),abs(dir.y))+red), -6.0, 6.0) * uTexel;
    vec3 a = 0.5*(tm(vUv+dir*(1.0/3.0-0.5)) + tm(vUv+dir*(2.0/3.0-0.5)));
    vec3 b = a*0.5 + 0.25*(tm(vUv-dir*0.5)+tm(vUv+dir*0.5));
    float lb = lu(b);
    c = (lb < mn || lb > mx) ? a : b;
  }
#endif
  if (uBloomAmt > 0.0) c = c + (1.0-c) * aces(texture(uBloom, vUv).rgb * uBloomAmt) ;
  float l = lu(c);
  // vibrance: lift muted colours more than saturated ones
  float sat = max(c.r,max(c.g,c.b)) - min(c.r,min(c.g,c.b));
  c = max(mix(vec3(l), c, 1.0 + uGrade.x*(1.0-sat)), 0.0);
  c *= vec3(1.0+uGrade.z, 1.0, 1.0-uGrade.z);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q,q)*0.4;
  c = mix(c, uFade.rgb, uFade.a);
  c = pow(c, vec3(1.0/2.2));
  c = mix(c, c*c*(3.0-2.0*c), uGrade.y);
  float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  o = vec4(c + (dth-0.5)/255.0, 1.0);
}`;

export const SHADOW_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aDelta;
layout(location=3) in vec3 aFrom;
uniform mat4 uSVP; uniform vec3 uOffset; uniform vec4 uMorph;
void main(){
  vec3 rel = uOffset + aPos;
  float k = max(clamp((length(rel) - uMorph.x) * uMorph.y, 0.0, 1.0), uMorph.z);
  rel += aDelta*k;
  if (uMorph.w > 0.0) rel += aFrom * uMorph.w * (1.0 - k);
  gl_Position = uSVP * vec4(rel, 1.0);
}`;
export const SHADOW_FS = `void main(){}`;
