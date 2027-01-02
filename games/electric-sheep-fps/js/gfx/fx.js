// Particles, beams, weather and holograms.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';

const _c = new THREE.Color(), _l = [1, 1, 1];

// Light in the shape of an orb: a white-hot heart, a coloured body with slow filaments and a wide faint halo.
// Returns premultiplied colour; alpha dims what lies behind so that it reads against a bright sky.
const ORB = `
float sq(float x){ return x*x; }
vec4 orb(vec2 q, vec3 c, float seed, float k){
  float r = length(q); if (r > 1.0) return vec4(0.0);
  float peak = max(c.r, max(c.g, c.b)); vec3 hue = c/max(peak,1e-3);
  float a = uTime*1.3+seed*6.0; mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a));
  vec2 w = R*q;
  float n = texture2D(uNoise, w*0.22+vec2(seed*3.1, uTime*0.25)).r, n2 = texture2D(uNoise, w.yx*0.4-vec2(uTime*0.3, seed)).g;
  float core = exp(-r*r*110.0), body = exp(-r*r*22.0), halo = exp(-r*4.5)*(1.0-r*r);
  float shell = exp(-sq((r-0.2-(n-0.5)*0.08)*14.0))*smoothstep(0.35,0.7,n2);
  vec3 col = mix(hue, vec3(1.0), 0.7)*core*peak*2.0 + hue*(body*(0.7+0.6*n)+shell*0.5)*peak + hue*halo*0.3*peak;
  return vec4(col*k, clamp(body*0.6+core,0.0,0.8)*min(k,1.0));
}`;

