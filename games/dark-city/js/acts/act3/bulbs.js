// Lettering made of lamp bulbs, as on a marquee.
import * as THREE from '../../vendor/three.js';
import { lin } from './geo.js';
import { T } from './tuning.js';
import { live } from './shots.js';

const F = {
  A: '.###.#...##...#######...##...##...#', B: '####.#...##...#####.#...##...#####.', C: '.###.#...##....#....#....#...#.###.',
  D: '####.#...##...##...##...##...#####.', E: '######....#....####.#....#....#####', F: '######....#....####.#....#....#....',
  G: '.###.#...##....#.####...##...#.####', H: '#...##...##...#######...##...##...#', I: '.###...#....#....#....#....#...###.',
  K: '#...##..#.#.#..##...#.#..#..#.#...#', L: '#....#....#....#....#....#....#####', M: '#...###.###.#.##.#.##...##...##...#',
  N: '#...##...###..##.#.##..###...##...#', O: '.###.#...##...##...##...##...#.###.', P: '####.#...##...#####.#....#....#....',
  R: '####.#...##...#####.#.#..#..#.#...#', S: '.#####....#.....###.....#....#####.', T: '#####..#....#....#....#....#....#..',
  U: '#...##...##...##...##...##...#.###.', V: '#...##...##...##...##...#.#.#...#..', W: '#...##...##...##.#.##.#.##.#.#.#.#.',
  Y: '#...##...#.#.#...#....#....#....#..', "'": '..#....#...#.......................',
};
// Bulb positions for a word, `pitch` apart, centred on x = 0 with the baseline at y = 0. Returns [[x, y, letter], ...].
export function bulbWord(word, pitch, gap = 1.6) {
  const out = []; let x = 0;
  [...word].forEach((ch, n) => {
    if (ch === ' ') { x += 3; return; }
    const f = F[ch]; if (!f) return;
    const narrow = ch === "'" ? 1 : ch === 'I' ? 1 : 0;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (f[r * 5 + c] === '#') out.push([(x + c - narrow) * pitch, (6 - r) * pitch, n]);
    x += 5 - 2 * narrow + gap;
  });
  const w = (x - gap - 1) * pitch;
  for (const b of out) b[0] -= w / 2;
  out.width = w; return out;
}

// Many bulbs drawn at once, each able to dim. pts: [[x, y, z, phase], ...]
export function bulbs(D, pts, o = {}) {
  const n = pts.length, r = o.r || 0.05, c = lin(o.color ?? 0xffc070);
  const geo = new THREE.OctahedronGeometry(r * 1.15, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff }); mat.userData.noShadow = true;
  const im = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), C = new THREE.Color();
  pts.forEach((p, i) => { im.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2])); im.setColorAt(i, C.setRGB(c[0], c[1], c[2])); });
  im.userData.own = im.userData.noBake = im.userData.noShadow = true; im.frustumCulled = false; im.name = 'act3:bulbs';
  (o.parent || D.root).add(im); D.end(() => { im.dispose(); mat.dispose(); });
  const dead = pts.map((p, i) => (Math.sin(i * 91.7) * 43758.5) % 1).map(v => Math.abs(v) < (o.dead ?? 0.03));
  const K = D.min ? 1 : o.k ?? 5;
  const api = {
    mesh: im,
    // f(i, p) -> brightness
    set(f) { for (let i = 0; i < n; i++) { const k = dead[i] ? 0.02 : K * f(i, pts[i]); im.setColorAt(i, C.setRGB(c[0] * k, c[1] * k, c[2] * k)); } im.instanceColor.needsUpdate = true; },
  };
  api.set(() => 1);
  return api;
}
// A slow wave running along a string of bulbs.
export const chase = (t, ph, depth = 0.5) => 1 - depth * live.flash * (0.5 + 0.5 * Math.sin((t * T.chaseHz - ph) * 6.283));
