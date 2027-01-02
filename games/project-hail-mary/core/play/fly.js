// Piloting in discrete burns. The craft has a position and a velocity on a
// 100 x 60 chart; each burn changes the velocity and then the craft coasts one leg.
//
//   mode 'go':   reach each waypoint in `to: [[x, y, r]]`, arriving slower than `slow`
//   mode 'hold': keep the craft inside a band for `hold` legs while `pull` drags it
//   mode 'spin': cancel rotation on two axes with paired thrusters
//
//   engines: [{ name, v: [dx, dy], role }]   default: four directions and a coast
//   pull: [gx, gy]   steady acceleration      rocks: [[x, y, r]]
//   relay: 1         the lead calls the burn and the partner fires it
import { ev, good, bad, win, lose, note, isInt, rnd } from './util.js';

export const OP = { BURN: 1, CALL: 2 };
export const W = 100, H = 60;
const STD = [{ name: 'Left', v: [-2, 0], w: 'left' }, { name: 'Right', v: [2, 0], w: 'right' }, { name: 'Up', v: [0, -2], w: 'up' }, { name: 'Down', v: [0, 2], w: 'down' }, { name: 'Coast', v: [0, 0], w: 'wait' }];
const SPIN = [{ name: 'Roll left', v: [-1, 0], w: 'left' }, { name: 'Roll right', v: [1, 0], w: 'right' }, { name: 'Pitch up', v: [0, -1], w: 'up' }, { name: 'Pitch down', v: [0, 1], w: 'down' }];
export const engines = d => d.engines || (d.mode === 'spin' ? SPIN : STD);
const team = s => s.duo || s.split;
const firer = (s, d, i) => (!team(s) ? s.lead : d.relay ? 1 - s.lead : engines(d)[i].role ?? s.lead);
export const owns = (s, d, role, i) => firer(s, d, i) === role;

export function init(s, d) {
  [s.x, s.y] = d.from || [10, 30]; [s.vx, s.vy] = d.v || [0, 0];
  s.leg = 0; s.wp = 0; s.held = 0; s.call = -1; s.trail = [[s.x, s.y]]; s.gust = 0;
  if (d.mode === 'spin') { s.x = 0; s.y = 0; }
  s.need = d.mode === 'hold' ? d.hold || 6 : d.mode === 'spin' ? 1 : d.to.length;
}
export function turn(s, d) {
  if (s.over) return [];
  if (!team(s)) return [s.lead];
  if (d.relay) return s.call < 0 ? [s.lead] : [1 - s.lead];
  return [...new Set(engines(d).map((_, i) => firer(s, d, i)))];
}
export const target = (s, d) => (d.mode === 'hold' ? d.zone : d.mode === 'spin' ? [0, 0, 0] : d.to[Math.min(s.wp, d.to.length - 1)]);

function sim(s, d, i) {
  const e = engines(d)[i], p = d.pull || [0, 0], cap = d.cap || 8;
  let vx = s.vx + e.v[0] + p[0], vy = s.vy + e.v[1] + p[1] + (s.gust || 0);
  if (d.drag) { vx -= Math.sign(vx) * (e.v[0] ? 0 : d.drag); vy -= Math.sign(vy) * (e.v[1] ? 0 : d.drag); }
  vx = Math.max(-cap, Math.min(cap, vx)); vy = Math.max(-cap, Math.min(cap, vy));
  if (d.mode === 'spin') return { x: 0, y: 0, vx, vy };
  return { x: s.x + vx, y: s.y + vy, vx, vy };
}
export const preview = sim;
export const inside = (n, t) => Math.hypot(n.x - t[0], n.y - t[1]) <= t[2];
const speed = n => Math.hypot(n.vx, n.vy);

