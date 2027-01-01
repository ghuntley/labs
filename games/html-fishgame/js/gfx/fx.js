// Particles, tracers, ground telegraphs, ropes and shockwaves.
import * as THREE from 'three';
import { G } from './mat.js';
import { rng, clamp } from '../util.js';
import * as I from '../island.js';

// sprite atlas cells
export const SPR = { glow: 0, smoke: 1, spark: 2, drop: 3, ring: 4, star: 5, flash: 6, flame: 7, shard: 8, bubble: 9, scale: 10, bolt: 11 };

function atlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 4;
  const g = cv.getContext('2d'), R = rng(77);
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); g.beginPath(); g.rect(-S / 2 + 1, -S / 2 + 1, S - 2, S - 2); g.clip(); fn(); g.restore(); };
  const rad = (x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, a]) => q.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  cell(0, () => rad(0, 0, 62, [[0, 1], [0.2, 0.6], [0.5, 0.18], [1, 0]]));
  cell(1, () => { for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = R() * 26; rad(Math.cos(a) * d, Math.sin(a) * d, 18 + R() * 16, [[0, 0.4], [0.6, 0.22], [1, 0]]); } });
  cell(2, () => { g.scale(0.18, 1); rad(0, 0, 62, [[0, 1], [0.4, 0.8], [1, 0]]); });
  cell(3, () => { rad(0, 0, 50, [[0, 1], [0.55, 0.95], [0.75, 0.3], [1, 0]]); });
  cell(4, () => rad(0, 0, 62, [[0, 0], [0.7, 0], [0.86, 1], [1, 0]]));
  cell(5, () => { rad(0, 0, 30, [[0, 1], [1, 0]]); for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 2); g.scale(0.12, 1); rad(0, 0, 62, [[0, 1], [1, 0]]); g.restore(); } });
  cell(6, () => { rad(0, 0, 44, [[0, 1], [0.3, 0.8], [1, 0]]); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283, r = i % 2 ? 14 : 34 + R() * 28; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
  cell(7, () => { g.translate(0, 14); g.scale(0.75, 1.15); rad(0, 0, 44, [[0, 1], [0.5, 0.7], [1, 0]]); g.translate(0, -26); g.scale(0.6, 1); rad(0, 0, 36, [[0, 0.8], [1, 0]]); });
  cell(8, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-30, -40); g.lineTo(40, -10); g.lineTo(10, 44); g.lineTo(-36, 16); g.fill(); });
  cell(9, () => { rad(0, 0, 56, [[0, 0.1], [0.75, 0.25], [0.9, 1], [1, 0]]); rad(-18, -18, 12, [[0, 1], [1, 0]]); });
  cell(10, () => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 44, 30, 0.5, 0, 7); g.fill(); });
  cell(11, () => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.moveTo(0, -60); for (let i = 1; i <= 6; i++) g.lineTo((R() - 0.5) * 50, -60 + i * 20); g.stroke(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; return t;
}

class Pool {
  constructor(max, tex, additive) {
    this.max = max; this.n = 0; this.p = [];
    for (let i = 0; i < max; i++) this.p.push({});
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('iPos', 4); this.B = mk('iCol', 4); this.C = mk('iVel', 4); this.D = mk('iMisc', 2);
    g.instanceCount = 0; this.g = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uLight: { value: new THREE.Color(1, 1, 1) } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iPos, iCol, iVel; attribute vec2 iMisc; varying vec2 vUv; varying vec4 vC;
        void main(){ vC = iCol; float c = iMisc.x; vUv = (uv + vec2(mod(c, 4.0), 3.0 - floor(c / 4.0))) / 4.0;
          vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); vec2 q = position.xy;
          if (iMisc.y > 0.5) { // flat on the ground
            float s = sin(iVel.w), co = cos(iVel.w); vec2 r = vec2(q.x * co - q.y * s, q.x * s + q.y * co) * iPos.w; mv = viewMatrix * vec4(iPos.xyz + vec3(r.x, 0.0, r.y), 1.0);
          } else if (dot(iVel.xyz, iVel.xyz) > 0.0) {
            vec3 v = mat3(viewMatrix) * iVel.xyz; float L = length(v.xy); vec2 d = L > 1e-4 ? v.xy / L : vec2(0.0, 1.0);
            mv.xy += vec2(d.y, -d.x) * q.x * iPos.w + d * q.y * (iPos.w + length(iVel.xyz));
          } else { float s = sin(iVel.w), co = cos(iVel.w); mv.xy += vec2(q.x * co - q.y * s, q.x * s + q.y * co) * iPos.w; }
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uLight; varying vec2 vUv; varying vec4 vC;
        void main(){ float a = texture2D(map, vUv).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb * ${additive ? 'a' : 'uLight'}, ${additive ? '1.0' : 'a'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  spawn() { if (this.n >= this.max) return this.p[(Math.random() * this.max) | 0]; return this.p[this.n++]; }
  update(dt) {
    const A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array;
    let i = 0;
    while (i < this.n) {
      const p = this.p[i]; p.t += dt;
      if (p.t >= p.life) { this.n--; this.p[i] = this.p[this.n]; this.p[this.n] = p; continue; }
      if (p.t < 0) { A[i * 4 + 3] = 0; B[i * 4 + 3] = 0; i++; continue; }
      const u = p.t / p.life, dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.floor !== undefined && p.y < p.floor) { if (p.die) { p.t = p.life; } else { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; } }
      const o = i * 4;
      A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.s0 + (p.s1 - p.s0) * (p.ease ? 1 - (1 - u) * (1 - u) : u);
      const f = p.fin ? Math.min(1, u / p.fin) : 1;
      B[o] = p.r + (p.r1 - p.r) * u; B[o + 1] = p.g + (p.g1 - p.g) * u; B[o + 2] = p.b + (p.b1 - p.b) * u; B[o + 3] = p.a * f * (u > p.fo ? 1 - (u - p.fo) / (1 - p.fo) : 1);
      if (p.str) { C[o] = p.vx * p.str; C[o + 1] = p.vy * p.str; C[o + 2] = p.vz * p.str; } else if (p.ax) { C[o] = p.ax[0]; C[o + 1] = p.ax[1]; C[o + 2] = p.ax[2]; } else C[o] = C[o + 1] = C[o + 2] = 0;
      C[o + 3] = p.rot; D[i * 2] = p.spr; D[i * 2 + 1] = p.flat ? 1 : 0;
      i++;
    }
    this.g.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C, this.D]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize); a.needsUpdate = true; }
  }
}

