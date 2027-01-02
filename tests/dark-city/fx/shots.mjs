// Fixed comparison shots for the effects, beyond those of ../bench/shots.json. Captured by reel.mjs.
const mid = (a, b, k = 0.5) => a.map((v, i) => v + (b[i] - v) * k);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
// A camera square on to the line from a to b.
const across = (a, b, d, up = 0.3, fov = 50, along = 0) => {
  const m = mid(a, b), x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z) || 1;
  return { pos: [m[0] - (z / l) * d + (x / l) * along, m[1] + up, m[2] + (x / l) * d + (z / l) * along], at: m, fov, ap: 0 };
};
const beamCam = (d, up, fov, along) => (g, A, C) => (dt, g) => {
  const b = g.tuner.beam; if (b && !C.st.cam) C.st.cam = across(b.from, b.to, d, up, fov, along);
  return C.st.cam || { pos: C.at(-4, 2), at: C.at(2, 1.4), fov };
};

const street = { ch: 'goodwins', scene: 'confront', beat: 3 };
const roof = { ch: 'billboard', scene: 'roof', beat: 9 };
const duel = { ch: 'duel', scene: 'below', beat: 8 };
const sky = { ch: 'duel', scene: 'sky', beat: 2 };

// Staged in the open street ahead of the player.
const staged = (id, tags, at, stage, o = {}) => ({ id, tags, ...street, origin: [0, 0, 8, Math.PI], idle: true, hold: true, at, strip: [at * 0.4, at, at * 2], ...o,
  stage: C => { C.look(C.at(4, 1.6, -5), C.at(4, 1.3), 50); return stage(C); } });
const worn = (id, at, stage) => ({ id, tags: ['tune', 'aura'], ...street, idle: true, hold: true, at, strip: [at * 0.4, at, at * 2],
  stage: C => { C.g.actor('schreber').show = false; C.look(C.at(2.6, 1.5, 1.6), C.at(0, 1.0), 50); return stage(C); } });

const hold = () => ({ tune: true, tuneP: true });
const calm = C => { const t = C.g.task; t.cd = 99; t.rocks.length = 0; t.rings.length = 0; t.grab = null; };
const ring = C => { const t = C.g.task; t.cd = 99; t.rocks.length = 0; t.rings.push({ p: t.center(t.foe), r: 0, t: 0, warn: 1.0 }); };
const bolt = (C, d = 8) => {
  const t = C.g.task, from = C.at(d, 1.6, 0.5), to = C.at(0, 1.3), L = Math.hypot(...from.map((v, i) => to[i] - v));
  for (const f of t.foes) f.cd = 99;
  t.bolts.push({ p: from, v: from.map((v, i) => ((to[i] - v) / L) * 13), t: 3, f: t.foes[0] });
};

