// Capture adapter for the kit's studio tools and for ./capture.mjs. Runs inside the game page,
// over the ?trailer=1 hook. It must work on the untouched baseline and on the overhauled game,
// so it only relies on the hook, the simulation and the narrow surface of view.R.

// Tempos from ../audio/music.py.
const BPM = { theme: 76, home: 84, storm: 72, tense: 92, woods: 88, mystery: 96, night: 64, void: 50, uriel: 80, flight: 126, dread: 56, cosmos: 60, camazotz: 96, it: 72, ixchel: 66, love: 68, finale: 96 };
const DARK = ['cosmos', 'void', 'summit'];

const arr = v => [v.x, v.y, v.z];
const seeded = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export default ctx => {
  const T = () => ctx.T || window.__TRAILER__;
  const view = () => T().view;
  const V = a => new (T().THREE.Vector3)(a[0], a[1], a[2]);
  let campaign, tracks, allLines, spoken = null;

  const mods = async () => {
    campaign ||= await ctx.import('js/campaign.js');
    tracks ||= (await ctx.import('js/tracks.js')).TRACKS;
  };

  function headOf(a) {
    const v = view(), f = v.figs.get(a.id), e = v.eyeOf(a);
    if (f?.headPos && a.model !== 'brain' && !v.craft) {
      f.root.updateMatrixWorld(true);
      const h = f.headPos(V([0, 0, 0]));
      if (Number.isFinite(h.x) && h.distanceTo(e) < 1.2) { e.copy(h); e.y += a.model === 'beast' ? 0.12 : 0.07 * (a.h / 1.6); }
    }
    return e;
  }

  // Every voiced line of the game. byteOffset and byteLength locate a whole MP3 inside a chapter pack.
  async function lines() {
    if (allLines) return allLines;
    await mods();
    const out = [], seen = new Set();
    for (const ch of campaign.CHAPTERS) {
      const file = `assets/voice/ch${ch.n}`, index = await (await fetch(new URL(file + '.json', location.href))).json();
      for (const s of ch.scenes) for (const l of campaign.linesOf(await campaign.loadScene(s.i))) {
        const e = index[l.v]; if (!e || seen.has(l.v)) continue; seen.add(l.v);
        out.push({ id: l.v, text: l.t, speaker: l.w, direction: l.m, narration: l.w === 'n', scene: s.id, chapter: ch.n, file: file + '.bin', offset: 0, byteOffset: e[0], byteLength: e[1], duration: e[2] });
      }
    }
    return (allLines = out);
  }
  async function findLine(q) {
    const L = await lines(), k = typeof q === 'string' ? q : q.id || q.line || q.text;
    const l = L.find(x => x.id === k) || L.find(x => x.text.includes(k));
    if (!l) throw new Error(`no voiced line "${k}"`);
    return l;
  }
  // Moves the speaker's lips to a line chosen by say().
  function voiceOver(dt) {
    if (!spoken) return;
    const v = view(), g = T().game, { l, env } = spoken, t = spoken.t;
    spoken.t += dt;
    if (t < 0) { v.mouth = 0; return; }
    if (!spoken.on) {
      spoken.on = true; const line = { v: l.id, t: l.text, w: l.speaker, m: l.direction };
      if (g.talk) Object.assign(g.talk, { line, t, dur: l.duration, n: ++g.lineN });
      else { g.cueQ = []; g.cue = { line, t, dur: l.duration }; }
    }
    v.mouth = env?.length ? env[Math.floor(t * 50)] || 0 : T().voices.level(l.id, t) || 0;
    v.heard = { id: l.id, t };
    if (t > l.duration + 0.5) { spoken = null; v.mouth = null; v.heard = null; }
  }

  return {
    slug: 'wrinkle-in-time', title: 'A Wrinkle in Time',
    query: 'trailer=1', tierParam: 'q', hook: '__TRAILER__', reuse: 30,
    init: mods,
    engine: () => view().R.engine || null,
    graphics: () => { const R = view().R; return { host: R, renderer: R.engine?.renderer || R.host?.r || R.r, scene: R.scene, camera: R.cam, canvas: R.canvas || document.getElementById('scene') }; },

    // opts are those of __TRAILER__.scene, plus:
    //   near: [mark, metres]  stand that far short of a mark, facing it, having passed the stops before it
    //   pitch: radians        tilt of the following camera
    async load(shot) {
      const A = T(), { near, pitch, ...o } = shot.opts || {}, seed = shot.seed ?? 7;
      spoken = null;
      // Nothing a shot shows may depend on the shots before it: clear what the view carries over,
      // and give each figure and each emitter a random stream of its own.
      const P = Object.getPrototypeOf(A.view), poses = seeded(seed * 104729);
      A.view.figure = function (id, model, extra = {}, parent) { return P.figure.call(this, id, model, { seed: poses() * 10, ...extra }, parent); };
      A.view.setup = function (g) {
        Object.assign(this, { cine: null, hideHero: false, autoYaw: null, noMarks: true, peers: [], wisps: [], mouth: null, heard: null, fade: 0, fixT: 0, dof: 0, dofAt: 5, lens: 0, blasts: [], tesserDark: false });
        const R = this.R.host || this.R, fx = this.fx.host || this.fx, r = seeded(seed * 31);
        if ('time' in R) R.time = 0;
        if (R.flashes) R.flashes = [];
        for (const e of fx.emitters || []) e.acc = r();
        const w = fx.weather?.geometry?.attributes?.seed; if (w) { for (let i = 0; i < w.array.length; i++) w.array[i] = r(); w.needsUpdate = true; }
        Math.random = seeded(seed * 7919);
        return P.setup.call(this, g);
      };
      const s = await A.scene(shot.scene, { seed, hud: !!shot.hud, ...o });
      if (o.line && !s.line.includes(o.line)) throw new Error(`${shot.scene}: never reached "${o.line}"`);
      if (o.game && o.game !== true && A.game.def?.id !== o.game) throw new Error(`${shot.scene}: never reached game ${o.game}`);
      if (o.walk && A.game.mode !== 'walk') throw new Error(`${shot.scene}: never reached a walk`);
      const g = A.game, v = A.view;
      if (near) {
        let from = { x: g.p.x, z: g.p.z };
        for (let n = 0; n < 20 && g.explore; n++) {
          const sp = g.spots.find(x => x.kind === 'go'); if (!sp || sp.at === near[0]) break;
          const q = g.spotPos(sp); from = { x: q.x, z: q.z }; g.placeAt(g.p, q.x, q.z); g.visit(sp);
          for (let k = 0; k < 50 && g.talk; k++) { if (g.talk.ask) g.choose(0); else g.skipTalk(); }
        }
        g.events.length = 0;
        const m = g.L.marks[near[0]];
        const d = Math.hypot(from.x - m.x, from.z - m.z) || 1, k = Math.min(near[1], d) / d;
        const q = g.L.confine({ x: m.x + (from.x - m.x) * k, z: m.z + (from.z - m.z) * k });
        const yaw = Math.atan2(m.x - q.x, m.z - q.z);
        g.placeAt(g.p, q.x, q.z, yaw); v.yaw = yaw; v.snap = true;
        let i = 0;
        for (const id of [...g.follow, ...(g.lead ? [g.lead.who] : [])]) {
          const a = g.byId[id]; if (!a || a.hidden) continue;
          const ahead = g.lead?.who === id ? 2.5 : 0.8, side = (i++ % 2 ? -1 : 1) * 1.3;
          const p = g.L.confine({ x: q.x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, z: q.z + Math.cos(yaw) * ahead - Math.sin(yaw) * side });
          g.placeAt(a, p.x, p.z, yaw);
        }
      }
      if (pitch !== undefined) { v.pitch = pitch; v.snap = true; }
      return s;
    },
    step(dt, o = {}) {
      const A = T(), speed = o.speed ?? 1;
      voiceOver(dt * speed);
      if (o.draw === false) { const R = A.view.R, r = R.render; R.render = () => {}; try { return A.step(dt, speed); } finally { R.render = r; } }
      return A.step(dt, speed);
    },
    skip(sec) {
      if (!spoken) return T().skip(sec);
      for (let i = 0; i < Math.round(sec * 60); i++) this.step(1 / 60, { draw: false });
    },
    // fn(dt) -> { pos, look, fov, roll (degrees), focus, dof }
    camera(fn) {
      T().camera(fn ? (v, g, dt) => { const c = fn(dt); return { pos: V(c.pos), look: V(c.look), fov: c.fov || 45, roll: (c.roll || 0) * Math.PI / 180, dof: c.dof || 0, focus: c.focus }; } : null);
    },
    // The game's own orbit format, or { face: actor, angle, pitch, dist, drop, fov, dof } in degrees and metres.
    // Framing lives here so every capture tool and every build of the game frames a face alike.
    // Give such shots `at` of a second or more, so people have finished turning.
    nativeCamera(spec) {
      if (!spec.face) return T().camera(spec);
      const g = T().game, v = view(), a = g.byId[spec.face]; if (!a) throw new Error('no actor ' + spec.face);
      const D = Math.PI / 180, f = v.figs.get(a.id), head = headOf(a), k = Math.min(1.6, Math.max(0.85, a.h / 1.6));
      const d = (spec.dist ?? 1.05) * k, y = (f ? f.root.rotation.y : a.yaw) + (spec.angle ?? 20) * D, p = (spec.pitch || 0) * D;
      const look = head.clone(); look.y -= (spec.drop ?? 0.08) * k;
      const pos = v.clampCam(head, V([look.x + Math.sin(y) * d * Math.cos(p), look.y + Math.sin(p) * d, look.z + Math.cos(y) * d * Math.cos(p)]));
      const c = { pos, look, fov: spec.fov || 30, dof: spec.dof ?? 0.6, focus: pos.distanceTo(head) };
      T().camera(() => c);
    },
    hud(on) { document.getElementById('hud').hidden = !on; },

    actors() {
      const g = T().game, v = view(); if (!g) return [];
      const l = v.speaker(g), spk = l && g.actor(l.w);
      return g.actors.filter(a => !a.hidden).map(a => {
        const f = v.figs.get(a.id), yaw = f ? f.root.rotation.y : a.yaw;
        return { id: a.id, name: a.model, pos: [a.x, a.y, a.z], yaw, head: arr(headOf(a)), forward: [Math.sin(yaw), 0, Math.cos(yaw)], height: a.h, root: f?.root, figure: f?.figure, hero: a === g.p, speaking: a === spk, foe: a.id === 'red' || a.id === 'it' };
      });
    },
    clampCamera: (from, to) => arr(view().clampCam(V(from), V(to))),

    stats() {
      const R = view().R;
      if (ctx.generic) return {}; // studio measures these itself
      if (R.stats) return R.stats();
      const info = R.r?.info; if (!info) return {};
      return { calls: info.render.calls, tris: info.render.triangles, textures: info.memory.textures, geometries: info.memory.geometries };
    },
    state() {
      const A = T(), g = A.game, s = A.state();
      return { ...s, set: g.scene.set, look: g.st.look, speaker: g.line?.w || '', subject: A.view.shot?.subj?.id || '', game: g.game ? g.def.id : '' };
    },

    async scenes() {
      await mods();
      const out = [];
      for (const s of campaign.SCENES) {
        const sc = await campaign.loadScene(s.i), add = (id, label, opts, tags) => out.push({ id, label, group: sc.set, scene: s.id, opts, at: 1, tags: [sc.set, ...tags], expect: DARK.includes(sc.set) ? ['dark'] : [] });
        add(s.id, s.title, {}, []);
        const walk = sc.steps.find(st => st.k === 'explore');
        if (walk) add(`${s.id}-walk`, walk.goal, { walk: true, skip: 1 }, ['walk']);
        for (const st of sc.steps) if (st.k === 'game') add(`${s.id}-${st.id}`, st.title, { game: st.id, skip: 2 }, [st.engine]);
      }
      return out;
    },
    actions: {
      strike: (k = {}) => view().strike(typeof k === 'number' ? k : k.k ?? 1),
      act: ({ who, clip }) => view().figs.get(who)?.act(clip),
      idle: (on = {}) => { T().idle = on !== false && on?.on !== false; },
      hideHero: (on = {}) => { view().hideHero = on !== false && on?.on !== false; },
      marks: (on = {}) => { view().noMarks = on === false || on?.on === false; },
    },

    cues: () => T().cues().map(c => (c.say ? { t: c.t, name: 'voice', voice: c.say, chapter: c.ch } : { ...c, name: c.n, gain: c.v, rate: c.r })),
    audio: {
      sfx: (cues, sec) => T().mix(cues.filter(c => !c.voice).map(c => ({ t: c.t, n: c.n ?? c.name, v: c.v ?? c.gain, r: c.r ?? c.rate })), sec),
      music: async name => { await mods(); if (!tracks[name]) throw new Error(`no track ${name}; have ${Object.keys(tracks).join(', ')}`); return { file: `assets/audio/${name}.mp3`, offset: 0, duration: tracks[name], bpm: BPM[name], loop: true }; },
      tracks: async () => { await mods(); return Object.entries(tracks).map(([id, duration]) => ({ id, duration, bpm: BPM[id] })); },
      lines,
      voice: findLine,
    },
    // Lip sync for any line: it takes the place of the current line, or is spoken as an aside in play.
    say: async (line, { delay = 0, env } = {}) => {
      const l = await findLine(line);
      if (!env?.length) await T().voices.use(l.chapter);
      spoken = { l, env, t: -delay, on: false };
      return l.duration;
    },
  };
};
