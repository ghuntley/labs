// Draws a Game: the set, the people in it, the props and effects of each task, and the camera.
import * as THREE from '../gfx/three.js';
import { createEngine } from '../gfx/engine.js';
import { TIERS, autoTier } from '../gfx/quality.js';
import { SETS, setData, layoutOf } from '../sets/index.js';
import { T, FEEL } from '../core/tuning.js';
import { clamp, damp, dampAngle, wrap, dist, smooth } from '../core/util.js';
import { stepsOf } from '../core/campaign.js';
import { peerColor } from '../core/link.js';
import { R as RULES } from '../core/rules.js';
import { Marks } from './marks.js';
import { Board } from './board.js';

export { TIERS, autoTier };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V(o.x, (o.y || 0) + dy, o.z);
const _a = V(), _b = V(), _c = V();

const PEOPLE = new Set('slothrop pirate osbie bloat tantivy roger jessica pointsman eventyr dodson waxwing squali glimpf schnorp tchitch saure gustav zhlubb warden major watcher guard agent rocketman'.split(' '));
const PROPS = { lure: ['octopus', 'crab'], ride: ['cart', 'buffer', 'beam', 'crates', 'paper'], fling: ['plane', 'pie'], circuit: ['bulb', 'inspector'], dodge: ['debris'], coop: ['node'], grid: ['pin'] };
const SETPROPS = { sky: ['balloon', 'plane'], ride: ['cart'], grid: ['bulb'], riviera: ['octopus'], visitation: ['octopus'] };
const ITEM = { 'london:f1': 'fragment', 'london:f2': 'fragment', 'london:f3': 'fragment', 'berlin:parcel': 'parcel', 'heath:h2': 'harmonica' };
const CLIP = { joy: 'laugh', joke: 'talk', angry: 'argue', cross: 'argue', defiant: 'argue', command: 'point', fear: 'cower', confused: 'shrug', sing: 'sing', hymn: 'sing', paranoid: 'look' };
const CLOSE = new Set(['grief', 'sad', 'whisper', 'menace', 'plead', 'dread', 'grave', 'cold', 'eerie', 'fear']);
export const FLOOR = { roof: 'wood', london: 'stone', visitation: 'wood', riviera: 'sand', zurich: 'stone', tunnels: 'stone', ride: 'metal', sky: 'wood', berlin: 'stone', grid: 'metal', heath: 'grass', theatre: 'wood' };

export async function loadLayouts(ids = SETS) { const L = {}; await Promise.all(ids.map(async id => { L[id] = layoutOf(id, await setData(id)); })); return L; }

export class View {
  static async create(canvas, { tier, gfx = 'auto', fixed = false, onLost } = {}) {
    const v = new View(); v.auto = autoTier();
    const E = v.E = await createEngine({ canvas, tier: tier || v.auto, gfx, fixed, onLost });
    E.dyn = 1; E.add({ update: dt => v.update(dt) });
    const mod = async n => { const s = await (await import(`../${n}/index.js`)).install(E); E.add(s); return s; };
    v.fx = await mod('fx'); v.props = await mod('props'); v.cast = await mod('cast');
    v.fxNames = new Set(v.fx.names || []); v.marks = new Marks(E.scene);
    return v;
  }
  constructor() {
    this.actors = new Map(); this.things = new Map(); this.peerFigs = new Map(); this.peers = []; this.story = {}; this.tk = null;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.fov = T.fovDeg; this.dof = 0; this.focus = 6;
    this.camPos = V(); this.camAt = V(); this.snap = true; this.cine = null; this.bob = 0; this.shot = null; this.shots = 0; this.gen = 0; this.dark = 0; this.darkTo = 0;
  }
  get comfort() { return this.E.comfort; }
  resize(w, h, dpr) { this.w = w; this.h = h; this.E.resize(w, h, dpr); }
  async setTier(t) { await this.E.setTier(t); }

