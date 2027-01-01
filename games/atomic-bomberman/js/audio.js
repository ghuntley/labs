import { audioSession } from '../../audio-session.js';

export function sound(prefs) {
  let ctx, master, musicGain, sfxGain, musicOn = false;
  const session = audioSession({ gain: 0.86, connect });
  function connect(audio) {
    ctx = audio;
    master = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(master);
    sfxGain.connect(master);
    master.connect(ctx.destination);
    mix();
    startMusic();
  }
  function mix() {
    session.mute(!!prefs.mute);
    if (!master) return;
    master.gain.value = prefs.mute ? 0 : 1;
    musicGain.gain.value = prefs.music ? 0.22 : 0;
    sfxGain.gain.value = prefs.sfx ? 0.9 : 0;
  }
  function envGain(dur, peak = 0.3) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    g.connect(sfxGain);
    return g;
  }
  function tone(freq, dur, type = 'square', peak = 0.18) {
    if (!ctx || !prefs.sfx || prefs.mute) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq * (0.96 + Math.random() * 0.08);
    o.connect(envGain(dur, peak));
    o.start();
    o.stop(ctx.currentTime + dur);
  }
  function noise(dur, peak = 0.25) {
    if (!ctx || !prefs.sfx || prefs.mute) return;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    src.connect(f);
    f.connect(envGain(dur, peak));
    src.start();
  }
  function startMusic() {
    if (!ctx || musicOn) return;
    musicOn = true;
    const notes = [196, 247, 294, 330, 294, 247, 220, 196];
    let step = 0;
    const tick = () => {
      if (!ctx) return;
      if (prefs.music && !prefs.mute) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = notes[step % notes.length];
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        o.connect(g);
        g.connect(musicGain);
        o.start();
        o.stop(ctx.currentTime + 0.24);
      }
      step += 1;
      setTimeout(tick, 240);
    };
    tick();
  }
  const lines = {
    round: [420, 520, 640],
    fight: [300, 480, 720],
    bomb: [180],
    blast: [90],
    pickup: [660, 880],
    death: [200, 140, 90],
    win: [392, 523, 659, 784],
    wall: [110],
    ui: [500],
  };
  return {
    mix,
    cue(name) {
      if (name === 'blast') {
        noise(0.28, 0.4);
        tone(70, 0.3, 'sawtooth', 0.2);
        return;
      }
      const seq = lines[name] ?? lines.ui;
      seq.forEach((f, i) => setTimeout(() => tone(f, 0.16, name === 'death' ? 'sawtooth' : 'square', 0.16), i * 90));
    },
  };
}
