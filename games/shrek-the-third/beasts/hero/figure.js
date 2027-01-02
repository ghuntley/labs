// Assembles a posable hero body from a look definition and loaded packs. Adapted from the Shrek 2 cast runtime.
import * as THREE from '../../vendor/three.module.min.js';
import { tangents, flow } from './pack.js';
import { figureUniforms, LIGHT } from './shade.js';
import { eyeGeometry, eyeMaterial } from './eyes.js';
import { Face, MorphMesh, rng } from './face.js';
import { Motion, tuckBones } from './motion.js';
import { TUNE } from './tuning.js';

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

// Merge parts that share textures and kind into one set of buffers bound to the look's skeleton.
export function assemble(def, parts) {
  const bi = {}; def.bones.forEach((b, i) => (bi[b[0]] = i));
  // legs below the hip joints move onto stand-in bones; garments above keep the real ones
  const tuck = tuckBones(def), tb = {}; let hipY = 0;
  if (tuck) { tuck.forEach((n, i) => (tb[bi[n]] = def.bones.length + i)); hipY = def.bones[bi.thigh_l][3]; }
  const groups = new Map();
  for (const p of parts) {
    const kind = p.morphs ? 'face' : p.kind || 'body', key = kind + '|' + (p.pack.tex || '') + '|' + (p.ex.group || '');
    if (!groups.has(key)) groups.set(key, { kind, pack: p.pack, list: [], ex: p.ex });
    groups.get(key).list.push(p);
  }
  const out = [];
  for (const g of groups.values()) {
    let n = 0; const nl = [0, 0, 0];
    const lodOf = (p, l) => (l === 0 ? p.index : p.lods[Math.min(l, p.lods.length) - 1] || p.index);
    for (const p of g.list) { n += p.n; for (let l = 0; l < 3; l++) nl[l] += (p.ex.maxLod !== undefined && l > p.ex.maxLod) ? 0 : lodOf(p, l).length; }
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), duv = new Float32Array(n * 2), tan = new Float32Array(n * 4);
    const si = new Uint16Array(n * 4), sw = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), index = new (n > 65535 ? Uint32Array : Uint16Array)(nl[0] + nl[1] + nl[2]);
    const at = [0, nl[0], nl[0] + nl[1]], morphs = {}; let o = 0; const eyes = [];
    const col = g.ex.strand ? new Uint8Array(n * 4) : null, wreg = g.list.some(p => p.wreg) ? new Uint8Array(n * 4) : null;
    for (const p of g.list) {
      pos.set(p.pos, o * 3); nrm.set(p.nrm, o * 3); sw.set(p.weights, o * 4); surf.set(p.surf, o * 4);
      const puv = new Float32Array(p.n * 2); for (let i = 0; i < p.n * 2; i++) puv[i] = p.uv[i] / 65535; uv.set(puv, o * 2);
      const uvm = p.pack.uvm || 1;
      for (let i = 0; i < p.n * 2; i++) duv[o * 2 + i] = p.duv ? p.duv[i] / 2048 : puv[i] * uvm;
      if (col) { if (p.col) col.set(p.col, o * 4); tan.set(p.tan || (p.tan = flow(p.pos, p.nrm, duv.subarray(o * 2, (o + p.n) * 2), p.index, p.n)), o * 4); }
      else tan.set(p.tan || (p.tan = tangents(p.pos, p.nrm, puv, p.index, p.n)), o * 4);
      if (wreg && p.wreg) wreg.set(p.wreg, o * 4);
      const map = p.bones.map(b => bi[b] ?? bi[def.alias?.[b]] ?? 0);
      for (let i = 0; i < p.n * 4; i++) si[o * 4 + i] = map[p.joints[i]];
      if (tuck) for (let i = 0; i < p.n * 4; i++) { const j = si[o * 4 + i]; if (tb[j] !== undefined && p.pos[(i >> 2) * 3 + 1] < hipY) si[o * 4 + i] = tb[j]; }
      for (let l = 0; l < 3; l++) { if (p.ex.maxLod !== undefined && l > p.ex.maxLod) continue; const I = lodOf(p, l); for (let i = 0; i < I.length; i++) index[at[l] + i] = I[i] + o; at[l] += I.length; }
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
    if (col) geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
    if (wreg) geo.setAttribute('aWreg', new THREE.BufferAttribute(wreg, 4, true));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const ranges = [[0, nl[0]], [nl[0], nl[1]], [nl[0] + nl[1], nl[2]]];
    geo.setDrawRange(0, nl[0]);
    let fur = null; for (let i = 0; i < n; i++) if (surf[i * 4] === 7 && surf[i * 4 + 2] > 10) { fur = []; break; }
    if (fur) {
      // shells cover only furred triangles, on the middle level of detail
      const r = ranges[1], F = (i) => surf[i * 4] === 7 && surf[i * 4 + 2] > 10;
      for (let i = r[0]; i < r[0] + r[1]; i += 3) if (F(index[i]) || F(index[i + 1]) || F(index[i + 2])) fur.push(index[i], index[i + 1], index[i + 2]);
      fur = new THREE.BufferAttribute(new index.constructor(fur), 1);
    }
    out.push({ kind: g.kind, pack: g.pack, ex: g.ex, geo, ranges, pos, nrm, index: index.subarray(0, nl[0]), morphs: g.kind === 'face' ? M : null, eyes, fur, tris: nl.map(x => x / 3) });
  }
  return out;
}

