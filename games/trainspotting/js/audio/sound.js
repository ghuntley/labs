// Score, ambience, effects and the mixer the voices play through.
import { audioSession } from '../../../audio-session.js';
import { TRACKS, TEMPO, LAYERS, SAMPLES, LOOPS } from './tracks.js';
import { Synth, decodeAudio } from './synth.js';
import { T } from '../core/tuning.js';
import { asset } from '../core/rev.js';
import { isSolemn } from '../core/script.js';
import { A } from './tuning.js';
import { isLean, CORE, Shelf, effectsIn, effectsOf } from './lean.js';

export { decodeAudio };
export const CAPTIONS = {
  knock: 'Knocking', phone: 'Phone ringing', ring: 'Phone ringing', buzzer: 'Door buzzer', smash: 'Glass smashes', glass: 'Glass breaks', brakes: 'Brakes squeal', horn: 'Car horn',
  siren: 'Siren', alarm: 'Alarm', whistle: 'Whistle', slam: 'Door slams', bolt: 'Bolts slide shut', lock: 'Lock turns', heartbeat: 'Heartbeat', cheer: 'Cheering', groan: 'Groans',
  bark: 'Dog barks', meow: 'Kitten mews', snore: 'Snoring', cough: 'Coughing', laugh: 'Laughter', applause: 'Applause', gasp: 'Gasp', trainpass: 'Train passes', traindoor: 'Train doors',
  engine: 'Engine starts', bus: 'Bus passes', flush: 'Toilet flushes', creak: 'Floorboard creaks', rattle: 'Rattling', fanfare: 'Fanfare', buzzerwrong: 'Wrong-answer buzzer',
  static: 'Static', shutter: 'Camera shutter', till: 'Till rings', splash: 'Splash', rip: 'Tearing', chips: 'Crisp packet rustles',
};

const EVENTS = { nothing: 'deny', won: 'goal', fail: 'fail', end: 'done', chose: 'ui' };
const FIRST = ['ui', 'back', 'next', 'tick', 'deny', 'good', 'bad', 'perfect', 'pickup', 'step', 'stepout', 'stepsoft', 'freeze', 'whoosh', 'goal'];
const STEADY = new Set(['ui', 'back', 'next', 'deny', 'good', 'bad', 'perfect', 'goal', 'fail', 'done', 'fanfare', 'ding', 'buzzerwrong', 'count', 'phone', 'ring', 'siren', 'alarm']); // no pitch jitter
const SOMBRE = new Set(['grief', 'elegy', 'wistful', 'dread', 'numb']);
const GRAVE = new Set(['caught', 'lucky', 'funeral']); // chapters that end without a flourish

// What a set sounds like when its scene names no ambience, what is underfoot, and how much room the voices carry.
const group = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => v.split(' ').map(s => [s, k])));
export const PLACE = group({
  street: 'princes leith bridge close', traffic: 'london terrace', night: 'yard casualty', wind: 'estate', park: 'park remembrance', drone: 'longroom trench', moor: 'moor', crowd: 'pitch studio', underwater: 'deep',
  flat: 'swanney squat mikey tommyflat tommyruin burgled bedsit a1flat home gail bedroom hotel handover', pub: 'volley balcony londonpub bingo cafe bookies turf wake', club: 'club rave',
  hospital: 'hospital clinic carehome', office: 'agency office', coach: 'taxi coach', room: 'shop court stair toilet lockers chapel lockup suite palace',
});
const FLOOR = group({
  stepsoft: 'swanney home gail bedroom hotel suite tommyflat carehome bingo chapel coach volley longroom trench turf wake', stephard: 'hospital clinic toilet stair lockers lockup shop cafe court palace',
  stepgrass: 'park moor pitch',
});
const ROOMY = group({ 0.3: 'court chapel stair palace', 0.22: 'toilet hospital lockers lockup balcony studio', 0.14: 'club rave bingo londonpub volley shop', 0.04: 'taxi coach' });
// Small sounds dropped over a bed now and then.
const SCATTER = { pub: ['clink', 'laugh', 'clack', 'till'], street: ['horn', 'bus'], traffic: ['horn', 'bus', 'brakes'], night: ['bark', 'siren'], flat: ['creak', 'drip'], hospital: ['door', 'page'], office: ['ring', 'page'], crowd: ['laugh', 'cheer'], underwater: ['bubbles'] };

