// Five-a-side rules, shared by the story, offline matches and the live hub.
// No imports: the hub loads this file alone. Team 0 defends +Z and attacks -Z.

export const PITCH = { hx: 10, hz: 16, goal: 2.1, bar: 1.95 };
export const F = {
  runMps: 6.4, sprintMps: 7.6, dribbleMps: 5.8, botMps: 5.2, keeperMps: 5.4, accel: 9,
  reachM: 0.9, humanReach: 1.3, stealM: 0.95, stealSec: 0.7,
  tackleM: 2.3, tackleMps: 10, tackleSec: 0.28, tackleCoolSec: 1.3, downSec: 1.0, botTacklePerSec: 0.55, botTackleHit: 0.6,
  shotMps: 21, passMps: 13, drag: 0.5, roll: 1.6, bounce: 0.5, wall: 0.7, gravity: 13, kickLockSec: 0.35,
  keeperSave: 0.8, goalPauseSec: 2.8, overPauseSec: 8, assist: 0.4, maxStepM: 3.5, idleSec: 25,
};
const hyp = Math.hypot, cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = m => { m.seed = (m.seed * 16807) % 2147483647; return m.seed / 2147483647; };
export const dirOf = team => (team === 0 ? -1 : 1);

// Formation as fractions of the half pitch, for the side defending +Z.
const FORM = [[0, 0.94], [0, 0.55], [-0.55, 0.3], [0.55, 0.3], [0, 0.12]];

export function createMatch({ seed = 1, seconds = 120, size = 5, skill = [1, 1], endless = true, live = false } = {}) {
  const m = { seed: (Math.abs(Math.floor(seed)) % 2147483646) + 1, t: 0, len: seconds, left: seconds, phase: 'play', wait: 0, score: [0, 0], round: 1, size, skill: skill.slice(), endless, live, kickoff: 0, last: -1, hold: false,
    ball: { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lock: 0, by: -1, to: -1, tried: 0, sure: 0 }, players: [], ev: [] };
  for (let team = 0; team < 2; team++) for (let i = 0; i < size; i++) m.players.push({ slot: m.players.length, team, i, keeper: i === 0, human: 0, x: 0, z: 0, ry: 0, speed: 0, vx: 0, vz: 0, act: '', actT: 0, actN: 0, cool: 0, down: 0, hold: 0, press: 0, think: 0, goals: 0, steals: 0, passes: 0, slide: 0, sx: 0, sz: 0, warp: 0, idle: 0 });
  kickoff(m, 0);
  return m;
}

function home(m, p) {
  const f = FORM[p.i === m.size - 1 && m.size < 5 ? 4 : p.i] || FORM[1], s = p.team ? -1 : 1;
  return { x: f[0] * PITCH.hx * s, z: Math.max(1.5, f[1] * PITCH.hz) * s };
}
export function kickoff(m, team) {
  Object.assign(m.ball, { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lock: 0, by: -1, to: -1, tried: 0, sure: 0 });
  for (const p of m.players) { const h = home(m, p); Object.assign(p, { x: h.x, z: h.z, ry: p.team ? 0 : Math.PI, vx: 0, vz: 0, speed: 0, act: '', actT: 0, down: 0, cool: 0, hold: 0, press: 0, slide: 0, warp: (p.warp + 1) % 1000 }); }
  const k = m.players.filter(p => p.team === team && !p.keeper).sort((a, b) => (b.human ? 1 : 0) - (a.human ? 1 : 0) || b.i - a.i)[0];
  if (k) { k.x = 0; k.z = -dirOf(team) * 0.7; take(m, k); k.hold = -0.5; m.ball.lock = 0.8; }
  m.kickoff = team; m.phase = 'play';
}
export function take(m, p) { const b = m.ball; b.owner = p.slot; b.by = p.slot; b.vx = b.vy = b.vz = 0; b.y = 0.11; b.to = -1; b.tried = 0; b.sure = 0; p.hold = 0; p.press = 0; p.think = 0; }
export const act = (p, a, t = 0.5) => { p.act = a; p.actT = t; p.actN = (p.actN + 1) % 1000; };
const emit = (m, k, p, x, z) => { const e = { k, slot: p ? p.slot : -1, x: x ?? p?.x ?? 0, z: z ?? p?.z ?? 0 }; if (m.ev.length < 24) m.ev.push(e); return e; };

