// Draws the simulation: scenery, people, upcars, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Stage, loadRelief } from './gfx/stage.js';
import { Figure, loadBody, loadClips, trimBodies, POSES, LIB, look as actorLook } from './gfx/actors.js';
import { model, instance, trimModels } from './gfx/kit.js';
import { sweep } from './gfx/assets.js';
import { U } from './gfx/materials.js';
import { card } from './gfx/ads.js';
import * as things from './gfx/things.js';
import { dress, DYES, CROWD, peerLook, bodyOf } from './cast.js';
import { carFor } from './flight.js';
import { SWARMS, SIGHTS, sightDir, field } from './modes.js';
import { T } from './tuning.js';
import { clamp, lerp, damp, turn, wrap, dist2, smooth, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (a, h = 0) => V3(a.x, a.y + h, a.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const LOW = { ground: 0.5, kneel: 0.68, seated: 0.72, table: 0.72, lie: 0.2, down: 0.2, slump: 0.42, row: 0.58, lean: 0.88 };
const DANCES = ['dance', 'dance2', 'dance3', 'dance4', 'groove'];
const LIVELY = ['dance2', 'dance3', 'dance4', 'dance2']; // the plain male dance barely lifts its arms
const RITE_PROP = { bird: 'bird', wait: 'doughnut', spin: 'spinner', volley: 'ball' };
const SWARM_PROP = { mutant: ['mutant', 1.0], gift: ['gift', 1.5], chinos: ['chinos', 1.0], lizard: ['lizard', 1.5] };
const DREAM_PROPS = [['gift', 1.5], ['sneaker', 1.7], ['ball', 1.3], ['doughnut', 1.9], ['sodaCan', 1.3]];
const CAT_COL = { style: 0xff40a0, tech: 0x40c0ff, food: 0xffa030, fun: 0x60ff90, home: 0xb080ff, odd: 0xffe040, care: 0xffb0c0, news: 0xc0e0ff, crew: 0x80ffc0 };
const LANE_COL = [0xff40a0, 0x40c0ff, 0xffc040, 0x60ff90];
const ENGINE = { gryphon: 0x40c8ff, swarp: 0xff40a0, familyCar: 0x80ffd0, trafficCar: 0x80a0ff };
const tmp = V3(), tmp2 = V3(), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S4 = V3(), E4 = new THREE.Euler();
export const ready = loadRelief;


const fem = (f, c) => (f.def.female && LIB.clips[c + 'F'] ? c + 'F' : c);

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.st = new Stage(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.B = {}; this.K = {}; this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = []; this.shots = []; this.rain = [];
    this.yaw = Math.PI; this.pitch = 0.18; this.zoom = 1; this.lookT = 9; this.time = 0; this.fade = 1; this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.shiftV = 0; this.crowdV = 0;
    this.glitchV = 0; this.staticV = 0; this.drainV = 0; this.scrambleV = 0; this.kick = 0; this.boltT = 4; this.dof = 0; this.dofAt = 5; this.fov = 55;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.voice = null; this.n = 0; this.rowPh = 0;
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(q) { this.R.setQuality(q); this.fx.k = this.R.q.fx; }
  get crowdMax() { return { min: 5, low: 9, medium: 14, high: 22, ultra: 30 }[this.R.level] || 10; }
  thumb(k) { return things.adThumb(k); }

  // ---------------------------------------------------------------- loading
  needs(g) {
    const bodies = new Set(), models = new Set(), L = g.L;
    const body = w => bodies.add(dress(w, g.scene, g.ch).body);
    if (L.course) {
      const s = (g.mode || g.after)?.s || {};
      ['trafficCar', 'drone', carFor(g.ch, s)].forEach(m => models.add(m));
      if (s.style === 'test') models.add('swarp');
      if (s.coop) models.add('swarp');
      return { bodies: [], models: [...models] };
    }
    for (const a of g.actors) if (!a.hidden || !L.alone || g.scene.steps.some(s => s.t === 'play' && s.k === 'roam')) body(a.who);
    for (const s of g.scene.steps) {
      if (s.t !== 'play') continue;
      if (s.with && s.k !== 'fly') body(s.with);
      if (s.skin === 'evade') { body('hacker'); models.add('baton'); }
      if (s.skin === 'beams') body('bro');
      if (RITE_PROP[s.skin]) models.add(RITE_PROP[s.skin]);
      if (s.k === 'swarm') {
        const D = SWARMS[s.skin] || SWARMS.ads;
        if (SWARM_PROP[D.look]) models.add(SWARM_PROP[D.look][0]);
        if (D.bad) models.add('gift'); if (D.last) models.add(D.last);
        if (s.skin === 'dream') DREAM_PROPS.forEach(([m]) => models.add(m));
      }
    }
    if (g.actors.some(a => a.pose === 'lie')) models.add('blanket');
    if (L.id === 'whaler') models.add('oar');
    if (L.crowd.length) { CROWD.forEach(b => bodies.add(b)); for (const c of L.crowd) if (c.body) bodies.add(c.body); }
    return { bodies: [...bodies], models: [...models] };
  }
  async preload(g) {
    const { bodies, models } = this.needs(g);
    await Promise.all([loadClips(), loadRelief(), ...bodies.map(async b => { this.B[b] = await loadBody(b); }), ...models.map(async m => { this.K[m] = await model(m); }),
      ...[...new Set(g.L.items.filter(i => !i.prim).map(i => i.m))].map(m => model(m))]);
  }
  async load(g) {
    this.clear();
    if (this.lean) { sweep(3); trimModels(3, 12e6); for (const n of trimBodies(3, 10)) { delete this.B[n]; delete this.B['?' + n]; } }
    await this.preload(g);
    const fm = g.mode || g.after;
    if (!await this.st.build(g.L, fm?.cleared ? 'day' : g.mood)) return false;
    this.g = g; this.L = g.L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.yaw = g.p.yaw; this.pitch = 0.2; this.snap = true; this.shot = null; this.rshot = null; this.n = 0; this.orbit = 0; this.ryaw = undefined;
    this.glitchV = this.staticV = this.hurtV = this.flashV = this.kick = 0; this.drainV = g.feed.state === 'off' ? 0.35 : 0; this.crowdV = 0; this.spinA = 0; this.spinV = 0; this.drop = 0; this.lastSpk = null;
    this.scrambleV = this.st.look.scramble || 0; this.shiftV = this.st.look.shift || 0;
    const r = rng(g.L.seed), L = g.L;
    const list = L.crowd.slice().sort((a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || Math.hypot(a.x - L.cx, a.z - L.cz) - Math.hypot(b.x - L.cx, b.z - L.cz)).slice(0, this.crowdMax);
    for (const c of list) {
      const f = new Figure(this.B[c.body || r.pick(CROWD)], { dye: c.body ? undefined : c.dye ?? r.pick(DYES), shadow: this.R.q.detail > 0 });
      const y = c.y ?? L.floorAt(c.x, c.z);
      f.root.position.set(c.x, y, c.z); f.root.rotation.y = c.yaw; this.root.add(f.root);
      const clip = c.clip || (c.dance ? r.pick(DANCES) : c.walk || c.pose ? null : c.idle || r.pick(['stand', 'listen', 'think', 'stand2', 'say', 'wait']));
      const o = { f, x: c.x, y, z: c.z, hx: c.x, hz: c.z, yaw: c.yaw, walk: c.walk, tx: c.x, tz: c.z, wait: r() * 4, clip: clip && fem(f, clip), pose: c.pose, still: !!c.keep && c.pose !== 'row' && c.pose !== 'hang', lift: 0.6 + r() * 2.2, dance: c.dance };
      f.update(0.1, { clip: o.clip, pose: o.pose, far: true }); this.crowd.push(o);
    }
    if (L.id === 'whaler') {
      this.oars = [[-1, 1.2], [1, 2.4], [1, -1.2], [-1, 2.4]].map(([s, z]) => { const piv = new THREE.Group(); piv.position.set(s * 1.1, 0.62, z); this.root.add(piv); const o = this.prop('oar', piv); if (s < 0) o.rotation.y = Math.PI; piv.userData.s = s; return piv; });
    }
    if (L.course && fm) this.buildSky(fm);
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const c of this.crowd) c.f.dispose();
    for (const f of this.peerFigs.values()) this.dropPeer(f);
    for (const o of this.objs.values()) this.dropObj(o);
    for (const s of this.shots) s.o.removeFromParent();
    this.figs.clear(); this.objs.clear(); this.peerFigs.clear(); this.crowd = []; this.shots = []; this.rain = []; this.oars = null;
    if (this.sky) { for (const fl of this.sky.fleets) for (const m of fl.meshes) m.dispose(); this.sky = null; }
    this.root?.removeFromParent(); this.root = null; this.g = null; this.st.clear();
  }

  // ---------------------------------------------------------------- figures and props
  prop(m, parent = this.root) { const o = this.K[m] ? instance(this.K[m]) : new THREE.Group(); parent.add(o); return o; }
  bodyDef(name) {
    const def = this.B[name];
    if (!def && !this.B['?' + name]) { this.B['?' + name] = 1; loadBody(name).then(b => { this.B[name] = b; }).catch(() => {}); }
    return def;
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f) return f;
    const d = dress(a.who, this.g.scene, this.g.ch), def = this.bodyDef(d.body);
    if (!def) return null;
    if (a.pose === 'frozen') d.pale = 0.8;
    if (this.L.id === 'dream' || this.L.id === 'whaler' && a.me) d.glow = 0.25;
    f = new Figure(def, d); f.glow0 = d.glow || 0; f.dance = DANCES[a.id % 4];
    this.root.add(f.root); this.figs.set(a.id, f);
    return f;
  }
  gear(f, kind) {
    if (f.gearKind === kind) return;
    f.gear?.removeFromParent(); f.gearKind = kind; f.gear = null;
    if (kind === 'baton') { const o = f.gear = this.prop('baton', f.bone('handR')); o.position.set(-0.08, -0.02, 0.02); o.rotation.x = Math.PI / 2; o.scale.setScalar(1.2); }
    else if (kind === 'blanket') { const o = f.gear = this.prop('blanket', f.root); const k = f.height / 1.8; o.scale.set(k * 0.95, k * 0.95, k * 0.95); o.position.set(0, -0.02, 0.1 * k); }
  }
  // A one-off gesture laid over whatever the figure is doing.
  gesture(a, clip, dur = 0.8) { const f = a && this.figs.get(a.id); if (f && LIB.clips[clip]) f.once = { clip, t: 0, dur }; }

  animate(f, a, dt, g) {
    const line = g.talk?.l || g.bark, m = g.live;
    const mine = !!line && !line.n && (g.talk ? g.speaker === a : bodyOf(line) === a.who && line.fx !== 'feed' && line.fx !== 'mem');
    const talking = mine && !line.fx;
    const s = f.s ||= {};
    s.speed = a.speed; s.clip = null; s.clipT = undefined; s.pose = null; s.k = a.k || 0; s.ph = undefined; s.act = null; s.rate = 1;
    s.talk = talking && !(g.talk && g.talk.t > g.talk.dur); s.emo = mine ? line.e : a.emo || null;
    s.voice = s.talk && this.voice ? this.voice() : undefined; s.look = 0; s.pitch = 0; s.shut = false; s.walk = null; s.shiver = 0; s.stare = false;
    let pose = a.pose;
    if (g.float > 0.15 && !LOW[pose]) { pose = 'drift'; s.k = 0.1; }
    if (f.once) { f.once.t += dt; if (f.once.t > f.once.dur) f.once = null; }
    if (pose) {
      if (POSES[pose]) s.pose = pose;
      else if (pose === 'table' || (pose === 'seated' && this.L.id === 'farm')) s.clip = fem(f, s.talk ? 'tableSay' : 'table');
      else if (pose === 'seated') {
        const low = ['sad', 'grief', 'fear', 'hurt', 'weary', 'dread', 'plead'].includes(line?.e);
        if (this.L.id === 'car') { s.clip = fem(f, s.talk && !a.me ? 'seatSay' : 'seated'); if (a.me && this.L.scroll) s.pose = 'drive'; }
        else s.clip = fem(f, s.talk ? (low && !f.def.female ? 'seatFret' : 'seatSay') : 'seated');
      }
      else if (pose === 'dance') {
        if (a.me && m?.k === 'dance') { const i = Math.floor(Math.max(0, m.beat) / 8) % 4; s.clip = fem(f, m.groove < 0.25 ? 'groove' : f.def.female ? DANCES[i] : LIVELY[i]); }
        else s.clip = fem(f, a.who === 'hacker' ? 'rap' : f.dance);
      }
      else if (pose === 'frozen') { s.clip = fem(f, a.id % 2 ? 'dance2' : 'cheer'); s.clipT = 1.3; s.stare = true; }
      else if (LIB.clips[pose]) s.clip = fem(f, pose);
      if (pose === 'lie') {
        s.shut = !talking && !a.me;
        const o = g.actors.find(b => b !== a && !b.hidden && dist2(a, b) < 4);
        if (o && !s.shut) s.k = clamp(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw) * 2, -2.4, 2.4);
      }
      if (pose === 'ground' || pose === 'kneel' || pose === 'lean') s.k = s.talk ? 0.5 : a.k || 0;
      if (pose === 'row') s.ph = this.rowPh;
      if (pose === 'down' || pose === 'slump') { s.shut = pose === 'down' && !talking; s.shiver = 1; s.emo ||= 'fear'; }
    }
    if (f.once && !LOW[pose] && pose !== 'drift') { s.clip = f.once.clip; s.clipT = f.once.t + (f.once.from || 0); s.pose = null; }
    if (a.me && m) {
      if (m.dash > 0) { s.clip = 'dash'; s.clipT = 0.15 + (T.dashS - m.dash); }
      else if (m.k === 'roam' && m.near && m.def.hold && m.near.k > 0) { if (m.skin === 'banners') { s.pose = 'offer'; s.k = 1; } else s.clip = 'work'; }
      if (m.k === 'rite' && !pose && !f.once) {
        if (m.skin === 'signal' || m.skin === 'boot') { s.pose = 'brace'; s.emo = 'dread'; }
        if (m.skin === 'grid') s.emo = 'awkward';
        if (m.skin === 'fidget') { s.clip = 'fret'; s.emo = 'dread'; }
        if (m.skin === 'sign') s.emo = 'cold';
        if (m.skin === 'volley' || m.skin === 'hoops') { s.emo = m.skin === 'hoops' ? 'chill' : 'bored'; if (m.since < 0.6) { s.pose = 'toss'; s.k = Math.sin(m.since / 0.6 * Math.PI); } else s.pose = 'carry'; }
      }
      if (m.chaser) s.emo ||= 'fear';
    }
    if (m?.skin === 'volley' && m.mate === a && m.since > 0.6 && m.since < 1.2) { s.pose = 'toss'; s.k = Math.sin((m.since - 0.6) / 0.6 * Math.PI); }
    if (m?.chaser === a && a.speed > 0.5) { s.pose = 'point'; s.emo = 'doom'; }
    if (!s.emo && (g.mood === 'alarm' || g.scene.music === 'dread')) s.emo = 'dread';
    if (!s.emo && g.scene.music === 'sad') s.emo = 'sad';
    if (!s.emo && g.scene.music === 'mal') s.emo = 'daze';
    // eyes on whoever is speaking
    const other = g.talk ? (a === g.speaker ? this.shot?.other : g.speaker) : g.choice ? (a === g.p ? g.who(g.chat?.s.with) : g.p) : null;
    if (other && other !== a && !['lie', 'down', 'slump', 'frozen'].includes(pose) && a.speed < 0.5) {
      const rel = wrap(Math.atan2(other.x - a.x, other.z - a.z) - a.yaw);
      s.look = clamp(rel, -1.1, 1.1);
      s.pitch = clamp((this.eye(a) + a.y - this.eye(other) - other.y) / Math.max(1, dist2(a, other)), -0.4, 0.4);
    }
    const d = Math.hypot(a.x - this.camPos.x, a.z - this.camPos.z);
    s.far = d > 14;
    f.update(dt, s);
    const glowTo = f.glow0 + (a.glow || 0) + (m?.k === 'bounce' && !a.me && a.stun > 0 ? 0.5 : 0) + (m?.k === 'bounce' && a.me && m.lunge > 0 ? 0.4 : 0);
    f.u.uFx.value.w = damp(f.u.uFx.value.w, glowTo, 6, dt);
  }

  // A keyed object that lives as long as it is asked for each frame.
  obj(key, make) {
    let o = this.objs.get(key);
    if (!o) { o = make(); o.rotation.order = 'YXZ'; this.root.add(o); this.objs.set(key, o); }
    o.userData.live = true; return o;
  }
  dropObj(o) {
    o.removeFromParent();
    for (const m of o.userData.mats || []) m.dispose();
    if (o.userData.own) o.traverse(c => { if (c.material && !c.material.userData.shared) c.material.dispose(); });
  }
  own(o) { o.userData.own = true; return o; }

  place(dt) {
    const g = this.g, L = this.L, m = g.live, live = new Set();
    if (L.id === 'whaler') {
      this.rowPh += dt * (m?.skin === 'row' ? (m.inside ? 0.7 : 0.35) : 0.4);
      const ph = this.rowPh * 6.283;
      for (const piv of this.oars) { const s = piv.userData.s; piv.rotation.set(0, -s * Math.sin(ph) * 0.5, -s * (0.28 + Math.cos(ph) * 0.1)); }
    }
    for (const a of g.actors) {
      if (a.hidden) { const f = this.figs.get(a.id); if (f) { f.root.visible = false; live.add(a.id); } continue; }
      const f = this.figFor(a); if (!f) continue; live.add(a.id);
      f.root.visible = !(a.me && this.hideHero);
      // keep bystanders out of the foreground of a close shot
      if (f.root.visible && g.choice && this.shot?.subj && !this.cine && a !== this.shot.subj) {
        const c = this.camPos, d = Math.hypot(a.x - c.x, a.z - c.z), o = this.shot.subj;
        // the listener too, when the answers push their shoulder across the picture
        if (a === this.shot.other && L.id !== 'car' ? d < Math.hypot(o.x - c.x, o.z - c.z) - 0.4 : d < 3.2) f.root.visible = false;
      }
      // nobody stands in the lens while things swarm at it
      if (m?.k === 'swarm' && this.rshot?.m === m && Math.hypot(a.x - this.rshot.pos.x, a.z - this.rshot.pos.z) < 2.6) f.root.visible = false;
      const lift = g.float > 0.001 ? g.float * (0.8 + (a.id % 4) * 0.45) + Math.sin(this.time + a.id) * 0.15 * g.float : 0;
      f.root.position.set(a.x, a.y + lift, a.z);
      let tilt = 0;
      if (m?.k === 'bounce' && !a.ground) { tilt = clamp(Math.hypot(a.vx, a.vz) * 0.05, 0, 0.6); if (a.stun > 0) { f.tumble = (f.tumble || 0) + dt * 5 * Math.min(1, a.stun); tilt = f.tumble; } else f.tumble = 0; }
      f.tilt = this.snap ? tilt : a.stun > 0 ? tilt : damp(f.tilt || 0, tilt, 8, dt);
      f.root.rotation.set(f.tilt, a.yaw, 0, 'YXZ'); f.aloft = lift > 0.1 || f.tilt > 0.05 || (m?.k === 'bounce' && !a.ground);
      this.gear(f, a.gear || (a.pose === 'lie' && L.indoor ? 'blanket' : null));
      this.animate(f, a, dt, g);
    }
    for (const [id, f] of this.figs) if (!live.has(id)) { f.dispose(); this.figs.delete(id); }

    if (this.sky) this.placeSky(dt);
    if (this.st.tagged.volley) this.st.tagged.volley.visible = m?.skin !== 'volley';
    if (m) this.placeMode(m, dt);
    if (g.explore && !g.talk && !g.mode && !this.noMarks) for (const s of g.openSpots) this.fx.decal('s' + s.i, s.x, s.y, s.z, s.npc ? 0.8 : 1.1, 0, s.opt ? 0x70b0ff : 0xffc060, 2);
    // the dial stays in the middle of the circle
    if (L.ring && g.p.pose === 'ground' && this.K.spinner) {
      const c = L.marks.focus, o = this.obj('dial', () => instance(this.K.spinner)); o.position.set(c.x, 0.01, c.z);
      if (m?.skin === 'spin') this.spinV = Math.max(this.spinV, 2 + m.x * 3);
      this.spinA += this.spinV * dt; this.spinV = damp(this.spinV, 0, 1.2, dt); o.rotation.y = this.spinA;
    }
    if (L.id === 'car') {
      if (m?.skin === 'drop') { this.drop = Math.min(70, this.drop + dt * 30 * m.y); if (m.inside) this.shake(dt * 2.5); }
      else this.drop = damp(this.drop, 0, 0.3, dt);
      this.st.lift = this.drop;
    }
    for (const [k, o] of this.objs) { if (!o.userData.live) { this.dropObj(o); this.objs.delete(k); } else o.userData.live = false; }
    this.shots = this.shots.filter(s => {
      s.t += dt; const u = Math.min(1, s.t / s.dur); s.o.position.lerpVectors(s.a, s.b, u); s.o.position.y += Math.sin(u * Math.PI) * (s.arc || 0);
      if (u >= 1) { s.o.removeFromParent(); s.end?.(); return false; } return true;
    });

    // passers-by
    const hush = g.actors.length && L.id === 'party' && g.scene.steps.some(s => s.c === 'sfx' && s.a[0] === 'hush') && !g.actors.some(a => a.pose === 'dance');
    for (const c of this.crowd) {
      let sp = 0;
      if (c.walk) {
        const d = Math.hypot(c.tx - c.x, c.tz - c.z);
        if (d < 0.3) { c.wait -= dt; if (c.wait <= 0) { const o = L.open(c.hx + rnd(5), c.hz + rnd(8)); if (!L.blocked(c.x, c.z, o.x, o.z)) { c.tx = o.x; c.tz = o.z; } c.wait = 2 + Math.random() * 5; } }
        else { sp = 1.2; c.yaw = turn(c.yaw, Math.atan2(c.tx - c.x, c.tz - c.z), 5, dt); c.x += (c.tx - c.x) / d * sp * dt; c.z += (c.tz - c.z) / d * sp * dt; c.f.root.position.set(c.x, L.floorAt(c.x, c.z), c.z); c.f.root.rotation.y = c.yaw; }
      }
      let pose = c.pose, clip = hush && c.dance ? fem(c.f, 'stand') : c.clip;
      if (c.dance) { c.f.root.position.y = c.y + g.float * c.lift; if (g.float > 0.15) pose = 'drift'; }
      const dc = Math.hypot(c.x - this.camPos.x, c.z - this.camPos.z);
      c.f.root.visible = dc > (L.id === 'whaler' ? 0.8 : 1.4) && dc < 90 && !(this.shot?.subj && dc < 3 && (g.choice || this.blocks(c)));
      c.acc = (c.acc || 0) + dt;
      if (c.f.root.visible && c.acc > (this.smooth ? 0 : c.still ? 0.2 : dc > 25 ? 0.1 : 0.03)) { c.f.update(c.acc, { speed: sp, clip, pose, ph: this.rowPh + c.x * 0.05, far: true }); c.acc = 0; }
    }
    this.placePeers(dt);
    this.focus.set(g.p.x, g.p.y, g.p.z); U.uPlayer.value.copy(this.focus);
  }
  blocks(c) { const s = this.shot.subj, vx = s.x - this.camPos.x, vz = s.z - this.camPos.z, l2 = vx * vx + vz * vz || 1, u = ((c.x - this.camPos.x) * vx + (c.z - this.camPos.z) * vz) / l2; return u > 0 && u < 1.1 && Math.hypot(this.camPos.x + vx * u - c.x, this.camPos.z + vz * u - c.z) < 0.9; }

  // ---------------------------------------------------------------- games on foot and on screen
  placeMode(m, dt) {
    const g = this.g, p = g.p, fx = this.fx, t = this.time;
    if (m.k === 'roam' || m.k === 'maze') {
      const col = m.def?.color || 0xffd060;
      for (const s of m.open) {
        if (!this.noMarks || m.skin === 'banners') fx.decal('t' + s.i, s.x, s.y, s.z, m.k === 'maze' ? 1.4 : T.reachM * 0.8, s.k || 0, col, s.k > 0 ? 0 : 2);
        if (m.skin === 'banners') {
          const o = this.obj('b' + s.i, () => things.banner(s.i)); o.position.set(s.x, s.y, s.z); o.rotation.y = Math.atan2(this.camPos.x - s.x, this.camPos.z - s.z);
          o.children.forEach((c, i) => { const h = c.userData.home; c.position.set(h.x * (1 + s.k * 1.2) + rnd(0.05 * s.k), h.y + Math.sin(t * 2 + i) * 0.08, h.z - s.k * 0.6); c.rotation.y = (h.x > 0 ? -1 : 1) * s.k * 1.2; });
        } else if (!this.noMarks && !m.lead) { const o = this.obj('c' + s.i, () => this.own(things.beacon(col, m.k === 'maze' ? 8 : 2.6))); o.position.set(s.x, s.y, s.z); }
        if (m.skin === 'memory' && Math.random() < dt * 14) fx.emit(s.x + rnd(0.8), s.y + Math.random() * 2, s.z + rnd(0.8), { color: col, i: 3, vy: 0.6, life: 1.4, s0: 0.06, s1: 0 });
      }
      if (m.chaser) {
        const a = m.chaser; fx.decal('chase', a.x, a.y, a.z, 1.2, 1, 0xff3020, 2);
        if (Math.random() < dt * 10) fx.emit(a.x + rnd(0.3), a.y + 1.2 + rnd(0.3), a.z + rnd(0.3), { color: 0x60c0ff, i: 4, vx: rnd(2), vy: rnd(2), vz: rnd(2), life: 0.3, s0: 0.05, s1: 0 });
      }
      for (const h of m.hazards || []) if (!h.hit) {
        fx.decal('h' + h.id, h.x, h.y, h.z, h.r, h.t / h.warn, 0x60ff60, 0);
        if (Math.random() < dt * 20) { const a = Math.random() * 6.28; fx.emit(h.x + Math.cos(a) * h.r, h.y + 0.1, h.z + Math.sin(a) * h.r, { color: 0x80ff80, i: 3, vy: 1.5, life: 0.5, s0: 0.05, s1: 0, k: 4 }); }
      }
    } else if (m.k === 'resist') {
      for (const s of m.open) {
        const ok = s.k >= T.browseNeed, col = s.k > 0.85 ? 0xff4030 : ok ? 0x60ff90 : 0xffc040;
        fx.decal('k' + s.i, s.x, s.y, s.z, 1.3, s.k, col, s.k > 0 ? 0 : 2);
        const o = this.obj('w' + s.i, () => { const c = card(s.i * 2 + 1); return c; });
        o.position.set(s.kx, 3.3 + Math.sin(t * 1.5 + s.i) * 0.1, s.kz); o.rotation.y = Math.atan2(this.camPos.x - s.kx, this.camPos.z - s.kz); o.scale.setScalar(1.6 + s.k * 1.4);
        if (s.k > 0 && Math.random() < dt * 20) fx.emit(s.kx + rnd(0.7), 1 + Math.random() * 1.5, s.kz + rnd(0.7), { color: col, i: 3, vy: 1, life: 0.6, s0: 0.06, s1: 0 });
      }
    } else if (m.k === 'bounce') {
      for (const a of [p, ...m.foes]) fx.decal('f' + a.id, a.x, 0, a.z, 0.6, 0, a === p ? 0x60c0ff : a.stun > 0 ? 0x806080 : 0xff60c0, 2);
      if (m.lunge > 0 && Math.random() < dt * 40) fx.emit(p.x, p.y + 1, p.z, { color: 0x60c0ff, i: 3, life: 0.4, s0: 0.25, s1: 0 });
    } else if (m.k === 'swarm') {
      const F = field(this.w, this.h), D = this.swarmDepth || 4, cam = this.R.cam;
      const unit = 2 * D * Math.tan(cam.fov * Math.PI / 360) * (Math.min(this.w, this.h) * 0.2) / this.h;
      for (const it of m.items) {
        const o = this.obj('i' + it.id, () => this.swarmThing(m, it));
        const u = it.t / it.life, grow = smooth(it.t / 0.35) * (u > 0.85 ? 0.6 + 0.4 * Math.abs(Math.sin(it.t * 14)) : 1);
        const depth = m.def.push ? D * lerp(1.5, 0.7, u) : D * (1 + ((it.id * 0.37) % 0.3) - 0.15);
        this.unproject(F.cx + it.x * F.sx, F.cy - it.y * F.sy, depth, o.position);
        o.quaternion.copy(cam.quaternion);
        o.scale.setScalar(unit * grow * (it === m.aim ? 1.15 : 1) * (m.def.push ? 0.9 : depth / D));
        it.wx = o.position.x; it.wy = o.position.y; it.wz = o.position.z;
        const inner = o.userData.inner;
        if (inner) { inner.rotation.y = it.look === 'mutant' ? Math.sin(t * 3 + it.id) * 0.4 : it.look === 'chinos' ? Math.sin(t * 2 + it.id) * 0.6 : t * 1.2 + it.id; inner.rotation.z = Math.sin(t * 2 + it.ph) * 0.12; }
        o.userData.flap?.(t);
      }
    } else if (m.k === 'dance') {
      fx.decal('dance', p.x, p.y, p.z, 1.6 + (1 - m.pulse) * 0.4, 1 - m.pulse, LANE_COL[Math.abs(Math.floor(m.beat)) % 4], 2);
      if (m.skin === 'rain') {
        if (!this.rain.length) for (let i = 0; i < 16; i++) { const c = card(i); c.scale.setScalar(0.5); this.root.add(c); this.rain.push({ c, a: i * 2.4, r: 1.5 + (i % 4) * 0.7, y: Math.random() * 4 }); }
        for (const d of this.rain) { d.y -= dt * 1.4; if (d.y < 0) d.y = 3.4; d.a += dt * 0.3; d.c.position.set(p.x + Math.cos(d.a) * d.r, d.y, p.z + Math.sin(d.a) * d.r); d.c.rotation.set(0, -d.a + Math.PI / 2, Math.sin(t + d.r) * 0.3); }
      }
    } else if (m.k === 'rite') this.riteFx(m, dt);
    else if (m.k === 'sift' && this.L.void && m.card) {
      const o = this.obj('sift' + m.i, () => card(m.card.icon));
      const F = field(this.w, this.h); this.unproject(F.cx, F.cy, 8, o.position); o.quaternion.copy(this.R.cam.quaternion); o.rotateY(Math.sin(t * 0.8) * 0.25);
      o.scale.setScalar((this.w < this.h ? 2.6 : 4.2) * smooth(m.card.t / 0.3));
    }
    if (m.k !== 'dance' && this.rain.length) this.clearRain();
  }
  clearRain() { for (const d of this.rain) d.c.removeFromParent(); this.rain = []; }
  swarmThing(m, it) {
    const g = new THREE.Group();
    let P = SWARM_PROP[it.look];
    if (m.skin === 'dream' && it.look === 'gift') P = DREAM_PROPS[it.kind % DREAM_PROPS.length];
    if (P && this.K[P[0]]) {
      const inner = instance(this.K[P[0]], { shadow: false }); inner.scale.setScalar(P[1]);
      if (it.look === 'lizard') { const tilt = new THREE.Group(); tilt.rotation.x = 0.9; tilt.add(inner); g.add(tilt); } else g.add(inner);
      g.userData.inner = inner;
      g.add(things.halo(it.bad ? 0xff3030 : m.def.color));
    } else {
      const s = things.shape(P ? 'orb' : it.look, m.def.color, it.kind); g.add(s); g.userData.flap = s.userData.flap;
      if (it.look === 'wing' || it.look === 'orb' || it.look === 'slab' || it.look === 'card') g.userData.mats = [...new Set(s.children.map(c => c.material).filter(x => x.uniforms?.uK))];
      if (it.look === 'orb') g.userData.mats = [s.children[0].material];
      if (it.look !== 'card') g.add(things.halo(m.def.color));
    }
    return g;
  }
  unproject(x, y, depth, out) {
    const cam = this.R.cam; out.set(x / this.w * 2 - 1, 1 - y / this.h * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    const f = cam.getWorldDirection(tmp2); return out.multiplyScalar(depth / Math.max(0.2, out.dot(f))).add(cam.position);
  }

  riteFx(m, dt) {
    const g = this.g, p = g.p, L = this.L, fx = this.fx, t = this.time, c = L.marks.focus || { x: p.x, y: p.y + 1.4, z: p.z };
    const col = new THREE.Color(m.color).getHex();
    const other = g.actors.find(a => a !== p && !a.hidden && (a.pose === 'down')) || (m.skin === 'grid' && g.who('quendy')) || g.actors.find(a => a !== p && !a.hidden && dist2(a, p) < 6);
    switch (m.skin) {
      case 'bird': {
        const o = this.obj('bird', () => { const q = instance(this.K.bird); q.scale.setScalar(1.6); return q; });
        o.position.set(c.x - m.tx * 0.6, c.y + m.ty * 0.4, c.z); o.rotation.set(0, Math.cos(t * 0.55 + m.ph) > 0 ? -1.4 : 1.4, Math.sin(t * 3) * 0.3);
        if (m.inside && Math.random() < dt * 20) fx.emit(o.position.x, o.position.y, o.position.z, { color: col, i: 3, life: 0.5, s0: 0.03, s1: 0 });
        break;
      }
      case 'juice': {
        const o = this.obj('juice', () => this.own(things.juice())); o.position.set(c.x, c.y + (m.y - 0.5) * 0.3, c.z); o.scale.setScalar(0.08 + (m.inside ? 0.008 : 0));
        if (m.inside && Math.random() < dt * 10) fx.emit(c.x + rnd(0.15), o.position.y + rnd(0.15), c.z + rnd(0.15), { color: col, i: 3, vy: 0.2, life: 0.8, s0: 0.02, s1: 0 });
        break;
      }
      case 'grid': {
        const who = other || p, e = this.eye(who) - 0.06, face = who.yaw;
        const a = this.obj('g1', () => this.own(things.grid(0xffe080))), b = this.obj('g2', () => this.own(things.grid(0x60d0ff)));
        const f = this.figs.get(who.id), base = f ? f.worldOf('head', V3()).add(V3(Math.sin(face) * 0.25, 0.07, Math.cos(face) * 0.25)) : V3(who.x + Math.sin(face) * 0.3, who.y + e, who.z + Math.cos(face) * 0.3);
        for (const [o, x, y] of [[a, m.tx, m.ty], [b, m.cx, m.cy]]) { o.position.set(base.x + Math.cos(face) * x * 0.18, base.y + y * 0.15, base.z - Math.sin(face) * x * 0.18); o.rotation.y = face; o.scale.setScalar(0.17); }
        b.material.uniforms.uK.value = m.inside ? 2 : 1;
        break;
      }
      case 'wait': {
        const o = this.obj('dough', () => { const q = instance(this.K.doughnut); q.scale.setScalar(0.35); return q; });
        o.position.set(c.x, c.y + (m.ready ? 0.12 + Math.sin(t * 6) * 0.02 : 0), c.z); o.rotation.y = t;
        if (m.ready && Math.random() < dt * 25) fx.emit(c.x + rnd(0.15), c.y + 0.1, c.z + rnd(0.15), { color: col, i: 3, vy: 0.6, life: 0.7, s0: 0.03, s1: 0 });
        break;
      }
      case 'dart': {
        const [x, y] = this.dartSpot(m.got), n = Math.atan2(-c.x, -c.z);
        const o = this.obj('dart', () => this.own(things.bullseye(0xff4030)));
        o.position.set(c.x + Math.cos(n) * x + Math.sin(n) * 0.12, c.y + y, c.z - Math.sin(n) * x + Math.cos(n) * 0.12); o.rotation.y = n; o.scale.setScalar(m.inside ? 0.13 : 0.1);
        break;
      }
      case 'signal': case 'boot': case 'breath': {
        const who = m.skin === 'signal' && other?.pose === 'down' ? other : p, e = this.eye(who);
        const rate = m.inside ? 30 : 6;
        if (Math.random() < dt * rate) { const a = Math.random() * 6.28, r = 0.9; fx.emit(who.x + Math.cos(a) * r, who.y + e + rnd(0.4), who.z + Math.sin(a) * r, { color: col, i: 3, vx: -Math.cos(a) * 1.6, vz: -Math.sin(a) * 1.6, life: 0.55, s0: 0.04, s1: 0.01 }); }
        who.glow = m.skin === 'boot' ? m.progress * 0.6 : m.inside ? 0.25 : 0;
        if (m.skin === 'signal' && !m.inside) this.staticV = Math.max(this.staticV, 0.12);
        break;
      }
      case 'erase': {
        for (let i = 0; i < 8; i++) {
          if (i / 8 < m.fill) continue;
          const o = this.obj('e' + i, () => { const q = things.shape('orb', 0xffc8a0, i); q.userData.mats = [q.children[0].material]; return q; }); const a = i / 8 * 6.283 + t * 0.3;
          o.position.set(c.x + Math.cos(a) * 0.9, c.y + Math.sin(a * 2) * 0.3, c.z + Math.sin(a) * 0.9); o.scale.setScalar(0.3 + (m.inside ? rnd(0.05) : 0)); o.userData.flap(t);
        }
        if (m.inside) this.glitchV = Math.max(this.glitchV, 0.25);
        break;
      }
      case 'story': case 'code': {
        const who = other || p;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + t * 0.3, q = V3(who.x + Math.sin(a) * 0.9, who.y + 1.7 + (i % 2) * 0.3, who.z + Math.cos(a) * 0.9);
          if (m.lit === i) fx.glowAt(q, col, 0.25, 0.05, 2);
        }
        break;
      }
      case 'sign': if (m.inside && Math.random() < dt * 24) { const a = Math.random() * 6.28; fx.emit(c.x + Math.cos(a) * 3, 0.4, c.z + Math.sin(a) * 3, { color: col, i: 3, vy: 1.6, life: 1.2, s0: 0.08, s1: 0 }); } break;
      case 'spot': {
        if (!L.sights) break;
        const i = m.got % SIGHTS.length, q = L.sights[i], [ex, ey, ez] = m.cam[0], D = Math.hypot(q.x - ex, q.y - ey, q.z - ez);
        const a = this.obj('s1', () => this.own(things.sight(col))), b = this.obj('s2', () => this.own(things.sight(0xffffff)));
        a.position.set(q.x, q.y, q.z); a.scale.setScalar(D * 0.07); a.material.uniforms.uK.value = m.inside ? 2 : 0.8;
        // the gaze keeps the same offsets from the target that it has on the pad
        const d0 = sightDir(m.cam[0], m.cam[1], ...SIGHTS[i]), d = sightDir(m.cam[0], m.cam[1], m.cx - m.tx + SIGHTS[i][0], m.cy - m.ty + SIGHTS[i][1]);
        b.position.set(ex + (q.x - ex) * 0.9 + (d[0] - d0[0]) * D * 0.9, ey + (q.y - ey) * 0.9 + (d[1] - d0[1]) * D * 0.9, ez + (q.z - ez) * 0.9 + (d[2] - d0[2]) * D * 0.9); b.scale.setScalar(D * 0.045);
        for (const o of [a, b]) { o.quaternion.copy(this.R.cam.quaternion); o.material.depthTest = false; o.renderOrder = 20; }
        break;
      }
      case 'limbo': {
        const [a, b] = m.holders || []; if (!b) break;
        const o = this.obj('cable', () => things.cable()), h = 1.12 - Math.min(3, m.got) * 0.06;
        o.position.set((a.x + b.x) / 2, h, a.z); o.scale.set(Math.abs(b.x - a.x) - 0.7, 1.6, 2.2);
        break;
      }
      case 'volley': {
        const o = this.obj('ball', () => { const q = instance(this.K.ball); q.scale.setScalar(0.8); return q; }), b = m.mate || { x: 3, z: p.z };
        const A = at(p, 1.25).add(V3(0.45, 0, 0)), B = V3(b.x - 0.45, 1.25, b.z);
        // out to Link, back again, then hovering over Titus's hands
        const u = m.since / 0.9;
        if (u < 2) { const k = u < 1 ? u : 2 - u; o.position.lerpVectors(A, B, k); o.position.y += Math.sin((u % 1) * Math.PI) * 2.2; }
        else { o.position.copy(A); o.position.y += Math.abs(Math.sin(t * 3)) * 0.5; }
        o.rotation.z = t * 4;
        break;
      }
      case 'hoops': {
        const o = this.obj('ball', () => { const q = things.basketball(); q.scale.setScalar(0.13); return q; });
        const A = V3(p.x + Math.sin(p.yaw) * 0.4, p.y + 1.2, p.z + Math.cos(p.yaw) * 0.4), u = m.since;
        if (u < 1) { o.position.lerpVectors(A.clone().setY(p.y + 2), at(c, 0.1), u); o.position.y += Math.sin(u * Math.PI) * 1.8; }
        else if (u < 1.45) { const k = (u - 1) / 0.45; o.position.set(c.x, lerp(c.y, 0.13, k * k), c.z); }
        else { o.position.copy(A); o.position.y = lerp(0.13, A.y, Math.abs(Math.sin(t * 4))); }
        o.rotation.x = t * 6;
        break;
      }
      case 'row': if (m.inside && Math.random() < dt * 8) fx.puff(V3(rnd(1) > 0 ? 3.5 : -3.5, -0.2, 1), { n: 1, color: 0xa0b0c8, size: 0.5, up: 1.5 }); break;
    }
  }
  dartSpot(i) { return [[-0.25, 0.3], [0.2, -0.1], [-0.1, -0.4], [0.25, 0.4]][i % 4]; }

  // ---------------------------------------------------------------- the sky lane
  car(name, glowCol) {
    const g = new THREE.Group(), md = this.K[name]; g.rotation.order = 'YXZ';
    if (md) {
      g.add(instance(md));
      const b = md.box, w = Math.min(0.8, b.max.x * 0.55);
      g.userData.jets = [-1, 1].map(s => { const j = things.thrust(glowCol || ENGINE[name] || 0x60c0ff); j.position.set(s * w, 0, b.min.z + 0.2); g.add(j); return j; });
      g.userData.mats = g.userData.jets.map(j => j.material);
    }
    this.root.add(g); return g;
  }
  buildSky(m) {
    const sky = this.sky = { m, car: this.car(m.car), kind: m.car, gates: [], ads: [], fleets: [], rivals: [] };
    for (const q of m.gates) { const o = things.gate(m.style === 'precise' ? 0xffc060 : 0x40d0ff); o.position.set(q.x, q.y, q.z); o.rotation.y = -Math.atan2(m.K.cx(q.d + 10) - m.K.cx(q.d), 10); o.scale.setScalar(m.radius); this.root.add(o); sky.gates.push(o); }
    for (const q of m.ads) {
      const o = new THREE.Group(), c = card(q.kind * 2 + q.i % 2); c.scale.setScalar(T.adM * 1.8); o.add(c);
      const ring = things.gate(0xff40c0); ring.scale.setScalar(T.adM * 1.05); o.add(ring);
      o.position.set(q.x, q.y, q.z); this.root.add(o); sky.ads.push(o);
    }
    for (const name of ['trafficCar', 'drone']) {
      const list = m.obs.filter(o => o.m === name), md = this.K[name]; if (!list.length || !md) continue;
      const meshes = md.parts.map(pt => { const im = new THREE.InstancedMesh(pt.geo, pt.mat, list.length); im.frustumCulled = false; this.root.add(im); return im; });
      list.forEach((o, i) => meshes.forEach((im, k) => im.setColorAt(i, new THREE.Color(md.parts[k].name === 'paint' ? o.tint : 0xffffff))));
      sky.fleets.push({ list, meshes, s: name === 'drone' ? 1.6 : 1.15 });
    }
    for (const r of m.rivals || []) sky.rivals.push(this.car('swarp', r.tint));
  }
  placeSky(dt) {
    const S = this.sky, g = this.g, m = S.m, p = g.p, t = this.time, on = g.live === m;
    if (S.kind !== m.car) { S.car.removeFromParent(); S.car = this.car(m.car); S.kind = m.car; }
    const c = S.car, K = m.K, slope = Math.atan2(K.cy(m.d + 20) - K.cy(m.d), 20);
    c.position.set(p.x, p.y + Math.sin(t * 2) * 0.08, p.z);
    c.rotation.set(-slope - m.pitch * 0.25, p.yaw + m.bank * 0.15, -m.bank * 0.6, 'YXZ');
    c.visible = !(m.inv > 0 && on && Math.floor(t * 12) % 2 && m.hp < 100 && this.hurtV > 0.1);
    const push = on ? (m.boosting ? 5 : 1.6 + m.kick * 0.4) : 0.8;
    for (const j of c.userData.jets || []) { j.scale.set(0.22, 0.22, damp(j.scale.z, push, 10, dt)); }
    if (on && m.boosting && Math.random() < dt * 50) this.fx.emit(p.x + rnd(0.8), p.y, p.z + 2.5, { color: ENGINE[m.car], i: 3, vz: -m.v * 0.7, life: 0.25, s0: 0.3, s1: 0 });
    if (on && !this.noStreaks) for (let i = 0; i < (m.boosting ? 3 : 1); i++) if (Math.random() < dt * 60 * this.fx.k) {
      const a = Math.random() * 6.28, r = 8 + Math.random() * 14;
      this.fx.emit(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, p.z - 50, { color: 0xc0d8ff, i: 0.8, a: 0.5, life: 1.1, s0: 0.08, s1: 0.08 });
    }
    if (on && m.gust.st === 'blow') for (let i = 0; i < 2 * this.fx.k; i++) this.fx.emit(p.x - m.gust.dir * 20, p.y + rnd(8), p.z - 10 - Math.random() * 30, { soft: true, k: 1, color: 0x9098a8, a: 0.25, vx: m.gust.dir * 30, vz: -m.v * 0.6, life: 1, s0: 2, s1: 5 });
    const next = m.nextGate;
    m.gates.forEach((q, i) => {
      const o = S.gates[i], d = q.d - m.d; o.visible = on && d > -5 && d < 700;
      if (!o.visible) return;
      const k = q === next ? 1.6 + Math.sin(t * 8) * 0.3 : 0.6 * clamp(1 - d / 700, 0.2, 1);
      for (const mt of o.userData.mats) mt.uniforms.uK.value = k;
      o.children[1].rotation.z = t * 0.4;
    });
    if (!m.gates.length) for (const o of S.gates) o.visible = false;
    m.ads.forEach((q, i) => { const o = S.ads[i], d = q.d - m.d; o.visible = on && !q.done && d < 600; if (o.visible) { o.children[0].rotation.y = Math.sin(t * 1.5 + i) * 0.3; o.position.y = q.y + Math.sin(t * 2 + i) * 0.4; } });
    if (!m.ads.length) for (const o of S.ads) o.visible = false;
    for (const fl of S.fleets) {
      fl.list.forEach((o, i) => {
        const d = o.d - m.d, vis = on && d > -30 && d < 600 && !(o.hit && d > 5);
        Q4.setFromEuler(E4.set(0, Math.PI, Math.sin(t + i) * 0.05));
        M4.compose(tmp.set(o.x, o.y + Math.sin(t * 1.5 + i) * 0.2, o.z), Q4, S4.setScalar(vis ? fl.s : 0));
        for (const im of fl.meshes) im.setMatrixAt(i, M4);
      });
      for (const im of fl.meshes) im.instanceMatrix.needsUpdate = true;
    }
    S.rivals.forEach((o, i) => {
      const r = m.rivals?.[i]; o.visible = !!r && on && (g.humans || 0) < 1 + i; if (!o.visible) return;
      o.position.set(r.x, r.y, r.z); o.rotation.set(-slope, p.yaw, -Math.cos(r.d * 0.01 + r.i * 2) * 0.3, 'YXZ');
      for (const j of o.userData.jets || []) j.scale.set(0.2, 0.2, 2);
    });
  }

  // ---------------------------------------------------------------- other players
  dropPeer(f) { if (f.isCar) { f.removeFromParent(); for (const m of f.userData.mats || []) m.dispose(); } else f.dispose(); }
  placePeers(dt) {
    const seen = new Set(), g = this.g;
    for (const pr of this.peers) {
      seen.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (this.L.course) {
        if (!f) { f = this.car(this.K.swarp ? 'swarp' : 'trafficCar', new THREE.Color(peerLook(pr.id).sign).getHex()); f.isCar = true; this.peerFigs.set(pr.id, f); }
        f.position.set(pr.x, pr.y, pr.z); f.rotation.set(0, pr.yaw, 0); pr.rx = pr.x; pr.ry = pr.y; pr.rz = pr.z;
        for (const j of f.userData.jets || []) j.scale.set(0.2, 0.2, 2.5);
        continue;
      }
      if (!f) {
        const l = peerLook(pr.id), def = this.bodyDef(l.body); if (!def) continue;
        f = new Figure(def, { dye: l.dye, glow: 0.12 }); this.root.add(f.root); this.peerFigs.set(pr.id, f);
      }
      // keep a stranger out of the player's own body and off the lens
      let x = pr.x, z = pr.z;
      const p = g.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < 1.1) { const a = d > 0.05 ? Math.atan2(dx, dz) : p.yaw + 1.6; x = p.x + Math.sin(a) * 1.1; z = p.z + Math.cos(a) * 1.1; }
      f.root.visible = Math.hypot(x - this.camPos.x, z - this.camPos.z) > 1.5;
      const air = pr.a === 3, y = air ? pr.y : this.L.floorAt(x, z);
      f.root.position.set(x, y, z); f.root.rotation.y = pr.yaw; pr.ry = y; pr.rx = x; pr.rz = z;
      f.update(dt, { speed: pr.speed, pose: air ? 'drift' : null, clip: pr.a === 4 ? fem(f, 'dance') : pr.wave > 0 ? fem(f, 'cheer') : null, far: true });
      if (pr.wave > 0) pr.wave -= dt;
    }
    for (const [id, f] of this.peerFigs) if (!seen.has(id)) { this.dropPeer(f); this.peerFigs.delete(id); }
  }

  // ---------------------------------------------------------------- events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = 0xffffff) { this.flashV = Math.max(this.flashV, k); this.R.post.grade.uFlashCol.value.set(c); }
  glitch(k) { this.glitchV = Math.max(this.glitchV, k); }
  setLook(m) { this.st.setLook(m).catch(() => {}); }
  // A point in view where the feed celebrates.
  spark(g) { if (!g.p.hidden) return at(g.p, this.L.course ? 0.5 : 1.3); const c = this.R.cam; return c.getWorldDirection(V3()).multiplyScalar(4).add(c.position); }
  handle(g, e) {
    if (this.g !== g) return;
    const p = g.p, fx = this.fx, m = g.mode, sky = !!this.L.course;
    switch (e.type) {
      case 'mood': this.setLook(e.m); break;
      case 'line': this.n++; if (e.l.e === 'doom' || e.l.e === 'daze') this.glitch(e.l.e === 'doom' ? 0.5 : 0.2); break;
      case 'cut': this.snap = true; this.shot = null; break;
      case 'cam': this.shot = null; break;
      case 'show': this.shot = null; break;
      case 'sfx':
        switch (e.n) {
          case 'thud': this.shake(0.5); if (this.L.id === 'club') { this.snap = true; this.shot = null; } break;
          case 'drop': this.shake(0.4); this.kick = 1; break;
          case 'zap': this.flash(0.7, 0x80c0ff); this.glitch(1); this.staticV = 0.6; this.shake(0.5); fx.burst(at(p, 1.6), { n: 40, color: 0x80c0ff, speed: 5, life: 0.8 }); break;
          case 'off': this.staticV = 1; this.glitch(1); this.flash(0.5, 0xffffff); break;
          case 'on': this.flash(0.5, 0xff80e0); fx.confetti(at(p, 1.8), { n: 80, speed: 6, life: 1.8 }); break;
          case 'glitch': this.glitch(1); this.staticV = 0.4; this.shake(0.3); break;
          case 'erase': this.glitch(0.8); this.staticV = 0.5; this.flash(0.3, 0xff6060); break;
          case 'spin': this.spinV = 14; break;
          case 'send': fx.burst(at(p, 1.6), { n: 20, color: 0x80c0ff, speed: 1.5, grav: -3, life: 1.2 }); break;
          case 'knock': this.shake(0.1); break;
        }
        break;
      case 'play': case 'explore': case 'retry':
        this.snap = true; this.shot = null; this.rshot = null; if (!sky) this.yaw = p.yaw; if (e.type === 'retry') this.fade = 0.8;
        if (e.m?.k === 'dance' && e.m.skin === 'rain') fx.setWeather('data', { box: 16, k: 0.5 });
        if (e.m?.k === 'bounce') this.pitch = 0.25;
        break;
      case 'cleared':
        this.shot = null; this.clearRain(); for (const a of g.actors) a.glow = 0;
        if (e.k === 'dance') fx.setWeather(this.st.look.weather, { box: 16, k: 0.4 });
        if (e.k !== 'rite' && e.k !== 'sift' && !p.hidden && !['sad', 'dread', 'cold', 'none', 'tender', 'quiet', 'end'].includes(g.scene.music)) fx.confetti(at(p, 1.8), { n: 40, speed: 4, life: 1.4 });
        break;
      case 'hurt':
        this.hurtV = Math.min(1, 0.4 + e.n / 25); this.shake(0.5); this.figs.get(p.id)?.hit(0.6);
        if (sky) { fx.burst(V3(p.x, p.y, p.z - 3), { n: 30, color: 0xffa040, speed: 10, size: 0.25, life: 0.6 }); this.glitch(0.4); }
        else this.glitch(0.5);
        break;
      // the feed
      case 'buy': fx.confetti(this.spark(g), { n: 30, speed: sky ? 8 : 3.5, size: sky ? 0.2 : 0.05, colors: [CAT_COL[e.cat] || 0xff40a0, 0xffffff, 0xffd030] }); this.kick = Math.max(this.kick, 0.5); break;
      case 'news': fx.wave(this.spark(g), 0xc0e0ff, sky ? 8 : 2.5, 0.8, 1.5); break;
      case 'reply': fx.burst(this.spark(g), { n: 12, color: 0x80ffc0, speed: 2, grav: -1, life: 0.8, size: sky ? 0.2 : 0.05 }); break;
      case 'aid': fx.wave(this.spark(g), 0x80ffc0, sky ? 10 : 4, 0.8); fx.burst(this.spark(g), { n: 20, color: 0x80ffc0, speed: 3, grav: -1, life: 1, size: sky ? 0.2 : 0.06 }); break;
      case 'feedState': if (e.s === 'on') this.flash(0.3, 0xff80e0); break;
      // on foot
      case 'task': {
        const q = V3(e.x, e.y + 1.2, e.z), col = m?.def?.color || 0xffd060;
        if (e.skin === 'banners') { fx.confetti(q, { n: 50, speed: 6, size: 0.08 }); this.shake(0.2); }
        else fx.burst(q, { n: 20, color: e.skin === 'resist' ? 0x60ff90 : col, speed: 3, grav: 1, life: 0.8 });
        fx.wave(q, col, 2.5, 0.5, 2); break;
      }
      case 'caved': fx.confetti(V3(e.s.kx, 2.5, e.s.kz), { n: 40, speed: 5 }); this.hurtV = 0.3; break;
      case 'dash': this.kick = 0.6; fx.puff(at(p, 0.2), { n: 4, color: 0x9090a0, size: 0.5 }); break;
      case 'caught': this.snap = true; this.glitch(0.8); this.shake(0.4); break;
      case 'near': this.kick = Math.max(this.kick, 0.4); if (!sky) { this.hurtV = 0.4; this.glitch(0.5); } break;
      case 'blast': { const q = V3(e.x, e.y + 0.2, e.z); fx.beam(at(e.from, 1.0), q, 0x60ff60, 0.08, 0.25); fx.confetti(q, { n: 24, speed: 5, colors: [0x60ff60, 0xffe040, 0xff60c0] }); fx.wave(q, 0x60ff60, 3, 0.4); break; }
      // low gravity
      case 'launch': this.kick = 0.5; fx.wave(at(p, 0.5), 0x60c0ff, 2, 0.4); break;
      case 'boing': fx.wave(V3(e.x, e.y, e.z), 0xff60c0, 2.5, 0.4, 2); break;
      case 'land': fx.puff(V3(e.x, 0.1, e.z), { n: 4, color: 0x8070a0, size: 0.6 }); break;
      case 'slam': { const q = V3(e.x, e.y, e.z); this.figs.get(e.a.id)?.hit(); fx.wave(q, 0xffd040, 4, 0.5); fx.confetti(q, { n: 30, speed: 6, grav: 1, size: 0.08 }); this.shake(0.4); this.R.flashLight(q, 0xffc060, 20, 12, 0.3); break; }
      // swarm
      case 'grab': {
        const it = e.it; if (it.wx === undefined) break;
        const q = V3(it.wx, it.wy, it.wz), col = m?.def?.color || 0xffffff, k = (this.swarmDepth || 4) / 4;
        if (e.skin === 'mutant') { const from = this.unproject(this.w * 0.7, this.h, 1, V3()); fx.beam(from, q, 0x80ff40, 0.02 * k, 0.12); }
        if (e.push) { fx.burst(q, { n: 24, color: col, speed: 3 * k, size: 0.06 * k, grav: 2, life: 0.5 }); this.shake(0.15); }
        else if (m?.def?.calm) { fx.burst(q, { n: 16, color: col, speed: 1 * k, size: 0.05 * k, grav: -0.5, life: 1.2 }); if (e.skin === 'mal') this.scrambleV = 1.2; }
        else fx.confetti(q, { n: 18, speed: 2.5 * k, size: 0.035 * k, life: 0.8, grav: 2 });
        fx.wave(q, col, 1.2 * k, 0.4, 2); break;
      }
      case 'decoy': this.hurtV = 0.4; this.glitch(0.4); break;
      case 'escaped': if (e.push) { this.hurtV = 0.35; this.glitch(0.4); this.shake(0.2); } break;
      // sift and dance
      case 'sifted': if (e.ok && !e.free) fx.burst(this.spark(g), { n: 10, color: 0x80ffc0, speed: 2, grav: 0, life: 0.5 }); else if (!e.ok && !e.free) this.glitch(0.25); break;
      case 'step': fx.burst(at(p, 0.2), { n: e.perfect ? 10 : 5, color: LANE_COL[e.lane], speed: 3, up: 1, grav: 4, life: 0.6 }); if (e.perfect && e.chain % 8 === 0) fx.confetti(at(p, 2.2), { n: 30, speed: 4 }); break;
      // rites
      case 'rite': {
        const c = this.L.marks.focus;
        if (e.skin === 'kick' && c) { this.shake(0.4); fx.burst(at(c), { n: 16, color: 0xffc080, speed: 3 }); this.gesture(g.who('link'), 'bash', 0.7); }
        else if (e.skin === 'dart' && c) {
          const [x, y] = this.dartSpot(e.n - 1), n = Math.atan2(-c.x, -c.z), to = V3(c.x + Math.cos(n) * x + Math.sin(n) * 0.14, c.y + y, c.z - Math.sin(n) * x + Math.cos(n) * 0.14);
          const o = new THREE.Mesh(this.wad ||= new THREE.SphereGeometry(0.025, 8, 6), this.wadM ||= new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: 1 }));
          this.root.add(o); this.shots.push({ o, a: this.camPos.clone().add(V3(0, -0.2, 0)), b: to, t: 0, dur: 0.35, arc: 0.25, end: () => { this.root.add(o); fx.puff(to, { n: 3, color: 0xffffff, size: 0.08 }); } });
        }
        else if (e.skin === 'spin') this.spinV = 16;
        else if (e.skin === 'sign' && c) fx.confetti(at(c, 1), { n: 60, speed: 6, size: 0.1, life: 1.6 });
        else if (e.skin === 'spot' && this.L.sights) { const q = this.L.sights[(e.n - 1) % SIGHTS.length]; fx.wave(at(q), 0xffe0a0, 10, 0.7, 2); }
        else if (e.skin === 'fidget') { fx.wave(at(p, 0.15), 0xa0c8d8, 1.2, 0.35, 1.5); this.figs.get(p.id)?.hit(0); }
        else if (e.skin === 'limbo') { fx.confetti(V3(p.x, 1.8, -3), { n: 16, speed: 3 }); }
        else if (e.skin === 'volley') fx.burst(at(p, 1.6), { n: 10, color: 0xffd040, speed: 2 });
        else if (e.skin === 'hoops' && c) { this.shots.push({ o: new THREE.Object3D(), a: V3(), b: V3(), t: 0, dur: 1, end: () => { fx.wave(at(c), 0xff9040, 1.6, 0.5, 2); fx.burst(at(c), { n: 14, color: 0xffc080, speed: 2.5 }); this.gesture(g.who('link'), 'clap', 1); } }); }
        else if (e.skin === 'spork') fx.wave(at(p, 1.2), 0xa0e0ff, 1.5, 0.4, 1.5);
        else if (e.skin === 'row') for (const s of [-1, 1]) fx.puff(V3(s * 3.5, -0.2, 1), { n: 4, color: 0xa0b0c8, size: 0.6, up: 2 });
        else if (e.skin === 'drop') { this.shake(0.6); this.kick = 1; }
        else fx.burst(c && (e.skin === 'bird' || e.skin === 'juice' || e.skin === 'wait') ? at(c) : this.spark(g), { n: 14, color: 0xffe0b0, speed: 1.5, grav: -0.5, life: 1, i: 2 });
        break;
      }
      case 'collapse': this.glitch(0.8); this.staticV = 0.5; break;
      // flying
      case 'gate': fx.burst(V3(e.x, e.y, e.z - 8), { n: e.perfect ? 40 : 22, color: e.perfect ? 0xffe080 : 0x40d0ff, speed: 14, size: 0.3, grav: 0, life: 0.6 }); this.kick = 1; break;
      case 'sponsor': fx.confetti(V3(e.x, e.y, e.z - 6), { n: 50, speed: 14, size: 0.3, grav: 0 }); this.kick = 0.8; break;
      case 'boost': case 'hypeBoost': this.kick = 1; this.shake(0.15); break;
      case 'swap': this.flash(0.6, 0xff80e0); fx.confetti(V3(p.x, p.y, p.z - 8), { n: 60, speed: 16, size: 0.35, grav: 0 }); break;
      case 'clearing': this.fade = 0.6; this.flash(0.4, 0xfff0d0); this.setLook('day'); break;
      case 'gust': this.shake(0.25); break;
      case 'insight': this.shiftV = 0.5; break;
    }
  }

  // ---------------------------------------------------------------- camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 1.1); this.lookT = 0; this.orbit = clamp(this.orbit - dx, -2.5, 2.5); }
  eye(a) { const f = this.figs.get(a.id); return (f?.height || 1.7) * (LOW[a.pose] || 0.92); }
  inside(q) {
    const L = this.L;
    if (L.id === 'tower') return Math.abs(q.x) < 3.8 && Math.abs(q.z) < 3.8 && q.y < 17.5;
    if (L.id === 'porch') return Math.abs(q.x) < 6 && q.z < 1.2 && q.y < 3;
    if (!L.indoor) return true;
    const [hw, hd, h] = L.room.room;
    if (L.walls && !L.walls(q)) return false;
    if (L.round) return Math.hypot(q.x, q.z) < L.round - 0.4 && q.y < h - 0.4;
    return Math.abs(q.x) < hw - 0.35 && Math.abs(q.z) < hd - 0.35 && q.y < h - 0.4;
  }
  clampCam(from, to) {
    const L = this.L, d = from.distanceTo(to), n = Math.ceil(d / 0.25), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !this.inside(q);
      if (!hit && !L.indoor && !L.course && !L.void && q.y - from.y < 4) for (const s of L.solids) {
        if (!L.maze && (s.r !== undefined ? s.r < 1.2 : Math.max(s.hw, s.hd) < 2.5)) continue;
        if (L.maze && q.y > 3) continue;
        if (s.r !== undefined && s.r < 2.5 && (q.y - L.height(q.x, q.z) > s.r * 1.3 || Math.hypot(from.x - s.x, from.z - s.z) < s.r)) continue;
        const dx = q.x - s.x, dz = q.z - s.z;
        if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.3) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw + 0.2 && Math.abs(dx * s.s + dz * s.c) < s.hd + 0.2) { hit = true; break; }
      }
      if (hit) { to.lerpVectors(from, to, Math.max(0.15, (i - 1) / n)); break; }
    }
    if (!L.indoor && !L.void) { const gy = L.floorAt(to.x, to.z) + 0.4; if (to.y < gy) to.y = gy; }
    return to;
  }
  frame(subj, face, dist, h, side, cast, offs = [0.45, 0.7, 0.25, -0.45, -0.7, 1.0]) {
    const eye = at(subj, this.eye(subj)); let best = -1e9, pos;
    for (const off of offs) for (const k of [1, 0.7]) {
      const a = face + off * side, want = V3(subj.x + Math.sin(a) * dist * k, subj.y + h, subj.z + Math.cos(a) * dist * k), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(off) * 1.5 - (off < 0 ? 0.8 : 0) - (k < 1 ? 0.7 : 0) - want.distanceTo(q) * 4;
      const vx = q.x - subj.x, vz = q.z - subj.z, l2 = vx * vx + vz * vz || 1;
      for (const o of cast) {
        if (o === subj) continue;
        const u = ((o.x - subj.x) * vx + (o.z - subj.z) * vz) / l2; if (u < 0.05 || u > 1.3) continue;
        const gap = Math.hypot(subj.x + vx * u - o.x, subj.z + vz * u - o.z); if (gap < 0.75) sc -= (0.75 - gap) * 8;
      }
      // nor furniture between lens and face, nor a lamp glaring behind the head
      if (this.L.indoor) for (const s of this.L.solids) {
        const u = ((s.x - subj.x) * vx + (s.z - subj.z) * vz) / l2; if (u < 0.1 || u > 1.1) continue;
        const dx = subj.x + vx * u - s.x, dz = subj.z + vz * u - s.z;
        if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd && Math.hypot(subj.x - s.x, subj.z - s.z) > 0.5) sc -= subj.pose === 'table' ? 0.3 : 1.2;
      }
      if (this.L.indoor) for (const l of this.L.lights) {
        const lx = l.x - subj.x, lz = l.z - subj.z, ll = Math.hypot(lx, lz); if (ll < 0.5 || l.y - subj.y > 3 || l.flicker) continue;
        const c = -(lx * vx + lz * vz) / (ll * Math.sqrt(l2)); if (c > 0.93) sc -= (c - 0.93) * 25;
      }
      if (sc > best) { best = sc; pos = q; }
    }
    return pos;
  }

  talkShot(g) {
    const L = this.L, p = g.p, key = g.cam ? 'cam' + g.cam.k : g.choice ? 'c' + g.chat?.i : g.talk ? g.talk.l.id + this.n : this.shot?.key || 'idle';
    if (this.shot?.key === key) return this.shot;
    const portrait = this.w < this.h, cast = g.actors.filter(a => !a.hidden);
    let pos, look, fov = 40, subj = null, other = null, anchor = at(p, 1.4), drift = 0;
    const fixed = g.cam && L.cams?.[g.cam.k];
    const near = cast.filter(a => a !== p && dist2(a, p) < 9 && Math.abs(a.y - p.y) < 2).sort((a, b) => dist2(a, p) - dist2(b, p));
    const pickSubj = () => {
      let s = g.choice ? g.speakerOf(g.choice.q) || g.who(g.chat?.s.with) : g.speaker;
      if (s?.hidden) s = null;
      if (s) {
        other = s === p ? (g.chat && g.who(g.chat.s.with)) || g.focus?.npc || (this.lastSpk && this.lastSpk !== s && !this.lastSpk.hidden && near.includes(this.lastSpk) && this.lastSpk) || near[0] : p;
        if (other && (dist2(other, s) > 12 || other.hidden)) other = null;
        if (s !== p) this.lastSpk = s;
      }
      return s;
    };
    const use = (c, f = 55) => { pos = V3(...c[0]); look = V3(...c[1]); fov = f; };
    if (fixed) use(fixed);
    else if (L.course) {
      const k = this.n % 3, a = [0.7, -2.4, 2.2][k];
      pos = V3(p.x + Math.sin(a) * 9, p.y + 1.5 + k, p.z + Math.cos(a) * 9); look = at(p, 0.3); fov = 48;
      if (k === 0) { pos = V3(p.x + 3, p.y + 3, p.z + 11); look = V3(p.x, p.y + 1, p.z - 30); fov = 55; }
    } else if (p.hidden && !cast.length) {
      // nobody on stage: drift through the place itself
      const prev = this.shot;
      if (prev && prev.group && this.n % 3 !== 1) return Object.assign(prev, { key });
      const list = L.cams.talk || [L.cams.wide, L.cams.rite].filter(Boolean);
      if (L.void || !list.length) {
        const a = (this.n * 1.3) % 6.28, c = L.cams.wide ? V3(...L.cams.wide[0]) : V3(0, 1.6, 6);
        if (L.ground) { use(L.cams.wide, 55); if ((this.n >> 1) % 2) pos.x = -pos.x; }
        else { pos = V3(c.x + Math.sin(a) * 4, c.y + 1, c.z); look = V3(pos.x + Math.sin(a * 0.3 - 0.9) * 20, c.y + 2, pos.z - 20); fov = 60; }
        drift = 1;
      } else use(list[Math.floor(this.n / 3) % list.length], 58);
      anchor = look.clone();
      this.shot = { key, pos, look, fov, subj, other, t: 0, group: true, anchor, drift }; this.snap = true; return this.shot;
    } else if (L.fixed) {
      subj = pickSubj();
      const list = L.cams.talk;
      if (L.id === 'car') {
        let c = !subj || this.n % 5 === 4 && !g.choice ? list[cast.length > 1 ? (this.n >> 1) % 2 : 1] : subj.z > 0.5 ? L.cams.back : subj.x < 0 ? L.cams.left : L.cams.right;
        // with the answers beside the picture, keep the other seat out of the foreground
        if (g.choice && subj && subj.z <= 0.5 && !portrait) c = [[subj.x * 0.2, 1.28, -1.45], [subj.x, 1.1, -0.25]];
        use(c, list.includes(c) ? 58 : 46);
        if (list.includes(c)) subj = null;
      } else if (subj && (this.n % 5 !== 4 || g.choice)) {
        // in the aisle ahead of whoever is speaking
        const sx = Math.sign(subj.x) || 1;
        pos = V3(-sx * 0.25, 1.4, subj.z - 1.35); look = at(subj, 1.08); fov = 44;
      } else { subj = null; const c = list[(this.n >> 1) % list.length]; use(portrait && c === list[0] && L.cams.upright || c, 58); }
      if (subj) anchor = at(subj, 1.1);
    } else {
      subj = pickSubj();
      if (subj && (this.n % 5 !== 4 || g.choice)) {
        const e = this.eye(subj);
        let face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
        if (LOW[subj.pose]) face = subj.yaw + clamp(wrap(face - subj.yaw), -1, 1);
        // keep to one side of the line between two speakers
        const side = L.backdrop ? (Math.sin(face) * L.backdrop > 0 ? 1 : -1) : subj === p ? 1 : -1;
        const dist = (portrait ? 2.9 : 2.1) + (this.n % 3) * 0.35 + (g.choice ? 0.4 : 0);
        const lie = subj.pose === 'lie' || subj.pose === 'down';
        if (lie) {
          const head = { x: subj.x - Math.sin(subj.yaw) * 0.55, y: subj.y, z: subj.z - Math.cos(subj.yaw) * 0.55, pose: 'lie', id: subj.id };
          const toward = other ? Math.atan2(other.x - head.x, other.z - head.z) : Math.atan2(-subj.x, -subj.z);
          const sd = wrap(toward - subj.yaw) < 0 ? -1 : 1;
          pos = this.frame(head, subj.yaw + sd * 0.9, 1.9, 1.1, 1, cast.filter(a => a !== subj), [0, 0.4, -0.4, 0.8, -0.8, 1.3]);
          look = at(head, 0.15); look.x += Math.sin(subj.yaw) * 0.2; look.z += Math.cos(subj.yaw) * 0.2;
        } else {
          const table = subj.pose === 'table', lift = g.float > 0.3 ? 1 : 0;
          pos = this.frame(subj, face, dist, e + (table ? 0.2 : 0.05) + lift, side, cast);
          look = at(subj, e + lift - (portrait ? 0.45 : g.choice ? 0.4 : 0.22));
          if (g.choice && this.w / this.h >= 1.2) look.y += 0.25;
        }
        fov = 38; anchor = at(subj, e);
      } else {
        subj = null;
        const group = [p, ...near.filter((a, i) => i < 2 || dist2(a, p) < 4).slice(0, 5)], c = V3();
        for (const a of group) c.add(at(a)); c.multiplyScalar(1 / group.length);
        const r = Math.max(1.2, ...group.map(a => Math.hypot(a.x - c.x, a.z - c.z)));
        const e = this.eye(p), dist = r * 1.6 + (L.indoor ? 2.6 : 4) * (portrait ? 1.4 : 1);
        const prev = this.shot;
        if (prev && !prev.subj && prev.group && this.n % 2 === 0 && !g.cam) return Object.assign(prev, { key });
        const ledge = L.id === 'porch' || L.id === 'tower' || L.id === 'whaler';
        if (ledge && L.cams.wide && (this.n >> 1) % 2 === 0) use(L.cams.wide);
        else if (L.indoor && L.cams.wide && this.n <= 1 && !g.played) use(L.cams.wide);
        else if (!L.indoor && !ledge && this.n % 3 === 1 && !g.focus) {
          // establish the place
          if (L.cams.wide && this.n <= 1) use(L.cams.wide);
          else {
            const f = at(L.focus), dir = f.clone().sub(c).setY(0); if (dir.length() < 1) dir.set(0, 0, -1); dir.normalize();
            pos = c.clone().addScaledVector(dir, -6).add(V3(dir.z * 2, 2.3, -dir.x * 2)); look = c.clone().addScaledVector(dir, 25); look.y = lerp(c.y + 2, f.y, clamp(25 / Math.max(25, dist2(c, f)), 0.1, 0.6)) + 1;
            this.clampCam(c.clone().setY(c.y + 1.6), pos);
          }
        } else if (L.bedCams && group.some(a => a.pose === 'lie')) use(L.bedCams[(this.n >> 1) % L.bedCams.length]);
        else {
          const base = group.length > 1 ? Math.atan2(group[1].x - p.x, group[1].z - p.z) + Math.PI / 2 : p.yaw + 0.6;
          const a0 = L.indoor ? (Math.abs(wrap(base - Math.atan2(-c.x, -c.z))) < Math.PI / 2 || Math.hypot(c.x, c.z) < 2 ? base : base + Math.PI) : base;
          const ctr = { x: c.x, y: c.y, z: c.z, pose: p.pose, id: p.id };
          pos = this.frame(ctr, a0 + ((this.n >> 1) % 2 ? 0.5 : -0.3), dist, e + (L.indoor ? 0.4 : 0.6), 1, cast.filter(a => !group.includes(a)), [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1]);
          look = c.clone(); look.y += e * 0.75;
        }
        fov = 48; anchor = c.clone().setY(c.y + e);
        this.shot = { key, pos, look, fov, subj, other, t: 0, group: true, anchor }; this.snap = true; return this.shot;
      }
    }
    this.shot = { key, pos, look, fov, subj, other, t: 0, anchor }; this.snap = true;
    return this.shot;
  }

  // A held view for games played from one spot.
  stageShot(g, m) {
    if (this.rshot?.m === m) return this.rshot;
    const L = this.L, p = g.p, wide = this.w < this.h ? 1.3 : 1;
    let pos, look, fov = 50;
    const others = g.actors.filter(a => a !== p && !a.hidden);
    if (m.cam) {
      pos = V3(...m.cam[0]); look = V3(...m.cam[1]); fov = m.k === 'rite' ? 50 : 60; if (m.k === 'swarm') this.hideFor = m;
      // upright screens step back to keep a spread-out group in view
      if (this.w / this.h < 1.2 && (m.staged || m.skin === 'spot')) { if (m.skin === 'spot') fov = 62; else { pos.lerp(look, L.indoor ? -0.15 : -0.5); fov = 64; } }
    }
    else if (m.k === 'swarm' || (m.k === 'sift' && p.hidden)) {
      // through Titus's eyes
      const yaw = p.yaw; pos = at(p, this.eye(p)); look = V3(p.x + Math.sin(yaw) * 5, pos.y - 0.2, p.z + Math.cos(yaw) * 5); fov = 62;
      if (L.indoor && !L.round) { const a = Math.atan2(-p.x, -p.z - 1); look = V3(p.x + Math.sin(a) * 5, pos.y, p.z + Math.cos(a) * 5); }
      this.hideFor = m;
    } else {
      const o = others.find(a => a.pose === 'down') || (m.skin === 'story' && g.who('loga')) || (m.skin === 'grid' && g.who('quendy')) || others.filter(a => dist2(a, p) < 5).sort((a, b) => dist2(a, p) - dist2(b, p))[0];
      const c = o ? { x: (p.x + o.x) / 2, y: p.y, z: (p.z + o.z) / 2, pose: p.pose, id: p.id } : p;
      const face = o ? Math.atan2(o.x - p.x, o.z - p.z) + Math.PI / 2 : p.yaw;
      const e = this.eye(p);
      pos = this.frame(c, face, (L.indoor ? 3.2 : 4.5) * wide, e + 0.3, 1, others.filter(a => a !== o), [0.5, -0.5, 0, 1.2, -1.2, 2, 3.1]);
      look = at(c, e * 0.7);
      if (m.skin === 'grid' && o) { const oe = this.eye(o); pos = this.frame(o, o.yaw, 1.7, oe, 1, others.filter(a => a !== o), [0.15, -0.15, 0.4, -0.4]); look = at(o, oe - 0.12); this.hideFor = m; }
    }
    if (m.k === 'swarm') {
      // keep the swarm in front of the walls
      let d = L.void ? 7 : 6; const dir = look.clone().sub(pos).normalize(), q = V3();
      if (L.indoor) for (let s = 1; s <= 6; s += 0.25) { q.copy(pos).addScaledVector(dir, s); if (!this.inside(q)) { d = Math.max(1.6, s * 0.6); break; } }
      this.swarmDepth = Math.min(d, L.indoor ? 4.5 : 7);
    }
    return (this.rshot = { m, pos, look, fov });
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = this.L, m = g.live;
    const portrait = this.w < this.h, wide = portrait ? 1.3 : 1, mo = this.opts.motion;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = 1000, dof = 0, soft = 0, roll = 0, see = 0;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); if (m?.k === 'swarm') this.swarmDepth = c.depth || 5; }
    else if (m?.k === 'fly') {
      if (this.lookT > 1.5) this.orbit = damp(this.orbit, 0, 2, dt);
      const K = m.K, yaw = Math.PI - Math.atan2(K.cx(m.d + 30) - K.cx(m.d), 30);
      this.ryaw = this.snap || this.ryaw === undefined ? yaw : turn(this.ryaw, yaw, 3, dt);
      // the camera trails the car but stays nearer the middle of the lane
      const tx = K.cx(m.d) + m.ox * 0.88, ty = K.cy(m.d) + m.oy * 0.9;
      if (this.snap || !this.pivot) this.pivot = V3(tx, ty, p.z);
      this.pivot.x = damp(this.pivot.x, tx, 6, dt); this.pivot.y = damp(this.pivot.y, ty, 6, dt); this.pivot.z = p.z;
      const a = this.ryaw + this.orbit, D = T.flyCamM * wide * this.zoom + this.kick * 0.8 * mo, fx = Math.sin(a), fz = Math.cos(a);
      const slope = (K.cy(m.d + 30) - K.cy(m.d)) / 30;
      pos = V3(this.pivot.x - fx * D, this.pivot.y + T.flyCamH * wide + (this.pitch - 0.2) * 4 - slope * D, this.pivot.z - fz * D);
      look = V3(this.pivot.x + fx * 25, this.pivot.y + 0.8 + slope * 25, this.pivot.z + fz * 25);
      this.yaw = this.ryaw;
      fov += T.speedFovDeg * clamp((m.v - m.pace) / (m.pace * 0.4), 0, 1) * mo + 5;
      roll = m.bank * 0.06 * mo;
      this.shot = null;
    } else if (m && (m.k === 'rite' || m.k === 'swarm' || m.k === 'sift')) {
      const s = this.stageShot(g, m); pos = s.pos.clone(); look = s.look.clone();
      if (m.k !== 'rite') { pos.x += Math.sin(this.time * 0.3) * 0.15 * mo; pos.y += Math.sin(this.time * 0.23) * 0.08 * mo; }
      if (m.skin === 'drop') pos.y += rnd(0.01 * m.y) * mo;
      fov = (s.fov + (m.skin === 'drop' ? m.y * 10 * mo : 0)) * (portrait ? 1.25 : 1); k = 3; this.shot = null;
      if (this.hideFor === m) for (const a of g.actors) { const h = this.figs.get(a.id); if (h && (a.me || (m.skin === 'grid' && a.who !== 'quendy' && Math.hypot(a.x - pos.x, a.z - pos.z) < 1.6))) h.root.visible = false; }
      this.focus.copy(look);
      if (m.k !== 'swarm') { soft = 0.3; this.dofAt = Math.max(1, pos.distanceTo(look)); }
    } else if (m?.k === 'dance') {
      if (!this.rshot || this.rshot.m !== m) {
        const base = m.front ?? (L.indoor ? Math.atan2(-p.x, -p.z + 6) : p.yaw);
        const q = this.frame(p, base, (m.skin === 'rain' ? 4.6 : 4.2) * wide, 1.7, 1, g.actors.filter(a => !a.hidden && a !== p), [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1]);
        this.rshot = { m, a: Math.atan2(q.x - p.x, q.z - p.z), d: Math.max(2.5, Math.hypot(q.x - p.x, q.z - p.z)) };
        p.yaw = this.rshot.a;
      }
      const a = this.rshot.a + Math.sin(this.time * 0.25) * 0.5 * mo, d = this.rshot.d;
      pos = this.clampCam(at(p, 1.5), V3(p.x + Math.sin(a) * d, p.y + 1.5 + Math.sin(this.time * 0.2) * 0.3 * mo, p.z + Math.cos(a) * d));
      look = at(p, 1.05); fov = (50 - (1 - m.pulse) ** 3 * 1.5 * mo) * (portrait ? 1.25 : 1); k = 4; this.shot = null; soft = 0.4; this.dofAt = pos.distanceTo(look);
    } else if (!m && (g.talk || g.choice || g.cam || (!g.explore && (this.shot || !g.done)) || L.course || p.hidden) && !(g.explore && !g.talk)) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(s.subj ? 0.1 : s.drift ? 0.2 : 0.06, s.t * 0.01) * mo); look = s.look;
      fov = s.fov * (portrait ? 1.35 : 1);
      if (s.subj) { dof = 0.6; this.dofAt = pos.distanceTo(look); } else { soft = 0.15; this.dofAt = Math.max(4, pos.distanceTo(look)); }
      if (s.anchor) this.focus.copy(s.anchor);
    } else {
      if (this.shot) { this.shot = null; this.snap = true; this.yaw = p.yaw; }
      const air = m?.k === 'bounce';
      if (this.autoYaw != null) this.yaw = turn(this.yaw, this.autoYaw, air ? 2.5 : 4, dt);
      else if (air) { if (this.lookT > 0.6) { const f = m.lunge > 0 ? m.seek : m.target; if (f && dist2(f, p) > 2) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), m.lunge > 0 ? 2.5 : 0.8, dt); } }
      else if (this.lookT > T.camAutoDelayS && p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 1.8) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const big = L.indoor && L.room.room[2] > 6;
      const dist = (air ? 6.5 : m?.k === 'maze' ? 4.2 : big ? 4.6 : L.indoor ? T.camIndoorM : T.camDistM) * wide * this.zoom;
      const h = (this.figs.get(p.id)?.height || 1.7) * 0.9, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.pitch + (m?.k === 'maze' ? 0.75 : m ? 0.12 : 0), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sh = m ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      const r = air ? 8 : 18;
      this.pivot.x = damp(this.pivot.x, tgt.x, r, dt); this.pivot.z = damp(this.pivot.z, tgt.z, r, dt); this.pivot.y = damp(this.pivot.y, tgt.y, air ? 5 : 8, dt);
      pos = V3(this.pivot.x - fx * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist);
      if (m?.k === 'maze') pos.y = Math.max(pos.y, 4.2); else pos = this.clampCam(this.pivot, pos);
      if (air) pos.y = Math.max(pos.y, 0.5);
      look = V3(this.pivot.x + fx * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      fov += this.kick * 5 * mo;
      see = L.indoor ? 0 : 1;
      // in play only the far distance softens
      if (!m || m.k === 'roam') { soft = 0.12; this.dofAt = Math.max(8, dist * 3); }
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.8;
    }
    U.uSee.value.set(p.x, p.y + 1.1, p.z, see);
    if (this.snap) { this.cut = true; this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, q = T.shakeM * s * (L.fixed ? 0.3 : 1); cam.position.x += Math.sin(t * 1.1) * q; cam.position.y += Math.sin(t * 1.3 + 1) * q; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture aside to leave room for a panel
    const panel = m && (m.k === 'rite' || m.panel);
    const ui = this.cine || this.noUi ? 0 : panel ? 1 : g.choice && !m ? 2 : 0, wideUi = this.w / this.h >= 1.2 && this.w >= 560;
    const ox = wideUi && ui ? (ui === 1 ? 0.13 : this.h <= 520 ? 0.25 : 0.2) : 0, oy = !wideUi && ui ? (ui === 2 ? 0.12 : 0.14) : portrait && m && !this.cine && !this.noUi && !panel && m.k !== 'swarm' ? 0.04 : 0;
    this.ox = this.cut ? ox : damp(this.ox || 0, ox, 6, dt); this.oy = this.cut ? oy : damp(this.oy || 0, oy, 6, dt); this.cut = false;
    if (Math.abs(this.ox) + Math.abs(this.oy) > 0.002) cam.setViewOffset(this.w, this.h, this.ox * this.w, this.oy * this.h, this.w, this.h); else if (cam.view?.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld();
    this.dof = damp(this.dof, Math.max(dof, soft) * (this.opts.dof ?? 1), 8, dt);
    if (this.R.keyCol) {
      this.keyK = damp(this.keyK ?? 0.5, this.shot?.subj || dof ? 1 : this.shot ? 0.8 : 0.45, 6, dt);
      actorLook.key.value.copy(this.R.keyCol).multiplyScalar(this.R.keyBase * this.keyK);
    }
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const m0 = g.live;
    // things pinned to the screen need this frame's camera first
    if (m0 && (m0.k === 'swarm' || m0.k === 'sift')) { this.camera(dt); this.place(dt); } else { this.place(dt); this.camera(dt); }
    const R = this.R, G = R.post.grade, m = g.live, fl = this.opts.flash, mo = this.opts.motion, look = this.st.look || {};
    this.st.update(dt); this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5); this.kick = Math.max(0, this.kick - dt * 2);
    this.glitchV = Math.max(0, this.glitchV - dt * 1.5); this.staticV = Math.max(0, this.staticV - dt * 1.2);
    if (look.lightning && (this.boltT -= dt) < 0) { this.boltT = 4 + Math.random() * 7; this.flash(0.5, 0xc0d0ff); this.onThunder?.(); }
    const pulse = m?.k === 'dance' ? m.pulse : (this.time / T.beatS) % 1;
    U.uBeat.value = (look.beat || (m?.k === 'dance' ? 0.5 : 0)) * (1 - pulse) ** 3 * fl;
    const line = g.talk?.l || g.bark;
    this.shiftV = damp(this.shiftV, Math.max(look.shift || 0, line?.fx === 'mem' ? 0.35 : 0), 3, dt);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    const quiet = this.cine && !this.cineFx;
    this.crowdV = damp(this.crowdV, quiet || !m && !g.explore ? 0 : g.feed.crowd * 0.8, 3, dt); G.uCold.value.x = this.crowdV;
    this.drainV = damp(this.drainV, g.feed.state === 'off' ? 0.35 : 0, 2, dt);
    this.scrambleV = damp(this.scrambleV, look.scramble || (g.scene.music === 'mal' ? 0.35 : 0), 1.5, dt);
    // a failing feed stutters now and then
    const pct = g.scene.pct, failing = pct && pct < 80 && g.scene.me === 'violet' ? 0.3 : 0;
    const gl = Math.max(this.glitchV, (look.glitch || 0) * (Math.sin(this.time * 0.7) > 0.6 ? 2 : 0.5), failing * (Math.sin(this.time * 1.3) > 0.8 ? 1 : 0));
    G.uFeed.value.set(gl * fl, this.scrambleV * (0.3 + 0.7 * mo), this.staticV * 0.6 * fl, this.drainV);
    const low = m && m.hp !== undefined && m.hp < 30 ? 0.25 : 0;
    const fast = m?.k === 'fly' ? clamp((m.v - m.pace * 0.9) / (m.pace * 0.5), 0, 1) * 0.035 * mo : 0;
    G.uFx.value.set(fast, Math.max(this.hurtV * 0.7 * fl, low * (0.3 + 0.7 * fl)), this.flashV * fl * 0.6, Math.max(this.fade, g.dark));
    G.uDof.value.set(this.dofAt, this.dof);
    R.render(dt, this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
