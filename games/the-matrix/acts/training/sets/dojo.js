// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Two-storey timber hall. The long axis runs along X; the shrine alcove is in the +X wall.
// A camera at -X looking toward +X sees the classic wide: Morpheus left, Neo right, sun from the -Z clerestory.
// Tatami field spans x -7..6.5, z -4.5..4.5, in nine rows running along X. Gallery posts at z = ±5. Ceiling 7 m.
const posts = [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, -5], [0, 5], [7, -1.8], [7, 1.8], [7, -5], [7, 5], [-8.5, -5], [-8.5, 5]];
export default {
  id: 'dojo', look: 'dojo', ambience: 'dojo', floor: 0, floorMat: 'wood', bounds: [-12, -2, -9, 11, 9, 9],
  colliders: [...room(-11, -7, 9.5, 7, 7, { mat: 'wood' }), ...posts.map(([x, z], i) => pillar(x, z, 0.2, 7, { mat: 'wood', id: 'post' + i })),
    block(9.1, 0, 0.8, 2.2, 1.4, { mat: 'wood', cam: false }), block(9.1, -4.2, 0.8, 1.8, 2, { mat: 'wood', cam: false })],
  anchors: { start: [0, 0, -3, S], center: [0, 0, 0, S], neo: [0, 0, -2.5, S], morpheus: [0, 0, 2.5, N], a: [4, 0, 4, N], b: [-4, 0, 4, N], c: [4, 0, -4, S], d: [-4, 0, -4, S],
    shrine: [6.2, 0, 0, E], entry: [-9.5, 0, 0, E], wall_n: [-2.5, 0, -6.3, S], wall_s: [2.5, 0, 6.3, N] },
  props: {}, env: { interior: true, sun: { dir: [-0.3, 0.74, -0.6], color: '#ffe8c8', intensity: 2.4, soft: 2.4 }, vol: { density: 0.008, sun: 0.7, ambient: 0.06, aniso: 0.6 }, fog: { density: 0.002, color: '#4a4030' },
    ambient: { sky: '#dcd0b8', ground: '#544a3a', intensity: 0.42, fill: 0.3 }, key: 0.12, ev: [-1.2, 1.5], bounce: 0.85, bloom: 0.08, bloomThreshold: 1.2, halation: 0.15, vignette: 0.36,
    grade: { strength: 0.5, warm: -0.1, contrast: 1.22, sat: 0.86, black: 0.01, skin: 0.5, balance: [0.98, 1, 1.03] }, fill: { key: 0.6, rim: 0.9, color: '#fff2e2', rimColor: '#ffe8cc' }, reverb: 'hall', finish: { imperfect: 0.7, weather: 0.35, wear: 0.6, damp: 0, dust: 0.3 } },
  emitters: [{ fx: 'dust_motes', pos: [0, 2.5, -1], size: [12, 5, 7], count: 150 }],
  assets: ['assets/training/dojo.glb'], view: () => import('../view/dojo.js'),
};
