// Mirrors a mission into the 3D scene: bodies, animation, props, effects and camera.
import * as THREE from './three.js';
import { Figure, kit, BONE, tickKit } from './chars.js';
import { prop, model, lib } from './models.js';
import { Creature } from './creatures.js';
import { buildWorld, applyMood } from './world.js';
import { Fx, decal, GEO, heart, fan } from './fx.js';
import { sightLine } from '../core/route.js';
import { NET } from '../core/shared.js';
import { LIGHT } from './light.js';
import { lookFor, foeLook, allyLook, lookCtx, companionFor } from '../core/looks.js';
import { T, F } from '../core/tuning.js';
import { HERO, FOES } from '../core/data.js';
import { COMBAT } from '../core/mission.js';
import { around, inside, ENVS } from '../core/layout.js';
import { clamp, damp, angDiff, dist, hash, rng } from '../core/util.js';
import { expression, lips, mime, isThought, moodCode, gesture, stance, guessMood, POSES } from '../core/mood.js';
import { stride, strike, paceBlow, flinch, natural, MOVE } from './anim.js';
import { gaitRate } from '../core/gait.js';
import { block, release, stand, heed, turnBodies, direct, roll, followRoom } from './director.js';
import { hear, wakeBody, embody, acts, faceAct } from './acting.js';
import { present, isSelf, places, hitBox, chooseAngle } from '../core/stage.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const POLE = new Set(['spear', 'shardspear', 'staff', 'lance']);
const CLIP = { fall: 'flail', light1: 'slash1', light2: 'slash2', light3: 'slash3', heavy: 'heavy', cast: 'cast', shoot: 'throw', dash: 'lunge', shout: 'oath' };
const SPEAR = { light1: 'thrust', light2: 'thrust2', light3: 'sweep', heavy: 'drive' };
const clipLen = n => { const c = kit.anims.clips[n]; return c ? (c.frames - 1) / c.fps : 1; };
const MARK = { goal: '#ffd27a', exit: '#8affc0', clue: '#8ad0ff', item: '#b8f0ff', foe: '#ff6040', ward: '#7cc4ff', ring: '#bfe6ff', via: '#ffe9b8' };
const DROP = { light: '#5aa8ff', heal: '#ff5060', coin: '#ffc040' };
const SMALL = new Set(['book', 'scroll', 'gem', 'spheres', 'fabrial', 'food', 'clothing', 'jewelry', 'plant', 'rock', 'spanreed']);
const BLADE = new Set(['sword', 'knife', 'spear', 'bow', 'axe', 'mace', 'shardblade', 'shield']);
export const NET_ANIMS = ['idle', 'jog', 'run', 'walk', 'guard', 'slash1', 'slash2', 'slash3', 'heavy', 'thrust', 'cast', 'roll', 'block', 'death', 'fly', 'hover', 'sneak', 'crouch', 'oath', 'lunge', 'shoulder', 'talk', 'spearGuard', 'kneel'];

// ------------------------------------------------------------ bodies
function glowOrb(color, s = 0.5) {
  const g = new THREE.Group();
  const h = decal('orb', color, GEO.quad); h.scale.setScalar(s * 3.2); h.material.uniforms.uA.value = 1.1; h.renderOrder = 6; g.add(h); g.userData.halo = h; g.userData.color = color;
  return g;
}
const freeObj = o => { o.removeFromParent(); o.traverse(c => { if (c.isMesh && !lib.mats[c.material.name]) { c.material.dispose(); if (!c.userData.shared) c.geometry.dispose(); } }); };

/** Anything that stands in the world for an actor. */
export class Body {
  constructor(look, { low = false, env, weapon, fine = false } = {}) {
    this.look = look; this.root = new THREE.Group(); this.root.userData.body = this; this.t = Math.random() * 10; this.kind = look.kind || 'figure'; this.hover = 0; this.height = 1.8; this.pitch = 0;
    const full = look.full || env === 'shadesmar';
    if (this.kind === 'figure' || this.kind === 'spren' || this.kind === 'cryptic') {
      let L = look;
      if (this.kind === 'spren') { L = { ...look, scale: full ? look.scale || 1 : 0.3 }; this.hover = full ? 0.15 : 1.5; this.small = !full; }
      if (this.kind === 'cryptic' && !full) { this.kind = 'pattern'; this.buildPattern(); }
      else {
        this.fig = new Figure(L, low || (this.small && !fine)); this.root.add(this.fig.root); this.height = this.fig.height;
        if (this.kind === 'spren' || look.ghostly) this.fig.u.uGlow.value.set(look.aura).multiplyScalar(look.ghostly ? 0.28 : this.small ? 0.6 : 0.12); if (this.kind === 'spren' && !this.small) this.fig.u.uWeave.value = 0.5;
        if (this.kind === 'cryptic') this.fig.u.uGlow.value.set(look.aura).multiplyScalar(0.08);
        const w = weapon === undefined ? look.weapon : weapon; if (w && this.kind !== 'spren' || (w && this.kind === 'spren' && full)) this.arm(w);
      }
    } else if (this.kind === 'creature') {
      this.cr = new Creature(look.model, look.scale || 1, look.tint); this.root.add(this.cr.root); this.height = this.cr.height; this.hover = look.fly || 0; this.small = !!look.fly;
    } else if (this.kind === 'sword') {
      const s = prop('nightblood'); s.rotation.z = Math.PI; s.position.y = 1.2; this.root.add(s); this.hover = 0.4; this.orb = glowOrb(look.color, 0.45); this.orb.userData.halo.material.uniforms.uA.value = 0.35; this.orb.position.y = 0.5; this.root.add(this.orb); this.height = 1.6; this.small = true;
    } else if (this.kind === 'swarm') {
      this.swarm = []; for (let i = 0; i < 10; i++) { const c = new Creature('larkin', 0.6, look.color); this.root.add(c.root); this.swarm.push(c); } this.height = 1.8;
    } else if (this.kind === 'prop') { const p = prop(look.model); p.scale.setScalar(look.scale || 1); this.root.add(p); this.height = model(look.model).size[1]; }
    else {
      this.orb = glowOrb(look.color || '#fff0c8', look.big ? 3 : 0.45); this.root.add(this.orb); this.hover = look.big ? 4.5 : 1.6; this.small = !look.big; this.height = 0.4;
      if (look.big) { const h = this.orb.userData.halo; h.material.dispose(); const n = decal(look.storm ? 'tempest' : 'presence', look.color, GEO.quad, THREE.CustomBlending); Object.assign(n.material, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); const room = !ENVS[env]?.out; n.scale.setScalar(room ? 6.5 : 11); if (room) this.hover = 3.2; n.renderOrder = 6; this.orb.remove(h); this.orb.add(n); this.orb.userData.halo = n; }
    }
    if (this.fig && !this.small) {
      this.blob = decal('shadow', '#000'); this.blob.scale.setScalar(0.65); this.blob.material.uniforms.uA.value = 0.45; this.blob.position.y = 0.03; this.blob.renderOrder = 1; this.root.add(this.blob);
      // tight contact shade under each foot
      this.soles = [16, 20].map(i => { const o = decal('contact', '#000'); o.scale.set(0.2, 1, 0.28); o.renderOrder = 1; this.root.add(o); return { o, bone: this.fig.bones[i] }; });
    } else if (this.cr && !this.small) { this.blob = decal('shadow', '#000'); this.blob.scale.setScalar(clamp(this.height * 0.9, 0.6, 8)); this.blob.material.uniforms.uA.value = 0.4; this.blob.position.y = 0.04; this.blob.renderOrder = 1; this.root.add(this.blob); }
  }
  buildPattern() {
    const pts = []; const R = rng(7); for (let i = 0; i < 60; i++) { const a = i * 2.4, b = a + 2.4 * R.int(1, 5), r1 = R.range(0.1, 0.3), r2 = R.range(0.1, 0.3); pts.push(Math.cos(a) * r1, Math.sin(a) * r1, rnd01(R), Math.cos(b) * r2, Math.sin(b) * r2, rnd01(R)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.pat = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 0.42, 1.0), transparent: true, opacity: 0.8 })); this.pat.scale.setScalar(0.6); this.root.add(this.pat);
    this.orb = glowOrb('#8060ff', 0.16); this.orb.userData.halo.material.uniforms.uA.value = 0.35; this.root.add(this.orb); this.hover = 1.4; this.small = true; this.height = 0.4;
  }
  arm(w) {
    if (this.wpn) this.wpn.removeFromParent(); this.weapon = w; if (!w || !this.fig) return;
    const p = prop(w); p.traverse(o => { o.castShadow = true; });
    if (this.look.body === 'c') p.scale.setScalar(0.75);
    this.wpn = this.fig.attach(p, w === 'bow' || w === 'tome' ? 'handL' : 'handR');
    if (POLE.has(w)) this.wpn.rotation.set(Math.PI / 2, 0, 0);
    if (w === 'gauntlet') { this.wpn.rotation.set(0, 0, 0); }
    this.wpnBase = this.wpn.quaternion.clone();
  }
  showWeapon(on) { if (this.wpn) this.wpn.visible = on; }
  clipFor(anim) {
    const w = this.weapon;
    if (/^light|^heavy/.test(anim)) {
      if (this.look.lurk || (!w && this.look.marble)) return 'claw';
      if (!w || w === 'gauntlet' || w === 'tome' || w === 'bow') return anim === 'heavy' ? (w ? 'cast' : 'hook') : anim === 'light2' ? 'jab' : anim === 'light3' && !w ? 'hook' : w && w !== 'gauntlet' ? 'cast' : 'punch';
      if (POLE.has(w) && w !== 'staff') return SPEAR[anim] || 'thrust';
    }
    return CLIP[anim] || anim;
  }
  update(dt, cam) {
    this.t += dt;
    if (this.orb) { this.orb.userData.halo.quaternion.copy(cam.quaternion); this.orb.scale.setScalar(1 + Math.sin(this.t * 3) * 0.08); }
    if (this.pat) { this.pat.rotation.set(this.t * 0.7, this.t, this.t * 0.3); }
    if (this.swarm) this.swarm.forEach((c, i) => { const a = this.t * 1.5 + i * 2.4; c.root.position.set(Math.cos(a) * 0.35, 0.2 + (i / 10) * 1.6 + Math.sin(a * 2) * 0.1, Math.sin(a) * 0.35); c.root.rotation.y = -a; c.update(dt, 2, 0, false); });
    if (this.fig) this.fig.update(dt);
    if (this.soles) {
      const near = !Body.shaded && this.root.position.distanceToSquared(cam.position) < 400 && this.root.position.y < 0.5;
      if (near) this.root.updateMatrixWorld();
      for (const { o, bone } of this.soles) {
        o.visible = near; if (!near) continue;
        const p = this.root.worldToLocal(tmp.setFromMatrixPosition(bone.matrixWorld)), lift = clamp(1 - (p.y - 0.1) / 0.35, 0, 1);
        o.position.set(p.x, 0.035, p.z + 0.05); o.material.uniforms.uA.value = 0.6 * lift;
      }
      this.blob.visible = !Body.shaded && this.root.position.y < 1.5;
    }
  }
  dispose() { this.fig?.dispose(); if (this.fig) this.fig.root.removeFromParent(); this.cr?.dispose(); this.swarm?.forEach(c => c.dispose()); this.wpn?.removeFromParent(); if (this.kind === 'prop' || this.kind === 'sword') for (const c of [...this.root.children]) if (c !== this.orb) c.removeFromParent(); freeObj(this.root); }
}
const rnd01 = R => (R() - 0.5) * 0.15;

