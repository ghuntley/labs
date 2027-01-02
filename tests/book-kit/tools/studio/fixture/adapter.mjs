export default {
  slug: 'fixture', title: 'Fixture',
  // opts.failFirst makes the first attempt at a shot fail, whatever ran before it.
  load(shot, ctx) { if (shot.opts?.failFirst && !ctx.attempt) throw new Error('flaky load'); return ctx.T.scene(shot.scene, { ...shot.opts, hud: shot.hud, seed: shot.seed }); },
  camera: (fn, ctx) => { ctx.T.camera(fn); },
  pose: ctx => ctx.T.pose(),
  actors: ctx => [{ id: 'ann', pos: [ctx.g.p.x, 0, 0], yaw: 0, hero: true }, { id: 'bob', pos: [3, 0, 0], yaw: 1 }],
  scenes: () => ['one', 'two', 'three'].map(id => ({ id, scene: id, at: 0.5 })),
  actions: { jump: (s, ctx) => ctx.T.skip(s) },
  audio: {
    lines: () => [{ id: 'hello', text: 'Hello there', speaker: 'ann', file: 'voice.bin', byteOffset: 1000, byteLength: 16044, duration: 0.5 }],
    voice(id) { return this.lines().find(l => l.id === (id.id || id)) || null; },
    music: (name, sec) => { const r = 48000, a = new Float32Array(Math.ceil(sec * r)); for (let i = 0; i < a.length; i++) { const t = i / r, b = (t * 2) % 1; a[i] = 0.3 * Math.sin(t * 2 * Math.PI * 110) * Math.exp(-b * 6) + 0.05 * Math.sin(t * 2 * Math.PI * 220); } return { pcm: a, rate: r, channels: 1, bpm: 120 }; } },
};
