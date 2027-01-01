// HDR post chain: bloom pyramid, sun shafts, composite (heat haze, speed blur,
// tonemap, grade) and a final FXAA + sharpen pass.

const DOWN = `
uniform sampler2D uSrc; uniform vec2 uTx; uniform float uFirst; uniform float uExposure;
vec3 s(vec2 o){ vec3 c=texture(uSrc,vUv+o*uTx).rgb; return c; }
float lw(vec3 c){ return 1./(1.+dot(c,vec3(.3,.6,.1))*uExposure); }
void main(){
  vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));
  if(uFirst>0.){
    a=min(a,vec3(400.));b=min(b,vec3(400.));c=min(c,vec3(400.));d=min(d,vec3(400.));e=min(e,vec3(400.));
    float wa=lw(a),wb=lw(b),wc=lw(c),wd=lw(d),we=lw(e)*2.;
    o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);
  } else {
    vec3 f=s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2));
    o=vec4(((a+b+c+d)*.125+e*.25+f*.0625),1.);
  }
}`;
const UP = `
uniform sampler2D uSrc; uniform sampler2D uBase; uniform vec2 uTx; uniform float uMix;
void main(){
  vec3 c=vec3(0);
  c+=texture(uSrc,vUv).rgb*4.;
  c+=(texture(uSrc,vUv+vec2(uTx.x,0)).rgb+texture(uSrc,vUv-vec2(uTx.x,0)).rgb+texture(uSrc,vUv+vec2(0,uTx.y)).rgb+texture(uSrc,vUv-vec2(0,uTx.y)).rgb)*2.;
  c+=texture(uSrc,vUv+uTx).rgb+texture(uSrc,vUv-uTx).rgb+texture(uSrc,vUv+vec2(uTx.x,-uTx.y)).rgb+texture(uSrc,vUv+vec2(-uTx.x,uTx.y)).rgb;
  o=vec4(mix(texture(uBase,vUv).rgb,c/16.,uMix),1.);
}`;

// Screen-space light shafts from the bright sky around the sun.
const SHAFT_MASK = `
uniform sampler2D uSrc; uniform sampler2D uDepth; uniform vec3 uSunUv; uniform float uAspect; uniform float uExposure;
void main(){
  vec2 d=(vUv-uSunUv.xy)*vec2(uAspect,1.);
  float z=texture(uDepth,vUv).r;
  vec3 c=texture(uSrc,vUv).rgb;
  float m=exp(-dot(d,d)*5.);
  float sky=z>=.99999?1.:0.;
  o=vec4(min(c*uExposure,vec3(6.))*m*sky,1.);
}`;
const SHAFT_BLUR = `
uniform sampler2D uSrc; uniform vec3 uSunUv; uniform float uLen;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec2 d=(uSunUv.xy-vUv)*uLen/float(SHAFTS);
  vec2 uv=vUv+d*ign(gl_FragCoord.xy);
  vec3 c=vec3(0); float w=1.,ws=0.;
  for(int i=0;i<SHAFTS;i++){ c+=texture(uSrc,uv).rgb*w; ws+=w; w*=.96; uv+=d; }
  o=vec4(c/ws,1.);
}`;

