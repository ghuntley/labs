// Bodies for the crowd: what they carry, how they are drawn, and the audience in the stands.
import * as THREE from './three.js';
import { Crowd } from './crowd.js';
import { person, dropPerson, crowdFor, lightPerson } from './people.js';
import { loadBody, LIB } from './actors.js';
import { ENV } from './cast/shade.js';
import { PROBE_GLSL } from './world/probes.js';
import { U, LITE, NOISE } from './materials.js';
import { inTheWay } from './follow.js';
import { T, FEEL } from '../../core/tuning.js';
import { damp, rng, hashStr, sat, TAU, clamp } from '../../core/util.js';

const _v = new THREE.Vector3(), _s = new THREE.Sphere(new THREE.Vector3(), 1.4), _f = new THREE.Frustum(), _m = new THREE.Matrix4();

// ------------------------------------------------------------ small meshes
class Mesh {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; }
  // m: [roughness, metalness, glow, tag]
  v(x, y, z, nx, ny, nz, c, m) { const l = Math.hypot(nx, ny, nz) || 1; this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l); this.c ||= new THREE.Color(); this.c.set(c); this.C.push(this.c.r, this.c.g, this.c.b); this.M.push(m[0], m[1] || 0, m[2] || 0, m[3] || 0); return this.P.length / 3 - 1; }
  // A grid of points f(u,v) -> [x,y,z]; normals come from the surface.
  grid(nu, nv, f, c, m, flip = false) {
    const o = this.P.length / 3, e = 1e-3, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), p1 = f(u + e, v), p0 = f(u - e, v), q1 = f(u, Math.min(1, v + e)), q0 = f(u, Math.max(0, v - e));
      a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).cross(b.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2])); if (flip) a.negate();
      this.v(p[0], p[1], p[2], a.x, a.y, a.z, typeof c === 'function' ? c(u, v) : c, typeof m === 'function' ? m(u, v) : m);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = o + j * (nu + 1) + i; if (flip) this.I.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); else this.I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    return this;
  }
  // A rounded box (superellipsoid) centred at x,y,z with half sizes.
  blob(x, y, z, a, b, c, col, m, { e = 0.4, nu = 12, nv = 8, taper = 0 } = {}) {
    const pw = (t, k) => Math.sign(t) * Math.abs(t) ** k;
    return this.grid(nu, nv, (u, v) => { const th = u * TAU, ph = (v - 0.5) * Math.PI * 0.999, r = pw(Math.cos(ph), e), h = pw(Math.sin(ph), e), t = 1 - taper * h; return [x + a * r * pw(Math.cos(th), e) * t, y + b * h, z - c * r * pw(Math.sin(th), e) * t]; }, col, m);
  }
  // A tube along points, radius r or r(t).
  tube(pts, r, col, m, n = 6, cap = false) {
    const P = pts.map(p => new THREE.Vector3(...p)), o = this.P.length / 3, t = new THREE.Vector3(), s = new THREE.Vector3(0.3, 0.1, 1), q = new THREE.Vector3();
    P.forEach((p, i) => {
      t.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(); s.addScaledVector(t, -s.dot(t)).normalize(); q.crossVectors(t, s);
      const k = i / (P.length - 1), rr = typeof r === 'function' ? r(k) : r, mm = typeof m === 'function' ? m(k) : m, cc = typeof col === 'function' ? col(k) : col;
      for (let j = 0; j < n; j++) { const a = j / n * TAU, nx = s.x * Math.cos(a) + q.x * Math.sin(a), ny = s.y * Math.cos(a) + q.y * Math.sin(a), nz = s.z * Math.cos(a) + q.z * Math.sin(a); this.v(p.x + nx * rr, p.y + ny * rr, p.z + nz * rr, nx, ny, nz, cc, mm); }
      if (i) for (let j = 0; j < n; j++) { const a = o + (i - 1) * n + j, b = o + (i - 1) * n + (j + 1) % n; this.I.push(a, b, a + n, b, b + n, a + n); }
    });
    if (cap) { const last = P.at(-1), k = this.v(last.x + t.x * 0.01, last.y + t.y * 0.01, last.z + t.z * 0.01, t.x, t.y, t.z, typeof col === 'function' ? col(1) : col, typeof m === 'function' ? m(1) : m), b = o + (P.length - 1) * n; for (let j = 0; j < n; j++) this.I.push(b + j, b + (j + 1) % n, k); }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(), at = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    at('position', this.P, 3); at('normal', this.N, 3); at('color', this.C, 3); at('aM', this.M, 4); g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

// ------------------------------------------------------------ what people carry
const GVS = `attribute vec4 aM; attribute vec3 color; varying vec3 vW, vN, vC, vL; varying vec4 vM;
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix)*normal); vC = color; vM = aM; gl_Position = projectionMatrix*viewMatrix*w; }`;
const GFS = `#define PI 3.14159265
uniform vec3 uSH[4]; uniform vec3 uKD[4]; uniform vec3 uKC[4]; uniform vec3 uRimC; uniform vec4 uBK; uniform float uAlpha, uWetC; uniform vec3 uTint;
varying vec3 vW, vN, vC, vL; varying vec4 vM; ${NOISE}
#ifndef LITE
${PROBE_GLSL}
#endif
vec3 shAt(vec3 n){ return max(uSH[0]+uSH[1]*n.x+uSH[2]*n.y+uSH[3]*n.z, vec3(0.0)); }
void main(){
  if (uAlpha < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uAlpha) discard;
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition-vW);
  // tag 1 takes the owner's colour, tag 2 is thin cloth that lets light through
  vec3 alb = vC*(vM.w>0.5 ? uTint : vec3(1.0)); float thin = step(1.5, vM.w);
  float g = nz(vL.xy*9.0+vL.z*7.0); alb *= 0.85+0.3*g;
  float rough = clamp(vM.x*(1.0-0.4*uWetC)*(0.85+0.3*g), 0.08, 1.0), met = vM.y;
  vec3 E = shAt(N)+thin*shAt(-N)*0.6, S = vec3(0.0), f0 = mix(vec3(0.04), alb, met);
  float nv = max(dot(N,V),1e-3), a = rough*rough, a2 = a*a;
  for (int i=0;i<4;i++){ vec3 C = uKC[i]; if (C.r+C.g+C.b<=0.0) continue; vec3 L = uKD[i]; float nl = dot(N,L);
    E += C*(max(nl,0.0)+thin*max(-nl,0.0)*0.5); nl = max(nl,0.0);
    vec3 H = normalize(L+V); float nh = max(dot(N,H),0.0), d = nh*nh*(a2-1.0)+1.0;
    S += C*min(a2/(PI*d*d)*0.25, 6.0)*(f0+(1.0-f0)*pow(1.0-max(dot(V,H),0.0),5.0))*nl; }
  vec3 R = reflect(-V,N), env = shAt(R)/PI;
#ifndef LITE
  if (uProbeA.w>0.5) env = mix(probeAt(int(uBK.y), R, rough), env, rough*0.6);
#endif
  vec3 F = f0+(max(vec3(1.0-rough),f0)-f0)*pow(1.0-nv,5.0);
  vec3 col = alb*(1.0-met)*E/PI + S + env*F + uRimC*pow(1.0-nv,3.0)*(0.2+alb) + alb*vM.z;
#ifdef CLEAR
  // wet vinyl: mostly clear, catching the lights around it
  float fr = 0.05+0.95*pow(1.0-nv,4.0);
  vec3 drop = vec3(smoothstep(0.72,0.8,nz(vL.xz*40.0)));
  gl_FragColor = vec4((min(env,vec3(2.0))*fr*0.9+S*0.6+alb*E/PI*0.04+drop*E/PI*0.05)*uAlpha, clamp(0.1+fr*0.8,0.0,1.0)*uAlpha); return;
#endif
  gl_FragColor = vec4(min(col, vec3(30.0)), 1.0); }`;

function gearMat(f, tint, clear = false) {
  const u = f.u, m = new THREE.ShaderMaterial({ vertexShader: GVS, fragmentShader: GFS, side: THREE.DoubleSide, defines: { ...(LITE.on ? { LITE: 1 } : {}), ...(clear ? { CLEAR: 1 } : {}) },
    uniforms: { uSH: u.uSH, uKD: u.uKD, uKC: u.uKC, uRimC: u.uRimC, uBK: u.uBK, uAlpha: u.uAlpha, uTint: { value: new THREE.Color(tint) }, uNoise: U.uNoise, uTime: U.uTime, ...ENV } });
  if (clear) Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return m;
}

const GEOS = {};
const geo = (k, make) => GEOS[k] ||= make().geo();
const canopy = (deep) => (u, v) => {
  // eight gores, drawn in between the ribs
  const th = u * TAU, gore = Math.sin(((u * 8) % 1) * Math.PI), R = 0.56 * (1 - 0.07 * gore * v), t = 0.02 + v * 0.98;
  return [Math.cos(th) * R * t, 1.02 - deep * t * t - 0.025 * gore * t, -Math.sin(th) * R * t];
};
function frame(deep) {
  const M = new Mesh(), f = canopy(deep), st = [0.3, 1], dk = [0.5, 0];
  M.tube([[0, -0.02, 0], [0, 1.08, 0]], 0.007, '#8a8a90', st, 5);
  M.tube([[0, 0.08, 0], [0, -0.06, 0], [0, -0.1, 0.02], [0, -0.1, 0.06], [0, -0.06, 0.08]], 0.014, '#1c1a18', dk, 6);
  for (let i = 0; i < 8; i++) M.tube([0, 0.33, 0.66, 1].map(v => { const p = f(i / 8, v); return [p[0], p[1] - 0.008, p[2]]; }), 0.005, '#303034', dk, 3);
  return M;
}
const CARRY = {
  pack: () => new Mesh().blob(0, 0, -0.08, 0.15, 0.21, 0.085, '#ffffff', [0.8, 0, 0, 1], { e: 0.5, taper: 0.12 })
    .blob(0, -0.09, -0.17, 0.11, 0.09, 0.04, '#b0b0b0', [0.8, 0, 0, 1], { e: 0.5, nu: 10, nv: 6 })
    .tube([[-0.12, 0.12, -0.14], [0, 0.15, -0.165], [0.12, 0.12, -0.14]], 0.008, '#151515', [0.6], 4)
    .tube([[-0.04, 0.2, -0.05], [0, 0.25, -0.05], [0.04, 0.2, -0.05]], 0.01, '#151515', [0.7], 4),
  // hanging from the hand at the origin, long side along z
  tote: () => new Mesh().blob(0, -0.3, 0, 0.06, 0.16, 0.17, '#ffffff', [0.85, 0, 0, 1], { e: 0.35, taper: -0.08 })
    .blob(0, -0.3, 0, 0.064, 0.05, 0.08, '#2a2a2a', [0.8], { e: 0.3, nu: 8, nv: 4 })
    .tube([[0, -0.15, -0.08], [0, -0.03, -0.03], [0, 0, 0], [0, -0.03, 0.03], [0, -0.15, 0.08]], 0.008, '#3a3028', [0.7], 4),
  case: () => new Mesh().blob(0, -0.22, 0, 0.045, 0.15, 0.21, '#ffffff', [0.4, 0, 0, 1], { e: 0.2 })
    .blob(0, -0.1, 0.12, 0.05, 0.015, 0.02, '#b0a080', [0.3, 1], { nu: 6, nv: 4 }).blob(0, -0.1, -0.12, 0.05, 0.015, 0.02, '#b0a080', [0.3, 1], { nu: 6, nv: 4 })
    .tube([[0, -0.07, -0.06], [0, -0.01, -0.05], [0, 0, 0], [0, -0.01, 0.05], [0, -0.07, 0.06]], 0.012, '#151210', [0.5], 5),
};
const TINTS = { pack: ['#2a3038', '#4a2a24', '#2e3e30', '#5a5040', '#1c1c20', '#6a4a1a'], tote: ['#b8a888', '#8a2a2a', '#d8d4c8', '#2a4a6a', '#c8a040', '#3a3a3a'], case: ['#1c1612', '#3a2416', '#202226', '#5a3a22'] };
const BROLLIES = ['#15161a', '#15161a', '#1a2438', '#5a1418', '#1e3428', '#8a6a1a', '#3a3a40'];

// How far the back of a body reaches behind its chest.
function backOf(def) {
  if (def.back) return def.back;
  const P = def.g.attributes.position.array, y = def.J[LIB.B.chest * 3 + 1]; let z = 0;
  for (let i = 0; i < P.length; i += 9) if (Math.abs(P[i]) < 0.08 && Math.abs(P[i + 1] - y) < 0.1) z = Math.min(z, P[i + 2]);
  return def.back = { y, z: clamp(z, -0.25, -0.08) };
}

function equip(c, r) {
  const f = c.f; c.gear = [];
  const put = (g, tint, clear, parent = f.root) => { const m = new THREE.Mesh(g, gearMat(f, tint, clear)); m.castShadow = false; parent.add(m); c.gear.push(m); return m; };
  if (c.brolly) {
    const clear = r() < 0.4, deep = clear ? 0.36 : 0.24, o = c.umb = new THREE.Group(); f.root.add(o);
    put(geo('frame' + deep, () => frame(deep)), '#ffffff', false, o);
    put(geo('canopy' + deep, () => new Mesh().grid(32, 5, canopy(deep), '#ffffff', [clear ? 0.12 : 0.35, 0, 0, 2])), clear ? '#c8d0d8' : r.pick(BROLLIES), clear, o);
  }
  if (c.carry === 'pack') { const b = backOf(f.def), m = put(geo('pack', CARRY.pack), r.pick(TINTS.pack)); m.position.set(0, b.y - 0.04, b.z + 0.02); f.attach('chest', m); }
  else if (c.carry) { c.bag = put(geo(c.carry, CARRY[c.carry]), r.pick(TINTS[c.carry])); c.swing = 0; }
}

// ------------------------------------------------------------ the audience in the stands
// Real figures, posed once and kept as pictures that stand in the rows.
const POSES = [['seated', 1.0], ['seated2', 3.0], ['seatedThink', 2.0], ['seated3', 5.0], ['cheer', 1.2], ['cheer', 3.1], ['clap', 2.0], ['sayExcited', 2.5]];
const CW = 1.3, CH = 2.3; // metres each picture covers

async function pictures(R, bodies, px) {
  const cols = POSES.length, rows = bodies.length, w = px, h = Math.round(px * CH / CW);
  const rt = new THREE.WebGLRenderTarget(w * cols, h * rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-CW / 2, CW / 2, CH, 0, 0.1, 10); cam.position.set(0, 0, 5);
  const r = R.r, prev = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear;
  const figs = [];
  for (const [i, b] of bodies.entries()) figs.push(await person('crowd', { body: b, crowd: true, dye: i % 2 ? ['#6a2a2a', '#2a4a6a', '#5a5a3a'][i % 3] : null, dyeK: 0.6 }));
  r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.autoClear = false; rt.scissorTest = true;
  figs.forEach((f, j) => {
    sc.add(f.root);
    lightPerson(f, [2, 2, 2], { sh: [1.6, 1.6, 1.6, 0, 0, 0, 0.8, 0.8, 0.8, 0, 0, 0], keys: [{ dir: [0.3, 0.8, 0.52], col: [4, 4, 4] }], rim: [0, 0, 0] });
    POSES.forEach(([clip, t], i) => {
      f.init = false; f.update(0.016, { x: 0, y: 0, z: 0, yaw: ((i * 7 + j * 3) % 5 - 2) * 0.15, clip, clipT: t + j * 0.7, dist: 12 }); f.root.updateMatrixWorld(true);
      rt.viewport.set(i * w, j * h, w, h); rt.scissor.set(i * w, j * h, w, h); r.setRenderTarget(rt); r.render(sc, cam);
    });
    sc.remove(f.root);
  });
  rt.scissorTest = false; rt.viewport.set(0, 0, w * cols, h * rows); rt.scissor.set(0, 0, w * cols, h * rows);
  r.setRenderTarget(prev); r.setClearColor(cc, ca); r.autoClear = auto;
  for (const f of figs) dropPerson(f);
  return rt;
}

const AVS = `attribute vec4 aI; attribute vec4 aT; attribute vec3 aE; uniform float uTime, uHot; uniform vec2 uGrid;
varying vec3 vC; varying vec2 vUv; varying float vY;
void main(){
  float sd = aT.w, keen = fract(sd*7.31);
  float hot = clamp(uHot*(0.5+keen)-0.1, 0.0, 1.0), beat = sin(uTime*(6.0+keen*4.0)+sd*40.0);
  float up = step(fract(sd*3.7), hot*1.1-0.15+step(0.94,keen));
  float col = mix(floor(fract(sd*11.3)*4.0), 4.0+floor(fract(sd*5.9)*4.0), up);
  // turn partway from the way the seat faces toward the eye
  vec2 face = vec2(sin(aI.w), cos(aI.w)), to = normalize(cameraPosition.xz-aI.xz+1e-4);
  vec2 d = normalize(mix(face, to, 0.6)+1e-4), rt = vec2(d.y, -d.x);
  float sc = 0.93+0.14*fract(sd*5.3), y = position.y;
  float sway = (sin(uTime*0.9+sd*30.0)*0.025 + beat*0.03*hot)*y;
  vec2 q = vec2((position.x*${CW.toFixed(2)}+sway)*sc, y*${CH.toFixed(2)}*sc + abs(beat)*0.07*hot*up);
  vec3 w = aI.xyz+vec3(rt.x*q.x, q.y, rt.y*q.x);
  float u = position.x+0.5; if (fract(sd*17.0)>0.5) u = 1.0-u;
  vUv = (vec2(col, aT.x)+vec2(u,y))/uGrid; vY = y*${CH.toFixed(2)};
  vC = aE*aT.y*mix(vec3(1.0), 0.6+0.8*fract(sd*vec3(23.1,37.7,51.3)), 0.15);
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`;
const AFS = `uniform sampler2D tA; varying vec3 vC; varying vec2 vUv; varying float vY;
void main(){ vec4 t = texture2D(tA, vUv); if (t.a < 0.45) discard;
  vec3 c = t.rgb/max(t.a,0.5)*vC*mix(0.3,1.0,smoothstep(0.0,1.0,vY));
  gl_FragColor = vec4(c,1.0); }`;

// Seats along the strips where the set had painted spectators.
export function seats(strips, k, r) {
  const out = [];
  for (const s of strips) {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.round(len / (0.6 / Math.max(0.3, k))));
    for (let i = 0; i < n; i++) {
      if (r() < 0.1) continue;
      const t = (i + 0.5 + r.range(-0.2, 0.2)) / n, x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t, back = r.range(0.1, 0.25);
      out.push({ x: x - s.n[0] * back, y: s.y, z: z - s.n[1] * back, yaw: Math.atan2(s.n[0], s.n[1]), e: s.e });
    }
  }
  return out;
}
export async function audience(R, W, bodies, k) {
  const r = rng(11), S = seats(W.stands, k, r), B = bodies.slice(0, 6), rt = await pictures(R, B, R.q.lite ? 48 : R.q.detail < 2 ? 80 : 128);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const I = new Float32Array(S.length * 4), Tn = new Float32Array(S.length * 4), E = new Float32Array(S.length * 3), gain = (W.u.uBake?.value || 1) * 0.17;
  S.forEach((s, i) => { I.set([s.x, s.y, s.z, s.yaw], i * 4); Tn.set([r.int(0, B.length - 1), r.range(0.6, 1.25), 0, r()], i * 4); const l = (s.e[0] + s.e[1] + s.e[2]) / 3 || 1, k2 = clamp(l, 1.5, 8) ** 0.7 * 1.6 / l * gain; E.set(s.e.map(v => (l + (v - l) * 0.6) * k2), i * 3); });
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(Tn, 4)); g.setAttribute('aE', new THREE.InstancedBufferAttribute(E, 3));
  g.instanceCount = S.length;
  const mat = new THREE.ShaderMaterial({ vertexShader: AVS, fragmentShader: AFS, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uHot: { value: 0.2 }, tA: { value: rt.texture }, uGrid: { value: new THREE.Vector2(POSES.length, B.length) } } });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.userData.noRefl = true; m.userData.count = S.length; m.userData.rt = rt;
  return m;
}

