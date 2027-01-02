// Take Off the Helmet. Original dialogue.
export default {
  'praise.1': { who: "fiona", text: "You did it! I'm free! You were magnificent!", mood: "joyful", power: 0.9, dir: "Breathless adoration, sliding to a stop.", to: "shrek" },
  'praise.2': { who: "fiona", text: "Somewhat... unconventional.", mood: "awkward", power: 0.5, dir: "Watching the heap of knight and donkey.", to: "shrek" },
  'praise.3': { who: "fiona", text: "Yet thy valour is unmatched. I am forever indebted.", mood: "tender", power: 0.6, dir: "Recovering her courtly poise.", to: "shrek", anim: "curtsy" },
  'praise.4': { who: "fiona", text: "And what knight could triumph without his noble steed?", mood: "warm", power: 0.5, dir: "Gracious nod to Donkey.", to: "donkey" },
  'praise.5': { who: "donkey", text: "Hear that? Noble steed! She thinks I'm a steed!", mood: "giddy", power: 0.9, dir: "Bursting with pride.", to: "shrek" },

  'ask.1': { who: "fiona", text: "The day is won, good knight. Thou mayest unmask.", mood: "tender", power: 0.5, dir: "Expectant, hands clasped.", to: "shrek" },
  'ask.2': { who: "shrek", text: "Uh. Rather not.", mood: "awkward", power: 0.6, dir: "Guarded.", to: "fiona" },

  'excuse.1': { who: "shrek", text: "My hair's a disaster under here.", mood: "embarrassed", power: 0.6, dir: "Lame excuse.", to: "fiona" },
  'excuse.2': { who: "shrek", text: "It's stuck. Rust. Terrible rust.", mood: "nervous", power: 0.6, dir: "Knocking on the helmet.", to: "fiona" },
  'excuse.3': { who: "shrek", text: "A true knight keeps an air of mystery.", mood: "pompous", power: 0.6, dir: "Puffed-up nonsense.", to: "fiona" },

  'kiss.1': { who: "fiona", text: "Prithee, let me behold my rescuer's face.", mood: "pleading", power: 0.6, dir: "Sweet insistence.", to: "shrek" },
  'kiss.2': { who: "shrek", text: "Trust me, you'd prithee not.", mood: "sarcastic", power: 0.5, dir: "Mocking her diction.", to: "fiona" },
  'kiss.3': { who: "fiona", text: "Then how shall you kiss me?", mood: "confused", power: 0.6, dir: "Innocent and direct.", to: "shrek" },
  'kiss.4': { who: "shrek", text: "Kiss you?! Nobody mentioned kissing!", mood: "surprised", power: 0.9, dir: "Scandalised, turning to Donkey.", to: "donkey" },
  'kiss.5': { who: "donkey", text: "Could be a bonus.", mood: "cheeky", power: 0.6, dir: "Sly aside.", to: "shrek" },
  'kiss.6': { who: "fiona", text: "It is fate! The knight frees the princess, and true love's first kiss follows.", mood: "dreamy", power: 0.6, dir: "Reciting cherished lore.", to: "shrek" },

  'laugh.1': { who: "donkey", text: "Wait. You reckon Shrek is your true love?", mood: "playful", power: 0.8, dir: "Barely holding in laughter.", to: "fiona" },
  'laugh.2': { who: "fiona", text: "Naturally.", mood: "determined", power: 0.5, dir: "Prim certainty.", to: "donkey" },
  'laugh.3': { who: "shrek", text: "Believe me, I'm not what you're after.", mood: "playful", power: 0.6, dir: "Still chuckling.", to: "fiona" },

  'demand.1': { who: "fiona", text: "Remove the helmet.", mood: "annoyed", power: 0.7, dir: "Sweetness thinning.", to: "shrek" },
  'demand.2': { who: "shrek", text: "I won't.", mood: "determined", power: 0.6, dir: "Stubborn.", to: "fiona" },
  'demand.3': { who: "fiona", text: "Off. Now!", mood: "angry", power: 0.8, dir: "Royal command, stomping.", to: "shrek", anim: "stomp_once" },
  'demand.4': { who: "shrek", text: "As you wish, Your Majesty.", mood: "sarcastic", power: 0.7, dir: "Mock bow, fed up.", to: "fiona", anim: "bow" },

  'ogre.1': { who: "fiona", text: "You're... an ogre!", mood: "surprised", power: 0.9, dir: "Stunned recoil.", to: "shrek", anim: "recoil", shot: "close" },
  'ogre.2': { who: "shrek", text: "Hoping for Prince Charming?", mood: "sarcastic", power: 0.6, dir: "Bitter edge under the joke.", to: "fiona" },
  'ogre.3': { who: "fiona", text: "Frankly, yes! This is wrong. You can't be an ogre!", mood: "sad", power: 0.7, dir: "Her fairy tale collapsing.", to: "shrek" },

  'explain.1': { who: "shrek", text: "Lord Farquaad sent me. He's the one marrying you.", mood: "weary", power: 0.5, dir: "Businesslike.", to: "fiona" },
  'explain.2': { who: "fiona", text: "Then why isn't he here?", mood: "annoyed", power: 0.6, dir: "Sharp.", to: "shrek" },
  'explain.3': { who: "shrek", text: "Excellent question. Ask him yourself.", mood: "sarcastic", power: 0.6, dir: "Shrugging it off.", to: "fiona", anim: "shrug" },
  'explain.4': { who: "fiona", text: "My true love must rescue me! Not some ogre and his pet!", mood: "angry", power: 0.7, dir: "Haughty outburst.", to: "shrek" },
  'explain.5': { who: "donkey", text: "Bye bye, noble steed.", mood: "sad", power: 0.6, dir: "Wounded mutter." },

  'carry.1': { who: "fiona", text: "Inform Lord Farquaad I shall wait right here for a proper rescue.", mood: "pompous", power: 0.7, dir: "Icy, sitting down firmly.", to: "shrek" },
  'carry.2': { who: "shrek", text: "I don't carry messages, Princess. I carry cargo.", mood: "menacing", power: 0.6, dir: "Slow, ominous lean.", to: "fiona", shot: "low" },
  'carry.3': { who: "fiona", text: "Unhand me! Put me down this instant!", mood: "shouting", power: 0.9, dir: "Outraged, hoisted over a shoulder.", to: "shrek" },
  'carry.4': { who: "shrek", text: "Coming, Donkey?", mood: "warm", power: 0.4, dir: "Casual.", to: "donkey" },
  'carry.5': { who: "donkey", text: "Right on your heels!", mood: "joyful", power: 0.6, dir: "Trotting after.", to: "shrek" },
  'carry.6': { who: "fiona", text: "This is utterly undignified!", mood: "furious", power: 0.9, dir: "Kicking and pounding his back.", to: "shrek" },
};
