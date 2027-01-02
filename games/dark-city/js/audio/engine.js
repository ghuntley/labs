// The mixing graph. Every action happens at `this.now`, so the same code drives live
// playback and the offline render used for trailers.
import { clamp, lerp, rng } from '../core/util.js';
import { T } from './tuning.js';
import { BANK } from './bank.js';
import { SPACES, spaceFor } from './spaces.js';
import { LOOPS, SCENES, soundDef, own, resolve, inContext, yields } from './defs.js';

const POWERS = ['power', 'level', 'intensity', 'strength', 'k', 'amount', 'charge', 'strain', 'speed'];

const dbg = d => 10 ** (d / 20);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'boolean' ? +v : d);

export function vec(v) {
  if (!v) return null;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return v.length >= 3 && Number.isFinite(v[0] + v[1] + v[2]) ? [v[0], v[1], v[2]] : null;
  if (typeof v === 'object') {
    if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) return [v.x, v.y, v.z];
    if (v.isObject3D && v.matrixWorld) { const e = v.matrixWorld.elements; return [e[12], e[13], e[14]]; }
    if (v.position) return vec(v.position);
  }
  return null;
}

// An AudioParam whose automation we can query and redirect at any time, live or offline.
class Auto {
  constructor(param, v) { this.p = param; this.a = this.b = v; this.t0 = this.t1 = 0; this.k = 0; param.value = v; }
  at(t) {
    if (t <= this.t0) return this.a;
    if (this.k === 2) return this.b + (this.a - this.b) * Math.exp(-(t - this.t0) / this.tc);
    if (t >= this.t1) return this.b;
    const u = (t - this.t0) / (this.t1 - this.t0);
    return this.k === 1 ? this.a * (this.b / this.a) ** u : this.a + (this.b - this.a) * u;
  }
  hold(t) {
    if (t < this.t0) t = this.t0;
    const v = this.at(t);
    // keep earlier automation intact (offline renders schedule everything up front)
    this.p.cancelScheduledValues(t);
    if (this.k !== 2 && this.t1 > t && this.t0 < t) {
      if (this.k === 1) this.p.exponentialRampToValueAtTime(Math.max(v, 1e-4), t); else this.p.linearRampToValueAtTime(v, t);
    } else this.p.setValueAtTime(v, t);
    this.a = this.b = v; this.t0 = this.t1 = t; this.k = 0;
    return v;
  }
  set(v, t) { t = Math.max(t, this.t0); this.hold(t); this.p.setValueAtTime(v, t); this.a = this.b = v; }
  ramp(v, t, dur, exp = false) {
    t = Math.max(t, this.t0);
    if (dur <= 0.001) return this.set(v, t);
    const from = this.hold(t);
    if (exp && from > 1e-4 && v > 1e-4) { this.p.exponentialRampToValueAtTime(v, t + dur); this.k = 1; }
    else { this.p.linearRampToValueAtTime(v, t + dur); this.k = 0; }
    this.b = v; this.t1 = t + dur;
  }
  glide(v, t, tc) {
    if (Math.abs(v - this.b) < 1e-5 && this.k === 2) return;
    if (tc <= 0.001) return this.set(v, t);
    t = Math.max(t, this.t0);
    this.hold(t); this.p.setTargetAtTime(v, t, tc); this.b = v; this.tc = tc; this.k = 2; this.t1 = t + tc * 5;
  }
}

export class Engine {
  constructor(ctx, out, store, { offline = false, low = false, min = false, seed = 1 } = {}) {
    this.c = ctx; this.store = store; this.offline = offline; this.low = low; this.min = min; this.clock = 0;
    store.inUse = () => this.inUse();
    this.r = rng(seed);
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.G = G;
    // master
    this.out = G(T.masterGain);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = T.limiterThresholdDb; lim.knee.value = 6; lim.ratio.value = T.limiterRatio; lim.attack.value = 0.004; lim.release.value = 0.25;
    // the compressor adds its own make-up gain; trim after it
    this.trim = G(0.8, out || ctx.destination);
    this.out.connect(lim); lim.connect(this.trim);
    this.gate = G(1, this.out); this.gateA = new Auto(this.gate.gain, 1);
    this.mufG = G(1, this.gate); this.mufGA = new Auto(this.mufG.gain, 1);
    this.muf = ctx.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.Q.value = 0.5; this.muf.connect(this.mufG);
    this.open = Math.min(T.muffleOpenHz, ctx.sampleRate * 0.45);
    this.mufA = new Auto(this.muf.frequency, this.open);
    this.world = G(1, this.muf);
    // buses: input -> duck -> user volume -> world
    const bus = g => { const vol = G(g, this.world), duck = G(1, vol); return { vol, duck, volA: new Auto(vol.gain, g), duckA: new Auto(duck.gain, 1), base: g }; };
    this.bus = { music: bus(T.musicGain), sfx: bus(T.sfxGain), ambience: bus(T.ambienceGain) };
    this.ui = G(T.uiGain * T.sfxGain, this.out); this.uiA = new Auto(this.ui.gain, T.uiGain * T.sfxGain);
    this.hit = G(1, this.bus.music.duck); this.hitA = new Auto(this.hit.gain, 1);
    this.mid = ctx.createBiquadFilter(); this.mid.type = 'peaking'; this.mid.frequency.value = T.duckMidHz; this.mid.Q.value = 0.8; this.mid.connect(this.hit);
    this.midA = new Auto(this.mid.gain, 0);
    this.musicIn = this.mid;
    // reverb
    this.verbIn = G(1); this.verbOut = G(T.reverbGain, this.bus.sfx.duck);
    this.verbs = new Map(); this.space = 'none'; this.pinned = false; this.pinAt = -1;

    this.L = { p: [0, 0, 0], f: [0, 0, 1], r: [-1, 0, 0] };
    this.voices = []; this.loops = new Set(); this.last = {}; this.lastVar = {}; this.bags = {};
    this.cur = null; this.want = null; this.inten = null; this.scene = null; this.wantScene = null;
    this.vols = { music: 1, sfx: 1, ambience: 1, master: 1 };
    this.duckV = 0; this.mufV = 0; this.paused = false;
    this.onCaption = null;
  }

