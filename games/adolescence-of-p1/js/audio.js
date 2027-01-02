// Live audio: the session, the mix, and recorded voices loaded one chapter at a time.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { T } from '../core/tuning.js';

export const CAPTIONS = { clack: 'Typewriter clatters', thud: 'Thud', reset: 'Machine resets', spinup: 'Machinery spins up', hush: 'Silence falls', powerdown: 'Power dies', alarm: 'Alarm', unlock: 'Lock opens', buzzer: 'Buzzer', clunk: 'Clunk', phone: 'Telephone rings', printer: 'Printer chatters', splash: 'Splash', glitch: 'Electronic noise', bang: 'Loud bang', static: 'Radio static', click: 'Two clicks', lock: 'Lock snaps shut', boom: 'Explosion', snap: 'Something snaps' };

const REV = 'a6254515'; // content hash, set by tests/adolescence-of-p1/stamp.mjs
const url = f => new URL(`../assets/voice/${f}?v=${REV}`, import.meta.url).href;
export const ENV_HZ = 25;
const DUCK = { music: T.duckMusic, sfx: T.duckSfx, amb: T.duckAmb };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.syn = null; this.mood = null; this.amb = null; this.last = {}; this.stepT = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => {
      this.ctx = ctx; this.syn = new Synth(ctx, out); this.vox = ctx.createGain(); this.vox.connect(out);
      this.apply(); this.syn.setMood(this.mood); this.syn.setAmb(this.amb);
    } });
  }
  apply() { this.session.mute(this.prefs.muted); if (!this.syn) return; this.syn.music.gain.value = this.prefs.music * 0.6; this.syn.sfx.gain.value = this.prefs.sfx * 0.8; this.syn.amb.gain.value = this.prefs.sfx * 0.5; this.vox.gain.value = this.prefs.voice * T.voiceGain; }
  setMood(m) { this.mood = m; this.syn?.setMood(m); }
  setAmb(a) { this.amb = a; this.syn?.setAmb(a); }
  play(n, o) {
    if (!this.syn || this.prefs.muted) return; const t = this.syn.c.currentTime;
    if (t - (this.last[n] ?? -1) < (n === 'refuse' || n === 'alert' ? 0.3 : 0.04)) return; this.last[n] = t;
    try { this.syn.fx(n, o); } catch { /* audio is optional */ }
  }
  cue(e) { this.play(e.type === 'lostRound' ? 'lose' : e.type === 'won' ? 'win' : e.type === 'phase' ? 'round' : e.type, { n: e.n ?? e.i ?? e.lane ?? 0, gold: e.gold, target: e.target, perfect: e.perfect, who: e.who, w: e.w, v: e.big ? 1.3 : 1 }); }
  update(dt, level = 0.6, speed = 0) {
    if (!this.syn) return; this.syn.level += (level - this.syn.level) * Math.min(1, dt * 2);
    this.syn.schedule(this.syn.c.currentTime + 0.25);
    if (speed > 1) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 1.4; this.play('step'); } }
  }
}

