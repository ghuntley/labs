// Themed dressing checks. node tests/shrek/gfx/look.mjs tests/shrek/nature/rooms.mjs --out /tmp/rooms
import { walls } from '../../../games/shrek/engine/kit.js';
const room = (theme, light, mat = 'stone_wall') => ({ name: theme, cast: '', cam: [5, 2.6, 6, -3, .8, -4, 65],
  def: { id: 'room-' + theme, grey: 1, light, bounds: [-7, 0, -7, 7, 5, 7], floor: 0, surface: 'stone', marks: { start: [0, 0] }, env: { interior: true },
    colliders: [...walls(-7, -7, 7, 7, 5, { surface: 'stone' }).map(c => ({ ...c, mat })), { cyl: [-3, 0, -3, .5, 5], mat }, { box: [0, 5.2, 0, 15, .4, 15], mat }], nature: { theme } },
  setup: (g, V) => { V.R.addLight({ pos: [0, 3, 0], intensity: 40, range: 20 }); } });
export default [
  room('dungeon', 'dungeon', 'stone_castle'), room('cottage', 'hearth', 'wood_plank'), room('lair', 'lair', 'rock'), room('windmill', 'windmill_night', 'wood_rough'), room('castle', 'tower_room', 'stone_block'),
  { name: 'village', cast: '', cam: [8, 3, 10, 0, 1, 0, 60], def: { id: 'vil', grey: 1, light: 'meadow_day', bounds: [-20, -2, -20, 20, 10, 20], surface: 'dirt', floor: 0, marks: { start: [0, 6] }, colliders: [{ box: [-4, 2, -6, 10, 4, 6], mat: 'plaster' }, { box: [-12, 2, 4, 6, 4, 8], mat: 'stone_wall' }], nature: { theme: 'village', clutter: 2 } } },
  { name: 'meadow', set: 'meadow', cam: [3, 3, -14, 0, 1, 0, 55] },
];
