// Shared scenery built on the stage: globes, shields, holograms, Troy, the gate, ground and simple props.
import * as THREE from './three.js';
import { COMMON, ENV, BRDF, SHADOW, POM } from './glsl.js';
import { surfaceMaterial, prep } from './surface.js';
import { all, tex, tiled, raw } from './lib.js';
import { rng, fbm, clamp } from '../util.js';

const U = v => ({ value: v });
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C3 = a => new THREE.Color(a[0], a[1], a[2]);
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const WV = /* glsl */`varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vUv;
void main(){ vL=position; vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const WH = /* glsl */`${COMMON}\n${ENV}\nvarying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vUv;\n`;

export function mesh(S, geo, mat, keep = false) {
  const m = new THREE.Mesh(geo, mat); m.userData.free = !keep; S.extra.add(m); return m;
}
export function shader(S, frag, u = {}, o = {}) { return new THREE.ShaderMaterial({ uniforms: { ...S.R.env, tNoise: U(S.T.noise), ...u }, vertexShader: WV, fragmentShader: WH + 'uniform sampler2D tNoise;\n' + frag, ...o }); }

// ------------------------------------------------------------ textures
export const pbrSet = async n => { const [a, t, h] = await Promise.all([tiled(`t/${n}_a.webp`, true), tiled(`t/${n}_n.webp`), tiled(`t/${n}_h.webp`)]); return { a, n: t, h }; };
export const pbrSets = async (...names) => all(Object.fromEntries(names.map(n => [n, pbrSet(n)])));

// ------------------------------------------------------------ props with PBR materials
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = (() => { const g = f(); const n = g.attributes.position.count; g.setAttribute('aux', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); return g; })());
// A unit box with chamfered edges.
function bevelBox(b = 0.04) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, v = V3(), c = V3(), h = 0.5 - b;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const f = x => (Math.abs(x) > 0.4 ? Math.sign(x) * 0.5 : Math.sign(x) * h);
    v.set(f(v.x), f(v.y), f(v.z)); c.set(clamp(v.x, -h, h), clamp(v.y, -h, h), clamp(v.z, -h, h));
    const d = v.clone().sub(c).normalize(); v.copy(c).addScaledVector(d, b); p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, d.x, d.y, d.z);
  }
  return g;
}
const turned = (r0, r1, seg, b = 0.06) => { const g = new THREE.LatheGeometry([[0, -0.5], [r0 - b, -0.5], [r0, -0.5 + b], [r1, 0.5 - b], [r1 - b, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), seg); return g; };
export const G = {
  box: () => geo('box', () => bevelBox()),
  cyl: () => geo('cyl', () => turned(1, 1, 24)),
  cone: () => geo('cone', () => new THREE.CylinderGeometry(0.02, 1, 1, 12)),
  cup: () => geo('cup', () => new THREE.CylinderGeometry(1, 0.7, 1, 14, 1, false)),
  ball: () => geo('ball', () => new THREE.SphereGeometry(1, 32, 20)),
  low: () => geo('low', () => new THREE.IcosahedronGeometry(1, 1)),
  hex: () => geo('hex', () => { const g = turned(1, 1, 6, 0.08).toNonIndexed(); g.computeVertexNormals(); return g; }),
  ring: () => geo('ring', () => new THREE.TorusGeometry(1, 0.12, 12, 64).rotateX(Math.PI / 2)),
  hoop: () => geo('hoop', () => new THREE.TorusGeometry(1, 0.03, 8, 96)),
  disc: () => geo('disc', () => turned(1, 1, 64, 0.03)),
  half: () => geo('half', () => new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, 0, Math.PI)),
  gem: () => geo('gem', () => { const g = new THREE.IcosahedronGeometry(1, 0); return g; }),
};

// An instanced prop. set: {a, n} scanned maps or null.
export class Props {
  constructor(S, g, o = {}, max = 64) {
    const set = o.set || { a: S.T.rockA, n: S.T.rockN };
    this.mat = surfaceMaterial(S.R.env, 'pbr', { a: set.a, n: set.n, h: set.h, pom: S.R.q.pom, depth: o.depth, clip: o.clip, bevel: o.bevel, noise: S.T.noise, shadows: S.R.shadows, texK: o.set ? (o.texK ?? 1) : 0, rough: o.rough ?? 0.5, metal: o.metal ?? 0, col: o.col, emis: o.emis || 0, nstr: o.nstr ?? 1, double: o.double, uv: o.uv || o.clip, sss: o.sss, sssK: o.sssK, wear: o.wear, seams: o.seams, edge: o.edge ?? (g === 'box' && o.metal ? 0.8 : 0), imp: o.imp });
    this.b = S.own(typeof g === 'string' ? G[g]() : g, this.mat, max); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = V3(); this.s = V3(); this.k = o.k || 1;
  }
  // x y z, size, rotation (yaw, pitch, roll), tint, and heat/flash/emission
  put(x, y, z, sx, sy = sx, sz = sx, yaw = 0, pitch = 0, roll = 0, t = W, em = 0, heat = 0, flash = 0) {
    this.e.set(pitch, yaw, roll, 'YXZ'); this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(sx, sy, sz));
    this.b.push(this.m, heat, flash, em, 0, t[0], t[1], t[2], this.k); return this;
  }
  // A cylinder or box stretched between two points.
  span(ax, ay, az, bx, by, bz, r, t = W, em = 0, heat = 0) {
    const d = this.p.set(bx - ax, by - ay, bz - az), l = d.length() || 1e-3; this.q.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
    this.m.compose(this.p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), this.q, this.s.set(r, l, r));
    this.b.push(this.m, heat, 0, em, 0, t[0], t[1], t[2], this.k); return this;
  }
  raw(m, t = W, em = 0, heat = 0, flash = 0) { this.b.push(m, heat, flash, em, 0, t[0], t[1], t[2], this.k); return this; }
}
const W = [1, 1, 1], UP = V3(0, 1, 0);

// ------------------------------------------------------------ globes
// A small world lit by the scene's sun, or by its own light when `lit` is given.
export async function globe(S, kind = 'earth', o = {}) {
  const src = kind === 'earth' ? 'earth.webp' : kind === 'giant' ? 'giant.webp' : 'moon.webp';
  const A = await all({ a: tex(src, { srgb: true }), m: kind === 'earth' ? tex('earth_m.webp') : tex('moon.webp') });
  A.a.wrapS = A.m.wrapS = THREE.RepeatWrapping;
  const mat = shader(S, /* glsl */`${BRDF}