// ------------------------------------------------------------ the crowd on screen
const GAITS = ['stroll', 'stroll2', 'brisk', 'swagger', 'walk', 'strut'];
const LOWER = [null, '#2a2c34', '#3a4050', '#4a4038', '#1c1c20', '#5a5650', '#2e3a4e'];

export class StreetLife {
  constructor(view, K) { this.v = view; this.K = K; this.list = []; this.sim = null; this.stands = null; this.others = []; this.ctx = { p: null, others: this.others, fight: false, excite: 0 }; this.s = {}; }

  async build(alive) {
    const K = this.K, q = this.v.R.q, W = K.W;
    if (W?.stands?.length) { this.stands = await audience(this.v.R, W, crowdFor(K.id), q.lite ? 0.4 : 0.6 + 0.4 * Math.min(1, q.crowd)); if (!alive()) { this.dispose(); return this; } K.group.add(this.stands); }
    const n = Crowd.size(K.id, K.v, K.crowd || 0, q.crowd); if (!n) return this;
    const m = W?.meta || {}, st = K.L.marks.start || [0, 0];
    const sim = this.sim = new Crowd({ id: K.id, v: K.v, L: K.L, n, fixed: m.crowdAt || [], more: m.crowdMore, panic: K.panic, umbrellas: K.umbrellas, focus: { x: st[0], z: st[1] } });
    let bodies = crowdFor(K.id); if (n < bodies.length || q.detail < 2) bodies = bodies.slice(0, Math.max(3, Math.min(n, q.detail < 2 ? 5 : 8)));
    await Promise.all([...new Set(bodies)].map(loadBody));
    const r = rng(hashStr(K.id) + 99), order = bodies.map(b => [r(), b]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const life = sim.life;
    for (const c of sim.list) {
      const again = c.i >= order.length, gait = c.lead ? c.lead.gaitName : life.brisk > 1 ? r.pick(['brisk', 'walk', 'stroll2', 'brisk']) : life.brisk < 1 ? r.pick(['stroll', 'stroll2', 'swagger', 'strut', 'walk']) : r.pick(GAITS);
      c.gaitName = gait;
      const f = await person('crowd', { body: order[c.i % order.length], crowd: true, brolly: c.brolly, walk: gait, dye: again || r() < 0.2 ? r.pick(life.dyes) : null, dye2: r.pick(LOWER) || undefined, dyeK: again ? 0.75 : 0.5, h: r.range(0.93, 1.06) });
      if (!alive()) { dropPerson(f); this.dispose(); return this; }
      c.f = f; c.gear = []; c.acc = 0; c.lit = -1; c.alpha = undefined;
      sim.setPace(c, f.pace);
      if (!q.lite || c.brolly) equip(c, r);
      K.group.add(f.root); this.list.push(c);
    }
    sim.settle();
    return this;
  }
  // A scene opens: bring the walkers to where the player is.
  enter(p) { if (this.sim && p) this.sim.gather(p.x, p.z, Math.cos(p.yaw) > 0.3 ? 1 : -1); for (const c of this.list) c.alpha = undefined; }
  roar() { this.sim?.roar(); this.burst = 6; }

  // Runs once the camera stands, so that nobody off screen is animated or drawn.
  update(dt) {
    const v = this.v, K = this.K, cam = v.R.cam, cp = cam.position, g = v.mode === 'play' ? v.g : null, p = g?.p || null, S = v.stage.s;
    this.burst = Math.max(0, (this.burst || 0) - dt);
    const excite = this.burst > 0 ? 1 : S.duel ? 0.35 + 0.3 * Math.max(0, Math.sin(v.t * 0.4)) : S.duelEnd ? 0.45 : 0.2;
    if (this.stands) { const u = this.stands.material.uniforms.uHot; u.value = damp(u.value, excite, excite > u.value ? 4 : 0.8, dt); }
    if (!this.sim) return;
    const O = this.others; O.length = 0;
    if (g) { O.push(p); for (const a of g.actors.values()) if (Math.abs(a.x - p.x) + Math.abs(a.z - p.z) < 30) O.push(a); }
    const ctx = this.ctx; ctx.p = p; ctx.fight = !!g && g.mode === 'play' && g.goal?.t === 'fight'; ctx.excite = excite;
    if (!p && K.L.street) { this.sim.focus = { x: cp.x, z: cp.z }; this.sim.ahead = -1; }
    this.sim.update(dt, ctx);
    cam.updateMatrixWorld(); _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const focus = v.R.focusAt || cp, follow = p && !v.talking && !v.camHook, wide = v.talking || v.mode === 'menu', s = this.s;
    const lodK = v.R.q.msaa ? 1.2 : 1.6;
    for (const c of this.list) {
      const f = c.f, d = Math.hypot(c.x - cp.x, c.z - cp.z), y = K.floorAt(c.x, c.z) + c.y;
      if (c.moved) { c.moved = false; c.lit = -1; c.alpha = c.fade; f.turn = 0; f.lastYaw = c.yaw; }
      _s.center.set(c.x, y + 1, c.z);
      const near = Math.hypot(c.x - focus.x, c.z - focus.z) < T.crowdShadowM;
      const seen = d < T.crowdFarM && (near || _f.intersectsSphere(_s));
      let want = c.fade;
      if (wide) want *= d > 2.5 ? 1 : 0;
      else if (follow && FEEL.followCam) want *= Math.min(sat((d - 0.6) / 0.8), inTheWay(cp.x, cp.z, p.x, p.z, c, c.brolly ? 0.6 : 0.4) ? 0.15 : 1);
      else if (!FEEL.followCam && d < 1.3) want = 0;
      want *= sat((T.crowdFarM - d) / 8);
      c.alpha = c.alpha === undefined || v.snap || (wide && want === 0) ? want : damp(c.alpha, want, 10, dt);
      f.root.visible = seen && c.alpha > 0.03;
      if (!f.root.visible) { c.acc = Math.min(0.5, c.acc + dt); continue; }
      f.u.uAlpha.value = c.alpha > 0.98 ? 1 : c.alpha;
      if (near) f.mesh.layers.enable(1); else f.mesh.layers.disable(1);
      f.root.userData.noRefl = d > T.crowdMirrorM;
      for (const m of c.gear) { m.visible = !!c.umb || d < 28; m.userData.noRefl = !c.umb; }
      c.acc += dt;
      const every = d > 30 ? 4 : d > 16 ? 2 : 1;
      if (every === 1 || (v.frame + c.i) % every === 0 || !f.init) {
        s.x = c.x; s.y = y; s.z = c.z; s.yaw = c.yaw; s.speed = c.speed; s.pose = c.pose; s.clip = c.speed > 0.3 ? null : c.clip; s.talk = c.talk; s.look = c.look; s.lookP = c.lookP; s.dist = d * lodK;
        f.update(c.acc, s); c.acc = 0;
        if (c.umb || c.bag) {
          f.root.updateMatrixWorld(true);
          if (c.umb) { f.root.worldToLocal(f.bone('handL').getWorldPosition(_v)); c.umb.position.set(_v.x - 0.03, _v.y - 0.03, _v.z + 0.06); c.umb.rotation.set(0.06, 0, 0.14); }
          if (c.bag) {
            f.root.worldToLocal(f.bone('handR').getWorldPosition(_v));
            c.swing = damp(c.swing, clamp(_v.z * 0.8, -0.25, 0.25), 6, dt || 0.016);
            c.bag.position.set(_v.x - 0.03, _v.y - 0.07, _v.z); c.bag.rotation.x = -c.swing;
          }
        }
      }
      if (c.lit < 0 || (c.walk && (c.lit -= dt) < 0)) { v.shade(c, f, c.x, y + 1.2, c.z); c.lit = d > 20 ? 0.6 : 0.25 + (c.i % 5) * 0.02; }
      if (d < 30) v.fx.shadow(c.x, K.floorAt(c.x, c.z) + 0.02, c.z, 0.5, 0.3 * c.alpha);
    }
  }
  dispose() {
    for (const c of this.list) { for (const m of c.gear || []) m.material.dispose(); dropPerson(c.f); }
    this.list.length = 0; this.sim = null;
    if (this.stands) { this.stands.removeFromParent(); this.stands.geometry.dispose(); this.stands.material.dispose(); this.stands.userData.rt.dispose(); this.stands = null; }
  }
}
