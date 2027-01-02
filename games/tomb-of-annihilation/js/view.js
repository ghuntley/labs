// Draws a Game: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery } from './gfx/scenery.js';
import { makeLight, makeShadow, makeWave, makeStrike, makeGate, setAlpha } from './gfx/spells.js';
import { model, instance } from './gfx/kit.js';
import { loadClips } from './gfx/actors.js';
import { Builder } from './gfx/build.js';
import { U } from './gfx/materials.js';
import { figure, heroLook, LOOKS, warmLook, folk } from './looks.js';
import { ENVS } from './envs.js';
import { ABIL, COMPANIONS } from './data.js';
import { dist, isGood } from './battle.js';
import { T, FEEL } from './tuning.js';
import { peerColor, unpackHero, EMOTE } from './net.js';
import { clamp, damp, turn, wrap, dist2, rng, smooth, fbm, ridge } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, (o.y || 0) + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc050, JADE = 0x60d8c0;
export const FXC = { steel: 0xffe0b0, claw: 0xff9060, arrow: 0xfff0d0, fire: 0xff7020, frost: 0x80d0ff, storm: 0x90a8ff, arcane: 0xc080ff, holy: 0xffd060, shadow: 0xa040ff, void: 0x8040ff, poison: 0x80e040, burn: 0xff7020,
  heal: 0x70ff90, song: 0xff80c0, vine: 0x60c040, web: 0xe0e0e0, mark: 0xff5040, gaze: 0xc0ff60, quake: 0xc09060, ward: 0x80b0ff };
