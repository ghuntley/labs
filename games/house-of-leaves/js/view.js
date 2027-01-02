// Draws a Sim: world, people, foes, effects and the follow camera.
import { Renderer, probe } from './gfx/render.js';
import { loadProps, propMesh } from './gfx/props.js';
import { loadBody, makeFigure, trimBodies, LIB, BIKE, pedalAt, HELD } from './gfx/figure.js';
import { buildWorld, bakeField } from './gfx/world.js';
import { doorMeshes } from './gfx/vast.js';
import { albedoOf } from './gfx/dress.js';
import { peltOf } from './gfx/coats.js';
import { makeEnv, lensFor } from './gfx/looks.js';
import { m4, trs } from './gfx/gl.js';
import { CAST, parseLine } from './cast.js';
import { FOES, T } from './tuning.js';
import { bossDef } from './combat.js';
import { speakerOf } from './pieces.js';
import * as Stage from './stage.js';
import { BIOMES, STYLES } from './themes.js';
import { clamp, damp, lerp, turn, wrap, smooth, rng, dist } from './util.js';

const GRIP_R = [0, 0, -1, -1, 0, 0, 0, 1, 0], OFF_R = [-0.085, -0.03, 0];
const PACKR = [0.95, 0, 0, 0, 0.95, 0, 0, 0, 0.95];
const FOE_LOOK = {
  shade: { hunch: 0.2, prowl: [0.3, 0.55, 0.6], moves: ['slash', 'hook', 'cross'] },
  echo: { hunch: 0.05 },
  keeper: { heavy: true, hunch: 0.18, prowl: [0.35, 0.25, 0.85], moves: ['heavy'] },
  lurker: { hunch: 0.3, prowl: [0.5, 0.5, 0.45], moves: ['slash', 'slash2', 'cross'] },
  maw: { hunch: 0.05, prowl: [0.5, 0.3, 0.6], moves: ['heavy'] },
  hunter: { hunch: 0.08, stretch: [1.1, 1.05, 1.1], rifle: true },
  growl: { heavy: true, hunch: 0.35, prowl: [0.4, 0.45, 0.7], moves: ['heavy', 'slash', 'slash2'] },
  minotaur: { heavy: true, hunch: 0.15, prowl: [0.35, 0.3, 0.8], moves: ['heavy', 'hook', 'cross'] },
  colossus: { heavy: true, hunch: 0.1, prowl: [0.3, 0.2, 0.9], moves: ['heavy'] },
  brawler: { moves: ['cross', 'hook', 'jab'] },
};
const EYE = [0, 0, 0], FEET = ['toeL', 'toeR'];
function hide(g, seed = 0) { const c = g.def.cr, k = peltOf(g.def.name).col; g.dye = [k[0], k[1], k[2], c.smoke]; g.shade = [c.stone ? 3 : c.sleek ? 4 : 2, 0, 0, seed]; }
const POSE = { rain: 'cast', cross: 'cast', volley: 'cast', wave: 'slam', blink: 'cast' };
const GOAL = [1, 0.72, 0.35], PAGE = [0.45, 0.65, 1], DANGER = [1, 0.16, 0.1];

export function bodiesFor(scene) {
  const set = new Set(), add = id => { const c = CAST[id]; if (c?.body) set.add(c.body); };
  add(scene.who); (scene.with || []).forEach(add); (scene.cast || []).forEach(c => add(c[0]));
  const foes = f => { if (!f) return; for (const k of (typeof f === 'string' ? f.split(/\s+/).map(t => t.split('*')[0]) : f.flat())) if (FOES[k]?.body && k !== 'boss') set.add(FOES[k].body); };
  foes(scene.foes);
  for (const s of scene.steps) {
    foes(s.foes); foes(s.ambush); if (s.flee || s.sneak) foes(s.chaser || 'beast');
    if (s.bossName) { const B = bossDef(s.kind); set.add(s.look?.body || B.body); foes(B.minions); }
    if (s.type === 'beat') for (const l of [].concat(s.mid || [])) add(parseLine(l).id);
    for (const f of [].concat(s.after || [])) if (f.startsWith('become:')) add(f.slice(7));
    add(s.who); add(s.rider); add(s.npc); add(s.join); for (const i of s.items || []) add(i.npc); }
  return [...set];
}

export class View {
  constructor(canvas, tier) {
    const pr = probe(canvas); if (!pr) throw new Error('WebGL 2 unavailable');
    this.canvas = canvas; this.gpu = pr.gpu; this.R = new Renderer(canvas, pr.gl, tier);
    this.cam = { yaw: 0, pitch: 0.22, dist: T.camDistM, x: 0, y: 0, z: 0, fov: 1, idle: 9, cur: T.camDistM, eye: [0, 0, 0], at: [0, 0, 0] };
    this.opts = { shake: 1, flash: 1, sens: 1, invert: false, autoCam: true };
    this.parts = []; this.figs = new Map(); this.world = []; this.time = 0; this.trauma = 0; this.R2 = rng(99);
    this.flashA = 0; this.hurtA = 0; this.fade = 0; this.white = 0; this.warp = 0; this.dread = 0; this.marks = []; this.rings = []; this.override = null;
    this.M = Array.from({ length: 1024 }, m4); this.mi = 0;
  }
  async init() { await Promise.all([this.R.loadMaterials(), loadProps(this.R), this.R.loadSky('room')]); }
  preload(scene) { const e = makeEnv(scene.look || 'deep'); return Promise.all([this.R.loadSky(e.sky), ...bodiesFor(scene).map(b => loadBody(this.R, b))]); }
  need(body) { if (body && !LIB.bodies.has(body)) loadBody(this.R, body).catch(() => {}); }

  load(sim) {
    for (const w of this.world) this.R.free(w.g);
    this.sim = sim; const sc = sim.scene, L = sim.L;
    this.env = makeEnv(sc.look || 'deep', sc.env || {});
    const out = L.rooms.find(r => r.out); this.biome = out && BIOMES[out.biome];
    this.weather = sc.weather ?? this.env.weather ?? this.biome?.weather ?? (this.env.deep ? 'ash' : null);
    this.world = buildWorld(this.R, L, this.env, Stage.busySpots(sim));
    const V = this.vast = this.world.vast;
    if (V.env) { Object.assign(this.env, { abyss: [...V.env.abyss], deepCol: V.env.deepCol, vast: [...V.env.vast] }); this.env.fog[0] = sc.env?.fog ? this.env.fog[0] : V.env.fog; this.env.ambIn = this.env.ambIn.map(v => v * (V.env.amb ?? 1)); this.env.vol[0] *= 0.4; this.env.vol[2] *= 0.6; }
    this.slam = null; this.deepen = 0; this.reveal = 0;
    if (V.doors.length) this.doorM ||= doorMeshes(this.R);
    this.base = { exposure: this.env.exposure, ambIn: [...this.env.ambIn], fog: this.env.fog[0] };
    this.field = bakeField(L, this.env, this.R.q.lite ? 1 : 0.5); this.R.setField(this.field); this.inner = null; this.within = false;
    this.env.groundCol = this.world.groundCol; this.env.worn = this.world.worn; this.bounce = null; this.lens = null;
    this.lampsOn = L.lights.filter(l => !l.night || this.env.night || this.env.dusk);
    this.figs.clear();
    if (sc.steps.length) { const want = new Set(bodiesFor(sc)); for (const b of want) LIB.used.set(b, ++LIB.clock); trimBodies(this.R, want, this.R.q.lite ? 12 : 20); }
    this.parts = []; this.marks = []; this.rings = []; this.bolts = [];
    this.trauma = this.flashA = this.hurtA = this.warp = this.white = this.dread = 0; this.darkK = sim.dark ? 0.15 : 1; this.quakeT = 0; this.blaze = this.strobe = null; this.fireworks = 0;
    this.falls = []; this.dir = null; this.gaze = null; this.climbY = 0; this.pov = false;
    Stage.settle(sim);
    this.snapCam();
  }
  snapCam() { const p = this.sim.p, c = this.cam; c.yaw = p.yaw; c.pitch = 0.2; c.x = p.x; c.y = p.y; c.z = p.z; c.cur = 2; this.torchYaw = p.yaw; this.torchK = 1; this.lowCam = undefined; }
  mat() { return this.M[this.mi++ & 1023]; }

