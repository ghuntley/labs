// The tunnel between the ships, for tests/project-hail-mary/shots.mjs (LIST=...).
const F = { poses: { grace: 'float' } };
export const SHOTS = [
  ['hex', 'tunnel+hex', 'grace=yaosuit@wall', { ...F, shown: ['claw'] }],
  ['first', 'tunnel', 'grace=yaosuit@near rocky@far', { ...F, shown: ['beads', 'clock', 'eclock'], say: 'grace' }],
  ['lock', 'tunnel+lock+laptops', 'grace@near rocky@far', { ...F, say: 'rocky' }],
  ['wide', 'tunnel+lock+laptops', 'grace@near rocky@far', { ...F, wide: true }],
  ['along', 'tunnel+shop', 'rocky@far', { cam: { x: 1.5, y: 1.6, z: -0.3, size: 1.5, yaw: -0.9, pitch: 0.1 } }],
  ['back', 'tunnel+shop', '', { cam: { x: -3.5, y: 1.6, z: -0.5, size: 1.6, yaw: 0.8, pitch: 0.1 } }],
  ['shop', 'tunnel+shop', 'grace@near rocky@far', { ...F, say: 'grace' }],
  ['big', 'tunnel+big', 'grace@wall rocky=scarred@wall2', { ...F, say: 'grace' }],
  ['talk', { play: 'common', moves: 3, set: true }],
];