  // ------------------------------------------------------------------ building
  needs(g) {
    const cast = new Set(), props = new Set(SETPROPS[g.scene.set] || []);
    if (g.coop) { cast.add('agent'); props.add('node'); }
    for (const s of stepsOf(g.scene.steps)) {
      if (s.c === 'cast' && PEOPLE.has(s.who)) cast.add(s.who);
      for (const p of PROPS[s.k] || []) props.add(p);
      if (s.k === 'sneak') cast.add(g.scene.set === 'berlin' ? 'guard' : 'watcher');
      if (s.k === 'find') for (const it of s.items) { if (it.watch) cast.add('watcher'); const p = s.take || ITEM[`${g.scene.set}:${it.at}`]; if (p) props.add(p); }
    }
    return { cast: [...cast], props: [...props] };
  }
  async load(g, onProgress) {
    const gen = ++this.gen, id = g.scene.set, need = this.needs(g);
    this.clear();
    const pre = Promise.all([this.cast.load(need.cast), this.props.load(need.props)]).catch(e => console.warn(e));
    if (!this.set || this.set.id !== id) { this.set = null; this.fx.clear(); this.set = await this.E.loadSet(id, onProgress); }
    else { for (const t in this.set.tags) this.set.show(t, !(this.set.meta.hide || []).includes(t)); this.set.event('reset', [], true); }
    await pre; if (gen !== this.gen) return false;
    this.g = g; this.meta = this.set.meta || {}; this.extra = this.meta.extra || {};
    this.fx.clear(); this.fx.enter(this.set);
    const deco = this.meta.props || [];
    if (deco.length) { await this.props.load([...new Set(deco.map(p => p.id))]).catch(() => {}); for (const p of deco) this.thing('deco' + this.things.size, p.id, V(...p.pos), p.yaw || 0, { scale: p.scale || 1 }); }
    this.crowds = [];
    for (const c of this.meta.spawns?.crowd || []) this.crowd(c);
    if (this.meta.spawns?.seats?.length) this.crowd({ kind: 'theatre', seats: this.meta.spawns.seats, count: this.meta.spawns.seats.length });
    if (id === 'sky') this.thing('balloon', 'balloon', V(0, 0, 0), Math.PI);
    if (id === 'ride') this.thing('cart', 'cart', V(0, 0, 0), Math.PI);
    if (id === 'grid') { const s = g.world.L.sockets[0]; this.thing('byron', 'bulb', V(...s)); }
    if (this.extra.tank) this.thing('tank', 'octopus', V(...this.extra.tank.pos), 0, { scale: this.extra.tank.scale || 0.3 });
    this.set.event('scene', [g.scene.title], false);
    this.dark = this.darkTo = 0; this.trauma = this.hurtV = this.flashV = 0; this.snap = true; this.shot = null; this.shots = 0; this.speaker = null; this.sceneT = 0;
    this.syncCast(g, 0);
    for (const f of g.flags) if (f.startsWith('took:')) this.set.show(f.slice(5), false); else this.storyEvent(g, f, [], true);
    if (g.task) this.begin(g, g.task);
    if (g.line) this.speak(g, g.line, g.lineDur);
    try { await this.E.warm?.(); } catch (e) { console.warn(e); }
    return gen === this.gen;
  }
  crowd(c) { try { const k = this.cast.crowd({ seed: 1, ...c }); if (k) { if (k.root && !k.root.parent) this.E.scene.add(k.root); this.crowds.push(k); } } catch (e) { console.warn(e); } }
  clear() {
    this.end();
    for (const a of this.actors.values()) a.fig.dispose(); this.actors.clear();
    for (const p of this.peerFigs.values()) { p.fig.dispose(); p.ring.stop(); } this.peerFigs.clear();
    for (const p of this.things.values()) p.dispose(); this.things.clear();
    for (const c of this.crowds || []) c.dispose(); this.crowds = [];
    for (const k in this.story) this.story[k].stop?.(); this.story = {};
    this.marks.clear(); this.g = null; this.speaker = null;
  }
  thing(key, id, pos, yaw = 0, o = {}) {
    let p = this.things.get(key);
    if (!p) { p = this.props.create(id, o); this.things.set(key, p); }
    if (pos) p.root.position.copy(pos); p.root.rotation.y = yaw; return p;
  }
  drop(key) { const p = this.things.get(key); if (p) { p.dispose(); this.things.delete(key); } }
  spawn(name, o) { return this.fxNames.has(name) ? this.fx.spawn(name, o) : this.marks.spawn(name, o); }
  burst(name, pos, o = {}) { if (!this.noMarks || !['pickup', 'notes'].includes(name)) this.spawn(name, { pos, ...o }); }
  mark(name, o) { return this.noMarks ? { set() {}, stop() {} } : this.spawn(name, o); }

  // ------------------------------------------------------------------ people
  syncCast(g, dt) {
    for (const [who, a] of this.actors) if (!g.cast[who]) { a.fig.dispose(); this.actors.delete(who); }
    for (const c of Object.values(g.cast)) {
      if (!PEOPLE.has(c.who)) continue;
      let a = this.actors.get(c.who);
      if (!a) {
        const sit = c.pose === 'sit' || (this.extra.sit || []).includes(c.at);
        a = { fig: this.cast.create(c.who, { seed: c.who.length }), yaw: c.yaw, sit, clip: '', c };
        this.actors.set(c.who, a); this.pose(a, sit ? 'sit' : c.pose);
        a.fig.place(c.x, c.y, c.z, a.yaw);
      }
      a.c = c;
      let want = c.yaw;
      if (!c.moving && !a.sit && g.mode !== 'play') { const e = this.camPos; if (this.time && !this.cine) want = Math.atan2(e.x - c.x, e.z - c.z); else want = Math.atan2(g.p.x - c.x, g.p.z - c.z); want = c.yaw + clamp(wrap(want - c.yaw), -1.6, 1.6); }
      if (!c.moving && !a.sit && g.mode === 'play' && dist(g.p, c) < 6) want = c.yaw + clamp(wrap(Math.atan2(g.p.x - c.x, g.p.z - c.z) - c.yaw), -1.2, 1.2);
      a.yaw = c.moving || !dt ? (c.moving ? c.yaw : want) : dampAngle(a.yaw, want, 3, dt);
      a.fig.place(c.x, c.y, c.z, a.yaw);
      const sp = c.moving || 0; if (sp !== a.sp) { a.sp = sp; a.fig.move(sp); }
    }
  }
  pose(a, clip) { if (a.clip !== clip) { a.clip = clip; a.fig.play(clip, { loop: true, fade: 0.3 }); } }
  rest(a) { this.pose(a, a.sit ? 'sit' : a.c.pose && a.c.pose !== 'idle' ? a.c.pose : 'idle'); }
  head(a, out = V()) { return a.fig.headPos(out); }

