// Staged moments used by the contact tests and for review.
//   node tests/trainspotting/move/scenes.mjs outdir [regex]     dumps them for sketch.py
import { mkdirSync } from 'node:fs';
import { stage, dump } from './rig.mjs';

const PI = Math.PI;
// name: [a, b, setup(A, B, g)] with each of a, b = [model, x, z, ry, anim]
const pair = (kind, a, b, o) => [a, b, (A, B) => A.pair(kind, B, o)];
export const SCENES = {
  'touch-shoulder': [['renton', 0, 0, 0], ['tommy', 0.1, 0.7, PI], (A, B) => A.touch('R', { on: B, part: 'shoulderL' })],
  'touch-cheek': [['mum', 0, 0, 0], ['renton', 0, 0.6, PI], (A, B) => A.touch('R', { on: B, part: 'cheekL' })],
  'touch-chest': [['begbie', 0, 0, 0], ['spud', 0, 0.65, PI], (A, B) => A.touch('both', { on: B, part: 'chest' })],
  'touch-low': [['renton', 0, 0, 0], ['spud', 3, 0, 0], A => A.touch('R', [-0.1, 0.5, 0.5])],
  'touch-table': [['renton', 0, 0, 0], ['spud', 3, 0, 0], A => A.touch('both', [0, 0.95, 0.45])],
  embrace: pair('embrace', ['mum', 0, 0, 0], ['renton', 0, 0.7, PI]),
  'embrace-sit': pair('embrace', ['mum', 0, 0, 0, 'sit'], ['renton', 0.55, 0, 0, 'sit']),
  hold: pair('hold', ['spud', 0, 0, 0], ['gail', 0, 0.6, PI]),
  'restrain-behind': pair('restrain', ['tommy', 0, 0, 0], ['begbie', 0, 0.6, 0]),
  'restrain-arm': pair('restrain', ['cop', 0, 0, 0], ['spud', -0.7, 0.1, 0]),
  'restrain-pin': pair('restrain', ['dad', 0.6, -0.4, -1.57], ['renton', 0, 0, 0, 'lie']),
  'drag-arms': pair('drag', ['swanney', 0, 0, 0], ['renton', 0, 1.1, 0, 'lie']),
  'drag-feet': pair('drag', ['swanney', 0, 0, 0], ['renton', 0, 1.2, PI, 'lie']),
  'drag-tow': pair('drag', ['spud', 0, 2, 0], ['skinhead', 0, 0, 0, 'lie'], { mode: 'tow' }),
  'carry-body': pair('carry', ['man2', 0, 0, 0], ['renton', 0, 0.5, 0, 'lie']),
  'carry-load': pair('carry', ['renton', 0, 0, 0], ['spud', 0, 1.2, PI]),
  handshake: pair('handshake', ['renton', 0, 0, 0], ['sickboy', 0.2, 1.0, PI]),
  headlock: pair('headlock', ['begbie', 0, 0, 0], ['spud', -0.5, -0.4, 0]),
  grapple: pair('grapple', ['begbie', 0, 0, 0], ['hardman', 0, 0.8, PI]),
  armround: pair('armround', ['tommy', 0, 0, 0], ['renton', 0.6, 0, 0]),
  lean: pair('lean', ['lizzy', 0, 0, 0], ['tommy', 0.5, 0, 0]),
  tug: pair('tug', ['spud', 0, 0, 0], ['mrshouston', 0, 1.2, PI]),
  'seat-high': [['renton', 0, 0, 0, 'sit'], ['spud', 1, 0, 0, 'sit'], (A, B) => { A.seatY = 0.76; B.seatY = 0.32; }],
  'react-shrug': [['renton', 0, 0, 0], ['spud', 1, 0, 0], (A, B) => { A.react('shrug'); B.react('recoil'); }, 0.4],
};

export async function play(name, sec) {
  const [a, b, go, t = 1.2] = SCENES[name];
  const S = await stage({ me: [a[0], [a[1], a[2], a[3]], a[4] || 'idle'], cast: { b: [b[0], [b[1], b[2], b[3]], b[4] || 'idle'] } });
  const A = S.d.me, B = S.d.who('b');
  go(A, B, S.d); S.step(sec ?? t);
  return { S, A, B, fa: S.f('me'), fb: S.f('b') };
}

if (process.argv[1]?.endsWith('scenes.mjs')) {
  const [dir, re = '.'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
  for (const n in SCENES) if (new RegExp(re).test(n)) { const { fa, fb } = await play(n); dump(dir, n, fb.root.position.x > 2.5 ? [fa] : [fa, fb]); }
}
