// beasts: creatures, robots and vehicles. Stub: stand-in bodies that satisfy the API.
import * as THREE from '../three.js';
import { registerMaterial } from '../core/engine.js';
import { clamp, damp } from '../core/util.js';
import { TUNING as T } from './tuning.js';

const PLANS = { quadruped: [0.5, 0.9, 1.4], biped: [0.6, 1.8, 0.5], octopod: [1.6, 0.6, 1.6], serpent: [0.3, 0.4, 3], vehicle: [2, 1.5, 4.4] };
const CLIPS = { idle: [2, true], walk: [1, true], run: [0.6, true], attack: [0.8, false, 0.4], hit: [0.4, false], death: [1.2, false], roar: [1.5, false] };

class Beast {
  constructor(sys, id, o = {}) {
    const size = PLANS[id] || PLANS.quadruped, k = o.height ? o.height / size[1] : o.scale || 1;
    this.sys = sys; this.id = id; this.o = o;
    this.info = { id, plan: PLANS[id] ? id : 'quadruped', size, clips: Object.keys(CLIPS), sockets: ['head', 'mouth', 'saddle'] };
    this.root = new THREE.Group(); this.root.name = id; this.root.scale.setScalar(k);
    this.height = size[1] * k; this.radius = Math.max(size[0], size[2]) * 0.5 * k;
    this.bounds = new THREE.Box3(new THREE.Vector3(-size[0] / 2, 0, -size[2] / 2), new THREE.Vector3(size[0] / 2, size[1], size[2] / 2));
    const mat = sys.engine.material('creature', { color: 0x8a7a68, roughness: 0.8, metalness: 0 });
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(size[1] * 0.25, Math.max(0.1, size[2] - size[1] * 0.5), 6, 12), mat);
    this.body.rotation.x = Math.PI / 2; this.body.position.y = size[1] * 0.6; this.body.castShadow = true;
    this.pivot = new THREE.Group(); this.pivot.add(this.body); this.root.add(this.pivot);
    this.bones = []; this._s = {};
    for (const [n, p] of Object.entries({ head: [0, 0.8, 0.45], mouth: [0, 0.7, 0.55], saddle: [0, 0.85, 0] })) {
      const s = new THREE.Object3D(); s.name = n; s.position.set(0, p[1] * size[1], p[2] * size[2]); this.pivot.add(s); this._s[n] = s;
    }
    this.sockets = Object.keys(this._s);
    this.state = { clip: 'idle', speed: 0, phase: 0, mode: 'ground', busy: false, dead: false, lod: 0 };
    this.params = {}; this._ev = {}; this._want = 0; this._flinch = 0; this._act = null; this.manual = !!o.manual;
    this.figure = null; this.vehicle = null;
  }
  play(name, o = {}) {
    const [d, loop, hit] = CLIPS[name] || CLIPS.attack; const duration = o.duration || (o.hitAt && hit ? o.hitAt / hit * d : d);
    let fin; const done = new Promise(r => (fin = r));
    this._act?.fin(false);
    this._act = { name, t: 0, duration, loop: o.loop ?? loop, fin, hit: hit ? hit / d * duration : null };
    this.state.clip = name; this.state.busy = !this._act.loop;
    return { name, duration, hit: this._act.hit, done, stop: () => this.stop() };
  }
  stop() { this._act?.fin(false); this._act = null; this.state.busy = false; this.state.clip = 'idle'; }
  move(speed, o = {}) { this._want = speed; if (o.mode) this.state.mode = o.mode; return this; }
  lookAt(t) { this._look = t; return this; }
  hit(o = {}) { this._flinch = o.strength ?? 1; return this; }
  die() { this.state.dead = true; return this.play('death', { hold: true }); }
  revive() { this.state.dead = false; this.stop(); return this; }
  set(k, v) { this.params[k] = v; return this; }
  on(e, fn) { (this._ev[e] ||= []).push(fn); return () => this._ev[e].splice(this._ev[e].indexOf(fn), 1); }
  socket(n) { return this._s[n] || null; }
  attach(n, obj) { (this.socket(n) || this.root).add(obj); return obj; }
  bone() { return null; }
  mount(r, o = {}) { const obj = r.root || r; this.attach(o.socket || 'saddle', obj); return { state: this.state, release: () => obj.removeFromParent() }; }
  follow() { return () => {}; }
  setLight(s) { this.light = s; }
  setLod(n) { this.state.lod = n; }
  get visible() { return this.root.visible; } set visible(v) { this.root.visible = v; }
  update(dt) { this.manual = true; this._step(dt); }
  _step(dt) {
    dt = Math.min(dt, T.maxStepSec); const s = this.state;
    s.speed = damp(s.speed, this._want, T.speedDampPerSec, dt); s.phase = (s.phase + dt * (0.5 + Math.abs(s.speed))) % 1;
    this._flinch = damp(this._flinch, 0, T.hitRecoverPerSec, dt);
    if (this._act) { const a = this._act; a.t += dt; if (!a.loop && a.t >= a.duration) { a.fin(true); if (!s.dead) this.stop(); } }
    this.pivot.position.y = Math.sin(s.phase * Math.PI * 2) * 0.02 * clamp(s.speed + 0.2);
    this.pivot.rotation.x = -this._flinch * 0.15; this.pivot.rotation.z = damp(this.pivot.rotation.z, s.dead ? 1.4 : 0, 5, dt);
  }
  dispose() { this.root.removeFromParent(); this.body.geometry.dispose(); this.body.material.dispose(); this.sys.live.delete(this); }
}

export async function install(engine, options = {}) {
  registerMaterial('gl', 'creature', p => {
    const m = new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff, map: p.map || null, normalMap: p.normalMap || null, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 });
    m.userData.kit = { set() {}, setLight() {}, dispose() { m.dispose(); } }; return m;
  });
  const live = new Set();
  const sys = { engine, live, update(dt) { if (options.autoUpdate !== false) for (const b of live) if (!b.manual) b._step(dt); }, setTier() {}, dispose() { for (const b of [...live]) b.dispose(); } };
  engine.add(sys);
  const api = {
    load: async () => {}, spawn(id, o) { const b = new Beast(sys, id, o); live.add(b); return b; },
    async create(id, o) { return api.spawn(id, o); },
    list: () => Object.keys(PLANS), has: id => id in PLANS, info: id => (PLANS[id] ? { id, plan: id, size: PLANS[id] } : null),
    trim() {}, stats: () => ({ live: live.size }), setTier() {}, dispose() { sys.dispose(); engine.remove(sys); },
  };
  engine.services.beasts = api; return api;
}
