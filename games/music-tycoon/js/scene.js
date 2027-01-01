// Rules of the shared music scene: a live chart, hype, guest features, a common
// trend and co-op festivals. The realtime hub runs this for live players and the
// browser runs the same code offline. Computer acts fill empty spots either way.
import { S } from './tuning.js';

export const LIMITS = { genres: 14, themes: 28, acts: 32, looks: 4096, fx: 2 ** 17 - 1 };
export const CMD = { none: 0, release: 1, hype: 2, enter: 3 };
export const PAY = { hyped: 1, featured: 2, fest: 3, crown: 4 };
export const PAY_NAMES = ['', 'hyped', 'featured', 'fest', 'crown'];
export const FEED = { join: 1, release: 2, hype: 3, feature: 4, fest: 5, festWon: 6, festLost: 7, crown: 8, trend: 9 };
const BOT = 1e6;

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const KEYS = ['a', 'l', 'e', 't', 'w', 'g', 'o', 'n', 'c'];
// song on the wire: [genre, theme, seed, score 0..100, title, era, mix, fx, fusion+1]
const SONG = [LIMITS.genres - 1, LIMITS.themes - 1, 65535, 100, 5, 5, 255, LIMITS.fx, LIMITS.genres];
export const validSong = a => Array.isArray(a) && a.length === SONG.length && a.every((v, i) => int(v, 0, SONG[i]));

// a act name, l look, e era, t studio, w activity, g genre in progress+1, o open to features,
// n command counter, c command.
export function validState(s, prev) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.a, 0, LIMITS.acts - 1) || !int(s.l, 0, LIMITS.looks - 1) || !int(s.e, 0, 5) || !int(s.t, 0, 3) || !int(s.w, 0, 7) ||
    !int(s.g, 0, LIMITS.genres) || !int(s.o, 0, 1) || !int(s.n, prev?.n ?? 0, 1e9) || !Array.isArray(s.c)) return false;
  const [k, ...rest] = s.c;
  if (k === CMD.none) { if (rest.length) return false; }
  else if (k === CMD.hype) { if (rest.length !== 1 || !int(rest[0], 1, 1e9)) return false; }
  else if (k === CMD.release || k === CMD.enter) { if (rest.length !== 10 || !int(rest[9], 0, 2e6) || !validSong(rest.slice(0, 9))) return false; }
  else return false;
  if (prev && s.n === prev.n && (s.c.length !== prev.c.length || s.c.some((v, i) => v !== prev.c[i]))) return false;
  return true;
}

function rand(w) {
  w.seed = (w.seed + 0x6d2b79f5) >>> 0;
  let t = w.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (w, a, b) => a + Math.floor(rand(w) * (b - a + 1));
const pick = (w, a) => a[Math.floor(rand(w) * a.length)];
// Year each genre appears, as an era index, so bots stay plausible. Mirrors data.js.
const GENRE_ERA = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2];

export function initial(seed = 1) {
  return { seed: seed >>> 0, seq: 0, now: 0, step: 0, acts: [], chart: [], trend: { g: 0, until: 0 }, fest: null, festN: 0, pay: [], feed: [], decayAt: 0, crown: { n: 0, since: 0, paid: 0 }, botN: 0 };
}
export const find = (w, id) => w?.acts.find(a => a.id === id);
const humans = w => w.acts.filter(a => !a.bot);

function news(w, k, a = 0, b = 0, v = 0) {
  const A = find(w, a), B = find(w, b);
  w.feed.push({ n: ++w.seq, k, a, b, v, an: A ? A.a : -1, bn: B ? B.a : -1 });
  if (w.feed.length > S.feed) w.feed.shift();
}
function pay(w, to, k, v, from = 0) {
  const a = find(w, to);
  if (!a || a.bot) return;
  w.pay.push({ n: ++w.seq, to, k, v, from: find(w, from)?.a ?? -1 });
  if (w.pay.length > S.ledger) w.pay.shift();
}
function freeName(w, want) {
  for (let i = 0; i < LIMITS.acts; i++) { const n = (want + i) % LIMITS.acts; if (!w.acts.some(a => a.a === n)) return n; }
  return want;
}
const blank = (id, bot) => ({ id, bot, on: true, a: -1, l: 0, e: 0, t: 0, w: 0, g: 0, o: 1, ack: 0, relAt: 0, hypeAt: 0, featAt: 0, crowns: 0, next: 0, hn: 0, entered: 0 });

