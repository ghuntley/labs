// Experiments and procedures. Things stand on the bench and tools lie in the tray.
//
//   objs:  [{ id, name, look, hide, st }]
//   tools: [{ id, name, look, role }]          omitted: things are simply touched
//   steps: [{ do: 'tool>obj' | 'obj', if, not, set, say, cue, fx, st, show, hide, role, again, info, skill, hint }]
//   asks:  [{ q, a: [right, wrong...], if, cue, say, why: { wrong: text } }]
//   traps: { 'tool>obj': text | { say, cue } }
//
// Every step without `info` must be done. Questions open once their conditions hold.
import { shuffle, ev, cue, good, bad, win, isInt } from './util.js';

export const OP = { USE: 1, ANSWER: 2 };
const arr = x => (x === undefined ? [] : [].concat(x));

function compile(d) {
  if (d._c) return d._c;
  const tools = d.tools || [{ id: 'use', name: d.verb || 'Use' }];
  const ti = id => { const i = tools.findIndex(t => t.id === id); if (i < 0) throw new Error('no tool ' + id); return i; };
  const oi = id => { const i = d.objs.findIndex(t => t.id === id); if (i < 0) throw new Error('no object ' + id); return i; };
  const key = k => { const [t, o] = k.includes('>') ? k.split('>') : [tools[0].id, k]; return [ti(t), o === '*' ? -1 : oi(o)]; };
  const steps = (d.steps || []).map((x, i) => { const [t, o] = key(x.do); return { ...x, i, t, o, id: x.id || x.do, role: x.role ?? tools[t].role }; });
  const traps = {}; for (const [k, v] of Object.entries(d.traps || {})) { const [t, o] = key(k); traps[t + ':' + o] = typeof v === 'string' ? { say: v } : v; }
  const c = { tools, steps, traps, oi };
  Object.defineProperty(d, '_c', { value: c, enumerable: false });
  return c;
}
export const toolsOf = d => compile(d).tools;
export const stepsOf = d => compile(d).steps;

export function init(s, d) {
  const c = compile(d);
  s.flags = [...(d.flags || [])]; s.done = []; s.vis = d.objs.map(o => (o.hide ? 0 : 1)); s.st = d.objs.map(o => o.st || '');
  s.asks = (d.asks || []).map(q => shuffle(s, q.a.map((_, i) => i))); s.ans = (d.asks || []).map(() => 0); s.out = [];
  s.need = c.steps.filter(x => !x.info).length + s.asks.length;
  s.seen = [];
}
const has = (s, f) => s.flags.includes(f);
const holds = (s, x) => arr(x.if).every(f => has(s, f)) && !arr(x.not).some(f => has(s, f));
const roleOf = (s, x) => (s.duo || s.split ? x.role ?? s.lead : s.lead);
export const toolRole = (s, d, t) => roleOf(s, { role: compile(d).tools[t].role });

/** The question waiting for an answer, or -1. */
export function asking(s, d) {
  const c = compile(d), all = c.steps.every(x => x.info || s.done.includes(x.i));
  return (d.asks || []).findIndex((q, i) => !s.ans[i] && (q.if ? holds(s, q) : all) && (i === 0 || s.ans[i - 1] || q.if));
}
export const stepRole = (s, x) => roleOf(s, x);
export const open = (s, d) => compile(d).steps.filter(x => (!s.done.includes(x.i) || x.again) && holds(s, x) && (x.o < 0 || s.vis[x.o]));

export function turn(s, d) {
  if (s.over) return [];
  const q = asking(s, d);
  if (q >= 0) return [roleOf(s, d.asks[q])];
  const r = [...new Set(open(s, d).filter(x => !x.info).map(x => roleOf(s, x)))];
  return r.length ? r : [s.lead];
}

