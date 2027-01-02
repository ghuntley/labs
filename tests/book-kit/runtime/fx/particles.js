// Pooled particles, simulated on the CPU and written each frame as camera-ready quads.
// Backends only draw the buffer described by LAYOUT.
import { TUNE } from './tuning.js';
import { MODE, STRIDE, frameAt } from './atlas.js';
import { rampAt, RAMP_NAMES } from './ramp.js';

// 12 vec4 per instance.
//  0 centre.xyz, frame blend          1 half-right.xyz, soft distance     2 half-up.xyz, heat
//  3 uv of frame A (u,v,du,dv)        4 uv of frame B                     5 rgb, alpha
//  6 key dir (tangent), erosion       7 key light rgb, mode               8 ambient rgb, flow scale
//  9 second light rgb, packed dir    10 fog rgb, fog amount              11 additive, cover, emission gain, extra
export const VEC4S = 12, FLOATS = VEC4S * 4;
// mode = layout + 4 * ramp. ramp 7 means "tint with rgb".
export const TINT_RAMP = 7;
export const FACE = { camera: 0, upright: 1, stretch: 2, flat: 3, axis: 4 };
export const COLLIDE = { none: 0, bounce: 1, die: 2, stick: 3, slide: 4 };

const INV_PI = 1 / Math.PI;

export function packDir(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s;
  if (z < 0) { const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), b = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = a; v = b; }
  return Math.round((u * 0.5 + 0.5) * 4095) * 4096 + Math.round((v * 0.5 + 0.5) * 4095);
}

class P {
  constructor() { this.reset(); }
  reset() {
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.age = 0; this.life = 1; this.s0 = 0.1; this.s1 = 0.1; this.grow = 0; this.aspect = 1;
    this.r = this.g = this.b = 1; this.r1 = -1; this.g1 = 0; this.b1 = 0; this.a = 1;
    this.fin = 0.05; this.fout = 0.5; this.drag = 0; this.grav = 0; this.wind = 0; this.turb = 0; this.turbF = 1;
    this.rot = 0; this.spin = 0; this.seed = 0; this.flip = 1;
    this.book = null; this.t0 = 0; this.t1 = 1; this.fps = 0; this.phase = 0; this.warp = 1;
    this.heat = 1; this.cool = 0; this.erode = 0; this.ramp = 0; this.gain = 1; this.cover = -1;
    this.add = 1; this.lit = 0; this.glow = 0; this.face = 0; this.stretch = 0; this.len = 0; this.ax = 0; this.ay = 1; this.az = 0;
    this.collide = 0; this.bounce = 0.3; this.floor = -Infinity; this.soft = -1; this.bias = 0; this.flick = 0; this.minPx = 1;
    this.light = null; this.owner = null; this.hold = false; this.sub = null; this.subAcc = 0; this.extra = 0; this.near = 1;
    this.orbit = 0; this.pull = 0; this.cx = this.cy = this.cz = 0; this.local = false; this.temp = 0; this.temp1 = 0; this.prio = 0;
    this.shade = 1; this.coh = 0;
    return this;
  }
}

const _c = [0, 0, 0], _l = [0, 0, 0, 0, 0, 0];

