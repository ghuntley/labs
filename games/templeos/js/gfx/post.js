// HDR post chain: ambient occlusion, contact shadows, bounced light, volumetric
// light, depth of field, bloom, atmosphere, ACES grade, and the classic
// 640x480 sixteen-colour look.
import * as THREE from './three.js';
import { LOOK } from '../../core/tuning.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const cam = new THREE.Camera();

const COMMON = `
varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uNF; uniform mat4 uInvP; uniform mat4 uCamW;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 viewPos(vec2 uv,float d){ vec4 v=uInvP*vec4(uv*2.-1.,d*2.-1.,1.); return v.xyz/v.w; }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
const pass = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fs, uniforms, depthTest: false, depthWrite: false, ...extra });

const NORMALS = `
vec3 normalAt(vec2 uv,vec3 P,vec2 px){
  vec3 r=viewPos(uv+vec2(px.x,0),texture2D(tDepth,uv+vec2(px.x,0)).x)-P, l=P-viewPos(uv-vec2(px.x,0),texture2D(tDepth,uv-vec2(px.x,0)).x);
  vec3 u=viewPos(uv+vec2(0,px.y),texture2D(tDepth,uv+vec2(0,px.y)).x)-P, b=P-viewPos(uv-vec2(0,px.y),texture2D(tDepth,uv-vec2(0,px.y)).x);
  return normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(b.z)?u:b)); }
