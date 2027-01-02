// Turns the simulation into a scene: actors, props, effects and the camera.
import * as THREE from './three.js';
import { Actor, need, ready, partsFor, release } from './actor.js';
import { lookOf, carlParts, donutParts, PEER_WEAPONS } from './looks.js';
import { World, loadWorldTex, setTextures } from './world.js';
import { makeProp, PROPS, propMaterial, pbr, panel, SURF } from './props.js';
import { makeWell } from './well.js';
import { makeSpray } from './decals.js';
import { COL, BLUEFIRE } from './fx.js';
import { ACTIONS } from './anim.js';
import { shared } from './model.js';
import { keepAlpha } from './atmos.js';
import { T, F } from '../core/tuning.js';
import { TIERS, MOBS, BOSSES, DEFAULT_LOOK } from '../core/data.js';
import * as S from '../core/state.js';
import { groundY, walkable, makeLayout, clampIn, behind } from '../core/layout.js';
import { clamp, damp, wrap, angleTo, dist, lerp, TAU } from '../core/util.js';
import { parseWave } from '../core/game.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V();
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const MISSILE = [2.0, 0.45, 4.0], BLUE = [0.5, 1.6, 5];
const SHOT = {
  missile: { col: MISSILE, w: 0.16 }, arrow: { col: [1.6, 1.4, 1.1], w: 0.04 }, shuriken: { col: [3, 0.5, 0.4], w: 0.06, mesh: 'shuriken', s: 2 }, sling: { col: [1.2, 1.1, 1], w: 0.05 },
  goo: { col: COL.venom, w: 0.22 }, lava: { col: COL.fire, w: 0.3, orb: 0.28 }, acid: { col: COL.venom, w: 0.25, orb: 0.22 },
  bomb: { col: COL.ember, w: 0.08, mesh: 'dynamite', s: 1.8 }, grenade: { col: COL.ember, w: 0.08, mesh: 'grenade', s: 2.4 }, jug: { col: BLUE, w: 0.1, mesh: 'jug', s: 1.3 }, plate: { col: [1, 1, 1], w: 0.05, mesh: 'plate', s: 1.6 },
};
const ZONE = { fire: [0.1, 0.4, 1.8], lava: [1.8, 0.4, 0.05], acid: [0.3, 1.1, 0.12], spikes: [1.5, 1.5, 1.6] };
const TALL = { cage: 0.9, train: 2, redoubt: 2.5, wc: 0.5 };
const PROP_SCALE = { potion: 1.5, giftbox: 1.5, khakis: 1.6, photo: 1.3, chest: 1.1 };

/** Everything a chapter may need loaded before it starts. */
export function chapterNeeds(ch) {
  const looks = new Set(['carl', 'donut', 'blob']), sets = new Set([ch.set]);
  const npc = spec => { const [id, lk] = String(spec).split(':'); looks.add(lk || DEFAULT_LOOK[id] || id); };
  const mobs = s => String(s).split(';').forEach(w => parseWave(w).forEach(([k]) => looks.add(MOBS[k].look)));
  const cmd = x => {
    if (x[0] === 'npc' || x[0] === 'spawn' || x[0] === 'ally') npc(x[1]);
    else if (x[0] === 'set') sets.add(x[1]);
    else if (x[0] === 'crowd') { looks.add(x[1]); looks.add('elder2'); }
    else if (x[0] === 'prop' && x[1] === 'train') { looks.add('elder'); looks.add('elder2'); }
    else if (x[0] === 'fx' && x[1] === 'passby') looks.add('swineball');
    else if (x[0] === 'fx' && x[1] === 'grubs') looks.add('grub');
  };
  ch.cast.forEach(cmd);
  for (const b of ch.beats) {
    for (const x of S.allCmds(b)) cmd(x);
    const a = b.a || [], o = b.o || {};
    if (b.t === 'fight') mobs(a[0]); if (b.t === 'play' && a[2]) mobs(a[2]); if (o.mobs) mobs(o.mobs);
    if (b.t === 'boss') { looks.add(BOSSES[a[0]].look); if (BOSSES[a[0]].adds) looks.add(BOSSES[a[0]].adds); }
    if (o.chaser) looks.add(o.chaser); if (o.swarm) looks.add('grub');
    if (b.t === 'do' && a[0] === 'raise') looks.add('clurichaun');
    if (b.t === 'escort' && a[0] !== 'train') npc(a[0]);
  }
  return { looks: [...looks], tex: [...new Set([...sets].flatMap(setTextures))] };
}
export async function preload(ch, onStep, trim = false) {
  const { looks, tex } = chapterNeeds(ch); if (trim) release(looks); let n = 0; const all = looks.length + 1;
  const step = p => p.catch(() => {}).then(() => onStep?.(++n / all));
  await Promise.all([step(loadWorldTex(tex)), ...looks.map(l => step(need(l)))]);
}

function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); /* a tight contact core inside a soft falloff */ g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function domeMat(col) {
  return keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, c: { value: new THREE.Color(...col) }, k: { value: 1 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uTime, k; uniform vec3 c; varying vec3 vN, vV, vP; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec3 p = normalize(vP); float hex = sin(p.x*24.0+uTime)*sin(p.y*24.0-uTime*1.3)*sin(p.z*24.0); float band = smoothstep(0.9,1.0,sin(p.y*8.0-uTime*3.0)); gl_FragColor = vec4(c*(f*f*f*1.4 + 0.03 + smoothstep(0.5,0.9,hex)*0.12 + band*0.15)*k, 1.0); }' }));
}
function beamMat(col) {
  return keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, c: { value: new THREE.Color(...col) } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uTime; uniform vec3 c; varying vec2 vU; varying vec3 vN,vV; void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float s=0.75+0.25*sin(vU.y*20.0-uTime*3.0+vU.x*12.0); gl_FragColor=vec4(c*f*f*s*(1.0-vU.y)*(1.0-vU.y),1.0);}' }));
}

