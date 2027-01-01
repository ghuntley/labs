// The battlefield: terrain, river, gardens, ruins and the great board frame.
import * as THREE from 'three';
import { MAP, W, H, CZ, CX, G, laneDist, pathDist } from '../core/map.js';
import { Kit, rng, curve, lathe } from './kit.js';
import { U, LIGHT } from './gfx.js';

const TAU = Math.PI * 2;
const M = 3; // margin of terrain around the playable grid
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cell = (i, j) => clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1);
const isWall = (i, j) => i < 0 || j < 0 || i >= W || j >= H || MAP.wall[j * W + i] === 1;
const realmAt = z => sstep(CZ - 7, CZ + 8, z);
export const WATER_Y = -0.32;

// distance (in cells) from each wall cell to open floor
const depth = new Float32Array(W * H);
for (let k = 0; k < W * H; k++) depth[k] = MAP.wall[k] ? 99 : 0;
for (let pass = 0; pass < 2; pass++) for (let n = 0; n < W * H; n++) {
  const k = pass ? W * H - 1 - n : n, i = k % W, j = (k / W) | 0, s = pass ? 1 : -1;
  if (i + s >= 0 && i + s < W) depth[k] = Math.min(depth[k], depth[k + s] + 1);
  if (j + s >= 0 && j + s < H) { depth[k] = Math.min(depth[k], depth[k + s * W] + 1); for (const d of [-1, 1]) if (i + d >= 0 && i + d < W) depth[k] = Math.min(depth[k], depth[k + s * W + d] + 1.4); }
}
function sample(arr, x, z) {
  const fx = x - 0.5, fz = z - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = arr[cell(i, j)], b = arr[cell(i + 1, j)], c = arr[cell(i, j + 1)], d = arr[cell(i + 1, j + 1)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const wallF = Float32Array.from(MAP.wall);
const nearBase = new Float32Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const tz = Math.min(j, H - 1 - j); nearBase[j * W + i] = tz <= 12 ? 1 : 0; }

function riverMask(x, z) {
  const wob = Math.sin(x * 0.7) * 0.18 + Math.sin(x * 1.9 + 1) * 0.1;
  let d = Math.abs(z - (CZ + 0.5)) - 1.55 - wob;
  d = Math.min(d, Math.hypot(x - MAP.pit.x, z - MAP.pit.z) - 3.0);
  d = Math.min(d, Math.hypot((x - MAP.runes[0].x) * 0.9, z - MAP.runes[0].z) - 2.6);
  return d;
}
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }

export function heightAt(x, z) {
  const out = Math.max(-x, x - W, -z, z - H, 0);
  let wf = sample(wallF, x, z), dp = sample(depth, x, z) + out;
  if (out > 0) wf = 1;
  const rd = riverMask(x, z);
  let h = 0;
  const base = sample(nearBase, x, z);
  if (wf > 0.3) {
    const t = sstep(0.4, 0.85, wf);
    const n = vnoise(x * 0.8, z * 0.8);
    h = t * (0.7 + 0.3 * n + Math.min(dp, 4) * 0.25 * (0.6 + n * 0.6));
    h *= 1 - base * 0.75;
  }
  if (rd < 0.8) {
    const dip = sstep(0.5, -0.7, rd);
    const inPit = Math.hypot(x - MAP.pit.x, z - MAP.pit.z);
    let bed = -0.62 * dip;
    if (inPit < 3.2) bed = Math.max(bed, -0.12 - sstep(1.9, 2.8, inPit) * 0.6); // the Automaton's island
    h = h * (1 - sstep(1.2, 0, rd)) + bed;
  }
  return h;
}
// Height units stand at.
export function groundAt(x, z) {
  const rd = Math.abs(z - (CZ + 0.5));
  if (rd < 2.6) {
    for (const l of [4.5, CX + 0.5, W - 4.5]) if (Math.abs(x - l) < 2.4) return 0.06 + 0.22 * Math.cos(clamp(rd / 2.6, 0, 1) * Math.PI / 2);
  }
  return Math.max(heightAt(x, z), -0.22);
}

