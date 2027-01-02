// Deterministic capture, loaded with ?trailer=1 or ?capture=1. The caller advances time by hand.
import { open, tick } from './session.js';
import { devChapter } from './dev.js';
import { lerp, rng } from '../core/util.js';

export async function install({ V, hud, ctl, prefs, Q }) {
  Math.random = rng(7);
  let S = null, log = [], clock = 0;
  const api = {
    V, hud, get g() { return S?.g; }, get S() { return S; }, get clock() { return clock; }, log,
    // open({ ch, scene, at, auto, query, hud })
    async open(o = {}) {
      S?.close(); V.cine = null; V.cineOn = null; V.cineDof = undefined; V.R.capture = true; log.length = 0; clock = 0;
      const q = new URLSearchParams(o.query || '');
      S = await open(V, o.ch || 'dev', { auto: o.auto !== false, chapter: o.query ? devChapter(q) : undefined, seed: o.seed, diff: 1 });
      const ev = S.g.ev = {};
      S.onEvent = e => { hud.event(e, S.g); const k = e.type === 'fx' || e.type === 'sfx' ? e.name : e.type === 'say' ? e.line.L.id : e.type; ev[k] = (ev[k] || 0) + 1; api.tap?.(e); if (e.type === 'sfx') log.push({ t: clock, sfx: e.name, vol: e.vol, rate: e.rate }); else if (e.type === 'say') log.push({ t: clock, key: e.line.L.key, id: e.line.L.id, who: e.line.who, text: e.line.text, dur: e.line.dur }); else if (e.type === 'music') log.push({ t: clock, music: e.id }); else if (e.type === 'amb') log.push({ t: clock, amb: e.id }); else if (e.type === 'loop') log.push({ t: clock, loop: e.name, id: e.id, vol: e.vol, rate: e.rate, stop: e.stop }); };
      api.hud(!!o.hud);
      await S.start(o.scene || 0);
      if (o.at) await api.skip(o.at);
      await api.ready();
      return { scenes: S.g.ch.scenes.map(s => s.id), set: S.g.setId };
    },
    hud(on) { document.body.classList.toggle('clean', !on); hud.open(on); hud.noSkip = true; },
    async ready() { for (let i = 0; i < 100; i++) { V.camera(0); V.sync(0); await new Promise(r => setTimeout(r, 30)); const g = S.g; if ([...g.actors.values()].every(a => V.bodies.has(a)) && [...V.objs.values()].every(o => o.inner || i > 20) && [...V.feeds.values()].every(f => f.B)) break; } await V.R.ready?.(); V.cuts = -1; },
    // A still with temporal effects converged.
    async still(n = 2) { await api.step(1 / 30, n); V.settle(); return api.info(); },
    async skip(secs) { const n = Math.max(0, secs - 1); if (n) await S.advance(n, { draw: 0.25 }); await api.ready(); await S.advance(Math.min(1, secs), { draw: 1 / 30 }); clock = 0; log.length = 0; },
    // Run until an expression over g holds.
    async until(expr, max = 120) { const f = new Function('g', `return (${expr});`); let t = 0; while (t < max && !f(S.g) && !S.g.done) { await S.advance(0.1, { draw: 0.1 }); t += 0.1; } await api.ready(); return t; },
    async step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) { clock += dt; await S.advance(dt); V.render(dt); if (!hud.hud.hidden) hud.update(S.g, V, dt); } },
    // Run until fn(g) holds, to the step. Resolves with the seconds taken, or -1.
    async seek(fn, max = 400) {
      const dt = 1 / 60; let n = 0;
      while (!fn(S.g) && n * dt < max && !S.g.done) {
        if (S.g.loading) await S.settle();
        S.step(dt, {}); n++; await Promise.resolve(); await null; await null; await null;
        if (n % 6 === 0 || S.g.loading) await S.settle();
        if (n % 12 === 0) { const d = dt * 12; V.camera(d); V.sync(d); V.time += d; V.B?.out.update?.(d, S.g); for (const t of V.B?.ticks || []) t(d, S.g); V.fx.update(d, S.g); }
      }
      await S.settle(); return fn(S.g) ? n * dt : -1;
    },
    // One frame of any length, for slow motion. draw: false advances without rendering.
    async frame(dt, draw = true) {
      clock += dt; const n = Math.max(1, Math.ceil(dt * 60 - 1e-6));
      for (let i = 0; i < n && !S.g.done; i++) { if (S.g.loading) await S.settle(); S.step(dt / n, {}); await tick(); if (S.g.loading) await S.settle(); }
      if (draw) { V.render(dt); if (!hud.hud.hidden) hud.update(S.g, V, dt); }
      else { V.camera(dt); V.sync(dt); V.time += dt; V.B?.out.update?.(dt, S.g); for (const t of V.B?.ticks || []) t(dt, S.g); V.fx.update(dt, S.g); }
    },
    // cam([x,y,z,ax,ay,az,fov]) or cam({ on, a:[..], d, h, ly, fov, dur })
    cam(c) {
      V.cineOn = c?.subject || (c?.on ? S.g.thing(c.on, true) : null); if (typeof V.cineOn === 'string') V.cineOn = S.g.thing(V.cineOn, true); V.cineDof = c?.dof;
      if (!c) { V.cine = null; return; }
      if (Array.isArray(c)) { V.cine = () => ({ pos: { x: c[0], y: c[1], z: c[2] }, at: { x: c[3], y: c[4], z: c[5] }, fov: c[6] || 50 }); return; }
      let t = 0;
      V.cine = (v, g, dt) => {
        t += dt; const u = Math.min(1, t / (c.dur || 3)), e = u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(c[k]) ? lerp(c[k][0], c[k][1], e) : c[k] ?? d);
        if (c.from) { const m = (a, b) => ({ x: lerp(a[0], b[0], e), y: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e) }); return { pos: m(c.from, c.to || c.from), at: m(c.at, c.at2 || c.at), fov: L('fov', 45) }; }
        const p = g.thing(c.on || 'player'), a = (c.abs ? 0 : p.yaw) + L('a', 0.6), d = L('d', 4), y = p.y + L('ly', p.h ? p.h * 0.7 : 0);
        return { pos: { x: p.x + Math.sin(a) * d, y: p.y + L('h', 1.6), z: p.z + Math.cos(a) * d }, at: { x: p.x, y, z: p.z }, fov: L('fov', 45), roll: L('roll', 0) };
      };
    },
    async eval(src) { const r = await new Function('g', 'V', 'api', `return (async () => { ${src} })();`)(S.g, V, api); await tick(); await S.settle(); return r; },
    info() { const g = S.g; return { scene: g.scene?.id, i: g.sceneI, t: g.t, set: g.setId, line: g.line?.text, act: g.activity?.def.id, errors: g.errors.map(String), viewErrors: V.errors || 0, geos: V.R.r.info.memory.geometries, tex: V.R.r.info.memory.textures }; },
  };
  window.__TRAILER__ = window.__CAP__ = api;
}
