// HDR post chain: bloom, sun shafts, shockwave distortion, speed blur, tone mapping, FXAA.
import { FS_VERT } from './gl.js';

const DOWN = `in vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; out vec4 o;
vec3 f(vec2 d){ vec3 c=texture(tSrc,vUv+d*uPx).rgb; return min(c,vec3(40.)); }
void main(){ vec3 c=f(vec2(0))*.5+(f(vec2(1,1))+f(vec2(-1,1))+f(vec2(1,-1))+f(vec2(-1,-1)))*.125;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-1.0,0.,1.); k=k*k*.5; c*=max(k,l-1.5)/max(l,1e-4); }
  o=vec4(c,1.); }`;
const UP = `in vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; out vec4 o;
void main(){ vec3 c=vec3(0); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=texture(tSrc,vUv+vec2(x,y)*uPx).rgb*w; } o=vec4(c/16.,1.); }`;
const RAYS = `in vec2 vUv; uniform sampler2D tDepth, tSrc; uniform vec2 uSun; uniform float uAmt; out vec4 o;
void main(){ vec2 d=(uSun-vUv)/float(RAY_STEPS); vec2 p=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float acc=0., w=1.;
  for(int i=0;i<RAY_STEPS;i++){ p+=d; float sky=step(.999999,texture(tDepth,p).r); acc+=sky*w; w*=.965; }
  o=vec4(vec3(acc/float(RAY_STEPS))*uAmt,1.); }`;
const FINAL = `in vec2 vUv; uniform sampler2D tScene, tBloom, tRays, tDepth;
uniform vec4 uA; // exposure, bloom, vignette, time
uniform vec4 uB; // speed blur, aberration, saturation, contrast
uniform vec4 uC; // flash rgb, amount
uniform vec4 uD; // desaturate/impact frame, fade, rays, grain
uniform vec4 uWave[4]; // xy center (uv), radius, strength
uniform vec3 uRayCol; uniform vec2 uCenter; uniform float uAspect; uniform vec3 uLift;
out vec4 o;
vec3 aces(vec3 x){ // ACES fitted (Stephen Hill)
  const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.00605,-.07367,-.00605,1.07602);
  x=I*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(O*x,0.,1.); }
void main(){
  vec2 uv=vUv;
  for(int i=0;i<4;i++){ vec4 w=uWave[i]; if(w.w<=0.) continue; vec2 d=(uv-w.xy)*vec2(uAspect,1.); float r=length(d); float k=(r-w.z)/(.04+w.z*.25);
    float a=exp(-k*k)*w.w; uv-=d/max(r,1e-4)/vec2(uAspect,1.)*a*.035*sin(k*2.); }
  vec2 cd=uv-uCenter; float rr=length(cd*vec2(uAspect,1.));
  vec3 c;
  if(uB.x>.001){ c=vec3(0); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    float amt=uB.x*smoothstep(.15,.9,rr)*.09;
    for(int i=0;i<8;i++) c+=texture(tScene,uv-cd*amt*(float(i)+j)/8.).rgb; c/=8.; }
  else c=texture(tScene,uv).rgb;
  if(uB.y>.001){ vec2 off=cd*uB.y*.012; c.r=mix(c.r,texture(tScene,uv+off).r,.8); c.b=mix(c.b,texture(tScene,uv-off).b,.8); }
  c+=texture(tBloom,uv).rgb*uA.y;
  if(uD.z>0.) c+=uRayCol*texture(tRays,uv).r*uD.z;
  c*=uA.x;
  c+=uC.rgb*uC.a;
  c=aces(c*1.25);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,uB.z);
  c=clamp((c-.5)*uB.w+.5,0.,1.);
  c+=uLift*(1.-l);
  if(uD.x>0.){ vec3 inv=vec3(smoothstep(.35,.6,1.-l)); c=mix(c,inv*vec3(1.,.97,.92)+ (1.-inv)*.03,uD.x); }
  vec2 q=vUv-.5; c*=1.-uA.z*dot(q,q)*1.6;
  c=pow(max(c,0.),vec3(1./2.2));
  float g=fract(sin(dot(gl_FragCoord.xy+fract(uA.w)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5;
  c+=g*uD.w;
  c*=1.-uD.y;
  o=vec4(c,dot(c,vec3(.299,.587,.114)));
}`;
const FXAA = `in vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp; out vec4 o;
void main(){
  vec4 M=texture(tSrc,vUv); float nw=texture(tSrc,vUv+vec2(-1,-1)*uPx).a, ne=texture(tSrc,vUv+vec2(1,-1)*uPx).a, sw=texture(tSrc,vUv+vec2(-1,1)*uPx).a, se=texture(tSrc,vUv+vec2(1,1)*uPx).a;
  float mn=min(M.a,min(min(nw,ne),min(sw,se))), mx=max(M.a,max(max(nw,ne),max(sw,se)));
  if(mx-mn<max(.03,mx*.12)){ o=vec4(M.rgb,1.); return; }
  vec2 d=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se)));
  float red=max((nw+ne+sw+se)*.03125,1./128.); d=clamp(d/(min(abs(d.x),abs(d.y))+red),-8.,8.)*uPx;
  vec3 a=.5*(texture(tSrc,vUv-d/6.).rgb+texture(tSrc,vUv+d/6.).rgb); vec3 b=a*.5+.25*(texture(tSrc,vUv-d*.5).rgb+texture(tSrc,vUv+d*.5).rgb);
  float lb=dot(b,vec3(.299,.587,.114)); o=vec4((lb<mn||lb>mx)?a:b,1.); }`;