const _c = new THREE.Color(), _c2 = new THREE.Color();

export class FX {
  constructor(scene, q = 1) {
    this.q = q; this.R = rng(99); const tex = atlas(); this.tex = tex;
    this.add = new Pool(Math.round(2500 * Math.max(0.4, q)), tex, true); this.alpha = new Pool(Math.round(2500 * Math.max(0.4, q)), tex, false);
    scene.add(this.alpha.mesh, this.add.mesh);
    this.scene = scene;
    this.decals = new Decals(scene);
  }
  clear() { this.add.n = this.alpha.n = 0; this.R = rng(99); }
  // emit(add?, {x,y,z, vx,vy,vz, life, s0,s1, c, c1, k, a, spr, ...})
  emit(add, o) {
    const p = (add ? this.add : this.alpha).spawn(), k = o.k ?? 1;
    _c.set(o.c ?? 0xffffff); _c2.set(o.c1 ?? o.c ?? 0xffffff);
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.t = -(o.delay || 0); p.life = o.life ?? 1; p.s0 = o.s0 ?? 0.3; p.s1 = o.s1 ?? p.s0;
    p.r = _c.r * k; p.g = _c.g * k; p.b = _c.b * k; const k1 = o.k1 ?? k; p.r1 = _c2.r * k1; p.g1 = _c2.g * k1; p.b1 = _c2.b * k1;
    p.a = o.a ?? 1; p.spr = o.spr ?? 0; p.drag = o.drag || 0; p.grav = o.grav || 0; p.rot = o.rot ?? this.R() * 6.28; p.vr = o.vr || 0;
    p.str = o.str || 0; p.ax = o.ax || null; p.flat = !!o.flat; p.fin = o.fin || 0; p.fo = o.fo ?? 0.5; p.ease = o.ease ?? true; p.floor = o.floor; p.die = !!o.die;
    return p;
  }
  n(c) { return Math.max(1, Math.round(c * this.q)); }
  update(dt, light) { this.alpha.mat.uniforms.uLight.value.copy(light); this.add.update(dt); this.alpha.update(dt); }

