// Takes bodies, clothes and motion out of the cast for the crowd baker (build.py).
//   node extract.mjs job.json out_dir
// The cast and its performer run here without a screen, so whatever they build today is what gets baked.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.env.DC_ROOT || fileURLToPath(new URL('../../../../', import.meta.url));
const JS = path.join(ROOT, 'games/dark-city/js/');
const imp = p => import(pathToFileURL(JS + p).href);

// ---- just enough of a browser for the cast to build its textured figures
globalThis.fetch = async u => { const p = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };
globalThis.createImageBitmap = async (src, o = {}) => ({ width: o.resizeWidth || 1024, height: o.resizeHeight || 1024, close() {} });
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) };

const THREE = await imp('vendor/three.js');
const { tier } = await imp('core/quality.js');
const { createCast } = await imp('cast/index.js');
const B_ = await imp('cast/build.js');
const { TUNE: CT } = await imp('cast/tuning.js');

const renderer = { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 4 }, initTexture() {}, copyTextureToTexture() {}, getContext: () => ({}), properties: { get: () => ({}) }, state: {} };
const R = { THREE, renderer, q: { ...tier('high'), shadows: 0 }, capture: true, speech: true, settings: { shake: 1, flash: 1, motion: 1 }, camera: new THREE.PerspectiveCamera(50, 1.78), scene: new THREE.Scene() };
R.camera.position.set(0, 1.6, 3); R.camera.updateMatrixWorld();
const cast = await createCast(R, { props: false });
const [jobFile, OUT] = process.argv.slice(2);
const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

let inner = cast;
if (!cast.load || !cast.kit) { const probe = await cast.create(cast.ids()[0], {}); inner = probe.cast; probe.dispose(); }
const kit = inner.kit;

// surface classes as the cast shades them
const shadeSrc = fs.readFileSync(JS + 'cast/shade.js', 'utf8');
const SURF = {};
for (const m of (shadeSrc.match(/const SURF = \{([\s\S]*?)\};/)?.[1] || '').matchAll(/(\w+):\s*\[([^\]]+)\]/g)) SURF[m[1]] = m[2].split(',').map(Number);
let strands = null; try { if (fs.existsSync(JS + 'cast/strands.js')) strands = await imp('cast/strands.js'); } catch { strands = null; }

class Dump {
  constructor() { this.meta = {}; this.views = {}; this.blobs = []; this.off = 0; }
  add(k, a, T = Float32Array) {
    const arr = a instanceof T ? a : T.from(a), b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    this.views[k] = [{ Float32Array: 'f4', Uint32Array: 'u4', Uint8Array: 'u1' }[T.name], this.off, arr.length];
    const pad = (4 - (b.length % 4)) % 4; this.blobs.push(b, Buffer.alloc(pad)); this.off += b.length + pad;
  }
  save(name) { fs.writeFileSync(`${OUT}/${name}.bin`, Buffer.concat(this.blobs)); fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ ...this.meta, views: this.views })); }
}
const floats = at => { const n = at.count, k = at.itemSize, o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = at.getComponent(i, c); return o; };
const lods = g => { const I = g.index.array, [a, b] = g.userData.lod || [I.length, 0]; return [I.subarray(0, a), b ? I.subarray(a, a + b) : I.subarray(0, a)]; };