export class Post {
  constructor(G, q) {
    this.G = G; this.q = q;
    this.down = G.program('down', FS_VERT, DOWN); this.up = G.program('up', FS_VERT, UP);
    this.final = G.program('final', FS_VERT, FINAL); this.fxaa = q.fxaa ? G.program('fxaa', FS_VERT, FXAA) : null;
    this.rays = q.rays ? G.program('rays', FS_VERT, RAYS, { RAY_STEPS: q.rays }) : null;
    this.black = G.solid(0, 0, 0);
    this.fx = { exposure: 1, bloom: 0.5, vignette: 0.35, blur: 0, aberration: 0, saturation: 1.05, contrast: 1.04, flash: [1, 1, 1, 0], impact: 0, fade: 0, rays: 0.25, rayCol: [1, 0.9, 0.7], sun: [0.5, 0.5], waves: new Float32Array(16), center: [0.5, 0.5], grain: 0.02, lift: [0, 0, 0] };
    this.targets = [];
  }
  resize(w, h) {
    for (const t of this.targets) t.free();
    const G = this.G; this.w = w; this.h = h;
    this.scene = G.target(w, h, { depth: 'tex' });
    this.chain = [];
    let cw = w >> 1, ch = h >> 1;
    for (let i = 0; i < (this.q.bloom ?? 5) && cw > 4 && ch > 4; i++) { this.chain.push(G.target(cw, ch)); cw >>= 1; ch >>= 1; }
    this.ldr = this.fxaa ? G.target(w, h, { hdr: false }) : null;
    this.rayT = this.rays ? G.target(w >> 2, h >> 2, { hdr: false }) : null;
    this.targets = [this.scene, ...this.chain, this.ldr, this.rayT].filter(Boolean);
  }
  render(time) {
    const G = this.G, gl = G.gl, f = this.fx;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(false);
    let src = this.scene;
    this.down.use();
    this.chain.forEach((t, i) => { t.bind(); this.down.all({ tSrc: src.tex, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); G.fullscreen(); src = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.up.use();
    for (let i = this.chain.length - 1; i > 0; i--) { const s = this.chain[i]; this.chain[i - 1].bind(); this.up.all({ tSrc: s.tex, uPx: [1 / s.w, 1 / s.h] }); G.fullscreen(); }
    gl.disable(gl.BLEND);
    const rays = this.rayT && f.rays > 0.001;
    if (rays) { this.rayT.bind(); this.rays.use().all({ tDepth: this.scene.depth, tSrc: this.scene.tex, uSun: f.sun, uAmt: 1 }); G.fullscreen(); }
    if (this.ldr) this.ldr.bind(); else G.screen();
    this.final.use().all({ tScene: this.scene.tex, tBloom: this.chain[0]?.tex ?? this.black, tRays: rays ? this.rayT.tex : this.black,
      uA: [f.exposure, this.chain.length ? f.bloom / this.chain.length * 2 : 0, f.vignette, time], uB: [f.blur, f.aberration, f.saturation, f.contrast], uC: f.flash,
      uD: [f.impact, f.fade, rays ? f.rays : 0, f.grain], uWave: f.waves, uRayCol: f.rayCol, uCenter: f.center, uAspect: this.w / this.h, uLift: f.lift });
    G.fullscreen();
    if (this.ldr) { G.screen(); this.fxaa.use().all({ tSrc: this.ldr.tex, uPx: [1 / this.w, 1 / this.h] }); G.fullscreen(); }
    gl.depthMask(true);
  }
}