export const SHOTS = [
  // ---- tuning
  { id: 't-clash-below', tags: ['tune'], ch: 'duel', scene: 'below', beat: 10, at: 2.5, ref: 5656, strip: [1, 2.5, 4] },
  { id: 't-clash-side', tags: ['tune'], ch: 'duel', scene: 'below', beat: 10, at: 2.5, cam: beamCam(7, 0.6, 55) },
  { id: 't-guard', tags: ['tune', 'marks'], ...duel, until: 'g.task.guard > 0', pre: 0.1, stage: calm, at: 1.5, input: hold, ref: 5662 },
  { id: 't-sky-guard', tags: ['tune', 'marks'], ...sky, until: 'g.task.guard > 0', pre: 0.1, stage: calm, at: 1.5, input: hold, ref: 5842 },
  { id: 't-alien', tags: ['tune'], ch: 'laboratory', scene: 'works', beat: 8, until: 'g.beamFx', at: 1.2 },
  { id: 't-rage', tags: ['tune'], ...street, at: 1.0 },
  { id: 't-wall', tags: ['tune'], ch: 'edge', scene: 'wall', beat: 7, at: 0.6 },
  { id: 't-gate', tags: ['tune'], ch: 'neptune', scene: 'gate', beat: 4, at: 1.5 },
  { id: 't-idle-aura', tags: ['tune'], ch: 'neptune', scene: 'gate', beat: 4, at: 1.5, idle: true },
  { id: 't-idle-tank', tags: ['tune'], ch: 'rooftops', scene: 'tank', beat: 3, at: 1.5, idle: true },
  { id: 't-ball', tags: ['tune'], ch: 'remember', scene: 'vendor', beat: 1, at: 1.2 },
  staged('t-beam', ['tune'], 1.5, C => { C.fx.beam({ from: C.at(1.5, 1.5), to: C.at(6.5, 1.3), kind: 'tune' }); }),
  staged('t-beam-alien', ['tune'], 1.5, C => { C.fx.beam({ from: C.at(1.5, 1.5), to: C.at(6.5, 1.3), kind: 'alien' }); }),
  staged('t-beam-clash', ['tune'], 2.5, C => { C.look(C.at(4.5, 2.4, -6.5), C.at(4.5, 1.0), 55); C.fx.beam({ from: C.at(1, 1.5), to: C.at(8, 1.5), kind: 'clash', clash: 0.5 }); }),
  staged('t-shove', ['tune'], 0.25, C => { C.look(C.at(-2.5, 2.1, 0.8), C.at(6, 1.2), 58); C.fx.burst('shockwave', { pos: C.at(1, 1.3), dir: C.fwd, scale: 0.8 }); }),
  staged('t-wave', ['tune'], 0.35, C => { C.fx.burst('shockwave', { pos: C.at(4, 1.2), scale: 1 }); }),
  staged('t-ripple', ['tune'], 0.5, C => { C.fx.burst('ripple', { pos: C.at(4, 1.4), scale: 1.2 }); }),
  staged('t-spiral', ['tune'], 0.9, C => { C.fx.burst('spiral', { pos: C.at(4, 1.4), scale: 1.5 }); }),
  staged('t-hit', ['tune'], 0.12, C => { C.look(C.at(4, 1.6, -4), C.at(4, 1.4), 50); C.fx.burst('tuneHit', { pos: C.at(4, 1.4), dir: C.fwd, scale: 1.2 }); }),
  staged('t-burst', ['tune'], 0.25, C => { C.fx.burst('burst', { pos: C.at(4, 1.6), scale: 1 }); }),
  // auras on the real cast
  worn('a-shield', 1.2, C => { C.fx.aura(C.fig('me'), { kind: 'shield' }); }),
  worn('a-shield-hit', 0.15, C => { C.fx.aura(C.fig('me'), { kind: 'shield' }); C.A.advance(0.8); C.fx.burst('tuneShieldHit', { pos: C.at(0.8, 1.3, 0.3) }); }),
  worn('a-alien', 1.2, C => { C.fx.aura(C.fig('me'), { kind: 'alien' }); }),
  worn('a-held', 1.2, C => { C.fx.aura(C.fig('me'), { kind: 'held' }); }),
  worn('a-tunable', 1.2, C => { C.fx.aura(C.fig('me'), { kind: 'tunable' }); }),
  { id: 'a-cage', tags: ['tune', 'aura'], ch: 'duel', scene: 'below', beat: 5, at: 1.5 },

  // ---- marks of play
  { id: 'm-goal-sink', tags: ['marks'], ch: 'midnight', scene: 'city', beat: 12, at: 1.0, idle: true },
  { id: 'm-goal-step', tags: ['marks'], ch: 'midnight', scene: 'city', beat: 14, at: 1.0, idle: true },
  { id: 'm-goal-lower', tags: ['marks'], ch: 'midnight', scene: 'city', beat: 17, at: 1.0, idle: true },
  { id: 'm-goal-raise', tags: ['marks'], ch: 'rooftops', scene: 'roofs', beat: 2, at: 1.0, idle: true },
  { id: 'm-goal-draw', tags: ['marks'], ch: 'rooftops', scene: 'roofs', beat: 3, at: 1.0, idle: true },
  { id: 'm-goal-tower', tags: ['marks'], ch: 'dawn', scene: 'mend', beat: 1, at: 1.5, idle: true },
  { id: 'm-rocks', tags: ['marks'], ...duel, until: 'g.task.rocks?.some(r => r.foe && !(r.wait > 0) && r.t < 5.7)', at: 0.1, input: () => ({}) },
  { id: 'm-rocks-wait', tags: ['marks'], ...duel, until: 'g.task.rocks?.some(r => r.foe && r.wait > 0)', at: 0.4, input: () => ({}) },
  { id: 'm-sky-rocks', tags: ['marks'], ...sky, until: 'g.task.rocks?.some(r => r.foe && !(r.wait > 0) && r.t < 5.6)', at: 0.1, input: () => ({}) },
  { id: 'm-rock-close', tags: ['marks'], ...duel, until: 'g.task.rocks?.some(r => r.foe && r.wait > 0)', at: 0.4, input: () => ({}),
    cam: (g, A, C) => { const r = g.task.rocks.find(r => r.foe), p = r.p.slice(); return { pos: add(mid(p, C.p, 0.25), [0.6, 0.8, 0]), at: add(p, [0, 0.3, 0]), fov: 45, ap: 0 }; } },
  { id: 'm-rock-kinds', tags: ['marks'], ...duel, pre: 0.5, input: () => ({}), at: 0.6, stage: C => {
    calm(C); const t = C.g.task;
    for (let i = 0; i < 6; i++) t.rocks.push({ p: C.at(6, 1.2 + (i > 2 ? 1.8 : 0), ((i % 3) - 1) * 2.2), v: [0, 0, 0], foe: i !== 4, held: i === 4, wait: 99, t: 6, size: 0.6, dmg: 0, id: i + 1 });
    C.look(C.at(0.5, 2.4), C.at(6, 2.3), 55);
  } },
  { id: 'm-rock-fly', tags: ['marks'], ...duel, pre: 0.5, input: () => ({}), at: 0.35, strip: [0.2, 0.35, 0.5], stage: C => {
    calm(C); const t = C.g.task;
    t.rocks.push({ p: C.at(10, 1.6, 1.5), v: C.fwd.map(v => -v * 12), foe: true, wait: 0, t: 6, size: 0.6, dmg: 0, id: 3 });
    C.look(C.at(6, 2.2, 6), C.at(6.5, 1.5, 1.5), 50);
  } },
  { id: 'm-mote', tags: ['marks'], ...street, origin: [0, 0, 8, Math.PI], idle: true, hold: true, at: 1, stage: C => { C.g.task.motes = [{ p: C.at(4, 1.2) }]; C.look(C.at(0, 1.7), C.at(4, 1.2), 50); } },
  { id: 'm-ring-warn', tags: ['marks'], ...duel, pre: 1, stage: ring, at: 0.6, input: () => ({}) },
  { id: 'm-ring', tags: ['marks'], ...duel, pre: 1, stage: ring, at: 1.45, input: () => ({}), strip: [1.2, 1.45, 1.7] },
  { id: 'm-sky-ring', tags: ['marks'], ...sky, pre: 1, stage: ring, at: 1.5, input: () => ({}) },
  { id: 'm-bolt', tags: ['marks'], ch: 'edge', scene: 'wall', beat: 10, pre: 1, stage: bolt, at: 0.3, input: () => ({}) },
  { id: 'm-bolt-side', tags: ['marks'], ch: 'duel', scene: 'below', beat: 3, pre: 1, stage: C => { bolt(C, 9); C.look(C.at(5, 1.8, 4.5), C.at(5, 1.3)); }, at: 0.3, input: () => ({}) },
  { id: 'm-ward', tags: ['marks'], ...roof, pre: 0.5, stage: C => { C.g.task.traps.length = 0; }, at: 1.0, input: hold },
  { id: 'm-ward-duel', tags: ['marks'], ...duel, at: 1.0, input: hold },
];
