// Scaffold shared by the act 1 sets. Collision, lights and props go straight to the kit;
// geometry is described now and built when the set is drawn.
import * as THREE from '../../vendor/three.js';
import { Builder } from './geo.js';
import { Sheet, own, lit, image, surface, loadFonts, ART, cover } from './art.js';
import { solid } from '../../core/world.js';
import { PROPS } from '../../core/vocab.js';
import { rng, hash } from '../../core/util.js';
import { T } from './tune.js';
import { comfort, fillOf } from './stage.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const rot = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, -x * s + z * c]; };

// Declares a set in place of a base one.
export const define = (fields, build) => base => ({ ...base, ...fields, build(k, o) { const s = new Stage(k, o || {}, base); build(s, k, o || {}); s.finish(); } });

export class Stage {
  constructor(k, o, base) {
    Object.assign(this, { k, o, base, jobs: [], ups: [], ends: [], files: {}, r: rng(k.def.id || 'a1'), sheets: {}, live: {} });
    this.into = null;
  }
  // ---------------------------------------------------------------- deferred drawing
  // fn(b, c) adds static geometry. `min` is the lowest quality tier that draws it.
  g(fn, min = 0) { this.jobs.push({ fn, min }); return this; }
  fine(fn) { return this.g(fn, 2); }
  some(fn) { return this.g(fn, 1); }
  // fn(c, s) runs once the geometry stands; may return a promise or { update, dispose }.
  hook(fn, min = 0) { this.ups.push({ fn, min }); return this; }
  // Pictures: s.pic(name, w, h, draw, sheet). Sheets: 'paper' (lit), 'clear' (cut-outs and stains), 'lit' (unlit), 'add' (glow).
  // With `needs`, a list of shared photographs, draw also receives their images.
  pic(name, w, h, draw, sheet = 'paper', needs) { (this.sheets[sheet] ||= new Sheet(sheet === 'paper' ? 2048 : 1024)).add(name, w, h, draw, needs); return name; }
  // A shared photograph as it is, or touched up by over(g, w, h, r).
  photo(name, src, w, h, o = {}) { return this.pic(name, w, h, (g, W, H, r, im) => { cover(g, im, 0, 0, W, H, o.fy); o.over?.(g, W, H, r); }, o.sheet || 'paper', [src]); }
  file(name, o) { this.files[name] = o || {}; return name; }

  // A separate, movable piece built by fn(b, c). Returns a draw function for k.draw or a thing.
  piece(fn, o = {}) {
    const s = this;
    return async c => {
      await s.ready(c);
      const b = s.builder(c, o.seed || 3);
      fn(b, c);
      const g = b.build(c.root, o);
      if (o.at) g.position.set(...o.at); if (o.yaw) g.rotation.y = o.yaw;
      if (o.dyn) g.userData.dynamic = true;
      const h = o.then ? await o.then(g, c, b) : null;
      return h || undefined;
    };
  }
  // A thing of the kit whose look is built by fn.
  thing(name, o, fn, more) { return this.k.thing(name, o, t => { if (fn) t.draw(this.piece(fn, o.piece)); more?.(t); }); }

  builder(c, seed) {
    const b = new Builder(c, seed), s = this;
    b.s = s; b.detail = T.detail[b.level] ?? 1;
    b.n = n => Math.round(n * b.detail);
    // Selects a sheet and returns the uv rect of a picture on it.
    b.pic = (name, sheet) => {
      sheet ||= Object.keys(s.sheets).find(q => s.sheets[q].rects[name]) || 'paper';
      const m = s.sheetMat[sheet]; if (!m) { if (sheet === 'clear' || sheet === 'add') b.discard(); else b.use('paper'); return undefined; }
      b.use(m); return s.sheets[sheet].uv(name);
    };
    b.card = (name, x, y, z, w, h, o) => { const uv = b.pic(name, o?.sheet); if (o?.rz || o?.rx || o?.yaw) { b.push(x, y, z, o.yaw || 0, o.rx || 0, o.rz || 0); b.face(0, 0, 0, w, h, { uv, ...o }); b.pop(); } else b.face(x, y, z, w, h, { uv, ...o }); return b; };
    b.lie = (name, x, y, z, w, d, yaw = 0, o) => { const uv = b.pic(name, o?.sheet); b.flat(x, y, z, w, d, { uv, yaw: yaw || 1e-6, ...o }); return b; };
    // An image file or custom surface declared with s.file.
    b.img = name => { const m = s.fileMat[name]; if (m) b.use(m); else b.use(s.files[name]?.or || 'plaster'); return !!m; };
    b.shadeAt = (x, y, z, w, d, yaw = 0) => { if (!b.level) return b; b.keep(() => { const uv = b.pic('_shade', 'clear'); b.flat(x, y + 0.006, z, w, d, { uv, yaw: yaw || 1e-6 }); }); return b; };
    return b;
  }

