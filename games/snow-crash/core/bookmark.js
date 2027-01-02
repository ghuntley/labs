// The finer half of saved progress: what was earned so far in the chapter and
// where a conversation had got to. The save itself holds chapter and scene.
import { CHAPTERS, chapter } from './campaign.js';

const TALLY = ['score', 'fails', 'beatFails', 'skips', 'hp', 'n', 'time', 'from'];
const num = (v, max = 1e7) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);

// Where inside a conversation or research session the player is.
export function spotIn(g) {
  if (!g?.manualLines || g.over) return null;
  if (g.topics) return { done: g.topics.filter(t => t.done && t !== g.open).map(t => t.i), open: g.open ? g.open.i : -1, k: g.open ? g.k : 0 };
  return g.i > 0 ? { i: g.i } : null;
}

export function bookmark(run, g) {
  const m = { ch: run.ch, b: run.b, stats: { ...run.stats } };
  for (const k of TALLY) m[k] = run[k] || 0;
  const s = g && g.ch === run.ch && g.bi === run.b ? spotIn(g) : null;
  if (s) m.spot = s;
  return m;
}

// The bookmark for this scene, cleaned up, or null.
export function readBookmark(m, ch, b) {
  if (!m || typeof m !== 'object' || m.ch !== ch || m.b !== b || !CHAPTERS[ch - 1]?.beats[b]) return null;
  const out = { stats: {}, spot: null };
  for (const k of TALLY) out[k] = num(m[k]);
  out.from = Math.min(b, Math.floor(out.from)); out.beatFails = Math.min(20, Math.floor(out.beatFails));
  if (m.stats && typeof m.stats === 'object') for (const k of Object.keys(m.stats).slice(0, 40)) if (/^[a-z]{1,16}$/.test(k)) out.stats[k] = num(m.stats[k]);
  const s = m.spot, beat = chapter(ch).beats[b];
  if (s && typeof s === 'object') {
    if (beat.mode === 'talk' && Number.isInteger(s.i) && s.i > 0 && s.i < beat.lines.length) out.spot = { i: s.i };
    if (beat.mode === 'research' && Array.isArray(s.done)) out.spot = { done: s.done.filter(Number.isInteger).slice(0, 40), open: Number.isInteger(s.open) ? s.open : -1, k: Math.floor(num(s.k, 100)) };
  }
  return out;
}

export function resumeAt(g, s) {
  if (!s || !g.manualLines) return;
  g.events.length = 0; g.intel = 0;
  const count = ls => { g.intel += ls.filter(l => l.title).length; };
  if (!g.topics) {
    count(g.lines.slice(0, s.i)); g.i = s.i - 1; g.next(); return;
  }
  for (const t of g.topics) t.done = false;
  g.said = 0;
  for (const i of s.done) { const t = g.topics[i]; if (t && !t.done && i !== s.open) { t.done = true; g.said += t.lines.length; count(t.lines); } }
  const t = g.topics[s.open];
  if (t) {
    g.open = t; t.done = true; g.k = Math.min(s.k, t.lines.length - 1);
    count(t.lines.slice(0, g.k)); g.said += g.k + 1; g.show(t.lines[g.k]);
  } else if (g.choices.length) { g.open = null; g.cur = null; g.sel = 0; g.age = 0; g.emit('choose'); }
  else { g.topics.forEach(x => { x.done = false; }); g.said = 0; g.intel = 0; g.begin(g.topics[0], true); }
  g.progress = Math.min(0.99, g.said / g.lines.length);
}

// A scene already won counts, even if its last lines are still being spoken.
export function ahead(run, g) {
  const r = { ...run, b: run.b + 1, beatFails: 0, score: run.score + Math.max(0, g.score) + (g.over ? 0 : 300 + Math.round(g.hp) * 3), time: run.time + g.t, stats: { ...run.stats } };
  if (!g.manualLines) { r.hp += g.hp; r.n++; }
  for (const k in g.stats) r.stats[k] = (r.stats[k] || 0) + g.stats[k];
  return r;
}
