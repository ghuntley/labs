// Contextual teaching. `{action}` is replaced with the current device's button.
export const HINTS = {
  strike: { text: '{strike} Strike. Steer toward a foe to leap at them. Press once per blow to keep the rhythm.', done: 'hit', n: 4 },
  counter: { text: '{counter} Counter when blue spikes flash over a foe.', done: 'counter', n: 1 },
  evade: { text: '{evade} Evade red spiked warnings. They cannot be countered.', done: 'evade', n: 1 },
  heavy: { text: '{heavy} Heavy blow. Breaks guards and hurls foes through rock.', done: 'heavy', n: 1 },
  stun: { text: '{heavy} Stun a foe, then {strike} again and again for a beatdown.', done: 'heavy', n: 1 },
  beatdown: { text: 'Dazed! Keep pressing {strike} for a beatdown.', done: 'beatdown', n: 1 },
  vault: { text: 'Steer at a foe and press {evade} to vault over them.', done: 'vault', n: 1 },
  deflect: { text: '{counter} Counter incoming bolts to bat them back.', done: 'deflect', n: 1 },
  special: { text: '{special} Unleash a finisher once your combo is long enough.', done: 'finisher', n: 1 },
  fly: { text: '{rise} Take off. {sink} descends. Hold {evade} to boost.', done: 'takeoff', n: 1 },
  duel: { text: '{strike} closes any distance. {counter} counters, {evade} evades.', done: 'hit', n: 5 },
  boost: { text: 'Push forward with {move} to run them down.', done: 'boost', n: 1 },
  beam: { text: 'Tap {ki} for a bolt. Hold {ki} to fire a beam.', done: 'beamFire', n: 1 },
  charge: { text: 'Low on energy. Hold {charge} to recharge.', done: 'charge', n: 1 },
  transform: { text: 'Power full. Press {charge} to transform.', done: 'transform', n: 1 },
  finisher: { text: '{special} Finisher ready!', done: 'finisher', n: 1 },
  escape: { text: '{evade} Break free of a combo.', done: 'escape', n: 1 },
  armor: { text: 'Armoured. {heavy} breaks through.', done: 'heavy', n: 1 },
  approach: { text: 'Move closer with {move}, or fire with {ki}.', done: 'hit', n: 1 },
  brace: { text: '{counter} Brace for impact!', urgent: true },
  awaken: { text: '{charge} Awaken', urgent: true },
  clash: { text: 'Hold or mash {strike} to overpower!', urgent: true },
  parry: { text: '{counter} Parry just before a blow lands.', done: 'counter', n: 1 },
};

export const LESSON = { 1: 'Counter blue spiked warnings with {counter}.', 2: 'Red spiked warnings must be evaded with {evade}.', 3: 'Bat bolts back with {counter} or slip aside with {evade}.' };