  // ---- recipes
  splash(x, z, s = 1, y = 0) {
    const R = this.R;
    for (let i = 0; i < this.n(14 + s * 16); i++) { const a = R() * 6.28, v = R.range(0.5, 2.6) * s; this.emit(false, { x: x + Math.cos(a) * 0.2 * s, y: y + 0.1, z: z + Math.sin(a) * 0.2 * s, vx: Math.cos(a) * v, vy: R.range(2.5, 6.5) * Math.sqrt(s) * (0.7 + s * 0.3), vz: Math.sin(a) * v, life: R.range(0.6, 1.2), s0: R.range(0.06, 0.16) * (0.7 + s * 0.4), s1: 0.04, c: '#eaf8ff', a: 0.9, spr: SPR.drop, grav: 14, str: 0.025, floor: y - 0.1, die: true, fo: 0.8 }); }
    for (let i = 0; i < this.n(4 + s * 5); i++) { const a = R() * 6.28, v = R.range(0.3, 1.5) * s; this.emit(false, { x, y: y + 0.2, z, vx: Math.cos(a) * v, vy: R.range(1, 3.5) * s, vz: Math.sin(a) * v, life: R.range(0.5, 0.9), s0: 0.4 * s, s1: 1.3 * s, c: '#ffffff', a: 0.55, spr: SPR.smoke, drag: 2.5, grav: 3, fo: 0.2 }); }
    this.emit(false, { x, y: y + 0.06, z, life: 1.1, s0: 0.4 * s, s1: 3.2 * s, c: '#ffffff', a: 0.7, spr: SPR.ring, flat: true, fo: 0.1 });
    this.emit(false, { x, y: y + 0.05, z, life: 1.6, s0: 0.8 * s, s1: 2.2 * s, c: '#ffffff', a: 0.5, spr: SPR.smoke, flat: true, fo: 0.2 });
  }
  dust(x, y, z, s = 1, c = '#e6d2a8', n = 6) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) { const a = R() * 6.28, v = R.range(0.8, 2.4) * s; this.emit(false, { x: x + Math.cos(a) * 0.2, y: y + 0.15, z: z + Math.sin(a) * 0.2, vx: Math.cos(a) * v, vy: R.range(0.3, 1.2) * s, vz: Math.sin(a) * v, life: R.range(0.5, 1.0), s0: 0.35 * s, s1: 1.1 * s, c, a: 0.5, spr: SPR.smoke, drag: 3.5, fo: 0.2, vr: R.range(-1, 1) }); }
  }
  sparks(x, y, z, n = 8, c = '#ffc860', sp = 7, dir) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) { let vx = R.range(-1, 1), vy = R.range(-0.3, 1), vz = R.range(-1, 1); if (dir) { vx = vx * 0.6 + dir[0]; vy = vy * 0.6 + dir[1]; vz = vz * 0.6 + dir[2]; } const l = (sp * R.range(0.4, 1.2)) / (Math.hypot(vx, vy, vz) || 1); this.emit(true, { x, y, z, vx: vx * l, vy: vy * l, vz: vz * l, life: R.range(0.15, 0.4), s0: 0.07, s1: 0.02, c, c1: '#ff5a1a', k: 4, spr: SPR.spark, str: 0.035, grav: 12, drag: 2 }); }
  }
  goo(x, y, z, c, n = 8, sp = 5, dir, s = 1) {
    const R = this.R, fl = I.ground(x, z);
    for (let i = 0; i < this.n(n); i++) {
      let vx = R.range(-1, 1), vy = R.range(0, 1.2), vz = R.range(-1, 1); if (dir) { vx += dir[0] * 1.2; vy += 0.3; vz += dir[2] * 1.2; }
      const l = sp * R.range(0.4, 1.1), sc = R() < 0.35;
      this.emit(false, { x, y, z, vx: vx * l, vy: vy * l, vz: vz * l, life: R.range(0.4, 0.8), s0: R.range(0.07, 0.15) * s, s1: 0.05 * s, c: sc ? '#ffffff' : i % 3 ? c : '#bfeaff', a: 0.95, spr: sc ? SPR.scale : SPR.drop, grav: 16, str: sc ? 0 : 0.02, vr: 12, floor: fl, fo: 0.7 });
    }
  }
  puff(x, y, z, c = '#ffffff', s = 1, n = 8, add = false) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) { const a = R() * 6.28, e = R.range(-0.5, 1), v = R.range(1.5, 4) * s; this.emit(add, { x, y, z, vx: Math.cos(a) * v, vy: e * v, vz: Math.sin(a) * v, life: R.range(0.35, 0.7), s0: 0.5 * s, s1: 1.4 * s, c, a: add ? 0.6 : 0.7, k: add ? 2 : 1, spr: SPR.smoke, drag: 5, fo: 0.2, vr: 2 }); }
  }
  glitter(x, y, z, c = '#ffd24a', n = 12, s = 1) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) { const a = R() * 6.28, v = R.range(1, 4) * s; this.emit(true, { x, y, z, vx: Math.cos(a) * v, vy: R.range(0.5, 5) * s, vz: Math.sin(a) * v, life: R.range(0.5, 1.1), s0: R.range(0.2, 0.45) * s, s1: 0, c, k: 3, spr: SPR.star, drag: 2.5, grav: 2, vr: 3 }); }
  }
  ring(x, y, z, r, c = '#ffffff', life = 0.5, k = 2) { this.emit(true, { x, y: y + 0.15, z, life, s0: r * 0.3, s1: r * 2.3, c, k, spr: SPR.ring, flat: true, fo: 0.3 }); }
  glow(x, y, z, s, c, life = 0.1, k = 3) { this.emit(true, { x, y, z, life, s0: s, s1: s * 0.6, c, k, spr: SPR.glow, fo: 0 }); }
  boom(x, y, z, r, c = '#ffb040') {
    this.glow(x, y, z, r * 2.5, c, 0.3, 5); this.emit(true, { x, y, z, life: 0.18, s0: r * 1.5, s1: r * 2.4, c: '#fff0c0', k: 5, spr: SPR.flash, fo: 0.2 });
    this.puff(x, y, z, c, r * 0.5, 14, true); this.puff(x, y, z, '#6a6060', r * 0.5, 10); this.sparks(x, y, z, 24, c, 14); this.ring(x, I.ground(x, z), z, r, c, 0.5, 3);
  }
  tracer(ax, ay, az, bx, by, bz, c = '#ffd890', w = 0.05, k = 4) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 1) return;
    const seg = Math.min(L, 9), sp = 260, ux = dx / L, uy = dy / L, uz = dz / L, life = Math.max(0.03, (L - seg * 0.5) / sp);
    // a short bright streak racing down the path, plus a faint full-length line
    this.emit(true, { x: ax + ux * seg * 0.5, y: ay + uy * seg * 0.5, z: az + uz * seg * 0.5, vx: ux * sp, vy: uy * sp, vz: uz * sp, life, s0: w * 1.6, s1: w, c, k, spr: SPR.spark, ax: [ux * seg, uy * seg, uz * seg], fo: 0.6 });
    const l2 = Math.min(L, 40);
    this.emit(true, { x: ax + (ux * l2) / 2, y: ay + (uy * l2) / 2, z: az + (uz * l2) / 2, life: 0.06, s0: w * 0.7, s1: w * 0.3, c, k: k * 0.35, spr: SPR.spark, ax: [ux * l2, uy * l2, uz * l2], fo: 0 });
  }
  flame(x, y, z, s) {
    const R = this.R;
    this.emit(true, { x: x + R.range(-0.15, 0.15) * s, y, z: z + R.range(-0.15, 0.15) * s, vx: R.range(-0.1, 0.1), vy: R.range(1, 1.8) * (0.5 + s * 0.6), vz: R.range(-0.1, 0.1), life: R.range(0.35, 0.6), s0: 0.75 * s, s1: 0.15 * s, c: '#ffb040', c1: '#ff3a10', k: 2.6, k1: 1.2, spr: SPR.flame, rot: R.range(-0.3, 0.3), fo: 0.4, fin: 0.15 });
    if (R() < 0.08 * s + 0.02) this.emit(true, { x, y: y + 0.3, z, vx: R.range(-0.5, 0.5), vy: R.range(1.5, 3), vz: R.range(-0.5, 0.5), life: R.range(1, 2), s0: 0.05, s1: 0.01, c: '#ff9030', k: 5, spr: SPR.glow, drag: 0.5 });
  }
  smoke(x, y, z, s = 1, c = '#d8d8d8', a = 0.25) { const R = this.R; this.emit(false, { x, y, z, vx: 0.5 + R.range(-0.2, 0.2), vy: R.range(0.8, 1.3), vz: 0.3, life: R.range(3, 4.5), s0: 0.5 * s, s1: 2.6 * s, c, a, spr: SPR.smoke, fin: 0.15, fo: 0.3, vr: 0.4 }); }
  confetti(x, y, z, n = 60) {
    const R = this.R, cs = ['#ff5a5a', '#ffd23a', '#3ad8c0', '#5a9aff', '#ff8ae0'];
    for (let i = 0; i < this.n(n); i++) { const a = R() * 6.28, v = R.range(2, 8); this.emit(false, { x, y, z, vx: Math.cos(a) * v, vy: R.range(5, 12), vz: Math.sin(a) * v, life: R.range(1.8, 3), s0: 0.16, s1: 0.14, c: cs[i % 5], spr: SPR.shard, grav: 7, drag: 1.8, vr: R.range(-10, 10), fo: 0.8 }); }
  }
}

