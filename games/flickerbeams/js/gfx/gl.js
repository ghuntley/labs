// WebGL2 renderer: low internal resolution, shadow-mapped key light, baked lamp light,
// dynamic point lights, a glitching sea, and a dithering composite.
import { M4 } from './math.js';
import { STRIDE } from './mesh.js';
import { buildTextures, TS } from './textures.js';

export const MAXL = 12, MAXB = 28;

const COMMON = `
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4;
  const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (b[k]+.5)/16.; }
`;

const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aCol; layout(location=4) in vec2 aExt;
uniform mat4 uVP; uniform float uTime; uniform float uGlitch;
#ifdef SKIN
uniform mat4 uBones[${MAXB}];
#endif
out vec3 vW; out vec3 vN; out vec2 vUv; out vec4 vCol; flat out float vL; out float vSway;
${COMMON}
void main(){
  vec4 p=vec4(aPos,1.); vec3 n=aNrm; vSway=0.;
#ifdef SKIN
  mat4 B=uBones[int(aExt.y+.5)]; p=B*p; n=mat3(B)*n;
  if(uGlitch>0.){ float band=floor(p.y*6.)+floor(uTime*24.); float h=hash12(vec2(band,3.1)); if(h<.35*uGlitch) p.x+=(hash12(vec2(band,7.7))-.5)*.9*uGlitch; }
#else
  if(aExt.y>0.){ float s=aExt.y; p.x+=sin(uTime*1.7+p.x*.7+p.z*.4)*.12*s; p.z+=cos(uTime*1.3+p.x*.5)*.07*s; }
#endif
  vW=p.xyz; vN=n; vUv=aUv; vCol=aCol; vL=aExt.x;
  gl_Position=uVP*p;
}`;

const LIT_FS = `#version 300 es
${COMMON}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vCol; flat in float vL; in float vSway;
uniform sampler2DArray uTex; uniform sampler2D uLight; uniform sampler2DShadow uShadow;
uniform mat4 uSVP; uniform vec2 uWorld; uniform vec3 uSunDir, uSunCol, uAmbTop, uAmbBot, uFogCol, uEye, uCamF;
uniform vec4 uFog; // start, end, amount, height falloff
uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uNL;
uniform vec4 uFlash; uniform vec4 uTint; uniform float uTime, uRim, uFade, uShadowOn, uBake;
uniform vec4 uCut; // player xyz + radius: dither away occluders
out vec4 o;
void main(){
  vec4 tx=texture(uTex,vec3(vUv,vL));
  if(tx.a<.25) discard;
  float dith=bayer(gl_FragCoord.xy);
  if(uFade>0. && dith<uFade) discard;
#ifndef SKIN
  if(uCut.w>0. && vW.y>.6){
    vec3 d=vW-uCut.xyz; float along=dot(d,uCamF);
    if(along<-.8){ float r=length(d-uCamF*along); float k=smoothstep(uCut.w,uCut.w*.45,r); if(dith<k*.85) discard; }
  }
#endif
  float temit=clamp((1.-tx.a)*2.1,0.,1.);
  vec3 alb=tx.rgb*vCol.rgb; alb=mix(alb,alb*uTint.rgb,uTint.a);
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  // baked lamps
  vec2 lp=vW.xz+n.xz*.6;
  vec4 lm=texture(uLight,lp/uWorld);
  float hf=clamp(1.15-max(vW.y-2.5,0.)*.11,.35,1.15);
  if(vW.y<-.2) hf*=clamp(1.+vW.y*.45,0.,1.);
  vec3 bake=lm.rgb*2.*hf*(.55+.45*max(n.y,0.)+.25)*uBake;
  float ao=mix(.45,1.,lm.a);
  // key
  float ndl=max(dot(n,uSunDir),0.);
  float sh=1.;
  if(uShadowOn>0. && ndl>0.){
    vec4 sc=uSVP*vec4(vW+n*.06,1.); vec3 s=sc.xyz*.5+.5;
    if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.) sh=texture(uShadow,vec3(s.xy,s.z-.0015));
  }
  vec3 amb=mix(uAmbBot,uAmbTop,n.y*.5+.5);
  vec3 L=amb*ao + uSunCol*ndl*sh + bake*mix(.35,1.,sh*.6+.4*ao)*mix(1.,.55+.45*sh,.8);
  vec3 P=vec3(0.);
  for(int i=0;i<${MAXL};i++){ if(i>=uNL) break;
    vec3 d=uLP[i].xyz-vW; float dist=length(d); float k=clamp(1.-dist/uLP[i].w,0.,1.);
    if(k>0.) P+=uLC[i]*k*k*(.35+.65*max(dot(n,d/max(dist,.001)),0.));
  }
  // soft ceiling so stacked lights keep their colour
  float pk=max(P.r,max(P.g,P.b)); if(pk>1.) P*=(1.+(pk-1.)/(1.+(pk-1.)))/pk;
  L+=P;
  vec3 c=alb*L;
