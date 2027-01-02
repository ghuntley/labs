// HDR post chain (adapted from X-Wing Squadron and Hyperion): depth fog, occlusion, contact shadows, bounced light,
// subtle bloom, volumetric light, depth of field and ACES tone mapping.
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
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan; uniform vec2 uOff;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vpos(vec2 uv){ float z=linZ(texture2D(tDepth,uv).x); return vec3((uv*2.-1.+uOff)*uTan*z, -z); }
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
    const full = q.ao > 1, lite = q.ao === 1;
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, { ...hdr, type: THREE.UnsignedByteType }), new THREE.WebGLRenderTarget(4, 4, { ...hdr, type: THREE.UnsignedByteType })] : null;
    this.giRT = full ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.ldr = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });

    const U = v => ({ value: v });
    this.common = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2(1, 1000)), uTan: U(new THREE.Vector2(1, 1)), uOff: U(new THREE.Vector2()) };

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

    const NA = lite ? 6 : 10, NC = lite ? 6 : 12;
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform vec4 uSunL;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.05,.35,8.);
        vec2 sr=rad/(z*uTan)*.5;
        float rot=ign(gl_FragCoord.xy)*6.283; float occ=0.;
        for(int i=0;i<${NA};i++){
          float t=(float(i)+.5)/${NA}.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        // contact shadow: a short march toward the sun through the depth buffer
        float cs=1.;
        if(uSunL.w>0. && z<60. && dot(n,uSunL.xyz)>.05){
          float len=clamp(z*.04,.25,1.5), j=ign(gl_FragCoord.xy+7.);
          vec3 o=p+n*(.02+z*.004);
          for(int i=0;i<${NC};i++){
            float t=(float(i)+j)/${NC}.;
            vec3 s=o+uSunL.xyz*len*t;
            vec2 suv=(s.xy/(-s.z*uTan)-uOff)*.5+.5;
            if(suv.x<0.||suv.y<0.||suv.x>1.||suv.y>1.) break;
            float dz=-s.z-linZ(texture2D(tDepth,suv).x);
            if(dz>.01+z*.002 && dz<.35+z*.02){ cs=mix(.35,1.,t*t); break; }
          }
          cs=mix(cs,1.,smoothstep(35.,60.,z));
        }
        gl_FragColor=vec4(mix(sat(1.-occ/${NA}.*2.4),1.,smoothstep(60.,160.,z)),cs,1.,1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uSunL: U(new THREE.Vector4()) });
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec2 s=vec2(0.); float w=0.;
        for(int i=-${lite ? 1 : 2};i<=${lite ? 1 : 2};i++)for(int j=-${lite ? 1 : 2};j<=${lite ? 1 : 2};j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv).rg*k; w+=k;
        }
        gl_FragColor=vec4(s/max(w,1e-4),1.,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    // one bounce of light gathered from nearby surfaces on screen
    this.gi = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        if (texture2D(tDepth,vUv).x>=.99999){ gl_FragColor=vec4(0.); return; }
        vec3 p=vpos(vUv); float z=-p.z;
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        float rad=clamp(z*.25,1.5,12.); vec2 sr=rad/(z*uTan)*.5;
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.; float a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(uv)-p; float l=length(s)+1e-3;
          acc+=min(texture2D(tSrc,uv).rgb,4.)*max(dot(n,s/l),0.)*(1.-smoothstep(rad*.3,rad*1.5,l));
        }
        gl_FragColor=vec4(acc/12.,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    const NV = q.vol || 8, NS = Math.max(6, Math.round(NV * 0.6));
    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc, tShadow; uniform vec3 uSun; uniform float uAsp;
      uniform mat4 uCamW, uShadowM; uniform vec3 uCamP, uSunD, uSunC; uniform vec4 uVol; uniform float uTime;
      uniform int uShafts; uniform mat4 uShM[8]; uniform vec3 uShC[8]; uniform vec4 uShP[8]; uniform vec3 uShD[8];
      #include <packing>
      void main(){
        vec3 vol=vec3(0.);
        if(uShafts>0){
          // shafts of daylight and lamplight hanging in the dust of a room
          vec3 vp=vpos(vUv); float far=length(vp); vec3 rd=normalize(mat3(uCamW)*vp);
          float j=ign(gl_FragCoord.xy);
          for(int s=0;s<8;s++){
            if(s>=uShafts) break;
            vec4 P=uShP[s]; vec3 ro=(uShM[s]*vec4(uCamP,1.)).xyz, rl=mat3(uShM[s])*rd;
            float G=1.+P.x; vec3 iv=1./(rl+vec3(equal(rl,vec3(0.)))*1e-6);
            vec3 t0=(vec3(-G,-G,0.)-ro)*iv, t1=(vec3(G,G,1.)-ro)*iv, tn=min(t0,t1), tf=max(t0,t1);
            float a=max(max(tn.x,tn.y),max(tn.z,0.)), b=min(min(min(tf.x,tf.y),tf.z),far);
            if(b<=a) continue;
            float dt=(b-a)/${NS}., acc=0.;
            for(int i=0;i<${NS};i++){
              float t=a+(float(i)+j)*dt; vec3 q=ro+rl*t; vec2 p=q.xy/(1.+P.x*q.z);
              float e=P.y>.5?length(p):max(abs(p.x),abs(p.y));
              float k=1.-smoothstep(P.y>.5?.2:.75,1.,e);
              if(P.z>0.){ vec2 f=abs(fract((p*.5+.5)*P.zw)-.5); k*=1.-.75*smoothstep(.38,.47,max(f.x,f.y))*step(e,.9); }
              vec3 w=uCamP+rd*t;
              float dust=.75+.25*sin(w.x*2.3+uTime*.3+sin(w.y*1.7))*sin(w.z*2.9-uTime*.2+w.y*2.1);
              float streak=.7+.3*sin(p.x*9.+sin(p.y*5.+float(s))*2.)*sin(p.y*7.+p.x*3.);
              acc+=k*dust*streak*pow(1.-clamp(q.z,0.,1.),1.3)*smoothstep(0.,.06,q.z)*smoothstep(.2,1.2,t);
            }
            float ph=.7+1.3*pow(max(dot(rd,-uShD[s]),0.),3.);
            vol+=uShC[s]*acc*dt*ph;
            // where the daylight lands
            if(P.y<.5){ vec3 q=ro+rl*far; if(q.z>0.&&q.z<1.){ vec2 p=q.xy/(1.+P.x*q.z); float e=max(abs(p.x),abs(p.y));
              float k=1.-smoothstep(.8,1.,e); if(P.z>0.){ vec2 f=abs(fract((p*.5+.5)*P.zw)-.5); k*=1.-.8*smoothstep(.42,.47,max(f.x,f.y))*step(e,.9); }
              vol+=uShC[s]*k*(1.-q.z*.6)*texture2D(tSrc,vUv).rgb*1.6; } }
          }
        }
        if(uVol.x>0.){
          // light scattered in the air, shadowed by the sun's own shadow map
          float d=texture2D(tDepth,vUv).x; float z=linZ(d);
          vec3 vp=vec3((vUv*2.-1.+uOff)*uTan*z,-z); vec3 rd=normalize(mat3(uCamW)*vp);
          float len=min(length(vp),uVol.z);
          float j=ign(gl_FragCoord.xy), acc=0.;
          for(int i=0;i<${NV};i++){
            float t=(float(i)+j)/${NV}.; t*=t;
            vec3 w=uCamP+rd*len*t;
            vec4 sc=uShadowM*vec4(w,1.);
            float vis=1.;
            if(sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.&&sc.z<1.) vis=step(sc.z-.001,unpackRGBAToDepth(texture2D(tShadow,sc.xy)));
            float dens=exp(-max(w.y-uVol.w,0.)*.06)*(.7+.3*sin(w.x*.21+uTime*.3)*sin(w.z*.17-uTime*.2));
            acc+=vis*dens*(2.*sqrt(t)+.05);
          }
          float g=uVol.y, cs=dot(rd,uSunD);
          float ph=(1.-g*g)/pow(1.+g*g-2.*g*cs,1.5)*.08;
          vol=uSunC*acc/${NV}.*min(len/uVol.z,1.)*(ph+.04)*uVol.x;
        }
        if(uSun.z<=.001){ gl_FragColor=vec4(vol,1.); return; }
        vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy);
        vec3 acc=vec3(0.); float w=1.;
        for(int i=0;i<28;i++){
          float sky=step(.99999,texture2D(tDepth,uv).x);
          vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
          float fall=exp(-dot(dd,dd)*18.);
          acc+=min(texture2D(tSrc,uv).rgb,6.)*sky*fall*w; w*=.95; uv+=dl;
        }
        gl_FragColor=vec4(acc/28.*uSun.z+vol,1.);
      }`, { ...this.common, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1), tShadow: U(null), uCamW: U(new THREE.Matrix4()), uShadowM: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3()), uSunC: U(new THREE.Color()), uVol: U(new THREE.Vector4()), uTime: U(0),
      uShafts: U(0), uShM: U(Array.from({ length: 8 }, () => new THREE.Matrix4())), uShC: U(Array.from({ length: 8 }, () => new THREE.Color())), uShP: U(Array.from({ length: 8 }, () => new THREE.Vector4())), uShD: U(Array.from({ length: 8 }, () => new THREE.Vector3())) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tGI: U(null), uGI: U(0), uSunL: U(new THREE.Vector4()), uVol: U(new THREE.Vector4()),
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
      uDof: U(new THREE.Vector4(10, 0, 0.25, 1)), uShift: U(0), uCold: U(new THREE.Vector4()), uFadeCol: U(new THREE.Color(0, 0, 0)),
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (full) defs.GI = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = 1;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI; uniform float uGI;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec4 uDof; uniform float uShift; uniform vec4 uCold; uniform vec3 uFadeCol;
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+1.),f.x),f.y); }
      vec3 fogged(vec3 c, vec2 uv){
        if (uFog.a<=0.) return c;
        float d=texture2D(tDepth,uv).x;
        float z=linZ(d); vec3 vp=vec3((uv*2.-1.+uOff)*uTan*z,-z);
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
      // circle of confusion: z is the sharp band around the focus, w scales blur in front of it
      float cocAt(float z){ float d=(z-uDof.x)/uDof.x; return sat(abs(d)-uDof.z)*(d<0.?uDof.w:1.); }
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
          float coc=cocAt(z)*uDof.y;
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<${q.dof > 1 ? 14 : 8};i++){ float t=(float(i)+.5)/${q.dof > 1 ? 14 : 8}.; float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?sat((abs(z2-uDof.x)/uDof.x-uDof.z+.25))*(z2<uDof.x?uDof.w:1.):1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec2 ao=texture2D(tAO,uv).rg;
        #ifdef GI
        { vec2 o=uPx*6.; vec3 gi=(texture2D(tGI,uv+o).rgb+texture2D(tGI,uv-o).rgb+texture2D(tGI,uv+vec2(o.x,-o.y)).rgb+texture2D(tGI,uv+vec2(-o.x,o.y)).rgb)*.25;
          vec3 alb=c/max(luma(c),.02); c+=gi*mix(vec3(1.),min(alb,1.6),.35)*uGI*.2*ao.r*sat(luma(c)*8.+.1); }
        #endif
        c*=mix(ao.r,1.,sat(luma(c)*.5-0.5)*.8+.25)*mix(1.,ao.g,.6);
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
        { vec2 o=uPx*3.; c+=(texture2D(tRays,uv+o).rgb+texture2D(tRays,uv-o).rgb+texture2D(tRays,uv+vec2(o.x,-o.y)).rgb+texture2D(tRays,uv+vec2(-o.x,o.y)).rgb)*.25; }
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
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    this.giRT?.setSize(w >> 2, h >> 2);
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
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
    // the picture slides aside for panels
    this.common.uOff.value.set(cam.projectionMatrix.elements[8], cam.projectionMatrix.elements[9]);
    if (this.aoRT) {
      this.ao.uniforms.uSunL.value.copy(g.uSunL.value);
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      if (this.giRT) { this.gi.uniforms.tSrc.value = this.scene.texture; this.draw(this.gi, this.giRT); g.tGI.value = this.giRT.texture; }
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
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
      const sh = this.shadow;
      u.uVol.value.set(0, 0, 1, 0);
      if (sh && g.uVol.value.x > 0) {
        u.tShadow.value = sh.map.texture; u.uShadowM.value = sh.matrix; u.uCamW.value.copy(g.uCamW.value); u.uCamP.value.copy(g.uCamP.value); u.uSunD.value.copy(g.uSunD.value);
        u.uSunC.value.copy(g.uSunCol.value); u.uTime.value = g.uTime.value;
        u.uVol.value.set(g.uVol.value.x, g.uVol.value.y, sh.camera.right * 1.6, Math.min(g.uVol.value.w, g.uCamP.value.y));
      }
      const shafts = this.shafts || [];
      u.uShafts.value = shafts.length;
      if (shafts.length) {
        u.uCamW.value.copy(g.uCamW.value); u.uCamP.value.copy(g.uCamP.value); u.uTime.value = g.uTime.value;
        shafts.forEach((s, i) => { u.uShM.value[i] = s.inv; u.uShC.value[i] = s.color; u.uShP.value[i] = s.p; u.uShD.value[i] = s.dir; });
      }
      if (u.uSun.value.z > 0.001 || u.uVol.value.x > 0 || shafts.length) this.draw(this.rays, this.rayRT);
      else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), this.rayRT, this.giRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.rays, this.comp, this.fxaa]) m.dispose();
  }
}
