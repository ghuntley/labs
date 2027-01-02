// Renders a Course: the matrix, flights, space crossings and drives.
import * as THREE from './three.js';
import { rng, hashStr, clamp, damp, lerp, sat } from '../../core/util.js';
import { T } from '../../core/tuning.js';
import { Kit } from './course/kit.js';
import { C, rgb, Bag, mat4, volLight } from './course/common.js';
import { plume, Trail, motes, Shards, shieldMat, gateMat, curtainMat, beamMat, shockMat, halo } from './course/fx.js';
import { iceMat, lockMat } from './course/cybershade.js';
import { buildMatrix, chaser, ledge, THEMES } from './course/matrix.js';
import { NVOL } from './post.js';

// scale, camera distance, camera height, engine colour, trail width
const CRAFT = {
  icebreaker: { s: 1.15, d: 8, h: 2.4, trail: 0.035, trailK: 0.8 },
  kuang: { s: 1, d: 15, h: 5, eng: '#40ffb0', trail: 0.08, trailK: 0.8, swim: [0.55, -3, 9] },
  nightwing: { s: 0.8, d: 13, h: 3.5, trail: 0.08, trailC: '#a0b0d0', trailK: 0.25 },
  scooter: { s: 1.4, d: 8, h: 2.6, eng: '#ffa050', plume: 0.4 },
  garvey: { s: 0.9, d: 20, h: 6, eng: '#ffa050', plume: 0.6 },
  trike: { s: 1.1, d: 6.5, h: 2.4 },
  cart: { s: 1, d: 6, h: 2.6 },
};

const _v = new THREE.Vector3(), _c = new THREE.Color();

export class CourseView {
  constructor(R, fx) {
    this.R = R; this.fx = fx; this.group = new THREE.Group(); this.views = new Map(); this.pool = new Map(); this.ticks = []; this.late = []; this.peers = new Map();
    this.cam = new THREE.Vector3(); this.t = 0; this.shake = 0; this.bag = new Bag(); this.shocks = []; this.flashes = []; this.volLights = []; this.disposers = [];
  }

  async load(c) {
    this.c = c; const d = this.d = c.def; this.r = rng(hashStr(c.id)); this.er = rng(hashStr(c.id) + 1);
    this.L = Math.min(c.len, 2400); this.loop = !!d.raid;
    this.gateC = '#40e0ff'; this.bitC = '#60ffd0'; this.foeC = '#ff3050'; this.iceC = '#ff3060'; this.beamC = '#ff3080'; this.rockC = '#ff3040';
    this.floor = 0; this.dof = { k: 0.35, band: 220 };
    const craft = this.craftId = d.craft || (d.kind === 'matrix' ? 'icebreaker' : null);
    const kind = d.kind;

    // what this course needs from the kit
    let props = this.props = { gate: 'c_gate', bit: 'c_bit', rocks: ['c_mine0', 'c_mine1', 'c_mine2'], foe: 'c_sentry', emitter: 'c_emitter' };
    let world;
    if (kind === 'matrix') {
      const th = THEMES[d.theme] || THEMES.bama;
      if (th.rock) props.rocks = [th.rock]; if (th.foe) props.foe = th.foe; if (th.ice) this.iceC = th.ice;
      world = { build: () => buildMatrix(this), needs: [] };
    } else {
      const mod = await import('./course/places.js'); world = mod.place(this); props = this.props;
    }
    const needs = [...(world.needs || [])];
    if (craft) needs.push('c_' + craft, ...(craft === 'icebreaker' ? ['c_shard'] : []));
    if (!craft || craft === 'garvey') needs.push(['c_icebreaker', 1]);
    if (d.gates) needs.push(props.gate);
    needs.push(props.bit, props.gold);
    if (d.hazards) needs.push(...props.rocks);
    if (d.foes || d.raid) needs.push(props.foe, props.foe === 'c_sentry' ? 'c_sentryring' : null);
    if (d.beams) needs.push(props.emitter);
    if (d.raid) needs.push('c_core', 'c_corering');
    const [kit] = await Promise.all([Kit.load(this.R, world.lod ? needs.map(n => (world.lod[n] ? [n, world.lod[n]] : n)) : needs), world.build()]);
    this.kit = kit;

    this.craft = new THREE.Group(); this.group.add(this.craft);
    this.camD = 0; this.camH = 0; this.plumes = []; this.trails = []; this.guns = [];
    if (craft) this.buildCraft(craft);
    if (d.chaser) { this.chaser = chaser(this); this.group.add(this.chaser); }
    if (world.after) await world.after(kit);

    // light for everything that moves
    if (this.kitLight) {
      kit.light(this.kitLight);
      if (this.kitAmb) { const [a, b] = this.kitAmb, sh = kit.u.uSH.value; sh[0].set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); sh[2].set((a[0] - b[0]) / 2, (a[1] - b[1]) / 2, (a[2] - b[2]) / 2); }
    }
    if (this.kitFog) kit.fog(...this.kitFog);

