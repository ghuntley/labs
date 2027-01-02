// Dune sand: parallax-mapped wind ripples that shadow themselves, ground churned by feet, prints left by walkers,
// long shadows cast by the dunes themselves and a tight pool of firelight.
import * as THREE from '../gfx/three.js';
import { adopt, SEAMS } from '../gfx/seams.js';
import { tex } from '../app/assets.js';
import { tier, SU } from '../fleet/surf.js';
import { heightGrid } from './terrain.js';

const NOISE = `
float gH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }
float gF(vec2 p){ return gN(p) * .5 + gN(p * 2.1 + 3.1) * .3 + gN(p * 4.3 + 7.7) * .2; }
`;

// A coarse height map of the land, for dune shadows and hollows.
function heightMap(height, cx, cz, size, n) {
  const H = new Float32Array(n * n), s = size / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = height(cx - size / 2 + (i + 0.5) * s, cz - size / 2 + (j + 0.5) * s);
  const at = (x, z) => {
    const u = Math.min(n - 1.001, Math.max(0, (x - cx + size / 2) / s - 0.5)), v = Math.min(n - 1.001, Math.max(0, (z - cz + size / 2) / s - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + n] * (1 - a) + H[k + n + 1] * a) * b;
  };
  return { H, n, s, at, cx, cz, size };
}

