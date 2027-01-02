// Turns figure.intent (mood, energy, speaking, beats, gestures) into body language.
import { TUNE as T } from './tuning.js';
import { clamp, damp, smooth, sstep, wobble, noise } from './math.js';
import { Pose, MASKS } from './skeleton.js';
import { layer } from './blend.js';
import { MOODS } from './style.js';

// gesture -> clip names to try, then a procedural fallback
const GESTURES = {
  nod: { clips: ['nod'], proc: 'nod', head: true }, shake: { clips: ['shake'], proc: 'shake', head: true },
  shrug: { clips: ['shrug'], proc: 'shrug' }, laugh: { clips: ['laugh'], proc: 'laugh' }, cry: { clips: ['cry'], proc: 'cry' },
  think: { clips: ['think'], proc: 'think' }, point: { clips: ['point'], proc: 'point' }, present: { clips: ['present_r', 'present_l'], proc: 'open' },
  wave: { clips: ['wave'] }, beckon: { clips: ['beckon'], proc: 'open' }, explain: { proc: 'explain' }, dismiss: { clips: ['dismiss'], proc: 'dismiss' },
  plead: { clips: ['plead'], proc: 'plead' }, stop: { clips: ['stop_hand'], proc: 'stop' }, sigh: { clips: ['sigh'], proc: 'sigh' },
  startle: { proc: 'startle' }, recoil: { proc: 'recoil' }, lean_in: { proc: 'lean_in' }, lean_back: { proc: 'lean_back' }, open: { proc: 'open' },
  count: { clips: ['count'], proc: 'explain' }, fist: { proc: 'fist' }, hand_chest: { clips: ['hand_chest'], proc: 'open' }, facepalm: { clips: ['facepalm'], proc: 'cry' },
  bow: { clips: ['bow'], proc: 'bow' }, salute: { clips: ['salute'] }, clap: { clips: ['clap'] }, cheer: { clips: ['cheer'], proc: 'open' },
};
const DUR = { nod: 1.0, shake: 1.1, shrug: 1.3, laugh: 2.0, cry: 3, think: 2.5, point: 1.6, open: 1.5, explain: 1.6, dismiss: 1.0, plead: 1.8, stop: 1.3, sigh: 2.2, startle: 0.9, recoil: 1.2, lean_in: 2.5, lean_back: 2.5, fist: 1.2, bow: 2.0 };

const num = v => (v === true ? 1 : +v || 0);

export class Performer {
  constructor(a) {
    this.a = a; this.mood = new Float32Array(6); this.tmp = new Pose(); this.tmp2 = new Pose();
    this.mask = new Float32Array(MASKS.talk.length); this.sp = new Float64Array(8);
    this.side = a.rand() < 0.5 ? 1 : -1;
    this.reset();
  }
  reset() {
    this.cur = null; this.old = null; this.w = 0; this.x = 1; this.kind = ''; this.moodName = 'neutral'; this.energy = this.a.style.energy;
    this.quiet = 9; this.swapAt = 0; this.beatId = undefined; this.beatPrev = 0; this.gKey = null; this.procs = []; this.idle = null; this.idleFor = 0;
    this.nodAt = 2 + this.a.rand() * T.listenNodEverySec; this.listenW = 0; this.busy = false; this.recent = []; this.sp.fill(0); this.mood.fill(0); this.glance = null;
  }

  pick(kind, mood) {
    const a = this.a, M = MOODS[mood] || MOODS.neutral, seated = a.state.posture === 'sit';
    let names = [];
    if (seated) names = kind === 'talk' ? ['sit_talk'] : ['sit_listen'];
    const pool = [];
    for (const n of [...names, ...(kind === 'talk' ? M.talk : M.listen)]) {
      const vs = a.lib.variants(n, a.sex);
      for (const c of vs) if (!pool.includes(c) && (c.m.cat === 'talk' || !c.m.cat)) pool.push(c);
      if (pool.length >= 2) break;
    }
    if (!pool.length) { const r = a.find(kind); if (r && (r.clip.m.cat === 'talk' || r.clip.name.startsWith(kind))) pool.push(r.clip); }
    if (!pool.length) return null;
    // prefer takes near the wanted energy that were not just used
    let best = null, bs = -1e9;
    for (const c of pool) {
      const s = -Math.abs((c.m.energy ?? 0.4) * 1.6 - this.energy) + a.rand() * 0.8 - (this.recent.includes(c) ? 1 : 0) + (pool.indexOf(c) === 0 ? 0.3 : 0);
      if (s > bs) { bs = s; best = c; }
    }
    this.recent.push(best); if (this.recent.length > 2) this.recent.shift();
    const cues = best.m.cues;
    return { clip: best, t: cues?.length ? cues[Math.floor(a.rand() * cues.length)] : a.rand() * best.dur, mirror: !seated && a.rand() < 0.35 && !best.m.props, rate: 0.92 + a.rand() * 0.16 };
  }
  swap(kind) {
    const n = this.pick(kind, this.moodName);
    if (!n) return false;
    if (this.cur && this.w > 0.05) { this.old = this.cur; this.x = 0; } else { this.old = null; this.x = 1; }
    this.cur = n; this.kind = kind; this.kindMood = this.moodName;
    this.swapAt = T.talkSwapSec + this.a.rand() * T.talkSwapJitterSec;
    return true;
  }

