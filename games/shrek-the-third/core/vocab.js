// Shared vocabulary. Every id here must be provided by its owner. Owners may add ids
// and document them in their README. Consumers stick to these or to documented additions.

// ------------------------------------------------------------------ characters
// id: [display name, height m, body, costumes (first is default), owner]
// body: ogre | human | stout | small | tiny | quad | dragon | dronkey | frog | tree | bird
// `height` is the standing height to the top of the head (hats excluded).
const B = 'beasts', P = 'people';
export const CAST = {
  // ogres and creatures (owner: beasts)
  shrek: ['Shrek', 2.15, 'ogre', ['tunic', 'royal', 'nightshirt', 'graduate', 'chained', 'muddy'], B],
  fiona: ['Fiona', 1.95, 'ogre', ['dress', 'royal', 'nightgown', 'battle', 'flowers'], B],
  baby: ['Ogre baby', 0.5, 'small', ['fergus', 'farkle', 'felicia'], B],
  donkey: ['Donkey', 1.45, 'quad', ['plain', 'swapped', 'babyface', 'cattail'], B],
  puss: ['Puss in Boots', 0.75, 'small', ['boots', 'swapped', 'frizz', 'babyface', 'donkeytail', 'diaper'], B],
  harold: ['King Harold', 0.3, 'frog', ['frog'], B],
  dragon: ['Dragon', 7, 'dragon', ['plain', 'netted'], B],
  dronkey: ['Dronkey', 0.7, 'dronkey', ['coco', 'peanut', 'bananas'], B],
  gingy: ['Gingy', 0.3, 'tiny', ['plain', 'graduate', 'groom'], B],
  gingerbread: ['Gingerbread', 0.3, 'tiny', ['bride', 'kid'], B],
  pinocchio: ['Pinocchio', 1.0, 'small', ['plain', 'strings', 'carrier'], B],
  pig: ['Pig', 1.05, 'small', ['horst', 'dieter', 'heimie'], B],
  wolf: ['Big Bad Wolf', 1.9, 'human', ['nightgown', 'plain'], B],
  mouse: ['Blind Mouse', 0.25, 'tiny', ['plain'], B],
  cyclops: ['Cyclops', 2.7, 'stout', ['plain', 'stage'], B],
  cyclopskid: ["Cyclops' daughter", 1.2, 'small', ['plain'], B],
  tree: ['Evil Tree', 4.2, 'tree', ['ed', 'steve', 'plain'], B],
  horse: ['Horse', 2.1, 'quad', ['chauncey', 'black', 'bay', 'barded'], B],
  cat: ['Cat', 0.4, 'quad', ['white', 'grey', 'calico'], B],
  frog: ['Frog', 0.2, 'frog', ['plain'], B],
  critter: ['Woodland critter', 0.5, 'quad', ['deer', 'rabbit', 'squirrel', 'raccoon'], B],
  bird: ['Bird', 0.2, 'bird', ['bluebird', 'gull', 'owl'], B],

  // people (owner: people)
  artie: ['Artie', 1.72, 'human', ['tunic', 'armour', 'crowned'], P],
  charming: ['Prince Charming', 1.85, 'human', ['doublet', 'cloak', 'king', 'stage'], P],
  merlin: ['Merlin', 1.5, 'human', ['robe'], P],
  lillian: ['Queen Lillian', 1.68, 'human', ['gown', 'mourning', 'battle'], P],
  snow: ['Snow White', 1.62, 'human', ['gown', 'battle'], P],
  cinderella: ['Cinderella', 1.68, 'human', ['gown', 'battle'], P],
  beauty: ['Sleeping Beauty', 1.68, 'human', ['gown', 'battle'], P],
  rapunzel: ['Rapunzel', 1.68, 'human', ['gown', 'queen', 'bald'], P],
  doris: ['Doris', 1.85, 'stout', ['dress', 'battle'], P],
  mabel: ['Mabel', 1.85, 'stout', ['barmaid'], P],
  hook: ['Captain Hook', 1.8, 'human', ['coat', 'conductor'], P],
  evilqueen: ['Evil Queen', 1.75, 'human', ['robe'], P],
  rumple: ['Rumpelstiltskin', 1.25, 'small', ['plain'], P],
  stromboli: ['Puppet Master', 1.8, 'stout', ['plain'], P],
  horseman: ['Headless Horseman', 1.9, 'human', ['plain'], P],
  redhood: ['Little Red Riding Hood', 1.3, 'small', ['hood'], P],
  witch: ['Witch', 1.65, 'human', ['hag', 'singer', 'crone'], P],
  pirate: ['Pirate', 1.78, 'human', ['deckhand', 'pegleg', 'burly'], P],
  knight: ['Knight', 1.85, 'human', ['royal', 'evil', 'squire'], P],
  dwarf: ['Dwarf', 1.05, 'small', ['nanny', 'evil', 'cherub'], P],
  captain: ['Ship Captain', 1.75, 'stout', ['coat'], P],
  raul: ['Raul', 1.75, 'human', ['stylist'], P],
  fiddlesworth: ['Fiddlesworth', 1.75, 'human', ['livery'], P],
  lancelot: ['Lancelot', 1.88, 'human', ['armour', 'helmet', 'tunic'], P],
  bohort: ['Bohort', 1.85, 'stout', ['armour', 'tunic'], P],
  gwen: ['Guinevere', 1.65, 'human', ['school'], P],
  tiffany: ['Tiffany', 1.62, 'human', ['school'], P],
  gary: ['Gary', 1.7, 'human', ['school'], P],
  xavier: ['Xavier', 1.68, 'human', ['school'], P],
  principal: ['Principal Pynchley', 1.78, 'human', ['gown'], P],
  monitor: ['Hall Monitor', 1.7, 'human', ['sash'], P],
  student: ['Student', 1.72, 'human', ['boy', 'girl', 'jock', 'cheer', 'band', 'mascot', 'mascot2'], P],
  muffinman: ['Muffin Man', 1.8, 'stout', ['apron'], P],
  farquaad: ['Lord Farquaad', 1.25, 'small', ['plain'], P],
  actor: ['Actor', 1.8, 'human', ['ogre', 'princess', 'standin', 'stagehand'], P],
  townsman: ['Townsman', 1.78, 'human', ['common', 'noble', 'old', 'waiter', 'page', 'herald', 'fan'], P],
  townswoman: ['Townswoman', 1.66, 'human', ['common', 'noble', 'old', 'mother'], P],
  child: ['Child', 1.2, 'small', ['boy', 'girl'], P],
};
// Collision radius and eye placement per body: [radius m (or fraction), eye height fraction, eye forward m].
export const BODIES = {
  ogre: { r: 0.5, eye: 0.9, fwd: 0.1, frame: 1.35 }, human: { r: 0.32, eye: 0.93, fwd: 0.05, frame: 1 }, stout: { r: 0.42, eye: 0.92, fwd: 0.05, frame: 1.15 },
  small: { r: 0.25, eye: 0.85, fwd: 0.04, frame: 0.75 }, tiny: { r: 0.1, eye: 0.85, fwd: 0.01, frame: 0.35 },
  quad: { r: 0.4, eye: 0.88, fwd: 0.45, frame: 1 }, dragon: { r: 2.2, eye: 0.85, fwd: 0.6, frame: 4 }, dronkey: { r: 0.25, eye: 0.8, fwd: 0.3, frame: 0.6 },
  frog: { r: 0.15, eye: 0.8, fwd: 0.2, frame: 0.35 }, tree: { r: 0.8, eye: 0.6, fwd: 0.15, frame: 2.4 }, bird: { r: 0.1, eye: 0.8, fwd: 0.2, frame: 0.3 },
};
// Speakers without a body of their own. Pair with `actor` on a line to move someone's mouth.
export const VOICES = {
  narrator: 'Narrator', herald: 'Announcer', crowd: 'Crowd', heckler: 'Heckler', man: 'Man', woman: 'Woman', oldman: 'Old Man', oldwoman: 'Old Woman',
  boy: 'Student', girl: 'Student', kid: 'Child', guard: 'Guard', villain: 'Villain', chorus: 'Chorus', instructor: 'Instructor', teacher: 'Teacher',
};
export const speakerName = id => CAST[id]?.[0] ?? VOICES[id] ?? id;

