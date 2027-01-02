// node tests/shrek/gfx/look.mjs tests/shrek/nature/shots.mjs --out /tmp/nat
const c = [2.5, 2.6, -9, 0, 2.2, 6, 55];
const S = (name, set, light, cam = c, o = {}) => ({ name, set: 'look-' + set, light, cam, ...o });
export default [
  S('meadow', 'meadow', 'meadow_day'),
  S('swamp', 'swamp', 'swamp_day'),
  S('forest', 'forest', 'forest_day'),
  S('woods', 'woods', 'forest_day'),
  S('sunflowers', 'sunflowers', 'meadow_day'),
  S('farmland', 'farmland', 'meadow_day'),
  S('volcanic', 'volcanic', 'volcano'),
  S('crater', 'crater', 'lava'),
  S('waste', 'waste', 'overcast'),
  S('x-sunset', 'meadow', 'sunset', [3, 2, -8, 1, 3, 10, 55]),
  S('x-stream', 'woods', 'forest_day', [-14, 2.5, 12, -22, -1, 20, 55]),
  S('x-pond', 'swamp', 'swamp_day', [6, 2.2, 4, 18, -.5, 14, 55]),
  S('x-night', 'swamp', 'swamp_night'),
];
