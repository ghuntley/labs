// Shared set view. Builds def.look (data) and offers helpers to hand-written views.
//
// look: {
//   glb: ['assets/swamp/x.glb' | { path, at, yaw, scale, only: [variants], not: [variants] }],
//   inst: [{ glb, node, at: [[x, y?, z, yaw, scale]] }],
//   props: [{ model, at, yaw, size, data }],            // static shared props without simulation
//   lights: [{ pos, color, intensity, range, flicker, type, target, angle, min }], lightBudget: 2,
//   shafts: [{ from, to, r, color, intensity }],
//   pools: [[x, z, r, glow] | { at, r, glow, len }],   // openings in the canopy (env.canopy), `r` metres across the sun
//   shotLight: { level, color, rimColor, rim, play, flicker } | false,   // stand-in per-shot lighting (shotlight.view.js)
//   probes: [{ pos, color, intensity, radius }],
//   decals: [{ kind, pos, n, size }],
//   cloth: [{ kind, pos, yaw, w, h, color }],
//   ropes: [{ from, to, kind, sag }],
//   lava: [{ y, area | disc }],
//   bridge: { from, to, width, sag, ..., stand: [prop ids drawn when fx has no simulated bridge] },
//   crowds: [{ n, kind, mood, area, spots: [[x,y,z,yaw,mood?]], id, live, keep, lite }],   // `live` crowds make way and wander (crowd.view.js)
//   signs: [{ text, pos, yaw, w, h, style }],
//   grey: true,                                         // draw colliders (blockout)
//   floor: { mat, size, color },
//   terrain: false, water: false,
// }
import * as THREE from '../../../vendor/three.module.min.js';
import { random, hash, fbm } from '../../../engine/math.js';
import { loadModel } from './models.js';
import { shotLight } from './shotlight.view.js';
import { enliven } from './crowd.view.js';

const shows = (e, v) => (!e.only || e.only.includes(v || 'base')) && !(e.not && e.not.includes(v || 'base'));

export function groundY(world, x, z) { return world.base(x, z) ?? 0; }
const pos3 = (world, p) => (p.length === 2 ? [p[0], groundY(world, p[0], p[1]), p[1]] : p);

