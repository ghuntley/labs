// Nominal size [w, h, d] in metres of every kit prop, and whether it blocks walking.
// Pure data so set definitions can derive collision: kitProp('barrel', [x, y, z]).
export const SIZES = {
  oak: [6, 9, 6, 0.5], pine: [4, 11, 4, 0.4], birch: [3, 8, 3, 0.25], willow: [7, 8, 7, 0.5], apple_tree: [4, 5, 4, 0.3], dead_tree: [4, 7, 4, 0.4], cypress: [1.6, 8, 1.6, 0.4], palm: [4, 8, 4, 0.3],
  bush: [1.5, 1.1, 1.5, 0], hedge: [3, 1.4, 1, 1], topiary: [1.2, 2.4, 1.2, 0.5], fern: [1, 0.7, 1, 0], flowers: [1, 0.5, 1, 0], reeds: [1, 1.5, 1, 0], mushrooms: [0.6, 0.3, 0.6, 0], lilypad: [0.8, 0.05, 0.8, 0],
  boulder: [3, 2.2, 2.6, 1.3], rocks: [1.5, 0.7, 1.2, 0], stump: [1, 0.7, 1, 0.5], log: [3, 0.6, 0.6, 1], haybale: [1.4, 1, 1, 1],
  barrel: [0.7, 1, 0.7, 1], crate: [1, 1, 1, 1], sack: [0.6, 0.7, 0.5, 0], basket: [0.5, 0.4, 0.5, 0], cart: [1.8, 1.5, 3, 1], carriage: [2.2, 3, 4.5, 1], wagon: [2.4, 3.2, 5, 1], stall: [3, 2.8, 2, 1],
  bench: [2, 0.9, 0.5, 1], table: [1.8, 0.8, 1, 1], table_long: [5, 0.85, 1.2, 1], table_round: [1.3, 0.8, 1.3, 0.6], chair: [0.5, 1, 0.5, 0], stool: [0.4, 0.5, 0.4, 0], throne: [1.4, 2.6, 1.1, 1], armchair: [1.1, 1.1, 1, 1], sofa: [2.2, 1, 1, 1],
  bed: [1.8, 0.9, 2.3, 1], bed_royal: [2.6, 3, 2.8, 1], crib: [1.2, 1, 0.7, 1], pram: [0.6, 1.1, 1, 0], wardrobe: [1.6, 2.3, 0.7, 1], dresser: [1.4, 1, 0.6, 1], bookshelf: [2, 2.6, 0.5, 1], chest: [1, 0.7, 0.6, 1], chest_treasure: [1, 0.8, 0.7, 1],
  candelabra: [0.6, 1.8, 0.6, 0], chandelier: [2.5, 2, 2.5, 0], candle: [0.1, 0.25, 0.1, 0], torch_wall: [0.2, 0.7, 0.3, 0], brazier: [0.8, 1.3, 0.8, 0.4], lamppost: [0.5, 4, 0.5, 0.2], lantern: [0.3, 0.45, 0.3, 0], fireplace: [2.6, 3, 1, 1], cauldron: [1.1, 1, 1.1, 0.55], campfire: [1.4, 0.6, 1.4, 0.6],
  anvil: [0.9, 0.8, 0.4, 1], well: [2, 2.8, 2, 1], fountain: [5, 3.5, 5, 2.5], statue: [1.5, 3.5, 1.5, 0.7], banner: [1.2, 3, 0.1, 0], flag: [1.5, 5, 0.1, 0], bunting: [8, 1, 0.1, 0], signpost: [1.2, 2.4, 0.2, 0], sign_hanging: [1.2, 1, 0.1, 0],
  fence: [3, 1.1, 0.15, 1], gate: [4, 3.5, 0.3, 1], door: [1.3, 2.4, 0.15, 1], door_grand: [3.5, 5, 0.3, 1], bars: [3, 3, 0.1, 1], ladder: [0.6, 4, 0.2, 0], bridge: [3, 1.5, 10, 0],
  rug: [3, 0.02, 4, 0], painting: [1.2, 1.5, 0.1, 0], tapestry_hang: [2.5, 3.5, 0.1, 0], vase: [0.5, 0.8, 0.5, 0], urn: [0.8, 1.2, 0.8, 0.4], pillar: [1, 6, 1, 0.5], suit_of_armour: [0.8, 2, 0.6, 0.4], weapon_rack: [1.8, 1.8, 0.5, 1], shield_wall: [0.8, 1, 0.1, 0],
  target: [1.2, 1.8, 0.8, 0.5], dummy: [1.2, 1.9, 0.6, 0.3], tent: [4, 3.5, 4, 2], cannon: [1.2, 1.2, 2.2, 1], piano: [1.6, 1.4, 0.8, 1], rowboat: [1.5, 0.7, 3.6, 0], anchor: [1.2, 1.6, 0.4, 0], bollard: [0.4, 0.6, 0.4, 0.2], rope_coil: [0.7, 0.25, 0.7, 0], fish_crate: [0.8, 0.4, 0.6, 0],
  feast: [3, 0.4, 1, 0], cake_tier: [0.6, 0.8, 0.6, 0], fruit_bowl: [0.4, 0.25, 0.4, 0], plates: [1, 0.2, 0.6, 0], bottles: [0.6, 0.35, 0.3, 0], mugs: [0.5, 0.2, 0.3, 0], books: [0.6, 0.3, 0.3, 0], gift_pile: [1.5, 1.2, 1.2, 1], balloons: [1, 2.5, 1, 0], pumpkin: [0.6, 0.5, 0.6, 0], onion_patch: [3, 0.5, 3, 0], outhouse: [1.6, 2.8, 1.6, 1],
  castle_far: [120, 110, 80, 0], ship: [9, 24, 28, 0], keep_tower: [8, 22, 8, 4], house: [7, 8, 7, 1], house_tall: [7, 13, 7, 1], shopfront: [7, 9, 7, 1],
};
// Fourth entry: 0 none, 1 box, any other number is a cylinder radius.
export function kitCollider(kind, pos, o = {}) {
  const s = SIZES[kind]; if (!s || !s[3]) return null; const k = o.scale || 1, [x, y, z] = pos;
  return s[3] === 1 && kind !== 'well' ? { box: [x, y + s[1] * k / 2, z, s[0] * k, s[1] * k, s[2] * k], yaw: o.yaw || 0, mat: o.mat || 'wood' } : { cyl: [x, y, z, s[3] * k, Math.min(s[1] * k, 6)], mat: o.mat || 'wood', cam: s[3] > 0.6 };
}
// A prop entry for a set definition or g.addProp.
export const kitProp = (kind, pos, o = {}) => ({ kind, pos, size: (SIZES[kind] || [1, 1, 1]).slice(0, 3).map(v => v * (o.scale || 1)), ...o });
