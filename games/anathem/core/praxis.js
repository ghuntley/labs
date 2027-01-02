// The praxis engines. World engines move the player through the scene; board
// engines are played on a panel. Every engine ends with a score in 0..1 and
// can be driven by `auto` for tests and attract mode.
import { T } from './tuning.js';
import { clamp, dist, wrapAngle } from './util.js';
import { walker, goTo, follow, pathLen, knock, halt } from './move.js';

export const WORLD = new Set(['course', 'stealth', 'gather', 'vlor']);

export function createPraxis(def, g) {
  const P = { def, kind: def.kind, g, r: g.r, t: 0, done: false, score: 0, prog: 0, status: '', world: WORLD.has(def.kind), limit: 0, pace: g.pace, quick: g.quick, endT: 0, note: '' };
  P.emit = (type, o = {}) => g.ev.push({ type, ...o });
  P.finish = (score, note = '') => { if (P.done) return; P.done = true; P.score = clamp(score, 0.15, 1); P.prog = 1; P.note = note; P.emit('praxisEnd', { score: P.score }); };
  P.input = () => {}; P.update = () => {}; P.auto = () => {};
  ENGINES[def.kind](P);
  return P;
}
export function stepPraxis(P, dt, inp) {
  if (P.done) { P.endT += dt; return; }
  P.t += dt; P.update(dt, inp);
}

// ---------------------------------------------------------------- helpers
function route(g, n, from, minD = 9, maxD = 20) {
  const L = g.L, used = new Set(), out = []; let cur = from;
  const size = L.bounds.r || Math.max(L.bounds.w, L.bounds.d); const k = clamp(size / 22, 0.45, 1.2);
  for (let i = 0; i < n; i++) {
    let best = null, bs = 1e9;
    for (const s of L.spots) {
      if (used.has(s)) continue; const d = dist(cur, s);
      const sc = Math.abs(d - (minD + maxD) / 2 * k) + g.r() * 6 * k;
      if (sc < bs) { bs = sc; best = s; }
    }
    if (!best) { used.clear(); best = L.spots[i % L.spots.length]; }
    used.add(best); out.push({ x: best.x, z: best.z }); cur = best;
  }
  return out;
}
function steer(P, inp, x, z, sprint = true) {
  const b = P.g.p, A = P.nav || (P.nav = { t: 0 });
  if (!A.goal || Math.hypot(A.goal.x - x, A.goal.z - z) > 0.5 || (A.t -= 1 / 60) < 0) { A.goal = { x, z }; A.path = P.g.L.nav.path(b.x, b.z, x, z); A.t = 1.5; }
  while (A.path.length > 1 && dist(b, A.path[0]) < 0.6) A.path.shift();
  const t = A.path[0] || A.goal, dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz) || 1;
  inp.x = dx / d; inp.z = dz / d; inp.sprint = sprint && b.stam > 20;
}
const timed = (P, s) => { P.limit = P.pace.timer ? s * P.pace.timer : 0; };
const overtime = P => P.limit && P.t > P.limit;