  speak(g, l, dur) {
    this.hush();
    const a = this.actors.get(l.w);
    this.speaker = { l, a, t: 0, dur };
    if (a) {
      a.fig.mood?.(l.m, 1); a.fig.say({ id: l.v, text: l.t, mood: l.m, duration: dur, t0: 0, env: this.envOf?.(l.v) || '' });
      this.pose(a, a.sit ? 'sittalk' : CLIP[l.m] || 'talk');
      for (const b of this.actors.values()) if (b !== a) { b.fig.lookAt(this.head(a)); if (!b.sit && b.c.pose === 'idle') this.pose(b, 'listen'); }
      a.fig.lookAt(this.camPos.clone());
    } else for (const b of this.actors.values()) b.fig.lookAt(l.w === 'N' ? null : this.camPos.clone());
    if (g.mode === 'talk') this.frame(g, l, a);
  }
  hush() {
    const s = this.speaker; if (!s) return; this.speaker = null;
    if (s.a && this.actors.get(s.l.w) === s.a) { s.a.fig.stop(); this.rest(s.a); }
  }
  // Chooses where the camera stands for a line of dialogue.
  frame(g, l, a) {
    const W = g.world, eye = at(g.eye());
    if (g.scene.set === 'grid' || g.scene.set === 'ride') { this.shot = null; return; }
    const n = this.shots++;
    if (a) {
      const h = this.head(a), d = Math.hypot(eye.x - h.x, eye.z - h.z);
      const prev = this.shot;
      if (prev?.who === l.w && prev.n < 2 && !a.c.moving) { prev.n++; return; }
      let ang = Math.atan2(eye.x - h.x, eye.z - h.z);
      const close = CLOSE.has(l.m) || n % 3 === 2, side = (n % 2 ? 1 : -1) * 0.35;
      let reach = W.L.fixed ? d : clamp(d, 1.5, close ? 1.7 : 2.4), pos = null;
      if (!W.L.fixed) for (const off of [side, -side, 0, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2]) {
        const x = h.x + Math.sin(ang + off) * reach, z = h.z + Math.cos(ang + off) * reach;
        if (W.free(x, z, 0.15) && W.sees(x, z, h.x, h.z, 1.5)) { pos = V(x, Math.max(h.y - 0.05, 1.0), z); break; }
      }
      if (!pos) pos = eye;
      const dd = pos.distanceTo(h), fov = clamp(2 * Math.atan((close ? 0.42 : 0.75) / dd) * 180 / Math.PI, 24, 55);
      // keep the face in the upper part of the frame, clear of the subtitles
      this.shot = { who: l.w, n: 0, pos, at: h.clone().add(V(0, -dd * Math.tan(fov * Math.PI / 360) * 0.28, 0)), fov, dof: 0.5, focus: dd, push: 0.12 };
      this.cut(prev, pos); return;
    }
    if (this.subject && this.subject.t > 0) { this.subject.t--; const s = this.subject; this.shot = { pos: eye, at: s.at, fov: s.fov || 50, dof: 0, focus: eye.distanceTo(s.at), push: 0.2 }; this.cut(null, eye, true); return; }
    if (l.w === 'N' && (n === 0 || !this.actors.size) && !g.task) {
      const c = this.extra.cams?.[g.scene.title] || (n === 0 ? Object.values(this.set.shots || {})[g.si % Math.max(1, Object.keys(this.set.shots || {}).length)] : null);
      if (c && !this.noCine) { const pos = V(...c.pos), to = V(...c.at); this.shot = { pos, at: to, fov: c.fov || 55, dof: 0, focus: pos.distanceTo(to), push: 0.6, drift: 0.5 }; this.cut(null, pos, true); return; }
    }
    if (this.shot?.who && l.w !== 'N') return; // hold on the listener
    if (this.shot && !this.shot.who && l.w === 'N') return;
    const other = [...this.actors.values()][0];
    if (other && l.w !== 'N' && !W.L.fixed) { this.frame(g, { w: other.c.who, m: 'calm' }, other); return; }
    if (this.shot) { this.shot = null; this.snap = true; }
  }
  cut(prev, pos, hard) { if (hard || !prev || pos.distanceTo(this.camPos) > 2.5) this.snap = true; this.shotT = 0; }

