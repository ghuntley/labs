// Draws a Game: the set, its cast and props, effects and the camera.
import * as THREE from '../gfx/three.js';
import { Renderer, QUALITY, LEVELS } from '../gfx/renderer.js';
import * as gfx from '../gfx/renderer.js';
import { SEAMS } from '../gfx/seams.js';
import { resolveLook } from '../gfx/looks.js';
import { Builder, albedo, boxGeometry, cylGeometry, ballGeometry, toColor } from '../gfx/build.js';
import { greybox } from '../gfx/greybox.js';
import { model, instance } from '../gfx/kit.js';
import { material, U, look as faceLight, settings, tierKey } from '../gfx/materials.js';
import { Contacts } from '../gfx/contact.js';
import * as cast from '../cast/index.js';
import * as anim from '../anim/index.js';
import { Effects } from '../fx/index.js';
import { T, ON } from '../core/tuning.js';
import { clamp, lerp, damp, wrap } from '../core/util.js';
import { assets } from './assets.js';
import { loadLips, lipsOf, lipsAt } from './lips.js';

export { QUALITY, LEVELS };
// Anything the renderer must await before it can be built.
export const prepare = (canvas, level) => gfx.prepare?.(canvas, level);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ZERO = { x: 0, y: 0, z: 0 };
const WHITE = new THREE.Color(1, 0.97, 0.93);

export class View {
  // lib: { sets: {id: buildFn}, models: {id: factory} }
  constructor(canvas, level, lib) {
    this.R = new Renderer(canvas, level); this.R.view = this; this.seams = SEAMS; this.THREE = THREE; this.assets = assets; this.lib = lib;
    this.shot = { subject: null, body: null, with: null, withBody: null, kind: '', name: '', mode: '', cine: false, cut: false, light: undefined, dist: 0, eye: V3(), facing: V3(), t: 0 };
    this.R.cam.near = 0.08; this.R.cam.far = 12000;
    this.fx = new Effects(this); this.contact = new Contacts(200); this.R.scene.add(this.contact.mesh);
    this.opts = { shake: 1, flash: 1, motion: 1, focus: 1 };
    this.bodies = new Map(); this.objs = new Map(); this.feeds = new Map(); this.hooks = []; this.peers = [];
    this.time = 0; this.gen = 0; this.focus = V3(); this.dof = 0; this.cuts = -1; this.w = 1; this.h = 1;
    this.stage = new THREE.Group(); this.R.scene.add(this.stage);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.setQuality?.(); this.built = null; }

  async preload(ch) {
    await Promise.all([anim.load(ch, this), this.R.preload?.(ch, this), ch.id && loadLips(ch.id), this.fx.load?.(ch), cast.preload(ch.cast || [], this), ...(ch.models || []).map(m => this.warm(m))]);
  }
  warm(m) { return m.includes('/') ? model(m).catch(() => null) : this.lib.preload?.(m, this); }

  async buildSet(id, def, look) {
    const B = new Builder(this, def, id, look);
    const fn = this.lib.sets[id] || greybox;
    let out = {};
    try { out = (await fn(B, def)) || {}; } catch (e) { console.error(`set ${id}:`, e); this.errors = (this.errors || 0) + 1; await greybox(B, def); }
    const more = this.lib.dress?.[id];
    if (more) try {
      const d = await more(B, def, out);
      if (d) { const o = out; out = { ...o, props: { ...o.props, ...d.props }, hooks: { ...o.hooks, ...d.hooks } }; for (const k of ['update', 'reset', 'dispose']) if (d[k]) out[k] = (...a) => { o[k]?.(...a); d[k](...a); }; }
    } catch (e) { console.error(`dress ${id}:`, e); this.errors = (this.errors || 0) + 1; }
    await B.finish();
    B.out = out; B.hooks = { ...B.hooks, ...(out.hooks || {}) };
    return B;
  }
  async applyLook(look, def, o = {}) {
    const L = this.look = resolveLook(look, o.env || def.env);
    const pl = def.place || {};
    this.R.setPlace({ ground: pl.ground !== undefined ? toColor(pl.ground) : def.terrain ? albedo('sand') : null, y: pl.y || 0, age: pl.age ?? (L.indoors ? 0.5 : 0.8), indoors: !!L.indoors, aloft: !!L.aloft || def.floor === null, follow: !!def.terrain });
    await this.R.setEnv(L);
    if (o.live) await this.R.relight?.(this.B, L, this.g);
    this.baseGain = this.R.post.grade.uGain.value.clone();
  }

