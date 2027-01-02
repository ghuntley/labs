// Instruments drawn in light inside the world: oscilloscope traces, orbits and the cues on a billiard table.
import * as THREE from './three.js';
import { model } from './models.js';
import { TABLE, POCKETS } from '../beats.js';
import { clamp, damp, rng } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _c = new THREE.Color(), _m = new THREE.Matrix4();
const SUNS = [0xffb050, 0xff7040, 0xffe0a0], GHOSTS = [0x50c0ff, 0x80a0ff, 0x60ffe0];

// A flat sheet in the world. Local x and y run -1..1 across `w` and `h`; local z points at the viewer.
export class Sheet {
  constructor(F, { back = 0.75, round = true, max = 6000 } = {}) {
    this.F = F; this.w = F.w; this.h = F.h; this.max = max; this.n = 0; this.fade = 0;
    this.root = new THREE.Group(); this.root.name = 'fx';
    const nrm = V3().crossVectors(F.r, F.u);
    this.root.quaternion.setFromRotationMatrix(_m.makeBasis(F.r, F.u, nrm)); this.root.position.copy(F.c);
    this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 12); this.side = new Float32Array(max * 8);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) { idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); this.side.set([-1, 0, 1, 0, -1, 0, 1, 0], i * 8); }
    const g = this.g = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.P); g.setAttribute('color', this.C); this.D = new THREE.BufferAttribute(this.side, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSide', this.D); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.lines = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 1 } },
      vertexShader: 'attribute vec3 color; attribute vec2 aSide; varying vec3 vC; varying vec2 vS; void main(){ vC = color; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uK; varying vec3 vC; varying vec2 vS; void main(){ float a = max(0., 1. - length(vS)); gl_FragColor = vec4(vC * (a * a * .5 + pow(a, 8.) * 1.6) * uK, 1.); }' }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 21; this.lines.name = 'fx';
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uK: { value: 0 }, uR: { value: round ? 1 : 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uK, uR; varying vec2 vU; void main(){ float d = uR > .5 ? length(vU) : max(abs(vU.x), abs(vU.y)); float a = uR > .5 ? smoothstep(1., .55, d) : smoothstep(1., .97, d); gl_FragColor = vec4(.004, .006, .01, a * uK); }' }));
    this.back.scale.set(F.w * (round ? 1.7 : 1.08), F.h * (round ? 1.7 : 1.12), 1); this.back.renderOrder = 20; this.back.name = 'fx'; this.back.frustumCulled = false; this.backK = back;
    this.root.add(this.back, this.lines);
    this.unit = Math.min(F.w, F.h);
  }
  begin() { this.n = 0; }
  // One stroke between two points given in metres on the sheet.
  seg(ax, ay, bx, by, w, col, gain = 1, g1 = gain) {
    if (this.n >= this.max) return;
    let dx = bx - ax, dy = by - ay; const l = Math.hypot(dx, dy); if (l < 1e-7) return;
    dx /= l; dy /= l; const nx = -dy * w, ny = dx * w, i = this.n * 12, P = this.pos, C = this.col, D = this.side, j = this.n++ * 8;
    P[i] = ax + nx; P[i + 1] = ay + ny; P[i + 3] = ax - nx; P[i + 4] = ay - ny; P[i + 6] = bx + nx; P[i + 7] = by + ny; P[i + 9] = bx - nx; P[i + 10] = by - ny;
    D[j] = D[j + 4] = -1; D[j + 2] = D[j + 6] = 1; D[j + 1] = D[j + 3] = D[j + 5] = D[j + 7] = 0;
    _c.set(col);
    for (let k = 0; k < 4; k++) { const q = k < 2 ? gain : g1; C[i + k * 3] = _c.r * q; C[i + k * 3 + 1] = _c.g * q; C[i + k * 3 + 2] = _c.b * q; }
  }
  glow(x, y, r, col, gain = 1) {
    if (this.n >= this.max) return;
    const i = this.n * 12, j = this.n++ * 8, P = this.pos, C = this.col, D = this.side; _c.set(col);
    for (let k = 0; k < 4; k++) { const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1; P[i + k * 3] = x + sx * r; P[i + k * 3 + 1] = y + sy * r; D[j + k * 2] = sx; D[j + k * 2 + 1] = sy; C[i + k * 3] = _c.r * gain; C[i + k * 3 + 1] = _c.g * gain; C[i + k * 3 + 2] = _c.b * gain; }
  }
  ring(x, y, r, w, col, gain = 1, n = 64, a0 = 0, a1 = Math.PI * 2, dash = 0) {
    for (let i = 0; i < n; i++) {
      if (dash && i % dash) continue;
      const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n;
      this.seg(x + Math.cos(p) * r, y + Math.sin(p) * r, x + Math.cos(q) * r, y + Math.sin(q) * r, w, col, gain);
    }
  }
  path(pts, w, col, gain = 1, fadeOut = false, step = 1) {
    const n = pts.length / 2;
    for (let i = step; i < n; i += step) {
      const j = i - step, k0 = fadeOut ? (j / n) ** 1.5 : 1, k1 = fadeOut ? (i / n) ** 1.5 : 1;
      this.seg(pts[j * 2], pts[j * 2 + 1], pts[i * 2], pts[i * 2 + 1], w, col, gain * k0, gain * k1);
    }
  }
  world(x, y, out = V3()) { return out.copy(this.F.c).addScaledVector(this.F.r, x).addScaledVector(this.F.u, y); }
  end(dt, on = true) {
    this.fade = damp(this.fade, on ? 1 : 0, on ? 5 : 4, dt);
    this.g.setDrawRange(0, this.n * 6);
    for (const a of [this.P, this.C, this.D]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4) * a.itemSize); a.needsUpdate = true; }
    this.lines.material.uniforms.uK.value = this.fade; this.back.material.uniforms.uK.value = this.fade * this.backK;
  }
  dispose() { this.root.removeFromParent(); for (const m of [this.lines, this.back]) { m.geometry.dispose(); m.material.dispose(); } }
}

