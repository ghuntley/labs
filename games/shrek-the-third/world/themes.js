// What each dressing theme scatters. Pure data.
// Entries are 'kind[:variant][*weight]'. Bare names are clutter pieces; a leading '!' names a full kit prop.
//   wall:  taller things that stand with their back to a wall or the edge of the area
//   edge:  mid-sized things that gather along walls and around obstacles
//   floor: low things that may lie anywhere
//   decals, wallDecals: decal kinds
//   grass: ground cover for open ground; shore: cover along water; air: ambient emitter
//   neat: sparse and squared to the walls; wild: grows anywhere; built: stays off lawns; lawn: keeps its loose pieces off paving; quay: gathers beside cargo and along edges

export const THEMES = {
  palace: { indoor: true, k: 0.45, wall: 'pedestal:bust*2 pedestal:urn*2 sidetable plant:flowers*2 !urn:planted*2', edge: 'plant:flowers*2 !vase:flowers', floor: '', decals: '', wallDecals: '', neat: true },
  cottage: { indoor: true, k: 0.9, wall: 'broom firewood*2 sacks plant:flowers', edge: 'pots:a*2 pots:b*2 bucket:a laundry firewood !basket:bread !basket:empty cookpot books:a', floor: 'onions', decals: 'straw dirt', wallDecals: 'soot' },
  tavern: { indoor: true, k: 1, wall: 'kegs*3 crates sacks broom !barrel*2', edge: 'bottles:crate*3 bucket:a pots:a firewood !sack', floor: 'scraps*2 straw bottles:a', decals: 'spill*3 stain*2 straw scuff', wallDecals: 'poster*2 notice soot' },
  street: { k: 0.9, built: true, wall: 'crates*2 sacks*2 planter:box*2 sandwich_board handcart broom kegs !barrel', edge: 'produce*2 pots:a*2 pots:b bucket:a plant:flowers planter:round', floor: 'litter weeds:a leafpile', decals: 'stain*2 crack*2 leaves puddle dirt', wallDecals: 'poster*3 wanted ivy grime drip' },
  market: { k: 1.2, built: true, wall: 'crates*3 sacks*3 handcart sandwich_board kegs', edge: 'produce*5 pots:a*2 onions bucket:a plant:flowers', floor: 'straw*2 litter', decals: 'straw*2 dirt stain', wallDecals: 'poster*2 notice' },
  docks: { k: 1, built: true, quay: true, wall: 'crates*3 sacks*2 trap*2 !barrel*2 !anchor', edge: 'net*2 trap bucket:a !rope_coil*2 !fish_crate*2 cannonballs', floor: 'net oars', decals: 'puddle*2 wet*2 stain crack', wallDecals: 'poster wanted grime drip' },
  forest: { k: 1.2, wall: '', edge: '!fern*4 !mushrooms:brown*2 !mushrooms:red shrooms_big branch*2 !rocks*2 !stump roots !bush', floor: 'twigs*3 pinecones*2 leafpile*3 pebbles weeds:clover', decals: 'leaves*3 moss*2 dirt', wallDecals: 'moss ivy', grass: 'forest', wild: true, air: 'pollen' },
  swamp: { k: 1.1, wall: '', edge: '!reeds*3 !mushrooms:brown*2 shrooms_big branch*2 roots*2 !stump !fern*2 driftwood', floor: 'twigs*2 leafpile:green*2 weeds:a*2', decals: 'mud*3 puddle*2 moss leaves', wallDecals: 'moss', grass: 'swamp', shore: 'reeds', wild: true, air: 'fireflies' },
  meadow: { k: 0.8, wall: '', edge: '!flowers*5 !bush*2 !rocks*2 !stump', floor: 'weeds:clover*3 pebbles*2 weeds:a', decals: 'dirt', wallDecals: 'ivy', grass: 'meadow', wild: true, air: 'butterflies' },
  beach: { k: 0.9, wall: '', edge: 'driftwood*3 !rocks*2 wreck net', floor: 'shells*5 seaweed*3 pebbles*2 weeds:dry', decals: 'wet sand footprints', wallDecals: '', grass: 'dune', wild: true },
  dungeon: { indoor: true, k: 1, wall: 'crates kegs !barrel', edge: 'bucket*2 pots:b bones:skull !sack', floor: 'straw*3 chains*2 bones:a*2 rubble*2 pots:broken', decals: 'puddle*2 straw*2 crack*2 stain moss', wallDecals: 'drip*2 tally crack3 moss grime' },
  school: { indoor: true, k: 0.9, wall: 'pennants*2 plant:fern trunk', edge: 'books:a*3 satchel*3 scrolls ball*2 pack', floor: 'papers*3 books:fallen*2', decals: 'scuff*2 papers', wallDecals: 'notice*2 poster3 graffiti5' },
  theatre: { indoor: true, k: 0.45, wall: 'plant:flowers*2 pedestal:urn !urn:planted', edge: 'plant:flowers', floor: 'roses', decals: 'petals*2', wallDecals: 'poster7*2 poster2', neat: true },
  backstage: { indoor: true, k: 1.3, wall: 'costumes*2 flat*2 sandbags*2 crates lumber broom', edge: 'trunk*2 paint*2 !rope_coil bucket sandbags', floor: 'papers*2 planks roses', decals: 'mark*2 scuff*2 paint papers', wallDecals: 'poster7*2 poster2 notice' },
  camp: { k: 1, wall: '', edge: 'bedroll*3 pack*2 firewood*3 cookpot*2 bucket trunk !stump', floor: 'twigs*2 pebbles leafpile', decals: 'dirt*2 ash leaves', wallDecals: '', grass: 'forest', wild: true },
  garden: { k: 0.7, lawn: true, wall: 'planter*2 tools !urn:planted', edge: 'plant:flowers*2 wateringcan gnome birdbath !flowers*4', floor: '!flowers*3 weeds:clover*2 leafpile:green', decals: 'leaves*2 petals moss', wallDecals: 'ivy*3 moss', grass: 'lawn', air: 'butterflies' },
  ship: { k: 0.8, wall: 'crates*2 sacks !barrel*2', edge: '!rope_coil*3 cannonballs*3 bucket:a*2 net', floor: 'oars', decals: 'wet*2 stain scuff', wallDecals: '' },
  // additions
  autumn: { k: 1.2, wall: '', edge: '!fern*3 !mushrooms:brown*2 branch*2 !rocks*2 !stump roots !pumpkin', floor: 'leafpile:autumn*5 twigs*2 pinecones', decals: 'autumn*4 dirt', wallDecals: 'ivy', grass: 'dry', wild: true, air: 'falling_leaves' },
  ruins: { k: 1.1, wall: 'lumber handcart', edge: 'rubble*3 bucket:tipped planks*2 crates', floor: 'rubble*3 planks*2 litter papers pots:broken', decals: 'scorch*3 crack*3 ash dirt', wallDecals: 'graffiti*3 chipped*2 soot crack3' },
  nursery: { indoor: true, k: 1, wall: 'plant:flowers laundry', edge: 'gifts*3 cushions*2 laundry', floor: 'toys*4 confetti', decals: 'confetti petals', wallDecals: '' },
  library: { indoor: true, k: 0.8, wall: 'sidetable pedestal:bust plant:flowers', edge: 'books:a*4 scrolls*2', floor: 'books:fallen papers:a', decals: 'papers', wallDecals: '', neat: true },
  cave: { indoor: true, k: 1, wall: '', edge: '!rocks*3 !mushrooms:glow*2 bones:skull', floor: 'rubble*3 pebbles*3 bones:a', decals: 'puddle*2 moss crack', wallDecals: 'drip*2 moss crack3', wild: true },
};

