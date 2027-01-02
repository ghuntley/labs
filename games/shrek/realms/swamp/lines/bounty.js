// Fairy Tales for Sale. Original dialogue.
export default {
  'sale.1': { who: "guard", text: "This wagon's packed! Haul it off! Keep the line moving!", mood: "shouting", power: 0.7, dir: "Barking orders over a noisy crowd.", actor: "g0", anim: "point" },
  'sale.2': { who: "guard", text: "Hand over the broom, hag. No more flying for you.", mood: "smug", power: 0.6, dir: "Sneering, snapping something in two.", actor: "g0", to: "witch" },
  'sale.3': { who: "captain", text: "Twenty silver for the witch. Next in line!", mood: "bored", power: 0.5, dir: "Bored bureaucrat, clipped, not looking up.", anim: "beckon" },
  'sale.4': { who: "babybear", text: "I can't fit in here. Where's my mama?", mood: "sad", power: 0.7, dir: "Small, sniffling, squeezed into a cage.", actor: "baby" },

  'plead.1': { who: "donkey", text: "Please don't sell me! I'll never kick again, I swear!", mood: "pleading", power: 0.8, dir: "Rapid, desperate begging, words tumbling over each other.", to: "oldwoman" },
  'plead.2': { who: "oldwoman", text: "Hush your mouth!", mood: "annoyed", power: 0.7, dir: "Sharp snap with a yank on the rope.", to: "donkey", anim: "yank" },

  'queue.1': { who: "pig", text: "First the wolf, now this. We should have built with thicker bricks.", mood: "nervous", power: 0.6, dir: "Earnest, fretful, Germanic lilt.", actor: "pig0", to: "donkey" },
  'queue.2': { who: "donkey", text: "Play it cool. You're just an ordinary donkey. Hee. Haw.", mood: "whisper", power: 0.6, dir: "Coaching himself under his breath; the bray is terribly unconvincing." },

  'puppet.1': { who: "captain", text: "Next! What is it?", mood: "bored", power: 0.5, dir: "Impatient, tapping the table.", to: "geppetto" },
  'puppet.2': { who: "geppetto", text: "A little puppet. Carved him myself.", mood: "guilty", power: 0.5, dir: "Elderly, sheepish, avoiding the puppet's eyes.", to: "captain", anim: "present" },
  'puppet.3': { who: "pinocchio", text: "I am not a puppet! I'm a real live boy!", mood: "determined", power: 0.8, dir: "High, indignant, insisting far too hard.", to: "captain" },
  'puppet.4': { who: "captain", text: "Five coins for the haunted toy.", mood: "deadpan", power: 0.5, dir: "Flat, after watching the nose grow.", anim: "dismiss" },
  'puppet.5': { who: "pinocchio", text: "Papa, don't let them take me! Papa!", mood: "panicked", power: 0.9, dir: "Wailing as he's carried off." },

  'table.1': { who: "captain", text: "Next. What have you brought?", mood: "weary", power: 0.5, dir: "Sighing, expecting more nonsense.", to: "oldwoman" },
  'table.2': { who: "oldwoman", text: "Oh, something special, sir. A donkey that talks!", mood: "sly", power: 0.6, dir: "Oily saleswoman sweetness.", to: "captain", anim: "present" },
  'table.3': { who: "captain", text: "Is that so. Ten coins, once I hear it.", mood: "sarcastic", power: 0.5, dir: "Sceptical, leaning back.", to: "oldwoman" },
  'table.4': { who: "oldwoman", text: "Go on, sweetie. Say something.", mood: "warm", power: 0.5, dir: "Syrupy through gritted teeth.", to: "donkey" },

  'hush.1': { who: "oldwoman", text: "He's a touch shy, that's all. Usually never stops!", mood: "nervous", power: 0.6, dir: "Nervous laugh, sweating.", to: "captain" },
  'hush.2': { who: "oldwoman", text: "Speak, you useless lump!", mood: "furious", power: 0.8, dir: "Vicious hiss into Donkey's ear.", to: "donkey" },
  'hush.3': { who: "donkey", text: "Not a peep. Not one peep.", mood: "whisper", power: 0.4, dir: "Inner voice, lips clamped, straining.", vo: true },

  'slip.1': { who: "donkey", text: "Ow! Watch the...", mood: "annoyed", power: 0.6, dir: "Blurts it out, then catches himself.", to: "oldwoman" },

  'fraud.1': { who: "captain", text: "Enough of this nonsense. Guards!", mood: "annoyed", power: 0.7, dir: "Slams the table.", anim: "point" },
  'fraud.2': { who: "oldwoman", text: "He talks! Listen: hello, I just adore talking!", mood: "showman", power: 0.7, dir: "Terrible ventriloquism, gruff and wobbly.", to: "captain" },
  'fraud.3': { who: "captain", text: "Remove her.", mood: "disgusted", power: 0.6, dir: "Icy, two words.", anim: "dismiss" },

  'fly.1': { who: "donkey", text: "Whoa! Look at me! I'm flying!", mood: "amazed", power: 0.9, dir: "Pure astonishment bursting into joy." },
  'fly.2': { who: "peterpan", text: "He's flying!", mood: "amazed", power: 0.8, dir: "Boyish gasp, pointing.", anim: "point" },
  'fly.3': { who: "captain", text: "He can talk!", mood: "triumphant", power: 0.9, dir: "Slaps the table, triumphant.", anim: "point", shot: "close" },

  'brag.1': { who: "donkey", text: "You bet I can, bucket head! A talking, flying donkey! Bet that's a first for you!", mood: "smug", power: 0.9, dir: "Giddy gloating from mid-air, fast and cocky.", to: "captain" },
  'brag.2': { who: "donkey", text: "Uh oh.", mood: "afraid", power: 0.6, dir: "The grin drains away as he starts to sink.", to: "captain" },

  'flee.1': { who: "captain", text: "Seize that donkey!", mood: "shouting", power: 0.9, dir: "Commanding roar.", anim: "point" },
  'flee.2': { who: "guards", text: "After him! Cut him off!", mood: "shouting", power: 0.8, dir: "Several guards yelling in pursuit.", fx: "crowd" },
  'flee.3': { who: "donkey", text: "Legs, don't fail me now!", mood: "panicked", power: 0.9, dir: "Breathless, galloping flat out." },

  'bump.1': { who: "donkey", text: "Oof! Sorry, sorry, I... oh. Oh my.", mood: "afraid", power: 0.7, dir: "Winded, then trailing off as he looks up and up.", to: "shrek" },
  'bump.2': { who: "captain", text: "You there! Ogre!", mood: "pompous", power: 0.7, dir: "Puffed-up authority.", to: "shrek", anim: "point" },
  'bump.3': { who: "shrek", text: "Aye?", mood: "bored", power: 0.4, dir: "Slow, unbothered, one syllable.", to: "captain" },
  'bump.4': { who: "captain", text: "In the name of Lord Farquaad, you are both under arrest and bound for resettlement!", mood: "pompous", power: 0.6, dir: "Reciting regulations stiffly, chest out.", to: "shrek" },
  'bump.5': { who: "shrek", text: "Is that so? And who's going to help you?", mood: "sarcastic", power: 0.6, dir: "Amused, glancing past him.", to: "captain", anim: "shrug", shot: "over" },
};