    const q = this.R.q;
    if (this.motes) { this.moteMesh = motes(this.bag, Math.round(260 * q.parts * (this.motes.n ?? 1)), { box: [d.w * 4 + 20, d.h * 4 + 16, 220], size: 0.05, ...this.motes }); this.group.add(this.moteMesh); }
    this.shards = new Shards(this.bag, Math.round(260 * Math.max(0.3, q.parts))); this.group.add(this.shards.mesh);
    this.bits = kit.many(props.bit, 48, { glow: this.bitC }); this.golds = kit.many(props.gold || props.bit, 32, { glow: '#ffb020' });
    this.group.add(this.bits, this.golds);

    this.R.scene.add(this.group);
    this.cam.set(c.x, c.y + this.camH, -c.s + this.camD);
    if (this.probeScene) { const sc = this.probeScene(); kit.capture(sc); }
    else if (this.capture) this.capture(kit);
    if (this.env && !this.R.world) this.R.post.env = this.env;
    return this;
  }

  buildCraft(id) {
    const S = this.cs = CRAFT[id], n = 'c_' + id, kit = this.kit, bag = this.bag;
    const m = this.model = kit.make(n, { own: true, glow: id === 'icebreaker' ? this.gateC : null, cast: !!this.d.ground });
    m.scale.setScalar(S.s); this.craft.add(m); this.camD = S.d; this.camH = S.h;
    const marks = kit.models[n]?.marks || {}, col = this.engC = S.eng || this.gateC;
    for (const k in marks) {
      const p = marks[k];
      if (k.startsWith('eng')) {
        const rad = p[3] || 0.2, pl = plume(bag, col, S.plume ? 2 : 3); pl.position.set(p[0], p[1], p[2] - rad * 0.3); pl.userData.r = rad; m.add(pl); this.plumes.push(pl);
      } else if (k.startsWith('trail') && S.trail && !this.R.q.lite) {
        const tr = new Trail(bag, S.trailC || col, S.trail, 20, S.trailK || 1.2, 0.09); tr.at = new THREE.Vector3(p[0], p[1], p[2]); this.group.add(tr.mesh); this.trails.push(tr);
      } else if (k.startsWith('gun')) this.guns.push(new THREE.Vector3(p[0], p[1], p[2]));
      else if (k.startsWith('exh')) (this.exh ||= []).push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    if (id === 'icebreaker') { this.blades = kit.many('c_shard', 4, { glow: col }); m.add(this.blades); }
    if (S.swim) { this.swim = 0; m.userData.u.uSwim.value.set(S.swim[0], 0, S.swim[1], S.swim[2]); }
    if (!this.d.ground) { this.shield = new THREE.Mesh(bag.get('sph', () => new THREE.SphereGeometry(1, 32, 16)), shieldMat(bag, col, 0, 5)); const sz = kit.size(n); this.shield.scale.set(sz.x * 0.62, Math.max(sz.y, sz.x * 0.4) * 0.75, sz.z * 0.62); this.shield.visible = false; m.add(this.shield); }
  }

  mesh(g, m, x = 0, y = 0, z = 0, parent = this.group) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; }
  follow(o) { this.late.push(() => { o.position.z = -this.c.s; }); return o; }
  geo(k, f) { return this.bag.get('cv:' + k, f); }
  // Where the three figures stand on the last run.
  ledge() { return this.X ? ledge(this) : null; }

  // ------------------------------------------------------------ items
  keyOf(it) {
    if (it.type === 'gate') return it.wall ? (it.max && it.hp > 0 || it.open ? 'lock' : 'wall') : 'gate';
    if (it.type === 'rock') return 'rock' + Math.min(this.props.rocks.length - 1, (it.seed * this.props.rocks.length) | 0);
    if (it.type === 'beam') return it.vert ? 'beamV' : 'beamH';
    return it.type;
  }
  view(it) {
    const key = this.keyOf(it), P = this.pool.get(key); let o = P?.pop();
    if (!o) { o = this.make(it, key); o.userData.key = key; }
    const u = o.userData; u.hit = 0; u.open = it.open ? 1 : 0; u.born = 0; o.visible = true; o.scale.setScalar(1);
    if (u.fit) u.fit(it);
    this.group.add(o); return o;
  }
  make(it, key) {
    const d = this.d, kit = this.kit, bag = this.bag, P = this.props, o = new THREE.Group(), u = o.userData;
    const disc = () => this.geo('disc', () => new THREE.CircleGeometry(1, 48)), quad = () => this.geo('quad', () => new THREE.PlaneGeometry(2, 2));
    switch (it.type) {
      case 'gate': {
        const col = it.wall ? this.iceC : this.gateC; u.col = col;
        if (d.ground) {
          const h = P.gateH || 3.2; u.posts = [-1, 1].map(s => { const p = kit.make(P.gate, { glow: col }); o.add(p); return p; });
          const cm = curtainMat(bag, col, 0.6); u.mem = this.mesh(this.geo('cur', () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), cm, 0, 0, 0, o); u.mem.renderOrder = 8;
          u.fit = g => { u.posts[0].position.x = -g.r; u.posts[1].position.x = g.r; u.mem.scale.set(g.r * 2, h, 1); cm.uniforms.uHit.value = 0; cm.uniforms.uA.value = 1; };
          break;
        }
        const sq = P.gate === 'c_sqgate';
        if (P.gate) { u.frame = kit.make(P.gate, { glow: col }); o.add(u.frame); }
        const gm = gateMat(bag, col, P.gateK ?? 0.8, sq ? 2 : d.kind === 'matrix' ? 1 : 0); u.mem = this.mesh(sq ? quad() : disc(), gm, 0, 0, 0, o); u.mem.renderOrder = 8;
        if (it.wall) {
          const wm = iceMat(bag, this.X, col, { style: this.th?.iceStyle || 0 }); u.wall = this.mesh(this.geo('wall', () => new THREE.PlaneGeometry(200, 130)), wm, 0, 0, -0.2, o); u.wall.renderOrder = 7;
          if (key === 'lock') { u.lock = this.mesh(disc(), lockMat(bag, this.X, col), 0, 0, 0.1, o); u.lock.renderOrder = 9; }
        }
        u.fit = g => { const r = sq ? g.r * 0.85 : g.r; u.frame?.scale.setScalar(r / 5); u.mem.scale.setScalar(r); gm.uniforms.uHit.value = 0; gm.uniforms.uA.value = 1; gm.uniforms.uC.value.set(col);
          if (u.wall) { u.wall.position.set(-g.x, -g.y, -0.2); u.wall.material.uniforms.uH.value.set(g.x, g.y, g.r); }
          if (u.lock) u.lock.scale.setScalar(g.r * 0.97); };
        break;
      }
      case 'rock': {
        const n = P.rocks[+key.slice(4)], m = u.m = kit.make(n, d.ground ? { cast: true, tint: P.rockTint?.[n]?.[it.id % 3] } : d.kind === 'matrix' ? { glow: this.rockC } : {}); o.add(m);
        if (d.ground) u.fit = g => { const fixed = P.rockFixed?.[n]; m.rotation.y = fixed !== undefined ? fixed + (g.seed - 0.5) * 0.5 : g.seed * 40; m.scale.setScalar(P.rockS?.[n] || 1); };
        else {
          const sz = kit.size(n), k = 2 / Math.max(sz.x, sz.y, Math.min(sz.z, sz.x * 1.3));
          if (d.kind === 'matrix') { u.shell = this.mesh(this.geo('sph', () => new THREE.SphereGeometry(1, 32, 16)), this.geo('rockShell', () => shieldMat(bag, this.rockC, 0.25, 4)), 0, 0, 0, o); }
          u.fit = g => { m.scale.setScalar(g.r * k * (P.rockK || 1)); m.rotation.set(g.seed * 9, g.seed * 5, 0); u.shell?.scale.setScalar(g.r * 1.25); };
        }
        break;
      }
      case 'beam': {
        const col = this.beamC, half = P.beamHalf ? P.beamHalf(it.vert) : it.vert ? d.h + 12 : d.w + 14;
        const len = P.beamLen || half * 2, cyl = this.geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 16, 1, true));
        const core = this.mesh(cyl, this.geo('beam' + len, () => beamMat(bag, col, 1.3 * (P.beamK || 1), len)), 0, 0, 0, o); core.scale.set(it.r * 0.6, len, it.r * 0.6); core.renderOrder = 9;
        const outer = this.mesh(cyl, this.geo('beamO' + len, () => beamMat(bag, col, 0.1 * (P.beamK || 1), len)), 0, 0, 0, o); outer.scale.set(it.r * 1.2, len, it.r * 1.2); outer.renderOrder = 9;
        u.half = half; u.body = [core, outer];
        if (P.beamMake) P.beamMake(o, it, len);
        else if (P.emitter) for (const s of [-1, 1]) { const e = kit.make(P.emitter, { glow: col }); e.position.y = s * half; if (s > 0) e.rotation.x = Math.PI; e.scale.setScalar(1.2); o.add(e); }
        if (!it.vert) o.rotation.z = Math.PI / 2;
        break;
      }
      case 'foe': {
        const leech = P.foe === 'c_leech', m = u.m = kit.make(P.foe, { glow: this.foeC }); o.add(m);
        if (!leech) { u.ring = kit.make('c_sentryring', { glow: this.foeC }); m.add(u.ring); }
        u.fit = g => { m.scale.setScalar(g.r * (leech ? 1.5 : 1.35)); };
        break;
      }
      case 'bolt': {
        const m = this.mesh(this.geo('bolt', () => new THREE.SphereGeometry(1, 12, 8)), this.geo('boltM', () => new THREE.MeshBasicMaterial({ color: C('#ff6030', 8) })), 0, 0, 0, o); m.scale.set(0.35, 0.35, 2.2);
        break;
      }
      case 'core': {
        u.m = kit.make('c_core', { glow: '#ff4060' }); u.m.scale.setScalar(it.r / 12); o.add(u.m);
        u.shield = this.mesh(this.geo('sph', () => new THREE.SphereGeometry(1, 32, 16)), shieldMat(bag, '#40a0ff', 1, 7), 0, 0, 0, o); u.shield.scale.setScalar(it.r * 1.25);
        u.rings = [0, 1].map(i => { const g = kit.make('c_corering', { glow: '#ff6080' }); g.scale.setScalar(it.r * (1.45 + i * 0.35) / 16); o.add(g); return g; });
        u.halo = halo(bag, '#ff4060', 30, 0.3); o.add(u.halo);
        break;
      }
    }
    return o;
  }

  // ------------------------------------------------------------ events
  shock(x, y, z, col, s = 12, life = 0.5, ride = 0) {
    if (this.R.q.lite) return;
    let k = this.shocks.find(q => !q.m.visible);
    if (!k) { if (this.shocks.length > 8) return; k = { m: this.mesh(this.geo('quad', () => new THREE.PlaneGeometry(2, 2)), shockMat(this.bag, col)) }; k.m.renderOrder = 12; this.shocks.push(k); }
    k.m.visible = true; k.m.position.set(x, y, z); k.m.scale.setScalar(s); k.m.material.uniforms.uC.value.set(col); k.t = ride ? 0.35 : 0; k.life = life; k.ride = ride; k.m.material.uniforms.uT.value = k.t;
  }
  flare(x, y, z, col, i = 400, r = 40, life = 0.4) { if (this.flashes.length < 6) this.flashes.push({ x, y, z, c: rgb(col), i, r, t: 0, life }); }

  event(e) {
    const c = this.c, fx = this.fx, g = this.d.ground, eye = this.camD ? 0 : 8, P = it => [it.x, it.y + (g ? 1 : 0), -it.s - eye], me = [c.x, c.y + (g ? 1 : 0), -c.s - eye];
    const sc = g ? 0.4 : eye ? 0.5 : 1, vz = -c.speed * 0.7, sh = this.shards, calm = this.calm;
    const burst = (p, col, o) => fx.burst(p[0], p[1], p[2], col, { g: 0, ...o });
    switch (e.type) {
      case 'fire': {
        const tz = -e.s, col = c.furyT > 0 ? '#ff8040' : this.fireC || '#60f0ff';
        const guns = this.guns.length ? this.guns : [_v.set(0, 0, -1)];
        for (const gp of guns) { const p = this.model ? gp.clone().applyMatrix4(this.model.matrixWorld) : gp.clone().add(this.craft.position); fx.tracer(p.x, p.y, p.z, e.x, e.y, tz, col, 0.07, 0.07, 5); fx.flash(p.x, p.y, p.z - c.speed * 0.03, col, 0.4, 0.05, 3); }
        this.kick = 1;
        if (e.hit) { burst([e.x, e.y, tz + 1], col, { n: 8, sp: 16, s: 0.15, life: 0.3 }); if (!calm) fx.flash(e.x, e.y, tz + 1, col, 2.2, 0.08, 2.5); }
        break;
      }
      case 'bit': { const col = e.it.gold ? '#ffc030' : this.bitC; burst(P(e.it), col, { n: 10, sp: 9 * sc, s: 0.1 * sc, life: 0.35, e: 3 }); fx.wave(...P(e.it), col, 1.6 * sc, 0.25); this.got = 1; break; }
      case 'gate': {
        const v = this.views.get(e.it.id); if (v) v.userData.hit = 1;
        burst(me, this.gateC, { n: 18, sp: 14 * sc, s: 0.12 * sc, life: 0.45 });
        if (!g && !eye) this.shock(e.it.x, e.it.y, -e.it.s - 6, this.gateC, e.it.r * 1.6, 0.5, 6);
        this.pulse?.(e.it.x, e.it.y, -e.it.s, this.gateC, (e.perfect ? 1.2 : 0.6) * (calm ? 0.3 : 1));
        this.flare(e.it.x, e.it.y + 2, -e.it.s - 4 - eye, this.gateC, 200 * sc, 30 * sc);
        break;
      }
      case 'breach': {
        const p = P(e.it); burst(p, this.iceC, { n: 60, sp: 40, s: 0.3, life: 0.8 });
        sh.burst(...p, this.iceC, { n: 50, sp: 26, s: 0.7, life: 1.1, spread: e.it.r * 1.6, vz: -c.speed * 0.5 });
        this.shock(...p, this.iceC, 14, 0.5); this.pulse?.(...p, this.iceC, calm ? 0.3 : 1.5); this.flare(...p, this.iceC, 1500, 70, 0.5);
        break;
      }
      case 'kill': {
        const p = P(e.it); burst(p, this.foeC, { n: 40, sp: 30, s: 0.25, life: 0.7 }); burst(p, '#ffd0a0', { n: 16, sp: 45, s: 0.25, life: 0.4 });
        if (!calm) fx.flash(...p, '#ff8060', 6, 0.18);
        sh.burst(...p, this.foeC, { n: 28, sp: 22, s: 0.5, life: 1, vz: -c.speed * 0.5, spread: 2 });
        this.shock(...p, this.foeC, 9, 0.45); this.flare(...p, '#ff6040', 1200, 50, 0.4);
        this.shake = Math.max(this.shake, 0.2); break;
      }
      case 'hurt': this.shake = 0.6; this.hurtT = 1; burst(me, '#ff6040', { n: 30, sp: 14 * sc, s: 0.14 * sc, life: 0.5 }); sh.burst(...me, '#ff6040', { n: 12, sp: 10 * sc, s: 0.15 * sc, life: 0.6, vz }); this.flare(...me, '#ff4020', 300 * sc, 20 * sc); break;
      case 'bump': this.shake = 0.25; this.hurtT = 0.5; break;
      case 'hit': if (e.it.type === 'core' || this.er() < 0.5) sh.burst(e.it.x, e.it.y, -e.it.s + e.it.r * 0.8, e.it.type === 'gate' ? this.iceC : this.foeC, { n: 3, sp: 14, s: 0.3, life: 0.5, spread: e.it.r }); break;
      case 'near': case 'dodge': this.nearT = 1; break;
      case 'roll': break;
      case 'boost': if (!g && this.model) { burst(me, this.engC, { n: 16, sp: 8, s: 0.1, life: 0.4 }); } break;
      case 'fury': this.pulse?.(...me, '#ff8040', calm ? 0.3 : 1.5); this.shock(me[0], me[1], me[2] - 14, '#ff8040', 16, 0.6); break;
      case 'foeFire': if (!calm) fx.flash(e.it.x, e.it.y, -e.it.s + 2, '#ff6030', 5, 0.15, 4); break;
    }
    this.onEvent?.(e);
  }

  // other pilots in the same course
  setPeers(list) {
    const seen = new Set(), id = this.craftId && this.craftId !== 'garvey' ? this.craftId : 'icebreaker', S = CRAFT[id];
    for (const p of list) {
      seen.add(p.id); let v = this.peers.get(p.id);
      if (!v) {
        v = new THREE.Group(); const m = this.kit.make('c_' + id, { glow: p.color, tint: _c.set(p.color).lerp(new THREE.Color(1, 1, 1), 0.5) }); m.scale.setScalar(S.s); v.add(m);
        const mk = this.kit.mark('c_' + id, 'eng0', null);
        if (mk) { const pl = plume(this.bag, p.color, 3); pl.position.set(mk[0], mk[1], mk[2]); const pk = S.plume || 1; pl.scale.set(mk[3] * 1.2 * pk, mk[3] * 1.2 * pk, mk[3] * 12 * pk); m.add(pl); }
        if (!this.R.q.lite && !this.d.ground) { v.userData.tr = new Trail(this.bag, p.color, 0.06, 20, 0.8, 0.12); this.group.add(v.userData.tr.mesh); }
        this.group.add(v); this.peers.set(p.id, v); v.position.set(p.x, p.y, -p.s);
      }
      v.userData.p = p;
    }
    for (const [id_, v] of this.peers) if (!seen.has(id_)) { v.removeFromParent(); v.userData.tr?.mesh.removeFromParent(); this.peers.delete(id_); }
  }

  update(dt, o = {}) {
    const c = this.c, d = this.d, fx = this.fx; this.t += dt; const t = this.t; this.calm = !!o.calm;
    for (const f of this.ticks) f(t, dt);
    for (const f of this.late) f(t, dt);

    // items
    const live = new Set(), lights = [], g = d.ground; let nb = 0, ng = 0; (this.occ ||= []).length = 0;
    const reach = this.reach || 420, back = !this.camD || g ? 0 : o.camHook ? this.R.cam.position.z + c.s : this.camD;
    for (const it of c.items) {
      const ds = it.s - c.s;
      if (it.dead || ds > reach || ds < -20 || (it.type === 'bit' && it.gone) || (it.type === 'bolt' && it.gone) || it.hidden) continue;
      if (it.type === 'bit') {
        const B = it.gold ? this.golds : this.bits, i = it.gold ? ng++ : nb++; if (i >= B.max) continue;
        const s = (this.props.bitS || (g ? 0.4 : 1)) * (it.cache ? 1.8 : 1) * sat((reach - ds) / 60) * (this.camD ? 1 : sat(ds / 6)), y = it.y + (g ? 1 : 0) + Math.sin(t * 3 + it.id) * 0.12 * s;
        B.set(i, mat4(it.x, y, -it.s, s, s, s, 0, t * 3 + it.id * 0.4));
        fx.glow(it.x, y, -it.s, s * 1.8, it.gold ? '#ffc030' : this.bitC, 0.3, 1.5);
        continue;
      }
      live.add(it.id); let v = this.views.get(it.id); if (!v) this.views.set(it.id, v = this.view(it));
      const u = v.userData, fade = sat((reach - ds) / 120); u.born += dt;
      if (it.type === 'beam') { const b = c.beamPos(it); v.position.set(it.vert ? b : 0, it.vert ? 0 : b, -it.s); }
      else v.position.set(it.x, it.y, -it.s);
      const fl = it.flash || 0; if (it.flash) it.flash = Math.max(0, it.flash - dt * 6);
      const ku = u.m?.userData.u;
      switch (it.type) {
        case 'gate': {
          const mu = u.mem.material.uniforms, locked = it.wall && it.hp > 0;
          // a gate once passed clears away before it stands between the camera and the craft
          const past = back > 1 ? sat(1 + (ds - 2) / (back * 0.5)) : 1;
          if (u.hit) { u.hit = Math.max(0.001, u.hit - dt * 2.5); mu.uHit.value = u.hit * (o.calm ? 0.3 : 1); mu.uA.value = u.hit * past * (u.wall && back > 1 ? 0.4 : 1); if (!g) v.scale.setScalar(1 + (1 - u.hit) * 0.15); if (u.wall) v.scale.setScalar(1); }
          else mu.uA.value = locked ? 0 : fade * (g ? sat(ds / 10) : this.camD ? past : sat(ds / 8));
          if (u.frame) { u.frame.visible = past > 0; if (this.props.gate !== 'c_sqgate') u.frame.rotation.z = t * 0.15 + it.id; u.frame.userData.u.uTint.value.w = (0.5 + 0.3 * fade + 0.6 * sat(ds / 200)) * (1 + (u.hit || 0)) * (this.props.gateE ?? 1); }
          if (u.wall) {
            if (it.open) u.open = Math.min(1, u.open + dt * 1.6);
            u.wall.visible = past > 0; u.wall.material.uniforms.uA.value.set(sat(1.2 - ds / 380) * (1 - u.open * 0.6) * (back > 1 ? sat(0.2 + ds / 25) * past : 1), o.calm ? fl * 0.2 : fl, u.open * 0.75, this.th?.iceStyle || 0);
            if (u.lock) { u.lock.visible = !it.open && past > 0; u.lock.material.uniforms.uS.value.set(1 - sat(it.hp / (it.max || 60)), o.calm ? 0 : fl); }
            if (it.open && !u.opened) { u.opened = true; const q = C(this.gateC); u.frame?.userData.u.uGlowT.value.set(q.r, q.g, q.b, 1); mu.uC.value.copy(q); }
            if (!it.open && u.opened) { u.opened = false; const q = C(u.col); u.frame?.userData.u.uGlowT.value.set(q.r, q.g, q.b, 1); }
          }
          if (ds < 120 && ds > -5) lights.push({ x: it.x, y: it.y + (g ? 2.5 : 0), z: -it.s, r: g ? 10 : it.r * 5, c: rgb(locked || (it.wall && !it.open) ? u.col : this.gateC), i: g ? 12 : 120 });
          if (!g && !u.hit) fx.glow(it.x, it.y, -it.s, it.r * 1.6, it.wall && !it.open ? u.col : this.gateC, 0.1 * fade * sat((ds - 60) / 150), 1.5);
          break;
        }
        case 'rock':
          if (g) { if (ds < 60) this.occ.push([it.x, 0, -it.s, 1]); if (ds < 150) { fx.glow(it.x, 2.5, -it.s, 1.1, '#ff4020', 0.5 + 0.3 * Math.sin(t * 8), 2); fx.disc(it.x, 0.04, -it.s, 1.8, '#ff3010', 0.35, 1.5); } }
          else { u.m.rotation.y += dt * 0.6; u.m.rotation.x += dt * 0.25; fx.glow(it.x, it.y, -it.s, it.r * 2, this.rockC, (d.kind === 'matrix' ? 0.2 : 0.1) * fade, 1.5); if (d.kind !== 'matrix') fx.ring(it.x, it.y, -it.s, it.r * 1.3, '#ff5030', 0.25 * fade * sat((ds - 20) / 60), 1.2); }
          break;
        case 'beam':
          if (ds < 150) lights.push({ x: it.vert ? v.position.x : c.x, y: it.vert ? c.y : v.position.y, z: -it.s, r: 30, c: rgb(this.beamC), i: 150 });
          u.tick?.(t, dt, it); break;
        case 'foe': {
          u.m.lookAt(_v.set(c.x, c.y, -c.s + 5)); // faces +z toward the player
          if (u.ring) { u.ring.rotation.z = t * 2 + it.id; u.m.rotateZ(Math.sin(t + it.id) * 0.3); }
          else ku.uSwim.value.set(0.35, t * 9 + it.id, 1.4, -3);
          ku.uFlashD.value.set(1, 0.8, 0.7, o.calm ? fl * 0.3 : fl * 1.5);
          const charge = it.shot < 0.5 && ds < 150 && ds > 30 ? 1 - it.shot * 2 : 0; // telegraph the next shot
          fx.glow(it.x, it.y, -it.s, it.r * (1.8 + charge), this.foeC, (0.22 + charge * 0.5) * fade, 1.5);
          break;
        }
        case 'bolt': fx.glow(it.x, it.y, -it.s, 3.2, '#ff4020', 0.9, 2.5); fx.beam(it.x, it.y, -it.s, it.x, it.y, -it.s - 9, 0.5, '#ff4020', 0.8, 3); break;
        case 'core': {
          u.m.rotation.y = t * 0.3; u.m.rotation.x = t * 0.17; u.shield.visible = !!it.shield; u.shield.rotation.y = t * 0.3; u.shield.material.uniforms.uHit.value = fl;
          u.rings.forEach((r, i) => r.rotation.set(t * (0.4 + i * 0.2), t * 0.3 * (i + 1), 0));
          const col = it.shield ? '#6080c0' : '#ff4060'; _c.set(col); ku.uGlowT.value.set(_c.r, _c.g, _c.b, 1); ku.uFlashD.value.set(1, 0.6, 0.5, o.calm ? fl * 0.1 : fl * 0.5); u.halo.material.uniforms.uC.value.copy(_c);
          lights.push({ x: it.x, y: it.y, z: -it.s + 15, r: 100, c: rgb(col), i: 1200 });
          break;
        }
      }
    }
    this.bits.flush(Math.min(nb, this.bits.max)); this.golds.flush(Math.min(ng, this.golds.max));
    for (const [id, v] of this.views) if (!live.has(id)) { v.removeFromParent(); this.views.delete(id); const k = v.userData.key; if (!this.pool.has(k)) this.pool.set(k, []); this.pool.get(k).push(v); }

    // craft
    const roll = c.roll > 0 ? (1 - c.roll / T.rollSec) * Math.PI * 2 * -c.rollDir : 0;
    const sp = c.speed / (d.speed * (c.pace || 1));
    this.boostK = damp(this.boostK || 0, c.boosting || c.furyT > 0 ? 1 : 0, 6, dt);
    this.kick = Math.max(0, (this.kick || 0) - dt * 8); this.hurtT = Math.max(0, (this.hurtT || 0) - dt * 2.5); this.got = Math.max(0, (this.got || 0) - dt * 4); this.nearT = Math.max(0, (this.nearT || 0) - dt * 2);
    this.craft.position.set(c.x, c.y + (g ? Math.abs(Math.sin(t * 20)) * 0.015 : Math.sin(t * 1.7) * 0.08), -c.s);
    this.bank = damp(this.bank || 0, -c.vx * (g ? 0.02 : 0.035), 8, dt);
    this.craft.rotation.set(g ? 0 : c.vy * 0.02, -c.vx * 0.012, (g ? this.bank * 0.4 : this.bank) + (g ? 0 : roll));
    this.craft.visible = !o.hideCraft;
    if (this.model) {
      const ku = this.model.userData.u, S = this.cs;
      this.model.position.z = this.kick * 0.12;
      const blink = c.safe > 0 && !d.safe ? (o.calm ? 0.25 : 0.5 + 0.5 * Math.sin(t * 30)) * 0.5 : 0;
      if (this.hurtT > 0 || blink) ku.uFlashD.value.set(1, 0.25, 0.15, Math.max(blink * 0.5, this.hurtT * (o.calm ? 0.2 : 0.5)));
      else if (c.furyT > 0) ku.uFlashD.value.set(1, 0.4, 0.1, 0.08 + 0.04 * Math.sin(t * 12));
      else { _c.set(this.bitC); ku.uFlashD.value.set(_c.r, _c.g, _c.b, this.got * 0.08); }
      ku.uTint.value.w = 1 + this.boostK * 0.6;
      // wheels roll with the road, slowed enough that their spokes still read as turning forward
      for (const w of this.model.userData.wheels || []) w.rotation.x = (w.rotation.x - Math.min(c.speed / (w.userData.r * S.s), T.wheelSpinRadPerSec * (1 + this.boostK * 0.3)) * dt) % (Math.PI * 2);
      if (S.swim) { this.swim += dt * (4 + this.boostK * 4); ku.uSwim.value.y = this.swim; ku.uSwim.value.x = S.swim[0] * (1 - this.boostK * 0.4); }
      this.craft.updateMatrixWorld(true);
      for (const pl of this.plumes) {
        const r = pl.userData.r, k = (0.8 + this.boostK * 1.1) * (0.92 + Math.sin(t * 40 + r * 10) * 0.08) * (S.swim ? 0.35 : 1);
        const pk = S.plume || 1, pr = r * (1.1 + this.boostK * 0.3) * (S.swim ? 0.6 : 1) * (0.4 + 0.6 * pk); pl.scale.set(pr, pr, r * 9 * k * pk);
        pl.getWorldPosition(_v); if (!o.hideCraft) fx.glow(_v.x, _v.y, _v.z + 0.2, Math.min(r * S.s, 0.3) * (2.2 + this.boostK * 1.8) * pk, c.furyT > 0 ? '#ff8040' : this.engC, 0.3 * pk, 2);
      }
      if (this.plumes[0]) { this.plumes[0].getWorldPosition(_v); lights.unshift({ x: _v.x, y: _v.y + 0.3, z: _v.z + 1.5, r: 8 * S.s + 4, c: rgb(this.engC), i: 8 * (1 + this.boostK) * (S.swim ? 3 : 1) }); }
      if (this.blades) {
        // escort blades hold a loose formation off the wingtips and close in under boost
        for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, o = i >> 1, R = 1 - this.boostK * 0.15 + this.got * 0.12, b = Math.sin(t * 2.2 + i * 1.7) * 0.05;
          this.blades.set(i, mat4(s * (1.85 + o * 0.3) * R, -0.1 + o * 0.28 + b, 1.0 + o * 0.45 + this.boostK * 0.3, 1, 1, 1 + this.boostK, 0, 0, s * (0.5 + b * 4))); }
        this.blades.flush(4);
      }
      if (this.shield) { const k = Math.max(c.roll > 0 ? 0.8 : 0, this.hurtT * 0.8, this.nearT * 0.3); this.shieldK = damp(this.shieldK || 0, k, 14, dt); this.shield.visible = this.shieldK > 0.02; this.shield.material.uniforms.uK.value = this.shieldK; this.shield.material.uniforms.uC.value.set(this.hurtT > 0.1 ? '#ff4020' : this.engC); }
    }
    if (this.chaser) { this.chaser.position.set(Math.sin(t * 0.4) * 40, 20 + Math.cos(t * 0.3) * 10, -c.s - lerp(400, 60, c.chase)); this.chaser.rotation.y = t * 0.2; }
    for (const v of this.peers.values()) {
      const p = v.userData.p, ox = v.position.x; v.position.x = damp(v.position.x, p.x, 8, dt); v.position.y = damp(v.position.y, p.y, 8, dt); v.position.z = -p.s; v.visible = !p.down;
      for (const w of v.children[0].userData.wheels || []) w.rotation.x = (w.rotation.x - T.wheelSpinRadPerSec * dt) % (Math.PI * 2);
      if (dt > 0 && !g) v.rotation.z = damp(v.rotation.z, clamp(-(v.position.x - ox) / dt * 0.04, -0.7, 0.7), 6, dt);
      if (p.fire && this.er() < dt * 18) fx.tracer(v.position.x, v.position.y, v.position.z, v.position.x * 0.3, v.position.y * 0.3, v.position.z - 90, p.color, 0.07, 0.07, 4);
    }

    // effects
    if (this.moteMesh) { const mu = this.moteMesh.material.uniforms; mu.uP.value.y = o.motion === 0 ? 0.3 : c.speed * (0.02 + this.boostK * 0.06); mu.uK.value = (this.motes.k ?? 1) * clamp(sp, 0.4, 1.6); }
    this.shards.update(dt);
    for (const k of this.shocks) if (k.m.visible) { k.t += dt / k.life; if (k.t >= 1) k.m.visible = false; else { k.m.material.uniforms.uT.value = k.t; if (k.ride) k.m.position.z = -c.s - k.ride; } }
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t += dt; if (f.t >= f.life) { this.flashes.splice(i, 1); continue; } lights.unshift({ x: f.x, y: f.y, z: f.z, r: f.r, c: f.c, i: f.i * (1 - f.t / f.life) * (o.calm ? 0.3 : 1) }); }

    // camera
    const cam = this.R.cam, k = o.snap ? 1000 : 10;
    const tx = c.x * (this.camD ? 0.85 : 1), ty = c.y * (this.camD ? 0.85 : 1) + this.camH;
    this.cam.x = damp(this.cam.x, tx, k, dt); this.cam.y = damp(this.cam.y, ty, k, dt); const tall = cam.aspect < 1 ? 1.5 : 1; this.cam.z = -c.s + (this.camD + (c.boosting ? 1.5 : 0) * (this.camD ? 1 : 0)) * tall;
    this.shake = Math.max(0, this.shake - dt * 1.8); const sh = this.shake * this.shake * (o.shake ?? 1) * (g ? 0.3 : 1.2);
    cam.position.set(this.cam.x + Math.sin(t * 50) * sh, this.cam.y + Math.cos(t * 43) * sh, this.cam.z);
    cam.up.set(0, 1, 0); cam.lookAt(c.x * 0.9, c.y * 0.9 + this.camH * 0.4, -c.s - 40);
    if (!g && o.motion !== 0) cam.rotateZ(this.bank * 0.3 * (o.motion ?? 1));
    const fov = (tall > 1 ? 80 : 68) + (o.motion === 0 ? 0 : clamp((sp - 1) * 22, -6, 14));
    if (Math.abs(cam.fov - fov) > 0.01 || cam.far !== 3000) { cam.fov = o.snap ? fov : damp(cam.fov, fov, 5, dt); cam.near = 0.3; cam.far = 3000; cam.updateProjectionMatrix(); }
    // keep the playfield sharp and let only the far distance soften
    const F = this.R.fx; F.noAO = !this.env && !this.R.world; F.dof = o.camHook ? 0 : this.dof.k; F.focus = Math.max(2, this.camD * tall); F.band = this.dof.band;
    if (o.camHook) o.camHook(cam, this);

    for (const tr of this.trails) { tr.mesh.visible = !o.hideCraft; if (o.snap) tr.pts.length = 0; tr.update(dt, _v.copy(tr.at).applyMatrix4(this.model.matrixWorld), cam.position); tr.mat.uniforms.uK.value = (this.cs.trailK || 1.2) * (0.6 + this.boostK); }
    for (const v of this.peers.values()) { const tr = v.userData.tr; if (tr) { tr.mesh.visible = v.visible; if (o.snap) tr.pts.length = 0; tr.update(dt, v.position, cam.position); } }

    this.liveLights = lights;
    if (this.light) this.light(dt, lights); else this.kit.lights(lights);
    const vol = this.env?.vol;
    if (vol && !this.R.world) {
      const out = [], z = -c.s;
      for (const l of lights) { if (out.length >= 4) break; if (l.i > 100) out.push(volLight(l.x, l.y, l.z, Math.min(l.r, 60) * 1.3, l.c, Math.min(l.i, 1500) * 1.5 * (this.volK ?? 1), 60)); }
      const L = this.volLoop, off = L ? -Math.floor(c.s / L) * L : 0, near = [];
      for (const l of this.volLights) for (const dz of L ? [off, off - L] : [0]) { const ahead = z - (l.p[2] + dz); if (ahead > -l.p[3] * 0.5 && ahead < 450) near.push([Math.abs(ahead - 80), l, dz]); }
      near.sort((a, b) => a[0] - b[0]);
      for (const [, l, dz] of near) { if (out.length >= NVOL) break; out.push(dz ? { p: [l.p[0], l.p[1], l.p[2] + dz, l.p[3]], c: l.c, d: l.d } : l); }
      vol.lights = out;
    }
    this.R.focus(this.craft.position);
  }

  dispose() {
    this.group.removeFromParent();
    for (const f of this.disposers) f();
    if (this.R.post.env === this.env) this.R.post.env = null;
    if (this.R.world && this.R.world === this.world) this.R.world = null;
    this.R.fx.band = 0;
    this.bag.dispose(); this.kit?.dispose();
    this.views.clear(); this.pool.clear();
  }
}
