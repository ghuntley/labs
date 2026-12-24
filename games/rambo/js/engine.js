import * as T from 'three';
import { environment, wetFloor, compositor } from './shaders.js';
import { compound } from './world.js';
import { soldier, nameplate, topple } from './rambo.js';
import { mercenaries } from './npcs.js';
import { effects } from './gore.js';
import { guns, range, tier, angle, trace, clamp, move, points, spawns, snapshot } from './rules.js';
import { shoot } from './weapons.js';
import { hud } from './hud.js';
import { vec } from './kit.js';

const empty = { x: 0, z: 0, dx: 0, dy: 0, swap: null };
const shotDir = (from, to) => vec(to.x - from.x, 0, to.z - from.z).normalize();
const atChest = a => vec(a.x, 1.28, a.z);
const timer = (a, key, dt) => {
  a[key] = Math.max(0, a[key] - dt);
};

export class Game {
  constructor(options) {
    Object.assign(this, options);
    this.touch = matchMedia('(pointer:coarse)').matches || innerWidth <= 760;
    this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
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
    this.ratio = Math.min(devicePixelRatio, this.touch ? 1.28 : 1.5);
    this.resize();
    window.addEventListener('resize', () => {
      this.resizePending = true;
    });
  }
  resize() {
    this.resizePending = false;
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    this.touch = matchMedia('(pointer:coarse)').matches || w <= 760;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 72 : 56;
    this.camera.updateProjectionMatrix();
    this.cap = Math.min(devicePixelRatio, 2, Math.sqrt(2380000 / (w * h)));
    this.ratio = Math.min(this.ratio, this.cap);
    const a = Math.max(2, Math.round(w * this.ratio)),
      b = Math.max(2, Math.round(h * this.ratio));
    this.renderer.setSize(a, b, false);
    this.post.resize(a, b);
  }
  start(record, seat) {
    if (this.resizePending) this.resize();
    this.online = seat != null;
    this.seat = seat ?? 0;
    this.record = { ...record };
    this.time = this.hitstop = this.stride = this.trauma = this.red = this.frame = this.cost = this.smokeTimer = 0;
    this.boom = 2.4;
    this.running = true;
    this.hud.clear();
    this.fx.clear();
    this.releasePeers();
    this.lamp.intensity = 0;
    Object.assign(this.player, { w: record.weapon, k: 0, d: 0, score: 0, f: 0, p: 0, hs: 0, ht: '', hd: 0, hr: 0 });
    this.spawn();
    this.npcs.reset();
    this.key.shadow.needsUpdate = true;
    this.follow(0.01);
    this.draw(0);
  }
  spawn() {
    const p = this.player;
    let point = spawns[(this.seat + p.d) % spawns.length];
    if (p.d && this.online) {
      const enemies = this.targets();
      const clearance = ([x, z]) => Math.min(...enemies.map(a => range({ x, z }, a)));
      point = spawns.reduce((best, next) => (clearance(next) > clearance(best) ? next : best), point);
    }
    const [x, z, yaw] = point;
    Object.assign(p, {
      x,
      z,
      yaw,
      pitch: -0.055,
      hp: 100,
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
  }
  save() {
    this.record.weapon = this.player.w;
    this.checkpoint({ ...this.record });
  }
  light(pos, strength) {
    this.lamp.position.copy(pos);
    this.lamp.intensity = 24 * strength;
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
    const shoulder = clamp(camera.aspect * 0.53, 0.425, 0.738) + step * 0.039 * walk;
    const back = 1.91 + Math.min(0.42, Math.max(0, 1 - camera.aspect)) - 0.14 * p.kick;
    const start = vec(p.x, 1.63, p.z);
    const arm = vec(
      right * shoulder - front * back,
      0.146 - p.pitch * 1.16 + 0.031 * Math.abs(step) * walk + 0.008 * Math.sin(this.time * 2),
      front * shoulder + right * back
    );
    const len = arm.length();
    arm.normalize();
    const max = trace(this.walls, start, arm, len, 0.18).t;
    this.boom = Math.min(max, this.boom + (max - this.boom) * (1 - Math.exp(-dt * 13)));
    camera.position.copy(start).addScaledVector(arm, this.boom);
    p.rig.root.visible = p.hp > 0 && this.boom > 0.81;
    const wobble = () => this.trauma * (Math.random() - 0.5);
    camera.rotation.set(
      p.pitch + p.kick * 0.041 + wobble() * 0.058,
      -p.yaw + wobble() * 0.053,
      step * 0.012 * walk + wobble() * 0.072,
      'YXZ'
    );
    camera.updateMatrixWorld();
  }
  fire() {
    const { player: p } = this,
      gun = guns[p.w];
    p.f++;
    p.rounds[p.w]--;
    p.cool = gun.interval;
    p.kick = p.w ? 1.35 : 0.77;
    p.flash = 0.067;
    this.trauma = p.w ? 0.9 : 0.43;
    this.audio.shot(p.w);
    const pos = p.rig.flame.getWorldPosition(this.tracer);
    this.light(pos, p.w ? 2 : 1);
    this.fx.eject(pos.add(vec(-Math.sin(p.yaw) * 0.87, 0.04, Math.cos(p.yaw) * 0.87)), p.yaw, p.w);
    shoot(this, this.camera.position, this.camera.getWorldDirection(vec()));
  }
  hit(a, info) {
    const { player: p } = this,
      { distance, hit, damage, head } = info;
    const dir = shotDir(p, a);
    if (a.id) {
      p.hs++;
      p.ht = a.id;
      p.hd = Math.min(100, damage);
      p.hr = Math.round(distance * 10);
      a.lastShot = { time: this.time, distance, head, damage: p.hd };
      this.fx.burst(hit, dir, distance, false);
      this.hud.mark(false);
      return;
    }
    a.hp = Math.max(0, a.hp - damage);
    a.stagger = 0.31;
    a.wind = 0;
    a.alert = true;
    this.hud.mark(!a.hp);
    this.fx.burst(hit, dir, distance, !a.hp, { head, shotgun: p.w, rig: a.rig });
    if (!a.hp) {
      const full = tier(distance) === 2;
      a.rig.root.visible = !full;
      a.corpse = full ? 0 : 8;
      a.crouch = 0;
      this.reward(distance, head, false);
    }
  }
  reward(distance, head, pvp) {
    const { player: p, record: r } = this,
      full = tier(distance) === 2 || pvp;
    const value = points(distance, head, pvp);
    p.life = Math.min(999, p.life + 1);
    p.k++;
    p.score = Math.min(9999999, p.score + value);
    r.bestStreak = Math.max(r.bestStreak, p.life);
    r.bestScore = Math.max(r.bestScore, p.score);
    for (const key of ['totalKills', ...(full ? ['totalGibs'] : []), ...(pvp ? ['pvpKills'] : [])])
      r[key] = Math.min(1e9, r[key] + 1);
    if (full) {
      this.hitstop = 0.066;
      this.trauma = 1.25;
    }
    if (p.life % 5 === 0) {
      this.audio.streak();
      this.hud.call(`${p.life} kill streak`);
    }
    this.hud.event(
      `${pvp ? 'PvP kill' : full ? 'Obliterated' : head ? 'Headshot' : 'Kill'}  +${value}   /   ${distance.toFixed(1)} m`
    );
  }
  damage(amount, distance, from) {
    const p = this.player;
    if (p.hp <= 0 || !this.running) return;
    p.hp = Math.max(0, p.hp - amount);
    this.red = 0.84;
    this.trauma = 0.61;
    const pos = atChest(p),
      dir = shotDir(from, p);
    if (!p.hp) {
      this.fx.burst(pos, dir, distance, true, { hero: true, shotgun: from.w, rig: p.rig });
      p.d++;
      p.dead = this.online ? 2.5 : 1.35;
      p.rig.root.visible = tier(distance) !== 2;
      if (this.online) p.returnAt = this.net.remaining() - 2.5;
      p.speed = p.flash = p.kick = 0;
      this.save();
      this.lifeEnd();
    } else {
      if (from.id) this.fx.burst(pos, dir, distance, false);
      else this.audio.splat(false, false);
    }
  }
  releasePeers() {
    for (const a of this.peers.values()) {
      a.rig.root.visible = false;
      a.disposeLabel();
      this.spares.push(a.rig);
    }
    this.peers.clear();
  }
  receive(members, id) {
    for (const [key, a] of this.peers)
      if (!members.some(m => m.playerId === key)) {
        a.rig.root.visible = false;
        a.disposeLabel();
        this.spares.push(a.rig);
        this.peers.delete(key);
      }
    for (const m of members) {
      const s = m.state;
      if (!s || m.playerId === id) continue;
      let a = this.peers.get(m.playerId);
      if (!a) {
        const rig = this.spares.pop() || soldier(this.scene);
        rig.reset();
        a = {
          id: m.playerId,
          rig,
          x: s.x / 100,
          z: s.z / 100,
          yaw: s.yaw / 1000,
          seq: 0,
          flash: 0,
          kick: 0,
          boost: 0,
          state: { hp: 100, d: 0, f: 0, p: 0, hs: 0 },
          disposeLabel: nameplate(rig, m.name),
        };
        this.peers.set(a.id, a);
      }
      a.connected = m.online;
      if (m.seq <= a.seq) continue;
      const prev = a.state;
      a.seq = m.seq;
      a.state = s;
      a.hp = s.hp;
      a.w = s.w;
      a.fromX = a.x;
      a.fromZ = a.z;
      a.fromYaw = a.yaw;
      a.sample = this.time;
      if (s.hs > prev.hs && s.ht === id) this.damage(s.hd, s.hr / 10, a);
      if (s.f > prev.f) {
        a.flash = 0.072;
        a.kick = 1;
        this.audio.shot(s.w, true);
      }
      if (s.p > prev.p) a.boost = 5;
      if (s.d > prev.d || (!s.hp && prev.hp)) {
        const hit = a.lastShot;
        // The death effect is always full for a peer, independent of the
        // actual shot distance used for its score and the preceding hits.
        this.fx.burst(atChest(a), shotDir(this.player, a), hit?.distance ?? range(this.player, a), true, {
          hero: true, detonate: true, rig: a.rig,
        });
        if (hit && this.time - hit.time < 0.75 && this.player.hp > 0 && hit.damage >= prev.hp)
          this.reward(hit.distance, hit.head, true);
        a.lastShot = null;
        a.rig.root.visible = false;
      }
      if ((!prev.hp && s.hp) || (s.d > prev.d && s.hp)) {
        a.fromX = a.x = s.x / 100;
        a.fromZ = a.z = s.z / 100;
        a.rig.reset();
      }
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
      a.rig.root.visible = !!(a.connected && s.hp);
      a.rig.pose(a, dt, this.time);
      if (!a.rig.root.visible) continue;
      if (a.flash > 0) this.light(a.rig.flame.getWorldPosition(this.tracer), 0.6);
      if (a.boost > 4 || Math.random() < dt * 6) this.fx.smoke(a.rig.ember.getWorldPosition(this.tracer), a.boost > 4);
    }
  }
  control(dt, i) {
    const p = this.player;
    p.yaw = angle(p.yaw + i.dx);
    p.pitch = clamp(p.pitch + i.dy, -0.69, 0.39);
    const speed = (dt * (p.boost > 0 ? 4.85 : 3.96)) / Math.max(1, Math.hypot(i.x, i.z));
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    p.speed = move(p, (i.x * cos + i.z * sin) * speed, (i.x * sin - i.z * cos) * speed, this.walls) / dt;
    this.stride += dt * p.speed * 2.72;
    timer(p, 'boost', dt);
    timer(p, 'puffTimer', dt);
    timer(p, 'flash', dt);
    const prev = p.cool;
    timer(p, 'cool', dt);
    if (p.w && prev > 0.57 && p.cool <= 0.57) this.audio.rack();
    p.kick *= Math.exp(-dt * 12);
    if (i.swap != null) {
      p.w = i.swap < 0 ? 1 - p.w : i.swap;
      p.reload = 0;
      p.cool = 0.18;
      this.audio.rack();
    }
    if (i.puff && !p.puffTimer) {
      p.p++;
      p.boost = 5;
      p.puffTimer = 15;
      this.audio.inhale();
      this.hud.event('Swagger  /  Damage + reload ↑');
    }
    if (p.reload > 0) {
      timer(p, 'reload', dt * (p.boost > 0 ? 1.8 : 1));
      if (!p.reload) {
        p.rounds[p.w] = guns[p.w].mag;
        this.audio.rack();
      }
    } else if ((i.reload || !p.rounds[p.w]) && p.rounds[p.w] < guns[p.w].mag) {
      p.reload = guns[p.w].reload;
      this.audio.rack();
    }
    this.follow(dt);
    p.rig.pose(p, dt, this.time);
    if (i.shoot && !p.cool && !p.reload) {
      this.fire();
      p.rig.pose(p, 0, this.time);
    }
    if ((this.smokeTimer -= dt) <= 0) {
      const puff = p.boost > 4.03;
      this.fx.smoke(p.rig.ember.getWorldPosition(vec()), puff);
      this.smokeTimer = puff ? 0.023 : 0.093;
    }
  }
  update(dt, paused) {
    if (!this.running) return;
    // setSize clears the drawing buffer. Only do it before a fresh render,
    // never between presenting the frame and the browser compositing it.
    if (this.resizePending) this.resize();
    const p = this.player,
      wait = this.online ? this.net.wait() : 0;
    if (this.online && this.net.remaining() <= 0) {
      // Let the service close the last snapshot; an early leave could eject
      // the other seat just before the deadline. A lost close is practice.
      if (this.net.remaining() < -2) this.finish(true);
      return;
    }
    this.red = Math.max(0, this.red - dt * 1.77);
    this.trauma *= Math.exp(-dt * 11);
    this.lamp.intensity *= Math.exp(-dt * 24);
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.draw(dt);
      return;
    }
    this.time += dt;
    if (!wait) {
      if (p.hp > 0) {
        this.control(dt, paused ? empty : this.input.sample(dt));
        this.npcs.update(dt);
      } else {
        p.dead = this.online ? this.net.remaining() - p.returnAt : p.dead - dt;
        if (p.rig.root.visible) {
          topple(p, dt);
          p.rig.pose(p, dt, this.time);
        }
        this.camera.rotation.x = Math.max(-0.48, this.camera.rotation.x - dt * 0.54);
        if (p.dead <= 0) {
          if (!this.online) {
            this.finish(false);
            return;
          }
          this.spawn();
          this.lifeStart();
        }
      }
      if (this.online) {
        this.peersTick(dt);
        this.net.send(snapshot(p));
      }
    }
    this.fx.update(dt, this.camera);
    this.draw(dt);
  }
  draw(dt) {
    const p = this.player;
    this.hud.update(this, this.online ? this.net.remaining() : 0, this.online ? this.net.wait() : 0);
    // Static shadow map; low-resolution planar reflection every few frames.
    if (this.frame % (this.touch ? 5 : 3) === 0) this.reflect(this.renderer, this.camera);
    const pulse = p.hp < 31 ? 0.24 + 0.19 * Math.sin(this.time * 6) : 0;
    this.post.draw(this.time, Math.max(this.red, pulse), this.trauma);
    this.cost += dt;
    if (++this.frame % 48 === 0) {
      const last = this.ratio;
      this.ratio = clamp(
        last + (this.cost > 1.04 ? -0.13 : this.cost < 0.834 ? 0.06 : 0),
        Math.min(this.cap, 0.57),
        this.cap
      );
      if (Math.abs(last - this.ratio) > 0.01) this.resizePending = true;
      this.cost = 0;
    }
  }
}
