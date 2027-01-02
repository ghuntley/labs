// Live sound: effects, the hymn player, drones and ambience.
import { audioSession } from '../../audio-session.js';
import { makeBus, playSfx, note, arrange, ambience, hall, sungSpans } from './synth.js';
import { sequence, ona2freq } from '../core/music.js';
import { SONGS, HYMNS } from '../core/data/hymns.js';
import { T } from '../core/tuning.js';
import { hashStr } from '../core/util.js';

const MOOD = { action: { inst: 'brass', drums: .8 }, speed: { inst: 'brass', drums: .7 }, explore: { inst: 'flute', drums: 0 }, arcade: { inst: 'harp', drums: .4 }, physics: { inst: 'bell', drums: 0 }, board: { inst: 'reed', drums: 0 }, apps: { inst: 'harp', drums: 0 }, egypt: { inst: 'reed', drums: .35 }, core: { inst: 'harp', drums: 0 } };

export function songFor(id, key, cat) {
  const mood = MOOD[cat] || MOOD.core;
  if (key && SONGS[key]) return { seq: sequence([[SONGS[key][1]]], SONGS[key][0]), ...mood, name: key };
  const pool = HYMNS.filter(h => h[1] >= 7), h = pool[hashStr(id) % pool.length];
  return { seq: sequence(h[4], h[3]), ...mood, name: h[0] };
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.B = null; this.last = {}; this.streak = 0; this.streakT = 0; this.track = null; this.want = null; this.ambKind = ''; this.fg = null;
    this.session = audioSession({ gain: .9, muted: !!prefs.muted, connect: (ctx, out) => { this.B = makeBus(ctx, out); this.apply(); if (this.want) this.bg(this.want); if (this.ambKind) { const k = this.ambKind; this.ambKind = ''; this.ambience(k); } setInterval(() => this.pump(), 60); } });
  }
  get style() { return this.prefs.speaker || this.prefs.classic ? 'speaker' : 'temple'; }
  apply() {
    this.session.mute(!!this.prefs.muted); if (!this.B) return;
    const t = this.B.ctx.currentTime; for (const [g, v] of this.levels()) { g.gain.cancelScheduledValues(t); g.gain.value = v; }
    if (this.fgG) this.fgG.gain.value = Math.max(.5, this.prefs.music) * (this.ducked ? T.voiceDuck : 1);
    if (this.vG) this.vG.gain.value = 1.1 * (this.prefs.voice ?? 1);
  }
  sfx(n, v = 1) {
    const B = this.B; if (!B || this.prefs.muted || B.ctx.state !== 'running') return;
    const t = B.ctx.currentTime; if (t - (this.last[n] ?? -1) < .045) return; this.last[n] = t;
    if (n === 'pick') { this.streak = t - this.streakT < T.streakResetSec * 2 ? this.streak + 1 : 0; this.streakT = t; }
    playSfx(B, n, t, v, this.streak);
  }
  note(ona, d = .25, inst = 'harp', v = 1) { if (this.B && !this.prefs.muted) note(this.B, this.front(), this.B.ctx.currentTime, ona, d, this.style, v, inst); }
  front() { if (!this.fgG) { this.fgG = this.B.ctx.createGain(); this.fgG.gain.value = Math.max(.5, this.prefs.music) * (this.ducked ? T.voiceDuck : 1); this.fgG.connect(this.B.master); } return this.fgG; }
  voiceBus() { if (!this.vG) { this.vG = this.B.ctx.createGain(); this.vG.gain.value = 1.1 * (this.prefs.voice ?? 1); this.vG.connect(this.B.master); } return this.vG; }
  /** Lower music and ambience under speech. */
  duck(on) { if (!!this.ducked === on) return; this.ducked = on; const B = this.B; if (!B) return; for (const [g, v] of this.levels()) g.gain.setTargetAtTime(v, B.ctx.currentTime, on ? .08 : .4); this.fgG?.gain.setTargetAtTime(Math.max(.5, this.prefs.music) * (on ? T.voiceDuck : 1), B.ctx.currentTime, on ? .08 : .4); }
  levels() { const B = this.B, d = this.ducked, P = this.prefs; return [[B.sfx, .8 * P.sfx * (d ? T.voiceDuckSfx : 1)], [B.music, .6 * P.music * (d ? T.voiceDuck : 1)], [B.amb, .5 * P.sfx * (d ? .6 : 1)]]; }
  /** A held tone in Hz; 0 stops it. */
  tone(hz, ch = 'drone', v = .05) {
    const B = this.B; if (!B) return; this.tones ||= {}; let o = this.tones[ch];
    if (!o) { if (!hz) return; const s = B.ctx.createOscillator(), g = B.ctx.createGain(), f = B.ctx.createBiquadFilter(); s.type = ch === 'pc' ? 'square' : 'sawtooth'; f.type = 'lowpass'; f.frequency.value = ch === 'pc' ? 4000 : 500; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(ch === 'pc' ? this.front() : B.sfx); s.start(); o = this.tones[ch] = { s, g }; }
    if (o.hz === hz) return; o.hz = hz; const t = B.ctx.currentTime;
    if (hz) o.s.frequency.setTargetAtTime(hz, t, ch === 'pc' ? .001 : .05);
    o.g.gain.setTargetAtTime(hz ? v : 0, t, .01);
  }
  ona(o) { this.tone(ona2freq(o), 'pc', .06); }
  ambience(kind) {
    if (kind === this.ambKind) return; this.ambKind = kind; if (!this.B) return;
    this.amb?.stop(this.B.ctx.currentTime); this.amb = kind ? ambience(this.B, kind, this.B.ctx.currentTime) : null;
  }
  make(seq, opt, dest, loop) {
    const B = this.B, g = B.ctx.createGain(); g.connect(dest);
    return { seq, ev: arrange(seq, { style: this.style, ...opt }), i: 0, t0: B.ctx.currentTime + .08, g, loop, gap: loop ? 1.5 : 0 };
  }
  kill(tr) {
    if (!tr?.g) return; const t = this.B.ctx.currentTime; tr.g.gain.setTargetAtTime(0, t, .08); setTimeout(() => tr.g.disconnect(), 600);
    if (tr.vox) { const { src, g } = tr.vox; g.gain.setTargetAtTime(0, t, .06); try { src.stop(t + .5); } catch { /* over */ } setTimeout(() => g.disconnect(), 700); }
  }
  /** Start a vocal on the same clock as its accompaniment. */
  sing(tr, buf, lead) {
    const B = this.B, src = B.ctx.createBufferSource(), g = B.ctx.createGain(), s = B.ctx.createGain(), bus = this.voiceBus();
    src.buffer = buf; g.gain.value = T.singGain; s.gain.value = T.singHall; src.connect(g); g.connect(bus); g.connect(s); s.connect(hall(B, bus));
    const at = tr.t0 - lead, now = B.ctx.currentTime;
    if (at >= now) src.start(at); else src.start(now, Math.min(buf.duration, now - at));
    tr.vox = { src, g };
  }
  /** Background music. */
  bg(song) {
    if (song && this.track && this.track.key === song.name + this.style) return;
    this.want = song; if (!this.B) return; this.kill(this.track); this.track = null;
    if (song) { this.track = this.make(song.seq, { inst: song.inst, drums: song.drums, v: .8 }, this.B.music, true); this.track.key = song.name + this.style; if (this.fg) this.track.g.gain.value = 0; }
  }
  /**
   * Foreground music with a clock the UI can follow, even when muted.
   * opt.vocal is a promise of a sung recording whose first beat falls at opt.lead seconds.
   * The music waits briefly for it; if it comes later it joins in step.
   */
  play(seq, opt = {}) {
    this.stop();
    const { vocal, lead = 0, onsing, ...rest } = opt, o = { inst: 'flute', ...rest };
    const tr = this.B ? this.make(seq, o, this.front(), !!opt.loop) : { seq, loop: !!opt.loop, gap: 0 };
    tr.p0 = performance.now(); tr.onend = opt.onend; tr.done = false; tr.tail = .1; this.fg = tr;
    if (this.track) this.track.g.gain.setTargetAtTime(0, this.B.ctx.currentTime, .1);
    tr.time = () => (tr.wait ? 0 : tr.g && this.B.ctx.state === 'running' ? this.B.ctx.currentTime - tr.t0 : (performance.now() - tr.p0) / 1000);
    if (vocal && tr.g) {
      const B = this.B, begin = () => { if (!tr.wait) return; tr.wait = false; clearTimeout(tr.hold); tr.t0 = B.ctx.currentTime + Math.max(.08, lead); tr.p0 = performance.now(); };
      tr.wait = true; tr.hold = setTimeout(begin, T.singWaitSec * 1000);
      vocal.then(buf => {
        if (tr.done) return; begin();
        if (!buf || tr.time() > seq.len - 1) return;
        tr.ev = arrange(seq, { style: this.style, ...o, under: sungSpans(buf.getChannelData(0), buf.sampleRate, lead) });
        tr.tail = Math.max(.1, Math.min(T.singTailSec, buf.duration - lead - seq.len));
        this.sing(tr, buf, lead); onsing?.();
      }, begin);
    }
    tr.timer = setInterval(() => { if (tr.time() > seq.len + tr.tail) { if (tr.loop) { if (!tr.g) tr.p0 = performance.now(); } else { this.stop(); tr.onend?.(); } } }, 50);
    return tr;
  }
  stop() { const tr = this.fg; if (!tr) return; this.fg = null; tr.done = true; clearInterval(tr.timer); clearTimeout(tr.hold); this.kill(tr); if (this.track) this.track.g.gain.setTargetAtTime(1, this.B.ctx.currentTime, .5); }
  pump() {
    const B = this.B; if (!B || B.ctx.state !== 'running') return; const now = B.ctx.currentTime;
    for (const tr of [this.track, this.fg]) {
      if (!tr?.g || tr.wait) continue;
      if (now - tr.t0 > tr.seq.len + tr.gap) { if (!tr.loop) continue; tr.t0 = now + .05; tr.i = 0; }
      while (tr.i < tr.ev.length && tr.t0 + tr.ev[tr.i].t < now + .2) { const e = tr.ev[tr.i++], at = tr.t0 + e.t; if (at > now - .1 && !(tr === this.track && (this.fg || this.prefs.music <= 0))) e.play(B, tr.g, Math.max(now, at)); }
    }
  }
}
