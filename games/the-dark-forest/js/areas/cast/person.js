// Loading people and giving each figure its meshes, skeleton helpers and secondary motion.
import * as THREE from '../../gfx/three.js';
import { tex, image, forget } from '../../gfx/assets.js';
import { settings } from '../../gfx/materials.js';
import { kit, load, decodeHead, decodeWear, decodeHair, pixels, strip } from './kit.js';
import { seating, buildBody, buildHead, buildHair, share, useLod, free } from './build.js';
import { castMaterial, hairDepth, lensMaterial, castLight } from './shade.js';

// 0 minimal, 1 low, 2 medium, 3 high
export const tier = () => ({ min: 0, low: 1, medium: 2, high: 3, ultra: 3 }[settings.level] ?? 3);
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
let FLAT = null;
const flats = () => FLAT ||= { n: flat(128, 128, 255), k: flat(0, 0, 0), h: flat(128, 255, 128), m: flat(230, 140, 110) };

let SHARED = null;
function shared() {
  return SHARED ||= (async () => {
    const K = await kit(), T = tier(), o = { srgb: false, repeat: false };
    const [mask, wr, pore, face, cards, fab] = await Promise.all([tex('cast/kit/mask.webp', o), T ? tex('cast/kit/wrinkle.webp', o) : flats().k, T ? tex('cast/kit/pores.webp', { srgb: false }) : flats().n,
      tex('cast/kit/face.webp', o), tex('cast/kit/cards.webp', o), strip('kit/fabric.webp', [16, 128, 256, 256][T])]);
    return { K, mask, wr, pore, face, cards, fab };
  })().catch(e => { SHARED = null; throw e; });
}

const items = new Map();
const item = (dir, name, fn) => { const k = dir + name; if (!items.has(k)) items.set(k, load(`${dir}/${name}.bin`).then(fn).catch(e => { items.delete(k); throw e; })); return items.get(k); };
const wearItem = n => item('w', n, pk => decodeWear(pk, n));
const hairItem = (n, K) => item('h', n, pk => decodeHair(pk, n, K.tiles));
const mapSize = () => [32, 256, 256, 512][tier()];
async function mapPixels(it) {
  if (!it.map) return null;
  const n = mapSize();
  if (it.pxN === n) return it.px;
  const im = await image(`cast/w/${it.name}.webp`), s = im.width, a = pixels(im, n, n, 0, s), m = it.map === 2 ? pixels(im, n, n, s, s) : null;
  for (let i = 0; i < a.length; i += 4) a[i + 3] = m ? m[i] : 0;
  it.px = a; it.pxN = n; return a;
}

// ------------------------------------------------------------------ loading
export async function loadPerson(name, pk) {
  const S = await shared(), K = S.K, rec = pk, form = K.forms[rec.form] || K.forms.m, k = rec.height / form.h;
  const head = decodeHead(pk, K), seat = seating(K, form, head, k);
  const J = new Float32Array(K.bones.length * 3);
  for (let i = 0; i < K.ncanon * 3; i++) J[i] = form.jt[i] * k;
  const eyes = (head ? head.eyes : K.eyes0).map(seat.at);
  J.set(eyes[0], K.bi.eyeL * 3); J.set(eyes[1], K.bi.eyeR * 3);
  for (const [i, , , d] of K.helpers) J.copyWithin(i * 3, d * 3, d * 3 + 3);
  const def = { cast: true, name, rec, K, S, form, k, head, seat, J, bones: K.bones, par: K.parents, bi: K.bi, height: rec.height, expr: !!head,
    eye: [0, eyes[0][1], eyes[0][2]], marks: rec.marks || {}, sets: new Map(), used: performance.now(), live: 0 };
  def.inv = inverseBind(def);
  const fine = tier() > 0;
  const [alb, nrm] = head ? await Promise.all([tex(`cast/${name}.webp`, { repeat: false }), rec.nrm && fine ? tex(`cast/${rec.nrm}`, { srgb: false, repeat: false }) : null]) : [];
  def.map = alb; def.nrm = nrm;
  await costume(def, '');
  return def;
}

