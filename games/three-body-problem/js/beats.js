// Every kind of thing the player does. Each beat has init, step and optionally choose, touch, end, skip, aid and bot.
import { T, FEEL } from './tuning.js';
import { clamp, damp, wrap, rng, hash } from './util.js';
import { test } from './campaign.js';
import * as O from './orbit.js';

const TAU = Math.PI * 2;
const scale = g => g.L.scale;
const reach = (g, s) => (s.r ?? T.reachM) * scale(g);
const spotOf = (g, n) => g.target(n) || g.L.spots[n] || { name: n, x: g.p.x, z: g.p.z, fy: g.p.y, y: 1.2 };
const walkSpeed = (g, I) => (I.run || g.L.alwaysRun || (g.route && g.routeFar) ? T.runMps : T.walkMps);
const shuffle = (arr, seed) => { const R = rng(seed), a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const arrive = (g, s) => { const q = g.L.stand(s.x, s.z); g.place(g.p, { x: q.x, z: q.z, a: s.a ?? g.p.a, pose: s.pose }); };

// ---------------------------------------------------------------- exploring
function explore(g, B, dt, I) {
  for (const t of B.targets) if (t.who) Object.assign(t, g.target(t.at) || {});
  const open = B.targets.filter(t => !t.done);
  if (B.seated) { B.near = null; return; }
  g.steer(dt, I, walkSpeed(g, I));
  let best = null, bs = Infinity;
  for (const t of open) {
    const d = g.dist(t);
    if (d < reach(g, t)) { const s = d + Math.abs(wrap(Math.atan2(t.x - g.p.x, t.z - g.p.z) - g.yaw)) * 0.8; if (s < bs) { bs = s; best = t; } }
  }
  if (g.goal) {
    const t = g.goal;
    if (g.dist(t) < reach(g, t) * 0.85 || !g.route) { g.route = null; g.goal = null; if (g.dist(t) < reach(g, t) * 1.3) { use(g, B, t); return; } }
  }
  B.near = best;
  if (I.actP) { if (best) use(g, B, best); else g.emit('deny', {}); }
}
function use(g, B, t) {
  if (t.done) return;
  t.done = true; B.near = null; g.stats.found++; g.idle = 0;
  if (!B.seated) g.faceTo(g.p, t);
  g.focus = t; g.add(50);
  g.emit('use', { t, clue: g.clueId(t) });
  const left = B.targets.filter(x => !x.done).length; B.prog = 1 - left / B.targets.length;
  const fin = () => { if (t.fact) g.learn(t.fact); if (!left) g.complete(50); };
  if (t.beats?.length) g.interject(t.beats, fin); else fin();
}
function touchTarget(g, B, t) {
  if (!t || !B.targets.includes(t) || t.done) return;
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

// ---------------------------------------------------------------- what each instrument is about
const MEMORIES = {
  fever: ['Father, head held high', 'Wenxue on the rooftop', 'Professor Ruan at the piano', 'A red flag, swinging'],
  debris: ['A block of the pyramid', 'A drifting shield', 'A cartwheel', 'A slab of the stair', 'A bronze bell'],
};
const HOLD_LABEL = { still: 'Breath', write: 'Steady hand', heat: 'Endurance', unfold: 'Containment', last: 'Strength' };
const PRESS = { give: ['Give', 1.2], answer: ['Answer', 0.5], sign: ['Sign', 1], read: ['Read', 0.8], stop: ['Shut down', 1], goggles: ['Switch on', 0.6], text: ['Send', 0.8], release: ['Release', 1.2], transmit: ['Transmit', T.pressSolemnS], unfold: ['Unfold', 1] };
// Nodes of each chain of reasoning: [label, x, y] in the order they are joined.
export const LINKS = {
  hexagram: { col: 0xffb050, close: false, nodes: [['Heaven', -0.6, -0.7], ['Earth', 0.6, -0.42], ['Thunder', -0.6, -0.14], ['Water', 0.6, 0.14], ['Mountain', -0.6, 0.42], ['Fire', 0.6, 0.7]] },
  dashi: { col: 0xff5040, close: true, nodes: [['Attacks on laboratories', -0.7, 0.5], ['Scientists losing hope', 0.1, 0.75], ['Protests against research', 0.75, 0.2], ['Films praising the simple life', 0.3, -0.65], ['Well-funded cults', -0.6, -0.5]] },
  code: { col: 0x60ff90, close: false, nodes: [['Prime numbers', -0.8, -0.6], ['Arithmetic', -0.4, -0.1], ['Geometry', 0, -0.4], ['Laws of motion', 0.4, 0.2], ['A greeting from Earth', 0.8, 0.65]] },
  triangle: { col: 0xf0f0e0, close: true, nodes: [['Jupiter', -0.75, 0.3], ['Earth', 0.7, -0.55], ['The sun', 0.45, 0.6]] },
  dims: { col: 0x80c0ff, close: false, nodes: [['A speck', -0.75, 0.5], ['A folded thread', -0.25, -0.5], ['A crumpled sheet', 0.25, 0.5], ['A surface vast enough to cover a room', 0.75, -0.5]] },
  plan: { col: 0xffc860, close: false, nodes: [['The narrows of the canal', -0.8, 0], ['A pillar on the near bank', -0.2, -0.7], ['A pillar on the far bank', -0.2, 0.7], ['Strings of Flying Blade between them', 0.7, 0]] },
};
export const MORSE = ['-----', '.----', '..---', '...--', '....-', '.....', '-....', '--...', '---..', '----.'];
// Whether the signal for one digit is lit `t` seconds into its repeating cycle.
export function morseAt(d, t) {
  if (t < 0) return { on: false, i: -1 };
  const u = T.morseUnitS, code = MORSE[d]; let len = 0;
  for (const c of code) len += (c === '-' ? 3 : 1) + 1;
  let k = (t / u) % (len + 7);
  for (let i = 0; i < code.length; i++) { const w = code[i] === '-' ? 3 : 1; if (k < w) return { on: true, i }; k -= w + 1; if (k < 0) return { on: false, i }; }
  return { on: false, i: -1 };
}
const GATES = [
  { name: 'AND', rule: 'Raise black only if both inputs are black.', f: (a, b) => a & b, in: [1, 1] },
  { name: 'AND', rule: 'Raise black only if both inputs are black.', f: (a, b) => a & b, in: [1, 0] },
  { name: 'OR', rule: 'Raise black if either input is black.', f: (a, b) => a | b, in: [0, 1] },
  { name: 'NAND', rule: 'The opposite of AND: white only if both inputs are black.', f: (a, b) => 1 - (a & b), in: [1, 1] },
  { name: 'XOR', rule: 'Raise black only if the inputs differ.', f: (a, b) => a ^ b, in: [1, 0] },
];
const flag = v => (v ? 'black' : 'white');

// ---------------------------------------------------------------- billiards, in metres on the cloth
export const TABLE = { w: 1.1, h: 0.55, r: 0.04, pocket: 0.1 };
export const POCKETS = [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([i, j]) => [i * TABLE.w, j * (TABLE.h + (i ? 0 : 0.02))]);
const LAWS = ['', 'Gravity leans sideways', 'The cushions have a will of their own', 'Time will not run straight'];
function rack(B) { B.cue = { x: -0.6, y: -0.12, vx: 0, vy: 0 }; B.ball = { x: 0.45, y: 0.12, vx: 0, vy: 0 }; }
// The heading that sends the black ball into the far corner.
export function poolLine(B) {
  const [px, py] = POCKETS[5], c = B.cue, b = B.ball, d = Math.hypot(px - b.x, py - b.y), gx = b.x - (px - b.x) / d * TABLE.r * 2, gy = b.y - (py - b.y) / d * TABLE.r * 2;
  return Math.atan2(gy - c.y, gx - c.x);
}
function roll(g, B, dt) {
  const n = 8, h = dt / n, R = TABLE.r;
  for (let s = 0; s < n; s++) {
    for (const b of [B.cue, B.ball]) {
      if (b.in) continue;
      const v = Math.hypot(b.vx, b.vy); if (v === 0) continue;
      if (B.law === 1 && b === B.ball) { const a = -4 * h, c = Math.cos(a), q = Math.sin(a); [b.vx, b.vy] = [b.vx * c - b.vy * q, b.vx * q + b.vy * c]; }
      if (B.law === 3 && b === B.ball) { const a = Math.sin(B.rollT * 9) * 6 * h, c = Math.cos(a), q = Math.sin(a); [b.vx, b.vy] = [b.vx * c - b.vy * q, b.vx * q + b.vy * c]; }
      const k = Math.max(0, v - (T.poolFriction + v * 0.3) * h) / v; b.vx *= k; b.vy *= k;
      b.x += b.vx * h; b.y += b.vy * h;
      if (b === B.ball && !B.law) for (const [px, py] of POCKETS) if (Math.hypot(b.x - px, b.y - py) < TABLE.pocket * 1.25) { b.in = true; b.x = px; b.y = py; b.vx = b.vy = 0; g.emit('pot', { b }); break; }
      if (b.in) continue;
      const bounce = B.law === 2 ? 1.0 : 0.8;
      if (Math.abs(b.x) > TABLE.w - R) { b.x = Math.sign(b.x) * (TABLE.w - R); b.vx *= -bounce; if (B.law === 2) b.vy = b.vy * 0.5 + 0.9 * (B.hits % 2 ? 1 : -1); B.hits++; g.emit('cushion', {}); }
      if (Math.abs(b.y) > TABLE.h - R) { b.y = Math.sign(b.y) * (TABLE.h - R); b.vy *= -bounce; if (B.law === 2) b.vx = b.vx * 0.5 - 0.9 * (B.hits % 2 ? 1 : -1); B.hits++; g.emit('cushion', {}); }
      if (B.law === 2 && B.rollT > 2.2) { b.vx *= 0.99; b.vy *= 0.99; }
    }
    const a = B.cue, b = B.ball; if (a.in || b.in) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < R * 2 && d > 0) {
      const nx = dx / d, ny = dy / d, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx * 0.97; b.vy += rel * ny * 0.97; g.emit('clack', { v: rel });
        if (B.sure) { const [px, py] = POCKETS[5], l = Math.hypot(px - b.x, py - b.y), v = Math.max(1.6, rel); b.vx = (px - b.x) / l * v; b.vy = (py - b.y) / l * v; }
      }
      b.x = a.x + nx * R * 2; b.y = a.y + ny * R * 2;
    }
  }
}

