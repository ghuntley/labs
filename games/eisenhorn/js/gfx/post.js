// HDR post chain: occlusion, contact shadows, bounced light, volumetric light, bloom, light shafts,
// depth of field, eye adaptation, ACES tone mapping and grade.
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
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.volRT = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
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

    // One gather over the depth buffer: alpha holds occlusion and contact shadow, rgb the light bounced off neighbours.
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform sampler2D tSrc; uniform vec4 uL; uniform vec2 uK;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.05,.35,1.6);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy), rot=j*6.283; float occ=0.; vec3 gi=vec3(0.);
        for(int i=0;i<AON;i++){
          float t=(float(i)+.5)/float(AON); float a=rot+float(i)*2.4;
          vec2 dir=vec2(cos(a),sin(a));
          vec3 s=vpos(vUv+dir*sr*t)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
          #ifdef GI
          if (i%2==0){
            vec2 uv2=vUv+dir*sr*(1.+t*3.); vec3 s2=vpos(uv2)-p; float l2=length(s2);
            float w=max(dot(n,s2)/max(l2,1e-4),0.)/(1.+l2*l2*.35);
            vec3 c=texture2D(tSrc,uv2).rgb; if(c.r==c.r) gi+=min(c,4.)*w;
          }
          #endif
        }
        float vis=sat(1.-occ/float(AON)*2.2);
        // contact shadow: a short march toward the key light through the depth buffer
        float cs=1.;
        if (uL.w>0. && z<40. && dot(n,uL.xyz)>0.){
          float len=clamp(z*.035,.15,.8), th=len*.6;
          vec3 o=p+n*(.01+z*.002);
          for(int i=0;i<CSN;i++){
            vec3 r=o+uL.xyz*len*((float(i)+j)/float(CSN));
            vec2 uv=r.xy/(-r.z*uTan)*.5+.5;
            float dz=-r.z-linZ(texture2D(tDepth,uv).x);
            if (dz>.015+z*.002 && dz<th){ cs=1.-uL.w*(1.-float(i)/float(CSN)*.5); break; }
          }
          cs=mix(cs,1.,smoothstep(25.,40.,z));
        }
        gl_FragColor=vec4(gi/(float(AON)*.5)*uK.x, vis*cs);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), tSrc: U(this.scene.texture), uL: U(new THREE.Vector4(0, 1, 0, 0)), uK: U(new THREE.Vector2(0.5, 0)) },
      { defines: { AON: q.ao > 1 ? 10 : 6, CSN: q.ao > 1 ? 10 : 6, ...(q.ao > 1 ? { GI: 1 } : {}) } });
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

    // Volumetric light: march each view ray through the air, gathering key light where the
    // shadow map says it reaches and the glow scattered around nearby lamps.
    this.vol = pass(DEPTH + `
      uniform sampler2D tShadow; uniform mat4 uShadowM, uCamW; uniform vec3 uSunD, uSunC; uniform vec4 uV;
      uniform vec4 uLampP[4]; uniform vec3 uLampC[4];
      float lit(vec3 w){
        vec4 sc=uShadowM*vec4(w,1.); vec3 c=sc.xyz/sc.w;
        if (c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return uV.w;
        vec4 t=texture2D(tShadow,c.xy); float d=dot(t,vec4(255./256.,255./65536.,255./16777216.,1./16777216.));
        return step(c.z-.002,d);
      }
      void main(){
        vec3 vp=vpos(vUv); float dist=min(length(vp),uV.y);
        vec3 o=uCamW[3].xyz, rd=normalize(mat3(uCamW)*vp);
        float mu=dot(rd,uSunD), g=.6; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.08+.25;
        float j=ign(gl_FragCoord.xy), acc=0.;
        if (uV.x>0.) for(int i=0;i<VOLN;i++){
          float f=(float(i)+j)/float(VOLN); float t=dist*f*f; float w=2.*f*dist/float(VOLN);
          vec3 p=o+rd*t; acc+=lit(p)*w*exp(-max(p.y,0.)*.08);
        }
        vec3 c=uSunC*acc*ph*uV.x;
        for(int i=0;i<4;i++){
          vec4 L=uLampP[i]; if (L.w<=0.) continue;
          vec3 q=o-L.xyz; float b=dot(rd,q), h=sqrt(max(dot(q,q)-b*b,0.)+.6);
          float I=(atan((dist+b)/h)-atan(b/h))/h;
          c+=uLampC[i]*I*uV.z*(1.-smoothstep(0.,min(L.w,9.),h));
        }
        gl_FragColor=vec4(c/(1.+luma(c)*1.5),1.);
      }`, { ...this.common, tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uSunD: U(new THREE.Vector3()), uSunC: U(new THREE.Color()), uV: U(new THREE.Vector4()),
      uLampP: U([0, 1, 2, 3].map(() => new THREE.Vector4())), uLampC: U([0, 1, 2, 3].map(() => new THREE.Color())) }, { defines: { VOLN: q.vol || 8 } });

    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAsp;
      void main(){
        vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy);
        vec3 acc=vec3(0.); float w=1.;
        for(int i=0;i<28;i++){
          float z=linZ(texture2D(tDepth,uv).x);
          vec3 c=min(texture2D(tSrc,uv).rgb,6.);
          float sky=max(smoothstep(40.,120.,z), smoothstep(1.6,4.,luma(c)));
          vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
          float fall=exp(-dot(dd,dd)*6.);
          acc+=c*sky*fall*w; w*=.96; uv+=dl;
        }
        gl_FragColor=vec4(acc/28.*uSun.z,1.);
      }`, { ...this.common, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1) });

    // Eye adaptation: meter the frame, then ease exposure part of the way toward a target.
    const small = { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.meterRT = new THREE.WebGLRenderTarget(16, 16, small);
    this.eyeRT = [new THREE.WebGLRenderTarget(1, 1, small), new THREE.WebGLRenderTarget(1, 1, small)];
    this.eye = 0; this.settle = 3;
    const PACK = `vec4 pack(float v){ float x=clamp((v+8.)/16.,0.,1.)*255.; return vec4(floor(x)/255.,fract(x),0.,1.); }
      float unpack(vec4 c){ return (c.r*255.+c.g)/255.*16.-8.; }`;
    this.meter = pass(PACK + `
      uniform sampler2D tSrc; uniform float uExp;
      void main(){
        float s=0.;
        for(int i=0;i<4;i++)for(int j=0;j<4;j++){
          vec3 c=texture2D(tSrc,vUv+(vec2(i,j)-1.5)/64.).rgb;
          float l=luma(c)*uExp; if(!(l==l)) l=0.;
          s+=log2(clamp(l,.004,6.));
        }
        gl_FragColor=pack(s/16.);
      }`, { tSrc: U(this.scene.texture), uExp: U(1) });
    this.adapt = pass(PACK + `
      uniform sampler2D tSrc, tPrev; uniform vec4 uEye; uniform float uRate;
      void main(){
        float s=0.,w=0.;
        for(int i=0;i<16;i++)for(int j=0;j<16;j++){
          vec2 uv=(vec2(i,j)+.5)/16.; vec2 d=uv-vec2(.5,.45); float k=1.2-dot(d,d)*3.;
          k=max(k,.1); s+=unpack(texture2D(tSrc,uv))*k; w+=k;
        }
        float m=s/w; float want=clamp((max(uEye.x-m,0.)-max(m-uEye.y,0.))*uEye.z,-uEye.w,uEye.w*1.3);
        float prev=unpack(texture2D(tPrev,vec2(.5)));
        gl_FragColor=pack(mix(prev,want,uRate));
      }`, { tSrc: U(this.meterRT.texture), tPrev: U(null), uEye: U(new THREE.Vector4(-3.2, -1.7, 0.8, 1)), uRate: U(1) });

    this.grade = {
      tEye: U(this.eyeRT[0].texture),
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tVol: U(null), tStreak: U(null),
      ...this.common,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)),
      uDof: U(new THREE.Vector4(8, 0, 0, 0)), // focus distance, strength, max radius, sharp reach beyond focus (far field only)
      uPsi: U(new THREE.Vector4(0, 0, 0, 0)), // sight, warp, sepia, corruption
      uPsiCol: U(new THREE.Color(0.4, 0.7, 1)),
    };
    const defs = {};
    if (q.vol) defs.VOL = 1; if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = q.dof;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tEye, tVol;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2,uPsi,uDof; uniform vec3 uPsiCol; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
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
        if (uPsi.y>0.001){ uv+=vec2(sin(uv.y*14.+uTime*2.1),cos(uv.x*11.+uTime*1.7))*uPsi.y*.006*(.3+r2*3.); }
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
          float k=bl*smoothstep(.02,.3,r2)*smoothstep(6.,30.,z);
          if (k>.001){ vec3 acc=c; float j=ign(gl_FragCoord.xy);
            for(int i=1;i<8;i++){ vec2 s=uv-cc*k*(float(i)+j)/8.; acc+=min(texture2D(tSrc,s).rgb,30.); }
            c=acc/8.; }
        }
        #endif
        #ifdef DOF
        if (uDof.y>0.001){
          float z=linZ(texture2D(tDepth,uv).x);
          float coc=(uDof.w>0. ? sat((z-uDof.x-uDof.w)/(uDof.w*2.5)) : sat(abs(z-uDof.x)/uDof.x*uDof.y-.15))*uDof.z;
          if (coc>.0005){
            vec3 acc=c; float ws=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<DOF;i++){
              float t=(float(i)+.5)/float(DOF); float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a)/uAsp,sin(a))*sqrt(t)*coc;
              float zs=linZ(texture2D(tDepth,uv+o).x);
              float w=zs<z ? (uDof.w>0. ? sat((zs-uDof.x-uDof.w)/(uDof.w*2.5)) : sat(abs(zs-uDof.x)/uDof.x*uDof.y)) : 1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,12.)*w; ws+=w;
            }
            c=acc/ws;
          }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec4 ao=texture2D(tAO,uv);
        // bounced light takes on the hue of the surface it lands on
        vec3 hue=c/max(max(c.r,max(c.g,c.b)),1e-3);
        c*=mix(ao.a,1.,sat(luma(c)*.5-0.5)*.8+.25);
        c+=ao.rgb*mix(vec3(1.),hue,.6)*sat(luma(c)*6.+.15)*.35;
        #endif
        vec4 eye=texture2D(tEye,vec2(.5)); float adapt=exp2((eye.r*255.+eye.g)/255.*16.-8.);
        c*=adapt;
        #ifdef BLOOM
        c+=texture2D(tBloom,uv).rgb*uBloom*min(adapt,1.3);
        #ifdef FLARE
        if (uFx2.z>0.){ vec3 s=vec3(0.);
          for(int i=-6;i<=6;i++){ float f=float(i); s+=max(texture2D(tStreak,uv+vec2(f*.018,0)).rgb-1.5,0.)*exp(-abs(f)*.35); }
          c+=luma(s)*vec3(.45,.65,1.)*uFx2.z*.08; }
        #endif
        #endif
        #ifdef VOL
        c+=texture2D(tVol,uv).rgb;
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
        // a flash mostly lifts exposure
        c=c*(1.+uFlashCol*uFx.z*5.)+uFlashCol*vec3(1.,.8,.6)*uFx.z*.08;
        // grade in scene light
        float L=luma(c);
        c*=mix(uShadowTint,uHighTint,smoothstep(.02,1.2,L));
        c*=uGain;
        c=mix(vec3(luma(c)),c,uLook.x); c=max(c,0.);
        if (uPsi.x>0.001){
          float l=luma(c); float z=linZ(texture2D(tDepth,uv).x);
          float e=abs(z-linZ(texture2D(tDepth,uv+uPx*vec2(1.5,0)).x))+abs(z-linZ(texture2D(tDepth,uv+uPx*vec2(0,1.5)).x));
          float ring=exp(-abs(z-mod(uTime*14.,40.))*.8);
          vec3 s=uPsiCol*(l*.55+sat(e/z*3.)*.5+ring*.12)+c*smoothstep(1.5,5.,l);
          c=mix(c,s,uPsi.x*.85);
        }
        if (uPsi.z>0.001){ float l=luma(c); c=mix(c,l*vec3(1.25,.95,.62),uPsi.z); }
        if (uPsi.w>0.001){ c=mix(c,c*vec3(1.1,.6,1.3)+vec3(.05,0.,.07),sat(uPsi.w*smoothstep(.05,.45,r2))); }
        c=aces(c);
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
    const sh = this.q.ao > 1 ? 1 : 2;
    if (this.aoRT) for (const t of this.aoRT) t.setSize(Math.max(2, w >> sh), Math.max(2, h >> sh));
    if (this.volRT) for (const t of this.volRT) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  render(cam, dt = 0.016) {
    const r = this.r, g = this.grade;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    {
      this.meter.uniforms.uExp.value = g.uExp.value; this.draw(this.meter, this.meterRT);
      const u = this.adapt.uniforms; u.tPrev.value = this.eyeRT[this.eye].texture;
      u.uRate.value = this.settle > 0 ? 1 : 1 - Math.exp(-dt * 1.8); if (this.settle > 0) this.settle--;
      this.eye ^= 1; this.draw(this.adapt, this.eyeRT[this.eye]); g.tEye.value = this.eyeRT[this.eye].texture;
    }
    if (this.aoRT) {
      const A = this.aoRT[0];
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, A);
      this.aoBlur.uniforms.tSrc.value = A.texture; this.aoBlur.uniforms.uPx.value.set(1 / A.width, 1 / A.height); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    if (this.volRT) {
      const V = this.volRT[0]; this.vol.uniforms.uCamW.value.copy(cam.matrixWorld); this.draw(this.vol, V);
      this.aoBlur.uniforms.tSrc.value = V.texture; this.aoBlur.uniforms.uPx.value.set(0.75 / V.width, 0.75 / V.height); this.draw(this.aoBlur, this.volRT[1]);
      g.tVol.value = this.volRT[1].texture;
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
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.volRT || []), this.rayRT, this.meterRT, ...this.eyeRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.vol, this.rays, this.comp, this.fxaa, this.meter, this.adapt]) m.dispose();
  }
}
