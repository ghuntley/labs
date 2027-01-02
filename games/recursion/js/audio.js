// Live audio: the session, the score, effects and the spoken lines.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { T } from '../core/tuning.js';

const REV = '9226ccbc'; // content hash, set by tests/recursion/stamp.mjs
export const voiceUrl = (ch, ext) => new URL(`../assets/voice/ch${ch}.${ext}?v=${REV}`, import.meta.url).href;
export const CAPTIONS = { ding: 'Elevator chime', thud: 'A thud', phone: 'Phone ringing', buzz: 'Phone buzzing', tone: 'A pure tone', cheer: 'Cheering', hangup: 'The line goes dead', gate: 'A gate grinds open', knock: 'Knocking', door: 'A door closes', carby: 'A car roars past', thunder: 'Thunder', pound: 'Pounding on the door', crash: 'A crash', flare: 'A burst of light', boom: 'Distant blast', heli: 'Helicopter approaching', alarm: 'Alarm', rumble: 'Rumbling', click: 'Click' };
const CMD = { shift: 'shift', deja: 'deja', freeze: 'freeze', flash: 'flash', warp: 'warp', dark: 'dark', holo: 'holo', color: 'color', shake: 'rumble' };
const EV = { right: 'right', wrong: 'wrong', late: 'wrong', fake: 'wrong', bit: 'bit', spark: 'spark', pick: 'pick', hit: 'hit', near: 'near', boost: 'boost', beat: 'beat', slip: 'slip', noticed: 'noticed', caught: 'fail', rewind: 'rewind' };

