// HDR post chain (grown from the X-Wing Squadron renderer): occlusion, contact shadows, bounced light,
// volumetric light, depth of field, bloom, light shafts, lens flare and an ACES grade.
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
vec2 toUv(vec3 p){ return p.xy/(-p.z*uTan)*.5+.5; }
`;
// Settings that outlive a change of quality tier.
export function lens() {
  return {
    key: new THREE.Vector3(0, 1, 0), keyCol: new THREE.Vector3(), contact: 0.6, // toward the key light (world), its colour
    gi: 1, ao: 1,
    vol: 0, volCol: new THREE.Vector3(1, 1, 1), volDist: 80, volG: 0.6, volH: 30, volY: 0, // density, reach, anisotropy, height falloff
    lamps: [], lampK: 1, torch: 0, torchDir: new THREE.Vector3(0, 0, -1), torchPos: new THREE.Vector3(),
    focus: 10, aperture: 0, // metres; blur as a share of the frame height at infinity
  };
}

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
    const pair = o => [new THREE.WebGLRenderTarget(4, 4, o), new THREE.WebGLRenderTarget(4, 4, o)];
    this.aoRT = q.ao ? pair({ ...hdr, type: THREE.UnsignedByteType }) : null;
    this.giRT = q.ao && q.gi ? pair(hdr) : null;
    this.volRT = q.vol ? pair(hdr) : null;
    this.dofRT = q.dof ? pair(hdr) : null;
    this.lens = lens();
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
          #define C(x) x = min(safe3(x), 200.);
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

    const NA = q.ao || 1, NC = q.contact || 0;
    // R ambient occlusion, G contact shadow.
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform vec2 uRad; uniform vec4 uL;
      void main(){
        vec2 uv=(floor(vUv/uPx)+.5)*uPx; // read whole texels, or flat ground bands in the distance
        float d=texture2D(tDepth,uv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(uv);
        float far=smoothstep(150.,320.,-p.z);
        if (far>=1.){ gl_FragColor=vec4(1.); return; }
        vec3 pr=vpos(uv+vec2(uPx.x,0)), pl=vpos(uv-vec2(uPx.x,0)), pu=vpos(uv+vec2(0,uPx.y)), pd=vpos(uv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=normalize(cross(dx,dy));
        float z=-p.z; float rad=clamp(z*.08,uRad.x,uRad.y);
        vec2 sr=rad/(z*uTan)*.5;
        float jit=ign(gl_FragCoord.xy); float rot=jit*6.283; float occ=0.;
        for(int i=0;i<${NA};i++){
          float t=(float(i)+.5)/${NA}.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos((floor((uv+o)/uPx)+.5)*uPx)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float lit=1.;
        ${NC ? `// contact shadow: a short march toward the key light catches what the shadow map is too coarse to hold
        if (uL.w>0. && dot(n,uL.xyz)>.05){
          float len=clamp(z*.05,.2,2.), thick=len*.5, bias=z*.006+.02; vec3 o=p+n*bias;
          for(int i=0;i<${NC};i++){
            float t=(float(i)+.5+jit*.5)/${NC}.; vec3 s=o+uL.xyz*len*(.1+.9*t*t);
            if (s.z>-.05) break;
            vec2 su=(floor(toUv(s)/uPx)+.5)*uPx; if (su.x<0.||su.y<0.||su.x>1.||su.y>1.) break;
            vec3 q=vpos(su); float dz=q.z-s.z;
            // an occluder must stand clear of the receiving plane
            if (dz>bias && dz<thick && dot(q-p,n)>bias*1.5){ lit=1.-uL.w*(1.-t*.7); break; }
          }
        }` : ''}
        gl_FragColor=vec4(sat(1.-occ/${NA}.*2.2*(1.-far)), mix(lit,1.,smoothstep(40.,90.,z)), 1., 1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uRad: U(new THREE.Vector2(0.3, 4)), uL: U(new THREE.Vector4()) });
    const bilateral = (n, sharp) => pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec4 s=vec4(0.); float w=0.;
        for(int i=-${n};i<=${n};i++)for(int j=-${n};j<=${n};j++){
          vec2 uv=vUv+vec2(i,j)*uPx; float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*${sharp}+1e-3)); s+=texture2D(tSrc,uv)*k; w+=k;
        }
        gl_FragColor=s/max(w,1e-4);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    this.aoBlur = bilateral(2, '.03');

    // One bounce of the light already on screen, gathered from nearby surfaces.
    this.gi = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        vec2 uv=(floor(vUv/uPx)+.5)*uPx; float d=texture2D(tDepth,uv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.); return; }
        vec3 p=vpos(uv); float z=-p.z; if (z>200.){ gl_FragColor=vec4(0.); return; }
        vec3 n=normalize(cross(vpos(uv+vec2(uPx.x*2.,0))-p, vpos(uv+vec2(0,uPx.y*2.))-p));
        float rad=clamp(z*.35,1.,12.); vec2 sr=min(rad/(z*uTan)*.5,vec2(.25));
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.; float a=rot+float(i)*2.4;
          vec2 su=uv+vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(su)-p; float l=length(s)+1e-3;
          float w=max(dot(n,s/l)-.1,0.)/(1.+l*l/(rad*rad*.25));
          acc+=min(safe3(texture2D(tSrc,su).rgb),4.)*w;
        }
        gl_FragColor=vec4(acc/12.*2.*(1.-smoothstep(120.,200.,z)),1.);
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    this.giBlur = bilateral(2, '.08');

    // Light scattered in the air: marched through the key light's shadow map, plus the glow about each lamp and the torch beam.
    const NV = q.vol > 1 && q.shadow ? q.vol : 0;
    this.vol = pass(DEPTH + `
      #include <packing>
      uniform mat4 uCamW, uShM; uniform sampler2D tShadow, tNoise;
      uniform vec3 uL, uLCol; uniform vec4 uVol, uVol2; uniform float uTime, uHasSh;
      uniform vec4 uLamp[4]; uniform vec3 uLampC[4]; uniform vec4 uTorch; uniform vec3 uTorchD;
      float hg(float c, float g){ float g2=g*g; return (1.-g2)/(12.566*pow(max(1.+g2-2.*g*c,1e-3),1.5)); }
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x);
        vec3 vd=normalize(vec3((vUv*2.-1.)*uTan,-1.)); float dist=z/-vd.z;
        vec3 ro=uCamW[3].xyz, rd=mat3(uCamW)*vd; vec3 acc=vec3(0.);
        float jit=ign(gl_FragCoord.xy);
        if (uVol.x>0.){
          float len=min(dist,uVol.y), ph=mix(.0796,hg(dot(rd,uL),uVol.z),.75);
          ${NV ? `float sum=0.;
          for(int i=0;i<${NV};i++){
            float f=(float(i)+jit)/${NV}.; float ds=len*2.*f/${NV}.;
            vec3 p=ro+rd*len*f*f;
            float den=exp(-max(p.y-uVol2.x,0.)/uVol.w);
            den*=.55+.9*textureLod(tNoise,p.xz*.02+p.y*.013+uTime*vec2(.004,.002),2.).r;
            float vis=1.;
            if (uHasSh>0.){ vec4 sc=uShM*vec4(p,1.); sc.xyz/=sc.w;
              if (sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.&&sc.z<1.) vis=step(sc.z-.001,unpackRGBAToDepth(texture2D(tShadow,sc.xy))); }
            sum+=den*vis*ds;
          }
          acc+=uLCol*ph*(1.-exp(-sum*uVol.x));` : `
          float h0=max(ro.y-uVol2.x,0.), k=rd.y*len/uVol.w;
          float sum=len*exp(-h0/uVol.w)*(abs(k)>1e-3?(1.-exp(-clamp(k,-10.,40.)))/k:1.);
          acc+=uLCol*ph*(1.-exp(-min(sum,len*4.)*uVol.x))*.6;`}
        }
        // closed-form in-scattering about a point
        for(int i=0;i<4;i++){
          if (uLamp[i].w<=0.) continue;
          vec3 L=uLamp[i].xyz-ro; float t=dot(L,rd); float h=max(length(L-rd*t),.15);
          float I=(atan((dist-t)/h)-atan(-t/h))/h;
          acc+=uLampC[i]*I*uLamp[i].w*exp(-h*h/(uVol2.y*uVol2.y));
        }
        if (uTorch.w>0.){ // the beam of the hand lamp
          float len=min(dist,30.), sum=0.;
          for(int i=0;i<8;i++){ float t=(float(i)+jit)/8.*len; vec3 p=ro+rd*t-uTorch.xyz; float l=length(p)+1e-3;
            sum+=smoothstep(.75,1.,dot(p/l,uTorchD))/(1.+l*l*.08)*smoothstep(.5,3.,l); }
          acc+=vec3(1.,.95,.88)*sum/8.*len*uTorch.w;
        }
        gl_FragColor=vec4(min(safe3(acc),20.),1.);
      }`, { ...this.common, uCamW: U(new THREE.Matrix4()), uShM: U(new THREE.Matrix4()), tShadow: U(null), tNoise: U(null), uL: U(new THREE.Vector3()), uLCol: U(new THREE.Vector3()),
      uVol: U(new THREE.Vector4()), uVol2: U(new THREE.Vector4(0, 12, 0, 0)), uTime: U(0), uHasSh: U(0),
      uLamp: U([0, 1, 2, 3].map(() => new THREE.Vector4())), uLampC: U([0, 1, 2, 3].map(() => new THREE.Vector3())), uTorch: U(new THREE.Vector4()), uTorchD: U(new THREE.Vector3()) });
    this.volBlur = bilateral(1, '.1');

    // Depth of field. Circle of confusion of a thin lens, gathered over a disc at half size.
    const ND = q.dof || 1;
    const COC = `uniform vec3 uFoc; // focus distance, blur at infinity, largest blur (both in uv height)
      float coc(float z){ return clamp(uFoc.y*(z-uFoc.x)/max(z,.05),-uFoc.z,uFoc.z); }\n`;
    this.dofPrep = pass(DEPTH + COC + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        vec3 c=vec3(0.); float zn=1e9;
        for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))-.5; vec2 uv=vUv+o*uPx;
          c+=min(safe3(texture2D(tSrc,uv).rgb),24.); zn=min(zn,linZ(texture2D(tDepth,uv).x)); }
        gl_FragColor=vec4(c*.25,coc(zn));
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()), uFoc: U(new THREE.Vector3()) });
    this.dof = pass(`
      uniform sampler2D tSrc; uniform vec3 uFoc; uniform float uAsp;
      void main(){
        vec4 C=texture2D(tSrc,vUv); float R=uFoc.z; vec3 acc=C.rgb; float wsum=1., near=0.;
        float rot=ign(gl_FragCoord.xy)*6.283;
        for(int i=0;i<${ND};i++){
          float r=sqrt((float(i)+.5)/${ND}.)*R, a=rot+float(i)*2.39996;
          vec4 S=texture2D(tSrc,vUv+vec2(cos(a)/uAsp,sin(a))*r);
          // what lies behind may not spill over a sharper foreground
          float sc=S.a>C.a?min(abs(S.a),abs(C.a)*2.):abs(S.a);
          float w=smoothstep(r-R*.15,r+R*.05,sc);
          acc+=mix(acc/wsum,S.rgb,w); wsum+=1.;
          if (S.a<0.) near=max(near,w*sat(-S.a/R*2.));
        }
        gl_FragColor=vec4(acc/wsum,max(sat(abs(C.a)/R*3.),near));
      }`, { tSrc: U(null), uFoc: this.dofPrep.uniforms.uFoc, uAsp: U(1) });

    this.rays = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAsp;
      void main(){
        vec2 dl=(uSun.xy-vUv)/28.*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy);
        vec3 acc=vec3(0.); float w=1.;
        for(int i=0;i<28;i++){
          float sky=step(.99999,texture2D(tDepth,uv).x);
          vec2 dd=(uv-uSun.xy)*vec2(uAsp,1.);
          float fall=exp(-dot(dd,dd)*18.);
          acc+=min(safe3(texture2D(tSrc,uv).rgb),6.)*sky*fall*w; w*=.95; uv+=dl;
        }
        gl_FragColor=vec4(acc/28.*uSun.z,1.);
      }`, { ...this.common, tSrc: U(null), uSun: U(new THREE.Vector3()), uAsp: U(1) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tGI: U(null), tVol: U(null), tDof: U(null),
      uPost: U(new THREE.Vector4(1, 0, 0, 0)), // occlusion, bounce, volumetrics, depth of field
      ...this.common,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)), uScope: U(0),
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays) defs.RAYS = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (this.giRT) defs.GI = 1; if (this.volRT) defs.VOL = 1; if (this.dofRT) defs.DOF = 1;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI, tVol, tDof; uniform vec4 uPost;
      uniform float uExp,uBloom,uTime,uAsp,uScope; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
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
          float k=bl*smoothstep(.02,.3,r2)*smoothstep(8.,40.,z);
          if (k>.001){ vec3 acc=c; float j=ign(gl_FragCoord.xy);
            for(int i=1;i<8;i++){ vec2 s=uv-cc*k*(float(i)+j)/8.; acc+=min(safe3(texture2D(tSrc,s).rgb),30.); }
            c=acc/8.; }
        }
        #endif
        c=min(safe3(c),400.);
        #ifdef DOF
        if (uPost.w>0.){ vec4 b=texture2D(tDof,uv); c=mix(c,b.rgb,b.a*uPost.w); }
        #endif
        #ifdef AO
        vec2 ao=texture2D(tAO,uv).rg; float keep=sat(luma(c)*.5-0.5)*.8;
        #ifdef GI
        // the surface's own colour stands in for its albedo
        vec3 alb=clamp(c/(luma(c)+.15)*.35,.05,.8);
        c+=texture2D(tGI,uv).rgb*alb*uPost.y;
        #endif
        c*=mix(ao.r,1.,max(keep+.15,1.-uPost.x))*mix(ao.g,1.,keep);
        #endif
        #ifdef VOL
        if (uPost.z>0.) c+=texture2D(tVol,uv).rgb*uPost.z;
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
        c=c*(1.+uFlashCol*uFx.z*3.)+uFlashCol*uFx.z*.5;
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
        c=mix(c,vec3(.45,.05,.02),sat(uFx.y*smoothstep(.08,.5,r2)));
        if(uScope>0.){ float sd=length(cc*vec2(uAsp,1.))/min(uAsp,1.); c*=mix(1.,.03+.97*smoothstep(.5,.45,sd),uScope); }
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
    for (const t of [...(this.aoRT || []), ...(this.dofRT || [])]) t.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    for (const t of this.giRT || []) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    for (const t of this.volRT || []) t.setSize(Math.max(2, w >> (this.q.vol > 12 ? 1 : 2)), Math.max(2, h >> (this.q.vol > 12 ? 1 : 2)));
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h);
  }

  draw(mat, target) {
    this.fs.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs.mesh, this.fs.cam);
  }

  render(cam, sun = null, noise = null) {
    const r = this.r, g = this.grade;
    r.autoClear = false;
    this.common.uNF.value.set(cam.near, cam.far);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    this.common.uTan.value.set(t * cam.aspect, t);
    const Ln = this.lens, P = g.uPost.value;
    const blurTo = (mat, [a, b]) => { mat.uniforms.tSrc.value = a.texture; mat.uniforms.uPx.value.set(1 / a.width, 1 / a.height); this.draw(mat, b); return b.texture; };
    if (this.aoRT) {
      const u = this.ao.uniforms, l = (this._l ||= new THREE.Vector3()).copy(Ln.key).transformDirection(cam.matrixWorldInverse);
      u.uL.value.set(l.x, l.y, l.z, Ln.keyCol.y > 0.02 ? Ln.contact : 0);
      u.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      g.tAO.value = blurTo(this.aoBlur, this.aoRT); P.x = Ln.ao;
    }
    if (this.giRT) {
      const u = this.gi.uniforms; u.tSrc.value = this.scene.texture; u.uPx.value.set(1 / this.w, 1 / this.h);
      if (Ln.gi > 0) { this.draw(this.gi, this.giRT[0]); g.tGI.value = blurTo(this.giBlur, this.giRT); }
      P.y = Ln.gi;
    }
    P.z = 0;
    if (this.volRT && (Ln.vol > 0 || Ln.lamps.length || Ln.torch > 0)) {
      const u = this.vol.uniforms, sm = sun?.castShadow && sun.shadow.map;
      u.uCamW.value.copy(cam.matrixWorld); u.uL.value.copy(Ln.key); u.uLCol.value.copy(Ln.keyCol).multiply(Ln.volCol);
      u.uVol.value.set(Ln.vol, Ln.volDist, Ln.volG, Ln.volH); u.uVol2.value.set(Ln.volY, Ln.lampR || 12, 0, 0); u.uTime.value = g.uTime.value;
      u.tShadow.value = sm ? sm.texture : null; u.uHasSh.value = sm ? 1 : 0; if (sm) u.uShM.value.copy(sun.shadow.matrix); u.tNoise.value = noise;
      for (let i = 0; i < 4; i++) { const l = Ln.lamps[i]; if (l) { u.uLamp.value[i].set(l.position.x, l.position.y, l.position.z, Math.sqrt(l.intensity) * 0.006 * Ln.lampK); u.uLampC.value[i].set(l.color.r, l.color.g, l.color.b); } else u.uLamp.value[i].w = 0; }
      u.uTorch.value.set(Ln.torchPos.x, Ln.torchPos.y, Ln.torchPos.z, Ln.torch); u.uTorchD.value.copy(Ln.torchDir);
      this.draw(this.vol, this.volRT[0]); g.tVol.value = blurTo(this.volBlur, this.volRT); P.z = 1;
    }
    P.w = 0;
    if (this.dofRT && Ln.aperture > 0.0004) {
      const u = this.dofPrep.uniforms; u.tSrc.value = this.scene.texture; u.uPx.value.set(1 / this.w, 1 / this.h);
      u.uFoc.value.set(Ln.focus, Ln.aperture, Math.min(0.012, Math.max(0.004, Ln.aperture)));
      this.draw(this.dofPrep, this.dofRT[0]);
      this.dof.uniforms.tSrc.value = this.dofRT[0].texture; this.dof.uniforms.uAsp.value = this.w / this.h; this.draw(this.dof, this.dofRT[1]);
      g.tDof.value = this.dofRT[1].texture; P.w = 1;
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

  targets() { return [this.aoRT, this.giRT, this.volRT, this.dofRT].flatMap(t => t || []); }
  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...this.targets(), this.rayRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.gi, this.giBlur, this.vol, this.volBlur, this.dofPrep, this.dof, this.rays, this.comp, this.fxaa]) m.dispose();
  }
}
