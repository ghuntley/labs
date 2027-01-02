// Things that hang and move in the air of a set: plumes of steam and smoke, flames and embers,
// rain with its splashes, and dust. All of them take their light from the baked world.
import * as THREE from '../three.js';
import { U } from '../materials.js';
import { FLIP, FLIP_GLSL, loadFlip } from '../flip.js';
import { figureLight, makeLight } from './light.js';
import { rng } from '../../../core/util.js';

const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function quads(n, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, [a, s]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), s));
  g.instanceCount = n; return g;
}
function mesh(g, m, order = 12) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.userData.noRefl = true; return o; }
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };

// The usual level of light in a set, unmoved by a few hot spots.
export function airLevel(W) {
  if (W.airMid) return W.airMid;
  const V = W.vol, n = V.ind.n, a = [], st = Math.max(1, Math.floor(n / 400));
  for (let i = 0; i < n; i += st) a.push(0.2126 * (V.ind.sh[i * 12] + V.dir.sh[i * 12]) + 0.7152 * (V.ind.sh[i * 12 + 1] + V.dir.sh[i * 12 + 1]) + 0.0722 * (V.ind.sh[i * 12 + 2] + V.dir.sh[i * 12 + 2]));
  a.sort((x, y) => x - y);
  return W.airMid = Math.max(0.02, (a[a.length >> 1] || 0.5) * (W.u.uBake.value || 1)) / Math.PI;
}

// Light in the air at a point, in the units a white surface would show: ambient, and one key with its direction.
export function airLight(W, x, y, z) {
  const L = figureLight(W, x, y, z, makeLight()), k = 1 / Math.PI;
  const amb = [L.sh[0] * k, L.sh[1] * k, L.sh[2] * k];
  let key = [0, 0, 0], dir = [L.sh[4], L.sh[7], L.sh[10]];
  for (const q of L.keys) { for (let i = 0; i < 3; i++) { key[i] += q.col[i] * k * 0.5; dir[i] += q.dir[i] * lum(q.col) * k; } }
  const sun = W.L.sun;
  if (sun && L.sun > 0.05) for (let i = 0; i < 3; i++) { key[i] += sun.c[i] * k * L.sun * 0.5; dir[i] += sun.d[i] * lum(sun.c) * k * L.sun * 2; }
  // steam should read even in a dark corner, and never burn out beside a lamp
  const avg = airLevel(W), floor = avg * 0.6, top = Math.min(1.0, avg * 1.6 + (sun ? lum(sun.c) * k * 0.25 : 0)), tot = lum(amb) + lum(key) * 0.5;
  const g = tot < floor ? floor / Math.max(tot, 1e-3) : tot > top ? (top + (tot - top) * 0.15) / tot : 1;
  const fix = c => { if (tot < 1e-3) return [floor, floor, floor]; const l = lum(c); return c.map(v => (l + (v - l) * 0.6) * Math.min(g, 6)); };
  const d = new THREE.Vector3(dir[0], dir[1] + 0.05, dir[2]).normalize();
  return { amb: fix(amb), key: fix(key), dir: [d.x, d.y, d.z] };
}

// How each place's vents behave. rise and size in metres, life in seconds.
const PLUMES = {
  default: { n: 22, life: 5, rise: 2.6, s0: 0.2, s1: 1.2, a: 0.13, wind: [0.25, 0.1], tint: [1, 1, 1] },
  alley: { n: 26, life: 5.5, rise: 3.2, s0: 0.22, s1: 1.5, a: 0.1, wind: [-0.3, 0.9], spread: 0.2 },
  ninsei: { n: 16, life: 4.5, rise: 1.8, s0: 0.2, s1: 1.0, a: 0.16, wind: [0, 0.3], out: 2.2 },
  lobby: { n: 24, life: 7, rise: 2.0, s0: 0.8, s1: 3.2, a: 0.16, wind: [0.8, 0.4], spread: 2.5, tint: [0.9, 0.9, 0.95] },
  hangar: { n: 18, life: 6, rise: 4, s0: 0.5, s1: 2.2, a: 0.12 },
  dome: { n: 14, life: 6, rise: 4, s0: 0.6, s1: 2.4, a: 0.1 },
  beach: { n: 18, life: 9, rise: 9, s0: 0.5, s1: 3.5, a: 0.2, wind: [-2.5, 1.5], tint: [0.55, 0.55, 0.58] },
  pool: { n: 20, life: 8, rise: 3, s0: 1.5, s1: 5, a: 0.1, spread: 6, wind: [0, 1.5] },
  jarre: { n: 10, life: 3.5, rise: 1.0, s0: 0.08, s1: 0.4, a: 0.12, wind: [0.05, 0.1] },
  zion: { n: 12, life: 4.5, rise: 2.4, s0: 0.25, s1: 1.1, a: 0.12 },
  freeside: { n: 14, life: 6, rise: 1.5, s0: 0.6, s1: 2, a: 0.1, spread: 2 },
  fire: { n: 12, life: 4, rise: 2.4, s0: 0.15, s1: 0.8, a: 0.07, tint: [0.4, 0.4, 0.42], wind: [0.3, 0.1] },
};

