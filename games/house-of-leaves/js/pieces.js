// Set pieces: measuring, working in rhythm, following, carrying, framing, sneaking and staged talk.
import { T } from './tuning.js';
import { anchor, wallSpot, HUNG } from './maps.js';
import { CAST, parseLine } from './cast.js';
import { DIMS } from './propdims.js';
import { clamp, damp, turn, wrap, dist } from './util.js';

const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const L2 = (g, x, z, alt) => (g.L.clear(x, z, 0.3) ? { x, z } : { x: alt.x, z: alt.z });
const at3 = (g, p) => ({ x: p.x, z: p.z, y: g.L.floor(p.x, p.z) });

// ---------------------------------------------------------------- measuring tape
const FRAC = { '¼': 0.25, '½': 0.5, '¾': 0.75 };
export function inches(text) {
  const m = /(\d+)\s*ft\s*(?:(\d+)?\s*([¼½¾])?\s*in)?/.exec(text || '');
  return m ? +m[1] * 12 + (+m[2] || 0) + (FRAC[m[3]] || 0) : 120;
}
export function feet(n) {
  const q = Math.round(n * 4) / 4, ft = Math.floor(q / 12), i = Math.floor(q - ft * 12), f = ['', '¼', '½', '¾'][Math.round((q % 1) * 4) % 4];
  return `${ft} ft ${i || !f ? i : ''}${f} in`;
}