// Meshes are bound in the A pose they were cut in; the bones rest in the T pose.
function inverseBind(def) {
  const { K, form, k, J } = def, one = new THREE.Vector3(1, 1, 1), inv = [], qb = [], jb = [];
  for (let i = 0; i < K.ncanon; i++) {
    qb.push(new THREE.Quaternion().fromArray(form.qb, i * 4)); jb.push(new THREE.Vector3().fromArray(form.jb, i * 3).multiplyScalar(k));
    inv.push(new THREE.Matrix4().compose(jb[i], qb[i], one).invert());
  }
  for (const n of ['eyeL', 'eyeR']) { const i = K.bi[n]; inv[i] = new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]); }
  const local = i => qb[K.parents[i]].clone().invert().multiply(qb[i]);
  for (const h of helpersOf(K)) inv[h.i] = new THREE.Matrix4().compose(jb[h.d], qb[h.p].clone().multiply(drive(h, local(h.d), new THREE.Quaternion())), one).invert();
  return inv;
}
const _t = new THREE.Quaternion(), ID = new THREE.Quaternion();
function twist(q, axis) { const c = axis ? q.y : q.x, l = Math.hypot(c, q.w) || 1; return _t.set(axis ? 0 : c / l, axis ? c / l : 0, 0, q.w / l); }
function drive(h, d, out) {
  if (h.kind === 'untwist') return out.slerpQuaternions(ID, twist(d, h.axis).invert(), h.f);
  if (h.kind === 'twist') return out.slerpQuaternions(ID, twist(d, h.axis), h.f);
  return out.slerpQuaternions(ID, d, h.f);
}
const helpersOf = K => K.hl ||= K.helpers.map(([i, p, kind, d, f]) => ({ i, p, kind, d, f, axis: /^(th|hip|knee)/.test(K.bones[i]) ? 1 : 0 }));

// Everything one costume needs, built once and shared.
export function costume(def, name = '', cheap = false) {
  const rec = def.rec; if (!rec.costumes[name]) name = '';
  const key = name + (cheap ? '|c' : '');
  let c = def.sets.get(key);
  if (c) return c.ready;
  c = { key, name, refs: 0 }; def.sets.set(key, c);
  const T = tier(), over = rec.over?.[name] || {}, hairN = 'hair' in over ? over.hair : rec.hair, beardN = 'beard' in over ? over.beard : rec.beard;
  c.ready = (async () => {
    const list = await Promise.all(rec.costumes[name].map(async spec => { const it = await wearItem(spec.g); return { spec, it, px: await mapPixels(it) }; }));
    const hairs = (await Promise.all([hairN, beardN].filter(Boolean).map(n => hairItem(n, def.K))));
    const maps = await Promise.all([hairN, beardN].map(n => (n && hairs.find(h => h.name === n)?.tex ? tex(`cast/h/${n}.webp`, { srgb: false, repeat: false }) : null)));
    const from = T === 0 ? 2 : cheap ? (T >= 3 ? 1 : 2) : T === 1 ? 1 : 0, hfrom = T === 0 ? 2 : cheap ? from : T === 1 && rec.tier > 0 ? 1 : 0;
    c.over = over; c.from = from; c.hfrom = hfrom;
    c.body = buildBody(def.seat, list, rec.tone || [0.7, 0.55, 0.45], { from, mapSize: mapSize(), aged: over.aged ?? rec.aged, noSkin: rec.noSkin });
    c.hair = buildHair(def.seat, hairs, { from: hfrom, lash: hfrom === 0 && T >= 2 });
    c.shell = maps[0]; c.beard = maps[1]; c.hairN = hairN; c.beardN = beardN;
    const hk = 'h' + hfrom + c.body.neckKey; def.heads ||= {};
    if (def.head) c.head = def.heads[hk] ||= buildHead(def.seat, hfrom, c.body.neck);
    return c;
  })().catch(e => { def.sets.delete(key); throw e; });
  c.ready.then(x => { c.done = x; }, () => {});
  return c.ready;
}
export const readyCostume = (def, name, cheap) => { if (!def.rec.costumes[name]) name = ''; return def.sets.get(name + (cheap ? '|c' : ''))?.done || null; };

// Frees what nobody has worn lately. The definitions stay valid and rebuild on demand.
export function release(def) {
  for (const c of def.sets.values()) {
    if (!c.done || c.refs > 0) continue;
    free(c.body); c.body.maps.dispose(); c.body.lens?.geo.dispose(); free(c.hair);
    for (const n of [c.hairN, c.beardN]) if (n) forget(`cast/h/${n}.webp`);
    def.sets.delete(c.key);
  }
  if (!def.sets.size) { def.map?.dispose(); def.nrm?.dispose(); for (const k in def.heads || {}) def.heads[k].geo.dispose(); }
}