uniform sampler2D tA, tM; uniform vec3 uTint, uAtmo, uL; uniform float uOwn, uCity, uGain;
void main(){
  vec3 n=normalize(vN), v=normalize(cameraPosition-vW), L=uOwn>.5?normalize(uL):uSunDir;
  vec3 d=normalize(vL); vec2 uv=vec2(atan(d.x,d.z)/6.2831853+.5, asin(clamp(d.y,-1.,1.))/PI+.5);
  vec2 uv2=vec2(fract(uv.x+.5),uv.y); vec2 gx=dFdx(uv), gy=dFdy(uv); if(abs(gx.x)>.5||abs(gy.x)>.5){gx=dFdx(uv2);gy=dFdy(uv2);}
  vec3 alb=textureGrad(tA,uv,gx,gy).rgb*uTint; float nl=dot(n,L); float nv=max(dot(n,v),1e-3);
  vec3 sun=(uOwn>.5?vec3(4.):uSunCol)*uGain; float rough=.8; vec3 em=vec3(0.);
#ifdef EARTH
  vec3 m=textureGrad(tM,uv,gx,gy).rgb; float cl=smoothstep(.1,.9,textureGrad(tM,uv+vec2(uTime*.002,0.),gx,gy).r)*.85;
  rough=mix(.85,.25,m.g*(1.-cl)); alb=mix(alb,vec3(.8),cl);
  em=vec3(1.,.62,.3)*m.b*m.b*uCity*(1.-smoothstep(-.15,.1,nl))*(1.-cl*.7);
#endif
  vec3 col=direct(n,v,L,alb,vec3(.04),rough*rough,nv)*sun + alb*.012 + em;
  float rim=pow(1.-nv,3.); col+=uAtmo*rim*(sat(nl+.35))*1.6 + uAtmo*.08*sat(nl);
  gl_FragColor=vec4(col,1.);
}`, { tA: U(A.a), tM: U(A.m), uTint: U(C3(o.tint || [1, 1, 1])), uAtmo: U(C3(o.atmo || (kind === 'earth' ? [0.25, 0.5, 1] : kind === 'giant' ? [0.4, 0.45, 0.6] : [0, 0, 0]))), uL: U(V3(...(o.lit || [0, 1, 0]))), uOwn: U(o.lit ? 1 : 0), uCity: U(o.city ?? 3), uGain: U(o.gain ?? 0.9) }, { defines: kind === 'earth' ? { EARTH: 1 } : {} });
  const g = mesh(S, new THREE.SphereGeometry(1, 64, 40), mat); g.scale.setScalar(o.r || 1);
  if (kind === 'earth' || o.atmo) {
    // the thin bright shell of air beyond the limb
    const h = new THREE.Mesh(new THREE.SphereGeometry(1.06, 48, 32), shader(S, `uniform vec3 uAtmo, uL; uniform float uOwn;
void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW), L=uOwn>.5?normalize(uL):uSunDir; float d=sat(-dot(n,v)/.33);
  gl_FragColor=vec4(uAtmo*pow(d,2.5)*sat(dot(n,L)+.4)*.9,1.); }`, { uAtmo: mat.uniforms.uAtmo, uL: mat.uniforms.uL, uOwn: mat.uniforms.uOwn }, { ...ADD, side: THREE.BackSide }));
    h.userData.free = true; h.renderOrder = 14; g.add(h);
  }
  return g;
}

// ------------------------------------------------------------ light made solid
export function shield(S, col = [0.3, 0.6, 1]) {
  return mesh(S, new THREE.SphereGeometry(1, 48, 32), shader(S, /* glsl */`
uniform vec3 uCol; uniform float uK, uHit; uniform vec3 uHitDir;
void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW), d=normalize(vL);
  float f=pow(1.-abs(dot(n,v)),2.5);
  vec2 q=vec2(atan(d.z,d.x)*1.5, d.y*2.); float nz=texture2D(tNoise,q+vec2(uTime*.05,uTime*.03)).g;
  float cells=smoothstep(.55,.6,texture2D(tNoise,q*2.).b);
  float h=uHit*exp(-dot(d-uHitDir,d-uHitDir)*6.);
  gl_FragColor=vec4(uCol*((f*1.2+.04)*(.5+nz+.5*cells)*uK + h*(.6+cells)*2.),1.); }`, { uCol: U(C3(col)), uK: U(1), uHit: U(0), uHitDir: U(V3(0, 0, 1)) }, ADD));
}
export function holo(S, g, col = [0.3, 0.7, 1], k = 1) {
  return mesh(S, g, shader(S, /* glsl */`