// ---------------------------------------------------------------- preparation
function thing(g, st, kind, pos, o) {
  if (o.prop && !DIMS[o.prop]) throw new Error(`unknown prop ${o.prop} in ${g.scene.key}`);
  const ob = { id: g.nid++, kind, step: st.i, ...at3(g, pos), prop: null, how: 'use', done: false, yaw: st.i * 1.7, s: 1, lift: 0, ...o };
  st.obj = ob; g.objs.push(ob); return ob;
}
export function prep(g, st) {
  const L = g.L;
  switch (st.type) {
    case 'measure': {
      const a = g.spot(st.from), b = L.nearestFree(anchor(L, st.at).x, anchor(L, st.at).z, 0.5);
      st.pos = at3(g, b); st.total = inches(st.reads); st.len = Math.max(1, dist(a, b));
      thing(g, st, 'tape', a, { prop: st.laser ? 'laser' : null, yaw: angTo(a, b), label: st.laser ? 'Set up the laser' : 'Anchor the tape', ground: true });
      break;
    }
    case 'rhythm': {
      const pos = g.spot(st.pos);
      st.pos = at3(g, pos); st.got = 0; st.clock = 0; st.n = 0; st.streak = 0;
      const o = thing(g, st, 'work', pos, { prop: st.prop || null, label: st.verb || 'Begin', s: st.s || 1 });
      // work done against a wall moves up to the nearest one
      const room = L.roomAt(pos.x, pos.z), move = q => { Object.assign(o, at3(g, q)); st.pos = at3(g, q); };
      if (st.kind !== 'climb' && (st.wall || (!st.prop && st.kind === 'knock'))) {
        let w = null;
        if (st.wall === 'boards') for (const v of room?.wins || []) if ((!w || dist(v, pos) < dist(w, pos)) && L.clear(v.x - v.nx * 0.8, v.z - v.nz * 0.8, 0.35)) w = { x: v.x, z: v.z, nx: -v.nx, nz: -v.nz, win: v };
        if (st.wall === 'door') { const d = room?.doors.slice().sort((a, b) => dist(a, pos) - dist(b, pos))[0]; if (d) { const alongZ = d.w >= d.d, s = alongZ ? Math.sign(room.cz - d.z) : Math.sign(room.cx - d.x); w = { x: alongZ ? d.x : s > 0 ? room.x0 : room.x1, z: alongZ ? (s > 0 ? room.z0 : room.z1) : d.z, nx: alongZ ? 0 : s, nz: alongZ ? s : 0, door: d }; } }
        if (st.against) { const q = L.props.find(q => q.placed && q.name === st.against); if (q) { const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), u = st.along || 0, f = DIMS[q.name][5] * q.s - 0.12; w = { x: q.x + fx * f + fz * u, z: q.z + fz * f - fx * u, nx: fx, nz: fz }; } }
        w ||= wallSpot(L, room, pos.x, pos.z, 0.7, { stand: 0.8, above: 0.3, taken: L.props.filter(q => q.wallMounted) });
        if (w) {
          if (w.win) w.win.kind = true; // bare until the work is done
          o.on = w; o.yaw = Math.atan2(-w.nx, -w.nz); o.wall = true; move({ x: w.x + w.nx * 0.75, z: w.z + w.nz * 0.75 });
        }
      } else if (st.kind === 'climb' && !st.prop) {
        let best = 6, dir = null;
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = L.ray(pos.x, pos.z, Math.sin(a), Math.cos(a), 6); if (d < best) { best = d; dir = a; } }
        o.yaw = dir ?? Math.PI; o.wall = true;
        if (st.face !== undefined) { o.yaw = st.face * Math.PI / 180; const r = L.roomAt(o.x, o.z); if (r?.round) { Object.assign(o, at3(g, { x: r.cx + Math.sin(o.yaw) * (r.round - 0.3), z: r.cz + Math.cos(o.yaw) * (r.round - 0.3) })); st.pos = at3(g, o); o.flush = 0.55; } }
      }
      break;
    }
    case 'lead': {
      st.way = st.route.map(r => { const a = anchor(L, r); return at3(g, L.nearestFree(a.x, a.z, 0.5)); });
      const first = g.spot(st.way[0], 1.5, -1.5);
      st.npc = g.npcs.find(n => n.who === st.who && !n.escorted && !n.bound) || g.addNpc(st.who, first, { name: st.name, hidden: st.i > 0 });
      st.npc.escorted = true; st.npc.guide = true; st.leg = 1; st.said = 0;
      break;
    }
    case 'escort':
      if (st.carry && !st.who) {
        if (!DIMS[st.load]) throw new Error(`unknown prop ${st.load} in ${g.scene.key}`);
        thing(g, st, 'load', g.spot(st.from), { prop: st.load, label: st.verb || 'Pick up', take: true, ground: true });
      }
      break;
    case 'beat': st.cast = speakers(st.mid); break;
    case 'use':
      for (const o of st.objs) {
        // glass set in the way out of this room
        if (st.glazed) {
          const r = L.roomAt(o.x, o.z), d = r?.doors.find(d => d.glazed);
          if (d) {
            const D = L.rooms[d.room], alongZ = d.axis === 'z', s = alongZ ? Math.sign(r.cz - d.z) : Math.sign(r.cx - d.x), nx = alongZ ? 0 : s, nz = alongZ ? s : 0;
            o.glazed = { x: d.x, z: d.z, y: D.y, nx, nz, w: alongZ ? d.w : d.d, h: D.h, dep: alongZ ? d.d : d.w };
            Object.assign(o, at3(g, L.nearestFree(d.x + nx * 1.3, d.z + nz * 1.3, 0.4)));
          }
        }
        // pictures and notes hang on the nearest wall, to be looked at from in front
        if (HUNG.has(o.prop) && !L.void) {
          const r = L.roomAt(o.x, o.z), D = DIMS[o.prop], w = wallSpot(L, r, o.x, o.z, (D[3] - D[0]) * o.s / 2, { stand: 1.2, taken: (g.hung ||= []) });
          if (w) { g.hung.push(w); o.hang = w; o.lift = 0; Object.assign(o, at3(g, { x: w.x + w.nx * 1.2, z: w.z + w.nz * 1.2 })); }
        }
        if (o.frame && !o.subject && !o.npc && !o.prop) o.seen0 = subjectOf(g, o);
        const q = o.seen0?.q;
        if (q && q.wallMounted) { const f = L.nearestFree(q.x + Math.sin(q.yaw) * 2.6, q.z + Math.cos(q.yaw) * 2.6, 0.4); Object.assign(o, at3(g, f)); }
      }
      break;
  }
}

// ---------------------------------------------------------------- per-step life
export function begin(g, st) {
  if (st.type === 'lead') { st.npc.hidden = false; st.npc.gone = false; st.npc.st = 'move'; }
  if (st.type === 'go' && st.sneak) startWatch(g, st);
  if (st.seek) st.pulse = 0.4;
}