function controlTexture() {
  const S = 4, w = W * S, h = H * S, data = new Uint8Array(w * h * 4);
  const kind = f => Float32Array.from(MAP.ground, (g, k) => (!MAP.wall[k] && f(g) ? 1 : 0));
  const base = kind(g => g === G.base || g === G.court || g === G.fountain);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wx = (x + 0.5) / S, wz = (y + 0.5) / S, o = (y * w + x) * 4;
    const ld = laneDist(wx, wz);
    const lane = 1 - sstep(1.9, 2.4, ld);
    const b = sstep(0.25, 0.6, sample(base, wx, wz));
    const pit = 1 - sstep(1.9, 2.3, Math.hypot(wx - MAP.pit.x, wz - MAP.pit.z));
    data[o] = 255 * Math.max(lane, b, pit);
    data[o + 1] = 255 * sstep(1.0, -0.6, riverMask(wx, wz));
    let pd = 1 - sstep(0.2, 0.9, pathDist(wx, wz));
    for (const c of MAP.camps) pd = Math.max(pd, 1 - sstep(0.8, 1.9, Math.hypot(wx - c.x, wz - c.z)));
    data[o + 2] = 255 * pd;
    let ao = 0;
    for (let a = 0; a < 8; a++) { const an = a / 8 * TAU; ao += isWall(Math.floor(wx + Math.cos(an) * 0.9), Math.floor(wz + Math.sin(an) * 0.9)) ? 1 : 0; }
    for (const t of MAP.towers) ao += 6 * (1 - sstep(0.6, 1.8, Math.hypot(wx - t.x, wz - t.z)));
    data[o + 3] = 255 * clamp(1 - ao / 8 * 0.75, 0, 1);
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function terrain(gfx) {
  const S = gfx.q.lite ? 1 : 2, nx = (W + 2 * M) * S, nz = (H + 2 * M) * S;
  const g = new THREE.PlaneGeometry(W + 2 * M, H + 2 * M, nx, nz); g.rotateX(-Math.PI / 2); g.translate(W / 2, 0, H / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const c0 = MAP.courts[0], c1 = MAP.courts[1];
  const defines = {}; if (gfx.q.lite) defines.LITE = 1; if (gfx.q.post) defines.SOFT = 1;
  const mat = new THREE.ShaderMaterial({
    defines, uniforms: { ...U, uCtl: { value: controlTexture() } },
    vertexShader: `varying vec3 vW, vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: LIGHT + `uniform sampler2D uCtl; varying vec3 vW, vN;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 uv=vW.xz; vec3 n=normalize(vN);
  vec4 ctl=texture2D(uCtl,clamp(uv/MAPSZ,.001,.999));
  if(uv.x<0.||uv.y<0.||uv.x>MAPSZ.x||uv.y>MAPSZ.y) ctl=vec4(0.,ctl.g,0.,.8);
  vec4 nz=texture2D(uNoise,uv*.09); vec4 nf=texture2D(uNoise,uv*.43);
  float r=smoothstep(${(CZ - 7).toFixed(1)},${(CZ + 8).toFixed(1)},uv.y+(nz.r-.5)*7.);
  vec2 ci=floor(uv), cf=fract(uv); float chk=mod(ci.x+ci.y,2.); float rnd=h21(ci);
  float edge=min(min(cf.x,1.-cf.x),min(cf.y,1.-cf.y));
  // grass and ash
  vec4 nb=texture2D(uNoise,uv*.031);
  vec3 grassI=mix(vec3(.07,.15,.04),vec3(.17,.25,.06),nz.g); grassI=mix(grassI,vec3(.26,.25,.08),smoothstep(.55,.8,nb.r)*.6); grassI*=.75+.5*nf.b;
  vec3 grassO=mix(vec3(.06,.05,.09),vec3(.13,.09,.16),nz.g); grassO=mix(grassO,vec3(.16,.07,.10),smoothstep(.55,.8,nb.r)*.6); grassO*=.75+.5*nf.b;
  vec3 grass=mix(grassO,grassI,r)*(.94+.1*chk);
  grass*=1.-.25*smoothstep(.3,.8,vW.y);
  vec3 dirt=mix(vec3(.17,.13,.17),vec3(.33,.26,.17),r)*(.75+.45*nf.r);
  float pathK=smoothstep(.3,.8,ctl.b+(nz.b-.5)*.7+(nf.g-.5)*.3);
  vec3 alb=mix(grass,dirt,pathK*.75);
  // faint inlaid grid in the wilds
  alb*=1.-.10*(1.-smoothstep(0.,.03,edge));
  // cliff rock
  float slope=1.-n.y; float rockK=smoothstep(.12,.4,slope+(nf.g-.5)*.2);
  vec3 rock=mix(vec3(.16,.13,.19),vec3(.36,.33,.28),r)*(.7+.6*texture2D(uNoise,vec2(uv.x+uv.y,vW.y*2.)*.3).r);
  alb=mix(alb,rock,rockK*step(.02,vW.y));
  // river bed
  alb=mix(alb,mix(vec3(.12,.11,.15),vec3(.30,.27,.20),r)*(.7+.5*nf.g),smoothstep(.3,.8,ctl.g+(nf.r-.5)*.3));
  // marble paving
  float pave=step(.5,ctl.r+(rnd-.5)*.35+(nf.r-.5)*.12);
  vec2 q=uv*.35+rnd*3.;
  float vein=texture2D(uNoise,q*.5).a; vein=smoothstep(.03,0.,abs(fract(vein*3.+nf.r*.15)-.5)-.0)*.5;
  vec3 lightI=vec3(.46,.37,.26), darkI=vec3(.17,.15,.13);
  vec3 lightO=vec3(.22,.19,.27), darkO=vec3(.10,.085,.13);
  vec3 tile=mix(mix(lightO,darkO,chk),mix(lightI,darkI,chk),r);
  tile*=.86+.24*rnd; tile*=.82+.34*nz.b; tile=mix(tile,tile*1.5+.03,vein*.6);
  // royal courts
  vec2 d0=abs(uv-vec2(${c0.x},${c0.z})), d1=abs(uv-vec2(${c1.x},${c1.z}));
  float cd=min(max(d0.x,d0.y),max(d1.x,d1.y));
  float court=step(cd,2.5);
  vec3 gold=mix(vec3(.75,.42,.30),vec3(.85,.58,.18),r);
  tile=mix(tile,mix(mix(vec3(.36,.07,.12),vec3(.07,.13,.32),r),mix(vec3(.36,.31,.38),vec3(.52,.45,.35),r),1.-chk),court);
  // inlaid rings and rays around each court
  vec2 rc=uv-(d0.x+d0.y<d1.x+d1.y?vec2(${c0.x},${c0.z}):vec2(${c1.x},${c1.z}));
  float rl=length(rc), ra=atan(rc.y,rc.x);
  float inlay=(1.-smoothstep(.03,.07,abs(rl-4.2)))+(1.-smoothstep(.02,.05,abs(rl-4.5)))+(1.-smoothstep(.03,.08,abs(rl-8.)));
  inlay+= (1.-smoothstep(.02,.06,abs(fract(ra*1.2732+.5)-.5)*rl*.785))*step(4.5,rl)*step(rl,8.)*.7;
  float star=step(rl,4.2)*step(2.6,cd)*(1.-smoothstep(.0,.1,rl-(3.3+.8*pow(abs(cos(ra*4.)),6.))));
  tile=mix(tile,tile*.72,star*.8);
  float grout=1.-smoothstep(.012,.04,edge);
  float bev=smoothstep(.0,.07,edge);
  vec3 tn=n; 
  #ifndef LITE
  vec2 bd=(cf-.5); tn=normalize(n+vec3(bd.x,0.,bd.y)*(1.-bev)*1.6*pave);
  #endif
  tile*=.72+.28*bev;
  tile=mix(tile,mix(vec3(.05,.04,.05),gold*.8,court),grout*.8);
  float rim=1.-smoothstep(.04,.09,abs(cd-2.55));
  // moss creeping in at the lane edges
  tile=mix(tile,grass*1.1,smoothstep(.75,.5,ctl.r)*smoothstep(.4,.7,nf.g)*.6*(1.-court));
  alb=mix(alb,tile,pave); alb=mix(alb,gold,max(rim,min(inlay,1.)*.4*pave));
  float ao=mix(.45,1.,ctl.a);
  float ndl=max(dot(tn,uSunDir),0.);
  float sh=shadowAt(vW+vec3(0.,.03,0.),ndl);
  #ifndef LITE
  sh*=.82+.18*smoothstep(.3,.7,texture2D(uNoise,uv*.012+uTime*.004).r);
  #endif
  vec3 c=lit(alb,tn,vW,sh)*ao;
  vec3 v=normalize(cameraPosition-vW); vec3 hv=normalize(v+uSunDir);
  c+=sunCol(r)*pow(max(dot(tn,hv),0.),60.)*.22*pave*sh*(.5+nf.g);
  c+=gold*rim*.25;
  // embers in the ash of the Onyx wilds
  float crack=smoothstep(.012,0.,abs(texture2D(uNoise,uv*.11).a-.5))*(1.-r)*(1.-pave)*smoothstep(.6,.8,nb.g)*(1.-ctl.g)*step(.3,vW.y);
  c+=vec3(.9,.12,.25)*crack*(.6+.4*sin(uTime*1.5+nz.r*20.));
  gl_FragColor=outC(fogIt(c,vW),1.);
}`,
  });
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false;
  gfx.scene.add(m);
  return m;
}

function water(gfx) {
  const g = new THREE.PlaneGeometry(W + 2 * M, 9, 1, 1); g.rotateX(-Math.PI / 2); g.translate(W / 2, WATER_Y, H / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, defines: gfx.q.lite ? { LITE: 1 } : {},
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: LIGHT + `varying vec3 vW;
void main(){
  vec2 uv=vW.xz; float t=uTime;
  vec4 a=texture2D(uNoise,uv*vec2(.12,.2)+vec2(t*.03,t*.004)); vec4 b=texture2D(uNoise,uv*vec2(.2,.3)+vec2(t*.045,-t*.01));
  vec3 n=normalize(vec3((a.r-.5)*.5+(b.g-.5)*.3,1.,(a.g-.5)*.5+(b.b-.5)*.3));
  float bank=abs(uv.y-${(CZ + 0.5).toFixed(1)});
  float pit=length(uv-vec2(${MAP.pit.x},${MAP.pit.z}));
  float deep=max(1.-smoothstep(.3,1.7,bank), (1.-smoothstep(2.4,3.1,pit))*smoothstep(2.0,2.7,pit));
  deep=max(deep,1.-smoothstep(1.2,2.7,length((uv-vec2(${MAP.runes[0].x},${MAP.runes[0].z}))*vec2(.9,1.))));
  vec3 col=mix(vec3(.08,.30,.34),vec3(.02,.09,.20),deep);
  col=mix(col,col*vec3(1.3,.7,1.3),smoothstep(1.,-1.5,uv.y-${(CZ + 0.5).toFixed(1)})*.6);
  vec3 v=normalize(cameraPosition-vW);
  float fr=.04+.96*pow(1.-max(dot(n,v),0.),5.);
  float sh=shadowAt(vW,1.);
  vec3 c=col*(.55+.6*sh);
  c=mix(c,vec3(.40,.50,.75),fr*.5);
  c+=vec3(1.6,1.5,1.3)*pow(max(dot(reflect(-v,n),uSunDir),0.),180.)*2.*sh;
  float foam=smoothstep(.35,.0,deep+(a.b-.5)*.5)*(.5+.5*b.g);
  c+=vec3(.5,.6,.65)*foam*.35;
  c+=vec3(.2,.5,.6)*smoothstep(.6,1.,b.r*a.g*1.6)*.14;
  c+=glows(vW,n)*.5;
  gl_FragColor=outC(fogIt(c,vW),mix(.55,.9,deep));
}`,
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 1; gfx.scene.add(m);
}

// ---------------------------------------------------------------- props
function treeRound(d, seed, leaf, leaf2, trunk = '#5b4030') {
  const k = new Kit(d), R = rng(seed);
  k.mat(0.1).sweep([[0, -0.2, 0.2], [0.05, 0.6, 0.13], [-0.05, 1.3, 0.1], [0, 1.8, 0.07]], trunk, 6);
  k.sweep([[0, 1.0, 0.07], [0.4, 1.5, 0.04]], trunk, 5);
  k.anim('sway', 0, 0.8, 0).mat(0.08);
  k.blob(0.8, 0, 2.15, 0, leaf, seed, 1.05, 0.8, 1.05, 2);
  const n = d < 0.8 ? 3 : 6;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R(); k.blob(0.42 + R() * 0.2, Math.cos(a) * 0.62, 1.8 + R() * 0.55, Math.sin(a) * 0.62, i % 2 ? leaf2 : leaf, seed + i, 1.1, 0.8, 1.1, i % 2 ? 1 : 2); }
  k.blob(0.5, 0.1, 2.7, 0.1, leaf2, seed + 2, 1.1, 0.75, 1.1, 2);
  return k;
}
function cypress(d, seed, leaf) {
  const k = new Kit(d);
  k.mat(0.1).cyl(0.08, 0.12, 0.6, 0, -0.1, 0, '#4a3528', 6);
  k.anim('sway', 0, 0.3, 0).mat(0.08);
  k.blob(0.5, 0, 1.3, 0, leaf, seed, 0.9, 2.0, 0.9, 2).blob(0.36, 0, 2.4, 0, leaf, seed + 1, 0.9, 2.0, 0.9, 1);
  return k;
}
function topiary(d, leaf) {
  const k = new Kit(d);
  k.mat(0.4).lathe([[0.3, 0], [0.4, 0.4], [0.45, 0.45], [0.45, 0.55], [0, 0.55]], '#cfc4ae', 10);
  k.mat(0.1).cyl(0.05, 0.06, 1.2, 0, 0.5, 0, '#4a3528', 5);
  k.anim('sway', 0, 0.5, 0).mat(0.08).blob(0.48, 0, 1.0, 0, leaf, 1, 1, 0.9, 1).blob(0.34, 0, 1.7, 0, leaf, 2).blob(0.2, 0, 2.2, 0, leaf, 3);
  return k;
}
function deadTree(d, seed) {
  const k = new Kit(d), R = rng(seed), bark = '#3a2f3d';
  k.mat(0.15).sweep([[0, -0.2, 0.26], [0.12, 0.7, 0.17], [-0.1, 1.5, 0.13], [0.1, 2.3, 0.08], [0, 2.9, 0.02]], bark, 6);
  for (let i = 0; i < 5; i++) {
    const y = 1.1 + i * 0.33, a = i * 2.4 + R();
    k.push(0, y, 0, a).sweep([[0, 0, 0.08], [0.4, 0.25, 0.06], [0.7, 0.7, 0.035], [0.75 + R() * 0.3, 1.1, 0.005]], bark, 5);
    k.sweep([[0.45, 0.3, 0.04], [0.85, 0.35, 0.005]], bark, 4);
    if (i % 2 === 0) k.glow(2.2).gem(0.07, 0.8, 0.22, 0, '#ff4a6a', 1.5);
    k.mat(0.15).pop();
  }
  return k;
}
function thornPine(d, seed) {
  const k = new Kit(d);
  k.mat(0.1).cyl(0.08, 0.16, 1, 0, -0.2, 0, '#2c2430', 6);
  k.anim('sway', 0, 0.5, 0).mat(0.12);
  const cols = ['#2e2a4a', '#3a2f58', '#46386a'];
  for (let i = 0; i < 4; i++) k.add(lathe([[0.1, 0], [0.85 - i * 0.17, 0.05], [0.5 - i * 0.1, 0.45], [0, 1.2]], 7), cols[i % 3], 0, 0.6 + i * 0.62, 0, 1, 1, 1, 0, i + seed);
  return k;
}
function crystals(d, seed, col, rockC = '#2e2836') {
  const k = new Kit(d), R = rng(seed);
  k.mat(0.3).rock(0.5, 0, 0.1, 0, rockC, seed, 1.2, 0.6, 1, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + R(), t = i ? 0.35 + R() * 0.4 : 0.05, h = i ? 0.5 + R() * 0.7 : 1.5;
    k.push(Math.cos(a) * 0.2 * (i ? 1 : 0), 0.1, Math.sin(a) * 0.2 * (i ? 1 : 0), -a, 0, -t);
    k.mat(0.9, 0, 0.55 + R() * 0.5).add(prism(), col, 0, 0, 0, 0.16 + h * 0.06, h, 0.16 + h * 0.06);
    k.pop();
  }
  return k;
}
let _prism;
function prism() {
  if (_prism) return _prism;
  const P = [], n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = (i + 1) / n * TAU, A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)], A2 = [A[0], 0.7, A[2]], B2 = [B[0], 0.7, B[2]];
    P.push(...A, ...A2, ...B, ...B, ...A2, ...B2, ...A2, 0, 1, 0, ...B2);
  }
  const k = new Kit(); k.raw(P, '#fff');
  return (_prism = { p: k.P, n: k.N, i: k.I });
}
function spire(d, seed) {
  const k = new Kit(d), R = rng(seed);
  k.mat(0.6, 0.2);
  for (let i = 0; i < 3; i++) { const h = i ? 1 + R() : 2.4 + R(); k.add(prism(), i ? '#3a3346' : '#2a2434', i ? Math.cos(i * 2.5) * 0.45 : 0, -0.2, i ? Math.sin(i * 2.5) * 0.45 : 0, 0.4 - i * 0.08, h, 0.4 - i * 0.08, (R() - 0.5) * 0.3, R() * 3, (R() - 0.5) * 0.3); }
  k.glow(1.8).add(prism(), '#c0306a', 0.3, 0, 0.2, 0.1, 0.9, 0.1, 0.3, 0, -0.4);
  return k;
}
function bush(d, seed, col, flower) {
  const k = new Kit(d), R = rng(seed);
  k.mat(0.08).blob(0.45, 0, 0.25, 0, col, seed, 1.1, 0.8, 1, 2).blob(0.32, 0.4, 0.18, 0.1, col, seed + 1, 1, 0.8, 1).blob(0.3, -0.35, 0.18, -0.15, col, seed + 2, 1, 0.8, 1);
  if (flower) for (let i = 0; i < 7; i++) { const a = R() * TAU, e = R() * 1.2; k.mat(0.2, 0, flower[1] || 0).gem(0.06, Math.cos(a) * Math.cos(e) * 0.5, 0.28 + Math.sin(e) * 0.36, Math.sin(a) * Math.cos(e) * 0.46, flower[0], 1); }
  return k;
}
function rocks(d, seed, col) {
  const k = new Kit(d), R = rng(seed);
  k.mat(0.15).rock(0.55, 0, 0.2, 0, col, seed, 1.2, 0.8, 1, R() * 3, d < 0.8 ? 0 : 1).rock(0.32, 0.55, 0.1, 0.2, col, seed + 1, 1, 0.8, 1, 1, 0).rock(0.25, -0.4, 0.08, 0.4, col, seed + 2, 1, 0.7, 1, 2, 0);
  return k;
}
function column(d, broken, stone, trim) {
  const k = new Kit(d), h = broken ? 1.1 : 2.6;
  k.mat(0.3).slab(0.8, 0.25, 0.8, 0, -0.1, 0, stone, 0.04);
  k.lathe([[0.32, 0.15], [0.32, 0.25], [0.25, 0.32], [0.22, h], [broken ? 0.1 : 0.3, h + 0.12], [0, h + (broken ? 0.25 : 0.12)]], stone, 10);
  if (!broken) { k.slab(0.75, 0.2, 0.75, 0, h + 0.1, 0, stone, 0.04); k.mat(0.8, 1).torus(0.25, 0.04, 0, h - 0.1, 0, trim, Math.PI / 2, 0, 0, 12); }
  return k;
}
function lamp(d, team) {
  const k = new Kit(d), metal = team ? '#2a2630' : '#6a5230', glow = team ? '#ff5a6a' : '#ffd890';
  k.mat(0.6, 0.8).cyl(0.16, 0.22, 0.3, 0, -0.1, 0, metal, 8).cyl(0.04, 0.06, 1.7, 0, 0.2, 0, metal, 6).cyl(0.02, 0.2, 0.2, 0, 2.15, 0, metal, 6).cyl(0.16, 0.08, 0.08, 0, 1.82, 0, metal, 6);
  k.glow(2.6).ball(0.13, 0, 2.02, 0, glow, 1, 1.2, 1, 8);
  return k;
}
function statue(d, team, kind) {
  // weathered giant pieces for the gardens
  const k = new Kit(d), st = team ? '#4a4356' : '#a8a08e', st2 = team ? '#37313f' : '#857d6e';
  k.mat(0.25).slab(1.3, 0.5, 1.3, 0, -0.2, 0, st2, 0.06);
  k.push(0, 0.3, 0);
  k.lathe([[0.55, 0], [0.56, 0.15], [0.45, 0.3], ...curve([[0.4, 0.35], [0.26, 0.7], [0.2, 1.2]], 2), [0.34, 1.26], [0.34, 1.34], [0.2, 1.4]], st, 14);
  if (kind === 0) k.ball(0.32, 0, 1.68, 0, st, 1, 1, 1, 12);
  else if (kind === 1) { k.lathe(curve([[0.18, 1.38], [0.32, 1.7], [0.2, 2.1], [0.02, 2.3]], 2), st, 12); k.ball(0.08, 0, 2.35, 0, st); }
  else { k.lathe([[0.25, 1.38], [0.36, 1.6], [0.36, 1.95], [0, 1.95]], st, 12); for (let i = 0; i < 5; i++) k.box(0.14, 0.16, 0.2, Math.cos(i * 1.256) * 0.3, 2.02, Math.sin(i * 1.256) * 0.3, st, 0, -i * 1.256); }
  if (team) k.glow(1.6).torus(0.35, 0.025, 0, 1.3, 0, '#ff4a6a', Math.PI / 2, 0, 0, 14);
  else k.mat(0.1).blob(0.3, 0.3, 0.05, 0.3, '#5d7f3a', kind, 1.2, 0.5, 1, 0);
  k.pop();
  return k;
}
function tuft(col, flower) {
  const k = new Kit(0.5), R = rng(col.length + 3), P = [];
  for (let i = 0; i < 5; i++) { const a = R() * TAU, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 0.2 + R() * 0.2; P.push(x - 0.04, 0, z, x + 0.04, 0, z, x * 2, h, z * 2); }
  k.mat(0.05).raw(P, col);
  for (let i = 0; i < k.N.length; i += 3) { k.N[i] = 0; k.N[i + 1] = 1; k.N[i + 2] = 0; }
  if (flower) k.mat(0.1, 0, 0.3).gem(0.05, 0.05, 0.3, 0, flower, 0.6);
  return k;
}
function banner(d, team) {
  const k = new Kit(d), cloth = team ? '#a01c38' : '#2c62c0', trim = team ? '#c9a27a' : '#e0a93a';
  k.mat(0.7, 0.8).cyl(0.05, 0.07, 3.6, 0, 0, 0, team ? '#2a2630' : '#5a4630', 6).box(1.0, 0.06, 0.06, 0, 3.3, 0, trim);
  k.glow(1.5).gem(0.1, 0, 3.75, 0, team ? '#ff4a5e' : '#4fc3ff');
  k.anim('cloth', 0, 3.3, 0).mat(0.15);
  const P = [], rows = 6;
  for (let i = 0; i < rows; i++) { const y0 = 3.28 - i * 0.3, y1 = y0 - 0.3, w1 = i === rows - 1 ? 0.02 : 0.42; P.push(-0.42, y0, 0.05, -w1, y1, 0.05, 0.42, y0, 0.05, 0.42, y0, 0.05, -w1, y1, 0.05, w1, y1, 0.05); }
  k.raw(P, cloth);
  k.mat(0.8, 1).gem(0.2, 0, 2.6, 0.08, trim, 1.3).box(0.86, 0.06, 0.03, 0, 3.15, 0.06, trim);
  return k;
}

function fountain(k, team, x, z) {
  const st = team ? '#4c4558' : '#d9cfba', trim = team ? '#c9a27a' : '#e0a93a', glow = team ? '#ff4a6a' : '#55c8ff', s = team ? -1 : 1;
  // a sunken, glowing basin heroes can stand in
  k.push(x, 0, z, 0, 0, 0, 1.25, 1, 0.8);
  k.mat(0.4).cyl(2.7, 2.8, 0.06, 0, -0.02, 0, st, 32);
  k.mat(0.9, 0, 0.2).cyl(2.4, 2.4, 0.07, 0, -0.02, 0, team ? '#6a1428' : '#1a5480', 32);
  k.mat(0.85, 1).torus(2.55, 0.07, 0, 0.05, 0, trim, Math.PI / 2, 0, 0, 40);
  k.glow(0.7).torus(1.7, 0.025, 0, 0.06, 0, glow, Math.PI / 2, 0, 0, 32).torus(0.9, 0.025, 0, 0.06, 0, glow, Math.PI / 2, 0, 0, 24);
  k.pop();
  k.push(x, 0.3, z + s * 3.2, 0, 0, 0, 0.7, 0.5, 0.7);
  k.mat(0.4).lathe([[1.8, -1], [1.8, 0.5], [1.6, 0.62], [1.5, 0.3], [0, 0.3]], st, 20);
  k.glow(0.6).cyl(1.5, 1.5, 0.02, 0, 0.45, 0, glow, 20);
  k.mat(0.5).lathe([[0.7, 0.4], [0.4, 0.9], [0.3, 1.6], [1.2, 2.0], [1.25, 2.15], [1.0, 2.1], [0.25, 2.1], [0.18, 2.9], [0.5, 3.1], [0.5, 3.2], [0, 3.2]], st, 18);
  k.glow(1.1).cyl(1.05, 1.05, 0.02, 0, 2.12, 0, glow, 18);
  k.glow(2.6).gem(0.4, 0, 4.0, 0, glow, 1.7);
  k.mat(0.85, 1).torus(0.7, 0.04, 0, 4.0, 0, trim, 1.2, 0, 0.3, 24);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.mat(0.5).cyl(0.12, 0.16, 1.0, Math.cos(a) * 1.7, 0.5, Math.sin(a) * 1.7, st, 8); k.glow(2).ball(0.13, Math.cos(a) * 1.7, 1.62, Math.sin(a) * 1.7, glow, 1, 1, 1, 8); }
  k.pop();
}

function bridge(k, x) {
  const zc = CZ + 0.5, len = 5.4, n = k.detail < 0.8 ? 6 : 10;
  const yAt = t => 0.06 + 0.22 * Math.cos(clamp(Math.abs(t) / 2.6, 0, 1) * Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const t0 = -len / 2 + len * i / n, t1 = t0 + len / n, tm = (t0 + t1) / 2, a = -Math.atan2(yAt(t1) - yAt(t0), t1 - t0);
    for (let c = 0; c < 5; c++) {
      const dark = (c + Math.floor((zc + tm))) % 2;
      k.mat(0.5).box(0.96, 0.3, len / n + 0.02, x - 1.92 + c * 0.96, yAt(tm) - 0.15, zc + tm, dark ? '#625e68' : '#9c9282', 0, 0, a);
    }
    for (const s of [-1, 1]) {
      k.mat(0.3).box(0.3, 0.75, len / n + 0.03, x + s * 2.5, yAt(tm) - 0.2, zc + tm, '#9a9184', 0, 0, a);
      k.mat(0.4).box(0.36, 0.1, len / n + 0.03, x + s * 2.5, yAt(tm) + 0.55, zc + tm, '#cfc6b4', 0, 0, a);
      k.mat(0.3).box(0.14, 0.4, 0.14, x + s * 2.5, yAt(tm) + 0.33, zc + tm, '#b5ac9c');
    }
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    k.mat(0.3).slab(0.55, 1.6, 0.55, x + s * 2.5, -0.6, zc + e * 2.7, '#a39a8c', 0.05);
    k.mat(0.85, 1).slab(0.62, 0.1, 0.62, x + s * 2.5, 1.0, zc + e * 2.7, '#c9a050');
    k.glow(2.2).gem(0.16, x + s * 2.5, 1.35, zc + e * 2.7, e > 0 ? '#6cc8ff' : '#ff6a7a', 1.5);
  }
}

// Curtain walls ringing each base.
function ramparts(kitAt) {
  for (let team = 0; team < 2; team++) {
    const st = team ? '#4a4456' : '#d6ccb6', st2 = team ? '#363040' : '#b3a892', trim = team ? '#b08a68' : '#d9a441', glow = team ? '#ff4a6a' : '#ffd890';
    const pts = [];
    // trace the outer edge of the base
    for (let a = 0; a <= 40; a++) {
      const ang = Math.PI * (a / 40), cx = CX + 0.5, cz = team ? 9 : H - 9;
      const dx = Math.cos(ang), dz = (team ? -1 : 1) * Math.sin(ang) ;
      let r = 2; while (r < 30) { const i = Math.floor(cx + dx * r), j = Math.floor(cz + dz * r); if (isWall(i, j) || i < 1 || i > W - 2) break; r += 0.25; }
      pts.push([cx + dx * (r + 0.9), cz + dz * (r + 0.9)]);
    }
    // the near wall (bottom of the usual view) stays low so it never hides the court; keep both moderate
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0);
      if (Math.abs(mx - (CX + 0.5)) < 3.2) continue;
      const k = kitAt(mx, mz), ry = -Math.atan2(z1 - z0, x1 - x0), h = 1.0;
      k.push(mx, 0, mz, ry);
      k.mat(0.25).slab(L + 0.3, h + 0.5, 0.9, 0, -0.5, 0, st).slab(L + 0.3, 0.18, 1.1, 0, h, 0, st2);
      k.mat(0.8, 1).slab(L + 0.3, 0.06, 0.96, 0, h - 0.25, 0, trim);
      const nm = Math.max(1, Math.round(L / 0.8));
      for (let m = 0; m < nm; m++) { const o = (m - (nm - 1) / 2) * (L / nm); if (team) k.mat(0.5, 0.3).cyl(0, 0.16, 0.6, o, h + 0.18, 0, st2, 4); else k.mat(0.25).slab(0.4, 0.35, 0.9, o, h + 0.18, 0, st); }
      k.pop();
      if (i % 8 === 4) {
        k.push(x0, 0, z0, 0, 0, 0, 0.8, 0.62, 0.8);
        k.mat(0.25).lathe([[1.2, -0.5], [1.05, 2.6], [1.3, 2.9], [1.3, 3.3], [0, 3.3]], st, 12);
        k.mat(0.8, 1).torus(1.3, 0.07, 0, 2.95, 0, trim, Math.PI / 2, 0, 0, 16);
        k.mat(0.4, 0.2).cyl(0, 1.45, team ? 3.0 : 2.2, 0, 3.3, 0, team ? '#5a1830' : '#2f5aa8', 12);
        k.glow(2.2).gem(0.18, 0, team ? 6.5 : 5.7, 0, glow, 1.6);
        for (let w = 0; w < 4; w++) { const a = w / 4 * TAU + 0.78; k.glow(1.8).box(0.2, 0.6, 0.2, Math.cos(a) * 1.08, 1.8, Math.sin(a) * 1.08, glow, 0, -a); }
        k.pop();
      }
    }
  }
}

function frame(gfx) {
  // The carved rim of the great board, with coordinates.
  const k = new Kit(gfx.q.detail), x0 = -M, x1 = W + M, z0 = -M, z1 = H + M, t = 3.2, cx = W / 2, cz = H / 2;
  const wood = '#4a2c1c', wood2 = '#2e1a12', gold = '#c9973f';
  k.mat(0.55);
  k.box(x1 - x0 + 2 * t, 3, t, cx, 0.2, z0 - t / 2, wood, 0.3).box(x1 - x0 + 2 * t, 3, t, cx, 0.2, z1 + t / 2, wood, 0.3);
  k.box(t, 3, z1 - z0, x0 - t / 2, 0.2, cz, wood).box(t, 3, z1 - z0, x1 + t / 2, 0.2, cz, wood);
  const ow = x1 - x0 + 2 * t + 2, od = z1 - z0 + 2 * t + 2;
  k.box(ow, 6, t + 1, cx, -4.2, z0 - t / 2 - 0.5, wood2).box(ow, 6, t + 1, cx, -4.2, z1 + t / 2 + 0.5, wood2);
  k.box(t + 1, 6, od, x0 - t / 2 - 0.5, -4.2, cz, wood2).box(t + 1, 6, od, x1 + t / 2 + 0.5, -4.2, cz, wood2);
  k.mat(0.85, 1);
  for (const o of [0.25, t - 0.3]) {
    k.box(x1 - x0 + 2 * o, 0.08, 0.14, cx, 1.72, z0 - o, gold).box(x1 - x0 + 2 * o, 0.08, 0.14, cx, 1.72, z1 + o, gold);
    k.box(0.14, 0.08, z1 - z0 + 2 * o, x0 - o, 1.72, cz, gold).box(0.14, 0.08, z1 - z0 + 2 * o, x1 + o, 1.72, cz, gold);
  }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const px = x + (x < 0 ? -1.6 : 1.6), pz = z + (z < 0 ? -1.6 : 1.6);
    k.mat(0.85, 1).lathe([[1.5, 1.6], [1.5, 2.0], [1.0, 2.4], [0.6, 3.2], [0.9, 3.5], [0.5, 3.8]], gold, 16, px, 0, pz);
    k.glow(2).ball(0.6, px, 4.4, pz, z < 0 ? '#ff5a7a' : '#7fd0ff');
  }
  const m = new THREE.Mesh(k.build(), gfx.smat); gfx.scene.add(m);

  // coordinate inlay
  const tex = (labels) => { const cc = document.createElement('canvas'); cc.width = 2048; cc.height = 64; const g = cc.getContext('2d'); g.fillStyle = '#b08a4a'; g.font = '700 44px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; labels.forEach((l, i) => g.fillText(l, (i + 0.5) / labels.length * 2048, 34)); const tx = new THREE.CanvasTexture(cc); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
  const files = tex('ABCDEFGH'.split('')), ranks = tex('12345678'.split(''));
  const strip = (tx, len, x, z, ry) => {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: tx } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: LIGHT + 'uniform sampler2D map; varying vec2 vUv; varying vec3 vW; void main(){ vec4 t=texture2D(map,vUv); gl_FragColor=outC(fogIt(t.rgb*1.1,vW),t.a); }' });
    const g = new THREE.PlaneGeometry(len, 1.6); g.rotateX(-Math.PI / 2); g.rotateY(ry);
    const s = new THREE.Mesh(g, mat); s.position.set(x, 1.73, z); gfx.scene.add(s);
  };
  strip(files, W, cx, z1 + 1.6, 0); strip(files, W, cx, z0 - 1.6, 0);
  strip(ranks, H, x0 - 1.6, cz, Math.PI / 2); strip(ranks, H, x1 + 1.6, cz, Math.PI / 2);
}

function sky(gfx) {
  const g = new THREE.SphereGeometry(200, 24, 12);
  const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }',
    fragmentShader: LIGHT + `varying vec3 vD; void main(){ vec3 d=normalize(vD);
      float side=smoothstep(-.6,.6,d.z);
      vec3 hor=mix(vec3(.32,.12,.26),vec3(.85,.62,.42),side), top=mix(vec3(.03,.02,.08),vec3(.12,.22,.42),side);
      vec3 c=mix(hor,top,smoothstep(-.02,.5,d.y)); c=mix(c,vec3(.03,.025,.04),smoothstep(0.,-.25,d.y));
      float s=max(dot(d,normalize(vec3(-.3,.18,.9))),0.); c+=vec3(1.,.7,.4)*(pow(s,8.)*.5+pow(s,300.)*4.);
      float m=max(dot(d,normalize(vec3(.35,.3,-.9))),0.); c+=vec3(.9,.5,.8)*(pow(m,10.)*.25+smoothstep(.9985,.999,m)*2.);
      vec2 sp=floor(d.xz/(d.y+.3)*160.); float st=fract(sin(dot(sp,vec2(12.9898,78.233)))*43758.5453);
      c+=vec3(step(.997,st))*smoothstep(.1,.4,d.y)*(1.-side)*.8;
      float cl=texture2D(uNoise,d.xz/(abs(d.y)+.15)*.08+uTime*.002).r; c=mix(c,hor*1.2+vec3(.05),smoothstep(.5,.8,cl)*.35*smoothstep(0.,.2,d.y));
      gl_FragColor=outC(c,1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 50; gfx.scene.add(m);
}

export function buildWorld(gfx) {
  const d = gfx.q.detail, dens = gfx.q.props, R = rng(77);
  sky(gfx); terrain(gfx); water(gfx); frame(gfx);
  // chunked static geometry
  const CH = 14, chunks = new Map();
  const kitAt = (x, z) => { const key = `${Math.floor(x / CH)},${Math.floor(z / CH)}`; let k = chunks.get(key); if (!k) { k = new Kit(d); chunks.set(key, k); } return k; };
  const put = (proto, x, z, s = 1, ry = R() * TAU, dy = 0, tint = 1) => { const k = kitAt(x, z); k.push(x, heightAt(x, z) + dy, z, ry, 0, 0, s); k.merge(proto, tint); k.pop(); };

  const I = {
    trees: [treeRound(d, 1, '#3f6428', '#5d8234'), treeRound(d, 2, '#2f5a34', '#4a7440'), treeRound(d, 3, '#c98a9c', '#e6bcc4'), treeRound(d, 4, '#a8842e', '#c9a648')],
    cyp: [cypress(d, 1, '#2f5530'), cypress(d, 2, '#3a6234')], top: topiary(d, '#3f6a30'),
    bush: [bush(d, 1, '#3d662c'), bush(d, 2, '#4a7432', ['#f08aa0']), bush(d, 3, '#3a6030', ['#fff2c0'])],
    rock: [rocks(d, 1, '#8a8478'), rocks(d, 2, '#77736a')], col: [column(d, false, '#b0a894', '#d9a441'), column(d, true, '#a39b88', '#d9a441')],
    stat: [0, 1, 2].map(i => statue(d, 0, i)), lamp: lamp(d, 0), ban: banner(d, 0), tuft: [tuft('#6f9a40'), tuft('#7aa048', '#ffffff'), tuft('#5f8a3a', '#ffd84a')],
  };
  const O = {
    trees: [deadTree(d, 1), deadTree(d, 2), thornPine(d, 1), thornPine(d, 2)],
    spire: [spire(d, 1), spire(d, 2), spire(d, 3)], cry: [crystals(d, 1, '#d0306a'), crystals(d, 2, '#8a4ae0'), crystals(d, 3, '#e0503a')],
    bush: [bush(d, 4, '#3e2f4e'), bush(d, 5, '#4a3050', ['#ff5a8a', 1.5]), bush(d, 6, '#352c48', ['#a070ff', 1.5])],
    rock: [rocks(d, 3, '#4a4354'), rocks(d, 4, '#3c3646')], col: [column(d, false, '#575066', '#b08a68'), column(d, true, '#4c465a', '#b08a68')],
    stat: [0, 1, 2].map(i => statue(d, 1, i)), lamp: lamp(d, 1), ban: banner(d, 1), tuft: [tuft('#5a4468'), tuft('#6a4a70', '#ff6a9a')],
  };
  const pick = a => a[Math.floor(R() * a.length)];
  const glades = [];
  const taken = [];
  const free = (x, z, r) => taken.every(t => Math.hypot(t[0] - x, t[1] - z) > r + t[2]);
  const claim = (x, z, r) => taken.push([x, z, r]);

  for (let t = 0; t < 2; t++) { const f = MAP.fountains[t]; fountain(kitAt(f.x, f.z), t, f.x, f.z); claim(f.x, f.z + (t ? -3.3 : 3.3), 2.5); }
  for (const l of [4.5, CX + 0.5, W - 4.5]) bridge(kitAt(l, CZ), l);
  ramparts(kitAt);

  // lamps and banners along the lanes
  for (let l = 0; l < 3; l++) for (let team = 0; team < 2; team++) {
    const S = team ? O : I;
    for (const tz of [16.5, 23]) for (const s of [-1, 1]) {
      const lx = [4.5, CX + 0.5, W - 4.5][l], z = team ? tz : H - tz, x = lx + s * 3.0;
      if (isWall(Math.floor(x), Math.floor(z)) && free(x, z, 0.5)) { put(S.lamp, x, z, 1, 0, -0.1); claim(x, z, 0.6); glades.push([x, z, team]); }
    }
  }
  for (let team = 0; team < 2; team++) {
    const S = team ? O : I, c = MAP.courts[team];
    for (const [dx, dz] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) {
      // low plinths with braziers mark the court corners without blocking
      const k = kitAt(c.x + dx, c.z + dz), x = c.x + dx, z = c.z + dz;
      k.mat(0.85, 1).cyl(0.3, 0.3, 0.04, x, 0, z, team ? '#b08a68' : '#d9a441', 4, 0, Math.PI / 4);
      k.glow(0.8).cyl(0.17, 0.17, 0.05, x, 0, z, team ? '#ff4a6a' : '#55c8ff', 4, 0, Math.PI / 4);
    }
    for (const s of [-1, 1]) for (const off of [6.5, 11]) {
      // find wall just behind the base edge
      let z = c.z; const x = c.x + s * off, dir = team ? -1 : 1;
      while (!isWall(Math.floor(x), Math.floor(z)) && z > 0 && z < H) z += dir * 0.5;
      put(S.ban, x, z + dir * 2.4, 0.9, 0, 0.3); claim(x, z + dir * 2.4, 1);
    }
  }
  // the Automaton's ring
  {
    const { x, z } = MAP.pit, k = kitAt(x, z);
    k.mat(0.85, 1).torus(2.15, 0.08, x, -0.1, z, '#c8923c', Math.PI / 2, 0, 0, 32);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; k.box(0.3, 0.16, 0.3, x + Math.cos(a) * 2.3, -0.14, z + Math.sin(a) * 2.3, '#a8742c', 0, -a); }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + Math.PI / 4, px = x + Math.cos(a) * 3.6, pz = z + Math.sin(a) * 3.6;
      if (!isWall(Math.floor(px), Math.floor(pz))) continue;
      put(crystals(d, 7, '#ffae42', '#4a4048'), px, pz, 1.1); claim(px, pz, 1);
    }
  }
  for (const r of MAP.runes) { const k = kitAt(r.x, r.z); k.mat(0.4).lathe([[0.9, -0.8], [0.8, -0.2], [0.6, -0.12], [0, -0.12]], '#8d8794', 12, r.x, 0, r.z); k.mat(0.85, 1).torus(0.62, 0.04, r.x, -0.12, r.z, '#c9a050', Math.PI / 2, 0, 0, 20); }

  // scatter over blocked ground
  const step = 0.95 / Math.sqrt(dens);
  for (let z = -M + 0.6; z < H + M - 0.4; z += step) for (let x = -M + 0.6; x < W + M - 0.4; x += step) {
    const px = x + (R() - 0.5) * step * 0.9, pz = z + (R() - 0.5) * step * 0.9;
    const i = Math.floor(px), j = Math.floor(pz);
    if (!isWall(i, j) || riverMask(px, pz) < 0.6) continue;
    const outside = Math.max(-px, px - W, -pz, pz - H, 0);
    const dp = depth[cell(i, j)] + outside;
    const ivory = R() < realmAt(pz), S = ivory ? I : O;
    const tz = Math.min(pz, H - pz);
    const roll = R(), tint = 0.85 + R() * 0.3;
    if (tz < 12.5 && sample(wallF, px, pz) > 0.5) {
      // behind the ramparts: sparse tall trees only
      let nearFloor = false; for (let a = 0; a < 8; a++) if (!isWall(Math.floor(px + Math.cos(a * 0.785) * 2.6), Math.floor(pz + Math.sin(a * 0.785) * 2.6))) nearFloor = true;
      if (nearFloor || !free(px, pz, 1.1)) continue;
      claim(px, pz, 0.9);
      if (ivory) put(roll < 0.6 ? pick(I.cyp) : I.trees[roll < 0.8 ? 2 : 0], px, pz, 1.1 + R() * 0.5, R() * TAU, -0.1, tint);
      else put(roll < 0.5 ? pick(O.spire) : O.trees[2 + (roll < 0.75 ? 1 : 0)], px, pz, 1.1 + R() * 0.6, R() * TAU, -0.1, tint);
      continue;
    }
    if (dp < 1.6) {
      // edging: keep it low so the lanes stay readable
      if (!free(px, pz, 0.36) || sample(wallF, px, pz) < 0.55) continue;
      claim(px, pz, 0.36);
      if (roll < 0.55) put(pick(S.bush), px, pz, 1.0 + R() * 0.6, R() * TAU, -0.1, tint);
      else if (roll < 0.8) put(pick(S.rock), px, pz, 0.8 + R() * 0.6, R() * TAU, -0.15, tint);
      else if (roll < 0.86) put(S.col[1], px, pz, 0.8, R() * TAU, -0.1);
      else if (roll < 0.93) put(ivory ? I.top : pick(O.cry), px, pz, 0.75);
      else put(pick(S.stat), px, pz, 0.7, R() * TAU, 0);
      continue;
    }
    if (!free(px, pz, 0.6)) continue;
    claim(px, pz, 0.6);
    const big = 0.85 + R() * 0.45 + Math.min(1, outside / 3) * 0.3;
    if (ivory) {
      if (roll < 0.42) put(I.trees[R() < 0.5 ? 0 : 1], px, pz, big * 0.85, R() * TAU, -0.1, tint);
      else if (roll < 0.54) put(I.trees[2], px, pz, big * 0.85, R() * TAU, -0.1, tint);
      else if (roll < 0.62) put(I.trees[3], px, pz, big * 0.85, R() * TAU, -0.1, tint);
      else if (roll < 0.8) put(pick(I.cyp), px, pz, big, R() * TAU, -0.1, tint);
      else if (roll < 0.88) put(I.col[0], px, pz, 0.9);
      else if (roll < 0.94) put(pick(I.stat), px, pz, 0.9);
      else put(pick(I.rock), px, pz, 1.3);
    } else {
      if (roll < 0.25) put(O.trees[R() < 0.5 ? 0 : 1], px, pz, big, R() * TAU, -0.1, tint);
      else if (roll < 0.58) put(O.trees[R() < 0.5 ? 2 : 3], px, pz, big, R() * TAU, -0.1, tint);
      else if (roll < 0.76) put(pick(O.spire), px, pz, big, R() * TAU, -0.1, tint);
      else if (roll < 0.88) put(pick(O.cry), px, pz, big);
      else if (roll < 0.94) put(O.col[0], px, pz, 0.9);
      else put(pick(O.stat), px, pz, 0.9);
    }
  }
  // ground cover on open wild ground
  if (dens > 0.4) for (let n = 0; n < 2600 * dens; n++) {
    const x = R() * W, z = R() * H, k = cell(x | 0, z | 0), g = MAP.ground[k];
    if (MAP.wall[k] || !(g === G.grass || g === G.path || g === G.camp) || laneDist(x, z) < 2.5 || riverMask(x, z) < 0.8) continue;
    if (pathDist(x, z) < 0.7 || MAP.camps.some(c => Math.hypot(c.x - x, c.z - z) < 1.6)) continue;
    put(pick((R() < realmAt(z) ? I : O).tuft), x, z, 0.8 + R() * 0.8);
  }
  let tris = 0;
  for (const k of chunks.values()) {
    if (!k.I.length) continue;
    const m = new THREE.Mesh(k.build(), gfx.smat); m.userData.caster = gfx.depthS; m.matrixAutoUpdate = false;
    tris += k.I.length / 3; gfx.scene.add(m);
  }
  return { tris, lamps: glades };
}
