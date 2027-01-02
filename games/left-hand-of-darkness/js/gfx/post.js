// HDR post chain (adapted from X-Wing Squadron and Hyperion): height fog, occlusion, contact shadows, bounced light,
// bloom, volumetric light, depth of field,
// frost at the edges, the white weather and a filmic grade.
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
    this.rayRT = q.rays || q.vol || q.haze ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.volRT = this.rayRT && new THREE.WebGLRenderTarget(4, 4, hdr);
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

    const aoN = q.ao > 1 ? 10 : 6, csN = q.contact || 0;
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform vec4 uL; // toward the light in view space, contact strength
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.05,.35,8.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy), rot=j*6.283; float occ=0.;
        for(int i=0;i<${aoN};i++){
          float t=(float(i)+.5)/${aoN}.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float cs=1.;
        ${csN ? `// contact shadow: a short march toward the light catches what the shadow map is too coarse to hold
        if (uL.w>0. && z<40. && dot(n,uL.xyz)>0.){
          float len=clamp(z*.06,.25,1.2), th=.08+z*.012; vec3 o=p+n*(.01+z*.002);
          for(int i=0;i<${csN};i++){
            float t=(float(i)+j)/${csN}.; vec3 s=o+uL.xyz*len*t;
            if (s.z>-.1) break;
            vec2 uv=s.xy/(-s.z*uTan)*.5+.5;
            float dz=-s.z-linZ(texture2D(tDepth,uv).x);
            if (dz>.004+z*.001 && dz<th){ cs=1.-uL.w*(1.-t*.7)*(1.-smoothstep(25.,40.,z)); break; }
          }
        }` : ''}
        gl_FragColor=vec4(mix(sat(1.-occ/${aoN}.*2.4),1.,smoothstep(60.,160.,z)),cs,1.,1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uL: U(new THREE.Vector4()) });
    const bk = q.ao > 1 ? 2 : 1;
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec2 s=vec2(0.),w=vec2(0.);
        for(int i=-${bk};i<=${bk};i++)for(int j=-${bk};j<=${bk};j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); vec2 kk=vec2(k, k*(abs(i)+abs(j)<2?1.:.15)); s+=texture2D(tSrc,uv).rg*kk; w+=kk;
        }
        gl_FragColor=vec4(s/max(w,1e-4),1.,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // One bounce of light gathered from nearby surfaces on screen.
    this.giRT = q.gi ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.gi = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.); return; }
        vec3 p=vpos(vUv); float z=-p.z;
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 n=normalize(cross(abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl, abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd)+vec3(0.,0.,1e-5));
        float rad=clamp(z*.25,1.5,12.); vec2 sr=min(rad/(z*uTan)*.5,vec2(.3));
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.; float a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(uv)-p; float l=length(s);
          float w=max(dot(n,s)/max(l,1e-3),0.)*(1.-smoothstep(rad*.5,rad*1.6,l));
          acc+=min(texture2D(tSrc,uv).rgb,4.)*w;
        }
        gl_FragColor=vec4(clamp(acc/12.,0.,4.),1.);
      }`, { ...this.common, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()) });
    this.soft = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){
          vec2 uv=vUv+(vec2(i,j)-.5)*uPx*1.5; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.08+1e-3))+1e-3; s+=texture2D(tSrc,uv).rgb*k; w+=k;
        }
        gl_FragColor=vec4(s/w,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // Light scattered in the air: marched through the sun's shadow map, and summed exactly around each lamp.
    const vN = q.vol || 0, lN = Math.min(6, q.lights || 2), bN = q.tier > 1 ? 4 : 2, bS = q.tier > 2 ? 8 : q.tier > 1 ? 5 : 3;
    this.vol = pass(DEPTH + `
      uniform sampler2D tSrc, tShadow, tNoise; uniform vec3 uSun; uniform float uAsp, uTime;
      uniform mat4 uCamW, uShM; uniform vec3 uCamP, uSunD; uniform vec4 uVolC, uVolP; // colour and density; reach, falloff, floor, anisotropy
      uniform vec4 uLP[${lN}]; uniform vec3 uLC[${lN}]; uniform mat4 uBM[${bN}]; uniform vec4 uBC[${bN}];
      float shade(vec3 w){ vec4 c=uShM*vec4(w,1.); c.xyz/=c.w;
        if (c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
        float d=dot(texture2D(tShadow,c.xy),vec4(vec3(255./256.)/vec3(1.,256.,65536.),1./16777216.));
        return step(c.z-.001,d); }
      void main(){
        float j=ign(gl_FragCoord.xy); vec3 acc=vec3(0.);
        ${q.rays ? `if (uSun.z>.001){
          vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*j; vec3 r=vec3(0.); float w=1.;
          for(int i=0;i<28;i++){
            float sky=step(.99999,texture2D(tDepth,uv).x);
            vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
            r+=min(texture2D(tSrc,uv).rgb,6.)*sky*exp(-dot(dd,dd)*18.)*w; w*=.95; uv+=dl;
          }
          acc+=r/28.*uSun.z; }` : ''}
        vec3 vp=vpos(vUv); float dist=length(vp); vec3 rv=vp/dist;
        ${vN ? `if (uVolC.a>0.){
          vec3 rd=mat3(uCamW)*rv; float far=min(dist,uVolP.x), st=far/${vN}.;
          float g=uVolP.w, mu=dot(rd,uSunD); float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.25+.25;
          float sum=0.;
          for(int i=0;i<${vN};i++){
            vec3 w=uCamP+rd*((float(i)+j)*st);
            float den=exp(-max(w.y-uVolP.z,0.)*uVolP.y);
            den*=.55+.9*textureLod(tNoise,w.xz*.02+w.y*.013+uTime*.004,0.).r;
            sum+=shade(w)*den;
          }
          acc+=uVolC.rgb*min(sum*st*uVolC.a,.25)*min(ph,2.5);
        }` : ''}
        for(int i=0;i<${lN};i++){
          if (uLP[i].w<=0.) continue;
          vec3 L=uLP[i].xyz; float b=dot(L,rv); float h=sqrt(max(dot(L,L)-b*b,.25));
          float R=uLP[i].w; if (h>R) continue;
          float I=(atan((dist-b)/h)-atan(-b/h))/h;
          float k=1.-h/R; acc+=uLC[i]*min(I,4.)*k*k;
        }
        // daylight through windows: how far the line of sight runs inside each sheared box
        for(int i=0;i<${bN};i++){
          if (uBC[i].a<=0.) break;
          vec3 rd=mat3(uCamW)*rv; vec3 ro=(uBM[i]*vec4(uCamP,1.)).xyz, d=(uBM[i]*vec4(rd,0.)).xyz;
          d=mix(d,vec3(1e-5),vec3(lessThan(abs(d),vec3(1e-5))));
          vec3 t0=(vec3(-1.,-1.,0.)-ro)/d, t1=(vec3(1.)-ro)/d, lo=min(t0,t1), hi=max(t0,t1);
          float a=max(max(lo.x,lo.y),max(lo.z,0.)), b=min(min(hi.x,hi.y),min(hi.z,dist));
          if (b<=a) continue;
          float sum=0., st=(b-a)/${bS}.;
          for(int k=0;k<${bS};k++){ float t=a+(float(k)+j)*st; vec3 q=ro+d*t, w=uCamP+rd*t;
            vec2 e=1.-smoothstep(vec2(.55),vec2(1.),abs(q.xy));
            float bars=.7+.3*smoothstep(.03,.2,abs(q.x));
            float dust=.55+.9*textureLod(tNoise,w.xy*.3+w.z*.23+vec2(uTime*.012,-uTime*.007),0.).r;
            sum+=e.x*e.y*bars*dust*(1.-q.z)*1.3*smoothstep(0.,.05,q.z)*smoothstep(.3,1.8,t); }
          acc+=uBC[i].rgb*min(sum*st,1.6);
        }
        acc=clamp(acc,0.,20.);
        gl_FragColor=vec4(acc,1.);
      }`, { ...this.common, tSrc: U(this.scene.texture), tShadow: U(null), tNoise: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1), uTime: U(0),
      uCamW: U(new THREE.Matrix4()), uShM: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)), uVolC: U(new THREE.Vector4()), uVolP: U(new THREE.Vector4(60, 0.08, 0, 0.6)),
      uLP: U(Array.from({ length: lN }, () => new THREE.Vector4())), uLC: U(Array.from({ length: lN }, () => new THREE.Color(0, 0, 0))),
      uBM: U(Array.from({ length: bN }, () => new THREE.Matrix4())), uBC: U(Array.from({ length: bN }, () => new THREE.Vector4())) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tGI: U(null), uGI: U(0.5),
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
      uDof: U(new THREE.Vector2(10, 0)), uShift: U(0), uCold: U(new THREE.Vector4()), uFadeCol: U(new THREE.Color(0, 0, 0)),
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (this.rayRT) defs.RAYS = 1; if (q.gi) defs.GI = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = q.dof;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI; uniform float uGI;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec2 uDof; uniform float uShift; uniform vec4 uCold; uniform vec3 uFadeCol;
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+1.),f.x),f.y); }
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
        if (sky) amt*=mix(smoothstep(.45,-.02,rd.y),1.,uCold.w);
        float sd=max(dot(rd,uSunD),0.);
        vec3 fc=uFog.rgb+uFogSun.rgb*(pow(sd,6.)*.6+pow(sd,32.)*.8);
        return mix(c,fc,amt);
      }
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
          float k=bl*smoothstep(.02,.3,r2)*smoothstep(12.,40.,z);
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
        vec2 ao=texture2D(tAO,uv).rg; vec3 lit=c; c*=mix(ao.r,1.,sat(luma(c)*.5-0.5)*.8+.25)*ao.g;
        #ifdef GI
        c+=texture2D(tGI,uv).rgb*uGI*clamp(sqrt(max(lit,0.))*.8,.05,.8)*ao.r;
        #endif
        #endif
        c=fogged(c,uv);
        if (uShift>0.){ float l=luma(c); c=mix(c, vec3(l)*vec3(.75,.95,1.3)+vec3(.0,.01,.03), uShift*.7); }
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
        // vignette
        float vg=smoothstep(.85,.15,length(cc*vec2(1.,.85))*1.1);
        c*=mix(1.,vg,uLook.z);
        // damage pulse at the edges
        c=mix(c,vec3(.4,.03,.02),sat(uFx.y*smoothstep(.08,.5,r2)));
        float cold=uCold.x+uCold.y;
        if (cold>.001){ vec2 q=cc*vec2(uAsp,1.); float n=vn(q*9.)*.5+vn(q*23.)*.3+vn(q*61.)*.2;
          float e=smoothstep(.12,.42,r2*1.3+(n-.5)*.25-(1.-cold)*.2)*sat(cold*1.5);
          c=mix(c,vec3(.62,.74,.9)*(.6+.5*n)*(.25+luma(c)),e*.75); }
        c=toSRGB(c);
        c=sat3((c-.5)*uLook.y+.5);
        c=uLift+c*(1.-uLift);
        float gr=(hash12(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uLook.w;
        c+=gr*(1.-abs(luma(c)*2.-1.)*.6);
        c=mix(c,uFadeCol,uFx.w);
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
    const ad = this.q.ao > 1 ? 1 : 2;
    if (this.aoRT) for (const t of this.aoRT) t.setSize(Math.max(2, w >> ad), Math.max(2, h >> ad));
    if (this.giRT) for (const t of this.giRT) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    if (this.rayRT) for (const t of [this.rayRT, this.volRT]) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  soften(a, b) { const u = this.soft.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(1 / a.width, 1 / a.height); this.draw(this.soft, b); return b.texture; }

  render(cam) {
    const r = this.r, g = this.grade;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(1 / this.aoRT[0].width, 1 / this.aoRT[0].height); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    if (this.giRT) { this.gi.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.gi, this.giRT[0]); g.tGI.value = this.soften(this.giRT[0], this.giRT[1]); }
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
      const u = this.vol.uniforms; u.uAsp.value = this.w / this.h; u.uTime.value = g.uTime.value;
      u.uSun.value.set(g.uSun.value.x, g.uSun.value.y, this.q.rays ? g.uSun.value.z * g.uSun.value.w : 0);
      u.uCamW.value.copy(g.uCamW.value); u.uCamP.value.copy(g.uCamP.value);
      if (u.uSun.value.z > 0.001 || u.uVolC.value.w > 0 || u.uLP.value[0].w > 0 || u.uBC.value[0].w > 0) { this.draw(this.vol, this.rayRT); g.tRays.value = this.soften(this.rayRT, this.volRT); }
      else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); g.tRays.value = this.rayRT.texture; }
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.giRT || []), this.rayRT, this.volRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.soft, this.vol, this.comp, this.fxaa]) m.dispose();
  }
}
