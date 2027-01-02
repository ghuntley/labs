// Studio adapter for Recursion. Copy to tests/recursion/v2/adapter.mjs.
// shot.scene is "<chapter>/<scene id>", e.g. "4/deck", or "coop", or "vista/<set>/<look>".
// shot.opts go to __TRAILER__.scene: { step, line, at, warm }. opts.place = [x, z, yaw].
export default async ctx => {
  const { CHAPTERS } = await ctx.import('story/index.js');
  const { walk } = await ctx.import('core/game.js');
  const chapters = new Map();
  const chapter = n => { if (!chapters.has(n)) chapters.set(n, ctx.import(`story/ch${n}.js`).then(m => m.default)); return chapters.get(n); };
  let lines = null, custom = false;

  const allLines = async () => {
    if (lines) return lines;
    lines = [];
    for (const c of CHAPTERS) {
      const [ch, index] = await Promise.all([chapter(c.n), fetch(ctx.url(`assets/voice/ch${c.n}.json`)).then(r => (r.ok ? r.json() : {}))]);
      for (const sc of ch.scenes) for (const st of sc.steps) {
        const all = [...walk(st.body), ...(st.barks || []), ...(st.spots || []).flatMap(s => [...walk(s.body)]), ...(st.cues || []), ...(st.asks || []), ...(st.bits || []).filter(b => b.line).map(b => b.line)];
        for (const l of all) { const e = l.t && index[l.v]; if (e) lines.push({ id: l.v, text: l.t, speaker: l.w, direction: l.m, duration: e[2], ch: c.n, scene: `${c.n}/${sc.id}`, file: `assets/voice/ch${c.n}.bin`, byteOffset: e[0], byteLength: e[1] }); }
      }
    }
    return lines;
  };
  const findLine = async q => { const L = await allLines(), k = typeof q === 'string' ? q : q.id || q.line || q.text; const l = L.find(l => l.id === k) || L.find(l => (!q.ch || l.ch === q.ch) && l.text.includes(k)); if (!l) throw new Error(`no voiced line "${k}"`); return l; };
  const pcm = b64 => ({ pcm: b64, channels: 2, rate: 48000 });

  return {
    slug: 'recursion', title: 'Recursion',
    init() {
      const v = ctx.view;
      if (typeof v?.camera === 'function') {
        // The game hides people who block its own shot; keep them for ours.
        const own = v.camera;
        v.camera = function (...a) { const r = own.apply(this, a); if (custom) { this.occl?.clear(); this.hideMe = false; } return r; };
      }
    },
    async load(shot) {
      const T = ctx.T, { place, ...o } = { seed: shot.seed, ...shot.opts, hud: shot.hud };
      custom = false;
      const [a, b, c] = String(shot.scene ?? o.ch ?? 1).split('/');
      let r;
      if (a === 'coop') r = await T.coop(o);
      else if (a === 'vista') r = await T.vista({ set: b, look: c, ...o });
      else r = await T.scene({ ch: +a, id: b, ...o });
      if (place) { T.place(...place); T.view.update(0); }
      return r;
    },
    step: (dt, { speed, draw }) => ctx.T.step(dt, speed, draw),
    skip: sec => ctx.T.skip(sec),
    async camera(fn) {
      const T = ctx.T, v = T.view;
      custom = !!fn;
      if (!fn) { T.camera(null); return; }
      v.occl?.clear(); v.hideMe = false;
      for (const e of v.people?.values() || []) if (e.f && !e.leaving && !(e.a.layer === 'echo' && !ctx.g?.echo)) { e.alpha = e.want ?? 1; if (e.f.u?.uAlpha) e.f.u.uAlpha.value = e.alpha; e.f.root.visible = true; }
      T.camera(cam => {
        const p = fn(1 / 60); ctx.applyPose(cam, p);
        if (v.R?.fx) { v.R.fx.dof = p.dof || 0; v.R.fx.focus = p.focus; }
        if (v.R?.focus && p.focus < 40) v.R.focus(ctx.v3(p.look));
      });
    },
    actors() {
      const v = ctx.view, g = ctx.g; if (!v?.people) return null;
      if (v.cv) return [];
      const spk = v.line && g?.who ? g.who(v.line.w) : null;
      return [...v.people.values()].filter(e => e.f?.root && !e.leaving).map(e => ({
        id: e.a.who || e.id, name: e.a.look, root: e.f.root, figure: e.f.figure || (e.f.stages ? e.f : undefined), headBone: e.f.bone?.('head'),
        yaw: e.a.yaw, hero: e.id === 'me', speaking: !!spk && spk === e.a,
      }));
    },
    clampCamera(from, to) {
      const v = ctx.view, K = v.K; if (!K || v.cv) return to;
      const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); if (d < 0.01) return to;
      let k = 1;
      if (K.sight?.clear) { const c = K.sight.clear(...from, ...to, 0.3); if (c < d) k = Math.max(0.2, (c - 0.2) / d); }
      if (v.clip && K.camFree) k = Math.min(k, Math.max(0.2, v.clip(from[0], from[2], to[0], to[2])));
      return from.map((x, i) => x + (to[i] - x) * k);
    },
    async settle() { await Promise.all([...(ctx.view.people?.values() || [])].map(e => e.job)); },
    state() { const g = ctx.g; return { ...ctx.T.state(), set: g?.sc?.set, look: g?.sc?.look, music: g?.sc?.music }; },
    async scenes() {
      const out = [];
      for (const c of CHAPTERS) for (const sc of (await chapter(c.n)).scenes) {
        const k = sc.steps.findIndex(s => s.k === 'explore' || s.engine);
        const game = k >= 0 ? sc.steps[k] : null;
        out.push({ id: `${c.n}-${sc.id}`, label: `${c.n}. ${sc.title}`, group: sc.set, tags: [/night|dark/.test(sc.look) ? 'night' : 'day', game?.engine || game?.k || 'talk'], scene: `${c.n}/${sc.id}`, opts: { step: Math.max(0, k) }, at: game?.engine ? 3 : 1 });
      }
      return out;
    },
    actions: {
      fx({ name, args = [] }) { ctx.T.fx(name, ...args); },
      place([x, z, yaw]) { ctx.T.place(x, z, yaw); },
      hold(on = true) { ctx.T.hold = !!on; },
    },
    async say(line, { delay = 0 } = {}) { const l = await findLine(line); return (await ctx.T.line(l.ch, l.text, delay)).sec; },
    audio: {
      lines: allLines,
      voice: findLine,
      tracks: () => Object.entries(ctx.T.MOODS).map(([id, m]) => ({ id, bpm: m.bpm })),
      music: async (id, sec = 32) => ({ ...pcm(await ctx.T.audio({ sec, moods: [[0, id]], music: 0.8, sfx: 0 })), bpm: ctx.T.MOODS[id]?.bpm }),
      sfx: async (cues, sec) => pcm(await ctx.T.audio({ sec, cues, music: 0, sfx: 0.8 })),
    },
  };
};