// One instanced batch of camera-facing quads. A quad with velocity stretches into a streak.
// k: 0 glow, 1 smoke, 2 ground disc, 3 ground ring, -1 blast, -2 fire, -3 orb.
// Smoke, fire and orbs carry a seed, a turn and their age in place of a velocity.
class Batch {
  constructor(max, add) {
    this.max = max; this.n = 0; this.live = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.aP = A('aP', 4); this.aV = A('aV', 4); this.aC = A('aC', 4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending: THREE.NormalBlending }),
      uniforms: { uNoise: U.uNoise, uTime: U.uTime },
      vertexShader: `attribute vec4 aP, aV, aC; varying vec4 vC; varying vec3 vQ; varying vec3 vS;
        void main(){ vC = aC; vQ = vec3(position.xy, aV.w); vS = vec3(0.0);
          vec4 mv = viewMatrix*vec4(aP.xyz,1.0);
          if (aV.w > 1.5) { // flat on the ground
            vec3 w = aP.xyz + vec3(position.x, 0.0, position.y)*aP.w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); return; }
          bool puff = (aV.w > 0.5) || aV.w < -1.5;
          float size = aP.w;
          if (puff) {
            vS = aV.xyz; float d = max(-mv.z, 0.01);
            if (aV.w < -2.5) size = min(size, d*0.16);                 // an orb never fills the view
            else vC.a *= smoothstep(0.25, 1.2+size*0.6, d);            // smoke thins out against the eye
            mv.xy += position.xy*size;
          } else {
            vec3 v = (viewMatrix*vec4(aV.xyz,0.0)).xyz; float l = length(v.xy);
            if (l > 1e-4) { vec2 d = v.xy/l; vec2 s = vec2(-d.y,d.x); mv.xy += d*position.x*(l*0.5+aP.w) + s*position.y*aP.w; }
            else mv.xy += position.xy*aP.w;
          }
          gl_Position = projectionMatrix*mv;
          if (aV.w < -0.5 || puff) { // a blast is tested for depth nearer the eye, so walls around it do not slice it
            vec4 q = projectionMatrix*vec4(0.0, 0.0, min(mv.z+size*(aV.w > 0.5 ? 0.5 : aV.w < -2.5 ? 0.3 : 1.0), -0.1), 1.0); gl_Position.z = q.z/q.w*gl_Position.w; } }`,
      fragmentShader: `varying vec4 vC; varying vec3 vQ; varying vec3 vS; ${NOISE} ${ORB}
        // Billowing density of one puff, and how much light from above reaches this part of it.
        vec2 billow(vec2 q, vec3 s){
          float c = cos(s.y), n = sin(s.y); mat2 R = mat2(c,-n,n,c);
          vec2 uv = R*q*0.16 + s.x*vec2(7.31,3.17) + vec2(0.0, s.z*0.05);
          float a = texture2D(uNoise, uv).r, b = texture2D(uNoise, uv*2.3+0.37).g;
          float d = a*0.68+b*0.32;
          float up = texture2D(uNoise, R*(q+vec2(0.12,0.3))*0.16 + s.x*vec2(7.31,3.17) + vec2(0.0, s.z*0.05)).r;
          return vec2(d, clamp(0.5+(a-up)*2.2+q.y*0.35, 0.0, 1.0));
        }
        void main(){ float r = length(vQ.xy); float a; vec3 col = vC.rgb;
          if (vQ.z < -2.5) { gl_FragColor = orb(vQ.xy, vC.rgb, vS.x, vC.a); return; }
          if (vQ.z < -1.5) { // fire, eaten away as it cools
            vec2 B = billow(vQ.xy*1.2, vS); float m = (1.0-r*r)*1.15 + (B.x-0.5)*1.8 - 0.2 - vS.z*0.8;
            float h = clamp(m,0.0,1.3)*(1.0-smoothstep(0.65,1.0,r)), heat = h*(1.0-vS.z*0.6), e = max(vC.r,max(vC.g,vC.b));
            // deep red at the fringe, orange, then yellow-white where it is hottest
            col = mix(vec3(0.45,0.04,0.0), vec3(1.0,0.24,0.015), smoothstep(0.1,0.6,heat));
            col = mix(col, vec3(1.0,0.6,0.16), smoothstep(0.75,1.2,heat))*e*(0.6+0.7*heat);
            a = smoothstep(0.0,0.4,h)*vC.a;
            gl_FragColor = vec4(col*a, a*0.7); return;
          }
          else if (vQ.z > 2.5) a = (1.0-smoothstep(0.0,0.12,abs(r-0.85)));            // ring
          else if (vQ.z > 1.5) a = (1.0-smoothstep(0.0,1.0,r))*0.8;              // disc
          else if (vQ.z > 0.5) { // smoke
            vec2 B = billow(vQ.xy, vS); float m = (1.0-smoothstep(0.0,1.0,r))*1.25 + (B.x-0.5)*1.5 - 0.15 - vS.z*0.55;
            a = smoothstep(0.0,0.75,m)*(1.0-smoothstep(0.65,1.0,r));
            col *= 0.62+0.75*B.y;
          }
          else { a = max(1.0-r,0.0); a = a*a; }
          ${add ? 'gl_FragColor = vec4(col*a*vC.a,0.0);' : 'gl_FragColor = vec4(col, clamp(a*vC.a,0.0,1.0));'} }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 20 : 10;
    g.instanceCount = 0;
  }
  push(x, y, z, s, vx, vy, vz, k, r, g, b, a) {
    if (this.n >= this.max) return; const i = this.n++ * 4, P = this.aP.array, V = this.aV.array, C = this.aC.array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = s; V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = k; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a;
  }
  flush() { this.g.instanceCount = this.n; for (const a of [this.aP, this.aV, this.aC]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0; }
}

// Beams drawn in true perspective from end to end, so a shot leaving the muzzle reads as a line.
// They also dim what lies behind them, which keeps their colour on bright walls.
// k: 0 beam with a hot core, 1 soft streak, 2 strip lying on the ground.
class Ribbons {
  constructor(max) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(), P = [], I = [], SEG = 12;
    for (let i = 0; i <= SEG; i++) { const u = (i / SEG) ** 1.5; P.push(u, -1, 0, u, 1, 0); if (i) I.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const A = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.aP = A('aP', 4); this.aV = A('aV', 4); this.aC = A('aC', 4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP, aV, aC; varying vec4 vC; varying vec3 vQ;
        void main(){ vC = aC; vQ = vec3(position.xy, aV.w);
          if (aV.w > 1.5) { vec3 s = normalize(vec3(-aV.z, 0.0, aV.x)+vec3(1e-5,0.0,0.0));
            gl_Position = projectionMatrix*viewMatrix*vec4(aP.xyz+aV.xyz*position.x+s*position.y*aP.w, 1.0); return; }
          vec3 a = (viewMatrix*vec4(aP.xyz,1.0)).xyz, b = (viewMatrix*vec4(aP.xyz+aV.xyz,1.0)).xyz;
          const float N = -0.15;
          if (a.z > N && b.z > N) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
          if (a.z > N) a = mix(a, b, (N-a.z)/(b.z-a.z));
          if (b.z > N) b = mix(b, a, (N-b.z)/(a.z-b.z));
          vec3 e = a.z > b.z ? mix(a, b, position.x) : mix(b, a, position.x);
          vQ.x = a.z > b.z ? position.x : 1.0-position.x;
          vec3 s = cross(b-a, e); float l = length(s); s = l > 1e-6 ? s/l : vec3(1.0,0.0,0.0);
          float d = -e.z, w = clamp(aP.w, d*0.0045, d*0.06);
          if (aV.w > 0.5) w = min(aP.w, d*0.03);
          vC.a *= smoothstep(0.15, 0.5, d);
          gl_Position = projectionMatrix*vec4(e+s*position.y*w, 1.0); }`,
      fragmentShader: `varying vec4 vC; varying vec3 vQ;
        void main(){ float r = abs(vQ.y), k = clamp(vC.a,0.0,1.0);
          if (vQ.z > 1.5) { float a = (0.35+0.65*smoothstep(0.55,0.85,r))*(1.0-smoothstep(0.85,1.0,r))*smoothstep(0.0,0.08,vQ.x)*(1.0-smoothstep(0.8,1.0,vQ.x));
            gl_FragColor = vec4(vC.rgb*a*k, a*k*0.3); return; }
          if (vQ.z > 0.5) { float a = max(1.0-r,0.0); a *= a*(1.0-vQ.x)*(1.0-vQ.x*0.5); gl_FragColor = vec4(vC.rgb*a*k, a*k*0.25); return; }
          float halo = max(1.0-r,0.0); halo *= halo;
          float core = 1.0-smoothstep(0.05,0.2,r), body = 1.0-smoothstep(0.35,0.75,r);
          float peak = max(vC.r, max(vC.g, vC.b));
          vec3 hue = pow(vC.rgb/max(peak,1e-3), vec3(1.6)); // a saturated body around a hot core
          vec3 c = hue*(halo*0.6*peak + body*min(peak,2.2)) + mix(vC.rgb, vec3(peak), 0.5)*core;
          gl_FragColor = vec4(c*k, clamp(body*0.9+halo*0.4,0.0,0.95)*k); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
    g.instanceCount = 0;
  }
}
Ribbons.prototype.push = Batch.prototype.push; Ribbons.prototype.flush = Batch.prototype.flush;

export class Fx {
  constructor(scene, scale = 1) {
    this.k = scale; this.add = new Batch(Math.round(3000 * Math.max(0.4, scale)), true); this.soft = new Batch(Math.round(800 * Math.max(0.4, scale)), false);
    this.rib = new Ribbons(96);
    this.group = new THREE.Group(); this.group.add(this.soft.mesh, this.add.mesh, this.rib.mesh); scene.add(this.group);
    this.parts = []; this.seed = 1; this.light = null; // light(x, y, z, out) gives the light falling on smoke
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  clear() { this.parts.length = 0; }
  // immediate-mode draws for this frame
  glow(x, y, z, s, c, a = 1, e = 1) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 0, _c.r * e, _c.g * e, _c.b * e, a); }
  beam(ax, ay, az, bx, by, bz, w, c, a = 1, e = 3) { _c.set(c); this.add.push((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, w, bx - ax, by - ay, bz - az, 0, _c.r * e, _c.g * e, _c.b * e, a); }
  ray(ax, ay, az, bx, by, bz, w, c, a = 1, e = 3, k = 0) { _c.set(c); this.rib.push(ax, ay, az, w, bx - ax, by - ay, bz - az, k, _c.r * e, _c.g * e, _c.b * e, a); }
  ring(x, y, z, s, c, a = 1, e = 2) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 3, _c.r * e, _c.g * e, _c.b * e, a); }
  disc(x, y, z, s, c, a = 1, e = 1) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 2, _c.r * e, _c.g * e, _c.b * e, a); }
  shadow(x, y, z, s, a = 0.5) { this.soft.push(x, y, z, s, 0, 0, 0, 2, 0, 0, 0, a); }
  orb(x, y, z, s, c, a = 1, e = 3, seed = 0) { _c.set(c); this.add.push(x, y, z, s, seed, 0, 0, -3, _c.r * e, _c.g * e, _c.b * e, a); }

  emit(o) { if (this.parts.length < 1500) this.parts.push({ vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, s: 0.05, s1: 0, g: 0, drag: 0, a: 1, k: 0, soft: false, st: 0, ...o }); }
  // `box` scatters the start over [x, y, z] half extents; `wait` delays the start.
  burst(x, y, z, c, { n = 14, sp = 4, life = 0.4, s = 0.05, g = -6, e = 4, dir = null, spread = 1, drag = 3, st = 0.04, soft = false, s1 = 0, a = 1, k = 0, box = null, wait = 0, vary = 0 } = {}) {
    _c.set(c); n = Math.max(1, Math.round(n * this.k));
    let lr = 1, lg = 1, lb = 1;
    if (soft && this.light) { const L = this.light(x, y, z, _l); lr = L[0]; lg = L[1]; lb = L[2]; }
    const puff = soft || k === -2;
    for (let i = 0; i < n; i++) {
      let vx = this.rnd() * 2 - 1, vy = this.rnd() * 2 - 1, vz = this.rnd() * 2 - 1; const l = Math.hypot(vx, vy, vz) || 1, v = sp * (0.4 + this.rnd() * 0.8);
      vx /= l; vy /= l; vz /= l;
      if (dir) { vx = dir[0] + vx * spread; vy = dir[1] + vy * spread; vz = dir[2] + vz * spread; }
      const p = { x, y, z, vx: vx * v, vy: vy * v, vz: vz * v, life: life * (0.6 + this.rnd() * 0.8), s, s1, g, drag, r: _c.r * e * lr, gg: _c.g * e * lg, b: _c.b * e * lb, st: puff ? 0 : st, soft, k: soft ? 1 : k, a };
      if (box) { p.x += (this.rnd() * 2 - 1) * box[0]; p.y += (this.rnd() * 2 - 1) * box[1]; p.z += (this.rnd() * 2 - 1) * box[2]; }
      if (wait) p.t = -wait * this.rnd();
      if (vary) { const m = 1 + (this.rnd() * 2 - 1) * vary; p.s *= m; p.s1 *= m; }
      if (puff) { p.seed = this.rnd(); p.rot = this.rnd() * 6.28; p.spin = (this.rnd() * 2 - 1) * 0.8; }
      this.emit(p);
    }
  }
  smoke(x, y, z, c = '#a09a94', o = {}) { this.burst(x, y, z, c, { n: 6, sp: 0.8, life: 1.4, s: 0.3, s1: 1.2, g: 0.4, e: 1, drag: 1.5, soft: true, a: 0.3, vary: 0.3, ...o }); }
  // A machine bursting: a ball of fire, sparks, and smoke that drifts up after it.
  explode(x, y, z, s = 1) {
    this.blast(x, y, z, '#ffa050', s * 1.2, 0.16, 2.5);
    this.burst(x, y, z, '#ff7a20', { n: 9, sp: 2.4 * s, life: 0.42, s: 0.32 * s, s1: 0.68 * s, g: 1.4, e: 1.7, drag: 5, k: -2, vary: 0.3, box: [0.14 * s, 0.14 * s, 0.14 * s] });
    this.burst(x, y, z, '#ffa040', { n: 36, sp: 8, life: 0.6, s: 0.035, st: 0.05 });
    this.burst(x, y, z, '#ff7020', { n: 10, sp: 3, life: 1.1, s: 0.025, g: -5, drag: 1, e: 5 });
    this.smoke(x, y, z, '#6e6862', { n: 8, sp: 1.3 * s, life: 2, s: 0.35 * s, s1: 1.15 * s, g: 0.7, drag: 2, a: 0.38, wait: 0.3, box: [0.2 * s, 0.2 * s, 0.2 * s] });
  }
  wave(x, y, z, c, s = 3, life = 0.5) { _c.set(c); this.emit({ x, y, z, s: 0.2, s1: s, life, k: 3, r: _c.r * 3, gg: _c.g * 3, b: _c.b * 3 }); }
  flash(x, y, z, c, s = 1, life = 0.12, e = 5) { _c.set(c); this.emit({ x, y, z, s, s1: s * 0.3, life, r: _c.r * e, gg: _c.g * e, b: _c.b * e }); }
  blast(x, y, z, c, s = 1.3, life = 0.25, e = 4) { _c.set(c); this.emit({ x, y, z, s, s1: s * 0.5, life, k: -1, r: _c.r * e, gg: _c.g * e, b: _c.b * e }); }
  tracer(ax, ay, az, bx, by, bz, c, w = 0.03, life = 0.1, e = 4, k = 0, held = false) { _c.set(c); this.emit({ x: ax, y: ay, z: az, s: w, s1: w * 0.4, life, k, held, r: _c.r * e, gg: _c.g * e, b: _c.b * e, fixed: [bx - ax, by - ay, bz - az] }); }
  // Keep the beams that leave the player's own weapon attached to its muzzle.
  anchor(m) { for (const p of this.parts) if (p.held) { const F = p.fixed; F[0] += p.x - m.x; F[1] += p.y - m.y; F[2] += p.z - m.z; p.x = m.x; p.y = m.y; p.z = m.z; } }

  update(dt) {
    const P = this.parts; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[j++] = p; if (p.t < 0) continue;
      const f = p.t / p.life, dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.seed !== undefined) { // puffs swell quickly and thin slowly
        const e = 1 - (1 - f) * (1 - f), s = p.s + (p.s1 - p.s) * e, a = p.soft ? p.a * Math.min(1, f * 7) * (1 - f * f) : p.a * (1 - f * f);
        (p.soft ? this.soft : this.add).push(p.x, p.y, p.z, s, p.seed, p.rot + p.spin * p.t, f, p.k, p.r, p.gg, p.b, a); continue;
      }
      const s = p.s + (p.s1 - p.s) * f, a = p.a * (1 - f);
      if (p.fixed) { this.rib.push(p.x, p.y, p.z, s, p.fixed[0], p.fixed[1], p.fixed[2], p.k, p.r, p.gg, p.b, 1 - f * f); continue; }
      (p.soft ? this.soft : this.add).push(p.x, p.y, p.z, s, p.vx * p.st, p.vy * p.st, p.vz * p.st, p.k, p.r, p.gg, p.b, a);
    }
    P.length = j;
    this.add.flush(); this.soft.flush(); this.rib.flush();
  }
  dispose() { this.group.removeFromParent(); for (const b of [this.add, this.soft, this.rib]) { b.g.dispose(); b.mat.dispose(); } }
}

// GPU weather wrapped around the camera: rain, snow, motes, embers.
export function weather(kind, n = 1500, color = '#a0b0c8', box = 24) {
  const cfg = { rain: [0.012, 0.5, -14, 0.35], snow: [0.03, 0, -1.2, 0.8], motes: [0.015, 0, 0.05, 0.6], embers: [0.02, 0.05, 1.2, 1.5], ash: [0.02, 0, -0.5, 0.5] }[kind] || [0.02, 0, 0, 0.5];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(n * 3); let q = 7; for (let i = 0; i < s.length; i++) { q = (q * 16807) % 2147483647; s[i] = q / 2147483647; }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(color).multiplyScalar(cfg[3]) }, uK: { value: new THREE.Vector4(cfg[0], cfg[1], cfg[2], box) } },
    vertexShader: `attribute vec3 aS; uniform float uTime; uniform vec4 uK; varying vec3 vQ;
      void main(){ float B = uK.w; vec3 p = aS*B; p.y += uTime*uK.z*(0.7+0.6*aS.x);
        if (uK.y < 0.2) { p.x += sin(uTime*0.5+aS.y*40.0)*0.6; p.z += cos(uTime*0.4+aS.z*40.0)*0.6; } else p.x += uTime*1.0;
        p = mod(p-cameraPosition+B*0.5, B)-B*0.5+cameraPosition;
        vec4 mv = viewMatrix*vec4(p,1.0); float d = -mv.z;
        vQ = vec3(position.xy, (1.0-smoothstep(B*0.3,B*0.5,d))*smoothstep(0.3,1.5,d));
        mv.xy += position.xy*vec2(uK.x, uK.x+uK.y);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; varying vec3 vQ; void main(){ float a = max(1.0-length(vQ.xy),0.0); gl_FragColor = vec4(uC*a*vQ.z,1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.noRefl = true; return mesh;
}

// Additive fresnel shell for holograms.
export function holoMat(color = '#40c0ff', k = 1, o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, wireframe: !!o.wire,
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uTime: U.uTime, uF: { value: o.freq || 60 }, uFill: { value: o.fill ?? 0.12 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime, uF, uFill; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ float f = pow(max(1.0-abs(dot(normalize(vN),normalize(vV))),0.0),2.0); float s = 0.7+0.3*sin(vW.y*uF-uTime*5.0);
        float b = 1.0+0.8*smoothstep(0.95,1.0,sin(vW.y*2.0-uTime*1.5));
        gl_FragColor = vec4(uC*(uFill+f*1.5)*s*b*uK,1.0); }`,
  });
}

// Soft cone of light in haze. Apex at origin, opening downward along -y.
export function shaft(color, r = 1.5, h = 5, k = 0.15, top = 0.1) {
  const g = new THREE.CylinderGeometry(top, r, h, 20, 1, true); g.translate(0, -h / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uH: { value: h }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW; uniform float uH; void main(){ vH = -position.y/uH; vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW; ${NOISE}
      void main(){ float f = pow(abs(dot(normalize(vN),normalize(vV))),2.0); float n = 0.6+0.8*texture2D(uNoise, vW.xz*0.1+vW.y*0.05+uTime*0.01).r;
        gl_FragColor = vec4(uC*f*n*pow(clamp(1.0-vH,0.0,1.0),1.5)*smoothstep(0.0,0.05,vH)*smoothstep(0.5,3.0,length(vV)),1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 12; return mesh;
}

// An orb held in the hand, drawn as a camera-facing quad one unit across.
export function orbMesh(color, e = 3) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uNoise: U.uNoise, uTime: U.uTime, uC: { value: new THREE.Color(color).multiplyScalar(e) }, uK: { value: 1 } },
    vertexShader: `varying vec2 vQ; void main(){ vQ = position.xy*2.0; vec4 mv = modelViewMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy*length(modelMatrix[0].xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vQ; ${NOISE} ${ORB} void main(){ gl_FragColor = orb(vQ, uC, 0.37, uK); }`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); o.frustumCulled = false; o.renderOrder = 30; return o;
}

// Camera-facing glow sprite (static).
let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return glowTex = new THREE.CanvasTexture(c);
}
export function sprite(color, s = 1, k = 1) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sp.scale.setScalar(s); return sp;
}

// Batched shafts of lit dust, built into the static geometry. uv.x runs across a sheet, uv.y along it;
// aMat.y is the number of slats that break the light up.
export function beamMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true,
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uGlow: U.uGlow },
    vertexShader: `attribute vec4 aMat; varying vec3 vC; varying vec3 vQ; varying vec3 vW; varying vec3 vN;
      void main(){ vC = color; vQ = vec3(uv, aMat.y); vW = (modelMatrix*vec4(position,1.0)).xyz; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
    fragmentShader: `uniform float uGlow; varying vec3 vC; varying vec3 vQ; varying vec3 vW; varying vec3 vN; ${NOISE}
      void main(){ vec3 V = cameraPosition-vW; float d = length(V); V /= d;
        float across = abs(vQ.x*2.0-1.0), a = 1.0-smoothstep(0.1,1.0,across);
        a *= smoothstep(0.0,0.1,vQ.y)*pow(clamp(1.0-vQ.y,0.0,1.0),1.0);
        if (vQ.z > 0.5) a *= 0.45+0.55*smoothstep(0.2,0.8,abs(fract(vQ.x*vQ.z)-0.5)*2.0);
        a *= 0.55+0.9*texture2D(uNoise, vW.xz*0.23+vec2(vW.y*0.17+uTime*0.012, uTime*0.008)).r;
        a *= smoothstep(0.03,0.4,abs(dot(normalize(vN),V)))*smoothstep(0.3,1.8,d);
        gl_FragColor = vec4(vC*a*min(uGlow,1.0),1.0); }`,
  });
}
