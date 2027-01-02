// Mixes effects, ambience and the score.
import { audioSession } from '../../audio-session.js';
import { makeSynth } from './synth.js';
import { T, FEEL } from '../core/tuning.js';

const REV = 'db24c081';
export const CAPTIONS = { alarm: 'Suit alarm beeping', warn: 'Warning tone', gust: 'Gust roaring in', boom: 'Explosion', aid: 'Incoming transmission', clunk: 'Clamps engage', lowO2: 'Low oxygen warning' };

export function moodFor(b) {
  if (!b) return 'theme';
  if (b.storm || ['alarm', 'storm'].includes(b.look) || ['breach', 'roll', 'purge', 'tilt', 'vent', 'reel'].includes(b.fx) || (b.kind === 'fly' && b.mode !== 'orbit') || b.crash || b.id === '5.blast' || b.id === '14.dash') return 'tense';
  if (['office', 'satcon', 'press', 'jpl', 'control', 'china'].includes(b.set)) return 'earth';
  if (b.set === 'hermes' || b.set === 'space') return 'space';
  return b.kind === 'drive' ? 'drive' : 'mars';
}

// Older Safari only offers the callback form.
export const decode = (ctx, data) => new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); if (p?.then) p.then(ok, no); });

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.want = null; this.bufs = new Map(); this.raw = {}; this.setT = 0; this.cur = null; this.t = 0; this.breathT = 2; this.workT = 0;
    this.session = audioSession({ muted: prefs.muted, connect: (ctx, master) => this.connect(ctx, master) });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(master);
    this.sfx = ctx.createGain(); this.mus = ctx.createGain(); this.duckG = ctx.createGain();
    this.vox = ctx.createGain(); this.underM = ctx.createGain(); this.underS = ctx.createGain();
    this.vox.connect(master);
    this.sfx.connect(this.underS).connect(comp); this.mus.connect(this.duckG).connect(this.underM).connect(comp);
    this.syn = makeSynth(ctx, this.sfx);
    this.L = { wind: this.syn.loop('bandpass', 400, 0.5), room: this.syn.loop('lowpass', 220), motor: this.syn.hum('sawtooth', 50), whine: this.syn.hum('sine', 300), roar: this.syn.loop('lowpass', 500), burn: this.syn.loop('bandpass', 900, 0.7) };
    this.L.whine.cut.value = 2000;
    this.apply(); if (this.want) this.score(this.want);
  }
  apply() { this.session.mute(this.prefs.muted); if (!this.ctx) return; this.sfx.gain.value = this.prefs.sfx * 0.9; this.mus.gain.value = this.prefs.music * 0.55; this.vox.gain.value = (this.prefs.voice ?? 1) * T.voiceGain; }
  // Lowers music and effects while someone is speaking.
  under(on) {
    this.talking = on; if (!this.ctx || !FEEL.voiceDuck) return;
    const t = this.ctx.currentTime, k = on ? T.voiceDuckInS : T.voiceDuckOutS, at = on ? t : t + 0.25;
    for (const [g, v] of [[this.underM.gain, T.voiceDuckMusic], [this.underS.gain, T.voiceDuckSfx]]) { g.cancelScheduledValues(t); g.setTargetAtTime(on ? v : 1, at, k); }
  }
  play(n, v = 1, k = 0) {
    if (CAPTIONS[n]) this.onCaption?.(CAPTIONS[n]);
    if (this.syn && !this.prefs.muted) this.syn.play(n === 'lowO2' ? 'warn' : n, this.ctx.currentTime, v, k);
  }
  duck(a = 0.5, s = 1.5) { if (!this.ctx) return; const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(a, t, 0.05); g.setTargetAtTime(1, t + s, 0.5); }
  // Compressed tracks stay; only the two most recent are held decoded.
  load(n) {
    let p = this.bufs.get(n); this.bufs.delete(n);
    if (!p) {
      const raw = (this.raw[n] ||= fetch(`assets/a/${n}.mp3?v=${REV}`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }));
      p = raw.then((b) => decode(this.ctx, b.slice(0)));
    }
    this.bufs.set(n, p);
    while (this.bufs.size > 2) this.bufs.delete(this.bufs.keys().next().value);
    return p;
  }
  async score(n) {
    this.want = n; if (!this.ctx || this.cur?.n === n) return;
    const old = this.cur; this.cur = { n };
    if (old?.g) { old.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.6); setTimeout(() => { try { old.s.stop(); } catch { /* done */ } }, 3000); }
    if (!n) return;
    const me = this.cur; let buf; try { buf = await this.load(n); } catch { this.bufs.delete(n); delete this.raw[n]; if (this.cur === me) this.cur = null; return; }
    if (this.cur !== me) return;
    me.s = this.ctx.createBufferSource(); me.g = this.ctx.createGain(); me.s.buffer = buf; me.s.loop = true; me.g.gain.value = 0;
    me.s.connect(me.g).connect(this.mus); me.g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.8); me.s.start();
  }
  set(k, g, f) {
    const l = this.L[k], t = this.ctx.currentTime;
    if (l.lg === undefined || Math.abs(g - l.lg) > 0.002 || (g === 0 && l.lg !== 0)) { l.lg = g; l.g.setTargetAtTime(g, t, 0.15); }
    if (f && (l.lf === undefined || Math.abs(f - l.lf) > l.lf * 0.02)) { l.lf = f; l.f.setTargetAtTime(f, t, 0.1); }
  }
  beds(sim, b, out, live) {
    const windy = !out ? 0 : b.look === 'storm' ? 0.5 : b.look === 'haze' ? 0.16 : 0.07;
    this.set('wind', windy * (0.7 + 0.3 * Math.sin(this.t * 0.4) + 0.2 * Math.sin(this.t * 1.3)), 300 + 200 * Math.sin(this.t * 0.23) + windy * 600);
    this.set('room', b && !out && b.set !== 'pad' ? (['hab', 'hermes', 'cabin', 'lock', 'space'].includes(b.set) ? 0.12 : 0.05) : 0);
    const sp = b?.kind === 'drive' ? Math.abs(sim.v.speed) : 0;
    this.set('motor', b?.kind === 'drive' ? 0.05 + sp * 0.004 : 0, 40 + sp * 4); this.set('whine', sp > 0.5 ? 0.012 : 0, 200 + sp * 30);
    const burn = live && b.kind === 'fly' && b.mode === 'ascend' && sim.countdown <= 0;
    this.set('roar', burn ? 0.5 : 0, 300 + (sim?.progress || 0) * 300);
    let hiss = 0, hf = 900;
    if (live && b.kind === 'proc' && sim.on) { hiss = 0.08; hf = b.fx === 'drill' ? 2500 : 500 + sim.val * 800; }
    if (live && Array.isArray(sim.thrust) && Math.hypot(...sim.thrust) > 0.3) { hiss = 0.06; hf = 3000; }
    this.set('burn', hiss, hf);
  }
  update(sim, dt) {
    if (!this.syn) return;
    this.t += dt;
    const b = sim?.beat, S = sim?.S, out = !!S?.terrain, live = sim && !sim.over;
    if (!sim || (this.setT -= dt) <= 0) { this.setT = 0.05; this.beds(sim, b, out, live); }
    if (!live) return;
    if (b.kind === 'field') {
      if (out) { this.breathT -= dt * (sim.p.speed > 3.5 ? 1.5 : 1); if (this.breathT <= 0) { this.breathT = 4; this.play('breath'); } }
      if (sim.working) { this.workT -= dt; if (this.workT <= 0) { this.workT = 0.4; const v = sim.item.verb; this.play({ dig: 'dig', sweep: 'sweep', fix: 'fix', cut: 'fix', plant: 'plant', haul: 'plant' }[v] || 'work'); } }
    }
    if ((b.look === 'alarm' || b.fx === 'wake' || (sim.o2Max && sim.o2 < sim.o2Max * 0.25)) && (this.alT = (this.alT || 0) - dt) <= 0) { this.alT = 1.2; this.syn.play('alarm', this.ctx.currentTime, 0.6); }
  }
  handle(e, sim) {
    const out = !!sim.S.terrain, fx = sim.beat.fx;
    switch (e.type) {
      case 'step': this.play(out ? 'step' : 'stepIn', 0.8); break;
      case 'hop': this.play('hop'); break;
      case 'land': this.play('land', Math.min(1, e.v / 4)); break;
      case 'pickup': this.play('pick', 1, e.n); break;
      case 'lift': this.play('lift'); break;
      case 'drop': this.play('drop'); break;
      case 'taskDone': case 'gate': case 'found': case 'decoded': if (!sim.done) this.play('task'); break;
      case 'done':
        if (fx === 'purge' || fx === 'vent' || sim.beat.doomed || sim.beat.crash) this.play('boom'); else if (sim.beat.mode === 'dock') this.play('clunk');
        if (!sim.beat.doomed) { this.play('done'); this.duck(0.5, 1.5); } break;
      case 'fail': this.play('fail'); this.duck(0.3, 2); break;
      case 'miss': case 'wrong': this.play('miss', 0.8); break;
      case 'refuse': this.play('back'); break;
      case 'gustWarn': this.play('warn', 0.7); break;
      case 'gust': this.play('gust'); break;
      case 'knocked': case 'bump': this.play('bump'); break;
      case 'thump': this.play('land', 0.8); break;
      case 'lowO2': this.play('lowO2'); break;
      case 'lowBattery': case 'warn': case 'needSwap': case 'anomaly': this.play('warn'); break;
      case 'swapped': this.play('clunk'); break;
      case 'hit': this.play(fx === 'purge' ? 'zap' : fx === 'roll' || fx === 'breach' ? 'bump' : 'good', fx === 'roll' ? 0.6 : 1, e.streak); break;
      case 'tick': case 'goal': case 'char': this.play('good', 0.7, e.n || e.g || 0); break;
      case 'placed': case 'hold': this.play('pick', 0.8, e.n); break;
      case 'key': this.play(e.key === '.' ? 'dot' : e.key === '-' ? 'dash' : 'key'); break;
      case 'chose': if (e.q) this.play('good', 0.6, e.q * 2); else this.play('miss', 0.6); break;
      case 'line': if (e.line && (this.prefs?.muted || !this.prefs?.voice || sim.beat.look === 'chat')) this.play(sim.beat.look === 'chat' ? 'key' : 'line'); break;
      case 'count': this.play('beep'); break;
      case 'liftoff': this.play('boom', 0.8); break;
      case 'stage': this.play('clunk'); break;
      case 'shear': this.play('whoosh'); break;
      case 'launch': this.play('whoosh'); break;
    }
  }
}
