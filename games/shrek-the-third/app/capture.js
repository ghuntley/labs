// Deterministic stepping for trailers, screenshots and tools (?trailer=1).
import { Game, flush } from '../core/game.js';
import { loadChapter, SETS } from '../core/registry.js';
import { CHAPTERS } from '../core/chapters.js';
import { guessLips } from '../audio/lips.js';

export async function install({ V, hud, dev, audio, env, draw, prefs }) {
  document.body.classList.add('capture'); hud.instant = true;
  let g = null, log = [], t = 0, director = null;
  const keep = new Set(['sfx', 'music', 'ambience', 'line', 'bark', 'lineEnd', 'lineStop', 'intensity', 'fx', 'hit', 'ko', 'beat', 'cutscene', 'stage', 'slowmo']);
  const note = e => { if (!keep.has(e.type)) return; const o = { t, type: e.type }; for (const k of ['name', 'id', 'level', 'index', 'on', 'scale', 'chapter', 'heavy']) if (e[k] !== undefined) o[k] = e[k]; if (e.o) o.o = { vol: e.o.vol, rate: e.o.rate, pos: e.o.pos, d: e.o.pos ? Math.hypot(...e.o.pos.map((v, i) => v - g.cam.pos[i])) : 0 }; if (e.line) o.line = { id: e.line.id, who: e.line.who, text: e.line.text, dur: e.line.dur, pack: e.line.pack }; log.push(o); };
  async function settle() { for (let i = 0; i < 50; i++) { await flush(); if (g.loading) { await g.loading; await flush(); continue; } if (V.pending.size) { await Promise.all([...V.pending]); continue; } break; } }
  async function tick(dt) { await settle(); g.step(dt); t += dt; await settle(); director?.(g, dt, t); }
  const C = window.capture = {
    V, hud, prefs, audio, chapters: CHAPTERS, sets: Object.keys(SETS),
    get g() { return g; }, get log() { return log; }, get t() { return t; },
    // o: {beat, auto, seed, hud:'full'|'clean'|'none', skip, vars, carry, quick}
    async load(id, o = {}) {
      if (g) { g.stop(); V.sweep(); }
      hud.clearOverlay(); hud.reset(); hud.instant = true; log = []; t = 0; director = null;
      const ch = typeof id === 'string' ? await loadChapter(id) : id;
      await Promise.all([V.preload(ch), ...[ch.id, ...(ch.packs || []), 'barks'].map(p => Promise.resolve(audio?.loadChapter?.(p)).catch(() => {}))]);
      const E = env(); if (o.plain) { E.voice = () => 0; E.mouth = guessLips; }
      g = new Game(E, { auto: o.auto ?? true, autoSkip: !!o.skip, seed: o.seed ?? 1, vars: o.vars, carry: o.carry, quick: !!o.quick, aspect: innerWidth / innerHeight, hints: false });
      g.tap = note; dev.g = g; C.mode(o.hud || 'clean');
      await g.start(ch, o.beat || 0); await settle(); await V.cast.ready();
      return { id: ch.id, beats: ch.beats.map(b => b.id) };
    },
    // A one-off scene: stage({set, stage, cast, run})
    stage(o) { return C.load({ id: 'stage', mode: true, lines: o.lines || {}, sets: [o.set || 'meadow'], cast: o.cast || [], props: o.props, beats: [{ id: 'stage', set: o.set || 'meadow', stage: o.stage, run: async g => { await o.run?.(g); await g.until(() => false); } }] }, { auto: false, hud: 'none', ...o }); },
    mode(m) { document.body.classList.toggle('clean', m === 'none'); document.body.classList.toggle('capture', m !== 'full'); },
    direct(fn) { director = fn; },
    // Advance without drawing, keeping animation in step near the end.
    async seek(sec, warm = 0.5) {
      const dt = 1 / 30; let n = Math.round(sec / dt);
      while (n-- > 0) { await tick(dt); if (n * dt < warm) V.frame(g, g.dt, dt, true); else { g.events = g.events.filter(e => !['fx', 'sfx', 'hit', 'line', 'lineEnd'].includes(e.type)); if (g.events.length) V.frame(g, 0, 0, true); } }
      await V.cast.ready(); return C.info();
    },
    async until(fn, max = 300) { const dt = 1 / 30, f = typeof fn === 'string' ? new Function('g', 'return ' + fn) : fn; for (let i = 0; i < max * 30 && g.state === 'play'; i++) { if (f(g)) return C.info(); await tick(dt); g.events = g.events.filter(e => !['fx', 'sfx', 'hit'].includes(e.type)); if (g.events.length) V.frame(g, 0, 0, true); } return C.info(); },
    async step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) await tick(dt); if (V.pending.size) await settle(); draw(g, g.dt * n, dt * n); hud.update(g, dt * n, { voiced: false }); return g.state; },
    // Let loading and temporal accumulation finish, then hold still.
    async settle(n = V.R.settleFrames || 0) { await settle(); await V.cast.ready(); await V.R.ready?.(); await V.R.settle?.(); await V.cast.motion?.settle?.(); for (let i = 0; i < n; i++) draw(g, 0, 0); },
    // Copy the current picture into a 2D canvas.
    async grab(c) { await C.settle(); if (V.R.grab) return V.R.grab(c, () => draw(g, 0, 0)); draw(g, 0, 0); c.getContext('2d').drawImage(V.R.renderer?.domElement || document.getElementById('scene'), 0, 0); },
    info: () => ({ state: g.state, beat: g.beat, id: g.chapter.beats[g.beat]?.id, t, set: g.setId, cine: g.cine, line: g.line?.id, task: g.tasks.filter(x => x.bot).map(x => x.kind), act: g.ui.activity?.kind, warnings: g.errors, faults: V.faults, error: g.error && String(g.error.stack || g.error), stats: V.R.stats?.() }),
    locate: (kind, id, ch) => audio?.locate?.(kind, id, ch) || null,
  };
  C.ready = true;
}
