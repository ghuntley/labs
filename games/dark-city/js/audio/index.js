// Music, ambience and effects. Placeholder: silent.
export function createAudio({ capture = false } = {}) {
  const log = [];
  let t = 0;
  const rec = (type, id, o) => { if (capture) log.push({ t, type, id, o }); };
  const handle = { set() {}, stop() {} };
  return {
    attach(ctx, out) {},
    async preload() {},
    sfx(id, o) { rec('sfx', id, o); return handle; },
    loop(id, o) { rec('loop', id, o); return handle; },
    music(id, o) { rec('music', id, o); },
    intensity(v) {},
    ambience(id, o) { rec('ambience', id, o); },
    listener(pos, fwd) {},
    duck(v) {},
    muffle(v) {},
    reverb(kind) {},
    volumes(v) {},
    pause(on) {},
    update(dt) { t += dt; },
    stopAll() {},
    cues: () => log,
    // Offline render of recorded cues for the trailer: returns an AudioBuffer.
    async mix(cues, seconds, sampleRate = 48000) { return null; },
  };
}
