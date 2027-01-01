// Bot commanders, foot soldiers and engine crews.
import { T, F } from './tuning.js';
import { CLASSES, WEAPONS, WID, VEHICLES } from './data.js';
import { POINTS, BASES, ground, BX, BZ, WATER } from './map.js';
import { clamp, fx, fz, yawTo, wrap, turnTo, approach } from './util.js';
import { navX, navZ } from './world.js';

const DEAD = 0, ALIVE = 1, DOWN = 2;
const A_WIND = 1, A_STRIKE = 2, A_SHOOT = 3, A_DRAW = 4, A_GUARD = 5, A_TOSS = 6, A_REVIVE = 7, A_STAGGER = 8, A_CHARGE = 9, A_CAST = 12;
const dir = { x: 0, z: 0 };

export function initBot(sim, s) {
  const R = sim.R;
  s.ai = { tgt: -1, vtgt: -1, scanT: R() * T.botScanS, windT: 0, cool: R() * 2, fireT: R() * 2, burst: 0, revive: -1, revT: 0, wantVeh: -1, noVeh: 0,
    stuckT: 0, lx: 0, lz: 0, seenT: 0, shots: 0, hold: null, holdT: 0, strafe: R() < 0.5 ? 1 : -1, strafeT: 0, ox: R.range(-1, 1), oz: R.range(-1, 1),
    skill: R.range(0.75, 1.25), react: 0, sideT: 0, sideX: 0, sideZ: 0, ammo: 6, guardT: 0, chargeT: 0 };
}

// ------------------------------------------------------------ command
export function thinkSquads(sim, force) {
  for (const q of sim.squads) {
    if (!force && sim.t < q.thinkT) continue;
    q.thinkT = sim.t + T.botThinkS + sim.R() * 3;
    if (q.order < 5) {
      const p = sim.points[q.order];
      // an order lapses a while after it is fulfilled
      if (p.owner === q.team && !p.fight && sim.t - q.orderT > 60) q.order = 6; else { q.goal = q.order; continue; }
    }
    let cx = 0, cz = 0, n = 0;
    for (const m of q.men) if (m.st === ALIVE) { cx += m.x; cz += m.z; n++; }
    if (n) { cx /= n; cz /= n; } else { cx = BASES[q.team].x; cz = BASES[q.team].z; }
    let best = q.goal, bs = -1e9;
    for (const p of sim.points) {
      const P = POINTS[p.i], d = Math.hypot(P.x - cx, P.z - cz);
      let sc = -d / 40;
      const mine = p.owner === q.team;
      if (!mine) sc += p.owner < 0 ? 4 : 4.5;
      else if (p.fight || p.n[1 - q.team] > 0 || Math.abs(p.cap) < 0.9) sc += 4;
      else sc -= 1.5;
      let others = 0; for (const o of sim.squads) if (o !== q && o.team === q.team && o.goal === p.i) others++;
      sc -= others * (mine ? 2.2 : 1.3);
      if (p.i === q.goal && !force) sc += 1.5;
      if (p.i === 2) sc += 0.8;
      sc += sim.R() * 1.5;
      if (sc > bs) { bs = sc; best = p.i; }
    }
    if (best !== q.goal) for (const m of q.men) if (m.ai) m.ai.hold = null;
    q.goal = best;
  }
}

function tokens(sim, h, melee) {
  if (!F.tokens || !h.seat) return true;
  let n = 0;
  for (const o of sim.men) if (o.ai && o.st === ALIVE && o.ai.tgt === h.i && o.ai.eng) { if (!!o.ai.engM === melee) n++; }
  const lim = (melee ? T.botMeleeTokens : T.botRangedTokens) - (h.hp < h.maxHp * 0.35 ? 1 : 0);
  return n < lim;
}

