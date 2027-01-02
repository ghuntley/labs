// Effects for the courses: engine plumes, light trails, speed motes, shards, shields and energy.
import * as THREE from '../three.js';
import { C, rgb, shader, ADD, FOG, mat4 } from './common.js';
import { rng } from '../../../core/util.js';

const VS = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vL;
void main(){ vUv = uv; vL = position;
  #ifdef USE_INSTANCING
  mat4 M = modelMatrix*instanceMatrix;
  #else
  mat4 M = modelMatrix;
  #endif
  vec4 w = M*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(M)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const VARY = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vL;`;

// Exhaust plume running from the origin toward +z, one unit long and one in radius.
export function plume(bag, color, k = 1) {
  const g = bag.get('plumeG', () => { const c = new THREE.CylinderGeometry(0.15, 1, 1, 16, 8, true); c.rotateX(Math.PI / 2); c.translate(0, 0, 0.5); return c; });
  const m = bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uK;
    void main(){ float t = sat(vL.z); vec3 V = normalize(cameraPosition-vW); float f = pow(abs(dot(normalize(vN),V)),1.5);
      float n = texture2D(uNoise, vec2(vUv.x*2.0, t*0.8-uTime*3.0)).r;
      float shock = 0.75+0.25*sin(t*28.0-uTime*10.0);
      float a = pow(1.0-t,1.6)*f*(0.6+0.8*n)*shock*smoothstep(0.0,0.04,t);
      gl_FragColor = vec4(mix(uC, vec3(1.0), pow(1.0-t,5.0)*0.7)*a*uK,1.0); }`, { uC: C(color), uK: k }, ADD));
  const o = new THREE.Mesh(g, m); o.renderOrder = 12; o.frustumCulled = false; return o;
}

