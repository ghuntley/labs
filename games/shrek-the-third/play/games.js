// Shared minigames. PLACEHOLDER implementations with the agreed options.
// Every game resolves { won, score /*0..1*/, ... }. Common options: text, hint, dur, pass (0..1),
// fail (string: fail the scene below `pass`; otherwise the story goes on), onStep(g, i, ok), onTick(g, s, dt).

import { clamp, lerp, dist, dist2, spline, pathLength, yawTo, damp, dampAngle, mix3, local } from '../core/math.js';

const done = (g, o, score, extra = {}) => {
  score = clamp(score); const won = score >= (o.pass ?? 0.4);
  if (o.text) g.objective('');
  g.meter(null); g.counter(null); g.ui.markers = [];
  if (!won && o.fail) return g.fail(o.fail);
  g.score(Math.round(score * 300), 'game'); if (score > 0.9) g.stats.perfect++;
  return { won, score, ...extra };
};
const open = (g, o) => { if (o.text) g.objective(o.text); if (o.hint) g.hint(o.hint, 5); };
const run = (g, kind, o, def) => { open(g, o); const up = def.update; return g.activity({ kind, control: 'none', ...def, update: (s, dt, g2, i) => { const r = up(s, dt, g2, i); o.onTick?.(g, s, dt); return r; } }).then(r => done(g, o, r.score ?? r, typeof r === 'object' ? r : {})); };
const pressed = (i, a = 'attack') => i.consume(a) || (a !== 'use' && i.consume('use')) || (a !== 'jump' && i.consume('jump'));