// ------------------------------------------------------------------ one figure
const col = c => ({ value: new THREE.Color(c) });
const v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const own = (a, n) => new THREE.BufferAttribute(new Float32Array(a.array), n).setUsage(THREE.DynamicDrawUsage);

export function dressUp(f, c, look, skin) {
  const def = f.def, rec = def.rec, S = def.S, T = tier(), o = f.o, F = flats();
  f.set = c; c.refs++; def.live++; def.used = performance.now();
  const fine = T > 0 && !(o.crowd && T < 3), shadow = !o.ghost && o.shadow !== false;
  f.u.uSway = { value: new THREE.Vector3() }; f.u.uSwayK = { value: 0 };
  const scr = c.over.screen || rec.screen || [0, 0];
  const mk = (kind, u, x = {}) => { const m = castMaterial(kind, { u: { ...f.u, ...u }, look, skin, fine, ...x }); f.mats.push(m); return m; };
  const mesh = (g, m, cast = shadow, part = c.body) => {
    const me = new THREE.SkinnedMesh(g, m); me.frustumCulled = false; me.castShadow = cast; me.receiveShadow = T > 0;
    // shadows are cast by a coarser mesh
    let s0 = 0, n0 = 0;
    me.onBeforeShadow = () => { s0 = g.drawRange.start; n0 = g.drawRange.count; const r = part.range[Math.max(1, f.lod)]; if (r[0] > s0) g.setDrawRange(r[0], r[1]); };
    me.onAfterShadow = () => g.setDrawRange(s0, n0);
    return me;
  };
  f.parts = []; f.own = [];
  const sway = { value: new THREE.Vector3() }; f.clothSway = sway.value;
  const body = f.mesh = mesh(share(c.body), mk('body', { tMaps: { value: c.body.maps }, tFab: { value: S.fab }, uFab: v4(def.K.fabric.marks[0], def.K.fabric.creases[0]), uSway: sway,
    uScreen: v4(scr[0] || 1, scr[0] ? scr[1] ?? 0.8 : 0, (f.t || 0) % 7, scr[2] ?? 1) }));
  f.parts.push([c.body, body.geometry, 0]);
  body.add(f.bones[0]); body.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(f.bones, def.inv.map(m => m.clone()));
  body.bind(skel, new THREE.Matrix4());
  const attach = (g, m, part, cast) => { const me = mesh(g, m, cast, part); me.bind(skel, new THREE.Matrix4()); body.add(me); f.parts.push([part, g, 1]); return me; };

  if (c.head) {
    const H = f.headPart = c.head, g = f.headGeo = share(H), sp = rec.skinp || {};
    const anim = c.hfrom < 2;
    if (anim) { g.setAttribute('position', own(g.attributes.position, 3)); g.setAttribute('normal', own(g.attributes.normal, 3)); f.own.push(g); }
    else f.headPart = null;
    const tone = new THREE.Color().setRGB(...rec.tone, THREE.SRGBColorSpace), iris = new THREE.Color(rec.iris || '#3a2416'), il = lum(iris);
    if (iris.r >= iris.b) iris.lerp(new THREE.Color(il * 1.7, il * 0.85, il * 0.45), 0.6); // brown eyes read nearly grey in a photograph
    else iris.lerp(new THREE.Color(il, il, il), 0.4);
    iris.multiplyScalar((0.04 + 0.06 * (1 - Math.exp(-il / 0.09))) / Math.max(lum(iris), 0.004));
    const L = def.head.lids, drop = Math.max(-0.1, Math.min(0.03, 0.6 * (L[3] + 0.39) + 0.4 * (L[2] - 0.27)));
    f.headU = { tAlb: { value: def.map }, tNrm: { value: def.nrm || F.n }, tMask: { value: S.mask }, tWr: { value: S.wr }, tPore: { value: S.pore }, tFace: { value: S.face },
      uTone: { value: tone }, uIris: { value: iris }, uWr: { value: new THREE.Vector3() }, uSkinP: v4(sp.rough ?? 0, sp.pores ?? 0.6, sp.relief ?? 1.2, sp.flush ?? 0),
      uEyeP: v4(sp.pupil ?? 0.38, 0, Math.min(1, Math.max(0.6, 0.45 + lum(tone) * 1.5)), drop), uLids: v4(...L), uRed: { value: sp.red ?? 0 }, uEyeRot: { value: new THREE.Matrix3() } };
    f.headMesh = attach(g, mk('head', f.headU), H);
  }
  if (c.hair) {
    const g = share(c.hair), hp = rec.hairp || {}, soft = fine && c.hfrom === 0 && T >= 2;
    if (c.hair.follow && f.headPart) { const a = own(g.attributes.position, 3); g.setAttribute('position', a); f.follow = { ...c.hair.follow, attr: a, base: c.hair.geo.attributes.position.array }; f.own.push(g); }
    f.hairU = { tShell: { value: c.shell || F.h }, tBeard: { value: c.beard || F.h }, tCards: { value: S.cards }, tFace: { value: S.face }, uHairC: col(rec.hc || '#15110f'), uBeardC: col(rec.bc || rec.hc || '#15110f'),
      uHairP: v4(hp.rough ?? 0.45, hp.shine ?? 1, hp.lash ?? 1.2, soft ? 0.8 : 0.42) };
    const hm = f.hairMesh = attach(g, mk('hair', f.hairU), c.hair);
    hm.customDepthMaterial = hairDepth(f.hairU); f.mats.push(hm.customDepthMaterial);
    if (soft) { const m2 = f.softMesh = attach(g, mk('hair', f.hairU, { soft: true }), c.hair, false); m2.renderOrder = 2; }
  }
  if (c.body.lens) {
    const m = lensMaterial(c.body.lens, f.u); f.mats.push(m);
    const me = new THREE.SkinnedMesh(c.body.lens.geo, m); me.frustumCulled = false; me.renderOrder = 3;
    me.bind(skel, new THREE.Matrix4()); body.add(me);
  }
  f.helpers = helpersOf(def.K); f.lod = -1; f.spring = { p: new THREE.Vector3(), v: new THREE.Vector3(), last: new THREE.Vector3(), init: false };
  setLod(f, 0);
}