`;
// r: ambient visibility, g: depth, b: visibility of the sun past nearby things
const AO = NORMALS + `
uniform vec2 uPx; uniform float uRad; uniform float uProj; uniform mat4 uP; uniform vec4 uSunV; uniform float uContact;
void main(){
  float d=texture2D(tDepth,vUv).x; if(d>=.99999){ gl_FragColor=vec4(1.,6000.,1.,1.); return; }
  vec3 P=viewPos(vUv,d); vec3 N=normalAt(vUv,P,uPx);
  float R=uRad*clamp(-P.z*.08,.6,4.); float sr=min(R*uProj/-P.z,.12);
  float j=ign(gl_FragCoord.xy), a=j*6.283, occ=0.;
  for(int i=0;i<SAMPLES;i++){ float t=(float(i)+.5)/float(SAMPLES); float an=a+float(i)*2.39996;
    vec2 o=vec2(cos(an),sin(an))*t*sr; o.x*=uPx.x/uPx.y; vec2 uv=vUv+o;
    vec3 v=viewPos(uv,texture2D(tDepth,uv).x)-P; float vv=dot(v,v);
    occ+=max(0.,dot(v,N)-.02*R)/(vv+.02*R*R)*step(vv,R*R*4.); }
  float ao=clamp(1.-occ*R*1.6/float(SAMPLES),0.,1.);
  float vis=1.;
#if CONTACT > 0
  float nl=dot(N,uSunV.xyz), nv=abs(dot(N,normalize(P)));
  if(uSunV.w>0.&&nl>.05&&nv>.12&&-P.z<50.){
    float len=uContact*clamp(-P.z*.12,.7,2.5);
    // depth spanned by one pixel of this surface; grazing views need more slack
    float pxw=-P.z*uPx.y/uProj, slack=pxw*sqrt(1.-nv*nv)/nv;
    vec3 o=P+N*(.01+.002*-P.z+pxw*1.5);
    for(int i=0;i<CONTACT;i++){
      float t=(float(i)+j)/float(CONTACT); vec3 s=o+uSunV.xyz*(len*t*t+.01);
      vec4 c=uP*vec4(s,1.); vec2 uv=c.xy/c.w*.5+.5;
      if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break;
      uv=(floor(uv/uPx)+.5)*uPx;
      float sz=linZ(texture2D(tDepth,uv).x), dz=-s.z-sz;
      if(dz>.004*-P.z+.005+slack*2.&&dz<len*.6+slack*2.){
        // the blocker must stand above the surface being shaded
        vec3 q=viewPos(uv,texture2D(tDepth,uv).x);
        if(dot(q-P,N)>.02+.004*-P.z+pxw*3.){ vis=smoothstep(.5,1.,t); break; }
      }
    }
    vis=mix(vis,1.,max(smoothstep(30.,50.,-P.z),smoothstep(.25,.12,nv)));
    vis=mix(1.,vis,smoothstep(.05,.25,nl)*uSunV.w);
  }
#endif
  gl_FragColor=vec4(mix(ao,1.,smoothstep(150.,400.,-P.z)),min(-P.z,6000.),vis,1);
}`;
const AOBLUR = `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 c=texture2D(tSrc,vUv).xyz; vec2 s=vec2(0.); float w=0.;
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ vec3 t=texture2D(tSrc,vUv+vec2(i,j)*uPx).xyz; float k=max(0.,1.-abs(t.y-c.y)/(.05*c.y+.05)); s+=t.xz*k; w+=k; }
  s/=max(w,1e-3); gl_FragColor=vec4(s.x,c.y,mix(s.y,c.z,.35),1); }`;

// one diffuse bounce gathered from what is on screen
const GI = NORMALS + `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uProj,uRad;
void main(){
  float d=texture2D(tDepth,vUv).x; if(d>=.99999){ gl_FragColor=vec4(0.,0.,0.,6000.); return; }
  vec3 P=viewPos(vUv,d); vec3 N=normalAt(vUv,P,uPx);
  float R=uRad*clamp(-P.z*.25,1.5,12.), sr=min(R*uProj/-P.z,.25), a=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
  for(int i=0;i<SAMPLES;i++){ float t=(float(i)+.5)/float(SAMPLES), an=a+float(i)*2.39996;
    vec2 o=vec2(cos(an),sin(an))*t*sr; o.x*=uPx.x/uPx.y; vec2 uv=vUv+o;
    float sd=texture2D(tDepth,uv).x; if(sd>=.99999) continue;
    vec3 v=viewPos(uv,sd)-P; float l=length(v)+1e-3;
    float w=max(dot(N,v/l)-.15,0.)*(1.-smoothstep(R*.5,R*1.5,l))*smoothstep(.02,.1,l/R);
    acc+=min(texture2D(tSrc,uv).rgb,vec3(6.))*w; }
  gl_FragColor=vec4(acc/float(SAMPLES)*2.,min(-P.z,6000.)); }`;
const BLUR4 = `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec4 c=texture2D(tSrc,vUv); vec3 s=vec3(0.); float w=0.;
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ vec4 t=texture2D(tSrc,vUv+vec2(i,j)*uPx*1.5); float k=exp(-abs(t.a-c.a)/(.08*c.a+.1)); s+=t.rgb*k; w+=k; }
  gl_FragColor=vec4(s/max(w,1e-3),c.a); }`;

// light scattered toward the eye by the air: the sun through its shadow map, lamps, and a carried beam
const VOLUME = `
uniform sampler2D tShadow,tNoise; uniform mat4 uShM; uniform vec3 uSunD,uSunC; uniform vec4 uVol; // density, reach, floor, time
uniform vec4 uLampP[8]; uniform vec3 uLampC[8]; uniform int uLamps; uniform vec4 uSpotP,uSpotD; uniform vec3 uSpotC; uniform float uGlow;
float unpack(vec4 v){ return dot(v,vec4(1.,1./256.,1./65536.,1./16777216.)*(255./256.)); }
float phase(float c,float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*c,1.5); }
void main(){
  float d=texture2D(tDepth,vUv).x; vec3 vp=viewPos(vUv,min(d,.99999)); float z=-vp.z;
  vec3 ro=uCamW[3].xyz, rd=(uCamW*vec4(vp,1.)).xyz-ro; float L=length(rd); rd/=L;
  vec3 acc=vec3(0.); float j=ign(gl_FragCoord.xy);
#if STEPS > 0
  if(uVol.x>0.){
    float len=min(L,uVol.y), st=len/float(STEPS), sum=0.;
    for(int i=0;i<STEPS;i++){
      vec3 p=ro+rd*((float(i)+j)*st); vec4 sc=uShM*vec4(p,1.); sc.xyz/=sc.w;
      float lit=1.;
      if(sc.x>0.&&sc.y>0.&&sc.x<1.&&sc.y<1.&&sc.z<1.) lit=step(sc.z-.001,unpack(texture2D(tShadow,sc.xy)));
      float h=exp(-max(p.y-uVol.z,0.)*.06);
      float n=.55+.9*texture2D(tNoise,p.xz*.02+p.y*.03+vec2(uVol.w*.01,0.)).r;
      sum+=lit*h*n;
    }
    float c=dot(rd,uSunD);
    // mostly forward scatter, so shafts show toward the sun and the air stays clear elsewhere
    acc+=uSunC*sum*st*uVol.x*(.16*min(phase(c,.7),9.)+.22*phase(c,.3)+.04);
  }
#endif
  // closed-form in-scattering around each lamp
  for(int i=0;i<8;i++){ if(i>=uLamps) break;
    vec3 q=uLampP[i].xyz-ro; float t0=dot(q,rd), r=uLampP[i].w, h0=length(q-rd*t0);
    if(h0>r) continue;
    float h=sqrt(h0*h0+.5), a=max(-t0,-r), b=min(L-t0,r); if(b<=a) continue;
    float I=(atan(b/h)-atan(a/h))/h-2.*atan(r/r)/r;
    float f=1.-h0/r;
    acc+=uLampC[i]*max(I,0.)*f*f*uGlow*smoothstep(0.,3.,t0+r*.3);
  }
  if(uSpotP.w>0.){
    float len=min(L,uSpotP.w), st=len/12., sum=0.;
    for(int i=0;i<12;i++){ vec3 v=ro+rd*((float(i)+j)*st)-uSpotP.xyz; float l=length(v)+1e-3;
      sum+=smoothstep(uSpotD.w,mix(uSpotD.w,1.,.6),dot(v/l,uSpotD.xyz))/(1.+l*l*.05)*(1.-smoothstep(uSpotP.w*.5,uSpotP.w,l)); }
    acc+=uSpotC*sum*st;
  }
  gl_FragColor=vec4(min(acc,vec3(20.)),min(z,6000.)); }`;

// depth of field. uFoc: focus distance, sharp band, strength, largest radius in pixels of this target
const COC = `
uniform vec4 uFoc; uniform float uNearK;
// sharp out to (1+band) times the focus distance; full blur far beyond
float coc(float z){ float r=z/uFoc.x, e=1.+uFoc.y;
  float n=min(.4,3./uFoc.x); // only things within arm's reach soften in front
  float c=r>e?1.-e/r:r<n?-(1.-r/n)*uNearK*2.:0.; return clamp(c*1.3*uFoc.z,-1.,1.); }`;
const DOFPRE = COC + `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.); float z=1e5;
  for(int i=0;i<4;i++){ vec2 o=vec2(i==1||i==3?.5:-.5,i>1?.5:-.5)*uPx; c+=min(texture2D(tSrc,vUv+o).rgb,vec3(30.)); z=min(z,linZ(texture2D(tDepth,vUv+o).x)); }
  gl_FragColor=vec4(c*.25,coc(z)); }`;
const DOF = COC + `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){
  vec4 c=texture2D(tSrc,vUv); float R=uFoc.w, rc=abs(c.a)*R; vec3 acc=c.rgb; float w=1., cov=abs(c.a);
  float a=ign(gl_FragCoord.xy)*6.283;
  for(int i=0;i<TAPS;i++){ float t=sqrt((float(i)+.5)/float(TAPS)), an=a+float(i)*2.39996; float r=t*R;
    vec4 s=texture2D(tSrc,vUv+vec2(cos(an),sin(an))*r*uPx);
    float rs=abs(s.a)*R; if(s.a>c.a) rs=min(rs,rc*2.); // what lies behind stays behind
    float k=smoothstep(r-.5,r+.5,rs); acc+=s.rgb*k; w+=k; if(s.a<0.) cov=max(cov,-s.a*k); }
  gl_FragColor=vec4(acc/w,cov); }`;
const DOWN = `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; uniform float uThresh;
vec3 S(vec2 o){ return min(texture2D(tSrc,vUv+o*uPx).rgb,vec3(60.)); }
void main(){
  vec3 c=S(vec2(0))*.25+(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.125+(S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,-2))+S(vec2(0,2)))*.0625;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-uThresh*.5,0.,uThresh); k=k*k/(2.*uThresh+1e-4); c*=max(k,l-uThresh)/max(l,1e-4); }
  gl_FragColor=vec4(max(c,0.),1); }`;
const UP = `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 c=vec3(0);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(tSrc,vUv+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j)));
  gl_FragColor=vec4(c/16.,1); }`;
const SHAFT = `
uniform sampler2D tSrc; uniform vec3 uSun; uniform float uFar;
void main(){
  vec2 dl=(uSun.xy-vUv)/float(SAMPLES)*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy); float acc=0.,w=1.;
  for(int i=0;i<SAMPLES;i++){ float d=texture2D(tDepth,uv).x; float z=linZ(d);
    float open=smoothstep(uFar*.5,uFar,z); vec3 c=texture2D(tSrc,uv).rgb;
    acc+=open*min(luma(c),6.)*w; w*=.965; uv+=dl; }
  gl_FragColor=vec4(vec3(acc/float(SAMPLES)),1); }`;
const FINAL = `
uniform sampler2D tSrc,tAO,tBloom,tShaft,tGI,tVol,tDof; uniform vec2 uPx; uniform vec4 uK; // contact shadow, bounce, volume, depth of field
uniform float uExp,uBloom,uAO,uShaft,uTime,uSat,uCon,uVig,uGrain,uFlash,uFade,uCA,uHurt,uClassic,uSharp,uAspect;
uniform vec3 uFogC,uFogS,uSunD,uTint,uLift,uGain,uShaftC,uFlashC; uniform vec4 uFog; uniform vec3 uPal[16];
vec3 aces(vec3 x){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.00605,-.07367,-.00605,1.07602);
  x=I*x; vec3 a=x*(x+.0245786)-.000090537, b=x*(.983729*x+.4329510)+.238081; return clamp(O*(a/b),0.,1.); }
