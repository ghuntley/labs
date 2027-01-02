// Sky dome: photographed skies, deep space, the Doppler starbow, aurora and the abstract skies of the scapes.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { SKIES } from './baked.js';
import { tex } from './assets.js';
import { noiseTexture } from './materials.js';
import { rng } from '../util.js';

const SPEC = `
// 0 red .. 1 violet
vec3 spectrum(float t){ t=clamp(t,0.,1.); return clamp(vec3(1.5-abs(t*4.-.6)+step(.8,t)*(t-.8)*3., 1.5-abs(t*4.-2.), 1.5-abs(t*4.-3.3)),0.,1.)*.95+.05; }
`;
const FRAG = COMMON + SPEC + `
varying vec3 vDir;
uniform sampler2D tSky, tNoise, tNeb, tDet;
uniform float uRange, uRot, uMode, uTime, uGain, uCapture, uStars, uFlash, uAur, uBand, uCloud;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uZen, uHor, uNeb1, uNeb2, uFwd;
uniform mat3 uGal;
uniform vec4 uBody[3];   // dir, angular radius
uniform vec4 uBodyC[3];  // colour, kind (0 moon, 1 planet, 2 sun, 3 eclipse)
uniform vec4 uSunP; uniform vec2 uVeil;

float fbm(vec2 p){ return texture2D(tNoise,p).r*.55+texture2D(tNoise,p*2.7+.3).g*.3+texture2D(tNoise,p*7.1+.6).b*.15; }
vec2 eq(vec3 d){ return vec2(atan(d.z,d.x)/6.2832+.5, asin(clamp(d.y,-1.,1.))/3.14159+.5); }
vec3 neb(vec3 d){ vec3 n=textureLod(tNeb,eq(uGal*d),uCapture*3.).rgb; return n*n; }
vec3 tri(vec3 d, float s){ vec3 w=abs(d); w*=w; w/=w.x+w.y+w.z; return textureLod(tDet,d.yz*s,uCapture*3.).rgb*w.x+textureLod(tDet,d.zx*s+.3,uCapture*3.).rgb*w.y+textureLod(tDet,d.xy*s+.6,uCapture*3.).rgb*w.z; }

vec3 space(vec3 d){
  vec3 n=neb(d);
  vec3 c=uNeb1*n.r*.5+uNeb2*n.g*.5+mix(vec3(.55,.6,.75),vec3(1.,.8,.6),sat(n.b*1.5))*n.b*.22*uBand;
  return c+vec3(.0015,.002,.004);
}
vec3 photo(vec3 d){
  float az=atan(d.z,d.x)-uRot;
  vec2 uv=vec2(az/6.2832+.5, clamp(asin(clamp(d.y,0.,1.))/1.5708,.004,.996));
  vec3 c=textureLod(tSky,uv,uCapture*3.).rgb; return c*c*uRange;
}
vec3 bodies(vec3 c, vec3 d){
  for(int i=0;i<3;i++){
    vec4 B=uBody[i]; if(B.w<=0.) continue;
    float r=B.w; vec3 col=uBodyC[i].rgb; float kind=uBodyC[i].w;
    float ang=acos(clamp(dot(d,B.xyz),-1.,1.));
    if(kind>1.5){
      float disc=1.-smoothstep(r*.96,r,ang);
      if(kind>2.5){ float cor=exp(-max(ang-r,0.)/r*2.2)*step(r*.98,ang); float rim=exp(-abs(ang-r)/r*18.); c=mix(c,vec3(.005),disc)+col*(cor*1.6+rim*4.); }
      else c=mix(c,col*4.,disc)+col*(exp(-ang/r*.8)*.6+exp(-ang/r*.15)*.08);
      continue;
    }
    if(ang<r*1.4){
      vec3 t=normalize(cross(B.xyz,vec3(0.,1.,0.))); vec3 b=cross(t,B.xyz);
      vec2 q=vec2(dot(d,t),dot(d,b))/sin(r); float l=length(q);
      float halo=exp(-max(l-1.,0.)*10.)*(kind>.5?.4:.1);
      if(l<1.){
        float zc=sqrt(max(1.-l*l,1e-4));
        vec3 n=normalize(t*q.x+b*q.y-B.xyz*zc);
        float lit=sat(dot(n,normalize(uSunDir-B.xyz*.8))*1.2+.06);
        vec2 su=vec2(atan(q.x,zc+.3),q.y)*.35+float(i)*.37;
        float f=fbm(su);
        vec3 s=col*(.55+.8*f);
        if(kind>.5) s=mix(col*.4,col*1.2,smoothstep(.45,.6,f))+col*l*l*l*.5;
        vec3 o=s*lit*(uSunCol*.5+.4);
        float edge=1.-smoothstep(.98,1.,l);
        c = uMode>.5&&uMode<1.5 ? mix(c,o,edge) : mix(c,c*.5+o,edge);
      }
      c+=col*halo*step(1.,l)*.5;
    }
  }
  return c;
}
vec3 aurora(vec3 d){
  if(uAur<=0.||d.y<.02) return vec3(0.);
  vec3 c=vec3(0.);
  for(int i=0;i<10;i++){
    float k=float(i)/10.; vec2 p=d.xz/(d.y+.08)*(.25+k*.12);
    float w=textureLod(tDet,p*.35+vec2(uTime*.01,0.),1.).r;
    float cur=abs(sin(p.x*3.+w*7.+uTime*.05));
    float a=smoothstep(.25,0.,cur)*(.4+.8*textureLod(tDet,vec2(p.x*2.,p.y*2.+uTime*.02),1.).g);
    c+=mix(vec3(1.,.25,.6),vec3(.2,.4,1.),k)*a*(1.-k*.6);
  }
  return c*uAur*.35*smoothstep(.02,.3,d.y);
}
void main(){
  vec3 d=normalize(vDir); vec3 c;
  float sd=max(dot(d,uSunDir),0.);
  if(uMode<.5){
    c=photo(d)*uTint*uGain;
    c=mix(c,vec3(luma(c))*uTint,uVeil.x); c=mix(c,mix(uHor,uZen,pow(sat(d.y),.5)),uVeil.y);
    c=bodies(c,d);
    if(uCapture<.5) c+=uSunCol*uSunP.y*smoothstep(1.-uSunP.x,1.-uSunP.x*.6,sd);
    c+=uSunCol*uSunP.z*(pow(sd,8.)*.3+pow(sd,64.)*.5);
    c+=aurora(d);
    c=mix(c,uGround,1.-smoothstep(-.08,0.,d.y));
  } else if(uMode<1.5){
    c=space(d)*uGain; c=bodies(c,d);
    c+=uSunCol*uSunP.z*(smoothstep(.9995,.9998,sd)*60.*(1.-uCapture)+pow(sd,900.)*6.+pow(sd,120.)*1.+pow(sd,10.)*.12);
  } else if(uMode<2.5){ // gradient: dream, underwater, alien air
    c=mix(uHor,uZen,pow(sat(d.y),.6)); c=mix(c,uGround,pow(sat(-d.y),.5));
    if(uCloud>0.){
      vec3 n=tri(d*vec3(1.,2.2,1.),.35);
      float cl=smoothstep(.45,.8,n.r)*uCloud;
      c=mix(c,mix(uNeb1,uNeb2,n.g)*(.6+.6*sd),cl*smoothstep(-.1,.25,d.y));
    }
    c=bodies(c,d);
    if(uCapture<.5) c+=uSunCol*uSunP.y*smoothstep(1.-uSunP.x*4.,1.-uSunP.x*3.,sd);
    c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    c+=aurora(d);
  } else if(uMode<3.5){ // the starbow: frozen rings of Doppler colour around the line of flight
    float f=dot(d,uFwd); float a=acos(clamp(f,-1.,1.))/3.14159;
    float t=1.-pow(a,.7);
    vec3 s=spectrum(t);
    float ring=.5+.5*sin(a*70.); ring=ring*ring*ring;
    vec3 n=neb(d);
    float edge=smoothstep(0.,.06,a)*(1.-smoothstep(.8,1.,a));
    c=s*(.03+.16*ring*(.5+n.b*2.)+n.b*.5+n.r*.2)*edge;
    c+=vec3(.5,.6,1.)*exp(-a*30.)*.5;
    c*=uGain;
  } else if(uMode<4.5){ // photographed interior, for lighting only
    c=textureLod(tSky,eq(d),2.).rgb; c=c*c*uRange*uTint*uGain;
  } else if(uMode<5.5){ // a luminous void of drifting gas
    vec3 n=neb(d), m=neb(d.zxy);
    c=mix(uHor,uZen,sat(d.y*.5+.5));
    c+=uNeb1*(n.r*1.6+n.b*.5)+uNeb2*(m.g*1.6+m.r*.6);
    c+=uSunCol*uSunP.z*(pow(sd,6.)*.5+pow(sd,48.));
    c=bodies(c*uGain,d);
  } else { // strata of pastel light
    float n=tri(d,.3).r;
    float y=d.y*6.+n*1.5+uTime*.02;
    vec3 p=.5+.5*cos(6.2832*(floor(y)*.13+vec3(0.,.33,.67)));
    float e=smoothstep(0.,.08,fract(y))*(1.-smoothstep(.9,1.,fract(y)));
    c=mix(uHor,p,.55)*(.55+.45*e)*(.6+.6*n)*uGain;
  }
  c+=uFlash*vec3(.7,.75,1.)*(uMode<.5?.6:.2);
  // one invalid pixel here would black out the light of the whole scene
  c=vec3(c.r>=0.&&c.r<6e4?c.r:0., c.g>=0.&&c.g<6e4?c.g:0., c.b>=0.&&c.b<6e4?c.b:0.);
  gl_FragColor=vec4(c,1.);
}`;