uniform vec3 uCol; uniform float uK, uScan;
void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW); float f=pow(1.-abs(dot(n,v)),2.);
  float s=.65+.35*sin(vW.y*uScan-uTime*4.); float fl=.9+.1*sin(uTime*23.);
  gl_FragColor=vec4(uCol*(.12+f*1.3)*s*fl*uK,1.); }`, { uCol: U(C3(col)), uK: U(k), uScan: U(4) }, { ...ADD, side: THREE.DoubleSide }));
}
// A glowing star.
export function star(S, col = [1, 0.7, 0.4]) {
  return mesh(S, new THREE.SphereGeometry(1, 48, 32), shader(S, /* glsl */`
uniform vec3 uCol;
void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vW), d=normalize(vL); float nv=sat(dot(n,v));
  vec3 w=pow(abs(d),vec3(4.)); w/=w.x+w.y+w.z; vec3 q=d*1.2+uTime*.01;
  vec3 a=texture2D(tNoise,q.zy).rgb*w.x+texture2D(tNoise,q.xz).rgb*w.y+texture2D(tNoise,q.xy).rgb*w.z;
  vec3 q2=d*2.5-uTime*.015; float gr=texture2D(tNoise,q2.zy).b*w.x+texture2D(tNoise,q2.xz).b*w.y+texture2D(tNoise,q2.xy).b*w.z;
  float g=a.r*.5+a.g*.2+gr*.3; float spot=smoothstep(.25,.15,a.r)*.6;
  vec3 hot=mix(uCol*vec3(1.,.6,.4),uCol*vec3(1.,1.1,1.3),sat(g*1.4-.2));
  gl_FragColor=vec4(hot*(.8+3.2*g)*(1.-spot)*(.3+.7*pow(nv,.6)),1.); }`  , { uCol: U(C3(col)) }));
}
// A faint plotting grid on the ground plane.
export function grid(S, size, cell, col = [0.2, 0.5, 1], k = 0.5, rings = 0) {
  const m = mesh(S, new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), shader(S, /* glsl */`
uniform vec3 uCol; uniform vec4 uG;
float ln(float x,float w){ float d=abs(fract(x-.5)-.5)/max(fwidth(x),1e-5); return 1.-min(d/w,1.); }
void main(){ vec2 p=vL.xz/uG.x; float r=length(vL.xz)/uG.y; float a;
  if(uG.w>.5){ a=ln(length(p),1.2)+ln(atan(p.y,p.x)*1.9099,1.)*.5; } else a=max(ln(p.x,1.),ln(p.y,1.))*.6+max(ln(p.x/5.,1.4),ln(p.y/5.,1.4))*.6;
  gl_FragColor=vec4(uCol*a*uG.z*(1.-smoothstep(.5,1.,r)),1.); }`, { uCol: U(C3(col)), uG: U(new THREE.Vector4(cell, size / 2, k, rings)) }, { ...ADD, side: THREE.DoubleSide }));
  m.renderOrder = 15; return m;
}

// ------------------------------------------------------------ the great works
export const SUN = [4, 2.6, 1.2], COLD = [1.2, 2.4, 5], RED = [5, 0.8, 0.5], TEAL = [0.8, 4, 3.4], VIOLET = [3, 1.2, 5];

// The Gudrum Ring. r is the outer radius.
export function gate(S, x, y, z, r, yaw = 0, k = 0.3, pitch = 0) {
  S.ship('gate', x, y, z, r, yaw, pitch, S.time * 0.01, { glow: 0.5 + k });
  const n = V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  if (k > 0.01) S.fx.flat(x, y, z, r * 0.8, 0.25, 0.55, 1.4, k, 9, 0, n.x, n.y, n.z);
  return n;
}

// Troy: a sphere of cast iron with its fittings. door 0 shut .. 1 drawn aside.
export class Troy {
  constructor(S) {
    this.S = S; this.mat = S.rockMat({ hole: 0.21, cast: true, a: S.T.ironA, n: S.T.ironN, h: S.T.ironH, nstr: 1, seed: 3.1, depth: 0.012 }); this.b = S.own(S.sphere, this.mat, 1); this.m = new THREE.Matrix4(); this.d = new THREE.Matrix4();
  }
  static need = ['troyfit', 'door'];
  draw(x, y, z, r, yaw = 0, o = {}) {
    const S = this.S; this.m.copy(S.mat4(x, y, z, yaw, o.pitch || 0, o.roll || 0, r));
    this.b.push(this.m, o.heat || 0, o.flash || 0, 0, 0.75, 1, 1, 1, 1.3);
    this.d.copy(S.mat4(x, y, z, yaw, o.pitch || 0, o.roll || 0, 1));
    S.ship('troyfit', 0, 0, 0, r, 0, 0, 0, { m: this.d, glow: o.glow ?? 1, dmg: o.dmg || 0 });
    this.emit = S.mark('troyfit', 'emit', this.emit || V3());
    const k = o.door || 0;
    this.d.makeTranslation(Math.max(0, k - 0.3) / 0.7 * 0.55 * r, 0, (-0.93 - Math.min(1, k / 0.3) * 0.2 + Math.max(0, k - 0.3) * 0.12) * r).premultiply(S.mat4(x, y, z, yaw, o.pitch || 0, o.roll || 0, 1));
    S.ship('door', 0, 0, 0, 0.208 * r, 0, 0, 0, { m: this.d });
    this.mouth = (this.mouth || V3()).set(0, 0, -1).applyMatrix4(this.m);
  }
}

// ------------------------------------------------------------ ground
const heights = {};
export async function relief(name) {
  if (!heights[name]) heights[name] = (async () => { const [b, m] = await Promise.all([raw(name + '.bin'), tex(name + '_m.webp', { flip: false })]); const u = new Uint16Array(b.buffer, b.byteOffset, 512 * 512); return { h: Float32Array.from(u, v => v / 65535), m }; })();
  return heights[name];
}

// A patch of ground. fn(x, z) gives height; look picks the season.
export class Ground {
  constructor(S, o) {
    this.o = o; this.fn = o.fn; const n = o.n || 160, w = o.w, d = o.d || o.w, cx = o.cx || 0, cz = o.cz || 0;
    const g = new THREE.PlaneGeometry(w, d, n, Math.round(n * d / w)).rotateX(-Math.PI / 2).translate(cx, 0, cz), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (o.dense) { const f = (v, s) => { const u = v / s * 2; return Math.sign(u) * (Math.abs(u) ** o.dense) * s / 2; }; p.setX(i, cx + f(p.getX(i) - cx, w)); p.setZ(i, cz + f(p.getZ(i) - cz, d)); }
      p.setY(i, this.fn(p.getX(i), p.getZ(i)));
    }
    g.computeVertexNormals();
    const L = o.look, T = o.tex;
    const mat = shader(S, /* glsl */`${BRDF}\n${SHADOW}