export const THEME_ALIAS = { castle: 'palace', hall: 'palace', royal: 'palace', ballroom: 'palace', home: 'cottage', house: 'cottage', hut: 'cottage', kitchen: 'cottage', farm: 'cottage', inn: 'tavern', pub: 'tavern', bar: 'tavern',
  town: 'street', city: 'street', village: 'street', alley: 'street', harbour: 'docks', harbor: 'docks', port: 'docks', dock: 'docks', pier: 'docks', woods: 'forest', wood: 'forest', glade: 'meadow', field: 'meadow', marsh: 'swamp', shore: 'beach', coast: 'beach',
  prison: 'dungeon', jail: 'dungeon', cellar: 'dungeon', catacomb: 'cave', catacombs: 'cave', crypt: 'cave', academy: 'school', classroom: 'school', stage: 'theatre', theater: 'theatre', park: 'garden', courtyard: 'garden', deck: 'ship', occupied: 'ruins', war: 'ruins', party: 'nursery' };
export const themeOf = t => (THEMES[t] ? t : THEME_ALIAS[t] || 'street');

// Pieces that must lean on something.
export const LEANING = new Set(['c_broom', 'c_tools']);
// Pieces with a clear front that should face away from the wall.
export const FACING = new Set(['c_kegs', 'c_costumes', 'c_flat', 'c_planter', 'c_pedestal', 'c_trunk', 'c_sandbags', 'c_lumber', 'c_sandwich_board', 'c_crates', 'c_broom', 'c_tools', 'c_gnome', 'c_produce', 'c_sidetable']);
// Distinctive pieces that should not repeat close together.
export const RARE = new Set(['c_gnome', 'c_birdbath', 'c_handcart', 'c_sandwich_board', 'c_wateringcan', 'c_tools', 'c_broom', 'anchor', 'c_wreck', 'c_shrooms_big', 'c_costumes', 'c_flat', 'c_cookpot', 'c_laundry', 'pumpkin', 'c_sidetable']);
// Pieces that belong on soil.
export const GROWN = new Set(['flowers', 'fern', 'bush', 'c_weeds', 'c_leafpile', 'c_twigs', 'c_roots', 'mushrooms', 'reeds']);

export const parseDecals = s => parseList(typeof s === 'string' ? s.trim().split(/\s+/).filter(Boolean) : s);
export function parseList(s) {
  if (!s) return [];
  if (Array.isArray(s)) return s.map(e => (typeof e === 'string' ? parseOne(e, true) : { kind: e.kind, variant: e.variant, w: e.w ?? e.weight ?? 1, s: e.s ?? e.scale }));
  return s.trim().split(/\s+/).filter(Boolean).map(e => parseOne(e, false));
}
function parseOne(e, raw) {
  const [a, w] = e.split('*'), [k, variant] = a.split(':');
  return { kind: k[0] === '!' ? k.slice(1) : raw || k.startsWith('c_') ? k : 'c_' + k, variant, w: w ? +w : 1 };
}
export function pickWeighted(list, r) {
  let t = 0; for (const e of list) t += e.w; let x = r() * t;
  for (const e of list) { x -= e.w; if (x <= 0) return e; }
  return list[list.length - 1];
}