// ---- one kind of person, possibly redressed
async function person(spec) {
  const id = cast.has(spec.id) ? spec.id : spec.alt?.find(a => cast.has(a)) || cast.ids()[0];
  const base = await inner.load(id, {});
  const def = { ...base.def };
  if (spec.face && kit.faces[spec.face]) def.face = spec.face;
  if (spec.girth != null) def.girth = spec.girth;
  if (spec.h) def.h = spec.h;
  let wear = def.wear.map(([w, c]) => [w, [...c]]);
  if (spec.bare) wear = wear.filter(([w]) => !kit.wearInfo[w]?.hat);
  if (spec.drop) wear = wear.filter(([w]) => !new RegExp(spec.drop).test(w));
  if (spec.coat && kit.wearInfo[spec.coat]) wear[0][0] = spec.coat;
  for (const [w, c] of spec.add || []) if (kit.wearInfo[w]) wear.push([w, c]);
  if (spec.tint && wear[0]) wear[0][1][0] = spec.tint;
  if (spec.hair !== undefined) def.hair = spec.hair && kit.hair[spec.hair[0]] ? spec.hair : spec.hair === null ? null : def.hair;
  def.wear = wear;
  const face = await kit.face(def.face, true);
  const items = wear.filter(([w]) => kit.wearInfo[w]);
  const parts = await Promise.all(items.map(async ([w, cols]) => ({ g: await kit.wear(w), cols, slot: { u: 0, v: 0, s: 1 } })));
  const { geo, hem } = B_.outfit(kit, parts, def, face, true);
  const hat = parts.find(q => q.g.meta.hat)?.g.meta.hat, neck = parts.some(q => q.g.meta.neck);
  const hair = def.hair && kit.hair[def.hair[0]] ? await kit.hairGeo(def.hair[0]) : null;
  const asset = { ...base, def, face, fr: face.meta.fr, geo, hem, neck, hat: !!hat, height: def.h || base.height, hair: hair ? B_.hairGeometry(hair, face, hat) : null, hairTex: hair?.tex || null, groom: hair?.groom || null, strands: null, refs: 1, shared: false };
  delete asset.proxy;
  const f = inner.spawn(id, asset, { seed: spec.name || id, imply: false });
  R.scene.add(f.root);
  return { id, def, face, parts, asset, f, hair };
}

// ---- posing
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0);

// Turns a bone about an axis given in body space.
function turnWorld(f, b, axis, ang) {
  const i = f.B[b], p = f.kit.parent[i], q = Q(); if (p >= 0) f.chain(p, q, V());
  const d = Q().setFromAxisAngle(axis, ang), inv = q.clone().invert();
  f.bones[i].quaternion.premultiply(inv.multiply(d).multiply(q));
}

// The assembly's obeisance: the head leads, the back follows from the hips, the arms go on hanging.
function bow(f, k, o = {}) {
  const sm = (a, b) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
  const head = sm(0, 0.75), back = sm(0.1, 1), depth = o.depth ?? 1;
  const arms = ['L', 'R'].map(s => { const q = Q(); f.chain(f.B['upperArm' + s], q, V()); return q; });
  f.feetKeep();
  const hip = f.bones[0].position; hip.z -= 0.08 * back * depth; hip.y -= 0.015 * back * depth;
  turnWorld(f, 'hips', X, 0.24 * back * depth);
  f.feetBack();
  for (const [b, a] of [['spine', 0.22], ['chest', 0.18], ['upperChest', 0.14]]) f.rot(f.B[b], a * back * depth, 0, 0);
  f.rot(f.B.neck, 0.22 * head * (o.head ?? 1), 0, 0); f.rot(f.B.head, 0.26 * head * (o.head ?? 1), 0, 0);
  ['L', 'R'].forEach((s, i) => {
    f.shrug(s, -0.02 * back, 0.06 * back);
    // the upper arm keeps most of its hang in the world
    const u = f.B['upperArm' + s], pq = Q(); f.chain(f.kit.parent[u], pq, V());
    const now = pq.clone().multiply(f.bones[u].quaternion);
    const want = now.clone().slerp(arms[i], 0.72);
    f.bones[u].quaternion.copy(pq.invert().multiply(want));
  });
}

function capture(f, nb) {
  f.root.updateMatrixWorld(true);
  const inv = f.body.matrixWorld.clone().invert(), M = new THREE.Matrix4(), out = new Float32Array(nb * 16);
  for (let i = 0; i < nb; i++) { M.multiplyMatrices(inv, f.bones[i].matrixWorld).multiply(f.skeleton.boneInverses[i]); M.toArray(out, i * 16); }
  return out;
}

