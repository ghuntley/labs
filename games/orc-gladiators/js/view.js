// Binds the simulation to actors, effects and the camera.
import * as THREE from 'three';
import { T, F } from './tuning.js';
import { CLASSES, COMMON, SKILLS, BUFFS, tierOf } from './data.js';
import { Actor, models } from './actor.js';
import { heroLook, LOOKS } from './looks.js';
import { ACTIONS } from './anim.js';
import { COL } from './fx.js';
import { Geo } from './geo.js';
import { patch } from './atmos.js';
import { propGeometry, skinMaterial } from './model.js';
import { moodForWave } from './sky.js';
import { WALL_R } from './world.js';
import { clamp, damp, wrap, turn, angleTo, dist, TAU, smooth } from './util.js';

const ABIL = Object.fromEntries([...CLASSES.flatMap(c => c.abilities), ...COMMON].map(a => [a.id, a]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V();
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const sc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

const SHOT = {
  arrow: { col: [1.6, 1.3, 0.9], mesh: true, w: 0.05 }, heavy: { col: [3, 2, 0.8], mesh: true, w: 0.12 }, venom: { col: COL.venom, mesh: true, w: 0.09 },
  bolt_x: { col: [2.4, 0.7, 0.4], mesh: true, w: 0.06 }, bolt: { col: COL.storm, size: 0.6, w: 0.2 }, spark: { col: COL.spirit, size: 0.28, w: 0.08 },
  spit: { col: COL.venom, size: 0.4, w: 0.12, arc: 1.2 }, holy: { col: COL.holy, size: 0.45, w: 0.13 }, web: { col: [1.6, 1.6, 1.5], size: 0.6, w: 0.18 },
};
const ZONE = { embers: [1.3, 0.35, 0.06], spring: [0.25, 1.0, 1.2], trap: [0.5, 1.1, 1.8], fire: [1.5, 0.32, 0.04], acid: [0.4, 1.0, 0.08] };
const LOOKC = { fire: COL.fire, acid: COL.venom, holy: COL.holy };
const AURA = { avatar: [2, 0.3, 0.1, 0.6], frenzy: [2, 0.1, 0.1, 0.6], roar: [2, 1.2, 0.3, 0.6], enrage: [2, 0.25, 0.1, 0.5], zeal: [2, 1.4, 0.4, 0.9], ward: [2, 1.6, 0.6, 1.6], frozen: [0.5, 1.1, 2.2, 1.8], ironskin: [1, 1.1, 1.4, 0.9], bulwark: [1.5, 0.9, 0.4, 0.6], ambush: [1, 0.4, 2, 0.9] };
const CASTC = { bolt: COL.storm, mend: COL.heal, pierce: [3, 2, 0.8] };

export function lookFor(u) {
  if (u.hero) return heroLook(CLASSES[u.cls].id, tierOf(u.weapon), tierOf(u.armorR), u.skin ?? u.id);
  return LOOKS[u.def.look || u.type] || LOOKS[u.def.model];
}

function totemGeo() {
  const g = new Geo(1);
  g.color(0.45, 0.3, 0.2).cyl(0, 0, 0, 0.28, 0.22, 1.9, 8, { lo: 0.6 });
  for (let i = 0; i < 3; i++) {
    const y = 0.25 + i * 0.55;
    g.color(...[[0.7, 0.2, 0.12], [0.15, 0.4, 0.7], [0.8, 0.6, 0.2]][i]).cyl(0, y, 0, 0.33, 0.33, 0.42, 8);
    g.color(0.9, 0.85, 0.7).box(0, y + 0.08, 0.32, 0.3, 0.08, 0.08, { bottom: true });
    g.color(0.1).box(0.12, y + 0.24, 0.31, 0.1, 0.07, 0.08).box(-0.12, y + 0.24, 0.31, 0.1, 0.07, 0.08);
  }
  for (const s of [-1, 1]) { g.push(s * 0.25, 1.6, 0, 0, 0, -s * 1.2); g.color(0.2, 0.5, 0.8).box(0, 0, 0, 0.4, 0.8, 0.06, { bottom: true }); g.pop(); g.color(0.9, 0.85, 0.7).tube([[s * 0.2, 1.8, 0], [s * 0.4, 2.0, 0.05], [s * 0.42, 2.3, 0.1]], t => 0.08 * (1 - t) + 0.01, 6); }
  return g.build();
}
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { _a.fromBufferAttribute(p, i); const k = 0.8 + 0.25 * Math.sin(_a.x * 5 + _a.y * 3) * Math.cos(_a.z * 4 + _a.x * 2); p.setXYZ(i, _a.x * k, _a.y * k * 0.85, _a.z * k); }
  g.computeVertexNormals(); return g;
}
function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class View {
  constructor(stage) {
    this.stage = stage; this.scene = stage.scene; this.fx = stage.fx; this.camera = stage.camera; this.world = stage.world;
    this.ents = new Map(); this.corpses = []; this.teles = new Map(); this.zones = new Map(); this.shots = []; this.links = []; this.extras = [];
    this.opts = { shake: 1, flash: 1, fov: true, blood: true, follow: true };
    this.cam = { yaw: Math.PI, pitch: T.camPitch, dist: T.camDistM, want: T.camDistM, pos: V(), look: V(), manual: 0, kick: 0, off: V(), snap: true };
    this.trauma = 0; this.excite = 0.2; this.cheer = 0; this.hurt = 0; this.slow = 0; this.time = 0; this.override = null; this.skyFlash = 0;
    this.sel = null; this.spot = null; this.frame = 0; this.cine = false;
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere();
    this.fx.extra = R => this.ribbons(R);
    this.totem = totemGeo(); this.totemMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    this.rock = rockGeo(); this.rockMat = patch(new THREE.MeshStandardMaterial({ color: 0x6a5a4c, roughness: 0.95, flatShading: true }));
    this.meteorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.6, 0.3) });
    this.blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: stage.q.shadow ? 0.45 : 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.st = {};
  }

  // ------------------------------------------------------------ set dressing
  dress() {
    if (this.dressed || !models.human || !models.orc || !models.arms) return;
    this.dressed = true;
    if (this.stage.q.detail) {
      // weathered bronze sentinels: the knight's own relief, recoloured
      const bronze = src => patch(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 0.55, metalness: 0.6 }), 'bronze', sh => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(vec3(0.16, 0.09, 0.04), vec3(0.75, 0.5, 0.25), smoothstep(0.0, 0.6, l)); }');
      });
      const b1 = [bronze(models.human), bronze(models.arms)];
      (this.world.statues || []).forEach((s, i) => {
        const a = new Actor({ ...LOOKS.warden, cape: 0, R: i % 2 ? 'hammer' : 'gsword', ws: i % 2 ? 0.72 : 1.1 }, 3.2);
        a.rig.mat.dispose(); a.rig.propMat.dispose(); a.rig.propMat = null;
        a.rig.mesh.material = a.rig.mat = b1[0]; a.u = null; b1[0].uniforms = { uA: { value: 1 } };
        for (const p of a.props) { p.material = b1[1]; p.castShadow = false; }
        a.root.position.set(s.x, s.y, s.z); a.yaw = s.ry; a.attach(this.scene);
        a.anim.play(i % 2 ? 'windup' : 'cheer'); a.anim.act.t = i % 2 ? 0.75 : 0.7; a.anim.blend = 1;
        for (let k = 0; k < 3; k++) a.update(0.03, {});
        a.rig.mesh.castShadow = false;
        this.extras.push(a);
      });
    }
    const m = this.world.merchant;
    const q = this.merchant = new Actor({ ...heroLook('fang', 0, 0, 4), R: null, L: null, style: 'caster', parts: ['body', 'head', 'loinF', 'loinB', 'hood', 'jerkin', 'shackleL', 'shackleR'], tint2: [0.5, 0.4, 0.15] }, 0.95);
    q.root.position.set(m.x, 0, m.z); q.yaw = Math.atan2(-m.x, -m.z); q.attach(this.scene);
    this.extras.push(q);
    // his stall
    const g = new Geo(1);
    g.color(0.5, 0.12, 0.08).box(0, 0, 0.6, 3.4, 0.03, 2.6); g.color(0.8, 0.6, 0.25).box(0, 0.005, 0.6, 3.0, 0.03, 0.12);
    g.color(0.4, 0.27, 0.16);
    for (const x of [-1.7, 1.7]) { g.cyl(x, 0, -0.9, 0.07, 0.06, 3.3, 6); g.cyl(x, 0, 1.3, 0.07, 0.06, 2.8, 6); }
    g.push(0, 3.05, 0.2, 0, 0.22); for (let i = 0; i < 6; i++) g.color(...(i % 2 ? [0.75, 0.62, 0.42] : [0.55, 0.13, 0.08])).box(-1.6 + i * 0.64, 0, 0, 0.64, 0.04, 2.9, { bottom: true }); g.pop();
    g.color(0.42, 0.28, 0.17).box(1.15, 0, 0.9, 0.9, 0.8, 0.6);
    [[0.9, [0.8, 0.1, 0.1]], [1.15, [0.1, 0.4, 0.9]], [1.4, [0.2, 0.7, 0.2]]].forEach(([x, c]) => { g.color(...c).lathe([[0.01, 0], [0.1, 0.05], [0.1, 0.14], [0.04, 0.22], [0.04, 0.3], [0.01, 0.3]], 8, 0, TAU, { x, y: 0.8, z: 0.9 }); });
    g.color(0.9, 0.7, 0.2).lathe([[0.2, 0], [0.12, 0.08], [0.01, 0.12]], 8, 0, TAU, { x: 1.15, y: 0.8, z: 1.08 });
    this.stall = new THREE.Mesh(g.build(), this.totemMat); this.stall.position.set(m.x, 0, m.z); this.stall.rotation.y = q.yaw; this.stall.castShadow = this.stall.receiveShadow = true; this.scene.add(this.stall);
  }
  dispose() { this.clear(); for (const a of this.extras) a.dispose(); this.extras = []; this.arrowMat?.dispose(); this.stall?.removeFromParent(); }

  clear() {
    for (const e of this.ents.values()) this.drop(e);
    for (const e of this.corpses) this.drop(e);
    this.ents.clear(); this.corpses = []; this.teles.clear(); this.zones.forEach(z => z.mesh?.removeFromParent()); this.zones.clear();
    for (const s of this.shots) s.mesh?.removeFromParent();
    for (const r of this.rocks || []) r.removeFromParent();
    this.rocks = []; this.shots = []; this.links = []; this.fx.clear(); this.sel = this.spot = null; this.selId = 0;
    this.trauma = 0; this.hurt = 0; this.slow = 0; this.cam.snap = true; this.cheer = 0;
    this.world.clearStains();
  }
  bind(game, snapMood = true) {
    this.clear(); this.game = game;
    this.cam.yaw = game.me.face; this.cam.pitch = T.camPitch;
    this.stage.setMood(moodForWave(game.sim.wave), snapMood);
  }
  drop(e) { e.a.dispose(); e.blob.removeFromParent(); e.gone = true; if (e.mark) this.fx.undecal(e.mark); }

  make(u) {
    const look = lookFor(u);
    if (!models[look.model] || !models.arms) return null;
    const a = new Actor(look, u.hero ? 1 : u.def.scale, { tint: u.def?.tint, cape: this.stage.q.capes });
    a.attach(this.scene); a.yaw = u.face;
    const blob = new THREE.Mesh(this.blobGeo, this.blobMat); blob.renderOrder = 2; this.scene.add(blob);
    const e = { u, a, blob, x: u.x, z: u.z, y: 0, sp: 0, tier: u.hero ? tierOf(u.weapon) * 3 + tierOf(u.armorR) : 0, acc: 0, deadT: 0, arc: null, castId: null, emit: 0, born: this.time, idle: rnd(4, 12) };
    a.root.position.set(u.x, 0, u.z);
    a.update(0.016, {});
    this.ents.set(u.id, e);
    return e;
  }
  ent(id) { return this.ents.get(id) || (this.game.sim.byId.get(id) && !this.game.sim.byId.get(id).dead ? this.make(this.game.sim.byId.get(id)) : null); }
  at(e, name = 'chest', out = V()) { e.a.root.updateMatrixWorld(); return e.a.point(name, out); }
  mid(e, out = V()) { return out.set(e.x, e.y + e.a.height * 0.55, e.z); }

  shake(v, x, z) {
    if (x !== undefined) { const d = Math.hypot(x - this.cam.look.x, z - this.cam.look.z); v *= clamp(1.3 - d / 22, 0, 1); }
    this.trauma = Math.min(1, this.trauma + v);
  }
  play(e, name, o) { return e.a.anim.play(name, o); }
  has(e, name) { return !e.a.look.style || !!ACTIONS[e.a.look.style + '.' + name]; }
  trail(e, col, dur = 0.28, side = 'R') {
    const w = e.a.held[side]; if (!w) return;
    const top = w.geometry.boundingBox.max.y;
    this.fx.trail(o => e.gone ? null : w.localToWorld(o.set(0, top * 0.45, 0)), o => w.localToWorld(o.set(0, top * 1.02, 0.1)), col, dur, 0.18);
  }
  flash(e, c, k = 1) { if (F.hitFlash && this.opts.flash > 0) e.a.hitFlash(c[0], c[1], c[2], k * this.opts.flash); }
  stop(e, ms) { if (F.hitStop) e.a.freeze = Math.max(e.a.freeze, ms / 1000); }

  // ------------------------------------------------------------ events
  handle(events) {
    const g = this.game, me = g.me.id, fx = this.fx;
    for (const ev of events) {
      const s = ev.s ? this.ent(ev.s) : null, d = ev.d ? this.ent(ev.d) : null, mine = ev.s === me;
      switch (ev.e) {
        case 'act': if (s) this.onAct(s, d, ev, mine); break;
        case 'castStart': if (s) { this.play(s, s.u.cls === 2 ? 'aim' : 'cast', { dur: (s.u.cast?.dur || 1) * 0.9 }); s.castId = ev.k; s.castT = this.time; } break;
        case 'castStop': if (s) { s.a.anim.stop(); s.castId = null; } break;
        case 'swing': if (s) this.onSwing(s); break;
        case 'shot': if (s && d) this.shoot(s, d, ev.k, ev.t); break;
        case 'hit': if (d) this.onHit(s, d, ev, mine, ev.d === me); break;
        case 'heal': if (d && ev.n > d.u.maxHp * 0.05) { fx.motes(d.x, 0.2, d.z, COL.heal, 10, 0.8, 2.2); } break;
        case 'mend': if (d) { fx.pillar(d.x, d.z, sc(COL.heal, 0.5), 5, 0.9, 0.6); fx.wave(d.x, d.z, 2.5, sc(COL.heal, 0.6), 0.5); fx.motes(d.x, 0, d.z, COL.heal, 24, 1, 3); if (s && s !== d) fx.streak(this.at(s, 'tip'), this.mid(d), sc(COL.heal, 0.6), 0.2, 0.35); } break;
        case 'miss': if (d && ev.d === me) fx.smoke(d.x, 1, d.z, 3, { col: [0.3, 0.28, 0.35], size: 0.7, life: 0.5 }); break;
        case 'die': { const e = d || this.ents.get(ev.d); if (e) this.onDie(s, e, ev, mine); break; }
        case 'spawn': if (d && !d.u.hero) { if (d.u.team === 0) { fx.burst(d.x, 1, d.z, COL.spirit, 20, 4, 0.3); fx.wave(d.x, d.z, 3, sc(COL.spirit, 0.6)); } else if (Math.hypot(d.x, d.z) < 26) { fx.smoke(d.x, 0.3, d.z, 8, { sp: 3, size: 1.2 }); fx.debris(d.x, d.z, 6); } } break;
        case 'chain': {
          let from = ev.k === 'storm' ? null : s && this.at(s, 'tip');
          for (const id of ev.ids || []) {
            const e = this.ent(id); if (!e) continue;
            const to = this.mid(e);
            fx.bolt(from || V(to.x + 2, 18, to.z), to, COL.storm, { w: 0.16, life: 0.4 });
            fx.glow(to.x, to.y, to.z, COL.storm, 1.5, 0.3, 0.6 * fx.flashK); fx.sparks(to.x, to.y, to.z, COL.storm, 10, 8);
            from = to;
          }
          if (from) fx.light(from.x, from.y + 1, from.z, COL.storm, 50, 0.35);
          if (mine) this.shake(0.2);
          break;
        }
        case 'beam': if (s) {
          const a = this.at(s, 'chest'); a.y += 0.2; const b = V(ev.x, a.y, ev.z);
          fx.streak(a, b, [3, 2, 0.9], 0.35, 0.45); fx.streak(a, b, COL.white, 0.1, 0.25); fx.glow(a.x, a.y, a.z, [3, 2, 0.9], 1.6, 0.2, fx.flashK);
          for (let i = 1; i < 12; i++) { _a.lerpVectors(a, b, i / 12); fx.burst(_a.x, _a.y, _a.z, [2.5, 1.6, 0.6], 2, 1.5, 0.15, 0.5); }
          if (mine) this.shake(0.18);
        } break;
        case 'impact': this.onImpact(s, ev, mine); break;
        case 'warp': if (s) {
          if (ev.k === 'blink') { if (!mine || g.pilot) { s.x = ev.x; s.z = ev.z; s.a.yaw = s.u.face; } fx.smoke(ev.x, 0.5, ev.z, 8, { col: [0.12, 0.08, 0.18], size: 1, sp: 2, life: 0.7, a: 0.7 }); fx.burst(ev.x, 1.2, ev.z, COL.shadow, 14, 3, 0.25, 0.5); }
          else { s.arc = { t: 0, dur: ev.t, kind: ev.k }; if (ev.k === 'roll' && (!mine || g.pilot)) s.a.yaw = Math.atan2(ev.x - s.x, ev.z - s.z); if (mine) this.cam.kick = 1; }
        } break;
        case 'kicked': if (d) { const p = this.mid(d); fx.burst(p.x, p.y + 0.5, p.z, COL.gold, 26, 7, 0.3, 0.6); fx.glow(p.x, p.y, p.z, COL.gold, 3, 0.3, 0.8 * fx.flashK, 5); fx.wave(d.x, d.z, 4, sc(COL.gold, 0.6)); d.a.anim.stop(); d.a.anim.hit(1.4); d.castId = null; this.cheer = Math.max(this.cheer, 0.6); if (mine) { this.shake(0.3); this.stop(d, T.hitStopHeavyMs); } } break;
        case 'rebirth': if (d) { fx.pillar(d.x, d.z, sc(COL.gold, 0.6), 14, 1.4, 1.2); fx.wave(d.x, d.z, 5, sc(COL.gold, 0.6), 0.7); fx.motes(d.x, 0, d.z, COL.gold, 40, 1.2, 4, 1.4); fx.light(d.x, 2, d.z, COL.gold, 40, 0.8); } break;
        case 'scroll': if (s) {
          if (ev.k === 'thunder') { fx.wave(s.x, s.z, 14, sc(COL.storm, 0.6), 0.6); this.skyFlash = 1; for (const f of g.sim.foesNear(s, 14).slice(0, 6)) { fx.bolt(V(f.x + rnd(-3, 3), 30, f.z + rnd(-3, 3)), V(f.x, 0.5, f.z), sc(COL.storm, 0.7), { w: 0.18, life: 0.5, j: 1.5 }); fx.sparks(f.x, 0.5, f.z, COL.storm, 10, 10); } fx.light(s.x, 5, s.z, COL.storm, 90, 0.5); this.shake(0.5, s.x, s.z); }
          else { const c = ev.k === 'rebirth' ? COL.gold : [1.5, 1.8, 2.5]; fx.wave(s.x, s.z, 12, sc(c, 0.6), 0.8); for (const o of this.ents.values()) if (o.u.hero) fx.motes(o.x, 0, o.z, c, 20, 1, 3); }
        } break;
        case 'level': for (const o of this.ents.values()) if (o.u.hero && !o.u.dead) { fx.pillar(o.x, o.z, sc(COL.gold, 0.55), 12, 1.3, 1.4); fx.wave(o.x, o.z, 4, sc(COL.gold, 0.6), 0.8); fx.motes(o.x, 0, o.z, COL.gold, 36, 1.1, 4, 1.6, 0.14); if (o.u.id === me) fx.light(o.x, 3, o.z, COL.gold, 40, 1); } break;
        case 'roar': this.cheer = 1.5; for (const o of this.ents.values()) if (o.u.hero && !o.u.dead) { fx.wave(o.x, o.z, 5, sc(COL.gold, 0.6), 0.7); fx.burst(o.x, 1.5, o.z, COL.gold, 20, 5, 0.25); } this.coins(120); this.shake(0.25); break;
        case 'streak': this.cheer = Math.max(this.cheer, 0.7); break;
        case 'dodge': if (mine && ev.p) { fx.wave(g.me.x, g.me.z, 3.5, [0.5, 1.6, 1.1], 0.4); fx.burst(g.me.x, 1.2, g.me.z, [0.8, 2.5, 1.6], 16, 4, 0.2, 0.5); this.cheer = Math.max(this.cheer, 0.5); } break;
        case 'buy': if (s && mine) { fx.sparks(s.x, 1.4, s.z, COL.gold, 20, 6); fx.wave(s.x, s.z, 2.5, sc(COL.gold, 0.5)); } break;
        case 'boon': case 'talent': if (s && mine) { fx.motes(s.x, 0, s.z, COL.gold, 30, 1, 3); fx.wave(s.x, s.z, 3, sc(COL.gold, 0.5)); } break;
        case 'wave': this.cheer = 0.8; this.stage.setMood(moodForWave(ev.n)); break;
        case 'clear': this.cheer = 1.4; this.coins(60 + (3 - ev.g) * 30); for (const o of this.ents.values()) if (o.u.hero) fx.after(rnd(0.3, 0.8), () => { if (!o.gone && !o.u.moving && !o.u.dead) this.play(o, 'cheer'); }); fx.after(4, () => this.world.clearStains(0.6)); this.stage.setMood(moodForWave(Math.min(11, ev.n + 1))); break;
        case 'end': if (ev.won) { this.cheer = 3; this.coins(300); this.stage.setMood('dawn'); for (const o of this.ents.values()) if (o.u.hero) fx.after(1 + rnd(0, 0.6), () => { if (!o.gone) this.play(o, 'cheer', { dur: 3 }); }); } break;
        case 'boss': if (d) { fx.after(Math.min(3.2, 17 / (d.u.def.speed * 1.2)), () => { if (d.gone || d.u.cast || d.u.dead) return; this.play(d, 'roar', { dur: 1.4 }); fx.wave(d.x, d.z, 14, [1.5, 0.5, 0.2], 0.9); fx.ringDust(d.x, d.z, 6, 24); this.shake(0.5); }); this.cheer = 1.2; } break;
        case 'phase': if (d) { if (!d.u.cast) this.play(d, 'roar', { dur: 1.2 }); const c = ev.n === 3 ? COL.holy : COL.rage; fx.wave(d.x, d.z, 16, sc(c, 0.5), 0.9); fx.burst(d.x, d.a.height * 0.6, d.z, sc(c, 0.7), 36, 9, 0.3, 0.9); fx.light(d.x, 4, d.z, c, 80, 0.8); this.shake(0.5); this.cheer = 1; if (ev.n === 3) fx.pillar(d.x, d.z, sc(COL.holy, 0.6), 40, 4, 1.5); } break;
        case 'windup': if (s) this.onWindup(s, ev); break;
        case 'unleash': if (s) this.onUnleash(s, d, ev); break;
        case 'blast': this.onBlast(ev); break;
        case 'jump': if (s) fx.smoke(s.x, 0.1, s.z, 3, { size: 0.5, life: 0.6, a: 0.35 }); break;
        case 'land': if (s) { fx.smoke(s.x, 0.1, s.z, 5, { size: 0.6, life: 0.7, a: 0.4, sp: 2.5 }); s.a.anim.land = 1; } break;
        case 'emote': if (s && !s.a.anim.busy) this.play(s, ev.k === 1 ? 'roar' : 'cheer'); break;
      }
    }
  }

  coins(n) {
    for (let i = this.fx.n(n); i > 0; i--) {
      const a = rnd(0, TAU), r = rnd(27, 31), sp = rnd(4, 12);
      this.fx.add.add(Math.sin(a) * r, rnd(9, 14), Math.cos(a) * r, -Math.sin(a) * sp, rnd(2, 8), -Math.cos(a) * sp, rnd(1.5, 2.6), 0.09, 0.09, 3, 2, 0.5, 1, i % 3 ? 7 : 5, 0.2, 9);
    }
  }

  onAct(s, d, ev, mine) {
    const a = s.u.kit?.[ev.slot] || ABIL[ev.k]; if (!a) return;
    const fx = this.fx, x = s.x, z = s.z;
    let name = a.anim;
    if (s.castId === a.id || (a.cast && this.has(s, 'loose'))) name = 'loose';
    else if (name === 'cast' && this.has(s, 'loose')) name = 'thrust';
    s.castId = null;
    if (d && d !== s && (!mine || this.game.pilot) && a.kind !== 'leap') s.a.yaw = angleTo(s, d);
    const yaw = mine && !this.game.pilot ? s.u.face : s.a.yaw;
    if (mine && !this.game.pilot && a.kind !== 'roll') s.a.yaw = yaw;
    const lead = name === 'shoot' ? 0.8 : name === 'roar' || name === 'skyward' ? 0.5 : name === 'spin' ? 0.3 : 0.72;
    this.play(s, name, { lead, dur: name === 'charge' ? 0.5 : undefined });
    s.actT = this.time;
    const fxw = Math.sin(yaw), fzw = Math.cos(yaw);
    switch (a.id) {
      case 'hew': this.trail(s, [2.2, 0.9, 0.4]); break;
      case 'cleave': this.trail(s, [3, 0.8, 0.3], 0.35); fx.decal({ shape: 'cone', x, z, a: yaw, r: a.radius + 0.5, arc: a.arc * Math.PI / 180, kind: 6, col: [1.2, 0.35, 0.1], life: 0.3, anim: true });
        for (let i = -3; i <= 3; i++) { const b = yaw + i * 0.35; fx.smoke(x + Math.sin(b) * 3.5, 0.2, z + Math.cos(b) * 3.5, 1, { size: 0.8, life: 0.7, a: 0.35 }); }
        if (mine) this.shake(0.15); break;
      case 'rush': fx.smoke(x, 0.2, z, 8, { sp: 3, size: 0.9 }); break;
      case 'bellow': fx.wave(x, z, a.radius, [2, 0.6, 0.2], 0.6); fx.after(0.15, () => fx.wave(x, z, a.radius * 0.7, [1.5, 0.5, 0.2], 0.5)); fx.ringDust(x, z, 4, 16); if (mine) this.shake(0.3); break;
      case 'whirl': this.trail(s, [3, 1.0, 0.4], 0.65); fx.wave(x, z, a.radius, [2, 0.7, 0.3], 0.45); fx.ringDust(x, z, a.radius * 0.8, 24);
        for (let i = fx.n(40); i > 0; i--) { const b = rnd(0, TAU), r = rnd(2, a.radius); fx.add.add(x + Math.sin(b) * r, rnd(0.6, 1.8), z + Math.cos(b) * r, Math.cos(b) * 14, 0.5, -Math.sin(b) * 14, 0.35, 0.06, 0.02, 3, 1.4, 0.6, 1, 2, 2, 0, 0.06); }
        if (mine) this.shake(0.35); break;
      case 'avatar': fx.burst(x, 1.4, z, COL.rage, 40, 7, 0.3, 0.8); fx.ringDust(x, z, 4, 14); fx.light(x, 2, z, COL.rage, 40, 0.6); fx.wave(x, z, 7, sc(COL.rage, 0.5)); if (mine) this.shake(0.45); break;
      case 'cut': this.trail(s, [1.8, 1.6, 0.8], 0.2); this.trail(s, [1.8, 1.6, 0.8], 0.32, 'L'); break;
      case 'evisc': this.trail(s, COL.blood, 0.25); this.trail(s, COL.blood, 0.25, 'L'); if (d) { const p = this.mid(d); fx.glow(p.x, p.y, p.z, COL.blood, 2.5, 0.25, 0.8 * fx.flashK, 5); } if (mine) this.shake(0.25); break;
      case 'fan': for (let i = 0; i < 16; i++) { const b = i / 16 * TAU; fx.dart(V(x, 1.2, z), V(x + Math.sin(b) * a.radius, 1, z + Math.cos(b) * a.radius), sc(COL.venom, 0.5), 0.05, 0.35); }
        fx.wave(x, z, a.radius, sc(COL.venom, 0.35), 0.4); fx.smoke(x, 0.5, z, 8, { col: [0.15, 0.25, 0.08], sp: 6, size: 0.9, life: 0.8, a: 0.3 }); break;
      case 'veil': fx.smoke(x, 0.4, z, 22, { col: [0.1, 0.09, 0.12], sp: 3.5, size: 1.6, life: 1.4, a: 0.75, up: 1.2 }); fx.burst(x, 1.2, z, COL.shadow, 16, 3, 0.3); break;
      case 'frenzy': fx.burst(x, 1.3, z, COL.blood, 40, 6, 0.3, 0.8); fx.wave(x, z, 5, sc(COL.blood, 0.6)); fx.light(x, 2, z, COL.blood, 40, 0.5); if (mine) this.shake(0.3); break;
      case 'leap': fx.smoke(x, 0.2, z, 8, { sp: 3 }); break;
      case 'rain': for (let i = 0; i < 8; i++) fx.after(i * 0.05, () => fx.dart(V(x, 2, z), V(x + fxw * 4 + rnd(-1, 1), 16, z + fzw * 4 + rnd(-1, 1)), COL.ember, 0.12, 0.4)); break;
      case 'totem': fx.wave(x, z, a.radius, [0.3, 1.2, 1.4], 0.7); fx.ringDust(x, z, 2, 10); break;
      case 'wolves': fx.wave(x, z, 6, sc(COL.spirit, 0.6), 0.6); fx.motes(x, 0, z, COL.spirit, 30, 2, 3); break;
      case 'ancestors': fx.wave(x, z, a.radius, sc(COL.spirit, 0.7), 0.8); fx.after(0.2, () => fx.wave(x, z, a.radius, sc(COL.heal, 0.5), 0.8)); fx.pillar(x, z, sc(COL.spirit, 0.35), 30, 2, 1.2);
        fx.motes(x, 0, z, COL.spirit, 90, a.radius * 0.8, 5, 1.6, 0.16); fx.light(x, 4, z, COL.spirit, 60, 1); this.skyFlash = 0.5;
        this.game.sim.foesNear(s, a.radius).slice(0, 6).forEach((f, i) => fx.after(i * 0.07, () => fx.bolt(V(f.x + rnd(-2, 2), 20, f.z), V(f.x, 0.5, f.z), sc(COL.spirit, 0.7), { w: 0.14, life: 0.4 })));
        this.shake(0.5, x, z); break;
      case 'lash': if (d) this.links.push({ s, d, t: 0, dur: 0.35 }); break;
      case 'roll': fx.smoke(x, 0.1, z, 6, { sp: 2.5, size: 0.7, life: 0.7 }); if (mine) this.cam.kick = 1; break;
      case 'potion': fx.motes(x, 0.3, z, [3, 0.4, 0.4], 24, 0.8, 2.5); fx.wave(x, z, 2, [1.5, 0.3, 0.3]); break;
      case 'bolt': case 'chain': { const p = this.at(s, 'tip'); fx.glow(p.x, p.y, p.z, COL.storm, 1.1, 0.2, 0.7 * fx.flashK); fx.sparks(p.x, p.y, p.z, COL.storm, 8, 6); } break;
    }
  }
  onSwing(s) {
    if (s.u.hero) {
      if (s.a.anim.busy || s.u.cast) return;
      const c = s.u.cls;
      if (c < 2) { this.play(s, 'slash', { lead: 0.7 }); this.trail(s, [1, 0.9, 0.8], 0.18, c === 1 && s.a.anim.alt ? 'L' : 'R'); }
      else if (c === 2) this.play(s, 'shoot', { lead: 0.8 });
      else this.play(s, 'thrust', { lead: 0.8, speed: 1.3 });
      return;
    }
    const def = s.u.def;
    if (def.proj) { this.play(s, def.look === 'archer' ? 'shoot' : 'thrust', { lead: 0.85 }); return; }
    // land the blow with the damage, 0.2 s from now
    const r = this.play(s, 'slash');
    if (r && s.a.anim.act) { const act = s.a.anim.act; act.t = Math.max(0, r.hit - 0.2 / act.dur); }
    if (def.boss || def.elite) this.trail(s, def.look === 'justicar' ? sc(COL.holy, 0.6) : [1.6, 0.6, 0.4], 0.4);
  }
  shoot(s, d, k, t) {
    const S = SHOT[k] || SHOT.arrow;
    const from = s.u.hero ? (s.u.cls === 3 ? this.at(s, 'tip') : this.mid(s).setY(s.y + 1.6)) : this.mid(s);
    const shot = { from, to: this.mid(d), d, k, S, t: 0, dur: Math.max(0.08, t), p: from.clone(), prev: from.clone() };
    if (S.mesh && models.arms) {
      this.arrowMat ||= skinMaterial(models.arms);
      shot.mesh = new THREE.Mesh(propGeometry(models.arms, 'arrow'), this.arrowMat); shot.mesh.scale.setScalar(k === 'heavy' ? 2.4 : 1.8); shot.mesh.position.copy(from); this.scene.add(shot.mesh);
    } else this.fx.glow(from.x, from.y, from.z, S.col, S.size * 1.8, 0.12, this.fx.flashK);
    this.shots.push(shot);
  }
  onHit(s, d, ev, mine, onMe) {
    const fx = this.fx, dot = ev.k === 1, heavy = ev.k === 2 || ev.c;
    if (dot) return;
    const p = this.mid(d, _b);
    let dx = 0, dz = 1;
    if (s) { dx = d.x - s.x; dz = d.z - s.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const r = Math.min(d.u.r, 2.5) * 0.7; p.x -= dx * r; p.z -= dz * r;
    const dir = { x: dx, z: dz }, model = d.a.look.model, cls = s?.u.hero ? s.u.cls : -1;
    const big = d.u.def?.boss ? 0.25 : d.u.def?.elite ? 0.5 : 1;
    d.a.anim.hit((heavy ? 1 : 0.5) * big, rnd(-1, 1));
    if (F.knockback) d.a.kick.add(_c.set(dx, 0, dz).multiplyScalar(T.knockbackM * (heavy ? 0.7 : 0.3) * big));
    const k = mine || onMe ? 1 : 0.45;
    if (cls === 3 || s?.u.master) { fx.sparks(p.x, p.y, p.z, COL.storm, 8 * k, 7, dir); if (mine) fx.glow(p.x, p.y, p.z, COL.storm, 1.4, 0.15, 0.7 * fx.flashK); }
    else if (model === 'colossus') { fx.sparks(p.x, p.y, p.z, COL.fire, 12 * k, 8, dir); }
    else if (model === 'human' && (d.u.def.look !== 'archer' && d.u.def.look !== 'priest')) { fx.sparks(p.x, p.y, p.z, [4, 2.2, 0.8], (heavy ? 16 : 8) * k, 9, dir); if (mine) fx.glow(p.x, p.y, p.z, [3, 2, 1], heavy ? 1.6 : 0.9, 0.1, 0.8 * fx.flashK, 5); }
    else if (this.opts.blood) { fx.blood(p.x, p.y, p.z, dir, (heavy ? 14 : 6) * k, model === 'spider' ? [0.25, 0.4, 0.05] : undefined); if (mine) fx.glow(p.x, p.y, p.z, [2.5, 1.2, 0.8], heavy ? 1.3 : 0.7, 0.1, 0.6 * fx.flashK, 5); }
    else fx.sparks(p.x, p.y, p.z, [3, 2.4, 1.6], 8 * k, 7, dir);
    if (mine) {
      this.flash(d, cls === 3 ? [0.5, 0.8, 1.6] : [1.4, 1.1, 0.9], (heavy ? 0.9 : 0.55) * (d.u.def?.boss ? 0.5 : 1));
      if (cls < 2 && s) { const ms = heavy ? T.hitStopHeavyMs : T.hitStopLightMs; this.stop(d, ms); this.stop(s, ms * 0.8); this.shake(heavy ? 0.22 : 0.08); }
      else if (ev.c) this.shake(0.1);
    } else if (onMe) {
      this.flash(d, [1.6, 0.2, 0.1], 0.6);
      const f = ev.n / d.u.maxHp; this.hurt = Math.min(1, this.hurt + f * 4); this.shake(clamp(f * 3, 0.1, 0.6));
      if (heavy) this.stop(d, T.hitStopHeavyMs);
    } else if (heavy && !d.u.hero) this.flash(d, [1, 0.9, 0.8], 0.25);
  }
  onDie(s, d, ev, mine) {
    const fx = this.fx, u = d.u;
    d.a.anim.stop(); d.castId = null; d.arc = null; d.a.aura = null;
    if (u.hero) { fx.smoke(d.x, 0.2, d.z, 8, { sp: 2 }); if (u === this.game.me) this.shake(0.6); return; }
    this.ents.delete(u.id); d.deadT = 0; d.u = { ...u, dead: true, buffs: [], cast: null };
    if (d.mark) { fx.undecal(d.mark); d.mark = null; }
    const model = d.a.look.model;
    if (u.team === 0) { fx.burst(d.x, 1, d.z, COL.spirit, 20, 3, 0.3); this.drop(d); return; }
    if (u.def.volatile && ev.s === ev.d) { this.drop(d); return; }
    const p = this.mid(d);
    if (model === 'colossus') { fx.explode(d.x, 0, d.z, u.def.boss ? 9 : 2.5); fx.debris(d.x, d.z, u.def.boss ? 60 : 14, u.def.boss ? 14 : 7, [0.1, 0.08, 0.08]); this.world.stain(d.x, d.z, u.r * 2, 'scorch'); }
    else if (this.opts.blood) { const dir = s ? { x: (d.x - s.x), z: (d.z - s.z) } : { x: 0, z: 0 }; const l = Math.hypot(dir.x, dir.z) || 1; dir.x /= l; dir.z /= l; fx.blood(p.x, p.y, p.z, dir, mine ? 20 : 8, model === 'spider' ? [0.25, 0.4, 0.05] : undefined); this.world.stain(d.x, d.z, u.r * 1.6, model === 'spider' ? 'acid' : 'blood'); if (F.knockback) d.a.kick.add(_c.set(dir.x, 0, dir.z).multiplyScalar(u.def.boss ? 0.2 : 0.8)); }
    fx.after(0.5, () => fx.smoke(d.x, 0.1, d.z, u.def.boss ? 24 : 4, { sp: u.def.boss ? 8 : 2, size: u.def.boss ? 2.5 : 0.8, a: 0.4 }));
    if (mine) { this.stop(d, T.hitStopKillMs); if (s && s.u.cls < 2) this.stop(s, T.hitStopKillMs * 0.7); this.shake(0.2); }
    if (u.def.boss) { this.shake(0.9); this.cheer = 2; if (F.slowMo) this.slow = T.slowMoS * 1.6; fx.wave(d.x, d.z, 20, sc(COL.gold, 0.6), 1.2); fx.burst(p.x, p.y, p.z, sc(COL.gold, 0.7), 60, 12, 0.22, 1.4, 4); this.coins(200); d.life = 12; }
    else if (u.def.elite) { this.shake(0.35, d.x, d.z); this.cheer = Math.max(this.cheer, 0.8); }
    this.corpses.push(d);
    const cap = this.stage.q.detail ? T.maxCorpses : 6;
    const live = this.corpses.filter(c => !c.fadeOut);
    if (live.length > cap) live[0].fadeOut = true;
  }
  onImpact(s, ev, mine) {
    const fx = this.fx, { x, z } = ev;
    if (ev.k === 'rush') { fx.ringDust(x, z, 3, 16); fx.wave(x, z, 4, [2, 0.8, 0.3], 0.4); fx.sparks(x, 1.2, z, [4, 2, 0.8], 20, 10); fx.debris(x, z, 8, 5); if (s) { this.play(s, 'slash', { lead: 0.8 }); this.trail(s, [2.5, 0.9, 0.4]); } if (mine) this.shake(0.4); }
    else if (ev.k === 'smoke') { fx.smoke(x, 0.5, z, 10, { col: [0.12, 0.08, 0.18], size: 1.1, sp: 2, life: 0.8, a: 0.7 }); fx.burst(x, 1.2, z, COL.shadow, 14, 3, 0.25, 0.5); }
    else if (ev.k === 'frost') { fx.wave(x, z, 6, sc(COL.frost, 0.6), 0.5); fx.burst(x, 0.5, z, COL.frost, 50, 9, 0.3, 0.8); fx.smoke(x, 0.3, z, 12, { col: [0.6, 0.75, 0.9], sp: 5, size: 1.4, a: 0.4 }); fx.light(x, 2, z, COL.frost, 40, 0.5); this.world.stain(x, z, 4, 'frost'); }
  }
  onWindup(s, ev) {
    const S = SKILLS[ev.k]; if (!S) return;
    s.castId = ev.k; s.castT = this.time;
    const dur = S.wind;
    let name = 'windup';
    if (S.shape === 'cone' && this.has(s, 'windside') && s.a.look.style) name = 'windside';
    if ((S.type === 'summon' || S.type === 'buffself') && !s.a.look.style) name = 'roar';
    this.play(s, name, { dur: name === 'roar' ? dur : dur * 0.85 });
  }
  onUnleash(s, d, ev) {
    const S = SKILLS[ev.k], fx = this.fx; if (!S) return;
    s.castId = null;
    const beast = !s.a.look.style;
    if (S.type === 'leap') { this.play(s, 'leap', { dur: 0.35 }); s.arc = { t: 0, dur: 0.3, kind: 'hop' }; }
    else if (S.type === 'dash') { if (beast) this.play(s, 'leap', { dur: 0.5 }); else this.play(s, this.has(s, 'charge') ? 'charge' : 'slam', { dur: 0.6 }); s.arc = { t: 0, dur: 0.5, kind: 'charge' }; }
    else if (S.type === 'summon' || S.type === 'buffself') { if (!beast) this.play(s, 'roar', { lead: 0.8 }); fx.wave(s.x, s.z, 12, sc(LOOKC[S.look] || COL.rage, 0.5), 0.7); fx.burst(s.x, s.a.height * 0.6, s.z, COL.rage, 30, 7, 0.4); }
    else if (S.type === 'healfoe' || S.type === 'bufffoe') { this.play(s, 'loose'); if (d) { fx.pillar(d.x, d.z, sc(COL.holy, 0.5), 8, 1.2, 0.7); fx.motes(d.x, 0, d.z, COL.holy, 24, 1, 3); } }
    else if (S.type === 'cast') this.play(s, 'slam');
    else if (S.suicide) return;
    else { this.play(s, S.shape === 'cone' && !beast && this.has(s, 'cleave') ? 'cleave' : 'slam'); if (!beast) this.trail(s, sc(LOOKC[S.look] || [3, 1, 0.5], 0.7), 0.35); }
  }
  onBlast(ev) {
    const rec = this.teles.get(ev.n), q = rec?.q || this.game.sim.oldTeles?.get(ev.n) || this.seen?.get(ev.n);
    if (!q) return;
    const S = SKILLS[q.sk], fx = this.fx, col = LOOKC[S.look], src = this.game.sim.unit(q.src), boss = src?.def?.boss;
    const c = col || [2.2, 0.9, 0.4];
    if (!this.cine || col) fx.decal({ ...q, kind: 6, col: sc(c, 0.3 * (0.4 + 0.6 * fx.flashK)), life: 0.3, anim: true });
    const many = S.at === 'rain' ? 0.5 : 1;
    const spot = (x, z, r) => {
      if (S.look === 'fire') { fx.explode(x, 0, z, Math.min(r, 6) * 0.8 * (many < 1 ? 0.75 : 1)); this.world.stain(x, z, r * 0.8, 'scorch'); }
      else if (S.look === 'acid') { fx.burst(x, 0.4, z, COL.venom, 30 * many, r * 2, 0.35, 0.8, 9); fx.smoke(x, 0.3, z, 8, { col: [0.25, 0.4, 0.08], sp: r, size: r * 0.5, a: 0.45 }); this.world.stain(x, z, r * 0.8, 'acid'); }
      else if (S.look === 'holy') { fx.pillar(x, z, sc(COL.holy, 0.6), 30, r * 0.8, 0.7); fx.motes(x, 0, z, COL.holy, 30, r, 5); fx.light(x, 3, z, COL.holy, 60, 0.5); }
      else { fx.ringDust(x, z, r, 18 * many + 4); fx.debris(x, z, 12 * many, 6 + r); if (q.sk === 'chains') fx.sparks(x, 0.5, z, [3, 2, 1.2], 20, 8); }
      fx.wave(x, z, r * 1.15, sc(c, 0.5), 0.45);
    };
    if (q.shape === 'circle' || q.shape === 'soak') { spot(q.x, q.z, q.r); this.shake((boss ? 0.5 : 0.25) * many + 0.1, q.x, q.z); }
    else if (q.shape === 'ring') {
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = rnd(q.inner + 2, q.r - 2); fx.pillar(q.x + Math.sin(a) * r, q.z + Math.cos(a) * r, sc(c, 0.45), 20, 2.5, 0.7); }
      fx.wave(q.x, q.z, q.r, sc(c, 0.6), 0.7); fx.light(q.x, 5, q.z, c, 90, 0.6); this.shake(0.5);
    } else {
      const n = q.shape === 'cone' ? 7 : Math.ceil(q.r / 4);
      for (let i = 0; i < n; i++) {
        const a = q.shape === 'cone' ? q.a + rnd(-0.45, 0.45) * q.arc : q.a, r = q.shape === 'cone' ? rnd(0.4, 0.95) * q.r : (i + 0.7) / n * q.r;
        const x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r;
        if (S.look === 'fire') { fx.fire(x, 0, z, 2.5, 4); fx.sparks(x, 0.3, z, COL.fire, 6, 9); if (i % 2) this.world.stain(x, z, 2.5, 'scorch'); }
        else if (S.look === 'holy') fx.motes(x, 0, z, COL.holy, 8, 1.5, 6, 0.7, 0.2);
        else if (q.sk !== 'snipe') { fx.smoke(x, 0.2, z, 3, { sp: 3, size: 1.3 }); fx.debris(x, z, 3, 7); }
      }
      if (q.shape === 'line') { const h = q.sk === 'snipe' ? 1.4 : 0.6; fx.streak(V(q.x, h, q.z), V(q.x + Math.sin(q.a) * q.r, h, q.z + Math.cos(q.a) * q.r), c, q.sk === 'snipe' ? 0.2 : q.w * 0.3, 0.4); }
      if (S.look) fx.light(q.x + Math.sin(q.a) * 5, 2, q.z + Math.cos(q.a) * 5, c, 50, 0.4);
      this.shake(boss ? 0.45 : 0.2, q.x, q.z);
    }
  }

  // ------------------------------------------------------------ per frame
  update(dt, raw = dt) {
    const g = this.game; if (!g) return;
    const sim = g.sim, fx = this.fx, me = g.me;
    this.time += dt; this.frame++;
    fx.flashK = this.opts.flash;
    const alpha = g.alpha;

    // ---- bodies
    for (const u of sim.units) if (!this.ents.has(u.id) && (!u.dead || u.hero)) this.make(u);
    this.pm.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    for (const [id, e] of this.ents) {
      const u = e.u;
      if (sim.byId.get(id) !== u || (u.dead && !u.hero)) { this.ents.delete(id); this.drop(e); continue; }
      const own = u === me && !g.pilot;
      let x = u.x, z = u.z;
      if (!own && !g.remote && u.px !== undefined && Math.abs(u.x - u.px) + Math.abs(u.z - u.pz) < 6) { x = u.px + (u.x - u.px) * alpha; z = u.pz + (u.z - u.pz) * alpha; }
      const mx = x - e.x, mz = z - e.z, moved = Math.hypot(mx, mz);
      e.x = x; e.z = z;
      if (dt > 0) e.sp = damp(e.sp, moved > 5 ? 0 : moved / dt, own ? 30 : 14, dt);
      if (u.hero) { const tier = tierOf(u.weapon) * 3 + tierOf(u.armorR); if (tier !== e.tier) { e.tier = tier; e.a.redress(lookFor(u)); } }
      let y = u.y || 0;
      if (e.arc) {
        const A = e.arc; A.t += dt; const k = Math.min(1, A.t / A.dur);
        if (A.kind === 'leap' && !own) y = Math.sin(k * Math.PI) * 2.2;
        if (A.kind === 'hop') y = Math.sin(k * Math.PI) * 0.8;
        if ((A.kind === 'charge' || A.kind === 'roll') && Math.random() < 0.7) fx.smoke(x, 0.1, z, 1, { size: u.r * 1.2, life: 0.7, a: 0.4, sp: 1 });
        if (k >= 1) e.arc = null;
      }
      e.y = y;
      // facing
      const prevYaw = e.a.yaw;
      if (!(e.arc && e.arc.kind === 'roll')) {
        let want = u.face;
        if (!own && moved > 0.01 && dt > 0 && !e.arc && e.sp > 1 && !u.cast) want = Math.atan2(mx, mz);
        e.a.yaw = wrap(turn(e.a.yaw, want, (own ? 22 : 11) * dt));
      }
      const st = this.st;
      const sp = e.arc && e.arc.kind !== 'charge' ? 0 : e.sp;
      st.wspeed = sp > 0.4 ? Math.min(sp, 14) : 0;
      if (moved > 1e-4) { const c = Math.cos(e.a.yaw), s = Math.sin(e.a.yaw); e.lx = (mx * c - mz * s) / moved; e.lz = (mx * s + mz * c) / moved; }
      st.mx = e.lx || 0; st.mz = e.lz ?? 1; st.air = y > 0.05; st.dead = u.dead;
      st.turn = dt > 0 ? clamp(wrap(e.a.yaw - prevYaw) / dt * 0.15, -1, 1) : 0;
      let stun = false, grow = 1, aura = null, fade = 0;
      for (const b of u.buffs) { const B = BUFFS[b.id]; if (B.stun) stun = true; if (B.scale) grow = B.scale; if (AURA[b.id] && (!aura || AURA[b.id][3] > aura[3])) aura = AURA[b.id]; if (b.id === 'veil') fade = 0.6; }
      st.stun = stun && !u.buffs.some(b => b.id === 'frozen'); st.grow = grow; st.swell = u.def?.volatile ? 0.35 + (u.cast ? u.cast.t / u.cast.dur * 0.6 : 0) : 0;
      if (u.def?.volatile && u.cast) aura = [2, 0.8, 0.1, 0.6 + u.cast.t / u.cast.dur * 1.5];
      if (!u.hero && u.cast?.kick && !aura) aura = [2, 1.3, 0.3, 0.8];
      e.a.aura = u.dead ? null : aura;
      const t = u.target ? this.ents.get(u.target) : null;
      st.look = t && t !== e ? wrap(angleTo(e, t) - e.a.yaw) : 0;
      // casts that ended without an event
      if (e.castId && !u.cast && this.time - e.castT > 0.3) { e.castId = null; const act = e.a.anim.act; if (act && (act.hold || act.def?.hold)) e.a.anim.stop(); }
      if (!e.castId && u.cast && !u.hero && !e.a.anim.busy) this.onWindup(e, { k: u.cast.id });
      if (u.hero && !u.dead && !u.cast && sp > 2 && e.a.anim.act?.name === 'cheer') e.a.anim.stop();
      if (u.hero && !u.dead && sim.phase === 'prep' && !own && sp < 0.2 && (e.idle -= dt) < 0) { e.idle = rnd(8, 18); if (!e.a.anim.busy) this.play(e, Math.random() < 0.5 ? 'cheer' : 'slash', { speed: 0.8 }); }

      e.a.root.position.set(x, y, z);
      // fade bodies crowding the lens
      const cd = Math.hypot(this.camera.position.x - x, this.camera.position.y - (y + e.a.height * 0.5), this.camera.position.z - z);
      if (!this.cine) {
        fade = Math.max(fade, clamp(1 - (cd - u.r * 0.8 - 0.8) / 2.2, 0, 0.85));
        // allies standing between the lens and the player turn to glass
        if (u.hero && u !== me) {
          const cx = this.camera.position.x, cz = this.camera.position.z, lx = me.x - cx, lz = me.z - cz, L = Math.hypot(lx, lz) || 1;
          const along = ((x - cx) * lx + (z - cz) * lz) / L, side = Math.abs(((x - cx) * lz - (z - cz) * lx) / L);
          if (along > 0 && along < L - 0.8) fade = Math.max(fade, 0.7 * clamp(1.6 - side, 0, 1));
        }
      }
      e.a.fade = damp(e.a.fade, fade, 12, dt);
      this.sph.center.set(x, e.a.height * 0.5, z); this.sph.radius = e.a.height + 1;
      const vis = own || this.frustum.intersectsSphere(this.sph);
      e.acc += dt; st.skip = !vis && e.acc < 0.25; st.acc = e.acc;
      if (!st.skip) { if (u.buffs.some(b => b.id === 'frozen')) st.acc = 0; e.acc = 0; }
      e.a.update(dt, st); st.skip = false; st.acc = undefined;
      const bs = (u.hero ? 1.9 : u.r * 2.8) * (1 - Math.min(0.5, y * 0.2));
      e.blob.position.set(x, 0.03, z); e.blob.scale.set(bs, 1, bs);
      if (!u.dead && dt > 0) this.ambient(e, dt);
      // revive marker
      if (u.hero && u.dead && sim.phase === 'fight') {
        e.mark ||= fx.decal({ x, z, r: T.reviveRangeM, kind: 3, col: [0.4, 1.6, 0.6] });
        if (Math.random() < dt * 12) fx.motes(x, 0, z, COL.heal, 2, 1, 2.5);
      } else if (e.mark) { fx.undecal(e.mark); e.mark = null; }
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const e = this.corpses[i]; e.deadT += dt;
      if (e.deadT > (e.life || T.corpseS)) e.fadeOut = true;
      if (e.fadeOut) { e.a.fade += dt * 1.2; e.blob.visible = false; if (e.a.fade >= 1) { this.drop(e); this.corpses.splice(i, 1); continue; } }
      e.y = damp(e.y, 0, 10, dt); e.a.root.position.set(e.x, e.y, e.z);
      e.a.update(dt, { dead: true, wspeed: 0, skip: e.deadT > 1.5 && e.a.freeze <= 0 });
    }

    this.ground(dt);
    this.fly(dt);
    if (this.merchant) { const near = dist(me, this.world.merchant) < 8; this.merchant.update(dt, { look: near ? wrap(angleTo(this.world.merchant, me) - this.merchant.yaw) : 0 }); }

    // ---- world mood
    for (let i = 0; i < 3; i++) this.world.setGate(i, !!(sim.gatesOpen & (1 << i)) && (sim.queue.length > 0 || sim.fightT < 6));
    this.cheer = Math.max(0, this.cheer - dt * 0.35);
    this.excite = clamp((sim.phase === 'fight' ? 0.3 + sim.favour / 200 : 0.15) + this.cheer * 0.6, 0, 1);
    this.hurt = Math.max(0, this.hurt - raw * 1.5);
    this.skyFlash = Math.max(0, this.skyFlash - dt * 2.5);
    this.stage.sky.material.uniforms.uFlash.value = this.skyFlash * this.opts.flash;
    if (this.stage.post) {
      const P = this.stage.post.params, low = !me.dead && me.hp < me.maxHp * 0.3 ? 0.35 + 0.1 * Math.sin(this.time * 5) : 0;
      P.hurt = this.cine ? 0 : clamp(this.hurt * 0.6 + low, 0, 0.8) * (0.3 + 0.7 * this.opts.flash);
      P.desat = damp(P.desat, !this.cine && (me.dead || sim.phase === 'lost') ? 0.75 : 0, 3, raw);
    }
    this.updateCam(raw);
    this.stage.update(dt, this.excite);
  }

  ambient(e, dt) {
    const u = e.u, fx = this.fx;
    e.emit += dt;
    if (e.emit < 0.05) return;
    e.emit = 0;
    const h = e.a.height;
    if (u.cast) {
      if (u.hero) {
        const c = CASTC[u.cast.id] || COL.spirit, p = u.cls === 3 ? this.at(e, 'handL', _a) : this.at(e, 'handL', _a);
        fx.add.add(p.x, p.y, p.z, 0, 0, 0, 0.1, 0.3 + u.cast.t * 0.25, 0.4, c[0], c[1], c[2], 0.35);
        for (let i = 0; i < 2; i++) { _b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(1.2); fx.add.add(p.x + _b.x, p.y + _b.y, p.z + _b.z, -_b.x * 3, -_b.y * 3, -_b.z * 3, 0.3, 0.1, 0.04, c[0], c[1], c[2], 1); }
      } else {
        const S = SKILLS[u.cast.id], c = LOOKC[S.look] || (S.type === 'healfoe' || S.type === 'bufffoe' ? COL.holy : S.kick ? COL.gold : null);
        if (c) { fx.motes(e.x, 0.2, e.z, c, u.def.boss ? 4 : 2, u.r * 1.3, 3 + h * 0.5, 0.8, 0.12 + h * 0.03); if (S.type === 'healfoe' || S.type === 'bufffoe') fx.add.add(e.x, h + 0.3, e.z, 0, 0, 0, 0.1, 0.8, 0.9, c[0], c[1], c[2], 0.5); }
      }
    }
    if (u.def?.model === 'colossus') { fx.add.add(e.x + rnd(-1, 1) * u.r, rnd(0.3, 1) * h, e.z + rnd(-1, 1) * u.r, rnd(-0.5, 0.5), rnd(1, 3), rnd(-0.5, 0.5), 1.2, 0.06 * (1 + u.r * 0.5), 0.02, 5, 1.6, 0.3, 1); if (u.def.boss) fx.fire(e.x + rnd(-1.5, 1.5), h * 0.85, e.z + rnd(-1.5, 1.5), 1.6, 1); }
    if (u.type === 'spirit' && Math.random() < 0.5) fx.motes(e.x, 0.6, e.z, COL.spirit, 1, 0.5, 1, 0.8);
    for (const b of u.buffs) {
      if (b.id === 'avatar' || b.id === 'frenzy' || b.id === 'enrage') fx.motes(e.x, 0.3, e.z, COL.rage, 2, u.r + 0.3, 3, 0.7, 0.16);
      else if (b.id === 'burn' || b.id === 'scorch') fx.fire(e.x, h * 0.5, e.z, 0.6, 1);
      else if ((b.id === 'venom' || b.id === 'sting' || b.id === 'poison') && Math.random() < 0.3) fx.motes(e.x, h * 0.5, e.z, COL.venom, 1, 0.5, 1, 0.7);
      else if (b.id === 'roar' && Math.random() < 0.5) fx.motes(e.x, 0.2, e.z, COL.gold, 1, 0.7, 2.5, 0.8);
      else if (b.id === 'stun' || b.id === 'dazed') { const a = this.time * 7; fx.add.add(e.x + Math.cos(a) * 0.45, h + 0.25, e.z + Math.sin(a) * 0.45, 0, 0, 0, 0.15, 0.22, 0.15, 4, 3, 1, 1, 5); }
      else if (b.id === 'web' && Math.random() < 0.5) fx.add.add(e.x + rnd(-0.6, 0.6), rnd(0, 1.5), e.z + rnd(-0.6, 0.6), 0, 0, 0, 0.4, 0.5, 0.5, 0.8, 0.8, 0.8, 0.4, 1);
    }
    if (e.sp > 5 && Math.random() < (u.def?.boss ? 0.6 : 0.12)) fx.smoke(e.x, 0.05, e.z, 1, { size: 0.4 + u.r * 0.5, life: 0.8, a: 0.25, sp: 0.6, up: 0.4 });
  }

  ground(dt) {
    const sim = this.game.sim, fx = this.fx, me = this.game.me;
    this.seen ||= new Map();
    const live = new Set();
    for (const q of sim.teles) {
      live.add(q.id);
      let r = this.teles.get(q.id);
      if (!r) {
        const S = SKILLS[q.sk], soak = q.shape === 'soak';
        const col = this.cine ? [0.9, 0.2, 0.05] : soak ? [1.8, 1.3, 0.3] : S.look === 'acid' ? [1.3, 0.5, 0.05] : [1.6, 0.14, 0.05];
        r = { q, d: fx.decal({ ...q, kind: soak ? 1 : 0, col, alpha: this.cine ? (this.cineTele ?? 0.5) : 1 }) };
        if (q.sk === 'meteor' || q.sk === 'boulder' || q.sk === 'boulders') {
          r.rock = new THREE.Mesh(this.rock, q.sk === 'meteor' ? this.meteorMat : this.rockMat); r.rock.scale.setScalar(q.r * 0.28); r.rock.visible = false; this.scene.add(r.rock); (this.rocks ||= []).push(r.rock);
          r.from = V(q.x + 14, 40, q.z - 10);
          if (q.sk === 'boulder') { const s = this.ents.get(q.src); if (s) r.from.set(s.x, 4, s.z); }
        }
        this.teles.set(q.id, r); this.seen.set(q.id, q);
        if (this.seen.size > 60) this.seen.delete(this.seen.keys().next().value);
      }
      const k = clamp(q.t / q.dur, 0, 1);
      r.d.userData.u.uFill.value = k;
      if (r.rock) {
        const f = clamp((k - 0.55) / 0.45, 0, 1); r.rock.visible = f > 0;
        if (f > 0) {
          r.rock.position.lerpVectors(r.from, _a.set(q.x, 0.5, q.z), f); if (q.sk === 'boulder') r.rock.position.y += Math.sin(f * Math.PI) * 6;
          r.rock.rotation.set(f * 5, f * 3, 0);
          if (q.sk === 'meteor') { const p = r.rock.position; fx.fire(p.x, p.y, p.z, 2.2, 2); fx.add.add(p.x, p.y, p.z, 0, 0, 0, 0.08, 4, 4, 3, 1, 0.2, 0.5); if (Math.random() < 0.5) fx.alpha.add(p.x, p.y, p.z, 0, 0.5, 0, 1, 1, 2.5, 0.1, 0.08, 0.08, 0.4, 1); }
        }
      }
    }
    for (const [id, r] of this.teles) if (!live.has(id)) { fx.undecal(r.d); if (r.rock) { r.rock.removeFromParent(); this.rocks.splice(this.rocks.indexOf(r.rock), 1); } this.teles.delete(id); }

    live.clear();
    for (const z of sim.zones) {
      live.add(z.id);
      let r = this.zones.get(z.id);
      if (!r) {
        r = { z, d: fx.decal({ x: z.x, z: z.z, r: z.r, kind: z.kind === 'spring' || z.kind === 'trap' ? 3 : 2, col: ZONE[z.kind] || [1, 1, 1], alpha: 0 }), acc: 0 };
        if (z.kind === 'spring') { r.mesh = new THREE.Mesh(this.totem, this.totemMat); r.mesh.position.set(z.x, -2, z.z); r.mesh.castShadow = true; this.scene.add(r.mesh); }
        this.zones.set(z.id, r);
      }
      r.d.userData.u.uAlpha.value = clamp(Math.min(z.t * 4, (z.dur - z.t) * 2), 0, 1) * (z.kind === 'embers' ? 0.6 : 1);
      if (r.mesh) r.mesh.position.y = -2 * (1 - smooth(z.t * 3)) - 2 * smooth((z.t - z.dur + 0.4) * 2.5);
      r.acc += dt;
      while (r.acc > 0.05) {
        r.acc -= 0.05;
        const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * z.r, x = z.x + Math.cos(a) * d, zz = z.z + Math.sin(a) * d;
        if (z.kind === 'fire') { fx.fire(x, 0, zz, 1.1, 1.2); if (Math.random() < 0.15) fx.smoke(x, 1, zz, 1, { col: [0.1, 0.09, 0.09], up: 2.5, size: 1.2, life: 1.6, a: 0.35 }); }
        else if (z.kind === 'acid') { fx.motes(x, 0.1, zz, COL.venom, 1, 0.5, 1.2, 0.8, 0.14); if (Math.random() < 0.2) fx.smoke(x, 0.2, zz, 1, { col: [0.3, 0.45, 0.1], up: 1, size: 1, life: 1.4, a: 0.25 }); }
        else if (z.kind === 'embers') { for (let i = 0; i < 3; i++) { const b = rnd(0, TAU), e = Math.sqrt(Math.random()) * z.r, px = z.x + Math.cos(b) * e, pz = z.z + Math.sin(b) * e; fx.add.add(px + 3, 14, pz + 1, -10, -46, -3.3, 0.3, 0.07, 0.07, 5, 1.8, 0.4, 1, 2, 0, 0, 0.04); } fx.fire(x, 0, zz, 0.8, 1); fx.sparks(x, 0.2, zz, COL.ember, 2, 5); }
        else if (z.kind === 'spring') { fx.motes(x, 0, zz, [0.5, 2, 2.4], 2, 0.5, 1.8, 1.2, 0.12); fx.add.add(z.x, 2.5, z.z, 0, 0, 0, 0.1, 1.2, 1.3, 0.4, 1.6, 2.2, 0.5); }
        else if (z.kind === 'trap') fx.motes(z.x, 0, z.z, COL.frost, 1, 1, 1, 0.8);
      }
    }
    for (const [id, r] of this.zones) if (!live.has(id)) { fx.undecal(r.d); r.mesh?.removeFromParent(); this.zones.delete(id); }

    // crowd's chosen ground
    const showSpot = sim.phase === 'fight' && F.favour && !this.cine;
    if (showSpot) { this.spot ||= fx.decal({ x: sim.spot.x, z: sim.spot.z, r: T.favourZoneRadiusM, kind: 3, col: [1.1, 0.7, 0.2], alpha: 0.4 }); this.spot.position.x = sim.spot.x; this.spot.position.z = sim.spot.z; if (Math.random() < dt * 10) fx.motes(sim.spot.x, 0, sim.spot.z, sc(COL.gold, 0.6), 1, T.favourZoneRadiusM, 1.5, 1.5, 0.1); }
    else if (this.spot) { fx.undecal(this.spot); this.spot = null; }

    // selection
    const t = !this.cine && this.game.target, te = t && this.ents.get(t.id);
    if ((te ? t.id : 0) !== (this.selId || 0)) {
      if (this.sel) fx.undecal(this.sel); this.sel = null; this.selId = te ? t.id : 0;
      if (te) this.sel = fx.decal({ x: te.x, z: te.z, r: Math.max(1, t.r * 1.25), kind: 4, col: t.team === 1 ? [2.4, 0.25, 0.15] : [0.3, 2, 0.5] });
    }
    if (this.sel) { this.sel.position.x = te.x; this.sel.position.z = te.z; }
  }

  fly(dt) {
    const fx = this.fx;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt;
      if (!s.d.gone) this.mid(s.d, s.to);
      const k = Math.min(1, s.t / s.dur);
      s.prev.copy(s.p); s.p.lerpVectors(s.from, s.to, k); if (s.S.arc) s.p.y += Math.sin(k * Math.PI) * s.S.arc;
      if (s.mesh) { s.mesh.position.copy(s.p); s.mesh.lookAt(s.to); }
      else { const c = s.S.col; fx.add.add(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.06, s.S.size * 1.6, s.S.size * 1.6, c[0], c[1], c[2], 0.9); fx.add.add(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.05, s.S.size * 0.6, s.S.size * 0.6, 3, 3, 3, 1); fx.burst(s.p.x, s.p.y, s.p.z, c, 2, 1.5, s.S.size * 0.4, 0.3); if (s.k === 'bolt' && Math.random() < 0.5) fx.bolt(s.p, _a.copy(s.p).add(_b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), c, { sub: true, n: 3, j: 0.3, w: 0.05, life: 0.1 }); }
      if (k >= 1) {
        if (!s.S.mesh) { fx.burst(s.to.x, s.to.y, s.to.z, s.S.col, s.k === 'bolt' ? 18 : 8, 5, 0.25, 0.4); if (s.k === 'bolt') { fx.light(s.to.x, s.to.y, s.to.z, s.S.col, 30, 0.25); fx.glow(s.to.x, s.to.y, s.to.z, s.S.col, 1.7, 0.2, 0.6 * fx.flashK); } }
        s.mesh?.removeFromParent(); this.shots.splice(i, 1);
      }
    }
    this.links = this.links.filter(l => (l.t += dt) < l.dur && !l.s.gone);
  }
  ribbons(R) {
    const cam = this.camera.position;
    for (const s of this.shots) { _a.subVectors(s.p, s.from); const L = _a.length(); if (L < 0.1) continue; _b.copy(s.p).addScaledVector(_a, -Math.min(L, s.S.mesh ? 4 : 5) / L); R.beam(_b, s.p, s.S.w, s.S.col, 0, cam, 0.9); }
    for (const l of this.links) {
      const a = this.at(l.s, 'handL'), b = this.mid(l.d), k = l.t / l.dur, reach = Math.min(1, k * 4);
      const n = 14; let prev = a.clone();
      for (let i = 1; i <= n; i++) { const f = i / n * reach, p = a.clone().lerp(b, f); p.y -= Math.sin(f * Math.PI) * 0.5 * (1 - k); R.beam(prev, p, i % 2 ? 0.09 : 0.05, [1.6, 1.4, 1.2], 1 - k * k, cam); prev = p; }
    }
  }

  // ------------------------------------------------------------ camera
  orbit(dx, dy) { const c = this.cam; c.yaw = wrap(c.yaw - dx); c.pitch = clamp(c.pitch + dy, -0.15, 1.35); c.manual = 2.5; }
  zoom(f) { this.cam.want = clamp(this.cam.want * f, T.camMinM, T.camMaxM); }
  updateCam(dt) {
    const c = this.cam, cam = this.camera, g = this.game, me = g.me, e = this.ents.get(me.id);
    if (this.override) {
      this.override(cam, this, dt);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      this.applyShake(dt);
      return;
    }
    const px = e ? e.x : me.x, pz = e ? e.z : me.z;
    c.manual -= dt;
    if (F.camFollow && this.opts.follow && c.manual <= 0 && c.autoFollow && me.moving) c.yaw = wrap(c.yaw + wrap(me.face - c.yaw) * (1 - Math.exp(-T.camAutoFollowK * dt)));
    // lean toward the fight
    const boss = g.sim.boss && this.ents.get(g.sim.boss), t = (g.target && this.ents.get(g.target.id)) || boss;
    _a.set(0, 0, 0);
    if (t && t !== e) { _a.set(t.x - px, 0, t.z - pz).multiplyScalar(T.camThreatWeight); if (_a.length() > 3) _a.setLength(3); if (t === boss) _a.y = clamp(t.a.height - 3, 0, 4) * 0.35; }
    const extra = boss ? 2.5 : 0;
    if (c.snap) { c.off.copy(_a); c.look.set(px, T.camHeightM, pz); c.dist = c.want; }
    c.off.lerp(_a, 1 - Math.exp(-2.5 * dt));
    c.dist = damp(c.dist, c.want + extra, T.camZoomK * (extra ? 0.3 : 1), dt);
    const k = c.snap ? 1 : 1 - Math.exp(-(g.force || g.roll ? 10 : T.camFollowK * 1.6) * dt);
    c.look.x += (px - c.look.x) * k; c.look.z += (pz - c.look.z) * k;
    c.look.y = damp(c.look.y, T.camHeightM + (me.dead ? -0.8 : (me.y || 0) * 0.35), 6, dt);
    c.snap = false;
    const tgt = _b.copy(c.look).add(c.off);
    const cp = Math.cos(c.pitch), dx = -Math.sin(c.yaw) * cp, dz = -Math.cos(c.yaw) * cp, dy = Math.sin(c.pitch);
    // keep the lens inside the walls
    let d = c.dist; const R = WALL_R - 1.6;
    const ox = tgt.x + dx * d, oz = tgt.z + dz * d;
    if (Math.hypot(ox, oz) > R) {
      const A = dx * dx + dz * dz, B = 2 * (tgt.x * dx + tgt.z * dz), C = tgt.x * tgt.x + tgt.z * tgt.z - R * R;
      const disc = B * B - 4 * A * C; if (disc > 0 && A > 1e-6) d = clamp((-B + Math.sqrt(disc)) / (2 * A), 1.2, d);
    }
    c.real = d < (c.real ?? d) ? d : damp(c.real ?? d, d, 6, dt);
    cam.position.set(tgt.x + dx * c.real, Math.max(0.4, tgt.y + dy * c.real + (c.dist - c.real) * 0.25), tgt.z + dz * c.real);
    cam.lookAt(tgt);
    c.kick = damp(c.kick, 0, 5, dt);
    const aspect = cam.aspect, base = aspect < 1 ? T.camFovDeg + (1 - aspect) * 30 : T.camFovDeg;
    const fov = base + (F.fovKick && this.opts.fov ? c.kick * T.camRollFovDeg : 0);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.stage.focus.set(px + Math.sin(c.yaw) * 6, 0, pz + Math.cos(c.yaw) * 6);
    this.applyShake(dt);
  }
  applyShake(dt) {
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerS * dt);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 1e-4) {
      const t = this.time * 28 + (this.shakeClock = (this.shakeClock || 0) + dt * 5), n = o => Math.sin(t + o) * 0.6 + Math.sin(t * 1.73 + o * 2.1) * 0.4;
      const cam = this.camera, r = T.shakeMaxDeg * Math.PI / 180 * s;
      cam.rotateX(n(1) * r); cam.rotateY(n(7) * r); cam.rotateZ(n(13) * r * 0.7);
      cam.position.x += n(3) * T.shakeMaxM * s * 0.5; cam.position.y += n(5) * T.shakeMaxM * s * 0.5;
    }
    this.camera.updateMatrixWorld();
  }

  /** World to CSS pixels. Returns false when behind the camera. */
  project(x, y, z, out) {
    _c.set(x, y, z).project(this.camera);
    out.x = (_c.x * 0.5 + 0.5) * this.stage.w; out.y = (-_c.y * 0.5 + 0.5) * this.stage.h; out.z = _c.z;
    return _c.z < 1 && _c.z > -1;
  }
  /** The unit under a screen point. */
  pick(sx, sy, slop = 18) {
    const ray = this.ray ||= new THREE.Raycaster();
    ray.setFromCamera({ x: sx / this.stage.w * 2 - 1, y: -(sy / this.stage.h) * 2 + 1 }, this.camera);
    let best = null, bv = 1e9; const o = {};
    for (const e of this.ents.values()) {
      const u = e.u; if (u.dead || (u.team === 0 && !u.hero)) continue;
      const h = e.a.height, r = Math.max(0.7, u.r);
      this.sph.center.set(e.x, e.y + h * 0.5, e.z); this.sph.radius = Math.max(r, h * 0.55);
      let v = 1e9;
      if (ray.ray.intersectsSphere(this.sph)) v = ray.ray.origin.distanceTo(this.sph.center) + ray.ray.distanceToPoint(this.sph.center) * 4;
      else if (this.project(e.x, e.y + h * 0.5, e.z, o)) { const d = Math.hypot(o.x - sx, o.y - sy); if (d < slop + 20) v = 200 + d; }
      if (u.hero) v += u === this.game.me ? 400 : 60;
      if (v < bv && v < 1e9) { bv = v; best = u; }
    }
    return best;
  }
  render() { this.stage.render(); }
}
