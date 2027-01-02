// The Oracle (4248–4666 s)
export default {

  // Welcome
  'welcome.1': { who: 'priestess', text: "Rest here, Morpheus. Neo, follow me.", emo: 'warm', int: 0.5, dir: "Gracious hostess, unhurried.", to: "neo" },
  'welcome.3': { who: 'priestess', text: "The other Potentials. Wait here with them.", emo: 'calm', int: 0.5, dir: "Gentle introduction, gesturing around the room.", to: "neo" },

  // Potentials
  'pot_blocks.1': { who: 'kid', text: "They float when you stop holding on.", emo: 'amused', int: 0.5, dir: "A young girl, matter-of-fact and a little playful.", actor: "girl", name: "Girl" },
  'pot_read.1': { who: 'kid', text: "Shh. I'm on the good page.", emo: 'calm', int: 0.4, dir: "A solemn child not looking up from her book.", actor: "reader", name: "Girl" },
  'pot_tv.1': { who: 'neo', text: "Giant rabbits. Of course.", emo: 'confused', int: 0.4, dir: "Dry mutter at the old television." },

  // Spoon
  'spoon.1': { who: 'spoonboy', text: "Don't try to bend it. That can't be done. Just see the truth.", emo: 'calm', int: 0.6, dir: "A small child speaking with eerie, unhurried serenity.", to: "neo" },
  'spoon.3': { who: 'neo', text: "And what's true?", emo: 'confused', int: 0.5, dir: "Humouring him, but listening.", to: "spoonboy" },
  'spoon.4': { who: 'spoonboy', text: "There is no spoon.", emo: 'reverent', int: 0.6, dir: "The one iconic line. Slow, clear, each word separate.", to: "neo" },
  'spoon.6': { who: 'spoonboy', text: "Then you'll understand. The thing that bends is you.", emo: 'warm', int: 0.6, dir: "Gentle, with a small smile.", to: "neo" },
  'force.1': { who: 'spoonboy', text: "You're pushing again. Let go.", emo: 'amused', int: 0.5, dir: "Patient, faintly amused correction.", to: "neo" },
  'bent.1': { who: 'neo', text: "Whoa.", emo: 'awed', int: 0.6, dir: "A long, quiet exhale of astonishment." },
  'call.1': { who: 'priestess', text: "She's ready for you now.", emo: 'warm', int: 0.5, dir: "A hand on his shoulder, breaking the spell.", to: "neo" },

  // Kitchen
  'kitchen.1': { who: 'oracle', text: "I know it's you, Neo. One moment.", emo: 'warm', int: 0.6, dir: "Over her shoulder without turning from the oven; folksy and busy." },
  'kitchen.2': { who: 'neo', text: "You're her? The Oracle?", emo: 'confused', int: 0.5, dir: "Disbelieving, polite.", to: "oracle" },
  'kitchen.3': { who: 'oracle', text: "Guilty. Not what you pictured, huh?", emo: 'amused', int: 0.7, dir: "Chuckling, delighted by his face." },
  'kitchen.4': { who: 'oracle', text: "Smells wonderful, right?", emo: 'warm', int: 0.6, dir: "Inhaling happily over the tray." },
  'vase.1': { who: 'oracle', text: "I'd offer a seat, but you won't take it. And never mind the vase.", emo: 'amused', int: 0.6, dir: "Casual, tossing the second half away like an afterthought." },
  'vase.2': { who: 'neo', text: "Which vase?", emo: 'confused', int: 0.5, dir: "Already turning to look." },
  'vase.3': { who: 'oracle', text: "That one.", emo: 'amused', int: 0.6, dir: "Bone dry, right after the crash." },
  'vase.5': { who: 'oracle', text: "Hush. One of the kids will mend it.", emo: 'warm', int: 0.6, dir: "Waving it off warmly.", to: "neo" },
  'vase.6': { who: 'neo', text: "How could you know that?", emo: 'confused', int: 0.6, dir: "Genuinely rattled.", to: "oracle" },
  'vase.7': { who: 'oracle', text: "What'll really twist your head later: if I'd said nothing, would it still have broken?", emo: 'amused', int: 0.7, dir: "Savouring the riddle, a twinkle in every word.", to: "neo" },

  // Sizing him up
  'look.4': { who: 'oracle', text: "We both know why he brought you. Are you the One?", emo: 'calm', int: 0.6, dir: "The teasing drops away; direct and kind.", to: "neo" },
  'ans_no.1': { who: 'neo', text: "I honestly don't know.", emo: 'anxious', int: 0.5, dir: "Quiet admission.", to: "oracle" },
  'ans_deny.1': { who: 'neo', text: "I think he's got the wrong guy.", emo: 'sarcastic', int: 0.5, dir: "Defensive shrug.", to: "oracle" },
  'sign.1': { who: 'oracle', text: "That sign? Latin for \"know yourself.\"", emo: 'warm', int: 0.5, dir: "Pointing up with her cigarette, conversational.", to: "neo", anim: "point" },
  'sign.3': { who: 'oracle', text: "Being the One is like love. Nobody tells you. You just know, down to the bone.", emo: 'reverent', int: 0.7, dir: "Leaning in, conspiratorial, then slow and certain on \"down to the bone\".", to: "neo" },

  // Examination
  'exam.1': { who: 'oracle', text: "Let's have a look at you.", emo: 'neutral', int: 0.5, dir: "Rolling up her sleeves, brisk as a family doctor.", to: "neo" },
  'exam.2': { who: 'oracle', text: "Open wide. Say ahh for me.", emo: 'amused', int: 0.5, dir: "Playful bedside manner.", to: "neo" },
  'exam.3': { who: 'neo', text: "Ahh.", emo: 'confused', int: 0.4, dir: "Awkward, obliging, mouth open." },

  // Verdict
  'verdict.1': { who: 'oracle', text: "Now I say, interesting, but... and you say...", emo: 'weary', int: 0.5, dir: "Reciting a script she knows by heart, leaving the gap for him.", to: "neo" },
  'verdict.2': { who: 'neo', text: "But what?", emo: 'anxious', int: 0.5, dir: "Stepping right into the cue.", to: "oracle" },
  'verdict.3': { who: 'oracle', text: "But you've already guessed the rest.", emo: 'tender', int: 0.6, dir: "Soft, almost apologetic.", to: "neo" },
  'verdict.4': { who: 'neo', text: "I'm not him.", emo: 'sad', int: 0.6, dir: "Flat and quiet, the air going out of him." },
  'verdict.5': { who: 'oracle', text: "Tough break, sugar. It's in you, but you're holding out for something.", emo: 'sad', int: 0.5, dir: "Sympathetic, choosing words with care.", to: "neo" },
  'verdict.7': { who: 'oracle', text: "Another lifetime, could be.", emo: 'amused', int: 0.4, dir: "A shrug in the voice; deliberately vague, answering before he asks.", to: "neo" },
  'verdict.9': { who: 'neo', text: "Morpheus nearly had me believing.", emo: 'amused', int: 0.5, dir: "A short, rueful laugh of relief." },

  // The choice
  'fate.1': { who: 'oracle', text: "Poor Morpheus. Lose him and we're finished.", emo: 'sad', int: 0.6, dir: "The warmth cools into sorrow." },
  'fate.2': { who: 'neo', text: "What do you mean, lose him?", emo: 'anxious', int: 0.7, dir: "The laugh dies instantly.", to: "oracle" },
  'fate.3': { who: 'oracle', text: "Sure you want to know?", emo: 'cold', int: 0.5, dir: "Long pause before speaking; grave and searching.", to: "neo" },
  'fate_yes.1': { who: 'neo', text: "Tell me.", emo: 'determined', int: 0.6, dir: "Steadying himself.", to: "oracle" },
  'fate_no.1': { who: 'neo', text: "I'm not sure I do.", emo: 'afraid', int: 0.5, dir: "Hesitant.", to: "oracle" },
  'fate.4': { who: 'oracle', text: "He believes in you, and nothing will shake that.", emo: 'reverent', int: 0.7, dir: "Slow, deliberate, every clause weighted.", to: "neo" },
  'fate.5': { who: 'oracle', text: "He'll give his life to save yours.", emo: 'sad', int: 0.8, dir: "The blow delivered quietly.", to: "neo" },
  'fate.6': { who: 'neo', text: "What?", emo: 'surprised', int: 0.7, dir: "Barely a breath." },
  'fate.7': { who: 'oracle', text: "Soon you'll hold his life in this hand and your own in that one.", emo: 'commanding', int: 0.6, dir: "Measured, weighing each invisible life in turn.", to: "neo" },
  'fate.8': { who: 'oracle', text: "Only one survives. The pick is yours.", emo: 'sad', int: 0.8, dir: "Final and hushed.", to: "neo" },
  'hand.1': { who: 'oracle', text: "Not today, Neo. When the time comes.", emo: 'calm', int: 0.5, dir: "Stopping him before he answers.", to: "neo" },

  // Cookie
  'comfort.1': { who: 'oracle', text: "I'm sorry. You're a good soul, and this is rotten news.", emo: 'tender', int: 0.7, dir: "Sincere grandmotherly regret.", to: "neo" },
  'comfort.3': { who: 'oracle', text: "Step outside and you'll feel lighter. You don't buy this fate business anyway.", emo: 'amused', int: 0.6, dir: "Playful, handing him back his own scepticism.", to: "neo" },
  'comfort.4': { who: 'oracle', text: "Take a cookie. Last crumb, and you'll be fine. Guaranteed.", emo: 'warm', int: 0.7, dir: "Generous and twinkling.", to: "neo" },

  // Leaving
  'leave.1': { who: 'morpheus', text: "Her words were meant for you alone.", emo: 'reverent', int: 0.6, dir: "Low, solemn, a hand raised to stop any confession.", to: "neo" },
};
