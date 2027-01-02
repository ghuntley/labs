// Rules shared by offline play and the live hub: the mutual-aid rota, the wire
// format and the checkpoint. No imports; packages/realtime.nix ships this alone.

export const MODE = 'rota-v1', BOARD = 'service-v1';
export const R = { seats: 6, chapters: 36, districts: 16, steps: 400, jobs: 8, jobCoolMs: 25000, aidMax: 100, aidJob: 12, aidTask: 6, aidHelp: 15, commendMs: 30000, gapMs: 700, helpGapMs: 8000, maxCmds: 4, maxScore: 200000, maxRows: 12, emotes: 6, poses: 16 };
export const OP = { TASK: 1, JOB: 2, HELP: 3 };
export const NOTE = { JOIN: 1, JOB: 2, HELP: 3, COMMEND: 4, DONE: 5 };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

// ---------------------------------------------------------------- checkpoint
// ch: chapter in progress, st: step within it, sc: score so far in it,
// g: one grade digit per chapter (0 = not finished), r: records found, one base-36 digit (4 bits) per chapter.
const LIM = { ch: R.chapters - 1, st: R.steps, sc: R.maxScore, best: R.maxScore, total: 1e9, jobs: 1e8, aid: 1e8, done: 1e8, open: 1 };
const SKEYS = [...Object.keys(LIM), 'g', 'r'];
export const blankSave = () => ({ ch: 0, st: 0, sc: 0, best: 0, total: 0, jobs: 0, aid: 0, done: 0, open: 0, g: '0'.repeat(R.chapters), r: '0'.repeat(R.chapters) });
export function validSave(d) {
  return exact(d, SKEYS) && Object.entries(LIM).every(([k, max]) => int(d[k], 0, max)) &&
    typeof d.g === 'string' && d.g.length === R.chapters && /^[0-5]+$/.test(d.g) &&
    typeof d.r === 'string' && d.r.length === R.chapters && /^[0-9a-f]+$/.test(d.r);
}
export const grade = (d, i) => +d.g[i] || 0;
export const found = (d, i) => parseInt(d.r[i], 16) || 0;
const put = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);
const bump = (d, k, n) => Math.min(LIM[k], d[k] + n);
export const cleared = d => [...d.g].filter(c => c !== '0').length;
export const recordCount = d => [...d.r].reduce((n, c) => n + [1, 2, 4, 8].filter(b => parseInt(c, 16) & b).length, 0);
export const withRecord = (d, i, k) => ({ ...d, r: put(d.r, i, (found(d, i) | (1 << k)).toString(16)) });
export const withStep = (d, ch, st, sc) => ({ ...d, ch, st: Math.min(R.steps, st), sc: Math.max(0, Math.min(R.maxScore, Math.round(sc))) });
export const withJob = d => ({ ...d, jobs: bump(d, 'jobs', 1) });
export function withResult(d, i, score, g, aided) {
  score = Math.max(0, Math.min(R.maxScore, Math.round(score)));
  return { ...d, ch: Math.min(R.chapters - 1, i + 1), st: 0, sc: 0, best: Math.max(d.best, score), total: bump(d, 'total', score), done: bump(d, 'done', 1), aid: bump(d, 'aid', aided ? 1 : 0), g: put(d.g, i, String(Math.max(grade(d, i), Math.max(1, Math.min(5, g))))) };
}

