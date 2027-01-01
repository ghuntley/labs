// The sous-chef. Reads the kitchen, picks one small job at a time and walks
// it out through the same controls a person uses.
import { T } from './tuning.js';
import { INGS, PARTS, DISHES, fits } from './menu.js';
import { DIRS, WORK, isWalkKind } from './sim.js';

export const SKILLS = [
  { name: 'Relaxed', pace: 0.68, think: 0.9, work: 0.75, dash: false, throws: false },
  { name: 'Steady', pace: 0.8, think: 0.5, work: 0.9, dash: false, throws: true },
  { name: 'Sharp', pace: 1, think: 0.15, work: 1.1, dash: true, throws: true },
];

// ------------------------------------------------------------ navigation
function nav(k) {
  if (k.nav) return k.nav;
  const N = k.tiles.length;
  const access = k.tiles.map(t => DIRS.map(([dx, dz]) => k.at(t.x + dx, t.z + dz)).filter(n => n && isWalkKind(n.k)));
  // Permanent regions: gates count as open, portals connect.
  const region = new Int16Array(N).fill(-1);
  let r = 0;
  for (const t of k.tiles) {
    if (!isWalkKind(t.k) || region[t.i] >= 0) continue;
    const q = [t]; region[t.i] = r;
    while (q.length) {
      const a = q.pop();
      const ns = a.link >= 0 ? [...access[a.i], k.tiles[a.link]] : access[a.i];
      for (const n of ns) if (region[n.i] < 0) { region[n.i] = r; q.push(n); }
    }
    r++;
  }
  // Zones: like regions but cut by gates, roads and portals. Used to keep each chef near home.
  const zone = new Int16Array(N).fill(-1);
  let z = 0;
  const plain = t => isWalkKind(t.k) && t.k !== 'gate' && t.k !== 'road';
  for (const t of k.tiles) {
    if (!plain(t) || zone[t.i] >= 0) continue;
    const q = [t]; zone[t.i] = z;
    while (q.length) { const a = q.pop(); for (const n of access[a.i]) if (plain(n) && zone[n.i] < 0) { zone[n.i] = z; q.push(n); } }
    z++;
  }
  const regs = k.tiles.map(t => new Set(access[t.i].map(n => region[n.i])));
  const zones = k.tiles.map(t => new Set(access[t.i].map(n => zone[n.i]).filter(v => v >= 0)));
  k.nav = { access, region, zone, regs, zones, split: new Set(k.spawns.map(s => region[s.i])).size > 1 || r > 1, zoned: z > 1 };
  return k.nav;
}

function passable(k, t, c) {
  if (!k.walkable(t)) return false;
  if (t.k === 'gate') {
    const g = k.gates[t.gate];
    if (g.left < 1.6 && k.tileAt(c.x, c.z)?.k !== 'gate') return false;
  }
  return true;
}

function flood(k, c) {
  const N = nav(k), start = k.tileAt(c.x, c.z);
  const d = new Int16Array(k.tiles.length).fill(-1), prev = new Int16Array(k.tiles.length).fill(-1);
  if (!start) return { d, prev, start: null };
  d[start.i] = 0;
  // Bucketed shortest paths: walking against a walkway costs extra.
  const buckets = [[start]];
  for (let cost = 0; cost < buckets.length; cost++) {
    const q = buckets[cost];
    if (!q) continue;
    for (let h = 0; h < q.length; h++) {
      const a = q[h];
      if (d[a.i] !== cost) continue;
      const visit = n => {
        if (!passable(k, n, c)) return;
        let w = 1;
        if (n.k === 'walk' && (DIRS[n.dir][0] * (n.x - a.x) + DIRS[n.dir][1] * (n.z - a.z)) < 0) w = 3;
        const nd = cost + w;
        if (d[n.i] >= 0 && d[n.i] <= nd) return;
        d[n.i] = nd; prev[n.i] = a.i; (buckets[nd] ??= []).push(n);
      };
      if (a.link >= 0) visit(k.tiles[a.link]);
      // Stepping onto a portal means going through it.
      if (a.link >= 0 && a !== start && prev[a.i] !== a.link) continue;
      for (const n of N.access[a.i]) visit(n);
    }
  }
  return { d, prev, start };
}

