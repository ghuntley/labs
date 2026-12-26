import * as T from '../vendor/three-0.170.0.module.min.js';
import { glowTexture, v } from './kit.js';
import { tuning } from './tuning.js';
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
const zooms = tuning.zoomRatios;
const magnification = (scope, zoom) => 1 + scope * (zoom - 1);

// The lens moves linearly in magnification, not sensitivity. Average 1/zoom
// over just the moving part of this step so a steady pan covers the same angle
// at 30 and 144 Hz, even when the lens stops partway through the step.
function aimGain(before, after, p, dt) {
  const zoom = zooms[p.zoom];
  if (!tuning.zoomMatchedAimEnabled) return p.scope ? 1 / zoom : 1;
  const start = magnification(before, zoom),
    end = magnification(after, zoom);
  if (start === end) return 1 / end;
  const moving = Math.min(1, (Math.abs(after - before) * tuning.scopeTravelSec) / dt);
  const gain = Math.log1p((end - start) / start) / (end - start);
  return moving * gain + (1 - moving) / end;
}

const belowEye = [0, 0, 0.35, 0.28, 0.65, 1.02]; // tracer endpoint by hit zone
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
      this.resolutionElapsedSec =
      this.meanStepSec =
      this.mark =
      this.cue =
      this.threat =
        0;
    this.deploying = true;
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
    this.scope = 0;
    this.mark = 0;
    this.hurt = this.flash = 0;
    this.clearInput();
    this.bullets.length = 0;
    this.lifeStart();
    this.show('play');
  }
  show(view) {
    this.view = view;
    this.screen(view);
  }
  removePeer(a) {
    a.rig.root.visible = false;
    this.spares.push(a.rig);
    this.peers.delete(a.seat);
  }
  clearPeers() {
    if (!this.peers) return;
    for (const a of this.peers.values()) this.removePeer(a);
    // Local ballistics continue, but a round cannot cross room boundaries.
    for (const shot of this.bullets ?? []) shot.live = false;
    this.seat = null;
    this.live(0);
  }
  live(n) {
    text('live', n ? `Live · ${n} sniper${n === 1 ? '' : 's'}` : 'Offline');
    $('live').classList.toggle('online', n > 0);
  }
  receive(members, seat) {
    const p = this.player;
    this.seat = seat;
    this.live(members.length);
    for (const a of this.peers.values()) if (!members.some((m) => m.seatId === a.seat)) this.removePeer(a);
    for (const { seatId: id, state, seq } of members) {
      if (id === seat) continue;
      let a = this.peers.get(id);
      if (!a) {
        // Events are immediate; the first 10 Hz pose may arrive afterwards.
        // Track the seat for hit deduplication but don't draw or target it yet.
        const rig = this.spares.pop() || soldier(this.scene, true, this.glint);
        rig.root.visible = false;
        a = { seat: id, rig, hp: 0, seq: 0, seen: 0, pending: new Map() };
        this.peers.set(id, a);
      }
      if (!state || seq <= a.seq) continue;
      a.seq = seq;
      const prev = a.goal,
        next = decode(state);
      // The first pose is a baseline, never a replayed death.
      if (prev && next.life > prev.life) {
        const v = next.death,
          s = a.pending.get(v.shot);
        if (confirms(prev, next, seat, s) && s.ownerLife === p.life && p.hp) {
          this.credit(s, rival(id));
        } else this.note(`${v.by ? rival(v.by) : 'Garrison'} › ${rival(id)}`);
        a.pending.clear();
      } else if (prev && next.hp > 0 && next.hp < prev.hp) {
        // A matching HP drop is only a hint. Another sniper could have dealt
        // the same damage, so retain our shot for a later killing verdict.
        const s = a.pending.get(p.shot);
        if (
          s &&
          !s.marked &&
          s.ownerLife === p.life &&
          this.time - s.poseTime < 1.2 &&
          prev.hp - next.hp === damage(s.zone, s.m)
        ) {
          this.hit = 0.3;
          s.marked = true;
        }
      }
      if (!prev?.hp || next.life !== prev.life || distance(a, next) > 6) {
        Object.assign(a, next, { kick: 0, stride: 0, blend: 0 });
      } else {
        for (const key of ['hp', 'shield', 'scope', 'crouch']) a[key] = next[key];
        a.blend = 0.1;
      }
      a.goal = next;
      if (!a.hp) a.rig.root.visible = false;
    }
    // Only the first admission may move an untouched deployment. Reserve
    // earlier arrivals' starts in seat order even before they send a pose.
    if (!this.deploying) return;
    this.deploying = false;
    if (members.length < 2 || this.time >= 2.5 || p.life || !p.shield || this.trigger || p.shot || p.scope || p.crouch)
      return;
    const threats = [];
    for (const a of this.peers.values()) {
      if (a.goal) threats.push(a);
      else if (a.seat < seat)
        threats.push(threats.length ? chooseSpawn(spawns, threats, a.seat, 0, this.map.solids) : spawns[0]);
    }
    Object.assign(p, chooseSpawn(spawns, threats, seat, 0, this.map.solids));
  }
  incoming(e, sender) {
    const p = this.player,
      a = this.peers.get(sender);
    if (!a || e.shot <= a.seen) return;
    a.seen = e.shot;
    a.shield = false;
    a.kick = 1;
    if (a.goal) {
      const from = a.rig.root.visible ? a.rig.tip.getWorldPosition(v()) : eye(a),
        victim = e.target === this.seat ? p : this.peers.get(e.target);
      let end;
      if (victim?.hp && victim.life === e.life) {
        end = eye(victim);
        end.y -= belowEye[e.zone];
      } else end = point({ origin: eye(a), yaw: a.goal.yaw, pitch: a.goal.pitch, wind: 0 }, e.m);
      this.fx.fire(from);
      this.fx.tracer(from, end);
    }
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
  clearInput() {
    this.input.clear();
    this.trigger = false;
    this.refusalSec = 0;
  }
  action(key, sinceUpdateSec = 0) {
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
      p.zoom = (p.zoom + (key === 'less' ? zooms.length - 1 : 1)) % zooms.length;
      p.scope = true;
    }
    if (key === 'crouch') p.crouch = !p.crouch;
    if (key === 'fire') {
      // The bolt has a known deadline. Compare at the press timestamp, not
      // the next draw (which may cross the deadline). A tap commits one shot;
      // neither release nor more taps can turn that into automatic fire.
      const windowSec = tuning.fireBufferEnabled ? tuning.fireBufferSec : 0;
      if (p.cool <= sinceUpdateSec + windowSec) this.trigger = true;
      else if (!this.refusalSec) {
        this.refusalSec = tuning.refusalSec;
        this.audio.blocked?.();
      }
    }
  }
  watch(shot, replay) {
    if (this.movie) return;
    this.movie = { shot, replay };
    this.clearInput();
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
    this.clearInput();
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
    this.net.send?.(snapshot(p)); // queue the verdict even between render frames
    this.scope = 0;
    this.note(`${killer} › You`);
    this.clearInput();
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
    p.cool = p.ammo ? tuning.cycleSec : tuning.reloadSec;
    p.kick = tuning.recoilEnabled && !this.reducedMotion ? 1 : 0;
    this.refusalSec = 0;
    this.bullets.push({
      origin: eye(p),
      yaw: this.yaw,
      pitch: this.pitch,
      wind: this.wind,
      shotId: p.shot,
      ownerLife: p.life,
      live: !!this.seat,
      range: 0,
    });
    this.fx.fire(p.rig.tip.getWorldPosition(v()));
    this.audio.shot?.();
    this.flash = this.reducedMotion ? 0 : tuning.shotFlashRatio;
  }
  resolve(shot, result) {
    const { target: t, range, zone } = result,
      pos = point(shot, range),
      p = this.player;
    const event = { shot: shot.shotId, target: 0, life: 0, zone: 0, m: Math.max(1, Math.round(range)) };
    if (t?.seat && !t.shield) Object.assign(event, { target: t.seat, life: t.life, zone });
    if (shot.live && this.net.emit?.(event) && event.target) {
      const recorded = recordShot(shot, t, zone, range, this.time);
      if (t.pending.size >= 5) t.pending.delete(t.pending.keys().next().value);
      t.pending.set(shot.shotId, { ...recorded, life: t.life, ownerLife: shot.ownerLife });
    }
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
      const actors = !shot.live && this.peers.size ? targets.filter((t) => !t.seat) : targets;
      const hit = sweep(shot, shot.range, end, actors, this.map.solids);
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
      before = this.scope,
      travel = dt / tuning.scopeTravelSec;
    this.scope += clamp(+p.scope - before, -travel, travel);
    const gain = aimGain(before, this.scope, p, dt);
    if (input.x || input.z || input.dx || input.dy || p.scope || p.crouch) this.deploying = false;
    p.yaw = angle(p.yaw + input.dx * gain);
    p.pitch = clamp(p.pitch + input.dy * gain, -tuning.pitchLimitRad, tuning.pitchLimitRad);
    const length = Math.hypot(input.x, input.z);
    p.stride = Math.min(1, length);
    if (p.stride) {
      const speed = p.scope ? tuning.scopeMPerSec : p.crouch ? tuning.crouchMPerSec : tuning.runMPerSec;
      const steps = Math.max(1, Math.ceil((speed * p.stride * dt) / tuning.walkStepM));
      const scale = (speed * dt) / (Math.max(1, length) * steps);
      const s = Math.sin(p.yaw),
        c = Math.cos(p.yaw);
      for (let i = 0; i < steps; i++)
        walk(this.map, p, (s * input.z + c * input.x) * scale, (s * input.x - c * input.z) * scale);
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
    this.wind = 2.7 * Math.cos(this.time * 0.36) + 1.9 * Math.sin(this.time * 0.81);
    const sway = (p.focus ? 0.000095 : 0.00208) * (p.crouch ? 0.59 : 1) * (p.scope ? 1 : 0.4) * (1 + p.stride * 0.76);
    this.yaw = p.yaw + sway * Math.sin(this.time * 1.15);
    this.pitch = p.pitch + sway * Math.cos(this.time * 2.3);
    p.rig.pose(p, p.stride, this.time);
    if (this.trigger && !p.cool) this.shoot();
  }
  follow(targets) {
    const p = this.player,
      camera = this.camera;
    // Follow-through starts on the shot, after recording the untouched ray.
    // Dividing by optical gain keeps the same small screen kick even at 12×.
    const zoom = magnification(this.scope, zooms[p.zoom]);
    const kick = this.reducedMotion ? 0 : (tuning.recoilPeakRad * p.kick ** 2) / zoom;
    const bob = this.reducedMotion
      ? 0
      : Math.sin(this.time * tuning.shoulderBobRadPerSec) * tuning.shoulderBobM * p.stride;
    const start = eye(p),
      dir = aim(this.yaw, this.pitch + kick);
    const blend = 1 - this.scope,
      shoulder = clamp(camera.aspect * 0.6, 0.43, 0.82);
    const origin = v(start.x, start.y, start.z);
    const offset = v(Math.cos(this.yaw) * shoulder, 0.22 + bob, Math.sin(this.yaw) * shoulder)
      .addScaledVector(dir, -2.13)
      .multiplyScalar(blend);
    const k = blockFraction(start, origin.clone().add(offset), this.map.solids, 0.14);
    camera.position.copy(origin).addScaledVector(offset, k * 0.97);
    camera.lookAt(origin.addScaledVector(dir, 50));
    p.rig.root.visible = p.hp > 0 && k * blend > 0.42;
    camera.fov = (Math.atan(Math.tan((this.baseFov * Math.PI) / 360) / zoom) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    this.range = sightRange(start, this.yaw, this.pitch + kick, targets, this.map.solids);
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
    const status = this.trigger ? 'Queued' : this.refusalSec ? 'Wait' : p.ammo ? 'Cycling' : 'Reloading';
    text('bolt', p.cool ? `${status} · ${(Math.ceil(p.cool * 10) / 10).toFixed(1)} s` : 'MAS 36');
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
    clock(p, 'shield', dt);
    clock(p, 'cool', dt);
    clock(p, 'kick', dt / tuning.recoilReturnSec);
    clock(this, 'refusalSec', dt);
    if (!p.cool && !p.ammo) p.ammo = 5;
    for (const key of ['mark', 'hit', 'cue', 'hurt', 'threat']) clock(this, key, dt);
    clock(this, 'flash', (dt * tuning.shotFlashRatio) / tuning.shotFlashSec);
    for (const a of this.peers.values()) {
      if (!a.hp) continue;
      a.kick = Math.max(0, a.kick - dt * 5);
      a.stride = 0;
      if (!a.blend) continue;
      // Finish each 10 Hz step in 100 ms, then hold the last reported pose.
      const k = Math.min(1, dt / a.blend);
      a.stride = Math.min(1, distance(a, a.goal) / (tuning.runMPerSec * a.blend));
      for (const key of ['x', 'y', 'z', 'pitch']) a[key] += (a.goal[key] - a[key]) * k;
      a.yaw = angle(a.yaw + angle(a.goal.yaw - a.yaw) * k);
      clock(a, 'blend', dt);
    }
    // The automatic camera is protected. Manual replay is not a time-out:
    // enemies can still spot and hit you, and a hit immediately returns control.
    if (!this.movie || this.movie.replay) {
      this.time += dt;
      if (!this.movie) {
        if (!p.hp && (p.dead -= dt) <= 0) this.spawn();
        if (p.hp) this.move(dt);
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
    this.fx.update(dt, this.reducedMotion);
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
      const frame = this.film.frame(dt, this.camera, this.audio, this.reducedMotion);
      cut = frame.cut;
      flash = frame.flash;
      if (frame.banner) text('impact', caption(this.movie.shot));
      if (frame.done) {
        this.endFilm();
        return;
      }
    }
    this.map.sky.position.copy(this.camera.position);
    const hurt = this.reducedMotion ? 0 : this.hurt;
    this.lens.draw(this.scene, this.camera, this.time, this.scope, hurt, cut, this.reducedMotion ? 0 : flash);
    if (cut) this.film.overlay(this.renderer);
    this.net.send?.(snapshot(p));
    this.audio.wind?.(this.wind);
    // Frame-time hysteresis prevents resolution oscillation on mobile GPUs.
    this.resolutionElapsedSec += dt;
    const prev = this.meanStepSec || dt;
    this.meanStepSec = prev + (dt - prev) * (1 - Math.exp(-dt / tuning.frameSmoothingSec));
    if (this.resolutionElapsedSec >= tuning.resolutionCheckSec) {
      let scale = 1;
      if (this.meanStepSec > tuning.slowStepSec) scale = tuning.downscaleRatio;
      else if (this.meanStepSec < tuning.fastStepSec) scale = tuning.upscaleRatio;
      const next = clamp(this.ratio * scale, Math.min(tuning.resolutionMinRatio, this.max), this.max);
      if (Math.abs(next - this.ratio) > tuning.resolutionThresholdRatio) {
        this.ratio = next;
        this.resizePending = true;
      }
      this.resolutionElapsedSec %= tuning.resolutionCheckSec;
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