  // ------------------------------------------------------------------ story events
  storyEvent(g, name, args = [], quiet) {
    const W = g.world; this.set.event(name, args, !!quiet);
    const M = k => at(W.mark(k));
    switch (name) {
      case 'trail': if (!this.story.trail) this.story.trail = this.spawn('trail', { pos: M('trail') }); if (!quiet) this.subject = { at: M('trail'), fov: 40, t: 2 }; break;
      case 'strike': if (!quiet) { this.spawn('strike', { pos: M(args[0] || 'far') }); this.flash(0.5); this.shake(0.6); this.subject = { at: M(args[0] || 'far').setY(60), fov: 50, t: 1 }; } break;
      case 'octopus': { const m = W.mark('octopus'); this.thing('octopus', 'octopus', V(m.x, 0, m.z - 1), Math.PI).play('idle', { loop: true }); if (!quiet) { this.burst('splash', V(m.x, 0, m.z - 1), { scale: 3 }); this.subject = { at: V(m.x, 0.8, m.z - 1), fov: 38, t: 2 }; } break; }
      case 'octopusgone': this.drop('octopus'); break;
      case 'plane': this.thing('plane', 'plane', V(-12, 6, -34), Math.PI / 2); this.orbit = 0; if (!quiet) this.subject = { at: V(-12, 6, -34), fov: 40, t: 1 }; break;
      case 'planegone': this.drop('plane'); break;
      case 'rainbow': if (!this.story.rainbow) this.story.rainbow = this.spawn('rainbow', { pos: M('bow') }); if (!quiet) this.subject = { at: M('bow'), fov: 60, t: 2 }; break;
      case 'filmsnaps': if (!quiet) { this.flash(0.4); this.shake(0.3); } this.story.film?.set('burn', 1); break;
      case 'blackout': this.darkTo = 1; if (quiet) this.dark = 1; break;
      case 'gust': if (!quiet) { this.burst('dust', M('seance'), { scale: 1.5 }); this.shake(0.25); } break;
      case 'alarm': if (!quiet) this.shake(0.2); break;
      case 'costume': if (!quiet) this.flash(0.25); break;
      case 'take': break;
    }
  }
  shake(k) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + k); }
  flash(k) { this.flashV = Math.max(this.flashV, k); }

  // ------------------------------------------------------------------ tasks
  begin(g, t) {
    this.end(); this.shot = null; this.subject = null;
    const k = this.tk = { t, fx: new Map(), list: [], props: [], figs: [] };
    const keep = h => (k.list.push(h), h);
    const set = g.scene.set;
    if (t.kind === 'find') for (const o of t.targets) {
      if (o.it.watch) { const m = g.world.mark(o.key), f = this.cast.create('watcher', { seed: o.id + 3 }); f.place(m.x, m.y, m.z, m.yaw); f.play('read', { loop: true }); k.figs.push(f); o.fig = f; }
      const id = t.d.take || ITEM[`${set}:${o.key}`];
      if (id && !this.set.tags[o.key]) { const p = this.props.create(id, {}); p.root.position.copy(at(o)); p.root.rotation.y = o.id * 1.7; k.props.push(p); o.prop = p; }
    }
    if (t.kind === 'link') {
      for (const o of t.targets) k.fx.set(o, this.mark('clue', { pos: at(o) }));
      if (t.d.free) { k.pre = new Map(); for (const p of t.pairs) { const [a, b] = p.ab.map(q => t.targets.find(o => o.key === q)); k.pre.set(p, this.fx.thread(at(a), at(b), { color: 0xd02018 })); } }
      // stand back far enough to take in most of the clues
      const c = t.targets.reduce((s, o) => s.add(at(o)), V()).multiplyScalar(1 / t.targets.length);
      g.face(c);
    }
    if (t.kind === 'sneak') for (const [i, w] of t.watchers.entries()) {
      const f = this.cast.create(set === 'berlin' ? 'guard' : 'watcher', { seed: i + 11 }); k.figs.push(f);
      k.fx.set(w, { f, cone: this.mark('cone', { pos: V(w.x, 0.04, w.z), dir: V(Math.sin(w.yaw), 0, Math.cos(w.yaw)), range: t.range, angle: T.watchHalfRad }) });
    }
    if (t.kind === 'grid') k.board = new Board(this.E.scene, t);
    if (t.kind === 'seance') keep(k.ghost = this.spawn('ghost', { pos: at(t.c, 0.5) }));
    if (t.kind === 'lure') { k.octo = this.thing('octopus', 'octopus', V(t.o.x, 0, t.o.z), t.o.yaw); k.crab = this.props.create('crab', {}); k.props.push(k.crab); k.line = this.fx.thread(V(), V(), { color: 0xd8d0b8, width: 0.004 }); }
    if (t.kind === 'ride') k.obs = new Map();
    if (t.kind === 'fling') { k.plane = this.thing('plane', 'plane'); k.plane.set('splat', 0); k.pies = new Map(); k.lead = this.mark('marker', { pos: at(t.pl), scale: 6 }); keep(k.lead); }
    if (t.kind === 'circuit') {
      k.byron = this.thing('byron', 'bulb');
      if (!this.extra.anchors) for (const a of t.nodes) for (const b of a.nb) if (a.id < b.id) keep(this.marks.spawn('arc', { pos: at(a), target: at(b), color: 0x6a5040 }));
      if (t.insp) { k.insp = this.props.create('inspector', {}); k.props.push(k.insp); }
      t.nodes.forEach(n => this.set.event('lit', [n.id, n.lit], true));
    }
    if (t.kind === 'coop') for (const n of g.nodes) { const p = this.props.create('node', {}); p.root.position.set(n.x, 0, n.z); p.root.rotation.y = n.i * 2.1; p.root.visible = false; k.props.push(p); n.prop = p; }
    if (t.kind === 'song') g.face(t.stage);
    if (['grid', 'circuit', 'ride'].includes(t.kind)) this.snap = true;
  }
  end() {
    const k = this.tk; if (!k) return; this.tk = null;
    for (const h of k.list) h.stop();
    for (const h of k.fx.values()) { h.stop?.(); h.cone?.stop(); }
    for (const h of k.pre?.values() || []) h.stop();
    k.drag?.stop(); k.line?.stop(); k.board?.dispose();
    for (const p of k.props) p.dispose(); for (const f of k.figs) f.dispose();
    for (const p of k.obs?.values() || []) p.dispose(); for (const p of k.pies?.values() || []) p.dispose();
    if (k.t.kind === 'grid') this.snap = true;
    if (k.t.kind === 'circuit') this.set?.event('byron', [k.t.at.id], false);
    if (k.t.kind === 'lure' && k.octo) k.octo.set('reach', null);
  }
  // Keeps one effect alive per live key.
  track(key, make) { const m = this.tk.fx; let h = m.get(key); if (!h) m.set(key, h = make()); h.seen = this.time; return h; }
  sweep() { for (const [key, h] of this.tk.fx) if (h.seen !== undefined && h.seen !== this.time) { h.stop(); this.tk.fx.delete(key); } }

  drawTask(g, dt) {
    const k = this.tk, t = k.t, cam = this.E.camera;
    for (const p of k.props) if (p.root.visible) p.update(dt);
    for (const f of k.figs) f.update(dt);
    switch (t.kind) {
      case 'go': this.track('goal', () => this.mark('peer', { pos: at(t.to, 0.05), radius: 1, color: 0xffd890 })); break;
      case 'find':
        for (const o of t.targets) {
          if (o.fig && o.off && !o.turned) { o.turned = true; o.fig.lookAt(cam.position.clone()); o.fig.play('look', { loop: true }); }
          if (o.off || !o.seen) continue;
          const far = t.d.look ? cam.position.distanceTo(at(o)) / 12 : 1;
          this.track(o, () => this.mark(t.d.sense ? 'clue' : 'marker', { pos: at(o), scale: far })).set('focus', t.focus === o ? 1 : 0);
        }
        break;
      case 'link': {
        for (const o of t.targets) { const h = k.fx.get(o); if (!h) continue; if (o.off) { h.stop(); k.fx.delete(o); } else h.set('focus', t.from === o ? 1 : t.focus === o || this.hover === o.id ? 0.8 : 0); }
        if (t.from) {
          const to = this.hoverAt && !this.locked ? this.hoverAt : t.focus && t.focus !== t.from ? at(t.focus) : cam.getWorldDirection(V()).multiplyScalar(cam.position.distanceTo(at(t.from))).add(cam.position);
          if (!k.drag) k.drag = this.fx.thread(at(t.from), to, { color: 0xff4030, slack: 0.3 }); else k.drag.set(at(t.from), to);
        } else if (k.drag) { k.drag.stop(); k.drag = null; }
        break;
      }
      case 'sneak':
        for (const w of t.watchers) {
          const h = k.fx.get(w); h.f.place(w.x, 0, w.z, w.yaw);
          const sp = w.speed > 0.1 ? w.speed : 0; if (sp !== h.sp) { h.sp = sp; h.f.move(sp); if (!sp) h.f.play('look', { loop: true }); }
          h.cone.set('pos', _a.set(w.x, 0.04, w.z)); h.cone.set('dir', _b.set(Math.sin(w.yaw), 0, Math.cos(w.yaw))); h.cone.set('alert', w.sees ? Math.max(0.4, t.alert) : 0);
          if (g.suspect > 0.3) this.track('w' + t.watchers.indexOf(w), () => this.mark('clue', { pos: V(w.x, 2.1, w.z) })).set('pos', _a.set(w.x, 2.1, w.z));
        }
        this.track('goal', () => this.mark('peer', { pos: at(t.to, 0.05), radius: 1.2, color: 0x90e0a0 }));
        break;
      case 'grid': k.board.update(dt, this.hover); break;
      case 'seance': k.ghost.set('k', clamp(t.fill * 0.7 + (t.inside ? 0.3 : 0) + t.progress * 0.3, 0, 1)); break;
      case 'lure': {
        const o = t.o, r = k.octo.root; r.position.set(o.x, 0, o.z); r.rotation.y = o.yaw;
        const clip = o.state === 'warn' ? 'reach' : o.state === 'lunge' ? 'grab' : o.speed > 0.2 ? 'swim' : 'idle';
        if (clip !== k.clip) { k.clip = clip; k.octo.play(clip, { loop: clip !== 'grab' }); }
        k.octo.set('warn', o.state === 'warn' ? clamp(o.t / T.lungeWarnS, 0, 1) : 0);
        const f = g.forward(), e = g.eye(), sw = Math.sin(this.time * 5) * 0.06;
        const hand = V(e.x + f.x * 0.7 - f.z * 0.28, e.y - 0.12, e.z + f.z * 0.7 + f.x * 0.28);
        k.hang = damp(k.hang || 0, t.dangle ? 1 : 0, 8, dt);
        const c = V(hand.x + sw * k.hang, hand.y - 0.15 - k.hang * 0.3, hand.z);
        k.crab.root.position.copy(c); k.crab.root.rotation.set(0, g.p.yaw + Math.PI, sw * 3); k.crab.root.visible = !this.cine; k.line.set(hand, c);
        k.octo.set('reach', t.dangle ? c : null);
        const goal = t.goalPoint(); if (goal) this.track(goal, () => this.mark('peer', { pos: V(goal.x, 0.06, goal.z), radius: T.lureGoalM, color: 0x90e0c0 }));
        if (o.state === 'warn') { const h = this.track(o.aim, () => this.mark('danger', { pos: V(o.aim.x, 0.06, o.aim.z), radius: 1.7 })); h.set('pos', _a.set(o.aim.x, 0.06, o.aim.z)); h.set('k', clamp(o.t / (T.lungeWarnS * t.easy), 0, 1)); }
        break;
      }
      case 'ride': {
        this.set.scroll?.(t.s);
        const cart = this.things.get('cart'); cart.root.position.x = t.x; cart.root.rotation.z = clamp((t.lanes[t.lane] - t.x) * -0.05, -0.08, 0.08);
        for (const o of t.obs) {
          const z = t.s - o.s, vis = z > -150 && z < 8 && !(o.gone && o.kind === 'paper') && !(o.kind === 'beam' && o.lane !== 1);
          let p = k.obs.get(o);
          if (vis && !p) { p = this.props.create(o.kind, {}); k.obs.set(o, p); p.root.rotation.y = o.kind === 'beam' ? 0 : (o.s % 3) * 0.1; }
          if (!vis && p) { p.dispose(); k.obs.delete(o); continue; }
          if (p) { p.root.position.set(o.kind === 'beam' ? 0 : t.lanes[o.lane], o.kind === 'paper' ? 1.1 + Math.sin(o.s) * 0.15 : 0, z); if (o.kind === 'paper') p.root.rotation.y = this.time * 3 + o.s; p.update(dt); }
        }
        break;
      }
      case 'fling': {
        const p = t.pl, r = k.plane.root; r.position.set(p.x, p.y, p.z);
        if (Math.hypot(p.vx, p.vz) > 0.5) {
          const yaw = Math.atan2(p.vx, p.vz), d = wrap(yaw - (k.yaw ?? yaw)); k.yaw = (k.yaw ?? yaw) + d * (1 - Math.exp(-5 * dt));
          k.bank = damp(k.bank || 0, clamp(-d * 6, -1, 1), 3, dt);
          r.rotation.set(-Math.atan2(p.vy, Math.hypot(p.vx, p.vz)) * 0.7, k.yaw, k.bank * 0.6 + (t.stagger > 0 ? Math.sin(this.time * 18) * 0.15 : 0), 'YXZ'); k.plane.set('bank', k.bank);
        }
        k.lead.set('pos', at(t.lead()));
        for (const q of t.pies) { let m = k.pies.get(q); if (!m) k.pies.set(q, m = this.props.create('pie', {})); m.root.position.set(q.x, q.y, q.z); m.root.rotation.x += dt * 12; m.update(dt); }
        for (const [q, m] of k.pies) if (!t.pies.includes(q)) { m.dispose(); k.pies.delete(q); }
        break;
      }
      case 'circuit': {
        const p = t.pos; k.byron.root.position.set(p.x, p.y, p.z); k.byron.root.rotation.z = t.hop ? Math.sin(t.hop.t / T.hopS * Math.PI) * 0.4 : Math.sin(this.time * 2) * 0.05;
        for (const n of t.nodes) {
          const bs = (this.extra.bulbScale || 1) * 0.5;
          if (n.want) this.track(n, () => this.mark('marker', { pos: at(n), scale: Math.max(3, bs * 4), color: 0xffc860 })).set('focus', this.hover === n.id ? 1 : 0.3);
          else if (n.lit && n !== t.at && !this.extra.anchors) this.track('l' + n.id, () => this.spawn('glow', { pos: at(n), scale: 2.5, color: 0xffb050 }));
          if (!t.hop && t.at.nb.includes(n) && !n.want) this.track('n' + n.id, () => this.mark('marker', { pos: at(n), scale: Math.max(1.6, bs * 2.6), color: 0x90b0ff })).set('focus', this.hover === n.id ? 1 : 0);
        }
        const here = t.hop ? -1 : t.at.id; if (here !== k.here) { k.here = here; this.set.event('byron', [here], false); }
        if (k.insp) { const I = t.insp; k.insp.root.position.lerpVectors(at(I.from), at(I.at), smooth(I.k)); k.insp.root.rotation.y = this.time; }
        break;
      }
      case 'dodge':
        for (const h of t.haz) {
          if (h.hit) continue;
          this.track(h, () => this.mark(t.search ? 'searchlight' : 'danger', { pos: V(h.x, 0.05, h.z), radius: h.r }));
          const f = k.fx.get(h); f.set('pos', _a.set(h.x, 0.05, h.z)); f.set('k', clamp(h.t / h.warn, 0, 1));
          if (!t.search) { const left = h.warn - h.t; if (left < 0.6) { if (!h.prop) { h.prop = this.props.create('debris', {}); k.props.push(h.prop); } h.prop.root.position.set(h.x, left * left * 30, h.z); h.prop.root.rotation.x += dt * 5; } }
        }
        for (const h of t.haz) if (h.hit && h.prop) { h.prop.root.visible = false; }
        if (t.home) this.track('home', () => this.mark('peer', { pos: at(t.home, 0.05), radius: 1.5, color: 0x90e0a0 }));
        break;
      case 'coop': {
        let prev = null;
        for (const n of g.nodes) {
          n.prop.root.visible = n.st >= 1; n.prop.set('on', n.st === 2 ? 1 : t.at === n.i ? t.fill * 0.6 : 0);
          if (n.st === 1) this.track(n, () => this.mark('marker', { pos: at(n, 0.8), scale: 1.6 })).set('focus', t.near === n.i ? 1 : 0.2);
          if (n.st === 0 && g.suspect > 0.3 && dist(g.p, n) < 26) this.track('h' + n.i, () => this.mark('clue', { pos: at(n, 0.4), scale: 1.6 }));
          if (n.st === 2) { if (prev) { const a = prev; this.track('w' + n.i, () => this.fx.thread(at(a, 0.4), at(n, 0.4), { color: 0xffb040 })); } prev = n; }
        }
        for (const s of g.sweeps) if (!s.hit) this.track('s' + s.id, () => this.mark('danger', { pos: V(s.x, 0.05, s.z), radius: RULES.sweepR })).set('k', s.k);
        break;
      }
    }
    this.sweep();
  }

  // ------------------------------------------------------------------ events
  handle(g, e) {
    if (g !== this.g) return;
    const k = this.tk;
    switch (e.type) {
      case 'line': this.speak(g, e.line, e.dur); break;
      case 'bark': this.speak(g, e.line, e.dur); break;
      case 'lineEnd': case 'barkEnd': this.hush(); break;
      case 'event': this.storyEvent(g, e.name, e.args || [], e.quiet); break;
      case 'task': this.begin(g, e.task); break;
      case 'taskEnd': this.end(); break;
      case 'mode': if (e.mode === 'play') { if (this.shot) { this.shot = null; this.snap = true; } for (const a of this.actors.values()) { this.rest(a); a.fig.lookAt(null); } } break;
      case 'take':
        this.burst('pickup', at(e.o)); this.set.event('take', [e.o.key], false);
        if (e.take) { this.set.show(e.o.key, false); if (e.o.prop) e.o.prop.root.visible = false; }
        break;
      case 'reveal': this.burst('pulse', at(e.o), { color: 0xff3020 }); break;
      case 'link': if (k) { k.list.push(this.fx.thread(at(e.a), at(e.b), { color: 0xd02018 })); this.burst('pulse', at(e.b), { color: 0xff3020 }); } break;
      case 'cut': if (k?.pre) for (const [p, h] of k.pre) if (p.on) { h.cut ? h.cut() : h.stop(); k.pre.delete(p); this.burst('sparks', at(e.a).lerp(at(e.b), 0.5), { color: 0xff4030 }); } break;
      case 'wrong': this.shake(0.2); this.hurtV = 0.3; break;
      case 'hurt': this.shake(T.traumaHit); this.hurtV = 1; this.stop = T.hitStopS; break;
      case 'dash': this.kick = 1; break;
      case 'decoy': this.burst('sparks', V(e.o.x, 0.1, e.o.z), { scale: 0.5 }); break;
      case 'note': if (k?.t.stage) { this.set.event('beat', [e.lane], false); this.burst('notes', at(k.t.stage, 0.3), { scale: e.perfect ? 1.2 : 0.7 }); } this.beat = 1; break;
      case 'plot': k?.board?.plot(e.o); break;
      case 'attune': this.burst('pulse', at(k.t.c, 0.5), { color: 0x90ffd0, scale: 2 }); break;
      case 'lunge': this.burst('splash', V(e.o.aim.x, 0, e.o.aim.z), { scale: 2 }); this.shake(0.25); break;
      case 'leg': this.burst('spray', V(k.t.o.x, 0.3, k.t.o.z), { scale: 2 }); break;
      case 'splat': this.burst('custard', at(e.o), { scale: 4 }); k?.plane?.set('splat', e.n); break;
      case 'throw': this.kick = 0.4; break;
      case 'light': this.set.event('lit', [e.o.id, true], false); this.burst('sparks', at(e.o), { scale: 2 }); break;
      case 'hop': this.spawn('arc', { pos: at(e.a), target: at(e.b), duration: 0.5 }); break;
      case 'impact': if (e.search) this.burst('pulse', V(e.o.x, 0.2, e.o.z), { scale: 3 }); else { this.burst('debris', V(e.o.x, 0.2, e.o.z), { scale: 1.5 }); this.burst('dust', V(e.o.x, 0.2, e.o.z), { scale: 2 }); this.shake(clamp(0.6 - dist(g.p, e.o) * 0.06, 0.1, 0.5)); } break;
      case 'wired': this.burst('sparks', at(e.o, 0.5), { scale: 1.5 }); break;
      case 'round': if (g.task) { this.begin(g, g.task); this.snap = true; } break;
      case 'sfx': if (e.name === 'crash') { this.shake(1); this.flash(0.4); } if (e.name === 'burner') { const b = this.things.get('balloon'); b?.set('burn', 1); this.burnT = 2.5; } break;
    }
  }
  // Hit stop: a brief hold of the simulation after a blow.
  scale(dt) { if (this.stop > 0) { this.stop -= dt; return 0.15; } return 1; }

  // ------------------------------------------------------------------ camera
  fovFor(f) { const a = this.w / this.h; return a >= 1.3 ? f : Math.min(100, 2 * Math.atan(Math.tan(f * Math.PI / 360) * Math.pow(1.3 / a, 0.75)) * 180 / Math.PI); }
  // Backs a fixed camera away until `half` metres either side of its target are in frame.
  fitWidth(pos, to, fov, half) {
    const need = half / (Math.tan(this.fovFor(fov) * Math.PI / 360) * (this.w / this.h)), d = pos.distanceTo(to);
    return d >= need ? pos : pos.sub(to).multiplyScalar(need / d).add(to);
  }
  want(g, dt) {
    const p = g.p, t = g.task, set = g.scene.set, mo = this.comfort.motion;
    if (this.cine) return { ...this.cine(this, g, dt), k: 1000 };
    if (set === 'grid') {
      const c = this.extra.cams?.grid || { pos: [0, 5, 17], at: [0, 4.5, -2], fov: 58 }, b = this.things.get('byron')?.root.position || V();
      const sway = Math.sin(this.time * 0.2) * 0.6 * mo, fov = c.fov || 58;
      const half = Math.max(...g.world.L.sockets.map(q => Math.abs(q[0] - c.at[0]))) + 1.5;
      // narrow screens step back a little and travel with Byron
      const follow = clamp((1.5 - this.w / this.h) / 0.9, 0, 1), px = 0.12 + 0.7 * follow, tx = 0.2 + 0.7 * follow;
      const pos = V(c.pos[0] + b.x * px + sway, c.pos[1], c.pos[2]), to = V(c.at[0] + b.x * tx, c.at[1] + (b.y - 4) * 0.15, c.at[2]);
      return { pos: this.fitWidth(pos, to, fov, half * (1 - 0.45 * follow)), at: to, fov, k: 3 };
    }
    if (set === 'ride') {
      const duck = t?.duck > 0 ? 1 : 0; this.duck = damp(this.duck || 0, duck, 14, dt);
      const x = t ? t.x : 0, lean = t ? (t.lanes[t.lane] - t.x) : 0, y = 1.55 - this.duck * 0.6 + Math.sin(this.time * 31) * 0.006 * mo;
      return { pos: V(x, y, 0.6), at: V(x + lean * 0.4, y - 0.25, -12), fov: T.fovDeg + (t ? t.v * 0.5 * mo : 0), roll: -lean * 0.03 * mo, k: 1000 };
    }
    if (t?.kind === 'grid' && g.mode === 'play') {
      const c = t.c, to = V(c.x, c.y, c.z + 0.05); return { pos: this.fitWidth(V(c.x, c.y + 2.0, c.z + 1.3), to, 50, 1.4), at: to, fov: 50, k: 1000 };
    }
    if (t?.kind === 'seance') return { pos: at(g.eye()), at: at(t.c, 0.5), fov: 50, dof: 0.3, focus: dist(p, t.c), k: 4 };
    if (this.shot && (g.mode === 'talk' || g.mode === 'choice')) {
      const s = this.shot; this.shotT = (this.shotT || 0) + dt;
      const u = Math.min(1, this.shotT / 8) * mo, dir = _a.subVectors(s.at, s.pos).normalize(), pos = s.pos.clone().addScaledVector(dir, s.push * u);
      if (s.drift) pos.add(_b.set(-dir.z, 0, dir.x).multiplyScalar(s.drift * u));
      return { pos, at: s.at, fov: s.fov, dof: s.dof, focus: s.focus, k: 5 };
    }
    // first person
    this.bob += p.speed * dt * T.bobPerM;
    const amp = FEEL.bob ? T.bobM * clamp(p.speed / T.walkMps, 0, 1.4) * mo : 0, e = at(g.eye());
    e.y += Math.sin(this.bob * 2) * amp;
    if (t?.kind === 'fling') { this.duck = damp(this.duck || 0, t.lean > 0.2 ? 1 : 0, 12, dt); e.y -= this.duck * 0.6; }
    if (set === 'sky') e.y += Math.sin(this.time * 0.8) * 0.02 * mo;
    const f = g.forward();
    return { pos: e, at: e.clone().add(V(f.x, f.y, f.z).multiplyScalar(10)), fov: T.fovDeg + (p.speed > T.walkMps * 1.2 ? T.runFovDeg : 0) * mo + (this.kick || 0) * 4 * mo, k: 1000, fp: true };
  }
  camera(g, dt) {
    const cam = this.E.camera, w = this.want(g, dt);
    if (this.wasFp !== !!w.fp && !this.cine) { if (w.fp || this.camPos.distanceTo(w.pos) > 2.5) this.snap = true; }
    this.wasFp = !!w.fp;
    if (this.snap || w.k >= 1000) { this.camPos.copy(w.pos); this.camAt.copy(w.at); if (this.snap) this.fov = w.fov; this.snap = false; }
    else { const a = 1 - Math.exp(-w.k * dt); this.camPos.lerp(w.pos, a); this.camAt.lerp(w.at, a); }
    this.fov = damp(this.fov, w.fov, w.fp ? 6 : 5, dt);
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camAt);
    if (w.roll) cam.rotateZ(w.roll);
    const s = this.trauma * this.trauma * this.comfort.shake;
    if (s > 0.001) { const n = this.time * 40; cam.rotateX(Math.sin(n * 1.1) * T.shakeRad * s); cam.rotateY(Math.sin(n * 1.3 + 2) * T.shakeRad * s); cam.rotateZ(Math.sin(n * 0.9 + 4) * T.shakeRad * s); cam.position.y += Math.sin(n * 1.7) * T.shakeM * s; }
    const fov = this.cine ? this.fov : this.fovFor(this.fov);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.dof = damp(this.dof, w.dof || 0, T.focusK, dt); if (w.focus) this.focus = w.focus;
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const g = this.g; if (!g) return;
    this.time += dt; this.sceneT += dt;
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt); this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    this.kick = damp(this.kick || 0, 0, 6, dt); this.dark = damp(this.dark, this.darkTo, 1.5, dt);
    this.syncCast(g, dt);
    const s = this.speaker;
    if (s) { s.t += dt; const vt = this.voiceT?.(); if (vt >= 0 && this.voiceId?.() === s.l.v) s.t = vt; s.a?.fig.seek?.(s.t); }
    for (const a of this.actors.values()) a.fig.update(dt);
    for (const c of this.crowds) c.update?.(dt);
    const byron = this.things.get('byron');
    if (byron) { const on = s?.l.w === 'byron'; byron.set('talk', on ? (this.level?.(s.l.v, s.t) ?? 0.5 + 0.5 * Math.sin(s.t * 17)) : 0); byron.set('glow', 1); }
    if (this.burnT > 0 && (this.burnT -= dt) <= 0) this.things.get('balloon')?.set('burn', 0);
    const pl = this.things.get('plane');
    if (pl && !this.tk?.plane) { this.orbit = (this.orbit || 0) + dt * 0.3; const a = -0.35 + this.orbit; pl.root.position.set(Math.sin(a) * 36, 6, -Math.cos(a) * 36); pl.root.rotation.set(0, Math.atan2(Math.cos(a), Math.sin(a)), -0.4, 'YXZ'); }
    if (g.scene.set === 'ride' && !this.tk) { this.idleS = (this.idleS || 0) + dt * 8; this.set.scroll?.(this.idleS); }
    this.camera(g, dt);
    if (this.tk) this.drawTask(g, dt);
    for (const p of this.things.values()) p.update(dt);
    this.drawPeers(g, dt);
    this.marks.update(dt, this.E.camera);
    const F = this.E.fx;
    F.suspect.value = g.suspect; F.paranoia.value = damp(F.paranoia.value, Math.max(g.paranoia, (g.task?.alert || 0) * 0.7) * (0.4 + 0.6 * this.comfort.motion), 4, dt);
    F.hurt.value = this.hurtV * Math.max(0.3, this.comfort.flash); F.flash.value = this.flashV * this.comfort.flash;
    F.fade.value = Math.max(this.fade, this.dark * 0.92); F.focus.value = this.focus; F.aperture.value = this.dof;
  }
  drawPeers(g, dt) {
    const list = g.world.L.fixed ? [] : [...this.peers, ...(g.crew || [])];
    for (const [id, f] of this.peerFigs) if (!list.some(p => p.id === id)) { f.fig.dispose(); f.ring.stop(); this.peerFigs.delete(id); }
    for (const p of list) {
      let f = this.peerFigs.get(p.id);
      if (!f) {
        if (!this.agentReady) { if (!this.agentLoad) this.agentLoad = this.cast.load(['agent']).then(() => { this.agentReady = true; }, () => { this.agentReady = true; }); continue; }
        const color = peerColor(p.id); f = { fig: this.cast.create('agent', { color, seed: Math.abs(p.id), lod: 1 }), ring: this.mark('peer', { pos: V(p.x, 0.04, p.z), color, radius: 0.45 }) };
        f.fig.play('idle', { loop: true }); this.peerFigs.set(p.id, f);
      }
      f.fig.place(p.x, 0, p.z, p.yaw); f.fig.move(p.speed > 0.3 ? p.speed : 0); f.fig.root.visible = dist(p, this.camPos) > 0.7; f.fig.update(dt); f.ring.set('pos', _a.set(p.x, 0.04, p.z));
    }
  }
  render(dt) { this.E.frame(dt); }

  // ------------------------------------------------------------------ picking
  project(o, out = {}) {
    _c.set(o.x, o.y ?? 1, o.z).project(this.E.camera);
    out.x = (_c.x * 0.5 + 0.5) * this.w; out.y = (-_c.y * 0.5 + 0.5) * this.h; out.on = _c.z < 1 && _c.z > -1 && Math.abs(_c.x) < 1 && Math.abs(_c.y) < 1; out.behind = _c.z > 1; return out;
  }
  pickables(g) {
    const t = g.task; if (!t) return [];
    if (t.kind === 'grid') return t.live;
    if (t.kind === 'circuit') return t.nodes;
    if (t.kind === 'find') return t.targets.filter(o => !o.off && o.seen);
    if (t.kind === 'link') return t.targets.filter(o => !o.off);
    return [];
  }
  pick(g, x, y, r = 44) {
    let best = null, bd = r; const q = {};
    for (const o of this.pickables(g)) { this.project(o, q); if (q.behind) continue; const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = o; } }
    return best ? best.id : null;
  }
  ray(x, y) { return V(x / this.w * 2 - 1, -(y / this.h) * 2 + 1, 0.5).unproject(this.E.camera).sub(this.E.camera.position).normalize(); }
  setHover(g, h) {
    this.hover = null; this.hoverAt = null; const t = g?.task; if (!h || !t || this.locked) return;
    if (t.kind === 'link' || t.kind === 'grid' || t.kind === 'circuit') this.hover = this.pick(g, h.x, h.y);
    if (t.from) this.hoverAt = this.ray(h.x, h.y).multiplyScalar(this.E.camera.position.distanceTo(at(t.from))).add(this.E.camera.position);
  }
}
