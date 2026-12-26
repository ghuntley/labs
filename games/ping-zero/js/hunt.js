import { T, TAU, bearing, clamp, cooldown, delta, distance } from './tuning.js';

const point = ([x, y, angle = 0]) => ({ x, y, angle, echo: 0 });
const stations = [[172, -167], [-225, -183], [293, 58], [-248, 105], [20, 298]];
const submarine = (x, y, angle) => ({ x, y, angle, vx: 0, vy: 0, hull: 100, echo: 0, tick: 0 });
const silent = () => {};

function patrol(i) {
  const [x, y] = stations[i];
  return { ...submarine(x, y, i), i, hunt: 0, evade: 0, wind: 0, reload: 0,
    ping: T.firstPingSec + i * T.pingStaggerSec, respawn: 0, target: { x, y } };
}

function move(sub, angle, speed, dt) {
  sub.vx = Math.cos(angle) * speed;
  sub.vy = Math.sin(angle) * speed;
  sub.x += sub.vx * dt;
  sub.y += sub.vy * dt;
}

// Wrecks are capsules. Project onto the keel before testing either end cap.
function keel(w, p) {
  const u = clamp((p.x - w.x) * w.dx + (p.y - w.y) * w.dy, -w.half, w.half);
  return { x: w.x + w.dx * u, y: w.y + w.dy * u };
}

function navigate(sub, wrecks) {
  for (const w of wrecks) {
    const k = keel(w, sub), min = T.wreckRadiusPx + T.hullRadiusPx;
    if (distance(sub, k) >= min) continue;
    const a = bearing(k, sub);
    sub.x = k.x + Math.cos(a) * min;
    sub.y = k.y + Math.sin(a) * min;
    w.echo = Math.max(w.echo, 2);
  }
  const scale = Math.max(1, Math.hypot(sub.x, sub.y) / (T.radiusPx - T.hullRadiusPx));
  sub.x /= scale;
  sub.y /= scale;
}

function lead(from, to, speed, fraction) {
  const t = distance(from, to) / speed * fraction;
  return Math.atan2(to.y + to.vy * t - from.y, to.x + to.vx * t - from.x);
}

export class Hunt {
  constructor(sound = silent, broadcast = silent) {
    this.sound = sound;
    this.broadcast = broadcast;
    const a = Math.random() * TAU;
    this.sub = submarine(Math.cos(a) * T.launchRadiusPx, Math.sin(a) * T.launchRadiusPx, -Math.PI / 4);
    this.patrols = stations.map((_, i) => patrol(i));
    this.peers = new Map();
    this.wrecks = [[-118, -110, -0.53], [215, -34, 0.93], [-120, 198, 0.42],
      [151, 233, -0.85], [-304, -13, 1.36], [12, -296, 0.21]].map((p, i) => ({
      ...point(p), dx: Math.cos(p[2]), dy: Math.sin(p[2]), half: i % 2 ? 22 : 31, opened: false,
    }));
    this.vents = [[-184, 23], [80, 145], [281, -155], [-109, -280]].map(point);
    this.boxes = [[85, -87], [214, 139], [-242, 196], [-65, -204]].map(point);
    this.waves = [];
    this.shots = [];
    this.effects = [];
    this.orders = new Map();
    this.cool = { ping: 0, fire: 0, boost: 0 };
    this.time = this.stop = this.trauma = this.noise = this.dash = this.mercy = 0;
    this.score = this.kills = this.salvage = this.chain = this.chainLeft = 0;
    this.pingSeq = this.shot = this.by = this.hit = 0;
    this.pingAt = this.flashAt = this.refusedAt = -Infinity;
    this.nextAttack = T.patrolGraceSec;
    this.nextTick = this.noticeUntil = 0;
    this.assist = true;
  }

  get speed() { return Math.hypot(this.sub.vx, this.sub.vy); }
  get contacts() { return [...this.patrols, ...this.peers.values()]; }
  masked(p) { return this.vents.some(v => distance(p, v) < T.ventRadiusPx); }
  tell(text, duration = T.feedbackSec) {
    this.notice = text;
    this.noticeUntil = this.time + duration;
  }

