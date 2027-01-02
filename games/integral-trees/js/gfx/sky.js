// The sky inside the Smoke Ring, and the ring seen whole from outside.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { tex, image, once } from './assets.js';
import { noiseTexture } from './materials.js';
import { ringFrame } from '../../core/places.js';

const FRAG = COMMON + `
varying vec3 vDir;
uniform sampler2D tCloud; uniform highp sampler3D tVol;
uniform float uSteps, uMode, uCapture, uSeed, uFlash, uCover, uStars, uGhost;
uniform vec3 uSunDir, uSunCol, uDeep, uHaze, uCloudLit, uCloudDark, uAlgae;
uniform vec4 uGold;   // direction, size
uniform vec4 uRing;   // outside view: centre direction and scale
uniform mat3 uRingM;

// seamless noise over the sphere
vec3 tri(vec3 d, float s){
  vec3 w=abs(d); w*=w; w*=w; w*=w; w/=w.x+w.y+w.z;
  return texture2D(tCloud,d.zy*s+uSeed).rgb*w.x+texture2D(tCloud,d.xz*s+uSeed+.37).rgb*w.y+texture2D(tCloud,d.xy*s+uSeed+.71).rgb*w.z;
}
vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int i=0;i<3;i++){
    float s=i==0?80.:i==1?170.:300.;
    vec3 p=d*s; vec3 id=floor(p); vec3 h=hash33(id+float(i)*17.);
    vec3 f=fract(p)-.5-(h-.5)*.6;
    float b=(step(.88,h.x)*pow(h.y,6.)*3.+step(.97,h.z)*.35)*(i==2?.5:1.);
    c+=mix(vec3(1.,.8,.6),vec3(.7,.8,1.),h.z)*b*(1.-smoothstep(0.,i==2?.3:.22,length(f)));
  }
  return c;
}
// Goldblatt's World: a knot of storm wound around a hidden core
float goldN(vec2 q){
  float r=length(q); float a=atan(q.y,q.x);
  float sw=a+3.2*log(r+.1);
  float n=textureLod(tVol,vec3(sw*.47746, r*.9, .3),0.).r*.55+textureLod(tVol,vec3(sw*.95493,r*2.2,.7),0.).r*.3+textureLod(tVol,vec3(sw*1.90986,r*4.,.2),0.).g*.15;
  float arms=.5+.5*sin(sw*2.+n*5.);
  return mix(n,arms,.3);
}
vec4 gold(vec2 q, float t){
  vec2 wq=q+(vec2(textureLod(tVol,vec3(q*.3,.1),0.).r,textureLod(tVol,vec3(q*.3,.6),0.).r)-.5)*.3;
  float r=length(wq);
  float n=goldN(wq), n2=goldN(wq+vec2(.06,.05));
  float body=exp(-r*r*2.2);
  float dens=sat((n-.5)*2.4*body*1.6+body*1.3-.12)*(1.-smoothstep(.9,1.35,length(q)));
  float lit=sat(.55+(n-n2)*3.+q.x*.2+q.y*.15);
  vec3 col=mix(vec3(.5,.3,.18),vec3(1.1,.68,.3),lit);
  col=mix(col,vec3(1.1,.92,.7),sat((n-.5)*3.5)*.6);
  col=mix(col,vec3(.75,.62,.55),smoothstep(.4,1.05,r)*.6);
  float eye=1.-smoothstep(.02,.13,r+(n-.5)*.08);
  col=mix(col,vec3(.4,.24,.16),eye*.6);
  return vec4(col,dens*.9);
}
vec2 tangent(vec3 d, vec3 c){ vec3 t=normalize(cross(c,abs(c.y)<.95?vec3(0,1,0):vec3(1,0,0))); vec3 b=cross(t,c); return vec2(dot(d,t),dot(d,b)); }

vec2 vol(vec3 p){ return texture(tVol,mat3(.8,.36,-.48,-.6,.48,-.64,0.,.8,.6)*(p*vec3(.7,1.,1.))+uSeed).rg; }
// two scales of the same volume, so that its repeat never shows
float mass(vec3 p){ return vol(p*.42).r*.68+texture(tVol,p*.17+uSeed*3.+.5).r*.32; }
vec3 inside(vec3 d){
  // the ring lies in the XY plane; air thins toward the poles (Z)
  float pole=abs(d.z);
  float thick=pow(1.-pole,1.6);
  float along=abs(d.x);
  vec3 c=mix(uDeep,uHaze,sat(thick*.85+along*.25));
  float sd=max(dot(d,uSunDir),0.);
  c+=uSunCol*(pow(sd,6.)*.12+pow(sd,40.)*.3);
  if(uStars>0.&&uCapture<.5) c+=stars(d)*uStars*smoothstep(.3,.9,pole);
  // far side of the ring: a pale band running through Voy
  float bz=d.z, reach=1.-smoothstep(-.3,.6,d.y);
  float bn=texture2D(tCloud,vec2(atan(d.x,-d.y)*.955,bz*4.)+uSeed).r;
  float band=(exp(-bz*bz*900.)*.7+exp(-bz*bz*90.)*.35)*reach;
  c+=mix(uHaze,vec3(1.),.4)*band*(.35+.5*bn)*.6;
  // Voy, a needle of blue-white light
  float vd=max(-d.y,0.);
  c+=vec3(.6,.75,1.)*(pow(vd,3000.)*40.*(1.-uCapture)+pow(vd,400.)*.5+pow(vd,40.)*.06);
  // the Blue Ghost and its fainter child: streamers of auroral light over the poles
  if(uGhost>0.&&pole>.2){
    // streamers fanning up from low over the pole, like smoke poured from a gourd
    vec2 q=vec2(d.x*(d.z>0.?1.:-1.),d.y)/(pole+.2)-vec2(.1,-.75);
    float l=length(q), an=atan(q.x,q.y);
    float sway=(textureLod(tCloud,vec2(l*.2,an*.3)+uSeed,4.).r-.5)*.5;
    float a2=an+sway*l;
    float rays=.5+.5*sin(a2*19.+sin(a2*7.+1.3)*2.); rays*=.55+.45*sin(a2*43.+2.);
    float veil=smoothstep(.35,.65,textureLod(tCloud,vec2(a2*.6+uSeed,l*.3),4.).r);
    float fan=smoothstep(.05,.5,l)*(1.-smoothstep(.7,1.7,l))*(1.-smoothstep(.5,1.2,abs(a2)));
    float g=fan*(.35+.65*veil)*(.4+.6*rays);
    c+=mix(vec3(.1,.4,1.),vec3(.35,.3,1.),sat(l*.7-.2))*g*uGhost*(d.z>0.?1.:.45)*.8*smoothstep(.2,.5,pole);
  }
  if(uGold.w>0.){
    float f=dot(d,uGold.xyz);
    if(f>.5){ vec2 q=tangent(d,uGold.xyz)/uGold.w; q.y*=1.5; if(length(q)<1.4){ vec4 g=gold(q,0.); c=mix(c,g.rgb*(.35+luma(uHaze)*1.6),g.a*.85); } }
  }
  // sun
  c+=uSunCol*smoothstep(.9993,.9996,sd)*25.*(1.-uCapture);
  // algae haze and cloud in every direction
  vec3 n1=tri(d*vec3(.7,1.,1.),.3), n2=tri(d,.8);
  float alg=smoothstep(.45,.9,n1.r*.8+n2.r*.2)*thick;
  c=mix(c,uAlgae*(.8+.4*n2.r),alg*.28);
  // cloud in every direction, marched through a thick shell around the eye
  vec3 acc=vec3(0.); float T=1.;
  float thr=.86-uCover*.5;
  float steps=uCapture>.5?8.:uSteps;
  float dt=1.4/steps; float t=1.1+dt*(.3+.4*ign(gl_FragCoord.xy));
  vec3 air=mix(uDeep,uHaze,sat(thick*.85+along*.25));
  for(int i=0;i<64;i++){
    if(float(i)>=steps||T<.03) break;
    float k=(t-1.1)/1.4; vec3 p=d*t; t+=dt;
    float shell=sin(k*3.1416);
    float th=thr+(1.-shell)*.12;
    float dn=(mass(p)-th)*1.3;
    if(dn<0.) continue;
    dn-=(1.-vol(p*1.7).g)*.1+(1.-vol(p*4.1).g)*.025;
    if(dn<=0.) continue;
    float od=1.3*(max(mass(p+uSunDir*.04)-th,0.)+max(mass(p+uSunDir*.11)-th,0.)*1.5+max(mass(p+uSunDir*.24)-th,0.)*2.+max(mass(p+uSunDir*.45)-th,0.)*2.);
    float lit=.7*exp(-od*8.)+.3*exp(-od*2.);
    vec3 cc=mix(uCloudDark,uCloudLit*1.1,lit)+uSunCol*pow(sd,10.)*.45*(.2+lit);
    cc=mix(cc,air,.08+k*.6);
    float a=1.-exp(-dn*dt*60.);
    acc+=T*a*cc; T*=1.-a;
  }
  c=c*T+acc;
  return c;
}

// The whole torus, ray-marched.
const vec3 GOLD=vec3(.8,0.,.6);
// density of cloud in the ring, the depth of air at the point, and the pull of Gold
float ringD(vec3 p, out float air, out float g){
  float ax=length(p.xz); vec2 q=vec2(ax-1.,p.y);
  vec3 o=p-GOLD; float gd=length(o); g=exp(-gd*gd*20.);
  float R=.15+.06*g;
  float r=length(q*vec2(1.,1.15))/R;
  air=exp(-r*r*.7);
  if(r>2.2&&gd>.45) return 0.;
  float an=atan(p.z,p.x);
  // flow drawn out along the orbit
  vec3 w=vec3(an*1.59155, q.x*3., q.y*3.);
  vec3 w2=vec3(an*3.1831, q.x*6.5, q.y*6.5)+.37;
  float n=textureLod(tVol,w,0.).r*.6+textureLod(tVol,w2,0.).r*.4;
  float e=textureLod(tVol,vec3(an*6.3662,q*13.),0.).g;
  float d=(n-(.43+.16*r*r))*5.;
  if(gd<.5){ // the storm wound around Gold's core
    vec3 k=normalize(vec3(.45,.75,.5)); float hgt=dot(o,k); vec3 u=normalize(cross(k,vec3(0,1,0))), v=cross(k,u);
    vec2 s=vec2(dot(o,u),dot(o,v)); float sr=length(s)+.01, sa=atan(s.y,s.x);
    float sw=sa+4.*log(sr*8.+.3);
    float sn=textureLod(tVol,vec3(sw*.47746,sr*4.,hgt*5.),0.).r;
    float arms=.5+.5*sin(sw*3.+sn*5.);
    float st=(arms*.6+sn-.5-sr*sr*9.-hgt*hgt*45.)*3.;
    d=max(d*(1.-.7*(1.-smoothstep(.1,.3,gd))),st*(1.-smoothstep(.3,.48,gd)));
    air=max(air,exp(-gd*gd*40.)*.8);
  }
  d-=(1.-e)*.45;
  return max(d,0.);
}
vec3 outside(vec3 d){
  vec3 n=tri(d,.5);
  vec3 c=vec3(.003,.004,.008)+vec3(.05,.06,.12)*pow(n.r,4.)*.5;
  if(uCapture<.5) c+=stars(d);
  float sd=max(dot(d,uSunDir),0.);
  c+=uSunCol*(smoothstep(.9994,.9997,sd)*30.*(1.-uCapture)+pow(sd,200.)*1.2+pow(sd,12.)*.05);
  // ring space: torus of radius 1 in the XZ plane
  vec3 ro=uRing.xyz; vec3 rd=uRingM*d; vec3 L=normalize(uRingM*uSunDir);
  float b=dot(ro,rd), cc=dot(ro,ro)-2.4, h=b*b-cc;
  vec3 acc=vec3(0.); float T=1.;
  if(h>0.){
    h=sqrt(h); float t0=max(-b-h,0.), t1=-b+h;
    // only the slab around the plane of the ring holds anything
    if(abs(rd.y)>1e-4){ float ya=(-.9-ro.y)/rd.y, yb=(.9-ro.y)/rd.y; t0=max(t0,min(ya,yb)); t1=min(t1,max(ya,yb)); }
    float steps=uCapture>.5?20.:(uSteps<20.?40.:uSteps<32.?64.:112.);
    float dt=max(t1-t0,0.)/steps;
    float t=t0+dt*ign(gl_FragCoord.xy);
    for(int i=0;i<112;i++){
      if(float(i)>=steps||T<.02) break;
      vec3 p=ro+rd*t; t+=dt;
      float ax=length(p.xz);
      // auroral fans over the poles
      float ay=abs(p.y); float au=exp(-abs(ax-ay*.9)*10.)*smoothstep(.1,.3,ay)*(1.-smoothstep(.35,.85,ay));
      acc+=T*vec3(.35,.25,1.)*au*dt*.2;
      if(ay>.5||ax<.55) continue;
      float air,g; float dn=ringD(p,air,g);
      if(air<.02) continue;
      vec2 q=vec2(ax-1.,p.y);
      vec3 nrm=normalize(vec3(p.x,0,p.z)/ax*q.x+vec3(0,q.y,0));
      float side=sat(dot(nrm,L)*.55+.5);
      // thin blue air
      vec3 gas=mix(vec3(.16,.36,.85),vec3(1.,.55,.22),g)*(.12+.7*side+g*.4);
      float ga=1.-exp(-air*dt*3.5);
      acc+=T*ga*gas; T*=1.-ga*.5;
      if(dn<=0.) continue;
      float a2,g2;
      float od=ringD(p+L*.025,a2,g2)+ringD(p+L*.07,a2,g2)*1.5+ringD(p+L*.15,a2,g2)*2.;
      float lit=(.65*exp(-od*1.5)+.35*exp(-od*.35))*(.4+.6*side);
      float alg=smoothstep(.5,.62,textureLod(tVol,vec3(atan(p.z,p.x)*.6366,q.x*2.,q.y*2.)+.6,0.).r);
      vec3 alb=mix(vec3(1.,.98,.95),vec3(.5,.72,.42),alg*.7);
      alb=mix(alb,vec3(1.,.58,.24),sat(g*1.3));
      vec3 col=alb*(vec3(.08,.11,.2)+vec3(1.,.95,.88)*lit*1.2)+vec3(1.,.5,.2)*g*g*.35;
      float a=1.-exp(-dn*dt*40.);
      acc+=T*a*col; T*=1.-a;
    }
  }
  // Voy at the centre
  float tc=-dot(ro,rd); float m=length(ro+rd*tc);
  c=c*T+acc;
  if(tc>0.) c+=vec3(.6,.75,1.)*(exp(-m*120.)*30.+exp(-m*18.)*.6+exp(-m*4.)*.04)*(.4+.6*T);
  vec3 og=ro-GOLD; float tg=-dot(og,rd);
  if(tg>0.){ float l=length(og+rd*tg); c+=vec3(1.,.62,.28)*(exp(-l*10.)*.12+exp(-l*40.)*.6); }
  return c;
}
void main(){
  vec3 d=normalize(vDir); vec3 c;
  if(uMode<.5) c=inside(d);
  else if(uMode<1.5) c=outside(d);
  else { float n=tri(d,.7).r; c=mix(uDeep,uHaze,sat(n*.8+.3*d.y+.2)); }
  c+=uFlash*vec3(.6,.65,.8);
  gl_FragColor=vec4(c,1.);
}`;

