const COMMON_V = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aMat;
uniform mat4 uVP;
uniform mat4 uM;
#ifdef SKIN
uniform mat4 uBones[24];
#endif
`;

export const DEPTH_VS = COMMON_V + `
void main(){
#ifdef SKIN
  mat4 M = uBones[int(aMat.w*255.0+0.5)];
#else
  mat4 M = uM;
#endif
  gl_Position = uVP*M*vec4(aPos,1.0);
}`;
export const DEPTH_FS = `void main(){}`;

export const VS = COMMON_V + `
out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL; out vec3 vLN;
flat out vec3 vMat;
void main(){
#ifdef SKIN
  mat4 M = uBones[int(aMat.w*255.0+0.5)];
#else
  mat4 M = uM;
#endif
  vec4 w = M*vec4(aPos,1.0);
  vW = w.xyz; vN = mat3(M)*aNrm.xyz; vC = aCol; vL = aPos; vLN = aNrm.xyz;
  vMat = vec3(floor(aMat.x*255.0+0.5), aMat.y*255.0/50.0, floor(aMat.z*255.0+0.5));
  gl_Position = uVP*w;
}`;

const SKY = `
uniform vec3 uSkyTop, uSkyMid, uSkyHor, uSunDir, uSunCol, uSunGlow;
uniform float uTime, uCloud;
uniform sampler2D uNoise;
vec3 skyCol(vec3 d){
  float h = d.y;
  vec3 c = mix(uSkyHor, uSkyMid, smoothstep(-0.02, 0.22, h));
  c = mix(c, uSkyTop, smoothstep(0.15, 0.75, h));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunGlow*(pow(s, 6.0)*0.35 + pow(s, 48.0)*0.6);
  return c;
}`;

export const SKY_VS = `
out vec2 vUV;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUV = p; gl_Position = vec4(p*2.0-1.0, 1.0, 1.0); }`;

export const SKY_FS = SKY + `
in vec2 vUV; out vec4 o;
uniform mat4 uInvVP; uniform vec3 uEye; uniform vec3 uCloudCol; uniform float uSunSize; uniform vec3 uBelow;
void main(){
  vec4 p = uInvVP*vec4(vUV*2.0-1.0, 1.0, 1.0);
  vec3 d = normalize(p.xyz/p.w - uEye);
  vec3 c = skyCol(d);
  float s = dot(d, uSunDir);
  c += uSunCol*smoothstep(1.0-uSunSize, 1.0-uSunSize*0.7, s)*6.0*step(0.00001,uSunSize);
  if (uCloud > 0.0 && d.y > 0.0) {
    vec2 uv = d.xz/(d.y+0.12);
    float n = texture(uNoise, uv*0.09+vec2(uTime*0.004,0.0)).r*0.6 + texture(uNoise, uv*0.23+vec2(uTime*0.007,0.3)).g*0.3 + texture(uNoise, uv*0.7).b*0.1;
    float cov = smoothstep(0.62-uCloud*0.35, 0.85-uCloud*0.2, n)*smoothstep(0.0,0.15,d.y);
    float lit = texture(uNoise, uv*0.09+uSunDir.xz*0.03+vec2(uTime*0.004,0.0)).r;
    vec3 cc = uCloudCol*(0.75+0.6*clamp((n-lit)*3.0+0.4,0.0,1.0)) + uSunGlow*pow(max(s,0.0),5.0)*0.8;
    c = mix(c, cc, cov*0.85);
  }
  c = mix(c, uBelow, smoothstep(0.0, -0.25, d.y));
  o = vec4(c, 1.0);
}`;

export const FS = SKY + `
in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vL; in vec3 vLN;
flat in vec3 vMat;
out vec4 o;
uniform vec3 uEye, uAmbSky, uAmbGround, uFogCol, uFogSun;
uniform vec4 uFog; // density, height falloff, base, max
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL];
uniform int uNL;
uniform vec4 uTint; // rgb add (flash), a = alpha/dissolve
uniform vec4 uRim;  // rgb, strength
uniform vec4 uMisc; // x wetness, y window glow, z snow cover, w emissive scale
uniform vec4 uFade; // z: env reflection, w: foreground darkening
uniform float uHaze;
#ifdef SHADOW
uniform sampler2DShadow uShadow; uniform mat4 uSVP;
float shadowAt(vec3 w, vec3 n){
  vec4 s = uSVP*vec4(w+n*0.06,1.0); vec3 q = s.xyz*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float t = 1.0/float(SHADOW);
  float r = texture(uShadow, vec3(q.xy, q.z-0.0015));
#ifdef SOFT
  r += texture(uShadow, vec3(q.xy+vec2(t,-t)*1.2, q.z-0.0015));
  r += texture(uShadow, vec3(q.xy+vec2(-t,t)*1.2, q.z-0.0015));
  r += texture(uShadow, vec3(q.xy+vec2(t,t)*1.2, q.z-0.0015));
  r += texture(uShadow, vec3(q.xy+vec2(-t,-t)*1.2, q.z-0.0015));
  r *= 0.2;
#endif
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), min(q.xy, 1.0-q.xy));
  return mix(1.0, r, e.x*e.y);
}
#else
float shadowAt(vec3 w, vec3 n){ return 1.0; }
#endif
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float nz(vec2 p){ return texture(uNoise, p).r; }
float nz2(vec2 p){ return texture(uNoise, p).g; }
float nz3(vec2 p){ return texture(uNoise, p).b; }

