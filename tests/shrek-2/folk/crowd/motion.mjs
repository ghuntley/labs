// Bakes crowd motion for each body. node motion.mjs <outdir> [set ...]
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from '../../../../games/shrek-2/vendor/three.module.min.js';
import { BASES } from '../../../../games/shrek-2/folk/looks.js';
import { BONES, PARENT, NB, B as BI, HEAD, STRIDE } from '../../../../games/shrek-2/folk/crowd/rig.js';
import { Body, C, A, armAt } from './solver/body.js';
import { Pose } from './solver/pose.js';
import { Gait, GAITS } from './solver/gait.js';
import { align } from './solver/skel.js';
import { CLIPS, carry } from './clips.mjs';

const STYLE = { weight: 1, bounce: 1, sway: 1, swing: 1, stride: 1, cadence: 1, stoop: 0.03, chin: 0, energy: 1, wide: 0.03, out: 0 };
const COMMON = 'fidget fidget2 fidget3 chat3 walk3 uneasy fret laugh peer jump call shake cower sway idle idle2 crossed hips clasp look chat chat2 listen gossip walk walk2 run runcheer cheer cheer2 wave wave2 hooray gasp gasp2 gasp3 gasp4 dance dance2 dance3 dance4 dance5 dance6 panic panic2 clap clap2 clap3 bow'.split(' ');
const HELD = 'idle idle2 look chat chat2 listen walk run runcheer cheer cheer2 wave hooray gasp gasp3 gasp4 dance dance3 dance6 panic clap clap3 bow'.split(' ');
const WORK = 'idle idle2 look chat work work2 stir ladle hammer inspect gauge walk walk2 run cheer cheer2 wave gasp gasp2 gasp3 dance dance3 dance5 panic panic2 clap bow'.split(' ');