// ---------------------------------------------------------------- wire
// p: [x dm, y dm, z dm, yaw crad, speed dm/s, pose]; c chapter; d district; s step; k look; f followed seat; n, q commands
const WKEYS = ['p', 'c', 'd', 's', 'k', 'f', 'n', 'q'];
export function validState(s, prev) {
  if (!exact(s, WKEYS) || !Array.isArray(s.p) || s.p.length !== 6) return false;
  const p = s.p;
  if (!int(p[0], -40000, 40000) || !int(p[1], -5000, 5000) || !int(p[2], -40000, 40000) || !int(p[3], -700, 700) || !int(p[4], 0, 600) || !int(p[5], 0, R.poses - 1)) return false;
  if (!int(s.c, 0, R.chapters - 1) || !int(s.d, 0, R.districts - 1) || !int(s.s, 0, R.steps) || !int(s.k, 0, 7) || !int(s.f, 0, 1e9) || !int(s.n, 0, 1e9)) return false;
  if (!Array.isArray(s.q) || s.q.length > R.maxCmds) return false;
  for (const c of s.q) if (!Array.isArray(c) || c.length !== 3 || !int(c[0], 1, 3) || !int(c[1], 0, 1e9) || !int(c[2], 0, 1e9)) return false;
  return (!prev || s.n >= prev.n) && s.n >= s.q.length;
}
export const validEvent = (e, prev) => exact(e, ['n', 'e']) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.e, 0, R.emotes - 1);

// ---------------------------------------------------------------- the rota
export const initial = seed => ({ seed: (seed >>> 0) % 1e9, aid: 0, until: 0, rounds: 0, seats: [], rows: [], jobs: {}, log: [], ln: 0 });
function note(w, k, a, b = 0) { w.log.push([++w.ln, k, a, b]); if (w.log.length > 8) w.log.shift(); }
function row(w, id) {
  let r = w.rows.find(q => q.id === id);
  if (!r) {
    if (w.rows.length >= R.maxRows) { const i = w.rows.findIndex(q => !w.seats.includes(q.id)); if (i < 0) return null; w.rows.splice(i, 1); }
    r = { id, n: 0, t: 0, j: 0, h: 0, c: 0 }; w.rows.push(r);
  }
  return r;
}
export function presence(w, seats) {
  const on = seats.filter(s => s.online).map(s => s.seatId);
  for (const id of on) if (!w.seats.includes(id) && w.seats.length) note(w, NOTE.JOIN, id);
  w.seats = on.slice(0, R.seats);
}
export function tick(w, now) { if (w.until && now >= w.until) { w.until = 0; return true; } return false; }
export const jobReady = (w, d, j, now) => !((w.jobs[d]?.[j] || 0) > now);
function add(w, r, n, now) {
  r.n = Math.min(1e6, r.n + 1);
  if (w.until > now) return;
  w.aid = Math.min(R.aidMax, w.aid + n);
  if (w.aid >= R.aidMax) { w.aid = 0; w.until = now + R.commendMs; w.rounds = Math.min(1e6, w.rounds + 1); for (const q of w.rows) if (w.seats.includes(q.id)) q.c = Math.min(1e6, q.c + 1); note(w, NOTE.COMMEND, r.id); }
}
export function act(w, id, [op, a, b], now) {
  const r = row(w, id); if (!r) return false;
  if (op === OP.TASK) { if (r.t && now - r.t < R.gapMs) { if (b === 1 && int(a, 0, R.chapters - 1) && !w.log.some(l => l[1] === NOTE.DONE && l[2] === id)) note(w, NOTE.DONE, id, a); return false; } r.t = now; add(w, r, R.aidTask, now); if (b === 1) note(w, NOTE.DONE, id, a); return true; }
  if (op === OP.JOB) {
    if (!int(a, 0, R.districts - 1) || !int(b, 0, R.jobs - 1) || !jobReady(w, a, b, now) || (r.j && now - r.j < R.gapMs)) return false;
    (w.jobs[a] ||= Array(R.jobs).fill(0))[b] = now + R.jobCoolMs; r.j = now; add(w, r, R.aidJob, now); note(w, NOTE.JOB, id, a); return true;
  }
  if (op === OP.HELP) {
    if (a === id || (r.h && now - r.h < R.helpGapMs)) return false;
    r.h = now; add(w, r, R.aidHelp, now); note(w, NOTE.HELP, id, a); return true;
  }
  return false;
}
export function reduce(w, s, prev, { seatId, now }) {
  const done = prev ? prev.n : 0, first = s.n - s.q.length;
  for (let i = 0; i < s.q.length; i++) if (first + i >= done) act(w, seatId, s.q[i], now);
  return w;
}
