// A painted view of the same duel for browsers without WebGPU.
// It follows the game's own camera and draws faceted stone with Canvas 2D.
import { T, RULES } from './tuning.js';
import { parseZones } from './wire.js';

const { sin, cos, PI, min, max, hypot, abs, floor } = Math;
const TAU = PI * 2;
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const out3 = (x) => 1 - (1 - sat(x)) ** 3;
const hash = (i, s = 0) => { const v = sin(i * 127.1 + s * 311.7) * 43758.5453; return v - floor(v); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const ahead = (yaw) => [-sin(yaw), 0, -cos(yaw)];
const SUN = unit([-0.74, 0.4, 0.4]);
const NEAR = 0.3;

// frames: origin and three axes
const frame = (o, yaw = 0) => ({ o, x: [cos(yaw), 0, -sin(yaw)], y: [0, 1, 0], z: [sin(yaw), 0, cos(yaw)] });
const at = (f, x, y, z) => [f.o[0] + f.x[0] * x + f.y[0] * y + f.z[0] * z, f.o[1] + f.x[1] * x + f.y[1] * y + f.z[1] * z, f.o[2] + f.x[2] * x + f.y[2] * y + f.z[2] * z];
const rot = (a, b, t) => [add(mul(a, cos(t)), mul(b, sin(t))), sub(mul(b, cos(t)), mul(a, sin(t)))];
/** A child frame; pitch leans its top toward -z (ahead), yaw turns left, roll leans left. */
function child(f, x, y, z, pitch = 0, yaw = 0, roll = 0) {
  let X = f.x, Y = f.y, Z = f.z;
  if (yaw) [Z, X] = rot(Z, X, yaw);
  if (roll) [X, Y] = rot(X, Y, roll);
  if (pitch) [Y, Z] = rot(Y, Z, -pitch);
  return { o: at(f, x, y, z), x: X, y: Y, z: Z };
}
/** A frame whose -y runs from a to b. */
function along(a, b, side) {
  const Y = unit(sub(a, b));
  let X = sub(side, mul(Y, dot(side, Y)));
  if (hypot(...X) < 1e-3) X = cross(Y, [0, 0, 1]);
  X = unit(X);
  return { o: a, x: X, y: Y, z: cross(X, Y) };
}
function elbow(a, b, l1, l2, pole) {
  let d = sub(b, a), len = hypot(...d);
  const w = mul(d, 1 / (len || 1));
  len = min(max(len, 0.05), (l1 + l2) * 0.995);
  const m = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(max(0, l1 * l1 - m * m));
  const s = unit(sub(pole, mul(w, dot(pole, w))));
  return [add(add(a, mul(w, m)), mul(s, h)), add(a, mul(w, len))];
}

const main = (q) => Object.assign(q, { main: true });
const BOX = { v: Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]), f: [main([0, 1, 3, 2]), main([5, 4, 6, 7]), main([4, 0, 2, 6]), main([1, 5, 7, 3]), [2, 3, 7, 6], [4, 5, 1, 0]] };
// an eight-sided prism; 2 marks the pulled-in coordinate
const GEM = (() => {
  const o = [[-2, -1], [2, -1], [1, -2], [1, 2], [2, 1], [-2, 1], [-1, 2], [-1, -2]];
  const v = [...o.map(([x, z]) => [x, -1, z]), ...o.map(([x, z]) => [x, 1, z])], f = [];
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, q = [i, j, j + 8, i + 8]; f.push(i % 2 ? q : main(q)); }
  f.push([8, 9, 10, 11, 12, 13, 14, 15], [0, 1, 2, 3, 4, 5, 6, 7]);
  return { v, f };
})();

const rgb = (c, k = 1) => `rgb(${min(255, c[0] * k) | 0},${min(255, c[1] * k) | 0},${min(255, c[2] * k) | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${sat(a).toFixed(3)})`;

const STONE = [62, 60, 70], STONE2 = [78, 74, 84], SAND = [196, 150, 108], COBALT = [34, 66, 150], STEEL = [150, 156, 170], DARK = [40, 44, 70];
const AMBER = [255, 160, 50], RED = [255, 64, 24], BLUE = [110, 180, 255];

// golem poses: drop, lean, twist, right hand, left hand (x out, y up, z back)
const P = (drop, lean, twist, r, l = r) => [drop, lean, twist, ...r, ...l];
const IDLE = P(0.25, 0.22, 0, [2.8, 1.0, -1.2]);
const SLEEP = P(0.9, 0.6, 0, [2.6, 0.6, -2.2]);
const ROAR = P(0.1, -0.22, 0, [4.4, 5.0, -0.4]);
const WIND = { slam: P(0.05, -0.25, 0, [1.0, 7.3, 0.4]), sweep: P(0.65, 0.5, -0.8, [4.4, 1.8, 1.4], [1.2, 2.6, -2.2]), quake: P(0, -0.2, 0, [3.8, 6.6, 0]), fissure: P(0.1, -0.2, -0.5, [2.6, 7.2, 1.2], [1.8, 3.0, -2.6]), leap: P(0.85, 0.6, 0, [3.0, 1.8, 1.2]), embers: P(0, -0.3, 0, [3.6, 6.8, 0]) };
const AIR = P(0.3, -0.1, 0, [1.8, 7.2, 0]);
const HIT = { slam: P(0.8, 0.75, 0, [0.9, 0.6, -3.6]), sweep: P(0.7, 0.6, 0.85, [-2.2, 1.5, -3.3], [3.4, 2.2, 0.8]), quake: P(0.85, 0.55, 0, [3.6, 0.6, -2.2]), fissure: P(0.8, 0.75, 0.35, [0.3, 0.6, -3.6], [3.4, 2.4, 0.4]), leap: P(0.9, 0.65, 0, [2.6, 0.6, -3.0]), embers: P(0.6, 0.45, 0, [2.7, 0.6, -2.0]) };
const SPENT = P(0.6, 0.45, 0, [2.5, 0.6, -2.2]);
const blend = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const flip = (p) => [p[0], p[1], -p[2], p[6], p[7], p[8], p[3], p[4], p[5]];

function golemPose(n, t) {
  const side = (p) => (n.side < 0 ? flip(p) : p);
  const br = sin(t * 1.6) * 0.05;
  const idle = IDLE.slice(); idle[0] += br;
  if (n.state === 'menu') { const p = SLEEP.slice(); p[1] += br; return [p, 8]; }
  switch (n.mood) {
    case 'wake': { const k = n.gt / n.glong; return [k < 0.3 ? SLEEP : k < 0.8 ? ROAR : idle, 7]; }
    case 'stalk': {
      if (n.state === 'lost') return [blend(ROAR, idle, 0.4), 3];
      const w = sat(n.gspeed / 2.5), s = sin(n.gwalked / 2.2 * PI) * w;
      idle[5] += s * 0.8; idle[8] -= s * 0.8; idle[2] = s * 0.15;
      return [idle, 10];
    }
    case 'windup': {
      const left = n.glong - n.gt, wind = side(WIND[n.move]), hit = side(HIT[n.move]);
      if (n.move === 'leap') {
        if (left > RULES.dangerSec) return [wind, 9];
        return left < 0.16 ? [blend(AIR, hit, 1 - left / 0.16), 60] : [AIR, 14];
      }
      return left < 0.18 ? [blend(wind, hit, (1 - left / 0.18) ** 2), 70] : [wind, 7];
    }
    case 'recover': {
      if (n.move === 'embers' && n.gt < 1.6) { const p = WIND.embers.slice(); p[1] += cos(n.gt / 0.4 * TAU) * 0.2; return [p, 16]; }
      const p = blend(side(HIT[n.move]), SPENT, ease(0.3, 0.8, n.gt));
      p[1] += sin(t * 5) * 0.04;
      return [blend(p, idle, ease(n.glong - 0.55, n.glong, n.gt)), n.gt < 0.1 ? 60 : 12];
    }
    case 'shift': return [n.gt < 1.1 ? SPENT : n.gt < 2.5 ? ROAR : idle, 10];
    default: return [n.gt < 0.6 ? ROAR : P(1.0, 0.5, 0, [3, 0.6, -1.5]), 8];
  }
}

