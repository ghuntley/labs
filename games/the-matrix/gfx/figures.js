// Cheaper characters in shadow maps and planar reflections on the tiers phones use.
// The main view is never touched. Everything here only takes away: a mesh somebody else stopped
// from casting or hid stays that way, and no part is drawn finer than its owner chose.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const TAG = Symbol('mxFig');
const STOCK_AFTER = THREE.Object3D.prototype.onAfterShadow;
const _v = new THREE.Vector3(), _s = new THREE.Sphere(), _box = new THREE.Box3(), _b = new THREE.Box3(), _m = new THREE.Matrix4(), _rel = new THREE.Matrix4();

// ---------------------------------------------------------------- levels of detail
// The levels a geometry carries: one index buffer with a range per level, or one buffer each.
export function levelsOf(geo, part) {
  const L = part?.L || geo.userData?.part?.L;
  if (L?.index && Array.isArray(L.range) && L.range.length) return { L, idx: null, n: L.range.length };
  const idx = part?.idx;
  if (Array.isArray(idx) && idx.length && idx.every(i => i?.isBufferAttribute)) return { L: null, idx, n: idx.length };
  return null;
}
const sizeAt = (lv, i) => (lv.L ? lv.L.range[i][1] : lv.idx[i].count);

// Which level the geometry shows now, or -1 when somebody changed it in a way we do not know.
export function levelNow(geo, lv) {
  const d = geo.drawRange;
  if (lv.L) {
    if (geo.index !== lv.L.index) return -1;
    for (let i = 0; i < lv.n; i++) { const r = lv.L.range[i]; if (r[0] === d.start && r[1] === d.count) return i; }
    return -1;
  }
  return d.start === 0 && d.count >= (geo.index?.count ?? 0) ? lv.idx.indexOf(geo.index) : -1;
}
// The level to draw: never finer than `now`, and never an empty one.
export function coarser(lv, now, want) {
  for (let i = Math.min(want, lv.n - 1); i > now; i--) { const s = sizeAt(lv, i); if (s > 0 && s < sizeAt(lv, now)) return i; }
  return now;
}

// ---------------------------------------------------------------- choices
// Levels for one figure in one shadow map. f: {dist, seen, lead}. texel: metres per texel.
// Returns [body, head]; 0 keeps what the main view shows.
export function shadowLevels(f, texel, out = [0, 0]) {
  const T = TUNE;
  let body, head;
  if (!f.seen) body = head = 2; // only the outline on the ground can show
  else if (f.dist < T.figCloseM) { body = 1; head = 0; }
  else if (f.dist < (f.lead ? T.figMidM : T.figMidExtraM)) { body = 1; head = 1; }
  else body = head = 2;
  if (texel > T.figCoarseTexelM) body = head = 2;
  else if (texel > T.figFineTexelM) head = Math.max(head, 1);
  out[0] = body; out[1] = head;
  return out;
}

// Levels for one figure in a reflection. `mirror` is a clear upright mirror; floors blur.
export function mirrorLevels(f, mirror, out = [0, 0]) {
  const T = TUNE;
  if (mirror) { out[0] = out[1] = f.dist < T.figMirrorNearM ? 1 : 2; }
  else { out[0] = f.lead && f.dist < T.figFloorNearM ? 1 : 2; out[1] = 2; }
  return out;
}

// Whether a small part is left out of a reflection.
export function skipInMirror(kind, f, mirror) {
  const near = mirror && f.dist < TUNE.figMirrorNearM;
  switch (kind) {
    case 'lash': case 'fuzz': return true;
    case 'mouth': case 'eyes': return !near;
    case 'frame': return !near;
    case 'lens': return !(near || (f.lead && f.dist < (mirror ? TUNE.figMirrorNearM * 2 : TUNE.figFloorNearM)));
    default: return false;
  }
}

// Choose which extras keep their shadows. list: [{extra, casts, dist, seen, alive, was}].
// Sets `cast` on each. Returns how many lost theirs.
export function limitCasters(list, detail = 2) {
  const T = TUNE, low = detail < 2;
  let total = 0; for (const f of list) { f.cast = true; if (f.casts) total++; }
  if (total <= (low ? T.figCrowdLow : T.figCrowd)) return 0;
  const near = low ? T.figKeepNearLowM : T.figKeepNearM, most = low ? T.figFarCastersLow : T.figFarCasters, far = low ? T.figFarLowM : T.figFarM;
  const rest = [];
  for (const f of list) {
    if (!f.casts || !f.extra) continue;
    const d = f.dist * (f.was ? 0.85 : 1);
    if (d < near) continue;
    f.rank = d + (f.seen ? 0 : 6) + (f.alive ? 0 : 4); f.reach = d;
    rest.push(f);
  }
  rest.sort((a, b) => a.rank - b.rank);
  let lost = 0;
  rest.forEach((f, i) => { if (i >= most || f.reach > far) { f.cast = false; lost++; } });
  return lost;
}

