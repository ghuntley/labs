// The twenty lines used to review the face module: ten from red-rising, ten from recursion.
//   node tools/face/demo/pick.mjs > /tmp/demo.json
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const PICK = {
  'red-rising': ['d01b0997d3', '4ac305df27', '2045559511', '594177ffa8', 'c02b83e784', '7d8c4e686e', '06aef8ea2c', 'dc61aac3ba', 'a4ca2ddf06', 'caa0a7473a'],
  recursion: ['b2bf1e02ab', '0b43cdedcf', 'c28a860754', 'f615ee43b1', 'a5d7f65b1f', 'cdf084c7bb', 'aa0639d56e', '4371c941c7', '0a1f4771d7', 'f68c2389bc'],
};
const out = { moods: {}, lexicon: {}, replace: [], lines: [] };
for (const [g, ids] of Object.entries(PICK)) {
  const m = JSON.parse(execFileSync('node', [fileURLToPath(new URL(`../extract/${g}.mjs`, import.meta.url))], { maxBuffer: 1e8 }));
  out.root = m.root; Object.assign(out.moods, m.moods); Object.assign(out.lexicon, m.lexicon); out.replace.push(...(m.replace || []));
  for (const id of ids) { const l = m.lines.find(l => l.id === id); if (l) out.lines.push({ ...l, group: g }); else console.error('missing', g, id); }
}
console.log(JSON.stringify(out));
