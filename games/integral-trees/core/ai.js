// Brains for creatures, warriors and skirmish bots. Each writes the same input a player would.
import { T, W } from './tuning.js';
import { clamp, len, sub, add, madd, scale, norm, dot, cross, dist, fwd, upv, qrot, qinv, qlook, qtoward, perp } from './math.js';

/** Turn toward a point; returns the cosine of the remaining error. */
export function face(sim, b, at, dt, rate = 3) {
  const d = sub(at, b.p), l = len(d); if (l < 1e-3) return 1;
  const n = scale(d, 1 / l);
  let up = b.upHint || sim.w.up;
  if (Math.abs(dot(n, up)) > 0.97) up = upv(b.q);
  qtoward(b.q, qlook(n, up), rate * dt);
  return dot(fwd(b.q), n);
}
/** Push the stick along a world direction. */
export function steer(b, d, k = 1) {
  const l = qrot(qinv(b.q), d);
  b.in.mx = l[0] * k; b.in.my = l[1] * k; b.in.mz = -l[2] * k;
}
export function halt(b) { b.in.mx = b.in.my = b.in.mz = 0; b.in.jet = false; }

/** Direction toward `to` that bends around trunks and other solids. */
export function route(sim, b, to) {
  const w = sim.w, br = b.brain;
  let d = sub(to, b.p); const l = len(d); if (l < 0.5) return [0, 0, 0];
  d = scale(d, 1 / l);
  if (w.inside.length) { const wp = w.path?.(b.p, to); return wp ? norm(sub(wp, b.p)) : d; }
  if (w.trunks) {
    for (const tr of w.trunks) {
      const ox = b.p[0] - tr.x, oz = b.p[2] - tr.z, tx = to[0] - tr.x, tz = to[2] - tr.z;
      const sx = tx - ox, sz = tz - oz, sl2 = sx * sx + sz * sz || 1;
      const t = clamp(-(ox * sx + oz * sz) / sl2, 0, 1);
      const cx = ox + sx * t, cz = oz + sz * t, R = tr.r + b.r + 4;
      if (t > 0 && t < 1 && cx * cx + cz * cz < R * R) {
        const a0 = Math.atan2(oz, ox); let da = Math.atan2(tz, tx) - a0;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const step = Math.sign(da) * Math.min(Math.abs(da), 0.5), rr = Math.max(R + 6, Math.min(Math.hypot(ox, oz), R + 40));
        const frac = Math.min(1, Math.abs(step) / (Math.abs(da) || 1));
        const wp = [tr.x + Math.cos(a0 + step) * rr, b.p[1] + (to[1] - b.p[1]) * frac, tr.z + Math.sin(a0 + step) * rr];
        d = norm(sub(wp, b.p)); break;
      }
    }
  }
  if (!b.ghost) {
    if ((br.avT = (br.avT || 0) - 1) <= 0) {
      br.avT = 8; br.av = null;
      const look = Math.min(l, 10 + len(b.v) * 0.6 + b.r * 2);
      const h = w.ray(b.p, d, look, b.r * 0.5);
      if (h && h.t < l - 3 && h.t > 0) {
        let s = madd(d, h.n, -dot(d, h.n));
        if (len(s) < 0.2) s = br.avSide || (br.avSide = norm(cross(h.n, sim.r.dir())));
        br.av = norm(madd(norm(s), h.n, 0.5));
      }
    }
    if (br.av) d = br.av;
  }
  return d;
}
export function goTo(sim, b, to, k = 1, stop = 2) {
  const l = dist(b.p, to);
  if (l < stop) { halt(b); return true; }
  steer(b, route(sim, b, to), Math.min(k, (l - stop) / 12 + 0.15));
  return false;
}