  // One intent per verb: a simultaneous ping and boost must both survive.
  order(verb, angle) {
    if (!this.sub.hull) return;
    const windowSec = T.inputBufferMs / 1000;
    if (this.cool[verb] > windowSec) {
      if (this.time - this.refusedAt > T.refusalSec) {
        this.sound('empty');
        this.refusedAt = this.time;
        this.tell(`${verb.toUpperCase()} · ${this.cool[verb].toFixed(1)} s`, T.refusalSec * 2);
      }
      return;
    }
    this.orders.set(verb, { angle, expires: this.time + windowSec });
  }

  lock(angle, coneDeg) {
    if (!this.assist) return null;
    let target = null, best = Infinity;
    for (const p of this.contacts) {
      if (!p.hull || p.echo <= 0) continue;
      const diff = Math.abs(delta(bearing(this.sub, p) - angle)), d = distance(this.sub, p);
      if (diff > coneDeg * Math.PI / 180 || d > T.torpedoSpeedPxPerSec * T.torpedoLifeSec) continue;
      const cost = diff + d / T.radiusPx * 0.11;
      if (cost < best) { target = p; best = cost; }
    }
    return target;
  }

  pulse(origin, own, age = 0) {
    this.waves.push({ x: origin.x, y: origin.y, source: origin, radius: age * T.pingSpeedPxPerSec, own, seen: new Set() });
    if (own) {
      this.pingAt = this.time;
      this.pingSeq++;
      this.noise = T.pingNoiseSec;
      this.sound('ping');
    } else {
      origin.echo = T.echoSec;
      this.sound('contact');
    }
  }

  fire(angle) {
    const s = this.sub, aim = angle ?? s.angle;
    const target = this.lock(aim, angle == null ? T.lockConeDeg : T.tapConeDeg);
    const a = target ? lead(s, target, T.torpedoSpeedPxPerSec, T.leadFraction) : aim;
    if (target) this.sound('lock');
    this.noise = Math.max(this.noise, T.fireNoiseSec);
    const shot = { x: s.x, y: s.y, vx: Math.cos(a) * T.torpedoSpeedPxPerSec,
      vy: Math.sin(a) * T.torpedoSpeedPxPerSec, shot: ++this.shot, own: true, life: T.torpedoLifeSec };
    this.shots.push(shot);
    this.broadcast(shot);
    this.effect(s, 'launch', a);
    this.sound('fire');
  }