// A ribbon left behind a moving point.
export class Trail {
  constructor(bag, color, width = 0.1, n = 40, k = 2, life = 0.5) {
    Object.assign(this, { n, life, width, pts: [], acc: 0 });
    const g = this.g = bag.own(new THREE.BufferGeometry()); this.P = new Float32Array(n * 6); const uv = new Float32Array(n * 4), I = [];
    for (let i = 0; i < n; i++) { uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); if (i < n - 1) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.a = new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.a); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I);
    this.mat = bag.own(shader(`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      `uniform vec3 uC; uniform float uK; varying vec2 vUv; void main(){ float e = 1.0-abs(vUv.y*2.0-1.0); e = sat(e); float a = pow(sat(1.0-vUv.x),1.5)*e*e; gl_FragColor = vec4(mix(uC,vec3(1.0),e*e*e*0.4)*a*uK,1.0); }`, { uC: C(color), uK: k }, ADD));
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
  }
  update(dt, p, cam) {
    this.acc += dt; const step = this.life / this.n;
    if (!this.pts.length) for (let i = 0; i < this.n; i++) this.pts.push(p.clone());
    if (this.acc >= step) { this.acc %= step; const q = this.pts.pop(); this.pts.unshift(q.copy(p)); }
    const P = this.pts; _a.copy(p);
    for (let i = 0; i < this.n; i++) {
      const c = i ? P[i] : p, nx = P[Math.min(this.n - 1, i + 1)];
      _d.subVectors(nx, c); if (_d.lengthSq() < 1e-8) _d.set(0, 0, 1);
      _v.subVectors(cam, c); _s.crossVectors(_d, _v).normalize().multiplyScalar(this.width * (1 - 0.7 * i / this.n));
      this.P.set([c.x - _s.x, c.y - _s.y, c.z - _s.z, c.x + _s.x, c.y + _s.y, c.z + _s.z], i * 6);
    }
    this.a.needsUpdate = true;
  }
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

// Motes hanging in the air that stretch into streaks with speed.
export function motes(bag, n, { c = '#ffffff', c2 = c, k = 1, box = [80, 50, 240], size = 0.06, drift = 0, clear = 0 } = {}) {
  const g = bag.own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rng(77), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = r();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const m = bag.own(shader(`attribute vec4 aS; uniform vec3 uBox; uniform vec4 uP; uniform float uTime; varying vec4 vQ;
    void main(){ vec3 p = aS.xyz*uBox; p.x += sin(uTime*0.7+aS.w*50.0)*uP.z; p.y += cos(uTime*0.5+aS.x*40.0)*uP.z - uTime*uP.w*(0.5+aS.w);
      vec3 o = cameraPosition - vec3(0.0,0.0,uBox.z*0.4);
      p = mod(p-o+uBox*0.5, uBox)-uBox*0.5+o;
      float len = uP.y*(0.5+aS.w); vec3 a = p, b = p+vec3(0.0,0.0,len);
      vec3 mid = mix(a,b,position.y*0.5+0.5); vec3 V = normalize(cameraPosition-mid); vec3 S = normalize(cross(vec3(0.0,0.0,1.0),V)+1e-5);
      float d = length(cameraPosition-p); float w = max(uP.x*(0.5+aS.w), d*0.0012);
      vec3 q = mid + S*position.x*w + vec3(0.0,0.0,position.y*w);
      vQ = vec4(position.xy, smoothstep(1.0,6.0,d)*(1.0-smoothstep(uBox.z*0.6,uBox.z*0.88,d))*min(1.0,uP.x*(0.5+aS.w)/w+0.3), aS.w);
      gl_Position = projectionMatrix*viewMatrix*vec4(q,1.0); }`,
    `uniform vec3 uA, uB; uniform float uK; varying vec4 vQ; void main(){ float a = max(1.0-abs(vQ.x),0.0)*(1.0-abs(vQ.y)*0.8); gl_FragColor = vec4(mix(uA,uB,step(0.6,vQ.w))*a*a*vQ.z*uK,1.0); }`,
    { uBox: new THREE.Vector3(...box), uP: new THREE.Vector4(size, 2, drift, clear), uA: C(c), uB: C(c2), uK: k }, ADD));
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 14; o.userData.noRefl = true; return o;
}

// Tumbling fragments thrown out by impacts.
export class Shards {
  constructor(bag, max = 240, geo) {
    this.max = max; this.list = []; this.r = rng(5);
    const g = geo || bag.own(new THREE.TetrahedronGeometry(1).scale(1, 0.25, 1.4));
    const m = bag.own(shader(`varying vec3 vC; varying vec3 vN; varying vec3 vW; void main(){ vC = instanceColor; mat4 M = modelMatrix*instanceMatrix; vec4 w = M*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(M)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
      `varying vec3 vC; varying vec3 vN; varying vec3 vW; void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition-vW); float f = pow(1.0-abs(dot(N,V)),2.0); float l = 0.4+0.6*abs(dot(N,normalize(vec3(0.3,0.8,0.5)))); gl_FragColor = vec4(vC*(l+f*1.5),1.0); }`, {}, { side: THREE.DoubleSide }));
    this.mesh = bag.own(new THREE.InstancedMesh(g, m, max)); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  burst(x, y, z, c, { n = 16, sp = 20, s = 0.4, life = 0.9, k = 2.5, vz = 0, g = 0, spread = 0 } = {}) {
    const col = rgb(c, k), r = this.r;
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = sp * (0.3 + r());
      this.list.push({ x: x + (r() - 0.5) * spread, y: y + (r() - 0.5) * spread, z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.sin(b) * Math.sin(a) * v, vz: Math.cos(b) * v * 0.6 + vz, s: s * (0.4 + r()), t: 0, life: life * (0.6 + r() * 0.6), rx: r() * 6, ry: r() * 6, w: (r() - 0.5) * 20, c: col, g });
    }
  }
  update(dt) {
    let j = 0; const L = this.list, ca = this.mesh.instanceColor.array;
    for (const p of L) {
      p.t += dt; if (p.t >= p.life) continue; L[j] = p;
      const f = 1 - p.t / p.life, dr = Math.exp(-1.5 * dt); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.w * dt; p.ry += p.w * 0.7 * dt;
      this.mesh.setMatrixAt(j, mat4(p.x, p.y, p.z, p.s * Math.min(1, f * 3), p.s * Math.min(1, f * 3), p.s * Math.min(1, f * 3), p.rx, p.ry));
      ca[j * 3] = p.c[0] * (0.3 + f); ca[j * 3 + 1] = p.c[1] * (0.3 + f); ca[j * 3 + 2] = p.c[2] * (0.3 + f); j++;
    }
    L.length = j; this.mesh.count = j; this.mesh.visible = j > 0;
    if (j) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
}

