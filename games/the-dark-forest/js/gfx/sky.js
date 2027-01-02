// Sky dome: photographed skies, starfields and moons. When captured for lighting it also
// carries a high dynamic range probe, so that every place is lit by a photographed environment.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex, probe } from './assets.js';
import { noiseTexture } from './materials.js';
import { SKIES as MORE } from '../areas/index.js';
Object.assign(SKIES, MORE);

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tCloud, tMoon, tEnv, tStars;
uniform vec4 uEnv;       // gain, rotation, saturation, share
uniform vec3 uEnvT;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uSeed, uFlash;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun/eclipse)
uniform vec4 uSunP;      // disc size, disc gain, glow, hidden sun

float fbm(vec2 p){ return texture2D(tNoise,p).r*.5+texture2D(tCloud,p*1.3+.3).r*.3+texture2D(tNoise,p*7.1+.6).b*.2; }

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
  // the Milky Way from NASA's star maps, turned for each place
  float ca=cos(uSeed*6.283), sa=sin(uSeed*6.283); vec3 m=vec3(ca*d.x-sa*d.z, d.y*.8+d.x*.6, sa*d.x+ca*d.z); m=normalize(m);
  vec2 mu=vec2(atan(m.z,m.x)/6.2832+.5, .5+asin(clamp(m.y,-1.,1.))/3.14159);
  vec3 mw=textureLod(tStars,mu,uCapture*4.).rgb;
  c=c*.7+mw*(uCapture>.5?1.2:1.5);
  if(uCapture<.5) c+=stars(d)*(.35+band*.5);
  return c;
}
uniform vec2 uEnc; // log curve of the encoding, unused
vec3 photo(vec3 d){
  float az=atan(d.z,d.x)-uRot;
  if(uEnc.x>0.){
    float el=asin(clamp(d.y,.004,1.));
    vec2 uv=vec2(az/6.2832+.5, el/1.5708);
    vec3 c=(exp2(textureLod(tSky,uv,uCapture*4.).rgb*log2(1.+uRange*uEnc.x))-1.)/uEnc.x;
    return uCapture>.5?min(c,vec3(2.5)):c;
  }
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
    c+=uSunCol*(smoothstep(.9995,.9998,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.5+pow(sd,12.)*.08)*(1.-uSunP.w);
  } else if(uMode<2.5){ // gradient: underwater, dream, interiors
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    float sd=max(dot(d,uSunDir),0.); c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    if(uStars>0.&&uCapture<.5){ c+=stars(d)*uStars*smoothstep(0.,.2,d.y); c+=uNeb1*pow(sat(fbm(d.xz/(d.y+.3)*.6)*1.4-.5),3.)*smoothstep(0.,.4,d.y); }
    c=bodies(c,d);
  } else if(uMode<3.5){ // the void between places
    vec2 uv=vec2(atan(d.z,d.x)/6.2832*4.,d.y*1.5);
    float n=fbm(uv*.5+vec2(uTime*.03,uTime*.05));
    c=mix(uHor,uZen,abs(d.y))+uNeb1*pow(sat(n*1.6-.6),3.)*2.+uNeb2*pow(sat(fbm(uv+uTime*.04)*1.5-.6),4.)*2.;
  } else c=vec3(0.);
  if(uCapture>.5 && uEnv.w>0.){
    vec2 uv=vec2((atan(d.z,d.x)-uEnv.y)/6.2832+.5, .5-asin(clamp(d.y,-1.,1.))/3.14159);
    vec3 e=texture2D(tEnv,uv).rgb; e=mix(vec3(luma(e)),e,uEnv.z)*uEnvT*uEnv.x;
    c=mix(c,e,uEnv.w);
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
      tSky: U(null), tNoise: U(noiseTexture()), tCloud: U(noiseTexture()), tMoon: U(noiseTexture()), tEnv: U(noiseTexture()), tStars: U(noiseTexture()), uEnv: U(new THREE.Vector4()), uEnvT: U(col(0xffffff)), uRange: U(1), uEnc: U(new THREE.Vector2()), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uSeed: U(0), uFlash: U(0),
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

  // The colour of the sky just above the horizon all the way round, for the haze in front of distant things.
  ring(renderer) {
    if (!this.ringRT) {
      this.ringRT = new THREE.WebGLRenderTarget(64, 1, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const frag = FRAG.replace('void main(){', 'void skyMain(){') + `
        varying vec2 vQ;
        void main(){ vec3 acc=vec3(0.);
          for(int i=-3;i<=3;i++)for(int j=0;j<3;j++){ float a=(vQ.x+float(i)/96.)*6.2832, e=.03+float(j)*.06; gDir=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e)); skyMain(); acc+=min(gl_FragColor.rgb,vec3(3.)); }
          gl_FragColor=vec4(acc/21.,1.); }`;
      this.ringMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: frag.replace('varying vec3 vDir;', 'vec3 gDir;').replace('normalize(vDir)', 'normalize(gDir)') }));
      this.ringMesh.frustumCulled = false; this.ringCam = new THREE.Camera();
    }
    const prev = renderer.getRenderTarget(), cap = this.u.uCapture.value, st = this.u.uStars.value;
    this.u.uCapture.value = 1; this.u.uStars.value = 0;
    renderer.setRenderTarget(this.ringRT); renderer.render(this.ringMesh, this.ringCam); renderer.setRenderTarget(prev);
    this.u.uCapture.value = cap; this.u.uStars.value = st;
    return this.ringRT.texture;
  }

  // Returns lighting derived from the chosen sky.
  async set(o) {
    const u = this.u, info = SKIES[o.sky];
    const mode = info ? 0 : { space: 1, grad: 2, void: 3 }[o.sky] ?? 2;
    const [t, cl, moon, env] = await Promise.all([info ? tex(info.file || `tex/sky_${o.sky}.webp`, { srgb: false, clampV: true }) : null, tex('tex/cloud.webp', { srgb: false }), o.bodies ? tex('tex/moon.webp', { clampV: true }) : null, o.env ? probe(o.env) : null, mode === 1 ? tex(o.starmap || 'tex/stars.webp', { clampV: true }).then(t => { u.tStars.value = t; }) : null]);
    u.tCloud.value = cl; if (moon) u.tMoon.value = moon;
    u.tSky.value = t; u.uMode.value = mode; u.uRange.value = info?.range ?? 6; u.uEnc.value.set(info?.log || 0, 0);
    const az = o.az ?? 0.8;
    let el = o.el ?? info?.el ?? 0.6;
    const vel = info?.log ? info.el : el; // the glow in the photograph sits where its sun was
    u.uRot.value = info ? az - (info.u - 0.5) * Math.PI * 2 : 0;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uStars.value = o.stars ?? 0; this.live = !!o.liveSky;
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
    u.uSunDir.value.set(Math.cos(az) * Math.cos(vel), Math.sin(vel), Math.sin(az) * Math.cos(vel));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
    u.uSunP.value.set(info?.log ? 0.00012 : 0.0003, o.disc ?? (info?.log && !o.noDisc ? info.disc ?? 12 : 0), o.glow ?? 0.25, o.noDisc ? 1 : 0);
    for (let i = 0; i < 3; i++) {
      const b = o.bodies?.[i];
      if (!b) { u.uBody.value[i].set(0, 1, 0, 0); continue; }
      const [baz, bel, r, c, kind = 0] = b;
      u.uBody.value[i].set(Math.cos(baz) * Math.cos(bel), Math.sin(bel), Math.sin(baz) * Math.cos(bel), r);
      const cc = col(c); u.uBodyC.value[i].set(cc.r, cc.g, cc.b, kind);
    }
    // The probe keeps the brightness and hue the place was graded for, and adds real structure.
    if (env) {
      const want = hor.clone().lerp(zen, 0.5), l = (want.r * 0.2126 + want.g * 0.7152 + want.b * 0.0722);
      u.tEnv.value = env;
      if (l > 1e-4) { u.uEnvT.value = want.multiplyScalar(1 / l).lerp(new THREE.Color(1, 1, 1), 0.35); u.uEnv.value.set(l * (o.envK ?? 1), az, o.envSat ?? 0.5, o.envMix ?? 0.85); }
      else { u.uEnvT.value = col(o.envT ?? [0.8, 0.9, 1.1]); u.uEnv.value.set(o.envK ?? 0.12, az, o.envSat ?? 0.4, o.envMix ?? 0.6); }
    } else u.uEnv.value.w = 0;
    return { dir: new THREE.Vector3(Math.cos(az) * Math.cos(lel), Math.sin(lel), Math.sin(az) * Math.cos(lel)), sun, power, hor, zen, mode };
  }
}
