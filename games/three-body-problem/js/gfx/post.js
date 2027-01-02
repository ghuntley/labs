// HDR post chain: occlusion, contact shadows, bounced light, volumetric light, bloom, lens flare, ACES grade, depth of field,
// and the look of memory slipping away.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { TAA, MOVERS, finalAA, jitter } from './light-aa.js';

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
    const aoT = q.gi ? hdr : { ...hdr, type: THREE.UnsignedByteType };
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, aoT), new THREE.WebGLRenderTarget(4, 4, aoT)] : null;
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.rayRT2 = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

    const U = v => ({ value: v });
    this.common = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(1, 1000)), uTan: U(new THREE.Vector2(1, 1)) };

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

    // exposure metering: a small map of log brightness, then one texel that eases toward it
    this.meterRT = new THREE.WebGLRenderTarget(32, 18, { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.expRT = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 1, { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.meter = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec4 uSubj;
      void main(){
        float s=0.; vec3 sum=vec3(0.);
        for(int i=0;i<4;i++)for(int j=0;j<4;j++){
          vec2 uv=vUv+(vec2(i,j)-1.5)/vec2(128.,72.);
          vec3 c=texture2D(tSrc,uv).rgb; float l=luma(c);
          if (!(l==l) || l>1e4) { c=vec3(0.); l=0.; }
          c=clamp(c,0.,16.); sum+=c; s+=log2(clamp(l,1e-4,64.));
        }
        vec2 cc=(vUv-.5)*vec2(1.2,1.4); float w=.25+exp(-dot(cc,cc)*5.);
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999) w*=.35; // the sky counts for less than what stands before it
        if (uSubj.w>0.){ vec2 e=(vUv-uSubj.xy)*vec2(1.78,1.); w+=uSubj.w*exp(-dot(e,e)/(uSubj.z*uSubj.z)); }
        sum=max(sum,1e-4);
        gl_FragColor=vec4(s/16., w, clamp(log2(sum.r/sum.g),-3.,3.), clamp(log2(sum.b/sum.g),-3.,3.));
      }`, { ...this.common, tSrc: U(this.scene.texture), uSubj: U(new THREE.Vector4()) });
    this.adapt = pass(`
      uniform sampler2D tM, tPrev; uniform vec4 uMeter; uniform vec3 uStep;
      void main(){
        float s=0., ws=0.;
        for(int j=0;j<18;j++)for(int i=0;i<32;i++){ vec4 m=texelFetch(tM,ivec2(i,j),0); s+=m.x*m.y; ws+=m.y; }
        float mean=s/ws, s2=0., w2=0., top=0.; vec2 hue=vec2(0.);
        // a second pass discounts the darkest corners and the glare of bare lamps
        for(int j=0;j<18;j++)for(int i=0;i<32;i++){ vec4 m=texelFetch(tM,ivec2(i,j),0);
          float k=m.y*smoothstep(mean-5.,mean-1.5,m.x)*(1.-.6*smoothstep(mean+3.,mean+6.,m.x));
          s2+=clamp(m.x,mean-4.,mean+4.)*k; w2+=k; hue+=m.zw*k; top+=smoothstep(mean+1.,mean+3.,m.x)*m.y; }
        float avg=s2/max(w2,1e-4);
        float base=log2(uMeter.w);
        float want=log2(uMeter.x)-avg;
        // protect highlights: do not push a bright share of the frame far past white
        float d=want-base; d=sign(d)*max(abs(d)-.25,0.); // small differences keep the authored exposure
        float ev=clamp(d*uMeter.y, -1.6, 1.6);
        ev-=max(0., top/ws-.25)*max(ev,0.)*1.5;
        ev+=uMeter.z;
        // partial white balance: take out some of a cast that covers the whole frame
        hue=clamp(hue/max(w2,1e-4)*uStep.y,-.6,.6);
        vec3 wb=exp2(vec3(-hue.x,0.,-hue.y)); wb/=luma(wb);
        if (gl_FragCoord.x>1.){
          vec3 pw=texelFetch(tPrev,ivec2(1,0),0).rgb;
          if (uStep.z<.5 && pw.g>.1) wb=mix(pw,wb,1.-exp(-uStep.x*1.5));
          gl_FragColor=vec4(wb,1.); return;
        }
        float prev=texelFetch(tPrev,ivec2(0),0).x;
        if (uStep.z<.5 && prev==prev) ev=mix(prev,ev,1.-exp(-uStep.x*(ev<prev?2.5:1.4)));
        gl_FragColor=vec4(ev, avg, 0., 1.);
      }`, { tM: U(this.meterRT.texture), tPrev: U(null), uMeter: U(new THREE.Vector4(0.16, 0, 0, 1)), uStep: U(new THREE.Vector3()) });
    this.cut = true; this.dt = 0.016; this.ei = 0;

    const NA = q.ao > 1 ? 10 : 6, NC = q.contact || 0, NG = q.gi || 0;
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform sampler2D tSrc; uniform vec4 uKeyV; uniform float uGi, uPh;
      vec2 toUv(vec3 p){ return p.xy/(-p.z*uTan)*.5+.5; }
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.08,.25,6.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy+uPh*5.588); float rot=j*6.283; float occ=0.; vec3 gi=vec3(0.);
        for(int i=0;i<${NA};i++){
          float t=(float(i)+.5)/${NA}.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float vis=sat(1.-occ/${NA}.*2.2);
        ${NC ? `// contact shadow: a short march toward the key light catches what the shadow map is too coarse for
        float nl=dot(n,uKeyV.xyz);
        if (uKeyV.w>0. && nl>.05 && z<40.){
          float len=clamp(z*.06,.15,1.2); vec3 st=p+n*(.01+z*.004); float sh=0.;
          for(int i=0;i<${NC};i++){
            float t=(float(i)+j)/${NC}.; vec3 s=st+uKeyV.xyz*len*t*t+uKeyV.xyz*.01;
            vec2 uv=toUv(s); float dz=-s.z-linZ(texture2D(tDepth,uv).x);
            if (dz>.01+z*.002 && dz<len*.6){ sh=1.-t*.7; break; }
          }
          vis*=1.-sh*uKeyV.w*sat(nl*3.);
        }` : ''}
        ${NG ? `// one bounce of the light already on screen
        float gr=clamp(z*.35,1.,12.); vec2 gs=gr/(z*uTan)*.5;
        for(int i=0;i<${NG};i++){
          float t=(float(i)+.5)/${NG}.; float a=rot*1.7+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*gs*(.15+.85*t);
          vec3 s=vpos(uv)-p; float l=length(s);
          float w=max(dot(n,s)/max(l,1e-4),0.)*(1.-smoothstep(gr*.4,gr*1.6,l));
          gi+=min(texture2D(tSrc,uv).rgb,vec3(4.))*w;
        }
        gi*=uGi/${NG}.;` : ''}
        gl_FragColor=vec4(gi,vis);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), tSrc: U(this.scene.texture), uKeyV: U(new THREE.Vector4()), uGi: U(0), uPh: U(0) });
    const BR = q.ao > 1 ? 2 : 1;
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec4 s=vec4(0.); float w=0.;
        for(int i=-${BR};i<=${BR};i++)for(int j=-${BR};j<=${BR};j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv)*k; w+=k;
        }
        gl_FragColor=s/max(w,1e-4);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    const NV = q.rays > 1 ? 16 : 8, NL = 6;
    this.vol = { tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uVolSun: U(new THREE.Vector4()), uVolDir: U(new THREE.Vector3()), uVolP: U(new THREE.Vector4(40, 0, 0, 0)),
      uLP: U(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: U(Array.from({ length: NL }, () => new THREE.Vector3())),
      uTP: U(new THREE.Vector4()), uTD: U(new THREE.Vector4()), uTC: U(new THREE.Vector3()), tNoise: U(null), uTime: U(0), uPh: U(0) };
    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc, tNoise; uniform highp sampler2DShadow tShadow; uniform vec3 uSun; uniform float uAsp, uTime, uPh;
      uniform mat4 uShadowM, uCamW; uniform vec4 uVolSun, uVolP, uTP, uTD; uniform vec3 uVolDir, uTC;
      uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
      float phase(float c, float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*c,1.5); }
      void main(){
        float j=ign(gl_FragCoord.xy+uPh*5.588); vec3 acc=vec3(0.);
        if (uSun.z>0.){
          vec2 dl=(uSun.xy-vUv)/20.*.9; vec2 uv=vUv+dl*j; float w=1.; vec3 r=vec3(0.);
          for(int i=0;i<20;i++){
            float sky=step(.99999,texture2D(tDepth,uv).x);
            vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
            r+=min(texture2D(tSrc,uv).rgb,6.)*sky*exp(-dot(dd,dd)*18.)*w; w*=.93; uv+=dl;
          }
          acc+=r/20.*uSun.z;
        }
        vec3 vp=vpos(vUv); float dist=length(vp); vec3 rd=vp/dist;
        vec3 ro=uCamW[3].xyz, wd=mat3(uCamW)*rd;
        // sunlight scattered by the air, shadowed by everything in the way
        if (uVolSun.w>0.){
          float far=min(dist,uVolP.x); float lit=0.;
          for(int i=0;i<${NV};i++){
            float t=(float(i)+j)/${NV}.; vec3 p=ro+wd*far*t;
            vec4 sc=uShadowM*vec4(p,1.);
            float v=1.;
            if (sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.) v=texture(tShadow,vec3(sc.xy,min(sc.z-.002,1.)));
            else v=uVolP.z;
            float dust=texture2D(tNoise,p.xz*.05+p.y*.03+uTime*.01).r;
            lit+=v*(.5+dust)*exp(-max(p.y-uVolP.w,0.)*.04);
          }
          float ph=mix(1.,min(phase(dot(wd,uVolDir),.55),4.),.5);
          acc+=uVolSun.rgb*uVolSun.w*lit/${NV}.*far*ph;
        }
        // haze around lamps: the closed-form integral of inverse-square falloff along the ray
        for(int i=0;i<${NL};i++){
          if (uLP[i].w<=0.) continue;
          vec3 L=uLP[i].xyz; float tc=dot(L,rd); float h=sqrt(max(dot(L,L)-tc*tc,0.)+.4);
          float R=uLP[i].w; if (h>R) continue;
          float I=(atan((dist-tc)/h)-atan(-tc/h))/h;
          acc+=uLC[i]*I*(1.-smoothstep(R*.2,R,h))*uVolP.y*smoothstep(.5,3.,length(L));
        }
        // the beam of a hand torch
        if (uTP.w>0.){
          float far=min(dist,18.); float s=0.;
          for(int i=0;i<16;i++){
            vec3 p=rd*far*(float(i)+j)/16.-uTP.xyz; float l=length(p);
            float cone=smoothstep(uTD.w,1.,dot(p/max(l,1e-3),uTD.xyz));
            s+=cone*cone/(1.+l*l*.4)*smoothstep(0.,1.,l);
          }
          acc+=uTC*s/16.*far*uTP.w;
        }
        gl_FragColor=vec4(acc,1.);
      }`, { ...this.common, ...this.vol, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1) });
    this.rayBlur = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){ vec3 c=texture2D(tSrc,vUv).rgb*.2;
        c+=(texture2D(tSrc,vUv+uPx*vec2(1.2,.4)).rgb+texture2D(tSrc,vUv+uPx*vec2(-1.2,-.4)).rgb+texture2D(tSrc,vUv+uPx*vec2(-.4,1.2)).rgb+texture2D(tSrc,vUv+uPx*vec2(.4,-1.2)).rgb)*.2;
        gl_FragColor=vec4(c,1.); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) });

    this.grade = {
      tSrc: U(this.scene.texture), tExp: U(null), uMeter: this.adapt.uniforms.uMeter, tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null),
      ...this.common,
      uGrade: U(new THREE.Vector4(1, 0, 0, 0)), uPivot: U(0.18), // contrast in stops, vibrance, black point, toe lift
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)), uFx3: U(new THREE.Vector4(0, 0, 0, 0)), // glitch, static, monochrome, infrared
      uDof: U(new THREE.Vector4(5, 0, 0, 0)), // focus distance, strength
      uMind: U(new THREE.Vector4(0, 0, 0, 0)), // daze, eyelids, frost, heat
      uFadeCol: U(new THREE.Color(0, 0, 0)), uEdge: U(new THREE.Vector4(0, 0, 0, 0)), tNoise: U(null),
    };
    const defs = {};
    if (q.meter) defs.METER = 1;
    if (q.fxaa !== false) defs.LATE_GRAIN = 1;
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = q.dof;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tExp;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform sampler2D tNoise; uniform vec4 uDof,uMind,uEdge; uniform vec3 uFadeCol;
      uniform float uPivot; uniform vec4 uGrade,uSun,uLook,uFx,uFx2,uFx3; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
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
        float wipe=uMind.x;
        if (wipe>.001){ vec2 n=texture2D(tNoise,uv*.8+uTime*.05).rg-.5; uv+=n*.08*wipe; }
        if (uMind.w>.001){ vec2 n=texture2D(tNoise,uv*vec2(3.,1.5)-vec2(0.,uTime*.25)).rg-.5; uv+=n*.012*uMind.w; }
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
        #ifdef DOF
        if (uDof.y>.01){
          float z=linZ(texture2D(tDepth,uv).x);
          float coc=uDof.z>0. ? sat((z-uDof.z)/uDof.z*.5)*uDof.y : sat((abs(z-uDof.x)/uDof.x-.25)*.9)*uDof.y;
          if (coc>.02){
            vec2 rad=vec2(1./uAsp,1.)*.011*coc; vec3 acc=min(c,12.); float ws=1.; float rot=ign(gl_FragCoord.xy+uDof.w*5.588)*.9;
            for(int i=0;i<DOF+DOF/2;i++){
              float t=(float(i)+.5)/float(DOF+DOF/2); float a=rot+float(i)*2.4;
              vec2 s=uv+vec2(cos(a),sin(a))*rad*sqrt(t);
              float sz=linZ(texture2D(tDepth,s).x);
              float sc=uDof.z>0. ? sat((sz-uDof.z)/uDof.z*.5)*uDof.y : sat((abs(sz-uDof.x)/uDof.x-.25)*.9)*uDof.y;
              // a sample counts when its own blur reaches this pixel; sharp foreground never bleeds outward
              float w=sat((max(sc, sz>z?coc:0.)-coc*sqrt(t))*6.+.5)*(sz>z?1.:sat(sc*8.))+.02;
              vec3 sm=min(texture2D(tSrc,s).rgb,12.);
              w*=1.+min(luma(sm),6.)*.25; // bright points open into discs
              acc+=sm*w; ws+=w;
            }
            c=acc/ws;
          }
        }
        #endif
        if (wipe>.001){
          vec3 acc=c; float rot=ign(gl_FragCoord.xy)*6.283;
          for(int i=0;i<8;i++){ float a=rot+float(i)*2.4; acc+=min(texture2D(tSrc,uv+vec2(cos(a)/uAsp,sin(a))*(.01+.04*float(i)/8.)*wipe).rgb,8.); }
          c=acc/9.;
        }
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        if (gl>.001){ float o=.012*gl; c.r=mix(c.r,min(texture2D(tSrc,uv+vec2(o,0)).r,50.),.8); c.b=mix(c.b,min(texture2D(tSrc,uv-vec2(o,0)).b,50.),.8); }
        #ifdef AO
        vec4 ao=texture2D(tAO,uv);
        // bounced light takes on some of the colour of what it lands on
        c+=ao.rgb*(.25+min(c/max(luma(c),.02),vec3(2.))*.5*sat(luma(c)*8.+.3));
        c*=mix(ao.a,1.,sat(luma(c)*.5-0.5)*.8+.25);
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
        #ifdef METER
        c*=exp2(texelFetch(tExp,ivec2(0),0).x)*texelFetch(tExp,ivec2(1,0),0).rgb;
        #endif
        // a flash mostly lifts exposure, so black space doesn't turn grey
        c=c*(1.+uFlashCol*uFx.z*5.)+uFlashCol*vec3(1.,.8,.6)*uFx.z*.08;
        // grade in scene light
        float L=luma(c);
        c*=mix(uShadowTint,uHighTint,smoothstep(.02,1.2,L));
        c*=uGain;
        // contrast about middle grey, in stops, easing off in the deep shadows and far highlights
        L=max(luma(c),1e-5);
        float st=log2(L/uPivot);
        float st2=st+clamp(st,-4.,4.)*(uGrade.x-1.);
        st2+=uGrade.w*(1.-smoothstep(-6.,-1.,st));
        c*=exp2(st2-st);
        L=luma(c);
        float hiC=max(c.r,max(c.g,c.b)), loC=min(c.r,min(c.g,c.b)), chroma=(hiC-loC)/max(hiC,1e-4);
        c=mix(vec3(L),c,uLook.x*(1.+uGrade.y*(1.-chroma*1.6))); c=max(c,0.);
        // lens falloff happens before the film curve
        float vg=smoothstep(.95,.2,length(cc*vec2(1.,.85))*1.1);
        c*=mix(1.,vg,uLook.z);
        c=aces(c);
        if (uFx3.z>0.) c=mix(c,vec3(luma(c)),uFx3.z);
        if (uFx3.w>0.){ float t=sat(luma(c)*1.8); vec3 th=mix(vec3(.06,.005,.005),vec3(.6,.08,.04),smoothstep(.02,.4,t)); th=mix(th,vec3(1.,.6,.4),smoothstep(.4,.95,t)); c=mix(c,th,uFx3.w); }
        if (wipe>.001) c=mix(c,vec3(luma(c))*vec3(.7,.8,1.)*.8,sat(wipe)*.85);
        if (uMind.z>.001){ float n=texture2D(tNoise,uv*1.7).r*.6+texture2D(tNoise,uv*6.).g*.4; float e=smoothstep(.1,.42,r2+(n-.5)*.25*uMind.z); c=mix(c,vec3(luma(c))*vec3(.75,.9,1.15),uMind.z*.5); c=mix(c,vec3(.55,.7,.9)*(.6+n*.6),e*uMind.z*.8); }
        if (uMind.w>.001){ float n=texture2D(tNoise,uv*vec2(2.,1.)-vec2(0.,uTime*.3)).r; float e=smoothstep(.12,.5,r2+(n-.5)*.2); c=mix(c,c*vec3(1.15,.95,.8),uMind.w*.6); c+=vec3(1.,.35,.06)*e*uMind.w*(.5+n); }
        // damage pulse at the edges
        c=mix(c,vec3(.5,.02,.01),sat(uFx.y*smoothstep(.08,.5,r2)));
        c+=uEdge.rgb*uEdge.a*smoothstep(.06,.5,r2);
        c=toSRGB(c);
        c=sat3((c-uGrade.z)/(1.-uGrade.z));
        c=sat3((c-.5)*uLook.y+.5);
        c=uLift+c*(1.-uLift);
        #ifndef LATE_GRAIN
        float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uLook.w;
        c+=gr*(1.-abs(luma(c)*2.-1.)*.6);
        #endif
        if (uFx3.y>0.){ float n=hash12(floor(gl_FragCoord.xy/2.)+floor(uTime*24.)*17.3); c=mix(c,vec3(step(.45,n)*.85+.05),uFx3.y); }
        if (uMind.y>.001){ float open=(1.-uMind.y)*1.3; float lid=abs(cc.y)*2.+cc.x*cc.x*1.2; c*=1.-smoothstep(open-.35,open,lid); }
        c=mix(c,uFadeCol,uFx.w);
        #ifdef LATE_GRAIN
        gl_FragColor=vec4(c,luma(c));
        #else
        gl_FragColor=vec4(c,1.); // straight to the canvas, which must stay opaque
        #endif
      }`, this.grade, { defines: defs });

    const steps = q.look >= 2 ? 8 : 4;
    this.hist = q.taa ? [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...hdr })) : null; this.hi = 0; this.frames = 0;
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4();
    if (this.hist) this.taa = pass(DEPTH + TAA, { ...this.common, tSrc: U(this.ldr.texture), tHist: U(null), uPx: U(new THREE.Vector2()), uReproj: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uTaa: U(new THREE.Vector4()), uMovN: U(0), uMovA: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())), uMovB: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())) });
    this.movers = []; this.seen = new Map();
    this.fxaa = pass(finalAA(steps, !this.hist), { tSrc: U(this.ldr.texture), uPx: U(new THREE.Vector2()), uSharp: U(this.hist ? 0.6 : 0.4), uOn: U(1), uEdgeK: U(q.msaa ? 0.6 : 1), uGrain: U(0), uTime: U(0) });
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.scene.setSize(w, h); this.ldr.setSize(w, h);
    if (this.hist) { for (const t of this.hist) t.setSize(w, h); this.taa.uniforms.uPx.value.set(1 / w, 1 / h); this.frames = 0; }
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    if (this.rayRT) { const k = 2; this.rayRT.setSize(Math.max(2, w >> k), Math.max(2, h >> k)); this.rayRT2.setSize(this.rayRT.width, this.rayRT.height); }
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  // Shifts the projection by a fraction of a pixel before the scene is drawn. The first frame after a cut is left alone.
  begin(cam) {
    if (!this.hist) return;
    if (this.cut) this.frames = 0;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.taa.uniforms.uReproj.value.copy(this.vp).invert().premultiply(this.prevVP);
    this.track(cam);
    this.prevVP.copy(this.vp); this.taa.uniforms.uCamW.value.copy(cam.matrixWorld);
    this.saved = this.saved || new THREE.Matrix4(); this.saved.copy(cam.projectionMatrix);
    if (this.frames > 0) {
      const [x, y] = jitter(this.frames, this.q.msaa ? 0.5 : 0.8), e = cam.projectionMatrix.elements;
      e[8] += x * 2 / this.w; e[9] += y * 2 / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
  }
  // How far each nearby person slid across the screen by their own motion since the last frame.
  track(cam) {
    const T = this.taa.uniforms, a = this._a ||= new THREE.Vector3(), b = this._b ||= new THREE.Vector3(), next = new Map(); let n = 0;
    for (const m of this.movers) {
      const p = m.position, was = this.seen.get(m); next.set(m, p.clone());
      if (!was || !this.frames || n >= MOVERS) continue;
      const d = p.distanceTo(was); if (d < 0.002 || d > 1) continue;
      a.set(p.x, p.y + 1, p.z).applyMatrix4(this.prevVP); b.set(was.x, was.y + 1, was.z).applyMatrix4(this.prevVP);
      if (Math.abs(a.x) > 1.5 || Math.abs(a.y) > 1.5) continue;
      T.uMovA.value[n].set(p.x, p.y, p.z, 0.55); T.uMovB.value[n].set((a.x - b.x) * 0.5, (a.y - b.y) * 0.5, Math.min(1, d * 60), 0); n++;
    }
    T.uMovN.value = n; this.seen = next;
  }
  end(cam) { if (this.hist && this.saved) { cam.projectionMatrix.copy(this.saved); cam.projectionMatrixInverse.copy(this.saved).invert(); } }

  render(cam) {
    const r = this.r, g = this.grade;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    if (this.q.meter) {
      this.draw(this.meter, this.meterRT);
      const A = this.adapt.uniforms; A.tPrev.value = this.expRT[this.ei].texture; A.uStep.value.set(this.dt, this.wb || 0, this.cut ? 1 : 0);
      this.ei ^= 1; this.draw(this.adapt, this.expRT[this.ei]); g.tExp.value = this.expRT[this.ei].texture;
    }
    this.cut = false;
    // dithered passes shift their pattern each frame, for the temporal resolve to average
    this.ao.uniforms.uPh.value = this.vol.uPh.value = this.hist && this.frames ? this.frames % 8 : 0;
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; const bs = this.q.ao > 1 ? 2 : 3; this.aoBlur.uniforms.uPx.value.set(bs / this.w, bs / this.h); this.draw(this.aoBlur, this.aoRT[1]);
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
      if (u.uSun.value.z > 0.001 || this.volOn) {
        this.vol.uCamW.value.copy(cam.matrixWorld); this.vol.tNoise.value = g.tNoise.value; this.vol.uTime.value = g.uTime.value;
        this.draw(this.rays, this.rayRT);
        this.rayBlur.uniforms.tSrc.value = this.rayRT.texture; this.rayBlur.uniforms.uPx.value.set(1 / this.rayRT.width, 1 / this.rayRT.height);
        this.draw(this.rayBlur, this.rayRT2); g.tRays.value = this.rayRT2.texture;
      } else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); g.tRays.value = this.rayRT.texture; }
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    g.uDof.value.w = this.hist && this.frames ? this.frames % 8 : 0;
    this.draw(this.comp, this.ldr);
    const F = this.fxaa.uniforms; F.uTime.value = g.uTime.value; F.uGrain.value = g.uLook.value.w * 1.2 * (1 - g.uFx.value.w);
    if (this.hist) {
      const T = this.taa.uniforms, fx = g.uFx3.value.x + g.uFx3.value.y + g.uMind.value.x + g.uFx.value.z * 0.5;
      // history builds up over the first frames of a shot and steps aside during glitches
      T.uTaa.value.set(this.frames && fx < 0.05 ? Math.min(this.q.msaa ? 0.8 : 0.85, this.frames / (this.frames + 1.5)) : 0, this.q.msaa ? (this.frames > 3 ? 0 : 0.5) : this.frames > 3 ? 0.35 : 1, 0, 0);
      T.tHist.value = this.hist[this.hi].texture; this.hi ^= 1; this.draw(this.taa, this.hist[this.hi]);
      F.tSrc.value = this.hist[this.hi].texture; F.uSharp.value = 0.4 + 0.5 * Math.min(1, this.frames / 6); this.frames++;
    }
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [...(this.hist || []), this.meterRT, ...this.expRT, this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), this.rayRT, this.rayRT2]) t?.dispose();
    for (const m of [this.taa, this.meter, this.adapt, this.down, this.up, this.ao, this.aoBlur, this.rays, this.rayBlur, this.comp, this.fxaa]) m?.dispose();
  }
}