// Hexagonal energy shell.
export function shieldMat(bag, color, k = 1, cells = 6) {
  return bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uK, uN, uHit;
    void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition-vW); float f = pow(1.0-abs(dot(N,V)),2.5);
      vec3 d = normalize(vL); vec2 p = vec2(atan(d.z,d.x), asin(clamp(d.y,-1.0,1.0)))*uN;
      vec4 h = hexc(p); float e = smoothstep(0.40,0.5,hexd(h.xy)); float r = h21(h.zw);
      float wave = pow(0.5+0.5*sin(d.y*5.0-uTime*3.0+r),6.0);
      float a = e*(0.25+f*1.5+wave*0.6) + f*0.5 + step(0.93,fract(r*7.0+uTime*0.2))*0.25 + 0.03;
      gl_FragColor = vec4(uC*a*uK*(1.0+uHit*2.0),1.0); }`, { uC: C(color), uK: k, uN: cells, uHit: 0 }, { ...ADD, side: THREE.FrontSide }));
}

// The instrument drawn inside a gate: hairline arcs, graduations and four small chevrons on a unit disc.
export function gateMat(bag, color, k = 1, style = 0) {
  return bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uK, uS, uHit, uA;
    void main(){ vec2 p = vL.xy; float r = length(p); float a = atan(p.y,p.x)/6.2832+0.5;
      float q = uS>1.5 ? max(abs(p.x),abs(p.y)) : r;
      if (q>1.0) discard;
      float dist = length(cameraPosition-vW);
      // far off the marks thicken so the gate still reads; close by they thin away
      float farK = smoothstep(40.0,260.0,dist), nearK = mix(0.35,1.0,smoothstep(10.0,60.0,dist));
      float w = 0.8+farK*3.0;
      float rim = smoothstep(0.86,1.0,q); float c = rim*rim*rim*0.35;
      c += ln(q-0.985,0.005*w)*(0.5+farK*2.0);
      c += ln(q-0.93,0.004*w)*step(0.5,fract(a*4.0+0.25+uTime*0.05))*1.1;
      float tk = fract(a*72.0); c += step(0.955,q)*step(q,0.975)*ln(tk-0.5,0.08)*0.5*(1.0-farK);
      float pulse = fract(uTime*0.6); c += ln(q-(1.0-pulse*0.25),0.004)*sin(pulse*3.1416)*0.5;
      float chev = 0.0; for (int i=0;i<4;i++){ vec2 d = rot(float(i)*1.5708)*p; chev += ln(abs(d.x)*0.9+(d.y-0.8+fract(uTime*0.8)*0.04),0.008*w)*step(abs(d.x),0.06); }
      c += chev*1.1;
      c += uHit*(rim*1.2+ln(q-0.95,0.02)*1.5);
      gl_FragColor = vec4(mix(uC,vec3(1.0),sat(c-1.0)*0.3)*c*uK*uA*nearK,1.0); }`, { uC: C(color), uK: k, uS: style, uHit: 0, uA: 1 }, ADD));
}

