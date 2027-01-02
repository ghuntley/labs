// Levels, timing and acoustics for the audio runtime.
export const MIX = {
  voiceGain: 1.25, musicGain: 0.7, effectsGain: 0.75, ambGain: 1.0, loopGain: 0.7,
  duckMusic: 0.42, duckSong: 0.75, duckEffects: 0.72, duckAmb: 0.7, duckInSec: 0.08, duckOutSec: 0.5,
  musicFadeSec: 1.6, ambFadeSec: 1.4, energySec: 0.8, pauseMusic: 0.45,
  lateShotSec: 0.35,          // drop an effect whose clip arrives later than this
  sameShotGapSec: 0.045, maxShots: 24,
  nearM: 4, farM: 45, carFarM: 90, panWidth: 0.75,
  stepStrideM: 0.75, runStrideM: 1.35, stepVol: 0.8, otherStepVol: 0.4, stepRangeM: 14,
  engineVol: 1.3, trafficVol: 0.6, sirenVol: 0.6, windVol: 0.5, maxEngines: 3,
  cacheSec: 90, cacheSecPhone: 45,   // decoded effects kept in memory
  voiceCache: 10, musicCache: 3, musicCachePhone: 1,
};

// Sounds that sit outside the world: no position, no reverb, no ducking.
export const FLAT = new Set('knack cheer ui_move ui_ok ui_back ui_no goal clue found photo swap checkpoint win fail tick good perfect miss sting_reveal sting_comic sting_dread heartbeat whoosh_cut riser boom phone_ring dial hangup voicemail'.split(' '));
// Sounds that should vary in pitch a little each time.
export const LOOSE = /^(step|cloth|body_fall|whoosh|punch|slap|bonk|thud|shove|grab|oof|door|knock|keys|paper|cash|glass|gulp|crunch|rummage|bump|car_door|chips|card|dice|chicken|baby|tiger_growl|splash|bat_hit|crowbar)/;
// Cues that back a sung line.
export const SONGS = new Set(['ballad', 'lullaby', 'chant']);
export const STEP = { hard: 'step_hard', wood: 'step_wood', carpet: 'step_carpet', tile: 'step_tile', dirt: 'step_dirt', grass: 'step_grass', metal: 'step_metal', water: 'step_water' };

// Acoustics: [decay seconds, wetness, brightness Hz]
export const ROOMS = {
  open: [0.5, 0.04, 3000], street: [1.1, 0.08, 2500], room: [0.45, 0.12, 3500], soft: [0.35, 0.08, 2500], hall: [1.8, 0.2, 4000],
  big: [1.3, 0.14, 3500], tile: [1.0, 0.2, 6000], box: [0.25, 0.14, 4000], car: [0.12, 0.05, 2000],
};
const BY_AMB = {
  lobby: 'hall', chapel: 'hall', casino: 'big', mansion: 'big', school: 'tile', hospital: 'tile', station: 'tile', corridor: 'soft', villa: 'room',
  apartment: 'soft', interior: 'room', elevator: 'box', car: 'car', reception: 'room', strip_day: 'street', strip_night: 'street', pool: 'street', impound: 'street',
};
export function roomFor(def) {
  if (!def) return 'open';
  if (ROOMS[def.acoustics]) return def.acoustics;
  if (BY_AMB[def.amb]) return BY_AMB[def.amb];
  if (def.indoor) return def.ground === 'tile' ? 'tile' : def.ground === 'carpet' ? 'soft' : 'room';
  return 'open';
}

