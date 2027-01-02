// Capture adapter for Recursion. Runs inside the game page, under the kit's studio tools
// (tests/book-kit/tools/studio) or under ./capture.mjs. It drives the ?trailer=1 hook and
// works against both the baseline and the overhauled game.
//
// shot.scene is "<chapter>.<scene id>" (or "<chapter>/<scene id>"), "coop" or "vista".
// shot.opts: { step, line, at, warm, place:[x,z,yaw], yaw, pitch, echo, fx:[[name,...args]], still, speak, marks, set, look }
//   step   index, 'explore', an engine ('run', 'map', ...) or a set piece id
//   line   part of a voiced line to open on
//   still  keep the player where they stand while exploring
//   marks  draw objective markers even without the HUD
//   speak  seconds into `line` at which the mouth is caught
//   yaw and pitch are degrees for the follow camera.
// cam: { native: { face: <who>, angle, pitch, frame, fov } } frames a face and hides whoever stands in the way.
// cam: { native: { pos, look, fov, show: [<who>...] } } is a fixed camera that unhides actors.
// cam: { native: { vista: true } } uses the set's own establishing camera.
// cam: { pos, look, fov } also works in capture.mjs.

const DEG = Math.PI / 180;
const FRAME = { face: 0.5, bust: 0.8, waist: 1.2, body: 2.2 };
const linesOf = (walk, st) => [...walk(st.body), ...(st.barks || []), ...(st.spots || []).flatMap(p => [...walk(p.body)]), ...(st.cues || []), ...(st.asks || []), ...(st.bits || []).map(b => b.line).filter(Boolean)];
const pcm = b64 => ({ pcm: b64, channels: 2, rate: 48000 });

