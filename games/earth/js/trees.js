// Instanced trees near the ground. They grow in with distance, never pop.
import { ATMO_COMMON, ATMO_LUT } from './atmo.js';
import { DEPTH_VS, DEPTH_FS, COMMON, SHADOW } from './shaders.js';
import { TREE_STRIDE } from './field.js';
import { program } from './gl.js';

function treeMesh(fine) {
  // unit tree: y up 0..1. Broadleaf and conifer shapes share one topology.
  const v = [];
  const K = fine ? 9 : 6;
  const push = (broad, cone, n, part) => v.push(...broad, ...cone, ...n, part);
  const jit = (i, k) => { const h = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return h - Math.floor(h); };
  const ringPts = (r, y, k, i, amp) => {
    const a = (k / K) * Math.PI * 2 + i * 0.45, j = 1 + (jit(i, k) - 0.5) * amp;
    return [Math.cos(a) * r * j, y + (r > 0 ? (jit(k, i + 9) - 0.5) * amp * 0.25 : 0), Math.sin(a) * r * j];
  };
  const nrm = (p, c) => { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...d) || 1; return d.map((x) => x / l); };
  // crown profiles [r, y] from bottom to top
  const B = fine ? [[0, 0.3], [0.24, 0.36], [0.35, 0.48], [0.37, 0.62], [0.31, 0.76], [0.18, 0.88], [0, 0.93]] : [[0, 0.3], [0.32, 0.42], [0.37, 0.62], [0.25, 0.82], [0, 0.92]];
  const C = fine ? [[0, 0.16], [0.3, 0.2], [0.17, 0.4], [0.23, 0.42], [0.1, 0.66], [0.14, 0.68], [0, 1.0]] : [[0, 0.16], [0.3, 0.2], [0.22, 0.45], [0.13, 0.72], [0, 0.98]];
  for (let i = 0; i < B.length - 1; i++) for (let k = 0; k < K; k++) {
    const q = [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]];
    for (const [a, b] of q) {
      const pb = ringPts(B[a][0], B[a][1], b % K, a, fine ? 0.45 : 0.2), pc = ringPts(C[a][0], C[a][1], b % K, a, fine ? 0.3 : 0.1);
      push(pb, pc, nrm(pb, [0, 0.55, 0]), 1);
    }
  }
  for (let k = 0; k < 4; k++) {
    const P = (r, y, j) => { const a = (j / 4) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (const [r, y, j] of [[0.035, -0.05, k], [0.035, -0.05, k + 1], [0.02, 0.45, k + 1], [0.035, -0.05, k], [0.02, 0.45, k + 1], [0.02, 0.45, k]]) {
      const p = P(r, y, j); push(p, p, nrm([p[0], 0, p[2]], [0, 0, 0]), 0);
    }
  }
  return new Float32Array(v);
}

