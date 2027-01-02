// GLSL shared by every lit surface and the sky.

export const COMMON = /* glsl */`
#define PI 3.14159265
float sat(float x){ return clamp(x, 0., 1.); }
vec3 sat3(vec3 x){ return clamp(x, 0., 1.); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
`;

// Lighting environment. Uniforms are shared objects across materials.
export const ENV = /* glsl */`
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform samplerCube uEnv;
uniform vec3 uSH[9];
uniform float uEnvGain;
uniform vec4 uFog;       // rgb colour, a density
uniform vec4 uFogSun;    // rgb in-scatter toward the sun, a height falloff
uniform vec4 uFogP;      // x base height, y max opacity, z start, w mie g
uniform float uTime;
uniform vec4 uPL[6];     // point lights: xyz, radius
uniform vec4 uPC[6];     // rgb, unused
uniform int uPLn;
uniform vec4 uKey;       // soft fill from the camera side: rgb, rim strength
uniform vec4 uBounce;    // light bounced up from the ground or planet below: rgb, w subsurface scale
uniform vec4 uRim;       // rim light: rgb, w power
uniform vec3 uBounceDir;

vec3 shIrr(vec3 n){
  return max(vec3(0.), uSH[0]*.282095 + uSH[1]*(.488603*n.y) + uSH[2]*(.488603*n.z) + uSH[3]*(.488603*n.x)
    + uSH[4]*(1.092548*n.x*n.y) + uSH[5]*(1.092548*n.y*n.z) + uSH[6]*(.315392*(3.*n.z*n.z-1.))
    + uSH[7]*(1.092548*n.x*n.z) + uSH[8]*(.546274*(n.x*n.x-n.y*n.y)));
}
float hg(float c, float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(max(1.+g2-2.*g*c, 1e-4), 1.5)); }

vec3 fogColor(vec3 rd){
  float c = dot(rd, uSunDir);
  return uFog.rgb + uFogSun.rgb * (hg(c, uFogP.w) * 4. * PI * .25 + .25*pow(sat(c*.5+.5), 4.));
}
float fogAmount(vec3 ro, vec3 rd, float d){
  d = max(d - uFogP.z, 0.);
  float k = uFogSun.a;
  float h0 = (ro.y - uFogP.x) * k;
  float dy = rd.y * d * k;
  float integ = abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.;
  float amt = uFog.a * exp(-clamp(h0, -4., 20.)) * integ * d;
  return min(1. - exp(-max(amt, 0.)), uFogP.y);
}
vec3 applyFog(vec3 col, vec3 wpos){
  if (uFog.a <= 0.) return col;
  vec3 v = wpos - cameraPosition; float d = length(v); vec3 rd = v / max(d, 1e-4);
  return mix(col, fogColor(rd), fogAmount(cameraPosition, rd, d));
}
`;

export const BRDF = /* glsl */`
float dGGX(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float vSmith(float nv, float nl, float a){ float a2=a*a; float gv=nl*sqrt(nv*nv*(1.-a2)+a2); float gl=nv*sqrt(nl*nl*(1.-a2)+a2); return .5/max(gv+gl,1e-5); }
vec3 fSchlick(vec3 f0, float vh){ float f=pow(1.-vh,5.); return f0+(1.-f0)*f; }
vec3 envBRDF(vec3 f0, float r, float nv){
  const vec4 c0=vec4(-1,-.0275,-.572,.022); const vec4 c1=vec4(1,.0425,1.04,-.04);
  vec4 q=r*c0+c1; float a004=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;
  vec2 ab=vec2(-1.04,1.04)*a004+q.zw; return f0*ab.x+ab.y;
}
vec3 direct(vec3 n, vec3 v, vec3 l, vec3 diff, vec3 f0, float a, float nv){
  float nl = dot(n,l); if (nl <= 0.) return vec3(0.);
  vec3 h = normalize(v+l); float nh=sat(dot(n,h)), vh=sat(dot(v,h));
  vec3 F = fSchlick(f0, vh);
  vec3 spec = min(dGGX(nh,a)*vSmith(nv,nl,a), 60.) * F;
  return (diff*(1.-F)/PI + spec) * nl;
}
// Light that enters a translucent surface and leaves elsewhere: wrapped diffuse plus back-lit transmission.
vec3 subsurface(vec3 n, vec3 v, vec3 alb, vec3 tint, float k, float shadow){
  if (k <= 0.) return vec3(0.);
  float nl = dot(n, uSunDir);
  float wrapd = max(sat((nl+.5)/1.5) - sat(nl), 0.);
  float back = pow(sat(dot(v, -normalize(uSunDir+n*.4))), 4.);
  return alb*tint*uSunCol/PI*k*(wrapd*1.6 + back*1.2)*(.35+.65*shadow);
}
vec3 shade(vec3 P, vec3 n, vec3 ng, vec3 v, vec3 alb, float rough, float metal, float ao, float shadow){
  vec3 diff = alb*(1.-metal); vec3 f0 = mix(vec3(.04), alb, metal);
  float a = max(rough*rough, .02); float nv = max(dot(n,v), 1e-3);
  vec3 col = direct(n,v,uSunDir,diff,f0,max(a,.03),nv) * uSunCol * shadow;
  for (int i=0;i<6;i++){
    if (i>=uPLn) break;
    vec3 L = uPL[i].xyz-P; float d2=dot(L,L); float r=uPL[i].w;
    float att = sat(1.-d2/(r*r)); att*=att;
    if (att<=0.) continue;
    col += direct(n,v,L*inversesqrt(d2+1e-4),diff,f0,max(a,.15),nv) * uPC[i].rgb * att * (.4+.6*ao);
  }
  vec3 irr = shIrr(n) * uEnvGain;
  vec3 R = reflect(-v,n);
  R = normalize(mix(R,n,a*a*.5));
  vec3 pre = textureLod(uEnv, R, rough*6.).rgb * uEnvGain;
  float so = sat(pow(nv+ao, exp2(-16.*rough-1.))-1.+ao);
  so *= sat(1.+1.3*dot(R,ng));
  // multi-bounce occlusion keeps crevices from going grey
  vec3 mbao = max(vec3(ao), ((ao*(2.0404*alb-.3324)+(-4.7951*alb+.6417))*ao+(2.7552*alb+.6903))*ao);
  col += diff*irr*mbao + pre*envBRDF(f0,rough,nv)*so;
  col += (diff + f0*.6)*uBounce.rgb*sat(dot(n,uBounceDir)*.5+.5)*mbao;
  col += (diff + f0*.5)*uKey.rgb*(.35+.65*sat(dot(n, normalize(v+vec3(0.,.6,0.)))))*ao;
  col += uKey.rgb*uKey.w*pow(1.-nv, 4.)*ao*(.5+f0);
  col += uRim.rgb*pow(1.-nv, max(uRim.w, 1.))*sat(.4+dot(n, normalize(vec3(-uSunDir.x, .5, -uSunDir.z))))*ao;
  return col;
}
`;

