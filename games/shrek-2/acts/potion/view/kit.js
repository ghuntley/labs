// Loads act 2's Blender-built models and assembles stages from them.
import * as THREE from '../../../vendor/three.module.min.js';
import { G, initShade, material, shadeLevel, touch, cloneMat } from './mats.js';
import { MATDEFS } from './matdefs.js';
import { air } from './fx.js';
import { lightField } from './field.js';

const kits = new Map();
const DEG = Math.PI / 180;

function floats(a, n, f) {
  const out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) { const v = a.getComponent(i, k); out[i * n + k] = f ? f(v) : v; }
  return out;
}

// -> { nodes: { name: { parts: [{ geo, mat, name }], extras, box } }, extras }
export function loadKit(R, name) {
  initShade(R);
  if (!kits.has(name)) { const p = decode(R, name); kits.set(name, p); p.catch(() => kits.delete(name)); }
  return kits.get(name);
}
async function decode(R, name) {
  const gl = await R.assets.gltf(`assets/potion/${name}.glb`);
  gl.scene.updateMatrixWorld(true);
  const nodes = {}, jobs = [];
  for (const top of gl.scene.children) {
    const id = top.userData.name || top.name;
    const node = (nodes[id] = { name: id, parts: [], extras: top.userData, box: new THREE.Box3() });
    top.traverse(o => {
      if (!o.isMesh) return;
      const src = o.geometry, X = o.material.userData, mname = X.pot, gain = X.gain || 1, uvs = X.uvs || 1;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(floats(src.attributes.position, 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(floats(src.attributes.normal, 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(floats(src.attributes.uv, 2, v => v * uvs), 2));
      const ca = src.attributes.color, col = new Float32Array(ca.count * 3);
      for (let i = 0; i < ca.count; i++) { const ao = (ca.itemSize > 3 ? ca.getW(i) : 1) * gain; for (let k = 0; k < 3; k++) { const v = ca.getComponent(i, k); col[i * 3 + k] = v * v * ao; } }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(src.index);
      geo.applyMatrix4(o.matrixWorld); geo.computeBoundingBox(); geo.computeBoundingSphere();
      geo.userData.s2Metric = true;
      node.box.union(geo.boundingBox);
      const part = { geo, name: mname, mat: null }; node.parts.push(part);
      jobs.push(material(mname).then(m => { part.mat = m; }));
    });
  }
  await Promise.all(jobs);
  return { nodes, extras: gl.scene.userData || {} };
}

const noShadow = n => MATDEFS[n]?.clear && MATDEFS[n]?.x !== 'leaf';
function dressMesh(mesh, part, o = {}) {
  mesh.castShadow = (o.shadow ?? true) && !noShadow(part.name) && shadeLevel() > 0;
  mesh.receiveShadow = part.name !== 'glow' && part.name !== 'glass';
  if (part.name === 'glass') mesh.renderOrder = 2;
  if (o.noEdges) mesh.userData.noEdges = true;
  mesh.userData.part = part.name;
  return mesh;
}

// A fresh object for one kit node. Geometry and materials are shared.
export function instance(node, o = {}) {
  const g = new THREE.Group(); g.name = node.name;
  for (const p of node.parts) g.add(dressMesh(new THREE.Mesh(p.geo, o.mats?.[p.name] || p.mat), p, o));
  return g;
}

// A model with moving sub-parts: nodes `<name>` and `<name>__<sub>` (sub-parts sit at extras.pivot).
export function model(K, name, o = {}) {
  const g = K.nodes[name] ? instance(K.nodes[name], o) : new THREE.Group(); g.name = name;
  const sub = (g.userData.sub = {});
  for (const k in K.nodes) if (k.startsWith(name + '__')) {
    const n = K.nodes[k], c = instance(n, o); c.position.fromArray(n.extras.pivot || [0, 0, 0]); c.userData.home = c.position.clone();
    g.add(c); sub[k.slice(name.length + 2)] = c;
  }
  g.userData.marks = K.nodes[name]?.extras.marks || {};
  g.userData.extras = K.nodes[name]?.extras || {};
  return g;
}

// Give one part of an object its own material.
export function swap(obj, part, mat) { obj.traverse(n => { if (n.isMesh && n.userData.part === part) n.material = typeof mat === 'function' ? mat(n.material) : mat; }); return obj; }
export function ownMat(obj, part) { let c; swap(obj, part, m => (c ||= cloneMat(m))); return c; }

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export function xform(x, y, z, ry = 0, s = 1, rx = 0, rz = 0, out = new THREE.Matrix4()) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z);
  if (typeof s === 'number') _s.setScalar(s); else _s.fromArray(s);
  return out.compose(_p, _q, _s);
}

// Many copies of a kit node. list: [{ m: Matrix4, c?: color }]
export function instances(node, list, o = {}) {
  const g = new THREE.Group(); g.name = 'inst:' + node.name;
  if (!list.length) return g;
  const tinted = list.some(i => i.c !== undefined);
  for (const p of node.parts) {
    const im = dressMesh(new THREE.InstancedMesh(p.geo, o.mats?.[p.name] || p.mat, list.length), p, o);
    const tint = tinted && (!o.tintOnly || o.tintOnly.includes(p.name));
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (tint) im.setColorAt(i, Array.isArray(it.c) ? _c.setRGB(...it.c) : _c.set(it.c ?? 0xffffff)); });
    im.computeBoundingSphere(); im.computeBoundingBox?.();
    g.add(im);
  }
  return g;
}

