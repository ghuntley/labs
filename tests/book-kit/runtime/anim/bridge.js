// Host bridge: drives a kit figure from a game's own skeleton (or the reverse).
import * as THREE from '../three.js';
import { BONES } from '../core/rig.js';
import { clamp, lerp, qid, qcopy, qmul, qinvmul, qmulinv, qnlerp, qslerp, qrot, qirot, qfromto, qalign, qaxis, qangle } from './math.js';
import { BODY, B, NB, PAR, HC, NCH, Pose, Skel, weights, driveTwist } from './skeleton.js';
import { Hands, setHand } from './hands.js';

// ------------------------------------------------------------------ naming
const CORE = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head'], LIMBK = ['clav', 'ua', 'fa', 'hand', 'th', 'sh', 'ft', 'toe'];
function table(core, limb, fmt, extra = {}) {
  const m = {}; CORE.forEach((k, i) => { if (core[i]) m[k] = core[i]; });
  for (const s of 'LR') LIMBK.forEach((k, i) => { if (limb[i]) m[k + s] = fmt(s, limb[i]); });
  return { map: m, ...extra };
}
const side = s => (s === 'L' ? 'Left' : 'Right');
const KITN = table(CORE, LIMBK, (s, v) => v + s);
const UPPERN = table(['hips', 'spine', 'chest', 'upper', 'neck', 'head'], LIMBK, (s, v) => v + s);
const VRMN = table(['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'], ['shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'], (s, v) => v + s);
const BIP = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'], BIPC = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
const MIX = ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'], MIXC = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
const N26 = BONES.slice(0, 26);

