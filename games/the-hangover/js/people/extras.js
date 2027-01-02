// Behaviour and baked motion of background crowds. No three.js, so it runs in tests.
import { NT, Frame, Pose, Rig, clamp, mix, wrap, damp, rng, hash, qrot } from './rig.js';
import { Animator } from './anim.js';
import { ACTS } from './acting.js';
import { clipOf } from './clips.js';
import { FEEL } from './tuning.js';

const BRIGHT = ['#c8483a', '#3a78b0', '#e0a83a', '#4a9a6a', '#e07a9a', '#7a5aa8', '#e8e4dc', '#e87a3a', '#40a8b0'];
const MUTED = ['#5a6a7a', '#7a3a34', '#4a5a44', '#8a7a64', '#3a3e4a', '#a8a49a', '#6a5a7a', '#b08a5a', '#c8c4bc', '#2e4a6a'];
const LEGS = ['#2e3440', '#6a604e', '#a89878', '#3a3a3c', '#4a4036', '#c8c0a8'];
const SUITS = ['#23262e', '#3a3e48', '#1e2a44', '#5a5a5e', '#6a5e50', '#2a2a2c', '#7a7a80'];
const TIES = ['#8a1e28', '#2a4a8a', '#c8a040', '#3a6a4a', '#7a4a8a', '#c87a8a', '#8a8a90'];
const SHIRTS = ['#c8d4e4', '#e8e4dc', '#6a4a7a', '#2a2a2e', '#b88a8a'];
const PARTY = ['#8a2a3a', '#2a5a7a', '#3a7a6a', '#c88a9a', '#6a4a8a', '#d8a060', '#2a2c3a', '#e0c8b0', '#7aa0c0'];
const NIGHT = ['#1e1e24', '#8a1a2a', '#2a3a7a', '#b08a40', '#2a6a5a', '#5a2a6a', '#c8c0c8'];

// What each kind of crowd wears, how many stroll, and how high its seats are.
export const KINDS = {
  tourist: { seat: FEEL.crowdSeatM, walk: 0.45, wear: [['m_tour', BRIGHT, LEGS], ['m_polo', BRIGHT, LEGS], ['m_shirt', BRIGHT, LEGS], ['f_tour', BRIGHT], ['f_shorts', BRIGHT], ['f_tee', BRIGHT], ['f_blouse', MUTED, LEGS]] },
  street: { seat: FEEL.crowdSeatM, walk: 0.75, wear: [['m_tee', MUTED.concat(BRIGHT)], ['m_long', MUTED, LEGS], ['m_jack', MUTED], ['m_suit', SUITS, TIES], ['m_tour', BRIGHT, LEGS], ['f_tee', BRIGHT.concat(MUTED)], ['f_knit', MUTED.concat(BRIGHT), LEGS], ['f_dress', NIGHT], ['f_suit', SUITS]] },
  casino: { seat: FEEL.crowdStoolM, walk: 0.3, staff: 'm_deal', wear: [['m_suit', SUITS, TIES], ['m_suit2', SUITS, SHIRTS], ['m_suit3', SUITS, TIES], ['m_long', MUTED, LEGS], ['f_dress', NIGHT], ['f_dress2', NIGHT], ['f_dress3', NIGHT], ['f_blouse', MUTED, LEGS]] },
  wedding: { seat: FEEL.crowdSeatM, walk: 0.1, wear: [['m_suit', SUITS, TIES], ['m_suit3', SUITS, TIES], ['m_suit2', SUITS, SHIRTS.slice(0, 2)], ['f_dress', PARTY], ['f_dress2', PARTY], ['f_dress3', PARTY], ['f_suit', PARTY]] },
};
// Waiters and valets. One crowd wears one livery.
const LIVERY = ['#7a1c22', '#1e2a44', '#2a3a30', '#5a1a2a'];
const ON_DUTY = ['idle', 'idle', 'arms_crossed', 'hands_hips', 'write', 'look_out'];
KINDS.staff = { seat: FEEL.crowdSeatM, walk: 0.5, alone: true, idle: ON_DUTY, wear: [['m_wait'], ['f_wait'], ['m_deal'], ['m_valet', LIVERY], ['f_valet', LIVERY], ['m_valet2', LIVERY]] };
KINDS.waiter = { ...KINDS.staff, wear: [['m_wait'], ['f_wait'], ['m_deal']] };
KINDS.valet = { ...KINDS.staff, wear: [['m_valet', LIVERY], ['f_valet', LIVERY], ['m_valet2', LIVERY]] };
KINDS.school = { ...KINDS.street, walk: 0.5, wear: [['m_tee', BRIGHT], ['m_long', BRIGHT.concat(MUTED), LEGS], ['f_tee', BRIGHT], ['f_knit', BRIGHT, LEGS]] };

