import { ATMO_COMMON, ATMO_LUT } from './atmo.js';
import { COMMON, VIEW, CLOUDS } from './shaders.js';

// One cloud field, integrated two ways: a lit shell from high up and a
// ray-marched slab near and inside the layer. Output is premultiplied
// radiance with transmittance in alpha.
export const CLOUD_FS = ATMO_COMMON + ATMO_LUT + COMMON + VIEW + CLOUDS + `
in vec2 vUv;
uniform sampler2D uDepth;
uniform int uSteps;
uniform float uPixAng;
out vec4 o;

const float SIGMA = 9.0; // extinction per km at density 1

float hg(float c, float g){ float g2=g*g; return (1.0-g2)/(4.0*PI*pow(1.0+g2-2.0*g*c,1.5)); }
float slabTop(float cov){ return mix(0.22, 0.95, smoothstep(0.35, 1.0, cov)); }
float profile(float hf, float cov){
  float h = hf / slabTop(cov);
  return smoothstep(0.0, 0.18, h) * (1.0 - smoothstep(0.35, 1.0, h));
}

float density(vec3 q, float hf, float cov, float ero, float lod){
  float pr = profile(hf, cov);
  if (pr <= 0.001 || cov <= 0.001) return 0.0;
  vec4 n = textureLod(uNoise3, q * (1.0/14.0), lod);
  float shape = n.r * 0.75 + n.g * 0.35;
  float d = clamp((shape * (0.55 + 0.45*pr) - (1.0 - cov)) / max(cov, 0.05), 0.0, 1.0);
  d *= pr * 1.6;
  if (ero > 0.0 && d > 0.0){
    float e = textureLod(uNoise3, q * (1.0/2.3) + 0.37, max(lod, 0.0)).b;
    d -= (1.0 - e) * 0.55 * ero;
    float e2 = textureLod(uNoise3, q * (1.0/0.45) + 0.71, 0.0).a;
    d -= (e2 - 0.3) * 0.25 * ero * ero;
  }
  return clamp(d, 0.0, 1.0);
}

vec3 cloudAmbient(float mu){
  return uSunE * (multiScat(RG + 3.0, mu) * 1.6 + vec3(0.010, 0.016, 0.028) * smoothstep(-0.15, 0.5, mu));
}
vec3 cloudSun(float h, float mu){
  float r = RG + h;
  return uSunE * transmittance(r, mu) * planetShadow(r, mu);
}
// Approximate air between the eye and a cloud sample.
void aerial(vec3 ro, vec3 rd, float t, float mu, inout vec3 L, float alpha){
  vec2 ta = sphere(ro, rd, RT);
  float t0 = max(ta.x, 0.0);
  float len = max(t - t0, 0.0);
  float h0 = max(length(ro + rd*t0) - RG, 0.0), h1 = max(length(ro + rd*t) - RG, 0.0);
  float hm = min(h0, h1), hx = max(h0, h1);
  float dh = hx - hm;
  float colR = dh < 0.05 ? len * exp(-hm/8.0) : len * 8.0 * (exp(-hm/8.0) - exp(-hx/8.0)) / dh;
  vec3 tr = exp(-(RAY_S * colR + MIE_E * colR * 0.12));
  vec3 insc = (1.0 - tr) * uSunE * (0.10 + 0.25*max(mu,0.0)) * smoothstep(-0.15, 0.25, mu) * 0.55;
  insc *= mix(vec3(1.0), transmittance(RG + 6.0, mu), 0.6);
  L = L * tr + insc * alpha;
}

void main(){
  vec3 rd;
  float sd = fetchDist(uDepth, vUv, rd);
  vec3 ro = uCamA;
  vec3 rda = normalize(rd * uToA);
  float kmPerM = length(rd * uToA);
  float tmax = sd > 0.0 ? sd*kmPerM : 1e9;
  float camR = length(ro), camH = camR - RG;
  float rLo = RG + CL_LO, rHi = RG + CL_HI, rMid = RG + CL_LO + 1.6;
  float thick = CL_HI - CL_LO;
  vec2 hi = sphere(ro, rda, rHi);
  o = vec4(0.0, 0.0, 0.0, 1.0);
  if (hi.y <= 0.0 || hi.x > tmax) return;
  float c = dot(rda, uSun);

#ifdef SHELL_ONLY
  float vol = 0.0;
#else
  float vol = 1.0 - smoothstep(40.0, 120.0, camH);
#endif
  vec3 L = vec3(0.0); float T = 1.0;

  float maxLen = 60.0;
  vec2 s = sphere(ro, rda, rMid);
  float t = camR > rMid ? s.x : s.y;
  // Beyond the marched range the shell carries on, so the horizon keeps its cloud.
  float farK = 0.0;
#ifndef SHELL_ONLY
  if (vol > 0.0 && t > 0.0 && t < 1e8){
    farK = vol * smoothstep(maxLen*0.55, maxLen, camR > rHi ? t - max(hi.x, 0.0) : t);
  }
#endif
  if (vol < 0.999 || farK > 0.001){
    if (t > 0.0 && t < 1e8 && t < tmax){
      vec3 p = ro + rda*t; vec3 n = p / rMid;
      float mu = dot(n, uSun);
      float fp = t * uPixAng / max(abs(dot(n, rda)), 0.15);
      float cov = cloudField(p, fp);
      if (cov > 0.002){
        vec3 q = cloudDir(p);
        float lodN = log2(max(fp * 64.0 / 14.0, 1.0));
        float od = cov*cov*5.0;
        if (fp < 3.0){
          float dsum = 0.0;
          for (int i = 0; i < 4; i++){
            float hf = 0.06 + float(i)*0.16;
            dsum += density(q + n*hf*thick, hf, cov, 0.0, lodN);
          }
          od = mix(dsum*0.16*thick*SIGMA*0.8, od, smoothstep(1.0, 3.0, fp));
        }
        float viewk = 1.0 / max(abs(dot(n, rda)), 0.25);
        float a = 1.0 - exp(-od * min(viewk, 3.0));
        vec3 ts = uSun - n*mu;
        float off = clamp(fp*3.0, 4.0, 40.0);
        float cov2 = cloudField(p + ts*off, fp*1.5);
        float relief = clamp(0.5 + (cov - cov2) * 3.0, 0.0, 1.0);
        vec3 sunC = cloudSun(4.0, mu);
        float lam = clamp(mu*1.1 + 0.02, 0.0, 1.0);
        float wrapd = clamp((mu + 0.1)/1.1, 0.0, 1.0);
        vec3 lit = sunC * (0.30*lam + 0.06*wrapd) * mix(0.62, 1.18, relief) * (0.75 + 0.35*cov);
        lit += sunC * hg(c, 0.7) * 0.25 * (1.0 - a*0.7);
        float below = 1.0 - smoothstep(rMid - 0.6, rMid + 0.6, camR);
        lit *= mix(1.0, 0.45, below);
        lit += cloudAmbient(mu) * (0.8 + 0.4*relief);
        vec3 Lc = lit * a;
        aerial(ro, rda, t, mu, Lc, a);
        float k = max(1.0 - vol, farK);
        k *= mix(1.0, smoothstep(0.0, 0.12, dot(n, rda)), below);
        L = Lc * k; T = 1.0 - a*k;
      }
    }
  }
#ifndef SHELL_ONLY
  if (vol > 0.001){
    vec2 lo = sphere(ro, rda, rLo);
    bool loHit = lo.x < 1e8 && lo.y > 0.0;
    float t0, t1;
    if (camR > rHi){ t0 = max(hi.x, 0.0); t1 = loHit ? lo.x : hi.y; }
    else if (camR < rLo){ t0 = lo.y; t1 = hi.y; }
    else { t0 = 0.0; t1 = loHit ? max(lo.x, 0.0) : hi.y; }
    t1 = min(min(t1, tmax), camR > rHi ? t0 + maxLen : maxLen);
    if (t1 > t0){
      float len = t1 - t0;
      float jit = ign(gl_FragCoord.xy);
      vec3 Lv = vec3(0.0); float Tv = 1.0;
      float ph = min(mix(hg(c, 0.65), hg(c, -0.2), 0.35) * 4.0 * PI, 6.0);
      float tsum = 0.0, wsum = 0.0;
      vec3 pm0 = ro + rda * (t0 + len*0.3);
      float mu0 = dot(normalize(pm0), uSun);
      vec3 sunC = cloudSun(3.5, mu0);
      vec3 ambC = cloudAmbient(mu0);
      float fN = float(uSteps);
      float grow = mix(1.8, 1.0, smoothstep(rHi + 5.0, rHi + 40.0, camR));
      float prev = 0.0;
      vec3 qs = cloudDir(uSun);
      for (int i = 0; i < uSteps; i++){
        float nxt = len * pow((float(i)+1.0)/fN, grow);
        float dt = nxt - prev;
        float t = t0 + prev + dt*jit;
        prev = nxt;
        vec3 p = ro + rda*t;
        float r = length(p); vec3 n = p/r;
        float hf = (r - rLo)/thick;
        float fp = max(t*uPixAng*2.0, dt*0.15);
        float cov = cloudField(p, fp);
        if (cov < 0.01) continue;
        vec3 q = cloudDir(p);
        float lodN = log2(max(fp*64.0/14.0, 1.0));
        float d = density(q, hf, cov, 1.0 - smoothstep(0.05, 0.4, fp), lodN);
        if (d <= 0.002) continue;
        float sig = d * SIGMA;
        float sv = dot(n, uSun)/thick;
        float od = density(q + qs*0.25, hf + sv*0.25, cov, 0.0, lodN+1.0) * 0.4
                 + density(q + qs*0.9,  hf + sv*0.9,  cov, 0.0, lodN+1.5) * 0.9
                 + density(q + qs*2.4,  hf + sv*2.4,  cov, 0.0, lodN+2.0) * 1.8;
        od *= SIGMA * 0.55;
        float lum = exp(-od) + 0.5*exp(-od*0.3) + 0.25*exp(-od*0.1);
        float powder = mix(1.0, 1.0 - exp(-sig*0.8), 0.6 * (1.0 - max(c, 0.0)));
        float ao = clamp(hf/slabTop(cov), 0.0, 1.0);
        vec3 S = sunC * lum * (0.55 + 0.45*ph) * powder * 0.16 + ambC * mix(0.45, 1.25, ao);
        float sT = exp(-sig*dt);
        float w = Tv * (1.0 - sT);
        Lv += S * w; tsum += t*w; wsum += w;
        Tv *= sT;
        if (Tv < 0.015) break;
      }
      if (wsum > 1e-4){
        float tm = tsum / wsum;
        float a = 1.0 - Tv;
        aerial(ro, rda, tm, mu0, Lv, a);
        float fade = 1.0 - smoothstep(maxLen*0.55, maxLen, camR > rHi ? tm - t0 : tm);
        float k = vol * fade;
        L += Lv * k; T -= a * k;
      }
    }
  }
#endif
  o = vec4(L, clamp(T, 0.0, 1.0));
}`;

// Small rotated blur that dissolves the march dither.
export const CLOUD_BLUR_FS = `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUv) * 0.2;
  c += texture(uTex, vUv + uTexel*vec2( 1.2, 0.4))*0.2;
  c += texture(uTex, vUv + uTexel*vec2(-1.2,-0.4))*0.2;
  c += texture(uTex, vUv + uTexel*vec2(-0.4, 1.2))*0.2;
  c += texture(uTex, vUv + uTexel*vec2( 0.4,-1.2))*0.2;
  o = c;
}`;