  update(dt, P) {
    const a = this.a, I = a.figure.intent || {};
    if (!T.perform) { this.mood.fill(0); return; }
    let mood = I.mood || 'neutral', mk = I.moodK ?? I.intensity ?? 0.7;
    if (typeof mood === 'object') { mk = mood.k ?? mood.intensity ?? mk; mood = mood.name || mood.mood || 'neutral'; }
    const M = MOODS[mood] || MOODS.neutral;
    this.moodName = MOODS[mood] ? mood : 'neutral';
    const speaking = num(I.speaking) > 0.3 && !I.silent, listening = !speaking && num(I.listening) > 0.3;
    const e = I.energy != null ? +I.energy : clamp(M.e * 0.6 + a.style.energy * 0.4, 0, 1);
    this.energy = damp(this.energy, e, 3, dt);
    const cat = a.cur?.m.cat, blocked = cat === 'fight' || cat === 'react' || cat === 'move' || (a.full && cat !== 'talk' && cat !== 'idle') || a.state.posture === 'lie' || a.state.posture === 'prone' || a.state.posture === 'air';
    const mw = blocked ? 0 : clamp(mk, 0, 1);
    this.energy = a.fresh ? e : this.energy;
    for (let i = 0; i < 6; i++) { const g = M.p[i] * mw * (i === 2 && I.headDriven ? 0.5 : 1) * (i === 5 ? this.side : 1); this.mood[i] = a.fresh ? g : damp(this.mood[i], g, T.moodK, dt); }

    // mood idle, adopted only after the mood has held for a while
    if (M.idle !== 'idle' && mk > 0.55 && a.o.moodIdle !== false) {
      this.idleFor += dt;
      if (this.idleFor > 2.5 && this.idleName !== M.idle) { this.idleName = M.idle; const c = a.lib.exact(M.idle, a.sex); this.idle = c ? { clip: c, mirror: false } : null; }
    } else { this.idleFor = 0; if (this.idle && (mk < 0.4 || M.idle === 'idle')) { this.idle = null; this.idleName = null; } }

    // talking and listening
    this.quiet = speaking ? 0 : this.quiet + dt;
    const talking = this.quiet < T.talkHoldSec;
    const explicit = a.base && a.base.clip.m.cat === 'talk';
    let want = blocked || explicit ? '' : talking ? 'talk' : listening ? 'listen' : '';
    if (want && a.base && !/^(idle|sit|stand)/.test(a.base.clip.name) && a.base.clip.m.cat !== 'idle' && a.base.clip.m.cat !== 'seat') want = '';
    if (want) {
      this.swapAt -= dt;
      if (want !== this.kind || !this.cur || this.swapAt <= 0 || (this.kindMood !== this.moodName && this.swapAt < T.talkSwapSec - 1.5)) { if (!this.swap(want)) want = ''; }
    }
    const goal = want === 'talk' ? T.talkWeight * (0.75 + 0.45 * this.energy) * (I.delivery === 'whisper' ? 0.5 : 1) : want === 'listen' ? 0.7 : 0;
    const r = dt / (goal > this.w ? T.talkInSec : T.talkOutSec);
    this.w = a.fresh ? Math.min(1, goal) : this.w + clamp(Math.min(1, goal) - this.w, -r, r);
    this.listenW = a.fresh ? +(listening && !blocked) : damp(this.listenW, listening && !blocked ? 1 : 0, 3, dt);
    this.busy = !!want || this.procs.length > 0;
    if (this.cur && this.w > 0.001) {
      const rate = 0.85 + 0.3 * this.energy;
      this.cur.t += dt * this.cur.rate * rate;
      a.sample(this.cur.clip, this.cur.t, this.tmp, this.cur.mirror, true);
      if (this.old) {
        this.x = Math.min(1, this.x + dt / 0.7); this.old.t += dt * this.old.rate * rate;
        a.sample(this.old.clip, this.old.t, this.tmp2, this.old.mirror, true);
        this.tmp2.blend(this.tmp, smooth(this.x)); this.tmp.copy(this.tmp2);
        if (this.x >= 1) this.old = null;
      }
      const mk2 = this.mask; mk2.set(MASKS.talk);
      // standing freely, let some of the take's weight shift through
      const free = !a.moving && !a.base && a.moveW === 0 ? 1 : 0;
      mk2[1] = 0.3 + 0.4 * free; mk2[2] = 0.6 + 0.3 * free; mk2[3] = 0.8 + 0.2 * free;
      if (I.headDriven) { mk2[4] *= 0.6; mk2[5] *= 0.6; }
      if (a.held[0]) for (let b = 6; b < 10; b++) mk2[b] = 0;
      if (a.held[1]) for (let b = 10; b < 14; b++) mk2[b] = 0;
      if (a.moving) for (let b = 1; b < 14; b++) mk2[b] *= 0.6;
      if (a.state.posture === 'sit' && this.cur.clip.m.posture !== 'sit') { mk2[1] *= 0.5; mk2[2] *= 0.7; }
      layer(P, this.tmp, smooth(this.w), mk2, 0);
    } else if (!want) { this.cur = null; this.kind = ''; }

    // beats
    const beat = num(I.beat);
    let hit = 0;
    if (I.beatId !== undefined) { if (this.beatId !== undefined && I.beatId !== this.beatId) hit = Math.max(0.4, beat); this.beatId = I.beatId; }
    else if (beat > 0.3 && this.beatPrev <= 0.3) hit = beat;
    this.beatPrev = beat;
    if (hit && !blocked) { const s = hit * (0.5 + this.energy); this.sp[1] += s * 14; this.sp[3] += s * 14 * (0.6 + a.rand() * 0.8); this.beatSide = a.rand() < 0.7 ? 1 : 0; }
    wobble(this.sp, 0, 0, 14, 0.6, dt); wobble(this.sp, 2, 0, 11, 0.55, dt);

    // listener nods
    if (listening && !blocked && !I.headDriven) {
      this.nodAt -= dt;
      if (this.nodAt <= 0) { this.nodAt = T.listenNodEverySec * (0.6 + a.rand() * 0.9); if (!/angry|disgust|cold/.test(this.moodName)) this.proc('nod', 0.5 + a.rand() * 0.4); }
    }

    // gestures
    const g = I.gesture;
    const key = !g ? null : typeof g === 'string' ? g : (g.id ?? g.name);
    if (key !== this.gKey) { this.gKey = key; if (g && !blocked) this.gesture(typeof g === 'string' ? { name: g } : g); }
    for (let i = this.procs.length - 1; i >= 0; i--) { const p = this.procs[i]; p.t += dt; if (p.t >= p.dur) this.procs.splice(i, 1); }
    this.headDriven = !!I.headDriven;
  }