export function join(m, id, team) {
  const have = slotOf(m, id); if (have) return have.slot;
  const n = t => m.players.filter(p => p.team === t && p.human).length;
  const order = team !== undefined ? [team] : n(1) < n(0) ? [1, 0] : [0, 1];
  for (const t of order) { const p = m.players.filter(p => p.team === t && !p.human && !p.keeper).sort((a, b) => b.i - a.i)[0]; if (p) { Object.assign(p, { human: id, goals: 0, steals: 0, passes: 0, idle: 0, slide: 0, warp: (p.warp + 1) % 1000 }); return p.slot; } }
  return -1;
}
export function leave(m, id) { const p = slotOf(m, id); if (p) p.human = 0; }
export const slotOf = (m, id) => (id ? m.players.find(p => p.human === id) || null : null);

// Hand a human's control to another outfield teammate.
export function swap(m, id, to) {
  const p = slotOf(m, id); if (!p || !to || to === p || to.human || to.keeper || to.team !== p.team) return p;
  p.human = 0; to.human = id; to.slide = 0; for (const k of ['goals', 'steals', 'passes']) { to[k] = p[k]; p[k] = 0; }
  return to;
}
export function switchTo(m, id, force = false) {
  const p = slotOf(m, id); if (!p) return null; const b = m.ball;
  const o = b.owner >= 0 ? m.players[b.owner] : null;
  if (o && o.team === p.team && !o.keeper && !o.human) return swap(m, id, o);
  let best = null, bd = force ? 1e9 : hyp(p.x - b.x, p.z - b.z) - 3;
  for (const q of m.players) if (q.team === p.team && !q.keeper && !q.human) { const d = hyp(q.x - b.x, q.z - b.z); if (d < bd) { bd = d; best = q; } }
  return best ? swap(m, id, best) : p;
}

// Human input: a pose plus one-shot intents.
export function input(m, id, c) {
  const p = slotOf(m, id); if (!p || !c) return;
  if (Number.isFinite(c.x) && Number.isFinite(c.z) && m.phase === 'play' && (c.warp === undefined || c.warp === p.warp)) {
    let dx = cl(c.x, -PITCH.hx, PITCH.hx) - p.x, dz = cl(c.z, -PITCH.hz, PITCH.hz) - p.z; const d = hyp(dx, dz);
    if (d > F.maxStepM) { dx *= F.maxStepM / d; dz *= F.maxStepM / d; }
    if (d > 0.05) p.idle = 0;
    if (p.down <= 0 || !m.live) { p.x += dx; p.z += dz; }
    if (Number.isFinite(c.ry)) p.ry = c.ry;
    p.speed = Number.isFinite(c.speed) ? cl(c.speed, 0, 12) : p.speed;
    p.vx = Math.sin(p.ry) * p.speed; p.vz = Math.cos(p.ry) * p.speed;
  }
  if (m.phase !== 'play' || p.down > 0) return;
  if (!(c.kick || c.pass || c.tackle)) return;
  p.idle = 0;
  let kx = Number.isFinite(c.kx) ? c.kx : Math.sin(p.ry), kz = Number.isFinite(c.kz) ? c.kz : Math.cos(p.ry); const l = hyp(kx, kz); if (l < 1e-3) { kx = 0; kz = dirOf(p.team); } else { kx /= l; kz /= l; }
  const pw = cl(Number.isFinite(c.power) ? c.power : 0.7, 0, 1);
  const saved = m.ev; m.ev = [];
  const mine = m.ball.owner === p.slot;
  if (c.kick && mine) shoot(m, p, kx, kz, pw);
  else if (c.pass && mine) pass(m, p, kx, kz);
  else if (!mine) tackle(m, p, kx, kz);
  m.q = (m.q || []).concat(m.ev).slice(-16); m.ev = saved;
}

