// On-rails flight for drones, kites, airships and boarding spiders.
import { T, FEEL } from './tuning.js';
import { baseSim, hurt, keepBase, takeBase, bounded as num, round2 as r2 } from './sim.js';
import { rng, hash, clamp, damp } from './util.js';

// speed and handling per craft
export const CRAFT = {
  drone: { sp: 1.15, h: 1.1, name: 'Drone', act: 'Boost' },
  kite: { sp: 0.6, h: 0.8, name: 'Silk sail', act: 'Dive' },
  airship: { sp: 0.8, h: 0.6, name: 'Sky Nest', act: 'Full ahead' },
  balloon: { sp: 0.6, h: 0.7, name: 'Star Nest', act: 'Vent ballast' },
  elevator: { sp: 0.8, h: 0.8, name: 'Elevator capsule', act: 'Climb faster' },
  astro: { sp: 0.9, h: 1.1, name: 'Boarder', act: 'Thrust' },
  voyager: { sp: 1.1, h: 0.7, name: 'Voyager', act: 'Burn' },
  wreck: { sp: 1.2, h: 0.9, name: 'Falling cabin', act: 'Brace' },
};

export function createFlight(ch, bi, o = {}) {
  const S = baseSim('fly', ch, bi, o), b = S.b, R = S.R = rng(hash(ch.id + '/' + bi));
  S.craft = b.p.craft ?? 'drone'; S.C = CRAFT[S.craft]; S.goal = b.p.goal ?? 'reach';
  S.len = T.flyLenU * S.C.sp * (S.goal === 'shoot' ? 1 : 0.85);
  S.p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, hp: T.flyHp, max: T.flyHp, inv: 1, boost: 1, boosting: false, roll: 0, rollT: 0, rollCd: 0, dashAge: 9, cd: 0, sinceHurt: 9, speed: 0 };
  S.gates = []; S.haz = []; S.shots = []; S.rocks = []; S.hazT = 2.5; S.missLeft = FEEL.firstMiss ? T.firstShotsMiss : 0;
  S.laser = b.p.foes === 'laser' || S.goal === 'shoot' || S.goal === 'dodge';
  const tasks = b.tasks ?? [];
  const n = Math.floor(S.len / (T.flyGateGapU * S.C.sp));
  let x = 0, y = 0;
  if (S.goal !== 'shoot') for (let i = 1; i <= n; i++) {
    x = clamp(x + (R() - 0.5) * 26, -T.flyBoxX * 0.75, T.flyBoxX * 0.75); y = clamp(y + (R() - 0.5) * 14, -T.flyBoxY * 0.7, T.flyBoxY * 0.7);
    S.gates.push({ x, y, z: -S.len * i / (n + 0.5), done: false, task: -1 });
  }
  tasks.forEach((t, i) => { const g = S.gates[Math.min(S.gates.length - 1, Math.floor((i + 0.6) / tasks.length * S.gates.length))]; g.task = i; g.label = t.t; });
  // obstacles sit between gates
  if (S.goal !== 'shoot' && S.craft !== 'elevator') for (let z = -120 * S.C.sp; z > -S.len + 60; z -= (45 + R() * 40) * S.C.sp) {
    if (S.gates.some(g => Math.abs(g.z - z) < 25 * S.C.sp)) continue;
    S.rocks.push({ col: b.set === 'forest' || b.set === 'ants', x: (R() * 2 - 1) * T.flyBoxX, y: (R() * 2 - 1) * T.flyBoxY, z, r: 3 + R() * 3, k: R() });
  }
  if (S.goal === 'shoot') S.boss = { x: 0, y: 0, z: -90, hp: T.flyTargetHp * S.diff.hp, max: T.flyTargetHp * S.diff.hp, flash: 0 };
  S.objective = { reach: 'Fly through the markers', land: 'Steer for the landing zone', dodge: 'Evade the laser', collect: `Survey ${tasks.length} sites`, shoot: 'Destroy the Sentry Pod' }[S.goal];
  S.step = (dt, I) => step(S, dt, I);
  S.assist = () => { if (S.boss && S.state === 'play') damageBoss(S, T.assistDmg); };
  S.keep = () => ({ ...keepBase(S), z: r2(S.p.z), hp: Math.round(S.p.hp), boss: S.boss ? r2(S.boss.hp / S.boss.max) : 0,
    gates: S.gates.map(g => [r2(g.x), r2(g.y), r2(g.z), g.done ? 1 : 0, g.task]) });
  S.take = k => {
    takeBase(S, k);
    const p = S.p; p.hp = Math.max(p.max * T.resumeHpFrac, num(k.hp, 0, p.max, p.max)); p.inv = T.resumeGraceS; S.hazT = T.resumeGraceS + 1;
    if (S.boss) { S.boss.hp = S.boss.max * num(k.boss, 0.05, 1, 1); S.progress = 1 - S.boss.hp / S.boss.max; return; }
    p.z = num(k.z, -S.len + 40, 0, 0); S.progress = clamp(-p.z / S.len, 0, 1);
    if (Array.isArray(k.gates) && k.gates.length <= 40) S.gates = k.gates.filter(Array.isArray).map(([x, y, z, done, task]) => {
      const t = tasks[task] ? task : -1;
      return { x: num(x, -T.flyBoxX, T.flyBoxX), y: num(y, -T.flyBoxY, T.flyBoxY), z: num(z, -S.len, 0), done: !!done, task: t, ...(t >= 0 ? { label: tasks[t].t } : {}) };
    });
    S.target = S.gates.find(g => !g.done) ?? null;
    if (S.target) { p.x = S.target.x * 0.5; p.y = S.target.y * 0.5; }
    S.rocks = S.rocks.filter(r => r.z < p.z - 80 * S.C.sp);
  };
  return S;
}

