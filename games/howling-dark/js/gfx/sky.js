// Sky dome: photographed skies, procedural starfields, moons, planets and distant battles.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex } from './assets.js';
import { noiseTexture } from './materials.js';

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uWar, uSeed, uFlash;
uniform vec3 uBodySun; uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun/eclipse)
uniform vec4 uSunP;      // disc size, disc gain, glow, unused

float fbm(vec2 p){ return texture2D(tNoise,p).r*.55+texture2D(tNoise,p*2.7+.3).g*.3+texture2D(tNoise,p*7.1+.6).b*.15; }
vec2 oct(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); return d.xz; }

vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int i=0;i<2;i++){
    float s=i==0?90.:190.;
    vec3 p=d*s; vec3 id=floor(p); vec3 h=hash33(id+float(i)*17.);
    vec3 f=fract(p)-.5-(h-.5)*.6;
    float b=step(.86,h.x)*pow(h.y,6.)*3.+step(.97,h.z)*.4;
    float m=smoothstep(.22,0.,length(f));
    c+=mix(vec3(1.,.8,.6),vec3(.7,.8,1.),h.z)*b*m;
  }
  return c;
}
vec3 space(vec3 d){
  vec3 n=normalize(vec3(.3,.8,.5));
  float band=exp(-pow(abs(dot(d,n))*3.2,2.));
  vec2 uv=vec2(atan(d.z,d.x)/6.2832, d.y*.5)+uSeed;
  float a=fbm(uv*vec2(1.,.5)), b=fbm(uv*vec2(2.,1.)+.5);
  vec3 c=uNeb1*pow(sat(a*1.3-.25),3.)*(.25+band)*1.6 + uNeb2*pow(sat(b*1.4-.4),3.)*(.3+band*.8)*1.4;
  c*=.55+.9*fbm(uv*vec2(4.,2.));
  c+=vec3(.5,.55,.7)*band*band*.05*a;
  if(uCapture<.5) c+=stars(d)*(.6+band);
  return c;
}
vec3 photo(vec3 d){
  float az=atan(d.z,d.x)-uRot;
  vec2 uv=vec2(az/6.2832+.5, clamp(asin(clamp(d.y,0.,1.))/1.5708,.004,.996));
  vec3 c=textureLod(tSky,uv,uCapture*3.).rgb; c=c*c*uRange;
  return c;
}
vec3 bodies(vec3 c, vec3 d){
  for(int i=0;i<3;i++){
    vec4 B=uBody[i]; if(B.w<=0.) continue;
    float cs=dot(d,B.xyz); float r=B.w;
    vec3 col=uBodyC[i].rgb; float kind=uBodyC[i].w;
    float ang=acos(clamp(cs,-1.,1.));
    if(kind>1.5){ // a swollen sun, or an eclipse when kind>2.5
      float disc=smoothstep(r,r*.97,ang);
      if(kind>2.5){ float cor=exp(-max(ang-r,0.)/r*2.2)*step(r*.98,ang); float rim=exp(-abs(ang-r)/r*18.); c=mix(c,vec3(.01,.008,.01),disc)+col*(cor*1.6+rim*4.)*(.7+.8*fbm(vec2(atan(d.y-B.y,d.x-B.x)*.5,uTime*.01))); }
      else { vec2 sq=(d.xy-B.xy)/r; c=mix(c,col*(1.4+1.6*fbm(sq*.3))*(1.-.5*smoothstep(0.,r,ang)),disc)+col*exp(-ang/r*.9)*.5; }
      continue;
    }
    if(ang<r*1.25){
      vec3 t=normalize(cross(B.xyz,vec3(0.,1.,0.))); vec3 b=cross(t,B.xyz);
      vec2 q=vec2(dot(d,t),dot(d,b))/sin(r); float l=length(q);
      float halo=exp(-max(l-1.,0.)*14.)*(kind>.5?.5:.08);
      if(l<1.){
        vec3 n=normalize(t*q.x+b*q.y-B.xyz*sqrt(1.-l*l));
        float lit=sat(dot(n,uBodySun)*1.1+.05);
        vec2 su=vec2(atan(q.x,sqrt(1.-l*l)+.3),q.y)*.35+float(i)*.37+uSeed;
        float f=fbm(su);
        vec3 s;
        if(kind>.5){ float land=smoothstep(.48,.56,f); s=mix(col*.35,mix(col,vec3(.5,.42,.3),.5),land); float cl=smoothstep(.5,.75,fbm(su*vec2(1.,2.2)+.2)); s=mix(s,vec3(1.),cl*.8); s+=col*pow(l,4.)*.8; }
        else s=col*(.55+.7*f)*(.8+.4*texture2D(tNoise,su*3.).b);
        vec3 o=s*lit*(uSunCol*.5+.4);
        float edge=smoothstep(1.,.985,l);
        c = uMode>.5 ? mix(c,o,edge) : c+o*edge*.6;
      }
      c+=col*halo*step(1.,l)*.6;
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
    c+=col*life*(exp(-a*a/(sz*sz*(.2+ph*1.2)))*3.+exp(-a*30.)*.2);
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
    if(uStars>0.&&uCapture<.5) c+=stars(d)*uStars*smoothstep(0.,.3,d.y);
    c=bodies(c,d);
    float sd=max(dot(d,uSunDir),0.);
    if(uCapture<.5) c+=uSunCol*uSunP.y*smoothstep(1.-uSunP.x,1.-uSunP.x*.6,sd);
    c+=uSunCol*uSunP.z*(pow(sd,8.)*.3+pow(sd,64.)*.5);
    if(uWar>0.&&uCapture<.5) c+=war(d)*smoothstep(.02,.15,d.y)*.6;
    c=mix(c,uGround,smoothstep(0.,-.08,d.y));
  } else if(uMode<1.5){
    c=space(d)*uGain; c=bodies(c,d);
    float sd=max(dot(d,uSunDir),0.);
    if(uBodyC[0].w<2.5) c+=uSunCol*(smoothstep(.9995,.9998,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.5+pow(sd,12.)*.08);
    if(uWar>0.&&uCapture<.5) c+=war(vec3(d.x,abs(d.y),d.z));
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.){ vec2 uv=d.xz/(abs(d.y)+.15); c*=.75+.5*fbm(uv*.15+uTime*.01); c+=uSunCol*.15*pow(fbm(vec2(atan(d.z,d.x)*2.,uTime*.02)),3.)*sat(d.y+.3)*uStars; }
    c=bodies(c,d);
  } else if(uMode<3.5){ // datumplane
    c=mix(uHor,uZen,pow(abs(d.y),.5));
    vec2 uv=vec2(atan(d.z,d.x)/6.2832*8.,d.y*2.);
    float n=fbm(uv*.5+vec2(0.,uTime*.02));
    c+=uNeb1*pow(sat(n*1.5-.5),4.)*3.*(.6+.4*sin(uTime*7.+n*20.));
    vec2 g=abs(fract(vec2(uv.x*6.,d.y*24.))-.5); c+=uNeb2*smoothstep(.47,.5,max(g.x,g.y))*.25;
  } else { // photographed interior, for lighting only
    vec2 uv=vec2(atan(d.z,d.x)/6.2832+.5, asin(clamp(d.y,-1.,1.))/3.14159+.5);
    c=textureLod(tSky,uv,2.).rgb; c=c*c*uRange*uTint*uGain;
  }
  c+=uFlash*vec3(.7,.75,1.)*(uMode<.5?.6:.2);
  gl_FragColor=vec4(c,1.);
}`;

const col = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c ?? 0));

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = {
      tSky: U(null), tNoise: U(noiseTexture()), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uWar: U(0), uSeed: U(0), uFlash: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uBodySun: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)),
      uBody: U([0, 1, 2].map(() => new THREE.Vector4())), uBodyC: U([0, 1, 2].map(() => new THREE.Vector4())), uSunP: U(new THREE.Vector4(0.0004, 20, 0.3, 0)),
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
  }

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
    holder.add(this.mesh); this.mesh.visible = true;
    const prev = renderer.getRenderTarget(); this.cubeCam.update(renderer, holder); renderer.setRenderTarget(prev);
    parent?.add(this.mesh); this.mesh.visible = vis; this.mesh.material = this.baked;
  }

  // Returns lighting derived from the chosen sky.
  async set(o) {
    const u = this.u, info = SKIES[o.sky];
    const mode = info ? (info.room ? 4 : 0) : { space: 1, grad: 2, cyber: 3 }[o.sky] ?? 2;
    const t = info ? await tex(`sky/${o.sky}.webp`, { srgb: false, clampV: true }) : null;
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = info?.range || 1;
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    u.uRot.value = az;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; u.uWar.value = o.war ?? 0; u.uSeed.value = o.seed ?? 0; u.uFlash.value = 0;
    const tint = u.uTint.value;
    const hor = info?.hor ? col(info.hor).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.hor ?? 0x000000);
    const zen = info?.zen ? col(info.zen).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.zen ?? 0x000000);
    u.uHor.value = col(o.hor ?? hor); u.uZen.value = col(o.zen ?? zen);
    u.uGround.value = o.ground !== undefined ? col(o.ground) : hor.clone().multiplyScalar(0.35);
    u.uNeb1.value = col(o.neb1 ?? [0.1, 0.15, 0.4]); u.uNeb2.value = col(o.neb2 ?? [0.35, 0.1, 0.2]);
    const sun = o.sun !== undefined ? col(o.sun) : info?.sun ? col(info.sun).lerp(new THREE.Color(1, 1, 1), 0.35) : col(0xffffff);
    const power = o.power ?? (info?.pow ? Math.min(3.2, 0.6 + Math.log2(1 + info.pow) * 0.45) : 2.5);
    // keep cast shadows usable when the photographed sun grazes the horizon
    const lel = Math.max(el, o.minEl ?? 0.16);
    u.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
    if (o.bodySun) u.uBodySun.value.set(...o.bodySun).normalize(); else u.uBodySun.value.copy(u.uSunDir.value);
    u.uSunP.value.set(0.0003, o.disc ?? (info?.pow > 10 ? 30 : 0), o.glow ?? 0.25, 0);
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