export async function build(ctx, extra = {}) {
  const { V, R, root, def, variant, world, nature, fx, cast, q } = ctx;
  const base = ctx.g?.env?.sets?.[def.id]?.look || {}, own = def.look || {};
  const L = own === base ? base : merge(base, own);
  const K = kit(ctx);
  K.look = L;

  const models = (L.glb || []).map(e => (typeof e === 'string' ? { path: e } : e)).filter(e => shows(e, variant));
  const loaded = await Promise.all(models.map(e => loadModel(R, e.path).catch(err => { console.warn('model', e.path, err); return null; })));
  loaded.forEach((m, i) => { if (!m) return; const e = models[i]; if (e.at) m.position.fromArray(pos3(world, e.at)); if (e.yaw) m.rotation.y = e.yaw; if (e.scale) m.scale.setScalar(e.scale); K.adopt(m); });
  for (const e of L.inst || []) if (shows(e, variant)) await K.instance(e);
  await Promise.all((L.props || []).filter(e => shows(e, variant)).map(async e => { const m = await V.model(e.model, { size: e.size || [1, 1, 1], data: e.data || {}, ...e }); if (!m) return; m.position.fromArray(pos3(world, e.at)); m.rotation.y = e.yaw || 0; root.add(m); if (m.userData.update) K.tick(dt => m.userData.update(dt, e)); }));
  if (L.grey || (models.length && loaded.every(m => !m))) K.greybox();
  if (L.floor) K.floor(L.floor);

  let nl = 0;
  const cap = Math.max(2, (q.lights || 4) * (L.lightBudget || 2));
  for (const e of L.lights || []) { if (!shows(e, variant) || (e.min && q.level < e.min)) continue; if (nl++ >= cap) break; K.light(e); }
  if (q.level >= 1) for (const e of L.shafts || []) if (shows(e, variant)) K.safe(() => R.addShaft({ pos: e.from, ...e }));
  if (L.pools) K.pools(L.pools.filter(e => shows(e, variant)));
  if (L.shotLight) K.shotLight = K.safe(() => shotLight(K, L.shotLight));
  for (const e of L.probes || []) if (shows(e, variant)) K.safe(() => K.keep(R.addProbe({ ...e, pos: pos3(world, e.pos) })));
  for (const e of L.decals || []) if (shows(e, variant)) K.safe(() => { const d = nature.decal(e.kind, pos3(world, e.pos), e.n || [0, 1, 0], e); if (d?.isObject3D && !d.parent) root.add(d); });
  for (const e of L.cloth || []) if (shows(e, variant)) K.safe(() => K.keep(fx.cloth(e)));
  for (const e of L.ropes || []) if (shows(e, variant)) K.safe(() => K.keep(fx.rope(e)));
  for (const e of L.lava || []) if (shows(e, variant)) K.safe(() => K.keep(fx.lava(e)));
  if (L.bridge) K.bridge(L.bridge);
  for (const e of L.crowds || []) if (shows(e, variant)) K.crowd(e);
  for (const e of L.signs || []) if (shows(e, variant)) K.sign(e);

  const W = def.water || [];
  if (W.length && W.every(w => w.kind === 'lava') && standInLava(K, fx, W)) K.look = { ...L, water: false };
  const more = extra.build ? (await extra.build(K, ctx)) || {} : {};
  return K.finish(more);
}
function merge(a, b) { const o = { ...a }; for (const k in b) o[k] = Array.isArray(a[k]) && Array.isArray(b[k]) ? [...a[k], ...b[k]] : b[k]; return o; }

