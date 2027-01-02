// Moving through a place, one hold or waypoint at a time.
//
//   map: ['S..#.', '.##a.', '...G#']
//     S start, . open, # wall, G goal, a-z items, 1-9 items, ~ hazard,
//     D door opened by the partner, H home (deliveries), * anchor
//   items: { a: { name, look, say, cue, carry, skill, opt, after } }
//   tether: n        clip on at least every n steps
//   carry: n         how many items fit in hand; deliver them at H
//   dark: 1          the walker cannot see; the guide calls directions
//   order: 'abc'     items must be taken in this order
//   air: n           step budget
import { ev, cue, good, bad, win, lose, note, isInt } from './util.js';

export const OP = { MOVE: 1, USE: 2, CLIP: 3, CALL: 4, DOOR: 5 };
export const DIRS = [[0, -1, 'up'], [1, 0, 'right'], [0, 1, 'down'], [-1, 0, 'left']];

function grid(d) {
  if (d._g) return d._g;
  const rows = d.map, h = rows.length, w = Math.max(...rows.map(r => r.length)), cells = [];
  let start = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = rows[y][x] || '#'; cells.push(c === ' ' ? '#' : c); if (c === 'S') start = y * w + x; }
  const g = { w, h, cells, start };
  Object.defineProperty(d, '_g', { value: g, enumerable: false });
  return g;
}
export const gridOf = grid;
export const xy = (d, i) => { const g = grid(d); return [i % g.w, Math.floor(i / g.w)]; };
const isItem = (d, c) => !!(d.items && d.items[c]);
const team = s => s.duo || s.split;

export function init(s, d) {
  const g = grid(d);
  s.at = g.start; s.took = []; s.hand = []; s.home = 0; s.slack = 0; s.steps = 0; s.doors = []; s.call = -1; s.seen = [g.start]; s.anchor = g.start;
  s.items = g.cells.map((c, i) => (isItem(d, c) && !d.items[c].opt ? i : -1)).filter(i => i >= 0);
  s.goal = g.cells.indexOf('G');
  s.need = s.items.length + (s.goal >= 0 ? 1 : 0);
}
export function step(d, i, dir) {
  const g = grid(d), x = (i % g.w) + DIRS[dir][0], y = Math.floor(i / g.w) + DIRS[dir][1];
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return -1;
  const j = y * g.w + x; return g.cells[j] === '#' ? -1 : j;
}
const cell = (d, i) => grid(d).cells[i];
const blocked = (s, d, i) => cell(d, i) === 'D' && !s.doors.includes(i);
export const itemAt = (s, d, i) => (isItem(d, cell(d, i)) && !s.took.includes(i) ? d.items[cell(d, i)] : null);
const ready = (s, d) => s.items.every(i => s.took.includes(i)) && !s.hand.length;
function canTake(s, d, i) {
  const it = itemAt(s, d, i); if (!it) return 'Nothing here.';
  if (it.after && ![].concat(it.after).every(c => s.took.some(j => cell(d, j) === c))) return it.wait || 'Something else comes first.';
  if (it.uses && s.took.filter(j => cell(d, j) === it.uses).length <= s.took.filter(j => d.items[cell(d, j)].uses === it.uses).length) return it.wait || 'Something else comes first.';
  if (d.order && !it.opt && d.order[s.took.filter(j => s.items.includes(j)).length] !== cell(d, i)) return it.wait || d.early || 'Not this one yet.';
  if (d.carry && !it.opt && !it.stay && s.hand.length >= d.carry) return d.full || 'Your hands are full. Take this load back first.';
  return '';
}

export function turn(s, d) {
  if (s.over) return [];
  return team(s) && (d.dark || grid(d).cells.includes('D')) ? [s.lead, 1 - s.lead] : [s.lead];
}

function finish(s, d) {
  if (!ready(s, d)) return;
  if (s.goal >= 0) { if (s.at !== s.goal) return; good(s, { i: s.at, text: d.arrive }); }
  else if (d.carry && cell(d, s.at) !== 'H' && cell(d, s.at) !== 'S') return;
  win(s);
}

