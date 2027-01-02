// HDR post chain: ambient occlusion, bloom, light shafts, atmosphere, filmic grade,
// and the classic 640x480 sixteen-colour look.
import * as THREE from './three.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const cam = new THREE.Camera();

const COMMON = `
varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uNF; uniform mat4 uInvP; uniform mat4 uCamW;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 viewPos(vec2 uv,float d){ vec4 v=uInvP*vec4(uv*2.-1.,d*2.-1.,1.); return v.xyz/v.w; }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
const pass = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fs, uniforms, depthTest: false, depthWrite: false, ...extra });

const AO = `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uRad; uniform float uProj;
void main(){
  float d=texture2D(tDepth,vUv).x; if(d>=.99999){ gl_FragColor=vec4(1.); return; }
  vec3 P=viewPos(vUv,d);
  vec3 r=viewPos(vUv+vec2(uPx.x,0),texture2D(tDepth,vUv+vec2(uPx.x,0)).x)-P, l=P-viewPos(vUv-vec2(uPx.x,0),texture2D(tDepth,vUv-vec2(uPx.x,0)).x);
  vec3 u=viewPos(vUv+vec2(0,uPx.y),texture2D(tDepth,vUv+vec2(0,uPx.y)).x)-P, b=P-viewPos(vUv-vec2(0,uPx.y),texture2D(tDepth,vUv-vec2(0,uPx.y)).x);
  vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(b.z)?u:b));
  float R=uRad*clamp(-P.z*.08,.6,4.); float sr=min(R*uProj/-P.z,.12);
  float a=ign(gl_FragCoord.xy)*6.283, occ=0.;
  for(int i=0;i<SAMPLES;i++){ float t=(float(i)+.5)/float(SAMPLES); float an=a+float(i)*2.39996;
    vec2 o=vec2(cos(an),sin(an))*t*sr; o.x*=uPx.x/uPx.y; vec2 uv=vUv+o;
    vec3 v=viewPos(uv,texture2D(tDepth,uv).x)-P; float vv=dot(v,v);
    occ+=max(0.,dot(v,N)-.02*R)/(vv+.02*R*R)*step(vv,R*R*4.); }
  float ao=clamp(1.-occ*R*1.6/float(SAMPLES),0.,1.);
  gl_FragColor=vec4(mix(ao,1.,smoothstep(150.,400.,-P.z)),-P.z,0,1);
}`;
const AOBLUR = `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec2 c=texture2D(tSrc,vUv).xy; float s=0.,w=0.;
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ vec2 t=texture2D(tSrc,vUv+vec2(i,j)*uPx).xy; float k=max(0.,1.-abs(t.y-c.y)/(.05*c.y+.05)); s+=t.x*k; w+=k; }
  gl_FragColor=vec4(s/max(w,1e-3),c.y,0,1); }`;
const DOWN = `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; uniform float uThresh;
vec3 S(vec2 o){ return min(texture2D(tSrc,vUv+o*uPx).rgb,vec3(60.)); }
void main(){
  vec3 c=S(vec2(0))*.25+(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.125+(S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,-2))+S(vec2(0,2)))*.0625;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-uThresh*.5,0.,uThresh); k=k*k/(2.*uThresh+1e-4); c*=max(k,l-uThresh)/max(l,1e-4); }
  gl_FragColor=vec4(max(c,0.),1); }`;
const UP = `
uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ vec3 c=vec3(0);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(tSrc,vUv+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j)));
  gl_FragColor=vec4(c/16.,1); }`;
const SHAFT = `
uniform sampler2D tSrc; uniform vec3 uSun; uniform float uFar;
void main(){
  vec2 dl=(uSun.xy-vUv)/float(SAMPLES)*.9; vec2 uv=vUv+dl*ign(gl_FragCoord.xy); float acc=0.,w=1.;
  for(int i=0;i<SAMPLES;i++){ float d=texture2D(tDepth,uv).x; float z=linZ(d);
    float open=smoothstep(uFar*.5,uFar,z); vec3 c=texture2D(tSrc,uv).rgb;
    acc+=open*min(luma(c),6.)*w; w*=.965; uv+=dl; }
  gl_FragColor=vec4(vec3(acc/float(SAMPLES)),1); }`;
const FINAL = `
uniform sampler2D tSrc,tAO,tBloom,tShaft; uniform vec2 uPx;
uniform float uExp,uBloom,uAO,uShaft,uTime,uSat,uCon,uVig,uGrain,uFlash,uFade,uCA,uHurt,uClassic,uSharp,uAspect;
uniform vec3 uFogC,uFogS,uSunD,uTint,uLift,uGain,uShaftC,uFlashC; uniform vec4 uFog; uniform vec3 uPal[16];
vec3 aces(vec3 x){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.00605,-.07367,-.00605,1.07602);
  x=I*x; vec3 a=x*(x+.0245786)-.000090537, b=x*(.983729*x+.4329510)+.238081; return clamp(O*(a/b),0.,1.); }