const COMPOSITE = `
uniform sampler2D uSrc; uniform sampler2D uBloom; uniform sampler2D uShaft; uniform sampler2D uHaze; uniform sampler2D uDepth;
uniform vec2 uTx;
uniform float uExposure, uBloomAmt, uTime, uAspect;
uniform vec4 uGrade;   // sat, contrast, vignette, grain
uniform vec3 uTint;
uniform vec4 uSpeed;   // centre xy, blur amount, chroma
uniform vec4 uSunUv;   // xy, visibility, flare strength
uniform vec3 uSunCol;
uniform vec4 uFx;      // damage, flash, fade-to-white/black, desaturate
uniform vec3 uFadeCol;
uniform vec3 uFlashCol;
uniform float uShaftAmt;
uniform vec2 uNF;

vec3 aces(vec3 x){
  // ACES fitted (Stephen Hill)
  const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 m=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  vec3 v=i*x; vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081;
  return clamp(m*(a/b),0.,1.);
}
float hash(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float linZ(float z){ z=z*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }

vec3 flare(vec2 uv){
  vec2 asp=vec2(uAspect,1.);
  vec2 s=(uSunUv.xy-.5)*asp, p=(uv-.5)*asp;
  vec3 c=vec3(0);
  vec2 d=p-s; float r=length(d);
  c+=uSunCol*(exp(-r*9.)*.25+exp(-r*30.)*.5);
  c+=uSunCol*vec3(.7,.85,1.2)*exp(-abs(d.y)*90.)*exp(-abs(d.x)*2.5)*.12;
  for(int i=0;i<5;i++){
    float fi=float(i);
    float k=-.4-fi*.33+sin(fi*7.)*.15;
    vec2 g=s*k; float gr=.03+.05*fract(fi*.618+.2);
    float gd=length(p-g);
    vec3 gc=.5+.5*cos(vec3(0,2,4)+fi*1.7);
    c+=uSunCol*mix(vec3(1),gc,.5)*smoothstep(gr,gr*.7,gd)*(.018+.02*smoothstep(gr*.5,gr,gd));
  }
  return c*uSunUv.z*uSunUv.w;
}

void main(){
  vec2 uv=vUv;
  #ifdef HAZE
  vec2 hz=texture(uHaze,uv).rg;
  uv+=hz;
  #endif
  vec2 cd=(uv-uSpeed.xy);
  float rr=length(cd*vec2(uAspect,1.));
  vec3 c=texture(uSrc,uv).rgb;
  #ifdef BLUR
  if(uSpeed.z>.001||uSpeed.w>.0001){
    float z=linZ(texture(uDepth,uv).r);
    float far_=smoothstep(45.,120.,z);
    float amt=uSpeed.z*smoothstep(.25,.95,rr)*far_;
    vec2 off=cd*uSpeed.w*rr*far_;
    if(amt>.0005||uSpeed.w>.0001){
      float j=ign(gl_FragCoord.xy+fract(uTime)*60.);
      vec3 acc=vec3(0);
      for(int i=0;i<BLUR;i++){
        vec2 q=uv-cd*amt*((float(i)+j)/float(BLUR));
        if(uSpeed.w>.0001) acc+=vec3(texture(uSrc,q+off).r,texture(uSrc,q).g,texture(uSrc,q-off).b);
        else acc+=texture(uSrc,q).rgb;
      }
      c=acc/float(BLUR);
    }
  }
  #endif
  vec3 b=texture(uBloom,uv).rgb;
  c=mix(c,b,uBloomAmt);
  c*=uExposure;
  c+=texture(uShaft,uv).rgb*uShaftAmt;
  if(uSunUv.z>.001) c+=flare(vUv);
  c*=uTint;
  c+=uFlashCol*uFx.y;
  // grade in a log-ish space
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=max(mix(vec3(l),c,uGrade.x*(1.-uFx.w)),0.);
  c=.18*pow(max(c,vec3(1e-6))/.18,vec3(uGrade.y));
  vec2 v=(vUv-.5)*vec2(1.,.85);
  float vg=dot(v,v);
  c*=1.-uGrade.z*smoothstep(.08,.6,vg);
  if(uFx.x>0.) c=mix(c,c*vec3(1.3,.25,.18)+vec3(.12,0,0),uFx.x*smoothstep(.05,.4,vg));
  c=aces(c*1.25);
  c=mix(c,uFadeCol,uFx.z);
  c=pow(c,vec3(1./2.2));
  float g=hash(gl_FragCoord.xy+fract(uTime*7.)*431.)-.5;
  c+=g*uGrade.w;
  o=vec4(c,dot(c,vec3(.299,.587,.114)));
}`;

const FXAA = `
uniform sampler2D uSrc; uniform vec2 uTx; uniform float uSharp; uniform float uOn;
void main(){
  vec4 m=texture(uSrc,vUv);
  vec3 c=m.rgb;
  float nw=texture(uSrc,vUv+vec2(-1,-1)*uTx).a, ne=texture(uSrc,vUv+vec2(1,-1)*uTx).a;
  float sw=texture(uSrc,vUv+vec2(-1,1)*uTx).a, se=texture(uSrc,vUv+vec2(1,1)*uTx).a;
  float lo=min(m.a,min(min(nw,ne),min(sw,se))), hi=max(m.a,max(max(nw,ne),max(sw,se)));
  if(uOn>0.&&hi-lo>max(.03,hi*.12)){
    vec2 dir=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se)));
    float red=max((nw+ne+sw+se)*.03125,1./128.);
    dir=clamp(dir/(min(abs(dir.x),dir.y)+red),-8.,8.)*uTx;
    vec3 a=.5*(texture(uSrc,vUv-dir/6.).rgb+texture(uSrc,vUv+dir/6.).rgb);
    vec3 b=a*.5+.25*(texture(uSrc,vUv-dir*.5).rgb+texture(uSrc,vUv+dir*.5).rgb);
    float lb=dot(b,vec3(.299,.587,.114));
    c=(lb<lo||lb>hi)?a:b;
  } else if(uSharp>0.){
    vec3 n=texture(uSrc,vUv+vec2(0,uTx.y)).rgb+texture(uSrc,vUv-vec2(0,uTx.y)).rgb+texture(uSrc,vUv+vec2(uTx.x,0)).rgb+texture(uSrc,vUv-vec2(uTx.x,0)).rgb;
    c=clamp(c+(c-n*.25)*uSharp,0.,1.);
  }
  o=vec4(c,1.);
}`;