// ---------------------------------------------------------------- engines
const ENGINES = {
  course(P) {
    const g = P.g, d = P.def, names = d.gates;
    const n = P.quick ? 3 : Math.min(names.length, T.courseGates);
    P.gates = route(g, n, g.p).map((p, i) => ({ ...p, name: names[i === n - 1 ? names.length - 1 : i] }));
    P.i = 0; P.hits = 0; P.haz = []; P.hazT = 2; P.blind = !!d.blind;
    let len = 0, c = g.p; for (const q of P.gates) { len += pathLen(c, g.L.nav.path(c.x, c.z, q.x, q.z)); c = q; }
    P.par = len / (T.runSpeedMps * 0.85) + 3;
    timed(P, P.par * 2.2 + 10);
    if (d.race) { P.rival = walker(g.rival.x, g.rival.z, g.rival.yaw); P.rival.x = g.p.x + 1.2; P.rival.z = g.p.z; Object.assign(P.rival, g.L.nav.snap(P.rival.x, P.rival.z)); P.rival.i = 0; P.rival.wait = 0.8; goTo(P.rival, g.L, P.gates[0].x, P.gates[0].z); P.rivalDone = 0; }
    const end = () => {
      let s = 1 - P.hits * T.hazardCost - clamp((P.t - P.par) / P.par, 0, 0.5);
      if (P.rival) s = P.rivalDone ? 0.55 - clamp((P.t - P.rivalDone) / 20, 0, 0.3) : Math.max(0.8, s);
      P.finish(s, P.rival ? (P.rivalDone ? 'You arrived second.' : 'You arrived first.') : P.hits ? `Struck ${P.hits} time${P.hits > 1 ? 's' : ''}.` : 'A clean run.');
    };
    P.target = () => P.gates[P.i];
    P.update = dt => {
      const q = P.gates[P.i], b = g.p;
      if (dist(b, q) < T.gateRadiusM) {
        P.emit('gate', { x: q.x, z: q.z, i: P.i, name: q.name }); P.i++; P.prog = P.i / n;
        if (P.i >= n) return end();
      }
      P.status = `${P.i}/${n} · ${P.gates[P.i].name}`;
      if (P.rival && !P.rivalDone) {
        const R = P.rival;
        if ((R.wait -= dt) <= 0) {
          const lead = clamp((P.i - R.i) * T.rivalRubber, -T.rivalRubber, T.rivalRubber);
          if (follow(R, T.runSpeedMps * 0.86 * P.pace.rival * (1 + lead), dt)) { R.i++; if (R.i >= n) { P.rivalDone = P.t; P.emit('rivalWon'); } else goTo(R, g.L, P.gates[R.i].x, P.gates[R.i].z); }
        }
      }
      if (d.hazard) {
        if ((P.hazT -= dt) <= 0) {
          P.hazT = T.hazardEveryS / P.pace.rival * (0.7 + P.r() * 0.6);
          const first = !P.fired; P.fired = true; // the first one misses
          const lead = first ? 0 : P.r.range(0.3, 1.1), off = first ? 4 : 1.8;
          const h = { x: b.x + b.vx * lead + P.r.range(-off, off) + (first ? 4 : 0), z: b.z + b.vz * lead + P.r.range(-off, off), t: 0, warn: T.hazardWarnS * P.pace.window, r: T.hazardRadiusM, hit: false };
          P.haz.push(h); P.emit('warn', { x: h.x, z: h.z });
        }
        for (const h of P.haz) {
          h.t += dt;
          if (!h.hit && h.t >= h.warn) { h.hit = true; P.emit('impact', { x: h.x, z: h.z, kind: d.hazard }); if (dist(b, h) < h.r * T.hurtRadiusK + 0.3 && knock(b, h.x, h.z)) { P.hits++; P.emit('hurt'); } }
        }
        P.haz = P.haz.filter(h => h.t < h.warn + 0.8);
      }
      if (overtime(P)) P.finish(0.2 + 0.3 * P.prog, 'Time ran out.');
    };
    P.auto = inp => { const q = P.gates[P.i]; if (q) steer(P, inp, q.x, q.z); };
  },

  stealth(P) {
    const g = P.g, d = P.def;
    P.goals = route(g, P.quick ? 1 : d.goals.length, g.p, 12, 22).map((p, i) => ({ ...p, name: d.goals[i] }));
    P.i = 0; P.seen = 0; P.alert = 0; P.safe = { x: g.p.x, z: g.p.z };
    timed(P, 100);
    P.guards = [0, 1].slice(0, P.quick ? 0 : 2).map(i => {
      const a = P.goals[i % P.goals.length], far = g.L.spots.filter(s => dist(s, a) > 8 && dist(s, g.p) > 10);
      const s = far[(i * 5 + 2) % Math.max(1, far.length)] || g.L.spots[i];
      const w = walker(s.x, s.z); w.a = { x: s.x, z: s.z }; w.b = g.L.nav.snap(a.x + (s.x - a.x) * 0.45, a.z + (s.z - a.z) * 0.45); w.to = 1; goTo(w, g.L, w.b.x, w.b.z); w.see = 0; return w;
    });
    P.target = () => P.goals[P.i];
    const half = T.watchHalfAngleDeg * Math.PI / 180;
    P.update = (dt, inp) => {
      const b = g.p; b.cap = inp.sprint ? T.sneakSpeedMps : 0; P.sneaking = !!inp.sprint;
      let seen = false; P.hide = Math.max(0, (P.hide || 0) - dt);
      for (const w of P.guards) {
        if (w.wait > 0) { w.wait -= dt; w.speed = 0; w.yaw += dt * 0.9; }
        else if (follow(w, 2.2 * P.pace.rival, dt)) { w.wait = 1.6; w.to ^= 1; const t = w.to ? w.b : w.a; goTo(w, g.L, t.x, t.z); }
        const dd = dist(w, b), range = T.watchRangeM * (P.sneaking ? 0.6 : 1) * (b.dashT > 0 ? 1.3 : 1);
        w.see = !P.hide && dd < range && (dd < 1.5 || Math.abs(wrapAngle(Math.atan2(b.x - w.x, b.z - w.z) - w.yaw)) < half) && g.L.nav.clear(w.x, w.z, b.x, b.z) ? 1 : 0;
        if (w.see) seen = true;
      }
      if (seen && P.alert === 0) P.emit('notice');
      P.alert = clamp(P.alert + (seen ? dt / (T.watchNoticeS * P.pace.window) : -dt * 0.6), 0, 1);
      if (P.alert >= 1) { P.seen++; P.alert = 0; P.hide = 3; b.x = P.safe.x; b.z = P.safe.z; halt(b); P.emit('caught'); for (const w of P.guards) { w.wait = 0; w.to = 0; goTo(w, g.L, w.a.x, w.a.z); } }
      const q = P.goals[P.i];
      if (dist(b, q) < T.gateRadiusM) {
        P.emit('gate', { x: q.x, z: q.z, i: P.i, name: q.name }); P.safe = { x: q.x, z: q.z }; P.i++; P.prog = P.i / P.goals.length;
        if (P.i >= P.goals.length) { b.cap = 0; return P.finish(1 - P.seen * 0.15, P.seen ? `Spotted ${P.seen} time${P.seen > 1 ? 's' : ''}.` : 'Never seen.'); }
      }
      P.status = `${P.i}/${P.goals.length} · ${P.goals[P.i].name}`;
      if (overtime(P)) { b.cap = 0; P.finish(0.2 + 0.3 * P.prog, 'The bells stopped.'); }
    };
    P.auto = inp => { const q = P.goals[P.i]; if (q) { steer(P, inp, q.x, q.z, false); inp.sprint = P.alert > 0; } };
  },

  gather(P) {
    const g = P.g, d = P.def, n = P.quick ? 2 : T.gatherItems;
    const near = g.L.spots.slice().sort((a, b) => dist(a, g.p) - dist(b, g.p));
    P.dest = { ...near[1], name: d.dest };
    const pool = near.slice(3).filter(s => dist(s, P.dest) > 5);
    P.items = P.r.shuffle(pool).slice(0, n).map(s => ({ x: s.x, z: s.z, got: false }));
    P.carry = 0; P.max = d.carry; P.got = 0; P.total = P.items.length;
    let len = 0; for (const it of P.items) len += dist(it, P.dest) * 1.3;
    P.par = len / T.runSpeedMps + 6; timed(P, P.par * 2.5 + 10);
    P.target = () => (P.carry >= P.max || P.items.every(i => i.got) ? P.dest : P.items.filter(i => !i.got).sort((a, b) => dist(a, g.p) - dist(b, g.p))[0]);
    P.update = () => {
      const b = g.p;
      for (const it of P.items) if (!it.got && P.carry < P.max && dist(b, it) < T.moteRadiusM + 0.3) { it.got = true; P.carry++; P.emit('pick', { x: it.x, z: it.z, n: P.carry }); }
      b.boost = P.carry ? 0.92 : 1;
      if (P.carry && dist(b, P.dest) < T.gateRadiusM + 0.3) {
        P.got += P.carry; P.emit('deliver', { x: P.dest.x, z: P.dest.z, n: P.carry }); P.carry = 0; P.prog = P.got / P.total;
        if (P.got >= P.total) { b.boost = 1; return P.finish(1 - clamp((P.t - P.par) / P.par, 0, 0.6), 'All delivered.'); }
      }
      P.status = `${P.got}/${P.total} delivered · carrying ${P.carry}/${P.max}`;
      if (overtime(P)) { b.boost = 1; P.finish(0.2 + 0.3 * P.prog, 'Time ran out.'); }
    };
    P.auto = inp => { const q = P.target(); if (q) steer(P, inp, q.x, q.z); };
  },

  vlor(P) {
    const g = P.g, n = P.quick ? 3 : T.vlorRounds;
    // find an open patch
    const c = g.L.spots.slice(0, 12).sort((a, b) => dist(a, g.p) - dist(b, g.p)).find(s => g.L.nav.clear(s.x, s.z, s.x, s.z - 2.2) && g.L.nav.ok(s.x, s.z - 2.2)) || { x: g.p.x, z: g.p.z };
    halt(g.p); g.p.x = c.x; g.p.z = c.z; g.p.yaw = Math.PI;
    P.foe = { x: c.x, z: c.z - 1.9, yaw: 0, key: P.def.foe }; P.lock = true;
    P.round = 0; P.n = n; P.pts = 0; P.st = 'wait'; P.stT = 1.2; P.side = 0; P.combo = 0; P.last = '';
    P.win = T.vlorWindowMs / 1000 * P.pace.window; P.perf = T.vlorPerfectMs / 1000 * P.pace.window;
    const next = (res, v) => { P.pts += v; P.round++; P.prog = P.round / n; P.last = res; P.combo = v ? P.combo + 1 : 0; P.st = 'rest'; P.stT = 0.9; P.emit('vlor', { res, side: P.side, combo: P.combo }); };
    P.update = dt => {
      P.status = `Exchange ${Math.min(n, P.round + 1)}/${n}`; P.stT -= dt;
      if (P.st === 'wait' || P.st === 'rest') {
        if (P.stT <= 0) {
          if (P.round >= n) return P.finish(P.pts / n, `${Math.round(P.pts / n * 100)}% countered.`);
          P.side = P.r() < 0.5 ? -1 : 1; P.wind = T.vlorWindupS * (1.25 - 0.4 * P.round / n) * (P.round === 0 ? 1.4 : 1) * Math.sqrt(P.pace.window); P.st = 'wind'; P.stT = P.wind;
          P.emit('windup', { side: P.side });
        }
      } else if (P.st === 'wind' && P.stT < -P.win) next('hit', 0);
    };
    P.input = side => {
      if (P.st !== 'wind') return;
      if (side !== P.side) return next('hit', 0);
      const e = Math.abs(P.stT);
      if (e > P.win) return next('early', 0);
      e <= P.perf ? next('perfect', 1) : next('good', 0.75);
    };
    P.auto = () => { if (P.st === 'wind' && P.stT < 0.03) P.input(P.side); };
  },

  rhythm(P) {
    const d = P.def, beat = 60 / d.bpm, n = P.quick ? 5 : T.beatCount;
    P.lanes = d.lanes; P.beat = beat; P.lead = T.beatLeadS; P.win = T.beatWindowMs / 1000 * P.pace.window; P.perf = T.beatPerfectMs / 1000 * P.pace.window;
    P.notes = []; let t = P.lead + 0.6, lane = 0;
    for (let i = 0; i < n; i++) {
      lane = d.lanes === 2 ? (i % 4 === 3 ? 1 - lane : P.r() < 0.6 ? 1 - lane : lane) : (lane + 1 + (P.r() < 0.3 ? 1 : 0)) % d.lanes;
      P.notes.push({ t, lane, w: d.words[d.sound === 'bell' || d.lanes === 3 ? lane : i % d.words.length], res: '' });
      t += beat * (i % 8 === 7 ? 2 : i > 8 && (i % 4 === 1 || i % 4 === 2) ? 0.5 : 1);
    }
    P.pts = 0; P.judged = 0; P.combo = 0; P.last = ''; P.tick = -1;
    const judge = (nt, res, v) => { nt.res = res; P.pts += v; P.judged++; P.prog = P.judged / n; P.last = res; P.combo = v ? P.combo + 1 : 0; P.emit('note', { res, lane: nt.lane, combo: P.combo, i: P.notes.indexOf(nt) }); };
    P.update = () => {
      const k = Math.floor((P.t - (P.lead + 0.6)) / beat); if (k !== P.tick) { P.tick = k; P.emit('tick', { k }); }
      for (const nt of P.notes) if (!nt.res && P.t - nt.t > P.win) judge(nt, 'miss', 0);
      P.status = `${P.judged}/${n}` + (P.combo > 2 ? ` · ${P.combo} in a row` : '');
      if (P.judged >= n && P.t > P.notes[n - 1].t + 0.6) P.finish(P.pts / n, `${Math.round(P.pts / n * 100)}% in time.`);
    };
    P.input = lane => {
      let best = null; for (const nt of P.notes) if (!nt.res && nt.lane === lane && Math.abs(nt.t - P.t) <= P.win && (!best || Math.abs(nt.t - P.t) < Math.abs(best.t - P.t))) best = nt;
      if (!best) { P.emit('tap', { lane }); return; }
      Math.abs(best.t - P.t) <= P.perf ? judge(best, 'perfect', 1) : judge(best, 'good', 0.7);
    };
    P.auto = () => { for (const nt of P.notes) if (!nt.res && Math.abs(nt.t - P.t) < 0.02) P.input(nt.lane); };
  },

  track(P) {
    const pin = P.def.style === 'pin';
    P.cx = 0.5; P.cy = 0.5; P.tx = 0.5; P.ty = 0.5; P.trail = []; P.on = false; P.acc = 0;
    const ph = P.r() * 6, sp = (0.8 + P.pace.rival * 0.2) / Math.sqrt(P.pace.window);
    P.at = t => { t *= sp; return [0.5 + 0.36 * Math.sin(t * 0.55 + ph) * (0.8 + 0.2 * Math.sin(t * 0.21)), 0.5 + 0.3 * Math.sin(t * 0.83 + ph * 2) ]; };
    if (pin) {
      P.n = P.quick ? 3 : T.pinCount; P.k = 0; P.hits = 0; P.marks = []; P.life = T.pinLifeS * P.pace.window; P.rad = T.pinRadius * Math.sqrt(P.pace.window);
      const spawn = () => { const u = P.k / P.n; P.spark = { x: 0.15 + 0.7 * u + P.r.range(-0.06, 0.06), y: 0.8 - 0.55 * Math.sin(u * 1.7) + P.r.range(-0.06, 0.06), t: 0 }; P.emit('spark'); };
      P.gap = 0.8; P.spark = null;
      const res = ok => { if (ok) { P.hits++; P.marks.push({ x: P.spark.x, y: P.spark.y }); } P.emit(ok ? 'good' : 'bad', { x: P.spark.x, y: P.spark.y }); P.spark = null; P.k++; P.prog = P.k / P.n; P.gap = 0.45; };
      P.update = (dt, inp) => {
        P.cx = clamp(P.cx + inp.x * 0.9 * dt, 0, 1); P.cy = clamp(P.cy + inp.z * 0.9 * dt, 0, 1);
        P.status = `${P.hits} pinned · ${P.n - P.k} left`;
        if (P.spark) { if ((P.spark.t += dt) > P.life) res(false); }
        else if ((P.gap -= dt) <= 0) { if (P.k >= P.n) return P.finish(P.hits / P.n, `${P.hits} of ${P.n} sparks pinned.`); spawn(); }
      };
      P.input = (c) => {
        if (c.move) { P.cx = c.x; P.cy = c.y; return; }
        if (c.x !== undefined) { P.cx = c.x; P.cy = c.y; }
        if (P.spark && Math.hypot(P.cx - P.spark.x, P.cy - P.spark.y) < P.rad) res(true); else P.emit('tap', {});
      };
      P.auto = () => { if (P.spark && P.spark.t > 0.3) P.input({ x: P.spark.x, y: P.spark.y }); };
      return;
    }
    P.dur = P.quick ? 3 : T.trackTimeS; P.rad = T.trackRadius * Math.sqrt(P.pace.window); [P.tx, P.ty] = P.at(0); P.cx = P.tx; P.cy = P.ty; P.grace = 1;
    P.update = (dt, inp) => {
      P.cx = clamp(P.cx + inp.x * 0.8 * dt, 0, 1); P.cy = clamp(P.cy + inp.z * 0.8 * dt, 0, 1);
      if ((P.grace -= dt) > 0) { P.status = 'Get ready'; return; }
      const t = P.t - 1; [P.tx, P.ty] = P.at(t);
      const on = Math.hypot(P.cx - P.tx, P.cy - P.ty) < P.rad; if (on !== P.on) { P.on = on; P.emit(on ? 'lock' : 'unlock'); }
      if (on) P.acc += dt;
      if (!P.trail.length || t - P.trail[P.trail.length - 1][2] > 0.1) P.trail.push([P.tx, P.ty, t, on]);
      P.prog = clamp(t / P.dur, 0, 1); P.status = `${Math.round(P.acc / Math.max(t, 0.1) * 100)}% on target`;
      if (t >= P.dur) P.finish(P.acc / P.dur / 0.85, `Held ${P.def.label.toLowerCase()} ${Math.round(P.acc / P.dur * 100)}% of the time.`);
    };
    P.input = c => { P.cx = clamp(c.x, 0, 1); P.cy = clamp(c.y, 0, 1); };
    P.auto = () => P.input({ x: P.tx, y: P.ty });
  },

  align(P) {
    const n = P.quick ? 2 : 3;
    P.rings = Array.from({ length: n }, (_, i) => ({ a: (70 + P.r() * 220) * (i % 2 ? -1 : 1), sym: P.def.style === 'tri' ? 120 : P.def.style === 'ico' ? 72 : 360, ok: false }));
    for (const r of P.rings) { r.a = wrap(r.a, r.sym); if (Math.abs(r.a) < 25) r.a = r.sym === 360 ? 140 : r.sym * 0.4; }
    P.sel = 0; P.tol = T.alignTolDeg * P.pace.window; P.hold = 0; timed(P, T.puzzleTimeS * 0.7);
    const check = () => { P.rings.forEach((r, i) => { const ok = Math.abs(r.a) <= P.tol; if (ok && !r.ok) P.emit('good', { i }); r.ok = ok; }); P.prog = P.rings.filter(r => r.ok).length / n; };
    P.input = c => {
      if (c.sel !== undefined) { P.sel = (c.sel + n) % n; P.emit('tap'); }
      if (c.rot) { const r = P.rings[c.i ?? P.sel]; r.a = wrap(r.a + c.rot, r.sym); check(); }
    };
    P.update = (dt, inp) => {
      if (inp.x) P.input({ rot: inp.x * T.alignSpeedDeg * dt });
      P.status = `${P.rings.filter(r => r.ok).length}/${n} aligned`;
      if (P.rings.every(r => r.ok)) { for (const r of P.rings) r.a *= Math.exp(-10 * dt); if ((P.hold += dt) > 0.6) P.finish(1 - clamp((P.t - 15) / 60, 0, 0.5), 'The forms agree.'); }
      else P.hold = 0;
      if (overtime(P)) P.finish(0.2 + 0.4 * P.prog, 'Time ran out.');
    };
    P.auto = (inp, dt) => { const i = P.rings.findIndex(r => !r.ok); if (i >= 0) { P.sel = i; const r = P.rings[i]; P.input({ rot: -Math.sign(r.a) * Math.min(Math.abs(r.a), 300 * dt) }); } };
  },

  orbit(P) {
    P.rounds = P.quick ? P.def.rounds.slice(0, 1) : P.def.rounds; P.k = 0; P.inc = 40; P.ecc = 0.3; P.hold = 0; P.sel = 0; P.pts = 0; P.rt = 0; P.gap = 0;
    P.ti = T.orbitTolInc * P.pace.window; P.te = T.orbitTolEcc * P.pace.window;
    const setup = () => { const R = P.rounds[P.k]; P.inc = R.inc > 55 ? 15 : 95; P.ecc = R.ecc > 0.35 ? 0.05 : 0.65; P.rt = 0; P.hold = 0; };
    setup(); timed(P, T.puzzleTimeS);
    P.goal = () => P.rounds[Math.min(P.k, P.rounds.length - 1)];
    P.input = c => { if (P.gap > 0) return; if (c.inc !== undefined) P.inc = clamp(c.inc, 0, 120); if (c.ecc !== undefined) P.ecc = clamp(c.ecc, 0, 0.8); if (c.sel !== undefined) P.sel = c.sel; };
    P.update = (dt, inp) => {
      if (P.gap > 0) { if ((P.gap -= dt) <= 0) { if (++P.k >= P.rounds.length) return P.finish(P.pts / P.rounds.length, 'Every orbit solved.'); setup(); } return; }
      P.rt += dt;
      if (inp.x) P.input({ ecc: P.ecc + inp.x * 0.4 * dt }); if (inp.z) P.input({ inc: P.inc - inp.z * 50 * dt });
      const R = P.goal(); P.okI = Math.abs(P.inc - R.inc) <= P.ti; P.okE = Math.abs(P.ecc - R.ecc) <= P.te;
      P.status = `Orbit ${P.k + 1}/${P.rounds.length}`;
      if (P.okI && P.okE) { if ((P.hold += dt) > 0.7) { P.pts += 1 - clamp((P.rt - 8) / 30, 0, 0.5); P.gap = 1; P.prog = (P.k + 1) / P.rounds.length; P.emit('good'); } } else P.hold = 0;
      if (overtime(P)) P.finish(0.2 + 0.5 * P.prog, 'Time ran out.');
    };
    P.auto = (inp, dt) => { const R = P.goal(); P.input({ inc: P.inc + clamp(R.inc - P.inc, -120 * dt, 120 * dt), ecc: P.ecc + clamp(R.ecc - P.ecc, -dt, dt) }); };
  },

  judge(P) {
    P.bins = P.def.bins; P.items = P.r.shuffle(P.def.items).slice(0, P.quick ? 2 : 6); P.k = 0; P.right = 0; P.it = 0; P.shown = null; P.per = P.pace.timer ? T.judgeTimeS * P.pace.timer : 0; P.hist = [];
    const res = b => {
      const it = P.items[P.k], ok = b === it[1]; if (ok) P.right++;
      P.shown = { b, ok, why: it[2], t: 0 }; P.hist.push(ok); P.emit(ok ? 'good' : 'bad', { i: P.right });
    };
    P.input = b => {
      if (P.shown) { if (P.shown.t > 0.35) advance(); return; }
      if (b >= 0 && b < P.bins.length) res(b);
    };
    const advance = () => { P.shown = null; P.it = 0; P.k++; P.prog = P.k / P.items.length; if (P.k >= P.items.length) P.finish(P.right / P.items.length, `${P.right} of ${P.items.length} judged well.`); };
    P.update = dt => {
      P.status = `${Math.min(P.k + 1, P.items.length)}/${P.items.length}`;
      if (P.shown) { P.shown.t += dt; if (P.shown.t > (P.quick ? 0.4 : P.shown.ok ? 1.8 : 3)) advance(); return; }
      P.it += dt; if (P.per && P.it > P.per) res(-1);
    };
    P.auto = () => { if (!P.shown && P.it > 0.5) P.input(P.items[P.k][1]); else if (P.shown && P.shown.t > 0.6) P.input(0); };
  },

  memory(P) {
    P.glyphs = P.def.glyphs; P.rounds = P.quick ? 1 : P.def.rounds || T.memRounds; P.k = 0; P.seq = [P.r.int(0, 3), P.r.int(0, 3)]; P.miss = 0; P.lit = -1; P.litT = 0;
    const show = () => { P.st = 'show'; P.stT = -0.6; P.i = 0; P.idx = -1; };
    P.seq.push(P.r.int(0, 3)); show();
    const dur = T.memShowS * Math.sqrt(P.pace.window);
    P.update = dt => {
      if ((P.litT -= dt) <= 0) P.lit = -1;
      P.status = `Passage ${Math.min(P.k + 1, P.rounds)}/${P.rounds} · ` + (P.st === 'show' ? 'watch' : 'recite');
      if (P.st === 'show') {
        P.stT += dt; const i = Math.floor(P.stT / dur);
        if (i >= P.seq.length) { P.st = 'recite'; P.i = 0; P.stT = 0; }
        else if (i >= 0 && i !== P.idx) { P.idx = i; P.lit = P.seq[i]; P.litT = dur * 0.7; P.emit('tone', { i: P.lit }); }
      } else if (P.st === 'pause') { if ((P.stT -= dt) <= 0) { if (P.k >= P.rounds) return P.finish(1 - P.miss * 0.2, P.miss ? `${P.miss} slip${P.miss > 1 ? 's' : ''}.` : 'Word perfect.'); show(); } }
      else P.stT += dt;
    };
    P.input = i => {
      if (P.st !== 'recite') return;
      P.lit = i; P.litT = 0.25; P.emit('tone', { i });
      if (i !== P.seq[P.i]) { P.miss++; P.emit('bad'); P.st = 'pause'; P.stT = 1; if (P.miss >= 4) P.k = P.rounds; return; }
      if (++P.i >= P.seq.length) { P.k++; P.prog = P.k / P.rounds; P.emit('good'); P.seq.push(P.r.int(0, 3)); if (P.k === 1) P.seq.push(P.r.int(0, 3)); P.st = 'pause'; P.stT = 0.8; }
    };
    P.auto = () => { if (P.st === 'recite' && P.litT <= -0.05) P.input(P.seq[P.i]); };
  },

  teglon(P) {
    const n = P.quick ? 1 : 2; P.k = 0; P.n = n; P.hints = 0; P.gap = 0; timed(P, T.puzzleTimeS * 1.5);
    const make = () => { const size = P.quick ? 3 : (P.def.hard ? 5 : 4); Object.assign(P, teglonBoard(P.r, size)); P.path = [P.sol[0]]; };
    make();
    P.adj = (a, b) => Math.abs((a % P.size) - (b % P.size)) + Math.abs(((a / P.size) | 0) - ((b / P.size) | 0)) === 1;
    P.input = c => {
      if (P.gap > 0) return;
      if (c === 'reset') { P.path = [P.sol[0]]; P.emit('tap'); return; }
      if (c === 'undo') { if (P.path.length > 1) P.path.pop(); P.emit('tap'); return; }
      if (c === 'hint') { let i = 0; while (i < P.path.length && P.path[i] === P.sol[i]) i++; P.path = P.sol.slice(0, Math.min(P.sol.length, i + 3)); P.hints++; P.emit('tap'); }
      else {
        const j = P.path.indexOf(c);
        if (j >= 0) { if (j < P.path.length - 1) { P.path.length = j + 1; P.emit('tap'); } return; }
        if (P.block.has(c) || !P.adj(P.path[P.path.length - 1], c)) return;
        P.path.push(c); P.emit('tone', { i: P.path.length % 8 });
      }
      P.prog = (P.k + P.path.length / P.sol.length) / n;
      if (P.path.length === P.sol.length && P.path[P.path.length - 1] === P.sol[P.sol.length - 1]) { P.emit('good'); P.gap = 1; }
      else if (P.path[P.path.length - 1] === P.sol[P.sol.length - 1]) P.emit('bad', { why: 'Some tiles are left untouched.' });
    };
    P.update = dt => {
      P.status = `Tiling ${P.k + 1}/${n} · ${P.path.length}/${P.sol.length} tiles`;
      if (P.gap > 0 && (P.gap -= dt) <= 0) { if (++P.k >= n) return P.finish(1 - P.hints * 0.12 - clamp((P.t - 50) / 120, 0, 0.3), 'One unbroken curve.'); make(); }
      if (overtime(P)) P.finish(0.2 + 0.5 * P.prog, 'The Teglon keeps its secret.');
    };
    P.auto = (inp, dt) => { if ((P.at = (P.at || 0) - dt) > 0) return; P.at = 0.08; let i = 0; while (i < P.path.length && P.path[i] === P.sol[i]) i++; if (i < P.path.length) P.input(P.path[i - 1]); else if (i < P.sol.length) P.input(P.sol[i]); };
  },

  graph(P) {
    P.list = P.quick ? P.def.graphs.slice(0, 1) : P.def.graphs; P.k = 0; P.miss = 0; P.gap = 0; P.from = -1; timed(P, T.puzzleTimeS * 1.3);
    const make = () => { const G = GRAPHS[P.list[P.k]]; P.G = G; P.edges = []; P.from = -1; };
    make();
    const reach = (a, b, E) => a === b || E.some(e => e[0] === a && reach(e[1], b, E));
    P.input = c => {
      if (P.gap > 0) return;
      if (c === 'undo') { P.edges.pop(); P.from = -1; P.emit('tap'); return; }
      if (P.from < 0) { P.from = c; P.emit('tap'); return; }
      const a = P.from; P.from = -1; if (a === c) return;
      const ex = P.edges.findIndex(e => e[0] === a && e[1] === c); if (ex >= 0) { P.edges.splice(ex, 1); P.emit('tap'); return; }
      if (reach(c, a, P.edges)) { P.miss++; P.emit('bad', { why: 'That would close a loop. The flow runs one way.' }); return; }
      if (!P.G.e.some(e => e[0] === a && e[1] === c)) { P.miss++; P.emit('bad', { why: P.G.e.some(e => e[0] === c && e[1] === a) ? 'The flow runs the other way.' : 'No flow joins those two.' }); return; }
      P.edges.push([a, c]); P.emit('tone', { i: P.edges.length });
      P.prog = (P.k + P.edges.length / P.G.e.length) / P.list.length;
      if (P.edges.length === P.G.e.length) { P.emit('good'); P.gap = 1.3; }
    };
    P.update = dt => {
      P.status = `${P.G.name} · ${P.edges.length}/${P.G.e.length}`;
      if (P.gap > 0 && (P.gap -= dt) <= 0) { if (++P.k >= P.list.length) return P.finish(1 - P.miss * 0.08, 'The flow is complete.'); make(); }
      if (overtime(P)) P.finish(0.2 + 0.5 * P.prog, 'Time ran out.');
    };
    P.auto = (inp, dt) => { if ((P.at = (P.at || 0) - dt) > 0 || P.gap > 0) return; P.at = 0.25; const e = P.G.e.find(e => !P.edges.some(f => f[0] === e[0] && f[1] === e[1])); if (e) { P.from = e[0]; P.input(e[1]); } };
  },

  cake(P) {
    // Choose two opposite corners on a grid of cuts; the square between them is served.
    P.rounds = [{ n: 4, want: 4, say: 'Cut a square that feeds four.' }, { n: 4, want: 16, say: 'Double its side. How many now?' }, { n: 4, want: 9, say: 'Try three on a side.' }, { n: 4, want: 8, say: 'Now exactly eight. Try tilting the square.' }];
    if (P.def.hard) P.rounds.push({ n: 6, want: 18, say: 'And eighteen, by the same proof.' });
    if (P.quick) P.rounds = [P.rounds[0], P.rounds[3]];
    P.k = 0; P.a = null; P.b = null; P.area = 0; P.gap = 0; P.tries = 0; P.msg = ''; timed(P, T.puzzleTimeS * 1.3);
    P.R = () => P.rounds[Math.min(P.k, P.rounds.length - 1)];
    P.corners = (a, b) => { const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, dx = (b[0] - a[0]) / 2, dy = (b[1] - a[1]) / 2; return [a, [cx - dy, cy + dx], b, [cx + dy, cy - dx]]; };
    P.input = p => {
      if (P.gap > 0) return;
      if (!P.a || P.b) { P.a = p; P.b = null; P.area = 0; P.msg = ''; P.emit('tap'); return; }
      if (p[0] === P.a[0] && p[1] === P.a[1]) { P.a = null; return; }
      const R = P.R(), C = P.corners(P.a, p);
      if (C.some(c => c[0] < -1e-6 || c[1] < -1e-6 || c[0] > R.n + 1e-6 || c[1] > R.n + 1e-6)) { P.msg = 'That square runs off the cake.'; P.a = p; P.emit('tap'); return; }
      P.b = p; P.area = ((p[0] - P.a[0]) ** 2 + (p[1] - P.a[1]) ** 2) / 2;
      if (P.area === R.want) { P.msg = `Exactly ${P.area}.`; P.emit('good'); P.gap = 1.3; P.prog = (P.k + 1) / P.rounds.length; }
      else { P.tries++; P.msg = `That feeds ${P.area}.`; P.emit('bad', { why: P.msg }); }
    };
    P.update = dt => {
      P.status = `Cut ${P.k + 1}/${P.rounds.length}`;
      if (P.gap > 0 && (P.gap -= dt) <= 0) { if (++P.k >= P.rounds.length) return P.finish(1 - Math.max(0, P.tries - 2) * 0.08, 'Perfectly correct.'); P.a = P.b = null; P.area = 0; P.msg = ''; }
      if (overtime(P)) P.finish(0.2 + 0.5 * P.prog, 'Arsibalt ate the cake.');
    };
    P.solve = () => { const R = P.R(); for (let x = 0; x <= R.n; x++) for (let y = 0; y <= R.n; y++) for (let u = 0; u <= R.n; u++) for (let v = 0; v <= R.n; v++) {
      if (((u - x) ** 2 + (v - y) ** 2) / 2 === R.want && P.corners([x, y], [u, v]).every(c => c[0] >= 0 && c[1] >= 0 && c[0] <= R.n && c[1] <= R.n)) return [[x, y], [u, v]]; } };
    P.auto = (inp, dt) => { if ((P.at = (P.at || 0) - dt) > 0 || P.gap > 0) return; P.at = 0.4; P.a = P.b = null; const [a, b] = P.solve(); P.input(a); P.input(b); };
  },
};