#ifdef SKIN
  vec3 V=normalize(uEye-vW);
  float rim=1.-max(dot(n,V),0.);
  c+=uRim*smoothstep(.55,.9,rim)*(uAmbTop*1.5+uSunCol*.5+bake*.5)*(.4+alb);
  c+=alb*.16;
#endif
  float e=max(vCol.a,temit);
  vec3 ec = temit>vCol.a ? tx.rgb*mix(vec3(1),vCol.rgb,.5) : vCol.rgb*mix(vec3(1),tx.rgb,.35);
  c=mix(c,ec*(1.+e*.9),clamp(e,0.,1.));
  c=mix(c,uFlash.rgb,uFlash.a);
  // fog
  float fd=length(vW-uEye);
  float f=clamp((fd-uFog.x)/(uFog.y-uFog.x),0.,1.)*uFog.z;
  f=max(f,clamp(-vW.y*uFog.w,0.,.85));
  c=mix(c,uFogCol,f*(1.-e*.5));
  o=vec4(c,1.);
}`;

const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=2) in vec2 aUv; layout(location=4) in vec2 aExt;
uniform mat4 uVP;
#ifdef SKIN
uniform mat4 uBones[${MAXB}];
#endif
out vec2 vUv; flat out float vL;
void main(){ vec4 p=vec4(aPos,1.);
#ifdef SKIN
  p=uBones[int(aExt.y+.5)]*p;
#endif
  vUv=aUv; vL=aExt.x; gl_Position=uVP*p; }`;