  ready(c) {
    const key = c.stage?.root || c.root;
    if (this._key !== key) { this._key = key; this._ready = null; this.live = {}; }
    return (this._ready ||= (async () => {
      const level = c.R.q?.level ?? 2;
      await loadFonts();
      this.sheetMat = {}; this.fileMat = {}; this.owned = [];
      const keep = m => { this.owned.push(m); return m; };
      if (this.sheets.clear || this.wantShade !== false) this.pic('_shade', 64, 64, ART.shade(), 'clear');
      await Promise.all(Object.values(this.sheets).map(sh => sh.load()));
      for (const [n, sh] of Object.entries(this.sheets)) {
        if (n === 'clear' && !level) continue;
        if (n === 'add' && !level) continue;
        sh.pack(level >= 2 ? (level >= 3 || n !== 'paper' ? 1 : 0.75) : level ? 0.5 : 0.25);
        const o = this.sheetOpts?.[n] || {};
        this.sheetMat[n] = keep(n === 'paper' ? own(sh.tex, { rough: 0.75, name: 'paper', ...o })
          : n === 'clear' ? own(sh.tex, { alpha: true, rough: 0.6, kind: 'none', name: 'clear', ...o })
          : n === 'add' ? lit(sh.tex, o.k ?? 1.5, { add: true, name: 'add', ...o })
          : n === 'cut' ? own(sh.tex, { alpha: 'cut', two: true, name: 'cut', ...o })
          : n.startsWith('glow') ? own(sh.tex, { lit: o.lit ?? 1, rough: 0.4, kind: 'none', name: n, ...o })
          : lit(sh.tex, o.k ?? 1, { name: n, ...o }));
      }
      await Promise.all(Object.entries(this.files).map(async ([n, o]) => {
        if (o.surf) { this.fileMat[n] = keep(await surface(o.src || n, o, level)); return; }
        if (!level && o.skip0) return;
        const t = await image(o.src || n, { repeat: !!o.repeat, low: o.low, mid: o.mid }, level); if (!t) return;
        this.fileMat[n] = keep(o.unlit ? lit(t, o.unlit, { name: n, ...o }) : own(t, { name: n, ...o }));
      }));
    })());
  }

  finish() {
    const s = this, k = this.k;
    k.draw(async c => {
      await s.ready(c);
      const level = c.R.q?.level ?? 2, b = s.builder(c, hash(k.def.id || 'a'));
      s.c = c; s.b = b; if (c.R.settings) comfort.settings = c.R.settings;
      for (const j of s.jobs) if (level >= j.min) {
        try { j.fn(b, c); } catch (e) { console.warn('act1 build', k.def.id, e.stack || e.message); }
        if (b.stack.length) { b.M = b.stack[0]; b.stack.length = 0; b.sync(); }
      }
      const root = b.build(c.root, s.buildOpts || {});
      s.live.root = root; s.live.tris = root.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
      const hooks = (await Promise.all(s.ups.filter(u => level >= u.min).map(u => Promise.resolve().then(() => u.fn(c, s)).catch(e => { console.warn('act1 hook', k.def.id, e.stack || e.message); return null; })))).filter(Boolean);
      const owned = s.owned, sheets = Object.values(s.sheets);
      return {
        update(dt, t) { for (const h of hooks) h.update?.(dt, t); },
        dispose() { for (const h of hooks) h.dispose?.(); for (const sh of sheets) sh.tex?.dispose(); for (const m of owned) m.dispose(); s._ready = null; s._key = null; },
      };
    });
  }