// Occasional sounds scattered over a bed: [name, min gap, max gap, volume, rate]
export const SCATTER = {
  casino: [['slot_spin', 5, 12, 0.12, 1], ['chips_clack', 3, 8, 0.15, 1], ['jackpot', 18, 40, 0.08, 1]],
  strip_day: [['horn', 9, 22, 0.08, 0.9], ['siren', 35, 70, 0.05, 1]],
  strip_night: [['horn', 8, 20, 0.08, 0.95], ['crowd_cheer', 14, 30, 0.08, 1], ['siren', 30, 60, 0.05, 1]],
  hospital: [['beep', 4, 9, 0.06, 0.7], ['phone_ring', 25, 50, 0.05, 1]],
  station: [['phone_ring', 12, 26, 0.06, 0.9], ['door_close', 10, 24, 0.12, 0.9]],
  lobby: [['elevator', 14, 30, 0.08, 1]],
  reception: [['glass_clink', 4, 10, 0.12, 1.1], ['crowd_laugh', 12, 26, 0.1, 1]],
  rooftop_night: [['siren', 25, 55, 0.04, 0.9]],
  pool: [['splash', 10, 24, 0.1, 1.1]],
  school: [['door_close', 10, 22, 0.12, 1]],
};

// Foley that follows body animation when the script adds none of its own: [sound, fraction of the clip, volume]
export const FOLEY = {
  knockdown: ['body_fall', 0.6, 0.6], knocked_out: ['body_fall', 0.6, 0.6], fall_front: ['body_fall', 0.65, 0.6], collapse: ['body_fall', 0.7, 0.5], tackled: ['body_fall', 0.6, 0.6], faint: ['body_fall', 0.7, 0.5],
  trip: ['thud', 0.5, 0.5], stumble: ['cloth', 0.2, 0.7], get_up: ['cloth', 0.2, 0.6], get_up_front: ['cloth', 0.2, 0.6], sit_down: ['cloth', 0.4, 0.5], stand_up: ['cloth', 0.3, 0.5],
  check_pockets: ['rummage', 0.1, 0.5], drink: ['gulp', 0.55, 0.5], shot: ['gulp', 0.6, 0.5], eat: ['crunch', 0.5, 0.5], toast: ['glass_clink', 0.45, 0.5],
  slam_table: ['thud', 0.4, 0.8], high_five: ['slap', 0.5, 0.5], knock: ['knock', 0.2, 0.7], photo: ['camera_shutter', 0.5, 0.6], enter_car: ['car_door', 0.85, 0.6], exit_car: ['car_door', 0.1, 0.6],
  dodge_l: ['whoosh', 0.1, 0.4], dodge_r: ['whoosh', 0.1, 0.4], duck: ['cloth', 0.1, 0.6], jump_joy: ['cloth', 0.2, 0.6], pickup: ['grab', 0.45, 0.5], take: ['grab', 0.4, 0.4],
  'tiger.roar': ['tiger_roar', 0.15, 0.9], 'tiger.swipe': ['tiger_growl', 0.1, 0.7], 'tiger.pounce': ['tiger_roar', 0.1, 0.8], 'tiger.eat': ['crunch', 0.4, 0.6],
  'chicken.flap': ['chicken', 0.1, 0.6], 'baby.happy': ['baby_laugh', 0.1, 0.6], 'baby.fuss': ['baby_fuss', 0.1, 0.5], 'baby.clap': ['baby_coo', 0.1, 0.6],
};
// Idle noises from creatures holding a pose: [sound, min gap, max gap, volume]
export const IDLE = {
  'tiger.sleep': ['tiger_snore', 5, 9, 0.5], 'tiger.stalk': ['tiger_growl', 4, 8, 0.5], 'tiger.idle': ['tiger_growl', 9, 18, 0.35],
  'chicken.idle': ['chicken', 7, 15, 0.35], 'chicken.walk': ['chicken', 6, 12, 0.35], 'chicken.peck': ['chicken', 7, 15, 0.3],
  'baby.carried': ['baby_coo', 14, 28, 0.4], 'baby.idle': ['baby_coo', 12, 24, 0.4], 'baby.happy': ['baby_laugh', 6, 12, 0.45], 'baby.fuss': ['baby_fuss', 4, 7, 0.45],
};

// Engine character per vehicle: [pitch, volume]
export const ENGINE = { classic: [1.05, 1], cruiser: [0.9, 1.05], suv: [0.85, 1], van: [0.85, 0.95], sedan: [1, 0.9], taxi: [0.95, 0.9], pickup: [0.8, 1.05], truck: [0.6, 1.3], limo: [0.85, 0.9], luxury: [0.95, 0.85], hybrid: [1.3, 0.6] };
