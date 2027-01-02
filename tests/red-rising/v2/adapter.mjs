// Capture adapter for the studio tools (and for capture.mjs beside it). Runs inside the game page
// against both the untouched baseline and the overhauled game, so it only uses the public surface
// of window.__TRAILER__ and the View, and probes for renderer internals.
const arr = v => [v.x, v.y, v.z];

export default async function (ctx) {
  const T = ctx.T, view = T.view, V = (x, y, z) => new T.THREE.Vector3(x, y, z);
  const { SCENES } = await ctx.import('js/campaign.js');
  const { VOICES } = await ctx.import('js/voices.js');
  const { TRACKS } = await ctx.import('js/tracks.js');
  const { rng } = await ctx.import('js/util.js');
  const engine = () => T.engine || view.engine || view.R.engine || null;
  const game = () => T.game;

  const find = who => {
    const g = game(), live = g.actors.filter(a => !a.hidden);
    if (who === 'hero') return g.p;
    if (who === 'speaker') return g.speaker || g.p;
    if (who === 'foe') return g.mode?.boss || g.mode?.alive?.[0] || live.find(a => a.role === 'chaser' || a.role === 'foe');
    return live.find(a => a.who === who || a.id === who) || g.who(who);
  };
  const head = a => {
    const f = view.figs.get(a.id);
    if (f && !f.isBeast && f.worldOf) { const p = f.worldOf('head', V()); p.y += 0.09 * (f.height / 1.75); return p; }
    return V(a.x, a.y + view.eye(a), a.z);
  };
  let chapter = '', cost = null;

  return {
    slug: 'red-rising', title: 'Red Rising', query: 'trailer=1', tierParam: 'q', hook: '__TRAILER__', reuse: 8,
    ready: c => !!c.T,
    engine,
    gfx: () => ({ host: view.R, renderer: engine()?.renderer || view.R.r, scene: view.R.scene, camera: view.R.cam, canvas: view.R.canvas || document.getElementById('scene') }),

    async load(shot) {
      const o = { ...(shot.opts || {}), hud: !!shot.hud, seed: shot.seed ?? 7 };
      if (o.cam === undefined && shot.cam && shot.cam !== 'game') o.cam = { d: 5 }; // keep the gameplay camera from easing in first
      chapter = SCENES.find(s => s.id === shot.scene)?.ch.f || '';
      // Renderer clocks carry over between shots in one page; start each from the same time.
      view.time = 0; if (typeof view.R.time === 'number') view.R.time = 0;
      view.keyK = undefined; view.shiftV = 0; view.lookT = 9; view.dof = 0;
      // The baseline renderer captures an empty environment when the previous scene hid the sky.
      if (view.R.sky?.mesh) view.R.sky.mesh.visible = true;
      // Loading assets draws on Math.random only the first time, so reseed once they are in.
      const pre = view.preload;
      view.preload = async g => { await pre.call(view, g); Math.random = rng(o.seed); };
      try { await T.scene(shot.scene, o); } finally { delete view.preload; }
      // three.js draws on Math.random too, so give each figure a fixed idle phase.
      for (const [id, f] of view.figs) if (typeof f.t === 'number') { f.t = (id * 1.37) % 5; f.blinkT = 3; }
      // opts.gap holds a pursuer at a fixed distance so it shares the frame
      if (o.gap !== undefined && game().mode) { game().mode.gap = o.gap; T.each = g => { if (g.mode) g.mode.gap = o.gap; }; }
      if (o.cam === undefined) T.camera(null);
      if (o.yaw !== undefined) { view.yaw = o.yaw; view.lookT = -1e3; view.snap = true; }
    },
    step(dt, { speed = 1, draw = true } = {}) {
      if (draw) return T.step(dt, speed);
      const r = view.R.render; view.R.render = () => {};
      try { return T.step(dt, speed); } finally { view.R.render = r; }
    },
    skip(sec) { T.skip(sec); },
    camera(fn) {
      if (!fn) return T.camera(null);
      T.camera((v, g, dt) => { const c = fn(dt); return { pos: V(...c.pos), look: V(...c.look), fov: c.fov || 45, roll: (c.roll || 0) * Math.PI / 180, dof: c.dof || 0, focus: c.focus, k: 1000 }; });
    },
    nativeCamera(spec) {
      // { set: 'reveal' } uses a camera authored in the layout
      if (spec.set) { const [pos, look] = game().L.cams[spec.set]; return this.camera(() => ({ pos, look, fov: spec.fov || 55, dof: spec.dof })); }
      T.camera(spec);
    },
    hud(on) { document.getElementById('hud').hidden = !on; },
    actors() {
      const g = game();
      return g.actors.filter(a => !a.hidden).map(a => {
        const f = view.figs.get(a.id);
        return { id: a.who, name: a.who, pos: [a.x, a.y, a.z], yaw: a.yaw, head: arr(head(a)), forward: [Math.sin(a.yaw), 0, Math.cos(a.yaw)],
          height: f?.height || 1.75, root: f?.root, hero: a === g.p, speaking: a === g.speaker, foe: a.role === 'foe' || a.role === 'chaser' };
      });
    },
    clampCamera(from, to) { return arr(view.clampCam(V(...from), V(...to))); },
    async settle() { await view.settled?.(); },
    // Count every pass of one frame; the baseline renderer resets its counters per pass.
    init() {
      const r = view.R.r; if (!r?.info || engine()) return;
      const draw = view.R.render.bind(view.R);
      view.R.render = (...a) => { r.info.autoReset = false; r.info.reset(); draw(...a); cost = { calls: r.info.render.calls, tris: r.info.render.triangles, programs: r.info.programs?.length, textures: r.info.memory.textures }; };
    },
    stats() { const e = engine(); return e?.stats ? e.stats() : cost || {}; },
    state() { const g = game(); return { ...T.state(), set: g.L.course ? `course-${g.L.course.id}` : g.L.id, look: view.st.look?.key, speaker: g.speaker?.who || null }; },
    scenes() { return SCENES.map(s => ({ id: s.id, label: `${s.id} ${s.title}`, scene: s.id, opts: {}, tags: [s.kind] })); },
    find,

    actions: {
      fury() { if (game().mode) game().mode.fury = 100; },
      idle({ on = true }) { T.idle = on; },
    },

    cues: () => T.cues().map(c => (c.voice ? { t: c.t, voice: c.voice } : { t: c.t, name: c.n, gain: c.v ?? 1, rate: c.r ?? 1 })),
    audio: {
      sfx: (cues, sec) => T.mix(cues.filter(c => c.name).map(c => ({ t: c.t, n: c.name, v: c.gain, r: c.rate })), sec),
      music: name => ({ file: `assets/audio/${name}.mp3`, offset: 0.5, duration: TRACKS[name] }),
      // Each line is its own MP3 stream inside the chapter pack: offset and bytes address it.
      voice(id) {
        id = id.id || id; const f = VOICES[chapter]?.[id] ? chapter : Object.keys(VOICES).find(k => VOICES[k][id]);
        if (!f) return null; const [offset, bytes, duration] = VOICES[f][id];
        return { file: `assets/voice/${f}.bin`, offset, bytes, duration, unit: 'bytes' };
      },
      tracks: () => Object.entries(TRACKS).map(([id, duration]) => ({ id, duration })),
    },
  };
}