function kindOf(m) {
  const n = m.name || '', k = m.material?.userData?.kind;
  if (n === 'head' || k === 'skin') return 'head';
  if (n === 'hair2') return 'fuzz';
  if (n === 'hair' || k === 'hair') return 'hair';
  if (n === 'eyes' || k === 'eye') return 'eyes';
  if (n === 'mouth' || k === 'mouth') return 'mouth';
  if (n === 'lashes' || k === 'lash') return 'lash';
  if (k === 'lens' || n === 'glassesLens') return 'lens';
  if (m.userData?.glasses || n === 'glassesFrame') return 'frame';
  return 'body';
}
const SMALL = new Set(['eyes', 'mouth', 'lash', 'fuzz', 'frame', 'lens']);

function isExtra(a, fig, g) {
  if (!a) return false;
  if (a === g?.player || fig.hero || fig.rec?.hero || fig.rec?.lead) return false;
  if (a.team === 'hero' || a.team === 'peer' || g?.remotes?.get?.(a.id) === a) return false;
  const d = a.data || {}, c = a.f;
  if (d.keep || d.boss || c?.hero || c?.arch?.boss || c?.arch?.role === 'boss' || c?.arch?.role === 'duelist' || c?.arch?.role === 'agent') return false;
  return true;
}

function radiusOf(o) {
  _box.makeEmpty();
  o.updateWorldMatrix(true, true);
  _m.copy(o.matrixWorld).invert();
  o.traverse(c => { if (!c.isMesh || !c.geometry) return; if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); _box.union(_b.copy(c.geometry.boundingBox).applyMatrix4(_rel.multiplyMatrices(_m, c.matrixWorld))); });
  return _box.isEmpty() ? -1 : _box.getSize(_v).length() * 0.5;
}

