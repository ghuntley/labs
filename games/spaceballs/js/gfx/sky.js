// Sky dome: photographed skies, deep starfields, a sun, moons, planets and distant battles.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { SKIES2 } from './baked2.js';
import { tex } from '../app/assets.js';
import { noiseTexture } from './materials.js';
import { rng } from '../core/util.js';

Object.assign(SKIES, SKIES2);

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tGal;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uWar, uSeed, uFlash, uSat;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2, uBand, uGlowH;
uniform mat3 uGalM;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun, 3 eclipse, 4 banded giant, 5 ringed giant)
uniform vec4 uSunP;      // disc size, disc gain, glow, unused
uniform vec4 uSpace;     // sun strength, nebula strength, horizon glow, unused
uniform vec4 uPolar, uPolarH; // a polarizing filter over a clear sky: zenith colour and strength, horizon colour

float fbm(vec2 p){ return texture2D(tNoise,p).r*.55+texture2D(tNoise,p*2.7+.3).g*.3+texture2D(tNoise,p*7.1+.6).b*.15; }
vec2 oct(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); return d.xz; }

vec3 galaxy(vec3 d){
  vec3 g=uGalM*d;
  vec2 uv=vec2(atan(g.z,g.x)/6.2832+.5, asin(clamp(g.y,-1.,1.))/3.14159+.5);
  vec3 m=textureLod(tGal,uv,uCapture*3.).rgb; m*=m;
  m.gb=m.gb*m.gb*1.6+m.gb*.25;
  return (uBand*m.r + (uNeb1*m.g + uNeb2*m.b)*uSpace.y);
}
// A star seen from vacuum: limb-darkened disc, tight corona, a long faint glare.
vec3 sunSpace(vec3 d){
  float sd=dot(d,uSunDir); if(sd<0.||uSpace.x<=0.) return vec3(0.);
  float a=sqrt(max(2.-2.*sd,0.)); // chord, close to the angle
  float R=.011;
  float disc=smoothstep(R,R*.86,a);
  float limb=.55+.45*sqrt(sat(1.-a*a/(R*R)));
  float cor=exp(-max(a-R,0.)*110.)*2. + .0005/(a*a+.0005)*1.2 + exp(-a*9.)*.025;
  vec3 c=uSunCol*(disc*limb*60.*(1.-uCapture)+cor*mix(1.,.5,uCapture));
  return c*uSpace.x;
}
vec3 space(vec3 d){ return galaxy(d); }
vec3 photo(vec3 d){
  float az=atan(d.z,d.x)-uRot;
  vec2 uv=vec2(az/6.2832+.5, clamp(asin(clamp(d.y,0.,1.))/1.5708,.004,.996));
  vec3 c=textureLod(tSky,uv,uCapture*3.).rgb; c=c*c*uRange;
  return mix(vec3(luma(c)),c,uSat);
}
float crater(vec2 p){
  vec2 i=floor(p), f=fract(p); float h=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 o=vec2(float(x),float(y)); vec3 r=hash33(vec3(i+o,7.));
    float R=.15+r.z*.35; float q=length(o+r.xy-f)/R;
    h+= -smoothstep(1.,.3,q)*.6 + exp(-(q-1.)*(q-1.)*12.)*.35;
  }
  return h;
}
vec3 bodies(vec3 c, vec3 d){
  for(int i=0;i<3;i++){
    vec4 B=uBody[i]; if(B.w<=0.) continue;
    float cs=dot(d,B.xyz); float r=B.w;
    vec3 col=uBodyC[i].rgb; float kind=uBodyC[i].w;
    float ang=acos(clamp(cs,-1.,1.));
    if(kind>1.5&&kind<3.5){ // a swollen sun, or an eclipse when kind>2.5
      float disc=smoothstep(r,r*.97,ang);
      if(kind>2.5){ float cor=exp(-max(ang-r,0.)/r*2.2)*step(r*.98,ang); float rim=exp(-abs(ang-r)/r*18.); c=mix(c,vec3(.01,.008,.01),disc)+col*(cor*1.6+rim*4.)*(.7+.8*fbm(vec2(atan(d.y-B.y,d.x-B.x)*.5,uTime*.01))); }
      else c=mix(c,col*3.,disc)+col*exp(-ang/r*.9)*.5;
      continue;
    }
    bool giant=kind>3.5, ringed=kind>4.5;
    if(ang<r*(ringed?2.4:1.3)){
      vec3 up=abs(B.y)>.98?vec3(1.,0.,0.):vec3(0.,1.,0.);
      vec3 t=normalize(cross(B.xyz,up)); vec3 b=cross(t,B.xyz);
      vec2 q=vec2(dot(d,t),dot(d,b))/sin(r); float l=length(q);
      vec2 L2=vec2(dot(uSunDir,t),dot(uSunDir,b));
      float side=sat(.35+dot(q/max(l,1e-3),L2)*.9-dot(uSunDir,B.xyz)*.4);
      bool air=kind>.5;
      vec3 atm=giant?col:mix(col,vec3(.25,.5,1.),.6);
      vec3 ring=vec3(0.); float ringA=0.; bool front=false;
      if(ringed){
        vec2 rq=mat2(.94,.34,-.34,.94)*q; rq.y/=.28; float rl=length(rq);
        ringA=smoothstep(1.35,1.45,rl)*smoothstep(2.25,2.15,rl)*(.45+.55*texture2D(tNoise,vec2(rl*.7,.3)).r)*step(.03,abs(rl-1.85));
        ring=mix(col,vec3(.8,.75,.7),.5)*(.25+.6*side); front=rq.y<0.;
        if(!front) c=mix(c,ring,ringA*.85);
      }
      float halo=exp(-max(l-1.,0.)*(air?16.:30.))*(air?.9:.06)*side;
      if(l<1.){
        float z=sqrt(1.-l*l);
        vec3 n=normalize(t*q.x+b*q.y-B.xyz*z);
        float nl=dot(n,uSunDir);
        float lit=air?smoothstep(-.12,.9,nl):sat(nl*1.15);
        vec2 su=vec2(atan(q.x,z+.3),q.y)*.35+float(i)*.37+uSeed;
        float f=fbm(su);
        vec3 s;
        if(giant){
          vec2 gq=mat2(.94,.34,-.34,.94)*q;
          float w=fbm(vec2(atan(gq.x,z+.3)*.5,gq.y*2.)+su)*.25;
          float bands=.5+.5*sin((gq.y+w)*14.+sin(gq.y*5.)*2.);
          s=mix(col*.55,mix(col,vec3(1.,.95,.85),.45),bands)*(.85+.3*f);
        } else if(air){
          float land=smoothstep(.5,.55,f);
          s=mix(col*.3,mix(vec3(.32,.3,.2),col,.25)*(.7+.6*fbm(su*4.)),land);
          float cl=smoothstep(.5,.72,fbm(su*vec2(1.2,2.6)+.2+f*.2));
          s=mix(s,vec3(.95),cl*.85);
        } else {
          vec2 cp=vec2(atan(q.x,z),q.y)*4.+float(i)*9.;
          float h=crater(cp)+crater(cp*2.7)*.5, h2=crater(cp+L2*.06)+crater(cp*2.7+L2*.1)*.5;
          s=col*(.6+.6*smoothstep(.35,.65,f))*(.85+.3*texture2D(tNoise,su*3.).b);
          lit*=clamp(1.+(h-h2)*2.5,.3,1.6);
        }
        vec3 o=s*lit*(uSunCol*.6+.35);
        if(air) o+=atm*pow(l,3.5)*(.15+1.1*sat(nl+.3))*(uSunCol*.5+.3);
        float edge=smoothstep(1.,.985,l);
        c = uMode>.5 ? mix(c,o,edge) : c+o*edge*.6;
      }
      c+=atm*halo*step(1.,l)*.6;
      if(front) c=mix(c,ring,ringA*.85);
    }
  }
  return c;
}
vec3 war(vec3 d){
  vec3 c=vec3(0.);
  for(int i=0;i<14;i++){
    float fi=float(i); if(fi>6.+uWar*7.) break;
    float per=2.5+hash12(vec2(fi,1.))*4.; float tt=uTime/per+fi*.37; float k=floor(tt); float ph=fract(tt);
    vec3 h=hash33(vec3(fi,k,3.));
    float az=h.x*6.2832, el=.12+h.y*.6;
    vec3 p=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
    float a=length(d-p);
    vec3 col=h.z<.3?vec3(.4,1.,.5):h.z<.55?vec3(.7,.4,1.):h.z<.8?vec3(1.,.55,.2):vec3(.6,.8,1.);
    float life=exp(-ph*5.)*smoothstep(0.,.03,ph);
    float sz=.01+h.z*.03;
    c+=col*life*(exp(-a*a/(sz*sz*(.3+ph*3.)))*6.+exp(-a*12.)*.25);
    c+=col*smoothstep(.004,0.,abs(a-ph*.12*h.z))*(1.-ph)*.6;
    // lance trails
    vec3 q=normalize(p+vec3(h.y-.5,.3,h.x-.5)*.8);
    vec3 nn=normalize(cross(p,q)); float off=abs(dot(d,nn));
    float along=dot(normalize(d-nn*dot(d,nn)),p); float span=dot(p,q);
    if(along>span && dot(cross(p,d),nn)>0. && h.z>.4){ float u=(1.-along)/(1.-span); c+=vec3(.7,.85,1.)*smoothstep(.0025,0.,off)*smoothstep(.25,0.,abs(u-ph*1.5)) *2.; }
  }
  return c;
}
void main(){
  vec3 d=normalize(vDir); vec3 c;
  if(uMode<.5){
    c=photo(d)*uTint*uGain;
    if(uPolar.w>0.&&uCapture<.5){ // hold the blue down to the horizon, as a polarizer does; the light on the scene is untouched
      float h=pow(sat(d.y),.55); vec3 p=mix(uPolarH.rgb,uPolar.rgb,h);
      p*=.85+.3*sat(luma(c)/max(luma(p)*2.5,.01));
      c=mix(c,p,uPolar.w);
    }
    if(uSpace.y>0.) c+=galaxy(d)*smoothstep(.02,.35,d.y);
    c+=uGlowH*exp(-max(d.y,0.)*uSpace.z);
    c=bodies(c,d);
    float sd=max(dot(d,uSunDir),0.);
    if(uCapture<.5) c+=uSunCol*uSunP.y*smoothstep(1.-uSunP.x,1.-uSunP.x*.6,sd);
    c+=uSunCol*uSunP.z*(pow(sd,8.)*.3+pow(sd,64.)*.5);
    if(uWar>0.&&uCapture<.5) c+=war(d)*smoothstep(.02,.15,d.y);
    c=mix(c,uGround,smoothstep(0.,-.08,d.y));
  } else if(uMode<1.5){
    c=space(d)*uGain; c=bodies(c,d);
    c+=sunSpace(d);
    if(uWar>0.&&uCapture<.5) c+=war(vec3(d.x,abs(d.y),d.z));
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.){ vec2 uv=d.xz/(abs(d.y)+.15); c*=.75+.5*fbm(uv*.15+uTime*.01); c+=uSunCol*.15*pow(fbm(vec2(atan(d.z,d.x)*2.,uTime*.02)),3.)*sat(d.y+.3)*uStars; }
    c+=uGlowH*exp(-abs(d.y)*uSpace.z);
    c=bodies(c,d);
  } else if(uMode<3.5){ // datumplane
    c=mix(uHor,uZen,pow(abs(d.y),.5));
    vec2 uv=vec2(atan(d.z,d.x)/6.2832*8.,d.y*2.);
    float n=fbm(uv*.5+vec2(0.,uTime*.02));
    c+=uNeb1*pow(sat(n*1.5-.5),4.)*3.*(.6+.4*sin(uTime*7.+n*20.));
    vec2 g=abs(fract(vec2(uv.x*6.,d.y*24.))-.5); c+=uNeb2*smoothstep(.47,.5,max(g.x,g.y))*.25;
  } else { // photographed interior, for lighting only
    vec2 uv=vec2((atan(d.z,d.x)-uRot)/6.2832+.5, asin(clamp(d.y,-1.,1.))/3.14159+.5);
    c=textureLod(tSky,uv,2.).rgb; c=c*c*uRange;
    c=mix(vec3(luma(c)),c,uSat)*uTint*uGain;
  }
  c+=uFlash*vec3(.7,.75,1.)*(uMode<.5?.6:.2);
  gl_FragColor=vec4(c,1.);
}`;

// Stars are points of fixed pixel size, so they stay crisp at any resolution and over a baked sky.
const STAR_V = `
attribute vec4 star; // brightness, warmth, phase, 1 when bound to the galactic band
uniform mat3 uGalI; uniform vec4 uStarP; // gain, pixel scale, twinkle, 1 when only above the horizon
uniform vec4 uBody[3]; uniform vec4 uBodyC[3]; uniform float uTime, uRotS; uniform vec3 uSunDir; uniform vec4 uSpace;
varying vec3 vC; varying float vS;
void main(){
  vec3 d = star.w>.5 ? uGalI*position : vec3(position.x*cos(uRotS)-position.z*sin(uRotS), position.y, position.x*sin(uRotS)+position.z*cos(uRotS));
  float k=uStarP.x*star.x;
  if(uStarP.w>.5) k*=smoothstep(.02,.3,d.y);
  k*=1.-uStarP.z*(.5+.5*sin(uTime*(2.+star.z*5.)+star.z*90.));
  for(int i=0;i<3;i++){ if(uBody[i].w>0. && dot(d,uBody[i].xyz)>cos(uBody[i].w*1.02)) k=0.; }
  if(uSpace.x>0.) k*=smoothstep(.9995,.97,dot(d,uSunDir));
  vec3 tint=star.y<.5?mix(vec3(1.,.72,.5),vec3(1.,.97,.93),star.y*2.):mix(vec3(1.,.97,.93),vec3(.68,.8,1.),star.y*2.-1.);
  float big=smoothstep(1.2,5.,k);
  float px=(2.6+big*7.)*uStarP.y;
  vS=big; vC=tint*k;
  gl_PointSize=k>.004?px:0.;
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d*10.,1.); gl_Position=k>.004?p.xyww:vec4(2.,2.,2.,1.);
}`;
const STAR_F = `varying vec3 vC; varying float vS;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r2=dot(q,q);
  float core=exp(-r2*mix(5.,60.,vS));
  float halo=exp(-r2*5.)*.06*vS;
  float spike=(exp(-abs(q.x)*40.)+exp(-abs(q.y)*40.))*max(1.-sqrt(r2),0.)*.05*vS;
  gl_FragColor=vec4(vC*(core+halo+spike),1.); }`;

const col = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c ?? 0));
const STARS = 16000;

function starGeometry() {
  const r = rng(1987), P = new Float32Array(STARS * 3), S = new Float32Array(STARS * 4);
  for (let i = 0; i < STARS; i++) {
    const band = i % 3 === 2, a = r() * Math.PI * 2;
    let y = r() * 2 - 1;
    if (band) y = (r() + r() + r() - 1.5) * 0.16;
    const s = Math.sqrt(1 - y * y);
    P.set([Math.cos(a) * s, y, Math.sin(a) * s], i * 3);
    // many faint, few bright
    const m = 0.16 + 0.7 * r() ** 3 + (r() < 0.07 ? 0.8 + 5 * r() ** 4 : 0);
    S.set([band ? m * 0.5 : m, Math.min(1, Math.max(0, 0.5 + (r() + r() - 1) * 0.8)), r(), band ? 1 : 0], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('star', new THREE.BufferAttribute(S, 4));
  return g;
}

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = {
      tSky: U(null), tNoise: U(noiseTexture()), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uWar: U(0), uSeed: U(0), uFlash: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)),
      uBody: U([0, 1, 2].map(() => new THREE.Vector4())), uBodyC: U([0, 1, 2].map(() => new THREE.Vector4())), uSunP: U(new THREE.Vector4(0.0004, 20, 0.3, 0)),
      tGal: U(null), uGalM: U(new THREE.Matrix3()), uBand: U(col(0)), uSpace: U(new THREE.Vector4(1, 0, 6, 0)), uGlowH: U(col(0)), uSat: U(1), uPolar: U(new THREE.Vector4()), uPolarH: U(new THREE.Vector4()),
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
    this.su = { uGalI: U(new THREE.Matrix3()), uStarP: U(new THREE.Vector4(0, 1, 0, 0)), uRotS: U(0), uBody: this.u.uBody, uBodyC: this.u.uBodyC, uTime: this.u.uTime, uSunDir: this.u.uSunDir, uSpace: this.u.uSpace };
    this.stars = new THREE.Points(starGeometry(), new THREE.ShaderMaterial({ uniforms: this.su, vertexShader: STAR_V, fragmentShader: STAR_F, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.AdditiveBlending }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -1000; this.stars.visible = false;
    this.starK = 0; this.starDim = 1;
    const size = new THREE.Vector2();
    this.stars.onBeforeRender = r => {
      const t = r.getRenderTarget(); const h = t ? t.height : r.getDrawingBufferSize(size).y;
      this.su.uStarP.value.x = this.starK * this.starDim; this.su.uStarP.value.y = Math.max(0.8, Math.min(2, h / 800));
    };
    this.mesh.add(this.stars);
  }

  // Share of the star catalogue drawn, 0..1.
  setDensity(k) { this.stars.geometry.setDrawRange(0, Math.round(STARS * Math.min(1, k))); }
  hideStars(on) { this.stars.visible = !on && this.starK > 0; }

  // On modest hardware a still sky is painted once into a cube map.
  bake(renderer, size) {
    this.mesh.material = this.mat;
    if (!size || this.u.uWar.value > 0 || this.u.uMode.value === 3) return;
    if (!this.cube || this.cube.width !== size) {
      this.cube?.dispose();
      this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      this.cubeCam = new THREE.CubeCamera(0.1, 100, this.cube);
      this.baked ||= new THREE.ShaderMaterial({ uniforms: { tCube: { value: null }, uFlash: this.u.uFlash }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
        vertexShader: this.mat.vertexShader, fragmentShader: 'uniform samplerCube tCube; uniform float uFlash; varying vec3 vDir; void main(){ gl_FragColor=vec4(textureCube(tCube,vDir).rgb+uFlash*vec3(.4,.45,.6),1.); }' });
      this.baked.uniforms.tCube.value = this.cube.texture;
    }
    const parent = this.mesh.parent, vis = this.mesh.visible, holder = new THREE.Scene();
    holder.add(this.mesh); this.mesh.visible = true; this.hideStars(true);
    const prev = renderer.getRenderTarget(); this.cubeCam.update(renderer, holder); renderer.setRenderTarget(prev);
    parent?.add(this.mesh); this.mesh.visible = vis; this.mesh.material = this.baked; this.hideStars(false);
  }

  // Returns lighting derived from the chosen sky.
  async set(o) {
    // Daylight through the window of a cabin: show the desert it is parked in.
    if (o.indoors && o.sky === 'day' && o.outside === undefined) o = { ...o, sky: 'noon', gain: 0.7, ground: [0.75, 0.55, 0.42], sunAt: [o.az ?? 0.8, 0.8] };
    else if (o.indoors && o.sky === 'night' && o.outside === undefined) o = { ...o, gain: 0.4, tint: [0.6, 0.8, 1.4], stars: 1.3, horGlow: [0.012, 0.03, 0.08], disc: 0, glow: 0, ground: [0.01, 0.012, 0.02] };
    const u = this.u, info = SKIES[o.sky];
    const mode = info ? (info.room ? 4 : 0) : { space: 1, grad: 2, cyber: 3 }[o.sky] ?? 2;
    const neb = mode === 1 ? (o.neb ?? 1) : mode === 0 ? (o.neb ?? 0) : 0;
    const [t, gal] = await Promise.all([info ? tex(`gfx/sky/${o.sky}.webp`, { srgb: false, clampV: true }) : null, neb > 0 ? tex('gfx/sky/galaxy.webp', { srgb: false, clampV: true }) : null]);
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = info?.range || 1;
    if (gal) u.tGal.value = gal;
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    u.uRot.value = mode === 4 ? (o.rot ?? 0) : az;
    u.uSat.value = o.skySat ?? 1;
    const pol = o.polar; u.uPolar.value.set(...(pol ? [...pol[0], pol[2] ?? 1] : [0, 0, 0, 0])); if (pol) u.uPolarH.value.set(...pol[1], 0);
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; u.uWar.value = o.war ?? 0; u.uSeed.value = o.seed ?? 0; u.uFlash.value = 0;
    const tint = u.uTint.value;
    const hor = info?.hor ? col(info.hor).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.hor ?? 0x000000);
    const zen = info?.zen ? col(info.zen).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.zen ?? 0x000000);
    u.uHor.value = col(o.hor ?? hor); u.uZen.value = col(o.zen ?? zen);
    u.uGround.value = o.ground !== undefined ? col(o.ground) : hor.clone().multiplyScalar(0.35);
    // Nebula colours keep their old scale; the backdrop itself is far fainter than it was.
    u.uNeb1.value = col(o.neb1 ?? [0.1, 0.15, 0.4]); u.uNeb2.value = col(o.neb2 ?? [0.35, 0.1, 0.2]);
    u.uBand.value = col(o.band ?? [0.03, 0.03, 0.036]).multiplyScalar(neb);
    u.uGlowH.value = col(o.horGlow ?? 0);
    const sun = o.sun !== undefined ? col(o.sun) : info?.sun ? col(info.sun).lerp(new THREE.Color(1, 1, 1), 0.35) : col(0xffffff);
    const power = o.power ?? (info?.pow ? Math.min(3.2, 0.6 + Math.log2(1 + info.pow) * 0.45) : 2.5);
    // keep cast shadows usable when the photographed sun grazes the horizon
    const lel = Math.max(el, o.minEl ?? 0.16);
    // Seen through a window, the sun outside need not sit where the room's key light does.
    const [saz, sel] = o.sunAt || (o.indoors && mode === 1 ? [az, 0.25] : [az, el]);
    u.uSunDir.value.set(Math.cos(saz) * Math.cos(sel), Math.sin(sel), Math.sin(saz) * Math.cos(sel));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
    u.uSunP.value.set(0.0003, o.disc ?? (info?.pow > 10 ? 30 : 0), o.glow ?? 0.25, 0);
    u.uSpace.value.set(mode === 1 ? (o.sunDisc ?? (o.indoors ? 0 : 1)) : 0, neb * 0.16, o.horGlowFall ?? 6, 0);
    // tilt of the galactic band
    const seed = o.seed ?? 0, M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.55 + seed * 0.37, 1.1 + seed * 2.1, 0.35 - seed * 0.21, 'YXZ'));
    u.uGalM.value.setFromMatrix4(M); this.su.uGalI.value.copy(u.uGalM.value).transpose();
    this.su.uRotS.value = seed * 1.7;
    this.starK = mode === 1 ? (o.stars ?? 1) * (o.gain ?? 1) : mode === 0 ? (o.stars ?? 0) : mode === 2 ? (o.starfield ?? 0) : 0;
    this.su.uStarP.value.set(this.starK, 1, mode === 1 ? 0 : 0.35, mode === 1 ? 0 : 1);
    this.hideStars(false);
    for (let i = 0; i < 3; i++) {
      const b = o.bodies?.[i];
      if (!b) { u.uBody.value[i].set(0, 1, 0, 0); continue; }
      const [baz, bel, r, c, kind = 0] = b;
      u.uBody.value[i].set(Math.cos(baz) * Math.cos(bel), Math.sin(bel), Math.sin(baz) * Math.cos(bel), r);
      const cc = col(c); u.uBodyC.value[i].set(cc.r, cc.g, cc.b, kind);
    }
    return { dir: new THREE.Vector3(Math.cos(az) * Math.cos(lel), Math.sin(lel), Math.sin(az) * Math.cos(lel)), sun, power, hor, zen, mode };
  }
}