  helm(dt, stick) {
    const s = this.sub, throttle = Math.min(1, Math.hypot(stick.x, stick.y));
    const wanted = throttle ? Math.atan2(stick.y, stick.x) : s.angle;
    const turn = delta(wanted - s.angle), maxTurn = T.turnRadPerSec * dt;
    if (this.dash <= 0) s.angle = delta(s.angle + clamp(turn, -maxTurn, maxTurn));
    for (const verb in this.cool) {
      this.cool[verb] = Math.max(0, this.cool[verb] - dt);
      const order = this.orders.get(verb);
      if (!order) continue;
      // Sample the start of this tick, not its end: the cooldown can open
      // between ticks just inside the buffer window.
      if (this.time - dt > order.expires) { this.orders.delete(verb); continue; }
      if (this.cool[verb] > 1e-8) continue;
      this.orders.delete(verb);
      this.cool[verb] = cooldown[verb];
      if (verb === 'ping') this.pulse(s, true);
      if (verb === 'fire') this.fire(order.angle);
      if (verb === 'boost') {
        s.angle = wanted;
        this.dash = T.boostSec;
        this.noise = Math.max(this.noise, T.boostNoiseSec);
        this.effect(s, 'boost', s.angle + Math.PI);
        this.sound('boost');
      }
    }
    if (this.dash > 0) {
      move(s, s.angle, T.boostPxPerSec, dt);
      this.dash = Math.max(0, this.dash - dt);
      if (!this.dash) { s.vx *= 0.3; s.vy *= 0.3; }
    } else {
      const response = !throttle ? T.driftSec : Math.abs(turn) > Math.PI / 2 ? T.reverseSec : T.accelerateSec;
      const k = 1 - Math.exp(-3 * dt / response);
      s.vx += (stick.x * T.cruisePxPerSec - s.vx) * k;
      s.vy += (stick.y * T.cruisePxPerSec - s.vy) * k;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    navigate(s, this.wrecks);
  }

  sonar(dt, contacts) {
    for (const p of [...contacts, ...this.wrecks, ...this.boxes]) p.echo = Math.max(0, p.echo - dt);
    for (const wave of this.waves) {
      wave.radius += dt * T.pingSpeedPxPerSec;
      if (!wave.own) {
        // A silent boat only gives the patrol a fix when its wave actually
        // crosses the hull. Moving into a vent before that instant evades it.
        const p = wave.source, s = this.sub;
        if (p.i != null && p.hull && !wave.seen.has(s) && wave.radius <= T.patrolScanPx && distance(s, wave) <= wave.radius) {
          wave.seen.add(s);
          if (!this.masked(s)) { p.hunt = T.huntSec; p.target = { x: s.x, y: s.y }; }
        }
        continue;
      }
      for (const p of [...contacts, ...this.wrecks, ...this.boxes]) {
        if (wave.seen.has(p) || distance(p, wave) > wave.radius) continue;
        wave.seen.add(p);
        if (p.hull == null) p.echo = T.terrainEchoSec;
        else if (p.hull) {
          p.echo = this.masked(p) ? T.ventEchoSec : T.echoSec;
          this.sound('echo');
        }
      }
    }
    this.waves = this.waves.filter(w => w.radius < T.radiusPx * 2);
    let nearest, range = T.passiveRangePx;
    for (const p of contacts) {
      p.tick = Math.max(0, p.tick - dt);
      if (!p.hull || p.echo || this.masked(p) || Math.hypot(p.vx, p.vy) < T.silentPxPerSec) continue;
      const d = distance(this.sub, p);
      if (d < range) { range = d; nearest = p; }
    }
    if (nearest && this.time > this.nextTick) {
      nearest.tick = T.tickSec;
      this.nextTick = this.time + T.passiveIntervalSec;
      this.sound('tick');
    }
  }

  patrol(p, dt) {
    const s = this.sub, i = p.i;
    if (!p.hull) {
      p.respawn -= dt;
      if (p.respawn <= 0 && distance(s, point(stations[i])) > T.passiveRangePx) Object.assign(p, patrol(i));
      return;
    }
    const d = distance(s, p), masked = this.masked(s);
    p.reload -= dt;
    p.hunt = Math.max(0, p.hunt - dt);
    p.ping -= dt;
    if (p.ping <= 0) { this.pulse(p, false); p.ping = T.patrolPingSec + i * 0.55; }
    // Hunt the last bearing, not a magically updated position in silent water.
    const heard = this.noise > 0 || d < T.closeRangePx ||
      (!masked && d < T.patrolHearingPx * this.speed / T.cruisePxPerSec);
    if (heard && !p.wind) {
      p.hunt = T.huntSec;
      p.target = { x: s.x, y: s.y };
    }
    if (p.wind > 0) {
      p.wind = Math.max(0, p.wind - dt);
      if (!p.wind) {
        this.shots.push({ x: p.x, y: p.y, vx: Math.cos(p.angle) * T.patrolShotPxPerSec,
          vy: Math.sin(p.angle) * T.patrolShotPxPerSec, life: T.patrolRangePx / T.patrolShotPxPerSec + 0.5 });
        p.reload = T.patrolReloadSec;
        this.sound('enemyFire');
      }
      return;
    }
    if (p.hunt && d < T.patrolRangePx && p.reload <= 0 && this.time >= this.nextAttack) {
      p.angle = heard ? lead(p, s, T.patrolShotPxPerSec, T.patrolLeadFraction) : bearing(p, p.target);
      p.wind = T.patrolWarningSec;
      p.echo = T.echoSec;
      p.vx = p.vy = 0;
      this.nextAttack = this.time + T.patrolStaggerSec;
      this.sound('warning');
      return;
    }
    const home = point(stations[i]);
    let angle = p.hunt ? bearing(p, p.target) : bearing(p, home) + 1.17;
    if (p.hunt && distance(p, p.target) < T.circleRangePx) angle += i % 2 ? -1.6 : 1.6;
    const round = this.shots.find(t => t.own && distance(t, p) < T.evadeRangePx);
    if (round && !p.evade && p.hunt && (i % 2 || this.kills >= 5)) {
      p.evade = T.evadeSec;
      p.escape = bearing(round, p) + (i % 2 ? -1.5 : 1.5);
    }
    p.evade = Math.max(0, p.evade - dt);
    if (p.evade) angle = p.escape;
    p.angle = delta(p.angle + delta(angle - p.angle) * (1 - Math.exp(-T.patrolTurnPerSec * dt)));
    move(p, p.angle, T.patrolSpeedPxPerSec * (p.evade ? 1.6 : p.hunt ? 1 : 0.58), dt);
    navigate(p, this.wrecks);
  }

  effect(p, type, angle = 0, text = '') {
    const flash = this.time - this.flashAt >= T.flashIntervalMs / 1000;
    if (flash) this.flashAt = this.time;
    this.effects.push({ x: p.x, y: p.y, type, angle, text, age: 0, flash });
  }
  impact(p, t, fatal, text) {
    this.stop = (fatal ? T.killHitstopMs : T.hitstopMs) / 1000;
    this.trauma = Math.min(1, this.trauma + (fatal ? 0.85 : 0.55));
    this.effect(p, fatal ? 'sunk' : 'hit', Math.atan2(t.vy, t.vx), text);
    this.sound(fatal ? 'sunk' : 'hit', this.chain);
  }
  sink(p, t) {
    this.kills++;
    this.chain = Math.min(T.maxChain, this.chain + 1);
    this.chainLeft = T.chainSec;
    const reward = T.killScore * this.chain;
    this.score = Math.min(T.maxScore, this.score + reward);
    this.impact(p, t, true, `+${reward}${this.chain > 1 ? ' ×' + this.chain : ''}`);
    this.boxes.push({ x: p.x, y: p.y, echo: T.terrainEchoSec });
  }
  damage(t) {
    if (this.mercy > 0 || this.dash > 0 || !this.sub.hull) return;
    const damage = t.seat ? T.rivalDamage : T.patrolDamage;
    this.sub.hull = Math.max(0, this.sub.hull - damage);
    this.mercy = T.mercySec;
    this.by = t.seat ?? 0;
    this.hit = t.shot ?? 0;
    this.impact(this.sub, t, !this.sub.hull, `−${damage}`);
    if (!this.sub.hull) {
      this.cause = this.peers.get(t.seat)?.name ?? 'Patrol torpedo';
      this.orders.clear();
    }
  }
  torpedoes(dt) {
    this.shots = this.shots.filter(t => {
      t.life -= dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.life <= 0 || Math.hypot(t.x, t.y) > T.radiusPx) return false;
      const wreck = this.wrecks.find(w => distance(keel(w, t), t) <= T.wreckRadiusPx);
      if (wreck) {
        wreck.echo = T.terrainEchoSec;
        this.impact(t, t, false);
        if (t.own && !wreck.opened) {
          wreck.opened = true;
          this.boxes.push({ x: t.x, y: t.y, echo: T.terrainEchoSec });
        }
        return false;
      }
      if (!t.own) {
        if (distance(this.sub, t) > T.hullRadiusPx) return true;
        this.damage(t);
        return false;
      }
      const p = this.patrols.find(p => p.hull && distance(p, t) <= T.patrolRadiusPx);
      if (!p) return true; // Live captains confirm hits on their own hulls.
      p.hull = 0;
      p.wind = 0;
      p.respawn = T.respawnSec;
      this.sink(p, t);
      return false;
    });
  }
  collect(dt) {
    this.boxes = this.boxes.filter(box => {
      const d = distance(box, this.sub);
      if (d > T.pullRadiusPx) return true;
      box.echo = T.terrainEchoSec;
      if (d > T.pickupRadiusPx) {
        move(box, bearing(box, this.sub), T.pullSpeedPxPerSec, dt);
        return true;
      }
      this.salvage++;
      this.score = Math.min(T.maxScore, this.score + T.boxScore);
      this.sub.hull = Math.min(100, this.sub.hull + T.repairPoints);
      this.effect(box, 'box', 0, `+${T.boxScore}`);
      this.sound('box', this.chain);
      return false;
    });
  }

  step(dt, stick) {
    this.trauma = Math.max(0, this.trauma - dt * T.traumaDecayPerSec);
    this.effects = this.effects.filter(e => (e.age += dt) < T.feedbackSec);
    if (this.stop > 1e-8) { this.stop = Math.max(0, this.stop - dt); return; }
    if (!this.sub.hull) return;
    this.time += dt;
    this.noise = Math.max(0, this.noise - dt);
    this.mercy = Math.max(0, this.mercy - dt);
    this.chainLeft = Math.max(0, this.chainLeft - dt);
    if (!this.chainLeft) this.chain = 0;
    this.helm(dt, stick);
    this.sonar(dt, this.contacts);
    for (const p of this.patrols) this.patrol(p, dt);
    this.torpedoes(dt);
    if (this.sub.hull) this.collect(dt);
  }
}