const DEPTH_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 vUv; flat in float vL; uniform sampler2DArray uTex; out vec4 o;
void main(){ if(texture(uTex,vec3(vUv,vL)).a<.25) discard; o=vec4(1); }`;

const SEA_VS = `#version 300 es
${COMMON}
layout(location=0) in vec2 aG;
uniform mat4 uVP; uniform vec3 uCenter; uniform float uTime, uStorm, uScale;
out vec3 vW; out float vH; out float vG;
float wave(vec2 p,float t){ return sin(p.x*.35+t*1.1+sin(p.y*.21+t*.4)*1.5)*.5+sin(p.y*.52-t*1.4+p.x*.13)*.3+sin((p.x+p.y)*1.1+t*2.1)*.12; }
void main(){
  vec2 g=aG*uScale; g*= 1.+dot(g,g)*.00012;
  vec2 p=uCenter.xz+g;
  float t=uTime;
  float h=wave(p,t)*(.35+uStorm*.5);
  // corrupted blocks heave in steps
  vec2 cell=floor(p/vec2(6.,3.)); float tk=floor(t*(1.5+uStorm*3.));
  float gl=step(.93-uStorm*.12,hash12(cell+tk*.37));
  float near=1.-smoothstep(30.,90.,length(aG*uScale));
  h=h*near + gl*near*(.25+hash12(cell)*.5)*(.5+uStorm);
  vG=gl*near; vH=h;
  vW=vec3(p.x,uCenter.y+h,p.y);
  gl_Position=uVP*vec4(vW,1.);
}`;
const SEA_FS = `#version 300 es
${COMMON}
in vec3 vW; in float vH; in float vG;
uniform sampler2D uLight, uShore; uniform vec2 uWorld; uniform float uTime, uStorm, uCalm;
uniform vec3 uDeep, uShallow, uCrest, uGlitchA, uGlitchB, uFogCol, uEye, uSunDir, uSunCol;
uniform vec4 uFog; uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform int uNL; uniform vec4 uMoonD; uniform vec3 uMoon;
out vec4 o;
void main(){
  vec2 p=vW.xz; float t=uTime;
  float g=1.-uCalm;
  // horizontal tearing of rows
  float row=floor(p.y*1.5); float tk=floor(t*6.);
  float tear=step(.985-uStorm*.05,hash12(vec2(floor(p.y*.5),floor(t*2.5))))*g;
  p.x+=tear*(hash12(vec2(row,tk))-.5)*3.;
  vec2 uv=p/uWorld;
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  float shore=mix(1.,texture(uShore,uv).r,inside);
  // long horizontal swells, broken into dashes
  vec2 q2=floor(p*vec2(6.,10.))/vec2(6.,10.);
  float sw=sin(q2.y*1.3+sin(q2.x*.18+t*.3)*2.2+t*.9)*.5+.5;
  float w1=vnoise(p*vec2(.12,.5)+vec2(t*.12,t*.05));
  float w2=vnoise(vec2(q2.x*.7+t*.35+floor(q2.y*3.)*3.1, q2.y*3.));
  float w=w1*.6+sw*.25+w2*.25+vH*.4;
  vec3 c=mix(uShallow,uDeep,smoothstep(.05,.5,shore));
  c*=.75+.45*floor(w*6.)/6.;
  float dash=step(.76,w2)*step(.5,sw);
  float lines=step(.82,vnoise(vec2(q2.x*.35-t*.25,floor(p.y*5.)*1.7)));
  c+=uCrest*(dash*.14+lines*.08+smoothstep(.75,.9,w)*.06)*(.4+w1);
  // broken reflections of shore lamps, smeared toward the viewer
  vec3 refl=vec3(0);
  if(inside>0.){
    float wob=(w2-.5)*1.4;
    for(int i=0;i<4;i++){ vec2 o2=vec2(wob*(1.+float(i)*.5),-float(i)*2.-1.5); refl+=texture(uLight,(p+o2)/uWorld).rgb*(1.-float(i)*.2); }
    refl*=.22*(.15+1.3*step(.58,w2)+lines);
  }
  c+=refl;
  // foam
  float fd=shore*14.;
  float foam=step(fd,.95+.15*sin(t*1.5+p.x*.8+p.y*.6)+w2*.35);
  float ring=step(.93,fract(fd*.35-t*.3+w1*.4))*(1.-smoothstep(1.5,5.,fd));
  c+=uCrest*(foam*.26+ring*.16*step(.5,w2));
  // data corruption
  vec2 blk=floor(vec2(p.x/ (2.+floor(hash12(vec2(row,1.))*6.)), p.y*2.));
  float bt=floor(t*(3.+uStorm*5.)+hash12(blk.yy*3.)*4.);
  float cor=step(.997-uStorm*.01,hash12(blk+bt*.731))*g;
  float big=step(.9985-uStorm*.006,hash12(floor(p/vec2(8.,2.))+floor(t*1.5)))*g;
  vec3 gc=mix(uGlitchA,uGlitchB,step(.5,hash12(blk*1.3+bt)));
  float scan=.55+.45*step(.5,fract(p.y*4.));
  float bits=step(.35,hash12(floor(p*vec2(3.,4.))+bt));
  c=mix(c,gc*scan*.8,(cor*.45+big*.2*bits));
  c+=gc*vG*.05*g*scan;
  vec3 P=vec3(0.);
  for(int i=0;i<${MAXL};i++){ if(i>=uNL) break; float d=length(uLP[i].xz-p); float k=clamp(1.-d/(uLP[i].w*1.2),0.,1.); c+=uLC[i]*k*k*(.08+.4*w2*w2+.3*lines); }
  float fdist=length(vW-uEye);
  float f=clamp((fdist-uFog.x)/(uFog.y-uFog.x),0.,1.)*uFog.z;
  vec3 V=normalize(vW-uEye);
  float spec=pow(max(dot(reflect(V,normalize(vec3((w1-.5)*.5,1.,(w2-.5)*.5))),uSunDir),0.),60.);
  c+=uSunCol*spec*1.5;
  c=mix(c,uFogCol,f);
  if(uMoonD.w>0.){ // the moon's road across the water
    vec2 md=normalize(uMoonD.xz), vd=normalize(V.xz); float al=dot(md,vd);
    float road=smoothstep(.992-uMoonD.w*1.5,1.,al);
    float gl=step(.55,vnoise(vec2(p.x*.25+t*.4,p.y*1.2)));
    c+=uMoon*road*(.12+.75*gl*w2+.5*lines)*smoothstep(5.,60.,fdist);
  }
  o=vec4(c,1.);
}`;

const SKY_VS = `#version 300 es
out vec2 vP; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vP=p*2.-1.; gl_Position=vec4(vP,1.,1.); }`;
const SKY_FS = `#version 300 es
${COMMON}
in vec2 vP; uniform mat4 uInv; uniform vec3 uTop,uFogCol,uSunDir,uMoon; uniform float uTime,uMoonK; uniform vec4 uMoonD; out vec4 o;
void main(){
  vec4 a=uInv*vec4(vP,1.,1.); vec4 b=uInv*vec4(vP,-1.,1.); vec3 d=normalize(a.xyz/a.w-b.xyz/b.w);
  float h=clamp(d.y,0.,1.);
  vec3 c=mix(uFogCol,uTop,pow(h,.55));
  vec2 sp=d.xz/(d.y+.15);
  float cl=vnoise(sp*vec2(1.5,4.)+uTime*.02)*.6+vnoise(sp*vec2(4.,9.)-uTime*.03)*.4;
  c=mix(c,uFogCol*1.25+uTop*.3,smoothstep(.5,.8,cl)*.5*smoothstep(0.,.2,h));
  vec3 md=uMoonD.w>0.?normalize(uMoonD.xyz):normalize(vec3(uSunDir.x,.32,-abs(uSunDir.z)-.6));
  float m=dot(d,md), mr=uMoonD.w>0.?uMoonD.w:.0035;
  float disc=step(1.-mr,m); float halo=pow(max(m,0.),40.*(.0035/mr)*.6+.4*8.)*.35+pow(max(m,0.),6.)*.12;
  float cut=step(.5,fract(d.y*90.))*step(d.y,md.y-.01)*.6;
  disc*=.9+.1*vnoise((d.xy-md.xy)*30.);
  c+=uMoon*(disc*(1.-cut)+halo)*uMoonK;
  vec2 st=floor(d.xz/(d.y+.3)*160.); c+=vec3(step(.997,hash12(st)))*.5*smoothstep(.1,.5,h);
  o=vec4(c,1.);
}`;

// fx: pos3, uv2, col4, mode
const FX_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol; layout(location=3) in float aMode;
uniform mat4 uVP; out vec2 vUv; out vec4 vCol; flat out float vM; out vec2 vXZ;
void main(){ vXZ=aPos.xz; vUv=aUv; vCol=aCol; vM=aMode; gl_Position=uVP*vec4(aPos,1.); }`;
const FX_FS = `#version 300 es
${COMMON}
in vec2 vUv; in vec4 vCol; flat in float vM; in vec2 vXZ; uniform float uTime; uniform float uAdd; uniform sampler2D uShore; uniform vec2 uWorld; out vec4 o;
void main(){
  float a=vCol.a; vec3 c=vCol.rgb; int m=int(vM+.5);
  if(m>=20){ m-=20; if(texture(uShore,vXZ/uWorld).g<.5) discard; } // floor decals stop at the shore
  float r=length(vUv);
  if(m==1){ a*=pow(max(1.-r,0.),1.6); }                       // soft glow
  else if(m==2){ if(r>1.) discard; a*=.75+.5*step(r,.5); if(r<.45) c=mix(c,vec3(1),.75); } // hard orb
  else if(m==3){ float k=abs(vUv.y); a*=1.-k*k; c=mix(c,vec3(1),smoothstep(.5,.0,k)*.7); }  // streak
  else if(m==4){ if(r>1.||r<.0) discard; a*=smoothstep(1.,.96,r); }  // disc
  else if(m==5){ // hazard fill: diagonal crawl
    float s=step(.5,fract((gl_FragCoord.x+gl_FragCoord.y+uTime*20.)/8.)); a*=.55+.45*s; }
  else if(m==6){ if(bayer(gl_FragCoord.xy)>a*(1.-r*r)) discard; a=1.; } // dithered puff
  else if(m==7){ float k=vUv.y; a*=k*k; c=mix(c,vec3(1),smoothstep(.6,1.,k)*.8); } // slash arc gradient
  else if(m==8){ if(r>1.) discard; a*=smoothstep(.55,.95,r)*.9+.25; } // ring glow
  else if(m==9){ a*=step(.5,fract(vUv.x*1.-uTime*3.))*.6+.4; } // marching chevrons
  else if(m==10){ float k=abs(vUv.y); a*=(1.-k)*(1.-k); c=mix(c,vec3(1),smoothstep(.25,.0,k)*.35); } // soft beam
  else if(m==11){ a*=vUv.y*vUv.y; } // soft wall
  if(uAdd>0.) o=vec4(c*a,1.); else o=vec4(c,a);
}`;

