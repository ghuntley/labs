// The shared vocabulary. Providers implement every id here; scenes use only these ids
// (or additions a provider has documented in its README).

// Characters. h: standing height in metres. voice: default voice. c: costume variants (first is the default).
// tint: placeholder and subtitle colour.
const C = (name, h, tint, c = [''], o = {}) => ({ name, h, tint, c, ...o });
export const CAST = {
  starr: C('Lone Starr', 1.83, '#e0b070', ['', 'guard', 'prince', 'stunt']),
  barf: C('Barf', 1.9, '#d9894a', ['', 'guard', 'tux', 'stunt'], { wide: 1.35 }),
  vespa: C('Vespa', 1.65, '#ff6b7a', ['', 'jacket', 'night', 'stunt'], { f: 1 }),
  dot: C('Dot Matrix', 1.7, '#f2c94c', ['', 'stunt'], { f: 1 }),
  helmet: C('Dark Helmet', 1.6, '#7be07b', ['', 'desert']),
  sandurz: C('Colonel Sandurz', 1.78, '#a9b4c2', ['', 'desert']),
  skroob: C('President Skroob', 1.63, '#8fb0ff', ['', 'robe', 'cap']),
  yogurt: C('Yogurt', 0.95, '#e8c872', ['', 'spirit']),
  roland: C('King Roland', 1.75, '#c9a0ff', ['', 'robe']),
  valium: C('Prince Valium', 1.8, '#b8c8e8'),
  minister: C('Minister', 1.75, '#e8e0c8'),
  usher: C('Usher', 1.75, '#d0b0a0'),
  rico: C('Sgt. Rico', 1.78, '#a0a8b0'),
  radar: C('Radar Tech', 1.78, '#90c0b0'),
  major: C('Major', 1.8, '#a0a8b0'),
  gunner: C('Gunner', 1.75, '#a0a8b0'),
  trooper: C('Trooper', 1.82, '#9aa0a8', ['', 'desert', 'undies', 'crew', 'black']),
  trooper2: C('Guard', 1.8, '#9aa0a8', ['', 'undies'], { wide: 1.3 }),
  officer: C('Officer', 1.78, '#a0a8b0', ['', 'corporal']),
  captain: C('Captain of the Guard', 1.78, '#b0b8c8'),
  zircon: C('Cmdr. Zircon', 1.72, '#f0a0c0', [''], { f: 1 }),
  snotty: C('Snotty', 1.75, '#e08060'),
  twin: C('Charlene', 1.7, '#f0c0d0', [''], { f: 1 }),
  vinnie: C('Vinnie', 1.75, '#b0c0a0'),
  pizza: C('Pizza the Hutt', 1.8, '#ff9040', [''], { wide: 1.8, fixed: 1 }),
  dink: C('Dink', 0.9, '#e0a050', ['', 'chief']),
  schlotkin: C('Dr. Schlotkin', 1.75, '#a0e0d0'),
  nurse: C('Nurse', 1.75, '#f0f0f0', [''], { f: 1 }),
  orderly: C('Arnold', 1.98, '#c0c0c0', [''], { wide: 1.3 }),
  guest: C('Guest', 1.78, '#c0b0d0', ['', 'b']),
  guestf: C('Guest', 1.68, '#d0b0c0', ['', 'b'], { f: 1 }),
  crewman: C('Sound man', 1.78, '#c0c0c0'),
  pizzaguy: C('Pizza guy', 1.75, '#ff8060'),
  lady: C('Bearded lady', 1.75, '#e0a0e0', [''], { f: 1, wide: 1.3 }),
  bear: C('Bear', 2.0, '#a07850', [''], { wide: 1.4 }),
  waitress: C('Waitress', 1.68, '#ffb0c8', [''], { f: 1 }),
  kane: C('Kane', 1.8, '#c8c0a0'),
  trucker: C('Trucker', 1.82, '#90b0d0', [''], { wide: 1.2 }),
  patron: C('Diner patron', 1.68, '#c0d0a0', [''], { f: 1 }),
  alien: C('Alien', 0.45, '#d0c0b0'),
  newscaster: C('Newsman', 1.8, '#a0b8e0'),
  ape: C('Ape', 1.7, '#d09050', ['', 'b']),
  organist: C('Organist', 1.75, '#c0b0a0'),
  drummer: C('Timpanist', 1.78, '#a0a8b0'),
  extra: C('Stunt double', 1.8, '#80e0ff', ['', 'b']),
};

