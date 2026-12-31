import { T, RIDES, clamp, ease, wrap, dist } from './tuning.js';
import { initial, KEY, tick, act, carOf, JOBS } from './rules.js';
import { Stream, street, floor, contains, separate, entry, toCorner } from './world.js';

export const HOME = { x: 6.95, z: 28.2 };
const labels = {
  bin: 'Tip bin',
  dumpster: 'Raid',
  cooler: 'Ice chest',
  picnic: 'Snatch',
  box: 'Smash',
  cone: 'Kick',
  hedge: 'Crash',
};
const foes = ['Neighbour', 'Yard dog', 'Animal Control', 'Patrol van'];
const approach = (a, b, d) => a + clamp(b - a, -d, d);
function body() {
  return {
    ...HOME,
    y: floor(HOME),
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    speed: 0,
    ride: 0,
    ground: true,
    cut: false,
    grace: T.coyoteTimeMs,
    jump: 0,
    stride: 0,
    lean: 0,
    tail: 0,
    squash: 0,
    reach: 0,
    idle: 0,
    shield: 0,
    lives: 3,
    burst: 0,
    flip: 0,
    trick: false,
    skid: 0,
  };
}
export function jump(p, held, dt, ground) {
  const height = T.jumpHeightM * (p.ride === 2 ? T.hopBoardRatio : 1);
  const launch = (2 * height) / T.apexSec;
  if (p.ground && ground < p.y - T.stepHeightM) p.ground = false;
  if (p.ground) {
    p.grace = T.coyoteTimeMs;
    p.y = ground;
  }
  function launchIfReady() {
    if (p.jump <= 0 || !(p.ground || p.grace > 0) || p.ride > 2) return false;
    p.vy = launch * (held ? 1 : T.cutRatio);
    p.ground = false;
    p.cut = !held;
    p.grace = p.jump = 0;
    p.squash = -T.squashSec;
    return true;
  }
  let event = launchIfReady() ? 'jump' : '';
  if (!p.ground) {
    if (!held && !p.cut && p.vy > 0) {
      p.vy *= T.cutRatio;
      p.cut = true;
    }
    const gravity =
      (launch / T.apexSec) * (p.vy < 0 ? T.fallRatio : held && p.vy < launch * T.hangThresholdRatio ? T.hangGravityRatio : 1);
    p.y += p.vy * dt - (gravity * dt * dt) / 2;
    p.vy = Math.max(-T.terminalMps, p.vy - gravity * dt);
    p.grace = Math.max(0, p.grace - dt * 1000);
    if (p.y <= ground && p.vy <= 0) {
      p.y = ground;
      p.vy = 0;
      p.ground = true;
      p.squash = T.squashSec;
      p.jump = Math.max(0, p.jump - dt * 1000);
      return launchIfReady() ? 'jump' : 'land';
    }
  }
  p.jump = Math.max(0, p.jump - dt * 1000);
  return event;
}