// ------------------------------------------------------------ view
export class View {
  constructor(g) {
    this.g = g; this.fx = new Fx(g); this.bodies = new Map(); this.props = new Map(); this.zones = new Map(); this.peers = new Map();
    this.cam = { yaw: Math.PI, pitch: 0.28, dist: T.camDist, cur: T.camDist, focus: V(), trauma: 0, idle: 9, fov: T.camFov, mode: 'follow', pos: V(), look: V(), blend: 1 };
    this.opts = { shake: 1, flash: 1, fov: 1, autoCam: true, dof: 1 }; this.time = 0; this.layer = new THREE.Group(); g.scene.add(this.layer); g.hideForCapture = [this.layer, this.fx.root];
    this.shotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 64); this.shotMesh.frustumCulled = false; this.shotMesh.count = 0; this.shotMesh.setColorAt(0, new THREE.Color()); g.scene.add(this.shotMesh);
    this.hurt = 0; this.flashV = 0; this.boltV = 0; this.gen = 0; this.fixedCam = null;
  }
  clearActors() {
    for (const b of this.bodies.values()) this.dropBody(b); this.bodies.clear();
    for (const b of this.peers.values()) this.dropBody(b); this.peers.clear();
    for (const o of this.props.values()) freeObj(o); this.props.clear();
    for (const o of this.zones.values()) this.fx.drop(o); this.zones.clear();
    this.comp?.dispose(); this.comp = null; this.crowd?.forEach(b => b.dispose()); this.crowd = null; this.crew?.forEach(b => b.dispose()); this.crew = null; if (this.bridge) { this.bridge.removeFromParent(); this.bridge = null; }
    this.dropGuests(); this.unweave(); this.cam.shot = null;
    this.fx.clear(); this.shotMesh.count = 0; this.timers = [];
  }
  dropBody(b) { if (b.cone) freeObj(b.cone); if (b.halo) this.fx.drop(b.halo); b.dispose(); }

  async load(L, mood) {
    const gen = ++this.gen; this.loading = true;
    const W = await buildWorld(this.g, L);
    if (gen !== this.gen) { W.dispose(); return false; }
    this.clearActors(); this.W?.dispose(); this.W = W; this.g.scene.add(W.root); this.lampT = 0;
    await this.setMood(mood); if (gen !== this.gen) return false;
    this.loading = false; this.cam.snap = true; return true;
  }
  async setMood(mood) { if (!this.W) return; const W = this.W; await applyMood(this.g, W, mood); if (W === this.W) { this.fx.setWeather(W); this.lampT = 0; this.g.cut = true; } }

  attach(m) { this.m = m; this.ctx = lookCtx(m.C, m.isArena ? m.C.index.length - 1 : m.at, { era: m.ch.era }); this.cam.cx = this.cam.cy = 0; }

  lookOf(a) {
    const m = this.m, ctx = { ...this.ctx, ideal: m.w.S.ideal };
    if (a.hero) return lookFor(a.pov, m.cast?.[a.pov]?.look, m.cast?.[a.pov]?.note, { ...ctx, fight: this.fighting });
    if (a.decoy) return { ...lookFor(m.w.p.pov, '', '', ctx), ghostly: true, aura: '#ff9ad0' };
    if (a.look === 'ward') { const model = a.model || (m.w.L.def.out ? 'banner' : 'fabrial'); return { kind: 'prop', model, scale: model === 'fabrial' ? 2.5 : 1 }; }
    if (a.look === 'bridgeman' && a.temp && !m.cast?.[a.name] && ctx.after('wor-prologue')) return lookFor(a.name, 'officer', 'Kholin blue uniform', ctx);
    if (a.look) return lookFor(a.name, a.look, a.note || m.cast?.[a.name]?.note, { ...ctx, ideal: 2, fight: !!a.spar || a.pose === 'guard' });
    if (a.team === 1 || a.kind && FOES[a.kind]) { const l = foeLook(a.kind, a.name, ctx, a.boss ? 0 : a.id % 3); if ((a.watcher || a.hunter) && a.ai === 'giant' && l.kind === 'creature') return { ...l, scale: l.scale * (a.watcher ? 0.55 : 0.7) }; return a.boss && !l.kind ? { ...l, scale: (l.scale || 1) * 1.08 } : l; }
    if (a.team === 0) return allyLook(a, m.hero, ctx, a.id % 4);
    return lookFor(a.name, 'commoner_m', '', ctx);
  }
  makeBody(a) {
    const look = this.lookOf(a), b = new Body(look, { low: !!a.extra || !a.hero && !a.boss && (this.bodies.size > 8 || (a.npc ? this.g.q.crowd < 5 : this.g.q.crowd < 12 || (!!a.ai && this.m.w.actors.length > 6))), env: this.m.env, fine: !!a.npc && this.g.q.crowd >= 8 });
    b.a = a; b.animN = a.animN; b.idle = a.hero ? (BEARING[a.pov] || 'stand') : stanceOf(a.name, look); b.pos = V(a.x, a.y, a.z); b.yaw = a.yaw; b.oneShot = 0; if (!a.extra) wakeBody(b, a.pov || a.name || String(a.id));
    if (b.cr && a.ai === 'giant') b.cr.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (a.watcher) { b.cone = fan('#ffd060'); this.layer.add(b.cone); }
    if (a.objective) { b.halo = this.fx.get('glyph', MARK.ward); b.halo.scale.setScalar(2.5); }
    this.layer.add(b.root); this.bodies.set(a, b); return b;
  }

  // ------------------------------------------------------------ events
  event(e) {
    const fx = this.fx, m = this.m, p = m.w.p, b = e.a && this.bodies.get(e.a), hc = HERO[m.hero]?.color || '#7cc4ff';
    const shake = v => { this.cam.trauma = Math.min(1, this.cam.trauma + v); };
    switch (e.type) {
      case 'swing': { const c = m.w.S.ideal > 0 ? hc : '#fff0d8'; if (b) this.later(e.a.windup * 0.6, () => fx.arc(e.a.x, e.a.y + 1.1, e.a.z, e.a.yaw, c, e.heavy ? 3.1 : 2.5, e.heavy ? 1.2 : e.n === 2 ? -0.35 : 0.3)); break; }
      case 'foeSwing': if (e.heavy) fx.arc(e.a.x, 1, e.a.z, e.a.yaw, '#ff6040', e.a.D.range + 1, 0); break;
      case 'hit': {
        const a = e.a, y = a.y + (b ? Math.min(b.height * 0.6, 2.5) : 1.2), c = e.color || (a.hero ? '#ff4030' : '#ffd9a0');
        let x = a.x, z = a.z; if (e.src) { const d = dist(a, e.src) || 1, k = Math.min(a.r, d) * 0.8; x += ((e.src.x - a.x) / d) * k; z += ((e.src.z - a.z) / d) * k; fx.sparks(x, y, z, c, e.heavy ? 18 : 9, e.heavy ? 9 : 6, (a.x - e.src.x) / d * 0.6, (a.z - e.src.z) / d * 0.6); }
        else fx.sparks(x, y, z, c, 8);
        if (e.src?.hero || a.hero) fx.flash(x, y, z, c, e.heavy || e.crit ? 2.2 : 1.3);
        if (e.heavy) fx.dust(a.x, a.z, 4, 3, 0.8);
        if (b?.fig?.anim) { const s = e.src || a, d = dist(a, s); flinch(b.fig, d > 0.01 ? (a.x - s.x) / d : -Math.sin(a.yaw), d > 0.01 ? (a.z - s.z) / d : -Math.cos(a.yaw), e.heavy || e.crit ? 1.5 : 1); }
        break;
      }
      case 'impact': shake(e.heavy ? T.traumaHeavy : T.traumaHit); break;
      case 'hurt': shake(T.traumaHurt); this.hurt = Math.min(1, 0.4 + e.n / p.maxHp * 3); break;
      case 'kill': if (e.a.team === 1) { fx.dust(e.a.x, e.a.z, e.a.boss ? 24 : 8, e.a.boss ? 8 : 3, e.a.boss ? 2 : 1); fx.motes(e.a.x, 1, e.a.z, hc, e.a.boss ? 60 : 14, 0.6, 2.5); if (e.a.boss) { shake(0.8); fx.ring(e.a.x, e.a.z, 10, hc, 1); } } break;
      case 'parry': fx.sparks(p.x + Math.sin(p.yaw) * 0.7, 1.3, p.z + Math.cos(p.yaw) * 0.7, '#bfe6ff', 30, 10); fx.ring(p.x, p.z, 3, '#bfe6ff', 0.4, 1); fx.burstLight(p.x, 1.5, p.z, '#bfe6ff', 50, 0.3); shake(0.3); break;
      case 'block': fx.sparks(p.x + Math.sin(p.yaw) * 0.6, 1.3, p.z + Math.cos(p.yaw) * 0.6, '#ffd9a0', 10, 5); shake(0.15); break;
      case 'perfect': fx.ring(p.x, p.z, 3, '#9fd8ff', 0.5); break;
      case 'riposte': fx.arc(p.x, 1.2, p.z, p.yaw, '#ffe080', 3.4, 0.9); fx.sparks(e.b.x, 1.3, e.b.z, '#ffe080', 26, 10); fx.burstLight(e.b.x, 1.5, e.b.z, '#ffe080', 40, 0.3); break;
      case 'fury': fx.ring(e.a.x, e.a.z, 9, e.color, 0.8); fx.ring(e.a.x, e.a.z, 6, e.color, 0.5, 1); fx.dust(e.a.x, e.a.z, 18, 8, 1.4); fx.motes(e.a.x, 0.5, e.a.z, e.color, 50, 1.5, 5, 1.4, 0.16); fx.burstLight(e.a.x, 2.5, e.a.z, e.color, 60, 1); shake(0.6); break;
      case 'via': fx.motes(e.x, 0.4, e.z, MARK.via, 14, 1, 2, 0.8); break;
      case 'shelter': fx.aura(p, MARK.exit); break;
      case 'lure': if (e.how === 'Toss a stone') { fx.dust(e.x, e.z, 6, 2, 0.6); fx.ring(e.x, e.z, 3, '#e8dcc0', 0.6); } else { fx.blink(e.x, e.z, e.how === 'Illusion' ? '#ff9ad0' : e.how === 'Send Syl' ? '#8ac4ff' : '#80e090'); fx.motes(e.x, 1.4, e.z, '#c8b8ff', 30, 0.6, 0.6, 3); } break;
      case 'slip': fx.dust(p.x, p.z, 10, 3, 1); this.cam.focus.set(p.x, this.cam.focus.y, p.z); break;
      case 'shift': this.cam.snap = true; break;
      case 'dodge': fx.dust(p.x, p.z, 5, 2, 0.7); break;
      case 'heal': if (e.a.hero) fx.motes(p.x, 0.4, p.z, '#80ff90', 14, 0.6, 2); break;
      case 'tonic': if (b?.fig && p.st === 'idle') this.once(b, 'drink', 1.8); break;
      case 'secondWind': fx.aura(p, '#ffffff'); break;
      case 'cast': fx.motes(p.x, 1, p.z, e.ab.color, 12, 0.5, 1.5, 0.6); if (b) b.castC = e.ab.color; break;
      case 'nova': fx.nova(e.x, e.z, e.r, e.color, e.big, e.kind); if (e.kind === 'root') this.rootC = e.color; shake(e.big ? 0.6 : e.kind === 'mark' ? 0.1 : 0.3); break;
      case 'cone': fx.cone(e.x, e.z, e.yaw, e.r, e.color); shake(0.2); break;
      case 'wall': fx.wall(e.x, e.z, e.yaw, e.r, e.color); shake(0.4); break;
      case 'beam': fx.beam(e.a, e.b, e.color); fx.ring(e.b.x, e.b.z, 2, e.color); fx.motes(e.b.x, 0.5, e.b.z, e.color, 20, 0.6, 6, 0.8); break;
      case 'blink': fx.blink(e.x, e.z, e.color); break;
      case 'aura': fx.aura(e.a, e.color); break;
      case 'slam': fx.dust(e.a.x, e.a.z, 12, 5, 1.2); fx.ring(e.a.x, e.a.z, 3, '#9fd0ff', 0.4); shake(0.35); break;
      case 'spark': fx.sparks(e.x, e.y, e.z, e.color, 10, 5); break;
      case 'blast': fx.blast(e.x, e.z, e.r, e.color, e.kind); if (dist(e, p) < 10) shake(0.25); break;
      case 'vanish': fx.motes(e.a.x, 1, e.a.z, e.a.tint || '#ff9ad0', 16, 0.5, 2); break;
      case 'pickup': fx.motes(e.x, 0.6, e.z, DROP[e.kind], 6, 0.2, 2, 0.5); break;
      case 'gather': case 'clue': fx.motes(e.item.x, 0.6, e.item.z, '#bfe6ff', 16, 0.5, 2); if (e.type === 'gather') { const hb = this.bodies.get(p); if (hb) this.once(hb, 'pickup', 1.6); } break;
      case 'detail': fx.motes(e.d.x, 0.6, e.d.z, '#ffe0a0', 12, 0.5, 1.5); break;
      case 'ring': fx.sparks(e.x, e.y, e.z, e.clean ? '#ffe9a0' : '#bfe6ff', e.clean ? 50 : 30, 10); break;
      case 'takeoff': fx.ring(p.x, p.z, 5, hc, 0.7); fx.dust(p.x, p.z, 14, 6); break;
      case 'oath': fx.oath(p, hc); this.flashV = 0.6; shake(0.5); { this.keepHero(); const hb = this.bodies.get(p); if (hb?.fig) { const from = hb.fig.cur.name === 'oath' ? Math.min(hb.fig.cur.t, 1) : 0; hb.fig.play('oath', 0.15, { restart: true, from }); hb.oneShot = clipLen('oath') - from; hb.oathT = 3; } } break;
      case 'step': this.crafted(e); break;
      case 'resolve': fx.ring(p.x, p.z, 4, '#ffe0b0', 1.2); fx.motes(p.x, 0.5, p.z, '#ffe0b0', 20, 1.5, 1, 2); break;
      case 'volley': this.fx.volleyAt(p, this.bridge, T.volleyWarnSec); break;
      case 'volleyHit': for (let i = 0; i < 30; i++) fx.sparks(p.x + (Math.random() - 0.5) * 4, 2.3, p.z + (Math.random() - 0.5) * 8, '#ffd9a0', 1, 4); if (!e.ok) shake(0.5); break;
      case 'order': for (const a of m.w.allies) fx.ring(a.x, a.z, 2, '#ffd27a', 0.6); break;
      case 'respawn': fx.blink(p.x, p.z, hc); break;
    }
  }
  /** Swearing an oath renews the hero's body in the simulation; the figure on screen carries on. */
  keepHero() {
    const p = this.m.w.p; if (this.bodies.has(p)) return;
    for (const [a, b] of this.bodies) if (a.hero && a.pov === p.pov) {
      this.bodies.delete(a);
      if (JSON.stringify(this.lookOf(p)) !== JSON.stringify(b.look)) { const nb = this.makeBody(p); if (nb.fig && b.fig) { nb.fig.play(b.fig.cur.name, 0, { from: b.fig.cur.t }); } this.dropBody(b); }
      else { b.a = p; b.animN = p.animN; this.bodies.set(p, b); }
      return;
    }
  }
  later(t, fn) { (this.timers ||= []).push({ t, fn }); }
  once(b, clip, speed = 1) { if (!b.fig) return; b.fig.play(clip, 0.1, { speed, restart: true }); b.oneShot = clipLen(clip) / speed; }

  // ------------------------------------------------------------ animation
  animate(b, a, dt, fighting) {
    const f = b.fig, m = this.m, sp = Math.hypot(a.vx, a.vz);
    if (b.cr) { b.cr.update(dt, sp, a.st === 'windup' ? 1 : 0, a.dead); return; }
    if (!f) return;
    let rate = 1;
    if (a.hero) {
      const held = m.ui?.kind === 'game' && m.g.work?.held;
      if (held && !b.drill) { b.drill = { was: b.weapon || null }; if (!b.weapon || ['tome', 'gauntlet', 'bow', 'staff'].includes(b.weapon) || (held === 'spear') !== POLE.has(b.weapon)) b.arm(held); }
      else if (!held && b.drill) { if ((b.weapon || null) !== b.drill.was) { b.arm(b.drill.was); if (!b.weapon) b.wpn = null; } b.drill = null; }
    }
    if (a.animN !== b.animN) {
      b.animN = a.animN; const an = a.anim, clip = b.clipFor(an), c = kit.anims.clips[clip];
      if (c) {
        b.oneShot = 0; b.hold = 0;
        if (c.hit && (a.st === 'attack' || a.st === 'cast' || a.st === 'windup')) {
          const w = Math.max(a.windup || 0.1, 0.05);
          if (f.anim) { strike(f, clip, w, a.hero ? a.dur || 0.4 : w + T.foeRecoverSec, !!a.hero); b.hitAt = 0; }
          else if (a.hero) { const from = Math.max(0, c.hit - w * 1.6); f.play(clip, 0.05, { restart: true, from, speed: clamp((c.hit - from) / w, 0.8, 3) }); b.after = clamp((clipLen(clip) - c.hit) / Math.max(0.2, (a.dur || 0.4) - w), 1, 2.2); }
          else { f.play(clip, 0.12, { restart: true, speed: clamp(c.hit / w, 0.15, 2) }); b.after = 1.3; }
          if (!f.anim) b.hitAt = c.hit;
        } else if (an === 'shout') { f.play('oath', 0.08, { restart: true, from: 0.2, speed: 2.5 }); b.hitAt = 0; }
        else if (an === 'roll') { f.play('roll', 0.05, { restart: true, from: 0.1, speed: 2.3 }); b.hitAt = 0; }
        else if (an === 'block') { f.play('block', 0.06, { restart: true, speed: 1.5 }); b.hitAt = 0; }
        else if (an === 'death') { f.play(a.spar ? 'down' : 'death', 0.1, { restart: true, speed: a.spar ? 1 : 1.3 }); b.hitAt = 0; }
        else if (an === 'interact') this.once(b, 'interact', 1.5);
        else { f.play(clip, 0.08, { restart: true, speed: an === 'stagger' ? 1 : 1.2 }); b.hitAt = 0; }
      }
    }
    if (b.hitAt && f.cur.t >= b.hitAt) { f.cur.speed = b.after; b.hitAt = 0; }
    if (f.anim) paceBlow(f, m.w.stop > 0 ? 0 : m.w.slow > 0 ? dt * T.slowMoScale : dt);
    b.oneShot -= dt; b.oathT = (b.oathT || 0) - dt;
    const u = m.ui, talking = m.phase === 'talk', me = a.hero ? a.pov : a.name, mine = !!this.speaker && (this.speaker === me || (a.hero && isSelf(this.speaker, me)));
    const aloud = mine && !this.voiceDone && !isThought(this.mood || 0) && this.speaker === me;
    let want = null, speed = 1, fade = f.anim && f.cur.c.speed ? MOVE.stopFadeSec : 0.2, from = 0;
    const go = only => { const s = stride(f, kit.anims, a.vx, a.vz, b.yaw, only, !a.hero && !!a.ai); want = s.clip; speed = s.rate; from = s.from; fade = s.fade; };
    const busy = a.dead || a.st === 'attack' || a.st === 'cast' || a.st === 'windup' || a.st === 'recover' || a.st === 'stun' || a.st === 'dodge' || a.blocking;
    if (a.blocking && f.cur.name === 'block' && f.cur.t > 0.3) f.cur.speed = 0;
    if (a.dead) { if (!['death', 'down'].includes(f.cur.name)) f.play('death', 0.1); }
    else if (a.mode === 'fly') want = a.leap ? 'fall' : sp > 5 ? 'fly' : 'hover';
    else if (a.hero && a.mode === 'carry') { want = 'shoulder'; speed = sp > 0.3 ? gaitRate(sp, natural(f, kit.anims, 'shoulder')) : 0; }
    else if (a.hero && talking && u) {
      if (u.kind === 'hold') want = u.mode === 'oath' ? (u.t > 0 ? 'oath' : 'channel') : 'kneel';
      else if (u.kind === 'game') {
        const W = m.g.work; want = W ? W.pose : 'idle';
        if (want === 'guard') want = POLE.has(b.weapon) ? 'spearGuard' : 'guard';
        if (b.linger > this.time && b.gesture) want = b.gesture;
        if (b.oneShot > 0) want = null;
      }
      else if (b.oneShot <= 0) want = aloud ? this.speak(b, fighting) : fighting ? 'guard' : this.rest(b);
      if (b.oathT > 0) want = null;
    }
    else if (a.yielded) want = 'kneel';
    else if (a.pose && sp < 0.4) { want = a.pose === 'guard' ? (b.weapon ? (POLE.has(b.weapon) ? 'spearGuard' : 'guard') : 'crouch') : a.pose; if (want === 'down' && f.cur.name !== 'down') { f.play('down', 0, { from: clipLen('down') - 0.05 }); } }
    else if (!busy && (b.oneShot <= 0 || sp > 3)) {
      b.oneShot = 0;
      if (a.mode === 'sneak' && sp > 0.4 && sp <= 4) go('sneak');
      else if (a.mode === 'sneak') { want = 'crouch'; if (sp > 4) go('jog'); }
      else if (a.hover && a.y > 0.5) want = 'hover';
      else if (b.look.lurk) want = sp > 0.4 ? 'shamble' : 'lurk', speed = sp > 0.4 ? sp / 1.5 : 1;
      else if (sp > 0.4) go(a.hero && m.g?.carry && m.phase === 'play' ? 'carry' : undefined);
      else if ((talking || this.voiceWho) && aloud) want = this.speak(b, fighting);
      else if ((fighting && (a.hero || a.ai)) && !a.watcher) want = POLE.has(b.weapon) && b.weapon !== 'staff' ? 'spearGuard' : b.weapon ? 'guard' : 'channel';
      else want = a.hero ? (m.g?.carry && m.phase === 'play' ? 'carry' : talking ? this.rest(b) : 'idle') : this.rest(b);
      if (a.hero && m.g?.carry && m.phase === 'play' && sp > 0.4 && want !== 'carry') go('carry');
      if (b.small && b.kind === 'spren') { want = aloud ? this.speak(b) : 'drift'; speed = 1; }
    }
    if (want && POSED.has(want) && POSED.has(f.cur.name)) fade = T.gestureFadeSec;
    if (want) f.play(want, fade, { speed, from });
    // weapons rest at the side out of combat
    const armed = !a.dead && a.pose !== 'down' && a.pose !== 'crouch' && (fighting || a.pose === 'guard' || a.team === 1 || a.team === 0 && !a.hero) && !(a.hero && a.mode !== 'ground') && !(talking && u?.kind !== 'lines' && u?.kind !== 'choice');
    b.showWeapon(!!b.drill || (!!armed && !(a.hero && talking && !fighting)));
    if (b.wpn && POLE.has(b.weapon)) {
      const two = f.cur.name === 'spearGuard' || f.cur.c.two;
      if (two || busy) b.wpn.quaternion.slerp(b.wpnBase, 1 - Math.exp(-25 * dt));
    }
    // flight pitch and lean
    // a lashed foe is thrown onto its back as it rises
    const thrown = !a.hero && a.air > 0 && !a.dead;
    const fly = a.mode === 'fly' ? clamp(sp / 14, 0, 1) * (a.leap ? 0.3 : 1.25) : thrown ? -clamp(0.3 + a.y * 0.25, 0, 1.0) : 0; b.pitch = damp(b.pitch, fly, a.hero || a.aloft ? 5 : thrown ? 7 : 12, dt);
    if (Math.abs(b.pitch) < 1e-3 && !fly) b.pitch = 0;
    if (thrown && Math.random() < dt * 30 * this.fx.k) this.fx.wisp(a.x, a.y + 1, a.z, a.slam?.color || '#7cc4ff', 0.5);
    f.pivot.rotation.x = b.pitch; f.pivot.position.set(0, b.pitch ? 1 - Math.cos(b.pitch) : 0, -Math.sin(b.pitch));
    const turn = angDiff(b.lastYaw ?? b.yaw, b.yaw) / Math.max(dt, 1e-3); b.lastYaw = b.yaw; b.bank = damp(b.bank || 0, clamp(-turn * 0.03, -0.2, 0.2) * (sp > 3 ? 1 : 0), 6, dt);
    if (f.anim) { const A = f.anim; A.dead = !!a.dead; A.ground = !b.pitch && !b.hover && a.y < 0.2 && a.mode !== 'fly'; A.near = b.root.position.distanceToSquared(this.g.cam.position) < MOVE.lockRangeM ** 2; A.two = POLE.has(b.weapon) ? b.wpn : null; }
    else { f.lean = sp > 3 && !busy ? 0.08 : 0.0001; f.roll = b.bank; }
    if (a.npc && !busy) { const d = dist(a, m.w.p); f.lookYaw = damp(f.lookYaw, d < 8 && sp < 0.4 ? clamp(angDiff(b.yaw, Math.atan2(m.w.p.x - a.x, m.w.p.z - a.z)), -1, 1) : 0, 5, dt); }
    else if (a.hero) { const o = talking && this.partner && !busy ? this.partner.root.position : null; if (o || f.lookYaw) { f.lookYaw = damp(f.lookYaw, o ? clamp(angDiff(b.yaw, Math.atan2(o.x - a.x, o.z - a.z)), -0.9, 0.9) : 0, 5, dt); if (!o && Math.abs(f.lookYaw) < 1e-3) f.lookYaw = 0; } }
    if (f.anim) { const o = this.heeded(b, a); if (o) f.lookYaw = 0; embody(this, b, mine, dt, { busy, armed: fighting, look: o }); } else embody(this, b, mine, dt);
    this.emote(b, mine, aloud, dt, a, fighting);
    if (m.w.stop > 0) rate = 0; else if (m.w.slow > 0) rate = T.slowMoScale;
    b.update(dt * rate, this.g.cam);
    if (b.wpn?.visible && POLE.has(b.weapon) && !busy && f.cur.name !== 'spearGuard') {
      // carry polearms upright-forward regardless of the wrist
      const q = f.bones[BONE.handR].getWorldQuaternion(new THREE.Quaternion()).invert();
      const wq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, b.yaw, 0, 'YXZ')); b.wpn.quaternion.copy(q.multiply(wq));
    }
  }

  /** The gesture for the line being spoken. */
  speak(b, armed) {
    if (!armed && acts(b)) return b.small ? 'drift' : b.idle || 'stand';
    if (armed || !F.gestures) return 'talk';
    const u = this.m.ui, line = this.line || (u?.kind === 'lines' ? u.lines[u.i]?.[1] : '') || '';
    if (b.said !== line) { b.said = line; b.gesture = gesture(this.mood || guessMood(line), line, b.small ? 'stand' : b.idle); }
    b.linger = this.time + T.gestureHoldSec; return b.gesture;
  }
  /** Where the body settles once a line is over. */
  rest(b) {
    if (!F.gestures) return b.a?.hero ? 'idle' : b.idle === 'fold' ? 'fold' : 'idle';
    if (b.linger > this.time && this.m.phase === 'talk') return b.gesture;
    return b.idle || 'stand';
  }

  /** Face and head follow the line being spoken. */
  emote(b, mine, aloud, dt, a, fighting) {
    const f = b.fig, m = this.m, u = m.ui, talking = m.phase === 'talk' && !!u && !u.clue;
    const sp = f.speech, L = this.lips, lvl = !aloud ? 0 : L?.[0] > 0 ? L[0] : this.miming ? mime(this.time) : 0, tone = L?.[0] > 0 ? L[1] : 0.5 + Math.sin(this.time * 5.1) * 0.4;
    if (f.anim) f.nod = 0;
    else if (lvl > 0 || f.nod) { f.nod = damp(f.nod || 0, -lvl * T.voiceNodRad, 10, dt); if (Math.abs(f.nod) < 1e-4) f.nod = 0; }
    if (!F.faces) return;
    if (!f.face) {
      if (f.face === null || b.small) return;
      const wanted = mine || (talking && (a?.hero || b === this.partner || b.mark)) || (a?.hero && this.fixedCam);
      if (!wanted || b.root.position.distanceTo(this.g.cam.position) > T.faceRangeM + 4 || !f.wake()) return;
    }
    let code = 0, gain = T.faceGain;
    if (a?.dead) code = 0;
    else if (mine && this.mood) code = this.mood;
    else if (talking && a?.hero && u.kind === 'hold') code = u.mode === 'oath' ? MOOD.oath : MOOD.resolve;
    else if (talking && a?.hero && u.kind === 'game') code = MOOD.focus;
    else if (talking && this.mood && (a?.hero || b === this.partner || b.mark)) { code = this.mood; gain *= T.listenerGain; }
    else if (a && fighting && m.phase === 'play') code = a.st === 'stun' ? MOOD.hurt : a.st === 'attack' || a.st === 'windup' || a.st === 'cast' ? MOOD.strike : MOOD.focus;
    // eyes find whoever is being spoken to
    const hb = this.bodies.get(m.w.p), other = heed(this, b) ?? (b === hb ? this.partner : hb);
    if (talking && other && other !== b && !a?.dead) (f.gaze.at ||= V()).set(other.root.position.x, other.root.position.y + (other.small && !other.fig ? 0 : other.height * 0.93), other.root.position.z);
    else f.gaze.at = null;
    const key = code * 8 + Math.round(gain * 4);
    if (key !== b.moodKey) { b.moodKey = key; f.express(b.expr = expression(code, gain)); }
    if (faceAct(b, b.expr)) return;
    const s = lips(a?.st === 'attack' && a.heavy ? 0.5 : lvl, tone, T.lipGain, LIPS); f.mouth(s[0], s[1], s[2]);
  }

  /** The face this body attends to. */
  heeded(b, a) {
    const h = heed(this, b); if (h !== undefined && (b.mark || b.guest || b === this.scene.hb)) return h && h !== b ? this.faceOf(h) : null;
    const m = this.m, p = m.w.p, hb = this.bodies.get(p), o = b === hb ? (m.phase === 'talk' ? this.partner : null) : hb;
    if (!o || o === b || (a && (!a.hero && !a.npc || Math.hypot(a.vx, a.vz) > 0.4 || dist(a, p) > 8))) return null;
    return this.faceOf(o);
  }
  /** What `name` is saying now: { who, line, t, dur, mood, viseme, word, ... } or null. */
  speechOf(name) { return this.bodyOf(name)?.speech || null; }

  // ------------------------------------------------------------ conversations
  bodyOf(name) {
    const m = this.m, p = m.w.p; if (!name) return null;
    if (name === p.pov || isSelf(name, p.pov)) return this.bodies.get(p) || null;
    for (const [a, b] of this.bodies) if (a.name === name && !a.dead && !a.hero && dist(a, p) < 9) return b;
    return this.guests?.get(name) || (this.compName === name && this.comp) || null;
  }
  dropGuests() { release(this); if (this.guests) for (const b of this.guests.values()) b.dispose(); this.guests = null; this.guestOf = null; this.partner = null; }
  /** Brings on the other people in a conversation who are not already standing nearby. */
  castScene() {
    const m = this.m, u = m.ui, p = m.w.p, w = m.w;
    if (this.guests && (m.phase !== 'talk' || this.guestBeat !== m.i)) this.dropGuests();
    if (m.phase !== 'talk' || !u || u.clue || m.isArena) { this.partner = null; return; }
    if (u !== this.guestOf) {
      this.guestOf = u; this.guestBeat = m.i; this.guests ||= new Map();
      const b = m.beat, names = [...new Set((u.kind === 'lines' ? u.lines.slice(m.g.stage === 'after' ? 0 : u.lead || 0) : []).map(l => l[0]))];
      const comp = companionFor(p.pov, this.ctx);
      const add = !F.guests ? [] : names.filter(n => n && this.guests.size < 3 && !this.guests.has(n) && n !== comp && present(n, p.pov, m.cast[n]) && p.mode === 'ground'
        && !w.actors.some(a => a.name === n && !a.gone && !a.hidden && (a.dead || dist(a, p) < 9))
        && !(m.g.stage === 'after' && n === b.foeName) && !(b.type === 'chase' && n === b.target)).slice(0, 3 - this.guests.size);
      const taken = [...w.actors.filter(a => a !== p && !a.dead && !a.hidden && dist(a, p) < 6), ...[...this.guests.values()].map(g => g.pos)];
      const at = places(w.L, p, add.length, taken, m.g.npc && dist(m.g.npc, p) < 9 ? Math.atan2(m.g.npc.x - p.x, m.g.npc.z - p.z) : p.yaw);
      add.forEach((n, i) => {
        const c = m.cast[n], look = lookFor(n, c.look, c.note, { ...this.ctx, ideal: 2, fight: false }); if (look.big || look.kind === 'wisp') return;
        const g = new Body(look, { env: m.env, weapon: null, fine: this.g.q.crowd >= 8 }); g.pos = V(at[i].x, 0, at[i].z); g.yaw = Math.atan2(p.x - at[i].x, p.z - at[i].z); g.guest = n;
        g.root.position.set(g.pos.x, g.hover + (this.W?.floor(g.pos.x, g.pos.z) || 0), g.pos.z); g.root.rotation.y = g.yaw;
        g.idle = stanceOf(n, look); wakeBody(g, n); g.fig?.play(g.small ? 'drift' : this.rest(g), 0); this.layer.add(g.root); this.guests.set(n, g);
      });
    }
    const s = this.speaker, hb = this.bodies.get(p), sb = this.bodyOf(s);
    if (sb && sb !== hb && sb.pos) this.partner = sb;
    else if (!this.partner || (!this.partner.guest && !this.bodies.has(this.partner.a))) {
      const n = [m.g?.host, m.g?.runner, m.g?.npc, m.g?.ward].find(a => a && !a.hidden && !a.extra && !a.dead && a.look !== 'ward' && dist(a, p) < 9), nb = n ? this.bodies.get(n) : null;
      this.partner = nb || this.guests?.values().next().value || null;
    }
  }
  syncGuests(dt) {
    if (!this.guests) return;
    for (const [n, g] of this.guests) {
      const mine = this.speaker === n, aloud = mine && !this.voiceDone && !isThought(this.mood || 0);
      if (g.hover) { g.root.position.y = g.hover + Math.sin(g.t * 1.7) * 0.12; g.root.position.x = g.pos.x; g.root.position.z = g.pos.z; }
      if (g.mark) { g.yaw += angDiff(g.yaw, g.mark.yaw) * (1 - Math.exp(-3.2 * dt)); g.root.rotation.y = g.yaw; }
      if (g.fig) { g.fig.play(aloud ? this.speak(g) : g.small ? 'drift' : this.rest(g), T.gestureFadeSec); embody(this, g, mine, dt, { look: this.heeded(g, null) }); this.emote(g, mine, aloud, dt, null, false); }
      g.update(dt, this.g.cam);
    }
  }

  // ------------------------------------------------------------ per frame
  sync(dt) {
    const m = this.m, w = m.w, p = w.p, g = m.g || {}, beat = m.beat;
    const fighting = !!beat && (COMBAT.has(beat.type) || beat.type === 'arena' || !!g.spar || (beat.type === 'escape' && !!beat.foe && !m.long)) && m.phase !== 'done';
    if (fighting !== this.fighting) { this.fighting = fighting; const hb = this.bodies.get(p); if (hb) { const nl = this.lookOf(p); if (JSON.stringify(nl) !== JSON.stringify(hb.look)) { this.dropBody(hb); this.bodies.delete(p); } } }
    const u = m.ui; this.speaker = this.voiceWho || (u?.kind === 'lines' ? u.lines[u.i]?.[0] : u?.kind === 'debate' || u?.kind === 'choice' ? u.who : null);
    const seen = new Set();
    for (const a of w.actors) if (!a.gone && !a.hidden && !this.bodies.has(a)) this.makeBody(a);
    for (const [a, b] of this.bodies) if (a.gone || a.hidden) { this.dropBody(b); this.bodies.delete(a); }
    if (this.partner?.a && !w.actors.includes(this.partner.a)) this.partner = null;
    this.castScene(); block(this); turnBodies(this); hear(this, dt);
    for (const a of w.actors) {
      if (a.gone || a.hidden) continue; seen.add(a);
      const b = this.bodies.get(a);
      const far = Math.abs(b.pos.x - a.x) + Math.abs(b.pos.z - a.z) > 6;
      const staged = b.mark && stand(this, b, a, dt);
      if (!staged && b.slip) { const k = Math.exp(-2.5 * dt); b.slip.x *= k; b.slip.z *= k; b.pos.set(a.x + b.slip.x, a.y, a.z + b.slip.z); if (far && Math.hypot(b.slip.x, b.slip.z) > 6 || Math.hypot(b.slip.x, b.slip.z) < 0.01) b.slip = null; }
      else if (!staged && (far || a.hero)) b.pos.set(a.x, a.y, a.z); else if (!staged) { b.pos.x = damp(b.pos.x, a.x, 30, dt); b.pos.y = damp(b.pos.y, a.y, 30, dt); b.pos.z = damp(b.pos.z, a.z, 30, dt); }
      if (!staged) b.yaw = far ? a.yaw : b.yaw + angDiff(b.yaw, a.yaw) * (1 - Math.exp(-(a.hero ? 30 : 14) * dt));
      const bob = b.hover ? b.hover + Math.sin(b.t * 1.7) * 0.12 : 0;
      b.root.position.set(b.pos.x, b.pos.y + bob + (this.W?.floor(b.pos.x, b.pos.z) || 0), b.pos.z);
      b.root.rotation.y = b.orb ? 0 : b.yaw;
      if (a.dead && a.deadT > 6 && !a.keep && !a.hero) { const k = Math.max(0, 1 - (a.deadT - 6) / 1.5); if (b.fig) b.fig.setFade(k); else b.root.position.y -= (1 - k) * 3; }
      else if (b.fig && b.faded) b.fig.setFade(1);
      b.faded = a.dead && a.deadT > 6;
      if (b.fig || b.cr) this.animate(b, a, dt, fighting && (a.hero ? m.phase === 'play' || m.phase === 'talk' : true)); else b.update(dt, this.g.cam);
      if (b.fig) {
        const U = b.fig.u, fl = a.flash > 0 ? 0.5 * this.opts.flash : 0; U.uFlash.value.setRGB(fl, fl * (a.hero ? 0.3 : 0.9), fl * (a.hero ? 0.3 : 0.8));
        if (a.st === 'windup' && a.team === 1) { const k = (a.stT / a.windup) * 0.25; U.uFlash.value.r += k; U.uFlash.value.g += k * 0.25; }
        if (b.kind !== 'spren' && b.kind !== 'cryptic' && !b.look.ghostly) {
          let gl = 0, gc = b.look.aura || '#7cc4ff';
          if (a.hero) { gl = (w.S.ideal > 0 && b.look.aura ? (fighting ? 0.15 : 0.05) : 0) + (a.mode === 'fly' ? 0.12 : 0) + (a.surge ? 0.2 : 0) + (b.oathT > 0 ? Math.min(0.6, b.oathT * 0.25) : 0) + (u?.kind === 'hold' && u.mode === 'oath' ? (u.t / u.need) * 0.5 : 0); if (!b.look.aura) gc = HERO[m.hero]?.color || gc; }
          else if (a.fury && !a.dead) { gl = 0.16 + Math.sin(this.time * 6) * 0.04; gc = a.color || '#ff5030'; }
          else if (b.look.aura) gl = 0.12;
          if (a.riposte > 0 && fighting) { gl += 0.18; gc = '#ffd060'; }
          if (b.workT > 0) { b.workT -= dt; gl += Math.max(0, b.workT) * 0.22; gc = b.castC || gc; }
          if (a.shield > 0) { gl += 0.15; gc = '#cfe6ff'; } else if (a.buff > 0) { gl += 0.1; gc = b.castC || '#ffb060'; } else if (a.mark > 0) { gl += 0.12; gc = '#ff80c0'; } else if (a.root > 0) { gl += 0.15; gc = a.team === 1 && this.rootC || '#a8dcff'; this.fx.bind(a, gc, dt); }
          U.uGlow.value.set(gc).multiplyScalar(gl);
          if (gl > 0.14 && Math.random() < dt * 40 * gl * this.fx.k) this.fx.wisp(a.x, a.y + Math.random() * 1.7, a.z, gc, 0.35);
        }
      }
      if (b.cone) {
        const c = b.cone, r = (a.sight || T.stealthSight) + (a.ai === 'giant' ? a.r : 0); c.visible = m.phase === 'play'; c.position.set(b.pos.x, 0.1, b.pos.z);
        if (c.visible) { c.userData.set(b.yaw, (T.stealthConeDeg * Math.PI) / 360, (dx, dz) => (a.ai === 'giant' ? r : sightLine(w.L, b.pos.x, b.pos.z, dx, dz, r))); c.material.uniforms.uC.value.set(a.sees ? '#ff4030' : a.lured > 0 ? '#a898e0' : '#ffd060'); c.material.uniforms.uA.value = a.lured > 0 ? 0.4 : a.sees ? 1 : 0.75; }
      }
      if (b.halo) { b.halo.position.set(a.x, 0.08, a.z); }
      if (a.hero && Math.hypot(a.vx, a.vz) > 7 && a.mode === 'ground' && w.L.def.out && Math.random() < dt * 8) this.fx.dust(a.x, a.z, 1, 0.6, 0.5);
      if (a.hero) {
        const sp = Math.hypot(a.vx, a.vz), wake = a.dashV ? a.dashColor : a.mode === 'fly' && sp > 6 && !a.leap ? HERO[m.hero]?.color || '#7cc4ff' : null;
        this.fx.wake(wake ? b.root.position : null, wake, a.dashV ? 1 : clamp((sp - 6) / 14, 0.3, 1), dt);
      }
      if (b.kind === 'sword' && Math.random() < dt * 14 * this.fx.k) this.fx.smokeTrail(a.x, b.root.position.y + 0.2 + Math.random() * 1.1, a.z);
      else if (b.orb && Math.random() < dt * 8) this.fx.motes(a.x, b.root.position.y, a.z, b.orb.userData.color, 1, b.look.big ? 2.5 : 0.15, 0.3, 1.5, b.look.big ? 0.16 : 0.07);
    }
    for (const [a, b] of this.bodies) if (!seen.has(a)) { this.dropBody(b); this.bodies.delete(a); }
    this.syncGuests(dt); this.syncCompanion(dt); this.syncCrew(dt); this.syncCrowd(dt, fighting); this.dt = dt; this.syncProps(dt); this.syncWork(dt); this.syncShots();
  }
  syncCompanion(dt) {
    const m = this.m, p = m.w.p; let name = m.isArena ? null : companionFor(p.pov, this.ctx);
    if (name && (m.npcs?.[name] || m.env === 'shadesmar')) name = null;
    if (name !== this.compName || (name && !this.comp)) { this.comp?.dispose(); this.comp = null; this.crowd?.forEach(b => b.dispose()); this.crowd = null; this.compName = name; if (name) { this.comp = new Body(lookFor(name, '', '', this.ctx), { low: true }); this.comp.root.position.set(p.x + 1, p.y + this.comp.hover, p.z); this.layer.add(this.comp.root); this.comp.fig?.play('drift', 0); wakeBody(this.comp, name); } }
    const c = this.comp; if (!c) return;
    let side = p.yaw - 2.2, reach = 1.1; const shot = this.cam.cine && !this.fixedCam ? this.cam.shot : null;
    // in conversation the companion keeps out of the way, or comes round to be seen when it speaks
    if (shot) { const toCam = Math.atan2(this.g.cam.position.x - p.x, this.g.cam.position.z - p.z); side = toCam + (shot.subj === c ? 1.3 : 2.6); reach = shot.subj === c ? 1.3 : 1.6; }
    const lure = m.phase === 'play' && m.g?.lure?.how === `Send ${name}` && m.g.guards?.some(f => f.lured > 0) ? m.g.lure : null, from = lure || p;
    const tx = from.x + Math.sin(lure ? this.time * 3 : side) * reach + Math.sin(this.time * 0.7) * 0.3, tz = from.z + Math.cos(lure ? this.time * 3 : side) * reach, ty = p.y + c.hover + Math.sin(this.time * 1.9) * 0.15, P = c.root.position;
    if (Math.hypot(P.x - tx, P.z - tz) > (lure || c.away ? 40 : 15)) P.set(tx, ty, tz); c.away = !!lure || (c.away && Math.hypot(P.x - tx, P.z - tz) > 3);
    const k = shot && this.cam.cut ? 1e3 : 3; P.x = damp(P.x, tx, k, dt); P.y = damp(P.y, ty, 4, dt); P.z = damp(P.z, tz, k, dt); if (c.fig || c.cr) c.root.rotation.y = shot ? Math.atan2(p.x - P.x, p.z - P.z) : p.yaw;
    if (c.fig) { c.fig.play(this.speaker === name && !this.voiceDone ? this.speak(c) : 'drift', 0.3); embody(this, c, this.speaker === name, dt, { look: shot ? this.faceOf(this.bodies.get(p) || c) : null }); }
    c.update(dt, this.g.cam); c.cr?.update(dt, 1, 0, false);
    if (c.root.visible && Math.random() < dt * 10) this.fx.motes(P.x, P.y + 0.2, P.z, c.look.aura || c.look.color || '#c0a0ff', 1, 0.1, 0, 0.8, 0.08);
  }
  /** Passers-by who give towns and camps some life. */
  syncCrowd(dt, fighting) {
    const m = this.m, L = m.w.L, kinds = CROWD[m.env];
    const want = kinds && !m.isArena && m.hero !== 'venli' && !fighting && !['stealth', 'escape', 'survive', 'fly'].includes(m.beat?.type) && !['highstorm', 'everstorm', 'fire'].includes(m.mood) && this.g.q.crowd > 3;
    if (!this.crowd && want) {
      const R = rng(m.ch.id + m.env); this.crowd = []; const n = Math.round(this.g.q.crowd * 0.6);
      for (let i = 0; i < n; i++) {
        const b = new Body(lookFor(`extra${i}${m.env}`, kinds[i % kinds.length], '', this.ctx), { low: true, weapon: null, env: m.env });
        const s = around(L, R, { x: 0, z: 0 }, 4, Math.min(L.hx, L.hz) * 0.9); b.x = s.x; b.z = s.z; b.R = R; b.walker = i % 2 === 0 && L.def.out; b.to = null; b.yaw = R() * 6.28;
        b.fig?.play(b.walker ? 'walk' : ['explain', 'stand', 'fold', 'reason', 'akimbo', 'clasp', 'shrug'][i % 7], 0); if (b.fig) b.fig.cur.t = R() * 2;
        this.layer.add(b.root); this.crowd.push(b);
      }
    }
    if (!this.crowd) return;
    this.crowd.forEach((b, i) => {
      b.root.visible = !!want; if (!want) return;
      if (b.walker) {
        if (!b.to || dist(b, b.to) < 0.5) b.to = around(L, b.R, { x: 0, z: 0 }, 3, Math.min(L.hx, L.hz) * 0.9);
        const a = Math.atan2(b.to.x - b.x, b.to.z - b.z); b.yaw += angDiff(b.yaw, a) * Math.min(1, dt * 4); b.x += Math.sin(a) * 1.3 * dt; b.z += Math.cos(a) * 1.3 * dt;
      }
      b.root.position.set(b.x, 0, b.z); b.root.rotation.y = b.yaw;
      b.acc = (b.acc || 0) + dt; if (dist(b, m.w.p) < 18 || (this.tickN + i) % 3 === 0) { b.update(b.acc, this.g.cam); b.acc = 0; }
    });
    this.tickN = (this.tickN || 0) + 1;
  }
  syncCrew(dt) {
    const m = this.m, p = m.w.p, on = p.mode === 'carry';
    if (on && !this.crew) {
      this.bridge = prop('bridge'); this.layer.add(this.bridge); this.crew = []; const n = Math.min(8, this.g.q.crowd + 1);
      for (let i = 0; i < n; i++) { const b = new Body(lookFor('crew' + i, 'bridgeman', '', this.ctx), { low: true, weapon: null }); b.off = [(i % 2 ? 1 : -1) * 1.1, -1.5 - Math.floor(i / 2) * 2.2 + (i % 2) * 0.6]; if (i === 0) b.off = [1.1, 0]; b.fig.play('shoulder', 0); b.fig.cur.t = i * 0.3; this.layer.add(b.root); this.crew.push(b); }
    }
    if (!on && this.crew) { this.fx.arrows.list = this.fx.arrows.list.filter(a => !a.on); this.crew.forEach(b => b.dispose()); this.crew = null; this.bridge.removeFromParent(); this.bridge = null; }
    if (!on) return;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), sp = Math.hypot(p.vx, p.vz), at = (o, x, z, y) => { o.position.set(p.x + x * c + z * s, y, p.z - x * s + z * c); o.rotation.y = p.yaw; };
    this.dip = damp(this.dip || 0, p.brace ? 0.5 : 0, 10, dt);
    at(this.bridge, 0.3, -3.5, 2.12 - this.dip * 0.5 + Math.sin(this.time * 9) * 0.03 * (sp > 1)); this.bridge.rotation.order = 'YXZ'; this.bridge.rotation.x = this.dip * 0.12;
    for (const b of this.crew) { at(b.root, b.off[0], b.off[1], 0); b.fig.cur.speed = sp > 0.3 ? gaitRate(sp, natural(b.fig, kit.anims, 'shoulder')) : 0; b.update(dt, this.g.cam); }
  }
  propFor(key, make) { let o = this.props.get(key); if (!o) { o = make(); this.layer.add(o); this.props.set(key, o); } o.userData.live = true; return o; }
  /** A piece of lore, a clue (`big`) or the work of a craft. */
  item(name, x, z, color, big, bench) {
    const o = new THREE.Group(), U = o.userData, glow = name === 'glow' || !lib.P.models[name];
    let ext = 0.6, s = 1;
    o.position.set(x, 0, z);
    if (glow) {
      const h = decal('orb', color, GEO.quad); h.scale.setScalar(big ? 1.5 : bench ? 1.3 : 0.9); h.material.uniforms.uA.value = big ? 1.1 : 0.8; h.position.y = big || bench ? 1.15 : 0.8; o.add(h);
      U.orb = h; U.lift = h.position.y; U.seed = x * 1.7 + z;
    } else {
      const M = model(name), pr = prop(name, null, 1.6), blade = BLADE.has(name), small = SMALL.has(name) || blade; ext = Math.max(...M.size);
      s = small ? (blade ? clamp(0.9 / ext, 0.7, 1.8) : bench ? 0.9 : 1.3) : 1; if (ext * s > 3.5) s = 3.5 / ext;
      if (bench) s = name === 'lumber' ? 0.5 : name === 'boulder' ? 0.5 : name === 'crates' || name === 'cauldron' || name === 'fire' ? 0.8 : s;
      else if (TALLD.has(name) && !big) s *= 0.6; else if (name === 'throne' || name === 'tent' || name === 'cart' || name === 'lumber') s = Math.min(s, 0.7);
      pr.scale.setScalar(s); pr.rotation.y = hash(String(x)) % 6;
      if (small && (big || bench)) {
        const hold = new THREE.Group(), c = new THREE.Group(); hold.add(c); c.add(pr); pr.rotation.set(0, 0, 0); c.rotation.z = blade ? 0.6 : 0;
        pr.position.set(-(M.min[0] + M.size[0] / 2) * s, -(M.min[1] + M.size[1] / 2) * s, -(M.min[2] + M.size[2] / 2) * s);
        U.lift = bench ? 1.05 : 0.6; U.slow = bench; hold.position.y = U.lift; o.add(hold); U.spin = hold;
      } else { o.add(pr); U.body = pr; }
      U.rad = Math.max(0.4, Math.min(Math.max(M.size[0], M.size[2]) * s * 0.45, 2)); U.top = M.size[1] * s;
      if (name === 'fire' || name === 'brazier') U.fire = { x, y: name === 'fire' ? 0.1 : 1.2 * s, z, s: (name === 'fire' ? (bench ? 0.6 : 1.1) : 0.9) * s };
    }
    const h = decal('glyph', color); const r = glow ? (big ? 0.9 : 0.6) : clamp(ext * s * 0.7, 0.7, 2); h.scale.setScalar(r); h.position.y = 0.06; h.material.uniforms.uA.value = big ? 0.9 : 0.35; o.add(h); U.h = h;
    if (big) { const pl = decal('pillar', color, GEO.cyl); pl.scale.set(0.35, 5, 0.35); pl.material.uniforms.uA.value = 0.5; o.add(pl); }
    return o;
  }
  /** Brings the work of a craft within reach of the hero. */
  bench(g, p) {
    const o = this.propFor(`p${this.m.i}`, () => this.item(g.prop, g.at.x, g.at.z, g.work?.color || MARK.goal, false, true)), U = o.userData;
    if (g.work && !U.set) {
      U.set = true; const d = U.body ? Math.max(1.1, U.rad + 0.75) : 0.85, n = g.npc && !g.npc.small ? g.npc : null;
      if (n) { const y = Math.atan2(n.x - p.x, n.z - p.z), off = ((U.rad || 0.4) + 0.3) * (this.m.i % 2 ? -1 : 1); o.position.set((p.x + n.x) / 2 + Math.cos(y) * off, 0, (p.z + n.z) / 2 - Math.sin(y) * off); }
      else o.position.set(p.x + Math.sin(p.yaw) * d, 0, p.z + Math.cos(p.yaw) * d);
      U.h.visible = false;
      if (U.body) U.body.rotation.y = p.yaw + Math.PI;
      if (U.fire) Object.assign(U.fire, { x: o.position.x, z: o.position.z });
      if (U.orb) { U.orb.material.uniforms.uC.value.set(g.work.color); U.orb.visible = ['surge', 'weave', 'flame', 'shape', 'mend'].includes(g.work.fx); U.orb.scale.setScalar(0.9); }
    }
    if (U.set) o.visible = !U.body || !this.inTheWay(o);
    if (U.fire && o.visible) this.fx.fire(U.fire, this.dt || 0);
    return o;
  }
  /** Where the work of a craft happens. */
  workAt() {
    const m = this.m, g = m.g || {}, p = m.w.p, o = this.props.get(`p${m.i}`);
    if (g.npc && !g.npc.small && !o && dist(g.npc, p) < 5) return g.npc.pose === 'down' ? V(g.npc.x, 0.4, g.npc.z) : V((g.npc.x + p.x) / 2, 1.1, (g.npc.z + p.z) / 2);
    if (o) return V(o.position.x, o.userData.lift || Math.min(1.2, (o.userData.top || 0.5) * 0.9), o.position.z);
    return V(p.x + Math.sin(p.yaw) * 0.9, g.work?.pose === 'kneel' ? 0.4 : 1.2, p.z + Math.cos(p.yaw) * 0.9);
  }
  /** Each finished step of a craft shows in the world. */
  crafted(e) {
    const m = this.m, g = m.g || {}, W = g.work, p = m.w.p, fx = this.fx, b = this.bodies.get(p); if (!W) return;
    const q = this.workAt(), c = W.color, k = e.perfect ? 1.4 : 1, n = e.n || 0;
    if (b?.fig && W.act) {
      if (W.act === 'strike') { const clip = b.clipFor(['light1', 'light2', 'light3'][n % 3]); this.once(b, clip, 1.4); this.later(0.15, () => fx.arc(p.x, 1.1, p.z, p.yaw, c, 2.2, n % 2 ? -0.35 : 0.3)); }
      else if (POSED.has(W.act)) { b.gesture = W.act; b.linger = this.time + 1.4; }
      else this.once(b, W.act, 1.3);
    }
    switch (W.fx) {
      case 'mend': fx.motes(q.x, q.y, q.z, c, 26 * k, 0.6, 1.2, 1.4, 0.1); fx.ripple(q.x, q.z, 1.6, c, 1.1, 0.22); fx.burstLight(q.x, 1, q.z, c, 12, 0.8); break;
      case 'tend': fx.motes(q.x, q.y + 0.2, q.z, c, 8 * k, 0.4, 0.6, 1.2, 0.07); break;
      case 'steam': if (g.prop === 'fire') { fx.sparks(q.x, q.y, q.z, c, 14, 3); break; } fx.steam(q.x, q.y + 0.2, q.z, 6); fx.motes(q.x, q.y, q.z, c, 8, 0.3, 1, 1, 0.06); break;
      case 'spark': fx.sparks(q.x, q.y, q.z, c, 14 * k, 2.5); fx.ripple(q.x, q.z, 1.1, c, 0.7, 0.4, q.y); fx.burstLight(q.x, q.y + 0.3, q.z, c, 10, 0.5); break;
      case 'sketch': fx.motes(q.x, q.y, q.z, c, 10 * k, 0.3, 0.5, 1.4, 0.06); break;
      case 'coin': fx.sparks(q.x, q.y, q.z, c, 12 * k, 2); fx.motes(q.x, q.y, q.z, c, 8, 0.3, 0.8, 1, 0.08); break;
      case 'song': for (let i = 0; i < 3; i++) fx.later(i * 0.25, () => fx.ripple(p.x, p.z, 2 + i * 0.6, c, 1.3, 0.16)); fx.motes(p.x, 1.2, p.z, c, 16 * k, 0.9, 0.8, 1.6, 0.08); break;
      case 'surge': fx.sigil(p.x, p.z, 1.6 + n * 0.25, c, 1.6); fx.swirl(q.x, q.y, q.z, c, 30 * k, 0.9); fx.burstLight(q.x, q.y, q.z, c, 18, 0.8); if (b) { b.workT = 1; b.castC = c; } break;
      case 'weave': {
        fx.swirl(p.x, 1, p.z, c, 30 * k, 0.8); fx.burstLight(p.x, 1.5, p.z, c, 14, 0.8); if (b) { b.workT = 1; b.castC = c; }
        // an illusion of the weaver steps out of the light
        const many = /army|decoys|group/i.test(m.beat?.obj || ''); this.woven ||= [];
        if (this.woven.length < (many ? 5 : 1) && b?.fig) {
          const i = this.woven.length, away = m.i % 2 ? -1 : 1, a = p.yaw + away * [0.9, 1.9, 0.1, 2.8, 1.4][i], d = [1.6, 1.7, 2.3, 2.2, 3][i];
          const f = new Body({ ...b.look, ghostly: true, aura: c }, { low: true, env: m.env, weapon: null }); f.root.position.set(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d); f.root.rotation.y = p.yaw;
          f.fig?.play(['stand', 'hip', 'clasp', 'fold', 'behind'][i % 5], 0); f.fig?.setFade(0); f.born = 0; this.layer.add(f.root); this.woven.push(f); fx.motes(f.root.position.x, 1, f.root.position.z, c, 20, 0.4, 1, 1, 0.1);
        }
        break;
      }
      case 'flame': for (let i = 0; i < 14; i++) fx.flame(q.x + (Math.random() - 0.5) * 0.5, q.y - 0.3, q.z + (Math.random() - 0.5) * 0.5, 0, 1.5, 0, 0.7, 0.5, 0.3); fx.burstLight(q.x, q.y, q.z, c, 20, 0.8); if (b) { b.workT = 1; b.castC = c; } break;
      case 'shape': fx.sigil(q.x, q.z, 1.5, c, 1.4); fx.dust(q.x, q.z, 6, 2, 0.7); fx.swirl(q.x, q.y, q.z, c, 24 * k, 0.8); fx.burstLight(q.x, 1, q.z, c, 14, 0.7); if (b) { b.workT = 1; b.castC = c; } break;
      case 'chips': fx.dust(q.x, q.z, 4, 1.5, 0.5); fx.sparks(q.x, q.y, q.z, c, 8 * k, 3); break;
      case 'strike': break;
      default: fx.motes(q.x, q.y, q.z, c, 8 * k, 0.4, 0.7, 1.1, 0.07);
    }
  }
  syncWork(dt) {
    const m = this.m, g = m.g || {}, W = g.work, on = W && m.ui?.kind === 'game', p = m.w.p;
    if (on && Math.random() < dt * 10 * this.fx.k) {
      const q = this.workAt();
      if (['surge', 'weave', 'shape', 'flame', 'mend'].includes(W.fx)) this.fx.motes(q.x, q.y, q.z, W.color, 1, 0.35, 0.5, 1.2, 0.07);
      else if (W.fx === 'song') this.fx.motes(p.x, 1, p.z, W.color, 1, 0.8, 0.6, 1.6, 0.06);
      else if (W.fx === 'steam' && g.prop !== 'fire' && Math.random() < 0.3) this.fx.steam(q.x, q.y + 0.2, q.z, 1);
    }
    if (this.woven?.length) {
      const keep = W?.fx === 'weave' && m.phase === 'talk';
      for (const f of this.woven) { f.born = clamp(f.born + (keep ? dt * 1.5 : -dt * 2), 0, 1); f.fig?.setFade(f.born * 0.85); f.update(dt, this.g.cam); }
      if (!keep && this.woven.every(f => f.born <= 0)) this.unweave();
    }
  }
  unweave() { this.woven?.forEach(f => f.dispose()); this.woven = null; }
  /** What stands just beyond the end of a way, facing whoever arrives. */
  landmark(l, L) {
    const o = new THREE.Group(), M = model(l.model), big = Math.max(M.size[0], M.size[2]), room = !L.def.out;
    const s = l.model === 'fabrial' ? 2.2 : l.model === 'fire' ? 1.5 : l.model === 'boulder' ? 0.8 : Math.min(1, (room ? 4 : 7) / big), back = (M.size[2] * s) / 2 + 1.4;
    // straight ahead if there is room, otherwise turned aside
    const rad = Math.min(big * s * 0.4, 2.5), spotAt = a => ({ x: l.x + Math.sin(a) * back, z: l.z + Math.cos(a) * back, a });
    const fits = q => inside(L, q.x, q.z, room || L.def.corridor ? rad : -1) && !L.solids.some(o => Math.hypot(o.x - q.x, o.z - q.z) < o.r + rad);
    const at = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8].map(d => spotAt(l.yaw + d)).find(fits) || spotAt(l.yaw);
    let { x, z } = at;
    if (room) { x = clamp(x, -L.hx - 0.5, L.hx + 0.5); z = clamp(z, -L.hz - 0.5, L.hz + 0.5); }
    const pr = prop(l.model); pr.scale.setScalar(s); o.add(pr); o.position.set(x, this.W?.floor(x, z) || 0, z); o.rotation.y = at.a + Math.PI;
    o.userData.rad = Math.max(0.6, rad); o.userData.top = M.size[1] * s;
    if (l.model === 'fire' || l.model === 'brazier') o.userData.fire = { x, y: o.position.y + (l.model === 'fire' ? 0.2 : 1.2), z, s: l.model === 'fire' ? 1.8 : 1.2 };
    return o;
  }
  /** Whether a prop stands between a dialogue camera and its subject. */
  inTheWay(o) {
    const C = this.cam, cam = this.g.cam.position; if (!C.cine || this.fixedCam || o.userData.top < 0.7) return false;
    return Math.hypot(o.position.x - cam.x, o.position.z - cam.z) < o.userData.rad + 0.6 || blocks(cam, C.look, o.position, o.userData.rad);
  }
  syncProps(dt) {
    const m = this.m, g = m.g || {}, w = m.w, p = w.p;
    for (const o of this.props.values()) o.userData.live = false;
    const cine = this.cam.cine && !this.fixedCam;
    for (const d of m.details) if (!m.found.has(d.k)) { const o = this.propFor('d' + d.k, () => this.item(d.prop, d.x, d.z, '#ffd890', false)); const near = dist(d, p); o.userData.h.visible = near < 22 && !this.fighting && !cine; o.visible = near < 60 && !(this.fighting && (TALLD.has(d.prop) || d.prop === 'glow')) && !(cine && (near < 6 || d.prop === 'glow')); if (near < 14 && !this.fighting && !cine && Math.random() < dt * 2) this.fx.motes(d.x, 0.8, d.z, '#ffd890', 1, 0.4, 0.8, 1.5, 0.1); }
    if (g.items && (m.phase === 'play' || m.phase === 'talk')) for (const i of g.items) if (!i.got) this.propFor(`i${m.i}.${i.k}`, () => this.item(i.prop, i.x, i.z, MARK.clue, true));
    if (g.prop && m.phase !== 'done') this.bench(g, p);
    if (g.landmark && m.phase !== 'done') {
      const o = this.propFor(`l${m.i}`, () => this.landmark(g.landmark, w.L));
      o.visible = !this.inTheWay(o);
      if (o.userData.fire && o.visible) this.fx.fire(o.userData.fire, dt);
    }
    if (g.cart && m.phase !== 'done') { const o = this.propFor(`c${m.i}`, () => { const o = new THREE.Group(), c = prop('cart'); c.scale.setScalar(0.8); o.add(c); o.userData.rad = 1.2; o.userData.top = 1.3; return o; }); o.position.set(g.cart.x, 0, g.cart.z); o.rotation.y = g.cart.yaw; o.visible = !this.inTheWay(o); }
    (g.marks || []).forEach((k, i) => {
      if (k.ref) return;
      if (k.kind === 'via') {
        const o = this.propFor(`v${m.i}.${k.x}`, () => {
          const o = new THREE.Group(), nx = g.route[g.legN + 1] || k; o.position.set(k.x, 0, k.z); o.rotation.y = Math.atan2(nx.x - k.x, nx.z - k.z) + Math.PI;
          const h = decal('trail', MARK.via); h.scale.set(1.3, 1, 1.8); h.position.y = 0.1; o.add(h);
          const r = decal('glyph', MARK.via); r.scale.setScalar(2.2); r.position.y = 0.07; r.material.uniforms.uA.value = 0.35; o.add(r);
          const pl = decal('pillar', MARK.via, GEO.cyl); pl.scale.set(1.2, 6, 1.2); pl.material.uniforms.uA.value = 0.25; o.add(pl); return o;
        });
        if (Math.random() < dt * 6) this.fx.motes(o.position.x, 0.3, o.position.z, MARK.via, 1, 1.2, 1.5, 1.2, 0.1);
      }
      if (k.kind === 'goal' || k.kind === 'exit') this.propFor(`m${m.i}${k.kind}${k.x}`, () => {
        const o = new THREE.Group(); o.position.set(k.x, 0, k.z); const r = m.phase === 'go' ? 1.3 : g.safe ? 2.2 : T.reachRange * 0.8;
        const h = decal('glyph', MARK[k.kind]); h.scale.setScalar(r); h.position.y = 0.07; o.add(h);
        if (m.phase !== 'go') { const soft = g.landmark || g.greeted || g.runner || g.safe; const pl = decal('pillar', MARK[k.kind], GEO.cyl); pl.scale.set(r * (soft ? 1 : 0.8), soft ? 5 : 14, r * (soft ? 1 : 0.8)); pl.material.uniforms.uA.value = g.safe ? 0.4 : soft ? 0.22 : 0.45; o.add(pl); }
        return o;
      });
    });
    if (g.rings && m.phase === 'play') for (let i = g.ring; i < Math.min(g.rings.length, g.ring + 3); i++) {
      const o = this.propFor(`r${m.i}.${i}`, () => { const r = g.rings[i], nx = g.rings[i + 1] || { x: r.x * 2 - (g.rings[i - 1] || p).x, y: r.y, z: r.z * 2 - (g.rings[i - 1] || p).z }; const o = new THREE.Group(); const t = new THREE.Mesh(new THREE.TorusGeometry(T.flyRingRadius * 0.8, 0.12, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 3, 5), transparent: true })); o.add(t); o.position.set(r.x, r.y, r.z); o.lookAt(nx.x, nx.y, nx.z); return o; });
      o.children[0].material.opacity = i === g.ring ? 1 : 0.3;
    }
    if (m.isArena && this.W?.heart) {
      const o = this.propFor('heart', heart), H = o.userData, A = m.hub.w?.arena, hp = A?.on ? clamp(A.gate / NET.gateHp, 0, 1) : 1;
      if (hp < H.hp - 1e-4) { H.hit = 1; this.fx.sparks(0, 3, 0, '#ff8060', 14, 7); }
      H.hp = hp; H.hit = Math.max(0, H.hit - dt * 3);
      const c = tmpC.copy(HURT).lerp(WHOLE, clamp((hp - 0.15) / 0.6, 0, 1)), y = 3.1 + Math.sin(this.time * 1.4) * 0.15 - (1 - hp) * 0.4, live = hp > 0 ? 0.5 + 0.5 * hp : 0.08;
      H.gem.position.y = H.halo.position.y = H.shards.position.y = y; H.gem.rotation.y += dt * 0.6; H.shards.rotation.y -= dt * 0.9; H.halo.quaternion.copy(this.g.cam.quaternion);
      H.shards.children.forEach((s, i) => { s.visible = hp > i / 6; });
      for (const q of [H.gem, H.halo, H.beam, H.ring]) q.material.uniforms.uC.value.copy(c);
      H.gem.material.uniforms.uT.value = H.hit * this.opts.flash; H.gem.material.uniforms.uA.value = live; H.halo.material.uniforms.uA.value = 0.5 * live + H.hit * 0.4 * this.opts.flash;
      H.beam.material.uniforms.uA.value = 0.2 * hp; H.ring.material.uniforms.uA.value = 0.5 * live;
      this.W.heart.color.copy(c); this.W.heart.I = 60 * live;
    }
    for (const [k, o] of this.props) {
      const U = o.userData;
      if (!U.live) { freeObj(o); this.props.delete(k); continue; }
      if (U.spin) { U.spin.rotation.y += dt * (U.slow ? 0.6 : 1.5); U.spin.position.y = U.lift + Math.sin(this.time * 2) * (U.slow ? 0.04 : 0.1); }
      if (U.orb && o.visible) { U.orb.quaternion.copy(this.g.cam.quaternion); U.orb.position.y = U.lift + Math.sin(this.time * 1.6 + U.seed) * 0.08; }
      if (U.fire && (k[0] === 'i' || k[0] === 'd') && o.visible && dist(o.position, p) < 30) this.fx.fire(U.fire, dt);
    }
    // telegraphs
    const live = new Set(w.zones);
    for (const z of w.zones) {
      if (z.quiet) continue; let o = this.zones.get(z);
      if (!o) { o = this.fx.get('zone', z.color || '#ff5030'); o.position.set(z.x, 0.1, z.z); o.scale.setScalar(z.r); o.material.uniforms.uA.value = z.team === 0 ? 0.45 : 0.75; this.zones.set(z, o);
        if (z.kind === 'arrows') { const dur = clamp(z.warn - z.t - 0.1, 0.3, 1.1); this.fx.volley(z.x, z.z, z.r * 0.9, 14, { dx: 0.2, dz: -1, far: 16 * dur, dur, arc: 10 * dur, spread: 0.15, wait: Math.max(0, z.warn - z.t - dur - 0.05) }); } }
      o.material.uniforms.uT.value = clamp(z.t / z.warn, 0, 1);
    }
    for (const [z, o] of this.zones) if (!live.has(z)) { this.fx.drop(o); this.zones.delete(z); }
  }
  syncShots() {
    const w = this.m.w, M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), e = new THREE.Euler(); let n = 0;
    for (const s of w.shots) { if (n >= 64) break; q.setFromEuler(e.set(0, Math.atan2(s.vx, s.vz), 0)); M.compose(V(s.x, s.y, s.z), q, s.arrow ? V(0.15, 0.15, 6) : V(0.9, 0.9, 2.6)); this.shotMesh.setMatrixAt(n, M); this.shotMesh.setColorAt(n++, c.set(s.color || '#fff').multiplyScalar(s.arrow ? 1.5 : 3)); if (!s.arrow) this.fx.trail(s); }
    for (const d of w.drops) { if (n >= 64) break; M.compose(V(d.x, 0.5 + Math.sin(d.t * 4) * 0.1, d.z), q.identity(), V(1.3, d.kind === 'heal' ? 2 : 1.3, 1.3)); this.shotMesh.setMatrixAt(n, M); this.shotMesh.setColorAt(n++, c.set(DROP[d.kind]).multiplyScalar(2.5)); }
    this.shotMesh.count = n; this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
  }

  /** Other travellers. list: [{id, hero, x, y, z, yaw, anim, ghost}] */
  syncPeers(list, dt) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); let b = this.peers.get(s.id);
      if (b && b.hero !== s.hero) { this.dropBody(b); b = null; }
      if (!b) { const H = HERO[s.hero] || HERO.kaladin; b = new Body(lookFor(s.name, '', '', lookCtx(this.m.C, this.m.C.index.length - 1, { ideal: 3, fight: !!this.m.isArena })), { low: this.g.q.crowd < 12 || this.peers.size >= 4 }); b.hero = s.hero; b.pos = V(s.x, s.y, s.z); b.yaw = s.yaw; this.layer.add(b.root); this.peers.set(s.id, b); if (b.fig) b.fig.u.uGlow.value.set(H.color).multiplyScalar(s.ghost ? 0.5 : 0.15); if (s.ghost) b.fig?.setFade(0.6); }
      b.s = s; const k = Math.hypot(b.pos.x - s.x, b.pos.z - s.z) > 20 ? 1e3 : 10;
      if (dt > 0 && k < 100) b.sp = damp(b.sp || 0, Math.hypot(s.x - b.pos.x, s.z - b.pos.z) * 10, 5, dt);
      b.pos.x = damp(b.pos.x, s.x, k, dt); b.pos.y = damp(b.pos.y, s.y, k, dt); b.pos.z = damp(b.pos.z, s.z, k, dt); b.yaw += angDiff(b.yaw, s.yaw) * (1 - Math.exp(-10 * dt));
      b.root.position.copy(b.pos); b.root.rotation.y = b.yaw;
      const clip = NET_ANIMS[s.anim] || 'idle'; if (b.fig) { const c = b.clipFor(clip === 'slash1' ? 'light1' : clip); if (b.fig.cur.name !== c) b.fig.play(c, 0.15, { speed: c === 'roll' ? 2.3 : clip.startsWith('slash') || clip === 'heavy' ? 1.8 : 1 }); if (b.fig.cur.c.speed && b.sp > 0.5) b.fig.cur.speed = gaitRate(b.sp, natural(b.fig, kit.anims, c)); b.showWeapon(!['idle', 'walk', 'talk', 'kneel'].includes(clip)); b.fig.pivot.rotation.x = clip === 'fly' ? 1.2 : 0; }
      b.update(dt, this.g.cam);
    }
    for (const [id, b] of this.peers) if (!seen.has(id)) { this.dropBody(b); this.peers.delete(id); }
  }
  netAnim() { const b = this.bodies.get(this.m.w.p); if (!b?.fig) return 0; const n = b.fig.cur.name; const i = NET_ANIMS.indexOf(NET_AS[n] || n); return Math.max(0, i); }

  // ------------------------------------------------------------ camera
  look(dx, dy) { this.cam.yaw -= dx; this.cam.pitch = clamp(this.cam.pitch + dy, -0.25, 1.25); this.cam.idle = 0; }
  zoom(d) { this.cam.dist = clamp(this.cam.dist + d, T.camMinDist, T.camMaxDist); }
  updateCam(dt) {
    const C = this.cam, m = this.m, w = m.w, p = w.p, cam = this.g.cam, g = m.g || {}, u = m.ui;
    const hb = this.bodies.get(p), h = hb ? clamp(hb.height, 1.3, 2) : 1.8;
    C.idle += dt;
    let dist_ = C.dist, fov = T.camFov; const focus = V(p.x, p.y + h * 0.88, p.z);
    const boss = g.boss && !g.boss.dead ? g.boss : null, giant = boss?.ai === 'giant' || (this.fighting && w.actors.find(a => a.ai === 'giant' && !a.dead));
    if (this.fighting && m.phase === 'play') dist_ += giant ? (giant.kind === 'thunderclast' ? 10 : 7) : 1.2;
    if (giant && this.fighting) { const tall = giant.kind === 'thunderclast'; focus.y += tall ? 2.6 : 1.4; if (tall) fov += 10; if (C.idle > 1) C.pitch = damp(C.pitch, tall ? 0.08 : 0.16, 2, dt); }
    const ease = F.autoCam && this.opts.autoCam;
    if (p.mode === 'sneak' && m.phase === 'play') { dist_ += 1.8; if (ease && C.idle > 1.5) C.pitch = damp(C.pitch, 0.5, 1.5, dt); }
    const hunted = g.hunters && m.phase === 'play'; if (hunted) { const big = g.hunters[0]?.ai === 'giant'; dist_ += big ? 5 : 2; if (ease && C.idle > 1) C.pitch = damp(C.pitch, big ? 0.3 : 0.36, 1.5, dt); }
    if (p.mode === 'fly') { dist_ = 8; if (F.fovKick) fov += T.camFovBoost * (p.boost ? 1.4 : 0.7) * this.opts.fov; }
    if (p.mode === 'carry') { dist_ = 7; focus.y -= 0.2; }
    if (p.sprinting && F.fovKick) fov += T.camFovBoost * 0.5 * this.opts.fov;
    if (C.snap) { C.yaw = p.yaw; C.pitch = 0.26; C.focus.copy(focus); C.cur = dist_; }
    if (p.mode !== C.pmode) { if (p.mode === 'carry') { C.yaw = p.yaw + 1.0; C.pitch = 0.06; C.focus.copy(focus); } else if (C.pmode === 'carry') { C.yaw = p.yaw; C.pitch = 0.26; } C.pmode = p.mode; }
    // gentle auto-follow
    const sp = Math.hypot(p.vx, p.vz);
    if (F.autoCam && this.opts.autoCam && C.idle > 1.5 && m.phase !== 'talk') {
      let tgt = null, k = T.camAutoFollow;
      if (this.fighting && m.phase === 'play') { const f = boss || w.nearest(p, 16); if (f && dist(f, p) > 1.5) { tgt = Math.atan2(f.x - p.x, f.z - p.z); k = 0.9; } }
      else if (sp > 3 && p.mode !== 'carry') { tgt = Math.atan2(p.vx, p.vz); if (Math.abs(angDiff(C.yaw, tgt)) > 2.2) tgt = null; if (p.mode === 'fly') k = 2.5; }
      if (tgt !== null) C.yaw += angDiff(C.yaw, tgt) * (1 - Math.exp(-k * dt));
    }
    focus.x += p.vx * 0.08; focus.z += p.vz * 0.08;
    const kf = 1 - Math.exp(-(p.mode === 'fly' ? 20 : T.camFollow) * dt); C.focus.lerp(focus, kf);
    C.cur = damp(C.cur, dist_, 4, dt);
    const cp = Math.cos(C.pitch), dir = V(-Math.sin(C.yaw) * cp, Math.sin(C.pitch), -Math.cos(C.yaw) * cp);
    let d = this.clip(C.focus, dir, C.cur);
    if (p.mode !== 'fly' && m.phase !== 'talk' && !kit.coarse) d = followRoom(this.W, C.focus, dir, d);
    C.real = d < (C.real ?? d) || C.snap ? d : damp(C.real, d, 5, dt);
    let pos = C.focus.clone().addScaledVector(dir, C.real), look = C.focus.clone();
    // shoulder offset
    const right = V(-Math.cos(C.yaw), 0, Math.sin(C.yaw)); if (!this.fighting && p.mode === 'ground') { pos.addScaledVector(right, 0.45); look.addScaledVector(right, 0.45); }
    // dialogue framing
    let cine = false, shotKey = 'f';
    if (m.phase === 'talk' && u && !u.clue) {
      const nb = this.partner, side = m.i % 2 ? 1 : -1, mine = this.speaker === p.pov || isSelf(this.speaker, p.pov);
      const tall = cam.aspect < 1 ? 1.15 : 1, wide = this.cover?.x ? 1.12 : 1;
      const kind = u.kind === 'hold' || hb?.oathT > 0 ? 'hold' : u.kind === 'game' ? 'game' : nb && hb ? (mine ? 'mine' : 'theirs') : u.kind === 'lines' ? 'alone' : '';
      const cut = kind && kind !== 'hold' && kind !== 'game' && !this.fixedCam ? direct(this, `${m.i}`) : null;
      if (cut) {
        cine = true; shotKey = cut.key; C.shot = cut; fov = cut.fov; roll(cut, dt, pos, look);
      } else if (kind) {
        cine = true; shotKey = `${m.i}${kind}${kind === 'theirs' ? nb.guest || nb.a.id : ''}`;
        if (C.shot?.key !== shotKey) C.shot = { key: shotKey, ...this.frameShot(kind, hb, nb, side, tall * wide) };
        const S = C.shot; fov = S.fov; look = S.look.clone();
        if (S.orbit) { C.orbit = (C.orbit || 0) + dt * S.orbit; const a = S.a + (S.swing ? Math.sin(C.orbit) * S.swing : C.orbit); pos = this.place(look, V(Math.sin(a), S.up, Math.cos(a)), S.d); }
        else { S.t = (S.t || 0) + dt; pos = S.pos.clone().lerp(look, Math.min(0.08, S.t * 0.008)); }
      }
    }
    if (!cine) C.shot = null;
    if (shotKey !== C.key) { C.cut = cine && (C.cine || C.pos.distanceTo(pos) > 9 || !!C.shot?.scene?.fresh); C.key = shotKey; }
    C.cine = cine;
    const snap = C.snap || C.cut;
    if (snap) { C.pos.copy(pos); C.look.copy(look); C.fov = fov; C.snap = false; C.settle = 0; }
    else if (cine || C.settle > 0) { const k = 1 - Math.exp(-5 * dt); C.pos.lerp(pos, k); C.look.lerp(look, k); C.settle = cine ? 0.6 : C.settle - dt; }
    else { C.pos.copy(pos); C.look.copy(look); }
    C.fov = damp(C.fov, fov, 5, dt);
    cam.position.copy(C.pos); cam.position.y = Math.max(cam.position.y, 0.3); cam.up.set(0, 1, 0); cam.lookAt(C.look);
    let f = C.fov;
    if (this.fixedCam) { const r = this.shotR = this.fixedCam(this.time, this); cam.position.set(...r.pos); cam.lookAt(...r.look); if (r.roll) cam.rotateZ(r.roll); f = r.fov || 50; }
    if (cam.aspect < 1 && !this.fixedCam) f = Math.min(80, f * 1.3);
    // Shift the picture into the part of the screen the dialogue leaves free.
    const cv = this.fixedCam ? null : this.cover, tx = cv ? cv.x / 2 : 0, ty = cv ? cv.y / 2 : 0;
    C.cx = snap ? tx : damp(C.cx || 0, tx, T.dockEase, dt); C.cy = snap ? ty : damp(C.cy || 0, ty, T.dockEase, dt);
    if (!tx && Math.abs(C.cx) < 1e-3) C.cx = 0; if (!ty && Math.abs(C.cy) < 1e-3) C.cy = 0;
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    this.g.shift(C.cx, C.cy);
    C.trauma = Math.max(0, C.trauma - T.traumaDecay * dt); const s = C.trauma * C.trauma * this.opts.shake;
    if (s > 0) { const t = this.time * 40; cam.position.x += Math.sin(t * 1.1) * T.shakeMaxM * s; cam.position.y += Math.sin(t * 1.3 + 1) * T.shakeMaxM * s; cam.rotateZ(Math.sin(t * 0.9 + 2) * T.shakeMaxDeg * 0.0175 * s); }
    if (hb?.fig && !hb.faded) { const near = cam.position.distanceTo(V(p.x, p.y + 1, p.z)); hb.root.visible = near > 0.7 && !(cine && !this.fixedCam && C.shot.hide?.has(hb)); }
    // Nobody stands between the lens and the person speaking.
    const subj = cine && !this.fixedCam ? C.shot.subj : null;
    const clear = b => { if (b === hb) return; let hide = false; if (subj && C.shot.hide) hide = C.shot.hide.has(b);
      else if (subj && b !== subj && !b.look.big) hide = blocks(cam.position, C.look, b.root.position, b.small ? 0.3 : 0.55); if (hide !== !!b.hid) { b.hid = hide; b.root.visible = !hide; } };
    for (const b of this.bodies.values()) clear(b); if (this.guests) for (const b of this.guests.values()) clear(b);
    if (this.comp) { clear(this.comp); if (subj && subj !== this.comp) { this.comp.hid = true; this.comp.root.visible = false; } }
    if (this.crowd) for (const b of this.crowd) if (subj && b.root.visible && (blocks(cam.position, C.look, b.root.position, 1) || b.root.position.distanceTo(cam.position) < 2.5)) b.root.visible = false;
  }
  /** Where a body's face is. */
  faceOf(b) {
    const r = b.root.position;
    if (b.fig) { const s = b.fig.look.scale || 1, y = b.yaw ?? b.root.rotation.y; return V(r.x + Math.sin(y) * 0.1 * s, r.y + (b.fig.J[BONE.head][1] * 0.95 + 0.08) * s, r.z + Math.cos(y) * 0.1 * s); }
    return V(r.x, r.y + (b.hover ? 0 : Math.min(b.height, 3) * 0.7), r.z);
  }
  frameShot(kind, hb, nb, side, k) {
    const m = this.m, p = m.w.p, h = hb ? clamp(hb.height, 1.3, 2) : 1.8, C = this.cam;
    const others = [...this.bodies.values(), ...(this.guests?.values() || [])];
    const dirOf = (a, up) => V(Math.sin(a), up, Math.cos(a)).normalize();
    const shoot = (look, base, spread, up, d, fov, subj, sd = side) => {
      const room = (a, far) => {
        const dir = dirOf(a, up); let r = this.clip(look, dir, far, true);
        for (const o of others) { if (o === subj || o.small || o.a?.dead) continue; const q = o.root.position; r = hitBox(look, dir, { x: q.x, z: q.z, hx: 0.4, hz: 0.4, top: q.y + o.height + 0.2 }, r); }
        return r;
      };
      const pick = chooseAngle(base, sd, spread, d, room), r = Math.max(1.1, pick.r);
      return { look, pos: look.clone().addScaledVector(dirOf(pick.a, up), r), fov: fov * clamp(1 + (d - r) / d * 0.5, 1, 1.3), subj };
    };
    if (kind === 'hold') { C.orbit = 0; const low = m.ui.mode === 'resolve'; return { look: V(p.x, p.y + h * (low ? 0.45 : 0.6), p.z), a: p.yaw + 0.6, orbit: 0.12, up: 0.14, d: (low ? 3.6 : 4.2) * k, fov: 45, subj: hb }; }
    if (kind === 'game') {
      const W = m.g.work, low = W?.pose === 'kneel' || W?.pose === 'crouch', q = this.workAt(), wide = W?.fx === 'weave' || W?.fx === 'song' || W?.act === 'strike';
      const two = m.g.npc && !m.g.npc.small, f = two ? (this.props.has(`p${m.i}`) ? 0.9 : 0.8) : 0.3, look = V(p.x + (q.x - p.x) * f, h * (low ? 0.45 : 0.62), p.z + (q.z - p.z) * f);
      return shoot(look, p.yaw, two ? 1.4 : 1.15, 0.22, (wide || two ? 5 : 4.1) * k, 48, hb);
    }
    if (kind === 'alone') { const S = shoot(V(p.x, p.y + h * 0.8, p.z), p.yaw, 0.9, 0.08, 3.8 * k, 44, hb); C.orbit = 0; return { ...S, a: Math.atan2(S.pos.x - p.x, S.pos.z - p.z), orbit: 0.08, swing: 0.3, up: 0.08, d: S.pos.distanceTo(S.look) }; }
    const q = nb.root.position, ax = Math.atan2(q.x - p.x, q.z - p.z);
    if (kind === 'theirs' && (nb.look.big || nb.height > 3)) { const S = shoot(V(p.x, 1.5, p.z), ax + Math.PI, 0.4, 0.1, nb.look.big ? 7 : 5, 46, nb); S.look = V(q.x, (nb.hover + Math.min(nb.height, 3) * 0.85) * 0.8, q.z); return S; }
    if (kind === 'theirs' && (nb.a?.pose === 'down' || nb.a?.pose === 'crouch')) return shoot(V((p.x + q.x) / 2, 0.8, (p.z + q.z) / 2), ax + Math.PI, 1.2, 0.35, 4.2 * k, 44, nb, -side);
    const subj = kind === 'mine' ? hb : nb, look = this.faceOf(subj), size = subj.fig ? clamp(subj.height / 1.8, 0.75, 1.5) : clamp(subj.height / 1.5, 0.8, 2);
    if (subj.small && subj.fig) look.y = (subj.a?.y || 0) + subj.hover + subj.height * 0.68; else look.y -= subj.small ? 0.05 : 0.17 * size * k;
    // The two sides of a conversation are shot from the same side of the line between them.
    const d = (subj.small ? (subj.fig ? 1.5 : 1.7) : T.talkDistM * size) * k;
    return kind === 'mine' ? shoot(look, ax, 0.62, 0.04, d, 36, subj) : shoot(look, ax + Math.PI, 0.62, 0.05, d, 36, subj, -side);
  }
  place(look, dir, d) { dir.normalize(); return look.clone().addScaledVector(dir, Math.max(1.2, this.clip(look, dir, d, true))); }
  clip(o, dir, d, fine) {
    const W = this.W; if (!W) return d; const B = W.box;
    if (B && this.m?.w.p.mode !== 'fly') {
      if (Math.abs(dir.x) > 1e-4) { const t = ((dir.x > 0 ? B.x : -B.x) - o.x) / dir.x; if (t > 0) d = Math.min(d, t); }
      if (Math.abs(dir.z) > 1e-4) { const t = ((dir.z > 0 ? B.z : -B.z) - o.z) / dir.z; if (t > 0) d = Math.min(d, t); }
      if (dir.y > 1e-4) d = Math.min(d, Math.max(0.5, (B.h - o.y) / dir.y));
    }
    if (dir.y < -1e-4) d = Math.min(d, Math.max(0.5, (0.4 - o.y) / dir.y));
    if (W.blocks) for (const b of W.blocks) { const t = hitBox(o, dir, b, d); if (t < d) d = Math.max(0.6, t - 0.25); }
    if (fine) {
      W.solid ||= W.L.solids.map(s => {
        const M = lib.P.models[s.model]; if (!M) return null; const thin = /tree|mast/.test(s.model), k = /boulder|stalagmite|tent|pavilion|chrysalis/.test(s.model) ? 0.8 : 1;
        if (thin) return { x: s.x, z: s.z, hx: 0.45, hz: 0.45, top: 8 };
        const cx = M[4] + M[7] / 2, cz = M[6] + M[9] / 2, c = Math.cos(s.ry), n = Math.sin(s.ry);
        return { x: s.x + cx * c + cz * n, z: s.z - cx * n + cz * c, hx: (M[7] / 2) * k, hz: (M[9] / 2) * k, top: M[5] + M[8], ry: s.ry };
      }).filter(Boolean);
      for (const b of W.solid) { const t = hitBox(o, dir, b, d + 0.3); if (t < d + 0.3) d = Math.min(d, Math.max(0.6, t - 0.3)); }
      return d;
    }
    // pull in front of tall obstacles
    for (const s of W.L.solids) {
      if (!TALL.has(s.model)) continue; const ox = s.x - o.x, oz = s.z - o.z, hl = Math.hypot(dir.x, dir.z) || 1, ux = dir.x / hl, uz = dir.z / hl, t = ox * ux + oz * uz; if (t < 0) continue;
      const r = s.model.startsWith('tree') ? 0.5 : s.r * 0.8, perp = Math.abs(ox * uz - oz * ux); if (perp < r) { const hit = (t - Math.sqrt(r * r - perp * perp)) / hl; if (hit > 0.3) d = Math.min(d, Math.max(1, hit - 0.2)); }
    }
    return d;
  }

  /** Pulls focus to whoever the shot is about. Play keeps nearly everything sharp. */
  focusPull(dt) {
    const D = this.g.dof, C = this.cam, cam = this.g.cam, k = F.dof ? this.opts.dof : 0; let dist, amt, range, near = 0, cine = false;
    if (this.fixedCam) {
      const r = this.m ? this.shotR : this.fixedCam(this.time, this); if (!r) return;
      dist = r.focus ?? Math.hypot(r.pos[0] - r.look[0], r.pos[1] - r.look[1], r.pos[2] - r.look[2]);
      const close = clamp(1 - (dist - 3) / 7, 0, 1); cine = close > 0.3;
      amt = r.dof ?? lerp1(T.dofPlay, T.dofTalk, close); range = lerp1(T.dofPlayRangeM, Math.max(T.dofTalkRangeM, dist * 0.25), close); near = close * 0.6;
    } else if (C.cine && C.shot) {
      const s = C.shot.subj; dist = cam.position.distanceTo(s ? this.faceOf(s) : C.look); cine = true;
      amt = T.dofTalk; range = T.dofTalkRangeM + dist * 0.1 + (C.shot.group ? 1.5 : 0); near = C.shot.kind === 'ots' ? 0.5 : 0.7;
    } else { dist = cam.position.distanceTo(C.focus); amt = T.dofPlay; range = T.dofPlayRangeM + (this.fighting ? 20 : 0); }
    amt *= k;
    const jump = this.fixedCam ? Math.abs(dist - D.focus) > dist * 0.5 : C.cut || dt === 0 && !D.amount;
    if (jump || !D.amount) { D.focus = dist; D.amount = amt; D.range = range; D.near = near; }
    else { const r = T.dofPullRate; D.focus = damp(D.focus, dist, r, dt); D.amount = damp(D.amount, amt, r, dt); D.range = damp(D.range, range, r, dt); D.near = damp(D.near, near, r, dt); }
    if (!k) D.amount = 0;
    D.cine = cine;
  }

  lights(dt, focus) {
    const W = this.W, g = this.g; if (!W) return; const n = Math.max(0, g.q.lights - 1);
    if ((this.lampT -= dt) <= 0) { this.lampT = 0.5; this.lamps = W.lamps.filter(l => l.always || W.lampK > 0.3).map(l => [Math.hypot(l.x - focus.x, l.z - focus.z), l]).sort((a, b) => a[0] - b[0]).slice(0, n).map(l => l[1]); }
    for (let i = 0; i < n; i++) { const L = g.lights[i], s = this.lamps[i]; if (!s) { L.intensity = 0; continue; } L.position.set(s.x, s.y, s.z); L.color.copy(s.color); L.distance = s.d; L.intensity = s.I * (s.always ? 1 : W.lampK) * (W.lampShare ?? 1) * (s.color.r > s.color.b ? 0.9 + Math.sin(this.time * 11 + s.fl) * 0.06 + Math.sin(this.time * 23 + s.fl) * 0.04 : 1); }
  }

  frame(dt, draw = true) {
    this.time += dt; lib.time.value = this.time; tickKit(this.time); this.fx.flashK = this.opts.flash;
    if (this.timers?.length) { for (const t of this.timers) if ((t.t -= dt) <= 0) t.fn(); this.timers = this.timers.filter(t => t.t > 0); }
    let focus = this.cam.focus;
    if (this.m && this.W && !this.loading) { this.sync(dt); this.updateCam(dt); focus = this.m.w.p; } else if (!this.m) this.g.shift(0, 0);
    Body.shaded = this.g.q.post && this.g.q.ao > 0;
    this.lights(dt, focus); this.fx.update(dt, this.W ? focus : null);
    const G = this.g.grade;
    if (this.fx.struck) { this.boltV = 1; this.onThunder?.(); }
    this.boltV = Math.max(0, this.boltV - dt * 3); this.hurt = Math.max(0, this.hurt - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 0.8);
    if (this.W) { this.g.skyU.uFlash.value = this.boltV * this.opts.flash; this.g.sun.intensity = this.W.baseI + this.boltV * 3 * this.opts.flash; }
    const p = this.m?.w.p, low = p && !p.dead && p.hp < p.maxHp * 0.3 && this.fighting ? 0.35 + Math.sin(this.time * 5) * 0.1 : 0;
    G.hurt = Math.max(this.hurt * 0.8, low) * (0.4 + 0.6 * this.opts.flash); G.flash = this.flashV * 0.5 * this.opts.flash;
    G.glow = damp(G.glow, p && (p.surge || p.mode === 'fly') ? 1 : 0, 3, dt);
    G.desat = damp(G.desat, this.m?.phase === 'failed' ? 0.8 : this.m?.ui?.mode === 'resolve' ? 0.45 : 0, 3, dt);
    this.focusPull(dt); this.g.followSun(focus);
    // faces in conversation get a little light of their own, more in dark places
    const lit = this.W && (this.fixedCam ? this.g.dof.cine : this.cam.cine);
    this.keyK = damp(this.keyK || 0, lit ? 1 : 0, 6, dt);
    LIGHT.uClear.value = this.m && this.cam.cine && !this.fixedCam ? Math.min(8, this.g.cam.position.distanceTo(this.cam.look) + 0.6) : 0;
    if (this.W) { const g = this.g, need = clamp(1.1 - g.sun.intensity * 0.22, 0.35, 0.9); LIGHT.uKeyC.value.copy(g.sun.color).lerp(WARM, 0.6).multiplyScalar(this.keyK * need * T.talkFill / Math.max(0.8, G.exposure)); }
    this.g.holdMeter = this.boltV > 0;
    this.g.blurK = Math.min(this.opts.shake, this.opts.dof ? 1 : 0);
    if (draw) this.g.render(dt); else { this.g.time += dt; this.g.cut = true; }
  }
  project(x, y, z, out = {}) { const v = tmp.set(x, y, z).project(this.g.cam); out.x = (v.x * 0.5 + 0.5) * this.g.w; out.y = (-v.y * 0.5 + 0.5) * this.g.h; out.on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; out.behind = v.z > 1; return out; }
}
const WARM = new THREE.Color(1, 0.9, 0.8), WHOLE = new THREE.Color('#60b0ff'), HURT = new THREE.Color('#ff4020'), tmpC = new THREE.Color();
const POSED = new Set([...POSES, 'talk']);
const NET_AS = { thrust2: 'thrust', sweep: 'thrust', drive: 'thrust', hook: 'heavy', brisk: 'walk', trot: 'jog', strafeL: 'walk', strafeR: 'walk', back: 'walk', punch: 'slash1', jab: 'slash2', channel: 'guard', carry: 'walk', ...Object.fromEntries(POSES.map(q => [q, 'idle'])) };
/** Soldiers stand to attention, scholars clasp their hands. */
const BEARING = { Dalinar: 'behind', Jasnah: 'behind', Navani: 'clasp', Adolin: 'hip', Taravangian: 'clasp', Szeth: 'stand', Wit: 'hip', Sadeas: 'behind', Nale: 'behind', Teft: 'fold', Lopen: 'hip', Rock: 'akimbo', Lift: 'hip', Rysn: 'clasp' };
function stanceOf(name, look) {
  if (BEARING[name]) return BEARING[name];
  const has = p => look.parts?.includes(p);
  return stance(name || '', has('cuirass') || has('plate') || has('carapace') ? 'stern' : has('gown') || has('robe') || has('skirt') ? 'gentle' : has('vest') ? 'easy' : 'any');
}
const tmp = V(), LIPS = [0, 0, 0], lerp1 = (a, b, t) => a + (b - a) * t;
const MOOD = { oath: moodCode('stern', 3), resolve: moodCode('weary', 3), focus: moodCode('stern', 1), strike: moodCode('anger', 2), hurt: moodCode('pain', 2) };
/** Whether someone at `q` stands in the line of sight from `a` to `b`. */
function blocks(a, b, q, r) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / l2;
  if (t > 0.92 || t < -0.3) return false; const k = Math.max(0, t); return Math.hypot(a.x + dx * k - q.x, a.z + dz * k - q.z) < r;
}
const TALLD = new Set(['door', 'statue', 'banner', 'weapon', 'cage', 'pool', 'map', 'furniture', 'crate', 'throne', 'chair', 'table', 'tent', 'brazier', 'fire', 'bones', 'instrument']);
const CROWD = { city: ['commoner_m', 'commoner_f', 'noble_f', 'soldier', 'merchant', 'thaylen_m'], market: ['merchant', 'commoner_f', 'commoner_m', 'thaylen_f', 'azish', 'child'], warcamp: ['soldier', 'bridgeman', 'officer', 'soldier'], tavern: ['commoner_m', 'commoner_f', 'soldier', 'rogue'], palace: ['noble_m', 'noble_f', 'officer', 'noble_f'], village: ['commoner_f', 'commoner_m', 'child'], tower: ['soldier', 'scholar_f', 'commoner_m', 'ardent'], shadesmar: ['spren_m', 'spren_f', 'cryptic'] };
const TALL = new Set(['pillar', 'column', 'house', 'tent', 'pavilion', 'tree', 'tree2', 'shelf', 'stalagmite', 'ruinwall', 'obelisk', 'chrysalis', 'mast']);