export class Post {
  constructor(G, q) {
    this.G = G; this.q = q;
    const gl = G.gl;
    this.down = G.pass(DOWN, '', 'down');
    this.up = G.pass(UP, '', 'up');
    let d = '';
    if (q.blur) d += `#define BLUR ${q.blur}\n`;
    if (q.haze) d += '#define HAZE\n';
    this.comp = G.pass(COMPOSITE, d, 'composite');
    this.fxaa = G.pass(FXAA, '', 'fxaa');
    if (q.shafts) {
      this.mask = G.pass(SHAFT_MASK, '', 'shaftmask');
      this.sblur = G.pass(SHAFT_BLUR, `#define SHAFTS ${q.shafts}`, 'shaftblur');
    }
    this.black = G.texture(1, 1, gl.RGBA8, { data: new Uint8Array(4) });
    this.targets = [];
  }
  resize(w, h) {
    const G = this.G, gl = G.gl;
    this.targets.forEach(t => G.free(t));
    this.targets = [];
    const mk = (w, h, f, o) => { const t = G.target(w, h, f, o); this.targets.push(t); return t; };
    this.w = w; this.h = h;
    this.mips = []; this.ups = [];
    let bw = w >> 1, bh = h >> 1;
    const n = this.q.bloom || 5;
    for (let i = 0; i < n && bw >= 4 && bh >= 4; i++) {
      this.mips.push(mk(bw, bh, G.hdrSmall));
      this.ups.push(mk(bw, bh, G.hdrSmall));
      bw >>= 1; bh >>= 1;
    }
    this.ldr = mk(w, h, gl.RGBA8);
    if (this.q.shafts) { this.s0 = mk(w >> 2, h >> 2, G.hdrSmall); this.s1 = mk(w >> 2, h >> 2, G.hdrSmall); }
  }
  render(src, depth, haze, f) {
    const G = this.G, gl = G.gl;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    let prev = src;
    this.down.use().set('uExposure', f.exposure);
    this.mips.forEach((m, i) => {
      G.bind(m);
      this.down.set('uSrc', prev).set('uTx', [1 / prev.w, 1 / prev.h]).set('uFirst', i ? 0 : 1);
      G.fullscreen(); prev = m;
    });
    this.up.use().set('uMix', 0.6);
    for (let i = this.mips.length - 2; i >= 0; i--) {
      G.bind(this.ups[i]);
      this.up.set('uSrc', prev).set('uBase', this.mips[i]).set('uTx', [1 / prev.w, 1 / prev.h]);
      G.fullscreen(); prev = this.ups[i];
    }
    let shaft = this.black;
    if (this.s0 && f.shaft > 0.001) {
      G.bind(this.s0);
      this.mask.use().all({ uSrc: this.mips[1] || src, uDepth: depth, uSunUv: f.sunUv.slice(0, 3), uAspect: this.w / this.h, uExposure: f.exposure });
      G.fullscreen();
      G.bind(this.s1);
      this.sblur.use().all({ uSrc: this.s0, uSunUv: f.sunUv.slice(0, 3), uLen: 0.7 });
      G.fullscreen();
      shaft = this.s1;
    }
    const direct = !this.q.fxaa;
    G.bind(direct ? null : this.ldr);
    this.comp.use().all({
      uSrc: src, uBloom: prev, uShaft: shaft, uHaze: haze || this.black, uDepth: depth,
      uTx: [1 / this.w, 1 / this.h], uExposure: f.exposure, uBloomAmt: f.bloom, uTime: f.time, uAspect: this.w / this.h,
      uGrade: f.grade, uTint: f.tint, uSpeed: f.speed, uSunUv: f.sunUv, uSunCol: f.sunCol, uFx: f.fx,
      uFadeCol: f.fadeCol, uFlashCol: f.flashCol, uShaftAmt: shaft === this.black ? 0 : f.shaft, uNF: f.nf,
    });
    G.fullscreen();
    if (!direct) {
      G.bind(null);
      this.fxaa.use().all({ uSrc: this.ldr, uTx: [1 / this.w, 1 / this.h], uSharp: f.sharp ?? 0.25, uOn: 1 });
      G.fullscreen();
    }
  }
  free() {
    this.targets.forEach(t => this.G.free(t));
    for (const p of [this.down, this.up, this.comp, this.fxaa, this.mask, this.sblur]) if (p) this.G.gl.deleteProgram(p.p);
    this.G.free(this.black);
  }
}