function apply(s, d, x, o) {
  const c = compile(d);
  if (!s.done.includes(x.i)) s.done.push(x.i);
  for (const f of [x.id, ...arr(x.set)]) if (!has(s, f)) s.flags.push(f);
  for (const f of arr(x.unset)) s.flags = s.flags.filter(g => g !== f);
  if (x.st !== undefined) { if (typeof x.st === 'string') s.st[o] = x.st; else for (const k in x.st) s.st[c.oi(k)] = x.st[k]; }
  for (const k of arr(x.show)) s.vis[c.oi(k)] = 1;
  for (const k of arr(x.hide)) s.vis[c.oi(k)] = 0;
  ev(s, 'use', { t: x.t, o, fx: x.fx || 'use', i: x.i });
  if (x.info) ev(s, 'info', { o, text: x.say }); else good(s, { o, t: x.t, text: x.say });
  if (x.fact) s.seen.push(x.fact);
  cue(s, x.cue);
}
function check(s, d) {
  const c = compile(d);
  if (c.steps.every(x => x.info || s.done.includes(x.i)) && s.ans.every(Boolean)) win(s);
}

export function act(s, d, role, [op, a, b]) {
  const c = compile(d), q = asking(s, d);
  if (op === OP.ANSWER) {
    if (q < 0 || role !== roleOf(s, d.asks[q]) || !isInt(a, 0, s.asks[q].length - 1) || s.out.includes(a)) return false;
    const Q = d.asks[q], k = s.asks[q][a];
    if (k === 0) { s.ans[q] = 1; s.out = []; s.flags.push(Q.id || 'q' + q); good(s, { text: Q.say, ans: a }); cue(s, Q.cue); check(s, d); }
    else { s.out.push(a); bad(s, { ans: a, text: Q.why?.[k] || Q.why?.[Q.a[k]] || 'That does not fit what you observed.' }); cue(s, Q.miss); }
    return true;
  }
  if (op !== OP.USE || q >= 0 || !isInt(a, 0, c.tools.length - 1) || !isInt(b, 0, d.objs.length - 1) || !s.vis[b]) return false;
  const match = x => x.t === a && (x.o === b || x.o === -1);
  const x = open(s, d).find(match);
  if (x) {
    if (roleOf(s, x) !== role) return false;
    apply(s, d, x, b); check(s, d); return true;
  }
  if (toolRole(s, d, a) !== role && !c.steps.some(y => y.t === a && roleOf(s, y) === role)) return false;
  const trap = c.traps[a + ':' + b] || c.traps[a + ':-1'];
  const later = c.steps.find(y => match(y) && !s.done.includes(y.i));
  const was = c.steps.find(y => match(y) && s.done.includes(y.i));
  if (trap) { bad(s, { o: b, t: a, text: trap.say }); cue(s, trap.cue); return true; }
  if (was && !later) { ev(s, 'info', { o: b, text: was.fact || was.say || 'Already done.' }); return true; }
  if (later) { const text = later.wait || d.early || 'Not yet. Something else has to happen first.'; if (d.soft) ev(s, 'info', { o: b, t: a, text }); else bad(s, { o: b, t: a, text }); return true; }
  if (d.idle) { ev(s, 'info', { o: b, t: a, text: d.idle }); ev(s, 'use', { t: a, o: b, fx: 'none' }); return true; }
  bad(s, { o: b, t: a, text: d.no || 'That does nothing useful.' });
  return true;
}

/** The skill check attached to an action, if any. */
export function skill(s, d, [op, a, b]) {
  if (op !== OP.USE) return null;
  const x = open(s, d).find(y => y.t === a && (y.o === b || y.o === -1));
  return x?.skill || null;
}

export function ai(s, d, role) {
  if (s.over) return null;
  const q = asking(s, d);
  if (q >= 0) return roleOf(s, d.asks[q]) === role ? [OP.ANSWER, s.asks[q].indexOf(0), 0] : null;
  const x = open(s, d).find(y => !y.info && roleOf(s, y) === role);
  if (!x) return null;
  return [OP.USE, x.t, x.o < 0 ? s.vis.indexOf(1) : x.o];
}
export const progress = (s, d) => [s.hits, s.need];
