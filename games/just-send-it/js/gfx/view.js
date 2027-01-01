// Draws a race: world, racers, helpers, effects and the camera.
import * as THREE from 'three';
import { T } from '../tuning.js';
import { CUP } from '../cup.js';
import { clamp, damp, lerp, smooth } from '../rng.js';
import { poseOf, nextChain, chainWindow } from '../sim.js';
import { gapAt } from '../course.js';
import { field } from '../race.js';
import { shared, toon, Kit } from './kit.js';
import { World } from './world.js';
import { THEMES, rocket, gantry } from './scenery.js';
import { Sky } from './sky.js';
import { Fx, SpeedLines, Trail } from './fx.js';
import { Things, blob, KICK, kickProfile } from './things.js';
import { Critter } from './critter.js';
import { helperMesh, mesh, RIDES, Iffy, geo } from './props.js';

export const QUALITY = {
  low: { name: 'low', ratio: 0.75, maxPx: 0.6e6, shadows: 0, density: 0.5, view: 240, fx: 0.5, aa: false },
  medium: { name: 'medium', ratio: 1.25, maxPx: 1.3e6, shadows: 1, density: 0.8, view: 320, fx: 0.8, aa: true },
  high: { name: 'high', ratio: 2, maxPx: 3.7e6, shadows: 2, density: 1, view: 400, fx: 1, aa: true },
};

const V = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Color();
// Height of the launch ramp under a point, matching the kicker model.
function kickHeight(course, s, x) {
  for (const g of course.gaps) {
    if (g.s - s > 12) break;
    const L = g.mega ? KICK.len * 1.3 : KICK.len, u = (s - (g.s - L)) / L;
    if (u > 0 && u <= 1.02 && Math.abs(x - g.kickX) < (g.kickHalf > 50 ? 6.8 : 2.5)) return kickProfile(Math.min(1, u)) * KICK.h * (g.mega ? 1.8 : 1);
  }
  return 0;
}
const OVERHEAD = new Set(['balloons', 'kite', 'pigeon']);
// Where each helper sits relative to the racer's feet.
const SIZE = { chair: 0.7, copier: 0.75, whale: 0.75, mattress: 0.85, rocketpig: 0.85, balloons: 0.85 };
const HOLD = { balloons: [0, 0, 0], kite: [0, -1.0, -1.5], pigeon: [0, -0.4, 0], chair: [0, -0.1, -0.3], ufo: [0, -0.1, 0], flamingo: [0, -0.2, 0.2] };