const POST_VS = SKY_VS.replace('gl_Position=vec4(vP,1.,1.)', 'gl_Position=vec4(vP,0.,1.)');
const BRIGHT_FS = `#version 300 es
precision highp float; in vec2 vP; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uTh; out vec4 o;
void main(){ vec2 uv=vP*.5+.5; vec3 c=vec3(0);
  for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; c+=texture(uSrc,uv+d*uPx).rgb; }
  c*=.25; float l=max(c.r,max(c.g,c.b)); o=vec4(min(c,vec3(4.))*smoothstep(uTh,uTh*1.6,l),1.); }`;
const BLUR_FS = `#version 300 es
precision highp float; in vec2 vP; uniform sampler2D uSrc; uniform vec2 uDir; out vec4 o;
void main(){ vec2 uv=vP*.5+.5; vec3 c=texture(uSrc,uv).rgb*.227;
  c+=(texture(uSrc,uv+uDir*1.385).rgb+texture(uSrc,uv-uDir*1.385).rgb)*.316;
  c+=(texture(uSrc,uv+uDir*3.231).rgb+texture(uSrc,uv-uDir*3.231).rgb)*.070; o=vec4(c,1.); }`;
const COMP_FS = `#version 300 es
${COMMON}
in vec2 vP; uniform sampler2D uSrc,uBloom,uDepth; uniform vec2 uRes;
uniform float uTime,uGlitch,uBloomK,uFadeK,uHurt,uLevels,uCA,uDesat,uCrt,uExposure,uEdge;
uniform vec3 uFadeCol,uLift,uGain,uFlashC; uniform float uFlashK; uniform vec2 uShift;
uniform vec4 uFocus;
out vec4 o;
void main(){
  vec2 fc=gl_FragCoord.xy; vec2 uv=fc/uRes;
  float g=uGlitch;
  if(g>0.){
    float tk=floor(uTime*20.);
    float band=floor(uv.y*mix(8.,40.,hash12(vec2(tk,1.))));
    float h=hash12(vec2(band,tk));
    if(h<g*.6) uv.x+=(hash12(vec2(band,tk+3.))-.5)*.25*g;
    vec2 b=floor(uv*vec2(12.,9.)); if(hash12(b+tk)<g*.12) uv+= (vec2(hash12(b),hash12(b+1.))-.5)*.08;
  }
  float ca=(uCA+g*4.)/uRes.x;
  vec3 c=texture(uSrc,uv).rgb;
  if(ca>0.){ c.r=texture(uSrc,uv+vec2(ca,0)).r; c.b=texture(uSrc,uv-vec2(ca,0)).b; }
  c+=texture(uBloom,uv).rgb*uBloomK;
  c*=uExposure;
  // filmic shoulder
  c=mix(c, .7+.3*(1.-exp(-(c-.7)/.3)), step(.7,c));
  c=uLift+c*uGain;
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(c,vec3(l),uDesat);
  vec2 q=vP*vec2(1.,.9); float v=dot(q,q);
  c*=1.-smoothstep(.45,1.9,v)*.55;
  c=mix(c,vec3(.75,.02,.03),uHurt*smoothstep(.35,1.6,v));
  c+=uFlashC*uFlashK;
  if(g>0.){ float n=hash12(fc+fract(uTime)*91.); c+=(n-.5)*.25*g; }
  // ordered dither into a reduced palette
  float d=bayer(fc+uShift)-.5;
  c=floor(clamp(c,0.,1.)*uLevels+.5+d)/uLevels;
  if(uCrt>0.) c*=1.-uCrt*.18*mod(floor(fc.y),2.);
  // dissolve through the dither matrix
  if(uFadeK>0.){ float k=uFadeK*1.02; if(bayer(fc*.5)<k || bayer(fc)<k*.9) c=uFadeCol; }
  o=vec4(c,1.);
}`;

