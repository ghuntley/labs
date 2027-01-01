// Physically based sky (after Hillaire 2020). Distances in kilometres.
export const ATMO_COMMON = `
const float PI = 3.14159265359;
const float RG = 6360.0;
const float RT = 6460.0;
const vec3 RAY_S = vec3(5.802, 13.558, 33.1) * 1e-3;
const float MIE_S = 3.996e-3;
const float MIE_E = 4.40e-3;
const vec3 OZO_A = vec3(0.650, 1.881, 0.085) * 1e-3;

void medium(float h, out vec3 rs, out float ms, out vec3 ext){
  h = max(h, 0.0);
  float r = exp(-h / 8.0), m = exp(-h / 1.2), o = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  rs = RAY_S * r; ms = MIE_S * m;
  ext = rs + MIE_E * m + OZO_A * o;
}
// x: cos zenith, y: altitude
vec2 transUv(float r, float mu){
  float H = sqrt(RT*RT - RG*RG);
  float rho = sqrt(max(r*r - RG*RG, 0.0));
  float disc = r*r*(mu*mu - 1.0) + RT*RT;
  float d = max(0.0, -r*mu + sqrt(max(disc, 0.0)));
  float dmin = RT - r, dmax = rho + H;
  return vec2((d - dmin) / (dmax - dmin), rho / H);
}
vec2 sphere(vec3 o, vec3 d, float R){
  float b = dot(o, d);
  vec3 c = o - d*b;
  float q = R*R - dot(c, c);
  if (q < 0.0) return vec2(1e9, -1e9);
  q = sqrt(q);
  return vec2(-b - q, -b + q);
}
float phaseR(float c){ return 3.0 / (16.0*PI) * (1.0 + c*c); }
float phaseM(float c, float g){
  float k = 3.0 / (8.0*PI) * (1.0 - g*g) / (2.0 + g*g);
  return k * (1.0 + c*c) / pow(max(1.0 + g*g - 2.0*g*c, 1e-4), 1.5);
}
`;

export const TRANS_FS = ATMO_COMMON + `
in vec2 vUv; out vec4 o;
void main(){
  float H = sqrt(RT*RT - RG*RG);
  float rho = H * vUv.y;
  float r = sqrt(rho*rho + RG*RG);
  float dmin = RT - r, dmax = rho + H;
  float d = dmin + vUv.x * (dmax - dmin);
  float mu = d == 0.0 ? 1.0 : clamp((H*H - rho*rho - d*d) / (2.0*r*d), -1.0, 1.0);
  vec3 ro = vec3(0.0, r, 0.0), rd = vec3(sqrt(max(1.0 - mu*mu, 0.0)), mu, 0.0);
  vec3 od = vec3(0.0);
  const int N = 40;
  for (int i = 0; i < N; i++){
    vec3 p = ro + rd * ((float(i)+0.5)/float(N)*d);
    vec3 rs, ext; float ms; medium(length(p)-RG, rs, ms, ext);
    od += ext * d / float(N);
  }
  o = vec4(exp(-od), 1.0);
}`;

export const ATMO_LUT = `
uniform sampler2D uTrans;
uniform sampler2D uMulti;
vec3 transmittance(float r, float mu){
  r = clamp(r, RG + 0.001, RT - 0.001);
  return texture(uTrans, transUv(r, mu)).rgb;
}
// Soft planet shadow so the terminator is not aliased.
float planetShadow(float r, float mu){
  float c = -sqrt(max(1.0 - (RG*RG)/(r*r), 0.0));
  return smoothstep(c - 0.01, c + 0.01, mu);
}
vec3 sunTrans(vec3 p, vec3 sun){
  float r = max(length(p), RG + 0.002);
  float mu = dot(p, sun) / length(p);
  return transmittance(r, mu) * planetShadow(r, mu);
}
vec3 multiScat(float r, float mu){
  vec2 uv = vec2(mu*0.5+0.5, (r-RG)/(RT-RG));
  uv = clamp(uv, 0.0, 1.0) * (31.0/32.0) + 0.5/32.0;
  return texture(uMulti, uv).rgb;
}
`;

