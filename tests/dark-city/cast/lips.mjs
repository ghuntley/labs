// How far the lips part in speech, in millimetres. node tests/dark-city/cast/lips.mjs [id,id]
import { harness, manifest, lineOf } from '../perform/harness.mjs';
import { morph } from '../../../games/dark-city/js/cast/build.js';
import { VISEMES } from '../../../games/dark-city/js/cast/expr.js';

// Takes the two points at the middle of the lips' edges, or on older heads those that part furthest when the jaw drops.
export function lipsOf(f) {
  const face = f.asset.face, h = face.head, S = f.kit.S, P = face.pos, m = face.meta.mouth, w = new Float32Array(f.kit.shapes.length);
  w[S.jaw] = 1; morph(f.headGeo, face, w, false); const Q = f.headGeo.attributes.position.array;
  let [up, dn] = h.lips || [-1, -1], best = 0;
  const near = []; for (let i = 0; i < (h.lips ? 0 : h.n); i++) if (h.kind[i] === 0 && Math.abs(P[i * 3] - m[0]) < 0.006 && Math.abs(P[i * 3 + 1] - m[1]) < 0.012 && P[i * 3 + 2] > m[2] - 0.02) near.push(i);
  for (const i of near) for (const j of near) {
    if (Math.abs(P[i * 3 + 1] - P[j * 3 + 1]) > 0.006 || Math.abs(P[i * 3 + 2] - P[j * 3 + 2]) > 0.006) continue;
    const d = (Q[i * 3 + 1] - P[i * 3 + 1]) - (Q[j * 3 + 1] - P[j * 3 + 1]); if (d > best) { best = d; up = i; dn = j; }
  }
  const gap = () => ((Q[up * 3 + 1] - P[up * 3 + 1]) - (Q[dn * 3 + 1] - P[dn * 3 + 1])) * 1000 * f.scale;
  return { gap, of(n, k = 1) { w.fill(0); w[S[n]] = k; morph(f.headGeo, face, w, false); return gap(); } };
}

if (process.argv[1]?.endsWith('lips.mjs')) {
  const H = await harness(), rows = manifest();
  for (const id of (process.argv[2] || 'john,schreber,bumstead,walenski').split(',')) {
    const f = await H.make(id), L = lipsOf(f);
    console.log(id, [...VISEMES, 'jaw'].map((v) => `${v} ${L.of(v).toFixed(1)}`).join('  '));
    const mine = rows.filter((r) => r.speaker === id && r.fx !== 'mind' && r.duration > 2).filter((_, i) => i % 7 === 0).slice(0, 12), all = [];
    for (const r of mine) { await H.perform.load({ chapter: r.id.split('/')[0] }); for (let x = 0; x < r.duration; x += 1 / 30) { f.update(1 / 30, { talk: 1, mood: r.mood, line: lineOf(r, x) }); all.push(L.gap()); } }
    all.sort((a, b) => a - b); const q = (p) => all[Math.floor(p * (all.length - 1))].toFixed(1);
    console.log(`  ${mine.length} lines: median ${q(0.5)}  p90 ${q(0.9)}  p99 ${q(0.99)}  max ${q(1)} mm`);
    f.dispose();
  }
}