export function act(s, d, role, [op, a]) {
  const E = engines(d);
  if (!isInt(a, 0, E.length - 1)) return false;
  if (op === OP.CALL) {
    if (!d.relay || !team(s) || role !== s.lead) return false;
    s.call = a; ev(s, 'sig', { role, i: a, w: [E[a].w || 'push', ...(E[a].w2 ? [E[a].w2] : [])] }); return true;
  }
  if (op !== OP.BURN || firer(s, d, a) !== role) return false;
  if (d.relay && team(s)) {
    if (s.call < 0) return false;
    if (a !== s.call) { bad(s, { i: a, text: 'That was not the burn called for.' }); return true; }
    s.call = -1;
  }
  const n = sim(s, d, a); s.leg++;
  ev(s, 'burn', { i: a, role });
  if (d.mode === 'spin') {
    Object.assign(s, n);
    if (!s.vx && !s.vy) { good(s, { text: d.arrive }); win(s); }
    else if (Math.abs(s.vx) + Math.abs(s.vy) > (d.limit || 12)) { bad(s, { text: 'The spin is getting worse. Easing off.' }); [s.vx, s.vy] = d.v; }
    return true;
  }
  const rock = (d.rocks || []).find(r => inside(n, r));
  if (n.x < 0 || n.x > W || n.y < 0 || n.y > H || rock) {
    bad(s, { text: rock ? d.crash || 'Too close! Pulling back.' : d.edge || 'Drifting off course. Correcting.' });
    const back = s.safe || [...(d.from || [10, 30]), ...(d.v || [0, 0])];
    [s.x, s.y, s.vx, s.vy] = back; s.trail = [[s.x, s.y]]; ev(s, 'reset');
    return true;
  }
  Object.assign(s, n); s.trail.push([s.x, s.y]); if (s.trail.length > 24) s.trail.shift();
  if (d.gusts) s.gust = s.leg % 3 === 0 ? Math.round((rnd(s) - 0.5) * 2 * d.gusts) : s.leg % 3 === 1 ? 0 : s.gust;
  const t = target(s, d);
  if (d.mode === 'hold') {
    if (inside(s, t)) { s.held++; good(s, { pts: 40, text: s.held === 1 ? d.enter : '' }); if (s.held >= s.need) win(s); }
    else if (s.held && d.strict) { s.held = Math.max(0, s.held - 1); note(s, d.slip || 'Slipping out of the band.'); }
  } else if (inside(s, t)) {
    if (d.slow !== undefined && s.wp === d.to.length - 1 && speed(s) > d.slow) note(s, d.fast || 'Too fast. Brake before you arrive.');
    else {
      s.wp++; good(s, { i: s.wp - 1, text: d.says?.[s.wp - 1] || (s.wp === d.to.length ? d.arrive : '') });
      s.safe = [s.x, s.y, 0, 0];
      if (s.wp >= d.to.length) win(s);
    }
  }
  if (!s.over && d.fuel && s.leg >= d.fuel) lose(s, d.out || 'The fuel ran out.');
  return true;
}

/** Beam search over a few burns ahead. */
export function best(s, d, allowed) {
  const E = engines(d), idx = E.map((_, i) => i).filter(i => !allowed || allowed(i));
  if (d.mode === 'spin') {
    let b = idx[0], bv = Infinity;
    for (const i of idx) { const n = sim(s, d, i), v = Math.abs(n.vx) + Math.abs(n.vy); if (v < bv) { bv = v; b = i; } }
    return bv < Math.abs(s.vx) + Math.abs(s.vy) ? b : -1;
  }
  const t = target(s, d), last = d.mode !== 'hold' && s.wp === d.to.length - 1;
  const score = n => {
    const dist = Math.hypot(n.x - t[0], n.y - t[1]);
    let v = -dist;
    if (d.mode === 'hold') v = (inside(n, t) ? 20 : 0) - dist - speed(n) * 1.5;
    else if (last && d.slow !== undefined) v = -dist - Math.max(0, speed(n) - Math.max(d.slow, dist * 0.45)) * 4 + (inside(n, t) && speed(n) <= d.slow ? 50 : 0);
    else if (inside(n, t)) v += 50;
    return v;
  };
  let beam = [{ n: { x: s.x, y: s.y, vx: s.vx, vy: s.vy, gust: s.gust }, first: -1, v: 0, done: 0 }];
  for (let depth = 0; depth < 5; depth++) {
    const nx = [];
    for (const b of beam) {
      if (b.done) { nx.push(b); continue; }
      for (let i = 0; i < E.length; i++) {
        if (depth === 0 && !idx.includes(i)) continue;
        const n = sim(b.n, d, i); n.gust = 0;
        if (n.x < 1 || n.x > W - 1 || n.y < 1 || n.y > H - 1 || (d.rocks || []).some(r => inside(n, [r[0], r[1], r[2] + 1]))) continue;
        const hit = inside(n, t) && (d.mode === 'hold' || !(last && d.slow !== undefined) || speed(n) <= d.slow);
        const o = { n, first: depth ? b.first : i, v: score(n) + b.v * (d.mode === 'hold' ? 0.8 : 0), done: 0 };
        if (hit && d.mode !== 'hold') { o.done = 1; o.v = 1000 - depth * 10; }
        nx.push(o);
      }
    }
    if (!nx.length) break;
    nx.sort((a, b) => b.v - a.v); beam = nx.slice(0, 24);
  }
  return beam[0].first >= 0 ? beam[0].first : idx[0];
}

export function ai(s, d, role) {
  if (!turn(s, d).includes(role)) return null;
  if (d.relay && team(s)) return role === s.lead ? [OP.CALL, best(s, d), 0] : [OP.BURN, s.call, 0];
  const i = best(s, d, k => owns(s, d, role, k));
  if (i < 0) return null;
  if (team(s) && !d.relay && d.mode !== 'spin') { const any = best(s, d); if (!owns(s, d, role, any)) return null; }
  return [OP.BURN, i, 0];
}
export const progress = (s, d) => [s.over === 1 ? s.need : d.mode === 'hold' ? s.held : s.wp, s.need];