function drive(p, input, dt) {
  const ride = RIDES[p.ride],
    sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw);
  let forward = p.vx * sin - p.vz * cos,
    side = p.vx * cos + p.vz * sin;
  const gas = input.z * (input.z < 0 ? T.reverseRatio : (input.boost ? T.boostRatio : 1) * (p.burst ? T.trickSpeedRatio : 1));
  const brake = p.ride >= 3 && input.held;
  if (brake) forward = approach(forward, 0, dt * T.handbrakeMps2);
  else
    forward = approach(
      forward,
      ride.speedMps * gas,
      ride.accelMps2 * dt * (!gas ? T.coastRatio : forward * gas < 0 ? T.brakeRatio : 1)
    );
  const turn =
    input.x *
    ride.steerRadSec *
    (brake ? T.skidSteerRatio : 1) *
    (forward < -0.3 ? -1 : 1) *
    clamp(Math.abs(forward) / 3, 0.42, 1) *
    dt;
  p.yaw = wrap(p.yaw + turn);
  side = (side - forward * turn) * Math.exp(-ride.gripPerSec * dt * (brake ? T.skidGripRatio : street(p) ? T.wetGripRatio : 1));
  p.skid = brake && Math.abs(side) > 1 ? T.skidSec : Math.max(0, p.skid - dt);
  p.lean += (clamp((-input.x * forward) / 12, -1, 1) - p.lean) * ease(dt, T.tailLagSec);
  p.vx = Math.sin(p.yaw) * forward + Math.cos(p.yaw) * side;
  p.vz = -Math.cos(p.yaw) * forward + Math.sin(p.yaw) * side;
}
function run(p, input, dt) {
  const { x, z, orbit } = input,
    max = input.boost ? T.sprintSpeedMps : T.runSpeedMps;
  const tx = (x * Math.cos(orbit) + z * Math.sin(orbit)) * max,
    tz = (x * Math.sin(orbit) - z * Math.cos(orbit)) * max;
  const rate = !x && !z ? T.stopSec : tx * p.vx + tz * p.vz < 0 ? T.reverseSec : T.startSec;
  const accel = ((max * dt) / rate) * (p.ground ? 1 : T.airControlRatio);
  const blend = Math.min(1, accel / (Math.hypot(tx - p.vx, tz - p.vz) || 1));
  if (p.ground || x || z) {
    p.vx += (tx - p.vx) * blend;
    p.vz += (tz - p.vz) * blend;
  } else {
    p.vx *= Math.exp(-dt / T.carrySec);
    p.vz *= Math.exp(-dt / T.carrySec);
  }
  const delta = x || z ? wrap(Math.atan2(tx, -tz) - p.yaw) : 0;
  p.yaw = wrap(p.yaw + delta * ease(dt, 1 / T.turnRatePerSec));
  p.lean += (clamp(-delta, -1, 1) - p.lean) * ease(dt, T.tailLagSec);
}