// Drives the figure through its own performer, then lays our changes over the result.
function drive(f, c) {
  const s = { ...(c.state || {}) }, gait = c.gait && f.clip(c.gait, 'gait');
  const clip = gait || f.clip(c.clip || f.idleClip) || f.clip('idle');
  if (gait) { s.speed = gait.speed * f.hipW; s.gait = c.gait; s.gaitForce = true; } else s.pose = c.clip || f.idleClip;
  const per = gait ? gait.dur / (gait.cycles || 1) : clip.dur;
  let hook = null;
  const bear0 = Object.getPrototypeOf(f).bear, gest0 = Object.getPrototypeOf(f).gesture;
  f.bear = function (dt, st, fr) { bear0.call(this, dt, st, fr); hook?.pre?.(); };
  f.gesture = function (dt, st, fr) { gest0.call(this, dt, st, fr); hook?.post?.(); };
  const at = t => { if (gait) { f.phase = ((t / per) % 1 + 1) % 1; f.speed = s.speed; f.moveW = 1; } else f.t = t; };
  return { s, clip, per, gait, at, set: h => (hook = h), done: () => { delete f.bear; delete f.gesture; f.handShape = null; } };
}

function record(f, c) {
  const nb = f.bones.length, D = drive(f, c), n = c.n || 1, frames = new Float32Array(n * nb * 16);
  const span = c.span || D.per, t0 = c.t0 || 0;
  f.teleport(); f.started = false; f.bd = null; f.handShape = null;
  const shape = (i, k) => ({
    pre: () => { if (c.stoop) f.bend(c.stoop); if (c.bow) bow(f, k, { ...(c.bow === true ? {} : c.bow) }); },
    post: () => { if (c.chin) f.rot(f.B.head, c.chin, 0, 0); if (c.tilt) f.rot(f.B.head, 0, 0, c.tilt); },
  });
  // settle
  D.set(shape(0, 0));
  f.update(0, D.s);
  const dt = 1 / 30;
  if (D.gait) for (let i = 0; i < 90; i++) { D.at(t0 - (90 - i) * dt); f.update(dt, D.s); }
  else { D.at(t0); f.update(0, D.s); }
  let now = t0;
  for (let i = 0; i < n; i++) {
    const k = c.loop === false ? (n > 1 ? i / (n - 1) : 0) : i / n;
    D.set(shape(i, k));
    if (c.bow) { D.at(t0); f.fresh = true; f.update(0, D.s); }
    else {
      const want = t0 + k * span;
      if (D.gait) { while (now < want - 1e-6) { const st = Math.min(dt, want - now); now += st; D.at(now - st); f.update(st, D.s); } D.at(want); f.update(1e-5, D.s); }
      else { D.at(want); f.fresh = true; f.update(0, D.s); }
    }
    frames.set(capture(f, nb), i * nb * 16);
  }
  D.done();
  return { frames, meta: { name: c.name, n, dur: span, loop: c.loop !== false, speed: D.gait ? D.gait.speed * f.hip : 0, clip: D.clip.name } };
}