${POM}
uniform sampler2D tA,tAN,tB,tBN,tM,tC,tCN; uniform vec4 uMap; uniform vec3 uC0,uC1,uC2,uC3; uniform vec4 uP; // detail scale, snow, canopy scale, contour
uniform vec4 uMarks[8]; uniform vec3 uMarkCol; uniform vec3 uX; // strata, wind-carved snow, forest cover
void main(){
  vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 v=toC/dist; vec3 ng=normalize(vN);
  vec2 uv=(vW.xz-uMap.xy)/uMap.zw+.5; vec3 m=texture2D(tM,uv).rgb;
#ifdef NOMAP
  m=vec3(m.r*.6,m.g,0.);
#endif
  vec2 q=vW.xz/uP.x; vec2 gx=dFdx(q), gy=dFdy(q); float rsh=1.;
#ifdef POM_N
  float pk=1.-smoothstep(.004,.012,max(length(gx),length(gy)));
  if(pk>0.){ vec3 T=normalize(vec3(1.,0.,0.)-ng*ng.x), B=cross(T,ng); B=-B*(B.z<0.?-1.:1.);
    vec3 hit=pomMarch(q,vec3(dot(v,T),dot(v,B),dot(v,ng)),.05*pk,gx,gy); q=hit.xy;
    rsh=mix(pomShadow(hit,vec3(dot(uSunDir,T),dot(uSunDir,B),dot(uSunDir,ng)),.05*pk,gx,gy),1.,uP.y*.6); }
#endif
  float big=texture2D(tNoise,vW.xz/(uP.x*23.)).r, mid=texture2D(tNoise,vW.xz/(uP.x*5.)).g, fine=texture2D(tNoise,vW.xz/(uP.x*.8)).b;
  // two scales of the same scan hide the tiling
  vec2 q2=mat2(.8,.6,-.6,.8)*q*.23+.37;
  vec3 a=mix(textureGrad(tA,q,gx,gy).rgb, textureGrad(tA,q2,gx*.23,gy*.23).rgb, .4);
  vec3 an=textureGrad(tAN,q,gx,gy).rgb, an2=textureGrad(tAN,q2,gx*.23,gy*.23).rgb;
  // rock is projected from the side on steep faces
  vec3 bw=pow(abs(ng),vec3(4.)); bw/=bw.x+bw.y+bw.z; vec3 bp=vW/(uP.x*1.6);
  vec3 b=texture2D(tB,bp.zy).rgb*bw.x+texture2D(tB,bp.xz).rgb*bw.y+texture2D(tB,bp.xy).rgb*bw.z;
  vec3 bx=texture2D(tBN,bp.zy).rgb, by=texture2D(tBN,bp.xz).rgb, bz=texture2D(tBN,bp.xy).rgb;
  vec3 boff=vec3(0.,bx.y-.5,bx.x-.5)*bw.x+vec3(by.x-.5,0.,by.y-.5)*bw.y+vec3(bz.xy-.5,0.)*bw.z;
  float slope=1.-ng.y; float rock=smoothstep(.22,.42,slope+(mid-.5)*.2+(luma(b)-.2)*.3);
  float forest=sat(m.r*uX.z+(mid-.5)*.5)*(1.-rock);
  vec3 open=uC0*(.55+luma(a)*1.6);
  if(uP.y>.5) open=uC0*(.86+.2*luma(a))*(.94+.1*mid);
  vec3 alb=open; vec2 off=(an.xy*2.-1.)+(an2.xy*2.-1.)*.8; vec3 nrm=vec3(off.x,0.,-off.y)*mix(.8,.3,uP.y); float ao=1.;
  if(uX.y>0.){ // sastrugi: ridges the wind cuts across the snow
    vec2 wq=mat2(.94,.34,-.34,.94)*vW.xz/uP.x*vec2(.2,.7); vec3 s0=texture2D(tNoise,wq).rgb, s1=texture2D(tNoise,wq+vec2(0.,.01)).rgb;
    float k=uX.y*(1.-smoothstep(uP.x*6.,uP.x*30.,dist)); nrm+=vec3(-.34,0.,.94)*(s1.r-s0.r)*7.*k;
  }
  if(uX.x>0.){ // dry washes and gravel
    float wash=smoothstep(.03,0.,abs(texture2D(tNoise,vW.xz/(uP.x*40.)).r-.5)); float grit=texture2D(tNoise,vW.xz/(uP.x*11.)).g;
    alb*=mix(vec3(1.),vec3(1.12,1.02,.9)*(.75+.5*grit),uX.x); alb=mix(alb,alb*vec3(1.25,1.2,1.15),wash*.6*uX.x);
  }
  if(uP.z>0.){
    vec2 cq=vW.xz/uP.z+(vec2(big,mid)-.5)*.15; vec3 c=texture2D(tC,cq).rgb, cn=texture2D(tCN,cq).rgb;
    float sp=c.g*.6+(m.g-.5)*1.4+(big-.5)*.5+.2;
    vec3 canopy=mix(uC1,uC2,smoothstep(.3,.6,sp)); canopy=mix(canopy,uC3,smoothstep(.65,.9,sp));
    canopy*=.45+.9*c.r;
    if(uP.y>.5) canopy=mix(canopy,uC0,.2+smoothstep(.4,.9,c.b+(mid-.5)*.3)*.5);
    float f=smoothstep(.3,.6,forest+(c.b-.5)*.5);
    alb=mix(alb,canopy,f); nrm=mix(nrm,vec3(cn.x*2.-1.,0.,-(cn.y*2.-1.))*.6,f); ao=mix(1.,.65+.35*c.b,f);
  } else {
    vec3 canopy=mix(uC1,uC2,sat(m.g*1.6-.3+(fine-.5)*.8)); canopy=mix(canopy,uC3,smoothstep(.55,.75,fine*.6+big*.5));
    alb=mix(alb,canopy*(.55+.9*fine),forest*(1.-uP.y*.55));
  }
  vec3 rk=mix(vec3(luma(b)),b,uP.y>.5?.25:1.)*1.1;
  if(uX.x>0.){ float st=vW.y/(uP.x*.35)+big*3.; float band=texture2D(tNoise,vec2(st*.05,.3)).g, band2=.5+.5*sin(st*2.3+mid);
    rk=mix(rk,mix(vec3(.42,.2,.1),vec3(.62,.45,.3),smoothstep(.3,.7,band))*(.6+luma(b)*1.6)*(.85+.25*band2),uX.x); }
  if(uP.y>.5) rk=mix(rk,uC0,smoothstep(.25,.45,luma(b)+(mid-.5)*.2)*.7);
  alb=mix(alb,rk,rock); nrm=mix(nrm,boff*2.2*(1.-.6*smoothstep(uP.x*100.,uP.x*600.,dist)),rock);
  alb*=uP.y>.5?.93+.12*big:.8+.4*big;
  float rough=mix(mix(an.z,.8,rock),.8,.5); rough=mix(rough,.6,uP.y);
  vec3 n=normalize(ng+nrm);
  if(m.b>.3){ alb=mix(alb,vec3(.02,.04,.06),m.b); rough=mix(rough,.12,m.b); n=normalize(mix(n,vec3(0,1,0),m.b)); }
  float sh=shadowAt(vW,ng,true)*rsh;
  vec3 col=shade(vW,n,ng,v,alb,rough,0.,ao,sh)+subsurface(n,v,alb,mix(vec3(.7,1.,.4),vec3(.6,.8,1.),uP.y),.2+.3*uP.y,sh);
  if(uP.w>0.){ float c=vW.y/uP.w; float l=1.-min(abs(fract(c-.5)-.5)/max(fwidth(c),1e-4),1.); col+=uMarkCol*l*.12; }
  for(int i=0;i<8;i++) if(uMarks[i].w>0.){ float dd=length(vW.xz-uMarks[i].xy)/uMarks[i].z; col+=vec3(1.,.25,.1)*uMarks[i].w*(smoothstep(1.,.97,dd)*.25+exp(-(dd-1.)*(dd-1.)*400.)*1.5); }
  gl_FragColor=vec4(applyFog(col,vW),1.);
}`, { tH: U(T[0].h), tA: U(T[0].a), tAN: U(T[0].n), tB: U(T[1].a), tBN: U(T[1].n), tM: U(o.map || S.T.noise), tC: U(o.canopy?.a || S.T.noise), tCN: U(o.canopy?.n || S.T.noise), uMap: U(new THREE.Vector4(o.mx ?? cx, o.mz ?? cz, o.ms || w, o.ms || d)),
      uC0: U(C3(L.open)), uC1: U(C3(L.c1)), uC2: U(C3(L.c2)), uC3: U(C3(L.c3)), uP: U(new THREE.Vector4(o.detail || 40, L.snow || 0, o.canopy ? o.crowns || 200 : 0, o.contour || 0)), uMarkCol: U(C3(o.line || [0.4, 0.7, 1])), uX: U(new THREE.Vector3(o.strata || 0, o.drift || 0, o.cover ?? 1)), uMarks: U(Array.from({ length: 8 }, () => new THREE.Vector4())) },
    { defines: { ...(o.map ? {} : { NOMAP: 1 }), ...(S.R.shadows ? { SHADOWS: 1 } : {}), ...(S.R.q.pom ? { POM_N: S.R.q.pom } : {}) } });
    this.mesh = mesh(S, g, mat); this.u = mat.uniforms;
  }
  at(x, z) { return this.fn(x, z); }
}
export const SEASONS = {
  autumn: { open: [0.16, 0.15, 0.07], c1: [0.05, 0.09, 0.03], c2: [0.36, 0.12, 0.02], c3: [0.42, 0.26, 0.03] },
  spring: { open: [0.14, 0.14, 0.08], c1: [0.04, 0.07, 0.04], c2: [0.16, 0.12, 0.10], c3: [0.12, 0.16, 0.06] },
  snow: { open: [0.75, 0.78, 0.85], c1: [0.05, 0.08, 0.07], c2: [0.22, 0.2, 0.2], c3: [0.5, 0.52, 0.58], snow: 1 },
  desert: { open: [0.42, 0.3, 0.2], c1: [0.36, 0.26, 0.18], c2: [0.45, 0.33, 0.22], c3: [0.3, 0.22, 0.16] },
};
// Height sampler over a relief map stretched to `size` world units.
export const reliefFn = (R, size, amp, ox = 0, oz = 0) => (x, z) => {
  const fx = clamp(((x - ox) / size + 0.5) * 511, 0, 510.99), fz = clamp(((z - oz) / size + 0.5) * 511, 0, 510.99), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * 512 + i, h = R.h;
  return ((h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + 512] * (1 - u) + h[k + 513] * u) * v) * amp;
};

// Ribbons lying on the ground, for roads.
export function roads(S, paths, width, at, col = [0.3, 0.28, 0.25], em = 0) {
  const pos = [], idx = [], uv = [];
  for (const [ax, az, bx, bz, w = 1] of paths) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(l / (width * 3))), nx = -(bz - az) / l * width * w / 2, nz = (bx - ax) / l * width * w / 2, o = pos.length / 3;
    for (let i = 0; i <= n; i++) { const u = i / n, bend = Math.sin(u * Math.PI) * Math.sin(u * 4 + ax) * 0.8, x = ax + (bx - ax) * u + nx * bend, z = az + (bz - az) * u + nz * bend, y = at(x, z) + width * 0.25; pos.push(x + nx, y, z + nz, x - nx, y, z - nz); uv.push(-1, u * l / width, 1, u * l / width); if (i < n) { const k = o + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return mesh(S, g, shader(S, /* glsl */`${BRDF}