// Curtain of light between two posts.
export function curtainMat(bag, color, k = 1) {
  return bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uK, uHit, uA;
    void main(){ vec2 p = vUv; float e = min(p.x,1.0-p.x);
      float c = exp(-e*14.0)*1.0 + exp(-p.y*7.0)*0.7 + 0.015 + exp(-(1.0-p.y)*30.0)*0.8;
      vec2 q = vec2(abs(p.x-0.5)*2.0, p.y); float ch = fract(q.x*3.0+q.y*1.5-uTime*1.2); c += smoothstep(0.0,0.05,ch)*(1.0-smoothstep(0.1,0.2,ch))*0.35*(1.0-smoothstep(0.3,0.5,abs(p.y-0.5)));
      c *= 0.8+0.2*sin(p.y*120.0+uTime*8.0);
      gl_FragColor = vec4(uC*(c*(1.0+uHit*2.0)+uHit*0.1)*uK*uA,1.0); }`, { uC: C(color), uK: k, uHit: 0, uA: 1 }, ADD));
}

// A beam of energy along y, unit radius, running -0.5..0.5.
export function beamMat(bag, color, k = 1, len = 200) {
  return bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uK, uLen;
    void main(){ vec3 V = normalize(cameraPosition-vW); float f = abs(dot(normalize(vN),V)); float y = vL.y*uLen;
      float n = texture2D(uNoise, vec2(vUv.x*1.0+uTime*0.3, y*0.02-uTime*1.5)).r; float n2 = texture2D(uNoise, vec2(vUv.x*3.0, y*0.08+uTime*2.5)).g;
      float core = pow(f,30.0)*2.4, body = pow(f,5.0)*(0.4+n*0.8)*0.4, arc = smoothstep(0.66,0.72,n2)*f*0.6;
      float ends = 1.0-smoothstep(0.42,0.5,abs(vL.y));
      gl_FragColor = vec4((uC*(body+arc)+mix(uC,vec3(1.0),0.5)*core)*uK*ends*smoothstep(2.0,14.0,length(cameraPosition-vW)),1.0); }`, { uC: C(color), uK: k, uLen: len }, { ...ADD, side: THREE.FrontSide }));
}

// Soft column of light in haze, for instancing: unit cylinder along y from 0 to 1.
export function pillarGeo() { const g = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); g.translate(0, 0.5, 0); return g; }
export function pillarMat(bag, k = 1, fog = 0.001) {
  return bag.own(shader(`varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vH;
    void main(){ 
    #ifdef USE_INSTANCING
    mat4 M = modelMatrix*instanceMatrix; vC = instanceColor;
    #else
    mat4 M = modelMatrix; vC = vec3(1.0);
    #endif
    vH = position.y; vec4 w = M*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(M)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    `uniform float uK, uF; uniform vec3 uC; varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vH;
    void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; float f = pow(abs(dot(normalize(vN),V)),3.0);
      float n = 0.6+0.8*texture2D(uNoise, vec2(vW.x*0.01+vW.z*0.013, vW.y*0.004-uTime*0.05)).r;
      gl_FragColor = vec4(vC*uC*f*n*pow(sat(1.0-vH),2.0)*smoothstep(0.0,0.03,vH)*uK*exp(-d*uF)*smoothstep(5.0,40.0,d),1.0); }`, { uK: k, uF: fog, uC: C('#ffffff') }, ADD));
}

// Expanding shock: a thin, broken front with a brief core.
export function shockMat(bag, color) {
  return bag.own(shader(VS, `${VARY} uniform vec3 uC; uniform float uT; void main(){ float r = length(vL.xy); float an = atan(vL.y,vL.x);
    float e = 1.0-pow(1.0-uT,3.0); float n = texture2D(uNoise, vec2(an*0.477, uT*0.2)).r;
    float front = exp(-abs(r-e*0.95)*(60.0-uT*30.0))*smoothstep(0.3,0.6,n+0.25-uT*0.3);
    float wake = smoothstep(e*0.5,e*0.95,r)*step(r,e*0.95)*0.08*n;
    float a = (front+wake)*(1.0-uT)*(1.0-smoothstep(0.9,1.0,r)) + exp(-r*8.0)*max(1.0-uT*4.0,0.0)*0.5;
    gl_FragColor = vec4(uC*a*0.8,1.0); }`, { uC: C(color), uT: 0 }, ADD));
}

// Packets of light racing along lanes.
export function traffic(bag, n, fill, { span = 1200, k = 3, fog = 0.0015 } = {}) {
  const g = bag.own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4), Cc = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = fill(i); A.set([o.x, o.y, o.z, o.v], i * 4); B.set([...(o.dir || [0, 0, 1]), o.len], i * 4); Cc.set([...o.c, o.w || 0.3], i * 4); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(Cc, 4)); g.instanceCount = n;
  const m = bag.own(shader(`attribute vec4 aA, aB, aC; uniform float uTime, uSpan, uF; varying vec3 vC; varying vec2 vQ;
    void main(){ vec3 dir = aB.xyz; float along = mod(aA.w*uTime + dot(aA.xyz,dir), uSpan);
      vec3 base = aA.xyz - dir*dot(aA.xyz,dir); float c0 = dot(cameraPosition,dir);
      vec3 head = base + dir*(c0 + mod(along-c0+uSpan*0.5,uSpan)-uSpan*0.5);
      vec3 p = head - dir*sign(aA.w)*aB.w*position.y;
      vec3 V = cameraPosition-p; float d = length(V); vec3 S = normalize(cross(dir,V/d)+1e-5);
      float w = max(aC.w, d*0.0015); p += S*position.x*w;
      vC = aC.rgb*exp(-d*uF)*min(1.0,aC.w/w+0.2)*(1.0-smoothstep(uSpan*0.35,uSpan*0.5,abs(dot(head,dir)-c0))); vQ = position.xy;
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    `uniform float uK; varying vec3 vC; varying vec2 vQ; void main(){ float a = (1.0-abs(vQ.x)); a = max(a,0.0); a *= a*pow(sat(1.0-vQ.y),2.0); gl_FragColor = vec4(vC*a*uK,1.0); }`, { uSpan: span, uK: k, uF: fog }, ADD));
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; return o;
}
export { VS, VARY, FOG };