// ---------------------------------------------------------------- orbits
const ORBIT = {
  three: { verb: 'Place a sun', watch: 7 },
  dream: { verb: 'Add a third body', watch: 7 },
  evolve: { verb: 'Keep this one', watch: 0 },
  fit: { verb: '', watch: 2.5 },
  chaos: { verb: 'Nudge', watch: 9 },
  rip: { verb: 'Let them pass', watch: 7 },
};
// A path whose shape follows one setting, for fitting a model to what was seen.
export function fitPath(k, n = 90) {
  const out = [], e = 0.15 + k * 0.6, w = 1 + k * 2.2;
  for (let i = 0; i <= n; i++) { const a = i / n * TAU * 2; const r = 0.62 * (1 - e * 0.5 * Math.cos(a * w)); out.push([Math.cos(a) * r * (1 + e * 0.4), Math.sin(a) * r * (1 - e * 0.4) + Math.sin(a * 3) * e * 0.25]); }
  return out;
}
function candidates(seed) {
  // three systems with clearly different fates
  const found = [];
  for (let i = 0; i < 80 && found.length < 12; i++) { const S = O.randomTrio(seed * 31 + i); found.push({ S, life: O.lifetime(S, 8) }); }
  found.sort((a, b) => a.life - b.life);
  return shuffle([found[0], found[found.length >> 1], found[found.length - 1]], seed);
}

