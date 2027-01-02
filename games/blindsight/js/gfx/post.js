// HDR post chain (adapted from X-Wing Squadron and Hyperion): height fog, occlusion, contact shadows, bounced light,
// bloom, light scattered through the air, depth of field, ACES filmic grade.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { noiseTexture } from './materials.js';
import { Temporal } from './light/frame.js';
import { FRAME } from './light/tuning.js';
import { gtao, Lens, Meter } from './light/lens.js';
import { G, VOL } from './light/shade.js';

export const MAX_GLOWS = 6, MAX_SHAFTS = 6;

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
vec2 toUv(vec3 p){ return p.xy/(-p.z*uTan)*.5+.5; }
`;

const FOG = `
      vec3 fogged(vec3 c, vec2 uv){
        if (uFog.a<=0.) return c;
        float d=texture2D(tDepth,uv).x;
        float z=linZ(d); vec3 vp=vec3((uv*2.-1.)*uTan*z,-z);
        vec3 rd=normalize(mat3(uCamW)*vp); float dist=length(vp);
        bool sky=d>=.99999;
        if (sky) dist=uFogP.w;
        float k=uFogSun.a; float h0=clamp((uCamP.y-uFogP.x)*k,-3.,30.); float dy=rd.y*dist*k;
        float integ=abs(dy)>1e-3?(1.-exp(-clamp(dy,-20.,40.)))/dy:1.;
        float fd=max(dist-uFogP.z,0.);
        #ifdef PRE
        if (uFogSun.a<=0.) fd=fd*fd/(fd+6.); // clear near the eye, so that planes separate
        #endif
        float amt=1.-exp(-max(uFog.a*exp(-h0)*integ*fd,0.));
        amt=min(amt,uFogP.y);
        if (sky) amt*=(1.-smoothstep(-.02,.45,rd.y));
        float sd=max(dot(rd,uSunD),0.);
        vec3 fc=uFog.rgb+uFogSun.rgb*(pow(sd,6.)*.6+pow(sd,32.)*.8);
        return mix(c,fc,amt);
      }