// Games whose beats the music follows.
const BEATS = new Set(['dance', 'rhythm', 'stride']);
export const keepsBeat = G => !!G && (BEATS.has(G.name) || BEATS.has(G.constructor?.id));

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const gainOf = db => 10 ** (db / 20);
const PAD = 0.5;

export function placeOf(d) {
  const set = d.sc?.set;
  if (d.ambName) return d.ambName;
  const p = PLACE[set] || (d.w.indoor ? 'room' : 'street');
  if (!d.w.indoor && p !== 'underwater') {
    if (d.lookName === 'rain') return 'rain';
    if (d.lookName === 'night' && (p === 'street' || p === 'park')) return 'night';
  }
  return p;
}
export function floorOf(d) {
  if (d.me.gait === 'sneak') return 'stepsneak';
  if (d.w.wading) return 'stepwet';
  const f = FLOOR[d.sc?.set];
  if (!d.w.indoor && (d.lookName === 'rain' || d.ambName === 'rain')) return 'stepwet';
  return f || (d.w.indoor ? 'step' : 'stepout');
}

// How the score answers g.intensity.
export function shape(level, layered) {
  const v = clamp(level ?? 0.5), lo = clamp(v / 0.5), hi = clamp((v - 0.5) / 0.5);
  return {
    gain: v < 0.5 ? A.calmGain + (1 - A.calmGain) * lo : 1 + (A.pushGain - 1) * hi * (layered ? 0.5 : 1),
    tone: v < 0.5 ? A.calmToneHz * (A.openToneHz / A.calmToneHz) ** Math.sqrt(lo) : A.openToneHz,
    layer: layered ? clamp((v - A.layerOff) / (A.layerFull - A.layerOff)) : 0,
  };
}

