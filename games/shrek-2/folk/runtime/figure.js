// Assembles a posable figure from a look definition and loaded packs.
import * as THREE from '../../vendor/three.module.min.js';
import { tangents } from './pack.js';
import { figureUniforms, LIGHT, NDYE } from './shade.js';
import { eyeGeometry, eyeMaterial } from './eyes.js';
import { Face, MorphMesh, rng } from './face.js';
import { Motion, tuckBones } from './motion.js';
import { fitProxy, makeProxy } from './proxy.js';
import { TUNE } from './tuning.js';

const FX = { glow: ['uFxA', 'x'], sparkle: ['uFxA', 'y'], morph: ['uFxA', 'z'], dissolve: ['uFxA', 'w'], wet: ['uFxB', 'x'], mud: ['uFxB', 'y'], soot: ['uFxB', 'z'], flour: ['uFxB', 'w'],
  flash: ['uFxC', 'x'], ghost: ['uFxC', 'y'], frost: ['uFxC', 'z'], gold: ['uFxC', 'w'], shadow: ['uFxD', 'x'], bubbles: ['uFxD', 'y'] };
const INSTANT = new Set(['flash', 'morph', 'dissolve', 'bubbles']);
const _v = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

// Merge parts that share an atlas into one set of buffers bound to the look's skeleton.
// Face and body of one pack share a draw; the moving vertices come first.
export function assemble(def, parts) {
  const bi = {}; def.bones.forEach((b, i) => (bi[b[0]] = i));
  // legs below the hip joints move onto stand-in bones; garments above keep the real ones
  const tuck = tuckBones(def), tb = {}; let hipY = 0;
  if (tuck) { tuck.forEach((n, i) => (tb[bi[n]] = def.bones.length + i)); hipY = def.bones[bi.thigh_l][3] / (def.k || 1); }
  const groups = [];
  const sorted = [...parts].sort((a, b) => (b.morphs ? 1 : 0) - (a.morphs ? 1 : 0));
  for (const p of sorted) {
    const solid = !p.kind || p.kind === 'body' || p.kind === 'face', tag = p.ex.group || '';
    let g = groups.find(g => g.solid === solid && g.tag === tag && (solid ? g.packs[0] === p.pack : g.kind === p.kind && g.ex.color === p.ex.color));
    if (!g) groups.push(g = { solid, tag, kind: solid ? 'body' : p.kind, packs: [], list: [], ex: p.ex });
    else if (p.kind === 'groom' && !g.ex.shadow && p.ex.shadow) g.ex = { ...p.ex, ...g.ex, shadow: p.ex.shadow };
    if (!g.packs.includes(p.pack)) g.packs.push(p.pack);
    g.list.push(p);
  }
  const out = [];
  for (const g of groups) {
    let n = 0, nf = 0, nfi = 0; const nl = [0, 0, 0];
    const lodOf = (p, l) => (l === 0 ? p.index : p.lods[Math.min(l, p.lods.length) - 1] || p.index);
    const skip = (p, l) => p.ex.maxLod !== undefined && l > p.ex.maxLod;
    for (const p of g.list) { n += p.n; for (let l = 0; l < 3; l++) nl[l] += skip(p, l) ? 0 : lodOf(p, l).length; if (p.morphs) { nf += p.n; nfi += p.index.length; } }
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), duv = new Float32Array(n * 2), tan = new Float32Array(n * 4);
    const si = new Uint16Array(n * 4), sw = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), dye = new Uint8Array(n * 4), index = new (n > 65535 ? Uint32Array : Uint16Array)(nl[0] + nl[1] + nl[2]);
    const aux = g.list.some(p => p.aux) ? new Uint8Array(n * 4) : null;
    const at = [0, nl[0], nl[0] + nl[1]], morphs = {}; let o = 0; const eyes = [], table = [null], seen = {};
    for (const p of g.list) {
      pos.set(p.pos, o * 3); nrm.set(p.nrm, o * 3); sw.set(p.weights, o * 4); surf.set(p.surf, o * 4); if (aux && p.aux) aux.set(p.aux, o * 4);
      const puv = new Float32Array(p.n * 2); for (let i = 0; i < p.n * 2; i++) puv[i] = p.uv[i] / 65535; uv.set(puv, o * 2);
      const uvm = p.pack.uvm || 1;
      for (let i = 0; i < p.n * 2; i++) duv[o * 2 + i] = p.duv ? p.duv[i] / 2048 : puv[i] * uvm;
      tan.set(p.tan || (p.tan = tangents(p.pos, p.nrm, puv, p.index, p.n)), o * 4);
      const map = p.bones.map(b => bi[b] ?? bi[def.alias?.[b]] ?? 0);
      for (let i = 0; i < p.n * 4; i++) si[o * 4 + i] = map[p.joints[i]];
      if (tuck) for (let i = 0; i < p.n * 4; i++) { const j = si[o * 4 + i]; if (tb[j] !== undefined && p.pos[(i >> 2) * 3 + 1] < hipY) si[o * 4 + i] = tb[j]; }
      const dm = [0];
      if (p.dye) for (const e of p.pack.dyes || []) { const k = e.join(); if (!(k in seen)) { seen[k] = table.length < NDYE ? table.push(e) - 1 : 0; } dm.push(seen[k]); }
      for (let i = 0; i < p.n; i++) { const j = (o + i) * 4; if (p.dye) { dye[j] = dm[p.dye[i * 4]] || 0; dye[j + 1] = dm[p.dye[i * 4 + 1]] || 0; }}
      for (let l = 0; l < 3; l++) { if (skip(p, l)) continue; const I = lodOf(p, l); for (let i = 0; i < I.length; i++) index[at[l] + i] = I[i] + o; at[l] += I.length; }
      if (p.morphs) for (const k in p.morphs) (morphs[k] ||= []).push([p.morphs[k], o]);
      if (p.ex.eyes) eyes.push(...p.ex.eyes);
      o += p.n;
    }
    const M = {};
    for (const k in morphs) {
      const L = morphs[k]; if (L.length === 1 && L[0][1] === 0) { M[k] = L[0][0]; continue; }
      const c = L.reduce((s, [m]) => s + m.idx.length, 0), idx = new Uint32Array(c), d = new Float32Array(c * 3); let j = 0;
      for (const [m, off] of L) { for (let i = 0; i < m.idx.length; i++) idx[j + i] = m.idx[i] + off; d.set(m.d, j * 3); j += m.idx.length; }
      M[k] = { idx, d };
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aDuv', new THREE.BufferAttribute(duv, 2)); geo.setAttribute('aTan', new THREE.BufferAttribute(tan, 4));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); geo.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4, true));
    geo.setAttribute('aDye', new THREE.BufferAttribute(dye, 4, false));
    if (aux) geo.setAttribute('aAux', new THREE.BufferAttribute(aux, 4, true));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const ranges = [[0, nl[0]], [nl[0], nl[1]], [nl[0] + nl[1], nl[2]]];
    geo.setDrawRange(0, nl[0]);
    let fur = null; for (let i = 0; i < n; i++) if (surf[i * 4] === 7 && surf[i * 4 + 2] > 10) { fur = []; break; }
    if (fur) {
      const r = ranges[1], F = (i) => surf[i * 4] === 7 && surf[i * 4 + 2] > 10;
      for (let i = r[0]; i < r[0] + r[1]; i += 3) if (F(index[i]) || F(index[i + 1]) || F(index[i + 2])) fur.push(index[i], index[i + 1], index[i + 2]);
      fur = new THREE.BufferAttribute(new index.constructor(fur), 1);
    }
    out.push({ kind: nf && g.solid ? 'face' : g.kind, pack: g.packs[0], dyes: table.length > 1 ? table : null, ex: g.ex, geo, ranges, pos, nrm, index: index.subarray(0, nl[0]),
      morphs: nf ? M : null, nf, nfi, eyes, fur, tris: nl.map(x => x / 3) });
  }
  return out;
}