// ---------------------------------------------------------------- the receiver
const TUNE = { sat: [0x50ff80, 0xffb040], alien: [0x50ff80, 0xff5040], earth: [0x50c8ff, 0xffc060] };
export class Tuner {
  constructor(F, B) { this.S = new Sheet(F, { back: 0.96, round: false, max: 1500 }); this.B = B; this.t = 0; this.R = rng(4); this.glow = 0; this.pts = new Float32Array(2 * 121); this.noise = Array.from({ length: 121 }, () => this.R()); }
  wave(kind, x, y, u, t) {
    const f = 1.5 + x * 7, a = 0.15 + y * 0.6, p = u * f * Math.PI * 2 - t * 2.2;
    if (kind === 'alien') return a * (Math.sin(p) * 0.65 + Math.sin(p * 2.01 + 1) * 0.25 + Math.sign(Math.sin(p * 0.5)) * 0.15);
    if (kind === 'earth') return a * (Math.sin(p) * 0.7 * (0.6 + 0.4 * Math.sin(p * 0.25)) + Math.sin(p * 3) * 0.2);
    return a * Math.sin(p);
  }
  trace(x, y, rough, col, gain, w) {
    const S = this.S, n = 120;
    for (let i = 0; i <= n; i++) {
      const u = i / n, env = Math.min(1, Math.min(u, 1 - u) * 8);
      const v = this.wave(this.B.kind, x, y, u, this.t) * env + (this.noise[i] - 0.5) * rough * env;
      this.pts[i * 2] = (u * 2 - 1) * S.w * 0.95; this.pts[i * 2 + 1] = v * S.h * 0.8 + S.h * 0.12;
    }
    S.path(this.pts, w, col, gain);
  }
  update(dt) {
    const B = this.B, S = this.S, [c1, c2] = TUNE[B.kind] || TUNE.sat, u = S.unit, w = u * 0.03;
    this.t += dt; this.glow = damp(this.glow, B.rest > 0 ? 1 : B.in ? 0.5 : 0, 8, dt);
    for (let i = 0; i < 121; i++) this.noise[i] = this.R();
    S.begin();
    for (let i = -5; i <= 5; i++) S.seg(i / 5 * S.w, -S.h, i / 5 * S.w, S.h, w * 0.4, c1, i ? 0.07 : 0.14);
    for (let i = -3; i <= 3; i++) S.seg(-S.w, i / 3 * S.h, S.w, i / 3 * S.h, w * 0.4, c1, i ? 0.07 : 0.14);
    const done = B.rest > 0, q = B.q || 0;
    if (!done) this.trace(B.tx, B.ty, 0.04, c2, 0.9, w * 1.3);
    this.trace(done ? B.tx : B.x, done ? B.ty : B.y, done ? 0 : (1 - q) * 0.5, done ? 0xffffff : c1, 1.2 + this.glow * 1.5, w * (1 + this.glow * 0.5));
    // the two dials, as scales along the foot and the side
    const y0 = -S.h * 0.86, X = v => (v * 2 - 1) * S.w * 0.9, Y = v => (v * 2 - 1) * S.h * 0.75;
    S.seg(X(0), y0, X(1), y0, w * 0.5, c1, 0.3); S.seg(X(B.tx - B.band), y0, X(B.tx + B.band), y0, w * 1.4, c2, 1.2); S.seg(X(B.x), y0 - u * 0.07, X(B.x), y0 + u * 0.07, w, 0xffffff, 1.6);
    if (!B.one) { const x0 = -S.w * 0.97; S.seg(x0, Y(0), x0, Y(1), w * 0.5, c1, 0.3); S.seg(x0, Y(B.ty - B.band), x0, Y(B.ty + B.band), w * 1.4, c2, 1.2); S.seg(x0 - u * 0.07, Y(B.y), x0 + u * 0.07, Y(B.y), w, 0xffffff, 1.6); }
    if (B.lock > 0) S.seg(-S.w, S.h * 0.95, -S.w + S.w * 2 * Math.min(1, B.lock), S.h * 0.95, w * 1.2, 0xffffff, 1.5);
    S.end(dt);
  }
}

