// Turns simulation state into pictures: camera, scenery, figures, effects.
import { Renderer } from './gfx/render.js';
import { mat, loadKit, propMesh, rgb, Mesh, MAT } from './gfx/kit.js';
import { materialSet } from './gfx/materials.js';
import { LIB, loadBody, dropBodies, Figure, POSES, maskOf } from './gfx/actors.js';
import { Fx, surfaceOf, drapeGrid } from './gfx/fx.js';
import { look as makeLook, indirect, DISTRICT_AGE } from './gfx/looks.js';
import { paintSigns } from './gfx/signs.js';
import { BOTS } from './gfx/manifest.js';
import { buildWorld } from './world/index.js';
import { CAST } from './story/cast.js';
import { T, F } from './tuning.js';
import { clamp, damp, lerp, smooth, rng, hash, turn, wrapA } from './util.js';
import { target, waypoint, wayAhead } from './pilot.js';
import { TalkCam, bodyClear } from './talkcam.js';

const GOLD = [2.4, 1.6, 0.6], CYAN = [0.5, 1.5, 2.4], RED = [2.6, 0.35, 0.2], GREEN = [0.6, 2.0, 1.0], BLOOD = [0.3, 0.02, 0.02];
const ROCK = { tint: '#6a625a' };
// what comes down in an avalanche of scrap: prop, scale, resting height
const SCRAP = [['junk0', 0.42, -0.1], ['drum', 0.9, 0.25], ['tyre', 1.0, 0.1], ['barrel', 0.9, 0.25], ['ac', 1.0, 0.2], ['jerry', 1.4, 0.15]];
const lin = (hex, k = 1) => rgb(hex).map(v => (v / 255) ** 2 * k);
// how each hand prop is carried
const HOLD = { teatray: 'tray', dinner: 'tray', sandwich: 'tray', teacup: 'tray', greencup: 'tray', aircup: 'tray', bowl: 'tray', wine: 'tray', clothes: 'carry', parcel: 'carry', laptop: 'carry', tablet: 'carry', clipboard: 'carry', book: 'carry', cube: 'carry', limbpart: 'carry', suitcase: 'side', bucket: 'side', lantern: 'side', spear: 'staff', broom: 'staff', shovel: 'staff', umbrella: 'staff', torch: 'torch', rifle: 'torch' };
const holdPose = k => ({ tray: 'tray', carry: 'carry', side: null, staff: 'staff', torch: 'torch' })[HOLD[k] || 'hold'] ?? (HOLD[k] === 'side' ? null : 'hold');
const scan = (m, u) => { if (m) for (let i = 0; i < m.n; i++) u.add(m.u8[i * 24 + 20]); return u; };
const SHARED = ['gloss', 'paint', 'metal', 'chrome', 'rubber', 'cloth', 'glow', 'clear', 'rust', 'fur', 'brass', 'satin', 'trim', 'wood', 'leather', 'matte', 'rock', 'plain'].map(k => MAT[k]);

export function bodiesFor(ch, W) {
  const kinds = new Set(['valet']);
  for (const c of Object.values(ch.cast || {})) kinds.add(Array.isArray(c) ? c[0] : c);
  if (!ch.noExtras) for (const e of W.extras) if ((!e.only || e.only.includes(ch.id)) && !e.not?.includes(ch.id)) kinds.add(e.kind);
  const txt = JSON.stringify([ch.setup, ch.steps]);
  for (const m of txt.matchAll(/(?:spawn|kind) \w+ (\w+)/g)) kinds.add(m[1]);
  for (const m of txt.matchAll(/crowd \w+:([\w,]+)/g)) m[1].split(',').forEach(k => kinds.add(k));
  for (const s of ch.steps) for (const f of s.foes || []) kinds.add(f[0]);
  const out = new Set();
  for (const k of kinds) { const K = CAST[k]; if (K) { out.add(K.body); if (K.gear) out.add(K.over || 'gear'); } }
  return [...out];
}

// Clearance for a camera looking along `yaw` from behind point A.
function roomBehind(g, A, yaw, pitch, dist) {
  const cp = Math.cos(pitch), e = [A[0] - Math.sin(yaw) * cp * dist, A[1] + Math.sin(pitch) * dist, A[2] - Math.cos(yaw) * cp * dist];
  return Math.min(g.G.clear(A[0], A[1], A[2], ...e), bodyClear(g, A, e)) * dist;
}
// The nearest heading to `yaw` with room for the camera behind it.
function openYaw(g, A, yaw, pitch, dist) {
  const here = roomBehind(g, A, yaw, pitch, dist);
  if (here >= Math.min(dist, T.camCrampedM)) return yaw;
  let best = yaw, score = here;
  for (let i = 1; i <= 8; i++) for (const s of [1, -1]) {
    const a = yaw + s * i * 0.39, r = roomBehind(g, A, a, pitch, dist), v = r - i * 0.12;
    if (v > score + 0.3) { score = v; best = a; }
    if (r >= dist * 0.85 && i < 8) return a;
  }
  return best;
}
export class View {
  constructor(canvas, quality, o = {}) {
    this.canvas = canvas; this.R = new Renderer(canvas, quality, o); this.fx = new Fx(this.R);
    this.opts = { shake: 1, flash: 1, motion: 1, fov: 1, autoCam: true };
    this.scenes = new Map(); this.loading = new Map(); this.figs = new Map(); this.props = new Map();
    this.cam = { yaw: 0, pitch: 0.18, dist: T.camDistM, x: 0, y: 0, z: 0, idle: 0, fov: T.camFov, cur: null, blend: 1 };
    this.time = 0; this.cw = 1; this.ch = 1; this.r = rng(5); this.weather = []; this.talk = new TalkCam();
    this.kit = loadKit(this.R); this.kit.catch(() => {});
    this.fallen = [];
    this.reset();
  }
  resize(w, h, dpr) { this.cw = w; this.ch = h; this.R.resize(w, h, dpr); }
  reset() { this.figs.clear(); this.fx.clear(); this.fallen.length = 0; this.r = rng(5); this.trauma = 0; this.fade = 1; this.flashA = 0; this.flashC = [1, 1, 1]; this.hurtA = 0; this.warpA = 0; this.snap = true; this.eased = null; this.led = null; this.swing = null; this.shift = null; this.sx = this.sy = 0; this.E = null; this.lookKey = ''; this.cine = null; this.cam.cur = null; this.guide = null; this.guideT = 0; this.talk.reset(); }
  dispose() { this.R.dispose(); dropBodies(); this.scenes.clear(); }

