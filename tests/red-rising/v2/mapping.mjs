// First guesses at how this game's names map onto the kit's vocabularies (kit/*/api.md, v0–v1).
// The inventories carry these as `kit` fields. The adapter will own the final tables.

// set -> [area, build style or '', build recipe/theme or '', nature biome or '', description]
export const PLACES = {
  shaft: ['mines', '', 'industrial', '', 'Vertical mine shaft around the clawDrill'],
  mine: ['mines', '', 'industrial', '', 'Hot rock among the drill bits'],
  staging: ['mines', 'brutalist', 'warehouse', '', 'Industrial staging bay under the gravLift'],
  lykos: ['lykos', '', 'street', '', 'Township of rock-cut hive dwellings in a cavern'],
  common: ['lykos', '', 'market', '', 'The Common, a market cavern under the hanging Pot'],
  home: ['lykos', '', 'kitchen', '', "Darrow's cramped rock-cut home"],
  webbery: ['lykos', 'brutalist', 'workshop', '', 'Silk-weaving factory'],
  garden: ['lykos', '', '', 'meadow', 'Domed night garden with haemanthus'],
  grave: ['rebels', '', '', '', 'Abandoned mine where the dead are left'],
  hideout: ['rebels', 'brutalist', 'warehouse', '', 'Garage hideout of the Sons of Ares'],
  penthouse: ['city', 'utopia', 'living_room', '', 'Penthouse terrace high above the city'],
  yorkton: ['city', 'cyberpunk', 'street', '', 'Neon street in Yorkton'],
  bazaar: ['city', 'cyberpunk', 'market', '', 'Bazaar outside the dragon door'],
  club: ['city', 'cyberpunk', 'tavern', '', "Mickey's nightclub"],
  lab: ['city', 'scifi', 'lab', '', "Mickey's carving laboratory"],
  gym: ['city', 'brutalist', 'barracks', '', 'Training hall with the concenter'],
  meadow: ['city', '', '', 'coast', 'Coastal meadow by the stables of Ishtar'],
  exam: ['institute', 'utopia', 'office', '', 'White examination hall'],
  shuttle: ['institute', 'scifi', 'bridge', '', 'Shuttle cabin'],
  institute: ['institute', 'classical', 'temple', '', 'Plaza before the Institute, cut into a canyon wall'],
  draft: ['institute', 'classical', 'temple', '', 'Draft chamber with floating candidate platforms'],
  banquet: ['institute', 'classical', 'throne_room', '', 'Banquet hall'],
  suite: ['institute', 'baroque', 'bedroom', '', 'Luxury suite'],
  cell: ['valley', 'dungeon', 'cell', '', 'Bare stone cell'],
  hall: ['valley', 'medieval', 'throne_room', '', 'Great hall of Castle Mars'],
  highlands: ['valley', 'medieval', '', 'temperate', 'Misty highlands above the valley'],
  plains: ['valley', '', '', 'meadow', 'Wheat plains before Ceres'],
  camp: ['valley', '', 'military', 'temperate', 'Camp in a wooded hollow'],
  gate: ['valley', 'medieval', 'military', 'temperate', 'Ground before the gates of Castle Mars'],
  tower: ['valley', 'medieval', '', 'temperate', 'Watchtower and battlements'],
  lake: ['valley', '', '', 'temperate', 'Lakeshore'],
  minerva: ['valley', 'classical', 'temple', '', 'Courtyard of Castle Minerva'],
  yard: ['valley', 'medieval', 'military', '', 'Castle courtyard'],
  woods: ['valley', '', '', 'temperate', 'The Greatwoods of giant god trees'],
  field: ['valley', 'classical', 'military', 'meadow', 'Battlefield before a castle'],
  river: ['valley', '', '', 'boreal', 'River with a stone bridge'],
  siege: ['valley', 'medieval', 'military', 'temperate', 'Shared siege'],
  cave: ['winter', '', '', '', 'Winter cave shelter'],
  snow: ['winter', '', '', 'boreal', 'Snowbound pine forest'],
  snowfield: ['winter', '', '', 'tundra', 'Frozen lake and snowfield'],
  apollo: ['winter', 'classical', 'military', 'boreal', "Apollo's white castle in snow"],
  pass: ['winter', 'medieval', '', 'alpine', 'Alpine pass at Castle Jupiter'],
  olympian: ['olympus', 'temple', 'temple', '', 'Halls of the Proctors'],
  olympus: ['olympus', 'temple', 'temple', 'alpine', 'Terrace of Olympus on its floating mountain'],
};