export const BEATS = {
  use: { ...exploreDef, init(g, B) { B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true })]; B.seated = g.seated; } },
  find: {
    ...exploreDef,
    init(g, B) {
      B.targets = B.b.items.map(it => mkTarget(g, it.at, { label: it.label, fact: it.fact, beats: it.beats, f: it.f }));
      B.seated = !!B.b.seated || g.seated;
      for (const t of B.targets) if (g.shared?.has(g.clueId(t))) t.shared = true;
    },
  },

  go: {
    mode: 'walk',
    init(g, B) {
      const s = B.dest = spotOf(g, B.b.arg); B.d0 = Math.max(1, g.dist(s));
      B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      if (g.follow && g.L.lead) B.lead = s;
      if (B.b.blocked) { B.effort = 0; B.keep = Math.min(g.L.keep ?? T.blockedKeepM, B.d0 - 0.8); }
    },
    step(g, B, dt, I) {
      if (B.b.blocked) {
        // the crowd holds her back however hard she pushes
        const moved = g.steer(dt, I, T.slowMps * 0.6), s = B.dest, d = g.dist(s);
        if (moved) B.effort += dt;
        if (d < B.keep) { const k = (B.keep - d) / (d || 1); g.L.move(g.p, (g.p.x - s.x) * k, (g.p.z - s.z) * k); if (!B.shoved || B.t - B.shoved > 1.2) { B.shoved = B.t; g.emit('shove'); } }
        B.prog = clamp(B.effort / T.blockedS, 0, 1);
        if (g.goal && !g.route) g.goTo(s.x, s.z, g.goal);
        if (g.autoAct) B.effort += dt;
        if (B.prog >= 1) g.complete(50);
        return;
      }
      g.steer(dt, I, walkSpeed(g, I));
      const d = g.dist(B.dest); B.prog = clamp(1 - d / B.d0, 0, 1);
      if (d < (B.dest.r ?? T.arriveM) * scale(g)) {
        for (const [w, at] of g.L.arrive?.[B.b.arg] || []) if (g.cast[w]) g.walkTo(g.cast[w], g.L.spots[at], 3.5);
        if (B.dest.pose) { g.place(g.p, B.dest); g.seated = B.dest.pose === 'sit'; g.emit('cut'); }
        else if (B.dest.a !== undefined) g.p.turnTo = B.dest.a;
        if (B.dest.who) { g.partner = B.dest.who; g.p.turnTo = Math.atan2(B.dest.x - g.p.x, B.dest.z - g.p.z); }
        g.complete(50);
      }
    },
    touch(g, B, t) { if (t) { g.goTo(t.x, t.z, t); g.routeFar = !B.b.blocked && g.dist(t) > 14 * scale(g); } },
    skip(g, b) { if (!b.blocked) { const s = spotOf(g, b.arg); for (const [w, at] of g.L.arrive?.[b.arg] || []) if (g.cast[w]) g.place(g.cast[w], g.L.spots[at]); if (s.who) { const q = g.L.stand(s.x + 1.2, s.z + 0.6); g.place(g.p, { ...q, a: Math.atan2(s.x - q.x, s.z - q.z) }); } else { arrive(g, s); if (s.pose === 'sit') g.seated = true; } } },
  },

  // Cross open country while the sky freezes or burns. Fires answer cold, shade answers heat.
  trek: {
    mode: 'run',
    init(g, B) {
      const s = B.dest = spotOf(g, B.b.arg); B.d0 = Math.max(1, g.dist(s)); B.kind = B.b.kind || 'cold';
      B.life = 1; B.phase = B.kind === 'hot' ? 'hot' : 'cold'; B.left = T.trekPhaseS; B.shelters = g.L.shelters || [];
      B.targets = [mkTarget(g, B.b.arg, { label: B.b.g, main: true, go: true })];
      for (const q of B.shelters) if (g.dist(q) < B.d0 + 6 && Math.hypot(q.x - s.x, q.z - s.z) < B.d0 + 4) B.targets.push({ ...q, at: q.kind, fy: g.L.ground(q.x, q.z), y: 1.4, go: true, shelter: q.kind, label: q.kind === 'fire' ? 'Fire' : 'Shade', seen: true });
      if (g.follow) B.lead = s;
      if (B.kind === 'mixed') g.setSky('smallsun');
      BEATS.trek.mark(B);
    },
    mark(B) { for (const t of B.targets) if (t.shelter) t.seen = (t.shelter === 'fire') === (B.phase === 'cold'); },
    step(g, B, dt, I) {
      if (B.kind === 'mixed') {
        B.left -= dt;
        if (B.left < T.trekWarnS && !B.warned) { B.warned = true; g.emit('warn', { what: B.phase === 'cold' ? 'hot' : 'cold' }); }
        if (B.left <= 0) { B.phase = B.phase === 'cold' ? 'hot' : 'cold'; B.left = T.trekPhaseS; B.warned = false; g.setSky(B.phase === 'hot' ? 'giant' : 'smallsun'); BEATS.trek.mark(B); g.emit('phase', { phase: B.phase }); }
      }
      g.steer(dt, I, T.trekMps * (B.life < 0.3 ? 0.8 : 1));
      const want = B.phase === 'cold' ? 'fire' : 'shade';
      const was = B.safe; B.safe = B.shelters.some(q => q.kind === want && g.dist(q) < (q.r || T.trekShelterM));
      if (B.safe && !was) g.emit('shelter', { kind: want });
      if (g.goal?.shelter && B.safe) { g.route = null; }
      let rate = (B.phase === 'cold' ? T.trekColdPerS : T.trekHotPerS) * g.pressure * (g.perks.has('anchor') ? 1 / T.perkAnchorK : 1);
      if (B.life < T.trekSliver) rate *= 0.6; // the last of one's strength lasts longer than it looks
      if (B.t < 1.5) rate = 0;
      B.life = clamp(B.life + (B.safe ? T.trekHealPerS : -rate) * dt, 0, 1);
      B.danger = clamp(1 - B.life * 1.6, 0, 1);
      const left = g.dist(B.dest); B.prog = clamp(1 - left / B.d0, 0, 1);
      if (left < (B.dest.r ?? 3)) { for (const [w, at] of g.L.arrive?.[B.b.arg] || []) if (g.cast[w]) g.walkTo(g.cast[w], g.L.spots[at], 3.5); g.complete(100 + Math.round(B.life * 60)); return; }
      if (B.life <= 0) g.fail(B.phase === 'cold' ? 'The cold takes you. Keep to the fires.' : 'The sun burns you. Keep to the shade.');
    },
    touch(g, B, t) { if (t) g.goTo(t.x, t.z, t); },
    aid(g, B) { B.life = Math.min(1, B.life + 0.3); },
    skip(g, b) { arrive(g, spotOf(g, b.arg)); for (const [w, at] of g.L.arrive?.[b.arg] || []) if (g.cast[w]) g.place(g.cast[w], g.L.spots[at]); },
    bot(g, B, I, dt, bot) {
      const left = g.dist(B.dest), want = B.phase === 'cold' ? 'fire' : 'shade';
      if (B.safe && B.life < 0.95 && (bot.resting || B.life < 0.8)) { bot.resting = true; return; }
      bot.resting = false;
      let to = B.dest;
      if (B.life < 0.8 && left > 12) {
        // the next shelter along the way, or the nearest if strength is failing
        let best = Infinity;
        for (const q of B.shelters) { if (q.kind !== want) continue; const on = Math.hypot(q.x - B.dest.x, q.z - B.dest.z), c = g.dist(q) + (B.life < 0.4 ? 0 : on * 0.5); if ((on < left - 2 || B.life < 0.4) && c < best) { best = c; to = q; } }
      }
      bot.toward(I, to.x, to.z, dt);
    },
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
  // Drill soldiers as logic gates: answer with the flag the output should raise.
  gates: {
    mode: 'menu',
    init(g, B) { B.kind = 'gates'; B.n = B.b.n || 4; B.got = 0; B.round = 0; B.tries = 0; B.out = -1; BEATS.gates.deal(g, B); },
    deal(g, B) {
      const G = B.gate = GATES[B.round % GATES.length]; B.round++; B.t = 0; B.out = -1;
      B.q = `${G.name} gate. Inputs: ${flag(G.in[0])} and ${flag(G.in[1])}. ${G.rule}`;
      B.want = G.f(...G.in);
      B.opts = [{ i: 0, label: 'Raise the white flag (0)' }, { i: 1, label: 'Raise the black flag (1)' }];
      g.emit('deal');
    },
    step(g, B, dt) {
      if (B.out < 0) return;
      B.pause -= dt; if (B.pause > 0) return;
      if (B.got >= B.n) { B.after = 0.4; g.complete(B.tries ? 80 : 150); } else BEATS.gates.deal(g, B);
    },
    choose(g, B, i, forced) {
      const o = B.opts[i]; if (!o || o.off || B.out >= 0 || (!forced && B.t < T.choiceGraceS)) return false;
      if (i !== B.want) { o.off = true; B.tries++; g.emit('wrong', { o, why: `A ${B.gate.name} gate answers differently`.replace('A AND', 'An AND').replace('A OR', 'An OR').replace('A XOR', 'An XOR') }); return true; }
      B.out = i; B.pause = 1.1; B.got++; B.prog = B.got / B.n; g.add(40); g.emit('gate', { out: i, n: B.got });
      return true;
    },
    auto(g, B) { g.complete(0); },
  },

  // Read a number flashed in Morse, one digit at a time.
  morse: {
    mode: 'code',
    init(g, B) { B.code = String(B.b.arg); B.kind = B.b.kind || 'screen'; B.typed = ''; B.tries = 0; B.clock = 0; B.lit = false; B.sym = -1; },
    step(g, B, dt) {
      B.clock += dt;
      const d = +B.code[B.typed.length], m = morseAt(d, B.clock);
      if (m.on && !B.lit) g.emit('morse', { long: MORSE[d][m.i] === '-', kind: B.kind });
      B.lit = m.on; B.sym = m.i;
      if (B.clock > T.hintAfterS * 0.8 && !B.helped) { B.helped = true; g.emit('hint', { text: `That pattern is ${d}` }); }
    },
    choose(g, B, d) {
      if (!(d >= 0 && d <= 9)) return false;
      const want = +B.code[B.typed.length];
      g.emit('key', { d });
      if (d !== want) { B.tries++; B.miss = (B.miss || 0) + 1; g.emit('wrong', { why: `${d} is ${MORSE[d].replace(/\./g, '·').replace(/-/g, '–')}` }); if (B.miss >= 2) B.helped = true; return true; }
      B.typed += d; B.clock = -0.5; B.miss = 0; B.helped = false; B.lit = false; B.prog = B.typed.length / B.code.length; g.add(30); g.emit('decoded', { n: B.typed.length });
      if (B.typed.length === B.code.length) { g.emit('right', {}); B.after = 0.6; g.complete(B.tries ? 60 : 140); }
      return true;
    },
  },

  // ---------------------------------------------------------------- single actions
  press: {
    mode: 'act',
    init(g, B) {
      B.kind = B.b.kind || 'press'; const [v, h] = PRESS[B.kind] || ['Press', T.pressHoldS]; B.verb = v; B.hold = h;
      B.tgt = g.L.spots['press'] || null; if (B.tgt && !g.seated) g.faceTo(g.p, B.tgt);
    },
    step(g, B, dt, I) { holdOnce(g, B, dt, I, () => { g.emit('press', { kind: B.kind }); B.after = 0.7; g.complete(50); }); },
  },
  act: {
    mode: 'act',
    init(g, B) {
      const k = B.kind = B.b.kind || 'act';
      B.verb = { shoot: 'Fire' }[k] || 'Act';
      B.tgt = spotOf(g, B.b.target); B.win = T.qteWindowS * g.window; B.left = B.win; B.hit = -1; B.ready = 0.5;
      if (k === 'shoot') g.p.hold = 'pistol';
      const c = B.tgt.who;
      if (c) { c.route = null; c.a = Math.atan2(g.p.x - c.x, g.p.z - c.z); }
      if (!g.seated) g.faceTo(g.p, B.tgt);
      if (k === 'shoot') g.p.pose = g.seated ? g.p.pose : 'aim';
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
  },

  // ---------------------------------------------------------------- aiming
  recall: {
    mode: 'aim',
    init(g, B) {
      B.kind = B.b.kind || 'fever'; B.n = B.b.n || 4; B.got = 0; B.cur = { x: 0, y: 0 }; B.verb = B.kind === 'debris' ? 'Push' : 'Recall';
      B.tgt = g.L.spots[B.kind] || null;
      const words = MEMORIES[B.kind] || MEMORIES.fever;
      B.motes = Array.from({ length: B.n }, (_, i) => ({ i, label: words[i % words.length], x: 0, y: 0, ph: i * 2.4 + g.R(), r: 0.45 + (i % 3) * 0.17, done: false, born: i * 0.5 }));
      BEATS.recall.drift(B, 0);
    },
    drift(B, dt) {
      const k = (B.kind === 'debris' ? 1.6 : 1) * T.recallDriftPerS * 2;
      for (const m of B.motes) { m.ph += dt * k; m.x = Math.cos(m.ph) * m.r; m.y = Math.sin(m.ph * 1.3 + m.i) * m.r * 0.8; }
    },
    step(g, B, dt, I) {
      BEATS.recall.drift(B, dt * g.pressure);
      const live = B.motes.filter(m => B.t >= m.born);
      cursor(g, B, dt, I, live, T.catchRadius * (g.perks.has('anchor') ? T.perkAnchorK : 1));
      if (I.actP) B.q = FEEL.buffer ? T.qteBufferS : dt; else B.q = (B.q || 0) - dt;
      if (B.q > 0 || (g.autoAct && B.t > 1 + B.got)) {
        const m = B.over || (g.autoAct ? live.find(m => !m.done) : null);
        if (!m) { if (I.actP) g.emit('deny', {}); return; }
        B.q = 0; m.done = true; B.got++; B.prog = B.got / B.n; g.add(30);
        g.emit('mote', { m, n: B.got, kind: B.kind });
        if (B.got >= B.n) { B.after = 0.8; g.complete(60); }
      }
    },
  },
  shoot: {
    mode: 'aim',
    init(g, B) {
      B.n = B.b.n || 5; B.got = 0; B.cur = { x: 0, y: 0 }; B.cd = 0; B.verb = 'Fire'; B.tgt = spotOf(g, B.b.target);
      if (!g.seated) g.faceTo(g.p, B.tgt);
      B.motes = Array.from({ length: B.n }, (_, i) => ({ i, x: 0, y: 0, ph: i / B.n * TAU, done: false, born: 0 }));
      BEATS.shoot.drift(B, 0);
    },
    drift(B, dt) { for (const m of B.motes) { m.ph += dt * 0.4; const r = 0.35 + (m.i % 2) * 0.35; m.x = Math.cos(m.ph) * r; m.y = Math.sin(m.ph) * r; } },
    step(g, B, dt, I) {
      BEATS.shoot.drift(B, dt * g.pressure); B.cd -= dt;
      cursor(g, B, dt, I, B.motes, T.aimRadius);
      if (I.actP) B.q = FEEL.buffer ? T.qteBufferS : dt; else B.q = (B.q || 0) - dt;
      if ((B.q > 0 || (g.autoAct && B.t > 1 + B.got)) && B.cd <= 0) {
        B.q = 0; B.cd = T.shootCooldownS;
        const m = B.over || (g.autoAct ? B.motes.find(m => !m.done) : null);
        g.emit('shot', { hit: !!m, m, x: B.cur.x, y: B.cur.y });
        if (m) { m.done = true; B.got++; B.prog = B.got / B.n; g.add(30); g.hitStop(); if (B.got >= B.n) { B.after = 0.8; g.complete(80); } }
      }
    },
  },
  link: {
    mode: 'aim',
    init(g, B) {
      const L = LINKS[B.b.kind] || LINKS.dashi; B.kind = B.b.kind; B.col = L.col; B.close = L.close;
      B.n = L.nodes.length; B.got = 0; B.cur = { x: 0, y: 0 }; B.verb = 'Connect'; B.links = []; B.tgt = g.L.spots.proj || null;
      B.motes = L.nodes.map(([label, x, y], i) => ({ i, label, x, y, done: false, born: 0 }));
      B.want = B.motes[0];
      if (B.tgt && !g.seated) g.faceTo(g.p, B.tgt);
    },
    step(g, B, dt, I) {
      cursor(g, B, dt, I, [B.want], T.catchRadius);
      if (I.actP || (g.autoAct && B.t > 1 + B.got)) {
        if (!B.over && !g.autoAct) { g.emit('deny', {}); return; }
        B.want.done = true;
        if (B.got) B.links.push([B.got - 1, B.got]);
        B.got++; B.prog = B.got / B.n; g.add(30); g.emit('link', { m: B.want, n: B.got });
        if (B.got >= B.n) { if (B.close) B.links.push([B.want.i, 0]); B.after = 1.2; g.complete(80); }
        else B.want = B.motes[B.got];
      }
    },
  },
  sketch: {
    mode: 'aim',
    init(g, B) {
      B.kind = B.b.kind || 'look'; B.verb = B.kind === 'photo' ? 'Shoot' : 'Look'; B.cur = { x: 0, y: 0 }; B.got = 0;
      B.motes = B.b.items.map((it, i) => ({ i, label: it.label, it, at: spotOf(g, it.at), x: (i - (B.b.items.length - 1) / 2) * 0.6, y: [0.3, -0.45, 0.1][i % 3], k: 0, done: false, born: 0 }));
    },
    step(g, B, dt, I) {
      const m = cursor(g, B, dt, I, B.motes, T.catchRadius * 1.3);
      // a tap begins the exposure; it finishes by itself
      if (I.actP) { if (m) B.lock = m; else if (!B.lock) g.emit('deny', {}); }
      if (I.act && m) B.lock = m;
      if (g.autoAct && !B.lock && B.t > 0.8) B.lock = B.motes.find(x => !x.done);
      const tgt = B.drawing = B.lock || null;
      if (!tgt) return;
      tgt.k += dt / (T.sketchS * (B.kind === 'photo' ? 0.6 : 1));
      if (tgt.k >= 1) {
        tgt.done = true; B.got++; B.prog = B.got / B.motes.length; B.drawing = B.lock = null; g.stats.found++; g.add(60);
        g.emit('sketched', { m: tgt, kind: B.kind }); g.focus = tgt.at;
        g.interject(tgt.it.beats, () => { g.learn(tgt.it.fact); if (B.got >= B.motes.length) g.complete(60); });
      }
    },
  },
  // Keep the sight on something moving across the sky.
  track: {
    mode: 'aim',
    init(g, B) {
      B.kind = B.b.kind || 'scope'; B.need = B.b.secs || 7; B.got = 0; B.out = 0; B.cur = { x: 0, y: 0 }; B.ph = 0; B.u = 0;
      B.tgt = spotOf(g, B.b.target); B.verb = 'Track';
      B.motes = [{ i: 0, x: 0, y: 0, done: false, born: 0 }];
      if (!g.seated) g.faceTo(g.p, B.tgt);
      BEATS.track.path(B);
    },
    path(B) {
      const m = B.motes[0], u = B.u, p = B.ph;
      switch (B.kind) {
        case 'antenna': m.x = -0.5 + u * 1.0; m.y = (B.b.secs > 8 ? 0.4 - u * 0.8 : -0.4 + u * 0.8) + Math.sin(p * 1.3) * 0.08; m.x += Math.sin(p * 0.9) * 0.06; break;
        case 'fleet': m.x = -0.7 + u * 1.3; m.y = -0.5 + u * 1.1 + Math.sin(p) * 0.06; break;
        case 'ship': m.x = -0.75 + u * 1.5; m.y = Math.sin(p * 0.8) * 0.05; break;
        case 'stars': m.x = Math.sin(p * 0.6) * 0.6; m.y = Math.sin(p * 1.2) * 0.45; break;
        case 'bird': m.x = Math.sin(p * 0.7) * 0.7; m.y = Math.sin(p * 1.1 + 1) * 0.5; break;
        default: m.x = -0.6 + u * 1.2; m.y = -0.3 + Math.sin(u * Math.PI) * 0.7;
      }
    },
    step(g, B, dt, I) {
      const m = B.motes[0];
      B.ph += dt * g.pressure;
      // the quarry waits a little for a sight that has slipped
      B.u = Math.min(1, B.u + dt / B.need * (B.on || B.u < 0.05 ? 1 : 0.35));
      BEATS.track.path(B);
      if (B.u >= 1) { m.x += Math.sin(B.ph * 1.2) * 0.08; m.y += Math.cos(B.ph) * 0.08; }
      if (g.autoAct) { B.cur.x = damp(B.cur.x, m.x, 5, dt); B.cur.y = damp(B.cur.y, m.y, 5, dt); }
      const was = B.on; B.on = !!cursor(g, B, dt, g.autoAct ? { ...I, aim: null, mx: 0, mz: 0 } : I, B.motes, T.trackRadius);
      if (B.on && !was) g.emit('lock');
      if (B.on) { B.got += dt; B.out = 0; } else { B.out += dt; if (B.out > T.trackGraceS) B.got = Math.max(0, B.got - T.trackDrainPerS * dt); }
      B.prog = clamp(B.got / B.need, 0, 1);
      if (B.prog >= 1) { B.after = 0.6; g.complete(B.t < B.need * 1.4 ? 160 : 90); }
    },
    bot(g, B, I) { const m = B.motes[0]; I.aim = { x: m.x, y: m.y }; },
  },

  // ---------------------------------------------------------------- instruments
  // Turn two dials until the receiver's wave lies on the signal.
  tune: {
    mode: 'play',
    init(g, B) {
      B.kind = B.b.kind || 'sat'; B.n = B.b.n || 2; B.got = 0; B.x = 0.5; B.y = 0.5; B.verb = ''; B.R = rng(hash(B.kind)); B.tgt = g.L.spots.tune || null;
      BEATS.tune.deal(g, B);
    },
    deal(g, B) {
      const far = v => clamp(v + (v > 0.5 ? -1 : 1) * B.R.range(0.25, 0.45), 0.1, 0.9);
      B.tx = far(B.x); B.ty = B.got === 0 && B.kind === 'sat' ? B.y : far(B.y); B.lock = 0; B.one = B.ty === B.y; B.dir = B.R() < 0.5 ? -1 : 1;
      B.band = T.tuneBand * g.window;
    },
    step(g, B, dt, I) {
      if (B.rest > 0) { B.rest -= dt; if (B.rest <= 0) { if (B.got >= B.n) { B.after = 0.3; g.complete(B.t < B.n * 8 ? 160 : 100); } else BEATS.tune.deal(g, B); } return; }
      let mx = I.mx, my = B.one ? 0 : I.mz;
      if (g.autoAct) { mx = clamp((B.tx - B.x) * 6, -1, 1); my = clamp((B.ty - B.y) * 6, -1, 1); }
      const near = Math.hypot(B.tx - B.x, B.ty - B.y) < B.band * 2, sp = T.tuneSpeed * (near ? 0.5 : 1);
      B.x += mx * sp * dt; B.y += my * sp * dt;
      if (I.aim) { B.x += I.aim.dx * 0.9; if (!B.one) B.y += I.aim.dy * 0.9; }
      if (B.kind !== 'sat' && B.got > 0) { B.tx += B.dir * T.tuneDriftPerS * g.pressure * dt; if (B.tx > 0.9 || B.tx < 0.1) B.dir *= -1; }
      B.x = clamp(B.x, 0, 1); B.y = clamp(B.y, 0, 1);
      const err = Math.hypot(B.tx - B.x, B.ty - B.y);
      B.err = err; B.q = clamp(1 - err / 0.5, 0, 1);
      const was = B.in; B.in = err < B.band;
      if (B.in) {
        if (!was) g.emit('lock');
        if (FEEL.assist) { B.x = damp(B.x, B.tx, T.tuneSnap, dt); B.y = damp(B.y, B.ty, T.tuneSnap, dt); }
        B.lock += dt / T.tuneLockS;
      } else B.lock = Math.max(0, B.lock - dt);
      if (B.lock >= 1) { B.got++; B.rest = 0.9; B.in = false; g.add(50); g.emit('tuned', { n: B.got, kind: B.kind }); }
      B.prog = clamp((B.got + (B.rest > 0 ? 0 : B.lock)) / B.n, 0, 1);
    },
    bot(g, B, I) { I.mx = clamp((B.tx - B.x) * 8, -1, 1); I.mz = clamp((B.ty - B.y) * 8, -1, 1); },
  },

  pool: {
    mode: 'play',
    init(g, B) {
      B.kind = B.b.kind || 'same'; B.n = B.b.n || 1; B.got = 0; B.verb = 'Shoot'; B.tries = 0; B.hits = 0;
      B.table = g.scene.beats.filter(b => b.k === 'pool').indexOf(B.b);
      BEATS.pool.rack(g, B);
    },
    rack(g, B) {
      rack(B); B.st = 'aim'; B.power = 0; B.charge = 0; B.rollT = 0;
      B.law = B.kind === 'chaos' ? 1 + (B.got % 3) : 0; B.lawName = LAWS[B.law];
      B.line = poolLine(B); B.a = B.line + (B.tries ? 0.08 : 0.16) * (B.table % 2 ? -1 : 1);
    },
    step(g, B, dt, I) {
      if (B.st === 'aim') {
        const off = Math.abs(wrap(B.a - B.line)), fine = off < 0.12 ? 0.35 : 1;
        B.a -= I.mx * T.poolAimRadPerS * fine * dt;
        if (I.aim?.touch) B.a -= I.aim.dx * 0.8; // a finger nudges, so that it never hides the line
        else if (I.aim?.drag || I.aim?.up) { const x = I.aim.x * TABLE.w - B.cue.x, y = I.aim.y * TABLE.h - B.cue.y; if (Math.hypot(x, y) > 0.15) B.a = Math.atan2(y, x); }
        B.a = clamp(B.a, B.line - 1.2, B.line + 1.2);
        B.true = Math.abs(wrap(B.a - B.line)) < T.poolAssistRad * g.window;
        if (g.autoAct && B.t > 1) { B.a = damp(B.a, B.line, 4, dt); if (Math.abs(B.a - B.line) < 0.01) BEATS.pool.shoot(g, B, 0.7); return; }
        if (I.actP) { B.st = 'charge'; B.charge = 0; }
        return;
      }
      if (B.st === 'charge') {
        B.charge += dt; const c = (B.charge / T.poolChargeS) % 2; B.power = c < 1 ? c : 2 - c;
        if (!I.act) BEATS.pool.shoot(g, B, B.charge < 0.2 ? 0.65 : Math.max(0.4, B.power)); // a tap is a fair shot
        return;
      }
      if (B.st === 'roll') {
        B.rollT += dt; roll(g, B, dt);
        const still = Math.hypot(B.cue.vx, B.cue.vy) + Math.hypot(B.ball.vx, B.ball.vy) < 0.02;
        if ((B.ball.in && !B.law) || still || B.rollT > (B.law ? 3 : T.poolSettleS)) {
          B.st = 'done'; B.wait = 1;
          if (B.ball.in || B.law) { B.got++; B.prog = B.got / B.n; g.add(B.tries ? 50 : 100); if (!B.tries && !B.law) g.stats.perfect++; g.emit('potted', { law: B.lawName }); }
          else { B.tries++; g.fails++; g.emit('missed', {}); }
        }
        return;
      }
      B.wait -= dt; if (B.wait > 0) return;
      if (B.got >= B.n) { B.after = 0.3; g.complete(40); } else { BEATS.pool.rack(g, B); g.emit('rack'); }
    },
    shoot(g, B, p) {
      let a = B.a; const off = wrap(B.line - a);
      // help grows with each miss; on the third the shot is simply good
      if (!B.law && FEEL.assist && (Math.abs(off) < T.poolAssistRad * g.window * (1 + B.tries) || B.tries >= 2)) a = B.line;
      if (B.law && FEEL.assist && Math.abs(off) < T.poolAssistRad * 2 * g.window) a = B.line; // so that the wrongness shows
      B.sure = !B.law && a === B.line; B.a = a; const v = T.poolMaxMps * (0.45 + 0.55 * p);
      B.cue.vx = Math.cos(a) * v; B.cue.vy = Math.sin(a) * v; B.st = 'roll'; B.power = p;
      g.emit('strike', { p });
    },
    bot(g, B, I, dt) { if (B.st === 'aim' && B.t > 0.5) { const off = B.line - B.a; if (Math.abs(off) > 0.01) I.mx = clamp(-off * 12, -1, 1); else I.actP = I.act = true; } },
  },

  // Haul each string tight and make it fast as the needle crosses the mark.
  zither: {
    mode: 'play',
    init(g, B) { B.n = B.b.n || 4; B.got = 0; B.x = -1; B.dir = 1; B.verb = 'Make fast'; B.band = T.zitherBand * g.window; B.miss = 0; B.cool = 0.4; B.at = 0.2; },
    step(g, B, dt, I) {
      B.cool -= dt;
      B.x += B.dir * T.zitherSweepPerS * (1 + B.got * 0.12) * Math.min(1.3, g.pressure) * 1.6 * dt;
      if (Math.abs(B.x) > 1) { B.x = clamp(B.x, -1, 1); B.dir *= -1; }
      const off = Math.abs(B.x - B.at);
      if (I.actP) B.q = FEEL.buffer ? T.qteBufferS * 0.5 : dt; else B.q = (B.q || 0) - dt;
      const press = (B.q > 0 && B.cool <= 0) || (g.autoAct && off < 0.05 && B.cool <= 0);
      if (!press) return;
      if (off < B.band) {
        const perfect = off < T.zitherPerfect * g.window; if (perfect) g.stats.perfect++;
        B.got++; B.prog = B.got / B.n; B.q = 0; B.cool = 0.5; g.add(perfect ? 60 : 35);
        g.emit('pluck', { n: B.got, perfect });
        B.at = [0.2, -0.35, 0.45, -0.1, 0.3][B.got % 5];
        if (B.got >= B.n) { B.after = 0.8; g.complete(60); }
      } else if (B.q <= dt) { B.q = 0; B.miss++; B.cool = 0.35; B.band = Math.min(0.4, B.band * 1.15); g.emit('slack'); }
    },
    bot(g, B, I) { if (B.cool <= 0 && Math.abs(B.x - B.at) < 0.04) I.actP = true; },
  },

  // Experiments with gravitating bodies.
  orbit: {
    mode: 'play',
    init(g, B) {
      B.kind = B.b.kind || 'three'; const D = ORBIT[B.kind] || ORBIT.three;
      B.verb = D.verb; B.watch = D.watch || T.orbitWatchS; B.st = 'set'; B.w = 0; B.cur = { x: 0, y: 0 }; B.pts = []; B.sys = []; B.got = 0; B.n = B.b.n || 1; B.tgt = g.L.spots.orbit || null;
      if (B.kind === 'dream') B.sys = [O.pair(0.4)];
      if (B.kind === 'chaos') B.sys = [O.randomTrio(12)];
      if (B.kind === 'evolve') BEATS.orbit.breed(g, B);
      if (B.kind === 'fit') { B.fit = 0.15; B.want = 0.68; B.seen = fitPath(B.want, 24); B.path = fitPath(B.fit); B.lock = 0; B.band = T.orbitFitBand * g.window; }
      if (B.kind === 'rip') { B.sys = [{ b: [0, 1, 2].map(() => ({ x: 0, y: 0, m: 1, trail: [] })) }]; B.tear = 0; BEATS.orbit.sweep(B, 0); }
      if (B.kind === 'three') { B.n = 3; B.cur = { x: -0.5, y: -0.2 }; }
    },
    // three suns in a line, sweeping past the planet at the origin
    sweep(B, u) {
      B.sys[0].b.forEach((b, i) => {
        const s = -1.9 + u * 4.6 - i * 0.42; b.x = s; b.y = 0.42 + s * s * 0.12;
        if (u > 0) { b.trail.push(b.x, b.y); if (b.trail.length > 160) b.trail.splice(0, 2); }
      });
    },
    breed(g, B) {
      B.cands = candidates(B.got + 3); B.sys = B.cands.map(c => c.S); B.sel = 1; B.w = 0;
      B.best = B.cands.reduce((a, c, i) => (c.life > B.cands[a].life ? i : a), 0);
    },
    go(g, B) { B.st = 'watch'; B.w = 0; B.verb = ''; g.emit('orbit', { kind: B.kind }); },
    step(g, B, dt, I) {
      const auto = g.autoAct && B.t > 1.2 + B.got;
      if (B.st === 'watch') {
        B.w += dt; B.prog = clamp(B.w / B.watch, 0, 1);
        if (B.kind === 'rip') BEATS.orbit.sweep(B, B.prog);
        else for (const S of B.sys) O.advance(S, dt * 0.72);
        if (B.kind === 'rip') { const was = B.tear; B.tear = clamp((B.prog - 0.38) / 0.5, 0, 1); if (!was && B.tear) g.emit('tear'); }
        if (B.kind === 'chaos') { const [a, b] = B.sys; B.gap = Math.hypot(a.b[0].x - b.b[0].x, a.b[0].y - b.b[0].y); }
        if (B.w >= B.watch || (I.actP && B.w > 3)) { B.after = 0.4; g.complete(100); }
        return;
      }
      switch (B.kind) {
        case 'three': {
          const spots = [[-0.55, -0.25], [0.55, -0.15], [0.05, 0.55]];
          B.cur.x = clamp(B.cur.x + I.mx * dt, -0.9, 0.9); B.cur.y = clamp(B.cur.y + I.mz * dt, -0.9, 0.9);
          if (I.aim) { B.cur.x = clamp(I.aim.x, -0.9, 0.9); B.cur.y = clamp(I.aim.y, -0.9, 0.9); }
          const tapped = I.aim?.up;
          if (I.actP || tapped || auto) {
            let p = auto ? spots[B.got] : [B.cur.x, B.cur.y];
            // suns keep a little apart
            for (const q of B.pts) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 0.4) p = d < 0.05 ? spots.find(s => B.pts.every(o => Math.hypot(o[0] - s[0], o[1] - s[1]) > 0.4)) || [0, -0.7] : [q[0] + (p[0] - q[0]) / d * 0.4, q[1] + (p[1] - q[1]) / d * 0.4]; }
            B.pts.push(p); B.got++; B.prog = B.got / 3; g.emit('placed', { n: B.got });
            if (B.got >= 3) { B.sys = [O.trio(B.pts, 3)]; BEATS.orbit.go(g, B); }
            else B.cur = { x: spots[B.got][0], y: spots[B.got][1] };
          }
          break;
        }
        case 'dream':
          O.advance(B.sys[0], dt * 0.8);
          if (I.actP || I.aim?.up || (g.autoAct && B.t > 2.5)) {
            const S = B.sys[0], x = I.aim?.up ? clamp(I.aim.x, -0.9, 0.9) : 0.1, y = I.aim?.up ? clamp(I.aim.y, -0.9, 0.9) : 0.75, d = Math.max(0.6, Math.hypot(x, y)), l = Math.hypot(x, y) || 1;
            B.sys = [O.system([...S.b.map(({ x, y, vx, vy, m }) => ({ x, y, vx, vy, m })), { x: x / l * d, y: y / l * d, vx: -y / l * 0.7, vy: x / l * 0.7, m: 0.9 }], 0.05)];
            BEATS.orbit.go(g, B);
          }
          break;
        case 'chaos':
          if (I.actP || I.aim?.up || auto) { const C = O.clone(B.sys[0]); C.b[0].x += 0.004; B.sys = [O.clone(B.sys[0]), O.clone(C)]; BEATS.orbit.go(g, B); }
          break;
        case 'rip':
          if (I.actP || I.aim?.up || auto) BEATS.orbit.go(g, B);
          break;
        case 'evolve': {
          B.w += dt;
          for (const S of B.sys) O.advance(S, dt * 1.6, 160);
          const dir = Math.abs(I.mx) > 0.5 ? Math.sign(I.mx) : 0;
          if (dir && !B.held) { B.sel = (B.sel + dir + 3) % 3; g.emit('key', { d: B.sel }); }
          B.held = !!dir;
          if (I.aim?.up) { const i = clamp(Math.floor((I.aim.x + 1) * 1.5), 0, 2); if (i === B.sel && B.picked) BEATS.orbit.choose(g, B, i); else { B.sel = i; B.picked = true; g.emit('key', { d: i }); } }
          if (I.actP) BEATS.orbit.choose(g, B, B.sel);
          else if (g.autoAct && B.w > 3) { B.sel = B.best; BEATS.orbit.choose(g, B, B.best); }
          break;
        }
        case 'fit': {
          let mv = I.mx; if (g.autoAct) mv = clamp((B.want - B.fit) * 8, -1, 1);
          const near = Math.abs(B.want - B.fit) < B.band * 2;
          B.fit += mv * T.orbitFitSpeed * (near ? 0.5 : 1) * dt;
          if (I.aim) B.fit += I.aim.dx * 0.7;
          B.fit = clamp(B.fit, 0, 1);
          const was = B.in; B.in = Math.abs(B.want - B.fit) < B.band;
          if (B.in) { if (!was) g.emit('lock'); B.fit = damp(B.fit, B.want, 3, dt); B.lock += dt / T.orbitLockS; } else B.lock = Math.max(0, B.lock - dt);
          B.path = fitPath(B.fit); B.prog = clamp(B.lock, 0, 1);
          if (B.lock >= 1) { g.emit('tuned', { n: 1, kind: 'fit' }); BEATS.orbit.go(g, B); }
          break;
        }
      }
    },
    choose(g, B, i) {
      if (B.kind !== 'evolve' || !B.cands[i] || B.w < 0.5) return false;
      // any survivor will do; the longest-lived scores best
      const c = B.cands[i], good = i === B.best;
      if (c.life < 2.5 && B.w > c.life / 1.6 && !B.warned) { B.warned = true; g.emit('wrong', { why: 'That system has already flown apart' }); return true; }
      B.warned = false; B.picked = false; B.got++; B.prog = B.got / B.n; if (good) g.stats.perfect++;
      g.add(good ? 60 : 30, good ? 'Fittest orbit' : ''); g.emit('bred', { n: B.got, good });
      if (B.got >= B.n) { B.after = 0.6; g.complete(60); } else BEATS.orbit.breed(g, B);
      return true;
    },
    bot(g, B, I, dt, bot) {
      if (B.st !== 'set') return;
      if (B.kind === 'fit') { I.mx = clamp((B.want - B.fit) * 10, -1, 1); return; }
      if (B.kind === 'evolve') { if (B.w > 2.5) g.choose(B.best); return; }
      if (B.t > 1 && bot.cd <= 0) { bot.cd = Math.max(0.5, bot.o.gap); I.actP = true; }
    },
  },

  // ---------------------------------------------------------------- rides
  drive: {
    mode: 'drive',
    init(g, B) {
      B.s = 0; B.len = T.driveLenM; B.x = 0; B.v = 10; B.hp = T.hpMax; B.mercy = 0; B.obs = [];
      const R = rng(77);
      for (let s = 120; s < B.len - 60; s += R.range(38, 60)) {
        const lane = R.int(-1, 1); B.obs.push({ s, x: lane * 4 + R.range(-0.5, 0.5), kind: R.pick(['car', 'van', 'lorry', 'car']), hit: false, a: R.range(-0.04, 0.04) });
        if (s > 400 && R() < 0.4) B.obs.push({ s: s + 6, x: (lane === 0 ? 1 : 0) * 4, kind: 'car', hit: false, a: 0 });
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
          if (B.mercy <= 0) { const n = T.driveHit * g.pressure; B.hp = Math.max(0, B.hp - n); B.mercy = FEEL.mercy ? T.mercyS : 0; g.emit('hurt', { n, o }); g.hitStop(); if (B.hp <= 0) return g.fail('The Santana won\'t take another knock'); }
        } else if (o.s < B.s - 3.2) { o.passed = true; if (Math.abs(o.x - B.x) < 3) { g.stats.perfect++; g.add(25, 'Close call'); } }
      }
      along(g, B.s, B.x); g.p.speed = B.v; B.prog = clamp(B.s / B.len, 0, 1);
      if (B.s >= B.len) g.complete(100 + B.hp);
    },
  },
  fly: {
    mode: 'fly',
    init(g, B) {
      B.kind = B.b.kind || 'signal'; B.n = B.b.n || 5; B.got = 0; B.s = g.flown || 0; B.x = g.flyX || 0; B.y = g.flyY || 0; B.boost = 0;
      const R = rng(B.n * 31);
      B.orbs = Array.from({ length: B.n }, (_, i) => ({ i, s: B.s + 90 + i * T.flyGapM, x: B.n === 1 ? 0 : R.range(-0.7, 0.7) * T.flyHalfM, y: B.n === 1 ? 8 : R.range(-0.5, 0.5) * T.flyHalfM, done: false }));
      BEATS.fly.place(g, B);
    },
    place(g, B) { g.p.x = B.x; g.p.y = B.y; g.p.z = -B.s; g.p.a = Math.PI; g.flown = B.s; g.flyX = B.x; g.flyY = B.y; },
    step(g, B, dt, I) {
      const o = B.orbs.find(o => !o.done);
      let mx = I.mx, my = I.mz;
      if (o && (g.autoAct || (FEEL.assist && !mx && !my && I.act))) { mx = clamp((o.x - B.x) * 0.2, -1, 1); my = clamp((o.y - B.y) * 0.2, -1, 1); }
      B.boost = damp(B.boost, I.act || I.run ? 1 : 0, 4, dt);
      const v = T.flyMps * (1 + B.boost * 0.6);
      B.vx = damp(B.vx || 0, mx * T.flySteerMps, 5, dt); B.vy = damp(B.vy || 0, my * T.flySteerMps, 5, dt);
      B.x = clamp(B.x + B.vx * dt, -T.flyHalfM, T.flyHalfM); B.y = clamp(B.y + B.vy * dt, -T.flyHalfM * 0.7, T.flyHalfM * 0.7);
      B.s += v * dt; g.p.speed = v; BEATS.fly.place(g, B);
      if (!o) { B.endT = (B.endT || 0) + dt; if (B.endT > 0.8) g.complete(100); return; }
      const ds = o.s - B.s, d = Math.hypot(o.x - B.x, o.y - B.y);
      if (ds < 40 && FEEL.assist) { o.x = damp(o.x, B.x, T.aimAssist, dt); o.y = damp(o.y, B.y, T.aimAssist, dt); } // the mark comes to meet the flyer
      if (Math.abs(ds) < 6 && d < T.flyCatchM * g.window) {
        o.done = true; B.got++; B.prog = B.got / B.n; g.add(40); g.emit('orb', { o, n: B.got, kind: B.kind });
      } else if (ds < -6) { o.s = Math.max(...B.orbs.map(q => q.s)) + T.flyGapM; o.s = Math.max(o.s, B.s + 120); B.orbs.push(B.orbs.splice(B.orbs.indexOf(o), 1)[0]); g.emit('orbMiss'); }
    },
    skip(g, b) { g.flown = (g.flown || 0) + 100 + (b.n || 5) * T.flyGapM; g.p.z = -g.flown; g.p.y = 0; g.p.x = 0; },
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
