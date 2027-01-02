// Combat barks, voiced like chapter dialogue under chapter id 'barks'.
// Ids are `<group>.<trigger>.<n>`. The director in combat/barks.js picks from them.
const L = (who, text, emo, int, dir, o) => ({ who, text, emo, int, dir, ...o });

export default {
  // Kept for anyone who referenced the placeholder id.
  'cop.freeze': L('cop', 'Hold it right there!', 'shouting', 0.8, 'Sharp, by-the-book bark from a patrol officer with his gun already up.'),

  // Patrol officers
  'cop.alert.1': L('cop', 'Police! Hands where I can see them!', 'commanding', 0.85, 'Loud and clipped, pushing authority over nerves.'),
  'cop.alert.2': L('cop', 'On the ground! Now!', 'shouting', 0.9, 'Two hard bursts. No patience left.'),
  'cop.attack.1': L('cop', 'Bring them down!', 'urgent', 0.85, 'Barked sideways to a partner mid-rush.'),
  'cop.reload.1': L('cop', 'Reloading! Cover me!', 'urgent', 0.8, 'Breathless, half ducked behind cover.'),
  'cop.down.1': L('cop', 'Officer down! Officer down!', 'panicked', 0.95, 'Voice cracking on the second call.'),
  'cop.awe.1': L('cop', 'How is that even possible?', 'awed', 0.7, 'Quiet disbelief, almost to himself.'),
  'cop.hurt.1': L('cop', 'My arm!', 'pained', 0.9, 'Sudden cry through clenched teeth.'),

  // Big officer
  'bigcop.alert.1': L('bigcop', 'Easy now. Nobody has to get hurt.', 'cold', 0.6, 'Heavy, slow, sure of his size.'),
  'bigcop.attack.1': L('bigcop', 'Come here!', 'angry', 0.85, 'Guttural lunge of a shout.'),

  // Security guards
  'guard.alert.1': L('guard', 'Step away from the gate!', 'urgent', 0.8, 'Routine procedure turning to alarm.'),
  'guard.attack.1': L('guard', 'Open fire!', 'shouting', 0.9, 'Full voice over the noise.'),
  'guard.reload.1': L('guard', "I'm out! Give me a second!", 'desperate', 0.85, 'Fumbling, frightened, fast.'),
  'guard.down.1': L('guard', 'They just keep coming!', 'afraid', 0.9, 'Shaky, backing away.'),

  // Soldiers
  'soldier.alert.1': L('soldier', 'Contact front!', 'commanding', 0.9, 'Drilled, explosive, one breath.'),
  'soldier.attack.1': L('soldier', 'Suppressing fire!', 'shouting', 0.9, 'Shouted over automatic fire.'),
  'soldier.attack.2': L('soldier', 'Light them up!', 'furious', 0.9, 'Aggressive, almost eager.'),
  'soldier.flank.1': L('soldier', 'Flank left! Go!', 'commanding', 0.85, 'Tactical and tight.'),
  'soldier.reload.1': L('soldier', 'Changing mag!', 'urgent', 0.8, 'Practised callout, steady under fire.'),
  'soldier.down.1': L('soldier', 'Man down!', 'urgent', 0.9, 'Hard shout, no time to grieve.'),

  // Tactical police
  'swat.alert.1': L('swat', 'Breach! Breach!', 'commanding', 0.9, 'Muffled intensity behind a visor.'),
  'swat.attack.1': L('swat', 'Target in sight. Engaging.', 'cold', 0.7, 'Calm radio cadence, then the trigger.'),
  'swat.flank.1': L('swat', 'Second team, circle around!', 'commanding', 0.85, 'Crisp order to the squad.'),
  'swat.down.1': L('swat', 'Fall back and regroup!', 'urgent', 0.9, 'Holding the line by force of will.'),

  // Street toughs
  'thug.alert.1': L('man', 'You picked the wrong street.', 'menacing', 0.7, 'Low, swaggering, cracking knuckles.'),
  'thug.attack.1': L('man', 'Rush them!', 'angry', 0.85, 'Rough shout to the crew.'),
  'thug.down.1': L('man', "Forget this, I'm out!", 'afraid', 0.85, 'Swagger gone in an instant.'),

  // Bystanders
  'civ.flee.1': L('woman', 'They have guns! Run!', 'panicked', 0.95, 'High and sudden, already turning away.'),
  'civ.flee.2': L('man', 'Get out of the way!', 'panicked', 0.9, 'Shoving through a crowd.'),
  'civ.cower.1': L('businessman', "Please, don't shoot!", 'pleading', 0.9, 'Hands up, trembling.'),

  // Agents
  'smith.alert.1': L('smith', 'Running was the wiser choice.', 'menacing', 0.7, 'Slow, precise, savouring each consonant.'),
  'smith.taunt.1': L('smith', 'Predictable. Every one of you.', 'disgusted', 0.7, 'Clipped contempt, a pause after the first word.'),
  'smith.hurt.1': L('smith', 'You are only postponing the end.', 'cold', 0.75, 'Tight jaw, composure forced back into place.'),
  'smith.phase.1': L('smith', 'Enough of this.', 'angry', 0.85, 'Low and sudden. The mask slips.'),
  'smith.phase.2': L('smith', 'I will end you myself!', 'furious', 0.95, 'Control shatters into a roar.'),
  'smith.down.1': L('smith', 'This changes nothing.', 'cold', 0.7, 'Strained but defiant, through the teeth.'),
  'jones.alert.1': L('jones', 'Do not move.', 'cold', 0.6, 'Flat, mechanical calm.'),
  'jones.taunt.1': L('jones', 'Fragile, like all the rest.', 'cold', 0.6, 'Dry verdict, barely raised.'),
  'jones.hurt.1': L('jones', 'Impossible.', 'surprised', 0.6, 'A rare flicker of doubt, quickly buried.'),
  'brown.alert.1': L('brown', 'It ends here.', 'menacing', 0.65, 'Even and final.'),
  'brown.hurt.1': L('brown', 'That was a mistake.', 'angry', 0.75, 'Controlled fury under the surface.'),

  // Morpheus as sparring partner
  'morpheus.alert.1': L('morpheus', 'Show me what you have learned.', 'calm', 0.6, 'Deep, inviting, a teacher taking his stance.'),
  'morpheus.taunt.1': L('morpheus', 'Again.', 'commanding', 0.7, 'One word, firm but patient.'),
  'morpheus.taunt.2': L('morpheus', 'Faster. Stop thinking it through.', 'commanding', 0.75, 'Urgent coaching between exchanges.'),
  'morpheus.hurt.1': L('morpheus', 'Good. Now you are beginning to see.', 'warm', 0.6, 'A smile in the voice after taking the hit.'),
  'morpheus.phase.1': L('morpheus', 'Now, with everything you have.', 'determined', 0.8, 'Rising energy, dropping the restraint.'),
  'morpheus.down.1': L('morpheus', 'Well fought.', 'warm', 0.6, 'Breathing hard, proud.'),

  // Allies
  'trinity.alert.1': L('trinity', 'Here they come.', 'determined', 0.7, 'Cool and low, checking her weapon.'),
  'trinity.kill.1': L('trinity', 'One less.', 'cold', 0.6, 'Terse, already looking for the next.'),
  'trinity.warn.1': L('trinity', 'Behind you!', 'urgent', 0.9, 'Instant, sharp warning.'),
  'trinity.warn.2': L('trinity', 'Get down!', 'shouting', 0.9, 'Protective and fast.'),
  'trinity.hurt.1': L('trinity', "I'm fine. Stay on them.", 'pained', 0.7, 'Hiding the pain, clipped.'),
  'trinity.clear.1': L('trinity', "That's the last of them.", 'calm', 0.6, 'Exhale, then back to business.'),
  'morpheus.kill.1': L('morpheus', 'Press on!', 'commanding', 0.8, 'Rallying call.'),
  'morpheus.warn.1': L('morpheus', 'Watch your flank!', 'urgent', 0.85, 'Booming warning.'),
  'switch.warn.1': L('switch', 'More coming in!', 'urgent', 0.85, 'Hard-edged and quick.'),
  'switch.kill.1': L('switch', 'Got one.', 'cold', 0.6, 'Dry satisfaction.'),
  'apoc.warn.1': L('apoc', 'Watch your side!', 'urgent', 0.85, 'Steady voice raised over gunfire.'),
  'apoc.kill.1': L('apoc', 'Clear on this side.', 'determined', 0.65, 'Professional, unhurried.'),

  // The player
  'neo.alert.1': L('neo', "All right. Here we go.", 'determined', 0.65, 'Quiet resolve, mostly to himself.'),
  'neo.hurt.1': L('neo', 'Not yet.', 'determined', 0.75, 'Through gritted teeth, pushing back up.'),
  'neo.one.1': L('neo', 'No.', 'calm', 0.6, 'Soft, absolute. The world obeys.'),
  'mouse.alert.1': L('mouse', 'Come and get it!', 'furious', 0.95, 'Bravado over terror, guns blazing.'),
  'tank.attack.1': L('tank', "That's for my brother.", 'determined', 0.8, 'Hoarse, burned, grim satisfaction.'),

  // Training program announcer for the standalone modes
  'system.round.1': L('system', 'Sparring program loaded.', 'neutral', 0.5, 'Clean synthetic announcer, even pace.', { vo: true }),
  'system.round.2': L('system', 'Final opponent.', 'neutral', 0.6, 'Synthetic, slightly weightier.', { vo: true }),
  'system.wave.1': L('system', 'Hostile wave incoming.', 'neutral', 0.55, 'Synthetic warning tone in the delivery.', { vo: true }),
  'system.wave.2': L('system', 'Agent signature detected.', 'neutral', 0.6, 'Synthetic, a touch colder.', { vo: true }),
  'system.clear.1': L('system', 'Program complete.', 'neutral', 0.5, 'Synthetic, conclusive.', { vo: true }),
};
