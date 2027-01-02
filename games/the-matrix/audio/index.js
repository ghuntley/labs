// Audio runtime. PLACEHOLDER implementation of the contract; the audio owner replaces it.
// Must be importable in node without touching browser globals at import time.
export function createAudio(o = {}) {
  let ctx = null, out = null;
  const A = {
    // Called once from a user gesture with the shared AudioContext and master gain.
    attach(c, master) { ctx = c; out = master; },
    setVolumes(v) {},                       // {master, music, sfx, voice} 0..1
    async loadChapter(id) {},               // fetch that chapter's voice pack and music
    unloadChapter(id) {},
    voiceDur(chapter, id) { return 0; },    // seconds, or 0 when unknown
    mouth(line) { return null; },           // 0..1 loudness of the playing line, or null
    say(chapter, line) {}, stopVoice() {},
    sfx(name, p = {}) {
      if (!ctx || !/ui_|qte|punch|pistol/.test(name)) return;
      const os = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; os.frequency.value = name === 'punch' ? 110 : 660; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); os.connect(g).connect(out); os.start(t); os.stop(t + 0.1);
    },
    music(id, p = {}) {}, intensity(v) {}, ambience(id, p = {}) {},
    // listener: {pos, fwd}; state: {scale, paused, duck}
    update(dt, listener, state) {},
    pause(on) {}, stopAll() {},
    // For trailers: resolve raw audio for offline mixing. -> {url, start, dur} | null
    locate(kind, id, chapter) { return null; },
  };
  return A;
}