/** The tileable volume of billowing noise that clouds are marched through, unpacked from a sheet of slices. */
const cloudVolume = () => once('volume', async () => {
  const im = await image('tex/volume.webp'), N = 64, c = document.createElement('canvas'); c.width = c.height = N * 8;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const src = x.getImageData(0, 0, N * 8, N * 8).data, d = new Uint8Array(N * N * N * 2);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) {
    let i = (((z >> 3) * N + y) * N * 8 + (z & 7) * N) * 4;
    for (let k = 0; k < N; k++, i += 4) { d[o++] = src[i]; d[o++] = src[i + 1]; }
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
});

const col = c => new THREE.Color(c ?? 0);
const dir = a => new THREE.Vector3(...a).normalize();

export class Sky {
  constructor() {
    const U = v => ({ value: v });
    this.u = { tCloud: U(noiseTexture()), tVol: U(null), uMode: U(0), uSteps: U(24), uCapture: U(0), uSeed: U(0), uFlash: U(0), uCover: U(0.5), uStars: U(0), uGhost: U(0),
      uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(col(0xffffff)), uDeep: U(col(0)), uHaze: U(col(0)), uCloudLit: U(col(0)), uCloudDark: U(col(0)), uAlgae: U(col(0)),
      uGold: U(new THREE.Vector4()), uRing: U(new THREE.Vector4()), uRingM: U(new THREE.Matrix3()) };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }', fragmentShader: FRAG });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
  }
  bake(renderer, size) {
    this.mesh.material = this.mat;
    this.u.uSteps.value = size >= 1536 ? 64 : size >= 1024 ? 48 : size ? 28 : 10;
    if (!size) return;
    if (!this.cube || this.cube.width !== size) {
      this.cube?.dispose();
      this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      this.cubeCam = new THREE.CubeCamera(0.1, 100, this.cube);
      this.baked ||= new THREE.ShaderMaterial({ uniforms: { tCube: { value: null }, uFlash: this.u.uFlash }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
        vertexShader: this.mat.vertexShader, fragmentShader: 'uniform samplerCube tCube; uniform float uFlash; varying vec3 vDir; void main(){ gl_FragColor=vec4(textureCube(tCube,vDir).rgb+uFlash*vec3(.6,.65,.8),1.); }' });
      this.baked.uniforms.tCube.value = this.cube.texture;
    }
    const parent = this.mesh.parent, holder = new THREE.Scene();
    holder.add(this.mesh);
    const prev = renderer.getRenderTarget(); this.cubeCam.update(renderer, holder); renderer.setRenderTarget(prev);
    parent?.add(this.mesh); this.mesh.material = this.baked;
  }
  async set(o) {
    const u = this.u;
    [u.tCloud.value, u.tVol.value] = await Promise.all([tex('tex/cloud.webp', { srgb: false }), cloudVolume()]);
    u.uMode.value = o.mode === 'out' ? 1 : o.mode === 'in' ? 2 : 0;
    u.uSeed.value = o.seed ?? 0.13; u.uCover.value = o.cover ?? 0.5; u.uStars.value = o.stars ?? 0; u.uGhost.value = o.ghost ?? 0; u.uFlash.value = 0;
    const sun = col(o.sun ?? 0xfff0dc), power = o.power ?? 3;
    u.uSunDir.value.copy(dir(o.dir || [0.5, 0.5, 0.7]));
    u.uSunCol.value.copy(sun).multiplyScalar(Math.min(power, 3.5) * 0.5);
    const k = o.gain ?? 1;
    const set = (n, v, d) => u[n].value.set(v ?? d).multiplyScalar(k);
    set('uDeep', o.deep, 0x2a5a9a); set('uHaze', o.haze, 0xa8c4dc); set('uCloudLit', o.lit, 0xfff4e8); set('uCloudDark', o.dark, 0x60708a); set('uAlgae', o.algae, 0x6a9a70);
    if (o.gold) { const g = dir(o.gold); u.uGold.value.set(g.x, g.y, g.z, o.gold[3]); } else u.uGold.value.set(0, 1, 0, 0);
    if (o.ring) {
      const F = ringFrame(o.ring), v = a => new THREE.Vector3(...a);
      const inv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(v(F.X), v(F.Y), v(F.Z))).transpose();
      u.uRingM.value.copy(inv);
      const ro = v(F.f).multiplyScalar(-F.dist).applyMatrix3(inv);
      u.uRing.value.set(ro.x, ro.y, ro.z, 1);
    }
    return { dir: u.uSunDir.value.clone(), sun, power, haze: u.uHaze.value.clone(), deep: u.uDeep.value.clone() };
  }
}
