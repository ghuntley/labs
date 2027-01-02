// Written by tests/trainspotting/audio/manifest.py.
// Loops (assets/music/<name>.mp3, assets/sfx/amb-<name>.mp3) start at 0.5 s and run for this many seconds.
export const TRACKS = {
  title: 46.45161, chase: 43.07692, swagger: 36.92308, drift: 41.14286, comic: 33.10345, tense: 38.4,
  club: 48.0, sneaky: 40.0, wistful: 43.63637, spree: 34.28571, grief: 40.0, dread: 40.0,
  fever: 43.63637, gameshow: 43.63637, numb: 37.89474, boom: 45.0, rave: 42.35295, elegy: 49.65517,
  heist: 38.4, escape: 55.65218,
};
export const TEMPO = {
  title: 124, chase: 156, swagger: 104, drift: 70, comic: 116, tense: 100, club: 120, sneaky: 96, wistful: 66, spree: 112,
  grief: 60, dread: 72, fever: 132, gameshow: 132, numb: 76, boom: 128, rave: 136, elegy: 58, heist: 100, escape: 138,
};
// Gain of the extra layer in assets/music/<name>-hi.mp3, brought in at high intensity.
export const LAYERS = {
  chase: 0.3842, swagger: 0.3457, comic: 0.4089, tense: 0.7205, club: 0.3586, sneaky: 0.5053,
  spree: 0.4574, fever: 0.2611, boom: 0.451, rave: 0.8476, heist: 0.3618, escape: 0.319,
};
export const LOOPS = {
  room: 24.0, flat: 24.0, pub: 24.0, crowd: 24.0, club: 24.0, street: 24.0, traffic: 24.0, night: 24.0, park: 24.0, moor: 24.0,
  wind: 24.0, rain: 24.0, train: 24.0, coach: 24.0, hospital: 24.0, office: 24.0, underwater: 24.0, drone: 24.0,
};
// Effects in assets/sfx/<name>.mp3, and where each variant sits in its file: [start, length].
export const SAMPLES = ["ui", "back", "next", "deny", "tick", "count", "good", "bad", "perfect", "goal", "fail", "done", "pickup", "coin", "cash", "step", "stepout", "stepsneak", "stepwet", "land", "jump", "vault", "skid", "bump", "whoosh", "punch", "slap", "thud", "fall", "grab", "shove", "whistle", "kick", "bounce", "net", "post", "cheer", "groan", "cue", "clack", "pot", "rip", "glass", "smash", "clink", "pour", "gulp", "splash", "bubbles", "flush", "chain", "drip", "door", "slam", "knock", "lock", "bolt", "buzzer", "creak", "zip", "keys", "drawer", "paper", "page", "switch", "phone", "ring", "dial", "hangup", "shutter", "freeze", "sting", "heartbeat", "breath", "gasp", "snore", "cough", "laugh", "applause", "murmur", "horn", "brakes", "engine", "siren", "alarm", "trainpass", "traindoor", "bus", "click", "pellet", "bark", "meow", "weights", "vcr", "static", "fanfare", "buzzerwrong", "ding", "chips", "crunch", "squelch", "rattle", "cards", "shuffle", "till", "stamp", "stepgrass", "stephard", "stepsoft"];
export const CUTS = {
  ui: [[0.091,0.072]], back: [[0.091,0.135]], next: [[0.091,0.085]],
  deny: [[0.091,0.21]], tick: [[0.091,0.04]], count: [[0.091,0.035]],
  good: [[0.091,0.59]], bad: [[0.091,0.5]], perfect: [[0.091,1.1]],
  goal: [[0.091,2.4]], fail: [[0.091,1.83]], done: [[0.091,2.96]],
  pickup: [[0.091,0.35]], coin: [[0.091,0.8],[1.011,0.8],[1.931,0.291]], cash: [[0.091,1.0],[1.211,1.0]],
  step: [[0.091,0.2],[0.411,0.185],[0.715,0.32],[1.155,0.224],[1.5,0.224]], stepout: [[0.091,0.165],[0.376,0.215],[0.71,0.254],[1.085,0.155],[1.359,0.224]], stepsneak: [[0.091,0.33],[0.541,0.33],[0.991,0.33]],
  stepwet: [[0.091,0.45],[0.661,0.45],[1.231,0.45],[1.801,0.45]], land: [[0.091,0.308],[0.519,0.404],[1.043,0.464]], jump: [[0.091,0.35],[0.561,0.35]],
  vault: [[0.091,0.72],[0.931,0.72]], skid: [[0.091,0.489],[0.7,0.6]], bump: [[0.091,0.697],[0.908,0.8],[1.828,0.599]],
  whoosh: [[0.091,0.277],[0.488,0.334],[0.942,0.6]], punch: [[0.091,0.45],[0.661,0.51],[1.291,0.52]], slap: [[0.091,0.312],[0.523,0.314],[0.957,0.135]],
  thud: [[0.091,0.605],[0.816,0.605],[1.541,0.668]], fall: [[0.091,1.247],[1.458,0.334],[1.912,0.833]], grab: [[0.091,0.453],[0.664,0.479],[1.262,0.5]],
  shove: [[0.091,0.45],[0.661,0.42]], whistle: [[0.091,0.504],[0.715,1.1]], kick: [[0.091,0.434],[0.645,0.319],[1.084,0.3]],
  bounce: [[0.091,0.234],[0.445,0.205],[0.77,0.234]], net: [[0.091,0.591]], post: [[0.091,1.5],[1.711,1.5]],
  cheer: [[0.091,3.2],[3.411,3.2],[6.731,3.2]], groan: [[0.091,1.997],[2.208,1.956]], cue: [[0.091,0.3],[0.511,0.3],[0.931,0.3]],
  clack: [[0.091,0.15],[0.361,0.25],[0.731,0.25]], pot: [[0.091,0.703],[0.914,0.9]], rip: [[0.091,0.454],[0.665,0.768]],
  glass: [[0.091,0.554],[0.765,0.853],[1.738,0.579]], smash: [[0.091,0.53],[0.741,1.82],[2.681,1.17]], clink: [[0.091,0.763],[0.974,0.8],[1.894,0.8]],
  pour: [[0.091,2.2],[2.411,2.2]], gulp: [[0.091,0.8],[1.011,0.568],[1.699,0.672]], splash: [[0.091,1.6],[1.811,1.6],[3.531,1.442]],
  bubbles: [[0.091,1.6],[1.811,1.596],[3.527,1.6]], flush: [[0.091,5.0]], chain: [[0.091,1.0],[1.211,1.0]],
  drip: [[0.091,0.46],[0.671,0.38],[1.171,0.37]], door: [[0.091,0.898],[1.109,1.426]], slam: [[0.091,0.678],[0.889,1.063]],
  knock: [[0.091,1.4],[1.611,1.084],[2.815,0.591]], lock: [[0.091,0.444],[0.655,0.551]], bolt: [[0.091,1.043],[1.254,1.142]],
  buzzer: [[0.091,1.3]], creak: [[0.091,0.768],[0.979,0.524],[1.623,1.1]], zip: [[0.091,0.818],[1.029,0.888]],
  keys: [[0.091,1.0],[1.211,1.0]], drawer: [[0.091,1.1],[1.311,0.712],[2.143,0.844]], paper: [[0.091,0.916],[1.127,0.943],[2.19,1.0]],
  page: [[0.091,0.582],[0.793,0.665],[1.578,0.8]], switch: [[0.091,0.13],[0.341,0.06],[0.521,0.13]], phone: [[0.091,2.4],[2.611,2.4]],
  ring: [[0.091,1.8]], dial: [[0.091,2.2]], hangup: [[0.091,0.614]],
  shutter: [[0.091,0.205],[0.416,0.21]], freeze: [[0.091,1.0]], sting: [[0.091,2.2]],
  heartbeat: [[0.091,0.49]], breath: [[0.091,1.8],[2.011,1.8]], gasp: [[0.091,0.503],[0.714,0.563],[1.398,0.7]],
  snore: [[0.091,2.6],[2.811,2.6]], cough: [[0.091,0.893],[1.104,0.788],[2.012,0.534]], laugh: [[0.091,2.564],[2.775,1.901]],
  applause: [[0.091,3.4],[3.611,3.4]], murmur: [[0.091,2.8],[3.011,2.8]], horn: [[0.091,0.385],[0.596,0.949]],
  brakes: [[0.091,1.641]], engine: [[0.091,2.447],[2.658,2.437]], siren: [[0.091,4.0]],
  alarm: [[0.091,3.0]], trainpass: [[0.091,6.0]], traindoor: [[0.091,2.2]],
  bus: [[0.091,4.5]], click: [[0.091,0.16],[0.371,0.167]], pellet: [[0.091,0.229],[0.44,0.514]],
  bark: [[0.091,0.529],[0.74,1.0]], meow: [[0.091,0.604],[0.815,0.479]], weights: [[0.091,0.629],[0.84,1.192]],
  vcr: [[0.091,2.4]], static: [[0.091,0.9],[1.111,0.9]], fanfare: [[0.091,2.73]],
  buzzerwrong: [[0.091,0.75]], ding: [[0.091,1.6]], chips: [[0.091,1.4],[1.611,1.397]],
  crunch: [[0.091,0.289],[0.5,0.425],[1.045,0.399]], squelch: [[0.091,0.389],[0.6,0.8]], rattle: [[0.091,1.1],[1.311,1.1]],
  cards: [[0.091,0.249],[0.46,0.278],[0.859,0.229]], shuffle: [[0.091,0.673],[0.884,1.6]], till: [[0.091,1.866]],
  stamp: [[0.091,0.424],[0.635,0.5],[1.255,0.434]], stepgrass: [[0.091,0.289],[0.5,0.334],[0.955,0.38],[1.455,0.38]], stephard: [[0.091,0.229],[0.44,0.3],[0.86,0.3],[1.28,0.279]],
  stepsoft: [[0.091,0.3],[0.511,0.274],[0.905,0.3],[1.325,0.2]],
};