  get now() { return this.offline ? this.clock : this.c.currentTime; }
  inUse() {
    const out = this.scene ? sceneFiles(this.scene.id) : [];
    for (const h of this.loops) for (const l of h.layers || []) out.push('loop:' + l.f);
    return out;
  }

  // ------------------------------------------------------------ mixing desk
  volumes(v = {}) {
    const t = this.now;
    for (const k of ['music', 'sfx', 'ambience']) if (v[k] !== undefined) {
      this.vols[k] = clamp(num(v[k], 1), 0, 2); this.bus[k].volA.glide(this.bus[k].base * this.vols[k], t, T.volumeGlideSec);
    }
    if (v.sfx !== undefined) this.uiA.glide(T.uiGain * T.sfxGain * this.vols.sfx, t, T.volumeGlideSec);
    if (v.master !== undefined) { this.vols.master = clamp(num(v.master, 1), 0, 2); (this.outA ||= new Auto(this.out.gain, T.masterGain)).glide(T.masterGain * this.vols.master, t, T.volumeGlideSec); }
  }

  duck(v, now = false) {
    v = clamp(num(v), 0, 1);
    if (v >= this.duckV || now) { this.duckNext = null; if (v !== this.duckV) this.setDuck(v); return; }
    if (!this.duckNext) this.duckNext = { v, at: this.now + T.duckHoldSec }; else this.duckNext.v = v;
  }
  setDuck(v) {
    const t = this.now, tc = (v > this.duckV ? T.duckAttackSec : T.duckReleaseSec) / 2.5; this.duckV = v;
    this.bus.music.duckA.glide(dbg(T.duckMusicDb * v), t, tc);
    this.bus.ambience.duckA.glide(dbg(T.duckAmbienceDb * v), t, tc);
    this.bus.sfx.duckA.glide(dbg(T.duckSfxDb * v), t, tc);
    this.midA.glide(T.duckMidDb * v, t, tc);
  }

  hitDuck(k, t) {
    if (!T.on.hitDuck || !this.cur) return;
    const g = Math.min(this.hitA.at(t + 0.05), dbg(T.hitDuckDb * k));
    this.hitA.ramp(g, t, 0.04);
    this.hitUntil = t + T.hitDuckHoldSec;
  }

  muffle(v, sec) {
    v = clamp(num(v), 0, 1); if (v === this.mufV) return; this.mufV = v;
    const t = this.now, d = Math.max(0, num(sec && typeof sec === 'object' ? sec.fade : sec, T.muffleGlideSec));
    this.mufA.ramp(this.open * (T.muffleClosedHz / this.open) ** v, t, d, true);
    this.mufGA.ramp(dbg(T.muffleGainDb * v), t, d);
  }

  pause(on) {
    on = !!on; if (on === this.paused) return; this.paused = on;
    const t = this.now;
    this.gateA.ramp(on ? 0 : 1, t, T.pauseFadeSec);
    if (on) {
      for (const v of this.voices) if (!v.ui) this.kill(v, t, T.pauseFadeSec);
      this.holdAt = t + T.pauseFadeSec;
    } else {
      this.holdAt = 0;
      for (const s of this.sources()) s.resume(t);
      if (this.cur) this.cur.resync(t);
    }
  }
  sources() { return [...(this.cur ? this.cur.srcs : []), ...[...this.loops].flatMap(l => l.srcs), ...(this.scene ? this.scene.srcs : [])]; }

  // ------------------------------------------------------------ reverb
  verb(kind) {
    let V = this.verbs.get(kind); if (V) return V;
    const S = SPACES[kind]; if (!S) return null;
    const ch = this.store.ir(kind, this.c.sampleRate, this.min ? T.reverbMaxSecMin : this.low ? T.reverbMaxSecLow : 6);
    const b = this.c.createBuffer(2, ch[0].length, this.c.sampleRate);
    for (let i = 0; i < 2; i++) b.getChannelData(i).set(ch[i]);
    const cv = this.c.createConvolver(); cv.normalize = false; cv.buffer = b;
    const inp = this.G(0, cv), o = this.G(0.5, this.verbOut); cv.connect(o);
    this.verbIn.connect(inp);
    V = { kind, inp, cv, o, A: new Auto(inp.gain, 0), idle: 0, len: ch[0].length / this.c.sampleRate, live: true };
    this.verbs.set(kind, V); return V;
  }
  reverb(kind, o = {}) {
    if (kind === 'auto' || kind === undefined) { this.pinned = false; this.setSpace(this.sceneSpace(), typeof o === 'number' ? o : o?.fade); return; }
    const fadeS = typeof o === 'number' ? o : o?.fade;
    if (T.on.context && T.on.autoReverb && this.now - (this.ambAt ?? -9) < 0.1 && yields(kind, this.wantScene)) {
      this.pinned = false; this.setSpace(this.sceneSpace(), fadeS); return;
    }
    this.pinned = true; this.pinAt = this.now;
    this.setSpace(spaceFor(kind), fadeS);
  }
  sceneSpace() { const s = SCENES[this.wantScene]; return s ? spaceFor(s.space || this.wantScene) : 'none'; }
  setSpace(kind, fadeSec) {
    if (!T.on.reverb) kind = 'none';
    if (kind === this.space) return;
    const t = this.now, d = num(fadeSec, T.reverbFadeSec), old = this.verbs.get(this.space);
    if (old) { old.A.ramp(0, t, d); old.idle = t + d + old.len; }
    this.space = kind;
    const V = this.verb(kind);
    if (V) { if (!V.live) { this.verbIn.connect(V.inp); V.cv.connect(V.o); V.live = true; } V.idle = 0; V.A.ramp(SPACES[kind].wet, t, d); }
  }

