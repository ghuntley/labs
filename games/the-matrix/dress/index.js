// Shared set dressing: decals, procedural clutter and geometry detail.
// The view creates one instance as V.dress and passes it to every set's build() as ctx.dress.
// See README.md for the API.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE, levelFor } from './tuning.js';
import { PAGES, DECALS, PROPS, DECAL_GROUPS, PROP_TAGS, decalIds, propIds, pickProp } from './catalog.js';
import { resolve, THEME_NAMES, STYLE_NAMES } from './config.js';
import { SETS } from './sets.js';
import { plan, seedsFor, regionFor, placeManual, resolvePos } from './plan.js';
import { collect, crowds, eachPerson } from './collect.js';
import { useRelief } from './surface.js';
import { createResources } from './resources.js';
import { prepareShaders, kitMaterial, kitDepth, decalMaterial } from './shaders.js';
import { kitBatch, decalBatch, kitGeometry, setShown } from './batch.js';
import { decodeTrace } from './trace.js';
import { geo } from './geo.js';
import { clamp, rng, hash, trs, boxDist, segBox, boxHit, srgb, toLin, dist, propBox, roamer } from './util.js';
import { keepOut } from './safety.js';

export { geo, TUNE };

let tracesP = null, reliefP = null;
const loadTraces = () => (tracesP ||= import('./traces.js').then(m => m.TRACES, () => ({})));
// Relief depths come from the relief module when this build carries its tables.
const loadRelief = R => {
  if (R.ext?.libPom) return Promise.resolve(R.ext);
  if (!R.ext?.info) return Promise.resolve(null);
  const path = '../relief/' + 'config.js';
  return (reliefP ||= import(/* @vite-ignore */ path).catch(() => null));
};

const now = () => performance.now();
const LYING = /^(lie|dead|down|sit_floor|meditate|crawl|sleep|prone|fall|knock)/;

