// Subway duel. Spoken lines for chapter 'subway'.
const L = (who, text, emo, int, dir, x = {}) => ({ who, text, emo, int, dir, ...x });
export default {
  // arrival
  'arrive.1': L('trinity', 'Hear that? The booth at the far end. Move!', 'urgent', 0.7, 'Breathless from running, clipped and practical.'),
  'arrive.2': L('morpheus', 'Tank has the line open. Stay close.', 'commanding', 0.5, 'Low and steady even at a run.'),
  'look.1': L('neo', 'Somebody is sleeping in that corner.', 'neutral', 0.4, 'Half to himself, a passing glance.'),
  'look.2': L('oldman', 'Not again... leave an old man be...', 'weary', 0.4, 'Slurred muttering from the floor, barely awake.', { actor: 'oldman' }),
  'look.3': L('trinity', 'Just a sleeper. Leave him to it.', 'calm', 0.4, 'Quiet, a little impatient.'),
  'first.1': L('neo', 'You go ahead, Morpheus.', 'determined', 0.5, 'Short and respectful, gesturing him in.', { anim: 'point' }),
  'first.2': L('neo', 'We came for you. You leave first.', 'warm', 0.5, 'Firm with a trace of a smile.'),
  'first.3': L('morpheus', 'Be right behind me.', 'warm', 0.4, 'A grave nod in the voice.'),
  'gasp.1': L('oldman', 'What in the... he just vanished!', 'surprised', 0.7, 'Hoarse, startled whisper that cracks upward.', { actor: 'oldman' }),

  // confession
  'tell.1': L('trinity', 'Neo... there\'s something I need to say to you.', 'anxious', 0.5, 'Hesitant, softer than usual; her guard is coming down.', { cam: 'close' }),
  'tell.2': L('trinity', 'I\'ve kept it to myself. I think I\'m scared of what happens once I say it out loud.', 'anxious', 0.6, 'Slow, searching for each word.', { cam: 'close' }),
  'ask.1': L('neo', 'You can tell me. Whatever it is.', 'tender', 0.5, 'Gentle and close.'),
  'ask.2': L('neo', 'We\'ve got a minute. I\'m listening.', 'calm', 0.4, 'Quiet reassurance.'),
  'tell2.1': L('trinity', 'Every word the Oracle gave me has happened, exactly as she said.', 'awed', 0.5, 'Wonder mixed with nerves.', { cam: 'close' }),
  'tell2.2': L('trinity', 'Every word except one.', 'whisper', 0.6, 'Almost inaudible; lean toward him.', { cam: 'ecu' }),
  'ask.3': L('neo', 'Except what?', 'tender', 0.5, 'Barely above a breath, leaning in.'),
  'ask.4': L('neo', 'Tell me the rest when we are home. Promise me.', 'tender', 0.5, 'Raised just enough to carry over the rumble of the train.'),
  'tell2.3': L('trinity', 'I promise.', 'tender', 0.5, 'A small, certain smile.'),
  'go.1': L('neo', 'That\'s for you. Go on.', 'warm', 0.4, 'Nodding toward the ringing phone.'),
  'go.2': L('neo', 'Trinity!', 'shouting', 0.9, 'Sudden alarm, cut short.'),

  // ship
  'wake.1': L('trinity', 'Neo!', 'panicked', 0.9, 'Gasping awake in the chair.'),
  'wake.2': L('tank', 'Whoa, what just happened down there?', 'confused', 0.7, 'Spinning round from the screens.'),
  'wake.3': L('trinity', 'An Agent. Put me back in!', 'desperate', 0.9, 'Fast and fierce, already reaching for the jack.'),
  'wake.4': L('tank', 'The line\'s dead. I can\'t!', 'desperate', 0.8, 'Helpless and loud.'),

  // standoff
  'stand.1': L('smith', 'Mister Anderson.', 'cold', 0.6, 'Drawn out, savouring each syllable; pure contempt.'),
  'stand.2': L('trinity', 'Go, Neo. Get out of there.', 'pleading', 0.7, 'Hushed, staring at the screen.', { vo: true }),
  'stand.3': L('neo', 'No more running.', 'determined', 0.6, 'Under his breath, to himself.'),
  'stand.4': L('neo', 'I could still make the stairs...', 'anxious', 0.5, 'Inner doubt, murmured.'),
  'stand.5': L('smith', 'Yes. Run. It is what your kind does best.', 'smug', 0.6, 'Silky and mocking, not raising his voice.'),
  'believe.1': L('trinity', 'Why is he stopping?', 'afraid', 0.7, 'Disbelief, stepping toward the monitor.'),
  'believe.2': L('morpheus', 'He\'s starting to believe.', 'reverent', 0.6, 'Deep, slow, with quiet pride.', { cam: 'close' }),

  // draw
  'empty.1': L('smith', 'Your gun is empty.', 'smug', 0.6, 'Close and intimate, a thin smile.'),
  'empty.2': L('neo', 'And so is yours.', 'determined', 0.6, 'Panting hard but unflinching.'),

  // duel
  'duel.1': L('smith', 'You cannot win this.', 'cold', 0.5, 'Flat statement of fact.'),
  'duel.2': L('smith', 'Impressive. For a human.', 'sarcastic', 0.6, 'Recovering his composure through clenched teeth.'),
  'threat.1': L('smith', 'I am going to take such pleasure in watching the life drain out of you...', 'menacing', 0.8, 'Slow, venomous, the mask of calm slipping.'),
  'threat.2': L('smith', '...Mister Anderson.', 'menacing', 0.9, 'Spits the name.'),
  'beat.1': L('smith', 'Still standing? How tiresome.', 'disgusted', 0.6, 'Mid-fight, bored cruelty.'),
  'beat.2': L('smith', 'Stay down.', 'angry', 0.8, 'Two hard syllables with a blow behind them.'),
  'beat.3': L('trinity', 'Oh God. He\'s tearing him apart!', 'panicked', 0.9, 'Watching Neo convulse in the chair.'),
  'beat.4': L('tank', 'His vitals are all over the place!', 'panicked', 0.8, 'Rapid, eyes on the monitors.'),
  'rise.1': L('smith', 'You should have taken the stairs.', 'smug', 0.6, 'Unhurried, adjusting his cuffs.'),
  'rise.2': L('neo', 'I\'m not done.', 'determined', 0.7, 'Hoarse, wiping blood from his mouth.'),
  'rise.3': L('neo', 'Come on, then.', 'determined', 0.7, 'A beckoning challenge, short and cocky.', { anim: 'come_on' }),
  'rise.4': L('tank', 'Look at him move!', 'awed', 0.7, 'Excited burst from the operator chair.', { vo: true }),
  'crush.1': L('smith', 'Enough!', 'furious', 0.95, 'An explosion of rage.'),
  'crush.2': L('smith', 'Do you hear something, Mister Anderson?', 'menacing', 0.6, 'Suddenly attentive, head tilted, a cruel idea forming.'),

  // tracks
  'tracks.1': L('smith', 'Listen closely, Mister Anderson.', 'menacing', 0.7, 'Hissed into his ear, tightening the hold.'),
  'tracks.2': L('smith', 'That sound is the end arriving. Nothing you do will stop it.', 'menacing', 0.8, 'Relishing the words over the growing roar.'),
  'tracks.3': L('smith', 'That is what your death sounds like.', 'cold', 0.8, 'Intimate and final.'),
  'tracks.4': L('smith', 'Farewell, Mister Anderson.', 'triumphant', 0.8, 'Shouted over the oncoming train.'),
  'name.1': L('neo', 'My name...', 'determined', 0.9, 'Forced out through a chokehold, straining.'),
  'name.2': L('neo', '...is Neo!', 'furious', 1.0, 'A defiant roar that breaks free.'),

  // escape
  'flee.1': L('neo', 'You\'ve got to be kidding.', 'weary', 0.7, 'Exhausted disbelief as the train doors open.'),
  'flee.2': L('tank', 'Move, Neo! Up the stairs!', 'urgent', 0.9, 'Shouted at the monitor, unheard by Neo.', { vo: true }),
};