function pickTarget(sim, b, range) {
  let best = null, bs = 1e9;
  if (b.prey) { const p = sim.get(b.prey); if (p && p.alive) return p; }
  for (const o of sim.bodies) {
    if (!o.alive || !sim.hostile(b, o) || o.hidden || o.noTarget) continue;
    let s = dist(b.p, o.p);
    if (s > range) continue;
    if (o === sim.me) s *= b.team === 0 ? 1 : sim.mode === 'story' ? T.preyBias : 0.6;
    if (o.lure) s *= o.lure;
    if (o.id === b.lastBy) s *= 0.8;
    if (o.id === b.brain.target) s *= 0.8;
    if (o.struct) s *= 2.5;
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}

function takeToken(sim, b, t) {
  const br = b.brain;
  if (!T.on.tokens || t !== sim.me || sim.mode !== 'story' || b.ai === 'boss') return true;
  if (br.token) return true;
  const max = Math.max(1, (t.hp < t.max * 0.35 ? T.tokensHurt : T.tokens) + sim.diff.tokens + (sim.extraTokens || 0));
  if (sim.tokens >= max) return false;
  br.token = true; sim.tokens++; br.tokenT = 3 + sim.r() * 2; return true;
}
function dropToken(sim, b) { if (b.brain.token) { b.brain.token = false; sim.tokens--; } }

/** Fire at t with lead and human-like error. */
export function fireAt(sim, b, t, err = 0.03, wk = b.kit[b.wi]) {
  const w = W[wk]; if (!w || b.cd > 0) return false;
  const at = sim.lead(b.p, b.v, t, w.speed);
  let d = norm(sub(at, b.p));
  const br = b.brain;
  if (t === sim.me && sim.mode === 'story') {
    err *= sim.diff.aim;
    br.first ??= sim.t;
    if (T.on.firstMiss && (!br.fired || sim.t - br.first < T.firstMissS)) { err = Math.max(err, 0.12); }
  }
  br.fired = (br.fired || 0) + 1;
  sim.shoot(b, wk, d, { spread: err });
  b.cd = w.cd * (b.cdMul || 1) * (0.85 + sim.r() * 0.4);
  return true;
}
function onScreen(sim, b, t) { return t !== sim.me || !T.on.offscreen || sim.mode !== 'story' || dot(fwd(t.q), norm(sub(b.p, t.p))) > 0.45; }

function bite(sim, b, t, dmg, reach = 1.5) {
  if (b.meleeCd > 0 || dist(b.p, t.p) > b.r + t.r + reach) return false;
  b.meleeCd = 1.2;
  const d = norm(sub(t.p, b.p));
  sim.ev('bite', { id: b.id, at: t.id, p: [...t.p] });
  sim.damage(t, dmg * (b.dmgMul || 1), b, 'bite'); sim.kick(t, d, 10);
  return true;
}

function sense(sim, b, dt, range) {
  const br = b.brain;
  br.scan = (br.scan || 0) - dt;
  let t = br.target ? sim.get(br.target) : null;
  if (br.scan <= 0 || (br.target && (!t || !t.alive))) {
    br.scan = 0.4 + sim.r() * 0.3;
    t = b.passive ? null : pickTarget(sim, b, b.range || range);
    if ((t?.id || 0) !== br.target) { br.seen = 0; dropToken(sim, b); }
    br.target = t?.id || 0;
    br.los = t ? sim.w.clear(b.p, t.p) : false;
  }
  if (t && !t.alive) t = null;
  if (t) br.seen = br.los ? br.seen + dt : 0;
  br.st -= dt;
  if (br.st <= 0) { br.st = 1 + sim.r() * 1.8; br.strafe = sim.r.dir(); }
  br.cd -= dt;
  if (br.token && (br.tokenT -= dt) <= 0) { dropToken(sim, b); br.rest = 1.2; }
  br.rest = (br.rest || 0) - dt;
  return t;
}

export function think(sim, b, dt) {
  b.in.jet = false; b.in.drift = false;
  const f = BRAINS[b.ai]; if (f) f(sim, b, dt, b.brain);
}

function idleMove(sim, b, dt, br) {
  dropToken(sim, b);
  if (b.follow) {
    const L = sim.get(b.follow);
    if (L && b.hold) { goTo(sim, b, b.hold, 0.6, 0.8); b.speedMul = 1; face(sim, b, L.p, dt, 2.5); return; }
    if (L) {
      const off = b.slot || [6, 2, 4];
      const to = sim.w.free(add(L.p, qrot(L.q, off)), b.r + 0.5), l = dist(b.p, to);
      if (l > 260 && !b.noWarp) { b.p = sim.w.free(madd(L.p, fwd(L.q), -20), 3); b.pp = [...b.p]; }
      if (l > 3) { goTo(sim, b, to, 1, 2); b.in.jet = l > 45; b.speedMul = l > 30 ? 1.6 : 1; face(sim, b, l > 25 ? to : madd(b.p, fwd(L.q), 50), dt, 2.5); }
      else { halt(b); b.speedMul = 1; face(sim, b, l < 12 && len(L.v) < 4 ? L.p : madd(b.p, fwd(L.q), 50), dt, 2); }
      return;
    }
  }
  if (b.dest) {
    if (goTo(sim, b, b.dest, b.pace || 1, b.stop || 3)) { b.arrived = true; if (b.lookAt) face(sim, b, b.lookAt, dt, 2); }
    else face(sim, b, b.lookAt || b.dest, dt, 2.5);
    return;
  }
  if (b.wander) {
    if (!br.wp || dist(b.p, br.wp) < 4 || (br.wpT -= dt) < 0) { br.wp = sim.w.free(madd(br.home, sim.r.dir(), b.wander * (0.4 + sim.r() * 0.6)), b.r + 1); br.wpT = 8; }
    goTo(sim, b, br.wp, 0.5); face(sim, b, br.wp, dt, 1.5); return;
  }
  halt(b);
  if (b.lookAt) face(sim, b, b.lookAt, dt, 2);
}

const BRAINS = {
  idle: idleMove,
  follow: idleMove,
  goto: idleMove,
  flee(sim, b, dt, br) {
    const from = sim.me ? sim.me.p : br.home;
    br.fdir ||= norm(madd(norm(sub(b.p, from)), sim.r.dir(), 0.4));
    const to = madd(b.p, br.fdir, 100);
    goTo(sim, b, to, 1); face(sim, b, to, dt, 2);
    br.t += dt; if (br.t > (b.fleeS || 8)) sim.remove(b);
  },
  drift(sim, b, dt, br) {
    const me = sim.me;
    if (me && b.shy !== false && dist(me.p, b.p) < 30 && (b.hurtT < 3 || b.skittish)) {
      const away = norm(add(norm(sub(b.p, me.p)), br.strafe));
      if ((br.st -= dt) <= 0) { br.st = 1; br.strafe = sim.r.dir(); }
      steer(b, away, 1); face(sim, b, madd(b.p, away, 20), dt, 3); return;
    }
    if (!b.dest && !b.follow && b.wander === undefined) b.wander = 40;
    idleMove(sim, b, dt, br);
  },
  ram(sim, b, dt, br) {
    const t = sense(sim, b, dt, 400);
    if (!t) { halt(b); return; }
    br.t += dt;
    if (b.def.seek) {
      // homes in, then commits to a straight run that can be sidestepped
      const l = dist(b.p, t.p);
      if (!br.lock && l < 14 + b.speed * 0.3) { br.lock = true; br.t = Math.max(br.t, 7); sim.ev('tele', { id: b.id, p: [...b.p], at: t.id }); }
      if (!br.lock) face(sim, b, madd(t.p, t.v, Math.min(0.6, l / 60)), dt, br.t < 0.5 ? 6 : 3);
      b.tele = br.lock ? 0.6 : 0;
    } else if (br.t < 4) { const to = madd(t.p, t.v, 0.3); face(sim, b, to, dt, br.t < 0.5 ? 6 : 1.6); }
    steer(b, fwd(b.q), 1);
    if (bite(sim, b, t, b.def.bite || 8, b.def.seek ? 1.2 : 0.8)) { sim.ev('blast', { p: [...b.p], w: 'spore', r: 3 }); sim.remove(b); }
    else if (br.t > 10) sim.remove(b);
  },
  chase(sim, b, dt, br) {
    const t = sense(sim, b, dt, 300);
    if (!t) return idleMove(sim, b, dt, br);
    const l = dist(b.p, t.p);
    const c = face(sim, b, t.p, dt, 4);
    if (br.state === 'back') {
      b.speedMul = 1;
      steer(b, norm(add(norm(sub(b.p, t.p)), br.strafe)), 0.9);
      if ((br.t -= dt) <= 0) br.state = 'move';
      return;
    }
    if (br.state === 'wind') {
      halt(b); b.tele = 1 - br.t / T.telegraphS;
      if ((br.t -= dt) <= 0) { br.state = 'lunge'; br.t = 0.8; b.tele = 0; const d = norm(sub(madd(t.p, t.v, 0.35), b.p)); b.v = scale(d, sim.w.inside.length ? 28 : Math.max(40, b.speed * 2.4)); b.carry = 0.6; }
      return;
    }
    if (br.state === 'lunge') {
      b.carry = 0.1; halt(b);
      { const sp = len(b.v); if (sp > 1) b.v = scale(norm(madd(scale(b.v, 1 / sp), norm(sub(t.p, b.p)), 1.5 * dt)), sp); }
      if (bite(sim, b, t, b.def.bite || 10, 2) || (br.t -= dt) <= 0) { b.v = scale(b.v, 0.35); b.carry = 0; br.state = 'back'; br.t = 0.8 + sim.r() * 0.6; dropToken(sim, b); br.rest = sim.w.inside.length ? 1.2 : 0.5; }
      return;
    }
    if (b.kit.length && l > 25 && l < 90 && br.los && br.cd <= 0) { fireAt(sim, b, t, 0.05); br.cd = 2.5 + sim.r() * 2; }
    const may = br.rest <= 0 && (l > 40 || takeToken(sim, b, t));
    if (!may) { steer(b, norm(madd(br.strafe, norm(sub(t.p, b.p)), l > 35 ? 1 : -0.3)), 0.7); return; }
    b.speedMul = l > 25 ? 1.4 : 1;
    goTo(sim, b, madd(t.p, br.strafe, Math.min(8, l * 0.15)), 1, 0);
    const tight = sim.w.inside.length > 0;
    if (l < (tight ? 12 : 20) + b.r + t.r && c > 0.7) { br.state = 'wind'; br.t = T.telegraphS * (onScreen(sim, b, t) ? 1 : 1.6); sim.ev('tele', { id: b.id, p: [...b.p], at: t.id }); }
  },
  strafe(sim, b, dt, br) { gunner(sim, b, dt, br, b.keepAt || 38, 260); },
  snipe(sim, b, dt, br) { gunner(sim, b, dt, br, b.keepAt || 85, 300); },
  anchor(sim, b, dt, br) {
    halt(b);
    const t = sense(sim, b, dt, b.range || T.turretRangeM);
    if (!t || b.off) return;
    const c = face(sim, b, sim.lead(b.p, [0, 0, 0], t, W[b.kit[0]].speed), dt, 2.5);
    if (c > 0.95 && br.los && br.seen > 0.5 && br.cd <= 0) fireAt(sim, b, t, b.err ?? 0.03);
  },
  boss(sim, b, dt, br) {
    const t = sense(sim, b, dt, 500);
    if (!t) return idleMove(sim, b, dt, br);
    const l = dist(b.p, t.p), to = norm(sub(t.p, b.p));
    const rage = b.hp < b.max * 0.5 ? 1.3 : 1;
    br.t -= dt;
    switch (br.state) {
      case 'wind': {
        face(sim, b, t.p, dt, 3); steer(b, scale(to, -0.4)); b.tele = 1 - br.t / br.wind;
        if (br.t <= 0) { br.state = 'charge'; br.t = 1.3; b.tele = 0; br.dir = norm(sub(madd(t.p, t.v, 0.4), b.p)); b.meleeCd = 0; sim.ev('roar', { id: b.id, p: [...b.p] }); }
        return;
      }
      case 'charge': {
        const sp = (b.chargeSpeed || Math.max(45, b.speed * 2.2)) * rage;
        b.v = scale(br.dir, sp); b.carry = 0.2; halt(b); face(sim, b, madd(b.p, br.dir, 50), dt, 6);
        for (const o of sim.bodies) if (o.alive && sim.hostile(b, o)) {
          const bulk = o === sim.me && b.def.bulk ? b.def.bulk - b.r : 0;
          if (!bulk) { bite(sim, b, o, b.def.bite || 15, 2); continue; }
          // a great beast strikes from the edge of its body, and only when its run was true
          const to = sub(o.p, b.p), along = dot(to, br.dir);
          if (len(to) < b.def.bulk + o.r + 1.5) { if (len(madd(to, br.dir, -along)) < b.r + o.r + 2) bite(sim, b, o, b.def.bite || 15, bulk + 2); br.t = 0; }
        }
        if (br.t <= 0 || sim.w.sd(b.p) < b.r + 1) { br.state = 'rest'; br.t = 1.6 / rage; b.exposed = 2.5; b.v = scale(b.v, 0.3); }
        return;
      }
      case 'rest': halt(b); b.exposed -= dt; if (br.t <= 0) { br.state = 'move'; br.t = 1.5; } return;
      case 'volley': {
        face(sim, b, t.p, dt, 3); steer(b, br.strafe, 0.3);
        if (br.t <= 0) {
          const wk = b.kit[br.vk % b.kit.length], w = W[wk];
          const d = norm(sub(sim.lead(b.p, b.v, t, w.speed), b.p));
          const n = w.splash ? 1 : 5, side = perp(d);
          for (let i = 0; i < n; i++) sim.shoot(b, wk, norm(madd(d, side, (i - (n - 1) / 2) * 0.07)), { spread: 0.02 });
          br.vk++; br.t = 0.45;
          if (--br.left <= 0) { br.state = 'move'; br.t = 2.2 / rage; }
        }
        return;
      }
      default: {
        face(sim, b, t.p, dt, 2);
        const want = b.keepAt || 45 + b.r;
        const radial = clamp((l - want) / 30, -1, 1);
        const tang = norm(madd(br.strafe, to, -dot(br.strafe, to)));
        if (l > want * 1.6) goTo(sim, b, t.p, 1); else steer(b, madd(scale(tang, 0.7), to, radial), 1);
        if (br.t <= 0 && br.los) {
          br.n = (br.n || 0) + 1;
          if (b.def.bite && (br.n % 2 === 1 || !b.kit.length) && !b.noCharge) { br.state = 'wind'; br.wind = br.t = 1.0 / rage; sim.ev('tele', { id: b.id, p: [...b.p], at: t.id, big: true }); }
          else if (b.kit.length) { br.state = 'volley'; br.left = rage > 1 ? 4 : 3; br.vk = br.n; br.t = 0.5; sim.ev('tele', { id: b.id, p: [...b.p], at: t.id }); }
        }
      }
    }
  },
  bot(sim, b, dt, br) { sim.rules?.bot(sim, b, dt, br); },
};

function gunner(sim, b, dt, br, keep, range) {
  const t = sense(sim, b, dt, range);
  if (!t) return idleMove(sim, b, dt, br);
  b.speedMul = 1;
  if (b.leash && b.follow) { const L = sim.get(b.follow); if (L && dist(L.p, b.p) > b.leash) { br.target = 0; br.scan = 2; return idleMove(sim, b, dt, br); } }
  const l = dist(b.p, t.p), to = norm(sub(t.p, b.p));
  const c = face(sim, b, t.p, dt, 3.5);
  if (!br.los || l > keep * 1.5) { goTo(sim, b, t.p, 1, keep * 0.6); b.in.jet = l > 120; }
  else {
    const radial = clamp((l - keep) / 20, -1, 1);
    const tang = norm(madd(br.strafe, to, -dot(br.strafe, to)));
    steer(b, madd(scale(tang, b.ai === 'snipe' ? 0.3 : 0.8), to, radial), 1);
  }
  if (b.def.bite && l < b.r + t.r + 3) bite(sim, b, t, b.def.bite);
  if (!b.kit.length) { if (b.def.bite) goTo(sim, b, t.p, 1, 0); return; }
  if (br.wind > 0) {
    br.wind -= dt; b.tele = 1 - br.wind / br.windMax;
    if (br.wind <= 0) {
      b.tele = 0; b.cd = 0;
      if (b.kit.length > 1) b.wi = sim.r() < 0.3 ? 1 : 0;
      fireAt(sim, b, t, b.err ?? (b.ai === 'snipe' ? 0.012 : b.team === 0 ? 0.035 : T.foeErr));
      br.cd = W[b.kit[b.wi]].cd * (1 + sim.r()) + (b.team === 0 ? 0.6 : 0.3);
      if (W[b.kit[b.wi]].auto || b.kit[b.wi] === 'edart') br.burst = 4;
    }
    return;
  }
  if (br.burst > 0) { if (fireAt(sim, b, t, 0.04)) br.burst--; return; }
  if (br.cd <= 0 && br.los && br.seen > 0.4 && c > 0.9 && l < 160 && br.rest <= 0 && takeToken(sim, b, t)) {
    br.wind = br.windMax = (b.ai === 'snipe' ? 1.1 : b.team === 0 ? 0.15 : 0.35) + (onScreen(sim, b, t) ? 0 : T.offscreenHoldS);
    if (b.team !== 0) sim.ev('tele', { id: b.id, p: [...b.p], at: t.id, snipe: b.ai === 'snipe' });
  }
}
export { sense, pickTarget, bite };
