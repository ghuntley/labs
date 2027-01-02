// Tenement and fire escapes. Spoken lines for chapter 'fire-escape'.
const L = (who, text, emo, int, dir, x = {}) => ({ who, text, emo, int, dir, ...x });
const R = { radio: true, vo: true };
export default {
  'stairs.1': L('tank', 'Up the stairs! All the way to the top!', 'urgent', 0.8, 'Guiding him breathlessly.', R),
  'stairs.2': L('tank', 'Down the hall. He\'s right behind you!', 'urgent', 0.9, 'Faster now.', R),
  'left.1': L('tank', 'Take the door on the left!', 'urgent', 0.9, 'Snapped out in a hurry.', R),
  'left.2': L('tank', 'No, no! Your other left!', 'panicked', 1.0, 'Wincing at his own mistake, half comic.', R),
  'left.3': L('neo', 'Pick a side, Tank!', 'angry', 0.8, 'Exasperated, ducking gunfire.'),
  'left.4': L('tank', 'Sorry! Sorry. That one!', 'anxious', 0.8, 'Sheepish and frantic at once.', R),

  'flat.1': L('oldwoman', 'Excuse me! Who are you?', 'surprised', 0.8, 'Indignant elderly voice from an armchair.', { actor: 'granny' }),
  'flat.2': L('tank', 'Through the kitchen, out the back!', 'urgent', 0.9, 'No time to explain.', R),
  'flat.3': L('neo', 'Sorry, ma\'am!', 'anxious', 0.6, 'Thrown over his shoulder mid-stride.'),
  'flat.4': L('tank', 'Look out, she\'s turning!', 'panicked', 1.0, 'A split-second warning.', R),

  'drop.1': L('tank', 'Down! Get to the alley!', 'urgent', 0.9, 'Shouting directions.', R),
  'drop.2': L('neo', 'That\'s a long way down.', 'weary', 0.6, 'Groaning as he climbs out of the rubbish.'),
  'drop.3': L('tank', 'You\'re close now. Keep going!', 'urgent', 0.7, 'Encouraging, tracing the route.', R),

  // ship
  'swarm.1': L('tank', 'Oh no.', 'afraid', 0.8, 'Quiet dread as the lights turn red.'),
  'swarm.2': L('morpheus', 'They\'re here.', 'cold', 0.6, 'Looking up at the hull, braced.'),
  'swarm.3': L('trinity', 'Morpheus...', 'afraid', 0.7, 'Seeing his hand on the detonator.'),
  'swarm.4': L('morpheus', 'He will make it.', 'reverent', 0.6, 'Soft, as much to himself as to her.'),
  'swarm.5': L('tank', 'EMP is charged. Just say when.', 'anxious', 0.7, 'Holding it together.'),
  'swarm.6': L('morpheus', 'Not yet. Place the call.', 'commanding', 0.7, 'Firm over the pounding on the hull.'),
  'swarm.7': L('tank', 'Dialling room three-oh-three.', 'determined', 0.7, 'Focused, fingers flying.'),

  // alley
  'alley.1': L('tank', 'See the fire escape at the end of the alley? Third floor, room three-oh-three!', 'urgent', 0.8, 'Hopeful urgency.', R),
  'alley.2': L('smith', 'Of course.', 'smug', 0.5, 'A private murmur of recognition beneath the neon sign.'),
  'alley.3': L('tank', 'Climb! They\'re closing in!', 'panicked', 0.9, 'Strained.', R),
  'alley.4': L('tank', 'Through the window!', 'urgent', 0.9, 'One sharp instruction.', R),

  // breach
  'breach.1': L('tank', 'They\'ve cut through! They\'re in the ship!', 'panicked', 1.0, 'Over tearing metal and alarms.'),
  'breach.2': L('trinity', 'Come on, Neo. Hurry.', 'pleading', 0.8, 'Hushed prayer amid the noise.'),
  'breach.3': L('morpheus', 'Hold them off as long as you can!', 'commanding', 0.9, 'Roaring over the chaos.'),
  'breach.4': L('tank', 'I can\'t keep the line open much longer!', 'desperate', 0.9, 'Shielding the console.'),

  // hall
  'hall.1': L('tank', 'Follow the ringing. Three-oh-three!', 'urgent', 0.9, 'Static and alarms behind him.', R),
  'hall.2': L('neo', 'Almost there.', 'determined', 0.6, 'Breathless, counting doors.'),
};
