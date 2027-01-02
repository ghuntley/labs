// The people in the background: where they stand, how they walk and what they attend to.
// Pure simulation. streetlife.js gives them bodies.
import { free, blocked, findPath, moveBody } from '../../core/layouts.js';
import { clamp, damp, dampAngle, wrap, rng, hashStr, sat, TAU } from '../../core/util.js';
import { T } from '../../core/tuning.js';

// How each place is peopled.
//   more: crowd size against the set's own count     still: share who stand about     pairs: share of walkers in company
//   kerb: how strongly walkers keep to the sides     carry: things carried     dyes: colours for repeated bodies
const NIGHT = ['#3a3e48', '#6a2a2a', '#2a4a6a', '#5a5a3a', '#8a8070', '#1e1e22', '#4a3a5a', '#7a5a2a', '#2e4a40'];
const BRIGHT = ['#c8b8a0', '#b05a40', '#4a7a90', '#d0c8b8', '#7a8a5a', '#c09040', '#8a5a70', '#e0e0d8'];
const WARM = ['#6a4a30', '#3a4a5a', '#7a3a2a', '#8a7a60', '#4a5a40', '#5a4a5a'];
const SUIT = ['#2a2e38', '#4a4e58', '#3a3440', '#6a645c', '#24344a'];
export const LIFE = {
  ninsei: { more: 1.25, still: 0.25, pairs: 0.3, kerb: 0.2, left: true, brolly: 0.55, carry: ['pack', 'tote', 'case', 'pack'], idle: ['', 'text', 'look', 'crossed', 'think'], browse: ['think', 'look', 'crossed', ''], dyes: NIGHT },
  sprawl: { more: 1.2, still: 0.2, pairs: 0.25, kerb: 0.6, carry: ['case', 'pack', 'tote', 'case'], idle: ['', 'text', 'crossed', 'look', 'idle2'], browse: ['look', 'think', ''], dyes: NIGHT, brisk: 1.1 },
  bazaar: { more: 1.15, still: 0.35, pairs: 0.4, kerb: 0.1, carry: ['tote', 'tote', 'pack'], idle: ['', 'crossed', 'look', 'hold', 'idle2'], browse: ['think', 'reach', 'look', 'crossed'], dyes: WARM, brisk: 0.95 },
  freeside: { more: 1.15, still: 0.25, pairs: 0.45, kerb: 0.4, carry: ['tote', 'tote'], idle: ['', 'hold', 'look', 'text'], browse: ['look', 'think', 'hold', ''], dyes: BRIGHT, brisk: 0.95 },
  'freeside:night': { idle: ['hold', 'drink', 'dance', 'look', ''], browse: ['hold', 'look', ''] },
  lobby: { more: 1, roam: 0.5, carry: ['case'], idle: ['', 'text', 'idle2', 'crossed'], dyes: SUIT, doors: [[0, 13], [-4, 13], [4, 13], [-2, -15], [2, -15], [-12.5, -8], [12.5, 6], [-12.5, 8], [12.5, -10]] },
  dome: { more: 1.4, idle: ['crossed', 'hold', '', 'drink', 'idle2'], dyes: NIGHT },
  arcade: { more: 1.2, dyes: NIGHT },
  chat: { idle: ['drink', 'hold', ''], dyes: NIGHT, table: true },
  resto: { idle: ['hold', ''], dyes: SUIT, table: true },
  jarre: { dyes: NIGHT, table: true },
  meadow: { idle: ['', 'hold', 'look', 'idle2'], dyes: BRIGHT },
};
export const lifeOf = (id, v) => ({ more: 1, still: 0.2, pairs: 0.25, kerb: 0.3, brolly: 0.4, carry: [], idle: ['', 'idle2', 'idle3', ''], browse: ['look', 'think', ''], dyes: NIGHT, brisk: 1, ...LIFE[id], ...LIFE[id + ':' + v] });

const SAYS = ['say', 'say2', 'say3', 'sayCalm', 'sayCalm', 'sayCool', 'sayExcited', 'laugh'];
const HEARS = ['listen', 'listenCalm', 'listenCalm', 'nod', 'laugh', 'listen'];
const CHEERS = ['cheer', 'cheer', 'clap', 'sayExcited', 'sayAngry'];
const SEATED = new Set(['sit', 'table', 'ponder']);

