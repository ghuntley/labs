// Every kind of thing the player does. Each beat has init, step and optionally choose, touch, end, skip.
import { T, FEEL } from './tuning.js';
import { clamp, damp, dampAngle, wrap, rng, hash } from './util.js';
import { test } from './campaign.js';
import { CHART } from './chart.js';

const TAU = Math.PI * 2;
const DOWN = new Set(['fall', 'pinned', 'lie']);
const scale = g => g.L.scale;
const reach = (g, s) => (s.r ?? T.reachM) * scale(g);
const spotOf = (g, n) => g.target(n) || g.L.spots[n] || { name: n, x: g.p.x, z: g.p.z, fy: g.p.y, y: 1.2 };
const walkSpeed = (g, I) => (g.form === 'giant' ? T.giantMps : I.run || g.L.alwaysRun || (g.route && g.routeFar) ? T.runMps : T.walkMps);
const shuffle = (arr, seed) => { const R = rng(seed), a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const arrive = (g, s) => { const q = g.L.stand(s.x, s.z); g.place(g.p, { x: q.x, z: q.z, a: s.a ?? g.p.a, pose: s.pose }); };

// ---------------------------------------------------------------- exploring
function explore(g, B, dt, I) {
  for (const t of B.targets) if (t.who) Object.assign(t, g.target(t.at) || {});
  if (B.hidden && g.dose <= 0 && B.t > 0.5 && !B.reminded && B.targets.some(t => t.f === 'hide' && !t.done && !t.shared)) { B.reminded = true; g.emit('hint', { text: 'dose' }); }
  const open = B.targets.filter(t => !t.done);
  if (B.seated) {
    B.near = null;
    for (const t of open) t.seen = visible(g, t);
    if (I.altP) dose(g, B);
    return;
  }
  g.steer(dt, I, walkSpeed(g, I));
  let best = null, bs = Infinity;
  for (const t of open) {
    t.seen = visible(g, t);
    const d = g.dist(t);
    if (t.seen && d < reach(g, t)) { const s = d + Math.abs(wrap(Math.atan2(t.x - g.p.x, t.z - g.p.z) - g.yaw)) * 0.8; if (s < bs) { bs = s; best = t; } }
  }
  if (g.goal) {
    const t = g.goal;
    if (g.dist(t) < reach(g, t) * 0.85 || !g.route) { g.route = null; g.goal = null; if (g.dist(t) < reach(g, t) * 1.3 && t.seen) { use(g, B, t); return; } }
  }
  B.near = best;
  if (I.altP) dose(g, B);
  if (I.actP) { if (best) use(g, B, best); else g.emit('deny', {}); }
}
function visible(g, t) {
  if (t.f === 'hide') return g.dose > 0 || !!t.shared;
  if (t.f === 'edge') {
    // glimpsed from the corner of the eye; once noticed it stays
    if (t.noticed || g.dose > 0) return true;
    const off = Math.abs(wrap(Math.atan2(t.x - g.p.x, t.z - g.p.z) - g.yaw)), d = g.dist(t);
    if ((off > T.edgeConeRad && off < 1.1 && d < 9) || d < T.edgeNearM || g.idle > T.hintAfterS) { t.noticed = true; g.emit('glimpse', { t }); }
    return !!t.noticed;
  }
  return true;
}
function dose(g, B) {
  if (!B.targets.some(t => t.f === 'hide' && !t.done)) { g.emit('deny', { why: 'No need for a dose now' }); return; }
  if (g.dose > 3) { g.emit('deny', { why: 'The dose is still working' }); return; }
  g.takeDose(g.doses <= 0); // hidden things are never locked away for good
}
function use(g, B, t) {
  if (t.done) return;
  t.done = true; B.near = null; g.stats.found++; g.idle = 0;
  if (!B.seated) g.faceTo(g.p, t);
  g.focus = t; g.add(50);
  g.emit('use', { t, clue: g.clueId(t) });
  const left = B.targets.filter(x => !x.done).length; B.prog = 1 - left / B.targets.length;
  const fin = () => { if (t.fact) g.learn(t.fact, B.b.keep); if (!left) g.complete(50); };
  if (t.beats?.length) g.interject(t.beats, fin); else fin();
}
function touchTarget(g, B, t) {
  if (!t || !B.targets.includes(t) || t.done) return;
  if (!t.seen) { g.emit('deny', { why: t.f === 'hide' ? 'Something here needs a mnestic' : '' }); return; }
  if (B.seated || g.dist(t) < reach(g, t)) use(g, B, t);
  else { g.goTo(t.x, t.z, t); g.routeFar = g.dist(t) > 14 * scale(g); }
}
const mkTarget = (g, at, o) => ({ ...spotOf(g, at), at, seen: true, done: false, ...o });
// When resuming past an exploration, stand where it ended.
function visited(g, b) {
  if (g.seated || b.seated) return;
  const s = spotOf(g, b.arg || b.items[b.items.length - 1].at), d = g.dist(s);
  if (d <= reach(g, s)) return;
  const k = Math.min(1.4 * scale(g), d) / d, q = g.L.stand(s.x + (g.p.x - s.x) * k, s.z + (g.p.z - s.z) * k);
  g.place(g.p, { x: q.x, z: q.z, a: Math.atan2(s.x - q.x, s.z - q.z) });
}
const exploreDef = { mode: 'walk', step: explore, touch: touchTarget, skip: visited, choose(g, B, i) { const t = B.targets[i]; if (t) touchTarget(g, B, t); return true; } };

// ---------------------------------------------------------------- cursor used by aiming beats, in a -1..1 frame
function cursor(g, B, dt, I, targets, radius) {
  const c = B.cur;
  // The view reports how wide a unit of x is on screen and how large a finger is, so that what looks hit is hit.
  const kx = B.kx || 1.6, reachR = Math.max(radius * g.window * (I.assist ? 1.3 : 1), B.minR || 0);
  if (I.aim) { c.x = clamp(I.aim.x, -1.2, 1.2); c.y = clamp(I.aim.y, -1.2, 1.2); }
  else {
    let sp = T.aimSpeed;
    const n = nearestT(c, targets, kx);
    if (n && FEEL.assist && n.d < radius * 1.6) sp *= 0.6;
    c.x = clamp(c.x + I.mx * sp * dt, -1, 1); c.y = clamp(c.y + I.mz * sp * 1.3 * dt, -1, 1);
    if (n && FEEL.assist && I.assist && n.d < radius * 2.2) { c.x = damp(c.x, n.t.x, 3, dt); c.y = damp(c.y, n.t.y, 3, dt); }
  }
  const n = nearestT(c, targets, kx);
  B.over = n && n.d < reachR ? n.t : null;
  return B.over;
}
function nearestT(c, list, kx) { let best = null; for (const t of list) { if (t.done) continue; const d = Math.hypot((t.x - c.x) * kx, t.y - c.y); if (!best || d < best.d) best = { t, d }; } return best; }

// ---------------------------------------------------------------- words for memory beats
const MEMORIES = {
  default: ['Shenfingley', 'The first mnestic', 'Ed Hix', 'The Unthinkables', 'Chief of Antimemetics'],
  empty: ['Work', 'More work', 'Paperwork', 'Nothing'],
  flood: ['Lost teaspoons', 'A crossword', 'Neglected plants', 'Meteor showers', 'A rare bird', 'Adam, laughing', 'Concertos', 'Coffee at dawn'],
};
const FACTS = ['Why Pluto is a dwarf planet', 'How bees pollinate', 'The genetic code', 'How GPS finds you', 'Jet engines', 'Ancient Egypt'];
const DULL = ['The lunch rota', 'A fire drill notice', 'Times tables', 'Library rules', 'Lost property list', 'Term dates'];
const HOLD_LABEL = { still: 'Composure', cpr: 'Compressions', grip: 'Grip', purge: 'The thought', overload: 'Sanity', spiral: 'Dosage', sync: 'Synchrony', resist: 'Resolve' };

export const BEATS = {
  use: { ...exploreDef, init(g, B) { B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true })]; B.seated = g.seated; B.targets[0].seen = true; } },
  find: {
    ...exploreDef,
    init(g, B) {
      B.targets = B.b.items.map(it => mkTarget(g, it.at, { label: it.label, fact: it.fact, beats: it.beats, f: it.f }));
      B.seated = !!B.b.seated || g.seated; B.hidden = B.targets.some(t => t.f === 'hide');
      for (const t of B.targets) { if (g.shared?.has(g.clueId(t))) t.shared = t.noticed = true; t.seen = t.f !== 'hide' && t.f !== 'edge' || g.dose > 0 || !!t.shared; }
      if (B.hidden && g.doses < 1) g.doses = 1;
    },
  },

  go: {
    mode: 'walk',
    init(g, B) {
      const s = B.dest = spotOf(g, B.b.arg); B.d0 = Math.max(1, g.dist(s));
      B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      if (g.follow && g.L.lead) B.lead = s;
      if (B.b.slow) { B.glare = { st: 'calm', t: 2.5 }; B.strain = 0; }
      if (B.b.blocked) { if (g.p.pose === 'sit') { g.p.pose = ''; g.p.fixed = false; g.seated = false; const q = g.L.stand(g.p.x, g.p.z); g.p.x = q.x; g.p.z = q.z; } for (const c of g.present) if (c.pose === 'sit') { c.pose = ''; c.fixed = false; } B.effort = 0; B.home = { x: s.who.x, z: s.who.z }; s.who.driven = true; }
    },
    step(g, B, dt, I) {
      let sp = walkSpeed(g, I);
      if (B.glare) {
        sp = T.slowMps; const G = B.glare; G.t -= dt;
        const shut = I.alt || I.act || (g.autoAct && G.st !== 'calm');
        g.eyes = damp(g.eyes, shut ? 1 : 0, 14, dt);
        if (G.t <= 0) {
          if (G.st === 'calm') { G.st = 'warn'; G.t = T.glareWarnS * g.window; g.emit('warn', { what: 'glare' }); }
          else if (G.st === 'warn') { G.st = 'on'; G.t = T.glareS; g.emit('glare'); }
          else { G.st = 'calm'; G.t = T.glareEveryS * g.R.range(0.7, 1.2); if (B.strain < 0.3) { g.stats.perfect++; g.add(40); } }
        }
        if (G.st === 'on' && !shut) B.strain += T.glareFillPerS * g.pressure * dt; else B.strain = Math.max(0, B.strain - 0.25 * dt);
        if (B.strain >= 1) return g.fail('The glare burns through you');
        if (shut) sp *= 0.7;
      }
      const moved = g.steer(dt, I, sp);
      if (B.b.blocked) {
        const c = B.dest.who, d = g.dist(c);
        if (moved) B.effort += dt;
        if (d < T.blockedKeepM) { const k = (T.blockedKeepM - d) / (d || 1); const q = { x: c.x, z: c.z, y: 0 }; g.L.move(q, (c.x - g.p.x) * k, (c.z - g.p.z) * k); c.speed = Math.hypot(q.x - c.x, q.z - c.z) / dt; Object.assign(c, q); }
        else c.speed = 0;
        c.a = Math.atan2(g.p.x - c.x, g.p.z - c.z);
        Object.assign(B.targets[0], { x: c.x, z: c.z });
        B.prog = clamp(B.effort / T.blockedS, 0, 1);
        if (g.goal && !g.route) g.goTo(c.x, c.z, g.goal);
        if (B.prog >= 1) g.complete(50);
        return;
      }
      const d = g.dist(B.dest); B.prog = clamp(1 - d / B.d0, 0, 1);
      if (d < (B.dest.r ?? T.arriveM) * scale(g)) {
        const pair = g.L.arrive?.[B.b.arg]; if (pair && g.cast[pair[0]]) g.walkTo(g.cast[pair[0]], g.L.spots[pair[1]], 3);
        if (B.dest.pose) { g.place(g.p, B.dest); g.seated = B.dest.pose === 'sit'; g.emit('cut'); }
        else if (B.dest.a !== undefined) g.p.turnTo = B.dest.a;
        if (B.dest.who) { g.partner = B.dest.who; g.p.turnTo = Math.atan2(B.dest.x - g.p.x, B.dest.z - g.p.z); }
        g.complete(50);
      }
    },
    touch(g, B, t) { if (t) { g.goTo(t.x, t.z, t); g.routeFar = g.dist(t) > 14 * scale(g); } },
    end(g, B) { if (B.b.blocked) { const c = B.dest.who; c.driven = false; c.speed = 0; } },
    skip(g, b) { if (!b.blocked) { const s = spotOf(g, b.arg), pair = g.L.arrive?.[b.arg]; if (pair && g.cast[pair[0]]) g.place(g.cast[pair[0]], g.L.spots[pair[1]]); if (s.who) { const q = g.L.stand(s.x + 1.2, s.z + 0.6); g.place(g.p, { ...q, a: Math.atan2(s.x - q.x, s.z - q.z) }); } else { arrive(g, s); if (s.pose === 'sit') g.seated = true; } } },
  },

  // ---------------------------------------------------------------- choices
  choice: {
    mode: 'menu',
    init(g, B) {
      const b = B.b; B.kind = 'choice';
      B.opts = b.items.map((it, i) => ({ i, label: it.label, it })).filter(o => !o.it.mute && test(o.it.if, g.flags));
      for (const o of B.opts) o.earned = !!o.it.if;
      B.mute = b.items.findIndex(it => it.mute);
      B.limit = b.secs && g.timerK ? b.secs * g.diff.timer * g.timerK * (g.perks.has('kind') ? T.perkKindK : 1) : 0; B.left = B.limit;
    },
    step(g, B, dt) {
      if (!B.limit) return;
      B.left -= dt; B.prog = clamp(B.left / B.limit, 0, 1);
      if (B.left <= 0) {
        if (B.mute >= 0) BEATS.choice.choose(g, B, B.mute, true);
        else { B.limit = 0; B.left = 0; g.emit('timeout'); } // no scripted silence: the moment waits
      }
    },
    choose(g, B, i, forced) {
      if (!forced && (B.t < T.choiceGraceS || !B.opts.some(o => o.i === i))) return false;
      const it = B.b.items[i]; g.pick(B.b, i); g.beat = null; g.add(forced ? 10 : 40);
      g.emit('beatEnd', { beat: B });
      g.run(it.beats, () => { g.emit('checkpoint', { i: g.index }); });
      return true;
    },
    auto(g, B) { BEATS.choice.choose(g, B, B.opts[0].i, true); },
  },
  deduce: {
    mode: 'menu',
    init(g, B) {
      B.kind = 'deduce'; B.tries = 0;
      B.opts = shuffle(B.b.items.map((it, i) => ({ i, label: it.label, it })), hash(B.b.g));
    },
    choose(g, B, i, forced) {
      const o = B.opts.find(o => o.i === i); if (!o || o.off || (!forced && B.t < T.choiceGraceS)) return false;
      if (o.it.bad && !B.b.any) { o.off = true; B.tries++; g.emit('wrong', { o }); g.interject(o.it.beats); return true; }
      if (!B.tries) g.stats.right++;
      g.add(B.tries ? 60 : 150, 'Deduced'); g.emit('right', { o });
      g.beat = null; g.emit('beatEnd', { beat: B }); g.run(o.it.beats);
      return true;
    },
    auto(g, B) { BEATS.deduce.choose(g, B, B.opts.find(o => !o.it.bad).i, true); },
  },
  note: {
    mode: 'menu',
    init(g, B) {
      B.kind = 'note';
      let open = g.facts.filter(f => !f.kept && !f.lost);
      if (!open.length) open = (g.L.notes || ['Something happened here. Find out what.']).map(text => ({ text, life: Infinity, kept: false, lost: false, fresh: true }));
      B.opts = open.slice(-4).map((f, i) => ({ i, label: f.text, f }));
    },
    choose(g, B, i, forced) {
      const o = B.opts[i]; if (!o || (!forced && B.t < T.choiceGraceS)) return false;
      if (o.f.fresh) g.facts.push(o.f);
      g.notes++; g.write(o.f); B.after = 0.6; g.complete(0); return true;
    },
    auto(g, B) { BEATS.note.choose(g, B, 0, true); },
  },
  feed: {
    mode: 'menu',
    init(g, B) { B.kind = 'feed'; B.n = B.b.n || 4; B.got = 0; B.round = 0; B.pool = shuffle(FACTS, 7); B.dull = shuffle(DULL, 3); BEATS.feed.deal(g, B); },
    deal(g, B) {
      const r = B.round++, good = B.pool[r % FACTS.length];
      B.opts = shuffle([{ label: good, good: true }, { label: B.dull[r % DULL.length] }, { label: B.dull[(r + 3) % DULL.length] }], 11 + r).map((o, i) => ({ ...o, i }));
      B.t = 0; g.emit('deal');
    },
    choose(g, B, i, forced) {
      const o = B.opts[i]; if (!o || o.off || (!forced && B.t < T.choiceGraceS)) return false;
      if (!o.good) { o.off = true; g.emit('wrong', { o, why: 'It turns away. Too dull.' }); return true; }
      B.got++; B.prog = B.got / B.n; g.add(50); g.emit('fed', { o, n: B.got });
      if (B.got >= B.n) { B.after = 0.8; g.complete(50); } else BEATS.feed.deal(g, B);
      return true;
    },
    auto(g, B) { g.complete(0); },
  },
  code: {
    mode: 'code',
    init(g, B) { B.code = String(B.b.arg); B.typed = ''; B.tries = 0; B.hint = B.b.hint ? String(B.b.hint).replace(/_/g, ' ') : 'The number you found before'; },
    step(g, B) { if (B.t > T.hintAfterS * 0.6 && !B.helped) { B.helped = true; g.emit('hint', { text: `Try ${B.code}` }); } },
    choose(g, B, d) {
      if (d === -1) { B.typed = B.typed.slice(0, -1); g.emit('key', { d }); return true; }
      if (!(d >= 0 && d <= 9) || B.typed.length >= B.code.length) return false;
      B.typed += d; g.emit('key', { d });
      if (B.typed.length === B.code.length) {
        if (B.typed === B.code) { g.emit('right', {}); B.prog = 1; B.after = 0.5; g.complete(B.tries ? 60 : 120); }
        else { B.tries++; B.typed = ''; g.emit('wrong', {}); if (B.tries >= 2) { B.helped = true; g.emit('hint', { text: `Try ${B.code}` }); } }
      }
      return true;
    },
  },

  // ---------------------------------------------------------------- single actions
  dose: {
    mode: 'act',
    init(g, B) { B.verb = B.b.kind === 'kaketo' ? 'Drink' : 'Take dose'; B.hold = T.doseHoldS; },
    step(g, B, dt, I) { holdOnce(g, B, dt, I, () => { g.takeDose(true); B.after = 0.8; g.complete(50); }); },
    skip(g) { g.dose = T.doseS; },
  },
  forget: {
    mode: 'act',
    init(g, B) { B.verb = 'Forget'; B.hold = T.doseHoldS; },
    step(g, B, dt, I) { holdOnce(g, B, dt, I, () => { g.wipe(); g.p.pose = ''; g.p.hold = null; g.emit('amnestic'); B.after = 1; g.complete(50); }); },
    skip(g) { g.wipe(); g.p.pose = ''; g.p.hold = null; },
  },
  eyes: {
    mode: 'act',
    init(g, B) { B.verb = 'Close eyes'; B.hold = T.eyesHoldS; },
    step(g, B, dt, I) { holdOnce(g, B, dt, I, () => { B.after = 0.6; g.shown.add('eyes'); g.complete(50); }); g.eyes = B.prog * 0.85; },
    end(g, B, failed) { if (!failed) g.shown.add('eyes'); },
  },
  act: {
    mode: 'act',
    init(g, B) {
      const k = B.kind = B.b.kind || 'act';
      B.verb = { shoot: 'Fire', throw: 'Throw', flail: 'Swing', takedown: 'Take down', parry: 'Catch', ray: 'Fire', shock: 'Discharge', bite: 'Bite', call: 'Call' }[k] || 'Act';
      B.tgt = spotOf(g, B.b.target); B.win = T.qteWindowS * g.window; B.left = B.win; B.hit = -1; B.ready = 0.5;
      if (k === 'shoot' || k === 'ray') g.p.hold = k === 'ray' ? 'raygun' : 'pistol';
      if (k === 'throw') g.p.hold = B.tgt.who ? 'phone' : 'radio';
      if (k === 'flail') g.p.hold = 'drives';
      const c = B.tgt.who;
      if (c && ['takedown', 'parry', 'shock', 'flail'].includes(k)) {
        // close the distance so the blow connects
        const d = g.dist(c), want = k === 'flail' ? 1.8 : 1.1;
        if (d > want + 0.3) { const q = g.L.stand(c.x + (g.p.x - c.x) / d * want, c.z + (g.p.z - c.z) / d * want); g.place(g.p, q); g.emit('cut'); }
      }
      if (c) { c.route = null; if (DOWN.has(c.pose)) c.pose = ''; c.a = Math.atan2(g.p.x - c.x, g.p.z - c.z); }
      if (!g.seated) g.faceTo(g.p, B.tgt);
      if (k === 'shoot' || k === 'ray') g.p.pose = g.seated ? g.p.pose : 'aim';
      g.emit('qte', { kind: k });
    },
    step(g, B, dt, I) {
      if (B.hit >= 0) { B.hit += dt; if (B.hit > T.actAfterS) { B.after = 0.1; g.complete(B.pts); } return; }
      if (B.ready > 0) { B.ready -= dt; if (I.actP && FEEL.buffer && B.ready < T.qteBufferS) B.queued = true; return; }
      B.left -= dt; B.prog = clamp(B.left / B.win, 0, 1);
      if (I.actP || B.queued || (g.autoAct && B.left < B.win * 0.6)) {
        const fast = B.win - B.left < T.qtePerfectS * g.window;
        B.hit = 0; B.pts = fast ? 150 : 80; if (fast) g.stats.perfect++;
        g.emit('act', { kind: B.kind, tgt: B.tgt, perfect: fast });
        if (B.kind !== 'call') { g.hitStop(T.killStopS); if (fast) g.slowMo(); }
        if (B.kind === 'throw' || B.kind === 'flail') g.p.hold = null;
        return;
      }
      if (B.left <= 0) {
        // a miss costs points and the moment comes round again
        g.fails++; g.stats.fails++; g.emit('miss', { kind: B.kind, tgt: B.tgt });
        B.win = T.qteWindowS * g.window; B.left = B.win; B.ready = T.qteRetryS;
      }
    },
    end(g, B, failed) { if (!failed && !g.seated) g.p.pose = ''; if (B.kind === 'shoot') g.p.hold = null; },
  },
  hold: {
    mode: 'hold',
    init(g, B) {
      B.kind = B.b.kind || 'still'; B.label = HOLD_LABEL[B.kind] || 'Focus'; B.need = B.b.secs || 5;
      B.x = 0; B.v = 0; B.band = T.holdBand * g.window; B.out = 0; B.got = 0; B.ph = g.R() * 10; B.push = 0;
      if (B.kind === 'cpr') {
        const c = g.present.find(c => c.id === 'morgan') || g.nearestPerson();
        if (c) { c.pose = 'lie'; c.fixed = true; const q = g.L.stand(c.x + 0.7, c.z); g.place(g.p, { ...q, a: Math.atan2(c.x - q.x, c.z - q.z), pose: 'kneel' }); g.emit('cut'); }
      }
    },
    step(g, B, dt, I) {
      B.ph += dt;
      const drift = (Math.sin(B.ph * 0.9) * 0.7 + Math.sin(B.ph * 2.3 + 1) * 0.5 + 0.25) * T.holdDriftPerS * g.pressure;
      let push = I.mx || 0;
      if (!push && I.act) push = B.x > 0 ? -1 : 1; // one-button play pulls back to centre
      if (!push && g.autoAct) push = clamp(-B.x * 4, -1, 1);
      if (I.aim && I.aim.drag) push = clamp((I.aim.x - B.x) * 5, -1, 1);
      B.push = push;
      B.v = damp(B.v, drift + push * T.holdPushPerS * (I.act && !I.mx ? Math.min(1, Math.abs(B.x) * 5) : 1), 8, dt);
      B.x = clamp(B.x + B.v * dt, -1, 1);
      B.in = Math.abs(B.x) < B.band;
      if (B.in) { B.got += dt; B.out = 0; } else { B.out += dt; if (B.out > T.holdGraceS) B.got = Math.max(0, B.got - T.holdDrainPerS * dt); }
      B.prog = clamp(B.got / B.need, 0, 1);
      if (B.prog >= 1) { B.after = 0.5; g.complete(B.t < B.need * 1.5 ? 150 : 80); }
    },
    end(g, B, failed) {
      if (B.kind === 'cpr' && !failed) g.p.pose = '';
      if (B.kind === 'sync' && !failed) BEATS.hold.skip(g, B.b);
    },
    skip(g, b) { if (b.kind === 'sync') { g.form = 'foot'; if (g.L.spots.wake) g.place(g.p, g.L.spots.wake); g.emit('form'); } if (b.kind === 'cpr') { const c = g.cast.morgan; if (c) { c.pose = 'lie'; c.fixed = true; } } },
  },

  // ---------------------------------------------------------------- chases
  flee: {
    mode: 'run',
    init(g, B) {
      const s = B.dest = spotOf(g, B.b.arg); B.d0 = Math.max(1, g.dist(s)); B.by = B.b.by;
      B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      B.slow = !!B.b.slow; B.speed = B.slow ? T.walkMps * 1.1 : T.runMps;
      // the pursuer starts behind the player, away from the exit
      let dx = g.p.x - s.x, dz = g.p.z - s.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const back = Math.min(T.chaserStartM, B.d0 * 0.5 + 2);
      let q = g.L.stand(g.p.x + dx * back, g.p.z + dz * back);
      if (g.L.spots.chaser) q = g.L.spots.chaser;
      else if (g.dist(q) < 3) { // cornered: step the player forward
        const f = g.L.stand(g.p.x - dx * 4, g.p.z - dz * 4); q = { x: g.p.x, z: g.p.z }; g.place(g.p, f);
      }
      B.chaser = { x: q.x, z: q.z, y: g.L.ground(q.x, q.z), a: 0, speed: 0, trail: [] };
      if (B.by !== 'crowd' && B.by !== 'giant') {
        const c = g.cast[B.by] && !g.cast[B.by].gone ? g.cast[B.by] : g.person(B.by, q);
        if (g.dist(c) > 2.5 && g.dist(c) < 14 && !g.L.spots.chaser) { q = { x: c.x, z: c.z }; }
        g.place(c, q); c.driven = true; B.who = c; Object.assign(B.chaser, { x: c.x, z: c.z, y: c.y });
      }
      B.grace = (g.perks.has('company') ? 2.2 : 1.2) * (g.fate || 1) ** 2; B.trail = [{ x: g.p.x, z: g.p.z }]; B.re = 0;
      g.p.a = Math.atan2(s.x - g.p.x, s.z - g.p.z); g.shown.delete('eyes');
      g.emit('cut');
    },
    step(g, B, dt, I) {
      g.steer(dt, I, B.speed, { ghost: true });
      const C = B.chaser, d = Math.hypot(C.x - g.p.x, C.z - g.p.z);
      const last = B.trail[B.trail.length - 1]; if (Math.hypot(last.x - g.p.x, last.z - g.p.z) > 0.6) B.trail.push({ x: g.p.x, z: g.p.z });
      B.grace -= dt;
      if (B.grace <= 0) {
        let sp = B.speed * (T.chaserMps / T.runMps) * (0.75 + 0.25 * g.pressure) * (1 + clamp((d - 6) * T.chaserRubber * 0.3, -0.1, 0.5));
        if (B.slow) sp = B.speed * 1.25;
        let w = g.p;
        if (!g.L.clear(C.x, C.z, g.p.x, g.p.z)) { while (B.trail.length > 1 && Math.hypot(B.trail[0].x - C.x, B.trail[0].z - C.z) < 0.5) B.trail.shift(); w = B.trail[0]; }
        else if (B.trail.length > 1) B.trail.splice(0, B.trail.length - 1);
        const dx = w.x - C.x, dz = w.z - C.z, l = Math.hypot(dx, dz) || 1, st = Math.min(l, sp * dt);
        C.x += dx / l * st; C.z += dz / l * st; C.y = g.L.ground(C.x, C.z); C.a = dampAngle(C.a, Math.atan2(dx, dz), 10, dt); C.speed = sp;
      } else { C.speed = 0; C.a = Math.atan2(g.p.x - C.x, g.p.z - C.z); }
      if (B.who) Object.assign(B.who, { x: C.x, y: C.y, z: C.z, a: C.a, speed: C.speed });
      B.danger = clamp(1 - (d - 1) / 8, 0, 1);
      const left = g.dist(B.dest); B.prog = clamp(1 - left / B.d0, 0, 1);
      if (left < (B.dest.r ?? T.arriveM) * 1.2) { g.complete(120); return; }
      if (d < T.chaserCatchM) { if (B.slow) { B.caught = true; g.complete(60); } else g.fail(B.by === 'giant' ? 'It saw you' : 'Caught'); }
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
    end(g, B, failed) { if (B.who) { B.who.driven = false; B.who.speed = 0; if (!failed && !B.slow) B.who.gone = true; } },
    skip(g, b) { arrive(g, spotOf(g, b.arg)); g.shown.delete('eyes'); if (g.cast[b.by] && !b.slow) g.cast[b.by].gone = true; },
  },
  sneak: {
    mode: 'run',
    init(g, B) {
      B.dest = spotOf(g, B.b.arg); B.d0 = Math.max(1, g.dist(B.dest)); B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      B.st = 'calm'; B.st_t = T.sneakCalmS * 0.6; B.seen = 0; B.moving = 0; g.p.pose = 'crouch';
    },
    step(g, B, dt, I) {
      B.st_t -= dt;
      if (B.st_t <= 0) {
        if (B.st === 'calm') { B.st = 'warn'; B.st_t = T.sneakWarnS * g.window; g.emit('warn', { what: 'watch' }); }
        else if (B.st === 'warn') { B.st = 'watch'; B.st_t = T.sneakWatchS; g.emit('watch'); }
        else { B.st = 'calm'; B.st_t = T.sneakCalmS * g.R.range(0.8, 1.2); if (B.seen < 0.2) { g.stats.perfect++; g.add(40); } }
      }
      const freeze = (g.autoAct && B.st !== 'calm') || (g.goal && B.st !== 'calm');
      const keep = g.route, goal = g.goal;
      if (freeze) { g.route = null; g.steer(dt, { ...I, mx: 0, mz: 0 }, T.sneakMps, { keepPose: true }); g.route = keep; g.goal = goal; }
      else g.steer(dt, I, T.sneakMps, { keepPose: true });
      if (B.st === 'watch' && g.p.speed > 0.4) { B.moving += dt; if (B.moving > T.sneakGraceS) B.seen += T.sneakFillPerS * g.pressure * dt; }
      else { B.moving = 0; B.seen = Math.max(0, B.seen - T.sneakDrainPerS * dt * (B.st === 'watch' ? 0.2 : 1)); }
      B.danger = B.seen;
      if (B.seen >= 1) return g.fail('You were seen');
      const left = g.dist(B.dest); B.prog = clamp(1 - left / B.d0, 0, 1);
      if (left < (B.dest.r ?? T.arriveM) * 1.3) g.complete(150);
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
    end(g) { g.p.pose = ''; },
    skip(g, b) { arrive(g, spotOf(g, b.arg)); },
  },
  swim: {
    mode: 'run',
    init(g, B) {
      B.dest = spotOf(g, B.b.arg); B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      if (g.L.spots.water) g.place(g.p, g.L.spots.water);
      g.form = 'swim'; g.p.pose = ''; g.p.hold = null; g.seated = false; B.d0 = g.dist(B.dest); B.boost = 0; B.cd = 0; g.emit('form'); g.emit('cut');
    },
    step(g, B, dt, I) {
      B.cd -= dt; B.boost = Math.max(0, B.boost - dt * 1.5);
      if (I.actP && B.cd <= 0) { B.boost = 1; B.cd = 0.6; g.emit('stroke'); }
      g.steer(dt, I, T.swimMps * (1 + B.boost * 0.6));
      const left = g.dist(B.dest); B.prog = clamp(1 - left / B.d0, 0, 1);
      if (left < (B.dest.r ?? 3)) g.complete(100);
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
  },
  follow: {
    mode: 'walk',
    init(g, B) {
      B.way = g.L.paths.follow || [[g.p.x, g.p.z - 10]]; B.i = 0;
      B.light = { x: g.p.x + Math.sin(g.p.a) * 2, y: g.p.y + 1.6, z: g.p.z + Math.cos(g.p.a) * 2 };
      B.targets = [{ at: 'light', label: 'The light', x: B.light.x, z: B.light.z, fy: g.p.y, y: 1.6, seen: true, go: true, main: true }];
      B.total = B.way.length; B.pace = g.perks.has('trust') ? T.perkTrustK : g.perks.has('wary') ? T.perkWaryK : 1;
    },
    step(g, B, dt, I) {
      g.steer(dt, I, walkSpeed(g, I));
      const [wx, wz] = B.way[B.i], L = B.light, d = Math.hypot(L.x - g.p.x, L.z - g.p.z);
      const dx = wx - L.x, dz = wz - L.z, l = Math.hypot(dx, dz);
      if (d < 6 || l > 0 && Math.hypot(wx - g.p.x, wz - g.p.z) < l) {
        const st = Math.min(l, (d < 2.5 ? 4.5 : 3) * B.pace * dt); if (l > 1e-3) { L.x += dx / l * st; L.z += dz / l * st; }
      }
      L.y = damp(L.y, g.L.ground(L.x, L.z) + 1.6, 5, dt);
      Object.assign(B.targets[0], { x: wx, z: wz, fy: g.L.ground(wx, wz) });
      if (g.goal && !g.route) g.goTo(wx, wz, g.goal);
      const near = Math.hypot(wx - g.p.x, wz - g.p.z);
      if (near < 2.6) { B.i++; g.emit('waypoint', { i: B.i }); if (g.goal && B.i < B.total) g.goTo(B.way[B.i][0], B.way[B.i][1], g.goal); }
      B.prog = B.i / B.total;
      if (B.i >= B.total) g.complete(100);
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
    skip(g) { const w = g.L.paths.follow?.at(-1); if (w) arrive(g, { x: w[0], z: w[1] }); },
  },
  loop: {
    mode: 'walk',
    init(g, B) {
      B.laps = 0; B.end = spotOf(g, 'loopEnd'); B.side = spotOf(g, 'side'); B.from = spotOf(g, 'loopStart');
      B.targets = [mkTarget(g, 'loopEnd', { label: 'Keep walking', main: true, go: true })];
    },
    step(g, B, dt, I) {
      g.steer(dt, I, walkSpeed(g, I));
      if (g.dist(B.end) < (B.end.r ?? 4)) {
        B.laps++; g.place(g.p, B.from); g.halt(); g.emit('loop', { n: B.laps }); g.emit('cut');
        if (B.laps >= (g.perks.has('trust') ? 1 : 2) && B.targets.length === 1) { B.targets.push(mkTarget(g, 'side', { label: 'A gap in the trees', main: true, go: true })); g.shown.add('side'); }
        if (B.laps >= 3) B.targets[0].done = true;
      }
      B.prog = Math.min(0.9, B.laps / 3);
      if (B.laps >= 1 && g.dist(B.side) < (B.side.r ?? 3)) { if (B.laps === 1) { g.stats.perfect++; g.add(100, 'Saw through it'); } g.complete(100); }
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
    skip(g) { g.shown.add('side'); arrive(g, spotOf(g, 'side')); },
  },

  // ---------------------------------------------------------------- aiming
  recall: {
    mode: 'aim',
    init(g, B) {
      B.kind = B.b.kind || 'default'; B.n = B.b.n || 4; B.got = 0; B.cur = { x: 0, y: 0 }; B.verb = 'Recall';
      const words = MEMORIES[B.kind] || MEMORIES.default;
      B.motes = Array.from({ length: B.n }, (_, i) => ({ i, label: words[i % words.length], x: 0, y: 0, ph: i * 2.4 + g.R(), r: 0.45 + (i % 3) * 0.17, done: false, born: i * 0.5 }));
      BEATS.recall.drift(B, 0);
    },
    drift(B, dt) {
      const k = (B.kind === 'flood' ? 1.8 : 1) * T.recallDriftPerS * 2;
      for (const m of B.motes) { m.ph += dt * k; m.x = Math.cos(m.ph) * m.r; m.y = Math.sin(m.ph * 1.3 + m.i) * m.r * 0.8; }
    },
    step(g, B, dt, I) {
      BEATS.recall.drift(B, dt * g.pressure);
      const live = B.motes.filter(m => B.t >= m.born);
      cursor(g, B, dt, I, live, T.catchRadius * (g.perks.has('anchor') ? T.perkAnchorK : 1));
      if (I.actP || (g.autoAct && B.t > 1 + B.got)) {
        const m = B.over || (g.autoAct ? live.find(m => !m.done) : null);
        if (!m) { g.emit('deny', {}); return; }
        m.done = true; B.got++; B.prog = B.got / B.n; g.add(30);
        g.emit('mote', { m, n: B.got, empty: B.kind === 'empty' });
        if (B.got >= B.n) { B.after = 0.8; g.complete(60); }
      }
    },
  },
  shoot: {
    mode: 'aim',
    init(g, B) {
      B.n = B.b.n || 5; B.got = 0; B.cur = { x: 0, y: 0 }; B.cd = 0; B.verb = 'Fire'; B.tgt = spotOf(g, B.b.target);
      g.p.hold = 'pistol'; if (!g.seated) { g.p.pose = 'aim'; g.faceTo(g.p, B.tgt); }
      B.motes = Array.from({ length: B.n }, (_, i) => ({ i, x: 0, y: 0, ph: i / B.n * TAU, done: false, born: 0 }));
      BEATS.shoot.drift(B, 0);
    },
    drift(B, dt) { for (const m of B.motes) { m.ph += dt * 0.5; m.x = Math.cos(m.ph) * 0.6; m.y = Math.sin(m.ph * 2 + m.i) * 0.5; } },
    step(g, B, dt, I) {
      BEATS.shoot.drift(B, dt * g.pressure); B.cd -= dt;
      cursor(g, B, dt, I, B.motes, T.aimRadius);
      if (I.actP) B.q = T.qteBufferS; else B.q = (B.q || 0) - dt;
      if ((B.q > 0 || (g.autoAct && B.t > 1 + B.got)) && B.cd <= 0) {
        B.q = 0; B.cd = T.shootCooldownS;
        const m = B.over || (g.autoAct ? B.motes.find(m => !m.done) : null);
        g.emit('shot', { hit: !!m, m, x: B.cur.x, y: B.cur.y });
        if (m) { m.done = true; B.got++; B.prog = B.got / B.n; g.add(30); g.hitStop(); if (B.got >= B.n) { B.after = 0.6; g.complete(80); } }
      }
    },
    end(g) { if (!g.seated) g.p.pose = ''; },
  },
  link: {
    mode: 'aim',
    init(g, B) {
      B.n = B.b.n || 5; B.got = 0; B.cur = { x: 0, y: 0 }; B.verb = 'Connect'; B.links = []; B.tgt = g.L.spots.proj;
      const names = ['Crazes', 'Broken logic', 'Spiders', 'Extra limbs', 'Lost time'];
      B.motes = Array.from({ length: B.n }, (_, i) => { const a = Math.PI / 2 + i / B.n * TAU; return { i, label: names[i % 5], x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.8, done: false, born: 0 }; });
      B.order = B.motes.map((_, i) => (i * 2) % B.n); B.want = B.motes[0];
      if (B.tgt && !g.seated) g.faceTo(g.p, B.tgt);
    },
    step(g, B, dt, I) {
      cursor(g, B, dt, I, [B.want], T.catchRadius);
      if (I.actP || (g.autoAct && B.t > 1 + B.got)) {
        if (!B.over && !g.autoAct) { g.emit('deny', {}); return; }
        const prev = B.order[B.got - 1]; B.want.done = true;
        if (prev !== undefined) B.links.push([prev, B.want.i]);
        B.got++; B.prog = B.got / B.n; g.add(30); g.emit('link', { m: B.want, n: B.got });
        if (B.got >= B.n) { B.links.push([B.want.i, B.order[0]]); g.links = B.links; B.after = 1; g.complete(80); }
        else B.want = B.motes[B.order[B.got]];
      }
    },
  },
  sketch: {
    mode: 'aim',
    init(g, B) {
      B.verb = 'Sketch'; B.cur = { x: 0, y: 0 }; B.strain = 0; B.got = 0;
      B.motes = B.b.items.map((it, i) => ({ i, label: it.label, it, at: spotOf(g, it.at), x: (i - (B.b.items.length - 1) / 2) * 0.6, y: [0.3, -0.45, 0.1][i % 3], k: 0, done: false, born: 0 }));
    },
    step(g, B, dt, I) {
      const m = cursor(g, B, dt, I, B.motes, T.catchRadius * 1.3);
      const on = (I.act && m) || (g.autoAct && B.strain < 0.7);
      const tgt = m || (g.autoAct ? B.motes.find(x => !x.done) : null);
      B.drawing = on && !B.lock ? tgt : null;
      if (B.drawing) {
        tgt.k += dt / T.sketchS; B.strain += T.strainPerS * g.pressure * dt;
        if (tgt.k >= 1) {
          tgt.done = true; B.got++; B.prog = B.got / B.motes.length; B.strain = 0; B.drawing = null; g.stats.found++; g.add(60);
          g.emit('sketched', { m: tgt }); g.focus = tgt.at;
          g.interject(tgt.it.beats, () => { g.learn(tgt.it.fact); if (B.got >= B.motes.length) g.complete(60); });
          return;
        }
        if (B.strain >= 1) { B.lock = true; tgt.k *= 0.6; g.emit('strain'); }
      } else B.strain = Math.max(0, B.strain - T.strainCoolPerS * dt);
      if (B.lock && B.strain < 0.3) B.lock = false;
    },
  },

  // ---------------------------------------------------------------- fighting
  fight: {
    mode: 'fight',
    init(g, B) {
      B.kind = B.b.kind || 'brawl'; B.n = B.b.n || 3; B.hp = T.hpMax; B.got = 0; B.cd = 0; B.dodge = 0; B.mercy = 0; B.combo = 0; B.foes = [];
      if (B.kind === 'axe') {
        g.p.hold = 'axe';
        const way = g.L.paths.foes || [];
        for (let i = 0; i < B.n; i++) { const [x, z] = way[i] || [g.p.x, g.p.z - 4 - i * 4]; B.foes.push({ i, x, z, y: g.L.ground(x, z), a: 0, hp: 3, max: 3, st: 'idle', t: 1, kind: 'growth' }); }
      } else {
        const c = g.cast[B.b.foes] || g.person(B.b.foes, g.L.stand(g.p.x + 2, g.p.z));
        c.route = null; c.pose = ''; c.driven = true; c.fixed = false;
        B.foes.push({ i: 0, who: c, x: c.x, z: c.z, y: c.y, a: c.a, hp: B.n * 3, max: B.n * 3, st: 'idle', t: 1.2, kind: 'person' });
      }
      B.foe = B.foes[0]; B.total = B.foes.reduce((s, f) => s + f.max, 0); B.first = true;
      for (const f of B.foes) f.a = Math.atan2(g.p.x - f.x, g.p.z - f.z);
    },
    step(g, B, dt, I) {
      const f = B.foe, p = g.p;
      B.cd -= dt; B.mercy -= dt;
      if (B.over) { B.over -= dt; if (B.over <= 0) g.complete(100 + B.hp); return; }
      let d = g.dist(f);
      if (I.actP) g.buf = FEEL.buffer ? T.strikeBufferS : dt;
      if (I.altP && B.dodge <= 0) {
        B.dodge = T.dodgeS; const a = Math.atan2(p.x - f.x, p.z - f.z) + (I.mx ? -I.mx * 1.2 : 0.9);
        B.dx = Math.sin(a); B.dz = Math.cos(a); g.emit('dodge');
        if (f.st === 'wind' && f.t < 0.35) { g.stats.perfect++; g.add(40, 'Perfect dodge'); B.counter = 1.5; g.emit('perfect'); }
      }
      B.counter = Math.max(0, (B.counter || 0) - dt);
      if (B.dodge > 0) { B.dodge -= dt; g.L.move(p, B.dx * T.dodgeMps * dt, B.dz * T.dodgeMps * dt); p.speed = 0; p.vx = p.vz = 0; }
      else if (B.cd <= 0.1) g.steer(dt, I, T.walkMps * 1.3);
      else p.speed = 0;
      d = g.dist(f);
      if (d < 4) p.a = dampAngle(p.a, Math.atan2(f.x - p.x, f.z - p.z), 14, dt);
      if (d < 0.8 && d > 0) g.L.move(p, (p.x - f.x) / d * (0.8 - d), (p.z - f.z) / d * (0.8 - d));
      if (g.buf > 0 && B.cd <= 0 && B.dodge <= 0) {
        g.buf = 0; B.cd = T.strikeS; B.combo = (B.combo + 1) % 3; B.pending = T.strikeHitS;
        if (d < T.strikeReachM * 1.8) { g.faceTo(p, f); if (d > 1.1) { const k = Math.min(d - 1.1, 1.5); g.L.move(p, (f.x - p.x) / d * k, (f.z - p.z) / d * k); } }
        g.emit('swing', { n: B.combo, kind: B.kind });
      }
      if (B.pending > 0) {
        B.pending -= dt;
        if (B.pending <= 0 && g.dist(f) < T.strikeReachM) {
          const dmg = B.counter > 0 ? 2 : 1; f.hp = Math.max(0, f.hp - dmg); g.add(8 * dmg);
          g.emit('hit', { f, kind: B.kind, heavy: dmg > 1 }); g.hitStop();
          if (f.who && f.st !== 'wind') { g.L.move(f, (f.x - p.x) / (d || 1) * 0.25, (f.z - p.z) / (d || 1) * 0.25); }
          if (f.st === 'wind' && (dmg > 1 || f.kind === 'growth' && B.combo === 0)) { f.st = 'idle'; f.t = T.foeRestS; }
          B.prog = 1 - B.foes.reduce((s, x) => s + x.hp, 0) / B.total;
          if (!f.hp) {
            f.st = 'dead'; B.got++; g.emit('kill', { f }); g.hitStop(T.killStopS); g.add(60);
            const nx = B.foes.find(x => x.hp > 0);
            if (nx) { B.foe = nx; nx.t = 1; } else { B.over = 1; g.slowMo(); if (f.who) { f.who.pose = 'fall'; } }
            return;
          }
        }
      }
      // the foe
      f.t -= dt; d = g.dist(f);
      if (f.who) {
        f.a = dampAngle(f.a, Math.atan2(p.x - f.x, p.z - f.z), 8, dt); f.speed = 0;
        if (f.st === 'idle' && d > 1.4) { const st = 2.6 * dt; g.L.move(f, (p.x - f.x) / d * st, (p.z - f.z) / d * st); f.speed = 2.6; }
      }
      if (f.st === 'idle' && f.t <= 0 && d < (f.who ? 2 : 2.8)) { f.st = 'wind'; f.wind = f.t = T.foeWindS * g.window; g.emit('wind', { f }); }
      else if (f.st === 'wind' && f.t <= 0) {
        f.st = 'idle'; f.t = T.foeRestS * g.R.range(0.8, 1.5) / Math.max(0.6, g.pressure);
        const hit = d < T.strikeReachM + 0.3 && B.dodge <= 0 && B.mercy <= 0;
        g.emit('foeSwing', { f, hit });
        if (hit) {
          const dmg = T.foeHit * g.pressure * (B.first ? 0.5 : 1); B.first = false;
          B.hp = Math.max(0, B.hp - dmg); B.mercy = FEEL.mercy ? T.mercyS : 0; g.emit('hurt', { n: dmg });
          if (B.hp <= 0) return g.fail('Overwhelmed');
        }
      }
      if (f.who) Object.assign(f.who, { x: f.x, y: f.y, z: f.z, a: f.a, speed: f.speed });
    },
    touch(g, B) { g.buf = T.strikeBufferS; },
    end(g, B, failed) { for (const f of B.foes) if (f.who) { f.who.driven = false; f.who.speed = 0; if (!failed) { f.who.pose = 'fall'; f.who.fixed = true; } } if (!failed) g.corpses = B.foes; },
    skip(g, b) { const c = g.cast[b.foes]; if (c) { visited(g, { arg: b.foes }); c.pose = 'fall'; c.fixed = true; } else { const w = g.L.paths.foes?.at(-1); if (w) arrive(g, { x: w[0], z: w[1] }); } },
  },

  // ---------------------------------------------------------------- rides
  ride: {
    mode: 'drive',
    init(g, B) { B.s = 0; B.len = g.L.rideLen || T.rideLenM; B.tilt = 0; B.v = 0; B.x = 0; B.ph = g.R() * 5; g.form = 'ride'; g.emit('form'); BEATS.ride.place(g, B); g.emit('cut'); },
    place(g, B) { along(g, B.s, B.x); },
    step(g, B, dt, I) {
      if (B.fell !== undefined) { B.fell += dt; if (B.fell > 1.1) g.complete(80); return; }
      B.s += T.rideMps * dt; B.ph += dt; B.prog = clamp(B.s / B.len, 0, 1);
      // balance slips away as the memory of cycling goes
      const loss = 0.5 + B.prog * B.prog * 3.5;
      const steer = I.mx || (g.autoAct && B.prog < 0.85 ? clamp(-B.tilt * 4, -1, 1) : 0);
      B.v += ((B.tilt * 1.2 + Math.sin(B.ph * 1.7) * 0.8 + Math.sin(B.ph * 3.1) * 0.4) * T.rideTipPerS * loss * g.pressure + steer * T.rideSteerPerS * 2) * dt;
      B.v *= Math.exp(-1.5 * dt); B.tilt += B.v * dt; B.x = clamp(B.x + B.tilt * dt * 1.5, -1.2, 1.2);
      BEATS.ride.place(g, B); g.p.speed = T.rideMps;
      if (Math.abs(B.tilt) > 1 || B.s >= B.len) {
        if (B.prog < 0.6) { g.add(0); g.emit('wobble'); B.tilt *= 0.3; B.v = 0; B.saves = (B.saves || 0) + 1; return; }
        B.fell = 0; g.emit('crash', { side: Math.sign(B.tilt) || 1 });
      }
    },
    end(g, B, failed) { if (!failed) { g.form = 'foot'; g.p.pose = 'lie'; g.emit('form'); } },
  },
  drive: {
    mode: 'drive',
    init(g, B) {
      B.s = 0; B.len = T.driveLenM; B.x = 0; B.v = 10; B.hp = T.hpMax; B.mercy = 0; B.obs = [];
      const R = rng(77);
      for (let s = 120; s < B.len - 60; s += R.range(38, 60)) {
        const lane = R.int(-1, 1); B.obs.push({ s, x: lane * 4 + R.range(-0.8, 0.8), kind: R.pick(['car', 'van', 'crate', 'spider', 'car']), hit: false, a: R.range(-1, 1) });
        if (s > 400 && R() < 0.4) B.obs.push({ s: s + 4, x: (lane === 0 ? 1 : 0) * 4, kind: 'crate', hit: false, a: 0 });
      }
      g.form = 'drive'; g.emit('form'); along(g, 0, 0); g.emit('cut');
    },
    step(g, B, dt, I) {
      B.mercy -= dt;
      let steer = I.mx;
      if (g.autoAct && !steer) { const o = B.obs.find(o => o.s > B.s && o.s < B.s + 50 && Math.abs(o.x - B.x) < 2.6); if (o) steer = o.x > 0 ? -1 : 1; }
      const top = T.driveMps * (I.act || I.run ? 1.25 : 1) * (I.mz < -0.3 ? 0.7 : 1);
      B.v = damp(B.v, top, 1.2, dt); B.s += B.v * dt;
      B.steer = damp(B.steer || 0, steer, 8, dt);
      B.x = clamp(B.x + B.steer * T.driveSteerMps * dt, -T.driveHalfM, T.driveHalfM);
      for (const o of B.obs) {
        if (o.hit || o.passed) continue;
        if (Math.abs(o.s - B.s) < 3.2 && Math.abs(o.x - B.x) < 1.7) {
          o.hit = true; B.v *= 0.55;
          if (B.mercy <= 0) { const n = T.driveHit * g.pressure; B.hp = Math.max(0, B.hp - n); B.mercy = T.mercyS; g.emit('hurt', { n, o }); g.hitStop(); if (B.hp <= 0) return g.fail('The limousine is wrecked'); }
        } else if (o.s < B.s - 3.2) { o.passed = true; if (Math.abs(o.x - B.x) < 3) { g.stats.perfect++; g.add(25, 'Close call'); } }
      }
      along(g, B.s, B.x); g.p.speed = B.v; B.prog = clamp(B.s / B.len, 0, 1);
      if (B.s >= B.len) g.complete(100 + B.hp);
    },
  },
  fly: {
    mode: 'fly',
    init(g, B) {
      B.kind = B.b.kind || 'gather'; B.n = B.b.n || 5; B.got = 0; B.s = g.flown || 0; B.x = g.flyX || 0; B.y = g.flyY || 0; B.boost = 0;
      const R = rng(B.n * 31);
      B.orbs = Array.from({ length: B.n }, (_, i) => ({ i, s: B.s + 90 + i * T.flyGapM * (B.kind === 'burn' ? 1.3 : 1), x: B.n === 1 ? 0 : R.range(-0.7, 0.7) * T.flyHalfM, y: B.n === 1 ? 8 : R.range(-0.5, 0.5) * T.flyHalfM, done: false }));
      if (B.kind === 'burn') g.shown.add('entity');
      BEATS.fly.place(g, B);
    },
    place(g, B) { g.p.x = B.x; g.p.y = B.y; g.p.z = -B.s; g.p.a = Math.PI; g.flown = B.s; g.flyX = B.x; g.flyY = B.y; },
    step(g, B, dt, I) {
      const o = B.orbs.find(o => !o.done);
      let mx = I.mx, my = I.mz;
      if (o && (g.autoAct || (FEEL.assist && !mx && !my && I.act))) { mx = clamp((o.x - B.x) * 0.2, -1, 1); my = clamp((o.y - B.y) * 0.2, -1, 1); }
      B.boost = damp(B.boost, I.act || I.run ? 1 : 0, 4, dt);
      const v = T.flyMps * (1 + B.boost * 0.6) * (B.kind === 'leave' ? 1.5 : 1);
      B.vx = damp(B.vx || 0, mx * T.flySteerMps, 5, dt); B.vy = damp(B.vy || 0, my * T.flySteerMps, 5, dt);
      B.x = clamp(B.x + B.vx * dt, -T.flyHalfM, T.flyHalfM); B.y = clamp(B.y + B.vy * dt, -T.flyHalfM * 0.7, T.flyHalfM * 0.7);
      B.s += v * dt; g.p.speed = v; BEATS.fly.place(g, B);
      if (!o) { B.endT = (B.endT || 0) + dt; if (B.endT > 0.8) g.complete(100); return; }
      const ds = o.s - B.s, d = Math.hypot(o.x - B.x, o.y - B.y);
      if (ds < 40 && FEEL.assist) { o.x = damp(o.x, B.x, T.aimAssist, dt); o.y = damp(o.y, B.y, T.aimAssist, dt); } // the light comes to meet her
      if (Math.abs(ds) < 6 && d < T.flyCatchM * g.window) {
        o.done = true; B.got++; B.prog = B.got / B.n; g.add(40); g.emit('orb', { o, n: B.got, kind: B.kind });
        if (B.kind === 'burn') { g.burn = B.prog; g.hitStop(); }
      } else if (ds < -6) { o.s = Math.max(...B.orbs.map(q => q.s)) + T.flyGapM; o.s = Math.max(o.s, B.s + 120); B.orbs.push(B.orbs.splice(B.orbs.indexOf(o), 1)[0]); g.emit('orbMiss'); }
    },
    skip(g, b) { g.flown = (g.flown || 0) + 100 + (b.n || 5) * T.flyGapM; if (b.kind === 'burn') { g.shown.add('entity'); g.burn = 1; } g.p.z = -g.flown; g.p.y = 0; g.p.x = 0; },
  },

  rhythm: {
    mode: 'rhythm',
    init(g, B) {
      B.clock = -1; B.notes = CHART.map(([t, lane]) => ({ t, lane, st: 0 })); B.len = CHART[CHART.length - 1][0] + 1.2;
      B.hits = 0; B.streak = 0; B.best = 0; B.good = T.rhythmGoodS * Math.min(1.4, g.window); B.i = 0;
      g.shown.add('playing'); g.emit('song');
    },
    step(g, B, dt, I) {
      B.clock += dt;
      const press = I.lanes ? I.lanes.slice() : [];
      if (I.actP) press.push(-2);
      if (g.autoAct) for (const n of B.notes) if (!n.st && n.t <= B.clock) press.push(n.lane);
      for (const lane of press) {
        let best = null;
        for (const n of B.notes) { if (n.st) continue; const e = Math.abs(n.t - B.clock); if (n.t - B.clock > B.good) break; if (e <= B.good && (lane === -2 || n.lane === lane) && (!best || e < Math.abs(best.t - B.clock))) best = n; }
        if (best) {
          const perfect = Math.abs(best.t - B.clock) <= T.rhythmPerfectS * g.window;
          best.st = perfect ? 2 : 1; B.hits++; B.streak++; B.best = Math.max(B.best, B.streak); if (perfect) g.stats.perfect++;
          g.add((perfect ? 8 : 4) + Math.min(4, B.streak >> 2)); g.emit('noteHit', { n: best, perfect });
        } else g.emit('noteMiss', { lane });
      }
      for (const n of B.notes) { if (n.t > B.clock) break; if (!n.st && B.clock - n.t > B.good) { n.st = -1; B.streak = 0; g.emit('noteMiss', { lane: n.lane, n }); } }
      B.prog = clamp(B.clock / B.len, 0, 1);
      if (B.clock > B.len) g.complete(100);
    },
    end(g) { g.shown.delete('playing'); g.emit('songEnd'); },
  },
};

function holdOnce(g, B, dt, I, done) {
  if (I.actP) B.latch = true; // a tap is enough to begin; holding is the intended gesture
  if (I.act || B.latch || g.autoAct) B.prog = Math.min(1, B.prog + dt / B.hold);
  if (B.prog >= 1) done();
}

// Position along the set's track.
export function along(g, s, x) {
  const tr = g.L.track || { x: 0, z: 0, a: Math.PI };
  const fx = Math.sin(tr.a), fz = Math.cos(tr.a), bend = tr.bend ? tr.bend(s) : 0, slope = tr.bend ? (tr.bend(s + 1) - bend) : 0;
  // right of travel is (-fz, fx)
  g.p.x = tr.x + fx * s - fz * (x + bend); g.p.z = tr.z + fz * s + fx * (x + bend); g.p.y = tr.y || 0;
  g.p.a = tr.a - Math.atan(slope);
}
