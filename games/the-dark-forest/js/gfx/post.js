// HDR post chain (adapted from X-Wing Squadron and Hyperion): depth fog, occlusion, contact shadows,
// bounced light, volumetric light, bloom, depth of field and an ACES filmic grade.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { JITTER, MOVERS, TAA_GLSL } from './taa.js';

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return { mesh, cam, geo: g };
}

const HEAD = `precision highp float; varying vec2 vUv; ${COMMON}
uniform float uFrame;
#define ign(p) ign((p) + 5.588238 * uFrame)
`;
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vpos(vec2 uv){ float z=linZ(texture2D(tDepth,uv).x); return vec3((uv*2.-1.)*uTan*z, -z); }
`;

const FOG = `
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP;
      uniform sampler2D tRing; uniform vec4 uAir; // share of sky colour in the haze, its gain, aerial perspective, clear distance
      vec3 fogged(vec3 c, vec2 uv){
        if (uFog.a<=0.) return c;
        float d=texture2D(tDepth,uv).x;
        float z=linZ(d); vec3 vp=vec3((uv*2.-1.)*uTan*z,-z);
        vec3 rd=normalize(mat3(uCamW)*vp); float dist=length(vp);
        bool sky=d>=.99999;
        if (sky) dist=uFogP.w;
        float k=uFogSun.a; float h0=clamp((uCamP.y-uFogP.x)*k,-3.,30.); float dy=rd.y*dist*k;
        float integ=abs(dy)>1e-3?(1.-exp(-clamp(dy,-20.,40.)))/dy:1.;
        float amt=1.-exp(-max(uFog.a*exp(-h0)*integ*max(dist-uFogP.z,0.),0.));
        amt=min(amt,uFogP.y);
        if (sky) amt*=(1.-smoothstep(-.02,.45,rd.y));
        float sd=max(dot(rd,uSunD),0.);
        vec3 fc=uFog.rgb+uFogSun.rgb*(pow(sd,6.)*.6+pow(sd,32.)*.8);
        if(uAir.x>0.){
          vec3 hz=texture2D(tRing,vec2(atan(rd.z,rd.x)/6.2832,.5)).rgb*uAir.y;
          fc=mix(fc,hz+uFogSun.rgb*pow(sd,12.)*.25,uAir.x);
          if(!sky){
            // clear air scatters blue first and leaves the foreground alone
            float far=max(dist-uAir.w*3.,0.);
            vec3 ext=exp(-far*uAir.z*vec3(.6,1.,1.7)*exp(-max(h0,0.)*.5));
            c=c*ext+hz*(1.-ext)*.8;
            amt*=smoothstep(0.,uAir.w*2.+1.,dist);
          }
        }
        return mix(c,fc,amt);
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
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, { ...hdr, type: THREE.UnsignedByteType }), new THREE.WebGLRenderTarget(4, 4, { ...hdr, type: THREE.UnsignedByteType })] : null;
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.giRT = q.ao && q.gi ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.volRT = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    const near1 = { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.lumRT = q.meter ? new THREE.WebGLRenderTarget(32, 18, hdr) : null;
    this.expRT = q.meter ? [new THREE.WebGLRenderTarget(1, 1, near1), new THREE.WebGLRenderTarget(1, 1, near1)] : null;
    this.expI = 0; this.fresh = true; this.ev = 0;
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.hist = q.taa ? [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, hdr)) : null;
    this.hi = 0; this.frame = 0; this.acc = 0; this.jit = new THREE.Vector2(); this.vp = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.movers = [];

    const U = v => ({ value: v });
    this.common = { uFrame: U(0), tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(1, 1000)), uTan: U(new THREE.Vector2(1, 1)) };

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

    const NORMAL = `
      vec3 nrmAt(vec2 uv, vec3 p, vec2 px){
        vec3 pr=vpos(uv+vec2(px.x,0)), pl=vpos(uv-vec2(px.x,0)), pu=vpos(uv+vec2(0,px.y)), pd=vpos(uv-vec2(0,px.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        return normalize(cross(dx,dy)+1e-9);
      }`;
    // r: ambient occlusion, g: contact shadow toward the key light
    this.ao = pass(DEPTH + NORMAL + `
      uniform vec2 uPx; uniform vec4 uKey;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv); vec3 n=nrmAt(vUv,p,uPx);
        float z=-p.z; float rad=clamp(z*.06,.2,6.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy); float rot=j*6.283; float occ=0.;
        for(int i=0;i<10;i++){
          float t=(float(i)+.5)/10.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float cs=1.;
        if (uKey.w>0. && z<60.){
          float facing=dot(n,uKey.xyz);
          float len=clamp(z*.05,.25,2.5), th=len*.6;
          vec3 o=p+n*(len*.04+z*.001);
          float hit=0.;
          for(int i=0;i<12;i++){
            float t=(float(i)+j)/12.; vec3 q=o+uKey.xyz*len*t*t+uKey.xyz*len*.03;
            vec2 uv=q.xy/(-q.z*uTan)*.5+.5;
            if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) break;
            float dz=linZ(texture2D(tDepth,uv).x)+q.z;
            if(dz<-(z*.002+len*.01) && dz>-th){ hit=1.-t*.7; break; }
          }
          cs=1.-hit*uKey.w*smoothstep(-.1,.3,facing)*(1.-smoothstep(35.,60.,z));
        }
        gl_FragColor=vec4(mix(sat(1.-occ/10.*2.4),1.,smoothstep(60.,160.,z)),cs,1.,1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uKey: U(new THREE.Vector4(0, 1, 0, 0)) });
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv).rgb*k; w+=k;
        }
        gl_FragColor=vec4(s/max(w,1e-4),1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    // One bounce of light gathered from nearby surfaces on screen.
    this.gi = pass(DEPTH + NORMAL + `
      uniform vec2 uPx; uniform sampler2D tSrc;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv); vec3 n=nrmAt(vUv,p,uPx);
        float z=-p.z; float rad=clamp(z*.35,1.,12.);
        vec2 sr=min(rad/(z*uTan)*.5, vec2(.25));
        float rot=ign(gl_FragCoord.xy+17.)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.; float a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*sr*(.15+.85*t);
          vec3 s=vpos(uv)-p; float l=length(s)+1e-3;
          float w=max(dot(n,s/l)-.1,0.)*(1.-smoothstep(rad*.4,rad*1.6,l));
          vec3 c=texture2D(tSrc,uv).rgb; if(!(c.r>=0.&&c.g>=0.&&c.b>=0.)) c=vec3(0.);
          acc+=min(c,vec3(4.))*w;
        }
        gl_FragColor=vec4(acc/12.*2.5,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    // Light scattered by the air: the key light marched through its shadow map, and the glow around lamps.
    this.vol = pass(DEPTH + `
      uniform mat4 uCamW, uShM; uniform vec2 uShT; uniform vec3 uCamP, uSunD, uKeyC; uniform highp sampler2DShadow tSh; uniform sampler2D tNoise;
      uniform vec4 uVol; uniform vec2 uVolP; // density, reach, lamp gain, time; veil, forward share
      uniform vec4 uLP[6]; uniform vec3 uLC[6];
      float lit(vec3 w){
        vec4 s=uShM*vec4(w,1.); vec3 c=s.xyz/s.w;
        if(c.x<uShT.x||c.x>uShT.x+uShT.y||c.y<0.||c.y>1.||c.z>1.) return 1.;
        return texture(tSh, vec3(c.xy, c.z-.001));
      }
      void main(){
        vec3 vp=vpos(vUv); float dist=length(vp); vec3 rd=normalize(mat3(uCamW)*vp);
        float L=min(dist,uVol.y); vec3 acc=vec3(0.);
        if(uVol.x>0.){
          float j=ign(gl_FragCoord.xy); float sum=0.;
          for(int i=0;i<${q.vol || 1};i++){
            float t=(float(i)+j)/${q.vol || 1}.0; vec3 w=uCamP+rd*L*t;
            float nz=.6+.8*texture2D(tNoise,w.xz*.05+w.y*.03+uVol.w*.01).r;
            sum+=lit(w)*nz;
          }
          float mu=dot(rd,uSunD), g=.6; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.08;
          acc+=uKeyC*(sum/${q.vol || 1}.0)*(1.-exp(-uVol.x*L))*(uVolP.x+ph*uVolP.y);
        }
        for(int i=0;i<6;i++){
          if(uLP[i].w<=0.) continue;
          vec3 o=uLP[i].xyz-uCamP; float b=dot(o,rd); float h=max(sqrt(max(dot(o,o)-b*b,0.)),uLP[i].w*.12);
          float I=(atan((dist-b)/h)-atan(-b/h))/h;
          float fall=1.-smoothstep(uLP[i].w*.2,uLP[i].w*.8,h);
          acc+=uLC[i]*I*fall*uVol.z;
        }
        gl_FragColor=vec4(min(acc,vec3(8.)),1.);
      }`, { ...this.common, uCamW: U(new THREE.Matrix4()), uShM: U(new THREE.Matrix4()), uShT: U(new THREE.Vector2(0, 1)), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)), uKeyC: U(new THREE.Color()),
      tSh: U(null), tNoise: U(null), uVol: U(new THREE.Vector4(0, 60, 0, 0)), uVolP: U(new THREE.Vector2(0.25, 2)), uLP: U(Array.from({ length: 6 }, () => new THREE.Vector4())), uLC: U(Array.from({ length: 6 }, () => new THREE.Color())) });

    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAsp;
      void main(){
        vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy);
        vec3 acc=vec3(0.); float w=1.;
        for(int i=0;i<28;i++){
          float sky=step(.99999,texture2D(tDepth,uv).x);
          vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
          float fall=exp(-dot(dd,dd)*18.);
          acc+=min(texture2D(tSrc,uv).rgb,6.)*sky*fall*w; w*=.95; uv+=dl;
        }
        gl_FragColor=vec4(acc/28.*uSun.z,1.);
      }`, { ...this.common, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1) });

    // Metering: the log brightness of the frame as it will be shown, weighted toward the middle.
    this.lum = pass(DEPTH + FOG + `
      uniform sampler2D tSrc, tVol; uniform vec2 uCell; uniform float uExp0; uniform vec2 uSkyW; uniform vec4 uSubj;
      void main(){
        float s=0., sky=0.;
        for(int i=0;i<4;i++)for(int j=0;j<4;j++){
          vec2 uv=vUv+(vec2(i,j)-1.5)*.25*uCell;
          vec3 c=texture2D(tSrc,uv).rgb; c=(c.r>=0.&&c.g>=0.&&c.b>=0.)?min(c,vec3(200.)):vec3(0.);
          if(texture2D(tDepth,uv).x>=.99999){ sky+=1.; c*=uSkyW.y; }
          c=fogged(c,uv);
          #ifdef VOL
          c+=texture2D(tVol,uv).rgb;
          #endif
          s+=log2(clamp(luma(c)*uExp0,.004,16.));
        }
        vec2 d=(vUv-.5)*vec2(1.2,1.5); float w=(exp(-dot(d,d)*5.)+.15)*mix(1.,uSkyW.x,sky/16.);
        if(uSubj.w>0.){ vec2 q=(vUv-uSubj.xy)*vec2(1.6,1.)/uSubj.z; w+=uSubj.w*exp(-dot(q,q)); }
        gl_FragColor=vec4(s/16.,w,0.,1.);
      }`, { ...this.common, tSrc: U(null), tVol: U(null), uCell: U(new THREE.Vector2(1 / 32, 1 / 18)), uExp0: U(1), uSkyW: U(new THREE.Vector2(1, 1)), uSubj: U(new THREE.Vector4()) }, { defines: this.volRT ? { VOL: 1 } : {} });
    this.adapt = pass(`
      uniform sampler2D tSrc, tPrev; uniform vec4 uM; uniform vec2 uRate; // key, strength, lowest, highest (stops); blend, fresh
      void main(){
        float s=0., w=0.;
        for(int j=0;j<18;j++)for(int i=0;i<32;i++){ vec2 t=texelFetch(tSrc,ivec2(i,j),0).rg; s+=t.r*t.g; w+=t.g; }
        float avg=s/w;
        float want=clamp((log2(uM.x)-avg)*uM.y,uM.z,uM.w);
        float prev=texelFetch(tPrev,ivec2(0),0).r;
        if(!(prev>-8.&&prev<8.)) prev=want;
        float k=uRate.y>.5?1.:(want<prev?min(1.,uRate.x*1.8):uRate.x);
        gl_FragColor=vec4(mix(prev,want,k),avg,0.,1.);
      }`, { tSrc: U(null), tPrev: U(null), uM: U(new THREE.Vector4(0.18, 0.5, -1, 1)), uRate: U(new THREE.Vector2(0.05, 1)) });

    this.grade = {
      tExp: U(null),
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tGI: U(null), tVol: U(null), uGI: U(0.5), tRays: U(null), tStreak: U(null),
      ...this.common,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)),
      uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)),
      uFog: U(new THREE.Vector4(0.5, 0.5, 0.5, 0)), uFogSun: U(new THREE.Vector4(0, 0, 0, 0.02)), uFogP: U(new THREE.Vector4(0, 1, 0, 0)),
      tRing: U(null), uAir: U(new THREE.Vector4()), uDof: U(new THREE.Vector2(10, 0)), uSkyK: U(new THREE.Vector2(1, 0)), uShift: U(new THREE.Vector4(0, 0, 0, 0)), uEdge: U(new THREE.Color(0.5, 0.02, 0.01)), // shift: frost, warp, flat, warmth
    };
    for (const k of ['uCamW', 'uCamP', 'uSunD', 'uFog', 'uFogSun', 'uFogP', 'tVol', 'tRing', 'uAir']) this.lum.uniforms[k] = this.grade[k];
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = q.dof > 1 ? 14 : 8; if (this.giRT) defs.GI = 1; if (this.expRT) defs.METER = 1; if (this.volRT) defs.VOL = 1; if (this.hist) defs.TAA = 1;
    this.comp = pass(DEPTH + FOG + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI, tVol, tExp; uniform float uGI;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform vec2 uDof; uniform vec2 uSkyK; uniform vec4 uShift; uniform vec3 uEdge;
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
      vec3 ghost(vec2 uv, vec2 c, float r, vec3 col){ float d=length((uv-c)*vec2(uAsp,1.)); return col*((1.-smoothstep(r*.8,r,d))*.5+smoothstep(r*.6,r,d)*(1.-smoothstep(r,r*1.05,d))*.6); }
      void main(){
        vec2 uv=vUv; vec2 cc=uv-.5; float r2=dot(cc,cc);
        if (uShift.y>0.){ // the picture twists as a simulation takes hold
          float an=uShift.y*2.5*exp(-r2*6.); float cs=cos(an), sn=sin(an);
          vec2 w=mat2(cs,sn,-sn,cs)*cc*(1.-uShift.y*.35); w.x+=sin(w.y*30.+uTime*20.)*.01*uShift.y; uv=.5+w; }
        vec3 c;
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
          float k=bl*smoothstep(.02,.3,r2)*max(smoothstep(12.,40.,z),uFx2.y);
          if (k>.001){ vec3 acc=c; float j=ign(gl_FragCoord.xy);
            for(int i=1;i<8;i++){ vec2 s=uv-cc*k*(float(i)+j)/8.; acc+=min(texture2D(tSrc,s).rgb,30.); }
            c=acc/8.; }
        }
        #endif
        #ifdef DOF
        if (uDof.y>.001){
          float z=linZ(texture2D(tDepth,uv).x);
          float coc=sat(abs(z-uDof.x)/uDof.x-.25)*uDof.y;
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<DOF;i++){ float t=(float(i)+.5)/float(DOF); float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?sat(abs(z2-uDof.x)/uDof.x):1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec2 ao=texture2D(tAO,uv).rg; float keep=sat(luma(c)*.5-0.5);
        #ifdef GI
        // surfaces pass on what they receive in proportion to their own colour
        vec3 gi=texture2D(tGI,uv).rgb; vec3 alb=clamp(c/(luma(c)+.15),.05,1.2);
        c+=gi*alb*uGI*ao.r;
        #endif
        c*=mix(ao.r,1.,keep*.8+.25)*mix(ao.g,1.,keep);
        #endif
        float isSky=step(.99999,texture2D(tDepth,uv).x);
        c*=mix(1.,uSkyK.x,isSky);
        c=fogged(c,uv);
        #ifdef VOL
        c+=texture2D(tVol,uv).rgb;
        #endif
        if (uShift.x>0.){ float l=luma(c); float fr=smoothstep(.16-.1*uShift.x,.42,r2+(hash12(floor(uv*240.))-.5)*.06)*min(1.,uShift.x*1.6); c=mix(c, vec3(l)*vec3(.75,.92,1.2), max(fr,uShift.x*.35))+vec3(.2,.3,.45)*fr*.3; }
        if (uShift.z>0.){ float l=luma(c); c=mix(c, floor(c*5.+.5)/5.*vec3(1.,.95,.8)+vec3(.02), uShift.z*.8); }
        if (uShift.w>0.) c=mix(c, c*vec3(1.3,1.05,.78)+vec3(.012,.006,.001), uShift.w)+vec3(1.,.6,.25)*uShift.w*.16*smoothstep(.08,.6,r2);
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
        { float ev=texelFetch(tExp,ivec2(0),0).r; c*=exp2(ev*(1.-isSky*uSkyK.y)); }
        #endif
        // a flash mostly lifts exposure, so black space doesn't turn grey
        c=c*(1.+uFlashCol*uFx.z*5.)+uFlashCol*vec3(1.,.8,.6)*uFx.z*.08;
        // grade in scene light
        float L=luma(c);
        c*=mix(uShadowTint,uHighTint,smoothstep(.02,1.2,L));
        c*=uGain;
        c=mix(vec3(luma(c)),c,uLook.x); c=max(c,0.);
        c=aces(c);
        // vignette
        float vg=(1.-smoothstep(.15,.85,length(cc*vec2(1.,.85))*1.1));
        c*=mix(1.,vg,uLook.z);
        // damage pulse at the edges
        c=mix(c,uEdge,sat(uFx.y*smoothstep(.06,.5,r2)));
        c=toSRGB(c);
        c=sat3((c-.5)*uLook.y+.5);
        c=uLift+c*(1.-uLift);
        #ifndef TAA
        float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uLook.w;
        c+=gr*(1.-abs(luma(c)*2.-1.)*.6);
        #endif
        c*=1.-uFx.w;
        gl_FragColor=vec4(c,luma(c));
      }`, this.grade, { defines: defs });

    this.taa = pass(DEPTH + TAA_GLSL, { ...this.common, tSrc: U(this.ldr.texture), tHist: U(null), uPx: U(new THREE.Vector2()), uInvVP: U(new THREE.Matrix4()), uPrevVP: U(this.prevVP), uT: U(new THREE.Vector4(0.1, 1, 0.15, 0)),
      uMov: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())), uMovD: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())) });
    this.fxaa = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp; uniform float uOn; uniform vec3 uGrain;
      void main(){
        vec4 M=texture2D(tSrc,vUv);
        vec3 c=M.rgb;
        if (uGrain.z>0.){ // contrast-adaptive sharpening after the temporal blend
          vec3 n=texture2D(tSrc,vUv+vec2(0,uPx.y)).rgb, s=texture2D(tSrc,vUv-vec2(0,uPx.y)).rgb, e=texture2D(tSrc,vUv+vec2(uPx.x,0)).rgb, w=texture2D(tSrc,vUv-vec2(uPx.x,0)).rgb;
          vec3 mn=min(c,min(min(n,s),min(e,w))), mx=max(c,max(max(n,s),max(e,w)));
          vec3 amp=sqrt(sat3(min(mn,1.-mx)/max(mx,1e-3))); vec3 wt=-amp*uSharp;
          c=sat3((c+(n+s+e+w)*wt)/(1.+4.*wt));
          float gr=(hash12(gl_FragCoord.xy+fract(uGrain.y)*311.)-.5)*uGrain.x;
          c+=gr*(1.-abs(luma(c)*2.-1.)*.6)*step(.002,luma(c));
        } else if (uOn>0.){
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
      }`, { tSrc: U(this.ldr.texture), uPx: U(new THREE.Vector2()), uSharp: U(this.hist ? 0.13 : 0.25), uOn: U(1), uGrain: U(new THREE.Vector3(0, 0, this.hist ? 1 : 0)) });
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.scene.setSize(w, h); this.ldr.setSize(w, h);
    if (this.hist) { for (const t of this.hist) t.setSize(w, h); this.taa.uniforms.uPx.value.set(1 / w, 1 / h); this.acc = 0; }
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    for (const t of [...(this.giRT || []), ...(this.volRT || [])]) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  // Shift the projection by a fraction of a pixel before the scene is drawn; `unjitter` restores it.
  jitter(cam) {
    if (!this.hist) return;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const [x, y] = JITTER[this.frame % JITTER.length], e = cam.projectionMatrix.elements;
    this.jit.set(x, y); this.keep = [e[8], e[9]];
    e[8] += x * 2 / this.w; e[9] += y * 2 / this.h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  unjitter(cam) {
    if (!this.hist || !this.keep) return;
    const e = cam.projectionMatrix.elements; [e[8], e[9]] = this.keep; this.keep = null;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  cut() { this.acc = 0; }

  render(cam, dt = 1 / 60) {
    const r = this.r, g = this.grade;
    if (this.hist) this.common.uFrame.value = this.frame % 16;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    const soft = (mat, [a, b]) => {
      this.draw(mat, a); const u = this.aoBlur.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(1.5 / a.width, 1.5 / a.height); this.draw(this.aoBlur, b); return b.texture;
    };
    if (this.giRT) { this.gi.uniforms.tSrc.value = this.scene.texture; this.gi.uniforms.uPx.value.set(1 / this.w, 1 / this.h); g.tGI.value = soft(this.gi, this.giRT); }
    if (this.volRT) g.tVol.value = soft(this.vol, this.volRT);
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
      if (u.uSun.value.z > 0.001) this.draw(this.rays, this.rayRT);
      else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    if (this.expRT) {
      this.lum.uniforms.tSrc.value = g.tSrc.value; this.lum.uniforms.uExp0.value = g.uExp.value; this.draw(this.lum, this.lumRT);
      const a = this.expRT[this.expI], b = this.expRT[this.expI ^= 1], u = this.adapt.uniforms;
      u.tSrc.value = this.lumRT.texture; u.tPrev.value = a.texture; u.uRate.value.set(1 - Math.exp(-dt * 1.5), this.fresh ? 1 : 0); this.fresh = false;
      this.draw(this.adapt, b); g.tExp.value = b.texture;
      // the exposure in use, read back now and then for lighting decisions on the CPU
      this.evN = (this.evN || 0) + 1;
      if (u.uRate.value.y > 0.5 && r.readRenderTargetPixels) { const px = new Uint16Array(4); r.readRenderTargetPixels(b, 0, 0, 1, 1, px); this.ev = THREE.DataUtils.fromHalfFloat(px[0]) || 0; }
      else if (!this.evBusy && this.evN % 15 === 0 && r.readRenderTargetPixelsAsync) {
        const px = new Uint16Array(4); this.evBusy = true;
        r.readRenderTargetPixelsAsync(b, 0, 0, 1, 1, px).then(() => { this.ev = THREE.DataUtils.fromHalfFloat(px[0]) || 0; }).catch(() => {}).finally(() => { this.evBusy = false; });
      }
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    if (this.hist) {
      const u = this.taa.uniforms, a = this.hist[this.hi], b = this.hist[this.hi ^= 1];
      u.tHist.value = a.texture; u.uInvVP.value.copy(this.vp).invert();
      u.uT.value.set(Math.max(this.still ? 0.08 : 0.1, 1 / (this.acc + 1)), this.acc ? 0 : 1, this.still ? 0 : 0.25, 0);
      for (let i = 0; i < MOVERS; i++) { const m = this.movers[i]; if (m && !this.still) { u.uMov.value[i].set(m.p.x, m.p.y, m.p.z, m.r); u.uMovD.value[i].set(m.d.x, m.d.y, m.d.z, m.h || 0); } else u.uMov.value[i].w = 0; }
      this.draw(this.taa, b); this.prevVP.copy(this.vp); this.acc++; this.frame++;
      this.fxaa.uniforms.tSrc.value = b.texture; this.fxaa.uniforms.uGrain.value.set(g.uLook.value.w * (1 - g.uFx.value.w), g.uTime.value, 1);
    }
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.giRT || []), ...(this.volRT || []), this.rayRT, this.lumRT, ...(this.hist || []), ...(this.expRT || [])]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.vol, this.rays, this.comp, this.fxaa, this.lum, this.adapt, this.taa]) m.dispose();
  }
}
