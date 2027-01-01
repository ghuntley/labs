// Effects: lit smoke and fire sprites, glows, streaks, ribbons, afterburner
// plumes and heat distortion. Simulation is in absolute world coordinates.
import { ENV } from './common.js';
import { FULLSCREEN_VS } from './gl.js';
import { m4, basis } from './math.js';

// ---------------------------------------------------------------- sprite atlas
// Eight raymarched puffs with six-way lighting.
// A: light from +x, -x, +y, -y.  B: light from +z (viewer), -z, core heat, alpha.
const BAKE = `in vec2 vUv;
uniform sampler3D uVol;
layout(location=0) out vec4 oA;
layout(location=1) out vec4 oB;
float seed;
float dens(vec3 p){
  vec3 q=p*.32+seed*vec3(.37,.71,.13);
  float r=length(p*vec3(1.,1.05,1.));
  vec4 n=textureLod(uVol,q,0.);
  vec4 m=textureLod(uVol,q*2.3+.5,0.);
  float bill=n.r*.65+m.g*.25+m.b*.10;
  float d=(1.-r)*1.25+(bill-.5)*1.5-.28;
  return clamp(d*3.2,0.,1.)*smoothstep(1.,.82,length(p.xy));
}
float shadow(vec3 p,vec3 l){
  float s=0.;
  for(int i=1;i<=6;i++){ float t=float(i)*.11; s+=dens(p+l*t); }
  return exp(-s*.75)*.8+exp(-s*.18)*.2;
}
void main(){
  vec2 cell=floor(vUv*vec2(4.,2.));
  seed=cell.x+cell.y*4.+1.;
  vec2 uv=(fract(vUv*vec2(4.,2.))*2.-1.)*1.02;
  float T=1.; vec4 L=vec4(0); vec3 M=vec3(0); float W=0.;
  const int N=28;
  for(int i=0;i<N;i++){
    float z=1.-(float(i)+.5)/float(N)*2.;
    vec3 p=vec3(uv,z);
    float d=dens(p);
    if(d<.01) continue;
    float a=1.-exp(-d*(2./float(N))*7.);
    float w=T*a;
    L+=w*vec4(shadow(p,vec3(1,0,0)),shadow(p,vec3(-1,0,0)),shadow(p,vec3(0,1,0)),shadow(p,vec3(0,-1,0)));
    float core=clamp(1.15-length(p)*1.25,0.,1.);
    float det=textureLod(uVol,p*.7+seed*.21,0.).g;
    M+=w*vec3(shadow(p,vec3(0,0,1)),shadow(p,vec3(0,0,-1)),clamp(core*(.45+det*1.1),0.,1.));
    W+=w; T*=1.-a;
    if(T<.02)break;
  }
  if(W>1e-4){L/=W;M/=W;} else {L=vec4(.6);M=vec3(.6,.6,0.);}
  oA=L; oB=vec4(M,1.-T);
}`;

const VS = `
layout(location=0) in vec4 iPos;   // rel xyz, size
layout(location=1) in vec4 iCol;   // rgb, alpha
layout(location=2) in vec4 iAx;    // axis xyz (stretch) , rotation
layout(location=3) in vec4 iPrm;   // kind, heat, variant/seed, erosion
uniform mat4 uVP;
uniform vec3 uR, uU;
uniform float uPx;                 // world size of a pixel at 1 m
out vec2 vUv; out vec4 vCol; flat out vec4 vPrm; out vec3 vRel; out float vZ; out vec2 vRot; out float vSize;
void main(){
  vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
  vec3 p=iPos.xyz; float s=iPos.w;
  float d=length(p);
  float kind=iPrm.x;
  vec4 col=iCol;
  // keep distant sprites at least a pixel or so wide
  float mn=d*uPx*(kind>.5?1.1:.7);
  if(s<mn){ col*= kind>.5? (s/mn) : 1.; if(kind<.5) col.a*=s/mn; s=mn; }
  vec3 ax=iAx.xyz; float al=length(ax);
  vec3 w;
  if(al>1e-4){
    vec3 a=ax/al; vec3 side=normalize(cross(a,p/d)+1e-5);
    w=p+side*c.x*s+a*c.y*(al+s);
    vRot=vec2(1,0);
  } else {
    float cs=cos(iAx.w), sn=sin(iAx.w);
    vec2 r=vec2(c.x*cs-c.y*sn,c.x*sn+c.y*cs);
    w=p+(uR*r.x+uU*r.y)*s;
    vRot=vec2(cs,sn);
  }
  vUv=c; vCol=col; vPrm=iPrm; vRel=w; vSize=s;
  gl_Position=uVP*vec4(w,1.);
  vZ=gl_Position.w;
}`;

