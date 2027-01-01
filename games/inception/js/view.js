// Turns simulation state into pictures: camera, scenery, figures, effects.
import { Renderer } from './gfx/render.js';
import { M4 } from './gfx/gl.js';
import { mat, loadKit } from './gfx/kit.js';
import { rgb, MAT, Mesh } from './gfx/mesh.js';
import { buildCity } from './gfx/city.js';
import { buildHotel, chandelierMesh, floaterMesh } from './gfx/hotel.js';
import { buildCitadel, buildLimbo, wheelMesh } from './gfx/citadel.js';
import { propMeshes } from './gfx/props.js';
import { LIB, lookFor, bodiesFor, loadBody, dropBodies, Figure } from './gfx/actors.js';
import { handProps, drawHeld } from './gfx/held.js';
import { Fx } from './gfx/fx.js';
import { materialSet } from './gfx/materials.js';
import { buildLevels, roomAt } from './levels.js';
import { PH, usable } from './sim.js';
import { T, F, ROLES, FOES } from './tuning.js';
import { getU, getV } from './physics.js';
import { clamp, damp, lerp, smooth, easeInOut, rng, UX, UY, RX, RY, wX, wY, toU } from './util.js';

const lin = (hex, k = 1) => rgb(hex).map(v => (v / 255) ** 2 * k);
const ROLE_C = ROLES.map(r => lin(r.color, 2.2));
const GOLD = [2.4, 1.5, 0.6], RED = [2.6, 0.35, 0.2], CYAN = [0.5, 1.6, 2.6], WHITE = [2, 2, 2];

const FOLD = { s: 1.25, par: 0.85, x: 215, y: -16, z: -380, yaw: 0.78, before: 1, after: 4, wall: 1, towerX: -150, haze: 0.4, sun: [-0.62, 0.62, -0.48], sunCol: [1.7, 1.62, 1.52], amb: 0.75 };

const SETS = ['city', 'hotel', 'snow', 'limbo'];
const scanMats = (m, u) => { if (m) for (let i = 0; i < m.n; i++) u.add(m.u8[i * 24 + 20]); return u; };
function usedMats(S, shared) {
  const u = new Set(shared), scan = m => scanMats(m, u);
  for (const m of S.chunks.map.values()) scan(m);
  for (const m of new Set([...(S.backdrop || []), ...(S.fold?.tiles || []), S.tower?.mesh, ...(S.towers || []).map(t => t.mesh), ...(S.extraMeshes || [])])) scan(m);
  for (const d of S.dyn) for (const p of d.parts) scan(p.mesh);
  return u;
}

export class View {
  constructor(canvas, quality, o = {}) {
    this.canvas = canvas;
    this.R = new Renderer(canvas, quality, o);
    this.fx = new Fx(this.R);
    this.opts = { shake: 1, flash: 1, roll: true, motion: 1 };
    this.scenes = new Map(); this.figs = new Map(); this.models = new Map();
    this.shared = new Set([MAT.plain]);
    this.props = {}; for (const [k, m] of Object.entries(propMeshes())) { scanMats(m, this.shared); this.props[k] = this.R.upload(m); }
    this.held = {}; for (const [k, m] of Object.entries(handProps())) { scanMats(m, this.shared); this.held[k] = this.R.upload(m); }
    this.loading = new Map(); this.ready = new Set();
    this.cam = { x: 0, y: 0, d: 24, roll: 0, look: 0, ay: 0 };
    this.time = 0; this.trauma = 0; this.fade = 0; this.flashA = 0; this.flashC = [1, 1, 1]; this.warp = 0; this.hurtA = 0; this.aberr = 0;
    this.override = null; this.weather = []; this.r = rng(5);
    this.cw = 1; this.ch = 1;
  }
  resize(w, h, dpr) { this.cw = w; this.ch = h; this.dpr = dpr; this.R.resize(w, h, dpr); }
  reset() { this.figs.clear(); this.fx.clear(); this.r = rng(5); this.lvl = -1; this.trauma = this.fade = this.flashA = this.warp = this.hurtA = this.aberr = 0; this.trans = null; this.snap = true; this.grpT = null; this.reveal = 0; this.kickCam = 0; }

  // ------------------------------------------------------------ assets
  key(contract, idx) { return idx === 3 ? 'limbo' : contract + ':' + idx; }
  // Fetch everything a level needs, then build it.
  load(contract, idx) {
    const key = this.key(contract, idx);
    if (this.loading.has(key)) return this.loading.get(key);
    const R = this.R, name = SETS[idx];
    const job = (async () => {
      this.kits ||= {};
      const envJob = Promise.all([R.loadEnv(name), idx === 2 ? R.loadEnv('bunker') : null]);
      const cast = Promise.all(bodiesFor(idx).filter(b => R.q.detail > 0 || !/civ[0235]/.test(b)).map(b => loadBody(R, b)));
      envJob.catch(() => {}); cast.catch(() => {});
      const kitJob = this.kits[name] ||= loadKit(R, name);
      kitJob.catch(() => { if (this.kits[name] === kitJob) delete this.kits[name]; });
      const kit = await kitJob;
      const S = this.build(contract, idx);
      const used = usedMats(S, this.shared);
      // contracts share one texture set whenever they use the same surfaces
      S.setKey = name + ':' + materialSet(name, used).layers.join();
      const set = await R.loadSet(S.setKey, name, used);
      set.atlas = kit.atlas; set.atlasN = kit.atlasN;
      await Promise.all([envJob, cast]);
      if (R.dead) throw new Error('disposed');
      this.upload(S, key); S.set = set; S.env.set = set; S.used = performance.now();
      this.ready.add(key); this.failed = null;
      this.trim(key); this.sweep();
      return S;
    })();
    this.loading.set(key, job);
    job.catch(e => { if (R.dead) return; console.warn(e); this.loading.delete(key); this.failed = e; this.failedAt = performance.now(); });
    return job;
  }
  isReady(contract, idx) { return this.ready.has(this.key(contract, idx)); }
  // keep GPU memory bounded: drop the least recently seen level
  trim(keep) {
    const max = this.keepAll ? 99 : this.R.q.keep;
    while (this.scenes.size > max) {
      let worst = null;
      for (const [k, S] of this.scenes) if (k !== keep && S !== this.S && (!worst || S.used < this.scenes.get(worst).used)) worst = k;
      if (!worst) break;
      this.drop(worst);
    }
  }
  drop(k) {
    const S = this.scenes.get(k); if (!S) return;
    this.freeScene(S); this.scenes.delete(k); this.ready.delete(k); this.loading.delete(k);
    if (this.S === S) this.S = null;
    if (![...this.scenes.values()].some(o => o.setKey === S.setKey) && ![...this.loading.keys()].some(o => !this.ready.has(o))) this.R.freeSet(S.setKey);
    else if (![...this.scenes.values()].some(o => o.setKey === S.setKey)) (this.orphans ||= new Set()).add(S.setKey);
  }
  sweep() {
    if (!this.orphans?.size || [...this.loading.keys()].some(o => !this.ready.has(o))) return;
    for (const k of this.orphans) if (![...this.scenes.values()].some(o => o.setKey === k)) this.R.freeSet(k);
    this.orphans.clear();
  }
  // fetch the levels a player is likely to reach next, one at a time
  async prefetch(contract, from) {
    const gen = this.ahead = (this.ahead || 0) + 1;
    const order = [from + 1, 3, from - 1, from + 2].filter(i => i >= 0 && i <= 3);
    for (const i of [...new Set(order)].slice(0, this.R.q.keep - 1)) {
      if (this.R.dead || gen !== this.ahead) return;
      if (this.isReady(contract, i)) continue;
      try { await this.load(contract, i); } catch { return; }
      this.sweep();
    }
  }
  dispose() { this.R.dispose(); dropBodies(); this.scenes.clear(); this.ready.clear(); }
  build(contract, idx) {
    const L = buildLevels(contract)[idx], det = this.R.q.detail;
    Mesh.flat = det < 2;
    const t0 = performance.now();
    const S = idx === 0 ? buildCity(L, det, contract) : idx === 1 ? buildHotel(L, det, contract) : idx === 2 ? buildCitadel(L, det, contract) : buildLimbo(L, det);
    Mesh.flat = false;
    if (S.swingers) S.extraMeshes = [chandelierMesh(1), ...[0, 1, 2, 3].map(floaterMesh)];
    if (S.vaultWheel) S.extraMeshes = [wheelMesh()];
    S.L = L; S.idx = idx; S.all = []; S.buildMs = performance.now() - t0;
    return S;
  }
  scene(contract, idx) {
    const key = this.key(contract, idx);
    const S = this.scenes.get(key);
    if (!S) { if (!this.failed || performance.now() - this.failedAt > 4000) { this.failed = null; this.load(contract, idx); } return null; }
    S.used = performance.now();
    return S;
  }
  upload(S, key) {
    const R = this.R, contract = key.split(':')[0];
    if (key !== 'limbo') for (const k of [...this.scenes.keys()]) if (k !== 'limbo' && !k.startsWith(contract + ':')) this.drop(k);
    const up = (m, nocast) => { const g = R.upload(m); if (g) { g.nocast = !!nocast; g.noref = !!m.noref; S.all.push(g); } return g; };
    S.statics = [...S.chunks.map.values()].map(m => up(m, m.layer >= 1)).filter(Boolean);
    S.statics.push(...(S.backdrop || []).map(m => up(m, true)).filter(Boolean));
    S.chunks = null;
    for (const d of S.dyn) for (const p of d.parts) { p.gpu = up(p.mesh); p.mesh = null; }
    if (S.fold) { S.fold.gpu = S.fold.tiles.map(m => up(m, true)); S.fold.tiles = null; S.tower.gpu = up(S.tower.mesh, true); }
    if (S.towers) { const seen = new Map(); for (const t of S.towers) { if (!seen.has(t.mesh)) seen.set(t.mesh, up(t.mesh, true)); t.gpu = seen.get(t.mesh); t.mesh = null; } }
    const shared = new Map();
    for (const q of [...(S.movers || []), ...(S.traffic || [])]) if (q.mesh) { if (!shared.has(q.mesh)) shared.set(q.mesh, up(q.mesh)); q.gpu = shared.get(q.mesh); q.mesh = null; }
    if (S.swingers) { S.chand = up(S.extraMeshes[0]); S.floatG = S.extraMeshes.slice(1).map(m => up(m)); for (const f of S.floaters) Object.assign(f, { px: f.x, py: f.y + 0.5, vx: 0, vy: 0, a: 0, va: 0 }); for (const s of S.swingers) { s.a = 0; s.va = 0; } }
    if (S.vaultWheel) S.wheel = up(S.extraMeshes[0]);
    S.extraMeshes = null;
    this.scenes.set(key, S);
  }
  freeScene(S) { for (const g of S.all) this.R.free(g); }
  model(key) {
    let M = this.models.get(key);
    if (!M) {
      const look = lookFor(key), def = LIB.bodies.get(look.body);
      if (!def) { if ((this.R.q.detail > 0 && this.lvl !== 2) || !look.civ) loadBody(this.R, look.body).catch(() => {}); return null; }
      M = { def, look, gpu: def.gpu }; this.models.set(key, M);
    }
    return M;
  }
  fig(id, key) {
    let f = this.figs.get(id);
    if (!f || f.key !== key) {
      const M = this.model(key) || (key.startsWith('civ') || key.startsWith('in:') ? this.model(key.slice(0, 3) + (+key[3] % 2 ? '1' : '4')) : null);
      if (!M) return null;
      f = new Figure(M.def, M.look); f.key = key; f.seed = this.figs.size; f.phase = (this.figs.size * 0.37) % 1; f.t = this.figs.size * 0.9; f.seen = 0; this.figs.set(id, f);
    }
    f.seen = this.time; return f;
  }
  // draw a figure with whatever it carries
  drawFig(f, o = {}) {
    if (f.L.dye && !o.dye) o.dye = f.L.dye;
    this.R.skin(f.gpu, f.bones, o);
    if (f.L.prop && (o.alpha ?? 1) > 0.5) drawHeld(this.R, this.held, f, o);
  }

