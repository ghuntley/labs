// Keeps a crowded hall affordable. Characters, their weapons and the floor's mirror image each get a
// fixed allowance of detail: tight on the medium tier and below, where phones play, generous on `high`.
import { THREE } from './kit.js';
import { TUNE as T } from '../tuning.js';

// Allowances per tier. Distances are metres as seen through a 50 degree lens.
export function allowance(q) {
  if (q.detail > 3) return null;
  if (q.detail === 3) return { high: true, heroFullM: 99, heroFullCineM: 99, heroFarM: 99, nearM: 18, near: 6, nearCineM: 30, nearCine: 10, fullM: T.crowdHighFullM,
    bodies: 14, gunM: 18, gunCineM: 30, mirror: 8, mirrorM: 26, casters: 8 };
  if (q.detail === 2) return { heroFullM: T.crowdHeroFullM, heroFullCineM: T.crowdHeroCineM, heroFarM: 14, nearM: T.crowdNearM, near: T.crowdNearCount, nearCineM: 12, nearCine: 4,
    bodies: T.crowdBodies, gunM: T.crowdGunM, gunCineM: 8, mirror: 6, mirrorM: 22, casters: 6 };
  return { heroFullM: 0, heroFullCineM: 6, heroFarM: 10, nearM: 4, near: 1, nearCineM: 7, nearCine: 2, bodies: q.detail > 0 ? 4 : 2, gunM: 0, gunCineM: 5, mirror: 0, mirrorM: 0, casters: 4 };
}

// Choose detail for everyone in the hall. list: [{ hero, alive, dist, seen, floor, was, age }]
// Returns the same entries with lod (null leaves a hero to the cast's own choice), show, gun, cast and mirror.
export function plan(list, A, cine) {
  const stick = e => e.dist * (e.was ? 0.85 : 1) + (e.seen ? 0 : 30);
  const order = list.filter(e => !e.hero && e.alive).sort((a, b) => stick(a) - stick(b));
  const reach = cine ? A.nearCineM : A.nearM, slots = cine ? A.nearCine : A.near;
  order.forEach((e, i) => {
    const close = i < slots && e.dist * (e.was ? 0.85 : 1) < reach;
    e.lod = Math.max(e.floor, close ? 1 : 2); e.show = true; e.gun = close && e.dist < (cine ? A.gunCineM : A.gunM);
    if (A.high && close && e.dist < A.fullM * (cine ? 2 : 1)) e.lod = null;
  });
  // The fallen: those still going down always show, then the nearest in view.
  const dead = list.filter(e => !e.hero && !e.alive).sort((a, b) => (a.age < 1.5 ? -100 : 0) + stick(a) - ((b.age < 1.5 ? -100 : 0) + stick(b)));
  dead.forEach((e, i) => { e.lod = A.high && e.dist < 8 ? 1 : 2; e.show = i < A.bodies || e.age < 1.5; e.gun = false; });
  for (const e of list) if (e.hero) {
    const full = (cine ? A.heroFullCineM : A.heroFullM) * (e.full ? 1.15 : 1);
    e.full = e.dist < full;
    e.lod = e.full ? null : Math.max(e.floor, e.dist > A.heroFarM * (e.was === 2 ? 0.9 : 1) ? 2 : 1);
    e.show = true; e.gun = e.full || e.dist < (cine ? A.gunCineM : e.lead ? A.gunM : A.gunM * 0.6);
  }
  const up = list.filter(e => e.alive).sort((a, b) => (b.hero - a.hero) || a.dist - b.dist);
  for (const e of list) e.cast = e.mirror = false;
  up.filter(e => e.lit !== false).slice(0, A.casters).forEach(e => { e.cast = true; });
  up.filter(e => e.seen && e.dist < A.mirrorM).slice(0, A.mirror).forEach(e => { e.mirror = true; });
  return list;
}

// Combat's weapon models carry a one-piece stand-in. Returns false when a model has none.
function plainGun(obj, plain) {
  const S = obj?.userData?.state, P = S?.parts;
  if (!P?.lod) return false;
  if (S.low !== plain) { S.low = plain; for (const k in P) if (k !== 'glow') P[k].visible = (k === 'lod') === plain; }
  return true;
}
const noShadow = o => o?.traverse(m => { if (m.isMesh) m.castShadow = false; });
// three.js calls these around every draw of the scene, the mirrored one included.
const hooked = new WeakMap();
function mirrorHooks(scene) {
  let set = hooked.get(scene); if (set) return set;
  hooked.set(scene, set = new Set());
  const b0 = scene.onBeforeRender, a0 = scene.onAfterRender;
  scene.onBeforeRender = function (r, s, cam, ...x) { b0.call(this, r, s, cam, ...x); for (const h of set) h.before(cam); };
  scene.onAfterRender = function (r, s, cam, ...x) { for (const h of set) h.after(); a0.call(this, r, s, cam, ...x); };
  return set;
}

