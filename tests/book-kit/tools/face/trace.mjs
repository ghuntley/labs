#!/usr/bin/env node
// Runs a performer headless over lines of a pack and writes the channels it produced, for tools/face/plot.py.
//   node tools/face/trace.mjs pack.bin out.json [id,id,...] [--stats]
import { readFileSync, writeFileSync } from 'node:fs';
import { readPack } from '../../runtime/core/pack.js';
import { mannequin } from '../../runtime/core/figure.js';
import { install } from '../../runtime/face/index.js';
import { PHONES } from '../../runtime/face/track.js';
import { A } from '../../runtime/face/speech.js';

const [file, out, ids] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const b = readFileSync(file), face = (await install(null)).add('p', await readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
const CH = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthStretchL', 'mouthSmileL', 'mouthUpperUpL', 'mouthLowerDownL', 'mouthRollLower', 'browOuterUpL', 'browInnerUp', 'browDownL', 'eyeBlinkL', 'eyeWideL'];
const hz = 60, res = [];
for (const id of ids ? ids.split(',') : face.packs.get('p').ids) {
  const tr = face.track(id), f = mannequin(), p = face.performer(f, { seed: 'trace' }); p.lookAt([0, 1.65, 1.5]);
  for (let i = 0; i < 60; i++) f.update(1 / hz);
  const ch = Object.fromEntries([...CH, 'open', 'pitch', 'yaw', 'gx', 'gy'].map(c => [c, []]));
  const t0 = performance.now();
  for (let t = 0; t < tr.dur; t += 1 / hz) {
    p.sync(id, t); f.update(1 / hz);
    for (const c of CH) ch[c].push(+(f.face[c] || 0).toFixed(3));
    ch.open.push(+(p.fr[A.jaw] * (1 - p.fr[A.close])).toFixed(3));
    ch.pitch.push(+p.out.head.pitch.toFixed(4)); ch.yaw.push(+p.out.head.yaw.toFixed(4)); ch.gx.push(+f.gaze.yaw.toFixed(3)); ch.gy.push(+f.gaze.pitch.toFixed(3));
  }
  res.push({ id, hz, dur: tr.dur, expr: tr.expr, k: tr.k, ms: (performance.now() - t0) / ch.open.length, segs: Array.from(tr.cls, (c, i) => [PHONES[c], +tr.t0[i].toFixed(2), +tr.t1[i].toFixed(2), +tr.amp[i].toFixed(2), tr.stress[i]]).filter(s => s[0] !== 'sil'), events: tr.events, ch });
  p.dispose();
}
if (out) writeFileSync(out, JSON.stringify(res));
if (process.argv.includes('--stats') || !out) {
  const q = (a, x) => a.slice().sort((m, n) => m - n)[Math.floor(x * (a.length - 1))];
  let all = [], peaks = 0, secs = 0, vmax = [], shut = 0, tot = 0, missed = 0, closures = 0, rnd = [];
  for (const r of res) {
    const o = r.ch.jawOpen.map((v, i) => v - r.ch.mouthClose[i]);
    for (const [c, a, z] of r.segs) {
      for (let i = Math.ceil(a * hz); i < z * hz && i < o.length; i++) { all.push(o[i]); rnd.push(Math.max(r.ch.mouthFunnel[i], r.ch.mouthPucker[i])); tot++; if (o[i] < 0.03) shut++; }
      if (/^[PBM]$/.test(c)) { closures++; let m = 9; for (let i = Math.max(0, Math.floor((a - 0.08) * hz)); i <= z * hz && i < o.length; i++) m = Math.min(m, o[i]); if (m > 0.02) missed++; }
    }
    secs += r.dur;
    for (let i = 3; i < o.length - 3; i++) { if (o[i] > o[i - 1] && o[i] >= o[i + 1] && o[i] - Math.min(...o.slice(Math.max(0, i - 8), i + 8)) > 0.04) peaks++; vmax.push(Math.abs(o[i] - o[i - 1]) * hz); }
  }
  console.log(JSON.stringify({ lines: res.length, secs: +secs.toFixed(1), jaw: [0.1, 0.5, 0.9, 0.99].map(x => q(all, x)), round90: q(rnd, 0.9), peaksPerSec: +(peaks / secs).toFixed(2), speed99: +q(vmax, 0.99).toFixed(2), shut: +(shut / tot).toFixed(3), closures, missed, msPerFrame: +(res.reduce((s, r) => s + r.ms, 0) / res.length).toFixed(3) }));
}
