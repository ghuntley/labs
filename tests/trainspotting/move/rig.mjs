// Figures without a browser: the real animator on real skeletons, driven the way the stage drives it.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Director, layoutsFor, GAMES, mod, root } from '../harness.mjs';

const real = globalThis.fetch;
globalThis.fetch = async u => {
  const s = String(u?.url || u);
  if (!s.startsWith('file:')) return real(u);
  const f = fileURLToPath(s.split('?')[0]);
  return existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 });
};

export const THREE = await mod('gfx/three.js');
const { pack } = await mod('gfx/assets.js');
export const anim = await mod('cast/anim.js');
const { fileFor } = await mod('cast/roster.js');
const { chapter, scene } = await mod('core/script.js');
const { MOODS, faceOf } = await mod('core/moods.js');
await anim.loadRig();

const assets = {};
let rig = null;
export async function asset(id) {
  if (assets[id]) return assets[id];
  const d = await pack(`cast/${fileFor(id)}.bin`), list = d.parts.map(p => [d, p]);
  if (d.body) { const b = await pack(`cast/${d.body}.bin`); list.unshift(...b.parts.filter(p => p.kind !== 'head' && p.kind !== 'hair').map(p => [b, p])); }
  if (d.head) { const h = await pack(`cast/${d.head}.bin`); for (const p of h.parts) if (p.kind === 'head' || p.kind === 'hair') list.push([h, p]); }
  const parts = list.filter(([s, p]) => s.v[p.k + '.p'] && p.kind !== 'hair').map(([s, p]) => {
    const g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    at('position', Float32Array.from(s.v[p.k + '.p'], v => v / 8000), 3); at('skinIndex', s.v[p.k + '.j'], 4); at('skinWeight', s.v[p.k + '.w'], 4, true);
    g.setIndex(new THREE.BufferAttribute(s.v[p.k + '.i'], 1));
    const names = p.morphs || [];
    if (names.length) { g.morphAttributes.position = names.map(() => g.attributes.position); g.morphTargetsRelative = true; }
    return { g, m: new THREE.MeshBasicMaterial(), names, kind: p.kind };
  });
  let head = null;
  if (d.face) {
    const R = await mod('cast/look/rig.js');
    head = R.readHead(rig ||= R.readRig(await pack('cast/look/rig.bin')), await pack(`cast/look/${d.face}.bin`), d.v);
    const h = R.plainHead(head), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(h.P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(h.J, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(h.W, 4, true)); g.setIndex(new THREE.BufferAttribute(h.I, 1));
    parts.push({ g, m: new THREE.MeshBasicMaterial(), names: [], kind: 'head' });
  }
  return (assets[id] = { d, parts, head });
}
export const figure = async id => { const a = await asset(id), f = new anim.Actor(a, id); if (a.head) Object.assign(f.hasShape, a.head.has); return f; };

// A stand-in for app/stage.js around a bare scene.
export async function stage({ set = 'leith', me = ['renton', [7, 0, 0]], cast = {}, lines = {}, tris = null, id = 'test', run } = {}) {
  const ch = chapter({ id, lines, scenes: [scene({ id: 's', set, me, cast, *run(g) { if (run) yield* run(g); yield () => false; } })] });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch), seed: 7 });
  d.start(0); d.update(1 / 60, {});
  const S = { d, figs: {}, props: {}, opts: { shake: 1, flash: 1, motion: 1 }, v: { q: { mat: 3 }, cam: new THREE.PerspectiveCamera() }, sight: () => tris || new Float32Array(0) };
  S.v.cam.position.set(7, 1.6, 4);
  for (const k in d.cast) {
    const a = d.cast[k], f = await figure(a.model);
    f.root.scale.setScalar(a.scale); f.root.rotation.order = 'YXZ';
    S.figs[k] = { f, a, model: a.model, head: new THREE.Vector3(), anim: null, mood: undefined };
  }
  S.f = k => S.figs[d.who(k).id].f;
  S.step = (sec = 1 / 30, dt = 1 / 30) => {
    for (let t = 0; t < sec - 1e-6; t += dt) {
      d.update(dt, {});
      for (const k in S.figs) {
        const g = S.figs[k], { f, a } = g, b = a.b, sp = d.speaking, talking = !!sp && sp.by === a && sp.t < sp.dur;
        f.root.position.set(b.x, b.y + a.dy, b.z); f.root.rotation.set(a.tilt, b.ry, a.roll, 'YXZ');
        const mood = talking ? sp.line.mood : a.moodName, held = talking ? 1 : 0.7;
        if (mood !== g.mood || held !== g.heldK) { g.mood = mood; g.heldK = held; const F = faceOf(mood); for (const n in F) F[n] *= held; f.setMood(F, 0.7, mood, held); f.jaw = MOODS[mood]?.[4] ?? 1; if (g.anim === null) f.settleFace(); }
        f.talking = talking; f.lips = null;
        f.speech = talking ? { line: sp.line, t: sp.t, dur: sp.dur, ch: d.ch.id, voiced: false } : null;
        f.moodName = mood; f.moodK = held; f.hearing = !talking && sp?.by && sp.by !== a ? sp : null; f.extra = a.extra; f.person = a; f.stage = S;
        let want = b.speed > 0.15 && !a.lockPose ? 'move' : a.anim; f.gait = a.gait;
        if (talking && want === 'idle') want = (MOODS[sp.line.mood] || MOODS.calm)[2];
        if (want !== g.anim) { const fade = g.anim === null ? 0 : 0.3; if (want === 'move') f.move(fade); else f.play(want, fade); g.anim = want; }
        f.speed = b.speed;
        const by = sp?.by; f.look = a.lookAt ? new THREE.Vector3().copy(d.point(a.lookAt)) : by && by !== a ? S.figs[by.id]?.head || null : talking && !a.isMe ? S.figs[d.me.id].head : null;
        f.eyesShut = a.eyes || a.anim === 'sleep';
        f.update(dt); f.root.updateMatrixWorld(true); f.bonePos('head', g.head); g.head.y += 0.08;
      }
      for (const k in d.props) {
        const P = d.props[k]; let o = S.props[k];
        if (!o) { const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.08).translate(0, 0.075, 0))); o = S.props[k] = { P, m }; }
        o.m.position.set(P.x, P.y, P.z); o.m.rotation.set(P.rx, P.ry, P.rz, 'YXZ');
      }
    }
  };
  S.step();
  return S;
}