export const FACES = ['neutral', 'smile', 'grin', 'laugh', 'smirk', 'angry', 'rage', 'fear', 'pain', 'surprise', 'sad', 'cry', 'disgust', 'determined', 'awe', 'sleep', 'effort', 'confused', 'sheepish', 'bored', 'love', 'pleading', 'dizzy'];
// Per-character effects, 0..1: actor.effect(name, v).
// nose: Pinocchio's nose length. frizz: puffed fur. bigeyes: Puss's pleading eyes. claws: extended claws. gloweyes: nightmare eyes.
export const BODY_FX = ['flash', 'glow', 'magic', 'poof', 'wet', 'mud', 'soot', 'dizzy', 'stink', 'nose', 'frizz', 'bigeyes', 'claws', 'gloweyes', 'ghost', 'blush', 'sweat', 'chained'];

// ------------------------------------------------------------------ animation
// clip: [seconds, flags]. l loop, h hold last frame, u upper body. Third and later numbers are contact times.
// Every figure answers every clip with something sensible for its body.
const C = {};
const def = (s, flags = '') => { for (const e of s.trim().split(/\s+/)) { const [n, rest] = e.split(':'), [d, ...hit] = rest.split(','); C[n] = { dur: +d, loop: flags.includes('l'), hold: flags.includes('h'), upper: flags.includes('u'), hits: hit.map(Number) }; } };
// locomotion and stances
def('idle:4 idle_happy:3 idle_sad:4 idle_proud:4 idle_nervous:3 idle_angry:3 walk:1.0 run:0.65 sprint:0.55 sneak:1.3 sneak_idle:3 tiptoe:1.2 skip:0.8 march:1.0 strut:1.1 stagger_walk:1.3 panic_run:0.55 crawl:1.2 fall:1 fly:1.2 hover:1.5 swim:1.4 tread:1.6 hang:2 climb:1.0 balance:1.5 slide:1 carry_walk:1.1 push:1.2', 'l');
def('jump:0.35 double_jump:0.6 land:0.35 land_hard:0.8 roll:0.7 vault:0.6 leap:1.0 trip:1.2 stumble:0.8 skid:0.6 flip:0.8 climb_up:1.0 swing:1.4');
// acting loops
def('talk:4 talk_calm:4 talk_excited:3 talk_angry:3 talk_sly:4 listen:4 arms_crossed:4 hands_hips:4 sit:4 sit_talk:4 sit_eat:3 sit_floor:4 sit_slump:4 lie:4 lie_front:4 kneel:3 cower:2 cheer:1.2 clap:1 dance:1.6 dance2:1.2 dance_silly:1.4 sing:3 cry:3 laugh_loop:1.6 meditate:4 bound:3 struggle:1.2 chained:3 beg:2 think:4 lean:4 ride:2 ride_gallop:0.6 broom_ride:2 carried:2 carry:2 hold_baby:3 rock_baby:3 conduct:1.2 play_piano:1.5 play_drum:1 play_horn:2 scrub:1.2 stir:1.5 hammer_work:1 steer:2 tug:1.2 sneak_wall:3 sleep_stand:4 hands_up:3 flex:2 swoon:3 puppet_dance:1.2 dizzy:2 down:2', 'l');
// gestures
def('nod:0.8 shake_head:1.0 shrug:1.2 point:1.2 wave:1.4 beckon:1.2 facepalm:1.4 look_around:2.4 gasp:1.0 laugh:1.8 sigh:1.4 cheer_once:1.2 fist_pump:1.0 drink:1.8 eat:1.6 burp:1.2 sneeze:1.2 cough:1.4 yawn:2.0 scratch:1.6 blow_kiss:1.4 thumbs_up:1.0 shush:1.2 hair_flip:1.2 hat_off:1.4 hat_on:1.2 present:1.4 plead:1.6 disgusted:1.2 sniff:1.4 think_tap:1.4 roar:1.8 cast_spell:1.4', 'u');
// full-body actions
def('use:0.9 pickup:1.0 reach:1.0 give:1.1 take:1.0 open:1.0 bow:1.6 curtsy:1.6 hug:2.4 kiss:2.2 high_five:1.0 handshake:1.5 sit_down:1.0 stand_up:1.0 lie_down:1.6 get_up:1.4 wake:2.0 startle:0.9 recoil:0.8 faint:1.6 celebrate:1.8 tantrum:1.8 stomp:0.9,0.4 throw:0.8,0.4 catch:0.6 lift:1.0 toss_up:1.0,0.5 shove:0.7,0.3 slap:0.6,0.25 headbutt:0.8,0.35 knight:2.4 vomit:1.8 shake_off:1.2 break_free:1.4,0.8 pose_hero:1.6 draw:0.5 sheathe:0.5 tongue:0.8,0.3 breathe_fire:2.0,0.5 rear_up:1.4 bray:1.4 hiss:1.2 lick:1.2 sniff_ground:1.6 tail_swipe:1.2,0.5 takeoff:1.2 crash_land:1.2');
// brawling
def('fight_idle:1.6 fight_walk:0.9 guard:1.5 stunned:1.5 charge_run:0.55', 'l');
def('jab:0.34,0.11 jab2:0.34,0.11 hook:0.45,0.18 uppercut:0.55,0.22 hammer:0.65,0.3 belly_bump:0.6,0.25 spin_attack:0.8,0.25,0.5 ground_slam:0.9,0.45 kick:0.5,0.2 kick_high:0.6,0.25 kick_spin:0.8,0.38 flying_kick:1.0,0.45 flurry:1.0,0.15,0.3,0.45,0.6,0.8 sweep:0.7,0.3 buck:0.7,0.3 bite:0.5,0.2 claw:0.4,0.14 slash:0.45,0.17 slash2:0.45,0.17 thrust:0.5,0.2 overhead:0.75,0.35 twirl:0.9,0.3,0.6 grab:0.5,0.2 hurl:0.9,0.45 body_slam:1.1,0.6 special:1.4,0.5 shoot:0.6,0.3');
def('windup:0.55 windup_heavy:0.85 block:0.35 parry:0.4 dodge:0.5 dodge_l:0.45 dodge_r:0.45 taunt:1.4 hit:0.4 hit_heavy:0.75 hit_back:0.45 stagger:0.9 bonk:0.8 knockdown:1.0 launched:1.2 thrown:1.1 ko:1.3 ko_spin:1.5 flatten:1.5');
for (const k of ['knockdown', 'launched', 'thrown', 'ko', 'ko_spin', 'faint', 'sit_down', 'lie_down', 'crash_land', 'pose_hero', 'flatten']) C[k].hold = true;
export const CLIPS = C;