function scan(sim, s) {
  const ai = s.ai, c = CLASSES[s.cls];
  const meleeMain = WEAPONS[c.w[0]].kind === 'melee';
  const sight = c.id === 'ranger' ? T.botSightM * 1.5 : meleeMain ? T.botSightM * 0.6 : T.botSightM;
  let b1 = null, d1 = 1e9, b2 = null, d2 = 1e9;
  sim.near(s.x, s.z, sight, (o, dd) => {
    if (o.team === s.team || o.st !== ALIVE) return;
    if (o.veh >= 0 && !VEHICLES[sim.vehs[o.veh].type].exposed) return;
    let w = dd; if (o.i === ai.tgt) w *= 0.6; if (o.seat) w *= 0.8;
    if (w < d1) { b2 = b1; d2 = d1; b1 = o; d1 = w; } else if (w < d2) { b2 = o; d2 = w; }
  });
  let pick = null;
  for (const o of [b1, b2]) {
    if (!o) continue;
    if (sim.smoked(s.x, s.z, o.x, o.z)) continue;
    if (!sim.world.sees(s.x, s.y + 1.6, s.z, o.x, o.y + 1.3, o.z, s.team)) continue;
    if (o.seat && !(o.i === ai.tgt && ai.eng) && !tokens(sim, o, meleeMain || Math.hypot(o.x - s.x, o.z - s.z) < 6)) continue;
    pick = o; break;
  }
  if (pick) {
    if (pick.i !== ai.tgt) { ai.react = T.botReactS * sim.R.range(0.7, 1.5) / (pick.seat ? sim.diff : 1); ai.shots = 0; }
    ai.tgt = pick.i; ai.seenT = sim.t; ai.eng = true; ai.engM = meleeMain; ai.vis = true;
  } else {
    ai.vis = false;
    if (ai.tgt >= 0 && (sim.t - ai.seenT > 3 || sim.men[ai.tgt].st !== ALIVE)) { ai.tgt = -1; ai.eng = false; }
  }
  // engines worth attacking
  ai.vtgt = -1;
  if (c.id === 'sapper' || c.id === 'warden') {
    let bd = c.id === 'sapper' ? 70 : 14;
    for (const v of sim.vehs) if (v.alive && v.team !== s.team && v.driver >= 0 && !VEHICLES[v.type].air) {
      const d = Math.hypot(v.x - s.x, v.z - s.z); if (d < bd) { bd = d; ai.vtgt = v.i; }
    }
  }
  // someone to pick up
  if (ai.revive < 0 && s.stagT <= 0 && (!pick || c.id === 'surgeon' || d1 > 400 || (d1 > 100 && sim.R() < 0.5))) {
    const r = c.id === 'surgeon' ? T.botReviveRangeM * 1.6 : T.botReviveRangeM * 0.7;
    let best = null, bd = 1e9;
    sim.near(s.x, s.z, Math.max(r, 24), (o, dd) => {
      if (o.team !== s.team || o.st !== DOWN || (o.revBy >= 0 && o.revBy !== s.i) || (!o.seat && dd > r * r)) return;
      const w = o.seat ? dd * 0.1 : dd; if (w < bd) { bd = w; best = o; }
    });
    if (best && (best.seat || ((c.id === 'surgeon' || (!pick || d1 > 400) && sim.R() < 0.5)))) { ai.revive = best.i; best.revBy = s.i; ai.revT = 0; ai.revStart = sim.t; }
  }
}

function holdSpot(sim, s, P) {
  for (let i = 0; i < 6; i++) {
    const a = sim.R() * 6.283, r = sim.R.range(2, P.r * 0.85), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
    if (sim.nav.open(x, z)) return { x, z };
  }
  return { x: P.x, z: P.z };
}

