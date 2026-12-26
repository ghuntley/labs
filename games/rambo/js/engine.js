import * as T from '../vendor/three-0.170.0.module.min.js';
import { environment, wetFloor, compositor } from './shaders.js';
import { compound } from './world.js';
import { soldier, nameplate, topple } from './rambo.js';
import { mercenaries } from './npcs.js';
import { effects } from './gore.js';
import {
  guns,
  SAW,
  SHIELD_TIME,
  weaponIndex,
  clearSpawn,
  guardZone,
  repel,
  range,
  tier,
  angle,
  trace,
  clamp,
  move,
  points,
  spawnPoint,
  snapshot,
  hitTuple,
  incomingHit,
  confirmedKill,
} from './rules.js';
import { shoot, shred } from './weapons.js';
import { hud } from './hud.js';
import { tuning } from './tuning.js';
import { vec } from './kit.js';

const rival = id => `RAMBO-${id}`;
const shotDir = (from, to) => vec(to.x - from.x, 0, to.z - from.z).normalize();
const atChest = a => vec(a.x, 1.28, a.z);
// A sum of small steps can leave a sub-nanosecond remainder at the boundary.
const epsilonSec = 1e-9;
const timer = (a, key, dt) => {
  const left = a[key] - dt;
  a[key] = left > epsilonSec ? left : 0;
};