// look -> [light sky preset, nature sky preset, hour]
export const SKIES = {
  day: ['clear', 'partly_cloudy', 13], golden: ['golden', 'golden', 18.5], dawn: ['dawn', 'dawn', 6.5], dusk: ['dusk', 'dusk', 19.8],
  night: ['moonlit', 'moonlit', 23], campfire: ['moonlit', 'moonlit', 22], overcast: ['overcast', 'overcast', 12], mist: ['hazy', 'hazy', 8],
  storm: ['storm', 'storm', 14], snow: ['overcast', 'arctic', 12],
};

export const EMITTERS = { fire: 'campfire', hearth: 'hearth', smoke: 'smoke_column', chimney: 'chimney_smoke', embers: 'embers', mist: 'mist', steam: 'steam', plume: 'smoke_plume', sparkle: 'sparkles' };
export const WEATHER = { rain: 'rain', snow: 'snow', blizzard: 'blizzard', spindrift: 'spindrift', ash: 'ash', embers: 'ember_storm', motes: 'motes', stars: 'star_motes', flies: 'firefly_field' };
export const CALLS = {
  emit: 'fx.emit', burst: 'fx.burst', puff: 'fx.puff', glowAt: 'flash', wave: 'energy_ring', beam: 'energy_beam', decal: 'fx.telegraph', emitter: 'fx.spawn',
  setWeather: 'fx.weather', shaft: 'light_shaft', breath: 'breath', flame: 'fire',
};

export const CLIPS = {
  walk: 'walk', walkF: 'walk_f', jog: 'jog', jogF: 'jog_f', run: 'run', runF: 'run_f', sprint: 'sprint', guard: 'fist_idle', guard2: 'sword_idle',
  jab: 'fist_jab', cross: 'fist_cross', hook: 'fist_attack_2', kick: 'fist_kick', kick2: 'fist_kick_2', kick3: 'fist_kick_3', heavy: 'sword_heavy', slash: 'sword_attack', slash2: 'sword_attack_2',
  bash: 'shield_attack', shield: 'shield_block', lunge: 'sword_thrust', hit: 'hit_front', hit2: 'hit_head', knock: 'knockdown', die: 'die_back', getup: 'get_up',
  jump: 'jump_start', fall: 'fall', land: 'jump_land', roll: 'roll', dash: 'dodge_l', cast: 'magic_cast', raise: 'magic_cast', throw: 'throw', float: 'float', crouch: 'crouch', reach: 'interact', stun: 'stagger',
  say: 'talk', sayCalm: 'talk_calm', sayAngry: 'talk_angry', saySad: 'talk_sad', sayExcited: 'talk_excited', sayNervous: 'talk_nervous', sayProud: 'talk_proud', sayF: 'talk_f', sayCalmF: 'talk_calm_f',
  laugh: 'laugh', shrug: 'shrug', think: 'think', nod: 'nod', deny: 'shake', mourn: 'cry', listen: 'listen', stand: 'idle', standF: 'idle_f', look: 'idle_look', seethe: 'idle_angry', fret: 'idle_nervous',
  seated: 'sit', seatedF: 'sit_f', lounge: 'sit_relaxed', table: 'sit_table', tableSay: 'sit_talk', trudge: 'walk_tired', limp: 'walk_limp', toil: 'dig', bench: 'work_bench',
  clap: 'clap', dance: 'dance', drink: 'drink', cheer: 'cheer', hunker: 'idle_cower', cough: 'fidget_cough',
};
// null: keep the host's procedural pose through anim.follow.
export const POSES = {
  ground: 'sit_ground', lotus: 'sit_ground', kneel: 'kneel', ride: 'ride', climb: 'climb', drop: 'fall', fly: 'fly', hover: 'float', drum: null, lie: 'lie', crawl: 'crawl',
  offer: 'offer', point: 'point', brace: 'struggle', hang: 'hang', wade: 'swim_idle', work: 'work_mid', hold: 'interact', chop: 'chop',
};
export const ACTS = { down: 'die_back', strike: 'sword_attack', hurt: 'hit_front', wind: 'sword_attack', roll: 'roll', use: 'interact', block: 'sword_block', crouch: 'crouch_walk', jump: 'jump_air', airborne: 'float' };

// model -> nature id
export const NATURE = {
  fir: 'fir', fir2: 'fir', spruce: 'spruce', pine: 'scots_pine', pine2: 'pine', oak: 'oak', oak2: 'oak', olive: 'olive', autumn: 'maple', bare: 'oak', greatFir: 'redwood', godtree: 'oak',
  farTree: 'oak', farPine: 'pine', bush: 'bush', hedge: 'bush', fern: 'fern', scrub: 'gorse', reeds: 'reeds', flowers: 'flowers_mixed', haemanthus: 'poppy', tuftGrass: 'grass_tuft', grain: 'grass_tuft',
  log: 'log', stump: 'stump', rock1: 'boulder', rock2: 'boulder', rock3: 'erratic', rock4: 'boulder', redrock1: 'boulder', redrock2: 'rock_slab', basalt1: 'basalt_columns', outcrop: 'outcrop',
  stones: 'pebbles', crag: 'cliff_face', crag2: 'cliff_face', spire: 'hoodoo', mesa: 'cliff_face',
};
// hand props -> anim grip
export const HOLD = { sword: 'sword', slingBlade: 'sword', razor: 'sword', ionBlade: 'sword', spear: 'spear', pulseSpear: 'spear', pike: 'spear', axe: 'axe', club: 'club', knife: 'dagger', shield: 'shield', scanner: 'tool', cube: 'generic', cup: 'cup', standardHand: 'staff' };