// ------------------------------------------------------------------ dialogue direction
export const EMOTIONS = ['neutral', 'calm', 'warm', 'tender', 'happy', 'excited', 'amused', 'joking', 'silly', 'smug', 'sly', 'proud', 'theatrical', 'bored', 'annoyed', 'sarcastic', 'menacing', 'angry', 'furious', 'afraid', 'panicked', 'nervous', 'awkward', 'embarrassed', 'sad', 'heartbroken', 'crying', 'desperate', 'awed', 'surprised', 'confused', 'determined', 'commanding', 'urgent', 'weary', 'pained', 'disgusted', 'whisper', 'shouting', 'triumphant', 'pleading', 'dreamy', 'singing'];
export const EMOTION_FACE = { neutral: 'neutral', calm: 'neutral', warm: 'smile', tender: 'love', happy: 'grin', excited: 'grin', amused: 'smile', joking: 'grin', silly: 'laugh', smug: 'smirk', sly: 'smirk', proud: 'smirk', theatrical: 'awe', bored: 'bored', annoyed: 'angry', sarcastic: 'smirk', menacing: 'angry', angry: 'angry', furious: 'rage', afraid: 'fear', panicked: 'fear', nervous: 'sheepish', awkward: 'sheepish', embarrassed: 'sheepish', sad: 'sad', heartbroken: 'cry', crying: 'cry', desperate: 'pleading', awed: 'awe', surprised: 'surprise', confused: 'confused', determined: 'determined', commanding: 'determined', urgent: 'effort', weary: 'bored', pained: 'pain', disgusted: 'disgust', whisper: 'neutral', shouting: 'rage', triumphant: 'grin', pleading: 'pleading', dreamy: 'love', singing: 'smile' };