export function kit(ctx) {
  const { V, R, root, def, variant, world, fx, cast, q } = ctx;
  const ticks = [], owned = [], handles = [], props = {}, hooks = {}, crowds = {}, nodes = {}, lights = {};
  const K = {
    ...ctx, THREE, props, hooks, crowds, nodes, lights, look: {},
    safe(fn) { try { return fn(); } catch (e) { console.warn('set', def.id, e); } },
    tick(fn) { ticks.push(fn); return fn; },
    own(x) { owned.push(x); return x; },
    keep(h) { if (h) handles.push(h); return h; },
    mat: (id, o) => R.material(id, o),
    y: (x, z) => groundY(world, x, z),
    add(o, at, yaw) { if (at) o.position.fromArray(pos3(world, at)); if (yaw) o.rotation.y = yaw; root.add(o); return o; },
    // Adopt a loaded model: bind prop_ nodes, variant groups, spinners, anchors.
    adopt(m) {
      root.add(m); m.updateMatrixWorld(true);
      const found = []; m.traverse(n => found.push(n));
      for (const n of found) {
        const name = n.name || '', u = n.userData || {};
        if (name.startsWith('only_')) { const vs = name.slice(5).split('__')[0].split('-'); if (!vs.includes(variant || 'base')) { n.removeFromParent(); continue; } }
        if (name.startsWith('not_')) { const vs = name.slice(4).split('__')[0].split('-'); if (vs.includes(variant || 'base')) { n.removeFromParent(); continue; } }
        if (name.startsWith('detail_') && q.level < 2) { n.visible = false; continue; }
        if (name.startsWith('prop_')) { const id = name.slice(5); props[id] = K.bindProp(n, id); continue; }
        if (name.startsWith('spin_')) { const ax = u.axis || 'z', sp = u.speed ?? 0.5; K.tick(dt => { n.rotation[ax] += sp * dt; }); }
        if (name.startsWith('sway_')) { const ph = hash(name) % 10, a = u.amp ?? 0.04; K.tick((dt, g) => { n.rotation.z = Math.sin(g.time * 1.3 + ph) * a; }); }
        if (name.startsWith('anchor_')) { const p = n.getWorldPosition(new THREE.Vector3()).toArray(); nodes[name.slice(7)] = p; if (u.fx) K.keep(fx.emit(u.fx, { pos: p, scale: u.scale || 1 })); if (u.light) K.light({ pos: p, color: u.light, intensity: u.intensity, range: u.range, flicker: u.flicker }); }
        if (name) nodes[name] ||= n;
      }
      return m;
    },
    // Wrap a node so the simulation can place it. Node extras: hinge (radians about Y at state 1), lift, tilt, slide.
    bindProp(n, id) {
      const w = new THREE.Group(); w.name = 'bound_' + id;
      const p = new THREE.Vector3(), qt = new THREE.Quaternion(), s = new THREE.Vector3(); n.matrixWorld.decompose(p, qt, s);
      const def_ = def.props?.[id];
      const pivot = new THREE.Group(); w.add(pivot);
      const u = { ...n.userData, ...(def_?.data || {}) };
      if (def_ && u.keepWorld !== false && def_.pos) {
        // keep the authored offset between the node and the prop origin
        const home = def_.pos.length === 2 ? new THREE.Vector3(def_.pos[0], ctx.g.ground(def_.pos)[1], def_.pos[1]) : new THREE.Vector3(...def_.pos);
        w.position.copy(home); w.rotation.y = def_.yaw || 0;
        if (u.pivot) pivot.position.fromArray(u.pivot);
        root.add(w); w.updateMatrixWorld(true); pivot.attach(n);
      } else { w.position.copy(p); root.add(w); w.updateMatrixWorld(true); pivot.attach(n); }
      const p0 = pivot.position.clone();
      w.userData.set = (st, pr) => {
        if (u.hinge) pivot.rotation.y = u.hinge * st;
        if (u.tilt) pivot.rotation.x = u.tilt * st;
        if (u.roll) pivot.rotation.z = u.roll * st;
        if (u.lift) pivot.position.y = p0.y + u.lift * st;
        if (u.slide) pivot.position.x = p0.x + u.slide * st;
      };
      return w;
    },
    async instance(e) {
      const src = await loadModel(R, e.glb).catch(() => null); if (!src) return;
      const node = e.node ? src.getObjectByName(e.node) : src; if (!node) return;
      src.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
      const list = e.at.filter((_, i) => !e.thin || q.level >= 2 || i % 2 === 0);
      const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(), pp = new THREE.Vector3();
      const mats = list.map(a => { const [x, y, z, yaw = 0, s = 1] = a.length === 4 && e.flat ? [a[0], groundY(world, a[0], a[1]), a[1], a[2], a[3]] : a; return new THREE.Matrix4().compose(pp.set(x, y, z), qq.setFromAxisAngle(up, yaw), one.set(s, s, s)); });
      node.traverse(c => {
        if (!c.isMesh) return;
        const local = new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld), im = new THREE.InstancedMesh(c.geometry, c.material, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, local)));
        im.castShadow = c.castShadow && !e.noshadow; if (c.customDepthMaterial) im.customDepthMaterial = c.customDepthMaterial; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); owned.push(im);
      });
    },
    // Simulated rope bridge driven by g.cue('bridge', { cmd, u, o }).
    bridge({ stand = [], ...e }) {
      const b = K.safe(() => fx.bridge(e));
      if (b?.reset) {
        K.keep(b); for (const id of stand) if (props[id]) props[id].children.forEach(c => { c.visible = false; });
        hooks.bridge = ({ cmd, u, o }) => K.safe(() => b[cmd]?.(u, o));
        return b;
      }
      b?.remove?.();
      // stand-in: the modelled halves tip down when it drops
      let fall = -1; const fires = [];
      const reset = () => { fall = -1; fires.splice(0).forEach(f => f.stop()); for (const id of stand) props[id]?.children.forEach(c => { c.rotation.x = 0; }); };
      hooks.bridge = ({ cmd }) => { if (cmd === 'burn') fires.push(fx.emit('fire', { pos: e.from.map((v, i) => (v + e.to[i]) / 2 - (i === 1 ? e.sag || 0 : 0)), scale: 3 })); if (cmd === 'drop') fall = 0; if (cmd === 'reset') reset(); };
      let gen = ctx.g?.gen;
      K.tick((dt, g) => { if (g.gen !== gen) { gen = g.gen; reset(); } if (fall < 0) return; fall = Math.min(1, fall + dt * 0.8); stand.forEach((id, i) => props[id]?.children.forEach(c => { c.rotation.x = (i ? 1 : -1) * fall * fall * 1.4; })); });
      return null;
    },
    // Pools of sunlight under a closed canopy (env.canopy). The renderer opens the canopy under up to eight
    // sun-coloured shafts, so the pools nearest what the lens looks at are handed to it. `glow` adds a visible shaft.
    pools(list) {
      const P = list.map(e => { const [at, r = 4, glow = 0, len = 18] = Array.isArray(e) ? [[e[0], e[1]], e[2], e[3], e[4]] : [e.at, e.r, e.glow, e.len]; return { p: pos3(world, at), r, glow, len, d: 0 }; });
      const mk = o => { const h = K.safe(() => R.addShaft({ from: [0, 20, 0], to: [0, 0, 0], r: 2, intensity: 0, noise: 0.8, ...o })); return h?.shaft ? K.keep(h) : null; };
      const open = P.slice(0, 8).map(() => mk({})).filter(Boolean), lit = q.level >= 1 ? P.filter(e => e.glow).slice(0, 6).map(() => mk({ color: '#ffffff' })).filter(Boolean) : [];
      const f = new THREE.Vector3();
      const aim = fr => {
        const d = R.lightDir, L = R.look, c = R.camera; if (!d || !L || !c) return;
        c.getWorldDirection(f); f.multiplyScalar(Math.min(fr?.focus || 8, 30)).add(c.position);
        for (const e of P) e.d = Math.hypot(e.p[0] - f.x, e.p[2] - f.z) - e.r;
        P.sort((a, b) => a.d - b.d);
        open.forEach((h, i) => { const e = P[i], H = h.shaft; H.b.set(e.p[0], e.p[1], e.p[2]); H.a.copy(H.b).addScaledVector(d, 3000); H.r0 = H.r1 = e.r / 1.5; H.base = 1e-4; });
        const k = Math.min(1.2, L.sunI / 3) * (L.stars > 0.3 ? 0.5 : 1); let n = 0;
        for (const e of P) { if (n >= lit.length) break; if (!e.glow) continue; const H = lit[n++].shaft;
          H.b.set(e.p[0], e.p[1] - 0.3, e.p[2]); H.a.copy(H.b).addScaledVector(d, e.len / Math.max(0.35, d.y)); H.r0 = Math.min(2.2, e.r * 0.25); H.r1 = Math.min(3, e.r * 0.35);
          H.base = e.glow * k; H.col.setRGB(...L.sunCol).multiplyScalar(Math.min(3, 0.6 + L.sunI * 0.6)); }
      };
      const off = R.beforeRender?.(aim); if (off) K.keep({ remove: off }); else K.tick(() => aim());
    },
    light(e) { const l = K.safe(() => R.addLight({ type: 'point', color: 0xffb060, intensity: 12, range: 14, ...e, pos: pos3(world, e.pos) })); if (e.id) lights[e.id] = l; return l; },
    crowd(e) {
      const n = Math.max(1, Math.round((e.spots?.length || e.n || 20) * Math.min(q.level < 1 ? 0.3 : q.level < 2 ? 0.6 : 1, e.keep && q.level < 3 ? e.keep : 1)));
      const C = K.safe(() => cast.crowd(n, { kind: e.kind || 'village', mood: e.mood || 'idle', area: e.area, y: e.y || 0, ...e.o, ...(q.level === 2 ? e.lite : null) }));
      if (!C) return null;
      const r = random(hash(e.id || e.kind || 'c'));
      for (let i = 0; i < n; i++) {
        if (e.spots) { const s = e.spots[Math.floor(i * e.spots.length / n)]; C.set(i, pos3(world, s.length === 2 ? s : s.slice(0, 3)), s[3] ?? 0); }
        else if (e.area) { const x = r.range(e.area[0], e.area[2]), z = r.range(e.area[1], e.area[3]); C.set(i, [x, e.y ?? groundY(world, x, z), z], e.face ? Math.atan2(e.face[0] - x, e.face[1] - z) : e.yaw ?? r() * 6.28); }
      }
      if (C.object && !C.object.parent) root.add(C.object);
      if (C.object?.isInstancedMesh) { C.object.computeBoundingSphere(); C.object.frustumCulled = false; }
      C.mood?.(e.mood || 'idle'); C.home = e.mood || 'idle';
      if (e.live && e.spots) K.safe(() => enliven(K, C, e, Array.from({ length: n }, (_, i) => e.spots[Math.floor(i * e.spots.length / n)])));
      crowds[e.id || 'crowd' + Object.keys(crowds).length] = C;
      K.tick(dt => C.update?.(dt));
      return C;
    },
    sign(e) { const m = signMesh(R, e); K.add(m, e.pos, e.yaw); if (e.tilt) m.rotation.z = e.tilt; owned.push(m.geometry, m.material.map, m.material); return m; },
    floor(f) {
      const b = def.bounds || [-20, 0, -20, 20, 10, 20], w = f.size?.[0] || b[3] - b[0], d = f.size?.[1] || b[5] - b[2];
      const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
      const m = new THREE.Mesh(geo, R.material(f.mat || 'flagstone', f.color ? { color: f.color } : {})); m.position.set(f.at?.[0] ?? (b[0] + b[3]) / 2, (def.floor || 0) + (f.y || 0), f.at?.[1] ?? (b[2] + b[5]) / 2); m.receiveShadow = true; root.add(m); owned.push(geo); return m;
    },
    greybox() {
      if (!def.terrain && def.floor !== null) K.floor({ mat: { grass: 'grass', dirt: 'dirt', wood: 'wood_plank', stone: 'flagstone', mud: 'mud' }[def.surface] || 'dirt' });
      for (const c of def.colliders || []) {
        if (c.ghost || c.tag === 'ceiling' || c.off) continue;
        const mat = R.material(c.mat || (c.surface === 'wood' ? 'wood_plank' : 'stone_wall')); let m;
        if (c.box) { m = new THREE.Mesh(new THREE.BoxGeometry(c.box[3], c.box[4], c.box[5]), mat); m.position.set(c.box[0], c.box[1], c.box[2]); }
        else if (c.min) { m = new THREE.Mesh(new THREE.BoxGeometry(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]), mat); m.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2); }
        else if (c.cyl) { m = new THREE.Mesh(new THREE.CylinderGeometry(c.cyl[3], c.cyl[3], c.cyl[4], 16), mat); m.position.set(c.cyl[0], c.cyl[1] + c.cyl[4] / 2, c.cyl[2]); }
        else if (c.ramp) { const [x, y, z, sx, h, sz] = c.ramp; m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.3, Math.hypot(sz, h)), mat); m.position.set(x, y + h / 2, z); m.rotation.order = 'YXZ'; m.rotation.x = -Math.atan2(h, sz); }
        m.rotation.y = c.yaw || 0; m.castShadow = m.receiveShadow = true; root.add(m); owned.push(m.geometry);
      }
    },
    finish(more = {}) {
      let gen = ctx.g?.gen;
      const H = {
        crowd(a) { for (const [id, C] of Object.entries(crowds)) if (!a.id || a.id === id) { if (C.cue) C.cue(a); else if (a.mood) C.mood?.(a.mood); if (a.show !== undefined && C.object) C.object.visible = a.show; } },
        show(a) { const n = nodes[a.node]; if (n?.isObject3D) n.visible = a.on ?? true; },
        light(a) { const l = lights[a.id]; if (l) { if (a.intensity !== undefined) l.intensity = a.intensity; if (a.on !== undefined) l.visible = a.on; } },
        ...hooks, ...(more.hooks || {}),
      };
      return {
        terrain: K.look.terrain, water: K.look.water, hideMissing: true,
        ...more, props: { ...props, ...(more.props || {}) }, hooks: H, kit: K,
        update(dt, g, rdt) {
          if (g.gen !== gen) { gen = g.gen; for (const C of Object.values(crowds)) { if (!C.cue) C.mood?.(C.home); if (C.object) C.object.visible = true; } more.reset?.(g); }
          for (const f of ticks) f(dt, g);
          more.update?.(dt, g, rdt);
        },
        dispose() { more.dispose?.(); for (const h of handles) K.safe(() => (h.remove ? h.remove() : h.stop?.())); for (const C of Object.values(crowds)) K.safe(() => C.dispose?.()); for (const o of owned) o?.dispose?.(); },
      };
    },
  };
  return K;
}

