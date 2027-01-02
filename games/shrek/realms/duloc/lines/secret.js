// Fiona's Secret. Original dialogue.
export default {
  'enter.1': { who: "donkey", text: "Princess? Princess Fiona, are you in here?", mood: "whisper", power: 0.6, dir: "Hushed, wavering call into the gloom; stress \"in\". Hoping for a quick answer.", stress: "in" },
  'enter.2': { who: "donkey", text: "This place gives me the creeps. I'm in no mood for hide and seek!", mood: "nervous", power: 0.7, dir: "Nervous chatter picking up speed; stress \"creeps\". Talking to keep his courage up.", stress: "creeps" },

  'reveal.1': { who: "donkey", text: "No! Help! Shrek! Shrek!", mood: "panicked", power: 1, dir: "Full-volume shrieking; stress \"Shrek\". Scrambling for the exit.", stress: "Shrek", to: "fiona" },
  'reveal.2': { who: "fiona", text: "Shh! It's all right, I promise!", mood: "panicked", power: 0.8, dir: "Frantic hush, reaching toward him; stress \"right\". Desperate to keep this quiet.", stress: "right", to: "donkey", anim: "shush" },
  'reveal.3': { who: "donkey", text: "What have you done with the princess?", mood: "afraid", power: 0.9, dir: "Shaking accusation; stress \"done\". Brave on her behalf despite the terror.", stress: "done", to: "fiona" },
  'reveal.4': { who: "fiona", text: "I am the princess, Donkey! This is me, in here.", mood: "pleading", power: 0.7, dir: "Urgent and pleading; stress \"I\". Willing him to recognise her voice.", stress: "I", to: "donkey" },
  'reveal.5': { who: "donkey", text: "Good heavens, you ate her! Can you hear me in there? Keep breathing! I'll rescue you!", mood: "afraid", power: 0.9, dir: "Horrified leap to the wrong conclusion, then frantic yelling at her belly; stress \"ate\". Heroism aimed in the wrong direction.", stress: "ate", to: "fiona" },
  'reveal.6': { who: "fiona", text: "Donkey. This is me.", mood: "tender", power: 0.6, dir: "Suddenly soft and still, touching his face; stress \"me\". Letting her eyes do the talking.", stress: "me", to: "donkey", anim: "hands_out" },

  'know.1': { who: "donkey", text: "Princess? What happened? You look sort of... different.", mood: "amazed", power: 0.6, dir: "Slow recognition, fumbling for a polite word; stress \"happened\". Trying to spare her feelings.", stress: "happened", to: "fiona" },
  'know.2': { who: "fiona", text: "I'm ugly. All right?", mood: "sad", power: 0.6, dir: "Blunt and bitter; stress \"ugly\". Saying it before he can.", stress: "ugly", to: "donkey" },
  'know.3': { who: "donkey", text: "Well, yes. Was it the food? I warned Shrek about those rats. You are what you eat!", mood: "nervous", power: 0.6, dir: "Tactless agreement rushing into a theory; stress \"eat\". Trying to be helpful.", stress: "eat", to: "fiona" },
  'know.4': { who: "fiona", text: "No. This has been happening to me all my life.", mood: "sad", power: 0.5, dir: "Slow, quiet and tired; stress \"all\". An old sorrow.", stress: "all", to: "donkey" },
  'know.5': { who: "donkey", text: "How's that? I've never seen you this way.", mood: "confused", power: 0.5, dir: "Slow and genuinely puzzled; stress \"seen\". The facts don't add up.", stress: "seen", to: "fiona" },

  'spell.1': { who: "fiona", text: "It only comes over me after sundown.", mood: "sad", power: 0.5, dir: "Low, slow and resigned; stress \"sundown\". Beginning a story she has never told.", stress: "sundown", to: "donkey" },
  'spell.2': { who: "fiona", text: "\"You'll change your shape at dawn and dusk and live between the two, until true love bestows one kiss: then be what love holds true.\"", mood: "dreamy", power: 0.5, dir: "Slow, incantatory recitation from memory; stress \"two\". Words worn smooth by years of repetition.", stress: "two", to: "donkey" },
  'spell.3': { who: "donkey", text: "That's lovely. Since when do you write poems?", mood: "warm", power: 0.6, dir: "Sincerely moved; stress \"poems\". Missing the point entirely.", stress: "poems", to: "fiona" },
  'spell.4': { who: "fiona", text: "It's a curse. A witch laid it on me when I was small.", mood: "annoyed", power: 0.5, dir: "Weary sigh; stress \"curse\". Patience with Donkey wearing thin.", stress: "curse", to: "donkey", anim: "sigh" },
  'spell.5': { who: "fiona", text: "Each night I turn into this. This dreadful, monstrous creature!", mood: "heartbroken", power: 0.7, dir: "Rising anguish; stress \"monstrous\". Years of self-loathing spilling out.", stress: "monstrous", to: "donkey" },
  'spell.6': { who: "fiona", text: "They locked me in that tower until my true love came. So I must marry Farquaad tomorrow, before sunset, before he sees me.", mood: "sad", power: 0.6, dir: "Hurrying through the explanation until her voice breaks into tears; stress \"sees\". Years of hiding pour out at once.", stress: "sees", to: "donkey" },

  'comfort.1': { who: "donkey", text: "Easy now. It's not so terrible. You're not that ugly. Okay, I won't fib, you are ugly.", mood: "awkward", power: 0.6, dir: "Halting, clumsy comfort that collapses into blunt honesty; stress \"that\". Kindness loses to candour.", stress: "that", to: "fiona" },
  'comfort.2': { who: "donkey", text: "Still, you only get it after dark. Shrek is ugly round the clock!", mood: "warm", power: 0.6, dir: "Brightening and picking up speed; stress \"clock\". He considers this excellent news.", stress: "clock", to: "fiona" },
  'comfort.3': { who: "fiona", text: "Donkey, I'm a princess. Princesses aren't meant to look like this.", mood: "sad", power: 0.6, dir: "Pained and firm; stress \"meant\". Bound by the story she was raised on.", stress: "meant", to: "donkey" },
  'comfort.4': { who: "donkey", text: "What if you just skipped marrying Farquaad?", mood: "hopeful", power: 0.6, dir: "Casual suggestion; stress \"skipped\". As if it were that simple.", stress: "skipped", to: "fiona" },
  'comfort.5': { who: "fiona", text: "I must. Nothing but true love's kiss will lift the curse.", mood: "determined", power: 0.6, dir: "Flat certainty; stress \"lift\". She has examined every way out.", stress: "lift", to: "donkey" },
  'comfort.6': { who: "donkey", text: "Well, you're partly an ogre, and Shrek... you've got heaps in common.", mood: "hopeful", power: 0.6, dir: "Tentative matchmaking; stress \"common\". Nudging her toward the obvious.", stress: "common", to: "fiona" },
  'comfort.7': { who: "fiona", text: "Shrek?", mood: "surprised", power: 0.5, dir: "Slow, startled wonder; stress \"Shrek\". The thought has reached her heart.", stress: "Shrek", to: "donkey" },

  'flower.1': { who: "shrek", text: "Princess, I... First off, how are you? Fine? Grand. Me as well. I'm well.", mood: "nervous", power: 0.6, dir: "Stiff, stumbling rehearsal to nobody; stress \"are\". Painfully out of practice.", stress: "are" },
  'flower.2': { who: "shrek", text: "I spotted this flower and it reminded me of you. It's bonny. I'm not keen on flowers myself, but you're bonny, so... I like you, though.", mood: "awkward", power: 0.6, dir: "Rambling faster into a knot; stress \"you\". Sincerity tangling with nerves.", stress: "you" },
  'flower.3': { who: "shrek", text: "I'm doomed. ...Right then. In we go.", mood: "weary", power: 0.6, dir: "Groan of despair, then a steadying breath; stress \"doomed\". Courage wins.", stress: "doomed" },

  'overhear.1': { who: "fiona", text: "Honestly, who could ever love such a hideous, ugly creature?", mood: "heartbroken", power: 0.7, dir: "Rising despair, raw and unguarded, heard through the door; stress \"hideous\". She means herself, though it sounds like him.", stress: "hideous", fx: "muffled", to: "donkey" },
  'overhear.2': { who: "fiona", text: "A princess and ugliness simply don't belong together. That's why I cannot stay with Shrek.", mood: "sad", power: 0.7, dir: "Heavy resignation; stress \"belong\". Every word lands wrong on the listener outside.", stress: "belong", fx: "muffled", to: "donkey" },
  'overhear.3': { who: "fiona", text: "My one hope of a happy ending is to wed my true love.", mood: "weary", power: 0.6, dir: "Quiet finality; stress \"true\". Closing the door on what she wants.", stress: "true", fx: "muffled", to: "donkey" },

  'promise.1': { who: "donkey", text: "You ought to at least tell Shrek the truth.", mood: "pleading", power: 0.6, dir: "Gentle, steady appeal; stress \"truth\". Loyal to them both.", stress: "truth", to: "fiona" },
  'promise.2': { who: "fiona", text: "No! Not a word. Nobody can ever find out.", mood: "afraid", power: 0.8, dir: "Sharp flash of fear; stress \"word\". Guarding her secret fiercely.", stress: "word", to: "donkey", anim: "point" },
  'promise.3': { who: "donkey", text: "What's the use of a talking donkey who has to keep secrets?", mood: "weary", power: 0.6, dir: "Slow, exasperated grumble; stress \"secrets\". Silence is torture for him.", stress: "secrets", to: "fiona" },
  'promise.4': { who: "fiona", text: "Give me your word. Swear it!", mood: "pleading", power: 0.8, dir: "Urgent and intense; stress \"Swear\". She needs this from him.", stress: "Swear", to: "donkey" },
  'promise.5': { who: "donkey", text: "Okay, okay. I won't say a thing. But you ought to.", mood: "sad", power: 0.5, dir: "Slow, reluctant surrender with one quick parting nudge; stress \"you\". He hates keeping quiet.", stress: "you", to: "fiona" },
  'promise.6': { who: "donkey", text: "Before this ends I'll need years of counselling. Look, my eye's twitching!", mood: "weary", power: 0.6, dir: "Frazzled muttering as he trudges out; stress \"counselling\". The strain is showing.", stress: "counselling" },
};