export function act(s, d, role, [op, a]) {
  const g = grid(d);
  if (op === OP.CALL) {
    if (!team(s) || role === s.lead || !isInt(a, 0, 4)) return false;
    s.call = a; ev(s, 'sig', { role, i: a, w: [a < 4 ? DIRS[a][2] : 'stop'] }); return true;
  }
  if (op === OP.DOOR) {
    if (!isInt(a, 0, g.cells.length - 1) || !blocked(s, d, a) || role !== (team(s) ? 1 - s.lead : s.lead)) return false;
    s.doors.push(a); ev(s, 'door', { i: a, role }); if (team(s)) ev(s, 'sig', { role, w: ['open'] });
    note(s, d.doorSay); cue(s, d.doorCue); return true;
  }
  if (role !== s.lead) return false;
  if (op === OP.CLIP) {
    if (!d.tether || s.slack === 0) return false;
    s.slack = 0; s.anchor = s.at; ev(s, 'clip', { i: s.at }); return true;
  }
  if (op === OP.USE) {
    const it = itemAt(s, d, s.at); if (!it) return false;
    const why = canTake(s, d, s.at);
    if (why) { ev(s, 'info', { i: s.at, text: why }); return true; }
    take(s, d, it); return true;
  }
  if (op !== OP.MOVE || !isInt(a, 0, 3)) return false;
  const j = step(d, s.at, a);
  if (j < 0) { s.call = -1; ev(s, 'bump', { i: s.at, dir: a }); if (d.dark) bad(s, { text: d.wall || 'Ow. Solid wall.' }); return true; }
  if (blocked(s, d, j)) { s.call = -1; ev(s, 'bump', { i: j, dir: a }); note(s, d.shut || 'The way is shut. Your partner has to open it.'); return true; }
  if (d.tether && s.slack >= d.tether) { ev(s, 'bump', { i: s.at, dir: a }); note(s, 'End of the tether. Clip on here before going further.'); return true; }
  const c = cell(d, j);
  s.steps++; s.call = -1;
  if (c === '~') {
    bad(s, { i: j, text: d.hurt || 'Too dangerous that way.' }); cue(s, d.hurtCue);
    ev(s, 'bump', { i: j, dir: a });
    if (d.knock) { s.at = s.anchor; s.slack = 0; ev(s, 'move', { i: s.at, back: 1 }); }
  } else {
    s.at = j; s.slack++; if (!s.seen.includes(j)) s.seen.push(j);
    ev(s, 'move', { i: j, dir: a });
    if (c === '*') { s.anchor = j; s.slack = 0; }
    if (d.marks?.[s.steps]) cue(s, d.marks[s.steps]);
    if ((c === 'H' || (c === 'S' && !g.cells.includes('H'))) && s.hand.length) {
      s.home += s.hand.length; ev(s, 'drop', { i: j, n: s.hand.length }); s.hand = [];
      note(s, d.dropSay); if (d.drops) cue(s, d.drops[Math.min(d.drops.length - 1, (s.nd = (s.nd || 0) + 1) - 1)]);
    }
    const it = itemAt(s, d, j);
    if (it && !it.skill && !d.manual && !canTake(s, d, j)) { take(s, d, it); return true; }
    if (it && canTake(s, d, j)) note(s, canTake(s, d, j));
    if (j === s.goal && !ready(s, d)) note(s, d.notYet || 'Not finished yet.');
    finish(s, d);
  }
  if (!s.over && d.air && s.steps >= d.air) lose(s, d.out || 'Out of time.');
  return true;
}
function take(s, d, it) {
  s.took.push(s.at);
  if (d.carry && !it.opt && !it.stay) s.hand.push(s.at);
  if (it.opt) { s.pts += 150; ev(s, 'bonus', { i: s.at, text: it.say }); } else good(s, { i: s.at, text: it.say });
  cue(s, it.cue);
  finish(s, d);
}
export const skill = (s, d, [op]) => (op === OP.USE && !canTake(s, d, s.at) ? itemAt(s, d, s.at).skill || null : null);
/** The route to a chosen cell, for walking there in one go. */
export const routeTo = (s, d, i) => route(s, d, j => j === i, false)?.path || null;
export const planOf = (s, d) => plan(s, d);
export const isDoor = (s, d, i) => blocked(s, d, i);
export const usable = (s, d) => !!itemAt(s, d, s.at) && !canTake(s, d, s.at);

/** First step of the shortest safe route to the nearest cell satisfying `want`. */
function route(s, d, want, doors) {
  const prev = new Map([[s.at, -1]]), q = [s.at];
  while (q.length) {
    const i = q.shift();
    if (i !== s.at && want(i)) { let j = i; const path = [j]; while (prev.get(j)[0] !== s.at) { j = prev.get(j)[0]; path.push(j); } return { dir: prev.get(j)[1], path: path.reverse() }; }
    for (let k = 0; k < 4; k++) {
      const j = step(d, i, k);
      if (j < 0 || prev.has(j) || cell(d, j) === '~' || (!doors && blocked(s, d, j))) continue;
      prev.set(j, [i, k]); q.push(j);
    }
  }
  return null;
}
function plan(s, d) {
  const g = grid(d), home = i => cell(d, i) === 'H' || (!g.cells.includes('H') && cell(d, i) === 'S');
  const target = i => s.items.includes(i) && !canTake(s, d, i);
  for (const doors of [false, true]) {
    const r = route(s, d, target, doors); if (r) return r;
  }
  if (s.hand.length) return route(s, d, home, false) || route(s, d, home, true);
  if (s.goal >= 0) return route(s, d, i => i === s.goal, false) || route(s, d, i => i === s.goal, true);
  return null;
}

export function ai(s, d, role) {
  if (s.over) return null;
  const here = usable(s, d) && s.items.includes(s.at);
  const r = here ? null : plan(s, d);
  if (role !== s.lead) {
    if (!team(s)) return null;
    const door = r?.path.find(i => blocked(s, d, i));
    if (door !== undefined) return [OP.DOOR, door, 0];
    if (d.dark) { const c = r ? r.dir : 4; if (s.call !== c) return [OP.CALL, c, 0]; }
    return null;
  }
  if (here) return [OP.USE, 0, 0];
  // a computer walker in the dark goes where its human guide says
  if (d.dark && team(s) && s.human !== undefined && s.human !== role) return s.call >= 0 && s.call < 4 ? [OP.MOVE, s.call, 0] : null;
  if (!r) return null;
  if (blocked(s, d, r.path[0])) return team(s) ? null : [OP.DOOR, r.path[0], 0];
  if (d.tether && s.slack >= d.tether) return [OP.CLIP, 0, 0];
  return [OP.MOVE, r.dir, 0];
}
export const progress = s => [Math.min(s.hits, s.need), s.need];