// ------------------------------------------------------------------ baked motion
// Loop lengths that close cleanly for authored clips.
const LOOPS = { crowd_clap: 5, crowd_cheer: 4, deal: 6.4, sit_eat: 3, sit_cheer: 2.5, sit_piano: 4, air_drum: 2, panic: 2.5, dance_slow: 3, count_cash: 2, rock_baby: 2 };
const GAITS = { walk: ['walk', 'walk2', 'walkCool'], jog: ['jog', 'jog', 'jog'], run: ['run', 'run', 'run'] };
const SWAP = { cheer: 'crowd_cheer', clap: 'crowd_clap' };
const VARIED = new Set(['crowd_cheer', 'idle', 'talk', 'sit', 'listen', 'walk', 'dance', 'sit_table']);
export const CB = NT; // bones a crowd figure uses

export function clipName(c) { return ACTS[c] ? c : c === 'stand' || !c ? 'idle' : /^sit/.test(c) ? 'sit' : 'idle'; }

// Samples a clip on one frame into skinning matrices: 12 floats a bone, rows of a 3x4 matrix.
export function bake(lib, F, fem, name, seat, variant = 0) {
  const d = ACTS[name] || ACTS.idle, info = clipOf(name) || { sec: 2, loop: true };
  const an = new Animator(lib, F, { who: fem ? 'woman' : 'man', fem, seed: 11 + variant * 7 });
  an.detail = 0; an.near = false; an.pick = variant; an.idle = an.choose(an.m.idle); an.chestAt = [0, 1, 0.3];
  const a = { pos: [0, 0, 0], heading: 0, speed: 0, pose: name, gait: '', act: null, hands: {}, marks: {}, reach: {}, data: {}, seat: d.kind === 'sit' ? seat : d.kind === 'lie' ? 0 : null, fixed: true, line: null };
  const fps = FEEL.crowdFps; let sec, speed = 0, exact = false;
  const src = () => { let s = d.src || an.idle; if (typeof s === 'function') s = s(an); return lib.get(an.choose(s), fem) || lib.get('idle'); };
  if (d.gait) {
    const c = lib.get(d.src || GAITS[name]?.[variant % 3] || 'walk', fem) || lib.get('walk'); speed = c.sp * F.hip; sec = c.d; exact = true;
    a.fixed = false; a.speed = speed; a.pose = 'idle'; a.gait = name; an.gaits = [{ c, at: 0 }];
    an.update(0, a, {}); an.phase = 0;
  } else if (!info.loop) {
    a.pose = 'idle'; a.act = { clip: name, t: 0, sec: info.sec, rate: 1, hold: !!info.hold, loop: false, upper: false, n: 1 };
    sec = info.hold ? info.sec : info.sec + 0.8;
  } else if (LOOPS[name]) sec = LOOPS[name];
  else { const c = src(); sec = Math.min(c.d / (d.rate || 1), FEEL.crowdLoopSec); exact = !d.fn && Math.abs(sec - c.d / (d.rate || 1)) < 1e-3; }
  const n = Math.max(2, Math.round(sec * fps)), dt = sec / n, fade = exact || info.hold ? 0 : Math.min(Math.round(0.6 * fps), n >> 2);
  const poses = [];
  const step = i => {
    // the animator caps each step, so walk there in smaller ones
    const k = Math.ceil(dt / 0.05);
    for (let j = 0; j < k; j++) { if (a.act) { a.act.t = Math.min(a.act.sec, a.act.t + dt / k); if (a.act.t >= a.act.sec) { if (a.act.hold) a.act.done = true; else a.act = null; } } an.update(i === 0 && j === 0 ? 0 : dt / k, a, {}); }
  };
  an.update(0, a, {});
  for (let i = 0; i < n + fade; i++) { if (i) step(i); poses.push(an.rig.get(new Pose())); }
  // fold the overrun back over the start so that the loop closes
  for (let i = 0; i < fade; i++) { const p = new Pose().copy(poses[n + i]); p.blend(poses[i], i / fade); poses[i] = p; }
  const out = new Float32Array(n * CB * 12), rig = new Rig(F);
  for (let i = 0; i < n; i++) { rig.set(poses[i]); matrices(rig, out, i * CB * 12); }
  return { name, n, sec, fps: n / sec, speed, m: out, hold: !!info.hold, kind: d.kind || 'stand' };
}

