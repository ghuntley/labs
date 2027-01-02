// Player progress: where to resume, what was earned, and how it is packed for storage.
import { N, TALLY, MEMO, memoOk, validSave } from './net.js';
import { CHAPTERS } from './chapters.js';
import { TUNE } from './tuning.js';
import { hash } from './math.js';

const ci = (v, hi) => Math.max(0, Math.min(hi, Math.round(Number(v) || 0)));
const zeros = n => Array(n).fill(0);
export const blankTally = () => Object.fromEntries(TALLY.map(([k]) => [k, 0]));

export function fresh() {
  return { started: false, ch: 0, scene: 0, best: zeros(N.chapters), stars: zeros(N.chapters), tally: blankTally(), coins: 0, secrets: 0, rumble: 0, wave: 0, vars: {}, memo: {} };
}

// Only plain values travel to the cloud copy; scenes always supply fallbacks.
function pack(vars, memo) {
  const out = []; let bytes = 2;
  for (const [pre, src] of [['m.', memo], ['v.', vars]]) for (const [k, v] of Object.entries(src || {})) {
    const e = [pre + k, typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v];
    if (!memoOk(e) || out.length >= MEMO.count) continue;
    bytes += JSON.stringify(e).length + 1; if (bytes > MEMO.bytes) continue;
    out.push(e);
  }
  return out;
}
export function encode(s) {
  return { on: s.started ? 1 : 0, c: ci(s.ch, N.chapters - 1), s: ci(s.scene, N.scenes - 1), b: s.best.map(v => ci(v, N.score)), g: s.stars.map(v => ci(v, 3)),
    t: TALLY.map(([k, hi]) => ci(s.tally[k], hi)), o: ci(s.coins, 1e8), x: ci(s.secrets, 1e5), u: ci(s.rumble, N.score), v: ci(s.wave, N.waves), m: pack(s.vars, s.memo) };
}
export function decode(d) {
  if (!validSave(d)) return null;
  const s = { started: !!d.on, ch: Math.min(d.c, CHAPTERS.length - 1), scene: d.s, best: [...d.b], stars: [...d.g], tally: Object.fromEntries(TALLY.map(([k], i) => [k, d.t[i]])),
    coins: d.o, secrets: d.x, rumble: d.u, wave: d.v, vars: {}, memo: {} };
  for (const [k, v] of d.m) (k[0] === 'v' ? s.vars : s.memo)[k.slice(2)] = v;
  return s;
}
export const BLANK = encode(fresh());

export function checkpoint(s, ch, scene, tally, vars, memo) {
  Object.assign(s, { started: true, ch, scene, tally: { ...blankTally(), ...tally }, vars: clone(vars), memo: clone(memo) }); return s;
}
const clone = o => { try { return JSON.parse(JSON.stringify(o || {})); } catch { return {}; } };

// How well the chances in a chapter were taken, 0..1. Secrets and coins sweeten it.
export const flair = t => Math.min(1, (t.tries ? t.flair / (t.tries * 10) : t.fails ? 0.6 : 1) + Math.min(0.3, (t.secrets || 0) * 0.15) + Math.min(0.15, (t.coins || 0) / 200));
// One star for finishing, two for playing it through, three for doing it with flair.
export function rate(t) {
  if (t.skipped > 0 || t.fails > TUNE.starMaxFails) return 1;
  return (t.fails || 0) <= 1 && flair(t) >= TUNE.starFlair ? 3 : 2;
}
export const finalScore = t => ci(t.score + (t.skipped ? 0 : TUNE.clearBonus + (t.fails ? 0 : TUNE.cleanBonus)), N.score);

// Record a finished chapter. Returns what changed.
export function complete(s, ch, t, memo) {
  const score = finalScore(t), stars = rate(t), before = s.best[ch], first = !s.stars[ch];
  s.best[ch] = Math.max(before, score); s.stars[ch] = Math.max(s.stars[ch], stars);
  s.coins += t.coins || 0; s.secrets += t.secrets || 0;
  checkpoint(s, Math.min(ch + 1, CHAPTERS.length - 1), 0, { full: 1 }, {}, memo);
  return { score, stars, before, first, improved: score > before, last: ch === CHAPTERS.length - 1 };
}
export function recordRumble(s, score, wave) { const before = s.rumble; s.rumble = Math.max(before, ci(score, N.score)); s.wave = Math.max(s.wave, ci(wave, N.waves)); return { before, improved: score > before }; }