function shareGeo(src, own) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, own?.[k] || src.attributes[k]);
  g.setIndex(src.index); g.setDrawRange(src.drawRange.start, src.drawRange.count); return g;
}

export function makeSkeleton(def) {
  const all = {}, list = [], inv = [], world = {};
  for (const [n, p, x, y, z] of def.bones) {
    const b = new THREE.Bone(); b.name = n; world[n] = [x, y, z];
    const q = p ? world[p] : [0, 0, 0]; b.position.set(x - q[0], y - q[1], z - q[2]); if (p) all[p].add(b);
    all[n] = b; list.push(b); inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  }
  return { all, list, inv };
}

// One posed instance of a look. The solver in rt/figure.js moves `all`; this adds meshes, face, eyes and secondary motion.
export function createBody(def, lib, o = {}) {
  const root = new THREE.Group(); root.name = 'body';
  const { all, list, inv } = makeSkeleton(def), helpers = def.helpers || {};
  const bones = {};
  for (const b of list) { if (!b.parent) root.add(b); if (!helpers[b.name]) bones[b.name] = b; }
  const seed = o.seed ?? 1, rand = rng(seed + 7);
  const U = figureUniforms({ height: def.height, seed: (seed % 17) * 0.37, sss: def.sss, glow: def.glow });
  const face = new Face({ seed, ...(def.face || {}) });
  const meshes = [], morphs = [], eyes = [], furs = [], fibres = [], look = [0, 0]; let near = 1;
  let built = false, lod = lib.minLod || 0, fxOn = false, disposed = false, fresh = true, shells = 0, furK = 0;
  const shadows = !lib.R?.q || !!lib.R.q.shadows;

  const fig = {
    root, bones, all, def, face, U, meshes, eyes, furs, fibres, morphs, look,
    big: 0, dizzy: 0, jaw: 0, blush: 0, hatOff: 0, perk: 0, amount: 1, live: true, near: true,
    get loaded() { return built; }, get lod() { return lod; },
    setLod(l) { lod = l; for (const m of meshes) { if (m.userData.fur || m.userData.fibres) continue; const r = m.userData.ranges[l]; m.geometry.setDrawRange(r[0], r[1]); } fig.setFibres(near); },
    // k: share of the close-up strands shown
    setFibres(k) {
      near = k;
      for (const m of fibres) { const g = m.userData.fibres, n = lod === 0 ? Math.round(g.count * Math.min(1, k * 1.5)) : 0; m.visible = n > 0; m.geometry.setDrawRange(0, n * g.per); m.material.userData.cast.uFibre.value.z = Math.min(1, k * 2); }
    },
    setFur(k, n) {
      furK = k; shells = n;
      for (const f of furs) {
        f.visible = k > 0.01 && n > 0; if (!f.visible) continue;
        f.geometry.instanceCount = n; const u = f.material.userData.cast.uFur.value; u.x = def.fur.len * k; u.y = n;
      }
    },
    // F: { flash, glow, magic, wet, mud, soot, ghost, blush, gloweyes, stink, frizz }
    effects(F) {
      const any = F.flash + F.glow + F.magic + F.wet + F.mud + F.soot + F.ghost + F.stink > 0.001;
      U.uFxA.value.set(F.glow, F.magic * 0.6, F.magic, 0); U.uFxB.value.set(F.wet, F.mud, F.soot, F.stink); U.uFxC.value.set(F.flash, F.ghost, F.frizz, F.gloweyes);
      fig.blush = F.blush;
      if (any !== fxOn) { fxOn = any; for (const m of meshes) { const mt = m.material; if (!mt.userData.cast?.uSurfMap) continue; if (any) mt.defines.CAST_FX = ''; else delete mt.defines.CAST_FX; mt.needsUpdate = true; } }
    },
    reset() { motion.reset(); face.snap(); fresh = true; },
    tris() { let t = 0, f = 0; for (const m of meshes) { if (m.userData.fibres) { if (m.visible) f += m.geometry.drawRange.count / 3; } else if (m.userData.fur) { if (m.visible) f += m.geometry.index.count / 3 * m.geometry.instanceCount; } else t += m.userData.ranges[lod][1] / 3; } return [t, f]; },
    build(groups) {
      if (disposed || built) return; built = true;
      const sphere = new THREE.Sphere(new THREE.Vector3(0, def.height * 0.5, 0), def.height * (def.reach || 1.3));
      const maxShells = TUNE.furShells[lib.level] || 0;
      for (const g of groups) {
        let geo;
        if (g.fibres) {
          geo = shareGeo(g.geo); geo.boundingSphere = sphere;
          const fm = new THREE.SkinnedMesh(geo, lib.material(g, U, def)); fm.name = 'fibres'; fm.userData.fibres = g; fm.userData.piece = 'fibres'; fm.userData.ranges = g.ranges;
          fm.castShadow = false; fm.receiveShadow = true; fm.boundingSphere = sphere; if (fxOn) fm.material.defines.CAST_FX = '';
          root.add(fm); fm.bind(skeleton, new THREE.Matrix4()); meshes.push(fm); fibres.push(fm); continue;
        }
        if (g.morphs) {
          const mm = new MorphMesh(g.pos, g.nrm, g.index, g.morphs, g.eyes);
          const pa = new THREE.BufferAttribute(mm.pos, 3).setUsage(THREE.DynamicDrawUsage), na = new THREE.BufferAttribute(mm.nrm, 3).setUsage(THREE.DynamicDrawUsage);
          geo = shareGeo(g.geo, { position: pa, normal: na }); morphs.push({ mm, pa, na });
        } else geo = shareGeo(g.geo);
        geo.boundingSphere = sphere;
        const mesh = new THREE.SkinnedMesh(geo, lib.material(g, U, def));
        mesh.name = g.kind; mesh.userData.ranges = g.ranges; mesh.userData.own = !!g.morphs; mesh.userData.piece = g.ex.group;
        mesh.castShadow = shadows && !g.ex.noshadow && g.kind !== 'glass' && g.kind !== 'wing' && !/cards$/.test(g.ex.group || ''); mesh.receiveShadow = true; mesh.boundingSphere = sphere;
        if (g.ex.order) mesh.renderOrder = g.ex.order;
        if (mesh.material.userData.depth) mesh.customDepthMaterial = mesh.material.userData.depth;
        if (fxOn && mesh.material.userData.cast?.uSurfMap) mesh.material.defines.CAST_FX = '';
        root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); meshes.push(mesh);
        if (g.fur && maxShells && def.fur) {
          const fg = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) fg.setAttribute(k, geo.attributes[k]); fg.setIndex(g.fur); fg.instanceCount = maxShells; fg.boundingSphere = sphere;
          const fm = new THREE.SkinnedMesh(fg, lib.material(g, U, def, [def.fur.len, maxShells, def.fur.density || 12, def.fur.droop ?? 1]));
          fm.userData.ranges = g.ranges; fm.userData.fur = true; fm.castShadow = false; fm.receiveShadow = true; fm.boundingSphere = sphere; fm.name = 'fur'; fm.userData.piece = g.ex.group;
          if (fxOn) fm.material.defines.CAST_FX = '';
          U.uBody.value.z = 1;
          root.add(fm); fm.bind(skeleton, new THREE.Matrix4()); meshes.push(fm); furs.push(fm);
        }
      }
      if (def.eyes) for (const s of ['l', 'r']) {
        const E = def.eyes, b = all['eye_' + s]; if (!b) continue;
        const pivot = new THREE.Group(), aim = new THREE.Group(); b.add(pivot); pivot.add(aim);
        if (E.q) pivot.quaternion.fromArray(s === 'l' ? E.q : [E.q[0], -E.q[1], -E.q[2], E.q[3]]);
        const mesh = new THREE.Mesh(eyeGeometry(lib.level === 0), eyeMaterial({ ...E, seed: s === 'l' ? 3 : 8, side: s === 'l' ? 1 : -1 }, U, lib.R));
        mesh.userData.s3r = 1; mesh.scale.setScalar(E.r); if (E.squash) mesh.scale.multiply(_v.fromArray(E.squash)); aim.add(mesh); mesh.receiveShadow = false;
        if (E.fwd) aim.rotation.y = (s === 'l' ? -1 : 1) * E.fwd;
        eyes.push({ s, b, pivot, aim, mesh, base: mesh.scale.clone(), side: s === 'l' ? 1 : -1 });
      }
      fig.setLod(lod); fig.setFur(furK, shells); fresh = true;
    },
    update(dt, ctx) { tick(Math.max(0, dt || 0), ctx); },
    dispose() {
      disposed = true; root.removeFromParent(); skeleton.dispose();
      for (const m of meshes) { m.material.userData.depth?.dispose(); m.material.dispose(); if (m.userData.own) { for (const k in m.geometry.attributes) if (k !== 'position' && k !== 'normal') m.geometry.deleteAttribute(k); m.geometry.setIndex(null); m.geometry.dispose(); } }
      for (const e of eyes) e.mesh.material.dispose();
    },
  };
  const tuck = tuckBones(def), motion = fig.motion = new Motion(fig, helpers, { seed, height: def.height, colliders: def.colliders, tuck });
  const skin = tuck ? [...list, ...tuck.map((n, i) => motion.tuck?.[i].bone || all[n])] : list;
  const skeleton = fig.skeleton = new THREE.Skeleton(skin, tuck ? [...inv, ...tuck.map(n => inv[list.indexOf(all[n])].clone())] : inv);

  function tick(dt, ctx) {
    fig.time = (fig.time || 0) + dt; LIGHT.uCTime.value = ctx.time ?? Math.max(LIGHT.uCTime.value, fig.time);
    const dz = fig.dizzy;
    // an expression may carry `bigeyes` itself; the effect tops it up
    const held = Math.min(1, (fresh ? face.target.bigeyes : face.cur.bigeyes) || 0), big = Math.max(fig.big, held), more = big - held;
    const X = face.extra = {};
    if (more > 0) { X.bigeyes = more; X.eyeWide = more * (def.face?.bigWide ?? 0.8); X.browInL = X.browInR = more * 0.9; X.frownL = X.frownR = more * 0.3; }
    if (fig.jaw > 0) X.jawOpen = fig.jaw;
    if (fig.tongue > 0.01) X.tongue = fig.tongue;
    if (fresh) face.snap();
    const W = face.update(dt, look[1]);
    U.uFxD.value.z = Math.min(1, Math.max(face.ch.blush, fig.blush)); U.uFxD.value.x = fig.blush; U.uFxD.value.w = face.ch.tears;
    if (fig.near || fresh) for (const m of morphs) if (m.mm.apply(W, fresh)) { m.pa.needsUpdate = true; m.na.needsUpdate = true; }
    for (const e of eyes) {
      const E = def.eyes, u = e.mesh.material.userData.cast, c = face.ch;
      let yx = look[0] + face.dart[0] + c.gazeX + face.look[0], yy = look[1] + face.dart[1] + c.gazeY + face.look[1];
      if (dz > 0) { const a = face.t * 9 * e.side; yx += Math.cos(a) * 0.35 * dz; yy += Math.sin(a) * 0.3 * dz; }
      const lim = E.range || 1; e.aim.rotation.set(-yy * lim, yx * lim - e.side * (E.fwd || 0), 0, 'YXZ');
      const sc = 1 + big * (E.big || 0.12) + c.eyeSize; e.mesh.scale.copy(e.base).multiplyScalar(sc); e.mesh.position.z = (E.r * (big * (E.bigPush || 0)));
      u.uEye.value.y = THREE.MathUtils.clamp((E.pupil ?? 0.35) + c.pupil * 0.22 + big * (E.bigPupil ?? 0.6), 0, 1.25); u.uEye.value.x = (E.size || 0.5) * (1 + big * (E.bigIris || 0.25)); u.uEye.value.z = (E.slit || 0) * (1 - big);
      u.uLid.value.z = Math.min(1.5, big + c.tears * 0.6 + Math.max(0, c.pupil) * 0.3);
      // how far each lid has closed, mirroring FaceRig.lids in the build toolkit
      const S = e.s.toUpperCase(), g = k => W[k + S] || 0, bl = g('blink'), sq = g('squint'), dn = g('browDn'), bi = g('browIn'), bu = g('browUp'), wd = W.eyeWide || 0;
      u.uLid.value.x = Math.min(1, bl + sq * 0.18 + dn * 0.12 + bi * 0.05 - bu * 0.22 - wd * 0.5);
      u.uLid.value.y = Math.min(1, bl + sq * 0.55 + dn * 0.1 + g('cheek') * 0.3 - bu * 0.05 - wd * 0.4);
      u.uOpen.value.w = (dn - bi) * (E.lidTilt ?? 1);
      e.mesh.updateWorldMatrix(true, false);
      e.pivot.matrixWorld.decompose(_v, _q, _s); u.uHeadInv.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q)).transpose();
      e.mesh.matrixWorld.decompose(_v, _q, _s); u.uEyeRot.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q));
    }
    motion.hatOff = fresh ? fig.hatOff : motion.hatOff + (fig.hatOff - motion.hatOff) * (1 - Math.exp(-TUNE.hatRate * dt));
    if (def.ears) earPose(dt, W);
    motion.amount = fig.amount;
    if (!fig.live && motion.init) motion.reset();
    motion.update(dt, ctx, fig.live);
    if (built) fresh = false;
  }

  // ears react to mood and twitch now and then
  let twitch = 2 + rand() * 5, tw = 0, twSide = 0; const ep = [0, 0];
  function earPose(dt, W) {
    const E = def.ears; twitch -= dt; if (twitch < 0) { twitch = TUNE.earTwitchEverySec[0] + rand() * (TUNE.earTwitchEverySec[1] - TUNE.earTwitchEverySec[0]); tw = face.auto ? 1 : 0; twSide = rand() < 0.5 ? 0 : 1; }
    tw = Math.max(0, tw - dt * 4);
    const down = Math.min(1, ((W.frownL || 0) + (W.browInL || 0)) * 0.7 + Math.max(0, -fig.perk)), back = Math.min(1, (W.browDnL || 0) * 0.9 + (W.sneer || 0) * 0.4), up = Math.min(1, (W.browUpL || 0) + (W.eyeWide || 0) * 0.6 + Math.max(0, fig.perk));
    ep[0] += (down - up * 0.6 - ep[0]) * (1 - Math.exp(-8 * dt)); ep[1] += (back - ep[1]) * (1 - Math.exp(-8 * dt));
    if (fresh) { ep[0] = down - up * 0.6; ep[1] = back; }
    for (const c of motion.chains) {
      const s = c.h.ear; if (!s) continue; const k = (s > 0 ? 0 : 1) === twSide ? Math.sin(tw * 12) * tw * 0.35 : 0;
      const D = E.down || [0, 0, -0.5], B = E.back || [0, -0.6, 0], P = c.pose ||= [0, 0, 0];
      P[0] = D[0] * ep[0] + B[0] * ep[1] + k; P[1] = s * (D[1] * ep[0] + B[1] * ep[1]); P[2] = s * (D[2] * ep[0] + B[2] * ep[1] + k);
      if (E.tuck) { const u = 1 - motion.hatOff, T = E.tuck; P[0] = P[0] * (1 - u) + T[0] * u; P[1] = P[1] * (1 - u) + s * T[1] * u; P[2] = P[2] * (1 - u) + s * T[2] * u; c.root.scale.setScalar(1 - u * (1 - (T[3] ?? 1))); }
    }
  }
  return fig;
}