export class View {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.q = QUALITY[quality] ?? QUALITY.high;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = this.q.shadows > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#cdeeff', 80, 400);
    this.camera = new THREE.PerspectiveCamera(T.fovDeg, 16 / 9, 0.3, 1400);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1.5);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.2);
    this.sun.castShadow = this.q.shadows > 0;
    const sc = this.sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
    this.sun.shadow.mapSize.setScalar(this.q.shadows > 1 ? 2048 : 1024);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sky = new Sky(this.scene);
    this.fx = new Fx(this.scene, this.q.fx);
    this.lines = new SpeedLines(this.scene);
    this.trail = new Trail(this.scene, 22, 0.4);
    this.actors = new Map();
    this.helpers = [];
    this.settings = { shake: 1, flash: 1, motion: 1 };
    this.time = 0; this.trauma = 0; this.fovKick = 0; this.gloom = 0;
    this.cam = { x: 0, y: 0, s: 0, look: new THREE.Vector3(), pos: new THREE.Vector3(), fov: T.fovDeg, orbit: 0, init: false };
    this.mode = 'chase'; this.shot = null; this.focusS = 0;
    this.sunDir = new THREE.Vector3(-0.5, 0.6, -0.6);

    // Iffy rides along over the racer's shoulder; big Iffy guards the last leg.
    this.iffy = new Iffy(); this.iffy.root.visible = false; this.scene.add(this.iffy.root);
    this.iffyA = { show: 0, until: 0, size: 0.5 };
    this.boss = new Iffy(); this.boss.root.visible = false; this.boss.mood = 'angry'; this.scene.add(this.boss.root);
    this.bossFx = this.makeStorm(); this.boss.inner.add(this.bossFx);
    this.bossK = { hit: 0, dead: 0, show: 0 };

    // Ring that closes on the next helper.
    this.ring = new THREE.Group();
    const rm = (a, b, c, o) => new THREE.Mesh(new THREE.RingGeometry(a, b, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.ringIn = rm(1.55, 1.8, '#ffe14d', 0.95); this.ringOut = rm(1.68, 1.84, '#ffffff', 0.9); this.ringBg = rm(1.47, 1.88, '#2a1840', 0.4);
    for (const m of [this.ringBg, this.ringIn, this.ringOut]) { m.renderOrder = 20; this.ring.add(m); }
    this.ring.visible = false; this.scene.add(this.ring);
    this.resize();
  }

  makeStorm() {
    const g = new THREE.Group();
    const bolt = geo('stormbolt', k => { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.at(Math.cos(a) * 1.5, -1.1, Math.sin(a) * 0.5, 0, 1, 0, Math.cos(a) * 0.4); k.box('#ffe14d', 0, -0.3, 0, 0.16, 0.7, 0.1, 0, 0, 0.5); k.box('#ffe14d', 0.02, -0.85, 0, 0.16, 0.7, 0.1, 0, 0, -0.5); k.box('#ffe14d', 0, -1.4, 0, 0.14, 0.7, 0.1, 0, 0, 0.5); k.end(); } });
    this.bolts = new THREE.Mesh(bolt, new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(this.bolts);
    const papers = geo('stormpapers', k => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 2.3 + (i % 4) * 0.25; k.box(i % 5 ? '#ffffff' : '#ffe14d', Math.cos(a) * r, ((i % 7) - 3) * 0.35, Math.sin(a) * r, 0.34, 0.44, 0.02, i, a, i * 0.7); } });
    this.papers = new THREE.Mesh(papers, toon()); g.add(this.papers);
    return g;
  }

  setQuality(name) { // cheap part only; shadows and density apply on reload
    const q = QUALITY[name]; if (!q) return;
    this.q = { ...this.q, ratio: q.ratio, maxPx: q.maxPx, view: q.view, name: q.name };
    this.fx.budget = q.fx; if (this.world) this.world.q = { ...this.world.q, view: q.view };
    this.resize();
  }
  resize(w = innerWidth, h = innerHeight) {
    this.w = w; this.h = h;
    let ratio = Math.min(devicePixelRatio || 1, this.q.ratio);
    if (this.forceRatio) ratio = this.forceRatio; else if (w * h * ratio * ratio > this.q.maxPx) ratio = Math.sqrt(this.q.maxPx / (w * h));
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ race binding
  load(race) {
    this.clear();
    this.race = race; this.course = race.course;
    this.world = new World(this.scene, this.course, this.q);
    this.things = new Things(this);
    this.finale = this.makeFinale();
    this.cam.init = false; this.themeK = null; this.trauma = 0;
    this.bossK = { hit: 0, dead: race.boss.hp <= 0 ? 9 : 0, show: 0 };
    this.iffyA.show = 0; this.iffyA.until = 0;
    this.focusS = race.me.s;
    this.applyTheme(1, true);
    this.world.update(this.focusS, this.place(V, this.focusS, 0, 0), 0, 99);
  }
  clear() {
    if (!this.race) return;
    this.world.dispose(); this.things.dispose();
    for (const a of this.actors.values()) this.dropActor(a);
    this.actors.clear();
    for (const h of this.helpers) this.scene.remove(h.m);
    this.helpers = []; this.fx.clear(); this.trail.pts = [];
    this.scene.remove(this.finale); this.finale.traverse(o => o.geometry?.dispose());
    this.race = null;
  }
  makeFinale() {
    const k = new Kit(), s = this.course.length, p = this.course.path;
    const g = new THREE.Group(); g.position.set(p.x(s + 90), p.y(s + 90), -(s + 90));
    k.cyl('#f4f0ff', 0, 0.5, 0, 46, 1, 46, 1, 32); k.cyl('#ff4b6e', 0, 1.1, 0, 40, 0.4, 40, 1, 32); k.cyl('#ffe14d', 0, 1.35, 0, 30, 0.3, 30, 1, 32);
    k.at(0, 1.4, -8); rocket(k, 1.5); k.end();
    k.at(-15, 1, -10); gantry(k, 52, '#7c5cff'); k.end(); k.at(15, 1, -10); gantry(k, 52, '#7c5cff'); k.end();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.cyl('#ffffff', Math.cos(a) * 22, 4, Math.sin(a) * 22, 0.4, 8, 0.4, 1, 6); k.ball(['#ff4b6e', '#27c4f5', '#ffe14d', '#3ecf5a'][i % 4], Math.cos(a) * 22, 8.6, Math.sin(a) * 22, 2.4); }
    g.add(k.mesh()); this.scene.add(g);
    return g;
  }
  place(v, s, x, y) { const p = this.course.path; return v.set(p.x(s) + x, p.y(s) + y, -s); }

  actor(r) {
    let a = this.actors.get(r.id);
    if (a && a.skin !== r.skin) { this.dropActor(a); a = null; }
    if (!a) {
      const c = new Critter(r.skin ?? 0); c.size = 1.15;
      c.rig.mesh.castShadow = this.q.shadows > 0;
      const sh = blob(1.9);
      this.scene.add(c.root, sh);
      a = { r, c, sh, skin: r.skin, ride: null, pos: new THREE.Vector3(), pose: '', lift: 0 };
      this.actors.set(r.id, a);
    }
    a.r = r;
    return a;
  }
  dropActor(a) { this.scene.remove(a.c.root, a.sh); if (a.ride) this.scene.remove(a.ride); if (a.carry) this.scene.remove(a.carry); a.c.cape.geometry.dispose(); a.c.rig.mesh.skeleton.dispose(); }

  // ------------------------------------------------------------ helpers in flight
  helperKind(f, i) {
    if (f.grade === 'scrappy' || f.grade === 'late') return 'pigeon';
    const D = this.course.legs[f.gap.leg].district;
    return D.helpers[(f.gap.helper + i) % 4];
  }
  spawnHelper(kind, r, o = {}) {
    const m = helperMesh(kind); m.castShadow = false;
    const h = { kind, m, r, t: 0, life: o.life ?? 1.1, hold: o.hold ?? 0.45, off: HOLD[kind] ?? [0, -0.15, 0], pos: new THREE.Vector3(), vel: new THREE.Vector3(), ...o };
    const a = this.actors.get(r.id); if (a) h.pos.copy(a.pos);
    // Only one helper carries a racer at a time.
    for (const q of this.helpers) if (q.r === r && q.t < q.hold) { q.hold = q.t; q.life = Math.min(q.life, q.t + 0.5); }
    m.scale.setScalar(0.01); this.scene.add(m); this.helpers.push(h);
    return h;
  }
  updateHelpers(dt) {
    this.helpers = this.helpers.filter(h => {
      h.t += dt;
      const a = this.actors.get(h.r.id);
      if (h.t > h.life || !a) { this.scene.remove(h.m); return false; }
      const over = OVERHEAD.has(h.kind);
      if (h.t <= h.hold && (h.r.flight || h.r.remote)) { h.vel.subVectors(a.pos, h.pos).divideScalar(Math.max(dt, 1e-3)); if (h.t === dt) h.vel.set(0, 0, -20); h.pos.copy(a.pos); }
      else { if (h.hold > h.t - dt && !h.r.flight) h.life = Math.min(h.life, h.t + 0.4); h.pos.addScaledVector(h.vel, dt * 0.8); h.pos.y += (over ? 6 : -16) * dt * Math.min(1, (h.t - h.hold) * 3 + 0.2); }
      const inn = Math.min(1, h.t / 0.16), out = clamp((h.life - h.t) / 0.3, 0, 1);
      const pop = inn < 1 ? 0.3 + inn * 0.9 : 1 + 0.2 * Math.max(0, 1 - (h.t - 0.16) / 0.15);
      const big = (h.scale ?? 1) * (SIZE[h.kind] ?? 1);
      h.m.scale.setScalar(Math.max(0.01, pop * out * big));
      const rise = (1 - smooth(inn)) * (over ? 3 : -3);
      h.m.position.set(h.pos.x + h.off[0], h.pos.y + h.off[1] + rise, h.pos.z + h.off[2]);
      h.m.rotation.set(h.kind === 'chair' ? 0 : Math.sin(h.t * 9) * 0.05, h.kind === 'copier' || h.kind === 'satellite' ? 0.4 + Math.sin(h.t * 5) * 0.3 : h.kind === 'chair' ? -0.9 + Math.sin(h.t * 6) * 0.3 : (h.yaw ?? 0.5), Math.sin(h.t * 7) * 0.06);
      return true;
    });
  }

  // ------------------------------------------------------------ events → juice
  say(mood, dur = 2.2) { this.iffy.mood = mood; this.iffy.talk = Math.min(1.4, dur * 0.6); this.iffyA.until = this.time + dur; }
  shake(a) { if (T.feel.shake) this.trauma = Math.min(1, this.trauma + a); }

  onEvent(e) {
    if (!this.race) return;
    this.things.onEvent(e);
    const r = e.r, me = r === this.race.me, a = r && this.actors.get(r.id);
    if (e.type === 'go') { for (const q of this.actors.values()) { q.c.kick(3); this.fx.dust(q.pos, 5, { vz: 4 }); } this.fovKick = 6; return; }
    if (e.type === 'bossDown') { this.bossK.dead = 0.001; const p = this.boss.root.position; this.fx.burst(p, { n: 80, kind: 'paper', colors: ['#ffffff', '#ffe14d', '#c4c8e8'], speed: 30, up: 20, size: 2.2, life: 2.5, g: 10, spread: 8 }); this.fx.confetti(this.actors.get(this.race.me.id)?.pos ?? p, 80, -20); this.shake(0.5); return; }
    if (!a || !a.c.root.visible) return;
    const p = a.pos, c = a.c, fx = this.fx, vz = -(r.v ?? 0);
    const mid = W.set(p.x, p.y + 1.2, p.z).clone(), feet = W.set(p.x, p.y + 0.2, p.z).clone();
    if (!me) { // rivals get a quieter version
      if (e.type === 'launch' && r.flight && r.s - this.focusS > 12 && r.s - this.focusS < 60 && this.helpers.length < 3) this.spawnHelper(this.helperKind(r.flight, r.row ?? 0), r, { hold: r.flight.dur * 0.8, life: r.flight.dur, scale: 0.7 });
      if (e.type === 'chain') c.flip();
      if (e.type === 'land' && e.big) fx.dust(feet, 4);
      if (e.type === 'hit') c.flip(-1);
      return;
    }
    switch (e.type) {
      case 'hop': c.kick(4); fx.dust(feet, 4, { vz: vz * 0.5 }); break;
      case 'spark': fx.sparkle(mid, 2, { vz: vz * 0.9, size: 0.8, speed: 3, life: 0.3 }); break;
      case 'vault': case 'near': fx.sparkle(mid, 6, { color: '#7ff4ff', vz }); break;
      case 'send': {
        const top = e.grade === 'fearless', weak = e.grade === 'late' || e.grade === 'scrappy' || e.grade === 'waffled';
        c.kick(6); this.fovKick = top ? 9 : weak ? 2 : 5;
        if (!weak) { fx.ring(mid, { color: top ? '#ffd23f' : '#ffffff', size: top ? 7 : 5, vz }); fx.sparkle(mid, top ? 18 : 8, { vz, speed: 8, size: 1.1, colors: ['#ffd23f', '#ffffff', '#ff8a3d'] }); }
        fx.dust(feet, 8, { vz: vz * 0.4, speed: 5, size: 1.3 });
        if (e.kind === 'doors' && !weak) { const d = this.place(new THREE.Vector3(), e.thing.s, [-4.2, 0, 4.2][e.lane], 2.5); fx.confetti(d, 60, -14); fx.glow(d, { size: 9, life: 0.4 }); }
        break;
      }
      case 'launch': {
        const f = r.flight; if (!f) break;
        const first = f.chains[0], top = e.grade === 'fearless';
        // The first helper shows up to prove the universe was paying attention.
        const hold = first ? first.at : f.dur * 0.8;
        this.spawnHelper(this.helperKind(f, 3), r, { hold, life: hold + 0.5, scale: f.gap.mega ? 1.3 : 1 });
        c.kick(7); this.fovKick = top ? 10 : 6;
        fx.dust(feet, 10, { vz: -8, speed: 6, size: 1.5 });
        if (e.grade !== 'late') fx.ring(mid, { color: top ? '#ffd23f' : '#ffffff', size: 8, vz: -20 });
        if (f.gap.mega) { this.shake(0.35); fx.confetti(mid, 70, -25); } else if (top) this.shake(0.15);
        break;
      }
      case 'chain': {
        const f = r.flight, i = e.chain.i, nx = f.chains[i + 1];
        const hold = (nx ? nx.at : f.dur * 0.92) - f.t;
        this.spawnHelper(this.helperKind(f, e.chain.i), r, { hold, life: hold + 0.55, scale: f.gap.mega ? 1.3 : 1 });
        i % 2 ? c.spin() : c.flip(); c.kick(6);
        fx.ring(mid, { color: e.perfect ? '#ffd23f' : '#7ff4ff', size: 8, vz });
        fx.sparkle(mid, e.perfect ? 22 : 12, { vz, speed: 10, size: 1.3, life: 0.7, colors: ['#ffd23f', '#ff6fae', '#7ff4ff'] });
        this.fovKick = 7; this.shake(e.perfect ? 0.22 : 0.12);
        break;
      }
      case 'chainMiss': if (e.early) fx.dust(mid, 5, { color: '#c4c8e8', vz }); break;
      case 'flourish': c.spin(); break;
      case 'land':
        c.kick(e.big ? -7 : -3.5);
        fx.dust(feet, e.big ? 12 : 4, { speed: e.big ? 7 : 3, size: e.big ? 1.6 : 0.8, vz: vz * 0.5 });
        if (e.big) { fx.ring(feet, { flat: true, size: e.mega ? 12 : 7, color: '#fff0b0' }); this.shake(e.mega ? 0.45 : 0.2); if (e.mega) fx.confetti(mid, 60, vz * 0.8); }
        break;
      case 'smash': this.shake(e.thing.type === 'wall' ? 0.5 : 0.28); this.fovKick = 6; c.kick(-4); break;
      case 'plough': this.shake(0.25); fx.burst(this.place(new THREE.Vector3(), e.thing.s, e.thing.x || r.x, 1.5), { n: 16, vz: vz * 0.8, colors: ['#7c5cff', '#ff3d6e', '#ffffff'], size: 0.45 }); break;
      case 'hit': this.shake(0.6); c.kick(-7); if (e.kind !== 'stamp') c.flip(-1); fx.burst(mid, { n: 14, colors: ['#ff3d6e', '#ffffff', '#5b4a8a'], speed: 7, vz: vz * 0.5 }); fx.sparkle(mid, 8, { color: '#ff6a8a', vz: vz * 0.5 }); break;
      case 'bump': case 'trap': this.shake(0.25); fx.burst(mid, { n: 14, kind: 'paper', colors: ['#ffffff', '#d8c8ff'], vz: vz * 0.6, g: 6 }); break;
      case 'shield': fx.ring(mid, { color: '#7ff4ff', size: 5, vz }); break;
      case 'stall': fx.dust(feet, 8, { speed: 4, vz: -3 }); c.kick(-4); break;
      case 'fumble': if (r.flight) this.spawnHelper('pigeon', r, { hold: r.flight.dur, life: r.flight.dur + 0.3, scale: 1.2 }); break;
      case 'button': fx.confetti(mid, 110, vz * 0.9); fx.ring(feet, { flat: true, size: 14, color: '#ff4b6e', life: 0.6 }); for (let i = 0; i < 3; i++) fx.sparkle(W.set(p.x + (i - 1) * 6, p.y + 7, p.z - 25), 24, { speed: 12, size: 2.4, life: 1.1, colors: [['#ff4b6e', '#ffd23f', '#7ff4ff'][i], '#ffffff'] }); this.shake(0.3); break;
      case 'gold': fx.sparkle(mid, 30, { speed: 10, size: 1.5, vz, life: 0.8 }); fx.ring(mid, { color: '#ffc21a', size: 9, vz }); fx.glow(mid, { size: 8, vz }); break;
      case 'perk': case 'pad': fx.ring(mid, { color: e.type === 'pad' ? '#40ffc8' : '#b89aff', size: 7, vz }); fx.sparkle(mid, 16, { color: e.type === 'pad' ? '#40ffc8' : '#ffe14d', vz, speed: 7 }); this.fovKick = 6; break;
      case 'full': fx.ring(mid, { color: '#ff6fae', size: 14, vz, life: 0.6 }); fx.confetti(mid, 80, vz); this.fovKick = 12; this.shake(0.3); break;
      case 'bossHit': this.bossK.hit = 1; break;
      case 'train': case 'shove': case 'shoved': fx.sparkle(mid, 14, { color: '#7CF5c8', vz, speed: 7, size: 1.1 }); break;
      case 'dismount': fx.dust(feet, 8, { vz: vz * 0.6 }); c.flip(); break;
      case 'finish': fx.confetti(W.set(p.x, p.y + 4, p.z - 6), 140, -8); fx.confetti(W.set(p.x - 7, p.y + 2, p.z - 4), 50, -6); fx.confetti(W.set(p.x + 7, p.y + 2, p.z - 4), 50, -6); break;
    }
  }

  // ------------------------------------------------------------ frame
  applyTheme(dt, snap) {
    const s = this.focusS;
    // Blend across each mega gap.
    let i = 0, k = 0;
    for (let j = 0; j < this.course.legs.length - 1; j++) { const g = this.course.legs[j].megaAt; const u = (s - g - 10) / (CUP.megaM - 10); if (u >= 1) i = j + 1; else { if (u > 0) { i = j; k = smooth(u); } break; } }
    const A = THEMES[this.course.legs[i].district.id], B = THEMES[this.course.legs[Math.min(i + 1, CUP.legs - 1)].district.id];
    const key = i + k;
    const gloom = this.gloom;
    if (key === this.themeK && gloom === this.gloomK && !snap) return;
    this.themeK = key; this.gloomK = gloom;
    const mixc = (out, a, b) => out.set(a).lerp(C.set(b), k);
    const u = this.sky.u;
    mixc(u.uTop.value, A.sky[0], B.sky[0]); mixc(u.uMid.value, A.sky[1], B.sky[1]); mixc(u.uLow.value, A.sky[2], B.sky[2]);
    mixc(u.uSun.value, A.sun, B.sun); mixc(this.sun.color, A.sun, B.sun);
    mixc(this.scene.fog.color, A.fog, B.fog); mixc(this.hemi.color, A.hemi[0], B.hemi[0]); mixc(this.hemi.groundColor, A.hemi[1], B.hemi[1]);
    mixc(this.sky.cloudMat.color, A.cloud, B.cloud);
    if (gloom > 0) { this.scene.fog.color.lerp(C.set('#8a8aa8'), gloom); this.sky.cloudMat.color.lerp(C.set('#777799'), gloom); }
    u.uGloom.value = gloom; shared.uGloom.value = gloom * 0.8;
    this.hemi.intensity = lerp(A.hemi[2], B.hemi[2], k); this.sun.intensity = lerp(A.sunI, B.sunI, k) * (1 - gloom * 0.4);
    u.uDir.value.set(...A.sunDir).lerp(V.set(...B.sunDir), k).normalize();
    u.uStars.value = lerp(A === THEMES.mesa ? 1 : 0, B === THEMES.mesa ? 1 : 0, k);
    // Key light comes from behind the camera side so faces and fronts read.
    this.sunDir.set(Math.sign(u.uDir.value.x || 1) * 0.55, 0.85, 0.45).normalize();
    this.scene.fog.near = this.q.view * 0.3; this.scene.fog.far = this.q.view * 1.05;
  }

  frame(dt, realDt = dt) {
    if (!this.race) return;
    const race = this.race, me = race.me;
    this.time += dt; shared.uTime.value = this.time;
    const focus = this.focus ?? me;
    this.focusS = focus.s;

    // gloom while overthinking or running on empty
    const gl = this.mode !== 'chase' ? 0 : me.state === 'stall' && me.stall.counted ? 0.75 : me.vibes < T.vibesLow && !me.finished && race.t > 0 ? 0.4 : 0;
    this.gloom = Math.abs(gl - this.gloom) < 0.01 ? gl : damp(this.gloom, gl, 4, realDt);
    this.applyTheme(dt);
    this.scene.fog.near = this.q.view * 0.3; this.scene.fog.far = this.q.view * 1.05;

    const list = field(race);
    for (const r of list) this.drawActor(this.actor(r), r, dt);
    if (this.actors.size > list.length) for (const [id, a] of this.actors) if (!list.includes(a.r)) { this.dropActor(a); this.actors.delete(id); }
    this.updateHelpers(dt);
    this.updateCamera(dt, realDt, focus);
    this.things.update(dt, this.time);
    this.world.update(this.focusS, this.camera.position, this.time, this.budget ?? 1);
    this.finale.visible = this.focusS > this.course.length - 500;
    this.updateIffy(dt, realDt);
    this.updateRing();

    const a = this.actors.get(me.id);
    const fast = clamp((me.v - 25) / 12, 0, 1);
    if (a) {
      const on = (this.mode === 'chase' || !!this.shot) && !me.finished && (me.full > 0 || me.state === 'fly' || me.state === 'barge' || me.state === 'charge' || me.state === 'ride' || me.boost > 4);
      if (dt > 0) this.trail.update(W.set(a.pos.x, a.pos.y + 1.0, a.pos.z + 0.3), on, me.state === 'ride' ? '#40e0ff' : '#ffb040', me.full > 0, this.time);
      if (me.full > 0 && dt > 0 && Math.random() < 0.7) this.fx.sparkle(W.set(a.pos.x, a.pos.y + 1, a.pos.z), 1, { colors: [`hsl(${(this.time * 300) % 360},100%,60%)`], speed: 3, size: 1.1, vz: -me.v * 0.6 });
      if ((me.state === 'ride' || me.boost > 5) && me.state !== 'fly' && dt > 0 && Math.random() < 0.5) this.fx.dust(W.set(a.pos.x, a.pos.y + 0.2, a.pos.z + 0.8), 1, { size: 0.9, vz: -me.v * 0.3, life: 0.4 });
      if (me.state === 'run' && dt > 0 && Math.random() < dt * 8) this.fx.dust(W.set(a.pos.x, a.pos.y + 0.1, a.pos.z), 1, { size: 0.5, life: 0.35, speed: 1 });
    }
    this.lines.update(dt, this.camera, this.mode === 'chase' && !this.shot ? Math.max(fast, me.full > 0 ? 0.8 : 0, this.fovKick / 14) * this.settings.motion : 0, me.v, me.full > 0 ? '#ffd0f0' : '#ffffff');
    this.fx.update(dt, this.camera);

    // shadow frustum follows the action
    this.place(this.sun.target.position, this.focusS + 12, 0, 0);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 60);
    this.sky.update(this.camera, this.time);
    this.renderer.render(this.scene, this.camera);
  }

  drawActor(a, r, dt) {
    const race = this.race, me = r === race.me;
    const d = r.s - this.focusS;
    const vis = (me || (d > -25 && d < 220)) && !(this.hide && this.hide(r)) && !(r.remote && !r.ready);
    a.c.root.visible = vis; a.sh.visible = vis && !gapAt(this.course, r.s);
    if (a.ride) a.ride.visible = false;
    if (a.carry) a.carry.visible = false;
    // Before the gun, stagger the grid.
    const gridK = r.bot ? clamp(1 - race.t / 2.5, 0, 1) : 0;
    const back = r.bot ? -gridK * [3, 3, 6.5, 6.5, 10, 10, 13][r.row % 7] : 0; // rivals line up ahead so the grid reads on camera
    let y = r.y;
    // ride up the kicker
    let x = r.x;
    if (!me) x += this.yieldTo(a, r, d, dt);
    if (!r.flight && r.y < 2.5) y = r.y + kickHeight(this.course, r.s, r.x);
    if (r.flight) y = r.y + a.lift * Math.max(0, 1 - r.flight.t / 0.5); else a.lift = y - r.y;
    let pose = r.remote ? r.pose : race.t < 0 ? 'ready' : poseOf(r);
    if (r.finished) pose = r.v > 6 ? 'run' : 'cheer';
    if (a.forcePose) pose = a.forcePose;
    let extra = 0;
    if (pose === 'ride') {
      const kind = this.course.legs[clamp(Math.floor(r.s / CUP.legM), 0, 3)].district.ride;
      if (!a.ride || a.rideKind !== kind) { if (a.ride) this.scene.remove(a.ride); a.ride = mesh('ride' + kind, RIDES[kind]); a.rideKind = kind; a.ride.scale.setScalar(1.15); this.scene.add(a.ride); }
      a.ride.visible = vis; extra = 0.75 + Math.sin(this.time * 30) * 0.03;
      this.place(a.ride.position, r.s, x, y + Math.sin(this.time * 30) * 0.03); a.ride.rotation.set(0, -this.course.path.heading(r.s) - (r.vx ?? 0) * 0.02, 0);
    }
    if (r.remote && (pose === 'fly' || pose === 'soar' || pose === 'flop') && vis) {
      if (!a.carry || a.carryFor !== Math.floor(r.s / 150)) {
        if (a.carry) this.scene.remove(a.carry);
        const D = this.course.legs[clamp(Math.floor(r.s / CUP.legM), 0, 3)].district;
        a.carry = helperMesh(pose === 'flop' ? 'pigeon' : D.helpers[(r.seat ?? 0) % 4]); a.carryFor = Math.floor(r.s / 150); a.carry.scale.setScalar(0.8); this.scene.add(a.carry);
      }
      a.carry.visible = true; this.place(a.carry.position, r.s, x, y - 0.1);
    }
    this.place(a.pos, r.s - back, x, y + extra);
    if (!vis) return;
    const c = a.c;
    c.root.position.copy(a.pos);
    let yaw = -this.course.path.heading(r.s) * 0.8 - (r.vx ?? 0) * 0.025;
    if (pose === 'cheer' || pose === 'wave' || pose === 'idle' || pose === 'slump') yaw = a.faceYaw ?? Math.PI;
    if (this.mode === 'podium' && me) yaw = Math.PI + 0.1 + Math.sin(this.cam.orbit) * 0.6;
    a.yaw = a.yaw === undefined || !this.cam.init ? yaw : damp(a.yaw, yaw, pose === 'cheer' ? 5 : 12, dt);
    c.root.rotation.y = a.yaw;
    if (pose !== a.pose) { if (a.pose === 'ready' || pose === 'hop') c.kick(3); a.pose = pose; }
    // Rivals right in front of the lens shrink away.
    const cd = this.camera.position.distanceTo(a.pos);
    let vis01 = 1;
    if (!me && !this.shot && this.mode === 'chase') vis01 = Math.min(clamp((cd - 3) / 4, 0, 1), race.t > 0.5 ? clamp((d + 7) / 4, 0, 1) : 1);
    c.size = 1.15 * vis01;
    if (c.size < 0.05) c.root.visible = false;
    const blink = me && r.mercy > 0 && r.state === 'run' && this.settings.flash > 0 && Math.floor(r.mercy * 12) % 2 === 0 && r.mercy < T.mercySec;
    c.rig.mesh.visible = !blink; c.cape.visible = !blink;
    if (dt > 0 || !a.posed) { c.update(Math.max(dt, a.posed ? 0 : 0.016), pose, { speed: r.v, turn: clamp((r.vx ?? 0) / T.steerMps, -1, 1) }); a.posed = true; }
    this.place(a.sh.position, r.s - back, x, 0.06 + (a.lift > 0 && !r.flight ? a.lift : 0));
    const k = 2.0 * clamp(1 - y / 14, 0.35, 1); a.sh.scale.set(k, 1, k);
  }

  // Purely cosmetic: rivals sidestep so they never stand inside the player.
  yieldTo(a, r, d, dt) {
    const me = this.race.me, dx = r.x - me.x;
    let want = 0;
    if (Math.abs(d) < 5 && Math.abs(dx) < 1.8 && Math.abs(r.y - me.y) < 3 && this.mode === 'chase') {
      a.side ??= dx > 0.05 ? 1 : dx < -0.05 ? -1 : (r.row ?? r.seat ?? 0) % 2 ? 1 : -1;
      if (Math.abs(me.x + a.side * 1.8) > 6.5) a.side = -a.side;
      want = me.x + a.side * 1.8 - r.x;
    } else if (Math.abs(d) > 8) a.side = undefined;
    a.off = damp(a.off ?? 0, want, 6, dt);
    return a.off;
  }

  updateCamera(dt, rdt, f) {
    const cam = this.camera, c = this.cam, race = this.race, path = this.course.path;
    const a = this.actors.get(f.id), portrait = clamp(1.25 - this.w / this.h, 0, 0.8);
    if (this.shot) { this.shot(cam, this, a, dt); cam.updateMatrixWorld(); return; }
    const fy = f.y, flying = !!f.flight;
    if (this.mode === 'title' || this.mode === 'podium') {
      c.orbit += rdt * (this.mode === 'title' ? 0.12 : 0.25) * (0.3 + this.settings.motion * 0.7);
      const ang = this.mode === 'title' ? 0.95 + Math.sin(c.orbit) * 0.25 : 0.3 + Math.sin(c.orbit) * 0.7;
      const R = (this.mode === 'title' ? 6.4 : 8) * (1 + portrait * (this.mode === 'title' ? 0.9 : 1.3));
      const tx = a.pos.x, ty = a.pos.y, tz = a.pos.z;
      W.set(tx + Math.sin(ang) * R, ty + (this.mode === 'title' ? 1.3 : 2.2) + portrait, tz + Math.cos(ang) * R);
      if (this.mode === 'podium' && !c.snap) c.pos.lerp(W, 1 - Math.exp(-2.5 * rdt)); else c.pos.copy(W);
      c.snap = false;
      cam.position.copy(c.pos);
      const look = V.set(tx, ty + 1.25, tz);
      cam.lookAt(look);
      // Slide the subject off-centre to leave room for the menu.
      const off = this.offset ?? [0, 0];
      cam.setViewOffset(this.w, this.h, -off[0] * this.w, -off[1] * this.h, this.w, this.h);
      cam.fov = 45; cam.updateProjectionMatrix(); c.fov = 45;
      return;
    }
    if (cam.view?.enabled) cam.clearViewOffset();
    const stall = f.state === 'stall' ? 1 : 0;
    c.stall = damp(c.stall ?? 0, stall, stall ? 3 : 6, rdt);
    c.air = damp(c.air ?? 0, flying ? 1 : 0, flying ? 2.5 : 2, rdt);
    const mega = f.flight?.gap.mega ? 1 : 0; c.mega = damp(c.mega ?? 0, mega, 1.8, rdt);
    const back = (T.camBackM + c.air * 3.2 + c.mega * 3 - c.stall * 1.8) * (1 + portrait * 0.55);
    const up = (T.camUpM - c.air * 1.2 + c.mega * 1.0 - c.stall * 0.6) * (1 + portrait * 0.45);
    const ground = path.y(f.s);
    const ty = ground + fy * (flying || fy > 3 ? 0.92 : 0.25) + (a && !flying ? Math.max(0, a.lift) * 0.8 : 0);
    const tx = f.x * 0.62;
    if (!c.init) { c.x = tx; c.y = ty; c.init = true; c.fov = T.fovDeg; }
    c.x = damp(c.x, tx, T.camSideK, rdt); c.y = damp(c.y, ty, flying ? 9 : fy < 1 ? 5 : T.camFollowK, rdt);
    const cs = f.s - back;
    const pre = race.t < 0 ? smooth(clamp(-race.t / 3, 0, 1)) : 0; // sweep in during the countdown
    if (f.flight && !c.swingLock) { c.swingDir = f.x > 0.5 ? -1 : f.x < -0.5 ? 1 : (c.swingDir ?? 1) * -1; c.swingLock = true; } else if (!f.flight) c.swingLock = false;
    const swing = (c.swingDir ?? 1) * (c.air * 3.2 + c.mega * 3) * this.settings.motion * (1 - portrait);
    c.pos.set(path.x(cs) + c.x + c.stall * 2.2 + swing, Math.max(c.y, path.y(cs)) + up - pre * 1.8, -cs);
    if (pre > 0) { const ang = pre * 2.5; c.pos.x = path.x(f.s) + c.x + Math.sin(ang) * back; c.pos.z = -f.s + Math.cos(ang) * back; }
    const ahead = T.camLookM * (1 - c.stall * 0.8);
    const look = ahead * (1 - pre) * (1 - c.air * 0.45);
    c.look.set(path.x(f.s + look) + c.x * 0.9 + (f.x - c.x) * (0.3 + c.air * 0.5), lerp(path.y(f.s + look), c.y, 0.75 + c.air * 0.25) + 0.5 + c.air * 0.9 + c.stall * 0.8 - portrait * 1.5, -(f.s + look));
    cam.position.copy(c.pos);
    // trauma shake
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * rdt);
    const sh = this.trauma * this.trauma * this.settings.shake, n = this.time * 38;
    cam.position.x += Math.sin(n) * Math.sin(n * 0.37) * sh * T.shakeMaxM * 1.6; cam.position.y += Math.sin(n * 1.3 + 2) * sh * T.shakeMaxM;
    cam.lookAt(c.look);
    cam.rotateZ((Math.sin(n * 0.9) * sh * T.shakeMaxDeg + (-(f.vx ?? 0) / T.steerMps) * 1.6 * this.settings.motion - path.heading(f.s + 20) * 6 * this.settings.motion) * Math.PI / 180);
    this.fovKick = damp(this.fovKick, 0, 3.5, rdt);
    const sp = clamp((f.v - T.baseMps) / 14, 0, 1) * (T.feel.speedFov ? this.settings.motion : 0);
    const fov = T.fovDeg + (T.fovFastDeg - T.fovDeg) * sp + this.fovKick * this.settings.motion + portrait * 22 - c.stall * 8;
    c.fov = damp(c.fov, fov, this.fovKick > 3 ? 10 : T.fovK + 2, rdt);
    if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  updateIffy(dt, rdt) {
    const me = this.race.me, a = this.actors.get(me.id), I = this.iffyA;
    const stalled = me.state === 'stall' && me.stall?.counted;
    const want = a && !this.noIffy && this.mode === 'chase' && (stalled || this.time < I.until) && !me.finished ? 1 : 0;
    I.show = damp(I.show, want, want ? 9 : 6, rdt);
    this.iffy.root.visible = I.show > 0.03;
    if (this.iffy.root.visible && a) {
      if (stalled) this.iffy.mood = 'smug';
      const size = (stalled ? 0.62 + Math.min(0.3, me.st * 0.2) : 0.42) * I.show;
      const side = stalled || me.x > 2 ? -1 : 1; I.side = I.show < 0.1 ? side : damp(I.side ?? side, side, 3, rdt);
      const narrow = this.w < this.h ? 0.5 : 1;
      this.iffy.root.position.set(a.pos.x + (stalled ? 2.0 : 2.9) * I.side * narrow, a.pos.y + 3.4 + (1 - narrow), a.pos.z - (stalled ? 1.5 : 3));
      this.iffy.root.scale.setScalar(size);
      this.iffy.root.quaternion.copy(this.camera.quaternion);
      this.iffy.update(rdt, -I.side * 0.08);
    }
    // The boss
    const B = this.bossK, L = this.course.legs[CUP.legs - 1];
    const inLeg = this.focusS > L.s0 - 20 && (this.mode === 'chase' || !!this.forceBoss);
    if (B.dead > 0) B.dead += dt;
    const alive = this.race.boss.hp > 0 || (B.dead > 0 && B.dead < 0.5);
    B.show = damp(B.show, inLeg && alive ? 1 : 0, 2, rdt);
    this.boss.root.visible = B.show > 0.02 && !(B.dead > 0.5);
    if (this.boss.root.visible) {
      const g = L.megaAt + CUP.megaM * 0.86, s = Math.min(g, Math.max(this.focusS + 95, L.s0 + 150));
      // Bursting through on the final leap blows Iffy apart for this racer.
      if (!B.dead && this.race.me.s > g - 6) {
        B.dead = 0.3; const p = this.boss.root.position.clone();
        this.fx.dust(p, 26, { speed: 40, size: 16, life: 1.1, color: '#e4e4ff', up: 10 });
        this.fx.burst(p, { n: 60, kind: 'paper', colors: ['#ffffff', '#ffe14d', '#c4c8e8'], speed: 26, up: 16, size: 1.6, life: 1.8, g: 10, spread: 8, vz: -30, split: true });
        this.fx.ring(p, { size: 40, life: 0.6, color: '#ffe14d' }); this.shake(0.5);
      }
      const hp = this.race.boss.hp / this.race.boss.max;
      B.hit = Math.max(0, B.hit - dt * 3);
      const home = smooth((s - (g - 120)) / 120); // settle into the flight path
      this.place(this.boss.root.position, s, lerp(22 * Math.sin(this.time * 0.25 + 1), 0, home), lerp(24, 9, home));
      const sc = lerp(6 + hp * 3, 8 + hp * 3, home) * B.show * (1 + B.hit * 0.08) * (B.dead > 0 ? 1 + B.dead * 1.5 : 1);
      this.boss.root.scale.set(sc * (1 + B.hit * 0.1), sc * (1 - B.hit * 0.12), sc);
      this.boss.root.lookAt(this.camera.position);
      this.boss.mood = B.hit > 0.2 || B.dead ? 'shock' : 'angry';
      this.boss.update(dt);
      this.bolts.visible = this.settings.flash < 0.5 || Math.sin(this.time * 5) + Math.sin(this.time * 3.1) > 0.3;
      this.papers.rotation.y = this.time * 0.8;
    }
  }

  updateRing() {
    const me = this.race.me, f = me.flight, c = f && me.state === 'fly' ? nextChain(me) : null;
    this.ring.visible = false;
    if (!c || this.noRing) return;
    const w = chainWindow(me), d = c.at - f.t, lead = 0.75;
    if (d > lead) return;
    const a = this.actors.get(me.id); if (!a) return;
    this.ring.visible = true;
    this.ring.position.set(a.pos.x, a.pos.y + 1.2, a.pos.z);
    this.ring.quaternion.copy(this.camera.quaternion);
    const k = 1 + Math.max(0, d) / lead * 1.3;
    this.ringOut.scale.setScalar(k * (1 + Math.min(0, d) * 2));
    const good = d <= w.good;
    this.ringIn.material.color.set(Math.abs(d) <= w.perfect ? '#7CFFB0' : good ? '#ffe14d' : '#ff9a3d');
    this.ringIn.scale.setScalar(good ? 1.12 : 1);
  }

  // Screen position of a world point, for DOM labels.
  project(v, out = {}) {
    W.copy(v).project(this.camera);
    out.x = (W.x * 0.5 + 0.5) * this.w; out.y = (-W.y * 0.5 + 0.5) * this.h; out.on = W.z < 1 && W.z > -1 && Math.abs(W.x) < 1.1 && Math.abs(W.y) < 1.1;
    return out;
  }
}
