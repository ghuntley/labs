import * as T from '../vendor/three-0.170.0.module.min.js';
import { glowTexture, v } from './kit.js';
import { build, walk, spawns } from './world.js';
import { soldier, resetPost, patrol, down } from './actors.js';
import { sunlight, lens, reticle } from './lens.js';
import { particles } from './fx.js';
import { cinema, duration } from './cinema.js';
import {
  eye,
  angle,
  aim,
  point,
  clamp,
  distance,
  damage,
  xray,
  caption,
  zones,
  speed,
  maxRange,
  recordShot,
  Replay,
  sweep,
  sightRange,
  blockFraction,
  chooseSpawn,
  snapshot,
  decode,
  acceptsHit,
  confirms,
} from './rules.js';

const $ = (id) => document.getElementById(id);
const text = (id, value) => {
  const n = $(id);
  if (n.textContent !== String(value)) n.textContent = value;
};
const toggle = (id, on) => {
  const n = $(id);
  if (n.getAttribute('aria-pressed') !== String(on)) n.setAttribute('aria-pressed', on);
};
const clock = (a, k, dt) => {
  a[k] = Math.max(0, a[k] - dt);
};
const zooms = [4, 8, 12];
const rival = (seat) => `Sniper ${seat}`;

export class Game {
  constructor(options) {
    Object.assign(this, options);
  }
  init() {
    const canvas = $('scene');
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!context?.getContextAttributes()) throw Error('WebGL 2 unavailable');
    const renderer = (this.renderer = new T.WebGLRenderer({ canvas, context }));
    renderer.debug.onShaderError = () => {
      throw Error('Shader compilation failed');
    };
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    // Static architecture casts one cached map; no per-frame valley shadow pass.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(50, 1, 0.035, 900);
    this.small = !!navigator.maxTouchPoints || matchMedia('(pointer:coarse)').matches;
    const info = context.getExtension('WEBGL_debug_renderer_info');
    this.software = info && /swiftshader|llvmpipe/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    sunlight(this.scene, this.small || this.software);
    this.lens = lens(renderer);
    this.reticle = reticle($('reticle'));
    this.map = build(this.scene);
    if (this.software) {
      for (const mat of Object.values(this.map.mats))
        if (mat.bumpMap) {
          mat.bumpMap = null;
          mat.map.anisotropy = 1;
        }
    }
    this.glint = glowTexture(true);
    this.player = { rig: soldier(this.scene, true, this.glint) };
    this.npcs = this.map.posts.map(() => ({ rig: soldier(this.scene, false, this.glint) }));
    this.fx = particles(this.scene);
    this.film = cinema(this.scene, this.glint);
    this.peers = new Map();
    this.spares = [];
    this.resize();
  }
  resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    this.camera.aspect = w / h;
    this.baseFov = w < h ? 64 : 50;
    this.max = Math.min(
      devicePixelRatio || 1,
      2,
      Math.sqrt((this.software ? 460000 : this.small ? 1300000 : 2450000) / (w * h)),
      this.renderer.capabilities.maxTextureSize / Math.max(w, h)
    );
    this.ratio = Math.min(this.max, this.ratio ?? (this.small ? 1.38 : 1.3));
    const rw = Math.max(2, Math.round(w * this.ratio)),
      rh = Math.max(2, Math.round(h * this.ratio));
    this.renderer.setSize(rw, rh, false);
    this.lens.resize(rw, rh);
    this.reticle.resize();
    this.resizePending = false;
  }
  start(record) {
    if (!this.renderer) this.init();
    if (this.resizePending) this.resize();
    this.clearPeers();
    this.fx.update(4);
    this.film.clear();
    this.replay = new Replay();
    this.record = { ...record };
    this.bullets = [];
    this.view = 'play';
    this.movie = null;
    this.feed = [];
    this.time =
      this.wind =
      this.flash =
      this.hurt =
      this.hit =
      this.lastDamage =
      this.cost =
      this.frames =
      this.mark =
      this.cue =
      this.threat =
        0;
    this.relocated = false;
    Object.assign(this.player, { life: 0, kills: 0, death: null, shot: 0 });
    this.npcs.forEach((a, i) => Object.assign(a, resetPost(this.map.posts[i], i)));
    for (const b of this.map.barrels) {
      b.hp = 1;
      b.root.visible = true;
      b.timer = 0;
    }
    this.spawn();
    this.update(0);
    const gl = this.renderer.getContext();
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('First frame unavailable');
    $('scene').dataset.engine = 'three';
  }
  spawn() {
    const p = this.player;
    const threats = [...this.peers.values(), ...(p.life ? this.npcs.filter((a) => a.scope) : [])];
    Object.assign(p, chooseSpawn(spawns, threats, this.seat || 1, p.life, this.map.solids), {
      hp: 100,
      scope: false,
      zoom: 0,
      crouch: false,
      shield: 4.5,
      ammo: 5,
      cool: 0,
      kick: 0,
      focus: false,
      breath: 1,
      beat: 0,
      score: 0,
      streak: 0,
      longest: 0,
      dead: 0,
      exhausted: false,
      stride: 0,
    });
    this.deployed = this.time;
    this.deployedShot = p.shot;
    this.scope = 0;
    this.mark = 0;
    this.hurt = 0;
    this.trigger = false;
    this.bullets.length = 0;
    this.lifeStart();
    this.show('play');
  }
  show(view) {
    this.view = view;
    this.screen(view);
  }
  clearPeers() {
    if (!this.peers) return;
    for (const a of this.peers.values()) {
      a.rig.root.visible = false;
      this.spares.push(a.rig);
    }
    this.peers.clear();
    this.seat = null;
    this.live(0);
  }
  live(n) {
    text('live', n ? `Live · ${n} sniper${n === 1 ? '' : 's'}` : 'Offline');
    $('live').classList.toggle('online', n > 0);
  }
  receive(members, seat) {
    const p = this.player;
    const fresh = this.seat !== seat;
    this.seat = seat;
    this.live(members.length);
    for (const [id, a] of this.peers)
      if (!members.some((m) => m.seatId === id)) {
        a.rig.root.visible = false;
        this.spares.push(a.rig);
        this.peers.delete(id);
      }
    for (const m of members) {
      const id = m.seatId;
      if (id === seat || !m.state) continue;
      const next = decode(m.state);
      let a = this.peers.get(id);
      if (!a) {
        a = {
          seat: id,
          rig: this.spares.pop() || soldier(this.scene, true, this.glint),
          ...next,
          goal: next,
          pending: new Map(),
        };
        this.peers.set(id, a);
        continue; // baseline: no credit for an old corpse or a reconnected peer
      }
      const prev = a.goal;
      if (next.life > prev.life) {
        const v = next.death,
          s = a.pending.get(v.shot);
        if (confirms(prev, next, seat, s) && s.ownerLife === p.life && p.hp) {
          this.credit(s, rival(id));
        } else this.note(`${v.by ? rival(v.by) : 'Garrison'} › ${rival(id)}`);
        a.pending.clear();
      }
      if (next.hp < prev.hp && a.pending.size && next.hp > 0) this.hit = 0.3;
      if (!prev.hp || next.life !== prev.life || distance(a, next) > 6) Object.assign(a, next);
      a.goal = next;
      for (const key of ['hp', 'shield', 'scope', 'crouch', 'life']) a[key] = next[key];
    }
    // Admission is asynchronous: only relocate an untouched, just-deployed
    // player. Never teleport on a background reconnect or resume.
    if (
      !this.relocated &&
      fresh &&
      members.length > 1 &&
      p.shield &&
      !p.stride &&
      p.shot === this.deployedShot &&
      this.time - this.deployed < 2.5 &&
      !p.scope
    ) {
      this.relocated = true;
      Object.assign(p, chooseSpawn(spawns, [...this.peers.values()], seat, p.life, this.map.solids));
    }
  }
  incoming(e, sender) {
    const p = this.player,
      a = this.peers.get(sender);
    if (!a || e.shot <= (a.seen || 0)) return;
    a.seen = e.shot;
    a.kick = 1;
    const from = eye(a),
      end = point({ origin: from, yaw: a.yaw, pitch: a.pitch, wind: 0 }, Math.max(3, e.m));
    this.fx.fire(from);
    this.fx.tracer(from, end);
    this.audio.distant?.();
    if (!acceptsHit(p, this.seat, e, sender)) return;
    this.audio.crack?.();
    this.wound(damage(e.zone, e.m), rival(sender), { by: sender, shot: e.shot, zone: e.zone, m: e.m });
  }
  note(message) {
    this.feed.unshift({ message, until: this.time + 5 });
    this.feed.length = Math.min(3, this.feed.length);
  }
  prompt(message) {
    text('cue', message);
    this.cue = 1.2;
  }
  action(key) {
    const p = this.player;
    if (this.movie) {
      if (['skip', 'pause', 'fire'].includes(key)) this.endFilm();
      return;
    }
    if (['replay', 'deadReplay', 'postReplay'].includes(key)) {
      const shot = this.replay.read();
      if (shot) this.watch(shot, true);
      return;
    }
    if (!p.hp) return;
    if (key === 'scope') p.scope = !p.scope;
    if (key === 'less' || key === 'zoom') {
      p.zoom = (p.zoom + (key === 'less' ? 2 : 1)) % 3;
      p.scope = true;
    }
    if (key === 'crouch') p.crouch = !p.crouch;
    if (key === 'fire' && !p.cool) this.trigger = true;
  }
  watch(shot, replay) {
    if (this.movie) return;
    this.movie = { shot, replay };
    this.trigger = false;
    this.input.clear();
    this.player.scope = false;
    this.player.focus = false;
    this.scope = 0;
    if (!replay) this.player.shield = duration + 0.18;
    this.film.start(shot);
    this.show('cinema');
    $('film').querySelector('span').textContent = replay ? 'Replay' : 'Kill shot';
    text('impact', '');
    this.audio.shot?.();
  }
  endFilm() {
    if (!this.movie) return;
    this.film.clear();
    if (!this.movie.replay) {
      this.player.shield = 0.28;
      this.mark = 3.25;
    }
    this.movie = null;
    this.input.clear();
    this.show(this.player.hp ? 'play' : 'dead');
    this.hud();
  }
  wound(amount, killer, verdict = { by: 0, shot: 0, zone: 0, m: 0 }) {
    const p = this.player;
    if (!p.hp || p.shield) return;
    if (this.movie) this.endFilm();
    p.hp = Math.max(0, p.hp - amount);
    this.lastDamage = this.time;
    this.hurt = 0.92;
    if (p.hp) return;
    p.scope = false;
    p.shield = 0;
    p.death = verdict;
    p.life++;
    p.dead = 5;
    this.scope = 0;
    this.note(`${killer} › You`);
    this.input.clear();
    this.trigger = false;
    this.lifeEnd(p);
    this.save();
    text('killer', `Taken out by ${killer}`);
    text('summary', `${p.score} pts · ${p.streak} kills · ${p.longest} m`);
    $('deadReplay').disabled = !this.replay.last;
    this.show('dead');
  }
  credit(shot, name, explosive = false) {
    const p = this.player;
    if (!p.hp) return;
    this.hit = 0.4;
    p.kills++;
    p.streak = Math.min(999, p.streak + 1);
    p.score = Math.min(20_000_000, p.score + 100 + shot.m + (shot.zone === 1 ? 100 : 0) + (shot.pvp ? 250 : 0));
    if (!explosive) p.longest = Math.max(p.longest, shot.m);
    this.record.bestScore = Math.max(this.record.bestScore, p.score);
    this.record.bestStreak = Math.max(this.record.bestStreak, p.streak);
    this.record.longestShot = Math.max(this.record.longestShot, p.longest);
    this.record.totalKills = Math.min(1e9, this.record.totalKills + 1);
    this.save();
    this.note(`You › ${name} · ${shot.m} m`);
    if (explosive) {
      this.prompt('Fuel explosion');
      return;
    }
    this.replay.store(shot);
    this.mark = 3.25;
    $('banner').querySelector('b').textContent = caption(shot);
    if (xray(shot)) this.watch(shot, false);
  }
  save() {
    this.checkpoint({ ...this.record });
  }
  shoot() {
    const p = this.player;
    this.trigger = false;
    if (p.cool || !p.hp) return;
    p.shot++;
    p.ammo--;
    p.shield = 0;
    p.cool = p.ammo ? 1.17 : 2.62;
    p.kick = 1;
    this.bullets.push({ origin: eye(p), yaw: this.yaw, pitch: this.pitch, wind: this.wind, shotId: p.shot, range: 0 });
    this.fx.fire(p.rig.tip.getWorldPosition(v()));
    this.audio.shot?.();
    this.flash = 0.34;
  }
  resolve(shot, result) {
    const { target: t, range, zone } = result,
      pos = point(shot, range),
      p = this.player;
    const event = { shot: shot.shotId, target: 0, life: 0, zone: 0, m: Math.max(1, Math.round(range)) };
    if (t?.seat && !t.shield) {
      const recorded = recordShot(shot, t, zone, range, this.time);
      if (t.pending.size >= 5) t.pending.delete(t.pending.keys().next().value);
      t.pending.set(shot.shotId, { ...recorded, life: t.life, ownerLife: p.life });
      Object.assign(event, { target: t.seat, life: t.life, zone });
    }
    this.net.emit?.(event);
    if (!t) {
      this.fx.dust(pos);
      return;
    }
    if (t.seat) {
      if (t.shield) this.prompt('Protected');
      return;
    }
    if (t.barrel) {
      t.hp = 0;
      t.root.visible = false;
      t.timer = 15;
      this.audio.boom?.();
      this.fx.fire(pos, true);
      for (const a of this.npcs)
        if (a.hp && distance(a, t) < 6.6) {
          down(a);
          this.credit(recordShot(shot, a, 4, range), 'Patrol', true);
        }
      if (distance(p, t) < 6) this.wound(95, 'Fuel blast');
      return;
    }
    this.hit = 0.29;
    t.hp -= damage(zone, range);
    if (t.hp > 0) {
      t.phase = 'cover';
      t.scope = false;
      t.crouch = true;
      t.timer = 1.7;
      this.prompt(zones[zone]);
      return;
    }
    const recorded = recordShot(shot, t, zone, range, this.time);
    down(t);
    this.credit(recorded, t.sniper ? 'Marksman' : 'Patrol');
  }
  simulate(dt, targets) {
    for (const b of this.map.barrels)
      if (!b.hp && (b.timer -= dt) <= 0) {
        b.hp = 1;
        b.root.visible = true;
      }
    for (const shot of this.bullets) {
      const end = Math.min(maxRange, shot.range + speed * dt);
      const hit = sweep(shot, shot.range, end, targets, this.map.solids);
      const next = hit?.range ?? end;
      if (next > shot.range) this.fx.tracer(point(shot, shot.range), point(shot, next));
      shot.range = next;
      if (hit || end >= maxRange) {
        shot.done = true;
        this.resolve(shot, hit || { range: end });
      }
    }
    this.bullets = this.bullets.filter((s) => !s.done);
  }
  enemyShot(a, from, to) {
    if (this.threat > 0) return;
    this.threat = 1.36;
    this.fx.fire(from);
    this.audio.distant?.();
    const hit = Math.random() < (a.sniper ? 0.53 : 0.32) * (this.player.crouch ? 0.64 : 1);
    const bearing = angle(Math.atan2(a.x - this.player.x, this.player.z - a.z) - this.player.yaw);
    this.prompt(
      Math.abs(bearing) > 2.34
        ? 'Fire from behind'
        : bearing < -0.35
          ? '◀ Incoming'
          : bearing > 0.35
            ? 'Incoming ▶'
            : 'Incoming'
    );
    if (!hit) to.x += Math.random() > 0.5 ? 1.6 : -1.6;
    this.fx.tracer(from, to);
    this.audio.crack?.();
    if (hit) this.wound(a.sniper ? 24 : 12, a.sniper ? 'Marksman' : 'Patrol');
  }
  move(dt) {
    const p = this.player,
      input = this.input.sample(dt),
      zoom = p.scope ? zooms[p.zoom] : 1;
    p.yaw = angle(p.yaw + input.dx / zoom);
    p.pitch = clamp(p.pitch + input.dy / zoom, -1.32, 1.32);
    const speed = ((p.scope ? 1.68 : p.crouch ? 2.68 : 5.84) * dt) / Math.max(1, Math.hypot(input.x, input.z));
    const s = Math.sin(p.yaw),
      c = Math.cos(p.yaw);
    p.stride = Math.min(1, Math.hypot(input.x, input.z));
    if (p.stride) {
      const steps = Math.max(1, Math.ceil(speed / 0.24));
      for (let i = 0; i < steps; i++)
        walk(this.map, p, ((s * input.z + c * input.x) * speed) / steps, ((s * input.x - c * input.z) * speed) / steps);
    }
    p.focus = !!(input.focus && p.scope && !p.exhausted);
    p.breath = clamp(p.breath + dt * (p.focus ? -0.175 : 0.105), 0, 1);
    if (!p.breath) {
      p.exhausted = true;
      p.focus = false;
      this.prompt('Catch your breath');
    }
    if (p.breath > 0.34) p.exhausted = false;
    p.bpm = p.focus ? 49 + Math.round(13 * (1 - p.breath)) : 74 + Math.round(p.stride * 29);
    if (p.focus && (p.beat -= dt) <= 0) {
      this.audio.beat?.();
      p.beat = 60 / p.bpm;
    }
    this.scope += clamp(+p.scope - this.scope, -dt * 6.5, dt * 6.5);
    this.wind = 2.7 * Math.cos(this.time * 0.36) + 1.9 * Math.sin(this.time * 0.81);
    const sway = (p.focus ? 0.000095 : 0.00208) * (p.crouch ? 0.59 : 1) * (p.scope ? 1 : 0.4) * (1 + p.stride * 0.76);
    this.yaw = p.yaw + sway * Math.sin(this.time * 1.15);
    this.pitch = p.pitch + sway * Math.cos(this.time * 2.3) + 0.036 * p.kick;
    p.rig.pose(p, p.stride, this.time);
    if (this.trigger) this.shoot();
  }
  follow(targets) {
    const p = this.player,
      camera = this.camera;
    const start = eye(p),
      dir = aim(this.yaw, this.pitch);
    const blend = 1 - this.scope,
      shoulder = clamp(camera.aspect * 0.6, 0.43, 0.82);
    const origin = v(start.x, start.y, start.z);
    const offset = v(
      Math.cos(this.yaw) * shoulder,
      0.22 + Math.sin(this.time * 10) * 0.025 * p.stride,
      Math.sin(this.yaw) * shoulder
    )
      .addScaledVector(dir, -2.13)
      .multiplyScalar(blend);
    const k = blockFraction(start, origin.clone().add(offset), this.map.solids, 0.14);
    camera.position.copy(origin).addScaledVector(offset, k * 0.97);
    camera.lookAt(origin.addScaledVector(dir, 50));
    p.rig.root.visible = p.hp > 0 && k * blend > 0.42;
    const zoom = 1 + this.scope * (zooms[p.zoom] - 1);
    camera.fov = (Math.atan(Math.tan((this.baseFov * Math.PI) / 360) / zoom) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    this.range = sightRange(start, this.yaw, this.pitch, targets, this.map.solids);
  }
  hud() {
    const p = this.player;
    text('hp', p.hp);
    text('score', p.score);
    text('streak', p.streak);
    text('ammo', p.ammo);
    text('guard', p.shield ? `Shield ${Math.ceil(p.shield)}s` : p.crouch ? 'Crouched' : '');
    $('health').style.transform = `scaleX(${p.hp * 0.01})`;
    $('health').style.background = p.hp < 35 ? '#e74834' : '';
    text('bolt', p.cool ? (p.ammo ? 'Cycling' : 'Reloading') : 'MAS 36');
    text(
      'feed',
      this.feed
        .filter((f) => f.until > this.time)
        .map((f) => f.message)
        .join('\n')
    );
    $('optic').hidden = !p.scope;
    const zoom = zooms[p.zoom] + '×';
    text('zoomText', zoom);
    $('zoom').firstChild.textContent = zoom;
    text('bpm', p.bpm + ' bpm');
    $('oxygen').style.transform = `scaleX(${p.breath})`;
    $('breath').classList.toggle('holding', p.focus);
    $('wind').lastElementChild.textContent = `${this.wind < 0 ? '◀' : '▶'} ${Math.abs(this.wind).toFixed(1)} m/s`;
    $('wind').querySelector('i').style.transform = `translateX(${this.wind * 5 - 3}px)`;
    text('range', this.range >= maxRange ? '400+ m' : `${Math.round(this.range)} m`);
    for (const id of ['scope', 'crouch', 'focus']) toggle(id, p[id]);
    $('banner').hidden = !this.mark;
    $('replay').disabled = !this.replay.last;
    $('cue').hidden = !this.cue;
    if (!p.hp) text('respawn', `Redeploying in ${Math.ceil(p.dead)} s`);
    this.reticle.draw(p.scope, p.focus, this.range, this.wind, this.camera.fov, this.pitch, this.hit);
  }
  update(dt) {
    if (this.resizePending) this.resize();
    const p = this.player;
    for (const key of ['shield', 'cool', 'kick']) clock(p, key, dt * (key === 'kick' ? 4 : 1));
    if (!p.cool && !p.ammo) p.ammo = 5;
    for (const key of ['mark', 'hit', 'cue', 'hurt', 'threat']) clock(this, key, dt);
    this.flash = Math.max(0, this.flash - dt * 3.7);
    for (const a of this.peers.values()) {
      const k = Math.min(1, dt * 10);
      for (const key of ['x', 'y', 'z', 'pitch']) a[key] += (a.goal[key] - a[key]) * k;
      a.yaw += angle(a.goal.yaw - a.yaw) * k;
      a.kick = Math.max(0, (a.kick || 0) - dt * 5);
      a.stride = Math.min(1, distance(a, a.goal) * 3);
    }
    // The automatic camera is protected. Manual replay is not a time-out:
    // enemies can still spot and hit you, and a hit immediately returns control.
    if (!this.movie || this.movie.replay) {
      this.time += dt;
      if (!this.movie) {
        if (p.hp) this.move(dt);
        else if ((p.dead -= dt) <= 0) this.spawn();
      }
      if (p.hp && p.hp < 100 && this.time - this.lastDamage > 6) {
        p.hp = Math.min(100, p.hp + 1);
        this.lastDamage = this.time - 5.9;
      }
      for (const a of this.npcs) patrol(a, p, this.map, dt, this.time, (...args) => this.enemyShot(...args));
      const targets = [...this.peers.values(), ...this.npcs, ...this.map.barrels];
      if (!this.movie) this.follow(targets);
      this.simulate(dt, targets);
      if (!this.movie || !this.movie.replay) this.hud();
    }
    this.fx.update(dt);
    for (const a of [...this.npcs, ...this.peers.values()]) {
      a.rig.root.visible = !!a.hp && !this.movie;
      if (!a.rig.root.visible) continue;
      const d = distance(a, p),
        zoom = p.scope ? zooms[p.zoom] : 1;
      const size = clamp((d * 0.036) / zoom ** 0.68, 0.16, 6);
      a.rig.pose(a, a.stride, this.time, size, d / zoom > 31);
    }
    let cut = 0,
      flash = this.flash;
    if (this.movie) {
      p.rig.root.visible = false;
      const frame = this.film.frame(dt, this.camera, this.audio);
      cut = frame.cut;
      flash = frame.flash;
      if (frame.banner) text('impact', caption(this.movie.shot));
      if (frame.done) {
        this.endFilm();
        return;
      }
    }
    this.map.sky.position.copy(this.camera.position);
    this.lens.draw(this.scene, this.camera, this.time, this.scope, this.hurt, cut, flash);
    if (cut) this.film.overlay(this.renderer);
    this.net.send?.(snapshot(p));
    this.audio.wind?.(this.wind);
    // Frame-time hysteresis prevents resolution oscillation on mobile GPUs.
    this.cost += dt;
    if (++this.frames === 50) {
      const frame = this.cost / this.frames;
      const next = clamp(
        this.ratio * (frame > 0.022 ? 0.83 : frame < 0.0174 ? 1.09 : 1),
        Math.min(0.65, this.max),
        this.max
      );
      if (Math.abs(next - this.ratio) > 0.03) {
        this.ratio = next;
        this.resizePending = true;
      }
      this.frames = this.cost = 0;
    }
  }
  dispose() {
    this.scene?.traverse((n) => {
      n.geometry?.dispose();
      n.material?.map?.dispose();
      n.material?.dispose();
      n.shadow?.dispose();
    });
    this.film?.dispose();
    this.lens?.dispose();
    this.renderer?.dispose();
  }
}