`;
const AIR = `
        #ifdef AO
        vec4 ao=texture2D(tAO,uv);
        float cl=luma(c);
        // the surface's own colour, guessed from what it shows, tints the light it receives
        vec3 alb=clamp(c/(cl+.08),.0,2.)*.3+.08;
        c*=mix(ao.a,1.,sat(cl*.5-0.5)*.8);
        c+=ao.rgb*alb;
        #endif
        c=fogged(c,uv);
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
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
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

    const aoN = q.ao > 1 ? 12 : 8, csN = q.ao > 1 ? 12 : 8;
    // rgb: light bounced off nearby surfaces. a: how open the point is to the sky and to the key light.
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform sampler2D tSrc; uniform vec4 uKey; uniform vec3 uK; // key light (w: 1 if a point); contact, bounce, occlusion
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=cross(dx,dy); n=dot(n,n)>1e-20?normalize(n):vec3(0.,0.,1.);
        float z=-p.z; float rad=clamp(z*.06,.2,6.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy); float rot=j*6.283; float occ=0.; vec3 gi=vec3(0.);
        for(int i=0;i<${aoN};i++){
          float t=(float(i)+.5)/${aoN}.; float a=rot+float(i)*2.4;
          vec2 dir=vec2(cos(a),sin(a));
          vec3 s=vpos(vUv+dir*sr*t)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
          if (uK.y>0. && (i&1)==0){
            vec2 g=vUv+dir.yx*sr*(1.5+t*5.);
            vec3 s2=vpos(g)-p; float l2=length(s2)+1e-3;
            float w=sat(dot(n,s2/l2))*(1.-smoothstep(rad*3.,rad*10.,l2));
            vec3 gc=texture2D(tSrc,g).rgb; if(gc.r>=0.&&gc.g>=0.&&gc.b>=0.) gi+=min(gc,vec3(4.))*w;
          }
        }
        float fade=smoothstep(60.,160.,z);
        float ao=mix(sat(1.-occ/${aoN}.*2.4),1.,fade);
        // short shadows where things touch, finer than the shadow map can hold
        float cs=1.;
        if (uK.x>0. && z<40.){
          vec3 L = uKey.w>.5 ? normalize(uKey.xyz-p) : uKey.xyz;
          float nl=dot(n,L);
          if (nl>.05){
            float len=clamp(z*.05,.12,1.2); vec3 o=p+n*(.01+z*.004);
            for(int i=0;i<${csN};i++){
              float t=(float(i)+j)/${csN}.; vec3 s=o+L*len*t;
              vec2 su=toUv(s); if (su.x<0.||su.y<0.||su.x>1.||su.y>1.) break;
              float dz=-s.z-linZ(texture2D(tDepth,su).x);
              if (dz>.004+z*.002 && dz<len*.6){ cs=t*t; break; }
            }
            cs=mix(1.,cs,uK.x*smoothstep(.05,.3,nl)*(1.-smoothstep(25.,40.,z)));
          }
        }
        gl_FragColor=vec4(gi/${aoN / 2}.*uK.y*(1.-fade), mix(1.,ao,uK.z)*cs);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), tSrc: U(this.scene.texture), uKey: U(new THREE.Vector4(0, 1, 0, 0)), uK: U(new THREE.Vector3(0.5, 1, 0.75)) });
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec4 s=vec4(0.); float w=0.;
        for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv)*k; w+=k;
        }
        gl_FragColor=s/max(w,1e-4);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    const vN = q.rays > 1 ? 20 : 10;
    const arr = n => U(Array.from({ length: n }, () => new THREE.Vector4()));
    this.vol = {
      tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()),
      uL: U(new THREE.Vector3(0, 1, 0)), uLC: U(new THREE.Color(0, 0, 0)), uAir: U(new THREE.Vector4(0, 60, 0, 0)), // density, reach, ground, time
      uGP: arr(MAX_GLOWS), uGC: arr(MAX_GLOWS), uGD: arr(MAX_GLOWS), uHaze: U(new THREE.Vector4()), uTorchP: U(new THREE.Vector4()), uTorchD: U(new THREE.Vector4()), uTorchC: U(new THREE.Vector4()),
      tBsVol: G.tBsVol, uBsVolMin: G.uBsVolMin, uBsVolInv: G.uBsVolInv, uBsVol: G.uBsVol, uBsVolZ: G.uBsVolZ, uSA: arr(MAX_SHAFTS), uSB: arr(MAX_SHAFTS), uSC: arr(MAX_SHAFTS), tNoise: U(noiseTexture()),
    };
    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc, tNoise; uniform highp sampler2DShadow tShadow; uniform vec3 uSun; uniform float uAsp;
      uniform mat4 uShadowM, uCamW; uniform vec3 uCamP, uL, uLC; uniform vec4 uAir; uniform float uFrame;
      uniform vec4 uGP[${MAX_GLOWS}], uGC[${MAX_GLOWS}], uSA[${MAX_SHAFTS}], uSB[${MAX_SHAFTS}], uSC[${MAX_SHAFTS}];
      uniform vec4 uGD[${MAX_GLOWS}], uHaze, uTorchP, uTorchD, uTorchC; // haze: density, reach, start, gain; w of uGD: cone cosine or -2
      ${q.taa ? VOL : ''}
      float lit(vec3 w){
        vec4 sc=uShadowM*vec4(w,1.); vec3 c=sc.xyz/sc.w;
        if (c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
        return texture(tShadow,vec3(c.xy,c.z-.002));
      }
      float phase(float c, float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*c,1.5)*.25; }
      float haze(vec3 w){ return .55+.9*textureLod(tNoise,w.xz*.05+w.y*.07+vec2(uAir.w*.004,uAir.w*.002),1.).r; }
      void main(){
        vec3 acc=vec3(0.); float j=ign(gl_FragCoord.xy+uFrame*5.588238);
        if (uSun.z>0.){
          vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*j;
          vec3 r=vec3(0.); float w=1.;
          for(int i=0;i<28;i++){
            float sky=step(.99999,texture2D(tDepth,uv).x);
            vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
            float fall=exp(-dot(dd,dd)*18.);
            r+=min(texture2D(tSrc,uv).rgb,6.)*sky*fall*w; w*=.95; uv+=dl;
          }
          acc+=r/28.*uSun.z;
        }
        vec3 vp=vpos(vUv); float dist=length(vp); vec3 rd=normalize(mat3(uCamW)*vp);
        // sunlight caught by the air between the shadows
        if (uAir.x>0.){
          float reach=min(dist,uAir.y); float sum=0.;
          for(int i=0;i<${vN};i++){
            float t=(float(i)+j)/${vN}.; t*=t;
            float t2=(float(i)+1.)/${vN}.; float seg=(t2*t2-(float(i)/${vN}.)*(float(i)/${vN}.))*reach;
            vec3 w=uCamP+rd*t*reach;
            sum+=lit(w)*seg*exp(-max(w.y-uAir.z,0.)*.06)*haze(w);
          }
          float c=dot(rd,uL);
          acc+=uLC*sum*uAir.x*(min(phase(c,.65),4.)*.8+.04);
        }
        // lamps glowing in the haze
        for(int i=0;i<${MAX_GLOWS};i++){
          if (uGC[i].w<=0.) continue;
          vec3 q=uCamP-uGP[i].xyz; float b=dot(rd,q); float h=sqrt(max(dot(q,q)-b*b,.04));
          float R=uGP[i].w; if (h>R) continue;
          float s=sqrt(R*R-h*h); float t0=max(-b-s,0.), t1=min(-b+s,dist); if (t1<=t0) continue;
          float I=(atan((t1+b)/h)-atan((t0+b)/h))/h;
          vec3 mid=uCamP+rd*clamp(-b,t0,t1); float cone=1.;
          if (uGD[i].w>-1.5){ vec3 ld=normalize(mid-uGP[i].xyz+uGD[i].xyz*.3); cone=smoothstep(uGD[i].w-.15,uGD[i].w+.25,dot(ld,uGD[i].xyz)); }
          acc+=uGC[i].rgb*I*uGC[i].w*(1.-h/R)*haze(mid)*cone;
        }
        ${q.taa ? `// haze lit by the baked light around it, thicker with distance
        if (uHaze.x>0. && uBsVol>.5){
          float reach=min(dist,uHaze.y), st=max(reach-uHaze.z,0.)/12.; vec3 s=vec3(0.);
          if (st>0.) for(int i=0;i<12;i++){ float t=uHaze.z+(float(i)+j)*st; vec3 w=uCamP+rd*t; vec3 q=bsVolQ(w); vec4 c=bsVolAt(q,0.);
            vec3 l=c.rgb; if (uBsVolZ.y<.2) l+=bsVolAt(q,4.).rgb*c.a*.6;
            s+=l*haze(w*2.3)*exp(-t*uHaze.x); }
          acc+=s*st*uHaze.x*uHaze.w*.318;
        }
        // the helmet lamp's beam, cut by what stands in it
        if (uTorchC.w>0.){
          float reach=min(dist,18.), s=0.;
          for(int i=0;i<14;i++){ float t=(float(i)+j)/14.; t=1.5+t*t*reach; if(t>reach) break;
            vec3 w=uCamP+rd*t, l=w-uTorchP.xyz; float d=length(l); l/=max(d,1e-3);
            float c=smoothstep(uTorchD.w,uTorchD.w+.12,dot(l,uTorchD.xyz)); if(c<=0.) continue;
            float seg=2.*(float(i)+.5)/196.*reach;
            s+=c*lit(w)*seg/(1.5+d*d*.35)*(.4+1.2*textureLod(tNoise,w.xy*.21+w.z*.13+uAir.w*.01,1.).g); }
          acc+=uTorchC.rgb*s*uTorchC.w;
        }` : ''}
        // shafts falling through windows and gaps in the leaves
        for(int i=0;i<${MAX_SHAFTS};i++){
          if (uSC[i].w<=0.) continue;
          vec3 A=uSA[i].xyz, ax=uSB[i].xyz-A; float len=length(ax); vec3 ad=ax/len; float R=uSA[i].w*1.3;
          // closest approach of the two lines bounds the stretch worth marching
          vec3 w0=uCamP-A; float b=dot(rd,ad), dd=dot(rd,w0), e=dot(ad,w0), den=max(1.-b*b,1e-3);
          float tc=(b*e-dd)/den; float half_=min(R/sqrt(den)+.5, len+R);
          float t0=max(tc-half_,0.), t1=min(tc+half_,dist); if (t1<=t0) continue;
          float sum=0.; float st=(t1-t0)/8.;
          for(int k=0;k<8;k++){
            float tt=t0+(float(k)+j)*st; vec3 w=uCamP+rd*tt; float u=dot(w-A,ad)/len;
            if (u<0.||u>1.) continue;
            float r=length(w-A-ad*u*len)/(uSA[i].w*mix(.6,1.3,u));
            float f=sat(1.-r*r); f*=f*smoothstep(0.,.15,u)*(1.-smoothstep(.6,1.,u))*smoothstep(.5,3.,tt);
            if (f>0.) sum+=f*(.4+1.2*textureLod(tNoise,vec2(dot(w,vec3(.7,.2,.6))*.35/uSA[i].w,u*.3-uAir.w*.02),1.).r);
          }
          acc+=uSC[i].rgb*min(sum*st/uSA[i].w,2.)*uSC[i].w*(.7+min(phase(dot(rd,-ad),.5),2.)*.5);
        }
        gl_FragColor=vec4(min(acc,vec3(20.)),1.);
      }`, { ...this.common, ...this.vol, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1) });
    this.rayBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 uv=vUv+vec2(i,j)*uPx*1.25; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.1+1e-3))+.001; s+=texture2D(tSrc,uv).rgb*k; w+=k;
        }
        gl_FragColor=vec4(s/w,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null),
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
      uDof: U(new THREE.Vector3(10, 0, 0)), uShift: U(new THREE.Vector4(0, 0, 0, 0)), uEdge: U(new THREE.Color(0.5, 0.02, 0.01)), // shift: camera feed, warp, blindness, surge
      uMind: U(new THREE.Vector4(0, 0, 0, 0)), // neglect (signed side), glitch, tunnel, drained colour
    };
    const defs = {};
    if (q.taa) defs.PRE = 1;
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof && !q.taa) defs.DOF = 1;
    if (q.taa) {
      this.grade.tMeter = U(null);
      this.ao.fragmentShader = HEAD + gtao(DEPTH, q); Object.assign(this.ao.uniforms, { uFrame: U(0), uRad: U(FRAME.aoRadiusM) });
      this.vol.uFrame = U(0); this.rays.uniforms.uFrame = this.vol.uFrame;
    }
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec3 uDof; uniform vec4 uShift, uMind; uniform vec3 uEdge;
      ${FOG}
      #ifdef PRE
      uniform sampler2D tMeter;
      #endif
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
        if (uShift.y>0.){ // the walls breathe
          float an=uShift.y*.5*sin(uTime*.7)*exp(-r2*3.); float cs=cos(an), sn=sin(an);
          vec2 w=mat2(cs,sn,-sn,cs)*cc*(1.-uShift.y*(.08+.05*sin(uTime*1.3)));
          w+=vec2(sin(w.y*9.+uTime*1.7),cos(w.x*8.+uTime*1.3))*.018*uShift.y; uv=.5+w; }
        if (uMind.y>0.){ // a signal tearing
          float row=floor(uv.y*24.); float fr=floor(uTime*14.); float h=hash12(vec2(row,fr));
          if (h<uMind.y*.5) uv.x+=(hash12(vec2(row*3.,fr))-.5)*.12*uMind.y; }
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
        if (uDof.y>.001 || uDof.z>.001){
          float z=linZ(texture2D(tDepth,uv).x);
          // a lens focused on the subject; in play only the far distance softens
          float coc=max(sat(abs(z-uDof.x)/uDof.x-.25)*uDof.y, smoothstep(uDof.x*4.,uDof.x*16.+20.,z)*uDof.z);
          coc=max(coc, sat((uDof.x*.45-z)/uDof.x)*uDof.z*2.);
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            const int N=${q.dof > 1 ? 16 : 8};
            for(int i=0;i<N;i++){ float t=(float(i)+.5)/float(N); float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?sat(abs(z2-uDof.x)/uDof.x):1.;
              vec3 s=min(texture2D(tSrc,uv+o).rgb,20.); w*=1.+min(luma(s),4.)*.25; // bright points open into discs
              acc+=s*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        float split=uShift.y*.012+uShift.w*.01+uMind.y*.015;
        if (split>.0005){ vec2 o=(cc*2.+vec2(.3,0.))*split; c.r=mix(c.r,texture2D(tSrc,uv+o).r,.85); c.b=mix(c.b,texture2D(tSrc,uv-o).b,.85); }
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifndef PRE
        ${AIR}
        #endif
        if (uShift.w>0.){ float l=luma(c); c=mix(c, vec3(l)*vec3(1.8,.45,.4)+c*.3, uShift.w*.6)+vec3(.5,.06,.05)*uShift.w*.25*smoothstep(.05,.5,r2); }
        #ifdef BLOOM
        c+=texture2D(tBloom,uv).rgb*uBloom;
        #ifdef FLARE
        if (uFx2.z>0.){ vec3 s=vec3(0.);
          for(int i=-6;i<=6;i++){ float f=float(i); s+=max(texture2D(tStreak,uv+vec2(f*.018,0)).rgb-1.5,0.)*exp(-abs(f)*.35); }
          c+=luma(s)*vec3(.45,.65,1.)*uFx2.z*.08; }
        #endif
        #endif
        #if defined(RAYS) && !defined(PRE)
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
        #ifdef PRE
        c*=texture2D(tMeter,vec2(.5)).r;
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
        if (uShift.x>0.){ // seen through a drone's camera
          float l=luma(c); vec3 f=vec3(.55,.9,1.)*l*1.3+c*.25;
          f*=.82+.18*sin(gl_FragCoord.y*1.6); f+=(hash12(gl_FragCoord.xy+fract(uTime*7.)*97.)-.5)*.06;
          f+=.03*smoothstep(.9,1.,fract(vUv.y*.8-uTime*.3));
          c=mix(c,f,uShift.x); }
        if (uMind.w>0.) c=mix(c,vec3(luma(c))*vec3(1.05,.95,.9),uMind.w);
        if (uMind.x!=0.){ // half the world simply stops mattering
          float s=cc.x*sign(uMind.x)+(hash12(floor(vUv*90.))-.5)*.03;
          float k=smoothstep(-.02,.3,s)*abs(uMind.x); c=mix(c,vec3(luma(c))*.12,k); }
        if (uMind.z>0.) c*=1.-uMind.z*smoothstep(.02,.3,r2);
        if (uShift.z>0.) c*=1.-uShift.z*.998;
        c=toSRGB(c);
        c=sat3((c-.5)*uLook.y+.5);
        c=uLift+c*(1.-uLift);
        float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uLook.w;
        c+=gr*(1.-abs(luma(c)*2.-1.)*.6);
        c*=1.-uFx.w;
        gl_FragColor=vec4(c,luma(c));
      }`, this.grade, { defines: defs });

    if (q.taa) {
      this.pre = pass(DEPTH + `
      uniform sampler2D tSrc, tAO, tRays; uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP;
      ${FOG}
      void main(){ vec2 uv=vUv; vec3 c=texture2D(tSrc,uv).rgb; if (!(c.r>=0. && c.g>=0. && c.b>=0.)) c=vec3(0.); c=min(c,400.);
        ${AIR}
        #ifdef RAYS
        c+=texture2D(tRays,uv).rgb;
        #endif
        gl_FragColor=vec4(c,1.); }`, { ...this.grade, tSrc: U(this.scene.texture) }, { defines: { ...defs } });
      this.preRT = new THREE.WebGLRenderTarget(4, 4, hdr);
      this.temporal = new Temporal(this); this.dof = q.dof ? new Lens(this, DEPTH) : null; this.meter = new Meter(this);
      // contrast-adaptive sharpening restores what accumulation softened
      this.cas = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp;
      void main(){
        vec3 c=texture2D(tSrc,vUv).rgb, n=texture2D(tSrc,vUv+vec2(0,uPx.y)).rgb, s=texture2D(tSrc,vUv-vec2(0,uPx.y)).rgb, e=texture2D(tSrc,vUv+vec2(uPx.x,0)).rgb, w=texture2D(tSrc,vUv-vec2(uPx.x,0)).rgb;
        vec3 mn=min(c,min(min(n,s),min(e,w))), mx=max(c,max(max(n,s),max(e,w)));
        vec3 amp=sqrt(sat3(min(mn,1.-mx)/max(mx,1e-3))); vec3 k=-amp*mix(.0,.2,uSharp);
        gl_FragColor=vec4(sat3((c+(n+s+e+w)*k)/(1.+4.*k)),1.); }`, { tSrc: U(this.ldr.texture), uPx: U(new THREE.Vector2()), uSharp: U(FRAME.sharpen) });
    }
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
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    if (this.rayRT) { const k = this.q.rays > 1 ? 3 : 4; for (const t of [this.rayRT, this.rayRT2]) t.setSize(Math.max(2, (w / k) | 0), Math.max(2, (h / k) | 0)); }
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
    if (this.temporal) { this.temporal.setSize(w, h); this.preRT.setSize(w, h); this.dof?.setSize(w, h); this.cas.uniforms.uPx.value.set(1 / w, 1 / h); }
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
    if (this.temporal) { const f = this.temporal.n % 16; this.ao.uniforms.uFrame.value = f; this.vol.uFrame.value = f; }
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    let from = this.scene;
    if (this.temporal) {
    if (this.rayRT) {
      const u = this.rays.uniforms; u.tSrc.value = this.scene.texture; u.uAsp.value = this.w / this.h;
      u.uSun.value.set(g.uSun.value.x, g.uSun.value.y, g.uSun.value.z * g.uSun.value.w);
      if (u.uSun.value.z > 0.001 || this.volOn) {
        this.draw(this.rays, this.rayRT);
        const b = this.rayBlur.uniforms; b.tSrc.value = this.rayRT.texture; b.uPx.value.set(1 / this.rayRT.width, 1 / this.rayRT.height); this.draw(this.rayBlur, this.rayRT2);
      } else { r.setRenderTarget(this.rayRT2); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT2.texture;
    }
      this.draw(this.pre, this.preRT);
      from = this.temporal.resolve(this.preRT, this.dt ?? 1 / 60);
      g.tMeter.value = this.meter.render(from, this.dt ?? 1 / 60, this.temporal.n <= 1 || (this.dt === 0 && this.temporal.n < 4));
      if (this.dof) from = this.dof.render(from);
      g.tSrc.value = from.texture;
    }
    if (this.mips.length) {
      let src = from;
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
    if (!this.temporal) {
    if (this.rayRT) {
      const u = this.rays.uniforms; u.tSrc.value = this.scene.texture; u.uAsp.value = this.w / this.h;
      u.uSun.value.set(g.uSun.value.x, g.uSun.value.y, g.uSun.value.z * g.uSun.value.w);
      if (u.uSun.value.z > 0.001 || this.volOn) {
        this.draw(this.rays, this.rayRT);
        const b = this.rayBlur.uniforms; b.tSrc.value = this.rayRT.texture; b.uPx.value.set(1 / this.rayRT.width, 1 / this.rayRT.height); this.draw(this.rayBlur, this.rayRT2);
      } else { r.setRenderTarget(this.rayRT2); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT2.texture;
    }
    }
    if (this.temporal) { this.draw(this.comp, this.ldr); this.draw(this.cas, null); return; }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), this.rayRT, this.rayRT2]) t?.dispose();
    this.temporal?.dispose(); this.dof?.dispose(); this.meter?.dispose(); this.preRT?.dispose(); this.pre?.dispose(); this.cas?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.rays, this.rayBlur, this.comp, this.fxaa]) m.dispose();
  }
}