export async function fetchVoices(ch) {
  const get = async ext => { const r = await fetch(voiceUrl(ch, ext)); if (!r.ok) throw new Error(`voices ${ch}: ${r.status}`); return r; };
  const [index, bin] = await Promise.all([get('json').then(r => r.json()), get('bin').then(r => r.arrayBuffer())]);
  return { index, bin };
}
export const decodeClip = (ctx, pack, id) => new Promise((ok, no) => { const [o, n] = pack.index[id]; const p = ctx.decodeAudioData(pack.bin.slice(o, o + n), ok, no); p?.catch?.(no); });
export function mouthAt(env, t) {
  const i = Math.floor((t + 0.04) * 25); if (i < 0 || i >= env.length) return { open: 0, wide: 0.3 };
  const f = (t + 0.04) * 25 - i, a = (env.charCodeAt(i) - 97) / 25, b = i + 1 < env.length ? (env.charCodeAt(i + 1) - 97) / 25 : 0;
  return { open: a + (b - a) * f, wide: 0.3 + 0.4 * Math.abs(Math.sin(i * 0.7)) };
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.syn = null; this.mood = null; this.amb = null; this.last = {}; this.stepT = 0;
    this.packs = new Map(); this.ch = -1; this.cur = null; this.played = 0; this.paused = false; this.ducked = false; this.hold = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => {
      this.syn = new Synth(ctx, out); this.vbox = ctx.createGain(); this.vbox.connect(out);
      this.apply(); this.syn.setMood(this.mood); this.syn.setAmb(this.amb);
    } });
  }
  get ctx() { return this.syn?.c; }
  get voiced() { return !!this.ctx && this.prefs.voice > 0 && !this.prefs.muted && !this.noVoice; }
  apply() {
    this.session.mute(this.prefs.muted); if (!this.syn) return;
    this.syn.music.gain.value = this.prefs.music * 0.8; this.syn.sfx.gain.value = this.prefs.sfx * 0.9; this.syn.amb.gain.value = this.prefs.sfx * 0.6;
    this.vbox.gain.value = this.prefs.voice * 1.2; if (!this.voiced) this.stop();
  }
  setMood(m) { this.mood = m; this.syn?.setMood(m); }
  setAmb(a) { this.amb = a; this.syn?.setAmb(a); }
  play(n, o) {
    if (!this.syn || this.prefs.muted) return; const t = this.ctx.currentTime;
    if (t - (this.last[n] ?? -1) < 0.05) return; this.last[n] = t;
    try { this.syn.fx(n, o); } catch { /* audio is optional */ }
  }

  // ------------------------------------------------------------ voices
  load(ch) {
    if (this.noVoice) return Promise.resolve(null);
    let p = this.packs.get(ch);
    if (!p || (p.failed && performance.now() - p.failed > 10000)) {
      p = { pack: null, failed: 0 }; this.packs.set(ch, p);
      p.job = fetchVoices(ch).catch(() => new Promise(r => setTimeout(r, 700)).then(() => fetchVoices(ch))).then(k => (p.pack = k), () => { p.failed = performance.now(); return null; });
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== ch && k !== this.ch && k !== 0) this.packs.delete(k);
    }
    return p.job;
  }
  enter(ch) { this.ch = ch; return this.load(ch); }
  get state() { const p = this.packs.get(this.ch); return !p ? 'none' : p.pack ? 'ready' : p.failed ? 'failed' : 'loading'; }
  sec(line) { return this.voiced ? this.packs.get(this.ch)?.pack?.index[line.v]?.[2] || 0 : 0; }
  say(line) {
    this.stop(); if (!this.voiced || !line?.v) return;
    const c = this.cur = { line, st: 'wait', pos: 0, waited: 0, after: 0 };
    this.load(this.ch).then(async pack => {
      if (this.cur !== c) return;
      if (!pack?.index[line.v]) { c.st = 'none'; return; }
      c.env = pack.index[line.v][3];
      try { c.buf = await decodeClip(this.ctx, pack, line.v); } catch { c.st = 'none'; return; }
      if (this.cur !== c || c.st !== 'wait') return;
      c.st = 'ready'; if (!this.paused) this.start(c);
    });
  }
  start(c) {
    const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = c.buf; s.connect(g); g.connect(this.vbox); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015);
    s.start(t, c.pos); Object.assign(c, { src: s, g, t0: t - c.pos, st: 'play' }); if (!c.pos) this.played++;
    s.onended = () => { if (c.src === s) { c.src = null; c.st = 'done'; c.pos = c.buf.duration; } };
  }
  cut(c) { if (!c?.src) return; const t = this.ctx.currentTime, s = c.src; c.src = null; c.pos = Math.max(0, t - c.t0); c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.02); s.stop(t + 0.12); }
  stop() { this.cut(this.cur); this.cur = null; }
  pause(on) {
    if (on === this.paused) return; this.paused = on; const c = this.cur;
    if (on && c?.st === 'play') { this.cut(c); c.st = 'ready'; } else if (!on && c?.st === 'ready') this.start(c);
  }
  // Seconds left on this line's voice, or null when it has none.
  left(line) {
    const c = this.cur; if (!c || c.line !== line || c.st === 'none') return null;
    if (c.st === 'done') return -c.after; if (c.st === 'play') return Math.max(0.02, c.buf.duration - (this.ctx.currentTime - c.t0));
    return 1;
  }
  get speaking() { return this.cur?.st === 'play'; }
  // The line being spoken and how many seconds into it the voice is.
  get voice() { const c = this.cur; return c?.st === 'play' ? { id: c.line.v, t: this.ctx.currentTime - c.t0 } : null; }
  get mouth() { const c = this.cur; return c?.st === 'play' ? mouthAt(c.env, this.ctx.currentTime - c.t0) : null; }

  update(dt, speed = 0, level = 0.6) {
    if (!this.syn) return; const S = this.syn, c = this.cur;
    S.level += (level - S.level) * Math.min(1, dt * 2); S.schedule(S.c.currentTime + 0.25);
    if (speed > 1) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 1.4; this.play('step'); } }
    if (c && !this.paused) {
      if (c.st === 'done') c.after += dt;
      if (c.st === 'wait' && (c.waited += dt) > T.voiceWaitSec) c.st = 'none';
      if (c.st === 'play' && this.ctx.state !== 'running' && (c.stall = (c.stall || 0) + dt) > 1.5) { this.cut(c); c.st = 'none'; }
    }
    this.hold = this.speaking ? 0.6 : this.hold - dt; const duck = this.hold > 0;
    if (duck !== this.ducked) { this.ducked = duck; S.speakOver(duck, { music: T.voiceDuckMusic, sfx: T.voiceDuckFx, amb: T.voiceDuckFx }, duck ? 0.1 : T.duckReleaseSec); }
  }
  event(e) {
    const P = (n, o) => this.play(n, o);
    switch (e.type) {
      case 'say': case 'cue': case 'ask': this.say(e.line); break;
      case 'hush': case 'scene': this.stop(); break;
      case 'chose': P('use'); break;
      case 'use': if (e.s.kind !== 'go') P(e.s.clue ? 'clue' : 'use'); break;
      case 'echo': P('echo', { on: e.on }); break;
      case 'cmd': if (e.c === 'sfx') P(e.a[0]); else if (CMD[e.c]) P(CMD[e.c]); break;
      case 'game': if (e.eng.kind === 'map') P('enter'); break;
      case 'ev': if (EV[e.e.type]) P(EV[e.e.type], { i: e.e.n || 0 }); break;
      case 'gameEnd': if (e.score) P('done'); break;
      case 'end': P('chapter'); break;
      case 'found': P('use', { v: e.mine ? 1 : 0.5 }); break;
      case 'compared': P(e.diff >= 0 ? 'clue' : 'pick'); break;
      case 'wrong': P('wrong'); break;
      case 'deny': P('deny'); break;
      case 'over': P(e.won ? 'done' : 'fail'); break;
    }
  }
}