// The renderer draws coarser bodies in shadow maps and reflections (gfx/figures.js) and leaves out
// whatever carries `userData.noReflect`. This chooses who casts and who is mirrored.
// o.lit(pos): whether a shadow from there can be seen. o.hide: objects the floor need not mirror.
// o.mirror(on): called around the mirrored pass. o.floor: height of the mirror.
export function crowd(V, root, o = {}) {
  const R = V.R, A = allowance(R.q);
  if (!A || !V.figs) return { update() {}, dispose() {} };
  const seen = new Map(), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.6);
  let list = [], t = 0, cuts = -1, count = -1, fighting = null, fx = null;
  if (A.mirror) for (const m of o.hide || []) m.userData.noReflect = true;

  // Flags on things that outlive this set or travel to another, lifted when the set leaves.
  const lent = new Map();
  const flag = (obj, key, on) => {
    let l = lent.get(obj);
    if (on) { if (!l) lent.set(obj, l = {}); if (!(key in l)) l[key] = obj.userData[key]; obj.userData[key] = true; }
    else if (l && key in l) { if (l[key] === undefined) delete obj.userData[key]; else obj.userData[key] = l[key]; delete l[key]; if (!Object.keys(l).length) lent.delete(obj); }
  };
  const unflag = () => { for (const [obj, l] of [...lent]) for (const k of Object.keys(l)) flag(obj, k, false); };

  const track = (a, f) => {
    const fig = f.fig, hero = a === V.g?.player || a.team === 'hero' || !!a.data.keep;
    const e = { a, f, fig, hero, lead: a === V.g?.player, floor: fig.fixedLod ?? fig.minLod ?? 0, home: fig.fixedLod ?? null, lod: undefined, set: undefined, was: 0, age: a.alive ? 0 : 9, show: true, cast: false, mirror: false, guns: new Set(), casters: [] };
    for (const m of fig.meshes || fig.root.children) {
      if (!m.isMesh) continue;
      if (m.castShadow) { if (m.name === 'hair') m.castShadow = false; else e.casters.push(m); }
    }
    for (const m of e.casters) m.castShadow = false;
    seen.set(fig, e); return e;
  };

  function choose(g) {
    const cam = R.camera, lens = Math.min(1.6, Math.max(0.3, Math.tan((cam.fov * Math.PI) / 360) / 0.466));
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    list = [];
    for (const [a, f] of V.figs) {
      if (!f.fig?.setLod || !a.visible) continue;
      const e = seen.get(f.fig) || track(a, f), p = f.fig.root.position;
      e.dist = p.distanceTo(cam.position) * lens;
      ball.center.set(p.x, p.y + 0.9, p.z); e.seen = frustum.intersectsSphere(ball);
      e.alive = a.alive !== false; e.lit = !o.lit || o.lit(p);
      e.was = e.hero ? e.set : e.alive ? (e.set === 1 ? 1 : 0) : (e.show ? 1 : 0);
      list.push(e);
    }
    plan(list, A, !g.combat?.enc);
    for (const e of list) {
      if (e.set !== e.lod) { e.set = e.lod; e.fig.setLod(e.lod === null ? e.home : e.lod); }
      if (e.casting !== e.cast) { e.casting = e.cast; for (const m of e.casters) m.castShadow = e.cast; }
      flag(e.fig.root, 'ownShadows', true);
      if (A.mirror) flag(e.fig.root, 'noReflect', !e.mirror);
    }
    if (seen.size > list.length + 8) { const live = new Set([...V.figs.values()].map(f => f.fig)); for (const k of seen.keys()) if (!live.has(k)) { seen.delete(k); lent.delete(k.root); } }
    // Dropped weapons lie small on the floor.
    const drops = V.combat?.root;
    if (drops) { drops.traverse(m => { if (m.isMesh) m.castShadow = false; else if (m.userData.weapon) plainGun(m, true); }); if (A.mirror) flag(drops, 'noReflect', true); }
    fx ||= R.scene.children.find(c => c.name === 'fx');
    if (fx) for (const c of fx.children) {
      if (c.castShadow) c.castShadow = false;
      if (A.mirror && !/sprites|volumes/.test(c.name)) flag(c, 'noReflect', true);
    }
  }

  // ---- the floor's mirror image
  const isMirror = cam => cam !== R.camera && cam.isPerspectiveCamera && (R.sys?.refl ? cam === R.sys.refl.cam : cam.position.y < (o.floor || 0));
  let on = false;
  // On `high` the renderer mirrors bodies in full; a polished floor needs far less.
  const lent2 = [];
  const before = cam => {
    if (on || !root.parent || !isMirror(cam)) return; on = true; o.mirror(true);
    if (A.high && !R.q.leanFigures) for (const e of list) {
      if (!e.mirror || !e.fig.lods) continue;
      const want = e.hero && e.dist < 8 ? 1 : 2;
      for (const p of [e.fig.headPart, ...e.fig.lods]) {
        const L = p?.L, g = p?.geo; if (!L?.range || g.index !== L.index) continue;
        const r = L.range[Math.min(want, L.range.length - 1)], d = g.drawRange;
        if (!r[1] || r[1] >= d.count) continue;
        lent2.push(g, d.start, d.count); g.setDrawRange(r[0], r[1]);
      }
    }
  };
  const after = () => { if (!on) return; on = false; o.mirror(false); for (let i = lent2.length - 3; i >= 0; i -= 3) lent2[i].setDrawRange(lent2[i + 1], lent2[i + 2]); lent2.length = 0; };
  const scene = R.scene, hook = A.mirror && o.mirror ? { before, after } : null;
  if (hook) mirrorHooks(scene).add(hook);
  const leave = () => { after(); unflag(); t = 0; };
  root.addEventListener('removed', leave);

  return {
    update(dt, g) {
      after();
      const fight = !!g.combat?.enc;
      let fresh = false;
      for (const e of list) { if (!e.a.alive) { if (e.alive) fresh = true; e.age += dt; } }
      if ((t -= dt) <= 0 || fresh || cuts !== g.cam.cuts || count !== V.figs.size || fight !== fighting) {
        t = 0.2; cuts = g.cam.cuts; count = V.figs.size; fighting = fight; choose(g);
      }
      for (const e of list) {
        if (!e.show) { e.fig.root.visible = false; continue; }
        // Eyes a pixel wide are not worth a draw.
        if (!e.hero && e.set === 2 && e.dist > 9 && e.fig.eyeMesh) e.fig.eyeMesh.visible = false;
        else if (e.fig.eyeMesh && !e.fig.eyeMesh.visible && !e.fig.eyeMesh.userData.hidden && !e.fig.eyeMesh.userData.fxHide) e.fig.eyeMesh.visible = true;
        for (const k in e.f.held) {
          const obj = e.f.held[k].obj; if (!obj?.userData?.weapon) continue;
          if (plainGun(obj, !e.gun) && !e.guns.has(obj)) { e.guns.add(obj); noShadow(obj); }
        }
      }
    },
    dispose() {
      leave(); root.removeEventListener('removed', leave);
      if (hook) mirrorHooks(scene).delete(hook);
      seen.clear(); list = [];
    },
  };
}

// One shadow-only mesh holding the triangles of `objs` that `keep(x, y, z)` accepts, plus extra boxes.
// The originals stop casting. Fewer draws, and nothing is drawn for parts no light reaches.
export function shadowProxy(objs, keep, boxes = []) {
  const pos = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { obj, at } of objs) {
    obj.updateMatrixWorld(true);
    obj.traverse(m => {
      if (!m.isMesh || !m.castShadow) return;
      m.castShadow = false;
      const g = m.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
      for (let i = 0; i + 2 < n; i += 3) {
        let any = false;
        for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); if (at) v[k].add(at); if (!any && keep(v[k].x, v[k].y, v[k].z)) any = true; }
        if (any) for (const p of v) pos.push(p.x, p.y, p.z);
      }
    });
  }
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toNonIndexed();
    for (const c of b.attributes.position.array) pos.push(c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.castShadow = true; m.userData.noAO = true; m.userData.noGI = true; m.renderOrder = -5; m.name = 'shadows';
  // Drawn for shadow maps only.
  m.onBeforeRender = () => g.setDrawRange(0, 0); m.onAfterRender = () => g.setDrawRange(0, Infinity);
  return m;
}
