// Rules of the shared cove: who is here, live insult duels, hint bottles and news.
// The realtime hub runs this for live players; the browser runs the same code for local rogues.
import { COVE as C } from './tuning.js';

export const CMD = { none: 0, invite: 1, accept: 2, decline: 3, pick: 4, yield: 5, bottle: 6, thank: 7, deed: 8 };
// sore spot of each insult; mirrors insults.js (checked by a unit test)
export const SORE = [2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2];

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const KEYS = ['r', 'x', 'y', 'd', 'a', 'p', 'g', 'k', 'n', 'c'];
export const MAX_CMD = 8;

// r room, x/y stage px, d facing, a pose, p progress, g step wanted (-1 none), k steps solved,
// n command counter, c [cmd, arg, arg, arg].
export function validPose(s, prev) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.r, 0, C.rooms - 1) || !int(s.x, 0, 1600) || !int(s.y, 0, 900) || !int(s.d, 0, 1) || !int(s.a, 0, 7) ||
    !int(s.p, 0, 20) || !int(s.g, -1, C.puzzles - 1) || !int(s.k, 0, 2 ** C.puzzles - 1) || !int(s.n, prev?.n ?? 0, 1e9)) return false;
  if (!Array.isArray(s.c) || s.c.length !== 4 || !int(s.c[0], 0, MAX_CMD) || !s.c.slice(1).every(v => int(v, 0, 1e9))) return false;
  if (prev && s.n === prev.n && s.c.some((v, i) => v !== prev.c[i])) return false;
  return true;
}
export const validEmote = (e, prev) => !!e && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 &&
  int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.e, 0, C.emotes - 1);

function rand(w) { // mulberry32 kept in the world so the reducer stays deterministic
  w.seed = (w.seed + 0x6d2b79f5) >>> 0;
  let t = w.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function draw(w, pool, n) {
  const a = [...pool], out = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(rand(w) * a.length), 1)[0]);
  return out;
}
const ALL = Array.from({ length: C.deck }, (_, i) => i);

export function initial(seed = 1) {
  return { seed: seed >>> 0, seq: 0, players: [], invites: [], duels: [], bottles: [], feed: [], cheer: 0 };
}
const find = (w, id) => w.players.find(p => p.id === id);
const busy = (w, id) => w.duels.some(d => d.phase !== 'done' && d.p.includes(id));
export const duelOf = (w, id) => w?.duels.findLast(d => d.p.includes(id));

function news(w, kind, a, b = 0, v = 0) {
  w.feed.push({ n: ++w.seq, kind, a, b, v });
  if (w.feed.length > C.feed) w.feed.shift();
}

export function presence(w, seats, now) {
  for (const p of w.players) if (!seats.some(s => s.seatId === p.id)) drop(w, p.id, now);
  w.players = w.players.filter(p => seats.some(s => s.seatId === p.id));
  for (const { seatId, online } of seats) {
    let p = find(w, seatId);
    if (!p) {
      let look = 0;
      while (w.players.some(q => q.look === look)) look++;
      w.players.push(p = { id: seatId, look, online, ack: 0, wins: 0, losses: 0, thanks: 0, sent: 0, last: 0, deeds: 0 });
    }
    p.online = online;
  }
}

function drop(w, id, now) {
  w.invites = w.invites.filter(i => i.from !== id && i.to !== id);
  for (const d of w.duels) if (d.phase !== 'done' && d.p.includes(id)) finish(w, d, 1 - d.p.indexOf(id), now, 'left');
}

function startDuel(w, a, b, now) {
  w.invites = w.invites.filter(i => ![i.from, i.to].some(x => x === a || x === b));
  w.duels = w.duels.filter(d => !(d.phase === 'done' && d.p.some(x => x === a || x === b)));
  const sore = draw(w, [0, 1, 2], 2);
  const d = { id: ++w.seq, p: [a, b], s: [0, 0], sore, att: rand(w) < 0.5 ? 0 : 1, turn: 0, phase: 'intro', until: now + C.introMs,
    opts: [], jab: -1, used: [], last: null, win: -1, why: '' };
  w.duels.push(d);
  while (w.duels.length > C.maxDuels) { const i = w.duels.findIndex(q => q.phase === 'done'); if (i < 0) break; w.duels.splice(i, 1); }
}
function toAttack(w, d, now) {
  let pool = ALL.filter(i => !d.used.includes(i));
  if (pool.length < C.hand) { d.used = []; pool = ALL; }
  // Always offer one jab at the rival's sore spot.
  const sore = d.sore[1 - d.att], hit = draw(w, pool.filter(i => SORE[i] === sore), 1);
  const mild = pool.filter(i => SORE[i] !== sore), fill = draw(w, mild.length >= C.hand ? mild : pool.filter(i => !hit.includes(i)), C.hand - hit.length);
  d.opts = draw(w, [...hit, ...fill], C.hand);
  d.phase = 'attack'; d.jab = -1; d.turn++; d.until = now + C.attackMs;
}
function toAnswer(w, d, jab, now) {
  d.jab = jab; d.used.push(jab);
  d.opts = draw(w, [jab, ...draw(w, ALL.filter(i => i !== jab), C.choices - 1)], C.choices);
  d.phase = 'answer'; d.turn++;
  d.clock = SORE[jab] === d.sore[1 - d.att] ? C.soreAnswerMs : C.answerMs;
  d.until = now + d.clock;
}
function resolve(w, d, choice, now) {
  const ok = choice === d.jab, quick = ok && d.clock - (d.until - now) <= C.quickMs;
  const scorer = ok ? 1 - d.att : d.att;
  d.s[scorer]++;
  d.last = { jab: d.jab, reply: choice, ok, quick, att: d.att, turn: d.turn };
  d.opts = []; d.turn++;
  if (d.s[scorer] >= C.toWin) return finish(w, d, scorer, now, 'won');
  d.phase = 'reveal'; d.until = now + C.revealMs;
  d.att = 1 - d.att; // trade the initiative every exchange
}
function finish(w, d, win, now, why) {
  d.phase = 'done'; d.win = win; d.why = why; d.opts = []; d.until = now + C.doneMs; d.turn++;
  const a = find(w, d.p[win]), b = find(w, d.p[1 - win]);
  if (why === 'left' && d.s[0] + d.s[1] === 0) return;
  if (a) a.wins = Math.min(999, a.wins + 1);
  if (b) b.losses = Math.min(999, b.losses + 1);
  w.cheer = Math.min(9999, w.cheer + 1);
  news(w, 'duel', d.p[win], d.p[1 - win], d.s[win] * 10 + d.s[1 - win]);
}