uniform vec3 uCol; uniform float uEm;
void main(){ vec3 n=vec3(0,1,0), v=normalize(cameraPosition-vW); float g=texture2D(tNoise,vW.xz*.05).g; float e=abs(vUv.x);
  if(e+(g-.5)*.5>.85) discard;
  float k=(.75+.5*g)*(1.-.25*smoothstep(.25,0.,abs(e-.4)));
  gl_FragColor=vec4(applyFog(shade(vW,n,n,v,uCol*k,.8,0.,1.,1.)+uCol*uEm,vW),1.); }`, { uCol: U(C3(col)), uEm: U(em) }, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

// Collects foliage cards. Each card runs from `o` along `d` with half width `s`.
function cards() {
  const pos = [], nor = [], uv = [], aux = [], idx = [];
  return {
    // quad(corners[4], normals[4], uvs[4], ao[4])
    quad(P, N, T, A) { const o = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(P[i].x, P[i].y, P[i].z); nor.push(N[i].x, N[i].y, N[i].z); uv.push(T[i][0], T[i][1]); aux.push(A[i] * 255, 0, 0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); },
    done() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aux', new THREE.BufferAttribute(new Uint8Array(aux), 4)); g.setIndex(idx); return g;
    },
  };
}
const BOUGH = [[0.01, 0.1], [0.49, 0.1], [0.49, 0.9], [0.01, 0.9]], LEAVES = [[0.51, 0.02], [0.99, 0.02], [0.99, 0.98], [0.51, 0.98]];
// A fir one unit tall, its boughs drooping in whorls.
function firGeo(tiers, per) {
  return geo(`fir${tiers}${per}`, () => {
    const C = cards(), r = rng(11);
    for (let i = 0; i < tiers; i++) {
      const u = i / tiers, y = 0.16 + u * 0.8, L = (0.27 * (1 - u) ** 0.9 + 0.035) * r.range(0.9, 1.1), n = Math.max(3, Math.round(per * (1 - u * 0.5)));
      for (let j = 0; j < n; j++) {
        const a = (j + r() * 0.7) / n * 6.283 + i * 1.3, d = V3(Math.cos(a), 0, Math.sin(a)), s = V3(-d.z, r.range(-0.35, 0.35), d.x), l = L * r.range(0.8, 1.15), w = l * 0.62;
        const o = V3(0, y + r.range(-0.02, 0.02), 0), e = o.clone().addScaledVector(d, l); e.y -= l * (0.38 - u * 0.5);
        const P = [o.clone().addScaledVector(s, -w), e.clone().addScaledVector(s, -w), e.clone().addScaledVector(s, w), o.clone().addScaledVector(s, w)];
        const N = P.map((p, k) => V3(d.x, 0.9, d.z).addScaledVector(s, k < 2 ? -0.4 : 0.4).normalize());
        const k = 0.55 + 0.45 * u; C.quad(P, N, BOUGH, [0.35 * k, k, k, 0.35 * k]);
      }
    }
    for (let j = 0; j < 3; j++) { // leader
      const a = j * 2.09, s = V3(Math.cos(a), 0, Math.sin(a)), o = V3(0, 0.86, 0), e = V3(0, 1.04, 0), w = 0.07, n = V3(-s.z, 0.6, s.x).normalize();
      C.quad([o.clone().addScaledVector(s, -w), e.clone().addScaledVector(s, -w), e.clone().addScaledVector(s, w), o.clone().addScaledVector(s, w)], [n, n, n, n], BOUGH, [0.9, 1, 1, 0.9]);
    }
    return C.done();
  });
}
// A rounded crown of broad leaves, radius one.
function crownGeo(n) {
  return geo('crown' + n, () => {
    const C = cards(), r = rng(5);
    for (let i = 0; i < n; i++) {
      const y = 1 - 1.7 * (i + 0.5) / n, a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), d = V3(Math.cos(a) * q, y, Math.sin(a) * q), c = d.clone().multiplyScalar(r.range(0.45, 0.75)), w = (n > 16 ? 0.5 : 0.7) * r.range(0.8, 1.2);
      const f = d.clone().add(V3(r.range(-0.6, 0.6), r.range(-0.3, 0.6), r.range(-0.6, 0.6))).normalize(), t = V3().crossVectors(f, V3(0.3, 1, 0.1)).normalize(), b = V3().crossVectors(f, t);
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i2, j2]) => c.clone().addScaledVector(t, i2 * w).addScaledVector(b, j2 * w));
      C.quad(P, P.map(p => p.clone().normalize()), LEAVES, P.map(p => clamp(0.45 + p.y * 0.35 + p.length() * 0.3, 0.3, 1)));
    }
    return C.done();
  });
}
export const foliage = () => tex('t/foliage.webp');
export const canopy = () => all({ a: tiled('t/canopy_a.webp'), n: tiled('t/canopy_n.webp') });
// Leafy props: `kind` is 'fir' or 'crown'.
export function leaves(S, kind, map, o = {}, max = 64) {
  const hi = S.R.q.lod > 1, g = kind === 'fir' ? (o.far || !hi ? firGeo(7, 6) : firGeo(13, 8)) : crownGeo(hi && !o.far ? 26 : 12);
  const mat = surfaceMaterial(S.R.env, 'leaf', { a: map, n: map, noise: S.T.noise, shadows: S.R.shadows, col: o.col || [0.05, 0.09, 0.05], emis: o.snow || 0, sss: o.sss || [0.7, 1, 0.35], sssK: o.sssK ?? 0.5, double: true });
  const p = Object.create(Props.prototype); p.mat = mat; p.b = S.own(g, mat, max); p.m = new THREE.Matrix4(); p.q = new THREE.Quaternion(); p.e = new THREE.Euler(); p.p = V3(); p.s = V3(); p.k = 1; return p;
}

// Conifers scattered over ground.
export class Forest {
  constructor(S, max, snow = 0, bark = null, map = null, far = false) {
    this.fir = leaves(S, 'fir', map, { snow: snow ? 0.85 : 0, far }, max);
    this.trunk = new Props(S, merge([new THREE.CylinderGeometry(0.012, 0.03, 0.7, 6, 1, true).translate(0, 0.35, 0)]), { set: bark, col: bark ? [0.8, 0.7, 0.6] : [0.1, 0.07, 0.05], rough: 0.9, k: 6 }, max);
    this.list = []; this.r = rng(5);
  }
  add(x, y, z, h) { this.list.push([x, y, z, h, this.r() * 6, [0.7 + this.r() * 0.5, 0.8 + this.r() * 0.4, 0.8 + this.r() * 0.4], 0.85 + this.r() * 0.35]); }
  draw(cx = 0, cz = 0, far = 1e9) {
    for (const [x, y, z, h, a, t, w] of this.list) {
      if (Math.abs(x - cx) > far || Math.abs(z - cz) > far) continue;
      this.fir.put(x, y, z, h * w, h, h * w, a, 0, 0, t); this.trunk.put(x, y, z, h, h, h, a);
    }
  }
}
export function merge(list) {
  const pos = [], nor = [], uv = [], idx = []; let o = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) idx.push(i + o);
    o += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aux', new THREE.BufferAttribute(new Uint8Array(o * 4), 4)); g.setIndex(idx); return g;
}

// A flat chart of the Earth for operations. x = lon*3.2, z = -(lat-12)*3.6.
export async function chart(S, night = false) {
  const A = await all({ a: tex('earth.webp', { srgb: true }), m: tex('earth_m.webp') });
  const g = new THREE.PlaneGeometry(360 * 3.2, 180 * 3.6).rotateX(-Math.PI / 2).translate(0, 0, 12 * 3.6);
  return mesh(S, g, shader(S, /* glsl */`${BRDF}