// ------------------------------------------------------------------ looks and materials (owner: gfx)
export const LOOKS = ['neutral', 'morning', 'day', 'golden', 'dusk', 'night', 'overcast', 'storm', 'forest', 'forest-night', 'campfire', 'swamp', 'swamp-night', 'sea', 'sea-dusk', 'sea-dawn',
  'palace', 'palace-night', 'candlelit', 'cottage', 'tavern', 'theatre', 'stage-night', 'dungeon', 'catacomb', 'school', 'occupied', 'dream', 'nightmare', 'memory', 'magic'];
export const MATERIALS = [
  'cobble', 'flagstone', 'castle_stone', 'castle_stone_mossy', 'stone_rough', 'marble', 'marble_check', 'brick', 'plaster', 'stucco', 'plaster_cracked',
  'timber', 'planks', 'planks_worn', 'deck', 'parquet', 'wood_carved', 'wood_painted', 'bark', 'thatch', 'roof_tile', 'roof_slate', 'shingles',
  'grass', 'meadow', 'dirt', 'mud', 'forest_floor', 'sand', 'sand_wet', 'gravel', 'rock', 'cliff', 'moss', 'leaves', 'hay',
  'iron', 'steel', 'gold', 'brass', 'copper', 'chainmail',
  'linen', 'velvet', 'brocade', 'carpet_royal', 'tapestry', 'canvas', 'sail', 'rope', 'leather', 'wicker',
  'parchment', 'wallpaper', 'gingerbread', 'icing', 'wax', 'ceramic', 'glass', 'stained_glass', 'mirror', 'water', 'emissive',
];
export const SURFACES = ['stone', 'wood', 'grass', 'dirt', 'mud', 'sand', 'water', 'metal', 'carpet', 'glass', 'leaves', 'flesh'];

