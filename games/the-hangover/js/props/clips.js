// Measured creature clip lengths, keyed 'tiger.roar': { sec, loop, hold, upper, hit }. Pure data.
// hit = seconds into the clip when contact happens.
const L = sec => ({ sec, loop: true, hold: false, upper: false, hit: null });
const A = (sec, hit = null, o = {}) => ({ sec, loop: false, hold: false, upper: false, hit, ...o });

export const CREATURE_CLIPS = {
  'tiger.idle': L(6), 'tiger.walk': L(0.65), 'tiger.run': L(0.53), 'tiger.stalk': L(0.45),
  'tiger.sit': L(6), 'tiger.lie': L(6), 'tiger.sleep': L(4.8), 'tiger.eat': L(1.6), 'tiger.groom': L(6),
  'tiger.wake': A(3.2), 'tiger.roar': A(2.2, 0.3), 'tiger.swipe': A(1.0, 0.38), 'tiger.pounce': A(1.6, 0.95),

  'chicken.idle': L(4), 'chicken.walk': L(0.33), 'chicken.run': L(0.28), 'chicken.peck': L(1.2), 'chicken.flap': A(1.4, 0.3),

  'baby.idle': L(5), 'baby.happy': L(1.6), 'baby.sleep': L(4), 'baby.fuss': L(1.4), 'baby.carried': L(5), 'baby.wave': L(1.2), 'baby.clap': L(0.8),
};

// Human clip names that set pieces may ask of a creature, and the creature clip each one plays.
export const CREATURE_ALIAS = {
  tiger: { walk_tired: 'walk', sneak: 'stalk', crouch: 'stalk', brawl_idle: 'stalk', threaten: 'stalk', jog: 'run', lie_front: 'lie', lie_couch: 'lie', down: 'sleep', sit_floor: 'sit', get_up: 'wake', swing: 'swipe', swing_wild: 'swipe', punch: 'swipe', haymaker: 'swipe', grab: 'swipe', shove: 'swipe', tackle: 'pounce', yell: 'roar', run_panic: 'run', get_up_front: 'wake', cower: 'stalk', kneel: 'lie' },
  chicken: { jog: 'run', run_panic: 'run', sneak: 'walk', walk_tired: 'walk', cheer: 'flap', panic: 'flap', startle: 'flap', jump_joy: 'flap', recoil: 'flap', eat: 'peck', search: 'peck' },
  baby: { sit: 'idle', sit_floor: 'idle', sit_ride: 'idle', lie: 'sleep', laugh: 'happy', laugh_loop: 'happy', cheer: 'happy', sit_cheer: 'happy', dance: 'happy', cry: 'fuss', groan: 'fuss', beckon: 'wave', high_five: 'wave' },
};
for (const k in CREATURE_ALIAS) for (const a in CREATURE_ALIAS[k]) CREATURE_CLIPS[`${k}.${a}`] ||= CREATURE_CLIPS[`${k}.${CREATURE_ALIAS[k][a]}`];
