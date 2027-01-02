// Skinned people on one shared 26-bone rig, driven by motion capture.
// Bodies and clips are adapted from the Microsoft Rocketbox library (MIT) and
// CC0 animation sets; robes, armour and crowns were modelled in Blender.
import * as THREE from './three.js';
import { loadPack, tex, ready } from './assets.js';
import { clamp, lerp, damp, smooth } from '../../core/util.js';
import { LOOK } from '../../core/tuning.js';
import { Q as SQ, light } from './shade.js';

const BONES = 'hips spine chest chest2 neck head clavL uaL faL handL fingL fing2L clavR uaR faR handR fingR fing2R thL shL ftL toeL thR shR ftR toeR'.split(' ');
const B = Object.fromEntries(BONES.map((b, i) => [b, i])), NB = 26;
let PAR, Q, H, CLIPS, cast, bodies = {}, garb = {};

// body, garment, tint, dye
export const LOOKS = {
  moses: { b: 'man2', g: 'prophet', t: '#8a3b2a' },
  elder: { b: 'man1', g: 'robe', t: '#6d5a8a' },
  pilgrim: { b: 'man1', g: 'robe', t: '#b08a5a' },
  pilgrim2: { b: 'man3', g: 'robe', t: '#5d7a8a' },
  woman: { b: 'woman1', g: 'robeF', t: '#a8553f' },
  woman2: { b: 'woman2', g: 'robeF', t: '#5f7f6a' },
  priest: { b: 'man2', g: 'priest', t: '#e8e0cc' },
  warrior: { b: 'man3', g: 'warrior', t: '#7a5a3a' },
  foe: { b: 'man1', g: 'warrior', t: '#6a2a3a' },
  king: { b: 'man2', g: 'king', t: '#3a4a8a' },
  peasant: { b: 'man3', g: 'robe', t: '#6a5a48' },
  peasant2: { b: 'woman2', g: 'robeF', t: '#7a6a58' },
  knight: { b: 'man1', g: 'knight', t: '#2a8a9a' },
  goblin: { b: 'man3', g: 'warrior', t: '#7a3a8a', dye: [.5, 1.1, .4, 1], s: .8 },
  ghoul: { b: 'pale', g: null, dye: [.55, 1.0, .5, .8] },
  brute: { b: 'pale', g: 'warrior', t: '#8a2a8a', dye: [.8, .5, 1.1, .9], s: 1.25 },
  soldier: { b: 'soldier', dye: [.3, .8, 1, .75] },
  soldier2: { b: 'soldier', dye: [1, .35, .8, .75] },
  skier: { b: 'winter', dye: [.2, .8, 1, .8] },
  player: { b: 'athlete', dye: [.2, .8, 1, .85] },
  player2: { b: 'athlete', dye: [1, .3, .85, .85] },
  civ: { b: 'man1' }, civ2: { b: 'woman1' }, civ3: { b: 'man3' }, civ4: { b: 'woman2' },
  astro: { b: 'pale', g: 'knight', t: '#e0e0e0', dye: [1.6, 1.6, 1.6, 1] },
};