uniform sampler2D tA,tM; uniform float uNight;
void main(){ vec2 uv=vec2(vW.x/1152.+.5, (-vW.z/3.6+12.)/180.+.5); vec3 a=texture2D(tA,uv).rgb, m=texture2D(tM,uv).rgb;
  vec3 n=vec3(0,1,0), v=normalize(cameraPosition-vW);
  vec3 col=shade(vW,n,n,v,a,mix(.8,.3,m.g),0.,1.,1.);
  col=mix(col, col*.12+vec3(.01,.02,.05)*(1.-m.g)+vec3(1.,.6,.3)*m.b*m.b*3., uNight);
  vec2 q=vec2(vW.x/3.2, -vW.z/3.6+12.)/15.; vec2 f=abs(fract(q-.5)-.5)/fwidth(q); col+=vec3(.1,.25,.4)*(1.-min(min(f.x,f.y),1.))*.5;
  float e=smoothstep(.5,.42,abs(uv.x-.5))*smoothstep(.5,.36,abs(uv.y-.5));
  gl_FragColor=vec4(col*e,1.); }`, { tA: U(A.a), tM: U(A.m), uNight: U(night ? 1 : 0) }));
}

// Inside Troy: a hollow sphere of iron lit by the Dragon's Orb.
export function cavern(S, r) {
  const m = mesh(S, new THREE.SphereGeometry(r, 96, 64), shader(S, /* glsl */`${BRDF}