// Bake many placed nodes into one mesh per material (for static clutter).
export function mergeStatic(items, o = {}) {
  const by = new Map();
  for (const it of items) for (const p of it.node.parts) { if (!by.has(p.name)) by.set(p.name, { part: p, list: [] }); by.get(p.name).list.push({ p, it }); }
  const g = new THREE.Group(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const { part, list } of by.values()) {
    let nv = 0, ni = 0; for (const { p } of list) { nv += p.geo.attributes.position.count; ni += p.geo.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni);
    let ov = 0, oi = 0;
    for (const { p, it } of list) {
      const a = p.geo.attributes, n = a.position.count; nm.getNormalMatrix(it.m); _c.set(it.c ?? 0xffffff);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(a.position, i).applyMatrix4(it.m).toArray(P, (ov + i) * 3);
        v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(N, (ov + i) * 3);
        C[(ov + i) * 3] = a.color.array[i * 3] * _c.r; C[(ov + i) * 3 + 1] = a.color.array[i * 3 + 1] * _c.g; C[(ov + i) * 3 + 2] = a.color.array[i * 3 + 2] * _c.b;
      }
      U.set(a.uv.array, ov * 2);
      const idx = p.geo.index.array; for (let i = 0; i < idx.length; i++) I[oi + i] = idx[i] + ov;
      ov += n; oi += idx.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere(); geo.userData.s2Metric = true;
    g.add(dressMesh(new THREE.Mesh(geo, o.mats?.[part.name] || part.mat), part, o));
  }
  return g;
}

// ---------------------------------------------------------------- stage scaffold
// Per-preset lighting adjustments for one stage. Whatever a scene asks for itself still wins.
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export function mergeOver(a, b) {
  if (!a) return b || {}; if (!b) return a;
  const o = { ...a };
  for (const k in b) o[k] = isObj(a[k]) && isObj(b[k]) ? mergeOver(a[k], b[k]) : b[k];
  if (isObj(b.sun) && (b.sun.az !== undefined || b.sun.el !== undefined) && !b.sun.dir && o.sun.dir) { o.sun = { ...o.sun }; delete o.sun.dir; }
  return o;
}
function moodFor(R, S) {
  if (!R.potMoods) {
    const base = R.setLighting.bind(R), M = (R.potMoods = { S: null, base });
    R.setLighting = (id, over = {}, dur = 0) => {
      const s = M.S, g = s?.g;
      if (s && typeof id === 'string' && s.moods[id] && g && over === g.lightOver && (s.building || s.root.parent)) return base(id, mergeOver(s.moods[id], over), dur);
      return base(id, over, dur);
    };
  }
  R.potMoods.S = S;
}