export function target(g, st) {
  switch (st.type) {
    case 'measure': return st.on ? st.pos : st.obj;
    case 'rhythm': return st.obj;
    case 'lead': return st.npc;
    case 'beat': return st.on ? null : st.pos;
    case 'escort': if (st.obj) return st.following ? st.pos : st.obj; break;
  }
  return undefined;
}
export function progress(g, st) {
  if (st.type === 'rhythm' && st.on) return `${Math.floor(st.got)}/${st.beats}`;
  if (st.type === 'measure' && st.on) return feet(st.total * st.k);
  return '';
}

// Interacting with a set piece's object.
export function use(g, o) {
  const st = g.steps[o.step], p = g.p;
  if (g.staged) return;
  if (o.kind === 'tape') { st.on = true; st.k = 0; o.done = true; g.emit('tape', { o, laser: !!st.laser }); }
  else if (o.kind === 'work') {
    if (st.on) return strikeBeat(g, st);
    st.on = true; st.clock = -0.4; st.last = -1; st.hitBeat = -1; st.missAt = undefined; p.letGo = false;
    // stand within arm's reach
    const gap = st.kind === 'climb' ? 0.1 : st.kind === 'haul' ? 2.2 : o.on ? -0.1 : o.wall ? 0.3 : st.prop ? clamp(Math.max(DIMS[st.prop][3] - DIMS[st.prop][0], DIMS[st.prop][5] - DIMS[st.prop][2]) * o.s * 0.5 + 0.45, 0.8, 1.5) : 0.8;
    const a = o.wall ? o.yaw + Math.PI : dist(o, p) > 0.1 ? angTo(o, p) : 0;
    st.stand = L2(g, o.x + Math.sin(a) * gap, o.z + Math.cos(a) * gap, p);
    p.using = o; p.useT = 0; p.work = st.kind; g.setSt(p, 'use'); g.emit('workStart', { step: st });
  } else if (o.kind === 'load') { o.done = true; lift(g, st); }
  else if (o.frame) { const at = subjectOf(g, o); g.framing = { o, t: 0, letGo: false, at, eye: vantage(g, at) }; g.setSt(p, 'aim'); p.vx = p.vz = 0; g.emit('frameStart', { o }); }
}

function lift(g, st) {
  const p = g.p; st.following = true; p.carry = st;
  if (st.npc) { st.npc.carried = true; st.npc.st = 'carried'; st.npc.stT = 0; }
  g.say(st.found); g.emit('follow', { npc: st.npc, carry: true });
  if (st.foes) g.spawnGroup(st.foes, p, st.i);
}
function setDown(g, st) {
  const p = g.p;
  if (p.carry === st) p.carry = null;
  if (st.obj) st.obj.done = true;
  const n = st.npc;
  if (n) {
    const q = g.L.nearestFree(st.pos.x + 0.8, st.pos.z + 0.4, 0.3);
    Object.assign(n, at3(g, q), { carried: false, st: st.endPose || 'move', stT: 0, speed: 0 });
  }
}

// Called however the step ends, including when a companion ends it or a save is restored.
export function end(g, st) {
  const p = g.p;
  if (st.obj && st.type !== 'choose') st.obj.done = true;
  if (st.type === 'rhythm') { st.on = false; st.got = st.beats; if (p.using === st.obj) { p.using = null; p.work = null; g.setSt(p, 'move'); } }
  if (st.type === 'measure') { st.on = false; st.k = 1; st.laid = true; }
  if (st.type === 'escort' && st.carry) setDown(g, st);
  if (st.type === 'lead') {
    const n = st.npc; Object.assign(n, st.way[st.way.length - 1], { speed: 0, guide: false, hidden: false });
    if (st.vanish || [].concat(st.after || []).some(f => f.startsWith('warp:'))) n.gone = true;
  }
  if (st.type === 'beat') { st.on = false; g.staged = null; for (const n of g.npcs) if (n.extra) n.gone = true; }
  // someone handed through to safety
  if (st.pass) for (const n of g.npcs) if (n.who === st.pass[0]) { const a = anchor(g.L, st.pass.slice(1)); Object.assign(n, at3(g, a), { yaw: angTo(a, st.pos || n), st: 'move', stT: 0 }); }
  if (st.sneak) { if (st.watch && !st.caught) g.addScore(T.score.unseen); if (st.watch) g.vanish(st.watch); st.watch = null; }
  if (g.framing && g.framing.o.step === st.i) { g.framing = null; if (p.st === 'aim') g.setSt(p, 'move'); }
}