const FS = ENV + `
in vec2 vUv; in vec4 vCol; flat in vec4 vPrm; in vec3 vRel; in float vZ; in vec2 vRot; in float vSize;
out vec4 o;
uniform sampler2D uA, uB, uDepth, uNoise;
uniform vec2 uInvRes, uNF;
uniform vec3 uSunV;      // sun direction in view space (x right, y up, z toward viewer)
uniform float uGain;     // emissive scale
uniform vec3 uLamps[4]; uniform vec3 uLampCol[4];
float linZ(float z){ z=z*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 fire(float h){
  // blackbody-ish ramp
  vec3 c=mix(vec3(.30,.03,.0),vec3(1.,.20,.02),smoothstep(0.,.4,h));
  c=mix(c,vec3(1.,.42,.07),smoothstep(.35,.8,h));
  c=mix(c,vec3(1.,.72,.35),smoothstep(.8,1.4,h));
  return c*(h*h*3.2+h*.5);
}
void main(){
  float sceneZ=linZ(texture(uDepth,gl_FragCoord.xy*uInvRes).r);
  float kind=vPrm.x;
  float dist=length(vRel); vec3 rd=vRel/dist;
  if(kind<.5){
    // smoke / fire puff
    float soft=clamp((sceneZ-vZ)/(vSize*.6+0.5),0.,1.);
    if(soft<=0.) discard;
    float v=floor(vPrm.z);
    vec2 cell=vec2(mod(v,4.),floor(v/4.));
    vec2 uv=(cell+clamp(vUv*.5+.5,.01,.99))/vec2(4.,2.);
    vec4 A=texture(uA,uv), B=texture(uB,uv);
    float er=vPrm.w;
    float a=clamp((B.a-er)/max(1.-er,.05),0.,1.);
    a*=vCol.a*soft*smoothstep(14.+vSize*.8,45.+vSize*3.,vZ);
    // sun in sprite space
    vec2 l=vec2(uSunV.x*vRot.x+uSunV.y*vRot.y, -uSunV.x*vRot.y+uSunV.y*vRot.x);
    vec3 L=vec3(l,uSunV.z); vec3 L2=L*L;
    float lit=(L.x>0.?A.r:A.g)*L2.x+(L.y>0.?A.b:A.a)*L2.y+(L.z>0.?B.r:B.g)*L2.z;
    float top=(vRot.x>0.?A.b:A.a);
    float amb=.5*(A.r+A.g+A.b+A.a)*.5;
    vec3 c=vCol.rgb*(uSunCol*lit*lit*1.6+mix(uGndAmb,uSkyAmb,.65)*(.25+amb*.8)+uSkyAmb*top*.2);
    for(int i=0;i<4;i++){ vec3 d=uLamps[i]-vRel; c+=min(vCol.rgb+.03,vec3(.5))*uLampCol[i]*(.2+amb)*.25/(1.+dot(d,d)*.003); }
    float h=vPrm.y;
    vec3 e=vec3(0);
    if(h>.001){
      float t=clamp((B.b*1.3+.25)*(h+.15)-.25+(B.g-.4)*.5-er*.5,0.,1.5)*min(h*3.,1.);
      t*=.5+.5*B.a;
      e=fire(t)*uGain;
      c*=1.-clamp(h,0.,1.)*.7;
    }
    float f=fogAmount(rd,dist);
    c=mix(c,fogColor(rd),f);
    o=vec4((c+e*(1.-f*.7))*a,a);
    return;
  }
  float soft=clamp((sceneZ-vZ)/(min(vSize,6.)*.5+.3),0.,1.);
  if(kind<1.5){
    // glow
    float r=length(vUv);
    float g=max(exp(-r*r*5.)-.0067,0.)+.6*exp(-r*r*40.);
    o=vec4(vCol.rgb*g*vCol.a*soft*uGain,0.);
  } else if(kind<2.5){
    // streak: hot core along the axis
    float x=abs(vUv.x), y=vUv.y;
    float g=exp(-x*x*6.)*(1.-x)*smoothstep(1.,.3,abs(y));
    float core=exp(-x*x*30.);
    o=vec4((vCol.rgb*g+vec3(1.,.9,.8)*core*g*dot(vCol.rgb,vec3(.2)))*vCol.a*soft*uGain,0.);
  } else if(kind<3.5){
    // ring
    float r=length(vUv);
    float n=texture(uNoise,vUv*.4+vPrm.z).g;
    float g=0.*step(r,1.);
    o=vec4(vCol.rgb*g*vCol.a*soft*uGain,0.);
  } else if(kind<4.5){
    // star flare / glint
    vec2 q=abs(vUv); float r=length(vUv);
    float g=exp(-r*r*18.)*1.5+exp(-r*5.)*.3*max(1.-r,0.);
    g+=(exp(-q.y*40.)*max(1.-q.x,0.)+exp(-q.x*40.)*max(1.-q.y,0.))*.8;
    o=vec4(vCol.rgb*g*vCol.a*soft*uGain,0.);
  } else {
    // alpha streak (rain, vapour, speed lines), lit flat
    float x=abs(vUv.x);
    float g=(1.-x*x)*smoothstep(1.,.2,abs(vUv.y));
    float a=g*vCol.a*soft;
    vec3 c=vCol.rgb*(uSunCol*.45+uSkyAmb);
    o=vec4(c*a,a);
  }
}`;

