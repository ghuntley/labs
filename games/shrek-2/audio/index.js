// Audio runtime. PLACEHOLDER: the audio owner replaces it. Must import cleanly in node.
export function createAudio(o = {}) {
  let ctx, out;
  return {
    attach(c, master) { ctx = c; out = master; },       // once, from a user gesture
    volumes(v) {},                                       // { music, sfx, voice } 0..1
    async load(chapter) {}, unload(chapter) {},
    duration(chapter, id) { return 0; },                 // seconds of recorded speech, 0 if none
    mouth(line) { return null; },                        // 0..1 while speaking; may set line.viseme
    say(chapter, line) {}, hush(line) {},
    sound(name, o = {}) {                                // { pos, vol, rate, surface }
      if (!ctx || !/^(ui_|prompt|coin|punch|pickup)/.test(name)) return;
      const s = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; s.frequency.value = (name === 'punch' ? 140 : name === 'coin' ? 990 : 520) * (o.rate || 1);
      g.gain.setValueAtTime(0.05 * (o.vol ?? 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); s.connect(g).connect(out); s.start(t); s.stop(t + 0.13);
    },
    music(id, o = {}) {}, intensity(v) {}, ambience(id, o = {}) {},
    update(dt, listener, state) {},                      // listener { pos, fwd }, state { scale, g }
    pause(on) {}, stopAll() {},
    find(kind, id, chapter) { return null; },            // for offline mixing: { url, start, dur } | null
  };
}
