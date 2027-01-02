// Ground simulation for exploration, traversal, hunting and combat. No rendering here.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CAST, FOES, WEAPONS, list, foeList, povOf, isHuman } from './world.js';
import { layoutFor, spot, confine, clear } from './layout.js';
import { rng, clamp, damp, wrap, turn, dist } from './util.js';

const DEG = Math.PI / 180;
export const blankInput = () => ({ mx: 0, mz: 0, act: false, actP: false, altP: false, jumpP: false, jump: false, dashP: false, sneak: false });

export function baseSim(kind, ch, bi, o = {}) {
  const b = ch.beats[bi], d = DIFFICULTY[o.diff] ?? DIFFICULTY.normal;
  const ease = FEEL.adapt ? Math.min(T.adaptMax, (o.deaths ?? 0) * T.adaptPerDeath) : 0;
  return {
    kind, ch, bi, b, t: 0, state: 'play', endT: 0, score: 0, progress: 0, events: [], cause: '', objective: '',
    diff: d, dmgMul: d.dmg * (1 - ease), boon: o.boon ? T.boonMul : 1, streak: 0, streakT: 0, stats: { kills: 0, motes: 0, perfect: 0, hits: 0 },
    barkI: 0, stop: 0, slow: 0,
    emit(type, e = {}) { e.type = type; this.events.push(e); },
    add(n, e) {
      n = Math.round(n * (1 + Math.min(this.streak, 5) * 0.2) * (this.boon > 1 ? 1.25 : 1)); this.score += n;
      this.emit('score', { n, x: e?.x, y: e?.y ?? 0, z: e?.z }); return n;
    },
    chain() { this.streak++; this.streakT = T.streakS; },
    barks() {
      const bs = this.b.barks; if (!bs) return;
      while (this.barkI < bs.length && this.progress >= (this.barkI + 0.4) / (bs.length + 0.3)) this.emit('bark', { line: bs[this.barkI++] });
    },
    win() { if (this.state !== 'play') return; this.state = 'won'; this.progress = 1; this.barks(); this.add(T.scoreBeat); this.emit('win'); },
    lose(cause) { if (this.state !== 'play') return; this.state = 'lost'; this.cause = cause; this.emit('lose', { cause }); },
  };
}

// Shared damage rules for the player in every mode.
export function hurt(S, dmg, cause, from) {
  const p = S.p;
  if (S.state !== 'play' || (FEEL.mercy && p.inv > 0)) return false;
  dmg *= S.dmgMul;
  if (FEEL.lastStand) {
    if (p.hp < p.max * T.lastStandFrac) dmg *= T.lastStandMul;
    if (dmg >= p.hp && p.hp > p.max * 0.3) dmg = p.hp - 1;
  }
  p.hp = Math.max(0, p.hp - dmg); p.inv = T.mercyS; p.sinceHurt = 0;
  p.rally = Math.min(p.max - p.hp, (p.rally ?? 0) + dmg * T.rallyFrac); p.rallyT = T.rallyS;
  S.streak = 0; S.stats.hits++;
  S.emit('hurt', { dmg, x: p.x, y: p.y, z: p.z, fx: from?.x, fz: from?.z });
  if (p.hp <= 0) S.lose(cause);
  return true;
}

const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function createGround(ch, bi, o = {}) {
  const S = baseSim('ground', ch, bi, o), b = S.b, L = S.L = layoutFor(ch, bi), R = S.R = rng(L.seed);
  S.mode = b.mode; S.pov = povOf(ch, b); S.human = L.human;
  S.weaponId = b.p.weapon ?? (S.human ? 'pistol' : 'bite'); S.weapon = WEAPONS[S.weaponId];
  S.foeScale = S.human ? 0.75 : 1;
  S.p = { x: L.start.x, y: 0, z: L.start.z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, hp: T.playerHp, max: T.playerHp, inv: 1, ground: true, airT: 0, jumpBuf: 0, actBuf: 0, altBuf: 0,
    cd: 0, altCd: 0, dashCd: 0, dashT: 0, dashAge: 9, dx: 0, dz: 0, combo: 0, comboT: 0, lunge: 0, sinceHurt: 9, rally: 0, rallyT: 0, leap: null, sneak: false, burst: 0, burstT: 0, rad: 0.45, slowT: 0 };
  S.ents = []; S.shots = []; S.zones = []; S.motes = []; S.marks = []; S.barriers = []; S.nid = 1;
  S.queue = []; S.spawnT = 1; S.total = 0; S.missLeft = FEEL.firstMiss ? T.firstShotsMiss : 0; S.idle = 0; S.near = null;
  S.step = (dt, I) => step(S, dt, I);
  S.assist = (x, z) => assist(S, x, z);
  S.keep = () => keepGround(S); S.take = k => takeGround(S, k);
  SETUP[b.mode](S);
  return S;
}

function ent(S, kind, id, x, z, extra = {}) {
  const e = { id: S.nid++, kind, ref: id, x, y: 0, z, vx: 0, vz: 0, yaw: 0, hp: 1, max: 1, rad: 0.5, scale: 1, st: 'idle', stT: 0, cd: 1 + S.R(), flash: 0, kx: 0, kz: 0, snare: 0, confuse: 0, lunge: 0, ...extra };
  S.ents.push(e); return e;
}
function foe(S, id, x, z, extra) {
  const F = FOES[id], k = F.h ? 1 : S.foeScale, hp = F.hp * S.diff.hp * (F.boss ? T.bossHpMul : T.foeHpMul);
  return ent(S, 'foe', id, x, z, { F, hp, max: hp, rad: F.rad * k, scale: F.scale * k, side: S.R() < 0.5 ? 1 : -1, ...extra });
}
function ally(S, id, i, extra = {}) {
  const C = CAST[id], k = S.human && C.c ? 0.75 : !S.human && C.h ? 1.8 : 1;
  const p = clear(S.L, { x: S.p.x + (i % 2 ? 1.8 : -1.8), z: S.p.z + 1 + i * 0.5 }, 0.6);
  return ent(S, 'ally', id, p.x, p.z, { scale: (C.scale ?? 1) * k, slot: i, yaw: Math.PI, ...extra });
}
function motes(S, n = T.motesPerScene) { for (let i = 0; i < n; i++) S.motes.push({ ...clear(S.L, spot(S.L, S.R, 0.8), 1), got: false }); }
const mark = (S, x, z, extra) => { const m = { ...clear(S.L, { x, z }, 1.6), done: false, i: S.marks.length, ...extra }; S.marks.push(m); return m; };