export class Voices {
  constructor(sound, prefs) { this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.cache = new Map(); this.pack = null; this.cur = null; this.state = 'none'; this.played = 0; this.off = false; this.quiet = 9; }
  get on() { return !this.off && !this.prefs.muted && this.prefs.voice > 0 && !!this.sound.ctx; }
  // A chapter's clips arrive in reading order, so its first lines can play before the rest is here.
  load(n) {
    if (!this.packs.has(n)) this.packs.set(n, this.fetchPack(n).catch(() => { this.packs.delete(n); return null; }));
    for (const k of this.packs.keys()) if (this.packs.size > 2 && k !== n && k !== this.pack?.n) this.packs.delete(k);
    return this.packs.get(n);
  }
  async fetchPack(n) {
    const get = f => fetch(url(f)).then(r => { if (!r.ok) throw new Error(f); return r; });
    const [index, res] = await Promise.all([get(`ch${n}.json`).then(r => r.json()), get(`ch${n}.bin`)]);
    const size = Object.values(index).reduce((m, e) => Math.max(m, e[0] + e[1]), 0);
    const p = { n, index, data: new Uint8Array(size), got: 0, over: false, waits: [] };
    const more = () => { p.waits = p.waits.filter(([end, done]) => { if (p.got < end && !p.over) return true; done(p.got >= end); return false; }); };
    p.when = end => (p.got >= end ? Promise.resolve(true) : p.over ? Promise.resolve(false) : new Promise(done => p.waits.push([end, done])));
    const put = c => { p.data.set(c.subarray(0, size - p.got), p.got); p.got = Math.min(size, p.got + c.length); more(); };
    p.done = (async () => {
      try {
        if (res.body?.getReader) { const r = res.body.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; put(value); } }
        else put(new Uint8Array(await res.arrayBuffer()));
      } catch { /* keep what arrived */ }
      p.over = true; more(); if (p.got < size) this.packs.delete(n);
    })();
    return p;
  }
  async enter(n) {
    if (this.off || this.prefs.voice <= 0) { this.state = 'none'; return false; }
    this.want = n;
    if (this.pack?.n === n && !(this.pack.over && this.pack.got < this.pack.data.length)) { this.state = 'ready'; return true; }
    this.state = 'loading';
    const p = await this.load(n);
    if (this.want !== n) return false;
    this.pack = p; this.cache.clear(); this.state = p ? 'ready' : 'failed';
    if (this.cur && !this.cur.buf) this.begin(this.cur);
    return !!p;
  }
  len(l) { return this.on && l ? this.pack?.index[l.v]?.[2] || 0 : 0; }
  decode(v) {
    const p = this.pack, e = p?.index[v], c = this.sound.ctx; if (!e || !c) return Promise.resolve(null);
    if (!this.cache.has(v)) {
      this.cache.set(v, p.when(e[0] + e[1]).then(ok => ok && new Promise((res, rej) => { const q = c.decodeAudioData(p.data.slice(e[0], e[0] + e[1]).buffer, res, rej); q?.then?.(res, rej); })).then(b => b || null).catch(() => null));
      if (this.cache.size > 10) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(v);
  }
  warm(l) { if (l?.v && this.on) this.decode(l.v); }
  play(l, lead = 0.05) {
    this.stop();
    if (!this.on || !l?.v) return false;
    if (!this.pack?.index[l.v] && this.state !== 'loading') return false;
    const cur = this.cur = { l, lead, pos: 0, st: 'wait', waited: 0, after: 0 };
    if (this.pack?.index[l.v]) this.begin(cur);
    return true;
  }
  begin(cur) {
    this.decode(cur.l.v).then(buf => {
      if (this.cur !== cur || cur.st !== 'wait') return;
      if (!buf) { cur.st = 'none'; return; }
      cur.buf = buf; cur.st = 'ready'; if (!this.paused) this.start(cur);
    });
  }
  start(cur) {
    const c = this.sound.ctx, s = cur.src = c.createBufferSource(), g = cur.g = c.createGain();
    s.buffer = cur.buf; s.connect(g); g.connect(this.sound.vox);
    const at = c.currentTime + (cur.pos ? 0.02 : cur.lead); cur.t0 = at - cur.pos; cur.st = 'play';
    s.start(at, Math.min(cur.pos, cur.buf.duration));
    s.onended = () => { if (cur.src === s && cur.st === 'play') { cur.st = 'done'; cur.pos = cur.buf.duration; } };
    if (!cur.counted) { cur.counted = true; this.played++; }
  }
  cut(cur) {
    if (!cur?.src || cur.st !== 'play') return; const c = this.sound.ctx, t = c.currentTime, s = cur.src;
    cur.pos = Math.max(0, t - cur.t0); cur.src = null;
    cur.g.gain.setTargetAtTime(0, t, T.voiceFadeSec / 3); try { s.stop(t + T.voiceFadeSec * 2); } catch { /* over */ }
  }
  stop() { this.cut(this.cur); this.cur = null; }
  pause() { this.paused = true; const c = this.cur; if (c?.st === 'play') { this.cut(c); c.st = 'ready'; } }
  resume() { this.paused = false; if (this.cur?.st === 'ready') this.start(this.cur); }
  get speaking() { return this.cur?.st === 'play' && this.sound.ctx.currentTime >= this.cur.t0; }
  get pos() { const c = this.cur; return !c ? 0 : c.st === 'play' ? Math.max(0, this.sound.ctx.currentTime - c.t0) : c.pos; }
  get mouth() {
    if (!this.speaking) return null; const env = this.pack?.index[this.cur.l.v]?.[3]; if (!env) return null;
    const x = this.pos * ENV_HZ, i = Math.floor(x); if (i >= env.length) return 0;
    const a = (env.charCodeAt(i) - 97) / 25, b = i + 1 < env.length ? (env.charCodeAt(i + 1) - 97) / 25 : 0; return a + (b - a) * (x - i);
  }
  // When, on the line's own clock, play may move on. undefined leaves it to reading time.
  hold(l, lineT) {
    const c = this.cur; if (!c || c.l !== l || c.st === 'none' || !this.on) return undefined;
    if (c.st === 'done') return Math.max(T.voiceMinSec, lineT - c.after + T.voiceGapSec);
    if (c.st === 'play') return lineT + Math.max(0.05, c.buf.duration - this.pos) + T.voiceGapSec;
    return Infinity;
  }
  update(dt) {
    const c = this.cur;
    if (c && !this.paused) {
      if (c.st === 'done') c.after += dt;
      if ((c.st === 'wait' || c.st === 'ready') && (c.waited += dt) > T.voiceWaitSec) c.st = 'none';
      if (c.st === 'wait' && this.state !== 'loading' && !this.pack?.index[c.l.v]) c.st = 'none';
      // a suspended context never ends a clip
      if (c.st === 'play' && this.sound.ctx.state !== 'running' && (c.stall = (c.stall || 0) + dt) > 1.5) { this.cut(c); c.st = 'none'; }
    }
    this.quiet = c && (c.st === 'play' || (c.st === 'wait' && this.ducked)) && !this.paused ? 0 : this.quiet + dt;
    const on = this.quiet < T.duckHoldSec;
    if (on !== !!this.ducked && this.sound.syn) { this.ducked = on; this.sound.syn.speakOver(on, DUCK, on ? T.duckInSec : T.duckOutSec); }
  }
}