uniform sampler2D tA,tN,tI; uniform float uR, uLit;
vec3 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z; }
void main(){ vec3 d=normalize(vL); vec3 w=pow(abs(d),vec3(6.)); w/=w.x+w.y+w.z; vec3 p=d*5.;
  vec3 a=tri(tI,p,w); vec3 nm=tri(tN,p,w); vec3 big=tri(tA,d*1.3,w);
  float lat=asin(clamp(d.y,-1.,1.)), lon=atan(d.z,d.x);
  float flow=texture2D(tNoise,vec2(lon*.5,lat*1.5)).r;
  float ripple=.5+.5*sin(lat*60.+flow*9.);
  vec3 ng=-d; vec3 n=normalize(ng+vec3(nm.x-.5,nm.y-.5,(nm.x-nm.y))*.9+vec3(0.,(ripple-.5)*.25,0.)); vec3 v=normalize(cameraPosition-vW);
  vec3 alb=vec3(.42,.42,.44)*(.4+a.r)*(.6+luma(big)*2.)*(.85+.3*ripple);
  float nv=max(dot(n,v),1e-3); float ao=.4+.6*nm.z;
  // light from the orb, raking a little so that the relief reads
  vec3 L=normalize(ng+vec3(.0,.45,.0)+cross(ng,vec3(0,1,0))*.35);
  vec3 col=direct(n,v,L,alb*.6,mix(vec3(.04),alb,.5),.35,nv)*vec3(.6,.7,1.)*uLit*ao*(.5+.8*flow);
  col+=alb*vec3(.012,.018,.03)*(.3+uLit)*ao;
  // prismatic light scattered by the sapphire
  float pr=texture2D(tNoise,vec2(lon*.8+uTime*.004,lat*2.)).g; float caus=smoothstep(.55,.8,pr)*smoothstep(.2,.7,flow);
  col+=(.5+.5*cos(6.283*(pr*2.+lat+vec3(0.,.33,.67))))*caus*.05*uLit;
  // inhabited galleries around the waist
  float band=smoothstep(.42,.36,abs(lat));
  float gal=step(.6,fract(lat*14.))*smoothstep(.5,.7,texture2D(tNoise,vec2(lon*1.2,floor(lat*14.)*.13)).r);
  col+=vec3(2.4,1.7,1.)*a.g*(.1+band*.9)*uLit;
  vec2 cell=floor(vec2(lon*160.,lat*90.)); float win=step(.72,hash12(cell))*step(.4,fract(lat*90.))*step(.3,fract(lon*160.));
  col+=vec3(1.6,1.2,.8)*win*gal*band*.22*uLit;
  col+=vec3(.1,.25,.6)*smoothstep(.004,0.,abs(abs(lat)-.42))*uLit*.6;
  // haze inside the bay
  float dist=length(cameraPosition-vW)/uR; col=mix(col,vec3(.03,.05,.1)*uLit,sat(dist*.28));
  gl_FragColor=vec4(col,1.); }`, { tA: U(S.T.rockA), tN: U(S.T.ironN), tI: U(S.T.ironA), uR: U(r), uLit: U(1) }, { side: THREE.BackSide }));
  return m;
}
export { prep };

// A patch of scanned ground that fades into a photographed backdrop.
export function patch(S, set, r, tile = 2, col = [1, 1, 1]) {
  return mesh(S, new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), shader(S, /* glsl */`${BRDF}\n${SHADOW}