export const GAMES = {
  // Hit beats in time. {bpm, beats, pattern:[0|1..], lanes:1..3, label, anim}
  rhythm: (g, o) => {
    const n = g.quick ? 3 : o.beats || 12, gap = 60 / (o.bpm || 100), pat = o.pattern || [1, 1, 1, 0];
    const notes = []; for (let i = 0; notes.length < n; i++) if (pat[i % pat.length]) notes.push({ t: 1.2 + i * gap, lane: (o.lanes > 1 ? (i * 7) % o.lanes : 0), hit: 0 });
    const acts = ['attack', 'jump', 'heavy'].slice(0, o.lanes || 1);
    return run(g, 'rhythm', o, { touch: acts, tap: acts.length === 1, labels: { attack: o.label || 'Hit', jump: 'Hop', heavy: 'Stomp' }, state: { notes, good: 0, lanes: acts.length, text: o.label },
      update(s, dt, g, i) {
        acts.forEach((a, l) => { if (acts.length === 1 ? pressed(i) : i.consume(a)) { const m = notes.find(m => !m.hit && m.lane === l && Math.abs(m.t - s.t) < 0.22); if (m) { m.hit = 1; s.good++; g.sfx('note_' + 'abc'[l]); if (o.anim) g.player?.anim(o.anim); o.onStep?.(g, notes.indexOf(m), true); } } });
        for (const m of notes) if (!m.hit && s.t - m.t > 0.22) { m.hit = -1; o.onStep?.(g, notes.indexOf(m), false); }
        if (s.t > notes[n - 1].t + 0.5) return { score: s.good / n };
      }, bot(s, i) { for (const m of notes) if (!m.hit && Math.abs(m.t - s.t) < 0.03) i.tap(acts[m.lane]); } });
  },
  // Keep a drifting needle inside the zone. {dur, drift, zone, label, axis:'x'|'y'}
  balance: (g, o) => {
    const D = g.dur(o.dur || 8), z = o.zone || 0.25;
    return run(g, 'balance', o, { touch: [], state: { v: 0.5, vel: 0, inside: 0, text: o.label, bars: [{ label: o.label || 'Steady', v: 0.5, lo: 0.5 - z / 2, hi: 0.5 + z / 2 }] },
      update(s, dt, g, i) { s.vel += (Math.sin(s.t * 1.7) + Math.sin(s.t * 2.9 + 1)) * (o.drift || 0.6) * dt + (o.axis === 'y' ? i.my : i.mx) * 2.2 * dt; s.vel *= 1 - dt * 1.5; s.v = clamp(s.v + s.vel * dt); s.bars[0].v = s.v; if (Math.abs(s.v - 0.5) < z / 2) s.inside += dt; if (s.t >= D) return { score: s.inside / D }; },
      bot(s, i) { const c = clamp((0.5 - s.v) * 8 - s.vel * 2, -1, 1); if (o.axis === 'y') i.my = c; else i.mx = c; } });
  },
  // Aim and throw or shoot at targets. {targets:[target...], need, from, kind, label, dur, moving, anim}
  aim: (g, o) => {
    const tg = (o.targets || [[0, 1, 8]]).map(t => ({ t, hit: false })), need = Math.min(o.need || tg.length, tg.length), D = o.dur ? g.dur(o.dur, 3) : 0;
    const posOf = m => { const w = g.where(m.t); return w.actor ? w.actor.chest : w.prop ? w.prop.center : w.pos; };
    return run(g, 'aim', o, { touch: ['attack'], pointer: true, labels: { attack: o.label || 'Throw' }, state: { got: 0, shots: 0, targets: tg, posOf, cursor: { x: 0.5, y: 0.5 }, text: o.label },
      update(s, dt, g, i) {
        s.cursor.x = i.ax * 0.5 + 0.5; s.cursor.y = 0.5 - i.ay * 0.5; g.counter(o.count || 'Hits', s.got, need);
        if (i.consume('attack') || i.consume('use')) {
          const m = tg.find(m => !m.hit); s.shots++;
          if (m) { m.hit = true; s.got++; const to = posOf(m), from = o.from ? g.where(o.from).pos : g.player?.chest || g.cam.pos; g.play.shoot(from, to, { kind: o.kind || 'tomato', hostile: false }); if (g.player) g.player.anim(o.anim || 'throw'); g.fx('hit', { pos: to }); g.sfx('splat'); const w = g.where(m.t); if (w.prop?.breakable) w.prop.destroy(); o.onStep?.(g, tg.indexOf(m), true); }
        }
        if (s.got >= need) return { score: 1 }; if (D && s.t > D) return { score: s.got / need };
      }, bot(s, i, g, t) { if (s.t > (t.n || 0.3)) { t.n = s.t + 0.4; i.tap('attack'); } } });
  },
  // Steer along a course, dodging obstacles and passing gates. {path:[pts], speed, width, gates, obstacles, vehicle:prop|actor, label, kind}
  steer: (g, o) => course(g, 'steer', o),
  ride: (g, o) => course(g, 'ride', o),
  fly: (g, o) => course(g, 'fly', o),
  // Gather things on foot. {items:[target...] | actors:[actor...], kind, need, dur, label, flee}
  collect: (g, o) => {
    const items = o.actors ? o.actors.map(a => ({ a: g.actor(a) })) : (o.items || []).map(t => ({ p: g.pickup(t, { kind: o.kind || 'apple', magnet: 2 }) }));
    const need = Math.min(o.need || items.length, items.length), D = o.dur ? g.dur(o.dur, 4) : 0;
    return run(g, 'collect', o, { control: 'walk', state: { got: 0 },
      update(s, dt) {
        for (const m of items) if (!m.got && (m.p ? m.p.got : dist2(m.a.pos, g.player.pos) < 1.2 + g.player.radius + m.a.radius)) { m.got = true; if (m.a) { m.a.stop(); g.sfx('pickup'); if (!o.keep) m.a.show(false); } s.got++; o.onStep?.(g, s.got - 1, true); }
        g.counter(o.count || 'Collected', s.got, need); g.ui.markers = items.filter(m => !m.got).slice(0, 6).map(m => ({ target: m.a || m.p.pos, up: 0.6 }));
        if (o.flee) for (const m of items) if (m.a && !m.got && !m.a.goal && dist2(m.a.pos, g.player.pos) < 6) { const y = yawTo(g.player.pos, m.a.pos) + g.rand.range(-1, 1); m.a.run(g.world.spot([m.a.pos[0] + Math.sin(y) * 5, m.a.pos[1], m.a.pos[2] + Math.cos(y) * 5]), { speed: o.flee === true ? 3 : o.flee }); }
        if (s.got >= need || (D && s.t > D)) { for (const m of items) if (m.p && !m.p.got) g.pickups.delete(m.p.id); return { score: s.got / need, got: s.got }; }
      }, bot(s, i, g, t) { const m = items.filter(m => !m.got).sort((a, b) => dist2((a.a || a.p).pos, g.player.pos) - dist2((b.a || b.p).pos, g.player.pos))[0]; if (m) { if (t.m !== m) { t.m = m; t.t = 0; t.wp = null; } g.botWalk(m.a || m.p.pos, t); } } });
  },
  // Follow or catch a runner along a path. {target:actor, path, speed, catch, lose}
  chase: (g, o) => {
    const a = g.actor(o.target); let arrived = false; a.run(o.path, { speed: o.speed || 5 }).then(() => { arrived = true; });
    return run(g, 'chase', o, { control: 'walk', state: { far: 0 }, update(s, dt) {
      const d = dist2(a.pos, g.player.pos); g.ui.marker = { target: a }; if (d > (o.lose || 30)) s.far += dt;
      if (a.goal) a.goal.speed = (o.speed || 5) * (d > 14 ? 0.5 : d < 4 && !o.catch ? 1.3 : 1);
      if (o.catch && d < 2 + a.radius) { a.stop(); return { score: 1 }; }
      if (arrived && (!o.catch || d < 4)) return { score: clamp(1 - s.far / 10, 0.5, 1) };
    }, bot(s, i, g, t) { g.botWalk(a, t); }, end() { g.ui.marker = null; } });
  },
  // Reach a goal unseen. {goal, guards:[{actor|cast, path, range, fov}], label}
  sneak: (g, o) => {
    const gs = (o.guards || []).map((d, i) => ({ ...d, a: d.actor ? g.actor(d.actor) : g.spawn('watch' + i, d.cast || 'knight', d.path[0]), k: 0 }));
    const prev = g.heroOpts; g.possess(g.player, { ...prev, kit: 'sneak', cam: { ...prev?.cam, snap: false } });
    const start = [...g.player.pos];
    return run(g, 'sneak', o, { control: 'walk', state: { alert: 0, caught: 0, guards: gs }, update(s, dt) {
      g.ui.marker = { target: o.goal }; let seen = false;
      for (const w of gs) { if (w.path?.length > 1 && !w.a.goal) { w.k = (w.k + 1) % w.path.length; w.a.walk(w.path[w.k]); } const d = dist2(w.a.pos, g.player.pos), ang = Math.abs(((yawTo(w.a.pos, g.player.pos) - w.a.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d < (w.range || 9) && ang < (w.fov || 1.1) / 2 + 0.2 && g.world.clear(w.a.eye, g.player.eye)) seen = true; }
      s.alert = clamp(s.alert + (seen && !g.auto ? dt * 1.2 : -dt * 0.5)); g.meter('Suspicion', s.alert);
      if (s.alert >= 1) { s.alert = 0; s.caught++; g.sfx('whistle'); g.toast('Spotted! Try again.'); o.onStep?.(g, s.caught, false); g.player.place(start); }
      if (g.near(o.goal, o.r || 2)) return { score: clamp(1 - s.caught * 0.2, 0.5, 1) };
    }, bot(s, i, g, t) { g.botWalk(o.goal, t); }, end() { g.ui.marker = null; g.player.sneak = false; g.play.possess(g.player, prev || {}); } });
  },
  // Tug of war: tap to pull your way. {dur, pull, label, rounds}
  tug: (g, o) => run(g, 'tug', o, { touch: ['attack'], tap: true, labels: { attack: o.label || 'Pull' }, state: { v: 0.5, text: o.label, bars: [{ label: o.label || 'Pull', v: 0.5 }] },
    update(s, dt, g, i) { s.v -= (o.pull || 0.12) * dt; if (pressed(i)) { s.v += 0.06; o.onStep?.(g, 0, true); } if (g.opts.autoMash && i.down.attack) s.v += 0.35 * dt; s.v = clamp(s.v); s.bars[0].v = s.v; if (s.v >= 1) return { score: clamp(1.2 - s.t / 20, 0.5, 1) }; if (o.dur && s.t > g.dur(o.dur, 3)) return { score: s.v }; if (s.v <= 0 && s.t > 2) { if (o.fail) return { score: 0 }; s.v = 0.3; } },
    bot: tapper }),
  // Fill a meter by tapping. {count, label, anim}
  mash: (g, o) => run(g, 'mash', o, { touch: ['attack'], tap: true, labels: { attack: o.label || 'Go' }, state: { v: 0, n: 0, bars: [{ label: o.label || 'Go!', v: 0 }] },
    update(s, dt, g, i) { if (pressed(i)) { s.v += 1 / (o.count || 12); if (o.anim && s.n % 3 === 0) g.player?.anim(o.anim); s.n++; o.onStep?.(g, s.n - 1, true); } else if (g.opts.autoMash && i.down.attack) s.v += dt * 0.6; s.bars[0].v = clamp(s.v); if (s.v >= 0.999) return { score: clamp(1.3 - s.t / ((o.count || 12) / 4), 0.5, 1) }; }, bot: tapper }),
  // Repeat or follow a sequence of actions. {steps:['attack','jump',...], labels, show}
  sequence: (g, o) => {
    const steps = o.steps || ['attack', 'jump', 'attack', 'heavy'], acts = [...new Set(steps)];
    return run(g, 'sequence', o, { touch: acts, labels: o.labels, state: { k: 0, miss: 0, steps }, update(s, dt, g, i) {
      s.text = `${o.label || 'Next'}: ${o.labels?.[steps[s.k]] || steps[s.k]} {${steps[s.k]}}`; g.counter('Steps', s.k, steps.length);
      for (const a of acts) if (i.consume(a)) { if (a === steps[s.k]) { g.sfx('note_a'); s.k++; o.onStep?.(g, s.k - 1, true); } else { s.miss++; g.sfx('prompt_miss'); o.onStep?.(g, s.k, false); } break; }
      if (s.k >= steps.length) return { score: clamp(1 - s.miss * 0.15, 0.4, 1) };
    }, bot(s, i, g, t) { if (s.t > (t.n || 0.3)) { t.n = s.t + 0.3; i.tap(steps[s.k]); } } });
  },
  // Move side to side catching falling things. {count, need, kind, bad, width, at}
  catch: (g, o) => {
    const n = g.quick ? 3 : o.count || 10, c = [...g.where(o.at || g.player).pos], W = o.width || 5, yaw = g.player.yaw;
    return run(g, 'catch', o, { touch: [], state: { x: 0, got: 0, made: 0, drops: [] }, update(s, dt, g, i) {
      s.x = clamp(s.x + i.mx * 7 * dt, -W, W); g.player.pos = local(c, yaw, s.x, 0, 0); g.player.speed = Math.abs(i.mx) * 5;
      if (s.made < n && s.t > s.made * (o.every || 1.1)) { const x = g.rand.range(-W, W); s.drops.push({ x, y: 7, p: g.addProp('drop' + s.made++, { kind: o.kind || 'apple', pos: local(c, yaw, x, 7, 0), size: [0.4, 0.4, 0.4] }) }); }
      for (const d of s.drops) { d.y -= 5 * dt; d.p.pos = local(c, yaw, d.x, d.y, 0); if (d.y < 1.2 && Math.abs(d.x - s.x) < 1.1) { d.done = true; g.sfx('pickup'); s.got++; o.onStep?.(g, s.got - 1, true); } else if (d.y < 0) { d.done = true; o.onStep?.(g, s.got, false); } if (d.done) d.p.remove(); }
      s.drops = s.drops.filter(d => !d.done); g.counter(o.count_label || 'Caught', s.got, n);
      if (s.made >= n && !s.drops.length) return { score: s.got / n };
    }, bot(s, i) { const d = s.drops[0]; if (d) i.mx = clamp((d.x - s.x) * 3, -1, 1); } });
  },
  // Win someone over by picking the right lines. {rounds:[{ask, options:[{line, good, reply}]}], need, who}
  persuade: async (g, o) => {
    open(g, o); let good = 0; const R = o.rounds || [];
    for (const [k, r] of R.entries()) {
      g.meter(o.label || 'Won over', good / (o.need || R.length));
      if (r.ask) await g.say(r.ask);
      const best = Math.max(0, r.options.findIndex(x => x.good));
      const pick = r.options[await g.choose(r.options.map((x, i) => ({ line: x.line, text: x.text, value: i })), { prompt: r.prompt || o.prompt, auto: best, limit: o.limit })];
      if (pick.good) { good++; g.sfx('prompt_hit'); } else g.sfx('prompt_miss');
      if (pick.reply) await g.say(pick.reply); await o.onStep?.(g, k, !!pick.good);
    }
    return done(g, o, good / (o.need || R.length || 1), { good });
  },
  // Break props. {props:[ids], need, dur}
  smash: (g, o) => {
    const ps = o.props.map(p => (typeof p === 'string' ? g.prop(p) : p)); ps.forEach(p => { p.breakable = true; });
    if (!g.play.K?.moves) g.kit('fight');
    const need = Math.min(o.need || ps.length, ps.length), D = o.dur ? g.dur(o.dur, 4) : 0;
    return run(g, 'smash', o, { control: 'walk', touch: ['attack', 'jump'], labels: { attack: 'Smash' }, state: { got: 0 }, update(s) {
      const n = ps.filter(p => p.broken).length; while (s.got < n) s.got++; o.onStep?.(g, s.got - 1, true);
      g.counter(o.count || 'Smashed', s.got, need); g.ui.markers = ps.filter(p => !p.broken).slice(0, 6).map(p => ({ target: p }));
      if (s.got >= need || (D && s.t > D)) return { score: s.got / need };
    }, bot(s, i, g, t) { const p = ps.find(p => !p.broken); if (!p) return; if (dist2(p.pos, g.player.pos) > 1.6 + g.player.radius + p.size[0] / 2) { if (t.m !== p) { t.m = p; t.t = 0; t.wp = null; } g.botWalk(p, t); } else { i.tap('attack'); t.w = (t.w || 0) + g.rdt; if (t.w > 1.5) { t.w = 0; p.destroy(); } } } });
  },
  // Run for the exit with danger behind. {goal, path, chaser:actor, speed, dur}
  escape: (g, o) => {
    const c = o.chaser ? g.actor(o.chaser) : null, D = o.dur ? g.dur(o.dur, 6) : 0, d0 = dist2(g.player.pos, g.where(o.goal).pos);
    return run(g, 'escape', o, { control: 'walk', state: {}, update(s, dt) {
      g.ui.marker = { target: o.goal }; const left = dist2(g.player.pos, g.where(o.goal).pos);
      if (c) { const d = dist2(c.pos, g.player.pos); if (!c.goal || (s.re = (s.re || 0) - dt) < 0) { s.re = 0.4; c.run([...g.player.pos], { speed: (o.speed || 4.5) * (d > 15 ? 1.6 : 1) }); } g.meter(o.label || 'Danger', 1 - d / 15); if (d < c.radius + g.player.radius + 0.3 && !g.auto) return g.fail(o.fail || 'Caught!'), undefined; }
      else if (D) g.meter(o.label || 'Time', 1 - s.t / D);
      if (g.near(o.goal, o.r || 2.5)) return { score: 1 };
      if (D && s.t > D && !g.auto) { g.fail(o.fail || 'Too slow!'); }
    }, bot(s, i, g, t) { g.botWalk(o.goal, t); }, end() { g.ui.marker = null; c?.stop(); } });
  },
  // Hold a point against waves for a while. {at, dur, foes, hp}
  defend: async (g, o, P) => {
    let hp = 1; const at = g.where(o.at).pos, D = g.dur(o.dur || 30, 2);
    await P.brawl({ text: o.text, music: o.music, foes: o.foes, allies: o.allies, survive: D, kit: o.kit, update: (g, enc, dt) => {
      for (const f of P.enemies) if (dist2(f.pos, at) < (o.r || 4)) hp -= dt * 0.03;
      if (!P.enemies.length && !g.quick) (o.foes || []).forEach((f, i) => enc.list.push(P.spawnFoe({ ...f, id: undefined, at: Array.isArray(f.at?.[0]) || typeof f.at?.[0] === 'string' ? f.at[i % f.at.length] : f.at }, 50 + enc.list.length)));
      g.meter(o.label || 'Holding', hp); o.onTick?.(g, { t: enc.t, hp }, dt); if (hp <= 0) { if (o.fail) g.fail(o.fail); hp = 0; }
    } });
    return done(g, o, Math.max(hp, o.fail ? 0 : 0.4));
  },
  // Keep several things going by visiting them before they boil over. {spots:[{at,label}], dur, rate}
  juggle: (g, o) => {
    const sp = o.spots.map((s, i) => ({ ...s, v: 0.2 * i })), D = g.dur(o.dur || 25, 3);
    return run(g, 'juggle', o, { control: 'walk', state: { fixed: 0, missed: 0, spots: sp }, update(s, dt, g, i) {
      let near = null;
      for (const m of sp) { m.v += dt * (o.rate || 0.12) * (g.quick ? 6 : 1); if (m.v >= 1) { m.v = 0; s.missed++; g.sfx('prompt_miss'); o.onStep?.(g, sp.indexOf(m), false); } if (m.v > 0.4 && g.near(m.at, 2.2)) near = m; }
      g.ui.markers = sp.filter(m => m.v > 0.4).map(m => ({ target: m.at, label: m.label })); g.ui.prompt = near ? { action: 'use', label: near.label } : null;
      if (near && i.consume('use')) { near.v = 0; s.fixed++; g.sfx('prompt_hit'); o.onStep?.(g, sp.indexOf(near), true); }
      g.meter(o.label || 'Time left', 1 - s.t / D);
      if (s.t >= D) return { score: s.fixed + s.missed ? s.fixed / (s.fixed + s.missed) : 1 };
    }, bot(s, i, g, t) { const m = [...sp].sort((a, b) => b.v - a.v)[0]; if (m.v < 0.4) return; if (g.near(m.at, 1.8)) i.tap('use'); else g.botWalk(m.at, t); } });
  },
};
function tapper(s, i, g, t) { const k = Math.floor(s.t * 10); if (k !== t.k) { t.k = k; i.tap('attack'); } }

function course(g, kind, o) {
  const pts = (o.path || [[0, 0, 0], [0, 0, 200]]).map(p => [...g.where(p).pos]), L = pathLength(pts), speed = o.speed || (kind === 'fly' ? 22 : 14), W = o.width || 5;
  const body = o.vehicle ? (g.where(o.vehicle).prop || g.where(o.vehicle).actor) : g.player, was = body.mode;
  if (body.uid) { body.stop(); body.mode = 'fixed'; if (kind === 'ride') body.base = o.anim || 'ride_gallop'; if (kind === 'fly') body.base = o.anim || 'fly'; }
  const n = o.gates ?? 10, marks = Array.from({ length: n }, (_, i) => ({ u: (i + 1) / (n + 1), x: g.rand.range(-W * 0.7, W * 0.7), y: kind === 'fly' ? g.rand.range(-2, 2) : 0, bad: i % 3 === 2 && o.obstacles !== false }));
  const camWas = g.cam.opts;
  g.cam.drive((c, dt) => { const y = body.rot ? body.rot[1] : body.yaw, d = o.camDist || (kind === 'steer' ? 12 : 7); c.pos = local(body.pos, y, 0, d * 0.4, -d); c.look = local(body.pos, y, 0, 1.5, 8); c.fov = 62; });
  return run(g, kind, o, { touch: ['jump'], labels: { jump: o.label || 'Boost' }, state: { u: 0, x: 0, y: 0, got: 0, hits: 0, marks, pts, total: marks.filter(m => !m.bad).length },
    update(s, dt, g, i) {
      const v = speed * (i.down.jump || i.my > 0.5 ? 1.3 : 1) * (g.quick ? 6 : 1);
      s.u = Math.min(1, s.u + v * dt / L); s.x = clamp(s.x + i.mx * W * 1.6 * dt, -W, W); if (kind === 'fly') s.y = clamp(s.y + i.my * 5 * dt, -4, 4);
      const c = spline(pts, s.u), ahead = spline(pts, Math.min(1, s.u + 0.01)), yaw = s.u < 0.999 ? yawTo(c, ahead) : s.yaw; s.yaw = yaw;
      body.pos = local(c, yaw, s.x, s.y, 0); if (body.rot) { body.rot[1] = yaw; body.yaw = yaw; body.rot[2] = damp(body.rot[2], i.mx * 0.15, 5, dt); } else { body.yaw = yaw; body.speed = v; }
      for (const m of marks) if (!m.done && s.u >= m.u) { m.done = true; const hit = Math.abs(m.x - s.x) < 1.8 && Math.abs(m.y - s.y) < 2.5; if (m.bad && hit) { s.hits++; g.shake(0.5); g.sfx('crash'); o.onStep?.(g, marks.indexOf(m), false); } else if (!m.bad && hit) { s.got++; g.sfx('coin'); o.onStep?.(g, marks.indexOf(m), true); } }
      g.counter(o.count || 'Gates', s.got, s.total);
      if (s.u >= 1) return { score: clamp((s.total ? s.got / s.total : 1) - s.hits * 0.05, o.fail ? 0 : 0.4, 1), hits: s.hits };
    },
    bot(s, i) { const m = marks.find(m => !m.done); if (m) { const tx = m.bad ? m.x + (m.x > 0 ? -3 : 3) : m.x; i.mx = clamp((tx - s.x) * 2, -1, 1); if (kind === 'fly') i.my = clamp((m.y - s.y) * 2, -1, 1); } },
    end() { if (body.uid) { body.mode = was; body.speed = 0; body.base = 'idle'; } else { body.rot[2] = 0; body.sync(); } g.cam.follow({ ...camWas, blend: 0.5 }); } });
}
