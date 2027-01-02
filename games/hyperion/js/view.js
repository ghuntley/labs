// Draws a Game: scenery, figures, craft, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, beamMaterial, domeMaterial } from './gfx/scenery.js';
import { model, instance } from './gfx/kit.js';
import { loadBody, loadClips, trimBodies, Figure, look as faceLight } from './gfx/actors.js';
import { moodAt } from './acting.js';
import { U, settings, tierKey } from './gfx/materials.js';
import { Contacts } from './gfx/contact.js';
import { CAST, same, PILGRIMS } from './cast.js';
import { T } from './tuning.js';
import { clipFor, clipOfTalk } from './voice.js';
import { ACT } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, smooth } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc060, RED = 0xff3020;
export const LANE_COLORS = [0xffb040, 0x60c0ff, 0xff6070, 0x80e0a0];
const wave = (x, z, t) => Math.sin(x * 0.11 + t * 1.1) * 0.5 + Math.sin(z * 0.17 + x * 0.05 + t * 1.4) * 0.35 + Math.sin((x - z) * 0.31 + t * 2.1) * 0.15;
const CROWD = ['local', 'expert', 'poet', 'cadet2', 'thug'];

// What each fighter holds.
function armsFor(g, who, role, kind) {
  if (!g.fighting || who === 'shrike') return {};
  const a = g.arms;
  if (a === 'medieval') return { hand: who === 'archer' || who === 'bowman' ? 'mallet' : 'sword', off: who === 'knight' ? 'shield' : null };
  if (a === 'chrome') return role === 'foe' ? (kind === 'gun' ? { gun: 'rifle' } : { hand: 'blade' }) : { hand: 'blade', off: 'blade' };
  if (a === 'rifle') return role === 'foe' && kind !== 'gun' ? { hand: 'blade' } : who === 'brawne' || who === 'johnny' ? { gun: 'pistol' } : { gun: 'rifle' };
  return {};
}
const carries = (g, who) => who === 'sol' && g.scene.ch?.id !== 'scholar';

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.sc.onCue = c => this.onCue?.(c);
    this.contact = new Contacts(240); this.R.scene.add(this.contact.mesh);
    this.opts = { shake: 1, flash: 1, motion: 1, focus: 1 };
    this.yaw = Math.PI; this.pitch = 0.16; this.lookT = 9; this.zoom = 1;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.shiftV = 0; this.time = 0; this.dof = 0; this.dofAt = 5; this.dofFar = 0;
    this.figs = new Map(); this.objs = new Map(); this.extras = []; this.peerFigs = new Map(); this.peers = [];
    this.K = {}; this.B = {}; this.gen = 0;
    this.glowGeo = new THREE.SphereGeometry(1, 10, 8);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.g) this.R.canvas.dataset.fx = this.features().join(' '); }
  // The rendering features at work in this scene.
  features() {
    const R = this.R, q = R.q, P = R.post, d = this.sc.dressed || {}, built = d.tier === tierKey();
    let relief = false; this.sc.root?.traverse(o => { if (!relief && o.material?.userData.relief) relief = true; });
    return Object.entries({
      pbr: 1, hdri: R.scene.environment, aces: 1, fog: P.grade.uFog.value.w > 0, ao: 1, contact: 1, bounce: 1, rim: 1,
      bloom: P.mips.length, dof: q.dof || q.lights, relief: relief && settings.pom, wear: built && settings.maps, scatter: settings.maps,
      volume: P.volRT || q.lights, gi: P.giRT, decals: d.decals, clutter: d.props, trim: d.trim,
    }).filter(([, v]) => v).map(([k]) => k);
  }

  // ------------------------------------------------------------------ loading
  needs(g) {
    const o = g.o, L = g.L, who = new Set([g.scene.who, ...(o.cast || []), ...(o.foes || []), ...(o.allies || []), ...(o.follow || [])]);
    for (const a of g.actors) who.add(a.who);
    if (o.boss) who.add(o.boss);
    if (L.crowd) (L.crowdOf || CROWD).forEach(w => who.add(w));
    if (L.battle) { who.add(L.battle.a); who.add(L.battle.b); }
    for (const h of g.hazards) if (h.who) who.add(h.who);
    if (g.scene.id === 'holopit') who.add('gladstone');
    const kit = new Set(['shard']);
    for (const w of who) {
      if (carries(g, w)) kit.add('baby');
      for (const k of ['gun', 'melee']) for (const r of ['foe', 'me']) for (const m of Object.values(armsFor(g, w, r, k))) if (m) kit.add(m);
    }
    if (L.battle) kit.add('sword');
    if (g.mode === 'flight') { kit.add('ring'); if (g.veh.m) kit.add(g.veh.m); for (const [m] of g.veh.rocks || []) kit.add(m); if (g.veh.tow) kit.add('manta'); if (o.chase) kit.add(this.pursuer(g)); }
    if (g.hz === 'debris') kit.add(L.ceil ? 'cargo' : 'rock2');
    if (g.hz === 'chase') kit.add('cargo');
    if (g.hz === 'heat') { kit.add('acacia'); kit.add('rock2'); }
    if (g.hz === 'tesla') kit.add('rod');
    return { bodies: [...new Set([...who].map(w => CAST[w]?.body).filter(Boolean))], kit: [...kit] };
  }
  pursuer(g) { return { data: 'phage', squid: 'squid', mat: 'skimmer' }[g.o.vehicle] || 'skimmer'; }
  async preload(g) {
    const n = this.needs(g);
    await Promise.all([loadClips(), ...n.bodies.map(async b => { const d = await loadBody(b); if (!d.gone) this.B[b] = d; }), ...n.kit.map(async k => { this.K[k] = await model(k); })]);
  }
  // Builds the world for a game. Resolves false when superseded.
  async load(g, reuse = false) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    const pre = this.preload(g); pre.catch(() => {});
    this.clear();
    if (!(reuse && this.sc.root && this.sc.L === g.L && this.sc.dressed?.tier === tierKey())) { if (!await this.sc.build(g.L, alive)) return false; }
    await pre;
    if (!alive()) return false;
    for (const b of trimBodies(this.needs(g).bodies, this.R.q.detail ? T.bodiesKept : T.bodiesKeptLow)) delete this.B[b];
    this.setup(g);
    this.R.canvas.dataset.fx = this.features().join(' ');
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.extras) e.f.dispose();
    for (const p of this.peerFigs.values()) p.f?.dispose();
    this.figs.clear(); this.extras = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); this.R.scene.remove(this.root); this.root = null; }
    this.hero = this.craft = null; this.g = null; this.mood = ''; delete this.R.canvas.dataset.face; delete this.R.canvas.dataset.mood; this.contact.begin(); this.contact.end();
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  glow(color, i = 4) { return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: i, roughness: 0.35 }); }
  prop(name, s = 1, parent = this.root) { const o = instance(this.K[name]); o.scale.setScalar(s); parent.add(o); return o; }

  figure(who, extra = {}) {
    const d = CAST[who]; if (!d?.body || !this.B[d.body]) return null;
    const g = this.g, carry = carries(g, who) && !extra.gun && !extra.hand;
    const f = new Figure(this.B[d.body], { ...d, ...extra, carry, gun: extra.gun === 'rifle' });
    f.who = who;
    const hold = (m, side) => { const o = this.prop(m, 1, f.bone('hand' + side)); o.position.set(side === 'R' ? -0.08 : 0.08, -0.03, 0); o.rotation.z = Math.PI / 2; return o; };
    if (extra.hand) hold(extra.hand, 'R');
    if (extra.off === 'blade') hold('blade', 'L');
    if (extra.off === 'shield') { f.shield = this.prop('shield', 0.9, f.root); }
    if (extra.gun) { f.gun = this.prop(extra.gun, extra.gun === 'pistol' ? 1.3 : 1, f.root); }
    if (carry) { f.baby = this.prop('baby', 1, f.root); }
    this.root.add(f.root);
    return f;
  }

  setup(g) {
    this.g = g; const L = g.L, r = rng(L.seed + 7);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = this.shiftV = 0; this.snap = true; this.shot = null; this.boltT = 3; this.lightning = 0; this.nova = false; this.domeHit = 0;
    this.yaw = g.p.yaw; this.pitch = g.fighting ? 0.24 : 0.16; this.lookT = 9; this.fov = T.fovDeg;
    this.baseGain = this.R.post.grade.uGain.value.clone();
    if (g.mode === 'flight') this.setupFlight(g);
    else {
      this.hero = this.figure(g.scene.who, armsFor(g, g.scene.who, 'me'));
      for (const a of g.actors) this.figFor(a);
    }
    if (g.scene.id === 'holopit') { const h = L.extras.find(e => e.k === 'holo'); const f = this.figure('gladstone', { holo: true }); f.root.position.set(h.x, h.y, h.z); this.extras.push({ f, kind: 'holo', x: h.x, z: h.z }); }
    const budget = Math.max(0.3, this.R.q.density);
    if (L.crowd) for (let i = 0; i < Math.round(L.crowd * Math.min(1, budget)); i++) {
      let x, z, tries = 0;
      do {
        if (L.crowdAt) { const [cx, cz, w, d] = L.crowdAt; x = cx + (r() - 0.5) * w; z = cz + (r() - 0.5) * d; }
        else if (L.crowdRing) { const a = r() * 6.28; x = Math.cos(a) * L.crowdRing; z = Math.sin(a) * L.crowdRing; }
        else { const b = L.bounds; x = lerp(b.x0 + 1, b.x1 - 1, r()); z = lerp(b.z0 + 1, b.z1 - 1, r()); }
      } while (tries++ < 20 && (L.blocked(x, z, 0.8) || g.stops.some(s => Math.hypot(s.x - x, s.z - z) < 3) || Math.hypot(x - g.p.x, z - g.p.z) < 4 || (g.center && Math.hypot(x - g.center.x, z - g.center.z) < 6)));
      const f = this.figure(r.pick(L.crowdOf || CROWD), { idle: r.pick(['idle', 'idle2', 'idle3', 'stand', 'look', 'think']) });
      const roam = !L.crowdAt && !L.crowdRing;
      this.extras.push({ f, kind: 'crowd', x, z, hx: x, hz: z, tx: x, tz: z, yaw: roam ? r() * 6.28 : Math.atan2(-x, -z), wait: r() * 5, roam, speed: 0 });
    }
    if (L.battle) for (let i = 0; i < Math.round(L.battle.n * Math.min(1, budget)); i++) {
      const s = i % 2 ? 1 : -1, x = s * (25 + r() * 14), z = -20 + r() * 30;
      this.extras.push({ f: this.figure(L.battle.a, { hand: 'sword' }), kind: 'duel', x, z: z + 0.8, yaw: Math.PI, t: r() * 2 });
      this.extras.push({ f: this.figure(L.battle.b, { hand: 'sword' }), kind: 'duel', x, z: z - 0.8, yaw: 0, t: r() * 2 });
    }
    // journey dressing
    for (const h of g.hazards) {
      if (h.kind === 'tide') { const m = this.own(new THREE.SphereGeometry(h.r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial(L.id === 'dream' ? 0xff4020 : 0xa070ff, 0.6)); m.scale.y = 0.7; this.objs.set(h.id, m); }
      if (h.kind === 'press') this.objs.set(h.id, { f: this.figure(h.who) });
    }
    for (const s of g.shades || []) { const o = this.prop('acacia', 1.1); o.position.set(s.x + 2.5, s.y - 0.2, s.z); const k = this.prop('rock2', 1.3); k.position.set(s.x + 3.5, s.y - 0.3, s.z - 1.5); }
    for (const h of g.holds || []) { const m = this.own(new THREE.CylinderGeometry(0.07, 0.09, 8, 6), new THREE.MeshStandardMaterial({ color: 0x6a5a30, roughness: 1, emissive: 0x302000 })); m.position.set(h.x - 0.6, h.y + 4, h.z); }
    if (g.hz === 'tesla') for (let z = -30; z > -g.len; z -= 50) { const x = L.path.x(z) + 6.5, o = this.prop('rod'); o.position.set(x, L.ground(x, z), z); }
    if (L.path && g.mode !== 'explore' && g.mode !== 'investigate' && g.len) {
      const z = -g.len, x = L.path.x(z), m = this.own(new THREE.CylinderGeometry(1.2, 1.6, 14, 20, 1, true), beamMaterial(GOLD, 0.5)); m.position.set(x, L.ground(x, z) + 6, z); this.goal = m;
    } else this.goal = null;
    if (g.o.song === 'balalaika' && this.hero) {
      const b = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0xb07a40, roughness: 0.5 });
      const body = this.own(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 3).rotateX(Math.PI / 2), wood, b);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.04), wood); neck.userData.own = true; neck.position.y = 0.4; b.add(neck); body.rotation.z = Math.PI;
      b.position.set(-0.02, 1.12, 0.27); b.rotation.z = -1.05; b.scale.setScalar(0.85); this.hero.root.add(b);
    }
    // warm up particles so the first frame is alive
    this.place(0);
    for (let i = 0; i < 12; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time, this.focus); }
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (!f) { f = this.figure(a.who, a.role === 'foe' || a.role === 'ally' ? armsFor(this.g, a.who, a.role, a.kind) : {}); if (f) this.figs.set(a.id, f); }
    return f;
  }

  makeCraft(g, ghost) {
    const v = g.veh, root = new THREE.Group(); this.root.add(root);
    const c = { root, tilt: new THREE.Group() }; root.add(c.tilt);
    if (v.m) { c.m = this.prop(v.m, v.s, c.tilt); c.marks = this.K[v.m].marks || {}; }
    if (!ghost && g.L.env.sky === 'space') { // a soft key so dark hulls read against space
      const key = new THREE.PointLight(0xc8d8ff, v.cam * 6, v.cam * 3, 1.2); key.position.set(v.cam * 0.4, v.cam * 0.5, -v.cam * 0.3); root.add(key);
    }
    if (v.rider) {
      c.f = this.figure(g.scene.who, ghost ? { holo: true } : {}); c.tilt.add(c.f.root);
      if (v.rider === 'sit') c.f.root.position.set(0, -0.3, -0.3); else { c.f.root.position.set(0, -0.2, -1); c.f.root.rotation.x = 1.25; }
    }
    if (v.tow && !ghost) c.tow = [-1, 1].map(s => { const m = this.prop('manta', 0.8, root); m.position.set(s * 6, 0.2, 34 + s * 3); return m; });
    if (g.o.vehicle === 'tram' && !ghost) { const cab = this.own(new THREE.CylinderGeometry(0.05, 0.05, 1200, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.4 }), root); cab.position.y = 9.3 * v.s; cab.rotation.x = -Math.atan(g.F.climb || 0); }
    return c;
  }
  setupFlight(g) {
    this.craft = this.makeCraft(g);
    const v = g.veh, col = v.glow || GOLD;
    this.ringGeo = new THREE.TorusGeometry(1, 0.025, 8, 64);
    this.ringMat = this.glow(col, 3); this.ringDim = this.glow(col, 0.8);
    const disposables = [this.ringGeo, this.ringMat, this.ringDim];
    for (const r of g.rings) {
      const o = new THREE.Group(); o.position.set(r.x, r.y, r.z);
      const t = new THREE.Mesh(this.ringGeo, this.ringMat); t.scale.setScalar(r.r); o.add(t);
      const k = this.prop('ring', r.r / 5.6, o); o.userData = { t, k };
      if (g.F.path) { const a = g.lane(r.d + 5, r.ox, 0); o.rotation.y = Math.atan2(a.x - r.x, a.z - r.z); }
      if (g.F.surface) { o.position.y = 0.5; t.scale.set(r.r, r.r * 0.8, r.r); }
      this.root.add(o); this.objs.set(r.id, o);
    }
    for (const k of g.rocks) {
      const md = this.K[k.m], size = md.box.getSize(V3()), ctr = md.box.getCenter(V3());
      const o = new THREE.Group(); o.position.set(k.x, k.y, k.z); this.root.add(o);
      const m = this.prop(k.m, 1, o);
      if (g.F.surface) {
        const s = (k.r * 2.4) / Math.max(size.x, size.z), sink = (g.F.swell || 0) * 1.2;
        m.scale.set(s, s * (1 + sink / (size.y * s)), s); m.position.set(-ctr.x * s, k.m === 'log' ? -0.2 : -size.y * s * 0.35 - sink, -ctr.z * s);
        if (k.m === 'rock2') m.scale.y *= 1.3;
        o.rotation.y = k.spin;
      } else {
        const s = (k.r * 2.1) / Math.max(size.x, size.y, size.z);
        m.scale.setScalar(s); m.position.copy(ctr).multiplyScalar(-s);
        o.rotation.set(k.m === 'skimmer' || k.m === 'dropship' || k.m === 'hawk' ? 0 : k.spin, k.spin * 2, 0);
      }
      this.objs.set(k.id, o);
    }
    if (g.o.chase) {
      const name = this.pursuer(g); this.chasers = [0, 1].map(i => { const o = this.prop(name, name === 'squid' ? 0.4 : name === 'phage' ? 0.9 : 0.8); o.userData.i = i; return o; });
    } else this.chasers = [];
    this.lockGeo = new THREE.RingGeometry(0.95, 1, 48); this.lockMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.15, 0.08), side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
    disposables.push(this.lockGeo, this.lockMat);
    const holder = new THREE.Object3D(); holder.userData.own = holder.userData.ownMat = true; holder.geometry = { dispose: () => {} }; holder.material = { dispose: () => disposables.forEach(d => d.dispose()) }; this.root.add(holder);
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  muzzle(f, e) { if (f?.gun) return f.gun.localToWorld(V3(0, 0.04, f.o.gun ? 0.85 : 0.25)); return at(e); }

  handle(g, e) {
    const fx = this.fx, p = g.p, metal = g.arms === 'medieval' || g.arms === 'chrome' || g.arms === 'rifle';
    switch (e.type) {
      case 'swing': break;
      case 'hit': {
        const f = this.figs.get(e.f.id); f?.hit(e.how === 'shot' ? 0.5 : 1);
        const q = at(e), heavy = e.how === 'heavy';
        if (metal) { fx.burst(q, { n: heavy ? 22 : 10, color: g.arms === 'chrome' ? 0xc0d8ff : g.arms === 'rifle' ? 0x80c0ff : 0xffb060, speed: heavy ? 8 : 5, dir: { x: e.dx, z: e.dz } }); fx.glowAt(q, 0xffd0a0, heavy ? 0.7 : 0.35, 0.1, 2); }
        else { fx.puff(q, { n: 3, color: 0xc8b8a0, size: 0.3, a: 0.3, life: 0.5 }); fx.wave(q, 0xfff0d0, heavy ? 0.9 : 0.5, 0.15, 1); }
        if (!e.ally && e.how !== 'shot') this.shake(heavy ? 0.35 : 0.15);
        if (e.how === 'shot' && !e.ally) this.shake(0.05);
        break;
      }
      case 'kill': this.shake(e.f.boss ? 0.7 : g.arms === 'rifle' ? 0.15 : 0.3); fx.puff(at(e, -0.8), { n: 8, size: 0.8 }); if (g.arms === 'chrome') fx.wave(at(e), 0xc0d8ff, 2.2, 0.35, 1.6); break;
      case 'final': this.flash(0.25); break;
      case 'shot': {
        const src = e.ally ? this.figs.get(g.allies.find(a => a.x === e.x)?.id) : this.hero;
        const a = this.muzzle(src, e), b = V3(e.tx, e.ty, e.tz);
        fx.beam(a, b, e.ally ? 0x80ffa0 : 0x60c0ff, 0.035, 0.1, 6); fx.glowAt(a, 0x80c0ff, 0.22, 0.06, 3);
        if (!e.ally) this.R.flashLight(a, 0x60a0ff, 8, 10, 0.08);
        if (!e.hit) fx.burst(b, { n: 4 });
        break;
      }
      case 'burst': { const q = at(e); fx.beam(V3(e.fx, e.fy, e.fz), q, 0xffa040, 0.12, 0.25); fx.explode(q, 1); this.shake(0.45); break; }
      case 'foeShot': fx.glowAt(at(e.f, 1.4), RED, 0.35, 0.1, 3); break;
      case 'impact': fx.burst(at(e), { n: 8, color: 0xff6040 }); break;
      case 'slam': fx.puff(at(e, 0.2), { n: 14, size: 1.2, speed: e.r * 1.5 }); fx.wave(at(e, 0.3), 0xffa060, e.r * 1.5, 0.35, 2, true); this.shake(0.4); break;
      case 'hurt': this.hurtV = Math.min(1, 0.5 + e.n / 30); this.shake(0.45); this.hero?.hit(0.6); break;
      case 'roll': fx.puff(at(e, 0.1), { n: 4, size: 0.5, a: 0.25 }); break;
      case 'perfect': fx.wave(at(p, 0.2), 0xa0d0ff, 2.4, 0.4, 1.8, true); break;
      case 'shift': if (e.on) { fx.wave(at(p, 0.25), 0xffd080, 9, 0.6, 1.6, true); this.flash(0.1, 0xffd080); } break;
      case 'blink': fx.wave(at(e, 1.5), 0xff4030, 2, 0.3, 1.2); fx.burst(at(e, 1.5), { color: 0xff4030, n: 14 }); break;
      case 'rescue': case 'phase': this.shake(0.3); fx.wave(at(p, 0.2), GOLD, 3.5, 0.5, 1.6, true); break;
      case 'coreHit': this.domeHit = 1; fx.burst(at(e.f, 1.3), { color: 0x60b0ff, n: 10 }); break;
      case 'barrageEnd': for (let i = 0; i < 4; i++) fx.explode(V3(rnd(20), 1, rnd(20)), 1.5); this.shake(0.6); break;
      case 'pickup': fx.burst(at(e), { color: e.kind === 'heal' ? 0x60ff90 : GOLD, n: 14, speed: 3, grav: -1, life: 0.6 }); fx.wave(at(e), e.kind === 'heal' ? 0x60ff90 : GOLD, 1.5, 0.35); break;
      case 'visited': fx.burst(at(e.st, 1), { color: GOLD, n: 16, speed: 2.5, grav: -1.5, life: 0.9 }); break;
      case 'right': fx.burst(at(p, 1.5), { color: GOLD, n: 16, speed: 2.5, grav: 0 }); break;
      case 'rallied': fx.wave(at(p, g.veh ? 1 : 0.2), 0x80ffb0, g.veh ? g.veh.r * 3 : 3.5, 0.6, 3, !g.veh); fx.burst(at(p, 1), { color: 0x80ffb0, n: 20, speed: 3, grav: -2, life: 0.8 }); break;
      case 'shrike': this.flash(0.35, 0xff2010); this.shake(0.5); fx.wave(at(e, 1.6), RED, 4, 0.6, 1.2); this.revealT = 2.6; this.shownShrike = false; break;
      case 'strikeAt': {
        const q = at(e, 0.2), near = clamp(1 - dist2(e, p) / 20, 0.1, 1);
        if (e.hz === 'tesla') {
          let src = null, bd = 1e9; for (const t of g.L.teslas || []) { const d = dist2(t, e); if (d < bd) { bd = d; src = t; } }
          const a = src && bd < 70 ? V3(src.x, src.y + 24 * src.s, src.z) : V3(e.x + 5, e.y + 40, e.z);
          fx.bolt(a, q, 0x7080ff, 0.07, 0.4, 0.1);
          fx.glowAt(q, 0x8090ff, e.r * 0.8, 0.25, 2.5); fx.burst(q, { color: 0xa0b0ff, n: 24, speed: 9 }); fx.wave(q, 0x8090ff, e.r * 1.3, 0.35, 1.5, true);
          this.R.flashLight(at(e, 3), 0x8090ff, 30, 25, 0.3); this.flash(0.05 * near, 0x8090ff); this.shake(0.35 * near);
        } else { fx.explode(q, 0.6, e.hz === 'chase' ? 0xa080ff : 0xff8030); this.shake(0.4 * near); }
        break;
      }
      case 'tideHit': this.flash(0.2, 0x8060ff); break;
      case 'shove': case 'mobbed': fx.puff(at(e.h, 1), { n: 4 }); break;
      case 'zone': { this.flash(0.5, 0xc0d0ff); const z = g.L.zones[e.i]; U.uLeafTint.value.set(z.leaf); this.R.post.grade.uGain.value.set(...(z.tint || [1, 1, 1])); break; }
      case 'ring': fx.wave(at(e.g), g.veh.glow || GOLD, e.g.r * 1.6, 0.4); fx.burst(at(e.g), { color: g.veh.glow || GOLD, n: 20, speed: e.g.r * 2, size: e.g.r * 0.04, grav: 0, life: 0.6 }); break;
      case 'crash': fx.explode(at(p), Math.max(0.5, g.veh.r * 0.35)); this.shake(0.7); break;
      case 'salvo': { const q = at(e), c = this.chasers[e.l.id % 2]; const from = c ? c.position.clone() : V3(e.x, e.y + 10, e.z + 60); fx.beam(from, q, RED, g.veh.r * 0.15, 0.3, 6); fx.explode(q, Math.max(0.5, g.veh.r * 0.3), 0xff4030); this.shake(0.3); break; }
      case 'note': { const c = LANE_COLORS[e.n.lane]; fx.burst(at(p, 1.2), { color: c, n: e.perfect ? 12 : 6, speed: 1.8, grav: -1.2, life: 1, size: 0.04, i: 3 }); if (g.o.song === 'prelude' && e.n.i % 5 === 2) this.strike(); break; }
      case 'done': if (g.mode !== 'talk') fx.burst(at(p, 1.5), { color: GOLD, n: 30, speed: g.veh ? g.veh.r * 3 : 4, size: g.veh ? g.veh.r * 0.08 : 0.07, grav: 1, life: 1 }); break;
      case 'fail': if (g.veh) fx.explode(at(p), g.veh.r * 0.6); this.shake(0.6); break;
    }
  }
  strike() {
    const c = this.R.cam.position, d = this.R.cam.getWorldDirection(V3()); d.y = 0; d.normalize();
    const b = c.clone().addScaledVector(d, 220).add(V3(rnd(120), 0, rnd(60))); b.y = -40;
    this.fx.bolt(V3(b.x + rnd(30), 260, b.z), b, 0x9098ff, 0.9, 0.45, 0.12);
    this.lightning = 1; this.onCue?.('thunder');
  }

  // ------------------------------------------------------------------ per frame
  // `frame` asks for the main speaker of the line, to hold one shot through it.
  speaker(g, frame = false) {
    const b = g.line || g.bark; if (!b) return null;
    const c = g.talk ? clipOfTalk(g) : clipFor(b);
    let who = !c ? (g.talk?.reply ? g.scene.who : b.s) : c.who;
    if (c && g.voice?.c === c) {
      // the camera stays with the last character heard while the narrator fills in
      who = frame ? ([...c.turns].reverse().find(([at, w]) => w && at <= g.voice.t + 0.05) || c.turns.find(x => x[1]) || [0, ''])[1] : g.voice.who;
    }
    if (!who) return null;
    if (same(who, g.scene.who)) return g.p;
    let best = null, bd = 1e9;
    for (const a of g.actors) if (!a.hidden && same(a.who, who)) { const d = dist2(a, g.p); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  animate(f, a, dt, s) {
    f.root.position.set(a.x, a.y, a.z); f.root.rotation.y = a.yaw;
    f.update(dt, s);
    if (f.gun || f.shield || f.baby || s.hands) {
      f.root.updateMatrixWorld(true);
      const loc = n => f.root.worldToLocal(f.worldOf(n, V3()));
      if (s.hands) { const c = loc('chest2'); for (const [side, x, y, z] of s.hands) f.reach(side, x, c.y + y, c.z + z, side === 'L' ? 0.6 : -0.6, -1, -0.2); f.root.updateMatrixWorld(true); }
      if (f.gun) {
        f.gun.visible = a.act !== 'down' && a.act !== 'roll';
        const h = loc('handR'); f.gun.position.copy(h);
        if (f.o.gun) { const l = loc('handL'), d = l.sub(h); if (s.aim || d.length() < 0.15) f.gun.rotation.set(0, 0, 0); else { f.gun.rotation.set(clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.3, 0.7), Math.atan2(d.x, d.z), 0, 'YXZ'); } }
        else f.gun.rotation.set(s.aim ? 0 : 1.2, 0, 0);
      }
      if (f.shield) { f.shield.visible = a.act !== 'down'; const h = loc('handL'); f.shield.position.set(h.x + 0.05, h.y, h.z + 0.12); f.shield.rotation.y = 0.3; }
      if (f.baby) { // an infant cradled in both arms
        const c = loc('chest'); f.baby.visible = a.act !== 'down' && a.act !== 'roll';
        if (f.baby.visible) { f.reach('L', c.x + 0.13, c.y - 0.12, c.z + 0.27, 0.7, -1, -0.3); f.reach('R', c.x - 0.08, c.y - 0.17, c.z + 0.3, -0.7, -1, -0.3); }
        f.baby.position.set(c.x + 0.02, c.y - 0.06, c.z + 0.3); f.baby.rotation.set(0.5, 0.25, 0.25); f.baby.scale.setScalar(0.85);
      }
    }
  }

  place(dt) {
    const g = this.g, p = g.p, L = g.L, fx = this.fx, t = this.time;
    const spk = this.speaker(g), cam = this.R.cam.position, saying = spk && (!g.voice || g.voice.on) ? spk : null;
    const lookAt = (a, b) => (b && b !== a ? wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw) : 0);
    const frozen = g.stopT > 0 ? 0 : 1;
    const mouth = a => (g.voice ? (a === saying ? g.voice.mouth || 0 : 0) : undefined);
    // everyone in a conversation takes on something of its feeling
    const clip = g.voice?.c || (g.talk ? clipOfTalk(g) : clipFor(g.bark)), lead = spk || (g.talk ? this.speaker(g, true) : null);
    const mood = clip ? moodAt(clip.id, g.voice?.c ? g.voice.t : (g.talk?.t || 0)) : null;
    this.mood = lead && mood ? mood.emo : '';
    const act = (s, a, f) => {
      s.far = Math.hypot(a.x - cam.x, a.z - cam.z) > T.faceFarM;
      if (a === saying) s.tone = g.voice?.tone;
      if (a === lead) { s.mood = mood; s.feelK = a === saying ? 1 : 0.7; }
      else if (g.talk && mood) { s.mood = mood; s.feelK = T.hearFeelK; }
      s.hear = !!g.talk && a !== saying && !s.combat && !f.gun;
      s.still = !!f.baby;
      return s;
    };
    if (this.hero) {
      const s = { speed: p.speed, act: p.act, actT: p.actT, key: p.key, move: p.move, lead: p.lead, combat: g.fighting && g.arms !== 'rifle' && !g.done && !g.talk, aim: p.aimT > 0, talk: saying === p && !!g.talk, mouth: mouth(p), crouch: p.crouch || (g.hz === 'wind' && g.holding && g.gust.st === 'blow'), look: g.talk ? lookAt(p, spk) : 0 };
      if (g.mode === 'rhythm') {
        const k = p.act === 'play' ? Math.max(0, 1 - p.actT * 4) : 0;
        s.act = null;
        if (g.o.song === 'prelude') { s.clip = 'sit'; s.hands = [['L', 0.2, -0.36 + k * 0.04, 0.42], ['R', -0.18 - (p.key % 3) * 0.05, -0.36 + k * 0.05, 0.42]]; }
        else if (g.o.song === 'mud') { s.clip = 'work'; }
        else s.hands = [['L', 0.36, -0.02, 0.26], ['R', -0.04, -0.2 + Math.sin(t * 30) * 0.04 * k, 0.33]];;
      }
      if (g.failed && (g.mode === 'rhythm' || g.mode === 'stealth')) s.act = null;
      if (p.speed > 0.5 && Math.abs(wrap(Math.atan2(p.vx, p.vz) - p.yaw)) > 2) s.back = true;
      act(s, p, this.hero);
      const sh = g.talk && !this.cine && this.shot?.subj === p && this.shot.other ? this.shot : null;
      if (sh) { // cheat toward the lens
        const to = Math.atan2(sh.other.x - p.x, sh.other.z - p.z), tc = Math.atan2(sh.pos.x - p.x, sh.pos.z - p.z);
        s.look = 0;
        this.animate(this.hero, { ...p, yaw: to + wrap(tc - to) * 0.5 }, dt * frozen, s);
      } else this.animate(this.hero, p, dt * frozen, s);
      this.hero.root.visible = !this.hideHero;
      if (p.shift > 0 && p.speed > 2 && Math.random() < 0.6) fx.emit(p.x + rnd(0.3), p.y + 0.4 + Math.random() * 1.3, p.z + rnd(0.3), { color: 0xc0d8ff, i: 2, s0: 0.12, s1: 0, life: 0.5, a: 0.7 });
      if (p.speed > 6.5 && L.terrain && !L.walk && Math.random() < dt * 8) fx.puff(at(p, 0.1), { n: 1, size: 0.35, a: 0.18, life: 0.7 });
    }
    const wdt = dt * frozen * (p.shift > 0 ? T.shiftScale : 1);
    for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      let vis = !a.hidden;
      if (a.st === 'dead' && a.actT > 6) vis = false;
      f.root.visible = vis; if (!vis) continue;
      const s = { speed: a.speed, act: a.act, actT: a.actT, key: a.key, move: a.move, lead: a.lead, wind: a.wind, talk: saying === a, mouth: mouth(a), look: g.talk ? lookAt(a, spk || p) : 0 };
      if (a.role === 'foe' || a.role === 'ally') {
        s.combat = !f.gun && a.st !== 'dead' && !g.talk; s.aim = !!f.gun && !g.talk && (a.st === 'wind' || a.act === 'shoot' || a.role === 'ally');
        if (a.act === 'wind' && a.move2 === 'shoot') { s.act = null; }
        if (a.act === 'wind' && a.move2 === 'charge') { s.clip = 'lungeWind'; s.clipT = a.actT; }
        if (a.act === 'follow' && a.move2 === 'charge') { s.clip = 'lunge'; s.clipT = a.actT; }
        if (a.act === 'down') s.slow = !g.o.nonlethal && a.id % 2 === 0;
      }
      act(s, a, f);
      if (a.who === 'shrike') { s.hear = false; s.menace = this.revealT > 0 || s.combat ? 1 : 0; if (!a.act) s.combat = false; }
      if (a.role === 'listen' && g.o.song === 'mud') { s.clip = 'work'; }
      if (g.talk && this.shot?.subj === a && this.shot.other) { // cheat toward the lens
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.5, 8, dt || 1); s.look = 0;
        this.animate(f, { ...a, yaw: f.cheat }, dt, s);
      } else { f.cheat = undefined; this.animate(f, a, a.role === 'foe' ? wdt : dt * frozen, s); }
      if (a.role !== 'foe' && !g.talk && Math.hypot(a.x - cam.x, a.z - cam.z) < 1.3) f.root.visible = false;
      if (a.st === 'dead' && a.actT > 5) f.root.position.y -= (a.actT - 5) * 0.6;
      if (a.role === 'foe' && a.st === 'wind') {
        const u = clamp(a.stT / a.wind, 0, 1);
        if (a.move2 === 'slam') fx.decal('f' + a.id, a.tx, L.ground(a.tx, a.tz), a.tz, a.rad, u, RED);
        else if (a.move2 === 'charge') fx.decal('f' + a.id, a.x + Math.sin(a.yaw) * 4.5, a.y, a.z + Math.cos(a.yaw) * 4.5, 1.2, u, RED, 1, a.yaw, 9);
        else if (a.move2 === 'shoot') { const q = this.muzzle(f, { x: a.x, y: a.y + 1.4, z: a.z }); fx.glowAt(q, RED, 0.15 + u * 0.3, 0.05, 3); if (u > 0.5) fx.beam(q, at(p, 1.1), RED, 0.012, 0.03, 2); }
        else { fx.decal('f' + a.id, a.x, a.y, a.z, 1.1, u, 0xff7020); if (u < 0.3) fx.glowAt(at(a, f.height + 0.3), 0xff8030, 0.5, 0.05, 4); }
      }
      if (a.role === 'quarry' && g.hz === 'tail' && g.glance.st !== 'walk') fx.decal('q', a.x, a.y, a.z, T.sneakNearM, g.alert, g.glance.st === 'look' ? RED : 0xffa020);
      if (a.who === 'shrike' && Math.random() < dt * 6) fx.emit(a.x + rnd(0.5), a.y + Math.random() * 2.5, a.z + rnd(0.5), { color: RED, i: 3, s0: 0.05, s1: 0, vy: 0.5, life: 1 });
    }
    // bystanders
    for (const e of this.extras) {
      const f = e.f, far = Math.hypot(e.x - cam.x, e.z - cam.z) > 90; f.root.visible = !far; if (far) continue;
      if (e.kind === 'holo') { f.root.rotation.y = turn(f.root.rotation.y, Math.atan2(p.x - e.x, p.z - e.z), 2, dt); const on = g.voice ? g.voice.on && g.voice.who === 'gladstone' : g.line?.s === 'gladstone'; f.update(dt, { talk: on, mouth: g.voice ? (on ? g.voice.mouth || 0 : 0) : undefined, tone: on ? g.voice?.tone : null, mood: on ? mood : null }); continue; }
      if (e.kind === 'duel') { e.t += dt; const k = Math.floor(e.t / 1.1); this.animate(f, { x: e.x, y: L.ground(e.x, e.z), z: e.z, yaw: e.yaw }, dt, { combat: true, act: 'strike', move: k % 2 ? 'slash' : 'slash2', actT: e.t % 1.1, lead: 0.3, key: k, rate: 1 }); continue; }
      if (e.roam) {
        const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { e.speed = damp(e.speed, 0, 8, dt); e.wait -= dt; if (e.wait < 0) { e.wait = 3 + Math.random() * 6; const q = L.confine({ x: e.hx + rnd(6), z: e.hz + rnd(6) }, 0.6); let ok = true; for (let i = 1; i <= 6; i++) if (L.blocked(lerp(e.x, q.x, i / 6), lerp(e.z, q.z, i / 6), 0.4)) ok = false; if (ok) { e.tx = q.x; e.tz = q.z; } } }
        else { e.speed = damp(e.speed, 1.3, 4, dt); const st = Math.min(d, e.speed * dt); e.x += dx / d * st; e.z += dz / d * st; e.yaw = turn(e.yaw, Math.atan2(dx, dz), 5, dt); }
      }
      e.acc = (e.acc || 0) + dt; if (e.acc < 0.05 && dt > 0 && Math.hypot(e.x - cam.x, e.z - cam.z) > 30) continue;
      this.animate(f, { x: e.x, y: L.ground(e.x, e.z), z: e.z, yaw: e.yaw }, e.acc, { speed: e.speed, talk: !e.roam && (e.hx * 7 | 0) % 2 === 0, far: Math.hypot(e.x - cam.x, e.z - cam.z) > 12 }); e.acc = 0;
    }

    // markers and pickups
    const live = !g.done && !g.failed;
    if (!this.noMarks) {
      for (const st of g.stops) if (live && !g.talk && g.open(st)) {
        const c = g.mode === 'investigate' ? 0x60c8ff : GOLD;
        fx.decal('s' + st.i, st.x, st.y, st.z, 1.6, 0, c, 2);
        let m = this.objs.get('s' + st.i);
        if (!m) { m = this.own(new THREE.CylinderGeometry(0.25, 0.5, 7, 12, 1, true), beamMaterial(c, 0.5)); m.position.set(st.x, st.y + 3.5, st.z); this.objs.set('s' + st.i, m); }
        m.visible = !st.npc && !st.guided; m.material.uniforms.uA.value = 0.5 * clamp((dist2(st, p) - 2) / 8, 0, 1);
      }
    }
    for (const st of g.stops) { const m = this.objs.get('s' + st.i); if (m && (this.noMarks || !live || g.talk || !g.open(st))) m.visible = false; }
    for (const k of g.pickups) {
      let m = this.objs.get(k.id);
      if (k.got) { if (m) m.visible = false; continue; }
      if (!m) { if (k.kind === 'heal') { m = new THREE.Mesh(this.glowGeo, this.glow(0x50ff90, 3)); m.userData.ownMat = true; m.scale.setScalar(0.16); this.root.add(m); } else m = this.prop('shard', 1.1); this.objs.set(k.id, m); }
      m.visible = !this.noMarks; m.position.set(k.x, k.y + Math.sin(t * 2 + k.id) * 0.12, k.z); m.rotation.y = t * 1.8 + k.id;
      if (Math.random() < dt * 5) fx.emit(k.x + rnd(0.3), k.y + rnd(0.3), k.z + rnd(0.3), { color: k.kind === 'heal' ? 0x60ff90 : GOLD, i: 3, s0: 0.05, s1: 0, vy: 0.4, life: 0.8 });
    }
    // bolts
    if (dt > 0) for (const b of g.bolts) {
      const q = at(b), tail = V3(b.x - b.vx * 0.06, b.y - b.vy * 0.06, b.z - b.vz * 0.06);
      fx.beam(tail, q, 0xff4020, 0.06, 0.04, 6); fx.glowAt(q, 0xff5030, 0.25, 0.04, 3);
    }
    // hazards
    const seen = new Set();
    for (const h of g.hazards) {
      seen.add(h.id);
      if (h.kind === 'strike') {
        const u = clamp(h.t / h.warn, 0, 1);
        if (!h.hit) fx.decal('h' + h.id, h.x, h.y, h.z, h.r, u, g.hz === 'tesla' ? 0x8090ff : RED);
        if (g.hz !== 'tesla') {
          let m = this.objs.get(h.id); if (!m) { m = this.prop(g.hz === 'chase' || L.ceil ? 'cargo' : 'rock2', L.ceil || g.hz === 'chase' ? 1.2 : 0.9); this.objs.set(h.id, m); }
          const top = L.ceil || 22; m.position.set(h.x, h.y + top * (1 - u * u), h.z); m.rotation.set(u * 3, h.id, u * 2); m.visible = !h.hit;
        } else if (!h.hit && Math.random() < dt * 20) fx.emit(h.x + rnd(h.r * 0.7), h.y + 0.1, h.z + rnd(h.r * 0.7), { color: 0x90a0ff, i: 5, s0: 0.08, s1: 0, vy: 3, life: 0.4 });
      } else if (h.kind === 'tide') {
        const m = this.objs.get(h.id), y = L.ground(h.x, h.z); m.position.set(h.x, y - 0.1, h.z); m.rotation.y = t * 0.5;
        if (Math.abs(h.z - p.z) < 50) { fx.decal('h' + h.id, h.x, y, h.z, h.r, 0, L.id === 'dream' ? 0xff4020 : 0xa070ff, 2); if (Math.random() < dt * 8) fx.emit(h.x + rnd(h.r * 0.7), y + Math.random() * 1.5, h.z + rnd(h.r * 0.7), { color: 0xb090ff, i: 3, s0: 0.08, s1: 0, vy: -0.6, life: 1 }); }
      } else if (h.kind === 'press') {
        const f = this.objs.get(h.id).f, vis = Math.abs(h.z - p.z) < 70; f.root.visible = vis;
        if (vis) this.animate(f, { x: h.x, y: L.ground(h.x, h.z), z: h.z, yaw: h.yaw ?? 0 }, dt, { speed: h.moving ? 2.3 : 0, talk: !h.moving, act: h.cool > 1.6 ? 'hurt' : null, actT: 2 - h.cool });
      }
    }
    if (g.hz === 'debris' || g.hz === 'chase') for (const [id, m] of this.objs) if (typeof id === 'number' && !seen.has(id) && !g.pickups.some(k => k.id === id)) { this.root.remove(m); this.objs.delete(id); }
    for (const s of g.shades || []) fx.decal('sh' + s.z, s.x, s.y + 0.1, s.z, s.r, 0, 0x60c0ff, 2);
    for (const h of g.holds || []) fx.decal('ho' + h.z, h.x, h.y, h.z, h.r, 0, 0x80e0a0, 2);
    if (g.gust && g.gust.st !== 'calm') for (let i = 0; i < (g.gust.st === 'blow' ? 6 : 1.5) * this.fx.k; i++) fx.emit(p.x - 6, p.y + Math.random() * 4, p.z + rnd(10), { soft: true, k: 1, color: 0xc8a890, a: 0.25, vx: 16, vy: rnd(), s0: 0.4, s1: 1.4, life: 0.9 });
    if (this.goal) { this.goal.visible = !this.noMarks; if (!this.noMarks && live) { const q = this.goal.position; fx.decal('goal', q.x, q.y - 6, q.z, Math.min(3, L.path.w), 0, GOLD, 2); } }
    if (this.sc.dome && g.core) { this.domeHit = Math.max(0, this.domeHit - dt * 3); const u = this.sc.dome.material.uniforms; u.uA.value = 0.35 + this.domeHit * 0.6; u.uC.value.setHSL(0.58 * (g.core.hp / 100), 1, 0.6); }

    if (this.craft) this.placeFlight(g, dt);
    this.placePeers(g, dt);
    this.focus.set(p.x, p.y, p.z); U.uPlayer.value.copy(this.focus);
  }

  placeFlight(g, dt) {
    const c = this.craft, v = g.veh, p = g.p, t = this.time, fx = this.fx, F = g.F;
    let y = p.y, pitch = -g.fvy / g.steer * 0.35 - Math.atan(F.climb || 0), roll = -g.fvx / g.steer * (F.surface ? 0.12 : 0.6);
    if (F.surface) { const w = g.L.water?.wave || 0, wt = this.R.time; y += wave(p.x, p.z, wt) * w * 0.8; pitch = (wave(p.x, p.z + 4, wt) - wave(p.x, p.z - 4, wt)) * w * 0.06; roll += (wave(p.x - 3, p.z, wt) - wave(p.x + 3, p.z, wt)) * w * 0.06; }
    else y += Math.sin(t * 1.5) * v.r * 0.05;
    if (g.evade > 0 && !F.surface) roll += -g.evadeDir * Math.PI * 2 * smooth(1 - g.evade / T.evadeS);
    let yaw = Math.PI - g.fvx / g.steer * 0.25;
    if (F.path) yaw += Math.atan2(-(F.path(p.z - 10) - F.path(p.z)), 10);
    c.root.position.set(p.x, y, p.z); c.root.rotation.y = yaw;
    c.tilt.rotation.set(g.o.vehicle === 'tram' ? 0 : pitch, 0, g.o.vehicle === 'tram' ? roll * 0.3 : roll);
    c.root.visible = !(g.failed && g.endT > 0.1) && !this.hideHero;
    if (c.f) { c.f.update(dt, { clip: v.rider }); if (v.rider === 'sit') { c.f.reach('L', 0.28, 0.6, 0.3, 1, -0.5, -0.5); c.f.reach('R', -0.28, 0.6, 0.3, -1, -0.5, -0.5); } }
    if (c.tow) c.tow.forEach((m, i) => { m.position.y = 0.1 + Math.sin(t * 2 + i) * 0.2; m.rotation.z = Math.sin(t * 2 + i * 2) * 0.12; });
    const back = (c.marks?.engine ? -c.marks.engine[2] * v.s : v.r * 1.5);
    if (c.root.visible && dt > 0) {
      if (v.glow) { const q = V3(p.x, y, p.z + back), k = g.o.vehicle === 'mat' ? 0.35 : 1; fx.emit(q.x, q.y, q.z, { color: v.glow, i: 2.5, s0: v.r * k * (g.boosting ? 0.7 : 0.45), s1: v.r * k * 0.3, life: 0.05, vz: -g.speed }); fx.emit(q.x + rnd(v.r * 0.3 * k), q.y + rnd(v.r * 0.1), q.z, { color: v.glow, i: 1.5, s0: v.r * k * 0.12, s1: 0, life: 0.3, vz: -g.speed * 0.5, a: 0.6 }); }
      if (F.surface) for (let i = 0; i < 2 * fx.k; i++) fx.emit(p.x + rnd(v.r), y + 0.1, p.z + v.r * 3, { soft: true, k: 1, color: F.swell ? 0x8090a0 : 0xc0c8d0, a: 0.1, vx: rnd(3), vy: 0.5 + (F.swell ? 2 : 0), s0: v.r * 0.3, s1: v.r, life: 1.2 });
      if (c.marks?.stack && Math.random() < dt * 8) { const m = c.marks.stack; fx.emit(p.x - m[0] * v.s, y + m[1] * v.s, p.z - m[2] * v.s, { soft: true, k: 1, color: 0x403830, a: 0.35, vy: 3, s0: 0.6, s1: 3, life: 2.5 }); }
      if (F.reentry) for (let i = 0; i < 3 * fx.k * (0.3 + g.progress); i++) fx.emit(p.x + rnd(v.r), y + rnd(v.r), p.z - 4, { k: 2, color: 0xff7020, i: 3, s0: 1.5, s1: 3, vz: -g.speed * 0.6, life: 0.3, a: 0.6 });
      // streaks sell speed in empty space
      if (!F.surface && Math.random() < 0.8) fx.emit(p.x + rnd(v.cam * 1.2), y + rnd(v.cam * 0.7), p.z - v.cam * 4, { color: v.glow || 0xffffff, i: 1.2, s0: v.cam * 0.012, s1: v.cam * 0.012, life: 2.5, a: 0.5 });
    }
    let next = true; const far = Math.max(250, g.cruise * 7);
    for (const r of g.rings) {
      const o = this.objs.get(r.id), vis = !r.got && r.d > g.dist - 10 && r.d < g.dist + far && !this.noMarks; o.visible = vis;
      if (vis) { o.userData.t.material = next ? this.ringMat : this.ringDim; o.userData.k.rotation.z = t * (next ? 0.8 : 0.2); o.scale.setScalar(next ? 1 + Math.sin(t * 6) * 0.03 : 1); if (r.d > g.dist) next = false; }
    }
    for (const k of g.rocks) {
      const o = this.objs.get(k.id); o.visible = k.d > g.dist - 80 && k.d < g.dist + far * 1.6 && !(k.hit && !F.surface);
      if (o.visible && !F.surface) { if (k.m === 'hawk' || k.m === 'skimmer' || k.m === 'dropship') { o.rotation.y = Math.sin(k.spin) * 0.6; o.position.y = k.y + Math.sin(t * 2 + k.spin) * 0.8; } else { o.rotation.x += dt * 0.2; o.rotation.y += dt * 0.3; } }
    }
    for (const ch of this.chasers) { const i = ch.userData.i, s = i ? 1 : -1, d = v.cam; const D = Math.max(d, 22); ch.position.set(p.x + s * D * 0.9 + Math.sin(t * 0.7 + i) * D * 0.3, p.y + D * 0.3 + Math.sin(t + i * 2) * D * 0.1, p.z - D * (2.2 + i * 0.6) + Math.sin(t * 0.4 + i) * D * 0.4); ch.rotation.set(0, Math.PI, Math.sin(t + i) * 0.4); ch.visible = !g.done; }
    for (const l of g.locks) {
      let m = this.objs.get(l.id); seenLock.add(l.id);
      if (!m) { m = new THREE.Group(); const a = new THREE.Mesh(this.lockGeo, this.lockMat), b = new THREE.Mesh(this.lockGeo, this.lockMat); a.scale.setScalar(l.r); a.renderOrder = b.renderOrder = 30; m.add(a, b); this.root.add(m); this.objs.set(l.id, m); }
      const q = g.lane(g.dist, l.ox, l.oy); m.position.set(q.x, q.y, q.z); m.children[1].scale.setScalar(Math.max(0.05, l.r * (1 - l.t / l.warn)));
    }
    for (const [id, m] of this.objs) if (m.children[0]?.geometry === this.lockGeo && !seenLock.has(id)) { this.root.remove(m); this.objs.delete(id); }
    seenLock.clear();
    if (g.L.novaAt && g.progress > 0.55) {
      const n = g.L.novaAt, q = at(n);
      if (!this.nova) { this.nova = true; this.flash(0.8, 0xffe0c0); this.shake(0.5); fx.wave(q, 0xffd0a0, 900, 3, 4); fx.glowAt(q, 0xffffff, 500, 2, 8); this.onCue?.('nova'); }
      if (Math.random() < 0.5) fx.emit(q.x, q.y, q.z, { color: 0xffc090, i: 5, s0: 160, s1: 260, life: 0.8, a: 0.6 });
    }
  }

  placePeers(g, dt) {
    const live = new Set();
    for (const pr of this.peers) {
      if (g.mode === 'talk' || g.mode === 'rhythm') break;
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) {
        if (g.mode === 'flight') o = this.makeCraft(g, true);
        else {
          const who = PILGRIMS.filter(w => !same(w, g.scene.who))[pr.id % 6], body = CAST[who].body;
          if (!this.B[body]) { loadBody(body).then(b => { if (!b.gone) this.B[body] = b; }).catch(() => {}); continue; }
          if (carries(g, who) && !this.K.baby) { model('baby').then(m => { this.K.baby = m; }).catch(() => {}); continue; }
          o = { f: this.figure(who), t: 0, a: -1 };
        }
        this.peerFigs.set(pr.id, o);
      }
      if (g.mode === 'flight') { o.root.position.set(pr.x, pr.y, pr.z); o.root.rotation.y = Math.PI; o.f?.update(dt, { clip: g.veh.rider }); o.root.visible = Math.abs(pr.z - g.p.z) < 400; continue; }
      o.f.root.visible = true;
      if (o.a !== pr.a) { o.a = pr.a; o.t = 0; o.key = (o.key || 0) + 1; } o.t += dt;
      const act = { [ACT.strike]: 'strike', [ACT.roll]: 'roll', [ACT.down]: 'down' }[pr.a] || null;
      this.animate(o.f, { x: pr.x, y: g.L.ground(pr.x, pr.z), z: pr.z, yaw: pr.yaw, act }, dt, { speed: pr.speed, act, actT: o.t, key: o.key, move: 'cross', crouch: pr.a === ACT.crouch, talk: pr.a === ACT.talk });
      this.fx.decal('peer' + pr.id, pr.x, g.L.ground(pr.x, pr.z), pr.z, 0.7, 0, 0x60e0c0, 2);
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { o.f?.dispose(); if (o.root) this.root.remove(o.root); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.35, 1.1); this.lookT = 0; }

  // Keep the camera inside rooms and out of walls.
  clampCam(from, to) {
    const L = this.g.L;
    if (L.ceil) to.y = Math.min(to.y, L.ceil - 0.35);
    const inside = q => {
      if (L.roomSize) { const r = L.roomSize; return Math.abs(q.x) < r.w / 2 - 0.3 && Math.abs(q.z - r.cz) < r.d / 2 - 0.3; }
      if (L.circle && L.ceil) return Math.hypot(q.x, q.z) < L.circle + 0.3;
      if (L.ceil === 0) return q.z < L.bounds.z1 + 0.2 && q.x > L.bounds.x0 - 0.2 && q.x < L.bounds.x1 + 0.2; // deck cabins and rails
      return true;
    };
    const d = from.distanceTo(to), n = Math.ceil(d / 0.3), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !inside(q);
      if (!hit && q.y - from.y < 3) for (const s of L.solids) {
        if (s.r !== undefined ? s.r < (L.ceil === 0 ? 0.4 : 2) : Math.min(s.hw, s.hd) < 1.4 && Math.max(s.hw, s.hd) < 3) continue;
        const dx = q.x - s.x, dz = q.z - s.z;
        if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.3) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) { hit = true; break; }
      }
      if (hit) { to.lerpVectors(from, to, Math.max(0.12, (i - 1.5) / n)); break; }
    }
    if (!L.flight) { const gy = (L.walk || L.terrain || L.ceil ? L.ground(to.x, to.z) : -1e9) + 0.35; if (to.y < gy) to.y = gy; }
    return to;
  }

  // Whoever stands between the lens and the speaker of a framed shot steps out of it.
  clearShot(g) {
    const s = this.shot; if (!g.talk || this.cine || !s?.subj || g.mode === 'flight' || g.mode === 'rhythm') return;
    const c = s.pos, o = s.subj, vx = o.x - c.x, vz = o.z - c.z, l2 = vx * vx + vz * vz || 1, keep = o === g.p ? this.hero : this.figs.get(o.id);
    const one = f => {
      if (!f || f === keep || !f.root.visible) return;
      const a = f.root.position, u = ((a.x - c.x) * vx + (a.z - c.z) * vz) / l2;
      if (u > -0.2 && u < 0.85 && Math.hypot(c.x + vx * u - a.x, c.z + vz * u - a.z) < 0.45 + (1 - u) * 0.5) f.root.visible = false;
    };
    one(this.hero); for (const f of this.figs.values()) one(f);
    for (const e of this.extras) one(e.f); for (const q of this.peerFigs.values()) one(q.f);
  }

  // A framed shot of whoever is speaking.
  talkShot(g) {
    const p = g.p, spk = this.speaker(g, true), key = g.talk.i + (g.talk.reply ? 'r' : '') + (spk ? ':' + (spk.id ?? 'p') : '');
    if (this.shot?.key === key && this.shot.talk === g.talk) return this.shot;
    const L = g.L, i = g.talk.i;
    let subj = spk, other;
    const cast = g.actors.filter(a => !a.hidden && a.role !== 'shrike' && a.st !== 'dead');
    if (g.mode === 'talk' || g.script) other = subj === p ? cast[i % Math.max(1, cast.length)] : p;
    else other = subj === p ? (g.talk.at?.npc || g.guide || cast.find(a => dist2(a, p) < 6)) : p;
    const prev = this.shot;
    let pos, look, fov = 40, framed = false;
    const hOf = a => ((a === p ? this.hero : this.figs.get(a.id))?.height || 1.75);
    const portrait = this.w < this.h;
    if (g.shrike && !g.shrike.hidden && this.revealT > 0 && !this.shownShrike) {
      this.shownShrike = true; const s = g.shrike, d = V3(p.x - s.x, 0, p.z - s.z).normalize(), dist = Math.min(7, dist2(p, s) * 0.8 + 2);
      pos = at(s, 1.2).addScaledVector(d, Math.max(4, dist)).add(V3(d.z * 1.5, 0, -d.x * 1.5)); look = at(s, 2); fov = 50; subj = s; other = null;
    } else if (subj && other && i % 4 !== 3) {
      const face = Math.atan2(other.x - subj.x, other.z - subj.z), sgn = i % 2 ? 1 : -1;
      // close on the strongest lines, looser between them
      const clip = clipOfTalk(g), mood = clip && moodAt(clip.id, 0.5), ask = g.line?.q && !g.talk.reply, close = (mood?.k > 1 || i % 3 === 1) && !ask;
      const h = hOf(subj), dist = (close ? T.shotCloseM : T.shotMidM + (i % 2) * 0.3) * (portrait ? 1.1 : 1), eye = at(subj, h * 0.9);
      // try a few angles and keep the clearest line of sight
      let best = -1e9;
      for (const off of [0.4, -0.4, 0.7, -0.7, 0.15, -0.15]) for (const k of [1, 0.75]) {
        const a = face + off * sgn, want = at(subj, h * 0.95).add(V3(Math.sin(a) * dist * k, 0, Math.cos(a) * dist * k)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(off) * 2 - (k < 1 ? 0.6 : 0) - want.distanceTo(q) * 4;
        for (const o of [p, ...cast]) {
          if (o === subj) continue;
          const vx = q.x - subj.x, vz = q.z - subj.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - subj.x) * vx + (o.z - subj.z) * vz) / l2, 0, 1.3);
          const gap = Math.hypot(subj.x + vx * u - o.x, subj.z + vz * u - o.z); if (gap < 0.9) sc -= (0.9 - gap) * 6;
        }
        if (sc > best) { best = sc; pos = q; }
      }
      // the face sits in the upper third, clear of the words below; a wall behind the lens widens it
      const d = pos.distanceTo(eye), base = portrait ? 34 : 36;
      fov = Math.min(60, base * Math.max(1, T.shotCloseM * 0.85 / d));
      const span = 2 * d * Math.tan(fov * (portrait ? 1.3 : 1) * Math.PI / 360);
      look = at(subj, h - 0.14 - span * ((portrait ? 0.24 : 0.16) + (ask ? 0.08 : 0)));
    } else {
      const c = g.center || { x: (p.x + (g.talk.at?.x ?? p.x)) / 2, y: p.y, z: (p.z + (g.talk.at?.z ?? p.z)) / 2, r: 1.5 };
      const r = (c.r || 2) * (portrait ? 2.6 : 1.9) + 2.5;
      let a = g.mode === 'talk' ? 0.5 + i * 0.9 : this.yaw + Math.PI + 0.9 + (i % 3) * 0.5;
      if (L.vista) a = (i % 2 ? 0.5 : -0.5);
      if (g.mode === 'talk' && !cast.length) a = 0.35 + (i % 2) * -0.7;
      pos = V3(c.x + Math.sin(a) * r, c.y + 1.9 + (i % 2) * 0.5, c.z + Math.cos(a) * r); look = V3(c.x, c.y + (L.vista ? 3 : 1.2), c.z - (L.vista ? 6 : 0)); fov = 50;
      if (portrait && g.mode !== 'talk') { const who = spk || p, b = who.yaw + 0.5; pos = V3(who.x + Math.sin(b) * 4.5, who.y + 1.8, who.z + Math.cos(b) * 4.5); look = at(who, 0.9); this.clampCam(at(who, 1.5), pos); framed = true; }
      if (g.mode !== 'talk' && !subj && i % 2 === 0 && L.focus && !L.ceil && !portrait) { // establish the place on narration
        const f = at(L.focus), dir = f.clone().sub(at(p)).setY(0).normalize();
        pos = at(p, 2.2).addScaledVector(dir, -5).add(V3(dir.z * 1.5, 0, -dir.x * 1.5)); look = at(p, 2).addScaledVector(dir, 20); look.y = lerp(p.y + 2, f.y, 0.4);
      }
      subj = null;
    }
    const anchor = subj ? at(subj, 1.5) : V3(look.x, (g.center?.y ?? p.y) + 1.5, look.z);
    if (!subj && !framed && (g.mode === 'talk' || inside0(L))) this.clampCam(g.mode === 'talk' && !L.vista ? anchor : at(p, 1.6), pos);
    if (prev && prev.talk === g.talk && !subj && !prev.subj && i % 2) return Object.assign(prev, { key });
    this.shot = { key, talk: g.talk, pos, look, fov, subj, other, t: 0 };
    this.snap = true;
    return this.shot;
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = g.L;
    const portrait = this.w < this.h, wide = portrait ? 1.25 : 1;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = T.camFollowPerS, dof = 0, roll = 0, far = 0;
    this.lookT += dt; this.revealT = (this.revealT || 0) - dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (g.talk && g.mode !== 'flight' && g.mode !== 'rhythm') {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.08, s.t * 0.008) * this.opts.motion); look = s.look; fov = s.fov * (portrait ? 1.3 : 1); k = 6;
      if (s.subj) { dof = T.dofTalkK; this.dofAt = pos.distanceTo(look); }
      else if (!L.vista && this.R.q.dof) { dof = T.dofWideK; far = 1; this.dofAt = Math.max(8, pos.distanceTo(look) * 1.6); }
    } else if (g.mode === 'flight') {
      const v = g.veh, c = this.craft.root.position, d = v.cam * (portrait ? 1.5 : 1);
      const cx = g.lane(g.dist, g.fx * 0.8, g.fy * 0.8);
      const ahead = g.lane(g.dist + d * 2, g.fx, g.fy);
      pos = V3(cx.x, cx.y + v.up + (g.F.surface ? 1 : 0) + d * (g.F.climb || 0), cx.z + d);
      look = V3(lerp(c.x, ahead.x, 0.5), ahead.y + v.up * 0.3, ahead.z);
      if (this.snap || !this.fcam) this.fcam = pos.clone();
      this.fcam.x = damp(this.fcam.x, pos.x, 6, dt); this.fcam.y = damp(this.fcam.y, pos.y, 5, dt); this.fcam.z = pos.z; pos = this.fcam.clone();
      k = 1000; fov = (g.boosting || g.kick > 0 ? 68 : 60) * (portrait ? 1.25 : 1); roll = g.F.surface ? 0 : -g.fvx / g.steer * 0.06 * this.opts.motion;
      if (g.done) { pos.y += g.endT * 2; }
    } else if (g.mode === 'rhythm') {
      const a = (g.o.song === 'prelude' ? 2.3 : L.vista ? 0.9 : 0.5) + Math.sin(this.time * 0.12) * 0.3, r = portrait ? 6.5 : 4.6;
      pos = V3(p.x + Math.sin(a) * r, p.y + 1.7, p.z + Math.cos(a) * r); look = at(p, portrait ? 0.2 : 1.1);
      if (!portrait) look.add(V3(Math.cos(a) * 1.6, 0, -Math.sin(a) * 1.6)); // leave room for the lanes on the right
      k = 3; fov = 50 * wide;
      if (this.R.q.dof && !L.vista) { dof = T.dofRhythmK; far = 1; this.dofAt = r * 2.5; }
    } else {
      // follow camera
      const gun = g.fighting && g.arms === 'rifle';
      if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = turn(this.yaw, this.autoYaw, 5, dt);
      else if (this.lookT > T.camAutoDelayS && !gun) {
        if (L.path && p.speed > 1) this.yaw = turn(this.yaw, Math.atan2(L.path.x(p.z - 12) - p.x, -12), T.camAutoPerS, dt);
        else if (g.fighting) { const f = g.alive.reduce((b, e) => (!b || dist2(e, p) < dist2(b, p) ? e : b), null); if (f && dist2(f, p) > 1.5) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), T.camAutoPerS * 1.3, dt); }
        else if (p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.5, dt);
      }
      if (gun && this.assist && this.lookT > 0.6) { const f = g.target || g.pickTarget(this.yaw, 60); if (f) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), 2.5, dt); }
      const small = L.roomSize && L.roomSize.w < 16 || L.circle && L.ceil && L.circle < 12;
      const dist = (g.fighting ? T.camFightDistM : L.path && g.hz !== 'none' ? 5.2 : T.camDistM) * (small ? 0.8 : 1) * (portrait ? 1.3 : 1) * this.zoom;
      const h = (this.hero?.height || 1.75) * 0.88;
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = (gun ? 0.8 : g.fighting || L.path ? 0.2 : T.camShoulderM) * (portrait ? 0.5 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 18, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 18, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.25, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      k = 1000;
      // in play only the far distance softens, and never while aiming
      if (this.R.q.dof && !gun) { dof = T.dofPlayK; far = 1; this.dofAt = T.dofPlayFromM; }
      if (p.speed > 6.8 || p.shift > 0) fov += T.sprintFovDeg * this.opts.motion;
      if (this.hero) this.hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.9;
      if (g.done && g.endT > 0) this.yaw += dt * 0.15 * this.opts.motion;
    }
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; }
    this.cut = this.snap;
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, m = T.shakeM * s * (g.veh ? g.veh.cam / 8 : 1); cam.position.x += Math.sin(t * 1.1) * m; cam.position.y += Math.sin(t * 1.3 + 1) * m; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // held upright, raise the picture clear of the thumbs
    const lift = this.thumbs && portrait && !g.talk && !this.cine && g.mode !== 'rhythm' ? Math.round(this.h * T.camLiftFrac) : 0;
    if (lift !== (this.lift || 0) || (lift && (cam.view.fullWidth !== this.w || cam.view.fullHeight !== this.h))) {
      this.lift = lift;
      if (lift) cam.setViewOffset(this.w, this.h, 0, lift, this.w, this.h); else cam.clearViewOffset();
    }
    if (dof && this.dof < 0.02) this.dofFar = far;
    if (dof) this.dofFar = damp(this.dofFar, far, 8, dt);
    this.dof = damp(this.dof, dof, 8, dt);
  }

  groundShadows(g) {
    const C = this.contact, L = g.L, cam = this.R.cam.position, q = this.R.q;
    C.begin(); C.strength = q.ao ? 0.8 : 1;
    const one = f => {
      if (!f?.root.visible || f.o.holo) return;
      const p = f.root.position, d = Math.hypot(p.x - cam.x, p.z - cam.z);
      if (d < 45) C.figure(f, L, d < (q.detail ? 18 : 10));
    };
    if (g.mode !== 'flight') {
      one(this.hero);
      for (const f of this.figs.values()) one(f);
      for (const o of this.peerFigs.values()) one(o.f);
      for (const o of this.objs.values()) if (o.f) one(o.f);
      for (const e of this.extras) one(e.f);
    }
    C.end();
  }

  // While people talk, a soft light from beside the camera fills in faces the sun or lamps leave dark.
  lightFaces(g, dt) {
    const R = this.R, on = (g.talk || (this.cine && this.dof > 0.2)) && g.mode !== 'flight';
    let want = 0;
    if (on) {
      const d = R.cam.getWorldDirection(V3()), back = clamp(0.5 + 0.5 * (d.x * R.sunDir.x + d.z * R.sunDir.z), 0, 1);
      const sun = clamp(R.sun.intensity / 2.5, 0, 1), exp = R.post.grade.uExp.value || 1;
      want = T.faceKeyK * lerp(0.75, lerp(0.25, 1, back), sun) / Math.max(0.6, exp);
    }
    this.keyV = dt > 0 && this.keyV !== undefined && !this.cut ? damp(this.keyV, want, 6, dt) : want;
    faceLight.key.value.copy(R.sun.color).lerp(WHITE, 0.6).multiplyScalar(this.keyV);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    this.place(dt); this.camera(dt); this.clearShot(g);
    const R = this.R, G = R.post.grade;
    if (this.fx.storm && !g.L.ceil) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 5 + Math.random() * 7; this.strike(); } }
    this.lightning = Math.max(0, this.lightning - dt * 3);
    const fl = this.opts.flash;
    R.sky.u.uFlash.value = this.lightning * (0.6 + 0.4 * Math.sin(this.time * 60)) * fl;
    this.sc.update(dt, this.time, this.focus);
    this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    const low = g.p.hp < 30 && !g.done ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    const heat = g.heat > 70 ? (g.heat - 70) / 60 : 0;
    this.shiftV = damp(this.shiftV, g.p.shift > 0 ? 1 : g.perfectT > 0 || g.slowed ? 0.5 : 0, 8, dt);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    G.uFx.value.set(g.veh && (g.boosting || g.kick > 0) ? 0.05 * this.opts.motion : 0, Math.max(this.hurtV * 0.8, low, heat) * Math.max(0.3, fl), this.flashV * fl * 0.6, this.fade);
    G.uDof.value.set(this.dofAt, this.dof * this.opts.focus, this.dofFar);
    this.groundShadows(g);
    this.lightFaces(g, dt);
    R.render(dt, this.focus);
    this.report(g);
  }

  // What the cast is acting, and how far down the screen the framed face sits.
  report(g) {
    const d = this.R.canvas.dataset, s = g.talk && !this.cine && this.shot;
    let face = '';
    if (s?.subj && s.other) {
      const f = s.subj === g.p ? this.hero : this.figs.get(s.subj.id);
      if (f) { this.R.cam.updateMatrixWorld(); face = String(Math.round(this.project(s.subj.x, s.subj.y + f.height - 0.14, s.subj.z).y / this.h * 100)); }
    }
    const mood = g.mode === 'flight' ? '' : this.mood || '';
    if (d.mood !== mood) d.mood = mood;
    if (d.face !== face) d.face = face;
  }

  // Screen position of a world point, or null behind the camera.
  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
const seenLock = new Set(), WHITE = new THREE.Color(1, 0.97, 0.93);
const inside0 = L => !!(L.roomSize || L.ceil || L.ceil === 0);