// ------------------------------------------------------------------ effects (owner: fx)
// One-shots: g.fx(name, {pos|at|actor, dir, to, scale, color, surface})
export const FX = ['hit', 'hit_heavy', 'bonk', 'ko_stars', 'dust', 'land_dust', 'footstep', 'skid', 'debris', 'splinters', 'shatter', 'crumble', 'sparks', 'clang', 'slash', 'shockwave', 'roar', 'ground_crack',
  'explosion', 'cannon', 'fireball', 'fire_breath', 'flame_puff', 'fireworks', 'smoke_puff', 'poof', 'magic_burst', 'magic_bolt', 'sparkle', 'zap', 'lightning', 'hearts', 'music_notes', 'stink', 'burp', 'fart',
  'splash', 'ripple', 'mud_splat', 'goo', 'food_splat', 'confetti', 'petals', 'leaves', 'feathers', 'coins', 'pickup', 'crumbs', 'sweat', 'tears', 'anger', 'idea', 'zzz', 'speed_lines', 'birds_burst', 'straw'];
// Persistent: g.emit(name, opts) -> {set, stop}
export const EMITTERS = ['fire', 'torch', 'candle', 'smoke', 'chimney', 'steam', 'embers', 'sparks', 'fuse', 'fog', 'mist', 'dust_motes', 'fireflies', 'magic_motes', 'pollen', 'falling_leaves', 'falling_petals', 'rain', 'snow', 'confetti_rain',
  'bubbles', 'mud_bubbles', 'flies', 'butterflies', 'birds', 'stink_cloud', 'waterfall', 'fountain', 'drip', 'god_rays', 'spotlight', 'fire_breath', 'magic_beam', 'magic_aura', 'smoke_vision', 'wake', 'trail'];