// ---------------------------------------------------------------- rhythm
export const period = st => (st.pattern === 'sos' && st.got >= 2 && st.got < 4 ? T.beatPeriodSec * 1.5 : T.beatPeriodSec * (st.kind === 'haul' || st.kind === 'climb' ? 1.15 : st.kind === 'knock' ? 0.9 : 1));
// seconds from the nearest beat, negative when early
export function offBeat(st) { const P = period(st), ph = ((st.clock % P) + P) % P; return ph > P / 2 ? ph - P : ph; }
function strikeBeat(g, st) {
  const P = period(st), off = offBeat(st), idx = Math.round(st.clock / P), err = Math.abs(off) * 1000;
  const p = g.p; p.useT = 0;
  let grade = err <= T.beatPerfectMs ? 'perfect' : err <= T.beatGoodMs ? 'good' : 'miss';
  if (st.hitBeat === idx && grade !== 'miss') return; // one press per beat
  if (grade === 'miss' && st.clock - (st.missAt ?? -9) < T.beatMissGapSec) return;
  if (grade === 'miss') st.missAt = st.clock;
  if (grade !== 'miss') { st.hitBeat = idx; st.streak++; st.got += T.beatGoodGain; if (grade === 'perfect') g.addScore(T.score.beat); }
  else { st.streak = 0; st.got += T.beatMissGain; }
  st.n++; g.stuckT = 0;
  g.emit('beat', { step: st, grade, n: st.streak, o: st.obj });
  if (st.got >= st.beats - 1e-6) g.complete(st);
  else if (period(st) !== P) { st.clock = 0; st.last = 0; st.hitBeat = 0; }
}

// ---------------------------------------------------------------- tick
export function tick(g, st, dt, I) {
  const p = g.p;
  switch (st.type) {
    case 'measure':
      if (!st.on) break;
      st.k = clamp(1 - (dist(p, st.pos) - T.measureReachM) / Math.max(0.5, st.len - T.measureReachM), 0, 1);
      if (dist(p, st.pos) < T.measureReachM) { st.k = 1; g.emit('measured', { step: st }); g.complete(st); }
      break;
    case 'rhythm': {
      if (!st.on) break;
      if (p.st !== 'use' || p.using !== st.obj) { st.on = false; p.work = null; break; }
      if (st.stand) { p.x = damp(p.x, st.stand.x, 10, dt); p.z = damp(p.z, st.stand.z, 10, dt); p.yaw = turn(p.yaw, st.obj.wall ? st.obj.yaw : angTo(p, st.obj), 12, dt); }
      const P = period(st); st.clock += dt;
      const idx = Math.floor(st.clock / P);
      if (idx > st.last && st.clock >= 0) {
        st.last = idx; g.emit('pulse', { step: st });
        if (g.o.autoBeat && st.hitBeat !== idx) { st.hitBeat = idx; st.got += T.beatAutoGain * 2; p.useT = 0; g.emit('beat', { step: st, grade: 'good', n: 0, o: st.obj }); if (st.got >= st.beats - 1e-6) g.complete(st); }
      }
      break;
    }
    case 'lead': tickLead(g, st, dt); break;
    case 'escort':
      if (!st.carry) break;
      if (!st.following) { if (st.npc && !g.listening && dist(p, st.npc) < 2.6) lift(g, st); break; }
      if (st.npc) Object.assign(st.npc, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: 0 });
      if (dist(p, st.pos) < (st.r || 3)) g.complete(st);
      break;
    case 'beat':
      if (!st.on) {
        if (!g.listening && dist(p, st.pos) < (st.r || T.sceneReachM)) { st.on = true; st.wait = 0; g.staged = st; gather(g, st); g.say(st.mid, false, st.i, { staged: true }); g.emit('staged', { step: st }); }
      } else {
        if (g.line?.staged || !g.line) st.wait += dt;
        const busy = g.line?.staged || g.queue.some(l => l.staged);
        if ((!busy && st.wait > (g.o.quick ? 0.05 : 0.5)) || st.wait > T.sceneMaxSec) g.complete(st);
      }
      break;
    case 'go': if (st.watch) tickWatch(g, st, dt, I); break;
    case 'use':
      if (st.seek) {
        st.pulse -= dt;
        const o = g.target();
        if (o && st.pulse <= 0) { const d = dist(o, p); st.pulse = T.seekPulseSec * clamp(0.45 + d / 25, 0.5, 1.3); g.emit('seekPulse', { o, d, sound: st.sound }); }
        if (st.t > T.seekGiveUpSec) for (const q of st.objs) q.seen = g.t + 2;
      }
      break;
  }
}

