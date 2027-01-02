// Take Off the Helmet. Original dialogue.
export default {
  'praise.1': { who: "fiona", text: "You did it! You saved me! You're incredible. You're marvellous. You're...", mood: "joyful", power: 0.9, dir: "Gushing and breathless; stress \"saved\". A lifetime of gratitude pouring out at once.", stress: "saved", to: "shrek" },
  'praise.2': { who: "fiona", text: "...a trifle unconventional, I grant you.", mood: "awkward", power: 0.5, dir: "Faltering as her heroes tumble into a heap; stress \"trifle\". Diplomatically adjusting.", stress: "trifle", to: "shrek" },
  'praise.3': { who: "fiona", text: "Yet thy deed is noble and thy heart is true. I am forever in your debt.", mood: "tender", power: 0.6, dir: "Composing herself into stately gratitude; stress \"forever\". Back to the storybook.", stress: "forever", to: "shrek", anim: "curtsy" },
  'praise.4': { who: "fiona", text: "And no knight triumphs without his noble steed.", mood: "warm", power: 0.5, dir: "Gracious afterthought, prompted by Donkey clearing his throat; stress \"noble\". Indulging the donkey.", stress: "noble", to: "donkey" },
  'praise.5': { who: "donkey", text: "Did you hear her? I'm a noble steed! The lady thinks I'm a steed!", mood: "giddy", power: 0.9, dir: "Bursting with pride at top speed; stress \"noble steed\". The proudest moment of his life.", stress: "noble steed", to: "shrek" },

  'ask.1': { who: "fiona", text: "The victory is won. You may lift your helmet, good Sir Knight.", mood: "tender", power: 0.5, dir: "Slow, expectant formality; stress \"helmet\". The moment she has dreamed of.", stress: "helmet", to: "shrek" },
  'ask.2': { who: "shrek", text: "Er... no.", mood: "awkward", power: 0.6, dir: "Blunt refusal after a beat; stress \"no\". Alarm bells under the visor.", stress: "no", to: "fiona" },
  'ask.3': { who: "fiona", text: "Why ever not?", mood: "confused", power: 0.5, dir: "Light, puzzled laugh; stress \"ever\". Surely he's joking.", stress: "ever", to: "shrek" },

  'excuse.1': { who: "shrek", text: "My hair goes all flat in here.", mood: "embarrassed", power: 0.6, dir: "Lame, hurried excuse; stress \"flat\". The best he can invent on the spot.", stress: "flat", to: "fiona" },
  'excuse.2': { who: "shrek", text: "It's rusted on. Dreadful rust.", mood: "nervous", power: 0.6, dir: "Hurried, overly earnest lie; stress \"rusted\". Tugging at it for show.", stress: "rusted", to: "fiona" },
  'excuse.3': { who: "shrek", text: "A proper knight keeps a little mystery.", mood: "pompous", power: 0.6, dir: "Ponderous, fake-noble tone; stress \"mystery\". A terrible impression of chivalry.", stress: "mystery", to: "fiona" },

  'kiss.1': { who: "fiona", text: "I beg thee. I wouldst gaze upon my saviour's face.", mood: "pleading", power: 0.6, dir: "Earnest, flowery pleading; stress \"face\". Leaning closer.", stress: "face", to: "shrek" },
  'kiss.2': { who: "shrek", text: "No, believe me, you wouldn'tst.", mood: "sarcastic", power: 0.5, dir: "Quick and dry; stress \"wouldn'tst\". Mangling her fancy grammar right back at her.", stress: "wouldn'tst", to: "fiona" },
  'kiss.3': { who: "fiona", text: "But then how are you meant to kiss me?", mood: "confused", power: 0.6, dir: "Light, matter-of-fact pace; stress \"kiss\". To her it's the obvious next step.", stress: "kiss", to: "shrek" },
  'kiss.4': { who: "shrek", text: "What? Kissing was never part of the bargain!", mood: "surprised", power: 0.9, dir: "Shocked squawk, turning to Donkey; stress \"What\". This was not in the contract.", stress: "What", to: "donkey" },
  'kiss.5': { who: "donkey", text: "Could be a little bonus.", mood: "cheeky", power: 0.6, dir: "Quick, sly aside; stress \"bonus\". Enjoying Shrek's discomfort.", stress: "bonus", to: "shrek" },
  'kiss.6': { who: "fiona", text: "No, it is fate. You must know the tale. A gallant knight saves a princess from her dragon-guarded tower, whereupon true love's kiss is exchanged.", mood: "dreamy", power: 0.6, dir: "Rapt and flowing, as if reading aloud; stress \"fate\". She has lived inside this tale for years.", stress: "fate", to: "shrek" },

  'laugh.1': { who: "donkey", text: "With Shrek? Hold on a second. You reckon Shrek is your true love?", mood: "playful", power: 0.8, dir: "Stammering into disbelief; stress \"Shrek\". Laughter already bubbling up.", stress: "Shrek", to: "fiona" },
  'laugh.2': { who: "fiona", text: "Well, of course.", mood: "determined", power: 0.5, dir: "Prompt and sincere; stress \"course\". No idea why this is funny.", stress: "course", to: "donkey" },
  'laugh.3': { who: "fiona", text: "What's so amusing?", mood: "annoyed", power: 0.6, dir: "Sharp and offended over their howling; stress \"amusing\". Her destiny is not a joke.", stress: "amusing", to: "shrek" },
  'laugh.4': { who: "shrek", text: "Let's say I'm not exactly your sort.", mood: "playful", power: 0.6, dir: "Still chuckling, brushing it off; stress \"sort\". Hiding an old bruise behind the joke.", stress: "sort", to: "fiona" },

  'demand.1': { who: "fiona", text: "Nonsense. You rescued me. Now take that helmet off.", mood: "determined", power: 0.6, dir: "Firm and clipped; stress \"off\". The courtly sweetness is gone.", stress: "off", to: "shrek" },
  'demand.2': { who: "shrek", text: "Shan't.", mood: "determined", power: 0.6, dir: "Childish, instant refusal; stress \"Shan't\". Digging in.", stress: "Shan't", to: "fiona" },
  'demand.3': { who: "fiona", text: "Now!", mood: "angry", power: 0.8, dir: "Explosive royal command; stress \"Now\". A princess who will be obeyed.", stress: "Now", to: "shrek", anim: "stomp_once" },
  'demand.4': { who: "shrek", text: "All right! Steady on. Whatever you say, Your Highness.", mood: "sarcastic", power: 0.7, dir: "Startled surrender sliding into a mocking drawl; stress \"Your Highness\". Bracing for her reaction.", stress: "Your Highness", to: "fiona", anim: "bow" },

  'ogre.1': { who: "fiona", text: "You... you're an ogre!", mood: "surprised", power: 0.9, dir: "Stunned stammer breaking into horror; stress \"ogre\". Her fairy tale collapses.", stress: "ogre", to: "shrek", anim: "recoil", shot: "close" },
  'ogre.2': { who: "shrek", text: "Were you hoping for Prince Charming?", mood: "sarcastic", power: 0.6, dir: "Slow, dry and weary; stress \"Charming\". He has seen that look a thousand times.", stress: "Charming", to: "fiona" },
  'ogre.3': { who: "fiona", text: "Well, actually, yes! Oh no, this can't be right. You aren't meant to be an ogre.", mood: "sad", power: 0.7, dir: "Blunt honesty tumbling into dismay; stress \"yes\". Pacing through a ruined plan.", stress: "yes", to: "shrek" },

  'explain.1': { who: "shrek", text: "Look, Princess. Lord Farquaad hired me to fetch you. He's the one after a wedding.", mood: "weary", power: 0.5, dir: "Patient, sighing explanation; stress \"He's\". Just trying to finish the job.", stress: "He's", to: "fiona" },
  'explain.2': { who: "fiona", text: "Then why didn't he come for me?", mood: "annoyed", power: 0.6, dir: "Pointed and immediate; stress \"he\". A perfectly fair question.", stress: "he", to: "shrek" },
  'explain.3': { who: "shrek", text: "Fair point. Put it to him when we arrive.", mood: "sarcastic", power: 0.6, dir: "Offhand and already walking; stress \"arrive\". Not his department.", stress: "arrive", to: "fiona", anim: "shrug" },
  'explain.4': { who: "fiona", text: "My true love has to rescue me, not an ogre and his... his pet!", mood: "angry", power: 0.7, dir: "Heated insistence, searching for the cruellest word. Stress \"true love\".", stress: "true love", to: "shrek" },
  'explain.5': { who: "donkey", text: "Well, there goes noble steed.", mood: "sad", power: 0.6, dir: "Deflated mutter to himself; stress \"noble steed\". Demoted in under a minute.", stress: "noble steed" },

  'carry.1': { who: "shrek", text: "Listen, Princess, you're making my job very difficult.", mood: "annoyed", power: 0.6, dir: "Clipped and strained; stress \"very\". The last of his patience is going.", stress: "very", to: "fiona" },
  'carry.2': { who: "fiona", text: "I'm sorry, but that isn't my concern. You may inform Lord Farquaad that I will wait right here until he comes to rescue me properly.", mood: "pompous", power: 0.7, dir: "Measured, icy finality as she plants herself on a rock; stress \"my\". She would rather wait forever than settle.", stress: "my", to: "shrek" },
  'carry.3': { who: "shrek", text: "I'm nobody's errand boy, understand? I make deliveries.", mood: "menacing", power: 0.6, dir: "Low and deliberate, looming in; stress \"deliveries\". The punchline is a warning.", stress: "deliveries", to: "fiona", shot: "low" },
  'carry.4': { who: "fiona", text: "Don't you dare! Put me down!", mood: "shouting", power: 0.9, dir: "Outraged shriek as she's hoisted; stress \"Put\". Kicking and pounding.", stress: "Put", to: "shrek" },
  'carry.5': { who: "shrek", text: "You coming, Donkey?", mood: "warm", power: 0.4, dir: "Breezy and unbothered over the racket; stress \"Donkey\". A pleasant stroll.", stress: "Donkey", to: "donkey" },
  'carry.6': { who: "donkey", text: "Right behind you!", mood: "joyful", power: 0.6, dir: "Cheerful trot; stress \"Right\". Thoroughly enjoying the spectacle.", stress: "Right", to: "shrek" },
  'carry.7': { who: "fiona", text: "Release me or you'll regret it! This is so undignified!", mood: "furious", power: 0.9, dir: "Furious, bouncing protest from over his shoulder; stress \"regret\". Royal dignity in tatters.", stress: "regret", to: "shrek" },
};
