// Craft, gates, trails and beacons, drawn in camera-relative coordinates.
import { DEPTH_VS, DEPTH_FS, VIEW } from './shaders.js';
import { sub, add, scale, madd, cross, norm, dot, len, rotate } from './geo.js';

const GLOW_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
layout(location=2) in vec3 aUv; // u across (-1..1), v along, w mode
uniform mat4 uVP;
out vec4 vCol; out vec3 vUv; out vec3 vRel;
void main(){ vCol = aCol; vUv = aUv; vRel = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`;
const GLOW_FS = VIEW + `
in vec4 vCol; in vec3 vUv; in vec3 vRel;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uGain; uniform float uTime;
out vec4 o;
void main(){
  float d = length(vRel);
  vec3 rd; float sd = fetchDist(uDepth, gl_FragCoord.xy / uRes, rd);
  float vis = 1.0;
  if (sd > 0.0) vis = clamp(1.0 - (d - sd) / (sd * 0.01 + 0.5), 0.0, 1.0);
  float x = abs(vUv.x), a, core;
  int mode = int(vUv.z + 0.5);
  float shade = 0.0;
  if (mode == 0){ // ribbon with a hot core
    core = exp(-x*x*18.0); a = core + exp(-x*x*3.5)*0.35*(1.0-x);
  } else if (mode == 4){ // gate rim: hot core inside a soft dark halo
    core = exp(-x*x*40.0); a = core*1.1 + exp(-x*x*10.0)*0.4;
    shade = exp(-x*x*4.0)*(1.0-x)*0.75;
  } else if (mode == 1){ // soft sprite
    float r = length(vUv.xy); core = exp(-r*r*10.0); a = (core + exp(-r*r*3.0)*0.3) * (1.0 - smoothstep(0.7,1.0,r));
  } else if (mode == 2){ // gate membrane
    float r = length(vUv.xy); if (r > 1.0) discard;
    float ang = atan(vUv.y, vUv.x);
    float rim = smoothstep(0.55, 1.0, r);
    float sweep = 0.5 + 0.5*sin(ang*3.0 - uTime*2.0 + r*6.0);
    float inner = exp(-(r-0.42)*(r-0.42)*784.0) * step(0.35, fract(ang*1.9099 + uTime*0.1));
    core = inner*0.5; a = rim*rim*rim*(0.3+0.15*sweep) + inner*0.4;
  } else { // flat fill
    core = 0.0; a = 1.0;
  }
  a *= vCol.a * vis; shade *= vCol.a * vis;
  if (a + shade < 0.002) discard;
  // premultiplied: a little occlusion keeps light readable over cloud and snow
  vec3 c = mix(vCol.rgb, vec3(1.0), core*(mode == 4 ? 0.25 : 0.45)) * a * uGain;
  o = vec4(c, clamp(a*0.55 + shade, 0.0, 0.85));
}`;

const MESH_VS = DEPTH_VS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in float aMat;
uniform mat4 uVP; uniform mat4 uM;
out vec3 vN; out vec3 vRel; out float vMat;
void main(){ vec4 p = uM * vec4(aPos,1.0); vRel = p.xyz; vN = mat3(uM)*aN; vMat = aMat; gl_Position = fixDepth(uVP*p); }`;
const MESH_FS = DEPTH_FS + `
in vec3 vN; in vec3 vRel; in float vMat;
uniform vec3 uSun, uSunC, uAmb, uTint, uUpW; uniform float uGlow;
out vec4 o;
void main(){
  WRITE_DEPTH
  vec3 N = normalize(vN), V = normalize(-vRel);
  if (dot(N,V) < 0.0) N = -N;
  vec3 base = vMat < 0.5 ? vec3(0.62,0.64,0.7) : vMat < 1.5 ? uTint*uTint*1.1 : vec3(0.03,0.04,0.06);
  float nl = max(dot(N,uSun),0.0)*0.8 + 0.2*max(dot(N,uUpW),0.0);
  vec3 H = normalize(V+uSun);
  float spec = pow(max(dot(N,H),0.0), vMat > 1.5 ? 200.0 : 60.0) * (vMat > 1.5 ? 3.0 : 0.6);
  float fr = pow(1.0-max(dot(N,V),0.0), 4.0);
  vec3 c = base*(uSunC*nl/3.14159 + uAmb*(0.6+0.4*dot(N,uUpW))) + uSunC*spec*0.3 + uAmb*fr*1.5;
  if (vMat > 2.5) c = uTint*uGlow*4.0;
  c += uTint*fr*uGlow*0.25;
  o = vec4(c,1.0);
}`;

// A slender survey glider. Nose toward -z, up +y, span about 2 units.
function gliderMesh() {
  const v = [];
  const tri = (a, b, c, m) => {
    const n = norm(cross(sub(b, a), sub(c, a)));
    for (const p of [a, b, c]) v.push(p[0], p[1], p[2], n[0], n[1], n[2], m);
  };
  const quad = (a, b, c, d, m) => { tri(a, b, c, m); tri(a, c, d, m); };
  const both = (fn) => { fn(1); fn(-1); };
  // fuselage loft
  const secs = [[-1.0, 0.0, 0.0, 0], [-0.7, 0.07, 0.06, 0.01], [-0.35, 0.12, 0.11, 0.02], [0.1, 0.12, 0.1, 0.01], [0.6, 0.07, 0.06, 0], [0.85, 0.04, 0.04, 0]];
  const ring = (s, k, K = 8) => { const t = (k / K) * Math.PI * 2; return [Math.cos(t) * s[1], s[3] + Math.sin(t) * s[2], s[0]]; };
  for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < 8; k++) {
    const canopy = (i === 1 || i === 2) && (k === 1 || k === 2);
    quad(ring(secs[i], k), ring(secs[i], k + 1), ring(secs[i + 1], k + 1), ring(secs[i + 1], k), canopy ? 2 : i === 0 ? 1 : 0);
  }
  const wing = (sx, root, tip, th, m) => {
    // root/tip: [x, y, zLead, zTrail]
    const P = (w, f, h) => [sx * w[0], w[1] + h, w[2] + (w[3] - w[2]) * f];
    const r0 = P(root, 0, 0), r1 = P(root, 0.35, th), r2 = P(root, 1, 0), r3 = P(root, 0.35, -th * 0.6);
    const t0 = P(tip, 0, 0), t1 = P(tip, 0.35, th * 0.4), t2 = P(tip, 1, 0), t3 = P(tip, 0.35, -th * 0.3);
    quad(r0, t0, t1, r1, m); quad(r1, t1, t2, r2, m); quad(r0, r3, t3, t0, m); quad(r3, r2, t2, t3, m);
  };
  both((s) => {
    wing(s, [0.08, 0, -0.5, 0.5], [0.7, 0.06, 0.05, 0.5], 0.06, 0);
    wing(s, [0.7, 0.06, 0.05, 0.5], [1.25, 0.16, 0.36, 0.56], 0.035, 1);
    wing(s, [1.25, 0.16, 0.36, 0.56], [1.3, 0.2, 0.42, 0.62], 0.02, 3);
    // tail fins
    const a = [s * 0.05, 0.03, 0.45], b = [s * 0.05, 0.03, 0.82], c = [s * 0.3, 0.3, 0.95], d = [s * 0.3, 0.3, 0.8];
    quad(a, b, c, d, 1);
  });
  for (let k = 0; k < 8; k++) tri(ring(secs[5], k), ring(secs[5], k + 1), [0, 0, 0.86], 3);
  return new Float32Array(v);
}