// ------------------------------------------------------------ the plan
// Matches what exists in the kitchen against open orders.
function makePlan(k) {
  const plan = { jobs: [], needs: [], spare: [], t: k.t };
  const where = [];
  for (const t of k.solidList) if (t.item) where.push({ it: t.item, t });
  for (const c of k.chefs) if (c.held) where.push({ it: c.held, c });
  for (const it of k.loose) where.push({ it, loose: true });
  plan.where = where;
  const plates = where.filter(w => w.it.k === 'plate');
  const wares = where.filter(w => w.it.k === 'ware');
  const ings = where.filter(w => w.it.k === 'ing' && w.t?.k !== 'belt');
  plan.belt = where.filter(w => w.it.k === 'ing' && w.t?.k === 'belt');
  const used = new Set();
  const bits = m => { let n = 0; while (m) { n += m & 1; m >>= 1; } return n; };

  const jobs = k.orders.slice(0, 4).map((o, i) => ({ o, i, d: DISHES[o.d], plate: null, missing: [] }));
  const memo = k.aiMemo ??= new Map();
  const filled = plates.filter(p => p.it.m).sort((a, b) => bits(b.it.m) - bits(a.it.m) || a.it.id - b.it.id);
  const give = (j, p) => { j.plate = p; used.add(p.it.id); memo.set(p.it.id, j.o.id); };
  // Exact matches first, then remembered pairings, then the earliest fit.
  for (const p of filled) { const j = jobs.find(j => !j.plate && j.d.mask === p.it.m); if (j) give(j, p); }
  for (const p of filled) if (!used.has(p.it.id)) { const j = jobs.find(j => !j.plate && j.o.id === memo.get(p.it.id) && fits(p.it.m, j.d.i)); if (j) give(j, p); }
  for (const p of filled) if (!used.has(p.it.id)) {
    // Prefer the order whose other parts are already on the stove.
    let bj = null, bs = -1e9;
    for (const j of jobs) {
      if (j.plate || !fits(p.it.m, j.d.i)) continue;
      let s = -j.i * 2;
      for (const q of j.d.parts) if (!(p.it.m & (1 << q)) && wares.some(w => w.it.n && !w.it.bn && k.cookPart(w.it) === q)) s += 3;
      if (s > bs) { bs = s; bj = j; }
    }
    if (bj) give(bj, p); else plan.spare.push(p);
  }
  const empties = plates.filter(p => !p.it.m).sort((a, b) => (b.c ? 1 : 0) - (a.c ? 1 : 0) || a.it.id - b.it.id);
  for (const p of empties) if (!used.has(p.it.id) && p.c?.ai?.forOrder) { const j = jobs.find(j => !j.plate && j.o.id === p.c.ai.forOrder); if (j) give(j, p); }
  for (const j of jobs) if (!j.plate) { const p = empties.find(p => !used.has(p.it.id)); if (p) give(j, p); }
  if (memo.size > 40) for (const id of memo.keys()) if (!k.items.has(id)) memo.delete(id);
  plan.freePlates = plates.filter(p => !used.has(p.it.id));
  plan.jobs = jobs;

  const takeIng = (g, need) => {
    let best = null, bs = -1;
    for (const w of ings) {
      if (w.it.g !== g || used.has(w.it.id)) continue;
      const s = (w.it.c ? 3 : 1 + w.it.p) + (w.c ? 2 : 0) + (w.t?.k === 'board' ? 0.5 : 0);
      if (s > bs) { bs = s; best = w; }
    }
    if (best) used.add(best.it.id);
    need.src = best; need.g = g;
    plan.needs.push(need);
    return need;
  };
  for (const j of jobs) for (const p of j.d.parts) if (!(j.plate && j.plate.it.m & PARTS[p].bit)) j.missing.push({ j, p, P: PARTS[p], ware: null });
  // Hand out cookware, most finished first, to the job closest to done.
  const live = wares.filter(w => w.it.n && !w.it.bn).sort((a, b) => (b.it.n + b.it.ck) - (a.it.n + a.it.ck) || a.it.id - b.it.id);
  for (const w of live) {
    const p = k.cookPart(w.it);
    let bm = null, bs = -1e9;
    for (const j of jobs) for (const m of j.missing) {
      if (m.p !== p || m.ware) continue;
      const s = -j.i * 2 + (j.plate ? bits(j.plate.it.m) * 3 + 1 : 0);
      if (s > bs) { bs = s; bm = m; }
    }
    if (bm) { bm.ware = w; used.add(w.it.id); }
  }
  for (const j of jobs) for (const slot of j.missing) {
    const P = slot.P;
    if (P.ware < 0) { takeIng(P.ing, { slot, j, p: slot.p }); continue; }
    for (let n = slot.ware ? slot.ware.it.n : 0; n < P.n; n++) takeIng(P.ing, { slot, j, p: slot.p });
  }
  plan.extra = ings.filter(w => !used.has(w.it.id));
  plan.idleWares = wares.filter(w => !used.has(w.it.id));
  return plan;
}

// ------------------------------------------------------------ brain
export function attach(k, c, skill = 1) {
  c.ctrl = 'ai';
  c.ai = { skill: SKILLS[skill] ?? SKILLS[1], task: null, wait: 0.2 + c.i * 0.15, path: null, stuck: 0, lx: c.x, lz: c.z, ban: new Map(), claim: null, home: nav(k).zone[k.spawns[c.i].i], side: 0, repath: 0 };
  c.pace = c.ai.skill.pace; c.workRate = c.ai.skill.work; c.aim = -1;
  k.clearInput(c);
}
export function detach(k, c) {
  c.ctrl = 'human'; c.ai = null; c.pace = 1; c.workRate = 1; c.aim = -1;
  k.clearInput(c); k.stopWork(c, true);
}

export function drive(k, c, dt) {
  const A = c.ai;
  if (!A) return;
  if (!k.able(c)) { c.ix = c.iz = 0; c.spray = false; if (c.fall > 0 || c.stun > 0) { A.task = null; A.claim = null; } return; }
  if (c.work) {
    c.ix = c.iz = 0;
    // Drop the knife for an emergency.
    A.wait -= dt;
    if (A.wait <= 0) {
      A.wait = 0.5;
      const urgent = k.solidList.some(t => t.fire > 0) || k.stoves.some(t => t.item?.k === 'ware' && t.item.ck > 1 + T.warnAt + 0.1 && !t.item.bn);
      if (urgent || (c.work === WORK.WASH && c.workT > 3 && k.racks.some(r => r.n >= 2))) { k.stopWork(c); A.task = null; A.claim = null; A.wait = 0; if (!urgent) A.ban.set('wash', k.t + 6); }
    }
    return;
  }
  if (!A.task) {
    c.ix = c.iz = 0; c.spray = false;
    A.wait -= dt;
    if (A.wait > 0) return;
    A.F = flood(k, c);
    A.task = choose(k, c);
    A.claim = A.task?.key ?? null;
    A.path = null; A.age = 0; A.stuck = 0;
    if (!A.task) { A.wait = 0.3; idle(k, c); if (!A.task) return; }
  }
  run(k, c, dt);
}

function done(k, c, ok = true) {
  const A = c.ai;
  if (!ok && A.task?.key) A.ban.set(A.task.key, k.t + 2.5);
  A.task = null; A.claim = null; A.path = null; c.ix = c.iz = 0; c.aim = -1; c.spray = false;
  A.wait = A.skill.think * (0.6 + ((k.t * 7.3 + c.i) % 1) * 0.8);
}

