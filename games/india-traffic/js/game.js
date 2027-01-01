// The simulation root. No DOM and no rendering, so Node tests can drive it directly.
import { T, jumpVel, jumpGravity } from './tuning.js';
import { rng, clamp, damp, dampAngle, wrap, dist } from './util.js';
import { city, pushCircle, canSee, onRoad, nearestEdge, districtAt, CHOWK } from './city.js';
import { VID } from './vehicles.js';
import { resetIds, makeVehicle, driveBody, collideStatic, overlap, resolve, boxGap, pointBoxDist, surface } from './physics.js';
import { Traffic } from './traffic.js';
import { resetFolkIds, Crowd, POSE, makeCows, stepCow, stepFoes, makeFoe, topple, animate, moveBody } from './folk.js';
import { Police } from './police.js';
import { PLACES, GARAGES, CHAI, KITES } from './places.js';
import { Missions } from './missions.js';
import { Street } from './street.js';

export const NO_INPUT = { x: 0, y: 0, gas: 0, steer: 0, camYaw: 0, hand: false, boost: false, jump: false, run: false };

export function freshSave() { return { cash: 500, done: 0, kites: 0, jumps: 0, best: 0, fares: 0, events: 0, perks: 0 }; }
export const PERKS = [
  { id: 0, bit: 1, name: 'Twin-tone pressure horn', desc: 'Your horn clears traffic from much further away.', cost: 1500 },
  { id: 1, bit: 2, name: 'Jugaad turbo', desc: 'Boost lasts 50% longer and refills faster.', cost: 3000 },
  { id: 2, bit: 4, name: 'Reinforced bumpers', desc: 'Every ride you drive takes 40% less damage.', cost: 4000 },
  { id: 3, bit: 8, name: 'Willow with extra spring', desc: 'Bat swings and throws hit 50% harder.', cost: 2500 },
  { id: 4, bit: 16, name: 'Golden auto on call', desc: 'Press G (or use the pause menu) to call your own gold-trimmed ride anywhere.', cost: 6000 },
];

export class Game {
  constructor({ seed = 7, save, traffic = T.trafficCount, peds = T.pedCount, onEvent, crew = true } = {}) {
    this.R = rng(seed); resetIds(); resetFolkIds();
    this.seed = seed;
    this.save = { ...freshSave(), ...save };
    this.onEvent = onEvent || (() => {});
    this.time = 0; this.clock = 0; this.hour = T.startHour;
    this.obstacles = []; this.movers = []; this.foes = []; this.shots = []; this.pickups = []; this.barriers = [];
    this.peers = new Map();
    this.stats = { nearMiss: 0, honks: 0, jumps: 0, rides: 0, kos: 0, smashes: 0, air: 0, dist: 0, enters: 0, busts: 0, missions: 0, throws: 0, hits: 0 };
    this.player = { x: PLACES.home.x, z: PLACES.home.z, y: 0, a: PLACES.home.a, vx: 0, vz: 0, vy: 0, hp: T.footMaxHp, car: null, ride: 0,
      ground: true, coyote: 0, jumpBuf: 0, actBuf: 0, act: null, swing: -1, swingT: 9, combo: 0, rollT: 0, rollCd: 0, throwCd: 0, throwT: 9,
      mercy: 0, hurtAgo: 99, down: 0, downKind: '', phase: 0, stride: 0, pose: 0, poseT: 0, fall: 0, kvx: 0, kvz: 0, cut: false, safeT: 0 };
    this.focus = this.player;
    this.camYaw = this.player.a;
    this.boost = 0.5; this.style = { pts: 0, combo: 0, t: 0, label: '' };
    this.trauma = 0; this.hitStop = 0; this.slowMo = 0; this.hornCd = 0;
    this.traffic = new Traffic(this); this.traffic.target = traffic;
    this.cows = makeCows(this);
    this.crowd = new Crowd(this); this.crowd.target = peds;
    this.police = new Police(this);
    this.smash = city.props.filter((p) => p.smash).map((p) => ({ ...p, hx: p.x, hz: p.z, ha: p.a, y: 0, vx: 0, vy: 0, vz: 0, rx: 0, spin: 0, hit: false, t: 0 }));
    this.near = [];
    this.hidden = false; this.noHeat = false;
    this.garageCd = 0; this.chaiCd = CHAI.map(() => 0);
    this.waypoint = null;
    this.spawnHome();
    this.missions = new Missions(this);
    this.street = new Street(this, crew);
    this.traffic.populate(this.player.x, this.player.z, true);
    this.crowd.populate();
    this.traffic.reindex();
  }

  emit(type, d = {}) { this.onEvent(type, d); }
  canSee(a, b) { return canSee(a, b); }
  inView(x, z) {
    const dx = x - this.focus.x, dz = z - this.focus.z, d = Math.hypot(dx, dz) || 1;
    return (dx * Math.sin(this.camYaw) + dz * Math.cos(this.camYaw)) / d > 0.45;
  }
  has(bit) { return (this.save.perks & bit) !== 0; }

  // ------------------------------------------------------------ setup helpers
  spawnHome() {
    const h = PLACES.home;
    const c = this.spawnCar('auto', h.x, h.z, h.a, 0);
    c.mine = true; c.keep = true;
    this.homeCar = c;
    this.enter(c, true);
    // a couple of alternatives waiting at the kerb
    this.spawnCar('bike', -117, 96, Math.PI, 1).keep = true;
  }
  spawnCar(key, x, z, a, variant = 0) {
    const c = makeVehicle(typeof key === 'number' ? key : VID[key], x, z, a, variant);
    // clear any traffic sitting on the spot
    for (const o of this.traffic.cars) if (!o.keep && o.driver !== 'player' && Math.hypot(o.x - x, o.z - z) < o.hl + c.hl + 1) o.dead = true;
    this.traffic.cars = this.traffic.cars.filter((o) => !o.dead);
    return this.traffic.add(c);
  }
  teleport(x, z, a = this.player.a) {
    const p = this.player;
    p.x = x; p.z = z; p.a = a; p.vx = p.vz = p.vy = 0; p.y = 0; this.camYaw = a;
    if (p.car) Object.assign(p.car, { x, z, a, vx: 0, vz: 0, vy: 0, v: 0, y: 0, air: false, spin: 0 });
    for (const o of this.traffic.cars) if (o !== p.car && !o.keep && (Math.hypot(o.x - x, o.z - z) < 12 || Math.hypot(o.x - x, o.z - z) > T.trafficDropM)) o.dead = true;
    this.traffic.cars = this.traffic.cars.filter((o) => !o.dead);
    this.crowd.list = this.crowd.list.filter((q) => q.keep);
    this.traffic.populate(x, z, true); this.crowd.populate(); this.traffic.reindex();
    this.emit('cut', {});
  }

  // ------------------------------------------------------------ input edges
  press(act) {
    const p = this.player;
    if (p.down) return;
    switch (act) {
      case 'jump': if (!p.car && !p.ride) p.jumpBuf = T.on.buffer ? T.jumpBufferMs / 1000 : T.stepSec * 1.5; break;
      case 'enter': this.toggleCar(); break;
      case 'horn': this.horn(); break;
      case 'attack': this.queue('attack'); break;
      case 'roll': this.queue('roll'); break;
      case 'use': this.use(); break;
      case 'call': this.callRide(); break;
    }
  }
  queue(act) {
    const p = this.player;
    if (p.car || p.ride) { if (act === 'attack') { if (p.ride) this.street.passengerToss(); else this.horn(); } return; }
    p.act = act; p.actBuf = T.on.buffer ? T.actionBufferMs / 1000 : T.stepSec * 1.5;
  }
  clearInput() { const p = this.player; p.jumpBuf = 0; p.actBuf = 0; p.act = null; }