const VS_COMMON = `
layout(location=0) in vec3 aB; layout(location=1) in vec3 aC; layout(location=2) in vec3 aN; layout(location=3) in float aPart;
layout(location=4) in vec4 iPos; layout(location=5) in vec4 iCol;
uniform vec3 uOffset, uUp, uT1; uniform float uReach, uGrow, uCone;
// Identity comes from per-tree values, which every level shares.
float h1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 treeLocal;
vec3 treePos(out vec3 n, out float rnd, out float y){
  vec3 base = uOffset + iPos.xyz;
  float d = length(base);
  float reach = iCol.w * uReach;
  float g = (1.0 - smoothstep(reach*0.7, reach, d)) * uGrow;
  // make way for the camera instead of swallowing it
  g *= smoothstep(iPos.w*0.9, iPos.w*2.2, length(base + uUp*iPos.w*0.6));
  rnd = h1(floor(vec2(iPos.w, iCol.w) * 8.0));
  float cone = step(rnd, uCone);
  vec3 p = mix(aB, aC, cone);
  float a = rnd*6.2831, c = cos(a), s = sin(a);
  float wide = 0.8 + 0.5*fract(rnd*7.31);
  p.xz = mat2(c,-s,s,c) * p.xz * wide;
  vec3 nn = aN; nn.xz = mat2(c,-s,s,c)*nn.xz;
  vec3 T2 = cross(uUp, uT1);
  n = uT1*nn.x + uUp*nn.y + T2*nn.z;
  y = p.y; treeLocal = p + rnd*7.0;
  return base + (uT1*p.x + uUp*p.y + T2*p.z) * iPos.w * g;
}`;
const VS = DEPTH_VS + VS_COMMON + `
uniform mat4 uVP; out vec3 vRel; out vec3 vN; out vec4 vCol; out float vY; out vec3 vL;
void main(){ float r; vec3 p = treePos(vN, r, vY); vRel = p; vL = treeLocal; vCol = vec4(pow(iCol.rgb, vec3(2.2)), aPart > 0.5 ? 0.75+0.5*fract(r*13.7) : -1.0); gl_Position = fixDepth(uVP*vec4(p,1.0)); }`;
const FS = ATMO_COMMON + ATMO_LUT + DEPTH_FS + COMMON + SHADOW + `
in vec3 vRel; in vec3 vN; in vec4 vCol; in float vY; in vec3 vL; uniform vec3 uUp; uniform sampler3D uNoise3; out vec4 o;
void main(){
  WRITE_DEPTH
  vec3 pa = toAtm(vRel); float r = max(length(pa), RG+0.05);
  float mu = dot(uUp, uSun);
  vec3 N = normalize(vN);
  float leaf = 0.5;
#ifdef LEAF
  if (vCol.a >= 0.0){
    float dl = length(vRel), lod = log2(max(dl/60.0, 1.0));
    vec4 t1 = textureLod(uNoise3, vL*0.9, lod), t2 = textureLod(uNoise3, vL*2.7+0.3, lod+1.0);
    float k = 1.0 - smoothstep(250.0, 450.0, dl);
    leaf = mix(0.5, t1.b*0.5 + t2.b*0.3 + t2.a*0.2, k);
    float facing = abs(dot(N, normalize(-vRel)));
    if (facing + (leaf-0.5)*1.3 < 0.28*k) discard;
    N = normalize(N + (vec3(t1.r, t2.g, t1.a) - 0.5)*1.5*k);
  }
#endif
  vec3 alb;
  if (vCol.a < 0.0) alb = vec3(0.06,0.045,0.03);
  else {
    float l = max(dot(vCol.rgb, vec3(0.3,0.59,0.11)), 1e-3);
    vec3 c = vCol.rgb / l;
    c = mix(vec3(0.75,1.15,0.5), clamp(c, 0.3, 2.0), 0.5);
    alb = c * clamp(0.045 + l*0.8, 0.05, 0.11) * vCol.a * (0.45 + 1.1*leaf);
  }
  vec3 E = uSunE * transmittance(r, mu) * planetShadow(r, mu);
  float sh = sunShadow(vRel + uUp*2.0, N, 0.0);
  float day = smoothstep(-0.12, 0.35, mu);
  vec3 amb = uSunE * vec3(0.040, 0.056, 0.085) * day * (0.45 + 0.55*clamp(mu*2.0,0.0,1.0)) + multiScat(r, mu)*uSunE*0.6;
  float ao = mix(0.5, 1.05, smoothstep(0.2, 0.95, vY));
  float nl = max(dot(N, uSun)*0.6+0.4, 0.0) * smoothstep(-0.02, 0.15, mu);
  vec3 c = alb * (E*nl*sh/PI*mix(0.6,1.0,ao) + amb*ao*(0.6+0.4*dot(N,uUp)));
  c += alb*vec3(0.55,0.7,1.0)*0.004;
  o = vec4(c, 1.0);
}`;
const SVS = VS_COMMON + `uniform mat4 uSVP; void main(){ vec3 n; float r, y; gl_Position = uSVP*vec4(treePos(n,r,y),1.0); }`;

const NEAR = 450; // metres within which tiles use the finer crown

export class Trees {
  constructor(R) {
    this.R = R; const gl = (this.gl = R.gl);
    const sh = R.q.shadow ? { SHADOWS: 1 } : {};
    this.p = R.prog(VS, FS, sh);
    this.pNear = R.prog(VS, FS, { ...sh, LEAF: 1 });
    if (R.q.shadow) this.ps = program(gl, SVS, 'void main(){}');
    this.far = this.mesh(treeMesh(false)); this.near = this.mesh(treeMesh(true));
    this.list = [];
  }
  mesh(m) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 1, 9]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o * 4); });
    for (const i of [4, 5]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { vao, count: m.length / 10 };
  }
  create(arr) {
    const gl = this.gl, b = gl.createBuffer();
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    return { b, n: arr.length / TREE_STRIDE };
  }
  each(p, f, list, maxD, mesh = this.far, band = null) {
    const gl = this.gl, cam = f.cam.pos, reach = Math.min(1, (this.k || 2.3) / 2.3);
    p.set('uReach', reach);
    gl.bindVertexArray(mesh.vao);
    for (const n of list) {
      const t = n.gpu.trees; if (!t) continue;
      const c = n.data.center, o = [c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]];
      const d = Math.hypot(o[0], o[1], o[2]) - n.r;
      if (d > maxD * reach) continue;
      if (band && (d < NEAR) !== band.near) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, t.b);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 16);
      const lat = Math.abs(n.data.n[1]);
      p.set('uOffset', o).set('uUp', n.data.n).set('uT1', n.data.T1).set('uGrow', n.level === 12 ? (n.arrive ?? 1) : 1)
        .set('uCone', Math.min(0.9, Math.max(0.1, (lat - 0.55) * 3 + 0)));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, t.n);
    }
    gl.bindVertexArray(null);
  }
  draw(f) {
    if (f.cam.agl > 7000) return;
    let p = this.R.common(this.p, f); this.R.bindShadow(p);
    this.each(p, f, this.list, 6000, this.far, { near: false });
    p = this.R.common(this.pNear, f); this.R.bindShadow(p);
    this.each(p, f, this.list, 6000, this.near, { near: true });
  }
  shadow(f, m, i) {
    if (i > 0 || !this.ps || f.cam.agl > 3000) return;
    this.ps.use().set('uSVP', m);
    this.each(this.ps, f, this.list, 1500);
  }
}