function damageBoss(S, d) {
  const B = S.boss; B.hp = Math.max(0, B.hp - d); B.flash = T.flashMs / 1000; S.progress = 1 - B.hp / B.max;
  S.emit('hit', { x: B.x, y: B.y, z: B.z, mine: true, kind: 'bullet' });
  if (B.hp <= 0) { S.stats.kills++; S.add(T.scoreKill * 8, B); S.emit('kill', { x: B.x, y: B.y, z: B.z, big: true, mine: true }); if (FEEL.slowMo) S.slow = T.slowMoS; S.win(); }
}

function step(S, dt, I) {
  const p = S.p, C = S.C;
  if (S.state !== 'play') { S.endT += dt; if (S.state === 'won') p.z -= p.speed * dt * 0.6; S.haz.length = 0; S.shots.length = 0; return; }
  S.t += dt; if ((S.streakT -= dt) <= 0) S.streak = 0;
  p.inv -= dt; p.cd -= dt; p.rollCd -= dt; p.dashAge += dt; p.sinceHurt += dt;
  if (p.sinceHurt > T.regenDelayS) p.hp = Math.min(p.max, p.hp + T.regenPerS * 0.5 * dt);
  const ix = I.mx, iy = -I.mz;
  // boost / fire
  const want = S.boss ? false : I.act;
  p.boosting = want && p.boost > (p.boosting ? 0 : 0.2);
  p.boost = clamp(p.boost + (p.boosting ? -0.35 : 0.15) * dt, 0, 1);
  if (I.actP && !S.boss) S.emit(p.boosting ? 'boost' : 'refuse');
  p.speed = damp(p.speed || T.flySpeed * C.sp, T.flySpeed * C.sp * (p.boosting ? T.flyBoostMul : 1), 3, dt);
  // evasive roll
  if ((I.dashP || I.jumpP || I.altP)) {
    if (p.rollCd <= 0) { p.rollT = 0.45; p.rollCd = 1; p.dashAge = 0; p.inv = Math.max(p.inv, 0.5); p.rollDir = ix < -0.1 ? -1 : 1; S.emit('dash', { x: p.x, y: p.y, z: p.z }); }
    else S.emit('refuse');
  }
  const h = T.flyStrafe * C.h;
  let tx = ix * h, ty = iy * h * 0.8;
  if (p.rollT > 0) { p.rollT -= dt; tx += p.rollDir * h * 1.2; p.roll = (1 - Math.max(0, p.rollT) / 0.45) * Math.PI * 2 * -p.rollDir; } else p.roll = 0;
  p.vx = damp(p.vx, tx, 6 * C.h + 1, dt); p.vy = damp(p.vy, ty, 6 * C.h + 1, dt);
  p.x = clamp(p.x + p.vx * dt, -T.flyBoxX, T.flyBoxX); p.y = clamp(p.y + p.vy * dt, -T.flyBoxY, T.flyBoxY);
  p.z -= p.speed * dt;

  S.target = S.gates.find(g => !g.done) ?? null;
  for (const g of S.gates) if (!g.done && p.z <= g.z) {
    g.done = true; const d = Math.hypot(g.x - p.x, g.y - p.y), r = T.flyGateR * (g.task >= 0 ? 1.5 : 1);
    if (d < r) {
      g.ok = true; S.chain(); const perfect = d < r * 0.35; if (perfect) S.stats.perfect++;
      S.add(T.scoreGate * (perfect ? 1.5 : 1), g); S.emit('gate', { x: g.x, y: g.y, z: g.z, perfect });
      if (g.task >= 0) { S.add(T.scoreTask, g); S.emit('task', { i: g.task, fly: true }); }
    } else {
      S.streak = 0; S.emit('miss');
      if (g.task >= 0) { // survey sites come round again
        const z = Math.max(p.z - 260 * C.sp, -S.len + 20);
        if (p.z - z > 60) { const ng = { x: g.x * 0.5, y: g.y * 0.5, z, done: false, task: g.task, label: g.label }; S.gates.push(ng); S.gates.sort((a, b) => b.z - a.z); g.task = -1; }
        else S.emit('task', { i: g.task, fly: true });
      }
    }
  }
  for (const r of S.rocks) if (!r.hit && Math.abs(r.z - p.z) < r.r && (r.col ? Math.abs(r.x - p.x) * 1.2 : Math.hypot(r.x - p.x, r.y - p.y)) < r.r * T.hurtboxMul + 0.5) {
    r.hit = true; hurt(S, T.flyDmg, 'Flew into an obstacle', r); S.emit('blast', { kind: 'rock', x: r.x, y: r.y, z: r.z, r: r.r });
  }
  // telegraphed hazards
  const rate = S.laser ? 1 : S.craft === 'voyager' ? 0 : S.goal === 'land' || S.craft === 'elevator' || S.craft === 'balloon' ? 1.6 : 2.6;
  if (rate && (S.hazT -= dt) <= 0 && (S.boss || S.progress < 0.92)) {
    S.hazT = T.flyHazardEveryS * rate * (0.7 + S.R() * 0.6) * S.diff.wind;
    let x = p.x + p.vx * 0.3, y = p.y + p.vy * 0.3;
    if (S.missLeft > 0) { S.missLeft--; x += x > 0 ? -9 : 9; }
    const kind = S.laser ? 'laser' : 'gust';
    const wall = S.laser && S.R() < 0.2;
    S.haz.push({ kind, x: clamp(x, -T.flyBoxX, T.flyBoxX), y: clamp(y, -T.flyBoxY, T.flyBoxY), r: 5, wall, t: 0, dur: T.flyWarnS * S.diff.wind });
    S.emit('warn', { kind });
  }
  for (const z of S.haz) {
    z.t += dt;
    if (!z.fired && z.t >= z.dur) {
      z.fired = true; S.emit('blast', { kind: z.kind, x: z.x, y: z.y, z: p.z, r: z.r, wall: z.wall });
      const d = z.wall ? Math.abs(z.y - p.y) * 1.8 : Math.hypot(z.x - p.x, z.y - p.y);
      if (d < z.r * (0.5 + T.hurtboxMul * 0.5)) { if (!hurt(S, T.flyDmg, z.kind === 'laser' ? 'Burned out of the sky by a laser' : 'Torn apart by turbulence', z) && p.dashAge < 0.6) perfect(S); }
      else if (d < z.r * 2 && p.dashAge < 0.8) perfect(S);
    }
  }
  S.haz = S.haz.filter(z => z.t < z.dur + 0.4);

  if (S.boss) {
    const B = S.boss; B.flash -= dt;
    B.x = Math.sin(S.t * 0.5) * T.flyBoxX * 0.6; B.y = Math.sin(S.t * 0.8) * T.flyBoxY * 0.5; B.z = p.z - 90;
    if ((I.act || I.actP) && p.cd <= 0) {
      p.cd = T.flyFireCdS; let dx = 0, dy = 0;
      if (FEEL.assist && Math.hypot(B.x - p.x, B.y - p.y) < 10) { dx = (B.x - p.x) / 90; dy = (B.y - p.y) / 90; }
      S.shots.push({ x: p.x, y: p.y, z: p.z - 2, dx, dy, life: 1 }); S.emit('shoot', { kind: 'rifle' });
    }
    for (const s of S.shots) {
      const v = 220 * dt; s.z -= v + p.speed * dt; s.x += s.dx * v; s.y += s.dy * v; s.life -= dt;
      if (s.z <= B.z + 4 && Math.hypot(s.x - B.x, s.y - B.y) < 9) { s.life = 0; S.score += 5; damageBoss(S, 12 * S.boon); }
    }
    S.shots = S.shots.filter(s => s.life > 0);
  } else {
    S.progress = clamp(-p.z / S.len, 0, 1);
    if (-p.z >= S.len) { for (const g of S.gates) if (!g.done && g.task >= 0) S.emit('task', { i: g.task, fly: true }); S.win(); }
  }
  S.barks();
}
function perfect(S) { S.chain(); S.stats.perfect++; S.add(T.scorePerfect, S.p); S.p.hp = Math.min(S.p.max, S.p.hp + 5); S.emit('perfect', { x: S.p.x, y: S.p.y, z: S.p.z }); }
