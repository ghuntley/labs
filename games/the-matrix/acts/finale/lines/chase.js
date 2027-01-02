// Chase through streets and market. Spoken lines for chapter 'chase'.
const L = (who, text, emo, int, dir, x = {}) => ({ who, text, emo, int, dir, ...x });
const R = { radio: true, vo: true };
export default {
  // ship
  'lost.1': L('trinity', 'Where did he go?', 'anxious', 0.7, 'Leaning over Tank\'s shoulder.'),
  'lost.2': L('tank', 'I don\'t know. His signal dropped off my screen.', 'anxious', 0.7, 'Typing furiously, frustrated.'),
  'lost.3': L('morpheus', 'He\'s running. Find him, Tank.', 'commanding', 0.6, 'Calm authority under pressure.'),
  'alarm.1': L('tank', 'Oh, no. Proximity alarm!', 'panicked', 0.9, 'Jolted by the siren.'),
  'alarm.2': L('morpheus', 'Keep looking. I\'ll check the scope.', 'urgent', 0.7, 'Already moving toward the ladder.'),

  // cockpit
  'scope.1': L('morpheus', 'Sentinels.', 'cold', 0.7, 'One heavy word, grim recognition.'),
  'scope.2': L('trinity', 'How much time do we have?', 'afraid', 0.6, 'Tight, controlled fear.'),
  'scope.3': L('morpheus', 'Five minutes. Six if we\'re lucky.', 'weary', 0.6, 'Measured, doing the arithmetic.'),
  'scope.4': L('morpheus', 'Tank. Power up the pulse.', 'commanding', 0.7, 'Into the headset, decisive.'),
  'scope.5': L('tank', 'Charging the EMP now.', 'urgent', 0.6, 'Quick acknowledgement over the intercom.', R),
  'scope.6': L('trinity', 'If we fire that while he\'s still inside, it kills him!', 'desperate', 0.8, 'Sharp protest, fear breaking through.'),
  'trust.1': L('morpheus', 'I know. Have faith, Trinity. He\'ll make it out.', 'reverent', 0.6, 'Gentle and utterly certain.'),
  'trust.2': L('morpheus', 'Then we hold it until the last second. He will come back to us.', 'determined', 0.6, 'Steadying her, every word weighed.'),

  // street
  'snatch.1': L('businessman', 'Flats or heels? No, listen, just...', 'neutral', 0.4, 'Bored phone chatter on a busy sidewalk.', { actor: 'suit' }),
  'snatch.2': L('businessman', 'Hey! What the hell? That\'s my phone!', 'angry', 0.9, 'Outraged yelp.', { actor: 'suit' }),
  'snatch.3': L('businessman', 'Somebody stop him! He took my phone!', 'shouting', 0.8, 'Calling after Neo to the crowd.', { actor: 'suit' }),
  'found.1': L('tank', 'I\'ve got him! He\'s on the move.', 'triumphant', 0.8, 'Relief bursting out.', R),
  'call.1': L('neo', 'Tank, work some magic and pull me out of here!', 'urgent', 0.9, 'Shouting into the phone at a full sprint.'),
  'call.2': L('neo', 'Tank! I need a way home, fast!', 'desperate', 0.9, 'Gasping between strides.'),
  'found.2': L('tank', 'There\'s an old exit near Wabash and Lake. A hotel!', 'urgent', 0.8, 'Fast, reading off the screen.', R),
  'found.3': L('tank', 'Cut through the market. Keep moving!', 'urgent', 0.8, 'Directing him like air traffic control.', R),
  'found.4': L('trinity', 'Neo, you get back here in one piece!', 'urgent', 0.8, 'Grabbing the headset, fierce with worry.', R),
  'found.5': L('neo', 'Working on it!', 'sarcastic', 0.7, 'Panting, a flash of gallows humour.'),

  // market
  'market.1': L('neo', 'Oh, damn.', 'afraid', 0.8, 'Skidding to a halt as an Agent appears ahead.'),
  'market.2': L('tank', 'Anyone in that crowd could turn. Don\'t let them box you in!', 'urgent', 0.8, 'Rapid warning.', R),
  'market.3': L('woman', 'Watch it!', 'angry', 0.7, 'A shopper shoved aside.', { vo: true }),
  'market.4': L('man', 'My stall! Are you crazy?', 'furious', 0.8, 'A vendor as produce goes flying.', { vo: true }),
  'market.5': L('tank', 'Left! No, go right, through the gap!', 'panicked', 0.9, 'Scrambling to reroute.', R),
  'market.6': L('tank', 'There\'s a passage behind the stalls. Take it!', 'urgent', 0.8, 'Spotting a way out.', R),
  'market.7': L('smith', 'You cannot outrun us.', 'cold', 0.6, 'Unnervingly calm amid the chaos.'),

  // dead end
  'dead.1': L('neo', 'Dead end! Tank, I could use some help here!', 'panicked', 0.9, 'Spinning in place, cornered.'),
  'dead.2': L('tank', 'The door. Behind you!', 'urgent', 0.9, 'Finding it at the last instant.', R),
  'dead.3': L('neo', 'It\'s locked!', 'desperate', 0.9, 'Rattling the handle.'),
  'dead.4': L('tank', 'Then kick it down!', 'shouting', 0.9, 'Exasperated and urgent.', R),
};