const _r = new Float32Array(9);
function matrices(rig, out, o) {
  const J = rig.F.J;
  for (let b = 0; b < CB; b++, o += 12) {
    qrot(_r, 0, rig.wq, b * 4, 1, 0, 0); qrot(_r, 3, rig.wq, b * 4, 0, 1, 0); qrot(_r, 6, rig.wq, b * 4, 0, 0, 1);
    const x = J[b * 3], y = J[b * 3 + 1], z = J[b * 3 + 2];
    for (let r = 0; r < 3; r++) {
      const m0 = _r[r], m1 = _r[3 + r], m2 = _r[6 + r];
      out[o + r * 4] = m0; out[o + r * 4 + 1] = m1; out[o + r * 4 + 2] = m2; out[o + r * 4 + 3] = rig.wp[b * 3 + r] - (m0 * x + m1 * y + m2 * z);
    }
  }
}

// Writes the pose of clip c at time t into out, blended over what is there by w.
export function samplePose(c, t, out, o, w = 1) {
  const S = CB * 12, f = c.hold ? Math.min(t * c.fps, c.n - 1) : (((t * c.fps) % c.n) + c.n) % c.n;
  const i = Math.floor(f), j = i + 1 < c.n ? i + 1 : c.hold ? i : 0, u = f - i, A = i * S, Bf = j * S, m = c.m;
  if (w >= 1) for (let k = 0; k < S; k++) out[o + k] = m[A + k] + (m[Bf + k] - m[A + k]) * u;
  else for (let k = 0; k < S; k++) out[o + k] += (m[A + k] + (m[Bf + k] - m[A + k]) * u - out[o + k]) * w;
}

export class Bakery {
  constructor(lib, frames) {
    this.lib = lib; this.cache = new Map(); this.F = {};
    for (const k in frames) this.F[k] = new Frame(frames[k].J, frames[k].h, {});
  }
  get(fr, name, seat, variant = 0) {
    name = clipName(name); name = SWAP[name] || name; const v = VARIED.has(name) ? variant % 3 : 0, s = ACTS[name].kind === 'sit' ? seat : 0, key = `${fr}|${name}|${s}|${v}`;
    let c = this.cache.get(key);
    if (!c) this.cache.set(key, (c = bake(this.lib, this.F[fr], fr === 'f', name, s, v)));
    return c;
  }
}

// ------------------------------------------------------------------ behaviour
const pick = (r, a) => a[Math.floor(r() * a.length)];

