import { VOCAB } from './vocab.js';

// Names of the music, ambience and sounds every scene may call on. js/sound/ provides each.
export const MUSIC = {
  theme: 'laid-back seventies soft rock with a lazy groove; the main theme',
  western: 'gentle cowboy harmony, acoustic guitar and hummed voices; the open range',
  lounge: 'bowling alley jukebox: easy funk-pop',
  swagger: 'flamenco-tinged strut for a showboating bowler',
  manor: 'solemn, overblown operatic lament',
  pomp: 'stiff, self-important chamber piece',
  noir: 'smoky late-night detective jazz',
  dream: 'floating, wistful folk-pop for flying over the city',
  tension: 'ticking, nervous pulse',
  caper: 'clumsy heist funk',
  techno: 'deadpan German-style synth pop',
  avant: 'sparse, odd art-gallery ambience',
  road: 'driving swamp rock for the car stereo',
  latin: 'hot Latin rock percussion',
  exotica: 'sleazy sixties bachelor-pad lounge',
  psych: 'swirling psychedelic rock for the big dream number (see TEMPO)',
  brawl: 'rowdy, driving rock for a scuffle',
  sorrow: 'slow, aching country lament',
  recital: 'earnest, awkward modern-dance accompaniment',
  mellow: 'warm, unhurried closing groove',
  sneak: 'sneaky pizzicato tiptoeing',
  chase: 'frantic, comic pursuit',
  heist: 'cool sixties spy jazz',
  credits: 'swaggering, joyful end-credits rock and roll',
  easy: 'bland, sunny soft rock of the kind heard in a taxi',
};
// Beats per minute of tracks that gameplay keeps time with.
export const TEMPO = { psych: 112, swagger: 104, techno: 120, lounge: 100, recital: 80, theme: 92 };
export const AMBIENCE = ['room', 'hall', 'alley', 'bar', 'diner', 'store', 'city', 'suburb', 'night', 'wind', 'desert', 'sea', 'pool', 'fire', 'car', 'freeway', 'party', 'drone', 'void', 'none', 'office', 'theater', 'gallery', 'bath', 'street', 'crowd', 'club', 'underwater'];
export const LOOPS = ['engine', 'roll', 'pour', 'wind', 'scrub', 'motor', 'breath', 'projector', 'siren', 'crowd', 'static', 'hum', 'fire', 'waves', 'rain', 'whale', 'compressor', 'chopper', 'traffic', 'fan', 'bubbles', 'murmur', 'bike'];
export const SFX = ['ui', 'back', 'tick', 'deny', 'use', 'find', 'take', 'goal', 'hit', 'perfect', 'miss', 'good', 'bad', 'done', 'fail', 'warn', 'jab', 'aid', 'count', 'whoosh', 'scrub', 'step',
  'bowlrelease', 'pin', 'pins', 'strike', 'gutter', 'ballreturn', 'sweep', 'buzzer',
  'knock', 'door', 'slam', 'doorbell', 'phone', 'cellphone', 'beeper', 'beep', 'hangup', 'dial', 'switch', 'click', 'register', 'typewriter', 'camera',
  'paper', 'pen', 'zipper', 'cloth', 'glass', 'clink', 'ice', 'pour', 'gulp', 'sip', 'cork', 'can',
  'thud', 'punch', 'slap', 'bump', 'crash', 'smash', 'crunch', 'clank', 'clang', 'boom', 'splash', 'splashbig', 'flush', 'bubbles', 'drip', 'sizzle', 'match', 'snip',
  'horn', 'brake', 'engine', 'ignition', 'sputter', 'cardoor', 'siren', 'passby',
  'bark', 'squeal', 'gasp', 'cheer', 'groan', 'applause', 'laugh', 'murmur',
  'sting', 'reveal', 'dream', 'sparkle', 'boing', 'wahwah', 'rimshot', 'heartbeat', 'gong', 'cock', 'bang', 'fire', 'thunder', 'creak', 'rattle', 'hammer',
  'keys', 'cash', 'whack', 'bonk', 'splat', 'gurgle', 'cough', 'sneeze', 'whistle', 'scream', 'boo', 'ooh',
  'tape', 'scratch', 'chime', 'bell', 'skid', 'fireworks', 'chopper', 'lighter', 'fizz', 'crinkle', 'rip', 'gunshot', 'burstfire', 'dun', 'tada', 'munch', 'yawn'];

SFX.push(...VOCAB.sfx);