export const SHADOW = /* glsl */`
#ifdef SHADOWS
uniform highp sampler2DShadow uShMap;
uniform mat4 uShMat;
uniform vec4 uShP; // texel, bias, normal offset, enabled
uniform highp sampler2DShadow uShMap2;
uniform mat4 uShMat2;
uniform vec4 uShP2;
float pcf(highp sampler2DShadow m, vec3 c, float t, float rot){
  float s=sin(rot), co=cos(rot); mat2 R=mat2(co,s,-s,co);
  float acc=0.;
  acc += texture(m, vec3(c.xy+R*vec2(-.94,-.40)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(.95,-.77)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(-.09,-.93)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(.34,.29)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(-.92,.46)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(.54,-.47)*t*.6, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(-.26,.95)*t, c.z));
  acc += texture(m, vec3(c.xy+R*vec2(.79,.62)*t, c.z));
  return acc/8.;
}
float shadowAt(vec3 P, vec3 ng, bool hero){
  float rot = ign(gl_FragCoord.xy)*6.283;
  float s = 1.;
  if (uShP2.w > 0.) {
    vec4 c = uShMat2*vec4(P+ng*uShP2.z,1.);
    if (all(greaterThan(c.xyz,vec3(.001))) && all(lessThan(c.xyz,vec3(.999)))) s = pcf(uShMap2, vec3(c.xy,c.z-uShP2.y), uShP2.x*1.5, rot);
  }
  if (hero && uShP.w > 0. && s > 0.) {
    vec4 c = uShMat*vec4(P+ng*uShP.z,1.);
    if (all(greaterThan(c.xyz,vec3(.001))) && all(lessThan(c.xyz,vec3(.999)))) s = min(s, pcf(uShMap, vec3(c.xy,c.z-uShP.y), uShP.x*1.6, rot));
  }
  return s;
}
#else
float shadowAt(vec3 P, vec3 ng, bool hero){ return 1.; }
#endif
`;

// Parallax occlusion mapping. tH holds height (1 at the surface). POM_N is the step budget.
// vt: view vector in tangent space (toward the eye). depth: relief depth in uv units.
// Returns the displaced uv in xy and the depth reached (0..1) in z.
export const POM = /* glsl */`
uniform sampler2D tH;
#ifdef POM_N
vec3 pomMarch(vec2 uv, vec3 vt, float depth, vec2 gx, vec2 gy){
  float n = mix(float(POM_N), float(POM_N)*.4, sat(vt.z));
  float dl = 1./n; vec2 duv = -vt.xy/max(vt.z, .12)*depth*dl;
  float l = 0., h = 1.-textureGrad(tH, uv, gx, gy).r, prev = h;
  for (int i=0;i<POM_N;i++){
    if (l >= h) break;
    prev = h; uv += duv; l += dl; h = 1.-textureGrad(tH, uv, gx, gy).r;
  }
  float a = h-l, b = prev-(l-dl); float w = l > 0. ? sat(a/min(a-b, -1e-5)) : 0.;
  return vec3(uv-duv*w, l-dl*w);
}
// Soft shadow cast by the relief itself.
float pomShadow(vec3 hit, vec3 lt, float depth, vec2 gx, vec2 gy){
  if (lt.z <= 0. || hit.z < .02) return 1.;
#define N (POM_N/2)
  float dl = hit.z/float(N); vec2 duv = lt.xy/max(lt.z, .15)*depth*dl; float s = 1.;
  for (int i=1;i<=N;i++){
    float f = float(i); float d = (1.-textureGrad(tH, hit.xy+duv*f, gx, gy).r) - (hit.z-dl*f);
    s = min(s, 1.+d*12.*(1.-f/float(N+1)*.5));
  }
  return sat(s);
}
#undef N
#endif
`;

export const FSQ_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }
`;
