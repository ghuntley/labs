// Presents the simulation: world, actors, crowds, markers, camera and screen effects.
import { THREE, releaseTextures } from './gfx/assets.js';
import { Renderer, gpuName } from './gfx/renderer.js';
import { World } from './gfx/world.js';
import { LOOKS } from './gfx/looks.js';
import { G } from './gfx/materials.js';
import { mesh } from './gfx/props.js';
import { makeActor, loadBody, Person } from './gfx/actors.js';
import { glow, Emitter, beam } from './gfx/fx.js';
import { Film } from './gfx/film.js';
import { FootShade } from './gfx/decals.js';
import { CROWDS, CAST } from '../core/cast.js';
import { hit } from '../core/setkit.js';
import { T, FEEL } from '../core/tuning.js';
import { autoQuality, Governor, TIERS } from '../core/quality.js';
import { clamp, damp, lerp, turnTo, wrap, rng, dist } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rideOf = g => g.me.look?.critter;
const TALK = { angry: 'talkangry', shout: 'angry', bitter: 'talkangry', disgust: 'talkangry', menace: 'talkangry', sad: 'talksad', grief: 'talksad', weary: 'talksad', plead: 'talksad', tender: 'talksad',
  nervous: 'nervous', fear: 'nervous', confused: 'shrug', proud: 'present', smug: 'present', joy: 'talk2', excited: 'talk2', joke: 'talk2', wry: 'talk2', firm: 'talk2', urgent: 'talkangry' };
const MINGLE = ['drink', 'talk', 'talk2', 'idle2', 'laugh2', 'idle'];
export const PEER_COLORS = ['#ffb050', '#60d0ff', '#ff70a0', '#90ff90', '#c090ff', '#fff070', '#ff8060', '#70ffe0'];

function ringTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
  const g = x.createRadialGradient(64, 64, 10, 64, 64, 60); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.45)'); x.fillStyle = g; x.fill();
  return new THREE.CanvasTexture(c);
}
function glyphTex(i) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(i + 3);
  x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = 'round'; x.shadowColor = '#fff'; x.shadowBlur = 10;
  for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = r() * 34, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d; x.beginPath(); if (k % 3) { x.moveTo(px, py); x.lineTo(px + r.range(-16, 16), py + r.range(-16, 16)); x.lineTo(px + r.range(-16, 16), py + r.range(-16, 16)); } else x.arc(px, py, 5, 0, 7); x.stroke(); }
  return new THREE.CanvasTexture(c);
}

export class View {
  constructor(canvas, tier) {
    const gpu = gpuName(); if (gpu === null) throw new Error('no webgl2');
    this.auto = autoQuality({ gpu, mobile: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8 });
    this.R = new Renderer(canvas, tier || this.auto); this.W = new World(this.R); this.gov = new Governor();
    this.opts = { shake: 1, flash: 1, motion: 1, shots: true };
    this.actors = new Map(); this.crowd = []; this.marks = new Map(); this.ghosts = new Map(); this.peers = [];
    this.yaw = 0; this.pitch = 0.2; this.zoom = 1; this.time = 0; this.trauma = 0; this.flashV = 0; this.manual = 9; this.warp = 0; this.fade = 0;
    this.pos = V(); this.at = V(); this.piv = V(); this.tmp = V(); this.tmp2 = V(); this.col = new THREE.Color(); this.level = null; this.gen = 0; this.layer = null;
    this.ring = ringTex(); this.glyphs = [0, 1, 2, 3].map(glyphTex);
    this.quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.gem = new THREE.OctahedronGeometry(0.09); this.gem.scale(1, 1.5, 1);
    this.torus = new THREE.TorusGeometry(1.1, 0.05, 8, 40);
    this.shade = new FootShade(); this.R.scene.add(this.shade.mesh); this.shade.end();
  }
  init() { return this.R.init(); }
  resize(w, h) { this.w = w; this.h = h; this.R.resize(w, h); }
  setTier(t) { this.R.setTier(t); this.R.dyn = 1; this.gov.dyn = 1; this.gov.reset(); this.R.resize(this.w, this.h, true); this.setKey = null; }
  adapt(dt) {
    const a = this.gov.sample(dt);
    if (a === 'resize') { this.R.dyn = this.gov.dyn; this.R.resize(this.w, this.h); }
    else if (a === 'lower') { const i = TIERS.indexOf(this.R.tier); if (i > 1) { this.auto = TIERS[i - 1]; return this.auto; } }
    return null;
  }
  preload(mo) { return Promise.all([mo.o.me || 'billy', ...mo.cast.map(c => c.who)].flatMap(id => [CAST[id]?.look?.body, CAST[id]?.look?.wig]).filter(Boolean).map(b => loadBody(b).catch(() => {}))); }