const STRIDE = 10, MAXV = 60000;

export class Fx {
  constructor(R) {
    this.R = R; const gl = (this.gl = R.gl);
    this.pGlow = R.prog(GLOW_VS, GLOW_FS);
    this.pMesh = R.prog(MESH_VS, MESH_FS);
    this.buf = new Float32Array(MAXV * STRIDE); this.n = 0;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bufferData(gl.ARRAY_BUFFER, this.buf.byteLength, gl.DYNAMIC_DRAW);
    const at = (i, n, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, o * 4); };
    at(0, 3, 0); at(1, 4, 3); at(2, 3, 7);
    const mesh = gliderMesh(); this.meshN = mesh.length / 7;
    this.mvao = gl.createVertexArray(); gl.bindVertexArray(this.mvao);
    const mb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const mt = (i, n, o) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o * 4); };
    mt(0, 3, 0); mt(1, 3, 3); mt(2, 1, 6);
    gl.bindVertexArray(null);
    this.crafts = [];
    this.M = new Float32Array(16);
    R.drawOpaque = (f) => this.drawCrafts(f);
    R.drawOverlay = (f) => this.drawGlow(f);
  }
  begin(cam) { this.cam = cam; this.n = 0; this.crafts.length = 0; this.px = (2 * Math.tan(cam.fov / 2)) / this.R.H; }
  rel(p) { const c = this.cam.pos; return [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; }
  v(p, c, a, u, w, m) {
    const b = this.buf, o = this.n++ * STRIDE;
    b[o] = p[0]; b[o + 1] = p[1]; b[o + 2] = p[2]; b[o + 3] = c[0]; b[o + 4] = c[1]; b[o + 5] = c[2]; b[o + 6] = a; b[o + 7] = u; b[o + 8] = w; b[o + 9] = m;
  }
  room(k) { return this.n + k <= MAXV; }
  quad(a, b, c, d, col, al, uv, m) { // al: array of 4 or number
    if (!this.room(6)) return;
    const A = typeof al === 'number' ? [al, al, al, al] : al;
    this.v(a, col, A[0], uv[0], uv[1], m); this.v(b, col, A[1], uv[2], uv[3], m); this.v(c, col, A[2], uv[4], uv[5], m);
    this.v(a, col, A[0], uv[0], uv[1], m); this.v(c, col, A[2], uv[4], uv[5], m); this.v(d, col, A[3], uv[6], uv[7], m);
  }
  sprite(p, r, col, a, minPx = 0) {
    const q = this.rel(p), d = len(q);
    if (dot(q, this.cam.fwd) < -r) return;
    r = Math.max(r, d * this.px * minPx);
    const R = scale(this.cam.right, r), U = scale(this.cam.up, r);
    this.quad(sub(sub(q, R), U), sub(add(q, R), U), add(add(q, R), U), add(sub(q, R), U), col, a, [-1, -1, 1, -1, 1, 1, -1, 1], 1);
  }
  // Camera-facing ribbon through world points.
  ribbon(pts, width, col, alpha, minPx = 1.5, closed = false, mode = 0) {
    const N = pts.length; if (N < 2) return;
    const Q = pts.map((p) => this.rel(p));
    let prevL, prevR, prevA;
    const cnt = closed ? N + 1 : N;
    for (let i = 0; i < cnt; i++) {
      const j = i % N, q = Q[j];
      const a = Q[closed ? (j + N - 1) % N : Math.max(0, j - 1)], b = Q[closed ? (j + 1) % N : Math.min(N - 1, j + 1)];
      const t = sub(b, a), d = len(q);
      let s = cross(t, q); const sl = len(s);
      s = sl > 1e-12 ? scale(s, 1 / sl) : this.cam.right;
      const k = i / (cnt - 1);
      const w = Math.max(typeof width === 'function' ? width(k) : width, d * this.px * minPx);
      const L = madd(q, s, -w), Rr = madd(q, s, w), al = typeof alpha === 'function' ? alpha(k) : alpha;
      if (i > 0) this.quad(prevL, prevR, Rr, L, col, [prevA, prevA, al, al], [-1, 0, 1, 0, 1, 1, -1, 1], mode);
      prevL = L; prevR = Rr; prevA = al;
    }
  }
  ring(c, r, u, rad, width, col, a, seg = 64, from = 0, to = Math.PI * 2, halo = false) {
    const pts = [], closed = to - from > 6.28;
    const n = closed ? seg : seg + 1;
    for (let i = 0; i < n; i++) { const t = from + ((to - from) * i) / seg; pts.push(madd(madd(c, r, Math.cos(t) * rad), u, Math.sin(t) * rad)); }
    if (halo) this.ribbon(pts, width * 1.7, col, a, 4.5, closed, 4); else this.ribbon(pts, width, col, a, 2.5, closed);
  }
  disc(c, r, u, rad, col, a) {
    const q = this.rel(c), R = scale(r, rad), U = scale(u, rad);
    this.quad(sub(sub(q, R), U), sub(add(q, R), U), add(add(q, R), U), add(sub(q, R), U), col, a, [-1, -1, 1, -1, 1, 1, -1, 1], 2);
  }
  craft(p, fwd, up, size, tint, roll = 0) { this.crafts.push({ p, fwd, up, size, tint, roll }); }

  drawCrafts(f) {
    if (!this.crafts.length) return;
    const gl = this.gl, P = this.pMesh.use(), cam = f.cam;
    const mu = dot(cam.up0, f.sun), day = Math.min(1, Math.max(0, (mu + 0.1) / 0.3));
    const gain = 1 / this.R.exposure;
    P.set('uVP', this.R.view.VP32).set('uLogC', this.R.logC).set('uSun', f.sun).set('uUpW', cam.up0)
      .set('uSunC', scale([2.6, 2.45, 2.3], (0.3 + 0.7 * day) * gain)).set('uAmb', scale([0.36, 0.42, 0.54], (0.6 + 0.4 * day) * gain)).set('uGlow', gain);
    gl.bindVertexArray(this.mvao);
    for (const c of this.crafts) {
      const q = this.rel(c.p);
      let r = norm(cross(c.fwd, c.up)), u = cross(r, c.fwd);
      if (c.roll) { r = rotate(r, c.fwd, c.roll); u = rotate(u, c.fwd, c.roll); }
      const s = c.size, M = this.M;
      M.set([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -c.fwd[0] * s, -c.fwd[1] * s, -c.fwd[2] * s, 0, q[0], q[1], q[2], 1]);
      P.set('uM', M).set('uTint', c.tint);
      gl.drawArrays(gl.TRIANGLES, 0, this.meshN);
    }
    gl.bindVertexArray(null);
  }
  drawGlow(f) {
    if (!this.n) return;
    const gl = this.gl, R = this.R;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.pGlow.use().set('uVP', R.view.VP32).set('uInvVP', R.view.inv32).set('uCamFwd', f.cam.fwd).set('uNear', R.view.near).set('uLogC', R.logC)
      .set('uDepth', R.tScene.depth).set('uRes', [R.W, R.H]).set('uGain', 1.5 / R.exposure).set('uTime', f.time % 1000);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.buf, 0, this.n * STRIDE);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }
}
