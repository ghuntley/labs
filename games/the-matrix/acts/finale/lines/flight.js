// The final call. Spoken lines for chapter 'flight'.
const L = (who, text, emo, int, dir, x = {}) => ({ who, text, emo, int, dir, ...x });
const V = { vo: true }, R = { vo: true, radio: true };
export default {
  'call.1': L('neo', 'I know you\'re listening. I can sense you now.', 'calm', 0.6, 'Unhurried, assured, speaking to the machines themselves.', V),
  'call.2': L('neo', 'And I know you\'re scared. Scared of us. Scared that things are about to change.', 'determined', 0.6, 'Even and knowing, no gloating.', V),
  'call.3': L('neo', 'I can\'t see what comes next. I\'m not calling to predict the ending.', 'calm', 0.5, 'Candid, reflective.', V),
  'call.4': L('neo', 'I\'m calling to tell you how it starts.', 'determined', 0.7, 'A quiet turn; let it land.', V),
  'call.5': L('neo', 'When I put this receiver down, I\'ll open their eyes to everything you\'ve hidden from them.', 'determined', 0.7, 'Building steadily.', V),
  'call.6': L('neo', 'A world you don\'t own. No cages, no limits, no lines drawn to keep them in.', 'triumphant', 0.7, 'Rising conviction, still controlled.', V),
  'call.7': L('neo', 'A world where anything can happen.', 'awed', 0.7, 'Warm wonder, almost smiling.', V),
  'call.8': L('neo', 'What happens after that... that choice is yours.', 'calm', 0.6, 'A pause in the middle, then finality.', V),
  'call.9': L('neo', 'After that, it\'s up to all of us.', 'warm', 0.6, 'Open and hopeful, an invitation.'),
  'call.10': L('neo', 'After that, try to keep up.', 'amused', 0.6, 'A dry half-smile before hanging up.'),

  'street.1': L('woman', 'Did you see that? He just... flew!', 'awed', 0.9, 'A pedestrian staring upward in disbelief.', { vo: true }),
  'street.2': L('man', 'Look up! Everybody, look up!', 'surprised', 0.9, 'Shouting to the crowd.', { vo: true }),
  'sky.1': L('tank', 'Neo, are you seeing what I\'m seeing? The whole grid is lighting up!', 'triumphant', 0.8, 'Giddy delight over the radio.', R),
  'sky.2': L('trinity', 'Show them, Neo.', 'warm', 0.6, 'Proud and tender.', R),
  'sky.3': L('morpheus', 'The prophecy was only the beginning.', 'reverent', 0.7, 'Deep and expansive.', R),
  'sky.4': L('neo', 'Let\'s see how high this goes.', 'amused', 0.6, 'Joyful, to himself, wind rushing past.'),
};