// Speakers. v: recorded voice, n: subtitle name, a: default actor id.
const S = (v, n, a) => ({ v, n, a });
export const VOICES = {
  ...Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, S(k, c.name, k)])),
  narrator: S('narrator', '', null),
  announcer: S('announcer', 'Loudspeaker', null),
  computer: S('computer', 'Computer', null),
  crowd: S('trooper', 'Everyone', null),
  all: S('barf', 'Everyone', null),
  gunner: S('trooper', 'Gunner', 'gunner'),
  corporal: S('rico', 'Corporal', 'corporal'),
  charlene: S('twin', 'Charlene', 'charlene'),
  marlene: S('twin', 'Marlene', 'marlene'),
  dinks: S('dink', 'Dinks', 'dink'),
  doll: S('yogurt', 'Yogurt doll', null),
  guard: S('trooper', 'Guard', 'guard'),
  guard2: S('trooper2', 'Guard', 'guard2'),
  driver: S('trooper', 'Driver', 'driver'),
  ape2: S('ape2', 'Ape', 'ape2'),
  kane: S('kane', 'Diner patron', 'kane'),
  duo: S('trooper', 'Guards', null),
  director: S('announcer', 'Director', null),
  both: S('starr', 'Lone Starr & Barf', 'starr'),
  pair: S('vespa', 'Vespa & Lone Starr', 'vespa'),
  gang: S('barf', 'Everyone', 'barf'),
  villains: S('skroob', 'All three', 'skroob'),
  twins: S('twin', 'Charlene & Marlene', 'charlene'),
  radar2: S('radar', 'Radar Tech', null),
  tech: S('rico', 'Technician', 'tech'),
  mila: S('trooper2', 'Guard', 'guard'),
  guard3: S('major', 'Guard', 'guard3'),
  trooper3: S('rico', 'Trooper', 'trooper3'),
  customer: S('patron', 'Customer', 'patron'),
};
for (const k of ['twin', 'officer', 'orderly', 'nurse', 'guest', 'guestf', 'crewman', 'bear', 'extra', 'organist', 'drummer']) delete VOICES[k];

// Feelings a line can carry.
export const MOODS = ['calm', 'dry', 'wry', 'jokey', 'warm', 'tender', 'joy', 'excite', 'triumph', 'smug', 'sly', 'pompous', 'menace', 'command', 'resolve',
  'annoy', 'anger', 'outrage', 'disgust', 'whine', 'panic', 'fear', 'nervous', 'plead', 'surprise', 'confuse', 'awe', 'curious', 'think', 'relief',
  'sad', 'weary', 'sleepy', 'pain', 'flirt', 'solemn', 'sneaky', 'manic', 'hope'];

// Body language. Loops hold until replaced; one-shots return to the loop.
export const LOOPS = ['idle', 'sit', 'drive', 'lie', 'sleep', 'faint', 'kneel', 'crouch', 'cower', 'guard', 'aim', 'cover', 'salute', 'attention', 'crossed', 'hips',
  'carry', 'carryHeavy', 'carryPerson', 'carried', 'push', 'pull', 'dance', 'jig', 'cheer', 'clap', 'panic', 'strain', 'float', 'dangle', 'climb', 'sneak', 'work',
  'type', 'think', 'fret', 'mourn', 'seethe', 'look', 'shiver', 'exhausted', 'tied', 'handsUp', 'beg', 'laughLoop', 'cry', 'ride', 'binoculars', 'phone', 'comb',
  'hold', 'castHold', 'shield', 'wounded', 'limp', 'stagger', 'crawl', 'hug', 'kiss', 'play', 'drums', 'organ', 'read', 'eat', 'choke', 'hop', 'flail', 'brace', 'tumble', 'swagger',
  'behind', 'pockets', 'clasp', 'lounge', 'march', 'sulk', 'ludicrous', 'sitGround', 'dogBeg'];
