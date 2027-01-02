// Stored motion: the first-release guides, generated takes and the interchange format shared with Python.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serialize, deserialize } from 'node:v8';
import { inflateSync } from 'node:zlib';
import { Seq, Pose, SRC, sk, NB, PAR, M, setHand, steadyTwist, mocap, libIndex } from './motion.mjs';
import { encode } from './encode.mjs';
import { readPack } from '../../../../games/the-matrix/anim/codec.js';

export const HERE = resolve(import.meta.dirname, '..');
export const FROZEN = JSON.parse(readFileSync(join(HERE, 'sources/frozen.json'), 'utf8'));
const STRIDE = 3 + NB * 4 + 2;

// ---------------------------------------------------------------- build cache
export function saveBuilt(dir, n, r) {
  mkdirSync(join(SRC, dir), { recursive: true });
  writeFileSync(join(SRC, dir, n + '.bin'), serialize({ dur: r.seq.dur, loop: r.seq.loop, travel: r.seq.travel, src: r.seq.src, f: r.seq.f.map(p => [p.q, p.p, p.c]), info: r.info, meta: r.meta }));
}
export function loadBuilt(dir, n) {
  const f = join(SRC, dir, n + '.bin'); if (!existsSync(f)) return null;
  const d = deserialize(readFileSync(f));
  return { seq: new Seq(d.f.map(([q, p, c]) => { const o = new Pose(); o.q.set(q); o.p.set(p); o.c.set(c); return o; }), d.dur, { loop: d.loop, travel: d.travel, src: d.src }), info: d.info, meta: d.meta };
}
export const GUIDE = { make: null };
// The first-release version of a clip: { seq, info, meta }.
export function guide(n) {
  let r = loadBuilt('guide', n);
  if (!r && GUIDE.make) r = GUIDE.make(n);
  if (!r) throw new Error('no guide for ' + n + ' (run node build.mjs once)');
  return r;
}

// ---------------------------------------------------------------- interchange
export function toBin(s) {
  const a = new Float32Array(s.n * STRIDE);
  s.f.forEach((p, i) => {
    sk.fk(p); const o = i * STRIDE, tr = s.travel ? s.travel[i] : [0, 0, 0];
    for (let d = 0; d < 3; d++) a[o + d] = p.p[d] + tr[d];
    a.set(sk.wq, o + 3); a[o + STRIDE - 2] = a[o + STRIDE - 1] = -1;
  });
  return Buffer.from(a.buffer);
}
export function fromBin(buf, fps = 30, src = 'kimodo') {
  const a = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), n = a.length / STRIDE, fr = [];
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE, p = new Pose(); p.p.set(a.subarray(o, o + 3));
    for (let b = 0; b < NB; b++) { if (PAR[b] < 0) M.qcopy(p.q, 0, a, o + 3); else M.qinvmul(p.q, b * 4, a, o + 3 + PAR[b] * 4, a, o + 3 + b * 4); }
    setHand(p.c, 0, 'relaxed'); setHand(p.c, 1, 'relaxed'); fr.push(p);
  }
  return steadyTwist(new Seq(fr, (n - 1) / fps, { src }));
}

// ---------------------------------------------------------------- generated takes
export const GEN = join(SRC, 'gen');
export function enqueue(job, seq) {
  mkdirSync(join(GEN, 'q'), { recursive: true });
  if (seq) { job.frames = seq.n; writeFileSync(join(GEN, 'q', job.name + '.bin'), toBin(seq)); }
  const f = join(GEN, 'q', job.name + '.json');
  writeFileSync(f + '.tmp', JSON.stringify(job)); renameSync(f + '.tmp', f);
}
export const jobOf = n => { const f = join(GEN, 'out', n + '.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; };
export function samples(n) {
  const j = jobOf(n); if (!j) return [];
  return Array.from({ length: j.samples ?? 2 }, (_, i) => fromBin(readFileSync(join(GEN, 'out', `${n}.${i}.bin`))));
}

// Chosen takes live in the repo, so the library rebuilds without the model.
const TAKES = join(HERE, 'gen/takes.mxa'), LOG = join(HERE, 'gen/takes.json');
let packed = null;
export function unpack(file) {
  const out = {};
  for (const [n, c] of Object.entries(readPack(new Uint8Array(inflateSync(readFileSync(file)))))) out[n] = c;
  return out;
}
export function seqOf(c, src = 'kimodo') {
  const fr = Array.from({ length: c.n }, (_, i) => c.frame(i));
  return new Seq(fr, c.dur, { loop: c.loop, src });
}
export function takeLog() { return existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8')) : {}; }
export function hasTake(n) { packed ||= existsSync(TAKES) ? unpack(TAKES) : {}; return !!packed[n]; }
// A chosen generated take and the job that made it.
export function genTake(n) {
  if (!hasTake(n)) throw new Error('no generated take ' + n);
  const s = seqOf(packed[n]); s.job = takeLog()[n]; return s;
}
export function keepTakes(picks) {
  hasTake('');
  const log = takeLog(), all = {};
  for (const n in packed) all[n] = { seq: seqOf(packed[n]), tol: 0.0015 };
  for (const [n, { seq, job }] of Object.entries(picks)) { all[n] = { seq, tol: 0.0015 }; log[n] = job; }
  const sorted = Object.fromEntries(Object.keys(all).sort().map(k => [k, all[k]]));
  writeFileSync(TAKES, encode(sorted));
  writeFileSync(LOG, '{\n' + Object.keys(log).sort().map(k => JSON.stringify(k) + ': ' + JSON.stringify(log[k])).join(',\n') + '\n}\n');
  packed = null;
}
export function pruneTakes(want) {
  hasTake(''); const log = takeLog(); let n = 0;
  for (const k of Object.keys(packed)) if (!want.has(k)) { delete packed[k]; delete log[k]; n++; }
  if (n) { writeFileSync(LOG, JSON.stringify(log)); keepTakes({}); }
  return n;
}
export const jobsDone = () => (existsSync(join(GEN, 'out')) ? readdirSync(join(GEN, 'out')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) : []);

// ---------------------------------------------------------------- captured segments
// 'name', 'name@a:b' (seconds), '~name' (mirrored).
export const CAPS_USED = new Set();
export function capTake(spec) {
  const mir = spec[0] === '~', [n, r] = (mir ? spec.slice(1) : spec).split('@'), meta = libIndex()[n];
  let s = mocap(n), hit = meta.hit;
  CAPS_USED.add(n);
  if (r) { const [a, b] = r.split(':').map(Number); s = s.cut(a, b); if (hit !== undefined) hit -= a; }
  s.center(0);
  if (s.fps > 31) s = s.retime(s.dur, 30);
  if (mir) s = s.mirror();
  if (hit !== undefined && hit >= 0 && hit <= s.dur) s.hit = hit;
  return s;
}