export class Game {
  seat = 1;
  peers = new Map();
  enemies = [];
  tipped = new Map();
  now = 0;
  time = 0;
  orbit = 0;
  seen = false;
  hidden = '';
  horn = 0;
  spawn = 0;
  trauma = 0;
  reveal = 0;
  progress = { tips: 0, rides: 0, hops: 0, horns: 0, busted: 0, best: 0, bank: 0, meals: 0 };
  constructor(seed, fx = () => {}) {
    this.fx = fx;
    this.world = initial(seed);
    this.p = body();
    this.prev = { ...this.p };
    this.stream = new Stream(seed);
    this.stream.update(this.p);
    this.context();
  }
  clearInput() {
    this.p.jump = this.p.grace = 0;
    this.queue = null;
  }
  press(action) {
    if (action === 'jump') this.p.jump = T.jumpBufferMs;
    else if (action === 'honk') {
      if (this.horn > 0) return;
      this.horn = T.honkDelaySec;
      this.progress.horns++;
      this.p.reach = T.reachSec;
      this.command(KEY.honk);
      this.fx('honk', this.p);
    } else this.queue = { action, until: this.now + T.actionBufferMs };
  }
  // Single application path for predictive and confirmed transitions. The room
  // replaces the entire bounded ledger. An old snapshot never replays rewards.
  adopt(world, seat, now, baseline) {
    this.seat = seat;
    this.now = now;
    if (world.seed !== this.world.seed) {
      this.stream.reset(world.seed);
      this.stream.update(this.p);
      this.enemies.length = 0;
      for (const wall of this.stream.solids) separate(this.p, wall, T.radiusM);
    }
    if (!baseline) {
      for (const [id] of world.tips)
        if (!this.tipped.has(id)) {
          const obj = this.stream.objects.find((o) => o.id === id);
          if (obj && dist(obj, this.p) < 25) this.fx('scatter', obj);
        }
      if (world.jobs > this.world.jobs) this.fx('passed', world.lastPay);
      if (world.job?.stage !== this.world.job?.stage && world.job) this.fx('job', world.job);
    }
    this.world = world;
    this.tipped = new Map(world.tips);
    this.p.ride = (carOf(world, seat)?.k || 19) - 19;
    this.context();
  }
  command(k, o) {
    const cmd = [k, o?.i || 0, o?.j || 0],
      w = this.world,
      before = w.job?.stage;
    act(w, this.seat, this.p, cmd, this.now);
    this.submit?.(cmd);
    this.tipped = new Map(w.tips);
    if (w.job?.stage && w.job.stage !== before) {
      if (!before) this.reveal = T.revealSec;
      this.fx('job', w.job);
    }
    if (k === KEY.deliver && before && !w.job) this.fx('passed', w.lastPay);
    this.progress.best = Math.max(this.progress.best, w.combo);
  }
  context() {
    const { p, world: w, stream: s } = this,
      job = w.job;
    let grab,
      vehicle,
      nearest,
      ng = T.grabRadiusM,
      nv = T.rideRadiusM,
      nh = Infinity;
    this.hidden = '';
    const canHide = !p.ride && p.ground && p.speed < 3 && !this.horn;
    if (canHide) for (const b of s.cover) if (contains(b, p)) this.hidden = b.kind;
    for (const o of s.objects) {
      if (o.ride && w.cars.some((c) => c.id === o.id)) continue;
      const d = dist(p, o);
      if (o.ride) {
        if (d < nv) {
          nv = d;
          vehicle = o;
        }
        continue;
      }
      if (o.kind === 'dumpster' && d < 1.8 && canHide && this.tipped.has(o.id)) this.hidden = 'dumpster';
      if (this.tipped.has(o.id)) continue;
      if (o.kind === 'vault') {
        if (job && o.id !== job.id) continue;
        if (d < nh) {
          nh = d;
          nearest = o;
        }
        if (job && job.stage !== 2) continue;
      }
      if (d < ng) {
        ng = d;
        grab = o;
      }
    }
    for (const c of w.cars)
      if (!c.owner && dist(c, p) < nv) {
        vehicle = { ...c, ride: c.k - 19 };
        nv = dist(c, p);
      }
    const carrying = job?.carrier === this.seat;
    if (w.bag && dist(w.bag, p) < T.grabRadiusM) grab = { k: KEY.recover, kind: 'bag', ...w.bag };
    if (carrying && dist(p, job.drop) <= T.dropRadiusM) grab = { k: KEY.deliver, kind: 'drop', ...job.drop };
    this.grab = grab;
    this.vehicle = vehicle;
    this.grabLabel =
      { vault: job ? 'Take loot' : 'Crack safe', drop: 'Deliver', bag: 'Recover' }[grab?.kind] || labels[grab?.kind] || 'Grab';
    this.target = job?.stage === 3 ? job.drop : job || nearest;
    this.task = job
      ? [
          '',
          'Taunt the guards or lose the heat',
          'Grab the jackpot',
          carrying ? 'Get to the stash' : 'Escort the loot carrier',
        ][job.stage]
      : 'Crack the gold dumpster';
    this.title = JOBS[(job || nearest)?.venue ?? 0];
  }
  interact() {
    if (!this.queue) return;
    const { p, grab, vehicle, queue } = this;
    if (queue.action === 'ride' && (p.ride || vehicle)) {
      p.burst = p.flip = p.skid = 0;
      p.trick = false;
      if (p.ride) {
        this.command(KEY.exit);
        p.ride = 0;
        p.x += Math.cos(p.yaw) * 1.35;
        p.z += Math.sin(p.yaw) * 1.35;
        p.vx *= 0.38;
        p.vz *= 0.38;
      } else {
        this.command(vehicle.k, vehicle);
        p.ride = vehicle.ride;
        p.yaw = vehicle.yaw;
        p.x = vehicle.x;
        p.z = vehicle.z;
        p.y = floor(vehicle);
        p.ground = true;
        p.vx = p.vy = p.vz = 0;
        this.progress.rides++;
      }
      this.fx('ride', p.ride);
    } else if (queue.action === 'grab' && grab) {
      this.loot(grab);
    } else if (queue.until > this.now) return;
    else this.fx('miss', queue.action);
    this.queue = null;
  }
  loot(o) {
    const w = this.world,
      old = w.cash + w.hot;
    this.command(o.k, o);
    this.p.reach = T.reachSec;
    if (o.k > 0) {
      this.trauma = Math.min(1, this.trauma + 0.42);
      this.progress.tips++;
      this.fx('tip', { ...o, amount: w.cash + w.hot - old });
    } else if (o.k === KEY.recover) this.fx('recovered', w.cash - old);
  }
  bust(reason) {
    this.fx('busted', reason);
    this.progress.busted++;
    const block = this.stream.active.get(`${this.stream.i},${this.stream.j}`);
    this.command(KEY.busted);
    this.clearInput();
    this.p = body();
    this.p.shield = T.respawnShieldSec;
    Object.assign(this.p, block.point(18, 29));
    this.prev = { ...this.p };
    this.orbit = 0;
    this.seen = false;
    this.trauma = this.reveal = 0;
    this.enemies.length = 0;
    this.stream.update(this.p);
    this.context();
  }
  pursue(dt) {
    const { p, stream, world: w, enemies } = this;
    this.seen = false;
    this.warning = null;
    if (!w.heat) {
      enemies.length = 0;
      this.spawn = 0;
      p.lives = 3;
      return;
    }
    // Neighbours → hounds → vans and net officers. One attack token, a fixed
    // strike point, a full tell, then recovery even if the player dodged.
    const roster = [0, 1, 3, 2, 1, 2, 3, 2],
      quota = [0, 1, 2, 4, 6, 8][w.heat];
    if (enemies.length > quota) enemies.length = quota;
    this.spawn -= dt;
    const lure = w.decoy && dist(p, w.decoy) < T.lureRadiusM ? w.decoy : null;
    if (enemies.length < quota && this.spawn <= 0 && !this.hidden && !lure) {
      const type = roster[enemies.length],
        side = enemies.length % 2 ? -1 : 1;
      const e = { type, x: p.x + side * 7, z: p.z + side * 10, yaw: 0, delay: T.pursuitDelaySec, wind: 0, speed: 0 };
      if (type === 3) {
        e.x = Math.round(p.x / T.blockM) * T.blockM;
        e.z = p.z + side * 15;
      }
      for (const wall of stream.walls) separate(e, wall, 0.7);
      enemies.push(e);
      this.spawn = T.pursuitDelaySec * 0.6;
      this.fx('alarm', { ...e, name: foes[type] });
    }
    let token = enemies.some((e) => e.wind > 0);
    for (const e of enemies) {
      e.delay -= dt;
      const d = dist(e, p),
        net = e.type === 2,
        van = e.type === 3;
      const radius = net ? T.netM : T.strikeM + (van ? 0.85 : 0);
      const block = stream.walls.find((b) => entry(e, p, b) < 1);
      const visible = !this.hidden && !block && d < T.sightM && !lure;
      if (visible && p.shield <= 0) this.seen = true;
      if (e.wind > 0) {
        e.wind -= dt;
        this.warning = e;
        if (e.wind <= 0) {
          if (visible && p.shield <= 0 && dist(p, e.aim) < radius && p.y < (net ? 1.9 : 1.05)) {
            p.lives--;
            p.shield = T.mercySec;
            this.trauma = 0.8;
            this.fx('hit', foes[e.type]);
            if (!p.lives) return this.bust(foes[e.type]);
            p.vx += Math.sin(e.yaw) * 5;
            p.vz -= Math.cos(e.yaw) * 5;
          }
          e.delay = T.recoverySec;
        }
        continue;
      }
      if (visible && d < radius + 0.55 && p.shield <= 0 && !token && e.delay <= 0) {
        e.wind = T.alarmSec;
        e.aim = { x: p.x, z: p.z };
        token = true;
        this.fx('warning', { ...e, name: foes[e.type] });
        continue;
      }
      if (d > T.escapeM || this.hidden) {
        e.speed = 0;
        continue;
      }
      const target = lure || (block ? toCorner(e, p, block) : p);
      e.yaw = Math.atan2(target.x - e.x, e.z - target.z);
      e.speed = T.chaseMps[e.type] * (d < radius && !lure ? 0 : 1);
      e.x += Math.sin(e.yaw) * e.speed * dt;
      e.z -= Math.cos(e.yaw) * e.speed * dt;
      for (const wall of stream.walls) separate(e, wall, van ? 1.05 : 0.33);
    }
    if (this.seen) w.cool = this.now + T.firstCoolMs;
  }
  step(input, dt) {
    const p = this.p,
      w = this.world;
    this.time += dt;
    this.now += dt * 1000;
    this.horn = Math.max(0, this.horn - dt);
    this.trauma = Math.max(0, this.trauma - T.traumaDrainPerSec * dt);
    this.reveal = Math.max(0, this.reveal - dt);
    if (tick(w, this.now)) this.tipped = new Map(w.tips);
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.z = p.z;
    this.prev.yaw = p.yaw;
    this.interact();
    if (p.ride) drive(p, input, dt);
    else run(p, input, dt);
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.stream.update(p);
    const radius = RIDES[p.ride]?.radiusM ?? T.radiusM;
    for (const wall of this.stream.solids)
      if (separate(p, wall, radius) && p.ride) {
        if (p.speed > T.smashSpeedMps) this.fx('bump', p);
        p.vx *= -T.impactBounceRatio;
        p.vz *= -T.impactBounceRatio;
      }
    let ground = floor(p);
    for (const o of this.stream.objects) {
      if (o.ride || Math.abs(o.x - p.x) > 4 || Math.abs(o.z - p.z) > 4) continue;
      const hit = this.tipped.has(o.id),
        hedge = o.kind === 'hedge',
        big = ['dumpster', 'vault', 'picnic'].includes(o.kind);
      if (hit && !big) continue;
      const size = hedge ? 1.8 : big ? 1.02 : 0.39,
        top = big && o.kind !== 'picnic' ? 1.45 : 1.02;
      if (dist(o, p) > radius + size) continue;
      if (p.ride === 2 && p.y >= top && !p.ground && p.speed > T.smashSpeedMps) p.trick = true;
      if (!hit && p.ride && p.speed > T.smashSpeedMps && o.k && (p.ride >= 3 || (!hedge && !big && p.ride === 1))) this.loot(o);
      else if ((p.y >= top - T.stepHeightM && !p.ride) || (p.y >= top && p.ride === 2)) ground = Math.max(ground, top);
      else if (p.y < top && (big || hedge || o.kind === 'bin')) {
        if (!(hit && o.kind === 'dumpster' && !p.ride)) separate(p, { x: o.x, z: o.z, w: size * 1.6, d: size * 1.25 }, radius);
      }
    }
    p.speed = Math.hypot(p.vx, p.vz);
    p.shield = Math.max(0, p.shield - dt);
    p.reach = Math.max(0, p.reach - dt);
    p.squash = approach(p.squash, 0, dt);
    p.tail += wrap(p.yaw - p.tail) * ease(dt, T.tailLagSec);
    p.idle = p.speed < 0.1 ? p.idle + dt : 0;
    const stride = p.stride;
    p.stride += (dt * p.speed) / T.footStepM;
    if (p.ground && !p.ride && Math.floor(stride) !== Math.floor(p.stride)) this.fx('step', p);
    p.burst = Math.max(0, p.burst - dt);
    const event = jump(p, input.held, dt, ground);
    if (p.ride === 2) p.flip = p.ground ? 0 : Math.min(1, p.flip + dt / (T.apexSec * 1.6));
    if (event) {
      if (event === 'jump') {
        this.progress.hops++;
        p.flip = 0;
      }
      if (event === 'land' && p.trick) {
        p.burst = T.trickBurstSec;
        p.trick = false;
        this.fx('trick', p);
      }
      this.fx(event, p);
    }
    const c = carOf(w, this.seat);
    if (c) {
      c.x = p.x;
      c.z = p.z;
      c.yaw = p.yaw;
    }
    this.context();
    this.pursue(dt);
  }
}
