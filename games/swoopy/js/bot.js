// AI magpies. They read the same arc the player flies and press the same buttons.
import { T, STEP, RACE_SEC } from './tuning.js';
import { CAST, RIVALS } from './cast.js';
import { rng, hash } from './course.js';
import { createRun, step, tap, poop, summon, predict, launchVelocity, threatening } from './sim.js';

export function createBot(seed, skill = 0.7) {
  return { r: rng(seed), skill, wait: 0.4 + (seed % 7) * 0.15, think: 0, greed: 1 + skill * 1.6, poopAt: 6 + (seed % 5), idle: 0, fuse: 0 };
}

const worth = (c, i) => (CAST[c.p.kind].mult ?? 1) * (i + 1) * (c.p.armed || c.p.guard ? 4 : 1) * Math.min(3, c.p.hits + 1);

export function drive(bot, g, dt = STEP) {
  if (g.over || g.transit || g.t < g.groundedUntil) { bot.fuse = 0; return; }
  bot.think -= dt;
  if (bot.think > 0) return;
  const beat = 0.1;
  bot.think = beat;
  const b = g.bird;
  bot.wait -= beat;

  if (g.charged && !bot.fixed && bot.wait < 0.5 && g.people.filter(p => Math.abs(p.x) < 8).length >= 3) summon(g);

  if (g.poops > 0 && g.t > bot.poopAt && !bot.fixed) {
    const fallT = Math.sqrt((2 * Math.max(0.2, b.y - 1.9)) / T.poop.gravityMps2);
    const lx = b.x + b.vx * T.poop.carryRatio * fallT;
    const mark = g.people.find(p => !p.pooped && Math.abs(p.x - p.v * fallT - lx) < 0.35);
    if (mark && (threatening(mark) || CAST[mark.kind].poop || bot.r() < 0.25)) {
      poop(g);
      bot.poopAt = g.t + 6 + bot.r() * 16 * (1.4 - bot.skill) + (1 - bot.skill) * 14;
    }
  }

  if (b.state === 'hover') {
    bot.idle += beat;
    if (bot.fuse > 0) {
      bot.fuse -= beat;
      if (bot.fuse <= 0) { tap(g); bot.idle = 0; }
      return;
    }
    if (bot.wait > 0) return;
    const v = launchVelocity(b);
    const hits = predict(g, { x: b.x, y: b.y, vx: v.vx, vy: v.vy });
    let value = 0, n = 0, risky = false;
    for (const c of hits) {
      if (c.bad) { risky = true; break; }
      value += worth(c, n++);
    }
    const need = Math.max(0.9, bot.greed - bot.idle * 0.4);
    const careless = risky && n === 0 && bot.r() < (1 - bot.skill) * 0.02;
    // Weaker rivals sometimes dive on a hunch and come up empty.
    const hunch = !bot.fixed && !risky && n === 0 && bot.idle > 1 && bot.r() < (1 - bot.skill) ** 2 * 0.08;
    if ((value >= need && (!risky || n >= 2)) || careless || hunch || (bot.idle > 6 && !risky)) {
      // Reaction lag: the gap between spotting a line and committing to it.
      bot.fuse = 0.01 + bot.r() * (1.05 - bot.skill) * 1.1;
      bot.blind = !bot.fixed && (careless || bot.r() > 0.5 + bot.skill * 0.5);
      bot.wait = 0.2 + (1.1 - bot.skill) ** 1.5 * (1.2 + bot.r() * 4.5);
    }
    return;
  }
  if (b.state === 'swoop' && !b.pulled && !bot.blind && b.y < 4.5) {
    const ahead = predict(g, b, 0.3);
    if (ahead.length && ahead[0].bad) tap(g);
  }
}

// A rival's whole race, recorded once so every client replays the same flight.
const SAMPLE = 4; // ticks per sample (30 Hz)
const tapes = new Map();
export function botTape(seed, i) {
  const key = `${seed}:${i}`;
  if (tapes.has(key)) return tapes.get(key);
  const skill = [0.45, 0.22, 0.03, 0.35][i % 4];
  const g = createRun({ mode: 'race', seed, side: i % 2 ? 1 : -1 });
  const bot = createBot(hash(seed, i, 5), skill);
  const n = Math.ceil((RACE_SEC / STEP) / SAMPLE) + 2;
  const xs = new Float32Array(n), ys = new Float32Array(n), sc = new Int32Array(n), st = new Uint8Array(n);
  const marks = [];
  let k = 0;
  const rec = () => {
    xs[k] = g.bird.x; ys[k] = g.bird.y; sc[k] = g.score;
    st[k] = (g.bird.dir > 0 ? 1 : 0) | (g.bird.state === 'swoop' ? 2 : 0) | (g.t < g.groundedUntil ? 4 : 0);
    k++;
  };
  rec();
  while (!g.over && k < n) {
    drive(bot, g);
    step(g);
    for (const e of g.events) if (e.type === 'hit' || e.type === 'hurt' || e.type === 'cassowary') marks.push({ t: e.t, type: e.type, id: e.id, dir: e.dir });
    g.events.length = 0;
    if (g.tick % SAMPLE === 0) rec();
  }
  const tape = { name: RIVALS[(hash(seed, 3) + i) % RIVALS.length].name, color: RIVALS[i % RIVALS.length].color, xs, ys, sc, st, n: k, marks, final: g.score, swoops: g.swoops };
  if (tapes.size > 12) tapes.clear();
  tapes.set(key, tape);
  return tape;
}

export function sampleTape(tape, t, out = {}) {
  const f = Math.max(0, Math.min(tape.n - 1, t / (STEP * SAMPLE)));
  const i = Math.floor(f), j = Math.min(tape.n - 1, i + 1), u = f - i;
  out.x = tape.xs[i] + (tape.xs[j] - tape.xs[i]) * u;
  out.y = tape.ys[i] + (tape.ys[j] - tape.ys[i]) * u;
  out.score = t >= RACE_SEC ? tape.final : tape.sc[i];
  out.dir = tape.st[i] & 1 ? 1 : -1;
  out.swoop = !!(tape.st[i] & 2);
  out.down = !!(tape.st[i] & 4);
  out.vy = (tape.ys[j] - tape.ys[i]) / (STEP * SAMPLE);
  return out;
}
