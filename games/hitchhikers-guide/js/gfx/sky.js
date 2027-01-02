// Sky dome: photographed skies, starfields, moons, twin suns and the probes that light interiors.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex } from './assets.js';
import { noiseTexture } from './materials.js';

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tCloud, tMoon, tEnv; uniform vec4 uEnv;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uDark, uSeed, uFlash;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun/eclipse)
uniform vec4 uDarkD;     // direction of the Black Thing, burst of light
uniform vec4 uSunP;      // disc size, disc gain, glow, unused

float fbm(vec2 p){ return texture2D(tNoise,p).r*.5+texture2D(tCloud,p*1.3+.3).r*.3+texture2D(tNoise,p*7.1+.6).b*.2; }
vec2 oct(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); return d.xz; }

vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int i=0;i<3;i++){
    float s=i==0?90.:i==1?190.:330.;
    vec3 p=d*s; vec3 id=floor(p); vec3 h=hash33(id+float(i)*17.);
    vec3 f=fract(p)-.5-(h-.5)*.6;
    float b=(step(.86,h.x)*pow(h.y,6.)*3.+step(.97,h.z)*.4)*(i==2?.5:1.);
    float m=(1.-smoothstep(0.,i==2?.3:.2,length(f)));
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
  vec2 uv=vec2(az/6.2832+.5, .5+asin(clamp(d.y,.01,1.))/3.14159);
  vec3 c=textureLod(tSky,uv,uCapture*3.).rgb; c=min(c*c*uRange, vec3(5.));
  return c;
}
vec3 bodies(vec3 c, vec3 d){
  for(int i=0;i<3;i++){
    vec4 B=uBody[i]; if(B.w<=0.) continue;
    float cs=dot(d,B.xyz); float r=B.w;
    vec3 col=uBodyC[i].rgb; float kind=uBodyC[i].w;
    float ang=acos(clamp(cs,-1.,1.));
    if(kind>1.5){ // a swollen sun, or an eclipse when kind>2.5
      float disc=(1.-smoothstep(r*.97,r,ang));
      if(kind>2.5){ float cor=exp(-max(ang-r,0.)/r*2.2)*step(r*.98,ang); float rim=exp(-abs(ang-r)/r*18.); c=mix(c,vec3(.01,.008,.01),disc)+col*(cor*1.6+rim*4.)*(.7+.8*fbm(vec2(atan(d.y-B.y,d.x-B.x)*.5,uTime*.01))); }
      else c=mix(c,col*3.,disc)+col*exp(-ang/r*.9)*.5;
      continue;
    }
    if(ang<r*1.25){
      vec3 t=normalize(cross(B.xyz,vec3(0.,1.,0.))); vec3 b=cross(t,B.xyz);
      vec2 q=vec2(dot(d,t),dot(d,b))/sin(r); float l=length(q);
      float halo=exp(-max(l-1.,0.)*14.)*(kind>.5?.5:.08);
      if(l<1.){
        float zc=sqrt(max(1.-l*l,1e-4)); // never negative, even where a compiler flattens this branch
        vec3 n=normalize(t*q.x+b*q.y-B.xyz*zc);
        float lit=sat(dot(n,normalize(uSunDir-B.xyz*.9))*1.1+.1);
        vec2 su=vec2(atan(q.x,zc+.3),q.y)*.35+float(i)*.37+uSeed;
        float f=fbm(su);
        vec3 s;
        if(kind>.5){ float land=smoothstep(.48,.56,f); s=mix(col*.35,mix(col,vec3(.5,.42,.3),.5),land); float cl=smoothstep(.5,.75,fbm(su*vec2(1.,2.2)+.2)); s=mix(s,vec3(1.),cl*.8); s+=col*pow(l,4.)*.8; }
        else s=col*texture2D(tMoon,vec2(.5+atan(q.x,zc)/6.283+float(i)*.21,.5+asin(clamp(q.y,-1.,1.))/3.1416)).rgb*2.2;
        vec3 o=s*lit*(uSunCol*.5+.4);
        float edge=(1.-smoothstep(.985,1.,l));
        c = uMode>.5 ? mix(c,o,edge) : mix(c, c*.55+o*1.3, edge);
      }
      c+=col*halo*step(1.,l)*.6;
    }
  }
  return c;
}
// A dark nebula in the shape of a horse's head, against a glowing cloud.
float churn(vec2 p){ float t=uTime*.008; vec2 w=vec2(textureLod(tCloud,p*.35+t,2.).r,textureLod(tCloud,p*.35-t+.4,2.).r)-.5;
  return textureLod(tCloud,p+w*.3+vec2(t,0.),3.).r*.7+textureLod(tCloud,p*2.1-w*.4-vec2(0.,t*1.7),3.).r*.3; }