// Motion sets: a body, a manner and what is carried.
export const SETS = {
  man: { base: 'man', id: 'townsman', gait: 'man', alt: 'g_hero_walk', clips: [...COMMON, 'guard'] },
  woman: { base: 'woman', id: 'townswoman', gait: 'woman', alt: 'g_lady_walk', fem: true, out: 0.1, st: { sway: 1.3, swing: 0.8, stride: 0.85, wide: -0.02, stoop: 0 }, clips: [...COMMON.filter(n => n !== 'dance5'), 'swoon'] },
  stout: { base: 'stout', id: 'lord', gait: 'heavy', alt: 'g_king_walk', heavy: true, out: 0.04, st: { weight: 1.35, sway: 1.6, bounce: 0.9, wide: 0.08, out: 0.06 }, clips: COMMON.filter(n => !/dance5|clap3|gossip|cheer2|hooray|jump|peer|fret|call|fidget3/.test(n)) },
  small: { base: 'small', id: 'elf', gait: 'small', small: true, out: 0.12, st: { weight: 0.7, bounce: 1.5, sway: 1.4, cadence: 1.1, out: 0.12 }, clips: WORK },
  kid: { base: 'small', id: 'kid', gait: 'small', alt: 'g_skip', small: true, out: 0.06, st: { weight: 0.6, bounce: 1.6, sway: 1.3, cadence: 1.15, out: 0.06 }, clips: 'idle idle2 look chat fidget walk walk3 run runcheer cheer cheer2 jump wave hooray gasp gasp2 gasp4 dance dance3 panic clap clap3 bow'.split(' ') },
  dwarf: { base: 'dwarf', id: 'dwarf', gait: 'heavy', small: true, heavy: true, out: 0.08, st: { weight: 1.1, bounce: 1.2, sway: 1.8, out: 0.1, wide: 0.08 }, clips: 'idle crossed hips chat walk run cheer cheer2 wave gasp gasp3 dance dance4 panic clap bow'.split(' ') },
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

function baseOf(name) {
  if (BASES[name]) return BASES[name];
  return JSON.parse(readFileSync(join(process.env.CAST_WORK || '/tmp/folk', 'crowd/extra', `base.${name}.json`), 'utf8'));
}
function figure(base, id) {
  const D = baseOf(base), root = new THREE.Group(), all = {}, bones = {}, rest = {}, world = {};
  for (const [n, p, x, y, z] of D.bones) {
    const b = new THREE.Bone(); b.name = n; world[n] = V(x, y, z);
    if (p) { b.position.copy(world[n]).sub(world[p]); all[p].add(b); } else { b.position.set(x, y, z); root.add(b); }
    all[n] = b; if (!D.helpers[n]) { bones[n] = b; rest[n] = b.position.clone(); }
  }
  return { id, look: '', rig: 'biped', root, bones, rest, world, height: D.height, body: D.body, def: { sockets: D.sockets } };
}

// Rest positions of the crowd skeleton.
export function restOf(D) {
  const W = Object.fromEntries(D.bones.map(([n, , x, y, z]) => [n, V(x, y, z)]));
  const sock = n => W[D.sockets[n].bone].clone().add(V(...D.sockets[n].pos));
  return BONES.map(n => {
    if (n === 'grip_l' || n === 'grip_r') return W['fingers1' + n.slice(4)].clone().lerp(W['index1' + n.slice(4)], 0.4);
    if (n === 'skirt_l' || n === 'skirt_r') return W['thigh' + n.slice(5)].clone();
    if (n === 'prop_r' || n === 'prop_l') return sock('hand' + n.slice(4));
    if (n === 'sway') return W.neck.clone();
    return W[n].clone();
  });
}

function bakeSet(name, S, holds = []) {
  const D = baseOf(S.base), fig = figure(S.base, S.id); if (S.fem) fig.motion = { gown: true };
  const B = new Body(fig), P = new Pose(B), J = B.S.j;
  const st = { ...STYLE, gait: S.gait, ...(S.st || {}) }, rest = restOf(D);
  const frames = [], clips = {};
  const list = [...S.clips.map(n => [n, n, null]), ...holds.flatMap(([h, names]) => (names || HELD).map(n => [`${n}@${h}`, n, h]))];
  for (const [key, n, hold] of list) {
    const K = CLIPS[n]; if (!K) throw new Error('no clip ' + n);
    const c = { fem: !!S.fem, heavy: !!S.heavy, small: !!S.small, out: S.out || 0, stoop: st.stoop, B, hold, dur: K.dur };
    let dur = K.dur, speed = 0, gait = null, g = null;
    if (K.gait) {
      g = GAITS[K.gait] || (K.gait === 'run' ? { run: 1 } : {});
      if (K.alt && S.alt) g = { clip: S.alt, only: 'walk' };
      if (hold === 'load' && K.mode === 'walk') g = GAITS.carry;
      gait = new Gait(B, st); speed = K.speed * Math.max(B.leg, B.H * 0.4) * (S.small && K.gait !== 'walk' && K.gait !== 'strut' ? 0.9 : 1);
      gait.advance(0, speed, g); dur = gait.cycle; speed = gait.sweep / (gait.duty * gait.cycle);
    }
    const at = frames.length, rec = [];
    let look = 0;
    for (let i = 0; i < K.n; i++) {
      const u = i / K.n;
      K.fn(P, u, c);
      if (gait) { gait.ph = u; gait.apply(P, 0, 1, g, true); }
      K.post?.(P, u, c);
      if (hold && !K.own) carry(P, u, c, K.mode === 'clap' ? 'cheer' : K.mode);
      look += P.v[C.look];
      B.solve(P.v);
      rec.push(record(B, J, P, rest, c, K));
    }
    secondary(rec, dur, rest, gait ? speed : 0);
    for (const r of rec) frames.push(r.f);
    clips[key] = { at, n: K.n, dur: +dur.toFixed(3), look: +(look / K.n).toFixed(2), ...(speed ? { speed: +speed.toFixed(3) } : {}) };
  }
  const raw = new Int16Array(frames.length * STRIDE);
  frames.forEach((f, i) => { for (let k = 0; k < STRIDE; k++) raw[i * STRIDE + k] = Math.max(-32767, Math.min(32767, Math.round(f[k] * (k < HEAD ? 8000 : 32767)))); });
  return { meta: { name, base: S.base, height: D.height, rest: rest.flatMap(v => v.toArray().map(x => +x.toFixed(4))), clips }, raw };
}

const tq = Q(), tq2 = Q(), tv = V(), tv2 = V();
function record(B, J, P, rest, c, K) {
  const f = new Float32Array(STRIDE), W = new Array(NB);
  const put = (i, q) => { f.set([q.x, q.y, q.z, q.w], HEAD + i * 4); };
  f[0] = J.hips.p.x - rest[0].x; f[1] = J.hips.p.y - rest[0].y; f[2] = J.hips.p.z - rest[0].z; f[3] = Math.min(1, Math.max(0, P.v[C.jaw]));
  for (let i = 0; i < NB; i++) {
    const n = BONES[i], p = PARENT[i]; let l = Q();
    if (n === 'jaw') l.setFromAxisAngle(X, f[3] * 0.16);
    else if (n.startsWith('grip')) { const s = n.endsWith('l') ? 1 : -1, cu = P.v[armAt(s) + A.curl]; l.setFromAxisAngle(Z, -(cu - 0.22) * 1.9 * s); }
    else if (n.startsWith('skirt')) {
      const th = J['thigh' + n.slice(5)];
      tv.set(0, -1, 0).applyQuaternion(th.l);
      // cloth follows the thigh part way, more readily forward than back
      const sw = Math.atan2(tv.z, -tv.y), sp = Math.atan2(tv.x, -tv.y);
      const k = c.fem ? 0.55 : 0.7;
      l.setFromEuler(new THREE.Euler(-(sw > 0 ? sw * k : sw * k * 0.7), 0, sp * 0.6, 'YXZ'));
    } else if (n.startsWith('prop')) {
      const k = n.endsWith('l') ? 0 : 1, hq = W[p], w = Q();
      const dir = B.edgeW[k] > 0.3 ? tv.copy(B.edge[k]) : tv.set(0, 0, 1).applyQuaternion(hq);
      if (c.hold === 'cup' || c.hold === 'basket' || c.hold === 'tray' || c.hold === 'load') {
        if (c.hold === 'cup' && B.edgeW[k] > 0.3) align(w, Y, Z, dir, Z); else w.identity();
      } else if (B.edgeW[k] > 0.3 || (K.name === 'hammer' || K.name === 'stir' || K.name === 'ladle')) {
        tv2.set(0, 0, 1); if (Math.abs(dir.z) > 0.9) tv2.set(0, dir.z > 0 ? -1 : 1, 0);
        align(w, Y, Z, dir, tv2);
      } else align(w, Y, Z, dir, tv2.set(k ? -1 : 1, 0, 0).applyQuaternion(hq));
      l.copy(hq).invert().multiply(w);
    } else if (n === 'sway') l.identity();
    else l.copy(J[n].l);
    put(i, l); W[i] = p < 0 ? l.clone() : W[p].clone().multiply(l);
  }
  return { f, hip: J.hips.p.clone(), hq: W[0], cq: W[3], head: J.head.p.clone() };
}

// Lagging swing of skirts and long hair, run around the loop until it settles.
function secondary(rec, dur, rest, speed) {
  const n = rec.length, dt = dur / n, sub = 6, h = dt / sub;
  const vel = rec.map((r, i) => rec[(i + 1) % n].hip.clone().sub(rec[(i + n - 1) % n].hip).multiplyScalar(0.5 / dt));
  const yawOf = q => { tv.set(0, 0, 1).applyQuaternion(q); return Math.atan2(tv.x, tv.z); };
  const spin = rec.map((r, i) => { let d = yawOf(rec[(i + 1) % n].hq) - yawOf(rec[(i + n - 1) % n].hq); d = Math.atan2(Math.sin(d), Math.cos(d)); return d * 0.5 / dt; });
  const sim = (k, damp, gain) => {
    const x = V(), v = V(), out = []; let a = 0, av = 0; const ao = [];
    for (let lap = 0; lap < 4; lap++) for (let i = 0; i < n; i++) {
      const acc = vel[(i + 1) % n].clone().sub(vel[(i + n - 1) % n]).multiplyScalar(0.5 / dt);
      const tgt = V(-acc.x * gain * 0.02, 0, -acc.z * gain * 0.02 - Math.min(speed, 5) * 0.035 * gain);
      for (let s = 0; s < sub; s++) {
        v.addScaledVector(tv.subVectors(tgt, x), k * h).multiplyScalar(Math.exp(-damp * h)); x.addScaledVector(v, h);
        av += ((-spin[i] * 0.12 * gain - a) * k) * h; av *= Math.exp(-damp * h); a += av * h;
      }
      if (lap === 3) { out.push(x.clone().clampLength(0, 0.35)); ao.push(Math.max(-0.4, Math.min(0.4, a))); }
    }
    return [out, ao];
  };
  const [sk, sa] = sim(60, 7, 1), [hr, ha] = sim(80, 8, 0.8);
  rec.forEach((r, i) => {
    for (const b of [BI.skirt_l, BI.skirt_r]) {
      const o = HEAD + b * 4; tq.fromArray(r.f, o);
      // hanging cloth swings toward +x by +roll about Z and toward +z by -pitch about X
      tq2.setFromEuler(new THREE.Euler(-sk[i].z, sa[i], sk[i].x, 'YXZ')); tq.premultiply(tq2); tq.toArray(r.f, o);
    }
    tq2.setFromEuler(new THREE.Euler(-hr[i].z * 0.8 + 0.05, ha[i] * 0.5, hr[i].x, 'YXZ')); tq2.toArray(r.f, HEAD + BI.sway * 4);
  });
}

// Held variants baked per set.
const HOLDS = {
  man: [['pole', 'idle guard look walk run cheer cheer2 shake gasp gasp3 dance panic clap bow'.split(' ')], ['flag', 'idle idle2 look chat walk run runcheer cheer cheer2 wave gasp gasp3 dance dance3 panic clap bow'.split(' ')],
    ['cup', 'idle idle2 look chat chat2 listen drink walk run cheer cheer2 gasp gasp3 dance dance6 panic clap bow'.split(' ')], ['cane', 'idle look chat walk run cheer2 wave gasp gasp3 dance panic clap bow'.split(' ')],
    ['load', 'idle walk run cheer gasp dance panic clap bow'.split(' ')], ['tray', 'idle look walk run cheer gasp dance panic clap bow'.split(' ')]],
  woman: [['flag', 'idle idle2 look chat walk run runcheer cheer wave gasp gasp3 dance dance3 panic clap bow'.split(' ')], ['fan', 'idle idle2 look chat listen gossip walk run cheer wave gasp gasp3 dance dance6 panic clap bow'.split(' ')],
    ['basket', 'idle look chat listen walk run cheer2 wave gasp gasp4 dance panic clap bow'.split(' ')], ['parasol', 'idle look chat walk run wave gasp gasp3 dance panic clap bow'.split(' ')],
    ['cup', 'idle look chat listen drink walk run cheer wave gasp dance panic clap bow'.split(' ')]],
  stout: [['cup', 'idle look chat drink walk run cheer gasp dance panic clap bow'.split(' ')], ['cane', 'idle look chat walk run cheer wave gasp dance panic clap bow'.split(' ')],
    ['flag', 'idle look chat walk run cheer wave gasp dance panic clap bow'.split(' ')], ['load', 'idle walk run cheer gasp dance panic clap bow'.split(' ')]],
  small: [['load', 'idle walk run cheer gasp dance panic clap bow'.split(' ')], ['cup', 'idle look chat inspect walk run cheer gasp dance panic clap bow'.split(' ')]],
  kid: [['flag', 'idle look walk run runcheer cheer wave gasp dance panic clap bow'.split(' ')]],
  dwarf: [['cup', 'idle look chat walk run cheer gasp dance panic clap bow'.split(' ')]],
};

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const [out, ...names] = process.argv.slice(2); mkdirSync(out, { recursive: true });
  for (const n of names.length ? names : Object.keys(SETS)) {
    const t = Date.now(), { meta, raw } = bakeSet(n, SETS[n], HOLDS[n] || []);
    writeFileSync(join(out, n + '.json'), JSON.stringify(meta)); writeFileSync(join(out, n + '.bin'), Buffer.from(raw.buffer));
    console.log(n, Object.keys(meta.clips).length, 'clips', raw.length / STRIDE, 'frames', (raw.byteLength / 1024) | 0, 'KB', Date.now() - t, 'ms');
  }
}