function wrap(a, sym) { a = ((a + sym / 2) % sym + sym) % sym; return a - sym / 2; }

// A random self-avoiding path that fills most of a grid.
export function teglonBoard(r, size) {
  const N = size * size, want = N - (size >= 5 ? 5 : size >= 4 ? 3 : 1);
  const nb = c => { const x = c % size, y = (c / size) | 0, o = []; if (x > 0) o.push(c - 1); if (x < size - 1) o.push(c + 1); if (y > 0) o.push(c - size); if (y < size - 1) o.push(c + size); return o; };
  for (let tries = 0; tries < 200; tries++) {
    const path = [r.int(0, size - 1) * size], seen = new Set(path); let budget = 3000;
    const dfs = () => {
      if (path.length === want) return (path[path.length - 1] % size) === size - 1;
      if (--budget < 0) return false;
      for (const c of r.shuffle(nb(path[path.length - 1]))) { if (seen.has(c)) continue; seen.add(c); path.push(c); if (dfs()) return true; path.pop(); seen.delete(c); }
      return false;
    };
    if (dfs()) return { size, sol: path, block: new Set(Array.from({ length: N }, (_, i) => i).filter(i => !seen.has(i))) };
  }
  const sol = []; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) sol.push(y * size + (y % 2 ? size - 1 - x : x));
  return { size, sol, block: new Set() };
}