export function command(w, id, [cmd, x, y, z], now, pose) {
  const me = find(w, id);
  if (!me) return;
  const other = find(w, x);
  switch (cmd) {
    case CMD.invite:
      if (!other || x === id || !other.online || busy(w, id) || busy(w, x)) return;
      if (w.invites.some(i => i.from === x && i.to === id)) return startDuel(w, x, id, now);
      w.invites = w.invites.filter(i => i.from !== id);
      w.invites.push({ from: id, to: x, until: now + C.inviteMs });
      return;
    case CMD.accept:
      if (w.invites.some(i => i.from === x && i.to === id) && other && !busy(w, id) && !busy(w, x)) startDuel(w, x, id, now);
      return;
    case CMD.decline: {
      const had = w.invites.length;
      w.invites = w.invites.filter(i => !(i.from === x && i.to === id) && !(i.from === id && i.to === x));
      if (w.invites.length < had) news(w, 'decline', id, x);
      return;
    }
    case CMD.pick: {
      const d = w.duels.find(q => q.id === x);
      if (!d || d.turn !== y || !d.opts.includes(z)) return;
      const side = d.p.indexOf(id);
      if (d.phase === 'attack' && side === d.att) toAnswer(w, d, z, now);
      else if (d.phase === 'answer' && side === 1 - d.att) resolve(w, d, z, now);
      return;
    }
    case CMD.yield: {
      const d = w.duels.find(q => q.id === x);
      if (d && d.phase !== 'done' && d.p.includes(id)) finish(w, d, 1 - d.p.indexOf(id), now, 'yield');
      return;
    }
    case CMD.bottle: {
      if (!int(x, 0, C.puzzles - 1) || !(pose && pose.k & (1 << x)) || (me.sent && now - me.last < C.bottleGapMs)) return;
      me.sent++; me.last = now;
      w.bottles = w.bottles.filter(b => !(b.from === id && b.step === x));
      w.bottles.push({ id: ++w.seq, from: id, look: me.look, step: x, by: [] });
      if (w.bottles.length > C.maxBottles) w.bottles.shift();
      news(w, 'bottle', id, 0, x);
      return;
    }
    case CMD.thank: {
      const b = w.bottles.find(q => q.id === x);
      if (!b || b.from === id || b.by.includes(id) || b.by.length >= 8) return;
      b.by.push(id);
      const from = find(w, b.from);
      if (from) from.thanks = Math.min(999, from.thanks + 1);
      w.cheer = Math.min(9999, w.cheer + 1);
      news(w, 'thank', id, b.from, b.step);
      return;
    }
    case CMD.deed:
      if (!int(x, 0, C.milestones - 1) || me.deeds & (1 << x)) return;
      me.deeds |= 1 << x;
      w.cheer = Math.min(9999, w.cheer + 1);
      news(w, 'deed', id, 0, x);
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  const p = find(w, seatId);
  if (p && s.n > p.ack) { p.ack = s.n; command(w, seatId, s.c, now, s); }
  return w;
}

export function tick(w, now) {
  let changed = false;
  if (w.invites.some(i => now >= i.until)) { w.invites = w.invites.filter(i => now < i.until); changed = true; }
  for (const d of w.duels) {
    if (now < d.until) continue;
    changed = true;
    if (d.phase === 'intro' || d.phase === 'reveal') toAttack(w, d, now);
    else if (d.phase === 'attack') toAnswer(w, d, d.opts[Math.floor(rand(w) * d.opts.length)], now);
    else if (d.phase === 'answer') resolve(w, d, -1, now);
  }
  if (w.duels.some(d => d.phase === 'done' && now >= d.until)) w.duels = w.duels.filter(d => d.phase !== 'done' || now < d.until);
  return changed;
}
