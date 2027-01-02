// TempleOS: up to eight pilgrims share one temple. Each browser moves its own
// pilgrim. The hub owns the shared altar fire, the oracle's recent words and
// the live tic-tac-toe table. Keep limits in step with games/templeos/core/save.js.

export const SEATS = 8;
export const PROGRAMS = 50;
export const FIRE_GOAL = 60;
export const BLAZE_MS = 15_000;
export const GIFT_GAP_MS = 400;
export const TABLE_RESET_MS = 3_500;
export const TTT = 45; // index of TicTacToe + 1
const MAX = 1_000_000, MAX_POINTS = 50 * 210;
const TRACKS = { shell: 16, oracle: 8, library: 32, demos: 48, jukebox: 96, psalmody: 32, files: 64, egypt: 8 };
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = b => { for (const [x, y, z] of LINES) if (b[x] && b[x] === b[y] && b[x] === b[z]) return b[x]; return b.every(Boolean) ? 3 : 0; };
const table = () => ({ s: [0, 0], b: Array(9).fill(0), t: 1, w: 0, at: 0, r: 0 });
const clear = t => { t.b = Array(9).fill(0); t.w = 0; t.at = 0; t.t = 1; t.r = (t.r + 1) % MAX; };

// g: program + 1 (0 = temple)   p: x, y, z in decimetres and yaw in centiradians
// f: flags (1 waving, 2 in the air)   n: seals held   pr: progress percent
// o: offerings made   q: words asked   w: latest three words   m: [move number, cell, round]   j: at the table
export function templeos(exact, integer) {
  const ints = (v, n, lo, hi) => Array.isArray(v) && v.length === n && v.every(x => integer(x, lo, hi));
  const up = (s, prev, k) => integer(s[k], prev ? prev[k] : 0, MAX);
  const validate = (s, prev) => exact(s, 'g', 'p', 'f', 'n', 'pr', 'o', 'q', 'w', 'm', 'j') &&
    integer(s.g, 0, PROGRAMS) && ints(s.p, 4, -100_000, 100_000) && integer(s.f, 0, 3) && integer(s.n, 0, PROGRAMS) && integer(s.pr, 0, 100) &&
    up(s, prev, 'o') && up(s, prev, 'q') && ints(s.w, 3, 0, 65_535) && ints(s.m, 3, 0, MAX) && s.m[1] <= 8 && integer(s.j, 0, 1);

  function feed(w, amount, now) {
    if (w.until > now) return;
    w.fire = Math.min(FIRE_GOAL, w.fire + amount);
    if (w.fire >= FIRE_GOAL) { w.blazes = Math.min(MAX, w.blazes + 1); w.until = now + BLAZE_MS; }
  }
  function unseat(t, id) { const i = t.s.indexOf(id); if (i >= 0) { t.s[i] = 0; clear(t); } }

  const shared = {
    initial: seed => ({ seed: seed >>> 0, fire: 0, blazes: 0, until: 0, words: [], wn: 0, last: {}, ttt: table() }),
    presence(w, seats) {
      const here = new Set(seats.filter(s => s.online).map(s => s.seatId)), all = new Set(seats.map(s => String(s.seatId)));
      for (const id of w.ttt.s) if (id && !here.has(id)) unseat(w.ttt, id);
      for (const k of Object.keys(w.last)) if (!all.has(k)) delete w.last[k];
    },
    tick(w, now) {
      let ch = false;
      if (w.until && now >= w.until) { w.until = 0; w.fire = 0; ch = true; }
      if (w.ttt.w && now >= w.ttt.at + TABLE_RESET_MS) { clear(w.ttt); ch = true; }
      return ch;
    },
    reduce(w, s, prev, { seatId, now }) {
      const L = w.last[seatId] ||= { o: 0, q: 0 };
      if (prev) { // the first sample only sets a baseline
        if (s.o > prev.o && now - L.o >= GIFT_GAP_MS) { L.o = now; feed(w, Math.min(10, s.o - prev.o), now); }
        if (s.q > prev.q && now - L.q >= GIFT_GAP_MS) { L.q = now; w.wn = Math.min(MAX, w.wn + 1); w.words.push([w.wn, seatId, ...s.w]); if (w.words.length > 5) w.words.shift(); feed(w, 1, now); }
      }
      const t = w.ttt, want = s.j === 1 && s.g === TTT;
      let side = t.s.indexOf(seatId);
      if (!want) { if (side >= 0) unseat(t, seatId); return w; }
      if (side < 0) { side = t.s.indexOf(0); if (side < 0) return w; t.s[side] = seatId; clear(t); return w; }
      if (prev && s.m[0] > prev.m[0] && s.m[2] === t.r && t.s[0] && t.s[1] && !t.w && t.t === side + 1 && !t.b[s.m[1]]) {
        t.b[s.m[1]] = side + 1; t.t = 2 - side; t.w = winner(t.b); if (t.w) t.at = now;
      }
      return w;
    },
  };
  const guard = (fn, fb) => (w, ...a) => { try { return fn(w, ...a); } catch { return fb(w); } };

  const validSave = d => exact(d, 's', 'b', 'k', 'song', 'runs', 'gifts') && typeof d.s === 'string' && /^[0-4]{50}$/.test(d.s) &&
    ints(d.b, PROGRAMS, 0, 9_999_999) && exact(d.k, ...Object.keys(TRACKS)) &&
    Object.entries(TRACKS).every(([k, n]) => typeof d.k[k] === 'string' && d.k[k].length <= n / 4 && /^[0-9a-f]*$/.test(d.k[k])) &&
    typeof d.song === 'string' && d.song.length <= 128 && /^([0-9a-f]{2})*$/.test(d.song) && integer(d.runs, 0, 1e7) && integer(d.gifts, 0, 1e7);

  return {
    liveModes: { 'temple-v1': { max: SEATS, validate, shared: { initial: shared.initial, presence: guard(shared.presence, () => undefined), tick: guard(shared.tick, () => false), reduce: guard(shared.reduce, w => w) } } },
    boards: { 'temple-v1': ({ score, stats }) => integer(score, 1, MAX_POINTS) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