${POM}
uniform sampler2D tA, tN; uniform vec3 uCol; uniform vec2 uS;
void main(){
  vec3 ng=vec3(0,1,0), v=normalize(cameraPosition-vW); vec2 q=vW.xz/uS.y, gx=dFdx(q), gy=dFdy(q); float rsh=1.;
#ifdef POM_N
  vec3 hit=pomMarch(q,vec3(v.x,v.z,v.y),.05,gx,gy); q=hit.xy; rsh=pomShadow(hit,vec3(uSunDir.x,uSunDir.z,uSunDir.y),.05,gx,gy);
#endif
  vec3 a=textureGrad(tA,q,gx,gy).rgb*uCol, nm=textureGrad(tN,q,gx,gy).rgb; vec2 o=nm.xy*2.-1.;
  vec3 n=normalize(vec3(o.x,1.,o.y)); float sh=shadowAt(vW,ng,true)*rsh;
  vec3 c=shade(vW,n,ng,v,a,mix(.8,nm.z,.6),0.,1.,sh);
  float e=length(vL.xz)/uS.x+(texture2D(tNoise,vW.xz/(uS.y*3.)).r-.5)*.3; float al=1.-smoothstep(.55,.9,e);
  gl_FragColor=vec4(c*al,al);
}`, { tH: U(set.h), tA: U(set.a), tN: U(set.n), uCol: U(C3(col)), uS: U(new THREE.Vector2(r, tile)) }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, defines: { ...(S.R.shadows ? { SHADOWS: 1 } : {}), ...(S.R.q.pom ? { POM_N: S.R.q.pom } : {}) } }));
}