// Many fixed glows in one draw. list of [x, y, z, size, [r,g,b], twinkle]
export function glows(bag, list, { k = 1, fog = 0.001, min = 0.002, near = 0 } = {}) {
  const g = bag.own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4);
  list.forEach((l, i) => { A.set([l[0], l[1], l[2], l[3]], i * 4); B.set([l[4][0], l[4][1], l[4][2], l[5] || 0], i * 4); });
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = list.length;
  const m = bag.own(shader(`attribute vec4 aA, aB; uniform float uTime, uF, uMin, uNear; varying vec3 vC; varying vec2 vQ;
    void main(){ vec4 w = modelMatrix*vec4(aA.xyz,1.0); vec4 mv = viewMatrix*w; float d = length(mv.xyz);
      float s = max(aA.w, d*uMin); float tw = aB.w>0.0 ? 0.5+0.5*sin(uTime*aB.w+aA.x*3.1+aA.z*1.7) : 1.0;
      vC = aB.rgb*exp(-d*uF)*tw*min(1.0,aA.w/s+0.3)*(uNear>0.0?smoothstep(uNear*0.3,uNear,d):1.0); vQ = position.xy;
      mv.xy += position.xy*s; gl_Position = projectionMatrix*mv; }`,
    `uniform float uK; varying vec3 vC; varying vec2 vQ; void main(){ float r = length(vQ); float a = max(1.0-r,0.0); a = a*a*a*0.8+exp(-r*9.0)*0.6; gl_FragColor = vec4(vC*a*uK,1.0); }`,
    { uK: k, uF: fog, uMin: min, uNear: near }, ADD));
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; return o;
}

// A single soft glow that can be moved and recoloured.
export function halo(bag, color, size = 1, k = 1) {
  const g = bag.get('haloG', () => new THREE.PlaneGeometry(2, 2));
  const m = bag.own(shader(`varying vec2 vQ; void main(){ vQ = position.xy; vec4 mv = modelViewMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy*length(modelMatrix[0].xyz); gl_Position = projectionMatrix*mv; }`,
    `uniform vec3 uC; uniform float uK; varying vec2 vQ; void main(){ float r = length(vQ); float a = max(1.0-r,0.0); a = a*a*a; gl_FragColor = vec4(uC*a*uK,1.0); }`, { uC: C(color), uK: k }, ADD));
  const o = new THREE.Mesh(g, m); o.scale.setScalar(size); o.frustumCulled = false; o.renderOrder = 10; return o;
}