vec3 toSRGB(vec3 c){ return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[k])/16.-.47; }
void main(){
  vec2 uv=vUv; vec2 cc=uv-.5;
  vec3 c=texture2D(tSrc,uv).rgb;
  if(uCA>0.){ vec2 o=cc*dot(cc,cc)*uCA; c.r=texture2D(tSrc,uv+o).r; c.b=texture2D(tSrc,uv-o).b; }
  if(uSharp>0.){ vec3 n=texture2D(tSrc,uv+vec2(uPx.x,0)).rgb+texture2D(tSrc,uv-vec2(uPx.x,0)).rgb+texture2D(tSrc,uv+vec2(0,uPx.y)).rgb+texture2D(tSrc,uv-vec2(0,uPx.y)).rgb;
    c=max(c+(c-n*.25)*uSharp/(1.+luma(c)),0.); }
  c=min(c,vec3(80.));
  float d=texture2D(tDepth,uv).x;
  if(uK.w>0.){ vec4 b=texture2D(tDof,uv); c=mix(c,b.rgb,smoothstep(.04,.6,b.a)*uK.w); }
  if(uAO>0.){ vec3 o=texture2D(tAO,uv).xyz;
    // occlusion keeps a little of the surface colour, as bounced light would
    float ao=mix(1.,o.r,uAO); vec3 hue=c/max(max(c.r,max(c.g,c.b)),1e-3); c*=mix(vec3(ao),ao+(1.-ao)*hue*.35,uK.y>0.?1.:.5);
    c*=mix(1.,o.b,uK.x); }
  if(uK.y>0.){ vec3 g=texture2D(tGI,uv).rgb; vec3 alb=clamp(c/max(luma(c),.05)*.35,.05,1.)*smoothstep(0.,.06,luma(c)*uExp); c+=g*alb*uK.y; }
  if(uK.z>0.) c+=texture2D(tVol,uv).rgb*uK.z;
  if(uFog.x>0.){
    vec3 vp=viewPos(uv,min(d,.99999)); vec3 wp=(uCamW*vec4(vp,1.)).xyz; vec3 ro=uCamW[3].xyz; vec3 rd=wp-ro; float L=length(rd); rd/=L;
    bool sky=d>=.99999; if(sky) L=uFog.w;
    float h=uFog.y; float fy=(ro.y-uFog.z)*h; float t=rd.y*h*L;
    float f=uFog.x*exp(-clamp(fy,-10.,40.))*L*(abs(t)>1e-3?(1.-exp(-clamp(t,-20.,40.)))/t:1.);
    f=1.-exp(-max(f,0.)); if(sky) f*=smoothstep(.35,-.02,rd.y);
    float s=pow(max(dot(rd,uSunD),0.),6.);
    c=mix(c,uFogC+uFogS*s,f);
  }
  c+=texture2D(tBloom,uv).rgb*uBloom;
  if(uShaft>0.) c+=texture2D(tShaft,uv).r*uShaftC*uShaft;
  c*=uExp*uTint; c+=uFlashC*uFlash;
  c=aces(c);
  float l=luma(c); c=max(mix(vec3(l),c,uSat),0.);
  c=c*uGain+uLift*(1.-c);
  c=toSRGB(clamp(c,0.,1.));
  c=mix(c,c*c*(3.-2.*c),uCon);
  float v=length(cc*vec2(uAspect,1.)*1.1);
  if(uClassic>.5){
    vec3 q=clamp((c-.5)*1.15+.5,0.,1.); float ql=luma(q); q=clamp(mix(vec3(ql),q,1.5),0.,1.)+bayer(gl_FragCoord.xy)*.22;
    float best=9.; vec3 o=vec3(0);
    for(int i=0;i<16;i++){ vec3 e=(q-uPal[i])*vec3(.9,1.2,.7); float k=dot(e,e); if(k<best){best=k;o=uPal[i];} }
    gl_FragColor=vec4(o*uFade,1); return;
  }
  c*=1.-uVig*smoothstep(.35,1.25,v);
  c=mix(c,vec3(.55,.02,.0),uHurt*smoothstep(.3,1.1,v));
  c+=(ign(gl_FragCoord.xy+fract(uTime)*91.)-.5)*uGrain;
  gl_FragColor=vec4(c*uFade,1);
}`;

export const CGA = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];

export const defaultLook = () => ({
  exp: 1, bloom: .35, thresh: 1.2, ao: .8, aoRad: 1, shaft: 0, shaftFar: 400, shaftC: [1, .9, .7],
  sat: 1.05, con: .15, vig: .35, grain: .025, ca: .012, tint: [1, 1, 1], lift: [0, 0, 0], gain: [1, 1, 1],
  fog: [0, .05, 0, 2000], fogC: [.5, .6, .7], fogS: [0, 0, 0], vol: .5, glow: 1, dof: 1,
});

/** How strongly the lens blurs and how wide the sharp zone is, for each kind of camera. */
export function lens(mode, { dist = 10, extent = 0, dof } = {}) {
  if (dof !== undefined) return { k: dof, band: LOOK.dofBand * .6, near: LOOK.dofNear * 2 };
  if (mode === 'follow') return { k: .8, band: Math.max(LOOK.dofBand * 2.5, 25 / Math.max(dist, 1)), near: LOOK.dofNear };
  if (mode === 'fps') return { k: .5, band: LOOK.dofBand * 2, near: 0 };
  if (mode === 'frame') return { k: .6, band: Math.max(LOOK.dofBand * .5, extent / Math.max(dist, 1) * .8), near: LOOK.dofNear };
  return { k: .8, band: Math.max(LOOK.dofBand * 1.2, 12 / Math.max(dist, 1)), near: LOOK.dofNear };
}

const _v = new THREE.Vector3();
export class Post {
  constructor(renderer) {
    this.r = renderer; this.look = defaultLook(); this.fx = { flash: 0, flashC: [1, 1, 1], fade: 1, hurt: 0, classic: false };
    this.sun = new THREE.Vector3(0, 1, 0); this.w = this.h = 0; this.targets = [];
    this.light = null; this.lamps = []; this.spot = null; this.floor = 0; this.noise = null;
    this.focus = { dist: 10, k: 0, band: 1, near: 0 }; this.userDof = 1;
    const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: new THREE.Vector4() }), v2 = () => ({ value: new THREE.Vector2() }), f = v => ({ value: v }), t = () => ({ value: null }), m4 = () => ({ value: new THREE.Matrix4() });
    this.common = { tDepth: t(), uNF: v2(), uInvP: m4(), uCamW: m4() };
    const C = this.common;
    this.ao = pass(AO, { ...C, uPx: v2(), uRad: f(1), uProj: f(1), uP: m4(), uSunV: v4(), uContact: f(.5) }, { defines: { SAMPLES: 10, CONTACT: 8 } });
    this.aoBlur = pass(AOBLUR, { ...C, tSrc: t(), uPx: v2() });
    this.gi = pass(GI, { ...C, tSrc: t(), uPx: v2(), uRad: f(1), uProj: f(1) }, { defines: { SAMPLES: 10 } });
    this.blur4 = pass(BLUR4, { ...C, tSrc: t(), uPx: v2() });
    this.vol = pass(VOLUME, { ...C, tShadow: t(), tNoise: t(), uShM: m4(), uSunD: v3(), uSunC: v3(), uVol: v4(), uGlow: f(0), uLamps: f(0),
      uLampP: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uSpotP: v4(), uSpotD: v4(), uSpotC: v3() }, { defines: { STEPS: 16 } });
    const foc = { uFoc: v4(), uNearK: f(0) };
    this.dofPre = pass(DOFPRE, { ...C, ...foc, tSrc: t(), uPx: v2() });
    this.dof = pass(DOF, { ...C, ...foc, tSrc: t(), uPx: v2() }, { defines: { TAPS: 16 } });
    this.down = pass(DOWN, { ...C, tSrc: t(), uPx: v2(), uFirst: f(0), uThresh: f(1) });
    this.up = pass(UP, { ...C, tSrc: t(), uPx: v2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.shaft = pass(SHAFT, { ...C, tSrc: t(), uSun: v3(), uFar: f(400) }, { defines: { SAMPLES: 24 } });
    this.fin = pass(FINAL, {
      ...C, tSrc: t(), tAO: t(), tBloom: t(), tShaft: t(), tGI: t(), tVol: t(), tDof: t(), uK: v4(), uPx: v2(),
      uExp: f(1), uBloom: f(0), uAO: f(0), uShaft: f(0), uTime: f(0), uSat: f(1), uCon: f(0), uVig: f(0), uGrain: f(0), uFlash: f(0), uFade: f(1), uCA: f(0), uHurt: f(0), uClassic: f(0), uSharp: f(0), uAspect: f(1),
      uFogC: v3(), uFogS: v3(), uSunD: v3(), uTint: v3(), uLift: v3(), uGain: v3(), uShaftC: v3(), uFlashC: v3(), uFog: v4(),
      uPal: { value: CGA.map(h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)) },
    });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.on = {}; // which effects ran in the last frame
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  def(m, k, v) { if (m.defines[k] !== v) { m.defines[k] = v; m.needsUpdate = true; } }
  setup(w, h, q) {
    for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); }
    this.targets = []; this.w = w; this.h = h; this.q = q;
    const depthTexture = new THREE.DepthTexture(w, h); depthTexture.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture, samples: this.fx.classic ? 0 : q.msaa });
    if (this.fx.classic) this.main.texture.magFilter = this.main.texture.minFilter = THREE.NearestFilter;
    this.common.tDepth.value = depthTexture;
    const pair = (on, s) => (on ? [this.rt(w / s, h / s), this.rt(w / s, h / s)] : [null, null]);
    [this.aoA, this.aoB] = pair(q.ao, q.ao < 1 ? 3 : 2);
    this.def(this.ao, 'SAMPLES', q.ao && q.ao < 1 ? 6 : 10); this.def(this.ao, 'CONTACT', q.contact || 0);
    [this.giA, this.giB] = pair(q.gi && this.hdr, 4); if (q.gi) this.def(this.gi, 'SAMPLES', q.gi);
    [this.volA, this.volB] = pair((q.vol || q.glow) && this.hdr, q.vol > 16 ? 2 : 4); this.def(this.vol, 'STEPS', q.vol || 0);
    [this.dofA, this.dofB] = pair(q.dof && this.hdr, 2); if (q.dof) this.def(this.dof, 'TAPS', q.dof);
    this.mips = []; for (let i = 0; i < q.bloom; i++) this.mips.push(this.rt(w >> (i + 1), h >> (i + 1)));
    this.sh = q.shafts ? this.rt(w / 4, h / 4) : null;
  }
  draw(m, target) { quad.material = m; this.r.setRenderTarget(target); this.r.render(quad, cam); }
  blur(a, b) { const u = this.blur4.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(1 / a.width, 1 / a.height); this.draw(this.blur4, b); return b.texture; }
  render(scene, camera, time) {
    const L = this.look, F = this.fx, r = this.r, C = this.common, q = this.q, on = this.on = {};
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    C.uNF.value.set(camera.near, camera.far); C.uInvP.value.copy(camera.projectionMatrixInverse); C.uCamW.value.copy(camera.matrixWorld);
    const src = this.main.texture, u = this.fin.uniforms, proj = camera.projectionMatrix.elements[5] * .5, live = !F.classic;
    const auto = r.autoClear; r.autoClear = false;
    u.uAO.value = 0; u.tAO.value = this.black; u.tBloom.value = this.black; u.tShaft.value = this.black; u.uShaft.value = 0; u.uBloom.value = 0;
    u.tGI.value = u.tVol.value = u.tDof.value = this.black; u.uK.value.set(0, 0, 0, 0);
    const S = this.light;
    if (this.aoA && L.ao > 0 && live) {
      const a = this.ao.uniforms; a.uPx.value.set(1 / this.w, 1 / this.h); a.uRad.value = L.aoRad; a.uProj.value = proj; a.uP.value.copy(camera.projectionMatrix);
      _v.copy(this.sun).transformDirection(camera.matrixWorldInverse);
      const cs = q.contact && S ? LOOK.contactShadow * (S.inside ? .6 : 1) : 0;
      a.uSunV.value.set(_v.x, _v.y, _v.z, cs > 0 ? 1 : 0); a.uContact.value = LOOK.contactShadowM;
      this.draw(this.ao, this.aoA);
      this.aoBlur.uniforms.tSrc.value = this.aoA.texture; this.aoBlur.uniforms.uPx.value.set(1 / this.aoA.width, 1 / this.aoA.height);
      this.draw(this.aoBlur, this.aoB); u.tAO.value = this.aoB.texture; u.uAO.value = L.ao; u.uK.value.x = cs; on.ao = 1; if (cs) on.contact = 1;
    }
    if (this.giA && live && LOOK.screenBounce * LOOK.bounce > 0) {
      const g = this.gi.uniforms; g.tSrc.value = src; g.uPx.value.set(1 / this.w, 1 / this.h); g.uRad.value = L.aoRad; g.uProj.value = proj;
      this.draw(this.gi, this.giA); u.tGI.value = this.blur(this.giA, this.giB); u.uK.value.y = LOOK.screenBounce * LOOK.bounce; on.gi = 1;
    }
    if (this.volA && live) {
      const v = this.vol.uniforms, map = S?.sun.castShadow && S.sun.shadow.map;
      const dens = map && q.vol ? (L.vol || 0) * LOOK.volume * .0013 : 0;
      const n = Math.min(this.lamps.length, q.glow || 0), glow = LOOK.lampGlow * (L.glow ?? 1);
      if (dens > 0 || (n && glow > 0) || (this.spot && glow > 0)) {
        v.tShadow.value = map ? map.texture : this.white; v.tNoise.value = this.noise || this.white;
        if (map) v.uShM.value.copy(S.sun.shadow.matrix);
        v.uSunD.value.copy(this.sun); if (S) v.uSunC.value.set(S.color.r, S.color.g, S.color.b);
        v.uVol.value.set(dens, Math.min(LOOK.volumeReachM * 1.5, Math.max(LOOK.volumeReachM * .5, (S?.reach() || 30) * 1.6)), this.floor, time);
        v.uLamps.value = glow > 0 ? n : 0; v.uGlow.value = .012 * glow / Math.max(L.exp, .5);
        for (let i = 0; i < n; i++) { const l = this.lamps[i]; v.uLampP.value[i].set(l.position.x, l.position.y, l.position.z, Math.min(Math.max((l.distance || 20) * .3, 3), 7)); v.uLampC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(Math.sqrt(Math.min(l.intensity, 200))); }
        const s = glow > 0 && q.glow ? this.spot : null;
        if (s) { v.uSpotP.value.set(s.position.x, s.position.y, s.position.z, Math.min(s.distance, 50)); _v.subVectors(s.target.position, s.position).normalize(); v.uSpotD.value.set(_v.x, _v.y, _v.z, Math.cos(s.angle)); v.uSpotC.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * .00004 * glow); }
        else v.uSpotP.value.w = 0;
        this.draw(this.vol, this.volA); u.tVol.value = this.blur(this.volA, this.volB); u.uK.value.z = 1; on.vol = 1;
      }
    }
    const fc = this.focus, dk = fc.k * (L.dof ?? 1) * LOOK.dof * this.userDof;
    if (this.dofA && live && dk > .01) {
      const rad = Math.max(.75, LOOK.dofMaxPx * Math.max(1, dk) * this.h / 1080 * .5);
      this.dof.uniforms.uFoc.value.set(Math.max(fc.dist, .3), fc.band, Math.min(dk, 1.5), rad); this.dof.uniforms.uNearK.value = fc.near;
      this.dofPre.uniforms.tSrc.value = src; this.dofPre.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.dofPre, this.dofA);
      this.dof.uniforms.tSrc.value = this.dofA.texture; this.dof.uniforms.uPx.value.set(1 / this.dofA.width, 1 / this.dofA.height); this.draw(this.dof, this.dofB);
      u.tDof.value = this.dofB.texture; u.uK.value.w = 1; on.dof = 1;
    }
    if (this.mips.length && L.bloom > 0 && live) {
      let s = this.main;
      this.mips.forEach((m, i) => { const d = this.down.uniforms; d.tSrc.value = s.texture; d.uPx.value.set(1 / s.width, 1 / s.height); d.uFirst.value = i ? 0 : 1; d.uThresh.value = L.thresh / L.exp; this.draw(this.down, m); s = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; this.up.uniforms.tSrc.value = a.texture; this.up.uniforms.uPx.value.set(1 / a.width, 1 / a.height); this.draw(this.up, this.mips[i - 1]); }
      u.tBloom.value = this.mips[0].texture; u.uBloom.value = L.bloom / this.mips.length * 2; on.bloom = 1;
    }
    if (this.sh && L.shaft > 0 && live) {
      const p = camera.position.clone().addScaledVector(this.sun, 1000), fwd = camera.getWorldDirection(new THREE.Vector3()).dot(this.sun);
      if (fwd > .05) {
        p.project(camera); this.shaft.uniforms.tSrc.value = src; this.shaft.uniforms.uSun.value.set(p.x * .5 + .5, p.y * .5 + .5, 0); this.shaft.uniforms.uFar.value = L.shaftFar;
        this.draw(this.shaft, this.sh); u.tShaft.value = this.sh.texture; u.uShaft.value = L.shaft * Math.min(1, (fwd - .05) * 3) * (on.vol && q.vol ? .6 : 1);
      }
    }
    u.tSrc.value = src; u.uPx.value.set(1 / this.w, 1 / this.h);
    u.uExp.value = L.exp; u.uTime.value = time; u.uSat.value = L.sat; u.uCon.value = L.con; u.uVig.value = L.vig; u.uGrain.value = L.grain;
    u.uCA.value = q.fancy ? L.ca : 0; u.uSharp.value = q.fancy && live ? .25 : 0; u.uAspect.value = this.w / this.h;
    u.uFlash.value = F.flash; u.uFlashC.value.fromArray(F.flashC); u.uFade.value = F.fade; u.uHurt.value = F.hurt; u.uClassic.value = F.classic ? 1 : 0;
    u.uFog.value.fromArray(L.fog); u.uFogC.value.fromArray(L.fogC); u.uFogS.value.fromArray(L.fogS); u.uSunD.value.copy(this.sun);
    u.uTint.value.fromArray(L.tint); u.uLift.value.fromArray(L.lift); u.uGain.value.fromArray(L.gain); u.uShaftC.value.fromArray(L.shaftC);
    this.draw(this.fin, null); r.autoClear = auto;
  }
}
