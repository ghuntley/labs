// iOS can route Web Audio through the ringer even with a running context.
// Keep one *unmuted* media element playing silence on the playback channel.
// Inline PCM WAV: 250 ms of mono 16-bit silence at 8 kHz (no network wait).
const silence =
  'data:audio/wav;base64,UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAPAAAA' + 'AAAA'.repeat(1333);
const mix = { muteFadeSec: 0.01 };

// One per game. Only a gesture can create the context, never a page restore,
// settings initialization, frame callback or completed music render.
export function audioSession({ connect, gain = 1, muted = false, onState }) {
  const { navigator } = window;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ctx, master, silent, hidden = document.hidden;

  function playback() {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback')
        navigator.audioSession.type = 'playback';
    } catch { /* Some WebViews expose a read-only session. */ }
    if (!ios) return;
    try {
      if (!silent) {
        silent = document.createElement('audio');
        silent.loop = true;
        silent.setAttribute('playsinline', '');
        silent.src = silence;
      }
      if (silent.paused) silent.play()?.catch(() => {});
    } catch { /* Media playback must not gate Web Audio. */ }
  }

  function resume() {
    if (!ctx || hidden || document.hidden) return;
    if (!muted) playback();
    if (ctx.state !== 'running') {
      try { ctx.resume()?.catch(() => {}); } catch { /* Retry on the next gesture. */ }
    }
  }

  function gesture() {
    if (hidden || document.hidden) return;
    const first = !ctx;
    if (first) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try { ctx = new Context(); } catch { return; }
      ctx.onstatechange = () => {
        if (ctx.state === 'interrupted') resume();
        onState?.();
      };
    }
    const prime = first || ctx.state !== 'running';
    if (!prime && (muted || !ios || silent?.paused === false)) return;
    resume();
    if (prime) {
      // Do not await resume(): Safari may only grant activation at touchend.
      // Start a real source in this same stack, before any async work.
      const pulse = ctx.createBufferSource();
      pulse.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      pulse.connect(ctx.destination);
      pulse.start(0);
    }
    if (first) {
      master = ctx.createGain();
      master.gain.value = muted ? 0 : gain;
      master.connect(ctx.destination);
      connect(ctx, master);
    }
  }
  for (const type of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'])
    window.addEventListener(type, gesture, { capture: true, passive: true });

  function visibility(hide) {
    hidden = hide;
    if (!ctx) return;
    if (!hide) return resume();
    silent?.pause();
    // A quick app switch can deliver pageshow before suspend() finishes.
    ctx.suspend()?.then(resume, () => {});
  }
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));

  return {
    mute(value) {
      if (muted === value) return;
      muted = value;
      if (!ctx) return;
      const t = ctx.currentTime, level = master.gain;
      level.cancelScheduledValues(t);
      level.setValueAtTime(level.value, t);
      level.linearRampToValueAtTime(muted ? 0 : gain, t + mix.muteFadeSec);
      if (muted) silent?.pause();
      else resume();
    },
  };
}