function geo(pk, e, colored) {
  const n = e.n, v = pk.u8(e.v), st = colored ? 28 : 24, dv = new DataView(v.buffer, v.byteOffset, v.byteLength);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = colored ? new Float32Array(n * 4) : null;
  for (let i = 0; i < n; i++) {
    const o = i * st;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / 32767 * e.sc; nrm[i * 3 + k] = dv.getInt8(o + 8 + k) / 127; }
    uv[i * 2] = dv.getUint16(o + 12, true) / 65535; uv[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = v[o + 16 + k]; sw[i * 4 + k] = v[o + 20 + k] / 255; }
    if (col) { for (let k = 0; k < 3; k++) col[i * 4 + k] = (v[o + 24 + k] / 255) ** 2.2; col[i * 4 + 3] = v[o + 27] / 255; }
  }
  const idx = pk.u16(e.i);
  const mk = (a, b) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (col) g.setAttribute('aG', new THREE.BufferAttribute(col, 4));
    g.setIndex(new THREE.BufferAttribute(idx.slice(a, b), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6); return g;
  };
  return { hi: mk(0, e.r[0]), lo: e.r[1] ? mk(e.r[0], e.r[0] + e.r[1]) : mk(0, e.r[0]), mk, idx, pos, si, sw };
}
const GROUPS = { head: [4, 5], hands: [9, 10, 11, 15, 16, 17], feet: [20, 21, 24, 25] };
/** The parts of a body that stay visible under a garment. */
function under(bk, keep) {
  const b = bodies[bk], key = keep.join(); b.under ||= {};
  if (b.under[key]) return b.under[key];
  const set = new Set(keep.flatMap(k => GROUPS[k])), hand = b.J[27] - .06, sel = new Uint8Array(b.n);
  for (let i = 0; i < b.n; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (set.has(b.si[i * 4 + k])) w += b.sw[i * 4 + k];
    sel[i] = w > .4 || (keep.includes('feet') && b.pos[i * 3 + 1] < .2) || (keep.includes('hands') && Math.abs(b.pos[i * 3]) > hand) ? 1 : 0;
  }
  const cut = g => { const s = g.index.array, o = []; for (let i = 0; i < s.length; i += 3) if (sel[s[i]] | sel[s[i + 1]] | sel[s[i + 2]]) o.push(s[i], s[i + 1], s[i + 2]); const n = b.mk(0, 0); n.setIndex(o); return n; };
  return b.under[key] = { hi: cut(b.hi), lo: cut(b.lo) };
}

let job;
export function loadPeople() {
  return job ||= (async () => {
    const [a, c] = await Promise.all([loadPack('anim.bin'), loadPack('cast.bin')]);
    PAR = a.meta.par; CLIPS = a.meta.clips;
    Q = Float32Array.from(a.i16(a.meta.q), v => v / 32767); H = Float32Array.from(a.i16(a.meta.h), v => v / 32767 * 4);
    cast = c.meta;
    const waits = [];
    for (const [k, e] of Object.entries(cast.b)) { const map = tex('', { file: `cast_${k}.webp`, repeat: false }); waits.push(map); if (SQ.level > 0) waits.push(bodyNormals(k)); bodies[k] = { ...e, ...geo(c, e, false), map, J: e.J }; }
    for (const [k, e] of Object.entries(cast.g)) garb[k] = { ...e, ...geo(c, e, true) };
    waits.push(tex('linen_n', { srgb: false }), wearTex());
    await ready(...waits);
  })();
}

const FRAME = `vec3 bumpN(vec3 N,vec2 uv,vec2 n){ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(uv),s1=dFdy(uv);
  vec3 p1=cross(q1,N),p0=cross(N,q0); vec3 T=p1*s0.x+p0*s1.x,B=p1*s0.y+p0*s1.y;
  float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); return normalize(N+(T*n.x-B*n.y)*im); }`;
const wearTex = () => tex('wear', { srgb: false }), bodyNormals = k => tex('', { file: `cast_${k}_n.webp`, repeat: false, srgb: false });