export class Throng {
  // o: { kind, dress, area: [x0, z0, x1, z1], y, seed, seat, walk }
  constructor(n, o = {}) {
    this.n = Math.max(0, Math.floor(n) || 0); this.kind = KINDS[o.dress] ? o.dress : KINDS[o.kind] ? o.kind : 'street'; this.K = KINDS[this.kind];
    const r = (this.r = rng(hash('crowd' + (o.seed ?? 1) + this.kind)));
    const A = o.area || [-10, -10, 10, 10];
    this.area = [Math.min(A[0], A[2]), Math.min(A[1], A[3]), Math.max(A[0], A[2]), Math.max(A[1], A[3])];
    this.y = o.y || 0; this.seat = o.seat ?? this.K.seat; this.walk = o.walk ?? this.K.walk; this.world = null; this.t = 0; this.settled = false;
    const [x0, z0, x1, z1] = this.area, w = x1 - x0, d = z1 - z0;
    this.along = w >= d ? 0 : 2; this.len = Math.max(w, d); this.wide = Math.min(w, d);
    this.long = this.len > FEEL.crowdWrapM * 2.5;
    const order = this.K.wear.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.list = []; const livery = this.K.alone ? r() : 0;
    for (let i = 0; i < this.n; i++) {
      const [fig, c1, c2] = this.K.wear[order[i % order.length]];
      this.list.push({ i, fig, fr: fig[0], t1: !c1 ? '#808080' : this.K.alone ? c1[Math.floor(livery * c1.length)] : pick(r, c1), t2: c2 ? pick(r, c2) : '#808080', pos: [mix(x0, x1, r()), this.y, mix(z0, z1, r())], heading: r() * 6.283,
        clip: 'idle', pinned: false, scale: 0.95 + r() * 0.09, v: Math.floor(r() * 3), t: r() * 20, rate: 0.9 + r() * 0.2, mode: 'stand', goal: null, wait: 0, speed: 0, pace: 0.85 + r() * 0.25, prev: null, prevT: 0, fade: 1, lead: null });
    }
    this.scatter();
  }

