// Driving, riding along and pushing a car.
import { P, FEEL, ease, holding, begin, done, lose, good, bad, actor, keepCam, rr, ring, chevron, track, pips } from './kit.js';
import { clamp, flat, headingTo, wrapAngle, toward, follow, followAngle, offset, turnToward } from '../core/math.js';

const TRAFFIC = ['sedan', 'sedan', 'taxi', 'pickup', 'luxury', 'hybrid', 'suv', 'limo', 'truck'];
const CITY = ['sedan', 'taxi', 'taxi', 'limo', 'luxury', 'suv', 'hybrid', 'sedan'];

function carOf(g, spec) {
  let car = actor(g, spec.car) || g.me?.ride?.host || [...g.things.values()].find(t => t.vehicle);
  if (!car) car = g.car('car', spec.model || 'classic', g.placeDef?.marks?.start ? 'start' : [0, 0, 0]);
  return car;
}
function seatAll(g, car, spec) {
  const list = spec.passengers ? spec.passengers.map(id => actor(g, id)).filter(Boolean) : g.me && !g.me.ride && spec.seat !== false ? [g.me, ...g.party.filter(p => p !== g.me)] : [];
  list.forEach((a, i) => { if (!a.ride) car.seat(a, Math.min(3, i)); });
}

// Traffic along a straight road.
class Traffic {
  constructor(g, road, density, o = {}) { this.g = g; this.road = road; this.density = density; this.cars = []; this.n = 0; this.o = o; this.pool = o.models || (road?.kind === 'city' ? CITY : TRAFFIC); }
  get gap() { return P.driveTrafficGapM * (2.2 / Math.max(2, this.road.lanes.length)) / Math.max(0.2, this.density * 1.3); }
  spawn(z, dir) {
    const g = this.g, lanes = dir < 0 ? this.road.lanes : this.road.oncoming || []; if (!lanes.length) return;
    const x = g.rand.pick(lanes);
    if (this.cars.some(c => Math.abs(c.lane - x) < 1 && Math.abs(c.t.pos[2] - z) < 26)) return;
    // always leave a way through
    const busy = new Set(this.cars.filter(c => c.dir === dir && Math.abs(c.t.pos[2] - z) < 34).map(c => c.home)); busy.add(x);
    if (lanes.length > 1 && busy.size >= lanes.length) return;
    if (this.o.clear?.(x, z)) return;
    const model = g.rand.pick(this.pool), t = g.car('traffic' + this.n++, model, [x, 0, z, dir < 0 ? Math.PI : 0], { solid: false, data: { seed: this.n * 7 + 3, traffic: true }, lights: /night|dusk|dawn/.test(g.lookId) });
    const c = { t, lane: x, home: x, dir, v: (this.o.speed || P.driveTrafficMps) * (0.92 + 0.08 * lanes.indexOf(x) / lanes.length + g.rand() * 0.04), yield: 0, passed: false };
    c.cruise = c.v; this.cars.push(c);
  }
  fill(z, dir = -1) { if (!this.road || !this.density) return; for (let d = 40; d < P.driveSpawnAheadM; d += this.gap) { this.spawn(z + dir * d, dir); if (this.g.rand() < 0.6) this.spawn(z + dir * d, -dir); } this.front = z + dir * P.driveSpawnAheadM; }
  update(dt, me, siren, dir = -1) {
    if (!this.road || !this.density) return;
    while ((this.front - me.pos[2]) * dir < P.driveSpawnAheadM) { this.front += dir * this.gap * this.g.rand.range(0.7, 1.3); this.spawn(this.front, dir); if (this.g.rand() < 0.6) this.spawn(this.front, -dir); }
    for (const c of [...this.cars]) {
      const p = c.t.pos, ahead = (p[2] - me.pos[2]) * dir;
      if (ahead < -60) { c.t.remove(); this.cars.splice(this.cars.indexOf(c), 1); continue; }
      let want = c.cruise, x = c.lane;
      if (siren && c.dir === dir && ahead > -5 && ahead < P.driveSirenRangeM) { x = c.lane + Math.sign(c.lane || 1) * 2.2; want = c.cruise * 0.5; c.yield = 1; }
      for (const o of this.cars) if (o !== c && o.dir === c.dir && Math.abs(o.t.pos[0] - p[0]) < 2) { const d = (o.t.pos[2] - p[2]) * c.dir; if (d > 0 && d < 14) want = Math.min(want, o.v * 0.9); }
      if (c.dir !== dir || ahead < 0) { const d = (me.pos[2] - p[2]) * c.dir; if (c.dir === dir && d > 0 && d < 16 && Math.abs(me.pos[0] - p[0]) < 2.2) want = Math.min(want, Math.max(0, me.speed * 0.9)); }
      c.v = toward(c.v, want, 8 * dt);
      const dx = toward(0, x - p[0], 2.5 * dt); p[0] += dx; p[2] += c.dir * c.v * dt;
      c.t.speed = c.v; c.t.brake = want < c.v - 1; c.t.heading = (c.dir < 0 ? Math.PI : 0) + (c.dir < 0 ? -dx : dx) / Math.max(dt, 1e-3) * 0.03;
    }
  }
  clear() { for (const c of this.cars) c.t.remove(); this.cars = []; }
}