  gesture(g) {
    const a = this.a, G = GESTURES[g.name], k = g.k ?? 1;
    if (G?.head && a.figure.intent?.headDriven) return;
    if (g.name === 'point' && (g.target || a.lookT || a.figure.look)) { a.reach(g.side || 'auto', g.target || a.lookT || a.figure.look, { point: true, touch: true, hold: 0.9 }); return; }
    if (g.name === 'explain') { if (this.kind === 'talk') this.swap('talk'); this.proc('explain', k, g.side); return; }
    const names = G ? G.clips || [] : [g.name];
    for (const n of names) {
      const c = a.lib.exact(n, a.sex) || (!G && a.clip(n));
      if (!c) continue;
      if (a.acts.some(x => x.active && !x.out && x.priority > 0)) return;
      const vs = a.lib.variants(n, a.sex), pick = vs.length ? vs[Math.floor(a.rand() * vs.length)] : c;
      const seated = a.state.posture !== 'stand' && !pick.m.posture;
      const mask = pick.m.mask || (G?.head ? 'head' : seated ? 'sideR' : 'upper');
      const until = pick.dur > 4.5 ? 4 : undefined;
      a.act(pick.name, { mask, weight: clamp(0.4 + 0.6 * k, 0, 1), fade: 0.3, fadeOut: 0.45, mirror: g.side === 'L', until, slot: 'gesture', additive: !!G?.head && !!pick.m.tags?.includes('additive') });
      return;
    }
    if (G?.proc) this.proc(G.proc, k, g.side);
  }
  proc(name, k = 1, side) {
    if (name === 'startle' || name === 'recoil') { const y = this.a.yaw; this.a.flinch([-Math.sin(y), 0, -Math.cos(y)], (name === 'startle' ? 0.5 : 0.35) * k); }
    this.procs.push({ name, k, t: 0, dur: DUR[name] || 1.5, s: side === 'L' ? 0 : side === 'R' ? 1 : this.a.rand() < 0.65 ? 1 : 0 });
  }

