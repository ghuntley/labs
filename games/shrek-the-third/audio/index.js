// Audio runtime. PLACEHOLDER: the audio owner replaces this. Importable in node.
// o: {url(path) -> stamped URL, capture}
export function createAudio(o = {}) {
  let ctx = null, out = null, vol = 1;
  return {
    attach(c, master) { ctx = c; out = master; },          // once, from a user gesture
    setVolumes(v) { vol = (v.master ?? 1) * (v.sfx ?? 1); }, // {master, music, sfx, voice}
    async loadChapter(id) {}, unloadChapter(id) {},
    voiceDur(chapter, id) { return 0; },                   // seconds, 0 if unknown
    mouth(line) { return null; },                          // 0..1 or null
    say(chapter, line) {}, stopVoice(line) {},
    sfx(name, p = {}) {
      if (!ctx || !vol || !/ui_|prompt|coin|punch|pickup|note/.test(name)) return;
      const os = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; os.type = 'triangle'; os.frequency.value = (name.startsWith('punch') ? 140 : 620) * (p.rate || 1);
      g.gain.setValueAtTime(0.08 * vol * (p.vol ?? 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); os.connect(g).connect(out); os.start(t); os.stop(t + 0.13);
    },
    music(id, p = {}) {}, intensity(v) {}, ambience(id, p = {}) {},
    update(dt, listener, state) {},                        // {pos, fwd}, {scale, g}
    pause(on) {}, stopAll() {},
    locate(kind, id, chapter) { return null; },            // -> {url, start, dur} for offline mixing
  };
}
