// HDR post chain: occlusion, contact shadows, bounced light, volumetric light,
// depth of field, bloom, lens flare, ACES grade, and the Metaverse's glitches.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return { mesh, cam, geo: g };
}

const HEAD = `precision highp float; varying vec2 vUv; ${COMMON}\n`;
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vpos(vec2 uv){ float z=linZ(texture2D(tDepth,uv).x); return vec3((uv*2.-1.)*uTan*z, -z); }
`;

const SHADOW = `
#include <packing>
uniform sampler2D tShadow; uniform mat4 uShadowM, uCamW; uniform float uHasShadow;
float sunLit(vec3 w){
  if (uHasShadow<.5) return 1.;
  vec3 s=(uShadowM*vec4(w,1.)).xyz;
  if (s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
  return step(s.z-.002,unpackRGBAToDepth(texture2D(tShadow,s.xy)));
}
`;
// uDof: focus distance, sharp half-depth, largest blur radius (px), aperture
const COC = `
uniform vec4 uDof;
float coc(float z){
  float f=uDof.x, d=z-f; d=sign(d)*max(abs(d)-uDof.y,0.);
  return clamp(d/max(f+d,.1)*uDof.w,-1.,1.);
}
`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.fs = fullscreen();
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.hdr = hdr;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: q.msaa || 0 });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mips = [];
    for (let i = 0; i < (q.bloom || 0); i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, hdr));
    const pair = () => [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)];
    this.aoRT = q.ao ? pair() : null;
    this.rayRT = q.rays || q.vol || q.lamps ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.volRT = q.vol ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.dofRT = q.dof ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

    const U = v => ({ value: v });
    this.common = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(1, 1000)), uTan: U(new THREE.Vector2(1, 1)) };
    this.sunU = { tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uHasShadow: U(0) };
    this.uDof = U(new THREE.Vector4(10, 1, 0, 0));

    this.down = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; uniform vec2 uThr;
      vec3 S(vec2 o){ vec3 c=texture2D(tSrc,vUv+o*uPx).rgb; return c; }
      vec3 kw(vec3 a,vec3 b,vec3 c,vec3 d, inout float ws){ vec3 m=(a+b+c+d)*.25; float w=1./(1.+luma(m)); ws+=w; return m*w; }
      void main(){
        vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0,0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2));
        vec3 j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
        vec3 o;
        if (uFirst>.5){
          // clamp fireflies and invalid pixels before they spread
          #define C(x) x = (x.r==x.r && x.g==x.g && x.b==x.b) ? clamp(x,0.,200.) : vec3(0.);
          C(a)C(b)C(c)C(d)C(e)C(f)C(g)C(h)C(i)C(j)C(k)C(l)C(m)
          float ws=0.; o=vec3(0.);
          o+=kw(j,k,l,m,ws); o+=kw(a,b,d,e,ws); o+=kw(b,c,e,f,ws); o+=kw(d,e,g,h,ws); o+=kw(e,f,h,i,ws);
          o/=ws;
          float br=max(o.r,max(o.g,o.b)); float soft=clamp(br-uThr.x+uThr.y,0.,2.*uThr.y); soft=soft*soft/(4.*uThr.y+1e-4);
          o*=max(soft,br-uThr.x)/max(br,1e-4);
        } else {
          o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
        }
        gl_FragColor=vec4(o,1.);
      }`, { tSrc: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0), uThr: U(new THREE.Vector2(1, 0.5)) });
    this.up = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uW;
      void main(){
        vec2 p=uPx;
        vec3 o=texture2D(tSrc,vUv).rgb*4.;
        o+=(texture2D(tSrc,vUv+vec2(p.x,0)).rgb+texture2D(tSrc,vUv-vec2(p.x,0)).rgb+texture2D(tSrc,vUv+vec2(0,p.y)).rgb+texture2D(tSrc,vUv-vec2(0,p.y)).rgb)*2.;
        o+=texture2D(tSrc,vUv+p).rgb+texture2D(tSrc,vUv-p).rgb+texture2D(tSrc,vUv+vec2(p.x,-p.y)).rgb+texture2D(tSrc,vUv+vec2(-p.x,p.y)).rgb;
        gl_FragColor=vec4(o/16.*uW,1.);
      }`, { tSrc: U(null), uPx: U(new THREE.Vector2()), uW: U(1) }, { blending: THREE.AdditiveBlending, transparent: true });

    // ---- occlusion, contact shadows and one bounce of light, gathered in screen space
    const NA = q.ao || 10, NC = q.contact || 0;
    this.ao = pass(DEPTH + SHADOW + `
      uniform vec2 uPx; uniform sampler2D tSrc; uniform vec3 uL; uniform vec2 uK; // contact strength, bounce strength
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.05,.35,6.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy); float rot=j*6.283; float occ=0.; vec3 gi=vec3(0.);
        for(int i=0;i<${NA};i++){
          float t=(float(i)+.5)/${NA}.; float a=rot+float(i)*2.4;
          vec2 dir=vec2(cos(a),sin(a));
          vec2 o=dir*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
          ${q.gi ? `vec2 guv=vUv+dir*sr*(1.+t*5.);
          vec3 gs=vpos(guv)-p; float gl=length(gs);
          float w=max(dot(n,gs)/max(gl,1e-3),0.)*(1.-smoothstep(rad*3.,rad*9.,gl));
          gi+=min(texture2D(tSrc,guv).rgb,vec3(6.))*w;` : ''}
        }
        float vis=sat(1.-occ/${NA}.*2.2);
        ${NC ? `float nl=dot(n,uL);
        if (uK.x>0. && nl>.05 && z<60.){
          float len=clamp(z*.06,.4,1.5), sh=0.;
          vec3 o=p+n*(.01+z*.004);
          for(int i=0;i<${NC};i++){
            float t=(float(i)+j)/${NC}.;
            vec3 s=o+uL*(len*t*(.4+.6*t)+.02);
            vec2 uv=s.xy/(-s.z*uTan)*.5+.5;
            float dz=-s.z-linZ(texture2D(tDepth,uv).x);
            if (dz>.004+z*.002 && dz<.2+len*.4){ sh=1.-t*.5; break; }
          }
          if (sh>0.) sh*=sunLit((uCamW*vec4(p+n*.15,1.)).xyz);
          vis*=1.-sh*uK.x*smoothstep(.05,.3,nl)*(1.-smoothstep(35.,60.,z));
        }` : ''}
        gl_FragColor=vec4(gi/${NA}.*uK.y,vis);
      }`, { ...this.common, ...this.sunU, uPx: U(new THREE.Vector2()), tSrc: U(this.scene.texture), uL: U(new THREE.Vector3(0, 1, 0)), uK: U(new THREE.Vector2()) });
    const BR = q.ao >= 10 ? 2 : 1;
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec4 s=vec4(0.); float w=0.;
        for(int i=-${BR};i<=${BR};i++)for(int j=-${BR};j<=${BR};j++){
          vec2 uv=vUv+vec2(i,j)*uPx*${BR === 1 ? '1.25' : '1.'}; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv)*k; w+=k;
        }
        gl_FragColor=s/max(w,1e-4);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // ---- light scattered in the air: sun shafts through the shadow map and glow around lamps
    const NV = q.vol || 0, NL = q.lamps || 1;
    this.rays = pass(DEPTH + SHADOW + `
      uniform sampler2D tSrc, tNoise; uniform vec3 uSun; uniform float uAsp;
      uniform vec3 uSunL, uSunD; uniform vec4 uVol; // sun density, reach, lamp density, time
      uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform int uNL;
      void main(){
        vec3 acc=vec3(0.); float j=ign(gl_FragCoord.xy);
        ${q.rays ? `if (uSun.z>.001){
          vec2 dl=(uSun.xy-vUv)/20.*.9; vec2 uv=vUv+dl*j;
          vec3 r=vec3(0.); float w=1.;
          for(int i=0;i<20;i++){
            float sky=step(.99999,texture2D(tDepth,uv).x);
            vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
            r+=min(texture2D(tSrc,uv).rgb,6.)*sky*exp(-dot(dd,dd)*18.)*w; w*=.93; uv+=dl;
          }
          acc+=r/20.*uSun.z;
        }` : ''}
        vec3 vp=vpos(vUv); float len=length(vp);
        vec3 ro=uCamW[3].xyz, rd=mat3(uCamW)*(vp/len);
        ${NV ? `if (uVol.x>0.){
          float L=min(len,uVol.y), st=L/${NV}., sum=0.;
          for(int i=0;i<${NV};i++){
            vec3 s=ro+rd*(float(i)+j)*st;
            float haze=exp(-max(s.y,0.)*.06)*(.55+.9*texture2D(tNoise,s.xz*.03+s.y*.02+uVol.w*.01).r);
            sum+=sunLit(s)*haze;
          }
          float mu=dot(rd,uSunD), g=.6;
          float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.06+.12;
          acc+=uSunL*sum*st*uVol.x*ph;
        }` : ''}
        for(int i=0;i<${NL};i++){
          if (i>=uNL) break;
          vec3 lp=uLP[i].xyz; float R=uLP[i].w;
          vec3 q=lp-ro; float b=dot(q,rd); float h=sqrt(max(dot(q,q)-b*b,0.)+.2);
          if (h>R) continue;
          // integral of inverse-square falloff along the visible part of the ray
          float I=(atan((len-b)/h)-atan(-b/h))/h;
          float w=1.-h/R;
          acc+=uLC[i]*I*uVol.z*w*w;
        }
        gl_FragColor=vec4(min(acc,vec3(8.)),1.);
      }`, { ...this.common, ...this.sunU, tSrc: U(null), tNoise: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1), uSunL: U(new THREE.Color()), uSunD: U(new THREE.Vector3(0, 1, 0)), uVol: U(new THREE.Vector4()),
      uLP: U(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: U(Array.from({ length: NL }, () => new THREE.Vector3())), uNL: U(0) });
    this.volBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=0;i<8;i++){ float a=float(i)*.785+.4; vec2 uv=vUv+vec2(cos(a),sin(a))*uPx*(i<4?1.:1.6)*((i&1)==0?1.:1.7);
          float zz=linZ(texture2D(tDepth,uv).x); float k=1./(1.+abs(zz-z)/(z*.1)); s+=texture2D(tSrc,uv).rgb*k; w+=k; }
        gl_FragColor=vec4(s/w,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // ---- depth of field
    const ND = q.dof || 8;
    this.dof = pass(DEPTH + COC + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z0=linZ(texture2D(tDepth,vUv).x), c0=coc(z0);
        vec3 acc=min(texture2D(tSrc,vUv).rgb,vec3(24.)); float w=1., cover=abs(c0);
        float rot=ign(gl_FragCoord.xy)*6.283;
        for(int i=0;i<${ND};i++){
          float r=sqrt((float(i)+.5)/${ND}.), a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*r*uDof.z*uPx;
          float z=linZ(texture2D(tDepth,uv).x), c=coc(z);
          // background never bleeds over a sharper foreground
          float reach=z>z0?min(abs(c),abs(c0)*1.5+.05):abs(c);
          float k=smoothstep(r-.15,r+.05,reach);
          acc+=min(texture2D(tSrc,uv).rgb,vec3(24.))*k; w+=k;
          if (c<0.) cover=max(cover,-c*k);
        }
        gl_FragColor=vec4(acc/w,cover);
      }`, { ...this.common, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()), uDof: this.uDof });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tDof: U(this.dofRT?.texture || null), uDof: this.uDof,
      ...this.common,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)), uFx3: U(new THREE.Vector4(0, 0, 0, 0)), // glitch, static, monochrome, thermal
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (this.rayRT) defs.RAYS = 1; if (q.gi) defs.GI = 1; if (q.dof) defs.DOF = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1;
    this.comp = pass(DEPTH + COC + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tDof;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2,uFx3; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      // ACES fitted (Hill)
      vec3 aces(vec3 c){
        c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;
        vec3 a=c*(c+.0245786)-.000090537; vec3 b=c*(.983729*c+.4329510)+.238081; c=a/b;
        return sat3(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c);
      }
      vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
      float sunVis(){
        float v=0.;
        for(int i=0;i<8;i++){ float a=float(i)*.785; vec2 o=vec2(cos(a)/uAsp,sin(a))*.012;
          v+=step(.99999,texture2D(tDepth,clamp(uSun.xy+o,.001,.999)).x); }
        return v/8.;
      }
      vec3 ghost(vec2 uv, vec2 c, float r, vec3 col){ float d=length((uv-c)*vec2(uAsp,1.)); return col*(smoothstep(r,r*.8,d)*.5+smoothstep(r*.6,r,d)*smoothstep(r*1.05,r,d)*.6); }
      void main(){
        vec2 uv=vUv; vec2 cc=uv-.5; float r2=dot(cc,cc);
        vec3 c;
        float gl=uFx3.x;
        if (gl>.001){ float fr=floor(uTime*14.); float row=floor(uv.y*mix(12.,40.,hash12(vec2(fr,1.))));
          float h=hash12(vec2(row,fr)); if (h<gl*.6) uv.x+=(hash12(vec2(row,fr+7.))-.5)*.12*gl; }
        #ifdef FLARE
        vec2 ca=cc*r2*uFx2.x*8.;
        c=texture2D(tSrc,uv).rgb;
        if(dot(ca,ca)>1e-9){ vec3 cr=texture2D(tSrc,uv-ca).rgb, cb=texture2D(tSrc,uv+ca).rgb;
          c=vec3(clamp(cr.r,c.r*.8,c.r*1.25+.01),c.g,clamp(cb.b,c.b*.8,c.b*1.25+.01)); }
        #else
        c=texture2D(tSrc,uv).rgb;
        #endif
        #ifdef BLUR
        float bl=uFx.x+uFx2.y;
        if (bl>.001){
          float d=texture2D(tDepth,uv).x; float z=linZ(d);
          float k=bl*smoothstep(.03,.3,r2)*smoothstep(9.,30.,z);
          if (k>.001){ vec3 acc=c; float j=ign(gl_FragCoord.xy);
            for(int i=1;i<8;i++){ vec2 s=uv-cc*k*(float(i)+j)/8.; acc+=min(texture2D(tSrc,s).rgb,30.); }
            c=acc/8.; }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        if (gl>.001){ float o=.012*gl; c.r=mix(c.r,min(texture2D(tSrc,uv+vec2(o,0)).r,50.),.8); c.b=mix(c.b,min(texture2D(tSrc,uv-vec2(o,0)).b,50.),.8); }
        #ifdef DOF
        if (uDof.z>0.){
          vec4 df=texture2D(tDof,uv);
          float cc0=abs(coc(linZ(texture2D(tDepth,uv).x)));
          float k=smoothstep(.5,2.5,max(cc0,df.a*.8)*uDof.z);
          c=mix(c,df.rgb,k);
        }
        #endif
        #ifdef AO
        vec4 ao=texture2D(tAO,uv);
        #ifdef GI
        // no albedo buffer: take the surface's tint from its lit colour
        vec3 alb=c/(max(max(c.r,c.g),c.b)+.02)*.4+.1;
        c+=ao.rgb*alb;
        #endif
        c*=mix(ao.a,1.,min(1.,sat(luma(c)*.5-0.5)*.8+.2));
        #endif
        #ifdef BLOOM
        c+=texture2D(tBloom,uv).rgb*uBloom;
        #ifdef FLARE
        if (uFx2.z>0.){ vec3 s=vec3(0.);
          for(int i=-6;i<=6;i++){ float f=float(i); s+=max(texture2D(tStreak,uv+vec2(f*.018,0)).rgb-1.5,0.)*exp(-abs(f)*.35); }
          c+=luma(s)*vec3(.45,.65,1.)*uFx2.z*.08; }
        #endif
        #endif
        #ifdef RAYS
        c+=texture2D(tRays,uv).rgb;
        #endif
        #ifdef FLARE
        if (uSun.z>0. && uFx2.w>0.){
          float vis=sunVis()*uSun.z*uFx2.w;
          if (vis>0.){
            vec2 sp=uSun.xy; vec2 ax=vec2(.5)-sp; vec2 d=(uv-sp)*vec2(uAsp,1.);
            float dl=length(d);
            vec3 f=uSunCol*(exp(-dl*5.)*.25+exp(-dl*22.)*.6);
            f+=vec3(.5,.7,1.)*exp(-abs(d.y)*90.)*exp(-abs(d.x)*2.2)*.5;
            float ang=atan(d.y,d.x); f+=uSunCol*pow(.5+.5*sin(ang*6.+.3),24.)*exp(-dl*7.)*.25;
            f+=ghost(uv,sp+ax*.55,.05,vec3(.3,.5,1.)*.05);
            f+=ghost(uv,sp+ax*.9,.09,vec3(.4,1.,.6)*.025);
            f+=ghost(uv,sp+ax*1.35,.035,vec3(1.,.6,.3)*.07);
            f+=ghost(uv,sp+ax*1.7,.16,vec3(.5,.4,1.)*.02);
            f+=ghost(uv,sp+ax*2.2,.07,vec3(.3,.8,1.)*.04);
            c+=f*vis;
          }
        }
        #endif
        c*=uExp;
        // a flash mostly lifts exposure, so black space doesn't turn grey
        c=c*(1.+uFlashCol*uFx.z*5.)+uFlashCol*vec3(1.,.8,.6)*uFx.z*.08;
        // grade in scene light
        float L=luma(c);
        c*=mix(uShadowTint,uHighTint,smoothstep(.02,1.2,L));
        c*=uGain;
        c=mix(vec3(luma(c)),c,uLook.x); c=max(c,0.);
        c=aces(c);
        if (uFx3.z>0.) c=mix(c,vec3(luma(c)),uFx3.z);
        if (uFx3.w>0.){ float t=sat(luma(c)*1.6+c.r*.6); vec3 th=mix(vec3(.02,.03,.2),vec3(.8,.1,.5),smoothstep(.05,.45,t)); th=mix(th,vec3(1.,.95,.8),smoothstep(.45,.9,t)); c=mix(c,th,uFx3.w); }
        // vignette
        float vg=smoothstep(.85,.15,length(cc*vec2(1.,.85))*1.1);
        c*=mix(1.,vg,uLook.z);
        // damage pulse at the edges
        c=mix(c,vec3(.5,.02,.01),sat(uFx.y*smoothstep(.08,.5,r2)));
        c=toSRGB(c);
        c=sat3((c-.5)*uLook.y+.5);
        c=uLift+c*(1.-uLift);
        float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uLook.w;
        c+=gr*(1.-abs(luma(c)*2.-1.)*.6);
        if (uFx3.y>0.){ float n=hash12(floor(gl_FragCoord.xy/2.)+floor(uTime*24.)*17.3); c=mix(c,vec3(step(.45,n)*.85+.05),uFx3.y); }
        c*=1.-uFx.w;
        gl_FragColor=vec4(c,luma(c));
      }`, this.grade, { defines: defs });

    this.fxaa = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp; uniform float uOn;
      void main(){
        vec4 M=texture2D(tSrc,vUv);
        vec3 c=M.rgb;
        if (uOn>0.){
          float nw=texture2D(tSrc,vUv+vec2(-1,-1)*uPx).a, ne=texture2D(tSrc,vUv+vec2(1,-1)*uPx).a, sw=texture2D(tSrc,vUv+vec2(-1,1)*uPx).a, se=texture2D(tSrc,vUv+vec2(1,1)*uPx).a;
          float mn=min(M.a,min(min(nw,ne),min(sw,se))), mx=max(M.a,max(max(nw,ne),max(sw,se)));
          if (mx-mn>max(.03,mx*.1)){
            vec2 dir=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se)));
            float red=max((nw+ne+sw+se)*.03125,1./128.); float rcp=1./(min(abs(dir.x),abs(dir.y))+red);
            dir=clamp(dir*rcp,-8.,8.)*uPx;
            vec3 a=.5*(texture2D(tSrc,vUv+dir*(-1./6.)).rgb+texture2D(tSrc,vUv+dir*(1./6.)).rgb);
            vec3 b=a*.5+.25*(texture2D(tSrc,vUv-dir*.5).rgb+texture2D(tSrc,vUv+dir*.5).rgb);
            float lb=luma(b); c=(lb<mn||lb>mx)?a:b;
          } else if (uSharp>0.){
            vec3 n=texture2D(tSrc,vUv+vec2(uPx.x,0)).rgb+texture2D(tSrc,vUv-vec2(uPx.x,0)).rgb+texture2D(tSrc,vUv+vec2(0,uPx.y)).rgb+texture2D(tSrc,vUv-vec2(0,uPx.y)).rgb;
            c=clamp(c+(c-n*.25)*uSharp,0.,1.);
          }
        }
        gl_FragColor=vec4(c,1.);
      }`, { tSrc: U(this.ldr.texture), uPx: U(new THREE.Vector2()), uSharp: U(0.25), uOn: U(1) });
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.scene.setSize(w, h); this.ldr.setSize(w, h);
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    this.aoDiv = this.q.aoDiv || 2;
    if (this.aoRT) for (const t of this.aoRT) t.setSize(Math.ceil(w / this.aoDiv), Math.ceil(h / this.aoDiv));
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    if (this.volRT) this.volRT.setSize(w >> 2, h >> 2);
    if (this.dofRT) this.dofRT.setSize(w >> 1, h >> 1);
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  render(cam) {
    const r = this.r, g = this.grade;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(this.aoDiv / this.w, this.aoDiv / this.h); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    if (this.mips.length) {
      let src = this.scene;
      this.mips.forEach((m, i) => {
        const u = this.down.uniforms; u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1;
        this.draw(this.down, m); src = m;
      });
      for (let i = this.mips.length - 1; i > 0; i--) {
        const u = this.up.uniforms, s = this.mips[i]; u.tSrc.value = s.texture; u.uPx.value.set(1 / s.width, 1 / s.height);
        this.draw(this.up, this.mips[i - 1]);
      }
      g.tBloom.value = this.mips[0].texture; g.tStreak.value = this.mips[Math.min(2, this.mips.length - 1)].texture;
    }
    if (this.rayRT) {
      const u = this.rays.uniforms; u.tSrc.value = this.scene.texture; u.uAsp.value = this.w / this.h;
      u.uSun.value.set(g.uSun.value.x, g.uSun.value.y, g.uSun.value.z * g.uSun.value.w);
      if (!this.q.rays) u.uSun.value.z = 0;
      g.tRays.value = this.rayRT.texture;
      if (u.uSun.value.z > 0.001 || (this.q.vol && u.uVol.value.x > 0) || u.uNL.value > 0) {
        this.draw(this.rays, this.rayRT);
        if (this.volRT) { const b = this.volBlur.uniforms; b.tSrc.value = this.rayRT.texture; b.uPx.value.set(4 / this.w, 4 / this.h); this.draw(this.volBlur, this.volRT); g.tRays.value = this.volRT.texture; }
      } else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
    }
    if (this.dofRT && this.uDof.value.z > 0) { this.dof.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.dof, this.dofRT); }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  get targets() { return [this.scene, ...this.mips, ...(this.aoRT || []), this.rayRT, this.volRT, this.dofRT].filter(Boolean); }
  dispose() {
    for (const t of [...this.targets, this.ldr]) t.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.rays, this.volBlur, this.dof, this.comp, this.fxaa]) m.dispose();
  }
}
