// Fills the pavements with lamps, signals and street furniture, drawn in batches.
import * as THREE from '../vendor/three.js';
import { approach, clamp } from '../core/util.js';
import { Models } from './models.js';
import { placeFurniture } from './kerbside.js';
import { paintFor, propKind } from './props.js';
import { aspect } from './roads.js';
import { TUNE } from './tuning.js';

const SMALL = new Set(['hydrant', 'mailbox', 'trash', 'ashcan', 'bench', 'bollard', 'crates', 'barrel']);
const MINOR = ['bollard', 'crates', 'barrel', 'cart', 'ashcan', 'callbox'];
const none = { update() {}, set() {}, dispose() {}, count: 0, list: [] };

// o: { density, only, skip, avoid: [[x0,z0,x1,z1]], extra: [{kind,x,z,yaw}], lamp, spacing, signals, color }
export async function createFurniture(ctx, sopt = {}) {
  const { R, city, root, plan, lamps, ground, level, bld } = ctx;
  const o = typeof sopt.props === 'object' && sopt.props ? sopt.props : {};
  if (!plan.blocks.length && !o.extra?.length) return none;

  const blds = (bld?.list || []).map(it => { const b = it.b, h = b.home || b, P = it.A.P;
    return { x: h.x, z: h.z, w: h.w, d: h.d, h: Math.abs((h.y || 0) - ground) < 3 ? h.h : 0, yaw: h.yaw || 0, style: P.style, base: P.base, front: P.front, portico: P.st?.portico, keep: !!P.dormant }; });
  const list = placeFurniture(plan, blds, { seed: city.def?.seed ?? 5, ...o, density: (o.density ?? 1) * (TUNE.propDensity[level] ?? 1),
    skip: [...(o.skip || []), ...(level === 0 ? [...MINOR, 'bench', 'cart', 'clock', 'subwayEntrance'] : level === 1 ? MINOR : [])], signals: o.signals ?? sopt.signals, signalShare: o.signalShare ?? sopt.signalShare });
  if (!list.length) return none;

  const lib = await Models.use(R);
  let P; try { P = await lib.load('streetprops'); } catch (e) { Models.release(R); console.warn('city: street props unavailable', e); return none; }
  const group = new THREE.Group(); group.name = 'city:furniture'; root.add(group);
  const mats = lib.batchMaterials({ map: ctx.mapLight });
  const nearM = TUNE.propNearM[level] ?? 30, farM = TUNE.propFarM[level] ?? 200;
  const kinds = new Map(), lights = [], labels = [], signals = [];
  const y0 = ground + plan.kerb;

  for (const p of list) {
    const kind = propKind(p.kind) || p.kind, pt = paintFor(kind, { variant: p.variant, color: p.color ?? (kind === 'lamp' ? o.color : undefined) }, Math.floor(p.seed * 9973));
    const M = P.models[pt.model]; if (!M) continue;
    let K = kinds.get(pt.model);
    if (!K) kinds.set(pt.model, K = { name: pt.model, items: [], reach: SMALL.has(kind) ? farM * 0.5 : kind === 'lamp' ? farM * 1.6 : farM, near: nearM * (SMALL.has(kind) ? 0.8 : 1.2) });
    const it = { ...p, kind, y: p.y ?? y0, tint: pt.tint, tint2: pt.tint2, state: 7, lights: 1, hide: 0, K, h: M.size?.[1] || 1 };
    K.items.push(it);
    const c = Math.cos(it.yaw), s = Math.sin(it.yaw), W = (x, z) => [it.x + x * c + z * s, it.z - x * s + z * c];
    if (M.light && lamps && o.lights !== false && kind !== 'signal') {
      const L = M.light, [x, z] = W(L.pos[0], L.pos[2]), big = kind === 'lamp';
      if (big || L.intensity >= 5) {
        it.lamp = lamps.make(x, it.y + L.pos[1] - (big ? 0.3 : 0), z, (big && (p.glow || o.lampColor)) || L.color, (big ? 1 : L.intensity / 30) * (p.k ?? 1), big ? { range: TUNE.lampRangeM, pool: 11, size: 0.4, flicker: p.seed < 0.03 ? 0.4 : undefined, baked: p.baked } : { range: L.range + 3, pool: 5, size: 1, glint: 1.5 });
        lights.push(it.lamp);
      }
    }
    if (it.node) signals.push(it);
    if (level >= 1) for (const l of M.labels || []) { const [x, z] = W(l.at[0], l.at[2]); labels.push({ ...l, text: p.text && l.key ? p.text : l.text, at: [x, it.y + l.at[1], z], ry: (l.ry || 0) + it.yaw }); }
  }
  const all = [];
  for (const K of kinds.values()) {
    const n = K.items.length, lo = P.models[K.name + '_lo'] ? K.name + '_lo' : K.name;
    K.hi = nearM > 0 ? lib.instances(P, K.name, Math.min(n, 48), { mats }) : null;
    K.lo = lib.instances(P, lo, n, { mats, cast: false });
    if (K.hi) group.add(K.hi.mesh); group.add(K.lo.mesh);
    all.push(...K.items);
  }
  let text = null;
  if (labels.length) { text = lib.lettering(labels, null); lib.signs.flush(); if (text) { text.matrixAutoUpdate = false; group.add(text); } }
  const key = {};
  lamps?.own(key, lights);

  const S = { clock: 0, t: 0, last: null, dirty: true, on: 1, shown: true, scan: 0, moving: false };
  const fill = cam => {
    for (const K of kinds.values()) {
      let a = 0, b = 0;
      for (const it of K.items) {
        if (it.hide >= 1) continue;
        const d = Math.hypot(it.x - cam.x, it.z - cam.z, Math.max(0, cam.y - it.y - 5));
        if (d > K.reach) continue;
        const y = it.y - it.hide * (it.h + 0.5);
        it.lights = S.on;
        if (K.hi && d < K.near && a < K.hi.max) K.hi.set(a++, it.x, y, it.z, it.yaw, it); else K.lo.set(b++, it.x, y, it.z, it.yaw, it);
      }
      K.hi?.commit(a); K.lo.commit(b);
    }
    S.dirty = false;
  };

  // Furniture sinks into the pavement ahead of a building sliding over it, and comes back after.
  const scan = () => {
    const moved = city.list.filter(b => b.h > 0.5 && b.home && (Math.abs(b.x - b.home.x) + Math.abs(b.z - b.home.z) + Math.abs(b.w - b.home.w) + Math.abs(b.d - b.home.d) + Math.abs((b.yaw || 0) - (b.home.yaw || 0)) * 10 > 0.3 || b.home.h < 0.5) && (b.y || 0) < ground + 4);
    if (!moved.length && !S.any) return;
    S.any = false;
    for (const it of all) {
      let hit = false;
      for (const b of moved) {
        const dx = it.x - b.x, dz = it.z - b.z; if (Math.abs(dx) > b.w + b.d || Math.abs(dz) > b.w + b.d) continue;
        const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
        if (Math.abs(dx * c - dz * s) < b.w / 2 + 1 && Math.abs(dx * s + dz * c) < b.d / 2 + 1) { hit = true; break; }
      }
      it.under = hit; if (hit || it.hide > 0) { S.any = true; S.moving = true; }
    }
  };

  return {
    list: all, count: all.length, root: group,
    update(dt, cam, st = {}) {
      if (!S.shown) return;
      S.t = ctx.clock ? ctx.clock() : S.t + (st.frozen ? 0 : dt);
      S.scan -= dt; if (S.scan <= 0) { S.scan = 0.25; scan(); }
      if (S.moving) {
        S.moving = false; let relight = false;
        for (const it of all) {
          const to = it.under ? 1 : 0; if (it.hide === to) continue;
          it.hide = approach(it.hide, to, dt * 1.5); S.moving = S.dirty = true;
          if (it.lamp && (it.hide === 1 || it.hide === 0)) relight = true;
        }
        if (relight) lamps?.own(key, all.filter(i => i.lamp && i.hide < 1).map(i => i.lamp));
      }
      for (const it of signals) { const e = ctx.escort?.(), v = aspect(it.node[0], it.node[1], 'x', S.t, e) * 10 + aspect(it.node[0], it.node[1], 'z', S.t, e); if (v !== it.state) { it.state = v; S.dirty = true; } }
      const on = clamp(((st.night ?? 1) - 0.1) * 3, 0, 1) * (S.dim ?? 1), q = Math.round(on * 10) / 10;
      if (q !== S.on) { S.on = q; S.dirty = true; }
      S.clock -= dt;
      const jump = !S.last || Math.hypot(cam.x - S.last[0], cam.z - S.last[1]) > 4;
      if (jump || (S.dirty && (S.clock <= 0 || S.moving))) { S.last = [cam.x, cam.z]; S.clock = 0.2; fill(cam); }
    },
    set(p = {}) {
      if (p.visible !== undefined && !!p.visible !== S.shown) { S.shown = group.visible = !!p.visible; lamps?.own(key, S.shown ? lights : null); S.last = null; }
      if (p.lights !== undefined) S.dim = +p.lights;
    },
    dispose() { lamps?.own(key, null); for (const K of kinds.values()) { K.hi?.dispose(); K.lo.dispose(); } text?.geometry.dispose(); mats.dispose(); group.removeFromParent(); Models.release(R); },
  };
}