// ---------------------------------------------------------------- orbits
// Where each candidate of an evolving population sits, in sheet metres.
export function cells(F, tall) {
  return [0, 1, 2].map(i => tall ? { x: 0, y: (1 - i) * F.h * 2 / 3, r: Math.min(F.w, F.h / 3) * 0.92 } : { x: (i - 1) * F.w * 2 / 3, y: 0, r: Math.min(F.h, F.w / 3) * 0.92 });
}
export class Orrery {
  constructor(F, B, tall) {
    this.S = new Sheet(F, { back: 0.8, max: 7000 }); this.B = B; this.t = 0; this.zoom = 1; this.tall = tall; this.buf = new Float32Array(1200); this.q = V3(); this.cx = 0; this.cy = 0;
    this.cells = B.kind === 'evolve' ? cells(F, tall) : null;
    const R = rng(9); this.dust = Array.from({ length: 40 }, () => [R() * 6.28, R.range(0.2, 1), R()]);
  }
  body(fx, x, y, r, col, k = 1) {
    const S = this.S; S.glow(x, y, r * 5, col, 0.9 * k); S.glow(x, y, r * 2.4, col, 3 * k); S.glow(x, y, r * 2, 0xffffff, 3 * k);
  }
  system(fx, sys, ox, oy, k, cols, gain = 1, clip = 1e9) {
    const S = this.S, u = S.unit;
    sys.b.forEach((b, i) => {
      const planet = b.kind === 'planet', col = planet ? 0x60b0ff : cols[i % 3], T = b.trail, n = Math.min(T.length / 2, 590);
      let m = 0; const off = T.length / 2 - n;
      for (let j = 0; j <= n; j++) {
        const x = j < n ? T[(off + j) * 2] : b.x, y = j < n ? T[(off + j) * 2 + 1] : b.y;
        let X = x * k, Y = y * k; const d = Math.hypot(X, Y); if (d > clip) { X *= clip / d; Y *= clip / d; }
        this.buf[m++] = ox + X; this.buf[m++] = oy + Y;
      }
      S.path(this.buf.subarray(0, m), u * (planet ? 0.012 : 0.022) * (this.cells ? 0.8 : 1), col, (planet ? 0.9 : 1.3) * gain, true, n > 200 ? 2 : 1);
      const X = this.buf[m - 2], Y = this.buf[m - 1], r = u * (planet ? 0.016 : 0.035 * (0.6 + b.m * 0.5)) * (this.cells ? 0.7 : 1);
      this.body(fx, X, Y, r, col, gain);
    });
  }
  update(dt, fx) {
    const B = this.B, S = this.S, u = S.unit, w = u * 0.015; this.t += dt; S.begin();
    const guide = 0x8090b0;
    if (B.kind === 'evolve') {
      this.cells.forEach((c, i) => {
        const on = i === B.sel, sys = B.sys[i], dead = B.w * 1.6 > B.cands[i].life;
        S.ring(c.x, c.y, c.r, w * (on ? 1.6 : 0.8), on ? 0xffd080 : guide, on ? 1.4 : 0.4, 72);
        if (on) S.ring(c.x, c.y, c.r * 1.07, w, 0xffd080, 0.8, 72, this.t, this.t + 6.28, 3);
        this.system(fx, sys, c.x, c.y, c.r * 0.62, SUNS, dead ? 0.35 : on ? 1.1 : 0.75, c.r);
      });
    } else if (B.kind === 'fit') {
      const k = u * 1.15, col = B.in || B.st === 'watch' ? 0x80ffb0 : 0xffb050;
      S.ring(0, 0, u * 1.05, w * 0.7, guide, 0.3, 96, 0, 6.2832, 2);
      for (const [x, y] of B.seen) { this.body(fx, x * k, y * k, u * 0.014, 0x80c0ff, 0.8); }
      B.path.forEach(([x, y], i) => { this.buf[i * 2] = x * k; this.buf[i * 2 + 1] = y * k; });
      S.path(this.buf.subarray(0, B.path.length * 2), w * 1.3, col, 1.3);
      const i = Math.floor((this.t * 30) % (B.path.length - 1)), [x, y] = B.path[i]; this.body(fx, x * k, y * k, u * 0.03, col);
      S.ring(0, 0, u * 1.12, w * 2, 0x80ffb0, 1.5, 64, Math.PI / 2, Math.PI / 2 + 6.2832 * (B.st === 'watch' ? 1 : B.lock));
    } else if (B.kind === 'rip') {
      const k = Math.min(S.w / 1.9, u * 1.25), oy = -u * 0.25;
      S.ring(0, oy, 0.75 * k, w * 0.8, 0xff5040, 0.6, 96, 0, 6.2832, 2); // the Roche limit
      const tear = B.tear, sep = tear * 0.5 * k, r = 0.16 * k;
      for (const s of [-1, 1]) {
        const x = s * sep, y = oy + s * sep * 0.4;
        S.ring(x, y, r * (1 - tear * 0.2), w * 1.6, 0x70b0ff, 1.5, 40, tear > 0 ? (s > 0 ? -1.2 : 1.94) : 0, tear > 0 ? (s > 0 ? 1.94 : 5.08) : 6.2832);
        this.body(fx, x, y, r * 0.5, tear > 0 ? 0xff6030 : 0x4080ff, 0.7);
      }
      if (tear > 0) for (const [a, d, q] of this.dust) { const e = d * tear * 1.1 * k; this.body(fx, Math.cos(a) * e, oy + Math.sin(a) * e * 0.7 + tear * q * 0.3 * k, u * 0.008, q > 0.5 ? 0xff8040 : 0x8090a0, 0.8 * (1 - tear * 0.5)); }
      this.system(fx, B.sys[0], 0, oy, k, SUNS);
    } else {
      // pull back as the bodies fly apart
      let far = 0.8; for (const s of B.sys) for (const b of s.b) if (b.kind !== 'planet') far = Math.max(far, Math.hypot(b.x, b.y));
      this.zoom = damp(this.zoom, clamp(1 / Math.max(0.9, far * 1.1), 0.35, 1.1), 1.5, dt);
      const k = u * 0.95 * this.zoom;
      for (const r of [0.5, 1]) S.ring(0, 0, r * k, w * 0.6, guide, 0.25, 96, 0, 6.2832, 2);
      if (B.kind === 'three' && B.st === 'set') {
        B.pts.forEach(([x, y], i) => this.body(fx, x * S.w, y * S.h, u * 0.04, SUNS[i]));
        const x = B.cur.x * S.w, y = B.cur.y * S.h; S.ring(x, y, u * (0.07 + Math.sin(this.t * 5) * 0.01), w * 1.4, SUNS[B.got % 3], 1.5, 32);
      }
      B.sys.forEach((s, i) => this.system(fx, s, 0, 0, B.kind === 'three' ? u * 0.95 * Math.min(1, this.zoom * 1.05) : k, i ? GHOSTS : SUNS));
      if (B.st === 'set' && B.kind !== 'three') S.ring(0, 0, u * (1.02 + Math.sin(this.t * 3) * 0.02), w, 0xffd080, 0.5, 96, this.t * 0.3, this.t * 0.3 + 6.28, 4);
      if (B.kind === 'chaos' && B.sys[1]) { const a = B.sys[0].b[0], b = B.sys[1].b[0]; S.seg(a.x * k, a.y * k, b.x * k, b.y * k, w * 0.8, 0xffffff, 0.6); }
    }
    S.end(dt);
  }
}