  // Called by Game.stage.
  async load(g, def, o) {
    const gen = ++this.gen, key = `${g.setId}|${def.variant || ''}|${tierKey()}`;
    this.clearStage(); this.g = g;
    const S = g.scene || {};
    const pre = Promise.all([cast.preload(S.cast || [], this), ...(S.models || []).map(m => this.warm(m))]);
    await this.applyLook(g.look, def, o);
    if (gen !== this.gen) return;
    if (this.built !== key) {
      this.B?.out.dispose?.(); this.B?.dispose(); this.B = null;
      const B = await this.buildSet(g.setId, def, this.look);
      if (gen !== this.gen) { B.dispose(); return; }
      this.B = B; this.built = key; this.R.scene.add(B.root);
    } else this.B.out.reset?.(g);
    this.R.setLights(this.B.lights.slice());
    await this.R.enter?.(this.B, this.look, g, this); if (gen !== this.gen) return;
    this.fx.enter?.(this.B, this.look, g);
    if (this.look.weather && this.fx.fx?.setWeather) this.fx.fx.setWeather(this.look.weather);
    this.R.cam.near = def.near || (def.floor === null ? 0.5 : 0.08); this.R.cam.far = def.far || 12000; this.R.cam.updateProjectionMatrix();
    await pre;
    this.R.canvas.dataset.fx = this.features().join(' ');
  }
  features() {
    const R = this.R, q = R.q, P = R.post, s = this.B?.stats || {};
    let relief = false; this.B?.root.traverse(o => { if (!relief && o.material?.userData?.relief) relief = true; });
    return Object.entries({ pbr: 1, hdri: R.scene.environment, aces: 1, fog: P.grade.uFog.value.w > 0, ao: 1, contact: 1, bounce: 1, rim: 1, bloom: P.mips.length, dof: q.dof || q.lights,
      ...this.R.features?.(), relief: relief && settings.pom, wear: settings.maps, scatter: settings.maps, volume: P.volRT || q.lights, gi: P.giRT, decals: s.decals, clutter: s.clutter }).filter(([, v]) => v).map(([k]) => k);
  }
  clearStage() {
    for (const b of this.bodies.values()) this.dropBody(b);
    for (const o of this.objs.values()) this.dropObj(o);
    for (const f of this.feeds.values()) this.dropFeed(f);
    for (const h of this.hooks) h.out?.dispose?.();
    this.bodies.clear(); this.objs.clear(); this.feeds.clear(); this.hooks = []; this.stage.clear(); this.fx.clear(); this.R.clearStage?.();
  }
  unload() { this.gen++; this.clearStage(); this.B?.out.dispose?.(); this.B?.dispose(); this.B = null; this.built = null; this.g = null; this.R.setLights([]); this.R.leave?.(); }

  event(e) {
    if (e.type === 'fx') this.fx.play(e);
    else if (e.type === 'hook') { try { this.B?.hooks[e.hook]?.(e.args, this.g, this); } catch (err) { console.error(err); } }
    else if (e.type === 'look') this.applyLook(e.look, this.g.set, { ...this.g.stageO, live: true });
    else if (e.type === 'hurt' && this.g?.player) this.bodies.get(this.g.player)?.body.hit?.(0.6);
    this.fx.event?.(e, this.g); this.R.event?.(e, this.g);
  }