const SETUP = {
  explore(S) {
    const { L, b } = S, tasks = b.tasks ?? [], cast = list(b.p.cast);
    tasks.forEach((t, i) => {
      let x, z; const f = (i + 0.5) / tasks.length;
      if (L.shape === 'disc') { const a = Math.PI / 2 + 0.9 + f * (Math.PI * 2 - 1.8), r = L.r * (i % 2 ? 0.45 : 0.72); x = Math.cos(a) * r; z = Math.sin(a) * r; }
      else { x = (i % 2 ? 1 : -1) * L.w * 0.6; z = L.cz + L.d * (0.3 - f * 1.15); }
      // A task named after a companion is that companion.
      const who = cast.find(c => !S.ents.some(e => e.ref === c) && t.t.toLowerCase().includes(CAST[c].name.split(' ').pop().replace(/"/g, '').toLowerCase()));
      const m = mark(S, x, z, { label: t.t, task: i });
      if (who) { m.npc = ally(S, who, i, { kind: 'npc', x: m.x, z: m.z, mark: m }); m.r = 1 + m.npc.scale; }
    });
    cast.filter(c => !S.ents.some(e => e.ref === c)).forEach((c, i) => {
      // the remaining companions stand beside later tasks
      const free = S.marks.filter(m => !m.npc); const m = free.length ? free[(i * 2 + 1) % free.length] : null;
      const pos = m ? clear(L, { x: m.x + 1.6 + i * 0.3, z: m.z - 1 }, 0.8) : spot(L, S.R);
      const e = ally(S, c, i, { kind: 'npc', x: pos.x, z: pos.z });
      if (m && !m.npc) { m.npc = e; e.mark = m; m.r = 1 + e.scale; }
    });
    motes(S);
    S.objective = `Investigate ${tasks.length} places`;
  },
  run(S) {
    const { L, b, R } = S;
    const n = Math.max(1, Math.round(L.len / T.gateGapU));
    for (let i = 1; i <= n; i++) mark(S, 0, -L.len * i / n, { gate: true, last: i === n });
    S.check = { x: 0, z: 0 };
    for (let z = -16; z > -L.len + 6; z -= T.barrierGapU * (0.8 + R() * 0.4)) {
      if (S.marks.some(m => Math.abs(m.z - z) < 4)) continue;
      const half = L.w > 3 && R() < 0.5, side = R() < 0.5 ? -1 : 1;
      S.barriers.push({ z, x0: half && side > 0 ? 0 : -L.w - 1, x1: half && side < 0 ? 0 : L.w + 1, h: T.barrierH });
      S.L.obstacles = S.L.obstacles.filter(o => Math.abs(o.z - z) > 4);
    }
    // breadcrumb trail
    const ph = R() * 6;
    for (let z = -6; z > -L.len; z -= 8) S.motes.push({ x: Math.sin(z * 0.08 + ph) * L.w * 0.6, z, got: false });
    if (b.p.guide) S.guide = ally(S, b.p.guide, 0, { kind: 'guide', x: 0.6, z: -4 });
    list(b.p.allies).forEach((a, i) => ally(S, a, i));
    S.chasers = foeList(b.p.foes).slice(0, 5);
    S.chasers.forEach((f, i) => foe(S, f, (i - 2) * Math.min(1.5, L.w / 3), 8 + i * 1.5, { kind: 'chaser', yaw: Math.PI }));
    S.hazT = 3;
    S.objective = S.guide ? `Follow ${CAST[b.p.guide].name}` : S.chasers.length ? 'Escape your pursuers' : b.p.hazard ? 'Get clear' : 'Reach the end of the path';
  },
  hunt(S) {
    const { L, b, R } = S;
    if (b.p.goal === 'reach') {
      S.stealth = true; S.notice = 0; S.bluff = 0; S.check = { ...L.start }; S.mi = 0;
      const tasks = b.tasks ?? [];
      tasks.forEach((t, i) => { const f = (i + 1) / tasks.length; mark(S, Math.sin(i * 2.3 + 1) * L.r * 0.5 * (1 - f * 0.6), L.start.z - f * L.r * 1.5, { label: t.t, task: i }); });
      let prev = L.start;
      const n = b.p.n ?? 5;
      for (let i = 0; i < n; i++) {
        const seg = i % tasks.length, a = seg ? S.marks[seg - 1] : prev, c = S.marks[seg], f = 0.35 + R() * 0.4;
        const cx = a.x + (c.x - a.x) * f, cz = a.z + (c.z - a.z) * f, w = 5 + R() * 4;
        const A = clear(L, { x: cx - w, z: cz + (R() - 0.5) * 4 }), B = clear(L, { x: cx + w, z: cz + (R() - 0.5) * 4 });
        const e = foe(S, b.p.prey, A.x, A.z, { kind: 'patrol', A, B, to: B });
        const u = R(); e.x = A.x + (B.x - A.x) * u; e.z = A.z + (B.z - A.z) * u;
      }
      S.objective = `Slip past unseen: ${tasks[0]?.t ?? ''}`;
    } else {
      S.lure = { phase: 'approach', hits: 0, clock: 0, last: -1, agitate: 0 };
      S.prey = foe(S, b.p.prey, 0, -3, { kind: 'prey', yaw: 0, home: { x: 0, z: -3 } });
      L.obstacles = L.obstacles.filter(o => Math.hypot(o.x, o.z + 3) > 11);
      mark(S, -5, 5, { label: 'Pluck the web', lure: true });
      if (b.p.ally) S.helper = ally(S, b.p.ally, 0, { kind: 'helper', x: 7, z: -2 });
      S.objective = 'Creep to the edge of the web';
    }
    motes(S, 5);
  },
  fight(S) {
    const { b, R } = S;
    S.goal = b.p.goal ?? 'kill';
    let q = foeList(b.p.foes); const base = q.slice();
    while (q.length < T.minFoes && !FOES[q[0]].boss) q.push(base[q.length % base.length]);
    // interleave types so each wave mixes questions
    const groups = {}; for (const f of q) (groups[f] ??= []).push(f);
    const g = Object.values(groups); while (g.some(x => x.length)) for (const x of g) if (x.length) S.queue.push(x.shift());
    S.total = q.length; S.timeLeft = b.p.time_s ?? 0; S.roster = q;
    list(b.p.allies).forEach((a, i) => ally(S, a, i));
    S.objective = S.goal === 'survive' ? 'Hold out' : S.goal === 'subdue' ? 'Subdue them' : S.goal === 'boss' ? `Defeat the ${FOES[q[0]].name}` : 'Defeat every foe';
    void R;
  },
};

function step(S, dt, I) {
  if (S.state !== 'play') { S.endT += dt; drift(S, dt); return; }
  if (S.stop > 0) { S.stop -= dt; buffer(S.p, I); return; }
  S.t += dt;
  if ((S.streakT -= dt) <= 0) S.streak = 0;
  buffer(S.p, I);
  movePlayer(S, dt, I);
  MODE[S.mode](S, dt, I);
  for (const e of S.ents) updateEnt(S, e, dt);
  S.ents = S.ents.filter(e => !e.gone);
  separate(S);
  updateShots(S, dt);
  updateZones(S, dt);
  updateMotes(S, dt);
  S.barks();
}

function drift(S, dt) {
  const p = S.p; p.vx = damp(p.vx, 0, 8, dt); p.vz = damp(p.vz, 0, 8, dt); p.x += p.vx * dt; p.z += p.vz * dt;
  p.vy -= 30 * dt; p.y = Math.max(0, p.y + p.vy * dt); p.lunge = 0;
  for (const e of S.ents) { e.flash = Math.max(0, e.flash - dt); e.y = Math.max(0, e.y - 8 * dt); e.lunge = 0; if (e.st === 'dead') e.stT += dt; else if (e.kind === 'foe') e.st = 'idle'; }
  S.shots.length = 0; S.zones.length = 0;
}

function buffer(p, I) {
  const w = FEEL.buffer ? T.bufferMs / 1000 : 0.02;
  if (I.actP) p.actBuf = w; if (I.altP) p.altBuf = w;
  if (I.jumpP) p.jumpBuf = FEEL.buffer ? T.jumpBufferMs / 1000 : 0.02;
  if (I.dashP) p.dashBuf = w;
}

const G = 2 * T.jumpHeightU / (T.jumpTimeS ** 2), V0 = 2 * T.jumpHeightU / T.jumpTimeS;

function movePlayer(S, dt, I) {
  const p = S.p, L = S.L;
  for (const k of ['inv', 'cd', 'altCd', 'dashCd', 'comboT', 'lunge', 'jumpBuf', 'actBuf', 'altBuf', 'slowT']) p[k] = Math.max(0, p[k] - dt);
  p.dashBuf = Math.max(0, (p.dashBuf ?? 0) - dt);
  p.dashAge += dt; p.sinceHurt += dt;
  if ((p.rallyT -= dt) <= 0) p.rally = 0;
  if (p.sinceHurt > T.regenDelayS && S.mode !== 'fight') p.hp = Math.min(p.max, p.hp + T.regenPerS * dt);
  if (S.mode === 'fight' && p.sinceHurt > T.regenDelayS && p.hp < p.max * 0.4) p.hp += T.regenPerS * dt;

  if (p.leap) {
    const l = p.leap; l.t = Math.min(1, l.t + dt / l.dur);
    p.x = l.x0 + (l.x1 - l.x0) * l.t; p.z = l.z0 + (l.z1 - l.z0) * l.t; p.y = Math.sin(l.t * Math.PI) * l.h;
    if (l.t >= 1) { p.leap = null; p.y = 0; p.ground = true; p.vx = p.vz = 0; l.done?.(); }
    return;
  }
  let mx = I.mx, mz = I.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  if (S.lock) mx = mz = 0;
  p.sneak = !!I.sneak && !!S.stealth;
  let sp = S.human ? T.humanRunSpeed : T.runSpeed;
  if (S.b.p.armor) sp = T.armorSpeed * 1.2; if (p.sneak) sp = T.sneakSpeed; if (p.slowT > 0) sp *= 0.55;
  if (p.dashBuf > 0 && p.dashCd <= 0 && !S.lock) {
    p.dashBuf = 0; p.dashT = T.dashS; p.dashCd = T.dashCdS; p.dashAge = 0; p.inv = Math.max(p.inv, T.dashIframesS);
    const d = m > 0.1 ? Math.atan2(mx, mz) : p.yaw; p.dx = Math.sin(d); p.dz = Math.cos(d); p.yaw = d;
    S.emit('dash', { x: p.x, z: p.z });
  } else if (I.dashP && p.dashCd > T.bufferMs / 1000) S.emit('refuse');
  if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dx * sp * T.dashSpeedMul; p.vz = p.dz * sp * T.dashSpeedMul; }
  else {
    const k = (m > 0.05 ? T.accelPerS : T.decelPerS) * (p.ground ? 1 : T.airControl);
    p.vx = damp(p.vx, mx * sp, k, dt); p.vz = damp(p.vz, mz * sp, k, dt);
    if (m > 0.1 && p.lunge <= 0) p.yaw = turn(p.yaw, Math.atan2(mx, mz), T.turnPerS, dt);
  }
  // jump
  p.airT = p.ground ? 0 : p.airT + dt;
  if (p.jumpBuf > 0 && !S.lock && (p.ground || (FEEL.coyote && !p.jumped && p.airT < T.coyoteMs / 1000))) {
    p.jumpBuf = 0; p.vy = V0; p.ground = false; p.jumped = true; S.emit('jump', { x: p.x, z: p.z });
  }
  if (!p.ground) {
    p.vy -= G * (p.vy < 0 ? T.fallGravityMul : I.jump ? 1 : 1.8) * dt; p.y += p.vy * dt;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.ground = true; p.jumped = false; S.emit('land', { x: p.x, z: p.z }); }
  }
  const oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  for (const w of S.barriers) {
    if (p.x < w.x0 || p.x > w.x1 || p.y > w.h || p.dashT > 0) continue;
    if (Math.abs(p.z - w.z) < 0.5) { p.z = w.z + (oz >= w.z ? 0.5 : -0.5); p.vz = 0; if (!w.bumped) { w.bumped = true; S.emit('bump'); } }
  }
  confine(L, p, p.rad);
}

function nearest(S, from, maxD, kind = 'foe', dir = null, cone = Math.PI) {
  let best = null, bs = 1e9;
  for (const e of S.ents) {
    if (e.kind !== kind || e.st === 'dead') continue;
    const d = dist(from, e) - e.rad; if (d > maxD) continue;
    let s = d;
    if (dir !== null) { const a = Math.abs(wrap(ang(from, e) - dir)); if (a > cone && d > 0.8) continue; s += a * 4; }
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}

function hit(S, e, dmg, from, { heavy = false, mine = true, kind = 'hit' } = {}) {
  if (e.st === 'dead') return;
  dmg *= (1 - (heavy ? 0 : e.F?.armor ?? 0)) * (mine ? S.boon : 1);
  if (!mine && e.F?.boss) dmg *= 0.4;
  e.hp -= dmg; e.flash = T.flashMs / 1000;
  const a = ang(from, e), k = T.knockU * (heavy ? 1.8 : 1) / (e.F?.boss ? 4 : 1 + e.rad);
  e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k;
  if (mine) {
    const p = S.p;
    if (FEEL.rally && p.rally > 0) { const r = Math.min(p.rally, dmg * 0.3); p.hp = Math.min(p.max, p.hp + r); p.rally -= r; }
    if (FEEL.hitStop && !S.weapon.gun) S.stop = (heavy ? T.heavyStopMs : T.hitStopMs) / 1000;
  }
  S.emit('hit', { e, x: e.x, z: e.z, a, heavy, mine, kind, dmg });
  if (heavy && e.st === 'wind' && !e.F?.boss) { e.st = 'chase'; e.stT = 0; e.cd = 1; }
  if (e.hp <= 0) {
    e.hp = 0; e.st = 'dead'; e.stT = 0; S.stats.kills++;
    if (mine) { S.chain(); S.add(T.scoreKill * (e.F?.boss ? 8 : S.goal === 'survive' ? 0.4 : 1), e); if (FEEL.hitStop) S.stop = Math.max(S.stop, T.killStopMs / 1000); }
    else S.add(T.scoreKill / 3, e);
    S.emit('kill', { e, x: e.x, z: e.z, a, subdue: S.goal === 'subdue', mine });
    if (FEEL.slowMo && S.goal !== 'survive' && !S.queue.length && !S.ents.some(o => o.kind === 'foe' && o.st !== 'dead')) S.slow = T.slowMoS;
  }
}

function shoot(S, from, a, o) {
  const s = { x: from.x + Math.sin(a) * 0.5, y: o.y ?? 0.6, z: from.z + Math.cos(a) * 0.5, vx: Math.sin(a) * o.speed, vz: Math.cos(a) * o.speed, life: o.life ?? 1.2, ...o };
  S.shots.push(s); return s;
}

function aimAt(S, I, range) {
  const p = S.p, m = Math.hypot(I.mx, I.mz), dir = I.aim ?? (m > 0.2 ? Math.atan2(I.mx, I.mz) : p.yaw);
  if (!FEEL.assist) return { a: dir, e: null };
  const e = nearest(S, p, range, 'foe', dir, (I.aim !== undefined ? T.aimAssistDeg : 70) * DEG) ?? (I.aim === undefined ? nearest(S, p, range) : null);
  return { a: e ? ang(p, e) : dir, e };
}

function combat(S, dt, I) {
  const p = S.p, W = S.weapon;
  if (p.leap) { if (p.actBuf > 0 && FEEL.buffer) p.actBuf = T.bufferMs / 1000; return; } // a bite asked for mid-pounce lands with it
  if (p.burst > 0 && (p.burstT -= dt) <= 0) {
    p.burst--; p.burstT = 0.07; const { a } = aimAt(S, I, 30); p.yaw = a; gun(S, a + (S.R() - 0.5) * 0.08, W.dmg * 1.2);
  }
  if ((p.actBuf > 0 || (I.act && W.gun)) && p.cd <= 0) {
    p.actBuf = 0;
    if (W.gun) { const { a } = aimAt(S, I, 30); p.yaw = a; p.cd = W.cd; p.lunge = 0.25; gun(S, a, W.dmg); }
    else bite(S, I);
  }
  if (p.altBuf > 0) {
    if (p.altCd > 0) { if (I.altP && p.altCd > 0.2) { S.emit('refuse'); p.altBuf = 0; } return; }
    p.altBuf = 0;
    if (W.kind === 'burst') { p.burst = T.burstCount; p.burstT = 0; p.altCd = T.burstCdS; p.lunge = 0.4; }
    else if (W.kind === 'pounce') {
      const { a, e } = aimAt(S, I, T.pounceRangeU); const d = e ? Math.max(0, dist(p, e) - e.rad - 0.4) : 5;
      p.yaw = a; p.altCd = T.pounceCdS; p.inv = Math.max(p.inv, T.pounceS);
      const to = confine(S.L, { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }, 0.5);
      leap(S, to, T.pounceS, 1.6, () => {
        S.emit('slam', { x: p.x, z: p.z, r: T.pounceRadiusU });
        for (const o of S.ents) if (o.kind === 'foe' && dist(o, p) - o.rad < T.pounceRadiusU) hit(S, o, T.pounceDmg, p, { heavy: true });
      });
    } else {
      const { a, e } = aimAt(S, I, 18); p.yaw = a; p.altCd = W.cd; p.lunge = 0.25;
      if (W.kind === 'bomb') {
        const tx = e ? e.x : p.x + Math.sin(a) * 8, tz = e ? e.z : p.z + Math.cos(a) * 8;
        S.zones.push({ kind: 'bomb', mine: true, x: tx, z: tz, sx: p.x, sz: p.z, r: W.radius, t: 0, dur: 0.45, W });
        S.emit('throw', { x: p.x, z: p.z });
      } else { shoot(S, p, a, { mine: true, dmg: W.dmg, speed: W.speed, kind: S.weaponId, snare: W.snare, heavy: true }); S.emit('shoot', { kind: S.weaponId, x: p.x, z: p.z }); }
    }
  }
}
function gun(S, a, dmg) { shoot(S, S.p, a, { mine: true, dmg, speed: S.weapon.speed, kind: 'bullet', y: 1.35, life: 0.6 }); S.emit('shoot', { kind: S.weaponId, x: S.p.x, z: S.p.z, a }); }
function leap(S, to, dur, h, done) { const p = S.p; p.leap = { x0: p.x, z0: p.z, x1: to.x, z1: to.z, t: 0, dur, h, done }; p.ground = false; p.dashT = 0; S.emit('leap', { x: p.x, z: p.z }); }

function bite(S, I) {
  const p = S.p, m = Math.hypot(I.mx, I.mz), dir = m > 0.2 ? Math.atan2(I.mx, I.mz) : p.yaw;
  const e = FEEL.magnet ? nearest(S, p, T.magnetU, 'foe', dir, 1.3) ?? nearest(S, p, T.magnetU * 0.7) : null;
  p.yaw = e ? ang(p, e) : dir;
  p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0; p.comboT = T.comboWindowS;
  const heavy = p.combo === 2; p.cd = T.biteCdS * (heavy ? 1.4 : 1); p.lunge = 0.18;
  const slide = e ? clamp(dist(p, e) - e.rad - 0.7, 0, T.magnetU) : T.biteLungeU * 0.6;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  p.x += fx * slide * 0.7; p.z += fz * slide * 0.7; p.vx = fx * slide * 5; p.vz = fz * slide * 5; confine(S.L, p, p.rad);
  S.emit('swing', { x: p.x, z: p.z, a: p.yaw, heavy });
  for (const o of S.ents) {
    if (o.kind !== 'foe' || o.st === 'dead') continue;
    if (dist(p, o) - o.rad > T.biteRangeU) continue;
    if (Math.abs(wrap(ang(p, o) - p.yaw)) > T.biteArcDeg * DEG / 2 && dist(p, o) > o.rad + 0.6) continue;
    hit(S, o, T.biteDmg * (heavy ? T.comboMul : 1), p, { heavy });
  }
}

function assist(S, x, z) {
  if (S.state !== 'play') return;
  const e = nearest(S, { x, z }, 12);
  if (e) hit(S, e, T.assistDmg, { x, z }, { mine: false, kind: 'assist' });
}

function go(e, tx, tz, sp, dt, stopAt = 0) {
  const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
  if (d > stopAt + 0.05) { const v = Math.min(sp, (d - stopAt) * 4 + 0.5); e.vx = damp(e.vx, dx / d * v, 8, dt); e.vz = damp(e.vz, dz / d * v, 8, dt); e.yaw = turn(e.yaw, Math.atan2(dx, dz), 10, dt); }
  else { e.vx = damp(e.vx, 0, 10, dt); e.vz = damp(e.vz, 0, 10, dt); }
  return d;
}
const halt = (e, dt) => { e.vx = damp(e.vx, 0, 10, dt); e.vz = damp(e.vz, 0, 10, dt); };

function updateEnt(S, e, dt) {
  e.stT += dt; e.cd -= dt; e.flash = Math.max(0, e.flash - dt); e.lunge = Math.max(0, e.lunge - dt);
  e.snare = Math.max(0, e.snare - dt); e.confuse = Math.max(0, e.confuse - dt);
  if (e.st === 'dead') { halt(e, dt); e.y = Math.max(0, e.y - 6 * dt); if (e.stT > 6 && !e.F?.boss) e.gone = true; }
  else AI[e.kind](S, e, dt);
  e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt; e.kx = damp(e.kx, 0, 8, dt); e.kz = damp(e.kz, 0, 8, dt);
  if (e.kind === 'chaser') e.x = clamp(e.x, -S.L.w, S.L.w); else confine(S.L, e, Math.min(e.rad, 0.8));
}

function separate(S) {
  const E = S.ents;
  for (let i = 0; i < E.length; i++) {
    const a = E[i]; if (a.st === 'dead') continue;
    for (let j = i + 1; j < E.length; j++) {
      const b = E[j]; if (b.st === 'dead') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.rad + b.rad;
      if (d < m && d > 1e-4) { const k = (m - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    if (a.kind === 'foe' || a.kind === 'npc' || a.kind === 'prey') {
      const p = S.p, dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), m = a.rad + p.rad;
      if (d < m && d > 1e-4 && !p.leap) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); }
    }
  }
}

const tokens = S => { if (!FEEL.tokens) return 99; return Math.max(1, (S.p.hp < S.p.max * 0.35 ? T.tokensHurt : T.attackTokens) + S.diff.tokens); };

const AI = {
  npc(S, e, dt) { halt(e, dt); if (dist(e, S.p) < 8) e.yaw = turn(e.yaw, ang(e, S.p), 4, dt); },
  guide(S, e, dt) {
    const lead = S.p.z - e.z;
    if (lead < 7 && e.z > -S.L.len - 2) go(e, Math.sin(e.z * 0.1) * 0.8, e.z - 5, T.humanRunSpeed * 1.05, dt);
    else { halt(e, dt); e.yaw = turn(e.yaw, ang(e, S.p), 5, dt); }
  },
  chaser(S, e, dt) {
    const gap = e.z - S.p.z, base = (S.human ? T.humanRunSpeed : T.runSpeed) * T.chaseSpeedMul;
    const sp = gap > 12 ? base * 1.5 : gap > 6 ? base * 1.1 : base;
    go(e, S.p.x + Math.sin(e.id) * 1.2, S.p.z, S.t < 1.5 ? 0 : sp, dt);
    if (dist(e, S.p) < e.rad + 0.7 && e.cd <= 0) { e.cd = 1.5; e.lunge = 0.2; if (hurt(S, e.F.dmg, `Caught by a ${e.F.name.toLowerCase()}`, e)) e.kz = 14; }
  },
  ally(S, e, dt) {
    const p = S.p, t = S.mode === 'fight' ? nearest(S, e, 14) : null;
    const ranged = isHuman(e.ref) || e.converted;
    if (t && !(t.F.boss && t.hp < t.max * 0.2)) {
      const reach = isHuman(e.ref) ? 8 : t.rad + 0.9;
      const d = go(e, t.x, t.z, T.allySpeed, dt, reach);
      if (d < reach + 0.8) {
        e.yaw = turn(e.yaw, ang(e, t), 10, dt);
        if (e.cd <= 0) {
          e.cd = T.allyCdS * (0.8 + S.R() * 0.5); e.lunge = 0.2;
          if (isHuman(e.ref)) { shoot(S, e, ang(e, t), { mine: true, ally: true, dmg: T.allyDmg, speed: 50, kind: 'bullet', y: 1.35, life: 0.5 }); S.emit('shoot', { kind: 'ally', x: e.x, z: e.z, a: e.yaw }); }
          else hit(S, t, T.allyDmg * (ranged ? 1.5 : 1), e, { mine: false });
        }
      }
    } else {
      const a = p.yaw + Math.PI + (e.slot % 2 ? 0.9 : -0.9) * (1 + (e.slot >> 1) * 0.5), r = 2.2 + (e.slot >> 1);
      go(e, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, T.allySpeed * 1.3, dt, 0.6);
    }
  },
  helper(S, e, dt) {
    if (S.lure.phase === 'strike' || S.lure.phase === 'lure') { go(e, 6, 2, 2.5, dt, 0.3); if (S.lure.phase === 'strike') e.dance = true; }
    else { halt(e, dt); e.yaw = turn(e.yaw, ang(e, S.prey), 5, dt); }
  },
  prey(S, e, dt) {
    const L = S.lure;
    if (L.phase === 'strike' || L.phase === 'done') { const d = go(e, 3.5, 0.5, 2.2, dt, 0.2); if (d < 0.5) e.yaw = turn(e.yaw, ang(e, S.helper ?? { x: 6, z: 2 }), 5, dt); }
    else { go(e, e.home.x, e.home.z, 2, dt, 0.2); e.yaw = turn(e.yaw, ang(e, S.p) + Math.sin(S.t * 0.7) * 0.5, 3, dt); }
  },
  patrol(S, e, dt) {
    if (e.st === 'alert') { halt(e, dt); e.yaw = turn(e.yaw, ang(e, S.p), 8, dt); if (S.notice < 0.2) e.st = 'idle'; return; }
    if (go(e, e.to.x, e.to.z, Math.min(3, e.F.speed * 0.7), dt, 0.3) < 0.6) e.to = e.to === e.A ? e.B : e.A;
  },
  foe(S, e, dt) {
    const F = e.F, p = S.p;
    if (e.snare > 0 && !e.jump) { halt(e, dt); if (e.st === 'wind') e.st = 'chase'; return; }
    if (e.confuse > 0 && !e.jump) {
      const o = S.ents.find(o => o !== e && o.kind === 'foe' && o.st !== 'dead');
      e.st = 'chase';
      if (o) { if (go(e, o.x, o.z, F.speed, dt, o.rad + e.rad) < o.rad + e.rad + 0.6 && e.cd <= 0) { e.cd = 0.8; e.lunge = 0.2; hit(S, o, F.dmg, e, { mine: false }); } } else halt(e, dt);
      return;
    }
    const d = dist(e, p), rage = F.boss && e.hp < e.max / 2 ? 1.25 : 1;
    switch (e.st) {
      case 'idle': e.st = 'chase'; break;
      case 'chase': {
        const busy = S.ents.reduce((n, o) => n + (o.kind === 'foe' && (o.st === 'wind' || o.st === 'strike') ? 1 : 0), 0);
        const can = e.cd <= 0 && (busy < tokens(S) || F.boss);
        let atk = F.atk, range = F.range + (F.keep ? 0 : e.rad * 0.5);
        if (atk === 'pounce') { if (d < range + 0.3) atk = 'melee'; else range = 9; }
        if (can && d < range) {
          e.st = 'wind'; e.stT = 0; e.atk = atk; e.wind = F.wind * S.diff.wind / rage * (0.9 + S.R() * 0.2); e.tx = p.x; e.tz = p.z;
          S.emit('wind', { e, atk, x: e.x, z: e.z });
          if (atk === 'lob') { S.zones.push({ kind: 'lob', x: p.x + p.vx * 0.4, z: p.z + p.vz * 0.4, sx: e.x, sz: e.z, r: T.lobRadiusU, t: 0, dur: T.lobS * S.diff.wind, dmg: F.dmg, cause: `Caught by an ${F.name.toLowerCase()}'s shell` }); e.st = 'recover'; e.cd = T.enemyCdS * 1.6; }
          break;
        }
        const sp = F.speed * rage;
        if (F.keep) {
          if (d > F.keep + 2) go(e, p.x, p.z, sp, dt, F.keep);
          else { const a = ang(p, e) + e.side * 0.5, r = F.keep; go(e, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, sp * 0.6, dt); e.yaw = turn(e.yaw, ang(e, p), 10, dt); if (S.R() < dt * 0.4) e.side *= -1; }
        } else if (can || d > 6) go(e, p.x, p.z, sp, dt, e.rad + 0.6);
        else { const a = ang(p, e) + e.side * 0.6, r = 3.5 + e.rad; go(e, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, sp * 0.6, dt); e.yaw = turn(e.yaw, ang(e, p), 10, dt); }
        break;
      }
      case 'wind': {
        halt(e, dt);
        if (e.stT < e.wind * 0.7) { e.yaw = turn(e.yaw, ang(e, p), 10, dt); e.tx = p.x; e.tz = p.z; }
        if (e.stT >= e.wind) strike(S, e);
        break;
      }
      case 'strike': {
        if (e.jump) {
          const j = e.jump; j.t = Math.min(1, j.t + dt / 0.4);
          e.x = j.x0 + (j.x1 - j.x0) * j.t; e.z = j.z0 + (j.z1 - j.z0) * j.t; e.y = Math.sin(j.t * Math.PI) * 2; e.vx = e.vz = 0;
          if (j.t >= 1) { e.jump = null; e.y = 0; S.emit('slam', { x: e.x, z: e.z, r: 2, foe: true }); if (dist(e, p) < 2 * T.hurtboxMul + 0.6) strikeHit(S, e); else dodged(S, e); e.st = 'recover'; e.stT = 0; }
        } else if (e.stT > 0.15) {
          if (e.atk === 'melee') { if (dist(e, p) < F.range + e.rad * 0.5 + 0.5 * T.hurtboxMul && Math.abs(wrap(ang(e, p) - e.yaw)) < 1.3) strikeHit(S, e); else dodged(S, e); }
          e.st = 'recover'; e.stT = 0;
        }
        break;
      }
      case 'recover': halt(e, dt); if (e.stT > (F.boss ? 0.7 : 0.5)) { e.st = 'chase'; e.stT = 0; } break;
    }
  },
};

function dodged(S, e) {
  const p = S.p;
  if (p.dashAge < T.perfectDodgeS + 0.35 && dist(e, p) < 5) {
    S.chain(); S.stats.perfect++; S.add(T.scorePerfect, p); p.altCd = 0; p.hp = Math.min(p.max, p.hp + 5);
    if (FEEL.slowMo) S.slow = Math.max(S.slow, 0.25);
    S.emit('perfect', { x: p.x, z: p.z });
  }
}
function strikeHit(S, e) { if (!hurt(S, e.F.dmg * T.foeDmgMul, `Struck down by ${e.F.boss ? 'the ' : 'a '}${e.F.name.toLowerCase()}`, e) && S.p.dashAge < 0.5) dodged(S, e); }

function strike(S, e) {
  const F = e.F, p = S.p; e.st = 'strike'; e.stT = 0; e.lunge = 0.25; e.cd = T.enemyCdS * (0.7 + S.R() * 0.6) * (F.boss ? 0.6 : 1);
  let a = e.yaw;
  if ((e.atk === 'spit' || e.atk === 'shot') && S.missLeft > 0) { S.missLeft--; a += 0.22; }
  S.emit('strike', { e, atk: e.atk, x: e.x, z: e.z, a });
  const cause = { spit: `Hit by a ${F.name.toLowerCase()}'s spray`, shot: `Shot by ${F.name.toLowerCase()} fire`, flame: `Burned by a ${F.name.toLowerCase()}` }[e.atk];
  switch (e.atk) {
    case 'melee': e.vx = Math.sin(a) * 7; e.vz = Math.cos(a) * 7; break;
    case 'pounce': e.jump = { x0: e.x, z0: e.z, x1: e.tx, z1: e.tz, t: 0 }; break;
    case 'spit': shoot(S, e, a, { dmg: F.dmg * T.foeDmgMul, speed: T.enemyShotSpeed, kind: 'spit', slow: 1.2, cause, life: 1.5, y: 0.5 }); break;
    case 'shot': for (let i = 0; i < (F.hp > 100 ? 3 : 1); i++) shoot(S, e, a + (F.hp > 100 ? (i - 1) * 0.16 : 0), { dmg: F.dmg * T.foeDmgMul, speed: T.enemyShotSpeed * 1.3, kind: 'tracer', cause, life: 1.4, y: 0.8 }); break;
    case 'flame': S.zones.push({ kind: 'flame', x: e.x + Math.sin(a) * 2.2, z: e.z + Math.cos(a) * 2.2, sx: e.x, sz: e.z, r: 1.8, t: 0, dur: 0.05, dmg: F.dmg, cause, linger: 1.5 }); break;
  }
  void p;
}

function updateShots(S, dt) {
  const p = S.p;
  for (const s of S.shots) {
    const n = Math.ceil(Math.hypot(s.vx, s.vz) * dt / 0.4);
    for (let i = 0; i < n && !s.dead; i++) {
      s.x += s.vx * dt / n; s.z += s.vz * dt / n;
      if (s.mine) {
        for (const e of S.ents) if (e.kind === 'foe' && e.st !== 'dead' && dist(s, e) < e.rad + 0.35) {
          if (s.snare) e.snare = e.F.boss ? s.snare * 0.4 : s.snare;
          hit(S, e, s.dmg, { x: s.x - s.vx, z: s.z - s.vz }, { heavy: !!s.heavy, mine: !s.ally, kind: s.kind }); s.dead = true; break;
        }
      } else if (dist(s, p) < 0.55 * T.hurtboxMul + 0.1 && p.y < 1) {
        if (hurt(S, s.dmg, s.cause, { x: s.x - s.vx, z: s.z - s.vz })) { s.dead = true; if (s.slow) p.slowT = s.slow; }
      }
      if (!s.dead && S.L.obstacles.some(o => dist(s, o) < o.r * 0.8)) { s.dead = true; S.emit('spark', { x: s.x, y: s.y, z: s.z }); }
    }
    if ((s.life -= dt) <= 0) s.dead = true;
  }
  S.shots = S.shots.filter(s => !s.dead);
}

function updateZones(S, dt) {
  const p = S.p;
  for (const z of S.zones) {
    z.t += dt;
    if (!z.fired && z.t >= z.dur) {
      z.fired = true; S.emit('blast', { kind: z.kind, x: z.x, z: z.z, r: z.r, sx: z.sx, sz: z.sz, mine: z.mine });
      if (z.mine) {
        for (const e of S.ents) if (e.kind === 'foe' && e.st !== 'dead' && dist(e, z) < z.r + e.rad) {
          hit(S, e, z.W.dmg, z);
          if (e.st === 'dead') continue;
          if (z.W.convert && e.F.c !== 'portia') { e.kind = 'ally'; e.converted = true; e.slot = 3; e.st = 'idle'; S.stats.kills++; S.chain(); S.add(T.scoreKill, e); S.emit('convert', { e, x: e.x, z: e.z }); }
          else e.confuse = z.W.confuse ?? 2.5;
        }
      } else if (dist(p, z) < z.r * (0.5 + T.hurtboxMul * 0.5)) hurt(S, z.dmg, z.cause, z);
      else if (dist(p, z) < z.r * 1.8) dodged(S, z);
    } else if (z.fired && z.linger && dist(p, z) < z.r * 0.8) hurt(S, z.dmg * 0.5, z.cause, z);
  }
  S.zones = S.zones.filter(z => z.t < z.dur + (z.linger ?? 0));
}

function updateMotes(S, dt) {
  const p = S.p;
  for (const m of S.motes) {
    if (m.got) continue; const d = dist(m, p);
    if (d < T.moteMagnetU) { m.pull = true; }
    if (m.pull) { const k = Math.min(1, dt * 10); m.x += (p.x - m.x) * k; m.z += (p.z - m.z) * k; }
    if (d < T.pickupU * 0.6) { m.got = true; S.stats.motes++; S.chain(); S.add(T.scoreMote, m); S.emit('mote', { x: m.x, z: m.z, n: S.streak }); }
  }
}

function spawn(S) {
  const id = S.queue.shift(), p = S.p;
  let best = null;
  for (let i = 0; i < 8; i++) {
    const a = p.yaw + (S.R() - 0.5) * 2.6, q = clear(S.L, { x: p.x + Math.sin(a) * T.spawnDistU, z: p.z + Math.cos(a) * T.spawnDistU }, 1.2);
    if (!best || dist(q, p) > dist(best, p)) best = q; if (dist(q, p) > 8) break;
  }
  const e = foe(S, id, best.x, best.z, { st: 'chase' }); e.yaw = ang(e, p);
  S.emit('spawn', { e, x: e.x, z: e.z });
}

const MODE = {
  fight(S, dt, I) {
    combat(S, dt, I);
    const alive = S.ents.filter(e => e.kind === 'foe' && e.st !== 'dead');
    if (S.goal === 'survive') {
      S.timeLeft -= dt; S.progress = clamp(1 - S.timeLeft / S.b.p.time_s, 0, 1);
      if (!S.queue.length) S.queue.push(...S.roster);
      if (S.timeLeft <= 0) { for (const e of alive) { e.kind = 'patrol'; e.confuse = 0; e.A = { x: e.x * 3, z: e.z * 3 }; e.B = e.to = e.A; } S.win(); return; }
    } else {
      const left = alive.reduce((n, e) => n + e.hp / e.max, 0) + S.queue.length;
      S.progress = clamp(1 - left / S.total, 0, 1);
      if (!alive.length && !S.queue.length) { S.win(); return; }
    }
    S.spawnT -= dt;
    if (S.queue.length && alive.length < T.maxAlive && (S.spawnT <= 0 || alive.length < 2)) { spawn(S); S.spawnT = T.spawnGapS; }
    S.target = nearest(S, S.p, 30);
  },
  explore(S, dt, I) {
    const p = S.p; let near = null, nd = 1e9;
    for (const m of S.marks) if (!m.done) { const d = dist(m, p) - (m.r ?? 0) * 0.5; if (d < nd) { nd = d; near = m; } }
    S.target = near; S.near = nd < T.interactU ? near : null;
    S.idle += dt; if (S.idle > T.hintAfterS) { S.idle = 0; S.emit('hint'); }
    if (p.actBuf > 0) {
      p.actBuf = 0;
      if (S.near) {
        const m = S.near; m.done = true; S.near = null; S.idle = 0; p.yaw = ang(p, m.npc ?? m);
        S.add(T.scoreTask, m); const n = S.marks.filter(k => k.done).length; S.progress = n / S.marks.length;
        S.objective = n < S.marks.length ? `Investigate ${S.marks.length - n} more` : 'Done';
        S.emit('task', { i: m.task, x: m.x, z: m.z });
        if (n === S.marks.length) S.win();
      } else if (I.actP) S.emit('refuse');
    }
  },
  run(S, dt, I) {
    const p = S.p, L = S.L;
    S.progress = clamp(-p.z / L.len, 0, 1);
    S.target = S.marks.find(m => !m.done);
    for (const m of S.marks) if (!m.done && p.z <= m.z) {
      m.done = true; S.check = { x: 0, z: m.z }; S.add(T.scoreGate, p); S.emit('gate', { x: 0, z: m.z, last: m.last });
      if (m.last) { S.win(); return; }
    }
    const hz = S.b.p.hazard ?? (S.b.p.fx === 'plague' || S.b.p.fx === 'fire' ? 'debris' : null);
    if (hz && S.progress < 0.95 && (S.hazT -= dt) <= 0) {
      S.hazT = T.hazardEveryS * (0.7 + S.R() * 0.6) * S.diff.wind;
      const cause = { alarm: 'Caught in a blast', gunfire: 'Caught in the crossfire', spit: 'Glued down by spitter webbing', debris: 'Struck by falling debris' }[hz];
      S.zones.push({ kind: hz, x: clamp(p.x + (S.R() - 0.5) * 1.5, -L.w + 0.5, L.w - 0.5), z: p.z + Math.min(p.vz, -2) * T.hazardWarnS * 0.9, sx: p.x + 8, sz: p.z, r: Math.min(T.hazardRadiusU, L.w * 0.7), t: 0, dur: T.hazardWarnS * S.diff.wind, dmg: T.hazardDmg, cause });
      S.emit('warn');
    }
    if (I.actP) S.emit('refuse');
  },
  hunt(S, dt, I) { if (S.stealth) stealth(S, dt, I); else lure(S, dt, I); },
};

function stealth(S, dt, I) {
  const p = S.p, m = S.marks[S.mi]; S.target = m;
  S.bluff = Math.max(0, S.bluff - dt);
  if (p.actBuf > 0 || p.altBuf > 0) {
    p.actBuf = p.altBuf = 0;
    if (p.altCd <= 0) { S.bluff = T.bluffS; p.altCd = T.bluffCdS; S.notice = 0; S.emit('bluff', { x: p.x, z: p.z }); } else S.emit('refuse');
  }
  let seen = 0;
  if (S.bluff <= 0) for (const e of S.ents) {
    if (e.kind !== 'patrol') continue;
    const d = dist(e, p), range = T.sightU * (p.sneak ? 0.65 : 1);
    if (d > range) continue;
    if (d > 1.6 && e.st !== 'alert' && Math.abs(wrap(ang(e, p) - e.yaw)) > T.sightDeg * DEG / 2) continue;
    seen = Math.max(seen, 1.3 - d / range);
    if (S.notice > 0.35 && e.st !== 'alert') { e.st = 'alert'; S.emit('alert', { e, x: e.x, z: e.z }); }
  }
  const mul = (p.sneak ? T.sneakNoticeMul * 1.5 : 1) * (S.b.p.armor ? T.armorNoticeMul * 1.5 : 1) * S.dmgMul;
  S.seen = seen > 0;
  S.notice = clamp(S.notice + (seen ? seen * T.noticePerS * mul : -T.calmPerS) * dt, 0, 1);
  if (S.notice >= 1) {
    S.notice = 0; S.stats.hits++; S.streak = 0; S.score = Math.max(0, S.score - T.mistakeCost);
    p.x = S.check.x; p.z = S.check.z; p.vx = p.vz = 0; S.bluff = 1.5;
    for (const e of S.ents) if (e.kind === 'patrol') e.st = 'idle';
    S.emit('caught', { x: p.x, z: p.z });
  }
  if (m && dist(m, p) < T.interactU) {
    m.done = true; S.mi++; S.check = { x: m.x, z: m.z }; S.add(T.scoreTask, m); S.progress = S.mi / S.marks.length;
    S.emit('task', { i: m.task, x: m.x, z: m.z });
    if (S.mi >= S.marks.length) S.win(); else S.objective = `Slip past unseen: ${S.marks[S.mi].label}`;
  }
}

export const lureOffset = L => { const ph = (L.clock / T.lurePeriodS) % 1; return (ph < 0.5 ? ph : ph - 1) * T.lurePeriodS; };

function lure(S, dt, I) {
  const p = S.p, L = S.lure, e = S.prey, press = p.actBuf > 0 || p.altBuf > 0;
  p.actBuf = p.altBuf = 0;
  if (L.phase === 'approach') {
    const m = S.marks[0]; S.target = m; S.near = dist(m, p) < T.interactU ? m : null;
    if (dist(e, p) < 4.5 + e.rad) { // too close, too soon
      p.vx = Math.sin(ang(e, p)) * 14; p.vz = Math.cos(ang(e, p)) * 14; e.lunge = 0.3; S.emit('rebuff', { x: e.x, z: e.z });
      const a = ang(e, p); p.x = e.x + Math.sin(a) * (4.6 + e.rad); p.z = e.z + Math.cos(a) * (4.6 + e.rad);
    }
    if (S.near && press) { L.phase = 'lure'; L.clock = T.lurePeriodS * 0.3; S.lock = true; m.done = true; S.near = null; S.objective = 'Pluck the silk in rhythm'; S.progress = 0.15; S.emit('lureStart'); }
    else if (press) S.emit('refuse');
  } else if (L.phase === 'lure') {
    L.clock += dt; p.yaw = turn(p.yaw, ang(p, e), 8, dt);
    const beat = Math.floor(L.clock / T.lurePeriodS);
    if (beat !== L.tick) { L.tick = beat; if (beat > 0) S.emit('tick'); }
    if (press) {
      const off = Math.abs(lureOffset(L)), n = Math.round(L.clock / T.lurePeriodS), w = T.lureWindowS * S.diff.wind;
      if (off < w && n !== L.last && n > 0) {
        L.last = n; L.hits++; p.lunge = 0.2; S.chain();
        const perfect = off < T.lurePerfectS; if (perfect) S.stats.perfect++;
        S.add(perfect ? T.scorePerfect * 2 : T.scorePerfect, p); S.emit('pluck', { perfect, x: p.x, z: p.z, e });
        e.lunge = 0.2; S.progress = 0.15 + 0.5 * L.hits / T.lureCount;
        if (L.hits >= T.lureCount) { L.phase = 'strike'; S.lock = false; S.objective = 'Circle behind and strike'; S.emit('lured'); mark(S, -1, -6, { label: 'Strike from behind', strike: true }); }
      } else if (n !== L.last) {
        L.last = n; S.streak = 0; L.agitate++; S.emit('sour');
        if (L.agitate >= 3) { L.agitate = 0; L.hits = Math.max(0, L.hits - 1); hurt(S, 10, 'Lured your hunter onto yourself', e); }
      }
    }
  } else if (L.phase === 'strike') {
    const m = S.marks[1]; S.target = m;
    const behind = Math.abs(wrap(ang(e, p) - e.yaw)) > 1.6;
    S.near = dist(e, p) - e.rad < T.strikeU && (behind || dist(m, p) < 3) ? m : null;
    if (press) {
      if (S.near) {
        L.phase = 'done'; S.near = null; m.done = true; p.yaw = ang(p, e);
        const a = ang(e, p);
        leap(S, { x: e.x + Math.sin(a) * e.rad, z: e.z + Math.cos(a) * e.rad }, 0.45, 2.5, () => {
          e.st = 'dead'; e.stT = 0; e.flash = 0.1; S.stats.kills++; S.add(T.scoreKill * 3, e); S.emit('kill', { e, x: e.x, z: e.z, a: p.yaw, mine: true });
          if (FEEL.slowMo) S.slow = T.slowMoS; S.win();
        });
      } else S.emit('refuse');
    }
  }
}

// A companion in the same scene made this discovery.
export function share(S, i) {
  if (S.state !== 'play' || S.mode !== 'explore') return false;
  const m = S.marks.find(k => k.task === i); if (!m || m.done) return false;
  m.done = true; if (S.near === m) S.near = null;
  const n = S.marks.filter(k => k.done).length; S.progress = n / S.marks.length; S.add(T.scoreTask / 2, m);
  S.objective = n < S.marks.length ? `Investigate ${S.marks.length - n} more` : 'Done';
  S.emit('task', { i, x: m.x, z: m.z, shared: true });
  if (n === S.marks.length) S.win();
  return true;
}

// ---- resuming a scene part-way
const num = (v, a, b, d = a) => (Number.isFinite(v) ? clamp(v, a, b) : d);
const r2 = v => Math.round(v * 100) / 100;

export function keepBase(S) { return { score: S.score, stats: { ...S.stats }, barkI: S.barkI, t: r2(S.t) }; }
export function takeBase(S, k) {
  S.score = Math.round(num(k.score, 0, 99999)); S.barkI = Math.round(num(k.barkI, 0, S.b.barks?.length ?? 0)); S.t = num(k.t, 0, 1e5);
  for (const s in S.stats) S.stats[s] = Math.round(num(k.stats?.[s], 0, 9999));
}
export { num as bounded, r2 as round2 };

function keepGround(S) {
  const p = S.p, k = { ...keepBase(S), x: r2(p.x), z: r2(p.z), yaw: r2(p.yaw), hp: Math.round(p.hp), done: S.marks.flatMap((m, i) => (m.done ? [i] : [])), got: S.motes.flatMap((m, i) => (m.got ? [i] : [])) };
  if (S.mode === 'fight') {
    const alive = S.ents.filter(e => e.kind === 'foe' && e.st !== 'dead');
    k.left = [...alive.map(e => e.ref), ...S.queue]; k.time = r2(S.timeLeft);
    const boss = alive.find(e => e.F.boss); if (boss) k.boss = r2(boss.hp / boss.max);
  }
  if (S.lure) { k.lure = S.lure.phase === 'done' ? 'strike' : S.lure.phase; k.hits = S.lure.hits; }
  return k;
}

function takeGround(S, k) {
  takeBase(S, k);
  const p = S.p, put = (x, z) => { p.x = x; p.z = z; confine(S.L, p, p.rad); };
  put(num(k.x, -500, 500, p.x), num(k.z, -500, 500, p.z)); p.yaw = num(k.yaw, -10, 10, p.yaw);
  p.hp = Math.max(p.max * T.resumeHpFrac, num(k.hp, 0, p.max, p.max)); p.inv = T.resumeGraceS;
  const done = new Set(Array.isArray(k.done) ? k.done : []), got = new Set(Array.isArray(k.got) ? k.got : []);
  S.motes.forEach((m, i) => { m.got = got.has(i); });
  for (const e of S.ents) if (e.kind === 'ally' || e.kind === 'guide' || e.kind === 'chaser') {
    const q = clear(S.L, { x: p.x + e.x - S.L.start.x, z: p.z + e.z - S.L.start.z }, 0.6); e.x = q.x; e.z = q.z;
  }
  if (S.mode === 'explore') {
    S.marks.forEach((m, i) => { m.done = done.has(i); });
    const n = S.marks.filter(m => m.done).length; S.progress = n / S.marks.length;
    if (n) S.objective = n < S.marks.length ? `Investigate ${S.marks.length - n} more` : 'Done';
  } else if (S.mode === 'run') {
    for (const m of S.marks) if (!m.last && done.has(m.i)) { m.done = true; S.check = { x: 0, z: m.z }; }
    let z = clamp(p.z, -S.L.len + 5, S.check.z); for (const w of S.barriers) if (Math.abs(w.z - z) < 2) z = w.z + 3;
    put(0, z); S.progress = clamp(-p.z / S.L.len, 0, 1);
    for (const e of S.ents) e.z = p.z + (e.kind === 'chaser' ? 14 : e.kind === 'guide' ? -4 : 1.5);
    S.target = S.marks.find(m => !m.done);
  } else if (S.stealth) {
    while (S.mi < S.marks.length - 1 && done.has(S.mi)) { const m = S.marks[S.mi++]; m.done = true; S.check = { x: m.x, z: m.z }; }
    put(S.check.x, S.check.z); S.progress = S.mi / S.marks.length; S.bluff = T.resumeGraceS;
    S.target = S.marks[S.mi]; S.objective = `Slip past unseen: ${S.target.label}`;
  } else if (S.lure) {
    const L = S.lure, m = S.marks[0];
    if (k.lure === 'lure' || k.lure === 'strike') {
      put(m.x, m.z + 1); m.done = true; L.phase = 'lure'; L.clock = T.lurePeriodS * 0.3; S.lock = true; S.target = m;
      L.hits = Math.round(num(k.hits, 0, T.lureCount - 1)); S.objective = 'Pluck the silk in rhythm'; S.progress = 0.15 + 0.5 * L.hits / T.lureCount;
      if (k.lure === 'strike') { L.hits = T.lureCount; L.phase = 'strike'; S.lock = false; S.progress = 0.65; S.objective = 'Circle behind and strike'; S.target = mark(S, -1, -6, { label: 'Strike from behind', strike: true }); }
    } else if (dist(S.prey, p) < 6 + S.prey.rad) put(S.L.start.x, S.L.start.z);
  } else if (S.mode === 'fight') {
    const left = Array.isArray(k.left) ? k.left.filter(f => S.roster.includes(f)).slice(0, 60) : S.queue;
    if (S.goal === 'survive') { S.timeLeft = num(k.time, 1, S.b.p.time_s, S.timeLeft); S.progress = clamp(1 - S.timeLeft / S.b.p.time_s, 0, 1); }
    else if (left.length) {
      S.queue = left.slice(0, S.total); S.progress = clamp(1 - S.queue.length / S.total, 0, 1);
      if (FOES[S.queue[0]].boss && Number.isFinite(k.boss)) { spawn(S); const e = S.ents.at(-1); e.hp = e.max * num(k.boss, 0.05, 1, 1); S.progress = clamp(1 - e.hp / e.max / S.total, 0, 1); S.events.length = 0; }
    }
    S.spawnT = T.resumeGraceS;
  }
}