void main(){
  vec3 N = normalize(vN);
  vec3 alb = vC.rgb*vC.rgb; // to linear-ish
  float ao = vC.a;
  int m = int(vMat.x+0.5);
  float em = vMat.y*uMisc.w;
  float aux = vMat.z;
  vec3 emis = alb*em;
  float gloss = 0.0, spec = 0.0;
  vec3 an = abs(vLN);
  vec2 uv = an.y > 0.6 ? vL.xz : (an.x > 0.6 ? vL.zy : vL.xy);
  vec3 V = normalize(uEye - vW);
  float dist = length(uEye - vW);

  if (uTint.a < 0.999) { if (h21(floor(gl_FragCoord.xy)) > uTint.a) discard; }

  if (m == 1) { // dressed stone
    vec2 b = uv*vec2(0.9, 1.8); b.x += floor(b.y)*0.5;
    vec2 f = fract(b); float j = smoothstep(0.0,0.05,f.x)*smoothstep(0.0,0.08,f.y);
    float fade = 1.0-smoothstep(30.0,90.0,dist);
    alb *= mix(1.0, 0.82+0.18*j+0.12*(h21(floor(b))-0.5), fade)*(0.85+0.3*nz(uv*0.05));
  } else if (m == 2 || m == 20 || m == 23) { // facades with windows
    if (an.y < 0.6) {
      vec2 cs = m==2 ? vec2(2.6,3.3) : m==20 ? vec2(3.0,3.6) : vec2(4.0,4.5);
      vec2 g = uv/cs; vec2 id = floor(g), f = fract(g);
      vec2 w = m==20 ? vec2(0.12,0.2) : vec2(0.28,0.2);
      float win = step(w.x,f.x)*step(f.x,1.0-w.x)*step(w.y,f.y)*step(f.y,0.86);
      float r = h21(id+aux*7.13+floor(vL.z*0.05));
      float lod = smoothstep(120.0, 420.0, dist);
      win = mix(win, 0.35, lod*0.7);
      float on = step(1.0-uMisc.y*(m==20?0.25:0.6), r);
      vec3 glass = mix(vec3(0.03,0.04,0.06), skyCol(reflect(-V,N))*0.35, 0.5);
      vec3 warm = mix(vec3(1.0,0.62,0.28), vec3(1.0,0.85,0.6), fract(r*13.7));
      if (m==20) warm = mix(vec3(0.5,0.6,0.7), warm, 0.3);
      alb *= 0.9+0.2*nz(uv*0.03);
      if (m==2) alb *= 0.85+0.15*step(0.08,f.y);
      alb = mix(alb, glass, win);
      emis += warm*win*mix(on, uMisc.y*0.5, lod)*(0.9+1.2*fract(r*7.1))*(m==23?0.8:1.3);
      gloss = win*0.5;
    }
  } else if (m == 3 || m == 19) { // wet paving / cobbles
    float n1 = nz(uv*0.045), n2 = nz2(uv*0.21);
    vec2 b = m==19 ? uv*vec2(2.2,3.2) : uv*vec2(0.7,1.1);
    b.x += floor(b.y)*0.5; vec2 f = fract(b);
    float j = smoothstep(0.0,0.08,min(f.x,f.y));
    float fade = 1.0-smoothstep(25.0,70.0,dist);
    alb *= mix(1.0,(0.7+0.3*j)*(0.85+0.3*h21(floor(b))),fade)*(0.8+0.4*n2);
    float puddle = smoothstep(0.48,0.6,n1+0.1*n2)*uMisc.x;
    gloss = mix(0.25*uMisc.x, 1.0, puddle);
    alb *= 1.0-0.5*puddle;
    N = normalize(N + vec3(n2-0.5,0.0,nz3(uv*0.3)-0.5)*0.25*(1.0-puddle)*fade + vec3(0.0));
  } else if (m == 4) { // deco carpet
    vec2 g = uv*0.8; vec2 f = fract(g)-0.5;
    float d = max(abs(f.x),abs(f.y)); float hex = abs(f.x)*0.87+abs(f.y)*0.5; hex = max(hex, abs(f.y));
    float ring = smoothstep(0.03,0.0,abs(hex-0.36)-0.03)+smoothstep(0.03,0.0,abs(hex-0.2)-0.02);
    alb = mix(alb, alb*vec3(0.4,0.22,0.15), clamp(ring,0.0,1.0)*0.8);
    alb = mix(alb, vec3(0.16,0.025,0.015), step(hex,0.12)*0.8);
    alb *= 0.85+0.3*nz3(uv*0.5);
  } else if (m == 5) { // wallpaper
    vec2 g = uv*vec2(1.6,1.1); float s = sin(g.x*6.2831)*0.5+0.5;
    vec2 f = fract(g*vec2(1.0,1.0)+vec2(0.0,floor(g.x)*0.5))-0.5;
    float dia = smoothstep(0.3,0.26,abs(f.x)+abs(f.y)*0.8)*smoothstep(0.12,0.16,abs(f.x)+abs(f.y)*0.8);
    alb *= (0.9+0.1*s)*(0.85+0.3*nz(uv*0.08)); alb += alb*dia*0.3;
  } else if (m == 6) { // snow
    float n1 = nz(uv*0.03), n2 = nz2(uv*0.15);
    alb *= 0.9+0.12*n1;
    N = normalize(N+vec3(n1-0.5,0.0,n2-0.5)*0.35);
    spec = step(0.93, h21(floor(uv*18.0)))*0.6*(1.0-smoothstep(10.0,30.0,dist));
  } else if (m == 7) { // board concrete
    vec2 g = uv/vec2(3.0,1.5); vec2 f = fract(g);
    float j = smoothstep(0.0,0.015,f.x)*smoothstep(0.0,0.03,f.y);
    float n1 = nz(uv*0.07), n2 = nz(vec2(uv.x*0.4, uv.y*0.02));
    alb *= (0.75+0.25*j)*(0.75+0.4*n1)*(0.85+0.25*n2)*(0.93+0.14*h21(floor(g)));
    vec2 hole = abs(fract(g*vec2(2.0,1.0))-0.5); alb *= 1.0-0.4*step(length(hole-vec2(0.3,0.25)),0.025);
  } else if (m == 8) { // wood
    float g = nz(vec2(uv.x*0.05, uv.y*0.9)); float p = step(0.04, fract(uv.y*2.5));
    alb *= (0.7+0.5*g)*(0.8+0.2*p); gloss = 0.15;
  } else if (m == 10) { // water
    vec2 q = vW.xz;
    float a = nz(q*vec2(0.02,0.09)+uTime*vec2(0.004,0.02)), b = nz2(q*vec2(0.06,0.3)-uTime*vec2(0.01,0.03));
    float fall = 1.0/(1.0+dist*0.02);
    N = normalize(vec3((a-0.5)*0.25*fall, 1.0, (b-0.5)*0.5*fall+ (a-0.5)*0.2));
    gloss = 1.0; alb *= 0.5;
  } else if (m == 11) { gloss = 0.55; spec = 1.0; }
  else if (m == 12) { // glass; lit panes get curtains, falloff and clutter
    gloss = 0.9;
    if (em > 0.0) {
      vec2 q = uv + aux*3.7;
      float cur = smoothstep(0.3,0.7,nz(vec2(q.x*0.35, fract(aux*0.37))));
      float grad = 0.6+0.4*sin(uv.y*1.9+aux);
      float clutter = smoothstep(0.5,0.62,nz2(q*vec2(0.5,0.25)));
      emis *= (0.4+0.6*cur)*grad*(1.0-0.5*clutter);
      gloss = 0.3;
    }
    alb *= 0.3;
  } else if (m == 13) { // zinc / slate roof
    float s = smoothstep(0.0,0.1,fract(uv.x*1.6)); alb *= (0.8+0.2*s)*(0.85+0.3*nz(uv*0.1)); gloss = 0.2*uMisc.x+0.08;
  } else if (m == 15) { // leaves: broken-up clumps
    vec2 q = vW.xy*0.9+vW.z*0.7; float l1 = nz2(q*0.5), l2 = nz3(q*1.7);
    alb *= 0.45+0.9*l1*(0.6+0.8*l2);
    N = normalize(N + vec3(l1-0.5, l2-0.5, nz3(q*1.3+3.1)-0.5)*1.3);
  }
  else if (m == 16) { // marble; aux 1 lays a bordered checker
    vec2 g = uv*0.5; float c = mod(floor(g.x)+floor(g.y),2.0);
    float vein = smoothstep(0.02,0.0,abs(nz(uv*0.08+c)-0.5));
    alb = mix(alb, alb*vec3(0.62,0.55,0.5), c*step(0.5,aux)); vec2 gf = abs(fract(g)-0.5); alb *= 1.0-0.35*smoothstep(0.47,0.5,max(gf.x,gf.y)); alb = mix(alb*(0.85+0.3*nz(uv*0.1)), alb*1.3, vein*0.4); gloss = 0.45;
  } else if (m == 17) { // dream matter: lucid glass with a moving lattice
    vec2 g = (vW.xy+vW.z*0.5)*1.5; vec2 f = abs(fract(g+vec2(uTime*0.2,0.0))-0.5);
    float l = smoothstep(0.42,0.5,max(f.x,f.y));
    float fr = pow(1.0-max(dot(N,V),0.0),2.0);
    float pulse = 0.6+0.4*sin(uTime*3.0+vW.x*0.7+vW.y*0.5);
    emis = alb*(0.25+l*1.6+fr*1.5)*pulse*max(em,0.4);
    alb *= 0.2; gloss = 0.6;
  } else if (m == 21) { // ice
    float n1 = nz(uv*0.12); float cr = smoothstep(0.015,0.0,abs(nz2(uv*0.08)-0.5));
    alb *= 0.75+0.5*n1; emis += alb*0.12+vec3(0.5,0.8,1.0)*cr*0.5; gloss = 0.8;
  } else if (m == 14) { alb *= 0.9+0.2*nz3(uv*0.8); }

  // settled snow on upward faces
  if (uMisc.z > 0.0 && (m==7||m==1||m==15||m==13||m==0||m==8) ) {
    float s = smoothstep(0.55,0.8,N.y+ (nz(vW.xz*0.2)-0.5)*0.5)*uMisc.z;
    alb = mix(alb, vec3(0.82,0.87,0.95), s);
  }

  float ndl = dot(N, uSunDir);
  float dif = m==22||m==18||m==14 ? clamp(ndl*0.8+0.2,0.0,1.0) : max(ndl,0.0);
  float sh = dif > 0.0 ? shadowAt(vW, N) : 0.0;
  if (m==23) sh = 1.0;
  vec3 amb = mix(uAmbGround, uAmbSky, N.y*0.5+0.5)*ao;
  vec3 col = alb*(amb + uSunCol*dif*sh*mix(0.6,1.0,ao));
  vec3 sp = vec3(0.0);
  vec3 H = normalize(uSunDir+V);
  float shin = mix(16.0, 180.0, gloss);
  if (gloss+spec > 0.0) sp += uSunCol*pow(max(dot(N,H),0.0), shin)*(gloss*2.0+spec)*sh;

  for (int i=0;i<MAXL;i++){
    if (i>=uNL) break;
    vec3 L = uLP[i].xyz - vW; float d2 = dot(L,L); float r = uLP[i].w;
    if (d2 > r*r) continue;
    float d = sqrt(d2); L /= d;
    float att = 1.0 - d/r; att *= att;
    float k = m==22||m==18||m==14 ? clamp(dot(N,L)*0.7+0.3,0.0,1.0) : max(dot(N,L),0.0);
    col += alb*uLC[i].rgb*att*k*mix(0.5,1.0,ao);
    if (gloss > 0.0) {
      // stretched highlight, as on a wet street
      vec3 R = reflect(-V,N);
      vec3 dh = R-L; 
      float s = (m==3||m==19||m==10) ? exp(-abs(dh.x)*14.0)*exp(-abs(dh.z+dh.y)*2.5) : pow(max(dot(R,L),0.0), 60.0);
      sp += uLC[i].rgb*s*att*gloss*1.5;
    }
  }
  if (gloss > 0.0) {
    float fr = 0.04+0.96*pow(1.0-max(dot(N,V),0.0),5.0);
    vec3 R = reflect(-V,N); R.y = abs(R.y);
    vec3 env = skyCol(R)*uFade.z;
    if (m==11) { col = col*0.6 + alb*(env*1.5+amb)*1.2; }
    else col += env*mix(fr, 0.25+fr*0.75, 0.3)*gloss*ao;
  }
  col += sp + emis;
  if (uRim.a > 0.0) { float r = pow(1.0-max(dot(N,V),0.0), 2.5); col += uRim.rgb*r*uRim.a*(0.55+0.45*N.y); }
  col += uTint.rgb;

  // atmosphere
  float fd = max(dist-uFog.z, 0.0);
  float fog = 1.0-exp(-fd*uFog.x*exp(-max(vW.y,0.0)*uFog.y));
  fog = min(fog*uHaze, uFog.w);
  float sd = pow(max(dot(-V,uSunDir),0.0),6.0);
  col *= 1.0 - uFade.w*smoothstep(1.5, 8.0, vW.z);
  col = mix(col, uFogCol + uFogSun*sd, fog);
  o = vec4(col, 1.0);
}`;

// particles, streaks, glows, telegraphs: one instanced quad each
export const FX_VS = `
layout(location=0) in vec4 iPos;  // xyz, size
layout(location=1) in vec4 iCol;
layout(location=2) in vec4 iAx;   // xyz axis (stretch) , w shape
layout(location=3) in vec4 iEx;   // rotation, param, mode(0 billboard,1 axial,2 flat xy,3 flat xz), param2
uniform mat4 uVP; uniform vec3 uRight, uUp;
out vec2 vQ; out vec4 vC; flat out vec3 vS;
void main(){
  vec2 q = vec2(gl_VertexID&1, (gl_VertexID>>1)&1)*2.0-1.0;
  vQ = q; vC = iCol; vS = vec3(iAx.w, iEx.y, iEx.w);
  float c = cos(iEx.x), s = sin(iEx.x); vec2 r = vec2(q.x*c-q.y*s, q.x*s+q.y*c);
  vec3 w;
  int mode = int(iEx.z+0.5);
  if (mode==0) w = iPos.xyz + (uRight*r.x+uUp*r.y)*iPos.w;
  else if (mode==1) { vec3 ax = iAx.xyz; vec3 side = normalize(cross(ax, cross(uRight,uUp))+1e-5); w = iPos.xyz + ax*q.y + side*q.x*iPos.w; }
  else if (mode==2) w = iPos.xyz + vec3(r*iAx.xy, 0.0);
  else w = iPos.xyz + vec3(r.x*iAx.x, 0.0, r.y*iAx.y);
  gl_Position = uVP*vec4(w,1.0);
}`;
export const FX_FS = `
in vec2 vQ; in vec4 vC; flat in vec3 vS; out vec4 o;
uniform float uTime;
void main(){
  int s = int(vS.x+0.5); float d = length(vQ); float a = 0.0; vec3 c = vC.rgb;
  if (s==0) { a = max(1.0-d,0.0); a*=a; }                         // glow
  else if (s==1) { a = smoothstep(1.0,0.6,d); }                   // disc
  else if (s==2) { float q = d-(0.97-vS.y); a = q>0.0 ? smoothstep(vS.y,0.0,q) : exp(q/(vS.y*3.0))*0.35+exp(q/(vS.y*0.8))*0.75; a *= step(d,1.0); } // ring with a soft wake
  else if (s==3) { a = (1.0-abs(vQ.x))*(1.0-vQ.y*vQ.y); a*=a*1.5; } // streak
  else if (s==4) { // slash arc
    // a crescent centred on +x, heaviest toward its leading (+angle) end
    float t = atan(vQ.y, vQ.x)/3.0+0.5;
    float span = smoothstep(0.0,0.65,t)*smoothstep(1.0,0.8,t);
    float w = 0.16*span; a = smoothstep(w,0.0,abs(d-0.8+w*0.5))*span; a = a*a*1.2;
  }
  else if (s==5) { // hatched danger box
    vec2 e = abs(vQ); float edge = smoothstep(0.86,0.97,max(e.x,e.y));
    float hatch = step(0.5, fract((vQ.x*vS.z+vQ.y)*3.0 - uTime*1.5));
    float fill = step(vQ.y*0.5+0.5, vS.y);
    a = edge*0.9 + 0.12 + hatch*0.16 + fill*0.3;
  }
  else if (s==6) { float y = vQ.y*0.5+0.5; a = (1.0-abs(vQ.x)); a = a*a*(1.0-y)*smoothstep(0.0,0.08,y); } // light shaft / pillar
  else if (s==7) { a = step(max(abs(vQ.x),abs(vQ.y)),1.0)*(0.7+0.3*step(0.0,vQ.x*vQ.y)); } // shard
  else if (s==8) { float x=abs(vQ.x); a = smoothstep(1.0,0.0,x)*smoothstep(1.0,0.7,abs(vQ.y)); a*=a; } // beam
  else if (s==9) { // filled pie / danger disc
    float edge = smoothstep(0.08,0.0,abs(d-0.94)); a = (edge + step(d,1.0)*0.18 + step(d,vS.y)*0.35);
  }
  else if (s==10) { float y=vQ.y*0.5+0.5; float x=abs(vQ.x)/(0.35+0.65*y); a = max(1.0-x,0.0)*(1.0-y)*(1.0-y)*smoothstep(0.0,0.1,y); } // cone down->up reversed by caller
  else if (s==11) { vec2 b=abs(vQ); a = step(b.x+b.y,1.0); } // diamond
  else if (s==12) { a = smoothstep(1.0,0.2,d)*0.9; float n = sin(vQ.x*5.0+vS.y*20.0)*sin(vQ.y*4.0+vS.y*9.0); a *= 0.75+0.25*n; } // smoke
  else if (s==14) { float t = fract(0.25-atan(vQ.y,vQ.x)/6.28318); float ring = smoothstep(0.16,0.1,abs(d-0.78)); a = ring*(t<vS.y?1.0:0.15); } // progress
  else if (s==13) { vec2 b=abs(vQ); a = smoothstep(1.0,0.85,max(b.x,b.y)); } // soft box
  o = vec4(c*a*vC.a, a*vC.a);
}`;

export const DOWN_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr;
void main(){
  vec3 c = texture(uT,vUV).rgb*4.0;
  c += texture(uT,vUV+uPx*vec2(-1,-1)).rgb+texture(uT,vUV+uPx*vec2(1,-1)).rgb+texture(uT,vUV+uPx*vec2(-1,1)).rgb+texture(uT,vUV+uPx*vec2(1,1)).rgb;
  c /= 8.0;
  if (uThr>0.0){ c = min(c, vec3(30.0)); float l = max(c.r,max(c.g,c.b)); c *= max(l-uThr,0.0)/max(l,1e-4); }
  o = vec4(c,1.0);
}`;
export const UP_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){
  vec3 c = vec3(0.0);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture(uT, vUV+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j)));
  o = vec4(c/16.0,1.0);
}`;
export const FINAL_FS = `
in vec2 vUV; out vec4 o;
uniform sampler2D uT, uB;
uniform vec4 uG;    // exposure, bloom, saturation, vignette
uniform vec3 uLift, uGain;
uniform vec4 uFx;   // fade to black, white flash, aberration, warp
uniform vec4 uFx2;  // desaturate-hurt, time, grain, letterbox-free radial
uniform vec3 uFlashCol;
uniform vec2 uPx;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv = vUV; vec2 cc = uv-0.5;
  if (uFx.w>0.0){ float r=length(cc); uv += cc*sin(r*18.0-uFx2.y*6.0)*0.012*uFx.w; uv = 0.5+(uv-0.5)*(1.0-0.08*uFx.w); }
  vec3 c;
