// Clustered forward lights. Any number may exist; the most relevant `maxLights` are uploaded
// each frame into a world-space grid around the camera.
import * as THREE from '../vendor/three.module.min.js';
import { G, LIGHT_TEX_W, LIGHT_ROWS } from './shaders.js';
import { TUNE } from './tuning.js';
import { comfortOf } from './comfort.js';
import { MAX_LAYERS, severity, medianKept, layersFor, fitGrid, cellsOf, plan } from './lightshare.js';

const GRID = 32;
const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Sphere();
export const toColor = (c, d = 0xffffff) => (c && c.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace) : new THREE.Color(c ?? d));
export const toVec = (v, out = new THREE.Vector3()) => (!v ? out : v.isVector3 ? out.copy(v) : Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.set(v.x || 0, v.y || 0, v.z || 0));

const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash1(i) * (1 - u) + hash1(i + 1) * u; };

// Animation curves for practical lights. Returns a multiplier.
export function flicker(kind, t, seed = 0, rate = 1) {
  if (!kind) return 1;
  if (typeof kind === 'function') return kind(t);
  const x = t * rate + seed * 17.31;
  switch (typeof kind === 'number' ? 'noise' : kind) {
    case 'noise': case true: case 'fire': case 'candle': { const a = typeof kind === 'number' ? kind : kind === 'candle' ? 0.25 : 0.4; return 1 - a + a * (vnoise(x * 7) * 0.65 + vnoise(x * 17) * 0.35) * 1.4; }
    case 'fluorescent': case 'broken': case 'faulty': { const burst = vnoise(x * 0.7); if (burst < 0.55) return 1; const s = hash1(Math.floor(x * 6)); return s > 0.4 ? 1 : 0.1; }
    case 'pulse': return 0.65 + 0.35 * Math.sin(x * 3);
    case 'strobe': return ((t + seed * 0.37) * Math.min(2 * rate, TUNE.strobeMaxHz)) % 1 < 0.5 ? 1 : 0.05;
    case 'beacon': case 'alarm': return 0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(x * 5), 3);
    case 'tv': return 0.6 + 0.5 * vnoise(x * 5) + 0.15 * hash1(Math.floor(x * 12));
    case 'police': return ((t + seed * 0.5) * Math.min(1.5 * rate, TUNE.strobeMaxHz)) % 1 < 0.4 ? 1 : 0.05;
    default: return 1;
  }
}

const shareOf = v => (v === undefined || v === null ? 1 : v === false ? 0 : Math.max(0, +v || 0));

// How much of a light counts toward the light estimate effects read (R.fxLight).
// `fxOwned` is set on lights effects own; set authors also use it to leave a light out.
export const fxShareOf = l => (!l || l.fxOwned || l.userData?.fxOwned ? 0 : shareOf(l.fxShare));

// Light from nearby lamps at a point, for effects. Fills `out` with up to eight of them.
export function fxLamps(active, at, out = [], share = 1) {
  const loc = [0, 0, 0]; let best = null, bw = 0;
  out.length = 0;
  const all = shareOf(share);
  if (all > 0) for (const l of active) {
    const k = fxShareOf(l.l) * all; if (!(k > 0)) continue;
    const dx = l.x - at[0], dy = l.y - at[1], dz = l.z - at[2], d2 = dx * dx + dy * dy + dz * dz, rr = l.r * l.r * 1.5;
    if (d2 > rr) continue;
    const w = (1 - d2 / rr) / Math.pow(Math.max(d2, 4), (l.decay ?? 2) / 2) * 0.5 * k;
    for (let i = 0; i < 3; i++) loc[i] += l.c[i] * w;
    const sc = w * (l.c[0] + l.c[1] + l.c[2]); if (sc > bw) { bw = sc; best = l; }
    if (out.length < 8) out.push({ pos: [l.x, l.y, l.z], color: k === 1 ? l.c : [l.c[0] * k, l.c[1] * k, l.c[2] * k], range: l.r });
  }
  return { loc, best, bw };
}

