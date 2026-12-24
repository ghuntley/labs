import { storage } from '../progress.js';

// One-shot Foley only. The beat indicator and all gameplay use the set clock.
export function effects() {
  const key = 'doof-screen:muted';
  let context, noise, muted = storage.get(key) === '1';
  function unlock() {
    if (muted) return;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const channel = noise.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = 2 * Math.random() - 1;
      }
      context.resume().catch(() => {});
    } catch { /* Silent play is always available. */ }
  }
  function burst(start, length, frequency, end, q, volume, attack = .003) {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass'; filter.Q.value = q;
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.exponentialRampToValueAtTime(end, start + length);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(start, Math.random() * .35, length);
  }
  function play(name) {
    if (muted || !context || !noise) return;
    try {
      const t = context.currentTime;
      if (name === 'bonk') {
        burst(t, .35, 460, 70, 6, 2.4);
        burst(t, .095, 1200, 420, 2, .62);
      } else if (name === 'jackpot' || name === 'bank') {
        for (let i = 0; i < 11; i++) {
          const f = 2300 + Math.random() * 3800;
          burst(t + Math.random() * .28, .14, f, f * .99, 28, .33);
        }
      } else if (name === 'crowd') {
        for (let i = 0; i < 7; i++) burst(t + i * .024, 1.38, 380 + i * 200, 1000 + i * 215, 2.2, .12, .23);
      } else burst(t, .075, 1780, 820, 1.5, .28);
    } catch { /* Interrupted audio route on mobile. */ }
  }
  return {
    get muted() { return muted; }, unlock, play,
    toggle() { muted = !muted; storage.set(key, muted ? '1' : '0'); if (!muted) { unlock(); play('click'); } },
    suspend() { try { context?.suspend().catch(() => {}); } catch {} },
  };
}