function goalCell(k, c, task, F) {
  const N = nav(k);
  if (task.cell !== undefined) return F.d[task.cell] >= 0 ? task.cell : -1;
  const o = k.chefs[1 - c.i], oc = k.tileAt(o.x, o.z);
  let best = -1, bs = 1e9;
  for (const n of N.access[task.t]) {
    if (F.d[n.i] < 0 || n.k === 'portal') continue;
    let s = F.d[n.i];
    if (oc && oc.i === n.i && n.i !== F.start?.i) s += 3;
    if (n.k === 'portal' || n.k === 'gate' || n.k === 'road') s += 6;
    if (s < bs) { bs = s; best = n.i; }
  }
  return best;
}
function reachD(k, c, t) {
  const F = c.ai.F;
  let b = 1e9;
  for (const n of nav(k).access[t.i]) if (F.d[n.i] >= 0 && n.k !== 'portal' && F.d[n.i] < b) b = F.d[n.i];
  return b;
}
const can = (k, c, t) => t && t.fire <= 0 && reachD(k, c, t) < 1e9;

function run(k, c, dt) {
  const A = c.ai, task = A.task;
  A.age += dt;
  if (!c.held && task.key !== 'ext' && A.age > 0.3 && (A.look = (A.look ?? 0) - dt) <= 0) {
    A.look = 0.4;
    if (extFree(k, c) && k.solidList.some(t => t.fire > 0)) return done(k, c, true);
  }
  if (task.track) {
    // Follow an item riding a belt.
    const now = k.belts.find(b => b.item === task.track);
    if (!now) return done(k, c, true);
    if (now.i !== task.t) { task.t = now.i; A.path = null; }
  }
  if (A.age > 9 || (task.valid && !task.valid())) return done(k, c, A.age <= 9);
  A.repath -= dt;
  if (!A.path || A.repath <= 0) {
    A.F = flood(k, c); A.repath = 0.6;
    const g = goalCell(k, c, task, A.F);
    if (g < 0) return done(k, c, false);
    const path = [];
    for (let i = g; i >= 0 && i !== A.F.start.i; i = A.F.prev[i]) path.push(i);
    path.reverse();
    A.path = path; A.goal = g;
  }
  const here = k.tileAt(c.x, c.z);
  while (A.path.length && A.path[0] === here.i) A.path.shift();
  // Standing on a portal we need to take.
  if (A.path.length && here.link === A.path[0]) {
    const dx = here.x + 0.5 - c.x, dz = here.z + 0.5 - c.z, d = Math.hypot(dx, dz);
    if (c.onPortal === here.i || c.portalCd > 0) {
      const out = nav(k).access[here.i][0];
      steer(c, out.x + 0.5 - c.x, out.z + 0.5 - c.z); return;
    }
    steer(c, dx, dz, d); return;
  }
  if (A.path.length) {
    const n = k.tiles[A.path[0]];
    if (Math.abs(n.x - here.x) + Math.abs(n.z - here.z) > 1) { A.path = null; return; }
    if (!k.walkable(n)) { A.path = null; c.ix = c.iz = 0; return; }
    if (n.k === 'road' && here.k !== 'road' && danger(k, c)) { c.ix = c.iz = 0; A.age -= dt * 0.8; return; }
    let tx = n.x + 0.5, tz = n.z + 0.5;
    // Cut toward the following cell when the way is straight.
    const n2 = k.tiles[A.path[1]];
    if (n2 && n.k !== 'portal' && n2.x - n.x === n.x - here.x && n2.z - n.z === n.z - here.z) { tx = n2.x + 0.5; tz = n2.z + 0.5; }
    steer(c, tx - c.x, tz - c.z);
    if (A.skill.dash && A.path.length > 5 && c.dashCd <= 0 && n2 && k.tiles[A.path[3]] && (k.tiles[A.path[3]].x === here.x || k.tiles[A.path[3]].z === here.z) && n.k === 'floor' && Math.hypot(k.chefs[1 - c.i].x - c.x, k.chefs[1 - c.i].z - c.z) > 3) k.dash(c);
    // Stuck behind the partner: sidestep.
    A.stuck += dt;
    if (A.stuck > 0.5) {
      if (Math.hypot(c.x - A.lx, c.z - A.lz) < 0.4) { A.side = A.side ? -A.side : 1; A.bumps = (A.bumps ?? 0) + 1; if (A.bumps > 5) { A.bumps = 0; return done(k, c, false); } }
      else { A.side = 0; A.bumps = 0; }
      A.stuck = 0; A.lx = c.x; A.lz = c.z;
    }
    if (A.side) { const sx = -c.iz * A.side, sz = c.ix * A.side; c.ix = c.ix * 0.6 + sx * 0.8; c.iz = c.iz * 0.6 + sz * 0.8; }
    return;
  }
  // Arrived in the goal cell.
  const g = k.tiles[A.goal];
  let tx = g.x + 0.5, tz = g.z + 0.5;
  if (task.t !== undefined) { const t = k.tiles[task.t]; tx += (t.x - g.x) * 0.18; tz += (t.z - g.z) * 0.18; }
  if (task.floor) { tx = task.floor.x; tz = task.floor.z; }
  const d = Math.hypot(tx - c.x, tz - c.z);
  if (d > (task.act === 'idle' ? 0.3 : 0.42) && A.age < 8) {
    steer(c, tx - c.x, tz - c.z);
    A.stuck += dt;
    if (A.stuck < 0.8) return;
  }
  c.ix = c.iz = 0;
  const t = k.tiles[task.t];
  if (t) k.face(c, t);
  switch (task.act) {
    case 'grab': {
      const ok = task.floor ? k.grab(c, -1, task.floor.id) : k.grab(c, t.i);
      A.forOrder = ok && c.held?.k === 'plate' ? task.order ?? 0 : 0;
      if (ok && task.then === 'work' && !c.held) k.startWork(c, t.i);
      return done(k, c, ok);
    }
    case 'work': return done(k, c, k.startWork(c, t.i));
    case 'throw': {
      const [x, z] = task.to();
      const dx = x - c.x, dz = z - c.z, dd = Math.hypot(dx, dz) || 1;
      return done(k, c, k.throwIt(c, { fx: dx / dd, fz: dz / dd, range: dd }));
    }
    case 'spray': {
      const f = k.tiles[task.fire];
      k.face(c, f); c.spray = true; A.age = Math.min(A.age, 5);
      return;
    }
    default: return done(k, c, true);
  }
}
// Is there an extinguisher going spare that this chef could fetch?
function extFree(k, c) {
  const o = k.chefs[1 - c.i];
  if (o.held?.k === 'ext' || o.ai?.claim === 'ext' || (c.ai.ban.get('ext') ?? 0) > k.t) return false;
  const t = k.solidList.find(t => t.item?.k === 'ext');
  return !!t && can(k, c, t);
}
function steer(c, dx, dz, d = Math.hypot(dx, dz)) {
  if (d < 1e-3) { c.ix = c.iz = 0; return; }
  c.ix = dx / d; c.iz = dz / d;
}
// Crossing both lanes takes under a second, so be careful about either.
function danger(k, c) {
  for (const car of k.cars) {
    const ahead = (c.z - car.z) * car.dir;
    const eta = Math.max(0, car.warn) + ahead / T.carSpeed;
    if (ahead > -1.6 && eta < 1.5) return true;
  }
  return false;
}