export function stepBot(sim, s, dt) {
  const ai = s.ai, c = CLASSES[s.cls], q = sim.squads[s.squad], R = sim.R;
  ai.cool -= dt; ai.fireT -= dt; ai.scanT -= dt; ai.react -= dt; ai.strafeT -= dt;
  if (ai.scanT <= 0) { ai.scanT = T.botScanS * R.range(0.8, 1.3); scan(sim, s); }

  let mx = 0, mz = 0, speed = 0, face = null;
  const P = POINTS[q.goal];
  let tgt = ai.tgt >= 0 ? sim.men[ai.tgt] : null;
  if (tgt && (tgt.st !== ALIVE || (tgt.veh >= 0 && !VEHICLES[sim.vehs[tgt.veh].type].exposed))) { tgt = null; ai.tgt = -1; ai.eng = false; ai.windT = 0; }
  const main = WEAPONS[c.w[0]], mel = WEAPONS[c.melee], rng = WEAPONS[c.ranged];
  s.guard = false; s.sprint = false;

  if (s.stagT > 0) { ai.windT = 0; move(sim, s, 0, 0, 0, dt); return; }

  // ---- walk to an assigned engine
  let busy = false;
  if (ai.wantVeh >= 0) {
    const v = sim.vehs[ai.wantVeh];
    if (!v.alive || v.driver >= 0 || sim.t > ai.wantT) ai.wantVeh = -1;
    else {
      const d = Math.hypot(v.x - s.x, v.z - s.z);
      if (d < VEHICLES[v.type].radius + 2.5) { ai.wantVeh = -1; v.ai.goal = q.goal; sim.enterVehicle(s, v); return; }
      steer(sim, s, v.x, v.z); mx = dir.x; mz = dir.z; speed = T.botRunMps; busy = true;
    }
  }

  // ---- revive
  if (!busy && ai.revive >= 0) {
    const o = sim.men[ai.revive];
    if (o.st !== DOWN || o.revBy !== s.i || sim.t - ai.revStart > 12) { if (o.revBy === s.i) o.revBy = -1; ai.revive = -1; }
    else {
      busy = true;
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d > 1.6) { steer(sim, s, o.x, o.z); mx = dir.x; mz = dir.z; speed = T.botRunMps; s.sprint = true; }
      else {
        face = yawTo(o.x - s.x, o.z - s.z);
        if (s.act !== A_REVIVE) sim.setAct(s, A_REVIVE, 1); s.actT = 0.3;
        ai.revT += dt;
        if (ai.revT >= (c.id === 'surgeon' ? T.surgeonReviveS + 0.4 : T.reviveS)) { sim.revive(o, s); ai.revive = -1; }
      }
    }
  }

  // ---- gadgets
  if (!busy && s.gadT <= 0 && ai.scanT < 0.06 + dt) botGadget(sim, s, c, tgt);

  // ---- anti-engine
  if (!busy && ai.vtgt >= 0) {
    const v = sim.vehs[ai.vtgt];
    if (v.alive) {
      const d = Math.hypot(v.x - s.x, v.z - s.z);
      face = yawTo(v.x - s.x, v.z - s.z);
      if (c.id === 'sapper') {
        busy = true; s.alt = false;
        if (ai.fireT <= 0 && sim.world.sees(s.x, s.y + 1.6, s.z, v.x, v.y + 2.5, v.z)) {
          ai.fireT = 6 + R() * 3; sim.setAct(s, A_SHOOT, 0.5);
          sim.shoot(s, c.ranged, s.x, s.y + 1.6, s.z, v.x + fx(v.yaw) * v.speed * 0.8, v.y + 1, v.z + fz(v.yaw) * v.speed * 0.8, { spread: 2.5 });
        }
        if (d < 15) { mx = (s.x - v.x) / d; mz = (s.z - v.z) / d; speed = T.botWalkMps; }
      } else if (!tgt || d < 8) {
        busy = true; s.alt = true;
        if (d > VEHICLES[v.type].radius + 2) { mx = (v.x - s.x) / d; mz = (v.z - s.z) / d; speed = T.botRunMps; }
        else if (ai.cool <= 0) { ai.cool = 1.3; sim.setAct(s, A_STRIKE, 0.4); sim.hurtVehicle(v, mel.veh * 1.5, s, mel.idx); }
      }
    }
  }

  // ---- fight
  if (!busy && tgt) {
    const dx = tgt.x - s.x, dz = tgt.z - s.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d;
    face = yawTo(dx, dz);
    const meleeMain = main.kind === 'melee';
    const useMelee = meleeMain ? !(d > 9 && d < 28 && ai.ammo > 0 && ai.fireT > -3 && (s.i + ((sim.t / 6) | 0)) % 3 === 0) : d < (c.id === 'warden' ? 5 : 3.5) || ai.windT > 0;
    const leash = Math.hypot(s.x - P.x, s.z - P.z);
    if (ai.strafeT <= 0) { ai.strafeT = R.range(0.8, 2.2); ai.strafe = R() < 0.5 ? -1 : 1; if (R() < 0.25) ai.strafe = 0; }
    if (useMelee) {
      busy = true; s.alt = c.w[1] === c.melee; ai.engM = true;
      const reach = mel.reachM * 0.85 + (tgt.veh >= 0 ? 1 : 0);
      if (ai.chargeT > 0) {
        ai.chargeT -= dt; mx = ux; mz = uz; speed = 14;
        if (d < 2) { ai.chargeT = 0; sim.hurt(tgt, WEAPONS[WID.charge].dmg, s, WID.charge, 0, ux, uz); ai.cool = 0.6; }
      } else if (ai.windT > 0) {
        ai.windT -= dt; s.actT = 0.2;
        if (d > reach * (tgt.seat ? 0.9 : 0.8)) { mx = ux; mz = uz; speed = 2.5; }
        if (ai.windT <= 0) {
          sim.setAct(s, A_STRIKE, 0.35);
          ai.cool = T.botMeleeRecoverS * R.range(0.7, 1.4) * (mel.heavy ? 1.3 : 1) + (tgt.seat ? 0.35 : 0);
          if (d < mel.reachM + 0.5 + (tgt.veh >= 0 ? 1 : 0) && Math.abs(tgt.y - s.y) < 2.2) sim.hurt(tgt, mel.dmg, s, mel.idx, 0, ux, uz);
        }
      } else if (d > reach) {
        // don't be dragged off the banner forever
        if (ai.vis || d < 6) { mx = ux; mz = uz; } else { steer(sim, s, tgt.x, tgt.z); mx = dir.x; mz = dir.z; }
        speed = d > 5 ? T.botRunMps : T.botWalkMps; s.sprint = d > 8;
        if (c.gadget === 'charge' && s.gadT <= 0 && d > 6 && d < 11 && ai.vis) { sim.useGadget(s, s.x, s.y, s.z, s.yaw); ai.chargeT = 0.6; sim.setAct(s, A_CHARGE, 0.6); }
      } else if (ai.cool <= 0 && ai.react <= 0) {
        ai.windT = T.botWindupS * (mel.heavy ? 1.25 : 1) * (tgt.seat ? 1.1 : 0.8);
        sim.setAct(s, A_WIND, ai.windT + 0.1);
        if (tgt.seat) sim.emit('wind', { s: s.i, to: tgt.i });
      } else {
        mx = -uz * ai.strafe; mz = ux * ai.strafe; speed = 1.8;
        if (d < (tgt.seat ? 1.7 : 1.1)) { mx -= ux * 1.5; mz -= uz * 1.5; }
        if (meleeMain && ai.cool > 0.3 && (s.i % 3 === 0)) { s.guard = true; }
      }
    } else {
      s.alt = c.w[1] === c.ranged; ai.engM = false;
      const want = c.id === 'ranger' ? 55 : c.id === 'sapper' ? 30 : c.id === 'knight' ? 14 : 26;
      if (ai.vis) {
        busy = true;
        if (d > want * 1.5 && leash > P.r) busy = false; // keep advancing while shooting
        else if (d > want) { mx = ux; mz = uz; speed = T.botWalkMps * 0.8; }
        else if (d < want * 0.4 && !meleeMain) { mx = -ux; mz = -uz; speed = T.botWalkMps * 0.7; }
        else { mx = -uz * ai.strafe; mz = ux * ai.strafe; speed = 2.2; }
        if (rng.drawS && ai.fireT < 0.7 && s.act !== A_DRAW) sim.setAct(s, A_DRAW, 0.8);
        if (ai.fireT <= 0 && ai.react <= 0 && d < rng.rangeM * 1.1) botFire(sim, s, tgt, rng, d);
        // the odd fire pot
        if (s.throws > 0 && d > 10 && d < 24 && R() < dt * 0.12) {
          s.throws--; sim.setAct(s, A_TOSS, 0.5);
          sim.shoot(s, c.tw, s.x, s.y + 1.8, s.z, tgt.x + R.range(-2, 2), tgt.y, tgt.z + R.range(-2, 2));
        }
      }
    }
  }
  if (!tgt && ai.ammo < 4 && R() < dt * 0.1) ai.ammo = 4;

  // ---- advance on the objective
  if (!busy) {
    let gx = P.x, gz = P.z, follow = null;
    if (q.order === 5 && q.leader >= 0) { const L = sim.men[q.leader]; if (L.st === ALIVE && L.seat) follow = L; }
    if (follow) {
      gx = follow.x + ai.ox * 5 - fx(follow.yaw) * 3; gz = follow.z + ai.oz * 5 - fz(follow.yaw) * 3;
      const d = Math.hypot(gx - s.x, gz - s.z);
      if (d > 3) {
        if (d < 40 && sim.nav.clearLine(s.x, s.z, gx, gz)) { dir.x = (gx - s.x) / d; dir.z = (gz - s.z) / d; mx = dir.x; mz = dir.z; }
        else { const gi = nearestGoal(follow.x, follow.z); if (sim.nav.dir(sim.nav.field(gi), s.x, s.z, dir) && Math.hypot(s.x - goalX(gi), s.z - goalZ(gi)) > 20) { mx = dir.x; mz = dir.z; } else { steer(sim, s, gx, gz); mx = dir.x; mz = dir.z; } }
        speed = d > 10 ? T.botRunMps * 1.1 : T.botWalkMps;
      }
    } else {
      const d = Math.hypot(gx - s.x, gz - s.z);
      if (d > P.r * 0.8 && !(ai.hold && d < P.r * 1.3)) {
        ai.hold = null;
        if (sim.nav.dir(sim.nav.field(q.goal), s.x, s.z, dir)) {
          // spread out across the line of march where there is room
          let px = -dir.z * ai.ox * 0.45, pz = dir.x * ai.ox * 0.45;
          mx = dir.x + px; mz = dir.z + pz;
          if (!sim.nav.open(s.x + mx * 3, s.z + mz * 3)) { mx = dir.x; mz = dir.z; }
          const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
          speed = (d > 40 ? T.botRunMps : T.botWalkMps) * (0.92 + (s.i % 5) * 0.03);
          s.sprint = d > 40;
        }
      } else {
        ai.holdT -= dt;
        if (!ai.hold || ai.holdT <= 0) { ai.hold = holdSpot(sim, s, P); ai.holdT = R.range(5, 12); }
        const hx = ai.hold.x - s.x, hz = ai.hold.z - s.z, hd = Math.hypot(hx, hz);
        if (hd > 1) { steer(sim, s, ai.hold.x, ai.hold.z); mx = dir.x; mz = dir.z; speed = T.botWalkMps * 0.6; }
        else if (face === null) face = yawTo(-BASES[s.team].x - s.x + ai.ox * 60, ai.oz * 60);
      }
    }
    if (!tgt) s.alt = false;
  }

  if (face === null && speed > 0) face = yawTo(mx, mz);
  if (face !== null) s.yaw = wrap(turnTo(s.yaw, face, (tgt ? 9 : 6) * dt));
  move(sim, s, mx, mz, speed * c.speed, dt);
}
const goalX = i => i < 5 ? POINTS[i].x : BASES[i - 5].x, goalZ = i => i < 5 ? POINTS[i].z : 0;
function nearestGoal(x, z) { let b = 0, bd = 1e9; for (let i = 0; i < 7; i++) { const d = Math.hypot(goalX(i) - x, goalZ(i) - z); if (d < bd) { bd = d; b = i; } } return b; }