function compile(gl, vs, fs, defs = '') {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, defs ? src.replace('#version 300 es', '#version 300 es\n' + defs) : src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export class Batch {
  constructor(max = 60000) { this.a = new Float32Array(max * 10); this.n = 0; this.max = max; }
  v(x, y, z, u, w, c, a, m) {
    if (this.n >= this.max) return;
    const o = this.n++ * 10, A = this.a;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = u; A[o + 4] = w; A[o + 5] = c[0]; A[o + 6] = c[1]; A[o + 7] = c[2]; A[o + 8] = a; A[o + 9] = m;
  }
}

export class Renderer {
  constructor(canvas, { shadows = 2048, preserve = false } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl; this.canvas = canvas;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.lit = compile(gl, LIT_VS, LIT_FS);
    this.skin = compile(gl, LIT_VS, LIT_FS, '#define SKIN');
    this.depth = compile(gl, DEPTH_VS, DEPTH_FS);
    this.depthSkin = compile(gl, DEPTH_VS, DEPTH_FS, '#define SKIN');
    this.sea = compile(gl, SEA_VS, SEA_FS);
    this.sky = compile(gl, SKY_VS, SKY_FS);
    this.fx = compile(gl, FX_VS, FX_FS);
    this.bright = compile(gl, POST_VS, BRIGHT_FS);
    this.blur = compile(gl, POST_VS, BLUR_FS);
    this.comp = compile(gl, POST_VS, COMP_FS);

    const { data, count } = buildTextures();
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGBA8, TS, TS, count);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, TS, TS, count, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    // sea grid
    const N = 96, S = 160, g = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) g.push(((i / N) * 2 - 1) * S * 0.5, ((j / N) * 2 - 1) * S * 0.5);
    const idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    this.seaVao = gl.createVertexArray(); gl.bindVertexArray(this.seaVao);
    const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.seaN = idx.length;

    this.empty = gl.createVertexArray();
    this.add = new Batch(40000); this.alpha = new Batch(30000); this.over = new Batch(8000);
    this.fxVao = gl.createVertexArray(); gl.bindVertexArray(this.fxVao);
    this.fxBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 80000 * 40, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 2, 12], [2, 4, 20], [3, 1, 36]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
    gl.bindVertexArray(null);

    this.shadowSize = shadows;
    this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    const ss = Math.max(16, shadows);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, ss, ss);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.vp = M4.create(); this.view = M4.create(); this.proj = M4.create(); this.inv = M4.create(); this.svp = M4.create();
    this.lp = new Float32Array(MAXL * 4); this.lc = new Float32Array(MAXL * 3);
    this.statics = []; this.draws = []; this.lights = [];
    this.w = 0; this.h = 0;
    this.lightTex = this.tex2d(1, 1, new Uint8Array([0, 0, 0, 255])); this.shoreTex = this.tex2d(1, 1, new Uint8Array([255, 255, 0, 255]));
    this.worldSize = [1, 1];
  }
  tex2d(w, h, data) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  target(w, h, depth, hdr = this.hdr, filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    const f = filter ?? gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null;
    if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    if (hdr && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.hdr = false; gl.deleteTexture(t); gl.deleteFramebuffer(fb); return this.target(w, h, depth, false, filter); }
    return { t, fb, rb, w, h };
  }
  free(T) { if (!T) return; const gl = this.gl; gl.deleteTexture(T.t); gl.deleteFramebuffer(T.fb); if (T.rb) gl.deleteRenderbuffer(T.rb); }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    [this.scene, this.b1, this.b2].forEach(t => this.free(t));
    this.scene = this.target(w, h, true, this.hdr, this.gl.NEAREST);
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
    this.b1 = this.target(bw, bh, false); this.b2 = this.target(bw, bh, false);
  }
  mesh(data) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const S = STRIDE * 4;
    [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 4, 8], [4, 2, 12]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, S, o * 4); });
    gl.bindVertexArray(null);
    return { vao, buf, n: data.length / STRIDE };
  }

  // ------------------------------------------------------------ frame
  begin() { this.draws.length = 0; this.lights.length = 0; this.add.n = this.alpha.n = this.over.n = 0; this.statics.length = 0; }
  light(x, y, z, r, c, k = 1) { if (k > 0.01) this.lights.push([x, y, z, r, c[0] * k, c[1] * k, c[2] * k]); }

  setCamera(eye, at, { fov = 0, size = 10, near = 1, far = 400, up, ortho = false, shiftX = 0, shiftY = 0 } = {}) {
    const asp = this.w / this.h;
    this.eye = eye; this.at = at; this.ortho = ortho;
    if (ortho) {
      M4.ortho(this.proj, -size * asp, size * asp, -size, size, near, far);
    } else M4.persp(this.proj, fov, asp, near, far);
    this.proj[8] += ortho ? 0 : shiftX; this.proj[9] += ortho ? 0 : shiftY;
    if (ortho) { this.proj[12] += shiftX; this.proj[13] += shiftY; }
    M4.look(this.view, eye, at, up);
    M4.mul(this.vp, this.proj, this.view);
    M4.invert(this.inv, this.vp);
    const v = this.view;
    this.right = [v[0], v[4], v[8]]; this.upv = [v[1], v[5], v[9]]; this.fwd = [-v[2], -v[6], -v[10]];
  }
  project(x, y, z, out = [0, 0, 0]) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5;
    out[1] = 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5;
    out[2] = w;
    return out;
  }
  // screen (0..1) to ground plane y
  unproject(sx, sy, y = 0) {
    const a = M4.apply(this.inv, sx * 2 - 1, 1 - sy * 2, -1), b = M4.apply(this.inv, sx * 2 - 1, 1 - sy * 2, 1);
    const ax = a[0] / a[3], ay = a[1] / a[3], az = a[2] / a[3], bx = b[0] / b[3], by = b[1] / b[3], bz = b[2] / b[3];
    const t = (y - ay) / (by - ay);
    return [ax + (bx - ax) * t, az + (bz - az) * t];
  }

  bindLit(P, E) {
    const gl = this.gl, u = P.u;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(u.uVP, false, this.vp);
    gl.uniformMatrix4fv(u.uSVP, false, this.svp);
    gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uLight, 1); gl.uniform1i(u.uShadow, 2);
    gl.uniform2fv(u.uWorld, this.worldSize);
    gl.uniform3fv(u.uSunDir, E.sunDir); gl.uniform3fv(u.uSunCol, E.sunCol); gl.uniform3fv(u.uAmbTop, E.ambTop); gl.uniform3fv(u.uAmbBot, E.ambBot);
    gl.uniform3fv(u.uFogCol, E.fogCol); gl.uniform3fv(u.uEye, this.eye); gl.uniform3fv(u.uCamF, this.fwd); gl.uniform4fv(u.uFog, E.fog);
    gl.uniform4fv(u.uLP, this.lp); gl.uniform3fv(u.uLC, this.lc); gl.uniform1i(u.uNL, this.nl);
    gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uShadowOn, this.shadowSize ? 1 : 0); gl.uniform1f(u.uBake, E.bake ?? 1);
    gl.uniform4f(u.uFlash, 0, 0, 0, 0); gl.uniform4f(u.uTint, 1, 1, 1, 0); gl.uniform1f(u.uFade, 0); gl.uniform1f(u.uRim, E.rim ?? 0.6);
    if (u.uGlitch) gl.uniform1f(u.uGlitch, 0);
    if (u.uCut) gl.uniform4fv(u.uCut, E.cut || [0, 0, 0, 0]);
  }

  render(E) {
    const gl = this.gl;
    // pick the strongest lights near the focus
    const f = E.focus || this.at;
    this.lights.sort((a, b) => (Math.hypot(a[0] - f[0], a[2] - f[2]) - a[3]) - (Math.hypot(b[0] - f[0], b[2] - f[2]) - b[3]));
    this.nl = Math.min(MAXL, this.lights.length);
    for (let i = 0; i < this.nl; i++) { const l = this.lights[i]; this.lp.set(l.slice(0, 4), i * 4); this.lc.set(l.slice(4), i * 3); }

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

    // shadow pass
    if (this.shadowSize) {
      const R = E.shadowR || 26, d = E.sunDir;
      const lv = M4.look(M4.create(), [d[0] * 60, d[1] * 60, d[2] * 60], [0, 0, 0]);
      const c = M4.apply(lv, f[0], 0, f[2]);
      const tx = (2 * R) / this.shadowSize, cx = Math.round(c[0] / tx) * tx, cy = Math.round(c[1] / tx) * tx;
      M4.mul(this.svp, M4.ortho(M4.create(), cx - R, cx + R, cy - R, cy + R, -c[2] - 50, -c[2] + 50), lv);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb); gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.uVP, false, this.svp); gl.uniform1i(this.depth.u.uTex, 0);
      for (const m of this.statics) if (m.cast !== false) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
      gl.useProgram(this.depthSkin.p); gl.uniformMatrix4fv(this.depthSkin.u.uVP, false, this.svp); gl.uniform1i(this.depthSkin.u.uTex, 0);
      for (const dr of this.draws) if (dr.cast !== false) { gl.uniformMatrix4fv(this.depthSkin.u.uBones, false, dr.bones); gl.bindVertexArray(dr.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, dr.mesh.n); }
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lightTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb); gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(E.fogCol[0], E.fogCol[1], E.fogCol[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (E.sky) {
      const u = this.sky.u; gl.useProgram(this.sky.p); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      gl.uniformMatrix4fv(u.uInv, false, this.inv); gl.uniform3fv(u.uTop, E.skyTop); gl.uniform3fv(u.uFogCol, E.fogCol);
      gl.uniform3fv(u.uSunDir, E.sunDir); gl.uniform3fv(u.uMoon, E.moon || [1, 0.3, 0.25]); gl.uniform1f(u.uMoonK, E.moonK ?? 1); gl.uniform4fv(u.uMoonD, E.moonD || [0, 0, 0, 0]); gl.uniform1f(u.uTime, E.time);
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    }

    this.bindLit(this.lit, E);
    for (const m of this.statics) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }

    if (this.draws.length) {
      this.bindLit(this.skin, E);
      const u = this.skin.u;
      for (const dr of this.draws) {
        gl.uniformMatrix4fv(u.uBones, false, dr.bones);
        const fl = dr.flash; gl.uniform4f(u.uFlash, fl ? fl[0] : 0, fl ? fl[1] : 0, fl ? fl[2] : 0, fl ? fl[3] : 0);
        const tn = dr.tint; gl.uniform4f(u.uTint, tn ? tn[0] : 1, tn ? tn[1] : 1, tn ? tn[2] : 1, tn ? tn[3] : 0);
        gl.uniform1f(u.uFade, dr.fade || 0); gl.uniform1f(u.uGlitch, dr.glitch || 0);
        gl.bindVertexArray(dr.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, dr.mesh.n);
      }
    }

    // sea
    {
      const u = this.sea.u, S = E.sea; gl.useProgram(this.sea.p);
      gl.uniformMatrix4fv(u.uVP, false, this.vp);
      const snap = (160 / 96) * (E.seaScale || 1);
      gl.uniform3f(u.uCenter, Math.round(f[0] / snap) * snap, E.seaY ?? -1.6, Math.round(f[2] / snap) * snap);
      gl.uniform1f(u.uScale, E.seaScale || 1);
      gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uStorm, S.storm); gl.uniform1f(u.uCalm, S.calm || 0);
      gl.uniform1i(u.uLight, 1); gl.uniform1i(u.uShore, 3); gl.uniform2fv(u.uWorld, this.worldSize);
      gl.uniform3fv(u.uDeep, S.deep); gl.uniform3fv(u.uShallow, S.shallow); gl.uniform3fv(u.uCrest, S.crest);
      gl.uniform3fv(u.uGlitchA, S.ga); gl.uniform3fv(u.uGlitchB, S.gb);
      gl.uniform3fv(u.uFogCol, E.fogCol); gl.uniform3fv(u.uEye, this.eye); gl.uniform4fv(u.uFog, E.fog);
      gl.uniform3fv(u.uSunDir, E.sunDir); gl.uniform3fv(u.uSunCol, E.sunCol);
      gl.uniform4fv(u.uMoonD, E.moonD || [0, 0, 0, 0]); gl.uniform3fv(u.uMoon, E.moon || [1, 0.3, 0.25]);
      gl.uniform4fv(u.uLP, this.lp); gl.uniform3fv(u.uLC, this.lc); gl.uniform1i(u.uNL, this.nl);
      gl.bindVertexArray(this.seaVao); gl.drawElements(gl.TRIANGLES, this.seaN, gl.UNSIGNED_SHORT, 0);
    }

    // fx
    gl.useProgram(this.fx.p); gl.uniformMatrix4fv(this.fx.u.uVP, false, this.vp); gl.uniform1f(this.fx.u.uTime, E.time); gl.uniform1i(this.fx.u.uShore, 3); gl.uniform2fv(this.fx.u.uWorld, this.worldSize);
    gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.enable(gl.BLEND); gl.depthMask(false);
    let off = 0;
    const drawB = (b, add) => {
      if (!b.n) return;
      gl.bufferSubData(gl.ARRAY_BUFFER, off * 40, b.a, 0, b.n * 10);
      if (add) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(this.fx.u.uAdd, add ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, off, b.n); off += b.n;
    };
    drawB(this.alpha, false); drawB(this.add, true);
    gl.disable(gl.DEPTH_TEST); drawB(this.over, true);
    gl.disable(gl.BLEND);

    // bloom
    gl.bindVertexArray(this.empty);
    const pass = (P, dst, src) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, dst ? dst.w : this.w, dst ? dst.h : this.h); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(P.u.uSrc, 0); };
    const bloom = E.bloom ?? 0.8;
    if (bloom > 0) {
      pass(this.bright, this.b1, this.scene); gl.uniform2f(this.bright.u.uPx, 1 / this.w, 1 / this.h); gl.uniform1f(this.bright.u.uTh, this.hdr ? 0.95 : 0.7); gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (let i = 0; i < 2; i++) {
        pass(this.blur, this.b2, this.b1); gl.uniform2f(this.blur.u.uDir, (1 + i) / this.b1.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        pass(this.blur, this.b1, this.b2); gl.uniform2f(this.blur.u.uDir, 0, (1 + i) / this.b1.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    pass(this.comp, null, this.scene);
    const u = this.comp.u;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b1.t); gl.uniform1i(u.uBloom, 1);
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uGlitch, E.glitch || 0); gl.uniform1f(u.uBloomK, bloom);
    gl.uniform1f(u.uFadeK, E.fade || 0); gl.uniform3fv(u.uFadeCol, E.fadeCol || [0, 0, 0]);
    gl.uniform1f(u.uHurt, E.hurt || 0); gl.uniform1f(u.uLevels, E.levels || 20); gl.uniform1f(u.uCA, E.ca || 0);
    gl.uniform1f(u.uDesat, E.desat || 0); gl.uniform1f(u.uCrt, E.crt || 0); gl.uniform1f(u.uExposure, E.exposure || 1);
    gl.uniform3fv(u.uLift, E.lift || [0, 0, 0]); gl.uniform3fv(u.uGain, E.gain || [1, 1, 1]);
    gl.uniform3fv(u.uFlashC, E.flashC || [1, 1, 1]); gl.uniform1f(u.uFlashK, E.flashK || 0);
    gl.uniform2f(u.uShift, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
}