function idle(k, c) {
  // Drift back toward a sensible spot so the partner has room.
  const A = c.ai, here = k.tileAt(c.x, c.z);
  if (!here) return;
  const o = k.chefs[1 - c.i];
  const crowded = Math.hypot(o.x - c.x, o.z - c.z) < 1.6;
  if (!crowded && here.k === 'floor') return;
  let best = null, bs = 1e9;
  for (const t of k.tiles) {
    if (t.k !== 'floor' || A.F.d[t.i] < 0 || A.F.d[t.i] > 6) continue;
    const s = A.F.d[t.i] + Math.abs(t.x - k.spawns[c.i].x) * 0.3 + Math.abs(t.z - k.spawns[c.i].z) * 0.3 - Math.min(3, Math.hypot(t.x + 0.5 - o.x, t.z + 0.5 - o.z));
    if (s < bs) { bs = s; best = t; }
  }
  if (best) { A.task = { act: 'idle', cell: best.i }; A.path = null; A.age = 0; A.stuck = 0; }
}

// ------------------------------------------------------------ choosing
function choose(k, c) {
  const A = c.ai, N = nav(k), o = k.chefs[1 - c.i];
  const plan = makePlan(k);
  const here = k.tileAt(c.x, c.z);
  if (!here) return null;
  const myReg = N.region[here.i];
  const myZone = N.zone[here.i] >= 0 ? N.zone[here.i] : A.home;
  const oHere = k.tileAt(o.x, o.z);
  const oZone = oHere && N.zone[oHere.i] >= 0 ? N.zone[oHere.i] : N.zone[k.spawns[o.i].i];
  const oReg = oHere ? N.region[oHere.i] : -1;
  const claimed = key => (o.ai && o.ai.claim === key) || (A.ban.get(key) ?? 0) > k.t;
  const human = !o.ai && o.ctrl === 'human';
  const busy = t => o.work && o.workTile === t.i || (o.ai?.task?.t === t.i);
  let best = null, bs = 0;
  const cost = t => {
    let d = reachD(k, c, t);
    if (N.zoned && !N.zones[t.i].has(myZone)) d += oZone !== myZone && N.zones[t.i].has(oZone) ? 9 : 3;
    return d * 1.6;
  };
  const offer = (s, task) => {
    if (task.key && claimed(task.key)) return;
    if (task.t !== undefined) { if (reachD(k, c, k.tiles[task.t]) >= 1e9) return; s = Math.max(1, s - cost(k.tiles[task.t])); }
    if (s > bs) { bs = s; best = task; }
  };
  const inReg = (t, r) => N.regs[t.i].has(r);
  const grabT = (s, t, key, extra) => offer(s, { act: 'grab', t: t.i, key, valid: () => !!k.intent(c, t), ...extra });
  const takeFrom = (s, w, key, order) => {
    if (w.t) {
      if (w.t.fire > 0 || busy(w.t)) return;
      const it = w.it;
      // Leave alone whatever a person is reaching for.
      if (human && !o.held && o.target === w.t.i && s < 150) return;
      if (human && !o.held && s < 100 && Math.hypot(o.x - w.t.x - 0.5, o.z - w.t.z - 0.5) < 1.6) s -= 25;
      grabT(s, w.t, key, { order, valid: () => w.t.item === it && w.t.fire <= 0 });
    }
    else if (w.loose && !(w.it.air > 0)) {
      const cell = k.tileAt(w.it.x, w.it.z);
      if (cell && A.F.d[cell.i] >= 0 && cell.k !== 'road' && cell.k !== 'portal') offer(s - A.F.d[cell.i] * 1.6, { act: 'grab', cell: cell.i, floor: w.it, key, order, valid: () => k.loose.includes(w.it) });
    }
  };
  const reachable = w => w.t ? can(k, c, w.t) : w.loose ? (A.F.d[k.tileAt(w.it.x, w.it.z)?.i ?? 0] >= 0 && !(w.it.air > 0)) : false;

  // Where can this ingredient usefully go, as seen from region r (or from here when r is null)?
  const ok = (t, r) => t.fire <= 0 && (r === null ? can(k, c, t) : inReg(t, r));
  const freeBoard = r => k.boards.filter(t => !t.item && ok(t, r) && !(r === null && busy(t)));
  const waresFor = (g, r, slot) => {
    const out = [];
    for (const t of k.stoves) {
      const w = t.item;
      if (!w || w.k !== 'ware' || !ok(t, r)) continue;
      if (!k.canCook(w, { k: 'ing', g, c: 1 })) continue;
      if (w.n > 0) out.push({ t, s: slot?.ware?.it === w ? 30 : 20 });
      else if (!slot?.ware) out.push({ t, s: 0 });
    }
    return out;
  };
  const platesFor = (p, r, j) => {
    const out = [];
    for (const jb of plan.jobs) {
      const w = jb.plate;
      if (!w?.t || !ok(w.t, r) || !k.canPlate(w.it, p)) continue;
      out.push({ t: w.t, s: (jb === j ? 20 : 0) + (w.it.m ? 8 : 0) - jb.i * 3 });
    }
    if (!out.length) for (const w of plan.freePlates) if (w.t && ok(w.t, r) && k.canPlate(w.it, p)) out.push({ t: w.t, s: -10 });
    return out;
  };
  const dests = (it, need, r) => {
    if (!it.c) return freeBoard(r).map(t => ({ t, s: 0 }));
    if (!need) return [];
    const P = PARTS[need.p];
    return P.ware < 0 ? platesFor(need.p, r, need.j) : waresFor(it.g, r, need.slot);
  };
  // Does the far side have the means to use this, even if busy right now?
  const farUses = (g, need, r) => {
    if (!need) return false;
    const P = PARTS[need.p];
    if (P.ware >= 0) return k.stoves.some(t => t.ware === P.ware && inReg(t, r));
    return k.serves.some(t => inReg(t, r)) || k.racks.some(t => inReg(t, r));
  };
  const nearUses = (g, need) => farUses(g, need, myReg) && (PARTS[need.p].ware >= 0 || k.serves.some(t => inReg(t, myReg)) || k.racks.some(t => inReg(t, myReg)));
  const otherRegs = [...new Set(N.region)].filter(r => r >= 0 && r !== myReg && k.spawns.some(s => N.region[s.i] === r));

  const freeCounter = (filter, near) => {
    let b = null, bd = 1e9;
    for (const t of k.solidList) {
      if (t.k !== 'counter' || t.item || !can(k, c, t) || busy(t) || (filter && !filter(t))) continue;
      const d = reachD(k, c, t) + (near ? Math.abs(t.x - near.x) + Math.abs(t.z - near.z) : 0) + (N.regs[t.i].size > 1 ? 1.5 : 0);
      if (d < bd) { bd = d; b = t; }
    }
    return b;
  };
  const passCounter = r => freeCounter(t => inReg(t, r));
  const stash = (s, near, filter) => {
    const t = freeCounter(filter, near) ?? (filter ? null : k.boards.find(b => !b.item && can(k, c, b)));
    if (t) { offer(s + 40, { act: 'grab', t: t.i, key: 'put' + t.i, valid: () => !t.item && t.fire <= 0 }); return !!best; }
    if (!filter && c.held?.k === 'ing' && here.k === 'floor') {
      // Out of counter space: set it down underfoot.
      const x = c.x + c.fx * 0.6, z = c.z + c.fz * 0.6, f = k.tileAt(x, z);
      const g = f?.k === 'floor' ? [x, z] : [here.x + 0.5, here.z + 0.5];
      offer(s, { act: 'throw', cell: here.i, to: () => g, valid: () => c.held?.k === 'ing' });
    }
    return !!best;
  };

  const fires = k.solidList.filter(t => t.fire > 0);
  const h = c.held;

  // ------------------------------------------------ holding something
  if (h && fires.length && h.k !== 'ext') {
    const ext = plan.where.find(w => w.it.k === 'ext');
    if (ext && !ext.c && reachable(ext) && stash(50)) return best;
  }
  if (h) {
    if (h.k === 'ext') {
      for (const f of fires) {
        let cell = -1, cd = 1e9;
        for (const t of k.tiles) {
          if (A.F.d[t.i] < 0 || t.k === 'gate' || t.k === 'road' || t.k === 'portal') continue;
          const d = Math.hypot(t.x - f.x, t.z - f.z);
          if (d > T.sprayRange - 0.5) continue;
          const s = d * 2 + A.F.d[t.i] * 0.5;
          if (s < cd) { cd = s; cell = t.i; }
        }
        if (cell >= 0) offer(100 - cd, { act: 'spray', cell, fire: f.i, key: 'fire', valid: () => f.fire > 0 && c.held === h });
      }
      if (best) return best;
      const home = k.tiles.find(t => t.ch === 'E' && !t.item && can(k, c, t));
      if (home) grabT(20, home, 'home'); else stash(20);
      return best;
    }
    if (h.k === 'dirty') {
      for (const s of k.sinks) grabT(80, s, null, { then: 'work' });
      if (!best) stash(10);
      return best;
    }
    if (h.k === 'ware') {
      if (h.bn) { for (const b of k.bins) grabT(80, b, null); if (!best) stash(10); return best; }
      if (k.cooked(h)) {
        const p = k.cookPart(h), j = plan.jobs.find(j => j.missing.some(m => m.ware?.it === h));
        for (const d of platesFor(p, null, j)) grabT(80 + d.s, d.t, 'pl' + d.t.item.id);
        if (best) return best;
        if (N.split) for (const r of otherRegs) { const t = passCounter(r); if (t) grabT(40, t, 'put' + t.i); }
        if (!best) stash(10);
        return best;
      }
      for (const t of k.stoves) if (!t.item) grabT(t.ware === h.w ? 60 : 40, t, 'st' + t.i, { valid: () => !t.item });
      if (!best) stash(10);
      return best;
    }
    if (h.k === 'plate') {
      if (h.m && k.orderFor(h.m) >= 0) {
        const idx = k.orderFor(h.m);
        for (const s of k.serves) grabT(100, s, null);
        if (!best && !N.split && k.serves.some(t => inReg(t, myReg))) return null;
        if (best) {
          // Hold a moment for the partner who is about to serve an earlier order.
          if (idx > 0 && o.held?.k === 'plate' && o.held.m && k.orderFor(o.held.m) >= 0 && k.orderFor(o.held.m) < idx && (A.held ?? 0) < 1.5 && k.orders[idx].t > 10) { A.held = (A.held ?? 0) + 0.3; return null; }
          A.held = 0; return best;
        }
        for (const r of otherRegs) { const t = passCounter(r); if (t) grabT(60, t, 'put' + t.i); }
        if (!best) stash(10);
        return best;
      }
      const j = plan.jobs.find(j => j.plate?.it === h);
      if (!j) {
        if (h.m) { for (const b of k.bins) grabT(50, b, null); }
        else for (const r of k.racks) grabT(30, r, null);
        if (!best) stash(10);
        return best;
      }
      for (const m of j.missing) {
        if (m.ware?.t && k.cooked(m.ware.it) && can(k, c, m.ware.t)) { const w = m.ware; grabT(90 + w.it.ck * 10, w.t, 'w' + w.it.id, { valid: () => w.t.item === w.it && !!k.intent(c, w.t) }); }
      }
      if (!best) for (const q of plan.jobs) for (const m of q.missing) {
        const w = m.ware;
        if (q !== j && w?.t && k.cooked(w.it) && w.it.ck > 1.25 && can(k, c, w.t) && k.canPlate(h, m.p) && !(q.plate?.c)) grabT(60, w.t, 'w' + w.it.id, { valid: () => w.t.item === w.it && !!k.intent(c, w.t) });
      }
      for (const n of plan.needs) {
        if (n.j !== j || !n.src?.t || PARTS[n.p].ware >= 0 || !n.src.it.c) continue;
        const w = n.src;
        if (N.zoned && !N.zones[w.t.i].has(myZone)) continue;
        grabT(70, w.t, 'i' + w.it.id, { valid: () => w.t.item === w.it && !!k.intent(c, w.t) });
      }
      if (best) return best;
      // A gate is shut between us and the stove: wait for it rather than dither.
      if (!N.split && j.missing.some(m => m.ware?.t && k.cooked(m.ware.it) && !can(k, c, m.ware.t)) && (A.held ?? 0) < 4) { A.held = (A.held ?? 0) + 0.3; return null; }
      A.held = 0;
      // Park the plate where the rest will arrive.
      const cookLeft = j.missing.find(m => m.P.ware >= 0);
      const anchor = cookLeft?.ware?.t ?? (cookLeft && k.stoves.find(t => t.ware === cookLeft.P.ware)) ?? k.serves[0];
      if (N.split && cookLeft && !k.stoves.some(t => t.ware === cookLeft.P.ware && inReg(t, myReg))) {
        for (const r of otherRegs) { const t = passCounter(r); if (t) grabT(40, t, 'put' + t.i); }
        if (best) return best;
      }
      stash(20, anchor, N.split && k.serves.some(t => inReg(t, myReg)) ? t => N.regs[t.i].size === 1 : null) || stash(20, anchor);
      return best;
    }
    // ingredient
    const need = plan.needs.find(n => n.src?.it === h);
    if (!need) {
      // Nobody wants it. Keep one spare if it might come up, otherwise bin it.
      const spares = plan.extra.length;
      if (spares <= 1 && h.c === (INGS[h.g].chop ? 0 : 1) && stash(10)) return best;
      for (const b of k.bins) grabT(30, b, null);
      if (!best) stash(10);
      return best;
    }
    const P = PARTS[need.p];
    let ds = dests(h, need, null);
    // In a split kitchen, leave chopping to the side that will use it only if we can't.
    for (const d of ds) {
      const t = d.t, it = t.item;
      grabT(60 + d.s, t, it ? (it.k === 'ware' ? 'w' + it.id : 'pl' + it.id) : 'b' + t.i, { then: h.c ? null : 'work', valid: () => t.item === it && !!k.intent(c, t) });
    }
    if (best) return best;
    if (N.split) {
      for (const r of otherRegs) {
        const useful = h.c ? farUses(h.g, need, r) && !nearUses(h.g, need) : !k.boards.some(b => inReg(b, myReg)) || (!nearUses(h.g, need) && farUses(h.g, need, r) && k.boards.some(b => !b.item && inReg(b, r)));
        if (!useful) continue;
        const t = passCounter(r);
        if (A.skill.throws && (!t || (h.id % 3 === 0))) { const th = throwAcross(k, c, r); if (th) offer(t ? 45 : 50, th); }
        if (t) grabT(50, t, 'put' + t.i, { valid: () => !t.item });
      }
      if (best) return best;
    }
    // Gates shut between us and the destination: lob it over.
    if (!N.split && N.zoned && A.skill.throws && h.c) {
      const far = dests(h, need, myReg).filter(d => !can(k, c, d.t));
      if (far.length) {
        const z = [...N.zones[far[0].t.i]][0];
        const th = throwAcross(k, c, null, z);
        if (th) { offer(40, th); if (best) return best; }
      }
    }
    // Nowhere yet. If a plate is what's missing, set it down so someone fetches one.
    const anchor = P.ware >= 0 ? (need.slot.ware?.t ?? k.stoves.find(t => t.ware === P.ware)) : k.serves[0];
    stash(10, anchor);
    return best;
  }

  // ------------------------------------------------ empty hands
  if (fires.length) {
    const ext = plan.where.find(w => w.it.k === 'ext');
    if (ext && !ext.c) takeFrom(200, ext, 'ext');
  }
  const cleanAvail = () => k.racks.filter(r => r.n > 0 && can(k, c, r));
  const getPlate = (s, key, order) => { for (const r of cleanAvail()) grabT(s, r, key, { order }); };

  // Serve finished plates.
  for (const j of plan.jobs) {
    const w = j.plate;
    if (!w || w.c || !w.it.m || w.it.m !== j.d.mask) continue;
    if (k.serves.some(t => can(k, c, t))) takeFrom(120 - j.i * 8, w, 'pl' + w.it.id);
  }
  // Plate cooked food.
  for (const j of plan.jobs) for (const m of j.missing) {
    const w = m.ware;
    if (!w || !k.cooked(w.it)) continue;
    const urg = 85 + (w.it.ck - 1) * 60 - j.i * 4;
    if (w.t && can(k, c, w.t)) {
      const pl = j.plate && !j.plate.c && reachable(j.plate) ? j.plate : null;
      const anyPl = pl ?? (!j.plate || !reachable(j.plate) ? plan.freePlates.find(p => !p.c && reachable(p)) : null);
      if (anyPl) takeFrom(urg, anyPl, 'w' + w.it.id, j.o.id);
      else if ((!j.plate || (!j.plate.c && !reachable(j.plate))) && cleanAvail().length) getPlate(urg, 'w' + w.it.id, j.o.id);
      else if (!j.plate?.c && w.t.k === 'stove') {
        // Someone else's plate could take it, or lift it off the heat.
        const alt = plan.jobs.find(q => q.plate?.t && can(k, c, q.plate.t) && k.canPlate(q.plate.it, m.p) && q.missing.some(x => x.p === m.p));
        if (alt) takeFrom(urg, alt.plate, 'w' + w.it.id, alt.o.id);
        else if (w.it.ck > 1 + T.warnAt * 0.8 || (N.split && !k.racks.some(r => inReg(r, myReg)))) takeFrom(urg + 10, w, 'w' + w.it.id);
      } else if (j.plate?.c && w.it.ck > 1.6 && w.t.k === 'stove') takeFrom(urg, w, 'w' + w.it.id);
    } else if (w.t && N.split && !inReg(w.t, myReg) && !j.plate) {
      // Send a plate over.
      if (otherRegs.some(r => inReg(w.t, r) && passCounter(r)) && !plan.freePlates.length) getPlate(50, 'sendplate');
    }
  }
  // Cooked food nobody ordered: save it before it burns.
  for (const w of plan.idleWares) {
    if (w.it.bn) { if (w.t && k.bins.some(b => can(k, c, b))) takeFrom(55, w, 'w' + w.it.id); continue; }
    if (w.t && w.t.k !== 'stove' && !k.cooked(w.it) && k.stoves.some(t => !t.item && can(k, c, t))) takeFrom(50, w, 'w' + w.it.id);
    if (w.loose && k.stoves.some(t => !t.item && can(k, c, t))) takeFrom(50, w, 'w' + w.it.id);
    if (w.t?.k === 'stove' && w.it.ck > 1 + T.warnAt) takeFrom(90, w, 'w' + w.it.id);
    if (w.t && w.t.k !== 'stove' && k.cooked(w.it) && k.bins.some(b => can(k, c, b)) && k.stoves.filter(t => t.item?.n === 0).length < 1) takeFrom(25, w, 'w' + w.it.id);
  }
  for (const w of plan.where) if (w.it.k === 'ware' && w.it.n && !k.cooked(w.it) && !w.it.bn && w.t && w.t.k !== 'stove' && k.stoves.some(t => !t.item && can(k, c, t))) takeFrom(60, w, 'w' + w.it.id);

  // How much is already in flight.
  const active = new Set();
  for (const n of plan.needs) if (n.src) active.add(n.j.i);
  for (const j of plan.jobs) if (j.plate?.it.m || j.missing.some(m => m.ware)) active.add(j.i);
  // Beside a person, the partner supports the lead rather than running the whole pass.
  const helping = human && !N.split && A.skill !== SKILLS[2];
  const limit = helping ? 2 : 3;
  const started = new Set(); // slots we've already offered a fresh ware for

  // Empty wares left for new cooking, minus ingredients already on their way.
  const freeW = [0, 0, 0];
  for (const t of k.stoves) if (t.item?.k === 'ware' && !t.item.n && t.fire <= 0) freeW[t.item.w]++;
  const pendingSlots = new Set();
  for (const n of plan.needs) { const P = PARTS[n.p]; if (P.ware >= 0 && !n.slot.ware && n.src && !pendingSlots.has(n.slot)) { pendingSlots.add(n.slot); freeW[P.ware]--; } }
  const platesSoon = plan.where.filter(w => w.it.k === 'plate').length + k.racks.reduce((s, r) => s + r.n, 0) + k.sinks.reduce((s, r) => s + r.n, 0);
  let cooking = plan.where.filter(w => w.it.k === 'ware' && w.it.n && !w.it.bn).length;
  let boardsFree = k.boards.filter(b => !b.item && b.fire <= 0).length - plan.needs.filter(n => n.src && !n.src.it.c && n.src.t?.k !== 'board').length;
  const looseReady = plan.needs.filter(n => n.src && n.src.it.c && !n.src.c).length;

  const seen = new Set();
  for (const n of plan.needs) {
    const P = PARTS[n.p], base = 60 - n.j.i * 9;
    if (n.src) {
      const w = n.src;
      if (w.c) continue;
      if (!w.it.c) {
        if (w.t?.k === 'board') { if (!busy(w.t)) offer(base + 18, { act: 'work', t: w.t.i, key: 'i' + w.it.id, valid: () => w.t.item === w.it && !w.it.c }); continue; }
        if (freeBoard(null).length) takeFrom(base + 12, w, 'i' + w.it.id);
        else if (N.split && !k.boards.some(b => inReg(b, myReg)) && w.t && N.regs[w.t.i].size === 1) takeFrom(base, w, 'i' + w.it.id);
        continue;
      }
      if (dests(w.it, n, null).length) takeFrom(base + 22 + (P.ware >= 0 ? 6 : 0), w, 'i' + w.it.id);
      else if (N.split && !nearUses(n.g, n) && !(w.t && N.regs[w.t.i].size > 1)) takeFrom(base + 10, w, 'i' + w.it.id);
      else if (P.ware < 0 && !n.j.plate) getPlate(base + 16, 'plate' + n.j.o.id, n.j.o.id);
      continue;
    }
    // Fetch something new.
    const sk = n.slot;
    if (seen.has(sk)) continue;
    seen.add(sk);
    if (!active.has(n.j.i) && active.size >= limit && n.j.i >= limit - 1) continue;
    if (helping && !active.has(n.j.i) && active.size >= limit) continue;
    if (n.j.i > 2 && active.size >= 2) continue;
    const G = INGS[n.g];
    if (P.ware >= 0 && !n.slot.ware) { if (freeW[P.ware] <= 0 || cooking >= Math.max(2, platesSoon + 1)) continue; }
    if (G.chop && boardsFree <= 0) continue;
    if (!G.chop && looseReady > 2) continue;
    const key = `f${n.j.o.id}.${n.p}`;
    if (o.ai?.claim === key) { if (P.ware >= 0 && !n.slot.ware) freeW[P.ware]--; if (G.chop) boardsFree--; continue; }
    // The human is standing at this crate or just took one: let them.
    const probe = { k: 'ing', g: n.g, c: G.chop ? 0 : 1 };
    let s = base + (P.ware >= 0 ? 8 : 0) + (n.slot.ware ? 10 : 0);
    const local = dests(probe, n, null).length > 0;
    if (!local) {
      if (G.chop) { if (!(N.split && !k.boards.some(b => inReg(b, myReg)))) continue; }
      else if (P.ware < 0 && !n.j.plate && cleanAvail().length) { getPlate(s + 4, 'plate' + n.j.o.id, n.j.o.id); continue; }
      else if (P.ware < 0 && n.j.plate?.c) s -= 10;
      else if (N.split && !nearUses(n.g, n)) s -= 2;
      else if (P.ware < 0 && !n.j.plate) { if (looseReady > 0) continue; s -= 15; }
      else if (!N.split && N.zoned && dests(probe, n, myReg).length) s -= 12;
      else continue;
    }
    if (P.ware >= 0 && !n.slot.ware && !started.has(sk)) { started.add(sk); freeW[P.ware]--; cooking++; }
    for (const t of k.crates) if (t.ing === n.g) {
      let pen = 0;
      if (human && Math.hypot(o.x - t.x - 0.5, o.z - t.z - 0.5) < 1.3 && !o.held) pen = 12;
      grabT(s - pen, t, key);
    }
    for (const w of plan.belt) if (w.it.g === n.g) {
      const it = w.it; let ahead = 0; for (let b = w.t; b.next; b = b.next) ahead++;
      const dist = reachD(k, c, w.t);
      if (dist * 0.3 > ahead * T.beltStepSec + 0.5) continue;
      offer(s + 4, { act: 'grab', t: w.t.i, key, track: it });
    }
  }

  // Get a plate out early for the next dish.
  const first = plan.jobs.find(j => !j.plate);
  if (first && first.i < 2 && active.has(first.i)) getPlate(38 - first.i * 5, 'plate' + first.o.id, first.o.id);

  // Dishes.
  const clean = plan.where.filter(w => w.it.k === 'plate' && !w.it.m).length + k.racks.reduce((s, r) => s + r.n, 0);
  const need = clean === 0 ? 75 : clean === 1 ? 52 : 30;
  for (const r of k.rets) if (r.item && k.sinks.some(s => can(k, c, s))) grabT(need + r.item.n * 4, r, 'ret');
  for (const w of plan.where) if (w.it.k === 'dirty' && w.t?.k !== 'ret' && !w.c) takeFrom(need, w, 'd' + w.it.id);
  for (const s of k.sinks) if (s.n > 0 && !busy(s)) offer(need + 6 + s.n * 2, { act: 'work', t: s.i, key: 'wash', valid: () => s.n > 0 });

  // Tidy.
  for (const w of plan.spare) if (w.t && k.bins.some(b => can(k, c, b)) && !(human && w.it.by & (1 << o.i))) takeFrom(22, w, 'pl' + w.it.id);
  if (plan.extra.length > (human ? 4 : 1)) for (const w of plan.extra) if (w.t && (w.t.k === 'board' || plan.extra.length > 3) && k.bins.some(b => can(k, c, b))) takeFrom(18, w, 'i' + w.it.id);
  for (const w of plan.extra) if (w.t?.k === 'board' && !w.it.c && k.bins.some(b => can(k, c, b)) && boardsFree <= 0) takeFrom(30, w, 'i' + w.it.id);
  return best;
}

