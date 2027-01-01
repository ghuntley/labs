// The solo violin: a sampled, monophonic-per-string voice with live vibrato.
// Works on a realtime or an offline AudioContext alike.
import { BANK } from './bank.js';
import { T } from './tuning.js';

export function loadZones(buffer) {
  const d = buffer.getChannelData(0);
  // Decoders differ in how much encoder delay they strip; find the marker.
  let pk = 0, at = 0;
  const lim = Math.min(d.length, Math.floor(0.19 * buffer.sampleRate));
  for (let i = 0; i < lim; i++) { const a = Math.abs(d[i]); if (a > pk) { pk = a; at = i; } }
  const shift = pk > 0.3 ? at / buffer.sampleRate - (BANK.mark + 100) / BANK.sr : 0;
  const zones = { a: [], s: [], p: [] };
  for (const [kind, midi, start, len, ls, le] of BANK.z) {
    const o = start / BANK.sr + (Math.abs(shift) < 0.08 ? shift : 0);
    zones[kind].push({ midi, o, len: len / BANK.sr, ls: o + ls / BANK.sr, le: o + le / BANK.sr });
  }
  return { buffer, zones };
}
const zoneFor = (list, p) => { let best = list[0]; for (const z of list) if (Math.abs(z.midi - p) < Math.abs(best.midi - p) - 0.01 || (Math.abs(z.midi - p) === Math.abs(best.midi - p) && z.midi > p)) best = z; return best; };

export function impulse(ctx, sec = 2.2, decay = 3.2, seed = 5) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 1073741823.5) - 1;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    const pre = Math.floor(ctx.sampleRate * 0.018);
    for (let i = pre; i < n; i++) {
      const u = i / n, a = 0.25 + 0.7 * u; // darker as it decays
      lp += (r() - lp) * (1 - a);
      d[i] = lp * Math.pow(1 - u, decay) * Math.min(1, (i - pre) / (ctx.sampleRate * 0.01));
    }
  }
  return b;
}