function shareGeo(src, own) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, own?.[k] || src.attributes[k]);
  g.setIndex(src.index); g.setDrawRange(src.drawRange.start, src.drawRange.count); return g;
}

// The renderer frees buffers only through a geometry it has drawn, and the source is never drawn.
// So the first drawn wrapper of each source is kept, and hands the shared buffers back when the source goes.
const kept = new WeakMap();
function freeShared(g) {
  const key = g.index;
  if (!key || !g._listeners?.dispose?.length) return;
  if (!kept.has(key)) { kept.set(key, g); return; }
  for (const k in g.attributes) g.deleteAttribute(k);
  g.setIndex(null); g.dispose();
}
export function freeGroup(grp) {
  for (const key of [grp.geo.index, grp.fur]) { const g = key && kept.get(key); if (g) { kept.delete(key); g.dispose(); } }
  grp.geo.dispose();
}

// def.k scales shared geometry onto this look's skeleton through the inverse bind matrices.
export function makeSkeleton(def) {
  const all = {}, list = [], inv = [], world = {}, k = def.k || 1;
  for (const [n, p, x, y, z] of def.bones) {
    const b = new THREE.Bone(); b.name = n; world[n] = [x, y, z];
    const q = p ? world[p] : [0, 0, 0]; b.position.set(x - q[0], y - q[1], z - q[2]); if (p) all[p].add(b);
    all[n] = b; list.push(b); inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z).scale(_v.set(k, k, k)));
  }
  return { all, list, inv };
}

