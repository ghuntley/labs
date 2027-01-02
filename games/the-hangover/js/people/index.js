// The cast: people built from packed heads and bodies, driven by captured and authored motion.
import * as THREE from '../../vendor/three.js';
import { PEOPLE } from '../core/catalog.js';
import { unpack } from './pack.js';
import { B, NB, NT, SIDE, BONES, Frame, clamp, damp, hash, rng, qinvmul } from './rig.js';
import { Library } from './motion.js';
import { Animator } from './anim.js';
import { Face, S as SH, SHAPES, EXPR, measureMouth } from './face.js';
import { holdOf, learnGrip, HOLDS } from './holds.js';
import { decodeMesh, geometry, setLevel, cheapShadow, morph, skeleton, skinned, shrink, lapDepth } from './model.js';
import { findTable, findWheel } from './around.js';
import { budget } from './detail.js';
import { makeShading, figureUniforms, hairDepth } from './shade.js';
import { FEEL } from './tuning.js';
import { buildGear, palette, GEAR, chestFit } from './gear.js';
import { measureBaby } from './drape.js';
import { resolve, wanted, voiceOf, GENERIC } from './casting.js';
import { makeCrowd, crowdKit } from './crowd.js';
import { growFibres, bindFibres, follower, fibreGeometry, thinFibres } from './fibres.js';

const DIR = 'assets/people/';
let babyFit = null; // measured once from the baby model in use
const LEADS = new Set(['phil', 'stu', 'alan', 'doug']);
const FRAMED = [B.head, B.hips, B.handL, B.handR, B.footL, B.footR];
const srgb = a => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);