// A flat rectangle of triangles, for seats and floors.
export function slab(x, y, z, w = 1, l = 1) {
  const a = x - w / 2, b = x + w / 2, c = z - l / 2, e = z + l / 2;
  return [a, y, c, b, y, c, b, y, e, a, y, c, b, y, e, a, y, e];
}
export { root };

// Writes the posed meshes of some figures for tests/trainspotting/move/sketch.py to draw.
const dumped = new Set();
export function dump(dir, name, figs) {
  const out = [];
  for (const f of figs) {
    f.root.updateMatrixWorld(true);
    const file = `${dir}/${f.id}.mesh`;
    if (!dumped.has(file)) {
      dumped.add(file);
      const parts = f.asset.parts, buf = [];
      for (const p of parts) {
        const A = p.g.attributes, n = A.position.count, I = p.g.index.array;
        buf.push(new Uint32Array([n, I.length, p.kind === 'head' ? 1 : 0]), new Float32Array(A.position.array), new Uint8Array(A.skinIndex.array), new Uint8Array(A.skinWeight.array), new Uint32Array(I));
      }
      writeFileSync(file, Buffer.concat(buf.map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
    }
    const M = new Float32Array(32 * 12), m = new THREE.Matrix4();
    for (let i = 0; i < 32; i++) {
      const r = f.rest[i], e = m.multiplyMatrices(f.bones[i].matrixWorld, new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)).elements;
      for (let k = 0; k < 12; k++) M[i * 12 + k] = e[(k % 4) * 4 + Math.floor(k / 4)];
    }
    out.push({ id: f.id, m: Array.from(M, v => +v.toFixed(4)) });
  }
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(out));
}