/* o: { kit, mats: {name: variant}, moods: {preset: overrides}, glow, lamp, lightK, quietSpinners (spinners cast no shadow), skip(name) }
   Kit nodes: prop_<id>[__sub], part_<name> (instanced or fetched by hand), anything else is static.
   Node extras: noshadow, flat (materials that cast no shadow), detail (min tier), only / not (variant), spin [axis, rad/s], mirror, noEdges. */
export async function stage(ctx, o = {}) {
  const { V, R, root, def, g, q } = ctx;
  initShade(R);
  const S = {
    V, R, root, def, g, q, THREE, o, level: q.level ?? 2, variant: ctx.variant || '', t: 0,
    ticks: [], kills: [], lights: [], vols: [], waters: [], props: {}, hooks: {}, objs: {}, marks: {}, mats: {},
    add(obj) { root.add(obj); return obj; },
    tick(f) { S.ticks.push(f); return f; },
    onEnd(f) { S.kills.push(f); },
    kit: n => loadKit(R, n),
    part: (n, opt) => model(S.K, 'part_' + n, { mats: S.mats, ...opt }),
    light(d) { const l = !R.extend && S.lights.length > 6 ? new THREE.PointLight() : R.addLight({ ...d, intensity: (d.intensity ?? 16) * (o.lightK ?? 1) }); l.base = l.intensity; l.tag = d.tag; S.lights.push(l); return l; },
    volume(d) { const v = R.addVolume(d); v.set ||= () => v; v.tag = d.tag; S.vols.push(v); return v; },
    water(d) { const w = S.add(R.water(R.extend || d.size ? d : { ...d, size: [2 * (d.radius || 0), 2 * (d.radius || 0)] })); w.userData.tag = d.tag; S.waters.push(w); return w; },
    decals(list) { if (list.length && S.level > 0) return S.add(R.decal(list)); },
    gain(glow = 1, lamp = 1, wind = 1) { S.gains = [glow, lamp, wind]; G.potG.value.set(glow, lamp, wind, 0); },
  };
  S.gain(o.glow ?? 1, o.lamp ?? 1, o.wind ?? 1);
  if (o.moods && R.extend) {
    S.moods = o.moods; S.building = true; moodFor(R, S);
    if (S.moods[g.lighting]) R.setLighting(g.lighting, g.lightOver, 0);
    S.building = false;
  } else if (R.potMoods) R.potMoods.S = null;
  for (const [k, v] of Object.entries(o.mats || {})) S.mats[k] = await material(k, v);
  const fits = e => (!e.only || [].concat(e.only).includes(S.variant)) && (!e.not || ![].concat(e.not).includes(S.variant)) && !(e.detail && S.level < e.detail);

  if (o.kit) {
    const K = (S.K = await S.kit(o.kit)), X = K.extras;
    S.marks = X.marks || {};
    const seen = new Set();
    for (const [n, node] of Object.entries(K.nodes)) {
      const e = node.extras;
      if (n.startsWith('prop_')) {
        const base = n.split('__')[0], id = base.slice(5); if (seen.has(id)) continue; seen.add(id);
        const obj = (S.props[id] = S.add(model(K, base, { mats: S.mats })));
        if (def.props?.[id]?.kind === 'door') door(S, obj, K.nodes[base]?.extras || e);
        continue;
      }
      if (n.startsWith('part_') || o.skip?.(n) || !fits(e)) continue;
      const obj = (S.objs[n] = S.add(instance(node, { shadow: !e.noshadow, noEdges: e.noEdges, mats: S.mats })));
      if (e.flat) for (const c of obj.children) if (e.flat.includes(c.userData.part)) c.castShadow = false;
      if (e.pivot) obj.position.fromArray(e.pivot);
      if (e.yaw) obj.rotation.y = e.yaw * DEG;
      if (e.spin) { const [ax, w] = e.spin; if (o.quietSpinners) for (const m of obj.children) m.castShadow = false; S.tick(dt => { obj.rotation[ax] += w * dt * (S.spin ?? 1); }); }
      if (e.mirror) for (const m of obj.children) R.addMirror(m, e.mirror === true ? {} : e.mirror);
    }
    for (const l of X.lights || []) if (fits(l)) S.light(l);
    for (const v of X.volumes || []) if (fits(v) && S.level > 0) S.volume(v);
    for (const w of X.water || []) if (fits(w)) S.water(w);
    S.decals((X.decals || []).filter(fits));
    if (X.inst?.length) await placeInstances(S, X.inst.filter((i, n) => (!i[6] || fits(i[6])) && !(o.thin && S.level < 2 && i[6]?.merge && !i[6].keep && i[2] < 0.05 && n % o.thin === 0) && !(o.cull && o.cull(i, n, S.level))).map(i => (o.fold ? o.fold(i, S.level) : i)));
    if (X.air?.length && o.air !== false) { const a = air(R, X.air.filter(fits), o.air || {}); if (a) { S.air = S.add(a); S.onEnd(() => { R.fx.unlayer?.(a); a.geometry.dispose(); }); } }
    if (o.field) S.field = lightField(S, { ...o.field, sources: [...(X.spill || []).filter(fits), ...(o.field.sources || [])] });
  }
  await touch();

  S.done = (extra = {}) => ({
    props: S.props, hooks: S.hooks, noBlocks: true, S, ...extra,
    update(dt, rdt, g) {
      S.t += dt; S.g = g; G.potT.value = (g.time ?? S.t) % 3600;
      if (g.lighting !== S.lit) { const first = S.lit === undefined; S.lit = g.lighting; S.onLight?.(g.lighting, first); }
      for (const f of S.ticks) f(dt, S.t, g);
      extra.frame?.(dt, rdt, g);
    },
    resume(g) {
      S.g = g; S.lit = undefined; S.gain(...S.gains);
      if (S.moods) { moodFor(R, S); if (S.moods[g.lighting]) R.setLighting(g.lighting, g.lightOver, 0); } else if (R.potMoods) R.potMoods.S = null;
      extra.resume?.(g);
    },
    dispose() {
      if (R.potMoods?.S === S) R.potMoods.S = null;
      for (const f of S.kills) try { f(); } catch (e) { console.warn(e); }
      root.traverse(n => { if (n.userData.ownMat) n.material.dispose(); });
      extra.dispose?.();
    },
  });
  return S;
}