// Overlap of two vehicles on the ground plane. Returns a push-out vector or null.
function overlap(a, b) {
  const dx = a.pos[0] - b.pos[0], dz = a.pos[2] - b.pos[2];
  if (Math.abs(dx) > 20 || Math.abs(dz) > 20) return null;
  const s = Math.sin(b.heading), c = Math.cos(b.heading), lx = dx * c - dz * s, lz = dx * s + dz * c;
  const rel = Math.abs(Math.sin(a.heading - b.heading)), aw = a.size[0] / 2 + (a.size[2] - a.size[0]) / 2 * rel * 0.8, al = a.size[2] / 2 - (a.size[2] - a.size[0]) / 2 * rel * 0.8;
  const ox = aw * 0.9 + b.size[0] / 2 * 0.92 - Math.abs(lx), oz = al * 0.95 + b.size[2] / 2 * 0.95 - Math.abs(lz);
  if (ox <= 0 || oz <= 0) return null;
  const px = ox < oz ? Math.sign(lx || 1) * ox : 0, pz = ox < oz ? 0 : Math.sign(lz || 1) * oz;
  return { x: px * c + pz * s, z: -px * s + pz * c, side: ox < oz };
}

function chaseCam(g, car, top, o = {}) {
  let yaw = car.heading, init = true;
  g.cam.manual((c, dt) => {
    const k = clamp(Math.abs(car.speed) / top);
    yaw = init || !dt ? car.heading : followAngle(yaw, car.heading, P.driveCamLag, dt); init = false;
    const dist = (o.dist || P.driveCamDistM) + k * 1.2 + (g.aspect < 1 ? 2.5 : 0), up = (o.up || P.driveCamHeightM) + (g.aspect < 1 ? 0.8 : 0);
    c.pos = offset(car.pos, yaw, 0, up, -dist); c.look = offset(car.pos, yaw, 0, 1.1, 6);
    c.fov = 58 + (FEEL.speedFov ? k * P.driveFovGain * (g.opts.motion ?? 1) : 0); c.roll = -car.steer * 0.02 * k;
  }, o.blend || 0);
}