function swing(combo, k) {
  if (combo === 2) {
    const a = lerp(-0.9, 2.0, k), d = [0.08, cos(a), -sin(a)];
    return { hand: add([0.12, 1.35, -0.12], mul(d, 0.5)), dir: [0, cos(a + 0.35), -sin(a + 0.35)], twist: 0, lean: lerp(-0.15, 0.5, k) };
  }
  const s = combo === 0 ? 1 : -1, a = lerp(2.1, -1.7, k) * s, h = (0.5 - k) * (combo === 0 ? 0.56 : -0.64);
  return { hand: [0.08 + sin(a) * 0.42, 1.22 + h * 0.35, -0.1 - cos(a) * 0.5], dir: unit([sin(a), h * 0.7 + 0.05, -cos(a)]), twist: -a * 0.42, lean: 0.3 };
}
const swingK = (combo, t) => { const hit = combo === 2 ? 0.12 : 0.07; return t < hit ? 0.12 + 0.43 * (t / hit) ** 2 : 0.55 + 0.45 * out3((t - hit) / (hit * 1.8)); };

export class ViewFlat {
  constructor(duel, canvas, prefs) {
    Object.assign(this, { kind: 'flat', duel, canvas, prefs, c: canvas.getContext('2d', { alpha: false }), faces: [], fx: [], bits: [], pose: SLEEP.slice(), t: 0, last: 0, aside: 1, run: 0, kp: null, glowCache: new Map() });
    this.columns = Array.from({ length: 12 }, (_, i) => {
      const yaw = (i - 0.5) / 12 * TAU, kind = [0, 0, 1, 2, 0, 1, 2, 2, 1, 0, 2, 1][i];
      return { p: mul(ahead(yaw), 16.6), h: [8.3, 4.6, 2.3][kind] * (i < 2 ? 1 : 0.92 + hash(i) * 0.16), kind, i };
    });
    this.mesas = Array.from({ length: 22 }, (_, i) => ({ a: i / 22 * TAU + hash(i, 1) * 0.2, w: 0.08 + hash(i, 2) * 0.22, h: 0.02 + hash(i, 3) * 0.09, far: i % 2, i }));
    this.rubble = Array.from({ length: 26 }, (_, i) => ({ p: mul(ahead(hash(i, 4) * TAU), 13.8 + hash(i, 5) * 0.9), s: 0.2 + hash(i, 6) * 0.45, i }));
  }
  reset() { this.fx = []; this.bits = []; }