export class Game {
  constructor(options) {
    Object.assign(this, options);
  }
  init() {
    const context = this.canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!context?.getContextAttributes()) throw new Error('WebGL 2 unavailable or context lost');
    this.renderer = new T.WebGLRenderer({ canvas: this.canvas, context });
    // Three normally logs a failed link and continues with a blank frame.
    this.renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      const logs = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)];
      throw new Error(`Shader link failed: ${logs.join('\n')}`);
    };
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(56, 1, 0.035, 132);
    this.key = environment(this.scene);
    this.walls = compound(this.scene);
    this.reflect = wetFloor(this.scene, this.walls);
    this.post = compositor(this.renderer, this.scene, this.camera);
    this.lamp = new T.PointLight(0xff9f3c, 0, 6);
    this.scene.add(this.lamp);
    this.fx = effects(this.scene, this.walls, this.audio);
    this.hud = hud(this.walls);
    this.player = { rig: soldier(this.scene) };
    this.npcs = mercenaries(this);
    this.peers = new Map();
    this.spares = [];
    this.tracer = vec();
    this.resize();
  }
  dispose() {
    this.running = false;
    if (!this.renderer) return;
    // Shared materials and textures retain renderer listeners until disposed.
    this.scene?.traverse(({ geometry, material, shadow }) => {
      geometry?.dispose();
      material?.map?.dispose();
      material?.bumpMap?.dispose();
      material?.dispose();
      shadow?.dispose();
    });
    this.post?.dispose();
    const gl = this.renderer.getContext();
    if (!gl.isContextLost()) {
      this.renderer.resetState();
      // getContext returns the same context on retry. Three's resetState
      // leaves these CanvasTexture flags set, invalid for its next texImage3D.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
    this.renderer.dispose();
  }
  resize() {
    this.resizePending = false;
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    this.touch = w <= 760 || navigator.maxTouchPoints > 0 || !!window.matchMedia?.('(pointer:coarse)').matches;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 72 : 56;
    this.camera.updateProjectionMatrix();
    const max = this.renderer.capabilities.maxTextureSize;
    this.cap = Math.min(window.devicePixelRatio || 1, 2, max / Math.max(w, h), Math.sqrt(2380000 / (w * h)));
    this.ratio = Math.min(this.ratio ?? (this.touch ? 1.28 : 1.5), this.cap);
    const a = Math.max(2, Math.round(w * this.ratio)),
      b = Math.max(2, Math.round(h * this.ratio));
    this.renderer.setSize(a, b, false);
    this.post.resize(a, b);
  }
  start(record) {
    if (!this.renderer) this.init();
    if (this.resizePending) this.resize();
    this.deploying = true;
    this.record = { ...record };
    this.time = this.hitstop = this.stride = this.trauma = this.red = this.smokeTimer = 0;
    this.reflectionSec = this.resolutionSec = 0;
    this.costSec = tuning.renderBudgetSec;
    this.boom = 2.4;
    this.running = true;
    this.hud.clear();
    this.fx.clear();
    this.releasePeers();
    this.lamp.intensity = 0;
    Object.assign(this.player, { w: record.weapon, k: 0, d: 0, score: 0, f: 0, p: 0, death: null });
    this.npcs.reset();
    this.spawn();
    this.npcs.spawn();
    this.key.shadow.needsUpdate = true;
    this.follow(0.01);
    this.draw(0);
    // Allocation failures (including the shadow and reflection passes) can
    // be GL errors, not JS exceptions. Check once, not in the render loop.
    const gl = this.renderer.getContext();
    const error = gl.getError();
    if (error !== gl.NO_ERROR || gl.isContextLost()) throw new Error(`WebGL first frame failed (${error})`);
  }
  clearControls(releaseLock = true) {
    this.fireBufferSec = 0;
    this.input.clear(releaseLock);
  }
  spawn() {
    // Discard presses made while down without exiting pointer lock (which pauses).
    this.clearControls(false);
    const p = this.player;
    const [x, z, yaw] = spawnPoint(this.seat || 1, p.d, this.targets(), this.walls, p.d ? p : null);
    Object.assign(p, {
      x,
      z,
      yaw,
      pitch: -0.055,
      hp: 100,
      shield: SHIELD_TIME,
      stagger: 0,
      camp: 0,
      rev: 0,
      grind: 0,
      exhaust: 0,
      life: 0,
      rounds: guns.map(g => g.mag),
      cool: 0,
      reload: 0,
      flash: 0,
      speed: 0,
      kick: 0,
      boost: 0,
      puffTimer: 0,
      dead: 0,
      fall: 0,
      vy: 0,
    });
    p.rig.reset();
    p.rig.pose(p, 0, this.time);
    this.boom = 2.4;
    this.arrival(p);
  }
  arrival(source) {
    this.fx.wave(source);
    // Don't move a proxy: its next network sample would undo the impulse.
    clearSpawn(source, [this.player, ...this.npcs.roster], this.walls);
  }
  exhaust(a, dt) {
    if (a.w !== SAW || (a.exhaust -= dt) > 0) return;
    this.fx.exhaust(a.rig.exhaust.getWorldPosition(this.tracer), a.yaw, a.rev > 0);
    a.exhaust = a.rev > 0 ? 0.055 : 0.19;
  }
  save() {
    this.record.weapon = this.player.w;
    this.checkpoint({ ...this.record });
  }
  light(pos, strength) {
    this.lamp.position.copy(pos);
    this.lamp.intensity = tuning.reducedEffects ? 0 : 24 * strength;
  }
  targets() {
    return [...this.peers.values(), ...this.npcs.roster].filter(a => a.hp > 0 && a.rig.root.visible);
  }
  follow(dt) {
    const { player: p, camera } = this;
    const right = Math.cos(p.yaw),
      front = Math.sin(p.yaw),
      step = Math.sin(this.stride),
      walk = Math.min(1, p.speed * 0.3);
    const shoulder = clamp(camera.aspect * 0.53, 0.425, 0.738);
    const back = 1.91 + Math.min(0.42, Math.max(0, 1 - camera.aspect));
    const start = vec(p.x, 1.63, p.z);
    const arm = vec(
      right * shoulder - front * back,
      0.146 - p.pitch * 1.16,
      front * shoulder + right * back
    );
    const len = arm.length();
    arm.normalize();
    const max = trace(this.walls, start, arm, len, 0.18).t;
    this.boom = Math.min(max, this.boom + (max - this.boom) * (1 - Math.exp(-dt * 13)));
    camera.position.copy(start).addScaledVector(arm, this.boom);
    p.rig.root.visible = p.hp > 0 && this.boom > 0.81;
    // Shoot through the same centre ray with or without effects. Keep recoil
    // on the rig and put camera feedback on roll, never random pitch or yaw.
    const roll = step * walk * tuning.strideRollRad +
      this.trauma * Math.sin(this.time * tuning.impactRollRadPerSec) * tuning.impactRollRad;
    camera.rotation.set(p.pitch, -p.yaw, tuning.reducedEffects ? 0 : roll, 'YXZ');
    camera.updateMatrixWorld();
  }
  fire(carrySec = 0) {
    const { player: p } = this,
      gun = guns[p.w];
    p.shield = 0; // Even a miss or a free-running saw breaks protection.
    p.f++;
    p.cool = gun.interval - carrySec;
    this.fireBufferSec = 0;
    let hits;
    if (p.w === SAW) {
      p.rev = 0.21;
      this.trauma = Math.max(this.trauma, 0.13);
      hits = shred(this);
    } else {
      p.rounds[p.w]--;
      p.kick = p.w ? 1.35 : 0.77;
      p.flash = 0.067;
      this.trauma = p.w ? 0.9 : 0.43;
      this.audio.shot(p.w);
      const pos = p.rig.flame.getWorldPosition(this.tracer);
      this.light(pos, p.w ? 2 : 1);
      this.fx.eject(pos.add(vec(-Math.sin(p.yaw) * 0.87, 0.04, Math.cos(p.yaw) * 0.87)), p.yaw, p.w);
      hits = shoot(this, this.camera.position, this.camera.getWorldDirection(vec()));
    }
    if (hits.length) this.net.emit({ shot: p.f, w: p.w, hits });
  }
  hit(a, info) {
    const { player: p } = this,
      { distance, hit, damage, head } = info;
    const dir = shotDir(p, a);
    if (a.shield > 0) {
      this.fx.spark(hit, true);
      if (!p.stagger) {
        repel(p, a, this.walls, 1.35);
        this.trauma = 0.48;
        this.hud.event('Shield bounce  /  Back off');
      }
      return;
    }
    const saw = p.w === SAW;
    if (saw) this.fx.grind(hit, dir);
    if (a.id) {
      const tuple = hitTuple(a, info);
      a.shots.push({ shot: p.f, life: p.d, targetLife: a.state.d, cm: tuple[3], head, w: p.w });
      if (a.shots.length > 24) a.shots.shift();
      if (!saw) this.fx.burst(hit, dir, tuple[3] / 100, false);
      this.hud.mark(false);
      return tuple;
    }
    a.hp = Math.max(0, a.hp - damage);
    a.stagger = saw ? 0.12 : 0.31;
    a.wind = 0;
    a.alert = true;
    this.hud.mark(!a.hp);
    if (!saw || !a.hp) this.fx.burst(hit, dir, distance, !a.hp, { head, shotgun: p.w === 1, rig: a.rig });
    if (!a.hp) {
      const full = tier(distance) === 2;
      a.rig.root.visible = !full;
      a.corpse = full ? 0 : 8;
      a.crouch = 0;
      this.reward(distance, head, false);
    }
  }
  reward(distance, head, pvp, currentLife = true, w = this.player.w) {
    const { player: p, record: r } = this,
      full = tier(distance) === 2;
    const value = points(distance, head, pvp, w);
    if (currentLife) p.life = Math.min(999, p.life + 1);
    p.k++;
    p.score = Math.min(9999999, p.score + value);
    r.bestStreak = Math.max(r.bestStreak, p.life);
    r.bestScore = Math.max(r.bestScore, p.score);
    for (const key of ['totalKills', ...(full ? ['totalGibs'] : []), ...(pvp ? ['pvpKills'] : [])])
      r[key] = Math.min(1e9, r[key] + 1);
    if (full) {
      this.hitstop = tuning.killStopSec;
      this.trauma = 1.25;
    }
    if (currentLife && p.life % 5 === 0) {
      this.audio.streak();
      this.hud.call(`${p.life} kill streak`);
    }
    this.hud.event(
      `${w === SAW ? 'Shredded' : pvp ? 'PvP kill' : full ? 'Obliterated' : head ? 'Headshot' : 'Kill'}  +${value}   /   ${distance.toFixed(1)} m`
    );
  }
  incoming(event, sender) {
    // An event can beat the shooter's next motion sample. Let a defender
    // return fire immediately rather than penalizing them for that latency.
    const attacker = this.peers.get(sender);
    if (attacker && event.shot > attacker.state.f) attacker.shield = 0;
    const from = attacker ?? this.player;
    if (event.w === SAW) {
      // Bystanders see contact too. Only a victim's snapshot confirms a kill.
      for (const [id, life] of event.hits) {
        const a = this.peers.get(id);
        if (a?.hp && a.state.d === life && !a.shield) this.fx.grind(atChest(a), shotDir(from, a));
      }
    }
    const hit = incomingHit(event, sender, this.seat, this.player.d);
    if (!hit) return;
    this.damage(hit.damage, hit.death.cm / 100, from, hit.death);
  }
  damage(amount, distance, from, verdict) {
    const p = this.player;
    if (p.hp <= 0 || !this.running) return;
    if (p.shield > 0) {
      this.fx.spark(atChest(p), true);
      if (!verdict) repel(from, p, this.walls, 1.35);
      return;
    }
    p.hp = Math.max(0, p.hp - amount);
    this.red = 0.84;
    this.trauma = 0.61;
    const pos = atChest(p),
      dir = shotDir(from, p);
    if (!p.hp) {
      p.death = verdict ?? { by: 0, shot: 0, cm: Math.round(distance * 100), w: from.w, head: false };
      p.d++;
      this.clearControls(false);
      p.dead = 2.5;
      p.rev = p.grind = 0;
      this.audio.saw?.(false);
      this.fatalEffect(p, dir, p.death);
      const action = verdict?.w === SAW ? 'sawed you apart' : 'took you out';
      this.hud.feed(verdict ? `${rival(verdict.by)} ${action}` : 'Downed by a mercenary');
      if (this.seat) this.net.send(snapshot(p));
      p.speed = p.flash = p.kick = 0;
      this.save();
      this.lifeEnd();
    } else {
      if (verdict?.w === SAW) this.fx.grind(pos, dir);
      else if (verdict) this.fx.burst(pos, dir, distance, false);
      else this.audio.splat(false, false);
    }
  }
  fatalEffect(actor, dir, { cm, head, w }) {
    if (w === SAW) this.fx.grind(atChest(actor), dir);
    this.fx.burst(atChest(actor), dir, cm / 100, true, { hero: true, shotgun: w === 1, head, rig: actor.rig });
    actor.rig.root.visible = tier(cm / 100) !== 2;
  }
  removePeer(a) {
    a.rig.root.visible = false;
    a.label.dispose();
    this.spares.push(a.rig);
    this.peers.delete(a.id);
  }
  releasePeers() {
    for (const a of this.peers.values()) this.removePeer(a);
    this.seat = null;
    this.hud.live(0);
  }
  peerDeath(a, state) {
    const { by, cm, head, w } = state.death;
    const source = by === this.seat ? this.player : this.peers.get(by);
    this.fatalEffect(a, shotDir(source ?? this.player, a), state.death);
    const shot = confirmedKill(state, this.seat, a.shots);
    if (shot) {
      this.reward(cm / 100, head, true, shot.life === this.player.d, w);
      this.hud.mark(true);
      this.hud.feed(`You ${w === SAW ? 'shredded' : tier(cm / 100) === 2 ? 'blew up' : 'killed'} ${rival(a.id)}`);
    } else if (by && by !== this.seat) {
      this.hud.feed(`${rival(by)} ${w === SAW ? 'shredded' : 'killed'} ${rival(a.id)}`);
    }
    a.shots.length = 0;
  }
  receive(members, id) {
    const joining = !this.seat;
    this.seat = id;
    this.hud.live(members.length);
    for (const a of this.peers.values()) {
      if (members.some(m => m.seatId === a.id)) continue;
      this.hud.feed(`${rival(a.id)} left the yard`);
      this.removePeer(a);
    }
    for (const { seatId, seq, state: s } of members) {
      if (seatId === id || !s) continue;
      let a = this.peers.get(seatId);
      if (!a) {
        const rig = this.spares.pop() || soldier(this.scene);
        a = { id: seatId, rig, label: nameplate(rig, rival(seatId)), shots: [], seq: 0 };
        this.peers.set(seatId, a);
        this.hud.feed(`${rival(seatId)} dropped in`);
      }
      if (seq <= a.seq) continue;
      const prev = a.state;
      // The first sample establishes a baseline, not a history of hits to replay.
      if (prev && s.d > prev.d) this.peerDeath(a, s);
      const newLife = !prev || (s.hp && (!prev.hp || s.d !== prev.d));
      if (newLife) {
        a.x = s.x / 100;
        a.z = s.z / 100;
        a.yaw = s.yaw / 1000;
        a.fall = a.kick = a.flash = a.boost = a.exhaust = 0;
        // Only a new arrival or a life transition emits a pulse. The first
        // snapshot on attach/resume must not replay old spawn impulses.
        if (s.hp && !joining && (prev || (seq === 1 && s.shield > 2200))) this.arrival(a);
        a.rig.reset();
        a.rig.root.visible = !!s.hp;
      }
      a.seq = seq;
      a.state = s;
      a.hp = s.hp;
      a.w = s.w;
      // Late samples can't restore protection broken by a live hit event.
      a.shield = Math.min(s.shield / 1000, newLife ? SHIELD_TIME : a.shield);
      a.rev = s.rev ? 0.32 : 0;
      a.fromX = a.x;
      a.fromZ = a.z;
      a.fromYaw = a.yaw;
      a.sample = this.time;
      a.label.sprite.visible = !!s.hp;
      if (prev && s.hp && s.w !== SAW && s.f > prev.f) {
        a.flash = 0.072;
        a.kick = 1;
        this.audio.shot(s.w, true);
      }
      if (prev && s.p > prev.p) a.boost = 5;
    }
    if (joining) {
      const p = this.player;
      // Never reset health, ammo, waves or score on attachment. Only shift
      // an untouched start or resolve a direct overlap on reconnect.
      const fresh = this.deploying && this.time < 1.5 && !p.d;
      const overlap = [...this.peers.values()].some(a => a.hp && range(p, a) < 1);
      if (p.hp && members.length > 1 && (fresh || overlap)) {
        [p.x, p.z, p.yaw] = spawnPoint(id, p.d, this.targets(), this.walls);
        if (fresh) this.arrival(p);
        this.boom = 2.4;
      }
      this.deploying = false;
    }
  }
  peersTick(dt) {
    for (const a of this.peers.values()) {
      const s = a.state,
        f = Math.min(1, (this.time - a.sample) / 0.1);
      a.x = a.fromX + (s.x / 100 - a.fromX) * f;
      a.z = a.fromZ + (s.z / 100 - a.fromZ) * f;
      a.yaw = a.fromYaw + angle(s.yaw / 1000 - a.fromYaw) * f;
      a.speed = f < 1 ? Math.hypot(a.fromX - a.x, a.fromZ - a.z) * 10 : 0;
      a.kick *= Math.exp(-10 * dt);
      a.flash -= dt;
      a.boost -= dt;
      timer(a, 'rev', dt);
      if (!a.rig.root.visible) continue;
      if (!s.hp) topple(a, dt);
      a.rig.pose(a, dt, this.time);
      if (!s.hp) continue;
      this.exhaust(a, dt);
      if (a.w !== SAW && a.flash > 0) this.light(a.rig.flame.getWorldPosition(this.tracer), 0.6);
      if (a.boost > 4 || Math.random() < dt * 6) this.fx.smoke(a.rig.ember.getWorldPosition(this.tracer), a.boost > 4);
    }
  }
  aim({ dx, dy }) {
    const p = this.player;
    if (dx || dy) this.deploying = false;
    p.yaw = angle(p.yaw + dx);
    p.pitch = clamp(p.pitch + dy, tuning.minPitchRad, tuning.maxPitchRad);
  }
  control(dt, i) {
    const p = this.player;
    if (i.x || i.z || i.shoot) this.deploying = false;
    this.aim(i);
    if (p.stagger || i.cancelFire || !tuning.fireBufferEnabled) this.fireBufferSec = 0;
    timer(p, 'stagger', dt);
    timer(p, 'rev', dt);
    timer(p, 'grind', dt);
    const speed = (dt * (p.stagger ? 1 : p.boost > 0 ? 4.85 : 3.96)) / Math.max(1, Math.hypot(i.x, i.z));
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    // Let the bite pull us in instead of running straight through a victim
    // between ticks. Strafing, backing out and releasing Fire stay instant.
    const advance = p.grind && i.shoot && i.z > 0 ? i.z * 0.14 : i.z;
    p.speed = move(p, (i.x * cos + advance * sin) * speed, (i.x * sin - advance * cos) * speed, this.walls) / dt;
    this.stride += dt * p.speed * 2.72;
    const camp = p.camp;
    if (guardZone(p, dt, this.walls)) this.hud.event('Drop zone cleared');
    else if (camp < 5 && p.camp >= 5) this.hud.event('Leave the drop zone');
    timer(p, 'boost', dt);
    timer(p, 'puffTimer', dt);
    timer(p, 'flash', dt);
    const prev = p.cool;
    timer(p, 'cool', dt);
    if (p.w === 1 && prev > 0.57 && p.cool <= 0.57) this.audio.rack();
    p.kick *= Math.exp(-dt * 12);
    if (i.swap != null) {
      const w = weaponIndex(p.w, i.swap);
      if (w !== p.w) {
        p.w = w;
        this.fireBufferSec = 0;
        p.reload = p.flash = p.kick = p.rev = p.grind = 0;
        p.cool = w === SAW ? Math.min(p.cool, guns[SAW].interval) : tuning.equipSec;
        if (w !== SAW) this.audio.rack();
      }
    }
    if (i.puff && !p.puffTimer) {
      p.p++;
      p.boost = 5;
      p.puffTimer = 15;
      this.audio.inhale();
      this.hud.event('Swagger  /  Damage + reload ↑');
    }
    const reloadRate = p.boost > 0 ? tuning.boostedReloadRatio : 1;
    const reloadSec = p.reload / reloadRate;
    if (p.reload > 0) {
      timer(p, 'reload', dt * reloadRate);
      if (!p.reload) {
        p.rounds[p.w] = guns[p.w].mag;
        this.audio.rack();
      }
    } else if (p.w !== SAW && (i.reload || !p.rounds[p.w]) && p.rounds[p.w] < guns[p.w].mag) {
      this.fireBufferSec = 0;
      p.reload = guns[p.w].reload;
      this.audio.rack();
    }
    // Compare the two deadlines *before* subtracting dt: recovery and expiry
    // can fall in the same step. Only a fresh gun press queues a single shot.
    const queued = this.fireBufferSec > 0 && Math.max(prev, reloadSec) <= this.fireBufferSec + epsilonSec;
    timer(this, 'fireBufferSec', dt);
    if (i.trigger && tuning.fireBufferEnabled && p.w !== SAW && !p.stagger) this.fireBufferSec = tuning.fireBufferSec;
    this.follow(dt);
    p.rig.pose(p, dt, this.time);
    if ((i.shoot || queued) && !p.cool && !p.reload && !p.stagger) {
      // Preserve only the fraction of an interval overshot during a hold.
      // Never bank idle time, replay missed shots or accelerate a fresh tap.
      const repeat = tuning.steadyCadenceEnabled && i.shoot && !i.trigger && prev > 0 && !reloadSec &&
        i.swap == null && dt <= tuning.maxCadenceStepSec;
      this.fire(repeat ? Math.max(0, dt - prev) : 0);
      p.rig.pose(p, 0, this.time);
    }
    this.audio.saw?.(p.w === SAW, p.rev > 0, p.grind > 0);
    this.exhaust(p, dt);
    if ((this.smokeTimer -= dt) <= 0) {
      const puff = p.boost > 4.03;
      this.fx.smoke(p.rig.ember.getWorldPosition(vec()), puff);
      this.smokeTimer = puff ? 0.023 : 0.093;
    }
  }
  update(dt, elapsed = dt) {
    if (!this.running) return;
    // setSize clears the drawing buffer. Only do it before a fresh render,
    // never between presenting the frame and the browser compositing it.
    if (this.resizePending) this.resize();
    const p = this.player;
    // Use real playing time, not capped physics steps: low FPS and kill
    // freezes must not buy extra protection against live players.
    timer(p, 'shield', elapsed);
    for (const a of this.peers.values()) timer(a, 'shield', elapsed);
    this.red = Math.max(0, this.red - dt * 1.77);
    this.trauma *= Math.exp(-dt * 11);
    this.lamp.intensity = tuning.reducedEffects ? 0 : this.lamp.intensity * Math.exp(-dt * 24);
    const renderSec = dt;
    if (this.hitstop > 0) {
      const stoppedSec = Math.min(this.hitstop, dt);
      timer(this, 'hitstop', stoppedSec);
      dt -= stoppedSec;
      if (p.hp && tuning.liveAimEnabled) {
        this.aim(this.input.sampleAim(stoppedSec));
        if (!dt) {
          this.follow(stoppedSec);
          p.rig.pose(p, 0, this.time);
        }
      }
      if (!dt) return this.draw(renderSec);
    }
    this.time += dt;
    if (this.seat) this.peersTick(dt);
    if (p.hp > 0) {
      this.control(dt, this.input.sample(dt));
      this.npcs.update(dt);
    } else {
      p.dead -= dt;
      if (p.rig.root.visible) {
        topple(p, dt);
        p.rig.pose(p, dt, this.time);
      }
      this.camera.rotation.x = Math.max(-0.48, this.camera.rotation.x - dt * 0.54);
      if (p.dead <= 0) {
        this.spawn();
        this.follow(dt);
        this.lifeStart();
      }
    }
    if (this.seat) this.net.send(snapshot(p));
    this.fx.update(dt, this.camera);
    this.draw(renderSec);
  }
  draw(dt) {
    const p = this.player;
    this.hud.update(this);
    // Don't raise reflection work on high-refresh displays. Back off further
    // on a slow GPU, before lowering the whole scene's resolution.
    this.costSec += (dt - this.costSec) * (1 - Math.exp(-dt / tuning.costSmoothingSec));
    this.reflectionSec -= dt;
    if (this.reflectionSec <= epsilonSec) {
      this.reflect(this.renderer, this.camera);
      const period = this.touch ? tuning.touchReflectionPeriodSec : tuning.reflectionPeriodSec;
      const load = Math.max(1, this.costSec / tuning.renderBudgetSec);
      this.reflectionSec = Math.max(0, this.reflectionSec + period * load);
    }
    const pulse = p.hp < 31 ? 0.24 + 0.19 * Math.sin(this.time * 6) : 0;
    if (tuning.reducedEffects) this.post.draw(this.time, 0, 0);
    else this.post.draw(this.time, Math.max(this.red, pulse), this.trauma);
    this.resolutionSec += dt;
    if (this.resolutionSec + epsilonSec >= tuning.resolutionCheckSec) {
      this.resolutionSec -= tuning.resolutionCheckSec;
      const last = this.ratio;
      this.ratio = clamp(
        last + (this.costSec > tuning.scaleDownAboveSec ? -0.13 : this.costSec < tuning.scaleUpBelowSec ? 0.06 : 0),
        Math.min(this.cap, 0.57),
        this.cap
      );
      if (Math.abs(last - this.ratio) > 0.01) this.resizePending = true;
    }
  }
}