float blob(vec2 p, vec2 c, vec2 r){ return length((p-c)/r); }
vec3 darkness(vec3 c, vec3 d){
  vec3 B=uDarkD.xyz; vec3 t=normalize(cross(B,vec3(0.,1.,0.))); vec3 b=cross(t,B);
  float f=dot(d,B); if(f<.2) return c;
  vec2 q=vec2(dot(d,t),dot(d,b))/f*4.5;
  float n=churn(q*.4), n2=churn(q*1.3+.3);
  float glow=exp(-dot(q*vec2(.7,1.),q*vec2(.7,1.))*1.2);
  c+=vec3(.9,.18,.22)*glow*(.3+.8*n)*uDark*.6 + vec3(.3,.1,.4)*glow*n2*.3*uDark;
  vec2 w=q+(vec2(n,n2)-.5)*.25;
  float head=min(min(blob(w,vec2(0.,-.25),vec2(.28,.6)), blob(w,vec2(.05,.3),vec2(.3,.26))), min(blob(w,vec2(.35,.12),vec2(.3,.15)), blob(w,vec2(-.12,.55),vec2(.08,.16))));
  head=min(head, 1.+(w.y+.65)*3.);
  float m=(1.-smoothstep(.85,1.1,head))*uDark*smoothstep(.2,.5,f);
  c+=vec3(1.,.5,.4)*exp(-abs(head-1.05)*8.)*.25*glow*uDark;
  return mix(c,vec3(.01,.004,.006)+vec3(.05,.01,.01)*n2,m);
}
vec3 probe(vec3 d){
  vec2 uv=vec2(atan(d.z,d.x)/6.2832+.5+uEnv.w, .5+asin(clamp(d.y,-1.,1.))/3.14159);
  vec3 e=textureLod(tEnv,uv,0.).rgb; return e*e*12.;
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
    c=mix(c,uGround,(1.-smoothstep(-.08,0.,d.y)));
  } else if(uMode<1.5){
    c=space(d)*uGain; c=bodies(c,d);
    if(uCapture>.5&&uEnv.x>0.){ vec3 e=probe(d); c+=mix(vec3(luma(e)),e,.3)*uEnv.x*uTint; }
    float sd=max(dot(d,uSunDir),0.);
    c+=uSunCol*(smoothstep(.9995,.9998,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.5+pow(sd,12.)*.08);
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    if(uCapture>.5&&uEnv.x>0.){ // a photographed interior, tinted to the room
      vec3 e=probe(d); float l=luma(e); vec3 tinted=mix(e, vec3(l)*c/max(luma(c),.02), uEnv.z);
      c=mix(c, tinted*luma(c)/.4, uEnv.x); }
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.&&uCapture<.5){ c+=stars(d)*uStars*smoothstep(0.,.2,d.y); c+=uNeb1*pow(sat(fbm(d.xz/(d.y+.3)*.6)*1.4-.5),3.)*smoothstep(0.,.4,d.y); }
    c=bodies(c,d);
  } else if(uMode<3.5){ // the void between places
    vec2 uv=vec2(atan(d.z,d.x)/6.2832*4.,d.y*1.5);
    float n=fbm(uv*.5+vec2(uTime*.03,uTime*.05));
    c=mix(uHor,uZen,abs(d.y))+uNeb1*pow(sat(n*1.6-.6),3.)*2.+uNeb2*pow(sat(fbm(uv+uTime*.04)*1.5-.6),4.)*2.;
  } else c=vec3(0.);
  if(uDark>0.) c=darkness(c,d);
  c+=uFlash*vec3(.7,.75,1.)*(uMode<.5?.6:.2);
  // one invalid pixel here would black out the light of the whole scene
  c=vec3(c.r>=0.&&c.r<6e4?c.r:0., c.g>=0.&&c.g<6e4?c.g:0., c.b>=0.&&c.b<6e4?c.b:0.);
  gl_FragColor=vec4(c,1.);
}`;

const col = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c ?? 0));

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = {
      tSky: U(null), tEnv: U(noiseTexture()), uEnv: U(new THREE.Vector4()), tNoise: U(noiseTexture()), tCloud: U(noiseTexture()), tMoon: U(noiseTexture()), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uDark: U(0), uDarkD: U(new THREE.Vector4(0, 0, -1, 0)), uSeed: U(0), uFlash: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)),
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
    if (!size || this.live || this.u.uMode.value === 3) return;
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
    const mode = info ? 0 : { space: 1, grad: 2, void: 3 }[o.sky] ?? 2;
    const [t, cl, moon, env] = await Promise.all([info ? tex(`tex/sky_${o.sky}.webp`, { srgb: false, clampV: true }) : null, tex('tex/cloud.webp', { srgb: false }), o.bodies ? tex('tex/moon.webp', { clampV: true }) : null, o.env ? tex(`tex/env_${o.env}.webp`, { srgb: false, clampV: true }) : null]);
    if (env) u.tEnv.value = env;
    u.uEnv.value.set(env ? o.envK ?? (mode === 1 ? 0.12 : 0.75) : 0, 0, o.envTint ?? 0.7, o.envRot ?? 0);
    u.tCloud.value = cl; if (moon) u.tMoon.value = moon;
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = 6;
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    u.uRot.value = info ? az - (info.u - 0.5) * Math.PI * 2 : 0;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; u.uDark.value = o.dark ?? 0; this.live = !!o.liveSky;
    { const [da, de] = o.darkAt || [-1.57, 0.25]; u.uDarkD.value.set(Math.cos(da) * Math.cos(de), Math.sin(de), Math.sin(da) * Math.cos(de), 0); } u.uSeed.value = o.seed ?? 0; u.uFlash.value = 0;
    const tint = u.uTint.value;
    const hor = info?.hor ? col(info.hor).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.hor ?? 0x000000);
    const zen = info?.zen ? col(info.zen).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.zen ?? 0x000000);
    u.uHor.value = col(o.hor ?? hor); u.uZen.value = col(o.zen ?? zen);
    u.uGround.value = o.ground !== undefined ? col(o.ground) : hor.clone().multiplyScalar(0.35);
    u.uNeb1.value = col(o.neb1 ?? [0.1, 0.15, 0.4]); u.uNeb2.value = col(o.neb2 ?? [0.35, 0.1, 0.2]);
    const sun = o.sun !== undefined ? col(o.sun) : info?.sun ? col(info.sun).lerp(new THREE.Color(1, 1, 1), 0.35) : col(0xffffff);
    const power = o.power ?? 2.6;
    // keep cast shadows usable when the photographed sun grazes the horizon
    const lel = Math.max(el, o.minEl ?? 0.16);
    u.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
    u.uSunP.value.set(0.0003, o.disc ?? 0, o.glow ?? 0.25, 0);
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