  // ------------------------------------------------------------ projection
  camera(cam) {
    const n = this.duel.n;
    this.eye = cam.eye; this.f = cam.ahead; this.u = cam.up; this.r = cross(cam.ahead, cam.up);
    this.focal = this.H / 2 / Math.tan(cam.lens * PI / 360);
    const want = n.panel && this.W >= this.H ? 1 : 0;
    this.aside += (want - this.aside) * min(1, this.dt * 2.5);
    this.cx = this.W / 2 + this.aside * this.W * 0.25; this.cy = this.H / 2;
  }
  view(p) {
    const x = p[0] - this.eye[0], y = p[1] - this.eye[1], z = p[2] - this.eye[2], { r, u, f } = this;
    return [x * r[0] + y * r[1] + z * r[2], x * u[0] + y * u[1] + z * u[2], x * f[0] + y * f[1] + z * f[2]];
  }
  scr(v) { const k = this.focal / v[2]; return [this.cx + v[0] * k, this.cy - v[1] * k, k]; }
  proj(p) { const v = this.view(p); return v[2] < NEAR ? null : this.scr(v); }
  /** Screen outline of a world polygon, cut at the near plane. */
  clip(pts) {
    const vs = pts.map((p) => this.view(p)), out = [];
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i], b = vs[(i + 1) % vs.length], ina = a[2] >= NEAR, inb = b[2] >= NEAR;
      if (ina) out.push(this.scr(a));
      if (ina !== inb) out.push(this.scr(mix3(a, b, (NEAR - a[2]) / (b[2] - a[2]))));
    }
    return out;
  }
  path(s, close = true) {
    const c = this.c; c.beginPath();
    for (let i = 0; i < s.length; i++) i ? c.lineTo(s[i][0], s[i][1]) : c.moveTo(s[i][0], s[i][1]);
    if (close) c.closePath();
  }
  poly(pts, fill, stroke, width) {
    const s = this.clip(pts);
    if (s.length < 3) return;
    this.path(s);
    if (fill) { this.c.fillStyle = fill; this.c.fill(); }
    if (stroke) { this.c.strokeStyle = stroke; this.c.lineWidth = width; this.c.stroke(); }
  }
  line(pts, stroke, width) {
    const c = this.c; c.beginPath(); let on = false;
    for (const p of pts) { const s = this.proj(p); if (!s) { on = false; continue; } on ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); on = true; }
    c.strokeStyle = stroke; c.lineWidth = width; c.stroke();
  }
  ring(x, z, r, y = 0.02, a0 = 0, a1 = TAU, n = 40) {
    const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([x - sin(a) * r, y, z - cos(a) * r]); } return o;
  }
  sprite(col) {
    const key = col.join();
    let s = this.glowCache.get(key);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = 64;
      const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.25, rgba(col, 0.5)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); this.glowCache.set(key, s);
    }
    return s;
  }
  glow(p, size, col, a) {
    if (a <= 0.01) return;
    const s = this.proj(p); if (!s) return;
    const r = min(size * s[2], this.H);
    const c = this.c; c.globalCompositeOperation = 'lighter'; c.globalAlpha = sat(a);
    c.drawImage(this.sprite(col), s[0] - r, s[1] - r, r * 2, r * 2);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ solids
  shade(col, nrm, lit = 0) {
    const d = max(0, dot(nrm, SUN)), up = nrm[1] * 0.5 + 0.5, w = this.rage;
    const amb = 0.42 + 0.22 * up;
    return `rgb(${min(255, col[0] * (amb * 0.95 + d * 0.95) + lit * 255) | 0},${min(255, col[1] * (amb * 0.9 + d * (0.78 - w * 0.15)) + lit * 255) | 0},${min(255, col[2] * (amb * 1.15 + d * 0.55) + lit * 255) | 0})`;
  }
  /** A tapered, chamfered block about the frame's origin. */
  block(f, cx, cy, cz, hx, hy, hz, col, { top = 1, bot = 1, mark = null, lit = 0, group = 0, cut = 0.32 } = {}) {
    const mid = at(f, cx, cy, cz), depth = this.view(mid)[2];
    if (depth < NEAR + max(hx, hy, hz) * 0.5) return;
    const small = max(hx, hy, hz) * this.focal / depth < 14;
    const shape = small ? BOX : GEM;
    const W = [], S = [];
    for (const [sx, sy, sz] of shape.v) {
      const k = sy > 0 ? top : bot, c = 1 - cut;
      const p = at(f, cx + (abs(sx) === 2 ? Math.sign(sx) * c : sx) * hx * k, cy + sy * hy, cz + (abs(sz) === 2 ? Math.sign(sz) * c : sz) * hz * k);
      const v = this.view(p); v[2] = max(v[2], NEAR);
      W.push(p); S.push(this.scr(v));
    }
    const faces = [];
    for (const q of shape.f) {
      const a = W[q[0]], b = W[q[1]], c = W[q[2]], d = W[q[3]];
      let nrm = unit(cross(sub(c, a), sub(d, b)));
      const fc = mul(add(a, c), 0.5);
      if (dot(nrm, sub(fc, mid)) < 0) nrm = mul(nrm, -1);
      if (dot(nrm, sub(this.eye, fc)) <= 0) continue;
      faces.push({ s: q.length === 4 ? [S[q[0]], S[q[1]], S[q[2]], S[q[3]]] : q.map((i) => S[i]), fill: this.shade(col, nrm, lit), mark: mark && q.main ? mark : null });
    }
    this.faces.push({ depth: depth + group, faces });
  }
  limb(a, b, side, w0, w1, col, o = {}) {
    const f = along(a, b, side), l = hypot(...sub(a, b));
    this.block(f, 0, -l / 2, 0, 1, l / 2 + (o.pad ?? 0.05), o.deep ?? 1, col, { ...o, top: w0, bot: w1 });
  }
  flush() {
    const c = this.c;
    this.faces.sort((a, b) => b.depth - a.depth);
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (const s of this.faces) {
      if (s.draw) { s.draw(); continue; }
      for (const f of s.faces) {
        this.path(f.s); c.fillStyle = f.fill; c.fill(); c.strokeStyle = f.fill; c.lineWidth = 1; c.stroke();
        if (f.mark) this.rune(f);
      }
    }
    this.faces.length = 0;
  }
  rune(f) {
    const [a, b, cc, d] = f.s, c = this.c;
    const q = (u, v) => [lerp(lerp(a[0], b[0], u), lerp(d[0], cc[0], u), v), lerp(lerp(a[1], b[1], u), lerp(d[1], cc[1], u), v)];
    const size = hypot(b[0] - a[0], b[1] - a[1]);
    if (size < 8) return;
    const shape = f.mark.shape ?? [[[0.5, 0.2], [0.5, 0.8]], [[0.5, 0.55], [0.72, 0.78]], [[0.5, 0.4], [0.3, 0.6]]];
    c.beginPath();
    for (const st of shape) st.forEach(([u, v], i) => { const p = q(u, v); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
    c.strokeStyle = rgba([20, 16, 16], 0.6); c.lineWidth = max(2, size * 0.09); c.stroke();
    c.strokeStyle = rgba(f.mark.col, f.mark.a); c.lineWidth = max(1.2, size * 0.05); c.stroke();
  }

  // ------------------------------------------------------------ events
  event(e) {
    const p = [e.x, e.y, e.z], burst = (n, col, speed, life = 0.5, size = 0.12, g = 12, dir = null) => {
      for (let i = 0; i < n && this.bits.length < 400; i++) {
        let v = unit([Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5]);
        if (dir) v = unit(add(v, dir));
        this.bits.push({ p: p.slice(), v: mul(v, speed * (0.4 + Math.random() * 0.7)), life, max: life, col, size, g });
      }
    };
    const back = [-e.dx, 0.4, -e.dz];
    switch (e.kind) {
      case 'hit': burst(14, AMBER, 9, 0.4, 0.1, 12, back); this.fx.push({ ...e, life: 0.18, age: 0 }); break;
      case 'heavy': case 'riposte': burst(26, e.kind === 'riposte' ? BLUE : AMBER, 12, 0.5, 0.13, 12, back); this.fx.push({ ...e, life: 0.25, age: 0 }); break;
      case 'clank': burst(8, [220, 230, 255], 7, 0.25, 0.07, 12, back); break;
      case 'perfect': burst(20, BLUE, 7, 0.6, 0.1, 0); this.fx.push({ ...e, life: 0.45, age: 0 }); break;
      case 'hurt': burst(24, RED, 9, 0.5, 0.13); this.fx.push({ ...e, life: 0.3, age: 0 }); break;
      case 'heal': burst(20, [120, 255, 170], 3, 1.2, 0.12, -2); break;
      case 'slam': case 'quake': case 'leap': case 'ember':
        burst(e.kind === 'ember' ? 14 : 34, AMBER, 12, 0.8, 0.14); this.fx.push({ ...e, life: 2.4, age: 0, r: abs(e.power) }); break;
      case 'sweep': this.fx.push({ ...e, life: 0.35, age: 0, side: this.duel.n.side }); break;
      case 'fissure': this.fx.push({ ...e, life: 2.2, age: 0 }); break;
      case 'roar': this.fx.push({ ...e, life: 1, age: 0 }); break;
      case 'shift': case 'kill': p[1] = 3; burst(60, AMBER, 15, 1.2, 0.16, 6); this.fx.push({ ...e, life: 1, age: 0 }); break;
    }
    if (this.fx.length > 24) this.fx.shift();
  }

  // ------------------------------------------------------------ frame
  frame(_between, ms) { this.draw(ms); }
  draw(ms = 16.7, fixed) {
    const k = min(devicePixelRatio || 1, T.flatMaxPixelRatio);
    const W = fixed ? fixed[0] : max(1, Math.round(innerWidth * k)), H = fixed ? fixed[1] : max(1, Math.round(innerHeight * k));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.W = W; this.H = H; this.px = fixed ? 1 : k;
    const n = this.duel.n;
    this.dt = min(0.1, max(0, ms / 1000));
    this.t += this.dt;
    this.rage = n.rage || 0;
    this.camera(this.duel.game.camera());
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.sky();
    this.floor();
    this.marks(n);
    this.scenery();
    this.golem(n);
    if (n.state !== 'menu') this.knight(n);
    this.flush();
    this.effects(n);
    this.grade(n);
  }

  sky() {
    const { c, W, H } = this, r = this.rage;
    const flat = unit([this.f[0], 0, this.f[2]]);
    const hz = this.scr(this.view(add(this.eye, mul(flat, 1000))))[1];
    this.hz = hz;
    const g = c.createLinearGradient(0, hz - H * 0.9, 0, hz);
    g.addColorStop(0, rgb(mix3([52, 66, 128], [58, 40, 90], r)));
    g.addColorStop(0.6, rgb(mix3([170, 120, 140], [150, 70, 80], r)));
    g.addColorStop(1, rgb(mix3([250, 186, 120], [240, 120, 70], r)));
    c.fillStyle = g; c.fillRect(0, 0, W, max(0, min(H, hz + 2)));
    const sun = this.proj(add(this.eye, mul(unit([SUN[0], 0.12, SUN[2]]), 900)));
    if (sun) { this.glow(add(this.eye, mul(unit([SUN[0], 0.12, SUN[2]]), 900)), 500, [255, 170, 90], 0.8); c.fillStyle = '#fff0c8'; c.beginPath(); c.arc(sun[0], sun[1], 22 * sun[2], 0, TAU); c.fill(); }
    // clouds
    const yaw = Math.atan2(-flat[0], -flat[2]);
    for (let i = 0; i < 18; i++) {
      const a = hash(i, 8) * TAU + this.t * 0.004, d = ahead(a), s = this.proj(add(this.eye, [d[0] * 800, 90 + hash(i, 9) * 260, d[2] * 800]));
      if (!s) continue;
      const w = (120 + hash(i, 10) * 160) * s[2], h = 22 * s[2] + 4;
      c.globalAlpha = 0.4; c.drawImage(this.sprite(r > 0.5 ? [255, 130, 90] : [255, 200, 160]), s[0] - w, s[1] - h, w * 2, h * 2); c.globalAlpha = 1;
    }
    const low = c.createLinearGradient(0, hz, 0, hz + H * 0.5);
    low.addColorStop(0, rgb(mix3([214, 150, 110], [190, 100, 70], r))); low.addColorStop(1, rgb([110, 66, 52]));
    c.fillStyle = low; c.fillRect(0, max(0, hz), W, H);
    for (const far of [1, 0]) for (const m of this.mesas) {
      if (m.far !== far) continue;
      const d = ahead(m.a), s = this.proj(add(this.eye, [d[0] * 800, 0, d[2] * 800]));
      if (!s || abs(Math.atan2(sin(m.a - yaw), cos(m.a - yaw))) > 1.3) continue;
      const w = m.w * this.focal, h = m.h * this.focal * (far ? 0.8 : 1.1), x = s[0], y = hz + (far ? 4 : H * 0.06);
      c.fillStyle = far ? rgb(mix3([196, 132, 108], [170, 84, 70], r)) : rgb(mix3([150, 92, 74], [130, 62, 52], r));
      this.path([[x - w, y + 40], [x - w * 0.7, y - h * 0.3], [x - w * 0.6, y - h], [x + w * 0.1, y - h * 1.05], [x + w * 0.2, y - h * 0.7], [x + w * 0.55, y - h * 0.68], [x + w * 0.65, y - h * 0.25], [x + w, y + 40]]);
      c.fill();
      c.fillStyle = 'rgba(255,190,130,0.18)';
      this.path([[x - w * 0.7, y - h * 0.3], [x - w * 0.6, y - h], [x - w * 0.3, y - h], [x - w * 0.35, y]]); c.fill();
    }
  }

  floor() {
    const c = this.c;
    // the cliff below the rim
    const rim = this.ring(0, 0, 15.4, 0, 0, TAU, 48);
    this.poly(this.ring(0, 0, 15.6, -1.2, 0, TAU, 48), '#5a3c30');
    this.poly(rim, rgb(mix3([176, 132, 98], [160, 104, 84], this.rage)));
    const bands = [[0, 4.6, 0], [4.6, 9.4, 16], [9.4, 14.6, 24]];
    for (const [r0, r1, n] of bands) {
      if (!n) { this.poly(this.ring(0, 0, r1, 0, 0, TAU, 32), rgb(mix3([188, 144, 106], [170, 114, 90], this.rage))); continue; }
      for (let i = 0; i < n; i++) {
        const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, rm = lerp(r0, r1, 0.5);
        for (let j = 0; j < 2; j++) {
          const q0 = j ? rm : r0, q1 = j ? r1 : rm, off = j * 0.5 * (a1 - a0);
          const tone = 0.86 + hash(i * 3 + j, n) * 0.2;
          this.poly([...this.ring(0, 0, q1, 0, a0 + off, a1 + off, 3), ...this.ring(0, 0, q0, 0, a1 + off, a0 + off, 3)], rgb(mix3([182, 138, 102], [164, 108, 86], this.rage), tone), 'rgba(70,44,34,0.35)', 1.2 * this.px);
        }
      }
    }
    this.line(this.ring(0, 0, 4.6), 'rgba(90,56,40,0.7)', 4 * this.px);
    this.line(this.ring(0, 0, 4.1), 'rgba(120,76,50,0.5)', 2 * this.px);
    this.line(this.ring(0, 0, 1.6), 'rgba(120,76,50,0.5)', 2 * this.px);
    this.line(this.ring(0, 0, 9.4, 0.01, 0, TAU, 64), 'rgba(90,56,40,0.6)', 4 * this.px);
    // long shadows of the columns
    const sh = mul(unit([-SUN[0], 0, -SUN[2]]), 2.2);
    c.save();
    const edge = this.clip(rim);
    if (edge.length > 2) {
      this.path(edge); c.clip();
      for (const col of this.columns) {
        const s = [-sh[2] * 0.35, 0, sh[0] * 0.35], e = add(col.p, mul(sh, col.h));
        this.poly([add(col.p, s), add(e, s), sub(e, s), sub(col.p, s)], 'rgba(50,30,60,0.16)');
      }
    }
    c.restore();
  }

  shadow(x, z, r, h, a = 0.3) {
    const d = mul(unit([-SUN[0], 0, -SUN[2]]), h * 1.3), s = unit([-d[2], 0, d[0]]);
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8 * PI; pts.push(add([x, 0.02, z], add(mul(s, cos(t) * r), mul(unit(d), -sin(t) * r)))); }
    for (let i = 0; i <= 8; i++) { const t = i / 8 * PI; pts.push(add([x + d[0], 0.02, z + d[2]], add(mul(s, -cos(t) * r * 0.8), mul(unit(d), sin(t) * r * 0.8)))); }
    this.poly(pts, `rgba(40,24,50,${a})`);
  }

  zoneShape(z, k = 1) {
    if (z.form === 'disc') return this.ring(z.x, z.z, z.size * k, 0.03);
    if (z.form === 'arc') return [...this.ring(z.x, z.z, z.size * k, 0.03, z.yaw - z.half, z.yaw + z.half, 24), ...this.ring(z.x, z.z, 1.6 * k, 0.03, z.yaw + z.half, z.yaw - z.half, 8)];
    const f = ahead(z.yaw), s = [-f[2] * z.half, 0, f[0] * z.half], a = [z.x, 0.03, z.z], b = add(a, mul(f, z.size * k));
    return [sub(a, s), add(a, s), add(b, s), sub(b, s)];
  }

  marks(n) {
    const c = this.c, px = this.px;
    this.shadow(n.gx, n.gz, 2.4, 4 * (1 - sat(n.glift / 5)), 0.32);
    this.shadow(n.kx, n.kz, 0.4, 1.6);
    for (const e of this.fx) {
      if (e.r) {
        const heat = 1 - ease(0.1, e.life, e.age);
        this.poly(this.ring(e.x, e.z, e.r, 0.02, 0, TAU, 20), `rgba(40,24,18,${0.35 * heat})`);
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * TAU + hash(i, e.id), pts = [0.1, 0.4, 0.7, 1].map((u, j) => { const d = ahead(a + (hash(i * 7 + j, e.id) - 0.5) * 0.4); return [e.x + d[0] * e.r * u, 0.03, e.z + d[2] * e.r * u]; });
          this.line(pts, rgba([255, 120, 40], heat), 3 * px);
        }
      } else if (e.kind === 'fissure') {
        const heat = 1 - ease(0.3, e.life, e.age), len = abs(e.power) * out3(e.age * 7), pts = [];
        for (let i = 0; i <= 16; i++) { const u = i / 16 * len, o = (hash(i, e.id) - 0.5) * 0.6; pts.push([e.x + e.dx * u - e.dz * o, 0.03, e.z + e.dz * u + e.dx * o]); }
        this.line(pts, rgba([60, 20, 10], heat), 9 * px); this.line(pts, rgba([255, 120, 40], heat), 4 * px);
      }
    }
    this.zones = parseZones(n.zones);
    c.lineJoin = 'round';
    for (const z of this.zones) {
      if (z.form === 'wave') {
        if (z.wait > 0) { if (z.wait < RULES.dangerSec && n.mood === 'recover') this.line(this.ring(z.x, z.z, z.half), rgba(RED, 0.9), 4 * px); continue; }
        const end = 1 - ease(z.size - 3, z.size, z.r);
        this.line(this.ring(z.x, z.z, z.r, 0.05, 0, TAU, 64), rgba([255, 110, 30], 0.5 * end), 16 * px);
        this.line(this.ring(z.x, z.z, z.r, 0.3, 0, TAU, 64), rgba([255, 190, 90], end), 5 * px);
        continue;
      }
      if (z.wait < 0) continue;
      const urgent = ease(0.6, 1, z.k), shape = this.zoneShape(z);
      this.poly(shape, rgba([150, 20, 8], 0.28 + urgent * 0.2), rgba([255, 70, 30], 0.35), 10 * px);
      this.poly(this.zoneShape(z, z.form === 'arc' ? lerp(0.3, 1, z.k) : max(0.02, z.k)), rgba([255, 60, 20], 0.3), rgba([255, 190, 110], 0.9), 2 * px);
      this.poly(shape, null, rgba(mix3(RED, [255, 150, 70], urgent), 1), 3.5 * px);
    }
  }

  scenery() {
    for (const col of this.columns) {
      const v = this.view(add(col.p, [0, 2, 0]));
      if (v[2] < 1) continue;
      this.faces.push({ depth: v[2], draw: () => this.column(col) });
    }
    const a = this.columns[0].p, b = this.columns[1].p, mid = mul(add(a, b), 0.5);
    const lv = this.view(add(mid, [0, 8.8, 0]))[2];
    if (lv > 2) this.faces.push({ depth: lv - 1, draw: () => {
      const A = add(a, [1, 8.2, 0]), B = add(b, [-1, 8.2, 0]), U = [0, 1.1, 0];
      this.poly([A, B, add(B, U), add(A, U)], '#b08060');
      this.poly([add(A, [0, 0.8, 0]), add(B, [0, 0.8, 0]), add(B, U), add(A, U)], '#d8a474');
      this.line([add(A, [0, 0.4, 0]), add(B, [0, 0.4, 0])], 'rgba(80,50,40,0.4)', 2 * this.px);
    } });
    for (const r of this.rubble) {
      if (this.view(r.p)[2] < 1.5) continue;
      this.block(frame(r.p, r.i), 0, r.s * 0.4, 0, r.s, r.s * 0.5, r.s * 0.8, SAND, { top: 0.7 });
    }
    for (let i = 0; i < 4; i++) {
      const p = mul(ahead(PI * (0.25 + i * 0.5)), 14.3), f = frame(p, i);
      if (this.view(p)[2] < 1.5) continue;
      this.block(f, 0, 0.6, 0, 0.3, 0.6, 0.3, [120, 96, 80], { top: 0.7 });
      this.block(f, 0, 1.35, 0, 0.6, 0.18, 0.6, [90, 70, 50], { bot: 0.5 });
      const fire = add(p, [0, 1.9, 0]);
      this.faces.push({ depth: this.view(fire)[2] - 0.7, draw: () => { const fl = 0.85 + 0.15 * sin(this.t * 13 + i); this.glow(fire, 2.2 * fl, [255, 120, 40], 0.7); this.glow(fire, 0.7, [255, 220, 140], 1); } });
    }
  }
  column(col) {
    const c = this.c, base = this.proj(col.p), top = this.proj(add(col.p, [0, col.h, 0]));
    if (!base || !top) return;
    const w0 = 0.75 * base[2], w1 = 0.62 * top[2];
    const side = dot(this.r, SUN) > 0 ? 1 : -1;
    const g = c.createLinearGradient(base[0] - w0 * side, 0, base[0] + w0 * side, 0);
    g.addColorStop(0, '#6e4c48'); g.addColorStop(0.55, '#b08060'); g.addColorStop(1, '#e8b480');
    c.fillStyle = g;
    const jag = col.kind ? [[top[0] + w1, top[1] + w1 * 0.8], [top[0] + w1 * 0.3, top[1] - w1 * 0.5], [top[0] - w1 * 0.2, top[1] + w1 * 0.5], [top[0] - w1, top[1]]] : [[top[0] + w1, top[1]], [top[0] - w1, top[1]]];
    this.path([[base[0] - w0, base[1]], [base[0] + w0, base[1]], ...jag]); c.fill();
    c.strokeStyle = 'rgba(80,50,40,0.3)'; c.lineWidth = max(1, w0 * 0.08); c.beginPath();
    for (const u of [-0.55, -0.18, 0.18, 0.55]) { c.moveTo(base[0] + w0 * u, base[1]); c.lineTo(top[0] + w1 * u, top[1] + (col.kind ? w1 : 0)); }
    c.stroke();
    c.fillStyle = '#9a7058'; c.fillRect(base[0] - w0 * 1.35, base[1] - w0 * 0.6, w0 * 2.7, w0 * 0.7);
    if (!col.kind) { c.fillStyle = '#c89870'; c.fillRect(top[0] - w1 * 1.5, top[1] - w1 * 0.2, w1 * 3, w1 * 0.7); }
  }

  golem(n) {
    const [goal, rate] = golemPose(n, this.t);
    this.pose = blend(this.pose, goal, 1 - Math.exp(-rate * this.dt));
    const [drop, lean, twist, ...hands] = this.pose;
    const lit = (n.flash || 0) * 0.35 * this.prefs.flash;
    const dead = n.mood === 'dead' ? n.gt : -1;
    const heat = dead >= 0 ? 1 - ease(0.3, 2.5, dead) : n.mood === 'windup' ? 1 : n.mood === 'recover' ? 0.45 : 0.8;
    const col = n.phase === 2 ? [255, 110, 40] : AMBER;
    const mark = { col, a: heat };
    const fall = dead > 0.6 ? ease(0.6, 1.6, dead) : 0;
    let idx = 0;
    const B = (f, ...a) => {
      idx++;
      if (fall > 0) {
        const o = a.slice(0, 3), w = at(f, ...o), out = unit([w[0] - n.gx + 0.01, 0, w[2] - n.gz]);
        const to = [w[0] + out[0] * fall * 1.2, lerp(w[1], 0.5 + hash(idx) * 0.5, fall * fall), w[2] + out[2] * fall * 1.2];
        f = child(frame(to, n.gyaw + idx), 0, 0, 0, fall * hash(idx, 2) * 1.5, 0, fall * (hash(idx, 3) - 0.5));
        a[0] = a[1] = a[2] = 0;
      }
      a[7] = { ...(a[7] || {}), lit };
      this.block(f, ...a);
    };
    const L = (a, b, side, w0, w1, colr, o = {}) => { const f = along(a, b, side), l = hypot(...sub(a, b)); B(f, 0, -l / 2, 0, 1, l / 2 + 0.08, o.deep ?? 1, colr, { ...o, top: w0, bot: w1 }); };
    const root = frame([n.gx, n.glift, n.gz], n.gyaw);
    const hips = child(root, 0, 2.2 - drop, 0, lean * 0.3, twist * 0.35);
    const chest = child(hips, 0, 0.5, 0, lean * 0.7, twist * 0.65);
    B(hips, 0, -0.1, 0, 1.05, 0.5, 0.75, STONE, { bot: 0.8, mark });
    B(chest, 0, 0.45, 0, 1.0, 0.5, 0.75, STONE, { bot: 0.85 });
    B(chest, 0, 1.5, -0.1, 1.65, 0.85, 1.05, STONE2, { bot: 0.72, mark: { col, a: heat, shape: [[[0.5, 0.75], [0.62, 0.5], [0.5, 0.25], [0.38, 0.5], [0.5, 0.75]], [[0.38, 0.5], [0.15, 0.7]], [[0.62, 0.5], [0.85, 0.7]]] } });
    for (let i = -2; i <= 2; i++) B(child(chest, i * 0.55, 2.2, 0.6, -0.5, 0, -i * 0.25), 0, 0.6, 0, 0.24, 0.7 - abs(i) * 0.12, 0.24, STONE, { top: 0.6 });
    const head = child(chest, 0, 2.15, -0.95, -lean * 0.6);
    B(head, 0, 0.35, -0.15, 0.5, 0.45, 0.48, STONE2, { top: 0.8 });
    B(head, 0, 0.62, -0.6, 0.55, 0.12, 0.14, STONE);
    const walk = n.mood === 'stalk' ? sat(n.gspeed / 2.5) : 0, ph = n.gwalked / 2.2 * PI;
    this.fists = [];
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, h = hands.slice(i * 3, i * 3 + 3);
      const sh = at(chest, s * 2.05, 1.75, -0.1);
      const [el, fist] = elbow(sh, at(root, s * h[0], h[1], h[2]), 1.6, 2.1, add(mul(root.x, s), [0, -0.3, 0]));
      B(child(chest, s * 2.05, 2.05, -0.1, 0, 0, -s * 0.2), 0, 0.1, 0, 0.75, 0.6, 0.8, STONE2, { top: 0.75 });
      B(child(chest, s * 2.3, 2.6, -0.1, 0, 0, -s * 0.5), 0, 0.4, 0, 0.2, 0.5, 0.2, STONE, { top: 0.3 });
      L(sh, el, root.x, 0.5, 0.45, STONE);
      L(el, fist, root.x, 0.5, 0.68, STONE2, { mark });
      B(along(el, fist, root.x), 0, -2.2, 0, 0.6, 0.45, 0.6, STONE, { bot: 0.85 });
      this.fists.push(fist);
      const st = sin(ph + i * PI) * walk, up = max(0, cos(ph + i * PI)) * 0.5 * walk;
      const hip = at(hips, s * 0.85, -0.1, 0);
      const [knee, foot] = elbow(hip, at(root, s * 1.2, 0.45 + up + (n.glift > 0.5 ? 0.5 : 0), -st * 0.8 + (i ? -0.25 : 0.25)), 1.0, 0.95, mul(root.z, -1));
      L(hip, knee, root.x, 0.55, 0.45, STONE);
      L(knee, foot, root.x, 0.5, 0.5, STONE2, { mark });
      B({ ...root, o: foot }, 0, -0.2, -0.25, 0.55, 0.28, 0.75, STONE, { top: 0.85 });
    }
    this.core = at(chest, 0, 1.45, -1.3);
    this.eyes = [at(head, -0.22, 0.42, -0.68), at(head, 0.22, 0.42, -0.68)];
    this.heat = heat; this.gcol = col;
    this.gfront = dot(mul(chest.z, -1), unit(sub(this.eye, this.core)));
    const d = this.view(this.core)[2];
    if (this.gfront > -0.1 && fall < 0.5) this.faces.push({ depth: d - 1.2, draw: () => {
      this.glow(this.core, 1.8, col, 0.75 * heat); this.glow(this.core, 0.6, [255, 230, 170], heat);
      for (const e of this.eyes) this.glow(e, 0.45, [255, 200, 110], heat);
    } });
    if (n.mood === 'windup') {
      const k = sat(n.gt / n.glong);
      this.fists.forEach((f, i) => {
        if ((n.move === 'sweep' || n.move === 'fissure') && (i === 0) !== (n.side > 0)) return;
        this.faces.push({ depth: this.view(f)[2] - 1.5, draw: () => { this.glow(f, 1.4 + 1.6 * k, [255, 90, 30], 0.5 + 0.5 * k); this.glow(f, 0.6 + 0.5 * k, [255, 210, 140], k); } });
      });
    }
  }

  knight(n) {
    const S = 1.12, dt = this.dt;
    const moving = n.act === 'free' ? sat(n.speed / 4.5) : 0;
    this.run += (moving - this.run) * min(1, dt * 14);
    const ph = n.walked / 1.7 * PI, st = sin(ph) * this.run;
    let pose = { hand: mix3([0.34, 1.05, -0.32], [0.4, 1.0, -0.05], this.run), dir: unit(mix3([-0.15, 0.55, -0.8], [0.3, -0.35, 0.9], this.run)), twist: -0.25 * (1 - this.run) + st * 0.2, lean: lerp(0.12, 0.38, this.run) };
    let spin = 0, rise = 0, drop = 0.08 + abs(cos(ph)) * 0.05 * this.run, rate = 22;
    if (n.act === 'strike') {
      const long = n.combo === 2 ? 0.62 : 0.42, q = swing(n.combo, swingK(n.combo, n.kt)), b = ease(long * 0.62, long, n.kt);
      pose = { hand: mix3(q.hand, pose.hand, b), dir: unit(mix3(q.dir, pose.dir, b)), twist: lerp(q.twist, pose.twist, b), lean: lerp(q.lean, pose.lean, b) };
      drop = 0.16; rate = 80;
    } else if (n.act === 'roll') {
      const u = sat(n.kt / 0.5), tuck = ease(0, 0.15, u) * (1 - ease(0.7, 1, u));
      spin = u < 0.82 ? TAU * ease(0.02, 0.82, u) : 0; drop = 0.1 + 0.3 * tuck; rise = -0.15 * tuck; pose.lean = 0.9 * tuck; rate = 45;
    } else if (n.act === 'hurt') { pose.lean = -0.4 * (1 - ease(0.2, 0.45, n.kt)); pose.hand = [0.55, 1.3, 0.1]; rate = 30; }
    else if (n.act === 'down') { const f = ease(0, 0.6, n.kt); spin = -1.45 * f; rise = -0.75 * f; pose.hand = [0.7, 1.2, 0]; pose.dir = unit([0.8, 0.6, 0]); }
    else if (n.act === 'cheer') { pose.hand = [0.3, 1.95, -0.15]; pose.dir = unit([0.1, 1, -0.1]); pose.lean = -0.08; rate = 10; }
    const k = 1 - Math.exp(-rate * dt), o = this.kp ?? pose;
    this.kp = pose = { hand: mix3(o.hand, pose.hand, k), dir: unit(mix3(o.dir, pose.dir, k)), twist: lerp(o.twist, pose.twist, k), lean: lerp(o.lean, pose.lean, k) };

    const ground = frame([n.kx, 0, n.kz], n.kyaw);
    const piv = child(ground, 0, (0.9 + rise) * S, 0, spin);
    const root = child(piv, 0, -0.9 * S, 0);
    const R = (x, y, z) => at(root, x * S, y * S, z * S);
    const body = child(root, 0, (1 - drop) * S, 0, pose.lean, pose.twist);
    const tint = n.act === 'hurt' && n.hurt > 0.5 ? [220, 90, 80] : COBALT;
    const lit = n.mercy && floor(this.t * 12) % 2 ? 0.12 : 0;
    const B = (f, x, y, z, a, b, c, col, o = {}) => this.block(f, x * S, y * S, z * S, a * S, b * S, c * S, col, { lit, group: -0.6, ...o });
    const L = (a, b, w0, w1, col) => this.limb(a, b, root.x, w0 * S, w1 * S, col, { lit, group: -0.6, pad: 0.02 });
    B(body, 0, 0.25, 0, 0.2, 0.27, 0.13, tint, { bot: 0.75 });
    B(body, 0, 0.02, 0, 0.17, 0.05, 0.12, [120, 84, 50]);
    B(body, 0, -0.15, 0, 0.19, 0.16, 0.13, tint, { top: 0.85 });
    const head = child(body, 0, 0.56 * S, 0, -pose.lean * 0.7, -pose.twist * 0.7);
    B(head, 0, 0.1, 0, 0.14, 0.12, 0.15, tint, { top: 0.9, cut: 0.5 });
    B(head, 0, 0.27, 0.03, 0.12, 0.06, 0.13, tint, { top: 0.35, cut: 0.5 });
    B(head, 0, 0.12, -0.13, 0.08, 0.08, 0.03, [16, 18, 30]);
    const hand = R(...pose.hand);
    let grip = hand;
    for (const s of [1, -1]) {
      const sh = at(body, s * 0.25 * S, 0.46 * S, 0);
      B(body, s * 0.27, 0.48, 0, 0.11, 0.08, 0.13, STEEL, { top: 0.7 });
      const [el, hd] = elbow(sh, s > 0 ? hand : R(-0.32, 1.08, -0.25 + st * 0.2), 0.3 * S, 0.3 * S, add(mul(body.x, s), [0, -0.6, 0]));
      L(sh, el, 0.065, 0.055, tint); L(el, hd, 0.055, 0.045, STEEL);
      if (s > 0) grip = hd;
      const f = (s > 0 ? st : -st) * 0.45 + (s > 0 ? -0.2 : 0.22) * (1 - this.run), lift = max(0, cos(ph + (s > 0 ? 0 : PI))) * 0.3 * this.run;
      const hip = R(s * 0.11, 0.98 - drop, 0);
      const [kn, ft] = elbow(hip, R(s * 0.15, 0.08 + lift + (n.act === 'roll' ? 0.3 : 0), -f), 0.46 * S, 0.48 * S, mul(root.z, -1));
      L(hip, kn, 0.09, 0.07, DARK); L(kn, ft, 0.075, 0.06, STEEL);
    }
    // cloak
    const flow = 0.12 + this.run * 0.6 + (n.act === 'strike' ? 0.3 : 0);
    const N = 6, grid = [];
    for (let j = 0; j <= 3; j++) {
      const v = j / 3, row = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N * 2 - 1, w = lerp(0.24, 0.4, v), fold = (i % 2 ? 0.05 : 0) * v;
        const wave = sin(this.t * 7 + i * 1.3 + j) * 0.04 * v * (0.5 + this.run * 2);
        row.push(at(body, u * w * S, (0.52 - v * (1.12 - flow * 0.5) + (j === 3 && i % 2 ? 0.05 : 0)) * S, (0.15 - u * u * 0.12 * (1 - v * 0.5) + v * (0.14 + flow * 0.8) + fold + wave) * S));
      }
      grid.push(row);
    }
    const cm = at(body, 0, 0, 0.35);
    this.faces.push({ depth: this.view(cm)[2] - 0.6, draw: () => {
      const c = this.c;
      for (let i = 0; i < N; i++) {
        const u = (i + 0.5) / N * 2 - 1;
        const fill = this.shade(tint, unit(add(add(body.z, mul(body.x, u * 0.9 + (i % 2 ? 0.35 : -0.35))), [0, 0.15, 0])), lit);
        this.poly([grid[0][i], grid[0][i + 1], grid[1][i + 1], grid[2][i + 1], grid[3][i + 1], grid[3][i], grid[2][i], grid[1][i]], fill, fill, 1.5);
      }
      this.line(grid[3], '#d8a850', 2 * this.px);
      const e = this.proj(mix3(grid[1][3], grid[2][3], 0.3));
      if (e && dot(body.z, sub(this.eye, cm)) > 0) { c.strokeStyle = '#d8a850'; c.lineWidth = max(1, 0.025 * e[2]); c.beginPath(); c.arc(e[0], e[1], 0.08 * e[2], 0, TAU); c.stroke(); }
    } });
    // blade
    const dir = sub(at(root, ...pose.dir), root.o), tip = add(grip, mul(dir, 1.4 * S));
    const charged = n.riposte || (n.act === 'strike' && n.charged);
    this.faces.push({ depth: this.view(mix3(grip, tip, 0.5))[2] - 0.8, draw: () => {
      const a = this.proj(grip), b = this.proj(tip); if (!a || !b) return;
      const c = this.c;
      if (charged) { this.glow(mix3(grip, tip, 0.5), 1.2, BLUE, 0.8); }
      c.lineCap = 'round';
      c.strokeStyle = charged ? '#8cc8ff' : '#9fb4d0'; c.lineWidth = max(2, 0.09 * a[2]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.strokeStyle = '#f4f8ff'; c.lineWidth = max(1, 0.035 * a[2]); c.stroke();
    } });
    this.ground = ground;
  }

  effects(n) {
    const c = this.c, dt = this.dt, fl = 0.4 + 0.6 * this.prefs.flash;
    c.lineCap = 'round'; c.lineJoin = 'round';
    // sword arc
    if (n.act === 'strike') {
      const hit = n.combo === 2 ? 0.12 : 0.07, life = hit * 2.4 + 0.16;
      if (n.kt > hit * 0.4 && n.kt < life) {
        const head = swingK(n.combo, n.kt), tail = max(0.1, head - 0.6), fade = 1 - ease(hit * 1.8, life, n.kt), outer = [], inner = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14, q = swing(n.combo, lerp(tail, head, u));
          const P2 = (r) => at(this.ground, ...mul(add(q.hand, mul(q.dir, r)), 1.12));
          outer.push(P2(1.6)); inner.push(P2(1.6 - 1.0 * u));
        }
        c.globalCompositeOperation = 'lighter';
        this.poly([...outer, ...inner.reverse()], rgba([90, 160, 255], 0.45 * fade));
        this.line(outer, rgba([220, 240, 255], fade), 3 * this.px);
        c.globalCompositeOperation = 'source-over';
      }
    }
    if (n.open && n.state === 'playing' && !(n.move === 'embers' && n.gt < 1.6)) {
      const d = unit([n.kx - n.gx, 0, n.kz - n.gz]), p = [n.gx + d[0] * 2.2, 1.9, n.gz + d[2] * 2.2], s = this.proj(p), pulse = 0.75 + 0.25 * sin(this.t * 9);
      this.glow(p, 1.3, BLUE, 0.7 * pulse);
      if (s) { const r = 0.35 * s[2] * pulse; c.fillStyle = '#e0f0ff'; this.path([[s[0], s[1] - r], [s[0] + r * 0.25, s[1] - r * 0.25], [s[0] + r, s[1]], [s[0] + r * 0.25, s[1] + r * 0.25], [s[0], s[1] + r], [s[0] - r * 0.25, s[1] + r * 0.25], [s[0] - r, s[1]], [s[0] - r * 0.25, s[1] - r * 0.25]]); c.fill(); }
    }
    for (const z of this.zones) if (z.move === 'embers' && z.wait > 0) {
      const p = [z.x + 1.5 * (1 - z.k), 14 * (1 - z.k * z.k) + 0.3, z.z];
      c.globalCompositeOperation = 'lighter'; this.line([p, add(p, [0.5, 4, 0])], 'rgba(255,120,40,0.6)', 8 * this.px); c.globalCompositeOperation = 'source-over';
      this.glow(p, 1.8, [255, 120, 40], 1); this.glow(p, 0.6, [255, 230, 170], 1);
    }
    for (const e of this.fx) {
      e.age += dt;
      const k = e.age / e.life, p = [e.x, e.y, e.z];
      if (k >= 1) continue;
      if (e.r) {
        if (e.age < 0.5) {
          const u = e.age / 0.5;
          this.glow([e.x, 1, e.z], e.r * 1.6, [255, 130, 50], (1 - u) * fl);
          this.line(this.ring(e.x, e.z, e.r * (0.4 + 0.9 * out3(u)), 0.2), rgba([255, 180, 100], 1 - u), 5 * this.px);
        }
        if (e.age < 1.4) for (let i = 0; i < 10; i++) {
          const u = e.age / 1.4, d = ahead(i / 10 * TAU + e.id), s = this.proj([e.x + d[0] * e.r * (0.5 + out3(u)), 0.5 + u * 1.5, e.z + d[2] * e.r * (0.5 + out3(u))]);
          if (s) { const r = min(300, (0.9 + u * 1.6) * s[2]); c.globalAlpha = 0.5 * (1 - u); c.drawImage(this.sprite([190, 150, 115]), s[0] - r, s[1] - r, r * 2, r * 2); c.globalAlpha = 1; }
        }
      } else if (e.kind === 'sweep') {
        const yaw = Math.atan2(-e.dx, -e.dz), w = e.side > 0 ? 1 : -1, h = lerp(-0.2, 1, out3(k * 1.6));
        const A = (u) => yaw + w * lerp(-1.35, 1.35, sat(u));
        c.globalCompositeOperation = 'lighter';
        this.line(this.ring(e.x, e.z, e.power * 0.9, 1, A(h - 0.9), A(h), 20), rgba([255, 100, 30], 0.6 * (1 - k)), 18 * this.px);
        this.line(this.ring(e.x, e.z, e.power * 0.9, 1, A(h - 0.9), A(h), 20), rgba([255, 210, 150], 1 - k), 4 * this.px);
        c.globalCompositeOperation = 'source-over';
      } else if (e.kind === 'fissure') {
        const rise = out3(e.age * 10) * (1 - ease(0.7, 1.3, e.age)), len = abs(e.power);
        if (rise > 0.02) for (let i = 0; i < 14; i++) {
          const u = (i + 0.5) / 14 * len, o = (hash(i, e.id) - 0.5) * 1.6, q = [e.x + e.dx * u - e.dz * o, 0, e.z + e.dz * u + e.dx * o];
          if (hypot(q[0], q[2]) > 14.5) continue;
          const a = this.proj(q), b = this.proj(add(q, [0, (1 + hash(i, 3) * 1.4) * rise, 0]));
          if (!a || !b) continue;
          const w = 0.35 * a[2];
          c.fillStyle = i % 4 ? '#4a4046' : '#ff7a30'; this.path([[a[0] - w, a[1]], [b[0] + w * 0.3, b[1]], [a[0] + w, a[1]]]); c.fill();
        }
      } else if (e.kind === 'perfect') {
        this.line(this.ring(e.x, e.z, 0.5 + 2.4 * out3(k), 0.15), rgba(BLUE, 1 - k), 4 * this.px);
        this.glow([e.x, 1.1, e.z], 2, BLUE, (1 - k) * fl);
      } else if (e.kind === 'hurt') this.glow([e.x, 1.1, e.z], 2.5, RED, (1 - k) * fl);
      else if (e.kind === 'roar') for (let i = 0; i < 3; i++) { const u = sat((e.age - i * 0.15) / 0.7); if (u > 0 && u < 1) this.line(this.ring(e.x, e.z, 2 + 9 * out3(u), 0.3 + i * 1.2), rgba(AMBER, 0.6 * (1 - u)), 3 * this.px); }
      else if (e.kind === 'shift' || e.kind === 'kill') {
        this.glow([n.gx, 3, n.gz], 8, [255, 170, 90], (1 - k) * fl);
        this.line(this.ring(n.gx, n.gz, 1.5 + 11 * out3(k), 0.2, 0, TAU, 48), rgba([255, 200, 130], 1 - k), 6 * this.px);
      } else {
        const big = e.kind === 'hit' ? 1 : 1.6, col = e.kind === 'riposte' ? BLUE : [255, 200, 120];
        this.glow(p, 1.4 * big, col, (1 - k) * fl);
        const s = this.proj(p);
        if (s) {
          const a = e.n === 2 ? 1.57 : e.n ? -0.5 : 0.45, l = (0.9 + k) * big * s[2], w = 0.1 * big * s[2] * (1 - k);
          c.fillStyle = rgba([255, 255, 255], (1 - k) * fl);
          this.path([[s[0] - cos(a) * l, s[1] - sin(a) * l], [s[0] - sin(a) * w, s[1] + cos(a) * w], [s[0] + cos(a) * l, s[1] + sin(a) * l], [s[0] + sin(a) * w, s[1] - cos(a) * w]]); c.fill();
        }
      }
    }
    this.fx = this.fx.filter((e) => e.age < e.life);
    c.globalCompositeOperation = 'lighter';
    for (const b of this.bits) {
      b.life -= dt; b.v[1] -= b.g * dt; b.p = add(b.p, mul(b.v, dt));
      const a = this.proj(b.p), t = this.proj(sub(b.p, mul(b.v, 0.03)));
      if (!a || !t || b.life <= 0) continue;
      c.strokeStyle = rgba(b.col, b.life / b.max); c.lineWidth = max(1.5, b.size * a[2] * 0.6);
      c.beginPath(); c.moveTo(t[0], t[1]); c.lineTo(a[0] + 0.1, a[1]); c.stroke();
    }
    // drifting embers
    const count = 24 + ((this.rage * 40) | 0);
    for (let i = 0; i < count; i++) {
      const u = (this.t / (4 + hash(i) * 4) + hash(i, 1)) % 1, d = ahead(hash(i, 2) * TAU), r = 3 + hash(i, 3) * 13;
      const s = this.proj([d[0] * r + u * 2, u * 8, d[2] * r]);
      if (!s) continue;
      c.fillStyle = rgba(i < 24 ? [255, 220, 170] : [255, 140, 50], sin(u * PI) * 0.8);
      const z = min(5 * this.px, max(1.5, 0.04 * s[2])); c.beginPath(); c.arc(s[0], s[1], z * 0.6, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }

  grade(n) {
    const { c, W, H } = this, f = this.prefs.flash;
    const red = max((n.hurt || 0) * 0.8, n.state === 'playing' && n.pips === 1 ? 0.25 : 0) * f, blue = (n.perfect || 0) * f;
    const g = c.createRadialGradient(W / 2, H / 2, min(W, H) * 0.35, W / 2, H / 2, hypot(W, H) * 0.6);
    const col = red > 0.05 ? [170, 16, 8] : blue > 0.05 ? [30, 80, 180] : [26, 12, 8];
    g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.5 + max(red, blue) * 0.4));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (n.state === 'lost') { c.fillStyle = 'rgba(30,24,28,0.4)'; c.fillRect(0, 0, W, H); }
  }
  async still(fixed) { this.draw(16.7, fixed); }
  close() {}
}
