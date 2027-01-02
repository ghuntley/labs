// The end of the homeworld: the crust splits into plates, a fireball boils out of the core
// and the field of Doctor Device rolls on through the swarm.
import * as THREE from './three.js';
import { U } from './materials.js';
import { rng, clamp, smooth } from '../util.js';
import { T } from '../tuning.js';

// Value noise in three dimensions from one texture fetch.
let N3;
function noise3() {
  if (N3) return N3;
  const r = rng(99), a = Uint8Array.from({ length: 65536 }, () => r() * 256), b = Uint8Array.from({ length: 65536 }, () => r() * 256), d = new Uint8Array(65536 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = y * 256 + x, j = ((y + 239) & 255) * 256 + ((x + 37) & 255);
    d[i * 4] = a[i]; d[i * 4 + 1] = a[j]; d[i * 4 + 2] = b[i]; d[i * 4 + 3] = b[j];
  }
  N3 = new THREE.DataTexture(d, 256, 256); N3.wrapS = N3.wrapT = THREE.RepeatWrapping; N3.magFilter = N3.minFilter = THREE.LinearFilter; N3.needsUpdate = true;
  return N3;
}
const NOISE = `
uniform sampler2D tN3;
vec2 n3(vec3 x){ vec3 p=floor(x), f=fract(x); f=f*f*(3.-2.*f); vec2 uv=p.xy+vec2(37.,239.)*p.z+f.xy;
  vec4 t=textureLod(tN3,(uv+.5)/256.,0.); return mix(t.xz,t.yw,f.z); }
float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<OCT;i++){ s+=a*n3(p).x; p=p.yzx*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s/(1.-2.*a); }
// heaped billows
float billow(vec3 p){ float s=0., a=.5; for(int i=0;i<OCT;i++){ s+=a*abs(n3(p).x*2.-1.); p=p.zxy*2.07+vec3(5.1,1.3,7.7); a*=.5; } return s/(1.-2.*a); }
// from embers through flame to the white-blue of the field
vec3 heat(float h){ h=max(h,0.);
  vec3 c=mix(vec3(.3,.015,.0),vec3(1.,.2,.02),smoothstep(.05,.4,h));
  c=mix(c,vec3(1.,.55,.12),smoothstep(.4,.75,h)); c=mix(c,vec3(1.,.92,.8),smoothstep(.75,1.1,h));
  return c*(h*h*h*3.+h*.3); }
`;

// ---------------------------------------------------------------- crust plates
function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2, V = [], F = [];
  for (const [x, y, z] of [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]) V.push(new THREE.Vector3(x, y, z).normalize());
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const mid = new Map(), m = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = mid.get(k); if (i === undefined) { i = V.length; V.push(V[a].clone().add(V[b]).normalize()); mid.set(k, i); } return i; };
    faces = faces.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  F.push(...faces); return { V, F };
}