function steer(sim, s, x, z) {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1;
  dir.x = dx / d; dir.z = dz / d;
}

function move(sim, s, mx, mz, speed, dt) {
  const ai = s.ai;
  if (ai.sideT > 0) { ai.sideT -= dt; mx = mx * 0.3 + ai.sideX; mz = mz * 0.3 + ai.sideZ; }
  // separation
  let px = 0, pz = 0;
  if (s.y < WATER - 0.4) speed *= T.waterSlowMul;
  sim.near(s.x, s.z, 1.1, (o, dd) => { if (o !== s && o.st === ALIVE && dd > 1e-4) { const k = (1.21 - dd) / 1.21; px += (s.x - o.x) * k; pz += (s.z - o.z) * k; } });
  // keep out of a player's face, and step aside from an ally's line of fire
  for (const h of sim.people || []) {
    const dx = s.x - h.x, dz = s.z - h.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
    const d = Math.hypot(dx, dz) || 0.01, room = h.team === s.team ? 2.2 : 1.3;
    if (d < room) { const k = (room - d) / d * 1.6; px += dx * k; pz += dz * k; }
    if (h.team === s.team && ai.revive < 0) {
      const ux = fx(h.yaw), uz = fz(h.yaw), ahead = dx * ux + dz * uz, side = dx * -uz + dz * ux, w = 1.2 + ahead * 0.12;
      if (ahead > 0 && ahead < 9 && Math.abs(side) < w) { const k = (side >= 0 ? 1 : -1) * 1.1; px += -uz * k; pz += ux * k; }
    }
  }
  const k = Math.min(1, dt * 8);
  s.vx += (mx * speed - s.vx) * k; s.vz += (mz * speed - s.vz) * k;
  const ox = s.x, oz = s.z;
  s.x += (s.vx + s.kx + px * 2.5) * dt; s.z += (s.vz + s.kz + pz * 2.5) * dt;
  if (s.kx || s.kz) { const e = Math.exp(-T.knockDecayK * dt); s.kx *= e; s.kz *= e; if (Math.abs(s.kx) + Math.abs(s.kz) < 0.2) s.kx = s.kz = 0; }
  if (s.x !== ox || s.z !== oz) {
    const hit = sim.world.collide(s, 0.35, 1.8, 0.6);
    if (hit && hit.kind === 'fence' && speed > 3 && ai.cool <= 0) { ai.cool = 0.8; sim.setAct(s, A_STRIKE, 0.35); sim.broke(sim.world.damage(hit.id, 60), s); }
    s.y = ground(s.x, s.z);
  }
  // unstick
  ai.stuckT += dt;
  if (ai.stuckT > 1.5) {
    const moved = Math.hypot(s.x - ai.lx, s.z - ai.lz);
    if (speed > 2 && moved < 1) {
      ai.stuck = (ai.stuck || 0) + 1;
      const sgn = sim.R() < 0.5 ? 1 : -1; ai.sideX = -mz * sgn - mx * 0.3; ai.sideZ = mx * sgn - mz * 0.3; ai.sideT = 0.8; ai.hold = null;
      if (ai.stuck > 5) { const n = sim.nav.nearestOpen(s.x + sim.R.range(-4, 4), s.z + sim.R.range(-4, 4)); s.x = navX(n); s.z = navZ(n); s.y = ground(s.x, s.z); ai.stuck = 0; }
    } else ai.stuck = 0;
    ai.stuckT = 0; ai.lx = s.x; ai.lz = s.z;
  }
}