function tickLead(g, st, dt) {
  const n = st.npc, p = g.p, mid = [].concat(st.mid || []), d = dist(n, p);
  const talking = g.line || g.queue.length;
  // hand out the conversation evenly along the way
  const along = (st.leg - 1 + (st.legLen ? 1 - clamp(dist(n, st.way[st.leg] || n) / st.legLen, 0, 1) : 0)) / Math.max(1, st.way.length - 1);
  if (st.said < mid.length && !talking && d < T.leadWaitM + 4 && (g.o.quick || along >= st.said / mid.length * 0.8 || st.leg >= st.way.length)) g.say(mid[st.said++], false, st.i);
  if (st.leg >= st.way.length) {
    n.speed = damp(n.speed, 0, 10, dt); n.yaw = turn(n.yaw, angTo(n, p), 5, dt);
    st.linger = (st.linger || 0) + dt;
    if (d < T.leadDoneM && (g.o.quick || (st.said >= mid.length && (!talking || st.linger > 12 )))) { while (st.said < mid.length) g.say(mid[st.said++]); g.complete(st); }
    return;
  }
  const w = st.way[st.leg];
  st.legLen ||= Math.max(1, dist(n, w));
  st.waiting = d > (st.waiting ? T.leadWaitM * 0.6 : T.leadWaitM) && !st.fast || (st.fast && d > 16);
  if (st.waiting) { n.speed = damp(n.speed, 0, 10, dt); n.yaw = turn(n.yaw, angTo(n, p), 5, dt); return; }
  const v = g.o.quick ? 9 : st.fast ? T.leadFastMps * clamp(1.3 - d / 16, 0.6, 1.2) : T.leadMps * (d < 3 ? 1.25 : 1);
  g.steer(n, w.x, w.z, v, dt, 0.3);
  g.L.settle(n, 15, dt);
  st.legT = (st.legT || 0) + dt;
  if (n.speed < 0.3) st.wedged = (st.wedged || 0) + dt; else st.wedged = 0;
  if (st.wedged > 2.5) { Object.assign(n, w); st.wedged = 0; }
  if (dist(n, w) < 1.2) { st.leg++; st.legLen = 0; st.legT = 0; n.repath = 0; }
}

// Whoever speaks in a staged conversation comes into view.
function gather(g, st) {
  const p = g.p; let i = 0;
  const base = dist(p, st.pos) > 1 ? angTo(p, st.pos) : p.yaw;
  for (const id of st.cast) {
    if (id === p.who || CAST[id]?.name === CAST[p.who].name || !CAST[id]?.body) continue;
    const a = base + (i % 2 ? -0.6 : 0.6) * (1 + (i >> 1) * 0.8); i++;
    const q = at3(g, g.L.nearestFree(p.x + Math.sin(a) * 2.6, p.z + Math.cos(a) * 2.6, 0.35));
    const who = g.allies.find(e => e.who === id) || g.npcs.find(n => n.who === id && !n.hidden && !n.gone);
    if (!who) { const n = g.addNpc(id, q); n.extra = true; n.yaw = angTo(n, p); }
    else if (dist(who, p) > 4.5 || !g.L.sight(p.x, p.z, who.x, who.z)) { Object.assign(who, q, { yaw: angTo(q, p), speed: 0 }); if (who.st === 'lie') who.st = 'move'; }
  }
}