export const BEASTS = {
  horse: { kit: 'horse', look: 'Saddled horse ridden by Mustang, Novas and Lilath. Brown today; Mustang rides a pinto in the book [26].' },
  horse2: { kit: 'horse', look: 'Light brown saddled horse.' },
  quietus: { kit: 'horse', look: "Quietus, Darrow's pale stallion [29]." },
  bear: { kit: 'bear', look: 'The bloodback: a carved bear bigger than a horse, corpse white with a red stripe down the spine, red and yellow eyes, long black teeth [38].' },
  wolf: { kit: 'wolf', look: 'Grey wolf of the valley.' },
  sheep: { kit: null, look: 'Sheep of the highlands.' },
  goat: { kit: null, look: 'Goat of the highlands.' },
};

// Category of a model, for grouping.
const CATS = [
  ['interior', /^r_/], ['hand', new RegExp(`^(${Object.keys(HOLD).join('|')})$`)], ['vehicle', /^(clawDrill|drillHead|tumbler|hoverCar|yacht|shuttleCraft|dropship|tram|medBot|skyTable|gravLift)$/],
  ['creature', /^pitviper$/], ['vegetation', /^(fir|spruce|pine|oak|olive|autumn|bare|greatFir|godtree|farTree|farPine|bush|hedge|fern|scrub|reeds|flowers|haemanthus|tuftGrass|grain|log|stump)/],
  ['rock', /^(rock|redrock|basalt|outcrop|stones|crag|spire|mesa|cairn|floatRock|drift|sastruga|iceHole|caveMouth|vein|pool)/],
  ['architecture', /^(castle|gate|wall[A-Z]|tower|watch|crooked|ruin|hold$|ledge|ramp|bridge|lodge|barn|stable|hive|tavern|pot$|shop|sky\d|terrace|balcony|dome|dragonDoor|institute|olympus|palace|colonnade|balustrade|pillar|rostrum|scaffold|statue|fountain|stoneWall|fence)/],
  ['industry', /^(worm|cargo|drums|girder|gantry|loom|silk|duct|workLight|lamps|holoCan|lampPost|kiosk|barrier|sim|bazaarStall|planter)/],
  ['war', /^(tentWar|leanTo|palisade|rack|dummyPost|standard|houseStandard|wallBanner|brazier|hearthRing|pyre|ashRing|hurdle|marker|cache|supplies|mapTable|throng|orb)/],
];
export const category = m => CATS.find(([, r]) => r.test(m))?.[0] || 'camp';

// material -> surface id
export const SURFACE = {
  wood: 'wood_oak', bark: 'bark_pine', cliff: 'rock_layered', timber: 'wood_rough', planks: 'planks_floor', wool: 'fabric_linen', dirt: 'soil', ashlar: 'stone_blocks',
  snow: 'snow', marble: 'marble_white', castle: 'stone_grey', concrete: 'concrete_wall', rubble: 'stone_rubble', metal: 'metal_plates', leather: 'leather_brown',
  turf: 'grass', rock: 'rock_grey', slate: 'roof_slate', plaster: 'plaster_rough', rust: 'metal_rusted', boards: 'planks_old', cave: 'rock_dark', mud: 'mud',
  carpet: 'carpet_plain', pale: 'stone_ashlar', brocade: 'fabric_brocade', flag: 'flagstone', mars: 'regolith_mars', redrock: 'rock_sandstone', cobble: 'cobble_old',
  paving: 'paving_slabs', floor: 'concrete_floor', panel: 'wood_panels', trodden: 'snow_trodden', stubble: 'grass_dry', raw: 'planks_weathered', forest: 'forest_floor',
  grass: 'grass', ribbed: 'concrete_board', scree: 'scree', ice: 'ice', iron: 'metal_corrugated', drift: 'snow', basalt: 'rock_dark', chips: 'forest_floor',
  cragface: 'rock_grey', firn: 'snow', fleece: 'fabric_quilted', meadow: 'grass', needles: 'forest_leaves', red: 'brick_old',
  steel: 'metal_brushed', glass: 'glass_tinted', pane: 'emit_panel', glow: 'emit_strip', tent: 'fabric_hessian', lava: 'lava_crust', facade: 'window_office',
};