const STC = { stun: 0xffe060, root: 0x60c040, poison: 0x80e040, burn: 0xff7020, mark: 0xff5040, weak: 0x9070c0, ward: 0x80b0ff, fury: 0xff7040, bless: 0xffd060, guard: 0xa0c0e0 };
const FACE = {};
for (const m of 'joy joke flirt love tease warm hope relief triumph smug sly wry proud wonder cackle manic'.split(' ')) FACE[m] = 'smile';
for (const m of 'sad grief fear nervous plead shy worry weary pain dread surprise'.split(' ')) FACE[m] = 'worry';
for (const m of 'angry cross bitter cold command firm grim menace scorn tense'.split(' ')) FACE[m] = 'frown';
const CLOSE = new Set(['whisper', 'grief', 'tender', 'plead', 'fear', 'love', 'flirt', 'shy', 'menace']);
// clip, rate, start, length: timed so the blow lands as the windup ends
const SWING = { slash: ['slash', 1.5, 0.12, 0.9], slash2: ['slash2', 0.9, 0, 1], slash3: ['slash3', 1, 0, 1], heavy: ['heavy', 1.7, 0.3, 1.2], bash: ['bash', 1.3, 0, 1], claw: ['claw', 1.8, 0.25, 1.1], shoot: ['shoot', 1, 0, 1], throw: ['throw', 1.6, 0.15, 1], cast: ['cast', 1, 0, 1], punch: ['punch', 1.4, 0.1, 1] };
const COVER = { boulder: ['boulder', 1.1], crates: ['crates', 0.9], brokenpillar: ['rubble', 0.7], rock3: ['rock3', 0.8], anvil: ['anvil', 1], gear: ['crates', 0.9], crystal: ['crystal', 0.6] };
const PROPS = ['arrow', 'boulder', 'crates', 'rubble', 'rock3', 'anvil', 'crystal'];
const COURSE = { race: ['cart', 'crates', 'barrel', 'log', 'sacks'], run: ['boulder2', 'rubble', 'bones', 'skullpile', 'spikes', 'log'], cart: ['boulder2', 'rubble', 'spikes', 'crates'], flight: [] };

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level); this.R.ahead = 0.1;
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.yaw = 0; this.pitch = T.camPitchRad; this.zoom = 1; this.byaw = 0;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.camFovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 10; this.dofR = 0.5;
    this.figs = new Map(); this.loading = new Map(); this.peerFigs = new Map(); this.peers = []; this.K = {}; this.gen = 0; this.mouth = null; this.temp = []; this.later = [];
    this.inset = { x: 0, y: 0 }; this.shift = { x: 0, y: 0 };
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.5); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.orbGeo = new THREE.IcosahedronGeometry(1, 2);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; this.shot = null; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; }
  get tall() { return this.w < this.h; }

  // ------------------------------------------------------------------ loading
  lookOf(g, a) {
    if (a.spec) return a.spec;
    if (a.look === 'hero') return this.heroSpec;
    if (a.look === 'aid') return heroLook(g.fight?.aid?.hero || unpackHero(g.fight?.aid?.look || 0));
    return a.look;
  }
  async load(g, L, actors, more = []) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    this.heroSpec = heroLook(g.S.hero);
    const props = [...PROPS, ...(COURSE[L.course] || [])];
    const list = actors.filter(a => this.wanted(a));
    const warm = Promise.all([loadClips(), ...props.map(async k => { this.K[k] ||= await model(k); })]);
    const cast = Promise.all(list.map(async a => [a, await this.make(g, a)]));
    cast.catch(() => {}); warm.catch(() => {});
    this.clear();
    if (!await this.sc.build(L, ENVS[L.env] || ENVS.jungle, alive)) return false;
    const [, made] = await Promise.all([warm, cast]);
    if (!alive()) { for (const [, f] of made) f.dispose(); return false; }
    this.setup(g, L);
    for (const [a, f] of made) this.adopt(a, f);
    // those who may join later are prepared quietly
    for (const id of more.slice(0, 14)) warmLook(id).catch(() => {});
    return true;
  }
  wanted(a) {
    const c = a.crowd; if (!c || c.who || c.foe || c.fly || c.still) return true;
    return (a.i * 0.618) % 1 < clamp(this.R.q.density, 0.25, 1);
  }
  async make(g, a, o = {}) {
    const calm = !a.u && (a.follow !== undefined || a.lead || a.pose === 'sit' || a.friend);
    const f = await figure(this.lookOf(g, a), { unarmed: calm || !!a.unarmed, shadow: !a.crowd || !!a.crowd.who || !!a.crowd.foe || this.R.q.density > 0.7, ...(a.crowd?.ghost ? { ghost: 0.7, aura: 0xff80e0 } : {}), ...(a.crowd?.fly ? { fly: 1 } : {}), ...(a.k || a.crowd?.k ? { k: a.k || a.crowd.k } : {}), ...o });
    f.dis = 0; f.base = f.u.uFx.value.z; f.baseC = f.u.uAura.value.clone(); f.acc = 0;
    f.biped = f.def.rig === 'human';
    f.len = f.biped ? 0.4 : Math.max(0.5, f.def.eye[2] * f.scale);
    return f;
  }
  adopt(a, f) { this.figs.set(a, f); this.root.add(f.root); return f; }
  figFor(a) {
    let f = this.figs.get(a);
    if (f && f.of !== a.look && f.of !== undefined) { this.drop(a); f = null; }
    if (f || a.hidden || this.loading.has(a) || !this.wanted(a)) return f;
    const gen = this.gen; this.loading.set(a, true);
    this.make(this.g, a).then(f => { this.loading.delete(a); if (gen !== this.gen || !this.root) { f.dispose(); return; } f.of = a.look; f.dis = a.temp ? 1 : 0; this.adopt(a, f); }).catch(e => { console.warn(e); });
    return null;
  }
  drop(a) { const f = this.figs.get(a); if (!f) return; f.dispose(); f.blob?.removeFromParent(); this.figs.delete(a); }
  clear() {
    for (const a of [...this.figs.keys()]) this.drop(a);
    for (const p of this.peerFigs.values()) p.f?.dispose();
    this.peerFigs.clear(); this.loading.clear();
    this.endStage(); this.temp = []; this.later = [];
    if (this.root) { this.free(this.root); this.root = null; }
    this.g = null; this.model = null;
  }
  free(o) { o.traverse(c => { c.userData.f?.dispose(); if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); if (c.userData.tex) c.userData.tex.dispose(); }); o.removeFromParent(); }
  setup(g, L) {
    this.g = g; this.L = L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = this.warp = this.warmV = this.frostV = this.dip = 0; this.snap = true; this.shot = null; this.boltT = 3; this.lightning = 0;
    this.yaw = 0; this.pitch = T.camPitchRad; this.side = rng(L.seed)() < 0.5 ? 1 : -1; this.reveal = 0; this.souls = 0; this.shattered = false; this.mark = null; this.shift.x = this.shift.y = 0;
    this.sc.focus.set(0, 0, 0);
    for (let i = 0; i < 8; i++) this.fx.update(0.15);
  }
  begin(reveal) {
    for (const [a, f] of this.figs) f.of = a.look;
    this.snap = true; this.reveal = reveal && FEEL.reveal && !this.L.course ? T.revealS : 0;
    this.place(0); this.camera(0);
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  prop(name, s = 1, parent = this.root) { const o = instance(this.K[name]); o.scale.setScalar(s); parent.add(o); return o; }
  orb(color, r, i = 4, parent = this.root) { const m = new THREE.Mesh(this.orbGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) })); m.userData.ownMat = true; m.scale.setScalar(r); parent.add(m); return m; }
  // A short-lived effect object.
  spawn(o, life, fn) { this.root.add(o); const t = { o, life, t: 0, fn }; this.temp.push(t); fn(o, 0, 0); return t; }
  after(s, fn) { this.later.push({ s, fn }); }

  // The hero on show while being made.
  async preview(hero) {
    const n = this.pv = (this.pv || 0) + 1, gen = this.gen;
    const f = await this.make(this.g, { spec: heroLook(hero), look: 'preview' });
    if (n !== this.pv || gen !== this.gen || !this.root) { f.dispose(); return; }
    this.unpreview(); this.pv = n;
    const a = { key: 'preview', id: 'preview', look: 'preview', x: 0, z: 2, yaw: this.pvYaw ?? 0.3, speed: 0 };
    f.of = 'preview'; this.g.actors.push(a); this.adopt(a, f); this.model = a;
  }
  unpreview() { this.pv = (this.pv || 0) + 1; if (this.model) { this.drop(this.model); if (this.g) this.g.actors = this.g.actors.filter(a => a !== this.model); this.model = null; } }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { if (this.time - (this.flashT ?? -9) < 0.34) return; this.flashT = this.time; this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  sparkle(p, color = GOLD, n = 30, r = 0.6) {
    for (let i = 0; i < n * this.fx.k; i++) this.fx.emit(p.x + rnd(r), (p.y || 0) + Math.random() * 1.9, p.z + rnd(r), { color, i: 4, s0: 0.06, s1: 0, vx: rnd(0.6), vy: 0.3 + Math.random(), vz: rnd(0.6), life: 0.8 + Math.random() * 0.8, drag: 1 });
    this.fx.glowAt(at(p, 1), color, 1.6, 0.5, 1.2);
  }
  ring(p, color, r = 3, life = 0.6) { const o = makeWave(color); o.position.set(p.x, 0.02, p.z); this.spawn(o, life, (m, u) => { const k = 0.3 + r * (1 - (1 - u) ** 2); m.scale.set(k, 0.4 * (1 - u) + 0.1, k); setAlpha(m, 0.9 * (1 - u)); }); }
  pillar(p, color, r = 1, life = 0.6) { const o = makeStrike(color, r); o.position.set(p.x, 0, p.z); this.spawn(o, life, (m, u) => setAlpha(m, 1.6 * Math.min(1, u * 8) * (1 - u) ** 1.3)); }
  chest(a) { const f = this.figs.get(a); return at(a, f ? clamp(f.eyeH * 0.7, 0.5, 3) : 1.1); }

  handle(g, e) {
    if (this.g !== g || !this.root) return;
    const p = g.p, fx = this.fx;
    switch (e.type) {
      case 'walk': if (!e.spot) this.mark = { x: e.x, z: e.z, t: 0 }; break;
      case 'visit': {
        fx.burst(at(e.spot, 1), { color: e.spot.main ? GOLD : JADE, n: 12, speed: 2, grav: -1.2, life: 0.7, size: 0.04 });
        if (!e.spot.fig && !e.spot.exit) this.figs.get(g.me)?.act(e.spot.flat || e.spot.look === 'bones' ? 'pickup' : 'interact', 1.3, 0, 1.2);
        break;
      }
      case 'talkStart': this.shot = null; break;
      case 'talkEnd': if (!e.inner) { this.shot = null; this.snap = true; } break;
      case 'note': {
        const who = e.who ? g.actors.find(a => a.id === e.who) || p : p;
        if (e.k === 'level') { this.ring(p, GOLD, 4, 0.9); this.pillar(p, GOLD, 1.2, 1); this.sparkle(p, GOLD, 60); }
        else if (e.k === 'cube' || e.k === 'charm') { this.sparkle(p, e.k === 'cube' ? 0x80c0ff : GOLD, 50, 0.9); this.ring(p, GOLD, 3, 0.8); }
        else if (e.k === 'love') { this.sparkle(who, 0xff80b0, 50); this.sparkle(p, 0xff80b0, 30); }
        else if (e.k === 'bond') this.sparkle(who, 0xffb0c0, 14, 0.4);
        else if (e.k === 'heal') this.sparkle(p, FXC.heal, 30);
        else if (e.k === 'hurt') { this.hurtV = 0.7; this.shake(0.35); }
        else if (e.k === 'item' || e.k === 'gold') fx.burst(at(p, 1.2), { color: GOLD, n: 10, speed: 2, grav: 2, life: 0.6, size: 0.04 });
        break;
      }
      case 'vfx':
        if (e.id === 'shake') { this.shake(0.9); for (let i = 0; i < 6; i++) fx.puff(V3(p.x + rnd(6), 0.3, p.z + rnd(6)), { n: 4, size: 1.5, life: 1.8 }); }
        else if (e.id === 'teleport') { const w = g.S.site === 'nursery' ? g.talk?.focus || p : p; this.warp = 1; this.flash(0.5, 0xa0c0ff); this.ring(w, 0x80a0ff, 5, 1); this.pillar(w, 0x80a0ff, 2, 1.2); this.sparkle(w, 0xa0c0ff, 80, 2); }
        else if (e.id === 'shatter') { const f0 = g.talk?.focus || { x: 0, z: -8 }, w = f0.az !== undefined ? { x: f0.ax, y: f0.ay + 3, z: f0.az } : f0; this.shattered = true; fx.explode(at(w, 3), 2.4, 0x60a0ff); this.shake(1); this.flash(0.8, 0xa0c0ff); this.souls = 9; this.soulAt = w; this.ring(w, 0x80c0ff, 14, 1.5); }
        break;
      case 'fightStart': this.reveal = 0; this.startFight(g, e.F); break;
      case 'fightClose': this.endStage(); this.snap = true; this.shot = null; break;
      case 'fx': this.blow(g, e); break;
      case 'trialStart': this.reveal = 0; this.startTrial(g, e.tr); break;
      case 'trialClose': this.endStage(); if (!this.L.course) { this.snap = true; this.shot = null; } break;
      case 'tfx': this.trialFx(g, e.e, e.tr); break;
      case 'aid': for (const a of g.fight ? g.fight.units.filter(v => !v.u.side) : [p]) this.sparkle(a, 0x80ffc0, 20); break;
    }
  }

  // ------------------------------------------------------------------ battles
  stage(kind) { this.endStage(); const root = new THREE.Group(); this.root.add(root); return (this.st = { kind, root, figs: [], t: 0 }); }
  endStage() {
    const s = this.st; if (!s) return;
    for (const a of s.units || []) this.drop(a);
    for (const f of s.figs) f.dispose();
    this.free(s.root); this.st = null; this.later = [];
    for (const t of this.temp) this.free(t.o); this.temp = [];
  }
  startFight(g, F) {
    const s = this.stage('fight'), L = this.L; s.F = F; s.units = F.units;
    const W = T.gridW, H = T.gridH;
    s.data = new Uint8Array(W * H * 4); s.tex = new THREE.DataTexture(s.data, W, H); s.tex.needsUpdate = true;
    const m = this.own(new THREE.PlaneGeometry(W * T.cellM, H * T.cellM).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { tG: { value: s.tex }, uTime: U.uTime, uN: { value: new THREE.Vector2(W, H) }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // r: kind, g: path, b: danger, a: cursor
      fragmentShader: `uniform sampler2D tG; uniform float uTime,uA; uniform vec2 uN; varying vec2 vUv;
        void main(){ vec2 q=vec2(vUv.x,1.-vUv.y)*uN; vec2 c=floor(q), f=fract(q)-.5; vec4 d=texture2D(tG,(c+.5)/uN);
          float k=floor(d.r*255.+.5); float e=max(abs(f.x),abs(f.y)); float edge=smoothstep(.44,.47,e)*(1.-smoothstep(.48,.5,e)); float fill=1.-smoothstep(.45,.47,e);
          vec3 col=vec3(.9,.85,.7); float a=edge*.10;
          if(k==1.){ col=vec3(.35,.7,1.); a=fill*.16+edge*.5; }
          else if(k==2.){ col=vec3(1.,.35,.25); a=fill*.12+edge*.45; }
          else if(k==3.){ col=vec3(.4,1.,.55); a=fill*.25+edge*.8; }
          else if(k==4.){ col=vec3(1.,.75,.3); a=fill*.4+edge*.9; }
          else if(k==5.){ col=vec3(.75,.5,1.); a=fill*.14+edge*.45; }
          if(d.g>.5){ col=vec3(.8,.95,1.); a=max(a,(1.-smoothstep(.1,.14,length(f)))*.9); }
          if(d.b>.5){ float st=step(.5,fract((q.x+q.y)*2.-uTime)); col=vec3(1.,.12,.08); a=max(a,fill*(.22+.25*st)+edge); }
          if(d.a>.5){ col=mix(col,vec3(1.),.6); a=max(a,edge+fill*.15); }
          gl_FragColor=vec4(col,a*uA); }`,
    }), s.root);
    m.position.set(L.arena.x, 0.05, L.arena.z); m.renderOrder = 4; m.userData.tex = s.tex; s.grid = m;
    const [cm, cs] = COVER[L.cover] || COVER.boulder;
    for (const b of F.B.blocks) { const c = L.cellPos(b % W, Math.floor(b / W)), o = this.prop(cm, cs, s.root); o.position.set(c.x, 0, c.z); o.rotation.y = b * 1.7; }
    this.pending = Promise.all(F.units.map(async v => {
      const f = await this.make(g, v, v.u.big ? { k: v.id === 'soulmonger' ? 0.7 : 0.72 } : {});
      if (this.st !== s) { f.dispose(); return; }
      f.of = v.look; f.dis = 1; this.adopt(v, f);
    })).catch(e => console.warn(e));
    this.byaw = 0; this.bzoom = 1; this.snap = true; this.shot = null; this.dip = 0.6;
    if (F.boss) this.shake(0.4);
  }
  paintGrid(g) {
    const s = this.st, F = s.F, B = F.B, d = s.data, W = B.W, mine = g.myTurn;
    const key = mine ? `${B.cur.uid}|${B.cur.x},${B.cur.y},${B.cur.left},${B.cur.act},${B.cur.bonus}|${F.sel}|${F.hover?.x},${F.hover?.y}|${F.dooms.length}` : `x${F.dooms.length}`;
    if (key === s.key) return; s.key = key; d.fill(0);
    const put = (x, y, ch, v) => { if (B.inside(x, y)) d[(x + y * W) * 4 + ch] = v; };
    for (const dm of F.dooms) for (const c of dm.cells) put(c.x, c.y, 2, 255);
    if (mine) {
      const u = B.cur, h = F.hover, reach = B.reach(u);
      if (F.sel) {
        const a = ABIL[F.sel], kind = a.k === 'heal' || a.k === 'potion' || a.k === 'buff' ? 3 : a.k === 'blink' ? 5 : 2;
        for (let y = 0; y < B.H; y++) for (let x = 0; x < W; x++) {
          if (dist(u, { x, y }) > a.r || B.blocked(x, y)) continue;
          if (kind === 3 ? B.can(u, F.sel, x, y) : true) put(x, y, 0, kind);
        }
        if (h && B.can(u, F.sel, h.x, h.y)) for (const c of B.area(F.sel, h.x, h.y)) put(c.x, c.y, 0, kind === 3 ? 3 : 4);
      } else {
        for (const c of reach.values()) if (c.c) put(c.x, c.y, 0, 1);
        if (h) {
          const t = B.at(h.x, h.y), n = t && t.side ? g.plan(t)?.cell : reach.get(h.x + h.y * W);
          if (n) for (const c of B.path(n)) put(c.x, c.y, 1, 255);
        }
      }
      if (h) put(h.x, h.y, 3, 255);
    }
    s.tex.needsUpdate = true;
  }

  blow(g, { e, v, by, t }) {
    const fx = this.fx, f = v && this.figs.get(v), s = this.st; if (!s) return;
    const k = g.fast ? T.fastScale : 1;
    switch (e.type) {
      case 'move': if (v.u.big) this.shake(0.15); break;
      case 'leap': { const to = this.L.cellPos(e.x, e.y); if (e.blink) { fx.puff(at(v, 1), { color: 0x201030, n: 8, size: 0.8 }); fx.puff(at(to, 1), { color: 0x201030, n: 8, size: 0.8 }); } else { fx.puff(at(v, 0.2), { n: 6 }); v.hop = 0.001; } break; }
      case 'act': {
        const a = ABIL[e.id], c = FXC[a.fx] ?? GOLD, from = this.chest(v), to = t && t !== v ? this.chest(t) : at(e.at, 0.6);
        if (a.k === 'wait') break;
        if (a.k === 'guard') { f?.act('block', 1.4, 0, 0.7); break; }
        if (a.k === 'dash') { fx.puff(at(v, 0.2), { n: 5 }); break; }
        if (a.k === 'doom') { f?.act(f.biped ? 'cast' : 'roar', 0.6); this.ring(v, 0xff3020, 2, 0.7); break; }
        let sw = SWING[a.anim] || (a.k === 'potion' ? ['eat', 1.8, 0.2, 1] : SWING.cast);
        if (f?.biped && !f.armed && /slash|heavy/.test(sw[0])) sw = SWING[v.u.side ? 'claw' : 'punch'];
        if (f) { if (f.biped) f.act(sw[0], sw[1] * k, sw[2], sw[3]); else f.act('atk', 1.3 * k); }
        const land = (T.windupS + e.fly) / k;
        if (a.anim === 'cast' || !a.anim) fx.glowAt(from, c, 1.2, 0.3, 2);
        if (e.fly) this.after(T.windupS / k, () => this.shoot(a.fx, from, to, e.fly / k, v.u.side));
        if (a.k === 'blast') this.after(land, () => this.blast(a.fx, e.at, ((a.a || 1) + 0.5) * T.cellM));
        if ((a.k === 'buff' || a.k === 'heal') && a.a) this.after(land, () => this.ring(a.k === 'buff' ? v : e.at, c, Math.min(4.5, (a.a + 0.5) * T.cellM), 0.7));
        if (a.sweep) this.after(land * 0.8, () => this.ring(v, c, 2.4, 0.35));
        if (a.k === 'mend') fx.beam(from, to, c, 0.12, 0.6, 3);
        break;
      }
      case 'land': {
        const a = ABIL[e.id], r = ((a.a || 1) + 0.5) * T.cellM; if (f) f.act(f.biped ? 'cast' : 'atk', 1.2);
        if ((e.id === 'breath' || e.id === 'steam') && f?.def.maw) {
          const from = V3(), to = at(e.at, 0.5); f.gape = 0.8 / k;
          this.spawn(new THREE.Group(), 0.75 / k, (o, u, dt) => { if (dt > 0) fx.torrent(f.mawPos(from), to, dt, a.fx, FXC[a.fx], r * 0.7); });
          this.R.flashLight(f.mawPos(V3()), FXC[a.fx], 20, 10, 0.6);
          this.after(0.2 / k, () => this.blast(a.fx, e.at, r, true));
          break;
        }
        if (a.r > 0 && (a.fx === 'fire' || a.fx === 'frost' || a.fx === 'void')) fx.beam(this.chest(v), at(e.at, 0.5), FXC[a.fx], 0.3, 0.5, 3);
        this.blast(a.fx, e.at, r, true); break;
      }
      case 'hurt': {
        const c = FXC[e.fx] ?? GOLD, p = this.chest(v), dir = by ? V3(v.x - by.x, 0.3, v.z - by.z).normalize() : undefined;
        if (f) { f.flash = 0.9 * this.opts.flash; if (v.hp > 0) f.act(e.crit ? 'knock' : Math.random() < 0.5 ? 'hit' : 'hit2', 1.2); }
        fx.burst(p, { color: c, n: e.crit ? 26 : by ? 12 : 6, speed: e.crit ? 8 : 5, dir, life: 0.4, size: e.crit ? 0.09 : 0.06 });
        if (by) {
          fx.glowAt(p, c, e.crit ? 2.4 : 1.3, 0.15, 2.5);
          this.shake(e.crit ? T.traumaCrit : T.traumaHit);
          if (v.u.ctl) this.hurtV = Math.min(0.8, this.hurtV + 0.15 + e.n / v.max);
          if (e.fx === 'steel' || e.fx === 'claw') this.slash(p, c);
        }
        break;
      }
      case 'miss': { const tf = t && this.figs.get(t); if (tf?.biped && tf.arms.length) tf.act('block', 1.6, 0, 0.6); else if (t && v) { const d = dist2(t, v) || 1; t.kx = -(v.z - t.z) / d * 0.35; t.kz = (v.x - t.x) / d * 0.35; } break; }
      case 'heal': this.sparkle(v, FXC.heal, 24, 0.5); break;
      case 'status': fx.wave(this.chest(v), STC[e.st] || GOLD, 1.6, 0.45, 1.5); break;
      case 'die': case 'down': {
        const p = this.chest(v); this.shake(v.u.boss ? 0.7 : 0.3);
        fx.puff(at(v, 0.3), { n: 8, size: v.u.big ? 2 : 0.8, speed: 2.5 });
        fx.burst(p, { color: v.u.undead ? 0x80a0ff : v.u.side ? 0xffc080 : 0xff6040, n: v.u.boss ? 60 : 20, speed: v.u.boss ? 9 : 5, life: 0.8, size: 0.08 });
        if (v.u.boss) { this.ring(v, GOLD, 8, 1); this.flash(0.3, 0xffe0b0); }
        break;
      }
      case 'rise': f?.act('getup', 1.8); break;
      case 'doom': this.shake(0.2); break;
      case 'over': if (e.won) for (const o of s.units) if (!o.u.side && o.hp > 0) this.sparkle(o, GOLD, 20); break;
    }
  }
  slash(p, c) {
    const geo = this.arcGeo ||= new THREE.RingGeometry(0.55, 0.8, 16, 1, -1.1, 2.2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.userData.ownMat = true; m.position.copy(p); m.lookAt(this.R.cam.position); m.rotateZ(rnd(1.5) + (Math.random() < 0.5 ? Math.PI : 0)); m.renderOrder = 21;
    this.spawn(m, 0.18, (o, u) => { o.material.opacity = 1 - u; o.scale.setScalar(0.8 + u * 0.6); });
  }
  shoot(kind, a, b, dur, side) {
    const fx = this.fx, c = FXC[kind] ?? GOLD;
    if (kind === 'storm') { fx.bolt(V3(b.x + rnd(2), 14, b.z), b, c, 0.12, 0.3); this.flash(0.15, c); return; }
    if (kind === 'holy') { this.pillar(b, c, 0.9, dur + 0.3); return; }
    if (kind === 'shadow' || kind === 'gaze' || kind === 'vine' || kind === 'mark') { if (kind === 'shadow') fx.bolt(a, b, c, 0.07, 0.3, 0.08); else fx.beam(a, b, c, kind === 'vine' ? 0.06 : 0.1, 0.3, kind === 'vine' ? 1.5 : 4); return; }
    const arrow = kind === 'arrow' || (kind === 'poison' && side), o = new THREE.Group();
    if (arrow) { const m = this.prop('arrow', 1.6, o); m.rotation.x = Math.PI / 2; } else this.orb(c, 0.16, 6, o);
    const arc = arrow ? 0.4 : kind === 'arcane' ? 1.4 : 0.6, bend = kind === 'arcane' ? rnd(1.5) : 0;
    this.spawn(o, dur, (m, u, dt) => {
      const q = w => V3().lerpVectors(a, b, w).add(V3(bend * Math.sin(w * Math.PI), arc * Math.sin(w * Math.PI), 0));
      m.position.copy(q(u)); m.lookAt(q(Math.min(1.01, u + 0.05)));
      if (dt > 0) for (let i = 0; i < (arrow ? 1 : 3); i++) fx.emit(m.position.x + rnd(0.05), m.position.y + rnd(0.05), m.position.z + rnd(0.05), { color: c, i: arrow ? 1 : 3, k: kind === 'fire' ? 2 : 0, s0: arrow ? 0.04 : 0.3, s1: 0, life: arrow ? 0.15 : 0.3, a: arrow ? 0.5 : 1 });
    });
    if (!arrow) this.R.flashLight(a, c, 12, 8, 0.2);
  }
  blast(kind, p, r, big) {
    const fx = this.fx, c = FXC[kind] ?? GOLD, q = at(p, 0.6);
    this.shake(T.traumaBlast * (big ? 1.3 : 1));
    this.R.flashLight(at(p, 1.5), c, 40, 14, 0.5);
    if (kind === 'fire') {
      fx.explode(q, r / 3.2, c);
      const B = new Builder(1); B.decal('scorch', p.x, 0.03, p.z, r * 1.6, { ry: Math.random() * 6 });
      const s = this.st; B.build(s.root, { shadow: false }).then(ms => { if (this.st !== s) ms.forEach(m => m.geometry.dispose()); });
    } else if (kind === 'quake') { for (let i = 0; i < 10; i++) { const a = i * 0.63; fx.puff(V3(p.x + Math.cos(a) * r * 0.6, 0.3, p.z + Math.sin(a) * r * 0.6), { n: 3, size: 1.4, speed: 3, life: 1.4, a: 0.5 }); } fx.burst(q, { color: c, i: 1, n: 30, speed: 8, size: 0.12 }); this.ring(p, c, r, 0.5); }
    else if (kind === 'void') { const o = makeShadow(r * 0.8, c, 2); o.position.copy(q).setY(1.2); this.spawn(o, 0.9, (m, u) => { m.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI))); m.userData.spin.rotation.y = u * 6; }); this.ring(p, c, r * 1.2, 0.7); this.hurtV = 0.6; }
    else if (kind === 'arrow') { for (let i = 0; i < 14; i++) { const x = p.x + rnd(r * 0.8), z = p.z + rnd(r * 0.8); fx.emit(x, 6 + Math.random() * 3, z, { color: c, i: 1.5, vy: -28, s0: 0.07, s1: 0.07, life: 0.25 }); } this.after(0.2, () => fx.puff(at(p, 0.2), { n: 10, size: 0.6, speed: 3 })); }
    else if (kind === 'storm') { for (let i = 0; i < 3; i++) fx.bolt(V3(p.x + rnd(r), 14, p.z + rnd(r)), V3(p.x + rnd(r * 0.7), 0, p.z + rnd(r * 0.7)), c, 0.1, 0.35); this.ring(p, c, r, 0.5); this.flash(0.2, c); }
    else {
      this.ring(p, c, r, 0.7); if (kind === 'holy') this.pillar(p, c, r, 0.7);
      fx.burst(q, { color: c, n: 40, speed: r * 3, life: 0.7, size: 0.1, grav: kind === 'frost' ? 6 : 0 });
      fx.glowAt(q, c, r * 1.2, 0.4, 2.5);
      if (kind === 'frost' || kind === 'poison' || kind === 'shadow') fx.puff(q, { n: 10, color: kind === 'frost' ? 0xc0e0ff : kind === 'shadow' ? 0x180c28 : 0x406020, size: r * 0.6, speed: r * 1.5, life: 1.2, a: 0.4 });
    }
  }

  placeFight(g, dt) {
    const s = this.st, F = s.F, fx = this.fx, t = this.time;
    s.grid.material.uniforms.uA.value = damp(s.grid.material.uniforms.uA.value, F.over ? 0 : 1, 5, dt);
    this.paintGrid(g);
    for (const v of s.units) {
      const f = this.figs.get(v); if (!f) continue;
      const gone = v.pose === 'dead' && v.u.side === 1;
      if (gone) { v.deadT = (v.deadT || 0) + dt; if (v.deadT > 1.6) f.dis = Math.min(1, f.dis + dt * 1.2); } else f.dis = Math.max(0, f.dis - dt * 3);
      f.dissolve = f.dis; f.root.visible = !(gone && f.dis >= 1);
      if (!f.root.visible) { if (f.blob) f.blob.visible = false; continue; }
      let y = 0; if (v.hop) { v.hop += dt * 3; y = Math.sin(Math.min(1, v.hop) * Math.PI) * 1.2; if (v.hop >= 1) v.hop = 0; }
      // great beasts stand back so they do not swallow their neighbours
      const back = f.biped ? 0 : Math.max(0, f.len - 0.8) * 0.6;
      const x = v.x + v.kx - Math.sin(v.yaw) * back, z = v.z + v.kz - Math.cos(v.yaw) * back;
      f.root.position.set(x, y, z); f.root.rotation.y = v.yaw;
      const gape = f.gape > 0, talking = g.barkBy === v || gape; if (gape) f.gape -= dt;
      f.update(dt, { speed: v.shoved ? 0 : Math.min(v.speed, 7), pose: v.st.stun && f.biped && v.pose === 'guard' ? 'slump' : v.pose, talk: talking, mouth: gape ? 1.7 : talking ? this.mouth ?? undefined : undefined, face: g.barkBy === v ? FACE[g.barkLine.m] : '' });
      this.blob(f, x, z);
      if (v.hp > 0) {
        const cur = F.cur === v, col = v.u.side ? 0xff4030 : v.u.ally ? 0xd0c060 : 0x50a0ff;
        const m = fx.decal('u' + v.u.uid, v.x, 0, v.z, v.u.big ? 1.1 : 0.62, cur ? 1 : 0, cur ? 0xffe080 : col, cur ? 0 : 2);
        m.material.uniforms.uA.value = cur ? 1.4 : 0.8;
        const sts = Object.keys(v.st);
        if (sts.length && dt > 0 && Math.random() < dt * 10) { const k = sts[Math.floor(Math.random() * sts.length)]; fx.emit(x + rnd(0.35), 0.3 + Math.random() * f.height * 0.8, z + rnd(0.35), { color: STC[k], i: 3, k: k === 'burn' ? 2 : 0, s0: k === 'burn' ? 0.25 : 0.06, s1: 0, vy: isGood(k) ? 0.8 : 0.4, life: 0.7 }); }
        const good = sts.find(k => k === 'ward' || k === 'fury');
        if (good) { f.u.uAura.value.set(STC[good]); f.aura = 0.25; } else { f.u.uAura.value.copy(f.baseC); f.aura = f.base; }
      }
      if (f.look.fire && v.hp > 0 && dt > 0 && Math.random() < dt * 20) fx.emit(x + rnd(0.15), f.eyeH, z + rnd(0.15), { k: 2, color: f.look.fire, i: 2.5, vy: 1.2, s0: 0.3, s1: 0.05, life: 0.5 });
    }
    for (const [i, d] of F.dooms.entries()) { const c = this.L.cellPos(d.x, d.y), r = (ABIL[d.id].a + 0.5) * T.cellM; fx.decal('d' + i, c.x, 0.02, c.z, r, (t * 0.8) % 1, 0xff2010, 0); }
  }
  blob(f, x, z, vis = true) {
    if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.set(Math.max(0.45, f.radius * 1.4), 1, Math.max(0.45, f.biped ? 0.55 : f.len * 1.3)); this.root.add(f.blob); }
    f.blob.position.set(x, 0.04, z); f.blob.rotation.y = f.root.rotation.y; f.blob.visible = vis && f.root.visible && !f.o.ghost;
  }

  // ------------------------------------------------------------------ challenges
  async stageFig(s, look, o = {}, parent = s.root) {
    const f = await figure(look, o); if (this.st !== s) { f.dispose(); return null; }
    f.biped = f.def.rig === 'human'; parent.add(f.root); s.figs.push(f); return f;
  }
  startTrial(g, tr) {
    const s = this.stage('trial'); s.tr = tr; this.snap = true; this.shot = null; this.dip = 0.5;
    const hero = this.heroSpec, jobs = [];
    const B = new Builder(7);
    if (tr.things) {
      s.cart = new THREE.Group(); s.root.add(s.cart);
      if (tr.kind === 'race') {
        const hard = tr.v === 'hard';
        // seat the rider on the highest point of the back
        const saddle = async (m, who, parent) => {
          const r = await this.stageFig(s, who, { unarmed: true }, parent); if (!r) return null;
          const P = m.def.g.attributes.position, zc = m.def.J[2] + 0.3; let top = 0;
          for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.15 && Math.abs(P.getZ(i) - zc) < 0.2) top = Math.max(top, P.getY(i));
          r.root.position.set(0, top * m.scale - 0.08, zc * m.scale); return r;
        };
        jobs.push(this.stageFig(s, hard ? { body: 'rex', scale: 0.5, tint: 0xc0a080 } : { body: 'hadro', scale: 0.7, tint: 0xf0d8a0 }, {}, s.cart).then(async m => {
          if (!m) return; s.mount = m; s.rider = await saddle(m, hero, s.cart);
        }));
        s.rivals = tr.rivals.map((r, i) => { const o = { r, root: new THREE.Group() }; s.root.add(o.root); jobs.push(this.stageFig(s, [{ body: 'hadro', scale: 0.75, tint: 0xa0b8e0 }, { body: 'rex', scale: 0.45, tint: 0xa8c8a0 }, { body: 'axebeak', scale: 1.0, tint: 0xd0c0b0 }][i], {}, o.root).then(async f => { o.f = f; if (f && (this.R.q.detail || i === 0)) o.rider = await saddle(f, folk('jockey' + i), o.root); })); return o; });
      } else if (tr.kind === 'run') {
        jobs.push(this.stageFig(s, 'draza', {}, s.cart).then(f => { s.mount = f; }));
        s.chasers = [-1.6, 1.6].map((x, i) => { const o = { x, d: i * 2 }; jobs.push(this.stageFig(s, 'raptor').then(f => { o.f = f; })); return o; });
      } else {
        const o = { bev: 0.02, ground: false, bottom: true };
        B.box('planks', 0, 0.4, 0, 1.2, 0.1, 1.7, 0xc0a888, o);
        for (const d of [-1, 1]) {
          for (let i = 0; i < 3; i++) { B.box('planks', d * 0.62, 0.45 + i * 0.24, 0, 0.08, 0.23, 1.8, 0xd0b898, o); B.box('planks', 0, 0.45 + i * 0.24, d * 0.88, 1.3, 0.23, 0.08, 0xd0b898, o); }
          B.box('rust', d * 0.63, 1.16, 0, 0.13, 0.08, 1.9, 0xc0b0a0, o); B.box('rust', 0, 1.16, d * 0.89, 1.38, 0.08, 0.13, 0xc0b0a0, o);
          for (const z of [-0.6, 0, 0.6]) B.box('rust', d * 0.67, 0.4, z, 0.04, 0.78, 0.1, 0xa09890, o);
          for (const z of [-0.55, 0.55]) { B.beam('steel', [d * 0.45, 0.34, z], [d * 0.56, 0.34, z], 0.24, 0x55555a, 14); B.box('rust', d * 0.4, 0.45, 0.93, 0.1, 0.72, 0.04, 0xa09890, o); B.box('rust', d * 0.4, 0.45, -0.93, 0.1, 0.72, 0.04, 0xa09890, o); }
        }
        B.box('darkwood', 0, 0.3, 0, 0.8, 0.12, 1.9, 0xffffff, o);
        B.ball('glow', 0, 1.35, 0.95, 0.09, 0xc07030);
        jobs.push(B.build(s.cart));
        jobs.push(this.stageFig(s, hero, { unarmed: true }, s.cart).then(f => { if (f) { s.rider = f; f.root.position.y = 0.95; } }));
      }
      s.cart.rotation.y = Math.PI;
      const HIGH = { race: [['cart', 1, 1.57], ['crates', 1.6, 0], ['crates', 1.6, 0.4]], run: [['boulder2', 1.3, 0], ['rubble', 1.4, 1]], cart: [['boulder2', 1.3, 0], ['crates', 1.6, 0]] }[tr.kind];
      const LOW = { race: ['log', 0.72], run: ['log', 0.72], cart: ['spikes', 1.4] }[tr.kind];
      s.things = tr.things.map((o, i) => {
        let m;
        if (o.k === 'pick') { m = makeLight(tr.kind === 'race' ? 0xffa020 : GOLD, 0.5, i, false); s.root.add(m); m.position.set(o.lane * T.laneM, 1.3, -o.d); }
        else { const [n, k, ry] = o.k === 'low' ? [...LOW, 0] : HIGH[i % HIGH.length]; m = this.prop(n, k, s.root); m.position.set(o.lane * T.laneM, 0, -o.d); m.rotation.y = ry + (tr.kind === 'race' ? 0 : i); }
        return { o, m };
      });
      if (tr.kind !== 'race') { const gate = makeGate(GOLD, 6); gate.position.set(0, 3, -tr.len); s.root.add(gate); }
    } else if (tr.kind === 'flight') {
      s.cart = new THREE.Group(); s.root.add(s.cart); s.cart.rotation.y = Math.PI;
      const wing = { ...hero, x: [...hero.x.filter(x => !/cape/.test(x)), 'wings'] };
      jobs.push(this.stageFig(s, wing, { unarmed: true }, s.cart).then(f => { s.mount = f; }));
      s.flock = g.S.active.slice(0, 2).map((c, i) => { const o = { x: i ? 4 : -4, y: i ? 0.8 : -0.5, z: 3 + i * 2, root: new THREE.Group() }; o.root.rotation.y = Math.PI; s.root.add(o.root); jobs.push(this.stageFig(s, { ...LOOKS[c], x: [...LOOKS[c].x.filter(x => !/cape|pack/.test(x)), 'wings'] }, { unarmed: true }, o.root).then(f => { o.f = f; })); return o; });
      const torus = this.torusGeo ||= new THREE.TorusGeometry(1, 0.045, 8, 64);
      s.rings = tr.rings.map(r => { const m = makeGate(0xffb040, tr.rad * 0.85), t = new THREE.Mesh(torus, new THREE.MeshBasicMaterial({ color: 0xffc860 })); t.userData.ownMat = true; t.scale.setScalar(tr.rad * 0.85); m.add(t); m.userData.core = t; m.position.set(r.x, r.y, -r.d); s.root.add(m); return m; });
    } else {
      s.c = V3(this.L.arena.x, 0, this.L.arena.z);
      if (tr.board) { this.snap = false; this.dip = 0; this.pending = null; return; }
      jobs.push(this.stageFig(s, hero, { unarmed: true }).then(f => { s.mount = f; }));
      const { x, z } = s.c;
      if (tr.kind === 'climb') {
        // turn the face toward the sun
        const sd = this.R.sunDir, yaw = s.yaw = clamp(Math.atan2(sd.x, sd.z), -1.3, 1.3);
        s.root.rotation.y = yaw; s.root.position.set(x - (x * Math.cos(yaw) + z * Math.sin(yaw)), 0, z - (z * Math.cos(yaw) - x * Math.sin(yaw))); s.root.updateMatrixWorld(true);
        // a sculpted face, kept close and even where the climber goes
        const face = (u, y) => { const k = smooth((Math.abs(u) - 0.9) / 1.6); return -0.62 + (fbm(u * 1.3, y * 1.3, 4, 3) - 0.5) * 0.22 + k * ((ridge(u * 0.45, y * 0.5, 2, 4) - 0.3) * 1.8 - Math.max(0, Math.abs(u) - 3.5) * 1.3); };
        const wall = new THREE.PlaneGeometry(13, 18, 52, 72), P = wall.attributes.position, UV = wall.attributes.uv;
        for (let i = 0; i < P.count; i++) { const u = P.getX(i), y = P.getY(i) + 8.5; P.setXYZ(i, u, y, face(u, y)); UV.setXY(i, u / 4, y / 4); }
        wall.computeVertexNormals();
        B.geo('rock', wall, new THREE.Matrix4().makeTranslation(x, 0, z), 0xd8d0c0);
        B.beam('leather', [x + 0.8, 16, z - 0.42], [x + 0.8, 0, z - 0.42], 0.03, 0xe0c090, 6);
        jobs.push(Promise.all(['boulder2', 'vines', 'boulder', 'fern'].map(model)).then(([b2, vn, bd, fn]) => { if (this.st !== s) return;
          const put = (md, px, py, pz, k, ry, sz = k) => { const o = instance(md, { shadow: false }); o.scale.set(k, k, sz); o.position.set(x + px, py, z + pz); o.rotation.y = ry; s.root.add(o); return o; };
          for (let i = 0; i < 7; i++) for (const d of [-1, 1]) put(b2, d * (4.2 + (i % 3) * 0.4), i * 2.4 - 0.5, -2.6, 2.3, i * 1.7 + d);
          for (let i = 0; i < 34; i++) { const u = (i % 2 ? 1 : -1) * (0.2 + ((i * 7) % 5) * 0.14), y = 0.3 + i * 0.42; put(bd, u, y, face(u, y) - 0.06, 0.16, 1.57 + (i % 3) * 0.4); }
          for (let i = 0; i < 6; i++) { const u = (i % 2 ? 1 : -1) * (2 + (i % 3) * 0.4), y = 16 - i * 2.3; put(vn, u, y, face(u, y) + 0.5, 0.8, 0, 0.3); }
          for (const d of [-1, 1]) put(fn, d * 2.2, 0, 0.4, 1.2, d);
        }));
      } else if (tr.kind === 'beams') {
        B.floor('soil', x, 0.04, z, 5, 11, 0x504840);
        for (const d of [-1, 1]) { B.box('temple', x + d * 2.7, 0, z, 0.4, 0.5, 11.8, 0xc8c0b0, { bev: 0.04 }); B.box('temple', x, 0, z + d * 6.2, 5.8, 0.5, 1.4, 0xc8c0b0, { bev: 0.04 }); }
        B.box('darkwood', x, 0.3, z, 0.4, 0.2, 11.4, 0xffffff, { bev: 0.03 });
        jobs.push(model('spikes').then(md => { if (this.st !== s) return; for (let i = 0; i < 10; i++) { const o = instance(md); o.scale.set(0.9, 0.5, 1); o.position.set(x + (i % 2 ? 1.3 : -1.3), 0, z - 4.4 + (i >> 1) * 2.2); s.root.add(o); } }));
      } else {
        s.dancers = g.S.active.map((c, i) => { const o = { a: (i - 1) * 1.1 + Math.PI }; jobs.push(this.stageFig(s, c, { unarmed: true }).then(f => { o.f = f; })); return o; });
      }
      if (B.b.size) jobs.push(B.build(s.root));
    }
    this.pending = Promise.all(jobs).catch(e => console.warn(e));
  }
  trialPos() { const s = this.st; return s?.cart ? s.cart.position.clone() : s?.mount ? s.mount.root.getWorldPosition(V3()) : at(this.g.p); }
  trialFx(g, e, tr) {
    const s = this.st; if (!s || s.tr !== tr) return;
    const p = this.trialPos(), fx = this.fx, q = p.clone().setY(p.y + 1.2);
    if (e.type === 'good') {
      if (tr.kind === 'flight') { const r = tr.rings[tr.i - 1]; if (r) { const c = V3(r.x, r.y, -r.d); for (let j = 0; j < 36 * fx.k; j++) { const a = Math.random() * 6.283, x = Math.cos(a), y = Math.sin(a), sp = 2 + Math.random() * 5; fx.emit(c.x + x * tr.rad * 0.85, c.y + y * tr.rad * 0.85, c.z, { color: j % 3 ? GOLD : 0x80e0ff, i: 3, vx: x * sp, vy: y * sp, vz: -6 - Math.random() * 10, s0: 0.12, s1: 0, life: 0.5 + Math.random() * 0.4, drag: 1.5 }); } } }
      else { fx.burst(q, { color: GOLD, n: 14, speed: 4, grav: tr.kind === 'ritual' ? -1 : 3, life: 0.6 }); if (tr.kind === 'ritual') { this.ring(p, 0x80e0ff, 3, 0.5); s.kick = 1; } }
    } else if (e.type === 'bad') { this.hurtV = 0.8; this.shake(0.55); fx.puff(p, { n: 10, size: 1, speed: 3 }); if (s.mount && tr.things) s.mount.act('hit'); if (tr.kind === 'climb' || tr.kind === 'beams') s.slip = 1; }
    else if (e.type === 'land') { fx.puff(p, { n: 6, size: 0.7, speed: 2.5 }); this.shake(0.12); }
    else if (e.type === 'won') { fx.burst(q, { color: GOLD, n: 50, speed: tr.kind === 'flight' ? 14 : 6, size: tr.kind === 'flight' ? 0.3 : 0.08, grav: 2, life: 1.2 }); }
    else if (e.type === 'lost') { this.shake(0.5); this.hurtV = 1; }
    else if (e.type === 'beat') s.beat = 1;
  }
  placeTrial(g, dt) {
    const s = this.st, tr = s.tr, fx = this.fx, t = this.time, live = !g.trial?.intro && !tr.over;
    if (tr.things) {
      const x = tr.x * T.laneM, sp = live && tr.t >= 1.2 ? tr.speed : 0, lean = clamp((tr.lane - tr.x) * 1.5, -1, 1);
      s.cart.position.set(x, tr.h, -tr.d); s.cart.rotation.set(tr.h > 0 ? -tr.vh * 0.02 : 0, Math.PI - lean * 0.35, lean * 0.15, 'YXZ');
      s.cart.visible = !(tr.safe > 0 && Math.floor(t * 8) % 2 && this.opts.flash > 0.3 && !tr.over);
      s.mount?.update(dt, { speed: tr.kind === 'run' ? Math.min(sp, 7.5) : sp * 0.8, pose: tr.kind === 'run' && tr.h > 0.1 ? 'jump' : undefined });
      s.rider?.update(dt, { pose: tr.over === 'won' ? 'cheer' : 'ride', face: 'smile' });
      for (const o of s.rivals || []) { o.root.position.set(o.r.x * T.laneM + 0.9, 0, -o.r.d); o.root.rotation.y = Math.PI; o.f?.update(dt, { speed: sp ? tr.base * 0.8 : 0 }); o.rider?.update(dt, { pose: 'ride' }); }
      for (const o of s.chasers || []) if (o.f) { o.f.root.position.set(x * 0.7 + o.x * 1.3, 0, -tr.d + Math.max(1.2, tr.chaser * 0.16) + o.d * 0.4); o.f.root.rotation.y = Math.PI; o.f.update(dt, { speed: sp }); }
      for (const { o, m } of s.things) {
        m.visible = o.d > tr.d - 15 && o.d < tr.d + 160 && !o.got && !o.hit;
        if (m.visible && o.k === 'high' && o.d > tr.d && o.d < tr.d + 60) fx.decal('o' + o.d + ':' + o.lane, o.lane * T.laneM, 0, -o.d, 1.4, 0.9, 0xff4020, 2);
        if (m.visible && o.k === 'pick') { m.userData.spin.rotation.y = t * 3; m.position.y = 1.3 + Math.sin(t * 3 + o.d) * 0.15; }
      }
      if (sp && dt > 0) {
        if (tr.kind === 'cart') { if (Math.random() < dt * 30) fx.burst(V3(x + rnd(0.5), 0.15, -tr.d + 1), { n: 2, speed: 3, color: 0xffa040 }); }
        else if (tr.h <= 0 && Math.random() < dt * 14) fx.puff(V3(x + rnd(0.4), 0.2, -tr.d + 1), { n: 1, size: 0.7, life: 0.8, a: 0.25 });
        if (tr.boost > 0) fx.emit(x + rnd(0.6), tr.h + 0.5 + Math.random() * 1.5, -tr.d + 1, { color: GOLD, i: 3, s0: 0.12, s1: 0, life: 0.4 });
      }
    } else if (tr.kind === 'flight') {
      const k = tr.vx / 16;
      s.cart.position.set(tr.x, tr.y, -tr.d); s.cart.rotation.set(-tr.vy / 12 * 0.3, Math.PI - k * 0.25, -k * 0.6, 'YXZ');
      s.mount?.update(dt, { pose: 'soar' });
      for (const [i, o] of s.flock.entries()) { o.root.position.set(damp(o.root.position.x || tr.x + o.x, tr.x + o.x, 3, dt || 1), damp(o.root.position.y, tr.y + o.y + Math.sin(t + i * 2) * 0.4, 3, dt || 1), -tr.d + o.z - 8); o.root.rotation.z = -k * 0.4; o.f?.update(dt, { pose: 'soar' }); }
      s.rings.forEach((m, i) => { const r = tr.rings[i]; m.visible = !r.hit && !r.miss && r.d - tr.d < 400; if (m.visible) { const on = i === tr.i; m.userData.mat.uniforms.uA.value = on ? 1.6 : 0.5; m.userData.core.material.color.setRGB(on ? 2.4 : 0.9, on ? 1.2 : 0.6, on ? 0.2 : 0.3); m.scale.setScalar(on ? 1 + Math.sin(t * 6) * 0.03 : 1); } });
      if (dt > 0) {
        for (let j = 0; j < 3; j++) for (const d of [-1, 1]) { const w = s.cart.localToWorld(V3(d * 1.0, 0.2, -0.6)); fx.emit(w.x, w.y, w.z + j * tr.speed * dt / 3, { color: new THREE.Color().setHSL((t * 0.3 + d * 0.2 + 1) % 1, 0.9, 0.6), i: 1.5, s0: 0.1, s1: 0, life: 0.35, a: 0.5 }); }
        fx.emit(tr.x + rnd(25), tr.y + rnd(14), -tr.d - 70, { color: 0xffffff, i: 1, s0: 0.1, s1: 0.1, life: 2, a: 0.4 });
      }
    } else if (s.mount) {
      const f = s.mount, c = s.c; s.slip = Math.max(0, (s.slip || 0) - dt * 2);
      if (tr.kind === 'climb') { s.ph = (s.ph || 0) + (live ? dt : 0); f.root.position.set(c.x + tr.p * 0.5, 0.2 + tr.up * 10.5 - Math.sin(s.slip * Math.PI) * 0.8, c.z - 0.22); f.root.rotation.set(0, Math.PI, tr.p * 0.2); f.update(dt, { pose: 'scale', beat: s.ph }); }
      else if (tr.kind === 'beams') { f.root.position.set(c.x, 0.5 - Math.sin(s.slip * Math.PI) * 0.3, c.z + 5.5 - tr.up * 11); f.root.rotation.set(0, Math.PI, tr.p * 0.35); f.update(dt, { pose: 'balance', lean: tr.p }); }
      else {
        s.kick = Math.max(0, (s.kick || 0) - dt * 4); s.beat = Math.max(0, (s.beat || 0) - dt * 3);
        f.root.position.set(c.x, s.kick * 0.15, c.z); f.root.rotation.y = Math.sin(t * 0.8) * 0.5; f.update(dt, { pose: live ? 'dance' : tr.over === 'won' ? 'cheer' : 'idle', face: 'smile' });
        f.u.uAura.value.set(tr.v === 'dance' ? 0x80e0ff : 0x80ff60); f.aura = 0.15 + s.kick * 0.5;
        for (const o of s.dancers) if (o.f) { const a = o.a + t * 0.25; o.f.root.position.set(c.x + Math.sin(a) * 2.6, 0, c.z + Math.cos(a) * 2.6); o.f.root.rotation.y = a + Math.PI; o.f.update(dt, { pose: live ? 'dance' : 'idle' }); }
        fx.decal('rite', c.x, 0, c.z, 3.4, s.beat, tr.v === 'dance' ? 0x80e0ff : 0x80ff60, 0);
      }
    }
  }

  // ------------------------------------------------------------------ per frame
  place(dt) {
    const g = this.g, p = g.p, t = this.time, fx = this.fx, st = this.st;
    const staged = st && (st.kind === 'fight' || !st.tr.board);
    const k = g.mode === 'talk' ? g.talk : null, line = k ? k.line : g.barkLine, spk = k ? k.speaker : g.barkBy;
    const speaking = k ? !k.opts && k.t < k.dur - T.lineGapS : !!line;
    const live = new Set(g.actors);
    for (const a of this.figs.keys()) if (!a.u && !live.has(a)) this.drop(a);
    const lis = k && spk ? this.listener(g, spk) : null;
    for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      const hide = a.hidden || (staged && !(a.crowd && (a.crowd.fly || a.crowd.still))) || (this.shot?.hide?.has(a)) || (a.lead && g.mode === 'menu' && !!g.menuOpen?.who);
      f.root.visible = !hide;
      if (hide) { if (f.blob) f.blob.visible = false; continue; }
      f.acc += dt;
      if (a.crowd && !a.crowd.who && !a.crowd.foe && f.init && f.acc < (this.R.q.detail ? 0.03 : 0.06) && dt > 0) continue;
      const d = f.acc; f.acc = 0;
      if (f.dis > 0) { f.dis = Math.max(0, f.dis - d * 2.5); f.dissolve = f.dis; }
      const talking = spk === a && speaking;
      const orb = a.crowd?.orbit, s = { speed: a.speed, pose: a.crowd?.fly && f.biped ? (orb ? 'soar' : 'float') : a.pose, seat: a.seat, talk: talking || (a.pose === 'talk' && !k), mouth: talking && this.mouth !== null ? this.mouth : undefined, face: spk === a && line ? FACE[line.m] : '' };
      if (a.pose === 'talk') s.pose = 'idle';
      let yaw = a.yaw, y = a.y || 0, x = a.x, z = a.z;
      if (a.crowd?.fly) { y += Math.sin(t + a.i) * 0.6; }
      if (orb) { const R = Math.abs(orb), dir = Math.sign(orb), q = a.i * 2.4 + t * dir * (f.biped ? 7 : 2) / R; x += Math.sin(q) * R; z += Math.cos(q) * R; yaw = q + dir * Math.PI / 2; y += Math.sin(t * 0.4 + a.i) * (f.biped ? 1.5 : 0); }
      const look = k ? (spk === a ? lis : spk || (a.lead ? k.other || k.focus : null)) : null;
      if (look && look !== a && dist2(look, a) < 14 && !(a.crowd && !a.crowd.who && !a.crowd.foe)) {
        const to = Math.atan2(look.x - a.x, look.z - a.z);
        if (!a.pose && a.speed < 0.5 && f.biped) {
          // turn toward the one spoken to, cheated a little toward the lens
          let want = to; if (this.shot?.subj === a) { const c = this.shot.pos; want = to + wrap(Math.atan2(c.x - a.x, c.z - a.z) - to) * 0.4; }
          f.cheat = f.cheat === undefined || this.snap ? want : turn(f.cheat, want, 6, d); yaw = f.cheat;
        } else f.cheat = undefined;
        s.look = wrap(to - yaw);
        const lf = this.figs.get(look); if (lf) s.lookUp = Math.atan2(lf.eyeH - f.eyeH, Math.max(1, dist2(look, a))) * 0.7;
      } else f.cheat = undefined;
      f.root.position.set(x, y, z); f.root.rotation.set(0, yaw, orb && f.biped ? -Math.sign(orb) * 0.35 : 0, 'YXZ');
      f.update(d, s);
      this.blob(f, a.x, a.z, !a.y && a.pose !== 'sit');
    }
    if (st?.kind === 'fight') this.placeFight(g, dt); else if (st) this.placeTrial(g, dt);

    // marks on the ground
    for (const [tag, o] of Object.entries(this.sc.tagged)) {
      if (tag.startsWith('cube:')) o.visible = !g.S.done[g.S.site + '.' + tag.slice(5)];
      else if (tag.startsWith('vista')) o.visible = !!this.shot?.only && !!k;
      else if (tag.startsWith('monger')) o.visible = !g.S.flags.cured && !this.shattered && st?.kind !== 'fight';
    }
    if (g.mode === 'walk' && !this.noMarks) {
      for (const sp of g.open) {
        const c = g.kind === 'camp' ? COMPANIONS[sp.id].color : sp.main ? GOLD : sp.exit ? 0xa0b8ff : JADE, near = g.near === sp;
        const m = fx.decal('s' + sp.id, sp.x, 0, sp.z, clamp(sp.r + 0.5, 0.8, 3), 0, c, sp.main ? 0 : 2);
        m.material.uniforms.uA.value = (near ? 1.5 : sp.main ? 0.9 : 0.5);
        if (sp.main && Math.random() < dt * 8) fx.emit(sp.x + rnd(0.4), 0.2 + Math.random() * 1.5, sp.z + rnd(0.4), { color: c, i: 3, s0: 0.05, s1: 0, vy: 0.6, life: 1.2 });
      }
      if (this.mark) { this.mark.t += dt; if (this.mark.t > 0.6) this.mark = null; else fx.decal('go', this.mark.x, 0, this.mark.z, 0.6 - this.mark.t * 0.6, 0, 0xffffff, 2); }
    }
    if (this.souls > 0 && dt > 0) { this.souls -= dt; const w = this.soulAt; for (let i = 0; i < 6 * fx.k; i++) fx.emit(w.x + rnd(4), (w.y || 0) + Math.random() * 6, w.z + rnd(4), { color: Math.random() < 0.5 ? 0x90c0ff : 0xfff0c0, i: 5, s0: 0.12, s1: 0.03, vx: rnd(1.5), vy: 3 + Math.random() * 5, vz: rnd(1.5), life: 3 }); }
    this.placePeers(g, dt, staged);
    if (st?.cart) this.focus.copy(st.cart.position); else if (st) this.focus.set(this.L.arena.x, 0, this.L.arena.z); else this.focus.set(p.x, 0, p.z);
    this.sc.focus.copy(this.focus);
  }
  listener(g, spk) {
    const k = g.talk, friend = spk.follow !== undefined || spk.friend || (g.kind === 'camp');
    if (g.kind === 'camp') { const pr = k.def.id.startsWith('pair_') && g.actors.find(a => a !== spk && a.spot && k.def.body.some(n => n.w === a.id)); return pr || g.me; }
    if (friend) return (k.other && !k.other.hidden ? k.other : null) || (k.focus?.fig && g.actors.find(a => a.spot === k.focus.id && !a.hidden)) || (k.focus && !k.focus.fig ? k.focus : null) || g.me;
    return g.me;
  }
  placePeers(g, dt, staged) {
    const live = new Set();
    if (!staged && g.kind === 'site') for (const pr of this.peers) {
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (o && o.look !== pr.hero) { o.f?.dispose(); o.gone = true; o = null; }
      if (!o) { o = { look: pr.hero, emote: 0 }; this.peerFigs.set(pr.id, o); const me = o; figure(heroLook(unpackHero(pr.hero)), { unarmed: true }).then(f => { if (me.gone || this.peerFigs.get(pr.id) !== me) { f.dispose(); return; } me.f = f; this.root.add(f.root); }).catch(() => {}); }
      if (!o.f) continue;
      const vis = g.mode === 'walk' || g.mode === 'menu';
      o.f.root.visible = vis; if (!vis) continue;
      o.emote -= dt;
      o.f.root.position.set(pr.x, 0, pr.z); o.f.root.rotation.y = pr.yaw;
      o.f.update(dt, { speed: pr.speed > 0.4 ? pr.speed : 0, pose: o.emote > 0 ? o.pose : pr.act === 3 ? 'guard' : pr.act === 4 ? 'kneel' : 'idle', talk: pr.act === 2 });
      this.fx.decal('p' + pr.id, pr.x, 0, pr.z, 0.6, 0, peerColor(pr.id), 2);
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { o.gone = true; o.f?.dispose(); this.peerFigs.delete(id); }
  }
  emote(id, k) {
    const o = this.peerFigs.get(id), name = EMOTE[k]?.[0]; if (!o?.f) return;
    const pose = { wave: 'open', cheer: 'cheer', bow: 'bow', dance: 'dance', heart: 'hug' }[name];
    if (pose) { o.pose = pose; o.emote = 2.5; }
    const p = o.f.root.position; this.sparkle(p, name === 'heart' ? 0xff80b0 : peerColor(id), 16);
  }
  selfEmote(k) { const f = this.figs.get(this.g?.me); if (!f) return; this.sparkle(this.g.p, k === 5 ? 0xff80b0 : GOLD, 16); f.act(k === 4 ? 'dance' : 'yes', 1.2, 0, 1.5); }

  // ------------------------------------------------------------------ camera
  look(dx, dy) {
    if (!dx && !dy) return;
    if (this.st?.kind === 'fight') { this.byaw = clamp(this.byaw - dx, -0.7, 0.7); return; }
    const lim = this.L?.indoor ? 0.6 : 1.0;
    this.yaw = clamp(this.yaw - dx, -lim, lim); this.pitch = clamp(this.pitch + dy, T.camMinPitchRad, T.camMaxPitchRad);
  }
  zoomBy(d) { if (this.st?.kind === 'fight') this.bzoom = clamp(this.bzoom + d, 0.6, 1.3); else this.zoom = clamp(this.zoom + d, T.camMinZoom, T.camMaxZoom); }
  clampCam(from, to) {
    const L = this.L, b = L.bounds;
    if (L.indoor && L.ceil) {
      const W = b.x1 + 0.2, D = b.z1 + 0.2;
      let u = 1;
      if (Math.abs(to.x) > W) u = Math.min(u, (Math.sign(to.x) * W - from.x) / (to.x - from.x));
      if (to.z < -D) u = Math.min(u, (-D - from.z) / (to.z - from.z));
      if (to.z > D + 1) u = Math.min(u, (D + 1 - from.z) / (to.z - from.z));
      if (u < 1) to.lerpVectors(from, to, clamp(u, 0.1, 1));
      to.y = Math.min(to.y, L.ceil - 0.4);
    }
    const gy = (L.terrain ? Math.max(0, L.height(to.x, to.z)) : 0) + 0.35; if (to.y < gy) to.y = gy;
    return to;
  }
  eyeOf(a) {
    const f = this.figs.get(a), h = f?.eyeH || 1.6;
    const e = at(a, a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.42 : h);
    const fwd = a.pose === 'sit' ? 0.05 : f && !f.biped ? f.len * 0.85 : 0;
    e.x += Math.sin(a.yaw) * fwd; e.z += Math.cos(a.yaw) * fwd;
    return e;
  }
  sizeOf(a) { const f = this.figs.get(a); return f ? { h: f.height, r: f.radius, big: f.height > 2.5 || f.len > 1.6, f } : { h: 1.8, r: 0.4, big: false }; }

  talkShot(g) {
    const k = g.talk, line = k.line;
    if (!line || k.opts) { if (this.shot?.talk === k) return this.shot; return this.setShot(this.wide(g, 0), k); }
    if (this.shot?.key === k.n && this.shot.talk === k && (this.shot.ready || !this.figs.get(this.shot.subj))) return this.shot;
    const prev = this.shot?.talk === k ? this.shot : null, subj = k.speaker;
    if (prev && prev.subj === subj && prev.t < 10 && prev.ready && (subj || k.seen % 3)) { prev.key = k.n; return prev; }
    if (!subj) return this.setShot(this.wide(g, k.seen), k);
    const L = this.L, { h, big, f } = this.sizeOf(subj), other = this.listener(g, subj), eye = this.eyeOf(subj), fixed = subj.crowd?.cam || subj.cam;
    if (fixed) { // a set piece framed by hand
      const [P, Q] = fixed.shots[k.seen % fixed.shots.length], pos = V3(...P), look = V3(...Q);
      return this.setShot({ pos, look, fov: 50, subj, focus: pos.distanceTo(look), hide: new Set(), ready: !!f }, k);
    }
    const cast = g.actors.filter(a => !a.hidden && a !== subj && dist2(a, subj) < 12 && this.figs.has(a));
    const face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
    const base = subj.pose || (f && !f.biped) ? subj.yaw + clamp(wrap(face - subj.yaw), -0.5, 0.5) : face;
    const side = this.side * (subj.follow !== undefined || subj.friend ? 1 : -1);
    const d0 = big ? clamp(h * 1.7 + 2, 4.5, 22) : (CLOSE.has(line.m) ? 1.9 : T.talkDistM * 0.8) * clamp(h / 1.75, 0.75, 1.3);
    const d = d0 * (this.tall ? 1.15 : 1);
    let best = -1e9, pos;
    for (const off of [0.4, -0.4, 0.75, -0.75, 0.15, -0.15, 1.1, -1.1]) for (const sc0 of [1, 0.72]) {
      const a = base + off * side, want = eye.clone().add(V3(Math.sin(a) * d * sc0, big ? -h * 0.15 : 0.05, Math.cos(a) * d * sc0)), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(Math.abs(off) - 0.4) * 2 - (off < 0 ? 0.5 : 0) - (sc0 < 1 ? 0.8 : 0) - want.distanceTo(q) * 5;
      sc += Math.cos(a) * (L.indoor ? 1.2 : 0.5); // the scenery was built to be seen from the front
      for (const o of cast) { const gap = this.gap(eye, q, o) - this.sizeOf(o).r; if (gap < 0.35) sc -= (0.35 - gap) * 6; }
      if (L.blocked(q.x, q.z, 0.1)) sc -= 2;
      if (sc > best) { best = sc; pos = q; }
    }
    const look = eye.clone(); look.y -= (big ? h * 0.18 : 0.24 * clamp(h / 1.75, 0.7, 1.3)) * (this.tall ? 1.7 : 1);
    const hide = new Set(cast.filter(o => this.gap(eye, pos, o) < this.sizeOf(o).r + 0.25 || dist2(o, pos) < 0.8));
    return this.setShot({ pos, look, fov: big ? 48 : T.talkFovDeg, subj, focus: pos.distanceTo(eye), hide, ready: !!f }, k);
  }
  gap(a, b, o) { const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - a.x) * vx + (o.z - a.z) * vz) / l2, 0, 1.15); return Math.hypot(a.x + vx * u - o.x, a.z + vz * u - o.z); }
  setShot(s, k) { Object.assign(s, { key: k.n, talk: k, t: 0 }); s.ready ??= true; this.shot = s; this.snap = true; return s; }

  wide(g, i) {
    const p = g.p, L = this.L, k = g.talk, tall = this.tall;
    const cast = g.actors.filter(a => !a.hidden && (!a.crowd || a.crowd.who || a.crowd.foe) && dist2(a, p) < 12);
    const far = g.actors.find(a => a.crowd?.who && !a.hidden && dist2(a, p) >= 12);
    const c = V3(); for (const a of cast) c.add(V3(a.x, 0, a.z)); c.multiplyScalar(1 / Math.max(1, cast.length));
    const f = k?.focus;
    if (f && !f.fig) c.lerp(V3(f.x, 0, f.z), 0.4);
    let r = 1.5, top = 1.8; for (const a of cast) { const z = this.sizeOf(a); r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + z.r); top = Math.max(top, z.h); }
    // arriving somewhere, or looking out over it
    if (L.vista && k?.o.arrival && (i <= (L.vista.hold || 1) || (!L.vista.only && i % 3 === 0))) {
      const v = L.vista, pos = V3(...v.pos), look = V3(...v.look);
      if (i > 1) pos.x = look.x - (pos.x - look.x) * 0.8 + 3;
      if (tall) pos.sub(look).multiplyScalar(1.15).add(look);
      return { pos, look, fov: v.fov, subj: null, far: true, only: v.only };
    }
    if ((k?.o.arrival || far) && (i <= 1 || (i % 3 === 0)) && L.theme !== 'study' && !L.ceil || (far && i <= 2)) {
      const a = (i % 2 ? 0.25 : -0.2) * this.side;
      if (far) { const z = this.sizeOf(far), pos = V3(p.x + 2.5 * this.side, 2.6, p.z + 4); return { pos, look: V3(far.x, (far.y || 0) + z.h * 0.5, far.z), fov: 55, subj: null, far: true }; }
      const pos = V3(c.x + Math.sin(a) * 9, i <= 1 ? 3.2 : 6, c.z + 8);
      return { pos, look: V3(c.x * 0.5, i <= 1 ? 3.5 : 2, c.z - 14), fov: 55, subj: null, far: true };
    }
    const room = L.ceil ? Math.min(L.bounds.x1, L.bounds.z1) * 1.1 : 16, d = Math.min(room, clamp(r * (tall ? 2.6 : 1.9) + 2.6 + (top - 1.8), 4, 16)), anchor = c.clone().setY(1.3);
    const a0 = (f ? Math.atan2(p.x - f.x, p.z - f.z) * 0.6 : 0) + (i % 2 ? 0.6 : -0.5) * this.side;
    let best = -1e9, pos;
    for (let j = 0; j < 14; j++) {
      const a = a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.4, want = c.clone().add(V3(Math.sin(a) * d, 1.8 + r * 0.25 + (i % 2) * 0.6, Math.cos(a) * d)), q = this.clampCam(anchor, want.clone());
      let sc = -want.distanceTo(q) * 3 - j * 0.08 + Math.cos(a) * 1.5;
      if (L.blocked(q.x, q.z, 0.4)) sc -= 3;
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.4; }
      if (sc > best) { best = sc; pos = q; }
    }
    const hide = new Set(g.actors.filter(a => a.crowd && !a.crowd.who && !a.crowd.foe && this.gap(c, pos, a) < 1.2));
    return { pos, look: c.clone().setY((tall ? 0.6 : 1.05) + (top - 1.8) * 0.35), fov: room < 8 ? 58 : 46, subj: null, hide };
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = this.L, st = this.st, tall = this.tall, mo = this.opts.motion;
    const aspect = this.w / this.h;
    let pos, look, fov = T.camFovDeg * (tall ? 1.25 : 1), k = T.camFollowPerS, dof = T.dofExplore, dofR = T.dofExploreRange, roll = 0, focusAt = 0;
    const orbit = (c, yaw, pitch, d) => V3(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 45; k = c.k || 1000; dof = c.dof ?? 0.3; dofR = c.dofR ?? 0.3; focusAt = c.focus || 0; roll = c.roll || 0; }
    else if (st?.kind === 'fight') {
      const F = st.F, base = tall ? -Math.PI / 2 : 0, yaw = base + this.byaw, pitch = tall ? 1.0 : T.battlePitchRad;
      fov = tall ? 50 : 40;
      const tn = Math.tan(fov * Math.PI / 360), W = (tall ? T.gridH : T.gridW) * T.cellM, D = (tall ? T.gridW : T.gridH) * T.cellM;
      const d = Math.max((W / 2 + (tall ? 0.2 : 0.8)) / (tn * aspect), (D / 2 * Math.sin(pitch) + (this.h <= 520 ? 0.6 : 2.5)) / (tn * (1 - Math.min(0.35, this.inset.y)))) * this.bzoom;
      const c = V3(L.arena.x, 0.5, L.arena.z);
      if (F.cur && !F.over) c.lerp(V3(F.cur.x, 0.5, F.cur.z), 0.12 * mo);
      if (F.over) c.lerp(V3(F.units[0].x, 0.5, F.units[0].z), 0.3);
      pos = orbit(c, yaw + (F.over ? F.endT * 0.08 * mo : 0), F.over ? pitch - 0.2 : pitch, d * (F.over ? 0.8 : 1)); look = c; k = T.battleFollowPerS; dof = T.dofBattle; dofR = 0.45;
    } else if (st && !st.tr.board) {
      const tr = st.tr;
      if (tr.things) {
        const x = tr.x * T.laneM, big = tr.kind === 'race', d = (big ? 9 : tr.kind === 'run' ? 8 : 7) * (tall ? 1.35 : 1);
        this.cx = this.snap ? x : damp(this.cx, x * 0.75, 8, dt);
        pos = V3(this.cx, (big ? (tall ? 4.2 : 4.8) : 3.8) + tr.h * 0.3, -tr.d + d); look = V3(this.cx * 0.9, big ? 1.6 : 1.2, -tr.d - 10);
        fov = (58 + (tr.boost > 0 ? 8 * mo : 0)) * (tall ? 1.25 : 1); k = 1000; dof = 0.15; dofR = 1.5; focusAt = d;
      } else if (tr.kind === 'flight') {
        if (this.snap || !this.fcam) this.fcam = V3(tr.x, tr.y, 0);
        this.fcam.x = damp(this.fcam.x, tr.x * 0.92, 6, dt); this.fcam.y = damp(this.fcam.y, tr.y * 0.92, 5, dt);
        pos = V3(this.fcam.x, this.fcam.y + 2.4, -tr.d + (tall ? 9 : 6.5)); look = V3(tr.x, tr.y + 0.3, -tr.d - 20);
        fov = (60 + (tr.soaring ? 8 * mo : 0)) * (tall ? 1.2 : 1); k = 1000; roll = -tr.vx / 16 * 0.06 * mo; dof = 0;
      } else {
        const c = st.c, w = tall ? 1.4 : 1;
        if (tr.kind === 'climb') { const y = 1.3 + tr.up * 10.5; pos = st.root.localToWorld(V3(c.x + 1.2, y + 0.6, c.z + 6 * w)); look = V3(c.x, y, c.z); }
        else if (tr.kind === 'beams') { const z = c.z + 5.5 - tr.up * 11; pos = V3(c.x, 3.4, z + 5.5 * w); look = V3(c.x, 1.2, z - 2); roll = -tr.p * 0.08 * mo; }
        else { const a = Math.sin(this.time * 0.2) * 0.5 * mo; pos = V3(c.x + Math.sin(a) * 6.5 * w, 2.4, c.z + Math.cos(a) * 6.5 * w); look = V3(c.x, 1.0, c.z); }
        k = 5; dof = 0.5; dofR = 0.4;
      }
    } else if (g.talk && (g.mode === 'talk' || st || g.mode === 'menu')) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * T.talkDriftMps * 0.25) * mo); look = s.look; fov = s.fov * (tall ? 1.3 : 1); k = 6;
      if (s.subj) { dof = T.dofTalk; dofR = T.dofTalkRange; focusAt = s.focus; } else { dof = s.far ? 0.15 : 0.45; dofR = s.far ? 1 : 0.4; }
    } else {
      const small = L.theme === 'study' || L.theme === 'sea' || g.kind === 'camp';
      const d = T.camDistM * (small ? 0.8 : 1) * (tall ? 1.35 : 1) * this.zoom;
      const lead = small || tall ? 0 : T.camFrameAheadM;
      const tgt = V3(p.x + p.vx * T.camLookAheadM / T.walkMps - Math.sin(this.yaw) * lead, 1.2, p.z + p.vz * T.camLookAheadM / T.walkMps - Math.cos(this.yaw) * lead);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.lerp(tgt, 1 - Math.exp(-T.camFollowPerS * dt));
      // open country is seen from a little lower, so its landmarks stay in view
      let pitch = Math.max(T.camMinPitchRad, this.pitch - (small || tall || L.indoor ? 0 : T.camOpenTiltRad)), dd = d, yaw = this.yaw;
      if (this.reveal > 0) { this.reveal = Math.max(0, this.reveal - dt * (p.speed > 1 ? 2.5 : 1)); const u = smooth(this.reveal / T.revealS) * mo; pitch -= u * 0.3; dd += u * 6; yaw += u * 0.4; }
      pos = orbit(this.pivot, yaw, pitch, dd); look = this.pivot.clone(); k = 1000;
      if (L.indoor && L.ceil) { pos.x = clamp(pos.x, L.bounds.x0 - 0.3, L.bounds.x1 + 0.3); pos.z = Math.max(pos.z, L.bounds.z0 - 0.3); }
      if (p.speed > T.walkMps + 1) fov += T.runFovDeg * mo;
      g.camYaw = this.yaw;
      if (g.mode === 'menu' && g.menuOpen?.who) { const a = g.actors.find(q => q.id === g.menuOpen.who); if (a) { const e = this.eyeOf(a); pos = orbit(e, a.yaw * 0.55 + (Math.abs(a.yaw) < 0.2 ? 0.45 : 0), 0.15, tall ? 3.4 : 2.6); look = e.clone(); look.y -= 0.2; fov = 40; k = 5; dof = T.dofTalk; dofR = T.dofTalkRange; } }
    }
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; }
    const cut = this.snap;
    if (cut) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    // keep the subject clear of a panel docked at one edge
    this.shift.x = cut ? this.inset.x : damp(this.shift.x, this.inset.x, 6, dt); this.shift.y = cut ? this.inset.y : damp(this.shift.y, this.inset.y, 6, dt);
    if (Math.abs(this.shift.x) > 0.002 || Math.abs(this.shift.y) > 0.002) { const tn = Math.tan(this.fov * Math.PI / 360); cam.rotateY(-Math.atan(this.shift.x * tn * aspect)); cam.rotateX(-Math.atan(this.shift.y * tn)); }
    if (roll) cam.rotateZ(roll);
    const s = FEEL.shake ? this.trauma * this.trauma * this.opts.shake : 0;
    if (s > 0.001) { const u = this.time * 30, m = T.shakeM * s; cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * 0.025); }
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    const fa = focusAt || this.camPos.distanceTo(this.camAt), want = FEEL.dof ? dof * this.opts.dof : 0;
    if (cut) { this.dof = want; this.dofAt = fa; this.dofR = dofR; } else { this.dof = damp(this.dof, want, T.dofPerS, dt); this.dofAt = damp(this.dofAt, fa, 8, dt); this.dofR = damp(this.dofR, dofR, T.dofPerS, dt); }
    cam.updateMatrixWorld();
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const F = g.fight, sdt = F?.stop > 0 ? dt * 0.08 : F?.slow > 0 ? dt * T.killSlowScale : dt;
    if (this.st) this.st.t += dt;
    if (this.later.length) { const due = []; this.later = this.later.filter(l => ((l.s -= sdt) <= 0 ? (due.push(l), false) : true)); for (const l of due) if (this.st) l.fn(); }
    this.temp = this.temp.filter(o => { o.t += sdt; if (o.t >= o.life) { this.free(o.o); return false; } o.fn(o.o, o.t / o.life, sdt); return true; });
    this.camera(dt); this.place(sdt);
    if (this.snap) { this.camera(0); this.place(0); }
    const R = this.R, G = R.post.grade, env = this.sc.env, fl = this.opts.flash, mo = this.opts.motion;
    U.uPlayer.value.copy(this.focus);
    if (env.storm) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 5 + Math.random() * 7; this.flash(0.3, 0x90a8ff); this.onCue?.('storm'); } }
    this.sc.enclose(!!this.cine || (!this.st && (!!this.shot || (g.mode === 'menu' && !!g.menuOpen?.who))), R.cam.position);
    this.sc.update(dt, this.time); this.fx.update(sdt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2); this.warp = Math.max(0, this.warp - dt * 0.9); this.dip = Math.max(0, this.dip - dt * 2.5);
    const k = g.talk, tender = k && (k.o.tender || /love$|4$/.test(k.T.jumped || k.def.id) && g.kind === 'camp' || ['love', 'tender', 'flirt'].includes(k.line?.m));
    this.warmV = damp(this.warmV, tender ? 0.35 : 0, 1.5, dt);
    const tr = this.st?.tr, fast = tr && ((tr.boost > 0) || tr.soaring);
    G.uShift.value.set(0, this.warp > 0.005 ? this.warp * Math.max(0.1, mo) : 0, 0, this.warmV > 0.005 ? this.warmV : 0);
    G.uFx.value.set(fast ? 0.05 * mo : 0, this.hurtV * 0.7 * fl, this.flashV * fl * 0.6, clamp(Math.max(this.fade, this.dip), 0, 1));
    G.uDof.value.set(this.dofAt, this.dof); G.uDofR.value = this.dofR;
    R.render(dt, this.cine && this.camAt.distanceTo(this.focus) > 15 ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
  // Where a screen point meets the ground.
  ground(sx, sy, h = 0) {
    const rc = this._rc ||= new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1), this.R.cam);
    const o = rc.ray.origin, d = rc.ray.direction; if (d.y > -0.01) return null;
    const t = (h - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  headOf(a) { const f = this.figs.get(a); return (a.y || 0) + (f ? (a.pose === 'sit' ? (a.seat || 0.4) + f.height * 0.5 : f.height) : 1.8); }
  cellAt(sx, sy) {
    const F = this.g?.fight; if (!F) return null;
    // bodies first, so a tall foe can be tapped anywhere
    let best = null, bd = 1e9;
    for (const v of F.units) {
      if (v.u.dead) continue;
      const f = this.figs.get(v), h = f ? f.height : 1.8, a = this.project(v.x, 0, v.z), b = this.project(v.x, h, v.z);
      const wpx = Math.max(14, Math.abs(a.y - b.y) * (v.u.big ? 0.45 : 0.28));
      if (Math.abs(sx - a.x) < wpx && sy < a.y + 6 && sy > b.y - 4) { const d = Math.abs(sx - a.x) + (v.u.side ? 0 : 8); if (d < bd) { bd = d; best = v; } }
    }
    const sel = F.sel && ABIL[F.sel];
    if (best && !(sel && (sel.k === 'blink'))) return { x: best.u.x, y: best.u.y };
    const q = this.ground(sx, sy); if (!q) return null;
    const x = Math.round((q.x - this.L.arena.x) / T.cellM + (T.gridW - 1) / 2), y = Math.round((q.z - this.L.arena.z) / T.cellM + (T.gridH - 1) / 2);
    return F.B.inside(x, y) ? { x, y } : null;
  }
  spotAt(sx, sy) {
    let best = null, bd = 1e9;
    for (const sp of this.g.open) {
      const a = this.project(sp.x, 0, sp.z), b = this.project(sp.x, Math.min(sp.h, 3), sp.z); if (a.behind) continue;
      const hpx = Math.max(30, Math.abs(a.y - b.y)), wpx = Math.max(26, hpx * (sp.fig ? 0.4 : 0.6));
      const d = Math.hypot(sx - a.x, (sy - (a.y + b.y) / 2) * 0.6);
      if (Math.abs(sx - a.x) < wpx && sy < a.y + 16 && sy > b.y - 30 && d < bd) { bd = d; best = sp; }
    }
    return best;
  }
}
