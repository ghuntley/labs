// Sky dome: photographed skies, space with the Earth and Moon, painted indoor skies and the inside of the feed.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex } from './assets.js';
import { noiseTexture } from './materials.js';

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tEarth, tClouds, tLuna; uniform float uDome;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uWar, uSeed, uFlash;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 earth, 2 sun)
uniform vec4 uSunP; uniform vec2 uVeil;      // disc size, disc gain, glow, unused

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
  float bd=dot(d,n)*3.2; float band=exp(-bd*bd);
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
      else c=mix(c,col*3.,disc)+col*exp(-ang/r*.9)*.5;
      continue;
    }
    if(ang<r*5.){
      vec3 t=normalize(cross(B.xyz,vec3(0.,1.,0.))); vec3 b=cross(t,B.xyz);
      vec2 q=vec2(dot(d,t),dot(d,b))/sin(r); float l=length(q);
      float halo=exp(-max(l-1.,0.)*(kind>.5?9.:4.))*(kind>.5?.9:.12);
      if(l<1.){
        vec3 n=normalize(t*q.x+b*q.y-B.xyz*sqrt(1.-l*l));
        vec3 ld = uMode>.5 ? normalize(t*(uWar*2.-1.)*1.4+b*.4-B.xyz*.8) : normalize(t*(uWar*2.-1.)*1.2+b*.3-B.xyz*(1.-abs(uWar*2.-1.)*1.6));
        float lit=sat(dot(n,ld)*1.2+.08);
        vec3 ln=vec3(q,sqrt(1.-l*l)); float sp=uSeed*6.+uTime*.004;
        ln=vec3(ln.x*cos(sp)+ln.z*sin(sp), ln.y, -ln.x*sin(sp)+ln.z*cos(sp));
        vec2 su=vec2(atan(ln.x,ln.z)/6.2832+.5, asin(clamp(ln.y,-1.,1.))/3.14159+.5);
        vec3 s;
        if(kind>.5){ s=textureLod(tEarth,su,0.).rgb; s=s*s*1.3; float cl=textureLod(tClouds,su+vec2(uTime*.002,0.),0.).r; s=mix(s,vec3(1.),cl*.85); s=mix(s,vec3(.3,.55,1.),pow(l,3.)*.7); }
        else { s=textureLod(tLuna,su,0.).rgb; s=s*s*col*2.2; }
        vec3 o=s*lit*(uMode>.5?vec3(1.5):vec3(1.));
        float edge=smoothstep(1.,.985,l);
        c = uMode>.5 ? mix(c,o,edge) : mix(c, c*.5+o, edge);
      }
      c+=(kind>.5?vec3(.25,.5,1.):col)*halo*step(1.,l)*.6*smoothstep(5.,3.8,l);
    }
  }
  return c;
}
void main(){
  vec3 d=normalize(vDir); vec3 c;
  if(uMode<.5){
    c=photo(d)*uTint*uGain;
    c=mix(c,vec3(luma(c))*uTint,uVeil.x); c=mix(c,mix(uHor,uZen,pow(sat(d.y),.5)),uVeil.y);
    if(uStars>0.&&uCapture<.5) c+=stars(d)*uStars*smoothstep(0.,.3,d.y);
    c=bodies(c,d);
    float sd=max(dot(d,uSunDir),0.);
    if(uCapture<.5) c+=uSunCol*uSunP.y*smoothstep(1.-uSunP.x,1.-uSunP.x*.6,sd);
    c+=uSunCol*uSunP.z*(pow(sd,8.)*.3+pow(sd,64.)*.5);
    c=mix(c,uGround,smoothstep(0.,-.08,d.y));
  } else if(uMode<1.5){
    c=space(d)*uGain; c=bodies(c,d);
    float sd=max(dot(d,uSunDir),0.);
    c+=uSunCol*(smoothstep(.9995,.9998,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.5+pow(sd,12.)*.08);
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.){ vec2 uv=d.xz/(abs(d.y)+.15); c*=.75+.5*fbm(uv*.15+uTime*.01); c+=uSunCol*.15*pow(fbm(vec2(atan(d.z,d.x)*2.,uTime*.02)),3.)*sat(d.y+.3)*uStars; }
    c=bodies(c,d);
  } else if(uMode<3.5){ // inside the feed: streams of light rushing past
    float az=atan(d.z,d.x), el=d.y;
    vec2 g=vec2(az*6., el*10.);
    float row=floor(g.y), h=hash12(vec2(row,3.));
    float run=fract(g.x*.25+uTime*(.05+h*.15)+h*7.);
    float streak=smoothstep(0.,.6,run)*smoothstep(1.,.9,run)*step(.35,h)*smoothstep(.5,.1,abs(fract(g.y)-.5));
    vec2 cell=floor(vec2(az*12.,el*16.)+vec2(uTime*.3,0.));
    vec2 cf=abs(fract(vec2(az*12.,el*16.)+vec2(uTime*.3,0.))-.5);
    float tile=step(.8,hash12(cell+floor(uTime*.5)))*smoothstep(.48,.4,max(cf.x,cf.y));
    float n=fbm(vec2(az*.6,el*1.5)+uTime*.01);
    c=mix(uZen,uHor,pow(sat(1.-abs(el)),3.))*(.5+n);
    c+=mix(uHor,vec3(1.),h*.4)*streak*.8+mix(uNeb1,uNeb2,hash12(cell))*tile*.5;
    c*=uGain;
    c+=stars(d)*uStars*3.;
  } else { // photographed interior, for lighting only
    vec2 uv=vec2(atan(d.z,d.x)/6.2832+.5, asin(clamp(d.y,-1.,1.))/3.14159+.5);
    c=textureLod(tSky,uv,2.).rgb; c=c*c*uRange*uTint*uGain;
  }
  if(uDome>0.&&uMode<.5){ // a painted sky on the inside of a dome, its seams showing
    float az=atan(d.z,d.x)/6.2832*24., el=asin(clamp(d.y,-1.,1.))*8.;
    vec2 f=abs(fract(vec2(az,el))-.5); float seam=smoothstep(.47,.5,max(f.x,f.y));
    float peel=smoothstep(.66,.7,fbm(vec2(az*.15,el*.2)))*step(.8,hash12(floor(vec2(az,el))));
    c=mix(c,c*.55,seam*.7*uDome); c=mix(c,vec3(.16,.15,.14)*(.5+luma(c)),peel*.5*uDome);
  }
  c+=uFlash*vec3(.7,.75,1.)*(uMode<.5?.6:.2);
  gl_FragColor=vec4(c,1.);
}`;

const col = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c ?? 0));

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = {
      tSky: U(null), tNoise: U(noiseTexture()), tEarth: U(null), tClouds: U(null), tLuna: U(null), uDome: U(0), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uWar: U(0), uSeed: U(0), uFlash: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)),
      uBody: U([0, 1, 2].map(() => new THREE.Vector4())), uBodyC: U([0, 1, 2].map(() => new THREE.Vector4())), uSunP: U(new THREE.Vector4(0.0004, 20, 0.3, 0)), uVeil: U(new THREE.Vector2()),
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
    if (!size || this.u.uMode.value === 3) return;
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
    const mode = info ? (info.room ? 4 : 0) : { space: 1, grad: 2, feed: 3 }[o.sky] ?? 2;
    const t = info ? await tex(`sky/${o.sky}.webp`, { srgb: false, clampV: true }) : null;
    if (o.bodies?.some(b => (b[4] || 0) < 2) && !u.tEarth.value) { const L = n => tex(`sky/${n}.webp`, { srgb: false, clampV: true }); [u.tEarth.value, u.tClouds.value, u.tLuna.value] = await Promise.all([L('earth'), L('earthclouds'), L('luna')]); }
    u.uDome.value = o.dome ?? 0;
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = info?.range || 1;
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    u.uRot.value = az;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; u.uWar.value = o.phase ?? 0.5; u.uSeed.value = o.seed ?? 0; u.uFlash.value = 0;
    const tint = u.uTint.value;
    let hor = info?.hor ? col(info.hor).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.hor ?? 0x000000);
    let zen = info?.zen ? col(info.zen).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.zen ?? 0x000000);
    u.uHor.value = col(o.hor ?? hor); u.uZen.value = col(o.zen ?? zen);
    u.uVeil.value.set(o.desat ?? 0, o.veil ?? 0);
    if (o.veil) { hor.lerp(u.uHor.value, o.veil); zen.lerp(u.uZen.value, o.veil); }
    u.uGround.value = o.ground !== undefined ? col(o.ground) : hor.clone().multiplyScalar(0.35);
    u.uNeb1.value = col(o.neb1 ?? [0.1, 0.15, 0.4]); u.uNeb2.value = col(o.neb2 ?? [0.35, 0.1, 0.2]);
    const sun = o.sun !== undefined ? col(o.sun) : info?.sun ? col(info.sun).lerp(new THREE.Color(1, 1, 1), 0.35) : col(0xffffff);
    const power = o.power ?? (info?.pow ? Math.min(3.2, 0.6 + Math.log2(1 + info.pow) * 0.45) : 2.5);
    // keep cast shadows usable when the photographed sun grazes the horizon
    const lel = Math.max(el, o.minEl ?? 0.16);
    u.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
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
