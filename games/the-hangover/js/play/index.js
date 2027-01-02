// Shared set pieces. PLACEHOLDER implementations: the play owner replaces them
// and keeps every kind, spec field and result field listed here.
//
// Every set piece is `async (g, spec) => result`.
// Common spec: { text (goal), hint, easy }.
// Common result: { won: true, grade: 0..1, ...extra }. A set piece that can be lost
// calls g.fail(reason) itself unless spec.noFail is set, in which case it resolves { won: false }.
import { clamp, flat, headingTo, wrapAngle, toward, follow } from '../core/math.js';

const done = (g, grade = 1, extra = {}) => { g.points(100 + 200 * clamp(grade), 'game'); if (grade > 0.85) g.stats.perfect++; g.sound('good'); return { won: true, grade: clamp(grade), ...extra }; };
const goal = (g, s) => { if (s.text) g.goal(s.text); if (s.hint) g.hint(s.hint); };
const clearGoal = (g, s) => { if (s.text) g.goal(''); g.ui.meters = []; };

// Generic "fill the bar" stand-in.
async function filler(g, spec, kind, label = 'Go', sec = 3) {
  goal(g, spec);
  const r = await g.minigame({
    kind, labels: { use: label }, stick: false, state: { p: 0 },
    step(s, dt, g, inp) { s.p += (inp.held.use || inp.hit.use ? 1 : 0.15) * dt / (g.quick ? 0.3 : sec); g.meter('p', spec.label || label, s.p); return s.p >= 1 ? 1 : undefined; },
    bot(s, inp) { inp.press('use'); },
  });
  clearGoal(g, spec); return done(g, r);
}

