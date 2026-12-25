import { rider, release, step, smash, target, WALL, clamp, LAUNCH, PUMP, tiers } from './physics.js';

// No RAF, audio, storage, network or wall-clock timers in capture mode. A
// capture process can render one frame or skip ahead without rasterising.
export function trailer(view, paint) {
  let r, rivals, mode, time, held, taps;
  const state = () => ({ time, mode, rider: structuredClone(r), rivals: structuredClone(rivals) });
  function draw() {
    view.draw(r, mode, time, rivals.filter(p => p.delay <= time));
    paint(r, mode, time);
    return state();
  }
  function reset(tier = 0) {
    if (!Number.isInteger(tier) || !tiers[tier]) throw RangeError('Unknown tier');
    r = rider(tier); time = 0; rivals = []; mode = 'pov';
    held = { tuck: true, steer: 0, autoPump: true }; taps = {};
    view.reset(tier);
    return draw();
  }
  function spawnRivals(script = 3) {
    const seats = Array.isArray(script) ? script : Array.from({ length: clamp(script, 0, 7) }, () => ({}));
    rivals = seats.slice(0, 7).map((opts, i) => {
      const lane = clamp(opts.x ?? ((i % 2 ? 1 : -1) * (1.45 + Math.floor(i / 2) * 1.14)), -5, 5);
      return { ...rider(r.tier, i + 2, lane), color: i + 1, name: '', lane,
        delay: time + (opts.delay ?? .12 * i), stunt: opts.stunt ?? (i % 2 ? 'spin' : 'flip') };
    });
    return draw();
  }
  function tick(dt) {
    const n = Math.ceil(dt * 120), sub = dt / n;
    for (let i = 0; i < n; i++) {
      time += sub;
      for (const p of rivals) {
        if (time < p.delay) continue;
        if (p.phase === 'lip') { release(p); p.v = 10.5 - p.color * .15; }
        const go = p.s > LAUNCH - 1 && !p.sent;
        if (go) p.sent = true;
        step(p, { steer: go && p.stunt === 'spin' ? .56 : clamp((p.lane - p.x) * .38, -.25, .25), tuck: true,
          pump: p.s >= PUMP, flip: go && ['flip', 'spin'].includes(p.stunt), trick: go && p.stunt === 'grab' }, sub,
        cue => { if (cue === 'smash') view.wall.burst(p, time, false); });
      }
      step(r, { ...held, ...taps, pump: taps.pump || (held.autoPump && r.s >= PUMP) }, sub,
        cue => { if (cue === 'smash') view.wall.burst(r, time, true); });
      taps = {};
    }
  }
  reset();
  window.__MEGADROP_TRAILER__ = {
    reset, spawnRivals, state,
    camera(next) {
      if (!['pov', 'chase', 'impact', 'kicker'].includes(next)) throw RangeError('Unknown camera');
      mode = next; return draw();
    },
    drop(perfect = true) { if (perfect && r.phase === 'lip') r.time = 1.15 / (3.15 + r.tier * .36); release(r); return draw(); },
    setInput(keys) { Object.assign(held, keys); },
    trick(move = 'flip') {
      if (move === 'spin') Object.assign(taps, { steer: 1, flip: true });
      else if (move === 'flip') Object.assign(taps, { steer: 0, flip: true });
      else if (move === 'grab') taps.trick = true;
    },
    smash() {
      if (r.phase === 'impact' || r.phase === 'result') return state();
      Object.assign(r, target(r.tier), { phase: 'air', d: WALL, s: LAUNCH, v: r.v || 36 });
      smash(r); view.wall.burst(r, time, true); return draw();
    },
    step(dt = 1 / 60, keys = {}) {
      if (!(dt > 0 && dt <= 1)) throw RangeError('dt in (0, 1] seconds');
      Object.assign(taps, keys); tick(dt); return draw();
    },
    frames(count = 1) {
      if (!Number.isInteger(count) || count < 0 || count > 3600) throw RangeError('0–3600 frames');
      for (let i = 0; i < count; i++) tick(1 / 60);
      return draw();
    },
  };
}