  // ------------------------------------------------------------ building
  clearLayer() {
    for (const a of this.actors.values()) a.a?.dispose();
    for (const c of this.crowd) c.a?.dispose();
    for (const g of this.ghosts.values()) g.a?.dispose();
    for (const m of this.marks.values()) this.dropMark(m);
    this.actors.clear(); this.crowd = []; this.ghosts.clear(); this.marks.clear();
    if (this.layer) { this.R.scene.remove(this.layer); for (const o of this.own) o.dispose(); }
    this.layer = null; this.film = null; this.fire = null; this.riders = []; this.shade.begin(0); this.shade.end();
  }
  async load(g) {
    const gen = ++this.gen, set = g.set, key = set.id + '|' + (g.mo.o.look || '') + '|' + this.R.tier;
    this.g = null;
    const bodies = this.preload(g.mo);
    if (key !== this.setKey || !this.W.group) {
      this.setKey = null; this.clearLayer();
      if (this.R.q.detail < 2 && (this.builds = (this.builds || 0) + 1) % 8 === 0) releaseTextures();
      if (!await this.W.build(set, g.mo.o.look ? { ...LOOKS[g.mo.o.look], ...set.over } : {})) return false;
      this.setKey = key;
    } else {
      this.clearLayer();
      for (const it of [...set.items, ...set.signs, ...set.fx, ...set.movers, ...(set.custom || [])]) if (it.id) this.W.show(it.id, !it.hidden && it.on !== false);
      set.lights.forEach((l, i) => { this.W.lights[i].off = l.off; });
      if (this.W.swarm) this.W.swarm.mood = 0;
    }
    await bodies; if (gen !== this.gen) return false;
    this.layer = new THREE.Group(); this.R.scene.add(this.layer); this.own = []; this.set = set;
    this.fxs = { dark: 0, dim: 0, white: 0, tears: 0, glow: 0, hide: 0, sight: 0 }; this.trauma = 0; this.flashV = 0; this.holdLift = 0; this.sink = 0; this.stepD = 0;
    G.uBake.value = 1;
    for (const p of g.props) { const m = mesh(p.m); m.position.set(p.x, set.h(p.x, p.z), p.z); m.rotation.y = p.ry; this.layer.add(m); }
    const jobs = [...g.actors.values()].map(e => this.addActor(e, g));
    jobs.push(this.populate(g));
    if (set.film) this.film = new Film(this.layer, this.own, this.R.q);
    await Promise.all(jobs); if (gen !== this.gen) return false;
    for (const id in g.shown) this.showThing(id, g.shown[id]);
    if (this.W.swarm) this.W.swarm.mood = g.swarm;
    if (g.climbed) this.holdLift = 5;
    for (const k of ['dark', 'dim', 'white', 'tears', 'glow']) if (g.fx[k]) this.fxs[k] = 1;
    this.g = g; this.snap = true; this.shot = null; this.shotT = 0; this.idleT = 0; this.manual = 9; this.zoom = 1;
    this.yaw = this.openYaw(g); this.pitch = set.cam.pitch ?? (this.cuts ? T.camInPitch : set.indoor ? 0.16 : 0.12); this.camD = null;
    if (g.fx.fire) { this.g = g; this.handle(g, { type: 'fx', k: 'fire' }); }
    this.gov.reset();
    return true;
  }
  async addActor(e, g) {
    if (!e.look || e.hidden) return;
    const rec = { e, a: null, y: null, look: e.id }; this.actors.set(e, rec);
    const gen = this.gen; let a;
    try { a = await makeActor(e.look, { lod: this.R.q.detail === 0 && e !== g.me }); } catch (err) { console.warn(err); return; }
    if (gen !== this.gen || this.actors.get(e) !== rec) { a.dispose(); return; }
    rec.a = a; this.layer.add(a.root);
    if (e.gait) a.gait = e.gait;
    a.play(e.pose || e.idle || 'idle', 0);
    this.placeActor(rec, 0); a.update(0.016);
    if (e.look.ride) await this.crew(rec);
    if (g.mo.o.fx === 'halo' && e !== g.me) { rec.halo = glow('#ffd890', 0.9, 1.6); this.own.push(rec.halo.material); this.layer.add(rec.halo); }
  }
  async crew(rec) {
    const k = rec.e.look.critter, gen = this.gen;
    const put = async (look, pose, x, y, z, ry = 0) => { const a = await makeActor(look); if (gen !== this.gen) return a.dispose(); a.play(pose, 0); a.root.position.set(x, y, z); a.root.rotation.y = ry; rec.a.root.add(a.root); this.riders.push(a); a.update(0.01); return a; };
    if (k === 'wagon') await Promise.all([put(CAST.horse.look, 'idle', -0.5, 0, 3.3), put(CAST.horse2.look, 'idle', 0.5, 0, 3.3), put(CAST['billy.t2'].look, 'sitGround', 0, 1.0, -1.1), put(CAST['kurt.y'].look, 'sit', 0.3, 1.3, 1.3), put(CAST['ohare.y'].look, 'sit', -0.3, 1.3, 1.3)]);
    if (k === 'toboggan') await put(CAST['billy.b'].look, 'lie', 0, 0.12, 0.1);
    if (k === 'flatcar') { rec.a.m.rotation.y = Math.PI; await put(CAST.billy.look, 'idle', 0, 1.2, 0.2, -Math.PI / 2); }
    if (k === 'cadillac') { const a = await put(CAST[rec.e.id.split('.')[0]].look, 'drive', 0.4, 0.05, -0.1); if (a) a.root.scale.setScalar(0.85); }
  }
  async populate(g) {
    const set = g.set, r = rng(set.id + 'crowd'), q = this.R.q, list = [], gen = this.gen;
    const taken = [...g.actors.values()];
    const free = (x, z) => !taken.some(e => Math.hypot(e.x - x, e.z - z) < 0.7);
    set.extras.forEach((x, i) => { if ((i % 10) / 10 < q.crowd + 0.2 && free(x.x, x.z)) list.push({ ...x }); });
    for (const c of set.crowds) {
      const n = Math.max(1, Math.round(c.n * q.crowd * 0.8)), [x0, z0, x1, z1] = c.area, cols = Math.ceil(Math.sqrt(n * (x1 - x0) / Math.max(1, z1 - z0)));
      for (let i = 0; i < n; i++) {
        let x = r.range(x0, x1), z = r.range(z0, z1);
        if (c.rows) { const rows = Math.ceil(n / cols); x = lerp(x0, x1, (i % cols + 0.5) / cols) + r.range(-0.3, 0.3); z = lerp(z0, z1, (Math.floor(i / cols) + 0.5) / rows) + r.range(-0.3, 0.3); }
        if (c.march) z = lerp(z0, z1, (i + r()) / n);
        if (!c.march && set.indoor && !free(x, z)) continue;
        let ry = c.ry ?? r() * 6.28;
        if (c.face) ry = Math.atan2(c.face[0] - x, (c.face[1] ?? z) - z);
        if (c.march) ry = c.march < 0 ? Math.PI : 0;
        list.push({ kind: c.kind, x, z, ry, pose: c.pose === 'mingle' ? r.pick(MINGLE) : c.pose || 'idle', c, off: x, sp: (c.speed || (c.pose === 'limp' ? 1 : 1.25)) * r.range(0.85, 1.15), wait: r() * 4 });
      }
    }
    // a handful of distinct looks per crowd keeps texture and geometry cost down
    const looks = {};
    await Promise.all(list.map(async (c, i) => {
      const L = looks[c.kind] || (looks[c.kind] = Array.from({ length: 5 }, () => CROWDS[c.kind](r)));
      const look = { ...L[i % 5] }; delete look.bulk; if (look.wear && q.detail < 2) look.wear = look.wear.filter(w => !w.startsWith('coat'));
      try { c.a = await makeActor(look, { lod: true }); } catch { return; }
      if (gen !== this.gen) { c.a.dispose(); return; }
      if (c.c?.march) c.a.gait = c.pose === 'idle' ? 'walk' : c.pose;
      c.a.play(c.c?.march ? 'idle' : c.pose, 0);
      if (c.pose === 'dig') c.a.hold('shovel', { mid: true });
      if (c.c?.torch) { c.torch = glow('#ffe0a0', 0.7, 2); this.own.push(c.torch.material); c.torch.position.set(0.3, 1.3, 0.4); c.a.root.add(c.torch); }
      this.placeCrowd(c); this.layer.add(c.a.root); c.a.update(0.02); c.acc = (i % 4) * 0.01; c.i = i; this.crowd.push(c);
    }));
  }
  placeCrowd(c) { const x = c.c?.lane ? Math.sin(c.z * 0.04) * 8 + c.off : c.x; c.x = x; c.a.root.position.set(x, this.set.h(x, c.z) + (c.y || 0), c.z); c.a.root.rotation.y = c.ry; }
  updateCrowd(dt) {
    const cam = this.R.cam.position, far = 70 * (this.R.q.far || 1);
    for (const c of this.crowd) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z); let sp = 0;
      if (c.c?.march) { c.z += c.c.march * c.sp * dt; const [, z0, , z1] = c.c.area; if (c.z < z0) c.z = z1; if (c.z > z1) c.z = z0; sp = c.sp; this.placeCrowd(c); }
      else if (c.c?.wander) {
        c.wait -= dt;
        if (!c.to && c.wait <= 0) { const [x0, z0, x1, z1] = c.c.area; c.to = [lerp(x0, x1, Math.random()), lerp(z0, z1, Math.random())]; }
        if (c.to) { const dx = c.to[0] - c.x, dz = c.to[1] - c.z, l = Math.hypot(dx, dz); if (l < 0.3) { c.to = null; c.wait = 2 + Math.random() * 5; } else { sp = 1.2; c.x += dx / l * sp * dt; c.z += dz / l * sp * dt; c.ry = turnTo(c.ry, Math.atan2(dx, dz), 5, dt); this.placeCrowd(c); } }
      }
      c.a.root.visible = d < far && d > 1.3; if (!c.a.root.visible) continue;
      c.acc += dt;
      const every = d < 14 ? 0 : d < 30 ? 0.05 : 0.1;
      if (c.acc >= every) { c.a.move(sp, c.c?.march ? 'idle' : c.pose); if (this.W.bake && (c.lit !== G.uBake.value || sp > 0)) { c.lit = G.uBake.value; this.W.lightActor(c.a, c.x, 1.2, c.z); } c.a.update(c.acc); c.acc = 0; }
    }
  }

  // ------------------------------------------------------------ the backwards war film
  updateFilm(dt, g) {
    const F = this.film, t = g.task; let p = F.p;
    if (t?.v === 'rewind') p = t.prog || 0; else if (g.phase !== 'play' || (g.queue.length < g.mo.steps.length - 1 && !g.queue.some(s => s.verb === 'rewind'))) p = 1;
    const on = t?.v === 'rewind' ? (t.ui.on ? 1 : 0) : 0.25;
    F.update(dt, p, 0.3 + on);
    const L = this.R.look, c = F.colour; L.mono = 1 - c * 0.85; L.grain = 0.07 * (1 - c * 0.7); L.vig = 0.6 - c * 0.2;
  }

  // ------------------------------------------------------------ actors
  ground(e) { return (e.abs ? 0 : this.set.h(e.x, e.z)) + (e.y || 0) + (e.lift || 0); }
  placeActor(rec, dt) {
    const e = rec.e, a = rec.a; let y = this.ground(e);
    if (e === this.g?.me || e.key === 'me') { if (this.set.surface === 'water') y += 1.8 - this.sink * 1.6 + Math.sin(this.time) * 0.1; y += this.holdLift; }
    rec.y = rec.y === null || !dt || Math.abs(y - rec.y) > 2 ? y : damp(rec.y, y, e.look.ride ? 30 : T.groundSnapPerSec, dt);
    a.root.position.set(e.x, rec.y, e.z); a.root.rotation.set(0, e.ry, 0, 'YXZ');
    if (e.look.ride) {
      const fx = Math.sin(e.ry) * 1.5, fz = Math.cos(e.ry) * 1.5; a.root.rotation.x = -Math.atan2(this.set.h(e.x + fx, e.z + fz) - this.set.h(e.x - fx, e.z - fz), 3);
      a.root.rotation.z = (this.g?.task?.steer || 0) * 0.06;
    }
  }
  head(e, out = V()) { const r = this.actors.get(e); if (r?.a) { if (r.a.bones) return r.a.headPos(out).add(this.tmp2.set(0, 0.08, 0)); return r.a.headPos(out); } return out.set(e.x, this.ground(e) + 1.6, e.z); }
  updateActors(dt, g) {
    const L = g.line, spk = L?.actor, t = g.task;
    for (const [e, rec] of this.actors) {
      const a = rec.a; if (!a) continue;
      this.placeActor(rec, dt);
      const me = e === g.me, talking = spk === e && L.t < L.dur;
      let idle = e.actPose || e.pose || e.idle || 'idle', sp = e.speed;
      if (a instanceof Person) {
        a.gait = e.gait || (e.idle === 'hold' ? 'holdWalk' : 'walk'); a.jogAt = this.set.indoor ? T.jogInAboveMps : T.jogAboveMps;
        if (me) {
          if (t?.v === 'glide') { idle = 'skate'; a.glide = sp; sp = 0; }
          if (this.set.surface === 'water') { idle = 'float'; sp = 0; }
          if (t?.v === 'sneak' && sp < 0.2 && t.state !== 'calm') idle = 'frozen';
          if (e.reachT > 0 && !e.seated && !e.pose) idle = 'reach';
          if (t?.v === 'beat' && t.ui.what === 'march') { sp = 1.2; }
          if (t?.v === 'beat' && t.ui.what === 'type' && e.seated) idle = 'type';
          if (t?.v === 'beat' && t.ui.what === 'sing') idle = 'sing';
          if (t?.v === 'hold' && t.ui.what === 'speak' && !e.seated) idle = 'present';
          if (this.holdLift > 0.2) idle = 'hang';
          a.root.visible = !this.hideHero && !this.tooClose;
        } else if (t?.v === 'dodge' && t.ui.what === 'kick' && e.key === 'weary') idle = 'fight';
        if (talking && !e.seated && !e.pose && !e.actPose && !e.idle && sp < 0.15 && idle === 'idle') idle = TALK[L.mood] || (L.text.length % 2 ? 'talk' : 'talk2');
        else if (me && idle === 'idle' && this.idleT > 8) idle = 'idle2';
        // gaze
        let tgt = null;
        if (L && sp < 0.5 && !e.actPose) {
          if (spk === e) tgt = me ? this.partner(g) : g.me;
          else if (spk && dist(spk, e) < 10) tgt = spk;
          else if (!me && dist(g.me, e) < 6) tgt = g.me;
        } else if (!me && sp < 0.5 && dist(g.me, e) < 5 && !e.pose) tgt = g.me;
        if (tgt && tgt !== e && !tgt.hidden && !e.actPose) a.lookAt = this.head(tgt, rec.lk || (rec.lk = V())); else a.lookAt = null;
        a.mouth = talking ? this.level : null;
      }
      a.talk = damp(a.talk, talking ? 1 : 0, 12, dt);
      a.move(sp, idle);
      if (this.W.bake) this.W.lightActor(a, e.x, rec.y + 1.2, e.z);
      a.update(dt);
      if (rec.halo) this.head(e, rec.halo.position).y += 0.25;
    }
    for (const r of this.riders) { r.move(r instanceof Person ? 0 : g.me.speed, r.cur?.name || 'idle'); r.update(dt); }
  }
  partner(g) {
    if (this.lastSpk && this.actors.has(this.lastSpk)) return this.lastSpk;
    let b = null, bd = 12; for (const e of this.actors.keys()) if (e !== g.me) { const d = dist(e, g.me); if (d < bd) { bd = d; b = e; } } return b;
  }

  // ------------------------------------------------------------ echoes of other travellers
  updateGhosts(dt) {
    const seen = new Set();
    for (const p of this.peers) {
      seen.add(p.id); let gh = this.ghosts.get(p.id);
      const look = CAST[p.look]?.look?.body && !['dog', 'horse'].includes(CAST[p.look].look.body) ? CAST[p.look].look : CAST.billy.look;
      if (!gh) {
        gh = { a: null }; this.ghosts.set(p.id, gh); const gen = this.gen;
        makeActor({ body: look.body, h: look.h, f: look.f }, { ghost: PEER_COLORS[(p.id | 0) % 8], lod: true }).then(a => { if (gen !== this.gen || this.ghosts.get(p.id) !== gh) return a.dispose(); gh.a = a; this.layer.add(a.root); });
      }
      if (!gh.a) continue;
      gh.a.root.position.set(p.x, this.set.h(p.x, p.z), p.z); gh.a.root.rotation.y = p.ry;
      gh.a.move(p.speed || 0, p.wave > 0 ? 'wave' : 'idle'); gh.a.update(dt);
      gh.a.mat.uniforms.uA.value = (0.55 + this.fxs.sight * 0.6) * clamp((gh.a.root.position.distanceTo(this.R.cam.position) - 0.5) / 1.5, 0, 1);
    }
    for (const [id, gh] of this.ghosts) if (!seen.has(id)) { gh.a?.dispose(); this.ghosts.delete(id); }
  }

  // ------------------------------------------------------------ markers
  mark(key, kind) {
    let m = this.marks.get(key); if (m) { m.live = true; return m; }
    m = { o: new THREE.Group(), mats: [], live: true, kind, born: this.time };
    const add = (o) => { m.mats.push(o.material); m.o.add(o); return o; };
    const basic = (c, k = 3, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, ...o });
    const decal = (c, s, k = 2) => { const d = add(new THREE.Mesh(this.quad, basic(c, k, { map: this.ring }))); d.scale.setScalar(s); d.position.y = 0.06; return d; };
    if (kind === 'go') { m.d = decal('#ffc070', 2.6); m.b = add(beam('#ffb060', 0.5, 1.1, 6, 0.35)); m.b.position.y = 6; m.geos = [m.b.geometry]; }
    else if (kind === 'use') { m.s = add(glow('#ffc070', 0.35, 1.4)); m.g = add(new THREE.Mesh(this.gem, basic('#ffd090', 3))); m.g.scale.setScalar(0.7); }
    else if (kind === 'detail') { m.s = add(glow('#80ffc0', 0.22, 1.0)); m.g = add(new THREE.Mesh(this.gem, basic('#a0ffd0', 2.5))); m.g.scale.setScalar(0.45); }
    else if (kind === 'ring') { m.g = add(new THREE.Mesh(this.torus, basic('#ffd080', 3))); m.s = add(glow('#ffc070', 3, 0.5)); }
    else if (kind === 'glyph') { m.s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glyphs[this.marks.size % 4], color: new THREE.Color(1.2, 2.4, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))); m.s.scale.setScalar(0.8); m.d = decal('#80ffc0', 1.2, 1); }
    else if (kind === 'amber' || kind === 'twin') { const c = kind === 'twin' ? '#c080ff' : '#ffb040'; m.g = add(new THREE.Mesh(this.gem, basic(c, 4))); m.g.scale.setScalar(kind === 'twin' ? 2.6 : 1.8); m.s = add(glow(c, kind === 'twin' ? 1.6 : 1, 1.5)); m.d = decal(c, kind === 'twin' ? 3.4 : 1.4, 1.5); }
    else if (kind === 'haz') { m.d = decal('#ff3020', 1, 3); m.f = decal('#ff6030', 1, 2); }
    this.layer.add(m.o); this.marks.set(key, m); return m;
  }
  dropMark(m) { m.o.removeFromParent(); for (const x of m.mats) x.dispose(); for (const x of m.geos || []) x.dispose(); }
  spotY(sp) { return (sp.m?.abs ? 0 : this.set.h(sp.x, sp.z)) + (sp.y ?? 1.2); }
  updateMarks(dt, g) {
    for (const m of this.marks.values()) m.live = false;
    const t = g.task, T0 = this.time;
    if (!this.noMarks) {
      if (t && !t.closing) {
        let first = true;
        for (const sp of t.spots) {
          if (sp.done || sp.self || sp.screen || t.v === 'look') continue;
          const gy = this.set.h(sp.x, sp.z);
          if (t.v === 'glide') { if (!first) break; first = false; const m = this.mark(sp, 'ring'); m.o.position.set(sp.x, gy + 1.2, sp.z); m.g.rotation.y = T0 * 1.5; continue; }
          if (t.v === 'gather') { const m = this.mark(sp, 'glyph'); m.o.position.set(sp.x, gy, sp.z); m.s.position.y = 1.3 + Math.sin(T0 * 2 + sp.x) * 0.1; m.s.material.rotation = T0 * 0.3; continue; }
          if (t.v === 'go' || t.v === 'sneak') { const m = this.mark(sp, 'go'); m.o.position.set(sp.ax ?? sp.x, gy, sp.az ?? sp.z); m.d.scale.setScalar((this.set.indoor ? 1.4 : 2.6) * (1 + Math.sin(T0 * 3) * 0.08)); m.b.visible = !this.set.indoor; continue; }
          const m = this.mark(sp, 'use');
          if (sp.ref) this.head(sp.ref, m.o.position).y += 0.45; else m.o.position.set(sp.x, this.spotY(sp) + 0.1, sp.z);
          m.g.rotation.y = T0 * 2; m.g.position.y = Math.sin(T0 * 3) * 0.04; const k = g.target === sp ? 1.5 : 1; m.o.scale.setScalar(damp(m.o.scale.x, k, 10, dt));
        }
        for (const h of g.act?.haz || []) { if (h.hit) continue; const m = this.mark(h, 'haz'); m.o.position.set(h.x, this.set.h(h.x, h.z) + 0.05, h.z); m.d.scale.setScalar(h.r * 2.2); m.f.scale.setScalar(h.r * 2.2 * clamp(h.t / h.warn, 0.05, 1)); }
      }
      for (const d of g.details) {
        const near = dist(d, g.me), vis = !d.found && (this.fxs.sight > 0.1 || g.reveal || near < (this.set.indoor ? 3 : 6) || g.target === d);
        if (!vis) continue;
        const m = this.mark(d, 'detail');
        if (d.ref) this.head(d.ref, m.o.position).y += 0.4; else m.o.position.set(d.x, this.set.h(d.x, d.z) + d.y + 0.15, d.z);
        m.g.rotation.y = T0; m.o.scale.setScalar(0.5 + 0.7 * Math.max(this.fxs.sight, g.reveal ? 1 : 0, g.target === d ? 1 : 0));
      }
      for (const f of g.frags || []) {
        if (f.got) continue; const m = this.mark(f, f.twin ? 'twin' : 'amber');
        m.o.position.set(f.x, this.set.h(f.x, f.z), f.z); m.g.position.y = m.s.position.y = 1.1 + Math.sin(T0 * 2.5 + f.i) * 0.12; m.g.rotation.y = T0 * 2 + f.i;
      }
    }
    for (const [k, m] of this.marks) if (!m.live) { this.dropMark(m); this.marks.delete(k); }
  }

  // ------------------------------------------------------------ events
  showThing(id, on) { this.W.show(id, on); for (const l of this.W.lights) if (l.id === id) l.off = !on; }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  flash(a, c = '#ffffff') { this.flashV = Math.max(this.flashV, a); this.R.fx.flashC = c; }
  burst(kind, n, x, y, z, vel) { this.W.puff?.[kind]?.burst(Math.ceil(n * Math.max(0.4, this.R.q.parts)), this.tmp.set(x, y, z), vel); }
  handle(g, ev) {
    if (this.g !== g) return;
    const me = g.me, gy = this.ground(me);
    switch (ev.type) {
      case 'show': this.showThing(ev.id, ev.on); break;
      case 'task': if (me.seated && this.manual > 2 && !this.inShot) { const y = this.openYaw(g); if (Math.abs(wrap(y - this.yaw)) > 0.3) { this.yaw = y; this.blend = T.camBlendSec * 1.5; } } break;
      case 'light': this.showThing(ev.id, true); break;
      case 'swarm': if (this.W.swarm) { this.W.swarm.mood = ev.v; this.swarmT = 4; } break;
      case 'added': this.addActor(ev.e, g); break;
      case 'gone': { const r = this.actors.get(ev.e); if (r) { r.a?.dispose(); r.halo?.removeFromParent(); this.actors.delete(ev.e); } break; }
      case 'dress': { const r = this.actors.get(ev.e); if (r) { r.a?.dispose(); this.actors.delete(ev.e); } this.addActor(ev.e, g); this.burst('glint', 16, ev.e.x, this.ground(ev.e) + 1, ev.e.z); break; }
      case 'warped': { const r = this.actors.get(ev.e); if (r) r.y = null; if (ev.e === me) { this.snap = true; this.yaw = this.openYaw(g); } break; }
      case 'line': if (ev.line.actor && ev.line.actor !== me) this.lastSpk = ev.line.actor; break;
      case 'fx':
        if (ev.k === 'shake') { this.shake(0.9); if (this.set.indoor) this.burst('calc', 80, me.x, gy + 3, me.z); }
        if (ev.k === 'flash') this.flash(0.8, this.set.name === 'stadium' ? '#ff3020' : '#c090ff');
        if (ev.k === 'fire' && !this.fire) { this.fire = new Emitter('fire', { size: [0.3, 0.05], spread: 0.2, rate: 40, v: [0, 1.4, 0] }); this.own.push(this.fire.mat, this.fire.obj.geometry); this.layer.add(this.fire.obj); }
        if (ev.k === 'nofire' && this.fire) { this.fire.on = false; this.burst('smoke', 4, me.x, gy + 1, me.z); }
        break;
      case 'sfx':
        if (ev.k === 'crash' || ev.k === 'thunder') this.shake(0.8);
        if (ev.k === 'thunder' || ev.k === 'shutter') this.flash(0.6);
        if (ev.k === 'shot') { this.shake(0.3); this.flash(0.15, '#ffc080'); }
        if (ev.k === 'thud') this.shake(0.4);
        break;
      case 'use': if (!ev.sp.self && !g.mo.o.quiet) this.burst('glint', 10, ev.sp.x, this.spotY(ev.sp), ev.sp.z); break;
      case 'gather': if (!ev.sp.screen) this.burst(ev.kind === 'glyph' ? 'warp' : 'glint', 18, ev.sp.x, this.set.h(ev.sp.x, ev.sp.z) + 1.2, ev.sp.z); break;
      case 'detail': this.burst('warp', 12, ev.d.x, this.set.h(ev.d.x, ev.d.z) + ev.d.y, ev.d.z); break;
      case 'beat': if (ev.kind === 'dig') this.burst('dust', 6, me.x + Math.sin(me.ry), gy + 0.2, me.z + Math.cos(me.ry)); if (ev.q === 'perfect' && !g.mo.o.quiet) this.burst('glint', 5, me.x, gy + 1.3, me.z); break;
      case 'strike': {
        const y = this.set.h(ev.x, ev.z);
        if (ev.kind === 'shell') { this.burst('boom', 24, ev.x, y + 0.5, ev.z); this.burst('smoke', 10, ev.x, y + 0.8, ev.z); this.burst('dust', 12, ev.x, y + 0.3, ev.z); this.shake(0.7); this.flash(0.25, '#ff9040'); }
        else if (ev.kind === 'kick') { this.burst('snow', 10, ev.x, y + 0.3, ev.z); if (ev.inside) this.shake(0.4); }
        else { for (let i = 0; i < 6; i++) this.burst(this.set.surface === 'snow' ? 'snow' : 'dust', 4, ev.x + (i - 3) * 0.4, y + 0.2, ev.z + (i % 2) * 0.5); this.shake(0.25); }
        break;
      }
      case 'dash': this.burst(this.set.surface === 'snow' ? 'snow' : 'dust', 5, me.x, gy + 0.1, me.z); break;
      case 'caught': this.shake(0.3); this.flash(0.2, '#ff4030'); break;
      case 'leave': this.burst('warp', 40, me.x, gy + 1, me.z); break;
      case 'taskDone': if (ev.task.v === 'climb') this.holdLift = 5; break;
    }
  }

  // ------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.35, 1.1); this.manual = 0; if (this.inShot && this.shot?.back !== undefined) this.snap = true; this.shot = null; this.noShot = 4; }
  get cuts() { return FEEL.cutaway && this.W.canCut; }
  camBox() {
    const c = this.set.cam, r = this.set.roomDim;
    if (c.box) return [...c.box, c.h || 2.7];
    if (r && this.cuts) { const e = c.cut ?? Math.min(T.camCutM, Math.max(1.4, Math.min(r.w, r.d) * 0.4)); return [r.x - r.w / 2 - e, r.z - r.d / 2 - e, r.x + r.w / 2 + e, r.z + r.d / 2 + e, r.h - 0.25]; }
    if (r) return [r.x - r.w / 2 + 0.2, r.z - r.d / 2 + 0.2, r.x + r.w / 2 - 0.2, r.z + r.d / 2 - 0.2, r.h - 0.2];
    return null;
  }
  /** How far the camera can travel from p along d. */
  reach(p, d, max) {
    const b = this.camBox(), rad = this.set.cam.r; let m = max;
    if (b) {
      const lim = (o, v, lo, hi) => { if (v > 1e-5) m = Math.min(m, (hi - o) / v); else if (v < -1e-5) m = Math.min(m, (lo - o) / v); };
      lim(p.x, d.x, b[0], b[2]); lim(p.z, d.z, b[1], b[3]); lim(p.y, d.y, 0.25, b[4]);
    }
    if (rad) { const A = d.x * d.x + d.z * d.z, B = p.x * d.x + p.z * d.z, C = p.x * p.x + p.z * p.z - rad * rad; if (A > 1e-6) m = Math.min(m, (-B + Math.sqrt(Math.max(0, B * B - A * C))) / A); if (d.y > 0) m = Math.min(m, (rad * 0.7 - p.y) / d.y); }
    m = Math.max(0.3, m);
    const R = this.cuts ? this.W.room : null;
    if (!this.set.noBody && !this.set.drive) for (let s = 0.6; s < m; s += 0.3) {
      const x = p.x + d.x * s, y = p.y + d.y * s, z = p.z + d.z * s;
      if (R) { // tall furniture against a wall leaves with that wall
        if (x < R.x0 + 0.9 || x > R.x1 - 0.9 || z < R.z0 + 0.9 || z > R.z1 - 0.9) { const ex = p.x + d.x * m, ez = p.z + d.z * m; if (ex < R.x0 || ex > R.x1 || ez < R.z0 || ez > R.z1) break; }
      }
      if (!this.set.indoor && y < this.set.h(x, z) + 0.25) return Math.max(0.8, s - 0.3);
      for (const c of this.set.cols) if (c.top !== undefined && c.top > y - 0.1 && (this.set.indoor ? c.top > 1.7 : c.top - this.set.h(c.x, c.z) > 1.1) && c.hw * c.hd > 0.15 && hit(c, x, z, 0.15)) { if (!hit(c, p.x, p.z, 0.3)) return Math.max(0.8, s - 0.3); }
    }
    return m;
  }
  dir(yaw, pitch, out = V()) { const c = Math.cos(pitch); return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
  baseDist(g) { const c = this.set.cam; return g.me.look?.ride ? (g.me.look.critter === 'toboggan' ? 5 : T.camRideM) : c.dist || (this.set.indoor ? T.camInM : T.camOutM); }
  openYaw(g) {
    const me = g.me; if (me.look?.ride || this.set.noBody) return me.ry;
    const p = V(me.x, this.ground(me) + 1.5, me.z), want = this.baseDist(g);
    let best = me.ry, bs = -1e9;
    const others = [...g.actors.values()].filter(e => e !== me && e.look && dist(e, me) < 14);
    if (this.set.cam.yaw !== undefined && !me.seated) return this.set.cam.yaw;
    const room = this.cuts ? this.set.roomDim : null;
    for (let i = 0; i < 16; i++) {
      const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, y = me.ry + off, r = this.reach(p, this.dir(y, 0.18), want);
      let s = Math.min(1, r / Math.min(want, 2.2)) * 3 + r / want - Math.abs(off) * (me.seated ? 0.25 : 1.6);
      if (me.seated) { s += Math.abs(off) > 0.8 && Math.abs(off) < 2.6 ? 1.2 : 0; for (const o of others) s += Math.max(0, Math.cos(Math.atan2(o.x - me.x, o.z - me.z) - y)) * 0.8; }
      if (room) { // look into the room, a little off square
        const cx = room.x - me.x, cz = room.z - me.z, cl = Math.hypot(cx, cz);
        if (cl > 0.5) s += Math.cos(Math.atan2(cx, cz) - y) * Math.min(1.5, cl * 0.6);
        s += (1 - Math.abs(Math.cos(y * 2))) * 0.35;
        const cd = this.dir(y, 0.2, this.tmp2), out = Math.max(0, Math.abs(p.x + cd.x * r - room.x) - room.w / 2, Math.abs(p.z + cd.z * r - room.z) - room.d / 2);
        s -= Math.min(1, out / 2) * T.camOutsideCost;
        if (!me.seated) for (const o of others) s += Math.max(0, Math.cos(Math.atan2(o.x - me.x, o.z - me.z) - y)) * 0.5;
      }
      if (this.W.blocks?.length) s -= Math.min(2, this.W.clutter(p, this.tmp.copy(p).addScaledVector(this.dir(y, 0.2, this.tmp2), r))) * 1.2;
      if (s > bs) { bs = s; best = y; }
    }
    return wrap(best);
  }
  /** A two-shot for conversations. */
  pickShot(g) {
    const L = g.line, me = g.me; if (!L || L.side || g.task || me.look?.ride || this.noShot > 0) return null;
    if (g.camOn) { const c = g.camOn, a = V(c.x, this.set.h(c.x, c.z) + 1.4, c.z), y = Math.atan2(c.x - me.x, c.z - me.z) + 0.3, d = this.dir(y, 0.08), r = this.reach(a, d, 6); return { key: 'cam', pos: a.clone().addScaledVector(d, r), at: a, fov: 50 }; }
    if (!FEEL.shots || !this.opts.shots) return null;
    const o = L.actor && L.actor !== me ? L.actor : L.actor === me ? this.partner(g) : (this.shot?.back !== undefined && this.actors.has(this.shot.key) ? this.shot.key : this.shot && this.lastSpk && this.actors.has(this.lastSpk) ? this.lastSpk : null);
    if (!o || !this.actors.get(o)?.a || !this.actors.get(me)?.a) return null;
    const D = dist(o, me);
    if (this.set.cam.r && o.out && Math.hypot(o.x, o.z) > this.set.cam.r && D < 26) return this.throughGlass(g, o);
    if (D > 16 || D < 0.5) return null;
    if (this.shot?.key === o) return this.shot;
    const A = this.head(me), B = this.head(o), mid = A.clone().lerp(B, 0.55); mid.y -= 0.15;
    const ax = Math.atan2(o.x - me.x, o.z - me.z), big = Math.max(this.actors.get(o).a.height, this.actors.get(me).a.height);
    // a tall screen cannot hold two people side by side, so it looks over a shoulder
    const tall = this.w < this.h, side = tall ? T.camShotPortraitRad : T.camShotSideRad;
    if (tall) mid.lerp(B, 0.25);
    const want = clamp(D * (tall ? 0.6 : 0.9) + 2.2 + (big - 1.8) * 1.5, 2.6, 14);
    let best = null, bs = -1;
    for (const off of [1.0, -1.0, 0.65, -0.65, 1.4, -1.4, 2.2, -2.2, 0.35, -0.35]) {
      const y = ax + off, d = this.dir(y, me.seated && /lie/.test(me.pose) ? 0.35 : 0.1), r = this.reach(mid, d, want);
      let s = r / want - Math.abs(Math.abs(off) - side) * (tall ? 0.3 : 0.15) - Math.abs(wrap(y - this.yaw)) * 0.05;
      if (this.cuts) { const rm = this.set.roomDim, cx = rm.x - mid.x, cz = rm.z - mid.z; if (Math.hypot(cx, cz) > 0.6) s += Math.cos(Math.atan2(cx, cz) - y) * 0.12;
        const out = Math.max(0, Math.abs(mid.x + d.x * r - rm.x) - rm.w / 2, Math.abs(mid.z + d.z * r - rm.z) - rm.d / 2); s -= Math.min(1, out / 2) * 0.15; }
      if (this.W.blocks?.length) { const c = this.tmp.copy(mid).addScaledVector(d, r); s -= Math.min(2, this.W.clutter(A, c) + this.W.clutter(B, c)) * 0.3; }
      // keep bystanders out of the foreground
      for (const e of this.actors.keys()) if (e !== me && e !== o) { const ex = e.x - mid.x, ez = e.z - mid.z, al = ex * d.x + ez * d.z; if (al > 0.3 && al < r + 0.3 && Math.abs(ex * d.z - ez * d.x) < 0.6) s -= 0.3; }
      if (s > bs) { bs = s; best = { key: o, pos: mid.clone().addScaledVector(d, r), at: mid, fov: r < want * 0.7 ? 60 : 46, yaw: y }; }
    }
    if (this.set.cam.vista) { // hold the people against the view beyond them
      const [vx, drop] = this.set.cam.vista, y = Math.PI + vx + (mid.x > 0 ? -0.12 : 0.12), r = 6;
      return { key: o, pos: mid.clone().addScaledVector(this.dir(y, 0.32), r), at: V(mid.x + Math.sin(y) * 6, mid.y + drop * 12, mid.z + Math.cos(y) * 6), fov: 55, yaw: y };
    }
    return bs > 0.45 ? best : null;
  }
  /** Talking with someone outside a dome: a long lens on them through a clear pane, and back at the hero for the reply. */
  throughGlass(g, o) {
    const me = g.me, L = g.line, back = L.actor === me || (!L.actor && !o.pose && !!this.shot?.back);
    if (this.shot?.key === o && this.shot.back === back) return this.shot;
    const A = this.head(me), B = this.head(o), ax = Math.atan2(o.x - me.x, o.z - me.z), tall = this.w < this.h, W = this.W;
    const clear = (from, to) => (W.inside?.length ? W.clutter(from, to, W.inside) : 0);
    let best = null, bs = -1e9;
    if (back) {
      for (const off of [0.35, -0.35, 0.6, -0.6, 0.9, -0.9, 0]) {
        const d = this.dir(ax + Math.PI + off, 0.08), r = this.reach(A, d, T.camGlassM), pos = A.clone().addScaledVector(d, r), s = r - clear(A, pos) * 3 - Math.abs(off) * 0.5;
        if (s > bs) { bs = s; best = { key: o, back, pos, at: A.clone().setY(A.y - 0.3), fov: 42, yaw: ax }; }
      }
      return best;
    }
    const h = this.actors.get(o).a.height, at = B.clone().setY(B.y - h * 0.3), low = B.clone().setY(B.y - h * 0.6), R = this.set.cam.r, toward = Math.atan2(o.x, o.z);
    // stand near the glass on the hero's side of the speaker, looking through the middle of a pane
    const lean = clamp(wrap(ax - toward), -0.4, 0.4) + 0.15;
    for (let i = -8; i <= 8; i++) for (const depth of [1.2, 2.4, 3.6]) for (const y of [1.6, 2.0, 2.4]) {
      const ang = toward + i * 0.06, rr = R - depth, pos = V(Math.sin(ang) * rr, y, Math.cos(ang) * rr);
      const gap = Math.min(W.paneGap(pos, B), W.paneGap(pos, low) + 0.25);
      let s = Math.min(gap, 0.9) * 4 - clear(B, pos) * 4 - Math.abs(i * 0.06 - lean) * 1.5 - Math.abs(depth - 2.4) * 0.2 - Math.abs(y - 2.0) * 0.3;
      // keep the hero out of the frame
      const fx = B.x - pos.x, fz = B.z - pos.z, fl = Math.hypot(fx, fz), ex = me.x - pos.x, ez = me.z - pos.z, along = (ex * fx + ez * fz) / fl;
      if (along > -0.5 && Math.abs(ex * fz - ez * fx) / fl < 0.6 + Math.max(0, along) * 0.6) s -= 6;
      if (s > bs) { bs = s; best = { key: o, back, pos, at, fov: clamp(THREE.MathUtils.radToDeg(2 * Math.atan(h * T.camGlassFrameK * (tall ? 1.6 : 1) / pos.distanceTo(B))), 12, 50), yaw: ax, lens: true }; }
    }
    return best;
  }
  updateCamera(dt, g) {
    const cam = this.R.cam, me = g.me, set = this.set, t = g.task, mo = this.opts.motion;
    this.manual += dt; this.noShot = (this.noShot || 0) - dt;
    let fov = T.fovDeg, pos, at, k = 6, dof = 0;
    const portrait = this.w < this.h;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; at = c.look; fov = c.fov || 45; k = c.k || 1000; dof = c.dof || 0; this.roll = c.roll || 0; }
    else if (this.film) {
      pos = V(); at = V(); fov = this.film.camera(wrap(this.yaw - me.ry) * 0.5, pos, at); k = 3; if (this.film.cut) this.snap = true;
    } else if (set.noBody) {
      if (Array.isArray(set.cam.fixed)) { const c = set.cam.fixed, s = Math.sin(this.time * 0.3) * 0.15 * mo; pos = V(c[0] + s, c[1], c[2]); at = V(c[3], c[4], c[5]); fov = 50; }
      else if (set.name === 'limbo') { const a = Math.sin(this.time * 0.03) * 0.25 + wrap(this.yaw - me.ry) * 0.3; pos = V(Math.sin(this.time * 0.05) * 60, 950, 700); at = V(pos.x - Math.sin(a) * 1000, 860 - this.pitch * 200, pos.z - Math.cos(a) * 1000); fov = 55; }
      else { const a = this.time * 0.08 * mo + this.yaw; pos = V(0, 1.6 + Math.sin(this.time * 0.3) * 0.3, this.time * 0.4 * mo); at = V(pos.x + Math.sin(a) * 5, pos.y, pos.z + Math.cos(a) * 5); }
      k = 4;
    } else if (t?.v === 'pipe') {
      const y = this.ground(me) + 2.9; pos = V(me.x + 2.0, y, me.z - 0.2); at = V(me.x + 20, y - 0.3, me.z + (t.look || 0) * 20); fov = 32; k = 1000;
    } else if (rideOf(g) === 'flatcar') { // the whole contraption, seen from beside the track
      const a = 0.9 + wrap(this.yaw - me.ry) + Math.sin(this.time * 0.15) * 0.15 * mo, y = this.ground(me);
      pos = V(me.x + Math.sin(a) * 9.5, y + 3.2, me.z + Math.cos(a) * 9.5); at = V(me.x + 0.6, y + 2.1, me.z); fov = 45; k = 1000;
    } else if (set.cam.reveal && g.shown[set.cam.reveal.on] && this.manual > T.camAutoDelaySec * 2) { // something vast overhead: hold it and the hero in one frame
      const rv = set.cam.reveal, up = this.actors.get(me)?.y || 0, on = t?.v === 'climb' || up > 0.1;
      pos = V(...(on ? rv.near : rv.from)); at = V(...rv.at); fov = rv.fov; k = 2.5;
      if (on) { pos.y += up * 0.6; at.y = up + rv.up + 1.5; }
      this.tooClose = false; this.yaw = Math.atan2(at.x - pos.x, at.z - pos.z);
    } else {
      const rec = this.actors.get(me), h = rec?.a?.height || 1.8, gy = rec?.y ?? this.ground(me);
      const lie = /lie/.test(me.pose || ''), H = set.cam.h && set.cam.dist ? set.cam.h : me.look?.ride ? 1.6 : lie ? 0.5 : me.seated ? 1.15 : h * 0.86;
      // follow
      const moving = me.speed > 0.8 && !me.look?.ride;
      if (g.auto && t?.v === 'look') { const sp = t.spots[0]; this.yaw = turnTo(this.yaw, Math.atan2(sp.x - me.x, sp.z - me.z), 4, dt); }
      else if (me.look?.ride) { if (this.manual > 1) this.yaw = turnTo(this.yaw, me.ry, 4, dt); }
      else if (FEEL.autoCam && moving && this.manual > T.camAutoDelaySec && (this.assist || g.auto)) { const d = wrap(me.ry - this.yaw); if (Math.abs(d) < 2.4) this.yaw = turnTo(this.yaw, me.ry, T.camAutoPerSec * (g.auto ? 2 : 1), dt); }
      if (t?.v === 'look' && this.assist && t.t > 6 && !t.facing) { const sp = t.spots[0]; this.yaw = turnTo(this.yaw, Math.atan2(sp.x - me.x, sp.z - me.z), 1.5, dt); }
      const la = FEEL.lookAhead && !me.look?.ride ? T.lookAheadM : 0;
      this.ahead = (this.ahead || V()).lerp(this.tmp.set((me.vx || 0) * la * 0.25, 0, (me.vz || 0) * la * 0.25), 1 - Math.exp(-2.5 * dt));
      const target = V(me.x + this.ahead.x, gy + H, me.z + this.ahead.z);
      if (this.cuts && FEEL.frame) { // lean toward the middle of the room and the people in it
        const rm = set.roomDim; let fx = rm.x, fz = rm.z, n = 1;
        for (const e of this.actors.keys()) if (e !== me && dist(e, me) < 6) { fx += e.x; fz += e.z; n++; }
        const fk = portrait ? T.camFramePortraitK : 1, fm = T.camFrameMaxM * fk;
        let ox = (fx / n - me.x) * T.camFrameK * fk, oz = (fz / n - me.z) * T.camFrameK * fk; const ol = Math.hypot(ox, oz);
        if (ol > fm) { ox *= fm / ol; oz *= fm / ol; }
        target.x += ox; target.z += oz; target.y -= 0.2;
      }
      if (this.snap || me.look?.ride) this.piv.copy(target); else { this.piv.x = damp(this.piv.x, target.x, T.camFollowPerSec * 1.5, dt); this.piv.z = damp(this.piv.z, target.z, T.camFollowPerSec * 1.5, dt); this.piv.y = damp(this.piv.y, target.y, 6, dt); }
      let want = this.baseDist(g) * this.zoom * (portrait && !this.cuts ? 1.25 : 1);
      if (g.act && !g.act.free) want *= 0.85; if (g.act?.free) want *= 1.3;
      const d = this.dir(this.yaw, this.pitch), r = this.reach(this.piv, d, want);
      this.camD = this.camD === null || this.snap || r < this.camD ? r : damp(this.camD, r, 3, dt);
      pos = this.piv.clone().addScaledVector(d, this.camD); at = this.piv.clone();
      if (!set.indoor) pos.y = Math.max(pos.y, set.h(pos.x, pos.z) + 0.3);
      // shoulder offset outdoors
      if (!set.indoor && !me.look?.ride && !me.seated) { const s = (portrait ? 0.15 : 0.35) * clamp(this.camD / 4, 0, 1); at.x -= Math.cos(this.yaw) * s; at.z += Math.sin(this.yaw) * s; pos.x -= Math.cos(this.yaw) * s; pos.z += Math.sin(this.yaw) * s; }
      if (t?.v === 'look') { const sp = t.spots[0]; if (t.facing && !sp.self) { at.y += clamp((this.spotY(sp) - at.y) / Math.max(3, dist(sp, me)), -0.4, 0.8) * 3; fov -= 8 * (t.prog || 0); } }
      if (FEEL.fovKick) fov += (me.look?.ride ? clamp(me.speed / 17, 0, 1) * 10 : clamp((me.speed - 3.8) / 2, 0, 1) * T.fovRunDeg) * mo;
      if (this.cuts) fov += T.camInFovDeg - T.fovDeg + clamp((2.4 - this.camD) * 8, 0, 12);
      else if (set.indoor) fov += 6 + clamp((2.4 - this.camD) * 8, 0, 12);
      k = 1000;
      const shot = this.pickShot(g);
      if (shot) {
        if (shot !== this.shot) { if (shot.back !== undefined) this.snap = true; this.shot = shot; this.shotT = 0; }
        this.shotT += dt; pos = shot.pos.clone().lerp(shot.at, Math.min(shot.lens ? T.camGlassDriftK : 0.12, this.shotT * 0.012) * mo); at = shot.at; fov = shot.fov + (portrait && !shot.lens ? (this.cuts ? 4 : 14) : 0); k = 3.5; dof = 0.6; this.inShot = true;
      } else {
        if (this.inShot) { this.inShot = false; this.blend = T.camBlendSec * 1.5; if (this.shot?.back !== undefined) this.snap = true; if (this.shot?.yaw !== undefined && !me.seated) this.yaw = this.shot.yaw; }
        this.shot = null;
        if (this.blend > 0) { this.blend -= dt; k = 4; }
      }
      this.tooClose = !shot && this.camD < 0.75 && !me.look?.ride;
    }
    if (portrait && !this.cine && !(this.inShot && this.shot?.lens)) fov = Math.min(85, fov + (this.cuts ? 8 : 12));
    if (this.snap || k >= 1000) { this.pos.copy(pos); this.at.copy(at); cam.fov = fov; }
    else { const e = 1 - Math.exp(-k * dt); this.pos.lerp(pos, e); this.at.lerp(at, e); cam.fov = damp(cam.fov, fov, 4, dt); }
    this.snap = false;
    cam.position.copy(this.pos); cam.up.set(0, 1, 0); cam.lookAt(this.at);
    if (this.cine && this.roll) cam.rotateZ(this.roll);
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const n = i => Math.sin(this.time * 31 + i * 7) * 0.6 + Math.sin(this.time * 47 + i * 3) * 0.4, a = THREE.MathUtils.degToRad(T.shakeMaxDeg) * s; cam.rotateX(n(1) * a); cam.rotateY(n(2) * a); cam.rotateZ(n(3) * a); cam.position.y += n(4) * T.shakeMaxM * s; }
    const far = set.name === 'limbo' || set.film || set.name === 'canyon' || set.name === 'flats' ? 9000 : 3000, near = set.name === 'limbo' ? 5 : set.film ? 1 : 0.1;
    cam.far = far; cam.near = near; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const f = this.R.fx; f.dof = damp(f.dof, dof, 3, dt); f.focus = this.pos.distanceTo(this.at);
    // while walking, only the far distance softens, and never when something out there must be seen
    f.farDof = !this.cine && !this.film && !set.noBody && !set.indoor && !set.cam.vista && !set.cam.reveal && t?.v !== 'look' && t?.v !== 'pipe' && this.R.q.detail > 1 ? T.farDofK * mo : 0;
  }

  // ------------------------------------------------------------ frame
  render(g, dt) {
    if (!g || this.g !== g) return;
    this.time += dt;
    const me = g.me, t = g.task, F = this.fxs, f = this.R.fx, W = this.W;
    this.idleT = me.speed > 0.2 ? 0 : this.idleT + dt;
    if (t?.v === 'hold' && t.ui.what === 'sink') this.sink = damp(this.sink, t.prog || 0, 3, dt);
    if (this.swarmT > 0 && (this.swarmT -= dt) <= 0 && W.swarm) W.swarm.mood = 0;
    this.updateActors(dt, g); this.updateGhosts(dt);
    if (this.film) this.updateFilm(dt, g);
    if (this.fire) { this.fire.pos.set(me.x, this.ground(me) + 0.9, me.z); this.fire.update(dt); }
    // footsteps
    if (me.speed > 1 && !me.look?.ride) { this.stepD += me.speed * dt; if (this.stepD > T.stepGapM * (this.set.indoor ? 0.7 : 1)) { this.stepD = 0; this.onStep?.(this.set.surface, me.speed); if (this.set.surface === 'snow' && me.speed > 3) this.burst('snow', 2, me.x, this.ground(me) + 0.1, me.z); } }
    if (t?.v === 'drive' && me.look?.critter === 'toboggan' && Math.random() < 0.6) this.burst('snow', 1, me.x, this.ground(me) + 0.1, me.z);
    if (g.hold > 0 && Math.random() < g.hold) this.burst('warp', 2, me.x, this.ground(me) + 1, me.z);
    if (this.set.amb === 'raid' && (this.raidT = (this.raidT || 0) - dt) <= 0) { this.raidT = 1.5 + Math.random() * 2.5; this.shake(0.45); this.burst('calc', 50, me.x, 3.5, me.z); this.onStep?.('rumble', 1); }
    this.updateCamera(dt, g); W.cutFor(this.R.cam.position); this.updateCrowd(dt); this.updateMarks(dt, g);
    G.uHero.value.set(me.x, this.ground(me), me.z);

    // screen effects
    const sleep = t?.v === 'hold' && t.ui.what === 'sleep' ? t.prog || 0 : 0;
    F.dark = damp(F.dark, g.fx.dark ? 1 : 0, g.fx.dark ? 8 : 2.5, dt); F.dim = damp(F.dim, g.fx.dim ? 1 : 0, 1.5, dt); F.white = damp(F.white, g.fx.white ? 1 : 0, 3, dt);
    F.tears = damp(F.tears, g.fx.tears ? 1 : 0, 1.5, dt); F.glow = damp(F.glow, g.fx.glow ? 1 : 0, 2, dt); F.hide = damp(F.hide, t?.v === 'hide' ? (t.ui.on ? 1 : 0.2) : sleep, 6, dt);
    F.sight = damp(F.sight, g.sight ? 1 : 0, 1 / T.sightFadeSec * 2, dt);
    const dread = t?.v === 'sneak' && !t.w ? (t.state === 'watch' ? 1 : t.state === 'warn' ? 0.5 : 0) : 0; F.dread = damp(F.dread || 0, dread, 5, dt);
    this.flashV = Math.max(0, this.flashV - dt / T.flashSec);
    const darkK = 1 - F.dark * 0.995;
    G.uBake.value = darkK; this.R.scene.environmentIntensity = W.L.env * darkK; this.R.sun.intensity = (W.L.sunI || 0) * darkK;
    for (const l of W.lights) l.k = darkK;
    const keep = g.fx.dark && g.shown.dial;
    f.exposure = (1 - F.dim * 0.6) * (1 - F.hide * 0.75) * (1 - F.dread * 0.5) * (1 + F.glow * 0.5);
    f.tears = F.tears; f.sight = F.sight; f.blur = F.dim * 3 + F.hide * 4 + F.glow * 1.5;
    f.flash = this.flashV * this.opts.flash * 0.6;
    f.warp = Math.max(this.warp, g.hold * 0.45) * (0.25 + 0.75 * this.opts.motion);
    const fade = Math.max(this.fade, this.warp > 0 && this.opts.motion < 0.5 ? this.warp : 0, F.white * 0.92, keep ? 0 : F.dark * 0.9);
    f.fade = fade; f.fadeC = F.white > 0.05 && this.fade < 0.5 ? '#f4f4f0' : this.warp > 0.3 ? '#2a1040' : '#000000';
    f.warpC = '#3a1a60';
    if (this.layer) for (const r of this.actors.values()) if (r.a && r.e !== me) r.a.root.visible = F.dark < 0.9;
    const focus = this.set.noBody ? this.at : this.tmp.set(me.x, this.ground(me), me.z);
    this.shadeFeet();
    W.update(dt, focus, this.time);
    this.R.render(dt, focus);
  }
  /** A soft pool of shade where each figure meets the ground. */
  shadeFeet() {
    const S = this.shade, set = this.set, L = this.W.L, cam = this.R.cam.position;
    S.begin(L.indoor ? 0.6 : this.R.q.shadow && L.sunI > 2 ? 0.4 : 0.55);
    if (!set.noBody && !this.film && set.surface !== 'water' && set.surface !== 'none') {
      const one = (a, x, y, z, ry, pose) => {
        if (!a.root.visible || a.bird || Math.abs(x - cam.x) + Math.abs(z - cam.z) > 60) return;
        const g = set.h(x, z), up = y - g; if (up > 0.6 || up < -0.3) return;
        const k = 1 - Math.max(0, up) / 0.6, h = a.height || 1.7;
        if (a instanceof Person) { const lie = /lie/.test(pose || ''); if (/float/.test(pose || '')) return; S.add(x, g, z, ry, lie ? 1.0 : 1.15 * h / 1.8, lie ? 2.2 : 1.0 * h / 1.8, k); }
        else if (a.kind) { const b = a.m.children[0] || a.m, s = a.kind === 'tralf' ? h * 0.9 : 0; if (s) S.add(x, g, z, ry, s, s, k); else if (b.geometry?.boundingBox) { const bb = b.geometry.boundingBox, sc = a.m.scale.x; S.add(x, g, z, ry, (bb.max.x - bb.min.x) * sc * 1.3, (bb.max.z - bb.min.z) * sc * 1.25, k); } }
        else S.add(x, g, z, ry, h * 0.8, h * 1.7, k);
      };
      for (const [e, rec] of this.actors) if (rec.a && !(e.seated && rec.y - set.h(e.x, e.z) > 0.2)) one(rec.a, e.x, rec.y, e.z, e.ry, rec.a.cur?.name || e.pose);
      for (const c of this.crowd) if (!c.y) one(c.a, c.x, c.a.root.position.y, c.z, c.ry, c.pose);
    }
    S.end();
  }
  /** Screen position of a world point, in CSS pixels. */
  project(x, y, z, out = {}) {
    const v = this.tmp2.set(x, y, z).project(this.R.cam);
    out.behind = v.z > 1; out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.on = !out.behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; return out;
  }
  /** Ground point under a screen position. */
  pick(sx, sy) {
    const o = this.R.cam.position, d = V(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.R.cam).sub(o).normalize();
    if (d.y > -0.02) return null;
    for (let s = 0.5; s < 80; s += 0.25) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (y <= this.set.h(x, z)) return { x, z }; }
    return null;
  }
}