export class Violin {
  constructor(ctx, bank, dest, { tone = 'classic', level = 1 } = {}) {
    this.ctx = ctx; this.bank = bank; this.level = level;
    this.out = ctx.createGain(); this.out.gain.value = ({ rock: 0.62, electric: 0.72 }[tone] || 0.95) * level;
    this.bus = ctx.createGain();
    // Body EQ: trim mud, soften the scratch, add a little air.
    const f = (type, hz, g = 0, q = 0.8) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.gain.value = g; b.Q.value = q; return b; };
    const chain = [f('highpass', 180), f('peaking', 400, -1.5, 1), f('peaking', 3200, -2.5, 1.2), f('highshelf', 7000, 2)];
    let node = this.bus;
    for (const c of chain) { node.connect(c); node = c; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.15;
    node.connect(comp); comp.connect(this.out);
    if (tone === 'electric' || tone === 'rock') {
      const sh = ctx.createWaveShaper(), cv = new Float32Array(1024), dr = tone === 'rock' ? 2.2 : 1.5;
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * dr) / Math.tanh(dr); }
      sh.curve = cv;
      const wet = ctx.createGain(); wet.gain.value = tone === 'rock' ? 0.16 : 0.12;
      const lp = f('lowpass', 5000);
      node.connect(sh); sh.connect(lp); lp.connect(wet); wet.connect(this.out);
    }
    this.out.connect(dest);
    // One shared vibrato oscillator feeds every voice.
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = T.vibratoRateHz;
    this.depth = ctx.createGain(); this.depth.gain.value = T.vibratoRestCents;
    this.lfo.connect(this.depth); this.lfo.start();
    this.shimmer = ctx.createGain(); this.shimmer.gain.value = 0;
    this.trem = ctx.createGain(); this.trem.gain.value = 1;
    this.lfo.connect(this.shimmer); this.shimmer.connect(this.trem.gain);
    this.bus.disconnect(); this.bus.connect(this.trem); this.trem.connect(chain[0]);
    this.voices = [];
    this.double = 0; // extra octave layer while crescendo burns
    this.n = 0;
  }

  setVibrato(on, t = this.ctx.currentTime) {
    const g = this.depth.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(on ? T.vibratoCents : T.vibratoRestCents, t, on ? T.vibratoRampSec : 0.08);
    this.shimmer.gain.cancelScheduledValues(t); this.shimmer.gain.setTargetAtTime(on ? 0.12 : 0, t, 0.1);
    this.lfo.frequency.setTargetAtTime(on ? T.vibratoRateHz + 0.6 : T.vibratoRateHz, t, 0.1);
  }

  src(z, p) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.bank.buffer;
    s.playbackRate.value = 2 ** ((p - z.midi) / 12);
    if (z.le > z.ls) { s.loop = true; s.loopStart = z.ls; s.loopEnd = z.le; }
    return s;
  }

  // Play one note. o: {vel, slur, from (previous pitch), spic, pizz, acc, dest}
  play(p, t, dur, o = {}) {
    const ctx = this.ctx, Z = this.bank.zones, vel = o.vel ?? 0.8;
    const g = ctx.createGain(); g.gain.value = 0;
    g.connect(o.dest || this.bus);
    const v = { g, srcs: [], t, end: t + dur, p };
    // Tame the top octave a little and lift the G string.
    const tilt = p > 84 ? 1 - (p - 84) * 0.025 : p < 62 ? 1.1 : 1;
    const amp = vel * tilt * (o.gain ?? 1);
    const start = (z, when, off, stop, gainNode) => {
      const s = this.src(z, p);
      s.connect(gainNode);
      if (z.le > z.ls) { this.depth.connect(s.detune); s.start(when, z.o + off); s.stop(stop); }
      else s.start(when, z.o + off, Math.max(0.01, z.len - off - 0.005));
      v.srcs.push(s);
      return s;
    };
    this.n++;
    if (o.pizz) {
      const z = zoneFor(Z.p, p);
      g.gain.setValueAtTime(amp * 1.15, t);
      start(z, t, 0, 0, g);
      v.end = t + z.len;
    } else if ((o.spic || dur < 0.13) && !o.slur && dur < 0.3) {
      const z = zoneFor(Z.s, p);
      g.gain.setValueAtTime(amp * 0.95, t);
      start(z, t, 0, 0, g);
      if (dur > 0.16) { // fill out longer detached notes
        const za = zoneFor(Z.a, p), g2 = ctx.createGain();
        g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.55, t + 0.03); g2.gain.setTargetAtTime(0, t + dur * 0.8, 0.03);
        g2.connect(g); start(za, t, 0.25, t + dur + 0.2, g2);
      }
      v.end = t + Math.max(dur, 0.3);
    } else {
      const z = zoneFor(Z.a, p);
      const att = o.slur ? 0.035 : o.acc ? 0.008 : dur < 0.25 ? 0.012 : 0.03;
      const rel = o.slurNext ? 0.03 : 0.05;
      // Vary the entry point so repeated pitches don't machine-gun.
      const off = o.slur ? 0.3 + ((this.n * 7) % 5) * 0.08 : ((this.n % 3) * 0.004);
      const peak = amp * (o.acc ? 1.25 : o.slur ? 1.2 : 1.05), sus = amp * (dur > 0.5 ? 1.0 : o.slur ? 1.05 : 0.9);
      const hold = Math.max(att + 0.01, dur - (o.slurNext ? 0 : Math.min(0.03, dur * 0.1)));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + att);
      if (hold > 0.5) { // a sung note swells
        g.gain.linearRampToValueAtTime(sus * 0.9, t + Math.min(0.2, hold * 0.3));
        g.gain.linearRampToValueAtTime(sus * 1.12, t + hold * 0.7);
        g.gain.linearRampToValueAtTime(sus, t + hold);
      } else g.gain.linearRampToValueAtTime(sus, t + hold);
      g.gain.setTargetAtTime(0, t + hold, rel);
      const stop = t + hold + rel * 6;
      const s = start(z, t, off, stop, g);
      if (o.slur && o.from && o.from !== p && s.detune) {
        const d = Math.max(-200, Math.min(200, (o.from - p) * 100)) * 0.5;
        s.detune.setValueAtTime(d, t); s.detune.linearRampToValueAtTime(0, t + 0.045);
      } else if (!o.slur && dur > 0.5 && s.detune) {
        s.detune.setValueAtTime(-18, t); s.detune.linearRampToValueAtTime(0, t + 0.06);
      }
      if (!o.slur && (o.acc || dur < 0.3)) { // bite of the bow
        const zs = zoneFor(Z.s, p), g2 = ctx.createGain();
        g2.gain.value = o.acc ? 0.6 : 0.35; g2.connect(g); start(zs, t, 0, 0, g2);
      }
      if (this.double > 0 && !o.dest) {
        const up = p + 12 <= 96 ? 12 : -12, z2 = zoneFor(Z.a, p + up), g3 = ctx.createGain();
        g3.gain.value = 0.4 * this.double; g3.connect(g);
        const s3 = this.src(z2, p + up); s3.connect(g3); this.depth.connect(s3.detune); s3.start(t + 0.008, z2.o + 0.4); s3.stop(stop); v.srcs.push(s3);
      }
      v.end = stop;
    }
    // Retire finished voices as new ones arrive.
    if (this.voices.length > 12) for (const old of this.voices.filter(o => o.end < ctx.currentTime - 0.1)) this.free(old);
    this.voices.push(v);
    return v;
  }
  free(v) {
    const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1);
    for (const s of v.srcs) { try { this.depth.disconnect(s.detune); } catch { /* not connected */ } }
    try { v.g.disconnect(); } catch { /* gone */ }
  }
  stop(v, t = this.ctx.currentTime, rel = 0.03) {
    if (!v || v.dead) return;
    v.dead = true;
    const g = v.g.gain;
    if (t < v.t) { for (const s of v.srcs) { try { s.stop(); } catch { /* ended */ } } g.cancelScheduledValues(0); g.value = 0; this.free(v); return; }
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { const c = g.value; g.cancelScheduledValues(t); g.setValueAtTime(c, t); }
    g.setTargetAtTime(0, t, rel);
    for (const s of v.srcs) { try { s.stop(t + rel * 6); } catch { /* ended */ } }
    v.end = t + rel * 6;
  }
  // A bow change: the briefest catch in the sound.
  turn(v, t) {
    if (!v || v.dead) return;
    const z = zoneFor(this.bank.zones.s, v.p), g2 = this.ctx.createGain();
    g2.gain.value = 0.35; g2.connect(v.g);
    const s = this.src(z, v.p); s.connect(g2); s.start(t, z.o, z.len - 0.01);
  }
  silence(t = this.ctx.currentTime, rel = 0.03) { for (const v of [...this.voices]) this.stop(v, t, rel); }
  dispose() { this.silence(); try { this.lfo.stop(); } catch { /* stopped */ } this.out.disconnect(); }
}