function botFire(sim, s, tgt, W, d) {
  const ai = s.ai, R = sim.R;
  let spread = T.botSpreadDeg / ai.skill * (tgt.seat ? 1.25 / sim.diff : 1.3);
  if (tgt.sprint) spread *= 1.3;
  const lead = d / W.speed * 0.7;
  let tx = tgt.x + (tgt.vx || 0) * lead, tz = tgt.z + (tgt.vz || 0) * lead, ty = tgt.y + (tgt.veh >= 0 ? 2.2 : tgt.crouch ? 0.8 : 1.15);
  if (F.firstMiss && tgt.seat && ai.shots === 0) {
    const side = R() < 0.5 ? -1 : 1, ux = (tx - s.x) / d, uz = (tz - s.z) / d, off = W.kind === 'lob' ? 6 : 1.6;
    tx += -uz * side * off; tz += ux * side * off; ty += 0.4;
  }
  ai.shots++;
  let dmg = W.dmg;
  if (W.auto) {
    if (ai.burst <= 0) ai.burst = 3 + R.int(4);
    ai.burst--; ai.fireT = ai.burst > 0 ? W.gapS * 1.3 : R.range(1.2, 2.4) + T.botFireGapS * 0.5;
  } else if (W.drawS) { ai.fireT = R.range(2.2, 3.6); dmg = W.dmg * 0.8; }
  else if (W.id === 'axes') { ai.fireT = R.range(1.2, 2); ai.ammo--; }
  else if (W.kind === 'lob') { ai.fireT = R.range(7, 11); ty = tgt.y; tx += R.range(-2.5, 2.5); tz += R.range(-2.5, 2.5); if (d < 8) return; }
  else ai.fireT = W.reloadS + R.range(0.8, 2.0);
  if (tgt.seat && !W.auto) ai.fireT += T.botFireGapS * 0.5;
  sim.setAct(s, W.id === 'axes' ? A_TOSS : A_SHOOT, 0.4);
  s.shieldT = 0;
  sim.shoot(s, W.idx, s.x + fx(s.yaw) * 0.6, s.y + 1.5, s.z + fz(s.yaw) * 0.6, tx, ty, tz, { spread, dmg });
}