  // ------------------------------------------------------------ listener
  listener(pos, fwd) {
    if (pos?.isCamera || pos?.isObject3D) {
      const e = pos.matrixWorld.elements; fwd = fwd || [-e[8], -e[9], -e[10]];
    }
    const p = vec(pos), f = typeof fwd === 'number' ? [Math.sin(fwd), 0, Math.cos(fwd)] : vec(fwd);
    if (p) this.L.p = p;
    if (f) {
      const n = Math.hypot(f[0], f[1], f[2]);
      if (n > 1e-6) {
        this.L.f = [f[0] / n, f[1] / n, f[2] / n];
        const h = Math.hypot(f[0], f[2]); if (h > 1e-4) this.L.r = [-f[2] / h, 0, f[0] / h];
      }
    }
    this.moved = true;
  }

  spat(pos, D, floor = 0) {
    const L = this.L, dx = pos[0] - L.p[0], dy = pos[1] - L.p[1], dz = pos[2] - L.p[2];
    const d = Math.hypot(dx, dy, dz), ref = D.ref || T.refDistM, max = D.range || T.maxDistM;
    let g = d <= ref ? 1 : (ref / d) ** T.rolloff;
    const edge = clamp((max - d) / (max * 0.3), 0, 1); g = Math.max(g * edge * edge, floor);
    if (d < 1e-3) return { g, pan: 0, hz: T.airNearHz, d, far: 0 };
    const side = (dx * L.r[0] + dz * L.r[2]) / d, front = (dx * L.f[0] + dy * L.f[1] + dz * L.f[2]) / d;
    const near = clamp(d / 1.5, 0, 1), back = clamp(-front, 0, 1) * near;
    const far = clamp((d - ref) / (max - ref), 0, 1);
    let hz = T.airNearHz;
    if (T.on.air) hz = T.airNearHz * (T.airFarHz / T.airNearHz) ** Math.sqrt(far) * lerp(1, T.behindCut, back);
    return { g: g * dbg(T.behindDb * back), pan: side * T.panWidth * near * (D.width ?? 1), hz, d, far };
  }