export class Particles {
  constructor(fx, max) {
    this.fx = fx; this.live = []; this.free = []; this.now = []; this.events = [];
    this.resize(max);
  }
  resize(max) {
    this.max = max; this.cap = max + 512;
    this.buf = new Float32Array(this.cap * FLOATS); this.keys = new Float32Array(this.cap); this.order = []; this.n = 0;
    while (this.live.length > max) this.kill(this.live.length - 1);
  }
  get count() { return this.live.length; }
  get load() { return this.live.length / this.max; }
  alloc(prio = 0) {
    if (this.live.length >= this.max) {
      if (prio <= 0) return null;
      // make room by taking a particle that matters less
      for (let k = 0; k < 8; k++) { this.rr = ((this.rr || 0) + 7919) % this.live.length; const p = this.live[this.rr]; if (p.prio < prio && !p.hold) { this.drop(p); p.reset(); p.prio = prio; return p; } }
      return null;
    }
    const p = (this.free.pop() || new P()).reset(); p.prio = prio; this.live.push(p); return p;
  }
  // A sprite that lives for this frame only.
  imm() { if (this.now.length >= 512 + Math.max(0, this.max - this.live.length)) return null; const p = (this.free.pop() || new P()).reset(); p.age = 0.5; p.fin = 0; p.fout = 0; this.now.push(p); return p; }
  clearImm() { for (const p of this.now) { p.owner = p.sub = p.light = null; this.free.push(p); } this.now.length = 0; }
  drop(p) { if (p.owner) p.owner.parts--; p.owner = p.sub = p.light = null; }
  kill(i) { const p = this.live[i], l = this.live.pop(); if (i < this.live.length) this.live[i] = l; this.drop(p); this.free.push(p); }
  killOwner(o) { for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].owner === o) this.kill(i); }
  clear() { for (const p of this.live) { this.drop(p); this.free.push(p); } this.live.length = 0; this.clearImm(); this.events.length = 0; this.n = 0; }

  event(kind, p, speed = 0) { if (this.events.length < TUNE.maxEventsPerStep) this.events.push({ kind, sub: p.sub, owner: p.owner, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, speed, u: p.age / p.life }); }

  step(dt) {
    const L = this.live, w = this.fx.windV, t = this.fx.time, ground = this.fx.groundFn, terrain = this.fx.terrain;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      if (p.hold) { p.age += dt * (p.owner ? p.owner.rate : 1); p.rot += p.spin * dt; continue; }
      const d = p.owner ? dt * p.owner.rate : dt;
      p.age += d;
      if (p.age < 0) continue;
      if (p.age >= p.life) { if (p.sub?.death) this.event('death', p); this.kill(i); continue; }
      if (p.drag > 0 || p.wind > 0) {
        const k = Math.exp(-Math.max(p.drag, p.wind > 0 ? 0.6 : 0) * d), wx = w.x * p.wind, wy = w.y * p.wind, wz = w.z * p.wind;
        // drag pulls toward the wind horizontally; vertically buoyancy survives as a terminal speed
        p.vx = wx + (p.vx - wx) * k; p.vz = wz + (p.vz - wz) * k;
        p.vy = wy + (p.vy - wy) * (p.drag > 0 ? Math.exp(-p.drag * d) : 1);
      }
      p.vy -= p.grav * d;
      if (p.turb) {
        const s = p.coh ? p.coh : p.seed, f = p.turbF, a = p.turb * d;
        p.vx += (Math.sin(t * 1.7 + s + p.y * f) + 0.5 * Math.sin(t * 3.1 + s * 2.1 + p.z * f * 2.3)) * a;
        p.vy += Math.sin(t * 1.3 + s * 1.7 + p.z * f) * a * 0.6;
        p.vz += (Math.cos(t * 1.5 + s * 2.3 + p.x * f) + 0.5 * Math.sin(t * 2.9 + s * 0.7 + p.y * f * 2.1)) * a;
      }
      if (p.orbit || p.pull) {
        let cx = p.cx, cy = p.cy, cz = p.cz;
        if (p.owner) { cx += p.owner.pos.x; cy += p.owner.pos.y; cz += p.owner.pos.z; }
        const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
        if (p.pull) { const l = Math.hypot(dx, dy, dz) || 1, a = p.pull * d / l; p.vx -= dx * a; p.vy -= dy * a; p.vz -= dz * a; }
        if (p.orbit) { // rotate position and velocity about the owner's axis
          const ang = p.orbit * d, c = Math.cos(ang), s = Math.sin(ang), ax = p.ax, ay = p.ay, az = p.az;
          let q = (ax * dx + ay * dy + az * dz) * (1 - c);
          p.x = cx + dx * c + (ay * dz - az * dy) * s + ax * q; p.y = cy + dy * c + (az * dx - ax * dz) * s + ay * q; p.z = cz + dz * c + (ax * dy - ay * dx) * s + az * q;
          const vx = p.vx, vy = p.vy, vz = p.vz; q = (ax * vx + ay * vy + az * vz) * (1 - c);
          p.vx = vx * c + (ay * vz - az * vy) * s + ax * q; p.vy = vy * c + (az * vx - ax * vz) * s + ay * q; p.vz = vz * c + (ax * vy - ay * vx) * s + az * q;
        }
      }
      p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d; p.rot += p.spin * d;
      if (p.local && p.owner) { const m = p.owner.moved; p.x += m.x * p.local; p.y += m.y * p.local; p.z += m.z * p.local; }
      if (p.sub?.trail) { p.subAcc += d * p.sub.trail; while (p.subAcc >= 1) { p.subAcc -= 1; this.event('trail', p); } }
      if (p.collide) {
        const g = terrain ? ground(p.x, p.z) : p.floor, off = p.collide === COLLIDE.slide ? p.s0 * 0.3 : 0;
        if (p.y < g + off) {
          const sp = -p.vy;
          if (p.sub?.hit && sp > 0.5) this.event('hit', p, sp);
          if (p.collide === COLLIDE.die) { this.kill(i); continue; }
          p.y = g + off;
          if (p.collide === COLLIDE.stick) { p.vx = p.vy = p.vz = p.grav = p.spin = p.turb = 0; }
          else if (p.collide === COLLIDE.slide) { if (p.vy < 0) { p.vx *= 1 + Math.min(0.5, sp * 0.05); p.vz *= 1 + Math.min(0.5, sp * 0.05); p.vy = 0; } }
          else if (p.vy < 0) { p.vy = sp * p.bounce; p.vx *= 0.7; p.vz *= 0.7; if (p.vy < 0.3) { p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; } }
        }
      }
    }
  }

  // Writes visible particles, far to near, into this.buf.
  build(cam, viewH) {
    const fx = this.fx, Lt = fx.light, q = fx.q;
    cam.updateMatrixWorld();
    const m = cam.matrixWorld.elements;
    const rx = m[0], ry = m[1], rz = m[2], ux = m[4], uy = m[5], uz = m[6], bx = m[8], by = m[9], bz = m[10], ex = m[12], ey = m[13], ez = m[14];
    const pe = cam.projectionMatrix.elements, ortho = !!cam.isOrthographicCamera;
    const pxK = 2 / (pe[5] * Math.max(1, viewH)); // world size of a pixel at depth 1
    const tanX = (1 + Math.abs(pe[8])) / pe[0], tanY = (1 + Math.abs(pe[9])) / pe[5];
    const all = this.all || (this.all = []); all.length = 0;
    const order = this.order; order.length = 0;
    const consider = p => {
      if (p.age < 0 || !p.book || p.a <= 0.002) return;
      if (p.owner && p.owner.hidden) return;
      const dx = p.x - ex, dy = p.y - ey, dz = p.z - ez, z = -(dx * bx + dy * by + dz * bz);
      const ext = p.book.ext, rad = Math.max(p.s0, p.s1) * Math.max(1, ext[0], ext[1], -ext[2]) * Math.max(1, p.aspect) + p.len + (p.stretch ? p.stretch * Math.hypot(p.vx, p.vy, p.vz) : 0);
      if (z < -rad) return;
      if (!ortho) {
        const zz = Math.max(z, 0);
        if (Math.abs(dx * rx + dy * ry + dz * rz) > zz * tanX + rad * 1.5 || Math.abs(dx * ux + dy * uy + dz * uz) > zz * tanY + rad * 1.5) return;
      }
      const i = all.length; if (i >= this.cap) return;
      all.push(p); this.keys[i] = z - p.bias; order.push(i);
    };
    for (const p of this.live) consider(p);
    for (const p of this.now) consider(p);
    const K = this.keys;
    if (q.sort) order.sort((a, b) => K[b] - K[a] || a - b);

    const B = this.buf, fogD = Lt.fogDensity, fog = Lt.fog, hasLocal = Lt.active.length > 0;
    const gS = TUNE.smokeGain * INV_PI, gA = TUNE.smokeAmbient * INV_PI;
    for (let n = 0; n < order.length; n++) {
      const p = all[order[n]], o = n * FLOATS, bk = p.book;
      const u = p.hold ? 0.5 : Math.min(1, p.age / p.life);
      let a = p.a, fade = 0;
      if (p.fin > 0 && u < p.fin) a *= u / p.fin;
      if (p.fout > 0 && u > 1 - p.fout) { fade = (u - (1 - p.fout)) / p.fout; a *= 1 - fade * fade * (3 - 2 * fade) * (p.erode > 0 ? 0.6 + 0.4 * fade : 1); }
      if (p.owner) a *= p.owner.alpha;
      if (p.flick) a *= 1 - p.flick * (0.5 + 0.5 * Math.sin(fx.time * 23 + p.seed * 40) * Math.sin(fx.time * 13.7 + p.seed * 17));
      const g = p.grow > 0 ? (1 - Math.exp(-p.grow * u)) / (1 - Math.exp(-p.grow)) : u;
      let s = p.s0 + (p.s1 - p.s0) * g;
      const dx = p.x - ex, dy = p.y - ey, dz = p.z - ez, z = -(dx * bx + dy * by + dz * bz);

      // frame
      let f = 0, i0 = 0, i1 = 0;
      if (bk.n > 1) {
        if (bk.loop) { f = (p.phase + p.age * (p.fps || bk.fps)) % bk.n; if (f < 0) f += bk.n; i0 = f | 0; i1 = (i0 + 1) % bk.n; }
        else if (bk.still) { i0 = i1 = f = Math.min(bk.n - 1, p.phase | 0); }
        else { const w = p.warp === 1 ? u : u ** p.warp; f = Math.min(bk.n - 1.0001, frameAt(bk, p.t0 + (p.t1 - p.t0) * w)); i0 = f | 0; i1 = i0 + 1; }
      }
      let blend = f - i0;
      if (q.blend === 0 && blend > 0.5) { i0 = i1; blend = 0; } else if (q.blend === 0) { i1 = i0; blend = 0; }
      const F = bk.fr, A0 = i0 * STRIDE, A1 = i1 * STRIDE;
      let x0 = F[A0 + 4] - F[A0 + 6], x1 = F[A0 + 4] + F[A0 + 6], y0 = F[A0 + 5] - F[A0 + 7], y1 = F[A0 + 5] + F[A0 + 7];
      if (i1 !== i0) { x0 = Math.min(x0, F[A1 + 4] - F[A1 + 6]); x1 = Math.max(x1, F[A1 + 4] + F[A1 + 6]); y0 = Math.min(y0, F[A1 + 5] - F[A1 + 7]); y1 = Math.max(y1, F[A1 + 5] + F[A1 + 7]); }

      // keep sub-pixel sprites from shimmering
      const px = ortho ? pxK : pxK * Math.max(z, 0.05), minS = px * TUNE.minSpritePx * p.minPx;
      if (s < minS && p.minPx > 0) { const k = s / minS; a *= p.face === FACE.stretch ? Math.max(k, 0.15) : k * k * 0.5 + k * 0.5; s = minS; }

      // orientation
      let Rx, Ry, Rz, Ux, Uy, Uz, sx = s, sy = s * p.aspect;
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot);
      let face = p.face;
      if (face === FACE.stretch || face === FACE.axis) {
        let ax = p.ax, ay = p.ay, az = p.az, hl = p.len;
        if (face === FACE.stretch) { const v = Math.hypot(p.vx, p.vy, p.vz); if (v > 1e-4) { ax = p.vx / v; ay = p.vy / v; az = p.vz / v; hl = Math.max(hl, v * p.stretch * 0.5); } else { ax = ux; ay = uy; az = uz; } }
        const dl = Math.hypot(dx, dy, dz) || 1, tx = -dx / dl, ty = -dy / dl, tz = -dz / dl;
        let cx = ay * tz - az * ty, cy = az * tx - ax * tz, cz = ax * ty - ay * tx; const cl = Math.hypot(cx, cy, cz);
        if (cl < 1e-3) { cx = rx; cy = ry; cz = rz; } else { cx /= cl; cy /= cl; cz /= cl; }
        if (bk.mode === MODE.mask) { // streaks run along x of the sprite
          Rx = ax; Ry = ay; Rz = az; Ux = -cx; Uy = -cy; Uz = -cz; sx = Math.max(s, hl + s * 0.5); sy = s;
          // seen end-on a streak collapses to a dot
          if (cl < 0.3) { const k = cl / 0.3; Rx = Rx * k + rx * (1 - k) * 0.5; Ry = Ry * k + ry * (1 - k) * 0.5; Rz = Rz * k + rz * (1 - k) * 0.5; }
        } else { Ux = ax; Uy = ay; Uz = az; Rx = cx; Ry = cy; Rz = cz; if (hl > 0) sy = hl; }
      } else {
        let r0x = rx, r0y = ry, r0z = rz, u0x = ux, u0y = uy, u0z = uz;
        if (face === FACE.upright) {
          let hx = -dx, hz = -dz; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
          const dl = Math.hypot(dx, dy, dz) || 1, vy = -dy / dl;
          // lean back when seen from above so the card never vanishes
          let lean = Math.min(1, Math.max(0, (Math.abs(vy) - 0.3) / 0.6)); lean = lean * lean * (3 - 2 * lean) * 0.75;
          let fx_ = hx + (-dx / dl - hx) * lean, fy = vy * lean, fz = hz + (-dz / dl - hz) * lean; const fl = Math.hypot(fx_, fy, fz) || 1; fx_ /= fl; fy /= fl; fz /= fl;
          r0x = hz; r0y = 0; r0z = -hx;
          u0x = fy * r0z - fz * r0y; u0y = fz * r0x - fx_ * r0z; u0z = fx_ * r0y - fy * r0x;
        } else if (face === FACE.flat) {
          const nx = p.ax, ny = p.ay, nz = p.az;
          if (Math.abs(ny) < 0.99) { const l = Math.hypot(nz, nx); r0x = nz / l; r0y = 0; r0z = -nx / l; } else { r0x = 1; r0y = 0; r0z = 0; }
          u0x = ny * r0z - nz * r0y; u0y = nz * r0x - nx * r0z; u0z = nx * r0y - ny * r0x;
        }
        Rx = r0x * cs + u0x * sn; Ry = r0y * cs + u0y * sn; Rz = r0z * cs + u0z * sn;
        Ux = u0x * cs - r0x * sn; Uy = u0y * cs - r0y * sn; Uz = u0z * cs - r0z * sn;
      }
      const mx = (x0 + x1) / 2 * p.flip, my = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
      B[o] = p.x + Rx * mx * sx + Ux * my * sy; B[o + 1] = p.y + Ry * mx * sx + Uy * my * sy; B[o + 2] = p.z + Rz * mx * sx + Uz * my * sy; B[o + 3] = blend;
      B[o + 4] = Rx * hw * sx; B[o + 5] = Ry * hw * sx; B[o + 6] = Rz * hw * sx;
      B[o + 8] = Ux * hh * sy; B[o + 9] = Uy * hh * sy; B[o + 10] = Uz * hh * sy;
      let soft = p.soft >= 0 ? p.soft : face === FACE.flat ? 0 : bk.mode === MODE.mask ? Math.min(s * 0.5, 0.5) : s * (face === FACE.upright ? 0.2 : TUNE.softScale);
      B[o + 7] = soft;

      // uv over the union rect; v runs down the image
      for (let k = 0; k < 2; k++) {
        const Q = k ? A1 : A0, O = o + 12 + k * 4;
        const fx0 = F[Q + 4] - F[Q + 6], fy1 = F[Q + 5] + F[Q + 7], ku = F[Q + 2] / (2 * F[Q + 6]), kv = F[Q + 3] / (2 * F[Q + 7]);
        const du = (x1 - x0) * ku, dv = (y1 - y0) * kv, u0 = F[Q] + (x0 - fx0) * ku, v0 = F[Q + 1] + (fy1 - y1) * kv;
        if (p.flip < 0) { B[O] = u0 + du; B[O + 2] = -du; } else { B[O] = u0; B[O + 2] = du; }
        B[O + 1] = v0; B[O + 3] = dv;
        if (!k) B[o + 35] = q.blend > 1 && i1 !== i0 ? bk.flow : 0;
      }
      // flow is in element units; convert to uv of frame A (sign of u handled in the shader through du)
      if (B[o + 35]) { const ku = F[A0 + 2] / (2 * F[A0 + 6]); B[o + 35] = bk.flow * ku; }

      // near fade
      if (p.near > 0 && !ortho) { const n0 = TUNE.nearFadeM, n1 = n0 + Math.min(s, 6) * (face === FACE.upright ? 0.4 : 0.9) * p.near + 0.2; const t = Math.min(1, Math.max(0, (z - n0) / (n1 - n0))); a *= t * t * (3 - 2 * t); }

      let r = p.r, gg = p.g, b = p.b;
      if (p.r1 >= 0) { r += (p.r1 - r) * u; gg += (p.g1 - gg) * u; b += (p.b1 - b) * u; }
      if (p.temp > 0) { rampAt(RAMP_NAMES[p.ramp] || 'fire', p.temp + (p.temp1 - p.temp) * u, _c); r *= _c[0]; gg *= _c[1]; b *= _c[2]; }

      const fogK = fogD > 0 ? 1 - Math.exp(-fogD * Math.max(z, 0)) : 0;
      B[o + 40] = fog[0]; B[o + 41] = fog[1]; B[o + 42] = fog[2]; B[o + 43] = fogK;
      B[o + 31] = bk.mode + 4 * p.ramp;
      B[o + 27] = Math.min(0.9, p.erode * u * u + (p.erode > 0 ? fade * 0.35 : 0));
      B[o + 44] = p.add; B[o + 45] = p.cover >= 0 ? p.cover : bk.cover; B[o + 47] = p.extra;

      const lit = bk.mode === MODE.lit || bk.mode === MODE.blast || (bk.mode === MODE.mask && p.lit > 0);
      if (bk.mode === MODE.fire) {
        let h = p.heat * Math.max(0, 1 - p.cool * u) * (1 - 0.8 * fade);
        if (p.fin > 0 && u < p.fin) h *= 0.5 + 0.5 * u / p.fin;
        B[o + 11] = h; B[o + 46] = p.gain * Lt.fireEmit;
        if (fade > 0) a = Math.min(p.a * (p.owner ? p.owner.alpha : 1), a / Math.max(1e-3, 1 - fade * fade * (3 - 2 * fade))) * Math.min(1, (1 - fade) * 3);
      } else if (bk.mode === MODE.blast) { B[o + 11] = p.heat * Math.max(0, 1 - p.cool * u); B[o + 46] = p.gain * Lt.fireEmit; }
      else if (bk.mode === MODE.lit) { B[o + 11] = p.glow * Math.max(0, 1 - p.cool * u); B[o + 46] = Lt.emit; }
      else { B[o + 11] = p.lit; B[o + 46] = p.gain * Lt.emit; }

      if (lit) {
        const L = p.light || p.owner?.light || Lt.global;
        // tangent frame of the image
        const Tx = Rx * p.flip, Ty = Ry * p.flip, Tz = Rz * p.flip;
        const Nx = Ry * Uz - Rz * Uy, Ny = Rz * Ux - Rx * Uz, Nz = Rx * Uy - Ry * Ux;
        const kd = L.keyDir;
        B[o + 24] = kd[0] * Tx + kd[1] * Ty + kd[2] * Tz; B[o + 25] = kd[0] * Ux + kd[1] * Uy + kd[2] * Uz; B[o + 26] = kd[0] * Nx + kd[1] * Ny + kd[2] * Nz;
        // forward scattering when the key is behind the cloud
        const dl = Math.hypot(dx, dy, dz) || 1, fw = Math.max(0, (kd[0] * dx + kd[1] * dy + kd[2] * dz) / dl), boost = gS * (1 + TUNE.smokeForward * fw * fw * fw);
        const kb = boost * p.shade;
        B[o + 28] = L.key[0] * kb; B[o + 29] = L.key[1] * kb; B[o + 30] = L.key[2] * kb;
        const sh = L.sh;
        const a0 = Math.max(0, sh[0] + sh[6] * 0.4), a1 = Math.max(0, sh[1] + sh[7] * 0.4), a2 = Math.max(0, sh[2] + sh[8] * 0.4), al = (a0 * 0.3 + a1 * 0.5 + a2 * 0.2), ds = TUNE.smokeSkyTint;
        const ga = gA * (0.5 + 0.5 * p.shade);
        B[o + 32] = (al + (a0 - al) * ds) * ga; B[o + 33] = (al + (a1 - al) * ds) * ga; B[o + 34] = (al + (a2 - al) * ds) * ga;
        let c0 = L.col2[0], c1 = L.col2[1], c2 = L.col2[2], lx = L.dir2[0], ly = L.dir2[1], lz = L.dir2[2];
        if (hasLocal) {
          fx.light.local(p.x, p.y, p.z, s, _l, p.owner?.selfLight);
          const w1 = c0 + c1 + c2, w2 = _l[0] + _l[1] + _l[2];
          if (w2 > 0) { lx = lx * w1 + _l[3] * w2; ly = ly * w1 + _l[4] * w2; lz = lz * w1 + _l[5] * w2; const n2 = Math.hypot(lx, ly, lz) || 1; lx /= n2; ly /= n2; lz /= n2; c0 += _l[0]; c1 += _l[1]; c2 += _l[2]; }
        }
        B[o + 36] = c0 * gS; B[o + 37] = c1 * gS; B[o + 38] = c2 * gS;
        B[o + 39] = packDir(lx * Tx + ly * Ty + lz * Tz, lx * Ux + ly * Uy + lz * Uz, lx * Nx + ly * Ny + lz * Nz);
        // how much of the sky each image axis sees: store the up component for the ambient gradient
        B[o + 47] = bk.mode === MODE.mask ? p.extra : packDir(Ty, Uy, Ny);
      } else {
        B[o + 24] = B[o + 25] = B[o + 26] = B[o + 28] = B[o + 29] = B[o + 30] = B[o + 32] = B[o + 33] = B[o + 34] = B[o + 36] = B[o + 37] = B[o + 38] = 0; B[o + 39] = 0;
      }
      B[o + 20] = r; B[o + 21] = gg; B[o + 22] = b; B[o + 23] = a;
    }
    this.n = order.length;
    return this.n;
  }
}
