// Names, colours and words.
export const TITLE = 'Fourfold';
export const TAGLINE = 'Bend water, earth, fire and air. The land remembers.';

export const ELEMENTS = [
  { id: 'water', name: 'Water', col: '#4cc3ff', rgb: [0.25, 0.75, 1.6], css: [76, 195, 255] },
  { id: 'earth', name: 'Earth', col: '#d9a45b', rgb: [1.3, 0.8, 0.3], css: [217, 164, 91] },
  { id: 'fire', name: 'Fire', col: '#ff7a3c', rgb: [1.8, 0.6, 0.15], css: [255, 122, 60] },
  { id: 'air', name: 'Air', col: '#c9f2e4', rgb: [0.9, 1.4, 1.25], css: [201, 242, 228] },
];

export const TECH_TEXT = {
  surge: ['Surge', 'Drag to drive a wave. Start in a lake or river to draw far more water.'],
  frost: ['Frost', 'Freeze water into bridges and dams. Soaked foes freeze at once.'],
  raise: ['Raise', 'Drag to heave up a stone wall. Tap to launch foes, or to make lava erupt.'],
  cleave: ['Cleave', 'Drag a trench. Start in water or lava to breach its banks.'],
  blaze: ['Blaze', 'Lash out with fire. Ignites forest, melts ice, boils water.'],
  smelt: ['Smelt', 'Melt the ground into lava. Hold still to build pressure and erupt.'],
  gale: ['Gale', 'Sweep wind along your stroke. Steers fire, steam and rain; fells flyers.'],
  vortex: ['Vortex', 'Call a whirlwind and lead it. It takes on whatever it swallows.'],
};

// reaction -> [name, recipe, colour]
export const RX_TEXT = {
  steam: ['Steam', 'Fire or lava meets water. Scalds and slows.', '#e8eef2'],
  ice: ['Ice', 'Deep cold freezes water into solid ground.', '#a8e4ff'],
  thaw: ['Thaw', 'Heat returns ice to water.', '#7cc8ff'],
  mud: ['Mud', 'Soaked soil turns to mud that mires soldiers.', '#c49a6c'],
  mudslide: ['Mudslide', 'Sodden slopes give way and bury what lies below.', '#b08050'],
  clay: ['Fired Clay', 'Fierce heat bakes mud into hard, fireproof clay.', '#e08a5a'],
  wildfire: ['Wildfire', 'Flame catches and runs with the wind and uphill.', '#ff9a40'],
  lava: ['Lava', 'Stone melts under furnace heat.', '#ff6a2a'],
  obsidian: ['Obsidian', 'Water quenches lava into black glass and a blast of steam.', '#b79cff'],
  basalt: ['Basalt', 'Cooling lava sets into new rock for good.', '#a09aa8'],
  glass: ['Glass', 'Sand fuses under extreme heat or lightning.', '#8ff0d8'],
  shatter: ['Shatter', 'Frozen meets force or flame. Brittle things break.', '#d0f0ff'],
  rain: ['Rain', 'Risen steam gathers into cloud and falls as rain.', '#80b8ff'],
  snow: ['Snowfall', 'Cloud over frozen ground falls as snow.', '#f0f8ff'],
  lightning: ['Lightning', 'Towering storm cloud discharges. Soaked foes all feel it.', '#fff08a'],
  firewhirl: ['Fire Whirl', 'A vortex swallows flame.', '#ff8030'],
  waterspout: ['Waterspout', 'A vortex drinks from open water.', '#50c0ff'],
  dustdevil: ['Dust Devil', 'A vortex scours sand or ash.', '#e0b070'],
  steamdevil: ['Scalding Devil', 'A vortex of live steam, or of fire and water together.', '#f0f0f0'],
  landslide: ['Landslide', 'Undercut earth collapses downhill.', '#c0a080'],
  bloom: ['New Growth', 'Rain on ash wakes the green again.', '#90e070'],
  erosion: ['Erosion', 'Racing water carves the riverbed and lays silt downstream.', '#90b0a0'],
  blizzard: ['Blizzard', 'A vortex over snow and ice freezes all it touches.', '#c8ecff'],
};

export const UNIT_TEXT = {
  grunt: 'Plain infantry. Every element works.',
  runner: 'Fast and frail. Mud, ice and wind stop them cold.',
  shield: 'Armour shrugs off raw bending and resists fire. Freeze and shatter, drown, or melt them.',
  brand: 'Immune to fire and torches the woods. Answer with water or frost.',
  sapper: 'Bores straight through your walls.',
  kite: 'Flies over every wall and flood. Only wind, frost and flame reach it.',
  golem: 'A walking furnace. Mire it in mud, drown it in deep water, melt it, or freeze and shatter it.',
};

export const WEAK_TEXT = { flood: 'Flood it', fire: 'Burn it', lava: 'Melt it', shatter: 'Freeze, then burn it', mud: 'Mire it in mud' };
export const HURT_TEXT = { flood: 'Flooding', fire: 'Burning', lava: 'Melting', mud: 'Sinking', steam: 'Scalding', ice: 'Freezing', shock: 'Shattering', quake: 'Shaking', storm: 'Storm-struck', raw: '' };
export const CAUSE_TEXT = { drown: 'Drowned', burn: 'Burned', lava: 'Melted', shatter: 'Shattered', fling: 'Hurled', crush: 'Crushed', shock: 'Struck', scald: 'Scalded', freeze: 'Frozen', raw: 'Felled', mud: 'Mired' };

export const SLOT_COL = [[0.3, 0.85, 1.0], [1.0, 0.75, 0.25], [0.95, 0.4, 0.75], [0.55, 0.95, 0.4]];
export const SLOT_CSS = ['#4cd9ff', '#ffbf40', '#f266bf', '#8cf266'];
export const SLOT_MARK = ['●', '◆', '▲', '■'];

const A = ['Jade', 'Amber', 'Quiet', 'Reed', 'Cloud', 'Ember', 'Stone', 'Mist', 'Lotus', 'Cedar', 'River', 'Dawn', 'Frost', 'Willow', 'Cinder', 'Gale'];
const Bn = ['Heron', 'Crane', 'Tiger', 'Koi', 'Moth', 'Fox', 'Turtle', 'Kite', 'Badger', 'Ibis', 'Lynx', 'Wren', 'Otter', 'Hare', 'Drake', 'Elk'];
export function callsign(id = '') {
  let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `${A[h % 16]} ${Bn[(h >>> 8) % 16]}`;
}
export const BOT_NAMES = ['Master Oren', 'Sister Tavi', 'Old Brannoch', 'Wren of the Pass'];
