// A scripted player used by tests, attract mode and capture.
import { noInput } from './sim.js';
import { dist, yawTo, angDiff } from './util.js';
import { free } from './layout.js';
import { canSee } from './route.js';

export function steer(w, to, inp) {
  const p = w.p; let y = yawTo(p, to);
  if (p.mode !== 'fly') for (const o of w.L.solids) {
    const d = dist(o, p); if (d > o.r + 3 || d > dist(p, to) + o.r) continue;
    const rel = angDiff(y, yawTo(p, o)), lim = Math.asin(Math.min(1, (o.r + 0.6) / Math.max(d, 0.01))) + 0.15;
    if (Math.abs(rel) < lim) { y += (rel > 0 ? -1 : 1) * (lim - Math.abs(rel)); break; }
  }
  inp.mx = Math.sin(y); inp.mz = Math.cos(y); return inp;
}

export function fightInput(w, inp, mem, skill = 1) {
  const p = w.p, f = w.foes.find(e => e.siege && dist(e, p) < 25) || w.nearest(p, 200); mem.t = (mem.t || 0) + 1;
  for (const z of w.zones) if (z.team === 1 && dist(z, p) < z.r + 0.6 && skill > 0.3) {
    const y = yawTo(z, p) + (dist(z, p) < 0.1 ? 1 : 0); inp.mx = Math.sin(y); inp.mz = Math.cos(y);
    if (z.warn - z.t < 0.25) inp.hit.dodge = true; return inp;
  }
  if (p.hp < p.maxHp * 0.4 && p.tonics > 0 && p.tonicCd <= 0) inp.hit.tonic = true;
  if (!f) return inp;
  const d = dist(p, f) - f.r;
  const threat = w.foes.find(e => e.st === 'windup' && e.tgt === p && (e.mv === 'swing' || e.mv === 'charge' || e.mv === 'sweep') && e.windup - e.stT < 0.15 && dist(e, p) < 6);
  if (threat && skill > 0.5 && mem.t % 3 === 0) { if (p.dodgeCd <= 0 && (mem.n = (mem.n || 0) + 1) % 2) { inp.hit.dodge = true; inp.mx = Math.cos(p.yaw); inp.mz = -Math.sin(p.yaw); return inp; } mem.block = 12; }
  if (mem.block > 0) { mem.block--; inp.held.block = true; return inp; }
  steer(w, f, inp);
  if (d < 14 && skill > 0.3) for (let i = 0; i < 3; i++) {
    const A = w.S.kit[i]; if (p.cds[i] > 0 || p.light < A.cost) continue;
    if (A.kind === 'heal' ? p.hp > p.maxHp * 0.6 : ['nova', 'root', 'pull', 'cone', 'wall'].includes(A.kind) && d > A.r - 0.5) continue;
    if (mem.t % 20 === 0) { inp.hit['a' + i] = true; return inp; }
  }
  if (d < 2.2) { inp.mx *= 0.3; inp.mz *= 0.3; if (mem.t % 8 === 0) inp.hit[mem.t % 48 === 0 ? 'heavy' : 'light'] = true; }
  else if (d > 12) inp.held.sprint = true;
  return inp;
}

export function botUi(m) {
  const u = m.ui; if (!u) return;
  if (u.kind === 'lines') m.act('next');
  else if (u.kind === 'choice') m.act('pick', 0);
  else if (u.kind === 'debate') m.act('pick', u.options.findIndex(o => o.good));
  else if (u.kind === 'hold') m.act('hold', 0.25);
  else if (u.kind === 'game') {
    if (u.game === 'timing' && Math.abs(u.pos - u.zone) < u.win * 0.5) m.act('press');
    if (u.game === 'hold') { if (!u.on) m.act('press'); else if (u.fill >= u.zone) m.act('release'); }
    if (u.game === 'seq' && u.show <= 0) m.act('pick', u.seq[u.pos]);
    if (u.game === 'trace' && u.t > u.pos * 0.2) m.act('pick', u.pos);
  }
}