export async function drive(g, spec) {
  const car = carOf(g, spec), road = g.placeDef?.road, back = keepCam(g);
  seatAll(g, car, spec);
  const dir = road && Math.cos(car.heading) > 0.5 ? 1 : -1, roadH = dir < 0 ? Math.PI : 0;
  const p0 = [...car.pos], quarry = actor(g, spec.chase), hunter = actor(g, spec.flee);
  const route = spec.route ? spec.route.map(p => [...g.where(p).pos]) : null;
  let dest = spec.to !== undefined ? [...g.where(spec.to).pos] : route ? route[route.length - 1] : road ? [p0[0], 0, p0[2] + dir * (spec.distance || Math.min(P.driveDefaultM, road.length))] : car.at(0, 0, spec.distance || 200);
  if (road) dest[2] = clamp(dest[2], g.placeDef.bounds[2] + 60, g.placeDef.bounds[5] - 60);
  const legs = route ? [...route] : [dest]; if (route && spec.to !== undefined) legs.push(dest);
  let total = 0, prev = p0; for (const l of legs) { total += flat(prev, l); prev = l; } total = Math.max(1, total);
  const top = spec.maxSpeed || (spec.careful ? P.driveTopMps * 0.7 : P.driveTopMps) * (road ? 1 : 0.75);
  const talk = spec.lines ? (typeof spec.lines === 'string' ? g.group(spec.lines) : [...spec.lines]) : [];
  const talkSec = talk.reduce((a, id) => a + g.length(g.lineOf(id)) + 0.4, 0);
  const evs = [...(spec.events || [])].sort((a, b) => a.at - b.at);
  const allowed = spec.bumps ?? (spec.careful ? 3 : 0), limit = spec.limit ? spec.limit * ease(g, spec) : 0;
  const wasSolid = car.solid; car.solid = false; car.sync();
  for (const o of [quarry, hunter]) if (o) { o.solid = false; o.sync(); }
  if (spec.siren) car.siren = spec.siren === 'on';
  const touch = g.input.device === 'touch';
  const end = begin(g, spec, '', touch ? 'Steer with the stick. The car drives itself' : `{move} to drive${spec.siren ? ', {alt} for the siren' : ', {alt} to honk'}`);

  // roadside hazards
  const props = [];
  const addProp = (model, pos, o = {}) => { const t = g.thing('haz' + props.length, { model, at: pos, solid: false, ...o }); const h = { t, hit: false, hard: !!o.hard }; props.push(h); return h; };
  if (road && !g.quick) {
    const n = spec.hazards ?? (spec.traffic === 0 ? 0 : Math.floor(total / 220));
    for (let i = 0; i < n; i++) {
      const z = p0[2] + dir * total * (i + 0.7) / (n + 0.5), lanes = dir < 0 ? road.lanes : road.oncoming, x = g.rand.pick(lanes);
      if (spec.hazard === 'barrier' || (!spec.hazard && i % 2)) addProp('barrier', [x, 0, z, 0], { hard: true });
      for (let k = 0; k < 4; k++) addProp(spec.hazard && spec.hazard !== 'barrier' ? spec.hazard : 'cone', [x + (k % 2 ? 0.8 : -0.8), 0, z - dir * (4 + k * 3)]);
    }
  }
  for (const o of spec.obstacles || []) addProp(o.model || 'cone', g.where(o.at).pos, o);
  const traffic = new Traffic(g, road, g.quick ? 0 : spec.traffic ?? (road ? 0.5 : 0), { models: spec.models, speed: Math.min(P.driveTrafficMps, top * 0.5), clear: (x, z) => Math.sign(x) === -dir && props.some(h => Math.abs(h.t.pos[2] - z) < 45) });
  traffic.fill(p0[2], dir);
  if (quarry && road && flat(quarry.pos, car.pos) < 5) quarry.place([car.pos[0], 0, car.pos[2] + dir * P.driveChaseGapM, roadH]);
  if (hunter && flat(hunter.pos, car.pos) < 5) hunter.place(car.at(0, 0, -25), car.heading);

  if (spec.cam !== false) chaseCam(g, car, top);
  g.sound('engine_start', { vol: 0.6 });
  let pending = 0, talkAt = 0.6;
  const fire = (e, s) => { pending++; g.side(async () => { try { await e.run(g, s); } finally { pending--; } }); };

  const r = await g.minigame({
    kind: 'drive', car, buttons: ['alt', 'back'], labels: { alt: spec.siren ? 'Siren' : 'Horn', back: 'Brake' }, tap: false,
    state: { u: 0, bumps: 0, near: 0, grace: 0, leg: 0, vx: 0, vz: 0, car, left: limit, boost: 0, covered: 0, auto: touch || !!spec.cruise, msg: '', msgT: 0, hold: false },
    step(s, dt, g, inp) {
      s.grace -= dt; s.msgT -= dt; s.boost -= dt;
      const goal = legs[s.leg];
      // ---- pedals and wheel
      let gas = inp.y, steer = inp.x;
      if (inp.device === 'touch' || s.auto) gas = inp.y < -0.4 ? -1 : Math.max(gas, s.hold ? 0 : 0.85);
      if (inp.held.use && !g.auto) gas = 1;
      const brake = inp.held.back || gas < -0.1;
      if (inp.take('alt')) { if (spec.siren) { car.siren = !car.siren; g.sound('siren_whoop'); } else { g.sound('horn'); for (const c of traffic.cars) if (c.dir === dir && Math.abs(c.t.pos[2] - car.pos[2]) < 40) c.lane = c.home + (c.home > car.pos[0] ? 0.8 : -0.8); } spec.onHorn?.(g, s); }
      // stretch the road a little while passengers are still talking
      const talking = (talk.length || g.line) && !g.quick && s.u > 0.7 && !limit;
      const cap = (s.cap || top) * (talking && road ? 0.75 : 1) * (s.boost > 0 ? 1.12 : 1);
      if (g.cine || g.ui.menu) { gas = 0; steer = 0; }
      if (s.hold) car.speed = toward(car.speed, 0, P.driveBrake * dt);
      else if (brake) car.speed = toward(car.speed, inp.held.back ? 0 : -P.driveReverseMps, P.driveBrake * dt);
      else if (gas > 0.05) car.speed = car.speed > cap * gas ? toward(car.speed, cap * gas, 6 * dt) : toward(car.speed, cap * gas, P.driveAccel * (1.25 - 0.7 * clamp(car.speed / top)) * dt * (car.speed < 0 ? 3 : 1));
      else if (!g.cine && !g.ui.menu) car.speed = toward(car.speed, 0, P.driveCoast * dt);
      car.brake = brake && car.speed > 1;
      car.steer = follow(car.steer, -steer, P.driveSteerRate * (steer ? 1 : 1.4), dt);
      const sp = Math.abs(car.speed), k = clamp(sp / 6) * (1 - 0.55 * clamp(sp / 40));
      const drift = inp.held.back && Math.abs(steer) > 0.3 && sp > 10;
      car.heading += car.steer * P.driveTurn * k * (drift ? 1.35 : 1) * Math.sign(car.speed || 1) * dt * (road ? 0.6 : 1);
      if (road && FEEL.laneAssist && !s.free) {
        const off = wrapAngle(car.heading - roadH);
        if (Math.abs(steer) < 0.15) car.heading -= off * Math.min(1, P.driveLaneAssist * 1.5 * dt);
        if (Math.abs(off) > 0.6) car.heading = roadH + clamp(off, -0.6, 0.6);
      }
      const fx = Math.sin(car.heading) * car.speed, fz = Math.cos(car.heading) * car.speed, grip = 1 - Math.exp(-(drift ? P.driveDriftGrip : P.driveGrip * 2) * dt);
      s.vx += (fx - s.vx) * grip; s.vz += (fz - s.vz) * grip;
      if (drift && (s.skid = (s.skid || 0) - dt) <= 0) { s.skid = 0.5; g.sound('skid', { vol: 0.5 }); g.effect('skid', { pos: car.at(0, 0, -1.5) }); }
      const warp = g.quick ? 30 : 1;
      if (g.quick) { const d = flat(car.pos, goal), m = Math.min(d, 400 * dt); car.heading = headingTo(car.pos, goal); car.pos = car.at(0, 0, m); car.speed = top; }
      else car.pos = [car.pos[0] + s.vx * dt * warp, car.pos[1], car.pos[2] + s.vz * dt * warp];
      car.roll = follow(car.roll, car.steer * 0.05 * clamp(sp / 25), 6, dt); car.pitch = follow(car.pitch, brake ? 0.02 : gas > 0.1 && sp < top * 0.8 ? -0.012 : 0, 5, dt);

      const bump = (hard, pos) => {
        if (s.grace > 0) return; s.grace = P.driveBumpGraceSec; s.bumps++;
        car.speed *= hard ? 1 - P.driveBumpLoss : 0.8; s.vx *= 0.5; s.vz *= 0.5;
        g.sound(hard ? 'crash' : 'bump'); g.shake(hard ? 0.7 : 0.4); g.effect('sparks', { pos }); if (hard) g.effect('debris', { pos, scale: 0.6 });
        s.msg = allowed ? `Bump ${s.bumps}/${allowed}` : 'Ouch'; s.msgT = 1.2; spec.onBump?.(g, s);
      };
      // ---- edges
      if (road && !s.free) {
        const edge = road.width / 2 + (spec.sidewalk ? road.shoulder : 0.5) - car.size[0] / 2;
        if (Math.abs(car.pos[0]) > edge) { car.pos[0] = Math.sign(car.pos[0]) * edge; car.heading = followAngle(car.heading, roadH, 8, dt); if (sp > 8 && Math.abs(wrapAngle(car.heading - roadH)) > 0.15) bump(false, car.at(0, 0.5, 1.5)); car.speed *= 1 - 0.8 * dt; }
      } else if (!g.quick) {
        for (const f of [1.4, -1.4]) {
          const q = car.at(0, 0, f), o = [...q];
          if (g.world.push(q, car.size[0] / 2, 1.2)) { car.pos[0] += q[0] - o[0]; car.pos[2] += q[2] - o[2]; if (sp > 7) bump(sp > 14, q); else car.speed *= 0.9; }
        }
      }
      // ---- traffic and hazards
      traffic.update(dt, car, car.siren, dir);
      for (const c of traffic.cars) {
        const o = overlap(car, c.t);
        if (o) { car.pos[0] += o.x; car.pos[2] += o.z; if (!o.side && c.dir === dir) c.v = Math.max(c.v, car.speed); bump(!o.side && sp > 12, car.at(0, 0.6, 2)); c.passed = true; c.lane = clamp(c.lane + (c.t.pos[0] > car.pos[0] ? 1 : -1), -road.width / 2, road.width / 2); continue; }
        if (!c.passed && (c.t.pos[2] - car.pos[2]) * dir < 0) {
          c.passed = true; const gapX = Math.abs(c.t.pos[0] - car.pos[0]) - (car.size[0] + c.t.size[0]) / 2;
          if (FEEL.nearMiss && gapX < P.driveNearMissM && sp > 16 && !spec.careful) { s.near++; g.points(P.driveNearMissPts, 'near'); g.sound('whoosh'); s.msg = 'Close shave!'; s.msgT = 1; s.boost = 1.5; if (s.near % 3 === 0) g.emit('feat', { kind: 'near', n: 1 }); }
        }
      }
      for (const h of props) {
        if (h.hit) { if (h.v) { h.t.pos[0] += h.v[0] * dt; h.t.pos[1] = Math.max(0, h.t.pos[1] + h.v[1] * dt); h.t.pos[2] += h.v[2] * dt; h.v[1] -= 18 * dt; h.t.pitch += h.spin * dt; if (h.t.pos[1] <= 0) { h.v = null; h.t.pitch = Math.PI / 2; } } continue; }
        if (g.quick || !overlap(car, h.t)) continue;
        h.hit = true;
        if (h.hard) { bump(true, h.t.at(0, 0.5, 0)); g.effect('splinters', { pos: h.t.pos }); }
        else { g.sound('bonk', { vol: 0.5 }); if (!spec.careful) g.points(10, 'cone'); }
        h.v = [s.vx * 1.1 + g.rand.range(-4, 4), 5 + sp * 0.2, s.vz * 1.15]; h.spin = g.rand.range(6, 12);
        g.emit('knock', { thing: h.t, vel: [...h.v], spin: h.spin, smash: h.hard });
      }
      if (allowed && s.bumps > allowed + (g.easy ? 3 : 0) && (spec.strict || spec.noFail)) return { lost: 'Too many bumps. That car has suffered enough.' };

      // ---- progress
      let rest = flat(car.pos, goal); for (let i = s.leg + 1; i < legs.length; i++) rest += flat(legs[i - 1], legs[i]);
      if (road && !route) rest = Math.max(0, (dest[2] - car.pos[2]) * dir);
      s.u = Math.max(s.u, clamp(1 - rest / total)); s.rest = rest;
      if (s.leg < legs.length - 1 && flat(car.pos, goal) < 14) { s.leg++; g.sound('good'); }
      if (quarry) {
        const lead = flat(quarry.pos, car.pos), want = s.u > 0.85 ? top * 0.45 : clamp(top * 0.8 + (P.driveChaseGapM - lead) * 0.5, top * 0.4, top * 1.05);
        quarry.speed = toward(quarry.speed || top * 0.6, want, 10 * dt);
        if (road) { quarry.heading = roadH; quarry.pos = [follow(quarry.pos[0], road.lanes[Math.floor(s.t / 5) % road.lanes.length] * (dir < 0 ? 1 : -1), 1, dt), 0, quarry.pos[2] + dir * quarry.speed * dt * warp]; }
        else { quarry.heading = turnToward(quarry.heading, headingTo(quarry.pos, goal), 2 * dt); quarry.pos = quarry.at(0, 0, quarry.speed * dt * warp); }
        if (lead > (spec.loseAt || 160) && !g.easy && !g.auto) return { lost: 'You lost them.' };
      }
      if (hunter) {
        // The pursuer hangs back at first, closes over distance, and rams before it can end the chase.
        const lead = flat(hunter.pos, car.pos), pace = P.driveHunterPace / (g.easy ? 1.15 : 1) * (1 - (g.assist || 0) * 0.1);
        s.backed = (s.backed || 0) - dt;
        const chase = s.t < P.driveHunterHeadStartSec || s.backed > 0 ? Math.min(top * 0.5, car.speed * 0.8) : top * (lead > 70 ? 1.0 : lead > 35 ? 0.88 : pace);
        hunter.speed = toward(hunter.speed, chase, 9 * dt);
        hunter.heading = turnToward(hunter.heading, headingTo(hunter.pos, car.pos), 2.5 * dt); hunter.pos = hunter.at(0, 0, hunter.speed * dt);
        if (lead < 5 && s.t > P.driveHunterHeadStartSec && s.backed <= 0 && !g.quick) {
          s.rammed = (s.rammed || 0) + 1; s.backed = 4; s.grace = 0; bump(true, car.at(0, 0.6, -2)); car.speed = Math.max(car.speed, top * 0.65); s.vx = Math.sin(car.heading) * car.speed; s.vz = Math.cos(car.heading) * car.speed; hunter.speed *= 0.4;
          const left = P.driveHunterStrikes - s.rammed;
          if (left <= 0 && !g.easy && !spec.forgiving) return { lost: 'They caught up with you.' };
          if (left > 0 && !g.easy && !spec.forgiving) { s.msg = left === 1 ? 'One more and they have you!' : 'Rammed! Keep moving'; s.msgT = 2; }
        }
      }
      while (evs.length && s.u >= evs[0].at) fire(evs.shift(), s);
      if (talk.length && !g.line && (talkAt -= dt) <= 0 && (s.u > 0.03 || s.t > 2)) {
        const due = 1 - talk.length / (s.lines ||= talk.length);
        if (s.u >= due * 0.75 || s.t > talkSec) { g.say(talk.shift(), { wait: false }); talkAt = 0.5; }
      }
      if (limit) { s.left -= dt; g.ui.timer = { left: Math.max(0, s.left), total: limit, label: '' }; if (s.left <= 0 && !g.quick) return { lost: 'Out of time.' }; }
      const en = Math.round((0.4 + 0.6 * clamp(sp / top)) * 5) / 5; if (en !== s.en) { s.en = en; g.energy(en); }
      spec.onStep?.(g, s, dt);
      if (s.finish || (s.leg === legs.length - 1 && (rest < (spec.r || 12) || s.u > 0.995))) return s;
    },
    bot(s, inp) {
      inp.y = 1; let aim = legs[s.leg];
      if (road && !route) {
        const lanes = hunter ? [...road.lanes, ...(road.oncoming || [])] : dir < 0 ? road.lanes : road.oncoming;
        const all = [...traffic.cars.map(c => c.t), ...props.filter(h => !h.hit).map(h => h.t)];
        const blocked = x => { let m = 200; for (const o of all) { const d = (o.pos[2] - car.pos[2]) * dir - o.size[2] / 2; if (d > -o.size[2] - 4 && d < m && Math.abs(o.pos[0] - x) < 2.8) m = d; } return m; };
        const look = 25 + car.speed * 1.5;
        if (s.lane === undefined || blocked(s.lane) < look) {
          const score = x => Math.min(blocked(x), 120) - Math.abs(x - car.pos[0]) * 3 - all.filter(o => (o.pos[0] - x) * (o.pos[0] - car.pos[0]) < 0 && Math.abs(o.pos[2] - car.pos[2]) < 10).length * 100;
          s.lane = lanes.slice().sort((a, b) => score(b) - score(a))[0];
        }
        aim = [s.lane, 0, car.pos[2] + dir * (10 + car.speed * 0.3)];
        const room = blocked(car.pos[0]);
        // Ease off for traffic, but never sit still: hazards give way.
        const near = traffic.cars.some(c => { const d = (c.t.pos[2] - car.pos[2]) * dir - c.t.size[2] / 2; return d > -c.t.size[2] - 4 && d < 8 && Math.abs(c.t.pos[0] - car.pos[0]) < 2.8; });
        if (near) inp.y = car.speed > (hunter ? 22 : 6) ? -1 : hunter ? 0.6 : 0.3;
        else if (room < 8 + car.speed * 0.5 && !hunter) inp.y = 0.5;
      }
      inp.x = clamp(-wrapAngle(headingTo(car.pos, aim) - car.heading) * 3, -1, 1);
    },
    end() { car.steer = 0; car.roll = car.pitch = 0; car.brake = false; g.ui.timer = null; },
    draw(c, w, h, s, ui) {
      const b = ui.dock('top', Math.min(340, w * 0.8), ui.px * 2.6); ui.panel(b);
      const x0 = b.x + 16, x1 = b.x + b.w - 16, y = b.y + b.h * 0.62;
      rr(c, x0, y - 2, x1 - x0, 4, 2, 'rgba(255,255,255,.2)'); rr(c, x0, y - 2, (x1 - x0) * s.u, 4, 2, ui.ink.gold); ring(c, x0 + (x1 - x0) * s.u, y, 7, '#fff', 2, ui.ink.gold);
      for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#111' : '#fff'; c.fillRect(x1 - 4 + (i % 2) * 5, y - 5 + (i >> 1) * 5, 5, 5); }
      ui.font(0.8, 700); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = ui.ink.text; c.fillText(`${Math.round(Math.abs(car.speed) * 2.237)} mph`, x0, b.y + ui.px * 0.75);
      c.textAlign = 'right'; c.fillStyle = s.msgT > 0 ? ui.ink.gold : ui.ink.dim; c.fillText(s.msgT > 0 ? s.msg : car.siren ? 'Siren on' : `${Math.round(s.rest ?? total)} m`, x1, b.y + ui.px * 0.75);
      if (allowed) pips(c, ui, 'top', Math.max(0, allowed - s.bumps), allowed, ui.ink.cool, 'diamond');
      if (!road || route) { const q = ui.project([legs[s.leg][0], legs[s.leg][1] + 3, legs[s.leg][2]]); if (q) chevron(c, clamp(q[0], 30, w - 30), clamp(q[1], 80, h - 80), 14, Math.PI / 2, ui.ink.gold, 5); }
      if (hunter) { const d = flat(hunter.pos, car.pos); rr(c, x0, b.y + b.h - 5, (x1 - x0) * clamp(1 - d / 60), 3, 1.5, ui.ink.hot); if (d < 25 && s.msgT <= 0) { s.msg = 'Right behind you!'; s.msgT = 0.8; } }
    },
  });
  traffic.clear(); for (const h of props) h.t.remove();
  if (r.lost) { car.speed = 0; end(); return lose(g, spec, r.lost); }
  // coast while anything outstanding plays out
  const room = () => (dir < 0 ? car.pos[2] - g.placeDef.bounds[2] : g.placeDef.bounds[5] - car.pos[2]) > 80;
  const coast = g.every(dt => { car.speed = toward(car.speed, road && !spec.stop && room() && (talk.length || g.line || pending) ? Math.min(14, top) : 0, 8 * dt); if (road) { car.heading = followAngle(car.heading, roadH, 3, dt); } car.pos = car.at(0, 0, car.speed * dt); });
  end();
  for (const e of evs) await e.run(g, r);
  await g.until(() => pending <= 0, 60);
  for (const id of talk) { await g.until(() => !g.line); await g.say(id, { gap: 0.25 }); }
  await g.until(() => !g.line);
  coast();
  if (!spec.rolling) car.speed = 0;
  for (const o of [quarry, hunter]) if (o) { o.speed = 0; o.solid = true; o.sync(); }
  car.solid = wasSolid; car.sync();
  if (spec.siren) car.siren = false;
  if (!g.me?.ride) back();
  const grade = 1 - r.bumps * (spec.careful ? 0.2 : 0.08) + Math.min(0.2, r.near * 0.04) - (spec.careful ? 0 : 0.1);
  return done(g, clamp(grade, 0.3, 1), { bumps: r.bumps, near: r.near, time: r.t });
}

