// Deterministic capture for ?trailer=1. Nothing advances unless step() is called.
export function install({ app, V, hud, audio, show, sandboxDef, load }) {
  let log = [], each = null, clock = 0, extra = {}, lens = null, bars = true;
  const draw = (g, dt, rdt, noDraw) => {
    const c = g.cam, keep = lens && { pos: c.pos, look: c.look, fov: c.fov, roll: c.roll, focus: c.focus, aperture: c.aperture }, lb = g.post.letterbox;
    if (lens) { const o = lens(g, clock) || {}; Object.assign(c, o); if (o.focus === undefined && o.pos) c.focus = Math.hypot(c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]); }
    if (!bars) g.post.letterbox = 0;
    try { V.frame(g, dt, rdt, noDraw); if (!noDraw) hud.update(g, rdt, { voiced: false, ...extra }); } finally { if (keep) Object.assign(c, keep); g.post.letterbox = lb; }
  };
  const record = g => { for (const e of g.events) if (/^(sfx|line|lineEnd|music|ambience|intensity|slowmo)$/.test(e.type)) log.push({ t: clock, type: e.type, name: e.name || e.id || e.line?.id, who: e.line?.who, text: e.line?.text, chapter: e.chapter, o: e.o && { vol: e.o.vol, rate: e.o.rate, pos: e.o.pos }, level: e.level, scale: e.scale, cam: [...g.cam.pos] }); };
  const tick = async (g, dt) => { each?.(g, dt); await g.advance(1, dt); clock += dt; record(g); };
  // Let models and textures that were asked for along the way arrive.
  const settle = async () => {
    const A = V.assets.progress;
    for (let i = 0; i < 200; i++) {
      if (V.pending.size) await Promise.all(V.pending);
      await V.cast.ready?.(); await V.R.ext?.settle?.(); await V.R.bake?.settle?.(); await V.R.settle?.(); await V.groom?.settle?.(); await V.crowds?.settle?.(); await V.machines?.settle?.();
      if (A.done >= A.total && !V.pending.size) break;
      await new Promise(r => setTimeout(r, 25));
    }
  };
  // One undrawn step of a fast-forward. The view follows at a lower rate so set hooks keep up.
  let owed = 0;
  const ff = async (g, dt) => {
    const set = g.setId + g.variant;
    await tick(g, dt); owed += dt;
    g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type));
    if (owed >= 0.25 || set !== g.setId + g.variant) { draw(g, owed * (g.scale || 1), owed, true); owed = 0; }
  };
  const api = {
    ready: true, app, V, audio,
    async load(ch, beat = 0, o = {}) { each = null; lens = null; bars = o.bars ?? true; extra = o.extra || {}; app.hideHud = !o.hud; const g = await load(ch, beat, { auto: o.auto ?? true, seed: o.seed ?? 1, difficulty: o.difficulty ?? 1, ...(o.vars ? { vars: o.vars } : {}) }); log = []; clock = 0; owed = 0; await tick(g, 1 / 60); draw(g, g.dt, 1 / 60, true); await settle(); draw(g, 0, 0); return g.chapter.id; },
    sandbox: (set, o = {}) => api.load(sandboxDef(set, o), 0, o),
    async step(dt = 1 / 60, n = 1, noDraw = false) { const g = app.g; for (let i = 0; i < n; i++) { await tick(g, dt); draw(g, g.dt ?? dt, dt, noDraw); } },
    // Fast-forward without drawing. `warm` seconds at the end are simulated by the view too.
    async skip(sec, warm = 0) {
      const g = app.g, dt = 1 / 30;
      let skipped = false;
      for (let t = 0; t < sec - warm - 1e-6; t += dt) { await ff(g, dt); skipped = true; }
      if (owed) { draw(g, owed * (g.scale || 1), owed, true); owed = 0; }
      for (let t = 0; t < warm - 1e-6; t += dt) { await tick(g, dt); draw(g, g.dt, dt, true); }
      await settle(); if (skipped) V.cuts = -1;
      log = []; draw(g, dt, dt);
    },
    // Fast-forward until fn(g) holds. Resolves with the seconds advanced, or -1 on timeout.
    async until(fn, max = 120) {
      const g = app.g, dt = 1 / 30; let t = 0;
      for (; t < max && !fn(g); t += dt) await ff(g, dt);
      draw(g, owed * (g.scale || 1), owed, true); owed = 0; await settle(); V.cuts = -1;
      log = []; return t < max ? t : -1;
    },
    // fn(g, t) -> {pos, look, fov, roll, aperture} overrides the drawn camera without disturbing the simulation.
    lens(fn) { lens = fn; app.g.cam.cuts++; },
    bars(on) { bars = on; },
    get clock() { return clock; },
    camera(pos, look, fov = 45, o = {}) { const g = app.g; if (!pos) g.cam.follow({ snap: true }); else g.cam.shot({ pos, look, fov, aperture: 0.3, ...o }); draw(g, 0, 0); },
    each(fn) { each = fn; },
    // Preview the touch layout.
    touch(on = true) { app.dev.setDevice(on ? 'touch' : 'keys'); app.g.input.device = on ? 'touch' : 'keys'; app.hideHud = false; show('play'); },
    hud(on, x) { app.hideHud = !on; if (x) extra = x; show('play'); },
    draw() { draw(app.g, 0, 0); },
    // Copies the current frame into a 2D canvas. A renderer with temporal accumulation may redraw still frames first.
    async grab(c) { const n = V.R.settleFrames || 0; for (let i = 0; i < n; i++) draw(app.g, 0, 0); if (V.R.grab) return V.R.grab(c, () => draw(app.g, 0, 0)); draw(app.g, 0, 0); c.getContext('2d').drawImage(document.getElementById('scene'), 0, 0); },
    settle,
    state: () => ({ ch: app.g?.chapter?.id, beat: app.g?.beat, state: app.g?.state, set: app.g?.setId, t: app.g?.realTime, warnings: app.g?.errors, error: app.g?.error && String(app.g.error.stack), faults: V.faults, ...V.R.stats() }),
    cues: () => log.splice(0),
    locate: (kind, id, ch) => audio.locate(kind, id, ch),
  };
  window.__TRAILER__ = app.capture = api;
}