// ---------------------------------------------------------------- ribbons
const RVS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
layout(location=2) in vec4 aUv; // along, across, emissive, seed
uniform mat4 uVP;
out vec4 vCol; out vec4 vUv; out vec3 vRel; out float vZ;
void main(){ vCol=aCol; vUv=aUv; vRel=aPos; gl_Position=uVP*vec4(aPos,1.); vZ=gl_Position.w; }`;
const RFS = ENV + `
in vec4 vCol; in vec4 vUv; in vec3 vRel; in float vZ;
out vec4 o;
uniform sampler2D uDepth, uNoise; uniform vec2 uInvRes, uNF; uniform float uGain, uSmoke;
float linZ(float z){ z=z*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
void main(){
  float sceneZ=linZ(texture(uDepth,gl_FragCoord.xy*uInvRes).r);
  float soft=clamp((sceneZ-vZ)/3.,0.,1.);
  float x=vUv.y;
  float dist=length(vRel); vec3 rd=vRel/dist;
  if(vUv.z>.5){
    float g=max(1.-x*x,0.); g*=g;
    o=vec4(vCol.rgb*g*vCol.a*soft*uGain,0.); return;
  }
  float n=texture(uNoise,vec2(vUv.x*.02,x*.12+vUv.w)).g;
  float n2=texture(uNoise,vec2(vUv.x*.07+vUv.w,x*.3)).a;
  float prof=max(1.-x*x,0.);
  float a=clamp(prof*(.55+n*.9+(n2-.5)*.6)-.12,0.,1.)*vCol.a*soft*smoothstep(10.,60.,vZ);
  float s=max(dot(rd,uSunDir),0.);
  float shade=.65+.35*(1.-abs(x+.3)) ;
  vec3 c=vCol.rgb*(uSunCol*(.5*shade+.5*pow(s,6.))+uSkyAmb*.8)*uSmoke;
  c=applyFog(c,rd,dist);
  o=vec4(c*a,a);
}`;

// ---------------------------------------------------------------- plumes
const PVS = `
layout(location=0) in vec3 aP; // angle-space cylinder: x,y on unit circle, z 0..1
uniform mat4 uVP, uM;
uniform vec4 uPlume; // length, radius, power, seed
out vec3 vL; out vec3 vN; out vec3 vRel;
void main(){
  float t=aP.z;
  float r=uPlume.y*(.95+.1*sin(t*3.14159)-.8*t*t);
  vec3 p=vec3(aP.xy*r,t*uPlume.x);
  vL=vec3(aP.xy,t);
  vN=mat3(uM)*vec3(aP.xy,.15);
  vec4 w=uM*vec4(p,1.); vRel=w.xyz;
  gl_Position=uVP*w;
}`;
const PFS = `
in vec3 vL; in vec3 vN; in vec3 vRel;
out vec4 o;
uniform vec4 uPlume; uniform float uTime, uGain; uniform sampler2D uNoise; uniform vec3 uTintP; uniform float uLayer;
void main(){
  float t=vL.z, pw=uPlume.z;
  vec3 V=normalize(-vRel);
  float facing=abs(dot(normalize(vN),V));
  float body=facing*facing;
  float ang=atan(vL.y,vL.x);
  float n=texture(uNoise,vec2(ang*.3+uPlume.w,t*.8-uTime*7.)).g;
  float n2=texture(uNoise,vec2(ang*.6,t*1.7-uTime*11.+uPlume.w)).a;
  float fall=pow(max(1.-t,0.),1.6)*smoothstep(0.,.04,t);
  // shock diamonds
  float k=t*uPlume.x/(uPlume.y*2.6);
  float dia=pow(.5+.5*cos(k*6.2832),6.)*exp(-t*3.5);
  vec3 blue=vec3(.35,.45,1.), orange=vec3(1.,.42,.12), pink=vec3(1.,.35,.45);
  vec3 c=mix(blue,mix(pink,orange,smoothstep(.1,.5,t)),smoothstep(.0,.3,t));
  c=mix(c,uTintP,.35);
  float I=body*fall*(.55+.9*n)*(.7+.6*n2);
  vec3 col=c*I*(.25+1.1*pw)+vec3(1.,.7,.5)*dia*body*body*(.5+2.5*pw)*uLayer;
  col+=vec3(.5,.6,1.)*body*exp(-t*14.)*(.4+1.2*pw);
  o=vec4(col*uGain*(.25+.75*pw),0.);
}`;

// ---------------------------------------------------------------- haze
const HVS = `
layout(location=0) in vec4 iPos; layout(location=1) in vec4 iCol; layout(location=2) in vec4 iAx; layout(location=3) in vec4 iPrm;
uniform mat4 uVP; uniform vec3 uR,uU;
out vec2 vUv; out vec4 vP; out float vZ;
void main(){
  vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
  vec3 p=iPos.xyz; float s=iPos.w; vec3 ax=iAx.xyz; float al=length(ax); vec3 w;
  if(al>1e-4){ vec3 a=ax/al; vec3 side=normalize(cross(a,normalize(p))+1e-5); w=p+side*c.x*s+a*c.y*(al+s*.5);} 
  else w=p+(uR*c.x+uU*c.y)*s;
  vUv=c; vP=vec4(iPrm.xy,iCol.a,iPrm.z);
  gl_Position=uVP*vec4(w,1.); vZ=gl_Position.w;
}`;
const HFS = `
in vec2 vUv; in vec4 vP; in float vZ; out vec4 o;
uniform sampler2D uNoise,uDepth; uniform float uTime; uniform vec2 uInvRes,uNF;
float linZ(float z){ z=z*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
void main(){
  float sz=linZ(texture(uDepth,gl_FragCoord.xy*uInvRes).r);
  if(sz<vZ-2.) discard;
  float r=length(vUv);
  vec2 d;
  if(vP.x>.5){ // shockwave
    float e=(r-.8)*7.; float g=exp(-e*e);
    d=normalize(vUv+1e-4)*g*.006;
  } else {
    float m=max(1.-r,0.);
    vec2 q=vUv*vec2(.35,.25)+vec2(vP.w,uTime*1.5);
    d=(vec2(texture(uNoise,q).g,texture(uNoise,q+.37).g)-.5)*.012*m*m;
  }
  o=vec4(d*vP.z,0.,0.);
}`;

const STRIDE = 16;
export const PUFF = 0, GLOW = 1, STREAK = 2, RING = 3, STAR = 4, WISP = 5, HAZE = 10, SHOCK = 11;

export class Fx {
  constructor(R) {
    this.R = R; const G = this.G = R.G, gl = this.gl = G.gl;
    this.scale = R.q.particles;
    this.max = Math.round(2600 * Math.max(0.5, this.scale));
    // bake atlas
    const cell = R.q.tex >= 512 ? 192 : 96;
    const rt = G.target(cell * 4, cell * 2, [gl.RGBA8, gl.RGBA8], { mips: true });
    const bp = G.program(FULLSCREEN_VS, BAKE, '', 'puffbake');
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    G.bind(rt); bp.use().set('uVol', R.vol); G.fullscreen();
    gl.deleteProgram(bp.p);
    rt.colors.forEach(c => G.mip(c));
    this.atlas = rt;

    this.prog = G.program(VS, FS, '', 'fx');
    this.rprog = G.program(RVS, RFS, '', 'ribbon');
    this.pprog = G.program(PVS, PFS, '', 'plume');
    this.cap = this.max + 1500;
    this.inst = this.makeInst(this.cap);
    if (R.q.haze && G.half) { this.hprog = G.program(HVS, HFS, '', 'haze'); this.hinst = this.makeInst(64); }

    // ribbon buffer
    this.rcap = 24000;
    this.rdata = new Float32Array(this.rcap * 11);
    this.rvao = gl.createVertexArray(); gl.bindVertexArray(this.rvao);
    this.rbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.rbuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.rdata.byteLength, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 4, 3], [2, 4, 7]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o * 4); });
    gl.bindVertexArray(null);

    // plume cylinder
    const v = [], idx = [], S = 14, N = 10;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2; v.push(Math.cos(a), Math.sin(a), j / N); }
    for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; idx.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
    this.pmesh = G.mesh(new Float32Array(v), [[0, 3]], new Uint16Array(idx));
    this.M = m4();

    this.parts = []; this.pool = [];
    this.trails = [];
    this.lights = [];
    this.timers = [];
    this.order = [];
    this.seed = 12345;
    this.fb = gl.createFramebuffer();
    this.air = [0, 0, 0]; // velocity of the medium effects drift in
    this.begin();
  }

  makeInst(cap) {
    const gl = this.gl;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, cap * STRIDE * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, buf, cap, n: 0, data: new Float32Array(cap * STRIDE) };
  }

  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  rr(a, b) { return a + (b - a) * this.rnd(); }
  dir() { const z = this.rr(-1, 1), a = this.rr(0, 6.2832), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; }
  count(n) { return Math.max(1, Math.round(n * this.scale)); }

  clear() { this.pool.push(...this.parts); this.parts = []; this.trails = []; this.lights = []; this.timers = []; }

  // ------------------------------------------------------------ simulation
  spawn(kind, p, v, life, s0, s1) {
    if (this.parts.length >= this.max) return DUMMY;
    const q = this.pool.pop() || { p: [0, 0, 0], v: [0, 0, 0], c: [1, 1, 1] };
    q.kind = kind; q.p[0] = p[0]; q.p[1] = p[1]; q.p[2] = p[2];
    q.v[0] = v[0]; q.v[1] = v[1]; q.v[2] = v[2];
    q.age = 0; q.life = life; q.s0 = s0; q.s1 = s1;
    q.c[0] = q.c[1] = q.c[2] = 1; q.a = 1; q.heat = 0; q.cool = 2; q.drag = 0; q.grav = 0;
    q.rot = this.rr(0, 6.283); q.spin = 0; q.var = Math.floor(this.rnd() * 8); q.stretch = 0;
    q.owner = false; q.fin = 0.05; q.fout = 0.5; q.erode = 0.6; q.carry = 1; q.trail = 0; q.tt = 0;
    this.parts.push(q);
    return q;
  }
  light(p, v, col, life, size = 1) {
    if (this.lights.length > 12) this.lights.shift();
    this.lights.push({ p: p.slice(), v: v.slice(), c: col, age: 0, life, size });
  }
  after(t, fn) { this.timers.push({ t, fn }); }

  update(dt) {
    if (dt <= 0) return;
    for (const t of this.timers) { t.t -= dt; if (t.t <= 0) t.fn(); }
    if (this.timers.length) this.timers = this.timers.filter(t => t.t > 0);
    const air = this.air;
    let n = 0;
    const P = this.parts, len = P.length;
    for (let i = 0; i < len; i++) {
      const q = P[i];
      q.age += dt;
      if (q.age >= q.life) { this.pool.push(q); continue; }
      if (q.drag) {
        const k = Math.exp(-q.drag * dt);
        for (let j = 0; j < 3; j++) { const m = air[j] * q.carry; q.v[j] = m + (q.v[j] - m) * k; }
      }
      q.v[1] -= q.grav * dt;
      q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt;
      q.rot += q.spin * dt;
      if (q.heat > 0) q.heat = Math.max(0, q.heat - q.cool * dt * (0.35 + q.heat));
      P[n++] = q;
    }
    P.length = n;
    for (let i = 0; i < n; i++) {
      const q = P[i];
      if (q.trail) {
        q.tt -= dt;
        if (q.tt <= 0) {
          q.tt = 0.035 / Math.max(0.5, this.scale);
          const s = this.spawn(PUFF, q.p, [q.v[0] * 0.3 + air[0] * 0.7 * q.carry, q.v[1] * 0.3, q.v[2] * 0.3 + air[2] * 0.7 * q.carry], this.rr(0.5, 1.0), q.trail, q.trail * 2.6);
          s.c[0] = s.c[1] = s.c[2] = 0.05; s.a = 0.45; s.heat = 0.75; s.cool = 3.5; s.drag = 2; s.carry = q.carry; s.spin = this.rr(-1, 1);
        }
      }
    }
    for (const l of this.lights) { l.age += dt; for (let j = 0; j < 3; j++) l.p[j] += l.v[j] * dt; }
    this.lights = this.lights.filter(l => l.age < l.life);
    for (const t of this.trails) {
      for (const pt of t.pts) { pt.age += dt; pt.p[0] += air[0] * t.carry * dt; pt.p[1] += (air[1] * t.carry + t.rise) * dt; pt.p[2] += air[2] * t.carry * dt; }
      while (t.pts.length && t.pts[0].age > t.life) t.pts.shift();
      t.idle += dt;
    }
    this.trails = this.trails.filter(t => t.pts.length || !t.done);
  }

  // ------------------------------------------------------------ recipes
  // `v` is the world velocity inherited from the source.
  explosion(p, v, size = 1, o = {}) {
    const S = size, carry = o.carry ?? 1;
    // Thin out smoke when the sky is already full of it, so targets stay readable.
    const crowd = Math.max(0.35, Math.min(1, 1.25 - this.parts.length / (500 * Math.max(0.4, this.scale))));
    const at = sp => { const d = this.dir(); return [v[0] + d[0] * sp, v[1] + d[1] * sp, v[2] + d[2] * sp]; };
    const off = r => { const d = this.dir(), k = r * this.rnd(); return [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]; };
    // flash
    let q = this.spawn(GLOW, p, v, 0.22, 25 * S, 45 * S); q.c[0] = 1; q.c[1] = 0.55; q.c[2] = 0.25; q.a = 2.2; q.fin = 0; q.fout = 1; q.drag = 1.5; q.carry = carry;
    q = this.spawn(GLOW, p, v, 1.2, 25 * S, 45 * S); q.c[0] = 1; q.c[1] = 0.35; q.c[2] = 0.08; q.a = 0.5; q.fin = 0.05; q.fout = 1; q.drag = 1.5; q.carry = carry;
    this.light(p, v, [9 * S, 4 * S, 1.4 * S], 0.9, S);
    // fireball core
    const nf = this.count((8 + 4 * Math.min(S, 3)) * (0.5 + 0.5 * crowd));
    for (let i = 0; i < nf; i++) {
      q = this.spawn(PUFF, off(5 * S), at(this.rr(10, 38) * S), this.rr(1.1, 1.9) * (0.85 + S * 0.15), this.rr(6, 10) * S, this.rr(12, 19) * S);
      const g = this.rr(0.025, 0.06); q.c[0] = g; q.c[1] = g * 0.95; q.c[2] = g * 0.9;
      q.a = 0.95; q.heat = this.rr(1.1, 1.6); q.cool = this.rr(0.6, 1.1) / Math.sqrt(S); q.drag = 3.2; q.spin = this.rr(-0.8, 0.8); q.fin = 0.01; q.fout = 0.6; q.carry = carry * 0.9; q.grav = -2;
    }
    // fast flame licks
    for (let i = 0; i < this.count(6); i++) {
      q = this.spawn(PUFF, p, at(this.rr(45, 80) * S), this.rr(0.6, 1.1), 4 * S, this.rr(8, 12) * S);
      q.c[0] = q.c[1] = q.c[2] = 0.05; q.a = 0.9; q.heat = 1.5; q.cool = 1.6; q.drag = 5; q.fin = 0; q.carry = carry;
    }
    // lingering smoke
    if (!o.small) for (let i = 0; i < this.count((3 + 2 * Math.min(S, 3)) * crowd); i++) {
      q = this.spawn(PUFF, off(7 * S), at(this.rr(5, 16) * S), this.rr(1.6, 2.6) * (0.85 + S * 0.15), 8 * S, this.rr(15, 23) * S);
      const g = this.rr(0.04, 0.09); q.c[0] = g; q.c[1] = g; q.c[2] = g;
      q.a = 0.5 * crowd; q.heat = 0.5; q.cool = 1.5; q.drag = 2; q.spin = this.rr(-0.4, 0.4); q.fin = 0.12; q.fout = 0.75; q.carry = carry * 0.8; q.grav = -3;
    }
    // sparks
    for (let i = 0; i < this.count(22 * Math.min(1.6, 0.6 + S * 0.4)); i++) {
      q = this.spawn(STREAK, p, at(this.rr(50, 150) * Math.sqrt(S)), this.rr(0.4, 1.2), 0.5 * Math.sqrt(S), 0.2);
      q.c[0] = 1; q.c[1] = this.rr(0.4, 0.7); q.c[2] = 0.15; q.a = 8; q.drag = 1.6; q.grav = 15; q.stretch = 0.045; q.fin = 0; q.fout = 0.6; q.carry = carry;
    }
    // burning fragments
    if (!o.small) for (let i = 0; i < this.count((2 + S * 1.5) * crowd); i++) {
      q = this.spawn(GLOW, p, at(this.rr(30, 70) * Math.sqrt(S)), this.rr(0.8, 1.6), 2.2, 1);
      q.c[0] = 1; q.c[1] = 0.5; q.c[2] = 0.15; q.a = 5; q.drag = 0.8; q.grav = 20; q.trail = 1.6 * Math.sqrt(S); q.carry = carry; q.fout = 0.4;
    }
    if (S >= 1.5 || o.ring) {
      q = this.spawn(RING, p, v, 0.5, 8 * S, 70 * S); q.c[0] = 1; q.c[1] = 0.8; q.c[2] = 0.6; q.a = 0.5; q.fin = 0; q.fout = 1; q.drag = 1.5; q.carry = carry;
      q = this.spawn(SHOCK, p, v, 0.6, 10 * S, 80 * S); q.a = 1.5; q.fin = 0; q.fout = 1; q.carry = carry;
    }
    q = this.spawn(HAZE, p, v, 1.4, 14 * S, 26 * S); q.a = 1.2; q.fin = 0.1; q.fout = 0.8; q.drag = 2; q.carry = carry;
  }

  bigExplosion(p, v, size, n = 5, spread = 20) {
    this.explosion(p, v, size, { ring: true });
    for (let i = 1; i < n; i++) {
      const d = this.dir(), t = i * this.rr(0.12, 0.22);
      this.after(t, () => this.explosion([p[0] + v[0] * t + d[0] * spread, p[1] + v[1] * t + d[1] * spread * 0.5, p[2] + v[2] * t + d[2] * spread], v, size * this.rr(0.45, 0.7), { small: i % 2 === 1 }));
    }
  }

  pop(p, v, s = 1) {
    let q = this.spawn(GLOW, p, v, 0.2, 10 * s, 20 * s); q.c[0] = 1; q.c[1] = 0.65; q.c[2] = 0.35; q.a = 4; q.fin = 0; q.fout = 1;
    for (let i = 0; i < this.count(4); i++) {
      const d = this.dir();
      q = this.spawn(PUFF, p, [v[0] + d[0] * 12 * s, v[1] + d[1] * 12 * s, v[2] + d[2] * 12 * s], this.rr(0.7, 1.3), 2.5 * s, this.rr(5, 8) * s);
      q.c[0] = q.c[1] = q.c[2] = 0.12; q.a = 0.7; q.heat = 1.2; q.cool = 3; q.drag = 3; q.fin = 0;
    }
    this.sparks(p, v, 8, s);
  }

  sparks(p, v, n = 5, s = 1) {
    for (let i = 0; i < this.count(n); i++) {
      const d = this.dir(), sp = this.rr(30, 90);
      const q = this.spawn(STREAK, p, [v[0] + d[0] * sp, v[1] + d[1] * sp, v[2] + d[2] * sp], this.rr(0.15, 0.4), 0.3 * s, 0.1);
      q.c[0] = 1; q.c[1] = 0.65; q.c[2] = 0.3; q.a = 8; q.stretch = 0.04; q.drag = 2; q.fin = 0; q.grav = 10;
    }
  }

  flak(p, v) {
    let q = this.spawn(GLOW, p, v, 0.18, 12, 22); q.c[0] = 1; q.c[1] = 0.55; q.c[2] = 0.25; q.a = 5; q.fin = 0; q.fout = 1;
    for (let i = 0; i < this.count(7); i++) {
      const d = this.dir(), sp = this.rr(8, 26);
      q = this.spawn(PUFF, p, [v[0] + d[0] * sp, v[1] + d[1] * sp, v[2] + d[2] * sp], this.rr(1.2, 2.2), 3, this.rr(7, 11));
      q.c[0] = q.c[1] = q.c[2] = 0.035; q.a = 0.85; q.heat = 1.1; q.cool = 4.5; q.drag = 4; q.fin = 0.01; q.spin = this.rr(-1, 1);
    }
    this.sparks(p, v, 10, 1);
    this.light(p, v, [5, 2.2, 0.8], 0.3);
  }

  smoke(p, v, s, dark = 0.08, heat = 0, life = 1.6, a = 0.5) {
    const q = this.spawn(PUFF, p, v, life * this.rr(0.8, 1.2), s, s * 3.5);
    q.c[0] = q.c[1] = q.c[2] = dark; q.a = a; q.heat = heat; q.cool = 3; q.drag = 1.5; q.spin = this.rr(-0.8, 0.8); q.fin = 0.05; q.fout = 0.7;
    return q;
  }

  splash(p, s = 1, col = [0.8, 0.85, 0.9]) {
    for (let i = 0; i < this.count(12); i++) {
      const a = this.rr(0, 6.28), r = this.rr(2, 14) * s;
      const q = this.spawn(PUFF, [p[0] + Math.cos(a) * r * 0.5, p[1], p[2] + Math.sin(a) * r * 0.5], [Math.cos(a) * r, this.rr(20, 60) * s, Math.sin(a) * r], this.rr(1.5, 2.8), 5 * s, this.rr(12, 20) * s);
      q.c[0] = col[0]; q.c[1] = col[1]; q.c[2] = col[2]; q.a = 0.6; q.drag = 1.2; q.grav = 14; q.carry = 0; q.fin = 0.05; q.fout = 0.7;
    }
  }

  flare(p, v) {
    const q = this.spawn(GLOW, p, v, this.rr(1.0, 1.5), 1.8, 1.1);
    q.c[0] = 1; q.c[1] = 0.62; q.c[2] = 0.35; q.a = 2.6; q.drag = 1.5; q.grav = 14; q.fin = 0; q.fout = 0.5;
    q.trail = 0;
    return q;
  }

  // ------------------------------------------------------------ trails
  trail(o = {}) {
    const t = { pts: [], head: null, life: 1.6, w0: 0.5, w1: 4, col: [0.8, 0.8, 0.8], a: 0.5, gap: 6, carry: 1, rise: 0, glow: false, done: false, idle: 0, seed: this.rnd(), len: 0, max: 60, ...o };
    this.trails.push(t);
    return t;
  }
  extend(t, p, k = 1) {
    const last = t.pts[t.pts.length - 1];
    t.head = t.head || [0, 0, 0];
    t.head[0] = p[0]; t.head[1] = p[1]; t.head[2] = p[2]; t.k = k;
    if (last) {
      const d = Math.hypot(p[0] - last.p[0], p[1] - last.p[1], p[2] - last.p[2]);
      if (d < t.gap) return;
      t.len += d;
    }
    t.pts.push({ p: [p[0], p[1], p[2]], age: 0, u: t.len, k });
    if (t.pts.length > t.max) t.pts.shift();
  }
  endTrail(t) { if (t) { t.done = true; t.head = null; } }

  // ------------------------------------------------------------ per-frame immediate geometry
  begin() { this.inst.n = 0; if (this.hinst) this.hinst.n = 0; this.rn = 0; this.plumes = []; }

  // Immediate sprite in camera-relative coordinates.
  sprite(kind, x, y, z, s, r, g, b, a, ax = 0, ay = 0, az = 0, heat = 0, v = 0, er = 0, rot = 0) {
    const I = kind >= HAZE ? this.hinst : this.inst;
    if (!I || I.n >= I.cap) return;
    const d = I.data; let o = I.n++ * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = ax; d[o + 9] = ay; d[o + 10] = az; d[o + 11] = rot;
    d[o + 12] = kind >= HAZE ? kind - HAZE : kind; d[o + 13] = heat; d[o + 14] = v; d[o + 15] = er;
  }
  plume(pos, b, radius, len, power, seed, tint) { this.plumes.push({ pos, b, radius, len, power, seed, tint }); }

  // Immediate ribbon through camera-relative points.
  ribbon(pts, width, col, alpha, glow = true) {
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      this.seg(a, b, width * (a[3] ?? 1), width * (b[3] ?? 1), col, alpha * (a[4] ?? 1), alpha * (b[4] ?? 1), i * 10, i * 10 + 10, glow ? 1 : 0, 0.3);
    }
  }
  seg(a, b, wa, wb, col, aa, ab, ua, ub, glow, seed) {
    if (this.rn + 6 > this.rcap) return;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    let sx = dy * a[2] - dz * a[1], sy = dz * a[0] - dx * a[2], sz = dx * a[1] - dy * a[0];
    const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    const D = this.rdata; let o = this.rn * 11;
    const put = (p, w, s, al, u) => {
      D[o] = p[0] + sx * w * s; D[o + 1] = p[1] + sy * w * s; D[o + 2] = p[2] + sz * w * s;
      D[o + 3] = col[0]; D[o + 4] = col[1]; D[o + 5] = col[2]; D[o + 6] = al;
      D[o + 7] = u; D[o + 8] = s; D[o + 9] = glow; D[o + 10] = seed; o += 11;
    };
    put(a, wa, -1, aa, ua); put(a, wa, 1, aa, ua); put(b, wb, 1, ab, ub);
    put(a, wa, -1, aa, ua); put(b, wb, 1, ab, ub); put(b, wb, -1, ab, ub);
    this.rn += 6;
  }

  // Pick the strongest lights near the focus for this frame.
  gatherLights(cam, focus, gain, extra = []) {
    const all = extra.slice();
    for (const l of this.lights) {
      const k = (1 - l.age / l.life) ** 2;
      const rel = [l.p[0] - cam[0], l.p[1] - cam[1], l.p[2] - cam[2]];
      const d = Math.hypot(rel[0] - focus[0], rel[1] - focus[1], rel[2] - focus[2]);
      all.push({ rel, c: l.c.map(c => c * k * gain), w: (l.c[0] * k) / (1 + d * d * 0.0004) });
    }
    all.sort((a, b) => b.w - a.w);
    const P = new Float32Array(12), C = new Float32Array(12);
    for (let i = 0; i < 4 && i < all.length; i++) { P.set(all[i].rel, i * 3); C.set(all[i].c, i * 3); }
    return { lamps: P, lampCol: C };
  }

  // ------------------------------------------------------------ draw
  draw(world, f) {
    const R = this.R, G = this.G, gl = this.gl, cam = R.cam, cp = cam.pos;
    const gain = f.fxGain || 1;
    // Simulated particles go first, back to front; immediate glows follow.
    const I = this.inst;
    const nImm = I.n;
    const list = this.order; list.length = 0;
    const fw = cam.f;
    for (const q of this.parts) {
      const x = q.p[0] - cp[0], y = q.p[1] - cp[1], z = q.p[2] - cp[2];
      const d = x * fw[0] + y * fw[1] + z * fw[2];
      if (d < -q.s1 || d > 9000) continue;
      q.d = d; list.push(q);
    }
    list.sort((a, b) => b.d - a.d);
    const room = Math.min(list.length, I.cap - nImm);
    I.data.copyWithin(room * STRIDE, 0, nImm * STRIDE);
    I.n = 0;
    const air = this.air;
    for (let i = list.length - room; i < list.length; i++) {
      const q = list[i], u = q.age / q.life;
      const grow = 1 - (1 - u) * (1 - u) * (1 - u * 0.5);
      const s = q.s0 + (q.s1 - q.s0) * Math.min(1, grow);
      let a = q.a;
      if (q.fin > 0 && u < q.fin) a *= u / q.fin;
      if (u > 1 - q.fout) a *= (1 - u) / q.fout;
      // glows sweeping past the lens fade instead of flooding it
      if (q.kind === GLOW || q.kind === STREAK) a *= Math.max(0, Math.min(1, (q.d - 6) / (14 + s * 2)));
      const x = q.p[0] - cp[0], y = q.p[1] - cp[1], z = q.p[2] - cp[2];
      if (q.kind >= HAZE) { this.sprite(q.kind, x, y, z, s, 0, 0, 0, a, 0, 0, 0, 0, q.var * 0.37); this.sprite(GLOW, 0, 0, 1e5, 0, 0, 0, 0, 0); continue; }
      if (q.stretch) {
        const k = q.stretch;
        this.sprite(q.kind, x, y, z, s, q.c[0], q.c[1], q.c[2], a, (q.v[0] - air[0]) * k, (q.v[1] - air[1]) * k, (q.v[2] - air[2]) * k + 1e-3);
      } else this.sprite(q.kind, x, y, z, s, q.c[0], q.c[1], q.c[2], a, 0, 0, 0, q.heat, q.kind === PUFF ? q.var : q.var * 0.13, q.kind === PUFF ? q.erode * u * u : 0, q.rot);
    }
    I.n = room + nImm;

    // trails -> ribbon vertices
    const A = [0, 0, 0], B = [0, 0, 0];
    for (const t of this.trails) {
      const n = t.pts.length;
      if (!n) continue;
      for (let i = 0; i < n; i++) {
        const p0 = t.pts[i], p1 = i + 1 < n ? t.pts[i + 1] : null;
        const e = p1 ? p1.p : t.head;
        if (!e) break;
        const u0 = p0.age / t.life, u1 = p1 ? p1.age / t.life : 0;
        for (let j = 0; j < 3; j++) { A[j] = p0.p[j] - cp[j]; B[j] = e[j] - cp[j]; }
        const w0 = t.w0 + (t.w1 - t.w0) * Math.sqrt(u0), w1 = t.w0 + (t.w1 - t.w0) * Math.sqrt(u1);
        const f0 = (1 - u0) * (1 - u0) * Math.min(1, i / 3 + 0.2), f1 = (1 - u1) * (1 - u1);
        this.seg(A, B, w0, w1, t.col, t.a * f0 * p0.k, t.a * f1 * (p1 ? p1.k : t.k), p0.u, p1 ? p1.u : t.len + 5, t.glow ? 1 : 0, t.seed);
      }
    }

    // colour-only framebuffer so shaders can read depth
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    if (this.fbTex !== R.scene.tex) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.scene.tex, 0); this.fbTex = R.scene.tex; }
    gl.viewport(0, 0, R.W, R.H);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    const common = { uVP: R.vp, uDepth: R.scene.depth, uInvRes: [1 / R.W, 1 / R.H], uNF: [R.near, R.far], uNoise: R.tex.noise, uGain: gain, uSmoke: world.env.smoke ?? 1 };

    if (this.rn) {
      this.rprog.use().all(world.u).all(common);
      gl.bindVertexArray(this.rvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rbuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rdata, 0, this.rn * 11);
      gl.drawArrays(gl.TRIANGLES, 0, this.rn);
    }
    if (this.plumes.length) {
      const P = this.pprog.use().all({ uVP: R.vp, uTime: f.time || 0, uGain: gain, uNoise: R.tex.noise });
      for (const pl of this.plumes) {
        basis(this.M, pl.b.r, pl.b.u, pl.b.f, pl.pos, 1);
        P.set('uM', this.M).set('uTintP', pl.tint || [1, 0.5, 0.2]);
        P.set('uLayer', 0.3).set('uPlume', [pl.len, pl.radius * 1.05, pl.power, pl.seed]); this.pmesh.draw();
        P.set('uLayer', 1).set('uPlume', [pl.len * 0.7, pl.radius * 0.6, pl.power, pl.seed + 0.5]); this.pmesh.draw();
      }
    }
    if (I.n) {
      const L = world.sky.sunDir, dt3 = a => a[0] * L[0] + a[1] * L[1] + a[2] * L[2];
      this.prog.use().all(world.u).all(common).all({
        uR: cam.r, uU: cam.u, uA: this.atlas.colors[0], uB: this.atlas.colors[1], uPx: 1 / (R.proj[5] * R.H * 0.5),
        uSunV: [dt3(cam.r), dt3(cam.u), -dt3(cam.f)], uLamps: f.lamps || Z12, uLampCol: f.lampCol || Z12,
      });
      gl.bindVertexArray(I.vao); gl.bindBuffer(gl.ARRAY_BUFFER, I.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, I.data, 0, I.n * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, I.n);
    }

    // distortion
    R.hazeRT = null;
    if (this.hinst && this.hinst.n && f.haze !== false) {
      const w = R.W >> 2, h = R.H >> 2;
      if (!this.hrt || this.hrt.w !== Math.max(1, w) || this.hrt.h !== Math.max(1, h)) { G.free(this.hrt); this.hrt = G.target(w, h, gl.RGBA16F); }
      G.bind(this.hrt); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.hprog.use().all({ uVP: R.vp, uR: cam.r, uU: cam.u, uNoise: R.tex.noise, uDepth: R.scene.depth, uTime: f.time || 0, uInvRes: [1 / this.hrt.w, 1 / this.hrt.h], uNF: [R.near, R.far] });
      const H = this.hinst;
      gl.bindVertexArray(H.vao); gl.bindBuffer(gl.ARRAY_BUFFER, H.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, H.data, 0, H.n * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, H.n);
      R.hazeRT = this.hrt;
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
const Z12 = new Float32Array(12);
const DUMMY = { p: [0, 0, 0], v: [0, 0, 0], c: [0, 0, 0] };