// Nodes are [label, x, y] in 0..1; flow runs downward.
export const GRAPHS = {
  arrow: { name: "Halikaarn's Arrow", say: 'Simple Protism: one arrow from the Hylaean world down to ours.', n: [['Hylaean world', 0.5, 0.2], ['Arbre', 0.5, 0.8]], e: [[0, 1]] },
  train: { name: 'Freight Train', say: 'A chain of worlds, each less Protan than the one above. Link them from top to bottom.', n: [['Most Protan', 0.5, 0.12], ['Less Protan', 0.5, 0.38], ['Lesser still', 0.5, 0.63], ['Arbre', 0.5, 0.88]], e: [[0, 1], [1, 2], [2, 3]] },
  squad: { name: 'Firing Squad', say: 'Three unrelated Hylaean worlds each feed Arbre directly.', n: [['World I', 0.2, 0.2], ['World II', 0.5, 0.2], ['World III', 0.8, 0.2], ['Arbre', 0.5, 0.8]], e: [[0, 3], [1, 3], [2, 3]] },
  delta: { name: 'Reverse Delta', say: 'Each pair of upper worlds feeds the world beneath it, and both of those feed Arbre.', n: [['I', 0.14, 0.14], ['II', 0.38, 0.14], ['III', 0.62, 0.14], ['IV', 0.86, 0.14], ['Lesser I', 0.26, 0.5], ['Lesser II', 0.74, 0.5], ['Arbre', 0.5, 0.86]], e: [[0, 4], [1, 4], [2, 5], [3, 5], [4, 6], [5, 6]] },
  strider: { name: 'The Strider', say: 'The upper world feeds both middle worlds. Each middle world feeds both inhabited cosmi.', n: [['Upper world', 0.5, 0.12], ['Middle I', 0.28, 0.5], ['Middle II', 0.72, 0.5], ['Arbre', 0.28, 0.88], ['Other cosmos', 0.72, 0.88]], e: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 3], [2, 4]] },
  wick: { name: 'The Wick', say: 'Each world feeds every world in the row just below it. Arbre itself becomes a source.', n: [['Up-Wick I', 0.3, 0.12], ['Up-Wick II', 0.7, 0.12], ['Arbre', 0.5, 0.5], ['Down-Wick I', 0.3, 0.88], ['Down-Wick II', 0.7, 0.88]], e: [[0, 2], [1, 2], [2, 3], [2, 4]] },
  hemn: { name: 'Before the collision', say: 'Link the bottle\'s states in order of time, top to bottom.', n: [['t = 0 · kicked', 0.25, 0.15], ['t = 1 · sliding', 0.6, 0.4], ['t = 2 · nearing', 0.35, 0.65], ['t = 3 · contact', 0.7, 0.88]], e: [[0, 1], [1, 2], [2, 3]] },
  hemn2: { name: 'The hairpin', say: 'At contact the path splits: follow the bottle and the potato onward.', n: [['Approach', 0.5, 0.12], ['Contact', 0.5, 0.42], ['Bottle rebounds', 0.25, 0.68], ['Potato rolls', 0.75, 0.68], ['Both at rest', 0.5, 0.92]], e: [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4]] },
};