function botSong(w, b) {
  const pool = GENRE_ERA.map((e, i) => i).filter(i => GENRE_ERA[i] <= b.e);
  const g = pool.includes(w.trend.g) && rand(w) < 0.35 ? w.trend.g : pick(w, pool);
  const t = w.fest && w.fest.st === 0 && rand(w) < 0.4 ? pick(w, w.fest.th) : ri(w, 0, LIMITS.themes - 1);
  return [g, t, ri(w, 0, 65535), ri(w, 52, 90), ri(w, 0, 5), b.e, ri(w, 0, 255), 0, 0];
}
function addBot(w, now) {
  const h = humans(w).find(a => a.a >= 0);
  const b = blank(BOT + ++w.botN, 1);
  b.a = freeName(w, ri(w, 0, LIMITS.acts - 1)); b.l = ri(w, 0, LIMITS.looks - 1);
  b.e = h ? h.e : 0; b.t = h ? h.t : 0;
  b.next = now + ri(w, ...S.botReleaseMs) * (0.3 + rand(w) * 0.7);
  b.hn = now + ri(w, ...S.botHypeMs);
  b.w = 1; b.g = 1 + ri(w, 0, 5);
  w.acts.push(b);
  return b;
}
function fill(w, now) {
  if (!humans(w).some(a => a.a >= 0)) return;
  let bots = w.acts.filter(a => a.bot);
  const want = Math.max(0, S.fill - humans(w).length);
  while (bots.length > want) { const b = bots.pop(); w.acts.splice(w.acts.indexOf(b), 1); }
  while (bots.length < want) { const b = addBot(w, now); bots.push(b); enter(w, b, botSong(w, b), 0, now, true, ri(w, 4, 22)); }
}

export function presence(w, seats, now) {
  w.now = now;
  if (!w.trend.until) { w.trend = { g: ri(w, 0, 5), until: now + S.trendMs }; w.decayAt = now + S.decayEveryMs; w.step = 0; startFest(w, now); }
  w.acts = w.acts.filter(a => a.bot || seats.some(s => s.seatId === a.id));
  for (const { seatId, online } of seats) {
    let a = find(w, seatId);
    if (!a) w.acts.push(a = blank(seatId, 0));
    a.on = !!online;
  }
  fill(w, now);
}

// People contribute far more than computer acts, so the goal grows with each one present.
const festGoal = w => S.festGoal + S.festGoalPerHuman * Math.max(0, humans(w).length - 1);
function startFest(w, now) {
  const th = [];
  // Always include one starter theme so newcomers can join in.
  th.push(pick(w, [0, 1, 2, 3, 4, 8]));
  while (th.length < 3) { const t = ri(w, 0, LIMITS.themes - 1); if (!th.includes(t)) th.push(t); }
  w.fest = { n: ++w.festN, name: ri(w, 0, 7), th, meter: 0, goal: festGoal(w), until: now + S.festMs, st: 0, by: [] };
  news(w, FEED.fest, 0, 0, w.fest.name);
}
function contribute(w, id, v, now) {
  const f = w.fest;
  if (!f || f.st !== 0) return;
  f.goal = Math.max(f.goal, festGoal(w));
  let row = f.by.find(r => r[0] === id);
  if (!row) { if (f.by.length >= 12) f.by.shift(); f.by.push(row = [id, 0]); }
  row[1] = Math.min(999, row[1] + v);
  f.meter = Math.min(f.goal, f.meter + v);
  if (f.meter >= f.goal) {
    f.st = 1; f.until = now + S.festBreakMs;
    for (const [who, amt] of f.by) pay(w, who, PAY.fest, Math.min(10, 1 + Math.floor(amt / 10)));
    news(w, FEED.festWon, 0, 0, f.name);
  }
}
const order = w => w.chart.sort((x, y) => y.heat - x.heat || x.n - y.n);