  // Additive offsets in parent space.
  additive(P, pre) {
    const b = this.sp[0], h = this.sp[2];
    if (Math.abs(b) > 1e-3) {
      if (!this.headDriven) { pre(P, 4, b * T.beatRad * 0.4, 0, 0); pre(P, 5, b * T.beatRad * 0.6, 0, 0); }
      pre(P, 3, b * T.beatRad * 0.25, 0, 0);
    }
    if (Math.abs(h) > 1e-3 && this.w > 0.2) {
      const s = this.beatSide ? -1 : 1, fa = this.beatSide ? 12 : 8;
      if (!this.a.held[this.beatSide]) pre(P, fa, 0, s * h * T.beatHandRad, 0);
    }
    if (this.listenW > 0.01) pre(P, 2, 0.03 * this.listenW, 0, 0);
    for (const p of this.procs) {
      const u = p.t / p.dur, e = sstep(0, 0.25, u) * (1 - sstep(0.65, 1, u)) * p.k, t = p.t;
      const arms = (up, fwd, out, both = true) => {
        for (let s = 0; s < 2; s++) {
          if ((!both && s !== p.s) || this.a.held[s]) continue;
          const g = s ? -1 : 1, ua = s ? 11 : 7;
          pre(P, ua, -fwd, 0, g * out); pre(P, ua + 1, 0, -g * up, 0);
        }
      };
      const shrug = v => { pre(P, 6, 0, 0, v); pre(P, 10, 0, 0, -v); pre(P, 7, 0, 0, -v); pre(P, 11, 0, 0, v); };
      switch (p.name) {
        case 'nod': { const v = Math.sin(t * 11) * T.listenNodRad * e * 1.4 + 0.04 * e; pre(P, 4, v * 0.4, 0, 0); pre(P, 5, v * 0.6, 0, 0); break; }
        case 'shake': { const v = Math.sin(t * 13) * 0.22 * e; pre(P, 4, 0, v * 0.4, 0); pre(P, 5, 0, v * 0.6, 0); break; }
        case 'shrug': shrug(0.16 * e); pre(P, 5, 0, 0, 0.1 * e); arms(0.7 * e, 0.1 * e, 0.15 * e); break;
        case 'laugh': { const v = Math.sin(t * 26) * e; pre(P, 2, -0.06 * e + v * 0.015, 0, 0); pre(P, 5, -0.12 * e + v * 0.03, 0, 0); shrug(0.04 * e + v * 0.03); break; }
        case 'cry': { const v = Math.sin(t * 18) * 0.02 * e; pre(P, 2, 0.12 * e, 0, 0); pre(P, 5, 0.25 * e, 0, 0); shrug(0.08 * e + v); break; }
        case 'think': pre(P, 5, 0.05 * e, 0.1 * e * this.side, 0.12 * e * this.side); break;
        case 'sigh': { const v = Math.sin(Math.PI * Math.min(1, u * 1.6)); shrug(0.1 * v * p.k - 0.05 * sstep(0.5, 0.7, u) * e); pre(P, 3, -0.05 * v + 0.06 * sstep(0.4, 0.7, u) * e, 0, 0); pre(P, 5, 0.12 * sstep(0.4, 0.7, u) * e, 0, 0); break; }
        case 'startle': shrug(0.14 * e); pre(P, 2, -0.08 * e, 0, 0); arms(0.5 * e, 0.2 * e, 0.1 * e); break;
        case 'recoil': pre(P, 2, -0.1 * e, 0, 0); pre(P, 5, -0.08 * e, 0, 0); break;
        case 'lean_in': pre(P, 1, 0.07 * e, 0, 0); pre(P, 2, 0.06 * e, 0, 0); pre(P, 5, -0.08 * e, 0, 0); break;
        case 'lean_back': pre(P, 1, -0.05 * e, 0, 0); pre(P, 2, -0.05 * e, 0, 0); pre(P, 5, 0.06 * e, 0, 0); break;
        case 'bow': pre(P, 1, 0.3 * e, 0, 0); pre(P, 2, 0.2 * e, 0, 0); pre(P, 5, 0.15 * e, 0, 0); break;
        case 'open': arms(0.9 * e, 0.25 * e, 0.2 * e); break;
        case 'plead': arms(1.0 * e, 0.45 * e, 0.05 * e); pre(P, 2, 0.08 * e, 0, 0); shrug(0.06 * e); break;
        case 'explain': arms((0.8 + 0.15 * noise(t * 4, 1)) * e, 0.3 * e, 0.08 * e, false); break;
        case 'point': arms(0.3 * e, 1.1 * e, 0.2 * e, false); break;
        case 'dismiss': arms(0.8 * e, 0.3 * e * (1 - u), 0.4 * e * u, false); pre(P, 5, 0, 0.15 * e, 0); break;
        case 'stop': arms(0.7 * e, 0.8 * e, 0.05 * e, false); pre(P, 2, -0.05 * e, 0, 0); break;
        case 'fist': arms(1.2 * e, 0.4 * e, 0.1 * e, false); break;
      }
    }
  }
}