export const ACTS = ['nod', 'shake', 'shrug', 'wave', 'point', 'facepalm', 'doubletake', 'gasp', 'recoil', 'bow', 'saluteOnce', 'laugh', 'slap', 'punch', 'kick', 'shove',
  'hit', 'knock', 'fall', 'getup', 'jump', 'roll', 'dive', 'dodge', 'throw', 'catch', 'grab', 'reach', 'press', 'pullLever', 'pickup', 'give', 'drink', 'spit', 'yawn',
  'visor', 'groin', 'stomp', 'tantrum', 'spin', 'trip', 'bonk', 'highfive', 'handshake', 'cast', 'slash', 'slash2', 'slash3', 'thrust', 'parry', 'shoot', 'cheerOnce',
  'flex', 'curtsy', 'sniff', 'howl', 'scratch', 'pinch', 'spray', 'land', 'wake', 'smooch', 'toss', 'wipe', 'taunt', 'twirl', 'bump', 'startle',
  'beckon', 'present', 'dismiss', 'fistpump', 'shush', 'lick', 'dizzy', 'holdNose'];

// Things held in a hand.
export const HELD = ['blaster', 'rifle', 'saber', 'saberGold', 'mug', 'phone', 'mic', 'binoculars', 'bullhorn', 'remote', 'clipboard', 'book', 'photo', 'suitcase',
  'parasol', 'icecream', 'bone', 'can', 'aircan', 'medallion', 'ring', 'cookie', 'comb', 'minicomb', 'flamer', 'doll', 'doll2', 'keycard', 'glove', 'shaving', 'mirror',
  'cigar', 'cane', 'hat', 'bouquet', 'tray', 'notepad', 'ladle', 'wrench', 'jam', 'hairdryer', 'torch', 'lantern', 'flowers', 'scanner', 'pizza', 'popcorn', 'clapper', 'boom', 'glass', 'tissue', 'map', 'raygun'];

// One-shot effects and continuous emitters.
export const FX = ['sparks', 'zap', 'zapGold', 'muzzle', 'impact', 'scorch', 'explode', 'bigExplode', 'smoke', 'dust', 'steam', 'puff', 'splash', 'splat', 'spit', 'foam',
  'confetti', 'glitter', 'poof', 'beamIn', 'beamOut', 'stars', 'bonk', 'hearts', 'sweat', 'zzz', 'notes', 'debris', 'glass', 'flash', 'shockwave', 'sand', 'snow', 'cash',
  'warpOut', 'warpIn', 'laser', 'fizzle', 'clang', 'appear', 'papers', 'feathers', 'crumbs', 'oil', 'tears', 'stink', 'alarm'];
export const EMITTERS = ['fire', 'smoke', 'steam', 'sparks', 'embers', 'glitter', 'engine', 'engineBlue', 'thrust', 'tractor', 'schwartz', 'schwartzGold', 'shield', 'vortex',
  'blow', 'flamer', 'alarmLight', 'siren', 'drip', 'sandBlow', 'fountain', 'searchlight', 'holo', 'stink', 'flies', 'warp', 'plaid', 'trail', 'candle', 'electric', 'aura', 'spot', 'rain', 'snowfall', 'motes', 'petals', 'confettiFall', 'speed'];

export const MUSIC = ['none', 'theme', 'villain', 'royal', 'wedding', 'cruise', 'funk', 'mob', 'chase', 'heroic', 'desert', 'romance', 'dinks', 'mystery', 'temple', 'sneak',
  'action', 'maid', 'duel', 'escape', 'triumph', 'diner', 'ragtime', 'sad', 'tension', 'shop', 'circus'];