  // ---------------------------------------------------------------- figures
  fig(key, who, extra) {
    let f = this.figs.get(key);
    if (f && f.who === who) return f;
    const C = CAST[who] || extra; if (!C?.body) return null;
    f = makeFigure(C.body, { dye: C.dye, wag: C.wag, rifle: false, seed: this.figs.size, ...(FOE_LOOK[C.body] && C.glow ? { hunch: 0.15 } : {}), ...(extra || {}) });
    if (!f) { this.need(C.body); return null; }
    f.who = who; f.C = C; f.held = [m4(), m4(), m4(), m4()]; this.figs.set(key, f); return f;
  }
  person(key, e, dt, o = {}) {
    const C = CAST[e.who]; if (!C) return null;
    if (C.prop) { this.R.draw(propMesh(this.R, C.prop, C.tint), trs(this.mat(), e.x, e.y + (e.speed > 0.5 ? Math.abs(Math.sin(this.time * 12)) * 0.08 : 0), e.z, e.yaw, 1.3)); return null; }
    const f = this.fig(key, e.who); if (!f) return null;
    const M = o.hero ? this.sim.mods : {};
    let st = e.st, y = e.y;
    const free = st === 'move';
    if (M.ride && st !== 'down' && st !== 'getup' && st !== 'aim') st = 'ride'; else if (M.crawl && free && this.sim.crawling) st = 'crawl'; else if (M.float) { st = 'float'; y += 0.6 + Math.sin(this.time) * 0.2; }
    const armed = o.armed && !C.kid && !e.carry;
    let x = e.x, z = e.z, yaw = e.yaw;
    const carry = e.carry ? (e.carry.npc ? (CAST[e.carry.npc.who].kid ? 'child' : 'body') : 'box') : null;
    if (e.carried) {
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), H = C.kid ? HELD.child : HELD.body, bob = this.figs.get('hero')?.bob || 0;
      x += fz * H[0] + fx * H[2]; z += -fx * H[0] + fz * H[2]; y += bob; yaw += C.kid ? Math.PI : Math.PI / 2;
    }
    if (e.bed && st === 'lie') { x = e.bed.x; y = e.bed.y; z = e.bed.z; yaw = e.bed.yaw; st = 'supine'; }
    if (e.perch && st === 'sit') { y = e.perch.y; if (e.tend) st = 'tend'; }
    const work = st === 'use' && e.work ? e.work : null, ws = work && this.sim.steps[e.using.step];
    if (o.hero) y += this.climbY;
    // on a stair the uphill foot would sink, so stand a little proud of the slope
    if (this.sim.L.spiral && free && !e.carried) { const S = this.sim.L.spiral, t = S.tOf(x, z); if (t > 0.01 && t < 0.99 && Math.hypot(x - S.cx, z - S.cz) < S.RO) y += 0.04 + Math.min(0.06, (e.speed || 0) * 0.012); }
    const torch = o.torch && !carry && !work && st !== 'aim' && !M.ride;
    f.update(dt, { x, y, z, yaw, speed: e.speed, st, stT: e.stT, act: e.act, scale: C.s || 1, chair: C.chair, combat: armed && o.combat && !C.beast, torch: torch && !C.chair && !C.beast,
      idle: o.talking ? 'talk' : undefined, mood: o.talking ? o.mood || 'tell' : null, drift: !!M.float, look: o.look || 0, slow: !o.hero,
      low: !!e.using && !e.using.npc && !e.using.on && (e.using.top ?? e.using.y) - e.using.y < 0.75, carry, small: !!C.kid, sneak: o.sneak, work, kick: work ? Math.max(0, 1 - e.useT / 0.55) : 0, beats: ws ? ws.n : 0 });
    f.tint[3] = o.alpha ?? 1; f.noSpot = !!o.hero; f.shade[3] = o.hero ? 0 : 1;
    if (o.hero) { const h = this.hurtA * 0.5; f.tint[0] = h; f.tint[1] = 0; f.tint[2] = 0; }
    if (o.rim) { f.rim[0] = o.rim[0]; f.rim[1] = o.rim[1]; f.rim[2] = o.rim[2]; f.rim[3] = o.rim[3]; } else f.rim[3] = 0;
    if (f.def.cr) {
      hide(f); f.rim = C.glow ? [...C.glow, 0.5] : [0.5, 0.6, 0.3, 0.05]; f.shade[2] = C.glow ? 0.2 : 0;
      if (C.hide) { const k = C.hide[0] / f.def.cr.hide[0]; for (let i = 0; i < 3; i++) f.dye[i] *= k; if (!f.pelt && f.gpu) { f.pelt = f.gpu.pelt.slice(); for (let i = 8; i < 11; i++) f.pelt[i] *= k; } }
      if (f.tint[3] > 0.6) for (const e of f.def.meta.eyes) { f.on(f.def.quad ? 3 : 5, e, EYE); const c = C.glow || [0.8, 0.9, 0.3]; this.R.sprite(EYE[0], EYE[1], EYE[2], e[3] * (C.s || 1) * 2.5, c[0] * 4, c[1] * 4, c[2] * 4, 1, 0); }
    }
    this.R.drawSkin(f);
    // each foot presses its own small shadow into the floor
    if (!f.def.quad && !f.def.cr && !o.hidden && !this.sim.L.void && !M.float && f.tint[3] > 0.5 && (st === 'move' || st === 'use' || st === 'crouch')) for (const n of FEET) {
      const j = f.joint(n, EYE), lift = clamp(1 - (j[1] - e.y - 0.08) / 0.3, 0, 1);
      if (lift > 0) this.R.sprite(j[0], e.y + 0.025, j[2], 1, 0, 0, 0, 0.5 * lift, 6, 0, 0, 0, 2, 0.17, 0.17);
    }
    const R = this.R, opt = f.tint[3] < 1 ? { tint: [0, 0, 0, f.tint[3]] } : null;
    if (C.chair) R.draw(propMesh(R, 'wheelchair'), trs(f.held[3], e.x, e.y, e.z, e.yaw), opt);
    if (M.ride) {
      R.draw(propMesh(R, 'bike'), trs(f.held[3], e.x, e.y, e.z, e.yaw), opt);
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), a = f.crank ?? 0.6, put = (name, q, tilt) => R.draw(propMesh(R, name), trs(this.mat(), e.x + fz * q[0] + fx * q[2], e.y + q[1], e.z - fx * q[0] + fz * q[2], e.yaw, 1, 1, 1, tilt), opt);
      put('h_crank', BIKE.axle, a); put('h_pedal', pedalAt(a, 1), 0.15); put('h_pedal', pedalAt(a, -1), 0.15);
    }
    if (!C.beast && st !== 'down' && st !== 'dead' && st !== 'lie' && st !== 'carried' && !o.hidden) {
      const deep = this.env.deep;
      if (work === 'knock' && !C.chair && ws.wall !== 'bare') R.draw(propMesh(R, 'h_hammer'), f.attach('handR', OFF_R, GRIP_R, f.held[0]), opt);
      else if (armed && C.tool && !work && st !== 'aim' && (o.combat || (deep && o.hero)) && !M.ride && !M.float && !M.crawl && !C.chair) R.draw(propMesh(R, deep || !C.cam ? C.tool : 'h_stick'), f.attach('handR', OFF_R, GRIP_R, f.held[0]), opt);
      if (torch && !C.chair) {
        const h = f.joint('handL'), candle = this.sim.mods.candle;
        if (candle) R.draw(propMesh(R, 'h_candle'), trs(f.held[1], h[0], h[1], h[2] , e.yaw), opt);
        else R.draw(propMesh(R, 'h_torch'), trs(f.held[1], h[0], h[1] + (st === 'crawl' ? 0.04 : -0.02), h[2], o.aimYaw ?? e.yaw, 1, 1, 1, Math.PI / 2 + 0.1), opt);
      }
      if (st === 'flash' && C.cam) { const h = f.joint('handR'); R.draw(propMesh(R, 'h_cam'), trs(f.held[2], h[0], h[1] + 0.05, h[2], e.yaw, 1.3)); }
      if (st === 'aim' && !this.sim.framing?.o.shadow) { const a = f.joint('handR'), b = f.joint('handL'); R.draw(propMesh(R, 'h_cam'), trs(f.held[1], (a[0] + b[0]) / 2 + Math.sin(e.yaw) * 0.08, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + Math.cos(e.yaw) * 0.08, e.yaw, 1.3)); }
      if (C.pack && deep && !M.float) R.draw(propMesh(R, 'h_pack', C.pack), f.attach('chest2', [0, -0.14, -0.02], PACKR, f.held[2]), opt);
    }
    return f;
  }
  foe(f, dt) {
    const D = f.D, R = this.R, rim = f.look?.rim || D.rim, t = this.time;
    const born = f.st === 'spawn' ? 1 - smooth(f.stT / (T.spawnSec + (f.delay || 0))) : f.dead ? smooth(f.stT / 1.0) : 0;
    const wind = f.st === 'wind' ? f.stT / f.wind : 0, hit = f.flashT > 0 ? Math.min(1, 0.35 + f.flashT / (T.hitFlashMs / 1000)) : 0;
    if (!D.body) { // wisp
      const y = f.y + 1.3 + Math.sin(t * 3 + f.uid) * 0.2, k = 1 - born, s = 0.5 + wind * 0.3;
      R.sprite(f.x, y, f.z, 0.45 * k + 0.01, 0.01, 0.01, 0.02, 0.9 * k, 1, 0, t, f.uid * 0.1);
      R.sprite(f.x, y, f.z, s * 1.3, rim[0] * 1.2, rim[1] * 1.2, rim[2] * 1.2, 0.4 * k + hit * 0.5, 0);
      R.sprite(f.x, y, f.z, 0.25, 3 + wind * 4, 2.5, 4, k, 11, 1, t * 2);
      if (Math.random() < dt * 20 * k) this.puff(f.x, y, f.z, 0, 0.3, 0, 0.6, 0.25, [0.02, 0.02, 0.03], 0.5);
      return;
    }
    const key = 'f' + f.uid; let g = this.figs.get(key);
    const body = f.look?.body || D.body;
    if (!g) { g = makeFigure(body, { ...(f.look?.plain ? {} : FOE_LOOK[body] || FOE_LOOK[f.k] || {}), ...(f.look?.fig || {}), seed: f.uid }); if (!g) { this.need(body); return; } g.held = [m4(), m4()]; this.figs.set(key, g); }
    const cr = g.def.cr, room = this.sim.L.roomAt(f.hx, f.hz), full = f.look?.scale || D.scale || 1, sc = room && !room.out && !room.open && full > 1 ? Math.max(1, Math.min(full, (room.h - 0.3) / (g.def.meta.top || 1.8))) : full;
    const veil = D.veiled && f.exposed <= 0 && f.st !== 'wind' ? 0.35 : 1;
    const st = f.st === 'spawn' || f.st === 'idle' || (f.st === 'rec' && !g.L?.heavy) ? 'move' : f.st;
    const hover = f.k === 'echo' ? 0.3 + Math.sin(t * 2 + f.uid) * 0.1 : 0;
    g.update(dt, { x: f.x, y: f.y + hover, z: f.z, yaw: f.yaw, speed: f.speed, st: f.k === 'echo' && st === 'move' ? 'float' : st, stT: f.stT, wind: f.wind, mode: POSE[f.mode] || f.mode, scale: sc, combat: !f.watch || f.speed < 0.1 });
    if (hit) g.flinch = 1;
    const human = D.human || f.look?.human;
    const glow = 0.7 + wind * 0.8 + (f.exposed > 0 ? 0.2 : 0);
    const rc = f.exposed > 0 ? [1, 0.6, 0.25] : wind > 0 ? [lerp(rim[0], 1, wind), lerp(rim[1], 0.25, wind), lerp(rim[2], 0.15, wind)] : rim;
    if (human) { g.shade[0] = 0; g.shade[3] = 1; g.tint[0] = hit * 0.22 + wind * 0.1; g.tint[1] = hit * 0.16; g.tint[2] = hit * 0.12; g.tint[3] = 1 - born; g.rim = [rc[0], rc[1], rc[2], wind * 1.5 + (f.exposed > 0 ? 0.8 : 0)]; if (f.look?.dye || D.human) g.dye = f.look?.dye || [0.35, 0.3, 0.3, 0.7]; }
    else {
      if (cr) hide(g, f.uid * 0.37); else { g.shade[0] = 1; g.shade[3] = f.uid * 0.37; }
      g.shade[1] = Math.max(born, (1 - veil) * 0.6); g.shade[2] = (f.exposed > 0 ? 1.1 : 0.3) + wind * 0.8 + (f.phase ? 0.7 : 0);
      g.rim = [rc[0], rc[1], rc[2], glow * (this.env.dark ? 0.8 : 0.5)]; g.tint[0] = g.tint[1] = g.tint[2] = hit * 0.06; g.noShadow = veil < 1;
    }
    // a foe between the lens and the hero thins out
    const seen = this.override ? 1 : this.veil(f, sc); g.tint[3] = human ? Math.min(g.tint[3], seen) : seen;
    R.drawSkin(g);
    if (born < 0.8) {
      const top = (g.def.meta.top || 1.8) * sc;
      if (!human) {
        if (cr) for (const e of g.def.meta.eyes) { g.on(g.def.quad ? 3 : 5, e, EYE); const z = e[3] * sc * (g.def.quad ? 1.8 : 2.6) + wind * 0.04 * sc; R.sprite(EYE[0], EYE[1], EYE[2], z, rc[0] * 6 + 2, rc[1] * 6 + 1, rc[2] * 6 + 1, 1 - born, 0); }
        else { const hp = g.def.quad ? g.at(3) : g.joint('head'), fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), e = 0.035 * sc, up = 0.1 * sc, fw = 0.11 * sc; for (const s of [-1, 1]) R.sprite(hp[0] + fx * fw + fz * e * s, hp[1] + up, hp[2] + fz * fw - fx * e * s, 0.05 * sc + wind * 0.04, rc[0] * 6 + 2, rc[1] * 6 + 1, rc[2] * 6 + 1, 1 - born, 0); }
      }
      if (f.k === 'hunter') { const h = g.joint('handR'); R.draw(propMesh(R, 'h_rifle'), trs(g.held[1], h[0], h[1], h[2], f.yaw, 1, 1, 1, f.st === 'wind' || f.st === 'act' ? 0 : 0.5)); }
      if (f.look?.tool && !g.def.quad) R.draw(propMesh(R, f.look.tool), g.attach('handR', OFF_R, GRIP_R, g.held[1]));
      if (D.boss && this.env.dark) R.lamp(f.x + Math.sin(f.yaw + 0.6) * 3.5, f.y + top * 1.1, f.z + Math.cos(f.yaw + 0.6) * 3.5, 10, rc[0] * 0.9 + 0.15, rc[1] * 0.9 + 0.15, rc[2] * 0.9 + 0.15, 0);
      if (!human && Math.random() < dt * 16 * (cr ? cr.smoke : 1) * R.q.parts * sc) this.puff(f.x + (Math.random() - 0.5) * f.r * 1.5, f.y + Math.random() * top, f.z + (Math.random() - 0.5) * f.r * 1.5, 0, 0.5, 0, 1.1, 0.35 * sc, [0.015, 0.015, 0.02], this.env.dark ? 0.45 : 0.2);
      if (!this.sim.L.void) R.sprite(f.x, f.y + 0.03, f.z, 1, 0, 0, 0, 0.5 * (1 - born), 6, 0, 0, 0, 2, f.r * 1.6, f.r * 1.6);
    }
  }

  // A carried light, kept off nearby walls so that it does not burn them white.
  glowAt(x, y, z, r, cr, cg, cb, occ = 1) {
    const L = this.sim.L, room = L.roomAt(x, z);
    if (room && !room.out && !room.open) {
      const gap = (dx, dz) => L.ray(x, z, dx, dz, 1.6), a = gap(1, 0), b = gap(-1, 0), c = gap(0, 1), d = gap(0, -1);
      x += (a - b) / 2; z += (c - d) / 2; y = Math.min(y, room.y + room.h - 0.6);
      const k = 0.55 + 0.45 * clamp(Math.min(a + b, c + d) / 3.2 - 0.3, 0, 1); cr *= k; cg *= k; cb *= k;
    }
    this.R.lamp(x, y, z, r, cr, cg, cb, occ);
  }
  veil(f, sc) {
    const e = this.cam.eye, p = this.sim.p, dx = p.x - e[0], dz = p.z - e[2], l = Math.hypot(dx, dz) || 1;
    const t = ((f.x - e[0]) * dx + (f.z - e[2]) * dz) / (l * l); if (t > 0.9) return 1;
    const off = Math.hypot(f.x - e[0] - dx * Math.max(0, t), f.z - e[2] - dz * Math.max(0, t));
    return clamp(0.3 + (off - (f.r || 0.3) * 0.8) / (0.6 * sc), 0.3, 1);
  }

  // ---------------------------------------------------------------- particles
  add(o) { if (this.parts.length < 700 * this.R.q.parts + 60) this.parts.push(o); }
  puff(x, y, z, vx, vy, vz, life, s, c, a = 0.5) { this.add({ x, y, z, vx, vy, vz, life, max: life, s, grow: 1.8, c, a, shape: 1, add: 0, drag: 1.5, seed: Math.random() * 9, rot: Math.random() * 6 }); }
  sparks(x, y, z, n, c, sp = 6, dir = null, life = 0.4) {
    n = Math.ceil(n * this.R.q.parts);
    for (let i = 0; i < n; i++) {
      let vx = Math.random() * 2 - 1, vy = Math.random() * 1.4 - 0.3, vz = Math.random() * 2 - 1;
      if (dir) { vx = vx * 0.6 + dir[0]; vz = vz * 0.6 + dir[1]; }
      const k = sp * (0.4 + Math.random() * 0.8);
      this.add({ x, y, z, vx: vx * k, vy: vy * k, vz: vz * k, life: life * (0.5 + Math.random()), max: life, s: 0.025, c, a: 1, shape: 2, add: 1, drag: 3, g: 6 });
    }
  }
  smoke(x, y, z, n, c = [0.02, 0.02, 0.025], s = 0.5, sp = 1.5) { const lit = !this.env?.dark; n = Math.ceil(n * this.R.q.parts * (lit ? 0.6 : 1)); for (let i = 0; i < n; i++) this.puff(x, y, z, (Math.random() - 0.5) * sp * 2, Math.random() * sp, (Math.random() - 0.5) * sp * 2, 0.7 + Math.random() * 0.7, s * (0.6 + Math.random() * 0.8), c, lit ? 0.28 : 0.55); }
  ring(x, y, z, r0, r1, life, c, w = 0.08) { this.rings.push({ x, y: y + 0.06, z, r0, r1, t: 0, life, c, w }); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  handle(sim, events) {
    const p = sim.p;
    for (const e of events) switch (e.type) {
      case 'strike': {
        if (e.n === 4) { this.ring(e.x, e.y + 1, e.z, 0.5, 3.4, 0.3, [0.6, 0.9, 1.6], 0.12); this.ring(e.x, e.y, e.z, 0.5, 3.6, 0.4, [0.5, 0.8, 1.4]); for (const r of [0, 2.1, 4.2]) this.add({ x: e.x, y: e.y + 1.1, z: e.z, vx: 0, vy: 0, vz: 0, life: 0.25, max: 0.25, s: 2.6, c: [1.2, 1.8, 3], a: 0.6, shape: 10, add: 1, flat: true, rot: r + e.yaw, slash: true }); break; }
        const c = e.n >= 2 ? [2.4, 1.8, 1.1] : [1.6, 1.5, 1.4]; this.add({ x: e.x + Math.sin(e.yaw) * 0.5, y: e.y + 1.15, z: e.z + Math.cos(e.yaw) * 0.5, vx: 0, vy: 0, vz: 0, life: 0.16, max: 0.16, s: e.n >= 2 ? 2.1 : 1.7, c, a: 0.4, shape: 10, add: 1, flat: true, rot: Math.PI / 2 - e.yaw + (e.n === 1 ? 0.3 : -0.3), slash: true }); break; }
      case 'hit': { const f = e.f, y = f.y + (f.D.low ? 0.6 : 1.2) * (f.look?.scale || f.D.scale || 1), a = Math.atan2(f.x - p.x, f.z - p.z);
        this.sparks(f.x, y, f.z, e.ally ? 4 : e.heavy ? 16 : 9, e.weak ? [1.5, 1.5, 1.8] : e.light ? [3, 3, 4] : [4, 2.6, 1.4], e.heavy ? 8 : 5, [Math.sin(a), Math.cos(a)]);
        if (!f.D.human) this.smoke(f.x, y, f.z, e.ally ? 1 : 3);
        if (e.riposte) { this.sparks(f.x, y, f.z, 24, [1.5, 2.5, 5], 9, null, 0.6); this.flash(0.15, [0.5, 0.7, 1]); }
        if (!e.ally) this.shake(e.heavy ? 0.3 : 0.14); break; }
      case 'kill': { const f = e.f, s = f.D.scale || 1; this.smoke(f.x, f.y + 1, f.z, 14 * s, undefined, 0.6 * s, 2.2); this.sparks(f.x, f.y + 1.1, f.z, 22 * s, f.D.rim.map(v => v * 4), 7, null, 0.7); this.ring(f.x, f.y, f.z, 0.3, 2.5 * s, 0.4, f.D.rim); this.shake(f.D.boss ? 1 : 0.25);
        this.marks.push({ x: f.x, y: f.y, z: f.z, r: 0.9 * s, rot: Math.random() * 6 }); if (this.marks.length > 40) this.marks.shift(); if (f.D.boss) this.flash(0.5, [1, 0.8, 0.6]); break; }
      case 'burst': this.ring(e.x, e.y, e.z, 0.5, 4, 0.35, [1, 0.6, 0.2]); this.sparks(e.x, e.y + 1, e.z, 20, [4, 2, 0.6], 8); break;
      case 'hurt': this.hurtA = 1; this.shake(0.45); break;
      case 'down': this.shake(0.6); this.hurtA = 1; break;
      case 'perfect': this.ring(p.x, p.y, p.z, 0.4, 2.5, 0.35, [0.3, 0.5, 0.7], 0.05); this.flash(0.12, [0.5, 0.7, 1]); break;
      case 'dodge': for (let i = 0; i < 4; i++) this.puff(p.x, p.y + 0.15, p.z, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, 0.5, 0.3, [0.3, 0.28, 0.26], 0.25); break;
      case 'flash': { const lit = !this.env.dark, r = sim.L.roomAt(e.x, e.z), close = r && !r.out && !r.open && r.h < 8; this.flash(lit ? 0.14 : 0.3, [0.85, 0.92, 1]); this.strobe = { x: e.x + Math.sin(e.yaw) * 1.5, y: e.y + 1.6, z: e.z + Math.cos(e.yaw) * 1.5, t: 0.25, k: lit ? 0.3 : close ? 0.5 : this.vast?.env ? 0.45 : 1 }; this.ring(e.x, e.y, e.z, 0.5, e.reach * 0.6, 0.3, [0.8, 0.9, 1], 0.05); break; }
      case 'call': { const k = this.env.dark ? 0.6 : 0.25; this.ring(e.x, e.y, e.z, 0.5, 12, 0.9, [0.3 * k, 0.55 * k, k], 0.04); this.ring(e.x, e.y, e.z, 0.3, 7, 0.7, [0.3 * k, 0.55 * k, k], 0.05); break; }
      case 'arc': this.bolts.push({ a: [e.a.x, e.a.y + 1.2, e.a.z], b: [e.b.x, e.b.y + 1.2, e.b.z], t: 0.2, c: [2, 2.5, 4] }); break;
      case 'foeAct': { const t = e.tele, f = e.f;
        if (f.mode === 'wave') { this.smoke(f.x, f.y + 0.3, f.z, 14, [0.12, 0.11, 0.1], 1, 6); this.shake(0.6); }
        if (f.mode === 'volley') this.sparks(f.x, f.y + 1.4, f.z, 14, f.D.rim.map(v => v * 4), 6, [Math.sin(f.yaw), Math.cos(f.yaw)]);
        if (f.mode === 'slam' || f.mode === 'pull') { this.ring(t.x, f.y, t.z, 0.5, t.r, 0.4, DANGER, 0.15); this.smoke(t.x, f.y + 0.3, t.z, 12, [0.12, 0.11, 0.1], 0.8, 4); this.shake(f.D.boss ? 0.6 : 0.35); }
        if (f.mode === 'shoot') { const dx = Math.sin(t.yaw), dz = Math.cos(t.yaw); this.bolts.push({ a: [t.x + dx, f.y + 1.4, t.z + dz], b: [t.x + dx * t.len, f.y + 1.3, t.z + dz * t.len], t: 0.12, c: [5, 2, 1] }); this.sparks(t.x + dx, f.y + 1.4, t.z + dz, 10, [5, 2.5, 1], 5, [dx, dz]); }
        if (f.mode === 'melee') this.smoke(t.x, f.y + 1, t.z, 3); break; }
      case 'quake': if (e.lane) { const l = e.lane, dx = Math.sin(l.yaw), dz = Math.cos(l.yaw); this.bolts.push({ a: [l.x - dx * 13, l.y + 0.4, l.z - dz * 13], b: [l.x + dx * 13, l.y + 0.4, l.z + dz * 13], t: 0.25, c: [5, 1, 0.5], w: 0.8 }); for (let i = -3; i <= 3; i++) this.sparks(l.x + dx * i * 3, l.y + 0.2, l.z + dz * i * 3, 5, [4, 0.8, 0.4], 6); this.shake(0.25); break; }
        this.ring(e.x, e.y, e.z, 0.3, e.r, 0.35, DANGER, 0.2); this.smoke(e.x, e.y + 0.5, e.z, 8, [0.05, 0.03, 0.03], 0.9, 3); this.sparks(e.x, e.y + 0.2, e.z, 10, [4, 0.8, 0.4], 6); this.shake(0.2); break;
      case 'spawn': this.smoke(e.f.x, e.f.y + 0.8, e.f.z, 8, undefined, 0.6); break;
      case 'used': if (e.o.glazed) { const G = e.o.glazed; for (let i = 0; i < 6; i++) { const u = (i / 5 - 0.5) * 1.5; this.sparks(G.x + G.nz * u, G.y + 1.2 + (i % 3) * 0.4, G.z - G.nx * u, 10, [1.6, 2, 2.6], 4, [G.nx, G.nz], 0.8); } this.shake(0.4); break; }
        if (!e.o.npc && !e.o.frame) { this.sparks(e.o.x, e.o.y + 1, e.o.z, 12, [3, 2.2, 1.2], 3, null, 0.6); this.ring(e.o.x, e.o.y, e.o.z, 0.3, 1.6, 0.5, GOAL); } break;
      case 'knock': if (e.o.glazed) { const G = e.o.glazed; this.sparks(G.x, G.y + 1.5, G.z, 14, [1.6, 2, 2.6], 3, [G.nx, G.nz], 0.6); this.shake(0.3); break; }
        this.sparks(e.o.x, e.o.y + 1.2, e.o.z, 10, [2, 1.8, 1.5], 5); this.smoke(e.o.x, e.o.y + 1, e.o.z, 4, [0.2, 0.2, 0.2]); this.shake(0.3); break;
      case 'page': this.sparks(e.o.x, e.o.y + 1.2, e.o.z, 14, [1, 1.6, 4], 3, null, 0.7); break;
      case 'pickup': case 'give': this.ring(p.x, p.y, p.z, 0.3, 1.5, 0.5, [0.5, 1, 0.6]); break;
      case 'ward': case 'respawn': this.ring(p.x, p.y, p.z, 0.5, 5, 0.6, [1, 0.9, 0.7]); if (e.type === 'respawn' && !e.here) this.snapCam(); break;
      case 'warp': this.snapCam(); this.fade = 1; break;
      case 'phase': this.shake(0.8); this.flash(0.3, [1, 0.2, 0.1]); break;
      case 'peerfx': if (e.k === 1) { this.strobe = { x: e.x, y: sim.L.floor(e.x, e.z) + 1.6, z: e.z, t: 0.2 }; } else if (e.k === 2) this.ring(e.x, sim.L.floor(e.x, e.z), e.z, 0.5, 12, 0.9, [0.3, 0.8, 1], 0.04); else if (e.k === 4) this.ring(e.x, sim.L.floor(e.x, e.z), e.z, 0.5, 4, 1, [1, 0.8, 0.3], 0.1); break;
      case 'fx': this.effect(e.fx, sim); break;
      default: Stage.pieceEvent(this, sim, e);
    }
  }
  flash(a, c) { this.flashA = Math.max(this.flashA, a); this.env.flashCol = c; }
  effect(fx, sim) {
    const p = sim.p, k = fx.split(':')[0];
    if (k === 'doors') this.slam = { t: 0, x: p.x, z: p.z };
    if (Stage.pieceFx(this, sim, k)) return;
    if (k === 'growl') { this.shake(0.35); this.dread = 1; }
    else if (k === 'roar') { this.shake(0.8); this.dread = 1; this.ring(p.x, p.y, p.z, 14, 1, 0.8, DANGER, 0.1); }
    else if (k === 'quake' || k === 'shift') { this.quakeT = 2; this.shake(0.7); if (k === 'shift') this.warp = 1; for (let i = 0; i < 20; i++) this.puff(p.x + (Math.random() - 0.5) * 10, p.y + 3, p.z + (Math.random() - 0.5) * 10, 0, -1.5, 0, 1.5, 0.5, [0.15, 0.14, 0.13], 0.4); }
    else if (k === 'white') this.white = 1;
    else if (k === 'black') this.fade = 1;
    else if (k === 'thunder') { this.flash(0.6, [0.7, 0.8, 1]); this.shake(0.3); }
    else if (k === 'red') this.flash(0.4, [1, 0.1, 0.05]);
    else if (k === 'fireworks') this.fireworks = 8;
    else if (k === 'burn') { for (let i = 0; i < 30; i++) this.sparks(p.x + Math.sin(p.yaw), p.y + 1, p.z + Math.cos(p.yaw), 1, [4, 1.6, 0.4], 3, null, 1.2); this.blaze = { x: p.x + Math.sin(p.yaw) * 1.2, y: p.y, z: p.z + Math.cos(p.yaw) * 1.2, t: 6 }; }
  }

  // ---------------------------------------------------------------- camera
  look(dx, dy) { const c = this.cam, s = T.camSens * this.opts.sens; c.yaw -= dx * s; c.pitch = clamp(c.pitch + dy * s * (this.opts.invert ? -1 : 1), -0.35, 1.1); if (dx || dy) c.idle = 0; }
  updateCam(sim, dt, rdt) {
    const c = this.cam, p = sim.p, L = sim.L;
    c.idle += rdt;
    const k = 1 - Math.exp(-T.camFollow * rdt);
    if (Math.hypot(p.x - c.x, p.z - c.z) > 8) { c.x = p.x; c.z = p.z; c.y = p.y; }
    c.x += (p.x - c.x) * k; c.z += (p.z - c.z) * k; c.y = damp(c.y, p.y + this.climbY, 8, rdt);
    if (!L.void && !L.spiral && L.at(c.x, c.z) < 0 && L.at(p.x, p.z) >= 0) { c.x = p.x; c.z = p.z; }
    const combat = sim.combat;
    // glance after something worth watching
    if (this.gaze) { const G = this.gaze; G.t -= rdt; if (G.t <= 0 || c.idle < 0.2) this.gaze = null; else if (this.opts.autoCam) { c.yaw = turn(c.yaw, Math.atan2(G.x - p.x, G.z - p.z), 3, rdt); c.pitch = damp(c.pitch, 0.75, 2.5, rdt); } }
    if (p.work && this.opts.autoCam && c.idle > 1) { c.yaw = turn(c.yaw, p.yaw + (p.work === 'haul' ? 1.1 : 0.7), 2, rdt); if (p.work === 'haul') c.pitch = damp(c.pitch, -0.12, 1.5, rdt); }
    // at the lip of the shaft, look down into it
    const S = L.spiral, lip = S && S.startK === 'hall' && !S.up && p.y > S.y0 - 1 && Math.hypot(p.x - S.cx, p.z - S.cz) > S.RO;
    if (lip && this.opts.autoCam && c.idle > 1.5 && !combat) c.pitch = damp(c.pitch, 0.42, 1.2, rdt);
    else if (S && c.lip && this.opts.autoCam && c.idle > 1.5) c.pitch = damp(c.pitch, 0.2, 1.2, rdt);
    if (lip) c.lip = true; else if (c.pitch < 0.24) c.lip = false;
    if (this.opts.autoCam && c.idle > 1.2 && p.speed > 2 && p.st === 'move') { const d = wrap(p.yaw - c.yaw); if (Math.abs(d) < 2.2) c.yaw += d * (1 - Math.exp(-T.camAutoTurn * (this.autoK ?? 0.5) * rdt)); }
    const room = L.roomAt(p.x, p.z), tight = room && !room.out && !room.open;
    let want = T.camDistM + (combat ? T.camCombatPullM : 0) + (sim.bossFoe ? 2 : 0) + (sim.mods.ride ? 1.5 : 0) + (sim.mods.float ? 1 : 0);
    if (tight) want = Math.min(want, room.h < 3.6 ? 3.8 : 5.5);
    if (CAST[p.who]?.kid) want *= 0.85;
    const big = !!CAST[p.who]?.glow; if (big) want += 1.6;
    if (lip) want += 1.5;
    if (p.work) want = p.work === 'haul' ? 5.5 : Math.min(want, 3.4);
    c.dist = damp(c.dist, want, 2.5, rdt);
    const h = (CAST[p.who]?.kid ? 1.25 : CAST[p.who]?.chair ? 1.35 : CAST[p.who]?.beast ? 1.0 : T.camHeightM) + (sim.mods.float ? 0.6 : 0) - (sim.mods.crawl ? (this.lowCam = damp(this.lowCam ?? 0.8, sim.crawling ? 0.8 : 0, 2, rdt)) : 0) + (big ? 0.35 : 0);
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), ty = c.y + h;
    const H = L.house, air = this.vast?.air, open = L.void || (room && room.out && !H);
    // how far the boom reaches before it meets a wall or ceiling
    const inside = (x, y, z) => {
      if (air) return air(x, y, z);
      const r = L.roomAt(x, z);
      if (H) {
        if (x > H.x0 - 0.1 && x < H.x1 + 0.1 && z > H.z0 - 0.1 && z < H.z1 + 0.1) return !!r && !r.out && !r.closed && y < r.y + r.h - 0.15 && !(room?.out && r.style === 'ash');
        if (r?.hidden) return !!room?.hidden || (!room?.out && y < r.h);
        if (room?.hidden) return false;
        const P = H.porch; if (x > P.x0 - 0.5 && x < P.x1 + 0.5 && z < P.z1 + 0.5 && z > H.z1 && y > P.h - 0.15 && y < P.h + 1.2) return false; if (x > H.x0 - 1 && x < H.x0 && Math.abs(z - H.chimney) < 1.3) return false; return true; }
      if (!r) return !!(room && (room.out || room.open)) || !!L.pits?.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 1); if (r.out || r.open) return true; return y < r.y + r.h - 0.15; };
    const reach = (yaw, tx, tz, max, step = 0.15) => {
      if (open) return max;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (let d = 0.2; d <= max + 0.3; d += step) {
        const x = tx - fx * cp * d, y = ty + sp * d, z = tz - fz * cp * d;
        const w = d < 1 ? 0.08 : 0.2; if (!inside(x, y, z) || !inside(x - fz * w, y, z + fx * w) || !inside(x + fz * w, y, z - fx * w)) return Math.max(0.3, d - 0.3);
      }
      return max;
    };
    // squeezed against a wall, swing round toward open space
    if (!open && this.opts.autoCam && c.idle > 0.8 && !this.gaze && p.speed < 1 && reach(c.yaw, p.x, p.z, 1.6) < 1.5) {
      let best = 0, bs = 2;
      for (const o of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) { const r = reach(c.yaw + o, p.x, p.z, 3.2, 0.3) - Math.abs(o) * 0.3; if (r > bs) { bs = r; best = o; } }
      if (best) c.yaw = turn(c.yaw, c.yaw + best, 3, rdt);
    }
    else if (!open && this.opts.autoCam && c.idle > 0.8 && !this.gaze && p.speed >= 1 && c.cur < 2.6 && Math.abs(wrap(p.yaw - c.yaw)) < 2.2) {
      // rounding a corner, find the nearest heading with room behind
      const here = reach(c.yaw, p.x, p.z, 3.2, 0.3);
      if (here < 2.6) {
        let best = null, bs = here + 0.6;
        for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5, -1.5]) { const y = o ? c.yaw + o : p.yaw, off = Math.abs(wrap(y - c.yaw)); if (Math.abs(wrap(y - p.yaw)) > 1.8) continue; const r = reach(y, p.x, p.z, 3.2, 0.3) - off * 0.5; if (r > bs) { bs = r; best = y; } }
        if (best !== null) c.yaw = turn(c.yaw, best, 4, rdt);
      }
    }
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    // shoulder offset, pulled in near walls
    const sh = air && room?.open ? T.camShoulderM : Math.min(T.camShoulderM, Math.max(0, L.ray(c.x, c.z, -fz, fx, 1.2) - 0.4));
    c.sh = damp(c.sh ?? sh, sh, 6, rdt);
    c.sh = Math.min(c.sh, sh + 0.1);
    let tx = c.x - fz * c.sh, tz = c.z + fx * c.sh;
    const bx = -fx * cp, by = sp, bz = -fz * cp;
    let lim = reach(c.yaw, tx, tz, c.dist);
    if (lim < 2) { const alt = reach(c.yaw, p.x, p.z, c.dist); if (alt > lim + 0.5) { tx = c.x = p.x; tz = c.z = p.z; c.sh = 0; lim = alt; } }
    // never let a door jamb come between the eye and the one it follows
    if (!open && !air && !room?.open && !L.pits) {
      const sees = d => { const ex = tx + bx * d, ez = tz + bz * d, n = Math.ceil(Math.hypot(ex - p.x, ez - p.z) / 0.15); for (let i = 1; i <= n; i++) { const x = p.x + (ex - p.x) * i / n, z = p.z + (ez - p.z) * i / n; if (L.at(x, z) < 0 && !inside(x, ty, z)) return false; } return true; };
      if (!sees(lim)) { tx = c.x = p.x; tz = c.z = p.z; c.sh = 0; lim = reach(c.yaw, tx, tz, c.dist); }
    }
    c.cur = lim < c.cur ? lim : damp(c.cur, lim, 4, rdt);
    let ex = tx + bx * c.cur, ey = ty + by * c.cur, ez = tz + bz * c.cur;
    let fl = L.at(ex, ez) >= 0 ? L.floor(ex, ez) : c.y; if (L.spiral && (L.at(ex, ez) < 0 || fl > c.y + 3)) fl = -1e9; else if (L.pits && L.at(ex, ez) < 0) fl = -1e9; if (!L.void && ey < fl + 0.25) ey = fl + 0.25;
    // trauma shake
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * rdt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.time * 30, amp = T.traumaMaxM * s;
    const nx = Math.sin(t * 1.1) * amp, ny = Math.sin(t * 1.7 + 2) * amp, nz = Math.sin(t * 1.3 + 4) * amp;
    c.eye = [ex + nx, ey + ny, ez + nz]; c.at = [tx + fx * 2 + nx * 0.5, ty - sp * 2 + 0.1 + ny * 0.5, tz + fz * 2];
    const asp = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    const base = (T.camFovDeg + (p.speed > 6.5 ? T.camFovBoostDeg * clamp((p.speed - 6.5) / 5, 0, 1) * (this.opts.shake > 0 ? 1 : 0) : 0)) * Math.PI / 180;
    c.fov = damp(c.fov, asp < 1 ? Math.min(1.75, base * (1 + (1 - asp) * 0.9)) : base, 5, rdt || 1);
  }

  // ---------------------------------------------------------------- draw
  draw(sim, dt, rdt = dt) {
    if (!sim || sim !== this.sim) return;
    const R = this.R, E = this.env, p = sim.p, L = sim.L; this.time += dt; this.dt = dt; this.mi = 0; const t = this.time;
    E.time = t; E.exposure = this.base.exposure * (this.opts.bright || 1);
    this.climbY = damp(this.climbY, p.work === 'climb' && p.using ? 0.3 + sim.steps[p.using.step].got * 0.8 : 0, p.work ? 5 : 30, dt);
    this.updateCam(sim, dt, rdt);
    const follow = { eye: this.cam.eye, at: this.cam.at, fov: this.cam.fov };
    const cam = this.override ? this.override(sim, this, t) : Stage.direct(this, sim, rdt, follow) || follow;
    if (this.override) this.pov = false;
    cam.focus ||= [p.x, p.y, p.z]; cam.far ||= this.biome ? 900 : this.vast?.env ? 420 : 260; cam.near = 0.1;
    this.view = cam;
    R.begin();
    const camRoom = L.roomAt(cam.eye[0], cam.eye[2]);
    const within = (camRoom && !camRoom.out) || !L.roomAt(p.x, p.z)?.out;
    if (!!within !== this.within && L.rooms.some(r => r.hidden)) { this.within = !!within; R.setField(within ? (this.inner ||= bakeField(L, this.env, this.R.q.lite ? 1 : 0.5, true)) : this.field); }
    for (const w of this.world) if ((!w.hidden || within) && !(w.outside && within)) R.draw(w.g, null, w.o || null);

    // fades and moods
    this.flashA = damp(this.flashA, 0, 9, rdt); this.hurtA = damp(this.hurtA, 0, 4, rdt); this.dread = damp(this.dread, sim.step?.flee ? 0.5 : sim.step?.watch ? 0.2 + sim.step.seenK * 0.8 : 0, 0.8, rdt);
    this.warp = damp(this.warp, sim.mods.warp || 0, 1.2, rdt); this.fade = damp(this.fade, this.fadeHold || 0, this.fadeHold ? 3 : 2.5, rdt); this.white = damp(this.white, 0, 0.8, rdt);
    this.darkK = damp(this.darkK, sim.dark ? 0.15 : 1, 3, rdt);
    E.fieldK = this.darkK; this.reveal = damp(this.reveal || 0, 0, sim.framing ? 0 : 1.5, rdt);
    if (this.vast.env) { E.vast[0] = this.vast.env.vast[0] * this.darkK * (1 + this.reveal * 2.5); E.abyss[3] = this.vast.env.abyss[3] * this.darkK; } E.warp = this.warp * (this.opts.shake > 0 ? 1 : 0.2);
    const low = p.hp / p.maxHp < 0.3 ? 0.35 + 0.15 * Math.sin(t * 5) : 0;
    E.fx[0] = Math.max(this.hurtA * 0.6, low) * (0.4 + 0.6 * this.opts.flash); E.fx[1] = this.dread * 0.6 * (this.opts.shake > 0 ? 1 : 0.3); E.fx[2] = this.fade; E.fx[3] = this.flashA * this.opts.flash;
    E.white = this.white * Math.max(0.3, this.opts.flash); E.aber = (this.hurtA * 0.8 + this.dread * 0.4) * this.opts.flash;

    // torch
    const indoors = !L.roomAt(p.x, p.z)?.out;
    let tk = sim.mods.torch ?? E.torch; if (this.darkK < 0.6) tk = 1; if (indoors && L.house && L.roomAt(p.x, p.z)?.style === 'ash') tk = 1;
    if (CAST[p.who]?.beast) tk = 0;
    const combat = sim.combat;
    const talker = sim.line && !sim.line.note && !/radio|phone|far/.test(sim.line.fx || '') ? speakerOf(sim, sim.line) : null, mood = sim.line?.mood;
    const glance = e => { const o = talker && talker !== e ? talker : e === p ? null : p; if (!o || dist(o, e) > 10) return 0; const a = wrap(Math.atan2(o.x - e.x, o.z - e.z) - e.yaw); return Math.abs(a) < 1.8 ? clamp(a, -1, 1) : 0; };
    const directed = this.dir?.k > 0.5, hide = this.hideHero || this.pov;
    const hero = this.person('hero', p, dt, { hero: true, armed: !sim.mods.noFight && !sim.mods.calm, combat, torch: tk > 0.2, hidden: hide, alpha: this.override || directed ? 1 : CAST[p.who]?.glow ? clamp((this.cam.cur - 1.5) / 2.5, 0.25, 1) : clamp((this.cam.cur - 0.6) / 0.8, 0, 1), aimYaw: this.torchYaw,
      rim: p.riposte > 0 ? [0.4, 0.7, 1.4, E.dark ? 0.55 : 0.9] : p.boon > 0 ? [1, 0.7, 0.3, 0.8] : null, talking: talker === p && !combat, mood, look: combat || p.speed > 1 ? 0 : glance(p), sneak: !!sim.step?.watch });
    if (hide && hero) R.nSkin--;
    this.torchYaw = turn(this.torchYaw ?? p.yaw, this.override || this.cam.idle > 3 || p.st !== 'move' ? p.yaw : (Math.abs(wrap(this.cam.yaw - p.yaw)) < 1.2 ? this.cam.yaw : p.yaw), 10, rdt);
    if (tk > 0.05 && !sim.mods.candle) {
      const dx = Math.sin(this.torchYaw), dz = Math.cos(this.torchYaw), wall = L.ray(p.x, p.z, dx, dz, 12);
      this.torchK = damp(this.torchK ?? 1, clamp(0.25 + wall / 9, 0.3, 1), 5, rdt);
      const I = 5 * tk * this.torchK * (p.st === 'down' ? 0.3 : 1), fl = 1 + Math.sin(t * 23) * 0.015;
      const ride = sim.mods.ride, ahead = ride ? BIKE.lamp[2] + 0.1 : 0.35, side = ride ? 0 : 0.25;
      const low = sim.crawling, hx = p.x + dx * (low ? 0.6 : ahead) + dz * side, hz = p.z + dz * (low ? 0.6 : ahead) - dx * side;
      E.spot = { p: [hx, p.y + (ride ? BIKE.lamp[1] : low ? 0.75 : 1.45), hz], d: [dx * 0.985, -0.17, dz * 0.985], range: E.deep && E.fog[0] < 0.03 ? 60 : 38, outer: 0.8, inner: 0.975, c: [I * fl, I * 0.93 * fl, I * 0.82 * fl] };
      this.castBack(E.spot, wall, rdt);
    } else { E.spot = null; E.bounce = null; this.bounce = null; }
    if (sim.mods.candle) { const fl = 0.92 + 0.08 * Math.sin(t * 11) * Math.sin(t * 7.1); R.lamp(p.x + Math.sin(p.yaw) * 0.7, p.y + 2.0, p.z + Math.cos(p.yaw) * 0.7, 10, 2.6 * fl, 1.55 * fl, 0.65 * fl); }
    else if (E.dark) { const bx = -Math.sin(this.cam.yaw), bz = -Math.cos(this.cam.yaw), d = Math.min(1.5, L.ray(p.x, p.z, bx, bz, 2.5) * 0.6); this.glowAt(p.x + bx * d, p.y + 2.6, p.z + bz * d, 7, 0.35, 0.38, 0.48, 0); }
    // key light from behind the subject, relative to the camera
    const kx = cam.at[0] - cam.eye[0], kz = cam.at[2] - cam.eye[2], kl = Math.hypot(kx, kz) || 1;
    E.key[0] = (kx / kl) * 0.8 - (kz / kl) * 0.4; E.key[1] = 0.45; E.key[2] = (kz / kl) * 0.8 + (kx / kl) * 0.4;

    // people
    for (const a of sim.allies) { if (a.bench || (this.pov && !sim.framing?.at.who && !sim.framing?.at.far)) continue; const cd = Math.hypot(a.x - cam.eye[0], a.z - cam.eye[2]);
      this.person('a' + a.id + a.who, a, dt, { armed: true, combat, alpha: this.override || directed ? 1 : Math.min(clamp((cd - 1.2) / 1.6, 0, 1), this.veil(a, 1)), torch: tk > 0.2 && E.deep, talking: talker === a, mood, look: a.speed > 1 ? 0 : glance(a) }); if (tk > 0.2 && E.deep && !CAST[a.who].kid) { const ax = Math.sin(a.yaw), az = Math.cos(a.yaw), d = Math.min(2, L.ray(a.x, a.z, ax, az, 3) * 0.6); this.glowAt(a.x + ax * d, a.y + 1.5, a.z + az * d, 7, 0.9, 0.85, 0.75); } }
    for (const n of sim.npcs) {
      if (n.hidden || n.gone || Math.hypot(n.x - cam.eye[0], n.z - cam.eye[2]) > 70) continue;
      const goal = sim.step && !n.carried && (sim.step.npc === n && !sim.step.following || sim.objs.some(o => o.npc === n && sim.usable(o) && (!o.seek || (o.seen || 0) > sim.t)));
      this.person('n' + n.id, n, dt, { alpha: n.carried && hero ? hero.tint[3] : 1, talking: talker === n, mood, look: n.speed > 1 || n.carried ? 0 : glance(n), rim: goal && !this.clean && !directed ? [1, 0.75, 0.4, 0.25 + 0.15 * Math.sin(t * 3)] : null });
      if (E.dark && goal) this.glowAt(n.x, n.y + 2.4, n.z, 6, 1.2, 0.9, 0.6);
    }
    for (const pr of sim.peers.values()) {
      this.person('p' + pr.seat, pr, dt, { armed: true, combat, torch: tk > 0.2, rim: [0.3, 0.8, 1, 0.7] });
      if (tk > 0.2) R.lamp(pr.x + Math.sin(pr.yaw) * 3, pr.y + 1.6, pr.z + Math.cos(pr.yaw) * 3, 9, 1.4, 1.4, 1.3);
    }
    for (const f of sim.foes) if (Math.hypot(f.x - cam.eye[0], f.z - cam.eye[2]) < 60) this.foe(f, dt);
    if (this.figs.size > 60) for (const k of this.figs.keys()) if (k[0] === 'f' && !sim.foes.some(f => 'f' + f.uid === k)) this.figs.delete(k);

    this.drawVast(sim, dt, cam);
    this.drawThings(sim, dt, cam);
    Stage.drawPieces(this, sim, dt, cam);
    this.drawFx(sim, dt, cam);
    if (sim.echo) { E.echo = [sim.echo.x, sim.echo.y, sim.echo.z, sim.echo.t * T.callSpeedMps]; E.echoK = (1 - smooth((sim.echo.t - 1) / 1.5)) * (E.dark ? 1 : 0.6); } else E.echoK = 0;
    if (this.extra) this.extra(R, sim, t);
    E.indoors = indoors;
    E.contact = null;
    if (indoors && this.darkK > 0.5) { let best = 1e9; for (const l of this.lampsOn) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < l.r && d / (l.k + 0.2) < best && Math.abs(l.y - p.y) < 8) { best = d / (l.k + 0.2); E.contact = [l.x, l.y, l.z, l.r]; } } }
    cam.dof ||= this.focusPull(sim, cam, rdt);
    R.render(cam, E);
  }

  // Where the torch beam lands, some of its light comes back off that surface in its colour.
  castBack(sp, wall, dt) {
    const L = this.sim.L, drop = (sp.p[1] - this.sim.p.y) / 0.17, d = Math.min(wall, drop), onWall = wall < drop;
    const x = sp.p[0] + sp.d[0] * d, z = sp.p[2] + sp.d[2] * d, y = sp.p[1] + sp.d[1] * d;
    const r = L.roomAt(x - sp.d[0] * 0.3, z - sp.d[2] * 0.3), S = r && !r.out ? STYLES[r.style] || STYLES.ash : null;
    const alb = S ? albedoOf(onWall ? S.wall : S.floor) : this.world.groundCol || [0.15, 0.15, 0.15];
    const att = 1 / (1.6 + d * d * 0.07), back = Math.min(1.2, d * 0.4);
    const k = alb.map(v => clamp(v * 2.2, 0.12, 0.6) * att * 1.6);
    const want = [x - sp.d[0] * back, Math.max(y, sp.p[1] - 1.45 + 0.5), z - sp.d[2] * back, sp.c[0] * k[0], sp.c[1] * k[1], sp.c[2] * k[2]];
    const B = this.bounce ||= want.slice();
    for (let i = 0; i < 6; i++) B[i] = damp(B[i], want[i], 8, dt || 1);
    this.env.bounce = { p: B, r: 5 + d * 0.5, c: [B[3], B[4], B[5]] };
  }

  focusPull(sim, cam, dt) {
    const amt = this.opts.dof ?? 1; if (!this.R.q.dof || amt <= 0) return null;
    const p = sim.p, D = this.dir, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), hero = len(cam.eye, [p.x, p.y + 1.2, p.z]);
    let mode = 'play', f = hero, o = { combat: sim.combat, vast: !!this.vast?.env };
    if (this.override) { mode = 'free'; if (this.hideHero) f = len(cam.eye, cam.at); }
    else if (D?.k > 0.5 && D.shot) {
      f = len(cam.eye, cam.at); const S = sim.framing?.at;
      if (D.shot.pov) mode = S && !S.far && !S.wide && !S.shaft && f < 14 ? 'photo' : 'vista';
      else { mode = 'talk'; o.wide = D.shot.fov > 0.8; o.spread = D.shot.spread; }
    }
    const want = lensFor(mode, f, o), cut = !this.lens || (D?.k === 1 && this.lensShot !== D.shot); this.lensShot = D?.shot;
    const C = this.lens ||= want.slice();
    for (let i = 0; i < 4; i++) C[i] = cut ? want[i] : damp(C[i], want[i], T.dofPullRate, dt);
    return [C[0], C[1], C[2] * amt, C[3]];
  }

  drawThings(sim, dt, cam) {
    const R = this.R, t = this.time, p = sim.p, s = sim.step, E = this.env, boost = E.dark ? 1 : 1.6;
    const glow = (x, y, z, sz, c, a, k = 2) => R.sprite(x, y, z, sz, c[0] * k * boost * 0.6, c[1] * k * boost * 0.6, c[2] * k * boost * 0.6, a, 0);
    const flat = (x, y, z, r, c, a, shape, k = 0.06, rot = 0) => R.sprite(x, y + 0.05, z, 1, c[0] * 0.9 * boost, c[1] * 0.9 * boost, c[2] * 0.9 * boost, a, shape, 1, rot, Math.min(k, 0.12 / r + 0.01), 2, r, r);
    this.drawAmbience(cam);
    // contact shadows
    if (!sim.L.void) for (const e of [p, ...sim.allies, ...sim.npcs, ...sim.peers.values()]) if (!e.hidden && !e.gone && !e.bench && !e.carried && !(e.bed && e.st === 'lie') && !(e.perch && e.st === 'sit')) R.sprite(e.x, e.y + 0.03, e.z, 1, 0, 0, 0, 0.55, 6, 0, 0, 0, 2, 0.6, 0.6);
    for (const m of this.marks) R.sprite(m.x, m.y + 0.03, m.z, 1, 0, 0, 0, 0.5, 1, 0, m.rot, m.rot, 2, m.r, m.r);
    const quiet = this.clean || sim.framing || sim.staged;

    for (const o of sim.objs) {
      const live = sim.usable(o), d = Math.hypot(o.x - cam.eye[0], o.z - cam.eye[2]);
      if (d > 90) continue;
      const seen = !o.hidden || (o.seen || 0) > sim.t || dist(o, p) < (o.seek ? T.seekNearM : 3);
      if (o.kind === 'page') {
        if (o.done || !seen || this.clean) continue;
        if (sim.L.void) { const y = o.y + 1.2 + Math.sin(t * 2 + o.idx) * 0.1; R.draw(propMesh(R, 'page'), trs(this.mat(), o.x, y, o.z, t * 1.2 + o.idx, 1.2, 1.2, 1.2, 0.2), { noShadow: true }); glow(o.x, y, o.z, 0.5, PAGE, 0.3); continue; }
        // a loose sheet stirring on the floor
        const lift = 0.04 + Math.max(0, Math.sin(t * 1.7 + o.idx * 2)) * 0.05;
        R.draw(propMesh(R, 'page'), trs(this.mat(), o.x, o.y + lift, o.z, o.idx * 2.4, 1.3, 1.3, 1.3, -Math.PI / 2 + 0.1 + lift), { noShadow: true, rim: [0.4, 0.6, 1, 0.8] });
        glow(o.x, o.y + 0.25, o.z, 0.55, PAGE, 0.22 + 0.08 * Math.sin(t * 2 + o.idx));
        R.sprite(o.x, o.y + 0.9, o.z, 0.25, 0.3, 0.5, 1.2, 0.12, 2, 1, 0, 0, 1, 0, 0.9, 0);
        continue;
      }
      const st = sim.steps[o.step], future = o.step > sim.si;
      if (o.place && !(future && (st.late || o.hidden || o.on?.door)) && !(o.hidden && !seen && !o.done)) { Stage.drawThing(this, sim, o, live && !quiet); o.top = o.place.top; }
      else o.top = o.y + (o.npc ? (CAST[o.npc.who]?.kid || CAST[o.npc.who]?.beast || o.npc.st !== 'move' ? 1.4 : 2.0) : 1.0);
      if (!live || quiet) continue;
      const col = o.how === 'flash' || o.how === 'frame' ? [0.8, 0.9, 1] : o.how === 'call' || o.seek ? PAGE : o.how === 'strike' ? [1, 0.4, 0.25] : GOAL;
      if (seen || o.how === 'call') {
        const a = seen ? 1 : 0.35;
        if (!o.prop && !o.npc) {
          if (st.on) continue;
          glow(o.x, o.y + 1, o.z, 0.5, col, 0.3 * a);
          R.sprite(o.x, o.y + 1.2, o.z, 0.3, col[0], col[1], col[2], 0.12 * a, 2, 1, 0, 0, 1, 0, 1.2, 0);
          flat(o.x, o.y, o.z, 1.1, col, 0.4 * a, 16, 1);
        } else if (o.place && !o.place.float) {
          glow(o.place.x, o.top + 0.1, o.place.z, 0.35, col, 0.16 * a);
          if (E.dark) R.lamp(o.place.x, o.top + 0.8, o.place.z, 4, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 0);
        }
      }
    }
    if (s && !sim.ending && !quiet) {
      const show = (q, r, c = GOAL, beam = true) => { R.sprite(q.x, q.y + 0.05, q.z, 1, c[0] * 0.8 * boost, c[1] * 0.8 * boost, c[2] * 0.8 * boost, 0.45, 16, 1, 0, 1, 2, r, r);
        if (beam) R.sprite(q.x, q.y + 1.6, q.z, 0.3, c[0], c[1], c[2], 0.1, 2, 1, 0, 0, 1, 0, 1.6, 0); };
      if (s.type === 'go') show(s.pos, Math.min(s.r || T.goRadiusM, 3) * 0.7, s.flee ? [0.5, 1, 0.7] : GOAL);
      else if (s.type === 'hold') show(s.pos, s.r || 6, s.started ? [0.5, 0.8, 1] : GOAL, !s.started);
      else if (s.type === 'escort') { if (s.following) show(s.pos, 2); else if (s.npc) show(s.npc, 1.2, GOAL, false); }
      else if (s.type === 'fight' && s.wave < 0) show(s.pos, 2, [1, 0.4, 0.25]);
      else if (s.type === 'measure' && s.on) show(s.pos, 1.2, s.laser ? [1, 0.3, 0.2] : GOAL);
      else if (s.type === 'beat' && !s.on) show(s.pos, 1.6);
    }
    if (!this.clean) for (const d of sim.drops) {
      if (Math.hypot(d.x - cam.eye[0], d.z - cam.eye[2]) > 50) continue;
      const c = d.kind === 'heal' ? [0.4, 1, 0.55] : d.kind === 'flare' ? [1, 0.3, 0.2] : [0.5, 0.7, 1];
      R.draw(propMesh(R, d.kind === 'heal' ? 'thermos' : d.kind === 'flare' ? 'flare' : 'battery'), trs(this.mat(), d.x, d.y, d.z, d.x * 3, 1.4), { noShadow: true, rim: [c[0], c[1], c[2], 0.35] });
      glow(d.x, d.y + 0.25, d.z, 0.4, c, 0.22 + 0.06 * Math.sin(t * 3 + d.x));
    }
    // telegraphs. By day they cover the ground as well as glow, or snow would swallow them.
    const lit = E.dark ? 0 : clamp((E.daylight || 0) * 1.4, 0.15, 1), gain = lerp(1, 1.0 / this.base.exposure, lit), cover = 1 - 1.1 * lit;
    const warn = (x, y, z, k, a, shape, rot, fill, w, l) => R.sprite(x, y, z, 1, 2.2 * k * gain, lerp(0.18, 0.08, lit) * k * gain, 0.08 * k * gain, Math.min(1, a * (1 + 0.4 * lit)), shape, cover, rot, fill, 2, w, l);
    for (const f of sim.foes) {
      const g = f.tele; if (!g || f.dead) continue;
      if (g.shape === 'disc') warn(g.x, f.y + 0.06, g.z, 0.8, 0.65, 4, 0, g.k, g.r, g.r);
      else if (g.shape === 'lane') { const dx = Math.sin(g.yaw), dz = Math.cos(g.yaw); warn(g.x + dx * g.len / 2, f.y + 0.06, g.z + dz * g.len / 2, 1, 0.75, 5, -g.yaw, g.k, g.w, g.len / 2); }
      else glow(f.x, f.y + 1.5 * (f.D.scale || 1), f.z, 0.4 + g.k, f.D.rim, 0.8, 3);
      if (f.mode === 'pull' && Math.random() < dt * 40) { const a = Math.random() * 6.28, r = 8; this.add({ x: f.x + Math.cos(a) * r, y: f.y + 0.3 + Math.random() * 2, z: f.z + Math.sin(a) * r, vx: -Math.cos(a) * 12, vy: 0, vz: -Math.sin(a) * 12, life: 0.6, max: 0.6, s: 0.04, c: f.D.rim.map(v => v * 3), a: 1, shape: 2, add: 1 }); }
    }
    for (const z of sim.zones) if (z.t > 0) {
      if (z.shape === 'lane') warn(z.x, z.y + 0.06, z.z, 1, 0.75, 5, -z.yaw, z.t / z.dur, z.w, z.len / 2);
      else { warn(z.x, z.y + 0.06, z.z, 1, 0.75, 4, 0, z.t / z.dur, z.r, z.r); if (z.hazard) R.sprite(z.x, z.y + 0.04, z.z, 1, 0, 0, 0, 0.8, 18, 0, z.x, z.z, 2, z.r, z.r); }
    }
    for (const sh of sim.shots) {
      const c = sh.mine ? [1, 0.8, 0.5] : sh.src?.D?.boss ? sh.src.D.rim : [1, 0.25, 0.5];
      glow(sh.x, sh.y, sh.z, 0.7, c, 0.9, 3); R.sprite(sh.x, sh.y, sh.z, 0.12, c[0] * 4, c[1] * 4, c[2] * 4, 1, 2, 1, 0, 0, 1, sh.vx * 0.06, 0, sh.vz * 0.06);
      R.lamp(sh.x, sh.y, sh.z, 5, c[0] * 2, c[1] * 2, c[2] * 2, 0);
    }
    for (const f of sim.flares) {
      const k = Math.min(1, f.t / T.flareFlightSec), x = lerp(f.fx, f.x, k), z = lerp(f.fz, f.z, k), y = lerp(f.fy, f.y + 0.05, k) + Math.sin(k * Math.PI) * 1.5;
      const fade = clamp((f.life - f.t) / 2, 0, 1), fl = (0.85 + 0.15 * Math.sin(t * 31 + f.x) * Math.sin(t * 17)) * fade;
      R.lamp(x, y + 0.7, z, f.r * 2.4, 3.5 * fl, 0.7 * fl, 0.35 * fl);
      glow(x, y + 0.1, z, 0.9, [1, 0.2, 0.1], 0.6 * fl, 2); glow(x, y + 0.1, z, 0.25, [1, 0.8, 0.7], fl, 8);
      if (k >= 1) { flat(x, f.y, z, f.r, [1, 0.25, 0.15], 0.25 * fade, 3, 0.03); if (Math.random() < dt * 30) this.sparks(x, y + 0.1, z, 1, [5, 1.5, 0.6], 3, null, 0.5); if (Math.random() < dt * 8) this.puff(x, y + 0.3, z, 0.2, 0.9, 0.1, 2.2, 0.4, [0.35, 0.12, 0.1], 0.3 * fade); }
    }
    if (this.strobe) { const b = this.strobe; b.t -= dt; const k = Math.max(0, b.t / 0.25) * (0.3 + 0.7 * this.opts.flash) * (b.k || 1); this.glowAt(b.x, b.y, b.z, 16, 18 * k, 19 * k, 22 * k); glow(b.x, b.y, b.z, 2, [0.8, 0.9, 1], k, 4); if (b.t <= 0) this.strobe = null; }
  }

  // Daylight falling through windows, and the shade beneath furniture.
  drawAmbience(cam) {
    const R = this.R, E = this.env, ex = cam.eye[0], ez = cam.eye[2], W = this.world;
    for (const c of W.contacts || []) if (Math.abs(c.x - ex) < 22 && Math.abs(c.z - ez) < 22) R.sprite(c.x, c.y, c.z, 1, 0, 0, 0, 0.4, 22, 0, c.rot, 0, 2, c.w, c.d);
    const day = (E.daylight || 0) * this.darkK, sunny = E.name === 'golden' || E.name === 'warm' ? 1.5 : E.name === 'overcast' ? 0.5 : 1;
    let i = 0;
    for (const w of W.windows || []) {
      i++;
      if (Math.abs(w.x - ex) > 30 || Math.abs(w.z - ez) > 30) continue;
      const c = w.tall ? [0.7, 0.5, 0.9] : E.winCol, k = (w.tall ? 0.8 : Math.min(1.2, day)) * sunny;
      const mid = (w.y0 + w.y1) / 2, h = w.y1 - w.y0, reach = Math.min(w.depth * 0.6, mid * 1.3), len = Math.min(h * 0.75, w.depth * 0.25);
      const fx = w.x + w.nx * reach, fz = w.z + w.nz * reach, rot = -Math.atan2(w.nx, w.nz);
      R.sprite(fx, w.y + 0.03, fz, 1, c[0] * 0.4, c[1] * 0.4, c[2] * 0.4, 0.4 * k, 20, 1, rot, 0, 2, w.w * 1.15, len);
      const near = smooth((Math.hypot(w.x + w.nx * reach / 2 - ex, w.z + w.nz * reach / 2 - ez) - 2.5) / 4);
      if (R.q.parts > 0.4 && near > 0) {
        const ax = -w.nx * reach / 2, ay = mid / 2, az = -w.nz * reach / 2;
        R.sprite(w.x - ax, w.y + ay, w.z - az, w.w * 0.9, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.07 * k * near, 21, 1, 0, i * 0.37, 1, ax, ay, az);
      }
    }
  }

  // Lights burning far off in the great spaces, and the doors of the labyrinth.
  drawVast(sim, dt, cam) {
    const R = this.R, V = this.vast, t = this.time, ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2], dk = this.darkK;
    let i = 0;
    for (const g of V.glows) {
      i++;
      const dx = g.x - ex, dz = g.z - ez, d = Math.hypot(dx, ey - g.y, dz), c = g.col;
      if (g.flat) { R.sprite(g.x, g.y, g.z, 1, c[0], c[1], c[2], g.a * dk, 0, 1, 0, 0, 2, g.s, g.s); continue; }
      const fl = g.flare ? 0.82 + 0.18 * Math.sin(t * 23 + i * 7) * Math.sin(t * 13.7 + i) : 0.9 + 0.1 * Math.sin(t * 2 + i);
      const k = (g.k ?? 1) * fl * dk * g.a, grow = Math.max(1, d / 40);
      if (g.spill) { R.sprite(g.x, g.y, g.z, 1, c[0], c[1], c[2], 0.3 * k, 0, 1, -Math.atan2(g.spill[0], g.spill[1]), 0, 2, 3, 12); continue; }
      if (!g.core) { R.sprite(g.x, g.y, g.z, g.s, c[0], c[1], c[2], k, 0); continue; }
      const s = g.s * (g.flare ? 1 : grow * 0.8);
      R.sprite(g.x, g.y + 0.1, g.z, s * 2.2, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0.28 * k, 0);
      R.sprite(g.x, g.y + 0.05, g.z, s * 0.35, c[0] * 5 + 2, c[1] * 5 + 1.5, c[2] * 5 + 1.2, k, 0);
      if (g.flare) {
        // its sheen drawn out across the floor toward the eye
        const h = Math.hypot(dx, dz) || 1, len = Math.min(h * 0.45, 3 + h * 0.12), rot = Math.atan2(dx, dz);
        if (V.env) R.sprite(g.x - dx / h * len * 0.8, g.y - 0.1, g.z - dz / h * len * 0.8, 1, c[0], c[1], c[2], 0.22 * k, 0, 1, -rot, 0, 2, 0.5 + h * 0.012, len);
        if (V.env && d > 25) R.sprite(g.x, g.y - 0.08, g.z, 1, c[0], c[1], c[2], 0.16 * k, 0, 1, 0, 0, 2, 7, 7);
        if (d < 30 && Math.random() < dt * 10 * R.q.parts) this.sparks(g.x, g.y + 0.05, g.z, 1, [c[0] * 5, c[1] * 5 + 0.5, c[2] * 5], 2.5, null, 0.5);
        if (d < 40 && Math.random() < dt * 4 * R.q.parts) this.puff(g.x, g.y + 0.3, g.z, 0.15, 0.8, 0.05, 2.6, 0.35, [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3], 0.25);
      }
    }
    if (V.mouth) { // the circle of light overhead, shrinking as the shaft deepens
      const M = V.mouth, gone = sim.steps.some(s => s.type === 'hold' && (s.started || s.state === 'done'));
      this.deepen = damp(this.deepen, gone ? 1 : 0, gone && sim.step?.type === 'hold' ? 0.25 : 3, dt);
      const y = M.y + this.deepen * 80, r = M.r * (0.8 - this.deepen * 0.5);
      R.sprite(M.x, y, M.z, 1, 0.5, 0.65, 1.1, 0.5, 0, 1, 0, 0, 2, r * 1.3, r * 1.3);
      R.sprite(M.x, y, M.z, 1, 0.7, 0.85, 1.3, 0.5, 3, 1, 0, 0.08, 2, r, r);
    }
    if (V.doors.length) {
      if (this.slam) this.slam.t += dt;
      for (const D of V.doors) {
        if (Math.hypot(D.x - ex, D.z - ez) > 45) continue;
        let a = D.ajar;
        if (this.slam) { const when = Math.hypot(D.x - this.slam.x, D.z - this.slam.z) / 25; a = (a || 1) * (1 - clamp((this.slam.t - when) / 0.12, 0, 1)); if (this.slam.t < when) a = D.ajar || 1; }
        R.draw(this.doorM.frame, trs(this.mat(), D.x, D.y, D.z, D.yaw), { noShadow: true });
        const c = Math.cos(D.yaw), s = Math.sin(D.yaw);
        R.draw(this.doorM.leaf, trs(this.mat(), D.x - c * 0.59 + s * 0.05, D.y, D.z + s * 0.59 + c * 0.05, D.yaw - a));
      }
    }
  }
  fire(x, y, z, s) {
    const R = this.R;
    for (let i = 0; i < 3; i++) R.sprite(x + (i - 1) * 0.15 * s, y + 0.35 * s, z + ((i * 7) % 3 - 1) * 0.1 * s, 0.4 * s, 4, 1.5, 0.4, 0.9, 7, 1, 0, i * 0.37 + x, 1, 0, 0.5 * s, 0);
    R.sprite(x, y + 0.4 * s, z, 1.6 * s, 2, 0.8, 0.25, 0.35, 0);
    if (Math.random() < (this.dt || 0) * 6 * R.q.parts) this.add({ x, y: y + 0.5 * s, z, vx: (Math.random() - 0.5), vy: 1.5 + Math.random(), vz: (Math.random() - 0.5), life: 1.5, max: 1.5, s: 0.03, c: [5, 2, 0.5], a: 1, shape: 0, add: 1, drag: 0.5 });
  }
  drawFx(sim, dt, cam) {
    const R = this.R, t = this.time, L = sim.L, q = R.q.parts;
    const fire = (x, y, z, s) => this.fire(x, y, z, s);
    for (const f of L.fx) {
      if (Math.hypot(f.x - cam.eye[0], f.z - cam.eye[2]) > 70 + f.s * 8) continue;
      if (f.k === 'fire') { fire(f.x, f.y, f.z, f.s); R.lamp(f.x, f.y + 1, f.z, 8 * f.s, 2.5 * (0.8 + 0.2 * Math.sin(t * 13 + f.x)), 1.1, 0.4, 0); }
      else if (f.k === 'beam') {
        const room = L.roomAt(f.x, f.z), H = Math.min(22 * f.s, room && !room.out && !room.open ? room.h : 99) / 2, y0 = L.floor(f.x, f.z);
        R.sprite(f.x, y0 + H, f.z, 1.7 * f.s, 0.25, 0.45, 1.2, 0.3, 23, 1, 0, 0.3, 1, 0, H, 0); R.sprite(f.x, y0 + H, f.z, 0.8 * f.s, 0.4, 0.6, 1.3, 0.22, 23, 1, 0, 1.7, 1, 0, H, 0);
        R.sprite(f.x, y0 + 0.06, f.z, 1, 0.3, 0.5, 1.4, 0.4, 0, 1, 0, 0, 2, 4 * f.s, 4 * f.s); R.sprite(f.x, y0 + 1.2, f.z, 2.2 * f.s, 0.3, 0.5, 1.4, 0.22, 0);
        for (let i = 0; i < 16; i++) { const u = (t * 0.08 + i * 0.618) % 1, a = i * 2.4 + t * 0.3, r = (0.3 + (i * 0.37) % 0.8) * f.s; R.sprite(f.x + Math.cos(a) * r, y0 + u * H * 1.6, f.z + Math.sin(a) * r, 0.05, 1, 1.6, 4, Math.sin(u * Math.PI), 0); }
      }
      else if (f.k === 'glow') R.sprite(f.x, f.y, f.z, 2 * f.s, 1.4, 1.1, 0.75, (f.s > 6 ? 0.25 : 0.5) + 0.1 * Math.sin(t * 2), 0);
      else if (f.k === 'star') { R.sprite(f.x, f.y, f.z, 1.5 * f.s, 1, 1.8, 5, 1, 11, 1, t * 0.2); R.sprite(f.x, f.y, f.z, 4 * f.s, 0.3, 0.6, 2, 0.5, 0); }
      else if (f.k === 'smoke' && Math.random() < dt * 6) this.puff(f.x, f.y, f.z, 0.3, 1.2, 0, 4, 1.2 * f.s, [0.1, 0.1, 0.1], 0.4);
      else if (f.k === 'flies') for (let i = 0; i < 14; i++) R.sprite(f.x + Math.sin(t * 0.7 + i * 3) * 4 * f.s, f.y + 1 + Math.sin(t + i) * 0.6, f.z + Math.cos(t * 0.5 + i * 5) * 4 * f.s, 0.08, 3, 4, 1, 0.5 + 0.5 * Math.sin(t * 3 + i * 2), 0);
      else if (f.k === 'mist') for (let i = 0; i < 6; i++) R.sprite(f.x + Math.sin(i * 2.4 + t * 0.05) * 5 * f.s, f.y + 0.8, f.z + Math.cos(i * 2.4) * 5 * f.s, 5 * f.s, 0.5, 0.55, 0.6, 0.12, 1, 0, i, i);
    }
    if (this.blaze) { const b = this.blaze; b.t -= dt; const k = clamp(Math.min(b.t, 6 - b.t) / 0.6, 0, 1), I = (this.vast?.env || sim.mods.candle ? 0.4 : 0.8) * k * (0.9 + 0.1 * Math.sin(t * 13)); fire(b.x, b.y + 0.3, b.z, Math.max(0.05, k)); R.lamp(b.x, b.y + 1.2, b.z, 10, 6 * I, 2.6 * I, 0.8 * I); if (b.t <= 0) this.blaze = null; }
    if (this.fireworks > 0) { this.fireworks -= dt; if (Math.random() < dt * 2.5) { const a = Math.random() * 6.28, c = [[5, 1, 1], [1, 3, 5], [5, 4, 1], [2, 5, 2]][(Math.random() * 4) | 0]; const x = sim.p.x + Math.cos(a) * 30, z = sim.p.z + Math.sin(a) * 30; for (let i = 0; i < 40; i++) { const u = Math.random() * 6.28, v = Math.acos(Math.random() * 2 - 1); this.add({ x, y: 28, z, vx: Math.sin(v) * Math.cos(u) * 12, vy: Math.cos(v) * 12, vz: Math.sin(v) * Math.sin(u) * 12, life: 1.6, max: 1.6, s: 0.25, c, a: 1, shape: 2, add: 1, drag: 1.5, g: 3 }); } } }

    // weather around the camera
    const W = this.weather, cx = cam.eye[0], cy = cam.eye[1], cz = cam.eye[2];
    const inside = L.house && cam.eye[0] > L.house.x0 && cam.eye[0] < L.house.x1 && cam.eye[2] > L.house.z0 && cam.eye[2] < L.house.z1;
    if (W && !(inside && W !== 'ash')) {
      const n = Math.floor((W === 'rain' ? 500 : W === 'snow' ? 400 : W === 'ash' ? 120 : 90) * q), B = W === 'ash' ? 14 : 24;
      const wrapc = (v, c) => c + ((((v - c) % B) + B) % B) - B / 2;
      for (let i = 0; i < n; i++) {
        const h1 = (i * 0.7548776) % 1, h2 = (i * 0.5698403) % 1, h3 = (i * 0.618034) % 1;
        if (W === 'rain') { const x = wrapc(h1 * B + t * 1.5, cx), y = wrapc(h2 * B - t * 16, cy), z = wrapc(h3 * B, cz); R.sprite(x, y, z, 0.008, 0.5, 0.55, 0.65, 0.35, 2, 1, 0, 0, 1, 0.04, 0.35, 0); }
        else if (W === 'snow') { const x = wrapc(h1 * B + Math.sin(t + i) * 0.5 + t * 0.6, cx), y = wrapc(h2 * B - t * (1 + h3), cy), z = wrapc(h3 * B, cz); R.sprite(x, y, z, 0.035, 1.2, 1.2, 1.3, 0.8, 6, 1); }
        else if (W === 'ash') { const x = wrapc(h1 * B + t * 0.1 + Math.sin(t * 0.3 + i) * 0.4, cx), y = wrapc(h2 * B - t * 0.08, cy), z = wrapc(h3 * B + Math.cos(t * 0.2 + i) * 0.4, cz); R.sprite(x, y, z, 0.018, 0.5, 0.5, 0.55, 0.5, 0, 1); }
        else if (W === 'leaves' || W === 'embers') { const em = W === 'embers'; const x = wrapc(h1 * B + t * 1.2 + Math.sin(t + i), cx), y = wrapc(h2 * B + (em ? t : -t) * 1.1, cy), z = wrapc(h3 * B + Math.cos(t * 0.7 + i), cz); em ? R.sprite(x, y, z, 0.04, 5, 1.8, 0.4, 0.9, 0) : R.sprite(x, y, z, 0.06, 0.5, 0.22, 0.06, 0.9, 9, 0, t * 2 + i); }
        else if (W === 'stars' || W === 'motes') { const x = wrapc(h1 * B * 1, cx), y = wrapc(h2 * B + t * 0.3, cy), z = wrapc(h3 * B, cz); R.sprite(x, y, z, 0.05, 1.5, 1.8, 3, 0.4 + 0.4 * Math.sin(t * 2 + i), 0); }
      }
    }
    // particles
    let w = 0;
    for (const a of this.parts) {
      a.life -= dt; if (a.life <= 0) continue; this.parts[w++] = a;
      const k = 1 - a.life / a.max, dr = Math.exp(-(a.drag || 0) * dt);
      a.vx *= dr; a.vy = a.vy * dr - (a.g || 0) * dt; a.vz *= dr; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      const al = a.a * (1 - k * k);
      if (a.shape === 2) R.sprite(a.x, a.y, a.z, a.s, a.c[0], a.c[1], a.c[2], al, 2, 1, 0, 0, 1, a.vx * 0.025, a.vy * 0.025 + 0.001, a.vz * 0.025);
      else if (a.slash) R.sprite(a.x, a.y, a.z, 1, a.c[0], a.c[1], a.c[2], al, 10, 1, a.rot, Math.min(1, k * 2.5), 2, a.s, a.s);
      else R.sprite(a.x, a.y, a.z, a.s * (1 + (a.grow ? k * a.grow : 0)), a.c[0], a.c[1], a.c[2], al, a.shape, a.add, (a.rot || 0) + k, a.seed || 0);
    }
    this.parts.length = w;
    for (const r of this.rings) { r.t += dt; const k = Math.min(1, r.t / r.life), e = 1 - (1 - k) ** 3, rad = lerp(r.r0, r.r1, e); R.sprite(r.x, r.y, r.z, 1, r.c[0] * 1.2, r.c[1] * 1.2, r.c[2] * 1.2, (1 - k) * 0.7, 3, 1, 0, r.w * 0.6, 2, rad, rad); }
    this.rings = this.rings.filter(r => r.t < r.life);
    for (const b of this.bolts) { b.t -= dt; R.sprite((b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2, (b.a[2] + b.b[2]) / 2, b.w || 0.06, b.c[0], b.c[1], b.c[2], 1, 2, 1, 0, 0, 1, (b.b[0] - b.a[0]) / 2, (b.b[1] - b.a[1]) / 2, (b.b[2] - b.a[2]) / 2); }
    this.bolts = this.bolts.filter(b => b.t > 0);
  }
}