function crust(r, plates, level) {
  const R = rng(41), { V, F } = icosphere(level);
  // roughen the lattice so that fractures run jagged
  for (const v of V) v.add(new THREE.Vector3(R.range(-1, 1), R.range(-1, 1), R.range(-1, 1)).multiplyScalar(0.12 / (1 << level))).normalize();
  const seeds = Array.from({ length: plates }, (_, i) => { const y = 1 - 2 * (i + 0.5) / plates, a = i * 2.39996, s = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * s + R.range(-0.2, 0.2), y + R.range(-0.2, 0.2), Math.sin(a) * s + R.range(-0.2, 0.2)).normalize(); });
  const c = new THREE.Vector3();
  const owner = F.map(f => { c.set(0, 0, 0); for (const i of f) c.add(V[i]); c.normalize(); let best = 0, bd = -2; seeds.forEach((s, i) => { const d = s.dot(c); if (d > bd) { bd = d; best = i; } }); return best; });
  const edges = new Map(), key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  F.forEach((f, i) => { for (let k = 0; k < 3; k++) { const e = key(f[k], f[(k + 1) % 3]); (edges.get(e) || edges.set(e, []).get(e)).push(i); } });
  const rim = new Set(); for (const [e, l] of edges) if (l.length === 2 && owner[l[0]] !== owner[l[1]]) { rim.add(Math.floor(e / 65536)); rim.add(e % 65536); }
  const near = new Set(); for (const f of F) if (f.some(i => rim.has(i))) for (const i of f) near.add(i);

  const P = [], N = [], D = [], C = [], A = [], K = [];
  const groups = seeds.map(() => []); owner.forEach((o, i) => groups[o].push(i));
  const n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  groups.forEach((g, o) => {
    if (!g.length) return;
    const ctr = new THREE.Vector3(); for (const i of g) for (const k of F[i]) ctr.add(V[k]); ctr.normalize();
    const depth = R.range(0.72, 0.86), mid = ctr.clone().multiplyScalar(r * 0.9);
    const axis = new THREE.Vector3(R.range(-1, 1), R.range(-1, 1), R.range(-1, 1)).cross(ctr).normalize(), speed = R.range(0.5, 1.6), spin = R.range(0.3, 1.3), seed = R();
    const top = i => V[i].clone().multiplyScalar(r), low = i => V[i].clone().lerp(ctr, 0.6).normalize().multiplyScalar(r * depth);
    const put = (p, nn, d, kind, glow) => { P.push(p.x - mid.x, p.y - mid.y, p.z - mid.z); N.push(nn.x, nn.y, nn.z); D.push(d.x, d.y, d.z); C.push(mid.x, mid.y, mid.z, speed); A.push(axis.x, axis.y, axis.z, spin); K.push(kind, glow, seed); };
    const flat = (a, b, d, kind, ga, gb, gd) => { n.crossVectors(e1.subVectors(b, a), e2.subVectors(d, a)).normalize(); const da = a.clone().normalize(), db = b.clone().normalize(), dd = d.clone().normalize(); put(a, n, da, kind, ga); put(b, n, db, kind, gb); put(d, n, dd, kind, gd); };
    const glowOf = i => (rim.has(i) ? 1 : near.has(i) ? 0.35 : 0);
    for (const i of g) {
      const f = F[i];
      for (const k of f) put(top(k), V[k], V[k], 0, glowOf(k));
      flat(low(f[0]), low(f[2]), low(f[1]), 1, 1, 1, 1);
      for (let k = 0; k < 3; k++) {
        const a = f[k], b = f[(k + 1) % 3], l = edges.get(key(a, b));
        if (l.length === 2 && owner[l[0]] === owner[l[1]]) continue;
        const ta = top(a), tb = top(b), la = low(a), lb = low(b);
        flat(ta, la, tb, 1, 0.15, 1, 0.15); flat(tb, la, lb, 1, 0.15, 1, 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry(), at = (k, a, s) => geo.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  at('position', P, 3); at('normal', N, 3); at('aD', D, 3); at('aC', C, 4); at('aA', A, 4); at('aK', K, 3);
  return geo;
}

const CRUST_V = `attribute vec3 aD; attribute vec4 aC; attribute vec4 aA; attribute vec3 aK; uniform float uT; uniform vec3 uHit; uniform float uR;
varying vec3 vN; varying vec3 vD; varying vec3 vK; varying vec3 vW; varying float vF;
vec3 rot(vec3 v, vec3 k, float a){ float c=cos(a), s=sin(a); return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c); }
void main(){
  vec3 dir=normalize(aC.xyz); float lag=acos(clamp(dot(dir,uHit),-1.,1.))/3.1416;
  float t=max(uT-lag*.3,0.);
  float go=uR*aC.w*(1.7*(1.-exp(-t*.6))+t*.14);
  float a=t*aA.w; float shrink=1.-smoothstep(.2,3.,t)*.3-smoothstep(6.,9.,t)*.7;
  vec3 p=aC.xyz+dir*go+rot(position*shrink,aA.xyz,a);
  vN=rot(normal,aA.xyz,a); vD=aD; vK=aK; vF=lag;
  vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const CRUST_F = `#define OCT 3
${NOISE}
uniform sampler2D tMap,tC; uniform vec3 uSun,uO; uniform float uTime,uT; varying vec3 vN; varying vec3 vD; varying vec3 vK; varying vec3 vW; varying float vF;
void main(){
  vec3 d=normalize(vD), n=normalize(vN); float cool=exp(-max(uT,0.)*.6);
  float rock=fbm(d*16.+vK.z*20.); vec2 fine=n3(d*70.);
  vec3 bump=normalize(n+(vec3(fine,rock)-.5)*1.2);
  vec3 toC=uO-vW; float dc=length(toC); float core=max(dot(bump,toC/dc),0.)*exp(-dc*.03)*cool;
  float lit=smoothstep(-.1,.8,dot(bump,uSun));
  vec3 o;
  if(vK.x<.5){
    vec2 uv=vec2(fract(atan(d.z,-d.x)/6.2832),1.-acos(clamp(d.y,-1.,1.))/3.1416);
    vec2 dx=dFdx(uv), dy=dFdy(uv); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5);
    vec3 a=textureGrad(tMap,uv,dx,dy).rgb; float c=textureGrad(tC,uv+vec2(uTime*.004,0.),dx,dy).r;
    vec3 col=mix(a*1.4,vec3(1.),c*.7*(1.-smoothstep(0.,.5,uT)));
    col=mix(col,vec3(.09,.07,.06)*(.3+rock*1.2),smoothstep(0.,1.,uT)*.8);
    o=col*(lit*1.4+.05);
    float crack=smoothstep(.75,1.1,vK.y+(rock-.5)*.8);
    float veins=(1.-smoothstep(0.,.018,abs(rock-.5)))*smoothstep(.3,.6,fine.x);
    o+=heat((crack*.75+veins*.5)*(.35+.75*cool));
  } else {
    float h=vK.y*vK.y*(.5+.8*rock)+ (1.-smoothstep(0.,.03,abs(rock-.5)))*.4;
    o=vec3(.08,.065,.06)*(.3+rock)*(lit+.1)+heat(h*(.3+.7*cool));
  }
  o+=vec3(1.,.4,.12)*core*.5;
  gl_FragColor=vec4(o,1.); }`;

// ---------------------------------------------------------------- the fireball, marched through a volume
const BALL_V = `uniform float uS, uZ; varying vec3 vW; varying vec3 vO;
void main(){ vO=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 f=normalize(cameraPosition-vO);
  vec3 rt=normalize(cross(vec3(0.,1.,0.)+vec3(1e-3,0.,0.),f)), up=cross(f,rt);
  vW=vO+f*uZ+(rt*position.x+up*position.y)*uS; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const BALL_F = `${NOISE}
uniform float uT, uRad, uR, uHalf; uniform vec3 uSun; varying vec3 vW; varying vec3 vO;
void main(){
  vec3 ro=(cameraPosition-vO)/uRad, rd=normalize(vW-cameraPosition);
  float b=dot(ro,rd), c=dot(ro,ro)-1., h=b*b-c; if(h<0.) discard; h=sqrt(h);
  float t0=max(-b-h,0.), t1=-b+h; if(uHalf>0.) t1=min(t1,-b); else t0=max(t0,-b);
  if(t1<=t0) discard;
  float dt=(t1-t0)/float(STEPS);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float t=t0+dt*j, age=max(uT,0.);
  float cool=exp(-age*.45), fade=1.-smoothstep(3.5,9.,age), hollow=smoothstep(1.,6.,age);
  vec3 acc=vec3(0.); float tr=1.;
  for(int i=0;i<STEPS;i++){
    vec3 p=ro+rd*t; t+=dt; float r=length(p); vec3 dir=p/max(r,1e-3);
    vec2 w=n3(dir*2.+3.);
    vec3 q3=p*3.6+(w.xyx-.5)*1.8-dir*age*.3;
    float q=fbm(q3), bl=billow(q3*1.9+4.);
    float shape=.42+.28*w.y-r+(q-.5)*.8+(bl-.3)*.7;
    float dens=smoothstep(0.,.1,shape)*(1.-smoothstep(.8,1.,r));
    dens*=mix(1.,smoothstep(.2,.6,r+(q-.5)*.6),hollow);
    dens*=mix(1.,smoothstep(.35,.6,q),hollow*.7);
    if(dens<.01) continue;
    float deep=clamp(shape*3.,0.,1.);
    float temp=((.75-r)*1.3+deep*.5+(q-.5)*2.-(bl-.3)*1.6+.2)*(.3+.95*cool);
    float a=1.-exp(-dens*dt*16.);
    float sun=clamp(dot(dir,uSun)*.6+.4,0.,1.);
    vec3 smoke=vec3(.035,.03,.03)*(.3+1.5*sun)*(.3+bl*2.5)+vec3(.12,.03,.01)*cool;
    acc+=tr*a*(smoke+heat(temp)*1.4);
    tr*=1.-a; if(tr<.03) break;
  }
  gl_FragColor=vec4(acc*fade,(1.-tr)*fade*.95); }`;

// Light around the core and rays thrown out through the gaps.
const GLARE_F = `${NOISE}
uniform float uT, uA, uRad, uS; varying vec3 vW; varying vec3 vO;
void main(){
  vec3 f=normalize(cameraPosition-vO), rt=normalize(cross(vec3(0.,1.,0.)+vec3(1e-3,0.,0.),f)), up=cross(f,rt);
  vec3 d=vW-vO; vec2 p=vec2(dot(d,rt),dot(d,up))/uS; float r=length(p); if(r>1.) discard;
  vec2 dir=p/max(r,1e-4); float k=r*uS/uRad;
  float rays=n3(vec3(dir*4.,uT*.4)).x*n3(vec3(dir*11.,uT*.7+5.)).y;
  rays=pow(rays*2.,4.);
  float glow=exp(-k*2.2)*.35+exp(-k*4.)*1.;
  float beam=rays*exp(-k*1.8)*.6;
  float streak=exp(-abs(p.y)*120.)*exp(-abs(p.x)*5.)*.5;
  float win=1.-smoothstep(.5,1.,r);
  vec3 c=mix(vec3(1.,.5,.2),vec3(.7,.88,1.),exp(-max(uT,0.)*1.2));
  gl_FragColor=vec4(c*(glow+beam+streak)*win*uA,1.); }`;

// The front of the field: a ragged disc of light.
const FRONT_F = `${NOISE}
uniform float uT, uA; varying vec2 vP;
void main(){
  float r=length(vP); if(r>1.15) discard; vec2 dir=vP/max(r,1e-4);
  float a=fbm(vec3(dir*3.,uT*.4)), b=fbm(vec3(vP*7.,uT*.8));
  float e=r-1.+(a-.5)*.25+(b-.5)*.1;
  float lead=exp(-abs(e)*14.)*smoothstep(.35,.75,b+a*.5-.2);
  float tail=e<0.?exp(e*6.)*smoothstep(.4,.8,b)*.6:0.;
  vec3 c=mix(vec3(.3,.55,1.),vec3(.85,.95,1.),lead);
  gl_FragColor=vec4(c*(lead*1.3+tail)*uA*smoothstep(.25,.6,r)*(1.-smoothstep(1.05,1.15,r)),1.); }`;

export class PlanetBurst {
  constructor(parent, p, { map, clouds, sun, q, hit }) {
    this.r = p.r; this.o = new THREE.Vector3(p.x, 0, p.z);
    const lite = q.density < 0.7, steps = q.fx < 0.4 ? 8 : lite ? 12 : 24, oct = lite ? 3 : 4;
    const defs = `#define STEPS ${steps}\n#define OCT ${oct}\n`;
    this.root = new THREE.Group(); this.root.position.copy(this.o); this.root.visible = false; parent.add(this.root);
    const u = this.u = { tN3: { value: noise3() }, uT: { value: 0 }, uR: { value: p.r }, uRad: { value: p.r }, uSun: { value: sun }, uHit: hit, uO: { value: this.o }, uTime: U.uTime };
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = order; this.root.add(m); return m; };
    this.crust = add(crust(p.r, lite ? 26 : 64, lite ? 3 : 4), new THREE.ShaderMaterial({ uniforms: { ...u, tMap: { value: map }, tC: { value: clouds } }, vertexShader: CRUST_V, fragmentShader: CRUST_F }), 0);
    const quad = () => new THREE.PlaneGeometry(2, 2);
    const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    this.halves = [-1, 1].map(h => add(quad(), new THREE.ShaderMaterial({ ...over, uniforms: { ...u, uS: { value: 10 }, uZ: { value: 0 }, uHalf: { value: h } }, vertexShader: BALL_V, fragmentShader: defs + BALL_F }), h < 0 ? 8 : 9));
    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.glare = add(quad(), new THREE.ShaderMaterial({ ...glow, depthTest: false, uniforms: { ...u, uS: { value: 10 }, uZ: { value: 0 }, uA: { value: 0 } }, vertexShader: BALL_V, fragmentShader: defs + GLARE_F }), 15);
    this.front = add(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...glow, side: THREE.DoubleSide, uniforms: { ...u, uA: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: defs + FRONT_F }), 12);
    const R = rng(7); this.sparks = Array.from({ length: Math.round(70 * Math.max(0.35, q.fx)) }, () => {
      const d = new THREE.Vector3(R.range(-1, 1), R.range(-0.8, 0.8), R.range(-1, 1)).normalize();
      return { d, v: R.range(10, 34), life: R.range(1, 3.2), w: R.range(0.08, 0.22), hot: R() };
    });
  }

  update(b, cam, beams) {
    const r = this.r, t = b - T.planetCrackS, u = this.u;
    this.root.visible = t < 9;
    if (!this.root.visible) return;
    u.uT.value = Math.max(t, 0);
    this.crust.visible = t > 0 && t < 9;
    const rad = r * (1.5 + 2.1 * (1 - Math.exp(-Math.max(t, 0) * 1.1)) + Math.max(t, 0) * 0.12);
    u.uRad.value = rad;
    const dist = cam.distanceTo(this.o);
    for (const [i, m] of this.halves.entries()) {
      m.visible = t > 0 && t < 9;
      const z = i ? Math.min(rad * 0.45, dist * 0.5) : -rad * 0.45;
      m.material.uniforms.uZ.value = z; m.material.uniforms.uS.value = rad * 1.25 * Math.max(0.2, (dist - z) / dist);
    }
    const g = this.glare.material.uniforms;
    g.uS.value = rad * 2.4;
    g.uA.value = t < 0 ? smooth(b / T.planetCrackS) * 0.25 : (1.4 * Math.exp(-t * 2.5) + 0.3 * Math.exp(-t * 0.5)) * (1 - smooth((t - 4) / 4));
    const F = r + Math.max(t, 0) * 22; this.front.visible = t > 0 && t < 3.2; this.front.scale.set(F, 1, F);
    this.front.material.uniforms.uA.value = smooth(t / 0.15) * (1 - smooth((t - 0.5) / 2.6)) * 0.6;
    if (t > 0) for (const s of this.sparks) {
      if (t > s.life) continue;
      const k = 1 - t / s.life, at = tt => r * 0.8 + s.v * 1.6 * (1 - Math.exp(-tt / 1.6)), a = at(t), c = at(Math.max(0, t - 0.07)), o = this.o, d = s.d;
      beams.add(o.x + d.x * c, o.y + d.y * c, o.z + d.z * c, o.x + d.x * a, o.y + d.y * a, o.z + d.z * a, s.w, s.hot > 0.85 ? 0xc8e8ff : 0xff7020, 2.5, clamp(k * 1.5, 0, 1));
    }
  }
}