export class View {
  constructor(stage) {
    this.stage = stage; this.scene = stage.scene; this.fx = stage.fx; this.camera = stage.camera;
    this.ents = new Map(); this.props = new Map(); this.teles = new Map(); this.zones = new Map(); this.shots = new Map(); this.drops = new Map(); this.extras = []; this.temp = [];
    this.opts = { shake: 1, flash: 1, blood: true, follow: true };
    this.cam = { yaw: 0, pitch: T.camPitch, dist: T.camDistM, want: T.camDistM, look: V(), pos: V(), at: V(), manual: 0, kick: 0, snap: true, real: T.camDistM, blend: 0, cine: null, shot: 0 };
    this.trauma = 0; this.hurt = 0; this.time = 0; this.flashC = V(); this.white = 0; this.flipK = 0; this.override = null; this.frame = 0;
    this.layer = new THREE.Group(); this.scene.add(this.layer);
    this.blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.blobMat = keepAlpha(new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: stage.q.shadow ? 0.7 : 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    this.orbGeo = new THREE.SphereGeometry(1, 12, 8); this.orbMats = {};
    this.domeGeo = new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2);
    this.marker = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 6, 12, 1, true).translate(0, 3, 0), beamMat([1.2, 0.8, 0.25])); this.marker.visible = false; this.scene.add(this.marker);
    this.fx.extra = R => this.ribbons(R);
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere();
    this.chest = null; this.ride = null; this.loading = false;
  }

  bind(g) { this.clear(); this.g = g; this.L = null; this.cam.snap = true; this.cam.hold = null; this.trauma = 0; this.hurt = 0; this.white = 0; this.flashC.set(0, 0, 0); }
  clear() {
    for (const v of this.ents.values()) this.dropEnt(v);
    for (const p of this.props.values()) this.dropProp(p);
    for (const s of this.shots.values()) s.mesh?.removeFromParent();
    for (const d of this.drops.values()) d.removeFromParent();
    for (const z of this.zones.values()) z.mesh?.removeFromParent();
    for (const a of this.extras) a.dispose();
    for (const t of this.temp) t.end();
    this.setChest(null); this.chestAt = this.chestYaw = null; this.carried?.dispose();
    this.ents.clear(); this.props.clear(); this.teles.clear(); this.zones.clear(); this.shots.clear(); this.drops.clear();
    this.extras = []; this.temp = []; this.shell = null; this.goalDecal = null; this.wedgeDecal = null; this.swarm = null; this.chest = null; this.carried = null;
    this.endRide(); this.fx.clear(); this.stage.extraLights = [];
  }
  dropEnt(v) { v.a.dispose(); v.blob.removeFromParent(); v.gone = true; }
  dropProp(p) { p.o?.removeFromParent(); p.o?.userData.free?.(); for (const a of p.crew || []) a.dispose(); p.mat?.dispose(); }

  /** Make sure the world matches the game's layout. */
  syncWorld() {
    const g = this.g; if (this.L === g.L) return true;
    if (this.pendingL === g.L) return false;
    const L = g.L; this.pendingL = L;
    const build = () => {
      if (this.g !== g || g.L !== L) { if (this.pendingL === L) this.pendingL = null; return; }
      this.pendingL = null; this.clear(); this.L = L;
      this.world = new World(L, this.stage.q); this.stage.setWorld(this.world);
      if (g.collapsed) this.world.collapse(true);
      if (g.beacon) this.world.showBeacon();
      this.dressWorld();
      this.cam.snap = true; this.cam.yaw = g.p.yaw; this.cam.pitch = T.camPitch; this.fadeIn = 1;
      this.onWorld?.();
    };
    const p = loadWorldTex(setTextures(L.set)); p.then(build, build);
    return false;
  }
  dressWorld() {
    const w = this.world, q = this.stage.q;
    const add = (look, fn) => need(look).then(() => { if (this.world === w) fn(); }).catch(() => {});
    if (w.pupae) add('pupa', () => w.pupae.slice(0, q.detail ? 16 : 7).forEach(([x, z, s]) => { const a = new Actor('pupa', { s }).attach(this.layer); a.root.position.set(x, 0, z); a.yaw = rnd(6); a.static = true; this.extras.push(a); }));
    if (w.pets) w.pets.forEach(([x, z, l], i) => { if (!q.detail && i % 2 && !['vespa', 'ralph', 'grub'].includes(l)) return; add(l, () => { const a = new Actor(l, { s: { ralph: 0.7, vespa: 0.8, slime: 0.7, rat: 1.1, thug: 0.8, grub: 1.8 }[l] || 1.2 }).attach(this.layer); a.root.position.set(x, l === 'vespa' ? 0.75 : 0.12, z); a.yaw = Math.PI; this.extras.push(a); }); });
    if (w.screenAt) this.makeScreens(w);
    if (this.g.demo) this.dressDemo(w);
  }
  /** The title tableau: Donut enthroned on a golden chest, braziers and a lit hall behind. */
  dressDemo(w) {
    const c = this.g.cat, k = this.g.carl;
    w.clearLive(c.x, c.z, 6);
    const o = makeProp('chest', { mat: propMaterial(0xd8a040, 1.5), s: 0.85 }); o.position.set(c.x, 0, c.z); o.rotation.y = 0.25; w.root.add(o); w.own.push(o.userData.mat);
    c.y = PROPS.chest.box.max.y * 0.85 - 0.05;
    for (const [x, z] of [[-2.5, 51.5], [1.5, 40]]) { const b = makeProp('brazier', { s: 1.2 }); b.position.set(x, 0, z); w.root.add(b); w.fire(x, 1.44, z, 0.6, 1.4); }
    w.light(k.x + 1.5, 2.6, k.z + 2.5, [1, 0.85, 0.7], 0.7, 8).glow = 0;
    w.light(k.x - 1.5, 2.8, k.z - 2.2, [0.45, 0.6, 1], 1.3, 7).glow = 0;
    w.light(c.x + 0.4, 0.9, c.z + 1.6, [1, 0.8, 0.6], 0.35, 4).glow = 0;
    if (this.stage.post) { this.stage.post.params.haze = 0.02; this.stage.post.params.mist = 0.04; }
  }
  makeScreens(w) {
    const s = w.screenAt, c = document.createElement('canvas'); c.width = 1024; c.height = 208;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const grp = new THREE.Group(); grp.position.set(s.x, s.y, s.z); grp.rotation.y = s.ry; grp.scale.setScalar(s.s);
    for (let i = -1; i <= 1; i++) {
      const geo = new THREE.PlaneGeometry(1.32, 0.8), uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + 1 + uv.getX(k)) / 3);
      const m = new THREE.Mesh(geo, panel(t, 1.3, 0.18, 0.05)); m.position.set(i * 1.5, 0, 0.01); grp.add(m); w.own.push(geo, m.material);
    }
    w.root.add(grp); w.own.push(t); w.screen = { c, t, key: '' };
  }
  paintScreens() {
    const sc = this.world.screen; if (!sc) return;
    const g = this.g, show = g.beat?.t === 'show' ? g.beat.a[0] : '', key = `${show}|${g.clock}|${show ? Math.floor(this.time * 4) : 0}|${g.s.score}`;
    if (key === sc.key) return; sc.key = key;
    const x = sc.c.getContext('2d'), W = 1024 / 3, H = 208;
    const left = ['12,941,336', '9,676,554', '4,122,880', '1,292,526'];
    const panes = [['REMAINING CRAWLERS', left[Math.min(3, Math.floor(g.ch.n / 12))], '#ff5040'], ['TIME TO COLLAPSE', g.clock, '#ffd060'], ['DUNGEON CRAWLER WORLD', show || 'Stand by', '#60c0ff']];
    panes.forEach(([h, v, col], i) => {
      const x0 = i * W; const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c1424'); gr.addColorStop(1, '#02040a'); x.fillStyle = gr; x.fillRect(x0, 0, W, H);
      if (show && i !== 1) { for (let k = 0; k < 9; k++) { x.fillStyle = `hsla(${(k * 40 + this.time * 60 + i * 90) % 360},80%,${20 + (k % 3) * 12}%,0.6)`; x.beginPath(); x.arc(x0 + ((k * 97 + this.time * 80) % W), (k * 53) % H, 30 + k * 6, 0, TAU); x.fill(); } }
      x.save(); x.beginPath(); x.rect(x0, 0, W, H); x.clip();
      x.textAlign = 'center'; x.fillStyle = col; x.font = '700 20px sans-serif'; x.fillText(show && i === 0 ? '● LIVE' : h, x0 + W / 2, 44);
      let fs = 44; const txt = show && i === 0 ? show : v; x.font = `900 ${fs}px Impact, sans-serif`; const m = x.measureText(txt).width; if (m > W - 30) { fs *= (W - 30) / m; x.font = `900 ${fs}px Impact, sans-serif`; }
      x.fillStyle = '#fff'; x.fillText(txt, x0 + W / 2, 124);
      x.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < H; y += 4) x.fillRect(x0, y, W, 1);
      x.restore();
    });
    sc.t.needsUpdate = true;
  }

  // ------------------------------------------------------------ actors
  lookFor(e) { return e === this.g.cat && this.g.donutMode === 'blob' ? 'blob' : e.look; }
  make(e) {
    const look = this.lookFor(e), g = this.g;
    if (!ready(look)) { need(look).catch(() => {}); return null; }
    const o = {};
    if (e === g.carl) o.parts = carlParts(g.s, g.ch.n);
    else if (look === 'donut') o.parts = donutParts(g.s);
    if (e.chair) o.chair = true;
    if (e.team === 'npc' && !e.monster) { o.calm = true; if (lookOf(look).anim === 'biped') o.unarmed = look !== 'shamanka'; }
    if (e.zombie) o.all = [0.6, 1.1, 0.7];
    if (e.team === 'peer') { const k = Math.abs(e.peer); o.look = { R: PEER_WEAPONS[k % PEER_WEAPONS.length] }; o.tint2 = [[1, 0.4, 0.3], [0.3, 0.6, 1.2], [0.4, 1, 0.5], [1.1, 0.8, 0.3], [0.9, 0.4, 1.1]][k % 5]; }
    if (e.team === 'chaser' && look === 'bard') o.s = 1.3;
    const a = new Actor(look, o).attach(this.layer); a.yaw = e.yaw;
    const blob = new THREE.Mesh(this.blobGeo, this.blobMat); blob.renderOrder = 2; this.layer.add(blob);
    const v = { e, a, look, blob, x: e.x, y: groundY(g.L, e.x, e.z) + (e.y || 0), z: e.z, acc: 0, idle: 0, born: this.time, sp: 0 };
    a.root.position.set(v.x, v.y, v.z);
    if (e.dead) { a.anim.dead = 1; a.update(0.02, { dead: true, deadNow: true }); } else a.update(0.02, {});
    if (e === g.carl) this.redress(v);
    if (e.team === 'foe' && !e.dead) { a.fade = 0.9; v.spawn = 1; }
    this.ents.set(e.id, v);
    return v;
  }
  redress(v) {
    const g = this.g; v ||= this.ents.get(g.carl.id);
    if (v) { v.a.dress(carlParts(g.s, g.ch.n)); v.a.setCape(g.s.gear.back === 'cloak' && this.stage.q.capes); }
    const d = this.ents.get(g.cat.id); if (d?.look === 'donut') d.a.dress(donutParts(g.s));
  }
  of(e) { return e ? this.ents.get(e.id) : null; }
  mid(e, out = V()) { const v = this.of(e); return v ? out.set(v.x, v.y + Math.min(3, v.a.height * 0.6) + (v.a.look.hover || 0), v.z) : out.set(e.x, (e.y || 0) + 1, e.z); }
  top(e) { const v = this.of(e); return v ? v.y + v.a.height + (v.a.look.hover || 0) + (v.a.look.lift || 0) : (e.y || 0) + 1.8; }
  flash(v, c, k = 1) { if (v && F.hitFlash && this.opts.flash > 0) v.a.hitFlash(c[0], c[1], c[2], k * this.opts.flash); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  screenFlash(r, g, b, k = 1) { k *= this.opts.flash; this.flashC.set(Math.max(this.flashC.x, r * k), Math.max(this.flashC.y, g * k), Math.max(this.flashC.z, b * k)); }
  gy(x, z) { return groundY(this.g.L, x, z); }

  // ------------------------------------------------------------ events
  handle(events) {
    const g = this.g, fx = this.fx;
    for (const ev of events) {
      switch (ev.t) {
        case 'snap': this.cam.snap = true; for (const v of this.ents.values()) { v.x = v.e.x; v.z = v.e.z; } break;
        case 'reset': for (const v of this.ents.values()) this.dropEnt(v); this.ents.clear(); for (const t of this.temp) t.end(); this.temp = []; this.cam.snap = true; this.redress(); break;
        case 'inv': case 'gear': this.redress(); break;
        case 'shake': this.shake(ev.a); break;
        case 'anim': this.animate(ev); break;
        case 'hit': this.onHit(ev); break;
        case 'die': this.onDie(ev); break;
        case 'hurt': {
          const v = this.of(ev.e); if (!v) break;
          if (!ev.dot) { v.a.anim.hit(1); this.flash(v, [1, 0.15, 0.1], 0.9); this.hurt = Math.min(1, this.hurt + 0.35 + ev.n / ev.e.max * 3); }
          else this.hurt = Math.min(1, this.hurt + 0.1);
          break;
        }
        case 'heal': { const p = ev.e; fx.motes(p.x, this.gy(p.x, p.z), p.z, COL.heal, 26, 0.7, 2.4, 1.1, 0.14); fx.wave(p.x, p.z, 2.2, COL.heal, 0.6); this.flash(this.of(p), [0.3, 1, 0.5], 0.5); break; }
        case 'dodge': { const p = ev.e; fx.burst(p.x, 1, p.z, COL.frost, 18, 4, 0.2, 0.5); fx.wave(p.x, p.z, 3, COL.frost, 0.4); this.cam.kick = 0.6; break; }
        case 'weak': { const m = this.mid(ev.e); fx.burst(m.x, m.y, m.z, COL.gold, 30, 6, 0.35, 0.8); fx.wave(ev.e.x, ev.e.z, ev.e.r + 3, COL.gold, 0.6); break; }
        case 'bossmove': { const v = this.of(ev.e); if (v) v.move = ev.mv; break; }
        case 'boss': { const e = ev.e; fx.ringDust(e.x, e.z, 6, 20, { a: 0.3 }); fx.debris(e.x, e.z, 20, 9); this.shake(0.6); fx.after(0.3, () => this.of(e)?.a.play('roar', { dur: 1.6 })); break; }
        case 'shoot': { const pr = ev.pr, S_ = SHOT[pr.kind] || SHOT.goo; if (pr.kind === 'missile') { const m = this.mid(pr.from, _a); fx.glow(m.x, m.y, m.z, S_.col, pr.big ? 0.8 : 0.45, 0.18, 0.7); if (pr.big) fx.light(m.x, m.y + 0.5, m.z, S_.col, 14, 0.3); } break; }
        case 'impact': {
          const pr = ev.pr, S_ = SHOT[pr.kind] || SHOT.goo, k = pr.big ? 1.8 : 1;
          fx.glow(ev.x, ev.y, ev.z, S_.col, 0.7 * k, 0.2, 0.6); fx.impact(ev.x, ev.y, ev.z, S_.col, 0.7 * k, 0.18); fx.burst(ev.x, ev.y, ev.z, S_.col, 12 * k, 5 * k, 0.13 * k, 0.45);
          if (pr.big) { fx.wave(ev.x, ev.z, 3, S_.col, 0.4); fx.light(ev.x, ev.y, ev.z, S_.col, 24, 0.3); fx.sparks(ev.x, ev.y, ev.z, S_.col, 14, 9); }
          break;
        }
        case 'blast': if (ev.kind === 'jug') this.boom(ev.x, ev.z, ev.r * 0.8, [0.25, 0.8, 3], true); else this.boom(ev.x, ev.z, ev.r); break;
        case 'strike': this.onStrike(ev.tele); break;
        case 'fx': this.effect(ev); break;
        case 'levelup': { const p = g.p, y = this.gy(p.x, p.z); fx.pillar(p.x, p.z, COL.gold, 6, 1.4, 1.2); fx.motes(p.x, y, p.z, COL.gold, 50, 1, 3.5, 1.4, 0.16); fx.wave(p.x, p.z, 4, COL.gold, 0.8); fx.light(p.x, y + 2, p.z, COL.gold, 30, 1); break; }
        case 'favor': { const p = g.p; fx.burst(p.x, 1.5, p.z, COL.gold, 50, 7, 0.3, 1, 3, 5); fx.wave(p.x, p.z, 6, COL.gold, 0.8); this.confetti(p.x, p.z); break; }
        case 'spawn': if (ev.e.team === 'foe') { fx.smoke(ev.e.x, 0.2, ev.e.z, 5, { size: 1 + ev.e.r, sp: 1.5 }); } else if (ev.e.nid) fx.burst(ev.e.x, 1, ev.e.z, COL.white, 8, 2, 0.15, 0.5); break;
        case 'unmask': { const v = this.of(ev.e); if (v) { v.a.dress(partsFor(v.a.rig.model, [])); const m = this.mid(ev.e); fx.burst(m.x, m.y + 0.6, m.z, COL.gold, 20, 3, 0.2, 0.8, 0, 5); } break; }
        case 'line': this.cam.speaker = ev.e || null; this.cam.lineN = (this.cam.lineN || 0) + 1; break;
        case 'chose': if (ev.h >= 3) { if (this.world?.cheer !== undefined) this.world.cheer = 1; this.confetti(g.p.x, g.p.z); } break;
        case 'box': this.openChest(ev.b); break;
        case 'assist': if (ev.from !== g.p && Math.random() < 0.5) fx.dart(this.mid(ev.from), this.mid(ev.e), COL.spirit, 0.1, 0.25); break;
        case 'goaldone': if (ev.g.pt && (ev.g.kind === 'go' || ev.g.kind === 'flee')) fx.wave(ev.g.pt.x, ev.g.pt.z, 3, COL.gold, 0.5); break;
      }
    }
  }
  animate({ e, a, dur }) {
    const v = this.of(e); if (!v) return;
    const A = v.a, L = A.look;
    if (L.anim === 'human') {
      const mv = e.mv;
      if (mv && mv.at && ['slash', 'kick', 'heavy', 'stomp'].includes(a)) {
        const r = A.play(a, { dur: mv.dur + 0.12, at: mv.at });
        if (e === this.g.carl && r?.limb) {
          const bone = r.limb, col = a === 'heavy' ? [2.4, 1.2, 0.4] : [1.1, 1.0, 0.9];
          if (a !== 'stomp') this.fx.trail(o => v.gone ? null : A.point(bone, o), null, col, mv.at + 0.08, 0.1, a === 'heavy' ? 0.09 : 0.05);
        }
      } else if (a === 'throw') A.play('throw', { dur: 0.5, at: 0.08 });
      else if (a === 'roar') A.play(this.g.goal?.verb === 'call' ? 'taunt' : 'cheer', { dur: Math.max(dur, 1) });
      else if (a === 'shoot') A.play('shoot', { dur: 0.5 });
      else if (a === 'slash') A.play('slash', { dur: 0.55, at: 0.15 });
      else A.play(a, { dur });
      return;
    }
    if (L.anim === 'biped') {
      const st = A.anim.style, has = n => !!ACTIONS[st + '.' + n];
      if (a === 'windup') { if (v.move === 'sweep' && has('windside')) a = 'windside'; else if (e.ranged && !has('windup')) a = 'cast'; }
      if (a === 'slam') { if (v.move === 'sweep' && has('sweep')) a = 'sweep'; else if (['spew', 'plates', 'summon'].includes(v.move)) a = 'throw'; }
      if (a === 'throw') { A.play(has('loose') ? 'loose' : 'throw', { dur, lead: 0.8 }); return; }
      A.play(a, { dur }); return;
    }
    if (L.anim === 'quad') {
      if (a === 'roll' || a === 'heavy' || a === 'stomp') a = 'leap';
      if (a === 'kick') a = 'slash';
      A.play(a, { dur, lead: e === this.g.p ? 0.5 : 0 }); return;
    }
    A.play(a, { dur });
  }
  onHit(ev) {
    const e = ev.e, v = this.of(e), fx = this.fx; if (!v) return;
    const m = this.mid(e, _a), mine = ev.src === this.g.p;
    if (ev.blocked) { fx.sparks(m.x, m.y, m.z, COL.frost, 8, 6); return; }
    if (ev.dot) { this.flash(v, ev.kind === 'fire' ? [0.3, 0.6, 1] : [0.4, 1, 0.3], 0.3); return; }
    const heavy = ev.kind === 'heavy' || ev.kind === 'stomp' || ev.crit || ev.kind === 'blast';
    this.flash(v, ev.kind === 'missile' ? [0.8, 0.4, 1] : [1, 0.9, 0.8], (mine ? 0.6 : 0.25) * (e.boss ? 0.2 : 1));
    v.a.anim.hit(heavy ? 1.2 : mine ? 0.7 : 0.3);
    let dx = 0, dz = 0;
    if (ev.src) { const d = dist(ev.src, e) || 1; dx = (e.x - ev.src.x) / d; dz = (e.z - ev.src.z) / d; }
    if (mine && ['light', 'heavy', 'stomp'].includes(ev.kind)) {
      const hx = m.x - dx * e.r * 0.7, hz = m.z - dz * e.r * 0.7, hy = Math.min(m.y, v.y + 1.3);
      fx.impact(hx, hy, hz, heavy ? COL.gold : [2.6, 2.2, 1.8], heavy ? 0.95 : 0.55, heavy ? 0.18 : 0.12, 0.9 * Math.max(0.3, this.opts.flash));
      fx.sparks(hx, hy, hz, heavy ? COL.ember : [3, 2.4, 1.6], heavy ? 16 : 7, heavy ? 9 : 6, { x: dx, z: dz }, 0.3, 0.035);
      if (heavy) fx.light(hx, hy, hz, COL.gold, 12, 0.2);
      if (this.opts.blood) fx.blood(hx, hy, hz, { x: dx, z: dz }, heavy ? 8 : 4, e.def?.blood === 'goo' ? [0.35, 0.5, 0.08] : [0.35, 0.02, 0.02]);
      if (!e.boss) v.a.kick.set(dx * 0.15, 0, dz * 0.15);
    }
  }
  onDie(ev) {
    const e = ev.e, v = this.of(e), fx = this.fx, m = this.mid(e);
    const goo = e.def?.blood === 'goo';
    if (ev.kind === 'pop') { fx.burst(m.x, m.y, m.z, COL.fire, 20, 6, 0.3, 0.5, 6); }
    else if (goo) { fx.burst(m.x, m.y, m.z, [0.5, 1.2, 0.2], 14, 4, 0.2, 0.6, 10); if (this.opts.blood) fx.blood(m.x, m.y, m.z, { x: 0, z: 0 }, 10, [0.35, 0.5, 0.08]); }
    else fx.smoke(e.x, 0.2, e.z, 4, { size: 0.8 + e.r });
    if (v) { v.a.anim.stop(); v.a.aura = null; if (ev.kind === 'blast' && !e.boss && (e.kx || e.kz)) { v.toss = 0; v.tossH = T.blastTossM * rnd(0.6, 1.3); } }
    if (e.boss) {
      for (let i = 0; i < 6; i++) fx.after(i * 0.15, () => { fx.burst(e.x + rnd(-1.5, 1.5), rnd(0.5, 3), e.z + rnd(-1.5, 1.5), COL.gold, 24, 8, 0.4, 1, 4); fx.light(e.x, 2, e.z, COL.gold, 40, 0.4); });
      fx.wave(e.x, e.z, 12, COL.gold, 1); fx.pillar(e.x, e.z, COL.gold, 12, 3, 1.5); this.screenFlash(0.5, 0.4, 0.2, 0.6);
      if (e.kind === 'swineball') { this.effect({ n: 'pop', x: e.x, z: e.z }); if (v) v.hide = true; }
    } else if (ev.src === this.g.p) fx.motes(e.x, 0.3, e.z, COL.spirit, 6, 0.4, 2.5, 0.8, 0.12);
  }
  boom(x, z, r, col = COL.fire, cold = false) {
    const fx = this.fx;
    fx.explode(x, 0, z, r, col); fx.wave(x, z, r * 1.3, col, 0.4); fx.decal({ x, z, r, kind: 6, col, life: 0.5, anim: true, alpha: 0.45 });
    if (!cold) { fx.debris(x, z, 12, 8); fx.ringDust(x, z, r, 12, { a: 0.35 }); }
    this.screenFlash(col[0] * 0.05, col[1] * 0.05, col[2] * 0.05);
  }
  onStrike(t) {
    const fx = this.fx, k = t.kind, big = t.src?.boss;
    const col = k === 'psi' || k === 'nova' ? COL.shadow : k === 'acid' || k === 'spew' ? COL.venom : k === 'lava' || k === 'bomb' ? COL.fire : [2, 1.1, 0.6];
    if (t.shape === 'line') {
      if (!t.dmg) return;
      const fx_ = Math.sin(t.a), fz = Math.cos(t.a);
      if (t.src?.def?.shot === 'tongue') { fx.streak(V(t.x, 1.3, t.z), V(t.x + fx_ * t.r, 1, t.z + fz * t.r), [2.5, 0.4, 0.6], 0.25, 0.3); return; }
      for (let d = 1; d < t.r; d += 2) { const x = t.x + fx_ * d, z = t.z + fz * d; fx.smoke(x, 0.2, z, 2, { size: 1.6 }); fx.debris(x, z, 3, 6); if (k === 'barrage') fx.burst(x, 0.5, z, [2.5, 0.6, 0.9], 5, 5, 0.3, 0.5, 8); }
      fx.decal({ ...t, kind: 6, col, life: 0.4, anim: true }); return;
    }
    if (t.shape === 'cone') {
      if (big) { for (let i = -3; i <= 3; i++) { const a = t.a + i * t.arc / 7; fx.smoke(t.x + Math.sin(a) * t.r * 0.6, 0.3, t.z + Math.cos(a) * t.r * 0.6, 3, { size: 1.8 }); } fx.decal({ ...t, kind: 6, col, life: 0.35, anim: true }); this.shake(0.25); }
      return;
    }
    if (k === 'bomb' || k === 'lava') { this.boom(t.x, t.z, t.r * 0.8, col); return; }
    fx.wave(t.x, t.z, t.r * 1.1, col, 0.45);
    fx.decal({ shape: t.shape, x: t.x, z: t.z, r: t.r, inner: t.inner, kind: 6, col, life: 0.5, anim: true });
    if (k === 'psi' || k === 'nova') { fx.burst(t.x, 1, t.z, col, big ? 60 : 20, big ? 14 : 5, 0.35, 0.7); fx.pillar(t.x, t.z, col, 5, 1.5, 0.5); }
    else if (k === 'acid' || k === 'spew' || k === 'pop') { fx.burst(t.x, 0.4, t.z, k === 'pop' ? COL.fire : col, 22, 6, 0.3, 0.6, 10); fx.smoke(t.x, 0.3, t.z, 5, { col: [0.3, 0.4, 0.15], size: 1.5 }); }
    else { fx.ringDust(t.x, t.z, t.r, big ? 26 : 10); fx.debris(t.x, t.z, big ? 18 : 6, 8); fx.sparks(t.x, 0.3, t.z, COL.ember, 12, 8); }
    if (big || k === 'brute') this.shake(big ? 0.4 : 0.2);
  }
  confetti(x, z) {
    for (let i = 0; i < 40; i++) { const c = [[3, 0.5, 1.5], [0.5, 2, 3], [3, 2.2, 0.4], [0.8, 3, 0.8]][i % 4]; this.fx.add.add(x + rnd(-3, 3), 4 + rnd(1), z + rnd(-3, 3), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), 2, 0.12, 0.1, c[0], c[1], c[2], 1, 6, 1, 1.5); }
  }
  /** A short-lived scripted object. */
  script(dur, step, end = () => {}) { const t = { t: 0, dur, step, end }; this.temp.push(t); step(0, 0); return t; }
  ahead(d = 8) { const p = this.g.p; return clampIn(this.g.L, p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d, 1); }

  effect(ev) {
    const g = this.g, fx = this.fx, p = g.p, w = this.world; let { x, z } = ev; const y = this.gy(x, z);
    const near = () => { if (Math.hypot(x - p.x, z - p.z) > 25 || Math.hypot(x - p.x, z - p.z) < 2) ({ x, z } = this.ahead(7)); };
    switch (ev.n) {
      case 'stomp': fx.wave(x, z, ev.r, [1.6, 1.1, 0.6], 0.35); fx.ringDust(x, z, ev.r, 16); fx.debris(x, z, 10, 6); fx.decal({ x, z, r: ev.r * 0.8, kind: 6, col: [1.2, 0.8, 0.4], life: 0.4, anim: true, alpha: 0.6 }); break;
      case 'coins': fx.burst(x, y + 0.8, z, COL.gold, 24, 5, 0.18, 0.8, 9, 5); break;
      case 'fog': for (let i = 0; i < 5; i++) fx.after(i * 0.25, () => fx.smoke(x, 0.6, z, 14, { col: [0.55, 0.55, 0.65], r: 5, sp: 2.5, size: 4, life: 4, a: 0.6, up: 0.3 })); break;
      case 'smoke': fx.smoke(x, 0.5, z, 20, { col: [0.3, 0.3, 0.32], r: 3, sp: 3, size: 4, life: 3.5, a: 0.7 }); break;
      case 'raise': fx.pillar(x, z, COL.venom, 5, 1.2, 1); fx.motes(x, 0, z, COL.venom, 30, 0.8, 2.5); fx.decal({ x, z, r: 1.8, kind: 3, col: COL.venom, life: 1.5 }); break;
      case 'shell': fx.wave(x, z, 5, COL.frost, 0.6); if (ev.story) this.dome(p.x, p.z, 4.5, 5); break;
      case 'teleport': fx.pillar(x, z, COL.spirit, 6, 1.2, 0.7); fx.burst(x, y + 1, z, COL.spirit, ev.quiet ? 12 : 30, 4, 0.25, 0.7); fx.wave(x, z, 2.5, COL.spirit, 0.5); if (ev.story) this.screenFlash(0.2, 0.35, 0.6); break;
      case 'custard': fx.burst(x, 1.5, z, [2.5, 2, 0.6], 30, 5, 0.35, 0.8, 10); break;
      case 'mana': case 'buff': fx.motes(x, y, z, ev.n === 'mana' ? COL.storm : COL.frost, 30, 0.7, 2.5); fx.wave(x, z, 2, COL.frost, 0.5); break;
      case 'heal': { const c = g.cat; fx.motes(c.x, 0, c.z, COL.heal, 30, 0.6, 2.5); fx.wave(c.x, c.z, 2, COL.heal); break; }
      case 'magic': { const c = g.cat.hidden ? p : g.cat; fx.burst(c.x, 1, c.z, MISSILE, 40, 4, 0.25, 1.2, -1, 5); fx.wave(c.x, c.z, 3, MISSILE, 0.8); fx.light(c.x, 1.5, c.z, MISSILE, 25, 1); break; }
      case 'poof': near(); fx.smoke(x, 0.8, z, 14, { col: [0.7, 0.7, 0.8], size: 1.6, sp: 3 }); fx.burst(x, 1, z, COL.white, 16, 4, 0.2, 0.6, 0, 5); break;
      case 'missile': { near(); const c = this.mid(g.cat); const to = V(x, 1.2, z); if (to.distanceTo(c) < 4) { const q = this.ahead(10); to.set(q.x, 1.2, q.z); } fx.dart(c, to, MISSILE, 0.3, 0.4); fx.after(0.35, () => { fx.burst(to.x, to.y, to.z, MISSILE, 30, 7, 0.35, 0.6); fx.light(to.x, 1.5, to.z, MISSILE, 40, 0.4); }); break; }
      case 'torch': fx.burst(p.x, 2.2, p.z, COL.fire, 30, 3, 0.3, 1); this.torchOn = true; break;
      case 'boom': near(); this.boom(x, z, 5); break;
      case 'bigboom': near(); for (let i = 0; i < 5; i++) fx.after(i * 0.18, () => this.boom(x + rnd(-4, 4), z + rnd(-4, 4), 7)); this.screenFlash(1.2, 0.7, 0.3); this.shake(1); break;
      case 'crash': case 'slam': if (ev.story) near(); fx.ringDust(x, z, 4, 20); fx.debris(x, z, 16, 8); fx.sparks(x, 1, z, COL.ember, 20, 9); fx.wave(x, z, 5); break;
      case 'quake': case 'rumble': case 'erupt':
        if (ev.n === 'erupt') { near(); fx.debris(x, z, 40, 12); fx.ringDust(x, z, 7, 30); fx.smoke(x, 0.5, z, 16, { size: 3, sp: 4, life: 2 }); }
        else { this.shake(0.7); for (let i = 0; i < 6; i++) fx.after(i * 0.2, () => { fx.debris(p.x + rnd(-5, 5), p.z + rnd(-5, 5), 6, 4); fx.smoke(p.x + rnd(-5, 5), 3, p.z + rnd(-5, 5), 3, { size: 2, up: -1 }); }); }
        break;
      case 'splat': { const c = g.donutMode === 'blob' ? g.cat : { x, z }; fx.burst(c.x, 0.5, c.z, [2, 0.5, 0.8], 30, 5, 0.3, 0.7, 10); break; }
      case 'pop': for (let i = 0; i < 4; i++) fx.after(i * 0.1, () => fx.burst(x, 2.5, z, [3, 0.8, 1.2], 50, 12, 0.5, 1, 8)); fx.wave(x, z, 14, [3, 0.8, 1.5], 0.8); this.confetti(x, z); this.screenFlash(0.6, 0.2, 0.3); break;
      case 'shot': { const m = g.npc('maggie') || g.npc('frank'); const from = m ? V(m.x, 1.4, m.z) : V(x, 1.4, z); fx.glow(from.x, from.y, from.z, COL.gold, 2, 0.15); fx.streak(from, V(p.x, 1.4, p.z), m?.nid === 'maggie' ? COL.shadow : COL.gold, 0.08, 0.2); this.screenFlash(0.5, 0.4, 0.3); if (m) this.of(m)?.a.play(m.nid === 'frank' ? 'shoot' : 'slash', { dur: 0.5 }); break; }
      case 'collapse':
        w?.collapse(false); this.cam.hold = { key: 'collapse', t: 3.4 };
        for (let i = 0; i < 16; i++) fx.after(0.25 + i * 0.13, () => {
          for (const s of [-1, 1]) { const zz = p.z + (i % 2 ? 1 : -1) * i * 5 + rnd(-4, 4); fx.smoke(s * 13, 0.5, zz, 5, { col: [0.2, 0.21, 0.26], size: 7, sp: 7, up: 3, life: 4.5, a: 0.75, r: 5 }); fx.debris(s * 11, zz, 6, 9); }
          this.trauma = Math.max(this.trauma, 0.8 - i * 0.03);
        });
        break;
      case 'beacon': w?.showBeacon(); this.cam.hold = { key: 'beacon', t: 3.2 }; break;
      case 'cheer': if (w?.cheer !== undefined) w.cheer = 1; this.confetti(p.x, p.z); break;
      case 'whiteout': this.white = 1; break;
      case 'lights': this.screenFlash(0.3, 0.3, 0.3, 0.5); break;
      case 'bars': this.screenFlash(0.5, 0.05, 0.02); this.shake(0.5); { const d = g.L.spots.door; fx.sparks(d.x, 2, d.z, COL.ember, 30, 8); fx.ringDust(d.x, d.z, 4, 16); } break;
      case 'rave': this.screenFlash(0.5, 0.1, 0.5); break;
      case 'flip': this.screenFlash(0.3, 0.1, 0.5); break;
      case 'engine': fx.smoke(x, 0.6, z, 10, { col: [0.6, 0.6, 0.6], size: 1.2 }); fx.sparks(x, 0.6, z, COL.ember, 14, 5); break;
      case 'grubs': this.makeSwarm(14, 6); break;
      case 'passby': this.passby(); break;
      case 'dropbomb': this.dropBomb(); break;
      case 'blast': this.blast(); break;
    }
  }
  dome(x, z, r, dur) {
    const m = new THREE.Mesh(this.domeGeo, domeMat([0.4, 0.9, 2])); m.position.set(x, 0, z); m.scale.setScalar(r); this.layer.add(m);
    const d = this.fx.decal({ x, z, r, kind: 3, col: [0.4, 1, 2.2] });
    const t = this.script(dur, (k, tt) => { m.material.uniforms.k.value = Math.min(1, tt * 4, (dur - tt) * 2); m.scale.setScalar(r * (0.6 + 0.4 * Math.min(1, tt * 5))); }, () => { m.removeFromParent(); m.material.dispose(); this.fx.undecal(d); });
    return t;
  }
  passby() {
    need('swineball').then(() => {
      if (!this.g) return;
      const g = this.g, p = g.p, a = new Actor('swineball').attach(this.layer);
      const road = g.lay === 'road', cz = road ? 78 : clamp(p.z + 12, -10, 12), span = road ? 20 : 22;
      this.script(2.6, (k, t, dt = 0.016) => {
        a.root.position.set(lerp(-span, span, k), 0, cz); a.yaw = Math.PI / 2; a.update(dt, { wspeed: 18 });
        if (Math.random() < 0.5) this.fx.smoke(a.root.position.x, 0.3, cz, 2, { size: 3 });
        this.trauma = Math.max(this.trauma, 0.5 * Math.sin(k * Math.PI));
      }, () => a.dispose());
    }).catch(() => {});
  }
  makeSwarm(n, life = 0) {
    if (this.swarm) return;
    this.swarm = [];
    need('grub').then(() => {
      if (!this.swarm) return;
      const cnt = this.stage.q.detail ? n : Math.ceil(n / 2);
      for (let i = 0; i < cnt; i++) { const a = new Actor('grub', { s: rnd(0.8, 1.3) }).attach(this.layer); this.swarm.push({ a, ang: rnd(TAU), r: rnd(1.5, 7), w: rnd(-0.5, 0.5) }); }
      this.swarmEnd = life ? this.time + life : 0;
    }).catch(() => {});
  }

  // ------------------------------------------------------------ loot chest
  chestSpot() {
    const g = this.g, p = g.p;
    for (const k of [0, 0.8, -0.8, 1.6, -1.6, 2.4, 3.14]) { const a = p.yaw + k, x = p.x + Math.sin(a) * 1.8, z = p.z + Math.cos(a) * 1.8; if (walkable(g.L, x, z, 0.8) && !behind(g.L, x, z, 0.8)) return { x, z }; }
    return clampIn(g.L, p.x + 1, p.z + 1, 0.6);
  }
  setChest(b) {
    if (this.chest) { this.chest.o.removeFromParent(); this.chest.mat.dispose(); this.chest = null; }
    if (!b) return;
    const q = this.chestAt ||= this.chestSpot(), col = new THREE.Color(TIERS[b.tier]?.col || '#c8803c');
    const mat = propMaterial(col, 3), o = makeProp('chest', { mat, s: 1.1 + (TIERS[b.tier]?.rank || 0) * 0.06 });
    o.position.set(q.x, this.gy(q.x, q.z), q.z); o.rotation.y = this.chestYaw ?? angleTo(q, this.g.p);
    this.layer.add(o); this.chest = { o, mat, b, t: 0, open: false, col: [col.r * 3, col.g * 3, col.b * 3], rank: TIERS[b.tier]?.rank || 0 };
  }
  openChest(b) {
    if (!this.chest || this.chest.b !== b) this.setChest(b);
    const c = this.chest; c.open = true; c.t = 0;
    const { x, y, z } = c.o.position;
    this.fx.burst(x, y + 0.7, z, c.col, 30 + c.rank * 15, 4 + c.rank, 0.22, 1, 3, 5);
    this.fx.pillar(x, z, c.col, 3 + c.rank, 0.8 + c.rank * 0.2, 1);
    this.fx.wave(x, z, 2 + c.rank * 0.6, c.col, 0.6); this.fx.light(x, y + 1.2, z, c.col, 25 + c.rank * 8, 1.2);
    if (c.rank >= 3) { this.shake(0.3); this.confetti(x, z); }
    const v = this.of(this.g.carl); v?.a.play('open', { dur: 0.9 });
  }

  // ------------------------------------------------------------ riding
  startRide() {
    const g = this.g, R = g.ride;
    this.world.root.visible = false;
    const segs = [];
    for (let i = 0; i < 2; i++) {
      const L = makeLayout('road', g.set === 'hall' ? 'hall' : 'floor2', 500 + i, 3);
      L.rects = [{ x0: -7, z0: -60, x1: 7, z1: 60, tag: 'main' }]; L.open = true;
      const w = new World(L, this.stage.q); this.scene.add(w.root); segs.push(w);
    }
    const bike = makeProp(R.kind); this.layer.add(bike);
    const r = this.ride = { segs, bike, obs: new Map(), chaser: null, kind: R.kind, saved: this.world, gap: R.gap, back: false, t: 0, side: 1, bombs: [], burn: 0, nest: !!R.chaser && /pupae/i.test(g.goal?.text || '') };
    this.rideWorld = { root: bike, lights: [], fires: [], update() {}, L: g.L, def: this.world.def };
    this.stage.world = this.rideWorld; this.fx.noScorch = true;
    if (R.chaser) need(R.chaser).then(() => { if (this.ride === r) { r.chaser = new Actor(R.chaser, { s: 1.05 }).attach(this.layer); r.chaser.root.position.set(0, 0, -20); } }).catch(() => {});
    for (const p of this.props.values()) if (p.o) p.o.visible = false;
    for (const a of this.extras) a.root.visible = false;
    this.cam.snap = true;
  }
  endRide() {
    const r = this.ride; if (!r) return;
    for (const w of r.segs) w.dispose();
    r.bike.removeFromParent(); for (const o of r.obs.values()) o.removeFromParent(); r.chaser?.dispose();
    for (const o of r.bombs) o.removeFromParent();
    SURF.uScroll.value = 0; this.stage.world = r.saved; r.saved.root.visible = true; this.ride = null; this.fx.noScorch = false; this.fx.clear();
    for (const p of this.props.values()) if (p.o) p.o.visible = true;
    for (const a of this.extras) a.root.visible = true;
    this.cam.snap = true; this.cam.yaw = 0;
  }
  dropBomb() {
    const r = this.ride; if (!r) return;
    const o = makeProp('babybomb', { s: 1.8 }); o.position.set(this.g.ride.x, 0, -4); o.userData.t = 0; this.layer.add(o); r.bombs.push(o);
  }
  blast() {
    const r = this.ride; if (!r) return;
    const o = r.bombs.shift(), x = o ? o.position.x : 0, z = r.chaser ? r.chaser.root.position.z + 4 : -14; o?.removeFromParent();
    if (r.back || this.override) { this.boom(x, z, 5.5); this.flash(r.chaser && { a: r.chaser }, [1, 0.5, 0.2], 0.8); }
    else { this.fx.light(x, 3, -6, COL.fire, 60, 0.7); this.screenFlash(0.5, 0.22, 0.05, 0.5); for (let i = 0; i < 24; i++) this.fx.add.add(x + rnd(-5, 5), rnd(0.5, 5), -8, rnd(-2, 2), rnd(0, 3), rnd(14, 26), rnd(0.5, 1), 0.06, 0.02, 5, 1.6, 0.3, 1, 0, 0.5, 1); }
  }
  stepRide(dt) {
    const R = this.g.ride, r = this.ride, fx = this.fx;
    // two 120 m segments leapfrog past the bike
    const lights = [], fires = [];
    r.segs.forEach((w, i) => {
      const off = ((i * 120 - R.d) % 240 + 360) % 240 - 120; w.root.position.z = off; SURF.uScroll.value = R.d % 2400;
      for (const l of w.lights) lights.push({ ...l, z: l.z + off, at: l.at && { ...l.at, z: l.at.z + off } });
      for (const f of w.fires) fires.push({ ...f, z: f.z + off });
    });
    this.rideWorld.lights = lights; this.rideWorld.fires = fires;
    r.bike.position.set(R.x, Math.abs(Math.sin(this.time * 25)) * 0.015, 0); r.bike.rotation.set(0, R.lean * 0.2, -R.lean * 0.3);
    const P = r.bike.userData.parts; P.wf.rotation.x += R.v * dt / 0.42; P.wr.rotation.x += R.v * dt / 0.4;
    if (Math.random() < dt * 24) fx.alpha.add(R.x + 0.3, 0.45, -1.3, rnd(-0.5, 0.5), 0.6, -R.v * 0.8, 0.6, 0.2, 0.9, 0.3, 0.29, 0.28, 0.16, 1, 1, 0);
    if (R.boost > 0) { fx.add.add(R.x + 0.3, 0.45, -1.4, 0, 0, -12, 0.25, 0.4, 0.15, 3, 0.9, 0.15, 0.9, 8); this.cam.kick = 1; }
    const live = new Set();
    for (const o of R.obs) {
      live.add(o.id); let m = r.obs.get(o.id);
      if (!m) { m = o.coin ? makeProp('coin', { s: 3 }) : r.nest ? makeProp(['cocoon', 'cocoon', 'eggs'][o.k], { s: o.k === 2 ? 1.8 : 1.5 }) : makeProp(this.g.set === 'hall' ? ['crate', 'barrel', 'rubble'][o.k] : ['rubble', 'crate', 'oildrum'][o.k], { s: 1.3 }); m.rotation.y = o.id; r.obs.set(o.id, m); this.layer.add(m); }
      m.position.set(o.x, o.coin ? 0.6 + Math.sin(this.time * 4 + o.id) * 0.15 : 0, o.d - R.d); m.visible = !o.hit;
      if (o.coin) { m.rotation.y = this.time * 3; if (!o.hit) fx.add.now(o.x, 0.9, o.d - R.d, 0.9, COL.gold[0] * 0.5, COL.gold[1] * 0.5, COL.gold[2] * 0.5, 0.3); }
    }
    for (const [id, m] of r.obs) if (!live.has(id)) { m.removeFromParent(); r.obs.delete(id); }
    const back = R.look > 0 && !this.override;
    if (back !== r.back) { r.back = back; r.t = 0; r.side = -r.side; r.gap = R.gap; this.cam.snap = true; }
    r.t += dt; r.gap = damp(r.gap, R.gap, R.fuse > 0 ? 0.5 : 2.5, dt);
    const near = clamp(1 - (r.gap - 4) / 26, 0, 1); r.near = near;
    if (r.chaser) {
      const c = r.chaser, o = c.root.position;
      // seen from the front it fills the hall; from behind the rig only its glow gives it away
      const z = r.back || this.override ? lerp(-17, -11, near) : lerp(-24, -17, near), x = R.x * 0.4;
      o.x = this.cam.snap ? x : damp(o.x, x, 2, dt); o.z = z;
      c.yaw = Math.atan2(R.x - o.x, -o.z) * 0.6; c.aura = [0.8, 0.3, 1.5, 1]; c.update(dt, { wspeed: 12 });
      if (Math.random() < dt * 30) fx.motes(o.x, 1, o.z, COL.shadow, 2, 3, 3);
      if (Math.random() < dt * 10) fx.alpha.add(o.x + rnd(-3, 3), 0.6, o.z - 1, rnd(-1, 1), 1, -8, 1.2, 1.5, 3.5, 0.08, 0.03, 0.12, 0.3, 1, 1, 0);
      // its glow creeps up the road behind the rig
      if (!r.back && Math.random() < dt * (10 + near * 40)) fx.add.add(rnd(-6, 6), rnd(0.2, 3), -9, rnd(-1, 1), rnd(0.5, 2), rnd(6, 14) * near, rnd(0.5, 1), 0.08, 0.02, 1.6, 0.5, 3, 0.9, 0, 0.5, 0);
    }
    for (const o of r.bombs) { o.userData.t += dt; const to = r.chaser ? r.chaser.root.position.z + 4 : -16; o.position.z = lerp(-4, to, Math.min(1, o.userData.t / T.rideFuseS)); fx.sparks(o.position.x, 0.9, o.position.z, COL.ember, 2, 3); }
  }

  // ------------------------------------------------------------ frame
  update(dt, raw = dt) {
    const g = this.g; if (!g) return;
    this.time += raw; this.frame++;
    if (!this.syncWorld()) return;
    if (g.ride && !this.ride) this.startRide(); else if (!g.ride && this.ride) this.endRide();
    if (this.ride) this.stepRide(dt);
    const w = this.world, st = this.stage;
    if (g.collapsed && w.fall === undefined) w.collapse(true);
    if (g.beacon && w.beacon && !w.beacon.visible) w.showBeacon();
    st.alarm = damp(st.alarm, g.alarm ? 0.8 : 0, 3, raw); if (st.alarm < 0.01 && !g.alarm) st.alarm = 0;
    st.dim = damp(st.dim, g.dimmed ? 0.55 : (g.set === 'rave' && !g.rave && g.ch.n === 26) ? 0.4 : 1, 3, raw);
    this.paintScreens();

    this.pm.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const fighting = g.mode === 'play' && g.foes().length > 0;
    const seen = new Set();
    for (const e of g.ents) {
      if (e.gone) continue;
      let v = this.ents.get(e.id);
      if (v && v.look !== this.lookFor(e)) { this.dropEnt(v); this.ents.delete(e.id); v = null; }
      if (e.hidden) { if (v) { v.a.root.visible = false; v.blob.visible = false; v.a.update(0, {}); seen.add(e.id); } continue; }
      if (!v && !(v = this.make(e))) continue;
      seen.add(e.id);
      this.stepEnt(v, dt, fighting);
    }
    for (const [id, v] of this.ents) if (!seen.has(id)) { this.dropEnt(v); this.ents.delete(id); }
    this.stepCarry(dt);
    for (const a of this.extras) if (a.root.visible && (!a.static || (this.frame + (a.t * 10 | 0)) % 3 === 0)) a.update(a.static ? dt * 3 : dt, {});
    this.stepProps(dt); this.stepGround(dt); this.stepShots(dt);
    for (let i = this.temp.length - 1; i >= 0; i--) { const t = this.temp[i]; t.t += dt; if (t.t >= t.dur) { t.end(); this.temp.splice(i, 1); } else t.step(t.t / t.dur, t.t, dt); }
    this.stepSwarm(dt); this.stepChest(dt); this.stepLights(dt);
    this.updateCam(raw);
    st.update(dt);
    this.grade(raw);
  }

  stepEnt(v, dt, fighting) {
    const g = this.g, e = v.e, a = v.a, L = a.look, fx = this.fx;
    const me = e === g.p, isCat = e === g.cat, isCarl = e === g.carl;
    let tx = e.x, tz = e.z, ty = this.gy(e.x, e.z) + (e.y || 0), yaw = e.yaw;
    const s = v.st ||= {};
    s.wspeed = e.speed || 0; s.dead = !!e.dead; s.talk = !!e.talk && (g.mode === 'talk' || !!e.talking); s.mouth = s.talk && this.mouth >= 0 ? this.mouth : undefined; s.stun = e.stun > 0 || (e.boss && e.weakT > 0 && e.st === 'rest' && e.kind !== 'hoarder'); s.look = 0;
    s.combat = fighting && (me || e.ally || e.team === 'peer'); s.pose = null; s.gait = null; s.hold = false; s.sit = false; s.tuck = false; s.frozen = e.pose === 'frozen'; s.swell = 0; s.ground = e.ground > 0; s.noCape = false; s.skip = false; s.acc = undefined; s.turn = 0;
    let snapPos = me || this.cam.snap;
    if (e.down > 0) { if (L.anim === 'human') s.pose = 'kneel'; else s.dead = true; }
    if (isCarl) {
      if (e.sneak) { s.gait = 'sneak'; if (s.wspeed < 0.3) s.pose = 'crouch'; }
      if (e.carry || (g.donutMode === 'carry' && !g.cat.hidden)) s.hold = true;
      if (e.lying) { s.pose = 'lie'; s.noCape = true; yaw = e.yaw + Math.PI; }
      if (e.mv?.kind === 'roll') s.noCape = true;
      if (g.mode === 'craft') s.pose = 'kneel';
      if (this.chest && g.mode === 'boxes') yaw = angleTo(e, this.chest.o.position);
      if (g.mode === 'talk' && this.cam.speaker && this.cam.speaker !== e) s.look = wrap(angleTo(e, this.cam.speaker) - a.yaw);
    }
    if (isCat) {
      const cv = this.of(g.carl);
      if (g.donutMode === 'down') s.dead = true;
      if (e.perch && cv && !this.ride) {
        cv.a.root.updateMatrixWorld();
        if (g.donutMode === 'carry') { cv.a.point('upperChest', _b); _b.x += Math.sin(cv.a.yaw) * 0.38; _b.z += Math.cos(cv.a.yaw) * 0.38; _b.y -= 0.42; yaw = cv.a.yaw + 1.3; s.tuck = true; }
        else { cv.a.point('upperArmL', _b); _b.y += 0.045; _b.x += Math.cos(cv.a.yaw) * 0.01; _b.z -= Math.sin(cv.a.yaw) * 0.01; yaw = cv.a.yaw; s.tuck = 'perch'; s.sway = g.carl.speed || 0; }
        tx = _b.x; ty = _b.y; tz = _b.z; snapPos = true;
        const k = g.donutMode === 'carry' ? 0.75 : 0.6; a.body.scale.setScalar(a.scale * k);
      } else a.body.scale.setScalar(a.scale);
      v.idle = s.wspeed < 0.3 && !fighting ? v.idle + dt : 0;
      s.sit = v.idle > 1.5 && !e.perch && v.look === 'donut';
      if (!me && !e.perch && g.mode === 'talk') s.look = wrap(angleTo(e, g.carl) - a.yaw);
    }
    if (this.ride) {
      const vis = isCarl || isCat; a.root.visible = vis; v.blob.visible = false; if (!vis) return;
      const b = this.ride.bike, M = PROPS[this.ride.kind].marks; b.updateMatrixWorld();
      if (isCarl) { _b.set(M.seat[0], M.seat[1] - 0.5, M.seat[2] + 0.25); s.pose = 'drive'; a.wind = 1; }
      else { _b.set(...M.side); _b.y -= 0.12; s.sit = true; s.tuck = false; a.body.scale.setScalar(a.scale * 0.9); }
      b.localToWorld(_b); v.x = _b.x; v.y = _b.y; v.z = _b.z; a.yaw = b.rotation.y; a.root.position.copy(_b); a.root.rotation.z = b.rotation.z; s.wspeed = 0;
      a.aura = null; a.fade = 0; a.update(dt, s); return;
    }
    a.wind = 0; a.root.rotation.z = 0;
    if (e.pose === 'sit') s.sit = true; else if (e.pose === 'armsCrossed') s.pose = 'armsCrossed';
    if (g.demo) s.look = isCarl ? Math.sin(this.time * 0.3) * 0.35 - 0.1 : Math.sin(this.time * 0.45 + 1) * 0.5;
    if (e.team === 'npc' && !me && g.mode === 'talk' && !e.talk) s.look = wrap(angleTo(e, this.cam.speaker && this.cam.speaker !== e ? this.cam.speaker : g.carl) - a.yaw) * 0.8;
    if (e.nid && !e.ally && !e.chair && !e.dest && !e.pose && g.mode === 'talk' && dist(e, g.carl) < 8 && g.lay !== 'studio') yaw = angleTo(e, g.carl);
    if (e.st === 'fuse') s.swell = 0.3 + Math.sin(this.time * 30) * 0.1 + e.stT * 0.3;
    if (e.unmasked && !v.unmasked) { v.unmasked = true; a.dress(partsFor(a.rig.model, [])); }
    if (g.flip && (isCarl || isCat) && !e.perch) ty += 0.5 + Math.sin(this.time * 3) * 0.15;
    if (e.dead && e.def?.fly) ty = 0;

    let lift = 0;
    if (v.toss !== undefined) { v.toss += dt / T.blastTossS; if (v.toss >= 1) v.toss = undefined; else lift = Math.sin(v.toss * Math.PI) * v.tossH; }
    const d = Math.hypot(tx - v.x, tz - v.z);
    if (snapPos || d > 6) { v.x = tx; v.z = tz; v.y = ty; }
    else { const k = 1 - Math.exp(-20 * dt); v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; v.y += (ty - v.y) * k; }
    const dyaw = wrap(yaw - a.yaw);
    if (!s.frozen) a.yaw = this.cam.snap || (isCat && e.perch) ? yaw : wrap(a.yaw + dyaw * (1 - Math.exp(-(me ? 25 : 12) * dt)));
    s.turn = clamp(dyaw * 3, -1, 1);
    a.root.position.set(v.x, v.y + lift, v.z);

    // aura tells the state at a glance
    let au = null;
    if (!e.dead) {
      if (e.weakT > 0) au = [1.6, 1.1, 0.2, 0.55];
      else if (e.shieldT > 0) au = [0.4, 0.8, 2, 0.8];
      else if (s.frozen) au = [0.5, 1, 2, 1];
      else if (e.st === 'wind' || e.st === 'fuse') au = [2, 0.35, 0.1, (e.boss ? 0.15 : 0.3) + (e.stT / (e.windT || 1.3)) * (e.boss ? 0.35 : 0.6)];
      else if (e.conf > 0) au = [0.8, 0.8, 1, 0.6];
      else if (e.zombie) au = [0.3, 1.4, 0.4, 0.8];
      else if (v.look === 'elemental') au = [0.8, 0.3, 1.6, 0.9];
      else if (me && g.favorT > 0) au = [1.6, 1.1, 0.3, 0.8];
      else if (me && e.buffs?.iron) au = [0.8, 0.9, 1.1, 0.7];
      else if (me && e.debuffs?.taint) au = [0.5, 1, 0.2, 0.6];
      else if (e.team === 'peer') au = [0.2, 0.5, 1.2, 0.45];
    }
    a.aura = au;
    if (v.spawn) { a.fade = Math.max(0, a.fade - dt * 3); if (!a.fade) v.spawn = 0; }
    else if (e.dead && !isCarl && !isCat) a.fade = clamp((e.deadT - (T.corpseS - 1.5)) / 1.5, 0, 1);
    else if (me) a.fade = this.cam.real < 1.3 && !this.cam.cine ? 0.6 : 0;
    else if (!e.boss && !e.perch) { const cd = Math.hypot(this.camera.position.x - v.x, this.camera.position.z - v.z); a.fade = cd < 1.2 + (e.r > 1 ? e.r + (e.team === 'chaser' ? 1.5 : 0) : 0) ? 0.7 : 0; }

    // ambient emitters
    if (!e.dead && Math.random() < dt * 12) {
      if (v.look === 'elemental') { fx.smoke(v.x, 1.5, v.z, 1, { col: [0.08, 0.03, 0.12], r: 2.5, size: 3, up: 2, life: 1.5, a: 0.6 }); fx.motes(v.x, 0.5, v.z, COL.shadow, 2, 2.5, 3); }
      else if (v.look === 'dozer') { _b.set(0.3, 4.3, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a.yaw).multiplyScalar(a.scale); fx.smoke(v.x + _b.x, _b.y, v.z + _b.z, 1, { col: [0.1, 0.1, 0.1], size: 1.5, up: 3, life: 1.5 }); }
      else if (e.st === 'dash') fx.smoke(v.x, 0.2, v.z, 2, { size: 1 + e.r });
      else if (e.weakT > 0) fx.motes(v.x, v.y + a.height * 0.5, v.z, COL.gold, 2, e.r, 1.5);
      else if (e.stun > 0) fx.burst(v.x, v.y + a.height, v.z, COL.gold, 1, 1, 0.15, 0.4, 0, 5);
      else if (v.look === 'fairy' || v.look === 'laminak') fx.motes(v.x, v.y + (L.hover || 0) + 0.4, v.z, [0.8, 1.6, 2.4], 1, 0.4, -0.5, 1, 0.08);
      else if (me && g.favorT > 0) fx.motes(v.x, v.y, v.z, COL.gold, 1, 0.5, 2);
      else if (e.kind === 'llama' && e.st === 'wind') { a.point('neck', _b); fx.glow(_b.x, _b.y, _b.z, COL.fire, 1.2, 0.15); }
    }

    const camD = this.camera.position.distanceTo(a.root.position);
    this.sph.center.set(v.x, v.y + a.height * 0.5, v.z); this.sph.radius = Math.max(1.5, a.height);
    const vis = !v.hide && camD < 90 && (me || isCat || this.frustum.intersectsSphere(this.sph));
    a.root.visible = !v.hide && camD < 90;
    v.acc += dt;
    const every = me || camD < 12 ? 1 : camD < 25 ? 2 : 4;
    if (!vis || (this.frame + e.id) % every) s.skip = true; else { s.acc = Math.min(0.1, v.acc); v.acc = 0; }
    if (v.acc > 0.5) v.acc = 0.1;
    a.update(dt, s);
    const r = Math.max(0.5, (e.r || 0.4) * 2.6) * (isCat ? 1.3 : 1);
    v.blob.visible = a.root.visible && !e.perch && !(isCat && e.y > 0.5) && a.fade < 0.8;
    v.blob.position.set(v.x, this.gy(v.x, v.z) + 0.03, v.z); v.blob.scale.setScalar(r);
  }
  stepCarry(dt) {
    const c = this.g.carl, who = c.carry;
    if (this.carried && this.carried.name !== who) { this.carried.dispose(); this.carried = null; }
    if (!who) return;
    if (!this.carried) { if (!ready(who)) { need(who).catch(() => {}); return; } this.carried = new Actor(who).attach(this.layer); }
    const v = this.of(c); if (!v) return;
    const a = this.carried; a.yaw = v.a.yaw + Math.PI / 2;
    a.root.position.set(v.x + Math.sin(v.a.yaw) * 0.4 - Math.cos(v.a.yaw) * 0.1, v.y + 0.55, v.z + Math.cos(v.a.yaw) * 0.4 + Math.sin(v.a.yaw) * 0.1);
    a.update(dt, { pose: 'sit' });
  }

  stepProps(dt) {
    const g = this.g, seen = new Set();
    for (const pr of g.props) {
      seen.add(pr.id); let p = this.props.get(pr.id);
      if (!p) {
        p = { pr, crew: [] }; this.props.set(pr.id, p);
        const spray = pr.model === 'spray' || pr.model === 'floorspray';
        if (pr.model && (spray || PROPS[pr.model])) {
          if (pr.model === 'chest') p.mat = propMaterial(0xc8803c, 2.5);
          if (pr.model === 'wc') p.mat = propMaterial(0x707a80, 1);
          if ((pr.name === 'wc' || pr.model === 'spray') && this.world) { p.at = this.world.wallSpot(pr, [...this.props.values()].filter(o => o.at).map(o => o.at)); this.world.clearLive(p.at.x + Math.sin(pr.yaw) * 0.8, p.at.z + Math.cos(pr.yaw) * 0.8, 2.7); }
          p.o = spray ? makeSpray(pr.label, pr.model === 'floorspray') : pr.model === 'stairwell' ? makeWell(1, Math.min(10, g.L.h)) : makeProp(pr.model, { s: PROP_SCALE[pr.model] || 1, mat: p.mat }); this.layer.add(p.o);
          if (this.ride) p.o.visible = false;
          if (pr.model === 'train') Promise.all([need('elder'), need('elder2')]).then(() => {
            if (this.props.get(pr.id) !== p) return;
            for (let i = 0; i < (this.stage.q.detail ? 6 : 3); i++) { const a = new Actor(i % 2 ? 'elder2' : 'elder'); const m = PROPS.train.marks['s' + i]; a.root.position.set(m[0], m[1] - 0.42, m[2] + 0.2); p.o.add(a.root); a.update(0.1, { pose: 'sit' }); p.crew.push(a); }
          }).catch(() => {});
        }
      }
      if (!p.o) continue;
      if (pr.used) p.o.userData.mark?.();
      const at = p.at || pr;
      p.o.position.set(at.x, this.gy(pr.x, pr.z) + (pr.y || 0), at.z); p.o.rotation.y = pr.model === 'stairwell' ? 0 : pr.yaw;
      if (pr.model === 'stairwell' && Math.random() < dt * 10) this.fx.motes(pr.x, 0.3, pr.z, COL.holy, 1, 2, 3, 1.5);
      if (pr.stash && Math.random() < dt * 4) this.fx.motes(pr.x, 0.5, pr.z, COL.gold, 1, 0.5, 1);
      if (this.frame % 6 === 0) for (const a of p.crew) a.update(0.1, { pose: 'sit' });
    }
    for (const [id, p] of this.props) if (!seen.has(id)) { this.dropProp(p); this.props.delete(id); }
  }

  stepGround(dt) {
    const g = this.g, fx = this.fx;
    const live = new Set();
    for (const t of g.teles) {
      if (t.dead) continue; live.add(t.id);
      let d = this.teles.get(t.id);
      if (!d) { const small = !t.src?.boss && t.shape === 'cone'; d = fx.decal({ shape: t.shape, x: t.x, z: t.z, r: t.r, a: t.a, arc: t.arc, w: t.w, inner: t.inner, col: t.kind === 'psi' || t.kind === 'nova' ? [1.2, 0.3, 1.8] : t.pool === 'acid' ? [0.9, 1.4, 0.1] : [1.8, 0.25, 0.08], alpha: small ? 0.6 : 1 }); this.teles.set(t.id, d); }
      d.position.x = t.x; d.position.z = t.z; d.userData.u.uFill.value = clamp(t.t / t.dur, 0, 1);
    }
    for (const [id, d] of this.teles) if (!live.has(id)) { fx.undecal(d); this.teles.delete(id); }

    live.clear();
    for (const z of g.zones) {
      live.add(z.id); let o = this.zones.get(z.id); const col = ZONE[z.kind] || ZONE.acid;
      if (!o) {
        o = { d: fx.decal({ x: z.x, z: z.z, r: z.r, kind: z.kind === 'spikes' ? 4 : 2, col, burn: z.kind === 'fire' || z.kind === 'lava' }) }; this.zones.set(z.id, o);
        if (z.kind === 'spikes') { o.mesh = new THREE.Group(); for (let i = -1; i <= 1; i++) { const m = makeProp('spikes', { s: 1.4 }); m.position.z = i * 1.4; o.mesh.add(m); } o.mesh.position.set(z.x, 0, z.z); this.layer.add(o.mesh); }
      }
      o.d.userData.u.uAlpha.value = Math.min(1, z.t * 2);
      if (z.kind === 'fire' || z.kind === 'lava') {
        const fire = z.kind === 'fire', fade = Math.min(1, z.t * 1.5);
        if (!o.tongues) { o.tongues = []; const n = Math.round(z.r * z.r * (fire ? 1.3 : 0.8) * Math.max(0.4, fx.k)); for (let i = 0; i < n; i++) { const a = rnd(TAU), r = Math.sqrt(Math.random()) * z.r * 0.85; o.tongues.push([z.x + Math.cos(a) * r, z.z + Math.sin(a) * r, rnd(0.45, 0.85) * (1.15 - r / z.r * 0.5), Math.random()]); } }
        o.age = (o.age || 0) + dt; const grow = Math.min(1, o.age * 4) * fade;
        for (const [x, zz, s, seed] of o.tongues) fx.flame(x, -0.05, zz, s * grow * (fire ? 1 : 0.7), seed, fire ? BLUEFIRE : undefined, fire ? 0.5 : 0.6);
        o.acc = (o.acc || 0) + dt * 14 * fx.k;
        while (o.acc > 1) { o.acc--; const a = rnd(TAU), r = Math.sqrt(Math.random()) * z.r * 0.9; fx.add.add(z.x + Math.cos(a) * r, 0.3, z.z + Math.sin(a) * r, rnd(-0.3, 0.3), rnd(1.5, 3.2), rnd(-0.3, 0.3), rnd(0.6, 1.2), 0.035, 0.01, col[0] * 2.5, col[1] * 2.5, col[2] * 2.5, 1, 0, 0.5, -0.5); }
      } else if (z.kind === 'acid' && Math.random() < dt * 10) fx.motes(z.x, 0.1, z.z, col, 1, z.r * 0.8, 1);
    }
    for (const [id, o] of this.zones) if (!live.has(id)) { fx.undecal(o.d); o.mesh?.removeFromParent(); this.zones.delete(id); }

    if (g.shell && !this.shell) this.shell = this.dome(g.shell.x, g.shell.z, g.shell.r, g.shell.t);
    if (!g.shell && this.shell) { this.shell.dur = 0; this.shell = null; }

    live.clear();
    for (const d of g.drops) {
      live.add(d.id); let m = this.drops.get(d.id);
      if (!m) { m = makeProp(d.gold ? 'coin' : d.item === 'dynamite' ? 'dynamite' : d.item === 'jug' ? 'jug' : 'potion', { s: 1.8, shadow: false }); this.drops.set(d.id, m); this.layer.add(m); }
      m.position.set(d.x, 0.25 + Math.abs(Math.sin(Math.min(d.t, 0.6) * 5.2)) * 0.6 * (d.t < 0.6 ? 1 : 0) + Math.sin(this.time * 4) * 0.06, d.z); m.rotation.y = this.time * 3;
      if (Math.random() < dt * 8) fx.glow(d.x, 0.5, d.z, d.gold ? COL.gold : [3, 0.5, 0.5], 0.7, 0.2, 0.4);
    }
    for (const [id, m] of this.drops) if (!live.has(id)) { m.removeFromParent(); this.drops.delete(id); }

    // objective marker
    const q = g.goal, pt = g.mode === 'play' && !this.hideMarker ? g.goalPoint() : null;
    const area = pt && (q.kind === 'go' || q.kind === 'flee' || q.kind === 'escort' || q.kind === 'fight' || (q.kind === 'do' && q.pt));
    if (area) {
      const col = q.kind === 'flee' ? [0.4, 1.8, 0.8] : q.kind === 'fight' || q.kind === 'do' ? [2, 0.6, 0.2] : [1.8, 1.2, 0.35];
      if (!this.goalDecal) this.goalDecal = fx.decal({ x: pt.x, z: pt.z, r: T.arriveM * 0.8, kind: 8, col, alpha: 0.8 });
      // the guiding shaft fades as the player closes in, so it never hides what they came for
      const far = clamp((dist(g.p, pt) - 4) / 10, 0, 1);
      if (Math.random() < dt * 7) fx.motes(pt.x, this.gy(pt.x, pt.z), pt.z, col, 1, T.arriveM * 0.7, 1.2, 1.4, 0.06);
      const sl = g.L.slope, onSlope = sl && pt.z > sl.z0 && pt.z < sl.z1;
      this.goalDecal.position.set(pt.x, this.gy(pt.x, pt.z) + (onSlope ? 0.25 : 0.08), pt.z); this.goalDecal.rotation.x = onSlope ? Math.atan2(sl.drop, sl.z1 - sl.z0) : 0; this.goalDecal.userData.u.uCol.value.setRGB(...col);
      this.marker.visible = far > 0; this.marker.position.set(pt.x, this.gy(pt.x, pt.z), pt.z); this.marker.material.uniforms.c.value.setRGB(col[0] * 0.45 * far, col[1] * 0.45 * far, col[2] * 0.45 * far);
      this.marker.scale.set(1, Math.min(1, (g.L.h - 0.5) / 6), 1);
    } else { if (this.goalDecal) { fx.undecal(this.goalDecal); this.goalDecal = null; } this.marker.visible = false; }
    if (g.wedge && !this.wedgeDecal) this.wedgeDecal = fx.decal({ x: g.wedge.x, z: g.wedge.z + 4, r: 2, kind: 1, col: [0.2, 1.0, 0.5], alpha: 0.7 });
    if (!g.wedge && this.wedgeDecal) { fx.undecal(this.wedgeDecal); this.wedgeDecal = null; }
  }

  stepShots(dt) {
    const g = this.g, fx = this.fx, live = new Set();
    for (const pr of g.shots) {
      live.add(pr.id); const D = SHOT[pr.kind] || SHOT.goo; let s = this.shots.get(pr.id);
      if (!s) {
        s = { pr, D, p: V(pr.x, pr.y, pr.z), tail: V(pr.x, pr.y, pr.z) }; this.shots.set(pr.id, s);
        if (D.mesh) { s.mesh = makeProp(D.mesh, { s: D.s, shadow: false }); this.layer.add(s.mesh); }
        else if (D.orb) { s.mesh = new THREE.Mesh(this.orbGeo, this.orbMats[pr.kind] ||= pbr({ color: new THREE.Color(...D.col).multiplyScalar(0.1), emissive: new THREE.Color(...D.col), roughness: 0.2 })); s.mesh.scale.setScalar(D.orb); this.layer.add(s.mesh); }
        if (pr.kind === 'missile' && pr.from) { const v = this.of(pr.from); if (v) { s.off = V(v.x - pr.x, v.y + 0.4 - pr.y, v.z - pr.z); } }
      }
      s.p.set(pr.x, pr.y, pr.z);
      if (s.off) { s.off.multiplyScalar(Math.exp(-10 * dt)); s.p.add(s.off); }
      s.tail.lerp(s.p, 1 - Math.exp(-(pr.lob ? 14 : 16) * dt));
      if (s.mesh) { s.mesh.position.copy(s.p); s.mesh.rotation.x += dt * (pr.lob ? 12 : 0); s.mesh.rotation.y += dt * 25; }
      const k = pr.big ? 1.8 : 1;
      if (pr.kind !== 'plate' && pr.kind !== 'arrow') {
        if (pr.lob) { fx.add.now(s.p.x, s.p.y, s.p.z, D.orb ? 0.8 : 0.4, D.col[0], D.col[1], D.col[2], 0.8); if (D.orb) fx.add.now(s.p.x, s.p.y, s.p.z, 0.55, D.col[0] * 0.7, D.col[1] * 0.7, D.col[2] * 0.7, 0.9, 8, (this.time * 0.02) % 1); }
        else { fx.add.now(s.p.x, s.p.y, s.p.z, 0.6 * k, D.col[0] * 1.2, D.col[1] * 1.2, D.col[2] * 1.2, 0.8); fx.add.now(s.p.x, s.p.y, s.p.z, 0.22 * k, 3, 2.6, 3.4, 1); }
        if (Math.random() < dt * 42) fx.add.add(s.p.x, s.p.y, s.p.z, rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6), 0.35, 0.16 * k, 0.02, D.col[0], D.col[1], D.col[2], 1, pr.kind === 'missile' ? 5 : 0);
      }
    }
    for (const [id, s] of this.shots) if (!live.has(id)) { s.mesh?.removeFromParent(); this.shots.delete(id); }
  }
  ribbons(R) {
    for (const s of this.shots.values()) if (s.pr.kind !== 'plate') R.beam(s.tail, s.p, s.D.w * (s.pr.big ? 1.8 : 1), s.D.col, 0, this.camera.position, 0.9);
  }
  stepSwarm(dt) {
    const g = this.g, on = g.goal?.o?.swarm && !g.goal.done;
    if (on && !this.swarm) this.makeSwarm(36);
    if (!this.swarm) return;
    if (!on && (!this.swarmEnd || this.time > this.swarmEnd)) { for (const s of this.swarm) s.a.dispose(); this.swarm = null; this.swarmEnd = 0; return; }
    const c = on ? g.p : g.L.spots.door;
    for (const s of this.swarm) {
      s.ang += s.w * dt; const r = on ? s.r : s.r * 0.5;
      const q = clampIn(g.L, c.x + Math.sin(s.ang) * r, c.z + Math.cos(s.ang) * r, 0.3);
      const P = s.a.root.position; if (!s.init) { P.set(q.x, 0, q.z); s.init = true; }
      const dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz), sp = Math.min(d * 3, 7);
      if (d > 0.05) { P.x += dx / d * sp * dt; P.z += dz / d * sp * dt; s.a.yaw = Math.atan2(dx, dz); }
      s.a.update(dt, { wspeed: sp });
    }
  }
  stepChest(dt) {
    const g = this.g;
    if (g.mode !== 'boxes') { if (this.chest) this.setChest(null); this.chestAt = null; this.chestYaw = null; return; }
    const next = g.boxesLeft > 0 ? g.s.boxes[0] : null;
    if (!this.chest && next) {
      const q = this.chestAt = this.chestSpot(), a = angleTo(g.p, q); let best = a, br = -1;
      for (const k of [0.9, -0.9, 1.3, -1.3, 0.5, -0.5, 1.8, -1.8]) { const r = this.reach(q.x, q.z, Math.sin(a + k), Math.cos(a + k), 3); if (r > br + 0.2) { br = r; best = a + k; } }
      this.chestYaw = best; this.setChest(next);
    }
    const c = this.chest; if (!c) return;
    c.t += dt;
    if (c.open) {
      c.o.userData.parts.lid.rotation.x = damp(c.o.userData.parts.lid.rotation.x, -1.9, 14, dt);
      if (Math.random() < dt * 20) this.fx.motes(c.o.position.x, c.o.position.y + 0.5, c.o.position.z, c.col, 1, 0.35, 1.8);
      if (next && c.t > 1.6) this.setChest(next);
    } else {
      c.o.rotation.z = Math.sin(c.t * 30) * 0.03 * (Math.sin(c.t * 3) > 0.3 ? 1 : 0);
      if (Math.random() < dt * 6) this.fx.motes(c.o.position.x, c.o.position.y + 0.3, c.o.position.z, c.col, 1, 0.6, 1.2);
    }
  }
  stepLights(dt) {
    const g = this.g, st = this.stage, p = g.p, y = this.gy(p.x, p.z), ex = st.extraLights; ex.length = 0;
    const torch = (S.knows(g.s, 'torch') || this.torchOn) && !g.cat.hidden && st.def.style !== 'room' && st.def.style !== 'studio' && !st.def.sky && !this.ride;
    if (g.demo) { Object.assign(st.carry, { x: p.x, y: 3, z: p.z + 2, col: [1, 0.8, 0.6], power: 0.25, range: 8 }); return; }
    if (torch) {
      // Donut's wisp drifts ahead and to one side, out of the line between lens and player
      const a = this.cam.yaw + 0.9 + Math.sin(this.time * 0.5) * 0.35, tx = p.x + Math.sin(a) * 1.5, tz = p.z + Math.cos(a) * 1.5, ty = y + 2.7 + Math.sin(this.time * 1.7) * 0.12;
      const w = this.wisp ||= V(tx, ty, tz);
      if (Math.hypot(w.x - tx, w.z - tz) > 8) w.set(tx, ty, tz); else { const f = 1 - Math.exp(-3 * dt); w.x += (tx - w.x) * f; w.y += (ty - w.y) * f; w.z += (tz - w.z) * f; }
      const fl = 1 + Math.sin(this.time * 9) * 0.08, show = this.override ? 0 : 1;
      if (show) { this.fx.add.now(w.x, w.y, w.z, 0.13 * fl, 5, 3.6, 2, 1); this.fx.add.now(w.x, w.y, w.z, 0.6 * fl, 2, 1.1, 0.4, 0.22); if (Math.random() < dt * 8) this.fx.add.add(w.x, w.y, w.z, rnd(-0.2, 0.2), -0.25, rnd(-0.2, 0.2), 0.9, 0.035, 0.01, 4, 2.2, 0.8, 1, 0); }
      Object.assign(st.carry, { x: w.x, y: w.y, z: w.z, col: [1, 0.78, 0.5], power: 0.9, range: 13, spec: 0.6 });
    } else Object.assign(st.carry, { x: p.x - Math.sin(this.cam.yaw) * 1.5, y: y + 3, z: p.z - Math.cos(this.cam.yaw) * 1.5, col: st.def.sky ? [0.6, 0.7, 1] : st.def.light, power: st.def.style === 'dungeon' ? 0.6 : 0.3, range: 11, spec: 0 });
    if (this.ride) {
      const r = this.ride; Object.assign(st.carry, { x: g.ride.x, y: r.back ? 4 : 3.5, z: r.back ? 6 : 9, col: [1, 0.85, 0.6], power: 1.1, range: 24 });
      if (r.chaser) { const o = r.chaser.root.position; ex.push({ x: o.x, y: 3.5, z: o.z + 5, col: [0.7, 0.3, 1], power: r.back ? 2.2 : 1.5 + r.near * 2.5, range: r.back ? 18 : 16 + r.near * 10, glow: 0.6 }); }
    }
    for (const z of g.zones) if (z.kind === 'fire' || z.kind === 'lava') { ex.push({ x: z.x, y: 1.2, z: z.z, col: z.kind === 'fire' ? [0.3, 0.55, 1] : [1, 0.4, 0.1], power: 0.9, range: 10, flick: 1, ph: z.id }); if (ex.length > 1) break; }
    for (const s of this.shots.values()) if (s.pr.big || s.pr.kind === 'lava') { ex.push({ x: s.p.x, y: s.p.y, z: s.p.z, col: s.pr.big ? [0.7, 0.3, 1] : [1, 0.4, 0.1], power: 1, range: 8 }); break; }
    for (const pr of g.props) if (pr.model === 'stairwell') ex.push({ x: pr.x, y: 1.6, z: pr.z, col: [1, 0.78, 0.5], power: 1.1, range: 14 });
    const dz = g.chaser?.kind === 'dozer' ? g.chaser : g.lay === 'entry' ? g.props.find(o => o.at === 'lurk') : null;
    if (dz) { const e = dz; ex.push({ x: e.x + Math.sin(e.yaw) * 5, y: 4, z: e.z + Math.cos(e.yaw) * 5, col: [1, 0.6, 0.3], power: 2, range: 14, glow: 0.3 }); }
    for (const e of g.ents) if (e.look === 'elemental' && !e.gone) ex.push({ x: e.x, y: 3, z: e.z, col: [0.7, 0.3, 1], power: 2, range: 16 });
    if (this.chest) { const c = this.chest; ex.push({ x: c.o.position.x, y: c.o.position.y + 1.3, z: c.o.position.z, col: c.col.map(v => v / 3), power: c.open ? 1.2 : 0.5, range: 6 }); }
  }

  // ------------------------------------------------------------ camera
  orbit(dx, dy) { const c = this.cam; c.yaw = wrap(c.yaw - dx); c.pitch = clamp(c.pitch + dy, -0.1, 1.2); c.manual = 2.5; }
  zoom(f) { this.cam.want = clamp(this.cam.want * f, T.camMinM, T.camMaxM); }
  /** How far the lens can back away from a point before hitting a wall. */
  reach(x, z, dx, dz, d) {
    const L = this.g.L;
    if (L.lay === 'street') { if (this.g.collapsed || Math.abs(dx) < 1e-3) return d; const lim = (Math.sign(dx) * 8.4 - x) / dx; return clamp(lim, 0.3, d); }
    const pad = this.world.def.style === 'room' ? 0.35 : 0.75;
    const ok = (px, pz) => walkable(L, px, pz, pad) || (L.lay === 'studio' && pz < 0 && Math.abs(px) < 9 && pz > -9);
    if (!ok(x, z)) { for (let t = 0.25; t <= d; t += 0.25) if (!walkable(L, x + dx * t, z + dz * t, 0.15)) return Math.max(0.3, t - 0.3); return d; }
    for (let t = 0.25; t <= d + 0.2; t += 0.25) if (!ok(x + dx * t, z + dz * t)) return Math.max(0.3, Math.min(d, t - 0.25));
    return d;
  }
  /** Pick a framing for conversations, boss intros and loot. */
  cineShot() {
    const g = this.g, c = this.cam, me = this.of(g.carl) || this.of(g.p); if (!me || this.noCine) return null;
    const q = g.goal;
    const frame = (tx, ty, tz, yaw, d, h, key, fov = 45, cast = null, tries = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, 3.14]) => {
      // find the nearest angle with room for the lens
      if (c.cineKey === key) return c.cineDef;
      let best = null;
      const solid = [...(this.world.posts || []), ...g.L.blocks];
      for (const pr of g.props) if (pr.model && !pr.block && !pr.dest && TALL[pr.model]) { solid.push({ x: pr.x, z: pr.z, r: TALL[pr.model] }); if (pr.model === 'train') for (const k of [2.2, 4.4]) solid.push({ x: pr.x - Math.sin(pr.yaw) * k, z: pr.z - Math.cos(pr.yaw) * k, r: 1.5 }); }
      for (const k of tries) {
        const a = yaw + k, dx = Math.sin(a), dz = Math.cos(a); let r = this.reach(tx, tz, dx, dz, d);
        // keep trunks and solid props out of the line of sight
        for (const o of solid) {
          const t = (o.x - tx) * dx + (o.z - tz) * dz, off = Math.abs((o.x - tx) * dz - (o.z - tz) * dx);
          if (t > 0.3 && t < r + o.r && off < o.r + 0.5 && Math.hypot(o.x - tx, o.z - tz) > o.r) r = Math.min(r, Math.max(0.3, t - o.r - 0.4));
        }
        let score = Math.min(r, d) / d - Math.abs(k) * 0.04;
        if (cast && this.world.tall) for (const o of this.world.tall) { // furniture between lens and cast
          const t = (o.x - tx) * dx + (o.z - tz) * dz; if (t < 0.8 || t > r + o.r) continue;
          const off = Math.abs((o.x - tx) * dz - (o.z - tz) * dx);
          if (off < o.r + 0.25 && !cast.some(v => Math.hypot(v.x - o.x, v.z - o.z) < o.r + 0.3)) { score -= 0.45; break; }
        }
        // and bystanders out of the foreground
        if (cast) for (const v of this.ents.values()) {
          if (cast.includes(v) || v.e.hidden || v.e.perch || v.e.dead) continue;
          const t = (v.x - tx) * dx + (v.z - tz) * dz, off = Math.abs((v.x - tx) * dz - (v.z - tz) * dx);
          if (t > 0.2 && t < r + 0.5 && off < 0.5 + (r - t) * 0.45 + (v.e.r || 0.4)) score -= v.a.height < 1.1 && t < r * 0.6 ? 0.1 : 0.5;
        }
        if (cast?.length === 2 && !key.startsWith('tall') && g.lay !== 'studio') { // neither speaker should hide the other
          const [m, o] = cast.map(v => { const q = v.e.coming && v.e.dest ? v.e.dest : v; return [(q.x - tx) * dx + (q.z - tz) * dz, (q.x - tx) * dz - (q.z - tz) * dx]; });
          const [f, b] = m[0] > o[0] ? [m, o] : [o, m];
          if (f[0] - b[0] > 1.5 && Math.abs(f[1] / Math.max(0.5, r - f[0]) - b[1] / Math.max(0.5, r - b[0])) < 0.6 / Math.max(0.8, r - f[0])) score -= 0.4;
        }
        if (!best || score > best.score + 0.05) best = { a, r, score };
        if (score > 0.84) { best = { a, r, score }; break; }
      }
      c.cineKey = key; return (c.cineDef = { tx, ty, tz, a: best.a, d: Math.max(1.2, best.r), h, fov, key });
    };
    const hold = c.hold;
    if (hold && g.mode === 'talk' && hold.t > 0) {
      // set pieces the player should see happen
      const tall = this.camera.aspect < 1;
      if (hold.key === 'collapse') return tall ? { tx: 9, ty: 7, tz: me.z - 1, a: Math.atan2(-13, -9), d: 13, h: -5.5, fov: 62, key: 'collapse' } : { tx: 9, ty: 6, tz: me.z + 1, a: Math.atan2(-13, -11), d: 16, h: -4.4, fov: 64, key: 'collapse' };
      if (hold.key === 'beacon') { const e = g.L.spots.end; return { tx: me.x, ty: 4, tz: me.z + 12, a: Math.atan2(me.x - e.x, me.z - e.z) + 0.25, d: tall ? 14 : 19, h: -2.2, fov: 60, key: 'beacon' }; }
    }
    if (g.mode === 'boxes' && this.chest) { const o = this.chest.o.position; return frame(o.x, o.y + 0.5, o.z, this.chest.o.rotation.y, 2.8, 1.0, 'chest' + o.x, 45); }
    if (g.mode === 'play' && q?.kind === 'boss' && q.intro > 0) { const b = this.of(q.boss); if (!b) return null; const H = Math.max(1.6, b.a.height); return frame(b.x, H * 0.55, b.z, angleTo(b, me) + 0.5, H * 2.3 + 2, -H * 0.15, 'boss' + q.boss.id, 50); }
    if (g.mode === 'play' && g.chaser && c.reveal > 0) {
      const b = this.of(g.chaser); if (!b) return null;
      const H = Math.max(2, b.a.height), D = dist(b, me);
      return frame(b.x, H * 0.5, b.z, angleTo(b, me) + 0.12, Math.min(D * 0.75, H * 1.3 + 3), -H * 0.2, 'chaser' + g.chaser.id, 55);
    }
    if (g.mode !== 'talk' && g.mode !== 'ask') return null;
    if (g.beat?.t === 'show') { const s = this.world.screenAt; if (s) return frame(s.x, s.y - 0.3, s.z - 1, Math.PI, 5.5, -0.2, 'show', 55); }
    const lurker = g.lay === 'entry' && g.props.find(o => o.at === 'lurk');
    if (lurker) { // the Murder Dozer waits in the dark beyond Carl
      const tall = this.camera.aspect < 1, cx = me.x - (tall ? 3.2 : 4.2), cz = clamp(me.z + (tall ? 0.9 : 1.7), 36.8, 41.2), tx = lurker.x, tz = lurker.z + (tall ? 0 : 0.6);
      return { tx, ty: tall ? 1.2 : 2.1, tz, a: Math.atan2(cx - tx, cz - tz), d: Math.hypot(cx - tx, cz - tz), h: tall ? 0.5 : -0.5, fov: tall ? 40 : 50, key: 'talllurk' };
    }
    // a looming monster owns the scene
    const beast = !c.speaker || c.speaker === g.carl || c.speaker === g.cat || c.speaker.monster ? [...this.ents.values()].find(v => v.e.monster && v.e.nid && !v.e.gone && !v.e.hidden && dist(v, me) < 20) : null;
    if (beast) {
      const H = Math.max(2.5, beast.a.height), D = dist(beast, me), a = angleTo(beast, me), k = 0.45;
      c.partner = null;
      return frame(lerp(me.x, beast.x, k), H * 0.5, lerp(me.z, beast.z, k), a + 0.28, D * k + 4.5, -H * 0.15, `beast${beast.e.id}:${Math.round(beast.e.x / 3)}:${Math.round(beast.e.z / 3)}`, 55, [me, beast], [0, -0.56, -0.28, 0.3, -0.86]);
    }
    // a conversation happening across the hall gets its own cutaway
    if (g.lay !== 'studio' && g.lay !== 'street') {
      const away = v => v && !v.gone && !v.e.gone && !v.e.hidden && !v.e.dead && !v.e.perch && !v.e.monster && !(v.e.coming && v.e.dest) && dist(v, me) > 6.5 && (v.e === g.cat ? g.cat.fixed && !g.cat.y : !!v.e.nid);
      let far = c.speaker && c.speaker !== g.carl ? this.of(c.speaker) : g.line?.who === 'chat' ? this.of(g.cat) : null;
      if (!c.speaker && c.away && c.awayBi === g.bi) far = c.away;
      if (away(far)) {
        c.away = far; c.awayBi = g.bi;
        const co = [...this.ents.values()].filter(v => v !== far && v !== me && away(v) && dist(v, far) < 5).sort((a, b) => dist(a, far) - dist(b, far))[0];
        const H = Math.max(far.a.height + (far.a.look.hover || 0), co ? co.a.height + (co.a.look.hover || 0) : 0);
        const tx = co ? (far.x + co.x) / 2 : far.x, tz = co ? (far.z + co.z) / 2 : far.z, D = co ? dist(far, co) : 0;
        const toward = angleTo(far, me), ax = co ? angleTo(far, co) : 0, yaw = co ? ax + (Math.abs(wrap(ax + 1.2 - toward)) < Math.abs(wrap(ax - 1.2 - toward)) ? 1.2 : -1.2) : toward + 0.5;
        return frame(tx, far.y + Math.max(0.7, H * 0.65), tz, yaw, clamp(D + 2.6 + H * 0.5, 3, 7), 0.6, `away${Math.round(tx / 2)}:${Math.round(tz / 2)}`, 45, co ? [far, co] : [far]);
      }
      if (c.speaker) c.away = null;
    }
    let other = c.speaker && c.speaker !== g.carl ? this.of(c.speaker) : null;
    if (other && (other.e.gone || other.e.hidden || dist(other, me) > 16)) other = null;
    if (other && other.e === g.cat && !g.cat.perch && this.camera.aspect >= 1) {
      // Donut heckles from inside the group shot
      const guest = v => v && v !== this.of(g.cat) && !v.gone && !v.e.gone && !v.e.hidden && !v.e.dead && dist(v, me) < 8;
      const next = (g.queueL || []).find(x => x[0] === 'say' && g.npc(x[1]));
      const host = guest(c.partner) ? c.partner : next && this.of(g.npc(next[1]));
      if (guest(host)) other = host;
    }
    if (!other || (c.speaker === g.carl)) {
      // keep the last partner in frame while Carl answers
      const last = c.partner && !c.partner.gone && dist(c.partner, me) < 16 ? c.partner : null;
      other ||= last || [...this.ents.values()].filter(v => v.e.nid && !v.e.hidden && !v.e.extra && dist(v, me) < 9 && !v.e.monster).sort((a, b) => dist(a, me) - dist(b, me))[0] || null;
      if (!other) { const cat = this.of(g.cat); if (cat && !g.cat.hidden && !g.cat.perch && S.has(g.s, 'awake') && dist(cat, me) < 6) other = cat; }
    }
    if (other) c.partner = other;
    const studio = g.lay === 'studio';
    if (!other) {
      // a long speech gets a second angle now and then
      const alt = Math.floor((c.lineN || 0) / 3) % 2, key = `solo${g.bi}:${g.setN}:${alt}`;
      if (c.cineKey === key) return c.cineDef;
      if (c.soloFor !== g.bi + ':' + g.setN) { c.soloFor = g.bi + ':' + g.setN; c.soloYaw = me.e.faceTo ?? me.e.yaw; }
      return frame(me.x, me.y + (alt ? 1.45 : 1.35), me.z, studio ? Math.PI + (alt ? -0.3 : 0.3) : c.soloYaw + (alt ? -0.7 : 0.6), alt ? 2.8 : 3.6, alt ? 0.15 : 0.25, key, 45, [me], studio ? [0, -0.6, 0.4] : undefined);
    }
    // frame where a walking speaker is headed
    const at = other.e.coming && other.e.dest ? other.e.dest : other;
    const D = dist(me, at), perch = other.e.perch;
    const oh = other.a.height + (other.a.look.hover || 0), base = angleTo(me, at);
    const side = (g.bi % 2 ? 1 : -1);
    const group = Math.floor((c.lineN || 0) / 4) % 2;
    if (perch && this.camera.aspect < 1 && c.speaker === other.e) return frame(me.x, me.y + 1.3, me.z, me.a.yaw + side * 0.6, 2.4, 0.15, 'tallperch' + g.bi, 45);
    if (perch || D < 0.8) return frame(me.x, me.y + 1.5, me.z, studio ? Math.PI : me.a.yaw + side * 0.5, 2.8, 0.1, 'perch' + g.bi, 42, [me, other], studio ? [0, 0.5, -0.5] : undefined);
    const mx = (me.x + at.x) / 2, mz = (me.z + at.z) / 2, my = (me.y + 1.4 + other.y + Math.min(oh, 4) * 0.75) / 2;
    let yaw = base + side * (group ? 1.25 : 2.3);
    const wide = studio ? [0, 0.7, -0.7, 0.35, -0.35, 1.0, -1.0] : undefined;
    if (studio) yaw = Math.PI + (group ? 0.35 : -0.35);
    const small = oh < 1.1, d = clamp(D * 0.85 + 2.1 + Math.max(0, oh - 2) + (small ? 1.3 : 0), 3, 8);
    if (small && !studio) yaw = base + side * (group ? 1.5 : 1.9);
    else if (studio) yaw = Math.PI + (group ? 0.35 : -0.35);
    const served = behind(g.L, at.x, at.z);
    if (served) yaw = Math.PI + side * 1.0; // across the counter, from the customers' side
    if (other.e.rooted && g.L.fixed) { const out = g.L.spots.npc4.yaw; yaw = out + (Math.sin(base + Math.PI - out) > 0 ? -1 : 1) * 0.75; } // look into the cage past Carl
    const aspect = this.camera.aspect;
    if (aspect < 1) {
      // upright screens cut between the speakers
      let onMe = c.speaker === g.carl;
      if (!c.speaker && c.tallFor === other.e.id) onMe = c.tallOnMe; // narration keeps the shot
      c.tallFor = other.e.id; c.tallOnMe = onMe;
      const sub = onMe ? me : { x: at.x, y: other.y, z: at.z, e: other.e, a: other.a }, near = onMe ? at : me;
      const key = `tall${other.e.id}:${onMe ? 1 : 0}:${Math.round(mx / 3)}:${Math.round(mz / 3)}`;
      if (c.cineKey === key) return c.cineDef;
      const back = angleTo(sub, near), sh = onMe ? 1.9 : Math.min(oh, 4.5), tall = onMe || oh > 1.2;
      const tanH = Math.tan((45 + 22) * Math.PI / 360) * aspect;
      // a medium shot of the speaker, a little off the line between them so the listener stays out of the way
      const face = sub.e.chair || sub.e.fixed ? sub.a.yaw : back;
      const half = tall ? 0.62 + Math.max(0, sh - 2) * 0.45 + (sub.e.r > 0.8 ? 0.5 : 0) : 0.6;
      const dist2 = clamp(half / tanH, 2.2, 7), off = D < dist2 + 1.2 ? 1.05 : 0.6;
      if (served && !onMe) return frame(sub.x, sub.y + 1.0, sub.z, Math.PI - 0.55, dist2 + 0.8, 0.5, key, 45, [me, other], [0, -0.25, 1.1]);
      return frame(sub.x, sub.y + (tall ? sh * 0.66 : sh * 0.75), sub.z, face + side * off, dist2, tall ? 0.25 : 0.55, key, 45, [me, other]);
    }
    if (served) return frame(mx, 1.35, mz, yaw, Math.max(d, 4.2), 0.7, `${other.e.id}:${group}:${Math.round(mx / 3)}:${Math.round(mz / 3)}`, 45, [me, other], [0, -side * 2.0, -side * 0.3, -side * 1.7]);
    return frame(mx, small ? me.y + 1.1 : my - 0.1, mz, yaw, d, small ? 0.6 : 0.35, `${other.e.id}:${group}:${Math.round(mx / 3)}:${Math.round(mz / 3)}`, 45, [me, other], wide);
  }
  updateCam(dt) {
    const c = this.cam, cam = this.camera, g = this.g, p = g.p, v = this.of(p);
    const px = v ? v.x : p.x, pz = v ? v.z : p.z, py = this.gy(px, pz);
    const aspect = cam.aspect, baseFov = aspect < 1 ? T.camFovDeg + (1 - aspect) * 28 : T.camFovDeg;
    this.stage.focus.set(px, py, pz);
    if (c.hold && (c.hold.t -= dt) <= 0) c.hold = null;
    if (g.chaser && !g.chaser.hold && c.chased !== g.chaser) { c.chased = g.chaser; c.yaw = p.yaw; c.reveal = g.goal?.t < 0.5 && !this.noCine ? T.chaserRevealS : 0; c.cut = true; }
    if (c.reveal > 0) { c.reveal -= dt; if (!g.chaser || (p.speed > 1 && c.reveal < T.chaserRevealS - 0.4)) c.reveal = 0; if (c.reveal <= 0) c.cut = true; }
    if (this.override) { this.override(cam, this, dt); cam.updateProjectionMatrix(); this.applyShake(dt); return; }
    let fov = baseFov;
    if (this.ride) {
      const R = g.ride, r = this.ride, big = r.kind === 'moabrig', back = big ? 10 : 7;
      if (r.back) { _a.set(clamp(R.x * 0.6 + r.side * (aspect < 1 ? 1.2 : 3.4), -5.5, 5.5), 2.6 + r.t * 0.3, 7.5 - r.t * 0.6); _b.set(R.x * 0.4, 2.4, -10); }
      else { _a.set(R.x * 0.7, big ? 4.2 : 3, -back); _b.set(R.x * 0.8, 1.2, 8); }
      if (c.snap) { c.pos.copy(_a); c.at.copy(_b); c.snap = false; }
      c.pos.lerp(_a, 1 - Math.exp(-8 * dt)); c.at.lerp(_b, 1 - Math.exp(-8 * dt));
      cam.position.copy(c.pos); cam.lookAt(c.at); c.kick = damp(c.kick, 0, 3, dt);
      cam.fov = baseFov + (r.back ? 2 : 8) + c.kick * T.camFovKickDeg; cam.updateProjectionMatrix(); this.stage.focus.set(0, 0, r.back ? -8 : 10);
      this.applyShake(dt); return;
    }
    c.manual -= dt;
    const room = g.lay === 'room', q = g.goal;
    const boss = q?.kind === 'boss' && q.boss && !q.boss.dead ? this.of(q.boss) : null;
    // swing in behind the player while they run
    if (F.camFollow && this.opts.follow && c.manual <= 0 && g.mode === 'play' && p.speed > 2 && !p.mv) {
      const diff = wrap(p.yaw - c.yaw);
      if (Math.abs(diff) < 2.2 || c.auto) c.yaw = wrap(c.yaw + diff * (1 - Math.exp(-(c.auto ? 2.5 : T.camAutoFollowK * (c.touch ? 1 : 0.35)) * dt)));
    }
    if (boss && c.manual <= 0 && this.opts.follow && g.mode === 'play' && dist(boss, p) > 3) c.yaw = wrap(c.yaw + wrap(angleTo(p, boss) - c.yaw) * (1 - Math.exp(-(c.auto || c.touch ? 1.8 : 0.6) * dt)));
    let want = c.want * (room ? 0.72 : 1) * (p.cat ? 0.75 : 1) + (boss ? 2.5 + boss.e.r : 0) + (aspect < 1 ? 1.5 : 0);
    const h = (p.cat ? 0.9 : T.camHeightM) + (p.dead ? -0.8 : 0);
    if (c.snap) { c.look.set(px, py + h, pz); c.dist = want; c.yaw = c.keepYaw ? c.yaw : p.yaw; }
    const k = c.snap ? 1 : 1 - Math.exp(-T.camFollowK * dt);
    c.look.x += (px - c.look.x) * k; c.look.z += (pz - c.look.z) * k; c.look.y += (py + h - c.look.y) * (c.snap ? 1 : 1 - Math.exp(-8 * dt));
    c.dist = damp(c.dist, want, 3, dt);
    const cp = Math.cos(c.pitch);
    // backed into a corner, swing round to where there is room
    if (F.camFollow && this.opts.follow && c.manual <= 0 && g.mode === 'play' && !room && g.lay !== 'studio' && g.lay !== 'street' && (c.touch || c.auto || p.speed < 1 || g.foes().length)) {
      const free = a => this.reach(c.look.x, c.look.z, -Math.sin(a), -Math.cos(a), 4);
      if (free(c.yaw) < 2.2) {
        let best = 0, bs = 2.6;
        for (const k of [0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) { const s = free(c.yaw + k) - Math.abs(k) * 0.3; if (s > bs) { bs = s; best = k; } }
        if (best) c.yaw = wrap(c.yaw + clamp(best, -1, 1) * Math.min(1, dt * 2.5));
      }
    }
    const dx = -Math.sin(c.yaw), dz = -Math.cos(c.yaw);
    // shoulder offset, trimmed near walls
    const sh = this.reach(c.look.x, c.look.z, -dz, dx, T.camShoulderM + 0.3) > T.camShoulderM ? T.camShoulderM * (room ? 0.6 : 1) : 0;
    c.sh = c.snap ? sh : damp(c.sh ?? sh, sh, 5, dt);
    const ox = c.look.x - dz * c.sh, oz = c.look.z + dx * c.sh;
    let flat = this.reach(ox, oz, dx, dz, c.dist * cp);
    const ch = g.chaser && !g.chaser.hold && g.chaser.r > 1 ? g.chaser : null;
    if (ch) { // stay ahead of whatever is chasing
      const R = ch.r + 2.2, t = (ch.x - ox) * dx + (ch.z - oz) * dz, off = Math.abs((ch.x - ox) * dz - (ch.z - oz) * dx);
      if (t > -R && off < R) flat = Math.min(flat, Math.max(1.6, t - Math.sqrt(R * R - off * off)));
    }
    if (g.L.trunk) { const o = g.L.trunk, R = 1.3, t = (o.x - ox) * dx + (o.z - oz) * dz, off = Math.abs((o.x - ox) * dz - (o.z - oz) * dx); if (t > 0 && off < R) flat = Math.min(flat, Math.max(1.4, t - Math.sqrt(R * R - off * off))); }
    for (const pr of g.props) if (pr.name === 'dozer' || pr.name === 'train') { const R = pr.name === 'dozer' ? 3.2 : 1.8, t = (pr.x - ox) * dx + (pr.z - oz) * dz, off = Math.abs((pr.x - ox) * dz - (pr.z - oz) * dx); if (t > 0 && off < R) flat = Math.min(flat, Math.max(1.6, t - Math.sqrt(R * R - off * off))); }
    if (g.L.fixed && g.set === 'pound') for (const o of g.L.fixed) { const t = (o.x - ox) * dx + (o.z - oz) * dz, off = Math.abs((o.x - ox) * dz - (o.z - oz) * dx); if (t > 0 && off < o.r + 0.2) flat = Math.min(flat, Math.max(0.8, t - Math.sqrt((o.r + 0.2) ** 2 - off * off))); }
    const real = flat / Math.max(0.3, cp);
    c.real = c.snap || real < c.real ? real : damp(c.real, real, 4, dt);
    const lift = (c.dist - c.real) * 0.22;
    let cy = c.look.y + Math.sin(c.pitch) * c.real + lift;
    if (!this.world.def.sky && !g.L.slope) cy = Math.min(cy, g.L.h - 0.6);
    cy = Math.max(cy, this.gy(ox + dx * c.real * cp, oz + dz * c.real * cp) + 0.3);
    _a.set(ox + dx * c.real * cp, cy, oz + dz * c.real * cp); _b.set(ox, c.look.y, oz);
    if (boss) { _b.x += (boss.x - px) * T.camThreatWeight; _b.z += (boss.z - pz) * T.camThreatWeight; _b.y += clamp(boss.a.height - 2, 0, 4) * 0.3; }

    const shot = this.cineShot();
    if (!shot) { c.cineKey = null; if (g.mode === 'play') c.partner = null; }
    if (shot) {
      c.drift = c.cine?.key === shot.key ? c.drift + dt : 0;
      const a = shot.a + Math.sin(c.drift * 0.15) * 0.08, d = shot.d * (aspect < 1 && !shot.key.startsWith('tall') ? 1.3 : 1) * (1 - Math.min(0.12, c.drift * 0.012));
      const r = Math.min(d, Math.max(shot.d, this.reach(shot.tx, shot.tz, Math.sin(a), Math.cos(a), d)));
      _a.set(shot.tx + Math.sin(a) * r, Math.max(this.gy(shot.tx, shot.tz) + 0.4, Math.min(g.L.slope || this.world.def.sky ? 99 : g.L.h - 0.4, shot.ty + shot.h)), shot.tz + Math.cos(a) * r);
      _b.set(shot.tx, shot.ty, shot.tz);
      // leave room for the dialogue box
      if (g.mode === 'boxes') { if (aspect > 1) { const s = 0.75; _b.x += Math.cos(a) * s; _b.z -= Math.sin(a) * s; } else _b.y -= 0.7; }
      else if (g.mode !== 'play') _b.y -= r * 0.1;
      else _b.y -= r * (aspect < 1 ? 0.16 : 0.08);
      fov = aspect < 1 ? shot.fov + 22 : shot.fov;
      if (c.cine && c.cine.key !== shot.key && (c.pos.distanceTo(_a) > 5 || shot.key.startsWith('tall') || c.hold)) c.cut = true;
    }
    const changed = !!shot !== !!c.cine;
    if (changed) c.ease = 1;
    c.cine = shot;
    if (c.snap || c.cut) { c.pos.copy(_a); c.at.copy(_b); c.fov = fov; c.cut = false; c.ease = 0; }
    else {
      c.ease = Math.max(0, (c.ease || 0) - dt * 0.8);
      const kk = shot ? 3.5 : lerp(40, 4, c.ease);
      c.pos.lerp(_a, 1 - Math.exp(-kk * dt)); c.at.lerp(_b, 1 - Math.exp(-(shot ? 5 : kk) * dt)); c.fov = damp(c.fov || fov, fov, 4, dt);
    }
    c.snap = false;
    cam.position.copy(c.pos); cam.lookAt(c.at);
    this.flipK = damp(this.flipK, g.flip ? 1 : 0, 2.5, dt);
    if (this.flipK > 0.01) cam.rotateZ(this.flipK * (this.opts.shake > 0 ? 0.5 : 0.15) + Math.sin(this.time * 2) * 0.04 * this.flipK);
    c.kick = damp(c.kick, 0, 5, dt);
    const f = c.fov + (F.fovKick ? c.kick * T.camFovKickDeg : 0);
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    this.applyShake(dt);
  }
  applyShake(dt) {
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerS * dt);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 1e-4) {
      const t = this.time * 28, n = o => Math.sin(t + o) * 0.6 + Math.sin(t * 1.73 + o * 2.1) * 0.4;
      const cam = this.camera, r = T.shakeMaxDeg * Math.PI / 180 * s;
      cam.rotateX(n(1) * r); cam.rotateY(n(7) * r); cam.rotateZ(n(13) * r * 0.7);
      cam.position.x += n(3) * T.shakeMaxM * s * 0.5; cam.position.y += n(5) * T.shakeMaxM * s * 0.5;
    }
    this.camera.updateMatrixWorld();
  }
  grade(dt) {
    const g = this.g, p = g.p;
    this.hurt = Math.max(0, this.hurt - dt * 1.8); this.flashC.multiplyScalar(Math.exp(-5 * dt)); this.white = Math.max(0, this.white - dt * 0.6); this.fadeIn = Math.max(0, (this.fadeIn || 0) - dt * 2.5);
    const low = g.mode === 'play' && p.hp < p.max * 0.3 ? 0.35 + Math.sin(this.time * 5) * 0.1 : 0;
    this.hurtK = Math.max(this.hurt, low) * (0.3 + 0.7 * this.opts.flash);
    const P = this.stage.post?.params; if (!P) return;
    P.hurt = this.hurtK; P.fade = this.fadeIn;
    const wk = this.white * Math.max(0.25, this.opts.flash);
    P.flash.set(this.flashC.x + wk * 2, this.flashC.y + wk * 2, this.flashC.z + wk * 2);
    P.desat = damp(P.desat, g.mode === 'dead' ? 0.8 : g.slow > 0 ? 0.25 : 0, 5, dt);
    const cold = g.goal?.cold && !g.goal.done ? clamp(g.goal.t / g.goal.limit, 0, 1) : 0;
    const al = this.stage.alarm;
    P.tint.set(1 - cold * 0.25 + (g.favorT > 0 ? 0.06 : 0) + al * 0.1, 1 - cold * 0.05 - (p.debuffs?.taint ? -0.05 : 0) - al * 0.12, 1 + cold * 0.25 + this.flipK * 0.2 - al * 0.25);
    P.aberr = 0.0015 + this.hurt * 0.004 * this.opts.flash + this.flipK * 0.004;
    P.bars = damp(P.bars, this.cam.cine && g.mode === 'play' ? 0.09 : 0, 6, dt);
    P.dof = damp(P.dof, g.demo ? 0.45 : this.cam.cine && !this.cam.hold ? 0.6 : 0, 4, dt); if (P.dof < 0.01) P.dof = 0;
    P.far = this.override || this.ride ? 0 : 0.6; P.focus = g.demo ? Math.hypot(this.camera.position.x - p.x, this.camera.position.z - p.z) : this.camera.position.distanceTo(this.cam.at);
  }
  project(x, y, z, out) {
    _c.set(x, y, z).project(this.camera);
    out.x = (_c.x * 0.5 + 0.5) * this.stage.w; out.y = (-_c.y * 0.5 + 0.5) * this.stage.h;
    return _c.z < 1 && _c.z > -1;
  }
  render() { if (this.L) this.stage.render(); }
  dispose() { this.clear(); this.layer.removeFromParent(); this.marker.removeFromParent(); }
}