const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export class Crowd {
  // o: { id, v, L, n, fixed: [[x,z,yaw,pose,y]], more, panic, umbrellas, focus: {x,z} }
  constructor(o) {
    this.o = o; this.L = o.L; this.A = o.L.areas[0]; this.life = lifeOf(o.id, o.v); this.r = rng(hashStr(o.id + (o.v || '')) + 7);
    this.list = []; this.groups = []; this.t = 0; this.excite = 0; this.marks = Object.values(o.L.marks);
    this.z0 = this.A[1] - 5; this.z1 = this.A[3] + 5;
    this.focus = o.focus || { x: 0, z: this.A[3] };
    this.populate();
  }
  static size(id, v, n, k) { return n ? Math.max(1, Math.round(n * k * lifeOf(id, v).more)) : 0; }

  add(x, z, yaw, more = {}) {
    const r = this.r, c = { i: this.list.length, x, z, y: 0, yaw, home: yaw, hx: x, hz: z, walk: false, speed: 0, pace: 1.3, pose: '', clip: null, talk: false, look: 0, lookP: 0,
      ph: r() * 100, next: r() * 6, curious: r() < 0.55, carry: null, brolly: false, fade: 1, moved: false, ...more };
    this.list.push(c); return c;
  }
  clear(x, z, gap = 1.5, own = 0.8) {
    if (!free(this.L, x, z, 0.4)) return false;
    for (const m of this.marks) if (Math.hypot(m[0] - x, m[1] - z) < gap) return false;
    for (const c of this.list) if (!c.walk && Math.hypot(c.x - x, c.z - z) < own) return false;
    return true;
  }
  group(members, kind = 'chat') {
    const g = { m: members, kind, who: this.r.int(0, members.length - 1), next: this.r.range(1, 5), x: 0, z: 0 };
    for (const c of members) { c.g = g; g.x += c.x / members.length; g.z += c.z / members.length; }
    this.groups.push(g); this.turn(g); return g;
  }
  // Hand the floor to someone else in a group.
  turn(g) {
    const r = this.r; g.who = (g.who + 1 + (g.m.length > 2 ? r.int(0, g.m.length - 2) : 0)) % g.m.length; g.next = r.range(T.crowdTurnSec * 0.6, T.crowdTurnSec * 1.5);
    const laugh = r() < 0.15;
    g.m.forEach((c, i) => {
      if (c.alarmed) return;
      const says = i === g.who; c.talk = says;
      if (SEATED.has(c.pose) || c.pose === 'hold' || c.pose === 'drink') return;
      c.pose = ''; c.clip = says ? r.pick(SAYS) : laugh ? 'laugh' : r() < 0.15 ? null : r.pick(HEARS);
      if (!c.clip && !says) c.pose = r() < 0.5 ? 'crossed' : '';
    });
  }
  // Two or three people in a loose ring.
  circle(x, z, n, gap = 1.5) {
    const r = this.r, R = n === 2 ? 0.55 : 0.7, a0 = r() * TAU, at = [];
    for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + r.range(-0.2, 0.2), px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R; if (!this.clear(px, pz, gap)) return 0; at.push([px, pz]); }
    this.group(at.map(([px, pz]) => this.add(px, pz, Math.atan2(x - px, z - pz) + r.range(-0.15, 0.15), { pose: this.life.idle.includes('hold') && r() < 0.3 ? 'hold' : '' })));
    return n;
  }

  populate() {
    const { id, n, fixed = [], panic } = this.o, L = this.L, r = this.r, life = this.life;
    let left = n;
    // places the set keeps for people; shopkeepers on a street come on top of the passers-by
    const nf = Math.min(fixed.length, L.street ? Math.max(1, Math.floor(n / 4)) : n);
    const placed = [];
    for (let i = 0; i < nf; i++) {
      const f = fixed[i], sit = f[3] === 'sit';
      placed.push(this.add(f[0], f[1], f[2], { y: f[4] || 0, fixed: true, pose: sit ? (life.table ? 'table' : 'sit') : f[3] || (r() < 0.5 ? r.pick(life.idle) : '') }));
    }
    if (!L.street) left -= nf;
    // neighbours the set placed together keep each other company
    for (const c of placed) {
      if (c.g) continue;
      const near = [c, ...placed.filter(o => o !== c && !o.g && SEATED.has(o.pose) === SEATED.has(c.pose) && Math.hypot(o.x - c.x, o.z - c.z) < (SEATED.has(c.pose) ? 2.3 : 1.8))].slice(0, 4);
      if (near.length > 1 && (SEATED.has(c.pose) || near.some(o => o.pose === 'talk'))) { for (const o of near) if (o.pose === 'talk') o.pose = ''; this.group(near); }
    }
    if (fixed.length && !L.street && !this.o.more) return;
    if (L.street) this.street(left);
    else if (panic) this.panic(left);
    else if (id === 'dome') this.arena(left);
    else if (id === 'arcade') this.arcade(left);
    else this.hall(left);
  }

  // ------------------------------------------------------------ streets
  lane(dir) {
    const [x0, , x1] = this.A, r = this.r, w = (x1 - x0) / 2, mid = (x0 + x1) / 2;
    // keep to one side by custom, and toward the kerbs where the middle is a road
    const side = r() < 0.75 ? (this.life.left ? -dir : dir) : (this.life.left ? dir : -dir);
    const u = this.life.kerb + (1 - this.life.kerb) * r() * 0.9 - (r() < 0.3 ? this.life.kerb * r() : 0);
    return mid + side * clamp(u, 0.08, 1) * (w - 0.8);
  }
  // Is the way along the street open here? Beyond its ends only the width counts.
  open(x, z, rad = 0.35) {
    const A = this.A; if (x < A[0] + rad || x > A[2] - rad) return false;
    return !blocked(this.L, x, clamp(z, A[1], A[3]), rad);
  }
  window() {
    const len = T.crowdSpanM, back = T.crowdBackM, ahead = this.ahead ?? -1;
    let a = ahead < 0 ? this.focus.z - (len - back) : this.focus.z - back, b = a + len;
    if (a < this.z0) { a = this.z0; b = Math.min(this.z1, a + len); }
    if (b > this.z1) { b = this.z1; a = Math.max(this.z0, b - len); }
    return [a, b];
  }
  street(n) {
    const r = this.r, life = this.life, A = this.A;
    let still = n >= 6 ? Math.round(n * life.still) : 0;
    const [w0, w1] = this.window();
    for (let k = 0; still > 0 && k < 200; k++) {
      const side = r() < 0.5 ? -1 : 1, z = this.along(w0, w1), edge = side < 0 ? A[0] : A[2];
      if (still >= 2 && r() < 0.5) { still -= this.circle(edge - side * r.range(1.1, 1.6), clamp(z, A[1] + 2, A[3] - 2), still >= 3 && r() < 0.35 ? 3 : 2); continue; }
      const s = this.kerbside(z); if (!s) continue;
      const browse = r() < 0.7;
      this.add(s[0], s[1], browse ? s[2] + r.range(-0.3, 0.3) : s[2] + Math.PI + r.range(-0.6, 0.6), { pose: r.pick(browse ? life.browse : life.idle), role: browse ? 'browse' : 'idle' });
      still--;
    }
    const walkers = n - this.list.filter(c => !c.fixed).length;
    for (let i = 0, k = 0; i < walkers; k++) {
      const dir = k % 2 ? 1 : -1, pair = i + 1 < walkers && r() < life.pairs;
      let x = this.lane(dir), z = this.along(w0, w1, (i + r()) / walkers);
      for (let t = 0; t < 12 && !(this.open(x, z, pair ? 0.8 : 0.4) && Math.hypot(x - this.focus.x, z - this.focus.z) > 3); t++) { x = this.lane(dir); z = r.range(w0, w1); }
      const c = this.walker(x, z, dir); i++;
      if (pair) {
        const s = x > (A[0] + A[2]) / 2 ? -1 : 1, o = this.walker(x + s * 0.65, z - dir * 0.1, dir);
        o.lead = c; o.off = s * 0.65; c.mate = o; o.mate = c; o.brolly = c.brolly && r() < 0.5; o.carry = o.brolly ? null : o.carry; i++;
      }
    }
  }
  // A point along the stretch in view, more often near than far.
  along(w0, w1, u = this.r()) { const d = 3 + (w1 - w0) * u ** 1.15; return clamp(this.focus.z + (this.ahead ?? -1) * d, w0, w1); }
  // Somewhere to stand and look into a stall or a window.
  kerbside(z) {
    const r = this.r, A = this.A, side = r() < 0.5 ? -1 : 1, edge = side < 0 ? A[0] : A[2];
    let x = edge - side * 0.55, zz = clamp(z, A[1] + 1.5, A[3] - 1.5), yaw = side * Math.PI / 2;
    const b = this.L.blocks.find(b => Math.abs((b.length === 3 ? b[1] : (b[1] + b[3]) / 2) - zz) < 6);
    if (b && r() < 0.6) {
      if (b.length === 3) { const a = r() * TAU; x = b[0] + Math.sin(a) * (b[2] + 0.55); zz = b[1] + Math.cos(a) * (b[2] + 0.55); yaw = a + Math.PI; }
      else { const s = (b[0] + b[2]) / 2 < 0 ? 1 : -1; x = s > 0 ? b[2] + 0.5 : b[0] - 0.5; zz = r.range(b[1] + 0.3, b[3] - 0.3); yaw = -s * Math.PI / 2; }
    }
    return this.clear(x, zz, 1.6, 1.0) ? [x, zz, yaw] : null;
  }
  // Move bystanders left behind to somewhere further on.
  shift(c, z0, z1, fade) {
    const r = this.r, A = this.A, m = c.g ? c.g.m : [c];
    for (let t = 0; t < 12; t++) {
      const z = clamp(r.range(z0, z1), A[1] + 1.5, A[3] - 1.5);
      if (c.g) {
        const side = r() < 0.5 ? -1 : 1, x = (side < 0 ? A[0] : A[2]) - side * r.range(1.1, 1.6), dx = x - c.g.x, dz = z - c.g.z;
        if (!m.every(o => this.clear(o.hx + dx, o.hz + dz, 1.5))) continue;
        for (const o of m) Object.assign(o, { x: o.hx + dx, z: o.hz + dz, hx: o.hx + dx, hz: o.hz + dz, fade, moved: true });
        c.g.x = x; c.g.z = z; return;
      }
      const s = this.kerbside(z); if (!s) continue;
      const yaw = s[2] + (c.role === 'browse' ? 0 : Math.PI) + r.range(-0.3, 0.3);
      Object.assign(c, { x: s[0], z: s[1], hx: s[0], hz: s[1], yaw, home: yaw, fade, moved: true }); return;
    }
  }
  walker(x, z, dir) {
    const r = this.r, life = this.life, brolly = !!this.o.umbrellas && r() < life.brolly;
    const c = this.add(x, z, dir > 0 ? 0 : Math.PI, { walk: true, dir, lane: x, vx: 0, k: r.range(0.95, 1.12) * life.brisk, brolly, carry: life.carry.length && r() < 0.4 ? r.pick(life.carry) : null, gait: r() });
    c.speed = c.pace * c.k; return c;
  }
  // Called once bodies are known, so that feet keep pace with the ground.
  setPace(c, pace) { c.pace = pace; if (c.walk && !c.run) c.speed = pace * (c.k || 1); }
  settle() { for (const c of this.list) if (c.lead) { c.pace = c.lead.pace; c.k = c.lead.k; c.speed = c.lead.speed; } }

  // Gather walkers around a new focus, as when a scene opens elsewhere on the street.
  gather(x, z, ahead = -1) {
    this.focus = { x, z }; this.ahead = ahead; this.mark = z; if (!this.L.street) return;
    const [w0, w1] = this.window(), r = this.r;
    const W = this.list.filter(c => c.walk && !c.lead);
    W.forEach((c, i) => {
      const d = (c.z - z) * ahead;
      if (c.z > w0 && c.z < w1 && d > 2.5 && d < T.crowdSpanM) return;
      this.respawn(c, this.along(w0, w1, (i + r()) / W.length), c.dir);
      if (Math.hypot(c.x - x, c.z - z) < 2.5) this.respawn(c, clamp(z + ahead * r.range(4, 20), w0, w1), c.dir);
      c.fade = 1; if (c.mate) c.mate.fade = 1;
    });
    for (const c of this.list) if (!c.walk && !c.fixed && ((c.z - z) * ahead < -2 || c.z < w0 || c.z > w1)) { const a = this.along(w0, w1); this.shift(c, a - 4, a + 4, 1); }
  }
  respawn(c, z, dir) {
    let x = this.lane(dir); for (let t = 0; t < 12 && !this.open(x, z, c.mate ? 0.8 : 0.4); t++) x = t < 8 ? this.lane(dir) : this.r.range(this.A[0] + 1, this.A[2] - 1);
    Object.assign(c, { x, z, dir, lane: x, vx: 0, yaw: dir > 0 ? 0 : Math.PI, fade: 0, moved: true, speed: c.pace * c.k });
    if (c.mate && !c.lead) { const o = c.mate, s = x > (this.A[0] + this.A[2]) / 2 ? -1 : 1; Object.assign(o, { x: x + s * 0.65, z, dir, off: s * 0.65, vx: 0, yaw: c.yaw, fade: 0, moved: true, speed: c.speed }); }
  }

  walkStreet(c, dt, others) {
    const A = this.A, mid = (A[0] + A[2]) / 2;
    let goal = c.lane, sp = c.pace * c.k;
    if (c.lead) {
      const l = c.lead; goal = l.x + c.off;
      if (!this.open(goal, c.z + c.dir * 1.5, 0.3)) goal = l.x + c.off * 0.2;
      const lag = (l.z - c.dir * (Math.abs(goal - l.x) < 0.4 ? 0.9 : 0.1) - c.z) * c.dir;
      sp = clamp(l.speed + lag * 1.5, 0.3, l.pace * 1.5);
    } else {
      // steer early around whatever stands in the lane
      for (const b of this.L.blocks) {
        const bx0 = b.length === 3 ? b[0] - b[2] : b[0], bx1 = b.length === 3 ? b[0] + b[2] : b[2], bz0 = b.length === 3 ? b[1] - b[2] : b[1], bz1 = b.length === 3 ? b[1] + b[2] : b[3];
        const ahead = c.dir > 0 ? bz0 - c.z : c.z - bz1, len = bz1 - bz0, pad = c.mate ? 1.2 : 0.6;
        if (ahead > T.crowdLookM + 1 || ahead < -len - 0.3 || goal < bx0 - pad || goal > bx1 + pad) continue;
        const l = bx0 - pad, h = bx1 + pad, okL = l > A[0] + 0.5, okH = h < A[2] - 0.5;
        goal = okL && (!okH || Math.abs(c.x - l) < Math.abs(c.x - h)) ? l : okH ? h : mid;
      }
    }
    // and around people
    let push = 0, slow = 1;
    const avoid = (o, rad, w) => {
      const dz = (o.z - c.z) * c.dir; if (dz < -0.5 || dz > T.crowdLookM) return;
      const dx = o.x - (c.x * 0.5 + goal * 0.5); if (Math.abs(dx) > rad) return;
      const side = Math.abs(dx) < 0.05 ? (this.life.left ? c.dir : -c.dir) : -Math.sign(dx);
      const near = 1 - sat(dz / T.crowdLookM);
      push += side * (rad - Math.abs(dx)) * (0.6 + near) * w;
      if (dz > 0 && dz < 1.2 && Math.abs(o.x - c.x) < 0.5) slow = Math.min(slow, 0.45 + dz * 0.4);
    };
    for (const o of this.list) if (o !== c && o !== c.mate && (!c.lead || !o.walk)) avoid(o, o.brolly || c.brolly ? 0.95 : 0.7, o.walk ? 0.8 : 1);
    for (const o of others) avoid(o, 1.0, 1.4);
    goal = clamp(goal + clamp(push, -1.2, 1.2), A[0] + 0.4, A[2] - 0.4);
    if (!this.open(goal, c.z + c.dir, 0.3)) goal = this.open(c.x, c.z + c.dir, 0.3) ? c.x : mid + (c.x - mid) * 0.5;
    c.vx = damp(c.vx, clamp((goal - c.x) * 1.6, -0.8, 0.8), 4, dt);
    c.speed = damp(c.speed, sp * slow, 3, dt);
    const nx = c.x + c.vx * dt, nz = c.z + c.dir * c.speed * dt;
    if (this.open(nx, nz, 0.25)) { c.x = nx; c.z = nz; }
    else if (this.open(c.x, nz, 0.25)) c.z = nz;
    else { const b = blocked(this.L, c.x, clamp(nz, A[1], A[3]), 0.3), bx = b ? (b.length === 3 ? b[0] : (b[0] + b[2]) / 2) : mid; const s = Math.abs(bx - mid) > 1.5 ? (bx > mid ? -1 : 1) : c.x >= bx ? 1 : -1; c.x += s * dt * 1.2; if (this.open(c.x, nz, 0.1)) c.z = nz; }
    c.yaw = dampAngle(c.yaw, Math.atan2(c.vx, c.dir * Math.max(0.5, c.speed)), 6, dt);
    if (!c.lead) {
      const [w0, w1] = this.window();
      if (c.z < w0 - 1 || c.z > w1 + 1) {
        // come back in from the far side, or from the end of the street
        const fromHigh = c.z < w0, behind = (c.z - this.focus.z) * (this.ahead ?? -1) < 0;
        if (behind) { const d = this.r() < 0.65 ? -(this.ahead ?? -1) : (this.ahead ?? -1), k = d === (this.ahead ?? -1) ? this.r.range(0.45, 0.8) : this.r.range(0.6, 1); this.respawn(c, clamp(this.focus.z + (this.ahead ?? -1) * k * (T.crowdSpanM - T.crowdBackM), w0, w1), d); }
        else this.respawn(c, fromHigh ? w1 - this.r() * 2 : w0 + this.r() * 2, fromHigh ? -1 : 1);
      }
    }
  }

  // ------------------------------------------------------------ rooms
  spot(gap = 1.5, own = 1) { const A = this.A; for (let i = 0; i < 40; i++) { const x = this.r.range(A[0] + 0.8, A[2] - 0.8), z = this.r.range(A[1] + 0.8, A[3] - 0.8); if (this.clear(x, z, gap, own)) return [x, z]; } return null; }
  hall(n) {
    const r = this.r, life = this.life, roam = Math.round(n * (life.roam || 0));
    for (let i = 0; i < roam; i++) {
      const s = this.spot(0.5, 1); if (!s) continue;
      const c = this.add(s[0], s[1], 0, { walk: true, k: r.range(1, 1.15), carry: life.carry.length && r() < 0.5 ? r.pick(life.carry) : null, path: null, wait: r() * 2 });
      this.route(c); if (c.path) c.yaw = Math.atan2(c.path[0][0] - c.x, c.path[0][1] - c.z);
    }
    let left = n - roam;
    for (let k = 0; left > 0 && k < 100; k++) {
      const s = this.spot(2.2, 2.5); if (!s) break;
      if (left >= 2 && r() < 0.7) { left -= this.circle(s[0], s[1], left >= 3 && r() < 0.4 ? 3 : 2); continue; }
      this.add(s[0], s[1], r() * TAU, { pose: r.pick(life.idle), role: 'idle' }); left--;
    }
  }
  route(c) {
    const D = this.life.doors, r = this.r;
    for (let i = 0; i < 6; i++) {
      let t = D ? r.pick(D) : this.spot(0.5, 0.5); if (!t) return;
      t = [t[0] + r.range(-0.8, 0.8), t[1] + r.range(-0.5, 0.5)];
      if (!free(this.L, t[0], t[1], 0.4) || Math.hypot(t[0] - c.x, t[1] - c.z) < 6) continue;
      c.path = findPath(this.L, c.x, c.z, t[0], t[1]); return;
    }
  }
  panic(n) {
    const r = this.r, A = this.A, ex = this.L.marks.exit || [0, A[3]];
    this.exit = [ex[0], A[3] - 0.5];
    for (let i = 0; i < n; i++) {
      const s = this.spot(1.2, 1); if (!s) continue;
      if (i % 5 === 4) { this.add(s[0], s[1], r() * TAU, { pose: r.pick(['hunker', 'fret', 'crouch', 'fret']), role: 'cower' }); continue; }
      const c = this.add(s[0], s[1], 0, { walk: true, run: r.range(3.2, 5.2), path: null, wait: 0 });
      this.flee(c); c.speed = c.run; c.yaw = Math.atan2(c.path[0][0] - c.x, c.path[0][1] - c.z);
    }
  }
  flee(c) {
    const r = this.r, A = this.A;
    // most make for the way out; some run across the hall in confusion
    let t = [this.exit[0] + r.range(-3, 3), this.exit[1]];
    if (r() < 0.3 || !free(this.L, t[0], t[1], 0.4)) t = this.spot(0.5, 0.5) || [0, A[3] - 2];
    c.path = findPath(this.L, c.x, c.z, t[0], t[1]);
  }
  walkPath(c, dt, others) {
    if (!c.path) {
      c.speed = damp(c.speed, 0, 6, dt); c.wait -= dt;
      if (c.wait <= 0) { c.pose = ''; this.route(c); c.wait = 1; }
      return;
    }
    while (c.path.length > 1 && Math.hypot(c.path[0][0] - c.x, c.path[0][1] - c.z) < 0.6) c.path.shift();
    const [tx, tz] = c.path[0], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
    if (d < 0.5 || (c.stuck || 0) > 3) {
      c.path = null; c.stuck = 0;
      if (c.run) {
        if (Math.hypot(c.x - this.exit[0], c.z - this.exit[1]) < 5) { // out through the doors and in again at the back
          for (let i = 0; i < 10; i++) { const x = this.r.range(-10, 10), z = this.r.range(this.A[1] + 1, this.A[1] + 5); if (free(this.L, x, z, 0.5)) { c.x = x; c.z = z; c.fade = 0; c.moved = true; break; } }
        }
        this.flee(c);
      } else { c.wait = this.r.range(1.5, 5); c.pose = this.r.pick(['', 'text', 'look', 'idle2']); }
      return;
    }
    let ux = dx / d, uz = dz / d, slow = 1;
    const avoid = (o, rad) => {
      const ox = o.x - c.x, oz = o.z - c.z, l = Math.hypot(ox, oz); if (l > rad * 2 || l < 1e-3) return;
      const f = (ox * ux + oz * uz) / l; if (f < 0) return;
      const side = ox * uz - oz * ux > 0 ? -1 : 1, k = (1 - l / (rad * 2)) * 1.6;
      ux += uz * side * k; uz -= (dx / d) * side * k;
      if (l < rad) slow = Math.min(slow, 0.5);
    };
    for (const o of this.list) if (o !== c) avoid(o, 0.6);
    for (const o of others) avoid(o, 0.9);
    const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    c.yaw = dampAngle(c.yaw, Math.atan2(ux, uz), c.run ? 7 : 5, dt);
    c.speed = damp(c.speed, (c.run || c.pace * c.k) * slow, 4, dt);
    const ox = c.x, oz = c.z, s = c.speed * dt;
    moveBody(this.L, c, Math.sin(c.yaw) * s, Math.cos(c.yaw) * s, 0.3);
    c.stuck = Math.hypot(c.x - ox, c.z - oz) < s * 0.2 ? (c.stuck || 0) + dt : 0;
  }

  arcade(n) {
    const r = this.r, slots = [];
    for (const [x, yaw, z0, z1] of [[-3.75, -Math.PI / 2, -8.5, 4.5], [3.75, Math.PI / 2, -8.5, 4.5], [-1.05, Math.PI / 2, -5.5, 1.5], [1.05, -Math.PI / 2, -5.5, 1.5]])
      for (let z = z0; z <= z1; z += 0.95) slots.push([x, z + r.range(-0.1, 0.1), yaw, r()]);
    slots.sort((a, b) => a[3] - b[3]);
    let k = 0;
    for (const [x, z, yaw] of slots) {
      if (k >= n) break;
      if (this.marks.some(m => Math.hypot(m[0] - x, m[1] - z) < 1.3) || this.list.some(c => Math.hypot(c.x - x, c.z - z) < 1.1)) continue;
      this.add(x, z, yaw + r.range(-0.1, 0.1), { pose: 'work', role: 'play' }); k++;
      // now and then someone looks on over a shoulder
      if (k < n && r() < 0.25) {
        const bx = x - Math.sin(yaw) * 0.75, bz = z + 0.45;
        if (this.clear(bx, bz, 1.2, 0.6)) { this.add(bx, bz, Math.atan2(x - bx + Math.sin(yaw), z - bz), { pose: r.pick(['crossed', 'clap', '', 'hold']), role: 'fan' }); k++; }
      }
    }
  }

  arena(n) {
    const r = this.r, P = this.L.path || [], R0 = this.L.blocks[0][2];
    const ok = (x, z) => {
      if (!this.clear(x, z, 1.8, 0.62)) return false;
      if (Math.abs(x - 1) < 2.6 && z > 0) return false; // the way in from the doors
      for (let i = 0; i + 1 < P.length; i++) if (segDist(x, z, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]) < 1.7) return false;
      return true;
    };
    let k = 0;
    // a few queue at the food stalls
    for (const x of [-3.4, -2.5, 2.6, 3.5]) if (k < n / 6 && this.clear(x, -14.3, 1.5, 0.7)) { this.add(x, -14.2 + r() * 0.3, Math.PI + r.range(-0.3, 0.3), { pose: r.pick(['', 'hold', 'crossed', 'think']), role: 'idle' }); k++; }
    // the rest press toward the ring in clumps
    const clumps = Array.from({ length: 9 }, (_, i) => 0.5 + (i + r() * 0.6) / 9 * (TAU - 1));
    for (let t = 0; k < n && t < 3000; t++) {
      const a = clumps[t % clumps.length] + (r() + r() - 1) * 0.45, d = R0 + 1.0 + Math.pow(r(), 1.6) * 3.2, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!ok(x, z)) continue;
      this.add(x, z, Math.atan2(-x, -z) + r.range(-0.25, 0.25), { pose: r.pick(this.life.idle), role: 'watch', keen: r() }); k++;
    }
    for (const c of this.list) if (c.role === 'watch') c.base = c.pose;
  }

  // ------------------------------------------------------------ each frame
  // ctx: { p: player or null, others: [{x,z}], fight, excite (0..1), burst }
  update(dt, ctx = {}) {
    this.t += dt; const r = this.r, p = ctx.p, others = ctx.others || [];
    if (p) {
      // which way along the street the player is heading
      if (this.L.street) { const d = (p.z - (this.mark ?? p.z)) * (this.ahead ?? -1); if (this.mark === undefined || d > 0) this.mark = p.z; else if (d < -6) { this.ahead = -(this.ahead ?? -1); this.mark = p.z; } }
      this.focus = p;
    }
    this.excite = damp(this.excite, ctx.excite || 0, (ctx.excite || 0) > this.excite ? 5 : 0.6, dt);
    for (const g of this.groups) if ((g.next -= dt) <= 0) this.turn(g);
    for (const c of this.list) {
      if (c.fade < 1) c.fade = Math.min(1, c.fade + dt * 1.5);
      if (c.walk) { if (this.L.street) this.walkStreet(c, dt, others); else this.walkPath(c, dt, others); }
      else if (this.L.street && !c.fixed && (!c.g || c.g.m[0] === c) && (c.z - this.focus.z) * (this.ahead ?? -1) < -T.crowdBackM - 4) {
        const a = this.focus.z + (this.ahead ?? -1) * r.range(0.6, 0.9) * (T.crowdSpanM - T.crowdBackM); if (a > this.A[1] && a < this.A[3] && !(c.retry > this.t)) { c.retry = this.t + 2; this.shift(c, a - 3, a + 3, 0); }
      }
      c.next -= dt;
      if (c.next <= 0) this.change(c);
      // where the eyes go
      let look = 0, lookP = 0;
      const at = o => wrap(Math.atan2(o.x - c.x, o.z - c.z) - c.yaw);
      const dp = p ? Math.hypot(p.x - c.x, p.z - c.z) : 99;
      if (ctx.fight && p && dp < 14 && !c.run) {
        const a = at(p); if (Math.abs(a) < 2.2) look = a;
        if (!c.walk && !c.fixed && !SEATED.has(c.pose) && c.role !== 'cower') { c.yaw = dampAngle(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 3, dt); if (!c.alarmed) { c.alarmed = true; c.was = [c.pose, c.clip, c.talk]; c.pose = r.pick(['fret', 'fret', '', 'crossed']); c.clip = null; c.talk = false; } }
      } else {
        if (c.alarmed) { c.alarmed = false; [c.pose, c.clip, c.talk] = c.was; c.next = 0; }
        if (!c.walk && !c.fixed && c.yaw !== c.home) c.yaw = dampAngle(c.yaw, c.home, 2, dt);
        if (c.curious && dp < T.crowdNoticeM && dp > 0.5 && !c.run && c.role !== 'watch' && c.role !== 'play') { const a = at(p); if (Math.abs(a) < 1.5) look = a; }
        else if (c.g && c.g.m.length > 1) { const s = c.g.m[c.g.who]; const o = s === c ? c.g.m[(c.g.who + 1) % c.g.m.length] : s; look = clamp(at(o), -1, 1); }
        else if (c.mate && Math.sin(this.t * 0.7 + c.ph) > 0.3) look = clamp(at(c.mate), -0.9, 0.9);
        else if (c.role === 'watch') lookP = -0.12;
        else if (c.walk) look = Math.sin(this.t * 0.31 + c.ph) * Math.max(0, Math.sin(this.t * 0.23 + c.ph * 2)) * 0.8;
      }
      c.look = look; c.lookP = lookP;
      if (c.mate) c.talk = Math.sin(this.t * 0.5 + (c.lead ? c.lead.ph : c.ph)) * (c.lead ? -1 : 1) > 0.4;
      // bystanders give way when the player walks into them
      if (!c.walk && !c.fixed && p && !SEATED.has(c.pose)) {
        let tx = c.hx, tz = c.hz; const d = Math.hypot(c.hx - p.x, c.hz - p.z);
        if (d < 0.9) { const ux = (c.hx - p.x) / (d || 1), uz = (c.hz - p.z) / (d || 1); tx = p.x + ux * 0.9; tz = p.z + uz * 0.9; if (!free(this.L, tx, tz, 0.3)) { tx = c.x; tz = c.z; } }
        const mx = damp(c.x, tx, 4, dt) - c.x, mz = damp(c.z, tz, 4, dt) - c.z; c.x += mx; c.z += mz;
        c.speed = dt > 0 ? damp(c.speed, Math.min(1.5, Math.hypot(mx, mz) / dt), 8, dt) : 0;
      }
    }
  }
  change(c) {
    const r = this.r; c.next = r.range(4, 10);
    if (c.alarmed) return;
    switch (c.role) {
      case 'watch': {
        c.next = r.range(1.5, 4);
        const hot = this.excite * (0.5 + c.keen);
        if (c.base === 'hold' || c.base === 'drink') { c.talk = hot > 0.5; break; }
        if (r() < hot) { c.pose = ''; c.clip = r.pick(CHEERS); } else { c.clip = null; c.pose = r() < 0.7 ? c.base : r.pick(['crossed', '', 'idle2']); }
        break;
      }
      case 'browse': c.pose = r.pick(this.life.browse); break;
      case 'idle': if (r() < 0.5) c.pose = r.pick(this.life.idle); break;
      case 'play': c.pose = r() < 0.85 ? 'work' : 'fret'; if (c.pose === 'fret') c.next = 2.5; break;
      case 'fan': c.pose = r.pick(['crossed', 'clap', '', 'cheer']); break;
    }
  }
  // Something happened worth a roar.
  roar() { this.excite = 1; for (const c of this.list) if (c.role === 'watch') c.next = this.r() * 0.6; }
}
