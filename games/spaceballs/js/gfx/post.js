// HDR post chain (adapted from X-Wing Squadron): depth fog, occlusion, contact shadows, bounce light, volumetric light,
// bloom, light shafts, depth of field, an ACES filmic grade, and the videotape, infrared and other channels of g.post.
import * as THREE from './three.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { noiseTexture } from './materials.js';
import { Meter } from './meter.js';
import { TAA } from './taa.js';

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return { mesh, cam, geo: g };
}

const HEAD = `precision highp float; varying vec2 vUv; ${COMMON}\n`;
export const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan; uniform vec2 uOff;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 vdir(vec2 uv){ return vec3((uv*2.-1.)*uTan+uOff, -1.); }
vec3 vpos(vec2 uv){ return vdir(uv)*linZ(texture2D(tDepth,uv).x); }
vec2 vuv(vec3 p){ return (p.xy/-p.z-uOff)/uTan*.5+.5; }
`;
const NORMAL = `
vec3 vnorm(vec2 uv, vec3 p, vec2 px){
  vec3 pr=vpos(uv+vec2(px.x,0)), pl=vpos(uv-vec2(px.x,0)), pu=vpos(uv+vec2(0,px.y)), pd=vpos(uv-vec2(0,px.y));
  vec3 dx = abs(pr.z-p.z)<abs(p.z-pl.z)? pr-p : p-pl; vec3 dy = abs(pu.z-p.z)<abs(p.z-pd.z)? pu-p : p-pd;
  vec3 c=cross(dx,dy); return dot(c,c)>1e-20?normalize(c):vec3(0.,0.,1.);
}
`;
// Light scattered toward the eye by lamps along a view ray, integrated in closed form.
const LAMPS = n => `
uniform vec4 uLamp[${n}]; uniform vec3 uLampC[${n}];
vec3 lamps(vec3 ro, vec3 rd, float dist){
  vec3 acc=vec3(0.);
  for(int i=0;i<${n};i++){
    vec4 L=uLamp[i]; if(L.w<=0.) continue;
    vec3 q=L.xyz-ro; float tc=dot(q,rd); float h2=max(dot(q,q)-tc*tc,0.); float R2=L.w*L.w;
    if(h2>=R2) continue;
    float half_=sqrt(R2-h2), a=max(tc-half_,0.), b=min(tc+half_,dist);
    if(b<=a) continue;
    float h=sqrt(h2+1.5);
    float I=(atan((b-tc)/h)-atan((a-tc)/h))/h;
    float win=1.-h2/R2; acc+=uLampC[i]*I*win*win;
  }
  return acc/(1.+luma(acc)*.02);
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
    this.giRT = q.gi && q.ao ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.volRT = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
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

    const NL = Math.max(1, Math.min(q.lights || 0, 6));
    this.air = {
      tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()),
      uSunW: U(new THREE.Vector3(0, 1, 0)), uSunL: U(new THREE.Color(0, 0, 0)), uAir: U(new THREE.Vector4(0, 60, 0, 0.05)), // density, reach, ground height, falloff
      uLamp: U(Array.from({ length: NL }, () => new THREE.Vector4())), uLampC: U(Array.from({ length: NL }, () => new THREE.Color())),
      uSunV: U(new THREE.Vector3(0, 1, 0)), uGI: U(new THREE.Vector3(0, 0, 0)), // contact shadow, bounce, lamp haze
      tNoise: U(noiseTexture()), uClock: U(0),
    };
    const CS = q.gi > 1 ? 10 : q.gi ? 6 : 0;
    this.ao = pass(DEPTH + NORMAL + `
      uniform vec2 uPx; uniform vec3 uSunV; uniform vec3 uGI;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 p=vpos(vUv); vec3 n=vnorm(vUv,p,uPx);
        float z=-p.z; float rad=clamp(z*.05,.35,8.);
        vec2 sr=rad/(z*uTan)*.5;
        float j=ign(gl_FragCoord.xy); float rot=j*6.283; float occ=0.;
        for(int i=0;i<10;i++){
          float t=(float(i)+.5)/10.; float a=rot+float(i)*2.4;
          vec2 o=vec2(cos(a),sin(a))*sr*t;
          vec3 s=vpos(vUv+o)-p; float l=length(s);
          occ+=max(dot(n,s)/max(l,1e-4)-.15,0.)*(1.-smoothstep(rad*.5,rad*1.5,l));
        }
        float ao=mix(sat(1.-occ/10.*2.4),1.,smoothstep(60.,160.,z));
        // contact shadow: a short march toward the sun through the depth buffer
        float cs=1.;
        #if ${CS} > 0
        if (uGI.x>0. && z<30. && dot(n,uSunV)>.05){
          float len=clamp(z*.06,.25,1.2), st=len/${CS}.;
          vec3 q0=p+n*(.02+z*.004)+uSunV*st*j;
          for(int i=0;i<${CS};i++){
            vec3 q=q0+uSunV*st*float(i);
            float dz=linZ(texture2D(tDepth,vuv(q)).x)+q.z;
            if(dz<-(.01+z*.002) && dz>-(.25+z*.02)){ cs=float(i)/${CS}.; break; }
          }
          cs=mix(1.,cs,uGI.x*(1.-smoothstep(18.,30.,z)));
        }
        #endif
        gl_FragColor=vec4(ao,cs,1.,1.);
      }`, { ...this.common, uPx: U(new THREE.Vector2()), uSunV: this.air.uSunV, uGI: this.air.uGI });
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

    // a lighter blur for the quarter-resolution passes
    this.softBlur = pass(DEPTH + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float z=linZ(texture2D(tDepth,vUv).x); vec4 s=texture2D(tSrc,vUv); float w=1.;
        for(int i=0;i<8;i++){
          float a=float(i)*.785+.39; vec2 uv=vUv+vec2(cos(a),sin(a))*uPx*(i%2==0?1.:1.8); float zz=linZ(texture2D(tDepth,uv).x);
          float k=exp(-abs(zz-z)/(z*.05+1e-3)); s+=texture2D(tSrc,uv)*k; w+=k;
        }
        gl_FragColor=s/w;
      }`, { ...this.common, tSrc: U(null), uPx: U(new THREE.Vector2()) });

    // One bounce of light gathered from what is on screen.
    const GS = q.gi > 1 ? 12 : 8;
    this.gi = pass(DEPTH + NORMAL + `
      uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        if (d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec3 p=vpos(vUv); vec3 n=vnorm(vUv,p,uPx*2.);
        float z=-p.z; float rad=clamp(z*.3,1.5,12.);
        vec2 sr=min(rad/(z*uTan)*.5,vec2(.25));
        float rot=ign(gl_FragCoord.xy)*6.283; vec3 acc=vec3(0.);
        for(int i=0;i<${GS};i++){
          float t=(float(i)+.5)/${GS}.; float a=rot+float(i)*2.4;
          vec2 uv=vUv+vec2(cos(a),sin(a))*sr*(.1+.9*t);
          if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) continue;
          float d2=texture2D(tDepth,uv).x; if(d2>=.99999) continue;
          vec3 s=vdir(uv)*linZ(d2)-p; float l=length(s)+1e-3;
          float k=sat(dot(n,s)/l-.1)*(1.-smoothstep(rad*.3,rad*1.6,l));
          vec3 c=texture2D(tSrc,uv).rgb; if(c.r==c.r&&c.g==c.g&&c.b==c.b) acc+=clamp(c,0.,4.)*k;
        }
        gl_FragColor=vec4(acc/${GS}.*3.*(1.-smoothstep(50.,120.,z)),1.);
      }`, { ...this.common, tSrc: U(this.scene.texture), uPx: U(new THREE.Vector2()) });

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

    // Volumetric light: march the view ray through the sun's shadow map, then add the haze around lamps.
    const VS = q.vol || 1;
    this.vol = pass(DEPTH + LAMPS(NL) + `
      #include <packing>
      uniform highp sampler2DShadow tShadow; uniform sampler2D tNoise, tRays; uniform mat4 uShadowM, uCamW; uniform vec3 uCamP, uSunW, uSunL, uGI; uniform vec4 uAir; uniform float uClock, uRaysOn;
      void main(){
        float d=texture2D(tDepth,vUv).x;
        vec3 vp=vdir(vUv)*linZ(d); float dist=d>=.99999?1e4:length(vp);
        vec3 rd=normalize(mat3(uCamW)*vp);
        vec3 acc=vec3(0.);
        if (uAir.x>0.){
          float len=min(dist,uAir.y), st=len/${VS}., j=ign(gl_FragCoord.xy), sum=0.;
          for(int i=0;i<${VS};i++){
            vec3 w=uCamP+rd*((float(i)+j)*st);
            vec4 sc=uShadowM*vec4(w,1.); vec3 s=sc.xyz/sc.w;
            float lit=1.;
            if(s.x>0.&&s.y>0.&&s.x<1.&&s.y<1.&&s.z<1.) lit=texture(tShadow,vec3(s.xy,s.z-.001));
            float h=exp(-max(w.y-uAir.z,0.)*uAir.w);
            float n=texture2D(tNoise,w.xz*.02+w.y*.013+uClock*.004).r;
            sum+=lit*h*(.5+n);
          }
          float mu=dot(rd,uSunW), g=.55;
          float ph=min((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5),6.)*.12+.12;
          acc+=uSunL*sum*st*uAir.x*ph;
        }
        if (uGI.z>0.) acc+=lamps(uCamP,rd,dist)*uGI.z;
        if (uRaysOn>0.) acc+=texture2D(tRays,vUv).rgb;
        if(!(acc.r==acc.r&&acc.g==acc.g&&acc.b==acc.b)) acc=vec3(0.);
        gl_FragColor=vec4(clamp(acc,0.,50.),1.);
      }`, { ...this.common, ...this.air, tRays: U(null), uRaysOn: U(0) });

    this.grade = {
      tSrc: U(this.scene.texture), tBloom: U(null), tAO: U(null), tRays: U(null), tStreak: U(null), tGI: U(null),
      ...this.common, uLamp: this.air.uLamp, uLampC: this.air.uLampC, uGI: this.air.uGI,
      uExp: U(1), uBloom: U(0.06), uTime: U(0), uAsp: U(1), uPx: U(new THREE.Vector2()),
      uSun: U(new THREE.Vector4(0, 0, 0, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
      uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)), uShadowTint: U(new THREE.Vector3(1, 1, 1)), uHighTint: U(new THREE.Vector3(1, 1, 1)),
      uLook: U(new THREE.Vector4(1, 1, 0.3, 0.02)), // saturation, contrast, vignette, grain
      uFx: U(new THREE.Vector4(0, 0, 0, 0)), // speed blur, damage, flash, fade
      uFx2: U(new THREE.Vector4(0.00025, 0, 0, 1)), // aberration, warp, streak, flare
      uFlashCol: U(new THREE.Color(1, 1, 1)),
      uCamW: U(new THREE.Matrix4()), uCamP: U(new THREE.Vector3()), uSunD: U(new THREE.Vector3(0, 1, 0)),
      uFog: U(new THREE.Vector4(0.5, 0.5, 0.5, 0)), uFogSun: U(new THREE.Vector4(0, 0, 0, 0.02)), uFogP: U(new THREE.Vector4(0, 1, 0, 0)),
      uFx3: U(new THREE.Vector4(0, 0, 0, 0)), // videotape, infrared, desaturate, whiteout
      uDof: U(new THREE.Vector3(10, 0, 0)), uShift: U(0), // uDof: focus distance, strength, 1 when only the distance softens
      uFilm: U(new THREE.Vector4(0.3, 0, 0, 0)), // halation, diffusion, blur reach in metres (0 = far only), vibrance
      uFx4: U(new THREE.Vector4(0, 0, 0, -1)), // sepia, plain desaturation, heat shimmer, 1 when these are fed directly
      uFx5: U(new THREE.Vector4(0, 0, 0, 0)), // extra aberration, extra exposure flash, extra bloom, speed streaks
      uTintFx: U(new THREE.Vector4(1, 1, 1, 0)), // coloured wash from effects
      uRoomLo: U(new THREE.Vector4()), uRoomHi: U(new THREE.Vector4()), // interior box; w: corner shade, falloff toward the ceiling
      uShock: U([0, 1, 2].map(() => new THREE.Vector4())), // screen x, y, radius, strength
      uMurk: U(new THREE.Vector4()), // weather closing in: colour and density per metre
      uWashFx: U(new THREE.Vector4()), // coloured light from effects over every surface; w on
      uVeil: U(new THREE.Vector2()), // distance of the effects drawn this frame, 1 when the scene's alpha records what they cover
      tNoise: this.air.tNoise,
      tMeter: U(null), uMeterOn: U(0),
      uTrim: U(new THREE.Vector4(1, 1, 1, 0)), uTrim2: U(new THREE.Vector4(1, 1, 1, 1)), // gain and black point; contrast, saturation, vignette, bloom
      uTone: U(new THREE.Vector4(0, 0, 0, 0)), uPivot: U(0.5), // toe, shoulder, vibrance, shadow desaturation
    };
    this.meter = q.meter ? new Meter(this, pass) : null; this.metering = null;
    this.taa = q.taa ? new TAA(this, pass) : null;
    const defs = {};
    if (q.bloom) defs.BLOOM = 1; if (q.ao) defs.AO = 1; if (q.rays || q.vol) defs.RAYS = 1; if (this.giRT) defs.GI = 1; if (!q.vol && q.lights) defs.HAZE = 1; defs.DOFN = q.dof > 1 ? 14 : q.dof ? 8 : 5; if (q.flare) defs.FLARE = 1; defs.BLURN = q.blur ? 8 : 5; if (q.bloom) defs.FILM = 1; if (q.dof || q.lights) defs.DOF = 1; if (this.meter) defs.METER = 1;
    this.comp = pass(DEPTH + (!q.vol && q.lights ? LAMPS(NL) : '') + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tStreak, tGI; uniform vec3 uGI;
      uniform float uExp,uBloom,uTime,uAsp; uniform vec2 uPx;
      uniform vec4 uSun,uLook,uFx,uFx2; uniform vec3 uSunCol,uLift,uGain,uShadowTint,uHighTint,uFlashCol;
      uniform mat4 uCamW; uniform vec3 uCamP,uSunD; uniform vec4 uFog,uFogSun,uFogP; uniform vec3 uDof; uniform float uShift; uniform vec4 uFx3;
      uniform vec4 uFilm,uFx4,uFx5,uTintFx,uRoomLo,uRoomHi; uniform vec4 uShock[3]; uniform sampler2D tNoise;
      uniform vec2 uVeil; uniform vec4 uWashFx, uMurk; float veil=0.;
      uniform sampler2D tMeter; uniform float uMeterOn; uniform vec4 uTrim, uTrim2, uTone; uniform float uPivot;
      vec3 fogged(vec3 c, vec2 uv){
        if (uFog.a<=0.) return c;
        float d=texture2D(tDepth,uv).x;
        float z=linZ(d); vec3 vp=vdir(uv)*z;
        vec3 rd=normalize(mat3(uCamW)*vp); float dist=length(vp);
        bool sky=d>=.99999;
        if (sky) dist=uFogP.w;
        float k=uFogSun.a; float h0=clamp((uCamP.y-uFogP.x)*k,-3.,30.); float dy=rd.y*dist*k;
        float integ=abs(dy)>1e-3?(1.-exp(-clamp(dy,-20.,40.)))/dy:1.;
        float amt=1.-exp(-max(uFog.a*exp(-h0)*integ*max(dist-uFogP.z,0.),0.));
        amt=min(amt,uFogP.y);
        if (sky) amt*=smoothstep(.45,-.02,rd.y);
        if (veil>0. && uVeil.x<dist) amt=mix(amt,min(1.-exp(-uFog.a*exp(-h0)*max(uVeil.x-uFogP.z,0.)),uFogP.y),veil);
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
        for(int i=0;i<3;i++){ vec4 S=uShock[i]; if(S.w<=0.) continue;
          vec2 o=(uv-S.xy)*vec2(uAsp,1.); float l=length(o)+1e-4; float w=(l-S.z)/(.03+S.z*.25);
          uv-=o/l*vec2(1./uAsp,1.)*exp(-w*w)*w*S.w; }
        if(uFx4.z>0.){ vec2 n=texture2D(tNoise,vec2(uv.x*uAsp*1.5,uv.y*2.-uTime*.25)).rg-.5; uv+=n*.006*uFx4.z*smoothstep(.75,.35,uv.y); }
        float warp=uFx2.y;
        if(warp>0.) uv=mix(uv,.5+cc*(1.-warp*1.2*(1.-r2*2.)),1.);
        vec4 src=texture2D(tSrc,uv); vec3 c=src.rgb;
        if(uVeil.y>0.) veil=sat(1.-src.a);
        float caK=uFx2.x*8.+uFx5.x+warp*.12;
        #ifndef FLARE
        caK=uFx5.x+warp*.12;
        #endif
        vec2 ca=cc*r2*caK;
        if(dot(ca,ca)>1e-9){ vec3 cr=texture2D(tSrc,uv-ca).rgb, cb=texture2D(tSrc,uv+ca).rgb;
          c = caK>.01 ? vec3(cr.r,c.g,cb.b) : vec3(clamp(cr.r,c.r*.8,c.r*1.25+.01),c.g,clamp(cb.b,c.b*.8,c.b*1.25+.01)); }
        float bl=uFx.x+warp*1.4;
        if (bl>.001){
          float d=texture2D(tDepth,uv).x; float z=linZ(d);
          float reach=uFilm.z>0.?uFilm.z:12.;
          float k=bl*smoothstep(.015,.3,r2)*smoothstep(reach,reach*3.,z);
          if (k>.001){ vec3 acc=c; float j=ign(gl_FragCoord.xy);
            for(int i=1;i<BLURN;i++){ vec2 s=uv-cc*k*(float(i)+j)/float(BLURN); acc+=min(texture2D(tSrc,s).rgb,30.); }
            c=acc/float(BLURN); }
        }
        #ifdef DOF
        if (uDof.y>.001){
          float z=linZ(texture2D(tDepth,uv).x);
          if(veil>0.) z=mix(z,min(z,uVeil.x),veil);
          float both=sat(abs(z-uDof.x)/uDof.x-.25), beyond=smoothstep(uDof.x,uDof.x*5.,z);
          float coc=mix(both,beyond,uDof.z)*uDof.y;
          if (coc>.02){ vec3 acc=c; float wsum=1.; float rot=ign(gl_FragCoord.xy)*6.283;
            for(int i=0;i<DOFN;i++){ float t=(float(i)+.5)/float(DOFN); float a=rot+float(i)*2.4;
              vec2 o=vec2(cos(a),sin(a))*sqrt(t)*coc*.012*vec2(1./uAsp,1.);
              float z2=linZ(texture2D(tDepth,uv+o).x); float w=z2<z?mix(sat(abs(z2-uDof.x)/uDof.x),smoothstep(uDof.x,uDof.x*5.,z2),uDof.z):1.;
              acc+=min(texture2D(tSrc,uv+o).rgb,20.)*w; wsum+=w; }
            c=acc/wsum; }
        }
        #endif
        if (!(c.r==c.r && c.g==c.g && c.b==c.b)) c=vec3(0.);
        c=clamp(c,0.,400.);
        #ifdef AO
        vec2 occ=mix(texture2D(tAO,uv).rg,vec2(1.),veil); float lc=luma(c);
        #ifdef GI
        // without the albedo, guess it from the hue and brightness on screen
        vec3 alb=mix(vec3(.3),c/(lc+.02)*.3,.6)*(.6+.8*sat(lc*2.));
        vec3 bounce=texture2D(tGI,uv).rgb*alb*uGI.y*occ.r*(1.-veil);
        #endif
        c*=mix(occ.r,1.,sat(lc*.5-0.5)*.8+.25);
        c*=mix(occ.g,1.,sat(lc*.5-1.5));
        #ifdef GI
        c+=bounce;
        #endif
        #endif
        if (uRoomLo.w>0.||uRoomHi.w>0.){
          // shade where the walls of a room meet floor and ceiling, and light falling away overhead
          float d=texture2D(tDepth,uv).x;
          if (d<.99999){
            vec3 w=uCamP+mat3(uCamW)*(vdir(uv)*linZ(d));
            vec3 lo=w-uRoomLo.xyz, hi=uRoomHi.xyz-w, ext=uRoomHi.xyz-uRoomLo.xyz;
            vec3 m=min(lo,hi); float inside=step(-.5,min(m.x,min(m.y,m.z)));
            float reach=clamp(min(ext.x,min(ext.y,ext.z))*.35,.4,2.5);
            vec3 k=1.-smoothstep(vec3(0.),vec3(reach),max(m,0.));
            float second=max(min(k.x,k.y),min(max(k.x,k.y),k.z)); // nearness to two faces at once
            float occ=1.-second*second*uRoomLo.w;
            float fall=1.-uRoomHi.w*smoothstep(.5,1.,lo.y/max(ext.y,.1));
            float keep=smoothstep(.8,2.5,max(c.r,max(c.g,c.b)));
            c*=mix(1.,occ*fall,inside*(1.-keep)*(1.-veil));
          }
        }
        if(uWashFx.w>0.){ float d=texture2D(tDepth,uv).x; float lw=luma(c);
          // without the albedo, guess it from what is on screen
          c+=uWashFx.rgb*(vec3(.12)+min(c/(lw+.05),vec3(2.5))*.35*sat(lw*3.))*(1.-step(.99999,d))*(1.-veil); }
        c=fogged(c,uv);
        if(uMurk.w>0.){ float d=texture2D(tDepth,uv).x; vec3 vp=vdir(uv)*linZ(d); float dist=d>=.99999?400.:length(vp);
          float up=normalize(mat3(uCamW)*vp).y; c=mix(c,uMurk.rgb,min(.92,1.-exp(-uMurk.w*max(dist-1.5,0.)))*(d>=.99999?mix(1.,.75,sat(up)):1.)); }
        #ifdef HAZE
        if (uGI.z>0.){ float d=texture2D(tDepth,uv).x; vec3 vp=vdir(uv)*linZ(d);
          c+=lamps(uCamP,normalize(mat3(uCamW)*vp),d>=.99999?1e4:length(vp))*uGI.z; }
        #endif
        if (uShift>0.){ float l=luma(c); c=mix(c, vec3(l)*vec3(1.15,.95,.7)+vec3(.02,.01,0.), uShift*.75); }
        #ifdef BLOOM
        vec3 bloom=texture2D(tBloom,uv).rgb;
        c+=bloom*(uBloom*uTrim2.w+uFx5.z);
        // halation: the warm fringe film stock throws around hard highlights
        c+=max(luma(texture2D(tStreak,uv).rgb)-.15,0.)*vec3(1.,.32,.12)*uFilm.x*.05;
        #ifdef FLARE
        if (uFx2.z>0.){ vec3 s=vec3(0.);
          for(int i=-6;i<=6;i++){ float f=float(i); s+=max(texture2D(tStreak,uv+vec2(f*.018,0)).rgb-1.5,0.)*exp(-abs(f)*.35); }
          c+=luma(s)*vec3(.45,.65,1.)*uFx2.z*.08; }
        #endif
        #endif
        #ifdef RAYS
        c+=texture2D(tRays,uv).rgb*(1.-veil*.7);
        #endif
        #ifdef FLARE
        if (uSun.z>0. && uFx2.w>0.){
          float vis=sunVis()*uSun.z*uFx2.w;
          if (vis>0.){
            vec2 sp=uSun.xy; vec2 ax=vec2(.5)-sp; vec2 d=(uv-sp)*vec2(uAsp,1.);
            float dl=length(d);
            vec3 f=uSunCol*(exp(-dl*6.)*.14+exp(-dl*24.)*.45);
            f+=vec3(.5,.7,1.)*exp(-abs(d.y)*90.)*exp(-abs(d.x)*2.2)*.5;
            float ang=atan(d.y,d.x); f+=uSunCol*pow(.5+.5*sin(ang*6.+.3),40.)*exp(-dl*9.)*.16;
            f+=ghost(uv,sp+ax*.55,.05,vec3(.3,.5,1.)*.05);
            f+=ghost(uv,sp+ax*.9,.09,vec3(.4,1.,.6)*.025);
            f+=ghost(uv,sp+ax*1.35,.035,vec3(1.,.6,.3)*.07);
            f+=ghost(uv,sp+ax*1.7,.16,vec3(.5,.4,1.)*.02);
            f+=ghost(uv,sp+ax*2.2,.07,vec3(.3,.8,1.)*.04);
            c+=f*vis;
          }
        }
        #endif
        if(uFx5.w>0.){ // speed lines rushing out from the vanishing point
          vec2 q=cc*vec2(uAsp,1.); float a=atan(q.y,q.x)/6.2832+.5; float l=length(q);
          float id=floor(a*180.); float h=hash12(vec2(id,3.));
          float run=fract(l*1.2-uTime*(1.5+h*2.)+h*7.);
          float line=step(.82,h)*smoothstep(.5,.0,abs(fract(a*180.)-.5))*smoothstep(0.,.1,run)*smoothstep(.5,.1,run);
          c+=vec3(.8,.9,1.)*line*smoothstep(.3,.8,l)*uFx5.w*.5;
        }
        c*=uExp;
        #ifdef METER
        if(uMeterOn>0.) c*=exp2(texture2D(tMeter,vec2(.5)).x);
        #endif
        c*=uTrim.rgb;
        // a flash mostly lifts exposure, so black space doesn't turn grey
        float fl=uFx.z+uFx5.y;
        c=c*(1.+uFlashCol*fl*5.)+uFlashCol*vec3(1.,.8,.6)*fl*.08;
        if(uTintFx.w>0.) c=mix(c,c*uTintFx.rgb+uTintFx.rgb*.01,uTintFx.w);
        // grade in scene light
        float L=luma(c);
        c*=mix(uShadowTint,uHighTint,smoothstep(.02,1.2,L));
        c*=uGain;
        float hdrL=luma(c);
        float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
        float satK=uLook.x*uTrim2.y*(1.+uTone.z*(1.-sat(chroma/max(hdrL,.02)*.6)))*mix(1.-uTone.w,1.,smoothstep(0.,.08,hdrL));
        c=mix(vec3(hdrL),c,satK); c=max(c,0.);
        // a soft shoulder ahead of the curve keeps bright walls and cloth from clipping
        if(uTone.y>0.){ float m=max(c.r,max(c.g,c.b)); if(m>1.){ float e=m-1.; c*=(1.+e/(1.+e*uTone.y))/m; } }
        c=aces(c);
        // vignette
        float vg=smoothstep(.85,.15,length(cc*vec2(1.,.85))*1.1);
        c*=mix(1.,vg,sat(uLook.z*uTrim2.z));
        // damage pulse at the edges
        if(uFx.y>0.){ float edge=smoothstep(.06,.45,r2); c=mix(c,vec3(luma(c)),sat(uFx.y)*.35); c=mix(c,vec3(.55,.03,.015),sat(uFx.y*edge*1.1)); }
        c=toSRGB(c);
        float con=uLook.y*uTrim2.x;
        // contrast around the middle grey of the place
        float piv=uPivot;
        c=sat3((c-piv)*con+piv);
        float toe=uTone.x+uTrim.w;
        if(toe!=0.) c=toe>0.?max(c-toe,0.)/(1.-toe):c*(1.+toe)-toe;
        c=uLift+c*(1.-uLift);
        // film grain: clumped a little, strongest in the mid tones, renewed 24 times a second
        float fr=floor(uTime*24.);
        vec2 gp=gl_FragCoord.xy;
        float gr=(hash12(gp+mod(fr,97.)*31.7)+hash12(floor(gp*.5)+mod(fr,89.)*17.3)-1.)*uLook.w;
        float gl=luma(c);
        c+=gr*(.35+.65*(1.-abs(gl*2.-1.)));
        if(uFx3.y>0.){
          // infrared: the red scope of the cockpit. Depth and edges keep dark places readable.
          float d=texture2D(tDepth,uv).x; float z=linZ(d);
          float zx=linZ(texture2D(tDepth,uv+vec2(uPx.x*1.5,0.)).x), zy=linZ(texture2D(tDepth,uv+vec2(0.,uPx.y*1.5)).x);
          float edge=sat((abs(zx-z)+abs(zy-z))/z*6.-.15);
          float near=d>=.99999?0.:exp(-z/max(uDof.x*6.,40.));
          float heat=sat(pow(sat(hdrL*1.1),.7)*.8+near*.14+edge*.3+smoothstep(1.5,6.,hdrL)*.35);
          heat=mix(heat,heat*heat*(3.-2.*heat),.6);
          vec3 t=mix(vec3(.03,0.,0.),vec3(.5,.02,.015),smoothstep(0.,.4,heat));
          t=mix(t,vec3(.95,.16,.1),smoothstep(.35,.75,heat));
          t=mix(t,vec3(1.,.62,.5),smoothstep(.75,1.,heat));
          t*=.9+.1*sin(vUv.y/uPx.y*1.6);
          t+=(hash12(gp+fract(uTime)*91.)-.5)*.06*vec3(1.,.4,.3);
          t*=1.-.5*smoothstep(.15,.5,r2);
          c=mix(c,t,sat(uFx3.y));
        }
        bool fed=uFx4.w>0.;
        float desat=fed?uFx4.y:uFx3.z;
        if(desat>0.){ float l=luma(c); c=mix(c,vec3(l),sat(desat)); }
        if(fed&&uFx4.x>0.){
          float l=luma(c); l=mix(l,l*l*(3.-2.*l),.5);
          vec3 s=mix(vec3(.13,.08,.04),vec3(.62,.46,.3),smoothstep(0.,.55,l)); s=mix(s,vec3(1.,.93,.8),smoothstep(.5,1.,l));
          s*=1.-.45*smoothstep(.1,.5,r2); s*=.97+.03*hash12(vec2(fr,1.));
          c=mix(c,s,sat(uFx4.x));
        }
        if(uFx3.w>0.){ float w=sat(uFx3.w); c=mix(c*(1.+w*1.5),vec3(1.,.99,.97),w*w*(3.-2.*w)); c=min(c,1.); }
        c*=1.-uFx.w;
        gl_FragColor=vec4(c,luma(c));
      }`, this.grade, { defines: defs });

    // Videotape: soft luma with ringing, smeared and delayed chroma, wobbling lines, tracking tears and head-switching noise.
    this.tape = pass(`
      uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK, uTime, uAsp;
      vec3 yiq(vec3 c){ return mat3(.299,.596,.211,.587,-.274,-.523,.114,-.322,.312)*c; }
      vec3 rgb(vec3 c){ return mat3(1.,1.,1.,.956,-.272,-1.106,.621,-.647,1.703)*c; }
      void main(){
        float k=sat(uK), t=uTime, fr=floor(t*30.);
        float lines=240.; float ln=floor(vUv.y*lines);
        vec2 uv=vUv;
        // a tracking band rolls through when the tape is abused
        float roll=fract(t*.23);
        float band=smoothstep(.07,0.,abs(vUv.y-(1.-roll)))*smoothstep(.15,.7,k);
        float band2=smoothstep(.025,0.,abs(vUv.y-fract(1.4-roll*1.7)))*smoothstep(.5,1.,k);
        float head=smoothstep(.035,0.,vUv.y);
        float jit=(hash12(vec2(ln,fr))-.5)*.0016 + sin(vUv.y*9.+t*3.)*.0007;
        jit+=(hash12(vec2(ln,fr+7.))-.5)*.05*(band+band2);
        jit+=head*.03*(.5+.5*sin(t*20.+ln));
        jit+=smoothstep(.97,1.,vUv.y)*.006; // flagging at the top
        uv.x+=jit*k;
        float px=1./420.;
        float y0=yiq(texture2D(tSrc,uv).rgb).x;
        float yl=yiq(texture2D(tSrc,uv-vec2(px,0.)).rgb).x, yr=yiq(texture2D(tSrc,uv+vec2(px,0.)).rgb).x;
        float yw=yiq(texture2D(tSrc,uv-vec2(px*3.,0.)).rgb).x;
        float Y=(y0*.5+(yl+yr)*.25); Y+=(Y-yw)*.35; // edge ringing
        vec2 iq=vec2(0.);
        for(int i=0;i<6;i++){ iq+=yiq(texture2D(tSrc,uv-vec2((float(i)*1.6+1.)*px,0.)).rgb).yz; }
        iq/=6.;
        iq*=.85; iq+=(vec2(hash12(vec2(floor(uv.x*60.),ln+fr*3.)),hash12(vec2(floor(uv.x*50.)+9.,ln+fr)))-.5)*.05;
        Y+=(hash12(vec2(floor(uv.x*400.),ln+fr*11.))-.5)*.07;
        // dropouts
        float seg=floor(uv.x*12.+hash12(vec2(ln,fr))*5.);
        float drop=step(.9985-k*.002,hash12(vec2(seg+ln*13.,fr)));
        Y+=drop*.5;
        float snow=hash12(vec2(floor(uv.x*300.),ln*1.7+fr*5.));
        Y=mix(Y,snow,sat((band+band2)*.75*step(.35,snow)));
        Y=mix(Y,snow*.6,head*.6);
        Y=.04+Y*.95;
        vec3 o=sat3(rgb(vec3(Y,iq)));
        o*=vec3(1.03,1.,.97);
        o*=.93+.07*sin(vUv.y*lines*6.2832);
        vec2 cc=vUv-.5; o*=1.-.35*smoothstep(.12,.5,dot(cc,cc));
        vec3 src=texture2D(tSrc,vUv).rgb;
        gl_FragColor=vec4(mix(src,o,smoothstep(0.,.35,k)),1.);
      }`, { tSrc: U(this.ldr.texture), uPx: U(new THREE.Vector2()), uK: U(0), uTime: this.grade.uTime, uAsp: this.grade.uAsp });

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

  // W, H: the size of the finished picture when the scene is drawn smaller and upscaled.
  setSize(w, h, W = w, H = h) {
    this.w = w; this.h = h; this.W = W; this.H = H;
    this.scene.setSize(w, h); this.ldr.setSize(W, H);
    this.taa?.setSize(w, h, W, H);
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    if (this.aoRT) for (const t of this.aoRT) t.setSize(w >> 1, h >> 1);
    if (this.rayRT) this.rayRT.setSize(w >> 2, h >> 2);
    if (this.giRT) for (const t of this.giRT) t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    if (this.volRT) { const k = this.q.vol > 20 ? 1 : 2; for (const t of this.volRT) t.setSize(Math.max(2, w >> k), Math.max(2, h >> k)); }
    this.grade.uAsp.value = w / h; this.grade.uPx.value.set(1 / W, 1 / H);
    this.fxaa.uniforms.uPx.value.set(1 / W, 1 / H);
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
    const e = cam.projectionMatrix.elements; this.common.uOff.value.set(e[8] / e[0], e[9] / e[5]);
    let src = this.scene;
    if (this.taa) {
      if (this.taa.pending) { this.taa.pending = false; this.taa.run(cam, g.uExp.value, this.taa.shutter, g.uVeil.value.y > 0); }
      if (this.taa.quiet) return;
      if (this.taa.out) src = this.taa.out;
      g.tSrc.value = src.texture; this.gi.uniforms.tSrc.value = src.texture;
      this.fxaa.uniforms.uOn.value = 0;
    }
    if (this.aoRT) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
      g.tAO.value = this.aoRT[1].texture;
    }
    if (this.giRT && this.eased) { if (g.tGI.value) { r.setRenderTarget(this.giRT[1]); r.setClearColor(0, 1); r.clear(); g.tGI.value = null; } }
    else if (this.giRT) {
      this.gi.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.gi, this.giRT[0]);
      this.softBlur.uniforms.tSrc.value = this.giRT[0].texture; this.softBlur.uniforms.uPx.value.set(1.5 / this.giRT[0].width, 1.5 / this.giRT[0].height); this.draw(this.softBlur, this.giRT[1]);
      g.tGI.value = this.giRT[1].texture;
    }
    if (this.mips.length) {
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
    let rays = false;
    if (this.rayRT) {
      const u = this.rays.uniforms; u.tSrc.value = (this.taa?.out || this.scene).texture; u.uAsp.value = this.w / this.h;
      u.uSun.value.set(g.uSun.value.x, g.uSun.value.y, g.uSun.value.z * g.uSun.value.w);
      rays = u.uSun.value.z > 0.001;
      if (rays) this.draw(this.rays, this.rayRT);
      else if (!this.volRT) { r.setRenderTarget(this.rayRT); r.setClearColor(0, 1); r.clear(); }
      g.tRays.value = this.rayRT.texture;
    }
    if (this.volRT) {
      const u = this.vol.uniforms; u.tRays.value = rays ? this.rayRT.texture : null; u.uRaysOn.value = rays ? 1 : 0;
      this.draw(this.vol, this.volRT[0]);
      this.softBlur.uniforms.tSrc.value = this.volRT[0].texture; this.softBlur.uniforms.uPx.value.set(1.2 / this.volRT[0].width, 1.2 / this.volRT[0].height); this.draw(this.softBlur, this.volRT[1]);
      g.tRays.value = this.volRT[1].texture;
    }
    const M = this.metering;
    if (this.meter && M?.m) { g.tMeter.value = this.meter.run(this.scene.texture, M.exp || g.uExp.value, M.m, M.dt, M); g.uMeterOn.value = 1; M.dt = 0; M.cut = false; }
    else g.uMeterOn.value = 0;
    const dof = g.uDof.value.y; if (this.eased && g.uDof.value.z > 0.5) g.uDof.value.y = 0;
    const tape = g.uFx3.value.x;
    if (this.q.fxaa === false && tape <= 0) { this.draw(this.comp, null); g.uDof.value.y = dof; return; }
    this.draw(this.comp, this.ldr); g.uDof.value.y = dof;
    if (tape > 0) { this.tape.uniforms.uK.value = tape; this.draw(this.tape, null); return; }
    this.draw(this.fxaa, null);
  }

  dispose() {
    this.meter?.dispose(); this.taa?.dispose();
    for (const t of [this.scene, this.ldr, ...this.mips, ...(this.aoRT || []), ...(this.giRT || []), ...(this.volRT || []), this.rayRT]) t?.dispose();
    for (const m of [this.down, this.up, this.ao, this.aoBlur, this.softBlur, this.gi, this.vol, this.rays, this.comp, this.fxaa, this.tape]) m.dispose();
  }
}
