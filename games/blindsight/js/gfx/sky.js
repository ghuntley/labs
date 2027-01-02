// Sky dome: photographed skies, starfields and Big Ben, the failed star.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex } from './assets.js';
import { noiseTexture } from './materials.js';
import { hub } from './core/hub.js';
import { Space } from './craft/space.js';

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tCloud, tMoon, tEnv, tBen;
uniform vec2 uEnv;       // share of photographed light, turn
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uDark, uSeed, uFlash;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun/eclipse)
uniform vec4 uBen;       // direction of Big Ben, angular radius
uniform vec4 uBenP;      // glow, tilt, turn, storm
uniform float uSunK;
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
  vec3 c=uNeb1*pow(sat(a*1.3-.3),3.)*(.15+band)*1.3 + uNeb2*pow(sat(b*1.4-.45),3.)*(.2+band*.8)*1.1;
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
// Big Ben: ten Jupiters of banded cloud, lit faintly from within and torn by lightning.
vec3 ben(vec3 c, vec3 d){
  vec3 B=uBen.xyz; float sr=sin(uBen.w), D=1./sr; // unit sphere at distance D
  float b=dot(d,B)*D; float h=D*D-b*b; float miss=sqrt(max(h,0.))-1.;
  vec3 rimC=vec3(.9,.28,.32);
  // the haze above the limb
  float halo=b>0.?exp(-max(miss,0.)*22.):0.;
  float wide=b>0.?exp(-max(miss,0.)*3.):0.;
  c+=rimC*(halo*.4+wide*.03)*uBenP.x;
  if(b<=0.||h>1.) return c;
  float t=b-sqrt(max(1.-h,0.)); vec3 n=normalize(d*t-B*D);
  vec3 ax=normalize(cross(B,vec3(0.,1.,0.))); vec3 up=cross(ax,B);
  float ct=cos(uBenP.y), st=sin(uBenP.y); vec3 pole=normalize(up*ct+ax*st); vec3 eq=normalize(cross(pole,B)); vec3 eq2=cross(pole,eq);
  float lat=asin(clamp(dot(n,pole),-1.,1.)); float lon=atan(dot(n,eq2),dot(n,eq));
  vec2 uv=vec2(lon/6.2832+uBenP.z+uTime*.0015, lat/3.1416+.5);
  float lod=uCapture*4.;
  vec3 s=textureLod(tBen,uv,lod).rgb;
  // finer weather close in
  float w=textureLod(tCloud,uv*vec2(6.,10.)+vec2(uTime*.004,0.),lod).r;
  float w2=textureLod(tNoise,uv*vec2(24.,40.)-vec2(uTime*.003,0.),lod).g;
  s*=.7+.45*w+.25*w2;
  float mu=sat(dot(n,-d));
  float lit=.35+.65*sat(dot(n,normalize(uSunDir+vec3(0.,.2,0.)))*.6+.5);
  vec3 o=s*(.25+1.6*lit)*(.35+.65*pow(mu,.5));
  o+=vec3(.5,.08,.1)*smoothstep(.25,.6,s.r)*.35; // heat leaking through the belts
  // lightning deep in the clouds
  if(uCapture<.5) for(int i=0;i<4;i++){ float fi=float(i); float tt=uTime*(.7+fi*.23+uBenP.w*.6)+fi*3.1; float id=floor(tt), ph=fract(tt);
    vec3 h=hash33(vec3(id,fi,7.)); if(h.z>.35+uBenP.w*.6) continue;
    vec3 c0=normalize(-B+ax*(h.x-.5)*1.6+up*(h.y-.5)*1.2); float dd=length(n-c0);
    o+=vec3(.75,.6,1.)*exp(-dd*dd*900.)*exp(-ph*7.)*(.4+w2*1.5)*1.5; }
  o+=rimC*pow(1.-mu,3.)*.9;
  // aurora over the poles
  o+=vec3(.5,.15,.6)*exp(-abs(abs(lat)-1.2)*25.)*(.4+.8*w2)*.6;
  return mix(c,o*uBenP.x,smoothstep(0.,.004,-miss));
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
    float sd=max(dot(d,uSunDir),0.);
    if(uBen.w>0.) c=ben(c,d);
    c+=uSunK*uSunCol*(smoothstep(.9995,.9998,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.5+pow(sd,12.)*.08);
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.&&uCapture<.5){ c+=stars(d)*uStars*smoothstep(0.,.2,d.y); c+=uNeb1*pow(sat(fbm(d.xz/(d.y+.3)*.6)*1.4-.5),3.)*smoothstep(0.,.4,d.y); }
    c=bodies(c,d);
  } else if(uMode<3.5){ // the void between places
    vec2 uv=vec2(atan(d.z,d.x)/6.2832*4.,d.y*1.5);
    float n=fbm(uv*.5+vec2(uTime*.03,uTime*.05));
    c=mix(uHor,uZen,abs(d.y))+uNeb1*pow(sat(n*1.6-.65),3.)*1.2+uNeb2*pow(sat(fbm(uv+uTime*.04)*1.5-.65),4.)*1.2;
  } else c=vec3(0.);
  if(uCapture>.5&&uEnv.x>0.){ // light the scene from a photographed surrounding, in the colours of this place
    vec2 uv=vec2((atan(d.z,d.x)-uEnv.y)/6.2832+.5, .5+asin(clamp(d.y,-1.,1.))/3.14159);
    vec3 e=textureLod(tEnv,uv,0.).rgb; e=e*e*12.;
    vec3 base=mix(mix(uHor,uZen,.4),uGround,.3);
    c=mix(c,base*e,uEnv.x);
  }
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
      tSky: U(null), tEnv: U(null), uEnv: U(new THREE.Vector2()), tNoise: U(noiseTexture()), tCloud: U(noiseTexture()), tMoon: U(noiseTexture()), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), tBen: U(null), uBen: U(new THREE.Vector4(0, 0, -1, 0)), uBenP: U(new THREE.Vector4(1, 0, 0, 0)), uSunK: U(1), uSeed: U(0), uFlash: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)),
      uBody: U([0, 1, 2].map(() => new THREE.Vector4())), uBodyC: U([0, 1, 2].map(() => new THREE.Vector4())), uSunP: U(new THREE.Vector4(0.0004, 20, 0.3, 0)),
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: FRAG,
    });
    this.legacy = this.mat;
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
    const rich = this.mat !== this.legacy; if (rich) this.space.sync(Math.PI / 2 / size);
    const prev = renderer.getRenderTarget(); this.cubeCam.update(renderer, holder); renderer.setRenderTarget(prev);
    if (rich) this.space.sync();
    parent?.add(this.mesh); this.mesh.visible = vis; this.mesh.material = this.baked;
  }

  // Returns lighting derived from the chosen sky.
  async set(o) {
    const u = this.u, info = SKIES[o.sky];
    const mode = info ? 0 : { space: 1, grad: 2, void: 3 }[o.sky] ?? 2;
    const rich = mode === 1 && hub.level > 0 && hub.on('craft') && !o.bodies?.length;
    if (rich) this.space ||= new Space(this);
    const job = rich ? this.space.load(o).catch(e => { console.error('[craft] sky', e); hub.errors = (hub.errors || 0) + 1; return null; }) : null;
    const [env, t, cl, moon, benT] = await Promise.all([o.ibl ? tex(`tex/env_${o.ibl}.webp`, { srgb: false, clampV: true }) : null, info ? tex(`tex/sky_${o.sky}.webp`, { srgb: false, clampV: true }) : null, tex('tex/cloud.webp', { srgb: false }), null, o.ben && !rich ? tex('tex/ben.webp', { clampV: true }) : null]);
    const maps = await job;
    const benMap = benT || (o.ben && rich && !maps ? await tex('tex/ben.webp', { clampV: true }) : null);
    u.tCloud.value = cl; if (moon) u.tMoon.value = moon;
    u.tEnv.value = env; u.uEnv.value.set(env ? o.iblK ?? 0.75 : 0, o.az ?? 0.8);
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = 6;
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    u.uRot.value = info ? az - (info.u - 0.5) * Math.PI * 2 : 0;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; this.live = !!o.liveSky; u.tBen.value = benMap; u.uSunK.value = o.sunDisc ?? (o.ben ? 0 : 1);
    { const [da, de, dr = 0, glow = 1, tilt = 0.2, storm = 0] = o.ben || [-1.57, 0]; u.uBen.value.set(Math.cos(da) * Math.cos(de), Math.sin(de), Math.sin(da) * Math.cos(de), dr); u.uBenP.value.set(glow, tilt, o.seed ?? 0, storm); }
    u.uSeed.value = o.seed ?? 0; u.uFlash.value = 0;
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
    if (maps) { this.space.set(o, maps); this.mat = this.space.mat(); } else this.mat = this.legacy;
    this.mesh.material = this.mat;
    return { dir: new THREE.Vector3(Math.cos(az) * Math.cos(lel), Math.sin(lel), Math.sin(az) * Math.cos(lel)), sun, power, hor, zen, mode };
  }
}