// ---------------------------------------------------------------- per frame
// hook(fn) routes draws through fn until hook(null).
export function createFigures(R, hook) {
  const known = new WeakMap(), list = [], frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  const undoVis = [], undoCut = [], lv = [0, 0];
  let on = false, active = false, managed = false, frame = 0;

  const F = {
    info: { figures: 0, dropped: 0, managed: false },
    get on() { return on; },
    env: null,
  };

  // Levels change per draw, after any hook the owner put on the mesh or the scene.
  function draw(next, self, camera, scene, geometry, material, object, group) {
    const t = object[TAG];
    if (t === undefined || t.geo !== geometry || group || t.f.own || t.f.frame !== frame) return next.call(self, camera, scene, geometry, material, object, group);
    const L = t.lv, now = levelNow(geometry, L), to = now < 0 ? now : coarser(L, now, t.head ? t.f.headLv : t.f.bodyLv);
    if (to === now) return next.call(self, camera, scene, geometry, material, object, group);
    const d = geometry.drawRange, index = geometry.index, start = d.start, count = d.count;
    if (L.L) { d.start = L.L.range[to][0]; d.count = L.L.range[to][1]; }
    else geometry.index = L.idx[to];
    try { return next.call(self, camera, scene, geometry, material, object, group); }
    finally { geometry.index = index; d.start = start; d.count = count; }
  }
  const begin = () => { active = true; hook(draw); };
  const hide = o => { if (o.visible) { o.visible = false; undoVis.push(o); } };
  const show = o => { if (!o.visible) { o.visible = true; undoVis.push(o); } };
  F.suspend = () => {
    if (!active) return null;
    const vis = undoVis.slice(), cuts = undoCut.slice(), lvls = list.map(f => [f.bodyLv, f.headLv]);
    end();
    return () => {
      begin();
      for (const o of vis) { o.visible = !o.visible; undoVis.push(o); }
      for (let i = 0; i < cuts.length; i += 2) { undoCut.push(cuts[i], cuts[i + 1]); cuts[i].w = 0.42; }
      list.forEach((f, i) => { f.bodyLv = lvls[i][0]; f.headLv = lvls[i][1]; });
    };
  };
  function end() {
    active = false;
    hook(null);
    for (let i = undoVis.length - 1; i >= 0; i--) undoVis[i].visible = !undoVis[i].visible;
    for (let i = 0; i < undoCut.length; i += 2) undoCut[i].w = undoCut[i + 1];
    undoVis.length = undoCut.length = 0;
  }
  F.end = end;

  function track(fig, a, g) {
    let f = known.get(fig);
    if (!f) {
      f = { fig, root: fig.root, parts: [], props: new Map(), n: -1, own: false, bodyLv: 0, headLv: 0, frame: 0, was: true, cast: true, pos: new THREE.Vector3(), face: new THREE.Vector3(), h: fig.height || 1.8 };
      known.set(fig, f);
    }
    const meshes = fig.meshes || fig.root.children;
    if (f.n !== meshes.length) {
      f.n = meshes.length; f.parts = [];
      const src = new Map();
      if (fig.headPart?.geo) src.set(fig.headPart.geo, { ...fig.headPart, head: true });
      if (fig.mouthPart?.geo) src.set(fig.mouthPart.geo, { ...fig.mouthPart, head: true });
      for (const l of fig.lods || []) if (l?.geo) src.set(l.geo, l);
      for (const m of meshes) {
        if (!m.isMesh || !m.geometry) continue;
        const kind = kindOf(m), s = src.get(m.geometry), levels = levelsOf(m.geometry, s);
        const p = { m, geo: m.geometry, kind, lv: levels, f, head: s ? !!s.head : kind === 'head' || kind === 'hair' || kind === 'fuzz', cut: s?.cut || null };
        f.parts.push(p);
        if (levels) m[TAG] = p;
      }
    }
    f.own = false;
    for (const p of f.parts) if (p.lv && p.m.onAfterShadow && p.m.onAfterShadow !== STOCK_AFTER) { f.own = true; break; }
    f.extra = isExtra(a, fig, g); f.lead = !f.extra;
    return f;
  }

  // Things carried in sockets.
  function props(f, held) {
    const out = f.carried ||= []; out.length = 0;
    const add = (o, worn) => {
      let p = f.props.get(o);
      if (!p || p.r < 0 || (p.pending && o.userData?.state?.parts && Object.keys(o.userData.state.parts).length)) {
        const S = o.userData?.state;
        p = { o, worn, r: radiusOf(o), S: S?.parts ? S : null, pending: !!S?.parts && !Object.keys(S.parts).length };
        f.props.set(o, p);
      }
      out.push(p);
    };
    const sockets = f.fig.sockets;
    if (sockets) { for (const k in sockets) { const c = sockets[k].children; for (let i = 0; i < c.length; i++) add(c[i], k === 'head' || k === 'chest' || k === 'back'); } }
    else if (held) for (const k in held) if (held[k]?.obj) add(held[k].obj, false);
    if (f.props.size > out.length + 4) for (const o of f.props.keys()) if (!o.parent) f.props.delete(o);
    return out;
  }
  // Combat's weapons carry a one-piece stand-in.
  function plain(p, shadow) {
    const S = p.S, P = S?.parts; if (!P?.lod || S.low || P.lod.visible) return;
    if (shadow) { let casts = false; P.lod.traverse(m => { if (m.isMesh && m.castShadow) casts = true; }); if (!casts) return; }
    for (const k in P) if (k !== 'glow') { if (k === 'lod') show(P[k]); else hide(P[k]); }
  }

  F.update = (figs, g, camera, cut, idle) => {
    list.length = 0; managed = false; frame++;
    const env = F.env || {};
    on = !idle && !!R.q.leanFigures && !R.debug?.nofig && env.leanFigures !== false;
    F.info.figures = F.info.dropped = 0; F.info.managed = false;
    if (!on) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const lens = Math.min(1.6, Math.max(0.3, Math.tan(((camera.fov || 50) * Math.PI) / 360) / 0.466));
    const take = (a, fig, held) => {
      const root = fig?.root; if (!root?.visible || !root.parent || fig.disposed) return;
      if (root.userData.keepDetail) return;
      const f = track(fig, a, g);
      root.updateWorldMatrix(true, false);
      const e = root.matrixWorld.elements; f.pos.set(e[12], e[13] + f.h * 0.5, e[14]);
      const hb = fig.bones?.head;
      if (hb) { hb.getWorldPosition(f.face); f.pos.lerp(f.face, 0.3); } else f.face.set(e[12], e[13] + f.h * 0.9, e[14]);
      f.raw = f.face.distanceTo(camera.position); f.dist = f.raw * lens;
      _s.center.copy(f.pos); _s.radius = f.h * 0.75; f.seen = frustum.intersectsSphere(_s);
      f.alive = a?.alive !== false;
      f.casts = false; for (const p of f.parts) if (p.m.castShadow && p.m.visible) { f.casts = true; break; }
      // acts/rescue/view/budget.js and acts/finale/view/lod.js choose casters themselves
      if (f.own || root.userData.finCast !== undefined || root.userData.ownShadows) managed = true;
      f.held = held; f.listed = false; f.frame = frame; f.bodyLv = f.headLv = 0;
      if (cut) f.was = true;
      list.push(f);
    };
    if (figs && typeof figs[Symbol.iterator] === 'function') for (const [a, e] of figs) take(a, e?.fig || e, e?.held);
    else for (const c of R.scene.children) if (c.visible && c.name.startsWith('fig:')) take(null, stand(c), null);
    F.info.figures = list.length; F.info.managed = managed;
    if (managed || env.figureShadows === false) for (const f of list) f.cast = true;
    else F.info.dropped = limitCasters(list, R.q.detail);
    for (const f of list) f.was = f.cast;
  };
  const stands = new WeakMap();
  const stand = root => { let s = stands.get(root); if (!s) stands.set(root, (s = { root, meshes: root.children, height: 1.8 })); return s; };
  const carried = f => (f.listed ? f.carried : ((f.listed = true), props(f, f.held)));

  // Around the drawing of one shadow tile: {texel} for the sun, a spot `light` otherwise.
  F.shadow = t => {
    if (!on || !list.length) return false;
    begin();
    const spot = t.light?.isSpotLight ? t.light : null;
    for (const f of list) {
      if (!f.casts || f.own) continue;
      if (!f.cast) { hide(f.root); continue; }
      let texel = t.texel || 0.02;
      if (spot) {
        const d = spot.position.distanceTo(f.pos);
        if (spot.distance > 0 && d - f.h > spot.distance) { hide(f.root); continue; } // out of the lamp's reach
        texel = (2 * Math.max(d, 0.3) * Math.tan(Math.min(spot.angle, 1.5))) / t.rect[2];
      }
      shadowLevels(f, texel, lv); f.bodyLv = lv[0]; f.headLv = lv[1];
      const close = f.seen && f.dist < TUNE.figCloseM;
      if (close && f.bodyLv < 2) continue;
      for (const p of carried(f)) {
        if (p.o.userData.keepDetail) continue;
        if (f.bodyLv >= 2 && !p.worn && p.r >= 0 && p.r < TUNE.figPropShadowM * (f.seen ? 1 : 2)) hide(p.o);
        else plain(p, true);
      }
    }
    return true;
  };

  // Around the mirrored pass. mirror: a clear mirror rather than a glossy floor.
  F.mirror = (cam, mirror) => {
    if (!on || !list.length) return false;
    begin();
    for (const f of list) {
      if (f.own) continue;
      const d = f.face.distanceTo(cam.position) * (f.raw > 0 ? f.dist / f.raw : 1);
      const g = { dist: d, lead: f.lead };
      mirrorLevels(g, mirror, lv); f.bodyLv = lv[0]; f.headLv = lv[1];
      for (const p of f.parts) {
        const keep = p.m.userData.noReflect === false;
        if (SMALL.has(p.kind)) { if (!keep && skipInMirror(p.kind, g, mirror)) hide(p.m); continue; }
        // coarser hair needs the lower alpha cutoff the cast pairs it with
        if (p.cut && f.headLv > 0 && p.cut.w > 0.42) { undoCut.push(p.cut, p.cut.w); p.cut.w = 0.42; }
      }
      for (const p of carried(f)) {
        const u = p.o.userData; if (u.noReflect === false || u.keepDetail) continue;
        const lim = mirror ? TUNE.figPropMirrorM : TUNE.figPropFloorM * (f.lead && d < TUNE.figFloorNearM ? 0.6 : 1);
        if (p.r >= 0 && p.r < lim) hide(p.o); else plain(p, false);
      }
    }
    return true;
  };
  // Let go of the figures once the frame is drawn.
  F.done = () => { if (active) end(); list.length = 0; on = false; };
  F.list = list;
  return F;
}