#ifdef FXAA
  vec3 nw=texture(uT,uv+vec2(-1,-1)*uPx).rgb, ne=texture(uT,uv+vec2(1,-1)*uPx).rgb, sw=texture(uT,uv+vec2(-1,1)*uPx).rgb, se=texture(uT,uv+vec2(1,1)*uPx).rgb, mid=texture(uT,uv).rgb;
  const vec3 L=vec3(0.299,0.587,0.114);
  float a=dot(nw,L),b=dot(ne,L),d=dot(sw,L),e=dot(se,L),m=dot(mid,L);
  a/=1.0+a;b/=1.0+b;d/=1.0+d;e/=1.0+e;m/=1.0+m;
  float lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
  c=mid;
  if(hi-lo>0.06){ vec2 dir=vec2(-((a+b)-(d+e)),((a+d)-(b+e))); float rd=max((a+b+d+e)*0.03125,1.0/128.0); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-6.0,6.0)*uPx;
    c=0.5*(texture(uT,uv+dir*-0.17).rgb+texture(uT,uv+dir*0.17).rgb); c=mix(c,0.5*c+0.25*(texture(uT,uv-dir*0.5).rgb+texture(uT,uv+dir*0.5).rgb),0.7);}
#else
  c = texture(uT,uv).rgb;
#endif
  if (uFx.z>0.0){ vec2 k=cc*uFx.z*0.02; c.r=texture(uT,uv+k).r; c.b=texture(uT,uv-k).b; }
  c += texture(uB,uv).rgb*uG.y;
  c *= uG.x;
  c = aces(c);
  c = pow(c, vec3(1.0/2.2));
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(vec3(l), c, uG.z*(1.0-uFx2.x*0.7));
  c = c*uGain + uLift*(1.0-c);
  c = clamp(c,0.0,1.0); c = mix(c, c*c*(3.0-2.0*c), uFx2.w);
  float v = smoothstep(0.95,0.25,length(cc*vec2(1.0,0.85)));
  c *= mix(1.0-uG.w, 1.0, v);
  c = mix(c, vec3(0.5,0.02,0.02), uFx2.x*(1.0-v)*0.8);
  c = mix(c, uFlashCol, uFx.y);
  c *= 1.0-uFx.x;
  c += (h(gl_FragCoord.xy+fract(uFx2.y)*100.0)-0.5)*uFx2.z;
  o = vec4(c,1.0);
}`;