  // ------------------------------------------------------------ bodies
  bodyFor(a) {
    let b = this.bodies.get(a);
    if (b && (b.kind !== a.kind || b.costume !== a.costume)) { if (b.body.wear?.(a.costume)) b.costume = a.costume; else { this.dropBody(b); this.bodies.delete(a); b = null; } }
    if (!b) {
      const body = cast.create(a, this); if (!body) return null;
      b = { body, an: anim.animator(body, a, this), kind: a.kind, costume: a.costume, ctx: { g: this.g, look: 0, lookPitch: 0, cam: this.R.cam }, fresh: true };
      (a.feed ? this.feeds.get(a.feed)?.scene || this.stage : this.stage).add(body.root);
      this.bodies.set(a, b);
    }
    return b;
  }
  dropBody(b) { b.an.dispose?.(); b.body.dispose(); }
  // The drawn body of an actor, for set and effect code.
  body(a) { return this.bodies.get(typeof a === 'string' ? this.g.actor(a) : a)?.body || null; }
  obj(p) { return this.objs.get(typeof p === 'string' ? this.g.props.get(p) : p)?.root || null; }

  // ------------------------------------------------------------ props
  objFor(p) {
    let o = this.objs.get(p);
    if (o) return o;
    o = { root: new THREE.Group(), inner: null }; o.root.rotation.order = 'YXZ'; this.objs.set(p, o); this.stage.add(o.root);
    const own = this.B?.out.props?.[p.id], fac = p.model && this.lib.models[p.model];
    const done = r => { if (!r) return; if (o.dead) { r.dispose?.(); return; } if (r.isObject3D) r = { root: r }; o.inner = r; o.root.add(r.root); };
    const fail = e => { console.warn(`prop ${p.id}:`, e?.message || e); this.errors = (this.errors || 0) + 1; };
    try {
      if (p.o.build) Promise.resolve(p.o.build(this, p)).then(done, fail);
      else if (p.o.item && cast.heldProp) Promise.resolve(cast.heldProp(p.o.item)).then(done, fail);
      else if (own && !p.temp) Promise.resolve(own(this, p)).then(done, fail);
      else if (fac) Promise.resolve(fac(this, p)).then(done, fail);
      else if (p.model?.includes('/')) model(p.model).then(md => done({ root: instance(md) }), fail);
      else if (p.shape || (p.temp && !p.o.hidden) || (!p.temp && !this.lib.sets[this.g.setId])) { const alt = p.shape !== 'none' && this.lib.shape?.(this, p); Promise.resolve(alt ? alt(this, p) : this.shape(p)).then(done, fail); }
    } catch (e) { fail(e); }
    return o;
  }
  // Simple stand-in geometry for a prop: box, cyl, ball, glow, ring.
  async shape(p) {
    const [w, h, d] = p.size, k = p.shape || 'box', c = p.color ?? 0x9a9488, root = new THREE.Group();
    let m, geo, y = p.o.mid ? 0 : h / 2;
    if (k === 'none') return { root };
    if (k === 'glow' || k === 'ring' || k === 'merch' || k === 'orb') {
      geo = k === 'ring' ? new THREE.TorusGeometry(w / 2, Math.max(0.03, w * 0.03), 8, 48) : k === 'orb' ? new THREE.SphereGeometry(w / 2, 16, 12) : k === 'merch' ? new THREE.OctahedronGeometry(w / 2) : new THREE.BoxGeometry(w, h, d);
      m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: toColor(p.color ?? 0xffb040).multiplyScalar(p.o.glow || 3), transparent: !!p.o.alpha, opacity: p.o.alpha || 1, depthWrite: !p.o.alpha }));
      m.userData.ownMat = true; if (k === 'ring' || k === 'orb') y = 0; if (k === 'merch') y = 0.7;
    } else {
      const mt = p.o.mat || 'plain';
      geo = k === 'cyl' ? cylGeometry(mt, w / 2, h, c) : k === 'ball' ? ballGeometry(mt, w / 2, c, { sy: h / w, sz: d / w }) : boxGeometry(mt, w, h, d, c);
      m = new THREE.Mesh(geo, await material(mt)); m.castShadow = m.receiveShadow = true;
    }
    m.position.y = y; root.add(m);
    return { root, update: k === 'merch' ? () => { m.rotation.y = this.time * 2; } : null, dispose: () => { geo.dispose(); if (m.userData.ownMat) m.material.dispose(); } };
  }
  dropObj(o) { o.dead = true; o.inner?.dispose?.(); o.root.removeFromParent(); }

  // ------------------------------------------------------------ video feeds
  feedFor(F) {
    let f = this.feeds.get(F); if (f) return f;
    const q = this.R.q, scr = this.B?.screens[F.screen], n = q.dof > 1 ? 1024 : q.detail ? 768 : q.rig ? 384 : 256;
    const asp = scr ? scr.geometry.parameters.width / scr.geometry.parameters.height : 16 / 9;
    f = { F, scr, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(45, asp, 0.1, 200), rt: new THREE.WebGLRenderTarget(n, Math.round(n / asp), { type: this.R.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: q.detail ? 4 : 0 }), t: 0, off: V3() };
    const L = resolveLook(F.def.look), O = F.off;
    f.scene.environment = this.R.scene.environment; f.scene.environmentIntensity = 0.7; f.scene.background = new THREE.Color(L.fog ?? 0x101014);
    // a portrait rig: key from one side and above, a soft fill opposite, a rim to lift callers off the backdrop
    const lamp = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(O.x + x, O.y + y, O.z + z); l.target.position.set(O.x, O.y + 1.4, O.z - 1); f.scene.add(l, l.target); return l; };
    lamp(0xfff0e0, 2.6, -2.6, 3.6, 2.4); lamp(0xc8d8ff, 0.45, 3, 1.8, 2.5); lamp(0xffe8d0, 1.6, 2.2, 3.4, -4);
    f.scene.add(new THREE.HemisphereLight(L.hemiC ?? 0xffffff, 0x302820, 0.8));
    this.feeds.set(F, f);
    this.buildSet(F.set, F.def, L).then(B => { if (f.dead) { B.dispose(); return; } f.B = B; B.root.position.set(F.off.x, F.off.y, F.off.z); f.scene.add(B.root); });
    if (scr) { scr.material.map = f.rt.texture; scr.material.needsUpdate = true; }
    return f;
  }
  dropFeed(f) { f.dead = true; if (f.scr) { f.scr.material.map = f.scr.userData.idle; f.scr.material.needsUpdate = true; } f.B?.dispose(); f.rt.dispose(); }
  drawFeeds(dt) {
    for (const f of this.feeds.values()) {
      const c = f.F.cam, fresh = f.seen !== c;
      f.t -= dt; if (f.t > 0 && dt > 0 && !fresh) continue; f.t = this.R.q.detail ? 1 / 30 : 1 / 15;
      // settle on the eyes of the caller as drawn
      const want = (this._fo ||= V3()).set(0, 0, 0), b = c.on && !c.on.gone && this.body(c.on), so = b?.socket?.('eyes');
      if (so && so !== b.root) { b.root.updateMatrixWorld(true); so.getWorldPosition(want); want.x -= c.eye.x; want.y -= c.eye.y; want.z -= c.eye.z; if (want.length() > 1) want.set(0, 0, 0); }
      if (fresh) f.off.copy(want); else f.off.lerp(want, 1 - Math.exp(-T.refitPerS * Math.max(dt, 1 / 30)));
      f.seen = c;
      f.cam.position.set(c.pos[0], c.pos[1], c.pos[2]); f.cam.lookAt(c.at[0] + f.off.x, c.at[1] + f.off.y, c.at[2] + f.off.z);
      if (f.cam.fov !== c.fov) { f.cam.fov = c.fov; f.cam.updateProjectionMatrix(); }
      f.B?.out.update?.(dt, this.g); for (const t of f.B?.ticks || []) t(dt, this.g);
      const r = this.R.r, prev = r.getRenderTarget(); r.setRenderTarget(f.rt); r.setClearColor(0x000000, 1); r.clear(); r.render(f.scene, f.cam); r.setRenderTarget(prev);
    }
  }

  // ------------------------------------------------------------ frame
  sync(dt) {
    const g = this.g, cam = this.R.cam.position;
    for (const [F, f] of this.feeds) if (g.feeds.get(F.screen) !== F) { this.dropFeed(f); this.feeds.delete(F); }
    for (const F of g.feeds.values()) this.feedFor(F);
    for (const [a, b] of this.bodies) if (a.gone) { this.dropBody(b); this.bodies.delete(a); }
    for (const a of this.peers.length ? [...g.actors.values(), ...this.peers] : g.actors.values()) {
      const b = this.bodyFor(a); if (!b) continue;
      const r = b.body.root; r.visible = a.visible; if (!a.visible) continue;
      r.position.set(a.x, a.y + (a.seat || 0), a.z); r.rotation.set(-a.pitch, a.yaw, a.roll, 'YXZ');
      const c = b.ctx, eye = a.feed ? V3(...a.feed.cam.pos) : cam;
      let t = a.lookAt; t = t === 'cam' ? eye : t?.isActor ? t.eye : t;
      if (t && !t.gone) { const dx = t.x - a.x, dz = t.z - a.z; c.look = wrap(Math.atan2(dx, dz) - a.yaw); if (Math.abs(c.look) > 2.2 && t !== eye) c.look = 0; else if (a.autoLook && t !== eye && (a.loop === 'sit' || a.loop === 'drive' || a.loop === 'eat' || a.loop === 'type' || a.loop === 'sitGround')) c.look = clamp(c.look, -T.seatGazeRad, T.seatGazeRad); c.lookPitch = clamp(-Math.atan2(t.y - a.eye.y, Math.hypot(dx, dz)), -0.5, 0.5); }
      else { c.look = 0; c.lookPitch = 0; }
      c.dist = Math.hypot(eye.x - a.x, eye.y - a.y, eye.z - a.z); c.far = c.dist > T.faceFarM;
      const v = a.talk && this.voice?.(a.talk); c.mouth = v ? v.mouth : undefined; c.tone = v ? v.tone : undefined;
      const tr = a.talk?.L?.key && lipsOf(a.talk.L.key); c.lips = tr ? lipsAt(tr, v?.t ?? a.talk.t, b.lips ||= { w: {}, coarse: {} }) : null;
      c.heard = a.hear?.L?.key ? lipsOf(a.hear.L.key) : null;
      if (a.cut !== b.cut) { b.cut = a.cut; c.snap = true; } else c.snap = b.fresh;
      // hide a body the lens is inside
      if (!a.feed && g.cam.mode === 'follow' && (a === g.player || (a.leader && a.leader === g.player)) && Math.hypot(cam.x - a.x, cam.z - a.z) < (a === g.player ? 0.45 : 1.1) && cam.y < a.y + a.h + 0.4) r.visible = false;
      b.an.update(dt, a, c); b.body.update?.(dt, a, this); b.fresh = false;
    }
    for (const [p, o] of this.objs) if (p.gone) { this.dropObj(o); this.objs.delete(p); }
    for (const p of g.props.values()) {
      const o = this.objFor(p), r = o.root; r.visible = p.visible;
      r.position.set(p.x, p.y, p.z); r.rotation.set(-p.pitch, p.yaw, p.roll, 'YXZ'); r.scale.setScalar(p.scale);
      if (p.visible) o.inner?.update?.(dt, p, this);
    }
    // browser-only hooks from scenes and activities
    this.hooks = this.hooks.filter(h => { if (h.v.dead || !g.views.includes(h.v)) { h.out?.dispose?.(); h.root.removeFromParent(); return false; } return true; });
    for (const v of g.views) if (!this.hooks.some(h => h.v === v)) {
      const h = { v, root: new THREE.Group() }; this.stage.add(h.root); this.hooks.push(h);
      try { this.layer = h.root; const r = v.fn(this, h.root); Promise.resolve(r).then(out => { if (typeof out === 'function') out = { update: out }; h.out = out || {}; if (h.root.parent !== this.stage) h.out.dispose?.(); }, e => console.error(e)); } catch (e) { console.error(e); this.errors = (this.errors || 0) + 1; }
    }
    for (const h of this.hooks) h.out?.update?.(dt, g);
  }

  camera(dt) {
    const g = this.g, C = g.cam, cam = this.R.cam;
    let pos = C.pos, at = C.at, fov = C.fov, roll = C.roll;
    if (this.cine) { const c = this.cine(this, g, dt); if (c) ({ pos = pos, at = at, fov = fov, roll = 0 } = c); }
    this.cut = C.cuts !== this.cuts; this.cuts = C.cuts;
    cam.position.set(pos.x, pos.y, pos.z); cam.up.set(0, 1, 0); cam.lookAt(at.x, at.y, at.z);
    const t = this.time, k = g.trauma * g.trauma * this.opts.shake, hand = (C.hand || 0) * this.opts.motion * 0.004;
    if (k > 0.0005 || hand) {
      const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.3 + o * 2) * 0.4;
      cam.rotateY(n(23, 1) * k * T.shakeRad + n(0.7, 2) * hand); cam.rotateX(n(19, 3) * k * T.shakeRad + n(0.9, 5) * hand); cam.rotateZ(n(17, 4) * k * T.shakeRad);
      cam.translateX(n(21, 6) * k * T.shakeM * 0.3); cam.translateY(n(25, 7) * k * T.shakeM * 0.3);
    }
    if (roll) cam.rotateZ(roll);
    // keep the width of the shot on tall screens
    if (cam.aspect < 1.3) fov = Math.min(100, fov * lerp(1.45, 1, clamp((cam.aspect - 0.45) / 0.85, 0, 1)));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.focus.set(at.x, at.y, at.z);
  }

  // Nudge a framed shot onto the eyes of the body as drawn.
  refit(dt) {
    const C = this.g.cam, F = !this.cine && C.mode === 'shot' && C.s?.fit;
    if (!F) { this.fitS = null; return; }
    const off = (a, e, out, d = ZERO) => {
      out.set(0, 0, 0); const b = a && !a.gone && this.body(a), so = b?.socket?.('eyes');
      if (!so || so === b.root || a.pitch) return out;
      b.root.updateMatrixWorld(true); so.getWorldPosition(out);
      const now = a.eye; d ||= ZERO;
      // follow the pose, and only small steps away from the mark
      const mx = now.x + d.x - e.x, my = now.y + d.y - e.y, mz = now.z + d.z - e.z, held = typeof C.s.o.at === 'function' || Math.hypot(mx, my, mz) > 0.5;
      if (held) { out.x -= now.x + d.x; out.y -= now.y + d.y; out.z -= now.z + d.z; } else { out.x -= e.x; out.y -= e.y; out.z -= e.z; }
      // ignore wild readings, such as a body mid-fall
      const l = out.length(); if (l > 1.2) out.set(0, 0, 0); else if (l > 0.6) out.multiplyScalar(0.6 / l);
      return out;
    };
    const want = off(F.a, F.ea, this._fa ||= V3(), F.d);
    if (F.b) want.add(off(F.b, F.eb, this._fb ||= V3(), F.d2)).multiplyScalar(0.5);
    want.multiplyScalar(F.k);
    const cur = this._fc ||= V3();
    if (this.fitS !== C.s || this.cut) { cur.copy(want); this.fitS = C.s; }
    else cur.lerp(want, 1 - Math.exp(-T.refitPerS * dt));
    const cam = this.R.cam, q = (this._q0 ||= new THREE.Quaternion()).copy(cam.quaternion);
    this.focus.add(cur);
    const m = (this._m ||= new THREE.Matrix4()).lookAt(cam.position, this.focus, cam.up.set(0, 1, 0));
    // keep shake and roll
    const base = (this._q ||= new THREE.Quaternion()).setFromRotationMatrix((this._m2 ||= new THREE.Matrix4()).lookAt(cam.position, (this._at ||= V3()).set(C.at.x, C.at.y, C.at.z), cam.up));
    cam.quaternion.setFromRotationMatrix(m).multiply(base.invert().multiply(q));
    cam.updateMatrixWorld();
  }

  // What the current shot is about, for lighting and focus. Handed to the renderer as R.shot.
  describe(dt) {
    const g = this.g, C = g.cam, S = this.shot, cam = this.R.cam, s = C.s;
    let a = this.cine ? this.cineOn || null : C.focusOn;
    if (a && (a.gone || a.feed || !a.visible)) a = null;
    const cine = !!g.cutscene || (C.mode === 'shot' && C.dof > 0.2) || !!this.cine;
    if (!a && cine && !this.cine) {
      // an unnamed shot is about whoever is speaking in it, or whoever stands nearest its centre
      let best = 0.8; const dir = cam.getWorldDirection(this._d ||= V3());
      for (const b of g.actors.values()) {
        if (!b.visible || b.feed) continue; const e = b.eye, v = (this._v ||= V3()).set(e.x - cam.position.x, e.y - cam.position.y, e.z - cam.position.z), d = v.length();
        if (d > 14 || d < 0.2 || v.divideScalar(d).dot(dir) < 0.8) continue;
        const q = this.project(e.x, e.y, e.z), off = Math.hypot(q.x / this.w - 0.5, q.y / this.h - 0.45) * 2 + (b.o.extra ? 0.4 : 0) - (b.talk ? 0.5 : 0) + d * 0.02;
        if (off < best) { best = off; a = b; }
      }
      if (!this.cut && S.subject && !S.subject.gone && S.subject.visible && S.guessed && !a?.talk) a = S.subject;
      S.guessed = !!a;
    } else S.guessed = false;
    const w = s?.with && !s.with.gone && !this.cine ? s.with : null;
    Object.assign(S, { subject: a || null, body: a?.isActor ? this.body(a) : null, with: w, withBody: w?.isActor ? this.body(w) : null, kind: s?.kind || '', name: s?.name || '', mode: this.cine ? 'cine' : C.mode, cine, cut: this.cut, light: C.light, set: g.setId, t: this.cut ? 0 : S.t + dt });
    if (a) { const e = a.isActor ? a.eye : a; S.eye.set(e.x, e.y, e.z); const so = S.body?.socket?.('eyes'); if (so && so !== S.body.root) so.getWorldPosition(S.eye); const y = a.yaw + (a.st?.backwards ? Math.PI : 0); S.facing.set(Math.sin(y), 0, Math.cos(y)); S.dist = S.eye.distanceTo(cam.position); }
    else { S.eye.copy(this.focus); S.dist = S.eye.distanceTo(cam.position); }
    this.R.shot = S; this.R.cut = this.cut;
    return S;
  }
  // Let temporal effects converge on a held frame.
  settle(n = this.R.settleFrames || 0) { if (!n || !this.g || !this.B) return; if (this.R.settle) this.R.settle(n, this.focus); else for (let i = 0; i < n; i++) { this.R.cut = false; this.shot.cut = false; this.R.render(0, this.focus); } }

  render(dt) {
    const g = this.g; if (!g || !this.B) return;
    const R = this.R, G = R.post.grade, sdt = g.stopT > 0 ? dt * 0.1 : dt * g.slow;
    this.time += sdt;
    this.camera(dt); this.sync(sdt); this.refit(sdt);
    this.B.out.update?.(sdt, g); for (const t of this.B.ticks) t(sdt, g);
    this.fx.update(sdt, g);
    this.describe(sdt);
    const q = g.grade, fl = this.opts.flash;
    G.uFx.value.set(q.blur * 0.06 * this.opts.motion, q.hurt * Math.max(0.3, fl), q.flash * fl * 0.6, q.fade);
    G.uFx2.value.y = q.warp * 0.08 * this.opts.motion;
    G.uFx3.value.set(q.vhs, q.ir, Math.max(q.desat, q.sepia * 0.8), q.white * Math.max(0.4, fl));
    if (this.baseGain) { G.uGain.value.copy(this.baseGain); if (q.sepia) G.uGain.value.multiply(V3(1 + 0.25 * q.sepia, 1, 1 - 0.3 * q.sepia)); }
    const C = g.cam, space = g.set.floor === null;
    let want = ON.dof ? C.dof : 0, far = 0, focus = C.focus;
    if (this.cine) { focus = this.shot.dist; want = ON.dof ? this.cineDof ?? C.dof : 0; }
    else if (C.s?.fit && this.shot.subject === C.s.on && !C.s.fit.b) focus = this.shot.dist;
    if (!want && ON.dof && R.q.dof && !space && C.mode === 'follow') { want = 0.16; far = 1; focus = 28; }
    this.dof = this.cut ? want : damp(this.dof, want, 8, dt);
    G.uDof.value.set(focus, this.dof * this.opts.focus, far);
    // contact shadows
    const K = this.contact; K.begin(); K.strength = R.q.ao ? 0.8 : 1;
    if (!space) {
      const L = this.L ||= { ground: (x, z) => this.g.world.ground(x, z, this._gy) };
      L.terrain = !!g.set.terrain;
      for (const [a, b] of this.bodies) { if (a.feed || !b.body.root.visible || b.ctx.dist > 45 || a.fx.holo) continue; this._gy = a.y + 0.3; if (b.body.bone?.('ftL') && b.body.bone('toeL')) K.figure(b.body, L, b.ctx.dist < (R.q.detail ? 18 : 10)); else K.add(a.x, g.world.ground(a.x, a.z, a.y) + 0.03, a.z, a.r * 2, a.r * 2, 0, 0.5); }
      for (const p of g.props.values()) if (p.visible && p.o.blob !== false && (p.def?.ground || p.o.blob) && p.shape !== 'merch' && p.model !== 'merch') K.add(p.x, g.world.ground(p.x, p.z, p.y + 0.3) + 0.03, p.z, p.size[0] * 0.7 * p.scale, p.size[2] * 0.7 * p.scale, p.yaw, 0.45, 0.6);
    }
    K.end();
    // a soft key beside the lens while people talk
    let key = 0;
    if (!SEAMS.shot.on && (g.cutscene || (C.mode === 'shot' && C.dof > 0.2))) { const d = R.cam.getWorldDirection(V3()), back = clamp(0.5 + 0.5 * (d.x * R.sunDir.x + d.z * R.sunDir.z), 0, 1); key = T.faceKeyK * lerp(0.75, lerp(0.25, 1, back), clamp(R.sun.intensity / 2.5, 0, 1)) / Math.max(0.6, G.uExp.value || 1); }
    this.keyV = this.cut || this.keyV === undefined ? key : damp(this.keyV, key, 6, dt);
    faceLight.key.value.copy(R.sun.color).lerp(WHITE, 0.6).multiplyScalar(this.keyV);
    if (g.player) U.uPlayer.value.set(g.player.x, g.player.y, g.player.z);
    this.drawFeeds(dt);
    R.render(sdt, this.focus);
  }
  project(x, y, z) { const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 || v.z < -1 }; }
}