// ------------------------------------------------------------------ held things (owner: world) and weapons (stats: play)
export const HELD = ['sword', 'rapier', 'cutlass', 'greatsword', 'axe', 'halberd', 'spear', 'lance', 'shield', 'club', 'crossbow', 'broom', 'mop', 'slipper', 'torch', 'wand', 'staff', 'scepter', 'crown', 'chain',
  'mug', 'goblet', 'tankard', 'bottle', 'champagne', 'cocktail', 'teacup', 'tray', 'cake', 'pie', 'drumstick', 'skewer', 'apple', 'onion', 'lollipop',
  'book', 'scroll', 'newspaper', 'poster', 'letter', 'script', 'quill', 'coinpurse', 'key', 'gift', 'flowers', 'megaphone', 'horn', 'drum', 'tuba', 'flute', 'baton', 'pompom', 'sign', 'lantern', 'bucket', 'hammer', 'paintbrush', 'net', 'rope', 'stick', 'log',
  'hobbyhorse', 'gourd', 'rattle', 'diaper', 'pacifier', 'mirror', 'coconuts', 'telescope', 'paddle', 'tomato', 'chair', 'barrel', 'crate', 'chest', 'baby_bundle', 'ticket', 'duck_call', 'microphone'];

// ------------------------------------------------------------------ gameplay (owner: play)
// Kits: how the player moves and fights. Default kit comes from the character.
export const KITS = ['walk', 'explore', 'ogre', 'fiona', 'puss', 'donkey', 'artie', 'queen', 'princess', 'snow', 'cinderella', 'beauty', 'doris', 'tiny', 'prince', 'sneak', 'brawler'];
export const FOES = ['pirate', 'brute', 'knight', 'guard', 'archer', 'witch', 'dwarf', 'tree', 'jock', 'dummy', 'baby_swarm', 'boss_hook', 'boss_cyclops', 'boss_queen', 'boss_charming', 'boss_lancelot', 'ally', 'bystander'];
export const GAMES = ['rhythm', 'balance', 'aim', 'steer', 'ride', 'fly', 'collect', 'chase', 'sneak', 'tug', 'mash', 'sequence', 'catch', 'persuade', 'smash', 'escape', 'defend', 'juggle'];

// ------------------------------------------------------------------ world kit (owner: world)
export const PROPS = ['oak', 'pine', 'birch', 'willow', 'apple_tree', 'dead_tree', 'cypress', 'palm', 'bush', 'hedge', 'topiary', 'fern', 'flowers', 'reeds', 'mushrooms', 'lilypad', 'boulder', 'rocks', 'stump', 'log', 'haybale',
  'barrel', 'crate', 'sack', 'basket', 'cart', 'carriage', 'wagon', 'stall', 'bench', 'table', 'table_long', 'table_round', 'chair', 'stool', 'throne', 'armchair', 'sofa', 'bed', 'bed_royal', 'crib', 'pram', 'wardrobe', 'dresser', 'bookshelf', 'chest', 'chest_treasure',
  'candelabra', 'chandelier', 'candle', 'torch_wall', 'brazier', 'lamppost', 'lantern', 'fireplace', 'cauldron', 'campfire', 'anvil', 'well', 'fountain', 'statue', 'banner', 'flag', 'bunting', 'signpost', 'sign_hanging', 'fence', 'gate', 'door', 'door_grand', 'bars', 'ladder', 'bridge',
  'rug', 'painting', 'tapestry_hang', 'vase', 'urn', 'pillar', 'suit_of_armour', 'weapon_rack', 'shield_wall', 'target', 'dummy', 'tent', 'cannon', 'piano', 'rowboat', 'anchor', 'bollard', 'rope_coil', 'fish_crate',
  'feast', 'cake_tier', 'fruit_bowl', 'plates', 'bottles', 'mugs', 'books', 'gift_pile', 'balloons', 'pumpkin', 'onion_patch', 'outhouse', 'castle_far', 'ship', 'keep_tower', 'house', 'house_tall', 'shopfront'];