export class MxLight extends THREE.Object3D {
  constructor(sys, d = {}) {
    super();
    this.isMxLight = true; this.sys = sys;
    const type = d.type || (d.target || d.dir ? 'spot' : 'point');
    this.kind = type === 'spot' || type === 'area' || type === 'rect' ? 'spot' : 'point';
    this.type = 'MxLight';
    this.color = toColor(d.color);
    this.intensity = d.intensity ?? (this.kind === 'spot' ? 20 : 10);
    this.distance = d.range ?? d.distance ?? (this.kind === 'spot' ? 20 : 12);
    this.angle = d.angle ?? (type === 'area' || type === 'rect' ? 1.3 : 0.6);
    this.penumbra = d.penumbra ?? (type === 'area' || type === 'rect' ? 1 : 0.5);
    this.radius = d.radius ?? d.size ?? (type === 'area' || type === 'rect' ? 0.5 : 0.05);
    if (Array.isArray(this.radius)) this.radius = Math.max(...this.radius) * 0.5;
    this.castShadow = d.shadow === 'down' ? 'down' : !!d.shadow;
    this.decay = d.decay ?? 2;
    this.specular = d.specular ?? 1;
    this.volumetric = d.volumetric ?? d.vol ?? (this.kind === 'spot' ? 1 : 0.5);
    this.flicker = d.flicker || null; this.rate = d.rate ?? 1; this.seed = d.seed ?? sys.seedN++;
    this.baked = !!d.baked; this.only = d.only || null; // 'chars' | 'world'
    this.priority = d.priority ?? 1; this.bounce = d.bounce ?? 1;
    this.noDim = !!d.noDim;
    this.fxShare = shareOf(d.fxShare);
    toVec(d.pos || [0, 3, 0], this.position);
    this.target = new THREE.Object3D();
    if (d.target) toVec(d.target, this.target.position);
    else if (d.dir) this.target.position.copy(this.position).add(toVec(d.dir, _v));
    else this.target.position.copy(this.position).add(_v.set(0, -1, 0));
    this.localDir = d.dir && d.parent ? toVec(d.dir).normalize() : null;
    this.fade = 1; this.level = 1; this.wpos = new THREE.Vector3(); this.wdir = new THREE.Vector3(0, -1, 0); this.power = new THREE.Color();
    this.name = d.name || '';
    if (d.userData) Object.assign(this.userData, d.userData);
  }
  sync() {
    const s = this.native;
    this.visible = inScene(s, this.sys.scene);
    this.intensity = s.intensity; this.color.copy(s.color); this.distance = s.distance || 30; this.decay = s.decay ?? 2;
    s.updateWorldMatrix(true, false); this.position.setFromMatrixPosition(s.matrixWorld); this.updateMatrixWorld();
    if (s.isSpotLight) { this.angle = s.angle; this.penumbra = s.penumbra; s.target.updateWorldMatrix(true, false); this.target.position.setFromMatrixPosition(s.target.matrixWorld); this.target.updateMatrixWorld(); }
  }
  // Inverse-square intensity that matches this light a third of the way out.
  get equiv() { return this.decay === 2 ? 1 : Math.pow(Math.max(1, this.distance / 3), 2 - this.decay); }
  get range() { return this.distance; } set range(v) { this.distance = v; }
  remove(o) { if (o) return super.remove(o); this.removeFromParent(); this.target.removeFromParent(); this.sys.drop(this); return this; }
  dispose() { this.remove(); }
  lookAt(x, y, z) { if (x && x.isVector3) this.target.position.copy(x); else if (Array.isArray(x)) toVec(x, this.target.position); else this.target.position.set(x, y, z); this.localDir = null; }
  set(d) {
    if (d.color !== undefined) this.color = toColor(d.color);
    if (d.pos) toVec(d.pos, this.position);
    if (d.target) this.lookAt(toVec(d.target));
    for (const k of ['intensity', 'decay', 'angle', 'penumbra', 'radius', 'flicker', 'rate', 'visible', 'volumetric', 'specular', 'priority']) if (d[k] !== undefined) this[k] = d[k];
    if (d.range !== undefined) this.distance = d.range;
    if (d.fxShare !== undefined) this.fxShare = shareOf(d.fxShare);
    return this;
  }
}