export async function createPeople(R) {
  const assets = R.assets, shading = makeShading(R);
  const level = () => clamp(R.q?.detail ?? 2, 0, 4);
  const track = p => { R.track?.(p.catch(() => {})); return p; };
  let cast = null, lib = null, hairTex = null, core = null, common = null;
  const store = new Map(); // path -> { p, val, refs, used }
  let clock = 0;
  const live = new Set();

  const tex = (path, srgbOn = true, max) => assets.texture(DIR + path, { srgb: srgbOn, flipY: false }).then(t => {
    const s = shrink(t, max || FEEL.texMax[level()]); if (s !== t) { t.dispose(); assets.forget?.(k => k.startsWith(DIR + path + '{')); }
    s.anisotropy = Math.min(s.anisotropy || 1, R.q?.aniso || 4); return s;
  });
  const bin = async path => { const b = await assets.buffer(DIR + path); const pk = await unpack(b); assets.forget?.(k => k === DIR + path); return pk; };

  function boot() {
    return (core ||= track(Promise.all([assets.json(DIR + 'cast.json'), bin('anims.bin'), tex('hair.webp', false, level() < 2 ? 512 : 1024)]).then(([c, a, h]) => { cast = c; lib = new Library(a); hairTex = h; })).catch(e => { core = null; throw e; }));
  }
  function part(kind, id) {
    const key = kind + '/' + id; let e = store.get(key);
    if (!e) {
      e = { key, refs: 0, used: ++clock, val: null };
      e.p = track(bin(key + '.bin').then(async pk => {
        e.shared = [];
        const share = (path, srgbOn, max) => { e.shared.push(path); return shared(path, srgbOn, max); };
        const lv = level(), cap = pk.real ? FEEL.faceTexMax[lv] : 0, hd = lv >= 3 && pk.hd;
        if (hd) { pk.tex = hd[0]; pk.nTex = hd[1]; }
        if (pk.real && lv >= 3) pk.hairTex = 'hd/strands.webp';
        // a variant of a fitted head borrows the head's shape and maps
        const from = pk.base ? part('h', pk.base) : null; if (from) { from.refs++; e.from = from; }
        const [map, nrm, hair, cav, base, , fib] = await Promise.all([
          pk.tex ? share(pk.tex, true, cap) : tex(key + '.webp', true, cap),
          lv < 1 ? null : pk.nTex ? share(pk.nTex, false, cap && cap * 0.75) : tex(key + '_n.webp', false, cap && cap * 0.75),
          pk.hairTex ? share(pk.hairTex, false, pk.real ? FEEL.strandTexMax[lv] : 0) : null,
          pk.cTex && lv >= 2 ? share(pk.cTex, false, lv < 3 ? 512 : 1024) : null,
          from ? from.p : null,
          pk.real && lv >= 2 ? (common ||= Promise.all([tex('skin/wrinkle.webp', false, lv < 3 ? 512 : 1024), tex('skin/pores.webp', false, 512)]).then(([w, p]) => { p.wrapS = p.wrapT = THREE.RepeatWrapping; shading.common(w, p); })) : null,
          pk.fib && FEEL.strandShare[lv] > 0 ? bin(pk.fib).then(f => growFibres(f, FEEL.strandShare[lv])).catch(err => { console.warn('people:', err.message || err); return null; }) : null,
        ]);
        const meshes = pk.mesh.filter(Boolean).map(m => decodeMesh(pk, m));
        if (base) { meshes.unshift(base.meshes[0]); pk.gape ||= base.pk.gape; }
        e.val = { pk, map, nrm, hair, cav, meshes, fib };
        return e.val;
      }));
      e.p.catch(err => { store.delete(key); console.warn('people:', err.message || err); });
      store.set(key, e);
    }
    e.used = ++clock; return e;
  }
  // Textures several parts use are counted.
  const pool = new Map();
  function shared(path, srgbOn = false, max = 0) { let s = pool.get(path); if (!s) pool.set(path, (s = { n: 0, p: tex(path, srgbOn, max) })); s.n++; return s.p; }
  const forget = path => assets.forget?.(k => k.startsWith(DIR + path + '{') || k === DIR + path);
  function drop(e) {
    store.delete(e.key);
    e.p.then(v => {
      if (!v.pk.tex) { v.map.dispose(); forget(e.key + '.webp'); }
      if (e.from) { e.from.refs--; e.from.used = ++clock; }
      if (!v.pk.nTex && v.nrm) { v.nrm.dispose(); forget(e.key + '_n.webp'); }
      for (const path of e.shared) { const s = pool.get(path); if (s && --s.n <= 0) { pool.delete(path); s.p.then(t => { t.dispose(); forget(path); }); } }
      v.meshes.forEach((m, i) => { if (!e.from || i) geometry(m).dispose(); });
      if (v.fib) fibreGeometry(v.fib).dispose();
    }).catch(() => {});
  }
  function evict(keep) {
    const idle = [...store.values()].filter(e => e.refs <= 0 && e.val).sort((a, b) => b.used - a.used);
    for (const e of idle.slice(keep)) drop(e);
  }

  function create(actor) { return new Figure(actor); }
  // The budget is shared out once a frame, when the first figure comes round again.
  const shown = [], turn = new Set(); let round = 0;
  function share(f, cam, g, subj) {
    if (turn.has(f) || f.round !== round) {
      turn.clear(); shown.length = 0; round++;
      _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m);
      const zoom = clamp((cam.fov || 55) / 55, 0.4, 1.5);
      for (const o of live) {
        if (!o.body || (!o.root.visible && o !== f)) continue;
        const p = o.root.position; _v.set(p.x, p.y + 1, p.z);
        o.real = _v.distanceTo(cam.position); o.dist = o.real * zoom; _s.center.copy(_v); _s.radius = 1.6;
        o.seen = _f.intersectsSphere(_s); o.star = !!o.a.line || g?.me === o.a || subj === o.a;
        // a closer fit around head and hips tells who is really in frame
        o.framed = o.seen;
        // whoever the shot is about may be seen in a mirror
        if (o.seen && o.anim && !o.star) {
          const wp = o.anim.rig.wp, M = o.group.matrixWorld; o.framed = false; _s.radius = 0.55;
          for (const b of FRAMED) { _s.center.set(wp[b * 3], wp[b * 3 + 1], wp[b * 3 + 2]).applyMatrix4(M); if (_f.intersectsSphere(_s)) { o.framed = true; break; } }
        } o.round = round; shown.push(o);
      }
      budget(shown, level());
    }
    turn.add(f);
  }

  // Background crowds share one set of light figures.
  let kit = null; const crowds = new Set();
  const loadKit = () => (kit ||= track(boot().then(() => Promise.all([bin('crowd.bin'), tex('crowd.webp', true, level() < 2 ? 768 : 2048)])).then(([pk, map]) => crowdKit(pk, map, lib))).catch(e => { kit = null; throw e; }));
  function crowd(n, o = {}) {
    const c = makeCrowd(R, n, o, loadKit, () => { for (const f of live) if (f.a?.g) return f.a.g; return null; });
    const end = c.dispose; c.dispose = () => { crowds.delete(c); end(); }; crowds.add(c); return c;
  }

  class Figure {
    constructor(a) {
      this.a = a; this.def = PEOPLE[a.who] || PEOPLE.man; this.who = PEOPLE[a.who] ? a.who : 'man';
      this.root = new THREE.Group(); this.root.name = 'person:' + this.who; this.height = this.def.height;
      this.sockets = {}; for (const n of ['R', 'L', 'head', 'chest', 'back']) { const s = (this.sockets[n] = new THREE.Object3D()); s.name = 'socket_' + n; this.root.add(s); }
      const k = this.height / 1.8; this.sockets.chest.position.set(0, 0.95 * k, 0.28); this.sockets.head.position.set(0, 1.65 * k, 0.05); this.sockets.R.position.set(-0.25, 0.9 * k, 0.1); this.sockets.L.position.set(0.25, 0.9 * k, 0.1); this.sockets.back.position.set(0, 1.3 * k, -0.2);
      this.rank = LEADS.has(this.who) ? 0 : GENERIC.has(this.who) || Array.isArray(cast?.cast[this.who]?.[a.look]) ? 2 : 1;
      this.seed = a.seed ?? a.uid ?? 1; this.U = figureUniforms(); this.bodyU = { ...this.U, ppSkin: { value: new THREE.Color(1, 1, 1) }, ppTint1: { value: new THREE.Color(1, 1, 1) }, ppTint2: { value: new THREE.Color(1, 1, 1) } }; this.items = {}; this.acc = 0; this.flash = 0; this.flashOn = false; this.lod = 0; this.gen = 0;
      this.face = new Face(this.seed);
      live.add(this); this.wear(a.look);
    }
    socket(n) { return this.sockets[n] || this.root; }
    attach(n, obj) {
      const u = obj.userData || {};
      if (u.grip && HOLDS[u.item || obj.name.slice(6)]?.grip !== u.grip) {
        const id = u.item || obj.name.replace(/^item:/, '') || this.a.hands?.[n];
        if (id) { const b = new THREE.Box3().setFromObject(obj); learnGrip(id, u.grip, u.radius, b.isEmpty() ? null : [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]); }
      }
      this.socket(n).add(obj); this.items[n] = obj;
    }
    wear(look) {
      this.look = look; const gen = ++this.gen;
      const go = () => {
        if (gen !== this.gen || this.dead) return;
        const taken = new Set(); for (const f of live) if (f !== this && f.pick) taken.add(f.pick);
        const e = { ...resolve(cast, this.who, look, this.seed, { voice: voiceOf(this.a), taken }), ...this.a.data?.wear }; this.pick = e.h;
        const h = part('h', e.h), b = part('b', e.b);
        const done = () => { if (gen !== this.gen || this.dead) return; this.assemble(e, h, b); };
        if (h.val && b.val) done(); else return track(Promise.all([h.p, b.p]).then(done)).catch(() => {});
      };
      this.ready = cast ? go() : boot().then(go).catch(err => console.warn('people:', err.message || err));
    }
    clear() {
      if (!this.body) return;
      for (const n in this.sockets) this.root.add(this.sockets[n]);
      this.fibres?.follow?.tex.dispose(); this.fibres = null;
      for (const m of this.meshes) { m.material.dispose(); m.customDepthMaterial?.dispose(); if (m.geometry.userData.morph) { for (const k in m.geometry.attributes) if (k !== 'position') m.geometry.deleteAttribute(k); m.geometry.setIndex(null); m.geometry.dispose(); } }
      this.dropGear();
      this.skel.dispose(); this.group.removeFromParent();
      for (const e of this.parts) { e.refs--; e.used = ++clock; }
      this.body = null;
    }
    assemble(e, h, b) {
      this.clear();
      this.entry = e; this.parts = [h, b]; h.refs++; b.refs++;
      const H = (this.head = h.val), Bd = (this.body = b.val), J = Float32Array.from(Bd.pk.J), fit = H.pk.fit;
      // eyes belong to the head
      J.set(fit.eye, B.eyeL * 3); J.set([-fit.eye[0], fit.eye[1], fit.eye[2]], B.eyeR * 3);
      if (fit.joint) { J.set(fit.joint, B.head * 3); J.set([0, fit.skull[1], fit.skull[2] - 0.05], B.hair * 3); }
      const F = (this.F = new Frame(J, Bd.pk.h, Bd.pk.fit, fit));
      const { bones, skel } = skeleton(J, BONES); this.bones = bones; this.skel = skel;
      this.group = new THREE.Group(); this.group.add(bones[0]); this.root.add(this.group);
      if (e.scale) this.group.scale.setScalar(e.scale);
      const U = this.U;
      this.bodyU.ppTint1.value.set(e.t1 || '#808080'); this.bodyU.ppTint2.value.set(e.t2 || '#808080');
      U.ppSkin.value.setRGB(1, 1, 1);
      if (Bd.pk.tone) { const a = srgb(H.pk.tone), c = srgb(Bd.pk.tone); this.bodyU.ppSkin.value.setRGB(a.r / c.r, a.g / c.g, a.b / c.b); }
      const gap = H.pk.gap; if (gap) { U.ppGap.value.set(gap[0], gap[1], gap[2], gap[3]); U.ppGapH.value = gap[4]; }
      if (e.hc) U.ppHair.value.set(e.hc); else U.ppHair.value.copy(srgb(H.pk.hair));
      U.ppBeard.value.copy(e.hc && !e.keepBeard ? U.ppHair.value : srgb(H.pk.beard));
      U.ppEye.value.set(fit.eye[0], fit.eye[1], fit.eye[2], fit.eyeR);
      this.meshes = []; this.morphs = []; this.soft = null; this.hairMesh = null; this.headMesh = null; this.gearKey = null;
      const add = (src, m) => {
        const real = !!src.pk.real, g = geometry(m, true), mat = m.alpha ? shading.hair(src.hair || hairTex, U, real) : real ? shading.face(src.map, src.nrm, src.cav, U) : shading.body(src.map, src.nrm, src === Bd ? this.bodyU : U);
        const s = skinned(g, mat, skel); s.userData.src = m; cheapShadow(s, m, R.camera); this.group.add(s); this.meshes.push(s);
        if (g.userData.morph) this.morphs.push({ g, map: m.shapes.list.map(x => SH[x.name] ?? 0) });
        return s;
      };
      for (const m of Bd.meshes) add(Bd, m);
      for (const m of H.meshes) {
        const s = add(H, m);
        if (m.alpha) { this.hairMesh = s; s.customDepthMaterial = hairDepth(H.hair || hairTex); if (FEEL.softHairM[level()] > 0) { const sm = skinned(s.geometry, shading.hairSoft(H.hair || hairTex, U, !!H.pk.real), skel); sm.castShadow = false; sm.renderOrder = 2; sm.userData.soft = true; sm.userData.skip = true; cheapShadow(sm, {}, R.camera); this.group.add(sm); this.meshes.push(sm); this.soft = sm; } }
        else if (!this.headMesh) { this.headMesh = s; this.face.bind(m.shapes ? m.shapes.list.map(x => x.name) : [], H.pk.gape || (m.gape ||= measureMouth(m.attrs.ppM.array, m.shapes, fit)), !!H.pk.real); }
      }
      this.real3 = !!H.pk.real; this.fibres = null;
      if (H.fib && this.hairMesh?.userData.src.under) {
        const F = H.fib, bind = bindFibres(F, H.meshes[0]), follow = bind ? follower(F, bind) : null;
        const FU = { ...U, ppFib: { value: new THREE.Vector4(F.maxW, 0.001, 1, FEEL.strandMinPx) }, ppMove: { value: follow?.tex || null } };
        const g = fibreGeometry(F), m = skinned(g, shading.fibres(FU, !!follow), skel);
        m.castShadow = false; m.userData.U = FU; m.userData.fibre = true; m.visible = false;
        // mirrors see the cards instead
        m.onBeforeRender = (r, s, cam) => {
          if (R.camera && cam !== R.camera) { g.setDrawRange(0, 0); return; }
          g.setDrawRange(0, m.userData.n ?? F.count);
          const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(_p).y; FU.ppFib.value.y = 2 / (cam.projectionMatrix.elements[5] * Math.max(h, 1));
        };
        this.group.add(m); this.meshes.push(m); this.fibres = { m, F, follow, on: false };
      }
      if (fit.lid) U.ppLid.value.fromArray(fit.lid); U.ppAim.value = fit.iris || 0; U.ppIrisR.value = fit.irisR || 0.4;
      const wc = H.pk.wear; U.ppWear.value.set(wc?.[0] || 0, wc?.[1] || 0, wc?.[2] || 0, wc?.[3] || 0);
      this.lod = 0; this.casts = true; this.round = -1; this.groomed = !!H.pk.groom; U.ppCut.value.set(0.42, this.groomed ? 1 : 0, 0, 0);
      // sockets ride the bones
      const pin = (n, bone, x, y, z) => { const s = this.sockets[n]; bones[bone].add(s); s.position.set(x - J[bone * 3], y - J[bone * 3 + 1], z - J[bone * 3 + 2]); s.quaternion.identity(); };
      for (const S of SIDE) { const s = this.sockets[S.s]; bones[S.hand].add(s); s.position.set(S.sg * F.palm, -0.03 * F.k, 0); }
      pin('head', B.head, 0, fit.eye[1], fit.skull[2]);
      this.anim = null; this.exact = false; bones[B.upperChest].add(this.sockets.chest); this.fitChest(false);
      pin('back', B.upperChest, 0, J[B.upperChest * 3 + 1] - 0.1, -F.back - 0.05); this.sockets.back.rotation.y = Math.PI;
      const old = this.anim;
      this.anim = new Animator(lib, F, { who: this.who, fem: e.f ?? this.def.build === 'f', build: this.def.build, seed: this.seed, glasses: !!e.glasses, manner: e.manner });
      this.anim.chestAt = this.chestAt; this.anim.detail = level();
      if (Bd.meshes[0]) F.lap = lapDepth(Bd.meshes[0], F);
      this.anim.around = {
        table: (a, seat, keys) => {
          const live = this.root.parent, room = R.root && R.root !== live ? R.root : null;
          if (!live || !a.pos) return undefined;
          return findTable(room ? [room, live] : null, this.ctx?.g?.world || a.g?.world, a.pos, a.heading || 0, seat, keys);
        },
        wheel: a => (a.ride && !a.ride.socket ? findWheel(this.root.parent, a.ride.host, a.pos, a.heading || 0) : null),
      };
      if (old) { this.anim.t = old.t; }
      const rest = this.anim.m.rest; this.face.rest = rest ? Float32Array.from(SHAPES, n => rest[n] || 0) : null;
      this.marks = { ...(e.marks || {}) };
      R.rim?.(this.group);
      this.update(0, this.a, this.ctx || {});
      evict(FEEL.keepUnused[level()] + 8);
    }
    // Seats whatever is carried on the chest snugly against it.
    fitChest(exact) {
      const J = this.F.J, b = B.upperChest * 3, s = this.sockets.chest, at = (this.chestAt = chestFit(this.F, exact ? this.body.meshes[0] : null, babyFit || undefined));
      s.position.set(at[0] - J[b], at[1] - J[b + 1], at[2] - J[b + 2]); s.rotation.set(-at.tilt, 0, 0);
      this.fitted = babyFit; this.exact = exact; if (this.anim) this.anim.chestAt = at; this.gearKey = null;
    }
    dropGear() { if (this.gear) { this.gear.geometry.dispose(); this.gear.material.dispose(); this.gear.removeFromParent(); this.gear = null; } }
    // Rebuilds worn gear when what is worn changes.
    dress(a) {
      const mk = a.marks || {}, e = this.entry, M = n => (mk[n] ?? this.marks[n] ?? 0) > 0, an = this.anim;
      let shades = M('shades');
      // putting shades on or taking them off in a gesture sticks until the mark itself changes
      if (an.latch) { if (an.latch.was !== shades) an.latch = null; else shades = an.latch.on; }
      const held = this.sockets.chest.children[0];
      if (held || M('carrier')) {
        // measured once the baby has been posed
        if (held && !babyFit && (this.tries = (this.tries || 0) + 1) > 3) babyFit = measureBaby(held);
        if (!this.exact || this.fitted !== babyFit) this.fitChest(true);
      }
      const hood = M('hood'); let key = '';
      const want = this.want || (this.want = {});
      for (const g of GEAR) {
        let v = g === 'glasses' ? (e.glasses && !M('glasses_off') && !shades ? e.glasses : 0) : g === 'shades' ? (shades ? e.shades || 'wayfarer' : 0) : g === 'hood' ? hood : M(g);
        want[g] = v; if (v) key += g + v;
      }
      this.hooded = hood;
      if (key === this.gearKey) return;
      this.gearKey = key; this.dropGear();
      if (!key) return;
      const g = buildGear(this.F, want, this.chestAt, this.body.meshes[0]); if (!g) return;
      const P = palette(); this.gear = skinned(g, shading.body(P.map, P.nrm, this.U), this.skel); this.bulky = !!(want.carrier || want.satchel || want.hood); this.gear.castShadow = this.casts && this.lod !== 1 && this.bulky; this.group.add(this.gear);
    }
    reset() { this.anim?.reset(); this.face.snap = true; }

    update(dt, a, ctx = {}) {
      this.a = a; this.ctx = ctx;
      if (!this.body) return;
      const an = this.anim, lv = level();
      // distance decides detail
      let dist = 5, seen = true;
      const cam = ctx.camera;
      if (cam) { share(this, cam, ctx.g, ctx.subject?.actor); dist = this.dist; seen = this.seen; }
      else { this.wantFar = 0; this.wantCast = true; this.wantSoft = true; }
      const far = this.wantFar, casts = this.wantCast;
      // fitted heads keep their finest level for close views on the upper tiers
      const lvl = far || (this.real3 && (cam ? !this.wantFine : dist > FEEL.fineM[lv] * (this.lod === 2 ? 0.9 : 1.1)) ? 2 : 0);
      // real strands replace most cards on the nearest leads
      const fb = this.fibres, strands = !!fb && !lvl && seen && !this.hooded && (cam ? !!this.wantStrands : true);
      if (lvl !== this.lod || (fb && strands !== fb.on)) {
        this.lod = lvl; for (const m of this.meshes) { const s = m.userData.src; if (s?.far) setLevel(m.geometry, s, strands && m === this.hairMesh ? 3 : lvl); }
        if (fb) fb.on = strands;
      }
      if (strands) thinFibres(fb.m, fb.F, 1 - (1 - FEEL.strandLeast) * clamp((dist - FEEL.strandFullM) / Math.max(0.1, FEEL.strandM[lv] - FEEL.strandFullM), 0, 1));
      const vis = seen || casts;
      this.casts = casts;
      for (const m of this.meshes) { if (m.userData.fibre) { m.visible = strands; continue; } m.visible = vis; if (!m.userData.soft) { m.castShadow = casts; m.userData.unseen = !seen; } }
      if (this.headMesh) this.headMesh.userData.fine = !far && dist < FEEL.alwaysFullM && (this.real3 ? 2 : true); // close-ups keep exact self-shadowing on the face
      if (this.real3) for (const m of this.meshes) if (m.userData.src) m.userData.cheap = this.framed === false;
      if (this.soft) {
        this.soft.visible = seen && this.wantSoft && !this.hooded;
        // with the blended pass on, only the dense core is drawn solid
        this.U.ppCut.value.x = this.soft.visible && this.groomed ? 0.62 : 0.42;
      }
      if (this.hairMesh && (this.hooded || dist > FEEL.hairM[lv])) this.hairMesh.visible = false;
      if (this.gear) { this.gear.visible = seen && dist < FEEL.gearM[lv]; this.gear.castShadow = casts && !far && this.bulky; }
      this.acc += dt;
      if (!an.snap && dt > 0) {
        if (!seen && dist > 6 && this.acc < 0.25) return;
        if (dist > FEEL.farAnimM[lv] && this.acc < 1 / 15) return;
      }
      dt = this.acc; this.acc = 0;
      an.near = dist < 8; an.energy = this.face.energy; an.perform = this.face;
      an.update(dt, a, ctx);
      this.dress(a);
      if (this.hooded) { if (this.hairMesh) this.hairMesh.visible = false; if (this.soft) this.soft.visible = false; }

      // face
      const mk = a.marks || {}, M = n => mk[n] ?? this.marks[n] ?? 0;
      if (dist < FEEL.faceM[lv] || (an.snap)) {
        const f = this.face, more = this.more || (this.more = { yaw: 0, heard: null }), H = ctx.line;
        more.yaw = an.eyeYaw; more.dist = an.eyeOn ? an.eyeDist : 0; more.heard = null;
        if (H && H !== a.line && H.body && a.pos && H.body.pos && Math.hypot(H.body.pos[0] - a.pos[0], H.body.pos[2] - a.pos[2]) < FEEL.noticeM) more.heard = H;
        const w = f.update(dt, a.face, a.faceW, an.face, an.faceW, a.mouth, a.line, an.eyePitch, more);
        for (const m of this.morphs) morph(m.g, w, m.map);
        if (strands && fb.follow) fb.follow.update(this.headMesh.geometry);
        an.eyes(f.dx, f.dy);
        if (this.real3) {
          const F = f.fold, U = this.U;
          U.ppGaze.value.set(an.eyeYaw + f.dx, an.eyePitch + f.dy, w[SH.blink], w[SH.wide] * 0.12 - w[SH.squint] * 0.06 - w[SH.lookDown] * 0.15 + w[SH.lookUp] * 0.08);
          U.ppFold.value.set(F[0], F[1], F[2], F[6]); U.ppFold2.value.set(F[3], F[4], F[5], 0);
        }
      } else an.eyes(0, 0);

      // marks drawn in the shader
      const U = this.U;
      U.ppMark.value.set(M('sweat'), M('dirt'), M('sunburn'), M('bruise'));
      const fl = M('flash');
      if (fl && !this.flashOn) this.flash = 1; this.flashOn = !!fl;
      this.flash = Math.max(0, this.flash - dt / FEEL.flashSec);
      U.ppMark2.value.set(this.flash * (fl || 1) * (R.settings?.flash ?? 1), M('tooth') ? 1 : 0, 0, 0);
      U.ppSway.value.set(an.sway[0], an.sway[1], an.sway[2], an.t);

      // bones
      const r = an.rig, bs = this.bones;
      bs[0].position.set(r.wp[0], r.wp[1], r.wp[2]);
      for (let i = 0; i < NB; i++) bs[i].quaternion.fromArray(r.q, i * 4);
      for (let s = 0; s < 2; s++) { const id = a.hands?.[SIDE[s].s]; if (id) this.orient(s, id); }
    }
    // Turn a held item to suit how it is gripped.
    orient(s, id) {
      const S = SIDE[s], sock = this.sockets[S.s], H = holdOf(id), sg = S.sg, F = this.F, an = this.anim, two = an.itemAt;
      if (two && two.w > 0.5 && two.s === s && H.grip !== 'hang' && (H.both || H.grip === 'flat')) { sock.position.fromArray(two.lp); sock.quaternion.fromArray(two.lq); return; }
      // hand space: fingers along sg*X, palm faces -Y, thumb toward +Z
      const o = H.off; sock.position.set(sg * (F.palm + o[0]), -0.025 * F.k - o[1], o[2]);
      if (!H.ax) { // stays upright in the world
        qinvmul(_q, 0, an.rig.wq, S.hand * 4, _i, 0); sock.quaternion.fromArray(_q);
        if (H.turn) sock.rotateY(Math.PI / 2);
        return;
      }
      const [u, f] = H.ax;
      _y.set(u[0] * sg, -u[1], u[2]).normalize(); _z.set(f[0] * sg, -f[1], f[2]); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
      sock.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
      if (H.flutter) sock.rotateX((Math.sin(an.t * 2.3) * 0.03 + Math.sin(an.t * 5.1) * 0.012 + an.sway[2] * 3) * H.flutter);
      if (H.shift) sock.position.add(_v.fromArray(H.shift).applyQuaternion(sock.quaternion));
    }
    dispose() { this.dead = true; this.clear(); live.delete(this); turn.delete(this); this.root.removeFromParent(); }
  }

  return {
    // ids like 'phil:rough'. Resolves when they can be created without delay.
    async load(ids = [], clips = []) {
      try { await boot(); } catch (e) { console.warn('people:', e.message || e); return; }
      const want = [];
      for (const id of ids) for (const [k, n] of wanted(cast, id, level() < 2 ? 2 : 4)) want.push(part(k, n).p.catch(() => {}));
      await Promise.all(want);
    },
    create,
    crowd,
    trim() { evict(0); if (kit && !crowds.size) { const k = kit; kit = null; k.then(v => { v.map.dispose(); forget('crowd.webp'); }).catch(() => {}); } },
    // Settles once everything asked for so far has arrived.
    async ready() { if (core) await core.catch(() => {}); await Promise.all([...store.values()].map(e => e.p.catch(() => {}))); await Promise.all([...live, ...crowds].map(f => f.ready)); },
    feel: FEEL,
  };
}
const _p = new THREE.Vector2(), _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _q = new Float32Array(4), _i = new Float32Array([0, 0, 0, 1]);