// ------------------------------------------------------------------ painted signs
const STYLES = {
  wood: { bg: '#8a6440', ink: '#f2e6c8', edge: '#4a3018', font: 'bold {s}px "Trebuchet MS", sans-serif', rough: true },
  ogre: { bg: '#6e5236', ink: '#e8dcc0', edge: '#3a2614', font: '900 {s}px "Comic Sans MS", "Trebuchet MS", sans-serif', rough: true, wobble: true },
  royal: { bg: '#f4ecd8', ink: '#8a1420', edge: '#c8a040', font: 'bold {s}px Georgia, serif' },
  card: { bg: '#f6f0e0', ink: '#1e1a18', edge: '#b8a888', font: '900 {s}px Georgia, serif' },
  paper: { bg: '#e6d4a8', ink: '#3a2410', edge: '#a88a58', font: 'italic bold {s}px Georgia, serif', rough: true },
  gold: { bg: '#7a1420', ink: '#f6d070', edge: '#e0b040', font: 'bold {s}px Georgia, serif' },
};
export function signTexture(text, w = 2, h = 1, style = 'wood', o = {}) {
  const S = { ...(STYLES[style] || STYLES.wood), ...o }, W = 512, H = Math.max(64, Math.min(1024, Math.round(W * h / w)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = random(hash(text));
  c.fillStyle = S.bg; c.fillRect(0, 0, W, H);
  if (S.rough) for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,18,8' : '255,240,210'},${0.04 + r() * 0.08})`; c.fillRect(r() * W - 50, r() * H, 60 + r() * 200, 1 + r() * 4); }
  if (style === 'wood' || style === 'ogre') { c.fillStyle = 'rgba(30,18,8,0.5)'; for (let i = 1; i < 3; i++) c.fillRect(0, H * i / 3, W, 3); }
  c.strokeStyle = S.edge; c.lineWidth = Math.max(6, H * 0.05); c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, W - c.lineWidth, H - c.lineWidth);
  const lines = String(text).split('\n'); let s = Math.min(H * 0.7 / lines.length, 200);
  c.font = S.font.replace('{s}', s); const wide = Math.max(...lines.map(l => c.measureText(l).width)); if (wide > W * 0.84) s *= W * 0.84 / wide;
  c.font = S.font.replace('{s}', Math.floor(s)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = S.ink;
  lines.forEach((l, i) => {
    const y = H / 2 + (i - (lines.length - 1) / 2) * s * 1.12;
    if (S.wobble) { let x = W / 2 - c.measureText(l).width / 2; c.textAlign = 'left'; for (const ch of l) { c.save(); c.translate(x, y + (r() - 0.5) * s * 0.12); c.rotate((r() - 0.5) * 0.14); c.fillText(ch, 0, 0); c.restore(); x += c.measureText(ch).width; } c.textAlign = 'center'; }
    else c.fillText(l, W / 2, y);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function signMesh(R, e) {
  const w = e.w || 2, h = e.h || 1, map = signTexture(e.text, w, h, e.style, e.colors);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: e.both ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (e.glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = map; mat.emissiveIntensity = e.glow; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), R.surface ? R.surface(mat, { finish: false }) || mat : mat); m.receiveShadow = true; return m;
}

// Stand-in lava for as long as fx only draws a flat orange sheet. Real fx lava is left alone.
function standInLava(K, fx, list) {
  if (!list.length) return false;
  const probe = K.safe(() => fx.lava(list[0])), o = probe?.object;
  const flat = o?.isMesh && o.material?.emissive?.getHex?.() === 0xff4a10 && o.material.color.getHex() === 0x401000;
  probe?.remove?.();
  if (!flat) return false;
  const N = 192, C = 6, r = random(17), pts = Array.from({ length: C * C }, (_, i) => [(i % C + 0.15 + r() * 0.7) / C, (Math.floor(i / C) + 0.15 + r() * 0.7) / C, r()]);
  const wn = (x, y, f, s) => { const a = x * 6.2832, b = y * 6.2832; return fbm(Math.cos(a) * f + s, Math.sin(a) * f + Math.cos(b) * f * 1.3 + Math.sin(b) * f * 0.7, s, 3); };
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, n1 = wn(u, v, 1.2, 3), n2 = wn(v, u, 1.6, 11), fine = wn(u, v, 5, 5);
    const x = ((u + n1 * 0.15) % 1 + 1) % 1, y = ((v + n2 * 0.15) % 1 + 1) % 1, ci = Math.floor(x * C), cj = Math.floor(y * C);
    let d1 = 9, d2 = 9, id = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const q = pts[((cj + b + C) % C) * C + (ci + a + C) % C]; let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const dd = Math.sqrt(dx * dx + dy * dy); if (dd < d1) { d2 = d1; d1 = dd; id = q[2]; } else if (dd < d2) d2 = dd;
    }
    const h = Math.max(0, Math.min(1, 1.0 - (d2 - d1) * C * (1.6 + id * 2.5) + n1 * 1.4 + fine * 0.7 + (id > 0.6 ? 0.45 : 0))), k = (j * N + i) * 4;
    d[k] = 50 + 205 * Math.min(1, h * 1.4); d[k + 1] = 10 + 110 * h * h; d[k + 2] = 4 + 30 * h * h * h; d[k + 3] = 255;
  }
  for (const e of list) {
    const [w, dp, x, z] = e.disc ? [e.disc[2] * 2, e.disc[2] * 2, e.disc[0], e.disc[1]] : [e.area[2] - e.area[0], e.area[3] - e.area[1], (e.area[0] + e.area[2]) / 2, (e.area[1] + e.area[3]) / 2];
    const t = K.own(new THREE.DataTexture(d, N, N)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.repeat.set(w / 50, dp / 50); t.needsUpdate = true;
    const geo = K.own((e.disc ? new THREE.CircleGeometry(e.disc[2], 64) : new THREE.PlaneGeometry(w, dp)).rotateX(-Math.PI / 2));
    const m = new THREE.Mesh(geo, K.own(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.3, color: 0x302018, roughness: 0.8 })));
    m.userData.noGi = true; K.add(m, [x, e.y || 0, z]); K.tick(dt => { t.offset.x += dt * 0.004; t.offset.y += dt * 0.002; });
  }
  return true;
}
