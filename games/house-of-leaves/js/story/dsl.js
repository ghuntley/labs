// A compact vocabulary for writing playable scenes.
// Lines read "Speaker: {mood: direction} text". A line without a speaker is narration.
// The braces direct the actor and are never shown.

export const PARTS = [];
export const CHAPTERS = [];
let part = '';
export function act(name) { part = name; PARTS.push(name); }

// src: which part of the book this covers
export function chapter(num, title, src, blurb, scenes) {
  const c = { i: CHAPTERS.length, num, title, src, blurb, scenes, part };
  scenes.forEach((s, k) => { s.ch = c.i; s.k = k; s.id = c.i * 8 + k; s.key = `${num}.${k}`; });
  CHAPTERS.push(c); return c;
}
// o: who, map, look, with (companions), intro, steps, outro, notes, cast, foes, mods
export const scene = (title, o) => ({ steps: [], notes: [], cast: [], with: [], intro: [], outro: [], ...o, title });

const S = (type, text, o) => ({ type, text, ...o });
export const go = (text, at, o) => S('go', text, { at, ...o });
export const use = (text, prop, items, o) => S('use', text, { prop, items: norm(items), ...o });
export const take = (text, prop, items, o) => S('use', text, { prop, items: norm(items), take: true, ...o });
export const talk = (text, who, at, lines, o = {}) => S('use', text, { ...o, items: [{ at, npc: who, say: lines, name: o.name, pose: o.pose, dx: o.dx, dz: o.dz }] });
export const meet = (text, list, o) => S('use', text, { items: list.map(([npc, at, say, x]) => ({ npc, at, say, ...x })), ...o });
export const shoot = (text, prop, items, o) => S('use', text, { prop, items: norm(items), how: 'flash', ...o });
export const smash = (text, prop, items, o) => S('use', text, { prop, items: norm(items), how: 'strike', ...o });
export const listen = (text, items, o) => S('use', text, { prop: null, items: norm(items), how: 'call', ...o });
export const fight = (text, at, foes, o) => S('fight', text, { at, foes: parseFoes(foes), ...o });
export const boss = (text, at, name, o) => S('fight', text, { at, foes: ['boss'], bossName: name, ...o });
export const hold = (text, at, secs, foes, o) => S('hold', text, { at, secs, foes: parseFoes(foes), ...o });
export const flee = (text, at, o) => S('go', text, { at, flee: true, ...o });
export const escort = (text, who, from, at, o) => S('escort', text, { who, from, at, ...o });
export const wait = (text, at, secs, o) => S('hold', text, { at, secs, foes: [], ...o });
export const choose = (text, at, q, opts, o) => S('choose', text, { at, q, opts: opts.map(([label, say, fx]) => ({ label, say: [].concat(say || []), fx })), ...o });

// ---- set pieces
// Anchor a tape at `from` and walk it out to `at`; the readout climbs to `reads`.
export const measure = (text, from, at, reads, o) => S('measure', text, { from, at, reads, ...o });
// Press in time with a pulse. kind: haul, knock, burn, climb, crank, tune, breathe, dig, pump, cut.
export const rhythm = (text, at, kind, beats, o) => S('rhythm', text, { at, kind, beats, ...o });
// Something hidden: no marker, only its sound and what an echo shows.
export const seek = (text, prop, items, o) => S('use', text, { prop, items: norm(items), seek: true, ...o });
// Follow someone along a route while they talk. `mid` lines are spread along the way.
export const lead = (text, who, route, o) => S('lead', text, { who, route, at: route[route.length - 1], ...o });
// Carry a person or a load (`load` names a prop). Slower, and no fighting on the way.
export const carry = (text, who, from, at, o) => S('escort', text, { who, from, at, carry: true, ...o });
// Cross unseen while something searches.
export const sneak = (text, at, o) => S('go', text, { at, sneak: true, ...o });
// Frame a subject in the viewfinder and hold steady.
export const frame = (text, prop, items, o) => S('use', text, { prop, items: norm(items), how: 'flash', frame: true, ...o });
// A conversation the camera attends to. The next objective waits until it has been heard.
export const beat = (text, at, lines, o) => S('beat', text, { at, mid: lines, ...o });

// items: a list whose entries are an anchor or [anchor, line(s), label, extra]
const norm = items => [].concat(Array.isArray(items) ? items : [items]).map(i => (Array.isArray(i) ? { at: i[0], say: i[1], label: i[2], ...(i[3] || {}) } : typeof i === 'object' ? i : { at: i }));
// 'shade*3 wisp*2' or [['shade'], ...] for waves
export function parseFoes(f) {
  if (Array.isArray(f)) return f.map(parseFoes);
  return f.split(/\s+/).filter(Boolean).flatMap(t => { const [k, n] = t.split('*'); return Array(+n || 1).fill(k); });
}

// map shorthands
export const rooms = (style, n = 4, o = {}) => ({ kind: 'rooms', style, n, ...o });
export const hallsOf = (style, n = 4, o = {}) => ({ kind: 'rooms', style, n, corr: [5, 9], cw: 3, corrStyle: 'hallway', ...o });
export const maze = (n = 5, o = {}) => ({ kind: 'maze', n, ...o });
export const vast = (sizes, o = {}) => ({ kind: 'halls', sizes, ...o });
export const home = (route, o = {}) => ({ kind: 'house', route, ...o });
export const wild = (biome, n = 5, o = {}) => ({ kind: 'open', biome, n, ...o });
export const street = (biome, n = 5, o = {}) => ({ kind: 'street', biome, n, ...o });
export const arena = (o = {}) => ({ kind: 'arena', ...o });
export const calm = { calm: true, noFight: true };
export const quiet = { calm: true, noFight: true, noSupply: true };
