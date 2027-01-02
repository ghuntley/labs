// Draws a chapter or an arena match: world, cast, marks, effects and camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { buildWorld, prop, disposeTree } from './gfx/world.js';
import { lookFor } from './gfx/looks.js';
import { Actor, loadCast } from './gfx/actors.js';
import { kit, trimTextures } from './gfx/assets.js';
import { G } from './gfx/materials.js';
import * as FX from './gfx/fx.js';
import { T, FEEL } from '../core/tuning.js';
import { layout, hit, screens } from '../core/layouts.js';
import { lookOf, factionLook, folkLook, thing, CAST } from '../core/cast.js';
import { FACTIONS } from '../core/powers.js';
import { PH, BOT0, isOpen } from '../core/arena.js';
import { ARENA } from '../core/field.js';
import { clamp, damp, turn, lerp, smooth, rng } from '../core/util.js';

const GOLD = 0xffc060, RIVAL = 0xff7040, LORE = 0x70e0c0, DIM = 0x807868;
const fcol = f => new THREE.Color(FACTIONS[f].color).getHex();
const SIDES = [0, 4, 3];
const V = () => new THREE.Vector3();

export class View {
  constructor(canvas, level, ease = 0) {
    this.R = new Renderer(canvas, level, ease); this.fx = new FX.Fx(this.R.scene, this.R.q);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1, autoCam: true };
    this.time = 0; this.yaw = 0; this.pitch = 0.22; this.zoom = 1; this.trauma = 0; this.flash = 0; this.flashC = [1, 1, 1]; this.warp = 0; this.fade = 0; this.stop = 0;
    this.camPos = V(); this.camAt = V(); this.focus = V(); this.tmp = V(); this.fov = T.fovDeg; this.manualT = 0; this.cine = null; this.gen = 0;
    this.ents = new THREE.Group(); this.R.scene.add(this.ents); this.actors = []; this.marks = {}; this.peers = new Map(); this.r = rng(7);
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshStandardMaterial({ color: 0x331111, emissive: 0xff4020, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }));
    this.orb.visible = false; this.R.scene.add(this.orb);
    this.blob = this.makeBlob();
  }
  async init() { await Promise.all([this.R.init(), kit(), loadCast()]); }
  makeBlob() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(1.3, 1.3); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const soft = mat.clone(); soft.opacity = 0.6;
    return { geo, mat, soft };
  }

  async setQuality(level, bare = false) {
    const key = bare ? null : this.key; this.clear(); this.world?.dispose(); this.world = null; this.key = null;
    this.R.setQuality(level); this.fx.dispose(); this.fx = new FX.Fx(this.R.scene, this.R.q);
    if (key) await this.load(...key.split('|'));
  }

  async load(env, mood) {
    const key = env + '|' + mood; if (this.key === key && this.world) return;
    const L = layout(env, mood), look = lookFor(L, mood);
    this.clear(); this.world?.dispose(); this.world = null; this.key = key;
    await this.R.setLook(look); this.R.sky.visible = !L.shell;
    this.world = await buildWorld(L, look, this.R.q); this.R.scene.add(this.world.root);
    this.L = L; this.look = look; this.fx.setScene(L, look);
    // a soft key that only touches the cast, so faces stay readable indoors and at night
    G.uFill.value.set(look.stars || L.space ? 0xa8c0ff : 0xffd8b0).multiplyScalar(L.indoor ? ((look.sunI ?? 3) < 2 ? 0.55 : 0.35) : look.stars ? 0.3 : L.space ? 0.6 : 0.12);
    this.statues?.forEach(a => a.dispose()); this.statues = [];
    const n = this.R.q.detail ? L.statues.length : Math.min(3, L.statues.length);
    await Promise.all(L.statues.slice(0, n).map(async s => {
      const a = await Actor.create({ body: s.body, stone: 1, c1: s.bronze ? 0x8a6a40 : 0xd8d0c4, suitK: s.bronze ? 1 : 0, pose: s.pose, poseT: s.t, scale: s.scale });
      a.root.position.set(s.x, s.y, s.z); a.root.rotation.y = s.ry; this.world.root.add(a.root); this.statues.push(a);
    }));
    this.camCols = screens(L);
  }
  // Handhelds have little graphics memory to spare for places already left.
  trim() { if (this.R.handheld || this.trimming) trimTextures(this.R.scene); }
  ground(x, z) { const w = this.world; return w?.T && !this.L.high && !this.L.space ? Math.max(w.T.height(x, z), -0.5) * (Math.hypot(x, z) > 20 ? 1 : 0) : 0; }

  clear() {
    this.gen++;
    for (const a of this.actors) a.dispose(); this.actors = [];
    for (const c of [...this.ents.children]) { if (c.userData.prop) disposeTree(c); else FX.disposeFx(c); }
    this.marks = {}; this.peers.clear(); this.me = this.rival = this.loctor = this.foe = null; this.game = null; this.orb.visible = false; this.fx.clear(); this.pmarks = null; this.crowd = [];
    this.R.fx.dof = 0; this.warp = 0; this.flash = 0; this.trauma = 0;
  }
  async actor(look, x, z, yaw = 0) {
    const gen = this.gen, a = await Actor.create(look);
    if (gen !== this.gen) { a.dispose(); return null; }
    a.root.position.set(x, this.ground(x, z), z); a.root.rotation.y = yaw; a.prev.copy(a.root.position);
    if (this.L.space) { a.float = true; a.play('float', 0); a.hover = 0.3 + this.r() * 0.5; }
    // contact shade underfoot, so that figures sit on the floor even out of the sun
    if (!this.L.space && !look.ghost) { const lit = this.R.sun.castShadow, b = new THREE.Mesh(this.blob.geo, lit ? this.blob.soft : this.blob.mat); b.position.y = 0.05; if (lit) b.scale.setScalar(0.85); a.root.add(b); a.blob = b; }
    a.update(0.016); this.ents.add(a.root); this.actors.push(a); return a;
  }
  drop(a) { if (!a) return; a.dispose(); this.actors = this.actors.filter(x => x !== a); }
  async object(list, x, z, yaw = 0) {
    const gen = this.gen, o = await prop(list); if (gen !== this.gen) { disposeTree(o); return null; }
    o.userData.prop = true; o.position.set(x, this.ground(x, z), z); o.rotation.y = yaw; this.ents.add(o); return o;
  }
  mark(x, z, color, { r = 1.3, sides = 0, h = 6, shape = 0, y = 2.5, beam = true } = {}) {
    const g = new THREE.Group(); g.position.set(x, this.ground(x, z), z);
    const s = FX.sigil(color, r, sides), b = beam ? FX.beam(color, this.L.indoor ? Math.min(h, (this.L.ceil || 6) - 0.5) : h * 1.5, 0.55) : null, m = FX.gem(color, shape, 1); m.position.y = y;
    g.add(s, m); if (b) g.add(b); g.userData = { s, b, m, y, color }; this.ents.add(g); return g;
  }
  tint(g, color) { const u = g.userData; if (u.color === color) return; u.color = color; FX.setColor(u.s, color); if (u.b) FX.setColor(u.b, color, 1.0); u.m.material.color.set(color).multiplyScalar(3 * this.fx.gain); }

  myLook(g) { const base = lookOf('erasmas', g.mode === 'arena' ? 40 : g.id, this.L); return g.f ? factionLook(base, g.f) : base; }

  async populate(g) {
    this.clear(); this.game = g; const gen = this.gen, jobs = [];
    this.yaw = g.p.yaw + Math.PI; this.pitch = 0.2; this.snap = true; this.introT = 0; this.camDist = T.camDistM;
    jobs.push(this.actor(this.myLook(g), g.p.x, g.p.z, g.p.yaw).then(a => { if (a) { this.me = a; this.meF = g.f; } }));
    this.orb.visible = !this.L.space && g.mode === 'chapter'; this.orb.material.emissive.set(g.f ? fcol(g.f) : 0xff4020);
    if (g.mode === 'chapter') {
      const rc = g.f ? fcol(g.rival.f) : RIVAL; this.rcol = rc;
      jobs.push(this.actor(lookOf(g.rival.key, g.id, this.L), g.rival.x, g.rival.z, g.rival.yaw).then(a => { if (a) { this.rival = a; a.aura(rc, 0.4); } }));
      this.marks.src = g.src.map(s => {
        const m = { g: this.mark(s.x, s.z, GOLD, { r: s.solid + 1.1, sides: 6, y: s.person ? 2.45 : 2.9 }) };
        if (s.person) jobs.push(this.actor(lookOf(s.who, g.id, this.L), s.x, s.z, s.yaw).then(a => { m.a = a; if (a) { m.g.userData.y = a.height + 0.6; if (a.look.ghost) a.aura(0x60c0ff, 1); } }));
        else jobs.push(this.object(thing(s.who, g.id), s.x, s.z, s.yaw).then(o => { m.o = o; if (o) { const bb = new THREE.Box3().setFromObject(o); m.g.userData.y = clamp(bb.max.y + 0.5, 1.8, 4); } }));
        return m;
      });
      this.marks.lore = g.lore.map(l => { const m = FX.gem(LORE, 0, 0.7); m.position.set(l.x, this.ground(l.x, l.z) + 1, l.z); this.ents.add(m); return m; });
      this.marks.motes = g.motes.map(o => { const m = FX.gem(0xffd890, 1, 0.55); m.position.set(o.x, 1, o.z); this.ents.add(m); return m; });
      // bystanders
      const n = Math.min(this.R.q.crowd, this.L.crowd.length + (this.L.folk && !this.L.indoor ? 2 : 0));
      for (let i = 0; i < n; i++) {
        const c = this.L.crowd[i] || [this.L.spots[20 + i]?.x ?? 0, this.L.spots[20 + i]?.z ?? 0], s = this.L.nav.snap(c[0], c[1]);
        if (g.src.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 2.5)) continue;
        const look = folkLook(this.L.folk, g.id * 10 + i); if (g.ch.mood === 'night' && this.L.id === 'meadow' && i % 2) look.idle = 'dance';
        jobs.push(this.actor(look, s.x, s.z, this.r() * 6.28).then(a => { if (a) { a.wander = i % 2 === 0 && look.idle !== 'dance' ? { t: 2 + i * 2, path: null } : null; this.crowd.push(a); } }));
      }
    } else {
      this.marks.st = ARENA.map(([x, z]) => { const m = this.mark(x, z, GOLD, { r: 2.2, sides: 6, h: 14, y: 2.6 }); m.visible = false; jobs.push(this.object([{ k: 'lectern', s: 1.3 }], x, z, Math.atan2(-x, -z))); return m; });
    }
    await Promise.all(jobs);
    if (gen === this.gen) this.trim();
    return gen === this.gen;
  }

  // ------------------------------------------------------------ events
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  pulse(c, a = 0.25) { const k = new THREE.Color(c); this.flashC = [k.r, k.g, k.b]; this.flash = Math.max(this.flash, a); }
  handle(g, e) {
    const fx = this.fx, p = g.p, me = this.me, y = this.ground(p.x, p.z), mc = g.f ? fcol(g.f) : GOLD;
    switch (e.type) {
      case 'dash': if (!this.L.space) fx.dust(p.x, y, p.z, 8); else fx.burst(p.x, 1.2, p.z, 0xa0c0ff, 12, 2); if (me && !this.L.space) { me.act('roll', 2.6); me.cur.cancel = false; } break;
      case 'step': if (p.speed > 6 && (this.L.surface === 'sand' || this.L.surface === 'snow')) fx.dust(p.x, y, p.z, 2, this.L.surface === 'snow' ? 0xffffff : 0xa08a70, 0.6, 0.5, 0.25); break;
      case 'mote': fx.burst(e.x, 1, e.z, 0xffd890, 8, 2.5, { life: 0.5, size: 0.15 }); break;
      case 'lore': fx.rise(e.x, 0, e.z, LORE, 30, 0.8); fx.wave(e.x, e.z, LORE, 3); break;
      case 'insight': fx.rise(p.x, y, p.z, mc, 10, 0.5, { life: 0.8 }); break;
      case 'read': { const c = e.first ? GOLD : 0xc0b090; fx.wave(e.x, e.z, c, 3.5, 0.9, 6); fx.burst(e.x, 1.5, e.z, c, e.first ? 28 : 10, 3.5); fx.rise(e.x, 0, e.z, c, 20, 1);
        const m = this.marks.src?.[e.i]; if (me && m && !m.a) me.act('interact', 1.4); break; }
      case 'rivalClaim': fx.wave(e.x, e.z, this.rcol, 3.5); fx.burst(e.x, 1.5, e.z, this.rcol, 16, 3); break;
      case 'power': case 'rivalPower': {
        const mine = e.type === 'power', c = fcol(e.f), a = mine ? me : this.rival, b = mine ? p : g.rival;
        a?.act('cast', 1); this.powerFx(e.key, c, e.f, mine ? e.x : b.x, mine ? e.z : b.z, e.tx ?? (e.key === 'shift' ? b.x : undefined), e.tz ?? b.z, e);
        if (mine) { this.pulse(c, 0.12); if (e.key === 'shift' || e.key === 'foresee' || e.key === 'revise') this.warp = 1; this.shake(0.2); }
        break; }
      case 'chosen': this.reskin(g); fx.pillar(p.x, p.z, mc, 20, 2.5, 1.6); fx.wave(p.x, p.z, mc, 12, 1.4, SIDES[g.f]); fx.dome(p.x, 1, p.z, mc, 8, 1.2); fx.burst(p.x, 1, p.z, mc, 80, 8, { life: 1.4 }); this.pulse(mc, 0.3); this.warp = 1; this.shake(0.4); break;
      case 'phase': this.onPhase(g, e.ph); break;
      case 'gate': fx.burst(e.x, 1.7, e.z, 0x80d0ff, 36, 6); fx.wave(e.x, e.z, 0x80d0ff, 5); break;
      case 'pick': fx.burst(e.x, 1, e.z, GOLD, 14, 3); break;
      case 'deliver': fx.wave(e.x, e.z, GOLD, 5); fx.rise(e.x, 0, e.z, GOLD, 30, 1.2); break;
      case 'impact': { const c = { fire: 0xff6020, blast: 0xffa040, ice: 0xa0d0ff, crack: 0x80c0ff, debris: 0xc0c0ff }[e.kind] || 0xff8040; fx.burst(e.x, 0.3, e.z, c, 30, 7, { grav: 9, up: 3 }); fx.dust(e.x, 0, e.z, 10, e.kind === 'fire' || e.kind === 'blast' ? 0x302820 : 0xdde8ff, 3, 1.8, 0.5); fx.wave(e.x, e.z, c, 3.5, 0.5); if (Math.hypot(e.x - p.x, e.z - p.z) < 10) this.shake(0.25); break; }
      case 'hurt': this.shake(0.6); this.pulse(0xff3010, 0.3); me?.act('hit', 1); if (FEEL.hitStop) this.stop = T.hitStopMs / 1000; break;
      case 'caught': this.pulse(0xff2010, 0.35); this.fade = 0.8; this.snap = true; break;
      case 'windup': this.foe?.hold('guard'); break;
      case 'vlor': {
        const f = this.foe; if (!f || !me) break; const mx = (p.x + f.root.position.x) / 2, mz = (p.z + f.root.position.z) / 2;
        if (e.res === 'perfect' || e.res === 'good') { me.act(e.side < 0 ? 'jab' : e.res === 'perfect' ? 'hook' : 'cross', 1.5); f.act(e.res === 'perfect' ? 'stagger' : 'hitHead', 1.3); fx.burst(mx, 1.4, mz, e.res === 'perfect' ? GOLD : 0xffffff, e.res === 'perfect' ? 36 : 16, 5, { life: 0.4 }); this.shake(e.res === 'perfect' ? 0.4 : 0.2); if (FEEL.hitStop) this.stop = T.hitStopMs / 1000 * (e.res === 'perfect' ? 1.4 : 0.8); if (e.res === 'perfect') fx.wave(mx, mz, GOLD, 3, 0.4); }
        else { f.act(e.side < 0 ? 'cross' : 'jab', 1.5); me.act('hit', 1); this.shake(0.45); this.pulse(0xff3010, 0.22); }
        break; }
      case 'note': if (e.res !== 'miss') { fx.rise(p.x, y, p.z, e.res === 'perfect' ? GOLD : 0xc0d0ff, e.res === 'perfect' ? 14 : 6, 1.2); if (e.res === 'perfect' && e.combo % 4 === 0) fx.wave(p.x, p.z, GOLD, 6, 0.8, 8); this.wind = (this.wind || 0) + 0.25; } break;
      case 'good': fx.burst(p.x, 1.6, p.z, 0x90e0a0, 16, 3); break;
      case 'praxisEnd': fx.wave(p.x, p.z, GOLD, 8, 1, 8); fx.rise(p.x, y, p.z, GOLD, 50, 1.5); if (me) { me.hold(null); me.carry = me.sneak = false; if (e.score > 0.6) me.act('yes', 1.5); } break;
      case 'answer': { const at = g.D.at; if (e.ok) { fx.stream(p.x, 1.4, p.z, at.x, 1.4, at.z, mc, 30); fx.wave(at.x, at.z, mc, 3); this.loctor?.act('yes', 1.6); me?.act('cast', 1); } else { fx.burst(p.x, 1.4, p.z, 0xff5030, 14, 2.5); this.loctor?.act('cast', 1); this.shake(0.15); } break; }
      case 'saved': fx.dome(p.x, 1, p.z, fcol(2), 2.5); this.warp = 0.8; break;
      case 'end': if (e.won) { fx.rise(p.x, y, p.z, GOLD, 80, 2, { life: 2 }); fx.pillar(p.x, p.z, GOLD, 14, 2, 1.5); } break;
      // arena
      case 'a_claim': case 'a_read': { const c = fcol(e.f); fx.wave(e.x, e.z, c, e.type === 'a_claim' ? 6 : 3, 0.8, SIDES[e.f]); fx.burst(e.x, 1.6, e.z, c, e.type === 'a_claim' ? 40 : 12, 5); if (e.type === 'a_claim') fx.pillar(e.x, e.z, c, 16, 2); break; }
      case 'a_revise': case 'a_misdirect': case 'a_foresee': case 'a_shift': {
        const key = e.type.slice(2), c = fcol(e.f), a = e.mine ? me : this.peers.get(e.who)?.a, b = e.mine ? p : g.pos.get(e.who); if (!b) break;
        a?.act('cast', 1);
        if (key === 'revise') this.powerFx(key, c, e.f, b.x, b.z, e.b < 9 ? e.x : b.x, e.b < 9 ? e.z : b.z, {});
        else if (key === 'shift') this.powerFx(key, c, e.f, e.fx ?? b.x, e.fz ?? b.z, b.x, b.z, {});
        else this.powerFx(key, c, e.f, b.x, b.z, undefined, 0, { big: true });
        if (e.mine) { this.pulse(c, 0.12); this.warp = 0.8; this.shake(0.2); }
        break; }
      case 'a_right': if (e.mine) { fx.burst(0, 4, 0, fcol(e.f), 60, 9, { life: 1.2 }); fx.wave(0, 0, fcol(e.f), 14, 1, SIDES[e.f]); } else fx.burst(e.x, 2, e.z, fcol(e.f), 10, 3); break;
      case 'a_wrong': if (e.mine) { this.shake(0.2); this.pulse(0x400000, 0.25); } break;
      case 'a_saved': fx.dome(e.x, 1, e.z, fcol(2), 2.5); break;
      case 'aend': if (e.winner) { const c = fcol(e.winner); fx.pillar(0, 0, c, 40, 5, 3); fx.wave(0, 0, c, 26, 2, SIDES[e.winner]); for (let i = 0; i < 6; i++) fx.burst(Math.cos(i) * 10, 6, Math.sin(i) * 10, c, 40, 8, { life: 1.6 }); } break;
      case 'emote': { const b = e.mine ? p : this.peers.get(e.id)?.a?.root.position; if (b) fx.rise(b.x, 1.5, b.z, 0xffffff, 10, 0.4, { life: 0.8 }); const a = e.mine ? me : this.peers.get(e.id)?.a; a?.act('yes', 1.5); break; }
    }
  }
  powerFx(key, c, f, x, z, tx, tz, e) {
    const fx = this.fx;
    if (key === 'focus') { fx.wave(x, z, c, 14, 1.2, 6); fx.rise(x, 0, z, c, 30, 0.8); }
    else if (key === 'revise') { fx.stream(tx, 1.5, tz, x, 1.3, z, c, 50); fx.wave(tx, tz, c, 6, 1, 4); fx.pillar(tx, tz, c, 14, 2, 1.2); fx.burst(tx, 1.5, tz, c, 50, 6); fx.dome(tx, 1, tz, c, 3); }
    else if (key === 'misdirect') { fx.wave(x, z, c, e.big ? 22 : 12, 1.1, 4); fx.dome(x, 1, z, c, e.big ? 14 : 6, 1); if (tx !== undefined) { fx.stream(x, 1.5, z, tx, 1.6, tz, c, 40); fx.rise(tx, 1, tz, c, 40, 0.8, { life: 2 }); } }
    else if (key === 'foresee') { fx.wave(x, z, c, 16, 1.3, 3); fx.dome(x, 1, z, c, 5, 1); fx.rise(x, 0, z, c, 50, 1.2, { life: 1.6 }); }
    else if (key === 'shift') { fx.burst(x, 1, z, c, 40, 5); fx.dome(x, 1, z, c, 2.5, 0.6); if (tx !== undefined && Math.hypot(tx - x, tz - z) > 0.5) { for (let i = 0; i <= 8; i++) fx.burst(lerp(x, tx, i / 8), 1, lerp(z, tz, i / 8), c, 6, 1.5, { life: 0.6, grav: 0 }); fx.burst(tx, 1, tz, c, 40, 5); fx.wave(tx, tz, c, 5, 0.7, 3); fx.pillar(tx, tz, c, 10, 1.5); } else { fx.wave(x, z, c, 6, 0.8, 3); fx.pillar(x, z, c, 10, 1.5); } }
  }
  async reskin(g) { const old = this.me; this.meF = g.f; const a = await this.actor(this.myLook(g), g.p.x, g.p.z, g.p.yaw); if (a) { this.drop(old); this.me = a; this.orb.material.emissive.set(fcol(g.f)); } }

  onPhase(g, ph) {
    if (ph === 'study') { this.introT = 0; }
    if (ph === 'praxis') this.buildPraxis(g);
    if (ph !== 'praxis' && this.pmarks) { for (const o of this.pmarks.all) o.userData.prop ? disposeTree(o) : FX.disposeFx(o); this.pmarks.extra.forEach(a => this.drop(a)); this.pmarks = null; this.foe = null; if (this.me) { this.me.hold(null); this.me.carry = this.me.sneak = false; } }
    if (ph === 'dialog') {
      const at = g.D.at, who = g.D.who;
      // if that person already stands in the scene, they step over
      for (const [i, s] of g.src.entries()) if (s.who === who && this.marks.src[i].a) this.marks.src[i].a.root.visible = false;
      const yaw = Math.atan2(g.p.x - at.x, g.p.z - at.z);
      if (who === g.rival.key && this.rival) { this.loctor = this.rival; this.loctor.root.position.set(at.x, this.ground(at.x, at.z), at.z); this.loctor.root.rotation.y = yaw; this.loctor.root.visible = true; }
      else this.actor(lookOf(who, g.id, this.L), at.x, at.z, yaw).then(a => { if (a) { this.loctor = a; if (a.look.ghost) a.aura(0x60c0ff, 1); } });
      this.marks.dlg = FX.sigil(g.f ? fcol(g.f) : GOLD, 2.8, g.D.duel ? 8 : 6, 0.05); this.marks.dlg.u.uA.value = 0.45; this.marks.dlg.position.set((g.p.x + at.x) / 2, this.ground(g.p.x, g.p.z) + 0.08, (g.p.z + at.z) / 2); this.ents.add(this.marks.dlg);
      const a = Math.atan2(g.p.x - at.x, g.p.z - at.z); this.dlgA = this.bestAngle((g.p.x + at.x) / 2, (g.p.z + at.z) / 2, a, [1.2, -1.2, 0.8, -0.8, 1.9, -1.9, 2.4, -2.4], 7);
    }
  }
  bestAngle(x, z, base, offs, dist) { let best = base, br = -1; for (const o of offs) { const a = base + o, r = this.reach(x, z, Math.sin(a), Math.cos(a), dist, 0.5); if (r >= dist - 0.01) return a; if (r > br) { br = r; best = a; } } return best; }

  buildPraxis(g) {
    const P = g.P, M = this.pmarks = { all: [], extra: [], list: [], haz: new Map() };
    const add = o => { M.all.push(o); if (!o.parent) this.ents.add(o); return o; };
    if (P.kind === 'course') {
      let prev = g.p; M.list = P.gates.map(q => { const o = add(FX.gate(0x80d0ff)); o.position.set(q.x, this.ground(q.x, q.z), q.z); o.rotation.y = Math.atan2(q.x - prev.x, q.z - prev.z); prev = q; const b = FX.beam(0x80d0ff, this.L.indoor ? 5 : 16, 1.2); o.add(b); o.userData.b = b; return o; });
    } else if (P.kind === 'stealth') {
      M.list = P.goals.map(q => add(this.mark(q.x, q.z, 0x80d0ff, { r: 1.8, h: 10 })));
      M.cones = P.guards.map(w => { const c = add(FX.cone(0xffb040, T.watchRangeM)); this.actor(lookOf(P.def.guard, g.id, this.L), w.x, w.z, w.yaw).then(a => { if (!a) return; if (this.pmarks !== M) return this.drop(a); M.extra.push(a); w.body = a; a.aura(0xff5030, 0.6); }); return c; });
    } else if (P.kind === 'gather') {
      M.dest = add(this.mark(P.dest.x, P.dest.z, 0x80d0ff, { r: 1.8, sides: 6, h: 8, y: 2.4 }));
      this.object([{ k: 'stand' }], P.dest.x, P.dest.z).then(o => o && (this.pmarks === M ? add(o) : disposeTree(o)));
      M.list = P.items.map(it => { const o = add(this.mark(it.x, it.z, GOLD, { r: 0.9, h: 3, y: 1.6 }));
        this.object(P.def.item === 'bowl' ? [{ k: 'stand', s: 0.8 }, { k: 'bowl', y: 0.76, s: 1.5 }] : [{ k: 'bucket', s: 1.6 }, { k: 'bloom', s: 1.6, tint: 0xff9040 }], it.x, it.z).then(q => { if (!q) return; if (this.pmarks !== M) return disposeTree(q); add(q); o.userData.o = q; }); return o; });
    } else if (P.kind === 'vlor') {
      const s = add(FX.sigil(0xff6040, 3, 8, 0.1)); s.u.uA.value = 0.5; s.position.set(g.p.x, 0.08, g.p.z - 1);
      this.actor({ ...lookOf(P.foe.key, g.id, this.L), idle: 'guard' }, P.foe.x, P.foe.z, 0).then(a => { if (!a) return; if (this.pmarks !== M) return this.drop(a); M.extra.push(a); this.foe = a; });
      this.snap = true;
    } else if (this.me) {
      this.me.hold({ rhythm: P.def.act === 'wind' ? 'push' : P.def.act === 'scribe' ? 'kneel' : 'channel', track: 'channel', align: 'channel', orbit: 'channel', teglon: 'kneel', graph: 'kneel', cake: 'idle', judge: 'arms', memory: 'arms' }[P.kind] || null);
      const s = add(FX.sigil(g.f ? fcol(g.f) : GOLD, 3, 8, 0.12)); s.u.uA.value = 0.5; s.position.set(g.p.x, this.ground(g.p.x, g.p.z) + 0.08, g.p.z);
    }
  }

  // ------------------------------------------------------------ per frame
  place(a, b, dt, k = 0) {
    const o = a.root; o.position.set(b.x, this.ground(b.x, b.z) + (a.hover ? a.hover + Math.sin(this.time + b.x) * 0.15 : 0), b.z);
    o.rotation.y = k ? turn(o.rotation.y, b.yaw, k, dt) : b.yaw;
  }
  peer(id, look, x, z, yaw) {
    let e = this.peers.get(id);
    if (!e) { e = { a: null }; this.peers.set(id, e); this.actor(look(), x, z, yaw).then(a => { if (!a) return; if (this.peers.get(id) !== e) return this.drop(a); e.a = a; }); }
    e.seen = true; return e;
  }

  update(g, dt, peers = []) {
    if (this.stop > 0) { this.stop -= dt; dt *= 0.1; }
    this.time += dt; const t = this.time, p = g.p;
    if (this.me && g.f !== this.meF && g.mode === 'arena' && g.me) this.reskin(g);
    if (this.me) {
      const a = this.me; this.place(a, p, dt);
      const P = g.P; a.sneak = !!(g.ph === 'praxis' && P?.sneaking); a.carry = !!(g.ph === 'praxis' && P?.carry);
      if (g.ph === 'praxis' && P?.kind === 'vlor' && !P.done) a.hold('guard');
      const glow = g.mode === 'chapter' ? (g.focus > 0 || g.fore > 0 ? 1.2 : g.f ? 0.35 : 0) : (g.me?.fore ? 1.2 : 0.5);
      a.aura(g.daze > 0 || g.me?.lost ? fcol(1) : g.f ? fcol(g.f) : GOLD, g.daze > 0 ? 1 : glow);
      if ((g.focus > 0 || g.fore > 0 || g.me?.fore) && this.r() < dt * 12) this.fx.rise(p.x, 0.2, p.z, g.f ? fcol(g.f) : GOLD, 1, 0.5, { life: 0.7, size: 0.1 });
      a.root.visible = !this.hideMe && this.camPos.distanceTo(this.tmp.set(p.x, a.root.position.y + 1.4, p.z)) > 0.9;
    }
    if (this.me) {
      const o = this.orb, want = this.tmp.set(p.x - Math.cos(p.yaw) * 0.55 + Math.sin(p.yaw) * 0.2, (this.me?.root.position.y || 0) + 2.05 + Math.sin(t * 2) * 0.06, p.z + Math.sin(p.yaw) * 0.55 + Math.cos(p.yaw) * 0.2);
      if (o.position.distanceTo(want) > 8) o.position.copy(want); else o.position.lerp(want, 1 - Math.exp(-6 * dt));
      o.visible = !this.L.space && g.mode === 'chapter' && !this.hideMe && !!this.me?.root.visible && !g.reading && !g.D;
    }
    for (const e of this.peers.values()) e.seen = false;
    if (g.mode === 'chapter') this.drawChapter(g, dt, peers); else this.drawArena(g, dt);
    for (const [id, e] of this.peers) if (!e.seen) { this.drop(e.a); this.peers.delete(id); }

    // animate, cheaper when far away
    const cp = this.R.cam.position; this.frame = (this.frame || 0) + 1;
    this.actors.forEach((a, i) => {
      if (!a.root.visible || a.frozen) return;
      const d = a.root.position.distanceTo(cp); a.acc2 = (a.acc2 || 0) + dt;
      if (a !== this.me) { a.inner.visible = Math.hypot(a.root.position.x - cp.x, a.root.position.z - cp.z) > 1.1 || cp.y > 4; if (a.blob) a.blob.visible = a.inner.visible && a.inner.scale.x > 0.01; }
      if (d > 30 && (this.frame + i) % 3) return; if (d > 70) return;
      a.update(a.acc2, a.sp || 0); a.acc2 = 0;
    });
    if (this.me) this.me.sp = p.speed;
    // clockwork answers the winding
    const cap = this.world.tags.capstan; if (cap && this.wind) { const s = Math.min(this.wind, dt * 0.8); cap.rotation.y += s; this.wind -= s; const m = this.world.tags.meteorite; if (m) m.position.y = Math.min(20, m.position.y + s * 0.5); }
    this.camera(g, dt);
    this.draw(dt);
  }

  anim(m, on, k = 1) {
    m.visible = on; if (!on) return; const u = m.userData;
    u.m.position.y = u.y + Math.sin(this.time * 2 + m.position.x) * 0.12; u.m.rotation.y = this.time * 1.5;
    u.s.u.uA.value = k * 0.8; if (u.b) u.b.u.uA.value = k * 0.9;
  }

  // Drive a mouth from the recorded voice. False when voices are off.
  mouth(a, mine) {
    const V = this.voice; if (!V?.on) { a.mouth = null; return false; }
    a.talk = mine ? 1 : 0; a.mouth = mine ? V.level : 0; return true;
  }
  drawChapter(g, dt, peers) {
    const p = g.p, study = g.ph === 'study', t = this.time, head = this.head || (this.head = V());
    head.set(p.x, (this.me?.root.position.y || 0) + 1.6, p.z);
    // only one body moves its mouth for each voice
    const vo = this.voice, who = vo?.speaker || (vo?.cur?.who ?? null), firstOf = {};
    if (who && who !== 'erasmas' && !(g.D && who === g.D.who) && !(who === g.rival.key && this.rival?.root.visible && !g.reading)) { let bd = 1e9; for (const s of g.src) if (s.who === who) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; firstOf[who] = s.i; } } }
    if (this.me) this.mouth(this.me, who === 'erasmas');
    g.src.forEach((s, i) => {
      const m = this.marks.src[i]; if (!m) return;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      this.anim(m.g, study && s.open && !s.read, g.daze > 0 ? 0.15 : 1);
      if (m.g.visible) { this.tint(m.g, s.owner === 2 ? this.rcol : s.peer ? 0xc080ff : s.owner === 1 ? fcol(g.f) : GOLD); if (m.g.userData.b) m.g.userData.b.visible = d > 4; }
      if (m.a) {
        const talking = g.reading?.s === s, voiced = this.mouth(m.a, s.who === who && (talking || !g.reading || g.reading.s.who !== who) && (talking || firstOf[who] === i));
        if (!voiced) m.a.talk = talking && g.reading.t < 6 ? 1 : 0;
        m.a.lookAt = d < 8 ? head : null;
        if (!m.a.frozen && d < 6) { m.a.root.rotation.y = turn(m.a.root.rotation.y, Math.atan2(p.x - s.x, p.z - s.z), 4, dt); m.a.hold((voiced ? m.a.talk > 0 : talking) ? 'talk' : null); }
        if (g.ph === 'praxis' && g.P.world) m.a.root.visible = false; else if (g.ph !== 'dialog' && g.ph !== 'outro' && g.ph !== 'done') m.a.root.visible = true;
        else if (Math.hypot(s.x - p.x, s.z - p.z) < 4) m.a.root.visible = false;
      }
      if (m.o) m.o.visible = !(g.ph === 'praxis' && g.P.world) && !(g.D && (Math.hypot(s.x - p.x, s.z - p.z) < 4.5));
    });
    const see = g.focus > 0 || g.fore > 0;
    g.lore.forEach((l, i) => { const m = this.marks.lore[i], d = Math.hypot(l.x - p.x, l.z - p.z); m.visible = study && !l.got && (see || d < 9); m.position.y = this.ground(l.x, l.z) + 1 + Math.sin(t * 2 + i) * 0.15; m.rotation.y = t; m.scale.setScalar(see ? 1.4 : 0.4 + 0.5 * smooth(9, 3, d)); if (study && !l.got && d < 16 && this.r() < dt * (see ? 12 : 3)) this.fx.rise(l.x, 0.3, l.z, LORE, 1, 0.4, { life: 1.5 }); });
    g.motes.forEach((o, i) => { const m = this.marks.motes[i]; m.visible = study && !o.got; if (m.visible) { m.position.set(o.x, this.ground(o.x, o.z) + 0.9 + Math.sin(t * 3 + i) * 0.1, o.z); m.rotation.y = t * 2 + i; } });

    if (this.rival && this.rival !== this.loctor) {
      const R = g.ph === 'praxis' && g.P.rival ? g.P.rival : g.rival;
      this.rival.root.visible = study || g.ph === 'intro' || (g.ph === 'praxis' && !!g.P.rival);
      this.place(this.rival, R, dt, 12); this.rival.sp = R.speed; this.mouth(this.rival, who === g.rival.key);
      this.rival.aura(this.rcol, g.rival.lost > 0 ? 1.5 : 0.4);
      if (g.rival.lost > 0 && this.r() < dt * 15) this.fx.rise(R.x, 1.8, R.z, fcol(1), 1, 0.4, { life: 0.6 });
    }
    if (this.loctor) { const D = g.D; this.loctor.sp = 0; this.loctor.lookAt = head; if (!this.mouth(this.loctor, who === D.who)) this.loctor.talk = g.ph === 'dialog' && !D.shown && D.t < 4 ? 1 : 0; this.loctor.hold(this.loctor.talk ? 'talk' : null); if (this.me) this.me.lookAt = (this.lhead ||= V()).set(D.at.x, 1.6, D.at.z); }
    for (const a of this.crowd) {
      a.root.visible = !(g.ph === 'praxis' && g.P.world) && !(g.D && Math.hypot(a.root.position.x - p.x, a.root.position.z - p.z) < 5);
      const w = a.wander; if (!w) continue;
      if (w.path?.length) { const q = w.path[0], o = a.root.position, dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz); if (d < 0.2) w.path.shift(); else { o.x += dx / d * 1.3 * dt; o.z += dz / d * 1.3 * dt; o.y = this.ground(o.x, o.z); a.root.rotation.y = turn(a.root.rotation.y, Math.atan2(dx, dz), 5, dt); a.sp = 1.3; } }
      else { a.sp = 0; if ((w.t -= dt) <= 0) { w.t = 4 + this.r() * 8; const s = this.r.pick(this.L.spots); w.path = this.L.nav.path(a.root.position.x, a.root.position.z, s.x, s.z); } }
    }
    const M = this.pmarks, P = g.P;
    if (M && P) {
      if (P.kind === 'course') M.list.forEach((o, i) => { o.visible = !P.done && (i === P.i || (i === P.i + 1 && !P.blind)); const u = o.userData; u.b.visible = i === P.i; const s = i === P.i ? 1 + Math.sin(t * 5) * 0.04 : 0.6; const cd = o.position.distanceTo(this.R.cam.position); u.t.material.opacity = u.inner.material.opacity = smooth(1.5, 5, cd); u.t.scale.setScalar(s); u.inner.rotation.z = t; u.s.u.uA.value = i === P.i ? 1 : 0.3; });
      if (P.kind === 'stealth') { M.list.forEach((o, i) => this.anim(o, i === P.i && !P.done)); P.guards.forEach((w, i) => { const c = M.cones[i]; c.position.set(w.x, 0.1, w.z); c.rotation.y = w.yaw; c.scale.setScalar(T.watchRangeM * (P.sneaking ? 0.6 : 1)); c.u.col.value.set(w.see ? 0xff2010 : 0xffb040); c.u.uA.value = w.see ? 1.2 : 0.5; if (w.body) { this.place(w.body, w, dt); w.body.sp = w.speed; } }); }
      if (P.kind === 'gather') { M.list.forEach((o, i) => { const on = !P.items[i].got; this.anim(o, on, P.carry >= P.max ? 0.2 : 1); if (o.userData.o) o.userData.o.visible = on; }); this.anim(M.dest, !P.done, P.carry ? 0.9 : 0.35); }
      if (P.haz) {
        for (const h of P.haz) { let o = M.haz.get(h); if (!o) { o = FX.sigil(0xff3020, h.r, 0, 0.3); o.u.uA.value = 0.6; o.position.set(h.x, 0.1, h.z); this.ents.add(o); M.haz.set(h, o); M.all.push(o); } o.u.uK.value = Math.min(1, h.t / h.warn); o.visible = !h.hit;
          if (!h.hit && (P.def.hazard === 'fire' || P.def.hazard === 'debris' || P.def.hazard === 'ice')) { const k = 1 - h.t / h.warn; this.fx.burst(h.x + k * 4, k * 18, h.z, P.def.hazard === 'fire' ? 0xff6020 : 0xc0d8ff, 2, 0.5, { life: 0.3, size: 0.9, grav: 0, up: 0 }); } }
        for (const [h, o] of M.haz) if (!P.haz.includes(h)) { FX.disposeFx(o); M.haz.delete(h); M.all.splice(M.all.indexOf(o), 1); }
      }
      if (P.kind === 'vlor' && this.foe) this.foe.aura(0xff4020, P.st === 'wind' ? 0.5 + 1.5 * (1 - Math.max(0, P.stT) / P.wind) : 0);
    }
    for (const pr of peers) {
      const e = this.peer(pr.id, () => { const l = folkLook(this.L.folk === 'space' || this.L.folk === 'arctic' ? this.L.folk : 'avout', pr.id * 31); return pr.f ? factionLook(l, pr.f) : l; }, pr.x, pr.z, pr.yaw);
      if (e.a) { this.place(e.a, pr, dt); e.a.sp = pr.speed; e.a.aura(pr.f ? fcol(pr.f) : 0xc080ff, 0.6); }
    }
  }

  drawArena(g, dt) {
    const v = g.v, me = g.me;
    this.marks.st.forEach(m => { m.visible = false; });
    if (v.ph === PH.STUDY || v.ph === PH.GATHER) v.cards.forEach((c, i) => {
      const m = this.marks.st[c.at], open = v.ph === PH.STUDY && isOpen(v, i), read = me && (me.read >> i) & 1;
      this.anim(m, true, !open ? 0.15 : read ? 0.3 : me?.lost ? 0.35 : 1.2);
      this.tint(m, c.f ? fcol(c.f) : open ? GOLD : DIM); m.userData.b.visible = open && !read; m.userData.m.visible = open && !read;
      m.userData.s.u.uSides.value = c.f ? SIDES[c.f] : 6;
    });
    for (const [id, s] of g.pos) {
      let e = this.peers.get(id); if (e && e.f !== s.f) { this.drop(e.a); this.peers.delete(id); }
      e = this.peer(id, () => { if (id >= BOT0) { const k = [['lodoghir', 'corlandin', 'vell', 'ostrey'], ['jad', 'paphlagon', 'haligastreme', 'imre']][s.f - 1][(id - BOT0) % 10 % 4]; return factionLook({ ...CAST[k][2], idle: undefined }, s.f); } return factionLook({ ...folkLook('avout', id * 17), idle: undefined }, s.f); }, s.x, s.z, s.yaw);
      e.f = s.f;
      if (e.a) { this.place(e.a, s, dt); e.a.sp = s.speed; e.a.aura(s.q?.lost ? fcol(1) : fcol(s.f), s.q?.lost || s.q?.fore ? 1.4 : 0.5); }
    }
  }

  // ------------------------------------------------------------ camera
  orbitBy(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 1.2); this.manualT = 2.5; }
  camFree(x, z) {
    const L = this.L, c = L.cam || (L.indoor ? L.room : null);
    if (c) { if (c.r ? Math.hypot(x, z) > c.r - 0.7 : Math.abs(x) > c.w - 0.5 || Math.abs(z) > c.d - 0.5) return false; }
    return true;
  }
  // Pull the camera in front of walls and bulky props.
  reach(ax, az, dx, dz, len, h) {
    let d = 0.4;
    for (; d < len; d += 0.3) { const x = ax + dx * d, z = az + dz * d; if (!this.camFree(x, z)) break; if (d > 1 && h * d / len < 2.2 && this.camCols.some(c => hit(c, x, z, 0.2))) break; }
    return Math.min(len, Math.max(0.8, d - 0.3));
  }
  camera(g, dt) {
    const cam = this.R.cam, p = g.p, y0 = this.me ? this.me.root.position.y : 0;
    let fov = T.fovDeg, k = T.camFollow, want = V(), at = V(), dof = 0, far = 1, shift = 0, side = 0;
    const portrait = cam.aspect < 1, cover = this.cover, beside = cover?.x || 0, below = cover?.y || 0;
    if (this.cine) { if (cam.view?.enabled) { cam.clearViewOffset(); this.shift = this.side = 0; } this.R.fx.far = 0; this.cine(cam, dt, this, g); this.camPos.copy(cam.position); this.focus.set(p.x, 0, p.z); return; }
    const orbit = (cx, cy, cz, yaw, pitch, dist, clampIt = true) => {
      const dx = Math.sin(yaw) * Math.cos(pitch), dz = Math.cos(yaw) * Math.cos(pitch), h = Math.sin(pitch) * dist, hl = Math.hypot(dx, dz) * dist;
      const r = clampIt ? this.reach(cx, cz, dx / Math.hypot(dx, dz), dz / Math.hypot(dx, dz), hl, h) : hl, s = r / (hl || 1);
      want.set(cx + dx * dist * s, cy + h * Math.max(s, 0.5) + (1 - s) * 0.6, cz + dz * dist * s); at.set(cx, cy, cz);
      if (this.L.indoor && this.L.room) want.y = Math.min(want.y, this.L.room.h - 0.4);
      want.y = Math.max(want.y, 0.35);
    };
    const P = g.P;
    if (g.mode === 'chapter' && g.ph === 'intro') {
      this.introT += dt; const u = this.introT, lm = this.L.landmark;
      const base = lm ? Math.atan2(p.x - lm[0], p.z - lm[2]) : p.yaw + Math.PI;
      const sw = this.opts.motion * 0.5 * Math.exp(-u / T.introCamS) + Math.sin(u * 0.1) * 0.15 * this.opts.motion;
      orbit(p.x, y0 + 1.8, p.z, base + 0.35 + sw, 0.08 + 0.1 * Math.exp(-u / 2), this.L.indoor ? 6 : 8);
      if (lm && !this.L.indoor) at.lerp(this.tmp.set(lm[0], lm[1] * 0.5, lm[2]).sub(want).normalize().multiplyScalar(10).add(want), 0.55); else at.y += 0.8;
      k = 3; fov = 60; far = 0;
    } else if (g.mode === 'chapter' && g.reading) {
      const s = g.reading.s, a = Math.atan2(p.x - s.x, p.z - s.z), dist = portrait ? 4.2 : 3.6;
      if (this.shotFor !== s) { this.shotFor = s; this.shotA = this.bestAngle(s.x, s.z, a, [0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 0.4, -0.4], dist); }
      orbit(s.x, y0 + (s.person ? 1.4 : 1.1), s.z, this.shotA, 0.08, dist);
      if (!cover) { if (portrait) at.y -= 1.3; else { at.x += Math.cos(this.shotA) * 0.95; at.z -= Math.sin(this.shotA) * 0.95; } }
      k = 4; fov = 45; dof = T.dofRead;
    } else if (g.mode === 'chapter' && g.D && (g.ph === 'dialog' || g.ph === 'outro' || g.ph === 'done')) {
      const D = g.D.at, sw = Math.sin(this.time * 0.15) * 0.2 * this.opts.motion;
      const mx = (p.x + D.x) / 2, mz = (p.z + D.z) / 2;
      const open = g.ph === 'dialog';
      orbit(mx, y0 + 1.2, mz, (this.dlgA ?? 0) + sw + (open ? 0 : 0.4), 0.14, (portrait ? 8 : 7) * (1 + beside * 0.5));
      if (open && !cover) shift = portrait ? 0.3 : 0.24;
      k = 2.5; fov = 50; dof = T.dofDialog;
    } else if (g.ph === 'praxis' && P.kind === 'vlor') {
      orbit(p.x, 1.1, p.z - 1, 1.1 + Math.sin(this.time * 0.3) * 0.15, 0.12, portrait ? 7 : 5.2); shift = 0.08; k = 5; fov = 50; dof = T.dofFight;
    } else if ((g.ph === 'praxis' && !P.world) || g.ph === 'brief' || g.ph === 'choose') {
      this.slowA = (this.slowA ?? this.yaw) + dt * 0.08 * this.opts.motion; orbit(p.x, y0 + 1.4, p.z, this.slowA, 0.2, 6.5); k = 2;
    } else if (g.mode === 'arena' && !g.moving) {
      this.slowA = (this.slowA ?? this.yaw) + dt * 0.06 * this.opts.motion; orbit(0, 3, 0, this.slowA, 0.3, 22, false); k = 1.5; fov = 55; far = 0.5;
    } else {
      this.slowA = this.yaw; this.manualT -= dt;
      if (FEEL.autoCam && this.opts.autoCam && this.manualT <= 0 && p.speed > 2 && this.fwd > 0.2) this.yaw = turn(this.yaw, p.yaw + Math.PI, T.camAutoFollow * (this.auto ? 1.5 : 0.6), dt);
      const dist = T.camDistM * this.zoom * (this.L.indoor && this.L.room?.w < 9 ? 0.8 : 1) * (portrait ? 1.25 : 1) * (this.L.space ? 1.3 : 1);
      const lead = this.opts.motion * 0.12; this.lx = damp(this.lx || 0, p.vx * lead, 3, dt); this.lz = damp(this.lz || 0, p.vz * lead, 3, dt);
      orbit(p.x + this.lx, y0 + T.camHeightM, p.z + this.lz, this.yaw, this.pitch, dist);
      if (FEEL.fovKick) fov += (p.sprinting ? T.fovSprintAdd : 0) * this.opts.motion + (p.dashT > 0 ? 5 * this.opts.motion : 0);
      this.follow = true; if (g.ph === 'praxis' || g.mode === 'arena') far = 0.5; // keep distant goals crisp
    }
    // frame the subject in the part of the view the text panel leaves open
    if (cover && !this.follow) { side = beside / 2; shift = Math.min(0.3, below / 2 - (below ? 0.04 : 0)); }
    if (portrait) fov = Math.min(80, fov * 1.3);
    if (this.snap) { this.side = side; if (cover) this.shift = shift; this.camPos.copy(want); this.camAt.copy(at); this.snap = false; this.fov = fov; this.blend = 0; }
    const mode = this.follow ? 'f' : 'c'; this.follow = false;
    if (mode !== this.camMode) { this.camMode = mode; this.blend = 1; }
    this.blend = Math.max(0, (this.blend || 0) - dt * 1.2);
    const kk = mode === 'f' ? lerp(18, 4, this.blend) : k, e = 1 - Math.exp(-kk * dt);
    this.camPos.lerp(want, e); this.camAt.lerp(at, mode === 'f' ? 1 - Math.exp(-lerp(25, 5, this.blend) * dt) : e);
    this.fov = damp(this.fov, fov, 5, dt);
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0) { const t = this.time * 30; cam.position.x += Math.sin(t * 1.1) * s * T.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * s * T.shakeMaxM; cam.rotateZ(Math.sin(t * 0.9) * s * 0.03); }
    this.shift = damp(this.shift || 0, shift, 4, dt); if (Math.abs(this.shift) < 0.001) this.shift = 0;
    this.side = damp(this.side || 0, side, 4, dt); if (Math.abs(this.side) < 0.001) this.side = 0;
    cam.fov = this.fov; if (this.shift || this.side) cam.setViewOffset(1000 * cam.aspect, 1000, this.side * 1000 * cam.aspect, this.shift * 1000, 1000 * cam.aspect, 1000); else if (cam.view?.enabled) cam.clearViewOffset(); else cam.updateProjectionMatrix();
    this.R.fx.dof = damp(this.R.fx.dof, dof, T.dofEase, dt); this.R.fx.far = damp(this.R.fx.far, far, T.dofEase, dt); this.R.fx.focus = this.camPos.distanceTo(this.camAt);
    this.focus.set(p.x, 0, p.z);
  }

  // Free camera for the title screen.
  scenic(dt, t) {
    this.time += dt; const cam = this.R.cam, lm = this.L.landmark || [0, 20, -100];
    const a = Math.sin(t * 0.04), wide = cam.aspect > 1;
    cam.position.set(a * 10, 7 + Math.sin(t * 0.07) * 1.5, 30);
    cam.lookAt(lm[0] + (wide ? -75 : 0), wide ? lm[1] * 0.62 : -lm[1] * 0.5, lm[2]);
    const fv = wide ? 55 : 75;
    if (cam.view?.enabled) { cam.clearViewOffset(); this.shift = this.side = 0; } if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
    this.focus.set(0, 0, 0); this.R.fx.dof = 0; this.R.fx.far = 0; this.draw(dt);
  }

  draw(dt) {
    const R = this.R, cam = R.cam; if (!this.world) return;
    // nearest lamps light the cast
    if (R.lights.length) {
      const ls = this.L.lights; this.lsT = (this.lsT || 0) - dt;
      if (this.lsT <= 0 || this.lsFor !== this.L) { this.lsT = 0.5; this.lsFor = this.L; this.ls = ls.slice().sort((a, b) => Math.hypot(a.x - this.focus.x, a.z - this.focus.z) - Math.hypot(b.x - this.focus.x, b.z - this.focus.z)); }
      R.lights.forEach((l, i) => { const s = this.ls[i]; if (!s) { l.intensity = 0; return; } l.position.set(s.x, s.y, s.z); l.color.set(s.color); l.distance = s.range * 1.2; l.intensity = s.i * 6 * (this.look.bake ?? 1) * (0.93 + 0.07 * Math.sin(this.time * 9 + i * 3) * Math.sin(this.time * 5.3 + i)); });
    }
    if (this.look.alarm) G.uGlow.value = 0.6 + 0.6 * Math.sin(this.time * 4) * (0.3 + 0.7 * this.opts.flash);
    this.world.update(dt, this.time, cam); this.fx.update(dt, cam, R.h);
    this.flash = Math.max(0, this.flash - dt * 1.5); this.warp = Math.max(0, this.warp - dt * 1.4); this.fade = Math.max(0, this.fade - dt * 2);
    R.fx.flash = [...this.flashC, this.flash * this.opts.flash]; R.fx.warp = this.warp * this.opts.motion; R.fx.fade = this.fade; R.fx.lens = this.opts.dof;
    if (!this.noDraw) R.render(this.focus, this.time);
  }

  // World to screen, in CSS pixels. Returns null-safe {x,y,vis}.
  project(x, y, z, out = {}) {
    const v = this.tmp.set(x, y, z).project(this.R.cam);
    out.behind = v.z > 1; out.x = (v.x * 0.5 + 0.5) * this.R.cssW; out.y = (-v.y * 0.5 + 0.5) * this.R.cssH; out.vis = !out.behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; out.nx = v.x; out.ny = v.y; return out;
  }
}
