// Deterministic capture for ?trailer=1. Nothing advances unless step() is called.
export function install({ app, V, hud, audio, show, sandboxDef, load }) {
  let log = [], each = null, clock = 0, extra = {};
  const draw = (g, dt, rdt) => { V.frame(g, dt, rdt); hud.update(g, rdt, { voiced: false, ...extra }); };
  const record = g => { for (const e of g.events) if (/^(sfx|line|lineEnd|music|ambience|intensity|slowmo)$/.test(e.type)) log.push({ t: clock, type: e.type, name: e.name || e.id || e.line?.id, who: e.line?.who, text: e.line?.text, chapter: e.chapter, o: e.o && { vol: e.o.vol, rate: e.o.rate, pos: e.o.pos }, level: e.level, scale: e.scale, cam: [...g.cam.pos] }); };
  const tick = async (g, dt) => { each?.(g, dt); await g.advance(1, dt); clock += dt; record(g); };
  const api = {
    ready: true, app, V, audio,
    async load(ch, beat = 0, o = {}) { each = null; extra = o.extra || {}; app.hideHud = !o.hud; const g = await load(ch, beat, { auto: o.auto ?? true, seed: o.seed ?? 1, difficulty: o.difficulty ?? 1 }); log = []; clock = 0; await tick(g, 1 / 60); draw(g, g.dt, 1 / 60); return g.chapter.id; },
    sandbox: (set, o = {}) => api.load(sandboxDef(set, o), 0, o),
    async step(dt = 1 / 60, n = 1) { const g = app.g; for (let i = 0; i < n; i++) { await tick(g, dt); draw(g, g.dt ?? dt, dt); } },
    // Fast-forward without drawing. `warm` seconds at the end are simulated by the view too.
    async skip(sec, warm = 0) {
      const g = app.g, dt = 1 / 30;
      for (let t = 0; t < sec - warm - 1e-6; t += dt) { await tick(g, dt); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score)$/.test(e.type)); }
      for (let t = 0; t < warm - 1e-6; t += dt) { await tick(g, dt); V.frame(g, g.dt, dt, true); }
      log = []; draw(g, dt, dt);
    },
    camera(pos, look, fov = 45, o = {}) { const g = app.g; if (!pos) g.cam.follow({ snap: true }); else g.cam.shot({ pos, look, fov, aperture: 0.3, ...o }); draw(g, 0, 0); },
    each(fn) { each = fn; },
    hud(on, x) { app.hideHud = !on; if (x) extra = x; show('play'); },
    draw() { draw(app.g, 0, 0); },
    state: () => ({ ch: app.g?.chapter?.id, beat: app.g?.beat, state: app.g?.state, set: app.g?.setId, t: app.g?.realTime, warnings: app.g?.errors, error: app.g?.error && String(app.g.error.stack), ...V.R.stats() }),
    cues: () => log.splice(0),
    locate: (kind, id, ch) => audio.locate(kind, id, ch),
  };
  window.__TRAILER__ = app.capture = api;
}