function enter(w, a, song, featId, now, quiet, age = 0) {
  let heat = 20 + song[3] * 0.8 - age;
  if (song[0] === w.trend.g || song[8] - 1 === w.trend.g) heat += S.trendHeat;
  let feat = null;
  if (!quiet && featId) {
    const f = find(w, featId);
    if (f && f !== a && f.on && f.o && f.a >= 0 && now >= a.featAt) {
      feat = f; a.featAt = now + S.featureGapMs; heat += S.featureHeat;
      pay(w, f.id, PAY.featured, 1, a.id);
    }
  }
  // One charting song per act keeps the board varied.
  w.chart = w.chart.filter(e => e.by !== a.id);
  const e = { n: ++w.seq, by: a.id, an: a.a, bot: a.bot, fn: feat ? feat.a : -1, s: song.slice(0, 9), heat: Math.round(Math.max(5, heat)), at: now, hy: [] };
  w.chart.push(e);
  order(w);
  if (w.chart.length > S.chartMax) w.chart.length = S.chartMax;
  if (!quiet) {
    news(w, feat ? FEED.feature : FEED.release, a.id, feat ? feat.id : 0, e.n);
    const onTheme = w.fest && w.fest.th.includes(song[1]);
    contribute(w, a.id, Math.round((S.festPerRelease * (0.5 + song[3] / 100) + (onTheme ? S.festThemeBonus : 0)) * (a.bot ? S.botFestShare : 1)), now);
    if (feat && !a.bot) contribute(w, feat.id, 10, now);
  }
  return e;
}
function hype(w, a, n, now) {
  const e = w.chart.find(x => x.n === n);
  if (!e || e.by === a.id || e.hy.includes(a.id) || e.hy.length >= S.hypeMaxPerEntry || now < a.hypeAt) return false;
  a.hypeAt = now + S.hypeGapMs;
  e.hy.push(a.id);
  e.heat = Math.min(200, e.heat + S.hypeHeat);
  order(w);
  pay(w, e.by, PAY.hyped, 1, a.id);
  if (!a.bot || !e.bot) news(w, FEED.hype, a.id, e.by, e.n);
  const last = w.feed[w.feed.length - 1];
  if (last && last.k === FEED.hype && last.v === e.n) last.bn = e.an;
  if (!a.bot) contribute(w, a.id, S.festPerHype, now);
  return true;
}

export function reduce(w, s, prev, { seatId, now }) {
  const a = find(w, seatId);
  if (!a) return w;
  w.now = now;
  if (a.a < 0) {
    // A newcomer keeps their chosen name; a bot using it picks another.
    const clash = w.acts.find(o => o !== a && o.a === s.a);
    if (clash?.bot) { clash.a = -1; a.a = s.a; clash.a = freeName(w, s.a + 1); for (const e of w.chart) if (e.by === clash.id) e.an = clash.a; }
    else a.a = freeName(w, s.a);
    Object.assign(a, { l: s.l, e: s.e, t: s.t });
    // Coming back from a pause shouldn't announce the same act twice.
    if (!w.feed.some(f => f.k === FEED.join && f.an === a.a)) news(w, FEED.join, a.id);
    fill(w, now);
  }
  Object.assign(a, { l: s.l, e: s.e, t: s.t, w: s.w, g: s.g, o: s.o });
  if (!prev) { a.ack = s.n; return w; } // baseline: never replay an old command
  if (s.n <= a.ack) return w;
  a.ack = s.n;
  const [k, ...rest] = s.c;
  if (k === CMD.hype) hype(w, a, rest[0], now);
  else if (k === CMD.release && now >= a.relAt) { a.relAt = now + S.releaseGapMs; a.entered = 1; enter(w, a, rest, rest[9], now, false); }
  else if (k === CMD.enter && !a.entered) {
    a.entered = 1;
    // After a pause, take back the song (and festival share) left behind under the old seat.
    const old = w.chart.find(e => !e.bot && e.an === a.a && !find(w, e.by) && e.s.every((v, i) => v === rest[i]));
    if (!old) { enter(w, a, rest, 0, now, true, 10); return w; }
    const row = w.fest?.by.find(r => r[0] === old.by);
    if (row && !w.fest.by.some(r => r[0] === a.id)) row[0] = a.id;
    old.by = a.id;
  }
  return w;
}