export function createLights(R, globals) {
  const maxTex = 4;
  let data, tex, room = GRID * GRID * maxTex; // grid texels the texture holds
  function alloc() {
    const rows = LIGHT_ROWS + Math.ceil(room / LIGHT_TEX_W);
    data = new Float32Array(LIGHT_TEX_W * rows * 4);
    tex?.dispose();
    tex = new THREE.DataTexture(data, LIGHT_TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; tex.generateMipmaps = false;
    globals.U.mxLights.value = tex;
  }
  alloc();
  const counts = new Uint8Array(GRID * GRID);
  let shared = null, shareCounts = null; // the layered, shared trim in use, or null
  const scratch = [];
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  const group = new THREE.Group(); group.name = 'mx:lights';

  const sys = {
    list: [], flashes: [], active: [],
    // Lights of the shot rig (shotlight.js). They sit beside the set's own and never displace them.
    rig: [], seedN: 1, group, scene: R.scene, get tex() { return tex; }, trimInfo: null, shareTrim: true, dim: 1, gain: 1, fixedExposure: false,
    add(d) {
      const l = new MxLight(sys, d);
      (d.parent || group).add(l);
      if (l.kind === 'spot') (d.parent || group).add(l.target);
      if (d.attach) l.attachTo = d.attach;
      l.persist = !!d.persist; l.temp = !!d.temp; l.auto = !!d.auto; l.owner = d.owner || sys.owner; l.desc = d;
      sys.list.push(l); return l;
    },
    // Native three.js point and spot lights are drawn through the clusters as well, so adding or
    // removing one never recompiles materials. The owner's object stays the control surface.
    adopt(src) {
      if ((src.__mxAdopted && !src.__mxAdopted.dead) || !(src.isPointLight || src.isSpotLight) || src.map) return null;
      const mask = src.layers.mask; src.layers.disableAll();
      const l = sys.add({ type: src.isSpotLight ? 'spot' : 'point', color: src.color, intensity: src.intensity, range: src.distance || 30, decay: src.decay, angle: src.angle, penumbra: src.penumbra, shadow: !!src.castShadow && src.isSpotLight, noDim: true });
      l.native = src; l.mask = mask; l.fxShare = shareOf(src.userData?.fxShare); src.__mxAdopted = l; l.sync();
      return l;
    },
    drop(l) { l.dead = true; if (l.native) { l.native.layers.mask = l.mask; l.native.__mxAdopted = null; } const i = sys.list.indexOf(l); if (i >= 0) sys.list.splice(i, 1); },
    // Detach the current set's lights, keeping them alive.
    stash() { const keep = [], out = []; for (const l of [...sys.list]) { if (l.persist) keep.push(l); else if (l.temp) l.remove(); else out.push(l); } sys.list = keep; sys.flashes.length = 0; forget(); return out; },
    unstash(list) { for (const l of list) { if (l.dead) continue; l.fade = 1; sys.list.push(l); } sys.snap = true; },
    clear(all) { for (const l of [...sys.list]) if (all || !l.persist) l.remove(); sys.flashes.length = 0; sys.active = []; forget(); },
    dispose() { sys.clear(true); tex.dispose(); },
    flash(pos, color = 0xffaa66, intensity = 20, dur = 0.08, range = 10) {
      if (!pos) return null;
      const comfort = comfortOf(R.settings, 'flash'), k = TUNE.flashLightComfort + (1 - TUNE.flashLightComfort) * comfort;
      const f = { pos: toVec(pos), color: toColor(color, 0xffaa66), intensity: intensity * k, dur: Math.max(dur, 0.03), t: 0, range, fresh: true };
      // merge into a nearby live flash instead of piling up
      const near = sys.flashes.find(o => o.pos.distanceToSquared(f.pos) < 1 && o.t < o.dur);
      if (near && sys.flashes.length > 3) { Object.assign(near, f, { intensity: Math.max(f.intensity, near.intensity * 0.8) }); return near; }
      if (sys.flashes.length >= 8) sys.flashes.shift();
      sys.flashes.push(f); return f;
    },
    // World transform and current output of one light.
    eval(l, time) {
      if (l.attachTo) { const a = l.attachTo; if (a.isObject3D) { a.getWorldPosition(l.wpos); } else toVec(a.pos || a, l.wpos); }
      else l.getWorldPosition(l.wpos);
      if (l.kind === 'spot') {
        if (l.localDir) l.wdir.copy(l.localDir).transformDirection(l.matrixWorld);
        else { l.target.getWorldPosition(_t); l.wdir.subVectors(_t, l.wpos); if (l.wdir.lengthSq() < 1e-8) l.wdir.set(0, -1, 0); l.wdir.normalize(); }
      }
      let fl = flicker(l.flicker, time, l.seed, l.rate);
      const comfort = comfortOf(R.settings, 'flash');
      if (comfort < 1 && l.flicker && typeof l.flicker !== 'function') { const rest = /strobe|police|beacon|alarm/.test(l.flicker) ? 0.6 : 1; fl = rest + (fl - rest) * comfort; }
      l.level = fl;
      l.power.copy(l.color).multiplyScalar(Math.max(0, l.intensity) * fl * (l.noDim ? 1 : sys.dim) * sys.gain * (l.follow ?? 1));
    },
    update(camera, dt, time, shadowed, all) {
      const q = R.q;
      if (!all) for (let i = sys.flashes.length - 1; i >= 0; i--) { const f = sys.flashes[i]; if (!f.fresh) f.t += dt; f.fresh = false; if (f.t >= f.dur) sys.flashes.splice(i, 1); }
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      const cp = camera.position, cand = [];
      for (const l of sys.list) {
        if (l.native) l.sync();
        if (!l.visible || l.intensity <= 0 || !inScene(l, R.scene)) { l.fade = 0; continue; }
        if (l.muted && !all) continue;
        sys.eval(l, time);
        _s.center.copy(l.wpos); _s.radius = l.distance;
        const d = Math.max(0, l.wpos.distanceTo(cp) - l.distance * 0.5);
        const vis = all || frustum.intersectsSphere(_s);
        l.score = ((l.power.r + l.power.g + l.power.b) * l.equiv + 0.01) * l.priority * (shadowed?.has(l) ? 100 : 1) / (4 + d * d) * (vis ? 1 : 0.02) * (l.wasActive ? 1.3 : 1);
        if (l.power.r + l.power.g + l.power.b <= 0) { l.score *= 0.001; }
        cand.push(l);
      }
      const budget = Math.max(0, Math.min(q.maxLights, LIGHT_TEX_W) - sys.flashes.length);
      if (cand.length > budget) cand.sort((a, b) => b.score - a.score);
      const act = cand.slice(0, budget);
      const step = dt > 0 ? dt / TUNE.lightFadeSec : 1;
      for (let i = budget; i < cand.length; i++) { cand[i].wasActive = false; cand[i].fade = 0; }
      const crowded = cand.length > budget;
      for (const l of act) { l.fade = sys.snap || !crowded && l.fade >= 1 ? 1 : Math.min(1, l.fade + step); if (!crowded && !l.seen) l.fade = 1; l.seen = l.wasActive = true; }
      const snapped = sys.snap; sys.snap = false;

      // grid placement: cover the active lights near the camera
      const items = [];
      if (!all) for (const f of sys.flashes) { const u = 1 - f.t / f.dur, k = f.intensity * Math.pow(u, TUNE.flashDecayPow); items.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, r: f.range, c: [f.color.r * k, f.color.g * k, f.color.b * k], flags: 2, dx: 0, dy: -1, dz: 0, co: -2, ci: -1, rad: 0.1, spec: 1, vol: 1, e: 1e9 }); }
      for (const l of act) {
        const tile = shadowed?.get(l), down = tile !== undefined && l.kind !== 'spot';
        const spot = l.kind === 'spot', co = spot ? Math.cos(l.angle) : -2, ci = spot ? Math.cos(l.angle * (1 - l.penumbra)) + 1e-4 : -1;
        const c = [l.power.r * l.fade, l.power.g * l.fade, l.power.b * l.fade], e = Math.max(c[0], c[1], c[2]);
        items.push({ x: l.wpos.x, y: l.wpos.y, z: l.wpos.z, r: Math.max(0.01, l.distance), r0: Math.max(0.01, l.distance), c, flags: (l.baked ? 1 : 0) | (l.only === 'chars' ? 4 : l.only === 'world' && !(sys.reclaim && !l.desc?.only && !all) ? 8 : 0) | (tile === undefined ? 0 : (tile + 1) << 4), dx: l.wdir.x, dy: down ? -1 : l.wdir.y, dz: l.wdir.z, co: down ? Math.cos(1.2) : co, ci: down ? Math.cos(0.5) : ci, rad: l.radius, spec: l.specular, decay: l.decay, vol: l.beam || tile !== undefined ? 0 : l.volumetric, l, e });
      }
      sys.active = items;
      let ext = 24;
      for (const it of items) ext = Math.max(ext, Math.min(160, Math.max(Math.abs(it.x - cp.x), Math.abs(it.z - cp.z)) + Math.min(it.r, 30)));
      const cell = Math.max(1.5, Math.ceil((ext * 2) / GRID * 2) / 2), half = (cell * GRID) / 2;
      const ox = Math.floor(cp.x / cell) * cell - half, oz = Math.floor(cp.z / cell) * cell - half;
      // Auto exposure makes up for light lost to trimming. With fixed exposure nothing does, so
      // crowded cells there may hold as many lights as on `high`.
      const per0 = Math.min(16, q.perCell), most = sys.fixedExposure && per0 > 2 ? Math.min(16, Math.max(per0, q.perCellFixed || 0)) : per0;
      let per = per0;
      const base = LIGHT_ROWS * LIGHT_TEX_W * 4;
      const W = LIGHT_TEX_W * 4;
      const each = (it, fn) => {
        let cx = it.x, cz = it.z, cr = it.r;
        if (it.co > 0.7071) { // bounding sphere of a narrow cone
          const sr = it.r / (2 * it.co);
          cx += it.dx * sr; cz += it.dz * sr; cr = sr;
        }
        const x0 = Math.max(0, Math.floor((cx - cr - ox) / cell)), x1 = Math.min(GRID - 1, Math.floor((cx + cr - ox) / cell));
        const z0 = Math.max(0, Math.floor((cz - cr - oz) / cell)), z1 = Math.min(GRID - 1, Math.floor((cz + cr - oz) / cell));
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const nx = Math.max(ox + x * cell, Math.min(cx, ox + (x + 1) * cell)) - cx, nz = Math.max(oz + z * cell, Math.min(cz, oz + (z + 1) * cell)) - cz;
          if (nx * nx + nz * nz <= cr * cr) fn(z * GRID + x);
        }
      };
      // When more lights overlap than a cell holds, pull every range in smoothly (the falloff
      // window follows) so that no light ends in a hard seam.
      const trim = cut => { for (const it of items) if (it.l) it.r = Math.min(it.r0, Math.max(Math.min(it.r0, 1.5), Math.pow(Math.max(it.l.intensity * sys.gain * (it.l.noDim ? 1 : sys.dim), 1e-3) / cut, 1 / Math.max(it.decay, 0.5)))); };
      const overflow = () => { counts.fill(0); let worst = 0; for (const it of items) if (it.l) each(it, i => { if (counts[i] < 255 && ++counts[i] > worst) worst = counts[i]; }); return worst; };
      let cut = 0;
      if (shared && snapped) sys.cutN = -1;
      const fresh = all || sys.cutN !== items.length || !(sys.cutAge++ < 20) || sys.cutPer !== per0 || sys.cutMost !== most;
      let worst = 0;
      if (!fresh) { cut = sys.cut || 0; per = sys.perNow || per0; }
      else if (per > 2 && items.length > per) worst = overflow();
      if (worst > per && most > per) per = Math.min(most, Math.ceil(worst / 4) * 4);
      if (worst > per) {
        let lo = 0.002, hi = 0.002;
        for (let i = 0; i < 12; i++) { hi *= 2; trim(hi); if (overflow() <= per) break; lo = hi; }
        for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; trim(m); if (overflow() <= per) hi = m; else lo = m; }
        cut = hi * 1.1;
      }
      const was = all ? null : shared;
      let use = fresh ? null : shared;
      if (!all) { if (fresh) { sys.cutAge = 0; sys.cutN = items.length; sys.cutPer = per0; sys.cutMost = most; } sys.cut = cut; sys.perNow = per; }
      const rig = all || per <= 2 ? null : sys.rig.length ? sys.rig : null;
      const nt = Math.ceil(per / 4) + (rig ? 1 : 0);
      if (cut) trim(cut);
      if (fresh && cut && q.shareTrim && sys.shareTrim && !R.debug?.noshare) {
        // flashes come and go many times a second in a fight; the same lamps keep their plan
        if (was && !snapped && was.per === per && was.age < 20 && act.length === was.k.size && act.every(l => was.k.has(l))) use = was;
        else { use = shareCut(items, { ox, oz, cell, n: GRID, lay: null }, per, was, snapped); if (use) { use.per = per; use.age = 0; } }
      }
      if (use && !all) use.age++;
      if (!all) { shared = use; sys.trimInfo = use ? use.info : null; }
      if (use) applyShared(use, items, ox, oz, cell, all || snapped || !was ? 1 : 1 - Math.exp(-Math.max(sys.easeDt ?? dt, 0) / TUNE.trimEaseSec));
      const lay = use?.G.lay || null, cellsN = GRID * GRID * (lay ? lay.n : 1);
      if (cellsN * nt > room) { room = Math.max(GRID * GRID * MAX_LAYERS * 3, cellsN * nt); alloc(); }
      if (cut || per > per0) items.sort((p, q2) => q2.e - p.e);
      else if (per <= 2 && items.length > per) items.sort((p, q2) => (q2.l ? q2.l.score : 1e12) - (p.l ? p.l.score : 1e12)); // the minimal tier keeps the strongest
      data.fill(0, base, base + cellsN * nt * 4);
      const cnt = use ? shareCounts.fill(0, 0, cellsN) : counts.fill(0);
      const put = (ci2, i) => { const n = cnt[ci2]; if (n >= per) return; data[base + ci2 * nt * 4 + n] = i + 1; cnt[ci2] = n + 1; };
      items.forEach((it, i) => {
        let o = i * 4;
        data[o] = it.x; data[o + 1] = it.y; data[o + 2] = it.z; data[o + 3] = it.r; o += W;
        data[o] = it.c[0]; data[o + 1] = it.c[1]; data[o + 2] = it.c[2]; data[o + 3] = it.flags; o += W;
        data[o] = it.dx; data[o + 1] = it.dy; data[o + 2] = it.dz; data[o + 3] = it.co; o += W;
        data[o] = it.ci; data[o + 1] = it.rad; data[o + 2] = it.spec; data[o + 3] = it.vol; o += W;
        data[o] = it.decay ?? 2; data[o + 1] = it.l?.bakeId || 0; data[o + 2] = 0; data[o + 3] = 0; o += W;
        data[o] = 0; data[o + 1] = !it.l || it.l.fxOwned && it.l.persist || it.l.userData.keep || it.l.desc?.keep ? 1 : 0; data[o + 2] = 0; data[o + 3] = 0;
        if (use) { const c = sharedCells(use.G, it); for (let j = 0; j < c.length; j++) put(c[j], i); }
        else each(it, ci2 => { const n = counts[ci2]; if (n >= per) return; data[base + ci2 * nt * 4 + n] = i + 1; counts[ci2] = n + 1; });
      });
      const s8 = globals.get(G.SHOT8); s8[0] = items.length; s8[1] = 0;
      if (rig) {
        const Gr = use ? use.G : { ox, oz, cell, n: GRID, lay: null }, cap = nt * 4;
        let n = 0;
        for (const it of rig) {
          const i = items.length + n; if (i >= LIGHT_TEX_W) break; n++;
          let o = i * 4;
          data[o] = it.x; data[o + 1] = it.y; data[o + 2] = it.z; data[o + 3] = it.r; o += W;
          data[o] = it.c[0]; data[o + 1] = it.c[1]; data[o + 2] = it.c[2]; data[o + 3] = it.flags; o += W;
          data[o] = it.dx; data[o + 1] = it.dy; data[o + 2] = it.dz; data[o + 3] = it.co; o += W;
          data[o] = it.ci; data[o + 1] = it.rad; data[o + 2] = it.spec; data[o + 3] = 0; o += W;
          data[o] = 2; data[o + 1] = data[o + 2] = data[o + 3] = 0; o += W;
          data[o] = it.dist; data[o + 1] = 1; data[o + 2] = it.reach; data[o + 3] = it.model || 0;
          const c = cellsOf(Gr, { x: it.cx, y: it.cy, z: it.cz, co: -2 }, it.cr, scratch);
          for (let j = 0; j < c.length; j++) { const k = cnt[c[j]]; if (k >= cap) continue; data[base + c[j] * cap + k] = i + 1; cnt[c[j]] = k + 1; }
        }
        s8[1] = n;
      }
      globals.set(G.LAYERS, lay ? lay.y0 : 0, lay ? 1 / lay.h : 0, lay ? lay.n - 1 : 0, 0);
      tex.needsUpdate = true;
      if (use) globals.set(G.GRID, use.G.ox, use.G.oz, 1 / use.G.cell, GRID); else globals.set(G.GRID, ox, oz, 1 / cell, GRID);
      const g = globals.get(G.LIGHTS); g[0] = items.length + s8[1]; g[1] = nt;
    },
  };

  function forget() { if (shared) sys.cutN = -1; shared = null; sys.trimInfo = null; }

  // Severe cases only: see lightshare.js. `items` carry the plain trim in `r`.
  function shareCut(items, G, per, was, snapped) {
    const kept = medianKept(items);
    let amount = severity(kept);
    // hysteresis, so a set on the edge does not flip between the two
    if (was && !snapped && amount > 0) amount = Math.abs(amount - was.amount) < 0.15 ? was.amount : was.amount + (amount - was.amount) * 0.5;
    if (amount < 0.02) return null;
    for (const it of items) {
      const l = it.l; if (!l) continue;
      it.power = l.intensity * sys.gain * (l.noDim ? 1 : sys.dim);
      it.reach = 0;
      if (l.kind === 'spot' && !l.localDir) { const d = l.target.getWorldPosition(_t).distanceTo(l.wpos); if (d > 1.05 && d < it.r0) it.reach = d; }
    }
    G = fitGrid(G, items);
    G.lay = layersFor(items, Math.min(MAX_LAYERS, Math.floor((MAX_LAYERS * 3) / Math.ceil(per / 4))));
    // Lamps that have hardly moved since the last solve keep their plan.
    const sig = signature(G, items, per, amount);
    if (was && !snapped && sameSig(was.sig, sig)) return was;
    shareCounts ||= new Uint8Array(GRID * GRID * MAX_LAYERS);
    const P = plan(G, items, per, amount, shareCounts); if (!P) return null;
    const k = new Map(); P.L.forEach((it, i) => k.set(it.l, P.R[i] / it.r0));
    return { G, amount, k, sig, info: { plain: kept, amount, layers: G.lay ? G.lay.n : 1 } };
  }
  function signature(G, items, per, amount) {
    const v = [per, amount, G.cell, G.lay ? G.lay.n : 0, G.lay ? G.lay.y0 : 0, G.ox, G.oz], ids = [];
    for (const it of items) if (it.l) { ids.push(it.l); v.push(it.x, it.y, it.z, it.r0, it.r, Math.log(Math.max(it.power, 1e-3)) * 2, it.dx * 4, it.dy * 4, it.dz * 4); }
    return { v, ids };
  }
  function sameSig(a, b) {
    if (a.v.length !== b.v.length) return false;
    for (let i = 0; i < a.ids.length; i++) if (a.ids[i] !== b.ids[i]) return false;
    for (let i = 0; i < 7; i++) if (a.v[i] !== b.v[i]) return false;
    for (let i = 7; i < a.v.length; i++) if (Math.abs(a.v[i] - b.v[i]) > 0.25) return false;
    return true;
  }
  function applyShared(use, items, ox, oz, cell, ease) {
    const G = use.G; if (!G.fitted) { G.ox = ox; G.oz = oz; G.cell = cell; }
    for (const it of items) {
      const l = it.l; if (!l) continue;
      const want = use.k.get(l); if (want === undefined) continue;
      // shrink at once, so cells stay within bounds; grow back gently
      const now = l.shareK === undefined || want <= l.shareK ? want : l.shareK + (want - l.shareK) * ease;
      if (use === shared) l.shareK = now;
      it.r = it.r0 * now;
    }
  }
  // Cells a light covers, remembered while neither it nor the grid moved.
  function sharedCells(G, it) {
    const l = it.l; if (!l) return cellsOf(G, it, it.r, scratch);
    const c = l.shareC ||= { k: new Float64Array(14).fill(NaN), cells: [] }, k = c.k, lay = G.lay;
    const y0 = lay ? lay.y0 : 0, h = lay ? lay.h : 0, n = lay ? lay.n : 0;
    if (k[0] !== it.x || k[1] !== it.y || k[2] !== it.z || k[3] !== it.r || k[4] !== it.dx || k[5] !== it.dy || k[6] !== it.dz || k[7] !== it.co || k[8] !== G.ox || k[9] !== G.oz || k[10] !== G.cell || k[11] !== y0 || k[12] !== h || k[13] !== n) {
      k[0] = it.x; k[1] = it.y; k[2] = it.z; k[3] = it.r; k[4] = it.dx; k[5] = it.dy; k[6] = it.dz; k[7] = it.co; k[8] = G.ox; k[9] = G.oz; k[10] = G.cell; k[11] = y0; k[12] = h; k[13] = n;
      cellsOf(G, it, it.r, c.cells);
    }
    return c.cells;
  }
  return sys;
}
function inScene(o, scene) { for (let p = o.parent; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; }