export default ctx => {
  let T = ctx.T; const V = () => T.view;
  let game, chapters = [], lines = null, free = false;
  const cam = () => V().R.cam;
  const vec = v => [v.x, v.y, v.z];
  const show = (e, a) => { e.alpha = a; if (e.f.opacity) e.f.opacity(a); else e.f.u.uAlpha.value = a; e.f.root.visible = a > 0.03; };

  // The hook draws one frame when a scene opens. Nobody sees it.
  const undrawn = async fn => { const v = V(); v.render = () => {}; try { return await fn(); } finally { delete v.render; } };

  const allLines = async () => {
    if (lines) return lines;
    lines = [];
    for (const c of chapters) {
      const index = await fetch(new URL(`assets/voice/ch${c.n}.json`, location.href)).then(r => (r.ok ? r.json() : {}));
      for (const s of c.scenes) for (const st of s.steps) for (const l of linesOf(game.walk, st)) {
        const e = l.t && index[l.v];
        if (e) lines.push({ id: l.v, text: l.t, speaker: l.w, direction: l.m, mood: l.m, duration: e[2], ch: c.n, scene: `${c.n}.${s.id}`, file: `assets/voice/ch${c.n}.bin`, byteOffset: e[0], byteLength: e[1] });
      }
    }
    return lines;
  };
  const findLine = async q => {
    const L = await allLines(), k = typeof q === 'string' ? q : q.id || q.line || q.text, ch = q.ch ?? T.game?.ch.n;
    const l = L.find(l => l.id === k) || L.find(l => l.ch === ch && l.text.includes(k)) || L.find(l => l.text.includes(k));
    if (!l) throw new Error(`no voiced line "${k}"`);
    return l;
  };
  const bind = fn => T.camera((c, t) => {
    const p = fn(1 / 60); if (!p) return;
    c.position.fromArray(p.pos); c.up.set(0, 1, 0); c.lookAt(...(p.look || p.target));
    if (p.roll) c.rotateZ(p.roll * DEG);
    if (p.fov) c.fov = p.fov;
    if (p.focus) V().R.fx.focus = p.focus;
    if (p.dof !== undefined) V().R.fx.dof = p.dof;
  });

  const api = {
    slug: 'recursion', title: 'Recursion',
    query: 'trailer=1', tierParam: 'q', hook: '__TRAILER__', reuse: 12,
    ready: c => !!c.T,
    async init() {
      T = ctx.T;
      game = await ctx.import('core/game.js');
      chapters = await Promise.all(T.CHAPTERS.map(c => ctx.import(`story/ch${c.n}.js`).then(m => m.default)));
      // The game hides whoever blocks its own shot. Cameras it did not choose keep everyone.
      const v = V(), own = v.camera;
      v.camera = function (...a) { const r = own.apply(this, a); if (free) { this.occl.clear(); this.hideMe = false; } return r; };
    },
    graphics: () => ({ host: V().R, renderer: V().R.r, scene: V().R.scene, camera: cam(), canvas: V().R.canvas }),
    engine: () => V().R.engine || null,

    async load(shot) {
      const { place, yaw, pitch, echo, fx, still, speak, marks, ...o } = shot.opts || {};
      const common = { seed: shot.seed ?? 7, hud: !!shot.hud, ...o };
      free = false;
      if (still) common.script = (i, t, a) => { if (a.game?.mode !== 'explore') return i; a.game.route = null; return {}; };
      common.prep = a => {
        if (marks) a.view.hideMarks = false;
        if (place) a.place(...place);
        if (yaw !== undefined) a.view.yaw = yaw * DEG;
        if (pitch !== undefined) a.view.pitch = pitch * DEG;
        if (echo) { a.game.setEcho(true); a.view.st.echo = 1; }
      };
      const [ch, id, look] = String(shot.scene).split(/[./]/);
      await undrawn(() => (ch === 'coop' ? T.coop(common) : ch === 'vista' ? T.vista({ ...(id ? { set: id, look } : {}), ...common }) : T.scene({ ch: +ch, id, ...common })));
      if (speak !== undefined && o.line) await T.line(+ch, o.line, -speak);
      for (const f of fx || []) T.fx(...f);
    },
    async settle() {
      await Promise.all([...V().people.values()].map(e => e.job));
      // a recorded face on a screen arrives a moment later
      for (let i = 0; i < 100 && V().screenFor && !V().screen; i++) await new Promise(r => setTimeout(r, 50));
    },
    step: (dt, { speed = 1, draw = true } = {}) => T.step(dt, speed, draw),
    skip: sec => T.skip(sec),
    camera(fn) {
      free = !!fn;
      if (!fn) return T.camera(null);
      const v = V(), g = T.game; v.occl.clear(); v.hideMe = false;
      for (const e of v.people.values()) if (e.f && !e.leaving && !(e.a.layer === 'echo' && !g?.echo)) show(e, e.want ?? 1);
      bind(fn);
    },
    nativeCamera(spec) {
      free = false;
      if (spec.from) return T.camera(spec);
      const v = V();
      let pose = spec;
      if (!spec.vista && !spec.face && !spec.pos) throw new Error('capture.mjs reads only fixed and native cameras; use studio for ' + JSON.stringify(spec));
      if (spec.vista) pose = { pos: v.K.vista.pos, look: v.K.vista.at, fov: spec.fov || 55, dof: 0 };
      if (spec.face) {
        const all = api.actors(), a = all.find(q => q.id === spec.face || q.look === spec.face || (spec.face === 'speaker' && q.speaking) || (spec.face === 'hero' && q.hero));
        if (!a) throw new Error('no actor ' + spec.face);
        const h = FRAME[spec.frame || 'face'], an = a.yaw + (spec.angle ?? 20) * DEG, p = (spec.pitch || 0) * DEG, dist = spec.dist || h / 2 / Math.tan((spec.fov || 30) * DEG / 2);
        const pos = api.clampCamera(a.head, [a.head[0] + Math.sin(an) * dist * Math.cos(p), a.head[1] + Math.sin(p) * dist, a.head[2] + Math.cos(an) * dist * Math.cos(p)]);
        const d = Math.hypot(pos[0] - a.head[0], pos[1] - a.head[1], pos[2] - a.head[2]);
        pose = { pos, look: [a.head[0], a.head[1] - 0.03 - (h - 0.5) * 0.4, a.head[2]], fov: 2 * Math.atan(h / 2 / d) / DEG, focus: d, dof: 0.8 };
        // the game's own choice of whom to hide does not fit this lens
        if (v.shot && T.game) {
          const lx = pos[0] - a.head[0], lz = pos[2] - a.head[2], ll = Math.hypot(lx, lz) || 1;
          v.shot.occ = all.filter(o => {
            if (o === a) return false;
            const al = ((o.pos[0] - a.head[0]) * lx + (o.pos[2] - a.head[2]) * lz) / ll, pe = Math.abs((o.pos[0] - a.head[0]) * lz - (o.pos[2] - a.head[2]) * lx) / ll;
            return al > 0.1 && al < ll + 0.6 && pe < 0.5 + 0.4 * al;
          }).map(o => T.game.who(o.id));
          for (const e of v.people.values()) if (e.f && !v.shot.occ.includes(e.a)) e.alpha = 1;
        }
      }
      for (const w of spec.show || []) api.reveal(w);
      bind(() => pose); return pose;
    },
    hud: on => { document.getElementById('hud').hidden = !on; },

    actors() {
      const v = V(), g = T.game || T.kase; if (!g || v.cv) return [];
      const line = v.line;
      return [...v.people.values()].filter(e => e.f && !e.leaving).map(e => {
        const a = e.a, hero = e.id === 'me', h = v.head(a, e.id), f = T.game ? v.facing(a) : a.yaw, y = v.K.floorAt(a.x, a.z);
        return { id: a.who, name: a.who, look: e.look, pos: [a.x, y, a.z], yaw: f, head: [h.x, h.y, h.z], forward: [Math.sin(f), 0, Math.cos(f)], height: h.y - y + 0.12, root: e.f.root, figure: e.f.figure, hero, speaking: !!line && line.w === a.who && !line.fx };
      });
    },
    // Shows an actor the game's own camera had hidden.
    reveal(id) {
      const v = V(), g = T.game; if (!g || !v.shot) return;
      const a = g.who(id); v.shot.occ = v.shot.occ.filter(o => o !== a);
      const e = v.people.get(a === g.p ? 'me' : id); if (e) e.alpha = 1;
    },
    clampCamera(from, to) {
      const v = V(), K = v.K; if (!K || v.cv) return to;
      let t = v.clip(from[0], from[2], to[0], to[2]);
      const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      if (K.sight && t > 0) { const p = to.map((x, i) => from[i] + (x - from[i]) * t), c = K.sight.clear(...from, ...p, 0.4); if (c < d * t) t = Math.max(0.3, c - 0.2) / d; }
      return to.map((x, i) => from[i] + (x - from[i]) * t);
    },
    state() {
      const v = V(), c = cam();
      return { ...T.state(), set: v.cv ? 'course' : v.setKey, shot: v.shot?.key || null, music: T.game?.sc.music, cam: { pos: vec(c.position), fov: c.fov } };
    },
    // Every scene: its opening line, and its first exploration or set piece.
    scenes() {
      const out = [];
      for (const c of chapters) for (const s of c.scenes) {
        const scene = `${c.n}.${s.id}`, tags = [s.set, `${s.set}:${s.look}`];
        const expect = s.set === 'void' && s.look === 'dark' ? ['black', 'empty'] : undefined; // darkness inside the pod is the scene
        if (/night|dark|moon|frozen/.test(s.look)) tags.push('night');
        if (/snow|mist/.test(s.look)) tags.push(s.look === 'mist' ? 'fog' : 'snow');
        if (s.set === 'void') tags.push('space');
        s.steps.forEach((st, k) => {
          if (k && st.k === 'talk') return;
          out.push({ id: `${c.n}-${s.id}-${k}`, label: `${s.title}${st.title ? ': ' + st.title : ''}`, group: s.set, scene, opts: { step: k, ...(st.k === 'game' && !st.asks.length ? { at: 4 } : {}) }, tags: [...tags, st.engine || st.k], ...(expect && st.k !== 'game' ? { expect } : {}) });
        });
      }
      return out;
    },
    actions: {
      fx: a => (Array.isArray(a) ? T.fx(...a) : T.fx(a.name, ...(a.args || []))),
      echo: on => T.game.setEcho(on !== false),
      place: ([x, z, yaw]) => T.place(x, z, yaw),
      hold: (on = true) => { T.hold = !!on; },
    },
    cues: () => T.cues(),
    say: async (line, { delay = 0 } = {}) => { const l = await findLine(line); return (await T.line(l.ch, l.text, delay)).sec; },
    audio: {
      lines: allLines,
      voice: findLine,
      tracks: () => Object.entries(T.MOODS).map(([id, m]) => ({ id, bpm: m.bpm })),
      music: async (id, sec = 32) => ({ ...pcm(await T.audio({ sec, moods: [[0, id]], music: 0.8, sfx: 0 })), bpm: T.MOODS[id]?.bpm }),
      sfx: async (cues, sec) => pcm(await T.audio({ sec, cues, music: 0, sfx: 0.8 })),
    },

    // Used only by ./capture.mjs. Studio measures and reads back by itself.
    local: {
      // Frames drawn in place before a still. One is enough until the renderer accumulates over time.
      frames: () => (V().R.engine ? 16 : 1),
      // Lets assets arrive and temporal history reset before the still.
      async prepare() { const e = V().R.engine; await e?.impl?.prepare?.(); e?.impl?.cut?.(); },
      // Renders fewer pixels without changing the layout the camera frames for.
      scale(k) { const v = V(); if (v.fixScale) v.fixScale(k, innerWidth, innerHeight); else { v.R.fixed = k; v.R.resize(innerWidth, innerHeight, 1); } },
      stats() {
        const R = V().R; if (R.stats) return R.stats();
        const i = R.r.info; return { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length };
      },
      // The frame just drawn, after `settle` more frames in place where the renderer can draw those itself.
      grab: ({ type = 'image/jpeg', quality = 0.92, settle = 0 } = {}) => {
        const R = V().R, im = R.engine?.impl;
        return im?.capture ? im.capture(type, { quality, settle }) : R.canvas.toDataURL(type, quality);
      },
      settles: () => !!V().R.engine?.impl?.capture,
    },
  };
  return api;
};
