// The Potion Room: a round tower lined with shelves. Door south (+Z) with a short corridor outside.
// Climbing happens on the inner cylinder. shelfAt(u, v) maps arc length u (metres, 0 = north, + toward the
// climber's right) and height v to a world point.
import { B, post, ring, walls, N, S, E, W } from './util.js';

export const TOWER = { r: 6, h: 24, base: 2.0, row: 0.9, rows: 18, bays: 16, depth: 0.7 };
export const CLIMB_R = TOWER.r - TOWER.depth - 0.18;
// Facing the wall from inside, the climber's right is decreasing angle.
export const shelfAngle = u => Math.PI - u / CLIMB_R;
export const shelfAt = (u, v, r = CLIMB_R) => { const a = shelfAngle(u); return [Math.sin(a) * r, v, Math.cos(a) * r]; };
export const rowY = i => TOWER.base + i * TOWER.row;
export const PRIZE = { u: 1.2, row: 13 };

export default {
  id: 'pot-vault', lighting: 'dungeon', ambience: 'magic', floor: 0, surface: 'stone', bounds: [-8, -2, -8, 8, 26, 22],
  solids: [
    ...ring(0, 0, TOWER.r - TOWER.depth + 0.1, TOWER.h, 24, { gap: [0, 0.3] }),
    B(-1.9, 3.4, 5.2, 1.9, TOWER.h, 6.4, { tag: 'wall' }),
    B(-2.2, 0, 5.0, -1.5, 3.4, 6.6, { tag: 'wall' }), B(1.5, 0, 5.0, 2.2, 3.4, 6.6, { tag: 'wall' }),
    ...walls(-1.8, 6.6, 1.8, 20, 4, { skip: ['n'] }),
    B(-7, TOWER.h, -7, 7, TOWER.h + 0.5, 7, { tag: 'ceiling' }),
    B(-1.6, 0, 6.2, 1.6, 3.4, 6.5, { id: 'gate', off: true, surface: 'metal', tag: 'gate' }),
  ],
  marks: {
    start: [0, 0, 3.8, N], center: [0, 0, 0, N], shrek: [0.4, 0, -1.2, S], donkey: [-1.8, 0, 0.4, E], puss: [1.9, 0, 0.6, W],
    lookout: [0.6, 0, 4.4, S], door: [0, 0, 4.8, S], outside: [0, 0, 9, S], far: [0, 0, 18, N],
    foot: [0, 0, -4.4, N], cart: [-3.1, 0, 1.6, 2.0], under: [...shelfAt(PRIZE.u, 0, 3.6), shelfAngle(PRIZE.u)],
  },
  props: {
    door: { kind: 'door', pos: [0, 0, 5.9], yaw: N, size: [3, 3.4, 0.15], state: 1 },
    gate: { kind: 'gate', pos: [0, 0, 6.35], yaw: N, size: [3, 3.4, 0.2], state: 0 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 6, 0], size: 6 }],
  env: {
    interior: true, reverb: 'cave', hdri: 'cellar', wet: 0, outside: 'day',
    sun: { dir: [0.08, 1, 0.05], color: '#ffdcae', intensity: 2.6, shadow: 0.85, soft: 2 }, ambient: { color: '#bca888', intensity: 0.3, ground: '#4e3e24' },
    grade: { target: 46, contrast: 1.12, vignette: 0.42, bloom: 0.09, chroma: 0.5 }, fog: { color: '#3a3226', density: 0.012, start: 6 },
    rim: { color: '#ffd8a0', intensity: 0.7 }, fill: { color: '#f0dcc0', intensity: 0.26 }, bounce: { color: '#c8a070', intensity: 0.2 }, vol: 1.2, haze: 0.7,
  },
  variants: { alarm: { lighting: 'alarm', ambience: 'factory_alarm', env: {
    sun: { dir: [0.08, 1, 0.05], color: '#ffd8c0', intensity: 2.4, shadow: 0.8 }, ambient: { color: '#b0a8a8', intensity: 0.36, ground: '#504038' },
    fog: { color: '#3a2420', density: 0.012, start: 6 }, rim: { color: '#ff6040', intensity: 1 }, fill: { color: '#ffd0c0', intensity: 0.34 }, bounce: { color: '#c06040', intensity: 0.2 },
    grade: { from: 'factory', target: 50, contrast: 1.12, vignette: 0.45, chroma: 0.55 }, hdri: 'factory', pulse: 0.35 }, emitters: [{ fx: 'alarm_light', pos: [0, 8, 0], size: 6 }] } },
  assets: ['assets/potion/vault.glb'],
  view: () => import('../view/vault.js'),
};