function botGadget(sim, s, c, tgt) {
  const R = sim.R;
  if (R() > 0.5) { s.gadT = 1; return; }
  switch (c.gadget) {
    case 'satchel': {
      let hurtN = 0; sim.near(s.x, s.z, 6, o => { if (o.team === s.team && o.st === ALIVE && o.hp < o.maxHp * 0.7) hurtN += o.seat ? 2 : 1; });
      if (hurtN >= 2) { sim.useGadget(s, s.x, s.y, s.z, s.yaw); sim.setAct(s, A_CAST, 0.5); } else s.gadT = 2;
      break;
    }
    case 'supply':
      if (tgt && Math.hypot(tgt.x - s.x, tgt.z - s.z) > 15) {
        const yaw = yawTo(tgt.x - s.x, tgt.z - s.z), x = s.x + fx(yaw) * 1.8, z = s.z + fz(yaw) * 1.8;
        if (!sim.gads.some(g => g.k === 1 && Math.hypot(g.x - x, g.z - z) < 8) && ground(x, z) > WATER) { sim.useGadget(s, x, s.y, z, yaw); sim.setAct(s, A_CAST, 0.5); break; }
      }
      s.gadT = 3; break;
    case 'mark': {
      const horns = sim.horns ||= [0, 0];
      if (tgt && sim.clock > horns[s.team]) { horns[s.team] = sim.clock + 40; sim.useGadget(s, s.x, s.y, s.z, s.yaw); s.gadT *= 2; sim.setAct(s, A_CAST, 0.6); } else s.gadT = 5; break;
    }
    case 'keg': {
      const v = s.ai.vtgt >= 0 ? sim.vehs[s.ai.vtgt] : null;
      if (v && Math.hypot(v.x - s.x, v.z - s.z) < 10) { sim.useGadget(s, s.x, s.y, s.z, s.yaw); sim.setAct(s, A_CAST, 0.5); } else s.gadT = 3;
      break;
    }
  }
}

// ------------------------------------------------------------ crews
function crewTarget(sim, v, range, preferVeh) {
  let best = null, bd = 1e9;
  for (const o of sim.vehs) if (o.alive && o.team !== v.team && o.driver >= 0) {
    const d = Math.hypot(o.x - v.x, o.z - v.z) * (preferVeh ? 0.5 : 1.5);
    if (d < range && d < bd && (VEHICLES[v.type].id === 'mangonel' || sim.world.sees(v.x, v.y + 3.5, v.z, o.x, o.y + 2, o.z))) { bd = d; best = o; }
  }
  if (best && preferVeh) return { x: best.x, y: best.y + 1, z: best.z, veh: best };
  let man = null; bd = range * range;
  const arty = VEHICLES[v.type].id === 'mangonel';
  let checks = 0;
  for (let i = 0; i < sim.men.length; i++) {
    const o = sim.men[(i + ((sim.t * 7) | 0)) % sim.men.length];
    if (o.team === v.team || o.st !== ALIVE || o.veh >= 0) continue;
    const dd = (o.x - v.x) ** 2 + (o.z - v.z) ** 2;
    if (dd < bd && (!arty || dd > 900)) {
      if (!arty && VEHICLES[v.type].id !== 'horse') { if (checks++ > 4) break; if (!sim.world.sees(v.x, v.y + 3.6, v.z, o.x, o.y + 1.2, o.z)) continue; }
      if (Math.abs(o.x - BASES[o.team].x) < 30 && Math.abs(o.z) < 30) continue;
      bd = dd; man = o;
    }
  }
  return man ? { x: man.x, y: man.y + 0.8, z: man.z, man } : best ? { x: best.x, y: best.y + 1, z: best.z, veh: best } : null;
}