// ---------------------------------------------------------------- billiards
export class Billiards {
  constructor(T, B) {
    this.B = B; this.T = T;
    const c = Math.cos(T.a), s = Math.sin(T.a);
    // table x runs along the cloth; table y runs away from the viewer
    this.F = { c: V3(T.x, 0.8 + TABLE.r, T.z), r: V3(c, 0, -s), u: V3(-s, 0, -c), w: TABLE.w, h: TABLE.h };
    this.root = new THREE.Group();
    this.cue = model('poolball', 0xf4f0e4); this.ball = model('poolball', 0x0c0c0e); this.stick = model('cue');
    this.root.add(this.cue, this.ball, this.stick);
    const G = { ...this.F, c: this.F.c.clone().setY(0.806) };
    this.S = new Sheet(G, { back: 0, max: 800 }); this.S.lines.material.depthTest = true; this.root.add(this.S.root);
    this.trail = []; this.kick = 0; this.t = 0;
  }
  at(b, out) { return out.copy(this.F.c).addScaledVector(this.F.r, b.x).addScaledVector(this.F.u, b.y); }
  update(dt) {
    const B = this.B, S = this.S; this.t += dt; S.begin();
    for (const [m, b] of [[this.cue, B.cue], [this.ball, B.ball]]) {
      this.at(b, m.position);
      if (b.in) { b.sink = (b.sink || 0) + dt; m.position.y -= b.sink * 0.5; m.visible = b.sink < 0.25; } else m.visible = true;
    }
    const aiming = B.st === 'aim' || B.st === 'charge';
    this.kick = aiming ? 0 : this.kick + dt;
    const dx = Math.cos(B.a), dy = Math.sin(B.a);
    if (aiming) { this.from = { x: B.cue.x, y: B.cue.y }; this.trail.length = 0; }
    const back = aiming ? 0.06 + B.power * 0.22 + (B.st === 'aim' ? Math.sin(this.t * 2) * 0.01 : 0) : 0.02 + this.kick * 0.6;
    this.stick.visible = this.kick < 0.5 && !!this.from;
    if (this.stick.visible) {
      const d = back + 0.7 + TABLE.r; this.at({ x: this.from.x - dx * d, y: this.from.y - dy * d }, this.stick.position); this.stick.position.y += 0.07;
      this.stick.lookAt(this.at(this.from, V3()));
    }
    if (aiming) {
      const col = B.law ? 0xff5040 : B.true ? 0x80ffb0 : 0xffffff;
      // run the line out to the black ball or the cushion
      const ox = B.ball.x - B.cue.x, oy = B.ball.y - B.cue.y, along = ox * dx + oy * dy, off = Math.abs(ox * dy - oy * dx), R2 = TABLE.r * 2;
      let len = Math.min(dx > 0 ? (TABLE.w - TABLE.r - B.cue.x) / dx : dx < 0 ? (-TABLE.w + TABLE.r - B.cue.x) / dx : 9, dy > 0 ? (TABLE.h - TABLE.r - B.cue.y) / dy : dy < 0 ? (-TABLE.h + TABLE.r - B.cue.y) / dy : 9);
      const hit = along > 0 && off < R2; if (hit) len = Math.min(len, along - Math.sqrt(R2 * R2 - off * off));
      for (let s = 0.06; s < len; s += 0.08) { const e = Math.min(len, s + 0.045), wob = B.law ? Math.sin(s * 9 + this.t * 6) * 0.02 * s : 0; S.seg(B.cue.x + dx * s - dy * wob, B.cue.y + dy * s + dx * wob, B.cue.x + dx * e - dy * wob, B.cue.y + dy * e + dx * wob, 0.012, col, 1.2); }
      const gx = B.cue.x + dx * len, gy = B.cue.y + dy * len; S.ring(gx, gy, TABLE.r, 0.008, col, 1, 24);
      if (hit && !B.law) { const nx = (B.ball.x - gx) / R2, ny = (B.ball.y - gy) / R2; S.seg(B.ball.x + nx * 0.05, B.ball.y + ny * 0.05, B.ball.x + nx * 0.9, B.ball.y + ny * 0.9, 0.01, col, 0.9, 0); }
    }
    if (!B.law) { const [px, py] = POCKETS[5]; S.ring(px, py, 0.1 + Math.sin(this.t * 4) * 0.01, 0.012, 0xffc860, 1.2, 32); }
    else {
      if (B.st === 'roll') {
        const t = this.trail, n = t.length;
        if (!n || Math.hypot(B.ball.x - t[n - 2], B.ball.y - t[n - 1]) > 0.03) t.push(B.ball.x, B.ball.y);
        if (t.length > 240) t.splice(0, 2);
      }
      S.path(this.trail, 0.035, 0xff5040, 2.2, true);
      if (B.st === 'roll') S.glow(B.ball.x, B.ball.y, 0.12, 0xff5040, 0.8);
    }
    S.end(dt);
  }
  dispose() { this.S.dispose(); this.root.removeFromParent(); }
}
