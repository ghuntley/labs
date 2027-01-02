// Sets used only by the training act. Pure data.
import { deck } from './ship.js';
import { DRESS } from './dress.js';
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

const clip = (x, z, sx, sz, y = 0, h = 4) => block(x, z, sx, h, sz, { y, clip: true });
const art = id => ({ assets: [`assets/training/${id}.glb`], view: () => import(`../view/${id}.js`) });
const def = (id, d) => ({ id, floor: 0, colliders: [], props: {}, ...d, ...(id in DRESS ? { env: { ...d.env, dress: DRESS[id] } } : {}), ...art(id) });

// Centre line of the waste pipe, u in 0..1.
export const pipePath = u => [Math.sin(u * 7) * 6, 60 - u * 60, u * 130 + Math.cos(u * 5) * 3];

export const own = [
  // Power plant. Neo's pod opens toward +Z; the tower core is behind (-Z). Gel surface at y = 0.55.
  def('tr-pods', { look: 'pod', ambience: 'pod_field', floor: null, killY: -400, bounds: [-300, -300, -300, 300, 300, 300],
    colliders: [block(0, 0, 1.4, 0.4, 2.6)],
    anchors: { start: [0, 0.1, 0, S], pod: [0, 0.1, -0.1, S], lip: [0, 0.3, 0.9, S], bot: [0, 1.6, 3.4, N], bot_far: [30, 14, 40, N] },
    props: { docbot: { kind: 'docbot', pos: [30, 14, 40], yaw: N, size: [2, 2, 2], visible: false } },
    env: { sky: '#0b2a2e', fog: { color: '#0e363a', density: 0.009, falloff: 0 }, lightning: 0.3, giBox: [-14, -8, -6, 14, 10, 14], finish: { imperfect: 0.8, weather: 0.8, wear: 0.7, damp: 0.9, dust: 0.1 } } }),

  // Waste pipe high above, then the sump basin (water at y = 0) around z = 200.
  def('tr-drain', { look: 'pod', ambience: 'sewer', floor: -8, floorMat: 'water', killY: -50, bounds: [-60, -20, -20, 60, 100, 260],
    anchors: { start: [0, -1.4, 200, S], mouth: [0, 9, 186, S], sump: [0, -1.4, 200, S], hatch: [0, 16, 200, S] },
    props: { claw: { kind: 'claw', pos: [0, 16, 200], size: [1.5, 1.5, 1.5], visible: false } },
    emitters: [{ fx: 'drip', pos: [0, 12, 200], size: [20, 1, 20], floorY: 0 }, { fx: 'steam', pos: [0, 0.3, 190.8], size: [4.5, 0.4, 1.5], dir: [0, 1, 0.6], speed: 1.6, spread: 0.8, life: 1.8, scale: 2.2, perSec: 7, opacity: 0.16, color: '#7aa8b8' }],
    env: { interior: true, fog: { color: '#0c2430', density: 0.02 }, sun: false, giBox: [-17, -8, 183, 17, 18, 217], ambient: { sky: '#5a90b0', ground: '#1a2830', intensity: 0.5, fill: 0.6 }, key: 0.09, vol: { density: 0.008 }, fill: { key: 0.9, rim: 1.4, color: '#c8e4ff', rimColor: '#90d0ff' }, finish: { imperfect: 1, weather: 1.5, wear: 1.2, damp: 1, dust: 0.2 } } }),

  // Infirmary (x -4..4) with the winch bay to the east (x 6..14).
  def('tr-infirmary', { look: 'real-world', ambience: 'ship', floorMat: 'metal', bounds: [-6, -4, -6, 16, 8, 6],
    colliders: [...room(-4, -3.5, 4, 3.5, 3.4, { mat: 'metal' }), ...room(6, -4, 14, 4, 5, { mat: 'metal' }), block(0, 0, 1, 0.9, 2.2, { mat: 'metal', cam: false })],
    anchors: { start: [1.2, 0, 0.5, W], table: [0, 0.4, 0, S], doc: [1.0, 0, -0.3, W], doc2: [-1.0, 0, 0.3, E], head: [0.7, 0, -1.5, -0.5], tray: [-2.6, 0, -2.2, N],
      bay: [10, 0, 0, S], bay_a: [11.1, 0, 0.6, -2.0], bay_b: [8.9, 0, 0.5, 2.0], bay_c: [10, 0, 1.5, N], bay_d: [11.5, 0, -1.4, -0.8] },
    env: deck({ finish: { imperfect: 0.9, weather: 1.1, wear: 1.1, damp: 0.3, dust: 0.4 }, key: 0.055, grade: { bands: [[0.6, 1.07], [0.6, 1.12], [0.64, 1.16], [0.7, 1.12], [0.82, 1.02]], skin: 0.6 } }) }),

  // Desert of the real. A ledge at the origin; the ruined city lies toward +Z.
  def('tr-desert', { look: 'wasteland', ambience: 'wasteland', floorMat: 'dirt', bounds: [-600, -50, -600, 600, 400, 600],
    colliders: [clip(0, 12.5, 40, 1), clip(0, -12.5, 40, 1), clip(16, 0, 1, 30), clip(-16, 0, 1, 30)],
    anchors: { start: [-1.45, 0, 0, 0.35], chair_a: [-1.45, 0, 0, 0.35], chair_b: [1.45, 0, 0, -0.35], edge: [0, 0, 10, S], edge_l: [5, 0, 9.5, 0.3], edge_r: [-6, 0, 9, -0.4], relic: [-10, 0, 2, -1.2], morpheus_edge: [1.6, 0, 9.6, -0.2] },
    props: { chair_a: { kind: 'armchair', pos: [-1.45, 0, 0], yaw: 0.35, size: [1, 1.1, 1] }, chair_b: { kind: 'armchair', pos: [1.45, 0, 0], yaw: -0.35, size: [1, 1.1, 1] }, tv: { kind: 'tv', pos: [0, 0, -0.3], yaw: S, size: [1.1, 1.3, 0.8], solid: true } },
    emitters: [{ fx: 'ash' }, { fx: 'wind_debris', kind: 'grit' }],
    env: { sky: 'storm', fog: { color: '#1a2c34', gain: 0.7, density: 0.0028, falloff: 0.012, height: -60, max: 0.85, sun: 0.1 }, vol: { density: 0.002, ambient: 0.08, sun: 0.3, lights: 0.5 },
      sun: { dir: [0.8, 0.55, -0.25], color: '#8cc4d8', intensity: 1.6, soft: 1.5 }, ambient: { sky: '#5c7c8c', ground: '#22282c', intensity: 0.85, fill: 0.5 },
      key: 0.065, ev: [-0.8, 1.0], grade: { strength: 0.5, contrast: 1.08, sat: 0.95 }, fill: { key: 0.7, rim: 1.3, color: '#c8dcec', rimColor: '#80d0f0' },
      lightning: 0, wind: [3, 0, 1], giBox: [-24, -4, -18, 24, 14, 18], finish: { imperfect: 1, weather: 1.5, wear: 1.4, damp: 0.2, dust: 1 } } }),

  // Fetus fields. The flight and the machinery along it are laid out in ../fields.js.
  // Occlusion is kept light so the glow inside the sacs survives. The sun casts no shadows: the
  // overcast is flat and the crop is refilled around the camera as it flies.
  def('tr-fields', { look: 'wasteland', ambience: 'pod_field', floorMat: 'dirt', bounds: [-400, -10, -400, 400, 300, 500],
    anchors: { start: [0, 3.4, -100, S], close: [2, 0, 0, S] },
    emitters: [{ fx: 'ash' }],
    env: { sky: 'storm', fog: { color: '#2c4446', gain: 1.0, density: 0.02, falloff: 0.06, height: 0, start: 3, max: 1, sun: 0.1, exact: true }, vol: { density: 0.006, aniso: 0.5, ambient: 0.1, sun: 0, lights: 0.6, dist: 70 },
      sun: { dir: [-0.3, 0.6, 0.75], color: '#90c4c8', intensity: 0.9, shadow: false }, ambient: { sky: '#4c7074', ground: '#2e1c16', intensity: 0.6, fill: 0.5 },
      key: 0.055, ev: [-0.8, 1.2], grade: { strength: 0.5, contrast: 1.1, sat: 0.9, warm: 0.1 }, lightning: 0, giBox: [-36, -1, -110, 36, 16, 50], ao: 0.5, aoRadius: 0.7, bloom: 0.1, motionBlur: 0.4, finish: { imperfect: 0.8, weather: 1, wear: 0.8, damp: 0.8, dust: 0.3 } } }),

  // Jump program. Near roof at y = 0 (z -30..0), far roof from z = 40, street at y = -120.
  def('tr-jump', { look: 'rooftop', ambience: 'wind_high', floor: -120, floorMat: 'concrete', killY: -200, bounds: [-500, -130, -500, 500, 300, 500],
    colliders: [block(0, -15, 30, 120, 30, { y: -120, tag: 'nowallrun' }), block(0, 55, 30, 120, 30, { y: -120, tag: 'nowallrun' }),
      clip(0, -30, 30, 0.5), clip(15, -15, 0.5, 30), clip(-15, -15, 0.5, 30), clip(0, 0.2, 30, 0.4),
      block(-9, -20, 4, 3, 5), block(10, -8, 3, 1.6, 3)],
    anchors: { start: [-1, 0, -6, S], neo: [-1, 0, -5, 0.6], morpheus: [0.8, 0, -4, -2.4], edge: [0, 0, -1, S], runup: [0, 0, -24, S], far: [0, 0, 44, N], street: [0, -120, 16, S] },
    env: { sky: { type: 'clear', zenith: '#5c8aa6', horizon: '#e2e8dc', gain: 1.25 }, sun: { dir: [-0.78, 0.66, -0.3], color: '#fff4e0', intensity: 4.2, soft: 1.2 },
      ambient: { sky: '#a4c8dc', ground: '#6a6a62', intensity: 0.8 }, fog: { color: '#c4d6da', gain: 1.05, density: 0.0008, height: -120, falloff: 0.004, start: 60, max: 0.8, sun: 0.3 },
      key: 0.13, ev: [-1.6, 0.2], grade: { bands: [[0.68, 1.05], [0.72, 1.08], [0.78, 1.1], [0.86, 1.05], [0.96, 0.98]], strength: 0.9, sat: 1.4, cool: 0.15, warm: 0.15, skin: 0.65, contrast: 1.14, teal: 0.5 }, giBox: [-20, -2, -32, 20, 12, 72], shadowRange: 80, motionBlur: 0.6, finish: { imperfect: 1, weather: 1.1, wear: 1.1, damp: 0.4, dust: 0.8 } } }),

  // Training street. Sidewalk x -7..7 running along Z; the crowd walks toward -Z.
  def('tr-street', { look: 'matrix-day', ambience: 'crowd', floorMat: 'stone', bounds: [-100, -5, -150, 100, 150, 150],
    colliders: [block(8, 0, 1, 20, 300), block(-8, 0, 1, 20, 300, { clip: true }), clip(0, 80, 16, 1), clip(0, -80, 16, 1), pillar(-6.5, -20, 0.3, 3), pillar(-6.5, 20, 0.3, 3)],
    anchors: { start: [0, 0, -50, S], guide: [0.8, 0, -47, S], meet: [0, 0, 20, S], meet_m: [1, 0, 22.5, N] },
    // Held partway toward the film's darker, harder plaza: less sky fill and thinner haze. The low key
    // holds back sunlit wides, and the cap above it keeps shaded close-ups readable.
    env: { sky: { type: 'overcast', zenith: '#7e9298', horizon: '#b4c0bc', gain: 0.92, clouds: 0.6, cloudDark: 0.65 },
      sun: { dir: [-0.28, 0.85, 0.45], color: '#f4f4f0', intensity: 3.0, soft: 1.5 }, ambient: { sky: '#b0c6ce', ground: '#5e6064', intensity: 0.88, fill: 0.4 },
      fog: { color: '#90a4a6', density: 0.0017, start: 30, falloff: 0.01, max: 0.5, sun: 0.05 }, key: 0.078, ev: [-1.4, 1.4],
      grade: { strength: 0.7, contrast: 1.15, sat: 0.98, teal: 0.6, skin: 0.6, balance: [0.94, 1.02, 1.04] }, fill: { key: 0.6, rim: 0.9, color: '#f4f8f8', rimColor: '#d8f0f0' },
      giBox: [-20, -1, -60, 14, 15, 40], shadowRange: 60, finish: { imperfect: 0.9, weather: 0.8, wear: 0.9, damp: 0.3, dust: 0.5 } } }),

  def('tr-restaurant', { look: 'warm-interior', ambience: 'restaurant', floorMat: 'carpet', bounds: [-14, -2, -14, 14, 8, 14],
    colliders: [...room(-10, -9, 10, 9, 5, { mat: 'wood' }), pillar(0, 0, 0.65, 0.76)],
    anchors: { start: [0, 0, -1.05, S], cypher: [0, 0, -1.05, S], smith: [0, 0, 1.05, N], harp: [-5.52, 0, -2.25, 1.3], d1: [4.5, 0, 3, -1.2], d2: [4.5, 0, -4, -2], d3: [-6.5, 0, -3.5, 1.8], d4: [-5, 0, 2.6, 1.5], d5: [5.5, 0, 6.5, -0.6] },
    // Low-key: faces and linen carry the frame, the room sinks into green shadow.
    env: { interior: true, ambient: { sky: '#4a7a68', ground: '#2a2014', intensity: 0.35, fill: 0.3 }, key: 0.042, ev: [1.4, 1.7], gi: 0.7, fog: { color: '#08100c', density: 0.004, exact: true }, vol: { density: 0.003, ambient: 0.03, lights: 0.3 },
      grade: { bands: [[0.6, 0.6], [0.72, 0.62], [1.1, 0.68], [1.25, 0.7], [1.06, 0.84]], strength: 0.5, balance: [1.0, 1.02, 0.96], teal: 0.4, sat: 0.95, contrast: 1.15, skin: 0.6 },
      fill: { key: 0.2, rim: 0.6, color: '#ffe8d0', rimColor: '#ffd8b0' }, vignette: 0.5, dof: 1.2, bloom: 0.12, finish: { imperfect: 0.8, weather: 0.4, wear: 0.6, damp: 0, dust: 0.3 } } }),

  // Mess hall, 9.6 x 7.2 m. Table runs along X at the origin, top at 0.76. Galley on -Z, hatch on +X.
  def('neb-mess', { look: 'real-world', ambience: 'ship', floorMat: 'metal', bounds: [-6, -2, -5, 6, 5, 5],
    colliders: [...room(-4.8, -3.6, 4.8, 3.6, 3.0, { mat: 'metal' }), block(0, 0, 4.4, 0.76, 1.2, { mat: 'metal', cam: false }), block(0.2, -3.2, 5.3, 1, 0.8, { mat: 'metal' }), pillar(-3.9, -2.7, 0.75, 2.5, { mat: 'metal' }),
      block(-4.5, 0.9, 0.6, 2.2, 3.8, { mat: 'metal' }), block(-4.2, -1.4, 1.2, 1.7, 0.6, { mat: 'metal' }), block(4.5, -1.4, 0.6, 2, 3.8, { mat: 'metal' }), block(3.7, -3.3, 0.8, 1.2, 0.6, { mat: 'metal' }),
      block(-0.6, 3.3, 3.6, 0.6, 0.5, { mat: 'metal', cam: false }), block(-3.9, 3.35, 1.6, 2, 0.5, { mat: 'metal' }), block(3.0, 3.35, 1.6, 2, 0.5, { mat: 'metal' })],
    anchors: { start: [3.6, 0, 2.2, -2.0], door: [4.2, 0, 2.2, W], serve: [-1.5, 0, -2.4, N], order: [3.4, 0, 1.3, -1.95],
      s0: [-1.5, 0, 0.95, N], s1: [-0.5, 0, 0.95, N], s2: [0.5, 0, 0.95, N], s3: [1.5, 0, 0.95, N],
      s4: [-1.5, 0, -0.95, S], s5: [-0.5, 0, -0.95, S], s6: [0.5, 0, -0.95, S], s7: [1.5, 0, -0.95, S], s8: [2.55, 0, 0, W], s9: [-2.55, 0, 0, E] },
    props: { bowl: { kind: 'bowl', pos: [-0.5, 0.76, 0.38], size: [0.2, 0.08, 0.2] } },
    emitters: [{ fx: 'steam', pos: [-1.5, 1.45, -3.2], scale: 0.4, opacity: 0.3 }, { fx: 'dust_motes', pos: [0, 1.5, 0], size: [7, 2.5, 5], count: 100 }],
    env: deck({ finish: { weather: 1.6, wear: 1.5, damp: 0.7, dust: 0.4 }, ambient: { sky: '#58a0b0', intensity: 0.4, fill: 0.35 }, vol: { density: 0.01, ambient: 0.05, lights: 0.7 },
      key: 0.05, ev: [-2, 2.3], grade: { bands: [[0.5, 1.0], [0.5, 1.08], [0.62, 1.08], [0.7, 1.07], [0.75, 1.05]], balance: [0.95, 1.01, 1.05], skin: 0.6, teal: 0.6 }, bloom: 0.08 }) }),
];