// ---------------------------------------------------------------- framing
// What the lens settles on. face: the way a subject is best seen from.
const headOf = n => ({ x: n.x, y: n.y + (CAST[n.who]?.beast ? 0.55 : CAST[n.who]?.kid ? (n.st === 'sit' ? 0.85 : 1.05) : CAST[n.who]?.chair || n.st === 'sit' ? 1.15 : 1.5), z: n.z, near: true });
export function subjectOf(g, o) {
  const L = g.L, S = o.subject;
  if (o.seen0 && !o.seen0.who) return o.seen0;
  if (S === 'arch' && L.arches) { const a = L.arches[0]; return { x: a.x, y: 13, z: a.z, wide: true, arch: a }; }
  if (Array.isArray(S)) return { x: o.x + S[0], y: o.y + S[1], z: o.z + S[2], wide: !!L.great || (!o.back && Math.hypot(S[0], S[2]) > 8), far: !!L.great, face: o.face !== undefined ? o.face * Math.PI / 180 : undefined, back: o.back };
  if (S === 'shaft' && L.spiral) return { x: L.spiral.cx, y: o.y - 14, z: L.spiral.cz, wide: true, shaft: true };
  if (S === 'eyes') { // the far end of the longest sightline
    let best = 0, a = 0; for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8, d = L.ray(o.x, o.z, Math.sin(t), Math.cos(t), 20); if (d > best) { best = d; a = t; } }
    const d = Math.max(3, Math.min(best - 1, 12)); return { x: o.x + Math.sin(a) * d, y: o.y + 1.6, z: o.z + Math.cos(a) * d, eyes: true };
  }
  const group = who => {
    const N = who.filter(n => n && !n.gone); if (!N.length) return null;
    const H = N.map(headOf), c = k => H.reduce((s, h) => s + h[k], 0) / H.length, at = { x: c('x'), y: c('y'), z: c('z'), near: true, who: N };
    at.span = Math.max(0, ...H.map(h => dist(h, at)));
    const still = N.find(n => n.st !== 'move'); if (still) at.face = still.yaw + (still.tend ? 0.6 : 0);
    return at;
  };
  if (typeof S === 'string' && DIMS[S]) { const q = L.props.find(q => q.placed && q.name === S); if (q) return { x: q.x, y: q.y, z: q.z, wide: true, q }; }
  if (typeof S === 'string' && S.startsWith('@')) { const r = group(S.slice(1).split(' ').map(w => g.npcs.find(n => n.who === w && !n.gone))); if (r) return r; }
  if (o.npc) return group([o.npc]) || headOf(o.npc);
  if (o.prop) {
    const D = DIMS[o.prop];
    if (o.hang) return { x: o.hang.x, y: o.y + 1.1 + D[4] * o.s / 2, z: o.hang.z, near: true, face: o.hang.yaw, span: (D[3] - D[0]) * o.s * 0.3 };
    const P = o.place; return { x: P?.x ?? o.x, y: (P?.y ?? o.y + o.lift) + (o.shadow ? 1.85 * o.s : D[4] * o.s * 0.62), z: P?.z ?? o.z, near: true, face: o.shadow || D[5] - D[2] < 1 ? P?.yaw ?? o.yaw : undefined, both: !!o.shadow, span: o.shadow ? 0.5 * o.s : 0 };
  }
  let best = null, bs = 5;
  for (const n of g.npcs) if (!n.hidden && !n.gone) { const d = dist(n, o); if (d < bs) { bs = d; best = n; } }
  if (best) return group([best]);
  bs = 1e9;
  for (const q of L.props) {
    if (!(q.placed || q.name === 'screenproj')) continue;
    const D = DIMS[q.name], d = dist(q, o) - Math.min(4, D[4] * q.s * 0.3);
    if (d < 8 && d < bs) { bs = d; best = { x: q.x, y: q.y + Math.min(D[4] * q.s * (q.name === 'screenproj' ? 0.64 : q.name.startsWith('easel') ? 0.68 : 0.55), 9), z: q.z, wide: D[4] * q.s > 6, q, face: q.wallMounted || q.name.startsWith('easel') || q.name === 'screenproj' ? q.yaw : undefined, span: q.wallMounted ? (D[3] - D[0]) * q.s * 0.3 : 0 }; }
  }
  return best || { x: o.x, y: o.y + 1.4, z: o.z };
}
// Where to stand for the shot, when where the player stands will not do.
function vantage(g, S) {
  const p = g.p, L = g.L;
  if (S.shaft) { // lean out over the lip
    const a = Math.atan2(p.x - S.x, p.z - S.z), r = L.spiral.RI - 0.6;
    return { x: S.x + Math.sin(a) * r, y: p.y + 2.2, z: S.z + Math.cos(a) * r };
  }
  if (S.arch) { const a = S.arch, r = Math.min(19, g.L.ray(a.x, a.z, -a.dx, -a.dz, 24) - 1); return { x: a.x - a.dx * r + a.dz * 3, z: a.z - a.dz * r - a.dx * 3, y: p.y + 1.8 }; }
  if (S.wide || S.eyes) return null;
  const want = (S.back || (S.who ? 2.6 : 3)) + (S.span || 0) * 1.2, d = dist(p, S), from = angTo(S, p);
  let face = S.face ?? from;
  if (S.both && Math.abs(wrap(from - face)) > Math.PI / 2) face += Math.PI;
  const off = wrap(from - face);
  if (Math.abs(off) < 0.6 && d > want * 0.75 && d < want * 1.8) return null;
  const a0 = face + clamp(off, -0.3, 0.3);
  for (const k of [1, 0.8, 0.6]) for (const t of [0, 0.3, -0.3, 0.6, -0.6, 1, -1]) {
    const x = S.x + Math.sin(a0 + t) * want * k, z = S.z + Math.cos(a0 + t) * want * k;
    if (L.at(x, z) >= 0 && L.sight(x, z, S.x + Math.sin(a0 + t) * 0.3, S.z + Math.cos(a0 + t) * 0.3) && (L.free(x, z) || k < 1)) return { x, z };
  }
  return null;
}
export function frameTarget(g) {
  const st = g.step; if (!st?.frame || g.listening) return null;
  let best = null, bd = T.frameReachM;
  for (const o of g.active(st)) { const d = dist(o, g.p); if (d < bd && g.L.sight(g.p.x, g.p.z, o.x, o.z)) { bd = d; best = o; } }
  return best;
}
export function tickFrame(g, dt, I) {
  const f = g.framing, p = g.p;
  if (!f) return;
  if (p.st !== 'aim' || f.o.done) { g.framing = null; if (p.st === 'aim') g.setSt(p, 'move'); return; }
  // a direction still held from the walk up does not cancel; a fresh one does
  const push = Math.hypot(I.mx, I.mz) > 0.3; if (!push) f.letGo = true;
  if ((push && f.letGo) || I.dodge) { g.framing = null; g.setSt(p, 'move'); p.buf = null; return; }
  if (dist(p, f.at) > 0.3) p.yaw = turn(p.yaw, angTo(p, f.at), 12, dt);
  for (const n of f.at.who || []) if (n.st === 'move') n.yaw = turn(n.yaw, angTo(n, f.eye || p), 8, dt);
  f.t += dt * (g.o.quick ? 6 : 1);
  if (f.t >= T.frameSec) {
    g.framing = null; g.setSt(p, 'move'); p.buf = null;
    g.emit('photo', { o: f.o, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
    g.net?.ev(1, p.x, p.z);
    f.o.shot = true; g.useObj(f.o);
  }
}

// ---------------------------------------------------------------- sneaking
function startWatch(g, st) {
  const p = g.p, L = g.L;
  const path = L.findPath(p.x, p.z, st.pos.x, st.pos.z) || [st.pos];
  // patrol across the middle of the way
  let len = 0, prev = p; const segs = path.map(q => { const l = dist(prev, q); const s = { a: { x: prev.x, z: prev.z }, b: q, l, at: len }; len += l; prev = q; return s; });
  const along = k => { const s = segs.find(s => k * len <= s.at + s.l) || segs[segs.length - 1], u = clamp((k * len - s.at) / (s.l || 1), 0, 1); return { x: s.a.x + (s.b.x - s.a.x) * u, z: s.a.z + (s.b.z - s.a.z) * u }; };
  const a = L.nearestFree(along(0.75).x, along(0.75).z, 0.4), b = L.nearestFree(along(0.4).x, along(0.4).z, 0.4);
  // step aside from the line where there is room
  const side = (q, s) => { const yaw = angTo(a, b) + s * 1.57; for (let r = 4; r > 0.5; r -= 0.5) { const x = q.x + Math.sin(yaw) * r, z = q.z + Math.cos(yaw) * r; if (L.clear(x, z, 0.5) && L.reach(x, z) && L.sight(q.x, q.z, x, z)) return { x, z }; } return q; };
  const A = side(a, 1), B = side(b, -1);
  const f = g.spawn('beast', A.x, A.z, { id: 950 + st.i, chaser: true });
  f.watch = true; f.chaser = false; f.aware = false; f.st = 'move'; f.posts = [B, A]; f.post = 0; f.rest = T.watchPauseSec; f.yaw = angTo(A, B) + 2.5;
  f.name = 'The thing that follows';
  st.watch = f; st.seenK = 0; st.grace = T.watchGraceSec; st.home = { x: p.x, z: p.z };
}
function tickWatch(g, st, dt, I) {
  const f = st.watch, p = g.p; f.stT += dt; st.grace -= dt;
  g.L.settle(f, 15, dt);
  const d = dist(f, p), loud = p.speed > T.sneakMps + 0.8 || p.st === 'dodge' || p.st === 'call' || p.st === 'flash';
  const facing = Math.abs(wrap(angTo(f, p) - f.yaw)) < T.watchSeeDeg * Math.PI / 360;
  const sees = st.grace <= 0 && g.L.sight(f.x, f.z, p.x, p.z) && ((facing && d < T.watchSeeM * (p.speed < 0.4 ? 0.6 : 1)) || d < (loud ? T.watchHearM * 2.5 : T.watchHearM * 0.7));
  st.seen = sees;
  const was = st.seenK;
  st.seenK = clamp(st.seenK + (sees ? T.watchFillPerSec * (loud ? 1.6 : 1) * clamp(1.5 - d / T.watchSeeM, 0.6, 1.5) : -T.watchDrainPerSec) * dt, 0, 1);
  if (was === 0 && st.seenK > 0) g.emit('noticed', { f });
  if (sees) { f.speed = damp(f.speed, 0, 8, dt); f.yaw = turn(f.yaw, angTo(f, p), 4, dt); }
  else if (f.rest > 0) { f.rest -= dt; f.speed = damp(f.speed, 0, 8, dt); f.yaw += Math.sin(f.stT * 1.5) * 0.8 * dt; }
  else { const q = f.posts[f.post]; g.steer(f, q.x, q.z, T.watchMps, dt, 0.35); if (dist(f, q) < 0.8 || (f.legT = (f.legT || 0) + dt) > 10) { f.post ^= 1; f.rest = T.watchPauseSec; f.legT = 0; f.repath = 0; } }
  if (st.seenK >= 1) {
    st.caught = (st.caught || 0) + 1; st.seenK = 0; st.grace = T.watchGraceSec * 1.5;
    g.emit('caught', { f }); g.emit('fx', { fx: 'growl' });
    g.hurt(15, f, true);
    // after a few tries it loses interest, so nobody is held here for ever
    if (st.caught >= 3) { g.vanish(f); st.watch = null; return; }
    g.place(st.home.x, st.home.z); g.emit('fx', { fx: 'black' });
    Object.assign(f, f.posts[1], { post: 0, rest: T.watchPauseSec, repath: 0 });
  }
}

// Who is speaking, if they are here to be seen.
export function speakerOf(g, l) {
  if (!l?.who) return null;
  const is = e => e.who === l.id || CAST[e.who]?.name === l.who || (e.name && e.name.toLowerCase() === l.who.toLowerCase());
  if (is(g.p)) return g.p;
  return g.allies.find(is) || g.npcs.find(n => !n.hidden && !n.gone && is(n) && dist(n, g.p) < 25) || null;
}
export const speakers = lines => [...new Set([].concat(lines || []).map(l => parseLine(l).id).filter(Boolean))];