// lib: { R, level, material(group, U, o), std: {sockets, scale} }
export function createFigure(def, lib, o = {}) {
  const root = new THREE.Group(); root.name = `${def.id}:${def.look}`;
  const { all, list, inv } = makeSkeleton(def), helpers = def.helpers || {};
  const bones = {}, rest = {};
  for (const b of list) { if (!b.parent) root.add(b); if (!helpers[b.name]) { bones[b.name] = b; rest[b.name] = b.position.clone(); } }
  const seed = o.seed ?? 1, rand = rng(seed + 7);
  const U = figureUniforms({ height: def.height / (def.k || 1), seed: (seed % 17) * 0.37, sss: o.sss || def.sss, glow: def.glow });
  const face = new Face({ seed, ...(def.face || {}), ...(o.face || {}) });
  const EYE = def.eyes && (o.eyes ? { ...def.eyes, ...o.eyes } : def.eyes);
  const sockets = {}, fx = {}, cur = {};
  const meshes = [], morphs = [], eyes = [], furs = [];
  let said = [0, null, null, null], auto = false, groomed = false;
  let eyeMesh = null, eyesGone = false, faceWait = 0, built = false, lod = 0, forced = null, fxOn = false, disposed = false, gazeT = null, look = [0, 0], fresh = true, actor = null, hidden = {};

  const fig = {
    id: def.id, look: def.look, rig: def.rig, root, bones, rest, height: def.height, scale: def.height / (def.rig === 'quad' ? 1.45 : 1.8),
    helpers: Object.fromEntries(Object.keys(helpers).map(n => [n, all[n]])), all, body: def.body || {}, def, skeleton: null, faceRig: face, fx, uniforms: U,
    get loaded() { return built; }, get lod() { return lod; }, meshes,
    socket(n) {
      if (sockets[n]) return sockets[n];
      const std = lib.sockets?.[def.rig] || {}, s = def.sockets?.[n] || null, d = std[n] || std.hand_r || Object.values(std)[0];
      const node = new THREE.Object3D(); node.name = 'socket_' + n;
      const bn = s?.bone || d?.bone || 'hips'; let parent = all[bn] || list[0];
      if (s) node.position.fromArray(s.pos); else if (d) node.position.fromArray(d.pos).multiplyScalar(fig.scale);
      const fwd = s?.fwd || d?.fwd, up = s?.up || d?.up;
      if (fwd && up) { const z = new THREE.Vector3(...fwd).normalize(), y = new THREE.Vector3(...up).normalize(), x = new THREE.Vector3().crossVectors(y, z).normalize(); y.crossVectors(z, x); node.quaternion.setFromRotationMatrix(_m4.makeBasis(x, y, z)); }
      parent.add(node); return (sockets[n] = node);
    },
    attach(n, obj) { fig.socket(n).add(obj); return obj; },
    face(w) { face.set(w); },
    // weights: blended visemes { A..W: 0..1 }; stress: emphasis 0..1. Both optional.
    mouth(open, vis, weights, stress) { said = [open, vis, weights, stress]; auto = false; face.mouth(open, vis, weights, stress); },
    autoLips: true, speechLife: 1,
    // Optional: aim the eyes at a world point ([x,y,z] or Vector3), or null to release.
    gaze(p) { gazeT = p ? (gazeT || new THREE.Vector3()).set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]) : null; },
    effect(n, v) {
      v = Math.max(0, Math.min(1, +v || 0)); fx[n] = v;
      if (INSTANT.has(n) || fresh || !TUNE.fxRate) cur[n] = v;
      applyFx();
    },
    // Show or hide optional pieces (hat, cape...) when a look defines them.
    show(piece, on = true) { hidden[piece] = hidden[piece + 'cards'] = !on; for (const m of meshes) if (m.userData.piece === piece || m.userData.piece === piece + 'cards') m.visible = on && !(m.userData.fringe && lod > 0); },
    update(dt, ctx) { tick(dt, ctx || {}); },
    reset() { motion.reset(); face.snap(); fresh = true; for (const k in fx) cur[k] = fx[k]; applyFx(); },
    // detail(n): force a level of detail. 0..1 quality (1 = finest, 0 = coarsest); null returns to automatic.
    detail(n) { forced = n == null || n === 'auto' ? null : n >= 0.67 ? 0 : n >= 0.34 ? 1 : 2; setLod(forced ?? 0); },
    dispose() {
      disposed = true; root.removeFromParent(); skeleton.dispose();
      const free = lib.free || (m => m.dispose());
      for (const m of meshes) { free(m.material); const g = m.geometry; if (m.userData.own) { const sh = {}, ix = g.index; for (const k in g.attributes) if (k !== 'position' && k !== 'normal') { sh[k] = g.attributes[k]; g.deleteAttribute(k); } g.setIndex(null); if (ix && !kept.has(ix) && g._listeners?.dispose?.length) { for (const k in sh) g.setAttribute(k, sh[k]); g.setIndex(ix); kept.set(ix, g); } else g.dispose(); } else freeShared(g); }
      if (eyeMesh) free(eyeMesh.material);
    },
    snapFace() { face.snap(); tick(0, {}); },
  };
  makeProxy(fig, def.proxy || fitProxy(def));
  const tuck = tuckBones(def), motion = fig.motion = new Motion(fig, helpers, { seed, height: def.height, colliders: def.colliders, tuck, gown: def.gown });
  const skin = tuck ? [...list, ...tuck.map((n, i) => motion.tuck?.[i].bone || all[n])] : list;
  const skeleton = fig.skeleton = new THREE.Skeleton(skin, tuck ? [...inv, ...tuck.map(n => inv[list.indexOf(all[n])].clone())] : inv);

  function applyFx() {
    let any = false;
    const fl = lib.R?.settings?.flash ?? 1;
    for (const k in FX) { const v = cur[k] || 0; U[FX[k][0]].value[FX[k][1]] = k === 'flash' ? v * fl : v; if (v > 0.001 && k !== 'flash') any = true; }
    const ghost = (cur.ghost || 0) > 0.01, gone = (cur.dissolve || 0) > 0.995 || (cur.bubbles || 0) > 0.995;
    for (const m of meshes) {
      const mt = m.material;
      if (any !== fxOn && mt.userData.cast && mt.defines) { if (any) mt.defines.CAST_FX = ''; else delete mt.defines.CAST_FX; mt.needsUpdate = true; }
      if (mt.userData.cast && !!mt.userData.ghost !== ghost) { mt.userData.ghost = ghost; mt.transparent = ghost || !!mt.userData.clear; mt.needsUpdate = true; }
      m.castShadow = !ghost && !gone && !m.userData.noShadow && (cur.dissolve || 0) < 0.5;
      m.layers.mask = gone ? 0 : 1;
    }
    eyesGone = gone; if (eyeMesh) eyeMesh.visible = !gone;
    if (meshes.length) fxOn = any;
  }

  function setLod(l) {
    const min = lib.minLod || 0; l = Math.max(forced ?? l, forced === null ? min : 0); if (l > 2) l = 2;
    lod = l;
    for (const m of meshes) { if (m.userData.fur) continue; const r = m.userData.ranges[l]; m.geometry.setDrawRange(r[0], r[1]); if (m.userData.fringe) m.visible = l === 0 && !hidden[m.userData.piece]; }
  }

  fig._build = groups => {
    if (disposed || built) return; built = true;
    if (!def.proxy) makeProxy(fig, (def.proxy = fitProxy(def, groups)));
    const sphere = new THREE.Sphere(new THREE.Vector3(0, def.height * 0.5, 0), def.height * (def.reach || 0.85));
    for (const g of groups) {
      let geo;
      if (g.morphs) {
        const mm = new MorphMesh(g.pos, g.nrm, g.index.subarray(0, g.nfi), g.morphs, g.eyes, g.nf, g.prep ||= MorphMesh.prepare(g.pos, g.index.subarray(0, g.nfi), g.morphs, g.eyes, g.nf));
        const pa = new THREE.BufferAttribute(mm.pos, 3).setUsage(THREE.DynamicDrawUsage), na = new THREE.BufferAttribute(mm.nrm, 3).setUsage(THREE.DynamicDrawUsage);
        geo = shareGeo(g.geo, { position: pa, normal: na }); morphs.push({ mm, pa, na });
      } else geo = shareGeo(g.geo);
      geo.boundingSphere = sphere;
      const mesh = new THREE.SkinnedMesh(geo, lib.material(g, U, def, null, o));
      mesh.name = g.kind; mesh.userData.ranges = g.ranges; mesh.userData.own = !!g.morphs; mesh.userData.piece = g.ex.group; mesh.userData.noShadow = !!g.ex.noshadow || g.kind === 'glass' || g.kind === 'wing' || /cards$/.test(g.ex.group || '');
      mesh.castShadow = !mesh.userData.noShadow; mesh.receiveShadow = true; mesh.boundingSphere = sphere;
      if (g.ex.order) mesh.renderOrder = g.ex.order;
      if (hidden[g.ex.group]) mesh.visible = false;
      root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); meshes.push(mesh);
      if (g.kind === 'groom') {
        groomed = true; mesh.userData.noShadow = !g.ex.shadow; mesh.castShadow = !!g.ex.shadow; mesh.userData.groom = true;
        if (g.ex.shadow && lib.groomDepth) mesh.customDepthMaterial = lib.groomDepth();
        // a second, blended pass softens the edges the cut-out leaves hard
        if (lib.fringe && g.ex.fringe !== false) {
          const fg = shareGeo(geo); fg.boundingSphere = sphere;
          const fm = new THREE.SkinnedMesh(fg, lib.material(g, U, def, null, o, true));
          fm.name = 'fringe'; fm.renderOrder = 1; fm.castShadow = false; fm.receiveShadow = true; fm.boundingSphere = sphere;
          Object.assign(fm.userData, { ranges: g.ranges, fringe: true, own: !!g.morphs, noShadow: true, piece: g.ex.group });
          if (hidden[g.ex.group]) fm.visible = false;
          root.add(fm); fm.bind(skeleton, new THREE.Matrix4()); meshes.push(fm);
        }
      }
      const shells = TUNE.furShells[lib.level] || 0;
      if (g.fur && shells && def.fur) {
        const fg = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) fg.setAttribute(k, geo.attributes[k]); fg.setIndex(g.fur); fg.instanceCount = shells; fg.boundingSphere = sphere;
        const fm = new THREE.SkinnedMesh(fg, lib.material(g, U, def, [def.fur.len, shells, def.fur.density || 12, def.fur.droop ?? 1], o));
        fm.userData.ranges = g.ranges; fm.userData.fur = true; fm.userData.noShadow = true; fm.castShadow = false; fm.receiveShadow = true; fm.boundingSphere = sphere; fm.name = 'fur';
        fm.userData.shells = shells; fm.userData.piece = g.ex.group; U.uBody.value.z = 1;
        root.add(fm); fm.bind(skeleton, new THREE.Matrix4()); meshes.push(fm); furs.push(fm);
      }
    }
    if (EYE && all.head) {
      const E = EYE, sides = (E.one ? ['l'] : ['l', 'r']).filter(s => all['eye_' + s]);
      if (sides.length) {
        let mat = eyeMaterial({ ...E, seed: 3 + (seed % 5) }, U); if (lib.hook) mat = lib.hook(mat, null, def);
        const mesh = new THREE.Mesh(eyeGeometry(lib.level <= 1, sides.length > 1), mat); mesh.name = 'eyes'; mesh.userData.noreceive = true; mesh.receiveShadow = false;
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, all['eye_' + sides[0]].position.y, all['eye_' + sides[0]].position.z), E.r * 6 + 0.05 * def.scale);
        all.head.add(mesh); eyeMesh = mesh;
        sides.forEach((s, i) => {
          const q = new THREE.Quaternion(); if (E.q) q.fromArray(s === 'l' ? E.q : [E.q[0], -E.q[1], -E.q[2], E.q[3]]);
          const base = new THREE.Vector3().setScalar(E.r); if (E.squash) base.multiply(_v.fromArray(E.squash));
          eyes.push({ s, b: all['eye_' + s], q, base, M: mat.userData.cast.uEyeM.value[i], P: mat.userData.cast.uEyeP.value[i], side: s === 'l' ? 1 : -1 }); eyes[i].M.compose(eyes[i].b.position, q, base);
        });
      }
    }
    fxOn = false; applyFx(); setLod(lod); fresh = true;
  };

  function tick(dt, ctx) {
    dt = Math.max(0, dt || 0);
    if (!actor && ctx.g) for (const a of ctx.g.actors?.values?.() || []) if (a.char === def.id && Math.abs(a.pos[0] - root.position.x) < 1e-4 && Math.abs(a.pos[2] - root.position.z) < 1e-4) { actor = fig.actor = a; break; }
    // riders sit away from their actor's position
    if (!actor && ctx.g && o.seed !== undefined) for (const a of ctx.g.actors?.values?.() || []) if (a.char === def.id && a.seed === o.seed && a.mount) { actor = fig.actor = a; break; }
    if (fig.actor && fig.actor !== actor) actor = fig.actor;
    // until the animator passes blended visemes, read them from the line
    const line = actor?.line;
    if (fig.autoLips !== false && !said[2] && line?.visemes && typeof line.visemes === 'object') { face.mouth(said[0], said[1], line.visemes, said[3] ?? line.stress); auto = true; }
    else if (auto) { auto = false; face.mouth(...said); }
    face.life = Math.max(0, +fig.speechLife || 0);
    // effects ease in
    let ch = false; for (const k in fx) { const c = cur[k] || 0; if (c !== fx[k]) { const n = c + (fx[k] - c) * (1 - Math.exp(-TUNE.fxRate * dt)); cur[k] = Math.abs(n - fx[k]) < 0.004 ? fx[k] : n; ch = true; } }
    if (ch) applyFx();
    fig.time = (fig.time || 0) + dt; LIGHT.uTime.value = ctx.g?.time ?? Math.max(LIGHT.uTime.value, fig.time);
    // level of detail from projected height
    let frac = 1; const cam = ctx.camera;
    if (cam) {
      const d = Math.max(0.01, (ctx.dist ?? cam.position.distanceTo(root.position))), h = def.height * root.scale.x;
      frac = h / (d * 2 * Math.tan(((cam.fov || 50) * Math.PI) / 360));
      if (forced === null) { const k = (lib.lodBias || 1) * (o.hero ? 1.3 : 1), f = frac * k, hy = 1.12; let l = lod; const t1 = TUNE.lod1 * (lod >= 1 ? hy : 1), t2 = TUNE.lod2 * (lod >= 2 ? hy : 1); l = f < t2 ? 2 : f < t1 ? 1 : 0; if (l !== lod) setLod(l); }
    }
    for (const f of furs) {
      f.visible = fig.fur !== false && frac > TUNE.furCullFrac && !((cur.dissolve || 0) > 0.3) && !hidden[f.userData.piece];
      const n = Math.max(3, Math.round(f.userData.shells * Math.min(1, 0.2 + frac * 0.8))); f.geometry.instanceCount = n; f.material.userData.cast.uFur.value.y = n;
    }
    // gaze
    const fxBig = Math.max(cur.bigeyes || 0, 0), dz = cur.dizzy || 0;
    // an expression may carry `bigeyes` itself; the effect tops it up
    const held = Math.min(1, (fresh ? face.target.bigeyes : face.cur.bigeyes) || 0), big = Math.max(fxBig, held), more = big - held;
    face.extra = {};
    if (more > 0) { face.extra.bigeyes = more; face.extra.eyeWide = more * (def.face?.bigWide ?? 0.8); face.extra.browInL = face.extra.browInR = more * 0.9; face.extra.frownL = face.extra.frownR = more * 0.3; }
    if (dz > 0) { face.extra.jawOpen = 0.2 * dz; face.extra.smileL = 0.4 * dz; face.extra.browInL = face.extra.browInR = 0.5 * dz; }
    let ty = 0, tp = 0; const head = all.head;
    let target = gazeT;
    if (!target && actor?.gaze && def.autoGaze !== false && !fig.noAutoGaze && all.eye_l && all.eye_l.quaternion.w === 1) { const p = actor.gazePoint?.(); if (p) target = _v.fromArray(p); }
    if (target && head) {
      head.updateWorldMatrix(true, false); _m4.copy(head.matrixWorld).invert(); const p = (target === _v ? _v : _v.copy(target)).applyMatrix4(_m4);
      if (all.eye_l) p.y -= all.eye_l.position.y;
      ty = Math.atan2(p.x, p.z); tp = Math.atan2(p.y, Math.hypot(p.x, p.z));
      if (Math.abs(ty) > 1.9) ty = tp = 0;
      ty = THREE.MathUtils.clamp(ty, -TUNE.gazeMaxYaw, TUNE.gazeMaxYaw); tp = THREE.MathUtils.clamp(tp, -TUNE.gazeMaxPitch, TUNE.gazeMaxPitch);
    }
    const gk = fresh ? 1 : 1 - Math.exp(-TUNE.gazeRate * dt); look[0] += (ty - look[0]) * gk; look[1] += (tp - look[1]) * gk;
    if (fresh) face.snap();
    let ext = 0; if (all.eye_l && all.eye_l.quaternion.w < 0.9999) { _e.setFromQuaternion(all.eye_l.quaternion, 'YXZ'); ext = -_e.x; }
    const W = face.update(dt, look[1] + ext);
    // a jaw bone turned by the animator opens the mouth too
    if (all.jaw && def.jawFromBone !== false) { const a = 2 * Math.atan2(all.jaw.quaternion.x, all.jaw.quaternion.w); if (a > 0.01) W.jawOpen = Math.max(W.jawOpen || 0, a / (def.jawRad || 0.3)); }
    U.uFxD.value.z = Math.min(1, face.ch.blush); U.uFxD.value.w = face.ch.tears;
    const K = face.crease, ck = def.crease ?? 1; U.uCreaseA.value.set(K[0] * ck, K[1] * ck, K[2] * ck, K[3] * ck); U.uCreaseB.value.set(K[4] * ck, K[5] * ck, K[6] * ck, K[7] * ck);
    // distant faces blend less often
    faceWait -= dt;
    if (fresh || (frac > TUNE.faceCullFrac && (faceWait <= 0 || frac > TUNE.faceFullFrac || o.hero))) {
      faceWait = TUNE.faceFarSec;
      for (const m of morphs) if (m.mm.apply(W, fresh)) for (const a of [m.pa, m.na]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.mm.nf * 3); a.needsUpdate = true; }
    }
    const showEyes = !eyesGone && (frac > TUNE.eyeCullFrac || forced !== null);
    if (eyeMesh) eyeMesh.visible = showEyes;
    if (eyeMesh && showEyes) {
      const E = EYE, u = eyeMesh.material.userData.cast, c = face.ch, lim = E.range || 1, sc = 1 + big * (E.big || 0.12) + c.eyeSize;
      for (const e of eyes) {
        let yx = look[0] + face.dart[0] + c.gazeX + face.look[0], yy = look[1] + face.dart[1] + c.gazeY + face.look[1];
        if (dz > 0) { const a = face.t * 9 * e.side; yx += Math.cos(a) * 0.35 * dz; yy += Math.sin(a) * 0.3 * dz; }
        _q.copy(e.b.quaternion).multiply(e.q).multiply(_q2.setFromEuler(_e.set(-yy * lim, yx * lim - e.side * (E.fwd || 0), 0, 'YXZ')));
        e.M.compose(e.b.position, _q, _v.copy(e.base).multiplyScalar(sc)); e.P.setFromMatrix4(_m4.makeRotationFromQuaternion(_q2));
      }
      u.uEye.value.y = THREE.MathUtils.clamp((E.pupil ?? 0.35) + c.pupil * 0.22 + big * (E.bigPupil ?? 0.6), 0, 1.25); u.uEye.value.x = (E.size || 0.5) * (1 + big * (E.bigIris || 0.25)); u.uEye.value.z = (E.slit || 0) * (1 - big);
      u.uLid.value.z = Math.min(1.5, big + c.tears * 0.6 + Math.max(0, c.pupil) * 0.3);
      const bl = W.blinkL || 0; u.uLid.value.x = (E.lidTop ?? 0.42) + (W.eyeWide || 0) * 0.25 + big * 0.3 - bl * 0.6;
      if (E.open) {
        const [t0, b0] = E.open, meet = -b0 + (t0 + b0) * 0.28, wide = (W.eyeWide || 0) * 0.5 + (W.browUpL || 0) * 0.22 + big * 0.6;
        const cu = Math.max(bl, 0) + (W.squintL || 0) * 0.18 + (W.browDnL || 0) * 0.12 - wide, cl = Math.max(bl, (W.squintL || 0) * 0.55 + (W.cheekL || 0) * 0.3) - (W.eyeWide || 0) * 0.4;
        u.uOpen.value.x = t0 + (meet - t0) * Math.min(1, cu); u.uOpen.value.y = b0 + (-meet - b0) * Math.min(1, cl);
      }
    }
    // secondary motion
    if (def.ears) earPose(dt, W);
    motion.flutter += ((actor && (actor.mode === 'fly' || /fly|hover|takeoff/.test(actor.pose) || actor.speed > 0.5) ? 1 : def.hover ? 0.7 : 0.15) - motion.flutter) * (1 - Math.exp(-5 * dt));
    if (motion.hat) {
      const want = fig.hatOff ?? (actor?.pose === 'beg' || (actor?.move?.name === 'hat_off') ? 1 : 0);
      motion.hatOff = fresh ? want : motion.hatOff + (want - motion.hatOff) * (1 - Math.exp(-TUNE.hatRate * dt));
    }
    motion.amount = fig.motionAmount ?? 1;
    const live = frac > TUNE.simCullFrac && lib.level > 0 || !!o.hero && lib.level > 0;
    if (!live && motion.init) motion.reset();
    motion.update(dt, ctx, live || !!fig.forceSim);
    if (groomed && head && live) sway(dt, head, ctx);
    if (built) fresh = false;
  }

  // loose strands trail behind the head on a damped spring
  const swP = new THREE.Vector3(), swV = new THREE.Vector3(), swX = new THREE.Vector3(), swL = new THREE.Vector3(); let swOn = false;
  function sway(dt, head, ctx) {
    head.updateWorldMatrix(true, false); _v.setFromMatrixPosition(head.matrixWorld);
    const lim = TUNE.swayMax * def.height / 1.8;
    if (!swOn || fresh || _v.distanceTo(swL) > TUNE.teleportM) { swL.copy(_v); swP.set(0, 0, 0); swV.set(0, 0, 0); swOn = true; }
    if (dt > 0) {
      const h = Math.min(dt, 0.05); swP.add(swX.subVectors(swL, _v).multiplyScalar(TUNE.swayGain)); swL.copy(_v);
      const k = TUNE.swayK; swV.addScaledVector(swP, -k * h).multiplyScalar(Math.exp(-TUNE.swayDamp * h)); swP.addScaledVector(swV, h);
      if (swP.length() > lim) swP.setLength(lim);
    }
    _m4.copy(root.matrixWorld).invert(); swX.copy(swP).add(_v).applyMatrix4(_m4).sub(_v.applyMatrix4(_m4));
    const w = typeof ctx.wind === 'number' ? ctx.wind : 0.15;
    const ik = 1 / (def.k || 1); U.uSway.value.set(swX.x * ik, swX.y * ik, swX.z * ik, lim * ik * TUNE.swayAir * (0.4 + w * 2) * (fig.motionAmount ?? 1));
  }

  // ears react to mood and twitch now and then
  let twitch = 2 + rand() * 5, tw = 0, twSide = 0; const ep = [0, 0];
  function earPose(dt, W) {
    const E = def.ears; twitch -= dt; if (twitch < 0) { twitch = TUNE.earTwitchEverySec[0] + rand() * (TUNE.earTwitchEverySec[1] - TUNE.earTwitchEverySec[0]); tw = 1; twSide = rand() < 0.5 ? 0 : 1; }
    tw = Math.max(0, tw - dt * 4);
    const down = Math.min(1, ((W.frownL || 0) + (W.browInL || 0)) * 0.7), back = Math.min(1, (W.browDnL || 0) * 0.9 + (W.sneer || 0) * 0.4), up = Math.min(1, (W.browUpL || 0) + (W.eyeWide || 0) * 0.6);
    ep[0] += (down - up * 0.6 - ep[0]) * (1 - Math.exp(-8 * dt)); ep[1] += (back - ep[1]) * (1 - Math.exp(-8 * dt));
    if (fresh) { ep[0] = down - up * 0.6; ep[1] = back; }
    for (const c of motion.chains) {
      const s = c.h.ear; if (!s) continue; const k = (s > 0 ? 0 : 1) === twSide ? Math.sin(tw * 12) * tw * 0.35 : 0;
      const D = E.down || [0, 0, -0.5], B = E.back || [0, -0.6, 0];
      c.pose = [D[0] * ep[0] + B[0] * ep[1] + k, s * (D[1] * ep[0] + B[1] * ep[1]), s * (D[2] * ep[0] + B[2] * ep[1] + k)];
      if (E.tuck) { const u = hidden.hat ? 0 : 1 - motion.hatOff, T = E.tuck; c.pose = [c.pose[0] * (1 - u) + T[0] * u, c.pose[1] * (1 - u) + s * T[1] * u, c.pose[2] * (1 - u) + s * T[2] * u]; c.root.scale.setScalar(1 - u * (1 - (T[3] ?? 1))); }
    }
  }
  return fig;
}