// Prints pressed into the sand around the camera, kept in a wrapping texture.
export class Prints {
  constructor(n = 512, size = 32) {
    this.n = n; this.size = size; this.data = new Uint8Array(n * n); this.cx = 0; this.cz = 0; this.dirty = false; this.last = new Map();
    const t = this.tex = new THREE.DataTexture(this.data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  // Follow the focus, wiping the strips that come into range.
  follow(x, z) {
    const n = this.n, k = n / this.size, X = Math.floor(x * k), Z = Math.floor(z * k), w = v => ((v % n) + n) % n;
    if (Math.abs(X - this.cx) >= n || Math.abs(Z - this.cz) >= n) { this.data.fill(0); this.dirty = true; }
    else {
      for (let i = Math.min(X, this.cx); i < Math.max(X, this.cx); i++) { const c = w(i + (X > this.cx ? n / 2 : -n / 2)); for (let j = 0; j < n; j++) this.data[j * n + c] = 0; this.dirty = true; }
      for (let j = Math.min(Z, this.cz); j < Math.max(Z, this.cz); j++) { const r = w(j + (Z > this.cz ? n / 2 : -n / 2)); this.data.fill(0, r * n, r * n + n); this.dirty = true; }
    }
    this.cx = X; this.cz = Z;
  }
  stamp(x, z, yaw, len = 0.17, wid = 0.09, k = 1) {
    const n = this.n, s = n / this.size, X = x * s, Z = z * s;
    if (Math.abs(X - this.cx) > n / 2 - 6 || Math.abs(Z - this.cz) > n / 2 - 6) return;
    const c = Math.cos(yaw), sn = Math.sin(yaw), R = Math.ceil(len * s) + 1;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const px = Math.floor(X) + i, pz = Math.floor(Z) + j, dx = (px + 0.5 - X) / s, dz = (pz + 0.5 - Z) / s;
      const u = (dx * sn + dz * c) / len, v = (dx * c - dz * sn) / wid, d = u * u + v * v; if (d >= 1) continue;
      const o = (((pz % n) + n) % n) * n + (((px % n) + n) % n), val = Math.min(255, (1 - d) * 400 * k);
      if (val > this.data[o]) this.data[o] = val;
    }
    this.dirty = true;
  }
  track(g) {
    for (const a of g.actors.values()) {
      if (!a.visible || a.feed || a.attach) continue;
      let l = this.last.get(a); if (!l) { this.last.set(a, { x: a.x, z: a.z, s: 1 }); continue; }
      const dx = a.x - l.x, dz = a.z - l.z, d = Math.hypot(dx, dz), stride = 0.62 * Math.min(1.3, Math.max(0.5, (a.h || 1.8) / 1.8));
      if (d < stride) continue;
      if (d < 3 && Math.abs(a.y - (g.set.terrain ? g.set.terrain(a.x, a.z) : a.y)) < 0.25) {
        const yaw = Math.atan2(dx, dz), o = 0.11 * l.s; this.stamp(a.x + Math.cos(yaw) * o, a.z - Math.sin(yaw) * o, yaw); l.s = -l.s;
      }
      l.x = a.x; l.z = a.z;
    }
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
  clear() { this.data.fill(0); this.last.clear(); this.tex.needsUpdate = true; }
  dispose() { this.tex.dispose(); }
}

const TIERS = [[0, 0], [6, 0], [10, 4], [14, 5]];

/**
 * o: { a, b, trod(x, z) 0..1, extra (GLSL editing col, rip, trod, bump), head, uniforms, key, ...heightGrid options }
 * Returns the mesh; mesh.userData.sand = { u, update(g, focus), clear(), dispose() }.
 */
export async function dunes(B, height, o = {}) {
  const T = tier(), [steps, shade] = T.maps ? TIERS[T.pom] || TIERS[0] : TIERS[0];
  const [tr, tt, tg] = T.maps ? await Promise.all(['r', 't', 'g'].map(k => tex(`sets/sand_${k}.webp`, { srgb: false }))) : [null, null, null];
  const { geo, at } = heightGrid(height, o);
  const P = geo.attributes.position.array, cnt = P.length / 3;
  // per vertex: x dune shadow, y openness of the hollow, z how trodden, w crest
  const A = new Float32Array(cnt * 4), near = heightMap(height, o.cx || 0, o.cz || 0, 420, T.detail ? 168 : 112), far = heightMap(height, o.cx || 0, o.cz || 0, 2400, 120);
  const H = (x, z) => (Math.abs(x - near.cx) < 200 && Math.abs(z - near.cz) < 200 ? near.at(x, z) : far.at(x, z));
  const D8 = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785)]);
  for (let i = 0; i < cnt; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], r = Math.hypot(x - near.cx, z - near.cz), s = r < 190 ? 6 : 40;
    let occ = 0, avg = 0;
    for (const [dx, dz] of D8) { const h1 = H(x + dx * s, z + dz * s) - y, h2 = H(x + dx * s * 3, z + dz * s * 3) - y; occ += Math.max(0, h1 / s, h2 / (s * 3)); avg += h1; }
    A[i * 4] = 1; A[i * 4 + 1] = Math.max(0.45, 1 - occ / 8 * 1.6); A[i * 4 + 2] = o.trod && r < 200 ? o.trod(x, z) : 0; A[i * 4 + 3] = Math.max(-1, Math.min(1, -avg / 8 / s * 5));
  }
  const attr = new THREE.BufferAttribute(A, 4); geo.setAttribute('aDune', attr);
  const sun = new THREE.Vector3();
  const relight = dir => {
    if (sun.distanceToSquared(dir) < 1e-4) return; sun.copy(dir);
    const l = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / l, dz = dir.z / l, rise = dir.y / l;
    for (let i = 0; i < cnt; i++) {
      const x = P[i * 3], y = P[i * 3 + 1] + 0.15, z = P[i * 3 + 2], r = Math.hypot(x - near.cx, z - near.cz); let v = 1, t = r < 190 ? 2.5 : 20;
      for (let k = 0; k < 14; k++, t *= 1.35) { const over = y + rise * t - H(x + dx * t, z + dz * t); v = Math.min(v, Math.max(0, Math.min(1, 0.5 + over / (t * 0.12)))); if (v <= 0) break; }
      A[i * 4] = v;
    }
    attr.needsUpdate = true;
  };
  if (B.R?.sunDir) relight(B.R.sunDir);

  const prints = T.detail ? new Prints() : null;
  const u = {
    ...SU, tRip: { value: tr }, tTrod: { value: tt }, tGrain: { value: tg }, tPrint: { value: prints?.tex || null },
    uCA: { value: new THREE.Color(o.a ?? 0xc8a888) }, uCB: { value: new THREE.Color(o.b ?? 0xb89878) },
    uTK: { value: new THREE.Vector4(o.tile ?? 2.8, o.tileB ?? 4.2, o.bump ?? 1, o.wind ?? 1) }, uFire: { value: new THREE.Vector4() }, uFireC: { value: new THREE.Color(1, 0.62, 0.36) },
    uSunW: { value: new THREE.Vector3(0, 1, 0) },
    // x direct gain, y ambient gain, z saturation of the sand, w share of the renderer's bake
    uMood: { value: new THREE.Vector4(1, 1, 1, 0) }, uHaze: { value: new THREE.Vector4(0, 0, 0, 0) }, uGrade: { value: new THREE.Vector3(1, 1, 1) }, uPrint: { value: new THREE.Vector4(0, 0, prints ? prints.size : 1, 0) },
    ...(o.uniforms || {}),
  };
  if (B.R?.sunDir) u.uSunW.value.copy(B.R.sunDir);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.userData.u = u; mat.userData.relief = steps > 0;
  const defs = `${T.maps ? '#define TMAPS' : ''}\n${T.detail ? '#define TFULL' : ''}\n${prints ? '#define TPRINT' : ''}\n#define TSTEPS ${steps}\n#define TSHADE ${shade}\n`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aDune; varying vec4 vDune; varying vec3 vTP, vTN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = (modelMatrix * vec4(position, 1.)).xyz; vTN = mat3(modelMatrix) * normal; vDune = aDune.y > 0. ? aDune : vec4(1., 1., 0., 0.);');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