export const PRESETS = {
  kit: KITN, 'red-rising': KITN, 'left-hand-of-darkness': KITN, neuromancer: KITN,
  'howling-dark': UPPERN, antimemetics: UPPERN, 'snow-crash': UPPERN,
  recursion: { ...KITN, names: N26 }, eisenhorn: { ...KITN, names: N26 },
  'wrinkle-in-time': VRMN, 'children-of-men': VRMN,
  'the-martian': table(BIPC, BIP, (s, v) => `${s} ${v}`),
  biped: table(BIPC.map(n => 'Bip01 ' + n), BIP, (s, v) => `Bip01 ${s} ${v}`),
  ue: table(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'], (s, v) => `${v}_${s.toLowerCase()}`),
  mixamo: table(MIXC.map(n => 'mixamorig' + n), MIX, (s, v) => `mixamorig${side(s)}${v}`),
  humanik: table(MIXC, MIX, (s, v) => side(s) + v),
  vrm: table(['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'], ['Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes'], (s, v) => s.replace('L', 'left').replace('R', 'right') + v),
};
const key = n => String(n).replace(/^.*[:|]/, '').replace(/^mixamorig\d*[:_]?/i, '').replace(/^Bip0?\d+[ _]?/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function split(n) {
  n = String(n).replace(/^.*[:|]/, '').replace(/^(Bip0?\d|DEF|ORG|mixamorig\d*|Armature|J_Bip|CC_Base)[ _\-.:]*/i, '');
  const pats = [[/left/i, 'L'], [/right/i, 'R'], [/(^|[ _.\-])[lL]($|[ _.\-])/, 'L'], [/(^|[ _.\-])[rR]($|[ _.\-])/, 'R'], [/(?<=[a-z0-9])L$/, 'L'], [/(?<=[a-z0-9])R$/, 'R'], [/^L(?=[A-Z])/, 'L'], [/^R(?=[A-Z])/, 'R']];
  let s = '';
  for (const [p, sd] of pats) if (p.test(n)) { s = sd; n = n.replace(p, ' '); break; }
  return [s, n.toLowerCase().replace(/[^a-z0-9]/g, '')];
}
const PATS = { clav: /clav|collar|shoulder/, ua: /upperarm|uparm|^arm$|^ua$|humerus/, fa: /forearm|lowerarm|loarm|elbow|^fa$/, hand: /^hand|wrist/, th: /thigh|upleg|upperleg|^th$|femur|^leg$|^hip$/, sh: /calf|shin|lowerleg|knee|^sh$|loleg/, ft: /foot|ankle|^ft$/, toe: /toe|ball/ };
const SKIP = /twist|roll|end$|nub|tip|leaf|^ik|pole|target|ctrl|helper|weapon|prop|attach|socket/;

// ------------------------------------------------------------------ finding the host skeleton
function hostOf(src) {
  const h = { actor: null, root: null, bones: [], names: null, skel: null, meshes: [], map: null, rest: null };
  let o = src;
  // a plain descriptor; actor objects may carry fields of the same names
  if (o && Object.getPrototypeOf(o) === Object.prototype && (o.host || ((o.map || o.names || o.rest) && !o.bones))) { h.names = o.names || null; h.map = o.map || null; h.rest = o.rest || null; h.root = o.root || null; o = o.host || o; }
  if (Array.isArray(o)) h.bones = o;
  else if (o.isSkeleton) { h.skel = o; h.bones = o.bones; }
  else if (o.isSkinnedMesh) { h.skel = o.skeleton; h.bones = o.skeleton.bones; h.meshes = [o]; h.root ||= o; }
  else {
    if (!o.isObject3D) { h.actor = o; h.root ||= o.root || o.object || o.group || o.mesh; if (Array.isArray(o.bones) && o.bones[0]?.isObject3D) h.bones = o.bones; else if (o.bones && typeof o.bones === 'object') h.bones = Object.values(o.bones).filter(b => b?.isObject3D); h.skel = o.skel || o.skeleton || o.mesh?.skeleton || null; }
    else h.root ||= o;
    h.root?.traverse(c => { if (c.isSkinnedMesh) h.meshes.push(c); });
    if (o.mesh?.isSkinnedMesh && !h.meshes.includes(o.mesh)) h.meshes.push(o.mesh);
    h.skel ||= h.meshes[0]?.skeleton || null;
    if (!h.bones.length) { if (h.skel) h.bones = h.skel.bones; else h.root?.traverse(c => { if (c.isBone) h.bones.push(c); }); }
    if (!h.bones.length && h.root) h.root.traverse(c => { if (c !== h.root && c.name) h.bones.push(c); });
  }
  if (!h.bones.length) throw new Error('anim.follow: no bones found on the host');
  // the frame that holds the skeleton
  const set = new Set(h.bones); let top = h.bones[0];
  while (top.parent && set.has(top.parent)) top = top.parent;
  h.frame = top.parent || h.root || top;
  h.root ||= h.frame;
  h.flat = h.bones.length > 8 && h.bones[1].parent === top.parent && h.bones[2].parent === top.parent;
  if (!h.names) {
    h.names = h.bones.map(b => b.name || '');
    if (!h.names.some(Boolean)) {
      if (h.actor?.bone) { const guess = [...N26, 'upper', 'jaw']; h.names = h.bones.map(() => ''); for (const n of guess) { let b; try { b = h.actor.bone(n); } catch { b = null; } const i = h.bones.indexOf(b); if (i >= 0) h.names[i] = n; } }
      if (!h.names.some(Boolean) && (h.bones.length === 26 || (h.flat && h.bones.length > 26))) h.names = h.bones.map((b, i) => N26[i] || '');
    }
  }
  return h;
}

function mapNames(h, preset) {
  const byKey = new Map(h.names.map((n, i) => [key(n), i]));
  const score = p => Object.values(p.map).filter(n => byKey.has(key(n))).length;
  let P = preset && preset !== 'auto' ? PRESETS[preset] : null, name = P ? preset : null;
  if (!P || score(P) < 12) {
    let best = 0; P = null;
    for (const k in PRESETS) { const s = score(PRESETS[k]); if (s > best) { best = s; P = PRESETS[k]; name = k; } }
    if (best < 14) { P = null; name = 'auto'; }
  }
  const m = {};
  if (P) { for (const k in P.map) { const i = byKey.get(key(P.map[k])); if (i !== undefined) m[k] = i; } }
  else {
    const info = h.names.map(split), idx = new Map(h.bones.map((b, i) => [b, i]));
    const par = i => idx.get(h.bones[i]?.parent) ?? -1;
    const anc = i => { const a = []; while (i >= 0) { a.push(i); i = par(i); } return a; };
    for (const s of 'LR') {
      const cand = info.map((v, i) => i).filter(i => info[i][0] === s && !SKIP.test(info[i][1]));
      const g = {}; for (const k of LIMBK) { const i = cand.find(i => PATS[k].test(info[i][1])); if (i !== undefined) g[k] = i; }
      if (g.fa !== undefined && g.ua === undefined) g.ua = par(g.fa);
      if (g.clav === g.ua) delete g.clav;
      if (g.sh === undefined && g.ft !== undefined) { g.sh = par(g.ft); if (g.th === g.sh || g.th === undefined) g.th = par(g.sh); }
      if (g.fa === undefined && g.ua !== undefined && g.hand !== undefined) g.fa = par(g.hand);
      for (const k in g) if (g[k] >= 0) m[k + s] = g[k];
    }
    const named = re => info.findIndex(([s, st]) => !s && re.test(st));
    let head = named(/^head\d*$/); if (head < 0) head = named(/head/);
    if (m.thL !== undefined && m.thR !== undefined && head >= 0) {
      const r = new Set(anc(m.thR)); let hips = anc(m.thL).find(i => r.has(i));
      if (hips === undefined) hips = named(/hips|pelvis|root/);
      m.hips = hips; m.head = head;
      let chain = anc(head).slice(1); const at = chain.indexOf(hips); chain = (at >= 0 ? chain.slice(0, at) : chain).reverse();
      const top = anc(m.clavL ?? m.uaL ?? -1), chest = top.find(i => chain.includes(i)) ?? chain[chain.length - 1];
      if (chest !== undefined) {
        m.chest2 = chest; const ci = chain.indexOf(chest), below = chain.slice(0, ci);
        if (chain[ci + 1] !== undefined) m.neck = chain[ci + 1];
        if (below.length >= 2) { m.spine = below[0]; m.chest = below[below.length >> 1]; } else if (below.length) m.chest = below[0];
      }
    }
  }
  if (!h.map && ['hips', 'head', 'uaL', 'handL', 'thL', 'ftL', 'handR', 'ftR'].some(k => m[k] === undefined || m[k] < 0)) {
    const g = mapShape(h); if (g) { for (const k in m) delete m[k]; Object.assign(m, g); name = 'shape'; }
  }
  if (h.map) for (const k in h.map) { const v = h.map[k]; const i = typeof v === 'number' ? v : typeof v === 'string' ? (h.names.includes(v) ? h.names.indexOf(v) : byKey.get(key(v))) : h.bones.indexOf(v); if (i >= 0) m[k] = i; }
  return { m, preset: name };
}

// Map a rig whose names say nothing, from the shape of its hierarchy.
function mapShape(h) {
  const n = h.bones.length, idx = new Map(h.bones.map((b, i) => [b, i])), kids = h.bones.map(() => []), par = h.bones.map(() => -1);
  h.bones.forEach((b, i) => { for (let p = b.parent; p; p = p.parent) if (idx.has(p)) { par[i] = idx.get(p); kids[par[i]].push(i); break; } });
  const P = h.bones.map((b, i) => {
    const j = h.skel ? h.skel.bones.indexOf(b) : -1, M = new THREE.Matrix4();
    if (j >= 0) M.copy(h.skel.boneInverses[j]).invert(); else M.copy(b.matrixWorld);
    return new THREE.Vector3().setFromMatrixPosition(M);
  });
  const size = new Array(n).fill(0), depth = new Array(n).fill(0);
  const count = i => { size[i] = 1; for (const c of kids[i]) { count(c); size[i] += size[c]; depth[i] = Math.max(depth[i], depth[c] + 1); } };
  const roots = par.map((p, i) => i).filter(i => par[i] < 0); roots.forEach(count);
  const chain = i => { const c = [i]; while (kids[c[c.length - 1]].length && kids[c[c.length - 1]].length < 3) c.push(kids[c[c.length - 1]].slice().sort((a, b) => size[b] - size[a] || depth[b] - depth[a])[0]); return c; };
  const low = i => Math.min(P[i].y, ...kids[i].map(low));
  // hips: the highest joint with two long chains going down and one going up
  let hips = roots.sort((a, b) => size[b] - size[a])[0];
  for (let guard = 0; guard < 6 && kids[hips].filter(c => depth[c] >= 2).length < 3; guard++) { const c = kids[hips].slice().sort((a, b) => size[b] - size[a])[0]; if (c === undefined) return null; hips = c; }
  const big = kids[hips].filter(c => depth[c] >= 2).sort((a, b) => low(a) - low(b));
  if (big.length < 3) return null;
  let legs = big.slice(0, 2).map(chain), up = big.slice(2).sort((a, b) => size[b] - size[a])[0];
  const spine = [up];
  while (kids[spine[spine.length - 1]].filter(c => depth[c] >= 2).length < 2) { const c = kids[spine[spine.length - 1]].slice().sort((a, b) => size[b] - size[a])[0]; if (c === undefined) return null; spine.push(c); }
  const chest = spine.pop(), out = kids[chest].filter(c => depth[c] >= 1);
  const reach = i => Math.max(Math.hypot(P[i].x - P[hips].x, P[i].z - P[hips].z), ...kids[i].map(reach));
  out.sort((a, b) => reach(b) - reach(a));
  if (out.length < 3) return null;
  let arms = out.slice(0, 2).map(chain); const neck = chain(out.slice(2).sort((a, b) => size[b] - size[a])[0]);
  // facing from the toes
  const fwd = new THREE.Vector3(); for (const l of legs) if (l.length > 3) fwd.add(P[l[l.length - 1]].clone().sub(P[l[2]]));
  fwd.y = 0; if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, 1);
  const left = new THREE.Vector3(0, 1, 0).cross(fwd.normalize());
  const side = c => P[c[c.length - 1]].clone().sub(P[hips]).dot(left);
  legs.sort((a, b) => side(b) - side(a)); arms.sort((a, b) => side(b) - side(a));
  const m = { hips, chest2: chest };
  if (spine.length >= 2) { m.spine = spine[0]; m.chest = spine[spine.length >> 1]; } else if (spine.length) m.chest = spine[0];
  // the head is the joint that carries the face, or the last but one
  let hi = neck.findIndex(i => kids[i].length >= 2); if (hi < 0) hi = Math.min(neck.length - 1, 1);
  m.head = neck[hi]; if (hi > 0) m.neck = neck[0];
  ['L', 'R'].forEach((S, k) => {
    const seg = c => c.slice(0, -1).map((i, j) => P[i].distanceTo(P[c[j + 1]]));
    const pick = (c, names, before) => {
      const L = seg(c); let best = 0, bl = -1;
      for (let j = 0; j + 1 < L.length; j++) if (L[j] + L[j + 1] > bl) { bl = L[j] + L[j + 1]; best = j; }
      names.forEach((nm, j) => { if (c[best + j] !== undefined) m[nm + S] = c[best + j]; });
      if (before && best > 0) m[before + S] = c[best - 1];
    };
    if (arms[k].length >= 3) pick(arms[k], ['ua', 'fa', 'hand'], 'clav');
    if (legs[k].length >= 3) pick(legs[k], ['th', 'sh', 'ft', 'toe']);
  });
  return m;
}

// { kitBone: hostBoneName } for a host skeleton.
export function autoMap(src, preset) {
  const h = hostOf(src), { m } = mapNames(h, preset), out = {};
  for (const k in m) out[k] = h.names[m[k]] || h.bones[m[k]];
  return out;
}

// ------------------------------------------------------------------ maths helpers
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _qq = new THREE.Quaternion();
const _a = new Float64Array(4), _b = new Float64Array(4), _c = new Float64Array(4), _v = new Float64Array(3), _w = new Float64Array(3);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = v => Math.hypot(v[0], v[1], v[2]);
const unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const arr = v => Array.from(v);
const rotv = (q, v) => arr(qrot([0, 0, 0], 0, q, 0, v[0], v[1], v[2]));
const fromTo = (a, b) => arr(qfromto([0, 0, 0, 1], 0, ...unit(a), ...unit(b)));
const alignQ = (d0, r0, d1, r1) => arr(qalign([0, 0, 0, 1], 0, ...d0, ...r0, ...d1, ...r1));

export class Bridge {
  constructor(sys, figure, src, o = {}) {
    this.sys = sys; this.figure = figure; this.o = o;
    const h = this.h = hostOf(src);
    const P = PRESETS[o.preset];
    if (P?.names && !src.names && !h.bones.some(b => b.name)) h.names = h.bones.map((b, i) => P.names[i] || '');
    // read in the root's space, so pivots and rotated armatures between root and skeleton carry over
    h.inner = h.frame;
    if (o.place !== 'frame' && h.root !== h.frame) { let p = h.frame; while (p && p !== h.root) p = p.parent; if (p) h.frame = h.root; }
    const { m, preset } = mapNames(h, o.preset);
    this.preset = preset; this.idx = m;
    for (const k of ['hips', 'head', 'uaL', 'faL', 'handL', 'uaR', 'faR', 'handR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR']) if (m[k] === undefined) throw new Error(`anim.follow: could not find '${k}' on the host rig; pass { host, map }`);
    this.map = {}; this.hb = new Array(NB).fill(null);
    for (const k in m) if (B[k] !== undefined) { this.hb[B[k]] = h.bones[m[k]]; this.map[k] = h.names[m[k]] || h.bones[m[k]]; }
    this.sk = figure.anim?.sk || new Skel(figure.joints);
    this.hands = figure.anim?.hands || new Hands(this.sk);
    this.pose = new Pose(); this.W = new Float32Array(NB * 4); this.HP = new Float32Array(NB * 3);
    this.C = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) qid(this.C, i * 4);
    this.weight = weights(o.weight ?? 1); this.goal = Float32Array.from(this.weight); this.rate = 0;
    this.handsW = o.weight?.hands ?? null;
    this.carried = []; this.hidden = []; this.scale0 = figure.root.scale.x;
    this.calibrate();
    if (o.props === 'carry' || o.props === true) this.carry();
    if (o.hide) for (const mesh of h.meshes) { this.hidden.push([mesh, mesh.layers.mask]); mesh.layers.disableAll(); }
    this.hook();
  }

  hook() {
    const f = this.figure, a = f.anim;
    this.off?.(); this.off = null;
    if (a && !this.o.reverse) {
      a.bridge = this; this.linked = a;
      if (this.o.place !== 'none') {
        if (a.rootMotion === 'apply' && !a.o.rootMotion) a.rootMotion = 'report';
        if (a.o.autoMove === undefined) a.autoMove = true;   // kit legs walk when the host does
      }
    }
    else if (a) { this.linked = a; this.off = f.on('anim', dt => this.writeBack(dt), 50); }
    else { this.linked = null; this.off = f.on?.('anim', dt => this.update(dt)); }
  }

  // Rest transforms of every host bone in frame space.
  restOf() {
    const h = this.h, out = h.bones.map(() => null), M = new THREE.Matrix4();
    if (h.rest) {
      h.bones.forEach((b, i) => { const r = h.rest[h.names[i]] || h.rest[i]; if (r) out[i] = { p: arr(r.p || r.pos || r), q: r.q || r.rot ? arr(r.q || r.rot) : [0, 0, 0, 1] }; });
    } else if (h.skel?.boneInverses?.length && this.o.rest !== 'current') {
      const mesh = h.meshes.find(x => x.skeleton === h.skel);
      // bind space -> frame space
      const toFrame = new THREE.Matrix4();
      if (mesh) {
        h.frame.updateWorldMatrix(true, true);
        toFrame.copy(h.frame.matrixWorld).invert().multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse);
        // a pivot that is tilted right now must not tilt the rest pose
        if (h.frame !== h.inner && !this.o.keepPivot) this.untilt(toFrame);
      }
      h.skel.bones.forEach((b, i) => {
        const j = h.bones.indexOf(b); if (j < 0) return;
        M.copy(h.skel.boneInverses[i]).invert().premultiply(toFrame).decompose(_p, _qq, _s);
        out[j] = { p: _p.toArray(), q: _qq.toArray() };
      });
    }
    h.frame.updateWorldMatrix(true, true); _inv.copy(h.frame.matrixWorld).invert();
    h.bones.forEach((b, i) => { if (!out[i]) { _m.multiplyMatrices(_inv, b.matrixWorld).decompose(_p, _qq, _s); out[i] = { p: _p.toArray(), q: _qq.toArray() }; } });
    return out;
  }

  // Remove a dynamic tilt between root and skeleton, keeping quarter turns such as a z-up armature.
  untilt(M) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    _m.copy(this.h.frame.matrixWorld).invert().multiply(this.h.inner.matrixWorld).decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), snap = v => Math.round(v / (Math.PI / 2)) * (Math.PI / 2);
    const fixed = new THREE.Quaternion().setFromEuler(new THREE.Euler(snap(e.x), snap(e.y), snap(e.z), 'YXZ'));
    if (fixed.angleTo(q) < 0.01) return;
    const now = new THREE.Matrix4().compose(p, q, s), rest = new THREE.Matrix4().compose(new THREE.Vector3(), fixed, s);
    M.premultiply(now.invert()).premultiply(rest);
  }

  calibrate() {
    const h = this.h, R = this.rest = this.restOf();
    const pos = k => R[this.idx[k]].p;
    // facing of the rest pose
    const left = unit([pos('thL')[0] - pos('thR')[0], 0, pos('thL')[2] - pos('thR')[2]]);
    let yaw = Math.atan2(-left[2], left[0]); if (Math.abs(yaw) < 0.2) yaw = 0;
    if (this.o.yaw != null) yaw = this.o.yaw;
    this.F = arr(qaxis([0, 0, 0, 1], 0, 0, 1, 0, yaw));            // canonical -> host frame
    const A0 = new Array(NB).fill(null).map(() => this.F);
    const info = h.names.map(split);
    this.fing = [[], []];
    ['L', 'R'].forEach((S, si) => {
      const g = si ? -1 : 1;
      for (const [u, l, e, arm] of [['ua', 'fa', 'hand', 1], ['th', 'sh', 'ft', 0]]) {
        const cd = arm ? [g, 0, 0] : [0, -1, 0], ch = unit(cross(cd, arm ? [0, 0, 1] : [0, 0, -1]));
        const d1 = unit(sub(pos(l + S), pos(u + S))), d2 = unit(sub(pos(e + S), pos(l + S)));
        const bend = cross(d1, d2), base = rotv(fromTo(rotv(this.F, cd), d1), rotv(this.F, ch));
        // trust the rest bend only when it is clear and roughly agrees
        const hinge = len(bend) > 0.25 && dot(unit(bend), base) > 0.3 ? unit(bend) : base;
        A0[B[u + S]] = alignQ(cd, ch, d1, hinge); A0[B[l + S]] = alignQ(cd, ch, d2, hinge);
      }
      // hand
      const hand = h.bones[this.idx['hand' + S]];
      const kids = h.bones.map((b, i) => i).filter(i => { for (let p = h.bones[i].parent, n = 0; p && n < 4; p = p.parent, n++) if (p === hand) return true; return false; });
      let mine = kids.length ? kids : h.bones.map((b, i) => i).filter(i => info[i][0] === S && /fing|thumb|index|idx|pinky|middle/.test(info[i][1]));
      const find = re => mine.find(i => re.test(info[i][1]));
      const thumb = find(/thumb|finger0$/), index = find(/index|idx|finger1$/), mid = find(/middle|mid|^fing$|^fingers$|finger2$|finger21?$/) ?? index, pinky = find(/pinky|little|finger4$/);
      const q0 = i => arr(qinvmul([0, 0, 0, 1], 0, R[this.idx['hand' + S]].q, 0, R[i].q, 0));
      if (h.flat) this.fing[si] = mid === undefined ? [] : [{ b: h.bones[mid], hand, q0: q0(mid), kid: h.bones[find(/fing2|fingers2/)] || null, flat: true }];
      else this.fing[si] = [mid, index].filter(i => i !== undefined && h.bones[i].parent === hand).map(i => ({ b: h.bones[i], q0: q0(i), kid: h.bones[i].children.find(c => c.isBone) }));
      if (mid !== undefined) {
        const d = unit(sub(R[mid].p, pos('hand' + S)));
        let across = null;
        if (index !== undefined && pinky !== undefined) across = unit(sub(R[index].p, R[pinky].p));
        else if (thumb !== undefined) { const t = sub(R[thumb].p, pos('hand' + S)); const k = dot(t, d); across = unit([t[0] - d[0] * k, t[1] - d[1] * k, t[2] - d[2] * k]); }
        if (!across) across = rotv(A0[B['fa' + S]], [0, 0, 1]);
        A0[B['hand' + S]] = alignQ([g, 0, 0], [0, 0, 1], d, across);
      } else A0[B['hand' + S]] = A0[B['fa' + S]];
      // foot
      if (this.idx['toe' + S] !== undefined) {
        const d = sub(pos('toe' + S), pos('ft' + S)), y = Math.atan2(d[0], d[2]);
        A0[B['ft' + S]] = A0[B['toe' + S]] = arr(qaxis([0, 0, 0, 1], 0, 0, 1, 0, y));
      }
    });
    for (let b = 0; b < NB; b++) if (this.hb[b]) qinvmul(this.C, b * 4, R[this.idx[BODY[b]]].q, 0, A0[b], 0);
    this.A0 = A0;
    const leg = S => len(sub(pos('sh' + S), pos('th' + S))) + len(sub(pos('ft' + S), pos('sh' + S)));
    this.hleg = (leg('L') + leg('R')) / 2;
    this.mid0 = [0, 1, 2].map(i => (pos('thL')[i] + pos('thR')[i]) / 2);
    this.ank0 = (pos('ftL')[1] + pos('ftR')[1]) / 2;
    // some rigs keep their bind pose centred on the hips
    this.floor = this.o.floor ?? (this.ank0 < -0.2 * this.hleg ? this.ank0 - 0.1 * this.hleg : 0);
    this.k = this.sk.leg / this.hleg;
    this.hoff = rotv([-this.F[0], -this.F[1], -this.F[2], this.F[3]], sub(pos('hips'), this.mid0));
  }

  // Read the host into this.pose (figure space).
  read() {
    const h = this.h, W = this.W, HP = this.HP, P = this.pose, sk = this.sk;
    h.frame.updateWorldMatrix(true, true);
    _inv.copy(h.frame.matrixWorld).invert();
    for (let b = 0; b < NB; b++) {
      const o = this.hb[b]; if (!o) continue;
      _m.multiplyMatrices(_inv, o.matrixWorld).decompose(_p, _qq, _s);
      _qq.toArray(_a, 0); qmul(_b, 0, _a, 0, this.C, b * 4); qinvmul(W, b * 4, this.F, 0, _b, 0);
      qirot(HP, b * 3, this.F, 0, _p.x, _p.y - this.floor, _p.z);
    }
    const has = b => !!this.hb[b];
    if (!has(3)) { if (has(2)) qcopy(W, 12, W, 8); else qcopy(W, 12, W, 0); }
    if (!has(2)) qslerp(W, 8, W, 0, W, 12, 0.6);
    if (!has(1)) qslerp(W, 4, W, 0, W, 8, 0.5);
    if (!has(4)) qslerp(W, 16, W, 12, W, 20, 0.5);
    for (const [c, p] of [[6, 3], [10, 3], [17, 16], [21, 20]]) if (!has(c)) qcopy(W, c * 4, W, p * 4);
    qcopy(P.q, 0, W, 0);
    for (let b = 1; b < NB; b++) qinvmul(P.q, b * 4, W, PAR[b] * 4, W, b * 4);
    const k = this.k, a0 = this.ank0 - this.floor, l = B.thL * 3, r = B.thR * 3;
    qrot(_v, 0, W, 0, sk.m.off[0], sk.m.off[1], sk.m.off[2]);
    P.p[0] = (HP[l] + HP[r]) / 2 * k + _v[0]; P.p[1] = ((HP[l + 1] + HP[r + 1]) / 2 - a0) * k + sk.ankle + _v[1]; P.p[2] = (HP[l + 2] + HP[r + 2]) / 2 * k + _v[2];
    // fingers
    for (let s = 0; s < 2; s++) {
      const f = this.fing[s][0]; if (!f) continue;
      let ang;
      if (f.flat) { f.hand.quaternion.toArray(_c, 0); qinvmul(_a, 0, _c, 0, f.b.quaternion.toArray(_b, 0), 0); ang = qangle(_a, 0, f.q0, 0) * (f.kid ? 1 : 2); if (f.kid) ang += qangle(f.b.quaternion.toArray(_a, 0), 0, f.kid.quaternion.toArray(_b, 0), 0); }
      else { f.b.quaternion.toArray(_a, 0); ang = qangle(_a, 0, f.q0, 0); }
      if (f.flat) { /* done */ } else if (f.kid) { f.kid.quaternion.toArray(_c, 0); if (!f.k0) f.k0 = this.kidRest(f); ang += qangle(_c, 0, f.k0, 0); }
      else ang *= 2;
      const c = clamp(ang / 2.6, 0, 1);
      setHand(P.c, s, 'relaxed'); setHand(P.c, s, 'fist', clamp((c - 0.2) / 0.7, 0, 1));
    }
    P.c[14] = HP[B.ftL * 3 + 1] < a0 + 0.06 * this.hleg ? 1 : 0; P.c[15] = HP[B.ftR * 3 + 1] < a0 + 0.06 * this.hleg ? 1 : 0;
    if (this.o.fit === 'reach') this.reachHost(P, 1);
    return P;
  }
  kidRest(f) {
    const i = this.h.bones.indexOf(f.b), j = this.h.bones.indexOf(f.kid);
    return j < 0 ? f.kid.quaternion.toArray() : arr(qinvmul([0, 0, 0, 1], 0, this.rest[i].q, 0, this.rest[j].q, 0));
  }

  // Pull hands and feet onto the host's, in world terms.
  reachHost(P, w, mask) {
    const sk = this.sk, s = this.hs / this.fs; sk.fk(P);
    for (let i = 0; i < 4; i++) {
      const L = sk.limbs[i], e = L.e * 3, k = mask ? w * mask[L.e] : w; if (k <= 0.01) continue;
      const dy = L.arm ? 0 : sk.ankle - (this.ank0 - this.floor) * s;
      sk.ikSwing(P, i, lerp(sk.wp[e], this.HP[e] * s, k), lerp(sk.wp[e + 1], this.HP[e + 1] * s + dy, k), lerp(sk.wp[e + 2], this.HP[e + 2] * s, k));
    }
  }

  place() {
    const h = this.h, r = this.figure.root;
    h.frame.updateWorldMatrix(true, false);
    h.frame.matrixWorld.decompose(_p, _qq, _s); this.hs = _s.y || 1;
    if (this.o.place !== 'none') {
      const src = this.o.place === 'frame' ? h.frame : h.root;
      if (src !== h.frame) { src.updateWorldMatrix(true, false); src.matrixWorld.decompose(_p, _qq, _s); }
      _m.compose(_p, _qq, _s.set(1, 1, 1));
      if (this.o.offset) _m.multiply(_m2.makeTranslation(...this.o.offset));
      if (r.parent) { r.parent.updateWorldMatrix(true, false); _m.premultiply(_m2.copy(r.parent.matrixWorld).invert()); }
      let sc = r.scale.x; _m.decompose(r.position, r.quaternion, _s);
      if (this.o.fit === 'size') sc = this.hs / this.k / (r.parent ? r.parent.matrixWorld.getMaxScaleOnAxis() || 1 : 1);
      r.scale.setScalar(sc);
      r.updateMatrix(); r.updateWorldMatrix(true, false);
      if (this.o.syncVisible) r.visible = h.root.visible;
    }
    this.fs = r.matrixWorld.getMaxScaleOnAxis() || 1;
  }

  set(w, fade = 0) {
    if (typeof w === 'object' && w && w.length !== NB) { const cur = this.goal.slice(); weights({ ...w }, this.goal, NaN); for (let i = 0; i < NB; i++) if (Number.isNaN(this.goal[i])) this.goal[i] = cur[i]; if (w.hands !== undefined) this.handsW = w.hands; }
    else weights(w, this.goal);
    if (fade > 0) this.rate = 1 / fade; else { this.weight.set(this.goal); this.rate = 0; }
    return this;
  }
  ease(dt) { if (this.rate) { const r = this.rate * dt; for (let i = 0; i < NB; i++) this.weight[i] += clamp(this.goal[i] - this.weight[i], -r, r); } }

  // Called by the animator before it senses its root.
  pre(dt) { this.place(); this.ease(dt); this.read(); if (this.watch) this.sweep(); }

  // Blend the host pose over the animator's output.
  mix(out) {
    const w = this.weight, P = this.pose;
    let any = false; for (let i = 0; i < NB; i++) if (w[i] > 0.001) { any = true; break; }
    if (!any) return;
    // blend in model space for the spine so a host pelvis and a kit chest stay coherent
    const sk = this.sk;
    if (w[0] !== w[1] && this.o.comp !== false) {
      sk.fk(out, 0, 4);
      qcopy(_c, 0, sk.wq, 4);
      qnlerp(out.q, 0, out.q, 0, P.q, 0, w[0]);
      qnlerp(_a, 0, _c, 0, this.W, 4, w[1]); qinvmul(out.q, 4, out.q, 0, _a, 0);
    } else { qnlerp(out.q, 0, out.q, 0, P.q, 0, w[0]); qnlerp(out.q, 4, out.q, 4, P.q, 4, w[1]); }
    for (let b = 2; b < NB; b++) if (w[b] > 0.001) qnlerp(out.q, b * 4, out.q, b * 4, P.q, b * 4, w[b]);
    for (let i = 0; i < 3; i++) out.p[i] += (P.p[i] - out.p[i]) * w[0];
    for (let s = 0; s < 2; s++) {
      const k = this.handsW ?? (this.fing[s].length && !this.linked?.held[s] ? w[s ? B.handR : B.handL] : 0);
      if (k > 0) for (let i = 0; i < HC; i++) out.c[s * HC + i] += (P.c[s * HC + i] - out.c[s * HC + i]) * k;
    }
    sk.fk(out);
  }

  // Standalone update (no animator on the figure).
  update(dt = 0) {
    if (this.figure.anim && this.figure.anim !== this.linked) this.hook();
    if (this.linked) return this;
    this.pre(dt);
    const f = this.figure;
    this.sk.write(this.pose, f.pose); this.hands.write(this.pose.c, f.pose.q);
    if (f.meta?.twist !== 'cast') driveTwist(f.pose.q);
    return this;
  }

  // Reverse mode: pose the host skeleton from the kit pose.
  writeBack(dt) {
    this.ease(dt);
    const h = this.h, sk = this.sk, P = this.pose, f = this.figure;
    sk.read(f.pose, P); sk.fk(P);
    h.frame.updateWorldMatrix(true, true);
    const k = 1 / this.k, a0 = this.ank0 - this.floor;
    const fq = new THREE.Quaternion(); h.frame.getWorldQuaternion(fq);
    const flat = h.flat;
    for (let b = 0; b < NB; b++) {
      const o = this.hb[b]; if (!o || this.weight[b] <= 0.001) continue;
      qmul(_a, 0, this.F, 0, sk.wq, b * 4); qmulinv(_b, 0, _a, 0, this.C, b * 4);
      const wq = new THREE.Quaternion(_b[0], _b[1], _b[2], _b[3]).premultiply(fq);
      const pq = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      o.quaternion.slerp(pq.multiply(wq), this.weight[b]);
      if (b === 0 || flat) {
        let x, y, z;
        if (b === 0) { qrot(_v, 0, P.q, 0, -sk.m.off[0], -sk.m.off[1], -sk.m.off[2]); qrot(_w, 0, P.q, 0, ...this.hoff); x = (P.p[0] + _v[0]) * k + _w[0]; y = (P.p[1] + _v[1] - sk.ankle) * k + a0 + _w[1]; z = (P.p[2] + _v[2]) * k + _w[2]; }
        else { x = sk.wp[b * 3] * k; y = (sk.wp[b * 3 + 1] - sk.ankle) * k + a0; z = sk.wp[b * 3 + 2] * k; }
        qrot(_v, 0, this.F, 0, x, y, z); _p.set(_v[0], _v[1] + this.floor, _v[2]).applyMatrix4(h.frame.matrixWorld);
        o.position.lerp(o.parent.worldToLocal(_p), this.weight[b]);
      }
      o.updateMatrixWorld(true);
    }
  }

  // An anchor on a kit bone whose axes match the host bone's, so host props keep their placement.
  anchor(name) {
    const b = B[name] ?? B[Object.keys(this.map).find(k => this.map[k] === name)];
    if (b === undefined) return this.figure.bone(name) || this.figure.root;
    this.anchors ||= {};
    if (this.anchors[b]) return this.anchors[b];
    const o = new THREE.Object3D(); o.name = 'host_' + BODY[b];
    // kit bone frame -> canonical -> host bone frame
    const A = new THREE.Quaternion().fromArray(this.sk.A, b * 4).invert(), C = new THREE.Quaternion().fromArray(this.C, b * 4).invert();
    o.quaternion.copy(A).multiply(C);
    this.h.frame.updateWorldMatrix(true, false);
    o.scale.setScalar(this.h.frame.matrixWorld.getMaxScaleOnAxis() / (this.figure.root.getWorldScale(_s).y || 1));
    this.figure.bone(BODY[b]).add(o);
    return (this.anchors[b] = o);
  }
  attach(obj, bone = 'handR') { this.anchor(bone).add(obj); return obj; }
  // Move whatever the host parents to its bones onto the matching kit bones, now and later.
  carry() {
    const set = new Set(this.h.bones); this.watch = [];
    for (let b = 0; b < NB; b++) {
      const o = this.hb[b]; if (!o) continue;
      const walk = n => {
        this.watch.push({ n, b, count: -1 });
        for (const c of n.children) if (set.has(c) && !this.hb.includes(c)) walk(c);
      };
      walk(o);
    }
    this.hostSet = set; this.sweep();
    return this;
  }
  sweep() {
    for (const w of this.watch) {
      const ch = w.n.children; if (ch.length === w.count) continue;
      for (let i = ch.length - 1; i >= 0; i--) {
        const c = ch[i]; if (this.hostSet.has(c) || c.isBone || c.isSkinnedMesh || c.userData?.keepOnHost) continue;
        this.carried.push([c, w.n]); this.attach(c, BODY[w.b]);
      }
      w.count = ch.length;
    }
  }

  // Sample the host into a runtime clip. `drive(t, i)` poses the host for each frame.
  record(name, dur, drive, o = {}) {
    const fps = o.fps || 30, n = Math.max(2, Math.round(dur * fps) + 1);
    const q = new Float32Array(n * NB * 4), p = new Float32Array(n * 3), c = new Float32Array(n * NCH), tmp = new Pose();
    this.place();
    for (let i = 0; i < n; i++) {
      drive((dur * i) / (n - 1), i); this.read();
      tmp.copy(this.pose); this.sk.unfit(tmp);
      q.set(tmp.q, i * NB * 4); p.set(tmp.p, i * 3); c.set(tmp.c, i * NCH);
    }
    const { fps: _, ...meta } = o;
    return { name, dur, cat: 'host', ...meta, q, p, c };
  }

  dispose() {
    this.off?.();
    if (this.linked?.bridge === this) this.linked.bridge = null;
    for (const [c, p] of this.carried) if (c.parent) p.add(c);
    if (this.o.fit === 'size') this.figure.root.scale.setScalar(this.scale0);
    for (const [m, mask] of this.hidden) m.layers.mask = mask;
    for (const k in this.anchors || {}) this.anchors[k].removeFromParent();
    this.sys.bridges?.delete(this);
  }
}