// Doors swing their `l` and `r` leaves with prop.state and step aside for anyone walking through.
function door(S, obj, e) {
  const { l, r } = obj.userData.sub, ang = (e.swing ?? 100) * DEG; let cur = -1;
  obj.userData.update = (dt, data, p) => {
    let want = p.state;
    if (!data.manual && !e.manual && want < 1) for (const a of S.g.actors.values()) {
      if (a.visible && Math.abs(a.pos[1] - p.pos[1]) < 2 && Math.hypot(a.pos[0] - p.pos[0], a.pos[2] - p.pos[2]) < (e.reach || 1.3)) { want = 1; break; }
    }
    cur = cur < 0 || dt === 0 ? want : cur + Math.max(-dt * 5, Math.min(dt * 5, want - cur));
    if (l) l.rotation.y = ang * cur; if (r) r.rotation.y = -ang * cur;
  };
}

async function placeInstances(S, inst) {
  const groups = new Map();
  for (const [m, x, y, z, ry, s, k] of inst) {
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push({ m: xform(x, y, z, ry * DEG, s, (k?.rx || 0) * DEG, (k?.rz || 0) * DEG), c: k?.c, k });
  }
  const merged = [], loose = [];
  for (const [m, list] of groups) {
    const [kit, name] = m.includes('/') ? m.split('/') : [null, 'part_' + m];
    const K = kit ? await S.kit(kit) : S.K, node = K.nodes[name];
    if (!node) { console.warn('missing part', m); continue; }
    const k = list[0].k || {}, shadow = !k.noshadow && !node.extras.noshadow;
    if ((list.length >= 10 && !k.merge) || k.tint) S.objs['inst:' + m] = S.add(instances(node, list, { mats: S.mats, shadow, tintOnly: k.tint }));
    else for (const it of list) ((it.k?.noshadow ?? (it.k?.merge && S.level < 3 ? true : !shadow)) ? loose : merged).push({ node, ...it });
  }
  if (merged.length) S.add(mergeStatic(merged, { mats: S.mats }));
  if (loose.length) S.add(mergeStatic(loose, { mats: S.mats, shadow: false }));
}

export function own(mesh) { mesh.userData.ownMat = true; return mesh; }