const col = c => (c?.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c ?? 0));
export const MODES = { space: 1, grad: 2, starbow: 3, void: 5, strata: 6 };

function starfield(u) {
  const N = 9000, r = rng(11), P = new Float32Array(N * 3), S = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    let y = r() * 2 - 1; const a = r() * Math.PI * 2;
    if (i % 2) y = (r() + r() + r() - 1.5) * 0.22; // half crowd the galactic plane
    const k = Math.sqrt(1 - y * y); P.set([k * Math.cos(a), y, k * Math.sin(a)], i * 3);
    S[i * 2] = r() ** 7; S[i * 2 + 1] = r();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('star', new THREE.BufferAttribute(S, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { uGal: u.uGal, uFwd: u.uFwd, uStarK: { value: new THREE.Vector4() }, uPx: { value: 1 } },
    transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.AdditiveBlending,
    vertexShader: SPEC + `attribute vec2 star; uniform mat3 uGal; uniform vec3 uFwd; uniform vec4 uStarK; uniform float uPx; varying vec3 vC;
      void main(){
        vec3 d=star.y<.5?transpose(uGal)*position:position;
        vec3 c=mix(vec3(1.,.75,.55),vec3(.65,.78,1.),fract(star.y*7.));
        c=mix(c,spectrum(fract(star.y*13.)),.25);
        float b=.25+star.x*9.;
        if(uStarK.y>.5){ float a=acos(clamp(dot(d,uFwd),-1.,1.))/3.14159; float q=floor(a*22.)/22.;
          c=spectrum(1.-pow(q+(fract(star.y*5.)-.5)*.03,.7))*1.3; b*=(.6+2.5*(1.-a))*(1.-smoothstep(.75,1.,a)); }
        b*=uStarK.x*mix(1.,smoothstep(0.,.25,d.y),uStarK.z);
        vC=c*b;
        gl_PointSize=(1.6+star.x*3.5)*uPx;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d*10.,1.); gl_Position=p.xyww;
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float a=max(1.-dot(q,q),0.); gl_FragColor=vec4(vC*a*a,1.); }',
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 1001;
  return pts;
}

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = {
      tSky: U(null), tNoise: U(noiseTexture()), tNeb: U(null), tDet: U(null), uRange: U(1), uRot: U(0), uMode: U(0), uTime: U(0), uGain: U(1), uCapture: U(0), uStars: U(0), uFlash: U(0), uAur: U(0), uBand: U(1), uCloud: U(0),
      uTint: U(col(0xffffff)), uGround: U(col(0)), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uZen: U(col(0)), uHor: U(col(0)), uNeb1: U(col(0x304080)), uNeb2: U(col(0x803040)), uFwd: U(new THREE.Vector3(0, 0, -1)), uGal: U(new THREE.Matrix3()),
      uBody: U([0, 1, 2].map(() => new THREE.Vector4())), uBodyC: U([0, 1, 2].map(() => new THREE.Vector4())), uSunP: U(new THREE.Vector4(0.0004, 20, 0.3, 0)), uVeil: U(new THREE.Vector2()),
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
    this.stars = starfield(this.u);
  }

  // On modest hardware a still sky is painted once into a cube map.
  bake(renderer, size) {
    this.mesh.material = this.mat;
    if (!size || this.live) return;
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
    const mode = info ? (info.room ? 4 : 0) : MODES[o.sky] ?? 2;
    const [t, neb, det] = await Promise.all([info ? tex(`sky/${o.sky}.webp`, { srgb: false, clampV: true }) : null, tex('sky/nebula.webp', { srgb: false, clampV: true }), tex('tex/detail.webp', { srgb: false })]);
    u.tSky.value = t; u.tNeb.value = neb; u.tDet.value = det; u.uMode.value = mode; u.uRange.value = info?.range || 1;
    const az = o.az ?? 0.8, el = o.el ?? info?.el ?? 0.6, seed = o.seed ?? 0;
    u.uRot.value = az;
    u.uTint.value = col(o.tint ?? 0xffffff); u.uGain.value = o.gain ?? 1;
    u.uFlash.value = 0; u.uAur.value = o.aurora ?? 0; u.uBand.value = o.band ?? 1; u.uCloud.value = o.cloud ?? 0;
    u.uGal.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5 + seed * 2.1, seed * 6.28, 0.3 + seed)));
    if (o.fwd) u.uFwd.value.set(...o.fwd).normalize(); else u.uFwd.value.set(0, 0.12, -1).normalize();
    const tint = u.uTint.value;
    const hor = info?.hor ? col(info.hor).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.hor ?? 0x000000);
    const zen = info?.zen ? col(info.zen).multiply(tint).multiplyScalar(o.gain ?? 1) : col(o.zen ?? 0x000000);
    u.uHor.value = col(o.hor ?? hor); u.uZen.value = col(o.zen ?? zen);
    u.uVeil.value.set(o.desat ?? 0, o.veil ?? 0);
    if (o.veil) { hor.lerp(u.uHor.value, o.veil); zen.lerp(u.uZen.value, o.veil); }
    u.uGround.value = o.ground !== undefined ? col(o.ground) : hor.clone().multiplyScalar(0.35);
    u.uNeb1.value = col(o.neb1 ?? [0.1, 0.15, 0.4]); u.uNeb2.value = col(o.neb2 ?? [0.35, 0.1, 0.2]);
    const sun = o.sun !== undefined ? col(o.sun) : info?.sun ? col(info.sun).lerp(new THREE.Color(1, 1, 1), 0.35) : col(0xffffff);
    const power = o.power ?? (info?.pow ? Math.min(3.2, 0.6 + Math.log2(1 + info.pow) * 0.45) : 2.5);
    const lel = Math.max(el, o.minEl ?? 0.16);
    u.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    u.uSunCol.value = sun.clone().multiplyScalar(Math.min(power, 3) * 0.5);
    u.uSunP.value.set(0.0003, o.disc ?? (info?.pow > 10 ? 30 : 0), o.glow ?? (mode === 1 ? 0.5 : 0.25), 0);
    for (let i = 0; i < 3; i++) {
      const b = o.bodies?.[i];
      if (!b) { u.uBody.value[i].set(0, 1, 0, 0); continue; }
      const [baz, bel, r, c, kind = 0] = b;
      u.uBody.value[i].set(Math.cos(baz) * Math.cos(bel), Math.sin(bel), Math.sin(baz) * Math.cos(bel), r);
      const cc = col(c); u.uBodyC.value[i].set(cc.r, cc.g, cc.b, kind);
    }
    if (!info?.room) {
      const k = o.stars ?? (mode === 1 || mode === 3 ? 1 : 0);
      this.stars.visible = k > 0 && !o.noSky; this.live = !!o.liveSky || !!o.aurora;
      this.stars.material.uniforms.uStarK.value.set(k, mode === 3 ? 1 : 0, mode === 0 || mode === 2 ? 1 : 0, 0);
    }
    return { dir: new THREE.Vector3(Math.cos(az) * Math.cos(lel), Math.sin(lel), Math.sin(az) * Math.cos(lel)), sun, power, hor, zen, mode };
  }
}
