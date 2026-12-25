import { rider, release, step, smash, clamp, smooth, LAUNCH, DECK, PUMP, tiers } from './physics.js';
import { ENTRY, POCKET } from './pins.js';

// Follow both strips, then turn back into 1–3. These are stick inputs,
// including a little lead for the gust on each course, not pose keyframes.
function carve(r) {
  if (r.phase === 'plunge') {
    const [a, b] = r.strips, x = a.x + (b.x - a.x) * smooth((r.s + 40) / 56);
    return clamp((3 * (x - r.x) - r.wind - .43 * r.hook) / 5.7, -1, 1);
  }
  if (r.phase !== 'air' && r.phase !== 'lane') return 0;
  const lane = r.phase === 'lane', lead = [.17, .22, .12, 0][r.tier];
  const x = POCKET + 2.65 * ((ENTRY - r.d) / r.v - lead);
  const bite = lane ? 4.2 + r.moves.length * .6 : .72;
  return clamp((-2.65 + 4 * (x - r.x) - r.wind - bite * r.hook) / (lane ? 5 : 3.4), -1, 1);
}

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
    held = { tuck: true, autoPump: true }; taps = {};
    view.reset(r);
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
          pump: p.s >= PUMP, flip: go && ['flip', 'spin'].includes(p.stunt), trick: go && p.stunt === 'grab' }, sub);
      }
      step(r, { steer: carve(r), ...held, ...taps, pump: taps.pump || (held.autoPump && r.s >= PUMP) }, sub,
        cue => { if (cue === 'strike' || cue === 'pin' && r.down === 1) view.deck.burst(r, time); });
      taps = {};
    }
  }
  reset();
  window.__MEGADROP_TRAILER__ = {
    reset, spawnRivals, state,
    camera(next) {
      if (!['pov', 'chase', 'impact', 'kicker', 'rack'].includes(next)) throw RangeError('Unknown camera');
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
      Object.assign(r, { phase: 'lane', s: LAUNCH, y: DECK, x: POCKET, vx: -3.8, v: 41, gutter: false, busted: false });
      mode = 'impact'; smash(r); return draw();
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
