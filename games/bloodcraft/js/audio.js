import { audioSession } from '../../audio-session.js';

export function createAudio(settings) {
  let ctx, master, music, sfx;
  const session = audioSession({
    muted: !settings.sound,
    connect(c, m) {
      ctx = c;
      master = m;
      music = c.createGain();
      sfx = c.createGain();
      music.gain.value = settings.music ? 0.18 : 0;
      sfx.gain.value = settings.sound ? 0.7 : 0;
      music.connect(m);
      sfx.connect(m);
      drone();
    },
  });

  function envGain(dur, peak = 0.2) {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(sfx);
    return g;
  }
  function tone(freq, dur, type = 'sine', peak = 0.16, slide = 0) {
    if (!ctx || !settings.sound) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    o.connect(envGain(dur, peak));
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }
  function noise(dur, peak = 0.12) {
    if (!ctx || !settings.sound) return;
    const n = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    src.buffer = n;
    src.connect(envGain(dur, peak));
    src.start();
  }
  function drone() {
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 55;
    const g = ctx.createGain();
    g.gain.value = 0.07;
    o.connect(g);
    g.connect(music);
    o.start();
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 82.5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.04;
    o2.connect(g2);
    g2.connect(music);
    o2.start();
  }
  return {
    session,
    mute(on) {
      settings.sound = !on;
      session.mute(on);
      if (sfx) sfx.gain.value = on ? 0 : 0.7;
    },
    music(on) {
      settings.music = on;
      if (music) music.gain.value = on ? 0.18 : 0;
    },
    hit() { tone(180, 0.09, 'square', 0.12, -80); noise(0.06, 0.08); },
    cast() { tone(420, 0.12, 'sawtooth', 0.08, 180); },
    loot() { tone(660, 0.16, 'triangle', 0.1, 220); },
    level() { tone(392, 0.2, 'triangle', 0.12); tone(523, 0.28, 'triangle', 0.1); },
    refuse() { tone(140, 0.08, 'square', 0.06); },
    ui() { tone(520, 0.05, 'sine', 0.05); },
    warn() { tone(90, 0.3, 'sawtooth', 0.1, -20); },
    step() { noise(0.04, 0.03); },
  };
}