  free(x, z, pad = 0.35) { return !this.world || !this.world.blocked(x, this.y, z, pad); }
  spot(pad = 0.4) {
    const [x0, z0, x1, z1] = this.area, r = this.r; let x = 0, z = 0;
    for (let k = 0; k < 12; k++) { x = mix(x0, x1, r()); z = mix(z0, z1, r()); if (this.free(x, z, pad)) break; }
    return [x, this.y, z];
  }
  // Spread people out: some strolling, some chatting in small groups.
  scatter() {
    const r = this.r, L = this.list.filter(e => !e.pinned), narrow = this.wide < 2.5, lane = this.len > this.wide * 3;
    for (let i = 0; i < L.length;) {
      const walker = r() < (this.long ? 0.9 : this.walk);
      const size = this.K.alone ? 1 : Math.min(L.length - i, walker ? (r() < 0.3 && !narrow ? 2 : 1) : narrow ? 1 + (r() < 0.4) : r() < 0.15 ? 1 : 2 + (r() < 0.35));
      let c = this.spot(walker ? 0.4 : 0.9);
      if (this.long) c[this.along] = (r() * 2 - 1) * FEEL.crowdWrapM + (this.centre || 0);
      const g = L.slice(i, i + size); i += size;
      if (walker) {
        const dir = r() < 0.5 ? 1 : -1, pace = 0.85 + r() * 0.25;
        g.forEach((e, k) => {
          e.mode = 'walk'; e.clip = 'walk'; e.pace = pace; e.dir = dir; e.lead = k ? g[0] : null; e.pos = [...c];
          e.lane = c[2 - this.along]; e.heading = lane ? (this.along === 0 ? dir * Math.PI / 2 : dir > 0 ? 0 : Math.PI) : r() * 6.283;
          if (k) { e.pos[0] += Math.cos(g[0].heading) * 0.7; e.pos[2] -= Math.sin(g[0].heading) * 0.7; e.heading = g[0].heading; }
          else this.choose(e);
        });
      } else {
        const a0 = r() * 6.283, rad = size > 2 ? 0.65 : 0.5;
        g.forEach((e, k) => {
          e.mode = 'stand'; e.lead = null; e.goal = null;
          if (size === 1) { e.pos = [...c]; e.heading = r() * 6.283; e.clip = pick(r, this.K.idle || ['idle', 'idle', 'phone', 'arms_crossed', 'look_out']); return; }
          const a = a0 + (k / size) * 6.283;
          if (narrow) { e.pos = [...c]; e.pos[this.along] += (k - 0.5) * 1.0; e.heading = Math.atan2(c[0] - e.pos[0], c[2] - e.pos[2]); }
          else { e.pos = [c[0] + Math.sin(a) * rad, this.y, c[2] + Math.cos(a) * rad]; e.heading = a + Math.PI; }
          e.clip = k === 0 ? 'talk' : pick(r, ['listen', 'idle', 'talk', 'arms_crossed']);
        });
      }
    }
  }
  choose(e) {
    const [x0, z0, x1, z1] = this.area, r = this.r, lane = this.len > this.wide * 3;
    for (let k = 0; k < 8; k++) {
      let g;
      if (lane) {
        g = [...e.pos]; const lo = this.along === 0 ? x0 : z0, hi = this.along === 0 ? x1 : z1;
        if (this.long) g[this.along] = e.pos[this.along] + e.dir * 1000;
        else { if (Math.abs(e.pos[this.along] - (e.dir > 0 ? hi : lo)) < 2) e.dir = -e.dir; g[this.along] = e.dir > 0 ? hi - r() * this.len * 0.3 : lo + r() * this.len * 0.3; }
        const side = 2 - this.along, s0 = side === 0 ? x0 : z0, s1 = side === 0 ? x1 : z1; g[side] = clamp(e.lane + (r() - 0.5) * 1.5, s0, s1);
      } else { g = this.spot(); if (Math.hypot(g[0] - e.pos[0], g[2] - e.pos[2]) < 3 && k < 6) continue; }
      if (!this.world || this.world.clearWalk(e.pos, g, 0.3)) { e.goal = g; return; }
    }
    e.goal = null; e.wait = 2 + r() * 3;
  }
  // Collision is used only where the crowd stands inside the walkable part of a place.
  settle(world, ox = 0, oz = 0) {
    this.settled = true;
    if (!world?.blocked || this.long) return;
    const [x0, z0, x1, z1] = this.area, b = world.bounds;
    if (ox || oz || x0 < b[0] || z0 < b[2] || x1 > b[3] || z1 > b[5]) return;
    this.world = world;
    let ok = 0; for (let i = 0; i < 16; i++) if (this.free(mix(x0, x1, (i % 4 + 0.5) / 4), mix(z0, z1, ((i >> 2) + 0.5) / 4))) ok++;
    if (ok < 5) { this.world = null; return; }
    if (this.list.some(e => !e.pinned)) this.scatter();
  }

