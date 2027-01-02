// Deterministic capture behind ?trailer=1. Time moves only when asked.
export function installCapture({ app, load, sandbox, show }) {
  const V = app.V; let log = [], each = null, lens = null, clock = 0, owed = 0, bars = true;
  const draw = (dt, rdt, skip) => {
    const g = app.g, c = g.cam, keep = lens && { pos: c.pos, look: c.look, fov: c.fov, roll: c.roll, focus: c.focus, blur: c.blur }, b = g.post.bars;
    if (lens) { const o = lens(g, clock) || {}; Object.assign(c, o); if (o.pos && o.focus === undefined) c.focus = Math.hypot(...c.pos.map((v, i) => v - c.look[i])); }
    if (!bars) g.post.bars = 0;
    c.lensed = !!lens; try { V.frame(g, dt, rdt, skip); if (!skip) app.hud(g, rdt); } finally { c.lensed = false; if (keep) Object.assign(c, keep); g.post.bars = b; }
  };
  const tick = async dt => {
    const g = app.g; each?.(g, dt); await g.advance(1, dt); clock += dt;
    for (const e of g.events) if (/^(sound|line|lineEnd|music|ambience|intensity|slowmo)$/.test(e.type)) log.push({ t: clock, type: e.type, name: e.name || e.id || e.line?.id, who: e.line?.who, text: e.line?.text, chapter: e.chapter, vol: e.o?.vol, rate: e.o?.rate, level: e.level, scale: e.scale });
  };
  const settle = async () => { const P = V.assets.progress; for (let i = 0; i < 400; i++) { if (V.pending.size) await Promise.all(V.pending); await V.people.ready(); await V.R.settle?.(); if (P.done >= P.total && !V.pending.size) break; await new Promise(r => setTimeout(r, 25)); } };
  const ff = async dt => { const g = app.g, s = g.stageId + g.variant; await tick(dt); owed += dt; g.events = g.events.filter(e => !/^(fx|sound|hit|score)$/.test(e.type)); if (owed >= 0.25 || s !== g.stageId + g.variant) { draw(owed, owed, true); owed = 0; } };
  const api = {
    ready: true, app, V,
    async load(ch, scene = 0, o = {}) { each = lens = null; bars = o.bars ?? true; app.hideHud = !o.hud; app.clean = !!o.clean; const g = await load(ch, scene, { auto: o.auto ?? true, seed: o.seed ?? 1, difficulty: o.difficulty ?? 1, vars: o.vars }); log = []; clock = owed = 0; await tick(1 / 60); draw(1 / 60, 1 / 60, true); await settle(); draw(0, 0); return g.chapter.id; },
    sandbox: (stage, o = {}) => api.load(sandbox(stage, o), 0, o),
    async step(dt = 1 / 60, n = 1, skip = false) { for (let i = 0; i < n; i++) { await tick(dt); draw(app.g.dt ?? dt, dt, skip); } },
    async skip(sec, warm = 0) { for (let t = 0; t < sec - warm - 1e-6; t += 1 / 30) await ff(1 / 30); if (owed) { draw(owed, owed, true); owed = 0; } for (let t = 0; t < warm - 1e-6; t += 1 / 30) { await tick(1 / 30); draw(1 / 30, 1 / 30, true); } await settle(); V.cuts = -1; log = []; draw(1 / 30, 1 / 30); },
    async until(fn, max = 120) { let t = 0; for (; t < max && !fn(app.g) && app.g.state === 'play'; t += 1 / 30) await ff(1 / 30); draw(owed, owed, true); owed = 0; await settle(); V.cuts = -1; log = []; return t < max ? t : -1; },
    camera(pos, look, fov = 45, o = {}) { app.g.cam.shot({ pos, look, fov, blur: 0.2, ...o }); draw(0, 0); },
    lens(fn) { lens = fn; app.g.cam.cuts++; }, bars(on) { bars = on; }, each(fn) { each = fn; },
    // clean: no minigame panels, fight cues or notes either.
    clean(on = true) { app.clean = on; app.hud(app.g, 0); },
    hud(on) { app.hideHud = !on; show('play'); }, touch(on = true) { app.setDevice(on ? 'touch' : 'keys'); app.hideHud = false; show('play'); },
    draw() { draw(0, 0); }, settle,
    // A still with temporal effects converged: the renderer may ask for `R.settleFrames` extra frames and supply `R.grab`.
    async grab(canvas) {
      await settle(); const R = V.R, n = R.settleFrames || 0;
      for (let i = 0; i < n; i++) draw(0, 1 / 60);
      if (R.grab) return R.grab(canvas);
      draw(0, 0); canvas.getContext('2d').drawImage(document.getElementById('scene'), 0, 0);
    }, get clock() { return clock; },
    state: () => ({ ch: app.g?.chapter?.id, scene: app.g?.index, id: app.g?.scene?.id, state: app.g?.state, stage: app.g?.stageId, t: +(app.g?.clock || 0).toFixed(1), warnings: app.g?.warnings, faults: [...V.faults], error: app.g?.error && String(app.g.error.stack), ...V.R.stats() }),
    cues: () => log.splice(0), find: (k, id, ch) => app.audio.find(k, id, ch),
  };
  window.__TRAILER__ = app.capture = api;
}
