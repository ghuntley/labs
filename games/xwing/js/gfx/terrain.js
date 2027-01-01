// Coastal terrain built from the baked heightfield.
import * as THREE from './three.js';
import { COMMON, ENV, BRDF, SHADOW } from './glsl.js';

const VERT = /* glsl */`
varying vec3 vW;
void main(){ vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;

const FRAG = /* glsl */`
${COMMON}
${ENV}
${BRDF}
${SHADOW}
varying vec3 vW;
uniform sampler2D tA, tN, tM, tD, tNoise, tR, tRA; uniform float uSize; uniform vec3 uFires[9];
void main(){
  vec2 uv = vW.xz/uSize+.5;
  vec3 toC = cameraPosition-vW; float dist = length(toC); vec3 v = toC/dist;
  vec3 alb = texture2D(tA, uv).rgb;
  vec3 nm = texture2D(tN, uv).rgb; vec3 m = texture2D(tM, uv).rgb;
  vec3 n = vec3(nm.x*2.-1., 0., nm.y*2.-1.); n.y = sqrt(max(1.-dot(n.xz,n.xz), .02));
  vec3 ng = n;
  float forest = m.b;
  float cav = 1.;
#ifdef DETAIL
  float near = 1.-smoothstep(1000., 5000., dist);
  if (near > 0.) {
    // rock: triplanar; canopy: from above
    vec3 an = pow(abs(n), vec3(4.)); an /= an.x+an.y+an.z;
    vec3 rp = vW/260.;
    vec3 rx = texture2D(tR, rp.zy).rgb, ry = texture2D(tR, rp.xz).rgb, rz = texture2D(tR, rp.xy).rgb;
    vec3 ro = vec3(0., rx.y*2.-1., rx.x*2.-1.)*an.x + vec3(ry.x*2.-1., 0., ry.y*2.-1.)*an.y + vec3(rz.x*2.-1., rz.y*2.-1., 0.)*an.z;
    float rc = rx.z*an.x+ry.z*an.y+rz.z*an.z;
    float ra = texture2D(tRA, rp.xz).g*an.y + texture2D(tRA, an.x > an.z ? rp.zy : rp.xy).g*(1.-an.y);
    vec2 q = vW.xz/120.;
    float e = 2./512.;
    float c0 = texture2D(tD, q).r, c1 = texture2D(tD, q+vec2(e,0)).r, c2 = texture2D(tD, q+vec2(0,e)).r;
    vec3 co = -vec3(c1-c0, 0., c2-c0)*3.5;
    float k = near*.85;
    alb *= mix(1., mix(clamp(.3+6.2*ra,.4,1.8), .5+1.*c0, forest), k);
    cav = mix(1., mix(rc, .6+.4*c0, forest), k);
    n = normalize(n + mix(ro*1.3, co, forest)*k);
  }
#endif
  float big = texture2D(tNoise, vW.xz/2300.).r;
  alb *= 1.05+.6*big;
  float sh = m.g*shadowAt(vW, ng, false);
  float nl = max(dot(n, uSunDir), 0.);
  vec3 col = alb/PI*uSunCol*nl*sh*smoothstep(-.1,.2,dot(ng,uSunDir));
  col *= .6+.4*cav;
  col += alb*(shIrr(n)*uEnvGain*1.9+.03)*nm.z*cav;
  // wet sheen at the waterline
  float wet = 1.-smoothstep(0., 12., vW.y);
  vec3 H = normalize(uSunDir+v);
  col += uSunCol*pow(sat(dot(n,H)), 60.)*wet*.3*sh;
  for (int i=0;i<6;i++){
    if (i>=uPLn) break;
    vec3 L = uPL[i].xyz-vW; float d2=dot(L,L); float r=uPL[i].w; float att=sat(1.-d2/(r*r));
    col += alb/PI*uPC[i].rgb*att*att*max(dot(n,L*inversesqrt(d2+1e-4)),0.);
  }
  // smouldering ground
  for (int i=0;i<9;i++){
    vec2 d = vW.xz-uFires[i].xz; float r2 = dot(d,d);
    if (r2 < 14000.) {
      float f = exp(-r2/2500.);
      float e = texture2D(tNoise, vW.xz/70.+vec2(0.,uTime*.02)).b*texture2D(tNoise, vW.xz/190.).g;
      col += vec3(6.,1.6,.3)*f*smoothstep(.28,.55,e)*(.7+.3*sin(uTime*5.+e*30.));
      col += vec3(1.,.3,.05)*f*.08;
    }
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}`;

export function decodeHeights(bytes, n, hmax) {
  const h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const k = j * n + i; let d = bytes[k] | (bytes[n * n + k] << 8); if (d > 32767) d -= 65536;
      acc += d; h[k] = acc / 65535 * (hmax + 100) - 100;
    }
  }
  return h;
}

export class Terrain {
  constructor(R, A, C) {
    const n = this.n = 512, size = this.size = C.size;
    this.h = decodeHeights(A.coastH, n, C.hmax);
    const defines = {}; if (R.shadows) defines.SHADOWS = 1; if (R.q.detail) defines.DETAIL = 1;
    const fires = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...(C.fires[i] || [1e6, 0, 1e6])));
    this.mat = new THREE.ShaderMaterial({ defines, vertexShader: VERT, fragmentShader: FRAG, uniforms: {
      ...R.env, tA: { value: A.coastA }, tN: { value: A.coastN }, tM: { value: A.coastM }, tD: { value: A.ground }, tR: { value: A.rockN }, tRA: { value: A.rockA }, tNoise: { value: A.noise }, uSize: { value: size }, uFires: { value: fires } } });
    this.group = new THREE.Group(); this.chunks = [];
    const G = 8, cs = n / G;
    this.hiStep = [2, 2, 1, 1, 1][R.q.lod]; this.loStep = [4, 4, 2, 2, 2][R.q.lod];
    this.near = [0, 3000, 3000, 5000, 7000][R.q.lod];
    for (let cj = 0; cj < G; cj++) for (let ci = 0; ci < G; ci++) {
      let mx = -1e9;
      for (let j = 0; j <= cs; j += 2) for (let i = 0; i <= cs; i += 2) mx = Math.max(mx, this.at(ci * cs + i, cj * cs + j));
      if (mx < 0) continue;
      const lo = new THREE.Mesh(this.build(ci * cs, cj * cs, cs, this.loStep), this.mat);
      const hi = this.near ? new THREE.Mesh(this.build(ci * cs, cj * cs, cs, this.hiStep), this.mat) : null;
      for (const m of [lo, hi]) if (m) { m.matrixAutoUpdate = false; this.group.add(m); }
      this.chunks.push({ lo, hi, c: lo.geometry.boundingSphere.center });
    }
  }
  at(i, j) { const n = this.n; return this.h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]; }
  height(x, z) {
    const n = this.n, fx = (x / this.size + 0.5) * n - 0.5, fz = (z / this.size + 0.5) * n - 0.5;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return -50;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
  }
  build(i0, j0, cs, st) {
    const m = cs / st + 1, pos = [], idx = [], n = this.n, S = this.size;
    const P = (i, j, drop = 0) => { pos.push(((i0 + i) + 0.5) / n * S - S / 2, Math.max(this.at(i0 + i, j0 + j), -30) - drop, ((j0 + j) + 0.5) / n * S - S / 2); return pos.length / 3 - 1; };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) P(i * st, j * st);
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
      const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
      if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) < -2) continue;
      idx.push(a, c, b, b, c, d);
    }
    // skirts hide cracks between detail levels
    const edge = (list, flip) => {
      let prev = -1, prevT = -1;
      for (const [i, j] of list) {
        const t = j * m + i, s = P(i * st, j * st, 40);
        if (prev >= 0 && Math.max(pos[t * 3 + 1], pos[prevT * 3 + 1]) > -2) flip ? idx.push(prevT, prev, t, t, prev, s) : idx.push(prevT, t, prev, t, s, prev);
        prev = s; prevT = t;
      }
    };
    const r = [...Array(m).keys()];
    edge(r.map(i => [i, 0]), false); edge(r.map(i => [i, m - 1]), true); edge(r.map(j => [0, j]), true); edge(r.map(j => [m - 1, j]), false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  update(cam) {
    for (const c of this.chunks) {
      if (!c.hi) continue;
      const near = c.c.distanceTo(cam.position) < this.near; c.hi.visible = near; c.lo.visible = !near;
    }
  }
  dispose() { for (const c of this.chunks) { c.lo.geometry.dispose(); c.hi?.geometry.dispose(); } this.mat.dispose(); }
}
