// How each sound behaves in the mix. Levels are baked into the recordings; this is behaviour.
// ui: interface bus, no reverb, plays while paused.  fixed: never varied.  big: ducks the music.
// far: carries further.  streak: climbs a scale when repeated.  tonal: tuned to the score's key.
// ends: cuts off a held sung note.  max: copies at once.  gap: seconds before it may sound again.  pri: kept when voices run out.
const S = {};
const set = (names, o) => { for (const n of names.split(/\s+/)) S[n] = { ...S[n], ...o }; };

set('ui_move ui_ok ui_back ui_no page_turn goal checkpoint win fail prompt prompt_hit prompt_miss pickup secret chime', { ui: 1, fixed: 1, pri: 3, max: 3 });
set('sting_comic sting_shock sting_sad sting_win heartbeat', { ui: 1, fixed: 1, pri: 3, big: 1, max: 1, gap: 0.3 });
set('pickup coins chime', { streak: 1, tonal: 1, max: 4 });
set('prompt_hit magic_chime twinkle goal checkpoint', { tonal: 1 });
set('win fail secret checkpoint', { big: 1, max: 1 });
set('step step_run step_heavy step_tiny step_giant hoof armor', { pri: 0, max: 5, gap: 0.05, near: 0.6 });
set('step_giant', { near: 3, pri: 1, gap: 0.2 });
set('punch slap smack bonk clang thud whoosh whoosh_big cloth land jump', { pri: 2, max: 4 });
set('crash_body body_fall land_heavy wood_break glass_break stone_break door_slam door_burst splash_big', { pri: 2, max: 3 });
set('roar dragon_roar fire_breath thunder explosion_small transform rumble', { big: 1, far: 2.5, pri: 3, max: 2, gap: 0.25 });
set('dragon_growl dragon_purr dragon_whimper wings roar_small bray crumble boulder_roll bell gong trumpet', { far: 1.8, pri: 2, max: 2, gap: 0.2 });
set('gasp_crowd laugh_crowd cheer boo aww applause', { far: 3, pri: 2, max: 2, gap: 0.6, jitter: 0.5 });
set('bell gong trumpet drum cymbal magic_chime magic_swirl transform twinkle', { jitter: 0.3 });
set('drum', { max: 6, fixed: 1 });
set('drip bubble croak cricket buzz bird_song', { pri: 0, max: 3, gap: 0.1 });
set('snore', { max: 2, gap: 1 });
set('bird_pop', { ends: 1, big: 1, pri: 3 });

export const DEFAULT = { pri: 1, max: 3, gap: 0 };
export const behaviour = n => S[n] || DEFAULT;
export const ALIAS = { door_creak: 'creak', land_hard: 'land_heavy', hit: 'punch', coin: 'coins', footstep: 'step', cheer_crowd: 'cheer', crowd_cheer: 'cheer', fire: 'ignite', magic: 'magic_chime' };

// Stand-ins when a long sound marks each beat of a rhythm game: [sound, gain, rate]
export const BEAT = { bell: ['chime', 0.8, 1], gong: ['drum', 1, 0.8], cymbal: ['drum', 1, 1.3], trumpet: ['chime', 0.8, 0.5] };

// Major pentatonic steps for streaks.
export const STREAK = [0, 2, 4, 7, 9, 12, 14, 16];
// Semitones that move a sound written in C onto the key of the cue, the short way round.
export const toKey = k => (k === undefined ? 0 : ((k + 6) % 12) - 6);

// Incidental one-shots scattered over an ambience: [sound, mean seconds between, gain]
export const SPRINKLE = {
  swamp_day: [['croak', 7, 0.35], ['bubble', 9, 0.3], ['bird_song', 16, 0.2]],
  swamp_night: [['croak', 5, 0.4], ['cricket', 8, 0.3], ['bubble', 12, 0.25]],
  forest_day: [['bird_song', 11, 0.3]],
  forest_night: [['cricket', 7, 0.3], ['creak', 25, 0.2]],
  meadow: [['bird_song', 12, 0.25]],
  cottage: [['creak', 22, 0.25]],
  dungeon: [['drip', 6, 0.4], ['chain_rattle', 28, 0.2]],
  keep: [['drip', 9, 0.35], ['crumble', 30, 0.2], ['chain_rattle', 35, 0.2]],
  windmill: [['creak', 9, 0.35]],
  lava: [['bubble', 5, 0.4], ['rumble', 30, 0.3]],
  volcano: [['rumble', 24, 0.35]],
  crowd_arena: [['cheer', 18, 0.25]],
  party: [['cheer', 14, 0.25], ['laugh_crowd', 17, 0.2]],
  magic: [['twinkle', 7, 0.3]],
  campfire: [['cricket', 9, 0.25]],
  village: [['creak', 30, 0.2]],
};