// ---------------------------------------------------------------- ride
const RIDE_CAMS = [
  { rel: [0.5, 1.45, 4.4], at: [0, 1.05, 0], fov: 38 },     // through the windscreen
  { rel: [3.6, 1.3, 0.6], at: [0, 1.0, -0.2], fov: 40 },
  { rel: [0, 2.3, -6.5], at: [0, 1.0, 4], fov: 50 },
  { rel: [-3.4, 1.5, 2.2], at: [0, 1.0, -0.3], fov: 40 },
  { rel: [0.2, 1.75, -2.6], at: [0, 1.1, 6], fov: 55 },
];
export async function ride(g, spec) {
  const car = carOf(g, spec), road = g.placeDef?.road, speed = spec.speed || 20;
  seatAll(g, car, spec);
  const wasSolid = car.solid; car.solid = false; car.sync();
  const dir = Math.cos(car.heading) > 0.5 ? 1 : -1;
  const traffic = new Traffic(g, road, g.quick ? 0 : spec.traffic ?? 0.35, { speed: speed * 0.8, clear: (x, z) => Math.abs(x - car.pos[0]) < 2 });
  traffic.fill(car.pos[2], dir);
  const path = spec.route?.map(p => [...g.where(p).pos]); let leg = 0;
  car.speed = spec.from0 ? 0 : speed;
  const stop = g.every(dt => {
    car.speed = toward(car.speed, spec.live?.speed ?? speed, 6 * dt);
    if (path && leg < path.length) { car.heading = turnToward(car.heading, headingTo(car.pos, path[leg]), 1.5 * dt); if (flat(car.pos, path[leg]) < 6) leg++; }
    car.pos = car.at(0, 0, car.speed * dt);
    // loop long conversations back up the road
    if (road && !path && (dir < 0 ? car.pos[2] < g.placeDef.bounds[2] + 250 : car.pos[2] > g.placeDef.bounds[5] - 150)) { const j = -dir * road.length * 0.6; car.pos[2] += j; traffic.clear(); traffic.fill(car.pos[2], dir); g.cam.cuts++; for (const a of g.actors.values()) if (a.ride) a.jumps++; }
    traffic.update(dt, car, car.siren, dir);
  });
  let shot = spec.cam === 'chase' ? 2 : 0, unCam = () => {};
  const frame = i => { const k = RIDE_CAMS[i % RIDE_CAMS.length]; g.cam.shot({ mount: car, rel: k.rel, relAt: k.at, fov: k.fov, blur: 0.15 }); };
  if (spec.cam !== false) {
    if (spec.cam === 'chase') chaseCam(g, car, 34);
    else { frame(shot); let n = 0; unCam = g.on('line', () => { if (++n % 3 === 0 && g.cam.shotNow?.mount === car) frame(++shot); }); }
  }
  try {
    if (spec.lines) await g.talk(spec.lines, { cam: false });
    if (spec.run) await spec.run(g, car);
    if (spec.sec) await g.wait(g.quick ? 0.05 : spec.sec);
  } finally { stop(); unCam(); traffic.clear(); }
  if (!spec.rolling) car.speed = 0;
  car.solid = wasSolid; car.sync();
  return { won: true, grade: 1 };
}