vec3 toSRGB(vec3 c){ return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float bayer(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int k=i.x+i.y*4; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[k])/16.-.47; }
void main(){
  vec2 uv=vUv; vec2 cc=uv-.5;
  vec3 c=texture2D(tSrc,uv).rgb;
  if(uCA>0.){ vec2 o=cc*dot(cc,cc)*uCA; c.r=texture2D(tSrc,uv+o).r; c.b=texture2D(tSrc,uv-o).b; }
  if(uSharp>0.){ vec3 n=texture2D(tSrc,uv+vec2(uPx.x,0)).rgb+texture2D(tSrc,uv-vec2(uPx.x,0)).rgb+texture2D(tSrc,uv+vec2(0,uPx.y)).rgb+texture2D(tSrc,uv-vec2(0,uPx.y)).rgb;
    c=max(c+(c-n*.25)*uSharp/(1.+luma(c)),0.); }
  c=min(c,vec3(80.));
  float d=texture2D(tDepth,uv).x;
  if(uAO>0.) c*=mix(1.,texture2D(tAO,uv).r,uAO);
  if(uFog.x>0.){
    vec3 vp=viewPos(uv,min(d,.99999)); vec3 wp=(uCamW*vec4(vp,1.)).xyz; vec3 ro=uCamW[3].xyz; vec3 rd=wp-ro; float L=length(rd); rd/=L;
    bool sky=d>=.99999; if(sky) L=uFog.w;
    float h=uFog.y; float fy=(ro.y-uFog.z)*h; float t=rd.y*h*L;
    float f=uFog.x*exp(-clamp(fy,-10.,40.))*L*(abs(t)>1e-3?(1.-exp(-clamp(t,-20.,40.)))/t:1.);
    f=1.-exp(-max(f,0.)); if(sky) f*=smoothstep(.35,-.02,rd.y);
    float s=pow(max(dot(rd,uSunD),0.),6.);
    c=mix(c,uFogC+uFogS*s,f);
  }
  c+=texture2D(tBloom,uv).rgb*uBloom;
  if(uShaft>0.) c+=texture2D(tShaft,uv).r*uShaftC*uShaft;
  c*=uExp*uTint; c+=uFlashC*uFlash;
  c=aces(c);
  float l=luma(c); c=max(mix(vec3(l),c,uSat),0.);
  c=c*uGain+uLift*(1.-c);
  c=toSRGB(clamp(c,0.,1.));
  c=mix(c,c*c*(3.-2.*c),uCon);
  float v=length(cc*vec2(uAspect,1.)*1.1);
  if(uClassic>.5){
    vec3 q=clamp((c-.5)*1.15+.5,0.,1.); float ql=luma(q); q=clamp(mix(vec3(ql),q,1.5),0.,1.)+bayer(gl_FragCoord.xy)*.22;
    float best=9.; vec3 o=vec3(0);
    for(int i=0;i<16;i++){ vec3 e=(q-uPal[i])*vec3(.9,1.2,.7); float k=dot(e,e); if(k<best){best=k;o=uPal[i];} }
    gl_FragColor=vec4(o*uFade,1); return;
  }
  c*=1.-uVig*smoothstep(.35,1.25,v);
  c=mix(c,vec3(.55,.02,.0),uHurt*smoothstep(.3,1.1,v));
  c+=(ign(gl_FragCoord.xy+fract(uTime)*91.)-.5)*uGrain;
  gl_FragColor=vec4(c*uFade,1);
}`;

export const CGA = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];

export const defaultLook = () => ({
  exp: 1, bloom: .35, thresh: 1.2, ao: .8, aoRad: 1, shaft: 0, shaftFar: 400, shaftC: [1, .9, .7],
  sat: 1.05, con: .15, vig: .35, grain: .025, ca: .012, tint: [1, 1, 1], lift: [0, 0, 0], gain: [1, 1, 1],
  fog: [0, .05, 0, 2000], fogC: [.5, .6, .7], fogS: [0, 0, 0],
});

export class Post {
  constructor(renderer) {
    this.r = renderer; this.look = defaultLook(); this.fx = { flash: 0, flashC: [1, 1, 1], fade: 1, hurt: 0, classic: false };
    this.sun = new THREE.Vector3(0, 1, 0); this.w = this.h = 0; this.targets = [];
    const v3 = () => ({ value: new THREE.Vector3() }), f = v => ({ value: v }), t = () => ({ value: null });
    this.common = { tDepth: t(), uNF: { value: new THREE.Vector2() }, uInvP: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() } };
    const C = this.common;
    this.ao = pass(AO, { ...C, uPx: { value: new THREE.Vector2() }, uRad: f(1), uProj: f(1) }, { defines: { SAMPLES: 10 } });
    this.aoBlur = pass(AOBLUR, { ...C, tSrc: t(), uPx: { value: new THREE.Vector2() } });
    this.down = pass(DOWN, { ...C, tSrc: t(), uPx: { value: new THREE.Vector2() }, uFirst: f(0), uThresh: f(1) });
    this.up = pass(UP, { ...C, tSrc: t(), uPx: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.shaft = pass(SHAFT, { ...C, tSrc: t(), uSun: v3(), uFar: f(400) }, { defines: { SAMPLES: 24 } });
    this.fin = pass(FINAL, {
      ...C, tSrc: t(), tAO: t(), tBloom: t(), tShaft: t(), uPx: { value: new THREE.Vector2() },
      uExp: f(1), uBloom: f(0), uAO: f(0), uShaft: f(0), uTime: f(0), uSat: f(1), uCon: f(0), uVig: f(0), uGrain: f(0), uFlash: f(0), uFade: f(1), uCA: f(0), uHurt: f(0), uClassic: f(0), uSharp: f(0), uAspect: f(1),
      uFogC: v3(), uFogS: v3(), uSunD: v3(), uTint: v3(), uLift: v3(), uGain: v3(), uShaftC: v3(), uFlashC: v3(), uFog: { value: new THREE.Vector4() },
      uPal: { value: CGA.map(h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)) },
    });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  setup(w, h, q) {
    for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); }
    this.targets = []; this.w = w; this.h = h; this.q = q;
    const depthTexture = new THREE.DepthTexture(w, h); depthTexture.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture, samples: this.fx.classic ? 0 : q.msaa });
    if (this.fx.classic) this.main.texture.magFilter = this.main.texture.minFilter = THREE.NearestFilter;
    this.common.tDepth.value = depthTexture;
    this.aoA = q.ao ? this.rt(w / 2, h / 2) : null; this.aoB = q.ao ? this.rt(w / 2, h / 2) : null;
    this.mips = []; for (let i = 0; i < q.bloom; i++) this.mips.push(this.rt(w >> (i + 1), h >> (i + 1)));
    this.sh = q.shafts ? this.rt(w / 4, h / 4) : null;
  }
  draw(m, target) { quad.material = m; this.r.setRenderTarget(target); this.r.render(quad, cam); }
  render(scene, camera, time) {
    const L = this.look, F = this.fx, r = this.r, C = this.common;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    C.uNF.value.set(camera.near, camera.far); C.uInvP.value.copy(camera.projectionMatrixInverse); C.uCamW.value.copy(camera.matrixWorld);
    const src = this.main.texture, u = this.fin.uniforms;
    const auto = r.autoClear; r.autoClear = false;
    u.uAO.value = 0; u.tAO.value = this.black; u.tBloom.value = this.black; u.tShaft.value = this.black; u.uShaft.value = 0; u.uBloom.value = 0;
    if (this.aoA && L.ao > 0 && !F.classic) {
      this.ao.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.ao.uniforms.uRad.value = L.aoRad; this.ao.uniforms.uProj.value = camera.projectionMatrix.elements[5] * .5;
      this.draw(this.ao, this.aoA);
      this.aoBlur.uniforms.tSrc.value = this.aoA.texture; this.aoBlur.uniforms.uPx.value.set(1 / this.aoA.width, 1 / this.aoA.height);
      this.draw(this.aoBlur, this.aoB); u.tAO.value = this.aoB.texture; u.uAO.value = L.ao;
    }
    if (this.mips.length && L.bloom > 0 && !F.classic) {
      let s = this.main;
      this.mips.forEach((m, i) => { const d = this.down.uniforms; d.tSrc.value = s.texture; d.uPx.value.set(1 / s.width, 1 / s.height); d.uFirst.value = i ? 0 : 1; d.uThresh.value = L.thresh / L.exp; this.draw(this.down, m); s = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; this.up.uniforms.tSrc.value = a.texture; this.up.uniforms.uPx.value.set(1 / a.width, 1 / a.height); this.draw(this.up, this.mips[i - 1]); }
      u.tBloom.value = this.mips[0].texture; u.uBloom.value = L.bloom / this.mips.length * 2;
    }
    if (this.sh && L.shaft > 0 && !F.classic) {
      const p = camera.position.clone().addScaledVector(this.sun, 1000), fwd = camera.getWorldDirection(new THREE.Vector3()).dot(this.sun);
      if (fwd > .05) {
        p.project(camera); this.shaft.uniforms.tSrc.value = src; this.shaft.uniforms.uSun.value.set(p.x * .5 + .5, p.y * .5 + .5, 0); this.shaft.uniforms.uFar.value = L.shaftFar;
        this.draw(this.shaft, this.sh); u.tShaft.value = this.sh.texture; u.uShaft.value = L.shaft * Math.min(1, (fwd - .05) * 3);
      }
    }
    u.tSrc.value = src; u.uPx.value.set(1 / this.w, 1 / this.h);
    u.uExp.value = L.exp; u.uTime.value = time; u.uSat.value = L.sat; u.uCon.value = L.con; u.uVig.value = L.vig; u.uGrain.value = L.grain;
    u.uCA.value = this.q.fancy ? L.ca : 0; u.uSharp.value = this.q.fancy && !F.classic ? .25 : 0; u.uAspect.value = this.w / this.h;
    u.uFlash.value = F.flash; u.uFlashC.value.fromArray(F.flashC); u.uFade.value = F.fade; u.uHurt.value = F.hurt; u.uClassic.value = F.classic ? 1 : 0;
    u.uFog.value.fromArray(L.fog); u.uFogC.value.fromArray(L.fogC); u.uFogS.value.fromArray(L.fogS); u.uSunD.value.copy(this.sun);
    u.uTint.value.fromArray(L.tint); u.uLift.value.fromArray(L.lift); u.uGain.value.fromArray(L.gain); u.uShaftC.value.fromArray(L.shaftC);
    this.draw(this.fin, null); r.autoClear = auto;
  }
}