// Find a spot to lob a held ingredient into another region or zone.
function throwAcross(k, c, r, zone) {
  const N = nav(k), F = c.ai.F, o = k.chefs[1 - c.i];
  const inside = t => t && (r !== null ? N.region[t.i] === r : N.zone[t.i] === zone);
  const ot = k.tileAt(o.x, o.z);
  const targets = [];
  if (!o.held && inside(ot) && o.fall <= 0 && ot.k === 'floor') targets.push({ x: o.x, z: o.z, to: () => [o.x, o.z], b: 6 });
  for (const t of k.tiles) if (t.k === 'floor' && inside(t) && N.access[t.i].length >= 3) targets.push({ x: t.x + 0.5, z: t.z + 0.5, to: () => [t.x + 0.5, t.z + 0.5], b: 0 });
  let best = null, bs = 1e9;
  for (const s of k.tiles) {
    if (F.d[s.i] < 0 || s.k !== 'floor') continue;
    for (const g of targets) {
      const d = Math.hypot(g.x - s.x - 0.5, g.z - s.z - 0.5);
      if (d < 2 || d > T.throwRange - 0.5) continue;
      const sc = F.d[s.i] + d - g.b;
      if (sc < bs) { bs = sc; best = { act: 'throw', cell: s.i, to: g.to, key: 'throw' + c.i, valid: () => c.held?.k === 'ing' }; }
    }
  }
  return best;
}

// What a sensible chef in this spot would do next. Used for hints.
export function suggest(k, c) {
  if (c.ai || !k.able(c) || c.work) return null;
  const saved = c.ai;
  c.ai = { skill: { ...SKILLS[1], throws: false }, ban: new Map(), home: nav(k).zone[k.spawns[c.i].i], held: 9 };
  const memo = k.aiMemo; k.aiMemo = new Map(memo);
  try {
    c.ai.F = flood(k, c);
    const t = choose(k, c);
    if (!t) return null;
    return { act: t.act, tile: t.t !== undefined ? k.tiles[t.t] : null, floor: t.floor ?? null, key: t.key ?? '' };
  } finally { c.ai = saved; k.aiMemo = memo; }
}