// Plays the score's lead line against an Engine. `clock(t)` maps song time to context time.
export function noteOpts(sc, i) {
  const n = sc.lead[i], nx = sc.lead[i + 1], pv = sc.lead[i - 1];
  const e = sc.sections[n.sec].energy;
  const joined = nx && nx.slur && Math.abs(nx.t - (n.t + n.dur)) < 0.01;
  const strong = Math.abs(n.b - Math.round(n.b)) < 1e-4;
  return { vel: Math.min(1.1, 0.36 + e * 0.55 + (strong ? 0.05 : 0) + (n.acc ? 0.08 : 0)), slur: n.slur && !!pv, from: pv?.p, slurNext: !!joined, spic: n.spic, pizz: n.pizz, acc: n.acc || n.grand };
}
export function soundLead(violin, sc, i, when, late = 0, extra) {
  const n = sc.lead[i], o = noteOpts(sc, i);
  const dur = Math.max(0.06, n.dur - late);
  const top = Math.max(n.p, ...n.x), rest = extra ?? [n.p, ...n.x].filter(q => q !== top);
  const vs = [violin.play(top, when + (n.grand ? 0.03 : 0), dur, o)];
  rest.forEach((q, k) => vs.push(violin.play(q, when + (n.grand ? 0.015 * (rest.length - k - 1) : 0), n.grand ? Math.max(dur, 0.3) : dur, { ...o, slur: false, gain: 0.6 })));
  return vs;
}