export const THEMES = ['palace', 'cottage', 'tavern', 'street', 'market', 'docks', 'forest', 'swamp', 'meadow', 'beach', 'dungeon', 'school', 'theatre', 'backstage', 'camp', 'garden', 'ship'];

// ------------------------------------------------------------------ audio (owner: audio)
export const MUSIC = ['none', 'title', 'fairytale', 'royal', 'pomp', 'mischief', 'chaos', 'villain', 'villain_comic', 'tavern', 'sorrow', 'funeral', 'tender', 'farewell', 'voyage', 'nightmare', 'school', 'pep', 'joust', 'princess', 'invasion', 'memory', 'sneak',
  'storm', 'woods', 'mystic', 'campfire', 'pirates', 'brawl', 'brawl_big', 'heroic', 'heist', 'betrayal', 'showtune', 'showdown', 'triumph', 'lullaby', 'party', 'boss'];
export const AMBIENCE = ['none', 'room', 'palace', 'ballroom', 'crowd', 'crowd_angry', 'audience', 'theatre', 'backstage', 'tavern', 'town', 'town_chaos', 'night', 'garden', 'pond', 'harbour', 'sea', 'ship', 'storm', 'beach', 'forest', 'forest_night', 'campfire', 'swamp', 'swamp_night', 'school', 'gym', 'dungeon', 'cave', 'wind', 'construction', 'nursery', 'dream'];
export const SFX = ['ui_move', 'ui_ok', 'ui_back', 'ui_error', 'page', 'objective', 'checkpoint', 'success', 'fail', 'prompt', 'prompt_hit', 'prompt_miss', 'coin', 'secret', 'pickup', 'heal', 'count', 'go', 'tick', 'note_a', 'note_b', 'note_c', 'note_d',
  'step', 'step_heavy', 'hoof', 'jump', 'land', 'land_heavy', 'roll', 'cloth', 'whoosh', 'whoosh_heavy', 'punch', 'punch_heavy', 'slap', 'bonk', 'boing', 'thud', 'body_fall', 'block', 'clang', 'sword_draw', 'swish', 'ko', 'dizzy', 'grunt', 'grab', 'throw', 'charge',
  'roar', 'roar_small', 'dragon_roar', 'fire_breath', 'fire_whoosh', 'wings', 'bray', 'meow', 'hiss', 'purr', 'neigh', 'oink', 'ribbit', 'bark', 'howl', 'tweet', 'gull', 'squeak', 'growl', 'creak_tree',
  'burp', 'fart', 'splat', 'squelch', 'gulp', 'chomp', 'sneeze', 'cough', 'snore', 'kiss', 'baby_laugh', 'baby_cry', 'giggle', 'gasp', 'cheer', 'applause', 'laugh_crowd', 'boo', 'aww', 'scream', 'whistle', 'raspberry',
  'wood_break', 'glass_break', 'pottery_break', 'stone_break', 'wall_crash', 'crash', 'crumble', 'explosion', 'cannon', 'fuse', 'pop', 'cork', 'splash', 'splash_big', 'drip', 'bubble', 'pour', 'sizzle', 'fire_ignite',
  'door_open', 'door_close', 'door_slam', 'door_bash', 'knock', 'creak', 'lock', 'unlock', 'gate', 'chain', 'lever', 'crank', 'rope', 'curtain', 'trapdoor', 'drawbridge',
  'magic', 'poof', 'sparkle', 'zap', 'fizzle', 'spell_cast', 'thunder', 'wind_gust', 'harp', 'chime', 'bell', 'gong', 'fanfare', 'drumroll', 'cymbal', 'sad_trombone', 'slide_up', 'slide_down', 'record_scratch', 'sting', 'dun', 'tada', 'rimshot', 'kazoo', 'horn', 'foghorn', 'duck_call', 'piano_sting', 'coconuts', 'carriage', 'gallop', 'coins', 'cash', 'paper', 'scribble', 'snip', 'zip', 'rip', 'stretch', 'squeaky', 'nose_grow', 'munch', 'clink', 'scrub', 'dig', 'arrow', 'heartbeat', 'whoosh_cine', 'riser', 'impact_cine'];