export function stepBotVehicle(sim, v, d, dt) {
  const V = VEHICLES[v.type], ai = v.ai, R = sim.R, q = sim.squads[d.squad];
  ai.scanT = (ai.scanT || 0) - dt; ai.age = (ai.age || 0) + dt;
  if (q.goal !== ai.goal && !ai.lock) ai.goal = q.goal;
  const P = POINTS[ai.goal];
  if (ai.scanT <= 0) {
    ai.scanT = 0.7 + R() * 0.4;
    const range = V.id === 'horse' ? 45 : V.id === 'ram' ? 85 : V.id === 'mangonel' ? (Math.abs(v.x) > 125 ? 60 : 130) : 90;
    const t = crewTarget(sim, v, range, V.id === 'ram' || V.id === 'mangonel');
    ai.tm = t?.man || null; ai.tv = t?.veh || null;
  }
  let tm = ai.tm && ai.tm.st === ALIVE ? ai.tm : null, tv = ai.tv && ai.tv.alive ? ai.tv : null;
  const tg = tv || tm;

  if (V.air) return flyBot(sim, v, d, V, tg, P, dt);

  let gx = P.x, gz = P.z, want = V.speed * 0.8, direct = false;
  const dP = Math.hypot(P.x - v.x, P.z - v.z), dT = tg ? Math.hypot(tg.x - v.x, tg.z - v.z) : 1e9;
  if (V.id === 'horse') {
    if (ai.overT > 0) { ai.overT -= dt; gx = v.x + fx(v.yaw) * 20; gz = v.z + fz(v.yaw) * 20; direct = true; want = V.speed; }
    else if (tm) {
      gx = tm.x; gz = tm.z; direct = dT < 30; want = V.speed;
      v.tyaw = v.yaw;
      if (dT < 4.5 && v.fireT <= 0) { v.fireT = 1.2; v.actN = (v.actN + 1) & 3; sim.hurt(tm, WEAPONS[WID.lance].dmg, d, WID.lance, 0, fx(v.yaw), fz(v.yaw)); }
      if (dT < 3) ai.overT = 1.6;
    } else if (dP < 25) { ai.orbit = (ai.orbit || 0) + dt * 0.25; gx = P.x + Math.cos(ai.orbit) * 30; gz = P.z + Math.sin(ai.orbit) * 30; direct = true; want = V.speed * 0.6; }
    v.tyaw = turnTo(v.tyaw, v.yaw, 5 * dt);
  } else if (V.id === 'ram') {
    if (tg) {
      const ty = yawTo(tg.x - v.x, tg.z - v.z);
      v.tyaw = wrap(turnTo(v.tyaw, ty, 1.8 * dt));
      if (dT < 40) want = dT < 18 && tm ? V.speed * 0.7 : 0;
      if (dT < 18 && tm) { gx = tm.x; gz = tm.z; direct = true; }
      if (v.fireT <= 0 && Math.abs(wrap(ty - v.tyaw)) < 0.12) {
        v.fireT = WEAPONS[WID.ballista].gapS * 1.5 + R(); v.actN = (v.actN + 1) & 3;
        const e = tv ? 1 : 1.5;
        sim.shoot(d, WID.ballista, v.x + fx(v.tyaw) * 2.5, v.y + 3.6, v.z + fz(v.tyaw) * 2.5, tg.x + R.range(-e, e), tg.y + (tv ? 1.2 : 0.3), tg.z + R.range(-e, e));
      }
    } else { v.tyaw = wrap(turnTo(v.tyaw, v.yaw, dt)); if (dP < 16) want = 0; }
  } else { // mangonel
    v.tyaw = v.yaw;
    if (tg && dT > 30) {
      want = 0; gx = tg.x; gz = tg.z; direct = true; ai.aimOnly = true;
      const ty = yawTo(tg.x - v.x, tg.z - v.z);
      if (v.fireT <= 0 && Math.abs(wrap(ty - v.yaw)) < 0.3) {
        v.fireT = WEAPONS[WID.boulder].gapS * 1.8 + R() * 2; v.actN = (v.actN + 1) & 3;
        sim.shoot(d, WID.boulder, v.x, v.y + 4, v.z, tg.x + R.range(-4, 4), ground(tg.x, tg.z), tg.z + R.range(-4, 4));
      }
    } else { ai.aimOnly = false; if (dP < 55) want = 0; }
  }

  let hx, hz;
  if (direct) { hx = gx - v.x; hz = gz - v.z; }
  else if (want > 0 && sim.nav.dir(sim.nav.field(ai.goal), v.x, v.z, dir)) {
    // look further down the field for a steadier heading
    let lx = v.x, lz = v.z; const D = sim.nav.field(ai.goal);
    for (let i = 0; i < 4; i++) { if (!sim.nav.dir(D, lx, lz, dir)) break; lx += dir.x * 3; lz += dir.z * 3; }
    hx = lx - v.x; hz = lz - v.z;
  } else { hx = gx - v.x; hz = gz - v.z; if (!direct && dP < 20) want = 0; }

  if (ai.revT > 0) { ai.revT -= dt; want = -V.rev; }
  const err = wrap(yawTo(hx, hz) - v.yaw);
  if (want > 0 || ai.aimOnly) v.yaw = wrap(v.yaw + clamp(err, -V.turn * dt, V.turn * dt) * (V.id === 'horse' ? 1.2 : 1));
  else if (want < 0) v.yaw = wrap(v.yaw - V.turn * 0.6 * dt);
  if (want > 0 && Math.abs(err) > 1.2) want *= V.id === 'horse' ? 0.5 : 0.15;
  if (v.y < WATER - 0.4 && want > 0) want *= 0.6;
  v.speed = approach(v.speed, want, V.accel * 1.5 * dt);
  driveGround(sim.world, v, V, dt);
  // stuck?
  ai.chk = (ai.chk || 0) + dt;
  if (ai.chk > 2) {
    const moved = Math.hypot(v.x - (ai.cx ?? 0), v.z - (ai.cz ?? 0));
    if (want > 1 && moved < 1.5) { ai.revT = 1.3; ai.stuckN = (ai.stuckN || 0) + 1; if (ai.stuckN > 5) { ai.stuckN = 0; ai.wait = 30; d.ai.noVeh = sim.t + 60; sim.leaveVehicle(d); } }
    else if (moved > 4) ai.stuckN = 0;
    ai.chk = 0; ai.cx = v.x; ai.cz = v.z;
  }
}