  // ------------------------------------------------------------ vehicles in and out
  nearestCar(range = T.enterRangeM) {
    const p = this.player;
    let best = null, bd = range;
    for (const c of this.traffic.cars) {
      if (c.dead || c.wrecked || c.spec.noSteal || c.locked || c.ghost) continue;
      if (Math.abs(c.x - p.x) > 10 || Math.abs(c.z - p.z) > 10) continue;
      if (Math.hypot(c.vx, c.vz) > 9) continue;
      const d = pointBoxDist(p.x, p.z, c) - (c.mission ? 1.5 : 0) + (c === this.lastCar && this.missions.cur ? 1 : 0);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  toggleCar() {
    const p = this.player;
    if (p.ride) return this.street.hopOff();
    if (p.car) return this.exit();
    const c = this.nearestCar(), peer = this.rideChoice(c);
    if (peer) return this.street.hopOn(peer);
    if (!c) return this.emit('deny', { why: 'No ride in reach' });
    this.enter(c);
  }
  rideChoice(c = this.nearestCar()) {
    const peer = this.street.rideable();
    if (!peer || !c) return peer;
    const S = peer.spec || { wid: 2, len: 4 };
    return pointBoxDist(this.player.x, this.player.z, { x: peer.x, z: peer.z, a: peer.a, hw: S.wid / 2, hl: S.len / 2 }) < pointBoxDist(this.player.x, this.player.z, c) + 1.5 ? peer : null;
  }
  enter(c, quiet = false) {
    const p = this.player;
    const stolen = c.driver === 'npc' || c.driver === 'cop';
    if (stolen) {
      const sx = c.x - Math.cos(c.a) * (c.hw + 0.7), sz = c.z + Math.sin(c.a) * (c.hw + 0.7);
      if (c.driver === 'cop' || c.spec.police) this.police.add(Math.max(12, T.heatPerStar[1] - this.police.heat + 1), 'Stole a police vehicle');
      else {
        this.crowd.bail(sx, sz, c.x, c.z, this.R() < 0.6);
        // borrowing in front of the law costs extra
        this.police.add(this.police.seen || this.copNear(40) ? 10 : 4, 'Borrowed wheels');
      }
      this.stats.rides++;
    }
    if (c.driver === 'cop') this.police.units = this.police.units.filter((u) => u !== c);
    Object.assign(c, { mode: 'player', driver: 'player', path: null, ai: null, siren: false, keep: true, power: 1 });
    if (this.lastCar && this.lastCar !== c && this.lastCar !== this.homeCar && !this.lastCar.mission) this.lastCar.keep = false;
    this.lastCar = c;
    p.car = c; p.x = c.x; p.z = c.z; p.a = c.a; p.y = 0; p.rollT = 0; p.swing = -1; p.fall = 0;
    this.clearInput();
    this.stats.enters++;
    this.nearSet = new Map();
    if (!quiet) this.emit('enter', { car: c, stolen });
  }
  copNear(r) { return this.police.units.some((u) => dist(u, this.player) < r); }
  exit(force = false) {
    const p = this.player, c = p.car;
    if (!c) return;
    const sp = Math.hypot(c.vx, c.vz);
    if (c.air && !force) return this.emit('deny', { why: 'Wait until you land' });
    // step out on the driver's side (right), or wherever is free
    const rx = -Math.cos(c.a), rz = Math.sin(c.a), fx = Math.sin(c.a), fz = Math.cos(c.a);
    const opts = [[rx * (c.hw + 0.6), rz * (c.hw + 0.6)], [-rx * (c.hw + 0.6), -rz * (c.hw + 0.6)], [-fx * (c.hl + 0.7), -fz * (c.hl + 0.7)], [fx * (c.hl + 0.7), fz * (c.hl + 0.7)]];
    // hop out on the side facing whatever we're after
    const goal = this.missions.cur && this.missions.markers().find((m) => m.gps);
    if (goal && (goal.x - c.x) * rx + (goal.z - c.z) * rz < 0) opts.unshift(opts.splice(1, 1)[0]);
    const [ox, oz] = opts.find(([a, b]) => !pushCircle(c.x + a, c.z + b, 0.4)) || [0, 0];
    c.mode = 'loose'; c.driver = null; c.looseT = 0; c.boost = false; c.throttle = 0; c.abandoned = true;
    p.car = null; p.x = c.x + ox; p.z = c.z + oz; p.y = 0; p.a = c.a; p.vx = c.vx * 0.5; p.vz = c.vz * 0.5; p.vy = 0; p.ground = true;
    this.bankStyle();
    if (sp > T.exitMaxMps && !force) { p.rollT = T.rollSec; p.kvx = c.vx * 0.4; p.kvz = c.vz * 0.4; this.hurtPlayer(8, null, true); }
    this.emit('exit', { car: c });
  }
  callRide() {
    const p = this.player;
    if (!this.has(16)) return this.emit('deny', { why: 'Unlock the golden auto at Ustad Motors' });
    if (p.car || this.missions.noCall) return this.emit('deny', { why: 'Not right now' });
    if (this.goldCar) this.goldCar.dead = true;
    const n = nearestEdge(p.x, p.z);
    let x = p.x + Math.sin(p.a) * 3, z = p.z + Math.cos(p.a) * 3, a = p.a;
    if (pushCircle(x, z, 1.4)) { x = n.x; z = n.z; a = Math.atan2(n.e.dx, n.e.dz); }
    const c = (this.goldCar = this.spawnCar('auto', x, z, a, 3));
    c.color = 0xffc21a; c.mine = true; c.keep = true; c.gold = true;
    this.emit('called', { x, z });
  }

  // ------------------------------------------------------------ horn & style
  horn() {
    const p = this.player;
    if (this.hornCd > 0) return;
    this.hornCd = T.hornCooldownSec;
    this.stats.honks++;
    if (p.ride) { this.street.msg(1, 0); this.emit('honk', { car: null, x: p.x, z: p.z, self: true, kind: 'auto' }); return; }
    if (!p.car) { // a sharp whistle
      this.emit('whistle', { x: p.x, z: p.z, self: true });
      this.street.msg(1, 1);
      return;
    }
    const c = p.car;
    c.hornT = 0.5;
    const moved = T.on.hornClears ? this.traffic.blast(c, T.hornRangeM * (this.has(1) ? 1.6 : 1)) : 0;
    for (const w of this.cows) if (dist(w, c) < 14) { w.mood = 1.5; if (this.R() < 0.5) this.emit('moo', { x: w.x, z: w.z }); }
    this.emit('honk', { car: c, x: c.x, z: c.z, self: true, moved, kind: c.spec.horn });
    this.street.msg(1, c.type);
  }

  addStyle(pts, label, boost = 0.03) {
    const s = this.style;
    s.combo = Math.min(T.comboMax, s.combo + 1);
    const mult = 1 + (s.combo - 1) * 0.25;
    const got = Math.round(pts * mult);
    s.pts += got; s.t = T.comboWindowSec; s.label = label;
    this.boost = Math.min(1, this.boost + boost);
    this.missions.onStyle(got);
    this.emit('style', { pts: got, label, combo: s.combo, total: s.pts });
  }
  trickle(pts, label, dt) {
    const s = this.style;
    if (s.combo === 0) s.combo = 1;
    s.pts += pts * dt * (1 + (s.combo - 1) * 0.25); s.t = Math.max(s.t, 1.5); s.label = label; s.flow = 0.2;
    this.boost = Math.min(1, this.boost + dt * 0.05);
    this.missions.onStyle(pts * dt);
  }
  bankStyle() {
    const s = this.style, pts = Math.round(s.pts);
    if (pts >= 50) {
      const cash = Math.round(pts * T.rupeesPerPoint);
      this.earn(cash, true);
      if (pts > this.save.best) { this.save.best = pts; this.emit('best', { pts }); }
      this.emit('bank', { pts, cash });
    }
    s.pts = 0; s.combo = 0; s.t = 0;
  }
  dropStyle() { if (this.style.pts > 150) this.emit('styleLost', { pts: Math.round(this.style.pts) }); this.style.pts = 0; this.style.combo = 0; this.style.t = 0; }
  earn(n, quiet) { n = Math.round(n); this.save.cash = Math.max(0, Math.min(9999999, this.save.cash + n)); this.emit('cash', { n, quiet }); }

  // ------------------------------------------------------------ main step
  step(inp, dt) {
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    this.time += dt; this.clock += dt;
    if (!this.freezeClock) this.hour = (this.hour + (dt * 24) / T.dayLengthSec) % 24;
    this.inp = inp;
    this.camYaw = inp.camYaw ?? this.camYaw;
    this.hornCd -= dt; this.garageCd -= dt;
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const p = this.player;

    // things traffic must respect this step
    this.obstacles.length = 0;
    for (const c of this.cows) if (Math.abs(c.x - p.x) < 220 && Math.abs(c.z - p.z) < 220) this.obstacles.push(c);
    if (!p.car && !p.ride && !this.spectator) this.obstacles.push(this.selfBody());
    for (const b of this.barriers) if (!b.hit) this.obstacles.push(b);
    for (const q of this.crowd.list) if (q.state === 'cross') this.obstacles.push(q);
    for (const o of this.street.bodies) this.obstacles.push(o);

    this.stepPlayer(inp, dt);
    this.police.step(dt);
    this.missions.step(dt);
    this.street.step(dt);

    // AI and loose bodies
    this.movers.length = 0;
    if (p.car) this.movers.push(p.car);
    for (const c of this.traffic.cars) {
      if (c.dead) continue;
      if (c.mode === 'ai') {
        driveBody(c, c.input || NO_INPUT, dt, c.power || 1);
        const imp = collideStatic(c);
        if (imp > 8) this.damage(c, imp * 0.5);
        this.movers.push(c);
      } else if (c.mode === 'loose') {
        c.looseT = (c.looseT || 0) + dt;
        const sp = Math.hypot(c.vx, c.vz);
        if (sp > 0.05 || c.air || Math.abs(c.spin) > 0.05) {
          driveBody(c, LOOSE, dt);
          if (collideStatic(c) > 6) this.emit('crash', { x: c.x, z: c.z, k: 0.4 });
          if (sp > 4) this.movers.push(c);
        } else {
          c.vx = c.vz = c.v = c.spin = 0;
          if (c.driver === 'npc' && c.looseT > 1.5 && !c.wrecked) {
            if (!this.traffic.recover(c) && c.looseT > T.trafficAbandonSec) { c.driver = null; this.crowd.bail(c.x + Math.cos(c.a) * (c.hw + 0.6), c.z - Math.sin(c.a) * (c.hw + 0.6), c.x, c.z, true); }
          } else if (!c.driver) c.mode = 'parked';
        }
      }
    }
    this.crowd.step(dt);
    this.traffic.step(dt);
    this.collide(dt);
    for (const c of this.cows) if (c.follow || (Math.abs(c.x - p.x) < 150 && Math.abs(c.z - p.z) < 150)) stepCow(this, c, dt);
    stepFoes(this, dt);
    this.stepShots(dt);
    this.stepProps(dt);
    this.stepPickups(dt);

    if (p.car) { p.x = p.car.x; p.z = p.car.z; p.y = p.car.y; p.a = p.car.a; p.vx = p.car.vx; p.vz = p.car.vz; }
    // style clock
    const s = this.style;
    if (s.flow > 0) s.flow -= dt;
    if (s.t > 0 && !(p.car && p.car.air)) { s.t -= dt; if (s.t <= 0) this.bankStyle(); }
    this.zoneT = (this.zoneT || 0) - dt;
    if (this.zoneT <= 0) {
      this.zoneT = 0.4;
      const road = onRoad(p.x, p.z, 1);
      this.hidden = !road && nearestEdge(p.x, p.z).d > 9;
      const d = districtAt(p.x, p.z);
      if (d !== this.district) { this.district = d; this.emit('district', { id: d }); }
    }
  }
  selfBody() {
    const p = this.player, b = (this._self ||= { kind: 'player', hw: 0.5, hl: 0.5, a: 0 });
    b.x = p.x; b.z = p.z; b.vx = p.vx; b.vz = p.vz; return b;
  }

  // ------------------------------------------------------------ player
  stepPlayer(inp, dt) {
    const p = this.player;
    p.mercy -= dt; p.hurtAgo += dt;
    if (p.down) {
      p.down -= dt; p.vx = p.vz = 0;
      if (p.car) { driveBody(p.car, LOOSE, dt); collideStatic(p.car); }
      else if (p.downKind === 'busted') { p.fall = 0; p.pose = POSE.CHEER; }
      else { p.fall = Math.min(1.5, p.fall + dt * 4); p.pose = POSE.FLAT; }
      if (p.down <= 0) this.respawn();
      return;
    }
    if (p.hurtAgo > T.regenDelaySec && p.hp < T.footMaxHp * T.regenCapRatio) p.hp = Math.min(T.footMaxHp * T.regenCapRatio, p.hp + T.regenHpPerSec * dt);
    if (p.ride) return;
    if (p.car) return this.stepDrive(inp, dt);
    this.stepFoot(inp, dt);
  }

  stepDrive(inp, dt) {
    const p = this.player, c = p.car;
    const wantBoost = inp.boost && (c.boost ? this.boost > 0 : this.boost >= T.boostMinStart);
    if (wantBoost && !c.boost) this.emit('boost', {});
    if (inp.boost && !wantBoost && !this.boostDenied) { this.boostDenied = true; this.emit('deny', { why: 'Boost empty: pull off near misses to refill' }); }
    if (!inp.boost) this.boostDenied = false;
    const turbo = this.has(2) || c.gold;
    if (wantBoost) this.boost = Math.max(0, this.boost - (T.boostDrainPerSec * dt) / (turbo ? 1.5 : 1));
    else this.boost = Math.min(1, this.boost + T.boostRegenPerSec * dt * (turbo ? 2 : 1));
    const wasAir = c.air;
    driveBody(c, { gas: inp.gas, steer: inp.steer, hand: inp.hand, boost: wantBoost }, dt, c.gold ? 1.2 : c.pep || 1);
    this.stats.dist += Math.abs(c.v) * dt;
    if (!wasAir && c.air) this.emit('launch', { car: c, ramp: c.launched });
    if (c.landed) {
      const t = c.lastAir;
      this.trauma = Math.min(1, this.trauma + clamp(c.landed / 25, 0.1, 0.5));
      this.emit('land', { car: c, k: c.landed, air: t });
      if (t > 0.45) {
        this.stats.air += t;
        this.addStyle(t * T.airPointsPerSec * 1.5, t > 1.1 ? 'Big air!' : 'Air', 0.15);
        const r = c.launched;
        if (r && t > 0.6) {
          this.missions.onJump(r, t);
          if (!(this.save.jumps & (1 << r.id))) { this.save.jumps |= 1 << r.id; this.earn(250); this.emit('stunt', { name: r.name, n: bitCount(this.save.jumps), of: city.ramps.length }); }
        }
      }
    }
    const imp = collideStatic(c);
    if (imp > 3) {
      this.impact(c, imp, c.hitX, c.hitZ);
      if (imp > T.crashMinMps) { this.damage(c, (imp - T.crashMinMps) * T.crashDamagePerMps); if (imp > 9) this.dropStyle(); }
    }
    const sp = Math.abs(c.v);
    // boxed in with the pedal down: the crowd quietly makes room
    this.jamT = inp.gas > 0.3 && sp < 4 ? (this.jamT || 0) + dt : Math.max(0, (this.jamT || 0) - dt * 2);
    if (this.jamT > T.jamClearSec && T.on.forgivingBumps) { this.jamT = 0.4; this.traffic.blast(c, 22); }
    if (c.drift > 0.4 && c.slip > 3 && sp > 8) { this.trickle(T.driftPointsPerSec, 'Drift', dt); c.driftT = (c.driftT || 0) + dt; }
    else if (c.driftT > 0) { if (c.driftT > 0.8) this.addStyle(60 * c.driftT, 'Drift', 0.05); c.driftT = 0; }
    if (c.air && c.airT > 0.3) this.trickle(T.airPointsPerSec * 0.4, 'Air', dt);
    if (sp > 15 && this.missions.step_?.t === 'style') this.missions.onStyle((c.boost ? 40 : 14) * dt);

    // wrong side of the road
    this.wwT = (this.wwT || 0) - dt;
    if (this.wwT <= 0) {
      this.wwT = 0.3; this.wrongWay = false;
      if (sp > 12 && Math.hypot(c.x, c.z) > CHOWK.ring + 5) {
        const n = nearestEdge(c.x, c.z);
        if (n.d < -1 && n.s > 15 && n.s < n.e.len - 15) {
          const along = Math.sin(c.a) * n.e.dx + Math.cos(c.a) * n.e.dz, side = (c.x - n.x) * n.e.dz - (c.z - n.z) * n.e.dx;
          this.wrongWay = Math.abs(along) > 0.8 && along * side < 0 && Math.abs(side) > 1.2;
        }
      }
    }
    if (this.wrongWay && sp > 12) this.trickle(T.wrongWayPointsPerSec, 'Wrong side', dt);
    if (c.wrecked) { c.burn = (c.burn || 0) + dt; if (c.burn > 1.2) { this.exit(true); this.emit('toast', { text: 'Your ride has given up. Find another!' }); } }
  }

  impact(c, imp, x, z) {
    if (this.time - (c.lastImp || 0) < 0.15) return;
    c.lastImp = this.time;
    const k = clamp(imp / 20, 0.1, 1);
    this.trauma = Math.min(1, this.trauma + k * 0.7);
    this.emit('crash', { x, z, k, self: true });
    if (imp > 14 && T.on.hitStop) this.hitStop = 0.05;
    this.missions.onCrash(imp);
  }
  damage(c, n) {
    if (c.wrecked || n <= 0 || c.armored) return;
    if (c.driver === 'player') { if (this.has(4)) n *= 0.6; if (this.assist) n *= 0.5; n *= c.tough || 1; }
    c.hp -= n; if (n > 4) c.flash = 0.06;
    if (c.hp <= 0) {
      c.hp = 0; c.wrecked = true; c.burn = 0;
      this.emit('wreck', { car: c, x: c.x, z: c.z });
      if (c.cop && c.driver === 'cop') { this.addStyle(500, 'Shook off a cop', 0.25); this.police.add(8); }
      if (c.driver === 'player') this.dropStyle();
      this.missions.onWreck(c);
    }
  }

  collide(dt) {
    const movers = this.movers, near = this.near;
    for (let m = 0; m < movers.length; m++) {
      const a = movers[m];
      if (a.dead || a.y > 2.2) continue;
      const isP = a.driver === 'player';
      this.traffic.grid.query(a.x, a.z, a.hl + 8, near);
      for (let i = 0; i < near.length; i++) {
        const b = near[i];
        if (b === a || b.dead || b.y > 2.2) continue;
        if (!isP && (b.driver === 'player' || ((b.mode === 'ai') && b.id < a.id))) continue;
        const o = overlap(a, b);
        if (isP && T.on.nearMiss) this.watchNear(a, b, !!o);
        if (!o) continue;
        const kin = b.mode === 'drive' || b.mode === 'turn';
        const ox = o.x, oz = o.z;
        const pre = Math.hypot(a.vx - b.vx, a.vz - b.vz);
        if (b.ghost) { if (isP) this.street.bumpTarget(a, b, o); continue; }
        // the player's ride is sturdier than it looks, so a jam can always be shouldered through
        const civ = !b.cop && !b.target && !b.rival && b.mode !== 'ai';
        const ma = a.spec.mass * (isP ? (civ ? T.playerMassRatio : 1.5) : 1.2), mb = b.spec.mass;
        if (kin && pre < 2.5 && !isP) { resolve(a, b, o, ma, Infinity, 0); continue; }
        const pvx = b.vx, pvz = b.vz, avx = a.vx, avz = a.vz, aspin = a.spin;
        const imp = resolve(a, b, { ...o }, ma, mb, isP && civ ? 0.15 : 0.35);
        if (isP && civ && T.on.forgivingBumps) {
          // glancing scrapes and slow shoves keep the player moving
          const sp = Math.hypot(avx, avz), head = sp > 0.1 ? -(avx * o.nx + avz * o.nz) / sp : 0;
          const keep = imp < T.shoveBelowMps || head < 0.6 || b.spec.small ? T.shoveKeepRatio : 0.4;
          a.vx += (avx - a.vx) * keep; a.vz += (avz - a.vz) * keep;
          a.spin = aspin + (a.spin - aspin) * 0.35;
          // nudge the other body out sideways
          const fx = Math.sin(a.a), fz = Math.cos(a.a), side = Math.sign((b.x - a.x) * fz - (b.z - a.z) * fx) || 1;
          const push = (2.5 + Math.min(6, sp * 0.3)) * clamp(ma / mb, 0.4, 1.3), cur = (b.vx * fz - b.vz * fx) * side;
          if (cur < push) { b.vx += fz * side * (push - cur); b.vz -= fx * side * (push - cur); }
          if (kin) { this.traffic.loosen(b); b.panic = 3; }
        } else if (kin) {
          if (imp > 2.2 || pre > 5) { this.traffic.loosen(b); b.panic = 3; }
          else { b.vx = pvx; b.vz = pvz; b.spin = 0; if (b.mode === 'drive') { b.v *= 0.8; } }
        }
        if (b.mode === 'parked') { b.mode = 'loose'; b.looseT = 0; }
        if (imp > 2) {
          const dmg = Math.max(0, imp - 4);
          const share = clamp(mb / (a.spec.mass * 1.5), 0.25, 2.5);
          if (isP) {
            this.impact(a, civ && b.spec.small ? imp * 0.6 : imp, ox, oz);
            this.damage(a, dmg * T.carDamageRatio * Math.min(share, 1.8) * (b.cop ? 0.8 : 1));
            this.damage(b, dmg * (civ ? 1.4 : 2.2) / (civ ? Math.max(share, 0.6) : share) + (a.boost ? 10 : 0));
            if (imp > (b.spec.small ? 16 : 12) && !b.cop && !b.target) this.dropStyle();
            if (b.cop && imp > 6) this.police.add(3, 'Rammed the police');
            else if (kin && imp > 11 && !b.target) this.police.add(2.5, 'Reckless driving');
            if (b.target || b.rival) { this.missions.onRam(b, imp); if (imp > 5) this.addStyle(80, 'Shunt!', 0.06); }
            if (imp > 6 && kin) b.hornT = 0.6;
          } else {
            this.damage(b, dmg * 1.5); this.damage(a, dmg * 0.6);
            if (imp > 6 && dist(a, this.player) < 60) this.emit('crash', { x: ox, z: oz, k: clamp(imp / 25, 0.1, 0.6) });
          }
        }
      }
      // cows do not move for anyone
      for (const w of this.cows) {
        if (Math.abs(w.x - a.x) > 8 || Math.abs(w.z - a.z) > 8) continue;
        const o = overlap(a, w);
        if (!o) continue;
        const ox = o.x, oz = o.z;
        const imp = resolve(a, w, { ...o }, 1, Infinity, 0.2);
        if (imp > 3) {
          w.mood = 2.5;
          if (isP) {
            this.impact(a, imp, ox, oz);
            this.emit('moo', { x: w.x, z: w.z, angry: true });
            if (imp > 6 && this.time - (w.bonk || -9) > 3) { w.bonk = this.time; this.police.add(10, 'Disturbed a cow'); this.dropStyle(); this.emit('toast', { text: 'The cow is unimpressed. The cow is always unimpressed.' }); }
            this.damage(a, imp * 0.8);
          }
        }
      }
    }
    if (isPlayerDriving(this)) for (const [b, st] of this.nearSet) {
      if (this.time - st.t > 0.25 || b.dead) {
        this.nearSet.delete(b);
        if (!st.hit && st.gap < T.nearMissGapM && st.rel > T.nearMissMinMps) {
          this.stats.nearMiss++;
          const close = st.gap < 0.5;
          this.addStyle(T.nearMissPoints * (close ? 1.5 : 1) * (st.onc ? 1.5 : 1), st.onc ? 'Wrong-side shave' : close ? 'Close shave!' : 'Near miss', T.nearMissBoost);
          this.missions.onNearMiss();
          this.emit('nearMiss', { x: b.x, z: b.z, close });
          if (b.mode === 'drive' && this.R() < 0.5) { b.honkCd = 0; this.traffic.honk(b, null); }
        }
      }
    }
  }
  watchNear(a, b, hit) {
    if (b.mode === 'parked' || (b.mode === 'loose' && !b.driver)) return;
    let st = this.nearSet.get(b);
    const rel = Math.hypot(a.vx - b.vx, a.vz - b.vz);
    if (!st) {
      if (!hit && (Math.abs(a.v) < T.nearMissMinMps || Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 14)) return;
      st = { gap: 9, rel: 0, t: 0, hit: false, onc: Math.cos(a.a - b.a) < -0.5 };
    }
    const gap = hit ? 0 : boxGap(a, b);
    if (gap > T.nearMissGapM && !this.nearSet.has(b)) return;
    if (gap <= T.nearMissGapM) { st.t = this.time; st.gap = Math.min(st.gap, gap); st.rel = Math.max(st.rel, Math.max(rel, Math.abs(a.v) * 0.75)); }
    if (hit) { st.hit = true; st.t = this.time + 1; }
    this.nearSet.set(b, st);
  }

  // ------------------------------------------------------------ on foot
  stepFoot(inp, dt) {
    const p = this.player;
    p.rollCd -= dt; p.throwCd -= dt; p.swingT += dt; p.throwT += dt; p.jumpBuf -= dt; p.actBuf -= dt;
    if (p.actBuf <= 0) p.act = null;
    // camera-relative move
    const cy = inp.camYaw || 0, fx = Math.sin(cy), fz = Math.cos(cy);
    let mx = fx * inp.y - fz * inp.x, mz = fz * inp.y + fx * inp.x;
    const mag = Math.min(1, Math.hypot(mx, mz));
    if (mag > 0.01) { const l = Math.hypot(mx, mz); mx /= l; mz /= l; }
    const top = (inp.run || inp.boost ? T.sprintMps : T.runMps);

    // queued actions
    const busy = p.swing >= 0 && p.swingT < T.swingCancelSec;
    if (p.act && p.rollT <= 0) {
      if (p.act === 'roll' && p.rollCd <= 0 && p.ground) {
        p.act = null; p.swing = -1; p.rollT = T.rollSec; p.rollCd = T.rollSec + T.rollCooldownSec;
        if (mag > 0.1) p.a = Math.atan2(mx, mz);
        p.mercy = Math.max(p.mercy, T.rollSec);
        this.emit('roll', { x: p.x, z: p.z });
      } else if (p.act === 'attack' && !busy) { p.act = null; this.attack(mag > 0.1 ? Math.atan2(mx, mz) : p.a); }
    }

    if (p.rollT > 0) {
      p.rollT -= dt;
      const sp = T.rollMps * (0.55 + 0.45 * (p.rollT / T.rollSec));
      p.vx = Math.sin(p.a) * sp; p.vz = Math.cos(p.a) * sp;
    } else {
      let tvx = mx * top * mag, tvz = mz * top * mag;
      if (p.swing >= 0 && p.swingT < T.swingSec) {
        const lunge = p.swingT < 0.12 ? p.lunge || 0 : 0;
        tvx = tvx * 0.25 + Math.sin(p.a) * lunge; tvz = tvz * 0.25 + Math.cos(p.a) * lunge;
      }
      const dvx = tvx - p.vx, dvz = tvz - p.vz, dv = Math.hypot(dvx, dvz);
      const turning = tvx * p.vx + tvz * p.vz < 0;
      let acc = T.runMps / (mag > 0.1 ? T.footAccelSec : T.footStopSec);
      if (turning) acc *= T.footTurnBoost;
      if (!p.ground) acc *= mag > 0.1 ? T.airControlRatio : 0.1;
      const k = dv > 0 ? Math.min(1, (acc * dt) / dv) : 0;
      p.vx += dvx * k; p.vz += dvz * k;
      if (mag > 0.1 && !(p.swing >= 0 && p.swingT < T.swingSec) && p.throwT > 0.25) p.a = dampAngle(p.a, Math.atan2(mx, mz), T.footTurnPerSec, dt);
    }
    // swing resolution
    if (p.swing >= 0) {
      if (!p.swung && p.swingT >= T.swingActiveSec) { p.swung = true; this.landSwing(); }
      if (p.swingT >= T.swingSec) p.swing = -1;
    }
    if (p.swingT > T.swingSec + 0.45) p.combo = 0;

    // jump
    const gH = surface(p.x, p.z, p.y).h;
    if (p.ground) p.coyote = T.on.coyote ? T.coyoteTimeMs / 1000 : 0; else p.coyote -= dt;
    if (p.jumpBuf > 0 && (p.ground || p.coyote > 0) && p.rollT <= 0) {
      p.vy = jumpVel(); p.ground = false; p.coyote = 0; p.jumpBuf = 0; p.cut = false; p.swing = -1;
      this.stats.jumps++; this.emit('jump', { x: p.x, z: p.z });
    }
    if (!p.ground) {
      let g = jumpGravity();
      if (p.vy > 0 && !inp.jump && !p.cut) { if (p.vy < jumpVel() * 0.75) { p.vy *= T.jumpCutRatio; p.cut = true; } }
      if (p.vy < 0) g *= T.fallGravityRatio;
      else if (inp.jump && p.vy < jumpVel() * 0.15) g *= T.apexHangRatio;
      p.vy = Math.max(-30, p.vy - g * dt); p.y += p.vy * dt;
      if (p.y <= gH) { if (p.vy < -4) this.emit('step', { x: p.x, z: p.z, land: true }); p.y = gH; p.vy = 0; p.ground = true; }
    } else if (p.y > gH + 0.4) { p.ground = false; p.vy = 0; p.cut = true; }
    else p.y = gH;

    p.x += p.kvx * dt; p.z += p.kvz * dt; p.kvx = damp(p.kvx, 0, 8, dt); p.kvz = damp(p.kvz, 0, 8, dt);
    moveBody(p, dt, T.footRadiusM);
    this.stats.dist += Math.hypot(p.vx, p.vz) * dt;
    // bodies are solid
    this.traffic.grid.query(p.x, p.z, 8, this.near);
    for (const c of this.near) this.pushOut(p, c);
    for (const w of this.cows) if (Math.abs(w.x - p.x) < 3 && Math.abs(w.z - p.z) < 3) this.pushOut(p, w);

    // pose
    animate(p, dt);
    if (p.rollT > 0) { p.pose = POSE.ROLL; p.poseT = 1 - p.rollT / T.rollSec; }
    else if (p.swing >= 0) { p.pose = POSE.SWING1 + p.swing; p.poseT = Math.min(0.99, p.swingT / T.swingSec + 0.12); }
    else if (p.throwT < 0.35) { p.pose = POSE.THROW; p.poseT = p.throwT / 0.35 * 0.99; }
    else if (!p.ground) p.pose = POSE.AIR;
    else if (p.cheerT > 0) { p.cheerT -= dt; p.pose = POSE.CHEER; }
    else p.pose = mag < 0.1 && this.foes.some((f) => f.hp > 0 && f.state !== 'idle' && dist(f, p) < 8) ? POSE.GUARD : 0;
  }
  pushOut(p, c) {
    if (c.dead || p.y > (c.spec ? c.spec.hgt : 1.4) || c.y > 1.5) return;
    const fx = Math.sin(c.a), fz = Math.cos(c.a), rx = p.x - c.x, rz = p.z - c.z, r = T.footRadiusM;
    const f = rx * fx + rz * fz, l = rx * fz - rz * fx;
    const pf = c.hl + r - Math.abs(f), pl = c.hw + r - Math.abs(l);
    if (pf <= 0 || pl <= 0) return;
    const sp = Math.hypot(c.vx, c.vz);
    if (pl < pf) { const s = Math.sign(l) || 1; p.x += fz * pl * s; p.z -= fx * pl * s; }
    else { const s = Math.sign(f) || 1; p.x += fx * pf * s; p.z += fz * pf * s; }
    if (sp > 6 && c.spec && p.mercy <= 0 && (c.mode === 'ai' || c.mode === 'loose' || sp > 9)) {
      this.hurtPlayer(Math.min(25, sp * 1.2), c);
      p.kvx = c.vx * 0.8; p.kvz = c.vz * 0.8;
    }
  }

  pickFoe(dir, range, cone) {
    const p = this.player; let best = null, bs = Infinity;
    for (const f of this.foes) {
      if (f.hp <= 0 || f.state === 'leave') continue;
      const d = dist(f, p); if (d > range) continue;
      const da = Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - dir));
      if (da > cone && d > 1.5) continue;
      const s = d + da * 3;
      if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  attack(dir) {
    const p = this.player;
    let f = this.pickFoe(dir, T.magnetRangeM + 0.6, T.magnetConeRad) || this.pickFoe(dir, 2.6, 3.2);
    if (!f) {
      const far = this.pickFoe(dir, T.throwMaxM, 0.9) || this.pickFoe(dir, T.throwMaxM * 0.7, 3.2) || this.street.tossTarget(T.throwMaxM + 10) || this.missions.tossTarget(T.throwMaxM);
      if (far && dist(far, p) > T.magnetRangeM) {
        if (p.throwCd > 0) { p.act = 'attack'; p.actBuf = Math.max(p.actBuf, 0.05); return; }
        p.a = Math.atan2(far.x - p.x, far.z - p.z); p.throwCd = T.throwCooldownSec; p.throwT = 0;
        this.toss(p, far, 'coconut', T.throwDamage * (this.has(8) ? 1.5 : 1));
        this.stats.throws++;
        return;
      }
    }
    p.swing = p.combo % 3; p.combo++; p.swingT = 0; p.swung = false; p.lunge = 2;
    if (f && T.on.attackMagnet) { p.a = Math.atan2(f.x - p.x, f.z - p.z); p.lunge = clamp((dist(f, p) - 1.3) / 0.12, 0, 16); }
    else p.a = dir;
    this.emit('swing', { n: p.swing });
  }
  landSwing() {
    const p = this.player, heavy = p.swing === 2;
    const dmg = T.swingDamage[p.swing] * (this.has(8) ? 1.5 : 1);
    let any = false;
    const inArc = this.foes.filter((f) => f.hp > 0 && f.state !== 'tumble' && dist(f, p) < T.swingReachM + 0.4 && Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - p.a)) < T.swingArcRad).sort((a, b) => dist(a, p) - dist(b, p));
    // light swings land on one target; the finisher sweeps the crowd
    for (const f of inArc.slice(0, heavy ? 4 : 1)) {
      const d = dist(f, p) || 1, k = T.knockMps * (heavy ? 1.5 : 0.6);
      this.hurtFoe(f, dmg, ((f.x - p.x) / d) * k, ((f.z - p.z) / d) * k, heavy);
      any = true;
    }
    if (any) { this.stats.hits++; if (T.on.hitStop) this.hitStop = Math.max(this.hitStop, (heavy ? T.hitStopHeavyMs : T.hitStopLightMs) / 1000); this.trauma = Math.min(1, this.trauma + (heavy ? 0.35 : 0.18)); return; }
    // nothing hostile: bystanders, cows and bodywork
    for (const q of this.crowd.list) {
      if (q.state === 'tumble' || q.keep || dist(q, p) > T.swingReachM) continue;
      if (Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.a)) > 1) continue;
      topple(q, Math.sin(p.a) * 5, Math.cos(p.a) * 5, 3);
      this.emit('hit', { x: q.x, z: q.z, heavy }); this.police.add(5, 'Brawling in public'); this.crowd.scare(p.x, p.z, 15);
      return;
    }
    for (const w of this.cows) if (pointBoxDist(p.x + Math.sin(p.a), p.z + Math.cos(p.a), w) < 0.8) {
      w.mood = 2; p.kvx = -Math.sin(p.a) * 9; p.kvz = -Math.cos(p.a) * 9;
      this.emit('moo', { x: w.x, z: w.z, angry: true }); this.emit('toast', { text: 'Bad idea. Cows outrank you here.' }); this.police.add(10, 'Bothered a cow');
      return;
    }
    const c = this.nearestCar(1.6);
    if (c && Math.abs(wrap(Math.atan2(c.x - p.x, c.z - p.z) - p.a)) < 1.2) {
      this.emit('clang', { x: c.x, z: c.z });
      if (c.target) this.missions.onRam(c, 6);
      else if (!c.mine) { this.damage(c, 4); if (c.mode === 'drive') { c.honkCd = 0; this.traffic.honk(c, null); } }
    }
    for (const s of this.smash) if (!s.hit && Math.abs(s.x - p.x) < 2 && Math.abs(s.z - p.z) < 2) this.knock(s, Math.sin(p.a) * 6, Math.cos(p.a) * 6);
  }
  hurtFoe(f, dmg, kx, kz, heavy) {
    if (f.hp <= 0) return;
    f.hp -= dmg; f.flash = 1;
    if (f.state === 'idle') for (const o of this.foes) if (o.group === f.group && o.state === 'idle') o.state = 'chase';
    if (f.type === 'cop') this.police.add(f.hp <= 0 ? 12 : 4, 'Assaulted an officer');
    if (f.hp <= 0) {
      topple(f, kx * 1.3, kz * 1.3, 5.5);
      this.stats.kos++;
      this.emit('ko', { x: f.x, z: f.z, foe: f });
      if (T.on.hitStop) this.hitStop = Math.max(this.hitStop, T.hitStopHeavyMs / 1000);
      if (f.type !== 'cop') {
        this.pickups.push({ kind: this.R() < 0.3 || this.player.hp < 40 ? 'chai' : 'cash', x: f.x, z: f.z, t: 0, v: 50 });
        if (T.on.slowMo && f.group && !this.foes.some((o) => o !== f && o.group === f.group && o.hp > 0)) this.slowMo = 0.7;
      }
      return;
    }
    this.emit('hit', { x: f.x, z: f.z, heavy });
    if (f.F.armor && !heavy) return;
    // poise: a goon who has just been rocked shrugs off the next light jabs
    if (!heavy && (f.poise || 0) > this.time) return;
    if (!heavy) { f.jabs = (f.jabs || 0) + 1; if (f.jabs >= 2) { f.jabs = 0; f.poise = this.time + 2.2; } }
    if (f.F.armor && heavy && dmg < 60) { f.state = 'stagger'; f.t = 0.15; f.vx = kx * 0.4; f.vz = kz * 0.4; return; }
    if (heavy && dmg < 60 && (f.downed || 0) > this.time) { f.state = 'stagger'; f.t = 0; f.vx = kx * 0.5; f.vz = kz * 0.5; return; }
    if (heavy) { f.downed = this.time + 5; topple(f, kx, kz, 3.5); }
    else { f.state = 'stagger'; f.t = 0; f.vx = kx; f.vz = kz; }
  }
  hurtPlayer(n, src, quiet) {
    const p = this.player;
    if (p.down || (p.mercy > 0 && !quiet)) return;
    if (p.car) { this.damage(p.car, n * 0.8); this.emit('clang', { x: p.x, z: p.z }); return; }
    if (this.assist) n *= 0.5;
    // one heavy blow can't drop a healthy player
    if (T.on.lastStand && n >= p.hp && p.hp > 25) n = p.hp - 5;
    p.hp -= n; p.hurtAgo = 0;
    if (T.on.mercy) p.mercy = T.mercySec * (src && src.kind === 'foe' ? 0.5 : 1);
    if (src) { const d = dist(src, p) || 1; p.kvx = ((p.x - src.x) / d) * 6; p.kvz = ((p.z - src.z) / d) * 6; }
    this.trauma = Math.min(1, this.trauma + 0.35);
    this.emit('hurt', { n, x: src ? src.x : p.x, z: src ? src.z : p.z });
    if (p.hp <= 0) { p.hp = 0; this.knockOut('wasted'); }
  }

  toss(from, to, kind, dmg) {
    const sx = from.x, sz = from.z, sy = 1.7;
    const d = Math.hypot(to.x - sx, to.z - sz);
    const mine = kind === 'coconut';
    const sp = mine ? T.throwSpeedMps : 17;
    const t = Math.max(0.25, d / sp);
    const lead = mine ? 1 : 0.6;
    const tx = to.x + (to.vx || 0) * t * lead, tz = to.z + (to.vz || 0) * t * lead;
    const g = 14;
    this.shots.push({ kind, x: sx, y: sy, z: sz, vx: (tx - sx) / t, vz: (tz - sz) / t, vy: (1.0 - sy + 0.5 * g * t * t) / t, g, t: 0, T: t, dmg, mine, tx, tz, target: to });
    this.emit('throw', { x: sx, z: sz, mine });
  }
  stepShots(dt) {
    const p = this.player;
    for (const s of this.shots) {
      s.t += dt; s.vy -= s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.mine) {
        const tg = s.target;
        // gentle homing keeps throws fair on a touch screen
        if (tg && s.t < s.T) { const rem = Math.max(0.05, s.T - s.t); s.vx = damp(s.vx, (tg.x - s.x) / rem, 10, dt); s.vz = damp(s.vz, (tg.z - s.z) / rem, 10, dt); }
        for (const f of this.foes) if (f.hp > 0 && Math.hypot(f.x - s.x, f.z - s.z) < 0.9 && s.y < 2.3) {
          const l = Math.hypot(s.vx, s.vz) || 1; this.hurtFoe(f, s.dmg, (s.vx / l) * 5, (s.vz / l) * 5, false); this.stats.hits++; s.dead = true; break;
        }
        if (!s.dead && tg && tg.spec && pointBoxDist(s.x, s.z, tg) < 0.5) { s.dead = true; if (tg.ghost) this.street.hitTarget(2); else this.missions.onRam(tg, 8); this.emit('clang', { x: s.x, z: s.z }); }
      } else if (s.fx) { if (s.t > s.T) s.dead = true; }
      else if (Math.hypot(p.x - s.x, p.z - s.z) < (p.car ? 1.6 : 0.8) && s.y < 2.2) { this.hurtPlayer(s.dmg, { x: s.x - s.vx, z: s.z - s.vz, kind: 'foe' }); s.dead = true; }
      if (s.y <= 0 || s.t > 3) s.dead = true;
      if (s.dead) this.emit('splat', { x: s.x, y: Math.max(0.1, s.y), z: s.z, kind: s.kind });
    }
    if (this.shots.length) this.shots = this.shots.filter((s) => !s.dead);
  }

  onRunOver(q, c, sp) {
    if (c.driver !== 'player') { if (dist(c, this.player) < 50) this.emit('thud', { x: q.x, z: q.z }); return; }
    this.emit('thud', { x: q.x, z: q.z, self: true });
    this.trauma = Math.min(1, this.trauma + 0.15);
    c.vx *= 0.97; c.vz *= 0.97;
    if (q.kind === 'ped') { this.police.add(6, 'Knocked someone over'); this.crowd.scare(q.x, q.z, 18); this.missions.onCrash(6); }
    else if (q.type !== 'cop') this.addStyle(150, 'Bowled out!', 0.08);
  }

  // ------------------------------------------------------------ failing forward
  busted() { if (!this.player.down) { this.stats.busts++; this.knockOut('busted'); } }
  knockOut(kind) {
    const p = this.player;
    p.down = 3.2; p.downKind = kind; this.clearInput(); this.dropStyle();
    if (p.ride) this.street.hopOff();
    const fine = Math.min(this.save.cash, kind === 'busted' ? 100 + this.police.stars * 100 : 150);
    this.fine = fine;
    this.missions.onDown(kind);
    this.emit('down', { kind, fine });
  }
  respawn() {
    const p = this.player, at = p.downKind === 'busted' ? PLACES.thana : PLACES.hospital;
    if (p.car) { const c = p.car; this.exit(true); c.keep = !!c.mission; }
    this.police.clear();
    this.earn(-this.fine, true);
    Object.assign(p, { hp: T.footMaxHp, down: 0, fall: 0, mercy: 2, kvx: 0, kvz: 0, pose: 0, rollT: 0, swing: -1 });
    this.foes = this.foes.filter((f) => f.type !== 'cop');
    this.shots = [];
    const back = this.missions.retryPoint;
    const dest = back || at;
    this.teleport(dest.x, dest.z, dest.a || 0);
    // never strand the player without wheels
    const n = nearestEdge(dest.x, dest.z);
    const c = this.spawnCar(back?.car || 'scooter', n.d < 3 ? dest.x : p.x, n.d < 3 ? dest.z : p.z, dest.a || 0, 2);
    if (pushCircle(c.x, c.z, 1)) { c.x = n.x; c.z = n.z; }
    c.mine = true; this.enter(c, true);
    this.missions.retryPoint = null;
    this.emit('respawn', { at: dest.name || '' });
  }

  // ------------------------------------------------------------ props & pickups
  knock(s, vx, vz) {
    s.hit = true; s.t = 0; s.vx = vx * 1.1 + this.R.range(-2, 2); s.vz = vz * 1.1 + this.R.range(-2, 2); s.vy = 3 + Math.hypot(vx, vz) * 0.3; s.spin = this.R.range(-9, 9);
    this.emit('smash', { x: s.x, z: s.z, kind: s.kind });
  }
  addBarrier(x, z, a) { this.barriers.push({ kind: 'barrier', x, z, y: 0, a, hw: 1.5, hl: 0.3, vx: 0, vz: 0, vy: 0, rx: 0, spin: 0, hit: false, t: 0, fixed: true }); }
  clearBarriers() { for (const b of this.barriers) b.old = true; }
  stepProps(dt) {
    const p = this.player;
    const run = (s) => {
      if (!s.hit) {
        if (Math.abs(s.x - p.x) > 70 || Math.abs(s.z - p.z) > 70) return;
        for (const c of this.movers) {
          if (Math.abs(c.x - s.x) > 7 || Math.abs(c.z - s.z) > 7) continue;
          if (Math.hypot(c.vx, c.vz) > 2 && pointBoxDist(s.x, s.z, c) < (s.kind === 'barrier' ? 1.2 : 0.5)) {
            this.knock(s, c.vx, c.vz);
            if (c.driver === 'player') {
              this.stats.smashes++;
              const k = s.kind === 'barrier' ? (c.spec.heavy ? 0.95 : 0.8) : 0.985; c.vx *= k; c.vz *= k;
              if (s.kind === 'barrier') { this.damage(c, 4); this.addStyle(120, 'Barricade buster', 0.05); this.trauma = Math.min(1, this.trauma + 0.3); }
            }
            break;
          }
        }
        return;
      }
      s.t += dt;
      if (s.y > 0 || s.vy > 0) {
        s.vy -= 16 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.rx += s.spin * dt; s.a += s.spin * 0.5 * dt;
        if (s.y <= 0) { s.y = 0; if (s.vy < -4) { s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; s.spin *= 0.5; } else { s.vy = 0; s.rx = Math.PI / 2; } }
      }
      if (s.t > 20 && s.hx !== undefined && Math.hypot(s.hx - p.x, s.hz - p.z) > 80) Object.assign(s, { x: s.hx, z: s.hz, a: s.ha, y: 0, rx: 0, hit: false });
    };
    for (const s of this.smash) run(s);
    for (const b of this.barriers) run(b);
    if (this.barriers.length) this.barriers = this.barriers.filter((b) => {
      if (b.hit) return b.t < 8;
      const d = dist(b, p);
      if (d > 220) return false;
      return !b.old || (d < 70 && (b.keepT = (b.keepT || 0) + dt) < 5);
    });
  }

  stepPickups(dt) {
    const p = this.player;
    for (const k of this.pickups) {
      k.t += dt;
      const d = dist(k, p);
      if (d < 7 && k.t > 0.5 && !p.down) {
        const sp = 10 + (7 - d) * 4; k.x += ((p.x - k.x) / (d || 1)) * Math.min(d, sp * dt); k.z += ((p.z - k.z) / (d || 1)) * Math.min(d, sp * dt);
        if (d < 1) {
          k.dead = true;
          if (k.kind === 'chai') p.hp = Math.min(T.footMaxHp, p.hp + 35); else if (k.kind === 'cash') this.earn(k.v); else if (k.kind === 'wrench' && p.car) p.car.hp = p.car.spec.hp;
          this.emit('pickup', { kind: k.kind, x: k.x, z: k.z });
        }
      }
      if (k.t > 40) k.dead = true;
    }
    if (this.pickups.length) this.pickups = this.pickups.filter((k) => !k.dead);
    if (p.down || this.spectator) return;
    const reach = p.car ? 3.6 : 2.2;
    for (const k of KITES) {
      if (this.save.kites & (1 << k.id) || Math.abs(k.x - p.x) > reach || Math.abs(k.z - p.z) > reach) continue;
      this.save.kites |= 1 << k.id; this.earn(200, true);
      const n = bitCount(this.save.kites);
      if (n === KITES.length) this.earn(5000, true);
      this.emit('kite', { n, of: KITES.length, x: k.x, z: k.z });
    }
    CHAI.forEach((c, i) => {
      this.chaiCd[i] -= dt;
      if (this.chaiCd[i] > 0 || Math.abs(c.x - p.x) > 5 || Math.abs(c.z - p.z) > 5) return;
      if (p.hp >= T.footMaxHp && this.boost > 0.95) return;
      if (dist(c, p) > (p.car ? 5 : 2.5)) return;
      this.chaiCd[i] = 30; p.hp = T.footMaxHp; this.boost = 1;
      this.emit('pickup', { kind: 'chai', x: c.x, z: c.z, text: 'Cutting chai! Health and boost topped up.' });
    });
    if (p.car && this.garageCd <= 0) for (const g of GARAGES) {
      if (dist(g, p) > 7) continue;
      const c = p.car, hurt = c.hp < c.spec.hp * 0.95, hot = this.police.stars > 0;
      if (!hurt && !hot) continue;
      if (hot && this.police.floor) { this.garageCd = 5; this.emit('toast', { text: 'Ustad won’t touch a ride this famous. Finish the job!' }); continue; }
      const cost = hot ? 100 * this.police.stars : 0;
      if (this.save.cash < cost) { this.garageCd = 5; this.emit('toast', { text: `A respray costs ₹${cost}.` }); continue; }
      this.garageCd = 8;
      if (cost) this.earn(-cost);
      c.hp = c.spec.hp; c.wrecked = false;
      if (hot) { this.police.clear(true); if (!['taxi', 'jeep', 'copbike', 'classic'].includes(c.spec.key)) { c.color = [0xe91e63, 0x00bcd4, 0x8bc34a, 0xff9800, 0x7c4dff, 0xfafafa][this.R.int(0, 5)]; } }
      this.emit('respray', { x: c.x, z: c.z, cost, hot });
    }
  }

  // ------------------------------------------------------------ context action
  context() {
    const p = this.player;
    if (p.down) return null;
    const m = this.missions.context();
    if (m && !m.minor) return m;
    return this.street.context() || m || this.cowContext();
  }
  cowContext() {
    const p = this.player;
    if (p.car || p.ride) return null;
    for (const w of this.cows) if (Math.abs(w.x - p.x) < 3.5 && Math.abs(w.z - p.z) < 3.5 && !w.follow && pointBoxDist(p.x, p.z, w) < 1.8)
      return { label: 'Pat the cow', short: 'Pat', fn: () => this.pat(w) };
    return null;
  }
  pat(w) {
    const p = this.player;
    w.mood = 1.2; p.a = Math.atan2(w.x - p.x, w.z - p.z);
    this.emit('moo', { x: w.x, z: w.z, happy: true });
    if (!w.blessed || this.time - w.blessed > 120) {
      w.blessed = this.time; p.hp = Math.min(T.footMaxHp, p.hp + 20); this.boost = Math.min(1, this.boost + 0.3);
      this.emit('toast', { text: 'You receive a gentle blessing. +20 health' });
    } else this.emit('toast', { text: 'She acknowledges you. Barely.' });
  }
  use() {
    const c = this.context();
    if (c) { c.fn(); this.emit('use', {}); }
    else if (this.player.car) this.horn();
    else this.emit('deny', { why: '' });
  }

  buy(i) {
    const k = PERKS[i];
    if (!k || this.has(k.bit) || this.save.cash < k.cost) return false;
    this.save.perks |= k.bit; this.earn(-k.cost); this.emit('buy', { perk: k });
    return true;
  }
  addFoe(type, x, z, o) { const f = makeFoe(type, x, z, o); const h = pushCircle(x, z, 0.5); if (h) { f.x = h.x; f.z = h.z; } this.foes.push(f); return f; }
}
const LOOSE = { gas: 0, steer: 0, hand: false, loose: true };
const isPlayerDriving = (g) => !!g.player.car && !!g.nearSet;
export const bitCount = (n) => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };
