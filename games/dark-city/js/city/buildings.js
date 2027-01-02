// Keeps one drawn building for each building of the simulation.
import * as THREE from '../vendor/three.js';
import { clamp, damp, rng } from '../core/util.js';
import { TUNE } from './tuning.js';
import { plan, emit, styleOf } from './arch.js';
import { Motion, Courses } from './motion.js';
import { Facades, FACES } from './builder.js';
import { BatchSet, Store, buildingTable, facadeTable, templateGeometry } from './batch.js';
import { buildKit } from './kit.js';
import { buildingMaterials } from './material.js';

let kit = null, kitUsers = 0;
function useKit() { kit ||= buildKit(templateGeometry); kitUsers++; return kit; }
function freeKit() { if (--kitUsers <= 0 && kit) { for (const k in kit) kit[k].geo.dispose(); kit = null; kitUsers = 0; } }

const toLocal = (b, x, z) => { const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
export const toWorld = (b, lx, lz) => { const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0); return [b.x + lx * c + lz * s, b.z - lx * s + lz * c]; };
// How far two buildings overlapped where they were first placed.
function restOverlap(a, b) {
  const A = a.home, B = b.home; if (!A || !B || A.x === undefined) return 0;
  const [lx, lz] = toLocal(A, B.x, B.z), rel = (B.yaw || 0) - (A.yaw || 0), c = Math.abs(Math.cos(rel)), s = Math.abs(Math.sin(rel));
  return Math.min(A.w / 2 + (B.w * c + B.d * s) / 2 - Math.abs(lx), A.d / 2 + (B.w * s + B.d * c) / 2 - Math.abs(lz));
}
const inside = (b, x, z, pad = 0) => { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) <= b.w / 2 + pad && Math.abs(lz) <= b.d / 2 + pad; };

export class Buildings {
  constructor(R, city, root, T, U, signs, o = {}) {
    Object.assign(this, { R, city, root, T, U, signs, o });
    this.level = R.q?.level ?? 2; this.qk = R.q?.city ?? 0.75;
    const store = new Store(32); this.tables = { b: buildingTable(0, store), f: facadeTable(0, store) };
    this.facades = new Facades(this.tables.f);
    this.mats = buildingMaterials(R, T, U, this.tables, signs);
    this.set = new BatchSet(root, useKit(), this.mats, (R.q?.shadows || 0) > 0);
    this.items = new Map(); this.list = []; this.dirty = true; this.lodClock = 0; this.events = [];
    this.rand = rng(city.def?.seed ?? 5);
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sphere = new THREE.Sphere();
    this.sync(true);
  }

  // Which sides of a building look onto open ground.
  exposure(b) {
    const out = [], home = b.home || b, me = { x: home.x, z: home.z, w: home.w, d: home.d, yaw: home.yaw || 0 };
    const near = this.city.list.filter(o => o !== b && Math.abs(o.x - me.x) < 120 && Math.abs(o.z - me.z) < 120 && ((o.home?.h ?? o.h) > 2));
    for (let i = 0; i < 4; i++) {
      const [nx, nz] = FACES[i]; let blocked = 0;
      for (const u of [-0.3, 0, 0.3]) {
        const lx = nx ? nx * (me.w / 2 + 3.5) : u * me.w, lz = nz ? nz * (me.d / 2 + 3.5) : u * me.d, [x, z] = toWorld(me, lx, lz);
        if (near.some(o => inside(o.home || o, x, z))) blocked++;
      }
      out.push(blocked < 2);
    }
    return out;
  }

  layer(it, style, salt = 0) {
    const b = it.b, w = Math.max(1, b.w), d = Math.max(1, b.d);
    let src = salt || it.replanned ? Object.assign(Object.create(b), { home: { h: b.h > 3 ? b.h : (b.anim?.goal?.h ?? b.goal?.h ?? b.home?.h ?? 20) } }) : b;
    if (!!b.tunable !== it.tunable) src = Object.assign(src === b ? Object.create(b) : src, { tunable: it.tunable });
    const P = plan(src, style, { w, d, exposed: it.exposed, front: it.front, salt, skew: this.o.skew, replanned: it.replanned });
    const C = new Courses(P.G, P.S0, P.top); C.reset(b.h);
    return { P, C, style, salt, cache: new Map(), cap: 0 };
  }

  add(b, initial) {
    const it = { b, slot: this.tables.b.take(), m: new Motion(b), lod: 2, live: false, key: '', grind: [0, 0, 0, 0], dust: 0, seen: true, fresh: true, blackout: 0 };
    // Tasks mark whatever they move as tunable. Only what the set declared shapes the building,
    // so that a tower keeps its crown when the player is asked to mend it.
    const def = this.city.def, spec = def?.buildings?.find((s, i) => (s.id ?? `b${i}`) === b.id);
    it.tunable = !!(spec ? spec.tunable : def?.grid && /^g\d+_\d+_/.test(String(b.id)) ? def.grid.tunable : b.tunable);
    it.exposed = b.exposed ? b.exposed.slice() : this.exposure(b);
    // the front is +Z unless a neighbour stands hard against it
    it.front = it.exposed[0] ? 0 : [2, 1, 3].find(i => it.exposed[i]) ?? 0;
    if (!it.exposed.some(Boolean)) it.exposed = [true, true, true, true];
    it.A = this.layer(it, styleOf(b.style)); it.B = null; it.style0 = b.style; it.sig = this.sig(b);
    it.mode = Math.floor(this.rand() * 4); it.morph = 0;
    if (!initial && b.h > 0.5) it.m.resprout();
    this.items.set(b, it); this.list.push(it); this.dirty = true;
    return it;
  }
  sig(b) { return `${b.sign}|${b.crown}|${b.seed}|${!!b.walk}|${b.form || ''}`; }
  remove(it) { this.tables.b.give(it.slot); this.items.delete(it.b); this.list.splice(this.list.indexOf(it), 1); this.dirty = true; it.gone = true; this.events.push({ type: 'gone', it }); }

  sync(initial) {
    const L = this.city.list;
    if (L.length === this.list.length && !initial) { let same = true; for (let i = 0; i < L.length; i++) if (L[i] !== this.list[i].b) { same = false; break; } if (same) return; }
    const now = new Set(L);
    for (const it of [...this.list]) if (!now.has(it.b)) this.remove(it);
    for (const b of L) if (!this.items.has(b)) this.add(b, initial);
    this.list = L.map(b => this.items.get(b));
  }

  pieces(it, Ly) {
    const b = it.b, P = Ly.P;
    const need = Math.ceil(Math.max(0, Math.max(b.h, b.anim?.goal?.h || 0, b.goal?.h || 0) - P.G) / (P.S0 * 0.86)) + 1;
    if (need > Ly.cap) { Ly.cap = need + (b.tunable || b.walk || P.dormant || (it.live && !b.anim) ? TUNE.spareStoreys : it.live ? 2 : 1); Ly.cache.clear(); }
    const bent = Math.abs(b.twist || 0) > 0.01 || Math.abs(b.lean || 0) > 0.01;
    const dmg = (b.damage || 0) > 0.3;
    const lod = it.lod, live = it.live && lod < 2 && it.rich !== false;
    const key = `${lod}${live ? 'l' : ''}${bent ? 'b' : ''}${dmg ? 'd' : ''}`;
    let pc = Ly.cache.get(key);
    if (!pc) {
      pc = emit(P, { lod, live, bent, damage: dmg, storeys: lod === 2 ? Math.max(Ly.cap, 24) : Ly.cap, facades: this.facades, signs: this.signs });
      if (Ly.cache.size > 3) Ly.cache.delete(Ly.cache.keys().next().value);
      Ly.cache.set(key, pc);
    }
    return pc;
  }

  // Where a planned building spills light on the pavement, thinned to a handful.
  lightsFor(Ly) {
    const all = emit(Ly.P, { lod: 1, storeys: 1, facades: this.facades, signs: this.signs }).lights;
    const out = []; for (const l of all.sort((a, b) => b.k - a.k)) if (out.length < 5 && !out.some(q => Math.hypot(q.x - l.x, q.z - l.z) < 7)) out.push(l);
    return out;
  }

  // Follows style, style2 and morph, and re-plans when the footprint outgrows its layout.
  restyle(it, dt) {
    const b = it.b, s1 = styleOf(b.style), s2 = b.style2 ? styleOf(b.style2) : null, mo = clamp(b.morph || 0, 0, 1);
    const sig = this.sig(b);
    if (sig !== it.sig) { it.sig = sig; it.A = this.layer(it, it.A.style, it.A.salt); if (it.B) it.B = this.layer(it, it.B.style, it.B.salt); if (it.keepA) it.keepA = this.layer(it, it.keepA.style, 0); this.dirty = true; }
    if (it.auto) { // self-driven change
      it.auto.t += dt / it.auto.dur; it.morph = Math.min(1, it.auto.t);
      if (it.morph >= 1) { it.A = it.B; it.B = null; it.auto = null; it.morph = 0; this.dirty = true; }
      return;
    }
    if (b.style !== it.style0) {
      it.style0 = b.style;
      if (it.doneFor && s1 === it.A.style) { it.doneFor = null; it.keepA = null; }                         // the caller committed a finished morph
      else if (it.B && it.B.style === s1) { it.A = it.B; it.B = null; it.morph = 0; this.dirty = true; }
      else if (s1 !== it.A.style) {
        it.doneFor = null; it.keepA = null;
        if (it.fresh || b.h < 0.5 || !this.started) { it.A = this.layer(it, s1); it.B = null; this.dirty = true; }
        else { this.change(it, s1, 0, TUNE.restyleS); return; }
      }
    }
    const want = s2 && s2 !== (it.doneFor ? it.keepA : it.A).style && mo > 0.0005;
    if (want) {
      if (mo >= 0.9995) { // fully consumed: show the second style alone
        if (it.doneFor !== s2) { if (it.doneFor) { it.A = it.keepA; it.B = null; } it.keepA = it.A; it.A = it.B && it.B.style === s2 ? it.B : this.layer(it, s2, 1); it.B = null; it.doneFor = s2; it.morph = 0; this.dirty = true; }
        return;
      }
      if (it.doneFor) { it.B = it.A; it.A = it.keepA; it.doneFor = null; it.keepA = null; this.dirty = true; }
      if (!it.B || it.B.style !== s2) { it.B = this.layer(it, s2, 1); this.dirty = true; }
      it.morph = mo; return;
    }
    if (it.doneFor) { it.A = it.keepA; it.doneFor = null; it.keepA = null; this.dirty = true; }
    if (it.B) { it.B = null; it.morph = 0; this.dirty = true; }
    // footprint far from the one planned for
    const P = it.A.P, rw = b.w / P.W, rd = b.d / P.D, lim = 1 + TUNE.rebuildWidthRatio;
    if (!P.special && b.h > 3 && (rw > lim || rd > lim || rw < 1 / lim || rd < 1 / lim) && it.lod < 2) {
      const g = b.anim?.goal || b.goal; it.replanned = true;
      this.change(it, it.A.style, 0, TUNE.restyleS, g && (g.w || g.d) ? g : null);
    }
  }
  change(it, style, salt, dur, goal) {
    const b = it.b; let Ly;
    if (goal) { const w = b.w, d = b.d; b.w = goal.w ?? w; b.d = goal.d ?? d; try { Ly = this.layer(it, style, salt); } finally { b.w = w; b.d = d; } }
    else Ly = this.layer(it, style, salt);
    it.B = Ly; it.auto = { t: 0, dur }; it.morph = 0; it.mode = (it.mode + 1) % 4; this.dirty = true;
  }