// Shared ground locomotion. Returns the obstacle hit, if any.
export function driveGround(world, v, V, dt) {
  const nx = v.x + fx(v.yaw) * v.speed * dt, nz = v.z + fz(v.yaw) * v.speed * dt;
  const o = { x: nx, y: v.y, z: nz };
  let hit = null;
  const r = V.radius * 0.75;
  if (V.crush) {
    // breakables give way; only bedrock and trunks stop a ram
    world.query(nx - r, nz - r, nx + r, nz + r, p => {
      if (p.y1 <= v.y + 0.8 || p.y0 >= v.y + 2.5) return;
      if (p.id !== undefined && isFinite(p.hp)) { hit = hit || p; return; }
      if (p.gad) return;
      const cx = clamp(o.x, p.x0, p.x1), cz = clamp(o.z, p.z0, p.z1), dx = o.x - cx, dz = o.z - cz, dd = Math.hypot(dx, dz);
      if (dd < r && dd > 1e-5) { o.x += dx / dd * (r - dd); o.z += dz / dd * (r - dd); }
    });
    if (hit) v.speed *= Math.exp(-3 * dt);
    o.x = clamp(o.x, -BX, BX); o.z = clamp(o.z, -BZ, BZ);
  } else {
    hit = world.collide(o, r, 2, 0.8);
    if (hit) { const moved = Math.hypot(o.x - v.x, o.z - v.z), tried = Math.abs(v.speed * dt); if (tried > 0 && moved < tried * 0.5) v.speed *= Math.exp(-6 * dt); }
  }
  v.x = o.x; v.z = o.z;
  const g = ground(v.x, v.z);
  v.y += (g - v.y) * Math.min(1, dt * 12);
  if (Math.abs(g - v.y) > 2) v.y = g;
  return hit;
}

function flyBot(sim, v, d, V, tg, P, dt) {
  const ai = v.ai, R = sim.R;
  ai.orbit = (ai.orbit ?? R() * 6) + dt * 0.22;
  let gx = P.x + Math.cos(ai.orbit) * 45, gz = P.z + Math.sin(ai.orbit) * 45, alt = 30;
  ai.cool = (ai.cool || 0) - dt;
  if (tg && ai.cool <= 0) {
    gx = tg.x; gz = tg.z; alt = 20;
    const dT = Math.hypot(gx - v.x, gz - v.z);
    if (dT < 8) ai.cool = 5;
  }
  gx = clamp(gx, -BX + 15, BX - 15); gz = clamp(gz, -BZ + 15, BZ - 15);
  const err = wrap(yawTo(gx - v.x, gz - v.z) - v.yaw);
  v.yaw = wrap(v.yaw + clamp(err, -V.turn * 0.7 * dt, V.turn * 0.7 * dt));
  v.tyaw = v.yaw;
  v.speed = approach(v.speed, V.speed * 0.7, V.accel * dt);
  v.x = clamp(v.x + fx(v.yaw) * v.speed * dt, -BX, BX); v.z = clamp(v.z + fz(v.yaw) * v.speed * dt, -BZ, BZ);
  const ty = Math.max(ground(v.x, v.z), 0) + alt, climb = clamp((ty - v.y) * 0.8, -6, 7);
  v.y += climb * dt; v.pitch = climb * 0.04;
  if (tg) {
    const dx = tg.x - v.x, dz = tg.z - v.z, dT = Math.hypot(dx, dz), off = Math.abs(wrap(yawTo(dx, dz) - v.yaw));
    if (dT < 75 && dT > 12 && off < 0.6 && v.fireT <= 0) {
      ai.burst = (ai.burst || 0) + 1; v.fireT = ai.burst % 8 === 0 ? 2.5 : 0.16; v.actN = (v.actN + 1) & 3;
      sim.shoot(d, WID.skybolts, v.x + fx(v.yaw) * 3, v.y, v.z + fz(v.yaw) * 3, tg.x, tg.y + 1, tg.z, { spread: 1.8 });
    }
    const lead = v.speed * Math.sqrt(2 * Math.max(1, v.y - tg.y) / 14) * 0.5;
    if (Math.hypot(tg.x - (v.x + fx(v.yaw) * lead), tg.z - (v.z + fz(v.yaw) * lead)) < 10 && v.fire2T <= 0) {
      v.fire2T = 4; v.act2N = (v.act2N + 1) & 3;
      const p = sim.shoot(d, WID.skyfire, v.x, v.y - 1, v.z, v.x, 0, v.z);
      p.vx = fx(v.yaw) * v.speed * 0.5; p.vz = fz(v.yaw) * v.speed * 0.5;
      const e = sim.events[sim.events.length - 1]; e.vx = p.vx; e.vz = p.vz;
    }
  }
}
