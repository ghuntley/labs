// Sets used only by the training act. Pure data.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

const clip = (x, z, sx, sz, y = 0, h = 4) => block(x, z, sx, h, sz, { y, clip: true });
// Sets whose Blender build has landed.
const BUILT = ['neb-mess','tr-desert','tr-drain','tr-fields','tr-infirmary','tr-jump','tr-pods','tr-restaurant','tr-street'];
const art = id => (BUILT.includes(id) ? { assets: [`assets/training/${id}.glb`], view: () => import(`../view/${id}.js`) } : {});
const def = (id, d) => ({ id, floor: 0, colliders: [], props: {}, ...d, ...art(id) });

// Centre line of the waste pipe, u in 0..1.
export const pipePath = u => [Math.sin(u * 7) * 6, 60 - u * 60, u * 130 + Math.cos(u * 5) * 3];
// Flight line over the fields.
export const fieldPath = u => [Math.sin(u * 4) * 25, 9 - Math.sin(u * Math.PI) * 5, -120 + u * 240];

export const own = [
  // Power plant. Neo's pod opens toward +Z; the tower core is behind (-Z). Gel surface at y = 0.55.
  def('tr-pods', { look: 'pod', ambience: 'pod_field', floor: null, killY: -400, bounds: [-300, -300, -300, 300, 300, 300],
    colliders: [block(0, 0, 1.4, 0.4, 2.6)],
    anchors: { start: [0, 0.1, 0, S], pod: [0, 0.1, -0.1, S], lip: [0, 0.3, 0.9, S], bot: [0, 1.6, 3.4, N], bot_far: [30, 14, 40, N] },
    props: { docbot: { kind: 'docbot', pos: [30, 14, 40], yaw: N, size: [2, 2, 2], visible: false } },
    env: { sky: 'black', fog: 0.012 } }),

  // Waste pipe high above, then the sump basin (water at y = 0) around z = 200.
  def('tr-drain', { look: 'pod', ambience: 'sewer', floor: -8, floorMat: 'water', killY: -50, bounds: [-60, -20, -20, 60, 100, 260],
    anchors: { start: [0, -1.4, 200, S], mouth: [0, 9, 186, S], sump: [0, -1.4, 200, S], hatch: [0, 16, 200, S] },
    props: { claw: { kind: 'claw', pos: [0, 16, 200], size: [1.5, 1.5, 1.5], visible: false } },
    emitters: [{ fx: 'drip', pos: [0, 12, 200], size: [20, 1, 20], floorY: 0 }],
    env: { interior: true, fog: 0.03 } }),

  // Infirmary (x -4..4) with the winch bay to the east (x 6..14).
  def('tr-infirmary', { look: 'real-world', ambience: 'ship', floorMat: 'metal', bounds: [-6, -4, -6, 16, 8, 6],
    colliders: [...room(-4, -3.5, 4, 3.5, 3.4, { mat: 'metal' }), ...room(6, -4, 14, 4, 5, { mat: 'metal' }), block(0, 0, 1, 0.9, 2.2, { mat: 'metal', cam: false })],
    anchors: { start: [1.2, 0, 0.5, W], table: [0, 0.4, 0, S], doc: [1.0, 0, -0.3, W], doc2: [-1.0, 0, 0.3, E], head: [0.7, 0, -1.5, -0.5], tray: [-2.6, 0, -2.2, N],
      bay: [10, 0, 0, S], bay_a: [11.1, 0, 0.6, -2.0], bay_b: [8.9, 0, 0.5, 2.0], bay_c: [10, 0, 1.5, N], bay_d: [11.5, 0, -1.4, -0.8] },
    env: { interior: true } }),

  // Desert of the real. A ledge at the origin; the ruined city lies toward +Z.
  def('tr-desert', { look: 'wasteland', ambience: 'wasteland', floorMat: 'dirt', bounds: [-600, -50, -600, 600, 400, 600],
    colliders: [clip(0, 12.5, 40, 1), clip(0, -12.5, 40, 1), clip(16, 0, 1, 30), clip(-16, 0, 1, 30)],
    anchors: { start: [-1.1, 0, 0, 0.5], chair_a: [-1.1, 0, 0, 0.5], chair_b: [1.1, 0, 0, -0.5], edge: [0, 0, 10, S], edge_l: [5, 0, 9.5, 0.3], edge_r: [-6, 0, 9, -0.4], relic: [-10, 0, 2, -1.2], morpheus_edge: [1.6, 0, 9.6, -0.2] },
    props: { chair_a: { kind: 'armchair', pos: [-1.1, 0, 0], yaw: 0.5, size: [1, 1.1, 1] }, chair_b: { kind: 'armchair', pos: [1.1, 0, 0], yaw: -0.5, size: [1, 1.1, 1] } },
    emitters: [{ fx: 'ash' }, { fx: 'wind_debris', kind: 'grit' }],
    env: { sky: 'storm', fog: 0.004 } }),

  def('tr-fields', { look: 'wasteland', ambience: 'pod_field', floorMat: 'dirt', bounds: [-400, -10, -400, 400, 300, 400],
    anchors: { start: [0, 9, -120, S], close: [2, 0, 0, S] },
    props: { harv0: { kind: 'harvester', pos: [18, 6, -40], yaw: N, size: [8, 6, 12] }, harv1: { kind: 'harvester', pos: [-30, 8, 40], yaw: 0.4, size: [8, 6, 12] }, harv2: { kind: 'harvester', pos: [40, 10, 110], yaw: -1, size: [8, 6, 12] } },
    emitters: [{ fx: 'ash' }],
    env: { sky: 'storm', fog: 0.008 } }),

  // Jump program. Near roof at y = 0 (z -30..0), far roof from z = 40, street at y = -120.
  def('tr-jump', { look: 'matrix-day', ambience: 'wind_high', floor: -120, floorMat: 'concrete', killY: -200, bounds: [-500, -130, -500, 500, 300, 500],
    colliders: [block(0, -15, 30, 120, 30, { y: -120, tag: 'nowallrun' }), block(0, 55, 30, 120, 30, { y: -120, tag: 'nowallrun' }),
      clip(0, -30, 30, 0.5), clip(15, -15, 0.5, 30), clip(-15, -15, 0.5, 30), clip(0, 0.2, 30, 0.4),
      block(-9, -20, 4, 3, 5), block(10, -8, 3, 1.6, 3)],
    anchors: { start: [-1, 0, -6, S], neo: [-1, 0, -5, 0.6], morpheus: [0.8, 0, -4, -2.4], edge: [0, 0, -1, S], runup: [0, 0, -24, S], far: [0, 0, 44, N], street: [0, -120, 16, S] },
    env: { sky: 'overcast', fog: 0.002 } }),

  // Training street. Sidewalk x -7..7 running along Z; the crowd walks toward -Z.
  def('tr-street', { look: 'matrix-day', ambience: 'crowd', floorMat: 'stone', bounds: [-100, -5, -150, 100, 150, 150],
    colliders: [block(8, 0, 1, 20, 300), block(-8, 0, 1, 20, 300, { clip: true }), clip(0, 80, 16, 1), clip(0, -80, 16, 1), pillar(-6.5, -20, 0.3, 3), pillar(-6.5, 20, 0.3, 3)],
    anchors: { start: [0, 0, -50, S], guide: [0.8, 0, -47, S], meet: [0, 0, 20, S], meet_m: [1, 0, 22.5, N] },
    env: { sky: 'overcast' } }),

  def('tr-restaurant', { look: 'warm-interior', ambience: 'restaurant', floorMat: 'carpet', bounds: [-14, -2, -14, 14, 8, 14],
    colliders: [...room(-10, -9, 10, 9, 5, { mat: 'wood' }), pillar(0, 0, 0.65, 0.76)],
    anchors: { start: [0, 0, -1.05, S], cypher: [0, 0, -1.05, S], smith: [0, 0, 1.05, N], harp: [-6.75, 0, 5.95, 0.75], d1: [4.5, 0, 3, -1.2], d2: [4.5, 0, -4, -2], d3: [-4.5, 0, -3.5, 1.8], d4: [-5, 0, 0.5, 1.5], d5: [5.5, 0, 6.5, -0.6] },
    env: { interior: true } }),

  // Mess hall. Table runs along X at the origin, top at 0.75.
  def('neb-mess', { look: 'real-world', ambience: 'ship', floorMat: 'metal', bounds: [-8, -2, -7, 8, 5, 7],
    colliders: [...room(-6, -4.5, 6, 4.5, 3.2, { mat: 'metal' }), block(0, 0, 4.4, 0.76, 1.2, { mat: 'metal', cam: false }), block(0, -4.1, 6, 1, 0.8, { mat: 'metal' })],
    anchors: { start: [4.5, 0, 3, -2.2], door: [5.3, 0, 3, W], serve: [-1.5, 0, -3.2, N], order: [3.6, 0, 1.6, -2.0],
      s0: [-1.5, 0, 0.95, N], s1: [-0.5, 0, 0.95, N], s2: [0.5, 0, 0.95, N], s3: [1.5, 0, 0.95, N],
      s4: [-1.5, 0, -0.95, S], s5: [-0.5, 0, -0.95, S], s6: [0.5, 0, -0.95, S], s7: [1.5, 0, -0.95, S], s8: [2.55, 0, 0, W], s9: [-2.55, 0, 0, E] },
    props: { bowl: { kind: 'bowl', pos: [-0.5, 0.76, 0.38], size: [0.2, 0.08, 0.2] } },
    env: { interior: true } }),
];