export function launch(m, p, dx, dz, sp, lift) {
  const b = m.ball, l = hyp(dx, dz) || 1;
  b.owner = -1; b.by = p.slot; b.lock = F.kickLockSec; b.vx = dx / l * sp; b.vz = dz / l * sp; b.vy = lift; b.x = p.x + dx / l * 0.5; b.z = p.z + dz / l * 0.5; b.tried = 0; b.to = -1; b.sure = 0;
  p.ry = Math.atan2(dx, dz); act(p, 'kick', 0.45);
}
function shoot(m, p, kx, kz, pw) {
  const gz = dirOf(p.team) * PITCH.hz, kp = m.players.find(q => q.keeper && q.team !== p.team);
  let dx = kx, dz = kz;
  // A shot roughly goalward is bent onto the target, toward the side the stick leans.
  const tz = gz - p.z, lean = Math.abs(kx) > 0.25 ? Math.sign(kx) : kp && kp.x > 0 ? -1 : 1;
  const far = hyp(p.x, tz), spread = (rnd(m) - 0.5) * (0.6 + far * 0.16) * (pw > 0.95 ? 1.8 : 1);
  const gx = lean * (PITCH.goal - 0.8) + spread, tx = gx - p.x, tl = hyp(tx, tz) || 1;
  const facing = (tx * kx + tz * kz) / tl;
  if (facing > F.assist || (tl < 20 && facing > -0.3)) { dx = tx / tl; dz = tz / tl; }
  launch(m, p, dx, dz, F.shotMps * (0.7 + 0.4 * pw), 1 + pw * 2.6 + (pw > 0.95 ? 2 : 0));
  emit(m, 'shot', p);
}
export function mateFor(m, p, kx, kz) {
  let best = null, bs = -1e9;
  for (const q of m.players) {
    if (q === p || q.team !== p.team || q.down > 0) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz) || 1, dot = (dx * kx + dz * kz) / d;
    let open = 9; for (const o of m.players) if (o.team !== p.team) open = Math.min(open, hyp(o.x - q.x, o.z - q.z));
    const s = dot * 3 - d * 0.08 + Math.min(open, 5) * 0.3 + (q.keeper ? -3 : 0) + (q.human ? 0.8 : 0);
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}
export function pass(m, p, kx, kz, to) {
  const q = to || mateFor(m, p, kx, kz); if (!q) return launch(m, p, kx, kz, F.passMps, 0.5);
  const d = hyp(q.x - p.x, q.z - p.z), sp = cl(d * 1.2 + 6, 9, 18), lead = d / sp * 0.8;
  launch(m, p, q.x + q.vx * lead - p.x, q.z + q.vz * lead - p.z, sp, 0.4);
  m.ball.to = q.slot; p.passes = Math.min(999, p.passes + 1); emit(m, 'pass', p);
}
export function tackle(m, p, kx, kz) {
  if (p.cool > 0 || p.down > 0) return false;
  const b = m.ball, o = b.owner >= 0 ? m.players[b.owner] : null;
  p.cool = F.tackleCoolSec * (p.human ? 1 : 2); act(p, 'tackle', 0.5); emit(m, 'tackle', p);
  const tx = (o ? o.x : b.x) - p.x, tz = (o ? o.z : b.z) - p.z, d = hyp(tx, tz) || 1;
  if (d < F.tackleM * 1.8) { kx = tx / d; kz = tz / d; }
  p.slide = F.tackleSec; p.sx = kx; p.sz = kz; p.ry = Math.atan2(kx, kz); p.whiff = false;
  if (!p.human && rnd(m) > F.botTackleHit * (o?.human ? 0.9 : 1) * m.skill[p.team]) p.whiff = true;
  if (p.human && o && !o.human && rnd(m) > (m.live ? 0.75 : 0.8) - (m.skill[o.team] - 1) * 0.5) p.whiff = true;
  if (o && o.team !== p.team && !o.keeper && !p.whiff && d < (p.human ? F.tackleM : 1.6)) win(m, p, o);
  return true;
}
export function win(m, p, o) {
  o.down = F.downSec * (o.human ? 0.7 : 1); act(o, 'stumble', 0.7); p.steals = Math.min(999, p.steals + 1); p.slide = 0;
  take(m, p); m.ball.lock = 0.7; emit(m, 'steal', p);
}