export function createDress(R) {
  const res = createResources(R);
  const warned = new Set();
  const warn = msg => { if (!warned.has(msg)) { warned.add(msg); console.warn('dress: ' + msg); } };
  let flags = {};
  try { const q = new URLSearchParams(globalThis.location?.search || '').get('dress'); if (q) for (const k of q.split(',')) flags[k] = true; } catch { /* no location */ }
  const off = !!(flags.off || flags['0'] || flags.false || flags.none);

  const live = new Set();
  const pending = new WeakMap(); // root -> {calls, place}
  const built = new WeakMap();   // root -> ctx, for sets that got no dressing at build
  let lastRoot = null;

  // The set under construction, or the one on screen.
  function currentRoot() {
    const S = R.sys?.set;
    if (S && !S.building && S.root) return S.root;
    const kids = R.scene?.children || [];
    for (let i = kids.length - 1; i >= 0; i--) if (kids[i].name?.startsWith('set:')) return kids[i];
    return lastRoot;
  }
  const queueFor = root => { let q = pending.get(root); if (!q) pending.set(root, q = { calls: [], place: [] }); return q; };
  const liveFor = root => { for (const s of live) if (s.root === root) return s; return null; };

  function submit(entry) {
    const h = { entry, items: [], removed: false, hidden: false, ready: null,
      remove() { h.removed = true; for (const it of h.items) { it.gone = true; } h.owner?.refresh(true); },
      show(on = true) { h.hidden = !on; for (const it of h.items) it.hidden = !on; h.owner?.refresh(true); return h; },
      get placed() { return h.items.length > 0; },
      get box() { return h.items[0]?.box || null; } };
    const root = currentRoot();
    if (!root || off) { h.ready = Promise.resolve(h); return h; }
    let s = liveFor(root);
    if (!s && built.has(root)) {
      const lv = levelFor(R.q);
      if (!lv.on) { h.ready = Promise.resolve(h); return h; }
      const ctx = built.get(root);
      s = new Dressed(ctx, { id: ctx.def.id, seed: ctx.def.id, k: { clutter: 0, decals: 0 }, zones: [], place: [] }, lv);
      live.add(s); root.add(s.group);
      const S = s; s.unhook = R.onBeforeRender?.((r, sc, cam) => S.look(cam), { set: true });
      R.onDispose?.(() => S.dispose());
    }
    if (s) { h.owner = s; h.ready = s.add(h); return h; }
    h.ready = new Promise(r => (h.done = r));
    queueFor(root).place.push(h);
    return h;
  }
  const entry = (kind, a, b, c) => (a && typeof a === 'object' && !Array.isArray(a) ? { ...a, [kind]: a[kind] ?? a.name ?? a.id ?? a.kind } : { ...(c || {}), [kind]: a, pos: b });

  async function apply(ctx, set) {
    const { root, def, g } = ctx;
    lastRoot = root;
    const q = pending.get(root) || { calls: [], place: [] };
    pending.delete(root);
    const finish = () => { for (const h of q.place) h.done?.(h); };
    if (off || !root || !def) { finish(); return null; }
    built.set(root, ctx);
    const lv = levelFor(R.q || ctx.q);
    const base = g?.env?.sets?.[def.id];
    const cfg = resolve(def, ctx.variant || '', q.calls, base && base !== def ? { baseEnv: base.env?.dress ?? null } : {});
    if (!cfg) { finish(); return null; }
    if (flags.nodecals) { cfg.k.decals = 0; cfg.zones.forEach(z => (z.k.decals = 0)); }
    if (flags.noclutter) { cfg.k.clutter = 0; cfg.zones.forEach(z => (z.k.clutter = 0)); }
    const manual = [...cfg.place, ...q.place.map(h => h.entry)];
    // The minimal tier draws nothing unless an author insists on their own placements.
    if (!lv.on) {
      if (!(cfg.min && manual.length)) { finish(); return null; }
      Object.assign(lv, { on: true, density: 0, decalDensity: 0, tris: 0, decals: 0, viewM: 30, lod: 1, tex: 0.25, dataTex: 0.25 });
      cfg.recipe = null; cfg.zones = []; cfg.k = { clutter: 0, decals: 0 };
    }
    const auto = (cfg.recipe && (cfg.k.clutter > 0 || cfg.k.decals > 0)) || cfg.zones.length;
    if (!auto && !manual.length && !cfg.bevel) { finish(); return null; }

    const S = new Dressed(ctx, cfg, lv);
    live.add(S);
    try {
      await S.build(manual, q.place, set);
    } catch (e) {
      S.dispose(); finish();
      console.warn('dress: ' + def.id, e);
      return null;
    }
    finish();
    return S.api;
  }

  class Dressed {
    constructor(ctx, cfg, lv) {
      this.ctx = ctx; this.root = ctx.root; this.def = ctx.def; this.cfg = cfg; this.lv = lv;
      this.lease = res.lease(lv);
      this.group = new THREE.Group(); this.group.name = 'dress'; Object.assign(this.group.userData, { dress: true, pom: false, contact: false });
      this.batches = []; this.mats = []; this.items = []; this.pages = new Map(); this.kitMat = null;
      this.cam = [1e9, 0, 0]; this.guardT = 0; this.cuts = -1; this.gen = undefined; this.stats = {}; this.view = 1;
      const self = this;
      this.api = {
        root: this.group, config: cfg,
        get stats() { return self.report(); },
        get items() { return self.items; },
        update: (dt, rdt, g) => self.update(dt, rdt, g),
        dispose: () => self.dispose(),
        show(on = true) { self.group.visible = !!on; },
        // Hide or show everything placed with a tag.
        tag(name, on = true) { for (const it of self.items) if (it.tag === name) it.hidden = !on; self.refresh(true); },
        refresh: () => self.refresh(true),
      };
    }

    async build(manual, handles, set) {
      const { ctx, cfg, lv, def, root } = this, g = ctx.g, t0 = now();
      await prepareShaders();
      useRelief(await loadRelief(R), lv.detail);
      const auto = (cfg.recipe && (cfg.k.clutter > 0 || cfg.k.decals > 0)) || cfg.zones.length;
      // start downloads while the geometry is read
      const needKit = (auto && (cfg.k.clutter > 0 || cfg.zones.some(z => z.k.clutter > 0))) || manual.some(e => e && !e.decal && e.type !== 'decal');
      const early = [];
      if (needKit) early.push(this.lease.kit(), this.lease.kitTex());
      if (auto && (cfg.k.decals > 0 || needKit)) early.push(this.lease.page(0));
      for (const p of early) p.catch(() => {});

      if (cfg.bevel && lv.detail >= 2) this.bevelled = geo.autoBevel(root, typeof cfg.bevel === 'object' ? cfg.bevel : typeof cfg.bevel === 'number' ? { width: cfg.bevel } : {});

      const traces = auto && cfg.traces !== false ? await loadTraces() : {};
      const trace = decodeTrace(traces[def.id], ctx.variant || '');
      const seeds = seedsFor(def, trace, cfg);
      const box = regionFor(def, seeds, cfg, lv, manual);
      if (!box) return;
      const props = new Map();
      if (ctx.V?.props) for (const e of ctx.V.props.values()) props.set(e.obj, e.pr);
      const t1 = now();
      const C = collect(root, { box, props, moving: trace.moving, skip: cfg.skip, dynamic: cfg.dynamic, static: cfg.static, onProps: cfg.onProps });
      const t2 = now();
      // props without a model still occupy space
      const plist = C.props.filter(p => p.box);
      const bound = new Set(C.props.map(p => p.id));
      if (g?.props) for (const pr of g.props.values()) {
        if (bound.has(pr.id) || roamer(pr) || !pr.size) continue;
        plist.push({ id: pr.id, kind: pr.kind, moving: true, box: propBox(pr) });
      }
      const st = R.sys?.state;
      const wet = Math.max(st?.wet || 0, +def.env?.wet || 0);
      this.crowd = crowds(root); const people = [];
      eachPerson(this.crowd, (x, y, z) => people.push([x, y, z]));
      const out = plan({ soup: C.soup, box, def, cfg: { ...cfg, place: manual }, level: lv, trace, seeds, world: g?.world, props: plist, people, wet, warn });
      this.out = out;
      const n0 = cfg.place.length;
      handles.forEach((h, i) => { h.owner = this; h.items = out.made[n0 + i] || []; for (const it of h.items) { it.gone = h.removed; it.hidden = h.hidden; } });
      await this.emit(out.P.props, out.P.decals);
      root.add(this.group);
      // follow the root if an author moved it
      if (!root.matrixWorld.equals(new THREE.Matrix4())) { this.group.matrixAutoUpdate = false; this.group.matrix.copy(root.matrixWorld).invert(); this.group.matrixWorldNeedsUpdate = true; }
      this.unhook = R.onBeforeRender?.((r, s, cam) => this.look(cam), { set: true });
      this.stats = { theme: cfg.recipe?.name || null, collectMs: Math.round(t2 - t1), analyseMs: Math.round(out.times.analyse), safetyMs: Math.round(out.times.safety), placeMs: Math.round(out.times.place),
        sourceTris: C.source, soupTris: C.soup.n, cells: out.L.nodes.length, cell: +out.L.cell.toFixed(2), walls: out.L.walls.length, corners: out.L.corners.length, tops: out.L.tops.length, doors: out.L.doors.length, arenas: out.safe.arenas.length, why: out.P.why };
      this.stats.totalMs = Math.round(now() - t0);
      if (flags.debug) { this.api.debug = out; console.log('dress', def.id, JSON.stringify(this.report())); }
      else this.release();
      if (seeds[0]) this.look(null, [seeds[0][0], seeds[0][1] + 1.6, seeds[0][2]]);
    }
    // Analysis data is only needed again for late placements.
    release() {
      if (this.cfg.keep || this.keepAlive) return;
      clearTimeout(this.dropT);
      this.dropT = setTimeout(() => { this.out = null; }, R.capture ? 0 : 4000);
    }

    async kit() {
      if (!this.kitP) this.kitP = Promise.all([this.lease.kit(), this.lease.kitTex()]).then(([kit, tex]) => {
        if (this.dead) return null;
        const t = this.cfg.recipe || {}, look = this.cfg.look || {};
        const tint = look.tint || this.cfg.tint;
        this.kitMat = kitMaterial(tex, { grime: look.grime ?? this.cfg.grime ?? t.grime, wear: look.wear ?? this.cfg.wear ?? t.wear, wet: look.wet ?? 0, tint: tint ? srgb(tint).map(toLin) : t.tint, bump: look.bump });
        this.mats.push(this.kitMat);
        if (this.lv.shadows) { this.depth = kitDepth(this.kitMat); this.mats.push(this.depth); }
        this.models = kit;
        return kit;
      });
      return this.kitP;
    }
    page(i) {
      if (!this.pages.has(i)) this.pages.set(i, this.lease.page(i).then(tex => {
        if (this.dead) return null;
        const relief = !!(R.ext && (R.ext.live || R.ext.info)) && !R.debug?.nopom;
        const m = decalMaterial(tex, { pomFade: relief ? TUNE.pomFadeM[this.lv.detail] : 0, opacity: this.cfg.look?.decalOpacity, wet: this.cfg.look?.wet ?? 0 });
        this.mats.push(m); return m;
      }));
      return this.pages.get(i);
    }
    range(size, manual) {
      const v = this.lv.viewM * (this.cfg.distance ?? 1);
      return clamp(v * (0.35 + Math.sqrt(size) * 0.75), TUNE.viewMinM, TUNE.viewMaxM) * (manual ? 1.5 : 1);
    }

    async emit(props, decals) {
      const pages = [...new Set(decals.map(d => d.d.page))];
      const [kit, ...pm] = await Promise.all([props.length ? this.kit() : null, ...pages.map(i => this.page(i))]);
      if (this.dead) return;
      if (kit) {
        const cast = [], rest = [];
        for (const it of props) {
          it.src ||= (it.lo && kit[it.id + '@lo']) || kit[it.id];
          if (!it.src) continue;
          it.range = it.range ?? (it.gen ? Math.max(this.range(2), 40) : this.range(it.size, it.manual));
          it.c = [(it.box[0] + it.box[3]) / 2, (it.box[1] + it.box[4]) / 2, (it.box[2] + it.box[5]) / 2];
          it.rad = dist(it.box.slice(0, 3), it.box.slice(3)) / 2;
          (this.depth && it.shadow ? cast : rest).push(it);
          this.items.push(it);
        }
        if (cast.length) this.attach(kitBatch(cast, this.kitMat, 'dress:clutter', this.depth));
        if (rest.length) this.attach(kitBatch(rest, this.kitMat, 'dress:small'));
        for (const it of props) { it.src = null; if (!flags.debug) it.wall = null; }
      }
      pages.forEach((i, k) => {
        if (!pm[k]) return;
        const list = decals.filter(d => d.d.page === i).sort((a, b) => a.layer - b.layer);
        for (const d of list) {
          d.isDecal = true; d.rad = d.size / 2;
          d.range = Math.min(250, this.range(d.size, d.manual) * 1.3);
          if (d.owner) { d.owner.contact = d; d.range = Math.min(d.range, d.owner.range || d.range); }
          this.items.push(d);
        }
        // wear lies under fixtures, fixtures under paper
        this.attach(decalBatch(list, pm[k], 'dress:decals:' + PAGES[i][0], -4 + [0, 1, 3, 2][i]));
        for (const d of list) d.mesh = null;
      });
    }
    attach(b) { this.batches.push(b); this.group.add(b.mesh); }

    // Late placement, after the set is built.
    async add(h) {
      try {
        this.keepAlive = true; clearTimeout(this.dropT);
        if (!this.out || !this.covers(h.entry)) {
          const cfg = { ...this.cfg, recipe: null, zones: [], k: { clutter: 0, decals: 0 }, place: [] };
          const box = regionFor(this.def, [], cfg, this.lv, [h.entry]);
          if (!box) return h;
          for (let i = 0; i < 3; i++) { box[i] -= 6; box[i + 3] += 6; }
          const C = collect(this.root, { box });
          this.out = plan({ soup: C.soup, box, def: this.def, cfg, level: this.lv, warn });
          this.out.late = true;
        }
        await prepareShaders();
        const P = this.out.P, np = P.props.length, nd = P.decals.length;
        this.lateR ||= rng(hash(this.cfg.seed) ^ 0xbeef);
        h.items = placeManual(P, h.entry, this.def.anchors || {}, this.lateR, warn);
        for (const it of h.items) { it.gone = h.removed; it.hidden = h.hidden; }
        await this.emit(P.props.slice(np), P.decals.slice(nd));
        if (!this.group.parent && !this.dead) this.root.add(this.group);
        this.refresh(true);
      } catch (e) { warn('late placement failed: ' + e.message); }
      return h;
    }
    covers(e) {
      const p = resolvePos(e.pos ?? e.at ?? e.from, this.def.anchors || {}), b = this.out.L.box;
      return !!p && p[0] > b[0] && p[0] < b[3] && p[2] > b[2] && p[2] < b[5];
    }

    look(cam, at) {
      if (this.dead) return;
      const p = at || [cam.position.x, cam.position.y, cam.position.z];
      // a narrower lens sees further
      const zoom = cam?.fov ? clamp(Math.sqrt(55 / cam.fov), 1, 2.5) : 1;
      const tier = R.q?.detail ?? this.lv.detail;
      const k = zoom * (tier < this.lv.detail ? 0.7 : 1);
      for (const m of this.mats) if (m.dressU) m.dressU.drView.value.set(p[0], p[1], p[2], k);
      const pom = R.ext?.live?.pom;
      if (pom !== undefined) for (const m of this.mats) if (m.dressU?.drPom && TUNE.pomFadeM[this.lv.detail]) m.dressU.drPom.value.z = +pom || 0;
      if (dist(p, this.cam) > TUNE.cullMoveM || Math.abs(k - this.view) > 0.05) { this.cam = p; this.view = k; this.refresh(); }
    }
    refresh(force) {
      if (this.dead) return;
      const c = this.cam;
      for (const it of this.items) {
        if (!it.batch) continue;
        const o = it.owner;
        let on = !(it.gone || it.hidden || it.blocked) && !(o && (o.gone || o.hidden || o.blocked));
        if (on && it.range) on = dist(it.c, c) - (it.isDecal ? it.rad : 0) < it.range * this.view + TUNE.cullMoveM;
        setShown(it, on);
      }
      for (const b of this.batches) b.flush();
    }

    // Safety net for whatever the recordings missed: clutter an actor walks into, or that
    // crosses a scripted shot, steps aside until the beat ends.
    update(dt, rdt, g) {
      if (!g || this.dead || this.cfg.guard === false) return;
      const cam = g.cam, cut = cam && cam.cuts !== this.cuts;
      if (g.gen !== this.gen) { this.gen = g.gen; let any = false; for (const it of this.items) if (it.blocked) { it.blocked = false; any = true; } if (any) this.refresh(); this.guardT = 0; }
      this.guardT -= rdt || dt || 0;
      if (this.guardT > 0 && !cut) return;
      this.guardT = TUNE.guardEveryS; this.cuts = cam?.cuts;
      let changed = false;
      const block = it => { it.blocked = true; changed = true; this.guarded = (this.guarded || 0) + 1; };
      const actors = [];
      for (const a of g.actors?.values() || []) if (a.visible && a.pos) actors.push(a);
      if (g.remotes?.size) for (const a of g.remotes.values()) if (a.visible && a.pos) actors.push(a);
      const shot = cam && cam.mode !== 'follow' && cam.pos && cam.look && g.chapter?.id !== 'sandbox';
      let end = null;
      if (shot) { const d = dist(cam.pos, cam.look), l = Math.min(d, 12); end = d > 0.01 ? [0, 1, 2].map(i => cam.pos[i] + (cam.look[i] - cam.pos[i]) / d * l) : null; }
      const temp = [];
      if (g.props) for (const pr of g.props.values()) if (pr.temp && pr.visible && pr.size && !roamer(pr)) temp.push(propBox(pr));
      for (const it of this.items) {
        if (it.isDecal || it.manual || it.blocked || it.gone) continue;
        if (it.thin) continue;
        const b0 = it.box;
        if (it.flat && b0[4] - b0[1] < TUNE.flatM) continue;
        const thin = it.on === 'wall' && (it.gen || Math.min(b0[3] - b0[0], b0[5] - b0[2]) < 0.15 || (it.p?.size && it.p.size[2] < 0.15));
        if (thin) continue;
        let hit = false;
        for (const b of it.parts || [b0]) {
          const h = b[4] - b[1];
          for (const a of actors) {
            const p = a.pos;
            if (Math.abs(p[0] - it.c[0]) > it.rad + 1.5 || Math.abs(p[2] - it.c[2]) > it.rad + 1.5) continue;
            const lying = !a.alive || a.ragdoll || LYING.test(a.base || '');
            const top = p[1] + (lying ? 0.5 : a.mode === 'fixed' ? 1.3 : (a.height || 1.8) * 0.95);
            if (b[1] > top || b[4] < p[1] + 0.05) continue;
            const r = lying ? 0.8 : it.flat ? 0.15 : TUNE.guardActorM;
            const dx = Math.max(b[0] - p[0], 0, p[0] - b[3]), dz = Math.max(b[2] - p[2], 0, p[2] - b[5]);
            if (dx * dx + dz * dz < r * r) { hit = true; break; }
          }
          if (!hit && shot && !it.flat) {
            if (boxDist(cam.pos, b) < TUNE.guardCamM) hit = true;
            else if (end && h > 0.25 && segBox(cam.pos, end, b, TUNE.guardSightM)) hit = true;
          }
          if (!hit && !it.flat) for (const t of temp) if (boxHit(b, t)) { hit = true; break; }
          if (hit) break;
        }
        if (hit) block(it);
      }
      // background people walking into something
      if (this.crowd?.length && (this.crowdT = (this.crowdT || 0) - 1) < 0) {
        this.crowdT = 5;
        const cand = this.items.filter(it => !it.isDecal && !it.manual && !it.blocked && !it.flat && !it.gen && it.on === 'floor' && it.box[4] - it.box[1] > 0.2);
        if (cand.length) eachPerson(this.crowd, (x, y, z) => {
          for (const it of cand) {
            if (it.blocked || Math.abs(x - it.c[0]) > it.rad + 0.3 || Math.abs(z - it.c[2]) > it.rad + 0.3) continue;
            const b = it.box; if (b[1] > y + 1.6 || b[4] < y + 0.1) continue;
            if (x > b[0] - 0.15 && x < b[3] + 0.15 && z > b[2] - 0.15 && z < b[5] + 0.15) block(it);
          }
        });
      }
      if (changed) this.refresh();
    }

    report() {
      let props = 0, decals = 0, tris = 0, dtris = 0, shown = 0, calls = 0;
      for (const it of this.items) { if (it.isDecal) { decals++; dtris += (it.count || 0) / 3; } else { props++; tris += (it.count || 0) / 3; } }
      for (const b of this.batches) { shown += b.tris; if (b.mesh.visible) calls++; }
      return { ...this.stats, props, decals, tris, decalTris: dtris, shownTris: shown, calls, batches: this.batches.length, guarded: this.guarded || 0 };
    }

    dispose() {
      if (this.dead) return;
      this.dead = true; clearTimeout(this.dropT);
      this.unhook?.();
      for (const b of this.batches) b.dispose();
      for (const m of this.mats) m.dispose();
      this.bevelled?.undo();
      this.group.removeFromParent();
      this.lease.release();
      this.batches = []; this.mats = []; this.items = []; this.out = null; this.models = null; this.crowd = null; this.kitMat = this.depth = null; this.pages.clear();
      live.delete(this);
    }
  }

  // A standalone copy of one prop, for authors who want to move it themselves.
  let shared = null;
  async function model(name, o = {}) {
    const p = pickProp(name, rng(o.seed ?? 1));
    if (!p) { warn(`unknown prop "${name}"`); return new THREE.Group(); }
    if (!shared) {
      const lv = levelFor({ ...(R.q || {}), detail: Math.max(1, R.q?.detail ?? 2) }), lease = res.lease(lv);
      shared = { lease, users: 0, p: Promise.all([lease.kit(), lease.kitTex(), prepareShaders()]).then(([kit, tex]) => ({ kit, mat: kitMaterial(tex, { grime: 0.2 }) })) };
      shared.p.catch(() => { shared = null; });
    }
    const S = shared; S.users++;
    const { kit, mat } = await S.p;
    const src = (o.lod && kit[p.id + '@lo']) || kit[p.id];
    const g = kitGeometry([{ src, m: trs([0, 0, 0], 0, o.scale || 1), tint: o.tint || o.color, tintAll: !!o.color && !p.tints }]);
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'dress:' + p.id;
    mesh.castShadow = o.shadow ?? !!p.shadow; mesh.receiveShadow = true;
    mesh.userData.dress = true; mesh.userData.pom = false; mesh.userData.prop = p.id; mesh.userData.size = p.size.slice();
    let done = false;
    mesh.userData.dispose = () => { if (done) return; done = true; mesh.removeFromParent(); g.dispose(); S.users--; };
    return mesh;
  }

  const api = {
    apply,
    trim(keep = 1) {
      if (shared && shared.users <= 0) { const S = shared; shared = null; S.p.then(v => v.mat.dispose(), () => {}); S.lease.release(); }
      return res.trim(keep);
    },
    // ---- authoring, during build() or later
    config(c) { const root = currentRoot(); if (root && !liveFor(root)) queueFor(root).calls.push(c); return api; },
    disable() { return api.config(false); },
    keepOut(a, o) {
      let k = a;
      if (o !== undefined) k = typeof o === 'number' ? { at: a, r: o } : Array.isArray(a) && a.length >= 4 ? { box: a, ...o } : { at: a, ...o };
      const root = currentRoot(), s = root && liveFor(root);
      if (s) { // live: hide what is inside
        const z = keepOut(k, s.def.anchors);
        if (z) for (const it of s.items) {
          if (it.manual || (it.isDecal ? z.what === 'clutter' || z.what === 'solid' : z.what === 'decals' || (z.what === 'solid' && it.flat))) continue;
          if (z.box ? boxHit(it.box || [...it.c, ...it.c], z.box) : z.c && Math.hypot(it.c[0] - z.c[0], it.c[2] - z.c[2]) < z.r + (it.rad || 0) * 0.5) it.gone = true;
        }
        s.refresh(true); return api;
      }
      return api.config({ keepOut: [k] });
    },
    decal: (name, pos, o) => submit(entry('decal', name, pos, o)),
    prop: (name, pos, o) => submit(entry('prop', name, pos, typeof o === 'number' ? { yaw: o } : o)),
    scatter: (mix, o) => submit(typeof mix === 'object' && !Array.isArray(mix) && (mix.mix || mix.decals || mix.props || mix.items) ? { scatter: mix } : { scatter: { ...(o || {}), mix } }),
    cable: (a, b, o) => submit(a && !Array.isArray(a) && !a.isVector3 ? { cable: a } : Array.isArray(a[0]) ? { cable: { ...(b || {}), path: a } } : { cable: { ...(o || {}), from: a, to: b } }),
    pipe: (path, o) => submit({ pipe: Array.isArray(path) ? { ...(o || {}), path } : path }),
    place: e => submit(e),
    model,
    geo,
    // ---- reference
    themes: THEME_NAMES, styles: STYLE_NAMES,
    decals: DECALS, props: PROPS, groups: DECAL_GROUPS, tags: PROP_TAGS,
    find: q => ({ decals: decalIds(q), props: propIds(q) }),
    has: q => decalIds(q).length > 0 || propIds(q).length > 0,
    table: SETS,
    resolve: (def, variant) => resolve(def, variant),
    get current() { const r = currentRoot(); return (r && liveFor(r)?.api) || null; },
    memory: () => res.stats(),
    preload() { const l = res.lease(levelFor(R.q)); return Promise.all([l.kit(), l.kitTex(), l.page(0), prepareShaders(), loadTraces()]).then(() => l.release(), () => l.release()); },
    tune: TUNE,
    get enabled() { return !off; },
  };
  return api;
}
