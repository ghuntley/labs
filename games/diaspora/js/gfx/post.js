// HDR post chain (adapted from X-Wing Squadron, Hyperion and The Left Hand of Darkness): height fog, occlusion,
// contact shadows, one bounce of indirect light, shadowed volumetric light, bloom, light shafts, depth of field, the ripple of a step through a hidden dimension and a filmic grade.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { noiseTexture } from './materials.js';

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
vec2 vuv(vec3 p){ return p.xy/(-p.z*uTan)*.5+.5; }
vec3 vnormal(vec2 uv, vec3 p, vec2 px){
  vec3 pr=vpos(uv+vec2(px.x,0)), pl=vpos(uv-vec2(px.x,0)), pu=vpos(uv+vec2(0,px.y)), pd=vpos(uv-vec2(0,px.y));
  vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
  return normalize(cross(dx,dy));
}
`;
export const VOL_LIGHTS = 4;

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
    this.giRT = q.gi ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.volRT = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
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

    const aoN = q.ao > 1 ? 10 : 6, csN = q.ao > 1 ? 10 : 6;
    this.ao = pass(DEPTH + `
      #define AON ${aoN}
      #define CSN ${csN}
      uniform vec2 uPx; uniform vec4 uL; // toward the sun in view space, contact shadow strength
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv);
        vec3 n=vnormal(vUv,p,uPx);
        float z=-p.z; float rad=clamp(z*.05,.35,8.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy); float rot=j*6.283; float occ=0.;
        for(int i=0;i<AON;i++){
          float t=(float(i)+.5)/float(AON); float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float ao=mix(sat(1.-occ/float(AON)*2.4),1.,smoothstep(60.,160.,z));
        // contact shadow: a short march toward the sun catches what the shadow map is too coarse to hold
        float cs=1.;
        float nl=dot(n,uL.xyz);
        if (uL.w>0. && nl>.05 && z<60.){
          float len=clamp(z*.06,.25,1.6); vec3 o=p+n*(.01+z*.004);
          for(int i=0;i<CSN;i++){
            float t=(float(i)+j)/float(CSN);
            vec3 s=o+uL.xyz*len*(t*t*.7+t*.3+.03);
            if (s.z>-.05) break;
            vec2 su=vuv(s);
            float dz=linZ(texture2D(tDepth,su).x)+s.z;
            if (dz>.012+z*.004 && dz<len*.6){ cs=0.; break; }
          }
          cs=mix(1.,cs,uL.w*smoothstep(.05,.25,nl)*(1.-smoothstep(30.,60.,z)));
        }
        gl_FragColor=vec4(ao,cs,1.,1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uL: U(new THREE.Vector4(0, 1, 0, 0)) });
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec2 s=vec2(0.),w=vec2(0.);
        for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3));
          vec2 kk=vec2(k, max(i*i,j*j)>1?0.:k); // contact shadows stay tighter
          s+=texture2D(tSrc,uv).rg*kk; w+=kk;
        }
        gl_FragColor=vec4(s/max(w,1e-4),1.,1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // One bounce of light gathered from nearby surfaces on screen.
    this.gi = pass(DEPTH + `
      #define GIN ${q.gi || 8}
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uGain;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv); vec3 n=vnormal(vUv,p,uPx);
        float z=-p.z; float rad=clamp(z*.35,1.5,30.);
        vec2 sr=min(rad/(z*uTan)*.5, vec2(.3));
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<GIN;i++){
          float t=(float(i)+.5)/float(GIN); float a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*sr*(.15+.85*t);
          float sd=texture2D(tDepth,uv).x; if (sd>=.99999) continue;
          float sz=linZ(sd); vec3 s=vec3((uv*2.-1.)*uTan*sz,-sz)-p; float l=length(s);
          float w=sat(dot(n,s)/max(l,1e-3))*(1.-smoothstep(rad*.6,rad*2.,l));
          vec3 c=texture2D(tSrc,uv).rgb;
          acc+=min(max(c,0.),vec3(6.))*w;
        }
        gl_FragColor=vec4(acc/float(GIN)*uGain*(1.-smoothstep(80.,200.,z)),1.);
      }`, { ...this.common, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()), uGain: U(1) });

    // Light scattered in the air: sunlight marched through the shadow map, and the glow around lamps.
    this.vol = pass(DEPTH + THREE.ShaderChunk.packing + `
      #define VN ${q.vol || 8}
      uniform sampler2D tShadow, tNoise; uniform mat4 uShadowM, uCamW; uniform vec3 uCamP, uSunW, uVolC; uniform vec4 uVol; uniform float uTime;
      uniform vec4 uLP[${VOL_LIGHTS}]; uniform vec3 uLC[${VOL_LIGHTS}];
      float lit(vec3 w){
        vec4 s=uShadowM*vec4(w,1.); s.xyz/=s.w;
        if (s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
        return step(s.z-.002, unpackRGBAToDepth(texture2D(tShadow,s.xy)));
      }
      void main(){
        vec3 vp=vpos(vUv); float dist=min(length(vp),uVol.y);
        vec3 rd=normalize(mat3(uCamW)*vp);
        vec3 acc=vec3(0.);
        if (uVol.x>0.){
          float st=uVol.y/float(VN), j=ign(gl_FragCoord.xy), sum=0.;
          for(int i=0;i<VN;i++){
            float t=(float(i)+j)*st; if (t>dist) break;
            vec3 w=uCamP+rd*t;
            float dens=exp(-max(w.y-uVol.z,0.)*uVol.w);
            dens*=.55+.9*texture2D(tNoise,w.xz*.02+vec2(w.y*.03+uTime*.01,0.)).r;
            sum+=lit(w)*dens;
          }
          // Henyey-Greenstein forward scattering
          float g=.55, cs=dot(rd,uSunW); float ph=(1.-g*g)/pow(1.+g*g-2.*g*cs,1.5);
          acc+=uVolC*sum*st*uVol.x*(.25+min(ph,4.)*.3);
        }
        float full=length(vp);
        for(int i=0;i<${VOL_LIGHTS};i++){
          vec4 L=uLP[i]; if (L.w<=0.) continue;
          vec3 q=L.xyz-uCamP; float b=dot(q,rd); float h=max(length(q-rd*b),L.w*.08);
          float I=(atan((full-b)/h)-atan(-b/h))/h;
          acc+=uLC[i]*I*(1.-smoothstep(L.w*.3,L.w,h))*min(L.w,16.)*.012;
        }
        gl_FragColor=vec4(acc,1.);
      }`, { ...this.common, tShadow: U(null), tNoise: U(noiseTexture()), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()),
        uSunW: U(new THREE.Vector3(0, 1, 0)), uVolC: U(new THREE.Color()), uVol: U(new THREE.Vector4(0, 60, 0, 0.05)), uTime: U(0),
        uLP: U(Array.from({ length: VOL_LIGHTS }, () => new THREE.Vector4())), uLC: U(Array.from({ length: VOL_LIGHTS }, () => new THREE.Color())) });
    this.soft = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 uv=vUv+vec2(i,j)*uPx*1.5; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*uK+1e-3)); s+=texture2D(tSrc,uv).rgb*k; w+=k;
        }
        gl_FragColor=vec4(s/max(w,1e-4),1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()), uK: U(0.1) });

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

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tGI: U(null), tVol: U(null),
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
      uDof: U(new THREE.Vector2(10, 0)), uDofNear: U(1), uVeil: U(0), uShift: U(0), uDim: U(new THREE.Vector4()), uDimC: U(new THREE.Color(0.5, 0.4, 1)), uFadeCol: U(new THREE.Color(0, 0, 0)),
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOFN = q.dof; if (q.gi) defs.GI = 1; if (q.vol) defs.VOL = 1;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI, tVol;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec2 uDof; uniform float uDofNear; uniform float uVeil; uniform float uShift; uniform vec4 uDim; uniform vec3 uDimC; uniform vec3 uFadeCol;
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
        if (sky) amt*=mix(smoothstep(.45,-.02,rd.y),1.,uDim.w);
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
        float clear_=1.-uVeil*(1.-smoothstep(.3,.75,length(cc*vec2(uAsp,1.))));
        vec3 c;
        if (uDim.x>.001){ // a ripple runs out from the centre as the world changes slice
          float rr=sqrt(r2); float w=sin(rr*38.-uDim.y*14.)*uDim.x*.012*smoothstep(0.,.3,rr);
          uv=clamp(uv+cc/max(rr,1e-3)*w,.001,.999);
        }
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
        #ifdef DOFN
        if (uDof.y>.001){
          float z=linZ(texture2D(tDepth,uv).x);
          // a deep zone of focus around the subject; the far distance softens gently
          float rel=z/uDof.x;
          float coc=sat(rel>1. ? (rel-1.6)*.18 : (.55-rel)*2.2*uDofNear)*uDof.y*clear_;
          if (coc>.03){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<DOFN;i++){ float t=(float(i)+.5)/float(DOFN); float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.01*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?sat(abs(z2-uDof.x)/uDof.x):1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        if (uDim.x>.001){ vec2 o=cc*uDim.x*.03; c.r=mix(c.r,texture2D(tSrc,uv+o).r,.8); c.b=mix(c.b,texture2D(tSrc,uv-o).b,.8); }
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec2 ao=texture2D(tAO,uv).rg; float keep=sat(luma(c)*.5-0.5)*.8;
        c*=mix(ao.r,1.,keep+.25)*mix(ao.g,1.,keep);
        #endif
        #ifdef GI
        // without the surface colour, guess how much light it returns from what it shows
        c+=texture2D(tGI,uv).rgb*(.12+min(c,vec3(.6))*.6);
        #endif
        c=mix(c,fogged(c,uv),clear_);
        #ifdef VOL
        c+=texture2D(tVol,uv).rgb*clear_;
        #endif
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
        c+=texture2D(tRays,uv).rgb*clear_;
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
        if (uDim.x+uDim.z>.001){ float e=smoothstep(.16,.5,r2); c+=uDimC*e*(uDim.x*.22+uDim.z*.07)*(.7+.3*sin(atan(cc.y,cc.x)*8.+uTime*2.)); }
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
    for (const t of [...(this.giRT || []), ...(this.volRT || [])]) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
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
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(1 / this.aoRT[0].width, 1 / this.aoRT[0].height); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    const soften = (rt, k) => { const u = this.soft.uniforms; u.tSrc.value = rt[0].texture; u.uPx.value.set(1 / rt[0].width, 1 / rt[0].height); u.uK.value = k; this.draw(this.soft, rt[1]); return rt[1].texture; };
    if (this.giRT) { this.gi.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.gi, this.giRT[0]); g.tGI.value = soften(this.giRT, 0.08); }
    if (this.volRT) {
      const u = this.vol.uniforms; u.uCamW.value = g.uCamW.value; u.uCamP.value = g.uCamP.value; u.uTime.value = g.uTime.value;
      this.draw(this.vol, this.volRT[0]); g.tVol.value = soften(this.volRT, 0.3);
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
      if (u.uSun.value.z > 0.001) this.draw(this.rays, this.rayRT);
      else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.giRT || []), ...(this.volRT || []), this.rayRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.vol, this.soft, this.rays, this.comp, this.fxaa]) m.dispose();
  }
}