${defs}uniform sampler2D tRip, tTrod, tGrain, tPrint; uniform vec3 uGrade, uCA, uCB, sSunV, sSunC, sBounce, uSunW, uFireC; uniform vec4 uTK, uFire, uMood, uHaze, uPrint; uniform float sTime;
varying vec3 vTP, vTN; varying vec4 vDune; ${NOISE} ${o.head || ''}
const mat2 WR = mat2(-.6, .8, -.8, -.6); // wind runs along v
float tMix = 0., tAmp = 1., tVar = 0.; vec2 tOff = vec2(0.);
#ifdef TMAPS
vec3 tQ(vec2 p, vec2 dx, vec2 dy){
  vec3 a = textureGrad(tTrod, p / uTK.y, dx / uTK.y, dy / uTK.y).rgb;
  #ifdef TFULL
  if (tVar > 0.) {
    // the same scan turned a quarter
    vec3 b = textureGrad(tTrod, p.yx / uTK.y + .5, dx.yx / uTK.y, dy.yx / uTK.y).rgb;
    a = mix(a, b.grb, tVar);
  }
  #endif
  return a;
}
float tH(vec2 p, vec2 dx, vec2 dy){
  float a = tMix < .98 ? mix(.5, textureGrad(tRip, WR * (p + tOff * step(.5, tVar)) / uTK.x, WR * dx / uTK.x, WR * dy / uTK.x).b, tAmp) : .5;
  return tMix > .02 ? mix(a, tQ(p, dx, dy).b, tMix) : a;
}
#endif`)
      .replace('#include <map_fragment>', `
vec3 tP = vTP, tNw = normalize(vTN); vec3 toC = cameraPosition - tP; float tD = max(length(toC), 1e-3); vec3 tV = toC / tD;
float near = 1. - smoothstep(20., 90., tD), mid = 1. - smoothstep(80., 500., tD);
float n1 = gF(tP.xz * .02), n2 = gF(tP.xz * .15 + 5.);
vec2 wd = vec2(.8, -.6);
vec3 col = mix(uCA, uCB, smoothstep(.35, .65, n1));
vec3 bump = vec3(0.); float tRough = .95, sparkle = 0., pomLit = 1., cav = 0.;
// ripples cover the gentle windward slopes; slip faces stay smooth
float lee = smoothstep(.05, .3, dot(tNw.xz, wd));
float rip = (1. - lee) * smoothstep(.8, .93, tNw.y) * mix(.45, 1., smoothstep(.3, .6, n2 + gN(tP.xz * .05) * .3 - .15)) * uTK.z;
float trod = clamp(vDune.z * (.7 + .7 * gN(tP.xz * .45)) - .08, 0., 1.);
${o.extra || ''}
col *= 1. + vDune.w * .05;
#ifdef TMAPS
{
  vec2 p = tP.xz + (vec2(n1, gN(tP.xz * .012 + 3.)) - .5) * 3.;
  vec2 dx = dFdx(p), dy = dFdy(p);
  // a second, shifted reading of each scan hides the repeat
  vec2 off = vec2(1.7, 2.9) * uTK.x * .37;
  tMix = trod; tAmp = rip; tVar = smoothstep(.4, .6, gN(tP.xz * .11 + 11.)); tOff = off;
  float D = mix(.025 * rip, .03, trod) * (1. - smoothstep(8., 22., tD));
  #if TSTEPS > 0
  float cs = dot(tNw, tV);
  if (D > .004 && cs > .03) {
    vec2 go = (-(tV - tNw * cs) / max(cs, .18) * D).xz;
    float st = mix(${steps}., 4., cs), dt = 1. / st, t = 0., gap = 1. - tH(p, dx, dy), prev = 0., before = gap;
    for (int i = 0; i < TSTEPS; i++) {
      if (gap <= 0. || float(i) >= st) break;
      prev = t; before = gap; t += dt; gap = (1. - tH(p + go * t, dx, dy)) - t;
    }
    t = mix(prev, t, clamp(before / max(before - gap, 1e-4), 0., 1.));
    p += go * t;
    #if TSHADE > 0
    float ls = dot(tNw, uSunW);
    if (ls > .03 && t > .05) {
      vec2 tl = ((uSunW - tNw * ls) / max(ls, .15) * D).xz;
      for (int i = 1; i <= TSHADE; i++) { float s = float(i) / float(TSHADE) * t; float over = t - s - (1. - tH(p + tl * s, dx, dy)); pomLit = min(pomLit, 1. - clamp(over * 5., 0., 1.)); }
      pomLit = mix(.4, 1., pomLit);
    }
    #endif
  }
  #endif
  vec2 rp = p + off * step(.5, tVar);
  vec3 R = textureGrad(tRip, WR * rp / uTK.x, WR * dx / uTK.x, WR * dy / uTK.x).rgb;
  #ifdef TFULL
  if (tVar > 0. && tVar < 1.) R = mix(textureGrad(tRip, WR * p / uTK.x, WR * dx / uTK.x, WR * dy / uTK.x).rgb, textureGrad(tRip, WR * (p + off) / uTK.x, WR * dx / uTK.x, WR * dy / uTK.x).rgb, tVar);
  #endif
  vec2 rn = (R.xy * 2. - 1.) * WR * rip * 1.15;
  float hh = mix(.5, R.b, rip), tn = (textureGrad(tGrain, WR * rp / uTK.x, WR * dx / uTK.x, WR * dy / uTK.x).g - .5) * rip;
  if (trod > .02) {
    vec3 Q = tQ(p, dx, dy);
    rn = mix(rn, (Q.xy * 2. - 1.) * .7, trod); hh = mix(hh, Q.b, trod);
    tn = mix(tn, textureGrad(tGrain, p / uTK.y, dx / uTK.y, dy / uTK.y).b - .5, trod);
  }
  bump.xz += rn * (.4 + .6 * near);
  cav = (.5 - hh) * near * .5;
  col *= 1. + ((hh - .5) * mix(.08, .07, trod) + tn * .25) * (.3 + .7 * near);
  #ifdef TFULL
  // a second, broader train of ripples carries the texture into the distance
  float k2 = rip * (1. - trod) * smoothstep(8., 40., tD) * mid;
  if (k2 > .01) {
    float s2 = uTK.x * 6.1; vec3 R2 = textureGrad(tRip, WR * p / s2 + .37, WR * dx / s2, WR * dy / s2).rgb;
    bump.xz += (R2.xy * 2. - 1.) * WR * .6 * k2; col *= 1. + (R2.b - .5) * .08 * k2;
  }
  #endif
  // grain
  float gk = 1. - smoothstep(3., 14., tD);
  if (gk > 0.) {
    float g1 = textureGrad(tGrain, tP.xz * .9, dx * .9, dy * .9).r - .5, g2 = textureGrad(tGrain, tP.xz * .9 + .31, dx * .9, dy * .9).r - .5;
    col *= 1. + g1 * .7 * gk; bump.xz += vec2(g1, g2) * .9 * gk;
  }
  bump.xz += (vec2(gN(tP.xz * .9), gN(tP.xz * .9 + 9.)) - .5) * .08 * mid;
}
#else
{
  float wph = dot(tP.xz, wd) * 14. + gN(tP.xz * .35) * 8.; float aa = 1. - smoothstep(.8, 2.5, fwidth(wph));
  bump.xz += wd * sin(wph) * .12 * rip * aa * (1. - trod);
}
#endif
#ifdef TPRINT
{
  vec2 q = tP.xz - uPrint.xy; float inb = 1. - smoothstep(uPrint.z * .38, uPrint.z * .46, max(abs(q.x), abs(q.y)));
  if (inb > 0.) {
    vec2 pu = tP.xz / uPrint.z; float e = 1.5 / 512.;
    float c = textureLod(tPrint, pu, 0.).r * inb;
    if (c > .01) {
      float cx = textureLod(tPrint, pu + vec2(e, 0.), 0.).r, cz = textureLod(tPrint, pu + vec2(0., e), 0.).r;
      bump.xz = mix(bump.xz, vec2(cx - c, cz - c) * 3., c * .85); col *= 1. - c * .2; cav += c * .4;
    }
  }
}
#endif
#ifdef TFULL
vec2 sc = floor(tP.xz * 160.); sparkle = step(.998, gH(sc)) * .6 * (1. - smoothstep(2., 10., tD)) * (.5 + .5 * sin(dot(cameraPosition, vec3(7., 5., 3.)) + gH(sc + 1.) * 50.));
float drift = gF(vec2(dot(tP.xz, wd) * .08 - sTime * .6, dot(tP.xz, vec2(-wd.y, wd.x)) * .5));
col = mix(col, uCA * 1.1, smoothstep(.55, .8, drift) * .18 * uTK.w * mid);
#endif
col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, uMood.z);
diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', 'vec3 tNb = normalize(tNw + bump); normal = normalize((viewMatrix * vec4(tNb, 0.)).xyz);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  float own = 1. - uMood.w;
  float gr = 1. - saturate(dot(tNw, tV));
  reflectedLight.directDiffuse *= (1. + gr * gr * gr * .3) * uMood.x;
  reflectedLight.directSpecular = reflectedLight.directSpecular * .3 * uMood.x + sSunC * sparkle * 1.2 * pomLit * step(.01, reflectedLight.directDiffuse.r);
  reflectedLight.indirectDiffuse *= mix(1., vDune.y, own) * (1. - cav * .35) * mix(uMood.y, 1., uMood.w);
  reflectedLight.indirectSpecular *= .4 * uMood.y;
  // light bounced between the faces of the dunes
  reflectedLight.indirectDiffuse += diffuseColor.rgb * sBounce * (.3 + (1. - tNw.y) * 2.) * own * uMood.y;
  reflectedLight.directDiffuse *= uGrade; reflectedLight.indirectDiffuse *= uGrade;
  if (uFire.w > 0.) {
    vec3 fd = uFire.xyz - tP; float dd = dot(fd, fd);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uFireC * uFire.w * (.25 + .75 * max(dot(tNb, fd / sqrt(dd)), 0.)) * 1.1 / (1. + dd * 1.6) * smoothstep(60., 8., dd);
  }
  // air between the ranges separates them
  float hz = uHaze.w * smoothstep(15., 260., tD);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, uHaze.rgb, hz); reflectedLight.directDiffuse *= 1. - hz;
}`);
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= pomLit * mix(.25, 1., vDune.x);'));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `wdunes${defs}${o.key || ''}`;
  adopt(mat, 'ground');
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.userData.own = mesh.userData.ownMat = true;
  B.root.add(mesh); B.surf = at; B.land = true;
  mesh.userData.sand = {
    u, prints,
    update(g) {
      const R = B.R || B.V?.R;
      if (R?.sunDir) { u.uSunW.value.copy(R.sunDir); relight(R.sunDir); }
      u.uMood.value.w = Math.min(1, Math.max(0, SEAMS.gi.k?.value || 0));
      if (prints && R) { let f = B.V?.focus || R.cam.position; const c = R.cam.position; if (Math.hypot(f.x - c.x, f.z - c.z) > 40) f = c; prints.follow(f.x, f.z); u.uPrint.value.set(f.x, f.z, prints.size, 1); prints.track(g); }
    },
    clear() { prints?.clear(); },
    dispose() { prints?.dispose(); },
  };
  return mesh;
}