export const totals = s => ({ done: s.stars.filter(Boolean).length, stars: s.stars.reduce((a, b) => a + b, 0), score: s.best.reduce((a, b) => a + b, 0), of: CHAPTERS.length });
export function describe(d) {
  const s = decode(d); if (!s) return '';
  const t = totals(s), c = CHAPTERS[s.ch];
  return [s.started ? `${c.title}, scene ${s.scene + 1}` : 'Not started', `${t.done}/${t.of} chapters`, `${t.stars} ★`, s.rumble ? `Rumble ${s.rumble}` : ''].filter(Boolean).join(' · ');
}

// ------------------------------------------------------------------ journal
// The shared store writes asynchronously. Each checkpoint is noted here at once, along with
// the checkpoints it grew from, so one lost by closing the page mid-write comes back. The note
// only replaces one of its own ancestors, never a reset or progress from another device.
// It also keeps story choices too large or oddly shaped for the cloud copy.
const canon = d => JSON.stringify(d, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
export const print = d => hash(canon(d || BLANK)).toString(36);
const BLANK_ID = print(BLANK);

export function createJournal(inner, { read, write }) {
  const solo = !inner.mount;
  let note = read(); if (!note || !validSave(note.data) || !Array.isArray(note.past)) note = null;
  let data = inner.data || BLANK, open = solo, held = false, board = null, pending = false, apart = false, apply = () => {};
  const keep = (d, past, extra) => { note = d && print(d) !== BLANK_ID ? { data: d, past: past.slice(-24), ...(extra ? { extra } : {}), ...(solo ? { solo: 1 } : {}) } : null; write(note); };
  const grows = d => !!note && (solo || note.past.includes(print(d)) || (!!note.solo && print(d) === BLANK_ID));
  function settle(d, reset) {
    d = d || BLANK;
    if (!reset && grows(d) && print(d) !== print(note.data)) { data = note.data; pending = true; return true; }
    data = d; pending = false;
    if (reset || !note || print(d) !== print(note.data)) keep(d, []);
    return false;
  }
  settle(data);
  const flush = () => { if (open && !apart && pending) { pending = false; inner.checkpoint(data); } };
  function jot(d, extra) {
    if (!validSave(d)) return false;
    const a = print(data), b = print(d);
    if (a === b) { if (note && extra) keep(d, note.past, extra); return false; }
    keep(d, [...(note && print(note.data) === a ? note.past : []).filter(h => h !== a && h !== b), a], extra); data = d; return true;
  }
  const J = {
    get data() { return data; },
    get extra() { return note?.extra && print(note.data) === print(data) ? note.extra : null; },
    checkpoint(d, extra) { if (jot(d, extra)) { pending = true; flush(); } },
    ready() {
      if (open) return; open = true; const d = inner.data || BLANK;
      if (print(d) !== print(data)) { if (grows(d)) pending = true; else if (!held) { settle(d); apply(data, false); } else apart = true; }
      if (board && !apart) inner.start(board); else if (held) inner.hold();
      flush();
    },
    confirm(d) { if (!note) return; const id = print(d); if (id === print(note.data)) { if (note.past.length) keep(note.data, [], note.extra); } else { const i = note.past.indexOf(id); if (i > 0) keep(note.data, note.past.slice(i), note.extra); } },
    hold() { held = true; if (open) inner.hold(); },
    start(b) { held = true; board = b; if (open && !apart) inner.start(b); },
    finish(score, d, extra) { if (open && !apart) { if (d) jot(d, extra); inner.finish(score, d); } else if (d) J.checkpoint(d, extra); board = null; },
    menu() {
      held = false; board = null; if (!open) return;
      if (apart) { apart = pending = false; data = inner.data || BLANK; keep(data, []); apply(data, false); }
      inner.menu();
    },
    reset() { if (inner.requestReset) return inner.requestReset(); keep(null); data = BLANK; apply(data, true); },
    mount(o) {
      apply = o.apply; if (solo) return;
      inner.mount({ ...o, apply: (d, reset) => { if (!open) return; if (settle(d, reset)) flush(); apply(data, reset); },
        ready: (client, panel) => { client.saves?.onChange(v => { if (v.slot === 'auto' && v.durable && v.data) J.confirm(v.data); }); J.ready(); o.ready?.(client, panel); } });
    },
  };
  return J;
}
