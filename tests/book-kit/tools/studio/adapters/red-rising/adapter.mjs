// Studio adapter for Red Rising (engine family A: also close to left-hand-of-darkness,
// time-enough-for-love and feed). Copy to tests/red-rising/v2/adapter.mjs.
// Everything goes through window.__TRAILER__ and view.cine / view.figs. Where the overhaul
// replaces those, the generic studio fallbacks take over; adjust the marked spots.
const BPM = { theme: 72, mine: 88, hearth: 80, lament: 56, intrigue: 92, dread: 60, wonder: 72, gold: 84, journey: 104, war: 132, triumph: 92 };

export default async ctx => {
  const C = await ctx.import('js/campaign.js');
  const { VOICES } = await ctx.import('js/voices.js');
  const { TRACKS } = await ctx.import('js/tracks.js');
  let lines = null, speaking = null;

  const allLines = async () => {
    if (lines) return lines;
    lines = []; const seen = new Set();
    for (let ci = 0; ci < C.CHAPTERS.length; ci++) {
      const ch = C.CHAPTERS[ci], tab = VOICES[ch.f] || {}, data = await C.chapter(ci);
      data.scenes.forEach((sc, si) => {
        const walk = v => {
          if (Array.isArray(v)) return v.forEach(walk);
          if (!v || typeof v !== 'object') return;
          if (v.id && v.x && tab[v.id] && !seen.has(v.id)) { seen.add(v.id); lines.push({ id: v.id, text: v.x, speaker: v.w, direction: v.e, narration: !!v.n, duration: tab[v.id][2], scene: `${ch.n}.${si + 1}`, file: `assets/voice/${ch.f}.bin`, byteOffset: tab[v.id][0], byteLength: tab[v.id][1], raw: v }); }
          for (const k in v) if (typeof v[k] === 'object') walk(v[k]);
        };
        walk(sc.steps);
      });
    }
    return lines;
  };
  const findLine = async q => {
    const L = await allLines(), k = typeof q === 'string' ? q : q.id || q.line || q.text;
    const l = L.find(l => l.id === k) || L.find(l => l.text.includes(k));
    if (!l) throw new Error(`no voiced line "${k}"`);
    return l;
  };
  const strip = ({ raw, ...l }) => l;

  return {
    slug: 'red-rising', title: 'Red Rising',
    // The hook's own scene options: until ('play'|'choice'|'explore'|line text), n, play, skip, pos, idle, mood, d, hide, gap.
    async load(shot) {
      const T = ctx.T, v = T.view; speaking = null; v.voice = null;
      if (!C.sceneById(shot.scene) && shot.scene !== 'cross') throw new Error(`unknown scene ${shot.scene}`);
      if (v.R && 'time' in v.R) v.R.time = 10;
      v.time = 10; v.keyK = 0.5; v.dof = 0;
      // The original renderer captures an empty environment when the previous scene hid the sky.
      if (v.R?.sky?.mesh) v.R.sky.mesh.visible = true;
      const { gap, ...opts } = shot.opts || {};
      const r = await T.scene(shot.scene, { seed: shot.seed, ...opts, hud: shot.hud });
      // opts.gap holds a pursuer at a fixed distance so it stays in frame.
      if (gap !== undefined && T.game.mode) { T.game.mode.gap = gap; T.each = g => { if (g.mode) g.mode.gap = gap; }; }
      return r;
    },
    step(dt, { speed, draw }) {
      const T = ctx.T;
      if (speaking) { speaking.t += dt * speed; for (const q of speaking.list) if (!q.on && speaking.t >= q.t0) { q.on = true; q.start(); } }
      return draw ? T.step(dt, speed) : ctx.generic.dry(() => T.step(dt, speed));
    },
    async skip(sec) { if (speaking) speaking.t += sec; ctx.T.skip(sec); },
    camera(fn) {
      const T = ctx.T, v = T.view;
      if (!fn) { T.camera(null); return; }
      T.camera((view, g, dt) => {
        const p = fn(dt), c = ctx.nativePose(p);
        // The view eases its lens; ours must land on the frame.
        if (view.fov !== undefined) { view.fov = p.fov; view.camPos.copy(c.pos); view.camAt.copy(c.look); }
        // Shadows and pooled lights follow this point.
        if (v.focus?.copy && c.pos.distanceTo(c.look) < 60) v.focus.copy(c.look);
        return c;
      });
    },
    actors() {
      const g = ctx.g, v = ctx.view; if (!g?.actors || !v?.figs) return null;
      const out = [];
      for (const a of [g.p, ...g.actors.filter(a => a !== g.p)]) {
        if (a.hidden || a.gone) continue;
        const f = v.figs.get(a.id); if (!f?.root) continue;
        const fig = f.figure || (f.stages ? f : null); // kit Figure after adoption
        out.push({ id: a === g.p ? a.who || 'hero' : a.who, root: f.root, figure: fig, headBone: !f.isBeast && !fig && f.bone ? f.bone('head') : undefined,
          height: f.height, yaw: a.yaw, hero: a === g.p, speaking: g.speaker === a, foe: (a.role === 'foe' || a.role === 'chaser') && a.act !== 'down',
          ...(f.isBeast || a.horse || a.mount ? { pos: [a.x, a.y, a.z], mounted: !f.isBeast } : {}) });
      }
      return out;
    },
    clampCamera(from, to) { const v = ctx.view; return v.clampCam && v.L ? v.clampCam(ctx.v3(from), ctx.v3(to)) : to; },
    state() { const g = ctx.g; return { ...ctx.T.state(), set: g.scene.set, mood: g.mood, music: g.scene.music }; },
    async scenes() {
      const out = [];
      for (const s of C.SCENES) {
        const sc = (await C.chapter(s.ci)).scenes[s.si], play = sc.steps.some(x => x.t === 'play');
        out.push({ id: s.id, label: `${s.id} ${s.title}`, group: sc.set, tags: [s.kind, ...(/night|dark/.test(sc.mood || '') ? ['night'] : [])], scene: s.id, opts: play ? { until: 'play' } : s.kind === 'explore' ? { until: 'explore' } : { n: 1 }, at: play ? 3 : 1 });
      }
      return out;
    },
    actions: {
      idle(on = true) { ctx.T.idle = on !== false && on?.on !== false; },
      hideHero(on = true) { ctx.view.hideHero = !!on; },
      advance() { ctx.g.advance(); },
      fury() { if (ctx.g.mode) ctx.g.mode.fury = 100; },
      place({ who = 'hero', x, z, yaw }) { const g = ctx.g, a = who === 'hero' ? g.p : g.who(who); g.put(a, { x, z, yaw }); },
    },
    // Lip sync: the speaker's mouth follows the loudness envelope of the line.
    async say(line, { delay = 0, env, who } = {}) {
      const l = await findLine(line), g = ctx.g, v = ctx.view;
      const raw = { ...l.raw, ...(who ? { w: who } : {}) }; delete raw.n;
      const start = () => {
        if (!g.mode || g.mode === g.idle) { g.say(raw); g.talk.dur = 1e9; g.events.length = 0; if (ctx.shot.hud) ctx.T.hud?.line(g, raw, false); }
        else { g.bark = raw; g.barkT = 1e9; }
      };
      speaking ||= { t: 0, list: [] };
      const k = { t0: speaking.t + delay, env: env || [], start, on: false };
      speaking.list.push(k);
      if (!delay) { k.on = true; start(); }
      else if (speaking.list.length === 1) { k.on = true; start(); }
      v.voice = () => { for (const q of speaking.list) { const i = Math.floor((speaking.t - q.t0) * 50); if (i >= 0 && i < q.env.length) return q.env[i]; } return 0; };
      return l.duration;
    },
    cues() { return ctx.T.cues().filter(c => c.n); },
    // Offline render savings for the original renderer (see `studio trailer bench`).
    savings: {
      'fxaa-only': { about: 'rely on the FXAA pass and drop 4x MSAA', apply() { const t = ctx.view.R?.post?.scene; if (ctx.engine || !t?.samples || ctx.view.R.q?.fxaa === false) return false; t.samples = 0; t.dispose(); } },
      'lean-relief': { about: 'fewer parallax steps', async apply() { if (ctx.engine) return false; const { settings } = await ctx.import('js/gfx/materials.js'); if (!settings?.pom) return false; settings.pom = Math.min(settings.pom, 12); } },
      'baked-sky': { about: 'bake the sky into a cube map', apply() { const R = ctx.view.R; if (ctx.engine || !R?.bakeSky) return false; R.q.skyBake = 2048; } },
    },
    audio: {
      async lines() { return (await allLines()).map(strip); },
      async voice(q) { return strip(await findLine(q)); },
      tracks() { return Object.entries(TRACKS).map(([id, duration]) => ({ id, duration, bpm: BPM[id] })); },
      music(id) { if (!TRACKS[id]) throw new Error(`no track ${id}; have ${Object.keys(TRACKS).join(', ')}`); return { file: `assets/audio/${id}.mp3`, offset: 0.5, duration: TRACKS[id], bpm: BPM[id], loop: true }; },
    },
  };
};
