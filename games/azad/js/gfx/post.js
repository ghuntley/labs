// HDR post chain: ambient occlusion, contact shadows and one bounce of indirect light in screen space,
// ray-marched volumetric light, depth fog, bloom, depth of field and ACES tone mapping.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return { mesh, cam, geo: g };
}

// Invalid pixels are caught on their bits, since some compilers assume none exist.
const CLEAN = `vec3 clean(vec3 c, float hi){ uvec3 e=floatBitsToUint(c)&uvec3(0x7f800000u); return any(equal(e,uvec3(0x7f800000u)))?vec3(0.):clamp(c,0.,hi); }`;
const HEAD = `precision highp float; precision highp int; varying vec2 vUv; ${COMMON}\n${CLEAN}\n`;
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vpos(vec2 uv){ float z=linZ(texture2D(tDepth,uv).x); return vec3((uv*2.-1.)*uTan*z, -z); }
`;

export const MAX_SHAFTS = 10, MAX_LAMPS = 8;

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
    this.aoDiv = q.ao > 1 ? 2 : 4;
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
          #define C(x) x = clean(x,200.);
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

    const NA = q.ao > 1 ? 10 : 6, NC = q.ao > 1 ? 12 : 6;
    // rgb: light bounced off nearby surfaces; a: visibility after occlusion and contact shadowing
    this.ao = pass(DEPTH + `
      uniform vec2 uPx; uniform sampler2D tSrc; uniform vec3 uL; uniform float uContact;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv);
        vec3 pr=vpos(vUv+vec2(uPx.x,0)), pl=vpos(vUv-vec2(uPx.x,0)), pu=vpos(vUv+vec2(0,uPx.y)), pd=vpos(vUv-vec2(0,uPx.y));
        vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
        vec3 n=cross(dx,dy); float nl=length(n); if (nl<1e-12){ gl_FragColor=vec4(0.,0.,0.,1.); return; } n/=nl;
        float z=-p.z; float rad=clamp(z*.05,.25,2.5);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy), rot=j*6.283; float occ=0.; vec3 gi=vec3(0.);
        for(int i=0;i<${NA};i++){
          float t=(float(i)+.5)/${NA}.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
          ${q.gi ? `if (i%2==0){ vec2 uv=vUv+o*3.5+o/max(t,.2)*.6; vec3 g=vpos(uv)-p; float gl=length(g);
            float w=max(dot(n,g)/max(gl,1e-3)-.1,0.)/(1.+gl*gl*.15);
            gi+=clean(texture2D(tSrc,uv).rgb,4.)*w; }` : ''}
        }
        float vis=mix(sat(1.-occ/${NA}.*2.4),1.,smoothstep(60.,160.,z));
        // contact shadow: a short march toward the key light through the depth buffer
        float cs=1.;
        if (uContact>0. && dot(n,uL)>0. && z<60.){
          float len=clamp(z*.04,.3,1.2); vec3 st=p+n*(.02+z*.002);
          for(int i=0;i<${NC};i++){
            float t=(float(i)+j)/${NC}.; vec3 r=st+uL*len*t*t+uL*.01;
            vec2 uv=r.xy/(-r.z*uTan)*.5+.5; float dz=linZ(texture2D(tDepth,uv).x)+r.z;
            if (dz>.015+z*.002 && dz<.25+z*.01){ cs=1.-uContact*(1.-t*.6); break; }
          }
          cs=mix(cs,1.,smoothstep(35.,60.,z));
        }
        gl_FragColor=vec4(gi/${Math.ceil(NA / 2)}.,vis*cs);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), tSrc: U(this.scene.texture), uL: U(new THREE.Vector3(0, 1, 0)), uContact: U(0.45) });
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

    const NV = q.vol > 1 ? 20 : 10, NS = q.vol > 1 ? 8 : 4;
    this.vol = pass(DEPTH + THREE.ShaderChunk.packing + `
      #define SHAFTS ${MAX_SHAFTS}
      #define LAMPS ${MAX_LAMPS}
      uniform mat4 uCamW, uShadowM; uniform vec3 uCamP, uSunD, uSunC; uniform sampler2D tShadow; uniform float uTime, uHasShadow; uniform vec4 uAir;
      uniform vec4 uShO[SHAFTS], uShD[SHAFTS], uShU[SHAFTS], uShC[SHAFTS]; uniform vec4 uLaP[LAMPS], uLaC[LAMPS]; uniform int uNS, uNL;
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+1.),f.x),f.y),f.z); }
      float phase(float c, float g){ float g2=g*g; return (1.-g2)/pow(1.+g2-2.*g*c,1.5)*.25; }
      void main(){
        float d=texture2D(tDepth,vUv).x; float z=linZ(d); vec3 vp=vec3((vUv*2.-1.)*uTan*z,-z);
        vec3 rd=normalize(mat3(uCamW)*vp); float far=d>=.99999?200.:length(vp);
        float j=ign(gl_FragCoord.xy); vec3 acc=vec3(0.);
        float mu=dot(rd,uSunD);
        // haze lit by the key light, shadowed by whatever stands in it
        if (uAir.x>0.){
          float span=min(far,uAir.y), ds=span/${NV}., lit=0.;
          for(int i=0;i<${NV};i++){
            vec3 p=uCamP+rd*(float(i)+j)*ds;
            float v=1.;
            if (uHasShadow>.5){ vec4 sc=uShadowM*vec4(p,1.); sc.xyz/=sc.w;
              if (all(greaterThan(sc.xyz,vec3(0.)))&&all(lessThan(sc.xyz,vec3(1.)))) v=step(sc.z-.002,unpackRGBAToDepth(texture2D(tShadow,sc.xy))); }
            lit+=v*exp(-max(p.y,0.)*uAir.z);
          }
          acc+=uSunC*lit*ds*uAir.x*(.35+phase(mu,.6));
        }
        // shafts through windows: the ray's passage through each slanted prism
        for(int i=0;i<SHAFTS;i++){
          if (i>=uNS) break;
          vec3 O=uShO[i].xyz, D=uShD[i].xyz, Ux=uShU[i].xyz, Vx=normalize(cross(D,Ux));
          vec3 ext=vec3(uShO[i].w,uShU[i].w,uShD[i].w);
          vec3 ro=uCamP-O; vec3 o=vec3(dot(ro,Ux),dot(ro,Vx),dot(ro,D)), r=vec3(dot(rd,Ux),dot(rd,Vx),dot(rd,D));
          r+=vec3(equal(r,vec3(0.)))*1e-5;
          vec3 t0=(vec3(-ext.xy,0.)-o)/r, t1=(ext-o)/r; vec3 tn=min(t0,t1), tf=max(t0,t1);
          float a=max(max(tn.x,tn.y),max(tn.z,0.)), b=min(min(tf.x,tf.y),min(tf.z,far));
          if (b<=a) continue;
          float ds=(b-a)/${NS}., s=0.;
          for(int k=0;k<${NS};k++){
            vec3 q=o+r*(a+(float(k)+j)*ds); vec2 w=q.xy/ext.xy;
            float edge=(1.-smoothstep(.55,1.,abs(w.x)))*(1.-smoothstep(.55,1.,abs(w.y)));
            float bars=.55+.45*smoothstep(.0,.25,abs(fract(w.x*1.5+.5)-.5)*2.);
            float along=q.z/ext.z;
            float dust=.6+.8*n3(vec3(w*3.,q.z*.15-uTime*.1)+float(i)*7.);
            s+=edge*bars*dust*smoothstep(0.,.06,along)*(1.-along)*(1.-along*.5);
          }
          acc+=uShC[i].rgb*s*ds*uShC[i].w*(.7+min(phase(-dot(rd,D),.5),2.)*.5);
        }
        // glow of the air around each lamp, integrated in closed form
        for(int i=0;i<LAMPS;i++){
          if (i>=uNL) break;
          vec3 L=uLaP[i].xyz-uCamP; float tc=dot(L,rd); float h=sqrt(max(dot(L,L)-tc*tc,.0)+uLaP[i].w);
          float I=(atan((far-tc)/h)-atan(-tc/h))/h;
          acc+=uLaC[i].rgb*I*uAir.w*exp(-h*h/(uLaC[i].w*uLaC[i].w));
        }
        gl_FragColor=vec4(clean(acc,20.),1.);
      }`, { ...this.common, uCamW: U(new THREE.Matrix4()), uShadowM: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)), uSunC: U(new THREE.Color()), tShadow: U(null), uTime: U(0), uHasShadow: U(0),
      uAir: U(new THREE.Vector4(0.002, 60, 0.08, 0.02)), uNS: U(0), uNL: U(0),
      ...Object.fromEntries(['uShO', 'uShD', 'uShU', 'uShC'].map(k => [k, U(Array.from({ length: MAX_SHAFTS }, () => new THREE.Vector4()))])),
      ...Object.fromEntries(['uLaP', 'uLaC'].map(k => [k, U(Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()))])) });
    this.volBlur = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){ vec3 s=vec3(0.); for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++) s+=texture2D(tSrc,vUv+(vec2(i,j)-.5)*uPx).rgb; gl_FragColor=vec4(s/16.,1.); }`,
    { tSrc: U(null), uPx: U(new THREE.Vector2()) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tVol: U(null), uGi: U(0.5), tStreak: U(null),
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
      uDof: U(new THREE.Vector3(10, 0, 0)), uShift: U(new THREE.Vector4(0, 0, 0, 0)), uEdge: U(new THREE.Color(0.5, 0.02, 0.01)), // shift: frost, warp, flat, warmth
    };
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.vol) defs.VOL = 1; if (q.gi) defs.GI = 1; if (q.flare) defs.FLARE = 1; if (q.blur) defs.BLUR = 1; if (q.dof) defs.DOF = 1;
    this.comp = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tVol, tStreak; uniform float uGi;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec3 uDof; uniform vec4 uShift; uniform vec3 uEdge;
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
      vec3 ghost(vec2 uv, vec2 c, float r, vec3 col){ float d=length((uv-c)*vec2(uAsp,1.)); return col*((1.-smoothstep(r*.8,r,d))*.5+smoothstep(r*.6,r,d)*(1.-smoothstep(r,r*1.05,d))*.6); }
      void main(){
        vec2 uv=vUv; vec2 cc=uv-.5; float r2=dot(cc,cc);
        if (uShift.y>0.){ // heat shimmer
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
        c=clean(c,400.);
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
          // uDof.z > 0 keeps everything nearer than that sharp, for play
          float coc=uDof.z>0.?sat((z-uDof.z)/uDof.z)*uDof.y:sat(abs(z-uDof.x)/uDof.x-.25)*uDof.y;
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<${q.dof > 1 ? 16 : 8};i++){ float t=(float(i)+.5)/${q.dof > 1 ? 16 : 8}.; float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=uDof.z>0.?sat((z2-uDof.z)/uDof.z*2.):z2<z?sat(abs(z2-uDof.x)/uDof.x):1.;
              acc+=clean(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        c=clamp(c,0.,400.);
        #ifdef AO
        vec4 ao=texture2D(tAO,uv); float l0=luma(c);
        #ifdef GI
        vec3 albedo=mix(vec3(.5),c/(max(max(c.r,c.g),max(c.b,.02)))*.6,.6)*sat(.25+l0*3.);
        #endif
        c*=mix(ao.a,1.,min(sat(l0*.5-0.5)*.8+.2,1.));
        #ifdef GI
        c+=ao.rgb*albedo*uGi;
        #endif
        #endif
        c=fogged(c,uv);
        if (uShift.x>0.){ float l=luma(c); float fr=smoothstep(.05,.45,r2+(hash12(floor(uv*180.))-.5)*.08); c=mix(c, vec3(l)*vec3(.7,.9,1.25), uShift.x*.7)+vec3(.25,.35,.5)*fr*uShift.x*.5; }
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
        #ifdef VOL
        c+=texture2D(tVol,uv).rgb;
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
        gl_FragColor=vec4(c,${q.fxaa === false ? '1.' : 'luma(c)'});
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
    if (this.aoRT) for (const t of this.aoRT) t.setSize(Math.max(2, Math.ceil(w / this.aoDiv)), Math.max(2, Math.ceil(h / this.aoDiv)));
    if (this.volRT) for (const t of this.volRT) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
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
    if (this.volRT) {
      const u = this.vol.uniforms; u.uCamW.value.copy(cam.matrixWorld); u.uCamP.value.copy(cam.position); u.uTime.value = g.uTime.value;
      this.draw(this.vol, this.volRT[0]);
      this.volBlur.uniforms.tSrc.value = this.volRT[0].texture; this.volBlur.uniforms.uPx.value.set(1 / this.volRT[0].width, 1 / this.volRT[0].height);
      this.draw(this.volBlur, this.volRT[1]); g.tVol.value = this.volRT[1].texture;
    }
    if (this.q.fxaa === false) { this.draw(this.comp, null); return; }
    this.draw(this.comp, this.ldr);
    this.draw(this.fxaa, null);
  }

  dispose() {
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.volRT || [])]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.vol, this.volBlur, this.comp, this.fxaa]) m.dispose();
  }
}