// ---- out
const done = [];
for (const spec of job.people || []) {
  const P = await person(spec), { f, face, asset, parts, def } = P, d = new Dump(), name = spec.name || spec.id;
  // face at rest, wearing its expression
  const st = { mood: spec.mood || def.mood || 'calm', moodK: spec.moodK ?? 0.8 };
  f.blinkT = 99; f.blink = -1;
  for (let i = 0; i < 20; i++) { f.blinkT = 99; f.blink = -1; f.update(1 / 30, st); }
  const w = Float32Array.from(f.wOut || f.w);
  for (const [k, v] of Object.entries(spec.expr || {})) if (kit.S[k] != null) w[kit.S[k]] = v;
  B_.morph(f.headGeo, face, w, true);

  const g = asset.geo, A = g.attributes;
  d.add('c.p', floats(A.position)); d.add('c.n', floats(A.normal)); d.add('c.uv', floats(A.uv));
  d.add('c.j', Uint8Array.from(A.skinIndex.array), Uint8Array); d.add('c.w', floats(A.skinWeight));
  d.add('c.col', floats(A.color)); d.add('c.t1', floats(A.aT1)); d.add('c.t2', floats(A.aT2)); d.add('c.k', Uint8Array.from(A.aK.array), Uint8Array);
  const part = new Uint8Array(A.position.count), zone = new Uint8Array(A.position.count); let o = 0;
  parts.forEach((q, i) => { for (let v = 0; v < q.g.n; v++) { part[o + v] = i; zone[o + v] = q.g.k[v * 3]; } o += q.g.n; });
  d.add('c.part', part, Uint8Array); d.add('c.zone', zone, Uint8Array);
  const [ci, cl] = lods(g); d.add('c.i', ci, Uint32Array); d.add('c.lo', cl, Uint32Array);

  const h = face.head, H = f.headGeo.attributes;
  d.add('h.p', floats(H.position)); d.add('h.n', floats(H.normal)); d.add('h.uv', floats(H.uv));
  d.add('h.j', Uint8Array.from(H.skinIndex.array), Uint8Array); d.add('h.w', floats(H.skinWeight)); d.add('h.k', Uint8Array.from(h.kind), Uint8Array);
  if (h.x) d.add('h.x', Uint8Array.from(h.x), Uint8Array); if (h.cr) d.add('h.cr', Uint8Array.from(h.cr), Uint8Array);
  d.add('h.i', lods(f.headGeo)[0], Uint32Array); d.add('h.lo', lods(f.headGeo)[1], Uint32Array);

  let hair = null;
  if (asset.hair && lods(asset.hair)[0].length) {
    const G = asset.hair.attributes;
    d.add('r.p', floats(G.position)); d.add('r.n', floats(G.normal)); d.add('r.uv', floats(G.uv));
    d.add('r.j', Uint8Array.from(G.skinIndex.array), Uint8Array); d.add('r.w', floats(G.skinWeight)); d.add('r.ao', floats(G.aAO)); d.add('r.op', floats(G.aOp));
    d.add('r.i', lods(asset.hair)[0], Uint32Array);
    let col = new THREE.Color('#' + def.hair[1]);
    if (asset.groom && strands?.groomColor) col = strands.groomColor(col, asset.groom);
    else { const l = col.r * 0.3 + col.g * 0.59 + col.b * 0.11; col.multiplyScalar((0.012 + 0.75 * l ** 0.85) / Math.max(l, 1e-3)); }
    hair = { tex: `h/${kit.hair[def.hair[0]]}.webp`, col: col.toArray(), groom: !!asset.groom };
  }
  const clips = [];
  for (const c of spec.clips || []) { const r = record(f, c); d.add('m.' + c.name, r.frames); clips.push(r.meta); }
  const sk = f.head.material.userData.skin;
  d.meta = {
    name, id: P.id, fr: asset.fr, sex: f.sex, height: f.height, scale: f.scale, hip: f.hip, alien: !!def.alien, hem: asset.hem, hat: asset.hat, girth: def.girth || 0,
    bones: kit.bones, parent: kit.parent, joints: f.skeleton.boneInverses.map(m => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()).toArray()), mats: kit.mats, surf: kit.mats.map(m => SURF[m] || SURF.plain || [0.6, 0.2, 0, 10, 0.4]),
    parts: parts.map(q => ({ id: q.g.id, cols: q.cols, ...q.g.meta })),
    face: { id: face.id, ...face.meta, g: !!h.g, r: h.r, k: h.k, lash: h.lash, skinU: sk ? Object.fromEntries(Object.entries(sk).filter(([, u]) => u.value?.toArray && !u.value.isTexture).map(([k, u]) => [k, u.value.toArray()])) : null },
    hair, clips, tune: { irisGain: CT.irisGain, eyeWhite: CT.eyeWhite },
  };
  d.save(name); done.push(name);
  f.dispose();
  console.log(name, P.id, ci.length / 3, 'tris');
}
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify(done));