export function step(m, dt) {
  m.ev = m.q || []; m.q = []; m.t += dt;
  for (const p of m.players) { p.cool -= dt; p.down -= dt; if ((p.actT -= dt) <= 0) p.act = ''; }
  if (m.phase !== 'play') {
    m.wait -= dt; if (m.phase === 'goal' && !m.hold) m.left = Math.max(0.5, m.left - dt); for (const p of m.players) { p.speed = 0; p.vx = p.vz = 0; }
    roll(m, dt, true);
    if (m.wait <= 0 && !m.hold) {
      if (m.phase === 'goal') kickoff(m, m.kickoff);
      else if (m.endless) { m.round = m.round % 99999 + 1; m.score = [0, 0]; m.left = m.len; for (const p of m.players) p.goals = p.steals = p.passes = 0; kickoff(m, m.round % 2 ? 0 : 1); emit(m, 'start'); }
    }
    return m.ev;
  }
  if (!m.hold) m.left -= dt;
  if (m.left <= 0) { m.left = 0; m.phase = 'over'; m.wait = F.overPauseSec; m.ball.owner = -1; emit(m, 'over'); return m.ev; }

  const b = m.ball;
  // the nearest outfielder of each side goes for the ball
  const chase = [null, null], cd = [1e9, 1e9];
  for (const p of m.players) if (!p.keeper && p.down <= 0) { const d = hyp(p.x - b.x, p.z - b.z) - (p.human && p.idle < 6 ? 2 : 0); if (d < cd[p.team]) { cd[p.team] = d; chase[p.team] = p; } }
  m.flip = !m.flip; const N = m.players.length;
  for (let i = 0; i < N; i++) {
    const p = m.players[m.flip ? N - 1 - i : i];
    if (p.human) p.idle += dt;
    if (p.slide > 0) { p.slide -= dt; if (!p.human) { p.x += p.sx * F.tackleMps * dt; p.z += p.sz * F.tackleMps * dt; } const o = b.owner >= 0 ? m.players[b.owner] : null; if (o && o.team !== p.team && !p.whiff && !o.keeper && hyp(o.x - p.x, o.z - p.z) < 1.2) win(m, p, o); }
    else if (!p.human) bot(m, p, dt, chase[p.team] === p);
    p.x = cl(p.x, -PITCH.hx + 0.3, PITCH.hx - 0.3); p.z = cl(p.z, -PITCH.hz + 0.3, PITCH.hz - 0.3);
  }
  for (let i = 0; i < m.players.length; i++) for (let j = i + 1; j < m.players.length; j++) {
    const a = m.players[i], c = m.players[j], dx = c.x - a.x, dz = c.z - a.z, d = hyp(dx, dz);
    if (d < 0.7 && d > 1e-4) { const k = (0.7 - d) / d * 0.5; if (!a.human) { a.x -= dx * k; a.z -= dz * k; } if (!c.human) { c.x += dx * k; c.z += dz * k; } }
  }
  b.lock -= dt;
  const o = b.owner >= 0 ? m.players[b.owner] : null;
  if (o) {
    o.hold += dt;
    const lead = 0.55 + Math.sin(m.t * 9) * 0.08 * Math.min(1, o.speed / 4);
    b.x = cl(o.x + Math.sin(o.ry) * lead, -PITCH.hx + 0.1, PITCH.hx - 0.1); b.z = o.z + Math.cos(o.ry) * lead; b.y = 0.11;
    if (Math.abs(b.z) > PITCH.hz && Math.abs(b.x) < PITCH.goal && (b.z < 0 ? 0 : 1) === o.team) { goal(m, o.team); return m.ev; }
    b.z = cl(b.z, -PITCH.hz + 0.1, PITCH.hz - 0.1);
    if (m.live && o.human && o.hold > 8 && o.idle > 6) { pass(m, o, 0, dirOf(o.team)); return m.ev; }
    if (b.lock <= 0 && !o.keeper) for (const q of m.players) {
      if (q.team === o.team || q.down > 0) continue;
      if (hyp(q.x - b.x, q.z - b.z) < F.stealM) {
        q.press += dt * (q.human ? 1.8 : m.skill[q.team]) * (o.human && !q.human ? 0.9 : 1);
        if (q.press > F.stealSec) { q.steals = Math.min(999, q.steals + 1); take(m, q); b.lock = 0.7; emit(m, 'steal', q); break; }
      } else q.press = Math.max(0, q.press - dt);
    }
  } else {
    roll(m, dt, false);
    if (m.phase !== 'play') return m.ev;
    if (b.sure) return m.ev;
    let best = null, bd = 1e9;
    for (const p of m.players) {
      if (p.down > 0 || (b.lock > 0 && p.slot === b.by) || b.tried & (1 << p.slot)) continue;
      const r = p.keeper ? 1.35 : F.reachM * (p.human ? F.humanReach : 1), d = hyp(p.x - b.x, p.z - b.z);
      if (d > r || b.y > (p.keeper ? 2.2 : 1.3)) continue;
      const sp = hyp(b.vx, b.vz), from = m.players[b.by];
      if (from && from.team !== p.team && sp > 13) {
        // a hard shot may beat whoever is in its way
        const stop = p.keeper ? cl(F.keeperSave * m.skill[p.team] - (sp - 18) * 0.035 - d * 0.2 - (from.human ? (m.live ? 0.05 : 0.1) : 0) + (from.human ? 0.22 : 0), 0.2, 0.93) : 0.35;
        if (rnd(m) > stop) { b.tried |= 1 << p.slot; if (p.keeper) act(p, 'save', 0.7); continue; }
      }
      const k = d - (p.human ? 0.4 : 0) + rnd(m) * 0.01; if (k < bd) { bd = k; best = p; }
    }
    if (best) {
      const sp = hyp(b.vx, b.vz);
      if (best.keeper && sp > 12) { act(best, 'save', 0.7); emit(m, 'save', best); }
      take(m, best); b.lock = 0.3;
    }
  }
  return m.ev;
}