// Where in a loop to start so that a beat of the music lands on `beatAt` (seconds on the game's clock, now at `now`).
export function lockOffset(pos, len, spb, now, beatAt) {
  const want = (((beatAt - now) % spb) + spb) % spb; // time until the game's next beat
  const have = (((-pos) % spb) + spb) % spb; // time until the music's next beat
  let d = have - want; if (d > spb / 2) d -= spb; if (d < -spb / 2) d += spb;
  return { drift: d, to: (((pos + d) % len) + len) % len };
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.last = {}; this.duck = false; this.stepT = 0; this.onReady = null; this.level = 0.5;
    this.lean = isLean(); this.kept = {};
    this.paused = false; this.fx = { tone: A.openToneHz, gain: 1 }; this.scatterT = 6; this.foot = 1;
    this.session = audioSession({ muted: prefs.muted, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = A.limitDb; comp.ratio.value = A.limitRatio; comp.knee.value = 8; comp.attack.value = 0.005; comp.release.value = 0.2; comp.connect(out);
    const bus = to => { const g = c.createGain(); g.connect(to); return g; };
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = Math.min(A.openToneHz, c.sampleRate / 2 - 100); this.tone.Q.value = 0.5; this.tone.connect(comp);
    this.under = bus(this.tone); this.music = bus(this.under);
    this.ambDuck = bus(comp); this.amb = bus(this.ambDuck);
    this.sfxDuck = bus(comp); this.sfx = bus(this.sfxDuck);
    this.voice = bus(comp);
    this.syn = new Synth(c, this.sfx);
    this.room = c.createGain(); this.room.gain.value = 0.08; this.spoken = c.createGain(); this.spoken.connect(this.voice);
    const rv = c.createConvolver(), rg = bus(this.voice); rv.buffer = this.syn.verb.buffer; rg.gain.value = 0.35; this.spoken.connect(this.room).connect(rv).connect(rg);
    this.apply(); if (this.want) this.score(this.want, this.inGame);
    this.preload();
    this.onReady?.();
  }
  async preload() {
    const q = [...FIRST.filter(n => SAMPLES.includes(n)), ...SAMPLES.filter(n => !FIRST.includes(n))];
    if (this.lean) this.shelf = new Shelf(this.syn.samples, n => this.bytes(`sfx/${n}.mp3`), b => decodeAudio(this.c, b));
    const next = async () => { while (q.length) {
      const n = q.shift();
      if (this.shelf) { await (CORE.has(n) ? this.shelf.want(n) : this.shelf.fetch(n)); continue; }
      const b = await this.load(`sfx/${n}.mp3`); if (b) this.syn.samples[n] = b; delete this.bufs[`sfx/${n}.mp3`];
    } };
    if (this.shelf && this.sc) this.ready(effectsIn(this.sc, this.d?.games));
    await Promise.all(Array.from({ length: A.loadAtOnce }, next));
  }
  set(p, v, sec) { p.setTargetAtTime(v, this.c.currentTime, sec); }
  apply() {
    this.session.mute(this.prefs.muted); if (!this.c) return;
    const p = this.prefs, k = this.duck ? A.duckInSec : A.duckOutSec;
    this.set(this.music.gain, p.music * A.musicGain, 0.1); this.set(this.sfx.gain, p.sfx * A.sfxBusGain, 0.05); this.set(this.amb.gain, p.sfx * A.ambGain, 0.1);
    this.set(this.voice.gain, p.voice * A.voiceGain, 0.05);
    this.set(this.ambDuck.gain, this.duck ? gainOf(-T.duckDb * A.ambDuckShare) : 1, k);
    this.set(this.sfxDuck.gain, this.duck ? gainOf(-A.sfxDuckDb) : 1, k);
    this.mix(k);
  }
  // The score's level and colour: ducking, intensity, pausing and what is on screen.
  mix(sec = A.toneSec) {
    if (!this.c) return;
    const s = shape(this.level, !!LAYERS[this.cur?.n]);
    let g = s.gain * this.fx.gain * (this.duck ? gainOf(-T.duckDb) : 1), f = Math.min(s.tone, this.fx.tone, this.duck ? A.duckToneHz : A.openToneHz);
    if (this.paused) { g *= A.pausedGain; f = Math.min(f, A.pausedToneHz); }
    this.set(this.under.gain, g, sec); this.set(this.tone.frequency, Math.min(f, this.c.sampleRate / 2 - 100), Math.min(sec, 0.3));
  }
  setDuck(d) { clearTimeout(this.duckT); if (d !== this.duck) { this.duck = d; this.apply(); } }
  // Lets the music back up unless another line follows at once.
  release() { clearTimeout(this.duckT); this.duckT = setTimeout(() => this.setDuck(false), A.duckHoldSec * 1000); }
  ready(names) { if (this.shelf) for (const n of names) this.shelf.want(n); }
  bytes(f) { return fetch(asset(f, 'music')).then(r => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }); }
  load(f) {
    if (this.bufs[f]) { const b = this.bufs[f]; delete this.bufs[f]; return (this.bufs[f] = b); }
    const kind = f.startsWith('music/') ? 'music/' : f.startsWith('sfx/amb-') ? 'sfx/amb-' : null;
    if (kind) {
      const id = k => k.replace(/(-hi)?\.mp3$/, ''), most = kind === 'music/' ? (this.lean ? A.leanTracks : A.keepTracks) : this.lean ? A.leanBeds : A.keepBeds;
      const old = [...new Set(Object.keys(this.bufs).filter(k => k.startsWith(kind)).map(id))].filter(k => k !== id(f));
      while (old.length >= most) { const o = old.shift(); delete this.bufs[o + '.mp3']; delete this.bufs[o + '-hi.mp3']; }
    }
    // Compressed copies of recent loops are cheap to keep, so a dropped loop comes back quickly.
    const get = this.kept[f] ? Promise.resolve(this.kept[f].slice(0)) : this.bytes(f).then(b => {
      if (kind && this.lean) { this.kept[f] = b.slice(0); const K = Object.keys(this.kept); while (K.length > A.leanKeptFiles) delete this.kept[K.shift()]; }
      return b;
    });
    return (this.bufs[f] = get.then(b => decodeAudio(this.c, b)).catch(() => { delete this.bufs[f]; return null; }));
  }

  // ------------------------------------------------------------ score
  looper(b, len, to, when, at = 0) {
    const s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = Math.min(b.duration, PAD + len);
    s.connect(to); s.start(when, PAD + at); return s;
  }
  // Seconds into the loop.
  pos(m = this.cur) { return m ? ((((this.c.currentTime - m.t0) * m.rate) % m.len) + m.len) % m.len : 0; }
  start(m, at, when = this.c.currentTime) {
    m.t0 = when - at / m.rate;
    m.s = this.looper(m.b, m.len, m.g, when, at); m.s.playbackRate.value = m.rate;
    m.h = m.hb ? this.looper(m.hb, m.len, m.hg, when, at) : null; if (m.h) m.h.playbackRate.value = m.rate;
  }
  halt(m, when) { for (const s of [m.s, m.h]) try { s?.stop(when); } catch { /* ended */ } }
  async score(n, inGame = false) {
    n = n || null;
    if (!inGame) { this.inGame = false; this.d = null; this.mood = null; if (this.paused || this.level !== 0.5) { this.paused = false; this.level = 0.5; this.mix(0.2); this.layer(); } }
    if (n === this.want && (this.cur || this.loading === n || !n)) return;
    this.want = n; if (!this.c || (this.cur?.n || null) === n) return;
    if (this.cur) { const o = this.cur; this.set(o.g.gain, 0, T.musicFadeSec / 3); this.halt(o, this.c.currentTime + T.musicFadeSec * 2); this.cur = null; }
    if (!n || !TRACKS[n]) return;
    this.loading = n;
    const [b, hb] = await Promise.all([this.load(`music/${n}.mp3`), LAYERS[n] ? this.load(`music/${n}-hi.mp3`) : null]);
    if (this.loading === n) this.loading = null;
    if (!b || this.want !== n || this.cur) return;
    const g = this.c.createGain(), hg = this.c.createGain(); g.gain.value = 0; hg.gain.value = 0; g.connect(this.music); hg.connect(g);
    const m = this.cur = { n, b, hb, g, hg, len: TRACKS[n], spb: 60 / (TEMPO[n] || 120), rate: 1, up: false, lay: 0 };
    this.start(m, 0); g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 4);
    this.mix(0.2); this.layer();
  }
  // 0..1, how hard the music should push.
  intensity(v) {
    v = clamp(v ?? 0.5); if (Math.abs(v - this.level) < 0.02) return;
    this.level = v; this.mix(); this.layer();
  }
  // The extra layer enters on the next beat and leaves gently.
  layer() {
    const m = this.cur; if (!m?.h) return;
    const up = m.up ? this.level > A.layerOff : this.level >= A.layerOn, to = up ? Math.max(0.5, shape(this.level, true).layer) * LAYERS[m.n] : 0;
    if (up === m.up && Math.abs(to - m.lay) < 0.08 * LAYERS[m.n]) return;
    const t = this.c.currentTime, p = m.hg.gain, wait = up && !m.up ? (m.spb - (this.pos(m) % m.spb)) % m.spb : 0;
    p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(to, t + wait, up ? A.layerInSec : A.layerOutSec / 3);
    m.up = up; m.lay = to;
  }
  // Keeps the beats of the music on those of a rhythm game.
  lock(G, d) {
    const m = this.cur, list = G?.list;
    if (!m || !Array.isArray(list) || !list.length || typeof list[0].t !== 'number' || d.talk || d.choice || d.frozen || G.over) return;
    const speed = d.ch?.live ? 1 : this.prefs.speed || 1;
    const spb = G.spb || (list.length > 1 ? (list[1].t - list[0].t) / (G.o?.gap || 1) : m.spb); // game seconds per beat
    if (!(spb > 0.15)) return;
    let k = spb / m.spb; while (k > 1.41) k /= 2; while (k < 0.71) k *= 2;
    const rate = speed / k; // music seconds per real second
    if (Math.abs(rate - 1) > A.lockMaxStretch) return;
    const per = rate / speed, grid = Math.max(spb * per, m.spb); // in music seconds
    const now = this.c.currentTime, lag = Math.min(this.c.outputLatency || this.c.baseLatency || 0, 0.1);
    // Wait until the game's clock runs steadily against the audio clock.
    const off = now - G.t / speed;
    if (m.locked !== G) { m.locked = G; m.lockT = -9; m.jumps = 0; m.clock = null; m.since = now; m.avg = null; }
    if (m.clock === null || Math.abs(off - m.clock) > A.lockSteadySec) { m.clock = off; m.since = now; m.avg = null; return; }
    const heard = this.pos(m) - lag * m.rate, { drift, to } = lockOffset(heard, m.len, grid, G.t * per, list[0].t * per);
    m.avg = m.avg === null || Math.abs(drift - m.avg) > grid / 2 ? drift : m.avg + (drift - m.avg) * 0.15;
    if (now - m.since < A.lockSettleSec) return;
    if (Math.abs(rate - (m.base || 1)) < 1e-3 && Math.abs(m.avg) < (m.jumps ? A.lockJumpSec : A.lockSlackSec)) {
      // Small drift is eased out.
      const nudge = Math.abs(m.avg) < A.lockSlackSec / 2 ? 0 : clamp(m.avg / A.lockEaseSec, -A.lockNudge, A.lockNudge);
      if (Math.abs(rate * (1 + nudge) - m.rate) > 0.002 || (!nudge && m.rate !== rate)) this.pace(m, rate * (1 + nudge));
      m.base = rate; return;
    }
    if (now - m.lockT < A.lockGapSec * (1 + m.jumps)) return;
    m.lockT = now; m.jumps++; m.avg = null;
    const t = now + 0.03;
    this.halt(m, t); m.rate = m.base = rate; this.start(m, (to + (lag + 0.03) * rate) % m.len, t);
    const g = m.g.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0.2, t); g.linearRampToValueAtTime(1, t + A.lockFadeSec * 3);
  }
  pace(m, rate) {
    const p = this.pos(m); m.rate = rate; m.t0 = this.c.currentTime - p / rate;
    m.s.playbackRate.value = rate; if (m.h) m.h.playbackRate.value = rate;
  }
  unlock() {
    const m = this.cur; if (!m) return;
    m.locked = null; m.base = 1; if (m.rate !== 1) this.pace(m, 1);
  }

  // ------------------------------------------------------------ ambience
  async bed(n) {
    n = LOOPS[n] ? n : null; if (n === (this.bedWant || null)) return;
    this.bedWant = n;
    if (this.air) { const o = this.air; this.set(o.g.gain, 0, A.ambFadeSec / 3); o.s.stop(this.c.currentTime + A.ambFadeSec * 2); this.air = null; }
    if (!n) return;
    const b = await this.load(`sfx/amb-${n}.mp3`); if (!b || this.bedWant !== n || this.air) return;
    const g = this.c.createGain(); g.gain.value = 0; g.connect(this.amb); this.set(g.gain, 1, A.ambFadeSec / 3);
    this.air = { n, g, s: this.looper(b, LOOPS[n], g, this.c.currentTime, Math.random() * LOOPS[n]) };
  }

  // ------------------------------------------------------------ effects
  play(name, v = 1, r = 1, pan = 0) {
    if (!this.syn || this.prefs.muted || !name) return;
    const t = this.c.currentTime; if (t - (this.last[name] ?? -9) < A.repeatSec) return; this.last[name] = t;
    const rate = (r ?? 1) * (STEADY.has(name) ? 1 : 1 + (Math.random() - 0.5) * 2 * T.pitchJitter);
    if (this.shelf && !this.syn.samples[name]) {
      this.shelf.want(name).then(b => { if (b && this.c.currentTime - t < A.lateSec && !this.prefs.muted) this.syn.play(name, this.c.currentTime, v ?? 1, rate, pan); });
      return;
    }
    this.shelf?.touch(name);
    this.syn.play(name, t, v ?? 1, rate, pan);
  }
  handle(e, x) {
    if (e === 'sfx') this.play(x.name, x.v, x.r);
    else if (e === 'scene') { this.mood = x?.music || null; this.sc = x; this.primed = null; if (x?.music && TRACKS[x.music]) { this.load(`music/${x.music}.mp3`); if (LAYERS[x.music]) this.load(`music/${x.music}-hi.mp3`); } }
    else if (e === 'game') { if (this.shelf) this.ready(effectsOf(x?.constructor)); }
    else if (e === 'gameEnd') this.unlock();
    else if (EVENTS[e]) {
      if (e === 'won' && x?.skipped) return;
      if ((e === 'won' || e === 'end') && this.grave(e === 'end')) return; // no jingle over grief
      this.play(EVENTS[e], A.eventGain);
    }
  }

  grave(ending = false) {
    const d = this.d;
    if (d?.sc?.solemn === false) return false;
    return SOMBRE.has(this.want || this.mood) || isSolemn(d) || (ending && GRAVE.has(d?.ch?.id));
  }

  update(d, dt) {
    if (!this.c) return;
    const on = d && d.mode !== 'load' && d.mode !== 'idle';
    if (!on) {
      this.bed(null);
      const p = !d && !!this.cur && this.inGame; // menus over a running game
      if (p !== this.paused) { this.paused = p; this.mix(0.15); }
      if (!d && (this.fx.tone !== A.openToneHz || this.fx.gain !== 1)) { this.fx = { tone: A.openToneHz, gain: 1 }; this.mix(0.2); }
      return;
    }
    this.inGame = true; this.d = d; if (this.paused) { this.paused = false; this.mix(0.15); }
    if ((d.musicName || null) !== (this.want || null) || (d.musicName && !this.cur && !this.loading && (this.retryT = (this.retryT || 0) - dt) < 0)) { this.retryT = 5; this.score(d.musicName, true); }
    this.intensity(d.intensity); if (d.musicName) this.mood = d.musicName;
    const place = placeOf(d); this.bed(place);
    if (this.shelf && this.primed !== d.sc) { this.primed = this.sc = d.sc; this.ready([floorOf(d), ...effectsIn(d.sc, d.games)]); }
    const beat = keepsBeat(d.game); if (beat) this.lock(d.game, d);

    // what is on screen colours the sound
    const G = d.grades || {}; let tone = A.openToneHz, gain = 1;
    if (d.frozen) { tone = A.freezeToneHz; gain = A.freezeGain; }
    else {
      if (G.underwater > 0.05) tone = Math.min(tone, A.openToneHz * (A.waterToneHz / A.openToneHz) ** clamp(G.underwater));
      const haze = clamp((Math.max(G.haze || 0, G.drunk || 0) - A.hazeFrom) / (1 - A.hazeFrom)); if (haze > 0.02) tone = Math.min(tone, A.openToneHz * (A.hazeToneHz / A.openToneHz) ** haze);
      if (d.slowT > 0 && d.scaleT < 0.8) tone = Math.min(tone, A.slowToneHz);
    }
    if (d.mode === 'fail') gain *= 0.5;
    if (Math.abs(Math.log(tone / this.fx.tone)) > 0.1 || Math.abs(gain - this.fx.gain) > 0.05) { this.fx = { tone, gain }; this.mix(d.frozen ? 0.03 : 0.2); }

    const set = d.sc?.set;
    if (set !== this.set_) { this.set_ = set; const r = +(ROOMY[set] || (d.w.indoor ? 0.1 : 0.03)); this.set(this.room.gain, r, 0.3); this.set(this.syn.send.gain, r * 1.4, 0.3); }

    const extra = SCATTER[place];
    if (extra && this.air && d.mode === 'play' && !this.grave(true) && (this.scatterT -= dt) < 0) {
      this.scatterT = A.scatterMinSec + Math.random() * (A.scatterMaxSec - A.scatterMinSec);
      if (!d.talk) this.play(extra[Math.floor(Math.random() * extra.length)], A.scatterGain, 0.95 + Math.random() * 0.1, Math.random() * 1.4 - 0.7);
    }

    const b = d.me?.b;
    if (b && b.speed > 0.8 && (d.roam || d.game) && !beat && !b.free && !d.frozen && d.mode === 'play' && place !== 'underwater') {
      this.stepT -= dt * b.speed;
      if (this.stepT <= 0) {
        const run = b.speed > A.runMps; this.stepT = run ? A.strideRunM : A.strideWalkM; this.foot = -this.foot;
        this.play(floorOf(d), run ? A.stepRunGain : A.stepGain, 1, this.foot * 0.12);
      }
    }
  }
}
