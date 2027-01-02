// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Heart O' the City Hotel, third floor.
// Corridor runs along Z (x -1.3..1.3, z -14..14). Window to the fire escape at z = -14. Lift at z = +14.
// Room 303 lies east of the corridor (x 1.5..7.5, z -1..5) with its door at (1.4, 0, 0.5).
export default {
  id: 'hotel', look: 'matrix-noir', ambience: 'hotel', floor: 0, floorMat: 'carpet', bounds: [-4, -2, -16, 10, 6, 16],
  colliders: [...room(-1.3, -14, 1.3, 14, 3, { gaps: [{ side: 'e', at: 0.5, w: 1.1 }] }), ...room(1.5, -1, 7.5, 5, 3, { gaps: [{ side: 'w', at: 0.5, w: 1.1 }] })],
  anchors: { start: [0, 0, -12.5, S], window: [0, 0, -13.3, S], lift: [0, 0, 13, N], hall_mid: [0, 0, 6, N], hall_far: [0, 0, 10, N],
    door_out: [0.4, 0, 0.5, E], door_in: [2.4, 0, 0.5, W], ambush: [3.2, 0, 0.6, W], body: [-0.8, 0, 0.5, E],
    desk: [5.5, 0, 3.2, S], room_mid: [4.5, 0, 2, W], cop1: [4.6, 0, 2.6, 1.0], cop2: [3, 0, 0.2, 1.2], cop3: [3.2, 0, 3.8, 1.9], cop4: [6.5, 0, 0.5, -0.6],
    agent1: [0, 0, 9, N], agent2: [-0.7, 0, 10, N], agent3: [0.7, 0, 10.2, N] },
  props: { door303: { kind: 'door', pos: [1.4, 0, 0.5], yaw: E, size: [1.1, 2.3, 0.08] }, table: { kind: 'table', pos: [5.5, 0, 4.1], size: [1.4, 0.75, 0.7], solid: true },
    chair: { kind: 'chair', pos: [5.5, 0, 3.2], size: [0.5, 0.9, 0.5] }, phone: { kind: 'phone', pos: [5.2, 0.75, 4.1], size: [0.25, 0.12, 0.2] }, laptop: { kind: 'laptop', pos: [5.7, 0.75, 4.1], yaw: N, size: [0.35, 0.25, 0.3] } },
  env: { interior: true }, variants: { night: { look: 'matrix-noir' }, day: { look: 'matrix-interior' } },
};