export class Conductor {
  constructor(violin, sc, engine, clock) {
    this.v = violin; this.sc = sc; this.e = engine; this.clock = clock;
    this.i = 0; this.flow = false; this.sounding = new Map(); this.cur = [];
    while (this.i < sc.lead.length && sc.lead[this.i].t < engine.t) this.i++;
  }
  seek(t) { this.cut(); this.sounding.clear(); this.i = 0; while (this.i < this.sc.lead.length && this.sc.lead[this.i].t < t - 0.01) this.i++; }
  fire(i, now) {
    const n = this.sc.lead[i], own = this.e.notes[this.e.chart.owner[i]];
    let when = this.clock(n.t), late = 0;
    if (when < now) { late = now - when; when = now; }
    if (late > Math.max(0.15, n.dur)) return;
    const extra = own && own.src === i && own.x.length ? own.x : undefined;
    const vs = soundLead(this.v, this.sc, i, when, late, extra);
    this.sounding.set(i, vs); this.cur = vs;
    if (this.sounding.size > 24) this.sounding.delete(this.sounding.keys().next().value);
  }
  update(t) {
    const L = this.sc.lead, now = this.v.ctx.currentTime;
    while (this.i < L.length && L[this.i].t < t + T.lookaheadSec) {
      const i = this.i, oi = this.e.chart.owner[i], own = this.e.notes[oi];
      if (!own || own.st === 3) { if (L[i].t > t) { if (!own) this.fire(i, now); } this.i++; continue; }
      if (own.st === 1) { if (!(own.hold === 3 && own.src === i)) this.fire(i, now); this.i++; continue; }
      if (own.st === 2) { this.i++; continue; }
      // Undecided. In flow the bow is already moving, so stay on the beat.
      if (this.flow) { this.fire(i, now); this.i++; continue; }
      break;
    }
  }
  handle(ev) {
    const now = this.v.ctx.currentTime;
    if (ev.type === 'hit') {
      const n = ev.n; this.flow = true;
      if (n.kind === 'turn') {
        const head = this.e.notes[n.head], vs = this.sounding.get(head.src);
        if (vs && !vs[0].dead) this.v.turn(vs[0], Math.max(now, this.clock(n.t)));
        else { // picked back up after a drop
          let end = n.t + n.len; for (let k = n.i; this.e.notes[k].tied; k++) end += this.e.notes[k + 1].len;
          const vs2 = [this.v.play(n.p, now, end - this.e.t, { vel: 0.75 })];
          this.sounding.set(head.src, vs2); this.cur = vs2;
        }
        return;
      }
      // Skip anything that belonged to earlier, missed notes.
      while (this.i < n.src) this.i++;
      if (this.i === n.src) { this.fire(n.src, now); this.i++; }
    } else if (ev.type === 'miss') { this.flow = false; this.cut(); this.rewind(ev.n); }
    else if (ev.type === 'drop') { const src = ev.n.src >= 0 ? ev.n.src : this.e.notes[ev.n.head].src; for (const v of this.sounding.get(src) || []) this.v.stop(v, now, 0.05); }
  }
  rewind(n) { /* later pre-rolled notes were cut with the rest */ for (const [i, vs] of this.sounding) if (vs[0].dead && i > n.src && n.src >= 0 && this.sc.lead[i].t > n.t) { this.i = Math.min(this.i, i); this.sounding.delete(i); } }
  cut() { this.v.silence(this.v.ctx.currentTime, T.missDuckSec); }
}