export function setLod(f, l) {
  if (l === f.lod) return; f.lod = l;
  for (const [part, g, head] of f.parts) useLod(part, g, head ? Math.max(0, l - (f.def.rec.tier === 0 && l === 1 ? 1 : 0)) : l);
  if (f.softMesh) { const near = f.headGeo ? f.headGeo.drawRange.start === 0 : l === 0; f.softMesh.visible = near; f.hairU.uHairP.value.w = near ? 0.8 : 0.42; }
}

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
export const LOD = [5, 14];
// After the body has moved.
export function settle(f, dt, s) {
  for (const h of f.helpers) drive(h, f.bones[h.d].quaternion, f.bones[h.i].quaternion);
  // hair and loose cloth lag behind the body on a spring
  const S = f.spring, mo = f.motion ?? 1;
  if (tier() === 0 || mo <= 0) return;
  const hb = f.bones[f.def.bi.head]; hb.getWorldPosition(_p);
  if (!S.init || _p.distanceToSquared(S.last) > 4) { S.p.copy(_p); S.v.set(0, 0, 0); S.init = true; }
  S.last.copy(_p);
  const h = Math.min(dt, 0.05);
  if (h > 0) {
    _d.subVectors(_p, S.p); S.v.addScaledVector(_d, 90 * h).multiplyScalar(Math.exp(-9 * h)); S.p.addScaledVector(S.v, h);
  }
  _d.subVectors(S.p, _p).clampLength(0, 0.06);
  const air = s.pose === 'float' ? 1 : 0, wind = f.wind || 0, t = f.t;
  _d.x += Math.sin(t * 1.3) * 0.012 * wind + Math.sin(t * 0.7) * 0.01 * air; _d.z += Math.cos(t * 1.1) * 0.01 * wind; _d.y += 0.025 * air + Math.sin(t * 0.9) * 0.008 * air;
  f.root.getWorldQuaternion(_q).invert(); _d.applyQuaternion(_q).multiplyScalar(mo);
  f.u.uSway.value.copy(_d).multiplyScalar(0.8); f.u.uSwayK.value = (0.0015 + 0.004 * wind + 0.004 * air) * mo;
  f.clothSway.copy(_d).multiplyScalar(0.7); f.clothSway.y *= 0.3;
}

export function undress(f) {
  for (const g of f.own) { for (const k in g.attributes) if (g.attributes[k].usage !== THREE.DynamicDrawUsage) g.deleteAttribute(k); g.setIndex(null); g.dispose(); }
  f.set.refs--; f.def.live--; f.def.used = performance.now();
}
export { castLight };