export function goal(m, team) {
  const b = m.ball, by = m.players[b.by];
  m.score[team] = Math.min(99, m.score[team] + 1); m.phase = 'goal'; m.wait = F.goalPauseSec; m.kickoff = 1 - team; m.last = team;
  if (by && by.team === team) { by.goals = Math.min(99, by.goals + 1); act(by, 'cheer', 2.2); }
  b.owner = -1; b.sure = 0; emit(m, 'goal', by, b.x, b.z).team = team;
}

function roll(m, dt, dead) {
  const b = m.ball; if (b.owner >= 0) return;
  b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.vy -= F.gravity * dt;
  if (b.y < 0.11) { b.y = 0.11; b.vy = b.vy < -2 ? -b.vy * F.bounce : 0; }
  const sp = hyp(b.vx, b.vz);
  if (sp > 0) { const ns = Math.max(0, sp - (sp * F.drag + (b.y <= 0.12 ? F.roll : 0.2)) * dt * (dead ? 4 : 1)); b.vx *= ns / sp; b.vz *= ns / sp; }
  if (Math.abs(b.x) > PITCH.hx - 0.11) { b.x = Math.sign(b.x) * (PITCH.hx - 0.11); b.vx *= -F.wall; if (sp > 6) emit(m, 'board', null, b.x, b.z); }
  if (Math.abs(b.z) > PITCH.hz - 0.11) {
    const inMouth = Math.abs(b.x) < PITCH.goal && b.y < PITCH.bar;
    if (dead) { if (Math.abs(b.z) > PITCH.hz + 1) { b.z = Math.sign(b.z) * (PITCH.hz + 1); b.vz *= -0.2; } }
    else if (inMouth) { if (Math.abs(b.z) > PITCH.hz + 0.1) goal(m, b.z < 0 ? 0 : 1); }
    else { if (Math.abs(b.x) < PITCH.goal + 0.3 && b.y < PITCH.bar + 0.3) emit(m, 'post', null, b.x, b.z); else if (sp > 6) emit(m, 'board', null, b.x, b.z); b.z = Math.sign(b.z) * (PITCH.hz - 0.11); b.vz *= -F.wall; }
  }
}