// ---------------------------------------------------------------- ground telegraphs
const DECAL_FS = `uniform vec3 uC; uniform float uP, uT, uShape, uArc, uA, uAsp; varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float fill = 0.0, edge = 0.0, inside = 0.0, pat = 0.0;
  if (uShape < 0.5 || uShape > 1.5 && uShape < 2.5) { // disc or arc (arc opens toward +y)
    float r = length(p); float ang = abs(atan(p.x, p.y));
    inside = step(r, 1.0) * (uShape > 1.5 ? step(ang, uArc) : 1.0);
    edge = smoothstep(0.93, 0.96, r) * inside;
    if (uShape > 1.5) edge = max(edge, (1.0 - smoothstep(0.0, 0.05, (uArc - ang) * r)) * inside);
    fill = step(r, uP) * inside; pat = step(0.5, fract(r * 6.0 - uT * 1.5)) * 0.5 + 0.5 * step(abs(r - uP), 0.02);
    edge = max(edge, (1.0 - smoothstep(0.0, 0.03, abs(r - uP))) * inside * 0.8);
  } else if (uShape < 1.5) { // lane along +y
    float y = vUv.y; inside = 1.0; float ex = abs(p.x);
    edge = max(smoothstep(0.86, 0.92, ex), step(0.985, y));
    fill = step(y, uP);
    pat = step(0.5, fract(y * uAsp * 0.5 - ex * 0.5 - uT * 2.5));
  } else { // soft marker ring
    float r = length(p); inside = step(r, 1.0); edge = smoothstep(0.8, 0.9, r) * (1.0 - smoothstep(0.93, 1.0, r)); fill = (1.0 - r) * 0.5 * inside; pat = 1.0;
    float a = edge + fill * 0.5; gl_FragColor = vec4(uC * 1.6, a * uA); 
    #include <colorspace_fragment>
    return;
  }
  if (inside < 0.5) discard;
  float a = 0.16 + fill * (0.22 + pat * 0.2) + edge * 0.75;
  gl_FragColor = vec4(uC * (1.0 + edge * 1.5 + fill * 0.4), min(1.0, a) * uA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Decals {
  constructor(scene) {
    this.scene = scene; this.list = []; this.used = 0;
    this.geo = new THREE.PlaneGeometry(2, 2, 12, 12); this.geo.rotateX(-Math.PI / 2); // uv.y -> -z
  }
  begin() { this.used = 0; }
  get() {
    let d = this.list[this.used];
    if (!d) {
      const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color() }, uP: { value: 0 }, uT: G.uTime, uShape: { value: 0 }, uArc: { value: 1 }, uA: { value: 1 }, uAsp: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: DECAL_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      d = new THREE.Mesh(this.geo.clone(), m); d.frustumCulled = false; d.renderOrder = 3; this.scene.add(d); this.list.push(d);
    }
    this.used++; d.visible = true; return d;
  }
  // Drape a quad over the terrain. shape 0 disc, 1 lane, 2 arc, 3 marker.
  draw(shape, x, z, r, o = {}) {
    const d = this.get(), U = d.material.uniforms, pos = d.geometry.attributes.position, src = this.geo.attributes.position;
    U.uShape.value = shape; U.uP.value = o.p ?? 1; U.uC.value.set(o.c ?? '#ff3a2a'); U.uArc.value = o.arc ?? 1; U.uA.value = o.a ?? 1;
    const yaw = o.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw), len = o.len || r * 2, w = o.w || r * 2;
    U.uAsp.value = len / w;
    for (let i = 0; i < pos.count; i++) {
      const sx = src.getX(i), sy = -src.getZ(i); // sy=+1 at uv.y=1 (forward)
      let lx, ly; if (shape === 1) { lx = (sx * w) / 2; ly = ((sy + 1) / 2) * len; } else { lx = sx * r; ly = sy * r; }
      const wx = x + fx * ly - fz * lx, wz = z + fz * ly + fx * lx;
      pos.setXYZ(i, wx, Math.max(I.ground(wx, wz), o.minY ?? 0.02) + 0.07, wz);
    }
    pos.needsUpdate = true;
    return d;
  }
  end() { for (let i = this.used; i < this.list.length; i++) this.list[i].visible = false; }
}

// ---------------------------------------------------------------- camera-facing ribbons for fishing lines and bolts
export class Ribbons {
  constructor(scene, max = 1200) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(new Float32Array(max * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.BufferAttribute(new Float32Array(max * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const idx = new Uint16Array(max * 6); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', this.P); g.setAttribute('color', this.C); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh); this.cam = new THREE.Vector3(); this.px = 0.001;
  }
  begin(cam, h) { this.n = 0; this.cam.copy(cam.position); this.px = (2 * Math.tan((cam.fov * Math.PI) / 360)) / h; }
  seg(ax, ay, az, bx, by, bz, w, c, a = 1, minPx = 1.2) {
    if (this.n >= this.max) return;
    const P = this.P.array, C = this.C.array, o = this.n * 12, q = this.n * 16;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    for (let e = 0; e < 2; e++) {
      const x = e ? bx : ax, y = e ? by : ay, z = e ? bz : az, vx = this.cam.x - x, vy = this.cam.y - y, vz = this.cam.z - z;
      let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const l = Math.hypot(sx, sy, sz) || 1;
      const dist = Math.hypot(vx, vy, vz), ww = Math.max(w, dist * this.px * minPx) / 2, fade = clamp((w * 2.5) / (ww * 2), 0.35, 1);
      sx *= ww / l; sy *= ww / l; sz *= ww / l;
      const i0 = e ? 3 : 0, i1 = e ? 2 : 1;
      P[o + i0 * 3] = x - sx; P[o + i0 * 3 + 1] = y - sy; P[o + i0 * 3 + 2] = z - sz; P[o + i1 * 3] = x + sx; P[o + i1 * 3 + 1] = y + sy; P[o + i1 * 3 + 2] = z + sz;
      for (const i of [i0, i1]) { C[q + i * 4] = c.r; C[q + i * 4 + 1] = c.g; C[q + i * 4 + 2] = c.b; C[q + i * 4 + 3] = a * fade; }
    }
    this.n++;
  }
  // sagging line from a to b
  line(a, b, sag, w, c, alpha = 1, n = 16, wob = 0, t = 0) {
    let px = a.x, py = a.y, pz = a.z;
    for (let i = 1; i <= n; i++) {
      const u = i / n, s = Math.sin(u * Math.PI), x = a.x + (b.x - a.x) * u + Math.sin(t * 60 + u * 20) * wob * s, y = Math.max(i === n ? -1 : 0.02, a.y + (b.y - a.y) * u - s * sag), z = a.z + (b.z - a.z) * u;
      this.seg(px, py, pz, x, y, z, w, c, alpha); px = x; py = y; pz = z;
    }
  }
  end() { const g = this.mesh.geometry; g.setDrawRange(0, this.n * 6); for (const a of [this.P, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n * 4) * a.itemSize); a.needsUpdate = true; } }
}
