// HDR post chain (adapted from X-Wing Squadron and A Wrinkle in Time): depth fog, ambient occlusion, contact shadows,
// screen-space bounce light, volumetric light, bloom, depth of field and ACES tone mapping.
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
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.giRT = q.gi ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.vol = null;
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

    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform vec3 uL;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.06,.2,10.);
        vec2 sr=rad/(z*uTan)*.5;
        float rot=ign(gl_FragCoord.xy)*6.283; float occ=0.;
        for(int i=0;i<10;i++){
          float t=(float(i)+.5)/10.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        // contact shadows: a short march toward the sun through the depth buffer
        float cs=1.; float len=clamp(z*.05,.15,4.); float j=ign(gl_FragCoord.xy+17.);
        if (dot(n,uL)>-.1) for(int i=0;i<10;i++){
          vec3 s=p+n*len*.04+uL*len*((float(i)+j)/10.);
          if (s.z>-.05) break;
          vec2 suv=s.xy/(-s.z*uTan)*.5+.5; float dz=-s.z-linZ(texture2D(tDepth,suv).x);
          if (dz>len*.02 && dz<len*.6){ cs=.25+float(i)*.05; break; }
        }
        float far=smoothstep(80.,250.,z);
        gl_FragColor=vec4(mix(sat(1.-occ/10.*2.4),1.,far), mix(cs,1.,far), 1., 1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uL: U(new THREE.Vector3(0, 1, 0)) });
    this.aoBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec3 s=vec3(0.); float w=0.;
        for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.03+1e-3)); s+=texture2D(tSrc,uv).rgb*k; w+=k;
        }
        gl_FragColor=vec4(vec3(s/max(w,1e-4)),1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // One bounce of light gathered from nearby lit surfaces.
    this.gi = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        if (texture2D(tDepth,vUv).x>=.99999){ gl_FragColor=vec4(0.); return; }
        vec3 p=vpos(vUv); vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 n=normalize(cross(abs(pr.z-p.z)<abs(p.z-pl.z)?pr-p:p-pl, abs(pu.z-p.z)<abs(p.z-pd.z)?pu-p:p-pd));
        float z=-p.z; float rad=clamp(z*.25,.5,30.); vec2 sr=rad/(z*uTan)*.5;
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.; float a=rot+float(i)*2.4; vec2 uv=vUv+vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(uv)-p; float l=length(s)+1e-3;
          vec3 sc=texture2D(tSrc,uv).rgb; if(!(sc.r==sc.r&&sc.g==sc.g&&sc.b==sc.b)) sc=vec3(0.);
          acc+=clamp(sc,0.,4.)*max(dot(n,s/l),0.)*(1.-smoothstep(rad*.3,rad*1.5,l));
        }
        gl_FragColor=vec4(acc/12.*3.*(1.-smoothstep(100.,300.,z)),1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    // Volumetric light: single scattering marched through the sun's shadow map.
    this.volume = pass(DEPTH + `
      uniform sampler2D tShadow; uniform mat4 uShadowM, uCamW; uniform vec3 uSunD, uSunC; uniform vec3 uVol; uniform float uTime; uniform sampler2D tNoise;
      float unpackD(vec4 v){ return dot(v, vec4(vec3(255./256.)/vec3(1.,256.,65536.), 1./16777216.)); }
      void main(){
        vec3 vp=vpos(vUv); float dist=min(length(vp),uVol.y); vec3 rd=normalize(mat3(uCamW)*vp); vec3 ro=uCamW[3].xyz;
        float mu=dot(rd,uSunD), g=.55; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.06+.05;
        float j=ign(gl_FragCoord.xy); float acc=0.; float st=dist/28.;
        for(int i=0;i<28;i++){
          vec3 w=ro+rd*st*(float(i)+j); vec4 sc=uShadowM*vec4(w,1.);
          float lit=1.;
          if (all(greaterThan(sc.xyz,vec3(0.)))&&all(lessThan(sc.xyz,vec3(1.)))) lit=step(sc.z-.001,unpackD(texture2D(tShadow,sc.xy)));
          float dens=.3+1.4*smoothstep(.3,.75,texture2D(tNoise,w.xz*.006+w.y*.004+uTime*.004).r);
          acc+=lit*dens;
        }
        gl_FragColor=vec4(uSunC*acc*st*uVol.x*ph,1.);
      }`, { ...this.common, tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uSunD: U(new THREE.Vector3()), uSunC: U(new THREE.Color()), uVol: U(new THREE.Vector3(0.002, 150, 0)), uTime: U(0), tNoise: U(null) });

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

    this.raysAdd = this.rays.clone(); this.raysAdd.uniforms = this.rays.uniforms; this.raysAdd.blending = THREE.AdditiveBlending; this.raysAdd.transparent = true;

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tGI: U(null), tRays: U(null), tStreak: U(null),
      ...this.common,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)),
      uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)),
      uFog: U(new THREE.Vector4(0.5, 0.5, 0.5, 0)), uFogSun: U(new THREE.Vector4(0, 0, 0, 0.02)), uFogP: U(new THREE.Vector4(0, 1, 0, 0)), uFog2: U(new THREE.Color()),
      uWet: U(new THREE.Vector4(0, 0, 0, 0)), uDof: U(new THREE.Vector4(10, 0, 0, 1)), uShift: U(new THREE.Vector4(0, 0, 0, 0)), uEdge: U(new THREE.Color(0.5, 0.02, 0.01)), // shift: frost, warp, flat, warmth
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = 1; if (q.gi) defs.GI = 1;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec4 uDof; uniform vec4 uShift; uniform vec4 uWet; uniform vec3 uEdge; uniform vec3 uFog2;
      vec3 fogged(vec3 c, vec2 uv){
        if (uFog.a<=0.) return c;
        float d=texture2D(tDepth,uv).x;
        float z=linZ(d); vec3 vp=vec3((uv*2.-1.)*uTan*z,-z);
        vec3 rd=normalize(mat3(uCamW)*vp); float dist=length(vp);
        bool sky=d>=.99999;
        if (sky) return c;
        float amt=min(1.-exp(-uFog.a*max(dist-uFogP.z,0.)),uFogP.y);
        float sd=max(dot(rd,uSunD),0.);
        vec3 fc=mix(uFog.rgb,uFog2,uFogP.x*pow(abs(rd.z),1.5))+uFogSun.rgb*(pow(sd,6.)*.12+pow(sd,40.)*.3);
        return mix(c,fc,amt);
      }
      // Inside a pond: light is absorbed along the stretch of water each ray crosses.
      vec3 wetted(vec3 c, vec2 uv){
        if (uWet.w<=0.) return c;
        float z=linZ(texture2D(tDepth,uv).x); vec3 vp=vec3((uv*2.-1.)*uTan*z,-z);
        vec3 rd=normalize(mat3(uCamW)*vp); vec3 oc=uCamP-uWet.xyz;
        float b=dot(oc,rd), h=max(b*b-dot(oc,oc)+uWet.w*uWet.w,0.);
        float len=min(length(vp),max(-b+sqrt(h),0.));
        float sd=max(dot(rd,uSunD),0.);
        vec3 body=vec3(.015,.16,.2)*(.6+.6*luma(uFog.rgb))*(.7+.6*(dot(rd,uSunD)*.5+.5))+uSunCol*vec3(.3,.8,.7)*pow(sd,6.)*.35;
        // shafts fanning out from the sun
        vec3 t1=normalize(cross(uSunD,vec3(.3,1.,.2))), t2=cross(uSunD,t1); float an=atan(dot(rd,t2),dot(rd,t1));
        float sh=.5+.5*sin(an*23.+uTime*.4)*sin(an*37.-uTime*.3);
        body+=uSunCol*vec3(.4,.9,.8)*sh*sh*pow(sd,3.)*.25;
        vec3 tr=exp(-len*vec3(.035,.012,.011));
        return c*tr+body*(1.-tr.g);
      }
      // Circle of confusion. x focus, y aperture, z nearer than this stays sharp (the held weapon), w share of near blur.
      float blurAt(float z){ if (z<uDof.z) return 0.; float e=(z-uDof.x)/max(z,uDof.x*.5); return sat(abs(e)-.2)*uDof.y*(e<0.?uDof.w:1.); }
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
        if (uShift.y>0.){ // underwater or drowsy wobble
          uv+=vec2(sin(uv.y*14.+uTime*2.),cos(uv.x*11.+uTime*1.7))*.004*uShift.y; }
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
          float coc=blurAt(z);
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<16;i++){ float t=(float(i)+.5)/16.; float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?sat(blurAt(z2)/max(coc,.05)):1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec2 ao=texture2D(tAO,uv).rg; c*=mix(ao.r*mix(1.,ao.g,.6),1.,sat(luma(c)*.5-0.5)*.8+.25);
        #endif
        #ifdef GI
        c+=texture2D(tGI,uv).rgb*(.25+min(c,1.))*.5;
        #endif
        c=wetted(fogged(c,uv),uv);
        if (uShift.x>0.){ float l=luma(c); c=mix(c, vec3(l)*vec3(.45,.95,1.2)+vec3(.0,.015,.03), uShift.x*.5); } // underwater
        if (uShift.z>0.){ float l=luma(c); c=mix(c, vec3(l)*vec3(1.15,.95,.7)+vec3(.02,.012,.0), uShift.z*.75); } // memory
        if (uShift.w>0.) c+=vec3(.25,.5,1.)*uShift.w*smoothstep(.06,.5,r2)*1.5; // the blue fire of reentry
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
            vec3 f=uSunCol*(exp(-dl*7.)*.1+exp(-dl*24.)*.5);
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
        float vg=(1.-smoothstep(.15,.85,length(cc*vec2(1.,.85))*1.1));
        c*=mix(1.,vg,uLook.z);
        // damage pulse at the edges
        c=mix(c,uEdge,sat(uFx.y*smoothstep(.06,.5,r2)));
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
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    if (this.giRT) for (const t of this.giRT) t.setSize(w >> 2, h >> 2);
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
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.ao.uniforms.uL.value.copy(g.uSunD.value).transformDirection(cam.matrixWorldInverse); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    if (this.giRT) {
      this.gi.uniforms.tSrc.value = this.scene.texture; this.gi.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.gi, this.giRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.giRT[0].texture; this.aoBlur.uniforms.uPx.value.set(4 / this.w, 4 / this.h); this.draw(this.aoBlur, this.giRT[1]);
      g.tGI.value = this.giRT[1].texture;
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
      if (this.vol) {
        const v = this.volume.uniforms, V = this.vol;
        v.tShadow.value = V.map; v.uShadowM.value.copy(V.matrix); v.uCamW.value.copy(cam.matrixWorld); v.uSunD.value.copy(g.uSunD.value); v.uSunC.value.copy(g.uSunCol.value);
        v.uVol.value.set(V.k, V.reach, 0); v.uTime.value = g.uTime.value; v.tNoise.value = V.noise;
        this.draw(this.volume, this.rayRT);
        if (u.uSun.value.z > 0.001) { u.uSun.value.z *= 0.6; this.draw(this.raysAdd, this.rayRT); }
      } else if (u.uSun.value.z > 0.001) this.draw(this.rays, this.rayRT);
      else { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.giRT || []), this.rayRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.volume, this.rays, this.raysAdd, this.comp, this.fxaa]) m.dispose();
  }
}
