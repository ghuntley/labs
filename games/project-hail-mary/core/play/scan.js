// Searching a field: a microscope slide, a patch of sky, a wall of panels.
//
//   kinds: { id: { name, look, n, want, say, cue, no, size, move } }
//   order: [kind...]            find them in this order (otherwise any order)
//   waves: [{ kinds, say, cue, pre }]   successive fields
//   layout: 'scatter' | 'grid' | 'ring' | 'row'
//   guide: 1                    targets are hidden from the seeker; the other seat senses and marks them
//   me: 0|1                     the seat a lone player takes, when it is not the lead
//   empty: n                    an honest search that finds nothing: sweep n sectors
//
// Positions are integers in a 1000 x 600 field.
import { rnd, ri, shuffle, ev, cue, good, bad, win, note, isInt, range } from './util.js';

export const OP = { TAKE: 1, MARK: 2, SWEEP: 3 };
export const W = 1000, H = 600;
const waves = d => d.waves || [d];
export const wave = (s, d) => waves(d)[s.w];
const seeker = s => s.lead;
export const guided = (s, d) => !!(wave(s, d).guide ?? d.guide) && (s.duo || s.split);

export function init(s, d) { s.w = 0; s.found = 0; s.total = waves(d).reduce((a, w) => a + (w.empty || count(w)), 0); fill(s, d); }
const count = w => w.need ?? Object.values(w.kinds || {}).reduce((a, k) => a + (k.want ? k.n || 1 : 0), 0);

function fill(s, d) {
  const w = wave(s, d), lay = w.layout || d.layout || 'scatter';
  s.ents = []; s.got = 0; s.swept = []; s.need = w.empty || count(w);
  cue(s, w.pre); note(s, w.say);
  if (w.empty) return;
  const list = [];
  for (const [id, k] of Object.entries(w.kinds)) for (let i = 0; i < (k.n || 1); i++) list.push(id);
  shuffle(s, list);
  for (const [id, k] of Object.entries(w.kinds)) if (k.slot !== undefined) { list.splice(list.indexOf(id), 1); list.splice(k.slot, 0, id); }
  const n = list.length, cols = w.cols || d.cols || Math.ceil(Math.sqrt(n * 1.7)), rows = Math.ceil(n / cols);
  list.forEach((id, i) => {
    const k = w.kinds[id]; let x, y;
    if (lay === 'grid' || lay === 'hex') { const c = i % cols, r = Math.floor(i / cols); x = (c + 0.5 + (lay === 'hex' && r % 2 ? 0.5 : 0)) / (cols + (lay === 'hex' ? 0.5 : 0)) * W; y = (r + 0.5) / rows * H; }
    else if (lay === 'row') { x = (i + 0.5) / n * W; y = H / 2; }
    else if (lay === 'ring') { const a = i / n * Math.PI * 2; x = W / 2 + Math.cos(a) * 380; y = H / 2 + Math.sin(a) * 230; }
    else {
      const gap = Math.min(150, 520 / Math.sqrt(n));
      for (let t = 0; t < 60; t++) { x = 70 + rnd(s) * (W - 140); y = 60 + rnd(s) * (H - 120); if (s.ents.every(e => Math.hypot(e.x - x, e.y - y) > gap * (1 - t / 80))) break; }
    }
    if (k.at) [x, y] = k.at;
    s.ents.push({ k: id, x: Math.round(x), y: Math.round(y), got: 0, mark: 0, ph: ri(s, 628) });
  });
}
export const kindOf = (s, d, e) => wave(s, d).kinds[e.k];
export function wanted(s, d, e) {
  const w = wave(s, d), k = w.kinds[e.k];
  if (!k.want || e.got) return false;
  if (w.order) return w.order[s.got] === e.k;
  return true;
}
export function turn(s, d) {
  if (s.over) return [];
  if (!guided(s, d)) return [seeker(s)];
  return s.ents.some(e => e.mark && !e.got) ? [seeker(s), 1 - seeker(s)] : [1 - seeker(s)];
}

function advance(s, d) {
  if (s.got < s.need) return;
  const w = wave(s, d); cue(s, w.cue); note(s, w.done);
  if (s.w + 1 >= waves(d).length) return win(s);
  s.w++; ev(s, 'wave', { w: s.w }); fill(s, d);
}

export function act(s, d, role, [op, a]) {
  const w = wave(s, d);
  if (op === OP.SWEEP) {
    if (!w.empty || role !== seeker(s) || !isInt(a, 0, w.empty - 1) || s.swept.includes(a)) return false;
    s.swept.push(a); s.got++; s.found++; good(s, { i: a, text: w.none || 'Nothing there.', pts: 50 }); advance(s, d); return true;
  }
  if (w.empty || !isInt(a, 0, s.ents.length - 1)) return false;
  const e = s.ents[a], k = w.kinds[e.k];
  if (e.got) return false;
  if (op === OP.MARK) {
    if (!guided(s, d) || role === seeker(s)) return false;
    for (const o of s.ents) o.mark = 0;
    e.mark = 1;
    const dx = e.x - W / 2, dy = e.y - H / 2;
    ev(s, 'sig', { role, i: a, w: [Math.abs(dx) / W > Math.abs(dy) / H ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down', 'see'] });
    return true;
  }
  if (op !== OP.TAKE || role !== seeker(s)) return false;
  if (wanted(s, d, e)) {
    e.got = 1; e.mark = 0; s.got++; s.found++;
    const nth = s.ents.filter(o => o.k === e.k && o.got).length;
    good(s, { i: a, text: Array.isArray(k.say) ? k.say[nth - 1] : k.say });
    cue(s, Array.isArray(k.cue) ? k.cue[nth - 1] : nth === 1 ? k.cue : null);
    advance(s, d); return true;
  }
  e.mark = 0;
  if (k.want && w.order) { bad(s, { i: a, text: k.early || 'Not that one yet.' }); return true; }
  if (k.soft) { ev(s, 'info', { i: a, text: k.no || k.name }); return true; }
  bad(s, { i: a, text: k.no || `Only ${k.name || 'noise'}.` }); cue(s, k.miss);
  return true;
}
export const skill = (s, d, [op, a]) => (op === OP.TAKE && s.ents[a] && wanted(s, d, s.ents[a]) ? kindOf(s, d, s.ents[a]).skill || d.skill || null : null);

export function ai(s, d, role) {
  if (s.over) return null;
  const w = wave(s, d);
  if (w.empty) return role === seeker(s) ? [OP.SWEEP, range(w.empty).find(i => !s.swept.includes(i)), 0] : null;
  const i = s.ents.findIndex(e => wanted(s, d, e));
  if (i < 0) return null;
  if (role === seeker(s)) {
    if (guided(s, d) && (d.me ?? s.human) !== undefined && (d.me ?? s.human) !== role) { const m = s.ents.findIndex(e => e.mark && !e.got); return m < 0 ? null : [OP.TAKE, m, 0]; }
    return [OP.TAKE, i, 0];
  }
  if (guided(s, d) && !s.ents.some(e => e.mark && wanted(s, d, e))) return [OP.MARK, i, 0];
  return null;
}
export const progress = s => [s.found, s.total];