export const AMBIENCE = ['none', 'space', 'bridge', 'chapel', 'palace', 'rv', 'car', 'office', 'control', 'desert', 'night', 'temple', 'city', 'prison', 'alarm', 'canal', 'diner', 'beach', 'crowd'];
export const SFX = ['click', 'select', 'back', 'step', 'door', 'doorSlam', 'hiss', 'beep', 'bleeps', 'sweeps', 'creeps', 'button', 'lever', 'switch', 'keypad', 'deny', 'accept',
  'phone', 'dial', 'static', 'tvOn', 'tvOff', 'intercom', 'laser', 'laserBig', 'ricochet', 'zap', 'saberOn', 'saberOff', 'clash', 'hum', 'explode', 'bigExplode', 'rumble',
  'whoosh', 'flyby', 'engine', 'ignite', 'sputter', 'warp', 'ludicrous', 'brake', 'crash', 'thud', 'bonk', 'clang', 'boing', 'squeak', 'pop', 'splat', 'glass', 'spit', 'slurp',
  'gulp', 'crunch', 'pour', 'spray', 'can', 'sniff', 'gasp', 'cheer', 'applause', 'laugh', 'aww', 'boo', 'drumroll', 'timpani', 'sting', 'sadTrombone', 'rimshot', 'scratch',
  'wahwah', 'slideUp', 'slideDown', 'bark', 'howl', 'whimper', 'growl', 'kiss', 'slap', 'punch', 'rip', 'zip', 'flush', 'knock', 'lock', 'unlock', 'keys', 'coins', 'kaching',
  'alarm', 'siren', 'klaxon', 'tick', 'teleport', 'magic', 'shimmer', 'fizzle', 'vacuum', 'blow', 'wind', 'fire', 'flamer', 'steam', 'gears', 'transform', 'servo', 'vhs',
  'rewind', 'clapper', 'camera', 'organ', 'organStop', 'bell', 'chime', 'snore', 'yawn', 'munch', 'typewriter', 'paper', 'thump', 'creak', 'sandstep', 'splash',
  'neigh', 'gallop', 'roar', 'sizzle', 'dishes', 'elevator', 'honk', 'skid', 'pickup', 'perfect', 'good', 'miss', 'heartbeat', 'tractor', 'powerDown', 'powerUp', 'cork', 'gong'];

// Vehicles and large shared models from the fleet.
export const MODELS = ['spaceball1', 'megamaid', 'maidHead', 'eagle5', 'mercedes', 'cruiser', 'pod', 'fighter', 'druidia', 'spaceballWorld', 'vega', 'comb', 'luggage', 'trunk', 'cart', 'statue', 'horse', 'merch'];

// Looks (lighting and grade presets) every set may name.
export const LOOKS = ['space', 'spaceWarm', 'bridge', 'bridgeRed', 'rv', 'car', 'chapel', 'palace', 'day', 'golden', 'desert', 'desertHarsh', 'dusk', 'night', 'temple', 'lair', 'office', 'control', 'city', 'prison', 'alarm', 'canal', 'diner', 'beach', 'studio'];

// State channels on actors (actor.st), read by the cast and anim runtimes. Numbers ease with actor.tween().
//   visor 0 down .. 1 up (helmet, gunner)      backwards 1 head on backwards (skroob)   wag 0..1 tail (barf)
//   flat 1 flattened foot (barf)               singed 1 scorched hair (vespa)          sleep 1 sleep-mode lamp, alarm 1 siren lamp, scan 1 (dot)
//   hatless 1 helmet or hat off                tongue 1 tongue out                     glow 0..1 ring or body glow
//   blade 0..1 length of a held Schwartz blade squash 0..1 comic squash                carry 1 arms full
export const STATE = ['visor', 'backwards', 'wag', 'flat', 'singed', 'sleep', 'alarm', 'scan', 'hatless', 'tongue', 'glow', 'blade', 'squash', 'ears'];
// Body effects (actor.fx): holo, flash, dissolve 0..1, ghost, gold, soot, tint.
export const BODY_FX = ['holo', 'flash', 'dissolve', 'ghost', 'gold', 'soot', 'frozen'];
