// Audio. PLACEHOLDER: the audio owner replaces this. Must import cleanly in node.
export function createAudio(o = {}) {
  let ctx, out;
  return {
    attach(c, master) { ctx = c; out = master; },          // once, after a user gesture
    volumes(v) {},                                          // { master, music, sfx, voice } 0..1
    async load(chapter) {},                                 // voice pack and music for a chapter
    unload(chapter) {},
    length(chapter, id) { return 0; },                      // seconds of recorded speech, 0 if none
    mouth(line) { return null; },                           // 0..1; may also set line.viseme
    say(chapter, line) {}, hush(line) {},
    sound(name, o = {}) {
      if (!ctx || !/^(ui_|prompt|pickup|punch|slap)/.test(name)) return;
      const s = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime; s.frequency.value = (/punch|slap/.test(name) ? 120 : 520) * (o.rate || 1);
      v.gain.setValueAtTime(0.06, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.12); s.connect(v).connect(out); s.start(t); s.stop(t + 0.13);
    },
    music(id, o = {}) {}, energy(v) {}, ambience(id) {},
    update(dt, listener, state) {},                         // listener { pos, fwd }, state { speed, g }
    pause(on) {}, stopAll() {},
    locate(kind, id, chapter) { return null; },             // for trailers: { url, start, dur }
  };
}