// ---------------------------------------------------------------- push
export async function push(g, spec) {
  const car = carOf(g, spec), back = keepCam(g);
  const crew = (spec.pushers || g.party).map(id => actor(g, id)).filter(Boolean); if (!crew.length && g.me) crew.push(g.me);
  const dest = spec.to !== undefined ? [...g.where(spec.to).pos] : car.at(0, 0, spec.distance || 25), total = Math.max(1, flat(car.pos, dest)), p0 = [...car.pos];
  const end = begin(g, spec, 'Push the car', 'Press {use} on the heave. Steer with {move}');
  const wasSolid = car.solid; car.solid = false; car.sync();
  const h0 = headingTo(p0, dest); car.heading = h0;
  const slots = crew.map((a, i) => (i === 0 ? [-car.size[0] / 2 - 0.4, 0, 0.2] : [(i % 2 ? 0.5 : -0.5), 0, -car.size[2] / 2 - 0.45]));
  crew.forEach(a => { a.stand(); a.fixed = false; a.setPose('push'); });
  g.cam.chase({ target: car, dist: 7, height: 2, blend: 0.5, yaw: h0 + 0.5 });
  const per = Math.max(1.5, total / (spec.heaves || 10));
  const r = await g.minigame({
    kind: 'push', buttons: ['use'], labels: { use: 'Heave' }, state: { d: 0, v: 0, off: 0, drift: 0.3, beat: 0, hits: 0, miss: 0, used: -1 },
    step(s, dt, g, inp) {
      const B = P.pushBeatSec, ph = s.t / B, i = Math.round(ph), err = Math.abs(ph - i) * B; s.beat = ph;
      const win = P.pushWindowSec * ease(g, spec, s.miss);
      let press = inp.take('use'); if (holding(g) && inp.held.use && err < 0.05) press = true;
      if (press && i > 0) {
        if (err <= win && s.used !== i) { s.used = i; s.hits++; s.v += per * 1.6; g.sound('oof', { vol: 0.5, rate: 0.9 + (i % 3) * 0.1 }); good(g, err < win * 0.4); crew.forEach(a => a.play('shove', { upper: true, sec: 0.5 })); }
        else if (s.used !== i) { s.miss++; bad(g); }
      }
      s.v = toward(s.v, 0, per * 1.3 * dt);
      s.drift = Math.sin(s.t * 0.7) * P.pushDriftRate + 0.15;
      s.off = clamp(s.off + (s.drift * (s.v > 0.2 ? 1 : 0) + inp.x * 1.4) * dt, -1.5, 1.5);
      s.d = Math.min(total, s.d + s.v * dt * (Math.abs(s.off) > 1 ? 0.5 : 1) * (g.quick ? 100 : 1) + (g.quick ? 5 : 0));
      const u = s.d / total, base = [p0[0] + (dest[0] - p0[0]) * u, p0[1], p0[2] + (dest[2] - p0[2]) * u];
      car.pos = offset(base, h0, s.off * (1 - u * u), 0, 0); car.heading = h0 - s.off * 0.08; car.speed = s.v; car.steer = -inp.x * 0.5;
      crew.forEach((a, k) => { a.pos = car.at(...slots[k]); a.heading = car.heading; a.speed = s.v; });
      if (s.d >= total) return s;
    },
    bot(s, inp) { const ph = s.t / P.pushBeatSec; if (Math.abs(ph - Math.round(ph)) < 0.05 && Math.round(ph) > s.used) inp.tap('use'); inp.x = clamp(-s.off * 3, -1, 1); },
    end() { car.speed = 0; car.steer = 0; car.solid = wasSolid; car.sync(); crew.forEach(a => { a.speed = 0; a.setPose('idle'); }); },
    draw(c, w, h, s, ui) {
      track(c, ui, 'Keep it straight', s.off / 3 + 0.5, 0.5 - 1 / 3, 0.5 + 1 / 3, { text: `${Math.round(100 * s.d / total)}%` });
      const b = ui.dock('bottom', 120, 84), f = (s.beat + 0.5) % 1, near = Math.abs(f - 0.5) < 0.12;
      ring(c, b.cx, b.cy, 20, near ? ui.ink.gold : '#fff', 4, near ? 'rgba(242,193,78,.6)' : 'rgba(0,0,0,.4)');
      const k = f < 0.5 ? 1 - f * 2 : 2 - f * 2; ring(c, b.cx, b.cy, 20 + k * 22, ui.ink.gold, 3);
    },
  });
  end(); g.regroup(); back();
  return done(g, 1 - r.miss / Math.max(4, r.hits + r.miss));
}