// list: [{ p:[x,y,z], ...plume }]
export function plumes(W, list, q) {
  const r = rng(77), E = [], S = [], M = [], A = [], K = [], D = [], G = []; let n = 0;
  for (const o of list) {
    const c = { ...PLUMES.default, spread: 0.15, out: 0, ...o }, cnt = Math.max(5, Math.round(c.n * Math.max(0.4, q.parts)));
    const [x, y, z] = c.p, ceil = W.meta.h || 0, rise = ceil ? Math.max(0.4, Math.min(c.rise, ceil - y - c.s1 * 0.4)) : c.rise;
    const wx = c.wind[0] - Math.sign(x) * c.out, wz = c.wind[1];
    const L = airLight(W, x + wx * 0.5, y + rise * 0.5, z + wz * 0.5), floor = c.floor ?? 0;
    for (let i = 0; i < cnt; i++, n++) {
      E.push(x + r.range(-1, 1) * c.spread, y, z + r.range(-1, 1) * c.spread, (i + r() * 0.6) / cnt);
      S.push(c.s0, c.s1 * r.range(0.8, 1.2), c.life * r.range(0.85, 1.15), c.a * Math.min(1.6, c.n / cnt) ** 0.5);
      M.push(wx * r.range(0.7, 1.3), rise * r.range(0.85, 1.15), wz * r.range(0.7, 1.3), r());
      A.push(...c.tint.map((t, j) => t * L.amb[j])); K.push(...c.tint.map((t, j) => t * L.key[j])); D.push(...L.dir); G.push(floor);
    }
  }
  const g = quads(n, { aE: [E, 4], aS: [S, 4], aM: [M, 4], aA: [A, 3], aK: [K, 3], aD: [D, 3], aG: [G, 1] });
  const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uTime: U.uTime, tSmoke: FLIP.tSmoke, tSmoke2: FLIP.tSmoke2, tFire: FLIP.tFire, uFog: W.u.uFog },
    vertexShader: `attribute vec4 aE, aS, aM; attribute vec3 aA, aK, aD; attribute float aG; uniform float uTime; uniform vec4 uFog;
      varying vec2 vUv; varying vec3 vA, vK, vL; varying vec4 vF;
      void main(){
        float t = fract(uTime/aS.z+aE.w), sd = aM.w*40.0;
        float e = 1.0-(1.0-t)*(1.0-t);
        vec3 p = aE.xyz+vec3(aM.x*t*t*1.5+aM.x*t*0.5, aM.y*(0.6*e+0.4*t), aM.z*t*t*1.5+aM.z*t*0.5);
        p += vec3(sin(uTime*0.7+sd), sin(uTime*0.5+sd*1.3)*0.4, cos(uTime*0.6+sd*0.7))*aS.y*0.4*t;
        float s = mix(aS.x, aS.y, sqrt(t));
        float an = aM.w*6.283+(fract(aM.w*7.0)-0.5)*t*2.0, ca = cos(an), sa = sin(an); mat2 R = mat2(ca,sa,-sa,ca);
        vec4 mv = viewMatrix*vec4(p,1.0); float d = -mv.z;
        vec2 o = R*position.xy*s; o.y *= 1.25; mv.xy += o;
        // nudge toward the eye so that walls behind cut less of the puff
        mv.xyz *= max(0.3, 1.0-s*0.5/max(d,0.5));
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float h = p.y+dot(vec3(o,0.0),up)-aG;
        vUv = position.xy*0.5+0.5;
        vec3 L = (viewMatrix*vec4(aD,0.0)).xyz; vL = vec3(L.xy*R, L.z);
        float born = uTime-t*aS.z, gust = 0.55+0.45*sin(born*1.3+aE.x*3.0+aE.z)*sin(born*0.47+aE.z*2.0);
        float fade = gust*1.5*smoothstep(0.0,0.15,t)*(1.0-smoothstep(0.25,1.0,t))*smoothstep(0.4,1.8,d)*(1.0-smoothstep(45.0,70.0,d));
        float fg = uFog.w>0.0 ? exp(-uFog.w*max(d,0.0)) : 1.0;
        vA = aA; vK = aK; vF = vec4(8.0+t*54.0, aS.w*fade*fg, h/max(s*0.8,0.2), 0.0);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `${FLIP_GLSL} varying vec2 vUv; varying vec3 vA, vK, vL; varying vec4 vF;
      void main(){ if (vF.y<0.003) discard;
        vec2 s = smokeAt(vUv, vF.x, normalize(vL));
        float a = clamp(s.x*s.x*1.3*vF.y*clamp(vF.z,0.0,1.0), 0.0, 1.0);
        vec3 c = vA*(0.8+0.4*(1.0-s.x)) + vK*(0.2+s.y)*0.9;
        gl_FragColor = vec4(c*a, a); }` });
  return mesh(g, m, 11);
}

// Flames on upright cards that turn to face the eye, with embers rising off them.
export function flames(list, q) {
  const r = rng(5), P = [], S = []; let n = 0;
  for (const [x, y, z, k = 1] of list) {
    const layers = q.detail ? 3 : 1;
    for (let i = 0; i < layers; i++, n++) {
      const o = layers > 1 ? (i - 1) * 0.12 * k : 0, sc = (i === 1 || layers === 1 ? 1.15 : 0.8) * k;
      P.push(x + o, y - 0.06 * k, z + (i - 1) * 0.05 * k, sc); S.push(r() * 64, r.range(26, 34), i % 2, layers > 1 ? 0.62 : 1);
    }
  }
  const g = quads(n, { aP: [P, 4], aS: [S, 4] });
  const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uTime: U.uTime, tSmoke: FLIP.tSmoke, tSmoke2: FLIP.tSmoke2, tFire: FLIP.tFire },
    vertexShader: `attribute vec4 aP, aS; uniform float uTime; varying vec2 vUv; varying vec3 vS;
      void main(){ vec3 to = cameraPosition-aP.xyz; vec3 rt = normalize(vec3(to.z,0.0,-to.x)+1e-5);
        vUv = position.xy*0.5+0.5; vS = vec3(mod(uTime*aS.y+aS.x,64.0), aS.z, aS.w);
        vec3 w = aP.xyz+rt*position.x*0.45*aP.w+vec3(0.0,(vUv.y-0.1)*1.2*aP.w,0.0);
        gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`,
    fragmentShader: `${FLIP_GLSL} varying vec2 vUv; varying vec3 vS;
      void main(){ vec3 f = fireAt(vUv, vS.x); float h = vS.y>0.5 ? f.b : f.r;
        vec3 c = heat(h)*4.5*vS.z;
        gl_FragColor = vec4(c, clamp(h*1.5,0.0,1.0)*0.35*vS.z); }` });
  const grp = new THREE.Group(); grp.add(mesh(g, m, 12));
  if (q.detail) {
    const E = [], R = []; let ne = 0;
    for (const [x, y, z, k = 1] of list) for (let i = 0; i < Math.round(10 * q.parts); i++, ne++) { E.push(x + r.range(-0.15, 0.15) * k, y + 0.15 * k, z + r.range(-0.1, 0.1) * k, k); R.push(r(), r(), r(), r()); }
    const em = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime },
      vertexShader: `attribute vec4 aE, aR; uniform float uTime; varying vec3 vQ;
        void main(){ float life = 1.2+aR.y*1.6, t = fract(uTime/life+aR.x), ph = aR.z*30.0;
          vec3 p = aE.xyz+vec3(sin(t*5.0+ph)*0.15*t*aE.w+(aR.w-0.5)*0.3*t*aE.w, t*(0.6+0.6*aR.w)*aE.w, cos(t*4.0+ph)*0.12*t*aE.w);
          vec4 mv = viewMatrix*vec4(p,1.0); float s = max(0.008, -mv.z*0.0012);
          mv.xy += position.xy*vec2(s, s*2.2);
          vQ = vec3(position.xy, (1.0-t)*(0.6+0.4*sin(uTime*20.0+ph))*min(1.0,0.012/s));
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vQ; void main(){ float a = max(1.0-length(vQ.xy),0.0); gl_FragColor = vec4(vec3(6.0,1.8,0.3)*a*vQ.z,1.0); }` });
    grp.add(mesh(quads(ne, { aE: [E, 4], aR: [R, 4] }), em, 13));
  }
  return grp;
}

// The baked light of the set as a texture the weather can read.
function lightUniforms(W) {
  const V = W.vol, sun = W.L.sun;
  W.airTex ||= V.texture(1);
  return { tAir: { value: W.airTex }, uLo: { value: new THREE.Vector3(...V.lo) }, uHi: { value: new THREE.Vector3(...V.hi) },
    uSunC: { value: new THREE.Vector3(...(sun ? sun.c : [0, 0, 0])).multiplyScalar(1 / Math.PI) }, uSunD: { value: new THREE.Vector3(...(sun ? sun.d : [0, 1, 0])) }, uAvg: { value: airLevel(W) } };
}
const AIR = `precision highp sampler3D; uniform sampler3D tAir; uniform vec3 uLo, uHi, uSunC, uSunD; uniform float uAvg;
vec4 air(vec3 p){ return texture(tAir, clamp((p-uLo)/(uHi-uLo), 0.0, 1.0)); }`;

// Rain, snow or dust around the camera.
export function fall(W, kind, n, color, box, q) {
  const rain = kind === 'rain', r = rng(9), S = [];
  if (kind === 'motes') { n = Math.round(n * 1.6); box = Math.min(box, 10); }
  for (let i = 0; i < n * 4; i++) S.push(r());
  const cfg = { rain: [0.005, 0.3, -11, 1], snow: [0.025, 0, -1.2, 1], motes: [0.007, 0, 0.03, 1], embers: [0.015, 0.04, 1.2, 3], ash: [0.015, 0, -0.5, 0.6] }[kind] || [0.015, 0, 0, 0.6];
  const tint = new THREE.Color(color || '#ffffff'); const mx = Math.max(tint.r, tint.g, tint.b, 1e-3); tint.multiplyScalar(1 / mx);
  const ground = W.look.refl ?? W.look.ground ?? 0;
  const uni = { uTime: U.uTime, uC: { value: tint }, uK: { value: new THREE.Vector4(cfg[0], cfg[1], cfg[2], box) }, uG: { value: new THREE.Vector2(ground, cfg[3]) }, ...lightUniforms(W) };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uni, defines: rain ? { RAIN: 1 } : {},
    vertexShader: `${AIR} attribute vec4 aS; uniform float uTime; uniform vec4 uK; uniform vec2 uG; uniform vec3 uC; varying vec3 vC; varying vec2 vQ;
      void main(){ float B = uK.w; vec3 p = aS.xyz*B; float sp = 0.75+0.5*aS.w; p.y += uTime*uK.z*sp; vQ = position.xy;
      #ifdef RAIN
        vec3 vel = normalize(vec3(0.08,-1.0,0.03)); p.xz += vec2(0.08,0.03)*uTime*-uK.z*sp;
        p = mod(p-cameraPosition+B*0.5, B)-B*0.5+cameraPosition;
        vec4 mv = viewMatrix*vec4(p,1.0); float d = max(-mv.z,0.05);
        vec3 ax = (viewMatrix*vec4(vel,0.0)).xyz; vec2 dir = normalize(ax.xy+1e-5), sd = vec2(-dir.y,dir.x);
        float w = max(uK.x, d*0.0016), len = uK.y*(0.6+0.8*aS.w);
        mv.xy += dir*position.y*len+sd*position.x*w;
        float a = (1.0-smoothstep(B*0.3,B*0.5,d))*smoothstep(1.0,4.0,d)*step(uG.x,p.y)*pow(uK.x/w,0.7);
        vec3 L = air(p).rgb;
        // drops show where light passes through them
        vC = (min(L,vec3(uAvg*10.0))*1.5+uC*uAvg*0.6)*a*(0.4+aS.x*0.8)*uG.y*0.8;
      #else
        p += vec3(sin(uTime*0.31+aS.y*40.0), sin(uTime*0.23+aS.w*30.0)*0.6, cos(uTime*0.27+aS.z*40.0))*0.5;
        p = mod(p-cameraPosition+B*0.5, B)-B*0.5+cameraPosition;
        vec4 mv = viewMatrix*vec4(p,1.0); float d = max(-mv.z,0.05);
        // out of focus near the lens
        float s0 = uK.x*(0.5+aS.w), s = max(s0, d*0.0015)+max(0.0,1.2-d)*0.006;
        mv.xy += position.xy*s;
        float a = (1.0-smoothstep(B*0.3,B*0.5,d))*smoothstep(0.5,1.5,d)*min(1.0,(s0*s0)/(s*s)*2.5);
        vec4 L = air(p); vec3 V = normalize(p-cameraPosition);
        float tw = 0.65+0.35*sin(uTime*(1.0+aS.w*2.0)+aS.x*50.0);
        float fwd = 0.6+3.0*pow(max(dot(V,uSunD),0.0),3.0);
        vC = (max(min(L.rgb,vec3(uAvg*6.0))-uAvg*0.6,0.0)*2.5+uAvg*0.5+uSunC*L.a*fwd*0.6)*uC*a*tw*uG.y;
      #endif
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying vec2 vQ; void main(){
      #ifdef RAIN
      float a = (1.0-abs(vQ.x))*(1.0-vQ.y*vQ.y)*(0.6+0.4*vQ.y); a *= a*1.5;
      #else
      float a = max(1.0-dot(vQ,vQ),0.0); a *= a;
      #endif
      gl_FragColor = vec4(vC*a,1.0); }` });
  const grp = new THREE.Group(); grp.add(mesh(quads(n, { aS: [S, 4] }), m, 15));
  if (rain && q.detail) {
    const ns = Math.round(n * 0.12), T = []; for (let i = 0; i < ns * 4; i++) T.push(r());
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uni,
      vertexShader: `${AIR} attribute vec4 aS; uniform float uTime; uniform vec4 uK; uniform vec2 uG; uniform vec3 uC; varying vec3 vC; varying vec3 vQ;
        float h(float x){ return fract(sin(x*12.9898)*43758.5453); }
        void main(){ float B = 14.0, ph = uTime*(2.2+aS.w)+aS.z*10.0, cyc = floor(ph), t = fract(ph)*2.5;
          vec2 o = vec2(h(cyc+aS.x*91.0), h(cyc*1.7+aS.y*57.0))*B;
          vec2 xz = mod(o-cameraPosition.xz+B*0.5, B)-B*0.5+cameraPosition.xz;
          vec3 p = vec3(xz.x, uG.x, xz.y);
          vec4 mv = viewMatrix*vec4(p,1.0); float d = max(-mv.z,0.05), s = 0.05+0.05*aS.w;
          mv.xy += vec2(position.x, position.y+1.0)*s*vec2(1.0,0.6);
          vec3 L = air(p+vec3(0.0,0.5,0.0)).rgb;
          vC = (min(L,vec3(uAvg*10.0))*1.6+uC*uAvg*0.5)*(1.0-smoothstep(4.0,7.0,d))*step(t,1.0);
          vQ = vec3(position.x, position.y*0.5+0.5, t);
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying vec3 vQ; void main(){ float t = vQ.z; vec2 q = vQ.xy;
        // a little crown of droplets thrown up and falling back
        float a = 0.0;
        for (int i=0;i<5;i++){ float k = float(i)/4.0*2.0-1.0; vec2 c = vec2(k*0.8*t, (1.0-abs(k)*0.5)*3.2*t*(1.0-t)); a += max(1.0-length((q-c)*vec2(9.0,7.0)),0.0); }
        a += max(1.0-length(q*vec2(1.5,5.0)),0.0)*0.5;
        gl_FragColor = vec4(vC*a*(1.0-t),1.0); }` });
    grp.add(mesh(quads(ns, { aS: [T, 4] }), sm, 15));
  }
  return grp;
}

export async function air(K) {
  const W = K.W, q = K.q;
  if (!K.steam.length && !K.fires.length) return;
  await loadFlip(q.lite ? 512 : 1024);
  const add = o => { K.group.add(o); K.own.push(o); return o; };
  const style = PLUMES[K.id] || {};
  const list = K.steam.map(p => ({ ...style, ...(W.look.steam || {}), p, floor: K.floorAt(p[0], p[2]) }));
  if (K.fires.length) {
    add(flames(K.fires, q));
    if (q.detail && (!W.meta.h || W.meta.h > 6)) for (const [x, y, z, k = 1] of K.fires) if (k >= 0.6) list.push({ ...PLUMES.fire, p: [x, y + 0.7 * k, z], floor: y });
  }
  if (list.length) add(plumes(W, list, q));
}