function bodyMat(map, nmap, dye, boots) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: .72, metalness: 0, alphaTest: .4, side: THREE.DoubleSide });
  const u = { value: new THREE.Vector4(...(dye || [1, 1, 1, 0])) }, fl = { value: 0 };
  m.userData.dye = u; m.userData.flash = fl;
  const fine = !!nmap;
  m.customProgramCacheKey = () => 'body' + (boots ? 'b' : '') + (fine ? 'n' : '');
  m.onBeforeCompile = sh => {
    sh.uniforms.uDye = u; sh.uniforms.uFl = fl; sh.uniforms.tWear = { value: wearTex() }; if (fine) sh.uniforms.tBN = { value: nmap };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    sh.fragmentShader = (boots ? '#define BOOTS\n' : '') + (fine ? '#define FINE\n' : '') + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 a=diffuseColor.rgb; float skin=smoothstep(.02,.08,a.r-a.g)*smoothstep(0.,.03,a.g-a.b)*step(a.g,a.r*.75);
        float l=dot(a,vec3(.3,.59,.11)); diffuseColor.rgb=mix(a,(l*1.8+.03)*uDye.rgb,uDye.a*(uDye.a>.95?1.:1.-skin));
#ifdef FINE
        vec3 bn=texture2D(tBN,vMapUv).rgb; float br=clamp(bn.b,.25,.95); vec2 bxy=(bn.rg*2.-1.)*.9;
#else
        float br=.72; vec2 bxy=vec2(0.);
#endif
        vec3 wr=texture2D(tWear,vB.xy*2.3+vB.z).rgb;
        br=mix(br,.48,skin*.7); br=clamp(br+(wr.r-.5)*.25*uLook.x,.2,1.);
#ifdef BOOTS
        if(vB.y<.3){ diffuseColor.rgb=vec3(.09,.05,.025)*(.6+l*2.); skin=0.; br=.55+wr.g*.3; }
#endif
        float mud=(1.-smoothstep(.02,.3,vB.y+(wr.r-.5)*.25))*uLook.y*(1.-skin);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.7,min(uDust.rgb,vec3(.3))*.6,.5),mud*.5); br=mix(br,.95,mud);
        if(uWet>0.){ diffuseColor.rgb*=1.-.25*uWet; br=mix(br,.3,.6*uWet); }
        gScatter=mix(vec3(.1),vec3(.55,.24,.14),skin); gTrans=skin*.18; gSheen=(1.-skin)*.5;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=br;')
      .replace('#include <normal_fragment_maps>', 'normal=bumpN(normal,vMapUv,bxy+ (wr.rb-.5)*.08*(1.-skin));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.8,.6)*uFl;');
    light(sh, { rim: LOOK.rimPeople, sss: true, sheen: true });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec4 uDye; uniform float uFl; uniform sampler2D tWear,tBN; varying vec3 vB;\n' + FRAME + '\nvoid main() {');
  };
  return m;
}
function garbMat(t) {
  const m = new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, side: THREE.DoubleSide });
  const u = { value: new THREE.Color(t || '#ffffff') }, fl = { value: 0 };
  m.userData.tint = u; m.userData.flash = fl; m.customProgramCacheKey = () => 'garb';
  m.onBeforeCompile = sh => {
    sh.uniforms.uTint = u; sh.uniforms.uFl = fl; sh.uniforms.tL = { value: tex('linen_n', { srgb: false }) }; sh.uniforms.tWear = { value: wearTex() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG; varying vec4 vG; varying vec2 vGU; varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG; vGU=uv; vB=position;');
    sh.fragmentShader = sh.fragmentShader
      // aG.a: 0..0.5 = metal amount (untinted), 0.5..1 = cloth tint amount
      .replace('#include <map_fragment>', `float gm=vG.a<.5?vG.a*2.:0.; float gt=vG.a>=.5?(vG.a-.5)*2.:0.; vec3 lt=texture2D(tL,vGU*8.).rgb;
        float isM=step(.3,gm); vec3 wr=texture2D(tWear,vGU*3.).rgb, wr2=texture2D(tWear,vGU*9.+.3).rgb;
        diffuseColor.rgb=vG.rgb*mix(vec3(1.),uTint,gt)*(isM>.5?1.:.7+.6*lt.b);
        float gr=mix(.88,.35,gm);
        gr=clamp(gr+uLook.x*((wr.r-.5)*mix(.15,.35,isM)+wr2.g*.3*isM),.08,1.);
        // sun-faded shoulders, dusty hems, rubbed metal
        diffuseColor.rgb*=1.+(wr.r-.5)*.16*uLook.x*(1.-isM);
        float fade=smoothstep(1.2,1.6,vB.y)*.06*uLook.y*(1.-isM);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*1.15,fade);
        float mud=(1.-smoothstep(.05,.4,vB.y+(wr.r-.5)*.3+(wr2.r-.5)*.12))*uLook.y;
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.65,min(uDust.rgb,vec3(.3))*.6,.45),mud*mix(.55,.3,isM)); gr=mix(gr,.95,mud*.7);
        float rub=isM*smoothstep(.55,.75,wr2.r+wr.g*.4)*uLook.z; diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb*1.4+.05,vec3(1.)),rub*.6); gr=mix(gr,.2,rub*.6);
        if(uWet>0.){ diffuseColor.rgb*=1.-.3*uWet*(1.-isM); gr=mix(gr,.35,.6*uWet); }
        gSheen=(1.-isM)*.4; gScatter=vec3(.12)*(1.-isM); gTrans=.06*(1.-isM);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gr;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gm;')
      .replace('#include <normal_fragment_maps>', 'normal=bumpN(normal,vGU,(lt.rg*2.-1.)*(isM>.5?.12:.8)+(wr.rb-.5)*.1*(1.-isM));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.8,.6)*uFl;');
    light(sh, { rim: LOOK.rimPeople, sss: true, sheen: true });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 uTint; uniform float uFl; uniform sampler2D tL,tWear; varying vec4 vG; varying vec2 vGU; varying vec3 vB;\n' + FRAME + '\nvoid main() {');
  };
  return m;
}

const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const T1 = newPose(), T2 = newPose();
function sample(c, t, o) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1), x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i, a = (c.o + i) * NB * 4, b = a + NB * 4;
  for (let k = 0; k < NB * 4; k++) o.q[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) o.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return o;
}
function blend(d, s, w, mask) {
  if (w <= .001) return d; const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= .001) continue; const o = i * 4, g = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    let l = 0; for (let j = 0; j < 4; j++) { a[o + j] += (b[o + j] * g - a[o + j]) * k; l += a[o + j] ** 2; } l = 1 / Math.sqrt(l || 1); for (let j = 0; j < 4; j++) a[o + j] *= l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w; return d;
}
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _ax = new THREE.Vector3();
function rot(P, bone, x, y, z, ang, pre) {
  if (!ang) return; const i = B[bone]; _a.fromArray(P.q, i * 4); _b.setFromAxisAngle(_ax.set(x, y, z), ang);
  (pre ? _a.premultiply(_b) : _a.multiply(_b)).toArray(P.q, i * 4);
}
function setRot(P, bone, x, y, z, ang, w) { const i = B[bone]; _a.fromArray(P.q, i * 4); _b.setFromAxisAngle(_ax.set(x, y, z), ang); _a.slerp(_b, w).toArray(P.q, i * 4); }
const UPPER = Float32Array.from(BONES, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? .6 : 1));
const copy = (d, s) => { d.q.set(s.q); d.h.set(s.h); };

// Procedural overlays on top of the captured pose. Arms rest along ±x in the bind pose.
const OVER = {
  raise(P, w) { setRot(P, 'uaL', 0, 0, 1, 1.15, w); setRot(P, 'uaR', 0, 0, 1, -1.15, w); setRot(P, 'faL', 0, 0, 1, .2, w); setRot(P, 'faR', 0, 0, 1, -.2, w); rot(P, 'head', 1, 0, 0, -.25 * w); },
  cheer(P, w, t) { const s = Math.sin(t * 9) * .15; setRot(P, 'uaL', 0, 0, 1, 1.0 + s, w); setRot(P, 'uaR', 0, 0, 1, -1.0 + s, w); },
  reach(P, w) { setRot(P, 'uaL', 0, 1, 0, -1.4, w); setRot(P, 'uaR', 0, 1, 0, 1.4, w); setRot(P, 'faL', 0, 1, 0, -.1, w); setRot(P, 'faR', 0, 1, 0, .1, w); rot(P, 'head', 0, 0, 1, .25 * w); },
  hold(P, w) { setRot(P, 'uaR', 0, 0, 1, 1.2, w); rot(P, 'uaR', 0, 1, 0, .5 * w); setRot(P, 'faR', 0, 1, 0, 1.5, w); },
  ski(P, w) { rot(P, 'spine', 1, 0, 0, .35 * w); rot(P, 'thL', 1, 0, 0, -.7 * w); rot(P, 'thR', 1, 0, 0, -.7 * w); rot(P, 'shL', 1, 0, 0, 1.0 * w); rot(P, 'shR', 1, 0, 0, 1.0 * w); rot(P, 'ftL', 1, 0, 0, -.3 * w); rot(P, 'ftR', 1, 0, 0, -.3 * w); P.h[1] -= .12 * w; setRot(P, 'uaL', 0, 0, 1, -1.1, w); setRot(P, 'uaR', 0, 0, 1, 1.1, w); setRot(P, 'faL', 0, 1, 0, -1.2, w); setRot(P, 'faR', 0, 1, 0, 1.2, w); },
  ride(P, w) { setRot(P, 'thL', 1, 0, 0, -1.2, w); setRot(P, 'thR', 1, 0, 0, -1.2, w); rot(P, 'thL', 0, 0, 1, .55 * w, true); rot(P, 'thR', 0, 0, 1, -.55 * w, true); setRot(P, 'shL', 1, 0, 0, 1.3, w); setRot(P, 'shR', 1, 0, 0, 1.3, w); setRot(P, 'faL', 0, 1, 0, -1.1, w); setRot(P, 'faR', 0, 1, 0, 1.1, w); },
  kneel(P, w) { rot(P, 'spine', 1, 0, 0, .4 * w); rot(P, 'head', 1, 0, 0, .3 * w); },
  shiver(P, w, t) { rot(P, 'spine', 1, 0, 0, .3 * w); rot(P, 'chest', 0, 1, 0, Math.sin(t * 40) * .03 * w); setRot(P, 'faL', 0, 1, 0, -1.8, w); setRot(P, 'faR', 0, 1, 0, 1.8, w); },
  wave(P, w, t) { setRot(P, 'uaR', 0, 0, 1, -.5, w); setRot(P, 'faR', 0, 0, 1, -1.2 + Math.sin(t * 10) * .3, w); },
  dribble(P, w, t) { setRot(P, 'uaR', 0, 0, 1, 1.0, w); rot(P, 'uaR', 0, 1, 0, .6 * w); setRot(P, 'faR', 0, 1, 0, .6 + Math.sin(t * 12) * .3, w); },
};

export class Person {
  constructor(look, { tint, lo = false, shadow = true } = {}) {
    const L = this.L = typeof look === 'string' ? LOOKS[look] || LOOKS.pilgrim : look;
    const body = this.body = bodies[L.b] || Object.values(bodies)[0], g = L.g && garb[L.g];
    this.J = body.J; this.leg = body.J[1]; this.f = !!body.f; this.scale = L.s || 1;
    this.root = new THREE.Group();
    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
    this.skel = new THREE.Skeleton(this.bones, BONES.map(() => new THREE.Matrix4()));
    const dye = L.dye && tint ? [...new THREE.Color(tint).toArray().map(v => v * 1.6), L.dye[3]] : L.dye;
    const nmap = SQ.level > 0 && bodies[L.b] ? bodyNormals(L.b) : null;
    this.mats = [bodyMat(body.map, nmap, dye, !!g)];
    const add = (gg, m) => { const s = new THREE.SkinnedMesh(lo ? gg.lo : gg.hi, m); s.bindMode = THREE.DetachedBindMode; s.bind(this.skel, new THREE.Matrix4()); s.castShadow = shadow; s.receiveShadow = true; s.frustumCulled = false; this.root.add(s); return s; };
    add(g ? under(L.b, g.keep) : body, this.mats[0]);
    if (g) { const m = garbMat(tint || L.t); this.mats.push(m); add(g, m); }
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = Math.random() * 5; this.ph = Math.random(); this.state = ''; this.fade = 1; this.st = 0; this.ow = 0; this.over = null; this.init = false; this.sp = 0;
    this.wq = new Float32Array(NB * 4); this.wt = new Float32Array(NB * 3);
  }
  /** s: {x,y,z,ry,speed,clip,over,rate,flash,once} */
  update(dt, s) {
    const C = CLIPS, P = this.tgt, F = this.f; this.t += dt;
    const sc = this.scale * (s.s || 1);
    this.root.position.set(s.x, s.y || 0, s.z); this.root.rotation.set(s.rx || 0, s.ry || 0, 0, 'YXZ'); this.root.scale.setScalar(sc);
    this.sp = this.init ? damp(this.sp, s.speed || 0, 12, dt) : s.speed || 0;
    const clip = s.clip && C[s.clip] ? s.clip : '';
    if (clip !== this.state || (s.restart && this.st > .1)) { if (this.init) { copy(this.from, this.cur); this.fade = 0; } this.state = clip; this.st = 0; }
    this.st += dt * (s.rate || 1);
    if (clip) sample(C[clip], s.ct ?? this.st, P);
    else {
      const v = this.sp / (this.leg * sc), walk = C[F ? 'walkF' : 'walk'], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
      let a = walk, b = jog, k;
      if (v > jog.v) { a = jog; b = run; k = clamp((v - jog.v) / (run.v - jog.v), 0, 1); } else k = clamp((v - walk.v * 1.25) / (jog.v * .85 - walk.v * 1.25), 0, 1);
      this.ph += dt * Math.min(v, 10) / lerp(a.v * a.d, b.v * b.d, k);
      sample(C[s.idle && C[s.idle] ? s.idle : F ? 'idleF' : 'idle'], this.t, P);
      const mv = clamp((this.sp - .1) / .6, 0, 1);
      if (mv > .01) { sample(a, this.ph * a.d, T1); if (k > .01) blend(T1, sample(b, this.ph * b.d, T2), k); blend(P, T1, mv); }
    }
    if (s.upper && C[s.upper]) blend(P, sample(C[s.upper], s.ut ?? this.t, T1), 1, UPPER);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / .18); copy(this.cur, this.from); blend(this.cur, P, smooth(this.fade)); } else copy(this.cur, P);
    if (s.over && s.over !== this.over) { if (this.ow < .05 || !this.over) this.over = s.over; else this.ow = Math.max(0, this.ow - dt * 8); if (!this.init) { this.over = s.over; this.ow = 1; } }
    const want = s.over && s.over === this.over ? (s.ow ?? 1) : 0;
    this.ow = this.init ? damp(this.ow, want, 10, dt) : want;
    if (this.over && this.ow > .01) OVER[this.over]?.(this.cur, this.ow, this.t);
    if (s.look) { rot(this.cur, 'neck', 0, 1, 0, s.look * .4); rot(this.cur, 'head', 0, 1, 0, s.look * .6); }
    this.init = true;
    for (const m of this.mats) m.userData.flash.value = s.flash || 0;
    this.solve();
  }
  solve() {
    const J = this.J, q = this.cur.q, wq = this.wq, wt = this.wt;
    for (let i = 0; i < NB; i++) {
      const o = i * 4, t = i * 3; let x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3]; const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
      if (!i) { wq[0] = x; wq[1] = y; wq[2] = z; wq[3] = w; wt[0] = this.cur.h[0] * this.leg; wt[1] = this.cur.h[1] * this.leg; wt[2] = this.cur.h[2] * this.leg + J[2]; }
      else {
        const p = PAR[i], po = p * 4, pt = p * 3, ax = wq[po], ay = wq[po + 1], az = wq[po + 2], aw = wq[po + 3];
        wq[o] = aw * x + ax * w + ay * z - az * y; wq[o + 1] = aw * y - ax * z + ay * w + az * x; wq[o + 2] = aw * z + ax * y - ay * x + az * w; wq[o + 3] = aw * w - ax * x - ay * y - az * z;
        const vx = J[t] - J[pt], vy = J[t + 1] - J[pt + 1], vz = J[t + 2] - J[pt + 2], tx = 2 * (ay * vz - az * vy), ty = 2 * (az * vx - ax * vz), tz = 2 * (ax * vy - ay * vx);
        wt[t] = wt[pt] + vx + aw * tx + (ay * tz - az * ty); wt[t + 1] = wt[pt + 1] + vy + aw * ty + (az * tx - ax * tz); wt[t + 2] = wt[pt + 2] + vz + aw * tz + (ax * ty - ay * tx);
      }
      x = wq[o]; y = wq[o + 1]; z = wq[o + 2]; w = wq[o + 3];
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w), m3 = 2 * (x * y + z * w), m4 = 1 - 2 * (x * x + z * z), m5 = 2 * (y * z - x * w), m6 = 2 * (x * z - y * w), m7 = 2 * (y * z + x * w), m8 = 1 - 2 * (x * x + y * y);
      const jx = J[t], jy = J[t + 1], jz = J[t + 2];
      this.bones[i].matrixWorld.set(m0, m1, m2, wt[t] - (m0 * jx + m1 * jy + m2 * jz), m3, m4, m5, wt[t + 1] - (m3 * jx + m4 * jy + m5 * jz), m6, m7, m8, wt[t + 2] - (m6 * jx + m7 * jy + m8 * jz), 0, 0, 0, 1);
    }
    this.root.updateMatrixWorld(true);
  }
  /** World position of a joint. */
  joint(name, out = new THREE.Vector3()) { const t = B[name] * 3; return out.set(this.wt[t], this.wt[t + 1], this.wt[t + 2]).applyMatrix4(this.root.matrixWorld); }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); for (const m of this.mats) m.dispose(); }
}
export const clipLen = n => CLIPS?.[n]?.d || 1;
export const hasClip = n => !!CLIPS?.[n];