  // ------------------------------------------------------------ feedback
  shake(a) { if (F.shake) this.trauma = Math.min(1, this.trauma + a); }
  flash(a, c = [1, 1, 1]) { this.flashA = Math.max(this.flashA, a * this.opts.flash); this.flashC = c; }

  handle(g, events) {
    const fx = this.fx, h = g.hero;
    const up = [UX[h.b.g], UY[h.b.g]], rc = ROLE_C[h.role];
    const ang = (e) => Math.atan2(RY[e.g] * e.face, RX[e.g] * e.face);
    for (const e of events) {
      if (e.w && e.l !== undefined && !e.here && !['open', 'kick', 'impact', 'kicked', 'planted', 'end', 'travel'].includes(e.type)) continue;
      switch (e.type) {
        case 'warp': this.enter(g); break;
        case 'limbo': this.enter(g); this.flash(0.5, [0.9, 0.85, 0.8]); break;
        case 'rescue': this.fade = Math.max(this.fade, 0.7); this.snap = true; break;
        case 'jump': {
          const x = e.x - up[0] * 0.85, y = e.y - up[1] * 0.85;
          if (e.air) { fx.ring(x, y, 0.2, 1.0, 0.25, rc, 0.35); fx.burst(x, y, 6, { c: rc, sp: 3, life: 0.25, size: 0.06, a: 0.6 }); } else this.dust(x, y, 5, up);
          break;
        }
        case 'land': { this.dust(e.x - up[0] * 0.85, e.y - up[1] * 0.85, Math.min(12, 3 + e.v * 0.5), up); if (e.v > 20) this.shake(0.15); break; }
        case 'dash': {
          const a = ang(e);
          for (let i = 0; i < fx.n(10); i++) fx.add({ x: e.x + (fx.r() - 0.5), y: e.y + (fx.r() - 0.5) * 1.4, vx: -Math.cos(a) * 8 + Math.cos(a) * 14 * fx.r(), vy: -Math.sin(a) * 8 + Math.sin(a) * 14 * fx.r(), life: 0.22, s0: 0.05, c: rc, a: 0.45, stretch: 0.06, drag: 4 });
          break;
        }
        case 'swing': {
          const a = ang(e), big = e.n === 2;
          fx.slash(e.x + Math.cos(a) * 0.3, e.y + Math.sin(a) * 0.3 + 0.3, a, big ? 1.3 : 1.0, big ? rc.map(v => v * 0.25 + 0.2) : [0.35, 0.35, 0.35], (e.n === 1 ? 1 : -1) * e.face, big ? 0.16 : 0.11);
          break;
        }
        case 'perfect': fx.ring(e.x, e.y, 0.5, 4, 0.5, CYAN, 1); this.aberr = 0.6; this.flash(0.12, [0.6, 0.9, 1]); break;
        case 'hurt': this.shake(0.4); this.hurtA = 1; fx.burst(e.x, e.y, 10, { c: RED, sp: 7, size: 0.07, a: 0.7 }); break;
        case 'down': this.shake(0.7); this.hurtA = 1; fx.burst(e.x, e.y, 30, { c: [rc, WHITE], sp: 7, life: 0.9, shape: 7, size: 0.07, a: 0.7 }); break;
        case 'totem': if (!e.w && g.inLimbo) fx.ring(e.x, e.y, 0.5, 12, 0.9, GOLD, 0.8, 0.04); else if (e.w) { fx.ring(e.x, e.y, 0.5, e.r, 0.8, GOLD, 0.9, 0.03); fx.ring(e.x, e.y, 0.3, e.r * 0.7, 0.6, GOLD, 0.5, 0.05); this.warp = Math.max(this.warp, 0.35); } break;
        case 'hit': {
          const f = this.figs.get('f' + e.id); if (f && (e.mine || !(f.flashT > -0.3))) { f.flashT = T.hitFlashS; f.flinch = 1; }
          const mine = e.mine, a = Math.atan2(e.y - h.y, e.x - h.x);
          // spray knocked off a coat, and a few bright flecks so the blow reads
          const spray = this.lvl === 2 ? [0.85, 0.88, 0.95] : this.lvl === 0 ? [0.4, 0.44, 0.5] : [0.35, 0.3, 0.25];
          fx.burst(e.x, e.y + 0.3, mine ? (e.h ? 14 : 8) : 4, { c: spray, add: false, size: 0.035, sp: e.h ? 10 : 7, dir: mine ? a : null, spread: 0.8, life: 0.3, g: 14, a: 0.5 });
          fx.burst(e.x, e.y + 0.3, mine ? (e.h ? 8 : 4) : 2, { c: [[1.6, 1.3, 1.0], rc], size: 0.05, sp: e.h ? 12 : 8, dir: mine ? a : null, spread: 0.7, life: 0.18, a: 0.8 });
          if (e.h || this.lvl === 2) fx.burst(e.x, e.y + 0.3, 3, { c: spray, add: false, shape: 12, sp: 2.5, dir: a, spread: 0.8, life: 0.4, size: 0.2, a: 0.16 });
          if (mine) { fx.flash(e.x, e.y + 0.3, e.h ? 0.8 : 0.45, 0.07, [1.0, 0.85, 0.65], 0.4 * this.opts.flash); this.shake(e.h ? 0.28 : 0.1); }
          break;
        }
        case 'block': fx.burst(e.x, e.y + 0.3, 14, { c: [[3, 2, 1], [1.5, 1.8, 2.5]], sp: 10, life: 0.3, size: 0.05, g: 15 }); fx.ring(e.x, e.y, 0.4, 1.1, 0.18, [1, 1.4, 2], 0.5); if (e.mine) this.shake(0.15); break;
        case 'takedown': fx.ring(e.x, e.y, 0.5, 3, 0.4, ROLE_C[2], 1); break;
        case 'kill': {
          const boss = e.k === 'shade', u = [UX[e.g || 0], UY[e.g || 0]];
          // projections come apart into ash and embers
          if (boss) {
            fx.burst(e.x, e.y, 120, { c: [[3, 0.4, 0.5], GOLD], sp: 14, life: 1.6, g: -2, up: u, drag: 2.5, size: 0.08 });
            fx.burst(e.x, e.y, 60, { c: [0.05, 0.05, 0.06], add: false, shape: 7, sp: 7, life: 0.9, g: 9, up: u, size: 0.08, drag: 1.5 });
            fx.ring(e.x, e.y, 0.4, 14, 1.2, GOLD, 0.6, 0.05);
          } else { // the body drops; ash lifts off it as it goes
            for (let i = 0; i < fx.n(18); i++) fx.add({ x: e.x + (fx.r() - 0.5) * 1.2, y: e.y - u[1] * 0.6 + (fx.r() - 0.5) * 0.4, delay: 0.7 + fx.r() * 0.5, vx: (fx.r() - 0.5) * 1.5 + u[0], vy: fx.r() + u[1] * 1.2, life: 0.9, s0: 0.05, c: i % 3 ? [0.06, 0.06, 0.07] : [2.2, 1.1, 0.4], add: i % 3 === 0, shape: i % 3 ? 7 : 0, vr: 6, drag: 1 });
            this.dust(e.x - u[0] * 0.85, e.y - u[1] * 0.85, 6, u);
          }
          if (e.mine) this.shake(boss ? 1 : 0.3);
          if (boss) this.flash(0.6, [1, 0.9, 0.8]);
          break;
        }
        case 'skill': {
          const c = ROLE_C[e.role];
          if (e.role === 0) { fx.ring(e.x, e.y, 0.5, ROLES[0].radiusM, 0.6, c, e.mine ? 0.8 : 0.4, 0.05); if (e.mine) this.warp = 0.4; }
          if (e.role === 1) fx.burst(e.x, e.y, 20, { c, sp: 6, life: 0.5, shape: 7, size: 0.08 });
          if (e.role === 2) { fx.burst(e.x, e.y, 30, { c, sp: 5, life: 0.7, g: -3 }); fx.ring(e.x, e.y, 2.5, 0.3, 0.4, c); }
          if (e.role === 3) { const x = e.x + RX[e.g] * e.face * 1.5, y = e.y + RY[e.g] * e.face * 1.5; fx.ring(x, y, 0.5, 6.5, 0.4, c, 0.5, 0.08); this.explode(x, y, 1); this.shake(0.6); }
          break;
        }
        case 'group': {
          const S = this.S; if (!S) break;
          const d = S.dyn.find(q => q.g === e.g), G = S.L.groups[e.g]; if (!d) break;
          if (G.kind === 'fold') { this.shake(G.style === 'grand' ? 0.6 : 0.3); if (G.style === 'grand') { this.reveal = 3.2; this.flash(0.15, [1, 0.85, 0.6]); } }
          const bs = S.L.boxes.filter(b => b.grp === e.g);
          for (const b of bs) {
            const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, n = Math.min(40, 8 + (b.x1 - b.x0 + b.y1 - b.y0) * 2);
            for (let i = 0; i < fx.n(G.kind === 'fold' ? n / 2 : n); i++) {
              const x = lerp(b.x0, b.x1, fx.r()), y = lerp(b.y0, Math.min(b.y1, b.y0 + 12), fx.r());
              if (d.shatter) fx.add({ x, y, z: fx.r() * 3 - 1, vx: (fx.r() - 0.3) * 12, vy: fx.r() * 8, vz: fx.r() * 4, gy: -22, life: 1.4, s0: 0.15 + fx.r() * 0.3, s1: 0.1, c: G.kind === 'brittle' ? [0.6, 0.85, 1.1] : [0.25, 0.26, 0.3], add: false, shape: 7, vr: 8, rot: i, floor: b.y0 });
              else fx.add({ x, y, vx: (fx.r() - 0.5) * 2, vy: fx.r() * 3, life: 0.6 + fx.r() * 0.8, s0: 0.12, c: G.kind === 'fold' ? GOLD : G.kind === 'lucid' ? CYAN : [1.5, 1.2, 2.2], drag: 1 });
            }
            if (G.kind === 'veil' || G.kind === 'lucid') fx.ring(cx, cy, 0.5, 5, 0.6, G.kind === 'lucid' ? CYAN : GOLD);
          }
          if (d.shatter || G.kind === 'shake') this.shake(0.5);
          break;
        }
        case 'shift':
          this.shake(e.kind === 'quake' ? 0.75 : 0.45); this.aberr = 0.8; this.warp = 0.6;
          if (e.kind !== 'roll') { fx.ring(h.x, h.y, 1, e.kind === 'quake' ? T.quakeRadiusM : T.lurchRadiusM, 0.7, e.kind === 'quake' ? [1.4, 1.8, 2.4] : GOLD, 0.9, 0.06); for (let i = 0; i < 6; i++) this.dust(h.x + (i - 2.5) * 4, h.fy, 6, up, 2); if (e.kind === 'quake') this.quakeT = 2.5; }
          if (this.S?.floaters) for (const f of this.S.floaters) if (f.room === e.room) { f.va = (fx.r() - 0.5) * 10; f.vy += 3; }
          break;
        case 'call': fx.ring(e.x, e.y, 3, 0.4, T.callDelayS, CYAN, 0.6, 0.05); break;
        case 'done': {
          const o = this.W3(g, e); if (!o) break;
          const x = o.x + UX[o.g] * 1.5, y = o.y + UY[o.g] * 1.5;
          if (o.type !== 'seam') { fx.ring(x, y, 0.3, 5, 0.7, GOLD, 1, 0.05); fx.burst(x, y, 40, { c: [GOLD, WHITE], sp: 8, life: 1, g: -1.5, up: [UX[o.g], UY[o.g]] }); fx.flash(x, y, 4, 0.4, GOLD, 0.7); }
          break;
        }
        case 'vial': { const o = this.W3(g, e); fx.burst(o.x, o.y + 1, 16, { c: GOLD, sp: 4, g: -3, life: 0.6 }); break; }
        case 'decoy': { const o = this.W3(g, e); fx.burst(o.x, o.y + 1.5, 50, { c: RED, sp: 10, life: 0.8 }); this.shake(0.6); this.flash(0.25, [1, 0.2, 0.1]); break; }
        case 'spark': fx.burst(e.x, e.y, 6, { c: GOLD, sp: 6, life: 0.2 }); break;
        case 'atk':
          if (e.kind === 'zone') { this.dust(e.x, e.y - 1, 12, [0, 1], 2.2); fx.burst(e.x, e.y - 0.8, 14, { c: e.cause === 'The Shade' ? RED : [0.3, 0.28, 0.26], add: e.cause === 'The Shade', shape: e.cause === 'The Shade' ? 3 : 7, sp: 9, dir: Math.PI / 2, spread: 1.2, g: 20, life: 0.7, size: 0.14 }); if (Math.abs(e.x - h.x) < 10) this.shake(0.25); }
          else if (e.kind === 'melee') { const a = Math.atan2(RY[e.g] * e.face, RX[e.g] * e.face); fx.slash(e.x + Math.cos(a) * 0.2, e.y + Math.sin(a) * 0.2 + 0.2, a, e.r * 0.6, [0.9, 0.25, 0.18], -e.face, 0.14); }
          else if (e.kind === 'line') for (let i = 0; i < fx.n(24); i++) fx.add({ x: lerp(e.x, e.x1, i / 24), y: e.y + (fx.r() - 0.5), vx: Math.sign(e.x1 - e.x) * 10, life: 0.4, s0: 0.12, c: [2.5, 0.3, 0.5], stretch: 0.08, drag: 3 });
          break;
        case 'bolt': fx.flash(e.x, e.y, 0.7, 0.06, [4, 2.4, 1.0]); fx.add({ x: e.x, y: e.y, life: 0.06, light: [6, 3, 1.8, 0.8] }); fx.burst(e.x, e.y, 2, { c: [0.5, 0.5, 0.52], add: false, shape: 12, sp: 1, life: 0.8, size: 0.15, a: 0.25 }); break;
        case 'blink': fx.burst(e.x, e.y, 30, { c: [0.3, 0.02, 0.06], add: false, shape: 12, sp: 3, life: 0.7, size: 0.6, a: 0.7 }); break;
        case 'unmasked': fx.burst(e.x, e.y, 24, { c: RED, sp: 6, life: 0.5 }); break;
        case 'steady': fx.ring(h.x, h.y, 6, 0.5, 0.8, [0.6, 2, 1.2], 0.8); fx.burst(h.x, h.y, 30, { c: [0.6, 2, 1.2], sp: 3, g: -4, life: 1 }); break;
        case 'turb': this.shake(0.35); break;
        case 'boss': case 'ambush': this.shake(0.5); this.flash(0.25, [0.6, 0, 0.1]); break;
        case 'planted': this.flash(0.7, [1, 0.9, 0.7]); this.shake(0.8); this.warp = 1; break;
        case 'kick': this.warp = 0.8; this.aberr = 1; break;
        case 'impact': this.flash(0.8, [1, 1, 1]); this.shake(1); this.warp = 1; fx.ring(h.x, h.y, 1, 30, 1.2, WHITE, 1, 0.05); break;
        case 'kicked': { const m = g.W.crew[e.s]; if (m && m.lvl === g.me.lvl) fx.ring(m.x, m.y, 0.5, 5, 0.6, ROLE_C[m.role], 1); break; }
      }
    }
  }
  W3(g, e) { return g.W.levels[e.l].L.objs[e.id]; }
  // fireball, smoke and thrown grit
  explode(x, y, k = 1, z = 0.5) {
    const fx = this.fx, r = fx.r;
    fx.flash(x, y, 4 * k, 0.2, [3, 1.8, 0.8], 0.7 * Math.max(0.3, this.opts.flash));
    fx.add({ x, y: y + 1, z: z + 2, life: 0.6, light: [14 * k, 6, 3, 1.2] });
    for (let i = 0; i < fx.n(14 * k); i++) { const a = r() * 6.28, v = r() * 5 * k; fx.add({ x, y, z: z + (r() - 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, life: 0.4 + r() * 0.5, s0: 0.6 * k, s1: 1.6 * k, c: [3.2, 1.5, 0.5], shape: 15, p1: r(), drag: 4, rot: r() * 6 }); }
    for (let i = 0; i < fx.n(12 * k); i++) { const a = r() * 6.28, v = r() * 4 * k; fx.add({ x, y, z: z + (r() - 0.5), vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v + 1, life: 1.5 + r() * 1.5, s0: 0.7 * k, s1: 2.6 * k, c: [0.08, 0.075, 0.07], a: 0.55, add: false, shape: 12, p1: r(), drag: 2, delay: 0.1, rot: r() * 6, vr: 0.5 }); }
    fx.burst(x, y, 30 * k, { c: [[4, 2, 0.6], [3, 1.2, 0.3]], sp: 16 * k, life: 0.7, size: 0.05, g: 12, drag: 1.5, z });
    fx.burst(x, y, 16 * k, { c: [0.08, 0.08, 0.08], add: false, shape: 7, sp: 12 * k, life: 1.2, size: 0.08, g: 18, drag: 0.5, z });
  }
  dust(x, y, n, up, k = 1) {
    const fx = this.fx;
    if (this.lvl === 0 && up[1] > 0) { // spray off wet paving
      for (let i = 0; i < fx.n(n * 1.5); i++) fx.add({ x: x + (fx.r() - 0.5) * 0.4, y: y + 0.05, z: 0.3 + (fx.r() - 0.5) * 0.5, vx: (fx.r() - 0.5) * 4 * k, vy: 1.5 + fx.r() * 2.5 * k, gy: -14, life: 0.4, s0: 0.035, s1: 0.02, c: [0.5, 0.56, 0.65], a: 0.6, stretch: 0.03 });
      return;
    }
    const c = this.lvl === 2 ? (this.indoor > 0.5 ? [0.3, 0.3, 0.32] : [0.85, 0.9, 0.98]) : this.lvl === 1 ? [0.3, 0.22, 0.16] : [0.5, 0.46, 0.4];
    for (let i = 0; i < fx.n(n); i++) {
      const s = (fx.r() - 0.5) * 5 * k, v = fx.r() * 1.5 * k;
      fx.add({ x, y: y + up[1] * 0.1, z: 0.3 + fx.r() * 0.5, vx: up[1] * s + up[0] * v, vy: -up[0] * s + up[1] * v, life: 0.4 + fx.r() * 0.4, s0: 0.18 * k, s1: 0.55 * k, c, a: this.lvl === 1 ? 0.15 : 0.3, add: false, shape: 12, drag: 4, p1: fx.r() });
    }
  }
  enter(g) {
    const changed = this.lvl !== g.lvl || this.contract !== g.contract;
    if (this.lvl !== undefined && this.lvl >= 0 && changed) { this.trans = { t: 0, down: g.lvl > this.lvl }; this.figs.clear(); }
    this.fx.clear(); this.snap = true;
    if (changed) { this.grpT = null; this.weather.length = 0; this.indoor = undefined; this.core = undefined; this.storm = undefined; this.foldSnap = true; }
    this.lvl = g.lvl; this.contract = g.contract;
    this.S = this.scene(g.contract, g.lvl);
    this.mirrorY = undefined;
  }

  // ------------------------------------------------------------ camera
  camera(g, dt) {
    const h = g.hero, c = this.cam, S = this.S, L = S.L, asp = this.cw / this.ch;
    const out = S.idx !== 1;
    const fov = out ? T.camFovOut : T.camFovIn;
    let viewH = T.camViewH;
    if (asp < 1) viewH = Math.max(viewH, 10.5 / asp); // portrait: keep enough width
    const room = g.inLimbo ? null : roomAt(L, h.x, h.y);
    const rollT = this.opts.roll ? h.b.g * Math.PI / 2 : 0;
    let tx = h.x, ty = h.y;
    const gi = this.opts.roll ? h.b.g : 0;
    // look ahead along the walking direction
    const sp = getU(h.b);
    const wantLook = (Math.abs(sp) > 1 ? Math.sign(sp) : h.face) * T.camLookM * (this.opts.roll || h.b.g === 0 ? 1 : 0);
    c.look = this.snap ? wantLook : damp(c.look, wantLook, 1.8, dt);
    // vertical: follow lazily, snap target on landing
    const v = UX[gi] * h.x + UY[gi] * h.y;
    if (this.snap || c.gi !== gi) { c.ay = v; c.gi = gi; }
    else if (h.b.ground || Math.abs(v - c.ay) > 3.5 || g.W.phase === PH.KICK || getV(h.b) < -15) c.ay = damp(c.ay, v, h.b.ground ? 5 : 8, dt);
    const u = toU(gi, h.x, h.y) + c.look * (asp < 1 ? 0.5 : 1), vv = c.ay + viewH * (asp < 1 ? -0.02 : T.camRise);
    tx = wX(gi, u, vv); ty = wY(gi, u, vv);

    if (room) {
      const rw = room.x1 - room.x0, rh = room.y1 - room.y0, turned = this.opts.roll && (h.b.g & 1);
      const needH = turned ? rw : rh, needW = turned ? rh : rw;
      const fit = Math.max(needH + 3, (needW + 3) / asp);
      // fit the room's height; long rooms scroll, held inside their walls
      const cur = Math.min(Math.max(needH + 5, Math.min(needW + 3, asp < 1 ? 13 : 24) / asp), asp < 1 ? 30 : 22);
      viewH = Math.max(viewH, cur);
      const hw = (turned ? viewH : viewH * asp) / 2, hh = (turned ? viewH * asp : viewH) / 2;
      const fitAxis = (v, a, b, half) => (b - a + 2 <= half * 2 ? (a + b) / 2 : clamp(v, a - 1.5 + half, b + 1.5 - half));
      tx = fitAxis(tx, room.x0, room.x1, hw); ty = fitAxis(ty, room.y0, room.y1, hh);
      // sit a little low so the HUD has headroom and feet clear the bottom edge
      const bias = viewH * 0.1; tx -= UX[gi] * bias; ty -= UY[gi] * bias;
    } else if (!g.inLimbo) {
      // frame nearby threats and the boss
      let fx = 0, n = 0, boss = false, reach = 0;
      for (const f of g.W.foes) if (f.lvl === g.me.lvl && f.aggro && f.st !== 'dead' && Math.abs(f.x - h.x) < 18 && Math.abs(f.y - h.y) < 8) { const w = f.k === 'shade' ? 3 : 1; fx += f.x * w; n += w; boss ||= f.k === 'shade'; reach = Math.max(reach, Math.abs(f.x - h.x)); }
      if (n) {
        tx = lerp(tx, fx / n, 0.3);
        viewH = Math.max(viewH, Math.min(T.camFightH + 2.5, Math.max(T.camFightH * 0.92, (Math.min(reach, T.fireRangeM) * 0.75 + 2.5) * 2 / asp))) * (boss ? 1.15 : 1);
        if (asp >= 1) ty += (viewH - T.camViewH) * T.camRise;
      }
      const z = L.zones.find(q => h.x >= q.x0 && h.x < q.x1 && h.y > q.y0 - 1 && h.y < q.y1);
      if (z && S.idx === 1 && z.k === 'corridor' && asp >= 1) viewH = Math.min(viewH, 8.5);
      if (z && S.idx === 1) ty = Math.max(ty, z.y0 + Math.min(viewH * 0.36, (z.y1 - z.y0) / 2 + 1));
      if (z && S.idx === 1 && z.y1 - z.y0 < viewH) ty = lerp(ty, (z.y0 + z.y1) / 2 + 0.4, 0.8);
    }
    if (this.reveal > 0) { this.reveal -= dt; }
    c.rv = damp(c.rv || 0, this.reveal > 0 ? 1 : 0, 2.5, dt);
    viewH *= 1 + c.rv * 0.6; ty += c.rv * 4;
    if (g.W.phase === PH.KICK && !g.inLimbo) viewH *= 1.1;
    const d = viewH / 2 / Math.tan(fov / 2);

    let dr = rollT - c.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    if (this.snap) { c.x = tx; c.y = ty; c.d = d; c.roll = rollT; this.snap = false; }
    else {
      const k = T.camK * (Math.abs(dr) > 0.05 ? 0.7 : 1);
      c.x = damp(c.x, tx, k, dt); c.y = damp(c.y, ty, k, dt); c.d = damp(c.d, d, 2.5, dt);
      const step = (Math.PI / 2 / T.camRollS) * dt * 1.6;
      c.roll += clamp(dr * (1 - Math.exp(-7 * dt)) + Math.sign(dr) * Math.min(Math.abs(dr), step * 0.15), -step, step);
    }
    // never lose the hero
    const lim = viewH * 0.38;
    if (Math.abs(dr) < 0.05) { const ex = (h.x - c.x), ey = (h.y - c.y), lx = (gi & 1 ? lim : lim * asp), ly = (gi & 1 ? lim * asp : lim); c.x = h.x - clamp(ex, -lx, lx); c.y = h.y - clamp(ey, -ly, ly); }

    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.time * 30;
    const amp = s * T.shakeMaxFrac * viewH * asp;
    // a little handheld drift under the shake
    const sw = T.camSwayM * this.opts.motion * Math.min(1, this.opts.shake), ht = this.time;
    const ox = (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1)) * 0.5 * amp + (Math.sin(ht * 0.9) + Math.sin(ht * 2.1 + 1) * 0.4) * sw, oy = (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9)) * 0.5 * amp + (Math.sin(ht * 1.2 + 2) + Math.sin(ht * 2.7) * 0.4) * sw * 0.7;
    const roll = c.roll + Math.sin(t * 0.9) * s * T.shakeMaxDeg * Math.PI / 180;
    let dist = c.d, lift = 0;
    if (this.trans) { const k = 1 - easeInOut(this.trans.t / 1.1); lift = (this.trans.down ? 1 : -1) * k * 10 * this.opts.motion; dist *= 1 + k * 0.3; }
    const yaw = out ? T.camYaw : room ? 0.04 : 0.1, shift = asp < 1 ? 0 : out ? T.camShift : room ? 0.12 : 0.3;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    // Keep the lens level and slide the frustum, so the eye sits low near the
    // street (little foreground, lots of sky) while verticals stay parallel.
    const half = (dist / d) * viewH / 2, off = shift * half;
    const ex = c.x + ox + sr * off, ey = c.y + oy + lift - cr * off;
    const at = [ex, ey, 0], eye = [ex - Math.sin(yaw) * dist, ey, Math.cos(yaw) * dist];
    return { eye, at, up: [-sr, cr, 0], fov, near: 0.6, far: 3000, shift, focus: [c.x, c.y, 0] };
  }

  // ------------------------------------------------------------ frame
  draw(g, dt, rdt = dt) {
    if (this.lvl !== g.lvl || this.contract !== g.contract) this.enter(g);
    if (!this.S) { // still fetching this level: hold on black
      this.S = this.scene(g.contract, g.lvl); this.waiting = !this.S;
      if (!this.S) { const gl = this.R.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0.02, 0.02, 0.025, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.fade = 1; return; }
      this.snap = true; this.fade = 1;
    }
    this.waiting = false;
    this.time += dt;
    const S = this.S, R = this.R, W = g.W, h = g.hero;
    const lv = g.inLimbo ? null : W.levels[g.me.lvl];
    if (this.trans) { this.trans.t += rdt; if (this.trans.t > 1.1) this.trans = null; }
    let cam = this.camera(g, this.override ? 0 : rdt);
    if (this.override) cam = { fov: 0.6, near: 0.5, far: 2500, up: [0, 1, 0], ...this.override(g, this) };
    else if (this.camMod) cam = this.camMod(cam, g, this);
    this.camNow = cam; this.focus = cam.focus || cam.at;
    R.begin(cam);
    const E = this.environment(g, dt);
    if (this.envMod) this.envMod(E, g, this);

    for (const m of S.statics) R.draw(m);
    this.drawScenery(g, S, lv, dt, E);

    // dynamic groups
    if (lv) {
      if (!this.grpT) this.grpT = S.L.groups.map(G => (lv.on(G.id) ? 1 : 0));
      for (const d of S.dyn) {
        const on = lv.on(d.g) ? 1 : 0;
        let t = this.grpT[d.g];
        t = d.toggle ? on : clamp(t + (on ? 1 : -1) * dt / d.dur, 0, 1);
        this.grpT[d.g] = t;
        for (const p of d.parts) { const M = p.pose(t); if (M) R.draw(p.gpu, M); }
      }
      if (!this.hideProps) this.drawProps(g, lv, dt);
    } else {
      // the way out of limbo
      const x = S.L.edge;
      R.sprite(1, x + 1, 14, -1, 1, 1.6, 1.3, 0.9, 0.5, 6, 3, 14, 0, 0, 0, 2);
      R.sprite(1, x, 5, 0, 5, 1.5, 1.2, 0.8, 0.5 + 0.2 * Math.sin(this.time * 3));
    }
    for (const l of S.lights) if (Math.abs(l[0] - this.focus[0]) < 45) R.light(l[0], l[1], l[2], l[3], l[4] * (E.lightK ?? 1), l[5] * (E.lightK ?? 1), l[6] * (E.lightK ?? 1));
    for (const q of S.glows) if (Math.abs(q[0] - this.focus[0]) < 60) R.sprite(1, q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]);

    this.drawActors(g, lv, dt);
    if (lv) this.drawHazards(g, lv);
    this.drawWeather(g, S, dt, cam, E);
    if (this.extra) this.extra(g, this, dt);
    this.fx.update(dt); this.fx.draw();

    // post
    const P = E.post;
    this.fade = Math.max(0, this.fade - rdt * 2.5); this.flashA = Math.max(0, this.flashA - rdt * 2.2);
    this.warp = Math.max(0, this.warp - rdt * 1.5); this.hurtA = Math.max(0, this.hurtA - rdt * 2); this.aberr = Math.max(0, this.aberr - rdt * 2);
    const tr = this.trans ? 1 - smooth(this.trans.t / 0.7) : 0;
    P.fade = Math.max(this.fade, tr, this.fadeHold || 0);
    P.flash = this.flashA; P.flashCol = this.flashC;
    P.warp = (this.warp + tr) * this.opts.motion; P.aberr = (this.aberr + tr + (g.slow > 0 ? 0.5 : 0)) * this.opts.motion;
    const low = !g.inLimbo && h.hp < h.maxHp * 0.3 ? 0.35 + 0.1 * Math.sin(this.time * 5) : 0;
    P.hurt = Math.max(low, this.hurtA * 0.6 * Math.max(0.3, this.opts.flash));
    R.render(E);
  }

  environment(g, dt) {
    const S = this.S, B = S.env, W = g.W;
    const E = this.E = { ...B, post: { ...B.post }, time: this.time, fog: [...B.fog], misc: [...B.misc] };
    const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const toward = (O, k) => { for (const key in O) { const a = E[key], b = O[key]; if (key === 'post') { for (const q in b) E.post[q] = Array.isArray(b[q]) ? mix3(E.post[q], b[q], k) : lerp(E.post[q], b[q], k); } else if (Array.isArray(b)) E[key] = b.map((v, i) => lerp(a[i], v, k)); else if (typeof b === 'number') E[key] = lerp(a ?? b, b, k); } };
    if (S.idx === 0) {
      // the further into the mark's mind, the harder it rains
      const lv = W.levels[0], prog = clamp(this.focus[0] / S.L.bounds.x1, 0, 1);
      const target = this.stormOverride ?? clamp(0.3 + prog * 0.7 + lv.sus / 250, 0, 1);
      this.storm = this.storm === undefined || Math.abs(target - this.storm) > 0.6 ? target : damp(this.storm, target, 0.8, dt);
      const k = this.storm;
      if (B.storm) toward(B.storm, k);
      E.rain = clamp(0.25 + k * 0.9, 0, 1);
    }
    if (S.idx === 2) {
      const x = this.focus[0], inside = S.L.zones.some(z => (z.k === 'hall' || z.k === 'lab' || z.k === 'core') && x > z.x0 + 2 && x < z.x1);
      this.indoor = this.indoor === undefined ? +inside : damp(this.indoor, +inside, 3, dt);
      const k = this.indoor;
      if (B.inside) toward(B.inside, k);
      if (k > 0.5) { E.env = 'bunker'; E.mirrorY = B.insideY; }
      E.shelter = lerp(0.35, 1, k); E.vista = 'snow';
      if (B.pano) E.pano = [B.pano[0], (x - 200) * 0.00012, B.pano[2]];
      const core = S.L.zones.find(z => z.k === 'core');
      const inCore = core && x > core.x0 + 1 && x < core.x1 + 2 ? 1 : 0;
      this.core = this.core === undefined ? inCore : damp(this.core, inCore, 3, dt);
      if (B.core && this.core > 0.01) toward(B.core, this.core * k);
      if (W.phase >= PH.ESCAPE && W.phase !== PH.LOST && B.alarm) {
        toward(B.alarm, 1);
        const alarm = 0.5 + 0.5 * Math.sin(this.time * 6) * this.opts.flash;
        if (k > 0.5) E.envTint = mix3(E.envTint || [1, 1, 1], [1.8, 0.6, 0.5], alarm * 0.6);
      }
    }
    if (W.phase === PH.KICK && S.idx < 3) { E.post.sat *= 0.85; E.post.bloom *= 1.4; }
    if (g.slow > 0) E.post.sat *= 0.8;
    // the mirror follows the floor under the action
    if (S.floorAt && !(S.idx === 2 && this.indoor > 0.5)) {
      const y = this.camNow.mirrorY ?? S.floorAt(this.focus[0], this.override ? this.focus[1] : g.hero.fy);
      E.mirrorY = y;
    } else if (this.camNow.mirrorY !== undefined) E.mirrorY = this.camNow.mirrorY;
    E.shadowC = [this.focus[0], this.focus[1], -2];
    if (this.camNow.shadowR) E.shadowR = this.camNow.shadowR;
    if (this.camNow.shadowC) E.shadowC = this.camNow.shadowC;
    return E;
  }

  drawScenery(g, S, lv, dt, E) {
    const R = this.R, t = this.time;
    if (S.fold) {
      // each fold the crew makes bends the far bank further over the sky
      let n = 0, tot = 0; for (const G of S.L.groups) if (G.kind === 'fold') { tot++; if (lv.on(G.id)) n++; }
      const grand = lv.on(S.L.grand);
      const target = this.foldOverride ?? (grand ? 1 : 0.5 + 0.25 * (n / tot));
      if (S.foldK === undefined || this.foldSnap) S.foldK = target;
      this.foldSnap = false;
      S.foldK = damp(S.foldK, target, 0.9, dt);
      this.drawFold(S, S.foldK);
    }
    if (S.swingers) {
      for (const s of S.swingers) {
        if (Math.abs(s.x - this.focus[0]) > 40) continue;
        const gg = s.room >= 0 ? lv.rooms[s.room] : 0, target = gg === 1 ? Math.PI / 2 * 0.9 : gg === 3 ? -1.4 : gg === 2 ? 3 : 0;
        s.va += ((target - s.a) * 12 - s.va * 1.5) * dt; s.a += s.va * dt;
        const a = s.a + Math.sin(t * 1.3 + s.x) * 0.02 + this.trauma * Math.sin(t * 20) * 0.05;
        R.draw(S.chand, mat(s.x, s.y, s.z, a, t * 0.05, 0, s.s));
        R.sprite(1, s.x + Math.sin(a) * 2.1 * s.s, s.y - Math.cos(a) * 2.1 * s.s, s.z + 1.5, 3.2 * s.s, 1, 0.65, 0.3, 0.22);
      }
      for (const f of S.floaters) {
        const room = S.L.rooms[f.room]; if (Math.abs(f.px - this.focus[0]) > 40) continue;
        const gg = lv.rooms[f.room], free = g.W.phase === PH.KICK;
        const gx = free ? 0 : -UX[gg] * 25, gy = free ? Math.sin(t + f.x) : -UY[gg] * 25;
        f.vx += gx * dt; f.vy += gy * dt; f.px += f.vx * dt; f.py += f.vy * dt; f.a += f.va * dt;
        const m = 0.5; let hit = false;
        if (f.px < room.x0 + m) { f.px = room.x0 + m; f.vx *= -0.3; hit = true; } if (f.px > room.x1 - m) { f.px = room.x1 - m; f.vx *= -0.3; hit = true; }
        if (f.py < room.y0 + m) { f.py = room.y0 + m; f.vy *= -0.3; hit = true; } if (f.py > room.y1 - m) { f.py = room.y1 - m; f.vy *= -0.3; hit = true; }
        if (hit) { f.va *= 0.6; f.vx *= 0.9; f.vy *= 0.9; let d = gg * Math.PI / 2 - f.a; d = Math.atan2(Math.sin(d), Math.cos(d)); f.a += d * Math.min(1, dt * 8); }
        const c = Math.cos(f.a), s = Math.sin(f.a);
        R.draw(S.floatG[f.k], mat(f.px + s * 0.5 * f.s, f.py - c * 0.5 * f.s, f.z, f.a, f.x, 0, f.s));
      }
      for (const c of S.clocks || []) {
        // hotel clocks run on dream time, three times over
        const a = -t * T.dilation[1] * 0.35;
        R.draw(this.props.hand, mat(c.x, c.y, c.z, a, 0, 0, 1, 1.7, 1)); R.draw(this.props.hand, mat(c.x, c.y, c.z + 0.02, a / 12 - 1, 0, 0, 1.6, 1.1, 1));
      }
    }
    if (S.shafts && this.R.q.detail) for (const s of S.shafts) {
      if (Math.abs(s[0] - this.focus[0]) > 30) continue;
      const c = S.idx === 2 ? [0.5, 0.6, 0.75, 0.08] : [0.8, 0.55, 0.35, 0.05];
      R.sprite(1, s[0] + 1.2, s[1] - 2.5, s[2] + 2.5, 1, c[0], c[1], c[2], c[3], 6, s[3] * 0.6, s[4] * 0.9 + 2, 0, Math.PI + 0.35, 0, 2);
    }
    if (S.wheel) {
      const v = S.vaultWheel, open = lv.L.vaults.reduce((a, id) => Math.max(a, lv.prog[id]), 0);
      S.wheelA = (S.wheelA || 0) + dt * (0.05 + (g.W.crew.some(m => m.ch >= 0 && m.lvl === 2) ? 1.5 : 0));
      R.draw(S.wheel, mat(v.x, v.y, v.z, S.wheelA + open * 3));
      R.sprite(1, v.x, v.y, v.z + 0.8, 8, 1, 0.7, 0.35, 0.06 + open * 0.4);
    }
    const cx = this.focus[0], q = R.q.detail;
    if (S.blobs) for (const b of S.blobs) if (Math.abs(b[0] - cx) < 40) R.sprite(0, b[0], b[1], b[2], 1, 0, 0, 0, b[5], 16, b[3], b[4], 0, 0, 0, 3);
    if (S.washes) for (const c of S.washes) if (Math.abs(c[0] - cx) < 40) R.sprite(1, c[0], c[1], c[2], 1, c[5], c[6], c[7], c[8], 19, c[3], c[4], 0, 0, 0, 2);
    if (S.cones && q) for (const c of S.cones) if (Math.abs(c[0] - cx) < 40) R.sprite(1, c[0], c[1], c[2], 1, c[5], c[6], c[7], c[8] * (E.coneK ?? 1), 18, c[3], c[4], 0, c[9] || 0, c[0] * 0.13, 2);
    if (S.mist && q) for (const c of S.mist) if (Math.abs(c[0] - cx) < 60 + c[3]) { const f = c[6] || E.fogCol; R.sprite(0, c[0], c[1], c[2], 1, f[0] * 1.15, f[1] * 1.15, f[2] * 1.15, c[5] * (E.mistK ?? 1), 17, c[3], c[4], 0, 0, (c[0] * 0.071) % 1, 2, 1); }
    if (S.steam && q && dt > 0) for (const c of S.steam) if (Math.abs(c[0] - cx) < 30 && this.r() < dt * 5) this.fx.add({ x: c[0] + (this.r() - 0.5) * 0.6, y: c[1] + 0.2, z: c[2], vx: -0.5, vy: 1.1 + this.r() * 0.5, life: 3.5, s0: 0.4, s1: 1.8, c: [0.42, 0.45, 0.5], a: 0.16, add: false, shape: 12, p1: this.r(), vr: 0.3, drag: 0.3 });
    if (S.traffic) for (const c of S.traffic) {
      if (cx < c.x0 - 40 || cx > c.x1 + 40) continue;
      // in from a side street, along the run, out at the far end
      const turn = 30, len = c.x1 - c.x0, tot = len + turn * 2, u = ((t * c.v + c.ph * (tot + 30)) % (tot + 30));
      if (u > tot) continue;
      let x, z, a;
      const R0 = 4;
      if (u < turn) { const k = turn - u; if (k > R0) { x = c.x0; z = c.z - k; a = -Math.PI / 2; } else { const th = (1 - k / R0) * Math.PI / 2; x = c.x0 + R0 - Math.cos(th) * R0; z = c.z - R0 + Math.sin(th) * R0; a = th - Math.PI / 2; } }
      else if (u < turn + len) { x = c.x0 + R0 + (u - turn) * (len - 2 * R0) / len; z = c.z; a = 0; }
      else { const k = u - turn - len; if (k > R0) { x = c.x1; z = c.z - k; a = Math.PI / 2; } else { const th = k / R0 * Math.PI / 2; x = c.x1 - R0 + Math.sin(th) * R0; z = c.z - R0 + Math.cos(th) * R0; a = th; } }
      R.draw(c.gpu, mat(x, c.y, z, 0, a), { mirror: true });
      const fx = Math.cos(a), fz = -Math.sin(a);
      R.sprite(1, x + fx * 2.6, c.y + 0.75, z + fz * 2.6 + 0.5, 1.1, 1.2, 1.1, 0.95, 0.6);
      R.sprite(1, x - fx * 2.5, c.y + 0.8, z - fz * 2.5 + 0.5, 0.8, 1.4, 0.1, 0.05, 0.6);
      R.sprite(1, x + fx * 5, c.y + 0.05, z + fz * 5, 1, 1, 0.9, 0.75, 0.25, 16, 3.5, 1.6, 0, a, 0, 3);
      R.sprite(0, x, c.y + 0.03, z, 1, 0, 0, 0, 0.6, 16, 3, 1.5, 0, a, 0, 3);
      R.light(x + fx * 4, c.y + 1, z + fz * 4, 8, 1.0, 0.95, 0.8);
    }
    if (S.crowd && q) {
      let n = 0; const cap = q > 1 ? 7 : 3;
      for (let i = 0; i < S.crowd.length && n < cap; i++) {
        const c = S.crowd[i]; if (cx < c.x0 - 25 || cx > c.x1 + 25) continue;
        const len = c.x1 - c.x0, u = (((c.ph * len * 2 + t * Math.abs(c.v)) % (len * 2)) + len * 2) % (len * 2);
        const x = c.x0 + (u < len ? u : 2 * len - u), face = u < len ? 1 : -1;
        if (Math.abs(x - cx) > 24) continue;
        const f = this.fig('p' + i, (S.idx === 0 ? 'civ' : 'in:') + c.k); if (!f) continue;
        n++;
        f.update(dt, { x, y: c.y + 0.85, z: c.z, g: 0, face, speed: c.v ? face * Math.abs(c.v) : 0, vy: 0, ground: true, st: c.st || 'move', umbrella: S.idx === 0, yaw: c.yaw });
        this.drawFig(f, { lod: 1, alpha: 1 });
        R.sprite(0, x, c.y + 0.03, c.z, 1, 0, 0, 0, 0.4, 16, 0.7, 0.5, 0, 0, 0, 3);
      }
    }
    if (S.movers) for (const mv of S.movers) { if (Math.abs(mv.x - cx) > (mv.range || 60)) continue; const M = mv.pose(t, this); if (M) R.draw(mv.gpu, M, mv.o); }
    for (const b of S.beacons || []) R.sprite(1, b[0], b[1], b[2], 8, 3, 0.3, 0.2, (Math.sin(t * 3) > 0.3 ? 1 : 0.15));
    if (S.towers) for (const tw of S.towers) {
      let a = tw.lean, y = tw.y;
      if (tw.fall) { const p = ((g.limboT || t) * 0.02 + tw.ph * 0.03) % 0.5; a += tw.fall * p * p * 2.5; y -= p * 30; }
      const s = tw.s || 1; R.draw(tw.gpu, mat(tw.x, y, tw.z, a, tw.ry || 0, 0, s), { cast: false, s: s * 1.1 });
    }
  }

  drawFold(S, k) {
    const R = this.R, Fd = S.fold, C = FOLD, cx = this.focus[0];
    const len = Fd.len * C.s, nt = Fd.gpu.length;
    // The far city hinges up like a drawbridge: one crease lifts a wall of
    // streets across the horizon, a second folds a ceiling back overhead.
    const a1 = 0.35 + 1.15 * smooth(k / 0.8), a2 = 0.95 * smooth((k - 0.55) / 0.45);
    let M = M4.mul(mat(cx * C.par + C.x, C.y, C.z, 0, C.yaw, 0), mat(-C.before * len, 0, 0));
    const step = mat(len, 0, 0), sc = mat(0, 0, 0, 0, 0, 0, C.s);
    const shift = mat(0, 0, Fd.depth * C.s * 0.42);
    for (let j = -C.before, end = C.after; j < end; j++) {
      if (j === 0) M = M4.mul(M, mat(0, 0, 0, a1));
      else if (j === C.wall && a2 > 0.001) M = M4.mul(M, mat(0, 0, 0, a2));
      // each slab keeps its own daylight, so the folded streets stay legible
      const [lx, ly, lz] = C.sun, d = [M[0] * lx + M[4] * ly + M[8] * lz, M[1] * lx + M[5] * ly + M[9] * lz, M[2] * lx + M[6] * ly + M[10] * lz];
      const dim = j >= C.wall ? 1 - 0.3 * a2 : 1;
      R.draw(Fd.gpu[((j % nt) + nt) % nt], M4.mul(M4.mul(M, shift), sc), { cast: false, s: C.s * 1.1, haze: C.haze, sun: [d, C.sunCol.map(v => v * dim)], amb: [M[4], M[5], M[6], C.amb * dim], edge: Fd.depth });
      M = M4.mul(M, step);
    }
    R.draw(S.tower.gpu, mat(cx * 0.8 + C.towerX, -4, -240, 0, 0.4, 0, 1.4), { cast: false });
  }

  drawProps(g, lv, dt) {
    const R = this.R, P = this.props, t = this.time, cx = this.focus[0], W = g.W;
    for (const o of lv.L.objs) {
      if (Math.abs(o.x - cx) > 45) continue;
      const done = lv.isDone(o.id), rot = o.g * Math.PI / 2, ux = UX[o.g], uy = UY[o.g];
      const at = (hgt, z = -0.6) => [o.x + ux * hgt, o.y + uy * hgt, z];
      const M = (z = -0.6, s = 1) => mat(o.x, o.y, z, rot, 0, 0, s);
      const u = usable(W, g.me.lvl === lv.idx ? g.me : { lvl: lv.idx }, o);
      const pulse = 0.75 + 0.25 * Math.sin(t * 3 + o.id);
      const prog = lv.prog[o.id];
      switch (o.type) {
        case 'whisper': {
          R.draw(P.whisper, M());
          if (!done) {
            const [x, y, z] = at(1.75 + Math.sin(t * 2 + o.id) * 0.1);
            R.draw(P.whisperGem, mat(x, y, z, t * (2 + prog * 10), 0.3, 0, 1.1 + prog * 0.4), { cast: false });
            R.sprite(1, x, y, z - 0.3, 1.4, 1.3, 0.7, 0.3, 0.3 * pulse);
            R.sprite(1, x + ux * 5, y + uy * 5, z - 0.4, 1, 1.2, 0.7, 0.3, 0.12, 6, 0.7, 6, 0, rot, 0, 2);
            R.light(x, y, 0.5, 6, 1.2, 0.75, 0.3);
            if (this.r() < dt * 6) this.fx.add({ x: x + (this.r() - 0.5), y, z, vx: ux * 1.2, vy: uy * 1.2 + 0.2, life: 1.2, s0: 0.05, c: GOLD });
          }
          break;
        }
        case 'seam': {
          R.draw(P.seam, M(-1));
          if (!done) {
            const [x, y, z] = at(1.75 + Math.sin(t * 2.5) * 0.08, -1);
            R.draw(P.seamGem, mat(x, y + 0.1, z, 0, t * 1.5, 0, o.grand ? 1.6 : 1.2), { cast: false });
            R.sprite(1, x, y, z - 0.2, o.grand ? 2.2 : 1.3, 0.2, 0.6, 1.1, 0.35 * pulse);
            R.light(x, y, 0.5, 6, 0.25, 0.6, 1.0);
            // ghost of what will be built
            for (const b of lv.L.boxes) if (b.grp === o.grp) {
              const w = b.x1 - b.x0;
              R.sprite(1, (b.x0 + b.x1) / 2, b.y1, 1.5, 1, 0.3, 0.9, 1.5, 0.35 * pulse, 13, w / 2, 0.05, 0, 0, 0, 2);
              for (let i = 0; i < w; i += 2) { const ph = (t * 0.8 + i * 0.13) % 1; R.sprite(1, b.x0 + ((i + t * 3) % w), b.y1 - 0.4 * ph, 0, 0.1, 0.4, 1.0, 1.6, (1 - ph) * 0.8, 0); }
            }
          }
          break;
        }
        case 'cache': if (u) { R.draw(P.cache, M(-0.4, 1.2)); const [x, y, z] = at(0.5); R.sprite(1, x, y, z + 0.4, 1.2, 1.5, 0.6, 0.8, 0.35 * pulse); } break;
        case 'vial': if (!done) { const y = o.y + 1 + Math.sin(t * 3 + o.x) * 0.12; R.draw(P.vial, mat(o.x, y, 0, 0.3, t * 2, 0, 1.5), { cast: false }); R.sprite(1, o.x, y, -0.2, 0.8, 1.4, 1.0, 0.4, 0.35); } break;
        case 'sabotage': R.draw(P.sabotage, M(-1.2), done ? { tint: [0, 0.05, 0.02] } : null); if (!done) R.sprite(1, o.x, o.y + 1.3, -0.9, 1.1, 1.6, 0.4, 0.2, 0.35 * pulse); break;
        case 'drop': {
          R.draw(P.drop, M(0));
          const ready = lv.whispers >= T.whisperNeed;
          const c = ready ? [0.5, 1.3, 2.2] : [0.8, 0.3, 0.2];
          R.sprite(1, o.x, o.y + 1.1, -0.5, 1.3, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.4 * pulse);
          if (ready && W.phase === PH.HEIST) { R.sprite(1, o.x, o.y + 4, -1.8, 1, c[0], c[1], c[2], 0.14, 6, 1.4, 4, 0, 0, 0, 2); R.sprite(1, o.x, o.y + 0.05, 0, 1, c[0], c[1], c[2], 0.35, 2, 2.4, 1.6, 0, 0, 0.03, 3); }
          R.light(o.x, o.y + 2, 1.0, 8, c[0] * 0.4, c[1] * 0.4, c[2] * 0.4);
          break;
        }
        case 'lift': R.draw(P.lift, M(0)); R.sprite(1, o.x, o.y + 1.4, -1.3, 2.2, 0.5, 0.65, 1.0, 0.2); break;
        case 'rig': R.draw(P.rig, M(0)); if (u) R.sprite(1, o.x, o.y + 0.8, -0.6, 1.4, 0.4, 1.2, 1.6, u.ok ? 0.35 * pulse : 0.1); break;
        case 'vault': {
          const truth = lv.revealed && o.truth, dead = done && !o.truth;
          R.draw(P.vault, M(0), dead ? { alpha: 0.35, tint: [0.1, 0, 0] } : truth ? { tint: [0.25 * pulse, 0.16 * pulse, 0.05], rim: [1, 0.8, 0.4, 1] } : lv.revealed ? { alpha: 0.3 } : null);
          if (truth || (!lv.revealed && !done && lv.boss === 2)) R.sprite(1, o.x, o.y + 1.4, -0.5, truth ? 3.5 : 2, 1.6, 1.0, 0.4, (truth ? 0.6 : 0.25) * pulse);
          if (done && o.truth) R.sprite(1, o.x, o.y + 1.4, -0.5, 6, 2, 1.5, 0.8, 0.6);
          break;
        }
        case 'kick':
          R.draw(P.kick, M(0));
          if (W.phase >= PH.ESCAPE) { R.sprite(1, o.x, o.y + 15, -1.8, 1, 1.6, 1.1, 0.5, 0.3, 6, 2, 15, 0, 0, 0, 2); R.sprite(1, o.x, o.y + 4.2, -1.2, 3.5, 2, 1.3, 0.5, 0.5 * pulse); R.light(o.x, o.y + 4, 0, 14, 2, 1.4, 0.7); }
          break;
      }
      if (prog > 0 && prog < 1 && !done) {
        const [x, y] = at(o.type === 'vault' ? 3.4 : 2.9);
        R.sprite(0, x, y, 1, 0.5, 0.02, 0.02, 0.03, 0.6, 1);
        R.sprite(1, x, y, 1.05, 0.48, 1.6, 1.1, 0.5, 1, 14, 0, 0, 0, 0, prog, 0);
      }
    }
    // hidden things shimmer faintly for the curious
    for (const G of lv.L.groups) {
      if ((G.kind !== 'veil' && G.kind !== 'lucid' && G.kind !== 'brittle' && G.kind !== 'shake') || lv.on(G.id) !== G.init || Math.abs(G.x - cx) > 30) continue;
      const near = clamp(1 - Math.abs(G.x - g.hero.x) / 16, 0, 1);
      if (G.kind === 'veil' || G.kind === 'lucid') {
        if (this.r() < dt * (4 + near * 14)) this.fx.add({ x: G.x + (this.r() - 0.5) * 3, y: G.y + (this.r() - 0.5) * 4, z: G.kind === 'veil' ? 3.2 : 0, vy: 0.6, life: 1.2, s0: 0.09, c: G.kind === 'lucid' ? CYAN : [1.6, 1.2, 2.4], shape: 11 });
        if (G.kind === 'lucid') for (const b of lv.L.boxes) if (b.grp === G.id) R.sprite(1, (b.x0 + b.x1) / 2, b.y1 - 0.15, 0, 1, 0.3, 0.8, 1.4, 0.10 + 0.12 * near * (0.5 + 0.5 * Math.sin(t * 4)), 13, (b.x1 - b.x0) / 2, 0.15, 0, 0, 0, 2);
        if (G.kind === 'veil') R.sprite(1, G.x - 1, G.y, 3.3, 3, 0.8, 0.6, 1.4, 0.25 * near * (0.6 + 0.4 * Math.sin(t * 5)));
      } else R.sprite(1, G.kind === 'shake' ? G.x - G.len / 2 : G.x - 2, G.y + (G.kind === 'shake' ? 1 : 0), 2.5, 2.5, 0.4, 1.0, 1.8, 0.35 * near * (0.6 + 0.4 * Math.sin(t * 5)));
    }
    for (const s of lv.slabs) R.draw(P.slab, mat(s.x, s.y, 0, s.g * Math.PI / 2), { cast: false, alpha: Math.min(clamp(0.3 + s.ttl * 0.5, 0, 1), clamp((ROLES[1].skillS - s.ttl) * 6, 0.1, 1)) });
  }

  drawActors(g, lv, dt) {
    const R = this.R, h = g.hero, W = g.W, t = this.time, cx = this.focus[0];
    const dress = k => (this.lvl === 2 && k !== 'mimic' && k !== 'shade' ? 'w:' + k : k);
    // contact shadow under every pair of feet
    const shadow = (x, y, gg, z = 0, a = 0.5) => { if (gg === 0) R.sprite(0, x, y + 0.03, z, 1, 0, 0, 0, R.sm ? a * 0.8 : a * 1.3, 16, 0.75, 0.55, 0, 0, 0, 3); };
    const kick = W.phase === PH.KICK && !g.inLimbo && g.me.lvl > 0;
    const far = (x, y) => { const e = this.camNow.eye; return Math.hypot(e[0] - x, e[1] - y, e[2]) > 34 ? 1 : undefined; };

    // crew
    if (!g.inLimbo) for (const m of W.crew) {
      if (m === g.me || m.lvl !== g.me.lvl || Math.abs(m.x - cx) > 40) continue;
      if (m.limbo) { R.sprite(1, m.x, m.y, 0, 1.2, ...ROLE_C[m.role], 0.2); continue; }
      const key = m.guise > 0 ? 'in:' + (m.slot + 1) : dress(ROLES[m.role].id);
      const f = this.fig('c' + m.slot, key); if (!f) continue;
      const d = Math.max(dt, 1e-4);
      if (f.lx === undefined || Math.hypot(m.x - f.lx, m.y - f.ly) > 6) { f.lx = m.x; f.ly = m.y; f.vx = 0; f.vy = 0; }
      if (dt > 0) { f.vx = damp(f.vx, (m.x - f.lx) / d, 12, dt); f.vy = damp(f.vy, (m.y - f.ly) / d, 12, dt); }
      f.lx = m.x; f.ly = m.y;
      if (m.actN !== f.actN) { f.actN = m.actN; f.actT = 0; f.act = m.act; }
      f.actT = (f.actT ?? 9) + dt;
      const sp = toU(m.g, f.vx, f.vy), vy = UX[m.g] * f.vx + UY[m.g] * f.vy;
      let st = !m.alive ? 'dead' : m.st === 'use' || m.ch >= 0 ? 'use' : 'move';
      if (m.alive && f.actT < 0.3) st = f.act <= 2 ? 'strike' : f.act === 3 ? 'dash' : f.act === 4 ? 'cast' : st;
      if (m.st === 'hurt') st = 'hurt';
      if (kick && m.alive) st = 'float';
      const z = m.z ?? -0.5 - (m.slot % 4) * 0.35 - (m.owner ? -0.3 : 0.3);
      const air = Math.abs(vy) > 2.5 || m.st === 'glide';
      const near = W.foes.some(e => e.lvl === m.lvl && e.aggro && e.st !== 'dead' && Math.abs(e.x - m.x) < 6);
      f.update(dt, { x: m.x, y: m.y, z, g: m.g, face: m.face, speed: Math.abs(sp) < 0.3 ? 0 : sp, vy, ground: !air, st, stT: f.actT, act: f.act, role: m.role, combat: near, ...m.pose });
      const c = ROLE_C[m.role];
      this.drawFig(f, { rim: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.35], alpha: 1, lod: far(m.x, m.y) });
      if (m.st === 'glide' && !kick && dt > 0 && this.r() < 0.3) this.fx.add({ x: m.x, y: m.y + (this.r() - 0.5), z, life: 0.35, s0: 0.06, c, a: 0.5 });
      if (!air) shadow(m.x, m.y - 0.85, m.g, z);
    }
    // foes
    if (lv) for (const e of W.foes) {
      if (e.lvl !== g.me.lvl || Math.abs(e.x - cx) > 40) continue;
      const civ = e.k === 'civ' || e.st === 'hidden';
      const key = civ ? (this.lvl === 0 ? 'civ' : 'in:') + (e.id % 6) : dress(e.k);
      const f = this.fig('f' + e.id, key); if (!f) continue;
      const gg = e.b ? e.b.g : e.g || 0, D = FOES[e.k];
      if (f.lx === undefined) { f.lx = e.x; f.ly = e.y; f.vx = f.vy = 0; f.seed = e.id; }
      if (dt > 0) { const k = Math.hypot(e.x - f.lx, e.y - f.ly) > 5 ? 0 : 1; f.vx = damp(f.vx, k * (e.x - f.lx) / dt, 10, dt); f.vy = damp(f.vy, k * (e.y - f.ly) / dt, 10, dt); }
      f.lx = e.x; f.ly = e.y;
      const sp = toU(gg, f.vx, f.vy), vy = UX[gg] * f.vx + UY[gg] * f.vy;
      const st = { idle: 'move', move: 'move', spawn: 'move', hidden: 'move' }[e.st] || e.st;
      const z = ((e.id * 0.37) % 1 - 0.5) * 0.9 - (civ && !e.aggro ? 1.2 : 0);
      f.z = f.z === undefined ? z : damp(f.z, z, 3, dt);
      const ground = e.b ? e.b.ground || Math.abs(vy) < 1 : Math.abs(vy) < 2;
      let look = 0;
      if (civ && !e.aggro && lv.sus > 15 && Math.abs(e.x - h.x) < 10) look = clamp((h.x - e.x) * e.face > 0 ? 0 : 1.2 * -e.face, -1.2, 1.2);
      const bob = e.st === 'held' ? 0.3 + Math.sin(t * 3 + e.id) * 0.08 : 0;
      f.flashT = (f.flashT || 0) - dt; f.guardDown = e.guardDown > 0;
      const S = { x: e.x + UX[gg] * bob, y: e.y + UY[gg] * bob, z: f.z, g: gg, face: e.face, speed: Math.abs(sp) < 0.4 ? 0 : sp, vy, ground, st, stT: e.stT, wind: e.windT && D.boss ? e.windT : D.wind, mode: e.mode, combat: e.aggro && !D.ranged, aimUp: e.ay ? Math.asin(clamp(e.ay, -1, 1)) : 0, umbrella: this.lvl === 0 && !e.aggro, guardDown: e.guardDown > 0, look, scale: D.boss ? 1.15 : 1, stunFor: e.stunT };
      f.update(e.st === 'held' && f.init && e.stT > 0.4 ? 0 : dt, S);
      let alpha = 1, tint = null, rim = e.aggro ? [1.2, 0.3, 0.22, 0.4] : null;
      if (e.st === 'dead') alpha = clamp(1 - (e.stT - 0.8) / 0.6, 0, 1);
      if (e.st === 'spawn') { alpha = clamp(e.stT / (D.boss ? 1.4 : 0.7), 0.05, 1); tint = [0.25 * (1 - alpha), 0.05 * (1 - alpha), 0.04 * (1 - alpha)]; }
      if (e.st === 'wind') { const w = clamp(e.stT / (D.boss ? e.windT || 0.6 : D.wind), 0, 1); tint = [0.08 * w * w, 0.01 * w, 0]; rim = [2.4, 0.4, 0.25, 0.6 + w * 0.8]; }
      if (e.st === 'held') { tint = [0.03, 0.02, 0.005]; rim = [2.0, 1.4, 0.5, 1.0]; }
      else if (e.exposed > 0) rim = [1.6, 1.2, 0.4, 0.8];
      if (D.boss) {
        rim = [1.8, 0.25, 0.3, 0.7];
        if (e.st !== 'dead') R.light(e.x + e.face * 1.5, e.y + 2, 2.5, 7, 0.9, 0.75, 0.7);
        if (this.r() < dt * 10) this.fx.add({ x: e.x + (this.r() - 0.5) * 0.8, y: e.y - 0.7 + this.r() * 0.6, z: f.z - 0.3, vy: 0.5 + this.r() * 0.5, vx: (this.r() - 0.5) * 0.6, life: 1.4, s0: 0.3, s1: 0.9, c: [0.05, 0.01, 0.015], a: 0.35, add: false, shape: 12, p1: this.r() });
      }
      if (e.st === 'hidden' && Math.abs(e.x - h.x) < 9 && (t * 1.7 + e.id) % 1 < 0.08) tint = [0.3, 0, 0.03];
      if (f.flashT > 0) { const k = (D.boss ? 0.08 : 0.16) * Math.max(0.25, this.opts.flash); tint = [k, k * 0.9, k * 0.8]; }
      if (alpha <= 0.02) continue;
      this.drawFig(f, { rim, tint, alpha, lod: far(e.x, e.y) });
      if (ground && alpha > 0.5) shadow(e.x, e.y - 0.85, gg, f.z);
      this.telegraph(e, f, gg, D);
    }
    // the player last in spirit, foremost in depth
    const f = this.hidePlayer ? null : this.fig('me', h.guise > 0 ? 'in:4' : dress(ROLES[h.role].id));
    if (f) {
      const near = !g.inLimbo && W.foes.some(e => e.lvl === g.me.lvl && e.aggro && e.st !== 'dead' && Math.abs(e.x - h.x) < 7);
      let st = h.channel >= 0 ? 'use' : h.st; if (kick && h.st === 'move' && !h.b.ground) st = 'float';
      f.update(dt, { x: h.x, y: h.y, z: 0.3, g: h.b.g, face: h.face, speed: getU(h.b), vy: getV(h.b), ground: h.b.ground, st, stT: h.stT, act: h.combo, role: h.role, combat: near, ...this.pose });
      const c = ROLE_C[h.role];
      const blink = h.inv > 0 && h.st !== 'cast' && h.sinceHurt < T.mercyS && Math.floor(t * 20) % 2 ? 0.5 : 1;
      this.drawFig(f, { rim: [c[0] * 0.5 + 0.2, c[1] * 0.5 + 0.2, c[2] * 0.5 + 0.2, 0.4], alpha: blink, tint: h.st === 'hurt' ? [0.25, 0.02, 0.01] : null });
      if (h.b.ground) shadow(h.x, h.fy, h.b.g, 0.3, 0.6);
      // a soft key on the hero so the figure always reads
      const k = this.E?.heroKey || [0.5, 0.5, 0.5];
      R.lights.push([h.x + wX(h.b.g, 1.8 * h.face, 2.2), h.y + wY(h.b.g, 1.8 * h.face, 2.2), 3.5, 8, k[0], k[1], k[2], 0, 100]);
      if (h.b.ground && Math.abs(getU(h.b)) > 5 && this.r() < dt * 8) this.dust(h.fx, h.fy, 1, [UX[h.b.g], UY[h.b.g]], 0.6);
    }
    // spinning totem
    if (h.cd.totem > 0) {
      const age = T.totemCooldownS * h.totem.cd - h.cd.totem;
      if (age < 0.05 || !this.totemAt) this.totemAt = [h.x + wX(h.b.g, h.face * 0.9, 0.6), h.y + wY(h.b.g, h.face * 0.9, 0.6), h.b.g];
      if (age < 1.6) { const [x, y, gg] = this.totemAt; R.draw(this.props.top, mat(x, y, 0.8, gg * Math.PI / 2 + Math.sin(t * 9) * 0.08, t * 40, 0, 0.9), { cast: false, rim: [1.5, 1.2, 0.8, 0.8], alpha: clamp((1.6 - age) * 3, 0, 1) }); R.sprite(1, x, y + 0.25, 0.6, 0.9, 1.5, 1.1, 0.5, 0.3); }
    }
    if (this.figs.size > 40) for (const [k, f] of this.figs) if (t - f.seen > 5) this.figs.delete(k);
  }

  telegraph(e, f, gg, D) {
    const R = this.R, ux = UX[gg], uy = UY[gg], rot = gg * Math.PI / 2;
    const hx = e.x + ux * 1.45, hy = e.y + uy * 1.45;
    if (e.st === 'wind') {
      const W = D.boss ? e.windT || 0.6 : D.wind, p = clamp(e.stT / W, 0, 1);
      R.sprite(1, hx, hy, 1, 0.28 + p * 0.12, 3, 0.5, 0.3, 1, 11, 0.16, 0.3 + p * 0.1, 0, rot, 0, 2);
      if ((e.mode === 'shoot' || e.mode === 'knives') && e.ax !== undefined) {
        const len = 16, lock = p > 0.65;
        R.sprite(1, e.x + e.ax * len / 2, e.y + 0.3 + e.ay * len / 2, 0.6, lock ? 0.05 : 0.025, 3, lock ? 0.6 : 0.25, 0.2, lock ? 1 : 0.35 + p * 0.5, 8, e.ax * len / 2, e.ay * len / 2, 0, 0, 0, 1);
        R.sprite(1, e.x + e.ax * 0.7, e.y + 0.3 + e.ay * 0.7, 0.7, 0.25 + p * 0.35, 3, 0.6, 0.3, 0.7);
      } else if (e.mode === 'lunge') {
        R.sprite(0, e.x + e.face * 5.5, e.y, 0.75, 1, 0.5, 0.02, 0.06, 0.6, 5, 5.5, 0.9, 0, 0, p, 2, 6);
        R.sprite(1, e.x + e.face * 5.5, e.y, 0.8, 1, 2.5, 0.2, 0.3, 0.55, 5, 5.5, 0.9, 0, 0, p, 2, 6);
      } else if (e.mode !== 'rain' && e.mode !== 'blink') {
        const reach = D.boss ? 3.2 : D.reach + 0.5, mx = e.x + wX(gg, e.face * reach / 2, -0.8), my = e.y + wY(gg, e.face * reach / 2, -0.8);
        R.sprite(1, mx, my, 0.9, 1, 2.6, 0.35, 0.2, 0.5 + p * 0.5, 13, reach / 2, 0.07, 0, rot, 0, 2);
        R.sprite(1, e.x + wX(gg, e.face * reach * p / 2, -0.72), e.y + wY(gg, e.face * reach * p / 2, -0.72), 0.95, 1, 3, 1.2, 0.6, 0.9, 13, Math.max(0.01, reach * p / 2), 0.05, 0, rot, 0, 2);
      }
    }
    if (e.st === 'stun') { const hd = f.joint('head'); for (let i = 0; i < 3; i++) { const a = this.time * 5 + i * 2.1; R.sprite(1, hd[0] + wX(gg, Math.cos(a) * 0.3, 0.4), hd[1] + wY(gg, Math.cos(a) * 0.3, 0.4), Math.sin(a) * 0.3 + hd[2], 0.09, 2, 1.8, 0.8, 0.9, 11); } }
    if (e.st === 'held') { R.sprite(1, e.x, e.y, 1, 1.25, 1.4, 0.95, 0.35, 0.6, 2, 0, 0, 0, 0, 0.025, 0); const a = this.time * 2; R.sprite(1, e.x, e.y, 1, 1, 1.6, 1.1, 0.4, 0.8, 13, 0.02, 0.4, 0, a, 0, 2); }
  }

  drawHazards(g, lv) {
    const R = this.R;
    for (const b of g.bolts) {
      const knife = b.cause.includes('Shade'), c = knife ? [3, 0.4, 0.6] : [4, 1.8, 0.6];
      if (knife) R.draw(this.held.knife, mat(b.x, b.y, 0.6, Math.atan2(b.dy, b.dx) - Math.PI / 2, 0, 0, 2), { cast: false });
      R.sprite(1, b.x - b.dx * 0.7, b.y - b.dy * 0.7, 0.6, 0.06, c[0], c[1], c[2], 1, 3, b.dx * 1.1, b.dy * 1.1, 0, 0, 0, 1);
      R.sprite(1, b.x, b.y, 0.6, 0.4, c[0], c[1], c[2], 0.6);
    }
    for (const z of g.zones) {
      const p = clamp(z.t / z.wait, 0, 1), shade = z.kind === 'rain';
      R.sprite(0, z.x, z.y + 1.3, 0.85, 1, 0.55, 0.03, 0.02, 0.75, 5, z.r, 1.3, 0, 0, p, 2, z.r / 1.3);
      R.sprite(1, z.x, z.y + 1.3, 0.9, 1, 1.8, shade ? 0.15 : 0.4, 0.15, 0.4, 5, z.r, 1.3, 0, 0, p, 2, z.r / 1.3);
      R.sprite(1, z.x, z.y + 0.05, 0, 1, 2.5, 0.5, 0.2, 0.8, 9, z.r, z.r, 0, 0, p, 3);
      if (shade) R.sprite(1, z.x, z.y + 6, 0.5, 1, 2.5, 0.3, 0.6, p * 0.8, 8, 0.15 + (1 - p) * 0.1, 6, 0, 0, 0, 2);
      else { const fallH = (1 - p * p) * (z.top ??= Math.min(14, lv.S.ray(z.x, z.y + 1, 0, 1, 14))); if (p > 0.3) R.draw(this.props.debris, mat(z.x, z.y + 0.6 + fallH, 0.2, z.x + p * 5, p * 3, 0, 1.1)); }
    }
  }

  drawWeather(g, S, dt, cam, E) {
    const R = this.R, q = R.q.parts * (cam.weather ?? 1);
    // keep the volume between the lens and a little behind the action
    const ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2], dist = Math.hypot(ex - this.focus[0], ey - this.focus[1], ez - this.focus[2]);
    const close = this.override ? clamp(dist / 14, 0.35, 2.5) : 1;
    const cx = this.override ? lerp(ex, this.focus[0], 0.6) : this.focus[0], cy = this.override ? lerp(ey, this.focus[1], 0.6) : this.focus[1], cz = this.override ? lerp(ez, this.focus[2], 0.6) : 0;
    const span = 26 * close, H = 18 * close;
    let n = 0, kind = '';
    if (S.idx === 0) { kind = 'rain'; n = (E.rain || 0) * 900 * q; }
    else if (S.idx === 2) { kind = 'snow'; n = 700 * q * (1 - (this.indoor || 0)); }
    else if (S.idx === 1) { kind = 'mote'; n = 60 * q; }
    else { kind = 'ash'; n = 120 * q; }
    if (g.W.phase === PH.ESCAPE && S.idx === 2) n = 600 * q * (1 - (this.indoor || 0) * 0.7);
    const r = this.r, Wt = this.weather;
    while (Wt.length < n) Wt.push({ x: r() * 200, y: r() * 200, z: -14 + r() * 24, s: 0.5 + r() });
    const slow = (g.W.phase === PH.KICK ? 0.08 : 1) * (this.weatherK ?? 1);
    const wind = S.idx === 2 ? (g.W.phase === PH.ESCAPE ? 9 : 2.5) + (this.quakeT > 0 ? 10 : 0) : 1.5;
    if (this.quakeT > 0) this.quakeT -= dt;
    const roof = kind === 'rain' ? (S.roof ??= S.L.zones.find(z => z.k === 'depot') || null) : null;
    const wrap = (v, c, s) => c + ((((v - c) % (s * 2)) + s * 3 + s * 2 * 1000) % (s * 2)) - s;
    const rc = E.fogCol;
    for (let i = 0; i < n && i < Wt.length; i++) {
      const p = Wt[i];
      let vx = 0, vy = 0;
      if (kind === 'rain') { vx = -2.5; vy = -22 * (0.8 + p.s * 0.3); }
      else if (kind === 'snow') { vx = -wind * p.s + Math.sin(this.time + i) * 0.6; vy = -1.6 * p.s - 0.5; }
      else if (kind === 'mote') { vx = Math.sin(this.time * 0.3 + i) * 0.2; vy = 0.1 * Math.sin(i); }
      else { vx = 1.5 * p.s; vy = 0.4 * Math.sin(this.time * 0.5 + i) - 0.2; }
      p.x += vx * dt * slow; p.y += vy * dt * slow;
      const x = wrap(p.x, cx, span), y = wrap(p.y, cy, H), z = cz + p.z * Math.min(1, close);
      if (kind === 'rain') {
        if (roof && x > roof.x0 && x < roof.x1 + 6 && y < roof.y1 + 20) continue;
        const len = 0.016 * Math.max(0.15, slow);
        R.sprite(1, x, y, z, 0.011 * Math.max(0.6, close), 0.25 + rc[0], 0.27 + rc[1], 0.3 + rc[2], 0.32, 3, vx * len, vy * len, 0, 0, 0, 1);
      } else if (kind === 'snow') R.sprite(0, x, y, z, (0.03 + p.s * 0.03) * Math.max(0.6, close), 1.1, 1.15, 1.25, 0.75, 16);
      else if (kind === 'mote') R.sprite(1, x, y, p.z * 0.25 - 1, 0.03, 1.5, 1.0, 0.5, 0.3 * (0.5 + 0.5 * Math.sin(this.time + i)));
      else R.sprite(0, x, y, z, 0.035, 0.25, 0.24, 0.24, 0.5, 16);
    }
    if (kind === 'rain' && n > 50 && dt > 0 && !g.inLimbo && g.hero.b.ground && !(roof && cx > roof.x0 - 12)) for (let i = 0; i < 2 * q * (E.rain || 0) + r(); i++) if (r() < dt * 40) { const x = cx + (r() - 0.5) * 28; if (S.floorAt(x, g.hero.fy) !== g.hero.fy || Math.abs(g.hero.x - x) > 8) continue; this.fx.add({ x, y: g.hero.fy + 0.04, z: (r() - 0.5) * 8, vy: 0.8, life: 0.12, s0: 0.03, s1: 0.08, c: [0.4, 0.45, 0.55], a: 0.5 }); }
  }

  // screen position in CSS pixels
  toScreen(x, y, z = 0) { const o = this.R.project(x, y, z, this._p || (this._p = [0, 0, 0])); return [o[0] * this.cw, o[1] * this.ch, o[2]]; }
}
