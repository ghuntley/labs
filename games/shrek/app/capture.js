// Deterministic stepping for ?trailer=1. Nothing moves until asked.
import { watcher } from '../engine/moments.js';
export function install({ app, V, hud, audio, load, sandbox, showHud }) {
  let cues = [], clock = 0, each = null, lens = null, owed = 0, W = null;
  const note = g => { for (const e of g.events) if (/^(sound|line|lineEnd|music|energy|ambience)$/.test(e.type)) cues.push({ t: clock, type: e.type, id: e.name || e.id || e.line?.id, who: e.line?.who, text: e.line?.text, chapter: e.chapter, vol: e.o?.vol, rate: e.o?.rate, pos: e.o?.pos, energy: e.energy ?? e.v, cam: [...g.cam.pos] }); };
  const tick = async (g, dt) => { each?.(g, dt); await g.advance(1, dt); clock += dt; note(g); W?.look(g); };
  const draw = (g, dt, rdt, skip) => {
    const c = g.cam, keep = lens && { ...c.snap(), focus: c.focus, blur: c.blur };
    V.lensShot = null;
    if (lens) { const { light, subject, kind, ...o } = lens(g, clock) || {}; Object.assign(c, o); if (o.pos && o.focus === undefined) c.focus = Math.hypot(c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]); V.lensShot = { light, subject, kind }; }
    try { V.frame(g, dt, rdt, skip); if (!skip) hud.update(g, rdt, {}); } finally { if (keep) Object.assign(c, keep); }
  };
  const ready = async () => { for (let i = 0; i < 100; i++) { await Promise.all([...V.pending]); await V.cast.ready(); await V.R.ready?.(); if (!V.pending.size && V.assets.progress.done >= V.assets.progress.total) break; await new Promise(r => setTimeout(r, 30)); } };
  const ff = async (g, dt) => { const k = g.setId + g.variant; await tick(g, dt); owed += dt; g.events = g.events.filter(e => !/^(fx|sound|shake)$/.test(e.type)); if (owed > 0.25 || k !== g.setId + g.variant) { draw(g, owed, owed, true); owed = 0; } };
  // Let temporal effects gather samples of a held frame. The renderer offers R.converge(frame, n) or R.settleFrames.
  const converge = async n => {
    const R = V.R, f = V.last; if (!f) return;
    if (R.converge) { await R.converge({ ...f, dt: 0, rdt: 0, cut: false, still: 1 }, n); return; }
    n ??= R.settleFrames || 0;
    for (let i = 0; i < n; i++) R.render({ ...f, dt: 0, rdt: 0, cut: false, still: i + 1 });
  };
  const T = {
    ready: true, app, V, audio, watching: false,
    // o.plain ignores recorded voice lengths, so timings match headless runs. o.watch records moments for T.reach.
    async load(ch, scene = 0, o = {}) {
      each = lens = null; cues = []; clock = owed = 0; V.lensShot = null; showHud(!!o.hud); hud.reset(); hud.noBars = o.bars === false;
      W = o.watch || T.watching ? watcher() : null;
      const g = await load(ch, scene, { auto: o.auto ?? true, seed: o.seed ?? 7, vars: o.vars, tap: W?.tap, plain: !!o.plain }); if (!g) throw new Error('load failed');
      await tick(g, 1 / 60); draw(g, 1 / 60, 1 / 60, true); await ready(); draw(g, 0, 0); return g.chapter.id;
    },
    sandbox: (set, o = {}) => T.load(sandbox(set, o), 0, o),
    async step(dt = 1 / 60, n = 1, skip = false) { for (let i = 0; i < n; i++) { await tick(app.g, dt); draw(app.g, app.g.dt ?? dt, dt, skip); } },
    async skip(sec, warm = 0) { const g = app.g; for (let t = 0; t < sec - warm - 1e-6; t += 1 / 30) await ff(g, 1 / 30); if (owed) { draw(g, owed, owed, true); owed = 0; } for (let t = 0; t < warm; t += 1 / 30) { await tick(g, 1 / 30); draw(g, 1 / 30, 1 / 30, true); } await ready(); cues = []; if (sec > 0.5) V.cuts = -1; },
    async until(fn, max = 120) { const g = app.g; let t = 0; for (; t < max && !fn(g); t += 1 / 30) await ff(g, 1 / 30); draw(g, owed, owed, true); owed = 0; await ready(); if (t > 0.5) V.cuts = -1; return t < max ? t : -1; },
    // Run on to a moment named as in engine/moments.js. An effect it names is kept for the next frames.
    async reach(key, max = 300) {
      const g = app.g, i = g.index, hit = W.test(key); let t = 0;
      for (; t < max && !hit() && g.state === 'play' && g.index === i; t += 1 / 30) {
        const k = g.setId + g.variant; await tick(g, 1 / 30); owed += 1 / 30; const done = hit();
        g.events = g.events.filter(e => !/^(sound|shake)$/.test(e.type) && (done || e.type !== 'fx'));
        if (!done && (owed > 0.25 || k !== g.setId + g.variant)) { draw(g, owed, owed, true); owed = 0; }
      }
      if (t > 0.5) V.cuts = -1;
      return hit() ? t : -1;
    },
    moments: () => W?.list() || [],
    camera(pos, look, fov = 45, o = {}) { lens = pos ? () => ({ pos, look, fov, blur: o.blur ?? 0.2, roll: 0, light: o.light, subject: o.subject, kind: o.kind }) : null; V.cuts = -1; },
    lens(fn) { lens = fn; V.cuts = -1; },
    each(fn) { each = fn; },
    hud(on) { showHud(on); },
    touch(on = true) { app.dev.setDevice(on ? 'touch' : 'keys'); app.g.input.device = app.dev.device; showHud(true); },
    draw() { draw(app.g, 0, 0); }, settle: ready, converge,
    // A finished still of this moment. With `into`, a 2D canvas, it is copied there.
    async still(into, n) {
      await ready(); if (owed) { draw(app.g, owed, owed, true); owed = 0; }
      draw(app.g, 0, 0); await converge(n);
      const src = V.R.renderer.domElement; if (!into) return src;
      into.getContext('2d').drawImage(src, 0, 0, into.width, into.height); return into;
    },
    get clock() { return clock; },
    cues: () => cues.splice(0),
    state: () => ({ ch: app.g?.chapter?.id, scene: app.g?.index, state: app.g?.state, set: app.g?.setId, t: +clock.toFixed(2), warnings: app.g?.warnings, faults: V.faults, error: app.g?.error && String(app.g.error.stack), ...V.R.stats() }),
  };
  window.__TRAILER__ = T;
}