function go(p, x, z, sp, dt) {
  const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz), s = d < 0.15 ? 0 : Math.min(sp, d * 3);
  const k = Math.min(1, F.accel * dt);
  p.vx += ((d ? dx / d * s : 0) - p.vx) * k; p.vz += ((d ? dz / d * s : 0) - p.vz) * k;
  p.x += p.vx * dt; p.z += p.vz * dt; p.speed = hyp(p.vx, p.vz);
  if (p.speed > 0.4) p.ry = Math.atan2(p.vx, p.vz);
}

function bot(m, p, dt, chaser) {
  const b = m.ball, o = b.owner >= 0 ? m.players[b.owner] : null, dir = dirOf(p.team), sk = m.skill[p.team], sp = F.botMps * (0.7 + 0.3 * sk);
  if (p.down > 0) { p.vx = p.vz = p.speed = 0; return; }
  const gz = dir * PITCH.hz;
  if (o === p) {
    let near = null, nd = 1e9; for (const q of m.players) if (q.team !== p.team && !q.keeper) { const d = hyp(q.x - p.x, q.z - p.z); if (d < nd) { nd = d; near = q; } }
    const gd = hyp(p.x, gz - p.z);
    if (p.keeper) { go(p, p.x, p.z, 1, dt); if (p.hold > 1) pass(m, p, 0, dir); return; }
    p.think -= dt;
    if (p.hold > 0.5 && p.think <= 0) {
      p.think = 0.25;
      if (gd < 12 && (gd < 6.5 || rnd(m) < 0.25)) { const err = (rnd(m) - 0.5) * 3.6 / sk; launch(m, p, err + (rnd(m) < 0.5 ? -1.1 : 1.1) - p.x, gz - p.z, F.shotMps * (0.8 + 0.15 * sk), 1.5 + rnd(m) * 2.8); emit(m, 'shot', p); return; }
      const hum = m.players.find(q => q.human && q.team === p.team && q.down <= 0 && q.idle < 8);
      if (nd < 2 && rnd(m) < 0.3 || p.hold > 4) { pass(m, p, 0, dir); return; }
      if (hum && p.hold > 0.7 && rnd(m) < 0.22 && hyp(hum.x - p.x, hum.z - p.z) < 18) { pass(m, p, 0, dir, hum); return; }
    }
    let tx = p.x * 0.6;
    if (near && nd < 4 && (near.z - p.z) * dir > 0) tx = p.x + ((near.x - p.x) * -dir > 0 ? 4 : -4) * dir;
    go(p, cl(tx, -8, 8), gz, F.dribbleMps * (0.62 + 0.2 * sk), dt); return;
  }
  if (p.keeper) {
    const z0 = -dir * (PITCH.hz - 0.9), bd = Math.abs(b.z - z0);
    let tx = cl(b.x * 0.35, -PITCH.goal, PITCH.goal), tz = z0 + dir * cl(2.5 - bd * 0.15, 0, 2), k = F.keeperMps * (0.7 + 0.3 * sk);
    if (!o && b.vz * dir < -8) { const t = (z0 - b.z) / b.vz; if (t > 0 && t < 1.5) { tx = cl(b.x + b.vx * t, -PITCH.goal - 0.3, PITCH.goal + 0.3); tz = z0; } }
    else if (!o && bd < 6 && Math.abs(b.x) < 5) { tx = b.x; tz = b.z; }
    go(p, tx, tz, k, dt); if (p.speed < 1) p.ry = Math.atan2(b.x - p.x, b.z - p.z); return;
  }
  if (!o && b.to === p.slot) { go(p, b.x + b.vx * 0.2, b.z + b.vz * 0.2, sp * 1.1, dt); return; }
  if (!chaser && o?.human && o.team !== p.team && p.i === 1 && (b.z * dir) < 2) chaser = true;
  if (chaser && (!o || o.team !== p.team)) {
    go(p, b.x + b.vx * 0.25, b.z + b.vz * 0.25 - (o ? dir * 0.3 : 0), sp * (o?.human ? 1.25 : 1.08), dt);
    if (o && !o.keeper && b.lock <= 0 && p.cool <= 0 && hyp(o.x - p.x, o.z - p.z) < 1.8 && rnd(m) < dt * F.botTacklePerSec * sk * (o.human ? 1.8 : 1)) tackle(m, p, 0, dir);
    return;
  }
  const h = home(m, p), att = o && o.team === p.team;
  let tx = h.x * 0.8 + b.x * 0.35, tz = h.z * 0.6 + b.z * 0.55 + (att ? dir * 6 : -dir * 1.5);
  if (att && p.i >= 2) tx -= (p.i % 2 ? 1.5 : -1.5) * dir;
  tz = cl(tz, -PITCH.hz + 3, PITCH.hz - 3); tx = cl(tx, -PITCH.hx + 1, PITCH.hx - 1);
  go(p, tx, tz, sp * 0.85, dt);
  if (p.speed < 0.6) p.ry = Math.atan2(b.x - p.x, b.z - p.z);
}