  // ------------------------------------------------------------ loading
  load(id) {
    if (this.loading.has(id)) return this.loading.get(id);
    const R = this.R;
    const job = (async () => {
      await this.kit;
      await new Promise(r => setTimeout(r, 0));
      if (R.dead) throw new Error('disposed');
      Mesh.flat = R.q.detail < 2;
      const t0 = performance.now(), W = buildWorld(id, { geo: true, det: R.q.detail }); Mesh.flat = false;
      const used = new Set(SHARED);
      for (const m of W.chunks.values()) scan(m, used);
      for (const g of Object.values(W.groups)) scan(g.mesh, used);
      for (const m of W.movers) scan(m.mesh, used);
      const key = materialSet('', used).layers.join();
      const looks = new Set([W.look, ...W.zones.map(z => z.look).filter(Boolean)]);
      const envs = new Set(); for (const l of looks) { const E = makeLook(l); envs.add(E.env); if (E.vista) envs.add(E.vista); }
      const [set] = await Promise.all([R.loadSet(key, '', used), document.fonts?.load('40px Marker').catch(() => {}), ...[...envs].map(e => R.loadEnv(e))]);
      if (R.dead) throw new Error('disposed');
      const S = { id, W, set, key, all: [], statics: [], groups: {}, movers: [], used: performance.now(), ms: performance.now() - t0 };
      if (W.relief) { S.faces = R.faceTable(W.relief); W.relief = null; }
      S.sign = R.texture(paintSigns(W.signs, R.q.detail > 1 ? 1 : R.q.detail ? 0.75 : 0.5));
      const up = (m, layer = 0) => { const g = R.upload(m); if (g) { g.layer = layer; g.nocast = layer >= 1; g.noref = layer === 1 || layer === 2; S.all.push(g); } return g; };
      for (const m of W.chunks.values()) { const g = up(m, m.layer); if (g) S.statics.push(g); }
      S.marks = []; if (W.decals) for (const m of W.decals.chunks.values()) { const g = up(m, 3); if (g) S.marks.push(g); }
      W.decals = null;
      for (const [k, g] of Object.entries(W.groups)) S.groups[k] = up(g.mesh);
      for (const m of W.movers) S.movers.push({ ...m, gpu: up(m.mesh), mesh: null, M: new Float32Array(16) });
      W.chunks = null; W.signs = null; W.groups = Object.fromEntries(Object.entries(W.groups).map(([k, g]) => [k, { on: g.on }])); W.movers = null;
      this.scenes.set(id, S); this.trim(id);
      return S;
    })();
    this.loading.set(id, job);
    job.catch(e => { this.loading.delete(id); if (!R.dead) console.warn(e); });
    return job;
  }
  async prepare(ch) {
    const S = await this.load(ch.at);
    const envs = new Set(); const add = l => { const E = makeLook(l); envs.add(E.env); if (E.vista) envs.add(E.vista); };
    if (ch.look) add(ch.look);
    for (const m of JSON.stringify([ch.setup, ch.steps]).matchAll(/look (\w+)/g)) add(m[1]);
    const bodies = bodiesFor(ch, S.W);
    await Promise.all([...[...envs].map(e => this.R.loadEnv(e)), ...bodies.map(b => loadBody(this.R, b))]);
    return S;
  }
  trim(keep) {
    const max = this.keepAll ? 99 : 2;
    while (this.scenes.size > max) {
      let worst = null; for (const S of this.scenes.values()) if (S.id !== keep && S !== this.S && (!worst || S.used < worst.used)) worst = S;
      if (!worst) break;
      for (const g of worst.all) this.R.free(g); this.R.gl.deleteTexture(worst.sign); if (worst.faces) this.R.gl.deleteTexture(worst.faces);
      this.scenes.delete(worst.id); this.loading.delete(worst.id);
      if (![...this.scenes.values()].some(o => o.key === worst.key)) this.R.freeSet(worst.key);
    }
  }
  enter(g) {
    this.S = this.scenes.get(g.W.id); this.S.used = performance.now(); this.g = g; this.reset();
    this.cam.yaw = g.p.yaw; this.cam.pitch = 0.16;
  }
  prop(k, o) { const key = k + (o ? JSON.stringify(o) : ''); let m = this.props.get(key); if (m === undefined) { m = this.R.upload(propMesh(k, o)); this.props.set(key, m); } return m; }