export const MULTI_FS = ATMO_COMMON + `
uniform sampler2D uTrans;
in vec2 vUv; out vec4 o;
void main(){
  vec2 uv = (vUv * 32.0 - 0.5) / 31.0;
  float mu = uv.x*2.0-1.0;
  float r = RG + clamp(uv.y, 0.002, 0.998) * (RT-RG);
  vec3 ro = vec3(0.0, r, 0.0), sun = vec3(sqrt(max(1.0-mu*mu,0.0)), mu, 0.0);
  vec3 L2 = vec3(0.0), F = vec3(0.0);
  const int D = 32; const int N = 20;
  for (int k = 0; k < D; k++){
    float a = (float(k%8)+0.5)/8.0, b = (float(k/8)+0.5)/4.0;
    float th = 2.0*PI*a, ph = acos(1.0-2.0*b);
    vec3 rd = vec3(cos(th)*sin(ph), cos(ph), sin(th)*sin(ph));
    vec2 tg = sphere(ro, rd, RG), tt = sphere(ro, rd, RT);
    bool ground = tg.x > 0.0 && tg.x < 1e8;
    float tm = ground ? tg.x : tt.y;
    float dt = tm/float(N);
    vec3 T = vec3(1.0), L = vec3(0.0), f = vec3(0.0);
    for (int i = 0; i < N; i++){
      vec3 p = ro + rd*((float(i)+0.5)*dt);
      float pr = length(p);
      vec3 rs, ext; float ms; medium(pr-RG, rs, ms, ext);
      vec3 sc = rs + ms;
      float smu = dot(p/pr, sun);
      vec3 st = texture(uTrans, transUv(pr, smu)).rgb * (sphere(p, sun, RG).x > 0.0 && sphere(p,sun,RG).x<1e8 ? 0.0 : 1.0);
      vec3 sT = exp(-ext*dt);
      vec3 S = sc * st / (4.0*PI);
      L += T * (S - S*sT) / max(ext, 1e-7);
      f += T * (sc - sc*sT) / max(ext, 1e-7);
      T *= sT;
    }
    if (ground){
      vec3 p = ro + rd*tm; vec3 n = normalize(p);
      L += T * texture(uTrans, transUv(RG+0.01, dot(n,sun))).rgb * max(dot(n,sun),0.0) * 0.3 / PI;
    }
    L2 += L/float(D); F += f/float(D);
  }
  o = vec4(L2 / (1.0 - F), 1.0);
}`;

// Shared integrator.
export const SCATTER = `
uniform float uHaze;
void scatterSeg(vec3 ro, vec3 rd, float ta, float tb, vec3 sun, int N, float pw, float pr, float pm, inout vec3 L, inout vec3 T){
  // pw > 0 clusters samples at ta; the caller orders segments front to back.
  float len = tb - ta;
  float prev = 0.0;
  for (int i = 0; i < N; i++){
    float a = (float(i)+1.0)/float(N);
    float nxt = len * (pw > 0.0 ? pow(a, pw) : 1.0 - pow(1.0-a, -pw));
    float dt = nxt - prev;
    vec3 p = ro + rd * (ta + prev + dt*0.5);
    prev = nxt;
    float r = length(p);
    vec3 rs, ext; float ms; medium(r-RG, rs, ms, ext);
    float mu = dot(p, sun)/r;
    float rc = max(r, RG+0.002);
    vec3 st = transmittance(rc, mu) * planetShadow(rc, mu);
    vec3 S = (rs*pr + ms*pm) * st + (rs + ms) * multiScat(rc, mu);
    vec3 sT = exp(-ext*dt);
    L += T * (S - S*sT) / max(ext, vec3(1e-7));
    T *= sT;
  }
}
void scatter(vec3 ro, vec3 rd, float t0, float t1, vec3 sun, int N, out vec3 L, out vec3 T){
  L = vec3(0.0); T = vec3(1.0);
  float c = dot(rd, sun);
  float pr = phaseR(c), pm = phaseM(c, 0.78);
  // Split at the point of closest approach and cluster samples around it.
  float tc = clamp(-dot(ro, rd), t0, t1);
  float a = tc - t0, b = t1 - tc;
  if (a > 1.0 && b > 1.0){
    int na = max(2, int(float(N) * a / (a+b) + 0.5)); na = min(na, N-2);
    scatterSeg(ro, rd, t0, tc, sun, na, -2.0, pr, pm, L, T);
    scatterSeg(ro, rd, tc, t1, sun, N-na, 2.0, pr, pm, L, T);
  } else if (a > b) scatterSeg(ro, rd, t0, t1, sun, N, -2.0, pr, pm, L, T);
  else scatterSeg(ro, rd, t0, t1, sun, N, 2.5, pr, pm, L, T);
}
`;
