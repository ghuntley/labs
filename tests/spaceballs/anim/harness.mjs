// Runs the animator in node on real skeletons from the cast.
import { readFileSync } from 'node:fs';
import { inflate, decode, interleave } from '../../../games/spaceballs/js/core/pack.js';
import { unzig } from '../../../games/spaceballs/js/cast/headkit.js';
import { measure } from '../../../games/spaceballs/js/anim/shape.js';
import { useLibrary, addLibrary, LIB, Skel } from '../../../games/spaceballs/js/anim/rig.js';
import { Animator } from '../../../games/spaceballs/js/anim/animator.js';
import { clip } from '../../../games/spaceballs/js/core/clips.js';
import { CAST } from '../../../games/spaceballs/js/core/vocab.js';

const root = new URL('../../../games/spaceballs/assets/', import.meta.url);
export const load = async n => decode(await inflate(readFileSync(new URL(n, root))));
export async function init() { if (!LIB.clips) { const [a, b] = await Promise.all([load('anim/anim.bin'), load('anim/more.bin')]); if (!LIB.clips) { useLibrary(a); addLibrary(b); } } }

// A principal head without its rendering, as anim/perform.js sees it.
let kit = null;
export async function fakeHead() {
  const { decodeKit } = await import('../../../games/spaceballs/js/cast/headkit.js');
  kit ||= decodeKit(await load('cast/heads/kit.bin'));
  return { face: { at: kit.at, names: kit.names, K: kit.names.length, rich: true }, W: new Float32Array(kit.names.length), extra: { flush: 0, pupil: 0 } };
}

// A body without its rendering, measured as the game measures it.
const defs = new Map();
export async function bodyDef(file) {
  if (defs.has(file)) return defs.get(file);
  const pk = await load(`cast/${file}.bin`), m = pk.meta;
  const face = m.shapes ? { names: m.shapes, K: m.shapes.length, at: Object.fromEntries(m.shapes.map((s, i) => [s, i])) } : null;
  const def = { name: 'cast/' + file, J: Float32Array.from(m.J), eye: m.eye, h: m.h, female: !!m.f, meta: m, sock: m.sock || {}, face, extra: m.extra || [] };
  const pos = Float32Array.from(unzig(pk.u8(m.p), 3), v => v * m.sc / 8191), j = interleave(pk.u8(m.j), 4), w = interleave(pk.u8(m.w), 4), mt = interleave(pk.u8(m.mt), 4);
  const idx = unzig(pk.u8(m.i), 1, Uint16Array).subarray(0, m.op);
  def.shape = measure(def, pos, j, w, mt, idx); def.mesh = { pos, j, w, mt, idx };
  defs.set(file, def); return def;
}

export async function rig(kind = 'starr', file = kind, o = {}) {
  await init();
  const def = await bodyDef(file), m = def.meta, face = def.face;
  const h = CAST[kind]?.h || 1.8;
  const body = { def, height: h, scale: h / m.h, style: m.style || kind, drive: {}, u: face ? { uFace: { value: new Float32Array(face.K) } } : {}, extra: {} };
  const a = { kind, x: 0, y: 0, z: 0, yaw: 0, speed: 0, h, loop: 'idle', act: null, actN: 0, held: { R: null, L: null }, st: {}, fx: {}, o: {}, seed: 0.3, visible: true, isActor: true };
  if (o.head) body.head = await fakeHead();
  const an = new Animator(body, a), sk = new Skel(def.J);
  const R = {
    an, a, body, sk, ctx: { look: 0, lookPitch: 0, dist: 3 },
    do(name, o = {}) { const c = clip(name); a.act = { name, t: 0, d: c.d, hit: c.hit, n: ++a.actN, down: c.down, ...o }; return a.act; },
    step(s = 1 / 30, dt = 1 / 30) {
      for (let i = 0, n = Math.max(1, Math.round(s / dt)); i < n; i++) {
        if (a.act) { a.act.t += dt; if (a.act.t >= a.act.d && !a.act.loop) { if (a.act.down) { a.loop = a.act.down; a.act = null; } else if (a.act.hold) a.act.t = a.act.d; else a.act = null; } }
        if (a.talk) a.talk.t += dt;
        if (a.hear) a.hear.t += dt;
        R.each?.();
        a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
        an.update(dt, a, R.ctx);
      }
      sk.bind(an.cur); return R;
    },
    // joint position in world metres
    at(i) { return sk.wp[i].map(v => v * body.scale); },
  };
  return R;
}