export const GAMES = {
  // Stop a sweeping needle in the zone. { label, rounds = 3, speed = 1, width = 0.2 }
  async timing(g, spec) {
    let sum = 0; const n = spec.rounds || 3;
    for (let i = 0; i < n; i++) sum += { perfect: 1, good: 0.7, miss: 0.3 }[await g.react({ label: spec.label || 'Now', once: !!spec.noFail })];
    return done(g, sum / n);
  },
  // Keep a wobbling value centred. { label, sec = 6, drift = 1 }
  balance: (g, spec) => filler(g, spec, 'balance', spec.label || 'Steady'),
  // Repeated effort. { label, sec = 4 }
  effort: (g, spec) => filler(g, spec, 'effort', spec.label || 'Push'),

  // Search an area. { items: { key: { at, label, need, clue, extra, run, text } }, count, text }
  // Same item shape as g.gather. The full version adds the knack pulse and inspection.
  async search(g, spec) { const n = await g.gather(spec.items, { text: spec.text || 'Look for clues', count: spec.count, hint: spec.hint, onEach: spec.onEach }); return done(g, 1, { found: n }); },

  // Examine one object up close and find its details. { title, model, art, spots: [{ id, label, x, y, line, clue }] } x,y in 0..1
  async inspect(g, spec) {
    g.card({ title: spec.title, text: spec.text || '', kind: 'inspect', art: spec.art });
    const left = [...(spec.spots || [])];
    while (left.length) { const i = await g.menu(left.map(s => ({ text: s.label })), { title: spec.title, kind: 'inspect' }); const [s] = left.splice(i, 1); if (s.line) await g.say(s.line); if (s.clue) g.clue(s.clue); }
    g.card(null); return done(g, 1);
  },

  // Put events in order on the night's timeline, or answer deductions.
  // { mode: 'order', events: [{ id, text, time }] (given in the right order) }
  // { mode: 'ask', rounds: [{ q, options: [text], answer: index, right: lineId, wrong: lineId }] }
  async deduce(g, spec) {
    let miss = 0;
    if (spec.rounds) for (const r of spec.rounds) {
      for (;;) { const i = await g.menu(r.options.map(text => ({ text })), { title: r.q, kind: 'deduce', auto: r.answer }); if (i === r.answer) break; miss++; g.sound('miss'); if (r.wrong) await g.say(r.wrong); }
      if (r.right) await g.say(r.right);
    } else {
      const left = [...spec.events];
      while (left.length > 1) { const shown = [...left].reverse(); const i = await g.menu(shown.map(e => ({ text: e.text, tag: e.time })), { title: spec.text || 'What happened next?', kind: 'deduce', auto: shown.length - 1 }); if (shown[i] === left[0]) left.shift(); else { miss++; g.sound('miss'); } }
    }
    return done(g, 1 - miss * 0.2, { misses: miss });
  },

  // Talk your way through: keep suspicion down. { with: actorId, label = 'Suspicion', limit,
  //   rounds: [{ ask: lineId, options: [{ line, heat: -1..1, reply: lineId | group, need }] }] }
  async bluff(g, spec) {
    let heat = spec.start ?? 0.3; g.meter('heat', spec.label || 'Suspicion', heat, { bad: true });
    for (const r of spec.rounds) {
      if (r.ask) await g.say(r.ask);
      const best = r.options.reduce((b, o, i) => ((o.heat || 0) < (r.options[b].heat || 0) ? i : b), 0);
      const i = await g.choose(r.options.map((o, i) => ({ line: o.line, text: o.text, need: o.need, value: i })), { limit: spec.limit, auto: best, timeout: best });
      const o = r.options[i]; heat = clamp(heat + (o.heat || 0) * 0.5); g.meter('heat', spec.label || 'Suspicion', heat, { bad: true });
      if (o.reply) await (g.lines[o.reply] ? g.say(o.reply) : g.talk(o.reply));
    }
    g.meter('heat', null); return done(g, 1 - heat, { heat });
  },

  // Drive. { car: thingId, to: target | distance (m along the road), traffic: 0..1, siren, limit (sec), chase: thingId, flee: thingId,
  //   careful (penalise bumps), maxSpeed, events: [{ at: 0..1, run(g, s) }], lines: group spoken along the way, passengers }
  // Resolves when the destination is reached. Without `to` or `distance` on a road place, drives the road length.
  async drive(g, spec) {
    goal(g, spec);
    const car = g.thing(spec.car), road = g.placeDef.road, p0 = [...car.pos];
    const dest = spec.to !== undefined ? [...g.where(spec.to).pos] : road ? [p0[0], 0, p0[2] - (spec.distance || Math.min(600, road.length))] : car.at(0, 0, spec.distance || 200);
    const total = Math.max(1, flat(p0, dest)), top = spec.maxSpeed || 30, evs = [...(spec.events || [])];
    car.solid = false; car.sync(); if (spec.siren) car.siren = true;
    const talk = spec.lines ? g.group(spec.lines) : [];
    g.cam.manual((c, dt) => { const want = car.at(0, 2.6, -7); c.pos = dt ? c.pos.map((v, i) => follow(v, want[i], 6, dt)) : want; c.look = car.at(0, 1.2, 4); c.fov = 60; });
    await g.minigame({
      kind: 'drive', car, buttons: ['alt', 'back'], labels: { alt: spec.siren ? 'Siren' : 'Horn', back: 'Brake' }, state: { u: 0 },
      step(s, dt, g, inp) {
        const gas = g.quick ? 1 : inp.y; car.speed = toward(car.speed, inp.held.back ? 0 : gas * top, (gas > 0 ? 8 : 12) * dt);
        car.steer = follow(car.steer, -inp.x, 6, dt); car.heading += car.steer * 1.4 * dt * clamp(car.speed / 8, -1, 1);
        const k = g.quick ? 8 : 1; car.pos = car.at(0, 0, car.speed * dt * k);
        s.u = clamp(1 - flat(car.pos, dest) / total); g.meter('route', 'Distance', s.u);
        while (evs.length && s.u >= evs[0].at) { const e = evs.shift(); g.side(() => e.run(g, s)); }
        if (talk.length && !g.line && s.u > 0.05) g.say(talk.shift(), { wait: false });
        return flat(car.pos, dest) < (spec.r || 12) || s.u > 0.985 ? true : undefined;
      },
      bot(s, inp) { inp.y = 1; inp.x = clamp(-wrapAngle(headingTo(car.pos, dest) - car.heading) * 2, -1, 1); },
    });
    for (const e of evs) await e.run(g, {});
    for (const id of talk) await g.say(id);
    await g.until(() => !g.line);
    car.speed = 0; car.solid = true; car.sync(); clearGoal(g, spec); return done(g, 1, { bumps: 0 });
  },
  // Ride along while someone else drives; mostly a moving backdrop for dialogue. { car, sec, speed = 20, lines, cam: 'ride' | 'chase' }
  async ride(g, spec) {
    const car = g.thing(spec.car); car.solid = false; car.sync();
    const stop = g.every(dt => { car.speed = spec.speed || 20; car.pos = car.at(0, 0, car.speed * dt); });
    if (spec.cam !== false) g.cam.manual(c => { c.pos = car.at(0.6, 1.5, 4.2); c.look = car.at(0, 1.1, 0); c.fov = 40; });
    if (spec.lines) await g.talk(spec.lines, { cam: false }); if (spec.run) await spec.run(g); if (spec.sec) await g.wait(spec.sec);
    stop(); car.speed = 0; return { won: true, grade: 1 };
  },
  // Push a car on foot with friends. { car, to, pushers: [ids] }
  async push(g, spec) {
    const car = g.thing(spec.car), r = await filler(g, spec, 'push', 'Push');
    if (spec.to !== undefined) await car.roll(spec.to, { sec: g.quick ? 0.2 : 2 });
    return r;
  },
  // Evade telegraphed attacks. { from: actorId, kind: 'swing' | 'zap' | 'grab' | 'swipe', count = 5, lives = 3, scripted: last one always lands }
  async dodge(g, spec) {
    goal(g, spec); let hits = 0; const n = g.quick ? 1 : spec.count || 5;
    for (let i = 0; i < n; i++) { const r = await g.react({ action: 'back', label: spec.label || 'Dodge', once: true }); if (r === 'miss') hits++; }
    clearGoal(g, spec); return done(g, 1 - hits / n, { hits });
  },
  // A clumsy slapstick scuffle. { foes: [actorId], sec, goal: 'win' | 'survive' | 'escape' }
  scuffle: (g, spec) => filler(g, spec, 'scuffle', 'Shove'),
  // Get past watchers unseen. { to, watchers: [{ actor, path, fov, range }], text }
  async sneak(g, spec) { const lim = g.gaitLimit; g.gaitLimit = 'sneak'; await g.reach(spec.to, spec.text || 'Sneak past'); g.gaitLimit = lim; return done(g, 1, { seen: 0 }); },
  // Throw something at a target. { item, at, count = 1, label, from }
  toss: (g, spec) => filler(g, spec, 'toss', spec.label || 'Throw', 1.5),
  // Catch things thrown to you. { item, count = 4, from }
  catch: (g, spec) => filler(g, spec, 'catch', 'Catch'),
  // Move something heavy or fragile without waking or spilling it. { thing, path: [targets], label, noise }
  async haul(g, spec) { const r = await filler(g, spec, 'haul', spec.label || 'Careful'); const t = spec.thing && g.find(spec.thing, true); if (t && spec.path?.length) t.place(spec.path[spec.path.length - 1]); return r; },
  // Hit cues in time. { song, beats = 16, bpm = 100, label, lanes = 2, sec }
  rhythm: (g, spec) => filler(g, spec, 'rhythm', spec.label || 'Hit it'),
  // Casino games. { stake, target, hands, scripted }
  craps: async (g, spec) => ({ ...(await filler(g, spec, 'craps', 'Roll')), winnings: spec.target || 0 }),
  blackjack: async (g, spec) => ({ ...(await filler(g, spec, 'blackjack', 'Deal')), cash: spec.target || 82400 }),
  // Small dexterity jobs. { kind: 'pack' | 'pour' | 'count' | 'untangle' | 'pick' | 'dial' | 'rps', steps, label }
  fiddle: (g, spec) => filler(g, spec, 'fiddle', spec.label || 'Do it', 2),
};
