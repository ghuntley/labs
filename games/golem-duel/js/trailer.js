// Deterministic, silent capture: ?trailer=1. Nothing advances until step() is called.
import { loadModule, openGpu, Duel, View3D, bit } from './core.js';
import { Feed, parseHeard, encode } from './wire.js';
import { MOVES } from './tuning.js';

export async function start({ hud, q }) {
  const body = document.body;
  body.classList.add('trailer');
  body.dataset.screen = 'trailer';
  const module = await loadModule();
  const level = { low: 0, medium: 1, high: 2 }[q.get('level')] ?? 1;
  const size = () => [innerWidth, innerHeight];
  const prefs = { shake: 1, flash: 1 };
  let duel, view = null;
  if (q.get('view') !== 'flat') {
    const gpu = await openGpu({ software: q.get('view') === 'soft' });
    if (gpu) {
      duel = new Duel(module, { seed: 1, level });
      duel.tell(`aspect ${innerWidth / innerHeight}`);
      view = await View3D.open(duel, gpu, document.getElementById('game'), { live: false });
      await view.warm(null, size());
    }
  }
  if (!view) {
    const { ViewFlat } = await import('./flat.js');
    duel = new Duel(module, { seed: 1, level: 0 });
    view = new ViewFlat(duel, document.getElementById('game'), prefs);
  }
  body.dataset.view = view.kind;
  body.classList.add('drawn');
  const feed = new Feed();
  let events = [], sounds = [], frame = 0, owed = 0, showHud = false, ahead = 0;
  const f = (v) => +(+v).toFixed(4);
  const tell = (...c) => duel.tell(...c);

  function tick(input) {
    const heard = input ? duel.step(input.held ?? 0, input.lx ?? 0, input.ly ?? 0, input.x ?? 0, input.y ?? 0) : duel.step();
    for (const s of parseHeard(heard)) if (!s.hold) sounds.push({ frame, ...s });
    const n = duel.read();
    for (const e of feed.take(n.feed)) { events.push({ frame, ...e }); view.event?.(e); }
    return n;
  }
  async function draw() {
    if (hud.hud.hidden === showHud) hud.show(showHud);
    if (showHud) hud.update(ahead ? { ...duel.n, ms: duel.n.ms + ahead } : duel.n);
    if (view.kind === 'flat') view.draw(1000 / 60, size()); else await view.still(size());
    return duel.n;
  }
  const api = {
    view: view.kind,
    state: () => duel.n,
    tell,
    /** Stages a fresh duel. */
    reset({ seed = 1, auto = true, sloppy = 0, fury = 0, health = 0, pips = 4, at = null, wait = 0.3, move = null, hud: h = false, hints = false, shake = 0.6, flash = 0.8, rate = 1, menu = false, clock = 0 } = {}) {
      ahead = clock; hud.showRivals('off', []); hud.toasts.replaceChildren();
      prefs.shake = shake; prefs.flash = flash;
      showHud = h; hud.show(false); hud.show(h);
      feed.reset(); view.reset?.(); events = []; sounds = []; frame = 0; owed = 0;
      tell(`aspect ${f(innerWidth / innerHeight)}`, `hints ${+hints}`, `shake ${shake}`, `flash ${flash}`, 'shot 0', `rate ${rate}`, `auto ${+auto} ${sloppy}`, menu ? 'menu' : `again ${seed}`);
      if (fury) tell(`fury ${fury}`);
      if (at) tell(`place ${at.map(f).join(' ')} ${wait}`);
      if (health) tell(`health ${health}`);
      if (pips !== 4) tell(`pips ${pips}`);
      api.force(move);
      return duel.n;
    },
    force: (move) => tell(`force ${move === null ? -1 : typeof move === 'number' ? move : MOVES.indexOf(move)}`),
    shot: (n, angle = 0, dist = 10, drift = 0) => tell(`shot ${n} ${f(angle)} ${f(dist)} ${f(drift)}`),
    eye: (from, to, lens = 50) => tell(`eye ${[...from, ...to, lens].map(f).join(' ')}`),
    rate: (r) => tell(`rate ${f(r)}`),
    /** Advances without drawing. */
    skip(steps, input = null) { for (let i = 0; i < steps; i++) tick(input); events = []; sounds = []; return duel.n; },
    /** Advances without drawing and keeps what happened. */
    tick(steps = 1, input = null) { for (let i = 0; i < steps; i++) tick(input); return duel.n; },
    /** Input that steers along a world direction, for step() and tick() with auto off. */
    steer(x = 0, z = 0, act = '') {
      const c = duel.n.cam, fx = -Math.sin(c), fz = -Math.cos(c);
      return { held: bit('stick') | (act ? bit(act) : 0), x: -x * fz + z * fx, y: x * fx + z * fz };
    },
    /** Staged rivals: [{ name, health, phase, pips, ms, state }]. */
    rivals(list) {
      hud.showRivals(list.length ? 'live' : 'off', list.map((r, i) => ({ seat: i + 1, name: r.name,
        state: encode({ state: r.state ?? 'playing', health: r.health ?? 1500, phase: r.phase ?? 1, pips: r.pips ?? 4, ms: r.ms ?? 0 }, 1) })));
    },
    toast: (text, kind) => hud.toast(text, kind),
    camera: () => duel.game.camera(),
    until(test, max = 3600) { let i = 0; while (i < max && !test(duel.n)) { tick(); i++; } events = []; sounds = []; return i; },
    /** Advances dt seconds and draws. */
    async step(dt = 1 / 60, input = null) {
      owed += dt * 60;
      while (owed > 0.999) { tick(input); owed -= 1; }
      frame++;
      return draw();
    },
    draw,
    events() { const e = events; events = []; return e; },
    sounds() { const s = sounds; sounds = []; return s; },
  };
  api.reset();
  window.__TRAILER__ = api;
}
