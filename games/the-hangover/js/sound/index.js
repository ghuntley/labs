// Voices, music, ambience and effects. PLACEHOLDER. Must be importable in node.
// The shell owns the AudioContext (through ../../audio-session.js) and hands it over in attach().
export function createSound(o = {}) {
  let ctx = null, out = null; const vol = { master: 1, voice: 1, music: 0.8, effects: 0.9 };
  return {
    // Called once, after the first user gesture.
    attach(context, destination) { ctx = context; out = context.createGain(); out.connect(destination); },
    get ready() { return !!ctx; },
    volume(v) { Object.assign(vol, v); if (out) out.gain.value = vol.master; },
    // Fetch a chapter's voices. Safe to call before attach.
    async load(chapterId) {},
    unload(chapterId) {},
    // Seconds of recorded speech, or 0 when the line has no recording.
    length(chapterId, lineId) { return 0; },
    // Mouth openness 0..1 for a playing line, or null if unknown. May set line.viseme.
    mouth(line) { return null; },
    speak(chapterId, line) {},       // line: { id, who, text, t, sec, phone, radio, body }
    hush(line) {},                   // stop one line, or all when omitted
    play(name, o = {}) {},           // o: { pos, vol, rate, ground }
    loop(name, o = {}) { return { set(o) {}, stop() {} }; }, // engine and other held sounds: o { pos, vol, rate, load }
    music(id, o = {}) {},            // o: { energy, fade }
    energy(v) {},
    ambience(id) {},
    place(def) {},                   // reverb and acoustics for a place
    // Every frame: listener position and facing, plus the game for engines and footsteps.
    update(dt, g) {},
    pause(on) {},
    stopAll() {},
    // For the trailer: where a recorded line lives. -> { url, start, sec } | null
    locate(chapterId, lineId) { return null; },
  };
}