export function points(m, id) {
  const p = slotOf(m, id); if (!p) return 0;
  const a = m.score[p.team], b = m.score[1 - p.team];
  return Math.min(20000, p.goals * 300 + p.steals * 60 + Math.min(p.passes, 30) * 20 + a * 100 + (a > b ? 500 : a === b ? 200 : 50));
}

// ---- wire form
const ACTS = ['', 'kick', 'tackle', 'stumble', 'save', 'cheer'], PH = ['play', 'goal', 'over'];
const q = v => Math.round(v * 100), u = v => v / 100;
export function snapshot(m) {
  const b = m.ball;
  return { h: [q(m.t), q(m.left), PH.indexOf(m.phase), m.score[0], m.score[1], m.round, m.last, m.len],
    b: [q(b.x), q(b.y), q(b.z), q(b.vx), q(b.vy), q(b.vz), b.owner, b.by],
    p: m.players.map(p => [q(p.x), q(p.z), q(p.ry), Math.round(p.speed * 10), Math.max(0, ACTS.indexOf(p.act)), p.actN, p.human || 0, p.warp, p.down > 0 ? 1 : 0, p.goals, p.steals, p.passes]) };
}
export function restore(s, m) {
  if (!m || m.players.length !== s.p.length) m = createMatch({ size: s.p.length / 2, seconds: s.h[7], live: true });
  m.t = u(s.h[0]); m.left = u(s.h[1]); m.phase = PH[s.h[2]] || 'play'; m.score = [s.h[3], s.h[4]]; m.round = s.h[5]; m.last = s.h[6]; m.len = s.h[7];
  const b = m.ball; [b.x, b.y, b.z, b.vx, b.vy, b.vz] = s.b.slice(0, 6).map(u); b.owner = s.b[6]; b.by = s.b[7];
  s.p.forEach((a, i) => { const p = m.players[i]; p.x = u(a[0]); p.z = u(a[1]); p.ry = u(a[2]); p.speed = a[3] / 10; p.act = ACTS[a[4]] || ''; p.actN = a[5]; p.human = a[6]; p.warp = a[7]; p.down = a[8]; p.goals = a[9]; p.steals = a[10]; p.passes = a[11]; });
  return m;
}
