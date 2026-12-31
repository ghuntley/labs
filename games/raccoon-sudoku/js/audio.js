import { audioSession } from '../../audio-session.js';
import { feel } from './tuning.js';

// Two soft mallets, a swept bubble and a tiny procedural rhythm section.
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const hz = n => 261.63 * 2 ** (n / 12);
export class Audio {
  step = 0;
  next = 0;
  constructor(prefs) {
    this.prefs = prefs;
    this.session = audioSession({ muted: prefs.mute, connect: this.connect.bind(this) });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    this.music = ctx.createGain();
    this.effects = ctx.createGain();
    this.music.connect(master);
    this.effects.connect(master);
    this.mix();
  }
  mix() {
    const { mute, music, sfx } = this.prefs;
    this.session.mute(mute || (!music && !sfx));
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setValueAtTime(music ? 1 : 0, t);
    this.effects.gain.setValueAtTime(sfx ? 1 : 0, t);
  }
  tone(from, to, delayS, durationS, volume, shape = 'sine', bus = this.effects) {
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    const start = this.ctx.currentTime + delayS, end = start + durationS;
    osc.type = shape;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, end);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    osc.connect(gain).connect(bus);
    osc.start(start); osc.stop(end);
  }
  play(kind, combo = 1) {
    if (!this.ctx || document.hidden || this.prefs.mute || !this.prefs.sfx) return;
    const pitch = .97 + Math.random() * .06;
    const arp = (notes, spacing = .07) => notes.forEach((n, i) => {
      const f = hz(n);
      this.tone(f * 1.02, f, spacing * i, .32, .09);
      this.tone(f * 3, f * 2.99, spacing * i, .08, .021);
    });
    if (this.prefs.music && (kind === 'win' || kind === 'hit' || kind === 'ouch')) {
      const t = this.ctx.currentTime, g = this.music.gain;
      g.cancelScheduledValues(t); g.setTargetAtTime(.45, t, .025); g.setTargetAtTime(1, t + .3, .11);
    }
    switch (kind) {
      case 'correct': return arp([7 + scale[Math.min(8, combo - 1)]]);
      case 'chain': return arp([9, 16, 19, 24]);
      case 'start': return arp([4, 7, 16]);
      case 'win': return arp([4, 7, 12, 16, 14, 19, 24, 28], .105);
      case 'lose': return arp([14, 12, 7, 4], .15);
      case 'aim': return arp([9, 9], .18);
      case 'ouch': case 'hit': case 'miss': {
        if (kind !== 'miss') this.tone(290, 53, 0, .24, .18, 'triangle');
        for (let i = 0; i < 6; i++) this.tone(220 + Math.random() * 180, (kind === 'ouch' ? 160 : 840) * pitch, i * .033, .11, .066);
        if (kind === 'miss') this.tone(995, 999, .14, .47, .055);
        break;
      }
      case 'wrong': this.tone(265, 148, 0, .19, .08, 'triangle'); break;
      case 'tap': this.tone(490 * pitch, 810 * pitch, 0, .075, .044); break;
      case 'note': this.tone(890 * pitch, 744, 0, .11, .039); break;
      default: this.tone(450 * pitch, 770, 0, .13, .075);
    }
  }
  update() {
    const bpm = feel.tempoBpm[this.prefs.music];
    if (!bpm || this.prefs.mute || this.ctx?.state !== 'running') return;
    const time = this.ctx.currentTime;
    if (this.next > time + .06) return;
    const beat = 30 / bpm, i = this.step++ % 32, root = [0, -3, -7, -5][Math.floor(i / 8)];
    const delay = Math.max(0, this.next - time);
    this.next = time + delay + beat;
    const pluck = (n, vol, duration, type) => this.tone(hz(n), hz(n), delay, duration, vol, type, this.music);
    if (i % 4 === 0) pluck(root - 12, .046, beat * 2.5, 'triangle');
    if (i % 4 === 2) pluck(root + 7, .027, beat * 1.8, 'sine');
    if (i % 8 === 3 || i % 8 === 6 || bpm > 100 && i % 8 === 1) {
      pluck(7 + scale[Math.floor(Math.random() * 6)], .019, beat * 1.65, 'sine');
    }
    if (bpm > 100 && i % 2 === 0) this.tone(155, 70, delay, .15, .026, 'sine', this.music);
  }
}