  // gain -> [filter] -> [panner] -> dest, with a reverb send
  strip(dest, { spatial, pan = 0, send = 0, filter = false }) {
    const c = this.c, inp = this.G(1); let node = inp, f = null, p = null, s = null;
    if (spatial || filter) { f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = Math.min(20000, c.sampleRate * 0.45); node.connect(f); node = f; }
    if ((spatial || pan) && c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); node = p; }
    node.connect(dest);
    if (send > 0) { s = this.G(send, this.verbIn); inp.connect(s); }
    return { inp, f, p, s, nodes: [inp, f, p, s].filter(Boolean) };
  }

  // Band-limits whatever is connected to the returned node, like a small period loudspeaker.
  radio(dest, nodes) {
    const c = this.c, a = c.createBiquadFilter(), b = c.createBiquadFilter(), m = c.createBiquadFilter(), g = this.G(T.radioGain, dest);
    a.type = 'highpass'; a.frequency.value = T.radioLowHz; a.Q.value = 1;
    b.type = 'lowpass'; b.frequency.value = T.radioHighHz; b.Q.value = 1.2;
    m.type = 'peaking'; m.frequency.value = 1400; m.gain.value = 5; m.Q.value = 1;
    a.connect(m); m.connect(b); b.connect(g); nodes?.push(a, b, m, g);
    return a;
  }

  // ------------------------------------------------------------ one-shots
  pick(id, n) {
    if (n < 2) return 0;
    if (!T.on.roundRobin) return 0;
    let b = this.bags[id];
    if (!b || !b.length) {
      b = this.bags[id] = [...Array(n).keys()];
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      if (b[n - 1] === this.lastVar[id]) [b[0], b[n - 1]] = [b[n - 1], b[0]];
    }
    return (this.lastVar[id] = b.pop());
  }

  keyShift(D) {
    // tonal effects are rendered on D; move them to the key of the playing cue
    if (!D.tonal || !T.on.inKey || !this.cur) return 1;
    let s = ((this.cur.M.key - 2) % 12 + 12) % 12; if (s > 6) s -= 12;
    return 2 ** (s / 12);
  }

  sfx(id, o = {}, h = {}) {
    id = resolve(id); if (!id) return h;
    if (T.on.context) {
      let rowing = false; if (id === 'splash') for (const l of this.loops) if (l.id === 'water') rowing = true;
      const alt = inContext(id, o, { amb: this.wantScene, music: this.cur?.id, rowing });
      if (alt !== id && BANK.sfx[alt]) { if (soundDef(alt).scale) o = { ...o, rate: 1, step: Math.round((o.rate - 1) / 0.06) - 1 }; id = alt; }
    }
    const S = BANK.sfx[id], D = soundDef(id);
    if (this.paused && !D.ui) return h;
    // a suspended context would pile every sound up on one instant
    if (!this.offline && this.c.state !== 'running' && this.voices.length > 3) return h;
    const t = this.now + Math.max(0, num(o.delay));
    const gap = D.gap ?? T.retriggerSec;
    if (this.last[id] !== undefined && t - this.last[id] < gap && t >= this.last[id]) return h;
    const pos = D.flat ? null : vec(o.pos), sp = pos ? this.spat(pos, D, D.floor ?? T.floorGain) : null;
    if (sp && sp.g < 0.004) return h;
    this.last[id] = t;
    if (D.stops) for (const v of [...this.voices]) if (D.stops.includes(v.id)) this.arrest(v, t);
    if (D.cap && this.onCaption) this.onCaption({ id, text: D.cap, pan: sp ? sp.pan : 0, dist: sp ? sp.d : 0, pos });
    const buf = this.store.get(S.b);
    h.id = id; h.dur = S.v[0][1];
    if (buf) this.play(id, S, D, buf, o, pos, t, h);
    else if (!this.offline) {
      const asked = Date.now(), gen = this.gen, grace = (D.grace ?? ((D.pri ?? 1) >= 3 || h.dur > 2 ? T.lateGraceStorySec : T.lateGraceSec)) + num(o.delay);
      this.store.load(S.b).then(b => { if (b && !h.stopped && !this.dead && gen === this.gen && !(this.paused && !D.ui) && (Date.now() - asked) / 1000 <= grace) this.play(id, S, D, b, o, pos, Math.max(t, this.now), h); });
    }
    return h;
  }

  play(id, S, D, B, o, pos, t, h, dest) {
    this.gc(t);
    const same = this.voices.filter(v => v.id === id && !v.dead);
    if (same.length >= (D.max || T.maxPerSound)) this.kill(same[0], t, 0.05);
    const cap = this.low ? T.maxVoicesLow : T.maxVoices;
    if (this.voices.length >= cap) {
      let q = this.voices[0]; for (const v of this.voices) if (v.pri < q.pri || (v.pri === q.pri && v.g < q.g)) q = v;
      if (q.pri > (D.pri ?? 1)) return;
      this.kill(q, t, 0.03);
    }
    const i = o.variant !== undefined ? clamp(o.variant | 0, 0, S.v.length - 1) : this.pick(id, S.v.length);
    const [start, dur] = S.v[i];
    const jit = T.on.jitter && !D.fixed ? (D.jit ?? T.pitchJitter) : 0;
    let rate = clamp(num(o.rate, 1) || 1, 0.25, 4) * (D.rate || 1) * this.keyShift(D) * (1 + (this.r() * 2 - 1) * jit);
    if (o.step !== undefined) { const sc = D.scale || [0, 2, 3, 5, 7, 8, 10, 12, 14, 15]; rate *= 2 ** (sc[clamp(o.step | 0, 0, sc.length - 1)] / 12); }
    let g = clamp(num(o.vol ?? o.volume ?? o.gain, 1), 0, 4) * (S.g ?? 1) * (D.gain ?? 1);
    if (jit) g *= dbg((this.r() * 2 - 1) * T.gainJitterDb);
    const sp = pos ? this.spat(pos, D, D.floor ?? T.floorGain) : null;
    let send = D.ui ? 0 : num(o.wet ?? D.wet, 0.3);
    if (dest) send *= this.vols.ambience / Math.max(this.vols.sfx, 0.25); // scattered ambience follows its own slider
    const st = this.strip(dest || (D.ui ? this.ui : this.bus.sfx.duck), { spatial: !!pos, pan: num(o.pan), send, filter: !!o.cutoff });
    const src = this.c.createBufferSource(), env = this.G(1, o.radio ? this.radio(st.inp, st.nodes) : st.inp);
    src.buffer = B.buf; src.playbackRate.value = rate; src.connect(env);
    const v = { id, src, st, env, A: new Auto(env.gain, 1), t0: t, end: t + dur / rate, pos, D, g, ui: !!D.ui, pri: D.pri ?? 1, send, h };
    if (sp) { st.inp.gain.value = g * sp.g; st.f.frequency.value = Math.min(sp.hz, this.open); if (st.p) st.p.pan.value = sp.pan; if (st.s) st.s.gain.value = send * g * Math.sqrt(sp.g) / Math.max(g * sp.g, 1e-3) * 0.8; }
    else { st.inp.gain.value = g; if (o.cutoff && st.f) st.f.frequency.value = o.cutoff; }
    let len = dur / rate;
    if (o.dur > 0 && o.dur < len) { len = o.dur; v.A.ramp(0, t + len * 0.6, len * 0.4); v.end = t + len; }
    // stop() rather than start()'s duration argument, which browsers have read differently when rate != 1
    src.start(t, Math.max(0, start + B.off));
    v.halt = t + len + (len < dur / rate ? 0.01 : 0.02); src.stop(v.halt);
    this.voices.push(v);
    if (D.duck) this.hitDuck(D.duck * (sp ? Math.min(1, sp.g * 2) : 1), t);
    if (h) { h.v = v; h.dur = len; }
    return v;
  }

  // A ringing sound caught and held still.
  arrest(v, t) {
    if (v.dead || t < v.t0 || t >= v.end) return;
    v.src.playbackRate.setTargetAtTime(v.src.playbackRate.value * 0.7, t, 0.08);
    this.kill(v, t, 0.25);
  }

  kill(v, t, f = T.stopFadeSec) {
    if (v.dead) return; v.dead = true;
    // a second stop() replaces the first, so never move it later: the source would run on into the next sound in the bank
    const halt = at => { if (at < v.halt) { v.halt = at; try { v.src.stop(at); } catch {} } };
    if (t >= v.end) { /* already over */ }
    else if (t < v.t0) { halt(v.t0); v.A.set(0, t); v.end = t; }
    else { v.A.ramp(0, t, f); halt(t + f + 0.02); v.end = Math.min(v.end, t + f + 0.02); }
    const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1);
    (this.dying ||= []).push(v);
  }

  gc(t) {
    if (this.offline) { this.voices = this.voices.filter(v => v.end > t); return; }
    const free = v => { for (const n of [v.src, v.env, ...v.st.nodes]) try { n.disconnect(); } catch {} };
    this.voices = this.voices.filter(v => (v.end + 0.1 > t ? true : (free(v), false)));
    if (this.dying) this.dying = this.dying.filter(v => (v.end + 0.1 > t ? true : (free(v), false)));
  }

  // ------------------------------------------------------------ looping sources
  looper(B, len, dest, { offset = 0, rate = 1, gain = 1, t = this.now } = {}) {
    const c = this.c, g = this.G(gain, dest), pad = BANK.pad;
    const s = { g, A: new Auto(g.gain, gain), src: null, t0: t, off: ((offset % len) + len) % len, rate, held: false, len,
      pos: at => (s.held ? s.off : (((s.off + Math.max(0, at - s.t0) * s.rate) % len) + len) % len),
      start: (at, off) => {
        const n = c.createBufferSource(); n.buffer = B.buf; n.loop = true; n.loopStart = pad; n.loopEnd = Math.min(B.buf.duration, pad + len);
        n.playbackRate.value = s.rate; n.connect(g); n.start(at, pad + off); s.src = n; s.t0 = at; s.off = off; s.held = false;
      },
      setRate: (r, at, tc = 0.1) => { if (Math.abs(r - s.rate) < 1e-4) return; s.off = s.pos(at); s.t0 = Math.max(at, s.t0); s.rate = r; if (s.src) s.src.playbackRate.setTargetAtTime(r, at, tc); },
      hold: at => { if (s.held || !s.src) return; s.off = s.pos(at); try { s.src.stop(at); } catch {} s.src = null; s.held = true; },
      resume: at => { if (s.held && !s.done) s.start(at, s.off); },
      stop: at => { s.done = true; if (s.src) try { s.src.stop(Math.max(at, s.t0)); } catch {} if (!this.offline) setTimeout(() => { try { g.disconnect(); } catch {} }, Math.max(0, at - c.currentTime) * 1000 + 200); },
    };
    s.start(t, s.off);
    return s;
  }

  loop(id, o = {}, h = {}) {
    const D = own(LOOPS, id) || (own(BANK.loops, id) ? {} : null);
    h.id = id; h.o = { ...o }; h.srcs = []; h.engine = this;
    if (!D) return h;
    h.D = D; h.layers = (D.layers || [{ f: id }]).filter(l => BANK.loops[l.f]);
    this.loops.add(h);
    const files = h.layers.map(l => 'loop:' + l.f);
    if (files.every(f => this.store.get(f))) this.startLoop(h, files.map(f => this.store.get(f)));
    else if (!this.offline) Promise.all(files.map(f => this.store.load(f))).then(bs => { if (!h.done && !this.dead && bs.every(Boolean)) this.startLoop(h, bs); });
    return h;
  }

  startLoop(h, bufs) {
    const D = h.D, t = this.now, pos = vec(h.o.pos);
    h.pos = pos;
    h.st = this.strip(this.bus.sfx.duck, { spatial: !!pos, pan: num(h.o.pan), send: h.o.wet ?? D.wet ?? 0.25, filter: true });
    h.fade = this.G(0, h.o.radio ? this.radio(h.st.inp, h.st.nodes) : h.st.inp); h.fadeA = new Auto(h.fade.gain, 0);
    h.gA = new Auto(h.st.inp.gain, 1); h.fA = new Auto(h.st.f.frequency, this.open); h.pA = h.st.p ? new Auto(h.st.p.pan, 0) : null;
    h.sA = h.st.s ? new Auto(h.st.s.gain, 0) : null;
    const off = D.sync ? 0 : this.r() * 10;
    h.srcs = h.layers.map((l, i) => this.looper(bufs[i], BANK.loops[l.f].len, h.fade, { offset: off, gain: 0, t }));
    this.shapeLoop(h, 0);
    h.fadeA.ramp(1, t, Math.max(0.01, num(h.o.fade, D.fadeIn ?? T.loopFadeInSec)));
    if (this.paused && !this.holdAt) for (const s of h.srcs) s.hold(t);
  }

  shapeLoop(h, tc = T.loopGlideSec) {
    if (!h.st) return;
    const o = h.o, D = h.D, t = this.now;
    const k = clamp(num(o.power ?? o.level ?? o.intensity ?? o.strength ?? o.k ?? o.amount ?? o.charge ?? o.strain ?? o.speed, D.power ?? 0.5), 0, 1);
    let vol = clamp(num(o.vol ?? o.volume ?? o.gain, 1), 0, 4);
    const rate = clamp(num(o.rate, 1) || 1, 0.25, 4);
    vol *= (D.gain ?? 1) * T.loopGain;
    const sp = h.pos ? this.spat(h.pos, D) : { g: 1, pan: num(o.pan), hz: this.open };
    const go = (A, v) => (tc ? A.glide(v, t, tc) : A.set(v, t));
    const g = vol * sp.g * (D.vol ? lerp(D.vol[0], D.vol[1], k) : 1);
    go(h.gA, g);
    let hz = Math.min(sp.hz, this.open);
    if (D.hz) hz = Math.min(hz, D.hz[0] * (D.hz[1] / D.hz[0]) ** k);
    if (o.cutoff) hz = Math.min(hz, o.cutoff);
    go(h.fA, hz);
    if (h.pA) go(h.pA, sp.pan);
    if (h.sA) go(h.sA, (o.wet ?? D.wet ?? 0.25) * (h.pos ? Math.min(4, 0.8 / Math.sqrt(Math.max(sp.g, 0.02))) * (sp.g > 0 ? 1 : 0) : 1));
    const key = D.tonal ? this.keyShift(D) : 1;
    h.layers.forEach((l, i) => {
      const s = h.srcs[i]; if (!s) return;
      let w = l.g ?? 1;
      if (l.in) { const u = clamp((k - l.in[0]) / (l.in[1] - l.in[0]), 0, 1); w *= u * u * (3 - 2 * u); }
      if (l.out) { const u = clamp((k - l.out[0]) / (l.out[1] - l.out[0]), 0, 1); w *= 1 - u * u * (3 - 2 * u); }
      go(s.A, w);
      const r = rate * key * (l.rate || 1) * (D.pitch ? lerp(D.pitch[0], D.pitch[1], k) : 1) * (l.pitch ? lerp(l.pitch[0], l.pitch[1], k) : 1);
      if (!tc && s.src) { s.rate = r; s.src.playbackRate.value = r; } else s.setRate(r, t, tc || 0.01);
    });
  }

  setLoop(h, o = {}) {
    if (h.done) return;
    if (typeof o === 'number') o = { vol: o };
    for (const k of POWERS) if (o[k] !== undefined) { for (const j of POWERS) delete h.o[j]; break; }
    Object.assign(h.o, o);
    if (o.pos !== undefined) { const p = vec(o.pos); if (p && h.pos) h.pos = p; else if (p && !h.st) h.pos = p; }
    this.shapeLoop(h, num(o.glide, T.loopGlideSec));
  }

  stopLoop(h, f) {
    if (h.done) return; h.done = true; this.loops.delete(h);
    if (!h.st) return;
    const t = this.now, d = Math.max(0.02, num(typeof f === 'object' ? f?.fade : f, h.D.fadeOut ?? T.loopFadeOutSec));
    h.fadeA.ramp(0, t, d);
    for (const s of h.srcs) s.stop(t + d + 0.05);
    if (!this.offline) setTimeout(() => { for (const n of [h.fade, ...h.st.nodes]) try { n.disconnect(); } catch {} }, d * 1000 + 400);
  }

  // ------------------------------------------------------------ music
  music(id, o = {}) {
    o = o || {};
    if (typeof o === 'number') o = { fade: o };
    const M = own(BANK.music, id);
    const fadeS = Math.max(0, num(o.fade, T.musicFadeSec)), level = clamp(num(o.level ?? o.vol ?? o.volume, 1), 0, 2);
    if (o.intensity !== undefined) this.inten = o.intensity === null ? null : clamp(num(o.intensity), 0, 1);
    if (!M) {
      this.want = null; this.dropMusic(Math.max(0, num(o.fade, T.musicOutSec)));
      if (this.leaving && this.now - (this.frozeAt ?? -9) < 0.2) this.cutMusic();
      return;
    }
    if (this.want === id && this.token && !o.restart) { this.wantO = { ...o, level }; return; }
    this.want = id; this.wantO = { ...o, level };
    const placed = this.cur && (!!this.cur.radio !== !!o.radio || !!this.cur.pos !== !!vec(o.pos));
    if (this.cur && this.cur.id === id && !o.restart && !placed) {
      if (this.cur.pos) { this.cur.pos = vec(o.pos); this.moved = true; }
      if (this.cur.lvl.b !== level) this.cur.lvl.ramp(level, this.now, Math.max(0.05, num(o.fade, 1)));
      if (o.intensity !== undefined) this.applyIntensity(true);
      return;
    }
    if (placed && this.cur.id === id && !o.restart && o.offset === undefined) o = this.wantO = { ...o, level, offset: this.cur.srcs[0].pos(this.now) };
    const files = M.f.map(f => 'music:' + f[0]);
    this.store.touch(files);
    if (files.every(f => this.store.get(f))) return this.startMusic(id, M, fadeS, level, o);
    if (this.offline) return;
    // let the old cue begin to leave while the new one loads
    if (this.cur) this.dropMusic(Math.max(fadeS, 1.5));
    const token = (this.token = {});
    Promise.all(files.map(f => this.store.load(f))).then(bs => {
      if (this.token !== token || this.want !== id || this.dead) return;
      this.token = null; if (!bs[0]) return;
      files.forEach((f, i) => { if (bs[i]) this.store.bufs.set(f, bs[i]); });
      this.startMusic(id, M, fadeS, this.wantO.level, this.wantO);
    });
  }

  dropMusic(f) {
    this.token = null;
    const m = this.cur; if (!m) return; this.cur = null;
    const t = this.now, d = Math.max(0.03, f);
    m.A.ramp(0, t, d); m.left = t; this.leaving = m;
    for (const s of m.srcs) s.stop(t + d + 0.05);
  }
  // Midnight takes the music with it.
  cutMusic() {
    const m = this.leaving; if (!m) return; this.leaving = null;
    m.A.ramp(0, this.now, T.frozenFadeSec);
    for (const s of m.srcs) s.stop(this.now + T.frozenFadeSec + 0.05);
  }

  startMusic(id, M, fadeS, level, o) {
    if (this.cur) this.dropMusic(fadeS);
    const t = this.now + (this.offline ? 0 : 0.03);
    this.pending?.clear();
    const pos = vec(o.pos), st = pos ? this.strip(this.musicIn, { spatial: true, send: 0.3 }) : null;
    const into = st ? st.inp : this.musicIn;
    const lv = this.G(level, o.radio ? this.radio(into) : into), g = this.G(0, lv);
    const m = { id, M, g, A: new Auto(g.gain, 0), lvl: new Auto(lv.gain, level), srcs: [], beat: 60 / M.bpm, pos, st, radio: !!o.radio };
    if (st) this.placeMusic(m, 0);
    const off = num(o.offset, 0) + (o.skip || 0);
    M.f.forEach(([f, len], i) => {
      const B = this.store.get('music:' + f); if (!B) return;
      const s = this.looper(B, len, g, { offset: off, gain: i ? 0 : 1, t });
      if (M.once) { s.src.loop = false; }
      m.srcs.push(s);
    });
    m.resync = at => { const p = m.srcs[0].pos(at); for (const s of m.srcs.slice(1)) { const want = p % s.len; if (Math.abs(s.pos(at) - want) > 0.02) { s.hold(at); s.off = want; s.resume(at); } } };
    this.cur = m;
    m.A.ramp(1, t, Math.max(0.02, fadeS));
    this.applyIntensity(false, t);
    if (this.paused && !this.holdAt) for (const s of m.srcs) s.hold(t);
  }

  placeMusic(m, tc) {
    const sp = this.spat(m.pos, { ref: T.musicRefDistM, range: T.musicRangeM }), t = this.now;
    const go = (p, v) => { if (tc) p.setTargetAtTime(v, t, tc); else p.value = v; };
    go(m.st.inp.gain, sp.g); go(m.st.f.frequency, Math.min(sp.hz, this.open)); if (m.st.p) go(m.st.p.pan, sp.pan);
  }

  intensity(v, now = false) {
    this.inten = v === null || v === undefined ? null : clamp(num(v), 0, 1);
    if (this.cur && !now && this.level(this.cur) === this.cur.k) return;
    this.applyIntensity(!now);
  }

  // intensity 0 is the cue at rest; 1 is everything it has
  level(m) { const rest = m.M.rest ?? 0.4; return rest + (1 - rest) * (this.inten ?? 0); }

  applyIntensity(wait, at) {
    const m = this.cur; if (!m) return;
    const k = this.level(m);
    let t = at ?? this.now;
    if (wait && T.on.quantize && T.intensityQuantBeats > 0) {
      const q = m.beat * T.intensityQuantBeats, p = m.srcs[0].pos(t), w = (q - (p % q)) % q;
      t += Math.min(w, T.intensityMaxWaitSec);
    }
    const up = k >= (m.k ?? 0), step = Math.abs(k - (m.k ?? 0)); m.k = k;
    const d = at !== undefined ? 0 : up ? T.intensityFadeSec : T.intensityDropSec;
    // small, frequent changes are a stream: follow them smoothly
    const stream = at === undefined && wait && step < 0.1 && this.now - (m.kAt ?? -9) < 0.5; m.kAt = this.now;
    const n = m.srcs.length - 1;
    m.srcs.forEach((s, i) => {
      let g;
      if (i === 0) g = dbg(T.baseTrimDb * (1 - k));
      else {
        const span = (T.layerInFull - T.layerInFrom) / n, a = T.layerInFrom + span * (i - 1) * 0.8, b = a + span * (n > 1 ? 1.2 : 1);
        const u = clamp((k - a) / (b - a), 0, 1); g = u * u * (3 - 2 * u);
      }
      if (at !== undefined) { this.pending?.delete(s.A); s.A.set(g, at); }
      else if (stream) { this.pending?.delete(s.A); s.A.glide(g, this.now, d / 3); }
      else this.defer(s.A, g, t, d);
    });
  }

  // A ramp that begins in the future but can still be redirected.
  defer(A, v, t, d) {
    const now = this.now, was = this.pending?.get(A);
    if (was && was.t < t) t = was.t; // a stream of small changes must not postpone the change forever
    if (t <= now + 0.005) { this.pending?.delete(A); return A.ramp(v, now, d); }
    (this.pending ||= new Map()).set(A, { v, t, d });
  }

  // ------------------------------------------------------------ ambience
  ambience(id, o = {}) {
    o = o || {}; if (typeof o === 'number') o = { fade: o };
    if (T.on.context && id === 'club' && this.now - (this.last.radioOn ?? -9) < T.radioWindowSec) id = 'radio';
    const S = own(SCENES, id);
    let f = Math.max(0.02, num(o.fade, id === 'frozen' ? T.frozenFadeSec : T.ambienceFadeSec));
    this.ambAt = this.now;
    if (id === 'frozen' && this.wantScene !== 'frozen') {
      f = Math.min(f, T.frozenFadeSec); this.frozeAt = this.now;
      if (this.wantScene) for (const v of [...this.voices]) if (v.D.arrest) this.arrest(v, this.now);
      if (!this.want && this.leaving && this.now - this.leaving.left < 0.2) this.cutMusic();
    }
    const level = clamp(num(o.level ?? o.vol ?? o.volume, 1), 0, 2);
    if (o.reverb !== undefined) { this.wantScene = S ? id : null; this.reverb(o.reverb, { fade: f }); }
    else {
      const changed = (S ? id : null) !== this.wantScene;
      this.wantScene = S ? id : null;
      if (this.pinned && changed && this.now - this.pinAt > 0.5) this.pinned = false;
      if (!this.pinned && T.on.autoReverb && S) this.setSpace(this.sceneSpace(), Math.min(f, 2));
    }
    if (this.scene && this.scene.id === id) { if (this.scene.level !== level) { this.scene.level = level; this.scene.A?.ramp(level * (S.gain ?? 1), this.now, f); } return; }
    this.dropScene(f);
    if (!S) return;
    const sc = { id, S, srcs: [], ev: [], A: null, level };
    this.scene = sc;
    const files = sceneFiles(id);
    if (this.offline || files.every(k => this.store.get(k))) return this.startScene(sc, f);
    Promise.all(files.map(k => this.store.load(k))).then(bs => {
      if (this.scene !== sc || this.dead) return;
      files.forEach((k, i) => { if (bs[i]) this.store.bufs.set(k, bs[i]); });
      this.startScene(sc, f);
    });
  }

  startScene(sc, f) {
    const t = this.now, S = sc.S;
    sc.g = this.G(0, this.bus.ambience.duck); sc.A = new Auto(sc.g.gain, 0);
    sc.A.ramp(sc.level * (S.gain ?? 1), t, f);
    let dest = sc.g;
    if (S.hz) { const fl = this.c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = S.hz; fl.connect(sc.g); dest = fl; }
    sc.dest = dest;
    for (const b of S.beds || []) {
      const [file, gain = 1, o = {}] = b, B = this.store.get('loop:' + file), L = BANK.loops[file]; if (!B || !L) continue;
      let to = dest;
      if (o.hz || o.hp) { const fl = this.c.createBiquadFilter(); fl.type = o.hp ? 'highpass' : 'lowpass'; fl.frequency.value = o.hz || o.hp; fl.connect(dest); to = fl; }
      const off = this.r() * L.len, w = o.wide ?? 0.7;
      const sides = w && !this.low && this.c.createStereoPanner ? [-w, w] : [0];
      sides.forEach((p, i) => {
        let d = to;
        if (p) { const pn = this.c.createStereoPanner(); pn.pan.value = p; pn.connect(to); d = pn; }
        sc.srcs.push(this.looper(B, L.len, d, { offset: off + i * L.len * 0.5, rate: o.rate || 1, gain: gain * (sides.length > 1 ? 0.72 : 1), t }));
      });
    }
    if (S.radio) {
      const [file, len] = BANK.music[S.radio[0]].f[0], B = this.store.get('radio:' + file);
      if (B) sc.srcs.push(this.looper(B, len, this.radio(dest), { offset: this.r() * len, gain: S.radio[1], t }));
    }
    for (const e of S.events || []) sc.ev.push({ e, next: t + lerp(e[1] * 0.3, e[2] * 0.7, this.r()) });
    if (this.paused && !this.holdAt) for (const s of sc.srcs) s.hold(t);
  }

  dropScene(f) {
    const sc = this.scene; if (!sc) return; this.scene = null;
    if (!sc.A) return;
    const t = this.now; sc.A.ramp(0, t, f);
    for (const s of sc.srcs) s.stop(t + f + 0.05);
    if (!this.offline) setTimeout(() => { try { sc.g.disconnect(); } catch {} }, (f + 8) * 1000);
  }

  scatter(t) {
    const sc = this.scene; if (!sc?.A || !T.on.scatter) return;
    for (const E of sc.ev) {
      if (E.next > t + T.scatterLookaheadSec) continue;
      const [ids, lo, hi, gain = 1, o = {}] = E.e;
      if (E.next < t - 1) E.next = t;
      const id = Array.isArray(ids) ? ids[Math.floor(this.r() * ids.length)] : ids, S = BANK.sfx[id];
      const B = S && this.store.get(S.b);
      if (B) {
        const D = { ...soundDef(id), duck: 0, pri: 0, wet: o.wet ?? 0.3, ui: false };
        const w = o.wide ?? 0.8;
        this.play(id, S, D, B, { vol: gain * lerp(0.6, 1, this.r()), pan: (this.r() * 2 - 1) * w || 0.01, rate: (o.rate || 1) * lerp(0.94, 1.06, this.r()), cutoff: o.hz }, null, Math.max(t, E.next), null, sc.dest);
      }
      E.next += lerp(lo, hi, this.r());
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const t = this.now;
    if (this.pending) for (const [A, p] of this.pending) if (p.t <= t + 0.03) { this.pending.delete(A); A.ramp(p.v, Math.max(t, p.t), p.d); }
    if (this.duckNext && t >= this.duckNext.at) { const v = this.duckNext.v; this.duckNext = null; this.setDuck(v); }
    if (this.hitUntil && t >= this.hitUntil) { this.hitUntil = 0; this.hitA.ramp(1, t, T.hitDuckReleaseSec); }
    if (this.paused) {
      if (this.holdAt && t >= this.holdAt) { this.holdAt = 0; for (const s of this.sources()) s.hold(t); }
      return;
    }
    if (this.moved) {
      this.moved = false;
      for (const h of this.loops) if (h.pos) this.shapeLoop(h, T.spatialGlideSec);
      if (this.cur?.pos) this.placeMusic(this.cur, T.spatialGlideSec);
      for (const v of this.voices) if (v.pos && v.end - t > 0.3) {
        const sp = this.spat(v.pos, v.D, v.D.floor ?? T.floorGain);
        v.st.inp.gain.setTargetAtTime(v.g * sp.g, t, T.spatialGlideSec);
        v.st.f.frequency.setTargetAtTime(Math.min(sp.hz, this.open), t, T.spatialGlideSec);
        if (v.st.p) v.st.p.pan.setTargetAtTime(sp.pan, t, T.spatialGlideSec);
      }
    }
    this.scatter(t);
    if (!this.offline && (this.gcAt = (this.gcAt || 0) - dt) <= 0) {
      this.gcAt = 0.5; this.gc(t);
      for (const V of this.verbs.values()) if (V.live && V.idle && t > V.idle) { this.verbIn.disconnect(V.inp); V.cv.disconnect(); V.live = false; }
    }
  }

  stopAll(f = 0.3) {
    const t = this.now; f = Math.max(0.02, num(f, 0.3)); this.gen = (this.gen || 0) + 1;
    for (const v of [...this.voices]) this.kill(v, t, Math.min(f, 0.3));
    for (const h of [...this.loops]) this.stopLoop(h, f);
    this.want = null; this.dropMusic(f); this.wantScene = null; this.dropScene(f);
    this.pending?.clear(); this.hitUntil = 0; this.hitA.ramp(1, t, 0.1);
    this.pinned = false; this.setSpace('none', f);
    this.duck(0, true); this.muffle(0, f); this.inten = null; this.leaving = null;
  }

  dispose() { this.stopAll(0.05); this.dead = true; setTimeout(() => { try { this.trim.disconnect(); } catch {} }, 200); }
}

export function sceneFiles(id) {
  const S = own(SCENES, id); if (!S) return [];
  const out = new Set();
  for (const b of S.beds || []) if (BANK.loops[b[0]]) out.add('loop:' + b[0]);
  if (S.radio && BANK.music[S.radio[0]]) out.add('radio:' + BANK.music[S.radio[0]].f[0][0]);
  for (const e of S.events || []) for (const i of [].concat(e[0])) if (BANK.sfx[i]) out.add(BANK.sfx[i].b);
  return [...out];
}
export function loopFiles(id) { const D = own(LOOPS, id) || {}; return (D.layers || [{ f: id }]).filter(l => own(BANK.loops, l.f)).map(l => 'loop:' + l.f); }
