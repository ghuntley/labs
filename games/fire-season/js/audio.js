import { audioSession } from '../../audio-session.js';

export function sound(prefs) {
  let ctx, master, music, sfx, bed;
  const session = audioSession({
    gain: 0.72,
    connect(c, m) {
      ctx = c;
      master = m;
      music = c.createGain();
      sfx = c.createGain();
      music.connect(m);
      sfx.connect(m);
      mix();
      startBed();
    },
  });

  function mix() {
    if (!ctx) return;
    music.gain.value = prefs.mute || !prefs.music ? 0 : 0.22;
    sfx.gain.value = prefs.mute || !prefs.sfx ? 0 : 0.9;
    session.mute(prefs.mute || (!prefs.music && !prefs.sfx));
  }

  function tone(freq, dur, type, gain, dest = sfx) {
    if (!ctx || prefs.mute) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(dest);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  function noise(dur, gain) {
    if (!ctx || prefs.mute || !prefs.sfx) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    src.buffer = buf;
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(sfx);
    src.start();
  }

  function startBed() {
    if (!ctx || bed) return;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = 196;
    o2.frequency.value = 247;
    g.gain.value = 0.18;
    o.connect(g);
    o2.connect(g);
    g.connect(music);
    o.start();
    o2.start();
    bed = o;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.07;
    lg.gain.value = 8;
    lfo.connect(lg);
    lg.connect(o.frequency);
    lfo.start();
  }

  const cues = {
    ui: () => tone(520, 0.08, 'square', 0.05),
    break: () => {
      tone(180, 0.12, 'sawtooth', 0.06);
      noise(0.1, 0.08);
    },
    trail: () => tone(140, 0.14, 'triangle', 0.07),
    burn: () => noise(0.2, 0.1),
    tanker: () => {
      tone(90, 0.3, 'sawtooth', 0.05);
      tone(140, 0.18, 'square', 0.03);
    },
    drop: () => {
      noise(0.35, 0.16);
      tone(220, 0.2, 'sine', 0.05);
    },
    spark: () => tone(740, 0.09, 'square', 0.04),
    hr: () => tone(330, 0.16, 'triangle', 0.06),
    siren: () => {
      tone(680, 0.18, 'square', 0.05);
      tone(510, 0.18, 'square', 0.04);
    },
    bust: () => {
      tone(392, 0.12, 'square', 0.07);
      tone(523, 0.16, 'square', 0.07);
      tone(659, 0.28, 'square', 0.08);
    },
    fail: () => tone(110, 0.4, 'sawtooth', 0.07),
    win: () => {
      tone(392, 0.15, 'triangle', 0.07);
      tone(523, 0.2, 'triangle', 0.07);
      tone(784, 0.35, 'triangle', 0.08);
    },
    deny: () => tone(160, 0.1, 'square', 0.05),
  };

  return {
    mix,
    cue(name) {
      mix();
      cues[name]?.();
    },
  };
}
