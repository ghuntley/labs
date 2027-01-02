// Mix levels, ambience recipes and automatic sounds. Pure data.
export const MIX = {
  voiceGain: 1.25, musicGain: 0.62, sfxGain: 0.9, ambGain: 1.5, barkGain: 0.8,
  duckMusic: 0.5, duckAmb: 0.6, duckInSec: 0.12, duckOutSec: 0.7,
  musicFadeSec: 1.6, ambFadeSec: 2, pauseMusic: 0.35,
  nearM: 7, farM: 55, panWidth: 0.7,
  maxVoices: 28, sameGapSec: 0.035, pitchJitter: 0.05,
  keepMusic: 3, keepBeds: 5, keepClips: 24,
  dipMusic: 0.7, dipSec: 0.35,
  stepRangeM: 16, stepGain: 0.55, otherStepGain: 0.3,
};

// ambience: { beds: [[bed, gain, rate?]], spots: [[effect, gain, rate?]], every: [min, max] seconds, verb 0..1 }
export const AMB = {
  room: { beds: [['room', 1]], verb: 0.12 },
  palace: { beds: [['room', 1.4, 0.8], ['audience', 0.12, 0.9]], spots: [['door_close', 0.15], ['clink', 0.12]], every: [9, 20], verb: 0.35 },
  ballroom: { beds: [['party', 0.8], ['room', 1, 0.8]], spots: [['clink', 0.2], ['laugh_crowd', 0.1]], every: [5, 12], verb: 0.3 },
  crowd: { beds: [['crowd', 1]], spots: [['cheer', 0.12]], every: [10, 20], verb: 0.05 },
  crowd_angry: { beds: [['angry', 1]], spots: [['boo', 0.25]], every: [5, 11], verb: 0.05 },
  audience: { beds: [['audience', 1]], spots: [['cough', 0.12], ['applause', 0.1]], every: [8, 18], verb: 0.2 },
  theatre: { beds: [['audience', 0.55], ['room', 1, 0.8]], spots: [['cough', 0.12], ['creak', 0.15]], every: [9, 20], verb: 0.3 },
  backstage: { beds: [['audience', 0.35], ['room', 1]], spots: [['rope', 0.25], ['creak', 0.25], ['hammer', 0.12], ['crank', 0.15]], every: [4, 10], verb: 0.2 },
  tavern: { beds: [['tavern', 1], ['fire', 0.35]], spots: [['clink', 0.3], ['laugh_crowd', 0.15], ['creak', 0.2]], every: [4, 10], verb: 0.15 },
  town: { beds: [['market', 0.9], ['garden', 0.4]], spots: [['bell', 0.1], ['neigh', 0.12], ['carriage', 0.2], ['tweet', 0.2]], every: [7, 16], verb: 0.08 },
  town_chaos: { beds: [['panic', 0.9]], spots: [['crash', 0.2], ['glass_break', 0.15], ['wood_break', 0.2], ['explosion', 0.12]], every: [3, 8], verb: 0.08 },
  night: { beds: [['night', 1]], spots: [['owl', 0.3], ['howl', 0.08]], every: [10, 22], verb: 0.08 },
  garden: { beds: [['garden', 1]], spots: [['tweet', 0.3]], every: [4, 10], verb: 0.04 },
  pond: { beds: [['stream', 0.8], ['garden', 0.5]], spots: [['ribbit', 0.2], ['splash', 0.12], ['tweet', 0.2]], every: [5, 12], verb: 0.05 },
  harbour: { beds: [['harbour', 1]], spots: [['gull', 0.3], ['bell', 0.1], ['creak', 0.2]], every: [5, 12], verb: 0.05 },
  sea: { beds: [['sea', 1], ['wind', 0.4]], spots: [['gull', 0.2]], every: [10, 22], verb: 0.03 },
  ship: { beds: [['ship', 1], ['sea', 0.5]], spots: [['creak', 0.3], ['rope', 0.25], ['gull', 0.15]], every: [4, 10], verb: 0.05 },
  storm: { beds: [['storm', 1], ['ship', 0.5]], spots: [['thunder', 0.5], ['wind_gust', 0.4], ['creak', 0.35]], every: [4, 10], verb: 0.05 },
  beach: { beds: [['beach', 1]], spots: [['gull', 0.25]], every: [7, 16], verb: 0.03 },
  forest: { beds: [['forest', 1]], spots: [['tweet', 0.3], ['creak_tree', 0.15]], every: [5, 12], verb: 0.1 },
  forest_night: { beds: [['forest_night', 1]], spots: [['owl', 0.35], ['creak_tree', 0.2], ['howl', 0.1]], every: [7, 16], verb: 0.12 },
  campfire: { beds: [['fire', 1], ['forest_night', 0.6]], spots: [['owl', 0.25]], every: [10, 20], verb: 0.08 },
  swamp: { beds: [['swamp', 0.9], ['forest', 0.4]], spots: [['ribbit', 0.3], ['bubble', 0.3], ['splash', 0.1]], every: [4, 10], verb: 0.06 },
  swamp_night: { beds: [['swamp', 0.8, 0.94], ['night', 0.7]], spots: [['ribbit', 0.3], ['owl', 0.25], ['bubble', 0.25]], every: [4, 10], verb: 0.08 },
  school: { beds: [['school', 0.9]], spots: [['door_close', 0.2], ['giggle', 0.12], ['bell', 0.08, 1.5]], every: [6, 14], verb: 0.25 },
  gym: { beds: [['gym', 1]], spots: [['cheer', 0.2], ['whistle', 0.1]], every: [6, 14], verb: 0.35 },
  dungeon: { beds: [['dungeon', 1]], spots: [['drip', 0.4], ['chain', 0.15], ['squeak', 0.12], ['gate', 0.1]], every: [3, 9], verb: 0.45 },
  cave: { beds: [['cave', 1]], spots: [['drip', 0.4], ['crumble', 0.1]], every: [3, 8], verb: 0.55 },
  wind: { beds: [['wind', 1]], spots: [['wind_gust', 0.3]], every: [6, 14], verb: 0.03 },
  construction: { beds: [['workshop', 0.7], ['crowd', 0.25]], spots: [['hammer', 0.35], ['saw', 0.3], ['crank', 0.2]], every: [3, 7], verb: 0.1 },
  nursery: { beds: [['room', 1], ['chimes', 0.5]], spots: [['baby_laugh', 0.2], ['squeaky', 0.12]], every: [6, 14], verb: 0.1 },
  dream: { beds: [['chimes', 1], ['wind', 0.4, 0.8]], spots: [['sparkle', 0.2], ['harp', 0.15]], every: [5, 11], verb: 0.6 },
};

export const STEPS = { stone: 'step_stone', wood: 'step_wood', grass: 'step_grass', dirt: 'step_dirt', mud: 'step_mud', sand: 'step_sand', water: 'step_water', metal: 'step_metal', carpet: 'step_carpet', glass: 'step_stone', leaves: 'step_leaves', flesh: 'step_carpet' };

// Sounds that must not be pitch-shifted at random.
export const TUNED = /^(ui_|note_|coin|pickup|prompt|chime|heal|secret|success|tada|fanfare|fail|objective|checkpoint|count|go$|harp|sting|dun|piano|sad_|tick|bell)/;
export const UI = /^(ui_|page$)/;
// Effects written on an open D that follow the key of the music.
export const IN_KEY = /^(note_|coin|pickup|prompt$|prompt_hit|chime|heal|objective|checkpoint|harp|count)/;
export const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
// Big sounds that push the music down for a moment.
export const BIG = /^(explosion|cannon|wall_crash|impact_cine|thunder|dragon_roar|roar|punch_heavy|fanfare|tada|gong)$/;
