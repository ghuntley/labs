// Fiona's Secret. Original dialogue.
export default {
  'enter.1': { who: "donkey", text: "Princess? You in here?", mood: "whisper", power: 0.6, dir: "Tentative call into the dark." },
  'enter.2': { who: "donkey", text: "Very creaky. Very spooky. I'm not in a spooky mood.", mood: "nervous", power: 0.7, dir: "Muttering as he creeps." },
  'enter.3': { who: "donkey", text: "This stopped being funny!", mood: "afraid", power: 0.7, dir: "Voice rising at a shadow." },

  'reveal.1': { who: "donkey", text: "Aaagh! Shrek! Help!", mood: "panicked", power: 1, dir: "Full scream.", to: "fiona" },
  'reveal.2': { who: "fiona", text: "Hush! Please, it's all right!", mood: "panicked", power: 0.8, dir: "Urgent whisper, hands out.", to: "donkey", anim: "shush" },
  'reveal.3': { who: "donkey", text: "Where's the princess? What did you do to her?", mood: "afraid", power: 0.9, dir: "Accusing, backing away.", to: "fiona" },
  'reveal.4': { who: "fiona", text: "Donkey, I am the princess!", mood: "pleading", power: 0.7, dir: "Desperate to be believed.", to: "donkey" },
  'reveal.5': { who: "donkey", text: "You swallowed her! Princess, keep kicking! I'll save you!", mood: "afraid", power: 0.9, dir: "Shouting at her belly.", to: "fiona" },
  'reveal.6': { who: "fiona", text: "Donkey. Look at me. It's me.", mood: "tender", power: 0.6, dir: "Calm and soft, stroking his muzzle.", to: "donkey", anim: "hands_out" },

  'know.1': { who: "donkey", text: "Princess? You look... changed.", mood: "amazed", power: 0.6, dir: "Squinting into familiar eyes.", to: "fiona" },
  'know.2': { who: "fiona", text: "Hideous. Just say it.", mood: "sad", power: 0.6, dir: "Bitter resignation.", to: "donkey" },
  'know.3': { who: "donkey", text: "Was it the rat? I knew that rat was trouble!", mood: "nervous", power: 0.6, dir: "Babbling diagnosis.", to: "fiona" },

  'spell.1': { who: "fiona", text: "A witch cursed me as a child. Each dusk, I become this.", mood: "sad", power: 0.6, dir: "Weary confession.", to: "donkey" },
  'spell.2': { who: "fiona", text: "One shape by sun, by moon another, until the day that you discover...", mood: "dreamy", power: 0.5, dir: "Reciting the old spell like a worn prayer.", to: "donkey" },
  'spell.3': { who: "fiona", text: "...true love's first kiss. Then, and only then, take love's true form.", mood: "sad", power: 0.5, dir: "The last words ache with longing.", to: "donkey" },
  'spell.4': { who: "donkey", text: "Beautiful. You ought to publish.", mood: "warm", power: 0.6, dir: "Sincerely impressed.", to: "fiona" },
  'spell.5': { who: "fiona", text: "It's a curse, Donkey.", mood: "annoyed", power: 0.5, dir: "Flat.", to: "donkey", anim: "sigh" },
  'spell.6': { who: "fiona", text: "I must wed Farquaad before tomorrow's sunset, or he'll see this beast.", mood: "heartbroken", power: 0.7, dir: "Breaking into tears.", to: "donkey" },

  'comfort.1': { who: "donkey", text: "It's not so bad! You're only ugly part time. Shrek does it all day.", mood: "awkward", power: 0.6, dir: "Clumsy but loving comfort.", to: "fiona" },
  'comfort.2': { who: "fiona", text: "Princesses aren't supposed to look like this.", mood: "sad", power: 0.6, dir: "Hollow.", to: "donkey" },
  'comfort.3': { who: "donkey", text: "So skip Farquaad. You and Shrek have plenty in common.", mood: "hopeful", power: 0.6, dir: "Gentle nudge.", to: "fiona" },

  'flower.1': { who: "shrek", text: "Princess. I, um. How are you? Fine. Me too.", mood: "nervous", power: 0.6, dir: "Rehearsing to a sunflower, hopelessly stiff." },
  'flower.2': { who: "shrek", text: "Saw this flower. Thought of you. It's bonny. You're bonny. I'm... doomed.", mood: "awkward", power: 0.6, dir: "Rambling collapse into a groan." },
  'flower.3': { who: "shrek", text: "Right. Here goes.", mood: "determined", power: 0.6, dir: "Deep breath at the door." },

  'overhear.1': { who: "fiona", text: "Who could ever adore such a hideous beast?", mood: "heartbroken", power: 0.7, dir: "Muffled through the door, despairing about herself.", fx: "muffled", to: "donkey" },
  'overhear.2': { who: "fiona", text: "Princess and monster cannot mix. That is why I can't be with Shrek.", mood: "sad", power: 0.7, dir: "Muffled, final.", fx: "muffled", to: "donkey" },
  'overhear.3': { who: "fiona", text: "Marrying my true love is my only hope.", mood: "weary", power: 0.6, dir: "Resigned.", fx: "muffled", to: "donkey" },

  'promise.1': { who: "donkey", text: "At least tell Shrek the truth.", mood: "pleading", power: 0.6, dir: "Earnest.", to: "fiona" },
  'promise.2': { who: "fiona", text: "Never! Swear you won't breathe a word.", mood: "afraid", power: 0.8, dir: "Fierce panic.", to: "donkey", anim: "point" },
  'promise.3': { who: "donkey", text: "What's the use of talking if it's all secrets?", mood: "weary", power: 0.6, dir: "Grumbling.", to: "fiona" },
  'promise.4': { who: "donkey", text: "Fine. I swear. But he should hear it from you.", mood: "sad", power: 0.5, dir: "Reluctant loyalty.", to: "fiona" },
  'promise.5': { who: "donkey", text: "I'm going to need a long lie down after this.", mood: "weary", power: 0.6, dir: "Muttering on the way out." },
};
