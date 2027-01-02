// Prints the per-look skin gains in cast/exposure.js: the gain that takes back part of the tint each
// look's grade puts on a mid skin tone. Needs gfx's grading code in the checkout.
//   node tests/the-matrix/cast/grades.mjs [share]
import { LOOK_DEFS } from '../../../games/the-matrix/gfx/looks.js';
import { resolveGrade, gradeColor, toLin } from '../../../games/the-matrix/gfx/grade.js';

const share = +(process.argv[2] || 0.55), REF = [0.56, 0.34, 0.26];
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const chroma = (c, g) => { const o = gradeColor(c[0], c[1], c[2], g).map(toLin), l = Math.max(lum(o), 1e-5); return o.map(v => Math.max(v / l, 0.02)); };
const norm = k => { const l = lum(REF.map((v, i) => v * k[i])) / lum(REF); return k.map(v => v / l); };
const out = [];
for (const [id, def] of Object.entries(LOOK_DEFS)) {
  if (!def.grade || ['alarm', 'code', 'neutral'].includes(id)) continue;
  const G = resolveGrade(def.grade), N = resolveGrade({ contrast: G.contrast, pivot: G.pivot }), acc = [0, 0, 0];
  for (const s of [0.35, 0.7, 1.2]) {
    const c = REF.map(v => v * s); let k = [1, 1, 1]; const want = chroma(c, N);
    for (let it = 0; it < 8; it++) {
      const got = chroma(c.map((v, i) => v * k[i]), G);
      k = norm(k.map((v, i) => Math.min(3, Math.max(0.33, v * Math.pow(want[i] / got[i], 0.7)))));
    }
    k.forEach((v, i) => { acc[i] += Math.log(v) / 3; });
  }
  // heavily drained looks keep more of their own character
  const big = Math.max(...acc.map(Math.abs)), w = share * Math.min(1, 0.6 / Math.max(big, 1e-3));
  const k = norm(acc.map(v => Math.exp(v * w)));
  if (k.some(v => Math.abs(v - 1) > 0.02)) out.push(`${/-/.test(id) ? `'${id}'` : id}: [${k.map(v => +v.toFixed(2)).join(', ')}]`);
}
console.log(out.join(', '));