  // ---------------------------------------------------------------- collision
  solid(x, y, z, w, h, d, o = {}) { return this.k.world.add(solid(x, y, z, w, h, d, o)); }
  // A wall for collision only, along a line, with gaps [[centre from start, width, height, sill]].
  barrier(x0, z0, x1, z1, h, gaps = [], y = 0, th = 0.2) { this.k.wall(x0, z0, x1, z1, null, { h, y, th, gaps }); }
  slab(x0, z0, x1, z1, y = 0, th = 0.3) { return this.k.floor(x0, z0, x1, z1, null, { y, th }); }
  lid(x0, z0, x1, z1, y) { return this.k.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, null, { solid: true, cam: true, walk: false }); }

  // ---------------------------------------------------------------- props
  // A shared prop. o.lo: skip below this tier. o.sc: [x, y, z] scale.
  prop(id, x, z, yaw = 0, o = {}) {
    const { lo, sc, fix, ...rest } = o;
    if (lo || sc || fix) rest.ready = (m, c) => { if (lo && c.R.q.level < lo) { m.visible = false; m.removeFromParent(); return; } if (sc) m.scale.set(...sc); fix?.(m, c); };
    if (lo && rest.solid === undefined) rest.solid = false;
    return this.k.prop(id, x, z, yaw, rest);
  }
  // A small thing resting at height y.
  put(id, x, y, z, yaw = 0, o = {}) { return this.prop(id, x, z, yaw, { y, solid: false, lo: 1, ...o }); }
  // Several small things: [[id, x, y, z, yaw, variant], ...]
  puts(list, o = {}) { for (const [id, x, y, z, yaw = 0, variant] of list) this.put(id, x, y, z, yaw, { variant, ...o }); }
  // A piece of clutter from the shared library.
  bit(id, x, y, z, yaw = 0, o = {}) { (this.bits ||= []).push({ id, x, y, z, yaw, o }); if (this.bits.length === 1) this.hook((c) => this.drawBits(c), 1); }
  async drawBits(c) {
    if (!c.props?.has?.('c:newspaper')) return;
    await Promise.all(this.bits.map(async (q, i) => {
      if (c.R.q.level < 2 && i % 2 && !q.o.keep) return;
      const m = await c.props.get('c:' + q.id, { variant: q.o.v ?? i, seed: i, color: q.o.color });
      m.position.set(q.x, q.y, q.z); m.rotation.set(q.o.rx || 0, q.yaw, q.o.rz || 0, 'YXZ'); if (q.o.s) m.scale.setScalar(q.o.s);
      c.root.add(m);
    }));
  }
  // A held item lying about.
  rest(id, x, y, z, yaw = 0, o = {}) {
    this.hook(async c => {
      const m = await c.props.held(id, { frame: o.frame || 'rest', variant: o.v, dynamic: false }); if (!m) return;
      m.position.set(x, y, z); m.rotation.set(o.rx || 0, yaw, o.rz || 0, 'YXZ'); if (o.s) m.scale.setScalar(o.s); c.root.add(m);
      return { dispose: () => m.userData.dispose?.() };
    }, o.lo ?? 1);
  }
  scatter(theme, x0, z0, x1, z1, o = {}) {
    const y = o.y ?? this.k.y;
    this.hook(async c => {
      if (!c.props?.clutter) return;
      const avoid = [...this.k.world.solids, ...(o.avoid || []), ...Object.values(this.k.marks).filter(m => !m.b).map(m => [m.p[0], m.p[2], o.clear ?? 0.35])];
      const m = await c.props.clutter(theme, [x0, z0, x1, z1], { seed: hash(theme + x0 + z0) % 997, floor: y, ...o, y: 0, avoid, density: (o.density ?? 1) * (c.R.q.level < 2 ? 0.6 : 1), count: o.count && Math.round(o.count * (c.R.q.level < 2 ? 0.5 : 1)) });
      if (!m) return; m.position.y = y; c.root.add(m);
      return { dispose: () => m.userData.dispose?.() };
    }, 1);
  }

  // ---------------------------------------------------------------- light
  light(x, y, z, i = 8, color = 0xffc890, range = 8, o = {}) { return this.k.light(x, y, z, { intensity: i, color, range, ...o }); }
  spot(x, y, z, target, i = 40, color = 0xffd8a8, angle = 0.5, o = {}) { return this.k.light(x, y, z, { type: 'spot', target, intensity: i, color, angle, range: o.range || Math.hypot(target[0] - x, target[1] - y, target[2] - z) * 2 + 3, ...o }); }
  // Light thrown through an opening at `at`, travelling along `dir`.
  through(at, dir, size, gobo = 'window', i = 200, color = 0xa8c0c8, o = {}) {
    const l = Math.hypot(...dir), d = dir.map(v => v / l), back = o.back || 5, { shaft, ...rest } = o; delete rest.back;
    const p = at.map((v, j) => v - d[j] * back), k = (back / 5) ** 2;
    const op = this.k.light(p[0], p[1], p[2], { type: 'spot', through: at, target: at.map((v, j) => v + d[j] * 4), size, gobo, intensity: i * k, color, range: back + 12, angle: Math.atan(Math.hypot(...size) / 2 / back), shadow: true, ...rest });
    if (shaft) this.k.shaft(at, d, { shape: gobo === 'none' ? 'box' : gobo, size, length: 5, color, intensity: 0.6, ...(typeof shaft === 'object' ? shaft : {}) });
    return op;
  }
  shaft(pos, target, o = {}) { return this.k.shaft(pos, [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]], { target, length: Math.hypot(target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]), ...o }); }
  // A light the set can steer while it runs: s.live[name] is its handle.
  lamp(name, x, y, z, o = {}) {
    this.hook(c => {
      const h = c.R.light({ type: o.target ? 'spot' : 'point', pos: [x, y, z], color: 0xffc890, intensity: 8, range: 8, parent: c.root, ...o });
      if (!h) return; this.live[name] = h; h.base = o.intensity ?? 8;
      return { dispose: () => h.remove?.() };
    });
  }
  // A soft light beside the lens for shots that ask for `fill`, so that details in dark corners read.
  fill(i = 1.5, color = 0xffd8b0) {
    this.hook(c => {
      const rig = c.stage?.rig; if (!rig) return;
      const h = c.R.light({ type: 'point', pos: [0, -50, 0], color, intensity: 0, range: 6, parent: c.root, haze: 0, dynamic: true, bounce: false, priority: 3, cast: false });
      if (!h) return; let was = 0;
      return { update() {
        const k = rig.mode === 'follow' || rig.override ? 0 : fillOf(c.game);
        if (!k) { if (was) h.set({ intensity: 0 }); was = 0; return; }
        was = k;
        const [x, y, z] = rig.at, dx = rig.pos[0] - x, dy = rig.pos[1] - y, dz = rig.pos[2] - z, l = Math.hypot(dx, dy, dz) || 1, d = Math.min(T.fillM, Math.max(0.5, l * 0.8)), f = Math.hypot(dx, dz) || 1;
        h.set({ pos: [x + dx / l * d + dz / f * d * 0.5, y + dy / l * d + d * 0.45, z + dz / l * d - dx / f * d * 0.5], intensity: i * k * d * d * 1.4 });
      }, dispose: () => h.remove?.() };
    }, 1);
  }
  decal(kind, x, y, z, size = 1, o = {}) { return this.k.decal(kind, x, y, z, size, o); }
  emit(kind, x, y, z, size, o = {}) { return this.k.emit(kind, x, y, z, { size, ...o }); }
  // An emitter the shared vocabulary may not list.
  fx(kind, pos, o = {}) { this.hook(c => { let h; try { h = c.fx.emit(kind, { pos, ...o }); } catch { return; } return h && { dispose: () => h.stop?.() }; }, 1); }
  // People who only fill the place: [[x, y, z, yaw, pose], ...], most wanted first.
  extras(list, kind = 'night', o = {}) {
    this.hook(async c => {
      if (!c.cast?.crowd) return;
      const n = Math.min(list.length, [0, 3, 8, 12, 16][c.R.q.level] ?? 8, o.max || 99);
      const cr = await c.cast.crowd(n, { kind, seed: o.seed || 5, exact: true, still: 1, pose: 'idle', area: [0, 0, 1, 1] });
      const F = cr?.figures || []; if (!F.length) { cr?.dispose?.(); return; }
      const S = F.map((f, i) => { const [x, y, z, yaw, pose, more] = list[i]; f.root.position.set(x, y, z); f.root.rotation.y = yaw; const st = { speed: 0, pose, asleep: false, ...(more || {}) }; for (let j = 0; j < 4; j++) f.update(0.4 + i * 0.13, st); f.teleport?.(); return st; });
      c.root.add(cr.root); this.live.extras = F;
      let tick = 0;
      if (o.frozen) return { dispose: () => cr.dispose() };
      return { update(dt) { tick++; F.forEach((f, i) => { if ((tick + i) % 2) return; const st = S[i], p = f.root.position;
        if ((tick + i) % 20 === 0 || tick < 3) { let taken = false; for (const a of c.game.actors.values()) if (a.show && Math.abs(a.p[0] - p.x) < 0.45 && Math.abs(a.p[2] - p.z) < 0.45) taken = true; f.root.visible = !taken; }
        if (!f.root.visible) return; st.asleep = !!c.game.frozen; o.each?.(f, st, i, c); f.update(dt * 2, st); }); }, dispose: () => cr.dispose() };
    }, 1);
  }
  marks(list, y) { for (const [n, x, z, yaw = 0, yy] of list) this.k.mark(n, x, z, yaw, yy ?? y ?? this.k.y); }
  // Keeps every mark, shot and path of the base set that was not redefined.
  inherit() {
    const b = this.baseKit();
    for (const n in b.marks) this.k.marks[n] ||= b.marks[n];
    for (const n in b.shots) this.k.shots[n] ||= b.shots[n];
    for (const n in b.paths) this.k.paths[n] ||= b.paths[n];
    return b;
  }
  baseKit() { if (!this._base) { this._base = new this.k.constructor(this.base, this.o); this.base.build(this._base, this.o); } return this._base; }
}

// A light handle's brightness as a share of what it started with.
export const dim = (h, k) => { if (h) h.set({ intensity: h.base * k }); };
export const motion = c => c.R.settings?.motion ?? 1;
export const flashK = c => c.R.settings?.flash ?? 1;
// Smooth deterministic noise in -1..1.
export const wob = (t, s = 0) => Math.sin(t * 1.3 + s * 7.1) * 0.5 + Math.sin(t * 2.9 + s * 3.3) * 0.3 + Math.sin(t * 6.1 + s * 1.7) * 0.2;
export { PROPS, THREE };
