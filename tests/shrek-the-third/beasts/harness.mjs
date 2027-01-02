// Drives figures in node without a renderer.
import { readFile } from 'node:fs/promises';
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import { createCast } from '../../../games/shrek-the-third/app/cast.js';
import { CAST, CLIPS } from '../../../games/shrek-the-third/core/vocab.js';

export const fakeR = (detail = 1) => ({ THREE, q: { detail, crowd: 1, shadows: 0 }, settings: { flash: 1, motion: 1 }, shade: m => m, capture: true });
export const makeCast = (detail = 1) => createCast(fakeR(detail));

export function actor(id, o = {}) {
  const [cast, costume] = id.split(':'), def = CAST[cast], scale = o.scale || 1;
  return { id: o.id || cast, uid: 1, cast, costume: costume || def[3][0], body: def[2], height: def[1] * scale, radius: 0.3, pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, roll: 0,
    base: 'idle', act: null, speed: 0, moveDir: [0, 0, 1], grounded: true, sneak: false, mode: 'ground', visible: true, lookAt: null, lookPoint() { return this.lookAt; },
    face: 'neutral', faceW: 1, talk: 0, speaking: null, fx: {}, squash: 0, ik: {}, flinch: null, scale, data: { still: true }, held: {}, seed: 1, alive: true, timeScale: 1, mount: null, ...o };
}

let seq = 0;
export function play(a, clip, o = {}) { const m = CLIPS[clip]; a.act = { clip, t: 0, dur: m.dur, speed: 1, hold: m.hold, loop: false, upper: m.upper, fade: 0.12, seq: ++seq, hits: m.hits, ...o }; return a.act; }

export function spawn(K, id, o = {}) {
  const a = actor(id, o), f = K.create(id, { seed: a.seed, actor: a, lod: 0 });
  if (f.standIn) throw new Error(`${id} fell back to the stand-in`);
  const ctx = { ground: () => 0, dist: 2, held: {}, ...(o.ctx || {}) };
  const step = (sec = 1 / 30, dt = 1 / 30) => {
    for (let t = 0; t < sec - 1e-6; t += dt) {
      if (a.act) { a.act.t += dt * a.act.speed; if (a.act.t >= a.act.dur) { if (a.act.hold) a.act.t = a.act.dur; else a.act = null; } }
      f.root.position.fromArray(a.pos); f.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      f.update(dt, a, ctx);
    }
    f.root.updateMatrixWorld(true);
  };
  const at = n => (f.bones[n] || f.socket(n)).getWorldPosition(new THREE.Vector3());
  return { a, f, ctx, step, at };
}

// Problems found in a packed model, as readable strings.
export function checkModel(m, id) {
  const bad = [], H = CAST[id.split(':')[0]][1], nv = m.pos.length / 3, nb = m.bones.length;
  if (nv < 200 || m.index.length < 300) bad.push('too little geometry');
  for (const k of ['pos', 'nrm', 'uv']) if (!m[k].every(Number.isFinite)) bad.push(`non-finite ${k}`);
  if (m.index.some(i => i >= nv)) bad.push('index out of range');
  if (nb > 255) bad.push(`${nb} bones`);
  if (m.mats.length > 255) bad.push(`${m.mats.length} surfaces`);
  m.bones.forEach((b, i) => { if (b.parent >= i) bad.push(`bone ${b.name} before its parent`); if (!b.p.every(Number.isFinite)) bad.push(`bone ${b.name} position`); });
  if (new Set(m.bones.map(b => b.name)).size !== nb) bad.push('duplicate bone names');
  for (let i = 0; i < nv; i++) {
    let s = 0; for (let k = 0; k < 4; k++) { s += m.sw[i * 4 + k]; if (m.sw[i * 4 + k] && m.si[i * 4 + k] >= nb) { bad.push('skin index out of range'); i = nv; break; } }
    if (i < nv && Math.abs(s - 255) > 2) { bad.push(`weights sum to ${s}`); break; }
    if (i < nv && m.surf[i * 4] >= m.mats.length) { bad.push('surface out of range'); break; }
  }
  for (const n of ['handR', 'handL', 'head', 'mouth', 'back', 'chest', 'seat', 'carry']) { const s = m.sockets[n]; if (!s) bad.push(`no socket ${n}`); else if (!(s.bone >= 0 && s.bone < nb) || !s.p.every(Number.isFinite)) bad.push(`bad socket ${n}`); }
  for (const s of m.springs) if (!m.bones.some(b => b.name === s.bone)) bad.push(`spring on missing bone ${s.bone}`);
  let lo = 1e9, hi = -1e9; for (let i = 1; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); }
  if (Math.abs(lo) > H * 0.06) bad.push(`feet at ${lo.toFixed(3)}`);
  if (hi < H * 0.7) bad.push(`only ${hi.toFixed(2)} tall`);
  if (!(m.info.eyeY > H * 0.4 && m.info.eyeY < H * 1.15)) bad.push(`eyes at ${m.info.eyeY}`);
  return bad;
}

export function finite(f) {
  for (const v of f.P) if (!Number.isFinite(v)) return false;
  for (let i = 0; i < f.S.n; i++) { const p = f.S.wp[i], q = f.S.q[i]; if (!Number.isFinite(p.x + p.y + p.z + q.x + q.y + q.z + q.w)) return false; }
  return true;
}
export const dirOf = (f, n = 'handR') => new THREE.Vector3(0, 0, 1).applyQuaternion(f.socket(n).getWorldQuaternion(new THREE.Quaternion()));
export const sockAt = (f, n) => f.socket(n).getWorldPosition(new THREE.Vector3());

// A cast that loads the baked hero models from disk.
export function diskAssets(o = {}) {
  const root = new URL('../../../games/shrek-the-third/', import.meta.url), log = [];
  const read = async p => { log.push(p); if (o.fail?.(p)) throw new Error('404 ' + p); const b = await readFile(new URL(p, root)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  return { log, url: p => p, buffer: read, texture: async p => { await read(p); const t = new THREE.Texture(); t.name = p; return t; } };
}
export const makeHeroCast = (detail = 3, o = {}) => createCast({ ...fakeR(detail), assets: diskAssets(o), ...o.R });
