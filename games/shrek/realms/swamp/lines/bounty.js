// Fairy Tales for Sale. Original dialogue.
export default {
  'sale.1': { who: "guard", text: "This wagon's packed! Haul it off! Keep the line moving!", mood: "shouting", power: 0.7, dir: "Barked across the clearing, brisk and bored of shouting; stress \"Haul\". Herding creatures like livestock.", stress: "Haul", actor: "g0", anim: "point" },
  'sale.2': { who: "guard", text: "Hand over that broom. Your flying days are done.", mood: "smug", power: 0.6, dir: "Curt, with a sneer as he snaps the broom; stress \"flying\". Petty cruelty from a man enjoying his job.", stress: "flying", actor: "g0", to: "witch" },
  'sale.3': { who: "captain", text: "Twenty silver for the witch. Next in line!", mood: "bored", power: 0.5, dir: "Clipped clerk's patter without looking up; stress \"Next\". A bureaucrat processing misery.", stress: "Next", anim: "beckon" },
  'sale.4': { who: "babybear", text: "This cage is too small for me.", mood: "sad", power: 0.7, dir: "Small, wobbling and slow; stress \"small\". A child trying hard not to cry.", stress: "small", actor: "baby" },

  'plead.1': { who: "donkey", text: "Please don't hand me over! I'll never dig my hooves in again. I can change, I promise! Just give me one more chance!", mood: "pleading", power: 0.8, dir: "Tumbling out fast and desperate; stress \"change\". He means every promise for about five minutes.", stress: "change", to: "oldwoman" },
  'plead.2': { who: "oldwoman", text: "Hush your mouth!", mood: "annoyed", power: 0.7, dir: "Sharp hiss with a yank on the rope; stress \"Hush\". Embarrassed to be argued with by her merchandise.", stress: "Hush", to: "donkey", anim: "yank" },

  'queue.1': { who: "pig", text: "First the wolf, and now this. I told them we needed thicker bricks.", mood: "nervous", power: 0.6, dir: "Gloomy mutter in the queue; stress \"this\". Gallows humour from a pig who saw it coming.", stress: "this", actor: "pig0", to: "donkey" },
  'queue.2': { who: "donkey", text: "Play it cool. You're just an ordinary donkey. Hee. Haw.", mood: "whisper", power: 0.6, dir: "Under his breath, coaching himself; stress \"ordinary\". The fake bray is painfully unconvincing.", stress: "ordinary" },

  'puppet.1': { who: "captain", text: "Next! What have you got?", mood: "bored", power: 0.5, dir: "Rote and impatient; stress \"got\". He has asked this a hundred times today.", stress: "got", to: "geppetto" },
  'puppet.2': { who: "geppetto", text: "It's a little wooden puppet. I carved him myself.", mood: "guilty", power: 0.5, dir: "Halting, eyes down; stress \"puppet\". Shame fighting with the need for coins.", stress: "puppet", to: "captain", anim: "present" },
  'puppet.3': { who: "pinocchio", text: "I'm no puppet! I'm a genuine, living boy!", mood: "determined", power: 0.8, dir: "Fast, indignant and squeaky, insisting with his whole tiny body; stress \"puppet\". The nose is about to betray him.", stress: "puppet", to: "captain" },
  'puppet.4': { who: "captain", text: "Five coins for the haunted toy. Cart it off.", mood: "deadpan", power: 0.5, dir: "Flat and unbothered after a glance at the nose; stress \"haunted\". Nothing surprises this man.", stress: "haunted", anim: "dismiss" },
  'puppet.5': { who: "pinocchio", text: "Papa, please! Don't let them take me! Help!", mood: "panicked", power: 0.9, dir: "Rising wail as he's carried away; stress \"take\". Heartbroken disbelief at the betrayal.", stress: "take" },

  'table.1': { who: "captain", text: "Next. And what have you brought me?", mood: "weary", power: 0.5, dir: "Weary sing-song; stress \"you\". Expecting another disappointment.", stress: "you", to: "oldwoman" },
  'table.2': { who: "oldwoman", text: "Oh, something very special, sir. I've got a donkey that talks!", mood: "sly", power: 0.6, dir: "Leaning in, slow, oily and proud; stress \"special\". A saleswoman unveiling her prize.", stress: "special", to: "captain", anim: "present" },
  'table.3': { who: "captain", text: "Is that so. Well, that's worth ten coins, if you can prove it.", mood: "sarcastic", power: 0.5, dir: "Dry and measured; stress \"if\". He fully expects to be wasting his time.", stress: "if", to: "oldwoman" },
  'table.4': { who: "oldwoman", text: "Go on then, sweetie. Say something.", mood: "warm", power: 0.5, dir: "Coaxing in a slow, sugary coo; stress \"Say\". The sweetness is entirely for the captain.", stress: "Say", to: "donkey" },

  'hush.1': { who: "captain", text: "Well?", mood: "annoyed", power: 0.5, dir: "One drawn-out syllable after a long silence; stress \"Well\". Patience running out.", stress: "Well", to: "oldwoman" },
  'hush.2': { who: "oldwoman", text: "He's just a touch shy, that's all. Honestly, most days he never stops chattering!", mood: "nervous", power: 0.6, dir: "Nervous laugh and quick excuses; stress \"shy\". Her sale is slipping away.", stress: "shy", to: "captain" },
  'hush.3': { who: "oldwoman", text: "Speak, you useless, thick-skulled lump!", mood: "furious", power: 0.8, dir: "Snapping from sugar to fury in an instant; stress \"Speak\". Hissed through her teeth.", stress: "Speak", to: "donkey" },
  'hush.4': { who: "donkey", text: "Not a peep. Not one peep.", mood: "whisper", power: 0.4, dir: "Inner voice, tight and strained; stress \"one\". The hardest thing this donkey has ever done.", stress: "one", vo: true },

  'slip.1': { who: "donkey", text: "Ow! Watch the hoof...", mood: "annoyed", power: 0.6, dir: "Blurted on reflex, then choked off; stress \"hoof\". He realises mid-word what he's done.", stress: "hoof", to: "oldwoman" },

  'fraud.1': { who: "captain", text: "That's enough. I've heard quite enough. Guards!", mood: "annoyed", power: 0.7, dir: "Snapping the ledger shut; stress \"quite\". Done being made a fool of.", stress: "quite", anim: "point" },
  'fraud.2': { who: "oldwoman", text: "No, no, he does talk! Listen! \"Hello there! Oh, how I adore talking! I'm the chattiest creature you ever did meet!\"", mood: "showman", power: 0.7, dir: "Frantic, switching into a ridiculous squeaky puppet voice; stress \"does\". A terrible ventriloquist act.", stress: "does", to: "captain" },
  'fraud.3': { who: "captain", text: "Get her out of here.", mood: "disgusted", power: 0.6, dir: "Curt and cold, already turning away; stress \"out\". Utter contempt.", stress: "out", anim: "dismiss" },
  'fraud.4': { who: "oldwoman", text: "No! I swear to you, he can talk!", mood: "pleading", power: 0.8, dir: "Wailing as she's dragged off; stress \"swear\". The one true thing she's said all day.", stress: "swear" },

  'fly.1': { who: "donkey", text: "Hey! Look at me! I'm flying!", mood: "amazed", power: 0.9, dir: "Bursting out in giddy wonder; stress \"flying\". Completely forgetting he was keeping quiet.", stress: "flying" },
  'fly.2': { who: "peterpan", text: "He's flying!", mood: "amazed", power: 0.8, dir: "High, astonished shout pointing skyward; stress \"flying\". A boy who knows a thing or two about flying.", stress: "flying", anim: "point" },
  'fly.3': { who: "captain", text: "He can talk!", mood: "triumphant", power: 0.9, dir: "Sharp and gleeful; stress \"talk\". The sound of a bounty confirmed.", stress: "talk", anim: "point", shot: "close" },

  'brag.1': { who: "donkey", text: "You bet I can, bucket head! Now I'm a talking donkey and a flying donkey!", mood: "smug", power: 0.9, dir: "Cocky and rapid-fire, riding high; stress \"and\". Showing off to the whole clearing.", stress: "and", to: "captain" },
  'brag.2': { who: "donkey", text: "You've seen a dragonfly, maybe a butterfly, but I bet you've never seen a donkey fly!", mood: "showman", power: 0.8, dir: "Showboating rhythm, building to the punchline; stress \"donkey\". He thinks this is the best joke ever told.", stress: "donkey", to: "captain" },
  'brag.3': { who: "donkey", text: "Uh oh.", mood: "afraid", power: 0.6, dir: "Small and sinking as the sparkle fades; stress \"oh\". Bravado evaporating in two syllables.", stress: "oh", to: "captain" },

  'flee.1': { who: "captain", text: "Seize that donkey!", mood: "shouting", power: 0.9, dir: "Full command bark; stress \"Seize\". The hunt is on.", stress: "Seize", anim: "point" },
  'flee.2': { who: "guards", text: "After him! He's getting away! This way!", mood: "shouting", power: 0.8, dir: "Overlapping shouts on the run, clanking and breathless. Stress \"away\".", stress: "away", fx: "crowd" },
  'flee.3': { who: "donkey", text: "Legs, don't fail me now!", mood: "panicked", power: 0.9, dir: "Gasped at full gallop; stress \"fail\". Talking to his own hooves for encouragement.", stress: "fail" },

  'bump.1': { who: "donkey", text: "Oof! Sorry, sorry, I didn't see... oh. Oh my.", mood: "afraid", power: 0.7, dir: "Rushed apology that slows to awe as he looks up and up. Stress \"my\".", stress: "my", to: "shrek" },
  'bump.2': { who: "captain", text: "You there! Ogre!", mood: "pompous", power: 0.7, dir: "Loud and officious; stress \"Ogre\". Bluster from a man who thinks he has an army behind him.", stress: "Ogre", to: "shrek", anim: "point" },
  'bump.3': { who: "shrek", text: "Aye?", mood: "bored", power: 0.4, dir: "Slow, low and mildly curious; stress \"Aye\". Not remotely impressed.", stress: "Aye", to: "captain" },
  'bump.4': { who: "captain", text: "By decree of Lord Farquaad, I am empowered to take you both into custody and convey you to an approved resettlement compound!", mood: "pompous", power: 0.6, dir: "Rattled off like a memorised regulation; stress \"resettlement\". Hiding behind long words.", stress: "resettlement", to: "shrek" },
  'bump.5': { who: "shrek", text: "Is that right? And who exactly is going to help you?", mood: "sarcastic", power: 0.6, dir: "Unhurried, with a glance past the captain's shoulder; stress \"who\". He has watched the guards sneak off.", stress: "who", to: "captain", anim: "shrug", shot: "over" },
};
