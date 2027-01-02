// Where exactly the player stopped inside a scene: the line being spoken, the
// choices made, what has been found or fought, and the chapter's running score.
// The synced save keeps the chapter and scene; this finer record stays on the device.

const KEY = 'children-of-time.place-v1';
const STAGES = ['open', 'play', 'close'];
const int = (v, max) => (Number.isSafeInteger(v) && v >= 0 && v <= max ? v : 0);
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Replays `at` lines and the choices in `picks`, returning the queue still to come.
export function unwind(lines = [], at = 0, picks = []) {
  const q = lines.slice(), used = []; let i = 0, n = lines.length;
  while (i < at && q.length) {
    const l = q.shift(); i++;
    if (!Array.isArray(l)) {
      const k = picks[used.length], o = l.o[k];
      if (!o) { q.unshift(l); i--; break; }
      used.push(k); q.unshift(...o[1]); n += o[1].length;
    }
  }
  return { q, i, n, picks: used };
}

export function clean(m, chapters) {
  if (!obj(m)) return null;
  const ci = chapters.findIndex(c => c.id === m.ch), b = chapters[ci]?.beats[m.beat];
  if (!b || !STAGES.includes(m.stage)) return null;
  const st = obj(m.stats) ? m.stats : {};
  return {
    ch: m.ch, ci, beat: m.beat, stage: m.stage, line: int(m.line, 200),
    picks: Array.isArray(m.picks) ? m.picks.slice(0, 20).map(k => int(k, 9)) : [],
    lead: Array.isArray(m.lead) ? m.lead.slice(0, 20).filter(l => Array.isArray(l) && typeof l[0] === 'string' && typeof l[1] === 'string').map(l => [l[0], l[1]]) : [],
    found: Array.isArray(m.found) ? m.found.filter(i => b.tasks?.[i]).slice(0, 8) : [],
    score: int(m.score, 99999), mask: int(m.mask, 255), deaths: int(m.deaths, 20), skipped: !!m.skipped, won: !!m.won,
    stats: { kills: int(st.kills, 9999), motes: int(st.motes, 9999), perfect: int(st.perfect, 9999), choices: int(st.choices, 999) },
    sim: obj(m.sim) ? m.sim : null,
  };
}

// A record only counts if it has moved past the very start of its scene.
export const begun = m => !!m && (m.stage !== 'open' || m.line > 0 || m.picks.length > 0 || m.beat > 0);

export class Bookmarks {
  constructor(chapters, store) { this.chapters = chapters; this.store = store; this.all = {}; this.load(); }
  load() {
    this.all = {};
    try { const d = JSON.parse(this.store.getItem(KEY) ?? '{}'); if (obj(d)) for (const k in d) { const m = clean(d[k], this.chapters); if (m) this.all[m.ch] = m; } } catch { /* unreadable */ }
  }
  flush() { try { this.store.setItem(KEY, JSON.stringify(this.all)); } catch { /* private mode */ } }
  get(ci, beat) { const m = this.all[this.chapters[ci]?.id]; return m && (beat === undefined || m.beat === beat) ? m : null; }
  put(m) { const c = clean(m, this.chapters); if (c) { this.all[c.ch] = c; this.flush(); } }
  drop(ci) { const id = this.chapters[ci]?.id; if (id in this.all) { delete this.all[id]; this.flush(); } }
  clear() { this.all = {}; this.flush(); }
}