export function botInput(m, mem = (m.mem ||= {}), skill = 1) {
  const inp = noInput(), w = m.w, p = w.p, g = m.g, b = m.beat;
  if (m.phase === 'go') { steer(w, g.at, inp); if (dist(p, g.at) < 3) inp.hit.interact = true; return unstick(m, inp, mem); }
  if (m.phase !== 'play') return inp;
  const near = list => list.filter(i => !i.got).sort((a, c) => dist(a, p) - dist(c, p))[0];
  switch (b.type) {
    case 'explore': case 'escort': case 'escape': case 'bridge': case 'stealth':
      steer(w, g.guide || g.cart || g.goal, inp); if (g.cart && dist(p, g.cart) < 5) { inp.mx = inp.mz = 0; return inp; } if (b.type === 'escape') { inp.held.sprint = true; evade(w, inp, skill); }
      if (b.type === 'bridge' && g.volley) inp.held.block = true;
      if (b.type === 'escort' && g.wait) { inp.mx = inp.mz = 0; }
      if (b.type === 'stealth' && g.t < 60) sneak(m, inp, mem);
      break;
    case 'search': case 'gather': { const i = near(g.items); if (i) { steer(w, i, inp); if (b.type === 'search' && dist(p, i) < 2.5) inp.hit.interact = true; } break; }
    case 'chase': steer(w, g.how === 'reach' ? g.goal : g.runner, inp); inp.held.sprint = true; evade(w, inp, skill); break;
    case 'fly': steer(w, g.rings[g.ring], inp); break;
    case 'survive': if (g.dash) { steer(w, g.goal, inp); evade(w, inp, skill); break; } if (g.safe && skill > 0.3) { steer(w, g.safe, inp); evade(w, inp, skill); break; } fightInput(w, inp, mem); if (!inp.mx && !inp.mz && Math.hypot(p.x, p.z) > 8) steer(w, { x: 0, z: 0 }, inp); break;
    default: fightInput(w, inp, mem, skill); if (b.type === 'command') inp.hit.interact = true;
  }
  return unstick(m, inp, mem);
}
/** Sidesteps marked ground without giving up the way ahead. */
function evade(w, inp, skill) {
  if (skill <= 0.3) return; const p = w.p;
  for (const z of w.zones) {
    if (z.team !== 1 || z.warn - z.t > 0.7) continue;
    const ax = p.x + inp.mx * 2, az = p.z + inp.mz * 2;
    if (Math.hypot(ax - z.x, az - z.z) > z.r + 0.5 && dist(z, p) > z.r + 0.3) continue;
    const side = (z.x - p.x) * inp.mz - (z.z - p.z) * inp.mx > 0 ? -1 : 1, x = inp.mx, y = inp.mz;
    inp.mx = y * side * 0.9 + x * 0.4; inp.mz = -x * side * 0.9 + y * 0.4;
    if (z.warn - z.t < 0.3 && dist(z, p) < z.r) inp.hit.dodge = true;
    return;
  }
}
/** Picks the heading that gains ground while staying out of sight. */
function sneak(m, inp, mem) {
  const g = m.g, w = m.w, p = w.p;
  if (g.lureCd <= 0 && g.guards.some(f => dist(f, p) < 11) && (g.alert > 0.15 || (mem.wait || 0) > 60)) { inp.hit.a0 = true; mem.wait = 0; }
  const risk = (x, z) => { let r = 0; for (const f of g.guards) { if (f.lured > 0.8) continue; const d = Math.hypot(x - f.x, z - f.z) - (f.ai === 'giant' ? f.r : 0); if (d < 2.6) r += 10; else if (d < f.sight + 0.8 && canSee(w.L, f, { x, z })) { const a = Math.abs(angDiff(f.yaw, Math.atan2(x - f.x, z - f.z))); r += a < 0.8 ? 6 : a < 1.4 ? 1.5 : 0.3; } } return r; };
  const here = risk(p.x, p.z), d0 = dist(p, g.goal); let best = -here, bx = 0, bz = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283, x = p.x + Math.sin(a) * 2.5, z = p.z + Math.cos(a) * 2.5; if (!free(w.L, x, z, 0.5)) continue;
    const s = d0 - Math.hypot(x - g.goal.x, z - g.goal.z) - risk(x, z) * (g.alert > 0.4 ? 2 : 1) + (mem.dir === i ? 0.3 : 0);
    if (s > best) { best = s; bx = Math.sin(a); bz = Math.cos(a); mem.pick = i; }
  }
  if (!bx && !bz) { mem.wait = (mem.wait || 0) + 1; if (mem.wait > 240) return; } else mem.dir = mem.pick;
  inp.mx = bx; inp.mz = bz;
}
function unstick(m, inp, mem) {
  const p = m.w.p; mem.k = (mem.k || 0) + 1;
  if (mem.k % 60 === 0) { if (mem.last && dist(mem.last, p) < 0.5 && (inp.mx || inp.mz)) mem.jig = 40; mem.last = { x: p.x, z: p.z }; }
  if (mem.jig > 0) { mem.jig--; const x = inp.mx; inp.mx = -inp.mz; inp.mz = x; }
  return inp;
}

/** Plays a mission to the end headlessly. */
export function autoplay(m, { limit = 900, skill = 1, onStep } = {}) {
  const dt = 1 / 30; let n = 0;
  while (m.phase !== 'done' && m.time < limit) {
    if (m.phase === 'failed') { if (m.fails > 4) { (m.gaveUp ||= []).push(m.beat.type + ':' + m.i); m.skip(); } else m.retry(); continue; }
    if (m.ui) { botUi(m); if (m.ui?.kind === 'game') m.step(dt); else m.time += 0.01; }
    else m.step(dt, botInput(m, undefined, skill));
    onStep?.(m); m.events.length = 0; n++;
  }
  return m;
}