  play(e, clip) {
    clip = clipName(clip); if (clip === e.clip) return;
    e.prev = e.clip; e.prevT = e.t; e.fade = 0; e.clip = clip;
    if (clipOf(clip) && !clipOf(clip).loop) e.t = 0;
  }
  // Pins extra i in place.
  set(i, pos, heading, clip) {
    const e = this.list[i]; if (!e) return false;
    const first = !e.pinned;
    if (pos) { const p = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z]; e.pos[0] = p[0]; e.pos[1] = p[1] ?? this.y; e.pos[2] = p[2]; }
    if (heading != null && Number.isFinite(heading)) e.heading = heading;
    e.pinned = true; e.mode = 'stand'; e.goal = null; e.lead = null; e.speed = 0;
    const c = clipName(clip || (first ? 'idle' : e.clip));
    let changed = false;
    if (this.K.staff && c === 'deal' && e.fig !== this.K.staff) { e.fig = this.K.staff; e.fr = e.fig[0]; changed = true; }
    if (first) { e.clip = c; e.prev = null; e.fade = 1; if (clipOf(c) && !clipOf(c).loop) e.t = 0; } else this.play(e, c);
    // whoever walked beside this one carries on alone
    for (const o of this.list) if (o.lead === e) { o.lead = null; o.lane = o.pos[2 - this.along]; this.choose(o); }
    return changed;
  }

  // speedOf(e) gives the natural walking speed of e's clip. focus: where the viewer is along a long street. avoid: [x, y, z] of someone to step around.
  update(dt, speedOf, focus, avoid) {
    dt = Math.min(dt, 0.1); this.t += dt;
    if (this.long && focus != null) {
      const W = FEEL.crowdWrapM; this.centre = focus;
      for (const e of this.list) {
        if (e.pinned || e.lead) continue;
        const d = e.pos[this.along] - focus;
        if (Math.abs(d) > W) { const s = -Math.sign(d) * 2 * W * Math.max(1, Math.round(Math.abs(d) / (2 * W))); e.pos[this.along] += s; if (e.goal) e.goal[this.along] += s; for (const o of this.list) if (o.lead === e) o.pos[this.along] += s; }
      }
    }
    for (const e of this.list) {
      if (e.fade < 1) { e.fade = Math.min(1, e.fade + dt / FEEL.crowdBlendSec); e.prevT += dt * e.rate; if (e.fade >= 1) e.prev = null; }
      if (e.mode !== 'walk') { e.t += dt * e.rate; continue; }
      const nat = speedOf(e) * e.scale, sp = nat * e.pace;
      if (e.lead) {
        const L = e.lead, gx = L.pos[0] + Math.cos(L.heading) * 0.7, gz = L.pos[2] - Math.sin(L.heading) * 0.7;
        const dx = gx - e.pos[0], dz = gz - e.pos[2], d = Math.hypot(dx, dz), mv = Math.min(d, (L.speed + d * 2) * dt);
        if (d > 1e-4) { e.pos[0] += (dx / d) * mv; e.pos[2] += (dz / d) * mv; }
        e.speed = damp(e.speed, dt > 0 ? mv / dt : 0, 6, dt); e.heading += wrap(L.heading - e.heading) * Math.min(1, dt * 5);
      } else {
        if (!e.goal) { e.speed = damp(e.speed, 0, 6, dt); if ((e.wait -= dt) <= 0) this.choose(e); }
        else {
          let dx = e.goal[0] - e.pos[0], dz = e.goal[2] - e.pos[2]; const d = Math.hypot(dx, dz);
          if (d < 0.3) { e.goal = null; e.wait = this.len > this.wide * 3 ? r01(this.r, 0.5, 2) : r01(this.r, 1, 6); }
          else {
            dx /= d; dz /= d; let slow = 1;
            if (avoid) {
              const ax = avoid[0] - e.pos[0], az = avoid[2] - e.pos[2], ad = Math.hypot(ax, az);
              if (ad < 2.2 && ad > 0.01 && (ax * dx + az * dz) / ad > 0.3) { const s = ax * dz - az * dx > 0 ? -1 : 1, k = (2.2 - ad) / 2.2; const px = dz * s, pz = -dx * s; dx = mix(dx, px, k); dz = mix(dz, pz, k); if (ad < 1) slow = 0.3; }
            }
            const turn = wrap(Math.atan2(dx, dz) - e.heading);
            e.heading += clamp(turn, -FEEL.crowdTurnRadPerSec * dt, FEEL.crowdTurnRadPerSec * dt);
            e.speed = damp(e.speed, sp * slow * clamp(1.2 - Math.abs(turn), 0.15, 1), 4, dt);
            e.pos[0] += Math.sin(e.heading) * e.speed * dt; e.pos[2] += Math.cos(e.heading) * e.speed * dt;
          }
        }
      }
      const moving = e.speed > 0.25 || (e.clip === 'walk' && e.speed > 0.12);
      this.play(e, moving ? 'walk' : 'idle');
      e.t += e.clip === 'walk' ? (dt * e.speed) / nat : dt * e.rate;
    }
  }
}
const r01 = (r, a, b) => a + (b - a) * r();