export function tick(w, now) {
  let changed = false;
  w.now = now;
  if (now >= w.trend.until) {
    const eras = humans(w).filter(a => a.a >= 0).map(a => a.e);
    const era = eras.length ? Math.min(...eras) : 0;
    const pool = GENRE_ERA.map((_, i) => i).filter(i => GENRE_ERA[i] <= era && i !== w.trend.g);
    w.trend = { g: pick(w, pool), until: now + S.trendMs };
    news(w, FEED.trend, 0, 0, w.trend.g);
    changed = true;
  }
  if (w.fest && now >= w.fest.until) {
    if (w.fest.st === 0) { w.fest.st = 2; w.fest.until = now + S.festBreakMs; news(w, FEED.festLost, 0, 0, w.fest.name); }
    else startFest(w, now);
    changed = true;
  }
  if (now >= w.decayAt) {
    w.decayAt = now + S.decayEveryMs;
    w.step = (w.step + 1) % 1000;
    const d = Math.floor(S.decayPerStep * (w.step + 1)) - Math.floor(S.decayPerStep * w.step);
    for (const e of w.chart) e.heat -= d;
    w.chart = w.chart.filter(e => e.heat > 5 && now - e.at < S.entryLifeMs);
    changed = true;
  }
  for (const b of w.acts) {
    if (!b.bot) continue;
    if (now >= b.next) {
      b.next = now + ri(w, ...S.botReleaseMs);
      const h = humans(w).find(a => a.a >= 0);
      if (h) { b.e = h.e; b.t = Math.max(0, Math.min(3, h.t + ri(w, -1, 0))); }
      const guests = w.acts.filter(o => o !== b && o.on && o.o && o.a >= 0);
      const guest = guests.length && rand(w) < 0.18 ? pick(w, guests).id : 0;
      enter(w, b, botSong(w, b), guest, now, false);
      b.g = 1 + ri(w, 0, 5);
      changed = true;
    } else {
      const left = b.next - now, st = left > 24000 ? 1 : left > 12000 ? 2 : 3;
      if (b.w !== st) { b.w = st; changed = true; }
    }
    if (now >= b.hn) {
      b.hn = now + ri(w, ...S.botHypeMs);
      const opts = w.chart.filter(e => e.by !== b.id && !e.hy.includes(b.id));
      const human = opts.filter(e => !e.bot);
      const target = human.length && rand(w) < 0.6 ? pick(w, human) : opts.length ? pick(w, opts) : null;
      if (target && hype(w, b, target.n, now)) changed = true;
    }
  }
  // Holding number one for a while earns a crown, once per song.
  const top = w.chart[0];
  if (top && top.n !== w.crown.n) w.crown = { n: top.n, since: now, paid: 0 };
  else if (top && !w.crown.paid && now - w.crown.since >= S.crownHoldMs) {
    w.crown.paid = 1;
    const a = find(w, top.by);
    if (a && !top.crowned) { top.crowned = 1; a.crowns = Math.min(999, a.crowns + 1); pay(w, a.id, PAY.crown, 1); if (!a.bot) news(w, FEED.crown, a.id, 0, top.n); changed = true; }
  }
  return changed;
}