  // ------------------------------------------------------------ feedback
  shake(a) { if (F.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(a, c = [1, 1, 1]) { this.flashA = Math.max(this.flashA, a * this.opts.flash); this.flashC = c; }
  handle(g, events) {
    const fx = this.fx, p = g.p;
    for (const e of events) switch (e.type) {
      case 'warp': this.talk.end(); this.fade = 1; this.snap = true; this.cam.yaw = p.yaw; this.fx.clear(); this.fallen.length = 0; this.guide = null; break;
      case 'fade': this.fade = 1; break;
      case 'shake': this.shake(e.k); break;
      case 'flash': this.flash(e.k, e.c ? lin(e.c) : [1, 1, 1]); break;
      case 'fx': fx.play(e.k, e.x, e.y, e.z, e.s, g.G.height(e.x, e.z)); if (e.k === 'boom') this.shake(0.5 * e.s); if (e.k === 'glitch') this.warpA = 1; break;
      case 'hit': fx.play(e.k || 'glint', lerp(p.x, e.x, 0.6), e.y, lerp(p.z, e.z, 0.6), e.perfect ? 1.2 : 0.6); break;
      case 'pickup': fx.play(e.k || 'glint', e.x, e.y, e.z, 0.8); break;
      case 'job': fx.play('burst', e.x, e.y + 1, e.z, 0.6); break;
      case 'use': if (e.kind === 'rec') fx.play('data', e.x, e.y + 1, e.z); break;
      case 'task': fx.ring(p.x, p.y + 0.08, p.z, 0.4, 2.2, 0.6, GOLD, 0.4); break;
      case 'scan': fx.ring(e.x, e.y + 0.3, e.z, 0.5, T.scanRadiusM * 0.6, 1.1, CYAN, 0.5, 0.02); fx.ring(e.x, e.y + 1.2, e.z, 0.3, 6, 0.5, CYAN, 0.5); if (e.n) for (const a of g.S?.foes || []) if (a.foe.st === 'stun') fx.play('zap', a.x, a.y + 1, a.z); break;
      case 'dodge': if (this.E?.outdoor) fx.burst(p.x, p.y + 0.1, p.z, 6, { c: [0.4, 0.36, 0.3], sp: 1.2, life: 0.6, size: 0.25, shape: 12, add: false, a: 0.3 }); break;
      case 'perfectDodge': fx.ring(p.x, p.y + 1, p.z, 0.5, 3, 0.4, CYAN, 0.6); break;
      case 'hurt': this.shake(T.traumaPerHit); this.hurtA = 1; fx.play('sparks', p.x, p.y + 1.2, p.z, 1); { const f = this.figs.get('me'); if (f) f.flinch = 1; } break;
      case 'strike': fx.play('dust', e.x, e.y + 0.2, e.z, 0.7); break;
      case 'shot': fx.flash(e.x, e.y, e.z, 0.8, 0.08, [4, 2.5, 1]); break;
      case 'blast':
        if (e.k === 'rubble' || e.k === 'debris') { fx.play('rubble', e.x, e.y + 0.3, e.z, 1.2, e.y); if (this.fallen.length < 8) this.fallen.push({ x: e.x, y: e.y, z: e.z, t: 0, M: [0, 1, 2].map(() => new Float32Array(16)) }); }
        else if (e.k === 'zap') { fx.play('zap', e.x, e.y + 0.5, e.z, 2); fx.ring(e.x, e.y + 0.1, e.z, 0.3, e.r, 0.4, CYAN); }
        else if (e.k === 'steam') fx.play('steam', e.x, e.y + 0.3, e.z, 2.5);
        else if (e.k === 'glitch') { fx.play('glitch', e.x, e.y + 0.8, e.z, 2); fx.ring(e.x, e.y + 0.1, e.z, 0.3, e.r, 0.4, RED); }
        else fx.play('boom', e.x, e.y + 0.5, e.z, 0.8, e.y);
        this.shake(clamp(0.5 - Math.hypot(e.x - p.x, e.z - p.z) * 0.04, 0, 0.5)); break;
      case 'strain': if (this.r() < 0.4) fx.play('sparks', p.x, p.y + 1.3, p.z, 0.4); break;
      case 'wrong': this.warpA = 0.5; break;
      case 'fail': this.shake(0.6); break;
    }
  }

  // ------------------------------------------------------------ camera
  orbit(dx, dy) { this.swing = null; this.cam.yaw -= dx; this.cam.pitch = clamp(this.cam.pitch + dy, T.camMinPitch, T.camMaxPitch); if (dx || dy) this.cam.idle = 0; }
  zoneAt(x, z) { let best = null; for (const q of this.S.W.zones) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) best = q; return best; }

  camera(g, dt) {
    const c = this.cam, p = g.p, G = g.G, room = g.roomAt(p.x, p.z);
    const asp = this.cw / this.ch, portrait = asp < 1;
    let dist = (room ? T.camIndoorM : T.camDistM) * (portrait ? 1.25 : 1) * (this.zone?.cam || 1), h = T.camHeightM, fov = T.camFov * this.opts.fov;
    if (portrait) fov *= 1.25;
    if (p.ride) { dist = p.ride.K.cam?.[0] ?? 7 + p.ride.r * 2.6; h = p.ride.K.cam?.[1] ?? p.ride.h * 0.7; }
    if (g.S?.foes?.length || g.hazards.length) dist *= 1.25;
    const tx = p.ride ? p.ride.x : p.x, ty = (p.ride ? p.ride.y : p.y) + h, tz = p.ride ? p.ride.z : p.z;
    if (this.snap) { c.x = tx; c.y = ty; c.z = tz; c.dist = dist; c.cur = null; if (!p.ride && !this.override && !this.noCine && !this.keepYaw && this.opts.autoCam) c.yaw = openYaw(g, [tx, ty, tz], c.yaw, c.pitch, dist); this.keepYaw = false; }
    c.x = damp(c.x, tx, p.ride ? 30 : T.camFollowK * 1.5, dt); c.z = damp(c.z, tz, p.ride ? 30 : T.camFollowK * 1.5, dt); c.y = damp(c.y, ty, T.camHeightK, dt);
    c.idle += dt;
    // an escape or a guided walk opens looking the way it goes
    if (g.S !== this.led && g.S?.phase === 'main' && !g.locked && !g.dlg) {
      this.led = g.S; this.swing = null;
      const w = F.autoCam && this.opts.autoCam && !this.override && !this.noCine ? wayAhead(g) : null;
      if (w !== null && Math.abs(wrapA(w - c.yaw)) > T.camLeadRad) {
        const y = openYaw(g, [tx, ty, tz], w, c.pitch, dist);
        if (this.snap || (this.cine && this.cine.out === undefined && this.cine.last.cut)) { c.yaw = y; this.snap = true; } else this.swing = { y, t: T.camLeadS };
      }
    }
    if (this.swing) { c.yaw = turn(c.yaw, this.swing.y, 4, dt); if ((this.swing.t -= dt) <= 0) this.swing = null; }
    if (F.autoCam && this.opts.autoCam && c.idle > T.camAutoDelayS) {
      if (p.ride) { c.yaw = turn(c.yaw, p.ride.yaw, 2.5, dt); c.pitch = damp(c.pitch, 0.2, 2, dt); }
      else if (p.speed > 2 && Math.abs(wrapA(p.yaw - c.yaw)) < 2) c.yaw = turn(c.yaw, p.yaw, T.camAutoK * 0.5, dt);
    }
    if (this.snap && p.ride) c.yaw = p.ride.yaw;
    fov += (p.running || p.ride ? T.camRunFov : 0) * this.opts.motion;
    c.fov = damp(c.fov, fov, 3, dt);
    const dir = pt => { const cp = Math.cos(pt); return [-Math.sin(c.yaw) * cp, Math.sin(pt), -Math.cos(c.yaw) * cp]; };
    const sh = p.ride || portrait ? 0 : T.camShoulderM, rx = -Math.cos(c.yaw) * sh, rz = Math.sin(c.yaw) * sh;
    let ax = c.x + rx, ay = c.y, az = c.z + rz;
    if (sh && G.clear(c.x, c.y, c.z, ax, ay, az) < 1) { ax = c.x; az = c.z; }
    const A = [ax, ay, az], far = d => [ax + d[0] * dist, ay + d[1] * dist, az + d[2] * dist];
    // rise over a vehicle standing behind the valet
    let lift = 0;
    if (!p.ride && bodyClear(g, A, far(dir(c.pitch))) < 1) for (const l of [0.35, 0.7]) { const e = far(dir(Math.min(1.3, c.pitch + l))); if (bodyClear(g, A, e) >= 1 && G.clear(ax, ay, az, ...e) >= 1) { lift = l; break; } }
    c.lift = this.snap ? lift : damp(c.lift || 0, lift, lift > (c.lift || 0) ? 8 : 2.5, dt);
    const [dx, dy, dz] = dir(Math.min(1.3, c.pitch + c.lift));
    let want = dist;
    if (!p.ride) { const e = far([dx, dy, dz]), k = Math.min(G.clear(ax, ay, az, ...e), bodyClear(g, A, e)); want = Math.max(0.6, dist * k - (k < 1 ? 0.15 : 0)); }
    if (room && dy > 0) want = Math.min(want, Math.max(0.6, (room.y + room.h - 0.25 - ay) / dy));
    c.dist = this.snap || want < c.dist ? want : damp(c.dist, want, 4, dt);
    let out = { eye: [ax + dx * c.dist, ay + dy * c.dist, az + dz * c.dist], at: [ax, ay, az], fov: c.fov };

    // directed shots
    let cine = null;
    if (g.shot) { const s = g.shot, a = s.a + (s.t / s.dur - 0.5) * 0.5 * this.opts.motion, d = s.d * (1.1 - 0.15 * s.t / s.dur); cine = { key: s, eye: [s.x + Math.sin(a) * d, s.y + d * s.el, s.z + Math.cos(a) * d], at: [s.x, s.y, s.z], fov: 0.8, cut: true }; cine.eye[1] = Math.max(cine.eye[1], G.height(cine.eye[0], cine.eye[2]) + 0.8); }
    if (!(g.dlg || g.ask)) this.talk.end();
    else if (!g.shot && !p.ride && !this.noCine) {
      cine = this.talk.frame(g, dt, portrait, this.opts.motion);
      // with nobody to frame, at least step out from behind the valet's head
      if (!cine && this.eased !== g.S && this.opts.autoCam) { this.eased = g.S; if (want < T.camCrampedM) { const y = openYaw(g, [c.x, c.y, c.z], c.yaw, c.pitch, dist); if (y !== c.yaw) { c.yaw = y; this.snap = true; return this.camera(g, dt); } } }
    }
    if (cine) {
      if (!this.cine || this.cine.key !== cine.key) { this.cine = { key: cine.key, from: c.cur, t: cine.cut || !c.cur ? 1 : 0 }; if (cine.cut) this.cine.t = 1; }
      this.cine.t = Math.min(1, this.cine.t + dt / T.camBlendS); this.cine.last = cine;
      out = this.mix(this.cine.from, cine, smooth(this.cine.t));
    } else if (this.cine) {
      if (this.cine.out === undefined) { this.cine.out = this.cine.last.cut ? 1 : 0; this.cine.from = c.cur; }
      this.cine.out += dt / T.camBlendS;
      if (this.cine.out >= 1 || this.snap) this.cine = null; else out = this.mix(this.cine.from, out, smooth(this.cine.out));
    }
    c.cur = out; this.snap = false;
    return out;
  }
  mix(a, b, t) { if (!a || t >= 1) return b; return { eye: a.eye.map((v, i) => lerp(v, b.eye[i], t)), at: a.at.map((v, i) => lerp(v, b.at[i], t)), fov: lerp(a.fov, b.fov, t), dof: b.dof }; }
  // ------------------------------------------------------------ figures
  fig(id, a) {
    let f = this.figs.get(id);
    if (f && f.kind === a.kind) return f;
    const K = a.K, def = LIB.bodies.get(K.body);
    if (!def) { loadBody(this.R, K.body).catch(() => {}); return null; }
    f = new Figure(def, { ...(K.look || {}), wear: a.wear, ...(a.look || {}) });
    f.kind = a.kind; f.seed = this.figs.size * 1.7; f.t = this.figs.size * 0.77; f.phase = (this.figs.size * 0.37) % 1;
    if (def.human && id !== 'me') { const q = rng(hash(this.figs.size, 977)); f.t = q() * 20; f.phase = q(); f.tempo = q.range(0.86, 1.14); } /* crowds keep out of step */ f.M = new Float32Array(16); f.amb = [0, 0, 0, -1]; f.acc = 0;
    if (K.gear) { const gn = K.over || 'gear', gd = LIB.bodies.get(gn); if (gd) { f.gear = gd; f.gmask = maskOf(gd, K.gear); } else { loadBody(this.R, gn).catch(() => {}); return null; } }
    this.figs.set(id, f); return f;
  }
  drawActor(g, a, dt, eye) {
    if (a.hidden) return;
    const R = this.R, K = a.K, y = a.y + (a.lift || 0);
    const d = Math.hypot(a.x - eye[0], a.z - eye[2]), rad = Math.max(a.h, a.r * 2, 1.5);
    const far = (R.q.detail > 1 ? 110 : R.q.detail ? 70 : 40) * (K.big ? 4 : 1);
    if (d > far || a.inCab && (a.ride || a.on) || a.filler && R.q.detail < 2 && d > 14) return;
    if (!R.visible(a.x, y + a.h / 2, a.z, rad + 1) && d > 12) return;
    const f = this.fig(a.id, a); if (!f) return;
    const away = this.time - f.seen > 0.5; f.seen = this.time;
    const wk = a.wear.join(); if (f.wk !== wk) { f.wk = wk; f.wear(a.wear); }
    if (a.grime) f.o.wear = [a.grime[0], a.grime[1], a.grime[2] ?? 1, f.def.meta.detail ?? 1];
    const s = f.s ||= {};
    s.x = a.x; s.y = y; s.z = a.z; s.yaw = a.yaw; s.speed = a.speed; s.clip = null; s.clipT = undefined; s.pose = null; s.over = null; s.upper = null; s.rate = 1; s.look = 0; s.lookP = 0; s.lean = 0; s.clipId = ''; s.fade = away ? 0 : undefined; // changes made out of sight have already happened
    if (f.def.human) {
      const seated = a.ride || a.on;
      let pose = seated ? a.seatPose : a.pose, over = f.ov ||= []; over.length = 0;
      if (a.clip && !seated) { s.clip = a.clip; s.clipT = a.clipT; }
      else if (pose && POSES[pose]?.full) s.pose = pose;
      else if (pose && POSES[pose]) over.push(pose);
      if (!over.length && !s.pose && !s.clip) { if (a.hold) { const hp = holdPose(a.hold); if (hp) over.push(hp); } else if (K.look?.over) over.push(...K.look.over); }
      if (a.gesture && POSES[a.gesture]) { if (over.length && !['nod', 'shake'].includes(a.gesture)) over.length = 0; over.push(a.gesture); }
      else if (a.talkT > 0 && !over.length && !s.clip) { s.upper = 'talk'; s.upperW = a.act ? a.act.energy : a === g.p ? 0.5 : 1; }
      if (a.talkT > 0 && a.act) { s.lookP = a.act.pitch + (0.4 - this.lvl) * 0.1 * a.act.energy; s.lean = a.act.lean; }
      if (a === g.p) {
        if (a.dodgeT > 0) { s.clip = 'dash'; s.clipT = (1 - a.dodgeT / T.dodgeS) * 0.5; s.clipId = a.dodgeN; s.fade = 0.06; over.length = 0; }
        else if (g.down) { s.clip = 'knock'; s.clipT = 1.7 - g.down.t; }
        else if (a.hurtT < 0.3) { s.upper = 'hit'; s.upperT = a.hurtT; s.upperW = 1; } else s.upperT = undefined;
        s.lean += clamp(a.speed * 0.012, 0, 0.08);
      } else s.upperT = undefined;
      if (a.foe) {
        const st = a.foe.st;
        if (st === 'wind') { s.clip = 'lungeWind'; s.clipT = a.foe.t; } else if (st === 'rest' && a.foe.t < 0.5) { s.clip = 'heavy'; s.clipT = 0.2 + a.foe.t; } else if (st === 'stun') { s.clip = 'stun'; }
      }
      s.over = over;
      // notice the player, or whoever is speaking
      const spk = g.dlg?.line?.sp.actor;
      let at = null;
      if (a === g.p) at = spk && spk !== a ? spk : g.near?.t.actor || null; else if (!a.foe && !seated) at = spk && spk !== a ? spk : (Math.hypot(g.p.x - a.x, g.p.z - a.z) < T.noticeM ? g.p : null);
      if (at && pose !== 'lie' && a.clip !== 'die') { const rel = wrapA(Math.atan2(at.x - a.x, at.z - a.z) - a.yaw); if (Math.abs(rel) < 1.9) s.look = rel; }
    } else {
      Object.assign(s, a.st);
      for (const k in a.st) if (typeof a.st[k] === 'number') { const cur = (f.sm ||= {})[k] ?? a.st[k]; f.sm[k] = s[k] = k === 'press' ? approachN(cur, a.st[k], dt * 3) : damp(cur, a.st[k], 3, dt); }
      if (a.st.auto) s.press = Math.max(0, Math.sin(this.time * a.st.auto) * 1.4 - 0.4);
      const lv = this.lvl, en = a.act ? a.act.energy : 0.8;
      s.act = a.strike > 0 || a.foe?.st === 'wind' ? 1 : a.talkT > 0 ? (0.3 + 0.5 * lv) * en : a.st.act || 0;
      s.talk = a.talkT > 0 ? 0.5 + 1.4 * lv : 0.3;
      if (K.big && !(a.strike > 0) && !a.foe) { f.actS = f.actS === undefined || away ? s.act : damp(f.actS, s.act, 5, dt); f.talkS = f.talkS === undefined || away ? s.talk : damp(f.talkS, s.talk, 5, dt); s.act = f.actS; s.talk = f.talkS; } // great limbs cannot snap
      if (!K.big && !a.foe && Math.hypot(g.p.x - a.x, g.p.z - a.z) < 8) s.look = clamp(wrapA(Math.atan2(g.p.x - a.x, g.p.z - a.z) - a.yaw), -1.2, 1.2);
      if (K.body === 'judge') s.look = clamp(wrapA(Math.atan2(g.p.x - a.x, g.p.z - a.z) - a.yaw), -0.7, 0.7);
      if (K.big && a.K.body === 'king') s.look = clamp(wrapA(Math.atan2(g.p.x - a.x, g.p.z - a.z) - a.yaw), -0.6, 0.6);
    }
    // distant figures animate at a lower rate
    f.acc += dt;
    const every = d > 45 ? 4 : d > 25 ? 2 : 1;
    if (!f.init || (this.frameN + (f.seed | 0)) % every === 0 || a.speed > 3) { f.update(f.acc, s); f.acc = 0; }
    const o = f.o; o.lod = d > (K.big ? 60 : 16) || R.q.lod ? 1 : 0; o.alpha = a.alpha; o.rim = null; o.tint = null;
    if (a !== g.p && a !== g.p.ride && (K.big || a.r >= 0.9) && !K.frame && K.body !== 'hatch' && d < 14 && this.cine?.last?.who !== a) { const B = BOTS[K.body]; if (B && B.hi[1] < 6) { const cs = Math.cos(a.yaw), sn = Math.sin(a.yaw), ex = eye[0] - a.x, ez = eye[2] - a.z, lx = ex * cs - ez * sn, lz = ex * sn + ez * cs, gap = Math.max(B.lo[0] - lx, lx - B.hi[0], B.lo[2] - lz, lz - B.hi[2], eye[1] - y - B.hi[1]); if (gap < 0.3) o.alpha *= clamp((gap + 0.1) / 0.4, 0, 1); } }
    if (a !== g.p && !K.big && !K.fixed) { const near = Math.hypot(a.x - eye[0], a.z - eye[2]) - a.r; if (near < 0.9 && eye[1] < y + a.h + 0.5 && this.cine?.last?.who !== a) o.alpha *= clamp((near - 0.3) / 0.6, 0, 1); }
    if (a === g.p) { if (this.cam.dist < 1.1 && !this.cine) o.alpha = clamp((this.cam.dist - 0.5) / 0.6, 0, 1); else if (this.cine?.last?.who && this.cine.last.who !== a && this.cine.out === undefined && d < 1.3) o.alpha = clamp((d - 0.7) / 0.6, 0, 1); if (a.hurtT < 0.12) o.tint = [0.3 * this.opts.flash, 0.05, 0.03]; }
    if (a.foe) { o.rim = a.foe.st === 'stun' ? [0.4, 1.2, 2, 1] : [1.6, 0.3, 0.2, a.foe.st === 'wind' ? 1.4 : 0.5]; }
    else if (g.near?.t.actor === a) o.rim = [1.4, 1.0, 0.5, 0.5];
    if (a.rim) o.rim = a.rim;
    if (a.ghost) { o.rim = [0.4, 1.2, 2, 1.5]; o.tint = [0.02, 0.08, 0.15]; }
    const E = this.E, b = E.outdoor ? 0 : Math.min(1.5, this.S.W.field(a.x, y + 1.2, a.z)) * 0.6;
    f.amb[0] = E.bakeCol[0] * b; f.amb[1] = E.bakeCol[1] * b; f.amb[2] = E.bakeCol[2] * b; o.amb = b > 0.01 ? f.amb : null;
    if (o.alpha < 0.03) return;
    R.skin(f.gpu, f.bones, o);
    if (f.gear) R.skin(f.gear.gpu, f.bones, f.go ||= { mask: f.gmask, dye: K.gdye, wear: K.over ? [f.gear.meta.grime ?? 0.3, 0, 1, 1] : [0.4, 0, 1, 1], amb: f.amb });
    if (f.go) { f.go.alpha = o.alpha; f.go.lod = o.lod; }
    if (a.hold && f.def.human && o.alpha > 0.5) this.drawHeld(f, a);
    if (d < 40 && !a.lift) { const r = Math.max(0.45, a.r * 1.3); R.sprite(0, a.x, a.y + 0.04, a.z, 1, 0, 0, 0, R.sm ? 0.35 : 0.55, 16, K.big ? r * 0.8 : r, K.big ? r * 1.5 : r, 0, -a.yaw, 0, 3); }
    if (f.step && a === g.p) this.onStep?.(a);
  }
  drawHeld(f, a) {
    const k = a.hold, m = this.prop(k); if (!m) return;
    const mode = HOLD[k] || 'hold', R = f.joint('handR', this.j1 ||= [0, 0, 0]), c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    let x = R[0] + s * 0.08, y = R[1], z = R[2] + c * 0.08, rx = 0;
    if (mode === 'carry') { const L = f.joint('handL', this.j2 ||= [0, 0, 0]); x = (L[0] + R[0]) / 2 + s * 0.12; y = (L[1] + R[1]) / 2 - 0.03; z = (L[2] + R[2]) / 2 + c * 0.12; if (k === 'tablet' || k === 'clipboard') rx = 0.6; }
    else if (mode === 'tray') y += 0.03;
    else if (mode === 'side') y -= k === 'suitcase' ? 0.45 : 0.32;
    else if (mode === 'staff') { if (k === 'umbrella') y -= 0.1; }
    else if (mode === 'hold') { y += 0.02; rx = k === 'duster' ? 0.6 : 0.3; }
    this.R.draw(m, mat(x, y, z, a.yaw + (k === 'suitcase' ? Math.PI / 2 : 0), 1, rx, 0, f.M), { cast: false });
  }

  // ------------------------------------------------------------ frame
  envFor(g) {
    const z = this.zone, name = (z?.look && !(g.ch.lookAll || (z.soft && g.look !== g.W.look))) ? z.look : g.look;
    const key = name + g.W.id + (z?.env ? z.x0 : '');
    if (key !== this.lookKey) {
      const E = makeLook(name, { ...(g.W.env?.[name] || {}), ...(z?.env || {}) });
      for (const e of [E.env, E.vista]) if (e && !this.R.envs.get(e)?.ready) { this.R.loadEnv(e).catch(() => {}); if (this.E) return this.E; }
      if (E.outdoor && DISTRICT_AGE[g.W.id]) E.age = DISTRICT_AGE[g.W.id];
      E.set = this.S.set; E.base = { ...E.post }; if (z?.y !== undefined && E.mirrorY === 0) E.mirrorY = z.y;
      if (this.E && this.lookKey && this.E.name !== name) this.fade = Math.max(this.fade, 0.6);
      this.E = E; this.lookKey = key;
    }
    return this.E;
  }
  draw(g, dt, rdt = dt) {
    const R = this.R, S = this.S; if (!S || !g) return;
    this.time += dt; this.frameN = (this.frameN || 0) + 1;
    this.lvl = damp(this.lvl || 0, this.voice >= 0 ? this.voice : 0.5 + 0.4 * Math.sin(this.time * 6), 10, dt);
    const p = g.p;
    this.zone = this.zoneAt(p.x, p.z);
    const E = this.envFor(g);
    let cam = this.camera(g, rdt);
    if (this.override) cam = this.override(g, this, cam) || cam;
    // shake
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * rdt);
    const tr = this.trauma * this.trauma * this.opts.shake, t = this.time;
    const eye = [...cam.eye], at = [...cam.at];
    if (tr > 0) { const n = (k) => Math.sin(t * 37 * k) * Math.sin(t * 23.3 + k); eye[0] += n(1) * tr * T.shakeM; eye[1] += n(1.3) * tr * T.shakeM; at[1] += n(0.7) * tr * T.shakeM * 2; at[0] += n(1.7) * tr * T.shakeM * 2; }
    // slide the picture aside while choices occupy an edge
    const [wx, wy] = this.shift && !this.override ? this.shift : [0, 0];
    this.sx = damp(this.sx, wx, 6, rdt); this.sy = damp(this.sy, wy, 6, rdt);
    const C = this.C = { eye, at, fov: cam.fov, shiftX: Math.abs(this.sx) > 1e-3 ? this.sx : 0, shift: Math.abs(this.sy) > 1e-3 ? -this.sy : 0, near: 0.1, far: E.outdoor ? 4000 : 600, focus: cam.focus || (cam.subj && Math.hypot(cam.subj[0] - p.x, cam.subj[2] - p.z) > 6 ? cam.subj : [p.x, p.y, p.z]), dof: this.opts.dof === false ? null : cam.dof || (this.override || R.q.detail < 2 ? null : this.playDof(eye, at, E)) };
    R.sign = S.sign; R.faces = S.faces; R.begin(C);
    const cull = R.q.detail > 1 ? 1e9 : R.q.detail ? 500 : 220, small = R.q.detail > 1 ? 90 : 55;
    for (const m of S.statics) {
      if (m.layer === 9) { if (this.zone?.apart) continue; }
      else { const d = Math.hypot(m.c[0] - eye[0], m.c[2] - eye[2]) - m.r; if (d > (m.layer === 2 ? small : cull)) continue; }
      R.draw(m);
    }
    for (const m of S.marks) if (Math.hypot(m.c[0] - eye[0], m.c[2] - eye[2]) - m.r < 55) R.mark(m);
    for (const k in S.groups) if (g.groups[k]) R.draw(S.groups[k]);
    for (const m of S.movers) {
      if (m.tag && !g.groups[m.tag]) continue;
      const u = t * (m.speed || 1) + (m.ph || 0);
      if (m.kind === 'spin') mat(m.x, m.y, m.z, m.axis === 'x' || m.axis === 'z' ? m.ry || 0 : u, 1, m.axis === 'x' ? u : 0, m.axis === 'z' ? u : 0, m.M);
      else if (m.kind === 'bob') mat(m.x, m.y + Math.sin(u) * (m.amp || 0.3), m.z, m.ry || 0, 1, 0, 0, m.M);
      else { const k = m.loop ? (u % 1) : 0.5 - 0.5 * Math.cos(u); mat(m.x + m.d[0] * k, m.y + m.d[1] * k, m.z + m.d[2] * k, m.ry || 0, 1, 0, 0, m.M); }
      R.draw(m.gpu, m.M);
    }
    // lights
    const W = S.W, lk = E.lightK ?? 1;
    for (const l of W.lights) {
      if (Math.abs(l[0] - C.focus[0]) > 50 || Math.abs(l[2] - C.focus[2]) > 50 || (l[7] && !g.groups[l[7]])) continue;
      const k = lk * (l[8] ? 0.8 + 0.2 * Math.sin(t * 11 + l[0]) * Math.sin(t * 7.3 + l[2]) : 1) * (E.pulse ? 0.6 + 0.4 * Math.sin(t * 5) : 1);
      R.light(l[0], l[1], l[2], l[3], l[4] * k, l[5] * k, l[6] * k);
    }
    if (E.heroKey && C.focus[0] === p.x && C.focus[2] === p.z) { // a soft key kept at a steady distance, up and to one side of the lens
      const k = E.heroKey, dx = eye[0] - p.x, dz = eye[2] - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      R.lights.push([p.x + ux * 2 + uz * 1.2, p.y + 3, p.z + uz * 2 - ux * 1.2, 8, k[0] * 1.2, k[1] * 1.2, k[2] * 1.2, 0, 100]);
    }
    for (const q of W.glows) if (Math.abs(q[0] - eye[0]) < 120 && Math.abs(q[2] - eye[2]) < 120) R.sprite(1, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7] * Math.min(1.5, 0.4 + lk));
    if (R.q.detail) {
      for (const b of W.blobs) if (Math.abs(b[0] - eye[0]) < 30 && Math.abs(b[2] - eye[2]) < 30) R.sprite(0, b[0], b[1], b[2], 1, 0, 0, 0, 0.4, 16, b[3], b[4], 0, b[5], 0, 3);
      if (R.pVol) {
        const day = E.outdoor ? 0 : clamp((E.vistaGain ?? 1) / 1.6, 0, 1.3);
        for (const s of W.shafts) if (Math.abs(s[0] - eye[0]) < 50 && Math.abs(s[2] - eye[2]) < 50) { const k = s[10] * 1.0; R.beam(s[0], s[1], s[2], s[3], s[4], s[5], s[6] * 1.2, s[7] * k, s[8] * k, s[9] * k); }
        for (const s of W.beams) if (Math.abs(s[0] - eye[0]) < 40 && Math.abs(s[2] - eye[2]) < 40) {
          const k = s[10] * (s[11] === 1 ? day : s[11] === 2 ? (E.outdoor ? clamp(lk - 0.6, 0, 1) : 0) : E.outdoor ? 0 : 1) * (E.air?.[1] ?? 0.7);
          if (k > 0.002) R.beam(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7] * k, s[8] * k, s[9] * k);
        }
      }
      for (const s of W.shafts) if (Math.abs(s[0] - eye[0]) < 60 && Math.abs(s[2] - eye[2]) < 60) {
        // a shaft seen from within would only veil the picture
        const ex = eye[0] - s[0], ey = eye[1] - s[1], ez = eye[2] - s[2], u = clamp((ex * s[3] + ey * s[4] + ez * s[5]) / (s[3] ** 2 + s[4] ** 2 + s[5] ** 2 || 1), 0, 1);
        const k = clamp((Math.hypot(ex - s[3] * u, ey - s[4] * u, ez - s[5] * u) - s[6]) / 3, 0, 1);
        if (k > 0) R.sprite(1, s[0] + s[3] / 2, s[1] + s[4] / 2, s[2] + s[5] / 2, s[6], s[7], s[8], s[9], s[10] * k * (R.pVol ? 0.4 : 1), 8, s[3] / 2, s[4] / 2, s[5] / 2, 0, 0, 1);
      }
    }
    this.emitters(g, dt, eye);

    // figures
    this.drawActor(g, p, dt, eye);
    for (const a of g.actors.values()) this.drawActor(g, a, dt, eye);
    for (const a of g.peers.values()) this.drawActor(g, a, dt, eye);
    if (this.frameN % 120 === 0) for (const [id, f] of this.figs) if (t - f.seen > 10) this.figs.delete(id);

    this.markers(g, dt);
    for (const f of this.fallen) { f.t += dt; this.rubble(f, 1, Math.max(0, f.t - 1.2)); }
    if (this.fallen.length && this.fallen[0].t > 2.4) this.fallen = this.fallen.filter(f => f.t <= 2.4);
    this.drawWeather(g, dt, eye);
    this.fx.update(dt); this.fx.glare = this.glare ?? this.opts.flash; this.fx.draw();
    this.extra?.(R, g);

    // grade
    this.fade = Math.max(0, this.fade - rdt * 2.5); this.flashA = Math.max(0, this.flashA - rdt * 3); this.hurtA = Math.max(0, this.hurtA - rdt * 2); this.warpA = Math.max(0, this.warpA - rdt * 1.5);
    const P = E.post;
    P.fade = Math.max(this.fade, this.fadeHold || 0); P.flash = this.flashA; P.flashCol = this.flashC;
    P.hurt = Math.max(this.hurtA * 0.6 * this.opts.flash, p.hp < 30 ? 0.25 + 0.1 * Math.sin(t * 4) : 0) ;
    P.warp = (this.warpA + (g.warpFx || 0)) * this.opts.motion; P.aberr = this.warpA * 0.5 * this.opts.motion + (g.slow > 0 ? 0.2 : 0);
    P.sat = E.base.sat * (g.slow > 0 ? 0.6 : 1) * (g.down ? 0.3 : 1);
    E.time = t; E.shadowC = C.focus;
    if (!E.outdoor) { // indoors the edge light follows the lens, from behind and to one side
      const dx = at[0] - eye[0], dz = at[2] - eye[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, k = E.key;
      k[0] = ux * 0.62 - uz * 0.55; k[1] = 0.56; k[2] = uz * 0.62 + ux * 0.55;
    }
    if (W.albedo) {
      const fc = C.focus, ga = W.albedo.ground(fc[0], fc[2], this.ga ||= [0, 0, 0]), wa = W.albedo.wall(fc[0], fc[2], this.wa ||= [0, 0, 0]);
      const sm = E.alb ||= [...ga, ...wa]; for (let i = 0; i < 6; i++) sm[i] = damp(sm[i], i < 3 ? ga[i] : wa[i - 3], 2, rdt);
      indirect(E, sm.slice(0, 3), sm.slice(3), g.G.height(fc[0], fc[2]), [at[0] - eye[0], 0, at[2] - eye[2]]);
    }
    if (this.envMod) this.envMod(E);
    R.render(E);
  }
  // In play only the far distance softens.
  playDof(eye, at, E) {
    const d = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]), o = this.pd ||= [0, 0, 0, 0];
    o[0] = d; o[1] = E.outdoor ? T.dofPlayRangeM : T.dofPlayIndoorM; o[2] = T.dofPlayPx; o[3] = 0;
    return o;
  }
  emitters(g, dt, eye) {
    const fx = this.fx, r = this.r, R = this.R;
    for (const e of this.S.W.emitters) {
      if ((e.tag && !g.groups[e.tag]) || Math.abs(e.x - eye[0]) > (e.far || 70) || Math.abs(e.z - eye[2]) > (e.far || 70)) continue;
      const s = e.s;
      if (e.kind === 'fire') {
        for (let i = 0; i < 3; i++) R.sprite(1, e.x + Math.sin(i * 2 + e.x) * 0.15 * s, e.y + (0.25 + i * 0.12) * s, e.z + Math.cos(i * 2) * 0.15 * s, (0.45 - i * 0.08) * s, 2.6, 1.1, 0.3, 0.8, 15, 0, 0, 0, 0, i * 0.37 + e.x, 0);
        R.sprite(1, e.x, e.y + 0.4 * s, e.z, 2.2 * s, 1.5, 0.6, 0.2, 0.18);
        if (r() < dt * 6 * fx.scale) fx.add({ x: e.x, y: e.y + 0.4 * s, z: e.z, vx: r.range(-0.4, 0.4), vy: r.range(1, 2.5), vz: r.range(-0.4, 0.4), life: 1.5, s0: 0.03, c: [3, 1.2, 0.3] });
        if (r() < dt * 2 * fx.scale) fx.add({ x: e.x, y: e.y + 1 * s, z: e.z, vx: 0.3, vy: 1.2, life: 4, s0: 0.4 * s, s1: 1.6 * s, c: [0.1, 0.1, 0.1], a: 0.25, add: false, shape: 12, p1: r(), vr: 0.2 });
      } else if (e.kind === 'smoke' || e.kind === 'steam') {
        if (r() < dt * (e.rate || 2.5) * fx.scale) { const st = e.kind === 'steam'; fx.add({ x: e.x + r.range(-0.3, 0.3) * s, y: e.y, z: e.z + r.range(-0.3, 0.3) * s, vx: (e.vx ?? 0.6) * s * 0.5, vy: (st ? 1.5 : 2) * Math.sqrt(s), vz: 0.2, life: st ? 2.5 : 7, s0: 0.5 * s, s1: (st ? 1.6 : 4) * s, c: e.c || (st ? [0.7, 0.72, 0.75] : [0.08, 0.075, 0.07]), a: e.a || (st ? 0.25 : 0.4), add: false, shape: 12, p1: r(), vr: 0.1 }); }
      } else if (e.kind === 'sparks') { if (r() < dt * 1.5) fx.play('sparks', e.x, e.y, e.z, 0.5 * s, e.y - 3); }
      else if (e.kind === 'beacon') R.sprite(1, e.x, e.y, e.z, 3 * s, ...(e.c || [3, 0.3, 0.2]), Math.sin(this.time * 3 + e.x) > 0.2 ? 1 : 0.1);
      else if (e.kind === 'beam') R.sprite(1, e.x, e.y + 20 * s, e.z, 1.5 * s, ...(e.c || [1, 0.8, 0.5]), 0.25, 8, 0, 20 * s, 0, 0, 0, 1);
    }
  }
  // a round marker on the ground, following its slope
  mark(o, add, x, y, z, lift, r, c, a, shape, p1) {
    const S = this.S, G = this.g.G; S.surf ||= surfaceOf(S.W);
    let D = o.drape;
    if (!D || D.x !== x || D.z !== z || D.r !== r) D = o.drape = drapeGrid(S.surf, (u, v) => G.height(u, v), x, y, z, r, this.R.q.detail > 1 ? 14 : 8);
    this.R.draped(add, D, lift, c[0], c[1], c[2], a, shape, p1);
  }
  markers(g, dt) {
    const R = this.R, p = g.p, t = this.time, S = g.S, pulse = 0.75 + 0.25 * Math.sin(t * 4);
    for (const it of g.items) R.draw(this.prop(it.k), mat(it.x, it.y, it.z, it.yaw, 1, 0, 0, it.M ||= new Float32Array(16)));
    if (this.hideMarks) return;
    if (S?.phase === 'main' && !g.dlg) {
      for (const q of S.tg || []) {
        if (q.done) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (q.actor) { const y = q.y + q.actor.lift + q.actor.h + 0.45 + Math.sin(t * 3) * 0.06; R.sprite(1, q.x, y, q.z, 0.16 + d * 0.004, ...GOLD, 0.9, 11); continue; }
        if (S.zone && q.passive) { this.mark(q, 1, q.x, q.y, q.z, 0.1, q.r, S.out ? RED : GREEN, 0.5, 2, 0.015); continue; }
        if (q.prop) { const y = q.y + (S.s.py ?? (S.s.pick ? 0.9 + Math.sin(t * 2.5 + q.x) * 0.1 : 0)); R.draw(this.prop(q.prop), mat(q.x, y, q.z, S.s.pick ? t * 1.5 : 0, S.s.ps || (S.s.pick ? 1.6 : 1), 0, 0, q.M ||= new Float32Array(16)), { rim: [1.5, 1.1, 0.5, 0.8] }); }
        if (q.auto && !S.s.pick) { this.mark(q, 1, q.x, q.y, q.z, 0.08, q.r, GOLD, 0.55 * pulse, 9, 0); R.sprite(1, q.x, q.y + 3, q.z, 0.5, ...GOLD, 0.18, 8, 0, 3, 0, 0, 0, 1); }
        else { const y = q.y + (S.s.my ?? 1.3), near = clamp((Math.hypot(q.x - this.C.eye[0], q.z - this.C.eye[2]) - 1) / 5, 0.35, 1); R.sprite(1, q.x, y, q.z, (0.11 + d * 0.004) * near, ...GOLD, 0.9, 11); R.sprite(1, q.x, y, q.z, 0.5 * near, ...GOLD, 0.25 * pulse); if (d < 30) this.mark(q, 1, q.x, q.y, q.z, 0.06, 0.7, GOLD, 0.35 * pulse, 2, 0.05); }
      }
      // a trail of breadcrumbs for the lost, or after a scan
      this.guideT -= dt;
      const show = p.scanT > 0 || g.stepT > 25 || this.opts.guide;
      if (show && !p.ride) {
        if (this.guideT <= 0) { this.guideT = 1.5; const q = target(g); this.guide = null; if (q && Math.hypot(q.x - p.x, q.z - p.z) > 6) { const w = waypoint(g, q.x, q.z), [fx, fz] = g.G.free(w.x, w.z); const path = g.G.path(p.x, p.z, fx, fz, { limit: 8000 }); if (path) this.guide = [[p.x, p.z], ...path]; } }
        if (this.guide) { let acc = 0, n = 0; for (let i = 0; i < this.guide.length - 1 && n < 40; i++) { const [ax, az] = this.guide[i], [bx, bz] = this.guide[i + 1], L = Math.hypot(bx - ax, bz - az); for (let s = (1.5 - acc % 1.5) % 1.5; s < L && n < 40; s += 1.5, n++) { const x = lerp(ax, bx, s / L), z = lerp(az, bz, s / L), k = 0.5 + 0.5 * Math.sin(t * 5 - n * 0.6); R.sprite(1, x, g.G.height(x, z) + 0.12, z, 0.09, ...GOLD, 0.25 + 0.5 * k, 0); } acc += L; } }
      } else this.guide = null;
      if (S.ride) for (const o of S.ride.obs) if (!o.done && Math.abs(o.d - S.ride.d) < 150) {
        if (o.k === 'bonus') { R.draw(this.prop('chip'), mat(o.x, o.y + 1.2, o.z, t * 3, 8, 0, 0, o.M ||= new Float32Array(16))); R.sprite(1, o.x, o.y + 1.3, o.z, 1.6, ...GREEN, 0.5); }
        else { R.draw(this.prop('junk0'), mat(o.x, o.y, o.z, o.d, 0.6, 0, 0, o.M ||= new Float32Array(16))); this.mark(o, 1, o.x, o.y, o.z, 0.1, 1.8, RED, 0.5, 9, 0); }
      }
      for (const a of S.foes || []) if (a.foe.st === 'wind') { const k = a.foe.t / (a.foe.wind || T.chaserWindS), r = a.foe.wind ? T.lungeRadiusM : 1.4; this.mark(a.foe, 1, a.foe.tx, g.G.height(a.foe.tx, a.foe.tz), a.foe.tz, 0.08, r, RED, 0.8, 9, k); R.sprite(1, a.x, a.y + a.h + 0.4, a.z, 0.2, ...RED, 1, 11); }
    }
    for (const h of g.hazards) if (!h.done) {
      const k = h.t / h.warn; this.mark(h, 0, h.x, h.y, h.z, 0.07, h.r, BLOOD, 0.5, 9, k); this.mark(h, 1, h.x, h.y, h.z, 0.09, h.r, RED, 0.7, 9, k);
      if (h.k === 'rubble' || h.k === 'debris') { h.M ||= [0, 1, 2].map(() => new Float32Array(16)); this.rubble(h, k, 0); }
      else if (h.k === 'blast') R.sprite(1, h.x, h.y + (1 - k) * 25, h.z, 0.15, 3, 1.5, 0.5, 1, 3, 0, 2, 0, 0, 0, 1);
    }
    for (const r of g.records) if (!r.got) {
      const d = Math.hypot(r.x - p.x, r.z - p.z); if (d > (p.scanT > 0 ? T.scanRadiusM + 10 : 22)) continue;
      const y = r.y + 1.1 + Math.sin(t * 2 + r.i) * 0.06;
      R.draw(this.prop('record'), mat(r.x, y, r.z, t, 1.5, 0, 0, r.M ||= new Float32Array(16)), { cast: false });
      R.sprite(1, r.x, y, r.z, 0.5, ...CYAN, 0.3 * pulse);
      if (p.scanT > 0) R.sprite(1, r.x, r.y + 4, r.z, 0.12, ...CYAN, 0.4, 8, 0, 4, 0, 0, 0, 1);
    }
    if (!S?.foes) for (const j of g.jobs) if (j.cool <= 0 && (!g.o.jobReady || g.o.jobReady(j.i))) {
      const d = Math.hypot(j.x - p.x, j.z - p.z); if (d > (p.scanT > 0 ? 45 : 25)) continue;
      R.sprite(1, j.x, j.y + 1.2, j.z, 0.16, ...GREEN, 0.8, 2, 0, 0, 0, 0, 0.12, 0); R.sprite(1, j.x, j.y + 1.2, j.z, 0.05, ...GREEN, 0.9, 1);
    }
  }
  // Falling masonry indoors, tumbling scrap outside. `sink` buries what has landed.
  rubble(h, k, sink) {
    const R = this.R, fall = (1 - k * k) * 14, scrap = this.E?.outdoor, n = R.q.detail ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = h.x * 3 + h.z + i * 2.1, r = i ? 0.9 : 0, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, y = h.y + fall * (1 + i * 0.12) - sink * 1.2;
      if (scrap) { const [m, s, up] = SCRAP[i ? 1 + (Math.abs(Math.floor(a * 7)) % 5) : 0]; R.draw(this.prop(m), mat(x, y + up, z, a, s, (1 - k) * (5 + i) + (i ? 1.4 : 0), (1 - k) * 3, h.M[i])); }
      else R.draw(this.prop('rock', ROCK), mat(x, y - 0.3, z, a, i ? 0.55 : 1.0, k * (3 + i), a, h.M[i]));
    }
  }
  drawWeather(g, dt, eye) {
    const kind = this.zone?.weather ?? (g.weather !== undefined && !this.zone?.look ? g.weather : this.E.weather), R = this.R;
    if (!kind) return;
    const N = Math.round(({ rain: 700, dust: 160, ash: 260, mote: 90, ember: 120, snow: 400 }[kind] || 0) * R.q.parts), B = kind === 'mote' ? 8 : 16;
    while (this.weather.length < N) this.weather.push([this.r() * 2 - 1, this.r(), this.r() * 2 - 1, this.r()]);
    const t = this.time, wrap = (v, c) => c + ((((v - c) / B + 1) % 2 + 2) % 2 - 1) * B;
    for (let i = 0; i < N; i++) {
      const w = this.weather[i]; let x = w[0] * B, y = w[1] * B, z = w[2] * B;
      const fall = { rain: 16, dust: 0.1, ash: 0.8, mote: 0.03, ember: -1.2, snow: 1.2 }[kind], wind = { rain: 1.5, dust: 7, ash: 1, mote: 0.05, ember: 0.5, snow: 0.5 }[kind];
      x = wrap(x + t * wind * (0.7 + w[3] * 0.6), eye[0]); z = wrap(z + Math.sin(t * 0.5 + i) * 0.5, eye[2]);
      y = eye[1] - 4 + ((((y - t * fall * (0.8 + w[3] * 0.4) - eye[1]) % B) + B) % B);
      if (kind === 'rain') R.sprite(1, x, y, z, 0.008, 0.5, 0.55, 0.6, 0.35, 3, 0.04, 0.4, 0, 0, 0, 1);
      else if (kind === 'dust') { if (i < N / 6) R.sprite(0, x, g.G.height(x, z) + 0.5 + w[1] * 2, z, 2.5 + w[3] * 2, this.E.fogCol[0], this.E.fogCol[1], this.E.fogCol[2], 0.07, 12, 0, 0, 0, 0, w[3], 0); else R.sprite(1, x, y, z, 0.02, 1, 0.8, 0.6, 0.25); }
      else if (kind === 'ash') R.sprite(0, x, y, z, 0.025, 0.2, 0.19, 0.18, 0.7, 16);
      else if (kind === 'snow') R.sprite(0, x, y, z, 0.03, 1, 1, 1, 0.7, 16);
      else if (kind === 'ember') R.sprite(1, x, y, z, 0.025, 3, 1.1, 0.3, 0.8);
      else R.sprite(1, x, y, z, 0.012, 1.5, 1.2, 0.8, 0.35 * (0.5 + 0.5 * Math.sin(t + i)));
    }
  }
  project(x, y, z) { const o = this.R.project(x, y, z); return [o[0] * this.cw, o[1] * this.ch, o[2]]; }
}
const approachN = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