  chooseLods(cam, force) {
    const lv = this.level, reach = this.o.reach ?? 1, nearM = TUNE.nearM * this.qk * reach, midM = TUNE.midM * this.qk * reach, hy = TUNE.lodHysteresis;
    const maxN = TUNE.maxNear[lv] ?? 8, maxM = TUNE.maxMid[lv] ?? 30;
    const cand = [];
    for (const it of this.list) {
      const b = it.b; if (b.h < 0.05 && !b.anim && !b.goal) { it.dist = 1e9; continue; }
      const [lx, lz] = toLocal(b, cam.x, cam.z);
      const dx = Math.max(0, Math.abs(lx) - b.w / 2), dz = Math.max(0, Math.abs(lz) - b.d / 2), dy = Math.max(0, cam.y - (b.y + b.h), b.y - cam.y);
      const d = Math.hypot(dx, dy, dz); it.dist = d;
      // favour what is on screen, what matters to play, and what is already detailed
      this.sphere.center.set(b.x, b.y + b.h / 2, b.z); this.sphere.radius = Math.hypot(b.w, b.d, b.h) / 2 + 5;
      it.seen = this.frustum.intersectsSphere(this.sphere);
      let score = d * (it.seen ? 1 : 1.8) * (it.lod === 0 ? 1 - hy : 1) * (b.solid === false ? 1.6 : 1) * (b.hero ? 0.5 : 1);
      if (it.m.active || it.B) score *= it.live && it.rich ? 0.6 : 0.7;
      cand.push([score, it]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    let n = 0, m = 0, budget = force ? 1e9 : 3, rich = TUNE.maxLive[lv] ?? 8;
    for (const [s, it] of cand) {
      let lod = 2; const b = it.b;
      const area = (b.w + b.d) * Math.min(b.h, 160) / 600, cost = clamp(area, 0.5, 5) * (it.live ? 1.5 : 1);
      // the nearest is always drawn in full
      if (s < nearM * (it.lod === 0 ? 1 + hy : 1) && maxN > 0 && (n === 0 || n + cost <= maxN + 0.5)) { lod = 0; n += cost; }
      else if (s < midM * (it.lod <= 1 ? 1 + hy : 1) && m < maxM) { lod = 1; m++; }
      const busy = it.m.active || !!it.B;
      if (busy && lod === 2 && lv > 0 && rich > 0 && s < midM * 1.8) lod = 1;
      if (b.lod !== undefined) lod = b.lod;
      // only so many can be worked storey by storey; the rest move as whole masses
      const r = !busy || lod === 0 || !!it.B || b.lod !== undefined || (rich > 0 && (it.seen || it.dist < 30 || (it.live && it.rich)));
      if (busy && r) rich--;
      if (r !== (it.rich !== false)) { it.rich = r; if (it.live) this.dirty = true; }
      if (lod !== it.lod) { if (lod < it.lod && budget-- <= 0) { this.lodClock = 1; continue; } it.lod = lod; this.dirty = true; }
    }
  }

  update(dt, camera) {
    this.sync(false);
    const cam = this.camPos ||= new THREE.Vector3();
    if (camera) {
      camera.updateMatrixWorld(); cam.setFromMatrixPosition(camera.matrixWorld); this.root.worldToLocal(cam);
      this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.root.matrixWorld); this.frustum.setFromProjectionMatrix(this.pm);
    }
    for (const it of this.list) {
      const b = it.b, m = it.m;
      let moving = m.step(dt);
      if (dt <= 0) { const c = m.read(); for (const k in c) if (c[k] !== m.prev[k]) { m.snap(); m.cut = true; moving = true; break; } if ((b.glow || 0) !== m.glow || (b.strain || 0) !== m.strain) { m.glow = b.glow || 0; m.strain = b.strain || 0; moving = true; } }
      this.restyle(it, dt);
      const live = (m.active || !!it.B) && this.level > 0;
      if (live !== it.live) { it.live = live; this.dirty = true; }
      if (m.started) { this.events.push({ type: 'start', it }); this.lodClock = 1; }
      if (m.stopped) this.events.push({ type: 'stop', it });
      let ch = moving || it.fresh || !!it.auto || !!it.touch; it.touch = false;
      if (it.B !== it.wasB) { it.wasB = it.B; ch = true; if (!it.B) this.events.push({ type: 'restyled', it }); }
      const goal = b.anim?.goal?.h ?? b.goal?.h;
      for (const Ly of [it.A, it.B]) if (Ly) {
        if (m.cut || it.fresh) Ly.C.reset(b.h);
        else if (Ly.C.step(b.h, goal, dt, m.idle > 0.4)) ch = true;
        if (it.lod < 2 && (b.h - Ly.P.G) / (Ly.P.S0 * 0.86) + 1 > Ly.cap) this.dirty = true;
      }
      const form = (b.damage > 0.3 ? 1 : 0) + (Math.abs(b.twist || 0) > 0.01 || Math.abs(b.lean || 0) > 0.01 ? 2 : 0) + (b.h < 0.05 && !m.active && !b.anim ? 4 : 0);
      if (form !== it.form) { it.form = form; this.dirty = true; }
      if (b.lit !== it.lit || b.damage !== it.dmg || b.flood !== it.flood || m.cut) { it.lit = b.lit; it.dmg = b.damage; it.flood = b.flood; ch = true; }
      if (it.grind[3] > 0 || it.grindT > 0) { it.grind[3] = damp(it.grind[3], it.grindT || 0, 6, dt); if (it.grind[3] < 0.005 && !it.grindT) it.grind[3] = 0; ch = true; }
      it.ch = ch;
    }
    if (TUNE.on.grind) this.grind();
    this.lodClock += dt;
    if (camera && (this.lodClock > 0.25 || !this.started || this.jumped(cam))) { this.chooseLods(cam, !this.started || this.jumped(cam)); this.lastCam = cam.clone(); this.lodClock = 0; }
    if (this.dirty) this.rebuild();
    for (const it of this.list) if (it.ch || it.fresh || it.B) { this.write(it); it.fresh = false; }
    this.tables.b.flush(); this.tables.f.flush(); this.signs.flush();
    this.started = true;
  }
  jumped(cam) { return this.lastCam && this.lastCam.distanceToSquared(cam) > 900; }

  rebuild() {
    this.set.begin();
    for (const it of this.list) {
      const b = it.b; if (b.h < 0.05 && !it.m.active && !b.anim) { it.hidden = true; continue; }
      it.hidden = false;
      const cut = it.B ? 1 : 0;
      it.pc = this.pieces(it, it.A);
      this.set.add(it.pc, cut, it.slot, 0);
      if (it.B) this.set.add(this.pieces(it, it.B), 1, it.slot, 1);
      it.ch = true;
    }
    this.set.end(); this.dirty = false; this.version = (this.version || 0) + 1;
  }

  grind() {
    for (const it of this.list) it.grindT = 0;
    for (const it of this.list) {
      if (!it.m.active || it.m.idle > 0.3 || it.b.h < 1) continue;
      const a = it.b;
      for (const jt of this.list) {
        if (jt === it) continue; const b = jt.b; if (b.h < 1) continue;
        const R = (a.w + a.d + b.w + b.d) * 0.5; if (Math.abs(a.x - b.x) > R || Math.abs(a.z - b.z) > R) continue;
        if (a.y > b.y + b.h || b.y > a.y + a.h) continue;
        const [lx, lz] = toLocal(a, b.x, b.z);
        const rel = (b.yaw || 0) - (a.yaw || 0), c = Math.abs(Math.cos(rel)), s = Math.abs(Math.sin(rel));
        const ex = (b.w * c + b.d * s) / 2, ez = (b.w * s + b.d * c) / 2;
        const ox = a.w / 2 + ex - Math.abs(lx), oz = a.d / 2 + ez - Math.abs(lz);
        if (ox < -TUNE.grindGapM * 0.5 || oz < -TUNE.grindGapM * 0.5) continue;
        // contact normal along the axis of least overlap
        const alongX = ox < oz, nx = alongX ? Math.sign(lx) || 1 : 0, nz = alongX ? 0 : Math.sign(lz) || 1;
        const pen = Math.max(0, alongX ? ox : oz), half = alongX ? a.w / 2 : a.d / 2;
        // Neighbours sharing a party wall, or set into one another from the start, do not grind
        // merely by rising. It takes fresh pressure between them, or a sideways scrape while touching.
        const rest = restOverlap(a, b), over = Math.min(ox, oz);
        const v = it.m.vel, w = jt.m.vel, rvx = v.x - w.x, rvz = v.z - w.z;
        const [wx0, wz0] = toWorld({ x: 0, z: 0, yaw: a.yaw }, nx, nz);
        const scrape = Math.abs(rvx * wz0 - rvz * wx0);
        if (over - Math.max(rest, 0) < TUNE.grindBiteM && !(over > -0.1 && scrape > 0.4)) continue;
        const k = clamp(0.4 + pen, 0, 1) * clamp(it.m.energy * 2 + 0.3, 0, 1);
        const dist = half - Math.min(pen * 0.5, 1.5);
        if (k >= it.grindT) { it.grindT = k; it.grind[0] = nx; it.grind[1] = nz; it.grind[2] = pen > 0.05 ? dist : half + 0.3; }
        // the same plane seen from the other body
        const [wx, wz] = toWorld(a, nx * dist, nz * dist), [px, pz] = toLocal(b, wx, wz), [qx, qz] = toLocal({ x: 0, z: 0, yaw: b.yaw }, ...toWorld({ x: 0, z: 0, yaw: a.yaw }, -nx, -nz));
        if (k >= jt.grindT) { jt.grindT = k; jt.grind[0] = qx; jt.grind[1] = qz; jt.grind[2] = pen > 0.05 ? px * qx + pz * qz : px * qx + pz * qz + 0.3 + TUNE.grindGapM; }
        // a point on the seam
        const t = this.rand() - 0.5, lo = Math.max(a.y, b.y), hi = Math.min(a.y + a.h, b.y + b.h);
        const span = alongX ? Math.max(0, Math.min(a.d / 2, lz + ez) - Math.max(-a.d / 2, lz - ez)) : Math.max(0, Math.min(a.w / 2, lx + ex) - Math.max(-a.w / 2, lx - ex));
        const mid = alongX ? (Math.min(a.d / 2, lz + ez) + Math.max(-a.d / 2, lz - ez)) / 2 : (Math.min(a.w / 2, lx + ex) + Math.max(-a.w / 2, lx - ex)) / 2;
        const [cx, cz] = alongX ? toWorld(a, nx * dist, mid + t * span) : toWorld(a, mid + t * span, nz * dist);
        it.contact = { x: cx, z: cz, lo, hi, k, other: jt, nx: (wx - a.x), nz: (wz - a.z) };
      }
    }
    for (const it of this.list) if (!it.grindT) it.contact = null;
  }

  write(it) {
    const b = it.b, m = it.m, A = this.tables.b.data, o = this.tables.b.at(it.slot), P = it.A.P;
    const put = (i, x, y, z, w) => { const j = o + i * 4; A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + 3] = w; };
    const h = Math.max(0, b.h);
    put(0, b.x, b.y || 0, b.z, b.yaw || 0);
    put(1, b.w, h, b.d, b.twist || 0);
    const lay = (Ly, i, j) => {
      const Q = Ly.P, C = Ly.C, drop = Math.min(0, h - C.G);
      put(i, b.w / Q.W, b.d / Q.D, C.S / Q.S0, C.S);
      put(j, Math.max(0, C.G + drop), drop, (Q.seed % 997) + 1, Q.dormant || 0);
    };
    lay(it.A, 2, 6); lay(it.B || it.A, 8, 9);
    const lean = Math.tan(clamp(b.lean || 0, -1.2, 1.2)), ld = b.leanDir || 0;
    const mo = this.U.uCyS.value.z;
    put(3, Math.sin(ld) * lean, Math.cos(ld) * lean, m.sx.x * mo, m.sz.x * mo);
    put(4, Math.max(m.energy, it.auto ? 0.6 * Math.sin(it.morph * Math.PI) : 0), m.tele, m.slide, m.tremor);
    put(5, m.glow, m.strain, clamp(b.damage || 0, 0, 1), clamp(b.lit ?? 0.35, 0, 1));
    put(7, it.morph, b.morphMode ?? it.mode, m.sprout, m.spin);
    put(10, ...it.grind);
    const Q = it.B && it.morph > 0.5 ? it.B.P : P;
    put(11, P.skew[0], P.skew[1], P.taper, 0);
    const fc = b.floodC || Q.floodC;
    put(12, fc[0], fc[1], fc[2], b.flood ?? Q.flood * (h > 12 ? 1 : 0.4));
    put(13, m.lead.x * mo, m.ripple, m.phase, it.B ? 1 : 0);
    put(14, (P.seed % 89) + 1, P.twistStep, Q.grime, 0.6 + 0.8 * clamp((b.lit ?? 0.35) * 2, 0, 1));
    put(15, it.blackout, b.floodReach ?? clamp(h * 0.35, 8, 30), it.live ? m.works : 0, 0);
    // setbacks, so that the outline of a held tower follows its true shape
    const Ly = it.B && it.morph > 0.5 ? it.B : it.A, kx = b.w / Q.W, kz = b.d / Q.D, ky = Ly.C.S / Q.S0;
    const steps = Q.steps || (Q.steps = Q.special === 'spire' ? [{ w: Q.W * 0.62, d: Q.D * 0.62, z: 0, k1: 3 }, { w: Q.W * 0.8, d: Q.D * 0.8, z: 0, k1: 8 }] : Q.tiers.slice(0, -1).slice(0, 2));
    for (let i = 0; i < 2; i++) { const t = steps[i]; if (t) put(16 + i, t.w / 2 * kx, t.d / 2 * kz, t.z * kz, (Q.top + t.k1 * Q.S0) * ky); else put(16 + i, 0, 0, 0, 0); }
    this.tables.b.dirty = true;
  }

  dispose() {
    this.set.dispose(); this.tables.b.dispose();
    for (const M of this.mats) { M.mat.dispose(); M.depth.dispose(); M.dist.dispose(); }
    freeKit();
  }
}
